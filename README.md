# dsh-forge-gitee

> **发布状态（2026-12-18，包版本 0.1.2）**：GitHub https://github.com/PerryLink/dsh-forge-gitee 已发布；**0.1.2 由 2026-12-18-rc4 发布流程首发到 npm**（https://www.npmjs.com/package/dsh-forge-gitee）。首版采用 token bootstrap（有效 `NPM_TOKEN`），后续版本走 OIDC Trusted Publishing（需在 npm 包设置配置 trusted publisher: repo=PerryLink/dsh-forge-gitee, workflow=release.yml, environment 空, permission=publish）。2026-12-19 发布前 registry 查询为 404。


> DeepSeek Harness **0.3.0-rc.3 / 0.3.0-rc.4** 的 Gitee（`gitee.com`）forge provider MVP。
> **交付形态：provider 库 + Cordis 插件包装**；0.1.2 由 2026-12-18-rc4 发布流程推送 main/tag 并首发到 npm（本开发子代理不 push/tag/publish）；未修改 DSH 官方仓、未改动真实 `~/.dsh`。
> 本文所有“已实现/已验证”均以本地 mock 测试与真实 DSH 0.3.0-rc.3 / 0.3.0-rc.4 `ForgeService` 集成测试为依据；未在真实 Gitee 账号上验证写操作（无凭据）。
>
> 最近一次核验：DeepSeek Harness `dsh-v0.3.0-rc.4`（2026-12-18）。

---

## 0. 结论速览

- **官方只有 GitHub / GitLab**：`docs/subsystems/forge.md:5` 与 `packages/experimental/` 现状一致（2026-12-18 复核时 checkout `9e7a095561`，版本 `0.3.0-rc.4`；rc.3 基线为 `d87fa15ef2`）。
- **Gitee 仍是空白**：npm 仅有占位包 `dsh-gitee@0.0.1`（“name reserved; first release in development”），`dsh-forge-gitee` 404（2026-12-15 调研时点；0.1.2 由 2026-12-18-rc4 发布流程首发）；未发现现成 Gitee forge provider。**继续建设，不重复。**
- **Gitea / 其他现状**：Gitea/Forgejo 有 2 个 0★ 的 registry provider，但都锁在 0.2.x（不兼容 0.3.x）；Bitbucket 未发现 registry provider；Azure 新出现一个 0★ 只读仓；GitCode 的 `dsh-forge-gitcode` 是另一平台且 `<0.3`（详见 §1）。
- **实现范围**：`ForgeProvider` 的**全部必需方法** + 可选 `readDescription`、`fetchChecks`、`snapshotBatchSize`；`markReady` 与 `merge` 写操作经 mock 验证。`viewer/listForViewer`、review 写回、提交/比较、viewed、activity 等未实现（§2.2 全表）。
- **测试**：`npm test` **77/77 通过**（11 个 suite；2026-12-18 在 DSH `0.3.0-rc.4` checkout 上复跑；mock 仅访问 `127.0.0.1`；含真实 DSH `ForgeService` + Cordis 集成测试 8 项）。
- **证据**：`evidence/mock-evidence.json`（19 条脱敏 mock 请求 + DSH watch 结果 + 5 项断言）；`evidence/test-output.txt`；隔离 `DSH_HOME` 的 bundle 安装/`--dump-config` 冒烟见 `evidence/dsh-profile-smoke.txt`。
- **未解决/未验证**：真实凭据下的读写、Gitee 非空 check-runs 实测、DSH Web UI 面板渲染、真实 profile boot（本机 WSL 下 `dsh` 为 Windows npm 安装，缺 Linux native binding）；详见 §5。

---

## 1. 核实结论（2026-12-15 调研；2026-12-17 复核 DSH 0.3.0-rc.3；2026-12-18 复核 DSH 0.3.0-rc.4）

### 1.1 官方

| 项 | 事实 | 依据 |
|---|---|---|
| 注册表 | `@deepseek-ai/dsh-experimental-forge`（`ctx.forge`，`ForgeProvider` 接口很厚） | `packages/experimental/forge/src/types.ts`、`src/index.ts` |
| 官方 provider | **只有** GitHub（`@deepseek-ai/dsh-experimental-forge-github`）与 GitLab（`@deepseek-ai/dsh-forge-gitlab`） | `docs/subsystems/forge.md:5`；`packages/experimental/forge-github`、`forge-gitlab` |
| DSH 版本 | 2026-12-18 复核：`0.3.0-rc.4`（checkout HEAD `9e7a095561`；`dsh --version` = `0.3.0-rc.4`）；2026-12-17 基线：`0.3.0-rc.3`（`d87fa15ef2`） | 本机实测 |
| Gitee / Bitbucket / Azure | 官方 `packages/experimental/` 无对应 provider | 目录与文档核实 |

### 1.2 社区现状（npm registry + GitHub 仓库检索，2026-12-15）

| 平台 | 现状（核实结果） | 是否可复用 |
|---|---|---|
| **Gitee** | `dsh-gitee@0.0.1` 仅占位（描述：`Gitee (码云) bridge for dsh agents - name reserved; first release in development.`）；`dsh-forge-gitee` npm 404（2026-12-15 调研时点）；GitHub `dsh forge gitee` 仅命中无关的 `wodaimnd/multi-platform-releaser` | **无完整 provider → 本项目填补空白** |
| **Gitea / Forgejo** | `@dungsil/dsh-plugin-forge-gitea@0.2.0`、`@dungsil/dsh-plugin-forge-forgejo@0.2.0`（0★，2026-11-22；`engines.dsh: ^0.2.2-rc.1`，peer 仅到 `0.2.3-alpha.2`，**不是 0.3.x**）；另有 `Asio-O/dsh-forge-gitea`（0★，2026-12-15 新建，npm 未见） | 已有 2 家 0★，不重复造 |
| **GitCode** | `dsh-forge-gitcode@0.2.3`（2026-12-12；`engines.dsh: >=0.2.2-rc.1 <0.3`，不兼容 0.3.0） | 另一个平台，不是 Gitee |
| **Bitbucket** | npm 搜索 `dsh forge` 与 GitHub 搜索 `dsh forge bitbucket` 均未发现 registry provider | 无 |
| **Azure DevOps** | `yishao1224-design/dsh-forge-azure`（0★，2026-11-23，**只读** Azure Repos provider；`dsh-forge-azure` npm 404（2026-12-18 调研时点）） | 有 1 个新仓库（比 12-14 调研“无”有更新），但不是 Gitee |
| **工具型 Gitea（非 registry）** | `@goodandready/dsh-gitea` 9★、`@maxhsu/dsh-forge` 0.3.4（工具插件；不注册 `ctx.forge`） | 不适用 |

