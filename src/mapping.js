/** Pure mapping from Gitee API v5 payloads onto DSH 0.3.0-rc.3/rc.4 forge values. */

import { isCommit } from './urls.js'

/** Require a string field from a Gitee payload. */
function requireString(value, field) {
  if (typeof value !== 'string') throw new Error(`unexpected Gitee response: ${field} is missing or not a string`)
  return value
}

/** Require a non-empty string field. */
function requireNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`unexpected Gitee response: ${field} is missing or empty`)
  return value
}

/** Require a full commit object name. */
function requireCommit(value, field) {
  if (!isCommit(value)) throw new Error(`unexpected Gitee response: ${field} is not a full commit object name`)
  return value
}

/** Require an ISO 8601 timestamp string. */
function requireIso(value, field) {
  if (typeof value !== 'string' || value.length === 0 || Number.isNaN(Date.parse(value))) {
    throw new Error(`unexpected Gitee response: ${field} is not an ISO 8601 time`)
  }
  return value
}

/** Accept an ISO 8601 timestamp or null. */
function isoOrNull(value) {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value)) ? value : null
}

/** Parse a Gitee count that may arrive as a number or a numeric string. */
function nonNegativeInt(value, field = 'count') {
  if (value === undefined || value === null || value === '') return 0
  const number = typeof value === 'number' ? value : Number.parseInt(String(value), 10)
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`unexpected Gitee response: ${field} is not a non-negative integer (${JSON.stringify(value)})`)
  }
  return number
}

/** Normalize a Gitee label color to six lowercase hex digits without `#`, or null. */
export function normalizeLabelColor(color) {
  if (typeof color !== 'string') return null
  const value = color.trim().replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(value)) return value.toLowerCase()
  if (/^[0-9a-f]{3}$/i.test(value)) return value.split('').map(ch => ch + ch).join('').toLowerCase()
  return null
}

/**
 * Map Gitee's `state` and `merged_at` onto DSH's lifecycle states.
 * @param {Record<string, any>} pr - Gitee pull request payload.
 * @returns {'open' | 'closed' | 'merged'}
 */
export function stateOf(pr) {
  const raw = typeof pr?.state === 'string' ? pr.state.toLowerCase() : ''
  if (raw === 'merged' || (raw === 'closed' && typeof pr?.merged_at === 'string' && pr.merged_at.length > 0)) return 'merged'
  if (raw === 'closed') return 'closed'
  if (raw === 'open') return 'open'
  throw new Error(`unexpected Gitee response: unknown pull request state ${JSON.stringify(pr?.state)}`)
}

/**
 * Map Gitee's `mergeable` boolean onto DSH's mergeability. Gitee computes `mergeable` for the
 * current head; this provider reports `unknown` for closed and merged requests in the snapshot.
 * @param {Record<string, any>} pr
 * @returns {'mergeable' | 'conflicting' | 'unknown'}
 */
export function mergeabilityOf(pr) {
  if (pr?.mergeable === true) return 'mergeable'
  if (pr?.mergeable === false) return 'conflicting'
  return 'unknown'
}

/** Map a Gitee check conclusion onto DSH's normalized check state. */
function conclusionState(conclusion) {
  const value = typeof conclusion === 'string' ? conclusion.trim().toLowerCase() : ''
  switch (value) {
    case 'success':
      return 'success'
    case 'failure':
    case 'timed_out':
    case 'action_required':
    case 'startup_failure':
      return 'failure'
    case 'cancelled':
    case 'canceled':
      return 'cancelled'
    case 'skipped':
      return 'skipped'
    case 'neutral':
      return 'neutral'
    default:
      return 'pending'
  }
}

/**
 * Map one Gitee check run's `status` and `conclusion` onto a DSH check state.
 * @param {unknown} status - expected, queued, in_progress, completed, or unknown.
 * @param {unknown} conclusion - success, failure, neutral, cancelled, skipped, timed_out, etc.
 * @returns {'pending' | 'success' | 'failure' | 'neutral' | 'skipped' | 'cancelled'}
 */
export function checkState(status, conclusion) {
  const value = typeof status === 'string' ? status.trim().toLowerCase() : ''
  if (value === '' || value === 'completed' || value === 'complete') return conclusionState(conclusion)
  return 'pending'
}

