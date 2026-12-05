/**
 * 물섬 라이더 (MULSEOM RIDER) v3.0 — 레퍼런스 기반 5단계 수중 어드벤처 타임어택
 * ---------------------------------------------------------------------------
 * [핵심 코스 & 시스템]
 * 1. 5단계 기승전결 코스:
 *    ① 출발 구간(넓은 직선 해협) -> ② 물결 링 구간(연속 반투명 물 원형 링) ->
 *    ③ 산호·침몰선 구간(산호 아치 터널 · 대왕 해초 숲 · 고대 목조 침몰선 관통) ->
 *    ④ 해류 구간(반투명 급류 가속 터널 · 황금 별 연속 수집 · 돌고래 수면 도약) ->
 *    ⑤ 결승 구간(초대형 진주 물결 링 돌파 · 슬로모션 축포 · 완주 성적표 연출)
 * 2. 판정 · 콤보 · 점수 · 묘기:
 *    - 관문 통과: 기본 점수 + 물방울 스플래시 파열 + 추진 탄력
 *    - 연속 통과: 콤보 및 점수 배수 증가 (최대 3.0배)
 *    - 별 획득: 추가 점수 + 반짝임 스파크 + 짧은 점수 팝업 + 별 게이지 충전
 *    - 완벽한 중앙 통과: 완벽 보너스 + 물고기 360도 수중 스핀 묘기 + 대량 충전
 *    - 관문 놓침: 강제 되돌리기 없이 콤보 초기화 (주행 흐름 유지)
 * 3. 모바일 최우선 초소형 화면 정리:
 *    - 왼쪽 상단 실시간 순위: 접을 수 있는 초소형 1줄 캡슐 패널
 *    - 우측 상단: 작은 원형 [시점] 아이콘 + [일시정지] 버튼 (다시 출발·대기실 이동은 일시정지 메뉴 내 통합)
 *    - 우측 하단 단일 버튼: 수집 진행률이 실시간 원형 황금 고리로 차오르는 고시인성 [별 게이지] 원버튼
 *    - 자동 물결 선회 물리 적용으로 별도 드리프트 버튼 없이도 유연성 스탯 가치 극대화
 */
