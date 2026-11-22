# 물섬 (MULSEOM) 검색엔진 & 웹게임 디렉토리 원스톱 등록 키트

> **유입 채널별 추적 링크 원칙**: 아래 링크 뒤에 붙은 `?ref=...` 값은 물섬 접속 시 자동으로 D1 `visit_inflow` 테이블에 기록되고 주소창에서는 깔끔하게 지워집니다.  
> 개발계 관리자 페이지(`/admin`)의 **유입 경로별 규모 · 체류 · 전환** 표에서 채널별 **방문자 수 / 평균 체류시간 / 3분+ 몰입률 / 회원 전환 수**를 바로 비교할 수 있습니다.

---

## 1. 검색엔진 (Google · Naver) 3분 등록 절차

### ① Google Search Console
1. 접속: `https://search.google.com/search-console`
2. **속성 추가 → URL 접두어** 선택 → `https://mulseom.pages.dev/` 입력
3. **HTML 태그** 확인 선택 → 메타 태그 복사 (예: `<meta name="google-site-verification" content="..." />`)
   - 이후 에이전트에게 붙여주시면 [index.html](file:///Users/minji/antigravity/게임/index.html)에 넣어 바로 배포해 드립니다.
4. 소유권 확인 완료 후 왼쪽 메뉴 **Sitemaps → 새 사이트맵 추가**에 아래 주소 입력:
   - `https://mulseom.pages.dev/sitemap.xml`
5. 상단 URL 검사창에 아래 3개 페이지를 한 번씩 넣어 **색인 생성 요청**:
   - `https://mulseom.pages.dev/`
   - `https://mulseom.pages.dev/asmr`
   - `https://mulseom.pages.dev/guide`

### ② 네이버 서치어드바이저 (Naver Search Advisor)
1. 접속: `https://searchadvisor.naver.com/`
2. 웹마스터 도구 → 사이트 등록: `https://mulseom.pages.dev`
3. HTML 메타 태그 소유 확인 후 → **요청 → 사이트맵 제출**: `https://mulseom.pages.dev/sitemap.xml`
4. **요청 → 웹 페이지 수집**으로 `/`, `/asmr`, `/guide` 3개 수집 요청

---

## 2. 글로벌 무료 웹게임 포털 등록 (상시 자동 유입 1순위)

### ① itch.io (HTML5 / WebGL 바로 등록)
- **등록 주소**: `https://itch.io/game/new`
- **Embed 설정**: `Kind of project` → **HTML**, Viewport dimensions → **1280 × 720** (또는 Responsive fullscreen 체크), `Mobile friendly` 체크, `Fullscreen button` 체크
- **Title**: `MULSEOM — Cozy 3D Ocean & Private Beach`
- **Short description**:
  > Dive into a peaceful 3D ocean in 3 seconds with zero install. Swim with 114 marine species, raise a baby fish buddy, and relax on your private beach.
- **Genre / Tags**: `Simulation` · Tags: `cozy`, `relaxing`, `3d`, `ocean`, `fish`, `asmr`, `multiplayer`, `virtual-pet`, `browser`, `no-download`
- **Full Description (복붙용)**:
  ```markdown
  🌊 **MULSEOM (물섬)** is a cozy, zero-install 3D ocean sanctuary right in your browser.

  ### ✨ What you can do
  - **Dive & Swim with 114 Marine Species**: Meet turtles, jellyfish, manta rays, and glowing abyss fish — build affinity to swim alongside them.
  - **Raise Your Custom Companion Fish**: Hatch an egg at the Coral Cradle, customize accessories & auras, and pet/feed your buddy.
  - **Decorate Your Private Beach**: Place parasols, hammocks, campfires, and glowing shells, then invite friends via link.
  - **Dynamic Wave ASMR**: Sunlight ripples, sunset skies, starry nights, and a customizable ocean sound mixer.
  - **Mini Challenges & Co-op**: Toast 10-stack campfire marshmallows, bounce on the Jellyfish Trampoline, read/send wave bottle letters, and check your ocean fortune with Upa!

  Supports both **English & Korean** (`?lang=en`), on Desktop & Mobile browsers.
  Direct link: https://mulseom.pages.dev/?lang=en&ref=itch
  ```
- **itch.io 업로드용 HTML 파일** (아래 코드를 `index.html`로 저장해 `zip`으로 압축 업로드하면 iframe으로 바로 실행됨):
  ```html
  <!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>MULSEOM</title>
    <style>
      html, body, iframe { margin: 0; padding: 0; width: 100%; height: 100%; border: 0; background: #071423; overflow: hidden; }
    </style>
  </head>
  <body>
    <iframe
      src="https://mulseom.pages.dev/?lang=en&amp;ref=itch"
      allow="autoplay; fullscreen; clipboard-write"
      allowfullscreen>
    </iframe>
  </body>
  </html>
  ```

### ② Reddit (실시간 피드백 & 해외 트래픽)
1. **`r/WebGames`** (제목 규칙: `[HTML5]` 등 태그/직접 플레이 강조)
   - **제목**: `MULSEOM — A cozy 3D ocean & private beach web game you can play in 3 seconds (Desktop & Mobile, no login needed)`
   - **링크**: `https://mulseom.pages.dev/?lang=en&ref=reddit_webgames`
   - **첫 댓글(개발자 노트)**:
     > Hey r/WebGames! I built **MULSEOM**, a zero-install 3D ocean relaxation game running on Three.js + Cloudflare Workers/Durable Objects. You can dive right in without signing up, discover 114 marine creatures, raise your own companion fish, decorate a private beach island, or just chill to ocean ASMR. Would love any feedback on mobile/desktop performance or early-game flow!
2. **`r/CozyGamers`** (감성 스크린샷/8초 힐링 클립 영상과 함께 추천)
   - **링크**: `https://mulseom.pages.dev/?lang=en&ref=reddit_cozy`
3. **`r/threejs`** (Three.js 기술 쇼케이스 + 성능 최적화 공유)
   - **링크**: `https://mulseom.pages.dev/?lang=en&ref=reddit_threejs`

### ③ 국내 웹게임 · 메이커 커뮤니티 등록 링크표

| 채널 | 용도 | 전용 추적 URL |
|---|---|---|
| 메타모아 (Metamoa) | 업데이트 · 피처드 | `https://mulseom.pages.dev/?ref=metamoa` |
| 플레이이닛 (PlayInit) | 웹게임 큐레이션 | `https://mulseom.pages.dev/?ref=playinit` |
| 디스콰이엇 (Disquiet) | 메이커로그 · 프로덕트 | `https://mulseom.pages.dev/?ref=disquiet` |
| 긱뉴스 (Show GN) | 개발기 · 아키텍처 공유 | `https://mulseom.pages.dev/?ref=geeknews` |
| 루리웹 자작게임 | 자작 3D 웹게임 소개 | `https://mulseom.pages.dev/?ref=ruliweb` |
| 인스타 프로필/스토리 | ASMR/릴스 전환 | `https://mulseom.pages.dev/?ref=ig` |
| 검색엔진 ASMR 랜딩 | 파도소리·물멍 검색 | `https://mulseom.pages.dev/asmr` |
| 검색엔진 가이드 랜딩 | 설치 없는 게임 검색 | `https://mulseom.pages.dev/guide` |

---

## 3. CrazyGames / Poki 심사 전 체크포인트
- 외부 소셜 로그인(`카카오/네이버`)이나 외부 페이지 이동 버튼은 글로벌 포털(CrazyGames/Poki) SDK 검수 시 포털 버전 분기가 필요할 수 있습니다. 먼저 **itch.io + PlayInit + 검색엔진(SEO) + Reddit**으로 해외 체류·로딩 데이터를 확인한 뒤, 반응이 좋으면 포털 전용 빌드 여부를 판단하는 것이 가장 안전합니다.
