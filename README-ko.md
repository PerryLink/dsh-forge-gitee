<div align="center">

# dsh-forge-gitee

**DSH 0.4.x용 Gitee(gitee.com, API v5) Forge 공급자 플러그인**

DSH 0.4.x · v0.1.7 · Forge Provider · 런타임 의존성 없음

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · **한국어** · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee`(Cordis ID: `perrylink-forge-gitee`)는 DSH 0.4.x `ctx.forge`용 Gitee(`gitee.com`, REST API v5) 공급자입니다. PR 조회, 상태 검사, diff, 파일 읽기, `markReady`, `merge`를 지원하며 API v5가 안정적으로 지원하지 않는 선택 훅은 명시적으로 `unsupported`로 보고합니다.

## 핵심 기능

- **필수 `ForgeProvider` 완비**: PR 조회, diff, 파일 읽기, `markReady`, `merge` 메서드를 모두 구현합니다.
- **지원 선택 확장**: `readDescription`, `fetchChecks`, `snapshotBatchSize`를 제공합니다.
- **명확한 기능 경계**: `viewer`, 리뷰 쓰기, `commits/compare`, `viewed`, `activity`를 의도적으로 생략해 `unsupported`를 깔끔하게 반환합니다.
- **토큰 마스킹 및 이중 인증**: `query`(기본)와 `bearer` 모드를 지원하며 `GITEE_TOKEN`을 오류·진단 로그에서 자동 마스킹합니다.

## 통합 인터페이스

| 계층 | 지원 메서드 | 설명 |
| --- | --- | --- |
| 좌표 파싱 | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | `gitee.com` 원격 주소와 PR URL을 파싱합니다. |
| PR 읽기·파일 | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | PR 상태, 병합 가능성, diff 및 파일을 조회합니다. |
| PR 쓰기 | `markReady`, `merge` | 드래프트 PR 해제 및 `merge` / `squash` / `rebase`를 수행합니다. |
| 선택 확장 | `readDescription`, `fetchChecks`, `snapshotBatchSize` | PR 설명, 체크 실행 및 배치 크기를 제공합니다. |

## 설치

요구 사항: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (순수 ESM, 런타임 의존성 없음).

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

환경 변수 `GITEE_TOKEN`에 개인 액세스 토큰을 설정하세요. `ctx.forge`가 비활성화된 경우 `cordis.forge-registry.patch.yml`도 함께 적용할 수 있습니다.

## 설정

| 키 | 기본값 | 설명 |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | 허용되는 Gitee 호스트 목록입니다. |
| `tokenEnv` | `"GITEE_TOKEN"` | Gitee 토큰을 읽을 환경 변수 이름입니다. |
| `authMode` | `"query"` | 인증 방식(`"query"` 또는 `"bearer"`). |
| `apiBaseUrl` | `undefined` | 테스트 또는 게이트웨이용 사용자 지정 REST API 기본 URL입니다. |
| `timeoutMs` | `15000` | 요청당 HTTP 타임아웃(밀리초)입니다. |

추가 제한·캐시·페이지네이션 설정은 [docs/configuration.md](docs/configuration.md)를 참고하세요.

## 보안 및 개인정보

- **토큰 마스킹**: 오류 메시지와 진단 로그에서 토큰을 자동으로 제거합니다.
- **의도적 선택 생략**: API v5로 신뢰할 수 없는 선택 훅은 생략해 `unsupported`를 반환합니다.
- **검증 경계**: 로컬 모의 테스트와 실제 `ForgeService` 통합 테스트를 통과했으나 실제 `gitee.com` 라이브 쓰기는 미검증 상태입니다.

## 문서 및 라이선스

- 중국어 마켓 안내: [docs/MARKET-zh.md](docs/MARKET-zh.md)
- 영문 마켓 안내: [docs/MARKET-en.md](docs/MARKET-en.md)
- 스크린샷 스토리보드: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- 상세 설정 및 생태계: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- 라이선스: Apache-2.0, [LICENSE](LICENSE) 참조
