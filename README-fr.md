<div align="center">

# dsh-forge-gitee

**Fournisseur Forge Gitee (gitee.com, API v5) pour DSH 0.4.x**

DSH 0.4.x · v0.1.6 · Forge Provider · Zéro dépendance runtime

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · **Français** · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID : `perrylink-forge-gitee`) implémente `ForgeProvider` de DSH 0.4.x pour Gitee (`gitee.com`, REST API v5). Il gère lecture de PR, contrôles, diffs, fichiers, `markReady` et `merge`, tout en omettant volontairement les hooks optionnels non fiables pour renvoyer `unsupported`.

## Fonctionnalités clés

- **Contrat `ForgeProvider` complet** : Implémente lecture de PR, diffs, fichiers, `markReady` et `merge`.
- **Extensions optionnelles prises en charge** : Inclut `readDescription`, `fetchChecks` et `snapshotBatchSize`.
- **Limites explicites** : Omet `viewer`, écriture de revues, `commits/compare`, `viewed` et `activity` afin que `ForgeService` renvoie `unsupported`.
- **Masquage des jetons et modes d'auth** : Prend en charge `query` (par défaut) et `bearer` via `GITEE_TOKEN`, avec masquage dans les logs et erreurs.

## Surface d'intégration

| Couche | Méthodes prises en charge | Rôle |
| --- | --- | --- |
| Analyse d'URL | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Analyse les distants et liens `gitee.com`. |
| Lecture & fichiers | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Consulte l'état des PR, diffs et fichiers. |
| Écriture | `markReady`, `merge` | Passe un brouillon en prêt et exécute `merge` / `squash` / `rebase`. |
| Extensions | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Expose descriptions, contrôles et taille des lots. |

## Installation

Prérequis : DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (ESM pur, zéro dépendance runtime).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Exportez votre jeton dans `GITEE_TOKEN` ; si `ctx.forge` n'est pas encore actif, activez aussi `cordis.forge-registry.patch.yml`.

## Configuration

| Clé | Valeur par défaut | Description |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Hôtes Gitee autorisés. |
| `tokenEnv` | `"GITEE_TOKEN"` | Variable d'environnement contenant le jeton Gitee. |
| `authMode` | `"query"` | Mode d'authentification : `"query"` ou `"bearer"`. |
| `apiBaseUrl` | `undefined` | URL REST personnalisée pour tests ou passerelles. |
| `timeoutMs` | `15000` | Délai d'expiration HTTP par requête (ms). |

Voir [docs/configuration.md](docs/configuration.md) pour le cache et la pagination.

## Sécurité et confidentialité

- **Masquage des jetons** : Les jetons sont effacés des messages d'erreur et journaux de diagnostic.
- **Omissions intentionnelles** : Les hooks optionnels non fiables sous API v5 renvoient proprement `unsupported`.
- **Périmètre de vérification** : Les tests mock locaux et d'intégration `ForgeService` réussissent ; les écritures réelles sur `gitee.com` n'ont pas encore été testées.

## Documentation et licence

- Présentation marché (chinois) : [docs/MARKET-zh.md](docs/MARKET-zh.md)
- Présentation marché (anglais) : [docs/MARKET-en.md](docs/MARKET-en.md)
- Scénario de captures : [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Configuration et écosystème : [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- Licence : Apache-2.0, voir [LICENSE](LICENSE)