/**
 * Normalize the two response shapes Gitee v5 uses for check runs: the documented
 * `{ total_count, check_runs }` envelope and a bare array.
 * @param {unknown} data
 * @returns {{ checkRuns: readonly any[], total: number }}
 */
export function normalizeCheckRuns(data) {
  if (Array.isArray(data)) return { checkRuns: data, total: data.length }
  if (data !== null && typeof data === 'object' && Array.isArray(data.check_runs)) {
    const total = Number.isSafeInteger(data.total_count) && data.total_count >= 0 ? data.total_count : data.check_runs.length
    return { checkRuns: data.check_runs, total }
  }
  throw new Error('unexpected Gitee response: check runs are not an array')
}

/**
 * Derive the combined check outcome from mapped checks. Cancelled checks keep the rollup
 * non-passing, as DSH documents for its normalized checks.
 * @param {readonly { state: string }[]} checks
 * @returns {'none' | 'pending' | 'success' | 'failure'}
 */
export function rollupOf(checks) {
  if (checks.length === 0) return 'none'
  if (checks.some(check => check.state === 'pending')) return 'pending'
  if (checks.some(check => check.state === 'failure' || check.state === 'cancelled')) return 'failure'
  return 'success'
}

/**
 * Map check-run pages onto DSH checks, rollup, and truncation.
 * @param {{ checkRuns: readonly any[], total: number, complete: boolean }} data
 * @returns {{ checks: readonly object[], checksRollup: string, checksTruncated: boolean }}
 */
export function mapChecks({ checkRuns, total, complete }) {
  const checks = checkRuns.map(check => ({
    name: typeof check?.name === 'string' && check.name.length > 0 ? check.name : 'unnamed',
    state: checkState(check?.status, check?.conclusion),
    url: [check?.html_url, check?.details_url, check?.url].find(value => typeof value === 'string' && value.length > 0) ?? null,
    // Gitee check runs do not report a workflow name; DSH allows null.
    workflow: null,
    startedAt: isoOrNull(check?.started_at),
    completedAt: isoOrNull(check?.completed_at),
    // Gitee v5 has no rerun endpoint for check runs.
    rerun: null,
  }))
  return {
    checks,
    checksRollup: rollupOf(checks),
    checksTruncated: !complete && total > checkRuns.length,
  }
}

/**
 * Sum the per-file `additions`/`deletions` Gitee reports as strings on the files endpoint.
 * @param {unknown} files - `GET /repos/{owner}/{repo}/pulls/{number}/files` payload.
 * @returns {{ additions: number, deletions: number }}
 */
export function sumFileChanges(files) {
  if (!Array.isArray(files)) throw new Error('unexpected Gitee response: pull request files are not an array')
  let additions = 0
  let deletions = 0
  for (const file of files) {
    additions += nonNegativeInt(file?.additions, 'file additions')
    deletions += nonNegativeInt(file?.deletions, 'file deletions')
  }
  return { additions, deletions }
}

/**
 * Build one unified patch with `a/` and `b/` prefixes from Gitee's per-file patches.
 *
 * Gitee returns each file's patch as an object `{ diff: "@@ ... @@" }` (or a string on some
 * deployments). Files marked `too_large`, or with changes but no textual patch, make the whole
 * read `too-large` rather than returning a silently incomplete patch.
 *
 * @param {unknown} files - files endpoint payload.
 * @returns {{ ok: true, patch: string } | { ok: false, failure: { code: 'too-large', message: string } }}
 */
