/**
 * Loopback mock of the subset of Gitee API v5 this provider uses.
 *
 * No test reaches gitee.com: every request goes to 127.0.0.1 on an ephemeral port. The mock
 * records a token-redacted request log, validates the configured credential for writes and
 * `/user`, and can inject failures, delays, and merge races.
 */

import { createServer } from 'node:http'
import { createFixtures, SHAS, TOKEN } from './fixtures.mjs'

/** Sleep without keeping the process alive beyond the requested duration. */
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/** Decode one URL path segment, tolerating malformed input. */
function decodeSegment(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Parse a request body as form data or JSON. */
function parseBody(text, contentType) {
  if (typeof text !== 'string' || text.length === 0) return {}
  if (typeof contentType === 'string' && /json/i.test(contentType)) {
    try {
      const value = JSON.parse(text)
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch {
      return {}
    }
  }
  return Object.fromEntries(new URLSearchParams(text).entries())
}

/** Copy query parameters with the credential redacted. */
function redactQuery(query) {
  const out = {}
  for (const [key, value] of Object.entries(query)) out[key] = key === 'access_token' ? '[redacted]' : value
  return out
}

/** Copy form body fields with any credential redacted. */
function redactBody(body) {
  if (body === null || typeof body !== 'object') return body
  const out = { ...body }
  if ('access_token' in out) out.access_token = '[redacted]'
  return out
}

/** Write one HTTP response. */
function send(res, status, body, headers = {}) {
  if (res.writableEnded || res.destroyed) return
  let payload
  const responseHeaders = {
    'X-RateLimit-Limit': '60',
    'X-RateLimit-Remaining': '59',
    ...headers,
  }
  if (typeof body === 'string') {
    payload = body
    if (!('Content-Type' in responseHeaders)) responseHeaders['Content-Type'] = 'text/plain; charset=utf-8'
  } else {
    payload = JSON.stringify(body ?? null)
    if (!('Content-Type' in responseHeaders)) responseHeaders['Content-Type'] = 'application/json; charset=utf-8'
  }
  try {
    res.writeHead(status, responseHeaders)
    res.end(payload)
  } catch {
    // The client may have aborted while a delayed response was pending.
  }
}

/** Whether a failure/delay matcher matches an API path. */
function matches(pattern, path) {
  return pattern instanceof RegExp ? pattern.test(path) : String(pattern) === path || path.includes(String(pattern))
}

export class MockGiteeServer {
  /**
   * @param {{ token?: string, fixtures?: ReturnType<typeof createFixtures>, host?: string }} [options]
   */
  constructor({ token = TOKEN, fixtures = createFixtures(), host = '127.0.0.1' } = {}) {
    this.token = token
    this.host = host
    this.fixtures = structuredClone(fixtures)
    this.repos = this.fixtures.repos
    this.pullRequestsByRepo = this.fixtures.pullRequests
    this.files = this.fixtures.files
    this.checkRuns = this.fixtures.checkRuns
    this.contents = this.fixtures.contents
    this.user = this.fixtures.user
    this.pullRequests = new Map()
    for (const [repo, list] of Object.entries(this.pullRequestsByRepo)) {
      for (const pr of list) this.pullRequests.set(`${repo}#${pr.number}`, pr)
    }
    /** Token-redacted request log: method, path, query, body, status, auth mode. */
    this.requests = []
    this.failures = []
    this.delays = []
    /** How `PUT /pulls/{number}/merge` answers. */
    this.mergeBehavior = 'merge'
    /** Optional `(pr, method, server) => { status, body } | undefined` merge hook. */
    this.mergeHandler = undefined
    this.server = undefined
    this.port = undefined
    this.baseUrl = undefined
    this.apiBaseUrl = undefined
  }

  /** Start the server on an ephemeral loopback port. */
  async start() {
    this.server = createServer((req, res) => {
      this.#handle(req, res).catch(() => {
        send(res, 500, { message: 'mock failure' })
      })
    })
    await new Promise((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(0, this.host, () => {
        this.server.off('error', reject)
        resolve()
      })
    })
    const address = this.server.address()
    this.port = typeof address === 'object' && address !== null ? address.port : 0
    this.baseUrl = `http://${this.host}:${this.port}`
    this.apiBaseUrl = `${this.baseUrl}/api/v5`
    return this
  }

  /** Stop the server and destroy any lingering connections. */
  async close() {
    if (this.server === undefined) return
    const server = this.server
    this.server = undefined
    server.closeAllConnections?.()
    await new Promise(resolve => server.close(() => resolve()))
  }

  /** Look up a mutable pull request fixture. */
  pr(repo, number) {
    return this.pullRequests.get(`${repo}#${number}`)
  }

  /** Add a pull request fixture and register it in the detail map. */
  addPullRequest(repo, pr) {
    const list = this.pullRequestsByRepo[repo]
    if (list === undefined) throw new Error(`mock-gitee: unknown repository ${repo}`)
    list.push(pr)
    this.pullRequests.set(`${repo}#${pr.number}`, pr)
    return pr
  }

  /** Inject one failure response for the next matching request. */
  failNext(method, path, response) {
    this.failures.push({ method: method.toUpperCase(), path, response, once: response.once !== false })
  }

  /** Delay the next matching request by `ms` milliseconds. */
  delayNext(method, path, ms) {
    this.delays.push({ method: method.toUpperCase(), path, ms, once: true })
  }

  /** Requests matching `method` and `path` (RegExp or substring). */
  requestsFor(method, path) {
    return this.requests.filter(entry => entry.method === method.toUpperCase() && matches(path, entry.path))
  }

  /** Mark one pull request merged with fixed timestamps. */
  static mergePullRequest(pr) {
    pr.state = 'merged'
    pr.merged_at = pr.merged_at ?? '2026-12-15T12:00:00+08:00'
    pr.closed_at = pr.closed_at ?? pr.merged_at
  }

  #takeFailure(method, path) {
    const index = this.failures.findIndex(entry => entry.method === method && matches(entry.path, path))
    if (index === -1) return undefined
    const entry = this.failures[index]
    if (entry.once) this.failures.splice(index, 1)
    return entry.response
  }

  #takeDelay(method, path) {
    const index = this.delays.findIndex(entry => entry.method === method && matches(entry.path, path))
    if (index === -1) return 0
    const entry = this.delays[index]
    this.delays.splice(index, 1)
    return entry.ms
  }

  #auth(req, url) {
    const queryToken = url.searchParams.get('access_token')
    const header = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : ''
    let headerToken
    if (/^bearer\s+/i.test(header)) headerToken = header.replace(/^bearer\s+/i, '').trim()
    else if (/^token\s+/i.test(header)) headerToken = header.replace(/^token\s+/i, '').trim()
    const token = queryToken ?? headerToken
    const mode = queryToken !== null ? 'query' : headerToken !== undefined ? 'bearer' : 'none'
    return { mode, valid: token !== undefined && token === this.token }
  }

  async #handle(req, res) {
    res.on('error', () => {})
    const url = new URL(req.url, `http://${this.host}`)
    const apiPath = url.pathname.startsWith('/api/v5') ? url.pathname.slice('/api/v5'.length) || '/' : undefined
    const query = Object.fromEntries(url.searchParams.entries())
    let rawBody = ''
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const chunk of req) rawBody += chunk
    }
    const body = parseBody(rawBody, req.headers['content-type'])
    const auth = this.#auth(req, url)
    const method = req.method ?? 'GET'
    const record = status => {
      this.requests.push({
        method,
        path: apiPath ?? url.pathname,
        query: redactQuery(query),
        body: redactBody(body),
        status,
        auth: auth.mode === 'none' ? 'none' : `${auth.mode}${auth.valid ? '' : '-invalid'}`,
      })
    }
    const reply = (status, payload, headers = {}) => {
      record(status)
      send(res, status, payload, headers)
    }

    const delay = this.#takeDelay(method, apiPath ?? url.pathname)
    if (delay > 0) await sleep(delay)

    if (apiPath === undefined) {
      reply(404, { message: 'Not Found' })
      return
    }
    const injected = this.#takeFailure(method, apiPath)
    if (injected !== undefined) {
      reply(injected.status, injected.body ?? { message: 'injected failure' }, injected.headers ?? {})
      return
    }
    if (auth.mode !== 'none' && !auth.valid) {
      reply(401, { message: '登录失效，无权限访问该资源', code: 40001 })
      return
    }

    // GET /user
    if (method === 'GET' && apiPath === '/user') {
      if (auth.mode === 'none') {
        reply(401, { message: '登录失效，无权限访问该资源', code: 40001 })
        return
      }
      reply(200, this.user)
      return
    }

    // GET /repos/{owner}/{repo}
    let match = /^\/repos\/([^/]+)\/([^/]+)$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const repo = this.repos[repoKey]
      if (repo === undefined) {
        reply(404, { message: 'Not Found Project' })
        return
      }
      reply(200, repo)
      return
    }

    // GET /repos/{owner}/{repo}/pulls
    match = /^\/repos\/([^/]+)\/([^/]+)\/pulls$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const list = this.pullRequestsByRepo[repoKey]
      if (list === undefined) {
        reply(404, { message: 'Not Found Project' })
        return
      }
      const state = query.state ?? 'open'
      const filtered = list.filter(pr => {
        if (state === 'all') return true
        if (state === 'open') return pr.state === 'open'
        if (state === 'closed') return pr.state === 'closed'
        if (state === 'merged') return pr.state === 'merged'
        return false
      }).filter(pr => {
        if (query.head !== undefined) {
          const colon = query.head.indexOf(':')
          const user = colon === -1 ? undefined : query.head.slice(0, colon)
          const branch = colon === -1 ? query.head : query.head.slice(colon + 1)
          if (pr.head?.ref !== branch) return false
          if (user !== undefined && pr.head?.user?.login !== user && pr.head?.repo?.full_name?.split('/')[0] !== user) return false
        }
        if (query.base !== undefined && pr.base?.ref !== query.base) return false
        if (query.author !== undefined && pr.user?.login !== query.author) return false
        return true
      })
      const sortKey = query.sort === 'updated' ? 'updated_at' : 'created_at'
      filtered.sort((left, right) => String(left[sortKey] ?? '').localeCompare(String(right[sortKey] ?? '')))
      if ((query.direction ?? 'desc') === 'desc') filtered.reverse()
      const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1)
      const perPage = Math.min(100, Math.max(1, Number.parseInt(query.per_page ?? '20', 10) || 20))
      const total = filtered.length
      const totalPage = Math.max(1, Math.ceil(total / perPage))
      const slice = filtered.slice((page - 1) * perPage, page * perPage)
      reply(200, slice, { total_count: String(total), total_page: String(totalPage) })
      return
    }

    // GET /repos/{owner}/{repo}/commits/{ref}/check-runs
    match = /^\/repos\/([^/]+)\/([^/]+)\/commits\/([^/]+)\/check-runs$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const ref = decodeSegment(match[3])
      const raw = this.checkRuns[`${repoKey}#${ref}`]
      const all = Array.isArray(raw) ? raw : Array.isArray(raw?.check_runs) ? raw.check_runs : []
      const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1)
      const perPage = Math.min(100, Math.max(1, Number.parseInt(query.per_page ?? '20', 10) || 20))
      reply(200, { total_count: all.length, check_runs: all.slice((page - 1) * perPage, page * perPage) })
      return
    }

    // GET /repos/{owner}/{repo}/contents/{path}
    match = /^\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const path = match[3].split('/').map(decodeSegment).join('/')
      const key = `${repoKey}:${path}`
      if (Object.prototype.hasOwnProperty.call(this.contents, key)) {
        const text = this.contents[key]
        const filename = path.split('/').pop() ?? path
        const sha = typeof query.ref === 'string' && query.ref.length > 0 ? query.ref : '0'.repeat(40)
        reply(200, {
          type: 'file',
          encoding: 'base64',
          size: Buffer.byteLength(text, 'utf8'),
          name: filename,
          path,
          content: Buffer.from(text, 'utf8').toString('base64'),
          sha,
          url: `https://gitee.com/api/v5/repos/${repoKey}/contents/${path}?ref=${sha}`,
          html_url: `https://gitee.com/${repoKey}/blob/${sha}/${path}`,
          download_url: `https://gitee.com/${repoKey}/raw/${sha}/${path}`,
        })
        return
      }
      const prefix = `${repoKey}:${path}/`
      const entries = Object.keys(this.contents).filter(entry => entry.startsWith(prefix))
      if (entries.length > 0) {
        reply(200, entries.map(entry => {
          const entryPath = entry.slice(`${repoKey}:`.length)
          return {
            type: 'file',
            encoding: 'base64',
            size: Buffer.byteLength(this.contents[entry], 'utf8'),
            name: entryPath.split('/').pop(),
            path: entryPath,
            sha: '0'.repeat(40),
          }
        }))
        return
      }
      reply(404, { message: 'Not Found' })
      return
    }

    // GET /repos/{owner}/{repo}/pulls/{number}/files
    match = /^\/repos\/([^/]+)\/([^/]+)\/pulls\/(\d+)\/files$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const number = Number(match[3])
      if (!this.pullRequests.has(`${repoKey}#${number}`)) {
        reply(404, { message: 'Not Found Pull Request' })
        return
      }
      reply(200, this.files[`${repoKey}#${number}`] ?? [])
      return
    }

    // GET /repos/{owner}/{repo}/pulls/{number}/issues
    match = /^\/repos\/([^/]+)\/([^/]+)\/pulls\/(\d+)\/issues$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const number = Number(match[3])
      if (!this.pullRequests.has(`${repoKey}#${number}`)) {
        reply(404, { message: 'Not Found Pull Request' })
        return
      }
      reply(200, [])
      return
    }

    // GET /repos/{owner}/{repo}/pulls/{number}
    match = /^\/repos\/([^/]+)\/([^/]+)\/pulls\/(\d+)$/.exec(apiPath)
    if (method === 'GET' && match !== null) {
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const number = Number(match[3])
      const pr = this.pullRequests.get(`${repoKey}#${number}`)
      if (pr === undefined) {
        reply(404, { message: 'Not Found Pull Request' })
        return
      }
      reply(200, pr)
      return
    }

    // PATCH /repos/{owner}/{repo}/pulls/{number}
    if (method === 'PATCH' && match !== null) {
      if (auth.mode === 'none') {
        reply(401, { message: '登录失效，无权限访问该资源', code: 40001 })
        return
      }
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const number = Number(match[3])
      const pr = this.pullRequests.get(`${repoKey}#${number}`)
      if (pr === undefined) {
        reply(404, { message: 'Not Found Pull Request' })
        return
      }
      if (body.draft !== undefined) {
        pr.draft = body.draft === true || body.draft === 'true' || body.draft === 1 || body.draft === '1'
      }
      if (body.state === 'open' || body.state === 'closed') pr.state = body.state
      if (typeof body.title === 'string') pr.title = body.title
      if (typeof body.body === 'string') pr.body = body.body
      reply(200, pr)
      return
    }

    // PUT /repos/{owner}/{repo}/pulls/{number}/merge
    match = /^\/repos\/([^/]+)\/([^/]+)\/pulls\/(\d+)\/merge$/.exec(apiPath)
    if (method === 'PUT' && match !== null) {
      if (auth.mode === 'none') {
        reply(401, { message: '登录失效，无权限访问该资源', code: 40001 })
        return
      }
      const repoKey = `${decodeSegment(match[1])}/${decodeSegment(match[2])}`
      const number = Number(match[3])
      const pr = this.pullRequests.get(`${repoKey}#${number}`)
      if (pr === undefined) {
        reply(404, { message: 'Not Found Pull Request' })
        return
      }
      const methodName = typeof body.merge_method === 'string' ? body.merge_method : 'merge'
      if (typeof this.mergeHandler === 'function') {
        const custom = this.mergeHandler(pr, methodName, this)
        if (custom !== undefined) {
          reply(custom.status, custom.body ?? { message: 'custom merge response' }, custom.headers ?? {})
          return
        }
      }
      if (this.mergeBehavior === 'conflict') {
        reply(422, { message: 'Pull Request 无法合并：存在冲突' })
        return
      }
      if (this.mergeBehavior === 'head-moved') {
        pr.head.sha = SHAS.moved
        reply(422, { message: 'Pull Request 源分支已更新' })
        return
      }
      if (this.mergeBehavior === 'server-error') {
        reply(500, { message: 'Gitee internal error' })
        return
      }
      if (this.mergeBehavior === 'server-error-merged') {
        MockGiteeServer.mergePullRequest(pr)
        reply(500, { message: 'Gitee internal error' })
        return
      }
      if (this.mergeBehavior !== 'merge') {
        reply(500, { message: `unknown mock merge behavior ${this.mergeBehavior}` })
        return
      }
      MockGiteeServer.mergePullRequest(pr)
      reply(200, pr)
      return
    }

    reply(404, { message: 'Not Found' })
  }
}

export { TOKEN }
