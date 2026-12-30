# dsh-forge-gitee

[![DSH plugin](https://img.shields.io/badge/dsh--plugin-✅-green)](https://github.com/topics/dsh-plugin)

English | [简体中文](README-zh.md)

**Gitee (`gitee.com`, API v5) forge provider for DeepSeek Harness 0.4.x — registers into `ctx.forge` to inspect pull requests, checks, diffs, and files, and execute `markReady` and `merge`.**

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` (`0.4.1-alpha.1` PTC default mode compatible) · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime dependencies
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> npm 累计下载量：**734**（2026-12-19 至 2026-12-21，[官方 API 核验](https://api.npmjs.org/downloads/point/2026-12-19:2026-12-21/dsh-forge-gitee)；npm 官方口径，含 CI/镜像/爬虫）
<!-- /automd:npm-downloads -->


### Try This First

> Inspect the open pull request status, checks, and diff for the current `gitee.com` branch.

## Overview

`dsh-forge-gitee` implements the DeepSeek Harness (DSH) 0.4.x `ForgeProvider` contract for Gitee (`gitee.com`, REST API v5). It ships as a zero-dependency provider library plus Cordis plugin configuration (`cordis.patch.yml` and optional `cordis.forge-registry.patch.yml`), extending `ctx.forge` beyond the official GitHub and GitLab providers.

It implements all required `ForgeProvider` methods along with `readDescription`, `fetchChecks`, and `snapshotBatchSize`, while intentionally omitting optional methods that Gitee API v5 does not cleanly support (`viewer`, review write-back, commits/compare, viewed, and activity) so `ForgeService` cleanly reports `unsupported`.

## Quick Start

Install the package in your DeepSeek Harness workspace:

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Export your Gitee personal access token:

```bash
# macOS / Linux
export GITEE_TOKEN="your-gitee-access-token"
# Windows PowerShell
$env:GITEE_TOKEN = "your-gitee-access-token"
```

Register the plugin via `cordis.patch.yml` (and include `cordis.forge-registry.patch.yml` if your workspace does not yet activate `ctx.forge`), then try in a Gitee-backed repo: `Inspect the open pull request status and diff for this branch`. Full configuration examples are in [docs/configuration.md](docs/configuration.md).

## Core Capabilities

- **Complete required `ForgeProvider` surface**: Implements `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl`, `fetch`, `findByHead`, `readiness`, `markReady`, `merge`, `diff`, `fileText`, and `fileUrl`.
- **Supported optional extensions**: Implements `readDescription`, `fetchChecks`, and `snapshotBatchSize` for PR summaries and status checks in DSH.
- **Explicit capability boundaries**: Intentionally omits unsupported optional hooks (`viewer`, review write-back, commits/compare, viewed, activity) so DSH `ForgeService` returns explicit `unsupported` signals rather than silent partial data.
- **Token redaction**: Reads credentials from `GITEE_TOKEN` (configurable via `tokenEnv` or `token`) and redacts tokens from logs and error messages.
- **Zero runtime dependencies**: Built purely on Node.js standard APIs.

## How It Works

1. **Registration**: The Cordis plugin registers the Gitee provider into DSH's `ctx.forge` registry on startup.
2. **Remote & PR URL Mapping**: Git remotes and pull request links targeting `gitee.com` are parsed into `ForgeRepository` coordinates.
3. **API v5 Requests & Capability Signaling**: Provider methods call Gitee API v5 with token authentication and redaction, mapping PR metadata, checks, diffs, and merge actions to `ForgeService` types while letting omitted optional methods surface cleanly as `unsupported`.

## Commands, Tools & UI

`dsh-forge-gitee` does not add standalone slash commands or custom UI panels; it integrates directly into DSH's `ctx.forge` service so Forge-enabled workflows work natively on `gitee.com` repositories.

| Integration Layer | Supported Methods | Purpose |
| --- | --- | --- |
| Remote & URL parsing | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Parse `gitee.com` remotes and pull request URLs |
| PR reads & files | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Inspect PR status, merge readiness, diffs, and repository files |
| PR writes | `markReady`, `merge` | Mark draft PRs ready and merge pull requests |
| Optional extensions | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Surface PR descriptions, check runs, and snapshot batch sizing |

## Configuration

Configure via `cordis.patch.yml` and environment variables; see [docs/configuration.md](docs/configuration.md) for full keys, defaults, and `cordis.forge-registry.patch.yml` wiring:

- `tokenEnv`: Environment variable name holding the Gitee token (defaults to `GITEE_TOKEN`).
- `token`: Optional inline token override (prefer environment variables over storing secrets in config files).
- Timeout and endpoint overrides: Available for testing or custom gateways (see [docs/configuration.md](docs/configuration.md)).

## Security Boundaries, Permissions & Known Limitations

- **Token redaction**: Tokens are scrubbed from error output and diagnostic logs; prefer `GITEE_TOKEN` via environment variables rather than inline `token`.
- **Intentional optional omissions**: `viewer`, review write-back, commits/compare, viewed, and activity are deliberately omitted so `ForgeService` reports `unsupported` cleanly instead of emulating incomplete behavior.
- **Verification boundary**: 77/77 automated tests pass against local mock servers and the real DSH `ForgeService` integration layer; live authenticated write operations against `gitee.com` have **not** yet been verified.

## Compatibility

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0` (compatible with `0.4.1-alpha.1` PTC default mode)
- **Node.js**: `^24.22.3 || >=26.13.1`
- **Runtime dependencies**: Zero
- **Target forge**: Gitee (`gitee.com`, REST API v5)

## Extensions & Advanced Usage

- **Programmatic library import**: Import the Gitee provider directly in custom Node.js scripts or Cordis plugins.
- **Standalone forge registry setup**: Combine `cordis.patch.yml` with the bundled `cordis.forge-registry.patch.yml` if `ctx.forge` is not yet enabled in your workspace.

## FAQ

**Why do some optional `ForgeService` features return `unsupported` on Gitee?**
`dsh-forge-gitee` explicitly omits optional methods (`viewer`, review write-back, commits/compare, viewed, activity) that do not map reliably to Gitee API v5, ensuring callers get a clear `unsupported` result instead of misleading fallbacks.

**Does `dsh-forge-gitee` log my `GITEE_TOKEN` on API errors?**
No. Error formatting and logging redact configured tokens before surfacing messages.

**Has merging been tested on a live `gitee.com` repository?**
Not yet. All 77/77 tests verify local mock HTTP behavior and real DSH `ForgeService` integration. Verify `markReady` and `merge` on a test repository before enabling automated writes in production.

## Ecosystem & Interoperability

`dsh-forge-gitee` is part of the PerryLink Forge provider suite alongside `dsh-forge-azure` and `dsh-forge-bitbucket`, and works with any DSH plugin built on `ctx.forge`. See [docs/family.md](docs/family.md) for the complete PerryLink plugin catalog.

## Development & License

```bash
npm test
```

Licensed under the [Apache-2.0](LICENSE) License.

<!-- automd:footer -->

### 从 DSH Desktop 市场安装

所有 PerryLink 插件均可在 DSH Desktop 内置市场中浏览：**市场 → 来源 → 添加来源 → 粘贴** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ 选中**。安装仍需通过市场的 npm 身份校验与你的确认。
<!-- /automd:footer -->
