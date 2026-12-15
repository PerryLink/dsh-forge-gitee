import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildPatchFromFiles, checkState, descriptionFromGitee, mapChecks, mergeabilityOf, normalizeCheckRuns, normalizeLabelColor,
  reviewersOf, rollupOf, snapshotFromGitee, stateOf, sumFileChanges,
} from '../src/mapping.js'
import { sanitizeDiagnostic } from '../src/http.js'

const SHAS = { head: 'a'.repeat(40), base: 'b'.repeat(40) }

describe('pure Gitee mappings', () => {
  it('maps Gitee check statuses and conclusions onto DSH check states', () => {
    assert.equal(checkState('expected', null), 'pending')
    assert.equal(checkState('queued', null), 'pending')
    assert.equal(checkState('in_progress', 'success'), 'pending')
    assert.equal(checkState('completed', 'success'), 'success')
    assert.equal(checkState('completed', 'failure'), 'failure')
    assert.equal(checkState('completed', 'timed_out'), 'failure')
    assert.equal(checkState('completed', 'action_required'), 'failure')
    assert.equal(checkState('completed', 'startup_failure'), 'failure')
    assert.equal(checkState('completed', 'cancelled'), 'cancelled')
    assert.equal(checkState('completed', 'skipped'), 'skipped')
    assert.equal(checkState('completed', 'neutral'), 'neutral')
    assert.equal(checkState('completed', 'mystery'), 'pending')
    assert.equal(checkState('completed', null), 'pending')
    assert.equal(checkState(undefined, 'success'), 'success')
  })

  it('derives the check rollup, keeping cancelled checks non-passing', () => {
    assert.equal(rollupOf([]), 'none')
    assert.equal(rollupOf([{ state: 'success' }, { state: 'skipped' }]), 'success')
    assert.equal(rollupOf([{ state: 'success' }, { state: 'pending' }]), 'pending')
    assert.equal(rollupOf([{ state: 'success' }, { state: 'failure' }]), 'failure')
    assert.equal(rollupOf([{ state: 'success' }, { state: 'cancelled' }]), 'failure')
  })

  it('normalizes both check-run response shapes', () => {
    assert.deepEqual(normalizeCheckRuns({ total_count: 2, check_runs: [{ id: 1 }, { id: 2 }] }), {
      total: 2, checkRuns: [{ id: 1 }, { id: 2 }],
    })
    assert.deepEqual(normalizeCheckRuns([{ id: 1 }]), { total: 1, checkRuns: [{ id: 1 }] })
    assert.deepEqual(normalizeCheckRuns({ check_runs: [] }), { total: 0, checkRuns: [] })
    assert.throws(() => normalizeCheckRuns({ total_count: 1 }), /check runs are not an array/)
  })

  it('maps check runs with null workflows and rerun identities', () => {
    const mapped = mapChecks({
      checkRuns: [{
        id: 5, name: 'unit', status: 'completed', conclusion: 'success', html_url: 'https://example.test/check/5',
        started_at: '2026-12-14T09:00:00+08:00', completed_at: '2026-12-14T09:01:00+08:00',
      }],
      total: 1,
      complete: false,
    })
    assert.deepEqual(mapped, {
      checks: [{
        name: 'unit', state: 'success', url: 'https://example.test/check/5', workflow: null,
        startedAt: '2026-12-14T09:00:00+08:00', completedAt: '2026-12-14T09:01:00+08:00', rerun: null,
      }],
      checksRollup: 'success',
      checksTruncated: false,
    })
    assert.equal(mapChecks({ checkRuns: [{ name: 'x', status: 'completed', conclusion: 'failure' }], total: 3, complete: false }).checksTruncated, true)
    assert.equal(mapChecks({ checkRuns: [{ name: 'x' }, { name: 'y' }, { name: 'z' }], total: 3, complete: true }).checksTruncated, false)
  })

  it('sums string and numeric file additions/deletions', () => {
    assert.deepEqual(sumFileChanges([{ additions: '3', deletions: '1' }, { additions: 2, deletions: 0 }, {}]), {
      additions: 5, deletions: 1,
    })
    assert.throws(() => sumFileChanges([{ additions: 'x', deletions: '0' }]), /non-negative integer/)
    assert.throws(() => sumFileChanges([{ additions: '-1', deletions: '0' }]), /non-negative integer/)
    assert.throws(() => sumFileChanges({}), /files are not an array/)
  })

  it('builds a unified patch with a/ and b/ prefixes from per-file patches', () => {
    const built = buildPatchFromFiles([
      {
        filename: 'src/a.js', old_path: 'src/a.js', new_path: 'src/a.js', additions: '2', deletions: '1',
        patch: { diff: '@@ -1,2 +1,3 @@\n-old\n+new\n+more' },
      },
      {
        filename: 'new.txt', old_path: 'new.txt', new_path: 'new.txt', additions: '1', deletions: '0',
        new_file: true, patch: { diff: '@@ -0,0 +1 @@\n+hello' },
      },
    ])
    assert.equal(built.ok, true)
    assert.equal(built.patch, [
      'diff --git a/src/a.js b/src/a.js',
      '--- a/src/a.js',
      '+++ b/src/a.js',
      '@@ -1,2 +1,3 @@',
      '-old',
      '+new',
      '+more',
      'diff --git a/new.txt b/new.txt',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/new.txt',
      '@@ -0,0 +1 @@',
      '+hello',
      '',
    ].join('\n'))
  })

  it('supports deleted, renamed, and self-headed patches', () => {
    const built = buildPatchFromFiles([
      {
        filename: 'old.txt', old_path: 'old.txt', new_path: 'old.txt', additions: '0', deletions: '1',
        deleted_file: true, patch: { diff: '@@ -1 +0,0 @@\n-bye' },
      },
      {
        filename: 'renamed.txt', old_path: 'before.txt', new_path: 'renamed.txt', additions: '1', deletions: '0',
        renamed_file: true, patch: { diff: '@@ -0,0 +1 @@\n+renamed' },
      },
      { filename: 'full.txt', additions: '1', deletions: '0', patch: '--- a/full.txt\n+++ b/full.txt\n@@ -0,0 +1 @@\n+full' },
    ])
    assert.equal(built.ok, true)
    assert.match(built.patch, /diff --git a\/old\.txt b\/old\.txt\ndeleted file mode 100644\n--- a\/old\.txt\n\+\+\+ \/dev\/null/)
    assert.match(built.patch, /diff --git a\/before\.txt b\/renamed\.txt\nrename from before\.txt\nrename to renamed\.txt/)
    assert.match(built.patch, /diff --git a\/full\.txt b\/full\.txt\n--- a\/full\.txt\n\+\+\+ b\/full\.txt/)
  })

  it('reports too-large for Gitee too_large files and files with changes but no patch, and skips binary no-change files', () => {
    assert.deepEqual(buildPatchFromFiles([{ filename: 'big.bin', additions: '9', deletions: '0', too_large: true, patch: null }]), {
      ok: false, failure: { code: 'too-large', message: 'Gitee marked "big.bin" as too large to diff' },
    })
    assert.deepEqual(buildPatchFromFiles([{ filename: 'big.txt', additions: '4', deletions: '0', patch: null }]), {
      ok: false, failure: { code: 'too-large', message: 'Gitee returned no unified patch for "big.txt"' },
    })
    assert.deepEqual(buildPatchFromFiles([{ filename: 'image.png', additions: '0', deletions: '0', patch: null }]), { ok: true, patch: '' })
    assert.deepEqual(buildPatchFromFiles([]), { ok: true, patch: '' })
  })

  it('normalizes label colors to six lowercase hex digits or null', () => {
    assert.equal(normalizeLabelColor('#1F883D'), '1f883d')
    assert.equal(normalizeLabelColor('fbca04'), 'fbca04')
    assert.equal(normalizeLabelColor('#abc'), 'aabbcc')
    assert.equal(normalizeLabelColor('red'), null)
    assert.equal(normalizeLabelColor(undefined), null)
  })

  it('maps lifecycle state and mergeability', () => {
    assert.equal(stateOf({ state: 'open' }), 'open')
    assert.equal(stateOf({ state: 'closed' }), 'closed')
    assert.equal(stateOf({ state: 'merged' }), 'merged')
    assert.equal(stateOf({ state: 'closed', merged_at: '2026-12-12T12:00:00+08:00' }), 'merged')
    assert.throws(() => stateOf({ state: 'draft' }), /unknown pull request state/)
    assert.equal(mergeabilityOf({ mergeable: true }), 'mergeable')
    assert.equal(mergeabilityOf({ mergeable: false }), 'conflicting')
    assert.equal(mergeabilityOf({}), 'unknown')
  })

  it('maps assigned reviewers, excluding the author and marking truncation', () => {
    const pr = {
      assignees_number: 3,
      assignees: [
        { login: 'alice', avatar_url: 'https://gitee.com/a.png' },
        { login: 'alice', avatar_url: 'https://gitee.com/a2.png' },
        { login: 'author' },
        { login: 'bob', avatar_url: '' },
      ],
    }
    assert.deepEqual(reviewersOf(pr, 'author', 25), {
      reviewers: [
        { kind: 'user', login: 'alice', avatarUrl: 'https://gitee.com/a.png', requested: true, codeOwner: false, verdict: null, reviewedSha: null },
        { kind: 'user', login: 'bob', avatarUrl: null, requested: true, codeOwner: false, verdict: null, reviewedSha: null },
      ],
      reviewersTruncated: true,
    })
    const capped = reviewersOf({ assignees_number: 2, assignees: [{ login: 'a' }, { login: 'b' }] }, null, 1)
    assert.equal(capped.reviewers.length, 1)
    assert.equal(capped.reviewersTruncated, true)
  })

  it('rejects malformed snapshots with an explicit diagnostic', () => {
    const ref = { repository: { forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets' }, number: 7 }
    const basePr = {
      number: 7, title: 'T', state: 'open', draft: false, updated_at: '2026-12-14T10:00:00+08:00',
      head: { ref: 'topic', sha: SHAS.head }, base: { ref: 'main', sha: SHAS.base },
      user: { login: 'author' }, assignees: [], assignees_number: 0, labels: [],
    }
    const checkData = { checkRuns: [], total: 0, complete: false }
    const options = { mergeMethods: ['merge', 'squash', 'rebase'], maxReviewers: 25 }
    const good = snapshotFromGitee({ ref, pr: basePr, filesSummary: { additions: 0, deletions: 0 }, checkData, options })
    assert.equal(good.headSha, SHAS.head)
    assert.equal(good.baseSha, SHAS.base)
    assert.equal('stateChanges' in good, false)
    assert.equal('autoMerge' in good, false)
    assert.equal(good.mergeReady, false) // can_merge_check is absent, so readiness is conservative

    assert.throws(() => snapshotFromGitee({ ref, pr: { ...basePr, head: { ref: 'topic', sha: 'short' } }, filesSummary: { additions: 0, deletions: 0 }, checkData, options }), /head\.sha is not a full commit/)
    assert.throws(() => snapshotFromGitee({ ref, pr: { ...basePr, updated_at: 'yesterday' }, filesSummary: { additions: 0, deletions: 0 }, checkData, options }), /updated_at is not an ISO 8601 time/)
    assert.throws(() => snapshotFromGitee({ ref, pr: { ...basePr, number: 8 }, filesSummary: { additions: 0, deletions: 0 }, checkData, options }), /does not match requested/)
    assert.throws(() => snapshotFromGitee({ ref, pr: { ...basePr, state: 'draft' }, filesSummary: { additions: 0, deletions: 0 }, checkData, options }), /unknown pull request state/)
    assert.throws(() => snapshotFromGitee({ ref, pr: { ...basePr, title: null }, filesSummary: { additions: 0, deletions: 0 }, checkData, options }), /title is missing/)
  })

  it('maps descriptions with label truncation and no rewritten images', () => {
    const description = descriptionFromGitee({
      body: 'Hello', created_at: '2026-12-10T09:00:00+08:00',
      labels: [{ name: 'bug', color: '#ff0000' }, 'legacy', { name: 'no-color' }, { name: 'bad', color: 'nope' }],
    }, { maxLabels: 2 })
    assert.deepEqual(description, {
      body: 'Hello',
      labels: [{ name: 'bug', color: 'ff0000' }, { name: 'legacy', color: null }],
      labelsTruncated: true,
      images: {},
      imagesExpireAt: null,
      createdAt: '2026-12-10T09:00:00+08:00',
    })
    assert.throws(() => descriptionFromGitee({ body: null, created_at: 'bad' }, { maxLabels: 2 }), /created_at is not an ISO 8601 time/)
  })

  it('redacts tokens and access_token values from diagnostics', () => {
    const token = 'super-secret-token'
    assert.equal(sanitizeDiagnostic(`bad token ${token} and access_token=${token}`, token), 'bad token [redacted] and access_token=[redacted]')
    assert.equal(sanitizeDiagnostic('<html>login</html>', token), '')
    assert.equal(sanitizeDiagnostic('x'.repeat(500), token).length, 400)
  })
})
