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
    levels: { deepWater: 0.70, bubbles: 0.42, waves: 0.72, singingBowl: 0.36, whaleSong: 0.42, spotTheme: 0.72 }
  },
  sleep: {
    label: '🌙 수면·꿀잠',
    autoEnv: false,
    levels: { deepWater: 0.76, bubbles: 0.14, waves: 0.52, singingBowl: 0.22, whaleSong: 0.50, spotTheme: 0.48 }
  },
  focus: {
    label: '📖 집중·공부',
    autoEnv: false,
    levels: { deepWater: 0.64, bubbles: 0.20, waves: 0.54, singingBowl: 0.14, whaleSong: 0.18, spotTheme: 0.52 }
  },
  meditate: {
    label: '🧘 깊은 물멍',
    autoEnv: false,
    levels: { deepWater: 0.74, bubbles: 0.32, waves: 0.46, singingBowl: 0.56, whaleSong: 0.62, spotTheme: 0.78 }
  }
};

// ============================================================================
// 3D 공간 치유 ASMR & 명상 사운드 엔진
// - 섬(land): 바람/백색소음 히스 제로! 실제 해변처럼 밀려오고 부드럽게 부서진 뒤 모래로 스며드는 비대칭 파도 호흡 + 치유 배음
// - 수면(surface): 잔잔하고 맑은 수면 물결 호흡
// - 바닷속(underwater): 포근하게 감싸는 벨벳 심해 해류 + 명상 리버브 싱잉볼 + 4대 비밀명소 치유 음악
// ============================================================================
class OceanSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.userMuted = false;
    this.isLoadingScreenMode = false;
    this.loadingTargetGain = 0.54;
    this._unlockBound = false;
    this._autoGestureBound = false;
    this._playedWelcomeSurf = false;
    this.isUnderwater = false;
    this.waterMode = 'land'; // 'land' | 'surface' | 'underwater'
    this.depthRatio = 0;
    this.isMovingActivity = false;
    this.currentSpotId = null;

    this.masterGain = null;
    this.deepWaterBus = null;
    this.wavesBus = null;
    this.breezeBus = null;
    this.surfaceLapBus = null;
    this.bubblesBus = null;
    this.bowlBus = null;
    this.whaleBus = null;
    this.whaleEchoInput = null;
    this.meditationReverbInput = null;
    this.hotSpringSpatialGain = null;
    this.hotSpringPanner = null;
    this.shorePanners = [];
    this.sfxBus = null;

    this.noiseBuffer = null;
    this.velvetBuffer = null;
    this.waterBuffer = null;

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

  _safeResume() {
    if (!this.ctx || this.ctx.state !== 'suspended' || typeof this.ctx.resume !== 'function') return;
    try {
      const p = this.ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {
      // 브라우저 자동 재생 정책 대기 시 예외 무시
    }
  }

  armAutoStartOnGesture(getWaterModeFn, onUnlockFn) {
    if (this._autoGestureBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    this._autoGestureBound = true;
    const handleGesture = () => {
      if (this.userMuted) return;
      const wasReady = Boolean(this.ctx && this.ctx.state === 'running' && this.enabled);
      if (!this.ctx) {
        const curMode = typeof getWaterModeFn === 'function' ? (getWaterModeFn() || 'land') : (this.waterMode || 'land');
        this.waterMode = curMode;
        this.isUnderwater = curMode === 'underwater';
        this.init({ forLoading: Boolean(this.isLoadingScreenMode) });
      } else {
        if (!this.enabled) {
          this.enabled = true;
          if (this.masterGain) {
            const now = this.ctx.currentTime;
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value || 0.0001), now);
            this.masterGain.gain.linearRampToValueAtTime(this.isLoadingScreenMode ? this.loadingTargetGain : 0.84, now + 0.55);
          }
          this._applyMixGains(0.4);
        }
        if (this.ctx.state === 'suspended') {
          this._safeResume();
        }
      }
      if (!this.isLoadingScreenMode && this.waterMode === 'land' && !this._playedWelcomeSurf) {
        this._playedWelcomeSurf = true;
        this.playShoreWaveWelcome();
      }
      if (!wasReady && typeof onUnlockFn === 'function') {
        onUnlockFn();
      }
      if (this.ctx && this.ctx.state === 'running' && !this.isLoadingScreenMode) {
        window.removeEventListener('pointerdown', handleGesture, true);
        window.removeEventListener('touchstart', handleGesture, true);
        window.removeEventListener('keydown', handleGesture, true);
      }
    };
    window.addEventListener('pointerdown', handleGesture, true);
    window.addEventListener('touchstart', handleGesture, true);
    window.addEventListener('keydown', handleGesture, true);
  }

  playShoreWaveWelcome() {
    if (!this.ctx || this.userMuted || !this.wavesBus) return;
    this._triggerOrganicShoreWave({
      pan: 0.0,
      strength: 0.92,
      swellSec: 1.45,
      crestSec: 0.52,
      washSec: 2.95,
      worldPos: null
    });
  }

  _bindUnlockListeners() {
    if (this._unlockBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    this._unlockBound = true;
    const unlockOnce = () => {
      if (!this.ctx || this.userMuted) return;
      if (this.ctx.state === 'suspended') {
        this._safeResume();
      }
      if (this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlockOnce, true);
        window.removeEventListener('touchstart', unlockOnce, true);
        window.removeEventListener('keydown', unlockOnce, true);
      }
    };
    window.addEventListener('pointerdown', unlockOnce, true);
    window.addEventListener('touchstart', unlockOnce, true);
    window.addEventListener('keydown', unlockOnce, true);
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
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      const curGain = Math.max(0.0001, this.masterGain.gain.value || this.loadingTargetGain);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(curGain, now);
      this.masterGain.gain.linearRampToValueAtTime(0.84, now + (wasLoading ? 1.15 : 0.45));
    }
    if (this.immersionFilter) {
      const targetFreq = this.isUnderwater ? 340 : 16500;
      const curFreq = Math.max(120, Math.min(18000, this.immersionFilter.frequency.value || targetFreq));
      this.immersionFilter.frequency.cancelScheduledValues(now);
      this.immersionFilter.frequency.setValueAtTime(curFreq, now);
      this.immersionFilter.frequency.exponentialRampToValueAtTime(targetFreq, now + 0.55);
    }
    this._applyMixGains(wasLoading ? 0.95 : 0.45);
    if (this.waterMode === 'land' && !this._playedWelcomeSurf && this.ctx.state === 'running') {
      this._playedWelcomeSurf = true;
      this.playShoreWaveWelcome();
    }
    return true;
  }

  ensureReady() {
    if (this.userMuted) return false;
    if (!this.ctx) {
      this.init();
    } else if (this.ctx.state === 'suspended') {
      this._safeResume();
    }
    return Boolean(this.ctx && this.enabled);
  }

  // 이음새 클릭·쿵 소리가 전혀 없는 12초 코사인 크로스페이드 벨벳 핑크 노이즈 생성
  _createSeamlessPinkBuffer(seconds = 12, seedOffset = 0) {
    const sampleRate = this.ctx.sampleRate;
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
    return buf;
  }

  // 고주파 백색소음·바람 히스('치이이')를 원천 억제한 깊고 묵직한 벨벳 브라운-핑크 수류 버퍼 생성 (ASMR 파도·해류 전용)
  _createWarmOceanWaterBuffer(seconds = 14, seedOffset = 0) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const fadeLen = Math.floor(sampleRate * 1.8);
    const totalRaw = len + fadeLen;
    const buf = this.ctx.createBuffer(2, len, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(totalRaw);
      let brown = 0;
      let lp1 = 0;
      let lp2 = 0;
      let dc = 0;
      const seedScale = 1 - ((ch + seedOffset) * 0.008);
      for (let i = 0; i < totalRaw; i++) {
        const white = (Math.random() * 2 - 1) * seedScale;
        brown = (brown + 0.022 * white) * 0.985;
        lp1 = lp1 * 0.88 + white * 0.12;
        lp2 = lp2 * 0.76 + lp1 * 0.24;
        // 풍부한 물의 무게감(brown)과 부드러운 잔물결 결(lp2)만 남기고 날카로운 고주파는 배제
        const waterSample = (brown * 0.68 + lp2 * 0.26) * 0.28;
        dc = 0.9995 * dc + 0.0005 * waterSample;
        raw[i] = waterSample - dc;
      }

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
    return buf;
  }

  // 명상 음악·싱잉볼·물종이 메마르지 않고 성소처럼 포근히 퍼지는 4탭 확산 벨벳 리버브 네트워크
  _setupMeditationReverbBus() {
    if (!this.ctx || !this.masterGain) return;
    this.meditationReverbInput = this.ctx.createGain();
    this.meditationReverbInput.gain.value = 0.85;

    const preLp = this.ctx.createBiquadFilter();
    preLp.type = 'lowpass';
    preLp.frequency.value = 1850;
    preLp.Q.value = 0.40;

    const preHp = this.ctx.createBiquadFilter();
    preHp.type = 'highpass';
    preHp.frequency.value = 130;
    preHp.Q.value = 0.38;

    this.meditationReverbInput.connect(preHp);
    preHp.connect(preLp);

    const wetOut = this.ctx.createGain();
    wetOut.gain.value = 0.42;
    wetOut.connect(this.masterGain);

    const tapSpecs = [
      { time: 0.23, fb: 0.34, cutoff: 1320, pan: -0.48, gain: 0.34 },
      { time: 0.37, fb: 0.36, cutoff: 1150, pan:  0.48, gain: 0.32 },
      { time: 0.59, fb: 0.33, cutoff:  920, pan: -0.28, gain: 0.26 },
      { time: 0.83, fb: 0.30, cutoff:  740, pan:  0.30, gain: 0.22 }
    ];

    tapSpecs.forEach(spec => {
      const dly = this.ctx.createDelay(1.5);
      dly.delayTime.value = spec.time;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = spec.cutoff;
      damp.Q.value = 0.38;
      const fb = this.ctx.createGain();
      fb.gain.value = spec.fb;
      const tapGain = this.ctx.createGain();
      tapGain.gain.value = spec.gain;

      preLp.connect(dly);
      dly.connect(damp);
      damp.connect(fb);
      fb.connect(dly);
      damp.connect(tapGain);
      this._connectToBusWithPan(tapGain, wetOut, spec.pan);
    });
  }

  _create3DPanner(x, y, z, refDist = 8.0, maxDist = 95.0, rolloff = 0.85) {
    if (!this.ctx || typeof this.ctx.createPanner !== 'function') return null;
    try {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = refDist;
      p.maxDistance = maxDist;
      p.rolloffFactor = rolloff;
      this._setPannerPos(p, x, y, z);
      return p;
    } catch (e) {
      return null;
    }
  }

  _setPannerPos(panner, x, y, z) {
    if (!panner) return;
    const px = Number.isFinite(Number(x)) ? Number(x) : 0;
    const py = Number.isFinite(Number(y)) ? Number(y) : 0;
    const pz = Number.isFinite(Number(z)) ? Number(z) : 0;
    if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
      const now = this.ctx ? this.ctx.currentTime : 0;
      panner.positionX.setValueAtTime(px, now);
      panner.positionY.setValueAtTime(py, now);
      panner.positionZ.setValueAtTime(pz, now);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(px, py, pz);
    }
  }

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
    if (this.hotSpringPanner) {
      this._setPannerPos(this.hotSpringPanner, this.hotSpringPos.x, this.hotSpringPos.y, this.hotSpringPos.z);
    }
  }

  // 매 프레임 카메라의 실제 3D 위치·시선 방향과 동기화하여 진짜 그 공간 한가운데 서 있는 입체감 구현!
  updateSpatialListener(cameraPos, forwardVec, upVec) {
    if (!this.ctx || !this.enabled || !cameraPos) return;
    const pos = cameraPos.position || cameraPos;
    const px = Number.isFinite(Number(pos.x)) ? Number(pos.x) : 0;
    const py = Number.isFinite(Number(pos.y)) ? Number(pos.y) : 0;
    const pz = Number.isFinite(Number(pos.z)) ? Number(pos.z) : 0;
    this.listenerPos.x = px;
    this.listenerPos.y = py;
    this.listenerPos.z = pz;

    const listener = this.ctx.listener;
    if (!listener) return;
    const now = this.ctx.currentTime;
    try {
      if (listener.positionX && typeof listener.positionX.setTargetAtTime === 'function') {
        listener.positionX.setTargetAtTime(px, now, 0.04);
        listener.positionY.setTargetAtTime(py, now, 0.04);
        listener.positionZ.setTargetAtTime(pz, now, 0.04);
      } else if (typeof listener.setPosition === 'function') {
        listener.setPosition(px, py, pz);
      }

      if (forwardVec && upVec && Number.isFinite(Number(forwardVec.x)) && Number.isFinite(Number(upVec.x))) {
        if (listener.forwardX && typeof listener.forwardX.setTargetAtTime === 'function') {
          listener.forwardX.setTargetAtTime(forwardVec.x, now, 0.04);
          listener.forwardY.setTargetAtTime(forwardVec.y || 0, now, 0.04);
          listener.forwardZ.setTargetAtTime(forwardVec.z || 0, now, 0.04);
          listener.upX.setTargetAtTime(upVec.x, now, 0.04);
          listener.upY.setTargetAtTime(upVec.y || 1, now, 0.04);
          listener.upZ.setTargetAtTime(upVec.z || 0, now, 0.04);
        } else if (typeof listener.setOrientation === 'function') {
          listener.setOrientation(forwardVec.x, forwardVec.y || 0, forwardVec.z || 0, upVec.x, upVec.y || 1, upVec.z || 0);
        }
      }
    } catch (e) {
      // 일부 구형 브라우저 오디오 리스너 예외 무시
    }
  }

  init(options = {}) {
    const forLoading = Boolean(options && options.forLoading);
    if (forLoading) {
      this.isLoadingScreenMode = true;
    }

    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this._safeResume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this._bindUnlockListeners();
    if (this.ctx.state === 'suspended') {
      this._safeResume();
    }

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
      if (typeof this.ctx.addEventListener === 'function') {
        const onStateChange = () => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (typeof this.ctx.removeEventListener === 'function') {
            this.ctx.removeEventListener('statechange', onStateChange);
          }
          if (!this.enabled || this.userMuted || !this.masterGain) return;
          const destGain = this.isLoadingScreenMode ? this.loadingTargetGain : 0.82;
          const t = this.ctx.currentTime;
          this.masterGain.gain.cancelScheduledValues(t);
          this.masterGain.gain.setValueAtTime(0.0001, t);
          this.masterGain.gain.linearRampToValueAtTime(destGain, t + 0.95);
          this._applyMixGains(0.65);
        };
        this.ctx.addEventListener('statechange', onStateChange);
      }
    }
    this.masterGain.connect(this.ctx.destination);

    this.deepWaterBus = this.ctx.createGain();
    this.wavesBus = this.ctx.createGain();
    this.breezeBus = this.ctx.createGain();
    this.breezeBus.gain.value = 0.0;
    this.surfaceLapBus = this.ctx.createGain();
    this.surfaceLapBus.gain.value = 0.0;
    this.bubblesBus = this.ctx.createGain();
    this.bowlBus = this.ctx.createGain();
    this.whaleBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.88;

    // 명상용 4탭 확산 벨벳 리버브 네트워크 구축 (싱잉볼·비밀명소 음악·치유 물종 여운 연결)
    this._setupMeditationReverbBus();

    // 4대 수중 비밀 명소 전용 잔잔한 힐링+명상 테마곡 버스 (부드러운 벨벳 로우패스 + 명상 리버브 센드)
    this.spotThemeBus = this.ctx.createGain();
    this.spotThemeBus.gain.value = 0.0001;
    this.spotThemeFilter = this.ctx.createBiquadFilter();
    this.spotThemeFilter.type = 'lowpass';
    this.spotThemeFilter.frequency.value = 1880;
    this.spotThemeFilter.Q.value = 0.38;
    this.spotThemeBus.connect(this.spotThemeFilter);
    this.spotThemeFilter.connect(this.masterGain);
    if (this.meditationReverbInput) {
      const spotRevSend = this.ctx.createGain();
      spotRevSend.gain.value = 0.52;
      this.spotThemeFilter.connect(spotRevSend);
      spotRevSend.connect(this.meditationReverbInput);
    }

    // 수면 경계를 넘나들 때(잠수·부상 약 0.7초) 바깥 파도 소리가 먹먹한 물속 울림으로 부드럽게 잠기는 로우패스 필터
    this.immersionFilter = this.ctx.createBiquadFilter();
    this.immersionFilter.type = 'lowpass';
    this.immersionFilter.frequency.value = this.waterMode === 'underwater' ? 320 : 14000;
    this.immersionFilter.Q.value = 0.45;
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

    if (this.meditationReverbInput) {
      const bowlRevSend = this.ctx.createGain();
      bowlRevSend.gain.value = 0.58;
      this.bowlBus.connect(bowlRevSend);
      bowlRevSend.connect(this.meditationReverbInput);

      const sfxRevSend = this.ctx.createGain();
      sfxRevSend.gain.value = 0.26;
      this.sfxBus.connect(sfxRevSend);
      sfxRevSend.connect(this.meditationReverbInput);
    }

    // 심해 고래 노래용 부드러운 수중 잔향
    this.whaleEchoInput = this.ctx.createGain();
    this.whaleEchoInput.connect(this.whaleBus);

    const delay1 = this.ctx.createDelay(2.0);
    delay1.delayTime.value = 0.42;
    const delay2 = this.ctx.createDelay(2.0);
    delay2.delayTime.value = 0.88;

    const echoFilter1 = this.ctx.createBiquadFilter();
    echoFilter1.type = 'lowpass';
    echoFilter1.frequency.value = 390;
    echoFilter1.Q.value = 0.45;

    const echoFilter2 = this.ctx.createBiquadFilter();
    echoFilter2.type = 'lowpass';
    echoFilter2.frequency.value = 280;
    echoFilter2.Q.value = 0.45;

    const echoFeedback = this.ctx.createGain();
    echoFeedback.gain.value = 0.30;
    const echoWet1 = this.ctx.createGain();
    echoWet1.gain.value = 0.38;
    const echoWet2 = this.ctx.createGain();
    echoWet2.gain.value = 0.24;

    this.whaleEchoInput.connect(delay1);
    delay1.connect(echoFilter1);
    echoFilter1.connect(echoWet1);
    echoWet1.connect(this.whaleBus);

    echoFilter1.connect(delay2);
    delay2.connect(echoFilter2);
    echoFilter2.connect(echoFeedback);
    echoFeedback.connect(delay1);
    echoFilter2.connect(echoWet2);
    echoWet2.connect(this.whaleBus);

    // 심리스 벨벳 핑크 버퍼 & 바람 히스가 전혀 없는 따뜻한 브라운-핑크 수류 버퍼(ASMR 파도·해류 전용)
    this.noiseBuffer = this._createSeamlessPinkBuffer(12, 0);
    this.velvetBuffer = this._createSeamlessPinkBuffer(12, 1);
    this.waterBuffer = this._createWarmOceanWaterBuffer(14, 2);

    // =========================================================================
    // 1) 해변 명상 파도 ASMR (바람 소음·백색 히스 완전 제거!)
    //    - 연속 노이즈 8중 루프 대신, 먼 수평선의 아늑한 물결 숨결만 아주 낮게 깔고
    //    - 4방위 해안선에서 개별 파도가 '밀려옴 → 포근하게 부서짐 → 모래로 스며듦 → 고요한 여백'으로 호흡합니다.
    // =========================================================================
    const shoreSpots = [
      [0, 0.15, 13.5],
      [13.5, 0.15, 0],
      [0, 0.15, -13.5],
      [-13.5, 0.15, 0]
    ];
    this.shorePanners = [];
    shoreSpots.forEach(([sx, sy, sz]) => {
      const p3d = this._create3DPanner(sx, sy, sz, 10.5, 92.0, 0.52);
      if (p3d) {
        p3d.connect(this.wavesBus);
        this.shorePanners.push(p3d);
      }
    });

    // 파도와 파도 사이의 고요함을 받쳐 주는 먼 수평선 초저역 수류 잔향 (바람 소리 0%, 포근한 바다 공명만 은은히 유지)
    [
      { pan: -0.32, offset: 0.8, cutoff: 175, lfoHz: 0.052 },
      { pan:  0.32, offset: 7.4, cutoff: 165, lfoHz: 0.043 }
    ].forEach(bed => {
      const horizonSrc = this.ctx.createBufferSource();
      horizonSrc.buffer = this.waterBuffer;
      horizonSrc.loop = true;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 46;
      hp.Q.value = 0.35;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = bed.cutoff;
      lp.Q.value = 0.38;

      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = bed.lfoHz;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 24;
      lfo.connect(lfoDepth);
      lfoDepth.connect(lp.frequency);

      const bedGain = this.ctx.createGain();
      bedGain.gain.value = 0.11;

      horizonSrc.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      this._connectToBusWithPan(bedGain, this.wavesBus, bed.pan);
      horizonSrc.start(this.ctx.currentTime, bed.offset);
      lfo.start();
    });

    // =========================================================================
    // 2) 바닷속 3D 입체 심해 공간음 (고주파 히스 없는 따뜻한 수류 버퍼로 두 귀를 포근히 감싸는 물멍 베이스)
    // =========================================================================
    const deepConfigs = [
      { buf: this.waterBuffer, cutoff: 158, lfoHz: 0.042, pan: -0.52, offset: 1.2 },
      { buf: this.waterBuffer, cutoff: 172, lfoHz: 0.054, pan:  0.52, offset: 8.1 }
    ];
    deepConfigs.forEach(cfg => {
      const subSrc = this.ctx.createBufferSource();
      subSrc.buffer = cfg.buf;
      subSrc.loop = true;

      const lp1 = this.ctx.createBiquadFilter();
      lp1.type = 'lowpass';
      lp1.frequency.value = cfg.cutoff;
      lp1.Q.value = 0.42;

      const lp2 = this.ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.value = 225;
      lp2.Q.value = 0.38;

      const slowFlowLfo = this.ctx.createOscillator();
      slowFlowLfo.type = 'sine';
      slowFlowLfo.frequency.value = cfg.lfoHz;
      const flowMod = this.ctx.createGain();
      flowMod.gain.value = 22;
      slowFlowLfo.connect(flowMod);
      flowMod.connect(lp1.frequency);

      const layerGain = this.ctx.createGain();
      layerGain.gain.value = 0.72;

      subSrc.connect(lp1);
      lp1.connect(lp2);
      lp2.connect(layerGain);
      this._connectToBusWithPan(layerGain, this.deepWaterBus, cfg.pan);

      subSrc.start(this.ctx.currentTime, cfg.offset);
      slowFlowLfo.start();
    });

    // 해저 온천 광장 3D 공간 온기 음원
    const hsSrc = this.ctx.createBufferSource();
    hsSrc.buffer = this.waterBuffer;
    hsSrc.loop = true;
    const hsLp = this.ctx.createBiquadFilter();
    hsLp.type = 'lowpass';
    hsLp.frequency.value = 260;
    hsLp.Q.value = 0.40;
    this.hotSpringSpatialGain = this.ctx.createGain();
    this.hotSpringSpatialGain.gain.value = 0.22;
    hsSrc.connect(hsLp);
    hsLp.connect(this.hotSpringSpatialGain);
    this.hotSpringPanner = this._create3DPanner(this.hotSpringPos.x, this.hotSpringPos.y, this.hotSpringPos.z, 5.5, 42.0, 1.15);
    if (this.hotSpringPanner) {
      this.hotSpringSpatialGain.connect(this.hotSpringPanner);
      this.hotSpringPanner.connect(this.deepWaterBus);
    }
    hsSrc.start(this.ctx.currentTime, 2.4);

    // =========================================================================
    // 3) 유영 시 비단결 물살 소리 (거친 바람 질감 없이 부드러운 수류 결)
    // =========================================================================
    const glideSrc = this.ctx.createBufferSource();
    glideSrc.buffer = this.waterBuffer;
    glideSrc.loop = true;

    const glideHp = this.ctx.createBiquadFilter();
    glideHp.type = 'highpass';
    glideHp.frequency.value = 120;
    glideHp.Q.value = 0.35;

    const glideLp = this.ctx.createBiquadFilter();
    glideLp.type = 'lowpass';
    glideLp.frequency.value = 360;
    glideLp.Q.value = 0.40;

    const glideGain = this.ctx.createGain();
    glideGain.gain.value = 0.22;

    glideSrc.connect(glideHp);
    glideHp.connect(glideLp);
    glideLp.connect(glideGain);
    glideGain.connect(this.bubblesBus);
    glideSrc.start(this.ctx.currentTime, 4.4);

    // =========================================================================
    // 4) 수면 수영 잔물결 레이어 (백색 히스 없이 차분하고 둥근 수면 호흡)
    // =========================================================================
    const lapSrc = this.ctx.createBufferSource();
    lapSrc.buffer = this.waterBuffer;
    lapSrc.loop = true;

    const lapHp = this.ctx.createBiquadFilter();
    lapHp.type = 'highpass';
    lapHp.frequency.value = 135;
    lapHp.Q.value = 0.35;

    const lapLp = this.ctx.createBiquadFilter();
    lapLp.type = 'lowpass';
    lapLp.frequency.value = 390;
    lapLp.Q.value = 0.42;

    const lapLfo = this.ctx.createOscillator();
    lapLfo.type = 'sine';
    lapLfo.frequency.value = 0.12;
    const lapMod = this.ctx.createGain();
    lapMod.gain.value = 85;
    lapLfo.connect(lapMod);
    lapMod.connect(lapLp.frequency);

    const lapGain = this.ctx.createGain();
    lapGain.gain.value = 0.26;
    lapSrc.connect(lapHp);
    lapHp.connect(lapLp);
    lapLp.connect(lapGain);
    lapGain.connect(this.surfaceLapBus);
    lapSrc.start(this.ctx.currentTime, 1.5);
    lapLfo.start();

    // =========================================================================
    // 5) 수면 여우비 전용 비단결 빗방울 속삭임 레이어
    // =========================================================================
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.waterBuffer;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 1.24;

    const rainHp = this.ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 260;
    rainHp.Q.value = 0.36;

    this.rainToneFilter = this.ctx.createBiquadFilter();
    this.rainToneFilter.type = 'lowpass';
    this.rainToneFilter.frequency.value = 920;
    this.rainToneFilter.Q.value = 0.42;

    this.rainWhisperGain = this.ctx.createGain();
    this.rainWhisperGain.gain.value = 0.0;

    rainSrc.connect(rainHp);
    rainHp.connect(this.rainToneFilter);
    this.rainToneFilter.connect(this.rainWhisperGain);
    this.rainWhisperGain.connect(this.masterGain);
    rainSrc.start(this.ctx.currentTime, 6.2);
    this._sunshowerAudioLevel = 0;

    this.enabled = true;
    this._applyMixGains(0.05);
    this._scheduleNaturalShoreWaves();
    this._scheduleDeepBubbles();
    this._scheduleSurfaceLapping();
    this._scheduleSingingBowl();
    this._scheduleWhaleSong();
  }

  // 실제 바닷가에서 파도가 '밀려오고 → 부서지고 → 모래알로 스며들며 빠진 뒤 → 잠시 고요해지는' 자연 호흡 스케줄러
  _scheduleNaturalShoreWaves() {
    if (this.shoreWaveTimer) {
      clearTimeout(this.shoreWaveTimer);
      this.shoreWaveTimer = null;
    }
    const tickWave = (isInitial = false) => {
      const canPlayShore =
        this.ctx &&
        this.enabled &&
        !this.userMuted &&
        this.wavesBus &&
        (this.isLoadingScreenMode || this.waterMode === 'land' || this.waterMode === 'surface') &&
        this.wavesBus.gain.value > 0.03;

      if (canPlayShore) {
        const idx = this.shoreWaveCycleIdx++;
        // 매 파도마다 호흡 길이와 방향이 미묘하게 달라져 기계적인 반복감이 전혀 없는 자연 파도 연출
        const panCycle = [-0.34, 0.28, -0.12, 0.36, 0.0, -0.26];
        const pan = panCycle[idx % panCycle.length] + (Math.random() - 0.5) * 0.14;
        const isSurface = !this.isLoadingScreenMode && this.waterMode === 'surface';
        const strength = isSurface
          ? (0.58 + Math.random() * 0.18)
          : (0.80 + Math.random() * 0.24);
        const swellSec = 1.65 + Math.random() * 0.65;
        const crestSec = 0.48 + Math.random() * 0.24;
        const washSec = 2.95 + Math.random() * 1.05;

        this._triggerOrganicShoreWave({
          pan,
          shoreIdx: idx,
          strength,
          swellSec,
          crestSec,
          washSec
        });

        // 간헐적으로 반대편 모래톱에서 작고 잔잔한 잔물결이 뒤따라 스며드는 입체 해안 질감
        if (!isInitial && Math.random() < 0.46) {
          const lapDelayMs = Math.round((swellSec + crestSec * 0.8 + 0.9) * 1000);
          setTimeout(() => {
            if (
              this.ctx &&
              this.enabled &&
              !this.userMuted &&
              (this.isLoadingScreenMode || this.waterMode === 'land' || this.waterMode === 'surface')
            ) {
              this._triggerOrganicShoreWave({
                pan: -pan * 0.85,
                shoreIdx: idx + 2,
                strength: strength * 0.42,
                swellSec: 1.25,
                crestSec: 0.38,
                washSec: 2.25
              });
            }
          }, lapDelayMs);
        }
      }

      const nextIntervalMs = isInitial
        ? (5400 + Math.random() * 1600)
        : (6600 + Math.random() * 2900);
      this.shoreWaveTimer = setTimeout(() => tickWave(false), nextIntervalMs);
    };

    this.shoreWaveTimer = setTimeout(() => tickWave(true), 320);
  }

  // 바람 소리·백색 히스 제로! 따뜻한 물의 무게감과 모래 스며듦만 합성하는 단일 파도 ASMR 보이스
  _triggerOrganicShoreWave({
    pan = 0,
    shoreIdx = 0,
    strength = 0.88,
    swellSec = 1.85,
    crestSec = 0.54,
    washSec = 3.25,
    worldPos = null
  } = {}) {
    if (!this.ctx || !this.wavesBus || (!this.waterBuffer && !this.velvetBuffer)) return;
    const now = this.ctx.currentTime;
    const tCrest = now + swellSec;
    const tRollEnd = tCrest + crestSec;
    const tEnd = tRollEnd + washSec;
    const totalDur = swellSec + crestSec + washSec;
    const safeStrength = Math.max(0.15, Math.min(1.25, strength));

    // 1) 본체 너울 & 썰물 물결 (깊고 묵직한 브라운-핑크 수류 버퍼: 밀려올 때 열리고 모래에 스며들며 부드럽게 닫힘)
    const bodySrc = this.ctx.createBufferSource();
    bodySrc.buffer = this.waterBuffer || this.velvetBuffer;
    bodySrc.loop = true;
    bodySrc.playbackRate.setValueAtTime(0.92 + Math.random() * 0.10, now);
    bodySrc.playbackRate.linearRampToValueAtTime(0.78, tEnd);

    const bodyHp = this.ctx.createBiquadFilter();
    bodyHp.type = 'highpass';
    bodyHp.frequency.setValueAtTime(52, now);
    bodyHp.Q.value = 0.36;

    const bodyLp = this.ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.Q.value = 0.46;
    bodyLp.frequency.setValueAtTime(108, now);
    bodyLp.frequency.exponentialRampToValueAtTime(420, tCrest);
    bodyLp.frequency.exponentialRampToValueAtTime(510, tCrest + crestSec * 0.45);
    bodyLp.frequency.exponentialRampToValueAtTime(240, tRollEnd + washSec * 0.45);
    bodyLp.frequency.exponentialRampToValueAtTime(102, tEnd);

    const bodyGain = this.ctx.createGain();
    const peakBody = 0.56 * safeStrength;
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(peakBody * 0.58, now + swellSec * 0.72);
    bodyGain.gain.linearRampToValueAtTime(peakBody, tCrest + crestSec * 0.35);
    bodyGain.gain.linearRampToValueAtTime(peakBody * 0.46, tRollEnd + washSec * 0.28);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    bodySrc.connect(bodyHp);
    bodyHp.connect(bodyLp);
    bodyLp.connect(bodyGain);

    // 스테레오 이미지 + 4방위 해안 3D 공간감 동시 전달
    this._connectToBusWithPan(bodyGain, this.wavesBus, pan, worldPos);
    if (!worldPos && this.shorePanners && this.shorePanners.length > 0) {
      const sp = this.shorePanners[Math.abs(shoreIdx) % this.shorePanners.length];
      if (sp) {
        const spatialSend = this.ctx.createGain();
        spatialSend.gain.value = 0.36;
        bodyGain.connect(spatialSend);
        spatialSend.connect(sp);
      }
    }

    const offsetA = Math.random() * 10.0;
    bodySrc.start(now, offsetA, totalDur + 0.12);

    // 2) 파도마루가 모래사장에 포근하게 부서진 뒤 자갈·모래알 사이로 스며드는 부드러운 포말 결 (고주파 치찰음 완전 배제!)
    if (this.velvetBuffer) {
      const foamSrc = this.ctx.createBufferSource();
      foamSrc.buffer = this.velvetBuffer;
      foamSrc.loop = true;
      foamSrc.playbackRate.setValueAtTime(0.84, tCrest - 0.25);
      foamSrc.playbackRate.linearRampToValueAtTime(0.68, tEnd);

      const foamHp = this.ctx.createBiquadFilter();
      foamHp.type = 'highpass';
      foamHp.frequency.value = 145;
      foamHp.Q.value = 0.35;

      const foamLp = this.ctx.createBiquadFilter();
      foamLp.type = 'lowpass';
      foamLp.Q.value = 0.48;
      const foamStart = Math.max(now, tCrest - 0.28);
      foamLp.frequency.setValueAtTime(280, foamStart);
      foamLp.frequency.exponentialRampToValueAtTime(640, tCrest + crestSec * 0.40);
      foamLp.frequency.exponentialRampToValueAtTime(340, tRollEnd + washSec * 0.38);
      foamLp.frequency.exponentialRampToValueAtTime(145, tEnd);

      const foamGain = this.ctx.createGain();
      const peakFoam = 0.088 * safeStrength;
      foamGain.gain.setValueAtTime(0.0001, foamStart);
      foamGain.gain.linearRampToValueAtTime(peakFoam, tCrest + crestSec * 0.32);
      foamGain.gain.linearRampToValueAtTime(peakFoam * 0.38, tRollEnd + washSec * 0.30);
      foamGain.gain.exponentialRampToValueAtTime(0.0001, tEnd - 0.10);

      foamSrc.connect(foamHp);
      foamHp.connect(foamLp);
      foamLp.connect(foamGain);
      this._connectToBusWithPan(foamGain, this.wavesBus, pan * 0.75, worldPos);
      foamSrc.start(foamStart, Math.random() * 8.0, (tEnd - foamStart) + 0.08);
    }
  }

  _applyMixGains(rampSec = 0.35) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    let effDeep = this.levels.deepWater;
    let effWaves = this.levels.waves;
    let effBreeze = 0.0;
    let effBubbles = this.levels.bubbles;
    let effBowl = this.levels.singingBowl;
    let effWhale = this.levels.whaleSong;
    let effSurfaceLap = 0.0;

    if (this.isLoadingScreenMode) {
      // 물섬 로딩 화면: 바람 소음 없이 맑고 포근한 해변 파도 호흡만 재생
      effDeep = 0.0;
      effBubbles = 0.0;
      effBowl = 0.0;
      effWhale = 0.0;
      effSurfaceLap = 0.0;
      effWaves = 0.72;
      effBreeze = 0.0;
    } else if (this.waterMode === 'land') {
      // 섬 해변 위: 바람 노이즈를 0으로 차단하고, 자연스러운 파도 호흡과 은은한 명상 싱잉볼 여운이 평온하게 감쌈
      effDeep = 0.0;
      effBubbles = 0.0;
      effWhale = 0.0;
      effSurfaceLap = 0.0;
      effWaves = this.autoEnv ? Math.max(0.82, effWaves * 1.08) : effWaves;
      effBreeze = 0.0;
      effBowl = this.autoEnv ? Math.max(0.14, effBowl * 0.38) : effBowl * 0.45;
    } else if (this.waterMode === 'surface') {
      // 수면 위 수영 시: 차분한 파도 호흡과 부드러운 수면 물결
      effDeep = this.autoEnv ? effDeep * 0.08 : effDeep * 0.12;
      effWaves = this.autoEnv ? effWaves * 0.78 : effWaves;
      effBreeze = 0.0;
      effBubbles = this.isMovingActivity ? effBubbles * 0.18 : 0.0;
      effBowl = this.autoEnv ? Math.max(0.18, effBowl * 0.45) : effBowl;
      effWhale = 0.0;
      effSurfaceLap = Math.max(0.24, this.levels.waves * 0.56);
    } else {
      // 바닷속 잠수 중: 포근한 3D 수중 해류 + 명상 싱잉볼 + 깊은 고래 공명
      const dBoost = 1.0 + Math.min(0.26, this.depthRatio * 0.26);
      effBreeze = 0.0;
      if (this.autoEnv) {
        effWaves *= 0.02;
        effDeep *= 0.90 * dBoost;
        effBubbles *= this.isMovingActivity ? 0.65 : 0.18;
        effWhale *= (0.72 + this.depthRatio * 0.38);
      } else {
        effWaves *= 0.04;
        effBubbles *= this.isMovingActivity ? 0.72 : 0.20;
      }
      effSurfaceLap = 0.0;
      if (this.currentSpotId === 'blue_cave') {
        effWaves = 0.0;
        effBubbles *= 0.22;
        effDeep *= 0.65;
        effBowl = Math.max(0.24, effBowl * 1.32);
      } else if (this.currentSpotId === 'sea_of_light') {
        effBowl = Math.max(0.28, effBowl * 1.38);
      }
    }

    const setSmooth = (bus, val) => {
      if (!bus) return;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(Math.max(0, val), now + rampSec);
    };

    setSmooth(this.deepWaterBus, effDeep);
    setSmooth(this.wavesBus, effWaves * 0.94);
    setSmooth(this.breezeBus, effBreeze);
    setSmooth(this.surfaceLapBus, effSurfaceLap);
    setSmooth(this.bubblesBus, effBubbles * 0.82);
    setSmooth(this.bowlBus, effBowl);
    setSmooth(this.whaleBus, effWhale);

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
      if (this.ctx.state === 'suspended') this._safeResume();
    }

    this._applyMixGains(0.18);
    this._saveMix();

    if (isManualDrag && clamped > 0.08 && this.ctx && this.enabled) {
      const nowMs = Date.now();
      if (channelKey === 'bubbles' && nowMs - this.lastBubblePreviewTime > 700) {
        this.lastBubblePreviewTime = nowMs;
        this._playWarmChimeNote(392.0, 0.045, 0.42, 0.0, this.bubblesBus);
      } else if (channelKey === 'whaleSong' && nowMs - this.lastWhalePreviewTime > 3800) {
        this.lastWhalePreviewTime = nowMs;
        this._playDistantWhaleCall(0.056);
      } else if (channelKey === 'singingBowl' && nowMs - this.lastWhalePreviewTime > 2600) {
        this.lastWhalePreviewTime = nowMs;
        this._playSingingBowlTone(216.0, 0.024);
      } else if (channelKey === 'spotTheme' && !this.activeSpotThemeId && nowMs - (this.lastSpotPreviewTime || 0) > 850) {
        this.lastSpotPreviewTime = nowMs;
        this._playWarmChimeNote(523.25, 0.036 * clamped, 0.55, -0.15, this.sfxBus);
        setTimeout(() => {
          if (this.ctx && this.enabled) {
            this._playWarmChimeNote(659.25, 0.030 * clamped, 0.62, 0.15, this.sfxBus);
          }
        }, 120);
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
      if (this.ctx.state === 'suspended') this._safeResume();
    }

    this._applyMixGains(0.45);
    this._saveMix();
  }

  toggle() {
    if (!this.ctx) {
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
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.linearRampToValueAtTime(this.enabled ? 0.82 : 0.0, now + 0.35);
    if (this.enabled && this.ctx.state === 'suspended') {
      this._safeResume();
    }
    return this.enabled;
  }

  setWaterMode(mode, depthRatio = 0) {
    const prevUnder = Boolean(this.isUnderwater);
    this.waterMode = mode || 'land';
    this.isUnderwater = this.waterMode === 'underwater';
    this.depthRatio = Math.max(0, Math.min(1, depthRatio));
    if (!this.ctx) return;

    const crossedSubmerge = prevUnder !== this.isUnderwater;
    if (this.immersionFilter) {
      const now = this.ctx.currentTime;
      const curFreq = Math.max(120, Math.min(18000, this.immersionFilter.frequency.value || (prevUnder ? 340 : 16500)));
      const targetFreq = this.isUnderwater ? 340 : 16500;
      const sweepDur = crossedSubmerge ? 0.70 : 0.35;
      this.immersionFilter.frequency.cancelScheduledValues(now);
      this.immersionFilter.frequency.setValueAtTime(curFreq, now);
      this.immersionFilter.frequency.exponentialRampToValueAtTime(targetFreq, now + sweepDur);
    }
    if (this._sunshowerAudioLevel > 0.005) {
      this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
    }
    this._applyMixGains(crossedSubmerge ? 0.70 : (this.waterMode === 'land' ? 0.35 : 0.55));
  }

  // 수면 경계를 넘나들 때(잠수·부상 약 0.7초) 바깥 공기와 바닷속 울림이 부드럽게 이어지는 잠수 감각 전환음
  playSubmergeTransition(enteringUnderwater = true, worldPos = null) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    const dur = 0.70;

    if (this.velvetBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.velvetBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.58;
      filter.frequency.setValueAtTime(enteringUnderwater ? 980 : 210, now);
      filter.frequency.exponentialRampToValueAtTime(enteringUnderwater ? 185 : 1240, now + dur);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(enteringUnderwater ? 0.095 : 0.078, now + 0.14);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(env);
      this._connectToBusWithPan(env, this.sfxBus, 0, worldPos);
      src.start(now, Math.random() * 5.0, dur + 0.05);
    }

    // 귀가 물속에 포근히 잠기거나 수면 위로 탁 트이는 부드러운 수압 공명 스윕
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(enteringUnderwater ? 112 : 74, now);
    subOsc.frequency.exponentialRampToValueAtTime(enteringUnderwater ? 58 : 138, now + 0.56);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(enteringUnderwater ? 0.072 : 0.048, now + 0.11);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    subOsc.connect(subGain);
    this._connectToBusWithPan(subGain, this.sfxBus, 0, worldPos);
    subOsc.start(now);
    subOsc.stop(now + 0.65);
  }

  // 수면 여우비 소리: 물 밖에서는 잔잔한 수면 빗방울 소리, 잠수 중에는 머리 위 수면을 두드리는 아늑한 먹먹함으로 전환
  setSunshowerAudio(intensity = 0, waterMode = null) {
    const clamped = Math.max(0, Math.min(1, Number(intensity) || 0));
    this._sunshowerAudioLevel = clamped;
    if (!this.ctx || !this.rainWhisperGain || !this.rainToneFilter) return;

    const mode = waterMode || this.waterMode || 'land';
    const isUnder = mode === 'underwater';
    const now = this.ctx.currentTime;
    const targetGain = clamped <= 0.002 ? 0.0 : clamped * (isUnder ? 0.032 : 0.062);
    const targetCutoff = isUnder ? 340 : 1320;

    this.rainWhisperGain.gain.cancelScheduledValues(now);
    this.rainWhisperGain.gain.setValueAtTime(this.rainWhisperGain.gain.value, now);
    this.rainWhisperGain.gain.linearRampToValueAtTime(targetGain, now + 0.28);

    this.rainToneFilter.frequency.cancelScheduledValues(now);
    this.rainToneFilter.frequency.setValueAtTime(Math.max(120, this.rainToneFilter.frequency.value || targetCutoff), now);
    this.rainToneFilter.frequency.exponentialRampToValueAtTime(targetCutoff, now + 0.45);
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
    if (!targetBus) return;
    if (worldPos && Number.isFinite(worldPos.x) && Number.isFinite(worldPos.z)) {
      const p3d = this._create3DPanner(worldPos.x, worldPos.y || 0, worldPos.z, 5.0, 55.0, 0.9);
      if (p3d) {
        node.connect(p3d);
        p3d.connect(targetBus);
        return;
      }
    }
    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      panner.connect(targetBus);
    } else {
      node.connect(targetBus);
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

  // 기존 인터페이스 호환: 거슬리는 보글거림 대신 맑고 둥근 단일 물방울 울림으로 치유감 강화
  playOrganicBubble({
    baseFreq = 280,
    endMult = 1.18,
    duration = 0.24,
    volume = 0.045,
    pan = 0,
    cutoff = 860,
    q = 0.6,
    bus = null,
    worldPos = null
  } = {}) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const outBus = bus || this.sfxBus;
    const safeDur = Math.max(0.14, duration);
    const gentleMult = Math.min(1.20, Math.max(0.96, endMult));

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, baseFreq * gentleMult), now + safeDur);

    filter.type = 'lowpass';
    filter.frequency.value = Math.min(980, cutoff);
    filter.Q.value = Math.min(0.62, q);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.072, volume), now + safeDur * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    osc.connect(filter);
    filter.connect(gain);
    this._connectToBusWithPan(gain, outBus, pan, worldPos);

    osc.start(now);
    osc.stop(now + safeDur + 0.03);
  }

  // 바닷속 유영 중 가끔씩 한 방울씩만 아련하게 피어오르는 3D 수중 물방울 (연타·헬기 리듬 제로!)
  _scheduleDeepBubbles() {
    const pentatonicPool = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    const loop = () => {
      if (
        !this.isLoadingScreenMode &&
        this.ctx &&
        this.enabled &&
        this.waterMode === 'underwater' &&
        this.bubblesBus &&
        this.bubblesBus.gain.value > 0.02
      ) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 4.5 + Math.random() * 8.5;
        const worldPos = {
          x: this.listenerPos.x + Math.cos(angle) * dist,
          y: this.listenerPos.y + (Math.random() - 0.3) * 2.5,
          z: this.listenerPos.z + Math.sin(angle) * dist
        };
        const freq = pentatonicPool[Math.floor(Math.random() * pentatonicPool.length)];
        const vol = this.isMovingActivity ? 0.022 : 0.011;
        this._playWarmChimeNote(freq, vol, 0.56, Math.cos(angle) * 0.6, this.bubblesBus, worldPos);
      }
      const nextDelay = this.isMovingActivity
        ? (7400 + Math.random() * 5200)
        : (17500 + Math.random() * 9500);
      this.bubbleTimer = setTimeout(loop, nextDelay);
    };
    loop();
  }

  // 수면 위 수영 시 아주 가끔 부드럽게 스치는 물결 숨결
  _scheduleSurfaceLapping() {
    const loop = () => {
      const buf = this.waterBuffer || this.velvetBuffer;
      if (!this.isLoadingScreenMode && this.ctx && this.enabled && this.waterMode === 'surface' && this.surfaceLapBus && this.isMovingActivity && buf) {
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 390;
        lp.Q.value = 0.40;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.052, now + 0.32);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        src.connect(lp);
        lp.connect(g);
        this._connectToBusWithPan(g, this.surfaceLapBus, (Math.random() - 0.5) * 0.65);
        src.start(now, Math.random() * 6.0, 1.12);
      }
      this.surfaceLapTimer = setTimeout(loop, 5200 + Math.random() * 3800);
    };
    loop();
  }

  // 깊은 명상용 티베탄·크리스탈 싱잉볼 울림 (자연 치유 배음 주파수 순환)
  _scheduleSingingBowl() {
    const calmFrequencies = [144.0, 174.0, 192.0, 216.0, 256.0, 288.0];
    const loop = () => {
      if (!this.isLoadingScreenMode && this.ctx && this.enabled && this.bowlBus && this.bowlBus.gain.value > 0.02) {
        const f = calmFrequencies[Math.floor(Math.random() * calmFrequencies.length)];
        this._playSingingBowlTone(f, 0.024);
      }
      this.bowlTimer = setTimeout(loop, 10800 + Math.random() * 8200);
    };
    loop();
  }

  // 실제 수제 싱잉볼의 미세 맥놀이(약 0.3Hz 세타·알파파 공명)와 따뜻한 배음 감쇠 합성
  _playSingingBowlTone(freq, volume = 0.024) {
    if (!this.ctx || !this.enabled || !this.bowlBus) return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() - 0.5) * 0.58;

    const partials = [
      { mult: 1.0,    volRatio: 0.56, atk: 1.35, rel: 8.8, cut: 480 },
      { mult: 1.0016, volRatio: 0.48, atk: 1.50, rel: 8.8, cut: 480 },
      { mult: 2.001,  volRatio: 0.16, atk: 0.95, rel: 5.8, cut: 620 },
      { mult: 2.756,  volRatio: 0.06, atk: 0.45, rel: 3.2, cut: 780 }
    ];

    partials.forEach(p => {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.mult, now);

      lp.type = 'lowpass';
      lp.frequency.value = p.cut;
      lp.Q.value = 0.40;

      const v = Math.max(0.0005, volume * p.volRatio);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(v, now + p.atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.rel);

      osc.connect(lp);
      lp.connect(gain);
      this._connectToBusWithPan(gain, this.bowlBus, pan);
      osc.start(now);
      osc.stop(now + p.rel + 0.12);
    });
  }

  // 심해 협곡 저편에서 유영하듯 들려오는 3D 혹등고래 노래 (바닷속 잠수 시에만!)
  _scheduleWhaleSong() {
    const loop = () => {
      if (!this.isLoadingScreenMode && this.ctx && this.enabled && this.waterMode === 'underwater' && this.whaleBus && this.whaleBus.gain.value > 0.02) {
        this._playDistantWhaleCall(0.048 + Math.random() * 0.012);
      }
      this.whaleTimer = setTimeout(loop, 15000 + Math.random() * 9500);
    };
    loop();
  }

  _playDistantWhaleCall(volume = 0.052, isEchoReply = false) {
    if (!this.ctx || !this.enabled || !this.whaleEchoInput) return;
    const now = this.ctx.currentTime;
    const angle = Math.random() * Math.PI * 2;
    const worldPos = {
      x: Math.cos(angle) * 42,
      y: -14,
      z: Math.sin(angle) * 42
    };

    const isSigh = Math.random() > 0.42;
    const dur = isEchoReply ? 4.0 : (isSigh ? 5.4 : 5.8);
    const startF = isSigh ? (275 + Math.random() * 40) : (180 + Math.random() * 28);
    const midF = isSigh ? (194 + Math.random() * 22) : (236 + Math.random() * 30);
    const endF = isSigh ? (138 + Math.random() * 18) : (154 + Math.random() * 20);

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

    overtoneGain.gain.setValueAtTime(0.14, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.025, now + dur);

    formantFilter.type = 'lowpass';
    formantFilter.frequency.setValueAtTime(440, now);
    formantFilter.frequency.exponentialRampToValueAtTime(330, now + dur * 0.55);
    formantFilter.frequency.exponentialRampToValueAtTime(200, now + dur);
    formantFilter.Q.value = 0.65;

    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(volume * 0.85, now + dur * 0.32);
    envGain.gain.linearRampToValueAtTime(volume * 0.55, now + dur * 0.68);
    envGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    f0Osc.connect(formantFilter);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(formantFilter);
    formantFilter.connect(envGain);

    this._connectToBusWithPan(envGain, this.whaleEchoInput, Math.cos(angle) * 0.75, worldPos);

    f0Osc.start(now);
    overtoneOsc.start(now);
    f0Osc.stop(now + dur + 0.06);
    overtoneOsc.stop(now + dur + 0.06);

    if (!isEchoReply && Math.random() < 0.50) {
      setTimeout(() => {
        if (this.ctx && this.enabled && this.whaleBus && this.whaleBus.gain.value > 0.02) {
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

    // 1) 물살이 갈라지며 안기는 수면 스플래시 노이즈 레이어 (상단 물보라 '찰박' + 하단 물결 '쏴아')
    if (this.velvetBuffer) {
      // 청량한 물보라 크라운 레이어
      const spraySrc = this.ctx.createBufferSource();
      spraySrc.buffer = this.velvetBuffer;
      spraySrc.playbackRate.value = enteringWater ? (isBeachEntry ? 1.16 : 0.98) : 1.22;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(enteringWater ? (isBeachEntry ? 1120 : 880) : 960, now);
      bp.frequency.exponentialRampToValueAtTime(enteringWater ? 420 : 1280, now + 0.34);
      bp.Q.value = 0.82;

      const sprayGain = this.ctx.createGain();
      const sprayPeak = enteringWater ? (isBeachEntry ? 0.145 : 0.11) : 0.085;
      sprayGain.gain.setValueAtTime(0.0001, now);
      sprayGain.gain.linearRampToValueAtTime(sprayPeak, now + 0.018);
      sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      spraySrc.connect(bp);
      bp.connect(sprayGain);
      this._connectToBusWithPan(sprayGain, this.sfxBus, 0, worldPos);
      spraySrc.start(now, Math.random() * 3.5, 0.42);

      // 포근하게 감싸는 중저역 물결 잔향 레이어
      const washSrc = this.ctx.createBufferSource();
      washSrc.buffer = this.velvetBuffer;
      washSrc.playbackRate.value = enteringWater ? 0.86 : 1.05;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(enteringWater ? 680 : 480, now);
      lp.frequency.exponentialRampToValueAtTime(enteringWater ? 215 : 740, now + 0.62);
      lp.Q.value = 0.55;

      const washGain = this.ctx.createGain();
      washGain.gain.setValueAtTime(0.0001, now);
      washGain.gain.linearRampToValueAtTime(enteringWater ? 0.115 : 0.085, now + 0.065);
      washGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);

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
      plungeOsc.frequency.setValueAtTime(isBeachEntry ? 198 : 172, now);
      plungeOsc.frequency.exponentialRampToValueAtTime(76, now + 0.145);

      plungeLp.type = 'lowpass';
      plungeLp.frequency.value = 460;

      plungeGain.gain.setValueAtTime(0.0001, now);
      plungeGain.gain.linearRampToValueAtTime(isBeachEntry ? 0.135 : 0.105, now + 0.012);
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
          { delay: 0.028, f0: isBeachEntry ? 152 : 136, f1: isBeachEntry ? 348 : 305, dur: 0.118, vol: isBeachEntry ? 0.125 : 0.095, pan: -0.06 },
          { delay: 0.102, f0: 238, f1: 505, dur: 0.092, vol: isBeachEntry ? 0.078 : 0.058, pan: 0.09 },
          { delay: 0.178, f0: 325, f1: 635, dur: 0.074, vol: isBeachEntry ? 0.046 : 0.034, pan: -0.04 }
        ]
      : [
          { delay: 0.015, f0: 245, f1: 455, dur: 0.092, vol: 0.068, pan: -0.05 },
          { delay: 0.088, f0: 340, f1: 590, dur: 0.075, vol: 0.044, pan: 0.06 }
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

  // 바다의 기적 시작 시: 경고음·반복음 없이 처음 시작할 때 맑고 포근한 알림 차임벨 1회만 은은하게 재생!
  playMiracleSound(type = 'bluetears') {
    if (!this.ensureReady()) return;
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
    if (this.caveDropTimer) {
      clearTimeout(this.caveDropTimer);
      this.caveDropTimer = null;
    }
    if (this.spotThemeTimer) {
      clearTimeout(this.spotThemeTimer);
      this.spotThemeTimer = null;
    }

    // 4대 비밀명소 전용 명상 앨범급 서정 화성 & 벨벳 앰비언트 편곡
    const themeConfigs = {
      coral_garden: {
        id: 'coral_garden',
        style: 'musicbox_waltz',
        title: '윤슬 산호 정원의 핑크빛 물결 자장가',
        stepMs: 920, // 느리고 평온한 3/4박자 명상 자장가 왈츠 (24박 = 8마디 서정 프레이즈)
        filterHz: 2080,
        jitterMs: 24,
        // FMaj9 - Cadd9/E - Dm11 - BbMaj9 - FMaj7/A - Gm9 - C13sus4 - FMaj9 (쉼표 0으로 여백의 미 구현)
        melody: [
          523.25, 659.25, 783.99,
          659.25, 587.33, 0,
          523.25, 587.33, 698.46,
          659.25, 0,      587.33,
          523.25, 659.25, 880.00,
          783.99, 698.46, 587.33,
          523.25, 587.33, 440.00,
          523.25, 0,      0
        ],
        harpBars: [
          [174.61, 261.63, 329.63, 392.00], // FMaj9
          [164.81, 261.63, 293.66, 392.00], // Cadd9/E
          [146.83, 220.00, 261.63, 349.23], // Dm11
          [116.54, 220.00, 261.63, 329.63], // BbMaj9
          [110.00, 220.00, 261.63, 349.23], // FMaj7/A
          [98.00,  196.00, 220.00, 293.66], // Gm9
          [130.81, 196.00, 293.66, 349.23], // C13sus4
          [174.61, 261.63, 329.63, 440.00]  // FMaj9
        ]
      },
      blue_cave: {
        id: 'blue_cave',
        style: 'crystal_glass_cave',
        title: '달빛 수정 신전의 사파이어 공명 성가',
        stepMs: 2680, // 깊고 고요한 무박 호흡 + 유리 합창 스웰 + 달빛 크리스탈 하프 선율 + 은은한 물방울 메아리
        filterHz: 1920,
        jitterMs: 120,
        caveSteps: [
          { chord: [130.81, 196.00, 293.66, 311.13], mel: [587.33, 622.25], drop: 783.99 }, // Cm11
          { chord: [103.83, 207.65, 261.63, 311.13], mel: [523.25, 466.16], drop: 622.25 }, // AbMaj9
          { chord: [98.00,  196.00, 233.08, 349.23], mel: [466.16, 587.33], drop: 698.46 }, // EbMaj9/G
          { chord: [87.31,  174.61, 261.63, 311.13], mel: [523.25, 0],      drop: 783.99 }, // Fm9
          { chord: [130.81, 196.00, 233.08, 293.66], mel: [698.46, 622.25], drop: 587.33 }, // Cm9
          { chord: [103.83, 207.65, 261.63, 349.23], mel: [587.33, 523.25], drop: 698.46 }, // Ab6/9
          { chord: [87.31,  174.61, 233.08, 311.13], mel: [466.16, 392.00], drop: 523.25 }, // Fm11
          { chord: [98.00,  196.00, 261.63, 293.66], mel: [392.00, 0],      drop: 587.33 }  // Gm11
        ]
      },
      kelp_forest: {
        id: 'kelp_forest',
        style: 'emerald_harp_sanctuary',
        title: '천년 세계수 해초 숲의 셀틱 하프와 숨결 선율',
        stepMs: 1460, // 여유롭게 숨 쉬는 첼로 패드 & 어쿠스틱 셀틱 하프 & 우드플룻 하모닉스 (16단계 = 4화성 순환)
        filterHz: 2040,
        jitterMs: 42,
        forestSteps: [
          // 1마디: AMaj9
          { pad: [110.00, 220.00, 277.18, 329.63], arp: [220.00, 329.63, 415.30, 493.88], mel: 554.37, dur: 2.5, dew: 880.00 },
          { pad: null,                             arp: [277.18, 329.63, 440.00, 493.88], mel: 659.25, dur: 2.0, dew: 0 },
          { pad: null,                             arp: [220.00, 329.63, 415.30, 493.88], mel: 739.99, dur: 2.6, dew: 987.77 },
          { pad: null,                             arp: [277.18, 415.30, 493.88],         mel: 659.25, dur: 2.2, dew: 0 },
          // 2마디: F#m11
          { pad: [92.50,  185.00, 277.18, 329.63], arp: [185.00, 277.18, 369.99, 493.88], mel: 554.37, dur: 2.4, dew: 830.61 },
          { pad: null,                             arp: [220.00, 329.63, 440.00, 554.37], mel: 659.25, dur: 2.0, dew: 0 },
          { pad: null,                             arp: [185.00, 277.18, 369.99, 440.00], mel: 493.88, dur: 2.6, dew: 0 },
          { pad: null,                             arp: [220.00, 329.63, 440.00],         mel: 0,      dur: 0,   dew: 739.99 },
          // 3마디: DMaj9
          { pad: [73.42,  146.83, 220.00, 277.18], arp: [146.83, 220.00, 277.18, 369.99], mel: 587.33, dur: 2.4, dew: 880.00 },
          { pad: null,                             arp: [185.00, 277.18, 369.99, 440.00], mel: 659.25, dur: 2.0, dew: 0 },
          { pad: null,                             arp: [146.83, 220.00, 329.63, 440.00], mel: 739.99, dur: 2.5, dew: 987.77 },
          { pad: null,                             arp: [220.00, 293.66, 369.99],         mel: 587.33, dur: 2.2, dew: 0 },
          // 4마디: E6/9
          { pad: [82.41,  164.81, 246.94, 369.99], arp: [164.81, 246.94, 329.63, 415.30], mel: 659.25, dur: 2.4, dew: 830.61 },
          { pad: null,                             arp: [246.94, 329.63, 415.30, 493.88], mel: 554.37, dur: 2.1, dew: 0 },
          { pad: null,                             arp: [164.81, 246.94, 369.99, 493.88], mel: 493.88, dur: 2.7, dew: 0 },
          { pad: null,                             arp: [246.94, 329.63, 440.00],         mel: 0,      dur: 0,   dew: 659.25 }
        ]
      },
      sea_of_light: {
        id: 'sea_of_light',
        style: 'aurora_starlight',
        title: '심해 은하수의 무중력 오로라 명상곡',
        stepMs: 3280, // 광활한 심해 우주 서브 호흡 + 벨벳 오로라 합창 패드 + 중음역 꿈결 별빛 하프 (8화성 순환)
        filterHz: 1960,
        jitterMs: 110,
        auroraChords: [
          { sub: 69.30,  pad: [138.59, 207.65, 261.63, 349.23], bowl: 277.18, stars: [523.25, 622.25, 698.46, 830.61] }, // DbMaj9
          { sub: 58.27,  pad: [116.54, 174.61, 207.65, 311.13], bowl: 0,      stars: [466.16, 523.25, 622.25, 698.46] }, // Bbm11
          { sub: 92.50,  pad: [185.00, 233.08, 277.18, 349.23], bowl: 185.00, stars: [554.37, 622.25, 698.46, 932.33] }, // GbMaj9
          { sub: 103.83, pad: [155.56, 207.65, 261.63, 349.23], bowl: 0,      stars: [466.16, 523.25, 622.25, 783.99] }, // Ab6/9
          { sub: 87.31,  pad: [174.61, 233.08, 261.63, 311.13], bowl: 261.63, stars: [523.25, 587.33, 698.46, 783.99] }, // Fm11
          { sub: 92.50,  pad: [185.00, 233.08, 277.18, 415.30], bowl: 0,      stars: [554.37, 698.46, 830.61, 698.46] }, // GbMaj9(#11)
          { sub: 77.78,  pad: [155.56, 233.08, 277.18, 349.23], bowl: 233.08, stars: [466.16, 554.37, 622.25, 698.46] }, // Ebm9
          { sub: 103.83, pad: [155.56, 207.65, 277.18, 349.23], bowl: 0,      stars: [415.30, 523.25, 622.25, 523.25] }  // Ab13sus4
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
        this.spotThemeFilter.frequency.setValueAtTime(this.spotThemeFilter.frequency.value || 1850, now);
        this.spotThemeFilter.frequency.linearRampToValueAtTime(chosenTheme.filterHz || 2000, now + 0.95);
      }
      this._applyMixGains(0.85);
    }

    if (chosenTheme) {
      const cycleLen = chosenTheme.style === 'musicbox_waltz'
        ? chosenTheme.melody.length
        : (chosenTheme.style === 'emerald_harp_sanctuary'
            ? chosenTheme.forestSteps.length
            : (chosenTheme.style === 'crystal_glass_cave'
                ? chosenTheme.caveSteps.length
                : chosenTheme.auroraChords.length));

      const tickSpotTheme = () => {
        if (this.currentSpotId !== chosenTheme.id) return;
        if (this.ctx && this.enabled && !this.userMuted && this.spotThemeBus) {
          this._playSecretSpotThemeStep(chosenTheme, this.spotThemeStep);
          this.spotThemeStep = (this.spotThemeStep + 1) % cycleLen;
        }
        const jitter = (Math.random() - 0.5) * (chosenTheme.jitterMs || 30);
        this.spotThemeTimer = setTimeout(tickSpotTheme, Math.max(420, chosenTheme.stepMs + jitter));
      };
      if (this.ctx && this.enabled && !this.userMuted && this.spotThemeBus) {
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
        this.caveDropTimer = setTimeout(scheduleCaveDrop, 6200 + Math.random() * 4200);
      };
      this.caveDropTimer = setTimeout(scheduleCaveDrop, 1400);
    }
  }

  _playSecretSpotThemeStep(theme, stepIdx) {
    if (!this.ctx || !this.enabled || !this.spotThemeBus) return;
    const now = this.ctx.currentTime;

    if (theme.style === 'musicbox_waltz') {
      // [1. 산호 정원] 따뜻한 벨벳 패드 + 페어리 하프 아르페지오 + 여백이 살아 있는 로즈 벨 3/4박자 명상 자장가
      const beatInBar = stepIdx % 3;
      const barIdx = Math.floor(stepIdx / 3) % theme.harpBars.length;
      const harpChord = theme.harpBars[barIdx];
      if (beatInBar === 0) {
        this._triggerCoralWarmPad(harpChord, 2.95);
        harpChord.forEach((hFreq, idx) => {
          this._triggerHarpPluckVoice(hFreq, idx === 0 ? 0.026 : 0.018, idx === 0 ? 2.45 : 1.95, (idx - 1.5) * 0.22, idx * 0.14);
        });
      } else {
        // 2·3박에는 은은한 내성 하프 현 하나만 살포시 얹어 왈츠의 부드러운 물결감 유지
        const innerFreq = harpChord[beatInBar === 1 ? 2 : 3];
        if (innerFreq) {
          this._triggerHarpPluckVoice(innerFreq, 0.013, 1.55, beatInBar === 1 ? -0.18 : 0.18, 0.04);
        }
      }
      const melFreq = theme.melody[stepIdx % theme.melody.length];
      if (melFreq && melFreq > 0) {
        const accent = beatInBar === 0 ? 0.028 : 0.022;
        this._triggerCelestaBellVoice(melFreq, accent, 1.85, Math.sin(stepIdx * 0.7) * 0.24, beatInBar === 0 ? 0.06 : 0.02);
      }
    } else if (theme.style === 'crystal_glass_cave') {
      // [2. 달빛 수정 신전] 깊은 크리스탈 글래스 합창 스웰 + 달빛 하프 서정 선율 + 중음역 사파이어 물방울 메아리
      const st = theme.caveSteps[stepIdx % theme.caveSteps.length];
      st.chord.forEach((gFreq, idx) => {
        this._triggerBowedGlassVoice(gFreq, 0.018 - idx * 0.0020, 1.18, 3.65, (idx - 1.5) * 0.26, idx * 0.16);
      });
      if (Array.isArray(st.mel)) {
        st.mel.forEach((mFreq, mIdx) => {
          if (mFreq && mFreq > 0) {
            this._triggerSunbeamHarmonicVoice(mFreq, 0.022 - mIdx * 0.003, 2.35, mIdx === 0 ? -0.18 : 0.20, 0.35 + mIdx * 1.12);
          }
        });
      }
      if (st.drop && st.drop > 0) {
        this._triggerCrystalDropletEcho(st.drop, 0.68);
      }
    } else if (theme.style === 'emerald_harp_sanctuary') {
      // [3. 해초 숲] 포근한 첼로 숨결 패드 + 어쿠스틱 셀틱 하프 아르페지오 + 부드러운 우드플룻 하모닉스 선율
      const st = theme.forestSteps[stepIdx % theme.forestSteps.length];
      if (st.pad) {
        this._triggerForestWarmPadChord(st.pad);
      }
      if (Array.isArray(st.arp)) {
        st.arp.forEach((aFreq, idx) => {
          const pan = -0.32 + idx * 0.21;
          const gain = idx === 0 ? 0.024 : (0.018 - idx * 0.0016);
          this._triggerAcousticForestHarp(aFreq, gain, idx === 0 ? 2.85 : 2.30, pan, idx * 0.28);
        });
      }
      if (st.mel && st.mel > 0) {
        const melPan = Math.sin(stepIdx * 0.75) * 0.18;
        this._triggerSunbeamHarmonicVoice(st.mel, 0.026, st.dur || 2.3, melPan, 0.16);
      }
      if (st.dew && st.dew > 0) {
        this._triggerStarTwinkleVoice(st.dew, 0.012, 1.95, (stepIdx % 2 === 0 ? 0.32 : -0.32), 0.82);
      }
    } else if (theme.style === 'aurora_starlight') {
      // [4. 빛의 바다] 깊은 무중력 서브 호흡 + 벨벳 오로라 합창 패드 + 싱잉볼 배음 + 꿈결 중음역 별빛 아르페지오
      const stage = theme.auroraChords[stepIdx % theme.auroraChords.length];
      this._triggerAuroraPadChord(stage.sub, stage.pad, now);
      if (stage.bowl && stage.bowl > 0) {
        this._playSingingBowlTone(stage.bowl, 0.015);
      }
      if (Array.isArray(stage.stars)) {
        stage.stars.forEach((sFreq, sIdx) => {
          const pan = (sIdx % 2 === 0 ? -1 : 1) * (0.18 + sIdx * 0.08);
          this._triggerAcousticForestHarp(sFreq, 0.016 - sIdx * 0.0015, 2.55, pan, 0.48 + sIdx * 0.56);
        });
      }
    }

    this.spotThemeNoteCount = (this.spotThemeNoteCount || 0) + 1;
  }

  _triggerCoralWarmPad(freqs, durationSec = 2.9) {
    if (!this.ctx || !this.spotThemeBus || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    freqs.slice(0, 3).forEach((f, idx) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(f, t0);
      oscB.frequency.setValueAtTime(f * 1.0018, t0);

      const mixB = this.ctx.createGain();
      mixB.gain.value = 0.22;

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.max(240, f * 2.0), t0);
      lpf.Q.value = 0.42;

      const peak = idx === 0 ? 0.016 : 0.011;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      oscA.connect(lpf);
      oscB.connect(mixB);
      mixB.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1) * 0.24);

      oscA.start(t0);
      oscB.start(t0);
      oscA.stop(t0 + durationSec + 0.08);
      oscB.stop(t0 + durationSec + 0.08);
    });
  }

  // 따뜻한 로즈 일렉트릭 피아노·벨 음색 (날카로운 금속 타격음 대신 포근한 2배음 + 벨벳 어택)
  _triggerCelestaBellVoice(freq, peakGain, decaySec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, t0);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(2200, freq * 3.0), t0);
    lpf.Q.value = 0.40;

    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(peakGain, t0 + 0.028);
    g1.gain.exponentialRampToValueAtTime(peakGain * 0.42, t0 + decaySec * 0.38);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(peakGain * 0.16, t0 + 0.014);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.45, decaySec * 0.36));

    osc1.connect(lpf);
    osc2.connect(g2);
    g2.connect(lpf);
    lpf.connect(g1);
    this._connectToBusWithPan(g1, this.spotThemeBus, pan);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + decaySec + 0.08);
    osc2.stop(t0 + Math.min(0.50, decaySec * 0.40) + 0.05);
  }

  _triggerHarpPluckVoice(freq, peakGain, decaySec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscFund = this.ctx.createOscillator();
    const oscWarm = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    const gWarm = this.ctx.createGain();

    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, t0);
    oscWarm.type = 'triangle';
    oscWarm.frequency.setValueAtTime(freq, t0);
    gWarm.gain.value = 0.35;

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(2400, freq * 3.4), t0);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.25), t0 + decaySec * 0.72);
    lpf.Q.value = 0.42;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peakGain, t0 + 0.026);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    oscFund.connect(lpf);
    oscWarm.connect(gWarm);
    gWarm.connect(lpf);
    lpf.connect(g);
    this._connectToBusWithPan(g, this.spotThemeBus, pan);
    oscFund.start(t0);
    oscWarm.start(t0);
    oscFund.stop(t0 + decaySec + 0.06);
    oscWarm.stop(t0 + decaySec + 0.06);
  }

  _triggerBowedGlassVoice(freq, peakGain, attackSec, releaseSec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(freq * 0.9986, t0);
    oscB.frequency.setValueAtTime(freq * 1.0014, t0);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.max(280, freq * 2.4), t0);
    lpf.Q.value = 0.38;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peakGain, t0 + attackSec);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attackSec + releaseSec);

    oscA.connect(lpf);
    oscB.connect(lpf);
    lpf.connect(g);
    this._connectToBusWithPan(g, this.spotThemeBus, pan);

    const stopT = t0 + attackSec + releaseSec + 0.08;
    oscA.start(t0);
    oscB.start(t0);
    oscA.stop(stopT);
    oscB.stop(stopT);
  }

  _triggerCrystalDropletEcho(freq, startOffsetSec = 0.45) {
    if (!this.ctx || !this.spotThemeBus) return;
    const taps = [
      { delay: 0.0,  gain: 0.020, pan: -0.46, ratio: 1.0 },
      { delay: 0.44, gain: 0.012, pan:  0.44, ratio: 1.498 }, // 완전5도 성전 메아리
      { delay: 0.92, gain: 0.007, pan: -0.22, ratio: 1.0 }    // 고요한 동음 잔향
    ];
    taps.forEach(tap => {
      const t0 = this.ctx.currentTime + startOffsetSec + tap.delay;
      const osc = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * tap.ratio, t0);
      lpf.type = 'lowpass';
      lpf.frequency.value = 1350;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(tap.gain, t0 + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      osc.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, tap.pan);
      osc.start(t0);
      osc.stop(t0 + 1.32);
    });
  }

  _triggerForestWarmPadChord(freqs) {
    if (!this.ctx || !this.spotThemeBus || !Array.isArray(freqs)) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f, t0);
      osc2.frequency.setValueAtTime(f * 1.0015, t0);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.max(240, f * 2.1), t0);
      lpf.Q.setValueAtTime(0.45, t0);

      const peak = idx === 0 ? 0.020 : Math.max(0.008, 0.015 - idx * 0.002);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 1.30);
      g.gain.setValueAtTime(peak * 0.85, t0 + 3.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.9);

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.24;

      osc1.connect(lpf);
      osc2.connect(g2);
      g2.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1.5) * 0.22);

      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + 6.0);
      osc2.stop(t0 + 6.0);
    });
  }

  _triggerAcousticForestHarp(freq, peakGain, decaySec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const oscFund = this.ctx.createOscillator();
    const oscOct = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const gFund = this.ctx.createGain();
    const gOct = this.ctx.createGain();

    // 어쿠스틱 나일론·셀틱 하프 현의 둥글고 따스한 기본음 + 은은한 2배음 울림
    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, t0);
    oscOct.type = 'triangle';
    oscOct.frequency.setValueAtTime(freq * 2.0, t0);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(2600, freq * 3.8), t0);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(280, freq * 1.25), t0 + decaySec * 0.72);
    lpf.Q.value = 0.40;

    gFund.gain.setValueAtTime(0.0001, t0);
    gFund.gain.linearRampToValueAtTime(peakGain, t0 + 0.022);
    gFund.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    gOct.gain.setValueAtTime(0.0001, t0);
    gOct.gain.linearRampToValueAtTime(peakGain * 0.18, t0 + 0.012);
    gOct.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.60, decaySec * 0.40));

    oscFund.connect(gFund);
    oscOct.connect(lpf);
    lpf.connect(gOct);
    gOct.connect(gFund);
    this._connectToBusWithPan(gFund, this.spotThemeBus, pan);

    oscFund.start(t0);
    oscOct.start(t0);
    oscFund.stop(t0 + decaySec + 0.06);
    oscOct.stop(t0 + Math.min(0.68, decaySec * 0.46));
  }

  _triggerSunbeamHarmonicVoice(freq, peakGain, decaySec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const osc3 = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const gMain = this.ctx.createGain();
    const gHarm = this.ctx.createGain();

    // 숨결처럼 포근히 피어오르는 우드플룻·하프 하모닉스 선율 음색
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.0014, t0);
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.0, t0);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(1850, freq * 2.6), t0);
    lpf.Q.value = 0.38;

    gMain.gain.setValueAtTime(0.0001, t0);
    gMain.gain.linearRampToValueAtTime(peakGain, t0 + 0.085);
    gMain.gain.exponentialRampToValueAtTime(peakGain * 0.46, t0 + decaySec * 0.48);
    gMain.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

    gHarm.gain.setValueAtTime(0.0001, t0);
    gHarm.gain.linearRampToValueAtTime(peakGain * 0.14, t0 + 0.045);
    gHarm.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.85, decaySec * 0.45));

    osc1.connect(lpf);
    osc2.connect(lpf);
    osc3.connect(gHarm);
    gHarm.connect(lpf);
    lpf.connect(gMain);
    this._connectToBusWithPan(gMain, this.spotThemeBus, pan);

    const stopT = t0 + decaySec + 0.08;
    osc1.start(t0);
    osc2.start(t0);
    osc3.start(t0);
    osc1.stop(stopT);
    osc2.stop(stopT);
    osc3.stop(t0 + Math.min(0.92, decaySec * 0.50));
  }

  _triggerAuroraPadChord(subFreq, padFreqs, t0) {
    if (!this.ctx || !this.spotThemeBus) return;
    // 심해 은하수 무중력 서브베이스 호흡
    if (subFreq) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(subFreq, t0);
      sg.gain.setValueAtTime(0.0001, t0);
      sg.gain.linearRampToValueAtTime(0.025, t0 + 1.35);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.0);
      sub.connect(sg);
      this._connectToBusWithPan(sg, this.spotThemeBus, 0);
      sub.start(t0);
      sub.stop(t0 + 5.1);
    }
    // 좌우 디튠된 벨벳 오로라 합창 패드
    padFreqs.forEach((pFreq, idx) => {
      const oscL = this.ctx.createOscillator();
      const oscR = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      oscL.type = 'triangle';
      oscR.type = 'sine';
      oscL.frequency.setValueAtTime(pFreq * 0.9975, t0);
      oscR.frequency.setValueAtTime(pFreq * 1.0025, t0);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(pFreq * 2.1, t0);
      lpf.frequency.linearRampToValueAtTime(pFreq * 3.1, t0 + 1.9);
      lpf.frequency.linearRampToValueAtTime(pFreq * 1.7, t0 + 4.9);
      lpf.Q.value = 0.42;

      const peak = 0.017 - idx * 0.002;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.008, peak), t0 + 1.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.1);

      oscL.connect(lpf);
      oscR.connect(lpf);
      lpf.connect(g);
      this._connectToBusWithPan(g, this.spotThemeBus, (idx - 1.5) * 0.28);
      oscL.start(t0);
      oscR.start(t0);
      oscL.stop(t0 + 5.2);
      oscR.stop(t0 + 5.2);
    });
  }

  _triggerStarTwinkleVoice(freq, peakGain, decaySec, pan, offsetSec = 0) {
    if (!this.ctx || !this.spotThemeBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, offsetSec);
    const osc = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(1600, freq * 2.0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.005, peakGain), t0 + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);
    osc.connect(lpf);
    lpf.connect(g);
    this._connectToBusWithPan(g, this.spotThemeBus, pan);
    osc.start(t0);
    osc.stop(t0 + decaySec + 0.06);
  }

  _playCaveWaterDrop() {
    if (!this.ctx || !this.enabled) return;
    const base = 466.16 + Math.random() * 120;
    this._playWarmChimeNote(base, 0.032, 0.56, (Math.random() - 0.5) * 0.50);
    setTimeout(() => {
      if (!this.ctx || !this.enabled || this.currentSpotId !== 'blue_cave') return;
      this._playWarmChimeNote(base * 1.498, 0.015, 0.68, (Math.random() - 0.5) * 0.60);
    }, 380);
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
