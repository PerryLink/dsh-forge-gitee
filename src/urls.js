/** Gitee remote URL, pull-request URL, and repository path handling. */

/** Characters Gitee permits in owner and repository path segments. */
const SEGMENT = /^[A-Za-z0-9_.-]+$/

/** A host name with an optional port, as configuration and URLs spell it. */
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d+)?$/i

/** A full SHA-1 or SHA-256 object name. */
const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i

/**
 * Check one owner or repository name segment.
 * @param {unknown} value - candidate segment.
 * @returns {boolean} whether Gitee permits the segment and it is not a dot path.
 */
export function isSegment(value) {
  return typeof value === 'string' && SEGMENT.test(value) && value !== '.' && value !== '..'
}

/**
 * Check a host name with an optional port.
 * @param {unknown} value - candidate host.
 * @returns {boolean}
 */
export function isHost(value) {
  return typeof value === 'string' && HOST.test(value)
}

/**
 * Whether a value is a full commit object name that can be inlined into a request.
 * @param {unknown} value - candidate commit.
 * @returns {boolean}
 */
export function isCommit(value) {
  return typeof value === 'string' && COMMIT.test(value)
}

/**
 * Validate a Git remote URL's host, owner, and repository name.
 *
 * Accepts `http(s)://[user@]host[:port]/owner/name`, `ssh://[user@]host[:port]/owner/name`,
 * `git://host/owner/name`, and the scp-like `[user@]host:owner/name`, each with an optional
 * `.git` suffix or trailing slash. HTTP(S) ports belong to the host identity; SSH and Git
 * transport ports do not.
 *
 * @param {string} url - fetch or push URL as Git reports it.
 * @returns {{ host: string, owner: string, name: string } | undefined}
 */
export function parseRemoteUrl(url) {
  if (typeof url !== 'string') return undefined
  const trimmed = url.trim()
  const scheme = /^https?:\/\/(?:[^@/]+@)?([^/:]+(?::\d+)?)\/(.+)$/i.exec(trimmed)
    ?? /^(?:ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(trimmed)
  const scp = scheme === null ? /^(?:[^@/:]+@)?([^/:]+):(?!\/\/)(.+)$/.exec(trimmed) : null
  const match = scheme ?? scp
  if (match === null) return undefined
  const [, host = '', rawPath = ''] = match
  if (!isHost(host)) return undefined
  const path = rawPath.replace(/\/+$/, '').replace(/\.git$/i, '')
  const parts = path.split('/')
  if (parts.length !== 2) return undefined
  const [owner = '', name = ''] = parts
  if (!isSegment(owner) || !isSegment(name)) return undefined
  return { host: host.toLowerCase(), owner, name }
}

/**
 * Parse a Gitee pull-request web URL such as `https://gitee.com/owner/name/pulls/12/files`.
 * @param {string} url - web URL of a pull request.
 * @returns {{ host: string, owner: string, name: string, number: number } | undefined}
 */
export function parseChangeRequestUrl(url) {
  if (typeof url !== 'string') return undefined
  const match = /^https?:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pulls\/(\d+)(?:[/?#].*)?$/i.exec(url.trim())
  if (match === null) return undefined
  const [, host = '', owner = '', name = '', digits = ''] = match
  const number = Number(digits)
  if (!isHost(host) || !isSegment(owner) || !isSegment(name) || !Number.isSafeInteger(number) || number <= 0) return undefined
  return { host: host.toLowerCase(), owner, name, number }
}

/**
 * Validate a repository before its owner and name are inlined into an API path or URL.
 * @param {{ host: string, owner: string, name: string }} repository
 * @returns {{ host: string, owner: string, name: string }}
 * @throws when the owner or name is not a permitted segment.
 */
export function checkedRepositoryParts(repository) {
  const { owner, name } = repository ?? {}
  if (!isSegment(owner) || !isSegment(name)) {
    throw new Error(`forge-gitee: invalid repository ${JSON.stringify(`${owner}/${name}`)}`)
  }
  return repository
}

/**
 * Validate a change request before its owner, name, and number are inlined into a request.
 * @param {{ repository: { host: string, owner: string, name: string }, number: number }} ref
 * @returns {{ host: string, owner: string, name: string }}
 * @throws when the repository is invalid or the number is not a positive integer.
 */
export function checkedRepository(ref) {
  const repository = checkedRepositoryParts(ref?.repository)
  if (!Number.isSafeInteger(ref?.number) || ref.number <= 0) {
    throw new Error(`forge-gitee: invalid pull request number ${ref?.number}`)
  }
  return repository
}

/**
 * Encode a repository-relative file path for an API path or web URL, one segment at a time.
 * @param {string} path - repository-relative file path.
 * @returns {string} the encoded path, keeping `/` separators.
 * @throws when the path is empty, contains a NUL byte, or has an empty, `.`, or `..` segment.
 */
export function encodePath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0')) {
    throw new Error('forge-gitee: invalid repository path')
  }
  const segments = path.split('/')
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new Error(`forge-gitee: invalid repository path ${JSON.stringify(path)}`)
  }
  return segments.map(segment => encodeURIComponent(segment)).join('/')
}

/**
 * Encode one owner, repository, or branch segment for an API path.
 * @param {string} value - segment to encode.
 * @returns {string}
 */
export function encodeSegment(value) {
  return encodeURIComponent(String(value))
}
