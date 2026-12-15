import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { MockGiteeServer } from './mock-gitee.mjs'
import { SHAS, TOKEN, makeCheckRun, makeFile } from './fixtures.mjs'
import { GiteeProvider, changeRequestKey } from '../src/index.js'

const repo = { forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets' }
const ref = (number, repository = repo) => ({ repository, number })
const signal = () => new AbortController().signal

/** A loopback port with no listener, for network-failure tests. */
async function unusedPort() {
  return await new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

let server
let provider

beforeEach(async () => {
  server = await new MockGiteeServer().start()
  provider = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, timeoutMs: 2000, maxFileBytes: 1024 })
})

afterEach(async () => {
  await server?.close()
  server = undefined
  provider = undefined
})

describe('GiteeProvider.fetch snapshots', () => {
  it('maps an open, ready pull request with checks, reviewers, files, and labels', async () => {
    const map = await provider.fetch([ref(7)], signal())
    assert.equal(map.size, 1)
    const key = changeRequestKey(ref(7))
    assert.deepEqual([...map.keys()], [key])
    assert.equal(key, 'gitee:gitee.com/acme/widgets#7')
    const snapshot = map.get(key)
    assert.deepEqual(snapshot, {
      ref: ref(7),
      url: 'https://gitee.com/acme/widgets/pulls/7',
      title: 'Add widgets demo',
      state: 'open',
      draft: false,
      author: 'widget-maker',
      headBranch: 'feature/demo',
      headSha: SHAS.pr7,
      baseBranch: 'main',
      baseSha: SHAS.pr7Base,
      additions: 5,
      deletions: 1,
      mergeability: 'mergeable',
      mergeReady: true,
      mergeMethods: ['merge', 'squash', 'rebase'],
      branchUpdates: [],
      reviewDecision: 'none',
      reviewers: [{
        kind: 'user', login: 'reviewer-one', avatarUrl: 'https://gitee.com/assets/avatars/reviewer-one.png',
        requested: true, codeOwner: false, verdict: null, reviewedSha: null,
      }],
      reviewersTruncated: false,
      canRequestReviews: false,
      checks: [
        {
          name: 'build', state: 'success', url: `https://gitee.com/acme/widgets/commits/${SHAS.pr7}#check-run-1001`, workflow: null,
          startedAt: '2026-12-14T09:00:00+08:00', completedAt: '2026-12-14T09:05:00+08:00', rerun: null,
        },
        {
          name: 'unit tests', state: 'failure', url: `https://gitee.com/acme/widgets/commits/${SHAS.pr7}#check-run-1002`, workflow: null,
          startedAt: '2026-12-14T09:00:00+08:00', completedAt: '2026-12-14T09:06:00+08:00', rerun: null,
        },
        {
          name: 'lint', state: 'pending', url: `https://gitee.com/acme/widgets/commits/${SHAS.pr7}#check-run-1003`, workflow: null,
          startedAt: null, completedAt: null, rerun: null,
        },
      ],
      checksRollup: 'pending',
      checksTruncated: false,
      canRerunChecks: false,
      unresolvedThreads: 0,
      threadsTruncated: false,
      closingIssues: [],
      closingIssuesTruncated: false,
      updatedAt: '2026-12-14T10:00:00+08:00',
      closedAt: null,
    })
    assert.equal('stateChanges' in snapshot, false)
    assert.equal('autoMerge' in snapshot, false)

    const paths = server.requests.map(entry => `${entry.method} ${entry.path}`)
    assert.equal(paths.length, 3)
    assert.equal(paths[0], 'GET /repos/acme/widgets/pulls/7')
    assert.ok(paths.includes('GET /repos/acme/widgets/pulls/7/files'))
    assert.ok(paths.includes(`GET /repos/acme/widgets/commits/${SHAS.pr7}/check-runs`))
    for (const entry of server.requests) {
      assert.equal(entry.auth, 'query')
      assert.equal(entry.query.access_token, '[redacted]')
    }
    const checksQuery = server.requests.find(entry => entry.path.endsWith('/check-runs')).query
    assert.equal(checksQuery.pull_request_id, '900007')
    assert.equal(checksQuery.per_page, '100')
    assert.equal(checksQuery.page, '1')
    assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
  })

  it('maps a draft conflicting pull request with truncated reviewers and passing checks', async () => {
    const snapshot = (await provider.fetch([ref(8)], signal())).get(changeRequestKey(ref(8)))
    assert.equal(snapshot.state, 'open')
    assert.equal(snapshot.draft, true)
    assert.equal(snapshot.mergeability, 'conflicting')
    assert.equal(snapshot.mergeReady, false)
    assert.equal(snapshot.reviewersTruncated, true)
    assert.deepEqual(snapshot.reviewers.map(reviewer => reviewer.login), ['reviewer-two'])
    assert.deepEqual(snapshot.checks.map(check => check.state), ['success', 'success'])
    assert.equal(snapshot.checksRollup, 'success')
    assert.equal(snapshot.checksTruncated, false)
    assert.equal(snapshot.additions, 1)
    assert.equal(snapshot.deletions, 0)
    assert.equal(snapshot.closedAt, null)
    assert.equal(snapshot.updatedAt, '2026-12-13T10:00:00+08:00')
  })

  it('maps merged and closed pull requests, reporting unknown mergeability after the head is gone', async () => {
    const merged = (await provider.fetch([ref(9)], signal())).get(changeRequestKey(ref(9)))
    assert.equal(merged.state, 'merged')
    assert.equal(merged.draft, false)
    assert.equal(merged.mergeability, 'unknown')
    assert.equal(merged.mergeReady, false)
    assert.equal(merged.closedAt, '2026-12-12T12:00:00+08:00')
    assert.equal(merged.checksRollup, 'success')
    assert.equal(merged.additions, 1)
    assert.equal(merged.deletions, 0)

    const closed = (await provider.fetch([ref(10)], signal())).get(changeRequestKey(ref(10)))
    assert.equal(closed.state, 'closed')
    assert.equal(closed.mergeability, 'unknown')
    assert.equal(closed.mergeReady, false)
    assert.equal(closed.closedAt, '2026-12-11T11:00:00+08:00')
    assert.deepEqual(closed.checks, [])
    assert.equal(closed.checksRollup, 'none')
    assert.equal(closed.additions, 0)
    assert.equal(closed.deletions, 0)
  })

  it('returns one result per ref and limits a missing or unserved pull request to its own entry', async () => {
    const unserved = ref(1, { forge: 'gitee', host: 'github.com', owner: 'acme', name: 'widgets' })
    const map = await provider.fetch([ref(7), ref(999), ref(8), unserved], signal())
    assert.equal(map.get(changeRequestKey(ref(7))).title, 'Add widgets demo')
    assert.equal(map.get(changeRequestKey(ref(8))).draft, true)
    assert.deepEqual(map.get(changeRequestKey(ref(999))), { code: 'not-found', message: 'Not Found Pull Request' })
    assert.equal(map.get(changeRequestKey(unserved)).code, 'unavailable')
    assert.match(map.get(changeRequestKey(unserved)).message, /host "github\.com" is not configured/)
    assert.equal(server.requestsFor('GET', /\/pulls\/999\/files$/).length, 0)
  })

  it('rejects an invalid repository or number before sending a request', async () => {
    await assert.rejects(
      provider.fetch([{ repository: { forge: 'gitee', host: 'gitee.com', owner: '..', name: 'widgets' }, number: 7 }], signal()),
      /invalid repository/,
    )
    await assert.rejects(
      provider.fetch([{ repository: repo, number: 0 }], signal()),
      /invalid pull request number/,
    )
    assert.equal(server.requests.length, 0)
  })

  it('returns an empty map for no refs', async () => {
    assert.equal((await provider.fetch([], signal())).size, 0)
    assert.equal(server.requests.length, 0)
  })

  it('caches file summaries by head commit and re-reads them when the head moves', async () => {
    await provider.fetch([ref(7)], signal())
    assert.equal(server.requestsFor('GET', /\/files$/).length, 1)
    await provider.fetch([ref(7)], signal())
    assert.equal(server.requestsFor('GET', /\/pulls\/7$/).length, 2)
    assert.equal(server.requestsFor('GET', /\/files$/).length, 1)
    assert.equal(server.requestsFor('GET', /\/check-runs$/).length, 2)

    server.pr('acme/widgets', 7).head.sha = SHAS.moved
    server.files['acme/widgets#7'] = [makeFile({
      filename: 'moved.txt', additions: '9', deletions: '2', sha: SHAS.moved, diff: '@@ -0,0 +1,9 @@\n+moved',
    })]
    const snapshot = (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(snapshot.headSha, SHAS.moved)
    assert.equal(snapshot.additions, 9)
    assert.equal(snapshot.deletions, 2)
    assert.equal(server.requestsFor('GET', /\/files$/).length, 2)
  })

  it('marks a polling check preview truncated at 100 and reads all pages through fetchChecks', async () => {
    const many = Array.from({ length: 105 }, (_, index) => makeCheckRun({
      id: index + 1, name: `check-${index + 1}`, status: 'completed', conclusion: 'success',
    }))
    server.checkRuns[`acme/widgets#${SHAS.pr7}`] = many

    const preview = (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(preview.checks.length, 100)
    assert.equal(preview.checksTruncated, true)
    assert.equal(preview.checksRollup, 'success')
    assert.equal(server.requestsFor('GET', /\/check-runs$/).length, 1)

    const complete = await provider.fetchChecks(ref(7), signal())
    assert.equal(complete.checks.length, 105)
    assert.equal(complete.checksTruncated, false)
    assert.equal(complete.checksRollup, 'success')
    assert.equal(server.requestsFor('GET', /\/check-runs$/).length, 3)
    assert.deepEqual(
      server.requestsFor('GET', /\/check-runs$/).map(entry => entry.query.page),
      ['1', '1', '2'],
    )
  })
})

describe('GiteeProvider read failures', () => {
  it('maps a rejected credential to unauthenticated without leaking it', async () => {
    const wrong = 'wrong-token-that-must-not-appear'
    const bad = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: wrong, timeoutMs: 2000 })
    const snapshot = (await bad.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(snapshot.code, 'unauthenticated')
    assert.equal(snapshot.message, '登录失效，无权限访问该资源')
    assert.equal(JSON.stringify(snapshot).includes(wrong), false)
    assert.equal(JSON.stringify(server.requests).includes(wrong), false)
    assert.equal(server.requests[0].auth, 'query-invalid')
  })

  it('maps rate limits, permanent refusals, parse failures, and malformed payloads', async () => {
    server.failNext('GET', /\/pulls\/7$/, { status: 429, body: { message: 'Too Many Requests' } })
    assert.deepEqual(
      (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))),
      { code: 'rate-limited', message: 'Too Many Requests' },
    )

    server.failNext('GET', /\/pulls\/7$/, { status: 403, body: '403 Forbidden (Rate Limit Exceeded)' })
    assert.deepEqual(
      (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))),
      { code: 'rate-limited', message: '403 Forbidden (Rate Limit Exceeded)' },
    )

    server.failNext('GET', /\/pulls\/7$/, { status: 403, body: { message: 'Forbidden' } })
    assert.equal((await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))).code, 'unauthenticated')

    server.failNext('GET', /\/pulls\/7$/, { status: 500, body: { message: 'Gitee exploded' } })
    assert.deepEqual(
      (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))),
      { code: 'unavailable', message: 'Gitee exploded' },
    )

    server.failNext('GET', /\/pulls\/7$/, { status: 200, body: 'not json', headers: { 'Content-Type': 'application/json' } })
    const malformed = (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(malformed.code, 'unavailable')
    assert.match(malformed.message, /not valid JSON/)

    server.pr('acme/widgets', 7).head.sha = ''
    const badPayload = (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(badPayload.code, 'unavailable')
    assert.match(badPayload.message, /head sha is not a full commit/)
  })

  it('fails a snapshot when its file-list read fails', async () => {
    server.failNext('GET', /\/pulls\/7\/files$/, { status: 500, body: { message: 'files down' } })
    assert.deepEqual(
      (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))),
      { code: 'unavailable', message: 'files down' },
    )
  })

  it('fails a snapshot when its check-run read fails', async () => {
    server.failNext('GET', /\/check-runs$/, { status: 500, body: { message: 'checks down' } })
    assert.deepEqual(
      (await provider.fetch([ref(7)], signal())).get(changeRequestKey(ref(7))),
      { code: 'unavailable', message: 'checks down' },
    )
  })

  it('reports an unreachable API as unavailable', async () => {
    const port = await unusedPort()
    const offline = new GiteeProvider({ apiBaseUrl: `http://127.0.0.1:${port}/api/v5`, token: TOKEN, timeoutMs: 400 })
    const snapshot = (await offline.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(snapshot.code, 'unavailable')
    assert.match(snapshot.message, /Gitee request failed/)
  })
})

