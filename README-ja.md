<div align="center">

# dsh-forge-gitee

**DSH 0.4.x 向け Gitee（gitee.com, API v5）Forge プロバイダプラグイン**

DSH 0.4.x · v0.1.6 · Forge Provider · ランタイム依存なし

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · **日本語** · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee`（Cordis ID：`perrylink-forge-gitee`）は、DSH 0.4.x の `ctx.forge` 向け Gitee（`gitee.com`, REST API v5）プロバイダです。PR 状態・チェック・差分・ファイル参照および `markReady` / `merge` を実装し、API v5 非対応の任意フックは明示的に `unsupported` を返します。

## 主な機能

- **必須 `ForgeProvider` API 完備**：PR 参照、差分、ファイル取得、`markReady`、`merge` をすべて実装しています。
- **対応任意拡張**：`readDescription`、`fetchChecks`、`snapshotBatchSize` を提供します。
- **明示的な機能境界**：`viewer`、レビュー書戻し、`commits/compare`、`viewed`、`activity` を意図的に省略し、`unsupported` を明確に通知します。
- **トークン秘匿と 2 方式認証**：`query`（標準）および `bearer` に対応し、`GITEE_TOKEN` をログやエラーから自動マスクします。

## 統合インタフェース

| レイヤ | 対応メソッド | 説明 |
| --- | --- | --- |
| 座標解析 | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | `gitee.com` リモートと PR URL を解析します。 |
| 読取・ファイル | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | PR 状態・マージ可否・差分・ファイルを取得します。 |
| 書込操作 | `markReady`, `merge` | ドラフト解除と `merge` / `squash` / `rebase` を実行します。 |
| 任意拡張 | `readDescription`, `fetchChecks`, `snapshotBatchSize` | PR 説明・チェック実行・バッチ幅を提供します。 |

## インストール

動作要件：DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`、Node.js `^24.22.3 || >=26.13.1`（純 ESM、ランタイム依存なし）。

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

環境変数 `GITEE_TOKEN` にアクセストークンを設定してください。`ctx.forge` が未有効な場合は `cordis.forge-registry.patch.yml` も併用できます。

## 設定

| キー | デフォルト | 説明 |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | 許可する Gitee ホスト一覧。 |
| `tokenEnv` | `"GITEE_TOKEN"` | Gitee トークンを格納する環境変数名。 |
| `authMode` | `"query"` | 認証方式（`"query"` または `"bearer"`）。 |
| `apiBaseUrl` | `undefined` | テスト・ゲートウェイ用のカスタム REST API ベース URL。 |
| `timeoutMs` | `15000` | リクエストごとの HTTP タイムアウト（ミリ秒）。 |

その他の制限・キャッシュ設定は [docs/configuration.md](docs/configuration.md) を参照してください。

## セキュリティとプライバシー

- **トークン秘匿**：エラー出力や診断ログからトークンを自動削除します。
- **意図的な非実装境界**：API v5 で信頼性高く表現できない任意フックは省略し `unsupported` を返します。
- **検証範囲**：ローカルモックおよび実 `ForgeService` 結合テストは合格済み。実 `gitee.com` への書込は未検証のためテストリポジトリで事前確認してください。

## ドキュメントとライセンス

- 中国語マーケット概要：[docs/MARKET-zh.md](docs/MARKET-zh.md)
- 英語マーケット概要：[docs/MARKET-en.md](docs/MARKET-en.md)
- スクリーンショット計画：[docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- 設定詳細・エコシステム：[docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- ライセンス：Apache-2.0（[LICENSE](LICENSE) 参照）
