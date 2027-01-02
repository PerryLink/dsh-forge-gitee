<div align="center">

# dsh-forge-gitee

**Gitee (gitee.com, API v5) Forge-Provider-Plugin für DSH 0.4.x**

DSH 0.4.x · v0.1.6 · Forge Provider · Keine Laufzeitabhängigkeiten

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · **Deutsch** · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) implementiert `ForgeProvider` von DSH 0.4.x für Gitee (`gitee.com`, REST API v5). Es unterstützt PR-Abfragen, Checks, Diffs, Dateien, `markReady` und `merge` und lässt nicht unterstützte optionale Hooks bewusst weg, damit `ForgeService` klar `unsupported` meldet.

## Kernfunktionen

- **Vollständige `ForgeProvider`-API**: Unterstützt PR-Abfragen, Diffs, Dateien, `markReady` und `merge`.
- **Unterstützte Erweiterungen**: Implementiert `readDescription`, `fetchChecks` und `snapshotBatchSize`.
- **Klare Funktionsgrenzen**: Lässt `viewer`, Review-Schreiben, `commits/compare`, `viewed` und `activity` aus, sodass sauber `unsupported` gemeldet wird.
- **Token-Schwärzung & Auth-Modi**: Unterstützt `query` (Standard) und `bearer` über `GITEE_TOKEN` mit automatischer Log-Schwärzung.

## Integrationsfläche

| Ebene | Unterstützte Methoden | Zweck |
| --- | --- | --- |
| URL-Auflösung | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Parst `gitee.com`-Remotes und PR-Links. |
| PR-Lesen & Dateien | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Liest PR-Status, Merge-Bereitschaft, Diffs und Dateien. |
| PR-Schreiben | `markReady`, `merge` | Aktiviert Entwürfe und führt `merge` / `squash` / `rebase` aus. |
| Erweiterungen | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Liefert Beschreibungen, Checks und Batch-Größe. |

## Installation

Voraussetzungen: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (reines ESM, keine Laufzeitabhängigkeiten).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Exportieren Sie Ihr Token in `GITEE_TOKEN`; falls `ctx.forge` noch nicht aktiv ist, binden Sie zusätzlich `cordis.forge-registry.patch.yml` ein.

## Konfiguration

| Schlüssel | Standard | Beschreibung |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Erlaubte Gitee-Hosts. |
| `tokenEnv` | `"GITEE_TOKEN"` | Umgebungsvariable für das Gitee-Token. |
| `authMode` | `"query"` | Authentifizierungsmodus: `"query"` oder `"bearer"`. |
| `apiBaseUrl` | `undefined` | Optionale benutzerdefinierte REST-API-Basis-URL. |
| `timeoutMs` | `15000` | HTTP-Timeout pro Anfrage (ms). |

Weitere Cache- und Paginierungsoptionen siehe [docs/configuration.md](docs/configuration.md).

## Sicherheit und Datenschutz

- **Token-Schwärzung**: Tokens werden automatisch aus Fehlermeldungen und Diagnose-Logs entfernt.
- **Bewusste Auslassungen**: Von API v5 nicht zuverlässig abgedeckte optionale Hooks liefern `unsupported`.
- **Prüfgrenze**: Lokale Mock-HTTP- und echte `ForgeService`-Tests bestehen; Live-Schreibvorgänge auf `gitee.com` wurden noch nicht getestet.

## Dokumentation und Lizenz

- Marktübersicht (Chinesisch): [docs/MARKET-zh.md](docs/MARKET-zh.md)
- Marktübersicht (Englisch): [docs/MARKET-en.md](docs/MARKET-en.md)
- Screenshot-Storyboard: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Konfiguration & Ökosystem: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- Lizenz: Apache-2.0, siehe [LICENSE](LICENSE)
