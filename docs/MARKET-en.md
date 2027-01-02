# dsh-forge-gitee Market Brief (English)

## One-Line Positioning

A zero-dependency Gitee (`gitee.com`, API v5) provider for DSH 0.4.x `ctx.forge`, enabling PR inspection, checks, diffs, file reads, `markReady`, and `merge`.

## Problems Solved

- **Native Gitee Support in `ctx.forge`**: Parses `gitee.com` remotes and PR links and implements all required `ForgeProvider` methods plus `readDescription`, `fetchChecks`, and `snapshotBatchSize`.
- **Explicit Capability Boundaries**: Intentionally omits optional hooks not cleanly supported by Gitee API v5 (`viewer`, review write-back, `commits/compare`, `viewed`, `activity`) so `ForgeService` reports `unsupported` cleanly.
- **Token Redaction & Auth Modes**: Supports `query` (default) and `bearer` auth modes reading from `GITEE_TOKEN`, redacting tokens from errors and diagnostic logs.

## Security & Verification Boundaries

- **Verification Scope**: Local mock HTTP tests and real DSH `ForgeService` integration tests pass; authenticated live writes on `gitee.com` have not yet been verified—validate in a test repo first.
- **Zero Runtime Dependencies**: Pure ESM using Node.js built-ins only.
