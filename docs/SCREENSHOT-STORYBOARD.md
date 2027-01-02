# dsh-forge-gitee 截图分镜与采集规划

> 约定：本仓库仅在 `docs/SCREENSHOT-STORYBOARD.md` 中规划真实 1440×900 脱敏截图方案；在真实 PNG 落盘前，不在 11 语 README 中嵌入占位 `<img>`。

## 采集目录与分辨率

- 临时采集目录：`C:\dshcap\dsh-forge-gitee\`
- 统一分辨率：`1440×900`（PNG，脱敏或本地 Mock 数据）

## 分镜清单

| 编号 | 文件名建议 | 场景与画面焦点 | 脱敏要求 |
| --- | --- | --- | --- |
| Shot 1 | `01-gitee-pr-status.png` | DSH 会话查询 `gitee.com` 分支 PR 状态、检查项与可合并性 | 使用虚构仓库 `acme/widgets`，无真实账号或令牌 |
| Shot 2 | `02-diff-and-unsupported-boundary.png` | 展示 PR 差异读取及未支持可选能力明确返回 `unsupported` 的边界反馈 | 不出现私有业务代码或敏感路径 |
| Shot 3 | `03-token-env-config.png` | 展示 `cordis.patch.yml` 与 `GITEE_TOKEN` 环境变量配置提示 | 仅展示变量名与 `authMode`，绝不显示真实令牌 |
