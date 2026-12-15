import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { MockGiteeServer } from './mock-gitee.mjs'
import { SHAS, TOKEN } from './fixtures.mjs'
import { GiteeProvider } from '../src/index.js'

const repo = { forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets' }
const UNSET_TOKEN_ENV = 'DSH_FORGE_GITEE_TEST_UNSET_TOKEN'
const otherRepo = { forge: 'gitee', host: 'gitee.com', owner: 'other', name: 'project' }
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
  provider = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, timeoutMs: 2000 })
})

afterEach(async () => {
  await server?.close()
  server = undefined
  provider = undefined
})

describe('GiteeProvider.readiness', () => {
  it('probes /user with a configured token and reports ready', async () => {
    assert.deepEqual(await provider.readiness('gitee.com', signal()), { state: 'ready', message: null, signIn: null })
    assert.deepEqual(server.requests.map(entry => `${entry.method} ${entry.path}`), ['GET /user'])
    assert.equal(server.requests[0].auth, 'query')
    assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
  })

  it('reports unauthenticated without a token or with a rejected token, naming no sign-in command', async () => {
    const anonymous = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, tokenEnv: UNSET_TOKEN_ENV, timeoutMs: 2000 })
    const noToken = await anonymous.readiness('gitee.com', signal())
    assert.equal(noToken.state, 'unauthenticated')
    assert.match(noToken.message, /No Gitee access token is configured/)
    assert.equal(noToken.signIn, null)
    assert.equal(server.requests.length, 0)

    const wrong = 'wrong-token-readiness'
    const rejected = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: wrong, timeoutMs: 2000 })
    const bad = await rejected.readiness('gitee.com', signal())
    assert.equal(bad.state, 'unauthenticated')
    assert.equal(bad.message, '登录失效，无权限访问该资源')
    assert.equal(bad.signIn, null)
    assert.equal(JSON.stringify(bad).includes(wrong), false)
    assert.equal(server.requests[0].auth, 'query-invalid')
  })

  it('reports unavailable for an unconfigured host, a failed probe, or an unreachable API', async () => {
    const unserved = await provider.readiness('github.com', signal())
    assert.equal(unserved.state, 'unavailable')
    assert.match(unserved.message, /host "github\.com" is not configured/)
    assert.equal(server.requests.length, 0)

    server.failNext('GET', '/user', { status: 500, body: { message: 'user down' } })
    const failed = await provider.readiness('gitee.com', signal())
    assert.equal(failed.state, 'unavailable')
    assert.equal(failed.message, 'user down')

    server.failNext('GET', '/user', { status: 403, body: '403 Forbidden (Rate Limit Exceeded)' })
    const limited = await provider.readiness('gitee.com', signal())
    assert.equal(limited.state, 'unavailable')
    assert.match(limited.message, /Rate Limit Exceeded/)

    const port = await unusedPort()
    const offline = new GiteeProvider({ apiBaseUrl: `http://127.0.0.1:${port}/api/v5`, token: TOKEN, timeoutMs: 400 })
    const unreachable = await offline.readiness('gitee.com', signal())
    assert.equal(unreachable.state, 'unavailable')
    assert.match(unreachable.message, /Gitee request failed/)
  })
})

describe('GiteeProvider.findByHead', () => {
  it('finds same-repository pull requests by head branch and excludes forks', async () => {
    const found = await provider.findByHead(repo, 'feature/demo', signal())
    assert.deepEqual(found, [ref(7)])
    const detail = server.requestsFor('GET', /\/repos\/acme\/widgets$/)
    const list = server.requestsFor('GET', /\/repos\/acme\/widgets\/pulls$/)
    assert.equal(detail.length, 1)
    assert.equal(list.length, 1)
    assert.deepEqual(list[0].query, {
      state: 'open', head: 'feature/demo', sort: 'created', direction: 'desc', per_page: '20', access_token: '[redacted]',
    })
    assert.equal(server.requests.filter(entry => entry.path === '/repos/acme/widgets/pulls/11').length, 0)

    // A fork whose head.repo is reported as a bare repo string is excluded too.
    server.pr('acme/widgets', 11).head.repo = 'forker/widgets'
    assert.deepEqual(await provider.findByHead(repo, 'feature/demo', signal()), [ref(7)])
    assert.equal(server.requestsFor('GET', /\/pulls$/).length, 2)
  })

  it('returns no results for the default branch without listing pull requests', async () => {
    assert.deepEqual(await provider.findByHead(repo, 'main', signal()), [])
    assert.equal(server.requestsFor('GET', /\/pulls$/).length, 0)
    assert.equal(server.requestsFor('GET', /\/repos\/acme\/widgets$/).length, 1)
  })

  it('works for another repository and returns no results for closed heads', async () => {
    assert.deepEqual(await provider.findByHead(otherRepo, 'topic/other', signal()), [ref(3, otherRepo)])
    assert.deepEqual(await provider.findByHead(repo, 'feature/closed', signal()), [])
  })

  it('rejects unconfigured hosts, unknown repositories, invalid input, and failed lookups', async () => {
    await assert.rejects(provider.findByHead({ ...repo, host: 'github.com' }, 'topic', signal()), /is not configured/)
    await assert.rejects(provider.findByHead({ ...repo, name: 'missing' }, 'topic', signal()), /Not Found Project/)
    await assert.rejects(provider.findByHead({ ...repo, owner: '..' }, 'topic', signal()), /invalid repository/)
    await assert.rejects(provider.findByHead(repo, '  ', signal()), /branch must be a non-empty string/)
    assert.equal(server.requests.length, 1) // only the missing-repository probe reached the mock

    server.failNext('GET', /\/repos\/acme\/widgets\/pulls$/, { status: 403, body: '403 Forbidden (Rate Limit Exceeded)' })
    await assert.rejects(provider.findByHead(repo, 'feature/demo', signal()), /Rate Limit Exceeded/)
  })

  it('stops a lookup when the signal aborts', async () => {
    server.delayNext('GET', /\/repos\/acme\/widgets$/, 500)
    const controller = new AbortController()
    const started = Date.now()
    const pending = provider.findByHead(repo, 'feature/demo', controller.signal)
    setTimeout(() => controller.abort(new Error('findByHead cancelled')), 25)
    await assert.rejects(pending, /findByHead cancelled/)
    assert.ok(Date.now() - started < 450, `abort took ${Date.now() - started}ms`)
  })
})

