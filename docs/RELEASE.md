# 운영 배포 · 롤백 절차

## 평소 개발 흐름

```mermaid
flowchart LR
  A["dev 브랜치에 작업 push"] --> B["개발계 자동 배포<br/>dev.mulseom.pages.dev"]
  B --> C{"개발계에서 확인 OK?"}
  C -- 아니오 --> A
  C -- 예 --> D["GitHub에서 dev → main<br/>Pull Request 생성"]
  D --> E["직접 검토 후 Merge (승인)"]
  E --> F["운영계 자동 배포<br/>mulseom.pages.dev"]
  F --> G["버전 태그 기록 (예: v1.0.1)"]
```

- `dev`에 push하면 **개발계만** 바뀝니다. 운영계는 `main`이 바뀔 때만 배포됩니다.
- 캐시 때문에 이용자 화면이 바뀌지 않을 수 있으니, 배포 전에 `index.html` 안의 `?v=숫자`를 1씩 올려 주세요.

## 운영 반영 전 체크리스트

- [ ] 개발계 주소에서 PC와 휴대폰 모두 직접 실행해 봄
- [ ] 로딩 화면 → 캐릭터 만들기 → 바다 입장까지 오류 없음
- [ ] `index.html`의 `?v=` 버전 숫자를 올림
- [ ] `js/config.js`의 운영계(`production`) 설정이 의도한 값인지 확인 (`adminTestMode: false`)
- [ ] 비밀값(service_role 키, 비밀번호)이 코드에 없음

## 문제가 생겼을 때: 롤백 (2가지 방법)

### 방법 A — Cloudflare 대시보드에서 즉시 되돌리기 (가장 빠름, 추천)
1. Cloudflare 대시보드 → **Workers & Pages** → `mulseom` 프로젝트 → **Deployments**
2. **Production** 배포 목록에서 정상이던 이전 배포를 찾습니다.
3. 오른쪽 `⋯` 메뉴 → **Rollback to this deployment** 를 누릅니다.
4. 몇 초 안에 운영계가 이전 버전으로 돌아갑니다.

> 롤백은 화면만 되돌립니다. 이후 `main`에 새 커밋이 들어가면 다시 그 커밋이 배포되므로, 원인을 고친 뒤 정상적으로 다시 반영하세요.

### 방법 B — Git으로 되돌리기
GitHub의 해당 Pull Request 페이지에서 **Revert** 버튼을 누르면 되돌리는 Pull Request가 만들어집니다. 그것을 Merge하면 운영계가 재배포됩니다.

## 버전 기록 (태그)

| 태그 | 내용 |
|---|---|
| `v0.0.0-original` | 배포 준비 전 원본 스냅샷 |
| `v1.0.0` | 첫 공개 런칭 (싱글플레이) — 운영 반영 시 기록 |