(function () {
  'use strict';

  window.Game = window.Game || {};

  const TOTAL_GATES = 16;
  const MAX_STAT_LEVEL = 50;
  const STANDARD_STAT_LEVEL = 10;

  const SPECIES_LABELS_KO = {
    shark: '상어',
    manta: '가오리',
    seal: '물범',
    puffer: '복어',
    turtle: '거북이'
  };

  const SECTION_DEFS = [
    { id: 1, uStart: 0.00, uEnd: 0.16, title: '1구간 · 출발 모래 해협', sub: '방향을 밀어 물결 링과 별을 따라가 보세요' },
    { id: 2, uStart: 0.16, uEnd: 0.38, title: '2구간 · 연속 물결 링 수로', sub: '링 정중앙을 통과해 콤보와 탄력을 이어가세요' },
    { id: 3, uStart: 0.38, uEnd: 0.67, title: '3구간 · 산호 터널과 침몰선', sub: '해초 숲과 가라앉은 고대 침몰선 사이를 돌파하세요' },
    { id: 4, uStart: 0.67, uEnd: 0.90, title: '4구간 · 급류 가속 터널', sub: '빠른 물살을 타고 연속 별을 한 번에 쓸어 담으세요!' },
    { id: 5, uStart: 0.90, uEnd: 1.00, title: '5구간 · 결승 황금 물결 링', sub: '마지막 초대형 링 정중앙을 향해 전력 질주!' }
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
  let lobbyTurntableYaw = 0.58;
  let lobbyDragActive = false;
  let lobbyDragLastX = 0;

  // 순위 데이터
  const leaderboardData = {
    standard: [],
    tuned: [],
    myBest: { standard: null, tuned: null }
  };
  let lbFetchInFlight = false;

  // 3D 씬 및 공유 에셋
  let riderScene = null;
  let riderCamera = null;
  let riderDomeMesh = null;
  let sharedBubbleTex = null;
  let sharedSwirlTex = null;
  let sharedSparkTex = null;
  let sharedCausticsTex = null;
  let sharedUnderDomeTex = null;
  let sharedChevronTex = null;
  let sharedStreamTex = null;
  let sharedRayTex = null;
  let sharedConeStreakTex = null;

  let trackCurve = null;
  let trackLength = 1;
  let trackSamples = [];
  let trackGates = [];
  let trackStars = [];
  let totalStarCount = 0;
  let currentTunnelRings = [];
  let chevronPads = [];
  let jumpRamp = null;
  let jellyObstacles = [];
  let kelpObstacles = [];
  let shipwreckPillars = [];
  let ambientBubbles = null;
  let ambientSnow = null;
  let godRayMeshes = [];
  let swayingKelps = [];
  let bgFishSchools = [];
  let seabedCausticsMat = null;
  let roadCausticMat = null;
  let streamGuideMat = null;

  // 플레이어 탑승체 & 이펙트
  let mountRig = null;
  let spinPivot = null;
  let fishMeshRoot = null;
  let riderDiver = null;
  let boostVortexGroup = null;
  let boostStreamersGroup = null;
  let boostStreamerItems = [];
  let shockwaveRings = [];
  let bubbleSprites = [];
  let starSparkSprites = [];
  let sharedRingGeo = null;
  let sharedGemStarGeo = null;

  // 주행 상태
  let race = null;

  // 입력 상태
  const inputState = {
    keys: Object.create(null),
    joyActive: false,
    joyPointerId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyX: 0,
    joyY: 0
  };

  // 오디오
  const RIDER_BGM_ASSETS = {
    lobby: 'assets/rider_lobby_bgm.m4a?v=700',
    race: 'assets/rider_race_bgm.m4a?v=700',
    star: 'assets/rider_star_pickup.m4a?v=701'
  };
  const RIDER_BGM_GAINS = {
    lobby: 0.34,
    race: 0.40,
    paused: 0.11,
    finish_cine: 0.16,
    result: 0.28
  };
  const STAR_PICKUP_BASE_HZ = 987.77;
  const STAR_PICKUP_SCALE = [659.25, 783.99, 880.00, 987.77, 1046.50, 1174.66, 1318.51, 1567.98];
  const riderAudio = {
    ctx: null,
    rushSource: null,
    rushFilter: null,
    rushLowpass: null,
    rushGain: null,
    active: false,
    bgmRaw: { lobby: null, race: null, star: null },
    bgmFetchPromises: { lobby: null, race: null, star: null },
    bgmBuffers: { lobby: null, race: null, star: null },
    bgmDecodePromises: { lobby: null, race: null, star: null },
    bgmDecodedCtx: null,
    bgmActiveKind: null,
    bgmDesiredKind: null,
    bgmSource: null,
    bgmGain: null,
    bgmSourceCtx: null,
    bgmPlayEpoch: 0,
    bgmFadeOutTimer: null,
    bgmLifecycleBound: false,
    bgmLastSyncSig: ''
  };

  let dom = null;
  let prevSpaceBeforeOpen = 'public';

  // ---------------------------------------------------------------------------
  // 유틸리티
  // ---------------------------------------------------------------------------
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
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

  function formatScore(n) {
    return Math.max(0, Math.round(Number(n) || 0)).toLocaleString('ko-KR');
  }

  function getComboMultiplier(combo) {
    if (combo >= 12) return 3.0;
    if (combo >= 9) return 2.5;
    if (combo >= 6) return 2.0;
    if (combo >= 3) return 1.5;
    if (combo >= 1) return 1.2;
    return 1.0;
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
    const st = mode === 'tuned'
      ? getFishStatsNormalized(fish)
      : {
          propulsion: STANDARD_STAT_LEVEL,
          agility: STANDARD_STAT_LEVEL,
          flexibility: STANDARD_STAT_LEVEL,
          stamina: STANDARD_STAT_LEVEL
        };

    const curveRatio = lv => Math.pow(clamp((lv - 1) / (MAX_STAT_LEVEL - 1), 0, 1), 0.82);
    const pR = curveRatio(st.propulsion);
    const aR = curveRatio(st.agility);
    const fR = curveRatio(st.flexibility);
    const sR = curveRatio(st.stamina);

    return {
      levels: st,
      maxSpeed: 23.8 * (1 + pR * 0.22),
      boostSpeed: 36.8 * (1 + pR * 0.20),
      accelRate: 14.0 + aR * 9.5,
      recoverSec: 1.25 - aR * 0.48,
      // 유연성 스탯이 자동 물결 선회 반응력과 급커브 미끄러짐 억제에 직결!
      yawTurnRate: 1.52 + fR * 0.68,
      steerSpeed: 10.6 + fR * 5.2,
      slipDamping: 3.2 + fR * 4.8,
      boostDuration: 2.30 + sR * 1.40,
      speedBonusPct: Math.round(pR * 22),
      slipReducePct: Math.round(fR * 42)
    };
  }

  // ---------------------------------------------------------------------------
  // 실시간 합성 입체 오디오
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

  function startRushAudioLoop() {
    if (isSoundMuted()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    stopRushAudioLoop();
    try {
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.0990460;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
      }
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 1.15;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 740;

      const gain = ctx.createGain();
      gain.gain.value = 0.001;

      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      riderAudio.rushSource = src;
      riderAudio.rushFilter = bp;
      riderAudio.rushLowpass = lp;
      riderAudio.rushGain = gain;
      riderAudio.active = true;
    } catch (e) {}
  }

  function updateRushAudioLoop(speedRatio, isAirborne, isBoosting, inCurrentTunnel) {
    if (!riderAudio.active || !riderAudio.rushGain) return;
    const ctx = getAudioCtx();
    if (!ctx || isSoundMuted() || phase === 'paused') {
      riderAudio.rushGain.gain.value = 0;
      return;
    }
    const now = ctx.currentTime;
    const sr = clamp(speedRatio, 0, 1.6);
    const targetFreq = isAirborne
      ? 980 + sr * 620
      : (240 + sr * 460 + (isBoosting ? 320 : 0) + (inCurrentTunnel ? 220 : 0));
    const targetLp = isAirborne ? 6800 : (isBoosting || inCurrentTunnel ? 1850 : 780);
    const targetGain = 0.025 + sr * 0.072 + (isBoosting ? 0.060 : 0) + (inCurrentTunnel ? 0.040 : 0);

    riderAudio.rushFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
    riderAudio.rushLowpass.frequency.setTargetAtTime(targetLp, now, 0.05);
    riderAudio.rushGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  function stopRushAudioLoop() {
    if (riderAudio.rushSource) {
      try { riderAudio.rushSource.stop(); } catch (e) {}
      try { riderAudio.rushSource.disconnect(); } catch (e) {}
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
      ['lobby', 'race', 'star'].forEach(k => {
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
    ['lobby', 'race', 'star'].forEach(k => {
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

      // 이전 곡이 재생 중이라면 짧은 크로스페이드로 정리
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

  function playSynthTone(freqs, durSec, type = 'triangle', vol = 0.14, slideTo = 0) {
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
        osc.start(startT);
        osc.stop(startT + durSec + 0.02);
      });
    } catch (e) {}
  }

  function playRingSplashSound(comboCount, isPerfect) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51];
    const base = scale[clamp(comboCount - 1, 0, scale.length - 1)];
    if (isPerfect) {
      playSynthTone([base, base * 1.25, base * 1.5], 0.34, 'triangle', 0.18);
    } else {
      playSynthTone([base, base * 1.25], 0.24, 'sine', 0.14);
    }
  }

  function playStarPickupSound(comboCount) {
    if (isSoundMuted()) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const step = Math.max(0, (Number(comboCount) || 1) - 1) % STAR_PICKUP_SCALE.length;
    const freq = STAR_PICKUP_SCALE[step];
    const buf = (riderAudio.bgmDecodedCtx === ctx && riderAudio.bgmBuffers.star) || null;
    if (buf && ctx.state === 'running') {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = freq / STAR_PICKUP_BASE_HZ;
        const g = ctx.createGain();
        g.gain.value = 0.62;
        src.connect(g);
        g.connect(ctx.destination);
        src.start(ctx.currentTime);
        return;
      } catch (e) {}
    }
    _ensureRiderBgmBuffer('star', ctx);
    playSynthTone([freq, freq * 1.498], 0.22, 'triangle', 0.13);
  }

  function playComboBreakOrBumpSound(isCrash) {
    if (isCrash) playSynthTone([155, 98], 0.26, 'sawtooth', 0.13, 65);
    else playSynthTone([280, 210], 0.20, 'sine', 0.09);
  }

  function playBoostSound() {
    playSynthTone([330, 440, 659.25, 987.77], 0.52, 'sawtooth', 0.17, 1318.5);
  }

  function playJumpBreachSound() {
    playSynthTone([392, 523.25, 783.99], 0.38, 'triangle', 0.16, 1046.5);
  }

  function playBladeDiveSound(isPerfect) {
    if (isPerfect) playSynthTone([587.33, 880, 1174.66, 1567.98], 0.42, 'triangle', 0.19);
    else playSynthTone([220, 165], 0.25, 'sine', 0.11, 110);
  }

  function playCountdownBeep(isGo) {
    if (isGo) playSynthTone([523.25, 659.25, 783.99, 1046.5], 0.45, 'triangle', 0.18);
    else playSynthTone([440], 0.18, 'sine', 0.13);
  }

  function playFinishFanfare() {
    playSynthTone([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98], 0.78, 'triangle', 0.22);
  }

  // ---------------------------------------------------------------------------
  // 모바일 최우선 초소형 화면(DOM & CSS) 설계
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
      body.mulseom-rider-mode #control-hint {
        display: none !important;
      }

      /* 비회원 안내 모달 */
      #ms-rider-guest-modal {
        position: fixed;
        inset: 0;
        z-index: 1200;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(4, 24, 42, 0.62);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }
      #ms-rider-guest-modal.hidden { display: none !important; }
      .ms-rider-guest-card {
        width: min(360px, 92vw);
        padding: 26px 22px 20px;
        border-radius: 24px;
        background: linear-gradient(180deg, rgba(12, 46, 72, 0.96), rgba(7, 28, 48, 0.98));
        border: 1px solid rgba(125, 211, 252, 0.45);
        box-shadow: 0 20px 48px rgba(0, 0, 0, 0.42);
        text-align: center;
        color: #f8fafc;
      }
      .ms-rider-guest-badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.20);
        border: 1px solid rgba(125, 211, 252, 0.48);
        color: #bae6fd;
        font-size: 11px;
        font-weight: 800;
        margin-bottom: 12px;
      }
      .ms-rider-guest-title {
        font-size: 18px;
        font-weight: 800;
        line-height: 1.45;
        margin: 0 0 10px;
        color: #ffffff;
        word-break: keep-all;
      }
      .ms-rider-guest-desc {
        font-size: 13px;
        line-height: 1.55;
        color: #e0f2fe;
        margin: 0 0 20px;
        word-break: keep-all;
      }
      .ms-rider-guest-actions { display: flex; flex-direction: column; gap: 8px; }
      .ms-rider-primary-btn {
        padding: 13px 18px;
        border-radius: 14px;
        border: 0;
        background: linear-gradient(135deg, #38bdf8, #0284c7);
        color: #ffffff;
        font-size: 15px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 8px 22px rgba(2, 132, 199, 0.42);
      }
      .ms-rider-secondary-btn {
        padding: 10px 14px;
        border-radius: 12px;
        border: 1px solid rgba(186, 230, 253, 0.34);
        background: rgba(255, 255, 255, 0.10);
        color: #e0f2fe;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }

      /* 메인 루트 */
      #ms-rider-root {
        position: fixed;
        inset: 0;
        z-index: 900;
        pointer-events: none;
        font-family: inherit;
        user-select: none;
        -webkit-user-select: none;
      }
      #ms-rider-root.hidden { display: none !important; }

      /* 수류 스피드라인 */
      #ms-rider-speedlines {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.18s ease;
        background:
          radial-gradient(circle at 50% 45%, transparent 54%, rgba(165, 243, 252, 0.22) 85%, rgba(56, 189, 248, 0.40) 100%);
      }
      #ms-rider-speedlines.is-boosting {
        opacity: 1 !important;
        background:
          repeating-conic-gradient(from 0deg at 50% 45%, rgba(255,255,255,0) 0deg 9deg, rgba(186,248,255,0.16) 10deg 12deg, rgba(253,224,71,0.12) 13deg 14deg, rgba(255,255,255,0) 15deg 22deg),
          radial-gradient(circle at 50% 45%, transparent 42%, rgba(45, 212, 191, 0.30) 80%, rgba(250, 204, 21, 0.42) 100%);
      }

      /* 대기실 상단 3D 쇼룸 드래그 존 */
      #ms-rider-showroom-drag {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 52%;
        pointer-events: auto;
        touch-action: pan-y;
      }
      #ms-rider-showroom-drag.hidden { display: none !important; }
      .ms-showroom-nametag {
        position: absolute;
        bottom: 10px;
        left: 50%;
        transform: translateX(-50%);
        padding: 4px 13px;
        border-radius: 999px;
        background: rgba(8, 42, 66, 0.62);
        border: 1px solid rgba(186, 230, 253, 0.45);
        color: #f0f9ff;
        font-size: 12px;
        font-weight: 800;
        white-space: nowrap;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
      }

      /* 왼쪽 상단 접이식 실시간 순위표 (주행 중에는 아주 작은 캡슐로 축소!) */
      #ms-rider-leaderboard {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)));
        left: calc(max(10px, env(safe-area-inset-left, 0px)));
        width: min(236px, calc(100vw - 118px));
        padding: 8px 10px;
        border-radius: 16px;
        background: rgba(7, 36, 58, 0.74);
        border: 1px solid rgba(165, 243, 252, 0.40);
        box-shadow: 0 8px 20px rgba(2, 16, 32, 0.24);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #f0f9ff;
        pointer-events: auto;
        z-index: 935;
        transition: width 0.18s ease, padding 0.18s ease;
      }
      #ms-rider-leaderboard.is-compact {
        width: auto;
        max-width: 168px;
        padding: 6px 11px;
        border-radius: 999px;
      }
      #ms-rider-leaderboard.is-compact .ms-lb-tabs,
      #ms-rider-leaderboard.is-compact .ms-lb-list,
      #ms-rider-leaderboard.is-compact .ms-lb-my-row {
        display: none !important;
      }
      #ms-rider-leaderboard.is-compact .ms-lb-head {
        margin-bottom: 0;
      }
      .ms-lb-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-bottom: 5px;
      }
      .ms-lb-title {
        font-size: 11px;
        font-weight: 900;
        color: #fef08a;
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
        background: rgba(6, 24, 42, 0.62);
        border: 1px solid rgba(165, 243, 252, 0.24);
      }
      .ms-lb-tab {
        border: 0;
        background: transparent;
        color: #bae6fd;
        font-size: 10px;
        font-weight: 800;
        padding: 2.5px 7px;
        border-radius: 999px;
        cursor: pointer;
      }
      .ms-lb-tab.active {
        background: linear-gradient(135deg, #38bdf8, #0284c7);
        color: #ffffff;
      }
      .ms-lb-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2.5px;
        max-height: 116px;
        overflow-y: auto;
      }
      @media (min-height: 820px) and (min-width: 768px) {
        .ms-lb-list { max-height: 220px; }
      }
      .ms-lb-row {
        display: grid;
        grid-template-columns: 24px minmax(0, 1fr) auto;
        align-items: center;
        gap: 4px;
        padding: 3px 5px;
        border-radius: 7px;
        background: rgba(255, 255, 255, 0.06);
        font-size: 10.5px;
      }
      .ms-lb-row.rank-1 { background: rgba(250, 204, 21, 0.22); border: 1px solid rgba(250, 204, 21, 0.42); }
      .ms-lb-row.rank-2 { background: rgba(226, 232, 240, 0.16); }
      .ms-lb-row.rank-3 { background: rgba(251, 146, 60, 0.16); }
      .ms-lb-row.is-me { outline: 1px solid rgba(56, 189, 248, 0.85); background: rgba(14, 165, 233, 0.28); }
      .ms-lb-rank { font-weight: 900; text-align: center; color: #e2e8f0; }
      .ms-lb-row.rank-1 .ms-lb-rank { color: #fde047; }
      .ms-lb-who { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #ffffff; font-weight: 700; }
      .ms-lb-fish { color: #bae6fd; font-weight: 600; font-size: 9.5px; margin-left: 2px; }
      .ms-lb-time { font-variant-numeric: tabular-nums; font-weight: 800; color: #fef08a; font-size: 10.5px; }
      .ms-lb-empty { padding: 8px 4px; text-align: center; font-size: 10.5px; color: #bae6fd; line-height: 1.4; }
      .ms-lb-my-row {
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1px solid rgba(186, 230, 253, 0.22);
        font-size: 10.5px;
        color: #bae6fd;
        font-weight: 800;
        display: flex;
        justify-content: space-between;
      }

      /* 우측 상단 미니 컨트롤: 대기실에선 [바다로 나가기], 주행 중엔 작은 원형 [시점] + [일시정지] 2개만! */
      #ms-rider-top-right {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)));
        right: calc(max(10px, env(safe-area-inset-right, 0px)));
        display: flex;
        align-items: center;
        gap: 6px;
        pointer-events: auto;
        z-index: 935;
      }
      .ms-rider-pill-btn {
        padding: 7px 12px;
        border-radius: 999px;
        border: 1px solid rgba(165, 243, 252, 0.45);
        background: rgba(7, 36, 58, 0.76);
        color: #f0f9ff;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }
      .ms-rider-icon-btn {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 1px solid rgba(165, 243, 252, 0.48);
        background: rgba(7, 36, 58, 0.74);
        color: #f0f9ff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        box-shadow: 0 4px 12px rgba(2, 16, 32, 0.22);
        padding: 0;
      }
      .ms-rider-icon-btn svg {
        width: 18px;
        height: 18px;
        stroke: currentColor;
        fill: none;
        stroke-width: 2.1;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .ms-rider-pill-btn.hidden,
      .ms-rider-icon-btn.hidden { display: none !important; }

      /* 실시간 신기록 한 줄 알림 배너 */
      #ms-rider-live-banner {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)) + 48px);
        left: 50%;
        transform: translateX(-50%);
        padding: 5px 13px;
        border-radius: 999px;
        background: rgba(8, 42, 68, 0.90);
        border: 1px solid rgba(250, 204, 21, 0.72);
        color: #fef08a;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
        max-width: 90vw;
        overflow: hidden;
        text-overflow: ellipsis;
        z-index: 945;
      }
      #ms-rider-live-banner.hidden { display: none !important; }

      /* 일시정지 메뉴 팝업 (다시 출발 · 시점 변경 · 대기실 이동 통합) */
      #ms-rider-pause-modal {
        position: absolute;
        inset: 0;
        z-index: 960;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(4, 22, 38, 0.56);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        pointer-events: auto;
      }
      #ms-rider-pause-modal.hidden { display: none !important; }
      .ms-pause-card {
        width: min(310px, 88vw);
        padding: 22px 18px 18px;
        border-radius: 24px;
        background: linear-gradient(180deg, rgba(10, 42, 68, 0.96), rgba(6, 24, 42, 0.98));
        border: 1px solid rgba(165, 243, 252, 0.45);
        box-shadow: 0 20px 44px rgba(0, 0, 0, 0.45);
        text-align: center;
        color: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ms-pause-title {
        font-size: 17px;
        font-weight: 900;
        margin: 0 0 6px;
        color: #fef08a;
      }

      /* 대기실 하단 카드 */
      #ms-rider-lobby {
        position: absolute;
        left: 50%;
        bottom: calc(max(10px, env(safe-area-inset-bottom, 0px)));
        transform: translateX(-50%);
        width: min(540px, calc(100vw - 20px));
        padding: 13px 15px;
        border-radius: 22px;
        background: linear-gradient(180deg, rgba(8, 40, 64, 0.84), rgba(5, 26, 45, 0.92));
        border: 1px solid rgba(165, 243, 252, 0.42);
        box-shadow: 0 18px 40px rgba(2, 12, 26, 0.42);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: #f8fafc;
        pointer-events: auto;
        z-index: 925;
      }
      #ms-rider-lobby.hidden { display: none !important; }
      .ms-lobby-header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .ms-lobby-brand { font-size: 17px; font-weight: 900; color: #ffffff; }
      .ms-lobby-sub { font-size: 11px; color: #bae6fd; font-weight: 700; }
      .ms-mode-switch {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 7px;
        margin-bottom: 9px;
      }
      .ms-mode-card {
        padding: 8px 10px;
        border-radius: 13px;
        border: 1px solid rgba(186, 230, 253, 0.25);
        background: rgba(9, 30, 50, 0.56);
        color: #e0f2fe;
        text-align: left;
        cursor: pointer;
      }
      .ms-mode-card.active {
        border-color: #7dd3fc;
        background: linear-gradient(135deg, rgba(14, 116, 144, 0.72), rgba(2, 132, 199, 0.76));
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(14, 165, 233, 0.30);
      }
      .ms-mode-name { display: block; font-size: 13px; font-weight: 900; margin-bottom: 1px; }
      .ms-mode-desc { display: block; font-size: 10.5px; color: #bae6fd; line-height: 1.3; }
      .ms-garage-body {
        display: grid;
        grid-template-columns: 1.08fr 1fr;
        gap: 9px;
        align-items: stretch;
        margin-bottom: 10px;
      }
      @media (max-width: 640px) {
        .ms-garage-body { grid-template-columns: 1fr; gap: 7px; }
      }
      .ms-fish-picker { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; }
      .ms-fish-card {
        min-width: 76px;
        flex: 0 0 auto;
        padding: 6px;
        border-radius: 13px;
        border: 1px solid rgba(186, 230, 253, 0.25);
        background: rgba(8, 26, 44, 0.58);
        color: #e2e8f0;
        text-align: center;
        cursor: pointer;
      }
      .ms-fish-card.active {
        border-color: #fde047;
        background: rgba(14, 74, 110, 0.82);
        box-shadow: 0 0 0 1px rgba(253, 224, 71, 0.5);
      }
      .ms-fish-thumb {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        object-fit: cover;
        background: rgba(56, 189, 248, 0.18);
        display: block;
        margin: 0 auto 3px;
      }
      .ms-fish-card-name { font-size: 11.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ms-fish-card-sp { font-size: 9.5px; color: #bae6fd; }
      .ms-stats-panel {
        padding: 8px 11px;
        border-radius: 13px;
        background: rgba(6, 22, 38, 0.62);
        border: 1px solid rgba(165, 243, 252, 0.22);
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 4.5px;
      }
      .ms-stat-row {
        display: grid;
        grid-template-columns: 42px minmax(0, 1fr) 46px;
        align-items: center;
        gap: 6px;
        font-size: 10.5px;
      }
      .ms-stat-label { font-weight: 800; color: #e0f2fe; }
      .ms-stat-bar { height: 6.5px; border-radius: 999px; background: rgba(148, 163, 184, 0.24); overflow: hidden; }
      .ms-stat-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #fde047); transition: width 0.25s ease; }
      .ms-stat-val { text-align: right; font-weight: 800; color: #fef08a; font-size: 10px; font-variant-numeric: tabular-nums; }
      .ms-std-notice { font-size: 11px; line-height: 1.45; color: #e0f2fe; text-align: center; padding: 5px 4px; word-break: keep-all; }
      .ms-start-btn {
        width: 100%;
        padding: 12px 18px;
        border-radius: 15px;
        border: 0;
        background: linear-gradient(135deg, #fde047, #f59e0b);
        color: #0f172a;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 8px 22px rgba(245, 158, 11, 0.42);
      }

      /* 주행 중 초슬림 상단 계기판 — 시야 가림 최소화! */
      #ms-rider-race-hud {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      #ms-rider-race-hud.hidden { display: none !important; }

      .ms-race-top-center {
        position: absolute;
        top: calc(max(10px, env(safe-area-inset-top, 0px)) + 38px);
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        z-index: 930;
      }
      @media (min-width: 768px) {
        .ms-race-top-center { top: calc(max(10px, env(safe-area-inset-top, 0px))); }
      }
      .ms-race-clock-pill {
        padding: 5px 14px;
        border-radius: 999px;
        background: rgba(7, 36, 58, 0.72);
        border: 1px solid rgba(165, 243, 252, 0.42);
        color: #ffffff;
        display: inline-flex;
        align-items: baseline;
        gap: 9px;
        white-space: nowrap;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
      }
      #ms-race-timer {
        font-size: 17.5px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
        color: #fef08a;
      }
      #ms-race-score {
        font-size: 12px;
        font-weight: 800;
        color: #f0f9ff;
        font-variant-numeric: tabular-nums;
      }
      #ms-race-combo-pill {
        padding: 2px 10px;
        border-radius: 999px;
        background: linear-gradient(135deg, rgba(245, 158, 11, 0.88), rgba(234, 88, 12, 0.88));
        color: #ffffff;
        font-size: 11px;
        font-weight: 900;
        box-shadow: 0 4px 12px rgba(245, 158, 11, 0.35);
      }
      #ms-race-combo-pill.hidden { display: none !important; }

      /* 구간 전환 안내 & 완벽 통과 짧은 팝업 */
      #ms-section-toast {
        font-size: 12px;
        font-weight: 900;
        color: #e0fafe;
        text-shadow: 0 2px 10px rgba(3, 22, 42, 0.75);
        opacity: 0;
        transition: opacity 0.25s ease;
        white-space: nowrap;
      }
      #ms-section-toast.show { opacity: 1; }

      #ms-score-popup {
        position: absolute;
        top: 34%;
        left: 50%;
        transform: translate(-50%, -50%) scale(0.85);
        padding: 4px 14px;
        border-radius: 999px;
        background: rgba(8, 46, 74, 0.78);
        border: 1.5px solid rgba(253, 224, 71, 0.85);
        color: #fef08a;
        font-size: 14px;
        font-weight: 900;
        opacity: 0;
        transition: opacity 0.14s ease, transform 0.16s ease;
        white-space: nowrap;
      }
      #ms-score-popup.show {
        opacity: 1;
        transform: translate(-50%, -58%) scale(1);
      }

      #ms-rider-countdown {
        position: absolute;
        top: 42%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: 74px;
        font-weight: 900;
        color: #fef08a;
        text-shadow: 0 8px 30px rgba(2, 132, 199, 0.85);
        pointer-events: none;
        z-index: 950;
      }
      #ms-rider-countdown.hidden { display: none !important; }

      /* 왼손 투명 조향 패드 */
      #ms-rider-steer-zone {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 56%;
        height: 45%;
        pointer-events: auto;
        touch-action: none;
      }
      #ms-steer-ring {
        position: absolute;
        left: calc(max(18px, env(safe-area-inset-left, 0px)) + 8px);
        bottom: calc(max(22px, env(safe-area-inset-bottom, 0px)) + 8px);
        width: 96px;
        height: 96px;
        border-radius: 50%;
        border: 1.5px dashed rgba(186, 230, 253, 0.48);
        background: rgba(8, 42, 68, 0.22);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }
      #ms-steer-ring.active {
        border-style: solid;
        border-color: #7dd3fc;
        background: rgba(14, 116, 144, 0.30);
      }
      #ms-steer-knob {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 35%, #ffffff, #38bdf8);
        box-shadow: 0 4px 14px rgba(56, 189, 248, 0.58);
        transform: translate(0px, 0px);
      }

      /* 오른손 단일 버튼 — 원형 진행 고리가 선명하게 차오르는 고시인성 [별 게이지] */
      #ms-rider-right-pad {
        position: absolute;
        right: calc(max(18px, env(safe-area-inset-right, 0px)));
        bottom: calc(max(22px, env(safe-area-inset-bottom, 0px)) + 6px);
        pointer-events: auto;
        touch-action: none;
      }
      #ms-rider-boost-btn {
        position: relative;
        width: 90px;
        height: 90px;
        border-radius: 50%;
        border: 0;
        background: radial-gradient(circle at 50% 42%, rgba(12, 54, 86, 0.88), rgba(6, 28, 48, 0.92));
        color: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 10px 26px rgba(2, 16, 32, 0.38);
        padding: 0;
        touch-action: none;
        transition: transform 0.12s ease;
      }
      #ms-rider-boost-btn.pop-gain {
        transform: scale(1.09);
      }
      .ms-boost-ring-svg {
        position: absolute;
        inset: 0;
        width: 90px;
        height: 90px;
        transform: rotate(-90deg);
        pointer-events: none;
      }
      .ms-boost-ring-bg {
        fill: none;
        stroke: rgba(186, 230, 253, 0.22);
        stroke-width: 6.5;
      }
      .ms-boost-ring-fill {
        fill: none;
        stroke: #fde047;
        stroke-width: 6.5;
        stroke-linecap: round;
        stroke-dasharray: 251.3;
        stroke-dashoffset: 251.3;
        transition: stroke-dashoffset 0.16s ease, stroke 0.2s ease;
      }
      .ms-boost-star-icon {
        width: 26px;
        height: 26px;
        fill: #fde047;
        filter: drop-shadow(0 2px 6px rgba(250, 204, 21, 0.65));
        margin-bottom: 1px;
      }
      #ms-boost-main {
        font-size: 13px;
        font-weight: 900;
        line-height: 1.1;
        color: #fef08a;
        font-variant-numeric: tabular-nums;
      }
      #ms-boost-sub {
        font-size: 9.5px;
        font-weight: 800;
        color: #bae6fd;
      }
      #ms-rider-boost-btn.is-ready {
        background: radial-gradient(circle at 50% 40%, #facc15, #ea580c);
        box-shadow: 0 0 30px rgba(250, 204, 21, 0.92);
        animation: msRiderPulse 0.42s infinite alternate;
      }
      #ms-rider-boost-btn.is-ready .ms-boost-star-icon { fill: #ffffff; }
      #ms-rider-boost-btn.is-ready #ms-boost-main { color: #0f172a; }
      #ms-rider-boost-btn.is-ready #ms-boost-sub { color: #1e293b; }
      #ms-rider-boost-btn.is-blade-ready {
        background: radial-gradient(circle at 50% 40%, #10b981, #047857);
        box-shadow: 0 0 28px rgba(52, 211, 153, 0.92);
        animation: msRiderPulse 0.34s infinite alternate;
      }
      #ms-rider-boost-btn.is-blade-ready .ms-boost-ring-fill { stroke: #6ee7b7; stroke-dashoffset: 0 !important; }
      #ms-rider-boost-btn.is-blade-ready #ms-boost-main,
      #ms-rider-boost-btn.is-blade-ready #ms-boost-sub { color: #ffffff; }
      #ms-rider-boost-btn.is-active {
        background: radial-gradient(circle at 50% 40%, #2dd4bf, #0284c7);
        box-shadow: 0 0 28px rgba(45, 212, 191, 0.90);
      }
      #ms-rider-boost-btn.is-active #ms-boost-main,
      #ms-rider-boost-btn.is-active #ms-boost-sub { color: #ffffff; }
      @keyframes msRiderPulse {
        from { transform: scale(1); }
        to { transform: scale(1.08); }
      }

      /* 완주 성적표 모달 */
      #ms-rider-result {
        position: absolute;
        top: 52%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: min(400px, calc(100vw - 26px));
        padding: 22px 20px 18px;
        border-radius: 26px;
        background: linear-gradient(180deg, rgba(9, 42, 68, 0.95), rgba(5, 22, 38, 0.98));
        border: 1px solid rgba(250, 204, 21, 0.58);
        box-shadow: 0 22px 52px rgba(0, 0, 0, 0.52);
        text-align: center;
        color: #ffffff;
        pointer-events: auto;
        z-index: 955;
      }
      #ms-rider-result.hidden { display: none !important; }
      .ms-res-badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba(250, 204, 21, 0.22);
        color: #fde047;
        font-size: 12px;
        font-weight: 900;
        margin-bottom: 6px;
      }
      .ms-res-time {
        font-size: 36px;
        font-weight: 900;
        color: #fef08a;
        font-variant-numeric: tabular-nums;
        margin: 2px 0 12px;
      }
      .ms-res-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 7px;
        margin-bottom: 12px;
      }
      .ms-res-stat-cell {
        padding: 8px 6px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(186, 230, 253, 0.2);
      }
      .ms-res-cell-lbl { display: block; font-size: 10.5px; color: #bae6fd; margin-bottom: 2px; }
      .ms-res-cell-val { display: block; font-size: 14px; font-weight: 900; color: #ffffff; font-variant-numeric: tabular-nums; }
      .ms-res-meta {
        font-size: 12.5px;
        color: #e0f2fe;
        margin-bottom: 16px;
        line-height: 1.5;
      }
      .ms-res-btns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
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
          <span class="ms-rider-guest-badge title-font">물섬 라이더</span>
          <h3 class="ms-rider-guest-title title-font">물섬 라이더는 회원만 참가할 수 있어요.</h3>
          <p class="ms-rider-guest-desc">로그인한 뒤 내가 키운 성체 물고기를 타고 바닷속 코스를 완주해 실시간 1~10위 기록에 도전해 보세요!</p>
          <div class="ms-rider-guest-actions">
            <button id="ms-rider-guest-login-btn" type="button" class="ms-rider-primary-btn title-font">간편 로그인하기</button>
            <button id="ms-rider-guest-close-btn" type="button" class="ms-rider-secondary-btn title-font">닫기</button>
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

        <!-- 대기실 상단 3D 쇼룸 드래그 회전 존 -->
        <div id="ms-rider-showroom-drag">
          <div id="ms-showroom-nametag" class="ms-showroom-nametag title-font">좌우로 밀어 내 캐릭터와 단짝 물고기를 돌려보세요</div>
        </div>

        <!-- 왼쪽 상단 접이식 실시간 순위표 -->
        <aside id="ms-rider-leaderboard" aria-label="물섬 라이더 실시간 순위표">
          <div class="ms-lb-head">
            <div id="ms-lb-toggle-head" class="ms-lb-title title-font" title="누르면 순위표를 접거나 펼칩니다">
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

        <!-- 우측 상단 초소형 버튼: 대기실은 [바다로 나가기], 주행 중은 원형 [시점] + [일시정지] -->
        <div id="ms-rider-top-right">
          <button id="ms-rider-exit-btn" type="button" class="ms-rider-pill-btn title-font">바다로 나가기</button>
          <button id="ms-rider-cam-btn" type="button" class="ms-rider-icon-btn hidden" aria-label="시점 변경" title="시점 변경 (3인칭 / 1인칭)">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
          <button id="ms-rider-pause-btn" type="button" class="ms-rider-icon-btn hidden" aria-label="일시정지 메뉴" title="일시정지 및 메뉴">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1"></rect>
              <rect x="14" y="5" width="4" height="14" rx="1"></rect>
            </svg>
          </button>
        </div>

        <!-- 일시정지 통합 메뉴 (다시 출발 · 시점 변경 · 대기실 이동 · 바다 나가기) -->
        <div id="ms-rider-pause-modal" class="hidden" role="dialog" aria-modal="true" aria-label="일시정지 메뉴">
          <div class="ms-pause-card">
            <h3 class="ms-pause-title title-font">일시정지</h3>
            <button id="ms-pause-resume-btn" type="button" class="ms-rider-primary-btn title-font">계속 달리기</button>
            <button id="ms-pause-cam-btn" type="button" class="ms-rider-secondary-btn title-font">시점 변경: 카트 시점</button>
            <button id="ms-pause-retry-btn" type="button" class="ms-rider-secondary-btn title-font">처음부터 다시 출발</button>
            <button id="ms-pause-lobby-btn" type="button" class="ms-rider-secondary-btn title-font">대기실로 이동</button>
            <button id="ms-pause-ocean-btn" type="button" class="ms-rider-secondary-btn title-font">바다로 나가기</button>
          </div>
        </div>

        <!-- 대기실 -->
        <section id="ms-rider-lobby" class="hidden" aria-label="물섬 라이더 대기실">
          <div class="ms-lobby-header">
            <div class="ms-lobby-brand title-font">물섬 라이더</div>
            <div class="ms-lobby-sub">성체 단짝과 달리는 5단계 수중 해협</div>
          </div>

          <div class="ms-mode-switch">
            <button type="button" class="ms-mode-card active" data-race-mode="standard">
              <span class="ms-mode-name title-font">1. 기본전</span>
              <span class="ms-mode-desc">전원 동일 스탯 · 순수 실력전</span>
            </button>
            <button type="button" class="ms-mode-card" data-race-mode="tuned">
              <span class="ms-mode-name title-font">2. 성능전</span>
              <span class="ms-mode-desc">내 물고기 육성 스탯 반영</span>
            </button>
          </div>

          <div class="ms-garage-body">
            <div>
              <div id="ms-fish-picker" class="ms-fish-picker"></div>
            </div>
            <div id="ms-stats-panel" class="ms-stats-panel"></div>
          </div>

          <button id="ms-rider-start-btn" type="button" class="ms-start-btn title-font">시작하기</button>
        </section>

        <!-- 주행 화면 (시야 중심 초슬림 구성 + 원버튼 별 게이지) -->
        <section id="ms-rider-race-hud" class="hidden" aria-label="주행 계기판">
          <div class="ms-race-top-center">
            <div class="ms-race-clock-pill">
              <span id="ms-race-timer" class="title-font">00:00.00</span>
              <span id="ms-race-score" class="title-font">0점</span>
              <span id="ms-race-combo-pill" class="title-font hidden">연속 2 · 1.2배</span>
            </div>
            <div id="ms-section-toast" class="title-font"></div>
          </div>

          <div id="ms-score-popup" class="title-font"></div>
          <div id="ms-rider-countdown" class="title-font hidden">3</div>

          <div id="ms-rider-steer-zone" aria-label="방향 조준 패드">
            <div id="ms-steer-ring">
              <div id="ms-steer-knob"></div>
            </div>
          </div>

          <div id="ms-rider-right-pad">
            <button id="ms-rider-boost-btn" type="button" class="title-font" aria-label="별 부스터 게이지">
              <svg class="ms-boost-ring-svg" viewBox="0 0 90 90" aria-hidden="true">
                <circle class="ms-boost-ring-bg" cx="45" cy="45" r="40"></circle>
                <circle id="ms-boost-ring-arc" class="ms-boost-ring-fill" cx="45" cy="45" r="40"></circle>
              </svg>
              <svg class="ms-boost-star-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2l2.9 6.1 6.7.9-4.9 4.7 1.2 6.7L12 17.2 6.1 20.4l1.2-6.7L2.4 9l6.7-.9z"></path>
              </svg>
              <span id="ms-boost-main">0%</span>
              <span id="ms-boost-sub">별게이지</span>
            </button>
          </div>
        </section>

        <!-- 완주 성적표 카드 -->
        <section id="ms-rider-result" class="hidden" role="dialog" aria-label="완주 기록 결과">
          <span id="ms-res-badge" class="ms-res-badge title-font">완주 성공!</span>
          <div id="ms-res-time" class="ms-res-time title-font">00.00초</div>
          <div class="ms-res-grid">
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">별 수집</span>
              <strong id="ms-res-stars" class="ms-res-cell-val title-font">0개</strong>
            </div>
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">최고 콤보</span>
              <strong id="ms-res-combo" class="ms-res-cell-val title-font">0연속</strong>
            </div>
            <div class="ms-res-stat-cell">
              <span class="ms-res-cell-lbl">획득 점수</span>
              <strong id="ms-res-score" class="ms-res-cell-val title-font">0점</strong>
            </div>
          </div>
          <div id="ms-res-meta" class="ms-res-meta"></div>
          <div class="ms-res-btns">
            <button id="ms-res-retry-btn" type="button" class="ms-rider-primary-btn title-font">한 판 더 달리기</button>
            <button id="ms-res-lobby-btn" type="button" class="ms-rider-secondary-btn title-font">물고기·모드 변경</button>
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
      showroomNametag: document.getElementById('ms-showroom-nametag'),
      leaderboard: document.getElementById('ms-rider-leaderboard'),
      lbToggleHead: document.getElementById('ms-lb-toggle-head'),
      lbHeadText: document.getElementById('ms-lb-head-text'),
      lbFoldCaret: document.getElementById('ms-lb-fold-caret'),
      lbList: document.getElementById('ms-lb-list'),
      lbMyRow: document.getElementById('ms-lb-my-row'),
      liveBanner: document.getElementById('ms-rider-live-banner'),
      exitBtn: document.getElementById('ms-rider-exit-btn'),
      camBtn: document.getElementById('ms-rider-cam-btn'),
      pauseBtn: document.getElementById('ms-rider-pause-btn'),
      pauseModal: document.getElementById('ms-rider-pause-modal'),
      pauseResumeBtn: document.getElementById('ms-pause-resume-btn'),
      pauseCamBtn: document.getElementById('ms-pause-cam-btn'),
      pauseRetryBtn: document.getElementById('ms-pause-retry-btn'),
      pauseLobbyBtn: document.getElementById('ms-pause-lobby-btn'),
      pauseOceanBtn: document.getElementById('ms-pause-ocean-btn'),
      lobby: document.getElementById('ms-rider-lobby'),
      fishPicker: document.getElementById('ms-fish-picker'),
      statsPanel: document.getElementById('ms-stats-panel'),
      startBtn: document.getElementById('ms-rider-start-btn'),
      raceHud: document.getElementById('ms-rider-race-hud'),
      timerEl: document.getElementById('ms-race-timer'),
      scoreEl: document.getElementById('ms-race-score'),
      comboPill: document.getElementById('ms-race-combo-pill'),
      sectionToast: document.getElementById('ms-section-toast'),
      scorePopup: document.getElementById('ms-score-popup'),
      countdownEl: document.getElementById('ms-rider-countdown'),
      steerZone: document.getElementById('ms-rider-steer-zone'),
      steerRing: document.getElementById('ms-steer-ring'),
      steerKnob: document.getElementById('ms-steer-knob'),
      boostBtn: document.getElementById('ms-rider-boost-btn'),
      boostRingArc: document.getElementById('ms-boost-ring-arc'),
      boostMain: document.getElementById('ms-boost-main'),
      boostSub: document.getElementById('ms-boost-sub'),
      resultBox: document.getElementById('ms-rider-result'),
      resBadge: document.getElementById('ms-res-badge'),
      resTime: document.getElementById('ms-res-time'),
      resStars: document.getElementById('ms-res-stars'),
      resCombo: document.getElementById('ms-res-combo'),
      resScore: document.getElementById('ms-res-score'),
      resMeta: document.getElementById('ms-res-meta'),
      resRetryBtn: document.getElementById('ms-res-retry-btn'),
      resLobbyBtn: document.getElementById('ms-res-lobby-btn')
    };

    bindDOMEvents();
    return dom;
  }

  function bindDOMEvents() {
    if (!dom || dom._bound) return;
    dom._bound = true;

    dom.guestCloseBtn.addEventListener('click', () => dom.guestModal.classList.add('hidden'));
    dom.guestModal.addEventListener('click', e => {
      if (e.target === dom.guestModal) dom.guestModal.classList.add('hidden');
    });
    dom.guestLoginBtn.addEventListener('click', () => {
      dom.guestModal.classList.add('hidden');
      if (app && typeof app.openAccountModal === 'function') {
        app.openAccountModal('profile', true);
      }
    });

    // 대기실 쇼룸 회전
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

    // 순위표 탭 & 접기 토글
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

    // 모드 1·2 선택
    dom.lobby.querySelectorAll('.ms-mode-card').forEach(card => {
      card.addEventListener('click', () => {
        selectedMode = card.getAttribute('data-race-mode') === 'tuned' ? 'tuned' : 'standard';
        lbTab = selectedMode;
        dom.lobby.querySelectorAll('.ms-mode-card').forEach(c => {
          c.classList.toggle('active', c.getAttribute('data-race-mode') === selectedMode);
        });
        renderLobbyFishAndStats();
        renderLeaderboardUI();
      });
    });

    dom.startBtn.addEventListener('click', () => {
      const adults = getMyAdultFishes();
      if (adults.length === 0) {
        closeRiderMinigame();
        if (app && typeof app.visitCoralSanctuary === 'function') {
          app.visitCoralSanctuary(false);
        }
        return;
      }
      startRaceRun();
    });

    dom.exitBtn.addEventListener('click', () => closeRiderMinigame());
    dom.camBtn.addEventListener('click', () => toggleCameraViewMode());

    // 일시정지 메뉴 열기·닫기·동작
    dom.pauseBtn.addEventListener('click', () => openPauseMenu());
    dom.pauseResumeBtn.addEventListener('click', () => closePauseMenu());
    dom.pauseCamBtn.addEventListener('click', () => {
      toggleCameraViewMode();
      syncPauseCamLabel();
    });
    dom.pauseRetryBtn.addEventListener('click', () => {
      dom.pauseModal.classList.add('hidden');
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

    dom.resRetryBtn.addEventListener('click', () => startRaceRun());
    dom.resLobbyBtn.addEventListener('click', () => enterLobbyState());

    // 휴대폰 왼손 자유 위치 조향 패드
    const maxKnobDist = 38;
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
      const localX = clamp(e.clientX - rect.left - 48, 8, Math.max(12, rect.width - 104));
      const localY = clamp(rect.bottom - e.clientY - 48, 16, Math.max(20, rect.height - 104));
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

    // 오른손 단일 버튼: 별 게이지 부스터 (수면 점프 착수 직전에는 칼날 입수 겸용!)
    dom.boostBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (phase !== 'racing') return;
      if (race && race.jumpState && isBladeDiveWindow(race.jumpState)) {
        tryTriggerBladeDive();
        return;
      }
      tryTriggerBooster();
    });

    // 키보드 조작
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
        if (phase === 'racing' || phase === 'countdown') openPauseMenu();
        else if (phase === 'paused') closePauseMenu();
        else closeRiderMinigame();
        return;
      }
      if (/^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code) && (phase === 'racing' || phase === 'countdown')) {
        e.preventDefault();
      }
      inputState.keys[e.code] = true;
      if (e.code === 'Space' && phase === 'racing' && !e.repeat) {
        e.preventDefault();
        if (race && race.jumpState && isBladeDiveWindow(race.jumpState)) {
          tryTriggerBladeDive();
        } else {
          tryTriggerBooster();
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
      ? '시점 변경: 현재 나의 눈 (1인칭)'
      : '시점 변경: 현재 카트 시점 (3인칭)';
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

  function submitRaceRecord(mode, timeMs, fish, starHits, gatesPassed) {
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
        gatesPassed,
        totalGates: TOTAL_GATES,
        fishName: fish.name || '내 물고기',
        fishSpecies: fish.species || 'shark',
        starHits,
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
      if (list.length > 0) {
        dom.lbHeadText.textContent = `1위 ${formatTimeMs(list[0].bestMs)}`;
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
      emptyLi.textContent = `아직 ${modeLabel} 기록이 없어요. 첫 1위에 도전해 보세요!`;
      dom.lbList.appendChild(emptyLi);
    } else {
      list.slice(0, 10).forEach((item, idx) => {
        const rank = item.rank || (idx + 1);
        const li = document.createElement('li');
        const isMe = Boolean(item.isMe || (myNick && item.nickname === myNick));
        li.className = `ms-lb-row rank-${rank}` + (isMe ? ' is-me' : '');

        const rSpan = document.createElement('span');
        rSpan.className = 'ms-lb-rank title-font';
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
        tSpan.className = 'ms-lb-time title-font';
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
      left.textContent = `내 기록: ${myEntry.rank}위`;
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
    dom.liveBanner.textContent = `신기록! ${banner.nickname}님과 ${banner.fishName}가 ${modeName} ${banner.rank}위(${formatTimeMs(banner.bestMs)}) 달성!`;
    dom.liveBanner.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      if (dom && dom.liveBanner) dom.liveBanner.classList.add('hidden');
    }, 5000);
  }

  // ---------------------------------------------------------------------------
  // 물결 링 텍스처 · 별 스파크 · 5단계 수중 어드벤처 코스 조형
  // ---------------------------------------------------------------------------
  function ensureSharedTextures(THREE) {
    if (sharedBubbleTex) return;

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

    if (app && app.world && app.world._sharedRayTex) {
      sharedRayTex = app.world._sharedRayTex;
    }

    if (window.Game.createBakedTexture) {
      // 반투명 물 원형 링 안쪽 소용돌이 수막 텍스처 (슈퍼 마리오 갤럭시 2 대시 링 감성!)
      sharedSwirlTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        const rg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 62);
        rg.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
        rg.addColorStop(0.55, 'rgba(165, 243, 252, 0.28)');
        rg.addColorStop(0.88, 'rgba(224, 252, 255, 0.62)');
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cx, cy, 62, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2.5;
        for (let arm = 0; arm < 4; arm++) {
          ctx.beginPath();
          const baseA = (arm / 4) * Math.PI * 2;
          for (let t = 0.15; t <= 1.0; t += 0.05) {
            const r = t * 56;
            const a = baseA + t * 2.4;
            const x = cx + Math.cos(a) * r;
            const y = cy + Math.sin(a) * r;
            if (t <= 0.16) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      });

      // 별 수집 시 반짝이는 십자 별빛 스파크 텍스처
      sharedSparkTex = window.Game.createBakedTexture(64, 64, (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 28);
        rg.addColorStop(0, 'rgba(255, 255, 255, 1)');
        rg.addColorStop(0.35, 'rgba(254, 240, 138, 0.85)');
        rg.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 28, 3.2, 0, 0, Math.PI * 2);
        ctx.ellipse(cx, cy, 3.2, 28, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      sharedCausticsTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#5ec4d8';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 42; i++) {
          const cx = ((i * 73) % w);
          const cy = ((i * 137) % h);
          const r = 24 + (i % 5) * 10;
          const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
          rg.addColorStop(0, 'rgba(224, 252, 255, 0.44)');
          rg.addColorStop(0.55, 'rgba(165, 243, 252, 0.18)');
          rg.addColorStop(1, 'rgba(94, 196, 216, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(240, 253, 255, 0.36)';
        ctx.lineWidth = 2.4;
        for (let row = 0; row < 8; row++) {
          ctx.beginPath();
          const baseY = (row / 8) * h;
          for (let x = 0; x <= w; x += 8) {
            const y = baseY + Math.sin((x / w) * Math.PI * 4 + row * 1.1) * 11;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }, { repeat: true });

      sharedConeStreakTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        for (let i = 0; i < 14; i++) {
          const x = (i / 14) * w;
          const lg = ctx.createLinearGradient(0, 0, 0, h);
          lg.addColorStop(0, 'rgba(255, 255, 255, 0)');
          lg.addColorStop(0.25, i % 2 === 0 ? 'rgba(165, 243, 252, 0.85)' : 'rgba(253, 224, 71, 0.85)');
          lg.addColorStop(0.85, 'rgba(56, 189, 248, 0.25)');
          lg.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(x, 0, (i % 2 === 0 ? 5 : 3), h);
        }
      }, { repeat: true });
    }
  }

  function createGemStarGeometry(THREE, outerR = 0.72, innerR = 0.34, thickness = 0.32) {
    const geo = new THREE.BufferGeometry();
    const ringPts = [];
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 === 0) ? outerR : innerR;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ringPts.push([Math.cos(a) * r, -Math.sin(a) * r, 0]);
    }
    const verts = [];
    for (let i = 0; i < 10; i++) {
      const curr = ringPts[i];
      const next = ringPts[(i + 1) % 10];
      verts.push(0, 0, thickness, curr[0], curr[1], curr[2], next[0], next[1], next[2]);
      verts.push(0, 0, -thickness, next[0], next[1], next[2], curr[0], curr[1], curr[2]);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // 반투명 물 원형 링 (소용돌이 수막 + 물방울 테두리 + 통과 시 물방울 파열!)
  function createWaterWaveRing(THREE, radius = 3.2, isFinishGiant = false) {
    const grp = new THREE.Group();

    // 1) 반투명하고 부드럽게 빛나는 물줄기 도넛 본체
    const waterMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          color: isFinishGiant ? 0xfef08a : 0xcffafe,
          emissive: isFinishGiant ? 0xf59e0b : 0x38bdf8,
          emissiveIntensity: isFinishGiant ? 0.52 : 0.40,
          roughness: 0.05,
          metalness: 0.05,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.72
        })
      : new THREE.MeshStandardMaterial({
          color: isFinishGiant ? 0xfef08a : 0xcffafe,
          emissive: isFinishGiant ? 0xf59e0b : 0x38bdf8,
          emissiveIntensity: 0.45,
          roughness: 0.12,
          transparent: true,
          opacity: 0.74
        });
    const waterTorus = new THREE.Mesh(
      new THREE.TorusGeometry(radius, isFinishGiant ? 0.42 : 0.28, 20, 56),
      waterMat
    );
    grp.add(waterTorus);

    // 2) 바깥쪽 하얀 물거품 리플 고리
    const foamRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.06, isFinishGiant ? 0.09 : 0.06, 10, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      })
    );
    grp.add(foamRing);

    // 3) 링 안쪽에서 빙글빙글 소용돌이치는 반투명 물결 수막 (통과 순간 물방울로 팡 터지며 사라짐!)
    const swirlDisc = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.96, 40),
      new THREE.MeshBasicMaterial({
        map: sharedSwirlTex || null,
        color: isFinishGiant ? 0xfef08a : 0xbaf6ff,
        transparent: true,
        opacity: isFinishGiant ? 0.52 : 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    grp.add(swirlDisc);

    // 4) 링 둘레를 따라 공전하는 물방울 거품 방울들
    const dropletsPivot = new THREE.Group();
    const dropCount = isFinishGiant ? 16 : 10;
    const dropGeo = new THREE.SphereGeometry(isFinishGiant ? 0.30 : 0.20, 12, 10);
    const dropMat = new THREE.MeshBasicMaterial({
      color: isFinishGiant ? 0xfef9c3 : 0xe0fafe,
      transparent: true,
      opacity: 0.85
    });
    for (let i = 0; i < dropCount; i++) {
      const a = (i / dropCount) * Math.PI * 2;
      const d = new THREE.Mesh(dropGeo, dropMat);
      const rOff = radius + Math.sin(i * 2.1) * 0.16;
      d.position.set(Math.cos(a) * rOff, Math.sin(a) * rOff, Math.cos(i * 1.7) * 0.18);
      dropletsPivot.add(d);
    }
    grp.add(dropletsPivot);

    return {
      group: grp,
      waterTorus,
      foamRing,
      swirlDisc,
      dropletsPivot
    };
  }

  function createAuthenticJellyfish(THREE, idx) {
    const catalog = (window.Game && Array.isArray(window.Game.FISH_CATALOG)) ? window.Game.FISH_CATALOG : [];
    const targetIds = ['jellyfish', 'moonjelly', 'phantom_queen_jelly'];
    const pickId = targetIds[idx % targetIds.length];
    const spec = catalog.find(s => s && s.id === pickId) || {
      id: 'jellyfish',
      shape: 'jellyfish',
      category: 'jelly',
      primary: '#ff9ebb',
      secondary: '#fde2e4',
      pattern: 'glow',
      sizeScale: 1.4
    };

    if (app && app.creaturesMgr && typeof app.creaturesMgr._buildCreatureModelRaw === 'function') {
      try {
        const built = app.creaturesMgr._buildCreatureModelRaw(spec);
        if (built && built.root) {
          const s = pickId === 'moonjelly' ? 2.3 : (pickId === 'phantom_queen_jelly' ? 1.5 : 2.0);
          built.root.scale.setScalar(s);
          return { group: built.root, anim: built.anim || {} };
        }
      } catch (e) {}
    }

    const grp = new THREE.Group();
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({
        color: 0xffa6c9,
        emissive: 0xf472b6,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      })
    );
    grp.add(bell);
    return { group: grp, anim: { bell, bellBaseScale: [1, 1, 1] } };
  }

  // 3구간 하이라이트: 바닷속에 가라앉은 고대 목조 침몰선 아치 터널 조형!
  function buildSunkenShipwreckPassage(THREE, centerPos, forwardTan, sideVec) {
    const shipGrp = new THREE.Group();
    const oakMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.86 });
    const darkTimberMat = new THREE.MeshStandardMaterial({ color: 0x3e2412, roughness: 0.90 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.28, metalness: 0.5, roughness: 0.35 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    // 1) 침몰선 용골 바닥 & 양옆 거대한 목선 선체 갈비뼈(늑골 아치 6쌍 — 그 사이 한가운데로 물고기가 헤엄쳐 통과!)
    const keel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 36.0), darkTimberMat);
    keel.position.set(0, -4.2, 0);
    shipGrp.add(keel);

    for (let r = -2; r <= 3; r++) {
      const z = r * 5.8;
      // 좌·우 휘어진 선체 외벽 판자 & 갈비뼈 아치
      const ribArch = new THREE.Mesh(
        new THREE.TorusGeometry(6.6, 0.36, 10, 28, Math.PI * 0.88),
        oakMat
      );
      ribArch.rotation.z = Math.PI * 0.06;
      ribArch.position.set(0, -1.2, z);
      shipGrp.add(ribArch);

      for (const s of [-1, 1]) {
        const hullPlank = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 5.4), oakMat);
        hullPlank.position.set(s * 6.3, -1.8, z);
        hullPlank.rotation.z = -s * 0.22;
        shipGrp.add(hullPlank);

        // 둥근 황동 현창(선박 창문)과 호박빛 선실 불빛
        if (Math.abs(r) % 2 === 1) {
          const porthole = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.11, 8, 18), brassMat);
          porthole.rotation.y = Math.PI / 2;
          porthole.position.set(s * 6.0, -1.2, z);
          shipGrp.add(porthole);

          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lanternMat);
          lamp.position.set(s * 5.85, -1.2, z);
          shipGrp.add(lamp);
        }
      }
    }

    // 2) 비스듬히 부러진 거대 돛대와 해류에 찢어진 반투명 돛 천
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 15.5, 12), darkTimberMat);
    mast.position.set(-4.8, 2.4, -3.0);
    mast.rotation.z = -0.34;
    shipGrp.add(mast);

    const yardarm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 11.5, 10), oakMat);
    yardarm.rotation.z = Math.PI / 2 - 0.25;
    yardarm.position.set(-1.5, 5.2, -3.0);
    shipGrp.add(yardarm);

    const sailMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      roughness: 0.9
    });
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 4.2), sailMat);
    sail.position.set(-1.5, 3.2, -2.8);
    sail.rotation.z = -0.22;
    shipGrp.add(sail);

    // 3) 선체 바닥 가장자리에 놓인 반짝이는 황금 보물상자
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), darkTimberMat);
    chest.position.set(3.8, -3.4, 2.5);
    const goldPile = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    goldPile.scale.set(1.1, 0.55, 0.85);
    goldPile.position.set(3.8, -2.85, 2.5);
    shipGrp.add(chest, goldPile);

    shipGrp.position.copy(centerPos);
    const lookAtPt = centerPos.clone().add(forwardTan);
    lookAtPt.y = centerPos.y;
    shipGrp.lookAt(lookAtPt);
    shipGrp.rotation.z = 0.08; // 살짝 기울어진 난파선 분위기!
    riderScene.add(shipGrp);

    // 양옆 선체 벽 충돌 기둥 등록
    for (const s of [-1, 1]) {
      const wallPos = centerPos.clone().addScaledVector(sideVec, s * 6.3);
      shipwreckPillars.push({ pos: wallPos, radius: 1.8 });
    }
  }

  function ensureRider3DScene() {
    if (riderScene) return;
    const THREE = window.THREE;
    ensureSharedTextures(THREE);

    sharedRingGeo = new THREE.TorusGeometry(1.2, 0.085, 10, 32);
    sharedGemStarGeo = createGemStarGeometry(THREE, 0.72, 0.34, 0.30);

    riderScene = new THREE.Scene();
    riderScene.background = new THREE.Color(0x239ab8);
    riderScene.fog = new THREE.FogExp2(0x1f92b4, 0.0118);

    riderCamera = new THREE.PerspectiveCamera(64, window.innerWidth / Math.max(1, window.innerHeight), 0.12, 340);

    const hemi = new THREE.HemisphereLight(0xc4f9ff, 0x2a8da8, 1.10);
    riderScene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff9e6, 0.98);
    sun.position.set(45, 115, 35);
    riderScene.add(sun);

    const fill = new THREE.DirectionalLight(0x67e8f9, 0.46);
    fill.position.set(-40, 18, -60);
    riderScene.add(fill);

    // 수면 위 반짝이는 윤슬 천장
    const surfGeo = new THREE.PlaneGeometry(1300, 1300, 28, 28);
    surfGeo.rotateX(-Math.PI / 2);
    const surfMat = new THREE.MeshBasicMaterial({
      map: sharedCausticsTex || null,
      color: 0xdcfce7,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    if (surfMat.map) surfMat.map.repeat.set(30, 30);
    const surfMesh = new THREE.Mesh(surfGeo, surfMat);
    surfMesh.position.set(0, 0, 0);
    riderScene.add(surfMesh);

    // 5단계 기승전결이 명확한 코스 중심선 (약 1,240m -> 약 48~54초 코스)
    const waypoints = [
      // 1구간: 출발 구간 (넓고 시원한 직선 조작 익히기)
      [0, -6.0, 0],
      [0, -6.0, -62],
      [0, -6.2, -128],
      // 2구간: 물결 링 구간 (부드러운 수심 리듬 & 좌우 파도 곡선)
      [18, -7.8, -195],
      [46, -5.2, -262],
      [28, -8.5, -332],
      [-14, -6.0, -398],
      // 3구간: 산호 터널 -> 대왕 해초 숲 -> 고대 침몰선 관통!
      [-58, -8.8, -462],
      [-92, -9.8, -532],
      [-74, -8.2, -605],
      [-26, -9.2, -675],  // 고대 침몰선 중심 관통 구간!
      [24, -8.4, -742],
      // 4구간: 해류 가속 터널 & 별 연속 수집 & 수면 돌고래 도약!
      [68, -7.5, -812],
      [88, -6.8, -885],
      [58, -5.2, -958],
      [18, -2.6, -1028],  // 상승 해류 돌고래 점프!
      // 5구간: 결승 초대형 링 직선 스퍼트!
      [0, -6.0, -1098],
      [0, -6.0, -1168],
      [0, -6.0, -1220]
    ].map(p => new THREE.Vector3(p[0], p[1], p[2]));

    trackCurve = new THREE.CatmullRomCurve3(waypoints, false, 'catmullrom', 0.5);
    trackLength = trackCurve.getLength();

    trackSamples = [];
    const sampleCount = 480;
    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const pt = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u).normalize();
      trackSamples.push({ u, s: u * trackLength, pt, tan });
    }

    build5StageEnvironment(THREE);
    build5StageRingsAndStars(THREE);
    buildAmbientWaterParticles(THREE);

    mountRig = new THREE.Group();
    spinPivot = new THREE.Group();
    mountRig.add(spinPivot);
    riderScene.add(mountRig);

    build3DBoostEffects(THREE);
  }

  function build5StageEnvironment(THREE) {
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    // 1) 구간별 색조가 은은하게 변화하는 윤슬 모래 해저 지형
    const segsU = 320;
    const segsW = 8;
    const positions = [];
    const uvs = [];
    const colors = [];
    const halfSpan = 26.0;

    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const pt = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u).normalize();
      side.crossVectors(tan, up).normalize();

      // 구간별 바닥 색조 변화 (1·2구간 밝은 산호모래 -> 3구간 분홍·호박 신비 해저 -> 4구간 시안 급류 -> 5구간 황금빛 모래)
      const inCoral = u >= 0.38 && u < 0.67;
      const inCurrent = u >= 0.67 && u < 0.90;
      const inFinish = u >= 0.90;

      for (let j = 0; j <= segsW; j++) {
        const wRatio = (j / segsW) * 2 - 1;
        const lateral = wRatio * halfSpan;
        const valleyLift = Math.pow(Math.abs(wRatio), 1.65) * 5.2 + Math.sin(u * 95 + j * 1.7) * 0.26;
        positions.push(
          pt.x + side.x * lateral,
          pt.y - 3.45 + valleyLift,
          pt.z + side.z * lateral
        );
        uvs.push((j / segsW) * 4, u * 72);

        const cGlow = 1 - Math.min(1, Math.abs(wRatio) * 1.15);
        let r = 0.56 + cGlow * 0.36;
        let g = 0.80 + cGlow * 0.16;
        let b = 0.88 + cGlow * 0.08;
        if (inCoral) {
          r = 0.54 + cGlow * 0.32;
          g = 0.68 + cGlow * 0.18;
          b = 0.84 + cGlow * 0.12;
        } else if (inCurrent) {
          r = 0.38 + cGlow * 0.34;
          g = 0.86 + cGlow * 0.14;
          b = 0.95;
        } else if (inFinish) {
          r = 0.72 + cGlow * 0.26;
          g = 0.84 + cGlow * 0.14;
          b = 0.78 + cGlow * 0.14;
        }
        colors.push(r, g, b);
      }
    }

    const indices = [];
    const rowStride = segsW + 1;
    for (let i = 0; i < segsU; i++) {
      for (let j = 0; j < segsW; j++) {
        const a = i * rowStride + j;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const seabedGeo = new THREE.BufferGeometry();
    seabedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    seabedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    seabedGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    seabedGeo.setIndex(indices);
    seabedGeo.computeVertexNormals();

    seabedCausticsMat = new THREE.MeshStandardMaterial({
      map: sharedCausticsTex || null,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.02
    });
    if (seabedCausticsMat.map) {
      seabedCausticsMat.map.wrapS = THREE.RepeatWrapping;
      seabedCausticsMat.map.wrapT = THREE.RepeatWrapping;
    }
    riderScene.add(new THREE.Mesh(seabedGeo, seabedCausticsMat));

    const farFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshBasicMaterial({ color: 0x1d829e })
    );
    farFloor.rotation.x = -Math.PI / 2;
    farFloor.position.set(0, -19.0, -600);
    riderScene.add(farFloor);

    // 2) 주변 산호초 화원 식재
    const coralGardenGroup = new THREE.Group();
    riderScene.add(coralGardenGroup);
    swayingKelps = [];
    const hasWorldBuilders = Boolean(app && app.world);
    const coralPalette = ['#ff8fab', '#fb7185', '#38bdf8', '#2dd4bf', '#c084fc', '#fbbf24', '#f472b6', '#67e8f9'];
    const rockPalette = ['#7ec8dc', '#8bd3e6', '#6db8d1'];

    for (let i = 1; i < 160; i++) {
      const u = i / 162;
      const pt = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u).normalize();
      side.crossVectors(tan, up).normalize();

      for (const sSign of [-1, 1]) {
        if ((i + (sSign > 0 ? 1 : 0)) % 2 !== 0 && i > 8) continue;
        const lat = 8.6 + ((i * 13 + (sSign > 0 ? 3 : 7)) % 7) * 1.3;
        const wRatio = clamp(lat / halfSpan, 0, 1);
        const groundY = pt.y - 3.45 + Math.pow(wRatio, 1.65) * 5.2;
        const cx = pt.x + side.x * sSign * lat;
        const cz = pt.z + side.z * sSign * lat;
        const colA = coralPalette[(i * 3 + (sSign > 0 ? 0 : 2)) % coralPalette.length];
        const colB = coralPalette[(i * 5 + 1) % coralPalette.length];
        const rHex = rockPalette[i % rockPalette.length];
        const sc = 1.05 + (i % 3) * 0.32;

        if (hasWorldBuilders) {
          try {
            const kind = i % 5;
            if (kind === 0 && typeof app.world._createNaturalReefColony === 'function') {
              app.world._createNaturalReefColony(cx, groundY, cz, colA, colB, '#fef08a', sc, rHex, null, coralGardenGroup);
            } else if (kind === 1 && typeof app.world._createBubbleCoralCluster === 'function') {
              app.world._createBubbleCoralCluster(cx, groundY, cz, colA, colB, sc * 1.15, coralGardenGroup, rHex);
            } else if (kind === 2 && typeof app.world._createTubeCoral === 'function') {
              app.world._createTubeCoral(cx, groundY, cz, colA, sc * 1.2, coralGardenGroup, rHex);
            } else if (kind === 3 && typeof app.world._createTableCoral === 'function') {
              app.world._createTableCoral(cx, groundY, cz, colB, sc * 1.15, coralGardenGroup, rHex);
            } else if (typeof app.world._createJejuSoftCoralBouquet === 'function') {
              app.world._createJejuSoftCoralBouquet(cx, groundY, cz, '#fff1f2', colA, sc * 1.15, coralGardenGroup);
            }
          } catch (e) {}
        }
      }
    }

    // 3) [3구간 특화 A] 거대 발광 산호 아치 터널 (u = 0.39 ~ 0.47, 5연속 산호 돌문 터널!)
    const archColors = [0xf472b6, 0x2dd4bf, 0xc084fc, 0x38bdf8, 0xfbbf24];
    for (let a = 0; a < 5; a++) {
      const uArch = 0.395 + a * 0.017;
      const aPos = trackCurve.getPointAt(uArch);
      const aTan = trackCurve.getTangentAt(uArch).normalize();
      const archGrp = new THREE.Group();
      const colHex = archColors[a % archColors.length];
      const stoneArch = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 0.82, 14, 38, Math.PI * 1.05),
        new THREE.MeshStandardMaterial({
          color: 0x5bb8d0,
          emissive: colHex,
          emissiveIntensity: 0.24,
          roughness: 0.65
        })
      );
      archGrp.add(stoneArch);

      // 아치 위에 피어난 발광 산호 송이들
      for (let b = 1; b <= 5; b++) {
        const ba = (b / 6) * Math.PI;
        const bulb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.65, 1),
          new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.52, roughness: 0.3 })
        );
        bulb.position.set(Math.cos(ba) * 6.9, Math.sin(ba) * 6.9, 0);
        archGrp.add(bulb);
      }
      archGrp.position.set(aPos.x, aPos.y - 2.2, aPos.z);
      const lookPt = aPos.clone().add(aTan);
      lookPt.y = archGrp.position.y;
      archGrp.lookAt(lookPt);
      riderScene.add(archGrp);
    }

    // 4) [3구간 특화 B] 대왕 해초 숲 슬라럼 구간 (u = 0.48 ~ 0.56)
    kelpObstacles = [];
    for (let k = 0; k < 10; k++) {
      const uk = 0.482 + k * 0.0085;
      const kBase = trackCurve.getPointAt(uk);
      const kTan = trackCurve.getTangentAt(uk).normalize();
      side.crossVectors(kTan, up).normalize();
      const lat = ((k % 2 === 0) ? 1 : -1) * (2.2 + (k % 3) * 1.1);
      const kx = kBase.x + side.x * lat;
      const kz = kBase.z + side.z * lat;

      const tallGrp = new THREE.Group();
      tallGrp.position.set(kx, kBase.y - 3.6, kz);
      for (let s = 0; s < 4; s++) {
        const kh = 8.5 + (s % 2) * 1.8;
        const stalk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.28, kh, 8),
          new THREE.MeshStandardMaterial({
            color: s % 2 === 0 ? 0x10b981 : 0x14b8a6,
            emissive: 0x0f766e,
            emissiveIntensity: 0.25,
            roughness: 0.5
          })
        );
        stalk.scale.set(1.9, 1, 0.4);
        stalk.position.set((s - 1.5) * 0.42, kh * 0.5, (s % 2) * 0.3);
        tallGrp.add(stalk);
      }
      riderScene.add(tallGrp);
      swayingKelps.push({ group: tallGrp, phase: k * 0.9 });
      kelpObstacles.push({ x: kx, z: kz, radius: 1.15 });
    }

    // 5) [3구간 특화 C] 고대 목조 침몰선 관통 구간 (u = 0.605)
    shipwreckPillars = [];
    const shipPos = trackCurve.getPointAt(0.605);
    const shipTan = trackCurve.getTangentAt(0.605).normalize();
    const shipSide = new THREE.Vector3().crossVectors(shipTan, up).normalize();
    buildSunkenShipwreckPassage(THREE, shipPos, shipTan, shipSide);

    // 6) [4구간 특화] 반투명 푸른 해류 가속 터널 (u = 0.68 ~ 0.835, 22개 나선 물살 고리!)
    currentTunnelRings = [];
    for (let c = 0; c < 22; c++) {
      const uc = 0.68 + (c / 21) * 0.155;
      const cPos = trackCurve.getPointAt(uc);
      const cTan = trackCurve.getTangentAt(uc).normalize();
      const ringMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(5.2, 5.2, 3.8, 24, 1, true),
        new THREE.MeshBasicMaterial({
          map: sharedConeStreakTex || null,
          color: c % 2 === 0 ? 0x67e8f9 : 0xa5f3fc,
          transparent: true,
          opacity: 0.30,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      ringMesh.rotateX(Math.PI / 2);
      const wrap = new THREE.Group();
      wrap.add(ringMesh);
      wrap.position.copy(cPos);
      wrap.lookAt(cPos.clone().add(cTan));
      riderScene.add(wrap);
      currentTunnelRings.push({ mesh: ringMesh, speed: (c % 2 === 0 ? 1 : -1) * 3.2, phase: c * 0.4 });
    }

    // 7) 햇살 빛기둥 24개 & 배경 열대어 어군 10무리
    godRayMeshes = [];
    const rayGeo = new THREE.CylinderGeometry(2.4, 6.2, 16.5, 20, 1, true);
    for (let r = 0; r < 24; r++) {
      const u = 0.02 + (r / 24) * 0.94;
      const pt = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u).normalize();
      side.crossVectors(tan, up).normalize();
      const sideOffset = ((r % 2 === 0) ? 1 : -1) * (5.8 + (r % 3) * 3.4);
      const rayMat = new THREE.MeshBasicMaterial({
        map: sharedRayTex || null,
        color: 0xe0fbff,
        transparent: true,
        opacity: 0.10,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const rayMesh = new THREE.Mesh(rayGeo, rayMat);
      rayMesh.position.set(pt.x + side.x * sideOffset, -5.8, pt.z + side.z * sideOffset);
      rayMesh.rotation.z = 0.14;
      riderScene.add(rayMesh);
      godRayMeshes.push({ mesh: rayMesh, mat: rayMat, phase: r * 0.8 });
    }

    bgFishSchools = [];
    const catalog = (window.Game && Array.isArray(window.Game.FISH_CATALOG)) ? window.Game.FISH_CATALOG : [];
    const smallIds = ['clownfish', 'chromis', 'tang', 'butterflyfish'];
    for (let s = 0; s < 10; s++) {
      const u = 0.05 + (s / 10) * 0.88;
      const center = trackCurve.getPointAt(u);
      const schoolGrp = new THREE.Group();
      const spSpec = catalog.find(x => x && x.id === smallIds[s % smallIds.length]);
      for (let m = 0; m < 5; m++) {
        let fMesh = null;
        if (spSpec && app && app.creaturesMgr && typeof app.creaturesMgr._buildCreatureModelRaw === 'function') {
          try {
            const b = app.creaturesMgr._buildCreatureModelRaw(spSpec);
            if (b && b.root) {
              fMesh = b.root;
              fMesh.scale.setScalar(0.55);
            }
          } catch (e) {}
        }
        if (!fMesh) {
          fMesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 1),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
          );
        }
        fMesh.position.set((m - 2) * 0.85, (m % 2) * 0.45, (m % 3) * 0.7);
        schoolGrp.add(fMesh);
      }
      riderScene.add(schoolGrp);
      bgFishSchools.push({
        group: schoolGrp,
        anchor: center.clone(),
        orbitR: 11.5 + (s % 3) * 2.5,
        speed: 0.42 + (s % 4) * 0.08,
        angle: s * 1.3,
        yOffset: 1.5 + (s % 3) * 0.9
      });
    }
  }

  function build5StageRingsAndStars(THREE) {
    trackGates = [];
    trackStars = [];
    jellyObstacles = [];
    const up = new THREE.Vector3(0, 1, 0);

    // 16개 물 원형 링 배치 (1구간 2개 + 2구간 6개 + 3구간 4개 + 4구간 3개 + 5구간 초대형 결승 링 1개!)
    const gateUs = [
      // 1구간: 넓은 출발 환영 링 2개
      0.075, 0.135,
      // 2구간: 리듬 연속 물결 링 6개
      0.185, 0.220, 0.255, 0.290, 0.325, 0.362,
      // 3구간: 산호 터널 · 해초 · 침몰선 관통 링 4개
      0.425, 0.515, 0.605, 0.650,
      // 4구간: 급류 가속 터널 & 점프 직전 링 3개
      0.705, 0.775, 0.835,
      // 5구간: 초대형 황금 진주 결승 링!
      0.965
    ];

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.56,
      roughness: 0.14,
      metalness: 0.30
    });

    const addStarAt = (pos, isBig = false) => {
      const m = new THREE.Mesh(sharedGemStarGeo, starMat);
      if (isBig) m.scale.setScalar(1.35);
      m.position.copy(pos);
      riderScene.add(m);
      trackStars.push({
        pos: pos.clone(),
        mesh: m,
        taken: false,
        isBig
      });
    };

    gateUs.forEach((u, idx) => {
      const isFinish = idx === gateUs.length - 1;
      const isStarter = idx < 2;
      const radius = isFinish ? 5.2 : (isStarter ? 3.55 : 3.18);
      const basePos = trackCurve.getPointAt(u);
      const tan = trackCurve.getTangentAt(u).normalize();
      const side = new THREE.Vector3().crossVectors(tan, up).normalize();

      // 2구간 연속 물결 링은 좌우·상하로 기분 좋은 리듬 오프셋 부여 (스폰지밥 & 마리오 갤럭시 2 감성!)
      if (idx >= 2 && idx <= 7) {
        const waveLat = Math.sin((idx - 2) * 1.15) * 2.2;
        const waveY = Math.cos((idx - 2) * 1.25) * 0.9;
        basePos.addScaledVector(side, waveLat);
        basePos.y = clamp(basePos.y + waveY, -12.0, -2.2);
      }

      const ringObj = createWaterWaveRing(THREE, radius, isFinish);
      ringObj.group.position.copy(basePos);
      ringObj.group.lookAt(basePos.clone().add(tan));
      riderScene.add(ringObj.group);

      // 각 물결 링 정중앙에도 별 1개씩 배치!
      addStarAt(basePos.clone(), isFinish);

      trackGates.push({
        index: idx,
        u,
        radius,
        isFinish,
        basePos: basePos.clone(),
        tan: tan.clone(),
        group: ringObj.group,
        waterTorus: ringObj.waterTorus,
        swirlDisc: ringObj.swirlDisc,
        dropletsPivot: ringObj.dropletsPivot,
        passed: false,
        missed: false
      });
    });

    // 구간별 연속 유도 별 아이템 배치!
    // (A) 1구간 출발 직선 유도 별 4개
    [0.032, 0.045, 0.058, 0.105].forEach(u => addStarAt(trackCurve.getPointAt(u), false));

    // (B) 2구간 링 사이 곡선 유도 별 5개
    [0.202, 0.238, 0.272, 0.308, 0.344].forEach(u => addStarAt(trackCurve.getPointAt(u), false));

    // (C) 3구간 산호 터널 & 침몰선 내부 보너스 별 6개
    [0.405, 0.445, 0.588, 0.598, 0.614, 0.624].forEach(u => addStarAt(trackCurve.getPointAt(u), false));

    // (D) 4구간 하이라이트! 해류 가속 터널 속 나선형 연속 별 14개 줄기! (다다다닥 연속 수집 쾌감!)
    for (let s = 0; s < 14; s++) {
      const us = 0.686 + (s / 13) * 0.142;
      const pt = trackCurve.getPointAt(us);
      const tan = trackCurve.getTangentAt(us).normalize();
      const side = new THREE.Vector3().crossVectors(tan, up).normalize();
      const spiralX = Math.sin(s * 0.65) * 1.45;
      const spiralY = Math.cos(s * 0.65) * 0.75;
      pt.addScaledVector(side, spiralX);
      pt.y += spiralY;
      addStarAt(pt, false);
    }

    // (E) 4구간 끝 상승 해류 돌고래 수면 도약 점프대 & 공중 아치 별 3개!
    const uJump = 0.852;
    const jPos = trackCurve.getPointAt(uJump);
    const jTan = trackCurve.getTangentAt(uJump).normalize();
    const rampGrp = new THREE.Group();
    const vortex = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 2.0, 8.5, 24, 1, true),
      new THREE.MeshBasicMaterial({
        map: sharedConeStreakTex || null,
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    rampGrp.add(vortex);
    rampGrp.position.copy(jPos);
    riderScene.add(rampGrp);

    jumpRamp = {
      pos: jPos.clone(),
      vortex,
      triggered: false
    };

    // 공중 포물선 궤적을 따라 떠 있는 하늘 왕별 3개!
    [7.5, 13.5, 19.5].forEach((fwdDist, idx) => {
      const skyPt = jPos.clone().addScaledVector(jTan, fwdDist);
      skyPt.y = idx === 1 ? 3.2 : 1.9;
      addStarAt(skyPt, idx === 1);
    });

    totalStarCount = trackStars.length;

    // 3구간 & 2구간 후반 정품 레이스 해파리 장애물 7마리
    [0.34, 0.46, 0.50, 0.54, 0.56, 0.64, 0.92].forEach((uj, idx) => {
      const jBase = trackCurve.getPointAt(uj);
      const jTan = trackCurve.getTangentAt(uj).normalize();
      const jSide = new THREE.Vector3().crossVectors(jTan, up).normalize();
      const lateral = ((idx % 2 === 0) ? 1 : -1) * (2.0 + (idx % 3) * 0.8);
      const pos = jBase.clone().addScaledVector(jSide, lateral);

      const jellyBuilt = createAuthenticJellyfish(THREE, idx);
      jellyBuilt.group.position.copy(pos);
      riderScene.add(jellyBuilt.group);

      jellyObstacles.push({
        basePos: pos.clone(),
        group: jellyBuilt.group,
        anim: jellyBuilt.anim,
        radius: 1.48,
        phase: idx * 1.15,
        hitCooldown: 0
      });
    });
  }

  function buildAmbientWaterParticles(THREE) {
    const bCount = 320;
    const bPos = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      bPos[i * 3] = (Math.random() - 0.5) * 84;
      bPos[i * 3 + 1] = -16 + Math.random() * 15.5;
      bPos[i * 3 + 2] = (Math.random() - 0.5) * 84;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    ambientBubbles = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        size: 0.42,
        map: sharedBubbleTex || null,
        transparent: true,
        alphaTest: 0.02,
        opacity: 0.78,
        depthWrite: false
      })
    );
    riderScene.add(ambientBubbles);

    const sCount = 360;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 90;
      sPos[i * 3 + 1] = -17 + Math.random() * 16.5;
      sPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    ambientSnow = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        size: 0.19,
        map: sharedBubbleTex || null,
        color: 0xe0fafe,
        transparent: true,
        alphaTest: 0.02,
        opacity: 0.62,
        depthWrite: false
      })
    );
    riderScene.add(ambientSnow);
  }

  function build3DBoostEffects(THREE) {
    boostVortexGroup = new THREE.Group();
    boostVortexGroup.visible = false;

    const outerConeGeo = new THREE.ConeGeometry(1.75, 5.2, 24, 1, true);
    outerConeGeo.rotateX(-Math.PI / 2);
    outerConeGeo.translate(0, 0.1, -1.9);
    const outerCone = new THREE.Mesh(
      outerConeGeo,
      new THREE.MeshBasicMaterial({
        map: sharedConeStreakTex || null,
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    const innerConeGeo = new THREE.ConeGeometry(1.05, 4.2, 20, 1, true);
    innerConeGeo.rotateX(-Math.PI / 2);
    innerConeGeo.translate(0, 0.1, -1.5);
    const innerCone = new THREE.Mesh(
      innerConeGeo,
      new THREE.MeshBasicMaterial({
        map: sharedConeStreakTex || null,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    boostVortexGroup.add(outerCone, innerCone);
    boostVortexGroup.userData = { outerCone, innerCone };
    mountRig.add(boostVortexGroup);

    boostStreamersGroup = new THREE.Group();
    boostStreamersGroup.visible = false;
    boostStreamerItems = [];
    const streakGeo = new THREE.CylinderGeometry(0.025, 0.055, 5.5, 6);
    streakGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2;
      const rad = 2.6 + (i % 3) * 1.15;
      const m = new THREE.Mesh(
        streakGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xfef08a : 0xa5f3fc,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const zOff = -Math.random() * 18;
      m.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.75, zOff);
      boostStreamersGroup.add(m);
      boostStreamerItems.push({ mesh: m, z: zOff, speed: 34 + (i % 4) * 7 });
    }
    riderScene.add(boostStreamersGroup);
  }

  // 물 원형 링 통과 순간 물방울이 사방으로 팡! 터지는 스플래시 효과
  function spawnWaterRingSplash(pos, count = 26, isPerfect = false) {
    if (!riderScene || !window.THREE) return;
    const THREE = window.THREE;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 4.8 + Math.random() * (isPerfect ? 9.5 : 6.5);
      const col = isPerfect && i % 2 === 0 ? 0xfef08a : 0xe0fafe;
      const mat = new THREE.SpriteMaterial({
        map: sharedBubbleTex || null,
        color: col,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const sz = (isPerfect ? 0.38 : 0.28) + Math.random() * 0.25;
      sp.scale.set(sz, sz, 1);
      sp.position.copy(pos);
      riderScene.add(sp);
      bubbleSprites.push({
        sprite: sp,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: (Math.random() - 0.5) * 4.5,
        life: 0.58 + Math.random() * 0.22
      });
    }
  }

  // 별 획득 순간 십자 반짝임 스파크 효과
  function spawnStarSparkles(pos, count = 10) {
    if (!riderScene || !window.THREE) return;
    const THREE = window.THREE;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: sharedSparkTex || sharedBubbleTex || null,
        color: i % 2 === 0 ? 0xffffff : 0xfef08a,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const sz = 0.45 + Math.random() * 0.45;
      sp.scale.set(sz, sz, 1);
      sp.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 6.0;
      riderScene.add(sp);
      starSparkSprites.push({
        sprite: sp,
        vx: Math.cos(a) * spd,
        vy: (Math.random() - 0.2) * 5.5,
        vz: Math.sin(a) * spd,
        life: 0.48 + Math.random() * 0.2
      });
    }
  }

  function spawnShockwaveBubbleRing(pos, yaw, colorHex = 0x7dd3fc, scaleMul = 1.0) {
    if (!riderScene || !window.THREE || !sharedRingGeo) return;
    const THREE = window.THREE;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ring = new THREE.Mesh(sharedRingGeo, mat);
    ring.position.set(pos.x - Math.sin(yaw) * 0.8, pos.y + 0.1, pos.z - Math.cos(yaw) * 0.8);
    ring.rotation.y = yaw;
    ring.scale.setScalar(0.45 * scaleMul);
    riderScene.add(ring);
    shockwaveRings.push({ mesh: ring, life: 0.46, maxLife: 0.46, growRate: 5.2 * scaleMul });
  }

  function spawnRoundWaterBubbles(pos, yaw, count, isBoost, isCarving) {
    if (!riderScene || !window.THREE) return;
    const THREE = window.THREE;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    for (let i = 0; i < count; i++) {
      const sideOff = (Math.random() - 0.5) * (isCarving ? 1.5 : 0.9);
      const col = isBoost ? (i % 2 === 0 ? 0xfef08a : 0x7dd3fc) : 0xe0fafe;
      const mat = new THREE.SpriteMaterial({
        map: sharedBubbleTex || null,
        color: col,
        transparent: true,
        opacity: isBoost ? 0.90 : 0.65,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const sz = (isBoost ? 0.28 : 0.18) + Math.random() * 0.20;
      sp.scale.set(sz, sz, 1);
      sp.position.set(
        pos.x - sinY * 1.25 + cosY * sideOff,
        pos.y + (Math.random() - 0.4) * 0.45,
        pos.z - cosY * 1.25 - sinY * sideOff
      );
      riderScene.add(sp);
      bubbleSprites.push({
        sprite: sp,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.8 + Math.random() * 1.0,
        vz: (Math.random() - 0.5) * 0.6,
        life: isBoost ? 0.52 : 0.40
      });
    }
  }

  function updateEffectsAndParticles(dt, elapsed) {
    for (let i = shockwaveRings.length - 1; i >= 0; i--) {
      const r = shockwaveRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        if (r.mesh.parent) r.mesh.parent.remove(r.mesh);
        r.mesh.material.dispose();
        shockwaveRings.splice(i, 1);
      } else {
        r.mesh.scale.setScalar(r.mesh.scale.x + r.growRate * dt);
        r.mesh.material.opacity = clamp((r.life / r.maxLife) * 0.85, 0, 1);
      }
    }

    for (let i = bubbleSprites.length - 1; i >= 0; i--) {
      const b = bubbleSprites[i];
      b.life -= dt;
      if (b.life <= 0) {
        if (b.sprite.parent) b.sprite.parent.remove(b.sprite);
        b.sprite.material.dispose();
        bubbleSprites.splice(i, 1);
      } else {
        b.sprite.position.x += b.vx * dt;
        b.sprite.position.y += b.vy * dt;
        b.sprite.position.z += b.vz * dt;
        b.sprite.material.opacity = clamp(b.life * 1.6, 0, 0.92);
      }
    }

    for (let i = starSparkSprites.length - 1; i >= 0; i--) {
      const s = starSparkSprites[i];
      s.life -= dt;
      if (s.life <= 0) {
        if (s.sprite.parent) s.sprite.parent.remove(s.sprite);
        s.sprite.material.dispose();
        starSparkSprites.splice(i, 1);
      } else {
        s.sprite.position.x += s.vx * dt;
        s.sprite.position.y += s.vy * dt;
        s.sprite.position.z += s.vz * dt;
        const sc = s.sprite.scale.x * (1 + dt * 1.4);
        s.sprite.scale.set(sc, sc, 1);
        s.sprite.material.opacity = clamp(s.life * 2.1, 0, 1);
      }
    }

    if (seabedCausticsMat && seabedCausticsMat.map) {
      seabedCausticsMat.map.offset.x = (elapsed * 0.035) % 1;
      seabedCausticsMat.map.offset.y = (elapsed * 0.055) % 1;
    }
    for (let i = 0; i < swayingKelps.length; i++) {
      const kp = swayingKelps[i];
      kp.group.rotation.z = Math.sin(elapsed * 1.8 + kp.phase) * 0.14;
      kp.group.rotation.x = Math.cos(elapsed * 1.4 + kp.phase) * 0.08;
    }
    for (let i = 0; i < currentTunnelRings.length; i++) {
      const ct = currentTunnelRings[i];
      ct.mesh.rotation.y = elapsed * ct.speed + ct.phase;
    }
    for (let i = 0; i < godRayMeshes.length; i++) {
      const gr = godRayMeshes[i];
      gr.mat.opacity = 0.085 + 0.04 * Math.sin(elapsed * 1.2 + gr.phase);
    }
    for (let i = 0; i < bgFishSchools.length; i++) {
      const sc = bgFishSchools[i];
      sc.angle += sc.speed * dt;
      sc.group.position.set(
        sc.anchor.x + Math.cos(sc.angle) * sc.orbitR,
        sc.anchor.y + sc.yOffset + Math.sin(elapsed * 1.5 + i) * 0.6,
        sc.anchor.z + Math.sin(sc.angle) * sc.orbitR
      );
      sc.group.rotation.y = -sc.angle + Math.PI;
    }
  }

  // ---------------------------------------------------------------------------
  // 내 물고기 + 내 다이버 캐릭터 탑승 모델 조립
  // ---------------------------------------------------------------------------
  function rebuildMountVisuals(fishData) {
    ensureRider3DScene();
    const THREE = window.THREE;

    while (spinPivot.children.length > 0) {
      spinPivot.remove(spinPivot.children[0]);
    }
    spinPivot.rotation.set(0, 0, 0);
    fishMeshRoot = null;
    riderDiver = null;

    const targetFish = fishData || {
      species: 'shark',
      stage: 'adult',
      name: '윤슬단짝',
      bodyColor: '#38bdf8',
      finColor: '#2563eb',
      eyeStyle: 'sparkle',
      pattern: 'none',
      finShape: 'basic',
      accessory: 'none',
      aura: 'none'
    };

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
    spinPivot.add(fishMeshRoot);

    if (window.Game && typeof window.Game.CuteCharacter === 'function') {
      const pCfg = (app && app.player && app.player.config) ? Object.assign({}, app.player.config) : {};
      riderDiver = new window.Game.CuteCharacter(pCfg);
      const sp = (targetFish && targetFish.species) || 'shark';
      const seatY = sp === 'manta' ? 0.26 : (sp === 'turtle' ? 0.58 : (sp === 'puffer' ? 0.62 : 0.40));
      const seatZ = sp === 'shark' ? -0.18 : -0.04;
      riderDiver.group.position.set(0, seatY, seatZ);
      spinPivot.add(riderDiver.group);
    }

    syncMountVisibilityByCamera();
  }

  function syncMountVisibilityByCamera() {
    if (riderDiver && riderDiver.group) {
      riderDiver.group.visible = (phase === 'lobby' || phase === 'result' || phase === 'finish_cine') || (cameraMode === 'third');
    }
  }

  function toggleCameraViewMode() {
    cameraMode = (cameraMode === 'third') ? 'first' : 'third';
    syncMountVisibilityByCamera();
    showScorePopup(cameraMode === 'first' ? '나의 눈 시점 (1인칭)' : '카트 시점 (3인칭)');
  }

  // ---------------------------------------------------------------------------
  // 입장 · 대기실 · 주행 · 완주 상태 전환
  // ---------------------------------------------------------------------------
  function openEntryRequest() {
    ensureDOM();
    if (!isMemberLoggedIn()) {
      dom.guestModal.classList.remove('hidden');
      if (app && app.sound && typeof app.sound.playPop === 'function') {
        app.sound.playPop();
      }
      return;
    }
    openRiderMinigame();
  }

  function openRiderMinigame() {
    ensureDOM();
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
      prevSpaceBeforeOpen = app.activeSpace || 'public';
      app.isMulseomRiderOpen = true;
      if (app.sound && typeof app.sound.setMulseomRiderMode === 'function') {
        try { app.sound.setMulseomRiderMode(true); } catch (e) {}
      }
      _ensureRiderBgmLifecycle();
      preloadRiderBgmAssets();
      if (app.online && typeof app.online.sendPose === 'function' && app.playerPos) {
        try {
          app.online.sendPose({
            x: app.playerPos.x,
            y: app.playerPos.y,
            z: app.playerPos.z,
            ry: app.playerRotY || 0,
            space: 'mulseom_rider',
            lastAction: '[물섬 라이더] 수중 경주 도전'
          });
        } catch (e) {}
      }
    }

    const uwOverlay = document.getElementById('underwater-overlay');
    if (uwOverlay) uwOverlay.classList.add('active');

    isOpen = true;
    document.body.classList.add('mulseom-rider-mode');
    dom.root.classList.remove('hidden');
    syncRiderCameraProjection();

    const adults = getMyAdultFishes();
    if (adults.length > 0 && !adults.some(f => f.id === selectedFishId)) {
      const curFish = (app && app.myCustomFishes && app.myCustomFishes[app.selectedMyFishIndex]) || null;
      selectedFishId = (curFish && curFish.stage === 'adult') ? curFish.id : adults[0].id;
    }

    fetchLeaderboard();
    enterLobbyState();
  }

  function closeRiderMinigame() {
    stopRushAudioLoop();
    isOpen = false;
    phase = 'closed';
    _fadeOutRiderBgm(0.22);
    race = null;
    inputState.keys = Object.create(null);
    inputState.joyActive = false;

    document.body.classList.remove('mulseom-rider-mode');
    if (dom) {
      dom.root.classList.add('hidden');
      dom.pauseModal.classList.add('hidden');
      dom.speedlines.classList.remove('is-boosting');
      dom.speedlines.style.opacity = '0';
    }
    if (boostVortexGroup) boostVortexGroup.visible = false;
    if (boostStreamersGroup) boostStreamersGroup.visible = false;

    if (app) {
      app.isMulseomRiderOpen = false;
      if (app.sound && typeof app.sound.setMulseomRiderMode === 'function') {
        try { app.sound.setMulseomRiderMode(false); } catch (e) {}
      }
      const uwOverlay = document.getElementById('underwater-overlay');
      if (uwOverlay && typeof app._isViewUnderwater === 'function') {
        uwOverlay.classList.toggle('active', Boolean(app._isViewUnderwater()));
      }
      if (app.online && typeof app.online.sendPose === 'function' && app.playerPos) {
        try {
          app.online.sendPose({
            x: app.playerPos.x,
            y: app.playerPos.y,
            z: app.playerPos.z,
            ry: app.playerRotY || 0,
            space: prevSpaceBeforeOpen || app.activeSpace || 'public'
          });
        } catch (e) {}
      }
      if (typeof app._updateCameraProjection === 'function') {
        app._updateCameraProjection();
      }
    }
  }

  function enterLobbyState() {
    stopRushAudioLoop();
    phase = 'lobby';
    race = null;
    lbCollapsed = window.innerWidth <= 480;
    lobbyTurntableYaw = 0.62;

    if (boostVortexGroup) boostVortexGroup.visible = false;
    if (boostStreamersGroup) boostStreamersGroup.visible = false;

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
    dom.fishPicker.innerHTML = '';
    const myNick = (app && app.player && app.player.config && app.player.config.name) || '다이버';

    if (adults.length === 0) {
      rebuildMountVisuals(null);
      dom.showroomNametag.textContent = `${myNick}님 · 성체 물고기를 키워 함께 출전해 보세요!`;
      dom.fishPicker.innerHTML = `<div class="ms-std-notice">보유 중인 다 자란 <strong>성체 물고기</strong>가 아직 없어요.<br/>내 섬에서 물고기를 성체로 성장시키면 함께 출전할 수 있어요!</div>`;
      dom.statsPanel.innerHTML = `<div class="ms-std-notice">성체 달성 후 추진력·순발력·유연성·지구력을 단련할 수 있어요.</div>`;
      dom.startBtn.textContent = '내 섬으로 물고기 키우러 가기';
      positionMountForLobbyPreview();
      return;
    }

    if (!adults.some(f => f.id === selectedFishId)) {
      selectedFishId = adults[0].id;
    }
    const picked = adults.find(f => f.id === selectedFishId) || adults[0];
    rebuildMountVisuals(picked);
    positionMountForLobbyPreview();

    const spKo = SPECIES_LABELS_KO[picked.species] || '바다단짝';
    dom.showroomNametag.textContent = `${myNick} & ${picked.name || '내 물고기'} (${spKo}) · 좌우로 밀어 회전`;
    dom.startBtn.textContent = '시작하기';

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
      nm.className = 'ms-fish-card-name title-font';
      nm.textContent = fish.name || '내 물고기';

      const sp = document.createElement('div');
      sp.className = 'ms-fish-card-sp';
      sp.textContent = SPECIES_LABELS_KO[fish.species] || '바다단짝';

      card.append(nm, sp);
      card.addEventListener('click', () => {
        selectedFishId = fish.id;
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
      dom.statsPanel.innerHTML = `
        <div class="ms-std-notice">
          <strong>기본전 공정 규칙 적용 중</strong><br/>
          <strong>${fish.name || '내 물고기'}</strong>와 함께 출전하며 모든 참가자의 속도와 부스터 성능이 동일하게 맞춰집니다!
        </div>
      `;
      return;
    }

    const phys = computePhysicsParams(fish, 'tuned');
    const st = phys.levels;
    const rows = [
      { label: '추진력', lv: st.propulsion },
      { label: '순발력', lv: st.agility },
      { label: '유연성', lv: st.flexibility },
      { label: '지구력', lv: st.stamina }
    ];

    dom.statsPanel.innerHTML = rows.map(r => {
      const pct = Math.round((r.lv / MAX_STAT_LEVEL) * 100);
      return `
        <div class="ms-stat-row">
          <span class="ms-stat-label title-font">${r.label}</span>
          <div class="ms-stat-bar"><div class="ms-stat-fill" style="width:${pct}%"></div></div>
          <span class="ms-stat-val">${r.lv}/${MAX_STAT_LEVEL}</span>
        </div>
      `;
    }).join('');
  }

  function positionMountForLobbyPreview() {
    if (!mountRig || !trackCurve) return;
    const p0 = trackCurve.getPointAt(0.006);
    mountRig.position.set(p0.x, p0.y + 0.85, p0.z + 5.2);
    mountRig.rotation.set(0.04, lobbyTurntableYaw, 0);
    if (spinPivot) spinPivot.rotation.set(0, 0, 0);
    if (riderDiver && riderDiver.group) riderDiver.group.visible = true;
  }

  // ---------------------------------------------------------------------------
  // 주행 시작 · 판정 · 콤보 · 회전 묘기 · 완주 시네마틱
  // ---------------------------------------------------------------------------
  let popupTimer = null;
  function showScorePopup(text) {
    if (!dom || !dom.scorePopup) return;
    dom.scorePopup.textContent = text;
    dom.scorePopup.classList.add('show');
    if (popupTimer) clearTimeout(popupTimer);
    popupTimer = setTimeout(() => {
      if (dom && dom.scorePopup) dom.scorePopup.classList.remove('show');
    }, 920);
  }

  let sectionToastTimer = null;
  function announceSection(secDef) {
    if (!dom || !dom.sectionToast || !secDef) return;
    dom.sectionToast.textContent = secDef.title;
    dom.sectionToast.classList.add('show');
    if (sectionToastTimer) clearTimeout(sectionToastTimer);
    sectionToastTimer = setTimeout(() => {
      if (dom && dom.sectionToast) dom.sectionToast.classList.remove('show');
    }, 1800);
  }

  let boostPopTimer = null;
  function addBoosterGauge(amount) {
    if (!race) return;
    if (amount > 0 && race.boostTimer > 0) return;
    race.gauge = clamp(race.gauge + amount, 0, 100);
    if (amount > 0 && dom && dom.boostBtn) {
      dom.boostBtn.classList.add('pop-gain');
      if (boostPopTimer) clearTimeout(boostPopTimer);
      boostPopTimer = setTimeout(() => {
        if (dom && dom.boostBtn) dom.boostBtn.classList.remove('pop-gain');
      }, 150);
    }
  }

  function startRaceRun() {
    const adults = getMyAdultFishes();
    if (adults.length === 0) return;
    const picked = adults.find(f => f.id === selectedFishId) || adults[0];
    const phys = computePhysicsParams(picked, selectedMode);

    rebuildMountVisuals(picked);

    trackGates.forEach(g => {
      g.passed = false;
      g.missed = false;
      g.swirlDisc.visible = true;
      g.waterTorus.material.emissive.setHex(g.isFinish ? 0xf59e0b : 0x38bdf8);
    });
    trackStars.forEach(s => {
      s.taken = false;
      s.mesh.visible = true;
    });
    if (jumpRamp) jumpRamp.triggered = false;
    jellyObstacles.forEach(j => { j.hitCooldown = 0; });

    const startPt = trackCurve.getPointAt(0.015);
    const startTan = trackCurve.getTangentAt(0.015).normalize();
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
      countdown: 3.1,
      lastCountdownInt: 4,
      elapsedMs: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      nextGateIdx: 0,
      gatesPassed: 0,
      starsCollected: 0,
      gauge: 0,
      boostTimer: 0,
      ringSurgeTimer: 0,
      ringSurgeBonus: 0,
      spinTrickTimer: 0,
      spinTrickDuration: 0.62,
      shockRingAcc: 0,
      bladeJetTimer: 0,
      stunTimer: 0,
      wallHitCooldown: 0,
      jumpState: null,
      currentSectionId: 1,
      finishCineTimer: 0,
      sampleIdxHint: 5,
      trailAcc: 0,
      camPosInit: false
    };

    mountRig.position.copy(race.pos);
    mountRig.rotation.order = 'YXZ';
    mountRig.rotation.set(0, race.yaw, 0);
    syncMountVisibilityByCamera();

    phase = 'countdown';
    // 주행 중에는 실시간 순위를 작은 접이식 캡슐로 자동 축소!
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
    dom.countdownEl.classList.remove('hidden');
    dom.countdownEl.textContent = '3';
    dom.timerEl.textContent = '00:00.00';
    dom.scoreEl.textContent = '0점';
    dom.comboPill.classList.add('hidden');
    announceSection(SECTION_DEFS[0]);
    updateBoostGaugeUI();
    startRushAudioLoop();
    syncRiderBgmForState();
  }

  function tryTriggerBooster() {
    if (!race || phase !== 'racing') return false;
    if (race.gauge < 100 || race.boostTimer > 0) return false;
    race.gauge = 0;
    race.boostTimer = race.phys.boostDuration;
    race.shockRingAcc = 0;
    playBoostSound();
    spawnShockwaveBubbleRing(race.pos, race.yaw, 0xfef08a, 1.45);
    spawnStarSparkles(race.pos, 14);
    if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
      try { riderDiver.triggerHappy(race.phys.boostDuration); } catch (e) {}
    }
    showScorePopup(`소용돌이 부스터! (${race.phys.boostDuration.toFixed(1)}초)`);
    return true;
  }

  function isBladeDiveWindow(js) {
    if (!js || js.bladeUsed) return false;
    const u = js.elapsed / js.duration;
    return u >= 0.68 && u <= 0.95;
  }

  function tryTriggerBladeDive() {
    if (!race || !race.jumpState || race.jumpState.bladeUsed) return false;
    const js = race.jumpState;
    js.bladeUsed = true;
    if (isBladeDiveWindow(js)) {
      js.bladeSuccess = true;
      race.bladeJetTimer = 1.45;
      const mult = getComboMultiplier(race.combo);
      const pts = Math.round(200 * mult);
      race.score += pts;
      addBoosterGauge(14);
      playBladeDiveSound(true);
      spawnShockwaveBubbleRing(race.pos, race.yaw, 0x4ade80, 1.35);
      showScorePopup(`칼날 입수! +${pts}점`);
      return true;
    }
    return false;
  }

  function findNearestTrackSample(pos, hintIdx) {
    let bestIdx = clamp(hintIdx || 0, 0, trackSamples.length - 1);
    let bestDistSq = pos.distanceToSquared(trackSamples[bestIdx].pt);
    const minI = Math.max(0, bestIdx - 18);
    const maxI = Math.min(trackSamples.length - 1, bestIdx + 30);
    for (let i = minI; i <= maxI; i++) {
      const dSq = pos.distanceToSquared(trackSamples[i].pt);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return { idx: bestIdx, sample: trackSamples[bestIdx], dist: Math.sqrt(bestDistSq) };
  }

  function animateGatesStarsAndJellies(elapsed, dt) {
    for (let i = 0; i < trackGates.length; i++) {
      const g = trackGates[i];
      g.dropletsPivot.rotation.z = elapsed * 0.75 + g.index * 0.5;
      if (g.swirlDisc.visible) {
        g.swirlDisc.rotation.z = -elapsed * 1.9 - g.index * 0.3;
      }
    }
    for (let i = 0; i < trackStars.length; i++) {
      const s = trackStars[i];
      if (s.mesh.visible) {
        s.mesh.rotation.y = elapsed * 2.8 + i * 0.35;
        s.mesh.position.y = s.pos.y + Math.sin(elapsed * 3.0 + i) * 0.12;
      }
    }
    if (jumpRamp) {
      jumpRamp.vortex.rotation.y = elapsed * 3.6;
    }

    for (let i = 0; i < jellyObstacles.length; i++) {
      const j = jellyObstacles[i];
      if (j.hitCooldown > 0) j.hitCooldown = Math.max(0, j.hitCooldown - dt);
      const ph = elapsed * 2.4 + j.phase;
      j.group.position.y = j.basePos.y + Math.sin(ph * 0.85) * 0.55;
      j.group.rotation.y = Math.sin(ph * 0.35) * 0.35;

      const anim = j.anim || {};
      if (anim.bell) {
        const bs = anim.bellBaseScale || [1.14, 1.06, 1.14];
        const squeeze = Math.sin(ph);
        anim.bell.scale.set(
          bs[0] * (1 - squeeze * 0.11),
          bs[1] * (1 + squeeze * 0.14),
          bs[2] * (1 - squeeze * 0.11)
        );
      }
      if (anim.jellyWaveBones && anim.jellyWaveBones.length >= 4) {
        anim.jellyWaveBones[1].rotation.set(Math.sin(ph - 0.5) * 0.16, 0, Math.cos(ph - 0.5) * 0.12);
        anim.jellyWaveBones[2].rotation.set(Math.sin(ph - 1.2) * 0.24, 0, Math.cos(ph - 1.2) * 0.18);
        anim.jellyWaveBones[3].rotation.set(Math.sin(ph - 1.9) * 0.30, 0, Math.cos(ph - 1.9) * 0.22);
      }
    }
  }

  function updateRacePhysics(dt, elapsed) {
    if (!race) return;

    // 완주 직후 1.1초 승리 유영 시네마틱
    if (phase === 'finish_cine') {
      const cineDt = dt * (race.finishCineTimer < 0.35 ? 0.35 : 0.85);
      race.finishCineTimer += dt;
      race.pos.x += Math.sin(race.yaw) * 14.0 * cineDt;
      race.pos.z += Math.cos(race.yaw) * 14.0 * cineDt;
      mountRig.position.copy(race.pos);
      if (spinPivot) {
        spinPivot.rotation.z = Math.min(Math.PI * 2, (race.finishCineTimer / 0.85) * Math.PI * 2);
      }
      updateCameraFollow(dt);
      if (race.finishCineTimer >= 1.15) {
        if (spinPivot) spinPivot.rotation.set(0, 0, 0);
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
        dom.countdownEl.textContent = String(ceilSec);
        playCountdownBeep(false);
      }
      if (race.countdown <= 0) {
        phase = 'racing';
        dom.countdownEl.textContent = '출발!';
        playCountdownBeep(true);
        syncRiderBgmForState();
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0xa5f3fc, 1.1);
        setTimeout(() => {
          if (dom && dom.countdownEl && phase === 'racing') {
            dom.countdownEl.classList.add('hidden');
          }
        }, 600);
      }
      updateCameraFollow(dt);
      return;
    }

    if (phase !== 'racing') return;

    race.elapsedMs += dt * 1000;
    if (race.boostTimer > 0) race.boostTimer = Math.max(0, race.boostTimer - dt);
    if (race.ringSurgeTimer > 0) race.ringSurgeTimer = Math.max(0, race.ringSurgeTimer - dt);
    if (race.bladeJetTimer > 0) race.bladeJetTimer = Math.max(0, race.bladeJetTimer - dt);
    if (race.stunTimer > 0) race.stunTimer = Math.max(0, race.stunTimer - dt);
    if (race.wallHitCooldown > 0) race.wallHitCooldown = Math.max(0, race.wallHitCooldown - dt);

    // 마이 돌핀 쇼 스타일 360도 수중 스핀 묘기 타이머
    if (race.spinTrickTimer > 0) {
      race.spinTrickTimer = Math.max(0, race.spinTrickTimer - dt);
      const prog = 1 - (race.spinTrickTimer / race.spinTrickDuration);
      const ease = prog * prog * (3 - 2 * prog);
      spinPivot.rotation.z = ease * Math.PI * 2;
    } else if (spinPivot) {
      spinPivot.rotation.z = 0;
    }

    let steerX = inputState.joyX;
    let steerY = inputState.joyY;
    if (inputState.keys.ArrowLeft || inputState.keys.KeyA) steerX -= 1;
    if (inputState.keys.ArrowRight || inputState.keys.KeyD) steerX += 1;
    if (inputState.keys.ArrowUp || inputState.keys.KeyW) steerY += 1;
    if (inputState.keys.ArrowDown || inputState.keys.KeyS) steerY -= 1;
    steerX = clamp(steerX, -1, 1);
    steerY = clamp(steerY, -1, 1);

    const nearInfo = findNearestTrackSample(race.pos, race.sampleIdxHint);
    race.sampleIdxHint = nearInfo.idx;
    const curU = nearInfo.sample.u;

    // 구간 전환 감지 및 안내
    for (let s = 0; s < SECTION_DEFS.length; s++) {
      const sec = SECTION_DEFS[s];
      if (curU >= sec.uStart && curU < sec.uEnd && race.currentSectionId !== sec.id) {
        race.currentSectionId = sec.id;
        announceSection(sec);
        break;
      }
    }

    // 4구간 해류 가속 터널 안에 있는지 판정!
    const inCurrentTunnel = curU >= 0.678 && curU <= 0.838 && nearInfo.dist < 6.2;

    const phys = race.phys;
    let targetSpd = phys.maxSpeed;
    if (race.boostTimer > 0) targetSpd = phys.boostSpeed;
    else if (inCurrentTunnel) targetSpd = phys.maxSpeed * 1.28;
    else if (race.bladeJetTimer > 0) targetSpd = phys.maxSpeed * 1.28;
    if (race.ringSurgeTimer > 0) targetSpd += race.ringSurgeBonus;
    if (race.stunTimer > 0) targetSpd *= 0.58;

    const accel = race.speed < targetSpd ? phys.accelRate : 18.0;
    race.speed += (targetSpd - race.speed) * Math.min(1, dt * (accel / 10));

    // 자동 물결 선회 (깊게 꺾을수록 몸을 눕히며 유연성 스탯에 비례해 날카롭게 코너 안쪽을 파고듦!)
    const isCarving = Math.abs(steerX) > 0.52 && !race.jumpState;
    const carveBoost = isCarving ? 1.24 : 1.0;
    race.yaw -= steerX * phys.yawTurnRate * carveBoost * dt;

    const fwdX = Math.sin(race.yaw);
    const fwdZ = Math.cos(race.yaw);
    const desiredVx = fwdX * race.speed;
    const desiredVz = fwdZ * race.speed;
    race.vel.x += (desiredVx - race.vel.x) * Math.min(1, dt * phys.slipDamping);
    race.vel.z += (desiredVz - race.vel.z) * Math.min(1, dt * phys.slipDamping);

    // 해류 터널 안에서는 부드럽게 물줄기 중심 방향으로도 유도 탄력 지원
    if (inCurrentTunnel) {
      race.vel.x += (nearInfo.sample.tan.x * race.speed - race.vel.x) * Math.min(1, dt * 2.5);
      race.vel.z += (nearInfo.sample.tan.z * race.speed - race.vel.z) * Math.min(1, dt * 2.5);
    }

    if (race.jumpState) {
      const js = race.jumpState;
      js.elapsed += dt;
      const u = clamp(js.elapsed / js.duration, 0, 1);
      const baseLineY = js.startY * (1 - u) + js.endY * u;
      const lift = js.apexY - Math.min(js.startY, js.endY);
      race.pos.y = baseLineY + 4 * u * (1 - u) * lift;
      const vyArc = ((js.endY - js.startY) + 4 * (1 - 2 * u) * lift) / js.duration;
      race.pitch = clamp(-Math.atan2(vyArc, Math.max(8, race.speed)) * 0.85, -0.85, 0.85);
      race.roll = u <= 0.86 ? (u / 0.86) * Math.PI * 2 : 0;

      if (riderScene && riderScene.background) {
        riderScene.background.setHex(race.pos.y > 0.05 ? 0x7dd3fc : 0x239ab8);
      }

      if (u >= 1) {
        if (riderScene && riderScene.background) riderScene.background.setHex(0x239ab8);
        if (!js.bladeSuccess) {
          playBladeDiveSound(false);
        }
        race.jumpState = null;
        race.roll = 0;
      }
    } else {
      const targetVy = steerY * phys.steerSpeed * 0.92;
      race.vel.y += (targetVy - race.vel.y) * Math.min(1, dt * 7.5);
      race.pos.y += race.vel.y * dt;
      race.pos.y = clamp(race.pos.y, -13.8, -1.05);
      const targetPitch = clamp(-race.vel.y * 0.045, -0.46, 0.46);
      const targetRoll = clamp(-steerX * (isCarving ? 0.62 : 0.38), -0.72, 0.72);
      race.pitch += (targetPitch - race.pitch) * Math.min(1, dt * 9.0);
      race.roll += (targetRoll - race.roll) * Math.min(1, dt * 9.0);
    }

    race.pos.x += race.vel.x * dt;
    race.pos.z += race.vel.z * dt;

    // 코스 양옆 산호 언덕 경계 가드
    const maxCorridorR = curU < 0.16 ? 11.5 : 9.6;
    if (!race.jumpState && nearInfo.dist > maxCorridorR) {
      const toCenter = nearInfo.sample.pt.clone().sub(race.pos);
      toCenter.y = 0;
      if (toCenter.lengthSq() > 0.001) {
        toCenter.normalize();
        race.pos.x = nearInfo.sample.pt.x - toCenter.x * (maxCorridorR - 0.3);
        race.pos.z = nearInfo.sample.pt.z - toCenter.z * (maxCorridorR - 0.3);
      }
      if (race.wallHitCooldown <= 0) {
        race.wallHitCooldown = 0.8;
        race.stunTimer = phys.recoverSec * 0.5;
        race.speed *= 0.72;
        race.combo = 0;
        playComboBreakOrBumpSound(true);
      }
    }

    // 대왕 해초 & 침몰선 기둥 & 해파리 충돌 검사
    for (let i = 0; i < kelpObstacles.length; i++) {
      const kp = kelpObstacles[i];
      if (Math.hypot(race.pos.x - kp.x, race.pos.z - kp.z) < kp.radius && race.wallHitCooldown <= 0) {
        race.wallHitCooldown = 0.85;
        race.stunTimer = phys.recoverSec * 0.55;
        race.speed *= 0.68;
        race.combo = 0;
        playComboBreakOrBumpSound(true);
        showScorePopup('해초 감속! 콤보 초기화');
      }
    }
    for (let i = 0; i < shipwreckPillars.length; i++) {
      const sp = shipwreckPillars[i];
      if (Math.hypot(race.pos.x - sp.pos.x, race.pos.z - sp.pos.z) < sp.radius && race.wallHitCooldown <= 0) {
        race.wallHitCooldown = 0.85;
        race.stunTimer = phys.recoverSec * 0.65;
        race.speed *= 0.62;
        race.combo = 0;
        playComboBreakOrBumpSound(true);
        showScorePopup('침몰선 선체 충돌!');
      }
    }
    for (let i = 0; i < jellyObstacles.length; i++) {
      const j = jellyObstacles[i];
      if (j.hitCooldown > 0) continue;
      if (race.pos.distanceTo(j.group.position) < j.radius + 0.7) {
        j.hitCooldown = 1.2;
        const push = race.pos.clone().sub(j.group.position).normalize();
        race.vel.x = push.x * 13.5;
        race.vel.z = push.z * 13.5;
        race.speed *= 0.58;
        race.stunTimer = phys.recoverSec;
        race.combo = 0;
        playComboBreakOrBumpSound(true);
        showScorePopup('해파리 탄성 충돌!');
      }
    }

    // 4구간 끝 상승 해류 돌고래 점프대!
    if (jumpRamp && !jumpRamp.triggered && !race.jumpState) {
      const hd = Math.hypot(race.pos.x - jumpRamp.pos.x, race.pos.z - jumpRamp.pos.z);
      if (hd < 3.8 && Math.abs(race.pos.y - jumpRamp.pos.y) < 4.5) {
        jumpRamp.triggered = true;
        race.jumpState = {
          elapsed: 0,
          duration: 1.58,
          startY: race.pos.y,
          apexY: 3.55,
          endY: -3.2,
          bladeUsed: false,
          bladeSuccess: false
        };
        playJumpBreachSound();
        spawnWaterRingSplash(jumpRamp.pos, 22, true);
        showScorePopup('돌고래 수면 도약!');
      }
    }

    // 별 아이템 연속 수집 판정!
    for (let i = 0; i < trackStars.length; i++) {
      const st = trackStars[i];
      if (st.taken) continue;
      const hitR = st.isBig ? 2.45 : 1.95;
      if (race.pos.distanceTo(st.pos) <= hitR) {
        st.taken = true;
        st.mesh.visible = false;
        race.starsCollected += 1;
        const mult = getComboMultiplier(race.combo);
        const addPts = Math.round((st.isBig ? 120 : 50) * mult);
        race.score += addPts;
        addBoosterGauge((st.isBig ? 16 : 8) * (mult >= 2.0 ? 1.2 : 1.0));
        playStarPickupSound(race.starsCollected);
        spawnStarSparkles(st.pos, st.isBig ? 14 : 8);
        showScorePopup(`별 획득 +${addPts}점`);
      }
    }

    // 물 원형 링(관문) 통과 · 완벽 중앙 통과 · 놓침 판정!
    while (race.nextGateIdx < TOTAL_GATES) {
      const gate = trackGates[race.nextGateIdx];
      const gPos = gate.group.position;
      const rel = race.pos.clone().sub(gPos);
      const forwardDot = rel.dot(gate.tan);
      const radialVec = rel.clone().addScaledVector(gate.tan, -forwardDot);
      const radialDist = radialVec.length();

      if (Math.abs(forwardDot) <= 2.55 && radialDist <= gate.radius + 0.65) {
        gate.passed = true;
        gate.swirlDisc.visible = false;
        gate.waterTorus.material.emissive.setHex(0x10b981);
        race.gatesPassed += 1;
        race.nextGateIdx += 1;

        race.combo += 1;
        if (race.combo > race.maxCombo) race.maxCombo = race.combo;
        const mult = getComboMultiplier(race.combo);

        const perfectRadius = gate.isFinish ? 2.2 : 1.28;
        if (radialDist <= perfectRadius) {
          // 완벽한 중앙 통과! (마이 돌핀 쇼 스타일 360도 스핀 묘기 + 완벽 보너스 + 물방울 대폭발!)
          const pts = Math.round(250 * mult);
          race.score += pts;
          race.ringSurgeTimer = 0.78;
          race.ringSurgeBonus = 5.4;
          race.spinTrickTimer = race.spinTrickDuration;
          addBoosterGauge(18);
          playRingSplashSound(race.combo, true);
          spawnWaterRingSplash(gPos, 32, true);
          spawnShockwaveBubbleRing(gPos, race.yaw, 0xfef08a, 1.28);
          if (riderDiver && typeof riderDiver.triggerHappy === 'function') {
            try { riderDiver.triggerHappy(1.1); } catch (e) {}
          }
          showScorePopup(`완벽 중앙 통과! +${pts}점`);
        } else {
          // 일반 물결 링 통과
          const pts = Math.round(100 * mult);
          race.score += pts;
          race.ringSurgeTimer = 0.52;
          race.ringSurgeBonus = 3.2;
          addBoosterGauge(8);
          playRingSplashSound(race.combo, false);
          spawnWaterRingSplash(gPos, 20, false);
          showScorePopup(`링 통과 +${pts}점`);
        }

        if (gate.isFinish) {
          triggerFinishCelebration(gPos);
          return;
        }
        break;
      } else if (forwardDot > 4.2) {
        if (gate.isFinish) {
          // 마지막 결승 대형 링 지점을 지났다면 완주 처리!
          triggerFinishCelebration(gPos);
          return;
        }
        // 일반 관문 놓침: 강제 되돌리기 없이 콤보 즉시 초기화!
        gate.missed = true;
        race.nextGateIdx += 1;
        if (race.combo > 0) {
          race.combo = 0;
          playComboBreakOrBumpSound(false);
          showScorePopup('관문 놓침 · 콤보 초기화');
        }
      } else {
        break;
      }
    }

    if (curU >= 0.978) {
      triggerFinishCelebration(race.pos);
      return;
    }

    // 물고기·다이버 메쉬 및 3D 부스터 회오리 갱신
    mountRig.position.copy(race.pos);
    mountRig.rotation.set(race.pitch, race.yaw, race.roll);

    const isBoostNow = race.boostTimer > 0 || race.bladeJetTimer > 0;
    const isFastTunnel = isBoostNow || inCurrentTunnel;

    if (boostVortexGroup) {
      boostVortexGroup.visible = isBoostNow && cameraMode === 'third';
      if (boostVortexGroup.visible) {
        const ud = boostVortexGroup.userData;
        ud.outerCone.rotation.z = elapsed * 14.0;
        ud.innerCone.rotation.z = -elapsed * 18.0;
        const pulse = 0.92 + Math.sin(elapsed * 28.0) * 0.12;
        boostVortexGroup.scale.set(pulse, pulse, 1.0 + Math.sin(elapsed * 22.0) * 0.14);
      }
    }

    if (boostStreamersGroup) {
      boostStreamersGroup.visible = isFastTunnel;
      if (isFastTunnel) {
        boostStreamersGroup.position.copy(race.pos);
        boostStreamersGroup.rotation.set(race.pitch, race.yaw, 0);
        for (let i = 0; i < boostStreamerItems.length; i++) {
          const st = boostStreamerItems[i];
          st.z += st.speed * dt;
          if (st.z > 6.5) st.z = -18.0;
          st.mesh.position.z = st.z;
        }
      }
    }

    if (isBoostNow) {
      race.shockRingAcc += dt;
      if (race.shockRingAcc >= 0.16) {
        race.shockRingAcc = 0;
        spawnShockwaveBubbleRing(race.pos, race.yaw, 0xfef08a, 1.05);
      }
    }

    if (fishMeshRoot && app && app.world && typeof app.world.animateCustomFishMesh === 'function') {
      const animSpd = isFastTunnel ? 2.55 : 1.55;
      app.world.animateCustomFishMesh(fishMeshRoot, elapsed, animSpd, null);
    }
    if (riderDiver && typeof riderDiver.update === 'function') {
      riderDiver.update(dt, {
        isMoving: true,
        isUnderwater: !race.jumpState || race.pos.y < 0,
        isSurface: false,
        isResting: false,
        speedRatio: clamp(race.speed / phys.maxSpeed, 0, 1),
        turnRoll: race.roll * 0.5,
        verticalPitch: race.pitch,
        swimStyle: 'dolphin',
        isRidingCreature: true,
        rideArchetype: 'custom_saddle',
        rideBoostRatio: isFastTunnel ? 1.0 : 0.0
      });
    }

    race.trailAcc += dt;
    const trailStep = isFastTunnel ? 0.038 : 0.075;
    if (race.trailAcc >= trailStep) {
      race.trailAcc = 0;
      spawnRoundWaterBubbles(race.pos, race.yaw, isFastTunnel ? 3 : (isCarving ? 2 : 1), isFastTunnel, isCarving);
    }

    if (ambientBubbles) {
      ambientBubbles.position.set(Math.floor(race.pos.x / 42) * 42, (elapsed * 0.9) % 4, Math.floor(race.pos.z / 42) * 42);
    }
    if (ambientSnow) {
      ambientSnow.position.set(Math.floor(race.pos.x / 46) * 46, 0, Math.floor(race.pos.z / 46) * 46);
    }

    const spdRatio = race.speed / Math.max(1, phys.maxSpeed);
    updateRushAudioLoop(spdRatio, Boolean(race.jumpState && race.pos.y > -0.2), isBoostNow, inCurrentTunnel);
    updateRaceHUD(isFastTunnel);
    updateCameraFollow(dt, inCurrentTunnel);
  }

  function updateRaceHUD(isFastTunnel) {
    if (!dom || !race) return;
    dom.timerEl.textContent = formatStopwatch(race.elapsedMs);
    dom.scoreEl.textContent = `${formatScore(race.score)}점`;

    if (race.combo >= 2) {
      const mult = getComboMultiplier(race.combo);
      dom.comboPill.textContent = `연속 ${race.combo} · ${mult.toFixed(1)}배`;
      dom.comboPill.classList.remove('hidden');
    } else {
      dom.comboPill.classList.add('hidden');
    }

    const fastRatio = clamp((race.speed - 20) / 16, 0, 1);
    dom.speedlines.classList.toggle('is-boosting', Boolean(isFastTunnel));
    if (!isFastTunnel) {
      dom.speedlines.style.opacity = (fastRatio * 0.50).toFixed(2);
    }

    updateBoostGaugeUI();
  }

  function updateBoostGaugeUI() {
    if (!dom || !race) return;
    const CIRC = 251.3;
    const bladeReady = Boolean(race.jumpState && isBladeDiveWindow(race.jumpState));
    const pct = Math.floor(race.gauge);
    const ready = pct >= 100 && race.boostTimer <= 0;
    const active = race.boostTimer > 0;

    dom.boostBtn.classList.toggle('is-blade-ready', bladeReady);
    dom.boostBtn.classList.toggle('is-ready', Boolean(ready && !bladeReady));
    dom.boostBtn.classList.toggle('is-active', Boolean(active && !bladeReady));

    if (bladeReady) {
      dom.boostMain.textContent = '칼날입수!';
      dom.boostSub.textContent = '지금 터치';
      if (dom.boostRingArc) dom.boostRingArc.style.strokeDashoffset = '0';
    } else if (active) {
      const remRatio = clamp(race.boostTimer / Math.max(0.5, race.phys.boostDuration), 0, 1);
      dom.boostMain.textContent = `${race.boostTimer.toFixed(1)}초`;
      dom.boostSub.textContent = '질주 중!';
      if (dom.boostRingArc) dom.boostRingArc.style.strokeDashoffset = (CIRC * (1 - remRatio)).toFixed(1);
    } else if (ready) {
      dom.boostMain.textContent = '부스터!';
      dom.boostSub.textContent = '터치 발동';
      if (dom.boostRingArc) dom.boostRingArc.style.strokeDashoffset = '0';
    } else {
      dom.boostMain.textContent = `${pct}%`;
      dom.boostSub.textContent = `별 ${race.starsCollected}개`;
      if (dom.boostRingArc) dom.boostRingArc.style.strokeDashoffset = (CIRC * (1 - pct / 100)).toFixed(1);
    }
  }

  function updateCameraFollow(dt, inCurrentTunnel = false) {
    if (!riderCamera) return;
    const THREE = window.THREE;
    const isPortraitMobile = window.innerHeight > window.innerWidth;

    if (phase === 'lobby' || phase === 'result' || !race) {
      const anchor = mountRig ? mountRig.position : new THREE.Vector3(0, -5.4, 5.2);
      if (!lobbyDragActive) {
        lobbyTurntableYaw += dt * 0.35;
      }
      if (mountRig) {
        mountRig.rotation.set(0.05, lobbyTurntableYaw, 0);
      }
      const camDist = isPortraitMobile ? 5.15 : 4.65;
      riderCamera.fov = isPortraitMobile ? 60 : 54;
      riderCamera.updateProjectionMatrix();
      riderCamera.position.set(anchor.x, anchor.y + (isPortraitMobile ? 0.95 : 1.05), anchor.z + camDist);
      const lookDownOffset = isPortraitMobile ? -1.35 : -0.75;
      riderCamera.lookAt(anchor.x, anchor.y + lookDownOffset, anchor.z);
      return;
    }

    if (phase === 'finish_cine') {
      // 결승선 통과 승리 측면 클로즈업 카메라 연출!
      const ang = race.yaw + Math.PI * 0.72;
      riderCamera.position.set(
        race.pos.x + Math.sin(ang) * 4.6,
        race.pos.y + 1.25,
        race.pos.z + Math.cos(ang) * 4.6
      );
      riderCamera.lookAt(race.pos.x, race.pos.y + 0.35, race.pos.z);
      return;
    }

    const baseFov = isPortraitMobile ? 73 : 63;
    const boostExtra = race.boostTimer > 0 ? 15 : (inCurrentTunnel ? 10 : (race.ringSurgeTimer > 0 ? 5 : 0));
    const targetFov = baseFov + boostExtra;
    if (Math.abs(riderCamera.fov - targetFov) > 0.1) {
      riderCamera.fov += (targetFov - riderCamera.fov) * Math.min(1, dt * 8.5);
      riderCamera.updateProjectionMatrix();
    }

    const sinY = Math.sin(race.yaw);
    const cosY = Math.cos(race.yaw);

    if (cameraMode === 'first') {
      riderCamera.position.set(race.pos.x + sinY * 0.22, race.pos.y + 0.88, race.pos.z + cosY * 0.22);
      const lookDist = 18.0;
      riderCamera.lookAt(
        race.pos.x + sinY * lookDist,
        race.pos.y + 0.52 - Math.sin(race.pitch) * lookDist * 0.72,
        race.pos.z + cosY * lookDist
      );
      riderCamera.rotation.z = race.roll * 0.32;
    } else {
      const distBack = isPortraitMobile ? 6.1 : 5.3;
      const liftUp = isPortraitMobile ? 2.10 : 1.85;
      const desiredCamPos = new THREE.Vector3(
        race.pos.x - sinY * distBack,
        race.pos.y + liftUp + Math.sin(race.pitch) * 1.6,
        race.pos.z - cosY * distBack
      );
      if (!race.camPosInit) {
        race.camPosInit = true;
        riderCamera.position.copy(desiredCamPos);
      } else {
        const followAlpha = 1 - Math.exp(-dt * 14.0);
        riderCamera.position.lerp(desiredCamPos, followAlpha);
      }
      const lookAhead = 8.5;
      const verticalBias = isPortraitMobile ? -0.55 : 0.30;
      riderCamera.lookAt(
        race.pos.x + sinY * lookAhead,
        race.pos.y + verticalBias - Math.sin(race.pitch) * 3.5,
        race.pos.z + cosY * lookAhead
      );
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

    if (boostVortexGroup) boostVortexGroup.visible = false;
    if (boostStreamersGroup) boostStreamersGroup.visible = false;
    dom.speedlines.classList.remove('is-boosting');
    dom.speedlines.style.opacity = '0';

    // 화려한 완주 물방울·황금 별꽃 축포 폭발!
    spawnWaterRingSplash(finishPos, 42, true);
    spawnStarSparkles(finishPos, 24);
    spawnShockwaveBubbleRing(finishPos, race.yaw, 0xfef08a, 1.85);
    showScorePopup('결승선 통과! 완주 성공!');
  }

  function openFinalResultCard() {
    if (!race) return;
    phase = 'result';
    lbCollapsed = false;
    syncRiderBgmForState();

    const finalMs = race.finalTimeMs || Math.round(race.elapsedMs);
    const finishedMode = race.mode;
    const finishedFish = race.fish;
    const stars = race.starsCollected;
    const maxCombo = race.maxCombo;
    const finalScore = race.score;
    const passedGates = Math.max(race.gatesPassed, Math.floor(TOTAL_GATES * 0.5));
    lbTab = finishedMode;

    positionMountForLobbyPreview();
    renderLeaderboardUI();

    dom.raceHud.classList.add('hidden');
    dom.camBtn.classList.add('hidden');
    dom.pauseBtn.classList.add('hidden');
    dom.exitBtn.classList.remove('hidden');

    const modeName = finishedMode === 'tuned' ? '성능전' : '기본전';
    dom.resBadge.textContent = `${modeName} 완주 성공!`;
    dom.resTime.textContent = formatTimeMs(finalMs);
    dom.resStars.textContent = `${stars} / ${totalStarCount}개`;
    dom.resCombo.textContent = `${maxCombo}연속`;
    dom.resScore.textContent = `${formatScore(finalScore)}점`;
    dom.resMeta.textContent = `단짝 물고기: ${finishedFish.name || '내 물고기'} · 순위를 집계하고 있어요...`;
    dom.resultBox.classList.remove('hidden');

    submitRaceRecord(finishedMode, finalMs, finishedFish, stars, passedGates).then(res => {
      if (!dom || phase !== 'result') return;
      if (res && res.ok) {
        const rankTxt = res.rank ? `현재 ${modeName} 전체 ${res.rank}위` : `${modeName} 기록 등록 완료`;
        const pbTxt = res.isNewPersonalBest
          ? '최고 기록 경신!'
          : `내 최고 기록: ${formatTimeMs(res.prevBestMs || finalMs)}`;
        if (res.enteredTop10) {
          dom.resBadge.textContent = `축하합니다! ${modeName} ${res.rank}위 달성!`;
        } else if (res.isNewPersonalBest) {
          dom.resBadge.textContent = `${modeName} 내 최고 기록 경신!`;
        }
        dom.resMeta.innerHTML = `함께 달린 단짝: <strong>${finishedFish.name || '내 물고기'}</strong><br/><strong>${rankTxt}</strong> (${pbTxt})`;
      } else {
        dom.resMeta.textContent = `함께 달린 단짝: ${finishedFish.name || '내 물고기'}`;
      }
    });
  }

  function syncRiderCameraProjection() {
    if (!riderCamera) return;
    riderCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    riderCamera.updateProjectionMatrix();
  }

  function updateFrame(dt, elapsed) {
    if (!isOpen || !app || !app.renderer || !riderScene || !riderCamera) return;
    checkRiderBgmRuntimeSync();

    animateGatesStarsAndJellies(elapsed, dt);

    if (phase === 'lobby' || phase === 'result') {
      if (mountRig && trackCurve) {
        const p0 = trackCurve.getPointAt(0.006);
        mountRig.position.set(p0.x, p0.y + 0.85 + Math.sin(elapsed * 2.1) * 0.14, p0.z + 5.2);
        if (fishMeshRoot && app.world && typeof app.world.animateCustomFishMesh === 'function') {
          app.world.animateCustomFishMesh(fishMeshRoot, elapsed, 1.2, null);
        }
        if (riderDiver && typeof riderDiver.update === 'function') {
          riderDiver.update(dt, {
            isMoving: true,
            isUnderwater: true,
            isSurface: false,
            isResting: false,
            speedRatio: 0.45,
            turnRoll: 0,
            verticalPitch: 0,
            swimStyle: 'dolphin',
            isRidingCreature: true,
            rideArchetype: 'custom_saddle',
            rideBoostRatio: 0
          });
        }
      }
      updateCameraFollow(dt);
    } else {
      updateRacePhysics(dt, elapsed);
    }

    updateEffectsAndParticles(dt, elapsed);
    app.renderer.render(riderScene, riderCamera);
  }

  window.Game.MulseomRider = {
    init(oceanAppInstance) {
      app = oceanAppInstance;
      ensureDOM();
      initialized = true;
    },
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
      if (isOpen && phase === 'lobby') {
        renderLobbyFishAndStats();
      }
    }
  };
})();