describe('GiteeProvider.markReady', () => {
  it('clears the draft flag on a draft pull request with one authenticated PATCH', async () => {
    assert.equal(await provider.markReady(ref(8), signal()), undefined)
    assert.equal(server.pr('acme/widgets', 8).draft, false)
    const patches = server.requestsFor('PATCH', /\/pulls\/8$/)
    assert.equal(patches.length, 1)
    assert.equal(patches[0].auth, 'query')
    assert.deepEqual(patches[0].body, { draft: 'false' })
    assert.deepEqual(patches[0].query, { access_token: '[redacted]' })
    assert.equal(server.requestsFor('GET', /\/pulls\/8$/).length, 1)
    assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
  })

  it('resolves undefined without writing when the pull request is already ready', async () => {
    assert.equal(await provider.markReady(ref(7), signal()), undefined)
    assert.equal(server.requestsFor('PATCH', /\/pulls\/7$/).length, 0)
    assert.equal(server.requestsFor('GET', /\/pulls\/7$/).length, 1)
  })

  it('requires a token and reports a rejected credential as unauthenticated', async () => {
    const anonymous = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, tokenEnv: UNSET_TOKEN_ENV, timeoutMs: 2000 })
    const noToken = await anonymous.markReady(ref(8), signal())
    assert.equal(noToken.code, 'unauthenticated')
    assert.match(noToken.message, /No Gitee access token is configured/)
    assert.equal(server.requests.length, 0)

    const wrong = 'wrong-token-mark-ready'
    const rejected = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: wrong, timeoutMs: 2000 })
    const bad = await rejected.markReady(ref(8), signal())
    assert.equal(bad.code, 'unauthenticated')
    assert.equal(server.requestsFor('PATCH', /\/pulls\/8$/).length, 0)
    assert.equal(JSON.stringify(bad).includes(wrong), false)
  })

  it('maps missing pull requests, refusals, and ambiguous writes', async () => {
    assert.deepEqual(await provider.markReady(ref(999), signal()), { code: 'failed', message: 'Not Found Pull Request' })

    server.failNext('PATCH', /\/pulls\/8$/, { status: 500, body: { message: 'patch failed' } })
    assert.deepEqual(await provider.markReady(ref(8), signal()), { code: 'unknown', message: 'patch failed' })
    assert.equal(server.pr('acme/widgets', 8).draft, true)

    server.failNext('PATCH', /\/pulls\/8$/, { status: 403, body: { message: 'Forbidden' } })
    assert.deepEqual(await provider.markReady(ref(8), signal()), { code: 'failed', message: 'Forbidden' })

    server.failNext('PATCH', /\/pulls\/8$/, { status: 422, body: { message: '草稿状态不允许修改' } })
    assert.deepEqual(await provider.markReady(ref(8), signal()), { code: 'failed', message: '草稿状态不允许修改' })

    server.failNext('PATCH', /\/pulls\/8$/, { status: 200, body: { ...server.pr('acme/widgets', 8), draft: true } })
    const stillDraft = await provider.markReady(ref(8), signal())
    assert.equal(stillDraft.code, 'failed')
    assert.match(stillDraft.message, /still reports the pull request as a draft/)
  })
})

