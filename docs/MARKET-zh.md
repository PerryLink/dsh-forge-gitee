# dsh-forge-gitee 市场介绍（中文）

## 一句话定位

面向 DSH 0.4.x 的 Gitee（`gitee.com`，API v5）代码托管适配器，直接注册到 `ctx.forge` 扩展 PR 查询、检查、差异与合并能力。

## 核心痛点与解决方式

- **Gitee 仓库无缝接入 `ctx.forge`**：自动解析 `gitee.com` 远程地址与 PR 链接，完整实现 `fetch`、`findByHead`、`readiness`、`diff`、`fileText`、`markReady`、`merge` 及 `readDescription`、`fetchChecks`、`snapshotBatchSize`。
- **诚实能力边界**：刻意省略 Gitee API v5 无法可靠映射的可选钩子（`viewer`、评审回写、`commits/compare`、`viewed`、`activity`），让 `ForgeService` 明确返回 `unsupported`。
- **令牌脱敏与双鉴权模式**：支持 `query`（默认）与 `bearer` 模式，默认从 `GITEE_TOKEN` 读取并在错误输出与诊断日志中自动脱敏。

## 安全与验证边界

- **验证范围**：本地 Mock HTTP 测试与真实 DSH `ForgeService` 集成测试全部通过；尚未在真实 `gitee.com` 仓库执行在线写操作验证，建议先在测试仓验证 `merge`。
- **零运行时依赖**：纯 ESM 实现，仅依赖 Node.js 内置 API。
