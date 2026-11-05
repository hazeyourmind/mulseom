# 물섬 (MULSEOM)

나만의 작은 바다. 빌드 과정이 없는 정적 웹 게임입니다(HTML + CSS + JavaScript + Three.js r149).

## 환경 구성

| 구분 | Git 브랜치 | 주소 (Cloudflare Pages 무료) | 관리자 테스트 모드 |
|---|---|---|---|
| 운영계 (일반 공개) | `main` | `https://mulseom.pages.dev` | 꺼짐 |
| 개발계 (신규 기능 검증) | `dev` | `https://dev.mulseom.pages.dev` | 켜짐 |
| 내 컴퓨터 | — | `http://localhost:8765` 또는 `index.html` 직접 열기 | 켜짐 |

- 운영계·개발계 판별은 [`js/config.js`](js/config.js)가 **접속 주소**로 자동 결정합니다. 애매하면 항상 운영계로 취급합니다.
- 프로젝트 이름 `mulseom`이 이미 사용 중이면 Cloudflare가 다른 이름을 붙일 수 있습니다(예: `mulseom-abc.pages.dev`). 그 경우에도 `dev.` 로 시작하는 주소는 개발계로 인식됩니다.

## Cloudflare Pages 설정값

| 항목 | 값 |
|---|---|
| Framework preset | `None` |
| Build command | (비워 둠) |
| Build output directory | `/` (프로젝트 루트) |
| Production branch | `main` |
| Preview branches | `dev` 만 (Custom branches) |

## 작업 규칙

1. 새 기능은 **항상 `dev` 브랜치**에서 작업하고 개발계 주소에서 확인합니다.
2. `dev`에 올린 코드는 **운영계에 자동 반영되지 않습니다.**
3. 운영계 반영은 GitHub에서 `dev → main` Pull Request를 만들고 **직접 승인(Merge)** 할 때만 이뤄집니다.
4. 운영 반영 후에는 버전 태그(`v1.0.0`, `v1.0.1` …)를 남깁니다.
5. 문제가 생기면 Cloudflare Pages 대시보드의 배포 이력에서 이전 배포로 **롤백**합니다. 자세한 절차는 [docs/RELEASE.md](docs/RELEASE.md)를 보세요.

## 로컬 실행

```bash
python3 -m http.server 8765
# 브라우저에서 http://localhost:8765 열기
```

## 현재 공개 범위 (싱글플레이)

- 화면 속 다른 다이버는 모두 **NPC**입니다. 상단에는 `NPC 다이버 N명 | 싱글플레이`로 표시합니다.
- 계정은 정식 회원이 아닌 **이 브라우저 전용 로컬 프로필**입니다. 소셜 로그인은 '준비 중'으로 비활성화했습니다.
- **방문자(비로그인)는 아무것도 저장되지 않아** 새로고침·재접속 시 처음부터 시작합니다.
- 로컬 프로필을 만든(로그인한) 사람만 기록이 이 브라우저 `localStorage`에 저장됩니다.
- 실제 멀티플레이 계획은 [docs/MULTIPLAYER_PLAN.md](docs/MULTIPLAYER_PLAN.md)에 있습니다.

> 이 저장소의 파일은 모두 공개 사이트에도 그대로 올라갑니다. **비밀번호·service_role 키 같은 비밀값은 절대 커밋하지 마세요.**
