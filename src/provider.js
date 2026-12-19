/**
 * Gitee (gitee.com) implementation of the DeepSeek Harness 0.3.0-rc.3/rc.4 `ForgeProvider` contract.
 *
 * Required contract methods are implemented; optional methods this MVP does not support are
 * intentionally absent from the class, so the forge registry reports them as unsupported. See
 * the README for the exact implemented / omitted matrix and for snapshot approximations.
 */

import { changeRequestKey, FORGE } from './keys.js'
import { resolveOptions, resolveToken } from './config.js'
import { GiteeClient, GiteeHttpError } from './http.js'
import { preWriteFailure, readFailure, writeFailure } from './failures.js'
import { buildPatchFromFiles, descriptionFromGitee, normalizeCheckRuns, snapshotFromGitee, sumFileChanges } from './mapping.js'
import { checkedRepository, checkedRepositoryParts, encodePath, encodeSegment, isCommit, parseChangeRequestUrl, parseRemoteUrl } from './urls.js'

/** Most check runs one page reads; Gitee caps `per_page` at 100. */
const CHECK_PAGE_SIZE = 100

/**
 * Run `fn` over `items` with at most `limit` calls in flight, waiting for every started call to
 * settle before rejecting with the first failure.
 */
async function mapLimit(items, limit, fn) {
  if (items.length === 0) return
  let next = 0
  let stopped = false
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!stopped) {
      const index = next
      next += 1
      if (index >= items.length) return
      try {
        await fn(items[index])
      } catch (error) {
        stopped = true
        throw error
      }
    }
  })
  const settled = await Promise.allSettled(workers)
  const failed = settled.find(result => result.status === 'rejected')
  if (failed !== undefined) throw failed.reason
}

/** Return the abort reason when a signal or an error says the caller cancelled; otherwise undefined. */
function abortReason(signal, error) {
  if (error instanceof GiteeHttpError && error.kind === 'aborted') return signal?.reason ?? error
  if (signal?.aborted) return signal.reason ?? error
  return undefined
}

/** Gitee provider for `ctx.forge`. */
export class GiteeProvider {
  forge = FORGE
  label = 'Gitee'
  changeRequestNoun = 'pull-request'
  /** Configured hosts in lowercase, as the registry compares them without case. */
  hosts
  /**
   * Most pull requests one registry polling call reads. Each Gitee pull request needs several
   * REST reads, so the default batch is smaller than the GitHub provider's and is tunable.
   */
  snapshotBatchSize

  #options
  #served
  #token
  #client
  #filesCache

