# Configuration — dsh-forge-gitee

This document describes the configuration and authentication options for `dsh-forge-gitee`, the Gitee (`gitee.com`) provider for the DeepSeek Harness 0.3.x forge registry.

## Profile Configuration (`cordis.patch.yml`)

The bundle ships `cordis.patch.yml` (registers the Gitee provider into an active `ctx.forge` registry) and an optional `cordis.forge-registry.patch.yml` overlay if the forge registry is not yet mounted.

```yaml
- insert:
    - id: forge-gitee
      name: dsh-forge-gitee
      config:
        tokenEnv: GITEE_TOKEN
```

## Authentication & Parameters

| Key | Type | Default | Description |
|---|---|---|---|
| `tokenEnv` | `string` | `GITEE_TOKEN` | Environment variable holding the Gitee API v5 personal access token (redacted from logs and error messages). |
| `token` | `string` | — | Optional inline token override (environment variable is recommended). |
| `hosts` | `string[]` | `['gitee.com']` | Hostnames handled by this provider. |

## Implemented `ForgeProvider` Surface

- **Required methods**: `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl`, `fetch`, `findByHead`, `readiness`, `markReady`, `merge`, `diff`, `fileText`, `fileUrl`.
- **Optional methods**: `readDescription`, `fetchChecks`, `snapshotBatchSize`.
- **Omitted optional methods**: `viewer`/`listForViewer`, review write-back, commits/compare, viewed state, and activity (explicitly omitted so `ForgeService` returns `unsupported`).