describe('GiteeProvider.diff, fileText, and readDescription', () => {
  it('builds one a/b-prefixed unified patch from per-file Gitee patches', async () => {
    const patch = await provider.diff(ref(7), SHAS.pr7, signal())
    assert.equal(typeof patch, 'string')
    assert.equal(patch, [
      'diff --git a/src/app.js b/src/app.js',
      '--- a/src/app.js',
      '+++ b/src/app.js',
      '@@ -1,3 +1,5 @@',
      ' const app = createApp()',
      '+const debug = true',
      '+app.use(logger)',
      ' app.listen(port)',
      '-export default app',
      '+export default { app, debug }',
      'diff --git a/README.md b/README.md',
      '--- a/README.md',
      '+++ b/README.md',
      '@@ -1,2 +1,4 @@',
      ' # Widgets',
      '+',
      '+See the demo.',
      '',
    ].join('\n'))
  })

  it('returns stale when the head moved, and does not read files', async () => {
    assert.deepEqual(await provider.diff(ref(7), SHAS.moved, signal()), {
      code: 'stale', message: `the pull request head moved from ${SHAS.moved} to ${SHAS.pr7}`,
    })
    assert.equal(server.requestsFor('GET', /\/files$/).length, 0)
  })

  it('accepts a recorded base without changing the patch, and validates commit arguments', async () => {
    const withBase = await provider.diff(ref(7), SHAS.pr7, signal(), SHAS.pr7Base)
    assert.match(withBase, /^diff --git a\/src\/app\.js b\/src\/app\.js\n/)
    await assert.rejects(provider.diff(ref(7), 'short', signal()), /invalid head commit/)
    await assert.rejects(provider.diff(ref(7), SHAS.pr7, signal(), 'short'), /invalid base commit/)
    assert.equal((await provider.diff(ref(7, { ...repo, host: 'github.com' }), SHAS.pr7, signal())).code, 'unavailable')
  })

  it('reports new files, too_large files, missing patches, and missing pull requests', async () => {
    const newFilePatch = await provider.diff(ref(8), SHAS.pr8, signal())
    assert.equal(newFilePatch, [
      'diff --git a/draft.txt b/draft.txt',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/draft.txt',
      '@@ -0,0 +1 @@',
      '+draft work',
      '',
    ].join('\n'))

    server.files['acme/widgets#7'] = [makeFile({ filename: 'big.bin', additions: '4', deletions: '0', tooLarge: true, sha: SHAS.pr7 })]
    assert.deepEqual(await provider.diff(ref(7), SHAS.pr7, signal()), {
      code: 'too-large', message: 'Gitee marked "big.bin" as too large to diff',
    })

    server.files['acme/widgets#7'] = [{ filename: 'big.txt', additions: '4', deletions: '0', patch: null, sha: SHAS.pr7 }]
    assert.deepEqual(await provider.diff(ref(7), SHAS.pr7, signal()), {
      code: 'too-large', message: 'Gitee returned no unified patch for "big.txt"',
    })

    assert.deepEqual(await provider.diff(ref(999), SHAS.pr7, signal()), {
      code: 'not-found', message: 'Not Found Pull Request',
    })
  })

  it('reads file text through the contents API, decoding base64 and encoding paths', async () => {
    assert.equal(await provider.fileText(ref(7), SHAS.pr7, 'src/app.js', signal()), 'export default { app: "widgets" }\n')
    assert.equal(await provider.fileText(ref(7), SHAS.pr7, 'docs/my file.md', signal()), 'Spaced path content\n')
    assert.equal(await provider.fileText(ref(7), SHAS.pr7, 'empty.txt', signal()), '')
    const contentsRequests = server.requestsFor('GET', /\/contents\//)
    assert.equal(contentsRequests[0].query.ref, SHAS.pr7)
    assert.equal(contentsRequests[1].path, '/repos/acme/widgets/contents/docs/my%20file.md')
    assert.equal(contentsRequests[1].query.ref, SHAS.pr7)
  })

  it('maps directories, missing files, oversized files, bad commits, and unsafe paths', async () => {
    const directory = await provider.fileText(ref(7), SHAS.pr7, 'src', signal())
    assert.equal(directory.code, 'not-found')
    assert.match(directory.message, /is a directory, not a file/)
    assert.deepEqual(await provider.fileText(ref(7), SHAS.pr7, 'missing.txt', signal()), { code: 'not-found', message: 'Not Found' })

    const small = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, maxFileBytes: 8 })
    assert.equal((await small.fileText(ref(7), SHAS.pr7, 'README.md', signal())).code, 'too-large')
    assert.equal(await small.fileText(ref(7), SHAS.pr7, 'empty.txt', signal()), '')

    await assert.rejects(provider.fileText(ref(7), 'short', 'README.md', signal()), /invalid commit/)
    assert.equal((await provider.fileText(ref(7), SHAS.pr7, '../secret', signal())).code, 'not-found')
    assert.equal((await provider.fileText(ref(7, { ...repo, host: 'github.com' }), SHAS.pr7, 'README.md', signal())).code, 'unavailable')

    const bad = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: 'bad-token-for-files', timeoutMs: 2000 })
    const failed = await bad.fileText(ref(7), SHAS.pr7, 'README.md', signal())
    assert.equal(failed.code, 'unauthenticated')
    assert.equal(JSON.stringify(failed).includes('bad-token-for-files'), false)
  })

  it('reads descriptions with normalized labels and label truncation', async () => {
    assert.deepEqual(await provider.readDescription(ref(7), signal()), {
      body: '## Summary\n\nAdds **widgets** demo.\n',
      labels: [{ name: 'enhancement', color: '1f883d' }, { name: 'needs-review', color: 'fbca04' }],
      labelsTruncated: false,
      images: {},
      imagesExpireAt: null,
      createdAt: '2026-12-10T09:00:00+08:00',
    })

    const oneLabel = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, maxLabels: 1 })
    const truncated = await oneLabel.readDescription(ref(7), signal())
    assert.deepEqual(truncated.labels, [{ name: 'enhancement', color: '1f883d' }])
    assert.equal(truncated.labelsTruncated, true)

    server.pr('acme/widgets', 7).created_at = 'not-a-date'
    const invalid = await provider.readDescription(ref(7), signal())
    assert.equal(invalid.code, 'unavailable')
    assert.match(invalid.message, /created_at is not an ISO 8601 time/)
    assert.deepEqual(await provider.readDescription(ref(999), signal()), { code: 'not-found', message: 'Not Found Pull Request' })
  })
})