  /**
   * @param {Record<string, any>} [config] - provider options; see `DEFAULT_CONFIG` and the README.
   *   `token` and `tokenEnv` (default `GITEE_TOKEN`) supply credentials and are never logged.
   */
  constructor(config = {}) {
    const options = resolveOptions(config)
    this.#options = options
    this.hosts = Object.freeze([...options.hosts])
    this.#served = new Set(options.hosts)
    this.#token = resolveToken(config, options.tokenEnv)
    this.#client = new GiteeClient({
      token: this.#token,
      authMode: options.authMode,
      timeoutMs: options.timeoutMs,
      maxOutputBytes: options.maxOutputBytes,
      apiBaseUrl: options.apiBaseUrl,
    })
    this.#filesCache = new Map()
    this.snapshotBatchSize = options.snapshotBatchSize
  }

  /** Map a Git remote URL to its Gitee repository, or undefined when this provider does not serve it. */
  repositoryFromRemote(url) {
    const location = parseRemoteUrl(url)
    if (location === undefined || !this.#served.has(location.host)) return undefined
    return { forge: FORGE, ...location }
  }

  /** Map a Gitee pull-request web URL to its reference, or undefined when this provider does not serve it. */
  changeRequestFromUrl(url) {
    const parsed = parseChangeRequestUrl(url)
    if (parsed === undefined || !this.#served.has(parsed.host)) return undefined
    return { repository: { forge: FORGE, host: parsed.host, owner: parsed.owner, name: parsed.name }, number: parsed.number }
  }

  /** Build the canonical Gitee web URL of a pull request. */
  changeRequestUrl(ref) {
    const { host, owner, name } = ref.repository
    return `https://${host}/${encodeSegment(owner)}/${encodeSegment(name)}/pulls/${ref.number}`
  }

  /** Build the Gitee web page of a file at a commit. */
  fileUrl(ref, commit, path) {
    const { host, owner, name } = ref.repository
    return `https://${host}/${encodeSegment(owner)}/${encodeSegment(name)}/blob/${encodeSegment(commit)}/${encodePath(path)}`
  }

  /**
   * Read polling snapshots for several pull requests. Each pull request is read independently, so
   * one missing or failing pull request does not fail the others of the same batch.
   *
   * @param {readonly { repository: { host: string, owner: string, name: string }, number: number }[]} refs
   * @param {AbortSignal} signal
   * @returns {Promise<Map<string, object>>} results keyed by DSH's canonical change request key.
   */
  async fetch(refs, signal) {
    if (!Array.isArray(refs)) throw new Error('forge-gitee: refs must be an array')
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')
    const results = new Map()
    const work = []
    for (const ref of refs) {
      const key = changeRequestKey(ref)
      const failure = this.#hostFailure(ref?.repository?.host)
      if (failure !== undefined) {
        results.set(key, failure)
        continue
      }
      checkedRepository(ref)
      work.push(ref)
    }
    await mapLimit(work, this.#options.maxConcurrentRequests, async (ref) => {
      const key = changeRequestKey(ref)
      signal?.throwIfAborted()
      try {
        results.set(key, await this.#readSnapshot(ref, ref.repository, signal, { completeChecks: false }))
      } catch (error) {
        const reason = abortReason(signal, error)
        if (reason !== undefined) throw reason
        results.set(key, readFailure(error))
      }
    })
    return results
  }

  /**
   * Read one pull request's complete check list (within `maxChecksPages` pages) without changing
   * polling state. Gitee's check-runs endpoint returns `{ total_count, check_runs }`.
   *
   * @param {{ repository: { host: string, owner: string, name: string }, number: number }} ref
   * @param {AbortSignal} signal
   * @returns {Promise<object>} a snapshot with every reachable check page, or a `ForgeFailure`.
   */
  async fetchChecks(ref, signal) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return failure
    const repo = checkedRepository(ref)
    try {
      return await this.#readSnapshot(ref, repo, signal, { completeChecks: true })
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return readFailure(error)
    }
  }

  /**
   * Read the description and labels of a pull request from its detail payload. Gitee image
   * addresses are not rewritten, so `images` is empty and `imagesExpireAt` is null.
   */
  async readDescription(ref, signal) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return failure
    const repo = checkedRepository(ref)
    try {
      const pr = await this.#readPr(repo, ref.number, signal)
      return descriptionFromGitee(pr, { maxLabels: this.#options.maxLabels })
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return readFailure(error)
    }
  }

  /**
   * Read the pull request's unified patch at `headSha` from Gitee's per-file patches. Returns
   * `stale` when the current head is another commit; `base` is accepted for contract symmetry
   * but not used, because Gitee exposes no diff read pinned to a base commit.
   */
  async diff(ref, headSha, signal, base) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return failure
    const repo = checkedRepository(ref)
    if (!isCommit(headSha)) throw new Error(`forge-gitee: invalid head commit ${JSON.stringify(headSha)}`)
    if (base !== undefined && !isCommit(base)) throw new Error(`forge-gitee: invalid base commit ${JSON.stringify(base)}`)
    try {
      const pr = await this.#readPr(repo, ref.number, signal)
      const actual = pr?.head?.sha
      if (typeof actual !== 'string' || actual.length === 0) throw new Error('unexpected Gitee response: pull request head sha is missing')
      if (actual.toLowerCase() !== headSha.toLowerCase()) {
        return { code: 'stale', message: `the pull request head moved from ${headSha} to ${actual}` }
      }
      const files = await this.#readFiles(repo, ref.number, signal)
      const built = buildPatchFromFiles(files)
      return built.ok ? built.patch : built.failure
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return readFailure(error)
    }
  }

  /**
   * Read one file at a commit through Gitee's contents API, decoding its base64 content. A
   * directory, symlink, or non-file path resolves to `not-found`; content over `maxFileBytes`
   * resolves to `too-large`.
   */
  async fileText(ref, commit, path, signal) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return failure
    const repo = checkedRepository(ref)
    if (!isCommit(commit)) throw new Error(`forge-gitee: invalid commit ${JSON.stringify(commit)}`)
    let encoded
    try {
      encoded = encodePath(path)
    } catch (error) {
      return { code: 'not-found', message: error instanceof Error ? error.message : String(error) }
    }
    try {
      // base64 expands the payload by about a third; leave headroom above the decoded limit.
      const maxBytes = Math.max(this.#options.maxOutputBytes, Math.ceil((this.#options.maxFileBytes * 4) / 3) + 4096)
      const { data } = await this.#client.request(repo.host, 'GET', `${this.#apiRepo(repo)}/contents/${encoded}`, {
        query: { ref: commit }, signal, maxBytes,
      })
      if (Array.isArray(data)) return { code: 'not-found', message: `Gitee path ${JSON.stringify(path)} is a directory, not a file` }
      if (data === null || typeof data !== 'object') throw new Error('unexpected Gitee response: file content is not an object')
      if (typeof data.type === 'string' && data.type !== 'file') {
        return { code: 'not-found', message: `Gitee path ${JSON.stringify(path)} is a ${data.type}, not a file` }
      }
      if (Number.isFinite(data.size) && data.size > this.#options.maxFileBytes) {
        return { code: 'too-large', message: `file ${JSON.stringify(path)} exceeds the ${this.#options.maxFileBytes}-byte limit` }
      }
      if (typeof data.content !== 'string') {
        if (Number.isFinite(data.size) && data.size > 0) {
          return { code: 'too-large', message: `Gitee omitted the content of ${JSON.stringify(path)} (size ${data.size})` }
        }
        throw new Error('unexpected Gitee response: file content is missing')
      }
      if (data.encoding === 'base64' || data.encoding === undefined) {
        const bytes = Buffer.from(data.content, 'base64')
        if (bytes.length > this.#options.maxFileBytes) {
          return { code: 'too-large', message: `file ${JSON.stringify(path)} exceeds the ${this.#options.maxFileBytes}-byte limit` }
        }
        return bytes.toString('utf8')
      }
      if (Buffer.byteLength(data.content, 'utf8') > this.#options.maxFileBytes) {
        return { code: 'too-large', message: `file ${JSON.stringify(path)} exceeds the ${this.#options.maxFileBytes}-byte limit` }
      }
      return data.content
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return readFailure(error)
    }
  }

  /**
   * Find open pull requests whose head is `branch` in `repository`, excluding the default branch
   * and pull requests from forks. Gitee's `head` filter accepts a bare branch name, so results are
   * filtered against `head.ref` and `head.repo.full_name`; newest first, at most `maxHeadResults`.
   */
  async findByHead(repository, branch, signal) {
    const hostFailure = this.#hostFailure(repository?.host)
    if (hostFailure !== undefined) throw new Error(hostFailure.message)
    const repo = checkedRepositoryParts(repository)
    if (typeof branch !== 'string' || branch.trim().length === 0) throw new Error('forge-gitee: branch must be a non-empty string')
    try {
      const { data: repoData } = await this.#client.request(repo.host, 'GET', this.#apiRepo(repo), { signal })
      if (repoData === null || typeof repoData !== 'object' || Array.isArray(repoData)) {
        throw new Error('unexpected Gitee response: repository is not an object')
      }
      if (repoData.default_branch === branch) return []
      const limit = this.#options.maxHeadResults
      const { data } = await this.#client.request(repo.host, 'GET', `${this.#apiRepo(repo)}/pulls`, {
        query: { state: 'open', head: branch, sort: 'created', direction: 'desc', per_page: limit }, signal,
      })
      if (!Array.isArray(data)) throw new Error('unexpected Gitee response: pull request list is not an array')
      const expectedRepo = `${repo.owner}/${repo.name}`.toLowerCase()
      const refs = []
      for (const pr of data) {
        if (pr === null || typeof pr !== 'object') continue
        if (pr.state !== undefined && pr.state !== 'open') continue
        if (pr.head?.ref !== branch) continue
        const headRepo = typeof pr.head?.repo?.full_name === 'string'
          ? pr.head.repo.full_name.toLowerCase()
          : (typeof pr.head?.repo === 'string' ? pr.head.repo.toLowerCase() : undefined)
        if (headRepo !== undefined && headRepo !== expectedRepo) continue // exclude forks
        const number = Number(pr.number)
        if (!Number.isSafeInteger(number) || number <= 0) continue
        refs.push({ repository: { forge: FORGE, host: repo.host.toLowerCase(), owner: repo.owner, name: repo.name }, number })
        if (refs.length >= limit) break
      }
      return refs
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      throw new Error(readFailure(error).message)
    }
  }

  /**
   * Report whether Gitee is reachable with current credentials. Without a token the provider
   * still reads public repositories, but readiness reports `unauthenticated` because writes and
   * private reads need one. With a token it probes `GET /user`.
   */
  async readiness(host, signal) {
    const failure = this.#hostFailure(host)
    if (failure !== undefined) return { state: 'unavailable', message: failure.message, signIn: null }
    if (this.#token.length === 0) {
      return {
        state: 'unauthenticated',
        message: 'No Gitee access token is configured; set config.token or the tokenEnv environment variable (default GITEE_TOKEN).',
        signIn: null,
      }
    }
    try {
      const { data } = await this.#client.request(host, 'GET', '/user', { signal })
      if (data === null || typeof data !== 'object' || typeof data.login !== 'string') {
        return { state: 'unavailable', message: 'unexpected Gitee response to the readiness probe', signIn: null }
      }
      return { state: 'ready', message: null, signIn: null }
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      if (error instanceof GiteeHttpError && !error.rateLimited && (error.status === 401 || error.status === 403 || error.giteeCode === 40001)) {
        return { state: 'unauthenticated', message: error.message, signIn: null }
      }
      const mapped = readFailure(error)
      return { state: mapped.code === 'unauthenticated' ? 'unauthenticated' : 'unavailable', message: mapped.message, signIn: null }
    }
  }

  /**
   * Mark a draft pull request ready for review by clearing Gitee's `draft` flag
   * (`PATCH /repos/{owner}/{repo}/pulls/{number}` with `draft=false`). A pull request that is
   * already not a draft resolves to undefined without a write.
   */
  async markReady(ref, signal) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return { code: 'failed', message: failure.message }
    const repo = checkedRepository(ref)
    if (this.#token.length === 0) return { code: 'unauthenticated', message: 'No Gitee access token is configured' }
    let pr
    try {
      pr = await this.#readPr(repo, ref.number, signal)
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return preWriteFailure(error)
    }
    if (pr.draft === false) return undefined
    if (pr.draft !== true) return { code: 'failed', message: 'unexpected Gitee response: pull request draft flag is missing' }
    try {
      const { data } = await this.#client.request(repo.host, 'PATCH', `${this.#apiRepo(repo)}/pulls/${ref.number}`, {
        form: { draft: 'false' }, signal, expectJson: false,
      })
      if (data !== null && typeof data === 'object' && data.draft === true) {
        return { code: 'failed', message: 'Gitee answered the draft update but still reports the pull request as a draft' }
      }
      return undefined
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return writeFailure(error)
    }
  }

  /**
   * Merge a pull request while its head is still `request.headSha`.
   *
   * Gitee's merge endpoint has no expected-head parameter. This provider checks the head before
   * merging and re-reads the pull request after a refusal or ambiguous write, so a head that
   * moved is reported as `stale`; a push that lands between the pre-check and Gitee's merge can
   * still be merged by Gitee (documented limitation).
   */
  async merge(ref, request, signal) {
    const failure = this.#hostFailure(ref?.repository?.host)
    if (failure !== undefined) return { code: 'failed', message: failure.message }
    const repo = checkedRepository(ref)
    const method = request?.method
    if (!this.#options.mergeMethods.includes(method)) {
      return { code: 'failed', message: `Gitee does not support merge method ${JSON.stringify(method)}` }
    }
    const headSha = request?.headSha
    if (!isCommit(headSha)) throw new Error(`forge-gitee: invalid head commit ${JSON.stringify(headSha)}`)
    if (this.#token.length === 0) return { code: 'unauthenticated', message: 'No Gitee access token is configured' }

    let pr
    try {
      pr = await this.#readPr(repo, ref.number, signal)
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      return preWriteFailure(error)
    }
    const beforeHead = typeof pr?.head?.sha === 'string' ? pr.head.sha : undefined
    if (pr?.state === 'merged' || (typeof pr?.merged_at === 'string' && pr.merged_at.length > 0)) {
      if (beforeHead !== undefined && beforeHead.toLowerCase() === headSha.toLowerCase()) return undefined
      return { code: 'stale', message: `the pull request is already merged at ${beforeHead ?? 'an unknown head'}, not ${headSha}` }
    }
    if (pr?.state !== 'open') return { code: 'failed', message: `the pull request is ${String(pr?.state ?? 'unknown')}, not open` }
    if (beforeHead === undefined) return { code: 'failed', message: 'unexpected Gitee response: pull request head sha is missing' }
    if (beforeHead.toLowerCase() !== headSha.toLowerCase()) {
      return { code: 'stale', message: `the pull request head moved from ${headSha} to ${beforeHead}` }
    }

    let writeError
    try {
      await this.#client.request(repo.host, 'PUT', `${this.#apiRepo(repo)}/pulls/${ref.number}/merge`, {
        form: { merge_method: method }, signal, expectJson: false, maxBytes: Math.min(this.#options.maxOutputBytes, 1_048_576),
      })
      return undefined
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      writeError = error
    }

    // Reconcile: a refused or ambiguous write may have raced with a push or another merge.
    let after
    try {
      after = await this.#readPr(repo, ref.number, signal)
    } catch (error) {
      const reason = abortReason(signal, error)
      if (reason !== undefined) throw reason
      after = undefined
    }
    if (after !== null && typeof after === 'object') {
      const actualHead = typeof after.head?.sha === 'string' ? after.head.sha : undefined
      const merged = after.state === 'merged' || (typeof after.merged_at === 'string' && after.merged_at.length > 0)
      if (merged) {
        if (actualHead !== undefined && actualHead.toLowerCase() === headSha.toLowerCase()) return undefined
        return { code: 'stale', message: `the pull request merged at ${actualHead ?? 'an unknown head'}, not ${headSha}` }
      }
      if (actualHead !== undefined && actualHead.toLowerCase() !== headSha.toLowerCase()) {
        return { code: 'stale', message: `the pull request head moved from ${headSha} to ${actualHead}` }
      }
    }
    return writeFailure(writeError)
  }

  // ---------------------------------------------------------------------------------------------
  // Internal reads
  // ---------------------------------------------------------------------------------------------

  /** API path of one repository. */
  #apiRepo(repo) {
    return `/repos/${encodeSegment(repo.owner)}/${encodeSegment(repo.name)}`
  }

  /** Read one pull request's detail payload. */
  async #readPr(repo, number, signal) {
    const { data } = await this.#client.request(repo.host, 'GET', `${this.#apiRepo(repo)}/pulls/${number}`, { signal })
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('unexpected Gitee response: pull request is not an object')
    }
    return data
  }

  /** Read one pull request's file list. Gitee returns all files in one response (it ignores file paging). */
  async #readFiles(repo, number, signal) {
    const { data } = await this.#client.request(repo.host, 'GET', `${this.#apiRepo(repo)}/pulls/${number}/files`, { signal })
    if (!Array.isArray(data)) throw new Error('unexpected Gitee response: pull request files are not an array')
    return data
  }

  /**
   * Sum a pull request's additions and deletions, caching the summary by head commit. Files for
   * one commit do not change, so polling the same head avoids re-reading the file list; a new head
   * is read again.
   */
  async #readFilesSummary(repo, number, headSha, signal) {
    const key = `${repo.host.toLowerCase()}/${repo.owner.toLowerCase()}/${repo.name.toLowerCase()}#${number}@${headSha.toLowerCase()}`
    const cached = this.#filesCache.get(key)
    if (cached !== undefined) {
      this.#filesCache.delete(key)
      this.#filesCache.set(key, cached)
      return cached
    }
    const summary = sumFileChanges(await this.#readFiles(repo, number, signal))
    this.#filesCache.set(key, summary)
    while (this.#filesCache.size > this.#options.maxCachedFiles) {
      const oldest = this.#filesCache.keys().next().value
      if (oldest === undefined) break
      this.#filesCache.delete(oldest)
    }
    return summary
  }

  /**
   * Read check runs for a head commit. In polling mode one page of up to 100 checks is read and
   * a larger `total_count` marks the list truncated; `fetchChecks` follows pages up to
   * `maxChecksPages`.
   */
  async #readCheckData(host, repo, headSha, prId, signal, complete) {
    const path = `${this.#apiRepo(repo)}/commits/${encodeSegment(headSha)}/check-runs`
    const collected = []
    let total = 0
    let page = 1
    let completeRead = false
    for (;;) {
      const query = { page, per_page: CHECK_PAGE_SIZE }
      if (Number.isSafeInteger(prId) && prId > 0) query.pull_request_id = prId
      const { data } = await this.#client.request(host, 'GET', path, { query, signal })
      const normalized = normalizeCheckRuns(data)
      total = normalized.total
      const before = collected.length
      collected.push(...normalized.checkRuns)
      if (!complete) break
      if (collected.length >= total) {
        completeRead = true
        break
      }
      if (normalized.checkRuns.length === 0 || collected.length === before || page >= this.#options.maxChecksPages) break
      page += 1
    }
    if (complete && completeRead) return { checkRuns: collected, total: Math.max(total, collected.length), complete: true }
    return { checkRuns: collected, total: Math.max(total, collected.length), complete: false }
  }

  /** Read every piece of a snapshot for one pull request. */
  async #readSnapshot(ref, repo, signal, { completeChecks }) {
    const pr = await this.#readPr(repo, ref.number, signal)
    const headSha = pr?.head?.sha
    if (!isCommit(headSha)) throw new Error('unexpected Gitee response: pull request head sha is not a full commit object name')
    const prId = Number.isSafeInteger(pr?.id) ? pr.id : undefined
    const [filesSummary, checkData] = await Promise.all([
      this.#readFilesSummary(repo, ref.number, headSha, signal),
      this.#readCheckData(repo.host, repo, headSha, prId, signal, completeChecks),
    ])
    return snapshotFromGitee({
      ref,
      pr,
      filesSummary,
      checkData,
      options: { mergeMethods: this.#options.mergeMethods, maxReviewers: this.#options.maxReviewers },
    })
  }

  #hostFailure(host) {
    if (typeof host !== 'string' || !this.#served.has(host.toLowerCase())) {
      return { code: 'unavailable', message: `forge-gitee: host ${JSON.stringify(host)} is not configured` }
    }
    return undefined
  }
}
