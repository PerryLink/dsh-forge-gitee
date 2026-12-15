/** Configuration defaults, validation, and token resolution for the Gitee provider. */

import { isHost } from './urls.js'

/** Largest delay a Node timer accepts, as DSH uses for its own timeouts. */
const MAX_TIMER_DELAY_MS = 2_147_483_647

/** Gitee merge methods the API accepts. */
export const SUPPORTED_MERGE_METHODS = Object.freeze(['merge', 'squash', 'rebase'])

/** Auth transports Gitee API v5 accepts. `query` is the document-dominant style; `bearer` keeps tokens out of URLs. */
export const AUTH_MODES = Object.freeze(['query', 'bearer'])

/** Default options; callers may override every field except the fixed provider identity. */
export const DEFAULT_CONFIG = Object.freeze({
  hosts: Object.freeze(['gitee.com']),
  tokenEnv: 'GITEE_TOKEN',
  authMode: 'query',
  apiBaseUrl: undefined,
  timeoutMs: 15_000,
  maxOutputBytes: 8_388_608,
  maxFileBytes: 4_194_304,
  snapshotBatchSize: 8,
  maxConcurrentRequests: 4,
  maxLabels: 100,
  maxReviewers: 25,
  maxChecksPages: 10,
  maxHeadResults: 20,
  maxCachedFiles: 64,
  mergeMethods: Object.freeze(['merge', 'squash', 'rebase']),
})

/**
 * Validate and normalize provider configuration. The token itself is resolved separately by
 * {@link resolveToken} and is never copied into the returned options object.
 *
 * @param {Record<string, unknown>} [input]
 * @returns {Record<string, any>} normalized options, without the token.
 * @throws when a field is invalid; the message is prefixed with `forge-gitee:`.
 */
export function resolveOptions(input = {}) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('forge-gitee: config must be an object')
  }
  const options = { ...DEFAULT_CONFIG, ...input }

  const rawHosts = Array.isArray(options.hosts) ? options.hosts : undefined
  if (rawHosts === undefined || rawHosts.length === 0) throw new Error('forge-gitee: hosts must be a non-empty array of host names')
  const hosts = []
  for (const host of rawHosts) {
    if (typeof host !== 'string' || !isHost(host)) throw new Error(`forge-gitee: hosts contains an invalid host name ${JSON.stringify(host)}`)
    const lower = host.toLowerCase()
    if (!hosts.includes(lower)) hosts.push(lower)
  }

  if (typeof options.tokenEnv !== 'string' || options.tokenEnv.trim().length === 0) {
    throw new Error('forge-gitee: tokenEnv must be a non-empty environment variable name')
  }
  if (!AUTH_MODES.includes(options.authMode)) {
    throw new Error(`forge-gitee: authMode must be one of ${AUTH_MODES.join(', ')}`)
  }
  let apiBaseUrl
  if (options.apiBaseUrl !== undefined && options.apiBaseUrl !== null && options.apiBaseUrl !== '') {
    if (typeof options.apiBaseUrl !== 'string') throw new Error('forge-gitee: apiBaseUrl must be an HTTP(S) URL')
    let parsed
    try {
      parsed = new URL(options.apiBaseUrl)
    } catch {
      throw new Error(`forge-gitee: apiBaseUrl is not a valid URL: ${JSON.stringify(options.apiBaseUrl)}`)
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('forge-gitee: apiBaseUrl must use http or https')
    apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, '')
  }

  if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0 || options.timeoutMs > MAX_TIMER_DELAY_MS) {
    throw new Error(`forge-gitee: timeoutMs must be a positive integer no greater than ${MAX_TIMER_DELAY_MS}`)
  }
  for (const key of [
    'maxOutputBytes', 'maxFileBytes', 'snapshotBatchSize', 'maxConcurrentRequests', 'maxLabels', 'maxReviewers',
    'maxChecksPages', 'maxHeadResults', 'maxCachedFiles',
  ]) {
    if (!Number.isSafeInteger(options[key]) || options[key] <= 0) {
      throw new Error(`forge-gitee: ${key} must be a positive safe integer`)
    }
  }
  if (options.maxHeadResults > 100) throw new Error('forge-gitee: maxHeadResults must be no greater than 100')

  const rawMethods = options.mergeMethods
  if (!Array.isArray(rawMethods) || rawMethods.length === 0) throw new Error('forge-gitee: mergeMethods must be a non-empty array')
  const mergeMethods = []
  for (const method of rawMethods) {
    if (!SUPPORTED_MERGE_METHODS.includes(method)) {
      throw new Error(`forge-gitee: mergeMethods contains unsupported method ${JSON.stringify(method)}`)
    }
    if (!mergeMethods.includes(method)) mergeMethods.push(method)
  }

  if (options.token !== undefined && options.token !== null && typeof options.token !== 'string') {
    throw new Error('forge-gitee: token must be a string')
  }

  return {
    hosts,
    tokenEnv: options.tokenEnv.trim(),
    authMode: options.authMode,
    apiBaseUrl,
    timeoutMs: options.timeoutMs,
    maxOutputBytes: options.maxOutputBytes,
    maxFileBytes: options.maxFileBytes,
    snapshotBatchSize: options.snapshotBatchSize,
    maxConcurrentRequests: options.maxConcurrentRequests,
    maxLabels: options.maxLabels,
    maxReviewers: options.maxReviewers,
    maxChecksPages: options.maxChecksPages,
    maxHeadResults: options.maxHeadResults,
    maxCachedFiles: options.maxCachedFiles,
    mergeMethods,
  }
}

/**
 * Resolve the access token from configuration or the environment.
 *
 * A non-empty `config.token` wins; otherwise `process.env[tokenEnv]` is read. The value is
 * returned to the provider only and is never logged or included in diagnostics.
 *
 * @param {Record<string, unknown>} [input] - raw provider configuration.
 * @param {string} [tokenEnv] - environment variable name, default `GITEE_TOKEN`.
 * @returns {string} the token, or an empty string when none is configured.
 */
export function resolveToken(input = {}, tokenEnv = DEFAULT_CONFIG.tokenEnv) {
  const direct = typeof input.token === 'string' ? input.token.trim() : ''
  if (direct.length > 0) return direct
  const envName = typeof tokenEnv === 'string' && tokenEnv.trim().length > 0 ? tokenEnv.trim() : DEFAULT_CONFIG.tokenEnv
  const fromEnv = process.env[envName]
  return typeof fromEnv === 'string' ? fromEnv.trim() : ''
}
