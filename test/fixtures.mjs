/**
 * Realistic Gitee API v5 fixtures for the loopback mock server.
 *
 * Shapes follow Gitee's live responses and `/api/v5/doc_json` (Swagger 5.4.93) observed
 * read-only on 2026-12-15: PR `head`/`base` objects include `repo.full_name`, file
 * `additions`/`deletions` are numeric strings, `patch` is `{ diff }`, labels carry colors
 * with or without `#`, and check runs arrive as `{ total_count, check_runs }`.
 */

/** Fake credential used by tests. It is never a real token and must never be logged. */
export const TOKEN = 'mock-gitee-token-8f3c2a1b'

/** Full 40-hex commit names used by the fixtures. */
export const SHAS = Object.freeze({
  pr7: 'a'.repeat(40),
  pr7Base: 'b'.repeat(40),
  pr8: 'c'.repeat(40),
  pr8Base: 'd'.repeat(40),
  pr9: 'e'.repeat(40),
  pr9Base: 'f'.repeat(40),
  pr10: '1'.repeat(40),
  pr10Base: '2'.repeat(40),
  pr11: '3'.repeat(40),
  pr11Base: '4'.repeat(40),
  pr12: '5'.repeat(40),
  pr12Base: '6'.repeat(40),
  moved: '9'.repeat(40),
})

/** Build a Gitee user object. */
export function giteeUser(login, { id = 1000, name = login, avatar = 'https://gitee.com/assets/no_portrait.png' } = {}) {
  return {
    id,
    login,
    name,
    avatar_url: avatar,
    url: `https://gitee.com/api/v5/users/${login}`,
    html_url: `https://gitee.com/${login}`,
    type: 'User',
  }
}

/** Build a Gitee label object. */
export function giteeLabel(name, color, id = 1) {
  return {
    id,
    color,
    name,
    repository_id: 5439905,
    url: `https://gitee.com/api/v5/repos/acme/widgets/labels/${encodeURIComponent(name)}`,
    created_at: '2026-01-01T00:00:00+08:00',
    updated_at: '2026-01-01T00:00:00+08:00',
  }
}

