<div align="center">

# dsh-forge-gitee

**Provedor Forge do Gitee (gitee.com, API v5) para DSH 0.4.x**

DSH 0.4.x · v0.1.6 · Forge Provider · Zero dependências em runtime

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · **Português** · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) implementa `ForgeProvider` do DSH 0.4.x para o Gitee (`gitee.com`, REST API v5). Suporta leitura de PRs, checagens, diffs, arquivos, `markReady` e `merge`, omitindo propositalmente hooks opcionais não suportados para retornar `unsupported`.

## Recursos principais

- **Contrato `ForgeProvider` completo**: Implementa leitura de PRs, diffs, arquivos, `markReady` e `merge`.
- **Extensões opcionais suportadas**: Inclui `readDescription`, `fetchChecks` e `snapshotBatchSize`.
- **Fronteiras explícitas**: Omite `viewer`, escrita de revisões, `commits/compare`, `viewed` e `activity` para sinalizar `unsupported`.
- **Ocultação de tokens e modos de auth**: Suporta `query` (padrão) e `bearer`, lendo `GITEE_TOKEN` e ocultando-o em logs e erros.

## Superfície de integração

| Camada | Métodos suportados | Finalidade |
| --- | --- | --- |
| Análise de URL | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | Analisa remotos e links de `gitee.com`. |
| Leitura e arquivos | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | Consulta estado do PR, prontidão, diffs e arquivos. |
| Escrita | `markReady`, `merge` | Ativa rascunhos e executa `merge` / `squash` / `rebase`. |
| Extensões | `readDescription`, `fetchChecks`, `snapshotBatchSize` | Expõe descrições, checagens e tamanho de lote. |

## Instalação

Requisitos: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (ESM puro, zero dependências em runtime).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

Exporte seu token em `GITEE_TOKEN`; se `ctx.forge` ainda não estiver ativo, habilite também `cordis.forge-registry.patch.yml`.

## Configuração

| Chave | Padrão | Descrição |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | Hosts permitidos do Gitee. |
| `tokenEnv` | `"GITEE_TOKEN"` | Variável de ambiente contendo o token Gitee. |
| `authMode` | `"query"` | Modo de autenticação: `"query"` ou `"bearer"`. |
| `apiBaseUrl` | `undefined` | URL base REST personalizada para testes ou gateways. |
| `timeoutMs` | `15000` | Tempo limite HTTP por requisição (ms). |

Veja opções adicionais de cache e paginação em [docs/configuration.md](docs/configuration.md).

## Segurança e privacidade

- **Ocultação de tokens**: Tokens são removidos automaticamente de mensagens de erro e logs.
- **Omissões opcionais intencionais**: Hooks não mapeados com segurança pela API v5 retornam `unsupported`.
- **Fronteira de verificação**: Testes locais mock e integração real com `ForgeService` passam; escritas ao vivo em `gitee.com` ainda não foram verificadas.

## Documentação e licença

- Resumo de mercado (chinês): [docs/MARKET-zh.md](docs/MARKET-zh.md)
- Resumo de mercado (inglês): [docs/MARKET-en.md](docs/MARKET-en.md)
- Roteiro de capturas: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- Configuração e ecossistema: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- Licença: Apache-2.0, consulte [LICENSE](LICENSE)