> 核实边界：以上是 2026-12-15 对 npm registry 元数据与 GitHub 仓库搜索的**抽样核实**，不是全量 registry 扫描；GitHub 搜索 API 在过程中出现限流；**“未发现”不等于“绝对不存在”**。Gitea 的 2 家与 Gitee 占位有 npm 元数据直接证据；0★ 来自 GitHub 调研/仓库记录。
>
> 外部来源：[dsh-gitee npm](https://www.npmjs.com/package/dsh-gitee)、[dsh-forge-gitee npm（2026-12-15 调研时 404）](https://registry.npmjs.org/dsh-forge-gitee)、[@dungsil/dsh-plugin-forge-gitea npm](https://www.npmjs.com/package/@dungsil/dsh-plugin-forge-gitea)、[@dungsil/dsh-plugin-forge-forgejo npm](https://www.npmjs.com/package/@dungsil/dsh-plugin-forge-forgejo)、[dsh-forge-gitcode npm](https://www.npmjs.com/package/dsh-forge-gitcode)、[Asio-O/dsh-forge-gitea（GitHub）](https://github.com/Asio-O/dsh-forge-gitea)、[yishao1224-design/dsh-forge-azure（GitHub）](https://github.com/yishao1224-design/dsh-forge-azure)。

### 1.3 为什么继续做 Gitee

Gitee 是中文区主要代码托管平台之一，但在 DSH 0.3.0-rc.3 的 forge provider 生态里只有名字占位、没有能注册到 `ctx.forge` 的实现。本包优先实现**能稳定跑通读路径**（状态 / head / mergeable / draft / checks / diff / 文件 / 描述 / 按分支查找）与**最小写路径**（`markReady`、`merge`），并把无法可靠映射的字段显式留空或标为未实现，避免“看起来能接、实际假数据”。

---

## 2. 实现范围

### 2.1 包结构

```text
forge-gitee/
├── package.json                 # DSH bundle 清单（engines.dsh ^0.3.0-rc.3；零依赖）
├── cordis.patch.yml             # bundle patch：仅插入 provider 行（需注册表已启用）
├── cordis.forge-registry.patch.yml  # 可选 overlay：仅插入 forge 注册表行（独立使用）
├── locale/{en,zh}.json          # Plugins 页 meta.title / meta.description
├── icon.svg                     # 原创 SVG 图标（非 Gitee 官方 logo）
├── src/
│   ├── index.js                 # Cordis 插件入口（apply/inject/name）+ 库导出
│   ├── provider.js              # GiteeProvider（ForgeProvider 实现）
│   ├── config.js                # 配置默认值、校验、token 解析
│   ├── http.js                  # Gitee API v5 HTTP 客户端（token 脱敏、错误分类）
│   ├── failures.js              # 读/写失败 → ForgeFailure / ForgeActionFailure
│   ├── mapping.js               # Gitee → DSH 快照/检查/描述/补丁的纯映射
│   ├── urls.js                  # remote / PR URL 解析、路径编码、校验
│   └── keys.js                  # changeRequestKey（与 DSH 0.3.0-rc.3/rc.4 对齐）
├── test/
│   ├── mock-gitee.mjs           # 回环 mock Gitee API v5（失败/延迟/合并竞态注入）
│   ├── fixtures.mjs             # 依据实测响应构造的 fixtures
│   ├── urls.test.mjs
│   ├── mapping.test.mjs
│   ├── provider.test.mjs        # 快照/失败/缓存/分页/diff/fileText/描述/abort
│   ├── actions.test.mjs         # readiness/findByHead/markReady/merge
│   ├── plugin.test.mjs          # 真实 DSH ForgeService 0.3.0-rc.3/rc.4 + Cordis 集成
│   └── dsh-host.mjs             # 定位本地 DSH checkout（DSH_ROOT 可覆盖）
├── scripts/
│   ├── run-evidence.mjs         # 跑 mock 并写脱敏证据
│   └── public-probe.mjs         # 可选：无凭据只读公共 API 探针
├── evidence/
│   ├── README.md
│   ├── test-output.txt
│   ├── mock-evidence.json
│   ├── public-probe.json
│   └── dsh-profile-smoke.txt
├── CHANGELOG.md
├── README.md
└── LICENSE
```

### 2.2 方法矩阵（对照 DSH 0.3.0-rc.3 / rc.4 `ForgeProvider`）

| `ForgeProvider` 方法 | 本包 | Gitee API v5 / 说明 |
|---|---|---|
| `forge` / `hosts` / `label` / `changeRequestNoun` | ✅ | `'gitee'`；`['gitee.com']`（可配）；`'Gitee'`；`'pull-request'` |
| `repositoryFromRemote` | ✅ | https/http/ssh/git/scp-like；`.git` 后缀与尾斜杠；HTTP 端口保留、SSH 端口不入 host |
| `changeRequestFromUrl` | ✅ | `https://<host>/<owner>/<name>/pulls/<n>[/files\|/commits…]` |
| `changeRequestUrl` | ✅ | `https://<host>/<owner>/<name>/pulls/<n>` |
| `fetch` | ✅ | `GET /repos/{o}/{r}/pulls/{n}` + `GET …/pulls/{n}/files`（按 head 缓存）+ `GET …/commits/{sha}/check-runs` |
| `snapshotBatchSize` | ✅ | 默认 `8`，告诉注册表每批轮询最多多少个 PR |
| `fetchChecks` | ✅（可选） | 分页读全量 check-runs（上限 `maxChecksPages`，默认 10×100） |
| `readDescription` | ✅（可选） | PR detail 的 `body`、`labels`、`created_at`；`images: {}` |
| `findByHead` | ✅ | `GET /repos/{o}/{r}` 取 `default_branch`；`GET …/pulls?state=open&head=<branch>&sort=created&direction=desc`；排除默认分支与 fork |
| `readiness` | ✅ | 无 token → `unauthenticated`；有 token → `GET /user`（200 ready；401/403 unauthenticated） |
| `markReady` | ✅ | 读 PR；非草稿直接 `undefined`；草稿 `PATCH …/pulls/{n}` `draft=false` |
| `merge` | ✅ | 读 PR 校验 head；`PUT …/pulls/{n}/merge` `merge_method=merge\|squash\|rebase`；失败/未知后回读对账 |
| `diff` | ✅ | 读 PR 校验 head；`GET …/pulls/{n}/files`；用每文件 `patch.diff` 拼 `a/`/`b/` 统一补丁；head 不符 → `stale` |
| `fileText` | ✅ | `GET …/contents/{path}?ref={sha}`，base64 解码；`maxFileBytes` 上限 |
| `fileUrl` | ✅ | `https://<host>/<o>/<r>/blob/<commit>/<path>`（逐段 percent-encode） |
| `viewer` + `listForViewer` + `countForViewer` | ❌ | **未实现**：Gitee v5 无跨仓 PR 列表/搜索；逐仓枚举 + 每 PR 读 checks 成本高且 `total/checksRollup/viewerReview` 不可靠（§5） |
| `fetchBriefs` / `briefBatchSize` | ❌ | 省略时注册表自动用 `fetch` 快照作为 brief；不额外实现 |
| `changeState` | ❌ | 未实现（因此快照不带 `stateChanges`）；`markReady` 仍可用 |
| `setAutoMerge` | ❌ | 未实现（快照不带 `autoMerge`） |
| `readActivity` / `addComment` | ❌ | 未实现（Gitee 评论/操作日志可读，但映射复杂；MVP 不做） |
| `submitReview` / `readReview` / `writeReview` | ❌ | 未实现；Gitee 无 GitHub 式 review/thread API；`register` 返回 `unsupported` |
| `commits` / `compare` / `mergeBase` | ❌ | 未实现；注册表 `commits` 返回 `undefined`、`compare` 返回 `unavailable` |
| `viewedFiles` / `setViewed` | ❌ | 未实现；`viewedFiles` 返回 `undefined` |
| `rerunChecks` | ❌ | 未实现（Gitee v5 无 rerun 端点）；`canRerunChecks=false`，check `rerun=null` |
| `requestReviews` / `reviewerCandidates` | ❌ | 未实现；`canRequestReviews=false` |
| `updateBranch` | ❌ | 未实现（Gitee v5 无更新分支端点）；`branchUpdates=[]` |

> 省略的可选方法**不会出现在 provider 类上**，由 DSH 注册表按契约报 `unsupported` / `failed`；集成测试逐项断言了这一点（`test/plugin.test.mjs`），不是“假装已实现”。

### 2.3 快照字段映射

| DSH 字段 | Gitee 来源 / 规则 | 备注 |
|---|---|---|
| `ref` / `url` / `title` / `author` | 请求 ref；`html_url`；`title`；`user.login` | 缺关键字段返回 `unavailable`（不伪造） |
| `state` | `state` + `merged_at` | `open` / `closed` / `merged`；closed 且 `merged_at` 非空视为 merged |
| `draft` | `draft === true` | |
| `headBranch` / `headSha` / `baseBranch` / `baseSha` | `head.ref` / `head.sha` / `base.ref` / `base.sha` | `headSha` 必须是完整 40/64 位 hex；`baseSha` 有则带 |
| `additions` / `deletions` | `GET …/pulls/{n}/files` 的 `additions`/`deletions`（实际为**字符串**） | 求和；按 `headSha` 缓存摘要，head 变化重读 |
| `mergeability` | `mergeable` | 仅 `state=open` 时映射：`true→mergeable`、`false→conflicting`；closed/merged → `unknown`（Gitee 对已结束 PR 的 `mergeable` 可能是陈旧值） |
| `mergeReady` | `open && !draft && mergeable && can_merge_check === true` | `can_merge_check` 是 Gitee 分支保护/合入门禁结果（非 viewer 权限）；缺少该字段保守为 `false` |
| `mergeMethods` | 配置，默认 `['merge','squash','rebase']` | Gitee merge API 支持三种；仓库级限制未暴露，按全量上报 |
| `branchUpdates` | `[]` | 无更新分支 API |
| `reviewDecision` | `'none'` | Gitee v5 无聚合评审结果/批准状态读取端点；不猜测 |
| `reviewers` | PR `assignees`（Gitee 的“审查人”） | 排除作者、去重、`requested:true`；`verdict/reviewedSha=null`；不映射 `testers`；`assignees_number` 或 `maxReviewers` 触发截断 |
| `checks` | `GET …/commits/{sha}/check-runs` 第一页（≤100） | 实际响应是 `{total_count, check_runs}`（Swagger 写的是 `$ref CheckRun`，两者都兼容）；`workflow=null`、`rerun=null` |
| `checksRollup` | 由已读 checks 推导 | 无 checks→`none`；有 pending→`pending`；有 failure/cancelled→`failure`；否则 `success` |
| `checksTruncated` | `total_count > 已读条数` | 轮询只读第一页；`fetchChecks` 分页读全 |
| `canRerunChecks` | `false` | 无 rerun 端点 |
| `unresolvedThreads` / `threadsTruncated` | `0` / `false` | **不读 review threads**；不要把它当作“已确认无未解决评论”（§5） |
| `closingIssues` / `closingIssuesTruncated` | `[]` / `false` | Gitee issue 编号是字符串（如 `IDLRGL`），DSH `ChangeRequestIssue.number` 为 number，无法无损映射；`GET …/pulls/{n}/issues` 存在但本 MVP 不读 |
| `updatedAt` / `closedAt` | `updated_at` / `closed_at`（回退 `merged_at`） | open 时 `closedAt=null`；时间必须是可解析 ISO 8601 |
| `stateChanges` / `autoMerge` | **不出现** | 对应可选能力未实现 |

### 2.4 与 DSH 插件 API 的匹配说明（不伪造集成）

- **契约**：本包按 `@deepseek-ai/dsh-experimental-forge` **0.3.0-rc.3** 的 `ForgeProvider` 实现（rc.3 → rc.4 的 `types.ts`/`keys.ts` diff 为空；2026-12-18 在 rc.4 checkout 真实 `ForgeService` 集成测试通过）；**所有必需方法齐全**，仅省略部分可选方法（§2.2）。
- **键一致**：`changeRequestKey` 复制自 DSH 0.3.0-rc.3 `keys.ts` 的格式（`<forge>:<host>/<owner>/<name>#<number>`，全小写；rc.4 相同）；`test/plugin.test.mjs` 直接用 checkout 编译产物里的 `changeRequestKey` 做对照，并在真实 `ctx.forge.watch` 中验证 key 命中。
- **插件包装**：`src/index.js` 导出 Cordis 插件形式（`name`、`inject: ['forge']`、`apply`），`apply` 内 `ctx.forge.register(new GiteeProvider(config))`；dispose 时由 Cordis effect 自动注销（集成测试验证）。
- **不是官方内置**：没有修改 `/home/yy/deepseek-harness`，没有把 provider 合入官方 `forge-github`/`forge-gitlab`/`forge-bundle`；`engines.dsh: ^0.3.0-rc.3`（strict semver 接受 `0.3.0-rc.3` 与 `0.3.0-rc.4`），`private: false`；**0.1.2 由 2026-12-18-rc4 发布流程首发到 npm**（首版 token bootstrap；后续 OIDC Trusted Publishing）。它是**外部 bundle/库**。
- **集成证据**：`test/plugin.test.mjs` 使用 checkout 中**真实编译的 `ForgeService` 与 Cordis**，通过 mock Gitee 完成注册、`describe`、URL 映射、`watch` 轮询、`diff`/`fileText`/`readDescription`/`fetchChecks`/`markReady`/`merge`，并断言所有未实现能力返回 `unsupported`/`failed`。

### 2.5 写操作语义

- **`markReady`**：先读 PR；`draft !== true` → 直接 `undefined`（已就绪，不发 PATCH）；`draft === true` → `PATCH …/pulls/{n}`，表单 `draft=false`；若 2xx 响应仍报 `draft:true` → `failed`。
  - 失败映射：401 / Gitee `code=40001` → `unauthenticated`；4xx → `failed`；5xx/超时/网络/无法解析 → `unknown`（可能已生效，重试前需回读）。
- **`merge`**：
  1. 校验 `method ∈ mergeMethods`、`headSha` 为完整 commit、token 存在；
  2. 预读 PR：已 merged 且 head 匹配 → `undefined`；已 merged 但 head 不同 → `stale`；非 open → `failed`；head 不匹配 → `stale`（不发 PUT）；
  3. `PUT …/pulls/{n}/merge`，仅传 `merge_method`（不传 `prune_source_branch`/`close_related_issue`，保持 Gitee 默认不删分支、不自动关 issue）；
  4. 若 PUT 失败或结果不确定，**回读 PR 对账**：
     - 回读显示已 merged 且 head 匹配 → `undefined`；merged 但 head 不同 → `stale`；
     - 回读显示 head 已变 → `stale`；
     - 回读仍 open 且 head 相同 → 4xx 拒绝为 `failed`，5xx/网络/超时/无法解析为 `unknown`。
  - **限制**：Gitee merge API **没有 expected-head 参数**。预检与 PUT 之间若有人 push，Gitee 仍可能合并新 head；回读能识别“已移动”但仍存在竞态窗口（与 GitLab `updateBranch` 的限制同类）。本包不声称原子性。

---

## 3. 安装与配置

### 3.1 前提

- DSH **0.3.0-rc.3 或 0.3.0-rc.4**（`package.json` 的 `engines.dsh` 为 `^0.3.0-rc.3`，展开为 `>=0.3.0-rc.3 <0.4.0-0`），Node >= 24.9。
- profile 中必须启用 forge 注册表 `@deepseek-ai/dsh-experimental-forge`（`ctx.forge`）。

两种组合方式（**二选一，不要同时插入同一个 `forge` id**；DSH Loader 会拒绝重复 id）：

1. **已启用官方 forge bundle**（`@deepseek-ai/dsh-experimental-forge-bundle`；它已插入 `forge`、`forge-github`、`forge-gitlab`、`forge-session`、forge panel）：直接安装本 bundle 即可；`cordis.patch.yml` 只追加 `forge-gitee`。
2. **没有启用官方 forge bundle**：安装本 bundle 后，再叠加 `cordis.forge-registry.patch.yml`（它只插入 `id: forge` 行）。一次性启动示例：
   ```bash
   dsh --profile <profile> --patch /abs/path/forge-gitee/cordis.forge-registry.patch.yml
   ```
   持久化则把该 `forge` 行放进 profile 的 patch/配置；若同时启用了官方 forge bundle，请删除这行。

### 3.2 作为 DSH bundle 安装（npm 首发 / 本地目录）

> **0.1.2 由 2026-12-18-rc4 发布流程首发到 npm**（首版采用 token bootstrap（有效 `NPM_TOKEN`）；后续版本走 OIDC Trusted Publishing：需在 npm 包设置配置 trusted publisher: repo=PerryLink/dsh-forge-gitee, workflow=release.yml, environment 空, permission=publish）。本地目录安装仍可用；tag 触发发布由 `release.yml` 执行（首版前有 `npm view` bootstrap guard，见 `PUBLISHING.md`）。

```bash
# 1) 安装本地 bundle（会把目录 link 进该 profile）
dsh plugin --profile <profile> add /abs/path/to/forge-gitee

# 2) 若尚未启用官方 forge bundle，再叠加注册表 overlay（仅启动时）：
dsh --profile <profile> --patch /abs/path/to/forge-gitee/cordis.forge-registry.patch.yml

# 或在 Plugins 页面选择“Add plugin”安装本地目录
```

`package.json` 中 `dsh.bundle.patch` 指向 `cordis.patch.yml`：

```yaml
- insert:
    - id: forge-gitee
      name: dsh-forge-gitee
      config:
        hosts:
          - gitee.com
```

**已在隔离 `DSH_HOME` 验证**（见 `evidence/dsh-profile-smoke.txt`）：`dsh plugin --profile smoke add <dir>` 退出码 0（`link:` 本地目录），`dsh --profile smoke --dump-config` 出现 `forge-gitee` 行；加 `--patch cordis.forge-registry.patch.yml` 后同时出现 `forge` 与 `forge-gitee` 行。官方 forge bundle 的启用与 Web UI 渲染未在本机实测。

配置示例（profile 行）：

```yaml
- id: forge-gitee
  name: dsh-forge-gitee
  config:
    hosts: [gitee.com]
    tokenEnv: GITEE_TOKEN       # 推荐：token 放环境变量
    authMode: query             # query（默认，Gitee 文档主流）或 bearer
    timeoutMs: 15000
    snapshotBatchSize: 8
    maxConcurrentRequests: 4
```

> 配置修改后需要让 DSH 重新加载该插件（本 bundle 未声明 `.volatile()` 字段；也不支持运行时热改 `hosts`）。

### 3.3 作为库使用（provider 库 + 插件包装）

```js
import { GiteeProvider } from 'dsh-forge-gitee'
// 或 import { GiteeProvider } from './forge-gitee/src/index.js'

const provider = new GiteeProvider({
  hosts: ['gitee.com'],
  tokenEnv: 'GITEE_TOKEN',
  // token: '...',            // 也可直接配置；更推荐 env，避免落在 profile/--dump-config 里
  // apiBaseUrl: 'https://gitee.com/api/v5', // 默认由 host 推导；测试/自托管可覆盖
})

ctx.forge.register(provider)
```

插件入口（供 Cordis/DSH Loader 解析）：

```js
import * as ForgeGitee from 'dsh-forge-gitee'
await ctx.plugin(ForgeGitee, { tokenEnv: 'GITEE_TOKEN' })
```

### 3.4 配置项（完整）

| 键 | 默认 | 说明 |
|---|---|---|
| `hosts` | `['gitee.com']` | 服务的 host 列表（小写去重）；每项须为合法 host[:port]。DSH 要求不同 provider 不得共享 host。 |
| `token` | — | 访问令牌；非空时优先于环境变量。**不要提交到 git**；`--dump-config` 会显示配置值。 |
| `tokenEnv` | `'GITEE_TOKEN'` | 读取令牌的环境变量名；`config.token` 为空时读取它。 |
| `authMode` | `'query'` | `'query'`：`access_token` 查询参数（Gitee 文档 236/264 操作使用）；`'bearer'`：`Authorization: Bearer <token>`（Gitee OpenAPI security profile 列出）。**mock 两种均测；真实鉴权未验证。** |
| `apiBaseUrl` | — | 覆盖 API 根地址（默认 `https://<host>/api/v5`）；用于本地 mock/自托管；须为 http(s) URL。 |
| `timeoutMs` | `15000` | 单次 HTTP 请求超时（毫秒，≤ 2147483647）；超时读→`unavailable`/写→`unknown`。 |
| `maxOutputBytes` | `8388608` | 单次响应字节上限；超出→读 `too-large`（写→`unknown`）。 |
| `maxFileBytes` | `4194304` | `fileText` 解码后文件大小上限。 |
| `snapshotBatchSize` | `8` | 每个 DSH 轮询 fetch 调用最多读取的 PR 数（经注册表分批）。 |
| `maxConcurrentRequests` | `4` | 一次 `fetch` 内并发处理的 PR 数上限。 |
| `maxLabels` | `100` | `readDescription` 保留的标签数；超出 `labelsTruncated=true`。 |
| `maxReviewers` | `25` | 快照保留的 reviewer 数；超出 `reviewersTruncated=true`。 |
| `maxChecksPages` | `10` | `fetchChecks` 最多翻页数（每页 100，即最多 1000 个 check）；轮询只读第 1 页。 |
| `maxHeadResults` | `20` | `findByHead` 最多返回条数（1–100）。 |
| `maxCachedFiles` | `64` | 按 head commit 缓存的文件摘要条数（LRU 简化实现）。 |
| `mergeMethods` | `['merge','squash','rebase']` | 允许的 merge 方法（Gitee API 支持这三种；仓库限制不读取）。 |

未知键被忽略；非法值在构造/`apply` 时抛 `forge-gitee: ...`（集成测试验证）。

### 3.5 令牌处理

- 读取顺序：非空 `config.token` → `process.env[tokenEnv]`（默认 `GITEE_TOKEN`）。
- 令牌只保存在 provider 的私有字段与 HTTP 客户端私有字段中；**不打印、不写入错误消息、不进入证据文件**。
- `query` 模式下令牌会出现在发往 Gitee 的请求 URL 中（Gitee 文档方式）；本包不会把带 token 的 URL 写日志/错误；如介意 URL 出现在代理日志，改用 `authMode: 'bearer'`。两种方式均未在真实账号上实测。
- 错误信息会把令牌与 `access_token=` 值替换为 `[redacted]`；mock 请求日志只记录 `[redacted]` 与 `auth` 模式。
- `readiness`：无 token 返回 `unauthenticated`（`signIn: null`；Gitee 没有 CLI 登录命令可给）；有 token 调 `GET /user`；401/403 或 `code=40001` → `unauthenticated`；限流/5xx/网络 → `unavailable`。
- 无 token 时公共仓库读仍可用（`fetch` 不强制 token）；写操作（`markReady`/`merge`）与 `readiness` 需要 token。

---

## 4. 测试与证据

### 4.1 运行

零依赖，无需 `npm install`；Node >= 24.9；本机 DSH checkout 为 `0.3.0-rc.4`（`/home/yy/deepseek-harness`，`9e7a095561`）：

```bash
cd /mnt/d/Projects/dsh/plugins/dsh-forge-gitee
npm test                              # 77 tests / 11 suites；loopback mock；含真实 DSH ForgeService 集成
node scripts/run-evidence.mjs         # 重写 evidence/mock-evidence.json
node scripts/public-probe.mjs         # 可选：无凭据只读公共 API（结果见 evidence/public-probe.json）
```

- `DSH_ROOT` 默认 `/home/yy/deepseek-harness`；可用环境变量覆盖。找不到 checkout 时，集成 suite 跳过，其余 69 项仍运行。
- 所有测试只访问 `127.0.0.1` 随机端口；**不访问真实 Gitee**；fixtures 中的 token 是假值。
- 集成测试直接加载 checkout 的 `packages/experimental/forge/lib/index.js`（0.3.0-rc.4 编译产物）与 `vendor/cordis`，不安装/不修改 checkout。

### 4.2 覆盖点（77 项）

| 文件 | 覆盖 |
|---|---|
| `test/urls.test.mjs`（11） | remote/PR URL 解析、host/端口规则、fork 路径、路径编码、SHA 校验、canonical key |
| `test/mapping.test.mjs`（14） | check 状态/结论、rollup、check-runs 两种响应形状、文件增删求和、统一补丁（新增/删除/重命名/too_large/缺 patch）、标签颜色、状态/mergeability、reviewer 截断、畸形快照拒绝、描述、诊断脱敏 |
| `test/provider.test.mjs`（26） | 快照全字段、draft/conflicting、merged/closed、多 ref 隔离、缺失/未服务 host、缓存（head 变化重读 files）、100 条 preview 截断 + `fetchChecks` 分页、401/403/429/500/非 JSON/畸形 payload、files/check-runs 失败、不可达 API、diff（精确补丁/stale/base/new file/too_large/404）、fileText（base64/空格路径/目录/404/超限/非法路径）、readDescription（截断/坏时间/404）、配置校验、环境变量 token、Bearer 模式、abort（fetch / 预中止 / check-runs） |
| `test/actions.test.mjs`（18） | readiness（ready/无 token/坏 token/未配置 host/500/403 限流/不可达）、findByHead（fork 排除/默认分支不请求列表/他仓/关闭/异常/abort/限流）、markReady（PATCH/已就绪不写/无 token/坏 token/404/500→unknown/403/422/仍为草稿）、merge（成功/stale 前置/非法 method/非法 sha/非 open/已合并/无 token/坏 token/冲突 4xx→failed/拒绝后 head 移动→stale/500 同 head→unknown/500 但已合并→成功/回读也失败→unknown） |
| `test/plugin.test.mjs`（8） | **真实 DSH 0.3.0-rc.3/rc.4 `ForgeService` + Cordis**：版本（接受 rc.3 或 rc.4）、注册/describe/URL/keys、`ctx.forge.watch` 轮询与 `latest`、读写委托、未实现能力逐项返回 `unsupported`/`failed`、fiber dispose 注销、配置校验、无 token 公共读 + readiness unauthenticated |

### 4.3 证据文件

- `evidence/test-output.txt`：`npm test` 原始输出（77 pass / 0 fail）。
- `evidence/mock-evidence.json`：`node scripts/run-evidence.mjs` 生成；含 19 条脱敏请求、DSH watch 结果、快照/diff/文件/描述/findByHead/readiness/markReady/merge 结果；`assertions` 5 项全 true；`tokenAbsentFromEvidence: true`（脚本发现令牌会拒绝写文件）。
- `evidence/public-probe.json`：可选的公共 API 只读探测。**运行当时共享 IP 已被限流**（`403 Forbidden (Rate Limit Exceeded)`，未带任何凭据）；这本身记录了 Gitee 未认证限流行为。
- `evidence/public-probe-observations.json`：开发时（限流前）人工只读探测的记录，确认了 fixtures 所模拟的形状：PR `head`/`base` 带 `repo.full_name`、files 的 `additions`/`deletions` 为字符串、`patch` 为 `{diff}`、check-runs 为 `{total_count, check_runs}`、issue `number` 为字符串、`X-RateLimit-Limit: 60` 与后续 403。
- `evidence/dsh-profile-smoke.txt`：隔离 `DSH_HOME` 的 bundle 安装与配置合成记录；boot 未完成的原因（本机 Windows npm `dsh` 在 WSL 缺 Linux native binding，HCB-030 已记录）。
- 详细说明见 `evidence/README.md`。
- 以上证据文件为 2026-12-15 在 DSH `0.3.0-rc.2` 上采集的历史快照；2026-12-17 在 `0.3.0-rc.3`、2026-12-18 在 `0.3.0-rc.4` 上复跑 `npm test` 均 **77/77 通过**，未重新生成这些证据文件。

### 4.4 真实 Gitee 只读探测记录（开发时人工核实，非测试）

- 2026-12-15 用 `curl` 无凭据只读访问过 `GET /api/v5/repos/{owner}/{repo}/pulls/{n}`、`/files`、`/commits/{sha}/check-runs`、`/repos/{owner}/{repo}` 等，确认了上述响应形状；未发送任何 token。
- 观察到的公开样本：`mergeable` 与 `can_merge_check` 可同时为 `true`/`false`（例如 `mergeable=true, can_merge_check=false`），因此 `mergeReady` 同时看两者；多个公开 PR 的 check-runs 为 `{"total_count":0,"check_runs":[]}`，**非空 check-runs 的真实字段值未实测**（mock 按 Swagger + 实际 envelope 建模）。
- 未认证请求响应头出现 `X-RateLimit-Limit: 60`；多次探测后收到 `403 Forbidden (Rate Limit Exceeded)`（纯文本）。因此不建议无 token 做高频轮询。完整记录见 `evidence/public-probe-observations.json`。

---

## 5. 限制与未解决项

### 5.1 未实现 / 未映射（明确）

- **viewer 列表**（`viewer`/`listForViewer`/`countForViewer`）：未实现。Gitee v5 没有跨仓 PR 搜索/列表 API；`/user/repos` + 逐仓 `/pulls?author=…/assignee=…` 需要 O(仓库数) 请求，且列表项要的 `checksRollup` 需逐 PR 读 check-runs、`viewerReview` 无可靠来源；`involved`（评论/提及/指派/测试）无法完整枚举。故不提供半可靠的 viewer 数据。
- **评审**（`readReview`/`writeReview`/`submitReview`）：未实现；Gitee 无 GitHub 式 review/thread 模型（有 diff 评论与 `resolve`/`unresolve`，但未映射），因此 `unresolvedThreads` 恒为 0、`threadsTruncated=false`；**这不代表 PR 真的没有未解决评论**。
- **关联 issue**：未映射；Gitee issue 编号是字符串（如 `IDLRGL`），与 DSH `ChangeRequestIssue.number: number` 不兼容；`closingIssues=[]`。
- **review 结论**：`reviewDecision` 恒为 `'none'`；Gitee v5 无可读的聚合批准/要求修改状态（只有 `POST …/review` 这类写入端）。
- **`testers`**：Gitee PR 的测试人未映射进 reviewers（只映射 `assignees` 审查人）。
- **`changeState` / `setAutoMerge` / `rerunChecks` / `requestReviews` / `updateBranch` / `viewedFiles` / `setViewed` / `commits` / `compare` / `mergeBase` / `readActivity` / `addComment` / `fetchBriefs`**：均未实现（§2.2 有逐项说明与测试断言）。
- **Webhook**：无；仅依赖 DSH `ctx.forge` 的轮询（`activeIntervalMs`/`idleIntervalMs`）。
- **Gitee Enterprise / 自托管**：`hosts` + `apiBaseUrl` 允许自定义，但未在真实企业 Gitee 验证；路径前缀/LDAP/私有部署差异未覆盖。

### 5.2 近似与已知风险

- **`mergeReady`**：`open && !draft && mergeable && can_merge_check` 是 Gitee 自身合并性 + 合入门禁标志的组合；不包含“当前用户是否有合并权限”（Gitee API 不暴露）。真正权限由 `merge` 时 Gitee 拒绝来体现（`failed`）。`can_merge_check` 的语义依据 Swagger 字段与 Gitee 公开行为/社区工具推断，**未见官方逐字定义**。
- **`merge` 无原子 head 前置条件**：预检 + PUT 之间的 push 竞态窗口无法消除；回读对账能识别多数“已移动/已合并”，但若 Gitee 已合并新 head，只能返回 `stale` 供调用方刷新。
- **`mergeMethods`**：上报 API 支持的三种方法；若仓库禁用了某方法，合并时会由 Gitee 拒绝（`failed`），本包无法提前过滤。
- **`mergeability` 非 open 时为 `unknown`**：Gitee 对 closed/merged PR 仍可能返回 `mergeable:true`（陈旧值），故不直接转发。
- **check-runs 非空形状**：真实非空 check 的 `status`/`conclusion` 取值仅按 Swagger/常见 GitHub 风格映射；`conclusion` 未知值→`pending`，`timed_out`/`action_required`/`startup_failure`→`failure`。未在真实非空数据上核对。
- **checks 预览截断**：轮询只读第 1 页（≤100）并让 `checksTruncated=true`；`fetchChecks` 才翻页（最多 1000，超出仍截断）。
- **files 分页**：实测 `GET …/pulls/{n}/files` 忽略 `per_page`/`page`，一次返回全部；极大 PR 若被 Gitee 截断，本包无法用响应内信息发现（未测极大 PR）。
- **diff 补丁**：由 Gitee 每文件 `patch.diff` 拼装；路径未做 Git 引用转义（空格/特殊字符路径可能影响部分解析器）；`too_large` 或“有增删但无 patch” → 整个 `diff` 返回 `too-large`；0 增删且无 patch（二进制/空变更）被跳过；`base` 参数被接受但不参与优化。
- **`findByHead`**：用 `head=<branch>` 再客户端按 `head.ref` 与 `head.repo.full_name` 过滤 fork；若某响应缺 `head.repo.full_name`，可能无法排除 fork（实测样本均带该字段）。默认分支判断依赖 `GET /repos/{o}/{r}` 的 `default_branch`。
- **`readDescription`**：Gitee 图片地址未重写（`images: {}`）；私有仓库/需会话的图片可能无法直接加载；未测。
- **`fileText`**：通过 contents API base64 解码；目录/非 file 类型→`not-found`；符号链接/子模块等类型未逐一验证；超 `maxFileBytes` → `too-large`。
- **已结束 PR 的 files 读取**：`fetch` 对 merged/closed PR 同样会调 `/files` 计算 additions/deletions；该场景真实行为未单独实测（若 Gitee 对已结束 PR 返回空列表，则增删为 0）。
- **`readiness` 在无 token 时返回 `unauthenticated`**：尽管公共读仍可用；这是按 DSH 语义（写与私有读需要凭据）做的保守报告；`signIn` 为 null（无 CLI 登录命令）。
- **错误分类的近似**：读请求 403 非限流时按 `unauthenticated` 处理（Gitee 私有仓库/权限拒绝可能与未登录同码）；写请求 403 → `failed`；限流识别含 `429`、`Rate Limit`、中文频率词等；限流窗口未精确测量。
- **令牌传输**：`query` 模式令牌在 URL；`bearer` 模式在头。Gitee 文档与 OpenAPI 分别支持两者，但**真实鉴权均未验证**（无凭据）。若 `bearer` 在某个 Gitee 部署上不被接受，可切回 `query`。
- **配置热更新**：不支持 live 修改 `hosts`/`token`；需重载插件。`token` 若写入配置，会出现在 `--dump-config` 中，故推荐环境变量。

### 5.3 速率限制与请求成本

- 未认证探测观察到 `X-RateLimit-Limit: 60`；本工作区多次只读探测后触发 `403 Forbidden (Rate Limit Exceeded)`。**请配置 token**；token 的限额未测。
- 轮询成本（每 PR）：每次 `fetch` = 1 次 PR detail + 1 次 check-runs；首次或 head 变化时 +1 次 files（按 head 缓存摘要，缓存默认 64 条）。`findByHead` = 1 次 repo detail + 1 次 pulls list。`diff` = 1 次 detail + 1 次 files。`readDescription` = 1 次 detail。`markReady` = 1 次 detail（+ 草稿时 1 次 PATCH）。`merge` = 1 次 detail + 1 次 PUT（失败/不确定时 +1 次回读）。`fetchChecks` = detail + files（或缓存）+ check-runs 翻页。注册表默认 `fetchTimeoutMs=30000`；大 batch/慢网时请调小 `snapshotBatchSize`/`maxConcurrentRequests` 或调大注册表超时。

### 5.4 未验证清单

1. **真实 Gitee 凭据**：`GET /user` 的 Bearer/query 鉴权、私有仓库读、`PATCH draft=false`、`PUT merge` 的**真实**成功/失败/竞态行为——全部只经文档 + mock 验证。
2. **真实非空 check-runs**：字段取值与分页行为未实测。
3. **真实大 PR**：files 数量上限、diff 拼装大小、`too_large` 行为未实测。
4. **官方 forge bundle + 本 bundle 同时启用**：未在隔离 profile 中启用官方 forge bundle 做组合测试（文档按 Loader 的 `insert` 语义与 `dsh-forge-gitcode` 模式设计；重复 `forge` id 会被 Loader 拒绝）。
5. **DSH Web UI 面板**：未启动/未渲染验证（本机 `dsh` boot 受限于 WSL 原生 binding）；locale/icon/README 已按 DSH bundle 约定提供，但未做视觉核验。
6. **Gitee Enterprise/自托管路径**、**Gitee API 版本变更**：未覆盖。
7. **上游合并/发布**：未提交 PR；**0.1.2 由 2026-12-18-rc4 发布流程首发到 npm**（首版 token bootstrap；后续版本走 OIDC Trusted Publishing：需在 npm 包设置配置 trusted publisher: repo=PerryLink/dsh-forge-gitee, workflow=release.yml, environment 空, permission=publish）；发布由主代理流程推送 main/tag，本开发子代理不 push/tag/publish；`private: false`。

---

## 6. 复跑与文件索引

| 入口 | 用途 |
|---|---|
| `npm test` | 77 项测试（含真实 DSH ForgeService 集成；无 DSH checkout 时 69 项） |
| `node scripts/run-evidence.mjs` | 重写 `evidence/mock-evidence.json` |
| `node scripts/public-probe.mjs [owner/repo] [number]` | 可选、无凭据、只读公共 API 探测；默认 `oschina/git-osc#14` |
| `package.json` | `dsh.bundle.patch`、`engines.dsh`、导出与脚本 |
| `CHANGELOG.md` | 版本与 DSH 兼容性变更记录 |
| `src/index.js` | Cordis 入口 + 库导出 |
| `src/provider.js` | `GiteeProvider` |
| `test/mock-gitee.mjs` | 回环 mock；支持错误/延迟/head 移动/合并状态注入 |
| `evidence/README.md` | 证据解释与复跑 |

依赖：仅 Node 内置模块（`node:http`、`node:net`、全局 `fetch`、`Buffer`）；**零 npm 依赖**。

---

## 7. 参考来源

- DSH 官方（2026-12-18 复核时本机 checkout `/home/yy/deepseek-harness`，0.3.0-rc.4，`9e7a095561`；最初研究基线 0.3.0-rc.3，`d87fa15ef2`）：
  - `docs/subsystems/forge.md`（Providers and change requests；Cordis API；snapshot 类型）
  - `packages/experimental/forge/src/{index.ts,types.ts,keys.ts}`、`README.md`
  - `packages/experimental/forge-github/`、`packages/experimental/forge-gitlab/`、`packages/experimental/forge-bundle/`
  - `packages/preset/agent-preset/skills/dsh-doc/references/{host-plugin,plugin-development,dsh-version,composition-reference}.md`
- Gitee API v5（2026-12-15 访问）：
  - [API 文档 / Swagger](https://gitee.com/api/v5/swagger)；`/api/v5/doc_json`（Swagger 5.4.93，本文 API 参数核对来源）
  - 公开 PR 样本：`/api/v5/repos/oschina/git-osc/pulls/14`、`/api/v5/repos/mindspore/mindspore/pulls/91606` 等（只读、无凭据）
  - [Gitee API Authentication（APIs.io 整理）](https://apis.io/security/gitee/gitee-authentication)（`access_token` query 与 `Authorization: Bearer` 说明）
  - 社区对 `can_merge_check` 的观察：[imjoey/ge issue IJTO8T](https://gitee.com/imjoey/ge/issues/IJTO8T)、[imjoey/ge PR 298](https://gitee.com/imjoey/ge/pulls/298)、[grape #1342](https://atomgit.com/grape-dev/grape/pull/1342/discuss)（用于推断字段语义；非官方定义）
- 社区 provider 元数据：npm registry（`dsh-gitee`、`dsh-forge-gitee`、`@dungsil/dsh-plugin-forge-gitea`、`@dungsil/dsh-plugin-forge-forgejo`、`dsh-forge-gitcode`、`@goodandready/dsh-gitea`、`dsh-forge-azure`）；GitHub API（`Asio-O/dsh-forge-gitea`、`yishao1224-design/dsh-forge-azure`、`dungsil/dsh-plugins`）。

---

*状态：MVP 定稿（2026-12-15）；2026-12-17 复核 DSH 0.3.0-rc.3、2026-12-18 复核 DSH 0.3.0-rc.4（均 77/77 通过）；版本 0.1.2 **由 2026-12-18-rc4 发布流程首发到 npm**（首版 token bootstrap；后续 OIDC Trusted Publishing 需配置 trusted publisher）。供 lead 审阅后决定是否继续投入真实凭据验证、viewer/评审映射或上游化。*
