<div align="center">

# dsh-forge-gitee

**面向 DSH 0.4.x 的 Gitee（gitee.com，API v5）代码托管适配器**

DSH 0.4.x · v0.1.6 · Forge Provider · 零运行时依赖

**简体中文** · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee`（Cordis ID：`perrylink-forge-gitee`）为 DeepSeek Harness（DSH）0.4.x 的 `ctx.forge` 注册表实现 Gitee（`gitee.com`，API v5）适配器，支持 PR 状态与检查项读取、差异/文件内容查询以及 `markReady` 与 `merge` 写入，并对 API v5 未可靠支持的可选能力明确返回 `unsupported`。

## 核心能力

- **完整 `ForgeProvider` 接口**：实现 `repositoryFromRemote`、`changeRequestFromUrl`、`changeRequestUrl`、`fetch`、`findByHead`、`readiness`、`markReady`、`merge`、`diff`、`fileText` 与 `fileUrl`。
- **支持的可选扩展**：实现 `readDescription`、`fetchChecks` 与 `snapshotBatchSize`，在 DSH 中直接展示 PR 描述与检查状态。
- **清晰能力边界**：刻意省略 Gitee API v5 无法可靠映射的可选钩子（`viewer`、评审回写、`commits/compare`、`viewed`、`activity`），让 `ForgeService` 明确上报 `unsupported`。
- **令牌脱敏与双鉴权模式**：支持 `query`（默认）与 `bearer` 模式，默认读取 `GITEE_TOKEN` 并在错误与诊断日志中自动脱敏。

## 集成能力一览

| 集成层 | 支持方法 | 说明 |
| --- | --- | --- |
| 坐标解析 | `repositoryFromRemote`、`changeRequestFromUrl`、`changeRequestUrl` | 解析 `gitee.com` 远程地址与 PR 链接。 |
| 只读查询 | `fetch`、`findByHead`、`readiness`、`diff`、`fileText`、`fileUrl` | 查询 PR 状态、可合并性、代码差异与文件内容。 |
| 写入操作 | `markReady`、`merge` | 标记草稿 PR 就绪并执行 `merge` / `squash` / `rebase`。 |
| 可选扩展 | `readDescription`、`fetchChecks`、`snapshotBatchSize` | 提供 PR 描述、检查项与快照分批大小控制。 |

## 安装

环境要求：DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`，Node.js `^24.22.3 || >=26.13.1`（纯 ESM，零运行时依赖）。

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

安装后在环境变量中导出 Gitee 个人访问令牌（默认 `GITEE_TOKEN`）；若工作区尚未加载 `ctx.forge`，可同时启用随包附带的 `cordis.forge-registry.patch.yml`。

## 配置说明

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | 允许匹配的 Gitee 主机列表。 |
| `tokenEnv` | `"GITEE_TOKEN"` | 保存 Gitee 访问令牌的环境变量名。 |
| `authMode` | `"query"` | 鉴权方式，可选 `"query"`（API v5 默认）或 `"bearer"`（避免令牌出现在 URL 中）。 |
| `apiBaseUrl` | `undefined` | 可选自定义 REST API 基础地址（测试或网关场景）。 |
| `timeoutMs` | `15000` | 单次 API 请求超时时间（毫秒）。 |

其余限流、缓存与分页选项详见 [docs/configuration.md](docs/configuration.md)。

## 安全与隐私边界

- **令牌脱敏**：诊断日志与错误信息均会自动脱敏令牌；推荐通过环境变量提供 `GITEE_TOKEN`，并可按需切换 `authMode: "bearer"`。
- **诚实能力边界**：刻意不实现 `viewer`、评审回写、`commits/compare`、`viewed` 与 `activity`，避免返回误导性的半成品结果。
- **验证边界**：本地 Mock HTTP 测试与真实 DSH `ForgeService` 集成测试全部通过；尚未在真实 `gitee.com` 仓库执行在线写操作验证，建议先在测试仓试跑 `merge`。

## 文档与许可证

- 中文市场说明：[docs/MARKET-zh.md](docs/MARKET-zh.md)
- English Market Brief: [docs/MARKET-en.md](docs/MARKET-en.md)
- 截图分镜与采集规划：[docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- 详细配置与家族生态：[docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- 许可证：Apache-2.0，见 [LICENSE](LICENSE)