export function buildPatchFromFiles(files) {
  if (!Array.isArray(files)) throw new Error('unexpected Gitee response: pull request files are not an array')
  const chunks = []
  for (const file of files) {
    const filename = typeof file?.filename === 'string' && file.filename.length > 0
      ? file.filename
      : (typeof file?.new_path === 'string' && file.new_path.length > 0 ? file.new_path : (file?.old_path ?? 'unknown'))
    if (file?.too_large === true) {
      return { ok: false, failure: { code: 'too-large', message: `Gitee marked ${JSON.stringify(filename)} as too large to diff` } }
    }
    const patch = typeof file?.patch === 'string'
      ? file.patch
      : (typeof file?.patch?.diff === 'string' ? file.patch.diff : undefined)
    const additions = nonNegativeInt(file?.additions, 'file additions')
    const deletions = nonNegativeInt(file?.deletions, 'file deletions')
    if (patch === undefined || patch.length === 0) {
      if (additions === 0 && deletions === 0) continue // binary or empty change with no textual hunk
      return { ok: false, failure: { code: 'too-large', message: `Gitee returned no unified patch for ${JSON.stringify(filename)}` } }
    }
    const oldPath = typeof file?.old_path === 'string' && file.old_path.length > 0 ? file.old_path : filename
    const newPath = typeof file?.new_path === 'string' && file.new_path.length > 0 ? file.new_path : filename
    const isNew = file?.new_file === true
    const isDeleted = file?.deleted_file === true
    const lines = [`diff --git a/${oldPath} b/${newPath}`]
    if (isNew) lines.push('new file mode 100644')
    if (isDeleted) lines.push('deleted file mode 100644')
    if (file?.renamed_file === true) lines.push(`rename from ${oldPath}`, `rename to ${newPath}`)
    if (patch.startsWith('--- ')) {
      chunks.push(`${lines.join('\n')}\n${patch.replace(/\n+$/, '')}\n`)
      continue
    }
    lines.push(isNew ? '--- /dev/null' : `--- a/${oldPath}`)
    lines.push(isDeleted ? '+++ /dev/null' : `+++ b/${newPath}`)
    chunks.push(`${lines.join('\n')}\n${patch.replace(/\n+$/, '')}\n`)
  }
  return { ok: true, patch: chunks.join('') }
}

/**
 * Map Gitee's assigned reviewers (`assignees`, the people asked to review) onto DSH reviewers.
 * Testers (`testers`) are not mapped, and Gitee exposes no per-reviewer verdict or reviewed SHA.
 *
 * @param {Record<string, any>} pr
 * @param {string | null} author - pull request author login, excluded from the list.
 * @param {number} maxReviewers - most reviewers to keep.
 * @returns {{ reviewers: object[], reviewersTruncated: boolean }}
 */
export function reviewersOf(pr, author, maxReviewers) {
  const list = Array.isArray(pr?.assignees) ? pr.assignees : []
  const seen = new Set()
  const authorLower = typeof author === 'string' ? author.toLowerCase() : undefined
  const mapped = []
  for (const user of list) {
    const login = typeof user?.login === 'string' ? user.login : ''
    if (login.length === 0 || login.toLowerCase() === authorLower || seen.has(login.toLowerCase())) continue
    seen.add(login.toLowerCase())
    mapped.push({
      kind: 'user',
      login,
      avatarUrl: typeof user?.avatar_url === 'string' && user.avatar_url.length > 0 ? user.avatar_url : null,
      requested: true,
      codeOwner: false,
      verdict: null,
      reviewedSha: null,
    })
  }
  const kept = mapped.slice(0, maxReviewers)
  const reported = Number.isSafeInteger(pr?.assignees_number) && pr.assignees_number > 0 ? pr.assignees_number : mapped.length
  return { reviewers: kept, reviewersTruncated: mapped.length > kept.length || reported > kept.length }
}

/**
 * Build a DSH `ChangeRequestSnapshot` from a Gitee pull request payload plus the files summary
 * and check-run data read for its head. Omitted DSH capabilities (`stateChanges`, `autoMerge`)
 * are intentionally absent from the result.
 *
 * @param {object} input
 * @param {{ repository: object, number: number }} input.ref
 * @param {Record<string, any>} input.pr - Gitee pull request payload.
 * @param {{ additions: number, deletions: number }} input.filesSummary
 * @param {{ checkRuns: readonly any[], total: number, complete: boolean }} input.checkData
 * @param {{ mergeMethods: readonly string[], maxReviewers: number }} input.options
 * @returns {object} DSH changes request snapshot.
 */