describe('GiteeProvider.merge', () => {
  it('merges with the requested method while the head matches', async () => {
    assert.equal(await provider.merge(ref(7), { method: 'squash', headSha: SHAS.pr7 }, signal()), undefined)
    const pr = server.pr('acme/widgets', 7)
    assert.equal(pr.state, 'merged')
    assert.equal(pr.merged_at, '2026-12-15T12:00:00+08:00')
    const puts = server.requestsFor('PUT', /\/pulls\/7\/merge$/)
    assert.equal(puts.length, 1)
    assert.equal(puts[0].auth, 'query')
    assert.deepEqual(puts[0].body, { merge_method: 'squash' })
    assert.deepEqual(puts[0].query, { access_token: '[redacted]' })
    assert.equal(server.requestsFor('GET', /\/pulls\/7$/).length, 1)
    assert.equal(JSON.stringify(server.requests).includes(TOKEN), false)
  })

  it('refuses a moved head before writing and rejects malformed input', async () => {
    assert.deepEqual(await provider.merge(ref(7), { method: 'merge', headSha: SHAS.moved }, signal()), {
      code: 'stale', message: `the pull request head moved from ${SHAS.moved} to ${SHAS.pr7}`,
    })
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 0)

    const badMethod = await provider.merge(ref(7), { method: 'fast-forward', headSha: SHAS.pr7 }, signal())
    assert.equal(badMethod.code, 'failed')
    assert.match(badMethod.message, /does not support merge method/)
    await assert.rejects(provider.merge(ref(7), { method: 'merge', headSha: 'short' }, signal()), /invalid head commit/)

    assert.equal((await provider.merge(ref(10), { method: 'merge', headSha: SHAS.pr10 }, signal())).code, 'failed')
    assert.deepEqual(await provider.merge(ref(999), { method: 'merge', headSha: SHAS.pr7 }, signal()), {
      code: 'failed', message: 'Not Found Pull Request',
    })
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 0)
  })

  it('treats an already merged pull request at the confirmed head as merged and another head as stale', async () => {
    assert.equal(await provider.merge(ref(9), { method: 'merge', headSha: SHAS.pr9 }, signal()), undefined)
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 0)
    const otherHead = await provider.merge(ref(9), { method: 'merge', headSha: SHAS.moved }, signal())
    assert.equal(otherHead.code, 'stale')
    assert.match(otherHead.message, /already merged/)
  })

  it('requires a token and maps a rejected credential to unauthenticated', async () => {
    const anonymous = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, tokenEnv: UNSET_TOKEN_ENV, timeoutMs: 2000 })
    const noToken = await anonymous.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.equal(noToken.code, 'unauthenticated')
    assert.equal(server.requests.length, 0)

    const wrong = 'wrong-token-merge'
    const rejected = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: wrong, timeoutMs: 2000 })
    const bad = await rejected.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.equal(bad.code, 'unauthenticated')
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 0)
    assert.equal(JSON.stringify(bad).includes(wrong), false)
  })

  it('reports a refusal with the same head as failed and a moved head after refusal as stale', async () => {
    server.mergeBehavior = 'conflict'
    const conflict = await provider.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.equal(conflict.code, 'failed')
    assert.equal(conflict.message, 'Pull Request 无法合并：存在冲突')
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 1)
    assert.equal(server.requestsFor('GET', /\/pulls\/7$/).length, 2)

    server.mergeBehavior = 'head-moved'
    const raced = await provider.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.equal(raced.code, 'stale')
    assert.match(raced.message, /head moved/)
    assert.equal(server.pr('acme/widgets', 7).head.sha, SHAS.moved)

    // Put the head back for a refusal at the confirmed head.
    server.pr('acme/widgets', 7).head.sha = SHAS.pr7
    server.mergeBehavior = 'conflict'
    server.mergeHandler = () => ({ status: 403, body: { message: 'Forbidden' } })
    const forbidden = await provider.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.equal(forbidden.code, 'failed')
    assert.equal(forbidden.message, 'Forbidden')
  })

  it('reconciles an ambiguous write: unknown when still open, merged when the re-read confirms it', async () => {
    server.mergeBehavior = 'server-error'
    const unknown = await provider.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal())
    assert.deepEqual(unknown, { code: 'unknown', message: 'Gitee internal error' })
    assert.equal(server.requestsFor('PUT', /\/merge$/).length, 1)
    assert.equal(server.requestsFor('GET', /\/pulls\/7$/).length, 2)

    server.mergeBehavior = 'server-error-merged'
    assert.equal(await provider.merge(ref(7), { method: 'merge', headSha: SHAS.pr7 }, signal()), undefined)
    assert.equal(server.pr('acme/widgets', 7).state, 'merged')

    // Pull request 7 is merged now; use 12 to exercise a reconcile read that also fails.
    server.mergeBehavior = 'server-error'
    server.mergeHandler = (pr, method, mock) => {
      mock.failNext('GET', /\/pulls\/12$/, { status: 500, body: { message: 'reconcile down' } })
      return { status: 500, body: { message: 'merge exploded' } }
    }
    const unconfirmed = await provider.merge(ref(12), { method: 'merge', headSha: SHAS.pr12 }, signal())
    assert.deepEqual(unconfirmed, { code: 'unknown', message: 'merge exploded' })
  })
})
