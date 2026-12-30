/** Minimal Gitee API v5 HTTP client with token redaction and failure classification. */

/** User-Agent sent with every request. */
const USER_AGENT = 'dsh-forge-gitee/0.1.1'

/** Wording Gitee uses for rate-limit refusals, observed as `403 Forbidden (Rate Limit Exceeded)` and documented as HTTP 429. */
const RATE_LIMIT = /rate[\s_-]*limit|too many requests|访问过于频繁|操作过于频繁|请求过于频繁|频率|限流|请求超限|超出.*限制/i

/** Remove token-like values and HTML from diagnostics, and bound their length. */
export function sanitizeDiagnostic(text, token) {
  let out = String(text ?? '')
  if (token) out = out.split(token).join('[redacted]')
  out = out.replace(/([?&]access_token=)[^&\s"'<>]+/gi, '$1[redacted]')
  if (out.trimStart().startsWith('<')) return ''
  out = out.replace(/\s+/g, ' ').trim()
  return out.length > 400 ? `${out.slice(0, 397)}...` : out
}

/** Extract a human-readable message from a JSON error body or plain-text response. */
function errorMessage(data, text, token) {
  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const message = typeof data.message === 'string' ? sanitizeDiagnostic(data.message, token) : ''
    if (message.length > 0) return message
    const error = typeof data.error === 'string' ? sanitizeDiagnostic(data.error, token) : ''
    if (error.length > 0) return error
  }
  const firstLine = String(text ?? '').split('\n').map(line => line.trim()).find(line => line.length > 0) ?? ''
  const sanitized = sanitizeDiagnostic(firstLine, token)
  return sanitized.length > 0 ? sanitized : undefined
}

/**
 * Whether a 2xx JSON body is actually a Gitee error envelope. Gitee normally uses HTTP
 * 401/403 for failures, but some older endpoints answered HTTP 200 with `{ code, message }`.
 */
function isErrorEnvelope(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return false
  if (typeof data.code !== 'number' || typeof data.message !== 'string') return false
  return !('id' in data) && !('number' in data) && !('login' in data) && !('sha' in data) && !('check_runs' in data) && !('path' in data)
}

/**
 * One failed Gitee request or response.
 *
 * `kind` says what failed: `http` (non-2xx status or Gitee error envelope), `parse` (a JSON
 * response could not be parsed), `network` (the request could not be completed), `timeout`
 * (the configured per-request deadline elapsed), `too-large` (the answer exceeded the byte
 * budget), or `aborted` (the caller's signal aborted).
 */
export class GiteeHttpError extends Error {
  /**
   * @param {string} message - sanitized diagnostic; never contains the access token.
   * @param {{ status?: number, kind?: string, rateLimited?: boolean, ambiguous?: boolean, giteeCode?: number }} [details]
   */
  constructor(message, { status = undefined, kind = 'http', rateLimited = false, ambiguous = false, giteeCode = undefined } = {}) {
    super(message)
    this.name = 'GiteeHttpError'
    this.status = status
    this.kind = kind
    this.rateLimited = rateLimited
    this.ambiguous = ambiguous
    this.giteeCode = giteeCode
  }
}

/**
 * HTTP client for one provider instance. Tokens are held in a private field and sent either as
 * the documented `access_token` query parameter or as `Authorization: Bearer <token>`.
 */
export class GiteeClient {
  #token
  #authMode
  #timeoutMs
  #maxOutputBytes
  #apiBaseUrl

  /**
   * @param {{ token?: string, authMode?: string, timeoutMs: number, maxOutputBytes: number, apiBaseUrl?: string }} options
   */
  constructor({ token = '', authMode = 'query', timeoutMs, maxOutputBytes, apiBaseUrl = undefined }) {
    this.#token = token
    this.#authMode = authMode
    this.#timeoutMs = timeoutMs
    this.#maxOutputBytes = maxOutputBytes
    this.#apiBaseUrl = apiBaseUrl
  }

  /** API base URL for a host: `apiBaseUrl` when configured (tests/self-hosted), else `https://<host>/api/v5`. */
  apiBase(host) {
    return this.#apiBaseUrl ?? `https://${host}/api/v5`
  }

  /**
   * Run one API request.
   *
   * @param {string} host - Gitee host, lowercase.
   * @param {string} method - HTTP method.
   * @param {string} path - API path starting with `/`, with every dynamic segment already encoded.
   * @param {object} [options]
   * @param {Record<string, unknown>} [options.query] - query parameters; `undefined`, `null`, and `''` are omitted.
   * @param {Record<string, unknown>} [options.form] - form fields sent as `application/x-www-form-urlencoded`.
   * @param {AbortSignal} [options.signal] - caller cancellation.
   * @param {number} [options.maxBytes] - response byte budget; defaults to `maxOutputBytes`.
   * @param {boolean} [options.expectJson] - whether a non-empty 2xx answer must be JSON; defaults to `true`.
   * @returns {Promise<{ status: number, headers: Headers, text: string, data: unknown }>}
   * @throws {GiteeHttpError} on any failed request; aborts use `kind: 'aborted'`.
   */
  async request(host, method, path, { query = {}, form, signal, maxBytes = this.#maxOutputBytes, expectJson = true } = {}) {
    const url = new URL(`${this.apiBase(host)}${path}`)
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
    }
    const headers = { Accept: 'application/json', 'User-Agent': USER_AGENT }
    if (this.#token) {
      if (this.#authMode === 'bearer') headers.Authorization = `Bearer ${this.#token}`
      else url.searchParams.set('access_token', this.#token)
    }
    let body
    if (form !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(form)) {
        if (value !== undefined && value !== null) params.set(key, String(value))
      }
      body = params.toString()
    }

    const timeoutSignal = AbortSignal.timeout(this.#timeoutMs)
    const scoped = signal === undefined ? undefined : new AbortController()
    const onCallerAbort = scoped ? () => scoped.abort(signal.reason) : undefined
    const onTimeoutAbort = scoped ? () => scoped.abort(timeoutSignal.reason) : undefined
    if (scoped && onCallerAbort && onTimeoutAbort) {
      if (signal.aborted) scoped.abort(signal.reason)
      else if (timeoutSignal.aborted) scoped.abort(timeoutSignal.reason)
      else {
        signal.addEventListener('abort', onCallerAbort, { once: true })
        timeoutSignal.addEventListener('abort', onTimeoutAbort, { once: true })
      }
    }
    const combined = scoped ? scoped.signal : timeoutSignal
    let response
    let text
    try {
      response = await fetch(url, { method, headers, body, signal: combined, redirect: 'follow' })
      text = await response.text()
    } catch (error) {
      if (signal?.aborted) throw new GiteeHttpError('Gitee request aborted', { kind: 'aborted' })
      if (timeoutSignal.aborted) throw new GiteeHttpError(`Gitee request timed out after ${this.#timeoutMs}ms`, { kind: 'timeout', ambiguous: true })
      const cause = sanitizeDiagnostic(error?.cause?.message ?? error?.message ?? String(error), this.#token)
      throw new GiteeHttpError(`Gitee request failed: ${cause || 'network error'}`, { kind: 'network', ambiguous: true })
    } finally {
      if (onCallerAbort) signal.removeEventListener('abort', onCallerAbort)
      if (onTimeoutAbort) timeoutSignal.removeEventListener('abort', onTimeoutAbort)
    }

    const bytes = Buffer.byteLength(text, 'utf8')
    if (bytes > maxBytes) {
      throw new GiteeHttpError(`Gitee response exceeded the ${maxBytes}-byte limit`, { status: response.status, kind: 'too-large', ambiguous: response.ok })
    }

    let data
    let parsed = false
    if (text.trim().length > 0) {
      try {
        data = JSON.parse(text)
        parsed = true
      } catch {
        data = undefined
      }
    }

    if (!response.ok) {
      const message = errorMessage(data, text, this.#token) ?? `Gitee answered HTTP ${response.status}`
      const rateLimited = response.status === 429 || RATE_LIMIT.test(message) || RATE_LIMIT.test(text.slice(0, 500))
      throw new GiteeHttpError(message, {
        status: response.status,
        kind: 'http',
        rateLimited,
        ambiguous: response.status >= 500 || response.status === 408,
        giteeCode: typeof data?.code === 'number' ? data.code : undefined,
      })
    }

    if (parsed && isErrorEnvelope(data)) {
      const message = errorMessage(data, text, this.#token) ?? 'Gitee returned an error envelope'
      throw new GiteeHttpError(message, {
        status: response.status,
        kind: 'http',
        rateLimited: RATE_LIMIT.test(message) || data.code === 429,
        ambiguous: false,
        giteeCode: data.code,
      })
    }

    if (expectJson && text.trim().length > 0 && !parsed) {
      throw new GiteeHttpError('Gitee returned a response that is not valid JSON', { status: response.status, kind: 'parse', ambiguous: true })
    }

    return { status: response.status, headers: response.headers, text, data: parsed ? data : undefined }
  }
}