export function snapshotFromGitee({ ref, pr, filesSummary, checkData, options }) {
  if (pr === null || typeof pr !== 'object' || Array.isArray(pr)) throw new Error('unexpected Gitee response: pull request is not an object')
  if (pr.number !== undefined && Number(pr.number) !== ref.number) {
    throw new Error(`unexpected Gitee response: pull request number ${pr.number} does not match requested ${ref.number}`)
  }
  if (filesSummary === null || typeof filesSummary !== 'object') throw new Error('unexpected Gitee response: files summary is missing')
  const title = requireString(pr.title, 'title')
  const state = stateOf(pr)
  const draft = pr.draft === true
  const headBranch = requireNonEmptyString(pr.head?.ref, 'head.ref')
  const headSha = requireCommit(pr.head?.sha, 'head.sha')
  const baseBranch = requireNonEmptyString(pr.base?.ref, 'base.ref')
  const baseSha = isCommit(pr.base?.sha) ? pr.base.sha : undefined
  const updatedAt = requireIso(pr.updated_at, 'updated_at')
  const closedAt = state === 'open' ? null : (isoOrNull(pr.closed_at) ?? isoOrNull(pr.merged_at))
  const author = typeof pr.user?.login === 'string' && pr.user.login.length > 0 ? pr.user.login : null
  const { reviewers, reviewersTruncated } = reviewersOf(pr, author, options.maxReviewers)
  // Gitee reports mergeability only for a live head; closed/merged requests carry stale values.
  const mergeability = state === 'open' ? mergeabilityOf(pr) : 'unknown'
  // mergeReady follows Gitee's own mergeability plus its branch-protection gate flag; the signed-in
  // user's permission is not exposed by the API and is confirmed only when the merge is attempted.
  const mergeReady = state === 'open' && !draft && mergeability === 'mergeable' && pr.can_merge_check === true
  const checks = mapChecks(checkData)
  const url = typeof pr.html_url === 'string' && pr.html_url.length > 0
    ? pr.html_url
    : `https://${ref.repository.host}/${ref.repository.owner}/${ref.repository.name}/pulls/${ref.number}`

  return {
    ref,
    url,
    title,
    state,
    draft,
    author,
    headBranch,
    headSha,
    baseBranch,
    ...(baseSha !== undefined ? { baseSha } : {}),
    additions: nonNegativeInt(filesSummary.additions, 'additions'),
    deletions: nonNegativeInt(filesSummary.deletions, 'deletions'),
    mergeability,
    mergeReady,
    mergeMethods: [...options.mergeMethods],
    branchUpdates: [],
    reviewDecision: 'none',
    reviewers,
    reviewersTruncated,
    canRequestReviews: false,
    checks: checks.checks,
    checksRollup: checks.checksRollup,
    checksTruncated: checks.checksTruncated,
    canRerunChecks: false,
    unresolvedThreads: 0,
    threadsTruncated: false,
    closingIssues: [],
    closingIssuesTruncated: false,
    updatedAt,
    closedAt,
  }
}

/**
 * Build a DSH `ChangeRequestDescription` from a Gitee pull request payload.
 * Gitee images are not mapped (its uploaded image addresses are public or signed separately);
 * the result maps no images and names no expiry.
 *
 * @param {Record<string, any>} pr - Gitee pull request payload.
 * @param {{ maxLabels: number }} options
 * @returns {object} DSH change request description.
 */
export function descriptionFromGitee(pr, { maxLabels }) {
  if (pr === null || typeof pr !== 'object' || Array.isArray(pr)) throw new Error('unexpected Gitee response: pull request is not an object')
  const body = typeof pr.body === 'string' ? pr.body : (pr.body === null || pr.body === undefined ? '' : String(pr.body))
  const createdAt = requireIso(pr.created_at, 'created_at')
  const rawLabels = Array.isArray(pr.labels) ? pr.labels : []
  const labels = []
  for (const label of rawLabels) {
    if (typeof label === 'string') {
      labels.push({ name: label, color: null })
    } else if (label !== null && typeof label === 'object' && typeof label.name === 'string') {
      labels.push({ name: label.name, color: normalizeLabelColor(label.color) })
    }
  }
  return {
    body,
    labels: labels.slice(0, maxLabels),
    labelsTruncated: labels.length > maxLabels,
    images: {},
    imagesExpireAt: null,
    createdAt,
  }
}
