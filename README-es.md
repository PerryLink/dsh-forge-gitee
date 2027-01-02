<div align="center">

# dsh-forge-gitee

**Proveedor Forge de Gitee (gitee.com, API v5) para DSH 0.4.x**

DSH 0.4.x · v0.1.7 · Forge Provider · Sin dependencias en ejecución

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · **Español** · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) implementa `ForgeProvider` de DSH 0.4.x para Gitee (`gitee.com`, REST API v5). Soporta lectura de PR, comprobaciones, diffs, archivos, `markReady` y `merge`, omitiendo explícitamente hooks opcionales no soportados para devolver `unsupported`.

## Capacidades principales

- **Contrato `ForgeProvider` completo**: Implementa lectura de PR, diffs, archivos, `markReady` y `merge`.
- **Extensiones opcionales soportadas**: Incluye `readDescription`, `fetchChecks` y `snapshotBatchSize`.
- **Límites explícitos**: Omite deliberadamente `viewer`, escritura de revisiones, `commits/compare`, `viewed` y `activity` para señalizar `unsupported`.
- **Redacción de tokens y modos de auth**: Soporta `query` (por defecto) y `bearer`, leyendo `GITEE_TOKEN` y ocultándolo en logs y errores.

## Superficie de integración

| Capa | Métodos soportados | Propósito |
| --- | --- | --- |
| Resolución de URL | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Analiza remotos y enlaces de `gitee.com`. |
| Lectura y archivos | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Inspecciona estado de PR, preparación, diffs y archivos. |
| Escritura | `markReady`, `merge` | Activa borradores y ejecuta `merge` / `squash` / `rebase`. |
| Extensiones | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Expone descripciones, comprobaciones y tamaño de lote. |

## Instalación

Requisitos: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (ESM puro, cero dependencias en ejecución).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Exporte su token en `GITEE_TOKEN`; si `ctx.forge` aún no está activo, incluya también `cordis.forge-registry.patch.yml`.

## Configuración

| Clave | Valor por defecto | Descripción |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Hosts permitidos de Gitee. |
| `tokenEnv` | `"GITEE_TOKEN"` | Variable de entorno que contiene el token de Gitee. |
| `authMode` | `"query"` | Modo de autenticación: `"query"` o `"bearer"`. |
| `apiBaseUrl` | `undefined` | URL base REST personalizada para pruebas o pasarelas. |
| `timeoutMs` | `15000` | Tiempo de espera HTTP por solicitud (ms). |

Consulte límites, caché y paginación en [docs/configuration.md](docs/configuration.md).

## Seguridad y privacidad

- **Redacción de tokens**: Los tokens se eliminan automáticamente de errores y logs de diagnóstico.
- **Omisiones opcionales intencionales**: Los hooks no cubiertos de forma fiable por API v5 devuelven `unsupported`.
- **Límite de verificación**: Pasan las pruebas mock locales e integración real con `ForgeService`; las escrituras en vivo contra `gitee.com` aún no se han verificado.

## Documentación y licencia

- Resumen de mercado (chino): [docs/MARKET-zh.md](docs/MARKET-zh.md)
- Resumen de mercado (inglés): [docs/MARKET-en.md](docs/MARKET-en.md)
- Guion de capturas: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Configuración y ecosistema: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- Licencia: Apache-2.0, ver [LICENSE](LICENSE)
