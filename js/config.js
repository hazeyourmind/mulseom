/*
 * 물섬(MULSEOM) 환경 설정
 * ---------------------------------------------------------------------------
 * 접속한 주소를 보고 운영계/개발계를 자동으로 판별합니다.
 *
 *   개발계(development)
 *     - dev.<프로젝트명>.pages.dev   (Cloudflare Pages의 dev 브랜치 미리보기 주소)
 *     - localhost, 127.0.0.1, 내 컴퓨터에서 index.html을 직접 연 경우(file://)
 *
 *   운영계(production)
 *     - 위에 해당하지 않는 모든 주소 (예: mulseom.pages.dev)
 *     - 판별이 애매하면 항상 운영계로 취급합니다(안전한 쪽 기본값).
 *
 * 주의: 이 파일은 브라우저에 그대로 공개됩니다.
 *       Supabase의 "anon(public) key"처럼 공개 가능한 값만 넣고,
 *       service_role 키나 비밀번호는 절대 넣지 마세요.
 */
(function () {
  'use strict';

  var G = (window.Game = window.Game || {});

  var host = String((window.location && window.location.hostname) || '').toLowerCase();
  var protocol = String((window.location && window.location.protocol) || '');

  var isLocal =
    protocol === 'file:' ||
    host === '' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]';

  // Cloudflare Pages 브랜치 별칭: dev.<프로젝트명>.pages.dev
  var isDevPreview = /^dev\.[a-z0-9-]+\.pages\.dev$/.test(host);

  var ENV = isLocal || isDevPreview ? 'development' : 'production';

  var ENV_CONFIGS = {
    development: {
      label: '개발계',
      // 관리자 테스트 모드: '바다의 기적' 버튼으로 이벤트를 즉시 전환 가능
      adminTestMode: true,
      // 개발용 Supabase 프로젝트 (예: mulseom-dev) — 아직 연결 전이라 비워 둠
      supabaseUrl: '',
      supabaseAnonKey: '',
      // 신규 기능 스위치 (개발계에서 먼저 켜서 검증한 뒤 운영계에 반영)
      features: {
        realtimePresence: false, // Supabase Realtime Presence: 실제 접속자 수
        positionSync: false,     // Supabase Realtime Broadcast: 캐릭터 위치 동기화
        realtimeChat: false,     // 실제 이용자 간 채팅
        cloudAuth: false,        // Supabase Auth 로그인
        cloudSave: false,        // 도감·캐릭터 데이터 서버 저장
        socialLogin: false       // 카카오·네이버·구글·애플 로그인
      },
      showEnvBadge: true
    },
    production: {
      label: '운영계',
      adminTestMode: false,
      // 운영용 Supabase 프로젝트 (예: mulseom-prod) — 아직 연결 전이라 비워 둠
      supabaseUrl: '',
      supabaseAnonKey: '',
      features: {
        realtimePresence: false,
        positionSync: false,
        realtimeChat: false,
        cloudAuth: false,
        cloudSave: false,
        socialLogin: false
      },
      showEnvBadge: false
    }
  };

  var cfg = ENV_CONFIGS[ENV];

  G.ENV = ENV;
  G.ENV_CONFIG = cfg;
  G.ADMIN_TEST_MODE = cfg.adminTestMode;
  G.FEATURES = cfg.features;
  G.CLOUD_AUTH_CONFIG = {
    supabaseUrl: cfg.supabaseUrl,
    supabaseAnonKey: cfg.supabaseAnonKey
  };

  // 개발계에서만 화면 구석에 작은 'DEV' 표시 (운영계에는 표시되지 않음)
  if (cfg.showEnvBadge) {
    var addBadge = function () {
      if (document.getElementById('mulseom-env-badge')) return;
      var b = document.createElement('div');
      b.id = 'mulseom-env-badge';
      b.textContent = 'DEV · ' + cfg.label;
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = [
        'position:fixed',
        'left:calc(8px + env(safe-area-inset-left, 0px))',
        'bottom:calc(8px + env(safe-area-inset-bottom, 0px))',
        'z-index:2147483000',
        'padding:3px 8px',
        'border-radius:999px',
        'background:rgba(255,120,60,0.88)',
        'color:#fff',
        'font:600 11px/1.4 system-ui,sans-serif',
        'letter-spacing:0.02em',
        'pointer-events:none',
        'opacity:0.85'
      ].join(';');
      document.body.appendChild(b);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', addBadge);
    } else {
      addBadge();
    }
  }
})();
