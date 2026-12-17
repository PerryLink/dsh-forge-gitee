# Evidence — `dsh-forge-gitee`

> **Update (2026-12-17):** the saved artifacts below were captured on 2026-12-15 against DSH `0.3.0-rc.2` and are kept as historical evidence. The code, tests, and root README were revalidated against DSH `0.3.0-rc.3` on 2026-12-17 (`npm test`: 77/77). Artifacts were not regenerated; the profile smoke remains subject to the documented local Windows-`dsh`/WSL binding limitation.

All automated evidence is loopback-only: the mock server binds `127.0.0.1` on an ephemeral
port, and no test sends a request to `gitee.com`. The optional public probe sends **no**
credentials and is not part of `npm test`.

| File | What it proves |
|---|---|
| [`test-output.txt`](test-output.txt) | `npm test`: **77 tests / 11 suites, 0 fail** (Node 24.22.3), including a real DSH 0.3.0-rc.2 `ForgeService` + Cordis integration suite and the loopback mock suite. |
| [`mock-evidence.json`](mock-evidence.json) | `node scripts/run-evidence.mjs`: 19 token-redacted mock requests; snapshot/diff/file/description/findByHead/readiness/markReady/merge results; DSH watch result; assertions. |
| [`mock-evidence.stdout.txt`](mock-evidence.stdout.txt) | Console summary printed by the same `run-evidence` run (19 requests, DSH watch key, assertions, token-leak check). |
| [`public-probe.json`](public-probe.json) | Optional read-only probe of public Gitee API v5 (`node scripts/public-probe.mjs`), no token sent. **At probe time the shared IP was rate-limited** (`403 Forbidden (Rate Limit Exceeded)`). |
| [`public-probe-observations.json`](public-probe-observations.json) | Manual development-time read-only observations made before the limit was hit; they record the live shapes modeled by `test/fixtures.mjs` (PR `head`/`base` repo, string file counts, `patch.{diff}`, `{total_count, check_runs}`, string issue numbers, `X-RateLimit-Limit: 60`, later 403). Not an automated test. |
| [`dsh-profile-smoke.txt`](dsh-profile-smoke.txt) | Isolated temporary `DSH_HOME`: local bundle install and `--dump-config` composition, with and without the forge-registry overlay. Host boot under WSL was not possible with the Windows npm `dsh` (Linux native binding limitation documented by HCB-030). |

## Reproduce

```bash
cd 04-build/dsh-gap-mvp-2026-12-15/forge-gitee
npm test                                  # 77 tests, loopback mock only
node scripts/run-evidence.mjs             # rewrites evidence/mock-evidence.json
node scripts/public-probe.mjs             # optional read-only public API probe
```

The integration test auto-detects `/home/yy/deepseek-harness`; override with `DSH_ROOT=/path/to/deepseek-harness`.
If no checkout is present, that suite is skipped and the remaining 69 tests still run.

## `mock-evidence.json` highlights

- `dshIntegration.forgeVersion`: `0.3.0-rc.2`; `describe('gitee')` = `{ forge: 'gitee', label: 'Gitee', changeRequestNoun: 'pull-request' }`.
- DSH `ctx.forge.watch` delivered key `gitee:gitee.com/acme/widgets#7` (`keyMatchesRegistry: true`),
  title `Add widgets demo`, `state: open`, `mergeReady: true`, `checksRollup: pending`.
- `results.snapshots.openReady`: additions `5`, deletions `1`, three checks mapped
  (`success`, `failure`, `pending`), reviewer `reviewer-one`, labels `enhancement`/`needs-review`.
- `results.snapshots.draftConflicting`: `draft: true`, `mergeability: conflicting`,
  `mergeReady: false`, `reviewersTruncated: true`.
- `results.diff.text`: unified patch with `a/` and `b/` prefixes; moved-head check returns `stale`.
- `results.actions`: `markReady` cleared draft (`draftAfter: false`); `merge` with `squash` left the
  mock PR `merged`.
- `requests`: every entry has `query.access_token: "[redacted]"` and only the auth mode
  (`query`/`bearer`/`none`); the mock token is absent from the whole file (script refuses to write
  otherwise).

## What this evidence does not prove

- It does not prove authenticated or write behavior against a real Gitee account: no real token
  was used and no write request reached `gitee.com`.
- It does not prove booting the DSH web app with this bundle (see `dsh-profile-smoke.txt`).
- The 403 in `public-probe.json` is the observed unauthenticated rate-limit behavior; it is not a
  successful live shape capture. The earlier manual read-only observations are recorded in
  `public-probe-observations.json`; they were not produced by the current probe run.
