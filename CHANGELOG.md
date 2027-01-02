# Changelog

## [Unreleased]

## 0.1.7 - 2027-01-02

- Docs: standardize the 11-language READMEs, market docs, and documentation gate.
- Release: patch version bump.

## 0.1.6 - 2026-12-27

- Compatibility: support DeepSeek Harness `0.4.0-rc.1` and Node `>=24.9.0 <25 || >=26.13.1`.

## 0.1.5 - 2026-12-24

- Compatibility: align with DeepSeek Harness 0.4.0-alpha.1 (`dsh-v0.4.0-alpha.1`); refresh devDependencies/toolchain pins, append-only peer/engines clauses, and the five-language README verification stamps.

## 0.1.4 - 2026-12-23

- Maintenance release: sync the latest repository state, metadata and documentation.

## 0.1.3 - 2026-12-21

- Maintenance release: sync the latest repository state, metadata and documentation.

All notable changes to `dsh-forge-gitee` are documented here.

## 0.1.2 - 2026-12-19

- **Trusted Publishing verification release**: 本版仅版本号/文档更新，无代码或依赖变更；用于验证 npm Trusted Publisher（OIDC）配置生效并生成 provenance。

## 0.1.1 — 2026-12-18

- **DeepSeek Harness `0.3.0-rc.4` compatibility:** re-verified `npm test` (77/77, 11 suites, including 8 real `ForgeService` + Cordis integration tests) against the local DSH `dsh-v0.3.0-rc.4` checkout (`9e7a095561`); the `rc.3` → `rc.4` `forge` contract files (`types.ts`, `keys.ts`) are identical.
- `engines.dsh` remains `^0.3.0-rc.3` (expands to `>=0.3.0-rc.3 <0.4.0-0`), which admits `0.3.0-rc.4` and `0.3.0-rc.3` under both strict semver and `includePrerelease: true`; the integration test now accepts `0.3.0-rc.3` or `0.3.0-rc.4` instead of pinning rc.3.
- Version carriers synced to `0.1.1` (package metadata, `User-Agent`, public-probe User-Agent, README); this changelog ships in the package. No runtime/API behavior change.
- **Release:** `0.1.1` is first-published to npm by the 2026-12-18-rc4 release flow. The first release uses token bootstrap (a valid `NPM_TOKEN`, never stored in the repository); later releases use npm OIDC Trusted Publishing after configuring the trusted publisher on npmjs.com (repo `PerryLink/dsh-forge-gitee`, workflow `release.yml`, environment empty, permission publish).

## 0.1.0 — 2026-12-15

- Initial public release: Gitee (`gitee.com`) `ForgeProvider` library + Cordis plugin wrapper for the DSH 0.3.x forge registry. Includes mock HTTP tests, real DSH `ForgeService` integration tests, evidence files, and a bootstrap-guarded npm Trusted Publishing workflow (`.github/workflows/release.yml`).
