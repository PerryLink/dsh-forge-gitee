# dsh-forge-gitee

[![DSH plugin](https://img.shields.io/badge/dsh--plugin-✅-green)](https://github.com/topics/dsh-plugin)

[English](README-en.md) | 简体中文

**面向 DeepSeek Harness 0.3.x 的 Gitee（`gitee.com`，API v5）Forge 提供器——注册到 `ctx.forge`，支持拉取请求查询、检查、diff、文件读取以及 `markReady` 与 `merge` 写操作。**

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` · Node `>=24.9.0 <25 || >=26.13.1` · Apache-2.0 · 零运行时依赖
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> npm 累计下载量：**734**（2026-12-19 至 2026-12-21，[官方 API 核验](https://api.npmjs.org/downloads/point/2026-12-19:2026-12-21/dsh-forge-gitee)；npm 官方口径，含 CI/镜像/爬虫）
<!-- /automd:npm-downloads -->

## 简介

`dsh-forge-gitee` 为 DeepSeek Harness（DSH）0.3.x 实现了面向 Gitee（`gitee.com`，REST API v5）的 `ForgeProvider` 契约，包含零依赖的提供器库与 Cordis 插件配置（`cordis.patch.yml` 及可选 `cordis.forge-registry.patch.yml`），在官方 GitHub / GitLab 之外扩展 `ctx.forge` 平台支持。

插件完整实现了所有必需 `ForgeProvider` 方法以及 `readDescription`、`fetchChecks`、`snapshotBatchSize` 三项可选能力，同时显式省略 Gitee API v5 未可靠支持的可选方法（`viewer`、评审回写、commits/compare、viewed、activity），让 `ForgeService` 清晰返回 `unsupported`。

## 快速上手

在 DeepSeek Harness 工作区中安装插件：

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

导出 Gitee 私人令牌：

```bash
# macOS / Linux
export GITEE_TOKEN="your-gitee-access-token"
# Windows PowerShell
$env:GITEE_TOKEN = "your-gitee-access-token"
```

通过 `cordis.patch.yml` 启用插件（若工作区尚未加载 `ctx.forge`，可一并引入 `cordis.forge-registry.patch.yml`），重启后在 Gitee 仓库会话中直接试一句：`查看当前分支的 PR 状态和改动 diff`。完整配置说明见 [docs/configuration.md](docs/configuration.md)。

## 核心能力

- **完整必需 `ForgeProvider` 接口**：实现 `repositoryFromRemote`、`changeRequestFromUrl`、`changeRequestUrl`、`fetch`、`findByHead`、`readiness`、`markReady`、`merge`、`diff`、`fileText` 与 `fileUrl`。
- **支持的可选扩展**：实现 `readDescription`、`fetchChecks` 与 `snapshotBatchSize`，提供 PR 描述、状态检查与快照批大小能力。
- **清晰的能力边界**：显式省略不支持的可选方法（`viewer`、评审回写、commits/compare、viewed、activity），使 `ForgeService` 明确返回 `unsupported` 而非伪造不完整结果。
- **令牌脱敏保护**：默认读取 `GITEE_TOKEN`（支持自定义 `tokenEnv` 或 `token`），并在日志与错误信息中自动脱敏。
- **零运行时依赖**：完全基于 Node.js 内置能力实现，部署轻量。

## 工作原理

1. **服务注册**：插件启动后将 Gitee 提供器注册至 DSH 的 `ctx.forge` 注册表。
2. **远程与链接解析**：将指向 `gitee.com` 的 Git 远程地址和 PR 链接解析为标准 `ForgeRepository` 坐标。
3. **API v5 调用与能力协商**：携带令牌调用 Gitee API v5 并将响应转换为标准 `ForgeService` 结构；未实现的可选方法交由上层识别为 `unsupported`。

## 命令、工具与界面

`dsh-forge-gitee` 不新增独立斜杠命令或自定义面板，而是直接接入 DSH 的 `ctx.forge` 服务层，使依赖 `ctx.forge` 的工作流原生支持 Gitee 仓库。

| 集成层面 | 已实现方法 | 用途说明 |
| --- | --- | --- |
| 远程与 URL 解析 | `repositoryFromRemote`、`changeRequestFromUrl`、`changeRequestUrl` | 解析 `gitee.com` 远程地址与 PR 链接 |
| PR 读取与文件 | `fetch`、`findByHead`、`readiness`、`diff`、`fileText`、`fileUrl` | 读取 PR 状态、就绪度、代码差异与仓库文件 |
| PR 写操作 | `markReady`、`merge` | 标记草稿 PR 就绪并执行合并 |
| 可选扩展 | `readDescription`、`fetchChecks`、`snapshotBatchSize` | 提供 PR 正文描述、检查状态与批大小配置 |

## 配置

通过 `cordis.patch.yml` 与环境变量进行配置，完整字段、默认值与 `cordis.forge-registry.patch.yml` 接入方式见 [docs/configuration.md](docs/configuration.md)：

- `tokenEnv`：存放 Gitee 私人令牌的环境变量名（默认 `GITEE_TOKEN`）。
- `token`：可选内联令牌覆盖项（建议优先通过环境变量注入，避免明文密钥落盘）。
- 超时与端点覆盖项：可用于本地测试或代理网关（详见 [docs/configuration.md](docs/configuration.md)）。

## 安全边界、权限与已知限制

- **令牌脱敏**：错误堆栈与日志输出均会对配置令牌执行脱敏处理；建议优先使用环境变量 `GITEE_TOKEN`。
- **刻意省略的可选接口**：`viewer`、评审回写、commits/compare、viewed、activity 未予实现，调用时 `ForgeService` 会返回明确的 `unsupported`。
- **实测边界说明**：当前 77/77 项自动化测试全部通过（覆盖本地 mock 服务与真实 DSH `ForgeService` 集成测试），**尚未在真实 `gitee.com` 仓库上验证带鉴权的写操作**。

## 兼容性

- **DeepSeek Harness**：`>=0.4.0-rc.1 <0.5.0-0`
- **Node.js**：`>=24.9.0 <25 || >=26.13.1`
- **运行时依赖**：零依赖
- **目标托管平台**：Gitee（`gitee.com`，REST API v5）

## 扩展与进阶

- **直接作为库引入**：可在自定义 Node.js 脚本或 Cordis 插件中直接导入 Gitee 提供器实例。
- **独立启用 Forge 注册表**：若工作区尚未激活 `ctx.forge`，可配合仓库内置的 `cordis.forge-registry.patch.yml` 一同配置。

## FAQ

**为什么在 Gitee 仓库上部分 `ForgeService` 可选功能会返回 `unsupported`？**
插件刻意不实现 Gitee API v5 未可靠覆盖的可选方法（`viewer`、评审回写、commits/compare、viewed、activity），以确保调用方收到清晰的 `unsupported` 信号而非残缺数据。

**接口报错时会不会在日志里打印出我的 `GITEE_TOKEN`？**
不会。日志与错误信息在输出前会自动对令牌执行脱敏。

**已经在真实 Gitee 仓库测试过自动合并吗？**
尚未。当前 77/77 项测试基于本地 mock 与真实 DSH `ForgeService` 集成验证，建议在正式仓库启用 `markReady` / `merge` 前先在测试仓库验证。

## 生态与互操作

`dsh-forge-gitee` 与 `dsh-forge-azure`、`dsh-forge-bitbucket` 共同组成 PerryLink 多平台 Forge 提供器套件，可与所有基于 `ctx.forge` 的 DSH 插件协同工作。完整的 PerryLink 插件目录见 [docs/family.md](docs/family.md)。

## 开发与许可证

```bash
npm test
```

本项目基于 [Apache-2.0](LICENSE) 许可证开源。

<!-- automd:footer -->