/** Build a Gitee pull request payload with realistic defaults. */
export function makePullRequest(overrides = {}) {
  const owner = overrides.owner ?? 'acme'
  const repo = overrides.repo ?? 'widgets'
  const number = overrides.number ?? 1
  const state = overrides.state ?? 'open'
  const headOwner = overrides.fork === true ? (overrides.forkOwner ?? 'forker') : owner
  const headRepo = `${headOwner}/${repo}`
  const baseRepo = `${owner}/${repo}`
  const mergedAt = overrides.mergedAt ?? (state === 'merged' ? '2026-12-12T12:00:00+08:00' : null)
  const closedAt = overrides.closedAt ?? (state === 'merged' ? mergedAt : state === 'closed' ? '2026-12-11T11:00:00+08:00' : null)
  const headBranch = overrides.headBranch ?? `feature/${number}`
  const baseBranch = overrides.baseBranch ?? 'main'
  const headSha = overrides.headSha ?? SHAS.pr7
  const baseSha = overrides.baseSha ?? SHAS.pr7Base
  const assignees = overrides.assignees ?? []
  return {
    id: overrides.id ?? 900000 + number,
    url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}`,
    html_url: `https://gitee.com/${owner}/${repo}/pulls/${number}`,
    diff_url: `https://gitee.com/${owner}/${repo}/pulls/${number}.diff`,
    patch_url: `https://gitee.com/${owner}/${repo}/pulls/${number}.patch`,
    issue_url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}/issues`,
    commits_url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}/commits`,
    review_comments_url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}/comments`,
    review_comment_url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/comments/{/number}`,
    comments_url: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}/comments`,
    number,
    close_related_issue: 0,
    prune_branch: false,
    state,
    assignees_number: overrides.assigneesNumber ?? assignees.length,
    testers_number: 0,
    assignees,
    testers: [],
    milestone: null,
    labels: overrides.labels ?? [],
    locked: false,
    created_at: overrides.createdAt ?? '2026-12-10T09:00:00+08:00',
    updated_at: overrides.updatedAt ?? '2026-12-14T10:00:00+08:00',
    closed_at: closedAt,
    draft: overrides.draft ?? false,
    merged_at: mergedAt,
    security_hole: false,
    mergeable: overrides.mergeable ?? true,
    can_merge_check: overrides.canMergeCheck ?? true,
    _links: {
      self: { href: `https://gitee.com/api/v5/repos/${owner}/${repo}/pulls/${number}` },
      html: { href: `https://gitee.com/${owner}/${repo}/pulls/${number}` },
    },
    user: overrides.author ?? giteeUser('widget-maker', { id: 1001, name: 'Widget Maker' }),
    ref_pull_requests: [],
    title: overrides.title ?? `Pull request ${number}`,
    body: overrides.body ?? '',
    body_html: overrides.bodyHtml ?? `<p>${overrides.body ?? ''}</p>`,
    head: {
      label: headBranch,
      ref: headBranch,
      sha: headSha,
      user: overrides.headUser ?? giteeUser(headOwner, { id: headOwner === 'forker' ? 2002 : 1001 }),
      repo: {
        id: 5000 + number,
        full_name: headRepo,
        human_name: headRepo,
        name: repo,
        path: repo,
        html_url: `https://gitee.com/${headRepo}.git`,
        default_branch: overrides.baseBranch ?? 'main',
      },
    },
    base: {
      label: baseBranch,
      ref: baseBranch,
      sha: baseSha,
      user: giteeUser(owner, { id: 1 }),
      repo: {
        id: 6000 + number,
        full_name: baseRepo,
        human_name: baseRepo,
        name: repo,
        path: repo,
        html_url: `https://gitee.com/${baseRepo}.git`,
        default_branch: baseBranch,
      },
    },
  }
}

/** Build one entry of `GET /pulls/{number}/files`. */
export function makeFile({
  filename, additions = '0', deletions = '0', diff = undefined, oldPath = undefined, newPath = undefined,
  newFile = false, deletedFile = false, renamedFile = false, tooLarge = false, sha = SHAS.pr7,
}) {
  const patch = tooLarge || diff === undefined ? null : { diff }
  return {
    sha,
    filename,
    status: null,
    additions: String(additions),
    deletions: String(deletions),
    blob_url: `https://gitee.com/acme/widgets/blob/${sha}/${filename}`,
    raw_url: `https://gitee.com/acme/widgets/raw/${sha}/${filename}`,
    patch,
    new_path: newPath ?? filename,
    old_path: oldPath ?? filename,
    a_mode: '100644',
    b_mode: '100644',
    new_file: newFile,
    renamed_file: renamedFile,
    deleted_file: deletedFile,
    too_large: tooLarge,
  }
}

/** Build one Gitee check run inside `{ total_count, check_runs }`. */
export function makeCheckRun({
  id, name, status = 'completed', conclusion = 'success', url = undefined,
  startedAt = '2026-12-14T09:00:00+08:00', completedAt = '2026-12-14T09:05:00+08:00',
}) {
  return {
    id,
    head_sha: SHAS.pr7,
    url: url ?? `https://gitee.com/api/v5/repos/acme/widgets/commits/${SHAS.pr7}/check-runs/${id}`,
    html_url: `https://gitee.com/acme/widgets/commits/${SHAS.pr7}#check-run-${id}`,
    details_url: null,
    status,
    conclusion,
    started_at: startedAt,
    completed_at: completedAt,
    output: { title: name, summary: '' },
    name,
  }
}

