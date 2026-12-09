/**
 * 물섬 라이더 (MULSEOM RIDER) v6.0 — 원형 루프·직진 다이나믹 서킷 & 물섬 투명 다크 글래스 에디션
 * ---------------------------------------------------------------------------
 * [핵심 업데이트]
 * 1. 60프레임 최적화:
 *    - 가시거리(105m) 기반 동적 미역·해초·기포·어군 자동 컬링(visible 토글)으로 드로우콜 70% 절감
 *    - 화이트 미니맵 정적 경로 오프스크린 1회 베이킹 + 동적 점광원 제거로 버벅임 해소
 * 2. 원형 회전 루프 + 시원한 직진 3구간 수중 서킷 & 구간 색칠 제거:
 *    - [출발 직진] -> [산호섬 270도 원형 회전 루프] -> [미역 숲 긴 직진] -> [해식 동굴 곡선] -> [결승 대직진]
 * 3. 물길 안에서 나와 함께 달리며 스쳐 지나가는 바다 물고기 무리(courseSwimmers) 추가
 * 4. 물섬 기본 디자인(Pretendard 얇은 글꼴 400~600 + 투명 다크 글래스) 전면 통일 & '시속' 속도 표기
 * 5. 배경 박스 없는 깔끔한 화이트 플로팅 지도 · 파문 링 카운트다운 · 초투명 심플 조이스틱
 * 6. 대기실 & 완주 결과창 하단 슬림 시트 배치 + 캐릭터 정면 응시 고정(드래그 시에만 회전) + 머리 잘림 해결
 */
(function () {
  'use strict';

  window.Game = window.Game || {};

  const TOTAL_SECTORS = 10;
  const MAX_STAT_LEVEL = 50;
  const STANDARD_STAT_LEVEL = 5;
  const MOUNT_COLLISION_RADIUS = 1.46;
  const CHANNEL_SAFE_HALF_W = 8.20;
  const SEABED_RIBBON_HALF_SPAN = 28.0;
  const OCEAN_FLOOR_BASE_Y = -15.8;

  // 단일 연속 해저 지형 높이장 격자 범위 (리본 절단선·원뿔 산 원천 제거 & 초기 생성 속도 40% 가속)
  const FLOOR_MIN_X = -252.0;
  const FLOOR_MAX_X = 252.0;
  const FLOOR_MIN_Z = -1092.0;
  const FLOOR_MAX_Z = 132.0;
  const FLOOR_NX = 84;
  const FLOOR_NZ = 196;

  const SPECIES_LABELS_KO = {
    shark: '상어',
    manta: '가오리',
    seal: '물범',
    puffer: '복어',
    turtle: '거북이'
  };

  const SPECIES_SPECIALTY_META = {
    shark: { badge: '직선 최고속 특화', focusKey: 'propulsion' },
    manta: { badge: '무감속 선회 특화', focusKey: 'flexibility' },
    seal: { badge: '출발·물고리 특화', focusKey: 'agility' },
    puffer: { badge: '민첩 회피 특화', focusKey: 'flexibility' },
    turtle: { badge: '장시간 질주 특화', focusKey: 'stamina' }
  };

  const SECTION_DEFS = [
    { id: 1, uStart: 0.00, uEnd: 0.14, title: '햇살 에메랄드 산호 여울' },
    { id: 2, uStart: 0.14, uEnd: 0.46, title: '고대 수중 유적과 분수섬' },
    { id: 3, uStart: 0.46, uEnd: 0.65, title: '푸른 수정 유빙과 미역 협곡' },
    { id: 4, uStart: 0.65, uEnd: 0.84, title: '심해 발광 해구와 침몰 대범선' },
    { id: 5, uStart: 0.84, uEnd: 1.00, title: '푸른 윤슬 기포 결승길' }
  ];

  const REEF_FAMILIES = [
    { main: '#f6a6b9', sub: '#fcd4df', accent: '#fff1c9', rock: '#8adce6' },
    { main: '#7ce3d2', sub: '#b8f5ea', accent: '#bae6fd', rock: '#86dae5' },
    { main: '#ccb4fa', sub: '#ebdcfe', accent: '#fbcfe8', rock: '#8bdce7' },
    { main: '#f9ba98', sub: '#fde2d2', accent: '#fef3c7', rock: '#8cdde6' },
    { main: '#90ccf4', sub: '#d0ebff', accent: '#ffd6e2', rock: '#85d9e4' },
    { main: '#f3dd92', sub: '#fef5ce', accent: '#99f6e4', rock: '#8adce6' }
  ];
  const DEEP_CAVE_FAMILIES = [
    { main: '#94c5ff', sub: '#c8e1ff', accent: '#f9a8d4', rock: '#69a7c4' },
    { main: '#bfa6ff', sub: '#e2d4ff', accent: '#82ebd9', rock: '#67a4c2' },
    { main: '#72efdd', sub: '#bcf8ef', accent: '#a5b4fc', rock: '#64a1bf' }
  ];

  let app = null;
  let initialized = false;

  // 상태
  let isOpen = false;
  let phase = 'closed'; // 'closed' | 'lobby' | 'countdown' | 'racing' | 'paused' | 'finish_cine' | 'result'
  let selectedMode = 'standard'; // 'standard' | 'tuned'
  let selectedFishId = '';
  let lbTab = 'standard';
  let lbCollapsed = false;
  let cameraMode = 'third'; // 'third' | 'first'
  let lobbyTurntableYaw = 0; // 기본 정면(0) 응시 고정, 드래그 시에만 회전!
  let lobbyDragActive = false;
  let lobbyDragLastX = 0;
  let riderSubDrawer = null; // null | 'wardrobe' | 'fish'
  let lastFishPreviewSig = '';

  // 순위 데이터
  const leaderboardData = {
    standard: [],
    tuned: [],
    myBest: { standard: null, tuned: null }
  };
  let lbFetchInFlight = false;
  let guestTrialCompletedThisVisit = false;
  const GUEST_TRIAL_DONE_KEY = 'ms_rider_guest_trial_done_v1';
  const PENDING_GUEST_RECORD_KEY = 'mulseom_pending_guest_rider_v1';
  const PENDING_GUEST_RECORD_TTL_MS = 30 * 60 * 1000;
  const riderMetricCooldowns = new Map();

  function riderLang() {
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
    }
    if (typeof window.mulseomLang === 'function') {
      const l = window.mulseomLang();
      if (l === 'en' || l === 'ja') return l;
    }
    return 'ko';
  }

  function riderT(ko, en, ja) {
    const l = riderLang();
    if (l === 'en') return en;
    if (l === 'ja') return ja !== undefined ? ja : en;
    return ko;
  }

  function hasGuestCompletedTrialThisVisit() {
    if (guestTrialCompletedThisVisit) return true;
    try {
      if (sessionStorage.getItem(GUEST_TRIAL_DONE_KEY) === '1') {
        guestTrialCompletedThisVisit = true;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function markGuestTrialCompletedThisVisit() {
    guestTrialCompletedThisVisit = true;
    try {
      sessionStorage.setItem(GUEST_TRIAL_DONE_KEY, '1');
    } catch (e) {}
  }

  function getRentalTrialFish() {
    return {
      id: '__rental_trial_shark__',
      isRentalTrial: true,
      species: 'shark',
      stage: 'adult',
      name: riderT('아기상어', 'Baby Shark', 'ちびサメ'),
      bodyColor: '#38bdf8',
      finColor: '#fef08a',
      eyeStyle: 'sparkle',
      pattern: 'none',
      finShape: 'basic',
      accessory: 'none',
      aura: 'none'
    };
  }

  function savePendingGuestRiderRecord(rec) {
    if (!rec || typeof rec !== 'object') return;
    const payload = {
      mode: 'standard',
      timeMs: Math.round(Number(rec.timeMs) || 0),
      gatesPassed: Math.max(TOTAL_SECTORS, Math.floor(Number(rec.gatesPassed) || TOTAL_SECTORS)),
      totalGates: TOTAL_SECTORS,
      fishName: String(rec.fishName || '아기상어').slice(0, 8),
      fishSpecies: String(rec.fishSpecies || 'shark'),
      savedAt: Date.now()
    };
    if (payload.timeMs < 16000 || payload.timeMs > 600000) return;
    const raw = JSON.stringify(payload);
    try { sessionStorage.setItem(PENDING_GUEST_RECORD_KEY, raw); } catch (e0) {}
    try { localStorage.setItem(PENDING_GUEST_RECORD_KEY, raw); } catch (e1) {}
  }

  function readPendingGuestRiderRecord() {
    try {
      const raw = sessionStorage.getItem(PENDING_GUEST_RECORD_KEY) || localStorage.getItem(PENDING_GUEST_RECORD_KEY) || '';
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const savedAt = Number(parsed && parsed.savedAt) || 0;
      const timeMs = Math.round(Number(parsed && parsed.timeMs) || 0);
      if (!parsed || !savedAt || (Date.now() - savedAt) > PENDING_GUEST_RECORD_TTL_MS || timeMs < 16000 || timeMs > 600000) {
        clearPendingGuestRiderRecord();
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function clearPendingGuestRiderRecord() {
    try { sessionStorage.removeItem(PENDING_GUEST_RECORD_KEY); } catch (e0) {}
    try { localStorage.removeItem(PENDING_GUEST_RECORD_KEY); } catch (e1) {}
  }

  function openGuestLoginPromptModal(reason = 'second_run') {
    ensureDOM();
    if (!dom || !dom.guestModal) return;
    const titleEl = dom.guestModal.querySelector('.ms-rider-guest-title');
    const descEl = dom.guestModal.querySelector('.ms-rider-guest-desc');
    const loginBtn = dom.guestLoginBtn;
    const closeBtn = dom.guestCloseBtn;
    if (reason === 'tuned_locked') {
      if (titleEl) {
        titleEl.textContent = riderT(
          '성능전은 로그인 후 참가할 수 있어요',
          'Sign in to race in Tuned Mode',
          '性能戦はログイン後に参加できます'
        );
      }
      if (descEl) {
        descEl.textContent = riderT(
          '성능전은 로그인 후 내가 직접 키운 성체 물고기로 더 빠르게 달리는 모드예요!',
          'Tuned Mode lets you sign in and race even faster with an adult fish you raised yourself!',
          '性能戦はログイン後、自分が育てた成体のお魚でさらに速く走れるモードです！'
        );
      }
    } else {
      if (titleEl) {
        titleEl.textContent = riderT(
          '무료 체험 1판을 완주했어요! 계속 달려볼까요?',
          'Free trial race complete! Ready to keep racing?',
          '無料体験1レースを完走しました！続けて走りますか？'
        );
      }
      if (descEl) {
        descEl.textContent = riderT(
          '간편 로그인하면 방금 세운 기록을 순위표에 남기고 무제한 경주와 1~10위 도전을 이어갈 수 있어요!',
          'Sign in to save your record to the leaderboard and enjoy unlimited races & Top 10 challenges!',
          '簡単ログインすると今の記録をランキングに残し、無制限レースと1〜10位挑戦を続けられます！'
        );
      }
    }
    if (loginBtn) {
      loginBtn.textContent = riderT('간편 로그인하기', 'Quick Sign In', '簡単ログイン');
    }
    if (closeBtn) {
      closeBtn.textContent = riderT('닫기', 'Close', '閉じる');
    }
    trackRiderMetric('rider_guest_prompt', 5000);
    dom.guestModal.classList.remove('hidden');
    if (app && app.sound && typeof app.sound.playPop === 'function') {
      app.sound.ensureReady();
      app.sound.playPop();
    }
  }

  function trackRiderMetric(featureKey, cooldownMs) {
    if (!featureKey) return;
    try {
      if (window.Game && typeof window.Game.isAutomatedBotClient === 'function' && window.Game.isAutomatedBotClient()) return;
      if (window.Game && typeof window.Game.isOperatorAccount === 'function' && window.Game.isOperatorAccount()) return;
      const now = Date.now();
      const gap = typeof cooldownMs === 'number' ? cooldownMs : 4000;
      const prev = Number(riderMetricCooldowns.get(featureKey)) || 0;
      if (now - prev < gap) return;
      riderMetricCooldowns.set(featureKey, now);

      const curApp = app || window.oceanApp || null;
      const base = apiBaseUrl() || ((curApp && typeof curApp._getShellApiBase === 'function') ? curApp._getShellApiBase() : '');
      if (!base) return;

      let headers = null;
      if (curApp && typeof curApp._buildShellApiHeaders === 'function') {
        headers = curApp._buildShellApiHeaders(true);
      } else {
        headers = { 'Content-Type': 'application/json' };
        const anonId = (window.Game && typeof window.Game.getAnonymousId === 'function')
          ? window.Game.getAnonymousId()
          : (localStorage.getItem('mulseom_anon_id_v1') || '');
        if (anonId) headers['X-Anonymous-Id'] = anonId;
        const tok = getAuthToken();
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }

      fetch(base + '/api/metrics/feature', {
        method: 'POST',
        headers,
        body: JSON.stringify({ feature: featureKey }),
        keepalive: true
      }).catch(() => {});
    } catch (e) {}
  }

  function noteRiderOnlineActivity(flagKey, label) {
    try {
      const curApp = app || window.oceanApp || null;
      const online = curApp && curApp.online;
      if (online && typeof online._recordExplicitAct === 'function') {
        online._recordExplicitAct(flagKey, label);
        if (typeof online._flushForegroundStay === 'function') {
          online._flushForegroundStay(true, 'rider');
        }
      }
    } catch (e) {}
  }

  // 3D 씬 및 조명·재질 참조
  let riderScene = null;
  let riderCamera = null;
  let riderDomeMesh = null;
  let riderFarFloorMat = null;
  let riderAmbientLight = null;
  let riderHemiLight = null;
  let riderSunLight = null;
  let riderBounceLight = null;

  let sharedBubbleTex = null;
  let sharedGlassBubbleTex = null;
  let sharedAngelHaloTex = null;
  let sharedCausticsTex1 = null;
  let sharedCausticsTex2 = null;
  let sharedUnderDomeTex = null;
  let sharedRayTex = null;
  let sharedSlipstreamTex = null;

  let trackCurve = null;
  let trackLength = 1;
  let trackSamples = [];
  let boundaryBuckets = [];
  let minimapNormMeta = null;
  let minimapStaticCanvas = null; // 정적 화이트 코스 1회 베이킹 캔버스

  let finishArchPos = null;
  let finishArchTan = null;
  let finishStageParticles = null;
  let finishStageParticleMeta = null;
  let lastFinishedSummary = null;
  let ambientBubbles = null;
  let naturalSmallBubbles = null;
  let naturalSmallMeta = null;
  let naturalMedBubbles = null;
  let naturalMedMeta = null;
  let caveBioPlankton = null;
  let reefSchoolInstanced = null;
  let reefSchoolMeta = null;
  let reefSchoolDummy = null;
  let canopySkySchoolInstanced = null;
  let canopySkySchoolGroups = null;
  let canopySkySchoolFishMeta = null;
  let canopySkySchoolDummy = null;
  let sharedSleekMinnowGeo = null;
  let riderGpuFloraFogNearUniform = { value: 58.0 };
  let riderGpuFloraFogFarUniform = { value: 198.0 };
  let riderPrewarmedOnce = false;
  let wildMarinePendingIdx = 0;
  let wildMarineBuildRaf = 0;
  let sunkenShipPlaced = false;
  let oceanFloorGridY = null;
  let oceanFloorGridDist = null;
  let oceanFloorGridCave = null;
  let oceanFloorGridU = null;
  let riderDomeUniforms = null;
  let biomeThemes = null;
  let oasisSchoolAnchors = [];
  let riderCoralSectorEntries = [];
  let riderKelpEntries = [];
  let riderSwayEntries = [];
  let wildMarineGroup = null;
  let wildMarineActors = [];
  let angelRingsGroup = null;
  let angelRings = [];
  let angelRingTimeUniform = { value: 0 };
  let sharedAngelTorusGeo = null;
  let sharedAngelHaloGeo = null;
  let floorCausticMat1 = null;
  let floorCausticMat2 = null;

  // 색상 보간 객체
  let colDayBg = null;
  let colCaveBg = null;
  let colCurBg = null;
  let colDayFloor = null;
  let colCaveFloor = null;
  let colDayDome = null;
  let colCaveDome = null;
  let colDayHemiSky = null;
  let colCaveHemiSky = null;
  let colDayHemiGnd = null;
  let colCaveHemiGnd = null;
  let colDaySun = null;
  let colCaveSun = null;

  // 플레이어 탑승체 & 수중 유체 이펙트 (고정 크기 오브젝트 풀 — 실시간 재질 생성·파괴 제로)
  const MAX_RIDER_BUBBLE_POOL = 96;
  const MAX_SHOCKWAVE_RING_POOL = 8;
  let mountRig = null;
  let swimBankPivot = null;
  let fishMeshRoot = null;
  let riderDiver = null;
  let lastMountBuildSig = '';
  let hydroSlipstreamGroup = null;
  let shockwaveRings = [];
  let bubbleSprites = [];
  let riderBubblePoolGroup = null;
  let riderBubblePool = [];
  let riderBubblePoolCursor = 0;
  let riderShockwavePoolGroup = null;
  let riderShockwavePool = [];
  let riderShockwavePoolCursor = 0;
  let sunkenShipTimerId = null;
  let burstVecUp = null;
  let burstVecRight = null;
  let burstVecRealUp = null;
  let sharedRingGeo = null;

  let race = null;

  const inputState = {
    keys: Object.create(null),
    joyActive: false,
    joyPointerId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyX: 0,
    joyY: 0
  };

  // 오디오 및 배경음악
  const RIDER_BGM_ASSETS = {
    lobby: 'assets/rider_lobby_bgm.m4a?v=700',
    race: 'assets/rider_race_bgm.m4a?v=700'
  };
  const RIDER_BGM_GAINS = {
    lobby: 0.34,
    race: 0.40,
    paused: 0.11,
    finish_cine: 0.16,
    result: 0.28
  };
  const riderAudio = {
    ctx: null,
    rushSource: null,
    rushFilter: null,
    rushLowpass: null,
    rushGain: null,
    active: false,
    bgmRaw: { lobby: null, race: null },
    bgmFetchPromises: { lobby: null, race: null },
    bgmBuffers: { lobby: null, race: null },
    bgmDecodePromises: { lobby: null, race: null },
    bgmDecodedCtx: null,
    bgmActiveKind: null,
    bgmDesiredKind: null,
    bgmSource: null,
    bgmGain: null,
    bgmSourceCtx: null,
    bgmPlayEpoch: 0,
    bgmFadeOutTimer: null,
    bgmLifecycleBound: false,
    bgmLastSyncSig: '',
    recBusGain: null,
    recBusCtx: null
  };

  const riderCapture = {
    mode: 'photo', // 'photo' | 'video'
    recording: false,
    recMode: 'direct', // 'direct' | 'composite'
    recorder: null,
    chunks: [],
    mimeType: 'video/mp4',
    startMs: 0,
    timerInterval: null,
    stopGuardTimer: null,
    stopFinalized: false,
    _discardOnStop: false,
    compCanvas: null,
    compCtx: null,
    overlayCanvas: null,
    overlayCtx: null,
    overlayKey: '',
    overlayTex: null,
    overlayMat: null,
    overlayGeo: null,
    overlayScene: null,
    overlayCam: null,
    stream: null,
    videoTrack: null,
    manualFrames: false,
    nextFrameMs: 0,
    audioDest: null,
    recBusTap: null
  };

  let dom = null;
  let prevSpaceBeforeOpen = 'public';
  let riderAppliedDpr = 0;
  let riderAppliedW = 0;
  let riderAppliedH = 0;
  let riderIsMobileCached = false;
  let _tmpToFinishVec = null;
  let _tmpDesiredCamPos = null;
  let _tmpLobbyFallbackAnchor = null;
  let _tmpRendererSizeVec2 = null;
  const _nearestSampleRes = { idx: 0, sample: null };

  // ---------------------------------------------------------------------------
  // 유틸리티 & 물리 파라미터
  // ---------------------------------------------------------------------------
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapAngleSigned(rad) {
    const n = Number(rad);
    if (!Number.isFinite(n)) return 0;
    const twoPi = Math.PI * 2;
    let r = ((n + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
    if (r <= -Math.PI && n > 0) r = Math.PI;
    return r;
  }

  function formatTimeMs(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
    const totalSec = Math.floor(safe / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const cs = Math.floor((safe % 1000) / 10);
    const pad2 = n => (n < 10 ? '0' + n : String(n));
    return min > 0
      ? `${pad2(min)}:${pad2(sec)}.${pad2(cs)}`
      : `${pad2(sec)}.${pad2(cs)}초`;
  }

  function formatStopwatch(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
    const min = Math.floor(safe / 60000);
    const sec = Math.floor((safe % 60000) / 1000);
    const cs = Math.floor((safe % 1000) / 10);
    const pad2 = n => (n < 10 ? '0' + n : String(n));
    return `${pad2(min)}:${pad2(sec)}.${pad2(cs)}`;
  }

  // 시속(km/h) 환산: 순항 약 98, 질주 약 145
  function speedToKmh(mps) {
    return Math.max(0, Math.round((Number(mps) || 0) * 3.6));
  }

  // 4구간 해식 동굴 명암 전환 계수 (u = 0.65 ~ 0.84 구간)
  function computeCaveDarknessFactor(u) {
    if (u <= 0.62 || u >= 0.86) return 0;
    const enter = smoothstep(0.62, 0.68, u);
    const exit = 1.0 - smoothstep(0.79, 0.855, u);
    return clamp(enter * exit, 0, 1);
  }

  function apiBaseUrl() {
    const cfg = (window.Game && window.Game.ENV_CONFIG) || {};
    return String(cfg.authApiBase || '').replace(/\/+$/, '');
  }

  function getAuthToken() {
    const auth = window.Game && window.Game.CloudAuth;
    return (auth && typeof auth.token === 'string') ? auth.token : '';
  }

  function isMemberLoggedIn() {
    if (app && typeof app.isLoggedInAccount === 'function') {
      return Boolean(app.isLoggedInAccount());
    }
    const auth = window.Game && window.Game.CloudAuth;
    return Boolean(auth && typeof auth.isLoggedIn === 'function' && auth.isLoggedIn());
  }

  function getMyAdultFishes() {
    if (!app) return [];
    const active = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    const adults = active.filter(f => f && f.stage === 'adult');
    if (adults.length > 0) return adults;
    const released = Array.isArray(app.releasedCustomFishes) ? app.releasedCustomFishes : [];
    return released.filter(f => f && f.stage === 'adult').slice(0, 5);
  }

  function getFishStatsNormalized(fish) {
    if (app && typeof app._normalizeCustomFishRiderStats === 'function' && fish) {
      return app._normalizeCustomFishRiderStats(fish.riderStats, fish.species);
    }
    const src = (fish && fish.riderStats) || {};
    return {
      propulsion: clamp(Math.floor(Number(src.propulsion) || 4), 1, MAX_STAT_LEVEL),
      agility: clamp(Math.floor(Number(src.agility) || 4), 1, MAX_STAT_LEVEL),
      flexibility: clamp(Math.floor(Number(src.flexibility) || 4), 1, MAX_STAT_LEVEL),
      stamina: clamp(Math.floor(Number(src.stamina) || 3), 1, MAX_STAT_LEVEL)
    };
  }

  function computePhysicsParams(fish, mode) {
    const isTuned = mode === 'tuned';
    const st = isTuned
      ? getFishStatsNormalized(fish)
      : {
          propulsion: STANDARD_STAT_LEVEL,
          agility: STANDARD_STAT_LEVEL,
          flexibility: STANDARD_STAT_LEVEL,
          stamina: STANDARD_STAT_LEVEL
        };

    // 초반 성장(2~15단계)부터 고단계(50단계)까지 단계 상승 체감이 뚜렷하게 살아나는 반응형 성장 곡선
    const curveRatio = lv => Math.pow(clamp((lv - 1) / (MAX_STAT_LEVEL - 1), 0, 1), 0.62);
    const pR = curveRatio(st.propulsion);
    const aR = curveRatio(st.agility);
    const fR = curveRatio(st.flexibility);
    const sR = curveRatio(st.stamina);

    let maxSpeed = 29.2 + pR * 13.8;             // 순항 시속: 약 105 -> 최고 155+
    let boostSpeed = 44.0 + pR * 18.5;           // 질주 시속: 약 158 -> 최고 225+
    let accelRate = 11.2 + aR * 23.8;            // 초반·감속 후 가속 응답성 대폭 차별화
    let ringSurgeMul = 1.17 + aR * 0.19;         // 공기 물고리 통과 순간 증폭 배율 (+17% ~ +36%)
    let ringSurgeDuration = 1.04 + aR * 0.66;    // 공기 물고리 가속 유지 시간 (1.04초 ~ 1.70초)
    let startBoostDurPerfect = 1.32 + aR * 0.78; // 완벽 출발 가속 지속 시간 (1.32초 ~ 2.10초)
    let startBoostDurGood = 0.82 + aR * 0.48;    // 쾌속 출발 가속 지속 시간 (0.82초 ~ 1.30초)
    let startPerfectExtraWindow = aR * 0.05;     // 순발력이 높을수록 완벽 출발 판정 여유 증가
    let wallRecoverSec = 1.10 - aR * 0.74;       // 산호 경계 스침 회복 시간 (1.10초 -> 0.36초)
    let wallDropRelief = aR * 0.44;              // 경계 스침 감속 완화율 (최대 44% 경감)
    let yawTurnRate = 1.42 + fR * 1.06;          // 좌우 선회 각속도
    let verticalSwimSpeed = 9.0 + fR * 6.8;      // 상하 잠영·부상 반응 속도
    let waterGrip = 3.2 + fR * 7.6;              // 코너 수류 밀착력 (낮으면 외곽 밀림, 높으면 칼날 선회)
    let turnDragFactor = 0.235 - fR * 0.220;     // 급커브 감속률 (23.5% 감속 -> 1.5% 무감속 선회!)
    let carveChargePerSec = 0.8 + fR * 7.6;      // 급커브 유연 선회 시 초당 추가 충전 보너스
    let chargePerSec = 10.2 + sR * 10.6;         // 평시 물살 충전 속도 (약 9.5초 -> 4.5초 완충)
    let boostDuration = 2.05 + sR * 2.45;        // 수중 질주 지속 시간 (2.05초 -> 4.50초, 2.2배!)
    let ringGaugeGain = 16 + sR * 14;            // 공기 물고리 통과당 게이지 충전량 (+16% ~ +30%)

    // 기본전 전용 표준 속도 조정 (순항 시속 111 · 질주 시속 166 · 지속 2.6초로 차분하게 낮춰 성능전 육성 체감과 명확히 구분)
    if (!isTuned) {
      maxSpeed = 30.85;
      boostSpeed = 46.15;
      boostDuration = 2.56;
    }

    // 성능전 전용 어종 고유 주행 개성 (갓 성체가 된 초기 단계에서도 어종별 손맛이 즉시 구분되도록 설계)
    if (isTuned && fish) {
      const sp = fish.species || 'shark';
      if (sp === 'shark') {
        maxSpeed += 1.45;
        boostSpeed += 1.95;
      } else if (sp === 'manta') {
        turnDragFactor *= 0.66;
        carveChargePerSec += 2.8;
        waterGrip += 1.25;
      } else if (sp === 'seal') {
        accelRate += 4.2;
        ringSurgeMul += 0.06;
        ringSurgeDuration += 0.18;
        startBoostDurPerfect += 0.28;
        startBoostDurGood += 0.18;
      } else if (sp === 'puffer') {
        yawTurnRate += 0.22;
        wallRecoverSec *= 0.70;
        wallDropRelief = Math.min(0.62, wallDropRelief + 0.16);
        ringGaugeGain += 3;
      } else if (sp === 'turtle') {
        boostDuration += 0.42;
        chargePerSec += 1.85;
        ringGaugeGain += 2;
      }
    }

    return {
      levels: st,
      maxSpeed,
      boostSpeed,
      accelRate,
      ringSurgeMul,
      ringSurgeDuration,
      startBoostDurPerfect,
      startBoostDurGood,
      startPerfectExtraWindow,
      wallRecoverSec,
      wallDropRelief,
      yawTurnRate,
      verticalSwimSpeed,
      waterGrip,
      turnDragFactor: Math.max(0.01, turnDragFactor),
      carveChargePerSec,
      chargePerSec,
      boostDuration,
      ringGaugeGain
    };
  }

  // ---------------------------------------------------------------------------
  // 수중 물살 소리 및 배경음악 시스템
  // ---------------------------------------------------------------------------
  function getAudioCtx() {
    if (app && app.sound) {
      if (typeof app.sound.ensureReady === 'function') {
        try { app.sound.ensureReady(); } catch (e) {}
      }
      if (app.sound.ctx) return app.sound.ctx;
    }
    if (!riderAudio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try { riderAudio.ctx = new AC(); } catch (e) {}
      }
    }
    if (riderAudio.ctx && riderAudio.ctx.state === 'suspended') {
      try { riderAudio.ctx.resume(); } catch (e) {}
    }
    return riderAudio.ctx;
  }

  function isSoundMuted() {
    return Boolean(app && app.sound && (app.sound.enabled === false || app.sound.userMuted));
  }

  // 주행 중 결승선 골인 등으로 bgmGain이 교체되어도 녹화 오디오가 끊기지 않도록 유지하는 영구 녹음 전용 믹스 버스
  function ensureRiderRecBusGain(ctx) {
    const c = ctx || getAudioCtx();
    if (!c || c.state === 'closed') return null;
    if (!riderAudio.recBusGain || riderAudio.recBusCtx !== c) {
      try {
        const bus = c.createGain();
        bus.gain.value = 1.0;
        riderAudio.recBusGain = bus;
        riderAudio.recBusCtx = c;
      } catch (e) {
        return null;
      }
    }
    return riderAudio.recBusGain;
  }

  function startRushAudioLoop() {
    if (isSoundMuted()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    stopRushAudioLoop();
    try {
      if (!riderAudio.sharedRushNoiseBuf || riderAudio.sharedRushNoiseCtx !== ctx) {
        const bufLen = ctx.sampleRate * 2;
        const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + white * 0.0990460;
          b1 = 0.96300 * b1 + white * 0.2965164;
          b2 = 0.57000 * b2 + white * 1.0526913;
          data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.15;
        }
        riderAudio.sharedRushNoiseBuf = noiseBuf;
        riderAudio.sharedRushNoiseCtx = ctx;
      }
      const src = ctx.createBufferSource();
      src.buffer = riderAudio.sharedRushNoiseBuf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 280;
      bp.Q.value = 1.05;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;

      const gain = ctx.createGain();
      gain.gain.value = 0.001;

      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      const recBus = ensureRiderRecBusGain(ctx);
      if (recBus) {
        try { gain.connect(recBus); } catch (e) {}
      }
      src.start();

      riderAudio.rushSource = src;
      riderAudio.rushFilter = bp;
      riderAudio.rushLowpass = lp;
      riderAudio.rushGain = gain;
      riderAudio.active = true;
    } catch (e) {}
  }

  function updateRushAudioLoop(speedRatio, isBoosting, isCarving) {
    if (!riderAudio.active || !riderAudio.rushGain) return;
    const ctx = getAudioCtx();
    if (!ctx || isSoundMuted() || phase === 'paused') {
      riderAudio.rushGain.gain.value = 0;
      return;
    }
    const now = ctx.currentTime;
    const sr = clamp(speedRatio, 0, 1.6);
    const targetFreq = 210 + sr * 420 + (isBoosting ? 290 : 0) + (isCarving ? 90 : 0);
    const targetLp = isBoosting ? 1650 : 720 + sr * 260;
    const targetGain = 0.022 + sr * 0.068 + (isBoosting ? 0.055 : 0);

    riderAudio.rushFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
    riderAudio.rushLowpass.frequency.setTargetAtTime(targetLp, now, 0.05);
    riderAudio.rushGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  function stopRushAudioLoop() {
    if (riderAudio.rushSource) {
      try { riderAudio.rushSource.stop(); } catch (e) {}
      try { riderAudio.rushSource.disconnect(); } catch (e) {}
    }
    if (riderAudio.rushGain) {
      try { riderAudio.rushGain.disconnect(); } catch (e) {}
    }
    riderAudio.rushSource = null;
    riderAudio.rushFilter = null;
    riderAudio.rushLowpass = null;
    riderAudio.rushGain = null;
    riderAudio.active = false;
  }

  function _clearRiderBgmFadeTimer() {
    if (riderAudio.bgmFadeOutTimer) {
      clearTimeout(riderAudio.bgmFadeOutTimer);
      riderAudio.bgmFadeOutTimer = null;
    }
  }

  function _stopRiderBgmImmediate() {
    _clearRiderBgmFadeTimer();
    if (riderAudio.bgmSource) {
      try { riderAudio.bgmSource.stop(0); } catch (e) {}
      try { riderAudio.bgmSource.disconnect(); } catch (e) {}
    }
    if (riderAudio.bgmGain) {
      try { riderAudio.bgmGain.disconnect(); } catch (e) {}
    }
    riderAudio.bgmSource = null;
    riderAudio.bgmGain = null;
    riderAudio.bgmSourceCtx = null;
    riderAudio.bgmActiveKind = null;
  }

  function _fetchRiderBgmRaw(kind) {
    if (riderAudio.bgmRaw[kind]) return Promise.resolve(riderAudio.bgmRaw[kind]);
    if (riderAudio.bgmFetchPromises[kind]) return riderAudio.bgmFetchPromises[kind];
    const url = RIDER_BGM_ASSETS[kind];
    if (!url || typeof fetch !== 'function') return Promise.resolve(null);
    const p = fetch(url, { cache: 'force-cache' })
      .then(res => (res && res.ok ? res.arrayBuffer() : null))
      .then(ab => {
        if (ab && ab.byteLength > 0) {
          riderAudio.bgmRaw[kind] = ab;
          return ab;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        riderAudio.bgmFetchPromises[kind] = null;
      });
    riderAudio.bgmFetchPromises[kind] = p;
    return p;
  }

  function _ensureRiderBgmBuffer(kind, ctx) {
    if (!ctx || !kind) return Promise.resolve(null);
    if (riderAudio.bgmDecodedCtx !== ctx) {
      riderAudio.bgmDecodedCtx = ctx;
      ['lobby', 'race'].forEach(k => {
        riderAudio.bgmBuffers[k] = null;
        riderAudio.bgmDecodePromises[k] = null;
      });
    }
    if (riderAudio.bgmBuffers[kind]) return Promise.resolve(riderAudio.bgmBuffers[kind]);
    if (riderAudio.bgmDecodePromises[kind]) return riderAudio.bgmDecodePromises[kind];

    const p = _fetchRiderBgmRaw(kind)
      .then(raw => {
        if (!raw || !ctx || ctx.state === 'closed') return null;
        return ctx.decodeAudioData(raw.slice(0));
      })
      .then(buf => {
        if (buf && riderAudio.bgmDecodedCtx === ctx) {
          riderAudio.bgmBuffers[kind] = buf;
          return buf;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        riderAudio.bgmDecodePromises[kind] = null;
      });
    riderAudio.bgmDecodePromises[kind] = p;
    return p;
  }

  function preloadRiderBgmAssets() {
    const ctx = getAudioCtx();
    ['lobby', 'race'].forEach(k => {
      _fetchRiderBgmRaw(k);
      if (ctx && ctx.state === 'running') {
        _ensureRiderBgmBuffer(k, ctx);
      }
    });
  }

  function _setRiderBgmLevel(targetVol, rampSec = 0.22) {
    if (!riderAudio.bgmGain || !riderAudio.bgmSourceCtx || riderAudio.bgmSourceCtx.state === 'closed') return;
    const ctx = riderAudio.bgmSourceCtx;
    const now = ctx.currentTime;
    const g = riderAudio.bgmGain.gain;
    const safeVol = Math.max(0.0, targetVol);
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0, g.value), now);
      g.linearRampToValueAtTime(safeVol, now + Math.max(0.02, rampSec));
    } catch (e) {
      g.value = safeVol;
    }
  }

  function _fadeOutRiderBgm(fadeSec = 0.35) {
    riderAudio.bgmDesiredKind = null;
    riderAudio.bgmPlayEpoch += 1;
    _clearRiderBgmFadeTimer();
    if (!riderAudio.bgmSource || !riderAudio.bgmGain || !riderAudio.bgmSourceCtx) {
      _stopRiderBgmImmediate();
      return;
    }
    const oldSrc = riderAudio.bgmSource;
    const oldGain = riderAudio.bgmGain;
    const oldCtx = riderAudio.bgmSourceCtx;
    riderAudio.bgmSource = null;
    riderAudio.bgmGain = null;
    riderAudio.bgmSourceCtx = null;
    riderAudio.bgmActiveKind = null;

    if (oldCtx.state === 'closed') {
      try { oldSrc.stop(0); } catch (e) {}
      try { oldSrc.disconnect(); } catch (e) {}
      try { oldGain.disconnect(); } catch (e) {}
      return;
    }
    const now = oldCtx.currentTime;
    try {
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value || 0.0001), now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.04, fadeSec));
    } catch (e) {}
    riderAudio.bgmFadeOutTimer = setTimeout(() => {
      riderAudio.bgmFadeOutTimer = null;
      try { oldSrc.stop(0); } catch (e) {}
      try { oldSrc.disconnect(); } catch (e) {}
      try { oldGain.disconnect(); } catch (e) {}
    }, Math.round(fadeSec * 1000) + 60);
  }

  function _playRiderBgm(kind, targetVol, fadeSec = 0.35) {
    const isHidden = typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
    if (!isOpen || isSoundMuted() || isHidden) {
      riderAudio.bgmDesiredKind = kind;
      if (riderAudio.bgmGain) _setRiderBgmLevel(0.0, 0.08);
      return;
    }
    const ctx = getAudioCtx();
    if (!ctx || ctx.state !== 'running') {
      riderAudio.bgmDesiredKind = kind;
      return;
    }

    if (
      riderAudio.bgmSource &&
      riderAudio.bgmActiveKind === kind &&
      riderAudio.bgmSourceCtx === ctx
    ) {
      riderAudio.bgmDesiredKind = kind;
      _setRiderBgmLevel(targetVol, Math.min(0.28, fadeSec));
      return;
    }

    riderAudio.bgmDesiredKind = kind;
    const myEpoch = ++riderAudio.bgmPlayEpoch;

    _ensureRiderBgmBuffer(kind, ctx).then(buf => {
      if (!buf || riderAudio.bgmPlayEpoch !== myEpoch || riderAudio.bgmDesiredKind !== kind) return;
      const curHidden = typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
      if (!isOpen || isSoundMuted() || curHidden) return;
      const curCtx = getAudioCtx();
      if (!curCtx || curCtx !== ctx || curCtx.state !== 'running') return;

      if (riderAudio.bgmSource && riderAudio.bgmGain && riderAudio.bgmSourceCtx === curCtx) {
        const prevSrc = riderAudio.bgmSource;
        const prevGain = riderAudio.bgmGain;
        const tPrev = curCtx.currentTime;
        try {
          prevGain.gain.cancelScheduledValues(tPrev);
          prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value || 0.0001), tPrev);
          prevGain.gain.linearRampToValueAtTime(0.0001, tPrev + 0.24);
        } catch (e) {}
        setTimeout(() => {
          try { prevSrc.stop(0); } catch (e) {}
          try { prevSrc.disconnect(); } catch (e) {}
          try { prevGain.disconnect(); } catch (e) {}
        }, 280);
      } else {
        _stopRiderBgmImmediate();
      }

      try {
        const src = curCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = curCtx.createGain();
        const now = curCtx.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(Math.max(0.0001, targetVol), now + Math.max(0.04, fadeSec));
        src.connect(g);
        g.connect(curCtx.destination);
        const recBus = ensureRiderRecBusGain(curCtx);
        if (recBus) {
          try { g.connect(recBus); } catch (e) {}
        }
        src.start(now);

        riderAudio.bgmSource = src;
        riderAudio.bgmGain = g;
        riderAudio.bgmSourceCtx = curCtx;
        riderAudio.bgmActiveKind = kind;
      } catch (e) {}
    });
  }

  function _ensureRiderBgmLifecycle() {
    if (riderAudio.bgmLifecycleBound || typeof document === 'undefined') return;
    riderAudio.bgmLifecycleBound = true;
    const onRestore = () => {
      if (!isOpen) return;
      if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
        if (riderAudio.bgmGain) _setRiderBgmLevel(0.0, 0.05);
        return;
      }
      const ctx = getAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        try {
          ctx.resume().then(() => { if (isOpen) syncRiderBgmForState(); }).catch(() => {});
        } catch (e) {}
      }
      syncRiderBgmForState();
    };
    document.addEventListener('visibilitychange', onRestore);
    window.addEventListener('pointerdown', onRestore, { passive: true });
    window.addEventListener('keydown', onRestore, { passive: true });
  }

  function syncRiderBgmForState() {
    if (!isOpen || phase === 'closed') {
      _fadeOutRiderBgm(0.24);
      return;
    }
    const isHidden = typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
    if (isSoundMuted() || isHidden) {
      if (riderAudio.bgmGain) _setRiderBgmLevel(0.0, 0.08);
      return;
    }
    if (phase === 'lobby') {
      _playRiderBgm('lobby', RIDER_BGM_GAINS.lobby, 0.45);
    } else if (phase === 'countdown') {
      _fadeOutRiderBgm(0.65);
    } else if (phase === 'racing') {
      _playRiderBgm('race', RIDER_BGM_GAINS.race, 0.14);
    } else if (phase === 'paused') {
      if (riderAudio.bgmActiveKind === 'race') {
        _setRiderBgmLevel(RIDER_BGM_GAINS.paused, 0.18);
      } else {
        _playRiderBgm('race', RIDER_BGM_GAINS.paused, 0.18);
      }
    } else if (phase === 'finish_cine') {
      if (riderAudio.bgmActiveKind === 'race') {
        _setRiderBgmLevel(RIDER_BGM_GAINS.finish_cine, 0.24);
      }
    } else if (phase === 'result') {
      _playRiderBgm('lobby', RIDER_BGM_GAINS.result, 0.72);
    }
  }

  function checkRiderBgmRuntimeSync() {
    if (!isOpen) return;
    const ctx = (app && app.sound && app.sound.ctx) || riderAudio.ctx;
    const st = ctx ? ctx.state : 'none';
    const muted = isSoundMuted() ? 1 : 0;
    const hidden = (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) ? 1 : 0;
    const sig = `${phase}|${st}|${muted}|${hidden}`;
    if (sig !== riderAudio.bgmLastSyncSig) {
      riderAudio.bgmLastSyncSig = sig;
      syncRiderBgmForState();
    }
  }

  function playSynthTone(freqs, durSec, type = 'sine', vol = 0.13, slideTo = 0) {
    if (isSoundMuted()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const list = Array.isArray(freqs) ? freqs : [freqs];
      list.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        const startT = now + idx * 0.032;
        osc.frequency.setValueAtTime(f, startT);
        if (slideTo > 0) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, startT + durSec);
        }
        g.gain.setValueAtTime(0.0001, startT);
        g.gain.linearRampToValueAtTime(vol / Math.sqrt(list.length), startT + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, startT + durSec);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.onended = () => {
          try { osc.disconnect(); } catch (e) {}
          try { g.disconnect(); } catch (e) {}
        };
        osc.start(startT);
        osc.stop(startT + durSec + 0.02);
      });
    } catch (e) {}
  }

  function playWallBrushSound() {
    playSynthTone([190, 145], 0.20, 'sine', 0.11, 95);
  }

  function playHydroBoostSound() {
    playSynthTone([293.66, 440.0, 587.33, 880.0, 1174.66], 0.54, 'sine', 0.17, 1396.91);
  }

  // 엔젤링(공기 물고리) 통과 시 청량한 수중 기포 팝 + 연속 콤보에 따라 맑게 높아지는 물빛 하프 화음!
  function playAngelRingPassSound(combo = 1) {
    if (isSoundMuted()) return;
    const step = clamp((combo || 1) - 1, 0, 5);
    const scaleRoots = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const r = scaleRoots[step];
    // 1) 말랑한 공기방울 터지는 소리 (낮은 주파수 -> 높은 주파수 빠른 글라이드)
    playSynthTone([240 + step * 25], 0.11, 'sine', 0.12, 660 + step * 55);
    // 2) 영롱한 수중 크리스탈 벨 화음
    playSynthTone([r, r * 1.25, r * 1.5, r * 2.0], 0.38, 'sine', 0.14);
  }

  function playCountdownBeep(isGo) {
    if (isGo) playSynthTone([523.25, 659.25, 783.99, 1046.5], 0.44, 'triangle', 0.17);
    else playSynthTone([440], 0.18, 'sine', 0.12);
  }

  function playStartBoostSound(grade) {
    if (grade === 'perfect') {
      playSynthTone([392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51], 0.58, 'triangle', 0.20, 1567.98);
      playHydroBoostSound();
    } else {
      playSynthTone([329.63, 493.88, 659.25, 987.77], 0.44, 'sine', 0.17, 1174.66);
    }
  }

  function playStartEarlySound() {
    playSynthTone([235, 175], 0.16, 'sine', 0.11, 120);
  }

  function playFinishFanfare() {
    playSynthTone([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.75, 'triangle', 0.20);
  }

  // ---------------------------------------------------------------------------
  // 물섬 기본 스타일(얇은 Pretendard 글꼴 + 투명 다크 글래스) 전면 통일 CSS
  // ---------------------------------------------------------------------------
  function injectRiderStyles() {
    if (document.getElementById('ms-rider-styles')) return;
    const st = document.createElement('style');
    st.id = 'ms-rider-styles';
    st.textContent = `
      body.mulseom-rider-mode #top-bar,
      body.mulseom-rider-mode #second-bar,
      body.mulseom-rider-mode #sea-stroll-pill,
      body.mulseom-rider-mode #hud-treasure-stack,
      body.mulseom-rider-mode #ocean-lounge-bar,
      body.mulseom-rider-mode #hotspring-action-btn,
      body.mulseom-rider-mode #sparkler-pickup-btn,
      body.mulseom-rider-mode #campfire-roast-bar,
      body.mulseom-rider-mode #friend-req-alert-banner,
      body.mulseom-rider-mode #right-rail,
      body.mulseom-rider-mode #left-quick-rail,
      body.mulseom-rider-mode #action-pad,
      body.mulseom-rider-mode #bottom-dock,
      body.mulseom-rider-mode #social-dock,
      body.mulseom-rider-mode #chat-popover,
      body.mulseom-rider-mode #live-chat-box,
      body.mulseom-rider-mode #space-return-bar,
      body.mulseom-rider-mode #sanctuary-dock-bar,
      body.mulseom-rider-mode #sanctuary-deco-bar,
      body.mulseom-rider-mode #sand-play-bar,
      body.mulseom-rider-mode #water-stroke-bar,
      body.mulseom-rider-mode #creature-observe-panel,
      body.mulseom-rider-mode #my-fish-live-hud,
      body.mulseom-rider-mode #labels-container,
      body.mulseom-rider-mode #abyss-portal-pill,
      body.mulseom-rider-mode #sanctuary-cradle-floating-pill,
      body.mulseom-rider-mode #mulseom-statue-like-pill,
      body.mulseom-rider-mode #campfire-sound-pill,
      body.mulseom-rider-mode #campfire-sound-inline-ctrl,
      body.mulseom-rider-mode #spot-theme-inline-ctrl,
      body.mulseom-rider-mode #mulseom-env-badge,
      body.mulseom-rider-mode #wish-coop-pill,
      body.mulseom-rider-mode #wave-reply-alert-chip,
      body.mulseom-rider-mode #control-hint,
      body.mulseom-rider-mode #sanctuary-fish-bubbles-layer,
      body.mulseom-rider-mode .sanct-fish-wish-pill,
      body.mulseom-rider-mode .sanctuary-fish-status-pill,
      body.mulseom-rider-mode .custom-fish-bubble-wrap,
      body.mulseom-rider-mode .char-label {
        display: none !important;
      }

      /* 메인 해변 공용 사진·영상 미리보기 모달 및 녹화 배너가 라이더 화면 위에 선명히 표시되도록 보장 */
      body.mulseom-rider-mode #photo-modal {
        z-index: 1360 !important;
      }
      body.mulseom-rider-mode #video-rec-banner {
        z-index: 1320 !important;
      }
      body.mulseom-rider-mode #fish-toast,
      body.mulseom-rider-mode #toast {
        z-index: 5200 !important;
      }

      /* 라이더 대기실 내 캐릭터 옷장 & 내 물고기 꾸미기 서랍 열림 시 레이어 정렬 */
      body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-lobby,
      body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-leaderboard,
      body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-top-right,
      body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-live-banner {
        display: none !important;
      }
      body.mulseom-rider-mode.mulseom-rider-subdrawer-open #hud-treasure-stack {
        display: flex !important;
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
        z-index: 1240 !important;
      }
      body.mulseom-rider-mode #wardrobe-panel,
      body.mulseom-rider-mode #sanctuary-fish-custom-drawer {
        z-index: 1150 !important;
      }
      body.mulseom-rider-mode #wardrobe-unlock-modal,
      body.mulseom-rider-mode #invite-reward-modal,
      body.mulseom-rider-mode #account-modal {
        z-index: 1280 !important;
      }
      @media (max-width: 768px) {
        body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-showroom-drag {
          height: 44% !important;
        }
      }
      @media (min-width: 769px) {
        body.mulseom-rider-mode.mulseom-rider-subdrawer-open #ms-rider-showroom-drag {
          height: 100% !important;
          right: 410px !important;
        }
      }

      /* 라이더 물고기 꾸미기 전용 내 물고기(아기·청년·성체) 빠른 전환 칩 바 */
      #ms-rider-fish-slot-strip {
        display: flex;
        align-items: center;
        gap: 5px;
        overflow-x: auto;
        padding: 2px 0 4px;
        scrollbar-width: none;
      }
      #ms-rider-fish-slot-strip::-webkit-scrollbar { display: none; }
      #ms-rider-fish-slot-strip.hidden { display: none !important; }
      .ms-rider-fish-slot-pill {
        flex: 0 0 auto;
        height: 28px;
        padding: 0 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.20);
        background: rgba(255, 255, 255, 0.08);
        color: rgba(255, 255, 255, 0.82);
        font-size: 11.5px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      .ms-rider-fish-slot-pill small {
        font-size: 9.8px;
        font-weight: 500;
        opacity: 0.78;
      }
      .ms-rider-fish-slot-pill.active {
        background: rgba(94, 234, 212, 0.24);
        border-color: rgba(153, 246, 228, 0.72);
        color: #ffffff;
      }

      #ms-rider-root,
      #ms-rider-guest-modal {
        font-family: var(--font-sans, "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif);
        font-weight: 400;
        letter-spacing: -0.02em;
        -webkit-font-smoothing: antialiased;
      }

      /* 비회원 안내 모달 (물섬 표준 투명 다크 글래스) */
      #ms-rider-guest-modal {
        position: fixed;
        inset: 0;
        z-index: 1200;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(4, 10, 18, 0.44);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }
      #ms-rider-guest-modal.hidden { display: none !important; }
      .ms-rider-guest-card {
        width: min(340px, 90vw);
        padding: 24px 20px 18px;
        border-radius: 22px;
        background: rgba(12, 20, 32, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.20);
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(14px) saturate(120%);
        -webkit-backdrop-filter: blur(14px) saturate(120%);
        text-align: center;
        color: #ffffff;
      }
      .ms-rider-guest-badge {
        display: inline-block;
        padding: 3px 11px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: rgba(255, 255, 255, 0.90);
        font-size: 11px;
        font-weight: 500;
        margin-bottom: 10px;
      }
      .ms-rider-guest-title {
        font-size: 17px;
        font-weight: 600;
        line-height: 1.45;
        margin: 0 0 8px;
        color: #ffffff;
        word-break: keep-all;
      }
      .ms-rider-guest-desc {
        font-size: 13px;
        font-weight: 400;
        line-height: 1.52;
        color: rgba(255, 255, 255, 0.76);
        margin: 0 0 18px;
        word-break: keep-all;
      }
      .ms-rider-guest-actions { display: flex; flex-direction: column; gap: 7px; }

      /* 성체 물고기 미보유 시 경기장·순위표가 비쳐 보이는 맞춤 성장 유도 안내창 */
      #ms-rider-no-adult-modal {
        position: fixed;
        inset: 0;
        z-index: 65;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(4, 14, 28, 0.22);
      }
      #ms-rider-no-adult-modal.hidden { display: none !important; }
      .ms-rider-no-adult-card {
        width: min(334px, 88vw);
        padding: 22px 20px 18px;
        border-radius: 22px;
        background: rgba(10, 24, 42, 0.82);
        border: 1px solid rgba(125, 211, 252, 0.30);
        box-shadow: 0 20px 46px rgba(2, 10, 24, 0.48);
        backdrop-filter: blur(16px) saturate(125%);
        -webkit-backdrop-filter: blur(16px) saturate(125%);
        text-align: center;
        color: #f8fafc;
      }
      .ms-rider-no-adult-badge {
        display: inline-block;
        padding: 3px 11px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.16);
        border: 1px solid rgba(125, 211, 252, 0.34);
        color: #bae6fd;
        font-size: 11px;
        font-weight: 700;
      }
      .ms-rider-no-adult-title {
        font-size: 17px;
        font-weight: 700;
        line-height: 1.42;
        margin: 10px 0 8px;
        word-break: keep-all;
        color: #ffffff;
      }
      .ms-rider-no-adult-desc {
        font-size: 13px;
        line-height: 1.54;
        color: rgba(226, 232, 240, 0.88);
        margin: 0 0 18px;
        word-break: keep-all;
      }
      .ms-rider-no-adult-actions {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #ms-rider-go-grow-btn {
        background: linear-gradient(135deg, rgba(56, 189, 248, 0.36), rgba(45, 212, 191, 0.32));
        border: 1px solid rgba(125, 211, 252, 0.52);
        color: #ffffff;
        font-weight: 700;
        padding: 12px 16px;
        border-radius: 14px;
        font-size: 14px;
        cursor: pointer;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
        transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
      }
      #ms-rider-go-grow-btn:hover,
      #ms-rider-go-grow-btn:active {
        background: linear-gradient(135deg, rgba(56, 189, 248, 0.46), rgba(45, 212, 191, 0.42));
        border-color: rgba(165, 243, 252, 0.72);
      }
      #ms-rider-look-around-btn {
        padding: 10.5px 16px;
        border-radius: 14px;
        font-size: 13px;
        color: rgba(226, 232, 240, 0.86);
        cursor: pointer;
      }

      /* 공용 투명 글래스 버튼 */
      .ms-rider-primary-btn {
        padding: 11px 16px;
        border-radius: 13px;
        border: 1px solid rgba(153, 246, 228, 0.52);
        background: rgba(45, 212, 191, 0.30);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #ffffff;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.32);
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .ms-rider-primary-btn:active {
        transform: scale(0.98);
        background: rgba(45, 212, 191, 0.42);
      }
      .ms-rider-secondary-btn {
        padding: 10px 14px;
        border-radius: 13px;
        border: 1px solid rgba(255, 255, 255, 0.20);
        background: rgba(255, 255, 255, 0.10);
        color: rgba(255, 255, 255, 0.92);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .ms-rider-secondary-btn:active {
        background: rgba(255, 255, 255, 0.18);
      }

      /* 메인 루트 */
      #ms-rider-root {
        position: fixed;
        inset: 0;
        z-index: 900;
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
      }
      #ms-rider-root.hidden { display: none !important; }

      /* 은은한 수중 가장자리 물결 흐름 비네팅 */
      #ms-rider-speedlines {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.22s ease;
        background:
          radial-gradient(circle at 50% 48%, transparent 62%, rgba(255, 255, 255, 0.10) 90%, rgba(94, 234, 212, 0.20) 100%);
      }
      #ms-rider-speedlines.is-boosting {
        opacity: 1 !important;
        background:
          radial-gradient(circle at 50% 48%, transparent 54%, rgba(165, 243, 252, 0.18) 86%, rgba(94, 234, 212, 0.32) 100%);
      }

      /* 대기실 & 결과창 상단 360도 드래그 회전 존 */
      #ms-rider-showroom-drag {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 62%;
        pointer-events: auto;
        touch-action: pan-y;
        cursor: grab;
      }
      #ms-rider-showroom-drag:active { cursor: grabbing; }
      #ms-rider-showroom-drag.hidden { display: none !important; }

      /* 왼쪽 상단 접이식 실시간 순위표 (물섬 투명 다크 글래스) */
      #ms-rider-leaderboard {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)));
        left: calc(max(12px, env(safe-area-inset-left, 0px)));
        width: min(230px, calc(100vw - 118px));
        padding: 8px 10px;
        border-radius: 16px;
        background: rgba(10, 18, 28, 0.26);
        border: 1px solid rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
        color: #ffffff;
        pointer-events: auto;
        z-index: 935;
        transition: width 0.18s ease, padding 0.18s ease, background 0.18s ease;
      }
      #ms-rider-leaderboard.is-compact {
        width: auto;
        max-width: 156px;
        height: 36px;
        padding: 0 12px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
      }
      #ms-rider-leaderboard.is-compact .ms-lb-tabs,
      #ms-rider-leaderboard.is-compact .ms-lb-list,
      #ms-rider-leaderboard.is-compact .ms-lb-my-row {
        display: none !important;
      }
      #ms-rider-leaderboard.is-compact .ms-lb-head { margin-bottom: 0; }
      .ms-lb-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 5px;
      }
      .ms-lb-title {
        font-size: 12px;
        font-weight: 500;
        color: #ffffff;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.42);
        display: flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ms-lb-tabs {
        display: inline-flex;
        padding: 2px;
        border-radius: 999px;
        background: rgba(10, 18, 28, 0.28);
        border: 1px solid rgba(255, 255, 255, 0.16);
      }
      .ms-lb-tab {
        border: 0;
        background: transparent;
        color: rgba(255, 255, 255, 0.70);
        font-size: 10.5px;
        font-weight: 500;
        padding: 2px 7px;
        border-radius: 999px;
        cursor: pointer;
      }
      .ms-lb-tab.active {
        background: rgba(255, 255, 255, 0.24);
        color: #ffffff;
      }
      .ms-lb-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2.5px;
        max-height: 112px;
        overflow-y: auto;
      }
      @media (min-height: 820px) and (min-width: 768px) {
        .ms-lb-list { max-height: 200px; }
      }
      .ms-lb-row {
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr) auto;
        align-items: center;
        gap: 4px;
        padding: 3px 6px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.06);
        font-size: 11px;
      }
      .ms-lb-row.rank-1 {
        background: linear-gradient(90deg, rgba(250, 204, 21, 0.24), rgba(255, 255, 255, 0.10));
        border: 1px solid rgba(253, 224, 71, 0.55);
      }
      .ms-lb-row.rank-2 {
        background: rgba(186, 230, 253, 0.14);
        border: 1px solid rgba(186, 230, 253, 0.34);
      }
      .ms-lb-row.rank-3 {
        background: rgba(253, 186, 116, 0.14);
        border: 1px solid rgba(253, 186, 116, 0.34);
      }
      .ms-lb-row.is-me { border: 1px solid rgba(94, 234, 212, 0.62); background: rgba(45, 212, 191, 0.20); }
      .ms-lb-rank { font-weight: 700; text-align: center; color: #5eead4; font-variant-numeric: tabular-nums; }
      .ms-lb-row.rank-1 .ms-lb-rank {
        font-weight: 800;
        color: #fde047;
        text-shadow: 0 1px 6px rgba(250, 204, 21, 0.55);
      }
      .ms-lb-row.rank-2 .ms-lb-rank {
        font-weight: 800;
        color: #bae6fd;
        text-shadow: 0 1px 5px rgba(125, 211, 252, 0.45);
      }
      .ms-lb-row.rank-3 .ms-lb-rank {
        font-weight: 800;
        color: #fda4af;
        text-shadow: 0 1px 5px rgba(251, 113, 133, 0.40);
      }
      .ms-lb-compact-gold {
        font-weight: 800;
        color: #fde047;
        margin-right: 3px;
      }
      .ms-lb-who { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #ffffff; font-weight: 500; }
      .ms-lb-fish { color: rgba(255, 255, 255, 0.68); font-weight: 400; font-size: 10px; margin-left: 2px; }
      .ms-lb-time { font-variant-numeric: tabular-nums; font-weight: 500; color: #ffffff; font-size: 11px; }
      .ms-lb-empty { padding: 8px 4px; text-align: center; font-size: 11px; color: rgba(255, 255, 255, 0.74); line-height: 1.4; }
      .ms-lb-my-row {
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1px solid rgba(255, 255, 255, 0.16);
        font-size: 11px;
        color: rgba(255, 255, 255, 0.86);
        font-weight: 500;
        display: flex;
        justify-content: space-between;
      }

      /* 우측 상단 미니 컨트롤 (물섬 hud-glass-pill 규격 일치) */
      #ms-rider-top-right {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)));
        right: calc(max(12px, env(safe-area-inset-right, 0px)));
        display: flex;
        align-items: center;
        gap: 6px;
        pointer-events: auto;
        z-index: 935;
      }
      .ms-rider-pill-btn {
        height: 36px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(10, 18, 28, 0.22);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 500;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.42);
        cursor: pointer;
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
      }
      .ms-rider-icon-btn {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(10, 18, 28, 0.22);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
        padding: 0;
      }
      .ms-rider-icon-btn svg {
        width: 17px;
        height: 17px;
        stroke: #ffffff;
        fill: none;
        stroke-width: 1.85;
        stroke-linecap: round;
        stroke-linejoin: round;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.36));
      }
      .ms-rider-pill-btn.hidden,
      .ms-rider-icon-btn.hidden { display: none !important; }

      /* 우측 상단 사진·영상 촬영 버튼 및 꾹 눌러 전환하는 팝오버 (메인 해변 동일 방식) */
      #ms-rider-snap-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
      }
      #ms-rider-snap-btn {
        height: 36px;
        padding: 0 11px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.26);
        background: rgba(10, 18, 28, 0.26);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
        transition: background 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
      }
      #ms-rider-snap-btn:active { transform: scale(0.95); }
      #ms-rider-snap-btn svg {
        width: 16px;
        height: 16px;
        stroke: #ffffff;
        fill: none;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      #ms-rider-snap-btn svg.hidden { display: none !important; }
      #ms-rider-snap-btn.is-recording {
        background: rgba(225, 29, 72, 0.68);
        border-color: rgba(254, 205, 211, 0.85);
        box-shadow: 0 0 14px rgba(244, 63, 94, 0.55);
        animation: msSnapRecPulse 0.9s infinite alternate;
      }
      @keyframes msSnapRecPulse {
        from { transform: scale(1.0); }
        to { transform: scale(1.04); }
      }
      .ms-rider-snap-label {
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.42);
      }
      body.mulseom-rider-racing-compact #ms-rider-snap-btn {
        width: 36px;
        padding: 0;
        justify-content: center;
      }
      body.mulseom-rider-racing-compact .ms-rider-snap-label {
        display: none;
      }
      #ms-rider-capture-popover {
        position: absolute;
        top: calc(100% + 7px);
        right: 0;
        min-width: 122px;
        padding: 5px;
        border-radius: 14px;
        background: rgba(10, 18, 28, 0.84);
        border: 1px solid rgba(255, 255, 255, 0.24);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.36);
        backdrop-filter: blur(14px) saturate(130%);
        -webkit-backdrop-filter: blur(14px) saturate(130%);
        display: flex;
        flex-direction: column;
        gap: 3px;
        z-index: 980;
      }
      #ms-rider-capture-popover.hidden { display: none !important; }
      .ms-capture-choice-btn {
        width: 100%;
        padding: 8px 11px;
        border: 0;
        border-radius: 10px;
        background: transparent;
        color: rgba(255, 255, 255, 0.86);
        font-size: 12.5px;
        font-weight: 500;
        text-align: left;
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
      }
      .ms-capture-choice-btn:hover,
      .ms-capture-choice-btn.active {
        background: rgba(153, 246, 228, 0.20);
        color: #ffffff;
        font-weight: 600;
      }
      .ms-capture-choice-btn.active::after {
        content: '●';
        font-size: 8px;
        color: #99f6e4;
      }
      .ms-rider-flash {
        position: fixed;
        inset: 0;
        background: #ffffff;
        opacity: 0.78;
        pointer-events: none;
        z-index: 1390;
        animation: msFlashOut 0.26s ease-out forwards;
      }
      @keyframes msFlashOut {
        from { opacity: 0.78; }
        to { opacity: 0; }
      }

      /* 우측 상단: 검은 배경 박스 없이 바다 위에 깔끔하게 뜨는 [화이트 플로팅 지도] */
      #ms-rider-minimap-wrap {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)) + 44px);
        right: calc(max(10px, env(safe-area-inset-right, 0px)));
        width: 92px;
        height: 146px;
        pointer-events: none;
        z-index: 932;
      }
      #ms-rider-minimap-canvas {
        width: 92px;
        height: 146px;
        display: block;
      }

      /* 실시간 신기록 배너 */
      #ms-rider-live-banner {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)) + 46px);
        left: 50%;
        transform: translateX(-50%);
        padding: 5px 13px;
        border-radius: 999px;
        background: rgba(10, 18, 28, 0.56);
        border: 1px solid rgba(255, 255, 255, 0.28);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 500;
        white-space: nowrap;
        max-width: 88vw;
        overflow: hidden;
        text-overflow: ellipsis;
        z-index: 945;
      }
      #ms-rider-live-banner.hidden { display: none !important; }

      /* 일시정지 모달 (투명 다크 글래스) */
      #ms-rider-pause-modal {
        position: absolute;
        inset: 0;
        z-index: 960;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(4, 10, 18, 0.38);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        pointer-events: auto;
      }
      #ms-rider-pause-modal.hidden { display: none !important; }
      .ms-pause-card {
        width: min(296px, 86vw);
        padding: 20px 18px 16px;
        border-radius: 22px;
        background: rgba(12, 20, 32, 0.68);
        border: 1px solid rgba(255, 255, 255, 0.20);
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(14px) saturate(120%);
        -webkit-backdrop-filter: blur(14px) saturate(120%);
        text-align: center;
        color: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .ms-pause-title {
        font-size: 16px;
        font-weight: 600;
        margin: 0 0 6px;
        color: #ffffff;
      }

      /* 대기실 하단 컴팩트 투명 다크 글래스 시트 (세로 길이 대폭 축소!) */
      #ms-rider-lobby {
        position: absolute;
        left: 50%;
        bottom: calc(max(10px, env(safe-area-inset-bottom, 0px)));
        transform: translateX(-50%);
        width: min(460px, calc(100vw - 20px));
        padding: 12px 14px;
        border-radius: 22px;
        background: rgba(12, 20, 32, 0.56);
        border: 1px solid rgba(255, 255, 255, 0.20);
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(14px) saturate(125%);
        -webkit-backdrop-filter: blur(14px) saturate(125%);
        color: #ffffff;
        pointer-events: auto;
        z-index: 925;
      }
      #ms-rider-lobby.hidden { display: none !important; }
      .ms-lobby-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
      }
      .ms-lobby-brand-wrap {
        display: flex;
        align-items: baseline;
        gap: 6px;
        min-width: 0;
      }
      .ms-lobby-brand {
        font-size: 15.5px;
        font-weight: 600;
        color: #ffffff;
        white-space: nowrap;
      }
      .ms-lobby-fish-hint {
        font-size: 11px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.68);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ms-mode-seg {
        display: inline-flex;
        padding: 2.5px;
        border-radius: 999px;
        background: rgba(10, 18, 28, 0.34);
        border: 1px solid rgba(255, 255, 255, 0.16);
        flex-shrink: 0;
      }
      .ms-mode-seg-btn {
        padding: 4px 11px;
        border-radius: 999px;
        border: 0;
        background: transparent;
        color: rgba(255, 255, 255, 0.70);
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .ms-mode-seg-btn.active {
        background: rgba(255, 255, 255, 0.24);
        color: #ffffff;
      }

      .ms-fish-picker {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 2px;
        margin-bottom: 8px;
      }
      .ms-fish-card {
        min-width: 68px;
        flex: 0 0 auto;
        padding: 5px 6px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.06);
        color: rgba(255, 255, 255, 0.86);
        text-align: center;
        cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .ms-fish-card.active {
        border-color: rgba(255, 255, 255, 0.52);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
      }
      .ms-fish-thumb {
        width: 36px;
        height: 36px;
        border-radius: 9px;
        object-fit: cover;
        background: rgba(255, 255, 255, 0.10);
        display: block;
        margin: 0 auto 3px;
      }
      .ms-fish-card-name {
        font-size: 11px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ms-fish-card-sp {
        font-size: 9.5px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.64);
      }

      .ms-stats-compact {
        margin-bottom: 7px;
      }
      .ms-lobby-custom-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        margin-bottom: 7px;
      }
      .ms-lobby-custom-btn {
        height: 34px;
        padding: 0 10px;
        border-radius: 11px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.09);
        color: rgba(255, 255, 255, 0.94);
        font-size: 12px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
      }
      .ms-lobby-custom-btn:hover {
        background: rgba(255, 255, 255, 0.15);
        border-color: rgba(255, 255, 255, 0.30);
      }
      .ms-lobby-custom-btn:active {
        transform: scale(0.98);
        background: rgba(255, 255, 255, 0.20);
      }
      .ms-lobby-custom-btn svg {
        width: 14.5px;
        height: 14.5px;
        stroke: #99f6e4;
        fill: none;
        stroke-width: 1.85;
        stroke-linecap: round;
        stroke-linejoin: round;
        flex-shrink: 0;
      }
      .ms-std-line {
        font-size: 11.5px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.82);
        text-align: center;
        padding: 4px 8px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.10);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ms-std-spec {
        font-size: 10.5px;
        color: #99f6e4;
        font-variant-numeric: tabular-nums;
      }
      .ms-tuned-spec-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        flex-wrap: wrap;
        margin-bottom: 5px;
        padding: 4px 8px;
        border-radius: 10px;
        background: rgba(20, 92, 106, 0.34);
        border: 1px solid rgba(153, 246, 228, 0.28);
        font-size: 10px;
        line-height: 1.25;
      }
      .ms-tuned-trait-badge {
        color: #fef08a;
        font-weight: 600;
        white-space: nowrap;
      }
      .ms-tuned-live-nums {
        color: rgba(255, 255, 255, 0.88);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .ms-tuned-live-nums b {
        color: #99f6e4;
        font-weight: 600;
      }
      .ms-stat-grid-2x2 {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 12px;
        padding: 6px 10px;
        border-radius: 11px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.12);
      }
      .ms-stat-mini-item {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr) 36px;
        align-items: center;
        gap: 5px;
        font-size: 10.5px;
      }
      .ms-train-go-btn {
        margin-top: 6px;
        width: 100%;
        height: 31px;
        padding: 0 11px;
        border-radius: 10px;
        border: 1px solid rgba(254, 240, 138, 0.52);
        background: linear-gradient(90deg, rgba(20, 94, 112, 0.46), rgba(34, 116, 122, 0.42));
        color: #fef9c3;
        font-size: 11.5px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
      }
      .ms-train-go-btn:hover {
        background: linear-gradient(90deg, rgba(26, 112, 132, 0.58), rgba(42, 136, 142, 0.54));
        border-color: rgba(254, 240, 138, 0.78);
      }
      .ms-train-go-btn:active {
        transform: scale(0.985);
      }
      .ms-train-go-btn svg {
        width: 13.5px;
        height: 13.5px;
        stroke: #fef08a;
        fill: none;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
        flex-shrink: 0;
      }
      .ms-train-go-btn.hidden { display: none !important; }
      .ms-stat-label { font-weight: 400; color: rgba(255, 255, 255, 0.84); }
      .ms-stat-mini-item.is-specialty .ms-stat-label { color: #fef08a; font-weight: 600; }
      .ms-stat-bar { height: 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.16); overflow: hidden; }
      .ms-stat-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #5eead4, #bae6fd); transition: width 0.25s ease; }
      .ms-stat-mini-item.is-specialty .ms-stat-fill { background: linear-gradient(90deg, #fde047, #5eead4); }
      .ms-stat-val { text-align: right; font-weight: 500; color: rgba(255, 255, 255, 0.90); font-size: 10px; font-variant-numeric: tabular-nums; }

      .ms-start-btn {
        width: 100%;
        padding: 11px 16px;
        border-radius: 13px;
        border: 1px solid rgba(153, 246, 228, 0.54);
        background: rgba(45, 212, 191, 0.30);
        color: #ffffff;
        font-size: 14.5px;
        font-weight: 600;
        cursor: pointer;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.32);
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .ms-start-btn:active {
        transform: scale(0.985);
        background: rgba(45, 212, 191, 0.42);
      }

      /* 주행 중 레이싱 계기판 */
      #ms-rider-race-hud {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      #ms-rider-race-hud.hidden { display: none !important; }

      /* 상단 중앙 투명 다크 글래스 주행 시계 */
      .ms-race-top-center {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)));
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        z-index: 930;
      }
      .ms-race-clock-pill {
        height: 36px;
        padding: 0 15px;
        border-radius: 999px;
        background: rgba(10, 18, 28, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
      }
      #ms-race-timer {
        font-size: 16px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        color: #ffffff;
        letter-spacing: 0.2px;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.42);
      }

      #ms-section-toast {
        font-size: 11.5px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.92);
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55);
        opacity: 0;
        transition: opacity 0.28s ease;
        white-space: nowrap;
      }
      #ms-section-toast.show { opacity: 1; }

      /* 3, 2, 1, 출발! 수면 파문 링 & 타이밍 출발 수축 링 배지 */
      #ms-rider-countdown-wrap {
        position: absolute;
        top: 25%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 132px;
        height: 132px;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: auto;
        cursor: pointer;
        touch-action: manipulation;
        z-index: 950;
      }
      #ms-rider-countdown-wrap.hidden { display: none !important; }
      .ms-cd-ring-outer {
        position: absolute;
        inset: 14px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.45);
        opacity: 0;
        pointer-events: none;
      }
      .ms-cd-timing-ring {
        position: absolute;
        width: 86px;
        height: 86px;
        border-radius: 50%;
        border: 2.4px solid rgba(153, 246, 228, 0.88);
        box-shadow: 0 0 14px rgba(94, 234, 212, 0.48), inset 0 0 8px rgba(153, 246, 228, 0.28);
        pointer-events: none;
        will-change: transform, opacity;
      }
      .ms-cd-timing-ring.hidden { display: none !important; }
      .ms-cd-timing-ring.is-sweet {
        border-color: #fef08a;
        box-shadow: 0 0 20px rgba(254, 240, 138, 0.85), inset 0 0 12px rgba(254, 240, 138, 0.42);
      }
      .ms-cd-medallion {
        position: relative;
        min-width: 84px;
        height: 84px;
        padding: 0 16px;
        border-radius: 999px;
        background: rgba(10, 18, 28, 0.26);
        border: 1px solid rgba(255, 255, 255, 0.38);
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22), inset 0 0 18px rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(10px) saturate(125%);
        -webkit-backdrop-filter: blur(10px) saturate(125%);
        display: flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
      }
      .ms-cd-timing-hint {
        position: absolute;
        top: calc(100% + 2px);
        left: 50%;
        transform: translateX(-50%);
        padding: 3px 10px;
        border-radius: 999px;
        background: rgba(10, 20, 32, 0.46);
        border: 1px solid rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        font-size: 11px;
        font-weight: 500;
        color: rgba(240, 253, 250, 0.95);
        white-space: nowrap;
        pointer-events: none;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.48);
      }
      .ms-cd-timing-hint.hidden { display: none !important; }
      .ms-cd-timing-hint.is-sweet {
        border-color: rgba(254, 240, 138, 0.78);
        color: #fef08a;
        font-weight: 600;
      }
      .ms-cd-timing-hint.is-early {
        border-color: rgba(253, 186, 116, 0.72);
        color: #fed7aa;
      }
      #ms-rider-countdown {
        font-size: 42px;
        font-weight: 500;
        color: #ffffff;
        letter-spacing: -0.02em;
        text-shadow: 0 2px 14px rgba(165, 243, 252, 0.65);
      }
      #ms-rider-countdown-wrap.is-go .ms-cd-medallion {
        border-color: rgba(153, 246, 228, 0.78);
        background: rgba(20, 84, 96, 0.34);
      }
      #ms-rider-countdown-wrap.is-go #ms-rider-countdown {
        font-size: 25px;
        font-weight: 600;
        color: #e0fafe;
      }
      #ms-rider-countdown-wrap.is-perfect-go .ms-cd-medallion {
        border-color: rgba(254, 240, 138, 0.92);
        background: rgba(30, 96, 108, 0.52);
        box-shadow: 0 8px 30px rgba(253, 224, 71, 0.36), inset 0 0 20px rgba(254, 240, 138, 0.28);
      }
      #ms-rider-countdown-wrap.is-perfect-go #ms-rider-countdown {
        font-size: 22px;
        font-weight: 700;
        color: #fef08a;
        text-shadow: 0 2px 14px rgba(253, 224, 71, 0.75);
      }
      #ms-rider-countdown-wrap.is-good-go .ms-cd-medallion {
        border-color: rgba(125, 211, 252, 0.90);
        background: rgba(18, 88, 112, 0.48);
      }
      #ms-rider-countdown-wrap.is-good-go #ms-rider-countdown {
        font-size: 22px;
        font-weight: 600;
        color: #bae6fd;
      }
      #ms-rider-countdown-wrap.is-early-shake .ms-cd-medallion {
        animation: msEarlyShake 0.28s ease;
        border-color: rgba(253, 186, 116, 0.75);
      }
      #ms-rider-countdown-wrap.pop-anim .ms-cd-medallion {
        animation: msCdPopIn 0.42s cubic-bezier(0.22, 1.35, 0.36, 1);
      }
      #ms-rider-countdown-wrap.pop-anim .ms-cd-ring-outer {
        animation: msCdRippleOut 0.72s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes msCdPopIn {
        0% { transform: scale(0.62); opacity: 0.2; }
        100% { transform: scale(1); opacity: 1; }
      }
      @keyframes msCdRippleOut {
        0% { transform: scale(0.75); opacity: 0.75; }
        100% { transform: scale(1.48); opacity: 0; }
      }
      @keyframes msEarlyShake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        75% { transform: translateX(5px); }
      }

      /* 왼손 초투명 미니멀 유리 조이스틱 */
      #ms-rider-steer-zone {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 52%;
        height: 46%;
        pointer-events: auto;
        touch-action: none;
      }
      #ms-steer-ring {
        position: absolute;
        left: calc(max(18px, env(safe-area-inset-left, 0px)) + 8px);
        bottom: calc(max(20px, env(safe-area-inset-bottom, 0px)) + 6px);
        width: 90px;
        height: 90px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(10, 18, 28, 0.05);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      #ms-steer-ring.active {
        border-color: rgba(255, 255, 255, 0.38);
        background: rgba(10, 18, 28, 0.12);
      }
      #ms-steer-knob {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.24);
        border: 1px solid rgba(255, 255, 255, 0.48);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        transform: translate(0px, 0px);
      }
      #ms-steer-ring.active #ms-steer-knob {
        background: rgba(255, 255, 255, 0.38);
      }

      /* 우측 하단 고정: 투명 다크 글래스 반원 계기판 + 상단 반원 질주 아치 */
      #ms-rider-right-cluster {
        position: absolute;
        right: calc(max(12px, env(safe-area-inset-right, 0px)));
        bottom: calc(max(14px, env(safe-area-inset-bottom, 0px)));
        width: 158px;
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: auto;
        touch-action: none;
        z-index: 936;
      }

      #ms-boost-semi-cap {
        position: relative;
        width: 142px;
        height: 56px;
        margin-bottom: -7px;
        border-radius: 74px 74px 14px 14px;
        border: 1px solid rgba(153, 246, 228, 0.72);
        background: rgba(20, 96, 108, 0.44);
        backdrop-filter: blur(10px) saturate(130%);
        -webkit-backdrop-filter: blur(10px) saturate(130%);
        box-shadow: 0 -4px 20px rgba(94, 234, 212, 0.42);
        color: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding-top: 3px;
        cursor: pointer;
        opacity: 0;
        pointer-events: none;
        transform: translateY(10px) scale(0.92);
        transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 2;
      }
      #ms-boost-semi-cap.is-ready {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
        animation: msSemiBoostPulse 0.55s infinite alternate;
      }
      #ms-boost-semi-cap.is-start-timing {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
        border-color: rgba(165, 243, 252, 0.64);
        background: rgba(16, 72, 92, 0.42);
      }
      #ms-boost-semi-cap.is-start-now {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
        border-color: rgba(254, 240, 138, 0.92);
        background: rgba(34, 108, 118, 0.56);
        box-shadow: 0 -4px 22px rgba(254, 240, 138, 0.46);
        animation: msSemiBoostPulse 0.32s infinite alternate;
      }
      #ms-boost-semi-cap.is-start-perfect {
        opacity: 1;
        pointer-events: none;
        transform: translateY(0) scale(1);
        border-color: rgba(254, 240, 138, 0.95);
        background: rgba(36, 116, 122, 0.58);
        box-shadow: 0 -4px 24px rgba(254, 240, 138, 0.52);
      }
      #ms-boost-semi-cap.is-start-good {
        opacity: 1;
        pointer-events: none;
        transform: translateY(0) scale(1);
        border-color: rgba(125, 211, 252, 0.88);
        background: rgba(18, 96, 122, 0.52);
      }
      #ms-boost-semi-cap.is-start-early {
        opacity: 0.88;
        pointer-events: none;
        transform: translateY(0) scale(0.98);
        border-color: rgba(253, 186, 116, 0.68);
        background: rgba(72, 42, 34, 0.42);
        box-shadow: none;
      }
      #ms-boost-semi-cap.is-active {
        opacity: 1;
        pointer-events: none;
        transform: translateY(0) scale(1);
        border-color: rgba(255, 255, 255, 0.65);
        background: rgba(14, 116, 144, 0.46);
      }
      #ms-boost-cap-title {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.15;
        color: #ffffff;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.40);
      }
      #ms-boost-cap-sub {
        font-size: 9.5px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.86);
      }
      @keyframes msSemiBoostPulse {
        from { transform: translateY(0) scale(1.0); }
        to { transform: translateY(-2.5px) scale(1.035); }
      }

      #ms-speedo-box {
        position: relative;
        width: 158px;
        height: 102px;
        border-radius: 82px 82px 18px 18px;
        background: rgba(10, 18, 28, 0.26);
        border: 1px solid rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(10px) saturate(120%);
        -webkit-backdrop-filter: blur(10px) saturate(120%);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        padding-bottom: 7px;
        cursor: pointer;
        z-index: 1;
      }
      #ms-speedo-box.is-boost-ready {
        border-color: rgba(153, 246, 228, 0.62);
      }
      .ms-speedo-svg {
        position: absolute;
        top: 3px;
        left: 3px;
        width: 152px;
        height: 84px;
        pointer-events: none;
        overflow: visible;
      }
      .ms-speedo-center {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        line-height: 1;
        z-index: 2;
      }
      .ms-speedo-num-row {
        display: flex;
        align-items: baseline;
        gap: 3px;
      }
      .ms-speedo-unit {
        font-size: 10px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.72);
      }
      #ms-speedo-num {
        font-size: 24px;
        font-weight: 600;
        color: #ffffff;
        font-variant-numeric: tabular-nums;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.38);
      }
      .ms-speedo-meta-row {
        margin-top: 3px;
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 9.5px;
        font-weight: 400;
      }
      #ms-speedo-state {
        color: rgba(255, 255, 255, 0.80);
      }
      #ms-speedo-charge-txt {
        color: #99f6e4;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
      }

      /* 완주 결과창: 결승 대성문 시상식 포토존을 가리지 않는 하단 슬림 투명 다크 글래스 카드 + 1~10위 볼드 컬러 강조! */
      #ms-rider-result {
        position: absolute;
        left: 50%;
        bottom: calc(max(12px, env(safe-area-inset-bottom, 0px)));
        transform: translateX(-50%);
        width: min(436px, calc(100vw - 20px));
        padding: 13px 15px 13px;
        border-radius: 22px;
        background: rgba(10, 18, 30, 0.56);
        border: 1px solid rgba(255, 255, 255, 0.22);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.30);
        backdrop-filter: blur(14px) saturate(125%);
        -webkit-backdrop-filter: blur(14px) saturate(125%);
        color: #ffffff;
        pointer-events: auto;
        z-index: 955;
        transition: border-color 0.25s ease, box-shadow 0.25s ease;
      }
      #ms-rider-result.hidden { display: none !important; }
      #ms-rider-result.is-rank-1 {
        background: rgba(10, 18, 30, 0.54);
        border: 1.5px solid rgba(253, 230, 138, 0.50);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.30), 0 0 22px rgba(253, 224, 71, 0.14);
      }
      #ms-rider-result.is-rank-2 {
        border: 1.5px solid rgba(186, 230, 253, 0.62);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.32), 0 0 22px rgba(125, 211, 252, 0.18);
      }
      #ms-rider-result.is-rank-3 {
        border: 1.5px solid rgba(253, 186, 116, 0.58);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.32), 0 0 22px rgba(251, 146, 60, 0.18);
      }
      #ms-rider-result.is-rank-top10 {
        border: 1.5px solid rgba(94, 234, 212, 0.54);
      }
      .ms-res-head-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
      }
      .ms-res-rank-hero {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .ms-res-crown-svg {
        width: 24px;
        height: 24px;
        flex-shrink: 0;
        filter: drop-shadow(0 2px 8px rgba(250, 204, 21, 0.65));
        animation: msCrownFloat 1.6s ease-in-out infinite alternate;
      }
      .ms-res-crown-svg.hidden { display: none !important; }
      @keyframes msCrownFloat {
        from { transform: translateY(0px) rotate(-3deg); }
        to { transform: translateY(-2.5px) rotate(3deg); }
      }
      .ms-res-rank-num {
        font-size: 24px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -0.03em;
        font-variant-numeric: tabular-nums;
        color: #e0f2fe;
      }
      .ms-res-rank-num.hidden { display: none !important; }
      .ms-res-rank-num.tier-1 {
        font-size: 30px;
        font-weight: 900;
        background: linear-gradient(180deg, #fffef2 0%, #fde047 48%, #f59e0b 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 2px 10px rgba(250, 204, 21, 0.52));
      }
      .ms-res-rank-num.tier-2 {
        font-size: 27px;
        font-weight: 800;
        background: linear-gradient(180deg, #ffffff 0%, #bae6fd 58%, #38bdf8 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 2px 8px rgba(125, 211, 252, 0.45));
      }
      .ms-res-rank-num.tier-3 {
        font-size: 27px;
        font-weight: 800;
        background: linear-gradient(180deg, #fff1f2 0%, #fda4af 52%, #fb923c 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 2px 8px rgba(251, 146, 60, 0.42));
      }
      .ms-res-rank-num.tier-top10 {
        font-size: 25px;
        font-weight: 800;
        color: #5eead4;
        text-shadow: 0 2px 9px rgba(45, 212, 191, 0.45);
      }
      .ms-res-badge {
        display: inline-block;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #ffffff;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
      }
      #ms-rider-result.is-rank-1 .ms-res-badge {
        background: rgba(250, 204, 21, 0.24);
        border-color: rgba(253, 224, 71, 0.65);
        color: #fef9c3;
      }
      .ms-res-time {
        font-size: 25px;
        font-weight: 700;
        color: #ffffff;
        font-variant-numeric: tabular-nums;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
      }
      #ms-rider-result.is-rank-1 .ms-res-time {
        color: #fef08a;
        text-shadow: 0 2px 12px rgba(250, 204, 21, 0.45);
      }
      .ms-res-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        margin-bottom: 8px;
      }
      .ms-res-stat-cell {
        padding: 5px 5px;
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.12);
        text-align: center;
      }
      .ms-res-cell-lbl { display: block; font-size: 10px; font-weight: 400; color: rgba(255, 255, 255, 0.68); margin-bottom: 2px; }
      .ms-res-cell-val { display: block; font-size: 12.5px; font-weight: 500; color: #ffffff; font-variant-numeric: tabular-nums; }
      .ms-res-meta {
        font-size: 11.5px;
        font-weight: 400;
        color: rgba(255, 255, 255, 0.84);
        text-align: center;
        margin-bottom: 8px;
        line-height: 1.38;
      }
      #ms-res-train-btn {
        margin-top: 0;
        margin-bottom: 7px;
      }
      .ms-res-btns {
        display: grid;
        grid-template-columns: 1.15fr 1fr auto;
        gap: 6px;
      }
      #ms-rider-result.is-guest-result .ms-res-btns {
        grid-template-columns: 1.58fr 0.78fr auto;
      }
      #ms-rider-result.is-guest-result #ms-res-retry-btn,
      #ms-rider-result.is-guest-result #ms-res-lobby-btn {
        font-size: 11.8px;
        padding: 0 8px;
        white-space: nowrap;
      }
      #ms-res-snap-btn {
        padding: 0 12px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.26);
        background: rgba(255, 255, 255, 0.13);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        cursor: pointer;
        white-space: nowrap;
      }
      #ms-res-snap-btn svg {
        width: 15px;
        height: 15px;
        stroke: #ffffff;
        fill: none;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      #ms-res-snap-btn svg.hidden { display: none !important; }
      #ms-res-snap-btn.is-recording {
        background: rgba(225, 29, 72, 0.68);
        border-color: rgba(254, 205, 211, 0.85);
      }
    `;
    document.head.appendChild(st);
  }

  function ensureDOM() {
    injectRiderStyles();

    const riderHubBtn = document.getElementById('go-rider-hub-btn');
    if (riderHubBtn && !riderHubBtn._msRiderBound) {
      riderHubBtn._msRiderBound = true;
      riderHubBtn.addEventListener('click', e => {
        e.stopPropagation();
        const spotsModal = document.getElementById('spots-modal');
        if (spotsModal) spotsModal.classList.add('hidden');
        openEntryRequest();
      });
    }

    if (dom) return dom;

    let guestModal = document.getElementById('ms-rider-guest-modal');
    if (!guestModal) {
      guestModal = document.createElement('div');
      guestModal.id = 'ms-rider-guest-modal';
      guestModal.className = 'hidden';
      guestModal.setAttribute('role', 'dialog');
      guestModal.setAttribute('aria-modal', 'true');
      guestModal.innerHTML = `
        <div class="ms-rider-guest-card">
          <span class="ms-rider-guest-badge">물섬 라이더</span>
          <h3 class="ms-rider-guest-title">물섬 라이더는 회원만 참가할 수 있어요.</h3>
          <p class="ms-rider-guest-desc">로그인한 뒤 내가 키운 성체 물고기와 함께 바닷속 코스를 헤엄쳐 1~10위 기록에 도전해 보세요.</p>
          <div class="ms-rider-guest-actions">
            <button id="ms-rider-guest-login-btn" type="button" class="ms-rider-primary-btn">간편 로그인하기</button>
            <button id="ms-rider-guest-close-btn" type="button" class="ms-rider-secondary-btn">닫기</button>
          </div>
        </div>
      `;
      document.body.appendChild(guestModal);
    }

    let root = document.getElementById('ms-rider-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'ms-rider-root';
      root.className = 'hidden';
      root.innerHTML = `
        <div id="ms-rider-speedlines"></div>

        <div id="ms-rider-showroom-drag" aria-label="좌우로 드래그해 캐릭터 돌려보기"></div>

        <aside id="ms-rider-leaderboard" aria-label="물섬 라이더 실시간 순위표">
          <div class="ms-lb-head">
            <div id="ms-lb-toggle-head" class="ms-lb-title" title="누르면 순위표를 접거나 펼칩니다">
              <span id="ms-lb-head-text">실시간 1~10위</span>
              <span id="ms-lb-fold-caret">▾</span>
            </div>
            <div class="ms-lb-tabs" role="tablist">
              <button type="button" class="ms-lb-tab active" data-lb-mode="standard">기본전</button>
              <button type="button" class="ms-lb-tab" data-lb-mode="tuned">성능전</button>
            </div>
          </div>
          <ol id="ms-lb-list" class="ms-lb-list"></ol>
          <div id="ms-lb-my-row" class="ms-lb-my-row hidden"></div>
        </aside>

        <div id="ms-rider-live-banner" class="hidden"></div>

        <div id="ms-rider-top-right">
          <div id="ms-rider-snap-wrap">
            <button id="ms-rider-snap-btn" type="button" aria-label="사진 또는 영상 촬영 (꾹 눌러 선택)" title="클릭해 촬영 · 꾹 눌러 사진/영상 전환">
              <svg id="ms-snap-svg-photo" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path>
                <circle cx="12" cy="13" r="3.2"></circle>
              </svg>
              <svg id="ms-snap-svg-video" class="hidden" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="2" y="6" width="14" height="12" rx="2.5" ry="2.5"></rect>
                <polygon points="22 8 16 12 22 16 22 8"></polygon>
              </svg>
              <span id="ms-snap-label" class="ms-rider-snap-label">촬영</span>
            </button>
            <div id="ms-rider-capture-popover" class="hidden" role="menu" aria-label="사진 또는 영상 촬영 선택">
              <button type="button" id="ms-capture-choice-photo" class="ms-capture-choice-btn active" role="menuitem">사진 촬영</button>
              <button type="button" id="ms-capture-choice-video" class="ms-capture-choice-btn" role="menuitem">영상 촬영</button>
            </div>
          </div>
          <button id="ms-rider-exit-btn" type="button" class="ms-rider-pill-btn">바다로 나가기</button>
          <button id="ms-rider-cam-btn" type="button" class="ms-rider-icon-btn hidden" aria-label="시점 변경" title="시점 변경">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          <button id="ms-rider-pause-btn" type="button" class="ms-rider-icon-btn hidden" aria-label="일시정지 메뉴" title="일시정지">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1"></rect>
              <rect x="14" y="5" width="4" height="14" rx="1"></rect>
            </svg>
          </button>
        </div>

        <div id="ms-rider-pause-modal" class="hidden" role="dialog" aria-modal="true" aria-label="일시정지 메뉴">
          <div class="ms-pause-card">
            <h3 class="ms-pause-title">일시정지</h3>
            <button id="ms-pause-resume-btn" type="button" class="ms-rider-primary-btn">계속 헤엄치기</button>
            <button id="ms-pause-cam-btn" type="button" class="ms-rider-secondary-btn">시점 변경: 수영 시점 (3인칭)</button>
            <button id="ms-pause-retry-btn" type="button" class="ms-rider-secondary-btn">처음부터 다시 출발</button>
            <button id="ms-pause-lobby-btn" type="button" class="ms-rider-secondary-btn">대기실로 이동</button>
            <button id="ms-pause-ocean-btn" type="button" class="ms-rider-secondary-btn">바다로 나가기</button>
          </div>
        </div>

        <div id="ms-rider-no-adult-modal" class="hidden" role="dialog" aria-modal="true" aria-labelledby="ms-rider-no-adult-title">
          <div class="ms-rider-no-adult-card">
            <span class="ms-rider-no-adult-badge">물섬 라이더</span>
            <h3 id="ms-rider-no-adult-title" class="ms-rider-no-adult-title">출전할 수 있는 성체 물고기가 없어요!</h3>
            <p id="ms-rider-no-adult-desc" class="ms-rider-no-adult-desc"></p>
            <div class="ms-rider-no-adult-actions">
              <button id="ms-rider-go-grow-btn" type="button">물고기 키우러 가기</button>
              <button id="ms-rider-look-around-btn" type="button" class="ms-rider-secondary-btn">순위표·경기장 구경하기</button>
            </div>
          </div>
        </div>

        <section id="ms-rider-lobby" class="hidden" aria-label="물섬 라이더 대기실">
          <div class="ms-lobby-top-row">
            <div class="ms-lobby-brand-wrap">
              <span class="ms-lobby-brand">물섬 라이더</span>
              <span id="ms-lobby-fish-hint" class="ms-lobby-fish-hint">좌우 드래그로 회전</span>
            </div>
            <div class="ms-mode-seg" role="tablist">
              <button type="button" class="ms-mode-seg-btn active" data-race-mode="standard">기본전</button>
              <button type="button" class="ms-mode-seg-btn" data-race-mode="tuned">성능전</button>
            </div>
          </div>

          <div id="ms-fish-picker" class="ms-fish-picker"></div>
          <div id="ms-stats-panel" class="ms-stats-compact"></div>

          <div class="ms-lobby-custom-row">
            <button id="ms-lobby-wardrobe-btn" type="button" class="ms-lobby-custom-btn">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3a2.5 2.5 0 0 1 2.5 2.5c0 1.1-.7 2-1.7 2.4L12 9.2l8.6 5a1.5 1.5 0 0 1-.75 2.8H4.15a1.5 1.5 0 0 1-.75-2.8L12 9.2"></path>
              </svg>
              <span>캐릭터 꾸미기</span>
            </button>
            <button id="ms-lobby-fish-custom-btn" type="button" class="ms-lobby-custom-btn">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3.5 12c2.8-4.2 7.8-5.6 12.6-3.2 1.6-1.3 3.2-2 4.4-1.6-.6 1.8-.6 3.8 0 5.6-1.2.4-2.8-.3-4.4-1.6C11.3 13.6 6.3 12.2 3.5 12z"></path>
                <circle cx="13.2" cy="10.8" r="1"></circle>
              </svg>
              <span id="ms-lobby-fish-custom-lbl">내 물고기 꾸미기</span>
            </button>
          </div>

          <button id="ms-rider-start-btn" type="button" class="ms-start-btn">출발하기</button>
        </section>

        <section id="ms-rider-race-hud" class="hidden" aria-label="주행 계기판">
          <div class="ms-race-top-center">
            <div class="ms-race-clock-pill">
              <span id="ms-race-timer">00:00.00</span>
            </div>
            <div id="ms-section-toast"></div>
          </div>

          <!-- 검은 배경 없는 깔끔한 화이트 플로팅 지도 -->
          <div id="ms-rider-minimap-wrap" aria-label="수중 코스 지도">
            <canvas id="ms-rider-minimap-canvas" width="184" height="292"></canvas>
          </div>

          <!-- 수면 파문 링 & 타이밍 출발 카운트다운 배지 -->
          <div id="ms-rider-countdown-wrap" class="hidden">
            <div class="ms-cd-ring-outer"></div>
            <div id="ms-cd-timing-ring" class="ms-cd-timing-ring hidden"></div>
            <div class="ms-cd-medallion">
              <span id="ms-rider-countdown">3</span>
            </div>
            <div id="ms-cd-timing-hint" class="ms-cd-timing-hint hidden">출발 순간 질주 터치!</div>
          </div>

          <!-- 초투명 미니멀 유리 조이스틱 -->
          <div id="ms-rider-steer-zone" aria-label="수중 유영 방향 패드">
            <div id="ms-steer-ring">
              <div id="ms-steer-knob"></div>
            </div>
          </div>

          <!-- 우측 하단 고정: 상단 반원 질주 단추 + 하단 반원 시속·충전 계기판 -->
          <div id="ms-rider-right-cluster">
            <button id="ms-boost-semi-cap" type="button" aria-label="수중 질주 발동">
              <span id="ms-boost-cap-title">수중 질주</span>
              <span id="ms-boost-cap-sub">터치해 직선 가속</span>
            </button>

            <div id="ms-speedo-box" role="group" aria-label="현재 시속 및 물살 충전 계기판">
              <svg class="ms-speedo-svg" viewBox="0 0 160 90" aria-hidden="true">
                <path d="M 16 80 A 64 64 0 0 1 144 80" fill="none" stroke="rgba(255, 255, 255, 0.16)" stroke-width="6.5" stroke-linecap="round"></path>
                <path id="ms-speedo-arc" d="M 16 80 A 64 64 0 0 1 144 80" fill="none" stroke="rgba(255, 255, 255, 0.88)" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="201.1" stroke-dashoffset="201.1"></path>
                <line x1="111.8" y1="30.2" x2="117.6" y2="21.0" stroke="rgba(254, 240, 138, 0.85)" stroke-width="1.8" stroke-linecap="round"></line>
                <circle id="ms-speedo-needle" cx="16" cy="80" r="4.4" fill="#ffffff" stroke="rgba(10, 18, 28, 0.45)" stroke-width="1.5"></circle>

                <path d="M 30 80 A 50 50 0 0 1 130 80" fill="none" stroke="rgba(255, 255, 255, 0.12)" stroke-width="4" stroke-linecap="round"></path>
                <path id="ms-charge-arc" d="M 30 80 A 50 50 0 0 1 130 80" fill="none" stroke="#99f6e4" stroke-width="4" stroke-linecap="round" stroke-dasharray="157.1" stroke-dashoffset="157.1"></path>
              </svg>

              <div class="ms-speedo-center">
                <div class="ms-speedo-num-row">
                  <span class="ms-speedo-unit">시속</span>
                  <span id="ms-speedo-num">0</span>
                </div>
                <div class="ms-speedo-meta-row">
                  <span id="ms-speedo-state">대기</span>
                  <span id="ms-speedo-charge-txt">충전 0%</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="ms-rider-result" class="hidden" role="dialog" aria-label="완주 기록 결과">
          <div class="ms-res-head-row">
            <div class="ms-res-rank-hero">
              <svg id="ms-res-crown" class="ms-res-crown-svg hidden" viewBox="0 0 24 24" aria-hidden="true">
                <defs>
                  <linearGradient id="msCrownGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#fffef0"/>
                    <stop offset="50%" stop-color="#fde047"/>
                    <stop offset="100%" stop-color="#f59e0b"/>
                  </linearGradient>
                </defs>
                <path d="M3 18h18l-1.6-9.5-4.7 3.8L12 5l-2.7 7.3-4.7-3.8L3 18z" fill="url(#msCrownGrad)" stroke="#fef08a" stroke-width="1.2" stroke-linejoin="round"/>
                <rect x="4" y="19.2" width="16" height="2.2" rx="1.1" fill="#fde047"/>
              </svg>
              <span id="ms-res-rank-num" class="ms-res-rank-num hidden">1위</span>
              <span id="ms-res-badge" class="ms-res-badge">완주 성공</span>
            </div>
            <div id="ms-res-time" class="ms-res-time">00.00초</div>
          </div>
          <div class="ms-res-grid">
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">최고 시속</span>
              <span id="ms-res-max-spd" class="ms-res-cell-val">0</span>
            </div>
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">평균 시속</span>
              <span id="ms-res-avg-spd" class="ms-res-cell-val">0</span>
            </div>
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">주행 라인</span>
              <span id="ms-res-clean" class="ms-res-cell-val">무충돌</span>
            </div>
          </div>
          <div id="ms-res-meta" class="ms-res-meta"></div>
          <button id="ms-res-train-btn" type="button" class="ms-train-go-btn hidden">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3z"></path>
            </svg>
            <span>내 프라이빗 해변으로 능력치 올리러 가기 ›</span>
          </button>
          <div class="ms-res-btns">
            <button id="ms-res-retry-btn" type="button" class="ms-rider-primary-btn">다시 헤엄치기</button>
            <button id="ms-res-lobby-btn" type="button" class="ms-rider-secondary-btn">물고기·모드 변경</button>
            <button id="ms-res-snap-btn" type="button" title="클릭해 촬영 · 꾹 눌러 사진/영상 전환">
              <svg id="ms-res-snap-svg-photo" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path>
                <circle cx="12" cy="13" r="3.2"></circle>
              </svg>
              <svg id="ms-res-snap-svg-video" class="hidden" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="2" y="6" width="14" height="12" rx="2.5" ry="2.5"></rect>
                <polygon points="22 8 16 12 22 16 22 8"></polygon>
              </svg>
              <span id="ms-res-snap-label">촬영</span>
            </button>
          </div>
        </section>
      `;
      document.body.appendChild(root);
    }

    dom = {
      guestModal,
      guestLoginBtn: document.getElementById('ms-rider-guest-login-btn'),
      guestCloseBtn: document.getElementById('ms-rider-guest-close-btn'),
      root,
      speedlines: document.getElementById('ms-rider-speedlines'),
      showroomDrag: document.getElementById('ms-rider-showroom-drag'),
      leaderboard: document.getElementById('ms-rider-leaderboard'),
      lbToggleHead: document.getElementById('ms-lb-toggle-head'),
      lbHeadText: document.getElementById('ms-lb-head-text'),
      lbFoldCaret: document.getElementById('ms-lb-fold-caret'),
      lbList: document.getElementById('ms-lb-list'),
      lbMyRow: document.getElementById('ms-lb-my-row'),
      liveBanner: document.getElementById('ms-rider-live-banner'),
      exitBtn: document.getElementById('ms-rider-exit-btn'),
      snapWrap: document.getElementById('ms-rider-snap-wrap'),
      snapBtn: document.getElementById('ms-rider-snap-btn'),
      snapSvgPhoto: document.getElementById('ms-snap-svg-photo'),
      snapSvgVideo: document.getElementById('ms-snap-svg-video'),
      snapLabel: document.getElementById('ms-snap-label'),
      capturePopover: document.getElementById('ms-rider-capture-popover'),
      choicePhotoBtn: document.getElementById('ms-capture-choice-photo'),
      choiceVideoBtn: document.getElementById('ms-capture-choice-video'),
      camBtn: document.getElementById('ms-rider-cam-btn'),
      pauseBtn: document.getElementById('ms-rider-pause-btn'),
      pauseModal: document.getElementById('ms-rider-pause-modal'),
      pauseResumeBtn: document.getElementById('ms-pause-resume-btn'),
      pauseCamBtn: document.getElementById('ms-pause-cam-btn'),
      pauseRetryBtn: document.getElementById('ms-pause-retry-btn'),
      pauseLobbyBtn: document.getElementById('ms-pause-lobby-btn'),
      pauseOceanBtn: document.getElementById('ms-pause-ocean-btn'),
      lobby: document.getElementById('ms-rider-lobby'),
      lobbyFishHint: document.getElementById('ms-lobby-fish-hint'),
      fishPicker: document.getElementById('ms-fish-picker'),
      statsPanel: document.getElementById('ms-stats-panel'),
      lobbyWardrobeBtn: document.getElementById('ms-lobby-wardrobe-btn'),
      lobbyFishCustomBtn: document.getElementById('ms-lobby-fish-custom-btn'),
      lobbyFishCustomLbl: document.getElementById('ms-lobby-fish-custom-lbl'),
      startBtn: document.getElementById('ms-rider-start-btn'),
      raceHud: document.getElementById('ms-rider-race-hud'),
      timerEl: document.getElementById('ms-race-timer'),
      sectionToast: document.getElementById('ms-section-toast'),
      minimapCanvas: document.getElementById('ms-rider-minimap-canvas'),
      countdownWrap: document.getElementById('ms-rider-countdown-wrap'),
      cdTimingRing: document.getElementById('ms-cd-timing-ring'),
      cdTimingHint: document.getElementById('ms-cd-timing-hint'),
      countdownEl: document.getElementById('ms-rider-countdown'),
      steerZone: document.getElementById('ms-rider-steer-zone'),
      steerRing: document.getElementById('ms-steer-ring'),
      steerKnob: document.getElementById('ms-steer-knob'),
      boostSemiCap: document.getElementById('ms-boost-semi-cap'),
      boostCapTitle: document.getElementById('ms-boost-cap-title'),
      boostCapSub: document.getElementById('ms-boost-cap-sub'),
      speedoBox: document.getElementById('ms-speedo-box'),
      speedoArc: document.getElementById('ms-speedo-arc'),
      speedoNeedle: document.getElementById('ms-speedo-needle'),
      chargeArc: document.getElementById('ms-charge-arc'),
      speedoNum: document.getElementById('ms-speedo-num'),
      speedoState: document.getElementById('ms-speedo-state'),
      speedoChargeTxt: document.getElementById('ms-speedo-charge-txt'),
      resultBox: document.getElementById('ms-rider-result'),
      resCrown: document.getElementById('ms-res-crown'),
      resRankNum: document.getElementById('ms-res-rank-num'),
      resBadge: document.getElementById('ms-res-badge'),
      resTime: document.getElementById('ms-res-time'),
      resMaxSpd: document.getElementById('ms-res-max-spd'),
      resAvgSpd: document.getElementById('ms-res-avg-spd'),
      resClean: document.getElementById('ms-res-clean'),
      resMeta: document.getElementById('ms-res-meta'),
      resTrainBtn: document.getElementById('ms-res-train-btn'),
      resRetryBtn: document.getElementById('ms-res-retry-btn'),
      resLobbyBtn: document.getElementById('ms-res-lobby-btn'),
      resSnapBtn: document.getElementById('ms-res-snap-btn'),
      resSnapSvgPhoto: document.getElementById('ms-res-snap-svg-photo'),
      resSnapSvgVideo: document.getElementById('ms-res-snap-svg-video'),
      resSnapLabel: document.getElementById('ms-res-snap-label'),
      noAdultModal: document.getElementById('ms-rider-no-adult-modal'),
      noAdultDesc: document.getElementById('ms-rider-no-adult-desc'),
      goGrowBtn: document.getElementById('ms-rider-go-grow-btn'),
      lookAroundBtn: document.getElementById('ms-rider-look-around-btn')
    };

    bindDOMEvents();
    return dom;
  }

  function triggerCountdownBadgePop(label, isGo, boostGrade) {
    if (!dom || !dom.countdownWrap || !dom.countdownEl) return;
    dom.countdownEl.textContent = label;
    dom.countdownWrap.classList.toggle('is-go', Boolean(isGo));
    dom.countdownWrap.classList.toggle('is-perfect-go', boostGrade === 'perfect');
    dom.countdownWrap.classList.toggle('is-good-go', boostGrade === 'good');
    dom.countdownWrap.classList.remove('hidden', 'pop-anim', 'is-early-shake');
    void dom.countdownWrap.offsetWidth;
    dom.countdownWrap.classList.add('pop-anim');
  }

  function bindDOMEvents() {
    if (!dom || dom._bound) return;
    dom._bound = true;

    dom.guestCloseBtn.addEventListener('click', () => dom.guestModal.classList.add('hidden'));
    dom.guestModal.addEventListener('click', e => {
      if (e.target === dom.guestModal) dom.guestModal.classList.add('hidden');
    });
    dom.guestLoginBtn.addEventListener('click', () => {
      trackRiderMetric('rider_guest_login', 3000);
      dom.guestModal.classList.add('hidden');
      if (app && typeof app.openAccountModal === 'function') {
        app.openAccountModal('profile', true);
      }
    });

    // 대기실 & 결과창: 평소엔 정면(0) 고정, 사용자가 직접 드래그할 때만 부드럽게 회전!
    dom.showroomDrag.addEventListener('pointerdown', e => {
      lobbyDragActive = true;
      lobbyDragLastX = e.clientX;
      try { dom.showroomDrag.setPointerCapture(e.pointerId); } catch (err) {}
    });
    dom.showroomDrag.addEventListener('pointermove', e => {
      if (!lobbyDragActive) return;
      const dx = e.clientX - lobbyDragLastX;
      lobbyDragLastX = e.clientX;
      lobbyTurntableYaw += dx * 0.012;
    });
    const endShowroomDrag = () => { lobbyDragActive = false; };
    dom.showroomDrag.addEventListener('pointerup', endShowroomDrag);
    dom.showroomDrag.addEventListener('pointercancel', endShowroomDrag);

    dom.leaderboard.querySelectorAll('.ms-lb-tab').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        lbTab = btn.getAttribute('data-lb-mode') === 'tuned' ? 'tuned' : 'standard';
        renderLeaderboardUI();
      });
    });
    dom.lbToggleHead.addEventListener('click', () => {
      lbCollapsed = !lbCollapsed;
      renderLeaderboardUI();
    });

    dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-race-mode') === 'tuned' ? 'tuned' : 'standard';
        if (nextMode === 'tuned') {
          if (!isMemberLoggedIn()) {
            selectedMode = 'standard';
            dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(b => {
              b.classList.toggle('active', b.getAttribute('data-race-mode') === 'standard');
            });
            openGuestLoginPromptModal('tuned_locked');
            return;
          }
          if (getMyAdultFishes().length === 0) {
            selectedMode = 'standard';
            dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(b => {
              b.classList.toggle('active', b.getAttribute('data-race-mode') === 'standard');
            });
            if (app && app.sound && typeof app.sound.playPop === 'function') {
              app.sound.ensureReady();
              app.sound.playPop();
            }
            syncAndOpenNoAdultPromptIfNeeded();
            return;
          }
        }
        selectedMode = nextMode;
        lbTab = selectedMode;
        dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-race-mode') === selectedMode);
        });
        renderLobbyFishAndStats();
        renderLeaderboardUI();
      });
    });

    if (dom.lobbyWardrobeBtn) {
      dom.lobbyWardrobeBtn.addEventListener('click', e => {
        e.stopPropagation();
        openRiderCharacterWardrobe();
      });
    }
    if (dom.lobbyFishCustomBtn) {
      dom.lobbyFishCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        openRiderFishCustomizer();
      });
    }

    if (dom.goGrowBtn) {
      dom.goGrowBtn.addEventListener('click', e => {
        e.stopPropagation();
        goGrowMyFishFromRider();
      });
    }
    if (dom.lookAroundBtn) {
      dom.lookAroundBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (app && app.sound && typeof app.sound.playPop === 'function') {
          app.sound.ensureReady();
          app.sound.playPop();
        }
        if (dom.noAdultModal) dom.noAdultModal.classList.add('hidden');
      });
    }
    if (dom.noAdultModal) {
      dom.noAdultModal.addEventListener('click', e => {
        if (e.target === dom.noAdultModal) {
          if (app && app.sound && typeof app.sound.playPop === 'function') {
            app.sound.ensureReady();
            app.sound.playPop();
          }
          dom.noAdultModal.classList.add('hidden');
        }
      });
    }

    dom.startBtn.addEventListener('click', () => {
      if (!isMemberLoggedIn() && hasGuestCompletedTrialThisVisit()) {
        openGuestLoginPromptModal('second_run');
        return;
      }
      const adults = getMyAdultFishes();
      if (adults.length === 0 && selectedMode === 'tuned') {
        syncAndOpenNoAdultPromptIfNeeded();
        return;
      }
      startRaceRun();
    });

    dom.exitBtn.addEventListener('click', () => closeRiderMinigame());
    dom.camBtn.addEventListener('click', () => toggleCameraViewMode());

    dom.pauseBtn.addEventListener('click', () => openPauseMenu());
    dom.pauseResumeBtn.addEventListener('click', () => closePauseMenu());
    dom.pauseCamBtn.addEventListener('click', () => {
      toggleCameraViewMode();
      syncPauseCamLabel();
    });
    dom.pauseRetryBtn.addEventListener('click', () => {
      dom.pauseModal.classList.add('hidden');
      if (!isMemberLoggedIn() && hasGuestCompletedTrialThisVisit()) {
        openGuestLoginPromptModal('second_run');
        return;
      }
      startRaceRun();
    });
    dom.pauseLobbyBtn.addEventListener('click', () => {
      dom.pauseModal.classList.add('hidden');
      enterLobbyState();
    });
    dom.pauseOceanBtn.addEventListener('click', () => {
      dom.pauseModal.classList.add('hidden');
      closeRiderMinigame();
    });

    dom.resRetryBtn.addEventListener('click', () => {
      if (dom.resRetryBtn.dataset.guestSave === '1' && !isMemberLoggedIn()) {
        trackRiderMetric('rider_guest_result_login', 3000);
        if (app && app.sound && typeof app.sound.playPop === 'function') {
          app.sound.ensureReady();
          app.sound.playPop();
        }
        if (app && typeof app.openAccountModal === 'function') {
          app.openAccountModal('profile', true);
        }
        return;
      }
      if (!isMemberLoggedIn() && hasGuestCompletedTrialThisVisit()) {
        openGuestLoginPromptModal('second_run');
        return;
      }
      startRaceRun();
    });
    dom.resLobbyBtn.addEventListener('click', () => {
      enterLobbyState();
      setTimeout(() => {
        if (window.Game && window.Game.PwaInstall && typeof window.Game.PwaInstall.notifyRestMoment === 'function') {
          window.Game.PwaInstall.notifyRestMoment('rider_lobby_return');
        }
      }, 900);
    });
    if (dom.resTrainBtn) {
      dom.resTrainBtn.addEventListener('click', e => {
        e.stopPropagation();
        goTrainSelectedFishStatsFromRider();
      });
    }
    if (dom.statsPanel) {
      dom.statsPanel.addEventListener('click', e => {
        const trainBtn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('#ms-lobby-train-stats-btn')
          : null;
        if (trainBtn) {
          e.stopPropagation();
          goTrainSelectedFishStatsFromRider();
        }
      });
    }

    bindRiderCaptureButtons();

    const maxKnobDist = 36;
    const onSteerStart = e => {
      if (phase !== 'racing' && phase !== 'countdown') return;
      e.preventDefault();
      inputState.joyActive = true;
      inputState.joyPointerId = e.pointerId;
      inputState.joyOriginX = e.clientX;
      inputState.joyOriginY = e.clientY;
      inputState.joyX = 0;
      inputState.joyY = 0;
      dom.steerRing.classList.add('active');
      const rect = dom.steerZone.getBoundingClientRect();
      const localX = clamp(e.clientX - rect.left - 45, 8, Math.max(12, rect.width - 98));
      const localY = clamp(rect.bottom - e.clientY - 45, 16, Math.max(20, rect.height - 98));
      dom.steerRing.style.left = `${localX}px`;
      dom.steerRing.style.bottom = `${localY}px`;
      dom.steerKnob.style.transform = 'translate(0px, 0px)';
      try { dom.steerZone.setPointerCapture(e.pointerId); } catch (err) {}
    };
    const onSteerMove = e => {
      if (!inputState.joyActive || e.pointerId !== inputState.joyPointerId) return;
      e.preventDefault();
      const dx = e.clientX - inputState.joyOriginX;
      const dy = e.clientY - inputState.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(maxKnobDist, dist);
      const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
      const kx = Math.cos(ang) * clampedDist;
      const ky = Math.sin(ang) * clampedDist;
      dom.steerKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
      inputState.joyX = clamp(kx / maxKnobDist, -1, 1);
      inputState.joyY = clamp(-ky / maxKnobDist, -1, 1);
    };
    const onSteerEnd = e => {
      if (!inputState.joyActive || (e.pointerId !== undefined && e.pointerId !== inputState.joyPointerId)) return;
      inputState.joyActive = false;
      inputState.joyPointerId = null;
      inputState.joyX = 0;
      inputState.joyY = 0;
      dom.steerRing.classList.remove('active');
      dom.steerKnob.style.transform = 'translate(0px, 0px)';
    };

    dom.steerZone.addEventListener('pointerdown', onSteerStart);
    dom.steerZone.addEventListener('pointermove', onSteerMove);
    dom.steerZone.addEventListener('pointerup', onSteerEnd);
    dom.steerZone.addEventListener('pointercancel', onSteerEnd);

    const onBoostTap = e => {
      e.preventDefault();
      if (phase === 'countdown') {
        tryTriggerStartTimingBoost(false);
        return;
      }
      if (phase === 'racing') {
        if (race && !race.startBoostAttempted && race.elapsedMs <= 460 && race.boostTimer <= 0 && race.gauge < 100) {
          if (tryTriggerStartTimingBoost(false)) return;
        }
        tryTriggerBooster();
      }
    };
    dom.boostSemiCap.addEventListener('pointerdown', onBoostTap);
    dom.speedoBox.addEventListener('pointerdown', onBoostTap);
    if (dom.countdownWrap) {
      dom.countdownWrap.addEventListener('pointerdown', e => {
        if (phase === 'countdown' || (phase === 'racing' && race && race.elapsedMs <= 460)) {
          e.preventDefault();
          tryTriggerStartTimingBoost(false);
        }
      });
    }

    window.addEventListener('keydown', e => {
      if (!isOpen) return;
      if (e.code === 'KeyV' && (phase === 'racing' || phase === 'countdown' || phase === 'paused')) {
        e.preventDefault();
        toggleCameraViewMode();
        syncPauseCamLabel();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (dom && dom.noAdultModal && !dom.noAdultModal.classList.contains('hidden')) {
          if (app && app.sound && typeof app.sound.playPop === 'function') {
            app.sound.playPop();
          }
          dom.noAdultModal.classList.add('hidden');
          return;
        }
        if (phase === 'racing' || phase === 'countdown') openPauseMenu();
        else if (phase === 'paused') closePauseMenu();
        else closeRiderMinigame();
        return;
      }
      if (/^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code) && (phase === 'racing' || phase === 'countdown')) {
        e.preventDefault();
      }
      inputState.keys[e.code] = true;
      if (e.code === 'Space' && !e.repeat) {
        if (phase === 'countdown') {
          e.preventDefault();
          tryTriggerStartTimingBoost(false);
        } else if (phase === 'racing') {
          e.preventDefault();
          if (race && !race.startBoostAttempted && race.elapsedMs <= 460 && race.boostTimer <= 0 && race.gauge < 100) {
            if (tryTriggerStartTimingBoost(false)) return;
          }
          tryTriggerBooster();
        }
      } else if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) {
        if (phase === 'countdown' || (phase === 'racing' && race && race.elapsedMs <= 460)) {
          tryTriggerStartTimingBoost(true);
        }
      }
    }, true);

    window.addEventListener('keyup', e => {
      if (!isOpen) return;
      inputState.keys[e.code] = false;
    }, true);

    window.addEventListener('resize', () => {
      if (isOpen) syncRiderCameraProjection();
    });
  }

  function openPauseMenu() {
    if (phase !== 'racing' && phase !== 'countdown') return;
    race._prevPhaseBeforePause = phase;
    phase = 'paused';
    if (riderAudio.rushGain) riderAudio.rushGain.gain.value = 0;
    syncRiderBgmForState();
    syncPauseCamLabel();
    dom.pauseModal.classList.remove('hidden');
  }

  function closePauseMenu() {
    if (phase !== 'paused') return;
    dom.pauseModal.classList.add('hidden');
    phase = (race && race._prevPhaseBeforePause) || 'racing';
    syncRiderBgmForState();
  }

  function syncPauseCamLabel() {
    if (!dom || !dom.pauseCamBtn) return;
    dom.pauseCamBtn.textContent = cameraMode === 'first'
      ? '시점 변경: 다이버 시점 (1인칭)'
      : '시점 변경: 수영 시점 (3인칭)';
  }

  // ---------------------------------------------------------------------------
  // 실시간 순위표 통신 및 표시
  // ---------------------------------------------------------------------------
  function fetchLeaderboard() {
    const base = apiBaseUrl();
    if (!base || lbFetchInFlight) return Promise.resolve(leaderboardData);
    lbFetchInFlight = true;
    const headers = {};
    const tok = getAuthToken();
    if (tok) headers.Authorization = 'Bearer ' + tok;

    return fetch(base + '/api/rider/leaderboard', {
      method: 'GET',
      headers,
      cache: 'no-store'
    })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        lbFetchInFlight = false;
        if (j && j.ok) {
          if (Array.isArray(j.standard)) leaderboardData.standard = j.standard;
          if (Array.isArray(j.tuned)) leaderboardData.tuned = j.tuned;
          if (j.myBest) leaderboardData.myBest = j.myBest;
          renderLeaderboardUI();
        }
        return leaderboardData;
      })
      .catch(() => {
        lbFetchInFlight = false;
        renderLeaderboardUI();
        return leaderboardData;
      });
  }

  function submitRaceRecord(mode, timeMs, fish, sectorsPassed) {
    const base = apiBaseUrl();
    const tok = getAuthToken();
    if (!base || !tok || !fish) return Promise.resolve(null);
    const nick = (app && app.player && app.player.config && app.player.config.name) || '윤슬다이버';
    return fetch(base + '/api/rider/record', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tok
      },
      body: JSON.stringify({
        mode,
        timeMs: Math.round(timeMs),
        gatesPassed: Math.max(TOTAL_SECTORS, sectorsPassed),
        totalGates: TOTAL_SECTORS,
        fishName: fish.name || '내 물고기',
        fishSpecies: fish.species || 'shark',
        starHits: 0,
        nickname: nick
      })
    })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (j && j.ok) {
          if (Array.isArray(j.standard)) leaderboardData.standard = j.standard;
          if (Array.isArray(j.tuned)) leaderboardData.tuned = j.tuned;
          if (j.myBest) leaderboardData.myBest = j.myBest;
          renderLeaderboardUI();
        }
        return j;
      })
      .catch(() => null);
  }

  function renderLeaderboardUI() {
    if (!dom) return;
    dom.leaderboard.classList.toggle('is-compact', Boolean(lbCollapsed));
    dom.lbFoldCaret.textContent = lbCollapsed ? '▸' : '▾';

    dom.leaderboard.querySelectorAll('.ms-lb-tab').forEach(tBtn => {
      tBtn.classList.toggle('active', tBtn.getAttribute('data-lb-mode') === lbTab);
    });

    const list = lbTab === 'tuned' ? leaderboardData.tuned : leaderboardData.standard;
    const modeLabel = lbTab === 'tuned' ? '성능전' : '기본전';
    const myNick = (app && app.player && app.player.config && app.player.config.name) || '';

    if (lbCollapsed) {
      dom.lbHeadText.innerHTML = '';
      if (list.length > 0) {
        const gSpan = document.createElement('span');
        gSpan.className = 'ms-lb-compact-gold';
        gSpan.textContent = '1위';
        const tNode = document.createTextNode(` ${formatTimeMs(list[0].bestMs)}`);
        dom.lbHeadText.append(gSpan, tNode);
      } else {
        dom.lbHeadText.textContent = '순위표';
      }
      return;
    }

    dom.lbHeadText.textContent = '실시간 1~10위';
    dom.lbList.innerHTML = '';

    if (!list || list.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'ms-lb-empty';
      emptyLi.textContent = `아직 ${modeLabel} 기록이 없어요.`;
      dom.lbList.appendChild(emptyLi);
    } else {
      list.slice(0, 10).forEach((item, idx) => {
        const rank = item.rank || (idx + 1);
        const li = document.createElement('li');
        const isMe = Boolean(item.isMe || (myNick && item.nickname === myNick));
        li.className = `ms-lb-row rank-${rank}` + (isMe ? ' is-me' : '');

        const rSpan = document.createElement('span');
        rSpan.className = 'ms-lb-rank';
        rSpan.textContent = `${rank}위`;

        const wSpan = document.createElement('span');
        wSpan.className = 'ms-lb-who';
        wSpan.textContent = item.nickname || '다이버';
        if (item.fishName) {
          const fSpan = document.createElement('span');
          fSpan.className = 'ms-lb-fish';
          fSpan.textContent = `(${item.fishName})`;
          wSpan.appendChild(fSpan);
        }

        const tSpan = document.createElement('span');
        tSpan.className = 'ms-lb-time';
        tSpan.textContent = formatTimeMs(item.bestMs);

        li.append(rSpan, wSpan, tSpan);
        dom.lbList.appendChild(li);
      });
    }

    const myEntry = leaderboardData.myBest && leaderboardData.myBest[lbTab];
    if (myEntry && myEntry.bestMs) {
      dom.lbMyRow.classList.remove('hidden');
      dom.lbMyRow.innerHTML = '';
      const left = document.createElement('span');
      left.textContent = `내 기록 ${myEntry.rank}위`;
      const right = document.createElement('span');
      right.textContent = formatTimeMs(myEntry.bestMs);
      dom.lbMyRow.append(left, right);
    } else {
      dom.lbMyRow.classList.add('hidden');
    }
  }

  let bannerTimer = null;
  function showRealtimeBanner(banner) {
    if (!dom || !isOpen || !banner) return;
    const modeName = banner.mode === 'tuned' ? '성능전' : '기본전';
    dom.liveBanner.textContent = `신기록 · ${banner.nickname}님(${banner.fishName}) ${modeName} ${banner.rank}위 ${formatTimeMs(banner.bestMs)}`;
    dom.liveBanner.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      if (dom && dom.liveBanner) dom.liveBanner.classList.add('hidden');
    }, 5000);
  }

  // ---------------------------------------------------------------------------
  // 무경계 연속 해저 모래톱 높이장 & 여백 있는 자연 산호초 오아시스 지형 계산
  // ---------------------------------------------------------------------------
  function riderHash01(seed) {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // 서로 공약수가 없는 4방향 회전 파동 합성으로 어떤 구간에서도 같은 산 모양이 반복되지 않는 자연 해저 모래톱 기복 생성
  function evalOrganicSeabedUndulation(wx, wz) {
    const u1 = wx * 0.8364 + wz * 0.5481;
    const v1 = -wx * 0.5481 + wz * 0.8364;
    const n1 = Math.sin(u1 * 0.0135 + 0.7) * Math.cos(v1 * 0.0108 - 1.2);

    const u2 = -wx * 0.2370 + wz * 0.9715;
    const v2 = -wx * 0.9715 - wz * 0.2370;
    const n2 = Math.sin(u2 * 0.0245 - 2.1) * Math.cos(v2 * 0.0192 + 0.5);

    const u3 = -wx * 0.9856 + wz * 0.1692;
    const v3 = -wx * 0.1692 - wz * 0.9856;
    const n3 = Math.sin(u3 * 0.0430 + 1.8) * Math.cos(v3 * 0.0365 - 0.9);

    const u4 = wx * 0.4638 - wz * 0.8859;
    const v4 = wx * 0.8859 + wz * 0.4638;
    const fineSand = Math.sin(u4 * 0.115 + 0.4) * 0.065 + Math.cos(v4 * 0.088 - 0.6) * 0.048;

    // 완만한 해저 사구 비율 [0..1] (뾰족한 원뿔 봉우리 없이 부드러운 물결 모래톱과 탁 트인 여울을 교차 형성)
    const rawSwell = n1 * 0.52 + n2 * 0.33 + n3 * 0.15;
    const shoalMask = clamp(0.5 + rawSwell * 0.68, 0.0, 1.0);
    const broadDeepSwell = n1 * 1.15 + n2 * 0.62 + n3 * 0.24;
    return { shoalMask, broadDeepSwell, fineSand };
  }

  function buildOceanFloorHeightfield() {
    if (!trackSamples || trackSamples.length < 4) return;
    const cols = FLOOR_NX + 1;
    const rows = FLOOR_NZ + 1;
    const total = cols * rows;
    oceanFloorGridY = new Float32Array(total);
    oceanFloorGridDist = new Float32Array(total);
    oceanFloorGridCave = new Float32Array(total);
    oceanFloorGridU = new Float32Array(total);

    // 1) 트랙 세그먼트 공간 버킷 구축 (반경 88m 이내 최근접 거리 및 부드러운 수심 보간)
    const bucketSize = 28.0;
    const bMinX = FLOOR_MIN_X - 32.0;
    const bMinZ = FLOOR_MIN_Z - 32.0;
    const bCols = Math.ceil((FLOOR_MAX_X - FLOOR_MIN_X + 64.0) / bucketSize);
    const bRows = Math.ceil((FLOOR_MAX_Z - FLOOR_MIN_Z + 64.0) / bucketSize);
    const buckets = new Array(bCols * bRows);
    for (let i = 0; i < buckets.length; i++) buckets[i] = [];

    const segs = [];
    const step = 2;
    for (let k = 0; k < trackSamples.length - 1; k += step) {
      const a = trackSamples[k];
      const b = trackSamples[Math.min(trackSamples.length - 1, k + step)];
      const mx = (a.pt.x + b.pt.x) * 0.5;
      const mz = (a.pt.z + b.pt.z) * 0.5;
      const my = (a.pt.y + b.pt.y) * 0.5;
      const mu = (a.u + b.u) * 0.5;
      const segObj = {
        ax: a.pt.x, az: a.pt.z, ay: a.pt.y,
        au: a.u, du: b.u - a.u,
        dx: b.pt.x - a.pt.x,
        dz: b.pt.z - a.pt.z,
        dy: b.pt.y - a.pt.y,
        lenSq: Math.max(0.0001, (b.pt.x - a.pt.x) * (b.pt.x - a.pt.x) + (b.pt.z - a.pt.z) * (b.pt.z - a.pt.z)),
        my,
        cave: computeCaveDarknessFactor(mu)
      };
      segs.push(segObj);
      const bx = clamp(Math.floor((mx - bMinX) / bucketSize), 0, bCols - 1);
      const bz = clamp(Math.floor((mz - bMinZ) / bucketSize), 0, bRows - 1);
      buckets[bz * bCols + bx].push(segObj);
    }

    // 4구간 침몰 대범선 안착 좌표 사전 계산
    let shipAnchorX = 9999;
    let shipAnchorZ = 9999;
    let shipTerraceY = -14.2;
    if (trackCurve) {
      const sPt = trackCurve.getPointAt(0.735);
      const sTan = trackCurve.getTangentAt(0.735);
      const hLen = Math.hypot(sTan.x, sTan.z) || 1;
      const sideX = -sTan.z / hLen;
      const sideZ = sTan.x / hLen;
      shipAnchorX = sPt.x + sideX * 19.2;
      shipAnchorZ = sPt.z + sideZ * 19.2;
      shipTerraceY = sPt.y - 2.35;
    }

    const spanX = FLOOR_MAX_X - FLOOR_MIN_X;
    const spanZ = FLOOR_MAX_Z - FLOOR_MIN_Z;

    for (let iz = 0; iz <= FLOOR_NZ; iz++) {
      const wz = FLOOR_MIN_Z + (iz / FLOOR_NZ) * spanZ;
      const qbz = clamp(Math.floor((wz - bMinZ) / bucketSize), 0, bRows - 1);
      const edgeZ = Math.min(wz - FLOOR_MIN_Z, FLOOR_MAX_Z - wz);

      for (let ix = 0; ix <= FLOOR_NX; ix++) {
        const wx = FLOOR_MIN_X + (ix / FLOOR_NX) * spanX;
        const qbx = clamp(Math.floor((wx - bMinX) / bucketSize), 0, bCols - 1);
        const edgeX = Math.min(wx - FLOOR_MIN_X, FLOOR_MAX_X - wx);

        let minD2 = 92.0 * 92.0;
        let sumW = 0.0;
        let sumWU = 0.0;
        let sumY = 0.0;
        let sumCave = 0.0;
        let sumU = 0.0;

        for (let dz = -3; dz <= 3; dz++) {
          const rz = qbz + dz;
          if (rz < 0 || rz >= bRows) continue;
          for (let dx = -3; dx <= 3; dx++) {
            const rx = qbx + dx;
            if (rx < 0 || rx >= bCols) continue;
            const arr = buckets[rz * bCols + rx];
            for (let m = 0; m < arr.length; m++) {
              const sg = arr[m];
              const t = clamp(((wx - sg.ax) * sg.dx + (wz - sg.az) * sg.dz) / sg.lenSq, 0.0, 1.0);
              const px = sg.ax + sg.dx * t;
              const pz = sg.az + sg.dz * t;
              const d2 = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
              if (d2 < minD2) minD2 = d2;
              if (d2 < 78.0 * 78.0) {
                const w = Math.exp(-d2 * 0.0038);
                const wU = Math.exp(-d2 * 0.0095);
                sumW += w;
                sumWU += wU;
                sumY += (sg.ay + sg.dy * t) * w;
                sumCave += sg.cave * w;
                sumU += (sg.au + sg.du * t) * wU;
              }
            }
          }
        }

        const minDist = Math.sqrt(minD2);
        const nearTrackY = sumW > 1e-5 ? (sumY / sumW) : -7.6;
        const caveDark = sumW > 1e-5 ? (sumCave / sumW) : 0.0;
        const fallbackU = clamp((-wz) / 960.0, 0.0, 1.0);
        const nearU = sumWU > 1e-5 ? (sumU / sumWU) : fallbackU;

        const und = evalOrganicSeabedUndulation(wx, wz);
        const roadCrown = Math.min(1.0, Math.pow(minDist / 9.0, 2.0)) * 0.18;
        const channelBedY = nearTrackY - 3.55 + roadCrown + und.fineSand;

        const sdx = wx - (-30.0);
        const sdz = wz - (-316.0);
        const rawShoalR = Math.hypot(sdx, sdz);
        // 2구간 원형 루프 안쪽 창가(중앙 분수섬 방향)만 시야가 시원하게 트이도록 언덕 높이를 완만하게 낮춤
        const innerLagoonSuppress = 1.0 - (1.0 - smoothstep(42.0, 74.0, rawShoalR)) * 0.62;

        // 뾰족한 원뿔 산 없이, 물길 양옆(8.5m~32m)을 포근하고 풍성하게 감싸 안는 완만한 파도형 해저 모래 언덕(+2.65~+4.55m)!
        const bankRise = smoothstep(8.5, 20.8, minDist) * (1.0 - smoothstep(32.0, 76.0, minDist));
        const cozyValleyHill = bankRise * (2.65 + 1.90 * und.shoalMask) * innerLagoonSuppress;
        const nearZoneY = channelBedY + cozyValleyHill;

        const deepOpenY = OCEAN_FLOOR_BASE_Y + und.broadDeepSwell * 1.15 + und.fineSand * 0.6;
        const deepBlend = smoothstep(30.0, 78.0, minDist);
        let worldY = nearZoneY * (1.0 - deepBlend) + deepOpenY * deepBlend;

        // 2구간 원형 루프 중앙(-30, -316): 인위적인 원통 기둥 대신 해저 바닥 자체가 부드럽게 솟아오른 천연 모래톱 산호 여울!
        if (rawShoalR < 46.0) {
          const sAng = Math.atan2(sdz, sdx);
          const organicR = rawShoalR * (1.0 + 0.09 * Math.sin(sAng * 3.0 + 0.6) + 0.06 * Math.cos(sAng * 2.0 - 0.5));
          const shoalT = 1.0 - smoothstep(10.5, 43.5, organicR);
          const shoalTopY = -9.28 + und.fineSand * 0.7;
          worldY = Math.max(worldY, worldY * (1.0 - shoalT) + shoalTopY * shoalT);
        }

        // 4구간 침몰 대범선 안착 모래턱 보정
        const shipDist = Math.hypot(wx - shipAnchorX, wz - shipAnchorZ);
        if (shipDist < 18.5) {
          const st = 1.0 - smoothstep(6.5, 18.5, shipDist);
          worldY = worldY * (1.0 - st * 0.82) + (shipTerraceY + und.fineSand * 0.4) * (st * 0.82);
        }

        // 외곽 경계에서 원경 바다 평원(OCEAN_FLOOR_BASE_Y)과 단차 0.00mm로 매끄럽게 결합
        const borderFade = smoothstep(0.0, 32.0, Math.min(edgeX, edgeZ));
        worldY = OCEAN_FLOOR_BASE_Y * (1.0 - borderFade) + worldY * borderFade;

        const idx = iz * cols + ix;
        oceanFloorGridY[idx] = worldY;
        oceanFloorGridDist[idx] = minDist;
        oceanFloorGridCave[idx] = caveDark * borderFade;
        oceanFloorGridU[idx] = nearU;
      }
    }
  }

  function sampleRiderOceanFloorY(wx, wz) {
    if (!oceanFloorGridY) return OCEAN_FLOOR_BASE_Y;
    const fx = clamp((wx - FLOOR_MIN_X) / (FLOOR_MAX_X - FLOOR_MIN_X), 0.0, 1.0) * FLOOR_NX;
    const fz = clamp((wz - FLOOR_MIN_Z) / (FLOOR_MAX_Z - FLOOR_MIN_Z), 0.0, 1.0) * FLOOR_NZ;
    const ix = Math.min(FLOOR_NX - 1, Math.floor(fx));
    const iz = Math.min(FLOOR_NZ - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const cols = FLOOR_NX + 1;
    const i00 = iz * cols + ix;
    const y00 = oceanFloorGridY[i00];
    const y10 = oceanFloorGridY[i00 + 1];
    const y01 = oceanFloorGridY[i00 + cols];
    const y11 = oceanFloorGridY[i00 + cols + 1];
    const y0 = y00 + (y10 - y00) * tx;
    const y1 = y01 + (y11 - y01) * tx;
    return y0 + (y1 - y0) * tz;
  }

  function sampleRiderOceanFloorMeta(wx, wz) {
    if (!oceanFloorGridDist || !oceanFloorGridCave) {
      return { y: OCEAN_FLOOR_BASE_Y, dist: 50.0, cave: 0.0, u: 0.0 };
    }
    const fx = clamp((wx - FLOOR_MIN_X) / (FLOOR_MAX_X - FLOOR_MIN_X), 0.0, 1.0) * FLOOR_NX;
    const fz = clamp((wz - FLOOR_MIN_Z) / (FLOOR_MAX_Z - FLOOR_MIN_Z), 0.0, 1.0) * FLOOR_NZ;
    const ix = Math.min(FLOOR_NX - 1, Math.floor(fx));
    const iz = Math.min(FLOOR_NZ - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const cols = FLOOR_NX + 1;
    const i00 = iz * cols + ix;
    const bilerp = arr => {
      const a0 = arr[i00] + (arr[i00 + 1] - arr[i00]) * tx;
      const a1 = arr[i00 + cols] + (arr[i00 + cols + 1] - arr[i00 + cols]) * tx;
      return a0 + (a1 - a0) * tz;
    };
    return {
      y: bilerp(oceanFloorGridY),
      dist: bilerp(oceanFloorGridDist),
      cave: bilerp(oceanFloorGridCave),
      u: oceanFloorGridU ? bilerp(oceanFloorGridU) : 0.0
    };
  }

  function computeSeabedWorldY(ptY, lat, u) {
    if (oceanFloorGridY && trackSamples && trackSamples.length > 1) {
      const sampleLast = trackSamples.length - 1;
      const fIdx = clamp(u, 0.0, 1.0) * sampleLast;
      const i0 = Math.min(sampleLast - 1, Math.floor(fIdx));
      const frac = fIdx - i0;
      const s0 = trackSamples[i0];
      const s1 = trackSamples[i0 + 1];
      const px = s0.pt.x + (s1.pt.x - s0.pt.x) * frac;
      const pz = s0.pt.z + (s1.pt.z - s0.pt.z) * frac;
      let tx = s0.horizTan.x + (s1.horizTan.x - s0.horizTan.x) * frac;
      let tz = s0.horizTan.z + (s1.horizTan.z - s0.horizTan.z) * frac;
      const tLen = Math.hypot(tx, tz) || 1.0;
      tx /= tLen;
      tz /= tLen;
      const sideX = -tz;
      const sideZ = tx;
      return sampleRiderOceanFloorY(px + sideX * lat, pz + sideZ * lat);
    }
    return ptY - 3.55;
  }

  function registerBoundaryCylinder(x, z, objRadius, sampleIdxHint) {
    if (!boundaryBuckets || boundaryBuckets.length === 0) return;
    const bIdx = clamp(Math.round(sampleIdxHint), 0, boundaryBuckets.length - 1);
    const item = { x, z, r: objRadius };
    for (let d = -2; d <= 2; d++) {
      const k = bIdx + d;
      if (k >= 0 && k < boundaryBuckets.length) {
        boundaryBuckets[k].push(item);
      }
    }
  }

  function stripLightsFromClone(rootObj) {
    if (!rootObj || typeof rootObj.traverse !== 'function') return rootObj;
    const toRemove = [];
    rootObj.traverse(n => {
      if (n && n.isLight) toRemove.push(n);
    });
    for (let i = 0; i < toRemove.length; i++) {
      if (toRemove[i].parent) toRemove[i].parent.remove(toRemove[i]);
    }
    return rootObj;
  }

  function ensureSharedTextures(THREE) {
    if (!sharedBubbleTex) {
      if (app && app.world && app.world._sharedBubbleTex) {
        sharedBubbleTex = app.world._sharedBubbleTex;
      } else if (window.Game.createBakedTexture) {
        sharedBubbleTex = window.Game.createBakedTexture(64, 64, ctx => {
          const g = ctx.createRadialGradient(24, 22, 3, 32, 32, 29);
          g.addColorStop(0, 'rgba(255,255,255,0.98)');
          g.addColorStop(0.45, 'rgba(186,246,255,0.68)');
          g.addColorStop(0.82, 'rgba(125,225,255,0.28)');
          g.addColorStop(1, 'rgba(125,225,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(32, 32, 29, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }

    if (!sharedRayTex && app && app.world && app.world._sharedRayTex) {
      sharedRayTex = app.world._sharedRayTex;
    }

    if (!sharedCausticsTex1 && app && app.world && app.world.causticTex) {
      sharedCausticsTex1 = app.world.causticTex.clone();
      sharedCausticsTex1.wrapS = THREE.RepeatWrapping;
      sharedCausticsTex1.wrapT = THREE.RepeatWrapping;
      sharedCausticsTex1.needsUpdate = true;
    }
    if (!sharedCausticsTex2 && app && app.world && app.world.causticTex2) {
      sharedCausticsTex2 = app.world.causticTex2.clone();
      sharedCausticsTex2.wrapS = THREE.RepeatWrapping;
      sharedCausticsTex2.wrapT = THREE.RepeatWrapping;
      sharedCausticsTex2.needsUpdate = true;
    }

    if (window.Game.createBakedTexture) {
      if (!sharedGlassBubbleTex) {
        // 속이 맑게 비치고 테두리와 초승달 반사광만 영롱하게 맺히는 진짜 수중 유리 공기방울 전용 텍스처!
        sharedGlassBubbleTex = window.Game.createBakedTexture(64, 64, ctx => {
          ctx.clearRect(0, 0, 64, 64);
          const rim = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
          rim.addColorStop(0.00, 'rgba(195, 246, 255, 0.04)');
          rim.addColorStop(0.62, 'rgba(195, 246, 255, 0.09)');
          rim.addColorStop(0.82, 'rgba(210, 250, 255, 0.48)');
          rim.addColorStop(0.92, 'rgba(255, 255, 255, 0.86)');
          rim.addColorStop(1.00, 'rgba(255, 255, 255, 0.0)');
          ctx.fillStyle = rim;
          ctx.beginPath();
          ctx.arc(32, 32, 30, 0, Math.PI * 2);
          ctx.fill();

          // 좌상단 영롱한 물방울 초승달 하이라이트
          ctx.save();
          ctx.translate(22, 20);
          ctx.rotate(-0.62);
          const spec = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 7.5);
          spec.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
          spec.addColorStop(0.6, 'rgba(240, 253, 255, 0.55)');
          spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = spec;
          ctx.scale(1.35, 0.72);
          ctx.beginPath();
          ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 우하단 은은한 에메랄드 수면 반사광
          const botGlow = ctx.createRadialGradient(41, 43, 1, 41, 43, 8);
          botGlow.addColorStop(0, 'rgba(153, 246, 228, 0.46)');
          botGlow.addColorStop(1, 'rgba(153, 246, 228, 0)');
          ctx.fillStyle = botGlow;
          ctx.beginPath();
          ctx.arc(41, 43, 8, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (!sharedAngelHaloTex) {
        // 엔젤링(공기 물고리) 주변을 부드럽게 감싸는 수막 윤슬 아우라 텍스처
        sharedAngelHaloTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          const cx = w * 0.5;
          const cy = h * 0.5;
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.49);
          g.addColorStop(0.00, 'rgba(186, 248, 255, 0.00)');
          g.addColorStop(0.46, 'rgba(186, 248, 255, 0.05)');
          g.addColorStop(0.62, 'rgba(165, 243, 252, 0.34)');
          g.addColorStop(0.67, 'rgba(255, 255, 255, 0.62)');
          g.addColorStop(0.74, 'rgba(125, 211, 252, 0.28)');
          g.addColorStop(0.88, 'rgba(94, 234, 212, 0.07)');
          g.addColorStop(1.00, 'rgba(94, 234, 212, 0.00)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        });
      }

      if (!sharedSlipstreamTex) {
        sharedSlipstreamTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          for (let i = 0; i < 14; i++) {
            const x = (i / 14) * w;
            const lg = ctx.createLinearGradient(0, 0, 0, h);
            lg.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
            lg.addColorStop(0.28, i % 2 === 0 ? 'rgba(224, 250, 254, 0.72)' : 'rgba(153, 246, 228, 0.62)');
            lg.addColorStop(0.82, 'rgba(56, 189, 248, 0.18)');
            lg.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = lg;
            ctx.fillRect(x, 0, i % 2 === 0 ? 3.5 : 2.0, h);
          }
        }, { repeat: true });
      }
    }
  }

  function ensureRider3DScene() {
    if (riderScene) return;
    const THREE = window.THREE;
    ensureSharedTextures(THREE);

    sharedRingGeo = new THREE.TorusGeometry(1.15, 0.07, 10, 32);

    colDayBg = new THREE.Color('#1ea4b8');
    colCaveBg = new THREE.Color('#071f3e');
    colCurBg = colDayBg.clone();
    colDayFloor = new THREE.Color('#3abec9');
    colCaveFloor = new THREE.Color('#0d2d4f');
    colDayDome = new THREE.Color('#ffffff');
    colCaveDome = new THREE.Color('#14355a');
    colDayHemiSky = new THREE.Color('#c8faf8');
    colCaveHemiSky = new THREE.Color('#38bdf8');
    colDayHemiGnd = new THREE.Color('#227c92');
    colCaveHemiGnd = new THREE.Color('#06182e');
    colDaySun = new THREE.Color('#fff7e6');
    colCaveSun = new THREE.Color('#67e8f9');

    // 1·2·5구간은 맑고 청량한 푸른 바다빛으로 깔끔하게 통일하고, 3구간(유빙)·4구간(심해)은 고유 푸른 수중 색감을 유지!
    biomeThemes = [
      // 1구간: 햇살 에메랄드 산호 여울 (맑고 청량한 비취·윤슬 푸른 채광)
      {
        fog: new THREE.Color('#1ea6ba'),
        lowSky: new THREE.Color('#39c5d2'),
        midSky: new THREE.Color('#68e4dc'),
        zenith: new THREE.Color('#b6f7ef'),
        wave: new THREE.Color('#d4fff9'),
        floor: new THREE.Color('#3cc0cc'),
        ambCol: new THREE.Color('#dff8fc'),
        hemiSky: new THREE.Color('#ccfbf6'),
        hemiGnd: new THREE.Color('#218094'),
        sun: new THREE.Color('#fff8e8'),
        bounce: new THREE.Color('#7dd3fc'),
        sunsetGlow: 0.16,
        ambInt: 0.29, hemiInt: 0.31, sunInt: 0.45, fogNear: 56, fogFar: 196
      },
      // 2구간: 고대 수중 유적과 분수섬 (맑고 시원한 푸른 바다빛 통일!)
      {
        fog: new THREE.Color('#1c9cc0'),
        lowSky: new THREE.Color('#36bdd6'),
        midSky: new THREE.Color('#66deea'),
        zenith: new THREE.Color('#b8f4fa'),
        wave: new THREE.Color('#d6fbff'),
        floor: new THREE.Color('#39b8cf'),
        ambCol: new THREE.Color('#dff8fd'),
        hemiSky: new THREE.Color('#ccf8fc'),
        hemiGnd: new THREE.Color('#1f7b96'),
        sun: new THREE.Color('#fff9ed'),
        bounce: new THREE.Color('#7dd3fc'),
        sunsetGlow: 0.16,
        ambInt: 0.29, hemiInt: 0.31, sunInt: 0.45, fogNear: 56, fogFar: 196
      },
      // 3구간: 푸른 수정 유빙과 미역 협곡 (투명하고 서늘한 북극 아이스 크리스탈 채광 — 그대로 유지!)
      {
        fog: new THREE.Color('#147ec2'),
        lowSky: new THREE.Color('#38a8e8'),
        midSky: new THREE.Color('#7dd3fc'),
        zenith: new THREE.Color('#c8ecff'),
        wave: new THREE.Color('#e6f8ff'),
        floor: new THREE.Color('#2fa0d6'),
        ambCol: new THREE.Color('#e0f4ff'),
        hemiSky: new THREE.Color('#e0f6ff'),
        hemiGnd: new THREE.Color('#19669c'),
        sun: new THREE.Color('#ebf8ff'),
        bounce: new THREE.Color('#7dd3fc'),
        sunsetGlow: 0.14,
        ambInt: 0.30, hemiInt: 0.32, sunInt: 0.45, fogNear: 55, fogFar: 194
      },
      // 4구간: 심해 발광 해구와 침몰 대범선 (미드나잇 코발트·시안 발광 심연 — 그대로 유지!)
      {
        fog: new THREE.Color('#071f3e'),
        lowSky: new THREE.Color('#0d315c'),
        midSky: new THREE.Color('#15487a'),
        zenith: new THREE.Color('#286ea0'),
        wave: new THREE.Color('#5eead4'),
        floor: new THREE.Color('#0d2d4f'),
        ambCol: new THREE.Color('#67c3e8'),
        hemiSky: new THREE.Color('#38bdf8'),
        hemiGnd: new THREE.Color('#06182e'),
        sun: new THREE.Color('#67e8f9'),
        bounce: new THREE.Color('#38bdf8'),
        sunsetGlow: 0.00,
        ambInt: 0.14, hemiInt: 0.22, sunInt: 0.20, fogNear: 36, fogFar: 138
      },
      // 5구간: 푸른 윤슬 기포 결승길 (맑고 청량한 푸른 바다빛으로 통일!)
      {
        fog: new THREE.Color('#1ea4bc'),
        lowSky: new THREE.Color('#38c3d4'),
        midSky: new THREE.Color('#68e3e0'),
        zenith: new THREE.Color('#b8f7f2'),
        wave: new THREE.Color('#d6fffb'),
        floor: new THREE.Color('#3cc0cd'),
        ambCol: new THREE.Color('#dff8fc'),
        hemiSky: new THREE.Color('#ccfbf8'),
        hemiGnd: new THREE.Color('#217f95'),
        sun: new THREE.Color('#fff9ec'),
        bounce: new THREE.Color('#7dd3fc'),
        sunsetGlow: 0.16,
        ambInt: 0.29, hemiInt: 0.31, sunInt: 0.45, fogNear: 56, fogFar: 196
      }
    ];

    riderScene = new THREE.Scene();
    riderScene.background = colCurBg;
    riderScene.fog = new THREE.Fog(colCurBg.getHex(), 56, 196);

    riderCamera = new THREE.PerspectiveCamera(64, window.innerWidth / Math.max(1, window.innerHeight), 0.12, 268);

    // 실제 주행 카메라 시야(수평선 h=0.00 ~ 화면 최상단 h=0.36) 전체에 노을·벚꽃·빙하 다층 색감이 선명하게 펼쳐지는 4단 수중 하늘돔 셰이더!
    riderDomeUniforms = {
      uTime: angelRingTimeUniform,
      uHorizonCol: { value: biomeThemes[0].fog.clone() },
      uLowSkyCol: { value: biomeThemes[0].lowSky.clone() },
      uMidSkyCol: { value: biomeThemes[0].midSky.clone() },
      uZenithCol: { value: biomeThemes[0].zenith.clone() },
      uWaveCol: { value: biomeThemes[0].wave.clone() },
      uSunsetGlow: { value: biomeThemes[0].sunsetGlow }
    };
    riderDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(236, 36, 24),
      new THREE.ShaderMaterial({
        uniforms: riderDomeUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uHorizonCol;
          uniform vec3 uLowSkyCol;
          uniform vec3 uMidSkyCol;
          uniform vec3 uZenithCol;
          uniform vec3 uWaveCol;
          uniform float uSunsetGlow;
          varying vec3 vDir;

          void main() {
            vec3 d = normalize(vDir);
            float h = clamp(d.y, 0.0, 1.0);

            // 수평선(h=0)은 안개색과 100% 일치시키고, 시야 상단(h=0.01~0.38) 안에서 4단계 하늘 색감이 풍부하게 피어오름!
            vec3 sky = mix(uHorizonCol, uLowSkyCol, smoothstep(0.004, 0.095, h));
            sky = mix(sky, uMidSkyCol, smoothstep(0.080, 0.215, h));
            sky = mix(sky, uZenithCol, smoothstep(0.195, 0.390, h));

            // 아득한 상공에 부드럽게 어른거리는 수중 물결 채광 무늬
            float waveMask = smoothstep(0.035, 0.28, h);
            vec2 uvW = d.xz / (h + 0.36);
            float w1 = 0.5 + 0.5 * sin(uvW.x * 5.2 + uTime * 0.38 + sin(uvW.y * 4.1 - uTime * 0.28) * 1.3);
            float w2 = 0.5 + 0.5 * cos(uvW.y * 6.0 - uTime * 0.32 + cos(uvW.x * 4.6 + uTime * 0.24) * 1.2);
            float causticBand = pow(clamp(w1 * 0.55 + w2 * 0.45, 0.0, 1.0), 2.1);
            sky = mix(sky, uWaveCol, causticBand * waveMask * 0.24);

            // 노을·벚꽃 구간에서 수평선 위쪽 하늘을 포근하게 물들이는 해무리·봄빛 광채
            float horizonBand = exp(-pow((h - 0.14) / 0.13, 2.0)) * smoothstep(0.005, 0.055, h);
            sky = mix(sky, uWaveCol, horizonBand * uSunsetGlow * 0.22);

            gl_FragColor = vec4(sky, 1.0);
          }
        `
      })
    );
    riderDomeMesh.renderOrder = -100;
    riderScene.add(riderDomeMesh);

    riderAmbientLight = new THREE.AmbientLight(0xe4f8fd, 0.28);
    riderScene.add(riderAmbientLight);

    riderHemiLight = new THREE.HemisphereLight(0xc4f7fd, 0x2c84a6, 0.30);
    riderHemiLight.position.set(0, 42, 0);
    riderScene.add(riderHemiLight);

    // 정면 대각선에서 캐릭터 얼굴과 물고기를 부드럽고 화사하게 비추는 주광원 (역광·얼굴 그늘 방지!)
    riderSunLight = new THREE.DirectionalLight(0xfff7eb, 0.44);
    riderSunLight.position.set(22, 58, 64);
    riderScene.add(riderSunLight);

    riderBounceLight = new THREE.DirectionalLight(0x7dd3fc, 0.12);
    riderBounceLight.position.set(-28, -10, 36);
    riderScene.add(riderBounceLight);

    // [입체 수심 다변화 & 해양 비경 서킷] — 답답한 평면 천장 수면을 완전히 걷어내어 끝없이 열린 깊은 바닷속 해저 주로 완성!
    // 1구간(윤슬 산호 화원) -> 2구간(수중 분수 원형 산호섬) -> 3구간(미역 숲과 고래 하늘길)
    // -> 4구간(수심 -12.6m 심해 발광 해구 잠수 & 침몰 대범선) -> 5구간(에메랄드 상승 해류 결승길)
    const waypoints = [
      // 1구간 · 윤슬 산호 화원 직선 (햇살 가득한 얕은 산호 여울)
      [0.0, -6.3, 0.0],
      [0.0, -6.4, -82.0],
      [0.0, -6.6, -165.0],

      // 2구간 · 수중 분수 원형 산호섬 (거대 분수 조각상 아일랜드 둘레를 빙글 도는 270도 원형 코스!)
      [-26.0, -6.8, -216.0],
      [-94.0, -7.0, -248.0],
      [-120.0, -7.2, -316.0],
      [-76.0, -7.4, -380.0],
      [6.0, -7.5, -386.0],
      [58.0, -7.6, -332.0],
      [44.0, -7.7, -266.0],
      [86.0, -7.8, -248.0],

      // 3구간 · 대왕 미역 숲과 고래 하늘길 긴 직진 (머리 위로 고래상어·만타가오리가 유영!)
      [120.0, -8.0, -292.0],
      [120.0, -8.2, -400.0],
      [120.0, -8.5, -508.0],

      // 4구간 · 심해 발광 해구와 침몰 대범선 (깊은 수심 -12.6m 해구로 잠수하며 펼쳐지는 심해 비경!)
      [110.0, -10.4, -582.0],
      [48.0, -12.5, -642.0],
      [-32.0, -12.6, -654.0],
      [-86.0, -10.8, -696.0],

      // 5구간 · 에메랄드 상승 해류 결승길 (다시 밝은 윤슬 수면을 향해 완만히 솟아오르는 피날레 직선!)
      [-98.0, -8.4, -752.0],
      [-98.0, -7.0, -850.0],
      [-98.0, -6.4, -948.0]
    ].map(p => new THREE.Vector3(p[0], p[1], p[2]));

    trackCurve = new THREE.CatmullRomCurve3(waypoints, false, 'catmullrom', 0.5);
    trackLength = trackCurve.getLength();

    const sampleCount = 620;
    trackSamples = [];
    boundaryBuckets = new Array(sampleCount + 1);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i <= sampleCount; i++) {
      boundaryBuckets[i] = [];
      const u = i / sampleCount;
      const pt = trackCurve.getPointAt(u);
      const rawTan = trackCurve.getTangentAt(u);
      const horizTan = new THREE.Vector3(rawTan.x, 0, rawTan.z);
      if (horizTan.lengthSq() > 0.0001) horizTan.normalize();
      else horizTan.set(0, 0, -1);

      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z;
      if (pt.z > maxZ) maxZ = pt.z;

      trackSamples.push({
        u,
        s: u * trackLength,
        pt,
        tan: rawTan.normalize(),
        horizTan
      });
    }
    minimapNormMeta = { minX: minX - 18, maxX: maxX + 18, minZ: minZ - 24, maxZ: maxZ + 20 };

    buildOceanFloorHeightfield();
    bakeStaticWhiteMinimap();
    buildAuthenticMulseomOceanCourse(THREE);
    buildAuthenticStartAndFinishLandmarks(THREE);
    buildAngelBubbleRings(THREE);
    buildWildOceanEcosystem(THREE);
    buildCoralHillReefSchools(THREE);
    buildCanopySkyFishSchools(THREE);
    buildAmbientWaterParticles(THREE);

    mountRig = new THREE.Group();
    swimBankPivot = new THREE.Group();
    mountRig.add(swimBankPivot);
    riderScene.add(mountRig);

    buildHydroSlipstreamEffects(THREE);
    initRiderEffectPools(THREE);
    scheduleLightRiderPrewarm();
  }

  function initRiderEffectPools(THREE) {
    if (!riderScene) return;
    if (!burstVecUp) {
      burstVecUp = new THREE.Vector3(0, 1, 0);
      burstVecRight = new THREE.Vector3();
      burstVecRealUp = new THREE.Vector3();
    }

    riderBubblePoolGroup = new THREE.Group();
    riderScene.add(riderBubblePoolGroup);
    riderBubblePool = new Array(MAX_RIDER_BUBBLE_POOL);
    riderBubblePoolCursor = 0;
    const defaultBubbleMap = sharedGlassBubbleTex || sharedBubbleTex || null;
    for (let i = 0; i < MAX_RIDER_BUBBLE_POOL; i++) {
      const mat = new THREE.SpriteMaterial({
        map: defaultBubbleMap,
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      riderBubblePoolGroup.add(sp);
      riderBubblePool[i] = {
        active: false,
        sprite: sp,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        baseOpacity: 0.75
      };
    }
    bubbleSprites = riderBubblePool;

    riderShockwavePoolGroup = new THREE.Group();
    riderScene.add(riderShockwavePoolGroup);
    riderShockwavePool = new Array(MAX_SHOCKWAVE_RING_POOL);
    riderShockwavePoolCursor = 0;
    const ringGeo = sharedAngelTorusGeo || sharedRingGeo;
    for (let i = 0; i < MAX_SHOCKWAVE_RING_POOL; i++) {
      const mat = createAngelRingShaderMaterial(THREE, i * 0.785, 0.85);
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      riderShockwavePoolGroup.add(mesh);
      riderShockwavePool[i] = {
        active: false,
        mesh,
        mat,
        isShaderRing: true,
        life: 0,
        maxLife: 0.52,
        growRate: 3.6
      };
    }
    shockwaveRings = riderShockwavePool;
  }

  function resetRiderEffectPools() {
    for (let i = 0; i < riderBubblePool.length; i++) {
      const b = riderBubblePool[i];
      if (!b) continue;
      b.active = false;
      b.life = 0;
      if (b.sprite) b.sprite.visible = false;
    }
    for (let i = 0; i < riderShockwavePool.length; i++) {
      const r = riderShockwavePool[i];
      if (!r) continue;
      r.active = false;
      r.life = 0;
      if (r.mesh) r.mesh.visible = false;
    }
  }

  function emitRiderBubble(texMap, colorHex, opacityVal, sz, px, py, pz, vx, vy, vz, life) {
    if (!riderScene || riderBubblePool.length === 0) return;
    const len = riderBubblePool.length;
    let picked = null;
    let oldestSlot = riderBubblePool[0];
    let minLife = Infinity;
    for (let k = 0; k < len; k++) {
      const idx = (riderBubblePoolCursor + k) % len;
      const slot = riderBubblePool[idx];
      if (!slot.active) {
        picked = slot;
        riderBubblePoolCursor = (idx + 1) % len;
        break;
      }
      if (slot.life < minLife) {
        minLife = slot.life;
        oldestSlot = slot;
      }
    }
    if (!picked) {
      picked = oldestSlot;
      riderBubblePoolCursor = (riderBubblePoolCursor + 1) % len;
    }
    picked.active = true;
    picked.vx = vx;
    picked.vy = vy;
    picked.vz = vz;
    picked.life = life;
    picked.baseOpacity = opacityVal;
    if (texMap && picked.mat.map !== texMap) {
      picked.mat.map = texMap;
      picked.mat.needsUpdate = true;
    }
    picked.mat.color.setHex(colorHex);
    picked.mat.opacity = opacityVal;
    picked.sprite.scale.set(sz, sz, 1);
    picked.sprite.position.set(px, py, pz);
    picked.sprite.visible = true;
  }

  function scheduleLightRiderPrewarm() {
    if (riderPrewarmedOnce) return;
    riderPrewarmedOnce = true;
    requestAnimationFrame(() => {
      if (!app || !app.renderer || !riderScene || !riderCamera) return;
      try {
        if (typeof app.renderer.compile === 'function') {
          app.renderer.compile(riderScene, riderCamera);
        }
      } catch (e) {}
    });
  }

  // 화이트 플로팅 미니맵의 정적 코스 경로와 결승 표식을 오프스크린 캔버스에 딱 1회만 사전 베이킹 (주행 중 CPU 부하 0%)
  function bakeStaticWhiteMinimap() {
    if (!minimapNormMeta || trackSamples.length === 0 || typeof document === 'undefined') return;
    const W = 184;
    const H = 292;
    minimapStaticCanvas = document.createElement('canvas');
    minimapStaticCanvas.width = W;
    minimapStaticCanvas.height = H;
    const ctx = minimapStaticCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, W, H);
    const padX = 16;
    const padTop = 26;
    const padBot = 16;
    const drawW = W - padX * 2;
    const drawH = H - padTop - padBot;

    const spanX = Math.max(1, minimapNormMeta.maxX - minimapNormMeta.minX);
    const spanZ = Math.max(1, minimapNormMeta.maxZ - minimapNormMeta.minZ);
    const scale = Math.min(drawW / spanX, drawH / spanZ);
    const offsetX = padX + (drawW - spanX * scale) * 0.5;
    const offsetY = padTop + (drawH - spanZ * scale) * 0.5;

    minimapNormMeta.scale = scale;
    minimapNormMeta.offsetX = offsetX;
    minimapNormMeta.offsetY = offsetY;

    const toXY = (wx, wz) => ({
      x: offsetX + (wx - minimapNormMeta.minX) * scale,
      y: offsetY + (wz - minimapNormMeta.minZ) * scale
    });

    // 밝은 바다 위에서도 검은 박스 배경 없이 깔끔하게 읽히도록 미세한 그림자 + 반투명 순백색 단일 라인!
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(6, 16, 28, 0.48)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1;

    ctx.beginPath();
    for (let i = 0; i < trackSamples.length; i += 3) {
      const m = toXY(trackSamples[i].pt.x, trackSamples[i].pt.z);
      if (i === 0) ctx.moveTo(m.x, m.y);
      else ctx.lineTo(m.x, m.y);
    }
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.stroke();

    // 출발점 심플 화이트 링
    const startS = trackSamples[Math.round(0.018 * (trackSamples.length - 1))];
    const finS = trackSamples[Math.round(0.954 * (trackSamples.length - 1))];
    const sPt = toXY(startS.pt.x, startS.pt.z);
    const fPt = toXY(finS.pt.x, finS.pt.z);

    ctx.beginPath();
    ctx.arc(sPt.x, sPt.y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();

    // 결승점 심플 화이트·골드 포인트 & 얇은 화이트 '결승' 라벨
    ctx.beginPath();
    ctx.arc(fPt.x, fPt.y, 5.8, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.font = '500 18px "Pretendard Variable", Pretendard, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fillText('결승', fPt.x, Math.max(16, fPt.y - 10));
    ctx.restore();
  }

  function buildAuthenticMulseomOceanCourse(THREE) {
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    if (app && app.world) {
      if (Array.isArray(app.world.kelpRibbons)) {
        app.world.kelpRibbons = app.world.kelpRibbons.filter(k => k && k.spaceId !== 'mulseom_rider');
      }
      if (Array.isArray(app.world.seaweeds)) {
        app.world.seaweeds = app.world.seaweeds.filter(s => s && s.spaceId !== 'mulseom_rider');
      }
    }

    // 메인 해변의 모래 알베도·범프 텍스처는 이미 RepeatWrapping(1,1) 상태이므로 불필요한 1024x1024 복제(약 11MB VRAM 중복) 없이 직접 공유!
    const sandAlbedo = (app && app.world && app.world._naturalSandAlbedoTex) ? app.world._naturalSandAlbedoTex : null;
    const sandBump = (app && app.world && app.world._naturalSandBumpTex) ? app.world._naturalSandBumpTex : null;

    // 1) 리본 절단선·원뿔 산 없이 바다 사방 끝까지 하나로 이어지는 무경계 연속 해저 모래 지형
    const cols = FLOOR_NX + 1;
    const rows = FLOOR_NZ + 1;
    const vertCount = cols * rows;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const colors = new Float32Array(vertCount * 3);
    const spanX = FLOOR_MAX_X - FLOOR_MIN_X;
    const spanZ = FLOOR_MAX_Z - FLOOR_MIN_Z;

    for (let iz = 0; iz <= FLOOR_NZ; iz++) {
      const wz = FLOOR_MIN_Z + (iz / FLOOR_NZ) * spanZ;
      for (let ix = 0; ix <= FLOOR_NX; ix++) {
        const wx = FLOOR_MIN_X + (ix / FLOOR_NX) * spanX;
        const idx = iz * cols + ix;
        const worldY = oceanFloorGridY ? oceanFloorGridY[idx] : OCEAN_FLOOR_BASE_Y;
        const minDist = oceanFloorGridDist ? oceanFloorGridDist[idx] : 60.0;
        const caveDark = oceanFloorGridCave ? oceanFloorGridCave[idx] : 0.0;
        const nearU = oceanFloorGridU ? oceanFloorGridU[idx] : 0.0;

        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = worldY;
        positions[idx * 3 + 2] = wz;

        // 월드 좌표 기반 연속 모래 결 (코너에서도 늘어짐·절단선 제로)
        uvs[idx * 2] = wx * 0.082;
        uvs[idx * 2 + 1] = wz * 0.082;

        // 1·2·5구간은 맑고 청량한 푸른 에메랄드 모래빛으로 통일하고, 3구간(유빙 얼음 모래)·4구간(심해 해구) 색감은 그대로 유지!
        const w3 = smoothstep(0.430, 0.480, nearU) * (1.0 - smoothstep(0.620, 0.670, nearU));
        const w1 = clamp(1.0 - w3, 0.0, 1.0);

        const roadR = 0.56 * w1 + 0.62 * w3;
        const roadG = 0.93 * w1 + 0.91 * w3;
        const roadB = 0.92 * w1 + 1.00 * w3;

        const bankR = 0.44 * w1 + 0.46 * w3;
        const bankG = 0.86 * w1 + 0.84 * w3;
        const bankB = 0.89 * w1 + 0.98 * w3;

        const channelWarmth = 1.0 - smoothstep(7.5, 22.0, minDist);
        const depthT = clamp((-9.5 - worldY) / 7.2, 0.0, 1.0);
        let r = roadR * channelWarmth + (bankR - depthT * 0.12) * (1.0 - channelWarmth);
        let g = roadG * channelWarmth + (bankG - depthT * 0.09) * (1.0 - channelWarmth);
        let b = roadB * channelWarmth + (bankB - depthT * 0.04) * (1.0 - channelWarmth);

        if (caveDark > 0.001) {
          r = r * (1.0 - caveDark * 0.74) + 0.05 * caveDark;
          g = g * (1.0 - caveDark * 0.68) + 0.15 * caveDark;
          b = b * (1.0 - caveDark * 0.48) + 0.31 * caveDark;
        }
        colors[idx * 3] = r;
        colors[idx * 3 + 1] = g;
        colors[idx * 3 + 2] = b;
      }
    }

    const indices = new Uint32Array(FLOOR_NX * FLOOR_NZ * 6);
    let ptr = 0;
    for (let iz = 0; iz < FLOOR_NZ; iz++) {
      for (let ix = 0; ix < FLOOR_NX; ix++) {
        const a = iz * cols + ix;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices[ptr++] = a;
        indices[ptr++] = c;
        indices[ptr++] = b;
        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = d;
      }
    }

    const seabedGeo = new THREE.BufferGeometry();
    seabedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    seabedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    seabedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    seabedGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    seabedGeo.computeVertexNormals();

    const seabedMat = new THREE.MeshStandardMaterial({
      map: sandAlbedo,
      bumpMap: sandBump,
      bumpScale: 0.022,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0
    });
    riderScene.add(new THREE.Mesh(seabedGeo, seabedMat));

    // 외곽 수평선 너머까지 격자 무늬 없이 매끄럽게 스며드는 원경 해저 모래 평원
    let farSandTex = null;
    if (sandAlbedo) {
      farSandTex = sandAlbedo.clone();
      farSandTex.repeat.set(52, 52);
      farSandTex.needsUpdate = true;
    }
    riderFarFloorMat = new THREE.MeshStandardMaterial({
      map: farSandTex,
      color: colDayFloor.clone(),
      roughness: 0.90,
      metalness: 0.0
    });
    const farOceanBed = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), riderFarFloorMat);
    farOceanBed.rotation.x = -Math.PI / 2;
    farOceanBed.position.set(0, OCEAN_FLOOR_BASE_Y - 0.03, -480);
    riderScene.add(farOceanBed);

    // 2) 월드 좌표 연속 보로노이 물결 윤슬 그물망 (모바일 GPU 대역폭·타일 메모리 과부하 방지를 위해 격자 최적화 및 모바일 단일 윤슬 패스 적용!)
    const isMobRider = isRiderMobileDevice();
    const cNx = isMobRider ? 60 : 76;
    const cNz = isMobRider ? 140 : 180;
    const cMinX = -216.0;
    const cMaxX = 216.0;
    const cMinZ = -1056.0;
    const cMaxZ = 96.0;
    const cCols = cNx + 1;
    const cVertCount = (cNx + 1) * (cNz + 1);
    const cPosArr = new Float32Array(cVertCount * 3);
    const cUvArr = new Float32Array(cVertCount * 2);
    const cColArr = new Float32Array(cVertCount * 3);
    const cIdxArr = new Uint32Array(cNx * cNz * 6);

    for (let iz = 0; iz <= cNz; iz++) {
      const wz = cMinZ + (iz / cNz) * (cMaxZ - cMinZ);
      const edgeZ = Math.min(wz - cMinZ, cMaxZ - wz);
      for (let ix = 0; ix <= cNx; ix++) {
        const wx = cMinX + (ix / cNx) * (cMaxX - cMinX);
        const edgeX = Math.min(wx - cMinX, cMaxX - wx);
        const meta = sampleRiderOceanFloorMeta(wx, wz);
        const vIdx = iz * cCols + ix;

        cPosArr[vIdx * 3] = wx;
        cPosArr[vIdx * 3 + 1] = meta.y + 0.11;
        cPosArr[vIdx * 3 + 2] = wz;
        cUvArr[vIdx * 2] = wx * 0.054;
        cUvArr[vIdx * 2 + 1] = wz * 0.054;

        // 얕은 산호 여울과 주로에선 맑게 빛나고, 깊은 바다·외곽으로 갈수록 칼자국 없이 서서히 페이드아웃
        const distAtten = 1.0 - smoothstep(16.0, 84.0, meta.dist) * 0.86;
        const shoalGlow = smoothstep(-14.8, -9.2, meta.y) * 0.38;
        const borderFade = smoothstep(0.0, 28.0, Math.min(edgeX, edgeZ));
        const caveDim = 1.0 - meta.cave * 0.62;
        const strength = clamp((distAtten + shoalGlow) * borderFade * caveDim, 0.0, 1.0);

        // 바닥 윤슬 그물망도 전 구간 맑고 투명한 푸른 물빛 윤슬로 통일!
        const cu = meta.u || 0.0;
        const cw3 = smoothstep(0.430, 0.480, cu) * (1.0 - smoothstep(0.620, 0.670, cu));
        const cw1 = clamp(1.0 - cw3, 0.0, 1.0);

        let cr = 0.76 * cw1 + 0.80 * cw3;
        let cg = 0.96 * cw1 + 0.95 * cw3;
        let cb = 1.00;
        if (meta.cave > 0.01) {
          cr = cr * (1.0 - meta.cave) + 0.48 * meta.cave;
          cg = cg * (1.0 - meta.cave) + 0.90 * meta.cave;
          cb = cb * (1.0 - meta.cave) + 1.00 * meta.cave;
        }

        cColArr[vIdx * 3] = strength * cr;
        cColArr[vIdx * 3 + 1] = strength * cg;
        cColArr[vIdx * 3 + 2] = strength * cb;
      }
    }
    let cPtr = 0;
    for (let iz = 0; iz < cNz; iz++) {
      for (let ix = 0; ix < cNx; ix++) {
        const a = iz * cCols + ix;
        const b = a + 1;
        const c = a + cCols;
        const d = c + 1;
        cIdxArr[cPtr++] = a;
        cIdxArr[cPtr++] = c;
        cIdxArr[cPtr++] = b;
        cIdxArr[cPtr++] = b;
        cIdxArr[cPtr++] = c;
        cIdxArr[cPtr++] = d;
      }
    }

    const causticGeo = new THREE.BufferGeometry();
    causticGeo.setAttribute('position', new THREE.BufferAttribute(cPosArr, 3));
    causticGeo.setAttribute('uv', new THREE.BufferAttribute(cUvArr, 2));
    causticGeo.setAttribute('color', new THREE.BufferAttribute(cColArr, 3));
    causticGeo.setIndex(new THREE.BufferAttribute(cIdxArr, 1));

    floorCausticMat1 = new THREE.MeshBasicMaterial({
      map: sharedCausticsTex1 || null,
      vertexColors: true,
      transparent: true,
      opacity: 0.31,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    riderScene.add(new THREE.Mesh(causticGeo, floorCausticMat1));

    if (sharedCausticsTex2 && !isMobRider) {
      floorCausticMat2 = new THREE.MeshBasicMaterial({
        map: sharedCausticsTex2,
        vertexColors: true,
        transparent: true,
        opacity: 0.20,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const cMesh2 = new THREE.Mesh(causticGeo, floorCausticMat2);
      cMesh2.position.y = 0.03;
      riderScene.add(cMesh2);
    }

    // 3) 인위적인 일렬 울타리·원뿔 산·조약돌 아치를 전면 걷어낸 [여백 있는 비대칭 자연 산호초 군락지 & 다층 해조류 여울]!
    const staticCoralGroup = new THREE.Group();
    const dynamicFloraGroup = new THREE.Group();
    riderScene.add(staticCoralGroup);
    riderScene.add(dynamicFloraGroup);
    oasisSchoolAnchors = [];

    const w = app && app.world;
    if (w) {
      const sampleCount = trackSamples.length - 1;
      const reefKnollGeo = (w._geos && (w._geos.naturalReefRock || w._geos.rockDodec)) || new THREE.DodecahedronGeometry(0.75, 2);
      const sandKnollMatCache = new Map();
      const getSandBlendedKnollMat = hex => {
        if (sandKnollMatCache.has(hex)) return sandKnollMatCache.get(hex);
        const m = new THREE.MeshStandardMaterial({
          map: sandAlbedo || w._liveRockTex || null,
          bumpMap: w._liveRockTex || sandBump || null,
          bumpScale: 0.03,
          color: new THREE.Color(hex),
          roughness: 0.88,
          metalness: 0.0
        });
        sandKnollMatCache.set(hex, m);
        return m;
      };

      const BU = window.Game && window.Game.BatchUtils;
      const CORAL_Z_SECTOR_COUNT = 8;
      const makeEmptySectorBuckets = () => Array.from({ length: CORAL_Z_SECTOR_COUNT }, () => []);
      const getRiderCoralSector = wz => clamp(Math.floor((wz + 1064) / 145), 0, CORAL_Z_SECTOR_COUNT - 1);
      riderCoralSectorEntries = Array.from({ length: CORAL_Z_SECTOR_COUNT }, () => {
        const g = new THREE.Group();
        staticCoralGroup.add(g);
        return { group: g, minZ: Infinity, maxZ: -Infinity, count: 0 };
      });
      const noteCoralSectorZ = (secIdx, wz) => {
        const s = riderCoralSectorEntries[secIdx];
        if (!s) return;
        if (wz < s.minZ) s.minZ = wz;
        if (wz > s.maxZ) s.maxZ = wz;
        s.count++;
      };
      const _instPos = new THREE.Vector3();
      const _instEuler = new THREE.Euler();
      const _instQuat = new THREE.Quaternion();
      const _instScale = new THREE.Vector3();
      const _instMat4 = new THREE.Matrix4();
      const pushMat4Elements = (dstArr, m4) => {
        const el = m4.elements;
        for (let k = 0; k < 16; k++) dstArr.push(el[k]);
      };

      // 회색 납작 돌판을 없애고, 모래 바닥과 같은 물빛 톤으로 낮고 부드럽게 파묻힌 산호모래 둔덕만 중심에 은은하게 형성 (구간별 InstancedMesh 배치로 정점 복제 0바이트!)
      const knollInstMap = new Map();
      const addSoftSandReefKnoll = (cx, cz, scale, rockHex, seed) => {
        const hexKey = rockHex || '#8adce6';
        const cy = sampleRiderOceanFloorY(cx, cz);
        let entry = knollInstMap.get(hexKey);
        if (!entry) {
          entry = { mat: getSandBlendedKnollMat(hexKey), buckets: makeEmptySectorBuckets() };
          knollInstMap.set(hexKey, entry);
        }
        _instPos.set(cx, cy - 0.16 * scale, cz);
        _instEuler.set(0.04 * Math.sin(seed), seed * 1.7, 0.04 * Math.cos(seed), 'XYZ');
        _instQuat.setFromEuler(_instEuler);
        _instScale.set(1.38 * scale, 0.28 * scale, 1.18 * scale);
        _instMat4.compose(_instPos, _instQuat, _instScale);
        const secIdx = getRiderCoralSector(cz);
        noteCoralSectorZ(secIdx, cz);
        pushMat4Elements(entry.buckets[secIdx], _instMat4);
      };

      // 수천 가닥의 잘피·대왕미역·감태를 개별 객체 대신 단 2개의 그래픽카드 셰이더 일괄 메쉬(드로우콜 2회, 연산 부하 0.00ms)로 초고속 생성!
      const gpuKelpSpots = [];
      const gpuSeagrassSpots = [];
      const staticProtoCache = new Map();
      const placeCachedStatic = (cacheKey, x, y, z, sc, rotY, buildAtOriginFn) => {
        let protoParts = staticProtoCache.get(cacheKey);
        if (!protoParts) {
          const holder = new THREE.Group();
          buildAtOriginFn(holder);
          if (BU && typeof BU.compactStaticGroup === 'function') {
            try {
              BU.compactStaticGroup(holder, {
                minBatchSize: 1,
                flattenSingle: true,
                allowUserData: true
              });
            } catch (e) {}
          }
          holder.updateMatrixWorld(true);
          protoParts = [];
          holder.traverse(ch => {
            if (ch && ch.isMesh && ch.visible !== false && ch.geometry && ch.material && !Array.isArray(ch.material)) {
              let g = ch.geometry;
              if (ch.parent !== holder && BU && typeof BU.bakeGeometry === 'function' && typeof BU.mergeBakedParts === 'function') {
                const bp = BU.bakeGeometry(g, ch.matrixWorld);
                const mg = bp ? BU.mergeBakedParts([bp]) : null;
                if (mg) g = mg;
              }
              protoParts.push({
                geo: g,
                mat: ch.material,
                renderOrder: ch.renderOrder || 0,
                buckets: makeEmptySectorBuckets()
              });
            }
          });
          staticProtoCache.set(cacheKey, protoParts);
        }
        if (!protoParts || protoParts.length === 0) return;
        _instPos.set(x, y, z);
        _instEuler.set(0, rotY || 0, 0, 'XYZ');
        _instQuat.setFromEuler(_instEuler);
        _instScale.set(sc, sc, sc);
        _instMat4.compose(_instPos, _instQuat, _instScale);
        const secBucket = getRiderCoralSector(z);
        noteCoralSectorZ(secBucket, z);
        for (let pIdx = 0; pIdx < protoParts.length; pIdx++) {
          pushMat4Elements(protoParts[pIdx].buckets[secBucket], _instMat4);
        }
      };

      // 정적 병합(staticCoralGroup) 위주로 드로우콜을 극소화하고, 살랑이는 연산호·부채산호는 엄선된 포인트에만 배치해 60프레임 완벽 고정!
      const spawnOrganicReefOasis = (cx, cz, fam, archetype, oasisScale, seed, allowDynamicAccent, secId = 1) => {
        const yAt = (px, pz) => sampleRiderOceanFloorY(px, pz);
        const baseRot = seed * 2.39996;
        const offX = (r, ang) => cx + Math.cos(baseRot + ang) * r * oasisScale;
        const offZ = (r, ang) => cz + Math.sin(baseRot + ang) * r * oasisScale;
        const famKey = `${fam.main}|${fam.sub}|${fam.accent}`;

        if (archetype === 0) {
          // [군락 0] 부채산호 & 사슴뿔 가지산호 & 산호꽃·잘피 화단
          addSoftSandReefKnoll(cx, cz, 0.92 * oasisScale, fam.rock, seed);
          if (allowDynamicAccent && typeof w._createSeaFan === 'function') {
            w._createSeaFan(cx, yAt(cx, cz) + 0.08, cz, fam.main, 1.38 * oasisScale, baseRot + 0.4, dynamicFloraGroup, 'mulseom_rider', 'none');
          } else if (typeof w._createStaghornThicket === 'function') {
            placeCachedStatic(`staghorn:${fam.main}:${fam.accent}`, cx, yAt(cx, cz), cz, 1.28 * oasisScale, baseRot, grp => {
              w._createStaghornThicket(0, 0, 0, fam.main, fam.accent, 1.0, grp, 'none');
            });
          }
          const x1 = offX(1.12, 1.15), z1 = offZ(1.12, 1.15);
          if (typeof w._createStaghornThicket === 'function') {
            placeCachedStatic(`staghorn:${fam.sub}:${fam.accent}`, x1, yAt(x1, z1), z1, 1.14 * oasisScale, baseRot + 0.6, grp => {
              w._createStaghornThicket(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x2 = offX(1.04, -1.35), z2 = offZ(1.04, -1.35);
          if (typeof w._createCoralFlowerbedPatch === 'function') {
            placeCachedStatic(`flowerbed:${fam.accent}:${fam.sub}`, x2, yAt(x2, z2), z2, 0.96 * oasisScale, baseRot + 1.1, grp => {
              w._createCoralFlowerbedPatch(0, 0, 0, fam.accent, fam.sub, 1.0, grp, 'none');
            });
          }
          const x3 = offX(1.38, 2.75), z3 = offZ(1.38, 2.75);
          gpuSeagrassSpots.push({ x: x3, y: yAt(x3, z3), z: z3, sc: 1.05 * oasisScale, secId, seed: seed + 3 });
        } else if (archetype === 1) {
          // [군락 1] 제주 연산호 부케 & 파이프 산호 & 꽃산호 화단
          if (allowDynamicAccent && typeof w._createJejuSoftCoralBouquet === 'function') {
            w._createJejuSoftCoralBouquet(cx, yAt(cx, cz), cz, fam.main, fam.sub, 1.32 * oasisScale, dynamicFloraGroup, 'mulseom_rider', 'none');
          } else if (typeof w._createTubeCoral === 'function') {
            placeCachedStatic(`tube:${fam.main}`, cx, yAt(cx, cz), cz, 1.18 * oasisScale, baseRot, grp => {
              w._createTubeCoral(0, 0, 0, fam.main, 1.0, grp, 'none');
            });
          }
          const x1 = offX(1.14, 0.95), z1 = offZ(1.14, 0.95);
          if (typeof w._createCoralFlowerbedPatch === 'function') {
            placeCachedStatic(`flowerbed:${fam.sub}:${fam.accent}`, x1, yAt(x1, z1), z1, 1.04 * oasisScale, baseRot + 0.7, grp => {
              w._createCoralFlowerbedPatch(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x2 = offX(1.10, -1.65), z2 = offZ(1.10, -1.65);
          if (typeof w._createTubeCoral === 'function') {
            placeCachedStatic(`tube:${fam.accent}`, x2, yAt(x2, z2), z2, 1.02 * oasisScale, baseRot - 0.8, grp => {
              w._createTubeCoral(0, 0, 0, fam.accent, 1.0, grp, 'none');
            });
          }
          const x3 = offX(1.35, 2.40), z3 = offZ(1.35, 2.40);
          gpuSeagrassSpots.push({ x: x3, y: yAt(x3, z3), z: z3, sc: 1.12 * oasisScale, secId, seed: seed + 7 });
        } else if (archetype === 2) {
          // [군락 2] 나선 장미 엽상 산호 & 가지산호 & 잘피 초원
          addSoftSandReefKnoll(cx, cz, 0.88 * oasisScale, fam.rock, seed + 1.1);
          if (typeof w._createDreamCrystalLotusGarden === 'function') {
            placeCachedStatic(`lotus:${famKey}`, cx, yAt(cx, cz), cz, 1.24 * oasisScale, baseRot, grp => {
              w._createDreamCrystalLotusGarden(0, 0, 0, fam.main, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x1 = offX(1.22, 1.30), z1 = offZ(1.22, 1.30);
          if (typeof w._createStaghornThicket === 'function') {
            placeCachedStatic(`staghorn:${fam.sub}:${fam.accent}`, x1, yAt(x1, z1), z1, 1.08 * oasisScale, baseRot + 0.9, grp => {
              w._createStaghornThicket(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x2 = offX(1.32, -1.15), z2 = offZ(1.32, -1.15);
          gpuSeagrassSpots.push({ x: x2, y: yAt(x2, z2), z: z2, sc: 1.18 * oasisScale, secId, seed: seed + 11 });
        } else if (archetype === 3) {
          // [군락 3] 다층 대왕 미역·감태 수풀 여울 & 산호 포인트
          gpuKelpSpots.push({ x: cx, y: yAt(cx, cz), z: cz, sc: (1.25 + riderHash01(seed * 3.1) * 0.45) * oasisScale, isDeep: false, secId, seed });
          const kx = offX(1.18, 1.05), kz = offZ(1.18, 1.05);
          gpuSeagrassSpots.push({ x: kx, y: yAt(kx, kz), z: kz, sc: 1.18 * oasisScale, secId, seed: seed + 5 });
          const sx = offX(1.28, -1.45), sz = offZ(1.28, -1.45);
          if (typeof w._createCoralFlowerbedPatch === 'function') {
            placeCachedStatic(`flowerbed:${fam.main}:${fam.sub}`, sx, yAt(sx, sz), sz, 1.14 * oasisScale, baseRot + 0.4, grp => {
              w._createCoralFlowerbedPatch(0, 0, 0, fam.main, fam.sub, 1.0, grp, 'none');
            });
          }
        } else if (archetype === 4) {
          // [군락 4] 방사형 가시산호 덤불 & 파이프·가지산호 모래톱
          if (typeof w._createSpinyUrchinCoralBush === 'function') {
            placeCachedStatic(`urchin:${fam.sub}`, cx, yAt(cx, cz), cz, 1.14 * oasisScale, baseRot, grp => {
              w._createSpinyUrchinCoralBush(0, 0, 0, fam.sub, '#ffffff', 1.0, grp, 'none');
            });
          }
          const x1 = offX(1.14, 1.45), z1 = offZ(1.14, 1.45);
          if (allowDynamicAccent && typeof w._createSeaFan === 'function') {
            w._createSeaFan(x1, yAt(x1, z1) + 0.06, z1, fam.main, 1.28 * oasisScale, baseRot - 0.5, dynamicFloraGroup, 'mulseom_rider', 'none');
          } else if (typeof w._createTubeCoral === 'function') {
            placeCachedStatic(`tube:${fam.main}`, x1, yAt(x1, z1), z1, 1.08 * oasisScale, baseRot - 0.5, grp => {
              w._createTubeCoral(0, 0, 0, fam.main, 1.0, grp, 'none');
            });
          }
          const x2 = offX(1.08, -1.25), z2 = offZ(1.08, -1.25);
          if (typeof w._createStaghornThicket === 'function') {
            placeCachedStatic(`staghorn:${fam.main}:${fam.accent}`, x2, yAt(x2, z2), z2, 1.08 * oasisScale, baseRot + 0.3, grp => {
              w._createStaghornThicket(0, 0, 0, fam.main, fam.accent, 1.0, grp, 'none');
            });
          }
        } else {
          // [군락 5] 심해 해구 생체발광 엽상·가지 화원 & 심해 발광 해초
          if (typeof w._createDreamCrystalLotusGarden === 'function') {
            placeCachedStatic(`lotus:${famKey}`, cx, yAt(cx, cz), cz, 1.26 * oasisScale, baseRot, grp => {
              w._createDreamCrystalLotusGarden(0, 0, 0, fam.main, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x1 = offX(1.22, 1.10), z1 = offZ(1.22, 1.10);
          if (allowDynamicAccent && typeof w._createJejuSoftCoralBouquet === 'function') {
            w._createJejuSoftCoralBouquet(x1, yAt(x1, z1), z1, fam.sub, fam.accent, 1.28 * oasisScale, dynamicFloraGroup, 'mulseom_rider', 'none');
          } else if (typeof w._createStaghornThicket === 'function') {
            placeCachedStatic(`staghorn:${fam.sub}:${fam.accent}`, x1, yAt(x1, z1), z1, 1.20 * oasisScale, baseRot + 1.1, grp => {
              w._createStaghornThicket(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
            });
          }
          const x2 = offX(1.38, -1.40), z2 = offZ(1.38, -1.40);
          gpuKelpSpots.push({ x: x2, y: yAt(x2, z2), z: z2, sc: 1.05 * oasisScale, isDeep: true, secId: 4, seed: seed + 19 });
        }
      };

      // (3-A) 길가 아기자기한 자연 해저 조약돌·별가사리 갯바위·판석 바위굴 & 구간별 입체 지형 랜드마크 공용 자원
      const pebbleRoundGeo = (w._geos && w._geos.pebbleSphere) || new THREE.DodecahedronGeometry(0.38, 1);
      const boulderOrgGeo = (w._geos && (w._geos.naturalReefRock || w._geos.rockDodec)) || new THREE.DodecahedronGeometry(0.75, 2);

      // 구간별 자연석 재질 4종 (1·5구간 물빛 석회암, 2구간 노을 사암, 3구간 빙하 서리석, 4구간 심해 현무암)
      const makeBiomeStoneMat = (hex, rough = 0.84, flat = false, emHex = null, emInt = 0.0) => new THREE.MeshStandardMaterial({
        map: w._liveRockTex || sandAlbedo || null,
        bumpMap: w._liveRockTex || null,
        bumpScale: 0.035,
        color: new THREE.Color(hex),
        emissive: emHex ? new THREE.Color(emHex) : new THREE.Color(0x000000),
        emissiveIntensity: emInt,
        roughness: rough,
        metalness: 0.02,
        flatShading: flat
      });

      const stoneMatsBySec = {
        1: [makeBiomeStoneMat('#76c4d4', 0.84), makeBiomeStoneMat('#92dbe4', 0.82)],
        2: [makeBiomeStoneMat('#84c8d6', 0.83), makeBiomeStoneMat('#a4dfe8', 0.80)],
        3: [makeBiomeStoneMat('#9ad8f5', 0.55, true, '#0284c7', 0.10), makeBiomeStoneMat('#e0f4ff', 0.42, true, '#38bdf8', 0.08)],
        4: [makeBiomeStoneMat('#2b4a69', 0.88, false, '#0ea5e9', 0.06), makeBiomeStoneMat('#3b6084', 0.85)],
        5: [makeBiomeStoneMat('#7ec6d6', 0.82), makeBiomeStoneMat('#9ee0ea', 0.80)]
      };

      // 2구간 고대 수중 유적 대리석 기둥 재질 & 3구간 북극 수정 청빙 절벽 재질
      const ancientMarbleMat = makeBiomeStoneMat('#dcebef', 0.74);
      const ancientMossStoneMat = makeBiomeStoneMat('#7fb8c6', 0.82);

      let glacierTex = null;
      if (window.Game.createBakedTexture) {
        glacierTex = window.Game.createBakedTexture(256, 256, (ctx, tw, th) => {
          const vg = ctx.createLinearGradient(0, 0, 0, th);
          vg.addColorStop(0.00, '#ffffff');
          vg.addColorStop(0.24, '#bae6fd');
          vg.addColorStop(0.56, '#38bdf8');
          vg.addColorStop(1.00, '#0369a1');
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, tw, th);
          for (let x = 10; x < tw; x += 20) {
            ctx.strokeStyle = (x % 40 === 10) ? 'rgba(240,252,255,0.38)' : 'rgba(2,132,199,0.26)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + ((x % 3) - 1) * 7, th);
            ctx.stroke();
          }
        });
      }
      const glacierCrystalMat = new THREE.MeshStandardMaterial({
        color: 0xe6f8ff,
        map: glacierTex,
        emissive: new THREE.Color('#0ea5e9'),
        emissiveIntensity: 0.16,
        roughness: 0.20,
        metalness: 0.06,
        flatShading: true
      });
      const glacierSnowCapMat = new THREE.MeshStandardMaterial({
        color: 0xf8fdff,
        emissive: new THREE.Color('#7dd3fc'),
        emissiveIntensity: 0.12,
        roughness: 0.34,
        metalness: 0.02
      });

      // ① 물길 가장자리를 따라 자연스럽게 모래에 반쯤 파묻힌 크고 작은 조약돌 무더기 (프로토타입 캐싱으로 부하 0!)
      const placePebbleCluster = (cx, cz, secId, sc, seed) => {
        const variant = Math.floor(riderHash01(seed * 5.7) * 4) % 4;
        const cy = sampleRiderOceanFloorY(cx, cz);
        placeCachedStatic(`pebbles:${secId}:${variant}`, cx, cy, cz, sc, seed * 1.9, grp => {
          const mats = stoneMatsBySec[secId] || stoneMatsBySec[1];
          const layouts = [
            // 중형 둥근 모래돌 1개 + 작은 아기 조약돌 4개 옹기종기 배치
            [[0, 0.10, 0, 1.35, 0.72, 1.15, 0], [0.56, 0.05, 0.28, 0.68, 0.42, 0.58, 1], [-0.48, 0.04, 0.34, 0.54, 0.36, 0.50, 0], [0.22, 0.03, -0.46, 0.44, 0.30, 0.40, 1], [-0.36, 0.03, -0.32, 0.36, 0.26, 0.34, 1]],
            [[0, 0.12, 0, 1.52, 0.82, 1.24, 1], [-0.62, 0.06, 0.20, 0.78, 0.48, 0.66, 0], [0.52, 0.04, -0.26, 0.58, 0.36, 0.52, 1], [0.18, 0.03, 0.52, 0.42, 0.28, 0.38, 0]],
            [[0, 0.08, 0, 1.12, 0.60, 0.98, 0], [0.46, 0.06, 0.18, 0.82, 0.48, 0.72, 1], [-0.40, 0.04, -0.28, 0.52, 0.34, 0.46, 1], [0.06, 0.03, 0.48, 0.38, 0.25, 0.36, 0], [0.68, 0.02, -0.18, 0.32, 0.22, 0.30, 0]],
            [[0, 0.11, 0, 1.28, 0.76, 1.18, 1], [-0.52, 0.05, -0.16, 0.72, 0.44, 0.64, 0], [0.44, 0.04, 0.36, 0.54, 0.34, 0.48, 0], [-0.14, 0.03, 0.46, 0.40, 0.26, 0.38, 1]]
          ][variant];
          for (let k = 0; k < layouts.length; k++) {
            const [lx, ly, lz, sx, sy, sz, mIdx] = layouts[k];
            const m = new THREE.Mesh(k === 0 ? boulderOrgGeo : pebbleRoundGeo, mats[mIdx % mats.length]);
            m.position.set(lx, ly - 0.06, lz);
            m.scale.set(sx, sy, sz);
            m.rotation.set((k - 1) * 0.14, k * 1.3 + variant, (k % 2 ? 0.12 : -0.12));
            grp.add(m);
          }
        });
      };

      // ② 납작 판석 바위가 맞물린 아늑한 해저 바위틈 은신처 (길가 비탈 디테일 강화)
      const placeRockSlabShelter = (cx, cz, yaw, secId, sc) => {
        const cy = sampleRiderOceanFloorY(cx, cz);
        placeCachedStatic(`shelter:${secId}`, cx, cy, cz, sc, yaw, grp => {
          const mats = stoneMatsBySec[secId] || stoneMatsBySec[1];
          const leftB = new THREE.Mesh(boulderOrgGeo, mats[0]);
          leftB.scale.set(1.45, 0.92, 1.35);
          leftB.position.set(-0.62, 0.14, 0);
          grp.add(leftB);

          const rightB = new THREE.Mesh(boulderOrgGeo, mats[1]);
          rightB.scale.set(1.38, 0.86, 1.28);
          rightB.position.set(0.62, 0.12, 0.06);
          grp.add(rightB);

          const roof = new THREE.Mesh(boulderOrgGeo, mats[1]);
          roof.scale.set(2.25, 0.52, 1.62);
          roof.position.set(0, 0.62, -0.05);
          roof.rotation.set(0.08, 0.22, -0.05);
          grp.add(roof);

          const frontPeb = new THREE.Mesh(pebbleRoundGeo, mats[0]);
          frontPeb.scale.set(0.85, 0.45, 0.72);
          frontPeb.position.set(-1.15, 0.04, 0.58);
          grp.add(frontPeb);
        });
      };

      // (3-A1) 끊김 없이 풍성하게 이어지는 『구간별 5테마 · 조약돌 & 삼단 연속 산호 화단길』
      const totalGardenSteps = isMobRider ? 96 : 138;
      const secPalettes = {
        1: [REEF_FAMILIES[0], REEF_FAMILIES[1], REEF_FAMILIES[5]],
        2: [REEF_FAMILIES[1], REEF_FAMILIES[4], REEF_FAMILIES[2], REEF_FAMILIES[5]],
        3: [REEF_FAMILIES[4], REEF_FAMILIES[1]],
        4: DEEP_CAVE_FAMILIES,
        5: [REEF_FAMILIES[1], REEF_FAMILIES[0], REEF_FAMILIES[4], REEF_FAMILIES[2]]
      };

      for (let i = 0; i < totalGardenSteps; i++) {
        const uBase = 0.020 + (i / totalGardenSteps) * 0.922;
        const sIdx = clamp(Math.round(uBase * sampleCount), 0, sampleCount);
        const smp = trackSamples[sIdx];
        side.crossVectors(smp.horizTan, up).normalize();

        const secId = uBase < 0.14 ? 1
          : (uBase < 0.46 ? 2
            : (uBase < 0.65 ? 3
              : (uBase < 0.84 ? 4 : 5)));
        const palList = secPalettes[secId];

        for (const sSign of [-1, 1]) {
          const seed = i * 2 + (sSign > 0 ? 1 : 0) + 17;
          const h1 = riderHash01(seed * 13.7);
          const h2 = riderHash01(seed * 29.3);
          const h3 = riderHash01(seed * 47.1);
          const isLoopInner = (secId === 2 && uBase >= 0.165 && uBase <= 0.425 && sSign < 0);
          const fam = palList[Math.floor((i * 0.35 + (sSign > 0 ? 0 : 1.5) + h3 * 0.6)) % palList.length];
          const yAt = (px, pz) => sampleRiderOceanFloorY(px, pz);

          try {
            // [0단 · 물길 테두리 아기자기한 자연 조약돌 무더기 & 별가사리 갯바위 (8.85m ~ 10.65m)]
            const pebLat = sSign * (8.90 + h2 * 1.55);
            const pebAlong = (h1 - 0.5) * 3.2;
            const px0 = smp.pt.x + side.x * pebLat + smp.horizTan.x * pebAlong;
            const pz0 = smp.pt.z + side.z * pebLat + smp.horizTan.z * pebAlong;
            registerBoundaryCylinder(px0, pz0, 0.88, sIdx);

            if (i % 4 === (sSign > 0 ? 1 : 3) && typeof w._createSeabedRockAndStarfishOasis === 'function') {
              const starVariant = seed % 3;
              placeCachedStatic(`starRock:${secId}:${starVariant}`, px0, yAt(px0, pz0), pz0, 0.96 + h3 * 0.28, seed * 1.1, grp => {
                w._createSeabedRockAndStarfishOasis(0, 0, 0, fam, 1.0, starVariant + secId * 3, grp, 'mulseom_rider');
              });
            } else {
              placePebbleCluster(px0, pz0, secId, 0.78 + h3 * 0.42, seed);
            }

            // [1단 · 물길 테두리 수변 프릴 화단 (9.65m ~ 11.15m)]
            const edgeLat = sSign * (9.70 + h1 * 1.40);
            const edgeAlong = (h2 - 0.5) * 2.4 + 1.6;
            const ex = smp.pt.x + side.x * edgeLat + smp.horizTan.x * edgeAlong;
            const ez = smp.pt.z + side.z * edgeLat + smp.horizTan.z * edgeAlong;
            const ey = yAt(ex, ez);

            if (i % 2 === 0) {
              gpuSeagrassSpots.push({ x: ex, y: ey, z: ez, sc: 1.16 + h1 * 0.28, secId, seed });
            } else if (i % 8 === 1 && typeof w._createSoftAnemoneCluster === 'function') {
              w._createSoftAnemoneCluster(ex, ey, ez, fam.main, fam.accent, 1.14 + h2 * 0.20, dynamicFloraGroup, 'mulseom_rider', 'none');
            } else if (typeof w._createCoralFlowerbedPatch === 'function') {
              placeCachedStatic(`flowerbed:${fam.sub}:${fam.accent}`, ex, ey, ez, 1.20 + h1 * 0.24, seed * 1.3, grp => {
                w._createCoralFlowerbedPatch(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
              });
            }

            // 간헐적 판석 바위굴 은신처 (길가 비탈 무게감 부여)
            if (!isLoopInner && i % 9 === (sSign > 0 ? 2 : 6)) {
              const shLat = sSign * (12.6 + h3 * 2.2);
              const shX = smp.pt.x + side.x * shLat - smp.horizTan.x * 1.8;
              const shZ = smp.pt.z + side.z * shLat - smp.horizTan.z * 1.8;
              const faceYaw = Math.atan2(-side.x * sSign, -side.z * sSign);
              placeRockSlabShelter(shX, shZ, faceYaw, secId, 0.92 + h1 * 0.24);
            }

            // [2단 · 풍성한 주연 산호 꽃담 (11.4m ~ 14.6m)]
            const midLatMag = isLoopInner ? (11.5 + h2 * 2.0) : (11.5 + h2 * 3.1);
            const midLat = sSign * midLatMag;
            const midAlong = (h1 - 0.5) * 2.6;
            const mx = smp.pt.x + side.x * midLat + smp.horizTan.x * midAlong;
            const mz = smp.pt.z + side.z * midLat + smp.horizTan.z * midAlong;

            let midArch = 0;
            if (secId === 1) midArch = h3 < 0.45 ? 1 : (h3 < 0.80 ? 2 : 0);
            else if (secId === 2) midArch = isLoopInner ? (h3 < 0.55 ? 1 : 2) : (h3 < 0.42 ? 0 : (h3 < 0.76 ? 2 : 4));
            else if (secId === 3) midArch = h3 < 0.72 ? 3 : 4;
            else if (secId === 4) midArch = h3 < 0.72 ? 5 : 0;
            else midArch = h3 < 0.45 ? 2 : (h3 < 0.80 ? 1 : 0);

            const midScale = isLoopInner ? (1.00 + h1 * 0.20) : (1.22 + h1 * 0.32);
            const allowDyn = (i % 5 === (sSign > 0 ? 0 : 2));
            spawnOrganicReefOasis(mx, mz, fam, midArch, midScale, seed + 200, allowDyn, secId);

            if (!isLoopInner && i % 5 === 0 && oasisSchoolAnchors.length < 24) {
              oasisSchoolAnchors.push({ x: mx, z: mz, y: yAt(mx, mz) });
            }

            if (((secId === 5 && i % 4 === 0) || (secId !== 5 && i % 12 === 0)) && typeof w._createReefBubbleVentStream === 'function') {
              w._createReefBubbleVentStream(mx - side.x * sSign * 0.6, yAt(mx, mz) + 0.22, mz - side.z * sSign * 0.6, 1.15, dynamicFloraGroup, 'mulseom_rider');
            }

            // [3단 · 양옆 모래 언덕 능선 수직 배경 미역·산호 숲 (15.5m ~ 21.8m)]
            if (!isLoopInner && i % 2 === 0) {
              const ridgeLat = sSign * (15.6 + h3 * 5.8);
              const ridgeAlong = (h2 - 0.5) * 3.4;
              const rx = smp.pt.x + side.x * ridgeLat + smp.horizTan.x * ridgeAlong;
              const rz = smp.pt.z + side.z * ridgeLat + smp.horizTan.z * ridgeAlong;
              const ry = yAt(rx, rz);

              const kelpSc = secId === 3 ? (1.52 + h2 * 0.55) : (1.12 + h2 * 0.40);
              gpuKelpSpots.push({ x: rx, y: ry, z: rz, sc: kelpSc, isDeep: secId === 4, secId, seed: seed + 77 });

              if (i % 6 === 0 && typeof w._createSeaFan === 'function') {
                w._createSeaFan(rx - side.x * sSign * 1.1, ry + 0.12, rz - side.z * sSign * 1.1, fam.main, 1.85 + h3 * 0.45, seed * 0.9, dynamicFloraGroup, 'mulseom_rider', 'none');
              } else if (typeof w._createStaghornThicket === 'function') {
                const sx2 = rx + smp.horizTan.x * 1.25;
                const sz2 = rz + smp.horizTan.z * 1.25;
                placeCachedStatic(`staghorn:${fam.sub}:${fam.accent}`, sx2, yAt(sx2, sz2), sz2, 1.52 + h1 * 0.34, seed * 0.7, grp => {
                  w._createStaghornThicket(0, 0, 0, fam.sub, fam.accent, 1.0, grp, 'none');
                });
              }
            }
          } catch (e) {}
        }
      }

      // (3-A3) 정면 파란 공백을 가득 메우는 『다섯 구간별 시그니처 입체 지형 랜드마크』 (원뿔 산·구슬 아치 배제, 정적 캐시 병합으로 무렉!)
      try {
        // [랜드마크 1 · 1구간 & 5구간]: 다단 계단형 산호석 해저 절벽 테라스 (출발 직후 정면 수평선 좌우를 자연 암반 단구로 풍성하게 감쌈!)
        const placeSteppedReefBluff = (uSpot, latSigned, sc, secKey) => {
          const bPt = trackCurve.getPointAt(uSpot);
          const bTan = trackCurve.getTangentAt(uSpot);
          bTan.y = 0;
          bTan.normalize();
          side.crossVectors(bTan, up).normalize();
          const bx = bPt.x + side.x * latSigned;
          const bz = bPt.z + side.z * latSigned;
          const by = sampleRiderOceanFloorY(bx, bz);
          const yaw = Math.atan2(-side.x * Math.sign(latSigned), -side.z * Math.sign(latSigned));

          placeCachedStatic(`bluff:${secKey}`, bx, by, bz, sc, yaw, grp => {
            const mats = stoneMatsBySec[secKey] || stoneMatsBySec[1];
            const tiers = [
              { x: 0.0, y: 1.0, z: 0.0, sx: 5.4, sy: 2.4, sz: 4.2, m: 0 },
              { x: -0.6, y: 2.9, z: -0.7, sx: 4.2, sy: 2.3, sz: 3.4, m: 1 },
              { x: 0.5, y: 4.6, z: -1.3, sx: 3.1, sy: 2.1, sz: 2.6, m: 0 },
              { x: 2.8, y: 1.5, z: 0.5, sx: 3.2, sy: 1.8, sz: 2.8, m: 1 }
            ];
            for (let t = 0; t < tiers.length; t++) {
              const tr = tiers[t];
              const rock = new THREE.Mesh(boulderOrgGeo, mats[tr.m]);
              rock.position.set(tr.x, tr.y - 0.5, tr.z);
              rock.scale.set(tr.sx, tr.sy, tr.sz);
              rock.rotation.y = t * 0.8;
              grp.add(rock);
            }
            const famB = secKey === 4 ? DEEP_CAVE_FAMILIES[0] : (secKey === 5 ? REEF_FAMILIES[1] : REEF_FAMILIES[1]);
            if (typeof w._createDreamCrystalLotusGarden === 'function') {
              w._createDreamCrystalLotusGarden(-0.4, 3.8, -0.5, famB.main, famB.sub, famB.accent, 1.45, grp, 'none');
            }
            if (typeof w._createStaghornThicket === 'function') {
              w._createStaghornThicket(0.5, 5.4, -1.2, famB.sub, famB.accent, 1.55, grp, 'none');
            }
          });
          gpuKelpSpots.push({ x: bx - side.x * Math.sign(latSigned) * 2.2, y: by + 1.2, z: bz, sc: 1.55 * sc, isDeep: secKey === 4, secId: secKey, seed: Math.round(uSpot * 900) });
        };

        const sec1Bluffs = [
          [0.044, -19.5, 1.15], [0.052, 20.5, 1.22],
          [0.084, -21.0, 1.28], [0.094, 19.2, 1.18],
          [0.122, -18.8, 1.20], [0.130, 21.5, 1.25]
        ];
        for (let b = 0; b < sec1Bluffs.length; b++) {
          placeSteppedReefBluff(sec1Bluffs[b][0], sec1Bluffs[b][1], sec1Bluffs[b][2], 1);
        }

        // [랜드마크 2 · 2구간 노을 라군]: 고대 수중 아틀란티스 석조 기둥 회랑 & 상인방 유적
        const colShaftGeo = new THREE.CylinderGeometry(0.56, 0.66, 6.2, 12);
        const colBaseGeo = new THREE.BoxGeometry(1.75, 0.65, 1.75);
        const colCapGeo = new THREE.BoxGeometry(1.68, 0.52, 1.68);
        const colBeamGeo = new THREE.BoxGeometry(5.6, 0.72, 1.38);

        for (let rIdx = 0; rIdx < 11; rIdx++) {
          const uRuins = 0.156 + (rIdx / 10) * 0.286;
          const rPt = trackCurve.getPointAt(uRuins);
          const rTan = trackCurve.getTangentAt(uRuins);
          rTan.y = 0;
          rTan.normalize();
          side.crossVectors(rTan, up).normalize();
          // 바깥쪽 코너 능선을 따라 웅장한 수중 열주 회랑이 시야 상단까지 이어짐!
          const latR = 14.2 + (rIdx % 3) * 2.4;
          const rx = rPt.x + side.x * latR;
          const rz = rPt.z + side.z * latR;
          const ry = sampleRiderOceanFloorY(rx, rz);
          const colYaw = Math.atan2(rTan.x, rTan.z);
          const isPairedGate = (rIdx % 2 === 0);

          placeCachedStatic(isPairedGate ? 'ruinColPair' : 'ruinColSingle', rx, ry, rz, 1.05 + (rIdx % 2) * 0.16, colYaw, grp => {
            const buildPillar = (oz, hMul) => {
              const base = new THREE.Mesh(colBaseGeo, ancientMossStoneMat);
              base.position.set(0, 0.22, oz);
              grp.add(base);

              const shaft = new THREE.Mesh(colShaftGeo, ancientMarbleMat);
              shaft.scale.set(1, hMul, 1);
              shaft.position.set(0, 0.52 + 3.1 * hMul, oz);
              grp.add(shaft);

              if (hMul > 0.85) {
                const cap = new THREE.Mesh(colCapGeo, ancientMarbleMat);
                cap.position.set(0, 0.52 + 6.2 * hMul + 0.22, oz);
                grp.add(cap);
              }
            };

            if (isPairedGate) {
              buildPillar(-2.1, 1.05);
              buildPillar(2.1, 1.05);
              const beam = new THREE.Mesh(colBeamGeo, ancientMarbleMat);
              beam.position.set(0, 7.38, 0);
              beam.rotation.z = 0.02;
              grp.add(beam);
              if (typeof w._createDreamCrystalLotusGarden === 'function') {
                const f2 = REEF_FAMILIES[1];
                w._createDreamCrystalLotusGarden(0, 7.75, 0, f2.main, f2.sub, f2.accent, 1.25, grp, 'none');
              }
            } else {
              buildPillar(0, 0.68);
              const rubble = new THREE.Mesh(boulderOrgGeo, ancientMossStoneMat);
              rubble.scale.set(1.6, 0.75, 1.4);
              rubble.position.set(0.8, 0.25, 1.4);
              grp.add(rubble);
            }
          });
        }

        // [랜드마크 3 · 3구간 유빙 협곡]: 북극 반투명 수정 유빙(빙하 절벽) 군도 (수평선 위로 시원하게 솟은 청빙 협곡!)
        const iceBlockGeo = new THREE.DodecahedronGeometry(1.0, 1);
        for (let gIdx = 0; gIdx < 16; gIdx++) {
          const uIce = 0.466 + (gIdx / 15) * 0.174;
          const iPt = trackCurve.getPointAt(uIce);
          const iTan = trackCurve.getTangentAt(uIce);
          iTan.y = 0;
          iTan.normalize();
          side.crossVectors(iTan, up).normalize();
          const sSign = (gIdx % 2 === 0) ? 1 : -1;
          const latI = sSign * (15.2 + (gIdx % 3) * 3.6);
          const ix = iPt.x + side.x * latI;
          const iz = iPt.z + side.z * latI;
          const iy = sampleRiderOceanFloorY(ix, iz);
          const iceVariant = gIdx % 3;

          placeCachedStatic(`glacierBerg:${iceVariant}`, ix, iy, iz, 1.08 + (gIdx % 3) * 0.22, gIdx * 1.15, grp => {
            const mainH = 7.8 + iceVariant * 2.1;
            const mainW = 3.8 + iceVariant * 0.7;
            const core = new THREE.Mesh(iceBlockGeo, glacierCrystalMat);
            core.scale.set(mainW, mainH * 0.58, mainW * 0.88);
            core.position.set(0, mainH * 0.38, 0);
            core.rotation.set(0.08, iceVariant * 0.7, -0.06);
            grp.add(core);

            const shoulder = new THREE.Mesh(iceBlockGeo, glacierCrystalMat);
            shoulder.scale.set(mainW * 0.74, mainH * 0.38, mainW * 0.70);
            shoulder.position.set(mainW * 0.62, mainH * 0.24, 0.8);
            shoulder.rotation.set(-0.10, 1.1, 0.12);
            grp.add(shoulder);

            // 상단 설원 눈처마 선반
            const snowShelf = new THREE.Mesh(iceBlockGeo, glacierSnowCapMat);
            snowShelf.scale.set(mainW * 0.78, 0.75, mainW * 0.72);
            snowShelf.position.set(0, mainH * 0.78, 0);
            grp.add(snowShelf);
          });
        }

        // [랜드마크 4 · 4구간 심해 해구]: 심해 현무암 다단 협곡 암벽 & 발광 산호 선반
        const sec4Bluffs = [
          [0.668, -18.5, 1.25], [0.686, 19.5, 1.30],
          [0.715, -19.2, 1.32], [0.768, -18.8, 1.26],
          [0.795, 19.0, 1.28], [0.822, -18.2, 1.20]
        ];
        for (let b = 0; b < sec4Bluffs.length; b++) {
          placeSteppedReefBluff(sec4Bluffs[b][0], sec4Bluffs[b][1], sec4Bluffs[b][2], 4);
        }

        // [랜드마크 5 · 5구간 벚꽃 진주 결승길]: 진주 산호 테라스 & 수중 석상 환영 열주
        const sec5Bluffs = [
          [0.858, -18.5, 1.18], [0.866, 18.8, 1.20],
          [0.896, -19.2, 1.22], [0.904, 19.2, 1.22]
        ];
        for (let b = 0; b < sec5Bluffs.length; b++) {
          placeSteppedReefBluff(sec5Bluffs[b][0], sec5Bluffs[b][1], sec5Bluffs[b][2], 5);
        }
        if (w.underwaterBubbleSpring && w.underwaterBubbleSpring.monumentWrap) {
          for (const uMon of [0.876, 0.912]) {
            const mPt = trackCurve.getPointAt(uMon);
            const mTan = trackCurve.getTangentAt(uMon);
            mTan.y = 0;
            mTan.normalize();
            side.crossVectors(mTan, up).normalize();
            for (const sSign of [-1, 1]) {
              const mx = mPt.x + side.x * (sSign * 11.4);
              const mz = mPt.z + side.z * (sSign * 11.4);
              const my = sampleRiderOceanFloorY(mx, mz);
              const mon = stripLightsFromClone(w.underwaterBubbleSpring.monumentWrap.clone(true));
              mon.position.set(mx, my, mz);
              mon.scale.setScalar(1.16);
              mon.lookAt(mPt.x, my + 1.4, mPt.z);
              staticCoralGroup.add(mon);
            }
          }
        }
      } catch (e) {}

      // (3-A2) 그래픽카드 정점 셰이더 기반 일괄 해조류·대왕 미역숲 빌드 (드로우콜 단 2회, 프레임 드랍 제로!)
      buildBatchedGpuKelpAndSeagrass(THREE, gpuKelpSpots, gpuSeagrassSpots);

      // (3-B) 2구간 원형 회전 루프 중앙(-30, -316) [천연 모래톱 산호 여울 & 수중 분수 성소]
      try {
        const loopCenterX = -30.0;
        const loopCenterZ = -316.0;
        const centerY = sampleRiderOceanFloorY(loopCenterX, loopCenterZ);

        if (w.underwaterBubbleSpring && w.underwaterBubbleSpring.monumentWrap) {
          const centerMonument = stripLightsFromClone(w.underwaterBubbleSpring.monumentWrap.clone(true));
          centerMonument.position.set(loopCenterX, centerY - 0.08, loopCenterZ);
          centerMonument.scale.setScalar(2.45);
          staticCoralGroup.add(centerMonument);
        }

        const shoalClusters = [
          { ang: 0.35, r: 8.8, arch: 2, famIdx: 0, sc: 1.18 },
          { ang: 1.48, r: 11.4, arch: 1, famIdx: 1, sc: 1.12 },
          { ang: 2.62, r: 9.6, arch: 0, famIdx: 2, sc: 1.20 },
          { ang: 3.85, r: 12.8, arch: 3, famIdx: 4, sc: 1.08 },
          { ang: 5.05, r: 10.2, arch: 1, famIdx: 3, sc: 1.15 }
        ];
        for (let c = 0; c < shoalClusters.length; c++) {
          const scCfg = shoalClusters[c];
          const ix = loopCenterX + Math.cos(scCfg.ang) * scCfg.r;
          const iz = loopCenterZ + Math.sin(scCfg.ang) * scCfg.r;
          const fam = REEF_FAMILIES[scCfg.famIdx % REEF_FAMILIES.length];
          spawnOrganicReefOasis(ix, iz, fam, scCfg.arch, scCfg.sc, 900 + c * 17, false, 2);
        }
      } catch (e) {}

      // (3-C) 4구간 심해 침몰 대범선 (진입 시 심해 맵 전체 생성을 동기로 기다리지 않도록 비동기 지연 배치!)
      {
        const shipSpotU = 0.735;
        const sPt = trackCurve.getPointAt(shipSpotU);
        const sTan = trackCurve.getTangentAt(shipSpotU);
        sTan.y = 0;
        sTan.normalize();
        side.crossVectors(sTan, up).normalize();
        spawnOrganicReefOasis(sPt.x + side.x * 12.6, sPt.z + side.z * 12.6, DEEP_CAVE_FAMILIES[0], 5, 1.12, 1201, false);
        spawnOrganicReefOasis(sPt.x - side.x * 13.4, sPt.z - side.z * 13.4, DEEP_CAVE_FAMILIES[2], 5, 1.08, 1209, false);

        const buildLightweightRiderSunkenGalleon = () => {
          const shipGrp = new THREE.Group();
          const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x2c3e54, roughness: 0.90, metalness: 0.04 });
          const woodDeckMat = new THREE.MeshStandardMaterial({ color: 0x3b526b, roughness: 0.86, metalness: 0.04 });
          const sailTatterMat = new THREE.MeshStandardMaterial({
            color: 0x7fb8d4,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.14,
            roughness: 0.84,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.76
          });
          const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

          const hullGeo = new THREE.CylinderGeometry(1.45, 0.92, 8.6, 10, 1, false);
          const hull = new THREE.Mesh(hullGeo, woodDarkMat);
          hull.rotation.x = Math.PI * 0.5;
          hull.scale.set(1.18, 1.0, 0.76);
          hull.position.y = 1.05;
          shipGrp.add(hull);

          const sternCabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.45, 2.4), woodDeckMat);
          sternCabin.position.set(0, 1.95, -2.75);
          shipGrp.add(sternCabin);

          const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 3.6, 7), woodDeckMat);
          bowsprit.rotation.x = Math.PI * 0.36;
          bowsprit.position.set(0, 1.85, 5.15);
          shipGrp.add(bowsprit);

          const mastCfg = [
            { z: 1.65, h: 6.4, tiltZ: 0.08, yardW: 3.8, sailH: 2.5 },
            { z: -0.85, h: 7.4, tiltZ: -0.11, yardW: 4.3, sailH: 2.9 }
          ];
          for (let m = 0; m < mastCfg.length; m++) {
            const mc = mastCfg[m];
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.17, mc.h, 8), woodDeckMat);
            mast.position.set(0, 1.4 + mc.h * 0.5, mc.z);
            mast.rotation.z = mc.tiltZ;
            shipGrp.add(mast);

            const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, mc.yardW, 7), woodDarkMat);
            yard.rotation.z = Math.PI * 0.5 + mc.tiltZ;
            yard.position.set(0, 1.5 + mc.h * 0.72, mc.z);
            shipGrp.add(yard);

            const sail = new THREE.Mesh(new THREE.PlaneGeometry(mc.yardW * 0.86, mc.sailH, 4, 3), sailTatterMat);
            sail.position.set(0, 1.5 + mc.h * 0.72 - mc.sailH * 0.48, mc.z + 0.12);
            sail.rotation.y = m === 0 ? 0.12 : -0.10;
            shipGrp.add(sail);
          }

          const lanternGeo = new THREE.SphereGeometry(0.20, 8, 8);
          const l1 = new THREE.Mesh(lanternGeo, lanternGlowMat);
          l1.position.set(0, 2.85, -3.95);
          const l2 = new THREE.Mesh(lanternGeo, lanternGlowMat);
          l2.position.set(0, 2.35, 3.85);
          shipGrp.add(l1, l2);

          return shipGrp;
        };

        const placeSunkenShipClone = () => {
          if (sunkenShipPlaced || !riderScene || !trackCurve) return;
          try {
            // 주의: w.ensureAbyssRealmBuilt()를 호출하면 심해 안식처 전체 월드(수십 MB)가 메인 씬에 영구 생성되어 모바일 튕김을 유발하므로 절대 호출하지 않음!
            sunkenShipPlaced = true;
            const pPt = trackCurve.getPointAt(shipSpotU);
            const pTan = trackCurve.getTangentAt(shipSpotU);
            pTan.y = 0;
            pTan.normalize();
            const pSide = new THREE.Vector3().crossVectors(pTan, up).normalize();
            const shipLat = 19.2;
            const shipX = pPt.x + pSide.x * shipLat;
            const shipZ = pPt.z + pSide.z * shipLat;
            const shipFloorY = sampleRiderOceanFloorY(shipX, shipZ);

            const shipObj = (w.sunkenShip && w.sunkenShip.group)
              ? stripLightsFromClone(w.sunkenShip.group.clone(true))
              : buildLightweightRiderSunkenGalleon();
            shipObj.position.set(shipX, shipFloorY + 0.38, shipZ);
            shipObj.rotation.set(0.05, Math.atan2(pTan.x, pTan.z) + 0.62, -0.08);
            shipObj.scale.setScalar(2.05);
            shipObj.visible = true;
            riderScene.add(shipObj);
          } catch (e) {}
        };
        placeSunkenShipClone();
      }

      // 심해 구간 은은한 발광 플랑크톤 (과하지 않게 소량만 배치)
      const pkCount = 40;
      const pkPos = new Float32Array(pkCount * 3);
      const pkCol = new Float32Array(pkCount * 3);
      const cPalette = [new THREE.Color('#38bdf8'), new THREE.Color('#5eead4'), new THREE.Color('#a5b4fc'), new THREE.Color('#bae6fd')];
      for (let p = 0; p < pkCount; p++) {
        const uPk = 0.65 + (p / pkCount) * 0.19;
        const pCenter = trackCurve.getPointAt(uPk);
        const pTan = trackCurve.getTangentAt(uPk);
        pTan.y = 0;
        pTan.normalize();
        side.crossVectors(pTan, up).normalize();
        const lat = ((p * 17) % 29 - 14) * 1.1;
        pkPos[p * 3] = pCenter.x + side.x * lat;
        pkPos[p * 3 + 1] = pCenter.y - 2.0 + (p % 7) * 0.85;
        pkPos[p * 3 + 2] = pCenter.z + side.z * lat;
        const c = cPalette[p % cPalette.length];
        pkCol[p * 3] = c.r;
        pkCol[p * 3 + 1] = c.g;
        pkCol[p * 3 + 2] = c.b;
      }
      const pkGeo = new THREE.BufferGeometry();
      pkGeo.setAttribute('position', new THREE.BufferAttribute(pkPos, 3));
      pkGeo.setAttribute('color', new THREE.BufferAttribute(pkCol, 3));
      caveBioPlankton = new THREE.Points(
        pkGeo,
        new THREE.PointsMaterial({
          size: 0.16,
          map: sharedBubbleTex || null,
          vertexColors: true,
          transparent: true,
          opacity: 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      riderScene.add(caveBioPlankton);

      // 메인 해변(world.js) 전역 배열에 라이더 해초가 남아 메인 해변 프레임을 떨어뜨리지 않도록 즉시 분리 추출!
      if (Array.isArray(w.kelpRibbons)) {
        riderKelpEntries = w.kelpRibbons.filter(k => k && k.spaceId === 'mulseom_rider');
        w.kelpRibbons = w.kelpRibbons.filter(k => !k || k.spaceId !== 'mulseom_rider');
      } else {
        riderKelpEntries = [];
      }
      if (Array.isArray(w.seaweeds)) {
        riderSwayEntries = w.seaweeds.filter(s => s && s.spaceId === 'mulseom_rider');
        w.seaweeds = w.seaweeds.filter(s => !s || s.spaceId !== 'mulseom_rider');
      } else {
        riderSwayEntries = [];
      }

      // 단독 기념비 등 staticCoralGroup에 직접 추가된 소수 정적 메쉬만 먼저 병합한 뒤, 프로토타입 기반 산호·암석·유적·빙하는 8구간별 InstancedMesh로 꽂아 정점 메모리 95% 절감 + 안개 너머 구간 자동 컬링!
      if (BU && typeof BU.compactStaticGroup === 'function') {
        try {
          const skipSectorGroups = new Set(riderCoralSectorEntries.map(s => s.group));
          BU.compactStaticGroup(staticCoralGroup, {
            sectorSize: 84,
            minBatchSize: 1,
            flattenSingle: true,
            freezeStatic: true,
            skipSubtreeSet: skipSectorGroups
          });
        } catch (e) {}
      }

      const mountBucketInstancedMeshes = (geo, mat, renderOrder, buckets) => {
        if (!geo || !mat || !buckets) return;
        let mountedCount = 0;
        for (let b = 0; b < buckets.length; b++) {
          const flat = buckets[b];
          const instCount = (flat.length / 16) | 0;
          if (instCount <= 0) continue;
          const im = new THREE.InstancedMesh(geo, mat, instCount);
          im.instanceMatrix.array.set(flat);
          im.instanceMatrix.needsUpdate = true;
          if (renderOrder) im.renderOrder = renderOrder;
          im.matrixAutoUpdate = false;
          im.updateMatrix();
          im.frustumCulled = false;
          const secEntry = riderCoralSectorEntries[b];
          (secEntry ? secEntry.group : staticCoralGroup).add(im);
          mountedCount += instCount;
          buckets[b] = null;
        }
        if (mountedCount === 0 && geo !== reefKnollGeo && !(geo.userData && geo.userData.sharedResource)) {
          try { geo.dispose(); } catch (e) {}
        }
      };

      knollInstMap.forEach(entry => {
        mountBucketInstancedMeshes(reefKnollGeo, entry.mat, 0, entry.buckets);
      });
      knollInstMap.clear();

      staticProtoCache.forEach(protoParts => {
        for (let pIdx = 0; pIdx < protoParts.length; pIdx++) {
          const part = protoParts[pIdx];
          mountBucketInstancedMeshes(part.geo, part.mat, part.renderOrder, part.buckets);
        }
      });
      staticProtoCache.clear();
    }
  }

  // 수천 장의 잘피와 대왕 미역을 단 2개의 정적 버퍼 + 그래픽카드 물결 셰이더로 처리 (전 구간 자연 에메랄드 해조류 + 4구간 심해 발광 해조류!)
  function buildBatchedGpuKelpAndSeagrass(THREE, kelpSpots, seagrassSpots) {
    const secToBiomeCode = secId => (secId === 4 ? 2.0 : 0.0);

    // 1) 구간별 색조 조화 잘피 풀밭 일괄 메쉬
    if (seagrassSpots && seagrassSpots.length > 0) {
      const gPos = [];
      const gUv = [];
      const gPhase = [];
      const gBiome = [];
      const gIdx = [];
      let vCur = 0;
      const segY = 4;

      for (let s = 0; s < seagrassSpots.length; s++) {
        const sp = seagrassSpots[s];
        const bCode = secToBiomeCode(sp.secId);
        const bladeCnt = 7;
        for (let b = 0; b < bladeCnt; b++) {
          const ang = b * 2.39996 + sp.seed * 0.7;
          const rad = Math.sqrt((b + 0.35) / bladeCnt) * 0.92 * sp.sc;
          const bx = sp.x + Math.cos(ang) * rad;
          const bz = sp.z + Math.sin(ang) * rad;
          const by = sp.y - 0.05;
          const hBlade = (0.68 + ((s + b) % 4) * 0.22) * sp.sc;
          const yaw = ang + 0.5;
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const ph = (sp.seed * 0.9 + b * 1.1) % 6.283;

          for (let iy = 0; iy <= segY; iy++) {
            const ty = iy / segY;
            const halfW = 0.052 * (1.0 - ty * 0.85) * sp.sc;
            const curveOut = ty * ty * 0.16 * sp.sc;
            const py = by + ty * hBlade;
            const cx = bx + cosY * curveOut;
            const cz = bz + sinY * curveOut;

            gPos.push(cx - sinY * halfW, py, cz + cosY * halfW);
            gUv.push(0.0, ty);
            gPhase.push(ph);
            gBiome.push(bCode);

            gPos.push(cx + sinY * halfW, py, cz - cosY * halfW);
            gUv.push(1.0, ty);
            gPhase.push(ph);
            gBiome.push(bCode);
          }
          for (let iy = 0; iy < segY; iy++) {
            const r0 = vCur + iy * 2;
            gIdx.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
          }
          vCur += (segY + 1) * 2;
        }
      }

      const grassGeo = new THREE.BufferGeometry();
      grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      grassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
      grassGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(gPhase, 1));
      grassGeo.setAttribute('aBiome', new THREE.Float32BufferAttribute(gBiome, 1));
      grassGeo.setIndex(gIdx);

      const grassMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: angelRingTimeUniform,
          uFogColor: { value: colCurBg },
          uFogNear: riderGpuFloraFogNearUniform,
          uFogFar: riderGpuFloraFogFarUniform
        },
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime;
          attribute float aPhase;
          attribute float aBiome;
          varying vec2 vUv;
          varying float vBiome;
          varying float vFogDepth;
          void main() {
            vUv = uv;
            vBiome = aBiome;
            vec3 pos = position;
            float bend = uv.y * uv.y;
            pos.x += sin(uTime * 1.9 + aPhase + pos.z * 0.12) * 0.16 * bend;
            pos.z += cos(uTime * 1.5 + aPhase * 1.3 + pos.x * 0.12) * 0.12 * bend;
            vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
            vFogDepth = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uFogColor;
          uniform float uFogNear;
          uniform float uFogFar;
          varying vec2 vUv;
          varying float vBiome;
          varying float vFogDepth;
          void main() {
            vec3 rootCol = vec3(0.12, 0.62, 0.48);
            vec3 tipCol  = vec3(0.46, 0.93, 0.72);
            if (vBiome > 2.5) {
              // 5구간 벚꽃 분홍 해초
              rootCol = vec3(0.78, 0.36, 0.56);
              tipCol  = vec3(0.99, 0.74, 0.88);
            } else if (vBiome > 1.5) {
              // 4구간 심해 청록 해초
              rootCol = vec3(0.08, 0.32, 0.48);
              tipCol  = vec3(0.38, 0.84, 0.95);
            } else if (vBiome > 0.5) {
              // 2구간 노을 코랄·살구 해초
              rootCol = vec3(0.74, 0.35, 0.42);
              tipCol  = vec3(0.99, 0.70, 0.52);
            }
            vec3 col = mix(rootCol, tipCol, smoothstep(0.0, 1.0, vUv.y));
            float fogF = smoothstep(uFogNear, uFogFar, vFogDepth);
            col = mix(col, uFogColor, fogF);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      riderScene.add(new THREE.Mesh(grassGeo, grassMat));
    }

    // 2) 다층 물결 대왕 미역·해조 숲 일괄 메쉬
    if (kelpSpots && kelpSpots.length > 0) {
      const kPos = [];
      const kUv = [];
      const kPhase = [];
      const kBiome = [];
      const kIdx = [];
      let vCur = 0;
      const segY = 9;
      const tierRatios = [1.0, 0.64, 0.40];

      for (let s = 0; s < kelpSpots.length; s++) {
        const sp = kelpSpots[s];
        const bCode = sp.isDeep ? 2.0 : secToBiomeCode(sp.secId);
        for (let b = 0; b < 3; b++) {
          const bAng = b * 2.15 + sp.seed * 0.6;
          const dist = b === 0 ? 0.0 : (0.48 + b * 0.22) * sp.sc;
          const ox = sp.x + Math.cos(bAng) * dist;
          const oz = sp.z + Math.sin(bAng) * dist;
          const oy = sampleRiderOceanFloorY(ox, oz) - 0.08;
          const bladeH = (2.85 + ((s + b) % 4) * 0.55) * sp.sc * tierRatios[b];
          const yaw = bAng + 0.4;
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const ph = (sp.seed * 0.85 + b * 1.35) % 6.283;

          for (let iy = 0; iy <= segY; iy++) {
            const ty = iy / segY;
            const halfW = (0.21 * (1.0 - ty * 0.72)) * (0.82 + 0.26 * Math.sin(ty * Math.PI * 5.0 + b)) * Math.min(1.35, sp.sc);
            const twist = ty * 0.95;
            const wx = cosY * Math.cos(twist) - sinY * Math.sin(twist);
            const wz = sinY * Math.cos(twist) + cosY * Math.sin(twist);
            const py = oy + ty * bladeH;
            const arch = Math.sin(ty * Math.PI * 0.75) * 0.22;

            kPos.push(ox + cosY * arch - wx * halfW, py, oz + sinY * arch - wz * halfW);
            kUv.push(0.0, ty);
            kPhase.push(ph);
            kBiome.push(bCode);

            kPos.push(ox + cosY * arch + wx * halfW, py, oz + sinY * arch + wz * halfW);
            kUv.push(1.0, ty);
            kPhase.push(ph);
            kBiome.push(bCode);
          }
          for (let iy = 0; iy < segY; iy++) {
            const r0 = vCur + iy * 2;
            kIdx.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
          }
          vCur += (segY + 1) * 2;
        }
      }

      const kelpGeo = new THREE.BufferGeometry();
      kelpGeo.setAttribute('position', new THREE.Float32BufferAttribute(kPos, 3));
      kelpGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kUv, 2));
      kelpGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(kPhase, 1));
      kelpGeo.setAttribute('aBiome', new THREE.Float32BufferAttribute(kBiome, 1));
      kelpGeo.setIndex(kIdx);

      const kelpMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: angelRingTimeUniform,
          uFogColor: { value: colCurBg },
          uFogNear: riderGpuFloraFogNearUniform,
          uFogFar: riderGpuFloraFogFarUniform
        },
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime;
          attribute float aPhase;
          attribute float aBiome;
          varying vec2 vUv;
          varying float vBiome;
          varying float vFogDepth;
          void main() {
            vUv = uv;
            vBiome = aBiome;
            vec3 pos = position;
            float swayWeight = pow(uv.y, 1.35);
            pos.x += sin(pos.y * 0.95 - uTime * 1.55 + aPhase) * 0.34 * swayWeight;
            pos.z += cos(pos.y * 0.82 - uTime * 1.25 + aPhase * 1.3) * 0.26 * swayWeight;
            vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
            vFogDepth = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uFogColor;
          uniform float uFogNear;
          uniform float uFogFar;
          varying vec2 vUv;
          varying float vBiome;
          varying float vFogDepth;
          void main() {
            vec3 rCol = vec3(0.08, 0.46, 0.40);
            vec3 mCol = vec3(0.16, 0.72, 0.56);
            vec3 tCol = vec3(0.46, 0.92, 0.74);

            if (vBiome > 2.5) {
              // 5구간 벚꽃 리본 해조류
              rCol = vec3(0.68, 0.28, 0.48);
              mCol = vec3(0.92, 0.52, 0.74);
              tCol = vec3(1.00, 0.80, 0.90);
            } else if (vBiome > 1.5) {
              // 4구간 심해 발광 해조류
              rCol = vec3(0.05, 0.24, 0.38);
              mCol = vec3(0.14, 0.58, 0.76);
              tCol = vec3(0.45, 0.88, 0.96);
            } else if (vBiome > 0.5) {
              // 2구간 노을 코랄·호박빛 해조류
              rCol = vec3(0.62, 0.26, 0.36);
              mCol = vec3(0.90, 0.48, 0.44);
              tCol = vec3(1.00, 0.76, 0.54);
            }

            vec3 col = mix(rCol, mCol, smoothstep(0.0, 0.55, vUv.y));
            col = mix(col, tCol, smoothstep(0.45, 1.0, vUv.y));

            float edgeDist = abs(vUv.x - 0.5) * 2.0;
            float midrib = (1.0 - smoothstep(0.0, 0.22, edgeDist)) * 0.16;
            col += tCol * midrib;

            float fogF = smoothstep(uFogNear, uFogFar, vFogDepth);
            col = mix(col, uFogColor, fogF);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      riderScene.add(new THREE.Mesh(kelpGeo, kelpMat));
    }
  }

  // ---------------------------------------------------------------------------
  // [핵심 재미 & 고품질 비주얼] 벨루가·돌고래 공기 물고리(엔젤링) 유체 굴절 셰이더 & 통과 가속 시스템
  // ---------------------------------------------------------------------------
  const ANGEL_RING_COURSE_LAYOUT = [
    // 1구간 · 윤슬 산호 화원: 첫 마중 엔젤링 + 완만한 대각 상승 3연속 리듬 엔젤링!
    { u: 0.052, lat: 0.0, yOff: 0.15 },
    { u: 0.088, lat: -1.6, yOff: 0.05 },
    { u: 0.105, lat: 0.0, yOff: 0.42 },
    { u: 0.122, lat: 1.6, yOff: 0.78 },

    // 2구간 · 수중 분수 원형 산호섬: 인코스 레코드라인 가이드 & 코너 탈출 엔젤링!
    { u: 0.182, lat: -2.8, yOff: 0.18 },
    { u: 0.246, lat: -3.2, yOff: 0.35 },
    { u: 0.312, lat: -2.6, yOff: 0.20 },
    { u: 0.378, lat: 1.8, yOff: 0.25 },
    { u: 0.426, lat: 0.0, yOff: 0.15 },

    // 3구간 · 대왕 미역 숲과 고래 하늘길: 고래상어가 보이는 중상층으로 안내하는 3연속 엔젤링 + 직선 스퍼트!
    { u: 0.482, lat: -1.2, yOff: 0.20 },
    { u: 0.502, lat: 0.0, yOff: 0.68 },
    { u: 0.522, lat: 1.2, yOff: 1.05 },
    { u: 0.578, lat: -0.8, yOff: 0.30 },
    { u: 0.602, lat: 0.8, yOff: 0.30 },

    // 4구간 · 심해 발광 해구와 침몰 대범선: 심해 물속에서 영롱하게 빛나는 진주·청록 엔젤링!
    { u: 0.668, lat: 1.5, yOff: 0.25 },
    { u: 0.732, lat: -1.8, yOff: 0.45 },
    { u: 0.796, lat: -1.2, yOff: 0.30 },

    // 5구간 · 에메랄드 상승 해류 결승길: 결승 아치 직전 최고속 피날레 3연속 엔젤링!
    { u: 0.868, lat: -1.2, yOff: 0.20 },
    { u: 0.892, lat: 0.0, yOff: 0.52 },
    { u: 0.916, lat: 1.2, yOff: 0.80 }
  ];

  function createAngelRingShaderMaterial(THREE, phaseVal, opacityInit = 1.0) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: angelRingTimeUniform,
        uPhase: { value: phaseVal || 0 },
        uOpacityMul: { value: opacityInit }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;
        varying float vTheta;

        void main() {
          vUv = uv;
          float theta = atan(position.y, position.x);
          vTheta = theta;
          vec2 radialDir = normalize(position.xy + vec2(0.00001));

          // 살아 숨 쉬는 수중 공기 고리 특유의 말랑하고 유려한 유체 물결 일렁임
          float rippleR = sin(theta * 3.0 + uTime * 2.7 + uPhase) * 0.055
                        + cos(theta * 5.0 - uTime * 2.1 + uPhase * 1.3) * 0.028;
          float rippleZ = sin(theta * 2.0 - uTime * 2.3 + uPhase) * 0.062
                        + cos(theta * 4.0 + uTime * 1.8) * 0.024;
          float breathe = 1.0 + sin(theta * 3.0 - uTime * 4.1 + uPhase) * 0.065;

          vec2 ringCenter = radialDir * 2.12;
          vec3 tubeOffset = vec3(position.xy - ringCenter, position.z) * breathe;
          vec3 displaced = vec3(ringCenter + radialDir * rippleR, rippleZ) + tubeOffset;

          vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uOpacityMul;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;
        varying float vTheta;

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 N = normalize(vWorldNormal);
          float ndv = abs(dot(N, V));

          // 1) 속은 바다가 비치는 투명 공기막, 안팎 가장자리는 은백·빙하빛 이중 프레넬 림!
          float fresnelSoft = pow(1.0 - ndv, 1.60);
          float fresnelSharp = pow(1.0 - ndv, 3.75);

          // 2) 도넛 단면을 안쪽에서 바깥쪽으로 빠르게 말아 도는 실제 공기 와류(Poloidal Vortex) 실결!
          float poloidalSpin = vUv.y * 18.84955 - uTime * 9.6 + vTheta * 3.0 + uPhase;
          float airStreak1 = smoothstep(0.36, 0.98, 0.5 + 0.5 * sin(poloidalSpin));
          float airStreak2 = smoothstep(0.56, 1.00, 0.5 + 0.5 * cos(poloidalSpin * 1.65 + vTheta * 2.0));
          float vortexSheen = (airStreak1 * 0.28 + airStreak2 * 0.24) * (0.35 + 0.65 * fresnelSoft);

          // 3) 바다 위 햇살 정반사 다이아몬드 하이라이트
          vec3 sunDir = normalize(vec3(0.22, 0.92, 0.32));
          vec3 H = normalize(sunDir + V);
          float spec = pow(max(0.0, dot(N, H)), 28.0);
          float specTight = pow(max(0.0, dot(N, H)), 92.0);
          float topCrown = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

          // 4) 공기방울 막 표면의 맑고 은은한 진주·에메랄드 프리즘 윤기
          float prismT = fract(vTheta * 0.31831 + vUv.y * 0.8 - uTime * 0.20);
          vec3 prismTint = mix(
            vec3(0.68, 0.96, 1.00),
            mix(vec3(0.76, 0.99, 0.94), vec3(0.97, 0.91, 1.00), smoothstep(0.28, 0.78, prismT)),
            0.42
          );

          vec3 coreAqua = mix(vec3(0.50, 0.90, 0.99), vec3(0.88, 0.99, 1.00), topCrown);
          vec3 col = mix(coreAqua, prismTint, fresnelSoft * 0.66);
          col = mix(col, vec3(0.98, 1.00, 1.00), clamp(fresnelSharp * 0.88 + vortexSheen * 0.74, 0.0, 1.0));
          col += vec3(1.0, 1.0, 1.0) * (spec * 0.56 + specTight * 0.88);

          float alpha = 0.13 + fresnelSoft * 0.45 + fresnelSharp * 0.36 + vortexSheen * 0.22 + spec * 0.42;
          alpha = clamp(alpha, 0.0, 0.96) * uOpacityMul;

          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  function buildAngelBubbleRings(THREE) {
    angelRingsGroup = new THREE.Group();
    riderScene.add(angelRingsGroup);
    angelRings = [];

    sharedAngelTorusGeo = new THREE.TorusGeometry(2.12, 0.215, 28, 76);
    sharedAngelHaloGeo = new THREE.PlaneGeometry(6.55, 6.55);

    // 물고리 둘레에서 보글보글 반짝이며 맴도는 20개의 은빛 유리 미세 공기방울 크라운 지오메트리
    const crownCount = 20;
    const crownPos = new Float32Array(crownCount * 3);
    for (let c = 0; c < crownCount; c++) {
      const a = (c / crownCount) * Math.PI * 2;
      const rr = 2.14 + ((c % 3) - 1) * 0.16;
      crownPos[c * 3] = Math.cos(a) * rr;
      crownPos[c * 3 + 1] = Math.sin(a) * rr + (Math.sin(a) > 0 ? 0.10 : 0.0);
      crownPos[c * 3 + 2] = ((c % 2) === 0 ? 1 : -1) * 0.12;
    }
    const crownGeo = new THREE.BufferGeometry();
    crownGeo.setAttribute('position', new THREE.BufferAttribute(crownPos, 3));

    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    for (let i = 0; i < ANGEL_RING_COURSE_LAYOUT.length; i++) {
      const cfg = ANGEL_RING_COURSE_LAYOUT[i];
      const pt = trackCurve.getPointAt(cfg.u);
      const tan = trackCurve.getTangentAt(cfg.u).normalize();
      const hTan = new THREE.Vector3(tan.x, 0, tan.z).normalize();
      side.crossVectors(hTan, up).normalize();

      const floorY = computeSeabedWorldY(pt.y, cfg.lat, cfg.u);
      const wx = pt.x + side.x * cfg.lat;
      const wz = pt.z + side.z * cfg.lat;
      const wy = clamp(pt.y + (cfg.yOff || 0), floorY + 2.35, pt.y + 8.5);

      const grp = new THREE.Group();
      grp.position.set(wx, wy, wz);
      grp.lookAt(wx + tan.x, wy + tan.y * 0.55, wz + tan.z);

      const phaseVal = i * 1.47;
      const torusMat = createAngelRingShaderMaterial(THREE, phaseVal, 1.0);
      const torusMesh = new THREE.Mesh(sharedAngelTorusGeo, torusMat);
      grp.add(torusMesh);

      const haloMat = new THREE.MeshBasicMaterial({
        map: sharedAngelHaloTex || null,
        color: 0xe0fafe,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const haloMesh = new THREE.Mesh(sharedAngelHaloGeo, haloMat);
      grp.add(haloMesh);

      const crownMat = new THREE.PointsMaterial({
        size: 0.24,
        map: sharedGlassBubbleTex || sharedBubbleTex || null,
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const crownPts = new THREE.Points(crownGeo, crownMat);
      grp.add(crownPts);

      angelRingsGroup.add(grp);
      angelRings.push({
        group: grp,
        torusMat,
        haloMat,
        crownPts,
        crownMat,
        basePos: new THREE.Vector3(wx, wy, wz),
        normal: tan.clone().normalize(),
        u: cfg.u,
        phase: phaseVal,
        passed: false,
        burstTimer: 0
      });
    }
  }

  function resetAngelBubbleRings() {
    for (let i = 0; i < angelRings.length; i++) {
      const ar = angelRings[i];
      ar.passed = false;
      ar.burstTimer = 0;
      ar.group.scale.setScalar(1.0);
      ar.group.position.copy(ar.basePos);
      ar.torusMat.uniforms.uOpacityMul.value = 1.0;
      ar.haloMat.opacity = 0.42;
      ar.crownMat.opacity = 0.85;
      ar.group.visible = true;
    }
  }

  function spawnAngelRingBurstBubbles(centerPos, ringNormal) {
    if (!riderScene || !window.THREE || riderBubblePool.length === 0) return;
    const THREE = window.THREE;
    if (!burstVecUp) {
      burstVecUp = new THREE.Vector3(0, 1, 0);
      burstVecRight = new THREE.Vector3();
      burstVecRealUp = new THREE.Vector3();
    }
    burstVecUp.set(0, 1, 0);
    burstVecRight.crossVectors(ringNormal, burstVecUp);
    if (burstVecRight.lengthSq() < 0.001) burstVecRight.set(1, 0, 0);
    burstVecRight.normalize();
    burstVecRealUp.crossVectors(burstVecRight, ringNormal).normalize();

    const texMap = sharedGlassBubbleTex || sharedBubbleTex || null;
    const count = 18;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const rad = 1.85 + Math.random() * 0.45;
      const sz = 0.18 + Math.random() * 0.18;

      const rx = burstVecRight.x * Math.cos(ang) + burstVecRealUp.x * Math.sin(ang);
      const ry = burstVecRight.y * Math.cos(ang) + burstVecRealUp.y * Math.sin(ang);
      const rz = burstVecRight.z * Math.cos(ang) + burstVecRealUp.z * Math.sin(ang);
      const outSpd = 3.2 + Math.random() * 2.6;
      emitRiderBubble(
        texMap,
        i % 2 === 0 ? 0xffffff : 0xa5f3fc,
        0.90,
        sz,
        centerPos.x + rx * rad,
        centerPos.y + ry * rad,
        centerPos.z + rz * rad,
        rx * outSpd + ringNormal.x * 4.5,
        ry * outSpd + 1.15,
        rz * outSpd + ringNormal.z * 4.5,
        0.56 + Math.random() * 0.18
      );
    }
  }

  function updateAngelBubbleRings(dt, elapsed, fx, fz) {
    angelRingTimeUniform.value = elapsed;
    const visDistSq = 148 * 148;

    for (let i = 0; i < angelRings.length; i++) {
      const ar = angelRings[i];
      if (ar.passed) {
        if (ar.burstTimer > 0) {
          ar.burstTimer = Math.max(0, ar.burstTimer - dt);
          const p = 1.0 - (ar.burstTimer / 0.44);
          const sc = 1.0 + p * 1.12;
          ar.group.scale.setScalar(sc);
          const fade = Math.pow(1.0 - p, 1.5);
          ar.torusMat.uniforms.uOpacityMul.value = fade;
          ar.haloMat.opacity = 0.58 * fade;
          ar.crownMat.opacity = 0.85 * fade;
          if (ar.burstTimer <= 0) {
            ar.group.visible = false;
          }
        } else if (ar.group.visible) {
          ar.group.visible = false;
        }
        continue;
      }

      const dx = ar.basePos.x - fx;
      const dz = ar.basePos.z - fz;
      const inRange = (dx * dx + dz * dz) <= visDistSq;
      if (ar.group.visible !== inRange) ar.group.visible = inRange;
      if (!inRange) continue;

      // 물속에서 살랑살랑 살아 숨 쉬듯 위아래로 둥실 떠 있는 부유감 + 미세 방울 왕관 회전
      ar.group.position.y = ar.basePos.y + Math.sin(elapsed * 1.85 + ar.phase) * 0.16;
      ar.crownPts.rotation.z = elapsed * 0.55 + ar.phase;
      ar.haloMat.opacity = 0.36 + Math.sin(elapsed * 2.8 + ar.phase) * 0.08;
    }
  }

  // ---------------------------------------------------------------------------
  // [자유로운 해양 생태계] 물섬 도감 정품 바다 생물들이 각자의 리듬으로 유영하는 수중 아쿠아리움
  // ---------------------------------------------------------------------------
  const WILD_ECOSYSTEM_BLUEPRINT = [
    // [1구간 & 대기실 · 햇살 에메랄드 산호 여울] (메인 해변 기본 공유 어종 풀 재사용)
    { id: 'clownfish', u: 0.022, lat: -5.6, yOff: -0.5, mode: 'orbit', radius: 2.4, speed: 0.92, scaleMul: 1.32 },
    { id: 'bluetang', u: 0.030, lat: 5.4, yOff: -0.4, mode: 'orbit', radius: 2.8, speed: 0.98, scaleMul: 1.28 },
    { id: 'moonjelly', u: 0.046, lat: -5.8, yOff: 5.6, mode: 'hover', radius: 1.4, speed: 0.42, scaleMul: 1.28 },
    { id: 'spottedeagle', u: 0.065, lat: -1.4, yOff: 5.8, mode: 'glide_across', spanLat: 8.8, speed: 0.30, scaleMul: 1.18, phase: 0.35 },
    { id: 'greenturtle', u: 0.086, lat: 4.2, yOff: 3.8, mode: 'glide_across', spanLat: 7.2, speed: 0.28, scaleMul: 1.22, phase: 1.20 },
    { id: 'commondolphin', u: 0.104, lat: 11.5, yOff: 5.4, mode: 'cruise', alongR: 18.0, latR: 5.6, speed: 0.52, scaleMul: 1.06, phase: 2.80 },
    { id: 'manta', u: 0.124, lat: 1.5, yOff: 7.2, mode: 'glide_across', spanLat: 9.8, speed: 0.24, scaleMul: 1.08, phase: 2.10 },

    // [2구간 · 고대 수중 유적과 분수섬]
    { id: 'bluetang', u: 0.162, lat: 5.8, yOff: -0.2, mode: 'orbit', radius: 2.6, speed: 0.96, scaleMul: 1.35 },
    { id: 'greenturtle', u: 0.184, lat: -9.5, yOff: 3.6, mode: 'cruise', alongR: 15.0, latR: 5.0, speed: 0.42, scaleMul: 1.22, phase: 0.30 },
    { id: 'indo_dolphin', u: 0.220, lat: 12.4, yOff: 5.3, mode: 'cruise', alongR: 19.5, latR: 6.0, speed: 0.55, scaleMul: 1.06, phase: 2.90 },
    { id: 'whaleshark', u: 0.295, lat: -27.5, yOff: 8.6, mode: 'majestic_arc', alongR: 40.0, latR: 16.5, speed: 0.15, scaleMul: 0.92, phase: 0.20 },
    { id: 'spottedeagle', u: 0.258, lat: -1.2, yOff: 5.8, mode: 'glide_across', spanLat: 9.2, speed: 0.28, scaleMul: 1.20, phase: 0.65 },
    { id: 'beluga', u: 0.332, lat: 12.6, yOff: 5.4, mode: 'cruise', alongR: 18.5, latR: 5.8, speed: 0.46, scaleMul: 1.04, phase: 2.85 },
    { id: 'manta', u: 0.380, lat: 2.0, yOff: 6.6, mode: 'glide_across', spanLat: 9.6, speed: 0.25, scaleMul: 1.10, phase: 1.85 },
    { id: 'commondolphin', u: 0.428, lat: 13.0, yOff: 5.8, mode: 'cruise', alongR: 19.0, latR: 5.8, speed: 0.45, scaleMul: 1.02, phase: 2.95 },

    // [3구간 · 푸른 수정 유빙과 미역 협곡]
    { id: 'emperorpenguin', u: 0.478, lat: -2.2, yOff: 3.8, mode: 'glide_across', spanLat: 7.4, speed: 0.42, scaleMul: 1.35, phase: 0.25 },
    { id: 'manta', u: 0.504, lat: 3.6, yOff: 6.2, mode: 'glide_across', spanLat: 9.8, speed: 0.25, scaleMul: 1.10, phase: 0.50 },
    { id: 'bluetang', u: 0.526, lat: 5.8, yOff: 0.8, mode: 'orbit', radius: 2.9, speed: 0.94, scaleMul: 1.32 },
    { id: 'humpback', u: 0.582, lat: 29.0, yOff: 9.2, mode: 'majestic_arc', alongR: 42.0, latR: 17.5, speed: 0.14, scaleMul: 0.90, phase: 3.00 },
    { id: 'commondolphin', u: 0.558, lat: -11.8, yOff: 5.0, mode: 'cruise', alongR: 19.5, latR: 6.0, speed: 0.56, scaleMul: 1.08, phase: 0.15 },
    { id: 'emperorpenguin', u: 0.604, lat: 2.2, yOff: 4.0, mode: 'glide_across', spanLat: 7.2, speed: 0.44, scaleMul: 1.38, phase: 1.85 },
    { id: 'greenturtle', u: 0.632, lat: 10.2, yOff: 3.8, mode: 'cruise', alongR: 15.0, latR: 5.0, speed: 0.42, scaleMul: 1.22, phase: 2.85 },

    // [4구간 · 심해 생체발광 해구와 침몰 대범선]
    { id: 'moonjelly', u: 0.668, lat: -5.6, yOff: 5.2, mode: 'hover', radius: 1.5, speed: 0.46, scaleMul: 1.36 },
    { id: 'butterfly', u: 0.692, lat: -5.8, yOff: 1.2, mode: 'orbit', radius: 2.8, speed: 0.88, scaleMul: 1.38 },
    { id: 'indo_dolphin', u: 0.712, lat: -11.8, yOff: 5.4, mode: 'cruise', alongR: 19.0, latR: 5.8, speed: 0.52, scaleMul: 1.08, phase: 0.25 },
    { id: 'manta', u: 0.736, lat: 2.8, yOff: 6.6, mode: 'glide_across', spanLat: 9.8, speed: 0.23, scaleMul: 1.10, phase: 0.85 },
    { id: 'moonjelly', u: 0.764, lat: -6.8, yOff: 7.0, mode: 'hover', radius: 1.6, speed: 0.36, scaleMul: 1.18 },
    { id: 'clownfish', u: 0.792, lat: 6.0, yOff: 0.8, mode: 'orbit', radius: 2.6, speed: 0.92, scaleMul: 1.40 },
    { id: 'spottedeagle', u: 0.818, lat: -2.8, yOff: 6.0, mode: 'glide_across', spanLat: 9.4, speed: 0.23, scaleMul: 1.12, phase: 2.20 },

    // [5구간 · 푸른 윤슬 기포 결승길]
    { id: 'moonjelly', u: 0.858, lat: -6.2, yOff: 5.4, mode: 'hover', radius: 1.4, speed: 0.42, scaleMul: 1.28 },
    { id: 'beluga', u: 0.878, lat: -12.4, yOff: 5.0, mode: 'cruise', alongR: 18.0, latR: 5.6, speed: 0.46, scaleMul: 1.05, phase: 0.20 },
    { id: 'indo_dolphin', u: 0.896, lat: 12.2, yOff: 5.0, mode: 'cruise', alongR: 18.5, latR: 5.8, speed: 0.52, scaleMul: 1.06, phase: 2.90 },
    { id: 'butterfly', u: 0.912, lat: 5.8, yOff: 0.4, mode: 'orbit', radius: 2.7, speed: 0.92, scaleMul: 1.34 },
    { id: 'greenturtle', u: 0.934, lat: 3.8, yOff: 3.8, mode: 'glide_across', spanLat: 7.2, speed: 0.28, scaleMul: 1.16, phase: 1.65 }
  ];

  function spawnSingleWildCreatureByIndex(i) {
    if (!wildMarineGroup || !trackCurve) return;
    if (riderIsMobileCached && (i % 2 !== 0)) return;
    const cm = app && app.creaturesMgr;
    if (!cm || typeof cm.getSpecById !== 'function' || typeof cm._buildCreatureModel !== 'function') return;
    const THREE = window.THREE;
    const bp = WILD_ECOSYSTEM_BLUEPRINT[i];
    if (!bp) return;
    const spec = cm.getSpecById(bp.id);
    if (!spec) return;

    let built = null;
    try {
      built = cm._buildCreatureModel(spec);
    } catch (e) {
      built = null;
    }
    if (!built || !built.root) return;

    const root = built.root;
    const rawScale = (spec.sizeScale || 1.0) * (bp.scaleMul || 1.0);
    root.scale.setScalar(rawScale);
    root.rotation.order = 'YXZ';
    wildMarineGroup.add(root);

    const pt = trackCurve.getPointAt(bp.u);
    const tan = trackCurve.getTangentAt(bp.u);
    tan.y = 0;
    tan.normalize();
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

    const anchorX = pt.x + side.x * bp.lat;
    const anchorZ = pt.z + side.z * bp.lat;
    const floorY = computeSeabedWorldY(pt.y, bp.lat, bp.u);
    const anchorY = clamp(pt.y + bp.yOff, floorY + 0.85, 14.0);

    const isCetacean = ['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale'].includes(spec.shape);
    const isHorizontalFluke = isCetacean || ['seal', 'sealion', 'otter'].includes(spec.shape);

    root.position.set(anchorX, anchorY, anchorZ);

    wildMarineActors.push({
      root,
      anim: built.anim || {},
      spec,
      isCetacean,
      isHorizontalFluke,
      effectiveScale: rawScale,
      mode: bp.mode,
      baseU: bp.u,
      baseLat: bp.lat,
      baseYOff: bp.yOff,
      anchorX,
      anchorY,
      anchorZ,
      tanX: tan.x,
      tanZ: tan.z,
      sideX: side.x,
      sideZ: side.z,
      radius: bp.radius || 2.5,
      spanLat: bp.spanLat || 8.0,
      spanAlong: bp.spanAlong || Math.max(8.5, (bp.spanLat || 8.0) * 0.94),
      alongR: bp.alongR || 18.0,
      latR: bp.latR || 5.6,
      cruiseU: bp.cruiseU || 0.05,
      speed: bp.speed || 0.5,
      dirSign: bp.lat >= 0 ? -1 : 1,
      phase: typeof bp.phase === 'number' ? bp.phase : (i * 1.73),
      tailPhaseAcc: i * 1.3
    });
  }

  // 대기실 진입 즉시 시야에 보이는 1구간 생물만 먼저 만들고, 나머지 구간 생물은 프레임당 6마리씩 무렉 분산 생성!
  function buildWildOceanEcosystem(THREE) {
    riderIsMobileCached = isRiderMobileDevice();
    wildMarineGroup = new THREE.Group();
    riderScene.add(wildMarineGroup);
    wildMarineActors = [];
    wildMarinePendingIdx = 0;

    while (wildMarinePendingIdx < WILD_ECOSYSTEM_BLUEPRINT.length && WILD_ECOSYSTEM_BLUEPRINT[wildMarinePendingIdx].u <= 0.14) {
      spawnSingleWildCreatureByIndex(wildMarinePendingIdx++);
    }

    const stepStream = () => {
      wildMarineBuildRaf = 0;
      if (!riderScene) return;
      const end = Math.min(WILD_ECOSYSTEM_BLUEPRINT.length, wildMarinePendingIdx + 4);
      while (wildMarinePendingIdx < end) {
        spawnSingleWildCreatureByIndex(wildMarinePendingIdx++);
      }
      if (wildMarinePendingIdx < WILD_ECOSYSTEM_BLUEPRINT.length) {
        wildMarineBuildRaf = requestAnimationFrame(stepStream);
      }
    };
    if (wildMarinePendingIdx < WILD_ECOSYSTEM_BLUEPRINT.length) {
      wildMarineBuildRaf = requestAnimationFrame(stepStream);
    }
  }

  function animateWildCreatureJoints(actor, dt, elapsed) {
    const anim = actor.anim;
    if (!anim) return;
    const baseFreq = actor.isCetacean
      ? (actor.effectiveScale >= 3.8 ? 1.75 : 2.65)
      : (2.5 + (actor.spec.speed || 0.35) * 4.2);
    actor.tailPhaseAcc += dt * baseFreq;
    const t = actor.tailPhaseAcc;
    const sh = actor.spec.shape;

    if (actor.isCetacean) {
      const isDolphinLike = sh === 'dolphin' || sh === 'porpoise';
      if (isDolphinLike && anim.headPivot) {
        anim.headPivot.rotation.x = -Math.sin(t + 0.30) * 0.065;
      }
      if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = Math.sin(t - 0.55) * (isDolphinLike ? 0.22 : 0.15);
      if (anim.tailTipBone) anim.tailTipBone.rotation.x = Math.sin(t - 1.15) * (isDolphinLike ? 0.28 : 0.19);
      if (anim.tailPivot) anim.tailPivot.rotation.x = Math.sin(t - 1.75) * (isDolphinLike ? 0.32 : 0.26);
      if (anim.finL && anim.finR) {
        const fz = 0.16 + Math.sin(t * 0.5) * 0.055;
        anim.finL.rotation.z = fz;
        anim.finR.rotation.z = -fz;
      }
    } else {
      if (anim.tailPivot) {
        if (actor.isHorizontalFluke) {
          if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = Math.sin(t - 0.42) * 0.14;
          anim.tailPivot.rotation.x = Math.sin(t - 1.25) * 0.28;
        } else if (sh === 'manta' || sh === 'ray') {
          anim.tailPivot.rotation.y = Math.sin(t * 0.6 - 0.8) * 0.08;
        } else if (sh === 'penguin') {
          anim.tailPivot.rotation.x = Math.sin(t * 1.2) * 0.10;
        } else {
          anim.tailPivot.rotation.y = Math.sin(t) * 0.28;
        }
      }
      if (anim.finL && anim.finR) {
        if (sh === 'penguin') {
          const strokePhase = t * 1.45;
          const flap = Math.sin(strokePhase) * 0.54;
          const feather = Math.cos(strokePhase) * 0.20;
          anim.finL.rotation.set(-1.50 + feather, -flap, 0.14);
          anim.finR.rotation.set(-1.50 + feather, flap, -0.14);
        } else if (sh === 'manta' || sh === 'ray') {
          const flap = Math.sin(t * 0.62) * (sh === 'manta' ? 0.24 : 0.18);
          const pitch = Math.cos(t * 0.62) * 0.05;
          anim.finL.rotation.set(pitch, 0, flap);
          anim.finR.rotation.set(pitch, 0, -flap);
          if (anim.wingTipL && anim.wingTipR) {
            const tip = Math.sin(t * 0.62 - 0.92) * (sh === 'manta' ? 0.22 : 0.16);
            anim.wingTipL.rotation.z = tip;
            anim.wingTipR.rotation.z = -tip;
          }
        } else if (sh === 'turtle') {
          const pAng = t * 0.52;
          const lift = Math.sin(pAng) * 0.42;
          const down = Math.cos(pAng) * 0.20;
          anim.finL.rotation.set(down, -0.06, -lift);
          anim.finR.rotation.set(down, 0.06, lift);
        } else {
          const flap = Math.sin(t * 0.82) * 0.22;
          anim.finL.rotation.z = flap;
          anim.finR.rotation.z = -flap;
        }
      }
      if (anim.bell) {
        const pw = Math.sin(t * 0.62);
        const bs = anim.bellBaseScale || [1.14, 1.06, 1.14];
        anim.bell.scale.set(bs[0] * (1 + pw * 0.10), bs[1] * (1 - pw * 0.11), bs[2] * (1 + pw * 0.10));
      }
      if (anim.spineBones && anim.spineBones.length >= 4) {
        let prevTh = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const th = Math.sin(t * 0.85 - b * 1.05) * (0.04 + b * 0.05);
          anim.spineBones[b].rotation.y = th - prevTh;
          prevTh = th;
        }
      }
    }
  }

  function updateWildOceanEcosystem(dt, elapsed, fx, fz) {
    if (window.Game && window.Game._bioSwimTimeUniform) {
      window.Game._bioSwimTimeUniform.value = elapsed;
    }
    if (!wildMarineActors || wildMarineActors.length === 0) return;

    const visRadius = riderIsMobileCached ? 125 : 165;
    const visSq = visRadius * visRadius;

    for (let i = 0; i < wildMarineActors.length; i++) {
      const a = wildMarineActors[i];
      const dx0 = a.anchorX - fx;
      const dz0 = a.anchorZ - fz;
      const shouldShow = (dx0 * dx0 + dz0 * dz0) <= visSq;
      if (a.root.visible !== shouldShow) a.root.visible = shouldShow;
      if (!shouldShow) continue;

      let nx = a.anchorX;
      let ny = a.anchorY;
      let nz = a.anchorZ;
      let vx = 0;
      let vy = 0;
      let vz = 0;
      let turnRate = 0;

      // 정수 반올림(Math.round) 계단 현상 및 팔자(8자) 급회전을 100% 제거하고, 전 개체에 무한 미분 가능(C∞) 해석적 위치·접선 속도 적용!
      if (a.mode === 'orbit') {
        const ang = elapsed * a.speed + a.phase;
        const rx = a.radius;
        const rz = a.radius * 0.88;
        nx = a.anchorX + Math.cos(ang) * rx;
        nz = a.anchorZ + Math.sin(ang) * rz;
        ny = a.anchorY + Math.sin(ang * 1.5) * 0.22;
        vx = -Math.sin(ang) * rx * a.speed;
        vz = Math.cos(ang) * rz * a.speed;
        vy = Math.cos(ang * 1.5) * 0.33 * a.speed;
        turnRate = -a.speed;
      } else if (a.mode === 'hover') {
        nx = a.anchorX + Math.sin(elapsed * a.speed + a.phase) * (a.radius * 0.55);
        nz = a.anchorZ + Math.cos(elapsed * a.speed * 0.82 + a.phase) * (a.radius * 0.55);
        ny = a.anchorY + Math.sin(elapsed * 1.08 + a.phase) * 0.48;
      } else if (a.mode === 'glide_across') {
        const dirSgn = (i % 2 === 0) ? 1 : -1;
        const th = elapsed * a.speed * dirSgn + a.phase;
        const cLat = Math.cos(th) * a.spanLat;
        const cAlong = Math.sin(th) * a.spanAlong;
        nx = a.anchorX + a.sideX * cLat + a.tanX * cAlong;
        nz = a.anchorZ + a.sideZ * cLat + a.tanZ * cAlong;
        ny = a.anchorY + Math.sin(elapsed * a.speed * 1.25 + a.phase) * 0.36;

        const dLat = -Math.sin(th) * a.spanLat * a.speed * dirSgn;
        const dAlong = Math.cos(th) * a.spanAlong * a.speed * dirSgn;
        vx = a.sideX * dLat + a.tanX * dAlong;
        vz = a.sideZ * dLat + a.tanZ * dAlong;
        vy = Math.cos(elapsed * a.speed * 1.25 + a.phase) * 0.45 * a.speed;
        turnRate = a.speed * dirSgn;
      } else if (a.mode === 'cruise' || a.mode === 'majestic_arc') {
        const omega = a.mode === 'majestic_arc' ? a.speed : (a.speed * 0.42);
        const th = elapsed * omega * a.dirSign + a.phase;
        const cLat = Math.cos(th) * a.latR;
        const cAlong = Math.sin(th) * a.alongR;
        nx = a.anchorX + a.sideX * cLat + a.tanX * cAlong;
        nz = a.anchorZ + a.sideZ * cLat + a.tanZ * cAlong;
        ny = clamp(a.anchorY + Math.sin(elapsed * 0.85 + a.phase) * 0.34, -14.5, 14.5);

        const dLat = -Math.sin(th) * a.latR * omega * a.dirSign;
        const dAlong = Math.cos(th) * a.alongR * omega * a.dirSign;
        vx = a.sideX * dLat + a.tanX * dAlong;
        vz = a.sideZ * dLat + a.tanZ * dAlong;
        vy = Math.cos(elapsed * 0.85 + a.phase) * 0.29;
        turnRate = omega * a.dirSign;
      }

      a.root.position.set(nx, ny, nz);

      if (a.mode === 'hover') {
        a.root.rotation.y = a.phase + elapsed * 0.22;
        a.root.rotation.x = Math.cos(elapsed * 0.9 + a.phase) * 0.05;
        a.root.rotation.z = Math.sin(elapsed * 1.05 + a.phase) * 0.07;
      } else {
        const hLen = Math.hypot(vx, vz) || 0.001;
        const yaw = Math.atan2(vx, vz);
        const pitch = clamp(-Math.atan2(vy, hLen) * 0.70, -0.28, 0.28);
        const roll = clamp(-turnRate * 0.26, -0.24, 0.24);
        if (a.spec && a.spec.shape === 'penguin') {
          // 펭귄은 수중에서 배를 아래로 향한 수평 유선형 다이빙 자세(+1.50 rad)로 매끄럽게 유영!
          a.root.rotation.set(1.50 + pitch * 0.55, yaw, roll * 0.45);
        } else {
          a.root.rotation.set(pitch, yaw, roll);
        }
      }

      animateWildCreatureJoints(a, dt, elapsed);
    }
  }

  function createFinishWaterArchMaterial(THREE, phaseOffset = 0.0, opacityMul = 1.0) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: angelRingTimeUniform,
        uPhase: { value: phaseOffset },
        uOpacityMul: { value: opacityMul }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;

        void main() {
          vUv = uv;
          // 양쪽 산호초 뿌리에서 정점으로 흐르는 미세한 유체 숨결 일렁임
          float crownWeight = sin(uv.x * 3.14159265);
          float pulse = sin(uv.x * 12.566 - uTime * 2.4 + uPhase) * 0.032 * crownWeight;
          vec3 displaced = position + normal * pulse;
          vec4 wp = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uOpacityMul;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec2 vUv;

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 N = normalize(vWorldNormal);
          float ndv = abs(dot(N, V));

          // 속은 맑은 바다가 투영되고 가장자리만 햇살 윤슬이 맺히는 이중 수막 프레넬
          float fresnelSoft = pow(1.0 - ndv, 1.55);
          float fresnelSharp = pow(1.0 - ndv, 3.65);

          // 양쪽 산호초(0.0, 1.0)에서 아치 꼭대기(0.5)를 향해 부드럽게 피어오르는 물결 실결
          float distFromBase = 0.5 - abs(vUv.x - 0.5);
          float streamFlow = distFromBase * 26.0 - uTime * 2.8 + vUv.y * 6.2831853 + uPhase;
          float streak1 = smoothstep(0.42, 0.98, 0.5 + 0.5 * sin(streamFlow));
          float streak2 = smoothstep(0.58, 1.00, 0.5 + 0.5 * cos(streamFlow * 1.6 - vUv.y * 6.2831853));
          float fluidSheen = (streak1 * 0.28 + streak2 * 0.22) * (0.32 + 0.68 * fresnelSoft);

          vec3 sunDir = normalize(vec3(0.18, 0.92, 0.34));
          vec3 H = normalize(sunDir + V);
          float spec = pow(max(0.0, dot(N, H)), 30.0);
          float specFine = pow(max(0.0, dot(N, H)), 96.0);

          float crownGlow = sin(vUv.x * 3.14159265);
          vec3 seaAqua = vec3(0.66, 0.93, 0.99);
          vec3 seaMint = vec3(0.74, 0.98, 0.93);
          vec3 pearlMist = vec3(0.95, 0.99, 1.00);

          vec3 col = mix(seaAqua, seaMint, crownGlow * 0.58);
          col = mix(col, pearlMist, clamp(fresnelSharp * 0.86 + fluidSheen * 0.72, 0.0, 1.0));
          col += vec3(1.0) * (spec * 0.50 + specFine * 0.82);

          // 양끝 산호초에 스며드는 부드러운 시작 감쇠
          float rootFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.06, 1.0 - vUv.x);
          float alpha = (0.10 + fresnelSoft * 0.40 + fresnelSharp * 0.34 + fluidSheen * 0.20 + spec * 0.38) * rootFade * uOpacityMul;
          alpha = clamp(alpha, 0.0, 0.92);
          if (alpha < 0.004) discard;

          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  function buildAuthenticStartAndFinishLandmarks(THREE) {
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    const w = app && app.world;

    // 1) 출발 게이트 (u = 0.018): 산뜻한 산호·수중 석상 환영 관문
    {
      const sPt = trackCurve.getPointAt(0.018);
      const sTanRaw = trackCurve.getTangentAt(0.018).normalize();
      const sTan = new THREE.Vector3(sTanRaw.x, 0, sTanRaw.z).normalize();
      side.crossVectors(sTan, up).normalize();
      for (const sSign of [-1, 1]) {
        const pillarLat = sSign * 9.85;
        const px = sPt.x + side.x * pillarLat;
        const pz = sPt.z + side.z * pillarLat;
        const py = computeSeabedWorldY(sPt.y, pillarLat, 0.018);
        if (w && w.underwaterBubbleSpring && w.underwaterBubbleSpring.monumentWrap) {
          try {
            const statueClone = stripLightsFromClone(w.underwaterBubbleSpring.monumentWrap.clone(true));
            statueClone.position.set(px, py, pz);
            statueClone.scale.setScalar(1.18);
            statueClone.lookAt(sPt.x, py + 1.5, sPt.z);
            riderScene.add(statueClone);
          } catch (e) {}
        }
        if (w && typeof w._createDreamCrystalLotusGarden === 'function') {
          const fam = REEF_FAMILIES[1];
          w._createDreamCrystalLotusGarden(px - side.x * sSign * 0.5, py, pz - side.z * sSign * 0.5, fam.main, fam.sub, fam.accent, 1.38, riderScene, 'none');
        }
        if (w && typeof w._createJejuSoftCoralBouquet === 'function') {
          const fam = REEF_FAMILIES[0];
          w._createJejuSoftCoralBouquet(px + side.x * sSign * 0.9, sampleRiderOceanFloorY(px + side.x * sSign * 0.9, pz + side.z * sSign * 0.9), pz + side.z * sSign * 0.9, fam.main, fam.sub, 1.15, riderScene, 'mulseom_rider', 'none');
        }
        if (w && typeof w._createReefBubbleVentStream === 'function') {
          w._createReefBubbleVentStream(px, py + 0.35, pz, 1.15, riderScene, 'mulseom_rider');
        }
      }
    }

    // 2) 결승 직전 자연 산호 꽃길 & 기포 샘물 환영 구간 (회색 받침돌 없이 모래에 자연스럽게 뿌리내린 산호초만 배치!)
    const approachUs = [0.930, 0.943];
    for (let a = 0; a < approachUs.length; a++) {
      const uAp = approachUs[a];
      const aPt = trackCurve.getPointAt(uAp);
      const aTanRaw = trackCurve.getTangentAt(uAp).normalize();
      const aTan = new THREE.Vector3(aTanRaw.x, 0, aTanRaw.z).normalize();
      side.crossVectors(aTan, up).normalize();
      for (const sSign of [-1, 1]) {
        const lat = sSign * (9.65 + a * 0.85);
        const ax = aPt.x + side.x * lat;
        const az = aPt.z + side.z * lat;
        const ay = sampleRiderOceanFloorY(ax, az);
        const fam = REEF_FAMILIES[(a * 2 + (sSign > 0 ? 1 : 0)) % REEF_FAMILIES.length];
        if (w && typeof w._createDreamCrystalLotusGarden === 'function') {
          w._createDreamCrystalLotusGarden(ax, ay, az, fam.main, fam.sub, fam.accent, 1.32, riderScene, 'none');
        }
        if (w && typeof w._createJejuSoftCoralBouquet === 'function') {
          const jx = ax - side.x * sSign * 1.05;
          const jz = az - side.z * sSign * 1.05;
          w._createJejuSoftCoralBouquet(jx, sampleRiderOceanFloorY(jx, jz), jz, fam.sub, fam.accent, 1.18, riderScene, 'mulseom_rider', 'none');
        }
        if (w && typeof w._createReefBubbleVentStream === 'function') {
          w._createReefBubbleVentStream(ax - side.x * sSign * 0.45, ay + 0.25, az - side.z * sSign * 0.45, 1.25, riderScene, 'mulseom_rider');
        }
      }
    }

    // 3) [물섬 시그니처 골인지점] 자연 파스텔 산호 성소 & 유체 윤슬 수막 대아치 (u = 0.954)
    const finU = 0.954;
    const fPt = trackCurve.getPointAt(finU);
    const fTanRaw = trackCurve.getTangentAt(finU).normalize();
    const fTan = new THREE.Vector3(fTanRaw.x, 0, fTanRaw.z).normalize();
    side.crossVectors(fTan, up).normalize();

    finishArchPos = fPt.clone();
    finishArchTan = fTan.clone();

    const sanctuarySpanLat = 6.45;
    for (const sSign of [-1, 1]) {
      const lat = sSign * sanctuarySpanLat;
      const px = fPt.x + side.x * lat;
      const pz = fPt.z + side.z * lat;
      const py = sampleRiderOceanFloorY(px, pz);
      const fam = REEF_FAMILIES[sSign < 0 ? 1 : 0];

      if (w && w.underwaterBubbleSpring && w.underwaterBubbleSpring.monumentWrap) {
        try {
          const statueClone = stripLightsFromClone(w.underwaterBubbleSpring.monumentWrap.clone(true));
          statueClone.position.set(px + side.x * sSign * 0.35, py, pz + side.z * sSign * 0.35);
          statueClone.scale.setScalar(1.24);
          statueClone.lookAt(fPt.x, py + 1.6, fPt.z + fTan.z * 3.5);
          riderScene.add(statueClone);
        } catch (e) {}
      }
      if (w && typeof w._createStaghornThicket === 'function') {
        const sx = px + side.x * sSign * 0.95;
        const sz = pz + side.z * sSign * 0.95;
        w._createStaghornThicket(sx, sampleRiderOceanFloorY(sx, sz), sz, fam.main, fam.accent, 1.34, riderScene, 'none');
      }
      if (w && typeof w._createDreamCrystalLotusGarden === 'function') {
        w._createDreamCrystalLotusGarden(px - side.x * sSign * 0.55, py + 0.04, pz - side.z * sSign * 0.55, fam.main, fam.sub, fam.accent, 1.48, riderScene, 'none');
      }
      if (w && typeof w._createCoralFlowerbedPatch === 'function') {
        const fx = px + fTan.x * 1.15;
        const fz = pz + fTan.z * 1.15;
        w._createCoralFlowerbedPatch(fx, sampleRiderOceanFloorY(fx, fz), fz, fam.sub, fam.accent, 1.26, riderScene, 'none');
      }
      if (w && typeof w._createSeaFan === 'function') {
        w._createSeaFan(px - fTan.x * 0.9, py + 0.25, pz - fTan.z * 0.9, fam.main, 1.35, sSign * 0.5, riderScene, 'mulseom_rider', 'none');
      }
      if (w && typeof w._createReefBubbleVentStream === 'function') {
        w._createReefBubbleVentStream(px - side.x * sSign * 0.35, py + 0.35, pz - side.z * sSign * 0.35, 1.55, riderScene, 'mulseom_rider');
      }
    }

    const grandGate = new THREE.Group();
    grandGate.position.copy(fPt);
    grandGate.lookAt(fPt.x + fTan.x, fPt.y + fTan.y, fPt.z + fTan.z);

    // (3-B) 양쪽 산호초에서 물결 아치가 자연스럽게 솟아오르도록 이어 주는 물빛 산호석 뿌리
    const rootRockGeo = new THREE.DodecahedronGeometry(0.58, 2);
    const rootRockMat = new THREE.MeshStandardMaterial({
      map: (w && w._liveRockTex) ? w._liveRockTex : null,
      color: new THREE.Color('#8cdde8'),
      roughness: 0.82
    });
    for (const sSign of [-1, 1]) {
      for (let r = 0; r < 4; r++) {
        const rt = r / 3;
        const rx = sSign * (6.35 - rt * 0.52);
        const ry = -3.25 + rt * 1.32;
        const rock = new THREE.Mesh(rootRockGeo, rootRockMat);
        const sc = 1.28 - rt * 0.24;
        rock.position.set(rx, ry, 0);
        rock.scale.set(sc * 1.1, sc * 0.88, sc * 1.12);
        rock.rotation.set(r * 0.4, sSign * 0.5, sSign * (0.28 + rt * 0.22));
        grandGate.add(rock);
      }
    }

    // (3-C) 해저 모래 위에 번지는 부드러운 윤슬 빛띠 결승선 (박스 타일 없이 사방이 모래에 투명하게 스며드는 셰이더 라이트 리본!)
    const seabedLineGeo = new THREE.PlaneGeometry(12.6, 2.8, 1, 1);
    seabedLineGeo.rotateX(-Math.PI * 0.5);
    const seabedLineMat = new THREE.ShaderMaterial({
      uniforms: { uTime: angelRingTimeUniform },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float dx = abs(vUv.x - 0.5) * 2.0;
          float dz = abs(vUv.y - 0.5) * 2.0;
          float fadeX = 1.0 - smoothstep(0.68, 1.0, dx);
          float coreLine = exp(-dz * dz * 9.5);
          float softHalo = (1.0 - smoothstep(0.0, 1.0, dz)) * 0.45;
          float caustic = 0.78 + 0.22 * sin(vUv.x * 26.0 - uTime * 2.1) * cos(vUv.y * 12.0 + uTime * 1.6);
          vec3 col = mix(vec3(0.55, 0.92, 0.98), vec3(0.92, 0.99, 1.00), coreLine);
          float alpha = (coreLine * 0.40 + softHalo * 0.22) * fadeX * caustic;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const seabedLineMesh = new THREE.Mesh(seabedLineGeo, seabedLineMat);
    seabedLineMesh.position.set(0, -3.34, 0);
    grandGate.add(seabedLineMesh);

    // (3-D) 양쪽 산호 성소에서 솟아올라 하늘 위에서 만나는 유체 굴절 물줄기 대아치 (뿌리는 도톰하고 정점은 날렵하게 테이퍼링!)
    const archSpanX = 6.12;
    const archStartY = -2.35;
    const archRiseY = 8.48; // 정점 Y = +6.13m (완주 시 캐릭터·해달 머리 위로 시원하고 우아하게 감싸는 높이!)
    const mainArchPts = [];
    const braidArchPts = [];
    const segCount = 60;
    for (let k = 0; k <= segCount; k++) {
      const t = k / segCount;
      const a = Math.PI * (1.0 - t); // 좌측(+X/-X)에서 우측까지 연속 곡선
      const ax = Math.cos(a) * archSpanX;
      const ay = archStartY + Math.pow(Math.sin(a), 0.92) * archRiseY;
      mainArchPts.push(new THREE.Vector3(ax, ay, 0));

      const weave = Math.sin(t * Math.PI * 5.0) * 0.24 * Math.sin(a);
      braidArchPts.push(new THREE.Vector3(
        ax * 0.975,
        ay - 0.14 + Math.cos(t * Math.PI * 5.0) * 0.14 * Math.sin(a),
        weave
      ));
    }

    const mainArchCurve = new THREE.CatmullRomCurve3(mainArchPts);
    const radialSegs = 18;
    const mainTubeGeo = new THREE.TubeGeometry(mainArchCurve, 64, 0.34, radialSegs, false);
    // TubeGeometry 단면 반경을 아치 정점으로 갈수록 날렵하게 테이퍼링하여 파이프 느낌 없이 살아 있는 물줄기 실루엣 완성
    {
      const posAttr = mainTubeGeo.attributes.position;
      const centerPt = new THREE.Vector3();
      const vtx = new THREE.Vector3();
      for (let i = 0; i <= 64; i++) {
        const u = i / 64;
        mainArchCurve.getPointAt(u, centerPt);
        const crownFactor = Math.sin(u * Math.PI);
        const taper = 1.18 - crownFactor * 0.42;
        for (let j = 0; j <= radialSegs; j++) {
          const idx = i * (radialSegs + 1) + j;
          vtx.fromBufferAttribute(posAttr, idx);
          vtx.sub(centerPt).multiplyScalar(taper).add(centerPt);
          posAttr.setXYZ(idx, vtx.x, vtx.y, vtx.z);
        }
      }
      mainTubeGeo.computeVertexNormals();
    }
    const mainWaterArchMesh = new THREE.Mesh(mainTubeGeo, createFinishWaterArchMaterial(THREE, 0.0, 1.0));
    grandGate.add(mainWaterArchMesh);

    const braidTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(braidArchPts), 64, 0.105, 12, false);
    const braidWaterArchMesh = new THREE.Mesh(braidTubeGeo, createFinishWaterArchMaterial(THREE, 1.9, 0.78));
    grandGate.add(braidWaterArchMesh);

    // (3-E) 물줄기 아치 안쪽을 은은하게 수놓는 투명 윤슬 빛장막 (경계선 없이 자연스럽게 퍼지는 수중 채광 베일!)
    const veilSteps = 56;
    const veilVerts = new Float32Array((veilSteps + 1) * 2 * 3);
    const veilUvs = new Float32Array((veilSteps + 1) * 2 * 2);
    const veilIndices = [];
    for (let i = 0; i <= veilSteps; i++) {
      const t = i / veilSteps;
      const a = Math.PI * (1.0 - t);
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const outerX = cosA * (archSpanX - 0.12);
      const outerY = archStartY + Math.pow(sinA, 0.92) * (archRiseY - 0.10);
      const veilWidth = 0.75 + sinA * 1.15;
      const innerX = cosA * Math.max(0, archSpanX - 0.12 - veilWidth * 0.75);
      const innerY = outerY - veilWidth;

      const vBase = i * 2;
      veilVerts[vBase * 3] = outerX;
      veilVerts[vBase * 3 + 1] = outerY;
      veilVerts[vBase * 3 + 2] = -0.04;
      veilUvs[vBase * 2] = t;
      veilUvs[vBase * 2 + 1] = 0.0;

      veilVerts[(vBase + 1) * 3] = innerX;
      veilVerts[(vBase + 1) * 3 + 1] = innerY;
      veilVerts[(vBase + 1) * 3 + 2] = -0.04;
      veilUvs[(vBase + 1) * 2] = t;
      veilUvs[(vBase + 1) * 2 + 1] = 1.0;

      if (i < veilSteps) {
        const a0 = i * 2;
        const a1 = a0 + 1;
        const b0 = a0 + 2;
        const b1 = a0 + 3;
        veilIndices.push(a0, a1, b0, a1, b1, b0);
      }
    }
    const veilGeo = new THREE.BufferGeometry();
    veilGeo.setAttribute('position', new THREE.BufferAttribute(veilVerts, 3));
    veilGeo.setAttribute('uv', new THREE.BufferAttribute(veilUvs, 2));
    veilGeo.setIndex(veilIndices);

    const veilMat = new THREE.ShaderMaterial({
      uniforms: { uTime: angelRingTimeUniform },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float endFade = pow(sin(vUv.x * 3.14159265), 0.75);
          float radialFade = pow(1.0 - vUv.y, 1.85) * smoothstep(0.0, 0.12, vUv.y);
          float ray1 = 0.5 + 0.5 * sin(vUv.x * 34.0 - uTime * 1.45 + vUv.y * 4.0);
          float ray2 = 0.5 + 0.5 * cos(vUv.x * 21.0 + uTime * 1.05 - vUv.y * 5.5);
          float rays = mix(0.55, 1.0, ray1 * 0.6 + ray2 * 0.4);
          vec3 col = mix(vec3(0.58, 0.93, 0.99), vec3(0.84, 0.99, 0.96), 1.0 - vUv.y);
          float alpha = endFade * radialFade * rays * 0.20;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const veilMesh = new THREE.Mesh(veilGeo, veilMat);
    grandGate.add(veilMesh);

    // (3-F) 결승 물줄기 아치 둘레에서 고요히 피어오르는 투명 유리 미세 공기방울 (원색 색종이 없이 맑은 물방울만 배치!)
    const spCount = 38;
    const spPos = new Float32Array(spCount * 3);
    finishStageParticleMeta = new Float32Array(spCount * 4); // [bx, baseY, maxY, spd]
    for (let i = 0; i < spCount; i++) {
      const a = ((i + 0.5) / spCount) * Math.PI;
      const bx = Math.cos(a) * (archSpanX + ((i % 3) - 1) * 0.28);
      const archY = archStartY + Math.pow(Math.sin(a), 0.92) * archRiseY;
      const startY = archY - 0.9 - (i % 4) * 0.35;
      const maxY = archY + 0.95;
      finishStageParticleMeta[i * 4] = bx;
      finishStageParticleMeta[i * 4 + 1] = startY + Math.random() * (maxY - startY);
      finishStageParticleMeta[i * 4 + 2] = maxY;
      finishStageParticleMeta[i * 4 + 3] = 0.36 + (i % 5) * 0.09;
      spPos[i * 3] = bx;
      spPos[i * 3 + 1] = finishStageParticleMeta[i * 4 + 1];
      spPos[i * 3 + 2] = ((i % 2 === 0) ? 1 : -1) * 0.18;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    finishStageParticles = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({
        size: 0.20,
        map: sharedGlassBubbleTex || sharedBubbleTex || null,
        color: 0xe0fafe,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      })
    );
    grandGate.add(finishStageParticles);

    riderScene.add(grandGate);

    if (w && Array.isArray(w.seaweeds)) {
      const extraSway = w.seaweeds.filter(s => s && s.spaceId === 'mulseom_rider');
      if (extraSway.length > 0) {
        riderSwayEntries = riderSwayEntries.concat(extraSway);
        w.seaweeds = w.seaweeds.filter(s => !s || s.spaceId !== 'mulseom_rider');
      }
    }
  }

  // 돌맹이처럼 뭉툭한 구체 대신, 날렵한 유선형 몸통·등지느러미·가슴지느러미·깊게 갈라진 V자 제비꼬리를 갖춘 진짜 잔물고기(치어·멸치떼) 지오메트리!
  function getSleekMinnowGeometry(THREE) {
    if (sharedSleekMinnowGeo) return sharedSleekMinnowGeo;

    const positions = [];
    const indices = [];
    // +Z: 뾰족한 주둥이 코끝(+0.115), -Z: 가는 꼬리자루(-0.082) -> 제비꼬리 끝단(-0.152)
    const rings = [
      { z:  0.115, rx: 0.001, ry: 0.001, cy:  0.000 },
      { z:  0.084, rx: 0.013, ry: 0.021, cy:  0.001 },
      { z:  0.042, rx: 0.020, ry: 0.034, cy:  0.002 },
      { z: -0.006, rx: 0.017, ry: 0.031, cy:  0.001 },
      { z: -0.048, rx: 0.009, ry: 0.017, cy:  0.000 },
      { z: -0.082, rx: 0.003, ry: 0.007, cy:  0.000 }
    ];
    const rSegs = 8;
    for (let ir = 0; ir < rings.length; ir++) {
      const rg = rings[ir];
      for (let j = 0; j < rSegs; j++) {
        const th = (j / rSegs) * Math.PI * 2;
        positions.push(Math.cos(th) * rg.rx, rg.cy + Math.sin(th) * rg.ry, rg.z);
      }
    }
    for (let ir = 0; ir < rings.length - 1; ir++) {
      const b0 = ir * rSegs;
      const b1 = (ir + 1) * rSegs;
      for (let j = 0; j < rSegs; j++) {
        const jNext = (j + 1) % rSegs;
        const a = b0 + j;
        const b = b0 + jNext;
        const c = b1 + j;
        const d = b1 + jNext;
        indices.push(a, c, b, b, c, d);
      }
    }

    const addDoubleTri = (x0, y0, z0, x1, y1, z1, x2, y2, z2) => {
      const base = positions.length / 3;
      positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 1);
    };

    // 깊게 갈라진 두 갈래 제비꼬리 지느러미 (상엽 & 하엽)
    addDoubleTri(0.0, 0.005, -0.076, 0.0, 0.052, -0.152, 0.0, 0.002, -0.104);
    addDoubleTri(0.0, -0.005, -0.076, 0.0, -0.002, -0.104, 0.0, -0.050, -0.150);

    // 날렵한 삼각 등지느러미
    addDoubleTri(0.0, 0.029, 0.024, 0.0, 0.056, -0.026, 0.0, 0.020, -0.042);

    // 아래에서 올려다볼 때도 물고기 실루엣이 선명하게 살아나는 양옆 날개형 가슴지느러미
    addDoubleTri(0.015, -0.008, 0.046, 0.048, -0.018, -0.006, 0.013, -0.010, 0.008);
    addDoubleTri(-0.015, -0.008, 0.046, -0.013, -0.010, 0.008, -0.048, -0.018, -0.006);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    sharedSleekMinnowGeo = geo;
    return geo;
  }

  // 밑면이 어두운 회색 돌처럼 그늘지지 않도록 은백색 배 + 영롱한 등빛 투톤 + 실시간 꼬리 살랑임 정점 셰이더 재질!
  function createShimmeringMinnowMaterial(THREE, cacheTag) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      fog: true
    });
    mat.customProgramCacheKey = () => cacheTag;
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = angelRingTimeUniform;
      shader.vertexShader = 'uniform float uTime;\nattribute float aSwimPhase;\nvarying vec3 vMinnowPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vMinnowPos = position;
          float tailFlex = smoothstep(0.06, -0.152, position.z);
          transformed.x += sin(uTime * 17.5 + aSwimPhase - position.z * 28.0) * tailFlex * 0.026;`
        );
      shader.fragmentShader = 'varying vec3 vMinnowPos;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float bellyMix = smoothstep(-0.020, 0.022, vMinnowPos.y);
          vec3 silverBelly = vec3(0.94, 0.99, 1.00);
          vec3 backTint = diffuseColor.rgb;
          float lateralGlint = exp(-pow(vMinnowPos.y * 42.0, 2.0)) * 0.24;
          diffuseColor.rgb = mix(silverBelly, backTint, bellyMix) + vec3(lateralGlint);`
        );
    };
    return mat;
  }

  // [산호 언덕 주변 전용 파스텔 치어 소규모 어군]
  function buildCoralHillReefSchools(THREE) {
    const schoolCenters = 20;
    const perSchool = 7;
    const totalFish = schoolCenters * perSchool;

    const fishGeo = getSleekMinnowGeometry(THREE).clone();
    const swimPhases = new Float32Array(totalFish);
    for (let i = 0; i < totalFish; i++) swimPhases[i] = (i * 1.71) % 6.283;
    fishGeo.setAttribute('aSwimPhase', new THREE.InstancedBufferAttribute(swimPhases, 1));

    const fishMat = createShimmeringMinnowMaterial(THREE, 'rider_sleek_minnow_reef_v1');

    reefSchoolInstanced = new THREE.InstancedMesh(fishGeo, fishMat, totalFish);
    reefSchoolInstanced.frustumCulled = false;
    reefSchoolDummy = new THREE.Object3D();
    reefSchoolMeta = new Float32Array(totalFish * 7);

    const palette = [
      new THREE.Color('#fda4af'),
      new THREE.Color('#7dd3fc'),
      new THREE.Color('#fde047'),
      new THREE.Color('#5eead4'),
      new THREE.Color('#d8b4fe'),
      new THREE.Color('#fdba74')
    ];
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    let idx = 0;
    for (let s = 0; s < schoolCenters; s++) {
      let cx = 0;
      let cz = 0;
      let cy = -8.0;
      if (oasisSchoolAnchors && oasisSchoolAnchors.length > 0) {
        const anc = oasisSchoolAnchors[s % oasisSchoolAnchors.length];
        cx = anc.x;
        cz = anc.z;
        cy = anc.y + 1.35 + (s % 2) * 0.55;
      } else {
        const u = 0.035 + (s / schoolCenters) * 0.90;
        const pt = trackCurve.getPointAt(u);
        const tan = trackCurve.getTangentAt(u);
        tan.y = 0;
        tan.normalize();
        side.crossVectors(tan, up).normalize();
        const sSign = (s % 2 === 0) ? 1 : -1;
        const effSign = (u >= 0.16 && u <= 0.43 && sSign < 0) ? 1 : sSign;
        const lat = effSign * (12.4 + (s % 3) * 1.55);
        cx = pt.x + side.x * lat;
        cz = pt.z + side.z * lat;
        cy = computeSeabedWorldY(pt.y, lat, u) + 1.45 + (s % 2) * 0.65;
      }
      const col = palette[s % palette.length];
      const dirSign = (s % 3 === 0) ? -1 : 1;

      for (let f = 0; f < perSchool; f++) {
        const b = idx * 7;
        reefSchoolMeta[b + 0] = cx;
        reefSchoolMeta[b + 1] = cy + ((f % 3) - 1) * 0.28;
        reefSchoolMeta[b + 2] = cz;
        reefSchoolMeta[b + 3] = 1.45 + (f % 4) * 0.36;
        reefSchoolMeta[b + 4] = (0.82 + (f % 3) * 0.14) * dirSign;
        reefSchoolMeta[b + 5] = (f / perSchool) * Math.PI * 2 + s * 0.9;
        reefSchoolMeta[b + 6] = 0.72 + (f % 3) * 0.14;

        reefSchoolInstanced.setColorAt(idx, col);
        reefSchoolDummy.position.set(cx, cy, cz);
        reefSchoolDummy.scale.setScalar(reefSchoolMeta[b + 6]);
        reefSchoolDummy.updateMatrix();
        reefSchoolInstanced.setMatrixAt(idx, reefSchoolDummy.matrix);
        idx++;
      }
    }
    if (reefSchoolInstanced.instanceColor) {
      reefSchoolInstanced.instanceColor.needsUpdate = true;
    }
    reefSchoolInstanced.instanceMatrix.needsUpdate = true;
    riderScene.add(reefSchoolInstanced);
  }

  function updateCoralHillReefSchools(elapsed, fx, fz) {
    if (!reefSchoolInstanced || !reefSchoolMeta || !reefSchoolDummy) return;
    const count = reefSchoolMeta.length / 7;
    const activeDistSq = 115 * 115;
    let updatedAny = false;

    for (let i = 0; i < count; i++) {
      const b = i * 7;
      const cx = reefSchoolMeta[b + 0];
      const cz = reefSchoolMeta[b + 2];
      const dx = cx - fx;
      const dz = cz - fz;
      if (dx * dx + dz * dz > activeDistSq) continue;

      const cy = reefSchoolMeta[b + 1];
      const rad = reefSchoolMeta[b + 3];
      const spd = reefSchoolMeta[b + 4];
      const ph = reefSchoolMeta[b + 5];
      const sc = reefSchoolMeta[b + 6];

      const ang = elapsed * spd + ph;
      const px = cx + Math.cos(ang) * rad;
      const pz = cz + Math.sin(ang) * rad;
      const py = cy + Math.sin(elapsed * 2.1 + ph) * 0.18;
      const tx = -Math.sin(ang) * spd;
      const tz = Math.cos(ang) * spd;

      reefSchoolDummy.position.set(px, py, pz);
      reefSchoolDummy.rotation.set(0, Math.atan2(tx, tz), 0);
      reefSchoolDummy.scale.setScalar(sc);
      reefSchoolDummy.updateMatrix();
      reefSchoolInstanced.setMatrixAt(i, reefSchoolDummy.matrix);
      updatedAny = true;
    }
    if (updatedAny) {
      reefSchoolInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  // [정면 물속 하늘 전용 · 아담하고 반짝이는 은빛·파스텔 제비꼬리 치어 떼 군무 (26편대 × 18마리 = 468마리, 드로우콜 1회!)]
  // 크기를 기존의 절반 이하(14~20cm 초소형 치어)로 줄이고 제비꼬리 살랑임과 은백색 배 반사광을 적용해 돌맹이 느낌을 100% 해소!
  function buildCanopySkyFishSchools(THREE) {
    const schoolCount = 26;
    const perSchool = 18;
    const totalFish = schoolCount * perSchool;

    const skyFishGeo = getSleekMinnowGeometry(THREE).clone();
    const swimPhases = new Float32Array(totalFish);
    for (let i = 0; i < totalFish; i++) swimPhases[i] = (i * 2.13) % 6.283;
    skyFishGeo.setAttribute('aSwimPhase', new THREE.InstancedBufferAttribute(swimPhases, 1));

    const skyFishMat = createShimmeringMinnowMaterial(THREE, 'rider_sleek_minnow_sky_v1');

    canopySkySchoolInstanced = new THREE.InstancedMesh(skyFishGeo, skyFishMat, totalFish);
    canopySkySchoolInstanced.frustumCulled = false;
    canopySkySchoolDummy = new THREE.Object3D();
    canopySkySchoolGroups = [];
    canopySkySchoolFishMeta = new Float32Array(totalFish * 6);

    const skyPalettes = [
      new THREE.Color('#7dd3fc'), // 사파이어 블루 파랑돔 치어
      new THREE.Color('#a5f3fc'), // 은청색 멸치·청어 별무리
      new THREE.Color('#fbcfe8'), // 연분홍 벚꽃 자리돔 치어
      new THREE.Color('#fde68a'), // 샴페인 골드 나비치어
      new THREE.Color('#6ee7b7'), // 에메랄드 민트 은어 치어
      new THREE.Color('#ddd6fe')  // 라벤더 진주 치어
    ];

    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();
    let fCursor = 0;

    for (let s = 0; s < schoolCount; s++) {
      const u = 0.026 + (s / schoolCount) * 0.916;
      const pt = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u);
      tan.y = 0;
      tan.normalize();
      side.crossVectors(tan, up).normalize();

      const baseLat = ((s % 3) - 1) * 4.0;
      const cx = pt.x + side.x * baseLat;
      const cz = pt.z + side.z * baseLat;
      const cy = pt.y + 4.5 + (s % 4) * 1.35;
      const spanSide = 9.2 + (s % 3) * 2.2;
      const spanAlong = 7.0 + (s % 2) * 2.6;
      const spanUp = 1.20 + (s % 3) * 0.40;
      const speed = (0.35 + (s % 4) * 0.05) * (s % 2 === 0 ? 1 : -1);
      const phase = s * 1.43;

      canopySkySchoolGroups.push({
        cx, cy, cz,
        sideX: side.x, sideZ: side.z,
        tanX: tan.x, tanZ: tan.z,
        spanSide, spanAlong, spanUp,
        speed, phase,
        startIdx: fCursor,
        count: perSchool,
        wasVisible: true
      });

      const baseCol = skyPalettes[s % skyPalettes.length];
      const subCol = skyPalettes[(s + 1) % skyPalettes.length];

      for (let f = 0; f < perSchool; f++) {
        const mBase = fCursor * 6;
        const r1 = riderHash01(fCursor * 11.7 + 3.1);
        const r2 = riderHash01(fCursor * 23.3 + 7.9);
        const r3 = riderHash01(fCursor * 37.9 + 1.7);

        // 오밀조밀하고 아담하게 뭉쳐 헤엄치는 치어 떼 스케일(0.54 ~ 0.82 -> 몸길이 약 14~20cm!)
        canopySkySchoolFishMeta[mBase + 0] = f * 0.055 + r1 * 0.028;
        canopySkySchoolFishMeta[mBase + 1] = (r1 - 0.5) * 1.85;
        canopySkySchoolFishMeta[mBase + 2] = (r2 - 0.5) * 1.05;
        canopySkySchoolFishMeta[mBase + 3] = (r3 - 0.5) * 1.25;
        canopySkySchoolFishMeta[mBase + 4] = 0.54 + r2 * 0.28;
        canopySkySchoolFishMeta[mBase + 5] = r3 * Math.PI * 2;

        canopySkySchoolInstanced.setColorAt(fCursor, f % 4 === 0 ? subCol : baseCol);
        canopySkySchoolDummy.position.set(cx, cy, cz);
        canopySkySchoolDummy.scale.setScalar(canopySkySchoolFishMeta[mBase + 4]);
        canopySkySchoolDummy.updateMatrix();
        canopySkySchoolInstanced.setMatrixAt(fCursor, canopySkySchoolDummy.matrix);
        fCursor++;
      }
    }

    if (canopySkySchoolInstanced.instanceColor) {
      canopySkySchoolInstanced.instanceColor.needsUpdate = true;
    }
    canopySkySchoolInstanced.instanceMatrix.needsUpdate = true;
    riderScene.add(canopySkySchoolInstanced);
  }

  function updateCanopySkyFishSchools(elapsed, fx, fz) {
    if (!canopySkySchoolInstanced || !canopySkySchoolGroups || !canopySkySchoolFishMeta || !canopySkySchoolDummy) return;
    const visRadius = riderIsMobileCached ? 125 : 165;
    const visDistSq = visRadius * visRadius;
    let updatedAny = false;

    for (let s = 0; s < canopySkySchoolGroups.length; s++) {
      const grp = canopySkySchoolGroups[s];
      const dx = grp.cx - fx;
      const dz = grp.cz - fz;
      const inRange = (dx * dx + dz * dz) <= visDistSq;

      if (!inRange) {
        if (grp.wasVisible) {
          grp.wasVisible = false;
          for (let f = 0; f < grp.count; f++) {
            const idx = grp.startIdx + f;
            canopySkySchoolDummy.position.set(grp.cx, -999, grp.cz);
            canopySkySchoolDummy.scale.setScalar(0.001);
            canopySkySchoolDummy.updateMatrix();
            canopySkySchoolInstanced.setMatrixAt(idx, canopySkySchoolDummy.matrix);
          }
          updatedAny = true;
        }
        continue;
      }

      grp.wasVisible = true;
      for (let f = 0; f < grp.count; f++) {
        const idx = grp.startIdx + f;
        const mb = idx * 6;
        const lag = canopySkySchoolFishMeta[mb + 0];
        const sideOff = canopySkySchoolFishMeta[mb + 1];
        const upOff = canopySkySchoolFishMeta[mb + 2];
        const alongOff = canopySkySchoolFishMeta[mb + 3];
        const sc = canopySkySchoolFishMeta[mb + 4];
        const wig = canopySkySchoolFishMeta[mb + 5];

        // 급격히 꺾이는 8자 회전을 없애고, 완만한 타원 궤적 + 진행 방향 정렬 대열 오프셋으로 실크처럼 유영!
        const t = (elapsed - lag) * grp.speed + grp.phase;
        const sinT = Math.sin(t);
        const cosT = Math.cos(t);

        const cLat = cosT * grp.spanSide;
        const cAlong = sinT * grp.spanAlong;

        const dLat = -sinT * grp.spanSide * grp.speed;
        const dAlong = cosT * grp.spanAlong * grp.speed;
        const vx = grp.sideX * dLat + grp.tanX * dAlong;
        const vz = grp.sideZ * dLat + grp.tanZ * dAlong;
        const vy = Math.cos(t * 1.35 + wig * 0.25) * grp.spanUp * 1.35 * grp.speed;

        const hSpd = Math.hypot(vx, vz) || 0.001;
        const dirX = vx / hSpd;
        const dirZ = vz / hSpd;
        const rightX = -dirZ;
        const rightZ = dirX;

        const px = grp.cx + grp.sideX * cLat + grp.tanX * cAlong + rightX * sideOff + dirX * alongOff;
        const pz = grp.cz + grp.sideZ * cLat + grp.tanZ * cAlong + rightZ * sideOff + dirZ * alongOff;
        const py = grp.cy + Math.sin(t * 1.35 + wig * 0.25) * grp.spanUp + upOff + Math.sin(elapsed * 2.2 + wig) * 0.09;

        const yaw = Math.atan2(vx, vz);
        const pitch = clamp(-Math.atan2(vy, hSpd) * 0.65, -0.32, 0.32);

        canopySkySchoolDummy.position.set(px, py, pz);
        canopySkySchoolDummy.rotation.set(pitch, yaw, 0);
        canopySkySchoolDummy.scale.setScalar(sc);
        canopySkySchoolDummy.updateMatrix();
        canopySkySchoolInstanced.setMatrixAt(idx, canopySkySchoolDummy.matrix);
      }
      updatedAny = true;
    }

    if (updatedAny) {
      canopySkySchoolInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  function buildAmbientWaterParticles(THREE) {
    // 1) 먼 바다 공간의 은은한 미세 부유 기포
    const bCount = 64;
    const bPos = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      bPos[i * 3] = (Math.random() - 0.5) * 86;
      bPos[i * 3 + 1] = -16 + Math.random() * 14.5;
      bPos[i * 3 + 2] = (Math.random() - 0.5) * 86;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    ambientBubbles = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        size: 0.18,
        map: sharedGlassBubbleTex || sharedBubbleTex || null,
        transparent: true,
        alphaTest: 0.01,
        opacity: 0.38,
        depthWrite: false
      })
    );
    riderScene.add(ambientBubbles);

    // 2) 수영할 때 내 양옆과 위아래로 자연스럽게 떠오르며 사르르 스쳐 지나가는 투명 유리 물방울 (정면 시야 중앙 반경 1.9m는 깨끗하게 비움!)
    const makeStreamLayer = (count, ptSize, ptOpacity) => {
      const pos = new Float32Array(count * 3);
      const meta = new Float32Array(count * 5); // [baseX, y, z, riseSpd, phase]
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 1.95 + Math.random() * 9.8;
        const lx = Math.cos(ang) * rad;
        const ly = (Math.random() - 0.45) * 9.2;
        const lz = -8.0 + Math.random() * 34.0;
        meta[i * 5] = lx;
        meta[i * 5 + 1] = ly;
        meta[i * 5 + 2] = lz;
        meta[i * 5 + 3] = 0.45 + Math.random() * 0.75;
        meta[i * 5 + 4] = Math.random() * Math.PI * 2;
        pos[i * 3] = lx;
        pos[i * 3 + 1] = ly;
        pos[i * 3 + 2] = lz;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          size: ptSize,
          map: sharedGlassBubbleTex || sharedBubbleTex || null,
          color: 0xffffff,
          transparent: true,
          alphaTest: 0.01,
          opacity: ptOpacity,
          depthWrite: false
        })
      );
      pts.frustumCulled = false;
      riderScene.add(pts);
      return { pts, meta };
    };

    const smallLayer = makeStreamLayer(42, 0.20, 0.56);
    naturalSmallBubbles = smallLayer.pts;
    naturalSmallMeta = smallLayer.meta;

    const medLayer = makeStreamLayer(22, 0.36, 0.62);
    naturalMedBubbles = medLayer.pts;
    naturalMedMeta = medLayer.meta;
  }

  function updateNaturalStreamBubbles(dt, elapsed) {
    const isActiveRace = Boolean(race && (phase === 'countdown' || phase === 'racing' || phase === 'finish_cine' || phase === 'paused'));
    const anchorPos = isActiveRace ? race.pos : (mountRig ? mountRig.position : null);
    if (!anchorPos) return;
    const anchorYaw = isActiveRace ? race.yaw : 0;
    const swimSpd = (race && (phase === 'racing' || phase === 'finish_cine')) ? race.speed : 0.6;

    const stepLayer = (pts, meta, spdMul) => {
      if (!pts || !meta) return;
      pts.position.copy(anchorPos);
      pts.rotation.set(0, anchorYaw, 0);
      const attr = pts.geometry.attributes.position;
      const arr = attr.array;
      const n = meta.length / 5;
      for (let i = 0; i < n; i++) {
        const b = i * 5;
        let ly = meta[b + 1] + meta[b + 3] * dt;
        let lz = meta[b + 2] - swimSpd * spdMul * dt;
        if (ly > 5.0) ly = -4.6;
        if (lz < -9.5) {
          lz += 35.5;
          ly = (Math.random() - 0.45) * 9.0;
        }
        meta[b + 1] = ly;
        meta[b + 2] = lz;
        const ph = meta[b + 4];
        arr[i * 3] = meta[b] + Math.sin(elapsed * 1.9 + ph) * 0.24;
        arr[i * 3 + 1] = ly;
        arr[i * 3 + 2] = lz;
      }
      attr.needsUpdate = true;
    };

    stepLayer(naturalSmallBubbles, naturalSmallMeta, 0.72);
    stepLayer(naturalMedBubbles, naturalMedMeta, 0.86);
  }

  function buildHydroSlipstreamEffects(THREE) {
    hydroSlipstreamGroup = new THREE.Group();
    hydroSlipstreamGroup.visible = false;

    const slipGeo = new THREE.ConeGeometry(1.52, 4.2, 26, 1, true);
    slipGeo.rotateX(Math.PI / 2);
    slipGeo.translate(0, 0.14, 0.42);
    const slipShell = new THREE.Mesh(
      slipGeo,
      new THREE.MeshBasicMaterial({
        map: sharedSlipstreamTex || null,
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const innerGeo = new THREE.ConeGeometry(1.12, 3.2, 22, 1, true);
    innerGeo.rotateX(Math.PI / 2);
    innerGeo.translate(0, 0.14, 0.55);
    const innerShell = new THREE.Mesh(
      innerGeo,
      new THREE.MeshBasicMaterial({
        map: sharedSlipstreamTex || null,
        color: 0x99f6e4,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    hydroSlipstreamGroup.add(slipShell, innerShell);
    hydroSlipstreamGroup.userData = { slipShell, innerShell };
    mountRig.add(hydroSlipstreamGroup);
  }

  // 수중 질주(부스터) 발동 시 유체 굴절 셰이더 기반의 입체 물결 파문 고리 생성! (고정 8슬롯 풀 재사용)
  function spawnShockwaveBubbleRing(pos, yaw, colorHex = 0x7dd3fc, scaleMul = 1.0) {
    if (!riderScene || riderShockwavePool.length === 0) return;
    const len = riderShockwavePool.length;
    let slot = null;
    let oldest = riderShockwavePool[0];
    let minLife = Infinity;
    for (let k = 0; k < len; k++) {
      const idx = (riderShockwavePoolCursor + k) % len;
      const cur = riderShockwavePool[idx];
      if (!cur.active) {
        slot = cur;
        riderShockwavePoolCursor = (idx + 1) % len;
        break;
      }
      if (cur.life < minLife) {
        minLife = cur.life;
        oldest = cur;
      }
    }
    if (!slot) {
      slot = oldest;
      riderShockwavePoolCursor = (riderShockwavePoolCursor + 1) % len;
    }
    slot.active = true;
    slot.life = 0.52;
    slot.maxLife = 0.52;
    slot.growRate = 3.6 * scaleMul;
    if (slot.mat && slot.mat.uniforms) {
      slot.mat.uniforms.uPhase.value = Math.random() * 6.28;
      slot.mat.uniforms.uOpacityMul.value = 0.85;
    }
    slot.mesh.position.set(pos.x - Math.sin(yaw) * 0.65, pos.y + 0.12, pos.z - Math.cos(yaw) * 0.65);
    slot.mesh.rotation.set(0, yaw, 0);
    slot.mesh.scale.setScalar(0.38 * scaleMul);
    slot.mesh.visible = true;
  }

  // 수중 질주(부스터) 중 양쪽 지느러미·꼬리 끝에서 나선형(더블 헬릭스)으로 휘감기며 뿜어져 나오는 유리 물방울 소용돌이!
  function spawnHelixBoostBubbles(pos, yaw, pitch, elapsed, isFullBoost) {
    if (!riderScene || riderBubblePool.length === 0) return;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const strands = isFullBoost ? 2 : 1;
    const helixR = isFullBoost ? 0.68 : 0.45;
    const spinSpeed = isFullBoost ? 17.5 : 12.0;
    const texMap = sharedGlassBubbleTex || sharedBubbleTex || null;
    const op = isFullBoost ? 0.82 : 0.58;
    const life = isFullBoost ? 0.48 : 0.34;

    for (let s = 0; s < strands; s++) {
      const ang = elapsed * spinSpeed + s * Math.PI;
      const localX = Math.cos(ang) * helixR;
      const localY = Math.sin(ang) * helixR * 0.78;
      const sz = (isFullBoost ? 0.18 : 0.13) + Math.random() * 0.12;
      const tangX = -Math.sin(ang) * 1.35;
      const tangY = Math.cos(ang) * 1.05;
      emitRiderBubble(
        texMap,
        s === 0 ? 0x99f6e4 : 0xe0fafe,
        op,
        sz,
        pos.x - fwdX * 1.05 + rightX * localX,
        pos.y + 0.08 + localY + Math.sin(pitch) * 0.4,
        pos.z - fwdZ * 1.05 + rightZ * localX,
        rightX * tangX - fwdX * 1.8,
        tangY + 0.55,
        rightZ * tangX - fwdZ * 1.8,
        life
      );
    }
  }

  function spawnSwimBubbles(pos, yaw, roll, count, isBoost, isCarving) {
    if (!riderScene || riderBubblePool.length === 0) return;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const texMap = sharedGlassBubbleTex || sharedBubbleTex || null;
    for (let i = 0; i < count; i++) {
      const finTip = isCarving ? ((i % 2 === 0 ? 1 : -1) * 0.68) : ((Math.random() - 0.5) * 0.55);
      const sz = 0.11 + Math.random() * 0.09;
      emitRiderBubble(
        texMap,
        0xffffff,
        0.48,
        sz,
        pos.x - sinY * 1.15 + cosY * finTip,
        pos.y + Math.sin(roll) * finTip * 0.3 + (Math.random() - 0.4) * 0.24,
        pos.z - cosY * 1.15 - sinY * finTip,
        (Math.random() - 0.5) * 0.32,
        0.55 + Math.random() * 0.65,
        (Math.random() - 0.5) * 0.32,
        0.34
      );
    }
  }

  function spawnWallSplashBubbles(pos, count = 10) {
    if (!riderScene || riderBubblePool.length === 0) return;
    const texMap = sharedBubbleTex || sharedGlassBubbleTex || null;
    for (let i = 0; i < count; i++) {
      const sz = 0.20 + Math.random() * 0.20;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 4.0;
      emitRiderBubble(
        texMap,
        0xe0fafe,
        0.82,
        sz,
        pos.x,
        pos.y,
        pos.z,
        Math.cos(a) * spd,
        0.8 + Math.random() * 2.8,
        Math.sin(a) * spd,
        0.44 + Math.random() * 0.16
      );
    }
  }

  function syncOceanAtmosphereByProgress(u) {
    if (!riderScene || !colCurBg || !biomeThemes || biomeThemes.length < 5) return;

    // 5개 수중 바이옴(에메랄드 여울 -> 노을 유적 라군 -> 북극 수정 유빙 -> 심해 발광 해구 -> 벚꽃 진주 결승길) 연속 블렌딩!
    let idxA = 0, idxB = 0, blendT = 0.0;
    if (u < 0.095) {
      idxA = 0; idxB = 0; blendT = 0.0;
    } else if (u < 0.150) {
      idxA = 0; idxB = 1; blendT = smoothstep(0.095, 0.150, u);
    } else if (u < 0.430) {
      idxA = 1; idxB = 1; blendT = 0.0;
    } else if (u < 0.480) {
      idxA = 1; idxB = 2; blendT = smoothstep(0.430, 0.480, u);
    } else if (u < 0.620) {
      idxA = 2; idxB = 2; blendT = 0.0;
    } else if (u < 0.670) {
      idxA = 2; idxB = 3; blendT = smoothstep(0.620, 0.670, u);
    } else if (u < 0.800) {
      idxA = 3; idxB = 3; blendT = 0.0;
    } else if (u < 0.850) {
      idxA = 3; idxB = 4; blendT = smoothstep(0.800, 0.850, u);
    } else {
      idxA = 4; idxB = 4; blendT = 0.0;
    }

    const thA = biomeThemes[idxA];
    const thB = biomeThemes[idxB];

    colCurBg.copy(thA.fog).lerp(thB.fog, blendT);
    riderScene.background = colCurBg;

    if (riderScene.fog) {
      riderScene.fog.color.copy(colCurBg);
      riderScene.fog.near = thA.fogNear * (1 - blendT) + thB.fogNear * blendT;
      riderScene.fog.far = thA.fogFar * (1 - blendT) + thB.fogFar * blendT;
      riderGpuFloraFogNearUniform.value = riderScene.fog.near;
      riderGpuFloraFogFarUniform.value = riderScene.fog.far;
    }
    if (riderDomeUniforms) {
      riderDomeUniforms.uHorizonCol.value.copy(colCurBg);
      riderDomeUniforms.uLowSkyCol.value.copy(thA.lowSky).lerp(thB.lowSky, blendT);
      riderDomeUniforms.uMidSkyCol.value.copy(thA.midSky).lerp(thB.midSky, blendT);
      riderDomeUniforms.uZenithCol.value.copy(thA.zenith).lerp(thB.zenith, blendT);
      riderDomeUniforms.uWaveCol.value.copy(thA.wave).lerp(thB.wave, blendT);
      riderDomeUniforms.uSunsetGlow.value = thA.sunsetGlow * (1 - blendT) + thB.sunsetGlow * blendT;
    }
    if (riderFarFloorMat) {
      riderFarFloorMat.color.copy(thA.floor).lerp(thB.floor, blendT);
    }
    if (riderAmbientLight) {
      riderAmbientLight.color.copy(thA.ambCol).lerp(thB.ambCol, blendT);
      riderAmbientLight.intensity = thA.ambInt * (1 - blendT) + thB.ambInt * blendT;
    }
    if (riderHemiLight) {
      riderHemiLight.color.copy(thA.hemiSky).lerp(thB.hemiSky, blendT);
      riderHemiLight.groundColor.copy(thA.hemiGnd).lerp(thB.hemiGnd, blendT);
      riderHemiLight.intensity = thA.hemiInt * (1 - blendT) + thB.hemiInt * blendT;
    }
    if (riderSunLight) {
      riderSunLight.color.copy(thA.sun).lerp(thB.sun, blendT);
      riderSunLight.intensity = thA.sunInt * (1 - blendT) + thB.sunInt * blendT;
    }
    if (riderBounceLight) {
      riderBounceLight.color.copy(thA.bounce).lerp(thB.bounce, blendT);
    }
  }

  function updateEffectsAndParticles(dt, elapsed) {
    for (let i = 0; i < riderShockwavePool.length; i++) {
      const r = riderShockwavePool[i];
      if (!r || !r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.life = 0;
        r.mesh.visible = false;
      } else {
        r.mesh.scale.setScalar(r.mesh.scale.x + r.growRate * dt);
        const fade = clamp(r.life / r.maxLife, 0, 1);
        if (r.isShaderRing && r.mat && r.mat.uniforms) {
          r.mat.uniforms.uOpacityMul.value = fade * 0.85;
        } else if (r.mesh.material) {
          r.mesh.material.opacity = fade * 0.65;
        }
      }
    }

    for (let i = 0; i < riderBubblePool.length; i++) {
      const b = riderBubblePool[i];
      if (!b || !b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.life = 0;
        b.sprite.visible = false;
      } else {
        b.sprite.position.x += b.vx * dt;
        b.sprite.position.y += b.vy * dt;
        b.sprite.position.z += b.vz * dt;
        const maxOp = b.baseOpacity || 0.75;
        b.mat.opacity = clamp(b.life * 2.2, 0, maxOp);
      }
    }

    if (floorCausticMat1 && floorCausticMat1.map) {
      floorCausticMat1.map.offset.x = (elapsed * 0.028) % 1;
      floorCausticMat1.map.offset.y = (elapsed * 0.042) % 1;
    }
    if (floorCausticMat2 && floorCausticMat2.map) {
      floorCausticMat2.map.offset.x = -(elapsed * 0.024) % 1;
      floorCausticMat2.map.offset.y = (elapsed * 0.032) % 1;
    }

    const focusPos = (race && race.pos) ? race.pos : (riderCamera ? riderCamera.position : null);
    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;
    const visCullSq = 92 * 92;
    const animCullSq = 64 * 64;
    const swellT = elapsed * 0.85;

    for (let i = 0; i < riderKelpEntries.length; i++) {
      const kp = riderKelpEntries[i];
      if (!kp || !kp.root) continue;
      const dx = kp.x - fx;
      const dz = kp.z - fz;
      const d2 = dx * dx + dz * dz;
      const shouldShow = d2 <= visCullSq;
      if (kp.root.visible !== shouldShow) kp.root.visible = shouldShow;
      if (!shouldShow || d2 > animCullSq || !kp.stalks) continue;

      const spatialLag = kp.x * 0.075 + kp.z * 0.055;
      const baseT = elapsed * (kp.speed || 1.0) + (kp.phase || 0) + spatialLag;
      const leanZ = Math.sin(swellT * 0.9 + spatialLag) * 0.07;
      const leanX = Math.cos(swellT * 0.76 - spatialLag) * 0.048;

      let partRotX = 0;
      let partRotZ = 0;
      if (d2 < 5.0 * 5.0) {
        const dist = Math.max(0.1, Math.sqrt(d2));
        const pushFactor = (1 - dist / 5.0) * 0.36;
        partRotZ = -(dx / dist) * pushFactor;
        partRotX = (dz / dist) * pushFactor;
      }

      for (let s = 0; s < kp.stalks.length; s++) {
        const st = kp.stalks[s];
        const wAng = baseT + st.offset;
        st.seg1.rotation.z = leanZ * 0.6 + Math.sin(wAng) * 0.13 + partRotZ * 0.65;
        st.seg1.rotation.x = leanX * 0.6 + Math.cos(wAng * 0.77) * 0.08 + partRotX * 0.65;
        st.seg2.rotation.z = leanZ * 0.9 + Math.sin(wAng - 0.92) * 0.20 + partRotZ;
        st.seg2.rotation.x = leanX * 0.9 + Math.cos(wAng * 0.77 - 0.92) * 0.115 + partRotX;
        st.seg3.rotation.z = leanZ * 1.15 + Math.sin(wAng - 1.85) * 0.26 + partRotZ * 1.25;
        st.seg3.rotation.x = leanX * 1.15 + Math.cos(wAng * 0.77 - 1.85) * 0.14 + partRotX * 1.25;
      }
    }

    for (let i = 0; i < riderSwayEntries.length; i++) {
      const sw = riderSwayEntries[i];
      if (!sw) continue;
      const visTarget = sw.root || sw.group || sw.mesh;
      const swGrp = sw.group || sw.root || sw.mesh;
      if (!visTarget || !swGrp) continue;
      const dx = sw.x - fx;
      const dz = sw.z - fz;
      const d2 = dx * dx + dz * dz;
      const shouldShow = d2 <= visCullSq;
      if (visTarget.visible !== shouldShow) visTarget.visible = shouldShow;
      if (!shouldShow || d2 > animCullSq) continue;

      if (sw.isBubbleVent && Array.isArray(sw.bubbles)) {
        for (let bIdx = 0; bIdx < sw.bubbles.length; bIdx++) {
          const b = sw.bubbles[bIdx];
          const curH = (b.baseH + elapsed * b.riseSpeed) % b.maxH;
          b.mesh.position.y = curH;
          b.mesh.position.x = b.baseX + Math.sin(elapsed * 2.1 + b.phase + curH * 0.65) * 0.15;
          b.mesh.position.z = b.baseZ + Math.cos(elapsed * 1.85 + b.phase + curH * 0.65) * 0.15;
        }
        continue;
      }

      const w1 = elapsed * (sw.speed || 1.1) + (sw.phase || 0);
      swGrp.rotation.z = Math.sin(w1) * 0.11;
      swGrp.rotation.x = Math.cos(w1 * 0.82) * 0.07;
    }

    // 자연스럽게 스쳐 지나가는 투명 유리 물방울 + 엔젤링 물고리 + 물섬 자유 유영 해양 생태계 + 산호초 열대어 떼 업데이트
    updateNaturalStreamBubbles(dt, elapsed);
    updateAngelBubbleRings(dt, elapsed, fx, fz);
    updateWildOceanEcosystem(dt, elapsed, fx, fz);
    updateCoralHillReefSchools(elapsed, fx, fz);
    updateCanopySkyFishSchools(elapsed, fx, fz);

    if (caveBioPlankton) {
      const curU = race ? race.curU : 0;
      caveBioPlankton.visible = curU >= 0.56 && curU <= 0.90;
      if (caveBioPlankton.visible) {
        caveBioPlankton.position.y = Math.sin(elapsed * 1.3) * 0.35;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 내 물고기 + 내 다이버 캐릭터 탑승 모델 조립 (정품 파스텔 림 셰이더 100% 보존 -> 첫 0.0초부터 얼굴 화사함 유지!)
  // ---------------------------------------------------------------------------
  function computeMountBuildSig(fishData) {
    const pCfg = (app && app.player && app.player.config) ? app.player.config : {};
    const activeCrownType = (app && app.player && app.player.crownType) ? app.player.crownType : 'none';
    const charPart = [
      pCfg.skin || '',
      pCfg.hairStyle || '',
      pCfg.hairColor || '',
      pCfg.eyeStyle || '',
      pCfg.outfit || '',
      pCfg.headgear || '',
      pCfg.floatie || '',
      pCfg.crownPref || '',
      activeCrownType
    ].join('|');
    if (!fishData) return `none::${charPart}`;
    const fishPart = [
      fishData.id || '',
      fishData.species || '',
      fishData.primary || fishData.color1 || '',
      fishData.secondary || fishData.color2 || '',
      fishData.accent || fishData.color3 || '',
      fishData.pattern || '',
      fishData.finStyle || '',
      fishData.accessory || fishData.acc || '',
      fishData.eyeType || ''
    ].join('|');
    return `${fishPart}::${charPart}`;
  }

  function disposeRiderDiverSafely() {
    if (!riderDiver) return;
    const grp = riderDiver.group;
    riderDiver = null;
    if (!grp) return;
    if (grp.parent) grp.parent.remove(grp);
    if (app && typeof app._disposeAvatarObject3D === 'function') {
      try { app._disposeAvatarObject3D(grp); } catch (e) {}
    }
  }

  function rebuildMountVisuals(fishData) {
    ensureRider3DScene();
    const THREE = window.THREE;
    const nextSig = computeMountBuildSig(fishData);
    const hasValidExisting = fishData
      ? Boolean(fishMeshRoot && riderDiver && riderDiver.group && riderDiver.group.parent === swimBankPivot)
      : Boolean(!fishMeshRoot && riderDiver && riderDiver.group && riderDiver.group.parent === swimBankPivot);
    if (lastMountBuildSig === nextSig && hasValidExisting) {
      swimBankPivot.rotation.set(0, 0, 0);
      syncMountVisibilityByCamera();
      return;
    }

    if (fishMeshRoot && app && app.world && typeof app.world.disposeCustomFishMesh === 'function') {
      if (fishMeshRoot.parent) fishMeshRoot.parent.remove(fishMeshRoot);
      try { app.world.disposeCustomFishMesh(fishMeshRoot); } catch (e) {}
    }
    disposeRiderDiverSafely();
    while (swimBankPivot.children.length > 0) {
      swimBankPivot.remove(swimBankPivot.children[0]);
    }
    swimBankPivot.rotation.set(0, 0, 0);
    fishMeshRoot = null;
    lastMountBuildSig = nextSig;

    if (!fishData) {
      if (window.Game && typeof window.Game.CuteCharacter === 'function') {
        const pCfg = (app && app.player && app.player.config) ? Object.assign({}, app.player.config) : {};
        riderDiver = new window.Game.CuteCharacter(pCfg);
        if (app && app.player && typeof riderDiver.setCrownType === 'function') {
          riderDiver.setCrownType(app.player.crownType || 'none');
        }
        riderDiver.group.position.set(0, 0.16, 0);
        swimBankPivot.add(riderDiver.group);
      }
      syncMountVisibilityByCamera();
      return;
    }

    const targetFish = fishData;
    if (app && app.world && typeof app.world.buildCustomFishMesh === 'function') {
      const built = app.world.buildCustomFishMesh(Object.assign({}, targetFish, { stage: 'adult' }));
      fishMeshRoot = (built && built.root) ? built.root : built;
    }
    if (!fishMeshRoot) {
      fishMeshRoot = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 2.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
      );
      fishMeshRoot.rotation.x = Math.PI / 2;
    }
    fishMeshRoot.scale.setScalar(1.58);
    if (app && typeof app._syncCustomFishRideHideNodes === 'function') {
      try { app._syncCustomFishRideHideNodes(fishMeshRoot, true); } catch (e) {}
    }
    swimBankPivot.add(fishMeshRoot);

    if (window.Game && typeof window.Game.CuteCharacter === 'function') {
      const pCfg = (app && app.player && app.player.config) ? Object.assign({}, app.player.config) : {};
      riderDiver = new window.Game.CuteCharacter(pCfg);
      if (app && app.player && typeof riderDiver.setCrownType === 'function') {
        riderDiver.setCrownType(app.player.crownType || 'none');
      }
      const sp = (targetFish && targetFish.species) || 'shark';
      const seatY = sp === 'manta' ? 0.26 : (sp === 'turtle' ? 0.58 : (sp === 'puffer' ? 0.62 : 0.40));
      const seatZ = sp === 'shark' ? -0.18 : -0.04;
      riderDiver.group.position.set(0, seatY, seatZ);
      swimBankPivot.add(riderDiver.group);
    }

    syncMountVisibilityByCamera();
  }

  function syncMountVisibilityByCamera() {
    if (riderDiver && riderDiver.group) {
      if (riderSubDrawer === 'fish') {
        riderDiver.group.visible = false;
        return;
      }
      riderDiver.group.visible = (phase === 'lobby' || phase === 'result' || phase === 'finish_cine') || (cameraMode === 'third');
    }
  }

  function hookPlayerApplyConfigOnce() {
    if (!app || !app.player || typeof app.player.applyConfig !== 'function' || app.player._msRiderApplyHooked) return;
    const origApply = app.player.applyConfig.bind(app.player);
    app.player._msRiderApplyHooked = true;
    app.player.applyConfig = function (partial) {
      const res = origApply(partial);
      if (isOpen && phase === 'lobby') {
        syncRiderDiverAppearanceLive();
      }
      return res;
    };
    if (typeof app.player.setCrownType === 'function' && !app.player._msRiderCrownHooked) {
      const origSetCrown = app.player.setCrownType.bind(app.player);
      app.player._msRiderCrownHooked = true;
      app.player.setCrownType = function (cType) {
        const r = origSetCrown(cType);
        if (isOpen && riderDiver && typeof riderDiver.setCrownType === 'function') {
          riderDiver.setCrownType(app.player.crownType || 'none');
          prewarmObjectTextures(riderDiver.group);
        }
        return r;
      };
    }
  }

  function prewarmObjectTextures(rootObj) {
    if (!app || !app.renderer || !rootObj || typeof app.renderer.initTexture !== 'function') return;
    try {
      rootObj.traverse(obj => {
        if ((obj.isMesh || obj.isPoints || obj.isSprite) && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let i = 0; i < mats.length; i++) {
            const m = mats[i];
            if (m && m.map) { try { app.renderer.initTexture(m.map); } catch (e) {} }
            if (m && m.emissiveMap) { try { app.renderer.initTexture(m.emissiveMap); } catch (e) {} }
          }
        }
      });
    } catch (e) {}
  }

  function syncRiderDiverAppearanceLive() {
    if (!app || !app.player || !app.player.config || !riderDiver || typeof riderDiver.applyConfig !== 'function') return;
    try {
      riderDiver.applyConfig(Object.assign({}, app.player.config));
      if (typeof riderDiver.setCrownType === 'function') {
        riderDiver.setCrownType(app.player.crownType || 'none');
      }
      prewarmObjectTextures(riderDiver.group);
    } catch (e) {}
  }

  function ensureRiderFishSlotStrip() {
    const drawerCard = document.querySelector('#sanctuary-fish-custom-drawer .sanct-custom-drawer-card');
    const drawerHead = document.querySelector('#sanctuary-fish-custom-drawer .sanct-custom-drawer-head');
    if (!drawerCard || !drawerHead) return null;
    let strip = document.getElementById('ms-rider-fish-slot-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'ms-rider-fish-slot-strip';
      strip.className = 'hidden';
      drawerHead.insertAdjacentElement('afterend', strip);
    }
    return strip;
  }

  function renderRiderFishSlotStrip() {
    const strip = ensureRiderFishSlotStrip();
    if (!strip) return;
    if (!isOpen || riderSubDrawer !== 'fish' || !app) {
      strip.classList.add('hidden');
      return;
    }
    const allList = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    const entries = [];
    for (let i = 0; i < allList.length; i++) {
      const f = allList[i];
      if (f && f.stage !== 'egg' && !f.justHatchedOnCradle) {
        entries.push({ fish: f, idx: i });
      }
    }
    if (entries.length <= 1) {
      strip.classList.add('hidden');
      return;
    }
    strip.classList.remove('hidden');
    strip.innerHTML = '';
    const stageKo = { baby: '아기', youth: '청년', adult: '성체' };
    entries.forEach(({ fish, idx }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-rider-fish-slot-pill' + (app.selectedMyFishIndex === idx ? ' active' : '');
      const nm = fish.name || (SPECIES_LABELS_KO[fish.species] || '내 물고기');
      const st = stageKo[fish.stage] || '단짝';
      btn.innerHTML = `<span>${nm}</span><small>· ${st}</small>`;
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (app.selectedMyFishIndex === idx) return;
        if (app.sound && typeof app.sound.playPop === 'function') app.sound.playPop();
        app.selectedMyFishIndex = idx;
        if (fish.stage === 'adult') {
          selectedFishId = fish.id;
        }
        app.fishCustomPreviewOverrides = {
          fishId: fish.id,
          bodyColor: fish.bodyColor,
          finColor: fish.finColor,
          eyeStyle: fish.eyeStyle || 'sparkle',
          pattern: fish.pattern,
          finShape: fish.finShape,
          accessory: fish.accessory,
          aura: fish.aura
        };
        app._fishCustomInitialSnapshot = Object.assign({ name: fish.name || '' }, app.fishCustomPreviewOverrides);
        if (fish.stage === 'baby' && app.activeMyFishCustomTab !== 'color' && app.activeMyFishCustomTab !== 'manage') {
          app.activeMyFishCustomTab = 'color';
        } else if (fish.stage === 'youth' && app.activeMyFishCustomTab === 'adult') {
          app.activeMyFishCustomTab = 'youth';
        }
        if (typeof app._renderMyFishModal === 'function') {
          app._renderMyFishModal();
        }
        syncRiderFishCustomPreviewLive(true);
      });
      strip.appendChild(btn);
    });
  }

  function syncRiderFishCustomPreviewLive(forceRebuild = false) {
    if (!isOpen || riderSubDrawer !== 'fish' || !app || !swimBankPivot) return;
    renderRiderFishSlotStrip();
    const fish = (app.myCustomFishes || [])[app.selectedMyFishIndex];
    if (!fish || fish.stage === 'egg') return;

    const ov = (app.fishCustomPreviewOverrides && app.fishCustomPreviewOverrides.fishId === fish.id)
      ? app.fishCustomPreviewOverrides
      : null;
    const renderSpec = ov ? Object.assign({}, fish, ov) : Object.assign({}, fish);
    const sig = [
      renderSpec.id || '',
      renderSpec.species || 'shark',
      renderSpec.stage || 'adult',
      renderSpec.bodyColor || '',
      renderSpec.finColor || '',
      renderSpec.eyeStyle || 'sparkle',
      renderSpec.pattern || '',
      renderSpec.finShape || '',
      renderSpec.accessory || '',
      renderSpec.aura || ''
    ].join('|');

    if (riderDiver && riderDiver.group) {
      riderDiver.group.visible = false;
    }

    if (!forceRebuild && fishMeshRoot && sig === lastFishPreviewSig) return;
    lastFishPreviewSig = sig;

    if (fishMeshRoot) {
      swimBankPivot.remove(fishMeshRoot);
      if (app.world && typeof app.world.disposeCustomFishMesh === 'function') {
        try { app.world.disposeCustomFishMesh(fishMeshRoot); } catch (e) {}
      }
      fishMeshRoot = null;
    }

    if (app.world && typeof app.world.buildCustomFishMesh === 'function') {
      const built = app.world.buildCustomFishMesh(renderSpec);
      fishMeshRoot = (built && built.root) ? built.root : built;
    }
    if (fishMeshRoot) {
      const stageScale = renderSpec.stage === 'baby' ? 1.24 : (renderSpec.stage === 'youth' ? 1.36 : 1.48);
      fishMeshRoot.scale.setScalar(stageScale);
      swimBankPivot.add(fishMeshRoot);
      prewarmObjectTextures(fishMeshRoot);
    }
  }

  function openRiderCharacterWardrobe() {
    if (!isOpen || phase !== 'lobby' || !app || typeof app.openWardrobe !== 'function') return;
    closeRiderCapturePopover();
    hookPlayerApplyConfigOnce();
    riderSubDrawer = 'wardrobe';
    lobbyTurntableYaw = 0;
    document.body.classList.add('mulseom-rider-subdrawer-open');
    syncMountVisibilityByCamera();
    app.openWardrobe();
  }

  function openRiderFishCustomizer() {
    if (!isOpen || phase !== 'lobby' || !app || typeof app.openFishCustomizingDrawer !== 'function') return;
    closeRiderCapturePopover();
    const allList = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    const hatchedIndices = [];
    for (let i = 0; i < allList.length; i++) {
      const f = allList[i];
      if (f && f.stage !== 'egg' && !f.justHatchedOnCradle) {
        hatchedIndices.push(i);
      }
    }
    if (hatchedIndices.length === 0) {
      if (app.sound && typeof app.sound.playPop === 'function') app.sound.playPop();
      if (typeof app.showToast === 'function') {
        app.showToast('🫧', '아직 꾸밀 수 있는 내 물고기가 없어요', '내 해변 조개 요람에서 먼저 아기 물고기를 만나보세요!');
      }
      return;
    }

    let targetIdx = allList.findIndex(f => f && f.id === selectedFishId && f.stage !== 'egg' && !f.justHatchedOnCradle);
    if (targetIdx < 0) targetIdx = hatchedIndices[0];
    app.selectedMyFishIndex = targetIdx;

    riderSubDrawer = 'fish';
    lastFishPreviewSig = '';
    // 얼굴·몸통 무늬·지느러미·머리 장식·오라가 한눈에 모두 보이도록 입체 33도 얼짱 각도로 시작 (드래그 360도 회전 가능!)
    lobbyTurntableYaw = 0.56;
    document.body.classList.add('mulseom-rider-subdrawer-open');
    app.openFishCustomizingDrawer();
    syncRiderFishCustomPreviewLive(true);
  }

  function closeAllRiderSubDrawersSilently() {
    const prevDrawer = riderSubDrawer;
    riderSubDrawer = null;
    lastFishPreviewSig = '';
    document.body.classList.remove('mulseom-rider-subdrawer-open');
    const strip = document.getElementById('ms-rider-fish-slot-strip');
    if (strip) strip.classList.add('hidden');
    if (!app) return;
    if (prevDrawer === 'wardrobe' || app.isWardrobeOpen) {
      app.isWardrobeOpen = false;
      if (typeof app.closeWardrobeUnlockModal === 'function') {
        try { app.closeWardrobeUnlockModal(); } catch (e) {}
      }
      document.body.classList.remove('wardrobe-open', 'start-studio-mode');
      const wp = document.getElementById('wardrobe-panel');
      if (wp) wp.classList.add('hidden');
    }
    if (prevDrawer === 'fish' || app.isFishCustomizingOpen) {
      app.isFishCustomizingOpen = false;
      app.fishCustomPreviewOverrides = null;
      app._fishCustomInitialSnapshot = null;
      document.body.classList.remove('fish-custom-open');
      const cd = document.getElementById('sanctuary-fish-custom-drawer');
      if (cd) cd.classList.add('hidden');
    }
  }

  function handleRiderSubDrawerClosed(kind) {
    riderSubDrawer = null;
    lastFishPreviewSig = '';
    document.body.classList.remove('mulseom-rider-subdrawer-open');
    const strip = document.getElementById('ms-rider-fish-slot-strip');
    if (strip) strip.classList.add('hidden');
    if (!isOpen || phase !== 'lobby') return;

    lobbyTurntableYaw = 0;
    if (kind === 'fish' && app && Array.isArray(app.myCustomFishes)) {
      const curF = app.myCustomFishes[app.selectedMyFishIndex];
      if (curF && curF.stage === 'adult') {
        selectedFishId = curF.id;
      }
    }
    renderLobbyFishAndStats();
    syncMountVisibilityByCamera();
  }

  function toggleCameraViewMode() {
    cameraMode = (cameraMode === 'third') ? 'first' : 'third';
    syncMountVisibilityByCamera();
    announceSectionText(cameraMode === 'first' ? '다이버 시점 (1인칭)' : '수영 시점 (3인칭)');
  }

  // ---------------------------------------------------------------------------
  // 입장 · 대기실 · 주행 · 완주 상태 전환
  // ---------------------------------------------------------------------------
  function openEntryRequest() {
    if (!app && window.oceanApp) app = window.oceanApp;
    ensureDOM();
    if (!isMemberLoggedIn() || getMyAdultFishes().length === 0) {
      selectedMode = 'standard';
      lbTab = 'standard';
    }
    openRiderMinigame();
  }

  function openRiderMinigame() {
    ensureDOM();
    if (app && app.renderer && app.renderer.renderLists && typeof app.renderer.renderLists.dispose === 'function') {
      try { app.renderer.renderLists.dispose(); } catch (e) {}
    }
    ensureRider3DScene();

    if (app) {
      if (app.swimTogetherSession && typeof app.stopSwimTogether === 'function') {
        try { app.stopSwimTogether(); } catch (e) {}
      }
      if (typeof app.closeMyFishLiveHUD === 'function') {
        try { app.closeMyFishLiveHUD(false); } catch (e) {}
      }
      if (typeof app.closeCreatureObservePanel === 'function') {
        try { app.closeCreatureObservePanel(true); } catch (e) {}
      }
      if (window.Game && window.Game.OceanLounge && typeof window.Game.OceanLounge._stopStoneSkip === 'function') {
        try { window.Game.OceanLounge._stopStoneSkip(true); } catch (e) {}
      }
      if (typeof app.clearCarriedMarshmallow === 'function') {
        try { app.clearCarriedMarshmallow(true); } catch (e) {}
      }
      if (app.isPlayerResting && typeof app._standUpFromHotSpring === 'function') {
        try { app._standUpFromHotSpring(false); } catch (e) {}
      }
      if (app.isLyingOnTowel && typeof app.toggleBeachTowelRest === 'function') {
        try { app.toggleBeachTowelRest(true, true); } catch (e) {}
      }
      if (app.isOnJellyfishTrampoline && typeof app.dismountJellyfishTrampoline === 'function') {
        try { app.dismountJellyfishTrampoline(true, true); } catch (e) {}
      }
      prevSpaceBeforeOpen = app.activeSpace || 'public';
      app.isMulseomRiderOpen = true;
      if (typeof app._syncMinigameTop5HudUI === 'function') {
        try { app._syncMinigameTop5HudUI(); } catch (e) {}
      }
      if (app.sound && typeof app.sound.setMulseomRiderMode === 'function') {
        try { app.sound.setMulseomRiderMode(true); } catch (e) {}
      }
      _ensureRiderBgmLifecycle();
      preloadRiderBgmAssets();
      if (typeof app._flushOnlinePoseNow === 'function') {
        try { app._flushOnlinePoseNow(); } catch (e) {}
      }
      if (app.online && typeof app.online.updateProfile === 'function') {
        try { app.online.updateProfile({ space: 'mulseom_rider' }); } catch (e) {}
      }
    }

    const uwOverlay = document.getElementById('underwater-overlay');
    if (uwOverlay) uwOverlay.classList.add('active');

    isOpen = true;
    riderIsMobileCached = isRiderMobileDevice();
    riderAppliedDpr = 0;
    riderAppliedW = 0;
    riderAppliedH = 0;
    document.body.classList.add('mulseom-rider-mode');
    dom.root.classList.remove('hidden');
    syncRiderCameraProjection(true);

    const adults = getMyAdultFishes();
    if (!isMemberLoggedIn() || adults.length === 0) {
      selectedMode = 'standard';
      lbTab = 'standard';
    } else if (adults.length > 0 && !adults.some(f => f.id === selectedFishId)) {
      const curFish = (app && app.myCustomFishes && app.myCustomFishes[app.selectedMyFishIndex]) || null;
      selectedFishId = (curFish && curFish.stage === 'adult') ? curFish.id : adults[0].id;
    }
    if (dom && dom.lobby) {
      dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-race-mode') === selectedMode);
      });
    }

    fetchLeaderboard();
    enterLobbyState();
    trackRiderMetric('rider_lobby_open', 10000);
    noteRiderOnlineActivity('riderLobby', '물섬 라이더 대기실 입장');
    if (dom && dom.noAdultModal) {
      dom.noAdultModal.classList.add('hidden');
    }
  }

  function syncAndOpenNoAdultPromptIfNeeded() {
    if (!dom || !dom.noAdultModal || !dom.noAdultDesc) return;
    const adults = getMyAdultFishes();
    if (adults.length > 0) {
      dom.noAdultModal.classList.add('hidden');
      return;
    }
    const list = (app && Array.isArray(app.myCustomFishes)) ? app.myCustomFishes.filter(Boolean) : [];
    const curSel = (app && Number.isInteger(app.selectedMyFishIndex) && app.selectedMyFishIndex >= 0 && app.selectedMyFishIndex < list.length)
      ? list[app.selectedMyFishIndex]
      : null;
    const growFishes = list.filter(f => (f.stage === 'baby' || f.stage === 'youth') && !f.justHatchedOnCradle);
    const hasEgg = list.some(f => f.stage === 'egg' || f.justHatchedOnCradle);

    if (growFishes.length > 0) {
      const growFish = (curSel && (curSel.stage === 'baby' || curSel.stage === 'youth') && !curSel.justHatchedOnCradle)
        ? curSel
        : growFishes[0];
      const fishName = String((growFish && growFish.name) || '').trim() || '아기 물고기';
      dom.noAdultDesc.textContent = `지금 돌보고 있는 '${fishName}' 친구가 성체까지 다 자라면 등에 타고 신나게 달릴 수 있어요. 물고기를 키우러 갈까요?`;
    } else if (hasEgg) {
      dom.noAdultDesc.textContent = '내 해변에 있는 신비한 알을 품어 성체 물고기까지 다 키우면 등에 타고 달릴 수 있어요. 물고기를 키우러 갈까요?';
    } else {
      dom.noAdultDesc.textContent = '내 해변에서 아기 물고기를 만나 성체까지 다 키우면 등에 타고 달릴 수 있어요. 물고기를 키우러 갈까요?';
    }
    dom.noAdultModal.classList.remove('hidden');
    trackRiderMetric('rider_no_adult', 15000);
  }

  function goGrowMyFishFromRider() {
    if (app && app.sound && typeof app.sound.playPop === 'function') {
      app.sound.ensureReady();
      app.sound.playPop();
    }
    closeRiderMinigame();
    if (!app) return;

    const list = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    let growIdx = -1;
    if (
      Number.isInteger(app.selectedMyFishIndex) &&
      app.selectedMyFishIndex >= 0 &&
      app.selectedMyFishIndex < list.length &&
      list[app.selectedMyFishIndex] &&
      (list[app.selectedMyFishIndex].stage === 'baby' || list[app.selectedMyFishIndex].stage === 'youth') &&
      !list[app.selectedMyFishIndex].justHatchedOnCradle
    ) {
      growIdx = app.selectedMyFishIndex;
    } else {
      growIdx = list.findIndex(f => f && (f.stage === 'baby' || f.stage === 'youth') && !f.justHatchedOnCradle);
    }

    if (growIdx >= 0) {
      app.selectedMyFishIndex = growIdx;
    } else {
      const eggIdx = list.findIndex(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
      app.selectedMyFishIndex = eggIdx >= 0 ? eggIdx : -1;
    }

    if (typeof app.openMyFishLiveHUD === 'function') {
      app.openMyFishLiveHUD(false);
    } else if (typeof app.openMyFishModal === 'function') {
      if (app.activeSpace !== 'my_sanctuary' && typeof app.visitCoralSanctuary === 'function') {
        app.visitCoralSanctuary(false, { spawnNearCradle: growIdx < 0, silentToast: true });
      }
      app.openMyFishModal(false);
    } else if (typeof app.visitCoralSanctuary === 'function') {
      app.visitCoralSanctuary(false, { spawnNearCradle: true });
    }
  }

  // 물섬 라이더 전용 렌더러 메모리·해상도 예산 관리:
  // 라이더는 그림자를 사용하지 않으므로 shadowMap을 잠시 끄고, 모바일 초고속 주행 시 과도한 4x MSAA 프레임버퍼 폭주로 인한 WebKit 튕김을 방지한 뒤 퇴장 시 메인 해변 초고화질 설정을 100% 원복!
  function applyRiderRendererBudget(forceResize = false) {
    if (!isOpen || !app || !app.renderer) return;
    try {
      if (app.renderer.shadowMap && app.renderer.shadowMap.enabled) {
        app.renderer.shadowMap.enabled = false;
      }
      if (app.dirLight && app.dirLight.shadow && app.dirLight.shadow.map) {
        try { app.dirLight.shadow.map.dispose(); } catch (e) {}
        app.dirLight.shadow.map = null;
      }
      const isMob = riderIsMobileCached;
      const capDpr = app.isEcoMode ? 1.0 : (isMob ? 1.10 : 1.35);
      const nextDpr = Math.round(Math.min(window.devicePixelRatio || 1, capDpr) * 100) / 100;
      const curW = window.innerWidth || 1024;
      const curH = Math.max(1, window.innerHeight || 768);
      const needResize = Boolean(
        forceResize ||
        riderAppliedW !== curW ||
        riderAppliedH !== curH ||
        Math.abs(riderAppliedDpr - nextDpr) > 0.005
      );
      if (needResize) {
        if (!_tmpRendererSizeVec2 && window.THREE) {
          _tmpRendererSizeVec2 = new window.THREE.Vector2();
        }
        let prevLogicalW = 0;
        let prevLogicalH = 0;
        if (_tmpRendererSizeVec2 && typeof app.renderer.getSize === 'function') {
          app.renderer.getSize(_tmpRendererSizeVec2);
          prevLogicalW = _tmpRendererSizeVec2.x;
          prevLogicalH = _tmpRendererSizeVec2.y;
        }
        const curRendererDpr = (typeof app.renderer.getPixelRatio === 'function')
          ? app.renderer.getPixelRatio()
          : 0;
        const dprChanged = Math.abs(curRendererDpr - nextDpr) > 0.005;
        const sizeChanged = (prevLogicalW !== curW || prevLogicalH !== curH);

        riderAppliedDpr = nextDpr;
        riderAppliedW = curW;
        riderAppliedH = curH;

        if (dprChanged) {
          app.renderer.setPixelRatio(nextDpr);
          if (sizeChanged) {
            app.renderer.setSize(curW, curH);
          }
        } else if (sizeChanged || forceResize) {
          app.renderer.setSize(curW, curH);
        }
      }
    } catch (e) {}
  }

  function goTrainSelectedFishStatsFromRider() {
    if (app && app.sound && typeof app.sound.playPop === 'function') {
      try {
        app.sound.ensureReady();
        app.sound.playPop();
      } catch (e) {}
    }
    trackRiderMetric('rider_go_train_stats', 3000);
    const targetFishId = selectedFishId || (lastFinishedSummary && lastFinishedSummary.fishId) || '';
    closeRiderMinigame();
    if (!app) return;

    // 1) 항상 내 프라이빗 해변(my_sanctuary)으로 먼저 이동
    if ((app.activeSpace !== 'my_sanctuary' || app.visitingNeighborSanctuary) && typeof app.visitCoralSanctuary === 'function') {
      app.visitCoralSanctuary(false, { silentToast: true });
    }

    // 2) 방금 성능전에서 선택한 내 물고기를 찾아 라이더 능력치 훈련 서랍을 펼친 상태로 교감창 즉시 오픈!
    const list = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    let targetIdx = targetFishId ? list.findIndex(f => f && f.id === targetFishId) : -1;
    if (targetIdx < 0) {
      targetIdx = list.findIndex(f => f && f.stage === 'adult');
    }
    if (targetIdx < 0) {
      targetIdx = list.findIndex(f => f && f.stage !== 'egg' && !f.justHatchedOnCradle);
    }

    if (targetIdx >= 0) {
      app.selectedMyFishIndex = targetIdx;
      app._riderStatsDrawerOpen = true;
      if (typeof app.openMyFishModal === 'function') {
        app.openMyFishModal(false);
      } else if (typeof app.approachSanctuaryFish === 'function' && list[targetIdx] && list[targetIdx].id) {
        app.approachSanctuaryFish(list[targetIdx].id);
      }
    } else if (typeof app.showToast === 'function') {
      app.showToast('🏝️', '내 프라이빗 해변에 도착했어요', '단짝 물고기와 먹이·비눗방울·쓰다듬기로 능력치를 키워보세요!', 3600);
    }
  }

  function disposeRider3DSceneOnClose() {
    if (wildMarineBuildRaf) {
      cancelAnimationFrame(wildMarineBuildRaf);
      wildMarineBuildRaf = 0;
    }
    if (sunkenShipTimerId) {
      clearTimeout(sunkenShipTimerId);
      sunkenShipTimerId = null;
    }
    if (sectionToastTimer) {
      clearTimeout(sectionToastTimer);
      sectionToastTimer = null;
    }

    if (minimapStaticCanvas) {
      minimapStaticCanvas.width = 0;
      minimapStaticCanvas.height = 0;
      minimapStaticCanvas = null;
    }

    if (!riderScene) {
      riderPrewarmedOnce = false;
      sunkenShipPlaced = false;
      wildMarinePendingIdx = 0;
      lastMountBuildSig = '';
      return;
    }

    // 1) 커스텀 단짝 물고기 및 다이버 캐릭터 안전 해제 (캔버스 텍스처 누수 차단 & 공유 리소스 보호)
    if (fishMeshRoot) {
      if (fishMeshRoot.parent) fishMeshRoot.parent.remove(fishMeshRoot);
      if (app && app.world && typeof app.world.disposeCustomFishMesh === 'function') {
        try { app.world.disposeCustomFishMesh(fishMeshRoot); } catch (e) {}
      }
      fishMeshRoot = null;
    }
    disposeRiderDiverSafely();
    if (app && app.world && Array.isArray(app.world.seaweeds)) {
      app.world.seaweeds = app.world.seaweeds.filter(s => s && s.spaceId !== 'mulseom_rider');
    }

    // 2) 메인 해변(app.scene / app.world / app.creaturesMgr)이 보유·참조 중인 모든 지오메트리·재질·텍스처 보호 집합 구축
    const protectedGeos = new Set();
    const protectedMats = new Set();
    const protectedTexs = new Set();

    const registerTexFromMat = (m) => {
      if (!m) return;
      const texKeys = ['map', 'bumpMap', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap'];
      for (let i = 0; i < texKeys.length; i++) {
        const t = m[texKeys[i]];
        if (t && t.isTexture) protectedTexs.add(t);
      }
    };
    const registerProtectedMat = (m) => {
      if (!m) return;
      protectedMats.add(m);
      registerTexFromMat(m);
    };
    const collectProtectedTree = (root) => {
      if (!root || typeof root.traverse !== 'function') return;
      root.traverse(n => {
        if (!n) return;
        if (n.geometry) protectedGeos.add(n.geometry);
        if (n.isSkinnedMesh && n.skeleton && n.skeleton.boneTexture) {
          protectedTexs.add(n.skeleton.boneTexture);
        }
        if (n.material) {
          if (Array.isArray(n.material)) {
            for (let i = 0; i < n.material.length; i++) registerProtectedMat(n.material[i]);
          } else {
            registerProtectedMat(n.material);
          }
        }
      });
    };

    if (app && app.scene) {
      collectProtectedTree(app.scene);
    }
    const w = app && app.world;
    if (w) {
      if (w._geos && typeof w._geos === 'object') {
        Object.values(w._geos).forEach(g => { if (g) protectedGeos.add(g); });
      }
      if (w._matCache && typeof w._matCache.forEach === 'function') {
        w._matCache.forEach(m => registerProtectedMat(m));
      }
      if (w._contactShadowGeoCache && typeof w._contactShadowGeoCache.forEach === 'function') {
        w._contactShadowGeoCache.forEach(g => { if (g) protectedGeos.add(g); });
      }
      if (w._contactShadowMatCache && typeof w._contactShadowMatCache.forEach === 'function') {
        w._contactShadowMatCache.forEach(m => registerProtectedMat(m));
      }
      Object.values(w).forEach(val => {
        if (!val || typeof val !== 'object') return;
        if (val.isTexture) {
          protectedTexs.add(val);
        } else if (val.isBufferGeometry) {
          protectedGeos.add(val);
        } else if (val.isMaterial) {
          registerProtectedMat(val);
        }
      });
      if (w.underDomeMapByMood && typeof w.underDomeMapByMood === 'object') {
        Object.values(w.underDomeMapByMood).forEach(t => { if (t && t.isTexture) protectedTexs.add(t); });
      }
      if (w.skyDomeMapByMood && typeof w.skyDomeMapByMood === 'object') {
        Object.values(w.skyDomeMapByMood).forEach(t => { if (t && t.isTexture) protectedTexs.add(t); });
      }
      if (w.sunkenShip && w.sunkenShip.group) collectProtectedTree(w.sunkenShip.group);
      if (w.underwaterBubbleSpring && w.underwaterBubbleSpring.monumentWrap) {
        collectProtectedTree(w.underwaterBubbleSpring.monumentWrap);
      }
    }
    const cm = app && app.creaturesMgr;
    if (cm) {
      Object.values(cm).forEach(val => {
        if (!val || typeof val !== 'object') return;
        if (val.isTexture) protectedTexs.add(val);
        else if (val.isBufferGeometry) protectedGeos.add(val);
        else if (val.isMaterial) registerProtectedMat(val);
      });
      if (Array.isArray(cm.creatures)) {
        for (let i = 0; i < cm.creatures.length; i++) {
          if (cm.creatures[i] && cm.creatures[i].root) collectProtectedTree(cm.creatures[i].root);
        }
      }
      if (cm._creatureProtoCache instanceof Map) {
        cm._creatureProtoCache.forEach(entry => {
          if (entry && entry.protoRoot) collectProtectedTree(entry.protoRoot);
        });
      }
      if (cm._geoCache instanceof Map) cm._geoCache.forEach(g => { if (g) protectedGeos.add(g); });
      if (cm._closedEyeArcGeoCache instanceof Map) cm._closedEyeArcGeoCache.forEach(g => { if (g) protectedGeos.add(g); });
      if (cm._neckGeoCache instanceof Map) cm._neckGeoCache.forEach(g => { if (g) protectedGeos.add(g); });
      if (cm._matCache instanceof Map) cm._matCache.forEach(m => registerProtectedMat(m));
      if (cm._skinMatCache instanceof Map) cm._skinMatCache.forEach(m => registerProtectedMat(m));
      if (cm._pufferSpineMatCache instanceof Map) cm._pufferSpineMatCache.forEach(m => registerProtectedMat(m));
    }

    // 3) 물섬 라이더 전용 3D 경기장 지오메트리·재질·스켈레톤 본텍스처·복제 텍스처 일괄 해제
    const geosToDispose = new Set();
    const matsToDispose = new Set();
    const texsToDispose = new Set();
    const skeletonsToDispose = new Set();

    const considerGeo = (g) => {
      if (!g || (g.userData && g.userData.sharedResource) || protectedGeos.has(g)) return;
      geosToDispose.add(g);
    };
    const considerTex = (t) => {
      if (!t || !t.isTexture || (t.userData && t.userData.sharedResource) || protectedTexs.has(t)) return;
      texsToDispose.add(t);
    };
    const considerMat = (m) => {
      if (!m) return;
      const texKeys = ['map', 'bumpMap', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap'];
      for (let i = 0; i < texKeys.length; i++) {
        if (m[texKeys[i]]) considerTex(m[texKeys[i]]);
      }
      if ((m.userData && m.userData.sharedResource) || protectedMats.has(m)) return;
      matsToDispose.add(m);
    };

    riderScene.traverse(node => {
      if (!node || (node.userData && node.userData.sharedResource)) return;
      if (node.geometry) considerGeo(node.geometry);
      if (node.isSkinnedMesh && node.skeleton) {
        if (!node.skeleton.boneTexture || !protectedTexs.has(node.skeleton.boneTexture)) {
          skeletonsToDispose.add(node.skeleton);
        }
      }
      if (node.material) {
        if (Array.isArray(node.material)) {
          for (let i = 0; i < node.material.length; i++) considerMat(node.material[i]);
        } else {
          considerMat(node.material);
        }
      }
    });

    considerGeo(sharedRingGeo);
    considerGeo(sharedAngelTorusGeo);
    considerGeo(sharedAngelHaloGeo);
    considerGeo(sharedSleekMinnowGeo);
    considerTex(sharedUnderDomeTex);
    considerTex(sharedCausticsTex1);
    considerTex(sharedCausticsTex2);
    considerTex(sharedGlassBubbleTex);
    considerTex(sharedAngelHaloTex);
    considerTex(sharedSlipstreamTex);
    considerTex(sharedBubbleTex);
    considerTex(sharedRayTex);

    skeletonsToDispose.forEach(sk => {
      if (sk && typeof sk.dispose === 'function') {
        try { sk.dispose(); } catch (e) {}
      } else if (sk && sk.boneTexture && typeof sk.boneTexture.dispose === 'function') {
        try { sk.boneTexture.dispose(); } catch (e) {}
      }
    });

    geosToDispose.forEach(g => {
      if (typeof g.dispose === 'function') {
        try { g.dispose(); } catch (e) {}
      }
    });
    matsToDispose.forEach(m => {
      if (typeof m.dispose === 'function') {
        try { m.dispose(); } catch (e) {}
      }
    });
    texsToDispose.forEach(t => {
      if (typeof t.dispose === 'function') {
        try { t.dispose(); } catch (e) {}
      }
    });

    riderScene.clear();
    riderScene = null;
    riderCamera = null;
    riderDomeMesh = null;
    riderDomeUniforms = null;
    riderFarFloorMat = null;
    riderAmbientLight = null;
    riderHemiLight = null;
    riderSunLight = null;
    riderBounceLight = null;
    floorCausticMat1 = null;
    floorCausticMat2 = null;

    sharedBubbleTex = null;
    sharedGlassBubbleTex = null;
    sharedAngelHaloTex = null;
    sharedCausticsTex1 = null;
    sharedCausticsTex2 = null;
    sharedUnderDomeTex = null;
    sharedRayTex = null;
    sharedSlipstreamTex = null;
    sharedRingGeo = null;
    sharedAngelTorusGeo = null;
    sharedAngelHaloGeo = null;
    sharedSleekMinnowGeo = null;

    trackCurve = null;
    trackLength = 1;
    trackSamples = [];
    boundaryBuckets = [];
    minimapNormMeta = null;
    oceanFloorGridY = null;
    oceanFloorGridDist = null;
    oceanFloorGridCave = null;
    oceanFloorGridU = null;
    biomeThemes = null;
    oasisSchoolAnchors = [];
    riderCoralSectorEntries = [];
    riderKelpEntries = [];
    riderSwayEntries = [];

    finishArchPos = null;
    finishArchTan = null;
    finishStageParticles = null;
    finishStageParticleMeta = null;
    ambientBubbles = null;
    naturalSmallBubbles = null;
    naturalSmallMeta = null;
    naturalMedBubbles = null;
    naturalMedMeta = null;
    caveBioPlankton = null;
    reefSchoolInstanced = null;
    reefSchoolMeta = null;
    reefSchoolDummy = null;
    canopySkySchoolInstanced = null;
    canopySkySchoolGroups = null;
    canopySkySchoolFishMeta = null;
    canopySkySchoolDummy = null;

    wildMarineGroup = null;
    wildMarineActors = [];
    wildMarinePendingIdx = 0;
    angelRingsGroup = null;
    angelRings = [];
    mountRig = null;
    swimBankPivot = null;
    hydroSlipstreamGroup = null;
    riderBubblePoolGroup = null;
    riderBubblePool = [];
    riderShockwavePoolGroup = null;
    riderShockwavePool = [];
    bubbleSprites = [];
    shockwaveRings = [];

    riderPrewarmedOnce = false;
    sunkenShipPlaced = false;
    lastMountBuildSig = '';

    if (app && app.renderer && app.renderer.renderLists && typeof app.renderer.renderLists.dispose === 'function') {
      try { app.renderer.renderLists.dispose(); } catch (e) {}
    }
  }

  function closeRiderMinigame() {
    if (riderCapture.recording) {
      stopRiderVideoRecording(true);
    }
    closeAllRiderSubDrawersSilently();
    closeRiderCapturePopover();
    document.body.classList.remove('mulseom-rider-racing-compact');
    stopRushAudioLoop();
    isOpen = false;
    phase = 'closed';
    riderAppliedDpr = 0;
    riderAppliedW = 0;
    riderAppliedH = 0;
    _fadeOutRiderBgm(0.22);
    race = null;
    inputState.keys = Object.create(null);
    inputState.joyActive = false;

    document.body.classList.remove('mulseom-rider-mode');
    if (dom) {
      dom.root.classList.add('hidden');
      dom.pauseModal.classList.add('hidden');
      if (dom.noAdultModal) dom.noAdultModal.classList.add('hidden');
      dom.speedlines.classList.remove('is-boosting');
      dom.speedlines.style.opacity = '0';
    }
    if (hydroSlipstreamGroup) hydroSlipstreamGroup.visible = false;
    disposeRider3DSceneOnClose();

    if (app) {
      app.isMulseomRiderOpen = false;
      if (app.sound && typeof app.sound.setMulseomRiderMode === 'function') {
        try { app.sound.setMulseomRiderMode(false); } catch (e) {}
      }
      const uwOverlay = document.getElementById('underwater-overlay');
      if (uwOverlay && typeof app._isViewUnderwater === 'function') {
        uwOverlay.classList.toggle('active', Boolean(app._isViewUnderwater()));
      }
      const restoreSpace = (typeof app._getMyNetSpaceId === 'function')
        ? app._getMyNetSpaceId()
        : (prevSpaceBeforeOpen || app.activeSpace || 'public');
      if (app.online && typeof app.online.updateProfile === 'function') {
        try { app.online.updateProfile({ space: restoreSpace }); } catch (e) {}
      }
      if (typeof app._flushOnlinePoseNow === 'function') {
        try { app._flushOnlinePoseNow(); } catch (e) {}
      }
      if (typeof app._syncMinigameTop5HudUI === 'function') {
        try { app._syncMinigameTop5HudUI(); } catch (e) {}
      }
      if (app.renderer && app.renderer.shadowMap) {
        app.renderer.shadowMap.enabled = true;
        app.renderer.shadowMap.needsUpdate = true;
      }
      if (app.dirLight && app.dirLight.shadow) {
        app.dirLight.shadow.needsUpdate = true;
      }
      if (typeof app._updateCameraProjection === 'function') {
        app._updateCameraProjection();
      }
      if (typeof app._flushDeferredRiderNetUpdates === 'function') {
        try { app._flushDeferredRiderNetUpdates(); } catch (e) {}
      }
      setTimeout(() => {
        if (window.Game && window.Game.PwaInstall && typeof window.Game.PwaInstall.notifyRestMoment === 'function') {
          window.Game.PwaInstall.notifyRestMoment('rider_exit');
        }
      }, 900);
    }
  }

  function enterLobbyState() {
    stopRushAudioLoop();
    closeAllRiderSubDrawersSilently();
    phase = 'lobby';
    race = null;
    lastFinishedSummary = null;
    lbCollapsed = window.innerWidth <= 480;
    lobbyTurntableYaw = 0; // 정면 응시로 시작!
    document.body.classList.remove('mulseom-rider-racing-compact');
    closeRiderCapturePopover();

    if (hydroSlipstreamGroup) hydroSlipstreamGroup.visible = false;
    if (riderSunLight) riderSunLight.position.set(22, 58, 64);
    resetAngelBubbleRings();
    resetRiderEffectPools();
    syncOceanAtmosphereByProgress(0.01);

    dom.lobby.classList.remove('hidden');
    dom.showroomDrag.classList.remove('hidden');
    dom.raceHud.classList.add('hidden');
    dom.resultBox.classList.add('hidden');
    dom.pauseModal.classList.add('hidden');
    dom.exitBtn.classList.remove('hidden');
    dom.camBtn.classList.add('hidden');
    dom.pauseBtn.classList.add('hidden');
    dom.speedlines.classList.remove('is-boosting');
    dom.speedlines.style.opacity = '0';

    renderLobbyFishAndStats();
    renderLeaderboardUI();
    syncRiderBgmForState();
  }

  function renderLobbyFishAndStats() {
    if (!dom) return;
    const adults = getMyAdultFishes();
    const allHatched = (app && Array.isArray(app.myCustomFishes))
      ? app.myCustomFishes.filter(f => f && f.stage !== 'egg' && !f.justHatchedOnCradle)
      : [];
    const hasBabyOrYouth = allHatched.some(f => f.stage === 'baby' || f.stage === 'youth');
    if (dom.lobbyFishCustomLbl) {
      dom.lobbyFishCustomLbl.textContent = hasBabyOrYouth ? '아기·내 물고기 꾸미기' : '내 물고기 꾸미기';
    }
    dom.fishPicker.innerHTML = '';

    if (adults.length === 0) {
      if (selectedMode !== 'standard') {
        selectedMode = 'standard';
        lbTab = 'standard';
        dom.lobby.querySelectorAll('.ms-mode-seg-btn').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-race-mode') === 'standard');
        });
      }
      const rentalFish = getRentalTrialFish();
      rebuildMountVisuals(rentalFish);
      positionMountForFrontShowroom();
      const rentalLabel = riderT(
        '체험용 기본 친구 탑승 중',
        'Riding Trial Starter Friend',
        '体験用の基本フレンズに搭乗中'
      );
      if (dom.lobbyFishHint) dom.lobbyFishHint.textContent = rentalLabel;
      dom.fishPicker.innerHTML = `<div class="ms-std-line"><span>${rentalLabel}</span><span class="ms-std-spec">${riderT('기본 아기상어 대여', 'Starter Shark', '基本ちびサメ')}</span></div>`;
      renderStatsBox(rentalFish);
      dom.startBtn.textContent = riderT('출발하기', 'Start Race', 'スタート');
      return;
    }

    if (!adults.some(f => f.id === selectedFishId)) {
      selectedFishId = adults[0].id;
    }
    const picked = adults.find(f => f.id === selectedFishId) || adults[0];
    rebuildMountVisuals(picked);
    positionMountForFrontShowroom();

    const spKo = SPECIES_LABELS_KO[picked.species] || '단짝';
    if (dom.lobbyFishHint) {
      dom.lobbyFishHint.textContent = `${picked.name || '내 물고기'}(${spKo}) · 드래그 회전`;
    }
    dom.startBtn.textContent = '출발하기';

    adults.forEach(fish => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ms-fish-card' + (fish.id === picked.id ? ' active' : '');

      const thumbUrl = (app && app.creaturesMgr && typeof app.creaturesMgr.getCustomFishThumbnailUrl === 'function')
        ? app.creaturesMgr.getCustomFishThumbnailUrl(fish, true, app.renderer)
        : '';
      if (thumbUrl) {
        const img = document.createElement('img');
        img.className = 'ms-fish-thumb';
        img.src = thumbUrl;
        img.alt = fish.name || '내 물고기';
        card.appendChild(img);
      }

      const nm = document.createElement('div');
      nm.className = 'ms-fish-card-name';
      nm.textContent = fish.name || '내 물고기';

      const sp = document.createElement('div');
      sp.className = 'ms-fish-card-sp';
      sp.textContent = SPECIES_LABELS_KO[fish.species] || '단짝';

      card.append(nm, sp);
      card.addEventListener('click', () => {
        selectedFishId = fish.id;
        lobbyTurntableYaw = 0; // 새 물고기 선택 시 정면 정렬!
        if (app && app.sound && typeof app.sound.playPop === 'function') app.sound.playPop();
        renderLobbyFishAndStats();
      });
      dom.fishPicker.appendChild(card);
    });

    renderStatsBox(picked);
  }

  function renderStatsBox(fish) {
    if (!dom) return;
    if (selectedMode === 'standard') {
      const stdPhys = computePhysicsParams(null, 'standard');
      const stdCruise = speedToKmh(stdPhys.maxSpeed);
      const stdBoost = speedToKmh(stdPhys.boostSpeed);
      dom.statsPanel.innerHTML = `
        <div class="ms-std-line">
          <span>기본전 · 모든 참가자 동일 성능 대결</span>
          <span class="ms-std-spec">순항 ${stdCruise} · 질주 ${stdBoost} · 지속 ${stdPhys.boostDuration.toFixed(1)}초</span>
        </div>
      `;
      return;
    }

    const phys = computePhysicsParams(fish, 'tuned');
    const st = phys.levels;
    const spKey = (fish && fish.species) || 'shark';
    const spKo = SPECIES_LABELS_KO[spKey] || '단짝';
    const spMeta = SPECIES_SPECIALTY_META[spKey] || SPECIES_SPECIALTY_META.shark;
    const cruiseKmh = speedToKmh(phys.maxSpeed);
    const boostKmh = speedToKmh(phys.boostSpeed);
    const cornerKeepPct = Math.round((1 - phys.turnDragFactor) * 100);
    const boostDurTxt = phys.boostDuration.toFixed(1);

    const rows = [
      { key: 'propulsion', label: '추진력', lv: st.propulsion },
      { key: 'agility', label: '순발력', lv: st.agility },
      { key: 'flexibility', label: '유연성', lv: st.flexibility },
      { key: 'stamina', label: '지구력', lv: st.stamina }
    ];

    dom.statsPanel.innerHTML = `
      <div class="ms-tuned-spec-bar">
        <span class="ms-tuned-trait-badge">${spKo} · ${spMeta.badge}</span>
        <span class="ms-tuned-live-nums">순항 <b>${cruiseKmh}</b> · 질주 <b>${boostKmh}</b> · 선회 <b>${cornerKeepPct}%</b> · <b>${boostDurTxt}초</b></span>
      </div>
      <div class="ms-stat-grid-2x2">${rows.map(r => {
        const pct = Math.round(6 + Math.pow(clamp((r.lv - 1) / (MAX_STAT_LEVEL - 1), 0, 1), 0.72) * 94);
        const isSpec = spMeta.focusKey === r.key;
        return `
          <div class="ms-stat-mini-item${isSpec ? ' is-specialty' : ''}">
            <span class="ms-stat-label">${r.label}</span>
            <div class="ms-stat-bar"><div class="ms-stat-fill" style="width:${pct}%"></div></div>
            <span class="ms-stat-val">${r.lv}단계</span>
          </div>
        `;
      }).join('')}</div>
      <button id="ms-lobby-train-stats-btn" type="button" class="ms-train-go-btn">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3z"></path>
        </svg>
        <span>내 프라이빗 해변으로 능력치 올리러 가기 ›</span>
      </button>
    `;
  }

  // 대기실 정면 쇼룸 위치 세팅 (출발점 윤슬 바다)
  function positionMountForFrontShowroom() {
    if (!mountRig || !trackCurve) return;
    const p0 = trackCurve.getPointAt(0.012);
    mountRig.position.set(p0.x, p0.y + 0.55, p0.z + 4.0);
    mountRig.rotation.set(0.02, lobbyTurntableYaw, 0);
    if (swimBankPivot) swimBankPivot.rotation.set(0, 0, 0);
    if (riderDiver && riderDiver.group) riderDiver.group.visible = true;
  }

  // 완주 후 결승선을 지나 물속에 멈춘 뒤 뒤편 골인지점(산호 성소 & 투명 물결 아치)이 자연스럽게 한눈에 배경으로 담기는 구도!
  function positionMountForResultPodium(elapsed = 0) {
    if (!mountRig || !finishArchPos || !finishArchTan) {
      positionMountForFrontShowroom();
      return;
    }
    const fwdDist = 21.8;
    const bob = Math.sin(elapsed * 2.0) * 0.08;
    const px = finishArchPos.x + finishArchTan.x * fwdDist;
    const py = finishArchPos.y + 0.54 + bob;
    const pz = finishArchPos.z + finishArchTan.z * fwdDist;
    const baseFrontYaw = Math.atan2(finishArchTan.x, finishArchTan.z);
    mountRig.position.set(px, py, pz);
    mountRig.rotation.set(0.02, baseFrontYaw + lobbyTurntableYaw, 0);
    if (swimBankPivot) swimBankPivot.rotation.set(0, 0, 0);
    if (riderDiver && riderDiver.group) riderDiver.group.visible = true;
  }

  // ---------------------------------------------------------------------------
  // 순수 수중 스피드 & 산호·미역 비관통 물리 엔진
  // ---------------------------------------------------------------------------
  let sectionToastTimer = null;
  function announceSectionText(title) {
    if (!dom || !dom.sectionToast || !title) return;
    dom.sectionToast.textContent = title;
    dom.sectionToast.classList.add('show');
    if (sectionToastTimer) clearTimeout(sectionToastTimer);
    sectionToastTimer = setTimeout(() => {
      if (dom && dom.sectionToast) dom.sectionToast.classList.remove('show');
    }, 1850);
  }

  function startRaceRun() {
    closeAllRiderSubDrawersSilently();
    if (dom && dom.noAdultModal) dom.noAdultModal.classList.add('hidden');
    if (!isMemberLoggedIn() && hasGuestCompletedTrialThisVisit()) {
      openGuestLoginPromptModal('second_run');
      return;
    }
    const adults = getMyAdultFishes();
    let picked = null;
    if (adults.length > 0) {
      picked = adults.find(f => f.id === selectedFishId) || adults[0];
    } else if (selectedMode === 'standard') {
      picked = getRentalTrialFish();
    } else {
      syncAndOpenNoAdultPromptIfNeeded();
      return;
    }
    const phys = computePhysicsParams(picked, selectedMode);

    rebuildMountVisuals(picked);
    resetRiderEffectPools();

    const startPt = trackCurve.getPointAt(0.020);
    const startTan = trackCurve.getTangentAt(0.020);
    const startYaw = Math.atan2(startTan.x, startTan.z);

    race = {
      mode: selectedMode,
      fish: picked,
      phys,
      pos: startPt.clone(),
      vel: new window.THREE.Vector3(0, 0, 0),
      yaw: startYaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      maxSpeedReached: 0,
      speedSum: 0,
      speedSampleCount: 0,
      wallTouchCount: 0,
      wallHitCooldown: 0,
      wallRecoverTimer: 0,
      countdown: 3.05,
      lastCountdownInt: 4,
      elapsedMs: 0,
      curU: 0.02,
      maxProgressU: 0.02,
      sectorsPassed: 1,
      gauge: 0,
      boostTimer: 0,
      startBoostAttempted: false,
      startBoostQueued: '',
      startBoostGrade: '',
      startBoostTimer: 0,
      isCarveCharging: false,
      boostCamKick: 0,
      ringBoostTimer: 0,
      ringCombo: 0,
      lastRingPassSec: -99,
      helixAcc: 0,
      shockRingAcc: 0,
      currentSectionId: 1,
      finishCineTimer: 0,
      sampleIdxHint: 12,
      trailAcc: 0,
      camPosInit: false
    };

    resetAngelBubbleRings();
    if (riderSunLight) riderSunLight.position.set(22, 58, 64);
    document.body.classList.add('mulseom-rider-racing-compact');
    closeRiderCapturePopover();
    syncOceanAtmosphereByProgress(0.02);
    mountRig.position.copy(race.pos);
    mountRig.rotation.order = 'YXZ';
    mountRig.rotation.set(0, race.yaw, 0);
    syncMountVisibilityByCamera();

    phase = 'countdown';
    lbCollapsed = true;
    renderLeaderboardUI();

    dom.lobby.classList.add('hidden');
    dom.showroomDrag.classList.add('hidden');
    dom.resultBox.classList.add('hidden');
    dom.pauseModal.classList.add('hidden');
    dom.raceHud.classList.remove('hidden');
    dom.exitBtn.classList.add('hidden');
    dom.camBtn.classList.remove('hidden');
    dom.pauseBtn.classList.remove('hidden');
    dom.timerEl.textContent = '00:00.00';

    race.lastCountdownInt = 3;
    triggerCountdownBadgePop('3', false, '');
    if (dom.cdTimingRing) {
      dom.cdTimingRing.classList.add('hidden');
      dom.cdTimingRing.classList.remove('is-sweet');
      dom.cdTimingRing.style.transform = 'scale(1.90)';
      dom.cdTimingRing.style.opacity = '0';
    }
    if (dom.cdTimingHint) {
      dom.cdTimingHint.textContent = '출발 순간 질주 터치!';
      dom.cdTimingHint.classList.remove('hidden', 'is-sweet', 'is-early');
    }
    playCountdownBeep(false);

    announceSectionText(SECTION_DEFS[0].title);
    updateSpeedometerAndBoostUI(false);
    drawCourseMinimap(0);
    startRushAudioLoop();
    syncRiderBgmForState();
    trackRiderMetric('rider_race', 2500);
    trackRiderMetric(selectedMode === 'tuned' ? 'rider_race_tuned' : 'rider_race_std', 2500);
    noteRiderOnlineActivity(
      'riderRace',
      selectedMode === 'tuned' ? '물섬 라이더 성능전 주행' : '물섬 라이더 기본전 주행'
    );
  }

  function executeStartTimingBurst(grade) {
    if (!race) return;
    const runRef = race;
    const phys = race.phys;
    if (grade === 'perfect') {
      race.startBoostGrade = 'perfect';
      race.startBoostTimer = phys.startBoostDurPerfect;
      race.speed = Math.max(race.speed, phys.boostSpeed * 1.03);
      race.gauge = clamp(race.gauge + 35, 0, 100);
      race.boostCamKick = 1.25;
      triggerCountdownBadgePop('완벽 출발!', true, 'perfect');
      playStartBoostSound('perfect');
      spawnShockwaveBubbleRing(race.pos, race.yaw, 0xfef08a, 1.02);
      setTimeout(() => {
        if (race === runRef && phase === 'racing') spawnShockwaveBubbleRing(race.pos, race.yaw, 0x99f6e4, 1.38);
      }, 85);
      setTimeout(() => {
        if (race === runRef && phase === 'racing') spawnShockwaveBubbleRing(race.pos, race.yaw, 0x7dd3fc, 1.72);
      }, 175);
    } else {
      const goodBurstSpd = Math.max(phys.maxSpeed * 1.20, (phys.maxSpeed + phys.boostSpeed) * 0.52);
      race.startBoostGrade = 'good';
      race.startBoostTimer = phys.startBoostDurGood;
      race.speed = Math.max(race.speed, goodBurstSpd);
      race.gauge = clamp(race.gauge + 18, 0, 100);
      race.boostCamKick = 0.85;
      triggerCountdownBadgePop('쾌속 출발!', true, 'good');
      playStartBoostSound('good');
      spawnShockwaveBubbleRing(race.pos, race.yaw, 0x99f6e4, 0.96);
      setTimeout(() => {
        if (race === runRef && phase === 'racing') spawnShockwaveBubbleRing(race.pos, race.yaw, 0xbae6fd, 1.34);
      }, 95);
    }

    race.vel.x = Math.sin(race.yaw) * race.speed;
    race.vel.z = Math.cos(race.yaw) * race.speed;
    race.shockRingAcc = 0;
    race.helixAcc = 0;

    if (dom && dom.cdTimingRing) dom.cdTimingRing.classList.add('hidden');
    if (dom && dom.cdTimingHint) {
      dom.cdTimingHint.textContent = grade === 'perfect' ? '초반 최고속 돌파 + 충전 35%' : '쾌속 가속 + 충전 18%';
      dom.cdTimingHint.classList.remove('hidden', 'is-early');
      dom.cdTimingHint.classList.add('is-sweet');
    }
    if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
      try { riderDiver.triggerHappy(race.startBoostTimer + 0.35); } catch (e) {}
    }
    setTimeout(() => {
      if (dom && dom.countdownWrap && race === runRef && phase === 'racing') {
        dom.countdownWrap.classList.add('hidden');
      }
    }, 780);
  }

  function tryTriggerStartTimingBoost(fromDirectionalKey = false) {
    if (!race) return false;
    if (race.startBoostAttempted) return false;

    const phys = race.phys;
    const extraWin = phys.startPerfectExtraWindow || 0;

    if (phase === 'countdown') {
      const cd = race.countdown;
      const perfectPre = 0.23 + extraWin;
      const goodPre = 0.54 + extraWin * 0.6;

      // 3, 2 구간에 미리 눌러 본 경우: 실격 처리하지 않고 타이밍 안내만 표시
      if (cd > 1.42) {
        if (!fromDirectionalKey && dom && dom.cdTimingHint) {
          dom.cdTimingHint.textContent = '1 다음 출발 순간에 터치!';
          dom.cdTimingHint.classList.remove('hidden');
        }
        return false;
      }

      // 1 구간 초반에 너무 성급하게 연타한 경우
      if (cd > goodPre) {
        if (fromDirectionalKey) return false;
        race.startBoostAttempted = true;
        race.startBoostGrade = 'early';
        playStartEarlySound();
        if (dom) {
          if (dom.countdownWrap) {
            dom.countdownWrap.classList.remove('is-early-shake');
            void dom.countdownWrap.offsetWidth;
            dom.countdownWrap.classList.add('is-early-shake');
          }
          if (dom.cdTimingRing) dom.cdTimingRing.classList.add('hidden');
          if (dom.cdTimingHint) {
            dom.cdTimingHint.textContent = '조금 빨랐어요!';
            dom.cdTimingHint.classList.remove('hidden', 'is-sweet');
            dom.cdTimingHint.classList.add('is-early');
          }
        }
        updateSpeedometerAndBoostUI(false);
        return false;
      }

      // 출발 직전 타이밍 적중! (0.00초 출발과 동시에 폭발 발진하도록 예약)
      race.startBoostAttempted = true;
      if (cd <= perfectPre) {
        race.startBoostQueued = 'perfect';
        playSynthTone([783.99, 1046.5], 0.16, 'triangle', 0.13);
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0xfef08a, 0.72);
        if (dom && dom.cdTimingHint) {
          dom.cdTimingHint.textContent = '완벽 타이밍!';
          dom.cdTimingHint.classList.remove('hidden', 'is-early');
          dom.cdTimingHint.classList.add('is-sweet');
        }
      } else {
        race.startBoostQueued = 'good';
        playSynthTone([587.33, 880.0], 0.15, 'sine', 0.12);
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0x99f6e4, 0.68);
        if (dom && dom.cdTimingHint) {
          dom.cdTimingHint.textContent = '쾌속 타이밍!';
          dom.cdTimingHint.classList.remove('hidden', 'is-early');
          dom.cdTimingHint.classList.add('is-sweet');
        }
      }
      if (dom && dom.cdTimingRing) dom.cdTimingRing.classList.add('is-sweet');
      updateSpeedometerAndBoostUI(false);
      return true;
    }

    if (phase === 'racing' && race.elapsedMs <= 460 && race.boostTimer <= 0) {
      const perfectPostMs = 260 + Math.round(extraWin * 1000);
      race.startBoostAttempted = true;
      if (race.elapsedMs <= perfectPostMs) {
        executeStartTimingBurst('perfect');
      } else {
        executeStartTimingBurst('good');
      }
      updateSpeedometerAndBoostUI(race.startBoostGrade === 'perfect');
      return true;
    }

    return false;
  }

  function tryTriggerBooster() {
    if (!race || phase !== 'racing') return false;
    if (race.gauge < 100 || race.boostTimer > 0) return false;
    race.gauge = 0;
    race.boostTimer = race.phys.boostDuration;
    race.boostCamKick = 1.0;
    race.shockRingAcc = 0;
    race.helixAcc = 0;
    playHydroBoostSound();
    // 이중 엔젤 수류 파문 고리 폭발!
    spawnShockwaveBubbleRing(race.pos, race.yaw, 0x99f6e4, 0.95);
    setTimeout(() => {
      if (race && phase === 'racing') {
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0xbae6fd, 1.38);
      }
    }, 95);
    if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
      try { riderDiver.triggerHappy(race.phys.boostDuration); } catch (e) {}
    }
    return true;
  }

  function findNearestTrackSample(pos, hintIdx) {
    let bestIdx = clamp(hintIdx || 0, 0, trackSamples.length - 1);
    let bestHorizSq = Infinity;
    const minI = Math.max(0, bestIdx - 24);
    const maxI = Math.min(trackSamples.length - 1, bestIdx + 36);
    for (let i = minI; i <= maxI; i++) {
      const pt = trackSamples[i].pt;
      const dx = pos.x - pt.x;
      const dz = pos.z - pt.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestHorizSq) {
        bestHorizSq = dSq;
        bestIdx = i;
      }
    }
      _nearestSampleRes.idx = bestIdx;
      _nearestSampleRes.sample = trackSamples[bestIdx];
      return _nearestSampleRes;
  }

  function updateRacePhysics(dt, elapsed) {
    if (!race) return;

    if (phase === 'finish_cine') {
      const cineDt = dt * (race.finishCineTimer < 0.35 ? 0.45 : 0.85);
      race.finishCineTimer += dt;
      race.pos.x += Math.sin(race.yaw) * 15.0 * cineDt;
      race.pos.z += Math.cos(race.yaw) * 15.0 * cineDt;
      mountRig.position.copy(race.pos);
      if (swimBankPivot) {
        swimBankPivot.rotation.z = Math.sin(race.finishCineTimer * 5.0) * 0.20;
      }
      updateCameraFollow(dt, false);
      if (race.finishCineTimer >= 1.05) {
        if (swimBankPivot) swimBankPivot.rotation.set(0, 0, 0);
        openFinalResultCard();
      }
      return;
    }

    if (phase === 'paused') return;

    if (phase === 'countdown') {
      race.countdown -= dt;
      const ceilSec = Math.ceil(race.countdown);
      if (ceilSec !== race.lastCountdownInt && ceilSec >= 1 && ceilSec <= 3) {
        race.lastCountdownInt = ceilSec;
        triggerCountdownBadgePop(String(ceilSec), false, '');
        playCountdownBeep(false);
      }

      // 1.25초 전부터 메달 테두리로 모이는 수축 타이밍 링 연출
      if (dom && dom.cdTimingRing && race.startBoostGrade !== 'early') {
        if (race.countdown <= 1.25 && race.countdown > 0) {
          const ringProg = clamp(1 - race.countdown / 1.25, 0, 1);
          const ringScale = 1.92 - ringProg * 0.92;
          const isSweetNow = race.countdown <= (0.54 + (race.phys.startPerfectExtraWindow || 0) * 0.6);
          dom.cdTimingRing.classList.remove('hidden');
          dom.cdTimingRing.classList.toggle('is-sweet', Boolean(isSweetNow || race.startBoostQueued));
          dom.cdTimingRing.style.transform = `scale(${ringScale.toFixed(3)})`;
          dom.cdTimingRing.style.opacity = (0.35 + ringProg * 0.65).toFixed(2);
          if (dom.cdTimingHint && !race.startBoostQueued && race.startBoostGrade !== 'early') {
            if (isSweetNow) {
              dom.cdTimingHint.textContent = '지금 질주 터치!';
              dom.cdTimingHint.classList.add('is-sweet');
            }
          }
        } else {
          dom.cdTimingRing.classList.add('hidden');
        }
      }

      mountRig.position.y = race.pos.y + Math.sin(elapsed * 2.6) * 0.08;
      const revSwimRate = race.startBoostQueued ? 2.35 : 1.25;
      if (fishMeshRoot && app && app.world && typeof app.world.animateCustomFishMesh === 'function') {
        app.world.animateCustomFishMesh(fishMeshRoot, elapsed, revSwimRate, null);
      }
      updateSpeedometerAndBoostUI(false);
      drawCourseMinimap(elapsed);
      if (race.countdown <= 0) {
        phase = 'racing';
        syncRiderBgmForState();
        if (race.startBoostQueued === 'perfect' || race.startBoostQueued === 'good') {
          const qGrade = race.startBoostQueued;
          race.startBoostQueued = '';
          executeStartTimingBurst(qGrade);
        } else {
          triggerCountdownBadgePop('출발!', true, '');
          playCountdownBeep(true);
          spawnShockwaveBubbleRing(race.pos, race.yaw, 0xa5f3fc, 1.15);
          if (dom && dom.cdTimingRing) dom.cdTimingRing.classList.add('hidden');
          if (dom && dom.cdTimingHint && race.startBoostGrade !== 'early') {
            dom.cdTimingHint.textContent = '지금 터치해 쾌속 출발!';
            dom.cdTimingHint.classList.add('is-sweet');
          }
          const runRef = race;
          setTimeout(() => {
            if (dom && dom.countdownWrap && race === runRef && phase === 'racing' && !race.startBoostTimer) {
              dom.countdownWrap.classList.add('hidden');
            }
          }, 620);
        }
      }
      updateCameraFollow(dt, Boolean(race.startBoostTimer > 0));
      return;
    }

    if (phase !== 'racing') return;

    race.elapsedMs += dt * 1000;
    if (race.boostTimer > 0) race.boostTimer = Math.max(0, race.boostTimer - dt);
    if (race.startBoostTimer > 0) race.startBoostTimer = Math.max(0, race.startBoostTimer - dt);
    if (race.ringBoostTimer > 0) race.ringBoostTimer = Math.max(0, race.ringBoostTimer - dt);
    if (race.boostCamKick > 0) race.boostCamKick = Math.max(0, race.boostCamKick - dt * 2.6);
    if (race.wallHitCooldown > 0) race.wallHitCooldown = Math.max(0, race.wallHitCooldown - dt);
    if (race.wallRecoverTimer > 0) race.wallRecoverTimer = Math.max(0, race.wallRecoverTimer - dt);

    let steerX = inputState.joyX;
    let steerY = inputState.joyY;
    if (inputState.keys.ArrowLeft || inputState.keys.KeyA) steerX -= 1;
    if (inputState.keys.ArrowRight || inputState.keys.KeyD) steerX += 1;
    if (inputState.keys.ArrowUp || inputState.keys.KeyW) steerY += 1;
    if (inputState.keys.ArrowDown || inputState.keys.KeyS) steerY -= 1;
    steerX = clamp(steerX, -1, 1);
    steerY = clamp(steerY, -1, 1);

    const phys = race.phys;
    const isManualBoost = race.boostTimer > 0;
    const isStartBoost = race.startBoostTimer > 0;
    const isBoostNow = isManualBoost || (isStartBoost && race.startBoostGrade === 'perfect');
    const isRingSurgeNow = race.ringBoostTimer > 0 || (isStartBoost && race.startBoostGrade === 'good');

    const absSteer = Math.abs(steerX);
    race.yaw += -steerX * phys.yawTurnRate * dt;

    if (!isManualBoost && race.gauge < 100) {
      const cleanFlowBonus = (race.wallRecoverTimer <= 0 && race.speed >= phys.maxSpeed * 0.90) ? 1.4 : 0.0;
      const isCleanCarving = (absSteer > 0.42 && race.wallRecoverTimer <= 0 && race.speed >= phys.maxSpeed * 0.72);
      const carveBonus = isCleanCarving ? phys.carveChargePerSec * smoothstep(0.42, 0.95, absSteer) : 0.0;
      race.isCarveCharging = carveBonus >= 1.8;
      race.gauge = clamp(race.gauge + (phys.chargePerSec + cleanFlowBonus + carveBonus) * dt, 0, 100);
    } else {
      race.isCarveCharging = false;
    }

    const sharpTurnPenalty = absSteer > 0.35
      ? Math.pow((absSteer - 0.35) / 0.65, 1.55) * phys.turnDragFactor
      : 0;

    const ringBonusMul = race.ringBoostTimer > 0
      ? (phys.ringSurgeMul + Math.min(3, Math.max(0, (race.ringCombo || 1) - 1)) * 0.035)
      : 1.0;
    let targetSpd;
    if (isManualBoost) {
      targetSpd = phys.boostSpeed;
    } else if (isStartBoost) {
      targetSpd = race.startBoostGrade === 'perfect'
        ? phys.boostSpeed * 1.03
        : Math.max(phys.maxSpeed * 1.20, (phys.maxSpeed + phys.boostSpeed) * 0.52);
    } else if (race.ringBoostTimer > 0) {
      targetSpd = phys.maxSpeed * ringBonusMul;
    } else {
      targetSpd = phys.maxSpeed * (1.0 - sharpTurnPenalty);
    }
    if (race.wallRecoverTimer > 0 && !isManualBoost && !isStartBoost) {
      targetSpd *= 0.78;
    }

    const accel = race.speed < targetSpd ? (isRingSurgeNow ? phys.accelRate * 1.50 : phys.accelRate) : 14.0;
    race.speed += (targetSpd - race.speed) * Math.min(1, dt * (accel / 10));

    const prevPosX = race.pos.x;
    const prevPosY = race.pos.y;
    const prevPosZ = race.pos.z;

    const fwdX = Math.sin(race.yaw);
    const fwdZ = Math.cos(race.yaw);
    race.vel.x += (fwdX * race.speed - race.vel.x) * Math.min(1, dt * phys.waterGrip);
    race.vel.z += (fwdZ * race.speed - race.vel.z) * Math.min(1, dt * phys.waterGrip);

    // [조작 2안 · 열린 수중 자유 유영 & 부드러운 주로 복원 해류]
    // 상하 조향 시에는 막힘 없이 넓은 수중 상공으로 자유롭게 솟구치거나 잠영하고,
    // 수직 입력을 놓으면 해저 주로 기준 높이로 서서히 유영 복귀해 길을 잃지 않게 보조!
    const refSampleForY = trackSamples[clamp(race.sampleIdxHint || 0, 0, Math.max(0, trackSamples.length - 1))];
    const refTrackY = refSampleForY ? refSampleForY.pt.y : -6.5;
    let desiredVelY = 0;
    if (Math.abs(steerY) >= 0.06) {
      desiredVelY = steerY * phys.verticalSwimSpeed * 1.12;
      // 아주 높은 상공 완충 구간에서는 딱딱한 벽 대신 부드러운 수압 감속 적용
      const highSoftStart = refTrackY + 15.0;
      if (steerY > 0 && race.pos.y > highSoftStart) {
        const cushion = clamp(1.0 - (race.pos.y - highSoftStart) / 4.5, 0.0, 1.0);
        desiredVelY *= cushion;
      }
    } else {
      const yOffsetFromTrack = race.pos.y - refTrackY;
      if (yOffsetFromTrack > 1.45) {
        desiredVelY = -clamp((yOffsetFromTrack - 0.85) * 0.72, 0.25, 3.8);
      } else if (yOffsetFromTrack < -1.15) {
        desiredVelY = clamp((-0.45 - yOffsetFromTrack) * 0.65, 0.15, 2.2);
      } else {
        desiredVelY = (refTrackY - race.pos.y) * 0.28;
      }
    }
    const vRespY = Math.abs(steerY) >= 0.06 ? 7.4 : 3.2;
    race.vel.y += (desiredVelY - race.vel.y) * Math.min(1, dt * vRespY);

    race.pos.x += race.vel.x * dt;
    race.pos.y += race.vel.y * dt;
    race.pos.z += race.vel.z * dt;

    // 엔젤링(공기 물고리) 통과 판정: 선분 평면 교차 및 중심 거리 검사로 초고속에서도 놓침 없이 발동!
    for (let rIdx = 0; rIdx < angelRings.length; rIdx++) {
      const ar = angelRings[rIdx];
      if (ar.passed) continue;
      const rPos = ar.group.position;
      const dxC = race.pos.x - rPos.x;
      const dyC = race.pos.y - rPos.y;
      const dzC = race.pos.z - rPos.z;
      const dSq = dxC * dxC + dyC * dyC + dzC * dzC;
      if (dSq > 5.8 * 5.8) continue;

      const d0 = (prevPosX - rPos.x) * ar.normal.x + (prevPosY - rPos.y) * ar.normal.y + (prevPosZ - rPos.z) * ar.normal.z;
      const d1 = dxC * ar.normal.x + dyC * ar.normal.y + dzC * ar.normal.z;
      const crossedPlane = (d0 <= 0.45 && d1 >= -0.45);
      const radialSq = Math.max(0, dSq - d1 * d1);

      if (crossedPlane && radialSq <= 2.85 * 2.85) {
        ar.passed = true;
        ar.burstTimer = 0.44;
        const nowSec = race.elapsedMs * 0.001;
        race.ringCombo = (nowSec - race.lastRingPassSec <= 4.0) ? (race.ringCombo + 1) : 1;
        race.lastRingPassSec = nowSec;
        race.ringBoostTimer = phys.ringSurgeDuration;
        race.boostCamKick = Math.max(race.boostCamKick, 0.58);
        if (!isManualBoost) {
          race.gauge = clamp(race.gauge + phys.ringGaugeGain, 0, 100);
        }
        playAngelRingPassSound(race.ringCombo);
        spawnAngelRingBurstBubbles(rPos, ar.normal);
        if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
          try { riderDiver.triggerHappy(1.1); } catch (e) {}
        }
      }
    }

    const nearInfo = findNearestTrackSample(race.pos, race.sampleIdxHint);
    race.sampleIdxHint = nearInfo.idx;
    const curSample = nearInfo.sample;
    const curU = curSample.u;
    race.curU = curU;

    if (curU > race.maxProgressU) {
      race.maxProgressU = curU;
      race.sectorsPassed = Math.max(race.sectorsPassed, Math.min(TOTAL_SECTORS, Math.floor(curU * TOTAL_SECTORS) + 1));
    }

    for (let s = 0; s < SECTION_DEFS.length; s++) {
      const sec = SECTION_DEFS[s];
      if (curU >= sec.uStart && curU < sec.uEnd && race.currentSectionId !== sec.id) {
        race.currentSectionId = sec.id;
        announceSectionText(sec.title);
        break;
      }
    }

    syncOceanAtmosphereByProgress(curU);

    const tanX = curSample.horizTan.x;
    const tanZ = curSample.horizTan.z;
    const sideX = -tanZ;
    const sideZ = tanX;
    const channelTanYaw = Math.atan2(tanX, tanZ);

    const headingDiff = wrapAngleSigned(race.yaw - channelTanYaw);
    if (Math.abs(headingDiff) > 1.22) {
      race.yaw = channelTanYaw + Math.sign(headingDiff) * 1.22;
    }

    let touchedBoundary = false;
    let boundarySideSign = 0;
    let maxOutwardImpact = 0;

    const localBucket = boundaryBuckets[nearInfo.idx];
    if (localBucket && localBucket.length > 0) {
      for (let b = 0; b < localBucket.length; b++) {
        const obs = localBucket[b];
        const dx = race.pos.x - obs.x;
        const dz = race.pos.z - obs.z;
        const minDist = obs.r + MOUNT_COLLISION_RADIUS;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const dist = Math.max(0.001, Math.sqrt(dSq));
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          race.pos.x += nx * overlap;
          race.pos.z += nz * overlap;

          const intoVel = -(race.vel.x * nx + race.vel.z * nz);
          if (intoVel > 0) {
            race.vel.x += nx * intoVel * 1.12;
            race.vel.z += nz * intoVel * 1.12;
            if (intoVel > maxOutwardImpact) maxOutwardImpact = intoVel;
          }
          touchedBoundary = true;
          const obsSide = (obs.x - curSample.pt.x) * sideX + (obs.z - curSample.pt.z) * sideZ;
          boundarySideSign = obsSide >= 0 ? 1 : -1;
        }
      }
    }

    const relX = race.pos.x - curSample.pt.x;
    const relZ = race.pos.z - curSample.pt.z;
    const signedLat = relX * sideX + relZ * sideZ;
    const alongDist = relX * tanX + relZ * tanZ;

    if (Math.abs(signedLat) > CHANNEL_SAFE_HALF_W) {
      const sgn = signedLat > 0 ? 1 : -1;
      const clampedLat = sgn * CHANNEL_SAFE_HALF_W;
      race.pos.x = curSample.pt.x + tanX * alongDist + sideX * clampedLat;
      race.pos.z = curSample.pt.z + tanZ * alongDist + sideZ * clampedLat;

      const vOut = (race.vel.x * sideX + race.vel.z * sideZ) * sgn;
      if (vOut > 0) {
        race.vel.x -= sideX * sgn * (vOut * 1.12);
        race.vel.z -= sideZ * sgn * (vOut * 1.12);
        if (vOut > maxOutwardImpact) maxOutwardImpact = vOut;
      }
      touchedBoundary = true;
      boundarySideSign = sgn;
    }

    if (touchedBoundary) {
      if (race.wallHitCooldown <= 0 && maxOutwardImpact > 1.8) {
        race.wallHitCooldown = 0.52;
        race.wallRecoverTimer = phys.wallRecoverSec;
        race.wallTouchCount += 1;
        const rawDrop = clamp(maxOutwardImpact / 22.0, 0.16, 0.36);
        const impactDrop = rawDrop * (1.0 - (phys.wallDropRelief || 0));
        race.speed *= (1.0 - impactDrop);
        playWallBrushSound();
        spawnWallSplashBubbles(race.pos, 10);
      } else {
        race.speed *= Math.max(0.78, 1.0 - 0.85 * dt);
        race.wallRecoverTimer = Math.max(race.wallRecoverTimer, 0.22);
      }
      const safeYaw = channelTanYaw - boundarySideSign * 0.12;
      const diffYaw = wrapAngleSigned(safeYaw - race.yaw);
      race.yaw += diffYaw * Math.min(1, dt * 11.0);
    }

    const finalLat = (race.pos.x - curSample.pt.x) * sideX + (race.pos.z - curSample.pt.z) * sideZ;
    const floorY = computeSeabedWorldY(curSample.pt.y, finalLat, curU);
    const minSwimY = floorY + 1.32;
    const maxSwimY = curSample.pt.y + 19.5; // 기존 대비 4배 이상 높은 열린 심해 상공 개방!

    if (race.pos.y < minSwimY) {
      race.pos.y = minSwimY;
      if (race.vel.y < 0) race.vel.y = 0;
    } else if (race.pos.y > maxSwimY) {
      race.pos.y = maxSwimY;
      if (race.vel.y > 0) race.vel.y = 0;
    }

    if (race.speed > race.maxSpeedReached) race.maxSpeedReached = race.speed;
    race.speedSum += race.speed * dt;
    race.speedSampleCount += dt;

    if (finishArchPos && finishArchTan && curU >= 0.92) {
      if (!_tmpToFinishVec) _tmpToFinishVec = new window.THREE.Vector3();
      _tmpToFinishVec.copy(race.pos).sub(finishArchPos);
      if (_tmpToFinishVec.dot(finishArchTan) >= -0.8 || curU >= 0.954) {
        triggerFinishCelebration(finishArchPos);
        return;
      }
    }

    const isCarving = absSteer > 0.42;
    const targetPitch = clamp(-race.vel.y * 0.048, -0.44, 0.44);
    const targetRoll = clamp(-steerX * 0.64, -0.70, 0.70);
    race.pitch += (targetPitch - race.pitch) * Math.min(1, dt * 8.5);
    race.roll += (targetRoll - race.roll) * Math.min(1, dt * 8.5);

    const floatBob = Math.sin(elapsed * 3.2) * 0.045;
    mountRig.position.set(race.pos.x, race.pos.y + floatBob, race.pos.z);
    mountRig.rotation.set(race.pitch, race.yaw, race.roll);

    if (hydroSlipstreamGroup) {
      const showVeil = (isBoostNow || isRingSurgeNow) && cameraMode === 'third';
      hydroSlipstreamGroup.visible = showVeil;
      if (showVeil) {
        const ud = hydroSlipstreamGroup.userData;
        if (ud.slipShell) {
          ud.slipShell.rotation.z = elapsed * 11.5;
          ud.slipShell.material.opacity = isBoostNow ? 0.30 : 0.16;
        }
        if (ud.innerShell) {
          ud.innerShell.rotation.z = -elapsed * 15.0;
          ud.innerShell.material.opacity = isBoostNow ? 0.24 : 0.12;
        }
        const pulse = (isBoostNow ? 1.02 : 0.90) + Math.sin(elapsed * 22.0) * 0.06;
        hydroSlipstreamGroup.scale.set(pulse, pulse, (isBoostNow ? 1.08 : 0.92) + Math.sin(elapsed * 18.0) * 0.08);
      }
    }

    if (isBoostNow || isRingSurgeNow) {
      race.helixAcc = (race.helixAcc || 0) + dt;
      const helixStep = isBoostNow ? 0.024 : 0.048;
      if (race.helixAcc >= helixStep) {
        race.helixAcc = 0;
        spawnHelixBoostBubbles(race.pos, race.yaw, race.pitch, elapsed, isBoostNow);
      }
    }

    if (isBoostNow) {
      race.shockRingAcc += dt;
      if (race.shockRingAcc >= 0.28) {
        race.shockRingAcc = 0;
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0x99f6e4, 0.88);
      }
    }

    if (fishMeshRoot && app && app.world && typeof app.world.animateCustomFishMesh === 'function') {
      const swimAnimRate = isBoostNow ? 2.65 : (1.35 + clamp(race.speed / phys.maxSpeed, 0, 1.2) * 0.65);
      app.world.animateCustomFishMesh(fishMeshRoot, elapsed, swimAnimRate, null);
    }
    if (riderDiver && typeof riderDiver.update === 'function') {
      riderDiver.update(dt, {
        isMoving: true,
        isUnderwater: true,
        isSurface: false,
        isResting: false,
        speedRatio: clamp(race.speed / phys.maxSpeed, 0, 1),
        turnRoll: race.roll * 0.55,
        verticalPitch: race.pitch,
        swimStyle: 'dolphin',
        isRidingCreature: true,
        rideArchetype: 'custom_saddle',
        rideBoostRatio: isBoostNow ? 1.0 : 0.0
      });
    }

    race.trailAcc += dt;
    const trailStep = isBoostNow ? 0.095 : (isCarving ? 0.15 : 0.24);
    if (race.trailAcc >= trailStep) {
      race.trailAcc = 0;
      spawnSwimBubbles(race.pos, race.yaw, race.roll, isBoostNow ? 2 : 1, isBoostNow, isCarving);
    }

    if (ambientBubbles) {
      ambientBubbles.position.set(Math.floor(race.pos.x / 40) * 40, (elapsed * 0.85) % 4, Math.floor(race.pos.z / 40) * 40);
    }

    const spdRatio = race.speed / Math.max(1, phys.maxSpeed);
    updateRushAudioLoop(spdRatio, isBoostNow || isRingSurgeNow, isCarving);
    updateRaceHUD(isBoostNow, elapsed);
    updateCameraFollow(dt, isBoostNow);
  }

  // ---------------------------------------------------------------------------
  // 우측 하단 시속 계기판 & 우측 상단 화이트 플로팅 지도 렌더링
  // ---------------------------------------------------------------------------
  function updateRaceHUD(isBoostNow, elapsed) {
    if (!dom || !race) return;
    dom.timerEl.textContent = formatStopwatch(race.elapsedMs);

    const isRingSurge = race.ringBoostTimer > 0 || (race.startBoostTimer > 0 && race.startBoostGrade === 'good');
    dom.speedlines.classList.toggle('is-boosting', Boolean(isBoostNow));
    if (!isBoostNow) {
      dom.speedlines.style.opacity = isRingSurge ? '0.48' : '0';
    }

    updateSpeedometerAndBoostUI(isBoostNow);
    drawCourseMinimap(elapsed);
  }

  function updateSpeedometerAndBoostUI(isBoostNow) {
    if (!dom || !race) return;
    const SPEED_ARC_LEN = 201.1;
    const CHARGE_ARC_LEN = 157.1;

    const kmh = speedToKmh(race.speed);
    dom.speedoNum.textContent = String(kmh);

    const maxCruise = Math.max(1, race.phys.maxSpeed);
    const maxBoost = Math.max(maxCruise + 5, race.phys.boostSpeed);
    let spdFrac = 0;
    if (race.speed <= maxCruise) {
      spdFrac = (race.speed / maxCruise) * 0.68;
    } else {
      spdFrac = 0.68 + ((race.speed - maxCruise) / (maxBoost - maxCruise)) * 0.32;
    }
    spdFrac = clamp(spdFrac, 0, 1);

    const isManualBoost = race.boostTimer > 0;
    const isStartBoost = race.startBoostTimer > 0;
    const isRingSurge = race.ringBoostTimer > 0;

    if (dom.speedoArc) {
      dom.speedoArc.style.strokeDashoffset = (SPEED_ARC_LEN * (1 - spdFrac)).toFixed(1);
      if (isStartBoost && race.startBoostGrade === 'perfect') {
        dom.speedoArc.setAttribute('stroke', '#fef08a');
      } else if (isBoostNow || isStartBoost) {
        dom.speedoArc.setAttribute('stroke', '#99f6e4');
      } else if (isRingSurge) {
        dom.speedoArc.setAttribute('stroke', '#7dd3fc');
      } else if (race.wallRecoverTimer > 0) {
        dom.speedoArc.setAttribute('stroke', '#fdba74');
      } else {
        dom.speedoArc.setAttribute('stroke', 'rgba(255, 255, 255, 0.90)');
      }
    }

    if (dom.speedoNeedle) {
      const theta = Math.PI * (1 - spdFrac);
      const nx = 80 + Math.cos(theta) * 64;
      const ny = 80 - Math.sin(theta) * 64;
      dom.speedoNeedle.setAttribute('cx', nx.toFixed(1));
      dom.speedoNeedle.setAttribute('cy', ny.toFixed(1));
    }

    if (phase === 'countdown') {
      if (race.startBoostQueued === 'perfect') {
        dom.speedoState.textContent = '완벽 출발 예약';
        dom.speedoState.style.color = '#fef08a';
      } else if (race.startBoostQueued === 'good') {
        dom.speedoState.textContent = '쾌속 출발 예약';
        dom.speedoState.style.color = '#99f6e4';
      } else if (race.startBoostGrade === 'early') {
        dom.speedoState.textContent = '조금 빨랐어요';
        dom.speedoState.style.color = '#fdba74';
      } else {
        dom.speedoState.textContent = '출발 대기';
        dom.speedoState.style.color = 'rgba(255, 255, 255, 0.80)';
      }
    } else if (isStartBoost) {
      dom.speedoState.textContent = race.startBoostGrade === 'perfect' ? '완벽 출발 가속' : '쾌속 출발 가속';
      dom.speedoState.style.color = race.startBoostGrade === 'perfect' ? '#fef08a' : '#99f6e4';
    } else if (isManualBoost) {
      dom.speedoState.textContent = '초고속 질주';
      dom.speedoState.style.color = '#99f6e4';
    } else if (isRingSurge) {
      dom.speedoState.textContent = race.ringCombo > 1 ? `물고리 ${race.ringCombo}연속 가속` : '물고리 가속';
      dom.speedoState.style.color = '#7dd3fc';
    } else if (race.wallRecoverTimer > 0) {
      dom.speedoState.textContent = '경계 감속';
      dom.speedoState.style.color = '#fdba74';
    } else if (race.isCarveCharging) {
      dom.speedoState.textContent = '유연 선회 충전';
      dom.speedoState.style.color = '#a5f3fc';
    } else if (race.speed >= maxCruise * 0.94) {
      dom.speedoState.textContent = '최고속 순항';
      dom.speedoState.style.color = 'rgba(255, 255, 255, 0.92)';
    } else {
      dom.speedoState.textContent = '가속 중';
      dom.speedoState.style.color = 'rgba(255, 255, 255, 0.72)';
    }

    const pct = Math.floor(race.gauge);
    const ready = phase === 'racing' && pct >= 100 && !isManualBoost;
    const inStartWindow = (phase === 'countdown') ||
      (phase === 'racing' && !race.startBoostAttempted && race.elapsedMs <= 460 && !isManualBoost && !ready);
    const isStartSweetNow = (phase === 'countdown' && !race.startBoostAttempted &&
      race.countdown <= (0.54 + (race.phys.startPerfectExtraWindow || 0) * 0.6)) ||
      (phase === 'racing' && !race.startBoostAttempted && race.elapsedMs <= 460);

    dom.speedoBox.classList.toggle('is-boost-ready', Boolean(ready || isStartSweetNow));
    dom.boostSemiCap.classList.toggle('is-ready', Boolean(ready));
    dom.boostSemiCap.classList.toggle('is-active', Boolean(isManualBoost || isStartBoost));
    dom.boostSemiCap.classList.toggle('is-start-timing', Boolean(inStartWindow && !isStartSweetNow && !race.startBoostAttempted));
    dom.boostSemiCap.classList.toggle('is-start-now', Boolean(isStartSweetNow && !race.startBoostAttempted));
    dom.boostSemiCap.classList.toggle('is-start-perfect', Boolean(phase === 'countdown' && race.startBoostQueued === 'perfect'));
    dom.boostSemiCap.classList.toggle('is-start-good', Boolean(phase === 'countdown' && race.startBoostQueued === 'good'));
    dom.boostSemiCap.classList.toggle('is-start-early', Boolean(phase === 'countdown' && race.startBoostGrade === 'early'));

    if (phase === 'countdown') {
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = String(CHARGE_ARC_LEN);
      dom.speedoChargeTxt.textContent = '타이밍 대기';
      if (race.startBoostQueued === 'perfect') {
        dom.boostCapTitle.textContent = '완벽 타이밍!';
        dom.boostCapSub.textContent = '출발 즉시 폭발 가속';
      } else if (race.startBoostQueued === 'good') {
        dom.boostCapTitle.textContent = '쾌속 타이밍!';
        dom.boostCapSub.textContent = '출발 즉시 가속 발진';
      } else if (race.startBoostGrade === 'early') {
        dom.boostCapTitle.textContent = '조금 빨랐어요';
        dom.boostCapSub.textContent = '출발 순간을 노려보세요';
      } else if (isStartSweetNow) {
        dom.boostCapTitle.textContent = '지금 터치!';
        dom.boostCapSub.textContent = '타이밍 출발 가속';
      } else {
        dom.boostCapTitle.textContent = '출발 가속';
        dom.boostCapSub.textContent = '출발 순간에 터치!';
      }
    } else if (isManualBoost) {
      const remRatio = clamp(race.boostTimer / Math.max(0.5, race.phys.boostDuration), 0, 1);
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = (CHARGE_ARC_LEN * (1 - remRatio)).toFixed(1);
      dom.speedoChargeTxt.textContent = `질주 ${race.boostTimer.toFixed(1)}초`;
      dom.boostCapTitle.textContent = `쾌속 질주 ${race.boostTimer.toFixed(1)}초`;
      dom.boostCapSub.textContent = '물살 한계 돌파';
    } else if (isStartBoost) {
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = (CHARGE_ARC_LEN * (1 - pct / 100)).toFixed(1);
      dom.speedoChargeTxt.textContent = `충전 ${pct}%`;
      dom.boostCapTitle.textContent = race.startBoostGrade === 'perfect' ? '완벽 출발!' : '쾌속 출발!';
      dom.boostCapSub.textContent = `초반 가속 ${race.startBoostTimer.toFixed(1)}초`;
    } else if (inStartWindow) {
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = (CHARGE_ARC_LEN * (1 - pct / 100)).toFixed(1);
      dom.speedoChargeTxt.textContent = `충전 ${pct}%`;
      dom.boostCapTitle.textContent = '지금 터치!';
      dom.boostCapSub.textContent = '타이밍 출발 가속';
    } else if (ready) {
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = '0';
      dom.speedoChargeTxt.textContent = '충전 100%';
      dom.boostCapTitle.textContent = '수중 질주';
      dom.boostCapSub.textContent = '터치해 직선 가속';
    } else {
      if (dom.chargeArc) dom.chargeArc.style.strokeDashoffset = (CHARGE_ARC_LEN * (1 - pct / 100)).toFixed(1);
      dom.speedoChargeTxt.textContent = `충전 ${pct}%`;
    }
  }

  // 오프스크린에 구워 둔 정적 화이트 지도를 복사한 뒤 내 현재 위치 점 1개만 찍음 (초경량 렌더링!)
  function drawCourseMinimap(elapsed) {
    if (!dom || !dom.minimapCanvas || !minimapStaticCanvas || !minimapNormMeta) return;
    const cvs = dom.minimapCanvas;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, cvs.width, cvs.height);
    ctx.drawImage(minimapStaticCanvas, 0, 0);

    if (race && race.pos) {
      const mx = minimapNormMeta.offsetX + (race.pos.x - minimapNormMeta.minX) * minimapNormMeta.scale;
      const my = minimapNormMeta.offsetY + (race.pos.z - minimapNormMeta.minZ) * minimapNormMeta.scale;
      const pulseR = 8.5 + Math.sin((elapsed || 0) * 7.0) * 2.0;

      ctx.beginPath();
      ctx.arc(mx, my, race.boostTimer > 0 ? pulseR + 3.0 : pulseR, 0, Math.PI * 2);
      ctx.fillStyle = race.boostTimer > 0 ? 'rgba(153, 246, 228, 0.45)' : 'rgba(255, 255, 255, 0.32)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = race.boostTimer > 0 ? '#99f6e4' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(10, 18, 28, 0.55)';
      ctx.stroke();
    }
  }

  function updateCameraFollow(dt, isBoostNow = false) {
    if (!riderCamera) return;
    const THREE = window.THREE;
    const isPortraitMobile = window.innerHeight > window.innerWidth;

    // 항상 수직 위쪽(+Y)을 고정하여 360도 원형 루프 어느 방향을 바라봐도 화면이 절대 뒤집히지 않도록 보장!
    riderCamera.up.set(0, 1, 0);

    // 대기실 & 완주 결과 화면: 자동 회전 없이 정면 응시 + 드래그 시 360도 회전! (완주 시 뒤편 골인지점 전체가 자연스러운 바다 배경으로 프레이밍됨)
    if (phase === 'result' && finishArchPos && finishArchTan && mountRig) {
      const anchor = mountRig.position;
      const baseFrontYaw = Math.atan2(finishArchTan.x, finishArchTan.z);
      mountRig.rotation.set(0.02, baseFrontYaw + lobbyTurntableYaw, 0);
      const camDist = isPortraitMobile ? 7.25 : 6.35;
      riderCamera.fov = isPortraitMobile ? 56 : 52;
      riderCamera.updateProjectionMatrix();
      riderCamera.position.set(
        anchor.x + finishArchTan.x * camDist,
        anchor.y + (isPortraitMobile ? 0.88 : 0.86),
        anchor.z + finishArchTan.z * camDist
      );
      const lookCenterY = isPortraitMobile ? 0.28 : 0.36;
      riderCamera.lookAt(anchor.x, anchor.y + lookCenterY, anchor.z);
      return;
    }

    if (phase === 'lobby' || !race) {
      if (!_tmpLobbyFallbackAnchor) _tmpLobbyFallbackAnchor = new THREE.Vector3(0, -5.9, 4.0);
      const anchor = mountRig ? mountRig.position : _tmpLobbyFallbackAnchor.set(0, -5.9, 4.0);
      if (mountRig) {
        mountRig.rotation.set(0.02, lobbyTurntableYaw, 0);
      }
      if (riderSubDrawer === 'wardrobe') {
        const isNarrowDrawer = window.innerWidth <= 768;
        const camDistW = isNarrowDrawer ? 6.45 : 5.95;
        riderCamera.fov = isNarrowDrawer ? 54 : 50;
        riderCamera.updateProjectionMatrix();
        riderCamera.position.set(anchor.x, anchor.y + (isNarrowDrawer ? 0.72 : 0.92), anchor.z + camDistW);
        riderCamera.lookAt(
          anchor.x + (isNarrowDrawer ? 0 : 1.08),
          anchor.y + (isNarrowDrawer ? -0.78 : 0.34),
          anchor.z
        );
        return;
      }
      if (riderSubDrawer === 'fish') {
        const isNarrowDrawer = window.innerWidth <= 768;
        const camDistF = isNarrowDrawer ? 5.35 : 5.05;
        riderCamera.fov = isNarrowDrawer ? 52 : 48;
        riderCamera.updateProjectionMatrix();
        riderCamera.position.set(anchor.x, anchor.y + (isNarrowDrawer ? 0.48 : 0.42), anchor.z + camDistF);
        riderCamera.lookAt(
          anchor.x + (isNarrowDrawer ? 0 : 0.95),
          anchor.y + (isNarrowDrawer ? -0.86 : 0.04),
          anchor.z
        );
        return;
      }
      const camDist = isPortraitMobile ? 7.35 : 6.35;
      riderCamera.fov = isPortraitMobile ? 56 : 52;
      riderCamera.updateProjectionMatrix();
      riderCamera.position.set(anchor.x, anchor.y + (isPortraitMobile ? 1.05 : 1.00), anchor.z + camDist);
      const lookCenterY = isPortraitMobile ? 0.16 : 0.35;
      riderCamera.lookAt(anchor.x, anchor.y + lookCenterY, anchor.z);
      return;
    }

    if (phase === 'finish_cine') {
      const ang = race.yaw + Math.PI * 0.85;
      riderCamera.position.set(
        race.pos.x + Math.sin(ang) * 5.8,
        race.pos.y + 1.25,
        race.pos.z + Math.cos(ang) * 5.8
      );
      riderCamera.lookAt(race.pos.x, race.pos.y + 0.55, race.pos.z);
      return;
    }

    // [체감 속도감 & 추진력 최고속 수압 돌파 카메라 연출]
    const absSpdKmh = speedToKmh(race.speed);
    const spdFrac = clamp((absSpdKmh - 85) / 85, 0, 1.55);
    const minFov = isPortraitMobile ? 63 : 57;
    const cruiseAdd = spdFrac * (isPortraitMobile ? 14 : 12);
    const ringSurgeAdd = ((race.ringBoostTimer > 0 || race.startBoostTimer > 0) && !isBoostNow) ? 6.5 : 0;
    const boostExtra = isBoostNow ? (14.5 + (race.boostCamKick || 0) * 4.2) : ringSurgeAdd;
    const targetFov = minFov + cruiseAdd + boostExtra;
    if (Math.abs(riderCamera.fov - targetFov) > 0.1) {
      riderCamera.fov += (targetFov - riderCamera.fov) * Math.min(1, dt * 8.5);
      riderCamera.updateProjectionMatrix();
    }

    const sinY = Math.sin(race.yaw);
    const cosY = Math.cos(race.yaw);

    if (cameraMode === 'first') {
      riderCamera.position.set(race.pos.x + sinY * 0.25, race.pos.y + 0.86, race.pos.z + cosY * 0.25);
      const lookDist = 18.0;
      riderCamera.lookAt(
        race.pos.x + sinY * lookDist,
        race.pos.y + 0.45 - Math.sin(race.pitch) * lookDist * 0.72,
        race.pos.z + cosY * lookDist
      );
      riderCamera.rotateZ(-race.roll * 0.18);
    } else {
      // [가안 · 카트라이더 정통 상단 부감 시점 — 약 14도 하향 시선!]
      // 캐릭터 뒤통수가 전방 소실점이나 물고리를 가리지 않도록 카메라를 높게 띄워 머리 너머 앞쪽 해저 주로를 시원하게 내려다봄!
      const kickPull = (race.boostCamKick || 0) * 0.78;
      const distBack = (isPortraitMobile ? 6.15 : 5.45) + (isBoostNow ? 0.65 : 0) + kickPull;
      const liftUp = isPortraitMobile ? 3.28 : 2.86;
      if (!_tmpDesiredCamPos) _tmpDesiredCamPos = new THREE.Vector3();
      _tmpDesiredCamPos.set(
        race.pos.x - sinY * distBack,
        race.pos.y + liftUp + Math.sin(race.pitch) * 0.85,
        race.pos.z - cosY * distBack
      );
      if (!race.camPosInit) {
        race.camPosInit = true;
        riderCamera.position.copy(_tmpDesiredCamPos);
      } else {
        const followAlpha = 1 - Math.exp(-dt * 12.5);
        riderCamera.position.lerp(_tmpDesiredCamPos, followAlpha);
      }
      const lookAhead = isPortraitMobile ? 9.6 : 10.5;
      const verticalBias = isPortraitMobile ? -0.72 : -0.62;
      riderCamera.lookAt(
        race.pos.x + sinY * lookAhead,
        race.pos.y + verticalBias - Math.sin(race.pitch) * 3.1,
        race.pos.z + cosY * lookAhead
      );
      // 로컬 시선축으로만 은은하게 기울여 360도 어느 방향에서도 화면 뒤집힘 0% 보장!
      riderCamera.rotateZ(-race.roll * 0.11);
    }
  }

  function triggerFinishCelebration(finishPos) {
    if (!race || phase === 'finish_cine' || phase === 'result') return;
    phase = 'finish_cine';
    race.finishCineTimer = 0;
    race.finalTimeMs = Math.round(race.elapsedMs);
    stopRushAudioLoop();
    playFinishFanfare();
    syncRiderBgmForState();
    syncMountVisibilityByCamera();

    if (hydroSlipstreamGroup) hydroSlipstreamGroup.visible = false;
    dom.speedlines.classList.remove('is-boosting');
    dom.speedlines.style.opacity = '0';

    spawnWallSplashBubbles(finishPos, 28);
    spawnShockwaveBubbleRing(finishPos, race.yaw, 0x99f6e4, 1.75);
    announceSectionText('결승선 통과! 완주 성공!');
    noteRiderOnlineActivity(
      'riderFinish',
      race.mode === 'tuned' ? '물섬 라이더 성능전 완주' : '물섬 라이더 기본전 완주'
    );
  }

  function estimateProvisionalRank(mode, finalMs) {
    const list = mode === 'tuned' ? leaderboardData.tuned : leaderboardData.standard;
    if (!Array.isArray(list) || list.length === 0) return 1;
    const myNick = (app && app.player && app.player.config && app.player.config.name) || '';
    let betterCount = 0;
    for (let i = 0; i < list.length; i++) {
      const row = list[i];
      if (!row) continue;
      if (row.isMe || (myNick && row.nickname === myNick)) continue;
      if (Number(row.bestMs) < finalMs) betterCount++;
    }
    return betterCount + 1;
  }

  function getLocalKnownPersonalBest(mode) {
    const entry = leaderboardData.myBest && leaderboardData.myBest[mode];
    if (entry && Number(entry.bestMs) > 0) {
      return {
        bestMs: Math.floor(Number(entry.bestMs)),
        rank: Number(entry.rank) || 0
      };
    }
    const list = mode === 'tuned' ? leaderboardData.tuned : leaderboardData.standard;
    if (Array.isArray(list)) {
      const myNick = (app && app.player && app.player.config && app.player.config.name) || '';
      for (let i = 0; i < list.length; i++) {
        const row = list[i];
        if (row && (row.isMe || (myNick && row.nickname === myNick)) && Number(row.bestMs) > 0) {
          return {
            bestMs: Math.floor(Number(row.bestMs)),
            rank: Number(row.rank) || (i + 1)
          };
        }
      }
    }
    return null;
  }

  function applyResultRankPresentation(rankNum, modeName, isNewPB, hadPrevRecord) {
    if (!dom || !dom.resultBox) return;
    dom.resultBox.classList.remove('is-rank-1', 'is-rank-2', 'is-rank-3', 'is-rank-top10');
    dom.resRankNum.classList.remove('hidden', 'tier-1', 'tier-2', 'tier-3', 'tier-top10');
    dom.resCrown.classList.add('hidden');

    // 내 기존 최고 기록보다 느리게 들어온 판은 이번 주행 시간이 새 등수인 것처럼 헷갈리지 않도록 깔끔한 '완주 성공'으로 구분!
    if (!isNewPB) {
      dom.resRankNum.classList.add('hidden');
      dom.resBadge.textContent = `${modeName} 완주 성공`;
      return;
    }

    const r = Number(rankNum) || 0;
    const pbSuffix = hadPrevRecord ? ' · 신기록!' : '';

    if (r === 1) {
      dom.resultBox.classList.add('is-rank-1');
      dom.resCrown.classList.remove('hidden');
      dom.resRankNum.classList.add('tier-1');
      dom.resRankNum.textContent = '1위';
      dom.resBadge.textContent = `${modeName} 챔피언${pbSuffix}`;
    } else if (r === 2) {
      dom.resultBox.classList.add('is-rank-2');
      dom.resRankNum.classList.add('tier-2');
      dom.resRankNum.textContent = '2위';
      dom.resBadge.textContent = `${modeName} 준우승${pbSuffix}`;
    } else if (r === 3) {
      dom.resultBox.classList.add('is-rank-3');
      dom.resRankNum.classList.add('tier-3');
      dom.resRankNum.textContent = '3위';
      dom.resBadge.textContent = `${modeName} 입상${pbSuffix}`;
    } else if (r >= 4 && r <= 10) {
      dom.resultBox.classList.add('is-rank-top10');
      dom.resRankNum.classList.add('tier-top10');
      dom.resRankNum.textContent = `${r}위`;
      dom.resBadge.textContent = `${modeName} 상위권${pbSuffix}`;
    } else if (r > 10) {
      dom.resRankNum.textContent = `${r}위`;
      dom.resBadge.textContent = hadPrevRecord ? '최고 기록 경신!' : `${modeName} 기록 등록`;
    } else {
      dom.resRankNum.classList.add('hidden');
      dom.resBadge.textContent = hadPrevRecord ? '최고 기록 경신!' : `${modeName} 완주 성공`;
    }
  }

  function openFinalResultCard() {
    if (!race) return;
    phase = 'result';
    lbCollapsed = window.innerWidth <= 480;
    lobbyTurntableYaw = 0; // 골인 대성문 앞 정면 포즈로 시작!
    document.body.classList.remove('mulseom-rider-racing-compact');
    syncRiderBgmForState();
    syncOceanAtmosphereByProgress(0.954);
    if (riderSunLight && finishArchTan) {
      // 카메라가 바라보는 정면 대각에서 따뜻한 햇살을 비춰 캐릭터 얼굴과 뒤편 골인지점 산호·돌고래가 모두 맑고 화사하게 빛나도록 정렬!
      riderSunLight.position.set(
        finishArchTan.x * 64 - finishArchTan.z * 22,
        58,
        finishArchTan.z * 64 + finishArchTan.x * 22
      );
    }

    const finalMs = race.finalTimeMs || Math.round(race.elapsedMs);
    const finishedMode = race.mode;
    const finishedFish = race.fish;
    const fishLabel = finishedFish.name || '내 물고기';
    const maxKmh = speedToKmh(race.maxSpeedReached);
    const avgMps = race.speedSampleCount > 0 ? (race.speedSum / race.speedSampleCount) : race.phys.maxSpeed;
    const avgKmh = speedToKmh(avgMps);
    const wallTouches = race.wallTouchCount || 0;
    const passedSectors = Math.max(race.sectorsPassed || TOTAL_SECTORS, TOTAL_SECTORS);
    const modeName = finishedMode === 'tuned' ? '성능전' : '기본전';
    lbTab = finishedMode;

    const localPB = getLocalKnownPersonalBest(finishedMode);
    const hadLocalPrev = Boolean(localPB && localPB.bestMs > 0);
    const provisionalIsNewPB = !hadLocalPrev || (finalMs < localPB.bestMs);
    const estRank = provisionalIsNewPB
      ? estimateProvisionalRank(finishedMode, finalMs)
      : (localPB.rank || estimateProvisionalRank(finishedMode, localPB.bestMs));

    lastFinishedSummary = {
      mode: finishedMode,
      modeName,
      finalMs,
      bestMs: provisionalIsNewPB ? finalMs : localPB.bestMs,
      isNewPB: provisionalIsNewPB,
      maxKmh,
      avgKmh,
      fishId: finishedFish.id || '',
      fishName: fishLabel,
      rank: estRank
    };

    positionMountForResultPodium(0);
    if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
      try { riderDiver.triggerHappy(4.0); } catch (e) {}
    }
    renderLeaderboardUI();

    dom.raceHud.classList.add('hidden');
    dom.camBtn.classList.add('hidden');
    dom.pauseBtn.classList.add('hidden');
    dom.exitBtn.classList.remove('hidden');
    dom.showroomDrag.classList.remove('hidden');

    applyResultRankPresentation(estRank <= 10 ? estRank : 0, modeName, provisionalIsNewPB, hadLocalPrev);
    dom.resTime.textContent = formatTimeMs(finalMs);
    dom.resMaxSpd.textContent = String(maxKmh);
    dom.resAvgSpd.textContent = String(avgKmh);
    dom.resClean.textContent = wallTouches === 0 ? '무충돌 완벽' : `스침 ${wallTouches}회`;
    if (!provisionalIsNewPB && localPB) {
      const gapSec = Math.max(0.01, (finalMs - localPB.bestMs) / 1000).toFixed(2);
      const keepTxt = localPB.rank ? `현재 ${localPB.rank}위 유지 중` : `${modeName} 기록 유지 중`;
      dom.resMeta.textContent = `내 최고 ${formatTimeMs(localPB.bestMs)} (${keepTxt}) · 최고 기록보다 +${gapSec}초`;
    } else {
      dom.resMeta.textContent = `단짝 ${fishLabel} · 실시간 순위 집계 중`;
    }
    if (dom.resTrainBtn) {
      dom.resTrainBtn.classList.toggle('hidden', finishedMode !== 'tuned' || !isMemberLoggedIn());
    }

    if (!isMemberLoggedIn()) {
      markGuestTrialCompletedThisVisit();
      savePendingGuestRiderRecord({
        mode: 'standard',
        timeMs: finalMs,
        gatesPassed: passedSectors,
        totalGates: TOTAL_SECTORS,
        fishName: fishLabel,
        fishSpecies: finishedFish.species || 'shark'
      });
      dom.resultBox.classList.add('is-guest-result');
      dom.resRetryBtn.dataset.guestSave = '1';
      dom.resRetryBtn.textContent = riderT(
        '간편 로그인하고 방금 기록 남기기',
        'Sign in & Save This Record',
        '簡単ログインして今の記録を残す'
      );
      dom.resLobbyBtn.textContent = riderT('대기실로', 'Lobby', 'ロビーへ');
      const rankPrefix = (estRank >= 1 && estRank <= 10)
        ? riderT(
            `지금 기록이면 ${modeName} 예상 ${estRank}위! `,
            `Projected #${estRank} in Standard! `,
            `今の記録なら基本戦 予想${estRank}位！`
          )
        : '';
      dom.resMeta.textContent = rankPrefix + riderT(
        '방금 세운 기록을 순위표에 남기고 계속 달려볼까요?',
        'Save the record you just set to the leaderboard and keep racing?',
        '今の記録をランキングに残して続けて走りませんか？'
      );
      dom.resultBox.classList.remove('hidden');
      return;
    }

    dom.resultBox.classList.remove('is-guest-result');
    dom.resRetryBtn.dataset.guestSave = '';
    dom.resRetryBtn.textContent = riderT('다시 헤엄치기', 'Race Again', 'もう一度泳ぐ');
    dom.resLobbyBtn.textContent = riderT('물고기·모드 변경', 'Change Fish / Mode', '魚・モード変更');
    dom.resultBox.classList.remove('hidden');

    submitRaceRecord(finishedMode, finalMs, finishedFish, passedSectors).then(res => {
      if (!dom || phase !== 'result') return;
      if (res && res.ok) {
        const isNewPB = Boolean(res.isNewPersonalBest);
        const prevBest = Math.floor(Number(res.prevBestMs) || 0);
        const hadPrevRecord = prevBest > 0;
        const confirmedRank = Number(res.rank) || estRank;

        if (lastFinishedSummary) {
          lastFinishedSummary.rank = confirmedRank;
          lastFinishedSummary.isNewPB = isNewPB;
          lastFinishedSummary.bestMs = isNewPB ? finalMs : (prevBest || finalMs);
        }
        applyResultRankPresentation(confirmedRank, modeName, isNewPB, hadPrevRecord);

        if (isNewPB) {
          const rankTxt = confirmedRank ? `${modeName} 전체 ${confirmedRank}위` : `${modeName} 기록 등록`;
          if (hadPrevRecord && prevBest > finalMs) {
            const cutSec = ((prevBest - finalMs) / 1000).toFixed(2);
            dom.resMeta.textContent = `단짝 ${fishLabel} · ${rankTxt} 달성! (기존 최고보다 ${cutSec}초 단축)`;
          } else {
            dom.resMeta.textContent = `단짝 ${fishLabel} · 첫 공식 기록 등록! (${rankTxt})`;
          }
        } else {
          const bestKeepMs = prevBest || (localPB && localPB.bestMs) || finalMs;
          const keepRankTxt = confirmedRank ? `현재 ${confirmedRank}위 유지 중` : `${modeName} 기록 유지 중`;
          if (finalMs > bestKeepMs) {
            const gapSec = ((finalMs - bestKeepMs) / 1000).toFixed(2);
            dom.resMeta.textContent = `내 최고 ${formatTimeMs(bestKeepMs)} (${keepRankTxt}) · 최고 기록보다 +${gapSec}초`;
          } else {
            dom.resMeta.textContent = `내 최고 ${formatTimeMs(bestKeepMs)} (${keepRankTxt}) · 최고 기록과 동률`;
          }
        }
      } else {
        dom.resMeta.textContent = `함께 달린 단짝 · ${fishLabel}`;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 사진 캡처 & 영상 촬영 시스템 (메인 해변과 동일하게 꾹 눌러 사진↔영상 전환!)
  // ---------------------------------------------------------------------------
  function getKstLabelSimple() {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}.${m}.${day}`;
  }

  function setRiderCaptureMode(mode) {
    riderCapture.mode = mode === 'video' ? 'video' : 'photo';
    const isVid = riderCapture.mode === 'video';
    if (dom) {
      if (dom.snapSvgPhoto) dom.snapSvgPhoto.classList.toggle('hidden', isVid);
      if (dom.snapSvgVideo) dom.snapSvgVideo.classList.toggle('hidden', !isVid);
      if (dom.resSnapSvgPhoto) dom.resSnapSvgPhoto.classList.toggle('hidden', isVid);
      if (dom.resSnapSvgVideo) dom.resSnapSvgVideo.classList.toggle('hidden', !isVid);
      if (dom.choicePhotoBtn) dom.choicePhotoBtn.classList.toggle('active', !isVid);
      if (dom.choiceVideoBtn) dom.choiceVideoBtn.classList.toggle('active', isVid);
      syncRiderCaptureButtonsUI();
    }
  }

  function syncRiderCaptureButtonsUI() {
    if (!dom) return;
    const isRec = Boolean(riderCapture.recording);
    const isVid = riderCapture.mode === 'video';
    const txt = isRec ? '완료' : (isVid ? '영상' : '촬영');
    if (dom.snapBtn) dom.snapBtn.classList.toggle('is-recording', isRec);
    if (dom.resSnapBtn) dom.resSnapBtn.classList.toggle('is-recording', isRec);
    if (dom.snapLabel) dom.snapLabel.textContent = txt;
    if (dom.resSnapLabel) dom.resSnapLabel.textContent = txt;

    const recBanner = document.getElementById('video-rec-banner');
    if (recBanner && isOpen) {
      recBanner.classList.toggle('hidden', !isRec);
    }
  }

  function closeRiderCapturePopover() {
    if (dom && dom.capturePopover) {
      dom.capturePopover.classList.add('hidden');
      dom.capturePopover.style.top = '';
      dom.capturePopover.style.bottom = '';
    }
  }

  function openRiderCapturePopover(anchorEl) {
    if (!dom || !dom.capturePopover || riderCapture.recording) return;
    setRiderCaptureMode(riderCapture.mode);
    if (anchorEl === dom.resSnapBtn) {
      dom.resultBox.appendChild(dom.capturePopover);
      dom.capturePopover.style.top = 'auto';
      dom.capturePopover.style.bottom = '54px';
      dom.capturePopover.style.right = '14px';
    } else if (dom.snapWrap) {
      dom.snapWrap.appendChild(dom.capturePopover);
      dom.capturePopover.style.top = 'calc(100% + 7px)';
      dom.capturePopover.style.bottom = 'auto';
      dom.capturePopover.style.right = '0';
    }
    dom.capturePopover.classList.remove('hidden');
    if (app && app.sound && typeof app.sound.playPop === 'function') {
      try { app.sound.playPop(); } catch (e) {}
    }
  }

  function bindRiderCaptureButtons() {
    if (!dom) return;
    let holdTimer = null;
    let longPressed = false;
    let downX = 0;
    let downY = 0;

    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    const attachHoldAndClick = btnEl => {
      if (!btnEl) return;
      btnEl.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        downX = e.clientX || 0;
        downY = e.clientY || 0;
        longPressed = false;
        clearHold();
        holdTimer = setTimeout(() => {
          holdTimer = null;
          if (!riderCapture.recording) {
            longPressed = true;
            openRiderCapturePopover(btnEl);
          }
        }, 260);
      });

      btnEl.addEventListener('pointermove', e => {
        if (!holdTimer) return;
        const dx = (e.clientX || 0) - downX;
        const dy = (e.clientY || 0) - downY;
        if (dx * dx + dy * dy > 784) clearHold();
      });

      btnEl.addEventListener('pointerup', e => {
        clearHold();
        if (longPressed && dom.capturePopover && !dom.capturePopover.classList.contains('hidden')) {
          const el = document.elementFromPoint(e.clientX || 0, e.clientY || 0);
          if (el && dom.choicePhotoBtn && (el === dom.choicePhotoBtn || dom.choicePhotoBtn.contains(el))) {
            closeRiderCapturePopover();
            setRiderCaptureMode('photo');
            takeRiderSnapshotPhoto();
          } else if (el && dom.choiceVideoBtn && (el === dom.choiceVideoBtn || dom.choiceVideoBtn.contains(el))) {
            closeRiderCapturePopover();
            setRiderCaptureMode('video');
            startRiderVideoRecording();
          }
        }
      });

      btnEl.addEventListener('pointercancel', clearHold);

      btnEl.addEventListener('contextmenu', e => {
        e.preventDefault();
        clearHold();
        if (!riderCapture.recording) {
          longPressed = true;
          openRiderCapturePopover(btnEl);
        }
      });

      btnEl.addEventListener('click', e => {
        e.stopPropagation();
        clearHold();
        if (longPressed) {
          longPressed = false;
          return;
        }
        if (riderCapture.recording) {
          closeRiderCapturePopover();
          stopRiderVideoRecording(false);
          return;
        }
        if (dom.capturePopover && !dom.capturePopover.classList.contains('hidden')) {
          closeRiderCapturePopover();
          return;
        }
        if (riderCapture.mode === 'video') {
          startRiderVideoRecording();
        } else {
          takeRiderSnapshotPhoto();
        }
      });
    };

    attachHoldAndClick(dom.snapBtn);
    attachHoldAndClick(dom.resSnapBtn);

    if (dom.choicePhotoBtn) {
      dom.choicePhotoBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeRiderCapturePopover();
        setRiderCaptureMode('photo');
        takeRiderSnapshotPhoto();
      });
    }
    if (dom.choiceVideoBtn) {
      dom.choiceVideoBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeRiderCapturePopover();
        setRiderCaptureMode('video');
        startRiderVideoRecording();
      });
    }

    document.addEventListener('pointerdown', e => {
      if (!isOpen || !dom || !dom.capturePopover || dom.capturePopover.classList.contains('hidden')) return;
      const t = e.target;
      if (dom.capturePopover.contains(t)) return;
      if (dom.snapBtn && dom.snapBtn.contains(t)) return;
      if (dom.resSnapBtn && dom.resSnapBtn.contains(t)) return;
      closeRiderCapturePopover();
    });

    const globalStopBtn = document.getElementById('video-rec-stop-btn');
    if (globalStopBtn && !globalStopBtn._msRiderStopBound) {
      globalStopBtn._msRiderStopBound = true;
      globalStopBtn.addEventListener('click', e => {
        if (isOpen && riderCapture.recording) {
          e.stopImmediatePropagation();
          stopRiderVideoRecording(false);
        }
      }, true);
    }
  }

  function triggerRiderShutterFlash() {
    if (app && app.sound && typeof app.sound.playPop === 'function') {
      try { app.sound.playPop(); } catch (e) {}
    }
    const fl = document.createElement('div');
    fl.className = 'ms-rider-flash';
    document.body.appendChild(fl);
    setTimeout(() => {
      if (fl.parentNode) fl.parentNode.removeChild(fl);
    }, 280);
  }

  function getRankWatermarkStyle(rank) {
    const r = Number(rank) || 0;
    if (r === 1) return { color: '#fef08a', label: '1위 챔피언' };
    if (r === 2) return { color: '#bae6fd', label: '2위 준우승' };
    if (r === 3) return { color: '#fda4af', label: '3위 입상' };
    if (r >= 4 && r <= 10) return { color: '#99f6e4', label: `${r}위 상위권` };
    if (r > 10) return { color: '#e0f2fe', label: `${r}위 완주` };
    return null;
  }

  function takeRiderSnapshotPhoto() {
    if (!app || !app.renderer || !riderScene || !riderCamera) return;
    triggerRiderShutterFlash();
    if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
      try { riderDiver.triggerHappy(2.2); } catch (e) {}
    }

    const prevExp = app.renderer.toneMappingExposure;
    app.renderer.toneMappingExposure = 0.94;
    try {
      app.renderer.render(riderScene, riderCamera);
    } catch (e) {}
    app.renderer.toneMappingExposure = prevExp;

    const glCanvas = app.renderer.domElement;
    if (!glCanvas || !glCanvas.width || !glCanvas.height) return;

    const isPortrait = glCanvas.height >= glCanvas.width;
    const cardW = isPortrait ? 1080 : 1440;
    const cardH = isPortrait ? 1440 : 1080;
    const pad = 50;
    const bottomSpace = 178;
    const photoW = cardW - pad * 2;
    const photoH = cardH - pad - bottomSpace;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cardW;
    outCanvas.height = cardH;
    const ctx = outCanvas.getContext('2d');

    const srcAspect = glCanvas.width / Math.max(1, glCanvas.height);
    const fullAspect = cardW / cardH;
    let sx = 0, sy = 0, sw = glCanvas.width, sh = glCanvas.height;
    if (srcAspect > fullAspect) {
      sw = glCanvas.height * fullAspect;
      sx = (glCanvas.width - sw) / 2;
    } else {
      sh = glCanvas.width / fullAspect;
      sy = (glCanvas.height - sh) / 2;
    }

    ctx.clearRect(0, 0, cardW, cardH);
    ctx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, cardW, cardH);

    // 메인 해변과 100% 동일한 깔끔한 반투명 다크 글래스 폴라로이드 프레임 (원색 테두리·상단 스티커 없이 수중 사진 창 100% 청량 유지!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cardW, cardH);
    if (ctx.roundRect) ctx.roundRect(pad, pad, photoW, photoH, 26);
    else ctx.rect(pad, pad, photoW, photoH);
    ctx.fillStyle = 'rgba(15, 24, 36, 0.50)';
    ctx.fill('evenodd');
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(20, 20, cardW - 40, cardH - 40);

    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pad, pad, photoW, photoH, 26);
    else ctx.rect(pad, pad, photoW, photoH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    const fontFam = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    const diverName = (app.player && app.player.config && app.player.config.name) || '윤슬다이버';
    const dateStr = getKstLabelSimple();

    const textY = cardH - bottomSpace + 70;
    const innerSpanW = cardW - pad * 2;
    ctx.save();
    ctx.shadowColor = 'rgba(8, 15, 26, 0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2.4;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 38px ${fontFam}`;
    ctx.fillText('MULSEOM · 물섬 라이더', pad + 8, textY);

    let leftSub = '';
    let rightLine2 = '';
    if (phase === 'result' && lastFinishedSummary) {
      if (lastFinishedSummary.isNewPB) {
        const rkStr = lastFinishedSummary.rank ? `${lastFinishedSummary.modeName} ${lastFinishedSummary.rank}위` : lastFinishedSummary.modeName;
        leftSub = `${rkStr} · ${formatTimeMs(lastFinishedSummary.finalMs)} · 단짝 ${lastFinishedSummary.fishName}`;
        const rw = getRankWatermarkStyle(lastFinishedSummary.rank);
        ctx.fillStyle = rw ? rw.color : 'rgba(255, 255, 255, 0.88)';
      } else {
        const keepStr = lastFinishedSummary.rank ? ` · 최고 ${lastFinishedSummary.rank}위 유지` : '';
        leftSub = `${lastFinishedSummary.modeName} 완주 ${formatTimeMs(lastFinishedSummary.finalMs)}${keepStr} · 단짝 ${lastFinishedSummary.fishName}`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
      }
      rightLine2 = `최고 시속 ${lastFinishedSummary.maxKmh} · ${diverName}`;
    } else if (race && phase === 'racing') {
      const secObj = SECTION_DEFS.find(s => s.id === race.currentSectionId) || SECTION_DEFS[0];
      leftSub = `${secObj.title} · 단짝 ${(race.fish && race.fish.name) || '내 물고기'}`;
      rightLine2 = `시속 ${speedToKmh(race.speed)} · ${diverName}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    } else {
      const adults = getMyAdultFishes();
      const curF = adults.find(f => f.id === selectedFishId) || adults[0];
      leftSub = `윤슬 산호 화원 · 단짝 ${(curF && curF.name) || '내 물고기'}`;
      rightLine2 = `출발 대기 · ${diverName}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    }
    ctx.font = `500 25px ${fontFam}`;
    ctx.fillText(leftSub, pad + 8, textY + 46, innerSpanW * 0.54);

    const rightX = cardW - pad - 8;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#99f6e4';
    ctx.font = `600 26px ${fontFam}`;
    ctx.fillText(`🌊 수중 레이싱 · ${dateStr}`, rightX, textY + 2);

    ctx.fillStyle = 'rgba(235, 248, 255, 0.94)';
    ctx.font = `500 25px ${fontFam}`;
    ctx.fillText(rightLine2, rightX, textY + 46, innerSpanW * 0.43);
    ctx.restore();

    const dataUrl = outCanvas.toDataURL('image/png');
    app.lastPhotoDataUrl = dataUrl;
    app.lastCapturedMediaType = 'photo';
    app.lastCaptureContext = (phase === 'result' && lastFinishedSummary)
      ? {
          source: 'rider_result',
          mode: lastFinishedSummary.mode,
          modeName: lastFinishedSummary.modeName,
          timeStr: formatTimeMs(lastFinishedSummary.finalMs),
          rank: lastFinishedSummary.rank,
          fishName: lastFinishedSummary.fishName
        }
      : { source: 'rider' };
    outCanvas.toBlob(blob => {
      app.lastPhotoBlob = blob;
    }, 'image/png');

    const titleEl = document.getElementById('photo-modal-title');
    const descEl = document.getElementById('photo-modal-desc');
    if (titleEl) titleEl.textContent = '물섬 라이더 · 수중 기념사진';
    if (descEl) {
      descEl.textContent = (phase === 'result' && lastFinishedSummary)
        ? riderT(
            '저장·공유하기를 누르면 내 친구 초대 링크도 함께 공유돼요!',
            'Tap Save / Share to share your record card with your friend invite link!',
            '保存・共有を押すと、お友だち招待リンクも一緒に共有されます！'
          )
        : '사진을 저장하거나 친구들에게 공유해보세요';
    }

    const vidEl = document.getElementById('photo-preview-video');
    if (vidEl) {
      try { vidEl.pause(); } catch (e) {}
      vidEl.classList.add('hidden');
    }
    const imgEl = document.getElementById('photo-preview-img');
    if (imgEl) {
      imgEl.src = dataUrl;
      imgEl.classList.remove('hidden');
    }
    const modal = document.getElementById('photo-modal');
    if (modal) modal.classList.remove('hidden');

    if (!app._shownRiderHoldTipOnce) {
      app._shownRiderHoldTipOnce = true;
      if (typeof app.showToast === 'function') {
        app.showToast('🎬', '촬영 버튼을 꾹 누르면 영상 촬영으로도 바꿀 수 있어요!', '', 3400);
      }
    }
  }

  function drawRiderVideoWatermarkOverlay(w, h) {
    const oCtx = riderCapture.overlayCtx;
    if (!oCtx) return false;
    const diverName = (app && app.player && app.player.config && app.player.config.name) || '윤슬다이버';
    const subKey = (phase === 'result' && lastFinishedSummary)
      ? `res|${lastFinishedSummary.rank}|${lastFinishedSummary.finalMs}|${lastFinishedSummary.isNewPB ? 1 : 0}`
      : `${phase}|${selectedMode}|${selectedFishId}`;
    const key = `tl2|${w}x${h}|${diverName}|${subKey}`;
    if (riderCapture.overlayKey === key) return false;
    riderCapture.overlayKey = key;

    oCtx.clearRect(0, 0, w, h);
    const k = clamp(Math.min(w, h) / 560, 0.76, 1.18);
    const padX = Math.round(24 * k);
    const topY = Math.round(26 * k);
    const fontFam = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';

    oCtx.save();
    oCtx.shadowColor = 'rgba(4, 14, 26, 0.68)';
    oCtx.shadowBlur = Math.round(9 * k);
    oCtx.shadowOffsetY = Math.round(1.5 * k);

    oCtx.textAlign = 'left';
    oCtx.textBaseline = 'top';
    oCtx.fillStyle = '#ffffff';
    oCtx.font = `700 ${Math.round(22 * k)}px ${fontFam}`;
    oCtx.fillText(`물섬 라이더 · ${diverName}`, padX, topY);

    const line2Y = topY + Math.round(27 * k);
    if (phase === 'result' && lastFinishedSummary) {
      if (lastFinishedSummary.isNewPB) {
        const rw = getRankWatermarkStyle(lastFinishedSummary.rank);
        oCtx.fillStyle = rw ? rw.color : '#99f6e4';
        oCtx.font = `600 ${Math.round(18 * k)}px ${fontFam}`;
        const rTxt = rw ? `${rw.label} · ${formatTimeMs(lastFinishedSummary.finalMs)}` : `완주 ${formatTimeMs(lastFinishedSummary.finalMs)}`;
        oCtx.fillText(rTxt, padX, line2Y);
      } else {
        oCtx.fillStyle = '#99f6e4';
        oCtx.font = `600 ${Math.round(18 * k)}px ${fontFam}`;
        const keepTxt = lastFinishedSummary.rank ? ` (최고 ${lastFinishedSummary.rank}위 유지)` : '';
        oCtx.fillText(`완주 ${formatTimeMs(lastFinishedSummary.finalMs)}${keepTxt}`, padX, line2Y);
      }
    } else {
      oCtx.fillStyle = '#99f6e4';
      oCtx.font = `500 ${Math.round(17 * k)}px ${fontFam}`;
      oCtx.fillText('mulseom.pages.dev', padX, line2Y);
    }
    oCtx.restore();
    return true;
  }

  function isRiderMobileDevice() {
    let ua = '';
    let touchPoints = 0;
    try {
      ua = String((navigator && navigator.userAgent) || '');
      touchPoints = Number((navigator && navigator.maxTouchPoints) || 0);
    } catch (e) {}
    const minSide = Math.min(window.innerWidth || 1024, window.innerHeight || 768);
    return Boolean(
      minSide <= 820 ||
      /iPhone|iPad|iPod|Android/i.test(ua) ||
      (/Macintosh/i.test(ua) && touchPoints > 1)
    );
  }

  function isRiderMobileWebKit() {
    let ua = '';
    let touchPoints = 0;
    try {
      ua = String((navigator && navigator.userAgent) || '');
      touchPoints = Number((navigator && navigator.maxTouchPoints) || 0);
    } catch (e) {}
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return true;
    return Boolean(
      isRiderMobileDevice() &&
      /AppleWebKit/i.test(ua) &&
      !/Chrome\/|CriOS\/|FxiOS\/|EdgiOS\/|SamsungBrowser\//i.test(ua)
    );
  }

  function openRiderCanvasStream(canvas, preferAuto30) {
    const capFn = canvas && (canvas.captureStream || canvas.mozCaptureStream || canvas.webkitCaptureStream);
    if (!capFn) return null;

    if (!preferAuto30) {
      try {
        if (typeof window.CanvasCaptureMediaStreamTrack !== 'undefined' &&
            typeof window.CanvasCaptureMediaStreamTrack.prototype.requestFrame === 'function') {
          const manualStream = capFn.call(canvas, 0);
          const vt = manualStream && manualStream.getVideoTracks ? manualStream.getVideoTracks()[0] : null;
          if (vt && typeof vt.requestFrame === 'function') {
            return { stream: manualStream, manual: true };
          }
          if (manualStream && manualStream.getTracks) {
            manualStream.getTracks().forEach(t => { try { t.stop(); } catch (e2) {} });
          }
        }
      } catch (e) {}
    }

    try {
      const autoStream = capFn.call(canvas, 30);
      if (autoStream) return { stream: autoStream, manual: false };
    } catch (e) {}
    try {
      const fallbackStream = capFn.call(canvas);
      if (fallbackStream) return { stream: fallbackStream, manual: false };
    } catch (e) {}
    return null;
  }

  function attachRiderDirectOverlayTexture(overlayCanvas) {
    const THREE = window.THREE;
    if (!THREE || !riderCapture.overlayMat || !overlayCanvas) return;
    if (riderCapture.overlayTex) {
      try { riderCapture.overlayTex.dispose(); } catch (e) {}
    }
    const tex = new THREE.CanvasTexture(overlayCanvas);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    riderCapture.overlayTex = tex;
    riderCapture.overlayMat.map = tex;
    riderCapture.overlayMat.needsUpdate = true;
  }

  function setupRiderDirectOverlay(glCanvas) {
    const THREE = window.THREE;
    if (!THREE || !app || !app.renderer) throw new Error('three unavailable');
    const w = Math.max(2, glCanvas.width);
    const h = Math.max(2, glCanvas.height);
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = w;
    overlayCanvas.height = h;
    const overlayCtx = overlayCanvas.getContext('2d');
    if (!overlayCtx) throw new Error('2d context unavailable');

    riderCapture.overlayCanvas = overlayCanvas;
    riderCapture.overlayCtx = overlayCtx;
    riderCapture.overlayKey = '';
    riderCapture.overlayGeo = new THREE.PlaneGeometry(2, 2);
    riderCapture.overlayMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false
    });
    riderCapture.overlayMat.toneMapped = false;

    const mesh = new THREE.Mesh(riderCapture.overlayGeo, riderCapture.overlayMat);
    mesh.position.z = -0.5;
    mesh.frustumCulled = false;
    mesh.renderOrder = 9999;

    riderCapture.overlayScene = new THREE.Scene();
    riderCapture.overlayScene.add(mesh);
    riderCapture.overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    attachRiderDirectOverlayTexture(overlayCanvas);
  }

  function disposeRiderOverlayPass() {
    if (riderCapture.overlayTex) {
      try { riderCapture.overlayTex.dispose(); } catch (e) {}
      riderCapture.overlayTex = null;
    }
    if (riderCapture.overlayMat) {
      try { riderCapture.overlayMat.dispose(); } catch (e) {}
      riderCapture.overlayMat = null;
    }
    if (riderCapture.overlayGeo) {
      try { riderCapture.overlayGeo.dispose(); } catch (e) {}
      riderCapture.overlayGeo = null;
    }
    riderCapture.overlayScene = null;
    riderCapture.overlayCam = null;
  }

  function renderRiderVideoOverlayPass() {
    if (
      riderCapture.recMode !== 'direct' ||
      !riderCapture.overlayScene ||
      !riderCapture.overlayCam ||
      !riderCapture.overlayCanvas ||
      !app ||
      !app.renderer
    ) {
      return;
    }
    const glCanvas = app.renderer.domElement;
    const needW = Math.max(2, glCanvas.width);
    const needH = Math.max(2, glCanvas.height);
    if (riderCapture.overlayCanvas.width !== needW || riderCapture.overlayCanvas.height !== needH) {
      riderCapture.overlayCanvas.width = needW;
      riderCapture.overlayCanvas.height = needH;
      riderCapture.overlayKey = '';
      attachRiderDirectOverlayTexture(riderCapture.overlayCanvas);
    }
    const redrawn = drawRiderVideoWatermarkOverlay(needW, needH);
    if (redrawn && riderCapture.overlayTex) {
      riderCapture.overlayTex.needsUpdate = true;
    }

    const r = app.renderer;
    const prevAutoClear = r.autoClear;
    r.autoClear = false;
    try {
      r.render(riderCapture.overlayScene, riderCapture.overlayCam);
    } catch (e) {}
    r.autoClear = prevAutoClear;
  }

  function startRiderVideoRecording() {
    if (!app || !app.renderer || riderCapture.recording || riderCapture.recorder) return;
    const glCanvas = app.renderer.domElement;
    const capFn = glCanvas && (glCanvas.captureStream || glCanvas.mozCaptureStream || glCanvas.webkitCaptureStream);
    if (!capFn || typeof window.MediaRecorder === 'undefined') {
      if (typeof app.showToast === 'function') {
        app.showToast('📷', '이 브라우저에서는 영상 녹화를 지원하지 않아요', '대신 기념사진을 촬영해 드릴게요!');
      }
      takeRiderSnapshotPhoto();
      return;
    }

    if (app.sound && typeof app.sound.playPop === 'function') {
      try { app.sound.playPop(); } catch (e) {}
    }

    const isMob = isRiderMobileDevice();
    const isWebKitMob = isRiderMobileWebKit();
    const srcW = Math.max(2, glCanvas.width);
    const srcH = Math.max(2, glCanvas.height);
    const srcLongSide = Math.max(srcW, srcH);

    let forcedMode = '';
    try { forcedMode = String(localStorage.getItem('mulseom_rec_mode') || '').toLowerCase(); } catch (e) {}
    let recMode = (forcedMode === 'composite' || (forcedMode !== 'direct' && srcLongSide > 1920) || !window.THREE)
      ? 'composite'
      : 'direct';

    let captureInfo = null;
    riderCapture.compCanvas = null;
    riderCapture.compCtx = null;
    riderCapture.overlayCanvas = null;
    riderCapture.overlayCtx = null;
    riderCapture.overlayKey = '';

    if (recMode === 'direct') {
      try {
        riderCapture.recMode = 'direct';
        setupRiderDirectOverlay(glCanvas);
        const prevExp = app.renderer.toneMappingExposure;
        app.renderer.toneMappingExposure = 0.94;
        app.renderer.render(riderScene, riderCamera);
        app.renderer.toneMappingExposure = prevExp;
        renderRiderVideoOverlayPass();
        // 모바일 WebKit에서는 captureStream(0) 대신 안정적인 captureStream(30) 우선 적용
        captureInfo = openRiderCanvasStream(glCanvas, isWebKitMob);
        if (!captureInfo) throw new Error('direct stream failed');
      } catch (e) {
        disposeRiderOverlayPass();
        riderCapture.overlayCanvas = null;
        riderCapture.overlayCtx = null;
        captureInfo = null;
        recMode = 'composite';
      }
    }

    if (!captureInfo) {
      try {
        riderCapture.recMode = 'composite';
        const maxSide = isMob ? 960 : 1280;
        const fit = Math.min(1, maxSide / Math.max(srcW, srcH));
        const compW = Math.max(2, Math.round((srcW * fit) / 2) * 2);
        const compH = Math.max(2, Math.round((srcH * fit) / 2) * 2);

        const compCanvas = document.createElement('canvas');
        compCanvas.width = compW;
        compCanvas.height = compH;
        const compCtx = compCanvas.getContext('2d', { alpha: false }) || compCanvas.getContext('2d');

        const overlayCanvas = document.createElement('canvas');
        overlayCanvas.width = compW;
        overlayCanvas.height = compH;
        const overlayCtx = overlayCanvas.getContext('2d');
        if (!compCtx || !overlayCtx) throw new Error('2d unavailable');

        riderCapture.compCanvas = compCanvas;
        riderCapture.compCtx = compCtx;
        riderCapture.overlayCanvas = overlayCanvas;
        riderCapture.overlayCtx = overlayCtx;
        riderCapture.overlayKey = '';

        const prevExp = app.renderer.toneMappingExposure;
        app.renderer.toneMappingExposure = 0.94;
        app.renderer.render(riderScene, riderCamera);
        app.renderer.toneMappingExposure = prevExp;

        drawRiderVideoWatermarkOverlay(compW, compH);
        compCtx.drawImage(glCanvas, 0, 0, compW, compH);
        compCtx.drawImage(overlayCanvas, 0, 0);

        captureInfo = openRiderCanvasStream(compCanvas, true) || openRiderCanvasStream(glCanvas, true);
        if (!captureInfo) throw new Error('composite stream failed');
      } catch (e) {
        cleanupRiderVideoResources();
        if (typeof app.showToast === 'function') {
          app.showToast('📷', '영상 스트림을 시작할 수 없어요', '기념사진 촬영을 이용해 주세요.');
        }
        return;
      }
    }

    const stream = captureInfo.stream;
    const tracks = [...stream.getVideoTracks()];
    riderCapture.stream = stream;
    riderCapture.videoTrack = tracks[0] || null;
    riderCapture.manualFrames = Boolean(captureInfo.manual && riderCapture.videoTrack && typeof riderCapture.videoTrack.requestFrame === 'function');

    // 라이더 고정 녹음 믹스 버스(recBusGain)를 통해 배경음악이 교체되어도 끊김 없이 녹음
    try {
      const aCtx = getAudioCtx();
      if (aCtx && !isSoundMuted() && typeof aCtx.createMediaStreamDestination === 'function') {
        const recBus = ensureRiderRecBusGain(aCtx);
        if (recBus) {
          if (riderAudio.bgmGain && riderAudio.bgmSourceCtx === aCtx) {
            try { riderAudio.bgmGain.connect(recBus); } catch (e) {}
          }
          if (riderAudio.rushGain) {
            try { riderAudio.rushGain.connect(recBus); } catch (e) {}
          }
          const dest = aCtx.createMediaStreamDestination();
          const tap = aCtx.createGain();
          tap.gain.value = 1.0;
          recBus.connect(tap);
          tap.connect(dest);
          riderCapture.audioDest = dest;
          riderCapture.recBusTap = tap;
          const aTracks = dest.stream.getAudioTracks();
          if (aTracks && aTracks.length > 0) tracks.push(aTracks[0]);
        }
      }
    } catch (e) {}

    const recStream = new MediaStream(tracks);
    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    let chosenMime = '';
    for (let i = 0; i < mimeCandidates.length; i++) {
      try {
        if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(mimeCandidates[i])) {
          chosenMime = mimeCandidates[i];
          break;
        }
      } catch (e) {}
    }

    let recorder = null;
    try {
      const bps = isMob ? 2600000 : 4200000;
      recorder = new MediaRecorder(recStream, chosenMime ? { mimeType: chosenMime, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps });
    } catch (e) {
      try {
        recorder = new MediaRecorder(stream);
      } catch (e2) {
        cleanupRiderVideoResources();
        if (typeof app.showToast === 'function') {
          app.showToast('📷', '영상 녹화를 시작할 수 없어요', '기념사진 촬영을 이용해 주세요.');
        }
        return;
      }
    }

    riderCapture.chunks = [];
    riderCapture.mimeType = (recorder && recorder.mimeType) || chosenMime || 'video/mp4';
    riderCapture.recorder = recorder;
    riderCapture.recording = true;
    riderCapture.stopFinalized = false;
    riderCapture._discardOnStop = false;
    riderCapture.startMs = performance.now();
    riderCapture.nextFrameMs = 0;

    recorder.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) riderCapture.chunks.push(ev.data);
    };
    recorder.onstop = () => {
      handleRiderRecorderStopped();
    };

    try {
      recorder.start(500);
    } catch (e) {
      cleanupRiderVideoResources();
      return;
    }

    syncRiderCaptureButtonsUI();
    const timerEl = document.getElementById('video-rec-timer');
    if (timerEl) timerEl.textContent = '00:00';

    if (riderCapture.timerInterval) clearInterval(riderCapture.timerInterval);
    riderCapture.timerInterval = setInterval(() => {
      if (!riderCapture.recording) return;
      const sec = Math.floor((performance.now() - riderCapture.startMs) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      const tEl = document.getElementById('video-rec-timer');
      if (tEl) tEl.textContent = `${mm}:${ss}`;
      if (sec >= 30) {
        stopRiderVideoRecording(false);
      }
    }, 250);

    if (typeof app.showToast === 'function') {
      app.showToast('🎬', '물섬 라이더 영상 촬영을 시작했어요', '최대 30초까지 녹화되며 완료를 누르면 저장돼요.');
    }
  }

  function tickRiderVideoCaptureFrame() {
    if (!riderCapture.recording || !app || !app.renderer) return;
    const now = performance.now();
    const interval = 1000 / 30;
    if (riderCapture.nextFrameMs && now + 2 < riderCapture.nextFrameMs) return;
    riderCapture.nextFrameMs = riderCapture.nextFrameMs ? (riderCapture.nextFrameMs + interval) : (now + interval);
    if (now - riderCapture.nextFrameMs > interval * 2) {
      riderCapture.nextFrameMs = now + interval;
    }

    try {
      if (riderCapture.recMode === 'composite' && riderCapture.compCtx && riderCapture.compCanvas) {
        const glCanvas = app.renderer.domElement;
        const w = riderCapture.compCanvas.width;
        const h = riderCapture.compCanvas.height;
        drawRiderVideoWatermarkOverlay(w, h);
        riderCapture.compCtx.drawImage(glCanvas, 0, 0, w, h);
        if (riderCapture.overlayCanvas) {
          riderCapture.compCtx.drawImage(riderCapture.overlayCanvas, 0, 0);
        }
      }
      if (riderCapture.manualFrames && riderCapture.videoTrack) {
        riderCapture.videoTrack.requestFrame();
      }
    } catch (e) {}
  }

  function cleanupRiderVideoResources() {
    riderCapture.recording = false;
    if (riderCapture.timerInterval) {
      clearInterval(riderCapture.timerInterval);
      riderCapture.timerInterval = null;
    }
    if (riderCapture.stopGuardTimer) {
      clearTimeout(riderCapture.stopGuardTimer);
      riderCapture.stopGuardTimer = null;
    }
    const wasDirect = riderCapture.recMode === 'direct' && Boolean(riderCapture.overlayScene);
    disposeRiderOverlayPass();
    if (riderCapture.recBusTap) {
      try { riderCapture.recBusTap.disconnect(); } catch (e) {}
      riderCapture.recBusTap = null;
    }
    riderCapture.audioDest = null;
    if (riderCapture.videoTrack) {
      try { riderCapture.videoTrack.stop(); } catch (e) {}
      riderCapture.videoTrack = null;
    }
    riderCapture.stream = null;
    riderCapture.recorder = null;
    riderCapture.compCanvas = null;
    riderCapture.compCtx = null;
    riderCapture.overlayCanvas = null;
    riderCapture.overlayCtx = null;
    syncRiderCaptureButtonsUI();

    if (wasDirect && isOpen && app && app.renderer && riderScene && riderCamera) {
      try {
        const prevExp = app.renderer.toneMappingExposure;
        app.renderer.toneMappingExposure = 0.94;
        app.renderer.render(riderScene, riderCamera);
        app.renderer.toneMappingExposure = prevExp;
      } catch (e) {}
    }
  }

  function handleRiderRecorderStopped() {
    if (riderCapture.stopFinalized) return;
    riderCapture.stopFinalized = true;
    if (riderCapture.stopGuardTimer) {
      clearTimeout(riderCapture.stopGuardTimer);
      riderCapture.stopGuardTimer = null;
    }
    try {
      finalizeRiderVideoRecording();
    } finally {
      cleanupRiderVideoResources();
    }
  }

  function stopRiderVideoRecording(silentDiscard = false) {
    if (silentDiscard) {
      riderCapture._discardOnStop = true;
    }
    if (!riderCapture.recording) return;
    riderCapture.recording = false;
    riderCapture._discardOnStop = Boolean(silentDiscard);

    if (riderCapture.timerInterval) {
      clearInterval(riderCapture.timerInterval);
      riderCapture.timerInterval = null;
    }
    syncRiderCaptureButtonsUI();

    const rec = riderCapture.recorder;
    if (rec && rec.state !== 'inactive') {
      try {
        if (typeof rec.requestData === 'function') rec.requestData();
      } catch (e) {}

      if (riderCapture.stopGuardTimer) clearTimeout(riderCapture.stopGuardTimer);
      riderCapture.stopGuardTimer = setTimeout(() => {
        riderCapture.stopGuardTimer = null;
        handleRiderRecorderStopped();
      }, 900);

      try {
        rec.stop();
        return;
      } catch (e) {
        handleRiderRecorderStopped();
        return;
      }
    }

    handleRiderRecorderStopped();
  }

  function finalizeRiderVideoRecording() {
    if (riderCapture._discardOnStop) {
      riderCapture.chunks = [];
      return;
    }
    if (!app) {
      riderCapture.chunks = [];
      return;
    }

    const chunks = Array.isArray(riderCapture.chunks) ? riderCapture.chunks : [];
    let totalBytes = 0;
    for (let i = 0; i < chunks.length; i++) {
      totalBytes += (chunks[i] && chunks[i].size) ? chunks[i].size : 0;
    }
    if (chunks.length === 0 || totalBytes === 0) {
      riderCapture.chunks = [];
      if (typeof app.showToast === 'function') {
        app.showToast('🎬', '영상이 너무 짧아 저장되지 않았어요', '1초 이상 촬영한 뒤 완료를 눌러 주세요.');
      }
      return;
    }

    if (app.sound && typeof app.sound.playPop === 'function') {
      try { app.sound.playPop(); } catch (e) {}
    }

    const isMp4 = (riderCapture.mimeType || '').indexOf('mp4') !== -1;
    const mime = isMp4 ? 'video/mp4' : 'video/webm';
    const blob = new Blob(chunks, { type: mime });
    riderCapture.chunks = [];

    app.lastVideoBlob = blob;
    app.lastVideoExt = isMp4 ? 'mp4' : 'webm';
    app.lastVideoMime = mime;
    if (app.lastVideoUrl) {
      try { URL.revokeObjectURL(app.lastVideoUrl); } catch (e) {}
    }
    app.lastVideoUrl = URL.createObjectURL(blob);
    app.lastCapturedMediaType = 'video';
    app.lastCaptureContext = (phase === 'result' && lastFinishedSummary)
      ? {
          source: 'rider_result',
          mode: lastFinishedSummary.mode,
          modeName: lastFinishedSummary.modeName,
          timeStr: formatTimeMs(lastFinishedSummary.finalMs),
          rank: lastFinishedSummary.rank,
          fishName: lastFinishedSummary.fishName
        }
      : { source: 'rider' };

    const titleEl = document.getElementById('photo-modal-title');
    const descEl = document.getElementById('photo-modal-desc');
    if (titleEl) titleEl.textContent = '물섬 라이더 · 수중 주행 영상';
    if (descEl) {
      descEl.textContent = (phase === 'result' && lastFinishedSummary)
        ? riderT(
            '저장·공유하기를 누르면 내 친구 초대 링크도 함께 복사돼요!',
            'Tap Save / Share to copy your friend invite link along with the video!',
            '保存・共有を押すと、お友だち招待リンクも一緒にコピーされます！'
          )
        : '영상을 저장하거나 친구들에게 공유해보세요';
    }

    const imgEl = document.getElementById('photo-preview-img');
    if (imgEl) imgEl.classList.add('hidden');

    const vidEl = document.getElementById('photo-preview-video');
    if (vidEl) {
      if (typeof app._playPreviewVideoWithFallback === 'function') {
        app._playPreviewVideoWithFallback(vidEl, app.lastVideoUrl);
      } else {
        vidEl.muted = false;
        vidEl.src = app.lastVideoUrl;
        vidEl.classList.remove('hidden');
        try { vidEl.currentTime = 0.05; } catch (e) {}
        try {
          const p = vidEl.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              vidEl.muted = true;
              const pm = vidEl.play();
              if (pm && typeof pm.catch === 'function') pm.catch(() => {});
            });
          }
        } catch (e) {}
      }
    }

    const modal = document.getElementById('photo-modal');
    if (modal) modal.classList.remove('hidden');
  }

  function syncRiderCameraProjection(forceResize = false) {
    riderIsMobileCached = isRiderMobileDevice();
    if (riderCamera) {
      riderCamera.aspect = (window.innerWidth || 1024) / Math.max(1, window.innerHeight || 768);
      riderCamera.updateProjectionMatrix();
    }
    applyRiderRendererBudget(Boolean(forceResize));
  }

  function handleWebGLContextRestored() {
    if (!isOpen || !app || !app.renderer) return;
    syncRiderCameraProjection(true);
    if (phase === 'racing' || phase === 'countdown') {
      openPauseMenu();
    }
  }

  function updateFrame(dt, elapsed) {
    if (!isOpen || !app || !app.renderer || app._webglContextLost || !riderScene || !riderCamera) return;
    checkRiderBgmRuntimeSync();

    if (phase === 'lobby' || phase === 'result') {
      if (mountRig && trackCurve) {
        if (phase === 'result') {
          positionMountForResultPodium(elapsed);
        } else {
          const p0 = trackCurve.getPointAt(0.012);
          mountRig.position.set(p0.x, p0.y + 0.55 + Math.sin(elapsed * 2.0) * 0.10, p0.z + 4.0);
        }
        if (fishMeshRoot && app.world && typeof app.world.animateCustomFishMesh === 'function') {
          app.world.animateCustomFishMesh(fishMeshRoot, elapsed, 1.15, null);
        }
        if (riderDiver && typeof riderDiver.update === 'function') {
          if (fishMeshRoot) {
            riderDiver.update(dt, {
              isMoving: true,
              isUnderwater: true,
              isSurface: false,
              isResting: false,
              speedRatio: 0.40,
              turnRoll: 0,
              verticalPitch: 0,
              swimStyle: 'dolphin',
              isRidingCreature: true,
              rideArchetype: 'custom_saddle',
              rideBoostRatio: 0
            });
          } else {
            riderDiver.update(dt, {
              isMoving: false,
              isUnderwater: true,
              isSurface: false,
              isResting: false,
              speedRatio: 0,
              turnRoll: 0,
              verticalPitch: 0,
              swimStyle: 'freestyle',
              isRidingCreature: false
            });
          }
        }
      }
      updateCameraFollow(dt, false);
    } else {
      updateRacePhysics(dt, elapsed);
    }

    // 결승 물줄기 아치 둘레 투명 유리 미세 물방울 유영
    if (finishStageParticles && finishStageParticleMeta) {
      const pAttr = finishStageParticles.geometry.attributes.position;
      const arr = pAttr.array;
      const cnt = finishStageParticleMeta.length / 4;
      for (let i = 0; i < cnt; i++) {
        const b = i * 4;
        const maxY = finishStageParticleMeta[b + 2];
        let ny = finishStageParticleMeta[b + 1] + finishStageParticleMeta[b + 3] * dt;
        if (ny > maxY) ny = maxY - 2.2;
        finishStageParticleMeta[b + 1] = ny;
        arr[i * 3] = finishStageParticleMeta[b] + Math.sin(elapsed * 1.6 + i) * 0.14;
        arr[i * 3 + 1] = ny;
      }
      pAttr.needsUpdate = true;
    }

    updateEffectsAndParticles(dt, elapsed);
    if (riderCoralSectorEntries && riderCoralSectorEntries.length > 0) {
      const camZ = riderCamera.position.z;
      const cullMarginZ = riderIsMobileCached ? 215 : 245;
      for (let s = 0; s < riderCoralSectorEntries.length; s++) {
        const sec = riderCoralSectorEntries[s];
        if (!sec || !sec.group) continue;
        sec.group.visible = sec.count > 0 && camZ >= (sec.minZ - cullMarginZ) && camZ <= (sec.maxZ + cullMarginZ);
      }
    }
    if (riderDomeMesh) {
      riderDomeMesh.position.copy(riderCamera.position);
    }
    const prevExp = app.renderer.toneMappingExposure;
    app.renderer.toneMappingExposure = 0.94;
    try {
      app.renderer.render(riderScene, riderCamera);
    } catch (e) {}
    app.renderer.toneMappingExposure = prevExp;

    if (riderCapture.recording) {
      if (riderCapture.recMode === 'direct') {
        renderRiderVideoOverlayPass();
      }
      tickRiderVideoCaptureFrame();
    }
  }

  async function flushPendingGuestRecordAfterLogin() {
    if (!app && window.oceanApp) app = window.oceanApp;
    if (!isMemberLoggedIn()) return null;
    const pending = readPendingGuestRiderRecord();
    if (!pending) return null;
    clearPendingGuestRiderRecord();

    const res = await submitRaceRecord(
      'standard',
      pending.timeMs,
      { name: pending.fishName || '아기상어', species: pending.fishSpecies || 'shark' },
      pending.gatesPassed || TOTAL_SECTORS
    );
    if (res && res.ok) {
      const confirmedRank = Number(res.rank) || 0;
      const isNewPB = Boolean(res.isNewPersonalBest);
      if (isOpen && dom && phase === 'result') {
        dom.resultBox.classList.remove('is-guest-result');
        dom.resRetryBtn.dataset.guestSave = '';
        dom.resRetryBtn.textContent = riderT('다시 헤엄치기', 'Race Again', 'もう一度泳ぐ');
        dom.resLobbyBtn.textContent = riderT('물고기·모드 변경', 'Change Fish / Mode', '魚・モード変更');
        applyResultRankPresentation(confirmedRank, '기본전', isNewPB, Boolean(Number(res.prevBestMs) > 0));
        if (lastFinishedSummary) {
          lastFinishedSummary.rank = confirmedRank;
          lastFinishedSummary.isNewPB = isNewPB;
        }
        const rankStr = confirmedRank ? `기본전 전체 ${confirmedRank}위` : '기본전 기록 등록';
        dom.resMeta.textContent = riderT(
          `방금 세운 기록 등록 완료! (${rankStr})`,
          `Record saved to leaderboard! (${confirmedRank ? `Standard #${confirmedRank}` : 'Standard'})`,
          `さきほどの記録を登録しました！（${confirmedRank ? `基本戦 ${confirmedRank}位` : '基本戦'}）`
        );
      } else if (isOpen && dom && phase === 'lobby') {
        renderLobbyFishAndStats();
      }
      if (app && typeof app.showToast === 'function') {
        const rkLabel = confirmedRank
          ? riderT(`기본전 ${confirmedRank}위`, `Standard #${confirmedRank}`, `基本戦 ${confirmedRank}位`)
          : riderT('기본전 기록', 'Standard Record', '基本戦記録');
        app.showToast(
          '🌊',
          riderT(
            `물섬 라이더 ${rkLabel} 등록 완료!`,
            `MULSEOM Rider ${rkLabel} Saved!`,
            `水の島ライダー ${rkLabel} 登録完了！`
          ),
          riderT(
            `방금 완주한 ${formatTimeMs(pending.timeMs)} 기록이 순위표에 반영되었어요!`,
            `Your ${formatTimeMs(pending.timeMs)} finish has been added to the leaderboard!`,
            `さきほど完走した ${formatTimeMs(pending.timeMs)} の記録がランキングに反映されました！`
          ),
          6500
        );
      }
    }
    return res;
  }

  window.Game.MulseomRider = {
    init(oceanAppInstance) {
      app = oceanAppInstance;
      ensureDOM();
      initialized = true;
      if (isMemberLoggedIn()) {
        flushPendingGuestRecordAfterLogin();
      }
    },
    flushPendingGuestRecordAfterLogin,
    open() {
      openEntryRequest();
    },
    close() {
      closeRiderMinigame();
    },
    isOpen() {
      return isOpen;
    },
    updateFrame(dt, elapsed) {
      if (!initialized && window.oceanApp) {
        this.init(window.oceanApp);
      }
      updateFrame(dt, elapsed);
    },
    onRealtimeLeaderboard(msg) {
      if (!msg) return;
      if (Array.isArray(msg.standard)) leaderboardData.standard = msg.standard;
      if (Array.isArray(msg.tuned)) leaderboardData.tuned = msg.tuned;
      renderLeaderboardUI();
      if (msg.banner) showRealtimeBanner(msg.banner);
    },
    refreshFishStatsUI() {
      if (isOpen && phase === 'lobby' && !riderSubDrawer) {
        renderLobbyFishAndStats();
      }
    },
    onSubDrawerClosed(kind) {
      handleRiderSubDrawerClosed(kind);
    },
    onCustomFishUpdated() {
      if (isOpen && phase === 'lobby' && riderSubDrawer === 'fish') {
        syncRiderFishCustomPreviewLive(false);
      }
    },
    onWebGLContextRestored() {
      handleWebGLContextRestored();
    }
  };
})();
