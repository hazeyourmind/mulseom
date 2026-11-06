window.Game = window.Game || {};

window.Game.setSRGB = window.Game.setSRGB || function (tex) {
  const T = window.THREE;
  if (!T || !tex) return;
  // Three.js r152+ 색상 관리 활성 환경에서만 SRGBColorSpace 지정 (r149 legacyMode 이중 감마로 인한 뿌연 물빠짐 원천 차단!)
  if (T.SRGBColorSpace && !(T.ColorManagement && T.ColorManagement.legacyMode === true)) {
    tex.colorSpace = T.SRGBColorSpace;
  } else if (T.LinearEncoding !== undefined) {
    tex.encoding = T.LinearEncoding;
  }
};

// 눈이 편안하고 감성적인 소프트 내추럴 색감 보정 헬퍼 (과도한 원색·형광 채도를 차분하고 조화로운 수채화 톤으로 정돈)
(function () {
  const _softCache = new Map();
  window.Game.softenHex = window.Game.softenHex || function (hex, maxSat) {
    if (typeof hex !== 'string' || hex.charCodeAt(0) !== 35) return hex;
    const cap = typeof maxSat === 'number' ? maxSat : 0.60;
    const key = hex + '|' + cap;
    if (_softCache.has(key)) return _softCache.get(key);

    let clean = hex.slice(1);
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (clean.length !== 6) return hex;

    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return hex;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    let l = (max + min) * 0.5;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }

    if (s > cap) {
      s = cap + (s - cap) * 0.28;
    }
    if (l > 0.16 && l < 0.58) {
      l = l + (0.60 - l) * 0.14;
    }

    let ro, go, bo;
    if (s === 0) {
      ro = go = bo = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      ro = hue2rgb(p, q, h + 1 / 3);
      go = hue2rgb(p, q, h);
      bo = hue2rgb(p, q, h - 1 / 3);
    }

    const toHex = v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    const out = '#' + toHex(ro) + toHex(go) + toHex(bo);
    _softCache.set(key, out);
    return out;
  };
})();

// 사파리·모바일 브라우저에서 다수의 2D 캔버스 메모리 초과로 캐릭터·물고기가 검게 변하거나 버벅이는 현상을
// 원천 차단하기 위해, 앱 전체에서 단 하나의 공용 2D 캔버스만 재사용하는 헬퍼!
(function () {
  let sharedCanvas = null;
  let sharedCtx = null;

  window.Game.getShared2DCanvas = window.Game.getShared2DCanvas || function (width, height) {
    if (!sharedCanvas) {
      sharedCanvas = document.createElement('canvas');
      sharedCtx =
        sharedCanvas.getContext('2d', { willReadFrequently: true }) ||
        sharedCanvas.getContext('2d');
    }
    if (width && height) {
      if (sharedCanvas.width !== width) sharedCanvas.width = width;
      if (sharedCanvas.height !== height) sharedCanvas.height = height;
    }
    return { canvas: sharedCanvas, ctx: sharedCtx };
  };

  window.Game.createBakedTexture = window.Game.createBakedTexture || function (width, height, drawFn, opts) {
    opts = opts || {};
    const T = window.THREE;
    const shared = window.Game.getShared2DCanvas(width, height);
    const ctx = shared.ctx;
    if (ctx) {
      ctx.save();
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, width, height);
        drawFn(ctx, width, height);
      } catch (drawErr) {
        // 캔버스 그리기 예외 시 기본 상태 유지
      }
      ctx.restore();
    }

    let tex = null;
    const isPOT = (width & (width - 1)) === 0 && (height & (height - 1)) === 0;
    if (T.DataTexture && ctx && ctx.getImageData) {
      try {
        const imgData = ctx.getImageData(0, 0, width, height);
        const rawBytes = new Uint8Array(imgData.data.length);
        rawBytes.set(imgData.data);
        tex = T.RGBAFormat !== undefined && T.UnsignedByteType !== undefined
          ? new T.DataTexture(rawBytes, width, height, T.RGBAFormat, T.UnsignedByteType)
          : new T.DataTexture(rawBytes, width, height);
        tex.flipY = true;
        tex.magFilter = T.LinearFilter;
        tex.minFilter = (isPOT && T.LinearMipmapLinearFilter) ? T.LinearMipmapLinearFilter : T.LinearFilter;
        tex.generateMipmaps = Boolean(isPOT && T.LinearMipmapLinearFilter);
        tex.anisotropy = opts.anisotropy || 4;
      } catch (e) {
        tex = null;
      }
    }

    if (!tex) {
      const fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.width = width;
      fallbackCanvas.height = height;
      const fCtx = fallbackCanvas.getContext('2d');
      fCtx.drawImage(shared.canvas, 0, 0);
      tex = new T.CanvasTexture(fallbackCanvas);
    }

    if (opts.repeat && T.RepeatWrapping) {
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
    }
    if (opts.isSRGB !== false) {
      window.Game.setSRGB(tex);
    }
    tex.needsUpdate = true;
    return tex;
  };
})();

const SOUND_MIX_STORAGE_KEY = 'mulmeong_sound_mix_v2';

const SOUND_PRESETS = {
  auto: {
    label: '🌊 공간 자동',
    autoEnv: true,
    levels: { deepWater: 0.66, bubbles: 0.40, waves: 0.45, singingBowl: 0.0, whaleSong: 0.42, spotTheme: 0.68 }
  },
  sleep: {
    label: '🌙 수면·꿀잠',
    autoEnv: false,
    levels: { deepWater: 0.70, bubbles: 0.14, waves: 0.34, singingBowl: 0.0, whaleSong: 0.46, spotTheme: 0.45 }
  },
  focus: {
    label: '📖 집중·공부',
    autoEnv: false,
    levels: { deepWater: 0.60, bubbles: 0.20, waves: 0.36, singingBowl: 0.0, whaleSong: 0.18, spotTheme: 0.48 }
  },
  meditate: {
    label: '🧘 깊은 물멍',
    autoEnv: false,
    levels: { deepWater: 0.68, bubbles: 0.30, waves: 0.32, singingBowl: 0.0, whaleSong: 0.56, spotTheme: 0.72 }
  }
};