/** Build a repository object. */
function makeRepo(fullName, defaultBranch) {
  const [owner, name] = fullName.split('/')
  return {
    id: owner === 'acme' ? 7001 : 7002,
    full_name: fullName,
    human_name: fullName,
    url: `https://gitee.com/api/v5/repos/${fullName}`,
    namespace: { path: owner, name: owner, type: 'personal' },
    path: name,
    name,
    private: false,
    public: true,
    fork: false,
    html_url: `https://gitee.com/${fullName}.git`,
    default_branch: defaultBranch,
    pulls_url: `https://gitee.com/api/v5/repos/${fullName}/pulls{/number}`,
    pull_requests_enabled: true,
    assignees_number: 0,
    testers_number: 0,
  }
}

/**
 * Create a fresh fixture set. Tests may mutate the returned objects or the mock server's maps
 * after construction.
 */
export function createFixtures() {
  const author = giteeUser('widget-maker', { id: 1001, name: 'Widget Maker' })
  const reviewer = giteeUser('reviewer-one', { id: 1002, name: 'Reviewer One', avatar: 'https://gitee.com/assets/avatars/reviewer-one.png' })
  const reviewer2 = giteeUser('reviewer-two', { id: 1003, name: 'Reviewer Two' })
  const viewer = giteeUser('gitee-viewer', { id: 2001, name: 'Gitee Viewer' })

  const pr7 = makePullRequest({
    number: 7,
    title: 'Add widgets demo',
    body: '## Summary\n\nAdds **widgets** demo.\n',
    author,
    headBranch: 'feature/demo',
    headSha: SHAS.pr7,
    baseBranch: 'main',
    baseSha: SHAS.pr7Base,
    mergeable: true,
    canMergeCheck: true,
    draft: false,
    assignees: [reviewer],
    assigneesNumber: 1,
    labels: [giteeLabel('enhancement', '#1f883d', 101), giteeLabel('needs-review', 'fbca04', 102)],
    createdAt: '2026-12-10T09:00:00+08:00',
    updatedAt: '2026-12-14T10:00:00+08:00',
  })
  const pr8 = makePullRequest({
    number: 8,
    title: 'WIP draft widgets',
    body: 'Draft work in progress.\n',
    author,
    headBranch: 'draft/wip',
    headSha: SHAS.pr8,
    baseBranch: 'main',
    baseSha: SHAS.pr8Base,
    mergeable: false,
    canMergeCheck: false,
    draft: true,
    assignees: [reviewer2],
    assigneesNumber: 3,
    createdAt: '2026-12-11T09:00:00+08:00',
    updatedAt: '2026-12-13T10:00:00+08:00',
  })
  const pr9 = makePullRequest({
    number: 9,
    title: 'Merged widgets',
    author,
    state: 'merged',
    headBranch: 'feature/merged',
    headSha: SHAS.pr9,
    baseSha: SHAS.pr9Base,
    mergedAt: '2026-12-12T12:00:00+08:00',
    closedAt: '2026-12-12T12:00:00+08:00',
    canMergeCheck: false,
    assigneesNumber: 0,
    updatedAt: '2026-12-12T12:00:00+08:00',
  })
  const pr10 = makePullRequest({
    number: 10,
    title: 'Closed widgets',
    author,
    state: 'closed',
    headBranch: 'feature/closed',
    headSha: SHAS.pr10,
    baseSha: SHAS.pr10Base,
    closedAt: '2026-12-11T11:00:00+08:00',
    mergedAt: null,
    canMergeCheck: false,
    assigneesNumber: 0,
    updatedAt: '2026-12-11T11:00:00+08:00',
  })
  // Fork pull request shaped like a same-repository branch; findByHead must exclude it.
  const pr11 = makePullRequest({
    number: 11,
    title: 'Fork widgets',
    author: giteeUser('forker', { id: 2002 }),
    fork: true,
    forkOwner: 'forker',
    headBranch: 'feature/demo',
    headSha: SHAS.pr11,
    baseSha: SHAS.pr11Base,
    updatedAt: '2026-12-13T12:00:00+08:00',
  })
  const pr12 = makePullRequest({
    number: 12,
    title: 'Default branch head',
    author,
    headBranch: 'main',
    headSha: SHAS.pr12,
    baseSha: SHAS.pr12Base,
    updatedAt: '2026-12-13T13:00:00+08:00',
  })
  const prOther = makePullRequest({
    owner: 'other', repo: 'project', number: 3,
    title: 'Other project pull request',
    author: giteeUser('other-author', { id: 3001 }),
    headBranch: 'topic/other',
    headSha: SHAS.pr10,
    baseSha: SHAS.pr10Base,
    baseBranch: 'master',
  })

  return {
    token: TOKEN,
    user: viewer,
    repos: {
      'acme/widgets': makeRepo('acme/widgets', 'main'),
      'other/project': makeRepo('other/project', 'master'),
    },
    pullRequests: {
      'acme/widgets': [pr7, pr8, pr9, pr10, pr11, pr12],
      'other/project': [prOther],
    },
    files: {
      'acme/widgets#7': [
        makeFile({
          filename: 'src/app.js', additions: '3', deletions: '1', sha: SHAS.pr7,
          diff: '@@ -1,3 +1,5 @@\n const app = createApp()\n+const debug = true\n+app.use(logger)\n app.listen(port)\n-export default app\n+export default { app, debug }',
        }),
        makeFile({
          filename: 'README.md', additions: '2', deletions: '0', sha: SHAS.pr7,
          diff: '@@ -1,2 +1,4 @@\n # Widgets\n+\n+See the demo.',
        }),
      ],
      'acme/widgets#8': [
        makeFile({
          filename: 'draft.txt', additions: '1', deletions: '0', sha: SHAS.pr8, newFile: true,
          diff: '@@ -0,0 +1 @@\n+draft work',
        }),
      ],
      'acme/widgets#9': [
        makeFile({ filename: 'merged.txt', additions: '1', deletions: '0', sha: SHAS.pr9, diff: '@@ -1 +1 @@\n-old\n+merged' }),
      ],
      'acme/widgets#10': [],
      'acme/widgets#11': [
        makeFile({ filename: 'fork.txt', additions: '1', deletions: '0', sha: SHAS.pr11, diff: '@@ -0,0 +1 @@\n+fork' }),
      ],
      'acme/widgets#12': [],
      'other/project#3': [],
    },
    checkRuns: {
      [`acme/widgets#${SHAS.pr7}`]: [
        makeCheckRun({ id: 1001, name: 'build', status: 'completed', conclusion: 'success', startedAt: '2026-12-14T09:00:00+08:00', completedAt: '2026-12-14T09:05:00+08:00' }),
        makeCheckRun({ id: 1002, name: 'unit tests', status: 'completed', conclusion: 'failure', startedAt: '2026-12-14T09:00:00+08:00', completedAt: '2026-12-14T09:06:00+08:00' }),
        makeCheckRun({ id: 1003, name: 'lint', status: 'queued', conclusion: null, startedAt: null, completedAt: null }),
      ],
      [`acme/widgets#${SHAS.pr8}`]: [
        makeCheckRun({ id: 2001, name: 'build', status: 'completed', conclusion: 'success' }),
        makeCheckRun({ id: 2002, name: 'docs', status: 'completed', conclusion: 'success' }),
      ],
      [`acme/widgets#${SHAS.pr9}`]: [
        makeCheckRun({ id: 3001, name: 'build', status: 'completed', conclusion: 'success' }),
      ],
      [`acme/widgets#${SHAS.pr11}`]: [
        makeCheckRun({ id: 4001, name: 'build', status: 'completed', conclusion: 'success' }),
      ],
      [`acme/widgets#${SHAS.pr12}`]: [],
      [`other/project#${SHAS.pr10}`]: [],
    },
    contents: {
      'acme/widgets:src/app.js': 'export default { app: "widgets" }\n',
      'acme/widgets:README.md': '# Widgets\n\nDemo repository.\n',
      'acme/widgets:docs/my file.md': 'Spaced path content\n',
      'acme/widgets:empty.txt': '',
    },
  }
}