describe('GiteeProvider configuration, auth modes, environment tokens, and aborts', () => {
  it('validates configuration and keeps the token off enumerable properties', () => {
    assert.throws(() => new GiteeProvider({ hosts: [] }), /hosts must be a non-empty array/)
    assert.throws(() => new GiteeProvider({ hosts: ['https://gitee.com'] }), /invalid host name/)
    assert.throws(() => new GiteeProvider({ timeoutMs: 0 }), /timeoutMs must be a positive integer/)
    assert.throws(() => new GiteeProvider({ timeoutMs: 2_147_483_648 }), /timeoutMs must be a positive integer/)
    assert.throws(() => new GiteeProvider({ maxOutputBytes: 0 }), /maxOutputBytes must be a positive safe integer/)
    assert.throws(() => new GiteeProvider({ maxHeadResults: 101 }), /maxHeadResults must be no greater than 100/)
    assert.throws(() => new GiteeProvider({ authMode: 'basic' }), /authMode must be one of/)
    assert.throws(() => new GiteeProvider({ apiBaseUrl: 'ftp://gitee.com/api/v5' }), /apiBaseUrl must use http or https/)
    assert.throws(() => new GiteeProvider({ apiBaseUrl: 'not a url' }), /apiBaseUrl is not a valid URL/)
    assert.throws(() => new GiteeProvider({ mergeMethods: ['merge', 'fast-forward'] }), /unsupported method/)
    assert.throws(() => new GiteeProvider({ token: 42 }), /token must be a string/)
    assert.throws(() => new GiteeProvider({ tokenEnv: ' ' }), /tokenEnv must be a non-empty/)

    const configured = new GiteeProvider({ token: TOKEN, hosts: ['Gitee.com'] })
    assert.deepEqual(configured.hosts, ['gitee.com'])
    assert.equal(configured.snapshotBatchSize, 8)
    assert.equal(JSON.stringify(configured).includes(TOKEN), false)
    assert.equal(Object.keys(configured).includes('token'), false)
  })

  it('reads a token from a custom environment variable when config.token is absent', async () => {
    const envName = 'DSH_FORGE_GITEE_TEST_TOKEN'
    const previous = process.env[envName]
    process.env[envName] = TOKEN
    try {
      const fromEnv = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, tokenEnv: envName, timeoutMs: 2000 })
      assert.deepEqual(await fromEnv.readiness('gitee.com', signal()), { state: 'ready', message: null, signIn: null })
      assert.equal(server.requests[0].path, '/user')
      assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
    } finally {
      if (previous === undefined) delete process.env[envName]
      else process.env[envName] = previous
    }
  })

  it('supports bearer auth without putting the token in a URL', async () => {
    const bearer = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, authMode: 'bearer', timeoutMs: 2000 })
    const snapshot = (await bearer.fetch([ref(7)], signal())).get(changeRequestKey(ref(7)))
    assert.equal(snapshot.title, 'Add widgets demo')
    assert.equal(server.requests.length, 3)
    for (const entry of server.requests) {
      assert.equal(entry.auth, 'bearer')
      assert.equal('access_token' in entry.query, false)
    }
    assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
    assert.deepEqual(await bearer.readiness('gitee.com', signal()), { state: 'ready', message: null, signIn: null })
  })

  it('aborts an in-flight fetch promptly with the caller reason', async () => {
    server.delayNext('GET', /\/pulls\/7$/, 500)
    const controller = new AbortController()
    const started = Date.now()
    const pending = provider.fetch([ref(7)], controller.signal)
    setTimeout(() => controller.abort(new Error('cancelled by test')), 25)
    await assert.rejects(pending, /cancelled by test/)
    assert.ok(Date.now() - started < 450, `abort took ${Date.now() - started}ms`)
  })

  it('rejects a pre-aborted signal without sending a request', async () => {
    const controller = new AbortController()
    controller.abort(new Error('already aborted'))
    await assert.rejects(provider.fetch([ref(7)], controller.signal), /already aborted/)
    assert.equal(server.requests.length, 0)
  })

  it('aborts a check-run read promptly', async () => {
    server.delayNext('GET', /\/check-runs$/, 500)
    const controller = new AbortController()
    const started = Date.now()
    const pending = provider.fetch([ref(7)], controller.signal)
    setTimeout(() => controller.abort(new Error('checks cancelled')), 30)
    await assert.rejects(pending, /checks cancelled/)
    assert.ok(Date.now() - started < 450, `abort took ${Date.now() - started}ms`)
  })
})
