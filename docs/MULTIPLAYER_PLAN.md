# 실시간 메타버스 구조 및 확장 계획

## 1. 현재 구현 완료된 실시간 멀티플레이 구조 (1단계 — 완료)

```mermaid
flowchart LR
  subgraph Pages["Cloudflare Pages (정적 게임 화면 · 무료)"]
    DEVW["개발계<br/>dev.mulseom.pages.dev"]
    PRODW["운영계<br/>mulseom.pages.dev"]
  end
  subgraph Workers["Cloudflare Workers + Durable Objects (실시간 서버 · 무료)"]
    RTDEV["mulseom-realtime-dev<br/>개발 전용 바다 방"]
    RTPROD["mulseom-realtime<br/>운영 전용 바다 방"]
  end
  DEVW -- "WebSocket (WSS)" --> RTDEV
  PRODW -- "WebSocket (WSS)" --> RTPROD
```

### 왜 Cloudflare Durable Objects(WebSocket Hibernation)인가?
- **메타버스 이동 트래픽에 유리한 무료 한도**: 이용자가 보내는 WebSocket 메시지 **20개를 요청 1건**으로 계산하고, 서버가 다른 이용자들에게 뿌리는 수신 메시지는 요청 수에 포함되지 않습니다(무료 한도 하루 10만 요청 = 수신 제외 송신 메시지 하루 최대 200만 건 수준).
- **자동 동면(Hibernation)**: 아무도 움직이지 않을 때는 서버 객체가 메모리에서 잠들고, keepalive `ping`/`pong`은 엣지가 자동으로 응답해 시간당 비용 한도(GB-s)를 소모하지 않습니다.
- **자동 요금 폭탄 없음**: 무료 플랜은 카드 등록 없이 사용하며, 한도를 넘더라도 유료로 전환되지 않고 당일 자정(UTC)까지만 제한됩니다.

### 구성 파일
| 파일 | 역할 |
|---|---|
| [`server/wrangler.toml`](../server/wrangler.toml) | 개발계(`mulseom-realtime-dev`)와 운영계(`mulseom-realtime`) 분리 설정 |
| [`server/src/index.js`](../server/src/index.js) | `MulseomRoom` Durable Object — 접속자 집계, 방 자동 분산(50명 단위), 위치·공간·외형·채팅·이모션 동기화, 도배 차단 |
| [`server/src/chat-filter.js`](../server/src/chat-filter.js) | 한국어·영어 욕설 순화 필터 |
| [`js/online.js`](../js/online.js) | 브라우저 WebSocket 클라이언트, 자동 재연결, 초당 5회·정지 시 생략 위치 최적화, 클라이언트 도배·욕설 필터 |
| [`js/config.js`](../js/config.js) | 접속 주소로 개발계·운영계를 자동 판별해 각자의 실시간 서버 주소로 연결 |

---

## 2. 다음 단계 확장 계획 (2단계 — 정식 클라우드 계정 & 도감 서버 저장)

현재는 비로그인 방문자는 재접속 시 초기화되고, 로컬 프로필을 만든 이용자는 현재 브라우저(`localStorage`)에 저장됩니다.
추후 **다른 기기(PC ↔ 휴대폰)에서도 같은 계정으로 이어 하기**를 원할 때 개발계(`dev`)에서 아래 구성을 연결합니다.

- **추천 무료 서비스**: Supabase Free 플랜 프로젝트 2개 (`mulseom-dev`, `mulseom-prod`)
  - 실시간 위치 트래픽은 이미 Cloudflare Durable Objects가 담당하므로, Supabase는 **로그인(Auth)과 도감·아지트 저장(Postgres DB)** 에만 사용해 무료 한도 안에서 넉넉하게 운영할 수 있습니다.
- **준비된 DB 스키마 초안**: [`supabase/schema.sql`](../supabase/schema.sql) (모든 테이블 행 단위 보안 RLS 포함)
- **켜는 스위치**: [`js/config.js`](../js/config.js)의 `features.cloudAuth`, `features.cloudSave`, `features.socialLogin`
