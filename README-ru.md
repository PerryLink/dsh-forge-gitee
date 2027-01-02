<div align="center">

# dsh-forge-gitee

**Провайдер Forge для Gitee (gitee.com, API v5) в DSH 0.4.x**

DSH 0.4.x · v0.1.6 · Forge Provider · Без зависимостей времени выполнения

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · **Русский**

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) реализует `ForgeProvider` DSH 0.4.x для Gitee (`gitee.com`, REST API v5). Поддерживает чтение PR, проверок, диффов, файлов, `markReady` и `merge`, намеренно опуская неподдерживаемые опциональные хуки для чистого ответа `unsupported`.

## Ключевые возможности

- **Полный интерфейс `ForgeProvider`**: реализует чтение PR, диффов, файлов, `markReady` и `merge`.
- **Поддерживаемые расширения**: включает `readDescription`, `fetchChecks` и `snapshotBatchSize`.
- **Явные границы возможностей**: намеренно опускает `viewer`, запись ревью, `commits/compare`, `viewed` и `activity`, возвращая `unsupported`.
- **Маскировка токенов и режимы auth**: поддерживает `query` (по умолчанию) и `bearer` через `GITEE_TOKEN`, очищая токены из логов и ошибок.

## Поверхность интеграции

| Слой | Методы | Назначение |
| --- | --- | --- |
| Разбор URL | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Разбирает адреса и ссылки `gitee.com`. |
| Чтение и файлы | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Получает статус PR, готовность, диффы и файлы. |
| Запись | `markReady`, `merge` | Снимает статус черновика и выполняет `merge` / `squash` / `rebase`. |
| Расширения | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Возвращает описание PR, проверки и размер пакета. |

## Установка

Требования: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (чистый ESM, без зависимостей времени выполнения).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Экспортируйте токен в `GITEE_TOKEN`; если `ctx.forge` ещё не подключён, активируйте также `cordis.forge-registry.patch.yml`.

## Конфигурация

| Ключ | По умолчанию | Описание |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Разрешённые хосты Gitee. |
| `tokenEnv` | `"GITEE_TOKEN"` | Переменная окружения с токеном Gitee. |
| `authMode` | `"query"` | Режим аутентификации: `"query"` или `"bearer"`. |
| `apiBaseUrl` | `undefined` | Пользовательский базовый URL REST API. |
| `timeoutMs` | `15000` | Таймаут HTTP-запроса (мс). |

Дополнительные параметры кэша и пагинации см. в [docs/configuration.md](docs/configuration.md).

## Безопасность и конфиденциальность

- **Маскировка токенов**: токены автоматически удаляются из сообщений об ошибках и диагностических логов.
- **Осознанные ограничения**: опциональные хуки, не имеющие надёжного отображения в API v5, возвращают `unsupported`.
- **Граница проверки**: локальные mock HTTP-тесты и интеграция с `ForgeService` пройдены; боевые операции записи на `gitee.com` не проверялись.

## Документация и лицензия

- Описание для маркета (кит.): [docs/MARKET-zh.md](docs/MARKET-zh.md)
- Описание для маркета (англ.): [docs/MARKET-en.md](docs/MARKET-en.md)
- План скриншотов: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Настройка и экосистема: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- Лицензия: Apache-2.0, см. [LICENSE](LICENSE)
