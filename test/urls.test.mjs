import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  GiteeProvider, changeRequestKey, encodePath, isCommit, parseChangeRequestUrl, parseRemoteUrl,
} from '../src/index.js'

const repo = (overrides = {}) => ({ forge: 'gitee', host: 'gitee.com', owner: 'Acme', name: 'Widgets', ...overrides })

describe('remote and pull request URLs', () => {
  it('parses HTTPS, SSH, git, and scp remotes for gitee.com', () => {
    const provider = new GiteeProvider()
    const expected = { forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets' }
    for (const url of [
      'https://gitee.com/acme/widgets',
      'https://gitee.com/acme/widgets.git',
      'https://gitee.com/acme/widgets/',
      'https://gitee.com/acme/widgets.git/',
      'http://gitee.com/acme/widgets.git',
      'https://user@gitee.com/acme/widgets.git',
      'git@gitee.com:acme/widgets.git',
      'git@gitee.com:acme/widgets',
      'ssh://git@gitee.com:22/acme/widgets.git',
      'ssh://git@gitee.com/acme/widgets.git',
      'git://gitee.com/acme/widgets',
    ]) {
      assert.deepEqual(provider.repositoryFromRemote(url), expected, url)
    }
  })

  it('accepts configured hosts only and keeps HTTP ports in the host identity', () => {
    const provider = new GiteeProvider({ hosts: ['gitee.com', 'gitee.example.test', 'gitee.com:8443'] })
    assert.deepEqual(provider.repositoryFromRemote('git@gitee.example.test:acme/widgets.git'), {
      forge: 'gitee', host: 'gitee.example.test', owner: 'acme', name: 'widgets',
    })
    assert.deepEqual(provider.repositoryFromRemote('https://gitee.com:8443/acme/widgets.git'), {
      forge: 'gitee', host: 'gitee.com:8443', owner: 'acme', name: 'widgets',
    })
    // SSH transport ports are not part of the host identity, so this is still gitee.com.
    assert.deepEqual(provider.repositoryFromRemote('ssh://git@gitee.com:8443/acme/widgets.git'), {
      forge: 'gitee', host: 'gitee.com', owner: 'acme', name: 'widgets',
    })
    assert.equal(new GiteeProvider().repositoryFromRemote('https://gitee.example.test/acme/widgets.git'), undefined)
  })

  it('rejects non-Gitee, malformed, and nested remote URLs', () => {
    const provider = new GiteeProvider()
    for (const url of [
      'https://github.com/acme/widgets.git',
      'git@github.com:acme/widgets.git',
      'https://gitee.com/acme',
      'https://gitee.com/acme/widgets/tree/main',
      'https://gitee.com/acme/widgets.git/extra',
      'https://gitee.com/../widgets',
      'https://gitee.com/acme/..',
      'https://gitee.com/acme/widgets?x=1',
      'not a remote',
      '',
      undefined,
    ]) {
      assert.equal(provider.repositoryFromRemote(url), undefined, String(url))
    }
  })

  it('parses pull request web URLs with trailing paths, queries, and fragments', () => {
    const provider = new GiteeProvider()
    const expected = { repository: repo({ owner: 'acme', name: 'widgets' }), number: 14 }
    for (const url of [
      'https://gitee.com/acme/widgets/pulls/14',
      'https://gitee.com/acme/widgets/pulls/14/files',
      'https://gitee.com/acme/widgets/pulls/14/commits?x=1#top',
      'http://gitee.com/acme/widgets/pulls/14',
      'https://GITEE.COM/acme/widgets/pulls/14',
    ]) {
      assert.deepEqual(provider.changeRequestFromUrl(url), expected, url)
    }
  })

  it('rejects non-pull-request, zero-number, and non-served URLs', () => {
    const provider = new GiteeProvider()
    for (const url of [
      'https://gitee.com/acme/widgets/pull/14',
      'https://gitee.com/acme/widgets/pulls/0',
      'https://gitee.com/acme/widgets/pulls/abc',
      'https://gitee.com/acme/widgets/issues/14',
      'https://github.com/acme/widgets/pulls/14',
      'https://gitee.com/acme/widgets/pulls/14abc',
      'not a url',
      undefined,
    ]) {
      assert.equal(provider.changeRequestFromUrl(url), undefined, String(url))
    }
  })

  it('builds canonical change request and file URLs, round-tripping parsed URLs', () => {
    const provider = new GiteeProvider()
    const ref = { repository: repo({ owner: 'acme', name: 'widgets' }), number: 14 }
    assert.equal(provider.changeRequestUrl(ref), 'https://gitee.com/acme/widgets/pulls/14')
    assert.deepEqual(provider.changeRequestFromUrl(provider.changeRequestUrl(ref)), ref)
    assert.equal(
      provider.fileUrl(ref, 'a'.repeat(40), 'docs/my file.md'),
      `https://gitee.com/acme/widgets/blob/${'a'.repeat(40)}/docs/my%20file.md`,
    )
    assert.throws(() => provider.fileUrl(ref, 'a'.repeat(40), '../secret'), /invalid repository path/)
  })

  it('normalizes hosts to lowercase and resolves custom hosts', () => {
    const provider = new GiteeProvider({ hosts: ['Gitee.COM'] })
    assert.deepEqual(provider.hosts, ['gitee.com'])
    assert.equal(provider.repositoryFromRemote('https://Gitee.com/acme/widgets.git')?.host, 'gitee.com')
    assert.equal(provider.changeRequestFromUrl('https://gitee.com/acme/widgets/pulls/1')?.repository.host, 'gitee.com')
  })

  it('builds canonical keys matching the DSH 0.3.0-rc.3/rc.4 format', () => {
    assert.equal(
      changeRequestKey({ repository: { forge: 'gitee', host: 'GITEE.COM', owner: 'Acme', name: 'Widgets' }, number: 7 }),
      'gitee:gitee.com/acme/widgets#7',
    )
  })

  it('encodes file paths segment by segment and rejects unsafe paths', () => {
    assert.equal(encodePath('docs/my file.md'), 'docs/my%20file.md')
    assert.equal(encodePath('a/b#c?d.txt'), 'a/b%23c%3Fd.txt')
    for (const path of ['', '/abs', 'a//b', 'a/../b', './a', 'a/.', 'a/\0b', undefined]) {
      assert.throws(() => encodePath(path), /invalid repository path/, String(path))
    }
  })

  it('recognizes full SHA-1 and SHA-256 commit names', () => {
    assert.equal(isCommit('a'.repeat(40)), true)
    assert.equal(isCommit('A'.repeat(64)), true)
    assert.equal(isCommit('a'.repeat(39)), false)
    assert.equal(isCommit('g'.repeat(40)), false)
    assert.equal(isCommit(undefined), false)
  })

  it('parses remotes independently of the provider instance', () => {
    assert.deepEqual(parseRemoteUrl('git@gitee.com:acme/widgets.git'), { host: 'gitee.com', owner: 'acme', name: 'widgets' })
    assert.deepEqual(parseChangeRequestUrl('https://gitee.com/acme/widgets/pulls/3'), { host: 'gitee.com', owner: 'acme', name: 'widgets', number: 3 })
  })
})
