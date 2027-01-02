<div align="center">

# dsh-forge-gitee

**Gitee (gitee.com, API v5) Forge Provider Plugin for DSH 0.4.x**

DSH 0.4.x · v0.1.7 · Forge Provider · Zero Runtime Dependencies

[简体中文](README.md) · **English** · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) implements the DeepSeek Harness (DSH) 0.4.x `ForgeProvider` contract for Gitee (`gitee.com`, REST API v5). It supports PR reads, checks, diffs, file lookup, `markReady`, and `merge`, while intentionally omitting unsupported optional hooks so `ForgeService` reports `unsupported` cleanly.

## Core Capabilities

- **Complete Required `ForgeProvider` Surface**: Implements `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl`, `fetch`, `findByHead`, `readiness`, `markReady`, `merge`, `diff`, `fileText`, and `fileUrl`.
- **Supported Optional Extensions**: Implements `readDescription`, `fetchChecks`, and `snapshotBatchSize` for PR summaries and check runs in DSH.
- **Explicit Capability Boundaries**: Deliberately omits unsupported optional hooks (`viewer`, review write-back, `commits/compare`, `viewed`, `activity`) so callers receive explicit `unsupported` signals.
- **Token Redaction & Auth Modes**: Supports `query` (default) and `bearer` auth modes reading from `GITEE_TOKEN`, scrubbing tokens from errors and diagnostic logs.

## Integration Surface

| Layer | Supported Methods | Purpose |
| --- | --- | --- |
| Remote & URL parsing | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Parse `gitee.com` remotes and pull request URLs. |
| PR reads & files | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Inspect PR status, merge readiness, diffs, and repository files. |
| PR writes | `markReady`, `merge` | Mark draft PRs ready and execute `merge` / `squash` / `rebase`. |
| Optional extensions | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Surface PR descriptions, check runs, and snapshot batch sizing. |

## Installation

Requirements: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (pure ESM, zero runtime dependencies).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Export your Gitee personal access token in `GITEE_TOKEN`; if your workspace does not yet activate `ctx.forge`, also enable the bundled `cordis.forge-registry.patch.yml`.

## Configuration

| Key | Default | Description |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Allowed Gitee hostnames. |
| `tokenEnv` | `"GITEE_TOKEN"` | Environment variable name holding the Gitee token. |
| `authMode` | `"query"` | Auth transport: `"query"` (API v5 default) or `"bearer"` (keeps tokens out of URLs). |
| `apiBaseUrl` | `undefined` | Optional custom REST API base URL for testing or custom gateways. |
| `timeoutMs` | `15000` | Per-request HTTP timeout in milliseconds. |

See [docs/configuration.md](docs/configuration.md) for concurrency, caching, and pagination options.

## Security & Privacy

- **Token Redaction**: Configured tokens are scrubbed from error output and diagnostic logs; prefer `GITEE_TOKEN` via environment variables and optionally switch to `authMode: "bearer"`.
- **Intentional Optional Omissions**: `viewer`, review write-back, `commits/compare`, `viewed`, and `activity` are omitted so `ForgeService` cleanly reports `unsupported`.
- **Verification Boundary**: Local mock HTTP tests and real DSH `ForgeService` integration tests pass; authenticated live writes on `gitee.com` have not yet been verified—validate in a test repo first.

## Documentation & License

- Chinese Market Brief: [docs/MARKET-zh.md](docs/MARKET-zh.md)
- English Market Brief: [docs/MARKET-en.md](docs/MARKET-en.md)
- Screenshot Storyboard: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Configuration & Ecosystem: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- License: Apache-2.0, see [LICENSE](LICENSE)