// ============================================================================
// 3D 공간 치유 ASMR & 명상 사운드 엔진
// - 섬(land): 바람/백색소음 제로! 순수 해변 파도 물결 + 고운 모래 발자국 사각거림
// - 수면(surface): 잔잔하고 맑은 수면 물결 호흡
// - 바닷속(underwater): 포근하게 감싸는 벨벳 심해 해류 + 4대 비밀명소 신비 힐링 음악
// ============================================================================
class OceanSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.userMuted = false;
    this.isLoadingScreenMode = false;
    this.loadingTargetGain = 0.38;
    this._unlockBound = false;
    this._autoGestureBound = false;
    this._lifecycleBound = false;
    this._playedWelcomeSurf = false;
    this.isUnderwater = false;
    this.waterMode = 'land'; // 'land' | 'surface' | 'underwater'
    this.depthRatio = 0;
    this.isMovingActivity = false;
    this.currentSpotId = null;

    this.masterGain = null;
    this._masterConnected = false;
    this._busesConnected = false;
    this._isBackgrounded = false;
    this._isBackgroundSuspended = false;
    this._needsHardwareRestore = false;
    this._needsTouchRebuild = false;
    this._rebuildingCtx = false;
    this._lastGestureRebuildAt = 0;
    this._ctxCreatedAtMs = 0;
    this._ctxInitialTime = 0;
    this._bgCloseTimer = null;
    this._html5UnlockAudio = null;
    this._getWaterModeFn = null;
    this._onUnlockFn = null;
    this._activeSources = new Set();
    this._feedbackGainNodes = [];
    this._loopSources = [];
    this.deepWaterBus = null;
    this.wavesBus = null;
    this.breezeBus = null;
    this.surfaceLapBus = null;
    this.bubblesBus = null;
    this.bowlBus = null;
    this.whaleBus = null;
    this.whaleEchoInput = null;
    this.meditationReverbInput = null;
    this.meditationReverbWet = null;
    this.hotSpringSpatialGain = null;
    this.hotSpringPanner = null;
    this._lastHotSpringUpdateMs = 0;
    this.shorePanners = [];
    this.sfxBus = null;

    this.noiseBuffer = null;
    this.velvetBuffer = null;
    this.waterBuffer = null;
    this.gentleWaveClips = [];
    this.sandStepClips = [];
    this._sandStepVariant = 0;
    this._lastSandStepAt = 0;
    this._lastShoreWaveAt = 0;

    this.shoreWaveTimer = null;
    this.shoreWaveCycleIdx = 0;
    this.bubbleTimer = null;
    this.surfaceLapTimer = null;
    this.bowlTimer = null;
    this.whaleTimer = null;
    this.caveDropTimer = null;
    this.spotThemeTimer = null;
    this.spotThemeBus = null;
    this.spotThemeStep = 0;
    this.spotThemeNoteCount = 0;
    this.activeSpotThemeId = null;
    this.lastWhalePreviewTime = 0;
    this.lastBubblePreviewTime = 0;

    this.hotSpringPos = { x: 26.0, y: -5.5, z: 27.0 };
    this.listenerPos = { x: 0, y: 2, z: 10 };

    this.presetId = 'auto';
    this.autoEnv = true;
    this.levels = Object.assign({}, SOUND_PRESETS.auto.levels);
    this._bindLifecycleListeners();
    this._bindUnlockListeners();
  }

  loadAccountMix(savedMix) {
    if (!savedMix || typeof savedMix !== 'object') {
      this.presetId = 'auto';
      this.autoEnv = true;
      this.levels = Object.assign({}, SOUND_PRESETS.auto.levels);
      if (this.ctx) this._applyMixGains(0.25);
      return;
    }
    if (savedMix.levels) {
      Object.keys(this.levels).forEach(k => {
        if (typeof savedMix.levels[k] === 'number' && Number.isFinite(savedMix.levels[k])) {
          this.levels[k] = Math.max(0, Math.min(1, savedMix.levels[k]));
        }
      });
    }
    this.levels.singingBowl = 0.0;
    if (typeof savedMix.autoEnv === 'boolean') this.autoEnv = savedMix.autoEnv;
    if (savedMix.presetId) this.presetId = savedMix.presetId;
    if (this.ctx) this._applyMixGains(0.25);
  }

  exportAccountMix() {
    return {
      presetId: this.presetId,
      autoEnv: this.autoEnv,
      levels: Object.assign({}, this.levels)
    };
  }

  _saveMix() {
    if (window.oceanApp && typeof window.oceanApp._saveUserProfile === 'function' && window.oceanApp.isLoggedInAccount && window.oceanApp.isLoggedInAccount()) {
      window.oceanApp._saveUserProfile();
    }
  }

  // 모바일(iOS Safari · 카카오톡 인앱 브라우저 WKWebView)에서 화면 잠금 해제 후
  // CoreAudio 하드웨어 출력 세션을 즉각 깨우는 초소형 무음 WAV HTML5 오디오 펄스
  _playHtml5SilentUnlock() {
    if (typeof window === 'undefined' || typeof document === 'undefined' || this.userMuted) return;
    try {
      if (!this._html5UnlockAudio) {
        const a = document.createElement('audio');
        a.setAttribute('playsinline', '');
        a.setAttribute('webkit-playsinline', '');
        a.preload = 'auto';
        a.loop = false;
        a.volume = 0.01;
        // 8000Hz 16-bit mono 32샘플(4ms) 완전 무음(0) WAV 데이터 URI
        a.src = 'data:audio/wav;base64,UklGRmQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
        this._html5UnlockAudio = a;
      }
      const p = this._html5UnlockAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {}
  }

  _reconnectMasterGain() {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    if (!this._masterConnected) {
      try {
        this.masterGain.connect(this.ctx.destination);
        this._masterConnected = true;
      } catch (e) {}
    }
    if (!this._busesConnected) {
      try {
        if (this.immersionFilter) this.immersionFilter.connect(this.masterGain);
        if (this.spotThemeFilter) this.spotThemeFilter.connect(this.masterGain);
        if (this.meditationReverbWet) this.meditationReverbWet.connect(this.masterGain);
        [
          this.deepWaterBus,
          this.bubblesBus,
          this.bowlBus,
          this.whaleBus,
          this.sfxBus
        ].forEach(bus => {
          if (bus) bus.connect(this.masterGain);
        });
        this._busesConnected = true;
      } catch (e) {}
    }
  }

  _playSilentUnlockPulse() {
    if (!this.ctx || this.ctx.state === 'closed') return;
    try {
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch (e) {}
  }

  // 주의: iOS Safari 및 카카오톡 인앱 브라우저(WKWebView)에서는 반드시 사용자 터치 이벤트 핸들러의
  // 동기(Synchronous) 콜스택 안에서만 new AudioContext()와 src.start()가 실행되어야 하드웨어 잠금이 풀립니다!
  // (절대 setTimeout 안에서 호출하지 않으며, 사전 캐싱된 Float32Array 버퍼를 사용해 0.3ms 만에 즉시 재생성합니다.)
  _rebuildAudioContextFromGesture(fromUserGesture = true) {
    if (this._rebuildingCtx || this.userMuted) return;
    this._rebuildingCtx = true;
    if (this._bgCloseTimer) {
      clearTimeout(this._bgCloseTimer);
      this._bgCloseTimer = null;
    }
    const savedSpot = this.currentSpotId;
    const curModeFromApp = typeof this._getWaterModeFn === 'function' ? this._getWaterModeFn() : null;
    const savedMode = curModeFromApp || this.waterMode || 'land';
    const savedDepth = this.depthRatio || 0;
    const savedLoading = Boolean(this.isLoadingScreenMode);
    const oldCtx = this.ctx;

    try {
      if (this._activeSources && this._activeSources.size > 0) {
        this._activeSources.forEach(src => {
          try { src.stop(0); } catch (e) {}
          try { src.disconnect(); } catch (e) {}
        });
        this._activeSources.clear();
      }
      if (Array.isArray(this._loopSources)) {
        this._loopSources.forEach(src => {
          try { src.stop(0); } catch (e) {}
          try { src.disconnect(); } catch (e) {}
        });
      }
      if (this.masterGain) {
        try { this.masterGain.disconnect(); } catch (e) {}
      }
      if (oldCtx && oldCtx.state !== 'closed' && typeof oldCtx.close === 'function') {
        const p = oldCtx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) {}

    this.ctx = null;
    this.masterGain = null;
    this._masterConnected = false;
    this._busesConnected = false;
    this._feedbackGainNodes = [];
    this._loopSources = [];
    this.currentSpotId = null;
    this.waterMode = savedMode;
    this.isUnderwater = savedMode === 'underwater';
    this.depthRatio = savedDepth;

    this.init({ forLoading: savedLoading, fromUserGesture });
    if (fromUserGesture) {
      this._playSilentUnlockPulse();
      this._playHtml5SilentUnlock();
    }
    if (this.ctx) {
      if (this.ctx.state !== 'running' && typeof this.ctx.resume === 'function') {
        try {
          const rp = this.ctx.resume();
          if (rp && typeof rp.catch === 'function') rp.catch(() => {});
        } catch (e) {}
      }
      this._reconnectMasterGain();
      const now = this.ctx.currentTime || 0;
      const destGain = savedLoading ? this.loadingTargetGain : 0.82;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0.0001, now);
        this.masterGain.gain.linearRampToValueAtTime(destGain, now + 0.18);
      }
      this.setWaterMode(savedMode, savedDepth);
      if (savedSpot) {
        this.setSecretSpotAudio(savedSpot);
      }
      this._ensureAmbientTimersRunning(true);
      if (!savedLoading && (savedMode === 'land' || savedMode === 'surface')) {
        this._lastShoreWaveAt = 0;
        this._scheduleNaturalShoreWaves(true);
      }
    }
    if (fromUserGesture) {
      this._needsHardwareRestore = false;
      this._needsTouchRebuild = false;
      this._lastGestureRebuildAt = Date.now();
    }
    this._rebuildingCtx = false;
  }

  _safeResume(fromUserGesture = false) {
    if (this._isBackgroundSuspended || this._isBackgrounded || this.userMuted) return;
    if (!this.ctx || this.ctx.state === 'closed' || this.ctx.state === 'interrupted') {
      if (fromUserGesture) {
        this._rebuildAudioContextFromGesture(true);
      } else {
        this._needsHardwareRestore = true;
        this._needsTouchRebuild = true;
      }
      return;
    }

    if (fromUserGesture && (this._needsTouchRebuild || this._needsHardwareRestore)) {
      this._rebuildAudioContextFromGesture(true);
      return;
    }

    this._reconnectMasterGain();
    if (fromUserGesture) {
      this._playSilentUnlockPulse();
      this._playHtml5SilentUnlock();
    }

    const applyRunningRestore = () => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.enabled || this.userMuted || this._isBackgroundSuspended || this._isBackgrounded || !this.masterGain) return;
      this._reconnectMasterGain();
      const now = this.ctx.currentTime;
      const destGain = this.isLoadingScreenMode ? this.loadingTargetGain : 0.82;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), now);
      this.masterGain.gain.linearRampToValueAtTime(destGain, now + 0.22);
      this._applyMixGains(0.22);
      this._ensureAmbientTimersRunning(true);
    };

    if (this.ctx.state === 'running') {
      if (fromUserGesture) {
        this._needsHardwareRestore = false;
        this._needsTouchRebuild = false;
      }
      applyRunningRestore();
    } else if (typeof this.ctx.resume === 'function') {
      try {
        const p = this.ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (fromUserGesture) {
              this._needsHardwareRestore = false;
              this._needsTouchRebuild = false;
            }
            applyRunningRestore();
          }).catch(() => {
            this._needsHardwareRestore = true;
            this._needsTouchRebuild = true;
          });
        }
      } catch (e) {
        this._needsHardwareRestore = true;
        this._needsTouchRebuild = true;
      }
    }
  }

  // 모바일 화면 잠금(전원 버튼) 순간 '삑' 노이즈 원천 차단:
  // 1) 모든 활성 오실레이터·버퍼 소스를 즉시 정지(stop) 및 분리(disconnect)하고,
  // 2) 상위 오디오 버스들을 masterGain에서 즉시 끊은 뒤,
  // 3) masterGain(gain=0.0, 입력 0개)은 ctx.destination에 연결된 상태로 유지하여
  //    iOS CoreAudio 하드웨어 DMA 링버퍼에 순수 0.0(무음) 샘플을 강제로 덮어써서 버퍼 반복 링잉('삑' 소리)을 100% 제거합니다!
  _suspendForBackground() {
    this._isBackgroundSuspended = true;
    this._isBackgrounded = true;
    this._needsHardwareRestore = true;
    this._needsTouchRebuild = true;
    if (this.shoreWaveTimer) {
      clearTimeout(this.shoreWaveTimer);
      this.shoreWaveTimer = null;
    }
    if (this.bubbleTimer) {
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    if (this.surfaceLapTimer) {
      clearTimeout(this.surfaceLapTimer);
      this.surfaceLapTimer = null;
    }
    if (this.whaleTimer) {
      clearTimeout(this.whaleTimer);
      this.whaleTimer = null;
    }
    if (this.spotThemeTimer) {
      clearTimeout(this.spotThemeTimer);
      this.spotThemeTimer = null;
    }
    if (this.caveDropTimer) {
      clearTimeout(this.caveDropTimer);
      this.caveDropTimer = null;
    }
    if (this._html5UnlockAudio) {
      try { this._html5UnlockAudio.pause(); } catch (e) {}
    }
    if (!this.ctx || this.ctx.state === 'closed') return;
    try {
      if (this._activeSources && this._activeSources.size > 0) {
        this._activeSources.forEach(src => {
          try { src.stop(0); } catch (e) {}
          try { src.disconnect(); } catch (e) {}
        });
        this._activeSources.clear();
      }
      if (Array.isArray(this._loopSources)) {
        this._loopSources.forEach(src => {
          try { src.stop(0); } catch (e) {}
          try { src.disconnect(); } catch (e) {}
        });
        this._loopSources = [];
      }
      [
        this.deepWaterBus,
        this.wavesBus,
        this.breezeBus,
        this.surfaceLapBus,
        this.bubblesBus,
        this.bowlBus,
        this.whaleBus,
        this.sfxBus,
        this.immersionFilter,
        this.spotThemeFilter,
        this.meditationReverbWet
      ].forEach(node => {
        if (node) {
          try { node.disconnect(); } catch (e) {}
        }
      });
      this._busesConnected = false;

      if (this.masterGain) {
        const now = this.ctx.currentTime || 0;
        try {
          this.masterGain.gain.cancelScheduledValues(0);
          this.masterGain.gain.setValueAtTime(0.0, now);
          this.masterGain.gain.value = 0.0;
        } catch (e) {}
      }

      const ctxToClose = this.ctx;
      if (this._bgCloseTimer) clearTimeout(this._bgCloseTimer);
      this._bgCloseTimer = setTimeout(() => {
        this._bgCloseTimer = null;
        if (!this._isBackgrounded || !ctxToClose) return;
        try {
          if (this.masterGain && ctxToClose === this.ctx) {
            try { this.masterGain.disconnect(); } catch (e) {}
            this._masterConnected = false;
          }
          if (ctxToClose.state !== 'closed' && typeof ctxToClose.close === 'function') {
            const p = ctxToClose.close();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
          if (this.ctx === ctxToClose) {
            this.ctx = null;
            this.masterGain = null;
          }
        } catch (e) {}
      }, 45);
    } catch (e) {
      // 백그라운드 전환 중 예외 무시
    }
  }

  _restoreFromBackground(fromUserGesture = false) {
    if (this._bgCloseTimer) {
      clearTimeout(this._bgCloseTimer);
      this._bgCloseTimer = null;
    }
    this._isBackgroundSuspended = false;
    this._isBackgrounded = false;
    if (this.userMuted || !this.enabled) return;

    // 사용자 터치 제스처로부터의 복구라면 즉시 동기적으로 새 AudioContext를 재구축하여 100% 소리 복구 보장
    if (fromUserGesture) {
      this._rebuildAudioContextFromGesture(true);
      return;
    }

    // 화면만 켜진 상태(비제스처 visibilitychange/focus)에서는 _needsTouchRebuild 플래그를 반드시 유지하되,
    // 자동 재개가 허용되는 환경을 위해 캐시 기반 복원도 함께 시도합니다.
    this._needsHardwareRestore = true;
    this._needsTouchRebuild = true;
    this._rebuildAudioContextFromGesture(false);
  }

  _ensureAmbientTimersRunning(justRestored = false) {
    if (this._isBackgroundSuspended || this._isBackgrounded || !this.ctx || !this.enabled || this.userMuted) return;
    if (!this.shoreWaveTimer) {
      if (justRestored && (this.waterMode === 'land' || this.waterMode === 'surface')) {
        this._lastShoreWaveAt = 0;
        this._scheduleNaturalShoreWaves(true);
      } else {
        this._scheduleNaturalShoreWaves();
      }
    }
    if (!this.bubbleTimer) this._scheduleDeepBubbles();
    if (!this.surfaceLapTimer) this._scheduleSurfaceLapping();
    if (!this.whaleTimer) this._scheduleWhaleSong();
    if (this.currentSpotId && !this.spotThemeTimer) {
      const spotToRestore = this.currentSpotId;
      this.currentSpotId = null;
      this.setSecretSpotAudio(spotToRestore);
    }
  }

  _bindLifecycleListeners() {
    if (this._lifecycleBound || typeof window === 'undefined') return;
    this._lifecycleBound = true;

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || document.visibilityState === 'hidden') {
          this._suspendForBackground();
        } else {
          this._restoreFromBackground(false);
        }
      }, { capture: true });
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', () => this._suspendForBackground(), { capture: true });
      window.addEventListener('freeze', () => this._suspendForBackground(), { capture: true });
      window.addEventListener('pageshow', () => this._restoreFromBackground(false), { capture: true });
      // iPhone 전원(잠금) 버튼 클릭 시 visibilitychange보다 약 30~60ms 먼저 발생하는 window blur에서 즉시 무음 처리!
      // 단, 안드로이드(갤럭시)에서 입력창 터치로 가상 키보드(IME)가 올라올 때 발생하는 window blur는 화면 잠금이 아니므로 무시해 한글 조합 끊김을 방지합니다.
      window.addEventListener('blur', (e) => {
        if (e && e.target && e.target !== window) return;
        if (typeof document !== 'undefined' && !document.hidden && document.visibilityState !== 'hidden') {
          const ae = document.activeElement;
          const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
          if (tag === 'INPUT' || tag === 'TEXTAREA') return;
          const shellWriteModal = document.getElementById('shell-write-modal');
          if (shellWriteModal && !shellWriteModal.classList.contains('hidden')) return;
        }
        this._suspendForBackground();
      }, { capture: true });
      window.addEventListener('focus', (e) => {
        if (e && e.target && e.target !== window) return;
        if (!this._isBackgrounded && !this._isBackgroundSuspended) return;
        if (typeof document === 'undefined' || !document.hidden) {
          this._restoreFromBackground(false);
        }
      }, { capture: true });
    }
  }

  _handleUserGesture(evt) {
    // 입력창(조개편지·별명 등) 터치·타이핑 중에는 오디오 컨텍스트 재구축이나 무음 펄스를 실행하지 않아 모바일 한글 IME 조합을 100% 보호!
    if (evt && evt.target) {
      const tTag = evt.target.tagName ? evt.target.tagName.toUpperCase() : '';
      if (tTag === 'INPUT' || tTag === 'TEXTAREA') return;
      if (typeof evt.target.closest === 'function' && evt.target.closest('#shell-write-modal')) return;
    }
    // iOS Safari · WKWebView에서 터치 시 pointerdown은 UserGestureIndicator 토큰이 없을 수 있으므로,
    // 터치 입력의 pointerdown/pointerup은 건너뛰고 직후 발생하는 네이티브 touchstart/touchend/click에서 동기 처리!
    if (evt && (evt.type === 'pointerdown' || evt.type === 'pointerup') && evt.pointerType === 'touch') {
      return;
    }
    if (this._bgCloseTimer) {
      clearTimeout(this._bgCloseTimer);
      this._bgCloseTimer = null;
    }
    this._isBackgroundSuspended = false;
    this._isBackgrounded = false;
    if (this.userMuted) return;

    const wasReady = Boolean(
      this.ctx &&
      this.ctx.state === 'running' &&
      this.enabled &&
      this._masterConnected &&
      this._busesConnected &&
      !this._needsTouchRebuild &&
      !this._needsHardwareRestore
    );

    const nowMs = Date.now();
    const isEndGesture = Boolean(evt && (evt.type === 'touchend' || evt.type === 'click' || evt.type === 'mouseup' || evt.type === 'pointerup'));
    const clockFrozen = Boolean(
      this.ctx &&
      this.ctx.state === 'running' &&
      this._ctxCreatedAtMs > 0 &&
      (nowMs - this._ctxCreatedAtMs > 280) &&
      Math.abs((this.ctx.currentTime || 0) - (this._ctxInitialTime || 0)) < 0.001
    );

    const needsSyncRebuild =
      !this.ctx ||
      this.ctx.state === 'closed' ||
      this.ctx.state === 'interrupted' ||
      this._needsTouchRebuild ||
      this._needsHardwareRestore ||
      !this._busesConnected ||
      clockFrozen ||
      (isEndGesture && this.ctx.state !== 'running');

    if (needsSyncRebuild) {
      if (nowMs - (this._lastGestureRebuildAt || 0) >= 60 || !this.ctx || this.ctx.state !== 'running') {
        this.enabled = true;
        this._rebuildAudioContextFromGesture(true);
      }
    } else {
      if (!this.enabled) {
        this.enabled = true;
      }
      this._reconnectMasterGain();
      if (this.ctx.state !== 'running') {
        this._playSilentUnlockPulse();
        this._safeResume(true);
      } else if (this.masterGain && this.masterGain.gain.value < 0.15) {
        const now = this.ctx.currentTime;
        const destGain = this.isLoadingScreenMode ? this.loadingTargetGain : 0.82;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), now);
        this.masterGain.gain.linearRampToValueAtTime(destGain, now + 0.22);
        this._applyMixGains(0.22);
      }
      this._ensureAmbientTimersRunning(false);
    }

    if (!this.isLoadingScreenMode && this.waterMode === 'land' && !this._playedWelcomeSurf) {
      this._playedWelcomeSurf = true;
      this.playShoreWaveWelcome();
    }
    if (!wasReady && typeof this._onUnlockFn === 'function') {
      this._onUnlockFn();
    }
  }

  armAutoStartOnGesture(getWaterModeFn, onUnlockFn) {
    if (typeof getWaterModeFn === 'function') this._getWaterModeFn = getWaterModeFn;
    if (typeof onUnlockFn === 'function') this._onUnlockFn = onUnlockFn;
    this._bindLifecycleListeners();
    this._bindUnlockListeners();
  }

  playShoreWaveWelcome() {
    if (!this.ctx || this.userMuted || !this.wavesBus) return;
    if (Date.now() - (this._lastShoreWaveAt || 0) < 2200) return;
    this._triggerOrganicShoreWave({
      pan: 0.0,
      strength: 0.54,
      worldPos: null
    });
  }

  _bindUnlockListeners() {
    this._bindLifecycleListeners();
    if (this._unlockBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    this._unlockBound = true;
    const onGesture = (evt) => this._handleUserGesture(evt);
    const gestureEvents = ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'];
    gestureEvents.forEach(evt => {
      window.addEventListener(evt, onGesture, { capture: true, passive: true });
    });
  }

  startLoadingWaves() {
    if (this.userMuted) return false;
    this.isLoadingScreenMode = true;
    this.waterMode = 'land';
    this.isUnderwater = false;
    if (!this.ctx) {
      this.init({ forLoading: true });
    } else {
      this._safeResume();
      this.enabled = true;
      if (this.masterGain && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), now);
        this.masterGain.gain.linearRampToValueAtTime(this.loadingTargetGain, now + 0.75);
      }
      this._applyMixGains(0.5);
    }
    return Boolean(this.ctx && this.enabled);
  }

  transitionFromLoadingToGame(mode = 'land', depthRatio = 0) {
    const wasLoading = Boolean(this.isLoadingScreenMode);
    this.isLoadingScreenMode = false;
    this.waterMode = mode || 'land';
    this.isUnderwater = this.waterMode === 'underwater';
    this.depthRatio = Math.max(0, Math.min(1, depthRatio));

    if (this.userMuted) return false;
    if (!this.ctx) {
      this.init({ forLoading: false });
    } else if (!this.enabled) {
      this.enabled = true;
    }

    this._safeResume();
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (this.masterGain && this.ctx) {
      const curGain = Math.max(0.0001, this.masterGain.gain.value || this.loadingTargetGain);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(curGain, now);
      this.masterGain.gain.linearRampToValueAtTime(0.84, now + (wasLoading ? 1.15 : 0.45));
    }
    if (this.immersionFilter && this.ctx) {
      const targetFreq = this.isUnderwater ? 680 : 8000;
      const curFreq = Math.max(120, Math.min(8000, this.immersionFilter.frequency.value || targetFreq));
      this.immersionFilter.frequency.cancelScheduledValues(now);
      this.immersionFilter.frequency.setValueAtTime(curFreq, now);
      this.immersionFilter.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.55);
    }
    this._applyMixGains(wasLoading ? 0.95 : 0.45);
    if (this.waterMode === 'land' && !this._playedWelcomeSurf && this.ctx && this.ctx.state === 'running') {
      this._playedWelcomeSurf = true;
      this.playShoreWaveWelcome();
    }
    return true;
  }

  ensureReady() {
    if (this.userMuted) return false;
    if (!this.ctx || this.ctx.state === 'closed' || this.ctx.state === 'interrupted') {
      this._rebuildAudioContextFromGesture(true);
    } else if (this.ctx.state !== 'running' || this._needsHardwareRestore || this._needsTouchRebuild || !this._masterConnected || !this._busesConnected) {
      this._safeResume(true);
    }
    return Boolean(this.ctx && this.enabled);
  }

  _getCachedAudioBuffer(cacheKey) {
    if (!this.ctx) return null;
    const cache = OceanSoundEngine._sharedBufferCache || (OceanSoundEngine._sharedBufferCache = new Map());
    const entry = cache.get(cacheKey);
    if (!entry || entry.sampleRate !== this.ctx.sampleRate) return null;
    try {
      const buf = this.ctx.createBuffer(entry.channels.length, entry.length, entry.sampleRate);
      for (let ch = 0; ch < entry.channels.length; ch++) {
        buf.getChannelData(ch).set(entry.channels[ch]);
      }
      return buf;
    } catch (e) {
      return null;
    }
  }

  _saveCachedAudioBuffer(cacheKey, buf) {
    if (!buf) return buf;
    try {
      const cache = OceanSoundEngine._sharedBufferCache || (OceanSoundEngine._sharedBufferCache = new Map());
      const channels = [];
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const copy = new Float32Array(buf.length);
        copy.set(buf.getChannelData(ch));
        channels.push(copy);
      }
      cache.set(cacheKey, {
        sampleRate: buf.sampleRate,
        length: buf.length,
        channels
      });
    } catch (e) {}
    return buf;
  }

  // 이음새 클릭·쿵 소리가 전혀 없는 12초 코사인 크로스페이드 벨벳 핑크 노이즈 생성
  _createSeamlessPinkBuffer(seconds = 12, seedOffset = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `pink|${sampleRate}|${seconds}|${seedOffset}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const len = Math.floor(sampleRate * seconds);
    const fadeLen = Math.floor(sampleRate * 1.5);
    const totalRaw = len + fadeLen;
    const buf = this.ctx.createBuffer(2, len, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(totalRaw);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0;
      let dc = 0;
      for (let i = 0; i < totalRaw; i++) {
        const white = (Math.random() * 2 - 1) * (1 - ((ch + seedOffset) * 0.01));
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        const pink = (b0 + b1 + b2 + b3 + b4 + white * 0.18) * 0.045;
        dc = 0.9995 * dc + 0.0005 * pink;
        raw[i] = pink - dc;
      }

      const out = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fadeLen) {
          const t = i / fadeLen;
          const wIn = 0.5 - 0.5 * Math.cos(t * Math.PI);
          const wTail = 1.0 - wIn;
          out[i] = raw[i] * wIn + raw[len + i] * wTail;
        } else {
          out[i] = raw[i];
        }
      }
    }
    return this._saveCachedAudioBuffer(cacheKey, buf);
  }

  // [백색소음] Deep Underwater Ambience 방향의 깊고 평화로운 수중 하이드로폰(수중 청음기) 저주파 해류 음향 합성:
  // 350Hz 이상의 바람 히스·치찰음을 4차 저역통과 필터(-24dB/oct)로 완벽히 걷어내고,
  // 48Hz~225Hz 대역에서 깊고 따뜻하게 일렁이는 수압 파동(Hydrophone Swell)과 먹먹하고 묵직한 심해 물결 울림을 심리스 루프로 합성합니다.
  _createWarmOceanWaterBuffer(seconds = 12, seedOffset = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `water|${sampleRate}|${seconds}|${seedOffset}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const len = Math.floor(sampleRate * seconds);
    const fadeLen = Math.floor(sampleRate * 2.0);
    const totalRaw = len + fadeLen;
    const buf = this.ctx.createBuffer(2, len, sampleRate);
    const rawCh = [new Float32Array(totalRaw), new Float32Array(totalRaw)];

    const twoPiOverSr = (2 * Math.PI) / sampleRate;
    // 1) 바람 히스(300Hz+)가 전혀 없는 48Hz~215Hz 4단 저역통과 수중 해류 및 자연스러운 수압 일렁임
    const lpCutA = 1.0 - Math.exp(-twoPiOverSr * 168);
    const lpCutB = 1.0 - Math.exp(-twoPiOverSr * 215);
    const hpCut = 1.0 - Math.exp(-twoPiOverSr * 46);

    for (let ch = 0; ch < 2; ch++) {
      const raw = rawCh[ch];
      let lp1 = 0, lp2 = 0, lp3 = 0, lp4 = 0, hp1 = 0, hp2 = 0;
      let swellPh1 = seedOffset * 1.3 + ch * 1.45;
      let swellPh2 = ch * 0.92 + 0.4;
      let swellPh3 = ch * 2.1 + 1.1;
      const dPh1 = twoPiOverSr * 0.19;
      const dPh2 = twoPiOverSr * 0.47;
      const dPh3 = twoPiOverSr * 0.83;
      let rng = (0x6d2b79f5 ^ ((seedOffset + 1) * 6151 + ch * 4099)) >>> 0;

      for (let i = 0; i < totalRaw; i++) {
        swellPh1 += dPh1;
        swellPh2 += dPh2;
        swellPh3 += dPh3;
        rng ^= rng << 13;
        rng ^= rng >>> 17;
        rng ^= rng << 5;
        const w = ((rng >>> 0) / 2147483648.0) - 1.0;

        // 4-Pole Cascaded Lowpass (~175Hz 중심) + 2-Pole Highpass (46Hz 이하 초저역 럼블 정리)
        lp1 += lpCutA * (w - lp1);
        lp2 += lpCutA * (lp1 - lp2);
        lp3 += lpCutB * (lp2 - lp3);
        lp4 += lpCutB * (lp3 - lp4);

        hp1 += hpCut * (lp4 - hp1);
        const sub1 = lp4 - hp1;
        hp2 += hpCut * (sub1 - hp2);
        const deepCurrent = sub1 - hp2;

        // 하이드로폰 특유의 유려하고 깊은 물결 수압 호흡(0.19Hz ~ 0.83Hz 다중 파동)
        const waveEnv =
          0.62 +
          0.22 * Math.sin(swellPh1 + 0.55 * Math.sin(swellPh2)) +
          0.11 * Math.cos(swellPh2 * 1.3 - 0.4 * Math.sin(swellPh3)) +
          0.05 * Math.sin(swellPh3);
        raw[i] = deepCurrent * waveEnv * 0.68;
      }
    }

    // 2) 수중에서 부드럽고 먹먹하게 지나가는 저주파 물결 포켓(75Hz~220Hz Muffled Water-Pocket Undulations) 2,200개 중첩
    const totalPockets = 2200;
    for (let g = 0; g < totalPockets; g++) {
      const startIdx = Math.floor(Math.random() * (totalRaw - Math.floor(sampleRate * 0.25)));
      const isDeepSwell = Math.random() < 0.68;
      const fStart = isDeepSwell
        ? (68 + Math.pow(Math.random(), 1.2) * 95)
        : (135 + Math.pow(Math.random(), 1.35) * 90);
      const durSec = isDeepSwell
        ? (0.065 + Math.random() * 0.135)
        : (0.032 + Math.random() * 0.058);
      const gLen = Math.max(48, Math.floor(durSec * sampleRate));
      const chirp = isDeepSwell ? (0.03 + Math.random() * 0.06) : (0.08 + Math.random() * 0.12);

      const pan = (Math.random() * 2 - 1) * 0.72;
      const gainL = Math.cos((pan + 1) * Math.PI * 0.25);
      const gainR = Math.sin((pan + 1) * Math.PI * 0.25);
      const amp = (isDeepSwell ? 0.015 : 0.0085) * (0.65 + Math.random() * 0.55);

      const dTheta = twoPiOverSr * fStart;
      const cStep = Math.cos(dTheta);
      const sStep = Math.sin(dTheta);
      let c = 1.0, s = 0.0;
      const invGLen = 1.0 / gLen;
      const rL = rawCh[0];
      const rR = rawCh[1];

      for (let k = 0; k < gLen; k++) {
        const idx = startIdx + k;
        if (idx >= totalRaw) break;
        const u = k * invGLen;
        const win = Math.sin(u * Math.PI) * Math.exp(-1.85 * u);
        const sample = s * win * amp;
        rL[idx] += sample * gainL;
        rR[idx] += sample * gainR;
        const freqBoost = 1.0 + chirp * u * 0.0009;
        const nx = (c * cStep - s * sStep) * freqBoost;
        const ny = (s * cStep + c * sStep) * freqBoost;
        c = nx;
        s = ny;
      }
    }

    // 3) 심리스 루프 크로스페이드
    for (let ch = 0; ch < 2; ch++) {
      const raw = rawCh[ch];
      const out = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fadeLen) {
          const t = i / fadeLen;
          const wIn = 0.5 - 0.5 * Math.cos(t * Math.PI);
          out[i] = raw[i] * wIn + raw[len + i] * (1.0 - wIn);
        } else {
          out[i] = raw[i];
        }
      }
    }
    return this._saveCachedAudioBuffer(cacheKey, buf);
  }

  // 바람 소리·어두운 저음 드론 0%! 오직 수천 개의 순수 액체 물방울·물거품 공명(Minnaert Liquid Grains)만으로
  // 맑고 평화로운 모래 해변 잔파도 1회분('찰랑~ 촤르르르… 사르르…')을 구워내는 원샷 파도 샘플 합성기
  _createPureGentleWaveClip(durationSec = 4.3, variantIdx = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `wave|${sampleRate}|${durationSec}|${variantIdx}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const len = Math.floor(sampleRate * durationSec);
    const buf = this.ctx.createBuffer(2, len, sampleRate);
    const rawL = new Float32Array(len);
    const rawR = new Float32Array(len);

    const crestPos = 0.125 + (variantIdx % 3) * 0.015;

    // 단일 잔파도의 자연스러운 시간 엔벨로프 룩업 테이블(LUT) 사전 계산 (초기화 렉 0% 초고속 합성)
    const LUT_SIZE = 2048;
    const envLUT = new Float32Array(LUT_SIZE);
    for (let j = 0; j < LUT_SIZE; j++) {
      const u = j / (LUT_SIZE - 1);
      if (u <= 0 || u >= 1) {
        envLUT[j] = 0;
        continue;
      }
      let e = 0;
      if (u < crestPos) {
        const x = u / crestPos;
        e = Math.pow(Math.sin(x * Math.PI * 0.5), 1.35);
      } else {
        const x = (u - crestPos) / (1.0 - crestPos);
        // 부서진 직후 모래사장 위로 퍼졌다가(Swash) 서서히 모래알로 흡수되며 소멸(Backwash)
        const secondaryRipple = 1.0 + 0.14 * Math.exp(-Math.pow((x - 0.09) / 0.055, 2));
        e = Math.pow(1.0 - x, 2.15) * secondaryRipple;
      }
      // 시작 60ms · 종료 350ms 매끄러운 코사인 테이퍼로 클릭음/끊김 원천 차단
      if (u < 0.018) e *= 0.5 - 0.5 * Math.cos((u / 0.018) * Math.PI);
      if (u > 0.88) e *= 0.5 + 0.5 * Math.cos(((u - 0.88) / 0.12) * Math.PI);
      envLUT[j] = Math.max(0, Math.min(1.15, e));
    }

    const invLenToLut = (LUT_SIZE - 1) / len;

    // 1) 맑은 바닷물 수막 응집 결 (320Hz 이하 어두운 바람 대역 완전 차단, 360~1600Hz 물결 대역만 얇게 형성)
    for (let ch = 0; ch < 2; ch++) {
      const dst = ch === 0 ? rawL : rawR;
      let lp1 = 0, lp2 = 0, hp1 = 0, hp2 = 0;
      let ph1 = variantIdx * 1.9 + ch * 1.3;
      let ph2 = ch * 0.9;
      const dPh1 = (2 * Math.PI * 7.2) / sampleRate;
      const dPh2 = (2 * Math.PI * 2.8) / sampleRate;
      let curRipple = 0.80;
      let rng = (0x9e3779b9 ^ ((variantIdx + 1) * 7919 + ch * 3571)) >>> 0;

      for (let i = 0; i < len; i++) {
        const env = envLUT[(i * invLenToLut) | 0];
        if (env <= 0.0002) continue;

        ph1 += dPh1;
        ph2 += dPh2;
        if ((i & 63) === 0) {
          curRipple = 0.78 + 0.22 * Math.sin(ph1 + 1.3 * Math.sin(ph2));
        }

        // 초고속 Xorshift32 의사난수
        rng ^= rng << 13;
        rng ^= rng >>> 17;
        rng ^= rng << 5;
        const w = ((rng >>> 0) / 2147483648.0) - 1.0;

        // 부드러운 대역 제한 (400Hz ~ 1550Hz, 파도 후반부로 갈수록 더 차분하고 곱게 낮아짐)
        const uApprox = i / len;
        const damp = 0.24 - 0.10 * (uApprox < 0.9 ? uApprox * 1.1 : 1.0);
        lp1 += damp * (w - lp1);
        lp2 += damp * (lp1 - lp2);
        hp1 += 0.048 * (lp2 - hp1);
        const band = lp2 - hp1;
        hp2 += 0.048 * (band - hp2);
        const cleanWaterSheet = band - hp2;

        dst[i] = cleanWaterSheet * env * curRipple * 0.14;
      }
    }

    // 2) 5,400개의 순수 액체 물방울·미세기포 공명 그레인(Fast Phasor Minnaert Droplets) 중첩
    //    노이즈가 아닌 실제 물방울 사인파 알갱이들이 모래턱에서 부서지고 자글자글 스며드는 진짜 물소리 생성!
    const totalGrains = 5400;
    const twoPiOverSr = (2 * Math.PI) / sampleRate;

    for (let g = 0; g < totalGrains; g++) {
      // 파도마루와 스워시 구간에 물방울이 자연스럽게 집중되도록 분포 샘플링
      const r = Math.random();
      const uCenter = crestPos * 0.45 + Math.pow(r, 1.55) * (0.94 - crestPos * 0.45) + (Math.random() - 0.5) * 0.05;
      if (uCenter <= 0.015 || uCenter >= 0.96) continue;

      const envW = envLUT[Math.min(LUT_SIZE - 1, Math.max(0, (uCenter * (LUT_SIZE - 1)) | 0))];
      if (envW < 0.015) continue;

      const startIdx = Math.floor(uCenter * len);
      const isSplashPhase = uCenter < (crestPos + 0.14);

      // 전반부는 찰랑·철썩 부서지는 둥근 물방울(330~1650Hz), 후반부는 모래에 스며드는 잔거품(440~2050Hz -> 차분히 감쇠)
      let fStart;
      let durSec;
      if (isSplashPhase && Math.random() < 0.58) {
        fStart = 330 + Math.pow(Math.random(), 1.35) * 1180;
        durSec = 0.008 + Math.random() * 0.022;
      } else {
        const tailCalm = Math.max(0.58, 1.0 - Math.max(0, uCenter - 0.30) * 0.55);
        fStart = (440 + Math.pow(Math.random(), 1.5) * 1680) * tailCalm;
        durSec = 0.0038 + Math.pow(Math.random(), 1.6) * 0.014;
      }

      const grainSamples = Math.max(14, Math.floor(durSec * sampleRate));
      if (startIdx + grainSamples + 24 >= len) continue;

      const pan = (Math.random() * 2 - 1) * 0.42;
      const gL = Math.sqrt(0.5 * (1 - pan));
      const gR = Math.sqrt(0.5 * (1 + pan));
      const itd = Math.floor(pan * sampleRate * 0.00025);

      const highFreqTrim = fStart > 1500 ? 0.55 : 0.95;
      const peakAmp = (0.009 + Math.random() * 0.015) * envW * highFreqTrim;

      // 고속 복소 회전자(Phasor)로 지수 감쇠 + 미세 상향 피치 물방울 파형 합성
      let wStep = twoPiOverSr * fStart;
      const chirpMul = 1.0 + (0.13 / grainSamples);
      let c = 1.0;
      let s = 0.0;
      const envWStep = Math.PI / grainSamples;
      const envCos = Math.cos(envWStep);
      const envSin = Math.sin(envWStep);
      let ec = 1.0;
      let es = 0.0;

      for (let k = 0; k < grainSamples; k++) {
        // 사인 엔벨로프 회전
        const nextEc = ec * envCos - es * envSin;
        es = ec * envSin + es * envCos;
        ec = nextEc;

        // 물방울 캐리어 회전 (미세 피치 상승으로 맑은 물방울 질감 구현)
        wStep *= chirpMul;
        const stepC = 1.0 - 0.5 * wStep * wStep;
        const stepS = wStep;
        const nextC = c * stepC - s * stepS;
        s = c * stepS + s * stepC;
        c = nextC;

        const asymDecay = 1.0 - (k / grainSamples) * 0.45;
        const sampleVal = s * es * asymDecay * peakAmp;

        const idxL = startIdx + k;
        const idxR = idxL + itd;
        rawL[idxL] += sampleVal * gL;
        if (idxR >= 0 && idxR < len) {
          rawR[idxR] += sampleVal * gR;
        }
      }
    }

    // 3) 최종 저역 바람 성분 완벽 제거(Highpass ~300Hz) & 실크 마감(Lowpass ~2250Hz) + 균일 음량 정규화
    let maxAbs = 0.0001;
    for (let ch = 0; ch < 2; ch++) {
      const src = ch === 0 ? rawL : rawR;
      const out = buf.getChannelData(ch);
      let hp = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        hp += 0.042 * (src[i] - hp);
        const hiPassed = src[i] - hp;
        lp += 0.28 * (hiPassed - lp);
        out[i] = lp;
        const a = Math.abs(lp);
        if (a > maxAbs) maxAbs = a;
      }
    }

    const normScale = 0.66 / maxAbs;
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        out[i] = Math.tanh(out[i] * normScale * 1.12) * 0.86;
      }
    }

    return this._saveCachedAudioBuffer(cacheKey, buf);
  }

  // 모래섬 해변 위를 걸을 때 발밑에서 작고 보드랍게 나는 고운 모래 발자국('사각.. 사각..') 원샷 샘플 합성기
  _createSoftSandStepClip(variantIdx = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `sand|${sampleRate}|${variantIdx}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const durationSec = 0.125;
    const len = Math.floor(sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const out = buf.getChannelData(0);

    let rng = (0x6d2b79f5 ^ ((variantIdx + 1) * 12979)) >>> 0;
    const nextRand = () => {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      return (rng >>> 0) / 4294967296.0;
    };

    // 1) 고운 모래알(석영 입자)들이 발바닥 무게에 부드럽게 눌리며 쓸리는 마이크로 입자 결
    let lp1 = 0, lp2 = 0, hp1 = 0, hp2 = 0;
    let grainCluster = 0.5;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      // 발뒤꿈치 안착 -> 발바닥 모래 사각거림(Peak ~0.24) -> 부드러운 감쇠
      let env = u < 0.22
        ? Math.pow(Math.sin((u / 0.22) * Math.PI * 0.5), 1.3)
        : Math.pow(1.0 - (u - 0.22) / 0.78, 2.35);
      if (u > 0.85) {
        env *= 0.5 + 0.5 * Math.cos(((u - 0.85) / 0.15) * Math.PI);
      }

      // 미세한 모래 입자 알갱이 불규칙 클러스터링 ('칙' 노이즈가 아닌 '사각' 입자감 핵심)
      if ((i & 7) === 0) {
        const spark = Math.pow(nextRand(), 1.8);
        grainCluster = grainCluster * 0.52 + (0.35 + spark * 1.15) * 0.48;
      }

      const w = (nextRand() * 2.0 - 1.0) * grainCluster;
      // 950Hz ~ 2750Hz 대역의 고운 모래 마찰 주파수 (후반부로 갈수록 부드럽게 가라앉음)
      const lpCut = 0.36 - 0.13 * u;
      lp1 += lpCut * (w - lp1);
      lp2 += lpCut * (lp1 - lp2);
      hp1 += 0.135 * (lp2 - hp1);
      const band = lp2 - hp1;
      hp2 += 0.135 * (band - hp2);
      const sandGrain = band - hp2;

      // 아주 은은한 모래 쿠션 안착감 (둔탁하지 않게 살짝만 받침)
      const softCushion = i < sampleRate * 0.026
        ? Math.sin((i / sampleRate) * 2 * Math.PI * (185 - u * 60)) * Math.exp(-i / (sampleRate * 0.008)) * 0.10
        : 0;

      out[i] = sandGrain * env + softCushion;
    }

    // 클립 간 음량 균일 정규화
    let maxAbs = 0.0001;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(out[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = 0.72 / maxAbs;
    for (let i = 0; i < len; i++) {
      out[i] = Math.tanh(out[i] * scale * 1.15) * 0.85;
    }
    return this._saveCachedAudioBuffer(cacheKey, buf);
  }

  // 명상 연주곡·물종이 메마르지 않고 투명한 수중 성소 홀처럼 포근히 퍼지는 비순환(Cycle-Free Feed-Forward) 6탭 벨벳 리버브 네트워크
  // (iOS WebKit 화면 잠금 시 피드백 루프 DelayDSPKernel이 375Hz/750Hz로 발진하며 '삑' 소리를 내는 현상을 100% 원천 차단!)
  _setupMeditationReverbBus() {
    if (!this.ctx || !this.masterGain) return;
    this.meditationReverbInput = this.ctx.createGain();
    this.meditationReverbInput.gain.value = 0.88;

    const preLp = this.ctx.createBiquadFilter();
    preLp.type = 'lowpass';
    preLp.frequency.value = 2650;
    preLp.Q.value = 0.36;

    const preHp = this.ctx.createBiquadFilter();
    preHp.type = 'highpass';
    preHp.frequency.value = 135;
    preHp.Q.value = 0.35;

    this.meditationReverbInput.connect(preHp);
    preHp.connect(preLp);

    const wetOut = this.ctx.createGain();
    wetOut.gain.value = 0.48;
    wetOut.connect(this.masterGain);
    this.meditationReverbWet = wetOut;

    const tapSpecs = [
      { time: 0.14, cutoff: 2250, pan: -0.48, gain: 0.34 },
      { time: 0.25, cutoff: 1950, pan:  0.48, gain: 0.28 },
      { time: 0.39, cutoff: 1680, pan: -0.32, gain: 0.23 },
      { time: 0.56, cutoff: 1420, pan:  0.34, gain: 0.18 },
      { time: 0.76, cutoff: 1180, pan: -0.22, gain: 0.13 },
      { time: 1.02, cutoff: 980,  pan:  0.22, gain: 0.09 }
    ];

    tapSpecs.forEach(spec => {
      const dly = this.ctx.createDelay(1.5);
      dly.delayTime.value = spec.time;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = spec.cutoff;
      damp.Q.value = 0.36;
      const tapGain = this.ctx.createGain();
      tapGain.gain.value = spec.gain;

      preLp.connect(dly);
      dly.connect(damp);
      damp.connect(tapGain);
      this._connectToBusWithPan(tapGain, wetOut, spec.pan);
    });
  }

  _create3DPanner() {
    return null;
  }

  _setPannerPos() {}

  setHotSpringPosition(xOrObj, y, z) {
    let hx = xOrObj;
    let hy = y;
    let hz = z;
    if (xOrObj && typeof xOrObj === 'object') {
      hx = xOrObj.x;
      hy = xOrObj.y;
      hz = xOrObj.z;
    }
    this.hotSpringPos = {
      x: Number.isFinite(Number(hx)) ? Number(hx) : 26.0,
      y: Number.isFinite(Number(hy)) ? Number(hy) : -5.5,
      z: Number.isFinite(Number(hz)) ? Number(hz) : 27.0
    };
  }

  // 매 프레임 캐릭터·카메라 위치만 가볍게 갱신 (iOS WebKit에서 화면 잠금 시 버퍼 링잉을 유발하는 AudioListener 60fps 자동화 완전 제거!)
  updateSpatialListener(cameraPos, playerPos) {
    if (!this.ctx || !this.enabled || this._isBackgrounded) return;
    const pos = playerPos || (cameraPos && cameraPos.position) || cameraPos;
    if (!pos) return;
    const px = Number.isFinite(Number(pos.x)) ? Number(pos.x) : 0;
    const py = Number.isFinite(Number(pos.y)) ? Number(pos.y) : 0;
    const pz = Number.isFinite(Number(pos.z)) ? Number(pos.z) : 0;
    this.listenerPos.x = px;
    this.listenerPos.y = py;
    this.listenerPos.z = pz;

    if (this.hotSpringSpatialGain && this.hotSpringPos) {
      const nowMs = Date.now();
      if (nowMs - (this._lastHotSpringUpdateMs || 0) > 200) {
        this._lastHotSpringUpdateMs = nowMs;
        const dx = this.hotSpringPos.x - px;
        const dy = (this.hotSpringPos.y || -5.5) - py;
        const dz = this.hotSpringPos.z - pz;
        const dist = Math.hypot(dx, dy, dz);
        const atten = 5.5 / (5.5 + 1.15 * Math.max(0, dist - 5.5));
        this.hotSpringSpatialGain.gain.value = 0.14 * Math.max(0, Math.min(1, atten));
      }
    }
  }

  init(options = {}) {
    const forLoading = Boolean(options && options.forLoading);
    if (forLoading) {
      this.isLoadingScreenMode = true;
    }

    if (this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state !== 'running') {
        this._safeResume(Boolean(options && options.fromUserGesture));
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this._ctxCreatedAtMs = Date.now();
    this._ctxInitialTime = this.ctx.currentTime || 0;
    this._activeSources = new Set();
    this._feedbackGainNodes = [];
    this._loopSources = [];

    // 모든 오실레이터·버퍼 소스를 자동 추적하여 재생 종료 시 즉시 그래프에서 분리하고,
    // 모바일 화면 잠금 시 단 1개의 잔류 파형도 남지 않도록 즉시 정지(stop)합니다.
    const rawCreateOsc = this.ctx.createOscillator.bind(this.ctx);
    const rawCreateBufSrc = this.ctx.createBufferSource.bind(this.ctx);
    const trackNode = (src) => {
      if (!src) return src;
      this._activeSources.add(src);
      src.onended = () => {
        if (this._activeSources) this._activeSources.delete(src);
        try { src.disconnect(); } catch (e) {}
      };
      return src;
    };
    this.ctx.createOscillator = () => trackNode(rawCreateOsc());
    this.ctx.createBufferSource = () => trackNode(rawCreateBufSrc());

    this._bindUnlockListeners();

    this.masterGain = this.ctx.createGain();
    if (this.ctx.state === 'running') {
      if (this.isLoadingScreenMode) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.setValueAtTime(0.0001, now);
        this.masterGain.gain.linearRampToValueAtTime(this.loadingTargetGain, now + 0.85);
      } else {
        this.masterGain.gain.value = 0.82;
      }
    } else {
      this.masterGain.gain.value = 0.0001;
    }
    if (typeof this.ctx.addEventListener === 'function') {
      this.ctx.addEventListener('statechange', () => {
        if (!this.ctx) return;
        const st = this.ctx.state;
        if (st === 'interrupted' || st === 'suspended') {
          this._needsHardwareRestore = true;
          this._needsTouchRebuild = true;
          return;
        }
        if (st === 'running' && this.enabled && !this.userMuted && !this._isBackgrounded && this.masterGain) {
          this._reconnectMasterGain();
          const destGain = this.isLoadingScreenMode ? this.loadingTargetGain : 0.82;
          const t = this.ctx.currentTime;
          this.masterGain.gain.cancelScheduledValues(t);
          this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), t);
          this.masterGain.gain.linearRampToValueAtTime(destGain, t + 0.35);
          this._applyMixGains(0.35);
          this._ensureAmbientTimersRunning(false);
        }
      });
    }
    this.masterGain.connect(this.ctx.destination);
    this._masterConnected = true;

    this.deepWaterBus = this.ctx.createGain();
    this.deepWaterBus.gain.value = 0.0001;
    this.wavesBus = this.ctx.createGain();
    this.wavesBus.gain.value = 0.38;
    this.breezeBus = this.ctx.createGain();
    this.breezeBus.gain.value = 0.0;
    this.surfaceLapBus = this.ctx.createGain();
    this.surfaceLapBus.gain.value = 0.0;
    this.bubblesBus = this.ctx.createGain();
    this.bubblesBus.gain.value = 0.0001;
    this.bowlBus = this.ctx.createGain();
    this.bowlBus.gain.value = 0.0001;
    this.whaleBus = this.ctx.createGain();
    this.whaleBus.gain.value = 0.0001;
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.74;

    // 명상용 6탭 비순환(Feed-Forward) 벨벳 리버브 네트워크 구축
    this._setupMeditationReverbBus();

    // 4대 수중 비밀 명소 전용 신비 힐링 연주곡 버스
    this.spotThemeBus = this.ctx.createGain();
    this.spotThemeBus.gain.value = 0.0001;
    this.spotThemeFilter = this.ctx.createBiquadFilter();
    this.spotThemeFilter.type = 'lowpass';
    this.spotThemeFilter.frequency.value = 3600;
    this.spotThemeFilter.Q.value = 0.35;
    this.spotThemeBus.connect(this.spotThemeFilter);
    this.spotThemeFilter.connect(this.masterGain);
    if (this.meditationReverbInput) {
      const spotRevSend = this.ctx.createGain();
      spotRevSend.gain.value = 0.58;
      this.spotThemeFilter.connect(spotRevSend);
      spotRevSend.connect(this.meditationReverbInput);
    }

    // 수면 경계를 넘나들 때 바깥 파도 소리가 아늑한 수중 공간감으로 이어지는 로우패스 필터 (Nyquist 발진 방지를 위해 상한 8000Hz)
    this.immersionFilter = this.ctx.createBiquadFilter();
    this.immersionFilter.type = 'lowpass';
    this.immersionFilter.frequency.value = this.waterMode === 'underwater' ? 980 : 8000;
    this.immersionFilter.Q.value = 0.38;
    this.immersionFilter.connect(this.masterGain);

    [this.wavesBus, this.breezeBus, this.surfaceLapBus].forEach(bus => {
      bus.connect(this.immersionFilter);
    });

    [
      this.deepWaterBus,
      this.bubblesBus,
      this.bowlBus,
      this.whaleBus,
      this.sfxBus
    ].forEach(bus => bus.connect(this.masterGain));
    this._busesConnected = true;

    if (this.meditationReverbInput) {
      const bowlRevSend = this.ctx.createGain();
      bowlRevSend.gain.value = 0.58;
      this.bowlBus.connect(bowlRevSend);
      bowlRevSend.connect(this.meditationReverbInput);

      const bubblesRevSend = this.ctx.createGain();
      bubblesRevSend.gain.value = 0.46;
      this.bubblesBus.connect(bubblesRevSend);
      bubblesRevSend.connect(this.meditationReverbInput);

      const sfxRevSend = this.ctx.createGain();
      sfxRevSend.gain.value = 0.26;
      this.sfxBus.connect(sfxRevSend);
      sfxRevSend.connect(this.meditationReverbInput);
    }

    // 심해 고래 노래용 비순환(Cycle-Free Feed-Forward) 3탭 수중 메아리
    this.whaleEchoInput = this.ctx.createGain();
    this.whaleEchoInput.connect(this.whaleBus);

    const delay1 = this.ctx.createDelay(1.0);
    delay1.delayTime.value = 0.42;
    const delay2 = this.ctx.createDelay(1.0);
    delay2.delayTime.value = 0.46;
    const delay3 = this.ctx.createDelay(1.0);
    delay3.delayTime.value = 0.52;

    const echoFilter1 = this.ctx.createBiquadFilter();
    echoFilter1.type = 'lowpass';
    echoFilter1.frequency.value = 390;
    echoFilter1.Q.value = 0.42;

    const echoFilter2 = this.ctx.createBiquadFilter();
    echoFilter2.type = 'lowpass';
    echoFilter2.frequency.value = 280;
    echoFilter2.Q.value = 0.42;

    const echoFilter3 = this.ctx.createBiquadFilter();
    echoFilter3.type = 'lowpass';
    echoFilter3.frequency.value = 220;
    echoFilter3.Q.value = 0.40;

    const echoWet1 = this.ctx.createGain();
    echoWet1.gain.value = 0.36;
    const echoWet2 = this.ctx.createGain();
    echoWet2.gain.value = 0.22;
    const echoWet3 = this.ctx.createGain();
    echoWet3.gain.value = 0.12;

    this.whaleEchoInput.connect(delay1);
    delay1.connect(echoFilter1);
    echoFilter1.connect(echoWet1);
    echoWet1.connect(this.whaleBus);

    echoFilter1.connect(delay2);
    delay2.connect(echoFilter2);
    echoFilter2.connect(echoWet2);
    echoWet2.connect(this.whaleBus);

    echoFilter2.connect(delay3);
    delay3.connect(echoFilter3);
    echoFilter3.connect(echoWet3);
    echoWet3.connect(this.whaleBus);

    // 심리스 수류 버퍼(수중용) + 바람 소리 0% 순수 액체 물결 원샷 파도 클립 (캐시 적중 시 0.2ms 만에 즉시 로드!)
    this.noiseBuffer = this._createSeamlessPinkBuffer(10, 0);
    this.velvetBuffer = this._createSeamlessPinkBuffer(10, 1);
    this.waterBuffer = this._createWarmOceanWaterBuffer(12, 2);
    this.gentleWaveClips = [
      this._createPureGentleWaveClip(4.25, 0)
    ];
    const cachedWave1 = this._getCachedAudioBuffer(`wave|${this.ctx.sampleRate}|4.55|1`);
    const cachedWave2 = this._getCachedAudioBuffer(`wave|${this.ctx.sampleRate}|4.05|2`);
    if (cachedWave1) this.gentleWaveClips.push(cachedWave1);
    if (cachedWave2) this.gentleWaveClips.push(cachedWave2);
    this.sandStepClips = [0, 1, 2, 3].map(idx => this._createSoftSandStepClip(idx));
    if (!cachedWave1) {
      setTimeout(() => {
        if (this.ctx && this.gentleWaveClips && this.gentleWaveClips.length === 1) {
          this.gentleWaveClips.push(this._createPureGentleWaveClip(4.55, 1));
        }
      }, 1500);
    }
    if (!cachedWave2) {
      setTimeout(() => {
        if (this.ctx && this.gentleWaveClips && this.gentleWaveClips.length === 2) {
          this.gentleWaveClips.push(this._createPureGentleWaveClip(4.05, 2));
        }
      }, 3200);
    }
    this.shorePanners = [];

    // =========================================================================
    // 1) 해변 순수 파도 소리:
    //    무섭게 들리는 연속 배경 바람 노이즈 루프(드론)를 100% 제거했습니다!
    //    파도와 파도 사이에는 바람 소리 없이 깨끗하고 평화로운 고요함만 유지되며,
    //    오직 맑은 바닷물 파도 1회씩만 모래턱에 '찰랑~ 촤르르르… 사르르…' 스며듭니다.
    // =========================================================================

    // =========================================================================
    // 2) 바닷속 잠수 시에만 켜지는 깊고 포근한 수중 하이드로폰 공간음 (바람 소리 필터 스윕 0%)
    // =========================================================================
    const deepConfigs = [
      { buf: this.waterBuffer, hpFreq: 42, cutoff: 205, rate: 0.94, pan: -0.52, offset: 1.2 },
      { buf: this.waterBuffer, hpFreq: 48, cutoff: 235, rate: 1.05, pan:  0.52, offset: 5.8 }
    ];
    deepConfigs.forEach(cfg => {
      const subSrc = this.ctx.createBufferSource();
      subSrc.buffer = cfg.buf;
      subSrc.loop = true;
      subSrc.playbackRate.value = cfg.rate;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = cfg.hpFreq;
      hp.Q.value = 0.42;

      const lp1 = this.ctx.createBiquadFilter();
      lp1.type = 'lowpass';
      lp1.frequency.value = cfg.cutoff;
      lp1.Q.value = 0.45;

      const lp2 = this.ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.value = 265;
      lp2.Q.value = 0.38;

      const layerGain = this.ctx.createGain();
      layerGain.gain.value = 0.78;

      subSrc.connect(hp);
      hp.connect(lp1);
      lp1.connect(lp2);
      lp2.connect(layerGain);
      this._connectToBusWithPan(layerGain, this.deepWaterBus, cfg.pan);

      subSrc.start(this.ctx.currentTime, cfg.offset);
      this._loopSources.push(subSrc);
    });

    // 해저 온천 광장 공간 온기 음원 (수중 전용, 저역 하이드로폰 톤 · 3D PannerNode 없이 순수 Gain 감쇠로 동작)
    const hsSrc = this.ctx.createBufferSource();
    hsSrc.buffer = this.waterBuffer;
    hsSrc.loop = true;
    hsSrc.playbackRate.value = 0.86;
    const hsHp = this.ctx.createBiquadFilter();
    hsHp.type = 'highpass';
    hsHp.frequency.value = 45;
    const hsLp = this.ctx.createBiquadFilter();
    hsLp.type = 'lowpass';
    hsLp.frequency.value = 210;
    hsLp.Q.value = 0.42;
    this.hotSpringSpatialGain = this.ctx.createGain();
    this.hotSpringSpatialGain.gain.value = 0.08;
    hsSrc.connect(hsHp);
    hsHp.connect(hsLp);
    hsLp.connect(this.hotSpringSpatialGain);
    this.hotSpringSpatialGain.connect(this.deepWaterBus);
    hsSrc.start(this.ctx.currentTime, 2.4);
    this._loopSources.push(hsSrc);

    // 물속에서 바람 소리처럼 들리던 중고역 glideSrc / rainSrc 연속 노이즈 루프를 완전히 제거!
    this.glideGain = null;
    this.rainToneFilter = null;
    this.rainWhisperGain = null;
    this._sunshowerAudioLevel = 0;

    this.enabled = true;
    this._applyMixGains(0.05);
    this._scheduleNaturalShoreWaves();
    this._scheduleDeepBubbles();
    this._scheduleSurfaceLapping();
    this._scheduleWhaleSong();
  }

  // 복잡한 겹파도나 배경 잡음 없이, 오직 잔잔한 파도 한 번씩만 평화롭게 밀려왔다 스며드는 단순·청정 스케줄러
  _scheduleNaturalShoreWaves(immediate = false) {
    if (this.shoreWaveTimer) {
      clearTimeout(this.shoreWaveTimer);
      this.shoreWaveTimer = null;
    }

    const tickWave = (isInitial = false) => {
      if (this._isBackgrounded) {
        this.shoreWaveTimer = setTimeout(() => tickWave(false), 3000);
        return;
      }
      const targetWaves = typeof this._targetWavesGain === 'number'
        ? this._targetWavesGain
        : (this.wavesBus ? this.wavesBus.gain.value : 0);

      const canPlayShore =
        this.ctx &&
        this.enabled &&
        !this.userMuted &&
        this.wavesBus &&
        (this.isLoadingScreenMode || this.waterMode === 'land' || this.waterMode === 'surface') &&
        (targetWaves > 0.02 || this.wavesBus.gain.value > 0.02);

      if (canPlayShore) {
        const sinceLast = Date.now() - (this._lastShoreWaveAt || 0);
        if (isInitial || sinceLast >= 2800) {
          const isSurface = !this.isLoadingScreenMode && this.waterMode === 'surface';
          const strength = isSurface
            ? (0.44 + Math.random() * 0.12)
            : (0.54 + Math.random() * 0.12);
          const gentlePan = (Math.random() - 0.5) * 0.16;

          this._triggerOrganicShoreWave({
            pan: gentlePan,
            strength
          });
        }
      }

      // 파도 1회(~4.25초)가 스며들며 자연스럽게 이어지도록 4.3~5.4초 간격으로 스케줄링
      const nextIntervalMs = isInitial
        ? (4300 + Math.random() * 900)
        : (4500 + Math.random() * 1100);
      this.shoreWaveTimer = setTimeout(() => tickWave(false), nextIntervalMs);
    };

    if (immediate) {
      tickWave(true);
    } else {
      this.shoreWaveTimer = setTimeout(() => tickWave(true), 220);
    }
  }

  // 무서운 바람 소리(저음 드론·필터 스윕) 0%! 순수 액체 물결 원샷 클립 1개만 잔잔하고 부드럽게 재생
  _triggerOrganicShoreWave({
    pan = 0,
    strength = 0.52,
    worldPos = null
  } = {}) {
    if (!this.ctx || this._isBackgrounded || !this.wavesBus || !this.gentleWaveClips || this.gentleWaveClips.length === 0) return;

    this._lastShoreWaveAt = Date.now();
    const now = this.ctx.currentTime;
    const clipIdx = (this.shoreWaveCycleIdx++) % this.gentleWaveClips.length;
    const clip = this.gentleWaveClips[clipIdx];
    const rate = 0.94 + Math.random() * 0.08;
    const safeStrength = Math.max(0.15, Math.min(0.85, strength));

    const src = this.ctx.createBufferSource();
    src.buffer = clip;
    src.loop = false;
    src.playbackRate.setValueAtTime(rate, now);

    // 저역 바람기(310Hz 이하) 완벽 차단 + 고역 치찰음 실크 마감(1750Hz)으로 귀가 편안한 파도 음색 구현
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 310;
    hp.Q.value = 0.35;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1750;
    lp.Q.value = 0.36;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.46 * safeStrength, now);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    this._connectToBusWithPan(gain, this.wavesBus, pan, worldPos);

    src.start(now);
  }

  _applyMixGains(rampSec = 0.35) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    let effDeep = this.levels.deepWater;
    let effWaves = this.levels.waves;
    let effBreeze = 0.0;
    let effBubbles = this.levels.bubbles;
    let effBowl = 0.0;
    let effWhale = this.levels.whaleSong;
    let effSurfaceLap = 0.0;

    if (this.isLoadingScreenMode) {
      // 물섬 로딩 화면: 은은하고 차분한 파도 소리만 재생
      effDeep = 0.0;
      effBubbles = 0.0;
      effBowl = 0.0;
      effWhale = 0.0;
      effSurfaceLap = 0.0;
      effWaves = 0.44;
      effBreeze = 0.0;
    } else if (this.waterMode === 'land') {
      // 섬 해변 위: 잔잔한 파도 소리를 중심으로, 물소리 배합에서 설정한 은은한 물종·고래 노래도 조화롭게 반영
      effDeep = 0.0;
      effBowl = 0.0;
      effSurfaceLap = 0.0;
      effBreeze = 0.0;
      effWaves = this.autoEnv ? Math.max(0.32, Math.min(0.52, effWaves)) : effWaves * 0.72;
      effBubbles = this.autoEnv ? effBubbles * 0.42 : effBubbles * 0.85;
      effWhale = this.autoEnv ? effWhale * 0.35 : effWhale * 0.80;
    } else if (this.waterMode === 'surface') {
      // 수면 위 수영 시: 차분한 해변 파도와 물결 찰박임 + 은은한 물종·고래 노래
      effDeep = 0.0;
      effBowl = 0.0;
      effBreeze = 0.0;
      effWaves = this.autoEnv ? Math.max(0.28, Math.min(0.46, effWaves * 0.82)) : effWaves * 0.68;
      effBubbles = this.autoEnv ? effBubbles * 0.55 : effBubbles * 0.88;
      effWhale = this.autoEnv ? effWhale * 0.45 : effWhale * 0.85;
      effSurfaceLap = this.isMovingActivity ? Math.min(0.22, Math.max(0.12, this.levels.waves * 0.38)) : 0.0;
    } else {
      // 바닷속 잠수 중: 깊고 포근한 수중 하이드로폰 공간음 + 은은한 물종·공간울림 + 고래 공명 (파도 소리는 완전 차단)
      const dBoost = 1.0 + Math.min(0.22, this.depthRatio * 0.22);
      effBreeze = 0.0;
      effWaves = 0.0;
      effSurfaceLap = 0.0;
      if (this.autoEnv) {
        effDeep *= 1.08 * dBoost;
        effBubbles *= this.isMovingActivity ? 0.92 : 0.64;
        effWhale *= (0.92 + this.depthRatio * 0.28);
      } else {
        effDeep *= 1.08;
        effBubbles *= this.isMovingActivity ? 0.95 : 0.75;
      }
      if (this.activeSpotThemeId) {
        effBowl = 0.0;
        effWhale *= 0.25;
        effDeep *= 0.32;
        effBubbles *= 0.25;
      }
    }

    this._targetDeepGain = Math.max(0, effDeep);
    this._targetWavesGain = Math.max(0, effWaves * 0.88);
    this._targetBubblesGain = Math.max(0, effBubbles * 0.92);
    this._targetWhaleGain = Math.max(0, effWhale);

    const setSmooth = (bus, val) => {
      if (!bus) return;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(Math.max(0, val), now + rampSec);
    };

    setSmooth(this.deepWaterBus, this._targetDeepGain);
    setSmooth(this.wavesBus, this._targetWavesGain);
    setSmooth(this.breezeBus, effBreeze);
    setSmooth(this.surfaceLapBus, effSurfaceLap);
    setSmooth(this.bubblesBus, this._targetBubblesGain);
    setSmooth(this.bowlBus, effBowl);
    setSmooth(this.whaleBus, this._targetWhaleGain);

    const rawSpotLv = typeof this.levels.spotTheme === 'number' ? this.levels.spotTheme : 0.68;
    const effSpotTheme = (!this.isLoadingScreenMode && this.activeSpotThemeId)
      ? Math.max(0.0, rawSpotLv * 0.96)
      : 0.0001;
    setSmooth(this.spotThemeBus, effSpotTheme);
  }

  setChannelLevel(channelKey, value, isManualDrag = true) {
    if (!(channelKey in this.levels)) return;
    const clamped = Math.max(0, Math.min(1, Number(value) || 0));
    this.levels[channelKey] = clamped;

    if (isManualDrag && channelKey !== 'spotTheme') {
      this.autoEnv = false;
      this.presetId = 'custom';
    }

    if (!this.ctx) {
      this.init();
    } else if (!this.enabled && clamped > 0.02) {
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.80, now + 0.25);
      if (this.ctx.state !== 'running') this._safeResume();
    }

    this._applyMixGains(0.18);
    this._saveMix();

    if (isManualDrag && clamped > 0.05 && this.ctx && this.enabled) {
      const nowMs = Date.now();
      if (channelKey === 'waves' && nowMs - (this._lastWavePreviewTime || 0) > 1200) {
        this._lastWavePreviewTime = nowMs;
        if (this.waterMode !== 'underwater') {
          this._triggerOrganicShoreWave({ pan: 0, strength: Math.max(0.35, clamped * 0.65) });
        }
      } else if (channelKey === 'bubbles' && nowMs - this.lastBubblePreviewTime > 550) {
        this.lastBubblePreviewTime = nowMs;
        this._playWarmChimeNote(392.0, Math.max(0.035, 0.065 * clamped), 0.56, -0.12, this.sfxBus);
        setTimeout(() => {
          if (this.ctx && this.enabled && !this._isBackgrounded) {
            this._playWarmChimeNote(523.25, Math.max(0.028, 0.052 * clamped), 0.62, 0.14, this.sfxBus);
          }
        }, 130);
      } else if (channelKey === 'whaleSong' && nowMs - this.lastWhalePreviewTime > 2400) {
        this.lastWhalePreviewTime = nowMs;
        this._playDistantWhaleCall(Math.max(0.055, 0.095 * clamped), false, this.sfxBus);
      } else if (channelKey === 'singingBowl' && nowMs - this.lastWhalePreviewTime > 2600) {
        this.lastWhalePreviewTime = nowMs;
        this._playSingingBowlTone(216.0, 0.024);
      }
    }
  }

  applyPreset(presetId) {
    const preset = SOUND_PRESETS[presetId];
    if (!preset) return;
    this.presetId = presetId;
    this.autoEnv = preset.autoEnv;
    this.levels = Object.assign({}, preset.levels);

    if (!this.ctx) {
      this.init();
    } else if (!this.enabled) {
      this.enabled = true;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.80, now + 0.25);
      if (this.ctx.state !== 'running') this._safeResume();
    }

    this._applyMixGains(0.45);
    this._saveMix();
  }

  toggle() {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.userMuted = false;
      this.isLoadingScreenMode = false;
      this.init();
      this.setWaterMode(this.waterMode, this.depthRatio);
      return true;
    }
    this.isLoadingScreenMode = false;
    this.enabled = !this.enabled;
    this.userMuted = !this.enabled;
    const now = this.ctx.currentTime;
    if (this.enabled) {
      this._reconnectMasterGain();
    }
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.linearRampToValueAtTime(this.enabled ? 0.82 : 0.0, now + 0.35);
    if (this.enabled && (this.ctx.state !== 'running' || this._needsHardwareRestore)) {
      this._safeResume(true);
    }
    return this.enabled;
  }

  setWaterMode(mode, depthRatio = 0) {
    const prevMode = this.waterMode || 'land';
    const prevUnder = Boolean(this.isUnderwater);
    this.waterMode = mode || 'land';
    this.isUnderwater = this.waterMode === 'underwater';
    this.depthRatio = Math.max(0, Math.min(1, depthRatio));
    if (!this.ctx) return;

    const crossedSubmerge = prevUnder !== this.isUnderwater;
    if (this.immersionFilter) {
      const now = this.ctx.currentTime;
      const curFreq = Math.max(120, Math.min(8000, this.immersionFilter.frequency.value || (prevUnder ? 980 : 8000)));
      const targetFreq = this.isUnderwater ? 980 : 8000;
      const sweepDur = crossedSubmerge ? 0.55 : 0.28;
      this.immersionFilter.frequency.cancelScheduledValues(now);
      this.immersionFilter.frequency.setValueAtTime(curFreq, now);
      this.immersionFilter.frequency.exponentialRampToValueAtTime(targetFreq, now + sweepDur);
    }
    if (this._sunshowerAudioLevel > 0.005) {
      this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
    }
    this._applyMixGains(crossedSubmerge ? 0.45 : (this.waterMode === 'land' ? 0.28 : 0.40));

    // 물속에서 수면('surface')이나 해변('land')으로 올라오면 즉시 해변 파도 소리가 들리도록 보장!
    if ((prevUnder && !this.isUnderwater) || (prevMode !== this.waterMode && (this.waterMode === 'land' || this.waterMode === 'surface'))) {
      this._lastShoreWaveAt = 0;
      this._scheduleNaturalShoreWaves(true);
    }
  }

  // 수면 경계를 넘나들 때(잠수·부상 약 0.62초) 바람 소리 없이 깊고 부드러운 물결 전환음과 맑은 기포음만 재생
  playSubmergeTransition(enteringUnderwater = true, worldPos = null) {
    if (!this.ensureReady() || this._isBackgrounded) return;
    const now = this.ctx.currentTime;
    const dur = 0.58;

    if (this.waterBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.waterBuffer;
      src.playbackRate.value = enteringUnderwater ? 0.96 : 1.08;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 55;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      filter.frequency.setValueAtTime(enteringUnderwater ? 280 : 180, now);
      filter.frequency.exponentialRampToValueAtTime(enteringUnderwater ? 160 : 310, now + dur);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(enteringUnderwater ? 0.14 : 0.11, now + 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(hp);
      hp.connect(filter);
      filter.connect(env);
      this._connectToBusWithPan(env, this.sfxBus, 0, worldPos);
      src.start(now, Math.random() * 4.0, dur + 0.05);
    }

    // 잠수·부상 순간 피어오르는 맑은 기포 송이 (보글보글~)
    const bubbleFreqs = enteringUnderwater
      ? [260, 340, 430]
      : [360, 460, 560];
    bubbleFreqs.forEach((bf, idx) => {
      setTimeout(() => {
        if (this._isBackgrounded) return;
        this.playOrganicBubble({
          baseFreq: bf * (0.94 + Math.random() * 0.12),
          endMult: 1.48 + Math.random() * 0.20,
          duration: 0.11 + Math.random() * 0.06,
          volume: 0.034 - idx * 0.004,
          pan: (Math.random() - 0.5) * 0.42,
          cutoff: 1450,
          bus: this.sfxBus,
          worldPos
        });
      }, idx * 72);
    });
  }

  // 여우비 소리: 바람 소음처럼 들리지 않도록 비활성화 유지
  setSunshowerAudio(intensity = 0) {
    const clamped = Math.max(0, Math.min(1, Number(intensity) || 0));
    this._sunshowerAudioLevel = clamped;
  }

  setMovingActivity(isMoving) {
    const next = Boolean(isMoving);
    if (this.isMovingActivity === next) return;
    this.isMovingActivity = next;
    if (this.ctx && this.waterMode !== 'land') {
      this._applyMixGains(0.45);
    }
  }

  setUnderwater(underwater) {
    this.setWaterMode(underwater ? 'underwater' : 'land', this.depthRatio);
  }

  _connectToBusWithPan(node, targetBus, pan = 0, worldPos = null) {
    if (!targetBus || !this.ctx) return;
    let finalPan = Number.isFinite(Number(pan)) ? Number(pan) : 0;
    let distAtten = 1.0;

    if (worldPos && Number.isFinite(Number(worldPos.x)) && Number.isFinite(Number(worldPos.z))) {
      const lx = this.listenerPos ? (Number(this.listenerPos.x) || 0) : 0;
      const ly = this.listenerPos ? (Number(this.listenerPos.y) || 0) : 0;
      const lz = this.listenerPos ? (Number(this.listenerPos.z) || 0) : 0;
      const dx = Number(worldPos.x) - lx;
      const dy = (Number(worldPos.y) || 0) - ly;
      const dz = Number(worldPos.z) - lz;
      const dist = Math.hypot(dx, dy, dz);
      distAtten = 5.0 / (5.0 + 0.9 * Math.max(0, dist - 5.0));
      if (Math.abs(finalPan) < 0.01 && dist > 0.1) {
        finalPan = Math.max(-0.75, Math.min(0.75, dx / Math.max(6.0, dist)));
      }
    }

    let curNode = node;
    if (distAtten < 0.96) {
      const attenGain = this.ctx.createGain();
      attenGain.gain.value = Math.max(0.02, Math.min(1.0, distAtten));
      curNode.connect(attenGain);
      curNode = attenGain;
    }

    if (this.ctx.createStereoPanner && Math.abs(finalPan) > 0.015) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, finalPan));
      curNode.connect(panner);
      panner.connect(targetBus);
    } else {
      curNode.connect(targetBus);
    }
  }

  // 심신안정을 돕는 부드러운 벨벳 크리스탈 워터-벨 단음 (따뜻한 배음과 실크 어택·명상 리버브 여운)
  _playWarmChimeNote(freq, volume = 0.05, duration = 0.48, pan = 0, bus = null, worldPos = null) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const outBus = bus || this.sfxBus;
    const safeDur = Math.max(0.16, duration);

    const osc = this.ctx.createOscillator();
    const harmOsc = this.ctx.createOscillator();
    const harmGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.002, now + safeDur);

    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(freq * 2.0, now);
    harmGain.gain.setValueAtTime(0.11, now);
    harmGain.gain.exponentialRampToValueAtTime(0.008, now + Math.min(0.28, safeDur * 0.65));

    filter.type = 'lowpass';
    filter.frequency.value = Math.min(1320, freq * 2.1);
    filter.Q.value = 0.42;

    const atk = Math.min(0.036, safeDur * 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    osc.connect(filter);
    harmOsc.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    this._connectToBusWithPan(gain, outBus, pan, worldPos);

    osc.start(now);
    harmOsc.start(now);
    osc.stop(now + safeDur + 0.04);
    harmOsc.stop(now + Math.min(0.32, safeDur) + 0.04);
  }

  // 실제 바닷속 공기방울의 Minnaert 음향 공명(상승 피치 처프 + 맑은 물방울 배음)을 재현한 투명한 수중 물방울 합성
  playOrganicBubble({
    baseFreq = 320,
    endMult = 1.52,
    duration = 0.14,
    volume = 0.045,
    pan = 0,
    cutoff = 1680,
    q = 0.72,
    bus = null,
    worldPos = null
  } = {}) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const outBus = bus || this.sfxBus;
    const safeDur = Math.max(0.08, Math.min(0.32, duration));
    const chirpMult = Math.min(1.85, Math.max(1.12, endMult));

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const overGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, baseFreq * chirpMult), now + safeDur);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(baseFreq * 2.04, now);
    overtone.frequency.exponentialRampToValueAtTime(Math.max(240, baseFreq * chirpMult * 1.92), now + safeDur);
    overGain.gain.setValueAtTime(0.14, now);
    overGain.gain.exponentialRampToValueAtTime(0.008, now + safeDur * 0.75);

    filter.type = 'lowpass';
    filter.frequency.value = Math.min(1950, Math.max(920, cutoff));
    filter.Q.value = Math.min(0.95, q);

    const atk = Math.min(0.022, safeDur * 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.075, volume), now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    osc.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    this._connectToBusWithPan(gain, outBus, pan, worldPos);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + safeDur + 0.03);
    overtone.stop(now + safeDur + 0.03);
  }

  // 바닷속 및 메인 공간에서 투명하고 입체적으로 피어오르는 은은한 물종 · 공간 울림 & 물방울 공명
  _scheduleDeepBubbles() {
    if (this.bubbleTimer) {
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    const pentatonicPool = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33];
    const loop = () => {
      const targetBubbles = typeof this._targetBubblesGain === 'number'
        ? this._targetBubblesGain
        : (this.bubblesBus ? this.bubblesBus.gain.value : 0);

      if (
        !this._isBackgrounded &&
        !this.isLoadingScreenMode &&
        this.ctx &&
        this.enabled &&
        !this.userMuted &&
        this.bubblesBus &&
        (targetBubbles > 0.02 || this.bubblesBus.gain.value > 0.02)
      ) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 3.2 + Math.random() * 7.5;
        const worldPos = {
          x: this.listenerPos.x + Math.cos(angle) * dist,
          y: this.listenerPos.y + (Math.random() - 0.25) * 2.2,
          z: this.listenerPos.z + Math.sin(angle) * dist
        };
        const pan = Math.cos(angle) * 0.62;
        const isUnder = this.waterMode === 'underwater';

        if (isUnder) {
          const bubbleCount = this.isMovingActivity ? 2 : 1;
          const baseStart = 230 + Math.random() * 180;
          for (let b = 0; b < bubbleCount; b++) {
            const delayMs = b * (85 + Math.random() * 65);
            setTimeout(() => {
              if (!this.ctx || !this.enabled || this._isBackgrounded || this.waterMode !== 'underwater') return;
              const bf = baseStart * Math.pow(1.16, b) * (0.94 + Math.random() * 0.12);
              this.playOrganicBubble({
                baseFreq: bf,
                endMult: 1.44 + Math.random() * 0.22,
                duration: 0.10 + Math.random() * 0.06,
                volume: (this.isMovingActivity ? 0.036 : 0.028) * (1 - b * 0.15),
                pan: Math.max(-0.8, Math.min(0.8, pan + (Math.random() - 0.5) * 0.18)),
                cutoff: 1450,
                bus: this.bubblesBus,
                worldPos
              });
            }, delayMs);
          }
        }

        // 은은한 물종(크리스탈 워터-벨) + 공간 울림
        if (!isUnder || Math.random() < 0.62) {
          const freq = pentatonicPool[Math.floor(Math.random() * pentatonicPool.length)];
          const vol = isUnder ? (this.isMovingActivity ? 0.044 : 0.034) : 0.036;
          this._playWarmChimeNote(freq, vol, 0.62, pan, this.bubblesBus, worldPos);
        }
      }
      const nextDelay = this.isMovingActivity
        ? (2600 + Math.random() * 1800)
        : (3800 + Math.random() * 2600);
      this.bubbleTimer = setTimeout(loop, nextDelay);
    };
    this.bubbleTimer = setTimeout(loop, 900);
  }

  // 수면 위 수영으로 움직일 때만 맑은 물결 알갱이가 가볍게 찰박이는 소리 (바람 노이즈 0%)
  _scheduleSurfaceLapping() {
    if (this.surfaceLapTimer) {
      clearTimeout(this.surfaceLapTimer);
      this.surfaceLapTimer = null;
    }
    const loop = () => {
      const clip = this.gentleWaveClips && this.gentleWaveClips[0];
      if (!this._isBackgrounded && !this.isLoadingScreenMode && this.ctx && this.enabled && this.waterMode === 'surface' && this.isMovingActivity && this.surfaceLapBus && clip) {
        const now = this.ctx.currentTime;
        const pan = (Math.random() - 0.5) * 0.45;
        const src = this.ctx.createBufferSource();
        src.buffer = clip;
        src.playbackRate.value = 1.15 + Math.random() * 0.12;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.90);

        src.connect(g);
        this._connectToBusWithPan(g, this.surfaceLapBus, pan);
        src.start(now, 0.18, 0.95);
      }
      const delayMs = this.isMovingActivity ? (2600 + Math.random() * 1600) : (4500 + Math.random() * 2000);
      this.surfaceLapTimer = setTimeout(loop, delayMs);
    };
    this.surfaceLapTimer = setTimeout(loop, 1200);
  }

  // 물속 명상 싱잉볼 소리 비활성화 (사용자 요청으로 모든 공간에서 싱잉볼 제거)
  _scheduleSingingBowl() {
    if (this.bowlTimer) {
      clearTimeout(this.bowlTimer);
      this.bowlTimer = null;
    }
  }

  _playSingingBowlTone() {
    // 싱잉볼 소리 제거됨
  }

  // 심해 협곡과 바다 저편에서 유영하듯 들려오는 3D 혹등고래 노래
  _scheduleWhaleSong() {
    if (this.whaleTimer) {
      clearTimeout(this.whaleTimer);
      this.whaleTimer = null;
    }
    const loop = () => {
      const targetWhale = typeof this._targetWhaleGain === 'number'
        ? this._targetWhaleGain
        : (this.whaleBus ? this.whaleBus.gain.value : 0);

      if (
        !this._isBackgrounded &&
        !this.isLoadingScreenMode &&
        this.ctx &&
        this.enabled &&
        !this.userMuted &&
        this.whaleBus &&
        (targetWhale > 0.02 || this.whaleBus.gain.value > 0.02) &&
        (this.waterMode === 'underwater' || !this.autoEnv)
      ) {
        this._playDistantWhaleCall(0.085 + Math.random() * 0.018);
      }
      this.whaleTimer = setTimeout(loop, 13500 + Math.random() * 8500);
    };
    this.whaleTimer = setTimeout(loop, 3200);
  }

  _playDistantWhaleCall(volume = 0.085, isEchoReply = false, customBus = null) {
    if (!this.ctx || !this.enabled || this._isBackgrounded || !this.whaleEchoInput) return;
    const now = this.ctx.currentTime;
    const angle = Math.random() * Math.PI * 2;
    const worldPos = {
      x: this.listenerPos.x + Math.cos(angle) * 18,
      y: this.listenerPos.y - 4,
      z: this.listenerPos.z + Math.sin(angle) * 18
    };

    const isSigh = Math.random() > 0.42;
    const dur = isEchoReply ? 4.0 : (isSigh ? 5.4 : 5.8);
    const startF = isSigh ? (310 + Math.random() * 45) : (220 + Math.random() * 32);
    const midF = isSigh ? (230 + Math.random() * 26) : (285 + Math.random() * 34);
    const endF = isSigh ? (175 + Math.random() * 20) : (192 + Math.random() * 22);

    const f0Osc = this.ctx.createOscillator();
    const overtoneOsc = this.ctx.createOscillator();
    const overtoneGain = this.ctx.createGain();
    const formantFilter = this.ctx.createBiquadFilter();
    const envGain = this.ctx.createGain();

    f0Osc.type = 'sine';
    overtoneOsc.type = 'sine';

    f0Osc.frequency.setValueAtTime(startF, now);
    f0Osc.frequency.exponentialRampToValueAtTime(midF, now + dur * 0.48);
    f0Osc.frequency.exponentialRampToValueAtTime(endF, now + dur);

    overtoneOsc.frequency.setValueAtTime(startF * 2.0, now);
    overtoneOsc.frequency.exponentialRampToValueAtTime(midF * 2.0, now + dur * 0.48);
    overtoneOsc.frequency.exponentialRampToValueAtTime(endF * 2.0, now + dur);

    overtoneGain.gain.setValueAtTime(0.36, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.08, now + dur);

    formantFilter.type = 'lowpass';
    formantFilter.frequency.setValueAtTime(780, now);
    formantFilter.frequency.exponentialRampToValueAtTime(540, now + dur * 0.55);
    formantFilter.frequency.exponentialRampToValueAtTime(340, now + dur);
    formantFilter.Q.value = 0.65;

    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(volume * 0.85, now + dur * 0.32);
    envGain.gain.linearRampToValueAtTime(volume * 0.55, now + dur * 0.68);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    f0Osc.connect(formantFilter);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(formantFilter);
    formantFilter.connect(envGain);

    const targetBus = customBus || this.whaleEchoInput;
    this._connectToBusWithPan(envGain, targetBus, Math.cos(angle) * 0.75, worldPos);

    f0Osc.start(now);
    overtoneOsc.start(now);
    f0Osc.stop(now + dur + 0.06);
    overtoneOsc.stop(now + dur + 0.06);

    if (!isEchoReply && !customBus && Math.random() < 0.50) {
      setTimeout(() => {
        if (this.ctx && this.enabled && !this._isBackgrounded && this.whaleBus && (this.whaleBus.gain.value > 0.02 || (this._targetWhaleGain || 0) > 0.02)) {
          this._playDistantWhaleCall(volume * 0.32, true);
        }
      }, 2600);
    }
  }

  playSoftBubble(vol = 0.04) {
    this._playWarmChimeNote(330 + Math.random() * 40, Math.min(0.045, vol * 0.55), 0.30, (Math.random() - 0.5) * 0.3);
  }

  // 해변에서 물속 입수·잠수·수면 부상 시: 경쾌하고 청량한 실제 물결 '첨벙~ 찰박!' 입체 물소리 합성
  playSplash(enteringWater = true, worldPos = null, mode = 'dive') {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    const isBeachEntry = Boolean(enteringWater && mode === 'beach_entry');

    // 1) 물살이 갈라지며 안기는 수면 스플래시 레이어 (백색 치찰음 없이 둥글고 맑은 물결 질감)
    if (this.velvetBuffer || this.waterBuffer) {
      const spraySrc = this.ctx.createBufferSource();
      spraySrc.buffer = this.velvetBuffer || this.waterBuffer;
      spraySrc.playbackRate.value = enteringWater ? (isBeachEntry ? 1.04 : 0.92) : 1.08;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(enteringWater ? (isBeachEntry ? 780 : 660) : 720, now);
      bp.frequency.exponentialRampToValueAtTime(enteringWater ? 340 : 880, now + 0.34);
      bp.Q.value = 0.68;

      const sprayGain = this.ctx.createGain();
      const sprayPeak = enteringWater ? (isBeachEntry ? 0.082 : 0.064) : 0.052;
      sprayGain.gain.setValueAtTime(0.0001, now);
      sprayGain.gain.linearRampToValueAtTime(sprayPeak, now + 0.022);
      sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      spraySrc.connect(bp);
      bp.connect(sprayGain);
      this._connectToBusWithPan(sprayGain, this.sfxBus, 0, worldPos);
      spraySrc.start(now, Math.random() * 3.5, 0.44);

      // 포근하게 감싸는 중저역 물결 잔향 레이어
      const washSrc = this.ctx.createBufferSource();
      washSrc.buffer = this.waterBuffer || this.velvetBuffer;
      washSrc.playbackRate.value = enteringWater ? 0.88 : 1.02;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(enteringWater ? 540 : 400, now);
      lp.frequency.exponentialRampToValueAtTime(enteringWater ? 190 : 560, now + 0.65);
      lp.Q.value = 0.45;

      const washGain = this.ctx.createGain();
      washGain.gain.setValueAtTime(0.0001, now);
      washGain.gain.linearRampToValueAtTime(enteringWater ? 0.112 : 0.084, now + 0.070);
      washGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      washSrc.connect(lp);
      lp.connect(washGain);
      this._connectToBusWithPan(washGain, this.sfxBus, 0, worldPos);
      washSrc.start(now, Math.random() * 4.0, 0.74);
    }

    // 2) '첨-' 수면 가르기 묵직하고 둥근 물체적 울림 (입수 시)
    if (enteringWater) {
      const plungeOsc = this.ctx.createOscillator();
      const plungeLp = this.ctx.createBiquadFilter();
      const plungeGain = this.ctx.createGain();

      plungeOsc.type = 'sine';
      plungeOsc.frequency.setValueAtTime(isBeachEntry ? 192 : 168, now);
      plungeOsc.frequency.exponentialRampToValueAtTime(76, now + 0.145);

      plungeLp.type = 'lowpass';
      plungeLp.frequency.value = 440;

      plungeGain.gain.setValueAtTime(0.0001, now);
      plungeGain.gain.linearRampToValueAtTime(isBeachEntry ? 0.095 : 0.075, now + 0.012);
      plungeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      plungeOsc.connect(plungeLp);
      plungeLp.connect(plungeGain);
      this._connectToBusWithPan(plungeGain, this.sfxBus, 0, worldPos);
      plungeOsc.start(now);
      plungeOsc.stop(now + 0.18);
    }

    // 3) '-벙! 퐁~' 물방울 공기주머니(Minnaert 공명) 상향 피치 스윕으로 생생한 첨벙 질감 완성!
    const plops = enteringWater
      ? [
          { delay: 0.028, f0: isBeachEntry ? 152 : 136, f1: isBeachEntry ? 348 : 305, dur: 0.118, vol: isBeachEntry ? 0.088 : 0.068, pan: -0.06 },
          { delay: 0.102, f0: 238, f1: 505, dur: 0.092, vol: isBeachEntry ? 0.056 : 0.042, pan: 0.09 },
          { delay: 0.178, f0: 325, f1: 635, dur: 0.074, vol: isBeachEntry ? 0.034 : 0.026, pan: -0.04 }
        ]
      : [
          { delay: 0.015, f0: 245, f1: 455, dur: 0.092, vol: 0.050, pan: -0.05 },
          { delay: 0.088, f0: 340, f1: 590, dur: 0.075, vol: 0.032, pan: 0.06 }
        ];

    for (let i = 0; i < plops.length; i++) {
      const p = plops[i];
      const t0 = now + p.delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(p.f1, t0 + p.dur);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(p.vol, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.dur);

      osc.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, p.pan, worldPos);
      osc.start(t0);
      osc.stop(t0 + p.dur + 0.02);
    }
  }

  // 물고기 쓰다듬기(친밀도 +1): 둔탁한 소리 대신 다정하고 몽글몽글하게 퍼지는 크리스탈 칼림바 화음 + 물결 쓰다듬기!
  playFishTouch(worldPos = null) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    // G4(392Hz) · B4(493.9Hz) · D5(587.3Hz) 따뜻한 장3화음 벨벳 차임
    const warmChord = [
      { freq: 392.00, vol: 0.052, dur: 0.44, delay: 0.00, pan: -0.08 },
      { freq: 493.88, vol: 0.042, dur: 0.48, delay: 0.045, pan: 0.08 },
      { freq: 587.33, vol: 0.036, dur: 0.54, delay: 0.090, pan: 0.00 }
    ];

    warmChord.forEach(note => {
      const t0 = now + note.delay;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(note.freq * 1.004, t0 + note.dur);

      filter.type = 'lowpass';
      filter.frequency.value = 1280;
      filter.Q.value = 0.45;

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(note.vol, t0 + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);

      osc.connect(filter);
      filter.connect(gain);
      this._connectToBusWithPan(gain, this.sfxBus, note.pan, worldPos);

      osc.start(t0);
      osc.stop(t0 + note.dur + 0.03);
    });

    // 손끝으로 부드러운 물결을 살포시 쓰다듬는 비단결 질감
    if (this.velvetBuffer) {
      const caress = this.ctx.createBufferSource();
      caress.buffer = this.velvetBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      lp.Q.value = 0.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      caress.connect(lp);
      lp.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
      caress.start(now, Math.random() * 5.0, 0.32);
    }
  }

  // 함께 유영하기 시작 시 은은하게 펼쳐지는 하프 물결 화음
  playSwimTogetherStart(worldPos = null) {
    if (!this.ensureReady()) return;
    [329.63, 392.00, 493.88, 659.25].forEach((freq, idx) => {
      setTimeout(() => {
        this._playWarmChimeNote(freq, 0.045 - idx * 0.005, 0.62, (idx - 1.5) * 0.15, this.sfxBus, worldPos);
      }, idx * 125);
    });
  }

  // 단짝 보내기 시 아쉬움과 평온함을 담은 부드러운 하강 차임
  playBuddyDismiss(worldPos = null) {
    if (!this.ensureReady()) return;
    [523.25, 440.00, 349.23].forEach((freq, idx) => {
      setTimeout(() => {
        this._playWarmChimeNote(freq, 0.044 - idx * 0.006, 0.60, (idx - 1) * 0.14, this.sfxBus, worldPos);
      }, idx * 140);
    });
  }

  // 공기방울 고리·단짝 부르기 시 영롱하고 여유로운 물종 아르페지오
  playBubbleRing(worldPos = null) {
    if (!this.ensureReady()) return;
    [349.23, 440.00, 523.25].forEach((freq, idx) => {
      setTimeout(() => {
        this._playWarmChimeNote(freq, 0.052 - idx * 0.006, 0.55, (idx - 1) * 0.16, this.sfxBus, worldPos);
      }, idx * 135);
    });
  }

  playShellDrop(isPickup = false) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const f0 = isPickup ? 480 : 560;
    const f1 = isPickup ? 590 : 440;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + 0.10);

    filter.type = 'lowpass';
    filter.frequency.value = 1050;
    filter.Q.value = 0.6;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playTowelRustle() {
    if (!this.ensureReady() || !this.velvetBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.velvetBuffer;
    src.playbackRate.value = 1.15;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.linearRampToValueAtTime(520, now + 0.26);
    bp.Q.value = 0.65;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 4.0, 0.30);
  }

  // 해변 모래사장을 걸을 때 작고 보드랍게 들리는 '사각.. 사각..' 모래 발자국 소리 (리버브 없는 드라이 연결)
  playSandFootstep(isLeftFoot = true, speedRatio = 1.0, isDampSand = false) {
    if (!this.ctx || !this.enabled || this.userMuted || !this.masterGain) return;
    if (!this.sandStepClips || this.sandStepClips.length === 0) return;

    const nowMs = Date.now();
    if (nowMs - (this._lastSandStepAt || 0) < 175) return;
    this._lastSandStepAt = nowMs;

    const now = this.ctx.currentTime;
    const clipIdx = (this._sandStepVariant++) % this.sandStepClips.length;
    const src = this.ctx.createBufferSource();
    src.buffer = this.sandStepClips[clipIdx];

    // 왼발·오른발 미세 피치 교차 및 젖은 물가 모래/보송한 모래 질감 차이 반영
    const baseRate = isLeftFoot ? 0.96 : 1.04;
    const dampOffset = isDampSand ? -0.07 : 0.0;
    src.playbackRate.setValueAtTime(baseRate + dampOffset + (Math.random() - 0.5) * 0.06, now);

    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = isDampSand ? 1950 : 2250;
    toneFilter.Q.value = 0.42;

    // 부드러워진 파도 소리와 조화되도록 은은하고 보드라운 볼륨(0.020 ~ 0.032)으로 재생
    const clampedSpeed = Math.max(0.35, Math.min(1.0, speedRatio));
    const stepVol = (0.020 + clampedSpeed * 0.011) * (0.92 + Math.random() * 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(stepVol, now);

    src.connect(toneFilter);
    toneFilter.connect(gain);
    this._connectToBusWithPan(gain, this.masterGain, isLeftFoot ? -0.07 : 0.07);
    src.start(now);
  }

  // UI 버튼 터치 시: 물방울 보글거림 없이 아주 정갈하고 포근한 우드 마림바 터치음
  playPop() {
    if (!this.ensureReady()) return;
    this._playWarmChimeNote(440 + Math.random() * 24, 0.036, 0.14, 0);
  }

  // 보물 획득·영롱 바다유리 선물 시 맑은 크리스탈 벨 화음
  playTreasureChime(worldPos = null) {
    if (!this.ensureReady()) return;
    [392.00, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      setTimeout(() => {
        this._playWarmChimeNote(freq, 0.062 - idx * 0.008, 0.65, (idx - 1.5) * 0.14, this.sfxBus, worldPos);
      }, idx * 120);
    });
    this._playSingingBowlTone(288.0, 0.020);
  }

  playCoopWhaleBubble(worldPos = null) {
    if (!this.ensureReady()) return;
    [293.66, 369.99, 440.00, 587.33].forEach((freq, idx) => {
      setTimeout(() => {
        this._playWarmChimeNote(freq, 0.055 - idx * 0.006, 0.68, (idx - 1.5) * 0.18, this.sfxBus, worldPos);
      }, idx * 130);
    });
    this._playDistantWhaleCall(0.058);
  }

  // 바다의 기적 시작 시: 해변에서는 순수 파도 소리만 유지하고, 물 위·물속에서만 은은한 차임벨 1회 재생
  playMiracleSound(type = 'bluetears') {
    if (!this.ensureReady() || this.waterMode === 'land') return;
    const chords = type === 'whalebreach'
      ? [440.00, 554.37, 659.25]
      : type === 'jellyparade'
      ? [493.88, 622.25, 739.99]
      : [523.25, 659.25, 783.99];
    chords.forEach((freq, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled) return;
        this._playWarmChimeNote(freq, 0.034 - idx * 0.005, 0.48, (idx - 1) * 0.12, this.sfxBus);
      }, idx * 85);
    });
    this._playSingingBowlTone(type === 'whalebreach' ? 220.0 : 246.94, 0.018);
  }

  playTimerComplete(isSleepMode = false) {
    if (!this.ctx || !this.enabled) return;
    if (isSleepMode && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.14, now + 3.5);
      return;
    }
    this._playSingingBowlTone(243.0, 0.038);
    setTimeout(() => this.playBubbleRing(), 280);
  }

  setSecretSpotAudio(spotId) {
    const next = spotId || null;
    if (this.currentSpotId === next) return;
    this.currentSpotId = next;
    this._lastOcarinaFreq = 0;
    this._lastCelloFreq = 0;

    if (this.caveDropTimer) {
      clearTimeout(this.caveDropTimer);
      this.caveDropTimer = null;
    }
    if (this.spotThemeTimer) {
      clearTimeout(this.spotThemeTimer);
      this.spotThemeTimer = null;
    }

    // =========================================================================
    // 4대 비밀명소 전용 — 각각 완전히 다른 악기 편성과 잔잔·차분하고 신비로운 물속 힐링 연주곡
    //   1) coral_garden : 어쿠스틱 펠트 피아노 + 앤티크 실버 오르골 + 따뜻한 체임버 스트링 (16마디 서정 왈츠)
    //   2) blue_cave    : 수중 크리스탈 셀레스타 + 달빛 콘서트 하프 + 아쿠아 빛무리 패드 (F Lydian 신비 수중 자장가)
    //   3) kelp_forest  : 따뜻한 수중 일렉트릭 피아노(Rhodes) + 우드 칼림바 + 햇살 해류 패드 & 나일론 하프기타 (G Lydian 수중 정원)
    //   4) sea_of_light : D Kurd 명상 핸드팬(행드럼) + 무중력 성운 코러스 패드 + 은하수 별빛 쉬머 사운드배스
    // =========================================================================
    const themeConfigs = {
      coral_garden: {
        id: 'coral_garden',
        style: 'felt_piano_waltz',
        title: '윤슬 산호 정원의 펠트 피아노와 오르골 왈츠',
        stepMs: 800, // 3/4박자 서정 피아노 왈츠 (48박 = 16마디 A·B 파트 완결형 연주곡)
        filterHz: 3500,
        jitterMs: 22,
        // 16마디 코드 진행: A파트(맑은 햇살 윤슬) -> B파트(체임버 스트링 합류 & 아련한 Bbm6 감성 클라이맥스)
        waltzBars: [
          // [A파트: 1~8마디]
          { bass: 174.61, mid: 261.63, top: 329.63, strings: null },                           // 1. FMaj9
          { bass: 164.81, mid: 261.63, top: 392.00, strings: null },                           // 2. Cadd9/E
          { bass: 146.83, mid: 220.00, top: 349.23, strings: null },                           // 3. Dm11
          { bass: 130.81, mid: 220.00, top: 329.63, strings: null },                           // 4. Am7/C
          { bass: 116.54, mid: 220.00, top: 293.66, strings: null },                           // 5. BbMaj9
          { bass: 110.00, mid: 220.00, top: 349.23, strings: null },                           // 6. FMaj7/A
          { bass: 98.00,  mid: 196.00, top: 293.66, strings: null },                           // 7. Gm9
          { bass: 130.81, mid: 233.08, top: 349.23, strings: null },                           // 8. C13sus4
          // [B파트: 9~16마디 — 따뜻한 실내악 현악 앙상블 협연]
          { bass: 116.54, mid: 220.00, top: 349.23, strings: [233.08, 293.66, 349.23] },       // 9. BbMaj9
          { bass: 130.81, mid: 233.08, top: 329.63, strings: [233.08, 329.63, 392.00] },       // 10. C9/Bb
          { bass: 110.00, mid: 196.00, top: 329.63, strings: [220.00, 261.63, 329.63] },       // 11. Am7
          { bass: 146.83, mid: 220.00, top: 329.63, strings: [220.00, 293.66, 349.23] },       // 12. Dm9
          { bass: 98.00,  mid: 220.00, top: 293.66, strings: [196.00, 261.63, 349.23] },       // 13. Gm11
          { bass: 116.54, mid: 207.65, top: 293.66, strings: [233.08, 277.18, 349.23] },       // 14. Bbm6 (서정적 노스탤지어)
          { bass: 130.81, mid: 261.63, top: 349.23, strings: [261.63, 329.63, 440.00] },       // 15. FMaj9/C
          { bass: 174.61, mid: 261.63, top: 329.63, strings: [174.61, 261.63, 349.23] }        // 16. FMaj9
        ],
        // 오른손 펠트 피아노 서정 주선율 (48박, 0은 여운 유지)
        pianoMelody: [
          // A파트 (1~8마디)
          523.25, 0,      659.25,   // 1: C5 - - E5
          783.99, 659.25, 587.33,   // 2: G5 - E5 - D5
          523.25, 0,      440.00,   // 3: C5 - - A4
          523.25, 587.33, 659.25,   // 4: C5 - D5 - E5
          587.33, 0,      523.25,   // 5: D5 - - C5
          440.00, 523.25, 698.46,   // 6: A4 - C5 - F5
          659.25, 587.33, 440.00,   // 7: E5 - D5 - A4
          587.33, 0,      523.25,   // 8: D5 - - C5
          // B파트 (9~16마디: 한 옥타브 위로 비상했다가 따스하게 내려앉는 클라이맥스)
          698.46, 0,      880.00,   // 9: F5 - - A5
          783.99, 698.46, 659.25,   // 10: G5 - F5 - E5
          659.25, 0,      783.99,   // 11: E5 - - G5
          698.46, 659.25, 587.33,   // 12: F5 - E5 - D5
          587.33, 698.46, 880.00,   // 13: D5 - F5 - A5
          830.61, 698.46, 587.33,   // 14: Ab5(G#5, Bbm6의 7음 감성!) - F5 - D5
          523.25, 659.25, 587.33,   // 15: C5 - E5 - D5
          523.25, 0,      0         // 16: C5 여운
        ],
        // 여백에서 영롱하게 화답하는 앤티크 오르골 대선율 (48박)
        musicBoxSparkle: [
          0,      1046.50, 0,       0,      0,       0,
          0,      880.00,  1046.50, 0,      0,       0,
          0,      880.00,  0,       0,      0,       1046.50,
          0,      0,       0,       0,      783.99,  880.00,
          0,      1174.66, 0,       0,      1046.50, 0,
          0,      1046.50, 0,       0,      880.00,  0,
          0,      0,       0,       0,      0,       830.61,
          0,      783.99,  0,       1046.50, 1318.51, 0
        ]
      },

      blue_cave: {
        id: 'blue_cave',
        style: 'crystal_aqua_lullaby',
        title: '달빛 수정 신전의 투명한 수중 셀레스타와 달빛 하프',
        stepMs: 1320, // 잔잔하고 차분하게 유영하는 32스텝(8마디 × 4박) F Lydian 신비 물속 자장가 (단조·슬픈 느낌 0%)
        filterHz: 3100,
        jitterMs: 32,
        sanctuarySteps: [
          // 1마디: FMaj9 (맑은 물속으로 포근히 스며드는 달빛 윤슬)
          { pad: [87.31, 174.61, 261.63, 329.63],  harp: [261.63, 392.00], celesta: 659.25, drop: 0 },
          { pad: null,                             harp: [329.63, 440.00], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [392.00],         celesta: 783.99, drop: 0 },
          { pad: null,                             harp: [329.63],         celesta: 0,      drop: 1046.50 },
          // 2마디: Cadd9/E (투명한 수정 기둥 사이를 흐르는 고요한 물결)
          { pad: [82.41, 164.81, 261.63, 392.00],  harp: [261.63, 392.00], celesta: 587.33, drop: 0 },
          { pad: null,                             harp: [293.66, 440.00], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [392.00],         celesta: 659.25, drop: 0 },
          { pad: null,                             harp: [293.66],         celesta: 0,      drop: 0 },
          // 3마디: BbMaj7(#11) (신비롭고 몽환적인 리디안 수중 빛무리)
          { pad: [116.54, 174.61, 293.66, 329.63], harp: [233.08, 349.23], celesta: 880.00, drop: 0 },
          { pad: null,                             harp: [293.66, 440.00], celesta: 0,      drop: 1318.51 },
          { pad: null,                             harp: [329.63],         celesta: 783.99, drop: 0 },
          { pad: null,                             harp: [293.66],         celesta: 659.25, drop: 0 },
          // 4마디: F6/9 (차분하고 평화롭게 감싸 안는 물의 호흡)
          { pad: [87.31, 220.00, 293.66, 392.00],  harp: [261.63, 349.23], celesta: 587.33, drop: 0 },
          { pad: null,                             harp: [392.00, 523.25], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [349.23],         celesta: 0,      drop: 880.00 },
          { pad: null,                             harp: [293.66],         celesta: 0,      drop: 0 },
          // 5마디: BbMaj9 (따뜻하고 영롱하게 떠오르는 진주빛 거품)
          { pad: [116.54, 220.00, 293.66, 349.23], harp: [233.08, 349.23], celesta: 698.46, drop: 0 },
          { pad: null,                             harp: [293.66, 440.00], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [349.23],         celesta: 880.00, drop: 0 },
          { pad: null,                             harp: [440.00],         celesta: 783.99, drop: 0 },
          // 6마디: FMaj9/A (부드럽게 부유하는 무중력 평온)
          { pad: [110.00, 261.63, 329.63, 392.00], harp: [261.63, 392.00], celesta: 659.25, drop: 0 },
          { pad: null,                             harp: [329.63, 523.25], celesta: 0,      drop: 1046.50 },
          { pad: null,                             harp: [392.00],         celesta: 587.33, drop: 0 },
          { pad: null,                             harp: [329.63],         celesta: 0,      drop: 0 },
          // 7마디: G6add9 (밝고 투명하게 빛나는 수중 프리즘)
          { pad: [98.00, 196.00, 246.94, 329.63],  harp: [246.94, 392.00], celesta: 659.25, drop: 0 },
          { pad: null,                             harp: [293.66, 440.00], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [392.00],         celesta: 783.99, drop: 0 },
          { pad: null,                             harp: [329.63],         celesta: 0,      drop: 1174.66 },
          // 8마디: C9sus4 (고요하고 아늑한 수중 메아리 마무리)
          { pad: [130.81, 196.00, 233.08, 293.66], harp: [261.63, 392.00], celesta: 587.33, drop: 0 },
          { pad: null,                             harp: [293.66, 440.00], celesta: 0,      drop: 0 },
          { pad: null,                             harp: [349.23],         celesta: 523.25, drop: 0 },
          { pad: null,                             harp: [261.63],         celesta: 0,      drop: 0 }
        ]
      },

      kelp_forest: {
        id: 'kelp_forest',
        style: 'sunlit_kelp_ambient',
        title: '햇살 해초 숲의 수중 일렉트릭 피아노와 칼림바 물결',
        stepMs: 1240, // 32스텝(8마디 × 4박) 슬픔 0%의 따뜻하고 신비로운 G Lydian 수중 아쿠아리움 힐링곡
        filterHz: 3000,
        jitterMs: 26,
        forestSteps: [
          // 1마디: GMaj9 (초록 해초 잎사귀 위로 부드럽게 쏟아지는 물속 햇살)
          { pad: [98.00, 196.00, 293.66],  epChord: [246.94, 369.99, 440.00], epMel: 587.33, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 783.99, guitar: 293.66 },
          { pad: null,                     epChord: null,                     epMel: 659.25, kalimba: 0,      guitar: 369.99 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 880.00, guitar: 293.66 },
          // 2마디: Dadd9/F# (잔잔한 해류를 따라 천천히 살랑이는 수중 정원)
          { pad: [92.50, 185.00, 293.66],  epChord: [220.00, 329.63, 369.99], epMel: 739.99, kalimba: 0,      guitar: 220.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 880.00, guitar: 293.66 },
          { pad: null,                     epChord: null,                     epMel: 659.25, kalimba: 0,      guitar: 369.99 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 0,      guitar: 293.66 },
          // 3마디: CMaj7(#11) (신비롭고 평온한 에메랄드 수중 공간감)
          { pad: [130.81, 196.00, 293.66], epChord: [246.94, 329.63, 369.99], epMel: 587.33, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 783.99, guitar: 246.94 },
          { pad: null,                     epChord: null,                     epMel: 739.99, kalimba: 0,      guitar: 329.63 },
          { pad: null,                     epChord: null,                     epMel: 659.25, kalimba: 987.77, guitar: 246.94 },
          // 4마디: G6/9 (마음이 편안하게 가라앉는 따스한 물멍 호흡)
          { pad: [98.00, 196.00, 246.94],  epChord: [220.00, 293.66, 329.63], epMel: 587.33, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 659.25, guitar: 293.66 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 783.99, guitar: 329.63 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 0,      guitar: 246.94 },
          // 5마디: CMaj9 (투명한 산소 방울이 빛을 머금고 피어오르는 순간)
          { pad: [130.81, 196.00, 246.94], epChord: [246.94, 293.66, 392.00], epMel: 659.25, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 880.00, guitar: 293.66 },
          { pad: null,                     epChord: null,                     epMel: 783.99, kalimba: 0,      guitar: 392.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 987.77, guitar: 293.66 },
          // 6마디: Gadd9/B (포근하고 부드럽게 유영하는 물고기 떼)
          { pad: [123.47, 196.00, 293.66], epChord: [246.94, 369.99, 392.00], epMel: 739.99, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 783.99, guitar: 293.66 },
          { pad: null,                     epChord: null,                     epMel: 587.33, kalimba: 0,      guitar: 369.99 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 0,      guitar: 246.94 },
          // 7마디: A6sus2 (슬픔 없이 맑고 몽환적으로 열리는 수중 오솔길)
          { pad: [110.00, 164.81, 246.94], epChord: [220.00, 329.63, 369.99], epMel: 659.25, kalimba: 0,      guitar: 220.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 739.99, guitar: 329.63 },
          { pad: null,                     epChord: null,                     epMel: 587.33, kalimba: 0,      guitar: 369.99 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 880.00, guitar: 246.94 },
          // 8마디: D9sus4 (차분하고 잔잔한 여운과 자연스러운 순환)
          { pad: [146.83, 220.00, 293.66], epChord: [196.00, 261.63, 329.63], epMel: 587.33, kalimba: 0,      guitar: 196.00 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 659.25, guitar: 261.63 },
          { pad: null,                     epChord: null,                     epMel: 493.88, kalimba: 0,      guitar: 329.63 },
          { pad: null,                     epChord: null,                     epMel: 0,      kalimba: 0,      guitar: 220.00 }
        ]
      },

      sea_of_light: {
        id: 'sea_of_light',
        style: 'handpan_nebula_meditation',
        title: '심해 은하수의 명상 핸드팬과 성운 코러스',
        stepMs: 1200, // 32스텝(8마디 × 4박) D Kurd 명상 핸드팬 & 성운 보컬 패드 사운드배스
        filterHz: 3400,
        jitterMs: 36,
        nebulaSteps: [
          // 1마디: Dm9 (D Kurd 핸드팬 중앙 'Ding' 울림과 성운의 탄생)
          { pad: { sub: 73.42, voices: [146.83, 220.00, 261.63, 329.63] }, panNotes: [146.83, 349.23], shimmer: 1046.50 },
          { pad: null,                                                     panNotes: [220.00, 440.00], shimmer: 0 },
          { pad: null,                                                     panNotes: [293.66, 523.25], shimmer: 0 },
          { pad: null,                                                     panNotes: [349.23],         shimmer: 1174.66 },
          // 2마디: BbMaj9 (생체발광 해파리 떼의 무중력 유영)
          { pad: { sub: 58.27, voices: [116.54, 174.61, 220.00, 293.66] }, panNotes: [233.08, 440.00], shimmer: 0 },
          { pad: null,                                                     panNotes: [293.66, 523.25], shimmer: 1318.51 },
          { pad: null,                                                     panNotes: [349.23, 587.33], shimmer: 0 },
          { pad: null,                                                     panNotes: [440.00],         shimmer: 0 },
          // 3마디: FMaj9 (어둠 속 따뜻한 은하수 빛줄기)
          { pad: { sub: 87.31, voices: [174.61, 261.63, 329.63, 392.00] }, panNotes: [174.61, 523.25], shimmer: 1046.50 },
          { pad: null,                                                     panNotes: [261.63, 440.00], shimmer: 0 },
          { pad: null,                                                     panNotes: [329.63, 587.33], shimmer: 0 },
          { pad: null,                                                     panNotes: [392.00],         shimmer: 1318.51 },
          // 4마디: C6/9 (광활한 심해 우주의 호흡)
          { pad: { sub: 65.41, voices: [130.81, 196.00, 220.00, 293.66] }, panNotes: [261.63, 523.25], shimmer: 0 },
          { pad: null,                                                     panNotes: [329.63, 392.00], shimmer: 1174.66 },
          { pad: null,                                                     panNotes: [293.66],         shimmer: 0 },
          { pad: null,                                                     panNotes: [220.00],         shimmer: 880.00 },
          // 5마디: Gm11 (깊은 내면으로 침잠하는 명상)
          { pad: { sub: 98.00, voices: [196.00, 233.08, 293.66, 349.23] }, panNotes: [196.00, 466.16], shimmer: 0 },
          { pad: null,                                                     panNotes: [293.66, 587.33], shimmer: 1174.66 },
          { pad: null,                                                     panNotes: [349.23, 523.25], shimmer: 0 },
          { pad: null,                                                     panNotes: [440.00],         shimmer: 0 },
          // 6마디: Dm9/A (별빛 파동의 공명)
          { pad: { sub: 55.00, voices: [146.83, 220.00, 293.66, 329.63] }, panNotes: [146.83, 659.25], shimmer: 1318.51 },
          { pad: null,                                                     panNotes: [293.66, 587.33], shimmer: 0 },
          { pad: null,                                                     panNotes: [349.23, 523.25], shimmer: 1046.50 },
          { pad: null,                                                     panNotes: [440.00],         shimmer: 0 },
          // 7마디: BbMaj7(#11) (초월적인 오로라 커튼)
          { pad: { sub: 58.27, voices: [116.54, 220.00, 261.63, 329.63] }, panNotes: [233.08, 523.25], shimmer: 0 },
          { pad: null,                                                     panNotes: [329.63, 440.00], shimmer: 1046.50 },
          { pad: null,                                                     panNotes: [349.23, 587.33], shimmer: 0 },
          { pad: null,                                                     panNotes: [329.63],         shimmer: 0 },
          // 8마디: A7sus4 -> Dm 귀환 여백 (고요한 성운의 여운)
          { pad: { sub: 55.00, voices: [110.00, 220.00, 293.66, 329.63] }, panNotes: [220.00, 440.00], shimmer: 880.00 },
          { pad: null,                                                     panNotes: [293.66, 349.23], shimmer: 0 },
          { pad: null,                                                     panNotes: [220.00],         shimmer: 1174.66 },
          { pad: null,                                                     panNotes: [],               shimmer: 0 }
        ]
      }
    };

    const chosenTheme = next ? themeConfigs[next] : null;
    this.activeSpotThemeId = chosenTheme ? chosenTheme.id : null;
    this.spotThemeStep = 0;

    if (this.ctx) {
      if (this.spotThemeFilter && chosenTheme) {
        const now = this.ctx.currentTime;
        this.spotThemeFilter.frequency.cancelScheduledValues(now);
        this.spotThemeFilter.frequency.setValueAtTime(this.spotThemeFilter.frequency.value || 3200, now);
        this.spotThemeFilter.frequency.linearRampToValueAtTime(chosenTheme.filterHz || 3400, now + 0.85);
      }
      this._applyMixGains(0.85);
    }

    if (chosenTheme) {
      const cycleLen = chosenTheme.style === 'felt_piano_waltz'
        ? chosenTheme.pianoMelody.length
        : (chosenTheme.style === 'crystal_aqua_lullaby'
            ? chosenTheme.sanctuarySteps.length
            : (chosenTheme.style === 'sunlit_kelp_ambient'
                ? chosenTheme.forestSteps.length
                : chosenTheme.nebulaSteps.length));

      const tickSpotTheme = () => {
        if (this.currentSpotId !== chosenTheme.id) return;
        if (!this._isBackgrounded && this.ctx && this.enabled && !this.userMuted && this.spotThemeBus) {
          this._playSecretSpotThemeStep(chosenTheme, this.spotThemeStep);
          this.spotThemeStep = (this.spotThemeStep + 1) % cycleLen;
        }
        const jitter = (Math.random() - 0.5) * (chosenTheme.jitterMs || 24);
        this.spotThemeTimer = setTimeout(tickSpotTheme, Math.max(420, chosenTheme.stepMs + jitter));
      };
      if (!this._isBackgrounded && this.ctx && this.enabled && !this.userMuted && this.spotThemeBus) {
        this._playSecretSpotThemeStep(chosenTheme, 0);
        this.spotThemeStep = 1 % cycleLen;
      }
      this.spotThemeTimer = setTimeout(tickSpotTheme, chosenTheme.stepMs);
    }

    if (next === 'blue_cave') {
      const scheduleCaveDrop = () => {
        if (this.currentSpotId !== 'blue_cave') return;
        if (this.ctx && this.enabled && this.waterMode === 'underwater') {
          this._playCaveWaterDrop();
        }
        this.caveDropTimer = setTimeout(scheduleCaveDrop, 6800 + Math.random() * 4400);
      };
      this.caveDropTimer = setTimeout(scheduleCaveDrop, 1600);
    }
  }

  _playSecretSpotThemeStep(theme, stepIdx) {
    if (!this.ctx || !this.enabled || !this.spotThemeBus) return;

    if (theme.style === 'felt_piano_waltz') {
      // =======================================================================
      // [1. 산호 정원] 어쿠스틱 펠트 피아노 왈츠 + 앤티크 실버 오르골 + 체임버 스트링
      // =======================================================================
      const beatInBar = stepIdx % 3;
      const barIdx = Math.floor(stepIdx / 3) % theme.waltzBars.length;
      const bar = theme.waltzBars[barIdx];

      if (beatInBar === 0) {
        // 1박: 따뜻한 피아노 왼손 베이스 현 울림 (+ B파트에서는 실내악 현악 앙상블 스웰)
        this._playFeltPianoNote(bar.bass, 0.042, 2.55, -0.22, 0.0);
        if (Array.isArray(bar.strings)) {
          this._playWarmChamberStrings(bar.strings, 2.55);
        }
      } else if (beatInBar === 1) {
        // 2박: 왼손 내성 화음 터치
        this._playFeltPianoNote(bar.mid, 0.026, 1.75, -0.08, 0.02);
      } else {
        // 3박: 왼손 상성 텐션 터치
        this._playFeltPianoNote(bar.top, 0.024, 1.55, 0.06, 0.02);
      }

      // 오른손 서정 피아노 주선율 (연주자의 미세한 루바토 감정 표현 반영)
      const melFreq = theme.pianoMelody[stepIdx % theme.pianoMelody.length];
      if (melFreq && melFreq > 0) {
        const vel = beatInBar === 0 ? 0.048 : 0.038;
        const rubato = beatInBar === 0 ? 0.045 : 0.02;
        this._playFeltPianoNote(melFreq, vel, 2.25, 0.16 + Math.sin(stepIdx * 0.6) * 0.12, rubato);
      }

      // 여백에서 반짝이며 대답하는 앤티크 실버 오르골 대선율
      const boxFreq = theme.musicBoxSparkle[stepIdx % theme.musicBoxSparkle.length];
      if (boxFreq && boxFreq > 0) {
        this._playAntiqueMusicBoxNote(boxFreq, 0.022, 1.95, (stepIdx % 2 === 0 ? 0.34 : -0.32), 0.14);
      }

    } else if (theme.style === 'crystal_aqua_lullaby') {
      // =======================================================================
      // [2. 달빛 수정 신전] 수중 크리스탈 셀레스타 + 달빛 하프 아르페지오 + 아쿠아 빛무리 패드
      // =======================================================================
      const st = theme.sanctuarySteps[stepIdx % theme.sanctuarySteps.length];
      if (Array.isArray(st.pad)) {
        this._playAquaSanctuaryPad(st.pad, 5.20);
      }
      if (Array.isArray(st.harp)) {
        st.harp.forEach((hFreq, idx) => {
          const pan = -0.26 + idx * 0.34;
          this._playMoonlightHarpNote(hFreq, 0.024 - idx * 0.003, 2.75, pan, idx * 0.32);
        });
      }
      if (st.celesta && st.celesta > 0) {
        this._playUnderwaterCelestaNote(st.celesta, 0.036, 2.85, Math.sin(stepIdx * 0.55) * 0.18, 0.08);
      }
      if (st.drop && st.drop > 0) {
        this._triggerCrystalDropletEcho(st.drop, 0.56);
      }

    } else if (theme.style === 'sunlit_kelp_ambient') {
      // =======================================================================
      // [3. 해초 숲] 따뜻한 수중 일렉트릭 피아노(Rhodes) + 우드 칼림바 + 햇살 해류 패드 & 하프기타
      // =======================================================================
      const st = theme.forestSteps[stepIdx % theme.forestSteps.length];
      if (Array.isArray(st.pad)) {
        this._playSunlitCurrentPad(st.pad, 4.85);
      }
      if (Array.isArray(st.epChord)) {
        st.epChord.forEach((cFreq, idx) => {
          this._playUnderwaterRhodesNote(cFreq, 0.022 - idx * 0.002, 2.95, -0.22 + idx * 0.16, idx * 0.045);
        });
      }
      if (st.epMel && st.epMel > 0) {
        this._playUnderwaterRhodesNote(st.epMel, 0.035, 2.55, 0.15, 0.08);
      }
      if (st.guitar && st.guitar > 0) {
        this._playNylonGuitarPluck(st.guitar, 0.020, 2.15, -0.20, 0.32);
      }
      if (st.kalimba && st.kalimba > 0) {
        this._playGentleKalimbaNote(st.kalimba, 0.022, 1.85, (stepIdx % 2 === 0 ? 0.30 : -0.30), 0.54);
      }

    } else if (theme.style === 'handpan_nebula_meditation') {
      // =======================================================================
      // [4. 빛의 바다] D Kurd 명상 핸드팬(행드럼) + 무중력 성운 코러스 패드 + 별빛 쉬머
      // =======================================================================
      const st = theme.nebulaSteps[stepIdx % theme.nebulaSteps.length];
      if (st.pad) {
        this._playNebulaChoirPad(st.pad.sub, st.pad.voices, 5.10);
      }
      if (Array.isArray(st.panNotes) && st.panNotes.length > 0) {
        st.panNotes.forEach((hFreq, idx) => {
          const isDing = hFreq < 210;
          const gain = isDing ? 0.044 : (0.032 - idx * 0.004);
          const pan = isDing ? 0.0 : ((stepIdx + idx) % 2 === 0 ? -0.28 : 0.28);
          this._playHandpanTone(hFreq, gain, isDing ? 3.45 : 2.55, pan, idx * 0.34);
        });
      }
      if (st.shimmer && st.shimmer > 0) {
        this._playCelestialShimmer(st.shimmer, 0.016, 2.65, (stepIdx % 2 === 0 ? 0.38 : -0.38), 0.42);
      }
    }

    this.spotThemeNoteCount = (this.spotThemeNoteCount || 0) + 1;
  }

  // ---------------------------------------------------------------------------
  // [산호 정원 전용 악기 1] 어쿠스틱 펠트 피아노 (순음 우드 해머 터치 + 인하모니시티 현 배음 + 향판 울림)
  // ---------------------------------------------------------------------------
  _playFeltPianoNote(freq, peakGain = 0.040, decaySec = 2.2, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    // 1) 부드러운 양모 펠트 해머가 현에 닿는 포근한 우드 터치 (노이즈 없이 순수 저역 사인 썸프)
    const hammerOsc = this.ctx.createOscillator();
    const hG = this.ctx.createGain();
    hammerOsc.type = 'sine';
    hammerOsc.frequency.setValueAtTime(Math.min(320, Math.max(110, freq * 0.5)), t0);
    hammerOsc.frequency.exponentialRampToValueAtTime(75, t0 + 0.024);
    hG.gain.setValueAtTime(0.0001, t0);
    hG.gain.linearRampToValueAtTime(peakGain * 0.26, t0 + 0.004);
    hG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);
    hammerOsc.connect(hG);
    this._connectToBusWithPan(hG, this.spotThemeBus, pan);
    hammerOsc.start(t0);
    hammerOsc.stop(t0 + 0.035);

    // 2) 실제 피아노 현의 미세 인하모니시티 배음 구조 (1 : 2.0007 : 3.0024) + 이중 현 디튠
    const oscFundA = this.ctx.createOscillator();
    const oscFundB = this.ctx.createOscillator();
    const oscHarm2 = this.ctx.createOscillator();
    const oscHarm3 = this.ctx.createOscillator();

    oscFundA.type = 'sine';
    oscFundB.type = 'triangle';
    oscHarm2.type = 'sine';
    oscHarm3.type = 'sine';

    oscFundA.frequency.setValueAtTime(freq * 0.9995, t0);
    oscFundB.frequency.setValueAtTime(freq * 1.0006, t0);
    oscHarm2.frequency.setValueAtTime(freq * 2.0007, t0);
    oscHarm3.frequency.setValueAtTime(freq * 3.0024, t0);

    const gFundB = this.ctx.createGain();
    gFundB.gain.value = 0.28;
    const gH2 = this.ctx.createGain();
    gH2.gain.setValueAtTime(0.24, t0);
    gH2.gain.exponentialRampToValueAtTime(0.03, t0 + decaySec * 0.55);
    const gH3 = this.ctx.createGain();
    gH3.gain.setValueAtTime(0.08, t0);
    gH3.gain.exponentialRampToValueAtTime(0.005, t0 + Math.min(0.55, decaySec * 0.32));

    // 피아노 향판(Soundboard) 우드 바디 온기 필터 + 펠트 댐핑 로우패스
    const bodyWarmth = this.ctx.createBiquadFilter();
    bodyWarmth.type = 'peaking';
    bodyWarmth.frequency.value = 285;
    bodyWarmth.Q.value = 0.75;
    bodyWarmth.gain.value = 2.6;

    const feltLp = this.ctx.createBiquadFilter();
    feltLp.type = 'lowpass';
    feltLp.Q.value = 0.42;
    feltLp.frequency.setValueAtTime(Math.min(2900, freq * 4.4), t0);
    feltLp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.35), t0 + decaySec * 0.78);

    // 투-스테이지 피아노 현 감쇠 (타건 직후 맑은 울림 -> 서스테인 페달 여운)
    const outG = this.ctx.createGain();
    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.014);
    outG.gain.exponentialRampToValueAtTime(peakGain * 0.44, t0 + Math.min(0.42, decaySec * 0.26));
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscFundA.connect(bodyWarmth);
    oscFundB.connect(gFundB);
    gFundB.connect(bodyWarmth);
    oscHarm2.connect(gH2);
    gH2.connect(bodyWarmth);
    oscHarm3.connect(gH3);
    gH3.connect(bodyWarmth);

    bodyWarmth.connect(feltLp);
    feltLp.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.08;
    oscFundA.start(t0);
    oscFundB.start(t0);
    oscHarm2.start(t0);
    oscHarm3.start(t0);
    oscFundA.stop(stopT);
    oscFundB.stop(stopT);
    oscHarm2.stop(stopT);
    oscHarm3.stop(t0 + Math.min(0.65, decaySec * 0.40) + 0.05);
  }

  // ---------------------------------------------------------------------------
  // [산호 정원 전용 악기 2] 앤티크 실버 오르골 (영롱한 틴 실린더 공명)
  // ---------------------------------------------------------------------------
  _playAntiqueMusicBoxNote(freq, peakGain = 0.022, decaySec = 1.9, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscFund = this.ctx.createOscillator();
    const oscTine = this.ctx.createOscillator();
    const gTine = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const outG = this.ctx.createGain();

    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, t0);
    // 오르골 강철 빗살(Comb tine) 특유의 영롱한 고차 배음 비율 (~3.98배)
    oscTine.type = 'sine';
    oscTine.frequency.setValueAtTime(freq * 3.98, t0);

    gTine.gain.setValueAtTime(0.18, t0);
    gTine.gain.exponentialRampToValueAtTime(0.004, t0 + 0.16);

    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(3400, freq * 3.6);
    lpf.Q.value = 0.38;

    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.008);
    outG.gain.exponentialRampToValueAtTime(peakGain * 0.35, t0 + 0.28);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscFund.connect(lpf);
    oscTine.connect(gTine);
    gTine.connect(lpf);
    lpf.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    oscFund.start(t0);
    oscTine.start(t0);
    oscFund.stop(t0 + decaySec + 0.06);
    oscTine.stop(t0 + 0.22);
  }

  // ---------------------------------------------------------------------------
  // [산호 정원 전용 악기 3] 따뜻한 체임버 스트링 앙상블 (B파트 감성 보잉 현악 스웰)
  // ---------------------------------------------------------------------------
  _playWarmChamberStrings(freqs, durationSec = 2.6) {
    if (!this.ctx || !this.spotThemeBus || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const vib = this.ctx.createOscillator();
      const vibG = this.ctx.createGain();
      const bodyLp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(f * 0.9985, t0);
      oscB.frequency.setValueAtTime(f * 1.0018, t0);

      vib.type = 'sine';
      vib.frequency.value = 4.9 + idx * 0.25;
      vibG.gain.value = f * 0.0032;
      vib.connect(vibG);
      vibG.connect(oscA.frequency);

      bodyLp.type = 'lowpass';
      bodyLp.Q.value = 0.48;
      bodyLp.frequency.setValueAtTime(f * 2.0, t0);
      bodyLp.frequency.linearRampToValueAtTime(Math.min(1850, f * 3.4), t0 + durationSec * 0.42);
      bodyLp.frequency.linearRampToValueAtTime(f * 1.8, t0 + durationSec);

      const mixA = this.ctx.createGain();
      mixA.gain.value = 0.36;

      const peak = 0.015 - idx * 0.0018;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.008, peak), t0 + durationSec * 0.38);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      oscA.connect(mixA);
      mixA.connect(bodyLp);
      oscB.connect(bodyLp);
      bodyLp.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1) * 0.32);

      const stopT = t0 + durationSec + 0.08;
      oscA.start(t0);
      oscB.start(t0);
      vib.start(t0);
      oscA.stop(stopT);
      oscB.stop(stopT);
      vib.stop(stopT);
    });
  }

  // ---------------------------------------------------------------------------
  // [달빛 수정 신전 전용 악기 1] 수중 크리스탈 셀레스타 (동글동글하고 투명하게 피어나는 벨-피아노 순음)
  // ---------------------------------------------------------------------------
  _playUnderwaterCelestaNote(freq, peakGain = 0.036, decaySec = 2.8, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    const oscFund = this.ctx.createOscillator();
    const oscOct = this.ctx.createOscillator();
    const oscBell = this.ctx.createOscillator();
    const gOct = this.ctx.createGain();
    const gBell = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const outG = this.ctx.createGain();

    oscFund.type = 'sine';
    oscOct.type = 'sine';
    oscBell.type = 'sine';

    oscFund.frequency.setValueAtTime(freq, t0);
    oscOct.frequency.setValueAtTime(freq * 2.0, t0);
    // 셀레스타 금속 음판 특유의 맑고 부드러운 초기 반짝임 후 순수 물방울 톤으로 수렴
    oscBell.frequency.setValueAtTime(freq * 4.0, t0);

    gOct.gain.setValueAtTime(0.24, t0);
    gOct.gain.exponentialRampToValueAtTime(0.02, t0 + decaySec * 0.55);

    gBell.gain.setValueAtTime(0.11, t0);
    gBell.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);

    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(2700, freq * 3.6);
    lpf.Q.value = 0.42;

    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.018);
    outG.gain.exponentialRampToValueAtTime(peakGain * 0.45, t0 + 0.42);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscFund.connect(lpf);
    oscOct.connect(gOct);
    gOct.connect(lpf);
    oscBell.connect(gBell);
    gBell.connect(lpf);
    lpf.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.06;
    oscFund.start(t0);
    oscOct.start(t0);
    oscBell.start(t0);
    oscFund.stop(stopT);
    oscOct.stop(stopT);
    oscBell.stop(t0 + 0.26);
  }

  // ---------------------------------------------------------------------------
  // [달빛 수정 신전 전용 악기 2] 달빛 수중 콘서트 하프 (부드러운 물결 현 울림)
  // ---------------------------------------------------------------------------
  _playMoonlightHarpNote(freq, peakGain = 0.024, decaySec = 2.7, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    const oscTri = this.ctx.createOscillator();
    const oscSine = this.ctx.createOscillator();
    const gSine = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const outG = this.ctx.createGain();

    oscTri.type = 'triangle';
    oscSine.type = 'sine';
    oscTri.frequency.setValueAtTime(freq, t0);
    oscSine.frequency.setValueAtTime(freq * 2.0, t0);

    gSine.gain.setValueAtTime(0.22, t0);
    gSine.gain.exponentialRampToValueAtTime(0.01, t0 + 0.55);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(2400, freq * 4.2), t0);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.35), t0 + decaySec * 0.72);
    lpf.Q.value = 0.45;

    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.016);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscTri.connect(lpf);
    oscSine.connect(gSine);
    gSine.connect(lpf);
    lpf.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.06;
    oscTri.start(t0);
    oscSine.start(t0);
    oscTri.stop(stopT);
    oscSine.stop(t0 + 0.62);
  }

  // ---------------------------------------------------------------------------
  // [달빛 수정 신전 전용 악기 3] 아쿠아 달빛 웜 패드 & 수정 물방울 메아리
  // ---------------------------------------------------------------------------
  _playAquaSanctuaryPad(freqs, durationSec = 5.2) {
    if (!this.ctx || !this.spotThemeBus || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f * 0.9988, t0);
      osc2.frequency.setValueAtTime(f * 1.0012, t0);

      lpf.type = 'lowpass';
      lpf.frequency.value = Math.min(1150, f * 2.6);
      lpf.Q.value = 0.42;

      const gTri = this.ctx.createGain();
      gTri.gain.value = 0.32;

      const peak = 0.016 - idx * 0.002;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.008, peak), t0 + 1.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      osc1.connect(lpf);
      osc2.connect(gTri);
      gTri.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1.5) * 0.26);

      const stopT = t0 + durationSec + 0.08;
      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(stopT);
      osc2.stop(stopT);
    });
  }

  _triggerCrystalDropletEcho(freq, startOffsetSec = 0.45) {
    if (!this.ctx || !this.spotThemeBus) return;
    const taps = [
      { delay: 0.0,  gain: 0.017, pan: -0.38, ratio: 1.0 },
      { delay: 0.46, gain: 0.010, pan:  0.38, ratio: 1.498 },
      { delay: 0.94, gain: 0.005, pan: -0.18, ratio: 2.0 }
    ];
    taps.forEach(tap => {
      const t0 = this.ctx.currentTime + startOffsetSec + tap.delay;
      const osc = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * tap.ratio * 0.97, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * tap.ratio, t0 + 0.032);
      lpf.type = 'lowpass';
      lpf.frequency.value = 1950;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(tap.gain, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
      osc.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, tap.pan);
      osc.start(t0);
      osc.stop(t0 + 1.42);
    });
  }

  // ---------------------------------------------------------------------------
  // [해초 숲 전용 악기 1] 따뜻한 수중 일렉트릭 피아노 (Rhodes 벨-타인 공명, 아쿠아리움 감성)
  // ---------------------------------------------------------------------------
  _playUnderwaterRhodesNote(freq, peakGain = 0.032, decaySec = 2.7, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    const carrier = this.ctx.createOscillator();
    const tine = this.ctx.createOscillator();
    const tineMod = this.ctx.createGain();
    const bodyWarm = this.ctx.createOscillator();
    const gBody = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const outG = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, t0);

    // Rhodes 특유의 몽글몽글하고 맑은 FM 벨-타인 어택 (부드럽게 피어나고 둥근 정현파로 안착)
    tine.type = 'sine';
    tine.frequency.setValueAtTime(freq * 2.0, t0);
    tineMod.gain.setValueAtTime(freq * 0.52, t0);
    tineMod.gain.exponentialRampToValueAtTime(freq * 0.03, t0 + 0.34);
    tine.connect(tineMod);
    tineMod.connect(carrier.frequency);

    bodyWarm.type = 'triangle';
    bodyWarm.frequency.setValueAtTime(freq * 1.001, t0);
    gBody.gain.value = 0.22;

    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(2200, freq * 3.4);
    lpf.Q.value = 0.42;

    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.018);
    outG.gain.exponentialRampToValueAtTime(peakGain * 0.52, t0 + 0.38);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    carrier.connect(lpf);
    bodyWarm.connect(gBody);
    gBody.connect(lpf);
    lpf.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.06;
    carrier.start(t0);
    tine.start(t0);
    bodyWarm.start(t0);
    carrier.stop(stopT);
    tine.stop(t0 + 0.42);
    bodyWarm.stop(stopT);
  }

  // ---------------------------------------------------------------------------
  // [해초 숲 전용 악기 2] 핑거스타일 어쿠스틱 나일론 하프기타 (손끝 플럭 + 사운드홀 바디 공명)
  // ---------------------------------------------------------------------------
  _playNylonGuitarPluck(freq, peakGain = 0.022, decaySec = 2.1, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';

    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2.0, t0);

    const gOct = this.ctx.createGain();
    gOct.gain.setValueAtTime(0.18, t0);
    gOct.gain.exponentialRampToValueAtTime(0.01, t0 + decaySec * 0.42);

    const bodyHole = this.ctx.createBiquadFilter();
    bodyHole.type = 'peaking';
    bodyHole.frequency.value = 205;
    bodyHole.Q.value = 0.85;
    bodyHole.gain.value = 2.6;

    const strLp = this.ctx.createBiquadFilter();
    strLp.type = 'lowpass';
    strLp.Q.value = 0.42;
    strLp.frequency.setValueAtTime(Math.min(2100, freq * 4.2), t0);
    strLp.frequency.exponentialRampToValueAtTime(Math.max(250, freq * 1.35), t0 + decaySec * 0.65);

    const outG = this.ctx.createGain();
    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.014);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    osc1.connect(bodyHole);
    osc2.connect(gOct);
    gOct.connect(bodyHole);
    bodyHole.connect(strLp);
    strLp.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.06;
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(stopT);
    osc2.stop(stopT);
  }

  // ---------------------------------------------------------------------------
  // [해초 숲 전용 악기 3] 수중 우드 칼림바 & 햇살 해류 패드
  // ---------------------------------------------------------------------------
  _playGentleKalimbaNote(freq, peakGain = 0.022, decaySec = 1.85, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscFund = this.ctx.createOscillator();
    const oscTine = this.ctx.createOscillator();
    const gTine = this.ctx.createGain();
    const lpf = this.ctx.createBiquadFilter();
    const outG = this.ctx.createGain();

    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, t0);
    // 칼림바 엄지 금속 건반 특유의 영롱하고 둥근 초기 오버톤(6.2배음 순간 반짝임)
    oscTine.type = 'sine';
    oscTine.frequency.setValueAtTime(freq * 6.2, t0);

    gTine.gain.setValueAtTime(0.08, t0);
    gTine.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);

    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(2400, freq * 3.2);

    outG.gain.setValueAtTime(0.0001, t0);
    outG.gain.linearRampToValueAtTime(peakGain, t0 + 0.010);
    outG.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscFund.connect(lpf);
    oscTine.connect(gTine);
    gTine.connect(lpf);
    lpf.connect(outG);
    this._connectToBusWithPan(outG, this.spotThemeBus, pan);

    oscFund.start(t0);
    oscTine.start(t0);
    oscFund.stop(t0 + decaySec + 0.05);
    oscTine.stop(t0 + 0.06);
  }

  _playSunlitCurrentPad(freqs, durationSec = 4.85) {
    if (!this.ctx || !this.spotThemeBus || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      oscA.type = 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(f * 0.9985, t0);
      oscB.frequency.setValueAtTime(f * 2.0015, t0);

      const gOct = this.ctx.createGain();
      gOct.gain.value = 0.18;

      lpf.type = 'lowpass';
      lpf.frequency.value = 980;

      const peak = 0.015 - idx * 0.002;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.008, peak), t0 + 1.40);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      oscA.connect(lpf);
      oscB.connect(gOct);
      gOct.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1) * 0.25);

      const stopT = t0 + durationSec + 0.08;
      oscA.start(t0);
      oscB.start(t0);
      oscA.stop(stopT);
      oscB.stop(stopT);
    });
  }

  // ---------------------------------------------------------------------------
  // [빛의 바다 전용 악기 1] D Kurd 명상 핸드팬 / 행드럼 (소프트 돔 터치 + 1 : 2 : 2.998 배음 공명)
  // ---------------------------------------------------------------------------
  _playHandpanTone(freq, peakGain = 0.034, decaySec = 2.7, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);

    // 1) 손끝 살이 핸드팬 돔을 스치듯 두드리는 부드러운 웜 터치(Dome touch thump)
    const touchOsc = this.ctx.createOscillator();
    const touchG = this.ctx.createGain();
    touchOsc.type = 'sine';
    touchOsc.frequency.setValueAtTime(freq * 1.45, t0);
    touchOsc.frequency.exponentialRampToValueAtTime(freq * 0.72, t0 + 0.032);
    touchG.gain.setValueAtTime(0.0001, t0);
    touchG.gain.linearRampToValueAtTime(peakGain * 0.34, t0 + 0.005);
    touchG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.038);
    touchOsc.connect(touchG);
    this._connectToBusWithPan(touchG, this.spotThemeBus, pan);
    touchOsc.start(t0);
    touchOsc.stop(t0 + 0.05);

    // 2) 핸드팬 고유의 3중 조율 배음 공명 (기본음 1.0 + 옥타브 2.0 + 옥타브 5도 2.998 + 미세 맥놀이)
    const partials = [
      { ratio: 1.0,    vol: 0.62, rel: decaySec },
      { ratio: 1.0014, vol: 0.24, rel: decaySec * 0.92 },
      { ratio: 2.0,    vol: 0.32, rel: decaySec * 0.74 },
      { ratio: 2.998,  vol: 0.16, rel: decaySec * 0.56 }
    ];

    const masterNode = this.ctx.createBiquadFilter();
    masterNode.type = 'lowpass';
    masterNode.frequency.value = Math.min(2800, freq * 4.2);
    masterNode.Q.value = 0.42;
    this._connectToBusWithPan(masterNode, this.spotThemeBus, pan);

    partials.forEach(p => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.ratio, t0);

      const v = Math.max(0.0004, peakGain * p.vol);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(v, t0 + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.rel);

      osc.connect(g);
      g.connect(masterNode);
      osc.start(t0);
      osc.stop(t0 + p.rel + 0.06);
    });
  }

  // ---------------------------------------------------------------------------
  // [빛의 바다 전용 악기 2] 무중력 성운 보컬 포먼트 코러스 패드 (우주 허밍 공명)
  // ---------------------------------------------------------------------------
  _playNebulaChoirPad(subFreq, voices, durationSec = 5.1) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime;

    if (subFreq) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(subFreq, t0);
      sg.gain.setValueAtTime(0.0001, t0);
      sg.gain.linearRampToValueAtTime(0.026, t0 + 1.45);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
      sub.connect(sg);
      this._connectToBusWithPan(sg, this.spotThemeBus, 0);
      sub.start(t0);
      sub.stop(t0 + durationSec + 0.08);
    }

    if (!Array.isArray(voices)) return;
    voices.forEach((pFreq, idx) => {
      const oscL = this.ctx.createOscillator();
      const oscR = this.ctx.createOscillator();
      oscL.type = 'sawtooth';
      oscR.type = 'triangle';
      oscL.frequency.setValueAtTime(pFreq * 0.9972, t0);
      oscR.frequency.setValueAtTime(pFreq * 1.0028, t0);

      // '우~ / 아~' 천상의 허밍 모음 포먼트 필터링
      const formant1 = this.ctx.createBiquadFilter();
      formant1.type = 'bandpass';
      formant1.Q.value = 1.35;
      formant1.frequency.setValueAtTime(380 + idx * 45, t0);
      formant1.frequency.linearRampToValueAtTime(560 + idx * 55, t0 + durationSec * 0.48);
      formant1.frequency.linearRampToValueAtTime(360 + idx * 40, t0 + durationSec);

      const velvetLp = this.ctx.createBiquadFilter();
      velvetLp.type = 'lowpass';
      velvetLp.frequency.value = 1450;

      const sawTrim = this.ctx.createGain();
      sawTrim.gain.value = 0.42;

      const g = this.ctx.createGain();
      const peak = 0.019 - idx * 0.002;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.009, peak), t0 + 1.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      oscL.connect(sawTrim);
      sawTrim.connect(formant1);
      oscR.connect(formant1);
      formant1.connect(velvetLp);
      velvetLp.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1.5) * 0.30);

      const stopT = t0 + durationSec + 0.08;
      oscL.start(t0);
      oscR.start(t0);
      oscL.stop(stopT);
      oscR.stop(stopT);
    });
  }

  // ---------------------------------------------------------------------------
  // [빛의 바다 전용 악기 3] 생체발광 은하수 별빛 쉬머 차임
  // ---------------------------------------------------------------------------
  _playCelestialShimmer(freq, peakGain = 0.016, decaySec = 2.6, pan = 0, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(freq * 0.9985, t0);
    oscB.frequency.setValueAtTime(freq * 1.0015, t0);

    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(2800, freq * 2.2);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peakGain, t0 + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscA.connect(lpf);
    oscB.connect(lpf);
    lpf.connect(g);
    this._connectToBusWithPan(g, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.06;
    oscA.start(t0);
    oscB.start(t0);
    oscA.stop(stopT);
    oscB.stop(stopT);
  }

  _playCaveWaterDrop() {
    if (!this.ctx || !this.enabled) return;
    const scalePool = [523.25, 587.33, 659.25, 783.99, 880.00];
    const base = scalePool[Math.floor(Math.random() * scalePool.length)];
    this._playWarmChimeNote(base, 0.022, 0.62, (Math.random() - 0.5) * 0.52);
    setTimeout(() => {
      if (!this.ctx || !this.enabled || this.currentSpotId !== 'blue_cave') return;
      this._playWarmChimeNote(base * 1.498, 0.010, 0.72, (Math.random() - 0.5) * 0.58);
    }, 430);
  }

  // 채팅 4종 캐릭터 동작(손인사·하트·만세·율동)마다 완전히 다른 전용 효과음 합성!
  playEmoteEffect(emoteType = 'wave', worldPos = null) {
    if (!this.ensureReady()) return;
    const t0 = this.ctx.currentTime;

    if (emoteType === 'wave') {
      // [1. 손인사 👋]: 맑고 반가운 투톤 아쿠아 벨(E5 -> B5) + 청량한 물방울 인사음
      this._playWarmChimeNote(659.25, 0.052, 0.34, -0.12, this.sfxBus, worldPos);
      setTimeout(() => {
        if (!this.ctx || !this.enabled) return;
        this._playWarmChimeNote(987.77, 0.058, 0.44, 0.14, this.sfxBus, worldPos);
        this.playSoftBubble(0.11, worldPos);
      }, 135);
      return;
    }

    if (emoteType === 'heart') {
      // [2. 하트 💕]: 사랑스러운 로맨틱 하프 아르페지오(F4-A4-C5-E5-A5) + 귀여운 하트 뿅 피치 업!
      const notes = [349.23, 440.00, 523.25, 659.25, 880.00];
      notes.forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled) return;
          this._playWarmChimeNote(freq, 0.046, 0.52, (idx - 2) * 0.14, this.sfxBus, worldPos);
        }, idx * 72);
      });
      setTimeout(() => {
        if (!this.ctx || !this.enabled) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = this.ctx.currentTime;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(1180, t + 0.16);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
        osc.start(t);
        osc.stop(t + 0.24);
      }, 360);
      return;
    }

    if (emoteType === 'cheer') {
      // [3. 만세 ✨]: 높이 점프하며 터지는 경쾌한 축포 벨 팡파르(C5-E5-G5-C6-E6) + 반짝이는 별빛 하모닉스!
      const fanfare = [523.25, 659.25, 783.99, 1046.50, 1318.51];
      fanfare.forEach((freq, idx) => {
        const delay = idx < 3 ? idx * 55 : 210 + (idx - 3) * 85;
        setTimeout(() => {
          if (!this.ctx || !this.enabled) return;
          this._playWarmChimeNote(freq, 0.056 - idx * 0.004, 0.62, (idx - 2) * 0.18, this.sfxBus, worldPos);
        }, delay);
      });
      return;
    }

    if (emoteType === 'dance') {
      // [4. 율동 🎵]: 통통 튀는 트로피컬 마림바·칼림바 6비트 리듬 멜로디!
      const groove = [
        { f: 392.00, ms: 0, pan: -0.22 },
        { f: 493.88, ms: 145, pan: 0.22 },
        { f: 587.33, ms: 290, pan: -0.18 },
        { f: 783.99, ms: 435, pan: 0.20 },
        { f: 659.25, ms: 620, pan: -0.14 },
        { f: 783.99, ms: 780, pan: 0.14 }
      ];
      groove.forEach(step => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled) return;
          const osc = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const lpf = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          const t = this.ctx.currentTime;
          osc.type = 'triangle';
          osc2.type = 'sine';
          osc.frequency.setValueAtTime(step.f, t);
          osc2.frequency.setValueAtTime(step.f * 2.0, t);
          lpf.type = 'lowpass';
          lpf.frequency.setValueAtTime(step.f * 3.6, t);
          lpf.frequency.exponentialRampToValueAtTime(step.f * 1.2, t + 0.18);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.062, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
          const g2 = this.ctx.createGain();
          g2.gain.value = 0.22;
          osc.connect(lpf);
          osc2.connect(g2);
          g2.connect(lpf);
          lpf.connect(g);
          this._connectToBusWithPan(g, this.sfxBus, step.pan, worldPos);
          osc.start(t);
          osc2.start(t);
          osc.stop(t + 0.26);
          osc2.stop(t + 0.26);
        }, step.ms);
      });
      return;
    }

    this.playBubbleRing(worldPos);
  }

  playAffinityGain(isMaxComplete = false, worldPos = null) {
    if (!this.ensureReady()) return;
    if (isMaxComplete) {
      [329.63, 415.30, 493.88, 659.25].forEach((freq, idx) => {
        setTimeout(() => {
          this._playWarmChimeNote(freq, 0.064 - idx * 0.008, 0.68, (idx - 1.5) * 0.15, this.sfxBus, worldPos);
        }, idx * 125);
      });
      this._playSingingBowlTone(293.66, 0.028);
    } else {
      this._playWarmChimeNote(440.0 + Math.random() * 50, 0.048, 0.38, 0, this.sfxBus, worldPos);
    }
  }
}

window.Game.SOUND_PRESETS = SOUND_PRESETS;
window.Game.SoundEngine = OceanSoundEngine;
