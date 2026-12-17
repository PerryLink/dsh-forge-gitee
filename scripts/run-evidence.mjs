#!/usr/bin/env node
/**
 * Run the provider against the loopback mock Gitee server and write sanitized evidence.
 *
 * No request reaches gitee.com and no real credential is used. The mock token is checked
 * against the serialized evidence and the script refuses to write if it would leak.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as ForgeGitee from '../src/index.js'
import { GiteeProvider, changeRequestKey } from '../src/index.js'
import { MockGiteeServer } from '../test/mock-gitee.mjs'
import { SHAS, TOKEN } from '../test/fixtures.mjs'
import { dshAvailable, dshForgeVersion, loadDshForge } from '../test/dsh-host.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = dirname(here)
const evidenceDir = join(root, 'evidence')

const repo = { forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets' }
const ref = (number, repository = repo) => ({ repository, number })
const signal = new AbortController().signal

const server = await new MockGiteeServer().start()
try {
  // ---------------------------------------------------------------------------------------------
  // Phase 1: real DSH 0.3.0-rc.3 ForgeService + Cordis plugin, watching through ctx.forge.
  // ---------------------------------------------------------------------------------------------
  let dshIntegration = { available: dshAvailable, forgeVersion: dshForgeVersion }
  if (dshAvailable) {
    const dsh = await loadDshForge()
    const ctx = new dsh.Context()
    await ctx.plugin(dsh.ForgeService, { activeIntervalMs: 60_000, idleIntervalMs: 60_000, fetchTimeoutMs: 5000 })
    await ctx.plugin(ForgeGitee, { apiBaseUrl: server.apiBaseUrl, token: TOKEN, timeoutMs: 5000 })
    let unwatch
    const update = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('DSH watch did not deliver a snapshot in time')), 10_000)
      unwatch = ctx.forge.watch(ref(7), delivered => {
        clearTimeout(timer)
        resolve(delivered)
      }, { maxAgeMs: 0 })
    })
    const latest = ctx.forge.latest(ref(7))
    const unsupported = await ctx.forge.readActivity(ref(7), signal)
    dshIntegration = {
      available: true,
      forgeVersion: dshForgeVersion,
      describe: ctx.forge.describe('gitee'),
      watch: {
        key: update.key,
        keyMatchesRegistry: update.key === dsh.changeRequestKey(ref(7)),
        title: update.snapshot.title,
        state: update.snapshot.state,
        mergeReady: update.snapshot.mergeReady,
        checksRollup: update.snapshot.checksRollup,
        latestMatches: latest?.snapshot?.title === update.snapshot.title,
      },
      unsupportedReadActivity: unsupported,
    }
    unwatch?.()
    await ctx.fiber.dispose()
    server.requests.length = 0
  }

  // ---------------------------------------------------------------------------------------------
  // Phase 2: provider library reads and writes against the same loopback mock.
  // ---------------------------------------------------------------------------------------------
  const provider = new GiteeProvider({ apiBaseUrl: server.apiBaseUrl, token: TOKEN, timeoutMs: 5000 })

  const mapping = {
    remoteHttps: provider.repositoryFromRemote('https://gitee.com/acme/widgets.git'),
    remoteSsh: provider.repositoryFromRemote('git@gitee.com:acme/widgets.git'),
    changeRequestUrl: provider.changeRequestFromUrl('https://gitee.com/acme/widgets/pulls/7/files'),
    canonicalUrl: provider.changeRequestUrl(ref(7)),
    fileUrl: provider.fileUrl(ref(7), SHAS.pr7, 'docs/my file.md'),
  }

  const batch = await provider.fetch([ref(7), ref(8), ref(999)], signal)
  const snapshot7 = batch.get(changeRequestKey(ref(7)))
  const snapshot8 = batch.get(changeRequestKey(ref(8)))
  const snapshotMissing = batch.get(changeRequestKey(ref(999)))

  const diff = await provider.diff(ref(7), SHAS.pr7, signal)
  const staleDiff = await provider.diff(ref(7), SHAS.moved, signal)
  const fileText = await provider.fileText(ref(7), SHAS.pr7, 'docs/my file.md', signal)
  const description = await provider.readDescription(ref(7), signal)
  const byHead = await provider.findByHead(repo, 'feature/demo', signal)
  const readiness = await provider.readiness('gitee.com', signal)

  const markReady = await provider.markReady(ref(8), signal)
  const draftAfterMarkReady = server.pr('acme/widgets', 8).draft
  const merge = await provider.merge(ref(7), { method: 'squash', headSha: SHAS.pr7 }, signal)
  const stateAfterMerge = server.pr('acme/widgets', 7).state

  const requests = server.requests
  const evidence = {
    generatedAt: new Date().toISOString(),
    provider: { forge: 'gitee', label: 'Gitee', changeRequestNoun: 'pull-request', hosts: provider.hosts, snapshotBatchSize: provider.snapshotBatchSize },
    mock: {
      target: 'loopback only (127.0.0.1); no gitee.com request was made',
      host: server.host,
      port: server.port,
      auth: 'mock token sent and redacted; token value never recorded',
      requestCount: requests.length,
    },
    dshIntegration,
    results: {
      mapping,
      snapshots: {
        openReady: snapshot7,
        draftConflicting: snapshot8,
        missingPullRequest: snapshotMissing,
      },
      diff: {
        text: diff,
        staleCheck: staleDiff,
      },
      fileText,
      description,
      findByHead: byHead,
      readiness,
      actions: {
        markReady: { result: markReady === undefined ? 'accepted (undefined)' : markReady, draftAfter: draftAfterMarkReady },
        merge: { result: merge === undefined ? 'accepted (undefined)' : merge, stateAfter: stateAfterMerge },
      },
    },
    requests,
    assertions: {
      tokenAbsentFromEvidence: true,
      snapshotsMatchExpectedStatus: snapshot7.state === 'open' && snapshot8.draft === true && snapshotMissing.code === 'not-found',
      diffHasABPrefixes: typeof diff === 'string' && diff.startsWith('diff --git a/src/app.js b/src/app.js\n'),
      staleDiffDetected: staleDiff.code === 'stale',
      actionWritesApplied: draftAfterMarkReady === false && stateAfterMerge === 'merged',
    },
  }

  const serialized = JSON.stringify(evidence)
  if (serialized.includes(TOKEN)) throw new Error('evidence would contain the mock token; refusing to write')
  for (const request of requests) {
    if (JSON.stringify(request).includes('access_token": "') && !JSON.stringify(request).includes('access_token": "[redacted]"')) {
      throw new Error('a request recorded a raw access_token; refusing to write')
    }
  }

  await mkdir(evidenceDir, { recursive: true })
  await writeFile(join(evidenceDir, 'mock-evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`, 'utf8')

  console.log(`mock evidence written: evidence/mock-evidence.json (${requests.length} requests)`)
  console.log(`dsh integration: ${dshIntegration.available ? `ForgeService ${dshIntegration.forgeVersion}, watch key ${dshIntegration.watch?.key}` : 'skipped (DSH checkout not found)'}`)
  console.log(`snapshot open: state=${snapshot7.state} draft=${snapshot7.draft} mergeReady=${snapshot7.mergeReady} checks=${snapshot7.checksRollup} additions=${snapshot7.additions} deletions=${snapshot7.deletions}`)
  console.log(`snapshot draft: draft=${snapshot8.draft} mergeability=${snapshot8.mergeability} reviewersTruncated=${snapshot8.reviewersTruncated}`)
  console.log(`diff: ${typeof diff === 'string' ? `${diff.split('\n').length} lines` : JSON.stringify(diff)}; stale=${staleDiff.code}`)
  console.log(`actions: markReady=${markReady === undefined ? 'ok' : JSON.stringify(markReady)} draftAfter=${draftAfterMarkReady}; merge=${merge === undefined ? 'ok' : JSON.stringify(merge)} stateAfter=${stateAfterMerge}`)
  console.log(`token leak check: absent from evidence (${TOKEN.length}-char mock token)`)
} finally {
  await server.close()
}
