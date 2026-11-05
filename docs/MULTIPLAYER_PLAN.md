# 멀티플레이 개발 계획 (개발계 전용)

> 현재 운영계는 **싱글플레이**입니다. 아래 기능은 모두 **`dev` 브랜치 + 개발용 Supabase**에서 먼저 만들고 검증한 뒤 운영계에 반영합니다.
> 기존 NPC 시스템(`NPC_CONFIGS`, `realmNpcs`, 군중 테스트)은 **삭제하지 않습니다.** 실제 이용자가 적을 때 바다가 비어 보이지 않도록 함께 씁니다.

## 1. 전체 구조

```mermaid
flowchart LR
  subgraph CF["Cloudflare Pages (무료, 정적)"]
    DEVW["개발계<br/>dev.mulseom.pages.dev"]
    PRODW["운영계<br/>mulseom.pages.dev"]
  end
  subgraph SB["Supabase 무료 플랜 (프로젝트 2개)"]
    SBD["mulseom-dev<br/>Auth · Postgres · Realtime"]
    SBP["mulseom-prod<br/>Auth · Postgres · Realtime"]
  end
  DEVW -- "config.js development 키" --> SBD
  PRODW -- "config.js production 키" --> SBP
```

- 별도 서버는 두지 않습니다. 브라우저가 Supabase에 직접 연결합니다.
- 개발용·운영용 키는 [`js/config.js`](../js/config.js)의 `development` / `production` 항목에 각각 넣습니다.
- 넣는 값은 **Project URL과 anon(public) key만**입니다. `service_role` 키는 절대 넣지 마세요.

## 2. 기능 스위치 (`js/config.js` → `features`)

| 스위치 | 기능 | Supabase 기능 | 현재 |
|---|---|---|---|
| `realtimePresence` | 실제 접속자 수와 접속자 목록 | Realtime **Presence** | 꺼짐 |
| `positionSync` | 캐릭터 위치·동작 동기화 | Realtime **Broadcast** | 꺼짐 |
| `realtimeChat` | 이용자 간 채팅 | Realtime **Broadcast** (+ 필요하면 테이블 저장) | 꺼짐 |
| `cloudAuth` | 정식 회원 로그인 | **Auth** (이메일 또는 매직링크) | 꺼짐 |
| `socialLogin` | 카카오·구글 등 소셜 로그인 | **Auth** OAuth 공급자 | 꺼짐 |
| `cloudSave` | 도감·캐릭터·아지트 서버 저장 | **Postgres** + RLS | 꺼짐 |

이미 연결해 둔 부분:
- `realtimePresence`가 꺼져 있으면 상단 표시는 `NPC 다이버 N명 | 싱글플레이`이고, 켜면 기존 `현재 N명` 표시 경로가 살아납니다. (`main.js` → `_setupAccountAndPresenceUI`)
- `socialLogin`이 꺼져 있으면 소셜 버튼이 '준비 중'으로 비활성화되고, 켜면 기존 `loginOrRegisterSocial` 경로가 살아납니다.
- `cloudSave`를 켜면 첫 입장 때 나오는 '브라우저에만 저장' 안내가 더 이상 표시되지 않습니다.

## 3. 구현 순서 (추천)

1. **Supabase 개발 프로젝트 만들기** (`mulseom-dev`) → `config.js` development에 URL과 anon key 입력
2. **SDK 추가**: `index.html`에서 `js/config.js` 바로 다음 줄에 `@supabase/supabase-js@2` UMD 스크립트를 넣습니다. 빌드 도구는 쓰지 않습니다.
3. **새 파일 `js/online.js`** 만들기: 아래 인터페이스로 Supabase 접근을 한곳에 모읍니다. `main.js`는 이 인터페이스만 호출합니다.
   ```js
   window.Game.Online = {
     isEnabled(),                    // config에 URL·키가 있고 해당 feature가 켜졌는지
     connect(roomId, me),            // 채널 입장 (예: 'island:public', 'spot:<id>')
     onPresence(cb),                 // 접속자 목록 변경
     sendPose({x,y,z,rotY,anim}),    // 위치 전송 (움직일 때만, 초당 4~5회 이하)
     onPose(cb),                     // 다른 이용자 위치 수신 → CuteCharacter로 렌더
     sendChat(text), onChat(cb),
     disconnect()
   };
   ```
4. Presence → 위치 동기화 → 채팅 → Auth → 클라우드 저장 순서로 하나씩 켭니다.
5. 다른 이용자 캐릭터는 기존 `window.Game.CuteCharacter`로 만들고, NPC와 구분되는 이름표를 붙입니다.
6. 개발계에서 충분히 검증한 뒤 **운영용 프로젝트 `mulseom-prod`** 를 만들어 같은 스키마를 적용하고, `config.js` production에 키를 넣어 `dev → main` PR로 반영합니다.

## 4. 무료 한도와 주의사항 (Supabase Free)

| 항목 | 한도 | 물섬 설계 기준 |
|---|---|---|
| 활성 프로젝트 | 2개 | dev 1개 + prod 1개 (여유 없음) |
| Realtime 동시 접속 | 200명 | 공개 바다 1개 방 기준 충분 |
| Realtime 메시지 | 월 200만 건 | 위치 전송 횟수가 핵심 변수 |
| 초당 메시지 | 100건 | **위치는 초당 4~5회 이하, 멈춰 있으면 전송하지 않음** |
| 비활성 일시정지 | 7일 동안 사용이 없으면 일시정지 | 개발계는 직접 '재개'하면 됨 |

- 결제 수단을 등록하지 않으면 유료로 자동 전환되지 않습니다. 한도를 넘으면 제한만 걸립니다.
- 모든 테이블에 **RLS(행 단위 보안)를 반드시 켭니다.** anon key는 공개되는 값이기 때문입니다.
- 채팅은 공개 서비스이므로 **신고와 금칙어 필터**를 함께 계획하세요.

## 5. 데이터베이스 초안

[`supabase/schema.sql`](../supabase/schema.sql) — 개발용 프로젝트의 SQL Editor에서 먼저 실행해 보고, 검증이 끝나면 운영용에도 똑같이 실행합니다.
