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
 *       공개 가능한 주소와 키만 넣고, 비밀번호·비밀키는 절대 넣지 마세요.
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

  // 개발계에서만 ?ws=ws://... 쿼리로 테스트 서버 주소를 임시 지정할 수 있습니다.
  var queryWsOverride = '';
  if (ENV === 'development' && window.location && window.location.search) {
    try {
      var params = new URLSearchParams(window.location.search);
      var qws = params.get('ws');
      if (qws && /^wss?:\/\//i.test(qws)) {
        queryWsOverride = qws;
      }
    } catch (e) {
      // 무시
    }
  }

  var ENV_CONFIGS = {
    development: {
      label: '개발계',
      // 관리자 테스트 모드: '바다의 기적' 버튼으로 이벤트를 즉시 전환 가능
      adminTestMode: true,
      // 실시간 멀티플레이 서버 주소 (Cloudflare Worker: mulseom-realtime-dev)
      realtimeWsUrl: queryWsOverride || 'wss://mulseom-realtime-dev.hazeyourmind.workers.dev/ws',
      defaultRoom: 'island-1',
      // 간편 소셜 로그인(카카오·구글·네이버) + 로그인 유저 클라우드 저장 서버
      authApiBase: 'https://mulseom-realtime-dev.hazeyourmind.workers.dev',
      features: {
        realtimePresence: true,  // 실시간 접속자 수 표시
        positionSync: true,      // 캐릭터 실시간 위치·모션 동기화
        realtimeChat: true,      // 실시간 말풍선 채팅·이모션 동기화
        liveChatBox: true,       // 실시간 전체 채팅 공유 + 라이브 채팅창 (개발계 선적용)
        showNpcs: true,          // 배경 NPC 캐릭터 유지 (상단 배지 미표시 · 친구 추가 불가)
        cloudAuth: true,         // 간편 소셜 로그인 (개발계 우선 적용)
        cloudSave: true,         // 로그인 유저 클라우드 저장 (개발계 우선 적용)
        socialLogin: true,       // 카카오·구글·네이버 로그인 버튼 활성화 (개발계 우선 적용)
        mochiQuizAndCampfire: true, // 모찌 연승 O/X 퀴즈 & 모닥불 직화구이 (개발계 선적용)
        marshEnhanceAndFortune: true, // 마시멜로 연속 강화·해변 왕관 & 우파루파 점술사 (개발계 선적용)
        marshCrown: true,             // 마시멜로 해변 1등 왕관 (개발계 선적용)
        axolotlFortune: true,         // 분홍 우파루파 점술사 바다 궁합·전생 카드 (개발계 선적용)
        bookRevealAndMilestones: true, // 도감 88종 전면 공개·스탬프·마일스톤 칭호 (개발계 선적용)
        uiDietV443: true,             // 모바일·PC 화면 시야 확보 UI 다이어트 (개발계 선적용)
        jellyfishTrampoline: true,    // 대왕 분홍 해파리 5단 스카이 트램펄린 & 28m 별구름 (개발계 선적용)
        oceanRideAndFantasyBiome: true // 바다 생물 직접 조종 라이딩 & 3대 환상 수중 생태계 비경 (개발계 선적용)
      },
      showEnvBadge: true
    },
    production: {
      label: '운영계',
      adminTestMode: false,
      // 실시간 멀티플레이 서버 주소 (Cloudflare Worker: mulseom-realtime)
      realtimeWsUrl: 'wss://mulseom-realtime.hazeyourmind.workers.dev/ws',
      defaultRoom: 'island-1',
      // 운영계 소셜 로그인 + 클라우드 저장 서버 (키가 등록되기 전에는 UI에서 로그인 영역을 자동으로 숨김)
      authApiBase: 'https://mulseom-realtime.hazeyourmind.workers.dev',
      features: {
        realtimePresence: true,
        positionSync: true,
        realtimeChat: true,
        liveChatBox: true,
        showNpcs: true,
        cloudAuth: true,
        cloudSave: true,
        socialLogin: true,
        mochiQuizAndCampfire: true,
        marshEnhanceAndFortune: true,
        marshCrown: true,
        axolotlFortune: true,
        bookRevealAndMilestones: true,
        uiDietV443: true,
        jellyfishTrampoline: true,
        oceanRideAndFantasyBiome: false
      },
      showEnvBadge: false
    }
  };

  var cfg = ENV_CONFIGS[ENV];

  G.ENV = ENV;
  G.ENV_CONFIG = cfg;
  G.ADMIN_TEST_MODE = cfg.adminTestMode;
  G.FEATURES = cfg.features;
  G.REALTIME_CONFIG = {
    wsUrl: cfg.realtimeWsUrl,
    defaultRoom: cfg.defaultRoom || 'island-1'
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

  // 운영계(production) 전용 소스코드 열람 · 우클릭 · 개발자도구 단축키 보호 (개발계/로컬에서는 미작동하여 개발 영향 0%)
  if (ENV === 'production') {
    var isEditableTarget = function (el) {
      if (!el || !el.tagName) return false;
      var tag = String(el.tagName).toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(el.isContentEditable);
    };

    // 1) 마우스 우클릭(컨텍스트 메뉴) 차단 (입력창 내부 제외)
    window.addEventListener(
      'contextmenu',
      function (e) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
      },
      { capture: true }
    );

    // 2) F12 · 개발자 도구(Ctrl/Cmd+Shift+I/J/C/K) · 소스 보기(Ctrl/Cmd+U) · 웹페이지 통째 저장(Ctrl/Cmd+S) 차단
    window.addEventListener(
      'keydown',
      function (e) {
        var key = String(e.key || '').toUpperCase();
        var code = Number(e.keyCode || e.which || 0);
        var ctrlOrCmd = Boolean(e.ctrlKey || e.metaKey);
        var shiftOrAlt = Boolean(e.shiftKey || e.altKey);

        // F12
        if (key === 'F12' || code === 123) {
          e.preventDefault();
          e.stopPropagation();
          return false;
        }
        // Ctrl/Cmd + Shift/Option + I, J, C, K (크롬/사파리/파이어폭스/엣지 개발자 도구)
        if (ctrlOrCmd && shiftOrAlt && (key === 'I' || key === 'J' || key === 'C' || key === 'K' || code === 73 || code === 74 || code === 67 || code === 75)) {
          e.preventDefault();
          e.stopPropagation();
          return false;
        }
        // Ctrl/Cmd + U (페이지 소스 보기) / Ctrl/Cmd + S (웹페이지 다른 이름으로 저장)
        if (ctrlOrCmd && !shiftOrAlt && (key === 'U' || key === 'S' || code === 85 || code === 83)) {
          e.preventDefault();
          e.stopPropagation();
          return false;
        }
      },
      { capture: true }
    );

    // 3) 이미지·캔버스 무단 드래그 저장 방지
    window.addEventListener(
      'dragstart',
      function (e) {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
      },
      { capture: true }
    );
  }
})();
