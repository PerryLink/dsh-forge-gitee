#!/usr/bin/env node
/**
 * Optional read-only probe of public Gitee API v5 endpoints.
 *
 * This script sends NO credentials: no token, no Authorization header, and no access_token
 * parameter. It exists only to confirm the response shapes the mock fixtures model. It is not
 * part of the test suite and must not be used against private repositories.
 *
 * Usage: node scripts/public-probe.mjs [owner/repo] [number]
 */

const target = process.argv[2] ?? 'oschina/git-osc'
const number = process.argv[3] ?? '14'
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(target) || !/^\d+$/.test(number)) {
  console.error('usage: node scripts/public-probe.mjs [owner/repo] [number]')
  process.exit(2)
}

const BASE = 'https://gitee.com/api/v5'
const HEADERS = { Accept: 'application/json', 'User-Agent': 'dsh-forge-gitee-public-probe/0.1.0' }

async function get(path) {
  const response = await fetch(`${BASE}${path}`, { headers: HEADERS, redirect: 'follow' })
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = undefined
  }
  return {
    status: response.status,
    rateLimit: {
      limit: response.headers.get('x-ratelimit-limit'),
      remaining: response.headers.get('x-ratelimit-remaining'),
    },
    data,
    text: data === undefined ? text.slice(0, 300) : undefined,
  }
}

const detail = await get(`/repos/${target}/pulls/${number}`)
const pr = detail.data !== null && typeof detail.data === 'object' && !Array.isArray(detail.data) ? detail.data : undefined

const files = pr === undefined ? undefined : await get(`/repos/${target}/pulls/${number}/files`)
const checks = pr?.head?.sha === undefined ? undefined : await get(`/repos/${target}/commits/${pr.head.sha}/check-runs`)
const repo = await get(`/repos/${target}`)

const firstFile = Array.isArray(files?.data) ? files.data[0] : undefined
const probe = {
  generatedAt: new Date().toISOString(),
  auth: 'none (no token, no Authorization header, no access_token parameter)',
  base: BASE,
  target: `${target}#${number}`,
  results: {
    pullRequest: detail.data === undefined ? { status: detail.status, text: detail.text, rateLimit: detail.rateLimit } : {
      status: detail.status,
      rateLimit: detail.rateLimit,
      keys: Object.keys(pr ?? {}).sort(),
      number: pr?.number,
      state: pr?.state,
      draft: pr?.draft,
      mergeable: pr?.mergeable,
      can_merge_check: pr?.can_merge_check,
      head: { ref: pr?.head?.ref, shaLength: pr?.head?.sha?.length, repo: pr?.head?.repo?.full_name },
      base: { ref: pr?.base?.ref, shaLength: pr?.base?.sha?.length, repo: pr?.base?.repo?.full_name },
      labels: Array.isArray(pr?.labels) ? pr.labels.map(label => ({ name: label?.name, color: label?.color })) : pr?.labels,
    },
    files: files === undefined ? 'skipped: pull request detail did not answer' : {
      status: files.status,
      rateLimit: files.rateLimit,
      count: Array.isArray(files.data) ? files.data.length : files.text,
      firstFileKeys: firstFile === undefined ? undefined : Object.keys(firstFile).sort(),
      firstFile: firstFile === undefined ? undefined : {
        filename: firstFile.filename,
        additionsType: typeof firstFile.additions,
        additions: firstFile.additions,
        deletionsType: typeof firstFile.deletions,
        deletions: firstFile.deletions,
        patchType: typeof firstFile.patch,
        patchKeys: firstFile.patch !== null && typeof firstFile.patch === 'object' ? Object.keys(firstFile.patch) : undefined,
        patchStartsWithHunk: typeof firstFile.patch?.diff === 'string' ? firstFile.patch.diff.startsWith('@@') : undefined,
      },
    },
    checkRuns: checks === undefined ? 'skipped: pull request detail did not answer' : {
      status: checks.status,
      rateLimit: checks.rateLimit,
      shape: checks.data === undefined ? checks.text : (Array.isArray(checks.data) ? 'array' : Object.keys(checks.data).sort()),
      totalCount: checks.data?.total_count,
      checkRunCount: Array.isArray(checks.data?.check_runs) ? checks.data.check_runs.length : undefined,
    },
    repository: {
      status: repo.status,
      defaultBranch: repo.data?.default_branch,
      pullRequestsEnabled: repo.data?.pull_requests_enabled,
      assigneesNumber: repo.data?.assignees_number,
      testersNumber: repo.data?.testers_number,
    },
  },
  observations: [
    'The mock fixtures follow these live shapes: head/base objects carry repo.full_name, file additions/deletions are numeric strings, patch is { diff }, and check runs arrive as { total_count, check_runs }.',
    'Unauthenticated calls carry a low X-RateLimit-Limit header; the provider recommends a token for polling. This probe sends none.',
    'At the time of probing, public PRs measured in this workspace had can_merge_check=false even when mergeable=true; the provider treats can_merge_check as Gitee\'s merge-gate result for mergeReady.',
  ],
}

console.log(JSON.stringify(probe, null, 2))
