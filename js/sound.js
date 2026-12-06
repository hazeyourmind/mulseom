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

// Db Major 크리스마스 오르골 메들리 (업로드 오르골 모티프 오마주 + 고요한 밤 거룩한 밤 + 위 위시 유 어 메리 크리스마스 + 징글벨 자장가)
const MUSICBOX_SEMITONE_MAP = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3,
  E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8,
  Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11
};
const _musicBoxFreqCache = Object.create(null);
function getMusicBoxNoteFreq(noteName) {
  if (_musicBoxFreqCache[noteName]) return _musicBoxFreqCache[noteName];
  const m = /^([A-G][#b]?)(\d)$/.exec(noteName);
  if (!m) return 554.37;
  const midi = (Number(m[2]) + 1) * 12 + (MUSICBOX_SEMITONE_MAP[m[1]] || 0);
  const hz = 440.0 * Math.pow(2, (midi - 69) / 12);
  _musicBoxFreqCache[noteName] = hz;
  return hz;
}

const MB_Q = 0.40;
const MB_E = MB_Q * 0.5;
const MB_DQ = MB_Q * 1.5;
const MB_H = MB_Q * 2.0;
const MB_DH = MB_Q * 3.0;
const XMAS_MUSICBOX_SCORE = [
  // Intro (업로드 오르골 7.93s ~ 18.94s 실제 음표 진행: 프레이즈 A + 프레이즈 B)
  // 프레이즈 A (7.93s ~ 12.60s)
  [['Ab5', 'Db7'], MB_Q, 0.88], [['Eb5', 'Gb6', 'Eb7'], MB_Q, 0.92], [['F5', 'Db7'], MB_Q, 0.84], [['C6', 'C7'], MB_Q, 0.86],
  [['Eb6', 'Bb6'], MB_Q, 0.90], [['F6', 'Ab6'], MB_E, 0.84], [['Db6'], MB_E, 0.72], [['Ab5'], MB_E, 0.68], [['Db5'], MB_DH + 0.20, 0.86],
  // 프레이즈 B (12.60s ~ 18.94s)
  [['Db6'], MB_Q, 0.74], [['Eb6'], MB_Q, 0.76], [['Db5', 'F6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.68],
  [['F6', 'F7'], MB_Q, 0.86], [['Db6'], MB_Q, 0.74], [['C6', 'Eb7'], MB_Q, 0.82], [['Eb5', 'Eb6', 'Bb6'], MB_Q, 0.92],
  [['Ab5'], MB_Q, 0.72], [['Ab5', 'Ab6'], MB_Q, 0.88], [['Db5', 'Db6', 'F6'], MB_DH + 0.40, 0.90],

  // Part 1: 고요한 밤 거룩한 밤 (Silent Night, 24 bars in 3/4)
  [['Db5', 'Ab6'], MB_DQ, 0.92], [['Bb6'], MB_E, 0.80], [['Ab5', 'Ab6'], MB_Q, 0.84],
  [['Db6', 'F6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.56], [['Db6'], MB_Q, 0.60],
  [['Db5', 'Ab6'], MB_DQ, 0.90], [['Bb6'], MB_E, 0.80], [['Ab5', 'Ab6'], MB_Q, 0.84],
  [['Db6', 'F6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.56], [['Db6'], MB_Q, 0.60],

  [['Ab5', 'Eb7'], MB_Q, 0.94], [['Eb6'], MB_Q, 0.62], [['Ab5', 'Eb7'], MB_Q, 0.84],
  [['Ab5', 'C7'], MB_Q, 0.90], [['Eb6'], MB_Q, 0.62], [['Ab5'], MB_Q, 0.58],
  [['Db5', 'Db7'], MB_Q, 0.92], [['Ab5'], MB_Q, 0.62], [['Db6', 'Db7'], MB_Q, 0.84],
  [['Db5', 'Ab6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.58], [['Db6'], MB_Q, 0.62],

  [['Gb5', 'Bb6'], MB_Q, 0.90], [['Db6'], MB_Q, 0.62], [['Gb6', 'Bb6'], MB_Q, 0.82],
  [['Gb5', 'Db7'], MB_DQ, 0.92], [['C7'], MB_E, 0.80], [['Db6', 'Bb6'], MB_Q, 0.82],
  [['Db5', 'Ab6'], MB_DQ, 0.90], [['Bb6'], MB_E, 0.80], [['Ab5', 'Ab6'], MB_Q, 0.82],
  [['Db6', 'F6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.56], [['Db6'], MB_Q, 0.60],

  [['Gb5', 'Bb6'], MB_Q, 0.90], [['Db6'], MB_Q, 0.62], [['Gb6', 'Bb6'], MB_Q, 0.82],
  [['Gb5', 'Db7'], MB_DQ, 0.92], [['C7'], MB_E, 0.80], [['Db6', 'Bb6'], MB_Q, 0.82],
  [['Db5', 'Ab6'], MB_DQ, 0.90], [['Bb6'], MB_E, 0.80], [['Ab5', 'Ab6'], MB_Q, 0.82],
  [['Db6', 'F6'], MB_Q, 0.88], [['Ab5'], MB_Q, 0.56], [['Db6'], MB_Q, 0.60],

  [['Ab5', 'Eb7'], MB_Q, 0.94], [['Eb6'], MB_Q, 0.62], [['Ab5', 'Eb7'], MB_Q, 0.84],
  [['Ab5', 'F7'], MB_DQ, 0.96], [['Eb7'], MB_E, 0.82], [['Eb6', 'C7'], MB_Q, 0.82],
  [['Db5', 'Db7'], MB_Q, 0.92], [['Ab5'], MB_Q, 0.62], [['Db6'], MB_Q, 0.64],
  [['Db5', 'F7'], MB_Q, 0.94], [['Ab5'], MB_Q, 0.60], [['Db6'], MB_Q, 0.62],

  [['Db5', 'Db7'], MB_Q, 0.88], [['Ab5', 'Ab6'], MB_Q, 0.78], [['Db6', 'F6'], MB_Q, 0.74],
  [['Ab5', 'Ab6'], MB_DQ, 0.84], [['Gb6'], MB_E, 0.74], [['Eb6'], MB_Q, 0.72],
  [['Db5', 'Db6'], MB_Q, 0.86], [['Ab5'], MB_Q, 0.60], [['F6'], MB_Q, 0.72],
  [['Db6'], MB_DH + 0.14, 0.76],

  // Part 2: 위 위시 유 어 메리 크리스마스 (We Wish You a Merry Christmas, 8 bars in 3/4)
  [['Ab5'], MB_Q, 0.74],
  [['Db5', 'Db6'], MB_Q, 0.88], [['Ab5', 'Db6'], MB_E, 0.76], [['Eb6'], MB_E, 0.78], [['Db6'], MB_E, 0.76], [['C6'], MB_E, 0.74],
  [['Gb5', 'Bb5'], MB_Q, 0.84], [['Db6', 'Bb5'], MB_Q, 0.76], [['Bb5'], MB_Q, 0.72],
  [['Eb5', 'Eb6'], MB_Q, 0.88], [['Bb5', 'Eb6'], MB_E, 0.78], [['F6'], MB_E, 0.80], [['Eb6'], MB_E, 0.78], [['Db6'], MB_E, 0.76],
  [['Ab5', 'C6'], MB_Q, 0.84], [['Eb6', 'Ab5'], MB_Q, 0.76], [['Ab5'], MB_Q, 0.72],
  [['F5', 'F6'], MB_Q, 0.90], [['C6', 'F6'], MB_E, 0.80], [['Gb6'], MB_E, 0.82], [['F6'], MB_E, 0.80], [['Eb6'], MB_E, 0.78],
  [['Bb5', 'Db6'], MB_Q, 0.86], [['F6', 'Bb5'], MB_Q, 0.76], [['Ab5'], MB_E, 0.70], [['Ab5'], MB_E, 0.70],
  [['Gb5', 'Bb5'], MB_Q, 0.84], [['Ab5', 'Eb6'], MB_Q, 0.84], [['Eb5', 'C6'], MB_Q, 0.82],
  [['Db5', 'Db6'], MB_H + 0.14, 0.90], [['Ab5'], MB_Q, 0.64],

  // Part 3: 징글벨 오르골 자장가 & 별빛 코다 (Jingle Bells Lullaby & Coda, 8 bars)
  [['Db5', 'F6'], MB_Q, 0.86], [['Ab5', 'F6'], MB_Q, 0.78], [['Db6', 'F6'], MB_H, 0.82],
  [['Ab5', 'F6'], MB_Q, 0.84], [['Eb6', 'F6'], MB_Q, 0.76], [['Ab5', 'F6'], MB_H, 0.80],
  [['Db5', 'F6'], MB_Q, 0.86], [['Ab6'], MB_Q, 0.84], [['Db6'], MB_DQ, 0.80], [['Eb6'], MB_E, 0.78],
  [['Db5', 'F6'], MB_H, 0.88], [['Ab5'], MB_Q, 0.62], [['Db6'], MB_Q, 0.64],
  [['Gb5', 'Gb6'], MB_Q, 0.86], [['Db6', 'Gb6'], MB_Q, 0.80], [['Gb6'], MB_DQ, 0.82], [['Gb6'], MB_E, 0.74],
  [['Db5', 'Gb6'], MB_Q, 0.82], [['F6'], MB_Q, 0.78], [['Ab5', 'F6'], MB_Q, 0.76], [['F6'], MB_E, 0.72], [['F6'], MB_E, 0.72],
  [['Ab5', 'Eb6'], MB_Q, 0.84], [['Eb6'], MB_Q, 0.76], [['Db6'], MB_Q, 0.76], [['Eb6'], MB_Q, 0.78],
  [['Ab5', 'Ab6'], MB_Q, 0.86], [['Db7'], MB_E, 0.88], [['Ab6'], MB_E, 0.78], [['F6'], MB_E, 0.72], [['Db6'], MB_E, 0.66],
  [['Ab5'], MB_Q, 0.60], [['Db5'], MB_DH + 0.65, 0.68]
];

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
    this.isMulseomRiderMode = false;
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
    this.masterPreBus = null;
    this.masterLimiter = null;
    this._masterConnected = false;
    this._busesConnected = false;
    this.moodId = 'day'; // 'day' | 'sunset' | 'moonlight'
    this.shoreProximity = 0.75; // 0(섬 깊은 안쪽) ~ 1(발목 해안선 바로 앞)
    this._activeMiracleId = null;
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
    this.waterBuffer = null;
    this._underwaterAmbientNodesReady = false;
    this._underwaterAmbientIdleTimer = null;
    this._underwaterAmbientIdleIsRic = false;
    this._lastHotSpringUpdateMs = 0;
    this.campfireBus = null;
    this.campfirePanner = null;
    this.campfireInput = null;
    this.campfireAudioBuffer = null;
    this._campfireRawArrayBuffer = null;
    this._campfireLoadingPromise = null;
    this.campfireLoopSource = null;
    this.nearestCampfireDist = 999;
    this.isSittingAtCampfire = false;
    this.nearestCampfirePos = null;
    this._campfireAtten = 0;
    this.campfireVolume = 0.40;
    try {
      const savedCfVol = typeof localStorage !== 'undefined' ? localStorage.getItem('mulmeong_campfire_vol_v1') : null;
      if (savedCfVol !== null && savedCfVol !== '' && Number.isFinite(Number(savedCfVol))) {
        this.campfireVolume = Math.max(0, Math.min(1, Number(savedCfVol)));
      }
    } catch (e) {}
    this.campfireMuted = this.campfireVolume <= 0.001;
    this._lastCampfireGainUpdateMs = 0;
    this.musicBoxBus = null;
    this.musicBoxRevSend = null;
    this.musicBoxPanner = null;
    this.musicBoxInput = null;
    this.musicBoxFilter = null;
    this.musicBoxAudioBuffer = null;
    this._musicBoxRawArrayBuffer = null;
    this._musicBoxLoadingPromise = null;
    this._musicBoxBufferTriedFetch = false;
    this._musicBoxWaitingCtxRunning = false;
    this.musicBoxLoopSource = null;
    this.musicBoxTineClips = null;
    this.musicBoxTimer = null;
    this.musicBoxStepIdx = 0;
    this._musicBoxNextNoteTime = 0;
    this.nearestMusicBoxDist = 999;
    this.isOnMusicBoxIceberg = false;
    this.nearestMusicBoxPos = null;
    this._musicBoxAtten = 0;
    this.musicBoxVolume = 0.52;
    try {
      const savedMbVol = typeof localStorage !== 'undefined' ? localStorage.getItem('mulmeong_musicbox_vol_v1') : null;
      if (savedMbVol !== null && savedMbVol !== '' && Number.isFinite(Number(savedMbVol))) {
        this.musicBoxVolume = Math.max(0, Math.min(1, Number(savedMbVol)));
      }
    } catch (e) {}
    this.musicBoxMuted = this.musicBoxVolume <= 0.001;
    this._lastMusicBoxGainUpdateMs = 0;
    this.shorePanners = [];
    this.sfxBus = null;

    this.noiseBuffer = null;
    this.velvetBuffer = null;
    this.waterBuffer = null;
    this.gentleWaveClips = [];
    this.sandStepClips = [];
    this.snowStepClips = [];
    this.shallowWaterStepClips = [];
    this._sandStepVariant = 0;
    this._snowStepVariant = 0;
    this._shallowStepVariant = 0;
    this._lastSandStepAt = 0;
    this._lastShoreWaveAt = 0;
    this._lastWaveClipIdx = -1;
    this._waveSetIdx = 0;

    this.shoreWaveTimer = null;
    this.shoreWaveCycleIdx = 0;
    this.beachWaveAudioBuffer = null;
    this._beachWaveRawArrayBuffer = null;
    this._beachWaveLoadingPromise = null;
    this._beachWaveFailedAt = 0;
    this._beachWaveWaitingCtxRunning = false;
    this._beachWaveLoopStart = 0;
    this._beachWaveLoopEnd = 23.4;
    this.beachWaveLoopSource = null;
    this.beachWaveLoopGain = null;
    this._beachWaveStopTimer = null;
    this.campfireCrackleTimer = null;
    this.sparklerTimer = null;
    this._sparklerActive = false;
    this.sunshowerTimer = null;
    this.sunshowerAudioBuffer = null;
    this._sunshowerRawArrayBuffer = null;
    this._sunshowerLoadingPromise = null;
    this._sunshowerBufferTriedFetch = false;
    this._sunshowerWaitingCtxRunning = false;
    this.sunshowerLoopSource = null;
    this.sunshowerHp = null;
    this.sunshowerLp = null;
    this.sunshowerGain = null;
    this._sunshowerAudioLevel = 0;
    this._lastSunshowerGainUpdateMs = 0;
    this.natureAmbienceTimer = null;
    this._lastShootingStarAt = 0;
    this._lastChatSfxAt = 0;
    this._lastWhaleSplashAt = 0;
    this._lastWhaleJumpAt = 0;
    this._lastWhaleLandAt = 0;
    this.whaleSplashLandBuffer = null;
    this._whaleSplashLandRaw = null;
    this._whaleSplashLandLoading = null;
    this._whaleSplashLandTriedFetch = false;
    this.whaleSplashJumpBuffer = null;
    this._whaleSplashJumpRaw = null;
    this._whaleSplashJumpLoading = null;
    this._whaleSplashJumpTriedFetch = false;
    this.stoneSkipHitBuffer = null;
    this._stoneSkipHitRaw = null;
    this._stoneSkipHitLoading = null;
    this._stoneSkipHitTriedFetch = false;
    this.stoneSkipEndBuffer = null;
    this._stoneSkipEndRaw = null;
    this._stoneSkipEndLoading = null;
    this._stoneSkipEndTriedFetch = false;
    this.rideSplashJumpBuffer = null;
    this._rideSplashJumpRaw = null;
    this._rideSplashJumpLoading = null;
    this._rideSplashJumpTriedFetch = false;
    this.rideSplashLandBuffer = null;
    this._rideSplashLandRaw = null;
    this._rideSplashLandLoading = null;
    this._rideSplashLandTriedFetch = false;
    this._lastRideSplashJumpAt = 0;
    this._lastRideSplashLandAt = 0;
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
    this.listenerRight = { x: 1, y: 0, z: 0 };
    this.listenerForward = { x: 0, y: 0, z: -1 };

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
    if (typeof savedMix.campfireVolume === 'number' && Number.isFinite(savedMix.campfireVolume)) {
      this.campfireVolume = Math.max(0, Math.min(1, savedMix.campfireVolume));
      this.campfireMuted = this.campfireVolume <= 0.001;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('mulmeong_campfire_vol_v1', String(Math.round(this.campfireVolume * 100) / 100));
        }
      } catch (e) {}
    }
    if (typeof savedMix.musicBoxVolume === 'number' && Number.isFinite(savedMix.musicBoxVolume)) {
      this.musicBoxVolume = Math.max(0, Math.min(1, savedMix.musicBoxVolume));
      this.musicBoxMuted = this.musicBoxVolume <= 0.001;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('mulmeong_musicbox_vol_v1', String(Math.round(this.musicBoxVolume * 100) / 100));
        }
      } catch (e) {}
    }
    if (typeof savedMix.autoEnv === 'boolean') this.autoEnv = savedMix.autoEnv;
    if (savedMix.presetId) this.presetId = savedMix.presetId;
    if (this.ctx) this._applyMixGains(0.25);
  }

  exportAccountMix() {
    return {
      presetId: this.presetId,
      autoEnv: this.autoEnv,
      campfireVolume: Math.round((typeof this.campfireVolume === 'number' ? this.campfireVolume : 0.40) * 100) / 100,
      musicBoxVolume: Math.round((typeof this.musicBoxVolume === 'number' ? this.musicBoxVolume : 0.52) * 100) / 100,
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
        const busTarget = this.masterPreBus || this.masterGain;
        if (this.masterPreBus) {
          if (this.masterLimiter) {
            this.masterPreBus.connect(this.masterLimiter);
            this.masterLimiter.connect(this.masterGain);
          } else {
            this.masterPreBus.connect(this.masterGain);
          }
        }
        if (this.immersionFilter) {
          this.immersionFilter.connect(busTarget);
          [this.wavesBus, this.breezeBus, this.surfaceLapBus].forEach(bus => {
            if (bus) bus.connect(this.immersionFilter);
          });
        }
        if (this.spotThemeFilter) this.spotThemeFilter.connect(busTarget);
        if (this.meditationReverbWet) this.meditationReverbWet.connect(busTarget);
        [
          this.deepWaterBus,
          this.bubblesBus,
          this.bowlBus,
          this.whaleBus,
          this.sfxBus,
          this.campfireBus,
          this.musicBoxBus,
          this.sunshowerGain
        ].forEach(bus => {
          if (bus) bus.connect(busTarget);
        });
        if (this.musicBoxBus && this.musicBoxRevSend && this.meditationReverbInput) {
          this.musicBoxBus.connect(this.musicBoxRevSend);
          this.musicBoxRevSend.connect(this.meditationReverbInput);
        }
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

    this._clearUnderwaterAmbientIdleTimer();
    this._underwaterAmbientNodesReady = false;
    this.waterBuffer = null;
    this.hotSpringSpatialGain = null;
    this.ctx = null;
    this.masterGain = null;
    this.masterPreBus = null;
    this.masterLimiter = null;
    this._masterConnected = false;
    this._busesConnected = false;
    this._stopCampfireCrackles();
    if (this.sparklerTimer) {
      clearTimeout(this.sparklerTimer);
      this.sparklerTimer = null;
    }
    if (this.sunshowerTimer) {
      clearTimeout(this.sunshowerTimer);
      this.sunshowerTimer = null;
    }
    this._stopSunshowerLoopSource();
    this.sunshowerLoopSource = null;
    this._sunshowerWaitingCtxRunning = false;
    this._lastSunshowerGainUpdateMs = 0;
    this.sunshowerHp = null;
    this.sunshowerLp = null;
    this.sunshowerGain = null;
    this._stopRealBeachWaveLoop(true);
    this.beachWaveAudioBuffer = null;
    this._beachWaveLoadingPromise = null;
    this._beachWaveWaitingCtxRunning = false;
    this.stoneSkipHitBuffer = null;
    this._stoneSkipHitLoading = null;
    this.stoneSkipEndBuffer = null;
    this._stoneSkipEndLoading = null;
    this.rideSplashJumpBuffer = null;
    this._rideSplashJumpLoading = null;
    this.rideSplashLandBuffer = null;
    this._rideSplashLandLoading = null;
    if (this.natureAmbienceTimer) {
      clearTimeout(this.natureAmbienceTimer);
      this.natureAmbienceTimer = null;
    }
    this._feedbackGainNodes = [];
    this._loopSources = [];
    this.campfireLoopSource = null;
    this._campfireAtten = 0;
    this._lastCampfireGainUpdateMs = 0;
    this._stopMusicBoxLoop();
    this.musicBoxLoopSource = null;
    this.musicBoxAudioBuffer = null;
    this._musicBoxLoadingPromise = null;
    this._musicBoxBufferTriedFetch = false;
    this._musicBoxWaitingCtxRunning = false;
    this.musicBoxRevSend = null;
    this._musicBoxAtten = 0;
    this._lastMusicBoxGainUpdateMs = 0;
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
    this._stopCampfireCrackles();
    if (this.sparklerTimer) {
      clearTimeout(this.sparklerTimer);
      this.sparklerTimer = null;
    }
    if (this.sunshowerTimer) {
      clearTimeout(this.sunshowerTimer);
      this.sunshowerTimer = null;
    }
    if (this.natureAmbienceTimer) {
      clearTimeout(this.natureAmbienceTimer);
      this.natureAmbienceTimer = null;
    }
    this._stopCampfireLoopSource();
    this._stopMusicBoxLoop();
    this._stopSunshowerLoopSource();
    this._stopRealBeachWaveLoop(true);
    this._clearUnderwaterAmbientIdleTimer();
    this._lastSunshowerGainUpdateMs = 0;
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
        this.campfireBus,
        this.musicBoxBus,
        this.sunshowerGain,
        this.immersionFilter,
        this.spotThemeFilter,
        this.meditationReverbWet,
        this.masterPreBus,
        this.masterLimiter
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
            this._clearUnderwaterAmbientIdleTimer();
            this._underwaterAmbientNodesReady = false;
            this.waterBuffer = null;
            this.hotSpringSpatialGain = null;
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
    this._syncRealBeachWaveLoop();
    if (!this.bubbleTimer) this._scheduleDeepBubbles();
    if (!this.surfaceLapTimer) this._scheduleSurfaceLapping();
    if (!this.whaleTimer) this._scheduleWhaleSong();
    if (!this.natureAmbienceTimer) this._scheduleNatureAmbience();
    if (this.campfireLoopSource && !this.campfireCrackleTimer) this._scheduleCampfireCrackles();
    if (
      (!this.campfireLoopSource || (this.campfireLoopSource && this.campfireLoopSource.context !== this.ctx)) &&
      !this.campfireMuted &&
      this.waterMode === 'land' &&
      (this.isSittingAtCampfire || this.nearestCampfireDist <= 9.2)
    ) {
      this._campfireAtten = 0;
      this._lastCampfireGainUpdateMs = 0;
      this.setNearestCampfireDistance(this.nearestCampfireDist, this.isSittingAtCampfire, this.nearestCampfirePos);
    }
    if (
      !this.musicBoxTimer &&
      (!this.musicBoxLoopSource || this.musicBoxLoopSource.context !== this.ctx) &&
      !this.musicBoxMuted &&
      (this.waterMode === 'land' || this.waterMode === 'surface') &&
      (this.isOnMusicBoxIceberg || this.nearestMusicBoxDist <= 12.5)
    ) {
      this._musicBoxAtten = 0;
      this._lastMusicBoxGainUpdateMs = 0;
      this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
    }
    if (this.currentSpotId && !this.spotThemeTimer) {
      const spotToRestore = this.currentSpotId;
      this.currentSpotId = null;
      this.setSecretSpotAudio(spotToRestore);
    }
    if (this._sunshowerAudioLevel > 0.005 && (!this.sunshowerLoopSource || this.sunshowerLoopSource.context !== this.ctx)) {
      this._lastSunshowerGainUpdateMs = 0;
      this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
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
        // 화면이 실제로 숨겨진 상태(document.hidden)일 때만 백그라운드 정지 수행
        // 화면이 켜진 채로 단순히 포커스만 빠졌을 때(!document.hidden)는 모닥불·파도 ASMR이 끊기지 않도록 유지합니다.
        if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
          this._suspendForBackground();
        }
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
    if (!this._beachWaveFailedAt || this.beachWaveAudioBuffer) {
      this._syncRealBeachWaveLoop();
      return;
    }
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
    this.isMulseomRiderMode = false;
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
    if (this.isUnderwater) {
      this._ensureUnderwaterAmbientNodes();
    } else {
      this._scheduleUnderwaterAmbientNodesIdle();
    }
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

  setMulseomRiderMode(active) {
    const next = Boolean(active);
    if (this.isMulseomRiderMode === next) return;
    this.isMulseomRiderMode = next;
    this._applyMixGains(0.24);
    if (next) {
      this._stopRealBeachWaveLoop(false);
      if (typeof this._stopCampfireLoopSource === 'function') this._stopCampfireLoopSource();
      if (typeof this._stopMusicBoxLoop === 'function') this._stopMusicBoxLoop();
      if (typeof this._stopSunshowerLoopSource === 'function') this._stopSunshowerLoopSource();
    } else {
      this._lastCampfireGainUpdateMs = 0;
      this._lastMusicBoxGainUpdateMs = 0;
      if (this._sunshowerAudioLevel > 0.003) {
        this._lastSunshowerGainUpdateMs = 0;
        this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
      }
      this._syncRealBeachWaveLoop();
    }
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

  // 펭귄 빙하섬 눈 위를 걸을 때 발밑에서 들리는 '뽀드득~ 포슬!' 눈 결정 압축 발자국 샘플 합성기
  _createSoftSnowStepClip(variantIdx = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `snow|${sampleRate}|${variantIdx}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const durationSec = 0.165;
    const len = Math.floor(sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const out = buf.getChannelData(0);

    let rng = (0x517cc1b7 ^ ((variantIdx + 1) * 15485863)) >>> 0;
    const nextRand = () => {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      return (rng >>> 0) / 4294967296.0;
    };

    let lp1 = 0, lp2 = 0, hp1 = 0, hp2 = 0;
    let crunchCluster = 0.45;
    const twoPi = 2 * Math.PI;
    const squeakFreq = 1120 + (variantIdx % 4) * 95;
    let sqPh = 0;

    for (let i = 0; i < len; i++) {
      const u = i / len;
      // 2단 압착 포락선: 앞꿈치 첫 눌림(u~0.18) + 눈 결정 뽀드득 결착(u~0.52)
      const p1 = Math.exp(-Math.pow((u - 0.18) / 0.12, 2));
      const p2 = 0.88 * Math.exp(-Math.pow((u - 0.50) / 0.20, 2));
      let env = Math.min(1.0, p1 + p2);
      if (u < 0.04) env *= 0.5 - 0.5 * Math.cos((u / 0.04) * Math.PI);
      if (u > 0.84) env *= 0.5 + 0.5 * Math.cos(((u - 0.84) / 0.16) * Math.PI);

      // 얼음 미세 결정이 톡톡 부서지며 눌리는 불규칙 클러스터(딱딱한 자갈이 아닌 폭신한 눈 결정)
      if ((i & 11) === 0) {
        const snap = Math.pow(nextRand(), 2.2);
        crunchCluster = crunchCluster * 0.48 + (0.28 + snap * 1.45) * 0.52;
      }

      const w = (nextRand() * 2.0 - 1.0) * crunchCluster;
      // 520Hz ~ 1950Hz 눈 압착 대역 (치찰음 배제)
      const lpCut = 0.26 - 0.09 * u;
      lp1 += lpCut * (w - lp1);
      lp2 += lpCut * (lp1 - lp2);
      hp1 += 0.072 * (lp2 - hp1);
      const band = lp2 - hp1;
      hp2 += 0.072 * (band - hp2);
      const crystalCrunch = band - hp2;

      // 아주 미세하고 귀여운 '뽀드득' 마찰 공명(눈 온도가 낮을 때 특유의 부드러운 공명)
      sqPh += (twoPi * (squeakFreq * (1.0 - 0.14 * u))) / sampleRate;
      const squeakEnv = Math.exp(-Math.pow((u - 0.34) / 0.14, 2));
      const softSqueak = Math.sin(sqPh) * squeakEnv * 0.032 * crunchCluster;

      // 폭신한 눈밭 저역 쿠션감(135Hz -> 88Hz)
      const cushion = u < 0.35
        ? Math.sin((i / sampleRate) * twoPi * (135 - u * 120)) * Math.exp(-u * 9.5) * 0.12
        : 0;

      out[i] = crystalCrunch * env + softSqueak + cushion;
    }

    let maxAbs = 0.0001;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(out[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = 0.72 / maxAbs;
    for (let i = 0; i < len; i++) {
      out[i] = Math.tanh(out[i] * scale * 1.12) * 0.84;
    }
    return this._saveCachedAudioBuffer(cacheKey, buf);
  }

  // 발목 깊이의 얕은 바닷물가를 걸을 때 '찰박~ 퐁!' 맑은 물장구 발자국 샘플 합성기 (바람 노이즈 0%)
  _createShallowWaterStepClip(variantIdx = 0) {
    const sampleRate = this.ctx.sampleRate;
    const cacheKey = `wade|${sampleRate}|${variantIdx}`;
    const cached = this._getCachedAudioBuffer(cacheKey);
    if (cached) return cached;

    const durationSec = 0.21;
    const len = Math.floor(sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const out = buf.getChannelData(0);

    let rng = (0x9e3779b9 ^ ((variantIdx + 1) * 2654435761)) >>> 0;
    const nextRand = () => {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      return (rng >>> 0) / 4294967296.0;
    };

    const twoPiOverSr = (2 * Math.PI) / sampleRate;

    // 1) 순수 Minnaert 물방울 그레인 160개로 맑은 찰박임 형성
    for (let g = 0; g < 160; g++) {
      const uCenter = 0.04 + Math.pow(nextRand(), 1.45) * 0.76;
      const startIdx = Math.floor(uCenter * len);
      const fStart = 380 + Math.pow(nextRand(), 1.3) * 1280;
      const durSec = 0.005 + nextRand() * 0.015;
      const gLen = Math.max(18, Math.floor(durSec * sampleRate));
      if (startIdx + gLen >= len) continue;

      const amp = (0.045 + nextRand() * 0.055) * Math.sin(uCenter * Math.PI) * (fStart > 1250 ? 0.65 : 1.0);
      let wStep = twoPiOverSr * fStart;
      const chirpMul = 1.0 + (0.16 / gLen);
      let c = 1.0, s = 0.0;
      for (let k = 0; k < gLen; k++) {
        const u = k / gLen;
        const win = Math.sin(u * Math.PI) * (1.0 - 0.38 * u);
        wStep *= chirpMul;
        const sc = 1.0 - 0.5 * wStep * wStep;
        const nc = c * sc - s * wStep;
        s = c * wStep + s * sc;
        c = nc;
        out[startIdx + k] += s * win * amp;
      }
    }

    // 2) 발이 수면을 가르는 둥근 '찰-박' 저중역 물결 공명 2개
    const plops = [
      { t0: 0.006, f0: 210 + variantIdx * 18, f1: 420 + variantIdx * 24, dur: 0.068, amp: 0.24 },
      { t0: 0.052, f0: 320 + variantIdx * 22, f1: 590 + variantIdx * 30, dur: 0.056, amp: 0.15 }
    ];
    plops.forEach(p => {
      const sIdx = Math.floor(p.t0 * sampleRate);
      const pLen = Math.floor(p.dur * sampleRate);
      let ph = 0;
      for (let k = 0; k < pLen && sIdx + k < len; k++) {
        const u = k / pLen;
        const freq = p.f0 * Math.pow(p.f1 / p.f0, u);
        ph += twoPiOverSr * freq;
        const env = Math.sin(u * Math.PI) * Math.exp(-1.5 * u);
        out[sIdx + k] += Math.sin(ph) * env * p.amp;
      }
    });

    // 3) 260Hz 이하 제거 + 2150Hz 실크 마감 + 정규화
    let hp = 0, lp = 0, maxAbs = 0.0001;
    for (let i = 0; i < len; i++) {
      hp += 0.036 * (out[i] - hp);
      const hi = out[i] - hp;
      lp += 0.26 * (hi - lp);
      out[i] = lp;
      const a = Math.abs(lp);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = 0.72 / maxAbs;
    const tailN = Math.floor(sampleRate * 0.025);
    for (let i = 0; i < len; i++) {
      let v = Math.tanh(out[i] * scale * 1.1) * 0.85;
      if (i > len - tailN) {
        v *= 0.5 + 0.5 * Math.cos(((i - (len - tailN)) / tailN) * Math.PI);
      }
      out[i] = v;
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
    wetOut.connect(this.masterPreBus || this.masterGain);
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

  setMood(moodId = 'day') {
    const next = (moodId === 'sunset' || moodId === 'moonlight') ? moodId : 'day';
    this.moodId = next;
  }

  setShoreProximity(proximity0to1 = 0.75) {
    const clamped = Math.max(0, Math.min(1, Number(proximity0to1)));
    if (Number.isFinite(clamped)) {
      this.shoreProximity = clamped;
    }
  }

  setActiveMiracle(miracleId = null) {
    this._activeMiracleId = miracleId || null;
  }

  // 카메라의 실제 오른쪽 방향 벡터(listenerRight) 기준으로 좌우 패닝을 정확히 계산!
  // (카메라를 180도 돌려도 화면에 보이는 음원 방향과 왼쪽/오른쪽 귀가 100% 일치)
  _computeCameraPan(worldPos, maxPan = 0.72, refDist = 5.5) {
    if (!worldPos || !this.listenerPos) return 0;
    const wx = Number(worldPos.x);
    const wz = Number(worldPos.z);
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return 0;
    const lx = Number(this.listenerPos.x) || 0;
    const ly = Number(this.listenerPos.y) || 0;
    const lz = Number(this.listenerPos.z) || 0;
    const dx = wx - lx;
    const dy = (Number(worldPos.y) || 0) - ly;
    const dz = wz - lz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 0.08) return 0;
    const rx = this.listenerRight ? (Number(this.listenerRight.x) || 0) : 1;
    const rz = this.listenerRight ? (Number(this.listenerRight.z) || 0) : 0;
    const rLen = Math.hypot(rx, rz);
    const dotRight = rLen > 0.001 ? ((dx * rx + dz * rz) / rLen) : dx;
    const denom = Math.max(refDist, dist);
    return Math.max(-maxPan, Math.min(maxPan, dotRight / denom));
  }

  // 매 프레임 캐릭터·카메라 위치 및 방향 벡터만 가볍게 갱신 (iOS WebKit 발진을 유발하는 AudioListener 60fps 자동화 없이 완벽한 카메라 기준 스테레오 구현!)
  updateSpatialListener(
    cameraPos,
    playerPos,
    nearestCampfireDist = undefined,
    isSittingAtCampfire = false,
    campfirePos = null,
    nearestMusicBoxDist = undefined,
    isOnMusicBoxIceberg = false,
    musicBoxPos = null
  ) {
    if (!this.ctx || !this.enabled || this._isBackgrounded) return;
    if (cameraPos && cameraPos.matrixWorld && cameraPos.matrixWorld.elements && cameraPos.matrixWorld.elements.length >= 11) {
      const e = cameraPos.matrixWorld.elements;
      const rx = Number(e[0]);
      const ry = Number(e[1]);
      const rz = Number(e[2]);
      const rNorm = Math.hypot(rx, rz);
      if (Number.isFinite(rNorm) && rNorm > 0.001) {
        this.listenerRight.x = rx / rNorm;
        this.listenerRight.y = Number.isFinite(ry) ? ry : 0;
        this.listenerRight.z = rz / rNorm;
      }
      const fx = -Number(e[8]);
      const fz = -Number(e[10]);
      const fNorm = Math.hypot(fx, fz);
      if (Number.isFinite(fNorm) && fNorm > 0.001) {
        this.listenerForward.x = fx / fNorm;
        this.listenerForward.y = 0;
        this.listenerForward.z = fz / fNorm;
      }
    }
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

    if (nearestCampfireDist !== undefined) {
      this.setNearestCampfireDistance(nearestCampfireDist, isSittingAtCampfire, campfirePos);
    }
    if (nearestMusicBoxDist !== undefined) {
      this.setNearestMusicBoxDistance(nearestMusicBoxDist, isOnMusicBoxIceberg, musicBoxPos);
    }
  }

  _computeWaveDuckFactor() {
    const cfVol = typeof this.campfireVolume === 'number' ? this.campfireVolume : 0.40;
    const cfAtten = this._campfireAtten || 0;
    const campfireWaveDuck = (
      this.waterMode === 'land' &&
      !this.isLoadingScreenMode &&
      !this.campfireMuted &&
      cfVol > 0.001 &&
      cfAtten > 0.005
    )
      ? (this.isSittingAtCampfire ? 0.28 : (1.0 - 0.55 * cfAtten))
      : 1.0;

    const mbVol = typeof this.musicBoxVolume === 'number' ? this.musicBoxVolume : 0.52;
    const mbAtten = this._musicBoxAtten || 0;
    const musicBoxWaveDuck = (
      (this.waterMode === 'land' || this.waterMode === 'surface') &&
      !this.isLoadingScreenMode &&
      !this.musicBoxMuted &&
      mbVol > 0.001 &&
      mbAtten > 0.005
    )
      ? (this.isOnMusicBoxIceberg ? 0.25 : (1.0 - 0.60 * mbAtten))
      : 1.0;

    return Math.min(campfireWaveDuck, musicBoxWaveDuck);
  }

  _applyWavesGainWithDuck(now, rampSec = 0.18) {
    if (!this.wavesBus || this.waterMode === 'underwater' || this.isLoadingScreenMode) return;
    const rawWaves = this.levels ? this.levels.waves : 0.45;
    const effWaves = this.waterMode === 'surface'
      ? (this.autoEnv ? Math.max(0.28, Math.min(0.46, rawWaves * 0.82)) : rawWaves * 0.68)
      : (this.autoEnv ? Math.max(0.32, Math.min(0.52, rawWaves)) : rawWaves * 0.72);
    const baseWaves = typeof this._baseWavesGain === 'number' ? this._baseWavesGain : Math.max(0, effWaves * 0.88);
    this._targetWavesGain = Math.max(0, baseWaves * this._computeWaveDuckFactor());
    try {
      this.wavesBus.gain.cancelScheduledValues(now);
      this.wavesBus.gain.setValueAtTime(this.wavesBus.gain.value, now);
      this.wavesBus.gain.linearRampToValueAtTime(this._targetWavesGain, now + rampSec);
    } catch (e) {
      this.wavesBus.gain.value = this._targetWavesGain;
    }
  }

  // 모닥불 최근접 거리 및 착석 상태에 따른 실제 장작 ASMR 심리스 루프 볼륨·공간 패닝·파도 덕킹 제어
  setNearestCampfireDistance(dist, isSittingAtCampfire = false, campfirePos = null) {
    const safeDist = Number.isFinite(Number(dist)) ? Math.max(0, Number(dist)) : 999;
    this.nearestCampfireDist = safeDist;
    const prevSitting = Boolean(this._prevSittingAtCampfire);
    this.isSittingAtCampfire = Boolean(isSittingAtCampfire);
    this._prevSittingAtCampfire = this.isSittingAtCampfire;
    if (campfirePos && Number.isFinite(Number(campfirePos.x)) && Number.isFinite(Number(campfirePos.z))) {
      this.nearestCampfirePos = {
        x: Number(campfirePos.x),
        y: Number.isFinite(Number(campfirePos.y)) ? Number(campfirePos.y) : 0.25,
        z: Number(campfirePos.z)
      };
    }

    const vol = typeof this.campfireVolume === 'number' ? Math.max(0, Math.min(1, this.campfireVolume)) : 0.40;
    const canPlayCampfire = Boolean(
      this.ctx &&
      this.enabled &&
      !this.userMuted &&
      !this.campfireMuted &&
      vol > 0.001 &&
      !this.isLoadingScreenMode &&
      !this.isMulseomRiderMode &&
      !this._isBackgrounded &&
      this.waterMode === 'land' &&
      (this.isSittingAtCampfire || safeDist <= 9.2)
    );

    let atten = 0.0;
    if (canPlayCampfire) {
      if (this.isSittingAtCampfire || safeDist <= 3.6) {
        atten = 1.0;
      } else {
        const norm = Math.max(0, Math.min(1, (safeDist - 3.6) / (9.2 - 3.6)));
        atten = 0.5 * (1 + Math.cos(Math.PI * norm));
      }
    }

    const prevAtten = this._campfireAtten || 0;
    this._campfireAtten = atten;
    const effCampfire = atten * vol;
    const sittingChanged = prevSitting !== this.isSittingAtCampfire;
    const targetBusGain = 0.52 * effCampfire;

    if (this.ctx && this.campfireBus && !this._isBackgrounded) {
      const nowMs = Date.now();
      const crossedZero = (prevAtten <= 0.005 && atten > 0.005) || (prevAtten > 0.005 && atten <= 0.005);
      const attenDiff = Math.abs(atten - prevAtten);
      const needsImmediateBusRestore = Boolean(
        canPlayCampfire &&
        effCampfire > 0.002 &&
        (
          this.campfireBus.gain.value < targetBusGain * 0.5 ||
          !this.campfireLoopSource ||
          (this.campfireLoopSource && this.campfireLoopSource.context !== this.ctx)
        )
      );
      if (
        needsImmediateBusRestore ||
        crossedZero ||
        sittingChanged ||
        attenDiff >= 0.02 ||
        nowMs - (this._lastCampfireGainUpdateMs || 0) >= 90
      ) {
        this._lastCampfireGainUpdateMs = nowMs;
        const now = this.ctx.currentTime;
        try {
          this.campfireBus.gain.cancelScheduledValues(now);
          this.campfireBus.gain.setValueAtTime(this.campfireBus.gain.value, now);
          this.campfireBus.gain.linearRampToValueAtTime(targetBusGain, now + 0.14);
        } catch (e) {
          this.campfireBus.gain.value = targetBusGain;
        }
        // 대형 모닥불 라운지 착석 시 해변 파도 소리 72% 축소(0.28), 근접 서 있을 때는 거리 감쇠에 비례해 최대 55% 축소
        if (
          this.wavesBus &&
          this.waterMode === 'land' &&
          !this.isLoadingScreenMode &&
          (needsImmediateBusRestore || crossedZero || sittingChanged || attenDiff >= 0.015)
        ) {
          this._applyWavesGainWithDuck(now, 0.18);
        }
        if (this.campfirePanner && this.nearestCampfirePos && this.listenerPos) {
          const maxPan = (this.isSittingAtCampfire || safeDist <= 3.2) ? 0.22 : 0.56;
          const panVal = this._computeCameraPan(this.nearestCampfirePos, maxPan, 4.2);
          this.campfirePanner.pan.value = panVal;
        }
      }
    }

    if (canPlayCampfire && effCampfire > 0.002) {
      this._startCampfireLoopSource();
    } else {
      this._stopCampfireLoopSource();
    }
  }

  // 모닥불 볼륨(0.0 ~ 1.0) 조절 및 해변 파도 소리 덕킹 실시간 연동
  setCampfireVolume(level0to1, save = true) {
    const clamped = Math.max(0, Math.min(1, Number(level0to1) || 0));
    this.campfireVolume = clamped;
    this.campfireMuted = clamped <= 0.001;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('mulmeong_campfire_vol_v1', String(Math.round(clamped * 100) / 100));
      }
    } catch (e) {}
    if (save) {
      this._saveMix();
    }
    this._lastCampfireGainUpdateMs = 0;

    if (this.campfireMuted) {
      this._campfireAtten = 0;
      this._stopCampfireLoopSource();
      if (this.ctx && !this._isBackgrounded) {
        const now = this.ctx.currentTime;
        if (this.campfireBus) {
          try {
            this.campfireBus.gain.cancelScheduledValues(now);
            this.campfireBus.gain.setValueAtTime(this.campfireBus.gain.value, now);
            this.campfireBus.gain.linearRampToValueAtTime(0.0, now + 0.14);
          } catch (e) {
            this.campfireBus.gain.value = 0.0;
          }
        }
        if (this.wavesBus && this.waterMode === 'land' && !this.isLoadingScreenMode) {
          this._applyWavesGainWithDuck(now, 0.18);
        }
      }
    } else {
      this.setNearestCampfireDistance(
        this.nearestCampfireDist,
        this.isSittingAtCampfire,
        this.nearestCampfirePos
      );
    }
    return this.campfireVolume;
  }

  // 모닥불 소리 개별 음소거/해제 및 해변 파도 소리(wavesBus) 100% 복원
  setCampfireMuted(muted) {
    if (muted) {
      this._prevCampfireVolBeforeMute = this.campfireVolume > 0.05 ? this.campfireVolume : 0.40;
      this.setCampfireVolume(0, true);
    } else {
      this.setCampfireVolume(this._prevCampfireVolBeforeMute || 0.40, true);
    }
    return this.campfireMuted;
  }

  toggleCampfireMuted() {
    return this.setCampfireMuted(!this.campfireMuted);
  }

  // =========================================================================
  // 펭귄 빙하섬 크리스마스 트리 오르골: 물리 음판 합성(브라스 핀 클릭 + 나무 공명통 + 음역별 감쇠) & 공간 재생
  // =========================================================================
  _createMusicBoxTineClips() {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const twoPi = 2 * Math.PI;
    const specs = [
      { key: 'low', baseFreq: 830.61, tau: 0.88, durSec: 2.6, seed: 11 },
      { key: 'mid', baseFreq: 1244.51, tau: 0.58, durSec: 1.9, seed: 23 },
      { key: 'high', baseFreq: 1864.66, tau: 0.24, durSec: 1.1, seed: 37 }
    ];

    const clips = {};
    specs.forEach(spec => {
      const cacheKey = `musicbox_tine|${sampleRate}|${spec.key}`;
      let buf = this._getCachedAudioBuffer(cacheKey);
      if (!buf) {
        const len = Math.floor(sampleRate * spec.durSec);
        buf = this.ctx.createBuffer(2, len, sampleRate);
        const chL = buf.getChannelData(0);
        const chR = buf.getChannelData(1);

        const logPos = Math.max(
          0,
          Math.min(1, (Math.log2(spec.baseFreq) - Math.log2(554.37)) / (Math.log2(2793.83) - Math.log2(554.37)))
        );
        const hScale = Math.max(0.25, 1.0 - logPos * 0.55);
        const partials = [
          { mult: 1.0000, amp: 1.00, tau: spec.tau },
          { mult: 1.0015, amp: 0.19, tau: spec.tau * 0.94 },
          { mult: 2.0000, amp: 0.022 * hScale, tau: spec.tau * 0.42 },
          { mult: 2.7600, amp: 0.036 * hScale, tau: spec.tau * 0.18 },
          { mult: 4.7200, amp: 0.015 * hScale, tau: spec.tau * 0.08 },
          { mult: 5.4000, amp: 0.017 * hScale, tau: spec.tau * 0.06 }
        ];
        const atkSamples = Math.max(8, Math.floor(0.0028 * sampleRate));

        partials.forEach((p, pIdx) => {
          const f = spec.baseFreq * p.mult;
          if (f >= sampleRate * 0.44) return;
          const w = (twoPi * f) / sampleRate;
          const cStep = Math.cos(w);
          const sStep = Math.sin(w);
          let cL = 1.0;
          let sL = 0.0;
          const phaseR = pIdx === 0 ? 0.04 : 0.12 * pIdx;
          let cR = Math.cos(phaseR);
          let sR = Math.sin(phaseR);
          const dec = Math.exp(-1.0 / (sampleRate * p.tau));
          let env = p.amp;
          for (let i = 0; i < len; i++) {
            const atk = i < atkSamples ? i / atkSamples : 1.0;
            const e = env * atk;
            chL[i] += sL * e;
            chR[i] += sR * e;
            env *= dec;
            const ncL = cL * cStep - sL * sStep;
            sL = sL * cStep + cL * sStep;
            cL = ncL;
            const ncR = cR * cStep - sR * sStep;
            sR = sR * cStep + cR * sStep;
            cR = ncR;
            if (env < 1e-5 && i > atkSamples) break;
          }
        });

        // 브라스 핀 클릭 트랜지언트(0~4ms, 2800~4600Hz) + 원목 공명통 바디 울림(0~18ms, 410Hz/760Hz)
        let rng = (0x85ebca6b ^ (spec.seed * 7919)) >>> 0;
        const clickLen = Math.min(len, Math.floor(0.018 * sampleRate));
        const wBox1 = (twoPi * 410.0) / sampleRate;
        const wBox2 = (twoPi * 760.0) / sampleRate;
        const wPin = (twoPi * (3200.0 + (spec.seed % 5) * 280.0)) / sampleRate;
        for (let i = 0; i < clickLen; i++) {
          const t = i / sampleRate;
          rng ^= rng << 13;
          rng ^= rng >>> 17;
          rng ^= rng << 5;
          const white = ((rng >>> 0) / 2147483648.0) - 1.0;
          const pinEnv = Math.exp(-t / 0.0014) * (1.0 - Math.exp(-t / 0.00025));
          const pinSig = white * 0.35 + Math.sin(wPin * i) * 0.65;
          const boxEnv = Math.exp(-t / 0.0055) * (1.0 - Math.exp(-t / 0.0008));
          const boxSig = Math.sin(wBox1 * i) * 0.65 + Math.sin(wBox2 * i) * 0.35;
          const imp = pinEnv * pinSig * 0.045 + boxEnv * boxSig * 0.042;
          chL[i] += imp;
          chR[i] += imp * 0.94;
        }

        // 끝 36ms 매끄러운 코사인 테이퍼
        const tailN = Math.min(len, Math.floor(0.036 * sampleRate));
        for (let k = 0; k < tailN; k++) {
          const w = 0.5 * (1.0 + Math.cos((Math.PI * k) / tailN));
          const idx = len - tailN + k;
          chL[idx] *= w;
          chR[idx] *= w;
        }
        buf = this._saveCachedAudioBuffer(cacheKey, buf);
      }
      clips[spec.key] = { buf, baseFreq: spec.baseFreq, durSec: spec.durSec };
    });

    return clips;
  }

  _triggerMusicBoxNote(noteName, playAtTime, velocity = 0.85, chordIdx = 0) {
    if (!this.ctx || !this.musicBoxInput || !this.musicBoxTineClips) return;
    const freq = getMusicBoxNoteFreq(noteName);
    const clipEntry = freq < 1020
      ? this.musicBoxTineClips.low
      : (freq < 1580 ? this.musicBoxTineClips.mid : this.musicBoxTineClips.high);
    if (!clipEntry || !clipEntry.buf) return;

    const rate = Math.max(0.5, Math.min(2.0, freq / clipEntry.baseFreq));
    const t0 = Math.max(this.ctx.currentTime, playAtTime + chordIdx * 0.025);
    const pan = Math.max(-0.28, Math.min(0.28, ((Math.log2(freq) - Math.log2(1244.51)) / 1.4) * 0.24));
    const gainVal = Math.max(0.05, Math.min(1.0, velocity)) * 0.44;

    const src = this.ctx.createBufferSource();
    src.buffer = clipEntry.buf;
    src.playbackRate.setValueAtTime(rate, t0);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);

    src.connect(g);
    this._connectToBusWithPan(g, this.musicBoxInput, pan);
    src.start(t0);
  }

  // 실제 크리스마스 오르골 오디오(assets/xmas_musicbox.mp3) 로드·디코딩 및 심리스 루프 버퍼 준비
  _ensureMusicBoxAudioBuffer() {
    if (this.musicBoxAudioBuffer && (!this.ctx || this.musicBoxAudioBuffer.sampleRate === this.ctx.sampleRate)) {
      return Promise.resolve(this.musicBoxAudioBuffer);
    }
    if (this._musicBoxLoadingPromise) {
      return this._musicBoxLoadingPromise;
    }

    const loadTask = (async () => {
      try {
        if (!this._musicBoxRawArrayBuffer && typeof fetch === 'function') {
          const res = await fetch('assets/xmas_musicbox.mp3?v=436');
          if (!res.ok) return null;
          this._musicBoxRawArrayBuffer = await res.arrayBuffer();
        }
        if (!this._musicBoxRawArrayBuffer || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }

        const rawCopy = this._musicBoxRawArrayBuffer.slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;

        // AAC 인코더 앞뒤 패딩(~44ms) 제거 및 루프 경계 36ms 이퀄파워 크로스페이드
        const sr = decoded.sampleRate;
        const trimSamples = Math.min(Math.floor(sr * 0.044), Math.floor(decoded.length * 0.05));
        const xfadeSamples = Math.min(Math.floor(sr * 0.036), Math.floor(decoded.length * 0.08));
        const usableLen = decoded.length - trimSamples * 2;
        const finalLen = usableLen - xfadeSamples;

        if (finalLen > sr) {
          const numCh = decoded.numberOfChannels || 2;
          const seamlessBuf = this.ctx.createBuffer(numCh, finalLen, sr);
          for (let ch = 0; ch < numCh; ch++) {
            const srcData = decoded.getChannelData(ch);
            const dstData = seamlessBuf.getChannelData(ch);
            const bodyStart = trimSamples + xfadeSamples;
            for (let i = 0; i < finalLen; i++) {
              dstData[i] = srcData[bodyStart + i];
            }
            for (let i = 0; i < xfadeSamples; i++) {
              const t = i / xfadeSamples;
              const fadeOut = Math.cos(t * Math.PI * 0.5);
              const fadeIn = Math.sin(t * Math.PI * 0.5);
              const tailIdx = finalLen - xfadeSamples + i;
              dstData[tailIdx] = dstData[tailIdx] * fadeOut + srcData[trimSamples + i] * fadeIn;
            }
          }
          this.musicBoxAudioBuffer = seamlessBuf;
        } else {
          this.musicBoxAudioBuffer = decoded;
        }
        return this.musicBoxAudioBuffer;
      } catch (e) {
        return null;
      } finally {
        if (this._musicBoxLoadingPromise === loadTask) {
          this._musicBoxLoadingPromise = null;
        }
      }
    })();

    this._musicBoxLoadingPromise = loadTask;
    return loadTask;
  }

  _startMusicBoxLoopSource() {
    if (this.musicBoxLoopSource) {
      if (this.musicBoxLoopSource.context !== this.ctx) {
        this._stopMusicBoxLoopSource();
      } else {
        return true;
      }
    }
    if (!this.ctx || this.ctx.state !== 'running' || !this.musicBoxAudioBuffer || this.musicBoxAudioBuffer.sampleRate !== this.ctx.sampleRate || !this.musicBoxInput) {
      return false;
    }
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.musicBoxAudioBuffer;
      const dur = Math.max(1.0, this.musicBoxAudioBuffer.duration || 1);
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = dur;
      src.connect(this.musicBoxInput);
      src.onended = () => {
        if (this.musicBoxLoopSource === src) {
          this.musicBoxLoopSource = null;
        }
      };
      src.start(this.ctx.currentTime, 0);
      this.musicBoxLoopSource = src;
      if (Array.isArray(this._loopSources)) {
        this._loopSources.push(src);
      }
      return true;
    } catch (e) {
      this.musicBoxLoopSource = null;
      return false;
    }
  }

  _stopMusicBoxLoopSource() {
    const src = this.musicBoxLoopSource;
    this.musicBoxLoopSource = null;
    if (!src) return;
    try {
      src.onended = null;
      src.stop(0);
    } catch (e) {}
    try {
      src.disconnect();
    } catch (e) {}
    if (Array.isArray(this._loopSources)) {
      const idx = this._loopSources.indexOf(src);
      if (idx >= 0) this._loopSources.splice(idx, 1);
    }
  }

  _startMusicBoxLoop() {
    if (this.musicBoxLoopSource && this.musicBoxLoopSource.context === this.ctx) return;
    if (
      !this.ctx ||
      this.ctx.state === 'closed' ||
      this._isBackgrounded ||
      this._isBackgroundSuspended ||
      !this.enabled ||
      this.userMuted ||
      this.musicBoxMuted ||
      this.isLoadingScreenMode ||
      (this.waterMode !== 'land' && this.waterMode !== 'surface') ||
      (!this.isOnMusicBoxIceberg && this.nearestMusicBoxDist > 12.5) ||
      (this._musicBoxAtten || 0) <= 0.005 ||
      !this.musicBoxInput
    ) {
      return;
    }

    if (this.ctx.state !== 'running') {
      if (!this._musicBoxWaitingCtxRunning && typeof this.ctx.addEventListener === 'function') {
        this._musicBoxWaitingCtxRunning = true;
        const targetCtx = this.ctx;
        const onRun = () => {
          if (this.ctx !== targetCtx) {
            this._musicBoxWaitingCtxRunning = false;
            return;
          }
          if (targetCtx.state === 'running') {
            this._musicBoxWaitingCtxRunning = false;
            targetCtx.removeEventListener('statechange', onRun);
            this._lastMusicBoxGainUpdateMs = 0;
            this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
            this._startMusicBoxLoop();
          }
        };
        targetCtx.addEventListener('statechange', onRun);
      }
      return;
    }

    if (this.musicBoxAudioBuffer && this.musicBoxAudioBuffer.sampleRate === this.ctx.sampleRate) {
      if (this.musicBoxTimer) {
        clearTimeout(this.musicBoxTimer);
        this.musicBoxTimer = null;
      }
      if (this._startMusicBoxLoopSource()) return;
    } else {
      this._ensureMusicBoxAudioBuffer().then(buf => {
        if (!buf || !this.ctx || this.ctx.state !== 'running' || this._isBackgrounded || !this.enabled || this.userMuted || this.musicBoxMuted) return;
        if ((this.waterMode === 'land' || this.waterMode === 'surface') && (this.isOnMusicBoxIceberg || this.nearestMusicBoxDist <= 12.5)) {
          if (this.musicBoxTimer) {
            clearTimeout(this.musicBoxTimer);
            this.musicBoxTimer = null;
          }
          this._lastMusicBoxGainUpdateMs = 0;
          this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
          this._startMusicBoxLoopSource();
        }
      });
    }

    if (this.musicBoxTimer) return;
    if (!this.musicBoxTineClips) {
      this.musicBoxTineClips = this._createMusicBoxTineClips();
    }

    this._musicBoxNextNoteTime = this.ctx.currentTime + 0.06;
    const scheduleAheadSec = 0.24;
    const tick = () => {
      if (
        !this.ctx ||
        this.ctx.state !== 'running' ||
        this._isBackgrounded ||
        this._isBackgroundSuspended ||
        !this.enabled ||
        this.userMuted ||
        this.musicBoxMuted ||
        this.isLoadingScreenMode ||
        (this.waterMode !== 'land' && this.waterMode !== 'surface') ||
        (!this.isOnMusicBoxIceberg && this.nearestMusicBoxDist > 12.5) ||
        (this._musicBoxAtten || 0) <= 0.005
      ) {
        this.musicBoxTimer = null;
        return;
      }

      const now = this.ctx.currentTime;
      if (this._musicBoxNextNoteTime < now - 0.15) {
        this._musicBoxNextNoteTime = now + 0.04;
      }
      while (this._musicBoxNextNoteTime < now + scheduleAheadSec) {
        const step = XMAS_MUSICBOX_SCORE[this.musicBoxStepIdx % XMAS_MUSICBOX_SCORE.length];
        if (step) {
          const [notes, dur, vel] = step;
          if (Array.isArray(notes)) {
            for (let j = 0; j < notes.length; j++) {
              this._triggerMusicBoxNote(notes[j], this._musicBoxNextNoteTime, vel, j);
            }
          }
          this._musicBoxNextNoteTime += dur;
        } else {
          this._musicBoxNextNoteTime += 0.40;
        }
        this.musicBoxStepIdx = (this.musicBoxStepIdx + 1) % XMAS_MUSICBOX_SCORE.length;
      }
      this.musicBoxTimer = setTimeout(tick, 80);
    };
    tick();
  }

  _stopMusicBoxLoop() {
    if (this.musicBoxTimer) {
      clearTimeout(this.musicBoxTimer);
      this.musicBoxTimer = null;
    }
    this._stopMusicBoxLoopSource();
  }

  // 펭귄 빙하섬 크리스마스 트리 거리 및 탑승 여부에 따른 오르골 볼륨·공간 패닝·파도 덕킹 제어
  setNearestMusicBoxDistance(dist, isOnIceberg = false, musicBoxPos = null) {
    const safeDist = Number.isFinite(Number(dist)) ? Math.max(0, Number(dist)) : 999;
    this.nearestMusicBoxDist = safeDist;
    const prevOnIce = Boolean(this._prevOnMusicBoxIceberg);
    this.isOnMusicBoxIceberg = Boolean(isOnIceberg);
    this._prevOnMusicBoxIceberg = this.isOnMusicBoxIceberg;
    if (musicBoxPos && Number.isFinite(Number(musicBoxPos.x)) && Number.isFinite(Number(musicBoxPos.z))) {
      this.nearestMusicBoxPos = {
        x: Number(musicBoxPos.x),
        y: Number.isFinite(Number(musicBoxPos.y)) ? Number(musicBoxPos.y) : 1.85,
        z: Number(musicBoxPos.z)
      };
    }

    const vol = typeof this.musicBoxVolume === 'number' ? Math.max(0, Math.min(1, this.musicBoxVolume)) : 0.52;
    const canPlayMusicBox = Boolean(
      this.ctx &&
      this.enabled &&
      !this.userMuted &&
      !this.musicBoxMuted &&
      vol > 0.001 &&
      !this.isLoadingScreenMode &&
      !this.isMulseomRiderMode &&
      !this._isBackgrounded &&
      (this.waterMode === 'land' || this.waterMode === 'surface') &&
      (this.isOnMusicBoxIceberg || safeDist <= 12.5)
    );

    let atten = 0.0;
    if (canPlayMusicBox) {
      if (this.isOnMusicBoxIceberg || safeDist <= 5.2) {
        atten = 1.0;
      } else {
        const norm = Math.max(0, Math.min(1, (safeDist - 5.2) / (12.5 - 5.2)));
        atten = 0.5 * (1 + Math.cos(Math.PI * norm));
      }
    }

    const prevAtten = this._musicBoxAtten || 0;
    this._musicBoxAtten = atten;
    const effMusicBox = atten * vol;
    const onIceChanged = prevOnIce !== this.isOnMusicBoxIceberg;
    const targetBusGain = 0.62 * effMusicBox;

    if (this.ctx && this.musicBoxBus && !this._isBackgrounded) {
      const nowMs = Date.now();
      const crossedZero = (prevAtten <= 0.005 && atten > 0.005) || (prevAtten > 0.005 && atten <= 0.005);
      const attenDiff = Math.abs(atten - prevAtten);
      const needsImmediateBusRestore = Boolean(
        canPlayMusicBox &&
        effMusicBox > 0.002 &&
        (
          this.musicBoxBus.gain.value < targetBusGain * 0.5 ||
          (!this.musicBoxTimer && (!this.musicBoxLoopSource || this.musicBoxLoopSource.context !== this.ctx))
        )
      );
      if (
        needsImmediateBusRestore ||
        crossedZero ||
        onIceChanged ||
        attenDiff >= 0.02 ||
        nowMs - (this._lastMusicBoxGainUpdateMs || 0) >= 90
      ) {
        this._lastMusicBoxGainUpdateMs = nowMs;
        const now = this.ctx.currentTime;
        try {
          this.musicBoxBus.gain.cancelScheduledValues(now);
          this.musicBoxBus.gain.setValueAtTime(this.musicBoxBus.gain.value, now);
          this.musicBoxBus.gain.linearRampToValueAtTime(targetBusGain, now + 0.14);
        } catch (e) {
          this.musicBoxBus.gain.value = targetBusGain;
        }
        // 빙하섬 위에서는 파도 소리를 75% 축소(0.25), 주변 수면에서는 거리 비례 최대 60% 축소
        if (
          this.wavesBus &&
          (this.waterMode === 'land' || this.waterMode === 'surface') &&
          !this.isLoadingScreenMode &&
          (needsImmediateBusRestore || crossedZero || onIceChanged || attenDiff >= 0.015)
        ) {
          this._applyWavesGainWithDuck(now, 0.18);
        }
        if (this.musicBoxPanner && this.nearestMusicBoxPos && this.listenerPos) {
          const maxPan = (this.isOnMusicBoxIceberg || safeDist <= 4.0) ? 0.18 : 0.52;
          const panVal = this._computeCameraPan(this.nearestMusicBoxPos, maxPan, 4.8);
          this.musicBoxPanner.pan.value = panVal;
        }
      }
    }

    if (canPlayMusicBox && effMusicBox > 0.002) {
      this._startMusicBoxLoop();
    } else {
      this._stopMusicBoxLoop();
    }
  }

  // 크리스마스 오르골 볼륨(0.0 ~ 1.0) 조절 및 파도 소리 덕킹 실시간 연동
  setMusicBoxVolume(level0to1, save = true) {
    const clamped = Math.max(0, Math.min(1, Number(level0to1) || 0));
    this.musicBoxVolume = clamped;
    this.musicBoxMuted = clamped <= 0.001;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('mulmeong_musicbox_vol_v1', String(Math.round(clamped * 100) / 100));
      }
    } catch (e) {}
    if (save) {
      this._saveMix();
    }
    this._lastMusicBoxGainUpdateMs = 0;

    if (this.musicBoxMuted) {
      this._musicBoxAtten = 0;
      this._stopMusicBoxLoop();
      if (this.ctx && !this._isBackgrounded) {
        const now = this.ctx.currentTime;
        if (this.musicBoxBus) {
          try {
            this.musicBoxBus.gain.cancelScheduledValues(now);
            this.musicBoxBus.gain.setValueAtTime(this.musicBoxBus.gain.value, now);
            this.musicBoxBus.gain.linearRampToValueAtTime(0.0, now + 0.14);
          } catch (e) {
            this.musicBoxBus.gain.value = 0.0;
          }
        }
        if (this.wavesBus && (this.waterMode === 'land' || this.waterMode === 'surface') && !this.isLoadingScreenMode) {
          this._applyWavesGainWithDuck(now, 0.18);
        }
      }
    } else {
      this.setNearestMusicBoxDistance(
        this.nearestMusicBoxDist,
        this.isOnMusicBoxIceberg,
        this.nearestMusicBoxPos
      );
    }
    return this.musicBoxVolume;
  }

  // 크리스마스 오르골 개별 음소거/해제
  setMusicBoxMuted(muted) {
    if (muted) {
      this._prevMusicBoxVolBeforeMute = this.musicBoxVolume > 0.05 ? this.musicBoxVolume : 0.52;
      this.setMusicBoxVolume(0, true);
    } else {
      this.setMusicBoxVolume(this._prevMusicBoxVolBeforeMute || 0.52, true);
    }
    return this.musicBoxMuted;
  }

  toggleMusicBoxMuted() {
    return this.setMusicBoxMuted(!this.musicBoxMuted);
  }

  _clearUnderwaterAmbientIdleTimer() {
    if (!this._underwaterAmbientIdleTimer) return;
    try {
      if (this._underwaterAmbientIdleIsRic && typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(this._underwaterAmbientIdleTimer);
      } else {
        clearTimeout(this._underwaterAmbientIdleTimer);
      }
    } catch (e) {}
    this._underwaterAmbientIdleTimer = null;
    this._underwaterAmbientIdleIsRic = false;
  }

  // [v612] 바닷속 잠수 시에만 쓰이는 12초 수중 하이드로폰 버퍼·루프 노드를 실제 입수 또는 유휴 시간으로 온디맨드 지연 생성
  _ensureUnderwaterAmbientNodes() {
    if (!this.ctx || this.ctx.state === 'closed' || !this.deepWaterBus || this._underwaterAmbientNodesReady) {
      return;
    }
    this._clearUnderwaterAmbientIdleTimer();
    this._underwaterAmbientNodesReady = true;

    if (!this.waterBuffer || this.waterBuffer.sampleRate !== this.ctx.sampleRate) {
      this.waterBuffer = this._createWarmOceanWaterBuffer(12, 2);
    }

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
  }

  _scheduleUnderwaterAmbientNodesIdle() {
    if (!this.ctx || this.ctx.state === 'closed' || this._underwaterAmbientNodesReady || this._underwaterAmbientIdleTimer) {
      return;
    }
    const targetCtx = this.ctx;
    this._underwaterAmbientIdleIsRic = false;
    this._underwaterAmbientIdleTimer = setTimeout(() => {
      this._underwaterAmbientIdleTimer = null;
      this._underwaterAmbientIdleIsRic = false;
      if (!this.ctx || this.ctx !== targetCtx || this.ctx.state === 'closed' || this._underwaterAmbientNodesReady || this._isBackgrounded) {
        return;
      }
      const runBuild = () => {
        this._underwaterAmbientIdleTimer = null;
        this._underwaterAmbientIdleIsRic = false;
        if (!this.ctx || this.ctx !== targetCtx || this.ctx.state === 'closed' || this._underwaterAmbientNodesReady || this._isBackgrounded) {
          return;
        }
        this._ensureUnderwaterAmbientNodes();
      };
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        this._underwaterAmbientIdleIsRic = true;
        this._underwaterAmbientIdleTimer = window.requestIdleCallback(runBuild, { timeout: 2500 });
      } else {
        runBuild();
      }
    }, 4000);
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

    // 멀티플레이 동시 효과음 피크에서도 모바일 스피커 찢어짐·클리핑을 100% 방지하는 투명 마스터 보호 리미터
    // (masterGain은 여전히 destination 직전 노드로 유지되어 iOS 백그라운드 무음 플러시 및 녹화 탭과 100% 호환!)
    this.masterPreBus = this.ctx.createGain();
    this.masterPreBus.gain.value = 1.0;
    if (typeof this.ctx.createDynamicsCompressor === 'function') {
      try {
        const lim = this.ctx.createDynamicsCompressor();
        lim.threshold.value = -3.5;
        lim.knee.value = 10.0;
        lim.ratio.value = 8.0;
        lim.attack.value = 0.004;
        lim.release.value = 0.12;
        this.masterPreBus.connect(lim);
        lim.connect(this.masterGain);
        this.masterLimiter = lim;
      } catch (e) {
        this.masterLimiter = null;
        this.masterPreBus.connect(this.masterGain);
      }
    } else {
      this.masterLimiter = null;
      this.masterPreBus.connect(this.masterGain);
    }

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
    this.campfireBus = this.ctx.createGain();
    this.campfireBus.gain.value = 0.0;
    this.campfirePanner = typeof this.ctx.createStereoPanner === 'function'
      ? this.ctx.createStereoPanner()
      : null;
    if (this.campfirePanner) {
      this.campfirePanner.pan.value = 0.0;
      this.campfirePanner.connect(this.campfireBus);
      this.campfireInput = this.campfirePanner;
    } else {
      this.campfireInput = this.campfireBus;
    }
    this.musicBoxBus = this.ctx.createGain();
    this.musicBoxBus.gain.value = 0.0;
    this.musicBoxFilter = this.ctx.createBiquadFilter();
    this.musicBoxFilter.type = 'lowpass';
    this.musicBoxFilter.frequency.value = 5600;
    this.musicBoxFilter.Q.value = 0.38;
    this.musicBoxFilter.connect(this.musicBoxBus);
    this.musicBoxPanner = typeof this.ctx.createStereoPanner === 'function'
      ? this.ctx.createStereoPanner()
      : null;
    if (this.musicBoxPanner) {
      this.musicBoxPanner.pan.value = 0.0;
      this.musicBoxPanner.connect(this.musicBoxFilter);
      this.musicBoxInput = this.musicBoxPanner;
    } else {
      this.musicBoxInput = this.musicBoxFilter;
    }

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
    this.spotThemeFilter.connect(this.masterPreBus || this.masterGain);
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
    this.immersionFilter.connect(this.masterPreBus || this.masterGain);

    [this.wavesBus, this.breezeBus, this.surfaceLapBus].forEach(bus => {
      bus.connect(this.immersionFilter);
    });

    const busDest = this.masterPreBus || this.masterGain;
    [
      this.deepWaterBus,
      this.bubblesBus,
      this.bowlBus,
      this.whaleBus,
      this.sfxBus,
      this.campfireBus,
      this.musicBoxBus
    ].forEach(bus => bus.connect(busDest));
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

      const musicBoxRevSend = this.ctx.createGain();
      musicBoxRevSend.gain.value = 0.42;
      this.musicBoxBus.connect(musicBoxRevSend);
      musicBoxRevSend.connect(this.meditationReverbInput);
      this.musicBoxRevSend = musicBoxRevSend;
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
    this.waterBuffer = null;
    this.hotSpringSpatialGain = null;
    this._underwaterAmbientNodesReady = false;
    this.gentleWaveClips = [
      this._createPureGentleWaveClip(4.25, 0)
    ];
    const cachedWave1 = this._getCachedAudioBuffer(`wave|${this.ctx.sampleRate}|4.55|1`);
    const cachedWave2 = this._getCachedAudioBuffer(`wave|${this.ctx.sampleRate}|4.05|2`);
    if (cachedWave1) this.gentleWaveClips.push(cachedWave1);
    if (cachedWave2) this.gentleWaveClips.push(cachedWave2);
    // [v612] 발자국 3종(모래·눈·얕은물)은 첫 걸음(playFootstep) 시점 온디맨드 1회 합성으로 부팅 CPU 블로킹 제거
    this.sandStepClips = [];
    this.snowStepClips = [];
    this.shallowWaterStepClips = [];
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
    // 2) 바닷속 잠수 시에만 켜지는 깊고 포근한 수중 하이드로폰 공간음 (입수 시 또는 4초 유휴 시 온디맨드 생성)
    // =========================================================================
    if (this.waterMode === 'underwater') {
      this._ensureUnderwaterAmbientNodes();
    } else if (!forLoading) {
      this._scheduleUnderwaterAmbientNodesIdle();
    }

    // 물속에서 바람 소리처럼 들리던 중고역 glideSrc / rainSrc 연속 노이즈 루프를 완전히 제거!
    this.glideGain = null;
    this.rainToneFilter = null;
    this.rainWhisperGain = null;
    this._sunshowerAudioLevel = this._sunshowerAudioLevel || 0;

    // 여우비(물섬 낮·노을 비 오는 시간) 실제 빗소리 전용 부드러운 필터·버스 체인
    this.sunshowerHp = this.ctx.createBiquadFilter();
    this.sunshowerHp.type = 'highpass';
    this.sunshowerHp.frequency.value = 110;
    this.sunshowerHp.Q.value = 0.5;
    this.sunshowerLp = this.ctx.createBiquadFilter();
    this.sunshowerLp.type = 'lowpass';
    this.sunshowerLp.frequency.value = this.waterMode === 'underwater' ? 580 : 4200;
    this.sunshowerLp.Q.value = 0.42;
    this.sunshowerGain = this.ctx.createGain();
    this.sunshowerGain.gain.value = 0.0;
    this.sunshowerHp.connect(this.sunshowerLp);
    this.sunshowerLp.connect(this.sunshowerGain);
    this.sunshowerGain.connect(this.masterPreBus || this.masterGain);

    this.enabled = true;
    this._applyMixGains(0.05);
    this._scheduleNaturalShoreWaves();
    this._scheduleDeepBubbles();
    this._scheduleSurfaceLapping();
    this._scheduleWhaleSong();
    this._scheduleNatureAmbience();
    // [v612] 모닥불·여우비·오르골·고래물보라·물수제비 음원 6종과 오르골 타인 클립은 실제 사용 순간 온디맨드 로드/합성
    if (this.ctx.state === 'running' && !this.isLoadingScreenMode) {
      this._ensureRealBeachWaveBuffer();
    }
    if (this.waterMode === 'land' && this.nearestCampfireDist <= 9.2) {
      this.setNearestCampfireDistance(this.nearestCampfireDist, this.isSittingAtCampfire, this.nearestCampfirePos);
    }
    if ((this.waterMode === 'land' || this.waterMode === 'surface') && (this.isOnMusicBoxIceberg || this.nearestMusicBoxDist <= 12.5)) {
      this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
    }
    if (this._sunshowerAudioLevel > 0.005) {
      this._lastSunshowerGainUpdateMs = 0;
      this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
    }
  }

  // =========================================================================
  // 실제 모닥불 장작 ASMR 오디오(assets/campfire.mp3) 로드·디코딩 및 심리스 루프 재생
  // =========================================================================
  _ensureCampfireAudioBuffer() {
    if (this.campfireAudioBuffer && (!this.ctx || this.campfireAudioBuffer.sampleRate === this.ctx.sampleRate)) {
      return Promise.resolve(this.campfireAudioBuffer);
    }
    if (this._campfireLoadingPromise) {
      return this._campfireLoadingPromise;
    }

    const loadTask = (async () => {
      try {
        if (!this._campfireRawArrayBuffer && typeof fetch === 'function') {
          const res = await fetch('assets/campfire.mp3?v=327');
          if (!res.ok) return null;
          this._campfireRawArrayBuffer = await res.arrayBuffer();
        }
        if (!this._campfireRawArrayBuffer || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }

        const rawCopy = this._campfireRawArrayBuffer.slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;

        // MP3 인코더 앞뒤 패딩(~27ms) 제거 및 루프 경계 36ms 이퀄파워 샘플 크로스페이드로 100% 무봉제 루프 보장
        const sr = decoded.sampleRate;
        const trimSamples = Math.min(Math.floor(sr * 0.028), Math.floor(decoded.length * 0.05));
        const xfadeSamples = Math.min(Math.floor(sr * 0.036), Math.floor(decoded.length * 0.08));
        const usableLen = decoded.length - trimSamples * 2;
        const finalLen = usableLen - xfadeSamples;

        if (finalLen > sr) {
          const numCh = decoded.numberOfChannels || 2;
          const seamlessBuf = this.ctx.createBuffer(numCh, finalLen, sr);
          for (let ch = 0; ch < numCh; ch++) {
            const srcData = decoded.getChannelData(ch);
            const dstData = seamlessBuf.getChannelData(ch);
            const bodyStart = trimSamples + xfadeSamples;
            for (let i = 0; i < finalLen; i++) {
              dstData[i] = srcData[bodyStart + i];
            }
            for (let i = 0; i < xfadeSamples; i++) {
              const t = i / xfadeSamples;
              const fadeOut = Math.cos(t * Math.PI * 0.5);
              const fadeIn = Math.sin(t * Math.PI * 0.5);
              const tailIdx = finalLen - xfadeSamples + i;
              dstData[tailIdx] = dstData[tailIdx] * fadeOut + srcData[trimSamples + i] * fadeIn;
            }
          }
          this.campfireAudioBuffer = seamlessBuf;
        } else {
          this.campfireAudioBuffer = decoded;
        }
        return this.campfireAudioBuffer;
      } catch (e) {
        return null;
      } finally {
        this._campfireLoadingPromise = null;
      }
    })();

    this._campfireLoadingPromise = loadTask;
    return loadTask;
  }

  _startCampfireLoopSource() {
    if (this.campfireLoopSource) {
      if (this.campfireLoopSource.context !== this.ctx) {
        this._stopCampfireLoopSource();
      } else {
        return;
      }
    }
    if (
      !this.ctx ||
      this.ctx.state === 'closed' ||
      this._isBackgrounded ||
      this._isBackgroundSuspended ||
      !this.enabled ||
      this.userMuted ||
      this.campfireMuted ||
      this.isLoadingScreenMode ||
      this.waterMode !== 'land' ||
      (!this.isSittingAtCampfire && this.nearestCampfireDist > 9.2) ||
      (this._campfireAtten || 0) <= 0.005 ||
      !this.campfireInput
    ) {
      return;
    }

    if (this.ctx.state !== 'running') {
      if (!this._campfireWaitingCtxRunning && typeof this.ctx.addEventListener === 'function') {
        this._campfireWaitingCtxRunning = true;
        const targetCtx = this.ctx;
        const onRun = () => {
          if (this.ctx !== targetCtx) {
            this._campfireWaitingCtxRunning = false;
            return;
          }
          if (targetCtx.state === 'running') {
            this._campfireWaitingCtxRunning = false;
            targetCtx.removeEventListener('statechange', onRun);
            this._lastCampfireGainUpdateMs = 0;
            this.setNearestCampfireDistance(this.nearestCampfireDist, this.isSittingAtCampfire, this.nearestCampfirePos);
            this._startCampfireLoopSource();
          }
        };
        targetCtx.addEventListener('statechange', onRun);
      }
      return;
    }

    if (!this.campfireAudioBuffer || this.campfireAudioBuffer.sampleRate !== this.ctx.sampleRate) {
      this._ensureCampfireAudioBuffer().then(buf => {
        if (buf) this._startCampfireLoopSource();
      });
      return;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.campfireAudioBuffer;
      const dur = Math.max(0.5, this.campfireAudioBuffer.duration || 1);
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = dur;
      src.connect(this.campfireInput);
      src.onended = () => {
        if (this.campfireLoopSource === src) {
          this.campfireLoopSource = null;
        }
      };
      const startOffset = ((Date.now() * 0.001) % Math.max(0.2, dur - 0.1));
      src.start(this.ctx.currentTime, startOffset);
      this.campfireLoopSource = src;
      if (Array.isArray(this._loopSources)) {
        this._loopSources.push(src);
      }
      this._scheduleCampfireCrackles();
    } catch (e) {
      this.campfireLoopSource = null;
    }
  }

  // 7.6초 모닥불 루프의 반복감을 완전히 지워주는 프로시저럴 원목 장작 불똥('톡·타닥') 레이어 (지속 노이즈 0%)
  _scheduleCampfireCrackles() {
    if (this.campfireCrackleTimer) return;
    const tickCrackle = () => {
      this.campfireCrackleTimer = null;
      if (
        !this.ctx ||
        this.ctx.state !== 'running' ||
        this._isBackgrounded ||
        !this.enabled ||
        this.userMuted ||
        this.campfireMuted ||
        !this.campfireLoopSource ||
        !this.campfireInput ||
        this.waterMode !== 'land' ||
        (this._campfireAtten || 0) <= 0.08
      ) {
        return;
      }

      const now = this.ctx.currentTime;
      const bursts = Math.random() < 0.34 ? 2 : 1;
      for (let b = 0; b < bursts; b++) {
        const t0 = now + b * (0.045 + Math.random() * 0.085);
        const f0 = 1450 + Math.random() * 2150;
        const dur = 0.008 + Math.random() * 0.011;
        const osc = this.ctx.createOscillator();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f0, t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(420, f0 * 0.42), t0 + dur);

        bp.type = 'bandpass';
        bp.frequency.value = f0 * 0.95;
        bp.Q.value = 1.6;

        const peak = (0.022 + Math.random() * 0.024) * (b === 0 ? 1.0 : 0.68);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 0.0014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(bp);
        bp.connect(g);
        this._connectToBusWithPan(g, this.campfireInput, (Math.random() - 0.5) * 0.36);
        osc.start(t0);
        osc.stop(t0 + dur + 0.006);
      }

      const nextMs = 580 + Math.random() * 1650;
      this.campfireCrackleTimer = setTimeout(tickCrackle, nextMs);
    };
    this.campfireCrackleTimer = setTimeout(tickCrackle, 650 + Math.random() * 900);
  }

  _stopCampfireCrackles() {
    if (this.campfireCrackleTimer) {
      clearTimeout(this.campfireCrackleTimer);
      this.campfireCrackleTimer = null;
    }
  }

  _stopCampfireLoopSource() {
    this._stopCampfireCrackles();
    const src = this.campfireLoopSource;
    this.campfireLoopSource = null;
    if (!src) return;
    try {
      src.onended = null;
      src.stop(0);
    } catch (e) {}
    try {
      src.disconnect();
    } catch (e) {}
    if (Array.isArray(this._loopSources)) {
      const idx = this._loopSources.indexOf(src);
      if (idx >= 0) this._loopSources.splice(idx, 1);
    }
  }

  // =========================================================================
  // 24비트 실사 해변 잔파도 연속 숨고르기 순환 루프 (assets/beach_waves.m4a · 1안)
  // =========================================================================
  _ensureRealBeachWaveBuffer() {
    if (this.beachWaveAudioBuffer && (!this.ctx || this.beachWaveAudioBuffer.sampleRate === this.ctx.sampleRate)) {
      return Promise.resolve(this.beachWaveAudioBuffer);
    }
    if (this._beachWaveLoadingPromise) {
      return this._beachWaveLoadingPromise;
    }

    const loadTask = (async () => {
      try {
        if (!this._beachWaveRawArrayBuffer && typeof fetch === 'function') {
          const nowMs = Date.now();
          if (this._beachWaveFailedAt && nowMs - this._beachWaveFailedAt < 8000) {
            return null;
          }
          const res = await fetch('assets/beach_waves.m4a?v=592');
          if (!res.ok) {
            this._beachWaveFailedAt = Date.now();
            return null;
          }
          this._beachWaveRawArrayBuffer = await res.arrayBuffer();
          this._beachWaveFailedAt = 0;
        }
        if (!this._beachWaveRawArrayBuffer || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }

        const rawCopy = this._beachWaveRawArrayBuffer.slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;

        // 일부 브라우저에서 AAC 앞뒤 패딩이 남더라도 0ms 무봉제 루프를 보장
        const sr = decoded.sampleRate || 44100;
        let loopStart = 0;
        let loopEnd = decoded.duration || 23.4;
        if (decoded.duration > 23.43 && typeof decoded.getChannelData === 'function') {
          const ch0 = decoded.getChannelData(0);
          const maxLead = Math.min(Math.floor(sr * 0.08), ch0.length);
          let leadIdx = 0;
          while (leadIdx < maxLead && Math.abs(ch0[leadIdx]) < 0.0005) leadIdx++;
          loopStart = leadIdx / sr;
          loopEnd = Math.min(decoded.duration, loopStart + 23.4);
        }
        this.beachWaveAudioBuffer = decoded;
        this._beachWaveLoopStart = loopStart;
        this._beachWaveLoopEnd = Math.max(loopStart + 1.0, loopEnd);
        return this.beachWaveAudioBuffer;
      } catch (e) {
        this._beachWaveFailedAt = Date.now();
        return null;
      } finally {
        this._beachWaveLoadingPromise = null;
      }
    })();

    this._beachWaveLoadingPromise = loadTask;
    return loadTask;
  }

  _shouldPlayRealBeachWaves() {
    if (
      !this.ctx ||
      this.ctx.state === 'closed' ||
      this._isBackgrounded ||
      this._isBackgroundSuspended ||
      !this.enabled ||
      this.userMuted ||
      this.isMulseomRiderMode ||
      !this.wavesBus
    ) {
      return false;
    }
    const aboveWater = this.isLoadingScreenMode || this.waterMode === 'land' || this.waterMode === 'surface';
    if (!aboveWater) return false;
    const baseWaves = typeof this._baseWavesGain === 'number'
      ? this._baseWavesGain
      : (this.wavesBus ? this.wavesBus.gain.value : 0);
    return baseWaves > 0.005 || this.wavesBus.gain.value > 0.005;
  }

  _startRealBeachWaveLoop() {
    if (this._beachWaveStopTimer) {
      clearTimeout(this._beachWaveStopTimer);
      this._beachWaveStopTimer = null;
    }
    if (this.beachWaveLoopSource) {
      if (this.beachWaveLoopSource.context !== this.ctx) {
        this._stopRealBeachWaveLoop(true);
      } else {
        if (this.beachWaveLoopGain && this.ctx && this.ctx.state === 'running') {
          const now = this.ctx.currentTime;
          this.beachWaveLoopGain.gain.cancelScheduledValues(now);
          this.beachWaveLoopGain.gain.setValueAtTime(Math.max(0.0001, this.beachWaveLoopGain.gain.value), now);
          this.beachWaveLoopGain.gain.linearRampToValueAtTime(0.82, now + 0.45);
        }
        return true;
      }
    }
    if (!this._shouldPlayRealBeachWaves()) return false;

    if (this.ctx.state !== 'running') {
      if (!this._beachWaveWaitingCtxRunning && typeof this.ctx.addEventListener === 'function') {
        this._beachWaveWaitingCtxRunning = true;
        const targetCtx = this.ctx;
        const onRun = () => {
          if (this.ctx !== targetCtx) {
            this._beachWaveWaitingCtxRunning = false;
            return;
          }
          if (targetCtx.state === 'running') {
            this._beachWaveWaitingCtxRunning = false;
            targetCtx.removeEventListener('statechange', onRun);
            this._syncRealBeachWaveLoop();
          }
        };
        targetCtx.addEventListener('statechange', onRun);
      }
      return false;
    }

    if (!this.beachWaveAudioBuffer) {
      this._ensureRealBeachWaveBuffer().then(buf => {
        if (buf && this._shouldPlayRealBeachWaves()) {
          this._startRealBeachWaveLoop();
        }
      });
      return false;
    }

    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.beachWaveAudioBuffer;
      const lStart = this._beachWaveLoopStart || 0;
      const lEnd = this._beachWaveLoopEnd || Math.max(1.0, this.beachWaveAudioBuffer.duration || 23.4);
      src.loop = true;
      src.loopStart = lStart;
      src.loopEnd = lEnd;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.82, now + 0.65);

      src.connect(gain);
      gain.connect(this.wavesBus);

      src.onended = () => {
        if (this.beachWaveLoopSource === src) {
          this.beachWaveLoopSource = null;
          this.beachWaveLoopGain = null;
        }
      };

      src.start(now, lStart);
      this.beachWaveLoopSource = src;
      this.beachWaveLoopGain = gain;
      this._lastShoreWaveAt = Date.now();
      if (Array.isArray(this._loopSources)) {
        this._loopSources.push(src);
      }
      return true;
    } catch (e) {
      this.beachWaveLoopSource = null;
      this.beachWaveLoopGain = null;
      return false;
    }
  }

  _stopRealBeachWaveLoop(immediate = false) {
    if (this._beachWaveStopTimer) {
      clearTimeout(this._beachWaveStopTimer);
      this._beachWaveStopTimer = null;
    }
    const src = this.beachWaveLoopSource;
    const gain = this.beachWaveLoopGain;
    if (!src) return;

    const finalizeStop = () => {
      if (this.beachWaveLoopSource === src) {
        this.beachWaveLoopSource = null;
        this.beachWaveLoopGain = null;
      }
      try { src.onended = null; } catch (e) {}
      try { src.stop(0); } catch (e) {}
      try { src.disconnect(); } catch (e) {}
      if (gain) {
        try { gain.disconnect(); } catch (e) {}
      }
      if (Array.isArray(this._loopSources)) {
        const idx = this._loopSources.indexOf(src);
        if (idx >= 0) this._loopSources.splice(idx, 1);
      }
    };

    if (immediate || !this.ctx || this.ctx.state !== 'running' || !gain) {
      finalizeStop();
      return;
    }

    try {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
      this._beachWaveStopTimer = setTimeout(() => {
        this._beachWaveStopTimer = null;
        finalizeStop();
      }, 480);
    } catch (e) {
      finalizeStop();
    }
  }

  _syncRealBeachWaveLoop(immediateStop = false) {
    if (this._shouldPlayRealBeachWaves()) {
      this._startRealBeachWaveLoop();
    } else if (this.beachWaveLoopSource) {
      this._stopRealBeachWaveLoop(immediateStop);
    }
  }

  // 복잡한 겹파도나 배경 잡음 없이, 24비트 실사 해변 파도 1안 순환 루프를 우선 재생하고 실패 시에만 청정 원샷 폴백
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
      this._syncRealBeachWaveLoop();

      // 실사 해변 파도 루프가 정상 재생 중이거나 로드 대기 중이면 기존 합성 파도를 겹쳐 재생하지 않음
      const needSyntheticFallback = Boolean(
        this._beachWaveFailedAt &&
        !this.beachWaveAudioBuffer &&
        !this._beachWaveLoadingPromise &&
        !this.beachWaveLoopSource
      );

      if (needSyntheticFallback) {
        const targetWaves = typeof this._targetWavesGain === 'number'
          ? this._targetWavesGain
          : (this.wavesBus ? this.wavesBus.gain.value : 0);

        const canPlayShore =
          this.ctx &&
          this.enabled &&
          !this.userMuted &&
          !this.isMulseomRiderMode &&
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
      }

      const nextIntervalMs = isInitial
        ? (4300 + Math.random() * 900)
        : (4500 + Math.random() * 1100);
      this.shoreWaveTimer = setTimeout(() => tickWave(false), nextIntervalMs);
    };

    if (immediate) {
      tickWave(true);
    } else {
      this._syncRealBeachWaveLoop();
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

    if (this.isMulseomRiderMode) {
      // 물섬 라이더 전용 배경음과 섞이지 않도록 메인 월드 환경음 일시 무음
      effDeep = 0.0;
      effWaves = 0.0;
      effBreeze = 0.0;
      effBubbles = 0.0;
      effBowl = 0.0;
      effWhale = 0.0;
      effSurfaceLap = 0.0;
    } else if (this.isLoadingScreenMode) {
      // 물섬 로딩 화면: 은은하고 차분한 파도 소리만 재생
      effDeep = 0.0;
      effBubbles = 0.0;
      effBowl = 0.0;
      effWhale = 0.0;
      effSurfaceLap = 0.0;
      effWaves = 0.44;
      effBreeze = 0.0;
    } else if (this.waterMode === 'land') {
      // 섬 해변 위: 순수 파도·모닥불·빗소리만 깨끗하게 유지 (주기적 물종·물방울은 차단)
      effDeep = 0.0;
      effBowl = 0.0;
      effSurfaceLap = 0.0;
      effBreeze = 0.0;
      effWaves = this.autoEnv ? Math.max(0.32, Math.min(0.52, effWaves)) : effWaves * 0.72;
      effBubbles = 0.0;
      effWhale = this.autoEnv ? effWhale * 0.35 : effWhale * 0.80;
    } else if (this.waterMode === 'surface') {
      // 수면 위 수영 시: 차분한 해변 파도와 물결 찰박임 + 고래 노래만 유지 (주기적 물종·물방울은 차단)
      effDeep = 0.0;
      effBowl = 0.0;
      effBreeze = 0.0;
      effWaves = this.autoEnv ? Math.max(0.28, Math.min(0.46, effWaves * 0.82)) : effWaves * 0.68;
      effBubbles = 0.0;
      effWhale = this.autoEnv ? effWhale * 0.45 : effWhale * 0.85;
      effSurfaceLap = this.isMovingActivity ? Math.min(0.22, Math.max(0.12, this.levels.waves * 0.38)) : 0.0;
    } else {
      // 바닷속 잠수 중: 깊고 포근한 수중 하이드로폰 공간음 + 수중 물방울 공명 + 고래 공명 (파도 소리는 완전 차단)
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
    this._baseWavesGain = Math.max(0, effWaves * 0.88);
    this._targetWavesGain = Math.max(0, this._baseWavesGain * this._computeWaveDuckFactor());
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
    const effSpotTheme = (!this.isLoadingScreenMode && !this.isMulseomRiderMode && this.activeSpotThemeId)
      ? Math.max(0.0, rawSpotLv * 0.96)
      : 0.0001;
    setSmooth(this.spotThemeBus, effSpotTheme);
    this._syncRealBeachWaveLoop();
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
          this._syncRealBeachWaveLoop();
          if (this._beachWaveFailedAt && !this.beachWaveAudioBuffer && !this.beachWaveLoopSource) {
            this._triggerOrganicShoreWave({ pan: 0, strength: Math.max(0.35, clamped * 0.65) });
          }
        }
      } else if (channelKey === 'bubbles' && nowMs - this.lastBubblePreviewTime > 550) {
        this.lastBubblePreviewTime = nowMs;
        this.playOrganicBubble({
          baseFreq: 260,
          endMult: 1.48,
          duration: 0.12,
          volume: Math.max(0.025, 0.050 * clamped),
          pan: -0.12,
          cutoff: 1450,
          bus: this.sfxBus
        });
        setTimeout(() => {
          if (this.ctx && this.enabled && !this._isBackgrounded) {
            this.playOrganicBubble({
              baseFreq: 330,
              endMult: 1.52,
              duration: 0.11,
              volume: Math.max(0.020, 0.042 * clamped),
              pan: 0.14,
              cutoff: 1450,
              bus: this.sfxBus
            });
          }
        }, 105);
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
    this._lastCampfireGainUpdateMs = 0;
    this.setNearestCampfireDistance(this.nearestCampfireDist, this.isSittingAtCampfire, this.nearestCampfirePos);
    this._lastMusicBoxGainUpdateMs = 0;
    this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
    if (this._sunshowerAudioLevel > 0.003) {
      this._lastSunshowerGainUpdateMs = 0;
      this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
    }
    this._syncRealBeachWaveLoop();
    return this.enabled;
  }

  setWaterMode(mode, depthRatio = 0) {
    const prevMode = this.waterMode || 'land';
    const prevUnder = Boolean(this.isUnderwater);
    this.waterMode = mode || 'land';
    this.isUnderwater = this.waterMode === 'underwater';
    this.depthRatio = Math.max(0, Math.min(1, depthRatio));
    if (!this.ctx) return;
    if (this.isUnderwater) {
      this._ensureUnderwaterAmbientNodes();
    }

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
    this._lastCampfireGainUpdateMs = 0;
    this.setNearestCampfireDistance(this.nearestCampfireDist, this.isSittingAtCampfire, this.nearestCampfirePos);
    this._lastMusicBoxGainUpdateMs = 0;
    this.setNearestMusicBoxDistance(this.nearestMusicBoxDist, this.isOnMusicBoxIceberg, this.nearestMusicBoxPos);
  }

  // 수면 경계를 넘나들 때(잠수·부상 약 0.62초) 바람 소리 없이 깊고 부드러운 물결 전환음과 맑은 기포음만 재생
  playSubmergeTransition(enteringUnderwater = true, worldPos = null) {
    if (!this.ensureReady() || this._isBackgrounded) return;
    this._ensureUnderwaterAmbientNodes();
    const now = this.ctx.currentTime;
    if (this._lastSubmergeTransitionAt && (now - this._lastSubmergeTransitionAt) < 0.32) return;
    this._lastSubmergeTransitionAt = now;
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

  // =========================================================================
  // 물섬 여우비(비 오는 시간) 전용 실제 빗소리 ASMR (assets/sunshower_rain.mp3)
  // =========================================================================
  _ensureSunshowerAudioBuffer() {
    if (this.sunshowerAudioBuffer) {
      return Promise.resolve(this.sunshowerAudioBuffer);
    }
    if (this._sunshowerLoadingPromise) {
      return this._sunshowerLoadingPromise;
    }

    const loadTask = (async () => {
      try {
        if (!this._sunshowerRawArrayBuffer && !this._sunshowerBufferTriedFetch && typeof fetch === 'function') {
          this._sunshowerBufferTriedFetch = true;
          const res = await fetch('assets/sunshower_rain.mp3?v=548');
          if (!res.ok) return null;
          this._sunshowerRawArrayBuffer = await res.arrayBuffer();
        }
        if (!this._sunshowerRawArrayBuffer || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }

        const rawCopy = this._sunshowerRawArrayBuffer.slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;

        // MP3 앞뒤 패딩(~28ms) 제거 및 1.8초 이퀄파워 크로스페이드로 부드러운 무봉제 루프 생성 (~30.5초)
        const sr = decoded.sampleRate || 48000;
        const trimSamples = Math.min(Math.floor(sr * 0.028), Math.floor(decoded.length * 0.04));
        const xfadeSamples = Math.min(Math.floor(sr * 1.8), Math.floor(decoded.length * 0.12));
        const usableLen = decoded.length - trimSamples * 2;
        const finalLen = usableLen - xfadeSamples;

        if (finalLen > sr * 4) {
          const numCh = decoded.numberOfChannels || 2;
          const seamlessBuf = this.ctx.createBuffer(numCh, finalLen, sr);
          for (let ch = 0; ch < numCh; ch++) {
            const srcData = decoded.getChannelData(ch);
            const dstData = seamlessBuf.getChannelData(ch);
            const bodyStart = trimSamples + xfadeSamples;
            for (let i = 0; i < finalLen; i++) {
              dstData[i] = srcData[bodyStart + i];
            }
            for (let i = 0; i < xfadeSamples; i++) {
              const t = i / xfadeSamples;
              const fadeOut = Math.cos(t * Math.PI * 0.5);
              const fadeIn = Math.sin(t * Math.PI * 0.5);
              const tailIdx = finalLen - xfadeSamples + i;
              dstData[tailIdx] = dstData[tailIdx] * fadeOut + srcData[trimSamples + i] * fadeIn;
            }
          }
          this.sunshowerAudioBuffer = seamlessBuf;
        } else {
          this.sunshowerAudioBuffer = decoded;
        }
        return this.sunshowerAudioBuffer;
      } catch (e) {
        return null;
      } finally {
        this._sunshowerLoadingPromise = null;
      }
    })();

    this._sunshowerLoadingPromise = loadTask;
    return loadTask;
  }

  _startSunshowerLoopSource() {
    if (this.sunshowerLoopSource) {
      if (this.sunshowerLoopSource.context !== this.ctx) {
        this._stopSunshowerLoopSource();
      } else {
        return;
      }
    }
    if (
      !this.ctx ||
      this.ctx.state === 'closed' ||
      this._isBackgrounded ||
      this._isBackgroundSuspended ||
      !this.enabled ||
      this.userMuted ||
      this.isLoadingScreenMode ||
      (this._sunshowerAudioLevel || 0) <= 0.003 ||
      !this.sunshowerHp
    ) {
      return;
    }

    if (this.ctx.state !== 'running') {
      if (!this._sunshowerWaitingCtxRunning && typeof this.ctx.addEventListener === 'function') {
        this._sunshowerWaitingCtxRunning = true;
        const targetCtx = this.ctx;
        const onRun = () => {
          if (this.ctx !== targetCtx) {
            this._sunshowerWaitingCtxRunning = false;
            return;
          }
          if (targetCtx.state === 'running') {
            this._sunshowerWaitingCtxRunning = false;
            targetCtx.removeEventListener('statechange', onRun);
            this._lastSunshowerGainUpdateMs = 0;
            this.setSunshowerAudio(this._sunshowerAudioLevel, this.waterMode);
          }
        };
        targetCtx.addEventListener('statechange', onRun);
      }
      return;
    }

    if (!this.sunshowerAudioBuffer) {
      this._ensureSunshowerAudioBuffer().then(buf => {
        if (buf && (this._sunshowerAudioLevel || 0) > 0.003) {
          this._startSunshowerLoopSource();
        }
      });
      return;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.sunshowerAudioBuffer;
      const dur = Math.max(0.5, this.sunshowerAudioBuffer.duration || 1);
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = dur;
      src.connect(this.sunshowerHp);
      src.onended = () => {
        if (this.sunshowerLoopSource === src) {
          this.sunshowerLoopSource = null;
        }
      };
      const startOffset = ((Date.now() * 0.001) % Math.max(0.2, dur - 0.1));
      src.start(this.ctx.currentTime, startOffset);
      this.sunshowerLoopSource = src;
      if (Array.isArray(this._loopSources)) {
        this._loopSources.push(src);
      }
    } catch (e) {
      this.sunshowerLoopSource = null;
    }
  }

  _stopSunshowerLoopSource() {
    const src = this.sunshowerLoopSource;
    this.sunshowerLoopSource = null;
    if (!src) return;
    try {
      src.onended = null;
      src.stop(0);
    } catch (e) {}
    try {
      src.disconnect();
    } catch (e) {}
    if (Array.isArray(this._loopSources)) {
      const idx = this._loopSources.indexOf(src);
      if (idx >= 0) this._loopSources.splice(idx, 1);
    }
  }

  // 비 오는 시간(여우비, world.sunshowerState) 동안에만 업로드된 빗소리 음원을 작고 은은하게 재생
  setSunshowerAudio(intensity = 0, waterMode = this.waterMode) {
    const clamped = Math.max(0, Math.min(1, Number(intensity) || 0));
    const prevLevel = this._sunshowerAudioLevel || 0;
    this._sunshowerAudioLevel = clamped;
    if (this.sunshowerTimer) {
      clearTimeout(this.sunshowerTimer);
      this.sunshowerTimer = null;
    }

    if (clamped <= 0.003 && !this.sunshowerLoopSource && prevLevel <= 0.003) {
      return;
    }

    if (!this.ctx || !this.sunshowerGain) return;

    const mode = waterMode || this.waterMode || 'land';
    const modeChanged = this._lastSunshowerMode !== mode;
    this._lastSunshowerMode = mode;

    const canPlay = Boolean(
      this.ctx &&
      this.ctx.state !== 'closed' &&
      this.enabled &&
      !this.userMuted &&
      !this.isLoadingScreenMode &&
      !this.isMulseomRiderMode &&
      !this._isBackgrounded &&
      clamped > 0.003
    );

    const now = this.ctx.currentTime;
    if (!canPlay) {
      try {
        this.sunshowerGain.gain.cancelScheduledValues(now);
        this.sunshowerGain.gain.setTargetAtTime(0.0, now, 0.14);
      } catch (e) {
        this.sunshowerGain.gain.value = 0.0;
      }
      this._stopSunshowerLoopSource();
      this._lastSunshowerGainUpdateMs = 0;
      return;
    }

    if (!this.sunshowerLoopSource || this.sunshowerLoopSource.context !== this.ctx) {
      this._startSunshowerLoopSource();
    }

    const nowMs = Date.now();
    const crossedZero = prevLevel <= 0.003 && clamped > 0.003;
    if (!crossedZero && !modeChanged && nowMs - (this._lastSunshowerGainUpdateMs || 0) < 120) {
      return;
    }
    this._lastSunshowerGainUpdateMs = nowMs;

    const duck = typeof this._computeWaveDuckFactor === 'function'
      ? Math.max(0.45, this._computeWaveDuckFactor())
      : 1.0;
    const baseGain = mode === 'underwater' ? 0.09 : 0.28;
    const targetGain = baseGain * clamped * duck;
    const targetLp = mode === 'underwater' ? 580 : (this.moodId === 'sunset' ? 3600 : 4200);

    try {
      this.sunshowerGain.gain.cancelScheduledValues(now);
      this.sunshowerGain.gain.setTargetAtTime(targetGain, now, crossedZero ? 0.35 : 0.18);
    } catch (e) {
      this.sunshowerGain.gain.value = targetGain;
    }
    if (this.sunshowerLp) {
      try {
        this.sunshowerLp.frequency.cancelScheduledValues(now);
        this.sunshowerLp.frequency.setTargetAtTime(targetLp, now, modeChanged ? 0.22 : 0.35);
      } catch (e) {
        this.sunshowerLp.frequency.value = targetLp;
      }
    }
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
        finalPan = this._computeCameraPan(worldPos, 0.75, 6.0);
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

  // 바닷속 잠수 시에만 투명하고 입체적으로 피어오르는 은은한 공기방울 공명 (해변·수면 및 주기적 물종 차임 완전 제거)
  _scheduleDeepBubbles() {
    if (this.bubbleTimer) {
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    const loop = () => {
      const targetBubbles = typeof this._targetBubblesGain === 'number'
        ? this._targetBubblesGain
        : (this.bubblesBus ? this.bubblesBus.gain.value : 0);

      if (
        !this._isBackgrounded &&
        !this.isLoadingScreenMode &&
        !this.isMulseomRiderMode &&
        this.ctx &&
        this.enabled &&
        !this.userMuted &&
        this.bubblesBus &&
        this.waterMode === 'underwater' &&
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
        !this.isMulseomRiderMode &&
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
    if (this._lastSplashAt && (now - this._lastSplashAt) < 0.24) return;
    this._lastSplashAt = now;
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

  // 지형별 발자국 소리 통합기 ('sand' | 'damp_sand' | 'shallow_water' | 'snow')
  playFootstep(surfaceType = 'sand', isLeftFoot = true, speedRatio = 1.0) {
    if (!this.ctx || !this.enabled || this.userMuted || this._isBackgrounded) return;
    const destBus = this.masterPreBus || this.masterGain;
    if (!destBus) return;

    const nowMs = Date.now();
    if (nowMs - (this._lastSandStepAt || 0) < 175) return;
    this._lastSandStepAt = nowMs;

    const now = this.ctx.currentTime;
    const clampedSpeed = Math.max(0.35, Math.min(1.0, Number(speedRatio) || 1.0));
    const pan = isLeftFoot ? -0.08 : 0.08;

    // 1) 펭귄 빙하섬 눈 발자국 ('뽀드득~ 포슬!')
    if (surfaceType === 'snow') {
      if (!this.snowStepClips || this.snowStepClips.length === 0) {
        this.snowStepClips = [0, 1, 2, 3].map(idx => this._createSoftSnowStepClip(idx));
      }
      if (this.snowStepClips.length > 0) {
        const clipIdx = (this._snowStepVariant++) % this.snowStepClips.length;
        const src = this.ctx.createBufferSource();
        src.buffer = this.snowStepClips[clipIdx];
        const baseRate = isLeftFoot ? 0.96 : 1.05;
        src.playbackRate.setValueAtTime(baseRate + (Math.random() - 0.5) * 0.06, now);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2150;
        lp.Q.value = 0.42;

        const stepVol = (0.032 + clampedSpeed * 0.016) * (0.92 + Math.random() * 0.14);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(stepVol, now);

        src.connect(lp);
        lp.connect(gain);
        this._connectToBusWithPan(gain, destBus, pan);
        src.start(now);
        return;
      }
    }

    // 2) 발목 깊이의 얕은 바닷물가 발걸음 ('찰박~ 퐁!')
    if (surfaceType === 'shallow_water') {
      if (!this.shallowWaterStepClips || this.shallowWaterStepClips.length === 0) {
        this.shallowWaterStepClips = [0, 1, 2, 3].map(idx => this._createShallowWaterStepClip(idx));
      }
      if (this.shallowWaterStepClips.length > 0) {
        const clipIdx = (this._shallowStepVariant++) % this.shallowWaterStepClips.length;
        const src = this.ctx.createBufferSource();
        src.buffer = this.shallowWaterStepClips[clipIdx];
        const baseRate = isLeftFoot ? 0.95 : 1.06;
        src.playbackRate.setValueAtTime(baseRate + (Math.random() - 0.5) * 0.08, now);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2250;
        lp.Q.value = 0.40;

        const stepVol = (0.042 + clampedSpeed * 0.022) * (0.90 + Math.random() * 0.16);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(stepVol, now);

        src.connect(lp);
        lp.connect(gain);
        this._connectToBusWithPan(gain, destBus, pan * 1.3);
        src.start(now);
        return;
      }
    }

    // 3) 보송한 모래('sand') · 젖은 물가 모래('damp_sand')
    if (!this.sandStepClips || this.sandStepClips.length === 0) {
      this.sandStepClips = [0, 1, 2, 3].map(idx => this._createSoftSandStepClip(idx));
    }
    if (!this.sandStepClips || this.sandStepClips.length === 0) return;
    const isDampSand = surfaceType === 'damp_sand';
    const clipIdx = (this._sandStepVariant++) % this.sandStepClips.length;
    const src = this.ctx.createBufferSource();
    src.buffer = this.sandStepClips[clipIdx];

    const baseRate = isLeftFoot ? 0.96 : 1.04;
    const dampOffset = isDampSand ? -0.07 : 0.0;
    src.playbackRate.setValueAtTime(baseRate + dampOffset + (Math.random() - 0.5) * 0.06, now);

    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = isDampSand ? 1950 : 2250;
    toneFilter.Q.value = 0.42;

    const stepVol = (0.020 + clampedSpeed * 0.011) * (0.92 + Math.random() * 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(stepVol, now);

    src.connect(toneFilter);
    toneFilter.connect(gain);
    this._connectToBusWithPan(gain, destBus, pan);
    src.start(now);
  }

  // 기존 호출부 100% 하위 호환 래퍼
  playSandFootstep(isLeftFoot = true, speedRatio = 1.0, isDampSand = false, surfaceOverride = null) {
    const surf = surfaceOverride || (isDampSand ? 'damp_sand' : 'sand');
    this.playFootstep(surf, isLeftFoot, speedRatio);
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

  // 바다의 기적 시작 시: 해변·수면·바닷속 모두에서 각 기적에 어울리는 은은하고 감동적인 전용 연출음 재생
  playMiracleSound(type = 'bluetears') {
    this._activeMiracleId = type || null;
    if (!this.ensureReady()) return;
    const isLand = this.waterMode === 'land';
    const scaleMul = isLand ? 0.78 : 1.0;

    if (type === 'whalebreach') {
      // [v612] 고래 도약 기적 시작 순간에 도약·착수 실사 스플래시 2종을 온디맨드 선로드 보장
      this._ensureWhaleSplashJumpBuffer();
      this._ensureWhaleSplashLandBuffer();
      // 대왕 혹등고래 도약: 수중이면 수중 메아리 버스를 탄 깊은 고래 울림 + 따뜻한 5도 화음
      const whaleBusTarget = this.waterMode === 'underwater'
        ? (this.whaleEchoInput || this.sfxBus)
        : this.sfxBus;
      this._playDistantWhaleCall(0.072 * scaleMul, false, whaleBusTarget);
      [293.66, 440.00, 554.37, 659.25].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, (0.036 - idx * 0.004) * scaleMul, 0.72, (idx - 1.5) * 0.16, this.sfxBus);
        }, 160 + idx * 120);
      });
      return;
    }

    if (type === 'jellyparade') {
      // 발광 해파리 은하수 승천: 몽글몽글 떠오르는 몽환적 셀레스타 5화음
      [392.00, 493.88, 622.25, 739.99, 987.77].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, (0.034 - idx * 0.003) * scaleMul, 0.68, (idx - 2) * 0.16, this.sfxBus);
        }, idx * 105);
      });
      return;
    }

    // 야광 플랑크톤 푸른 눈물: 에메랄드 유리알 반짝임 아르페지오
    [523.25, 659.25, 783.99, 1046.50, 1318.51].forEach((freq, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        this._playWarmChimeNote(freq, (0.032 - idx * 0.003) * scaleMul, 0.60, (idx - 2) * 0.18, this.sfxBus);
      }, idx * 90);
    });
  }

  // 혹등고래 도약·낙하 실사 스플래시 버퍼 공용 로더
  _ensureWhaleSplashBuffer(kind, assetUrl) {
    const bufKey = kind === 'jump' ? 'whaleSplashJumpBuffer' : 'whaleSplashLandBuffer';
    const rawKey = kind === 'jump' ? '_whaleSplashJumpRaw' : '_whaleSplashLandRaw';
    const loadKey = kind === 'jump' ? '_whaleSplashJumpLoading' : '_whaleSplashLandLoading';
    const triedKey = kind === 'jump' ? '_whaleSplashJumpTriedFetch' : '_whaleSplashLandTriedFetch';

    if (this[bufKey]) {
      return Promise.resolve(this[bufKey]);
    }
    if (this[loadKey]) {
      return this[loadKey];
    }

    const loadTask = (async () => {
      try {
        if (!this[rawKey] && !this[triedKey] && typeof fetch === 'function') {
          this[triedKey] = true;
          const res = await fetch(assetUrl);
          if (!res.ok) return null;
          this[rawKey] = await res.arrayBuffer();
        }
        if (!this[rawKey] || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }
        const rawCopy = this[rawKey].slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;
        this[bufKey] = decoded;
        return this[bufKey];
      } catch (e) {
        return null;
      } finally {
        this[loadKey] = null;
      }
    })();

    this[loadKey] = loadTask;
    return loadTask;
  }

  // 혹등고래 수면 낙하 실사 입수음(assets/whale_splash_land.m4a) 로드·디코딩 및 캐시
  _ensureWhaleSplashLandBuffer() {
    return this._ensureWhaleSplashBuffer('land', 'assets/whale_splash_land.m4a?v=550');
  }

  // 혹등고래 수면 도약 실사 물결음(assets/whale_splash_jump.m4a) 로드·디코딩 및 캐시
  _ensureWhaleSplashJumpBuffer() {
    return this._ensureWhaleSplashBuffer('jump', 'assets/whale_splash_jump.m4a?v=550');
  }

  // 대왕 혹등고래 도약('jump') 및 수면 낙하 물보라('land') 100% 실사 물소리 + 원거리 코사인 거리 감쇠 (수중 시 수중 메아리 고래 울림)
  playWhaleBreachSplash(worldPos = null, phase = 'land') {
    if (!this.ctx || !this.enabled || this.userMuted || this._isBackgrounded || this.isLoadingScreenMode) return;
    const nowMs = Date.now();
    if (phase === 'jump') {
      if (nowMs - (this._lastWhaleJumpAt || 0) < 1200) return;
      this._lastWhaleJumpAt = nowMs;
    } else {
      if (nowMs - (this._lastWhaleLandAt || 0) < 1200) return;
      this._lastWhaleLandAt = nowMs;
    }
    this._lastWhaleSplashAt = nowMs;
    if (this.waterMode === 'underwater') {
      this._playDistantWhaleCall(phase === 'jump' ? 0.068 : 0.054, true, this.whaleEchoInput || this.sfxBus);
      return;
    }

    const now = this.ctx.currentTime;
    const pan = worldPos ? this._computeCameraPan(worldPos, 0.55, 16.0) : 0;
    let distAtten = 1.0;
    if (worldPos && Number.isFinite(Number(worldPos.x)) && Number.isFinite(Number(worldPos.z))) {
      const lx = this.listenerPos ? (Number(this.listenerPos.x) || 0) : 0;
      const ly = this.listenerPos ? (Number(this.listenerPos.y) || 0) : 0;
      const lz = this.listenerPos ? (Number(this.listenerPos.z) || 0) : 0;
      const dist = Math.hypot(Number(worldPos.x) - lx, (Number(worldPos.y) || 0) - ly, Number(worldPos.z) - lz);
      if (dist > 22) {
        const norm = Math.max(0, Math.min(1, (dist - 22) / 30));
        distAtten = 0.52 + 0.48 * 0.5 * (1 + Math.cos(Math.PI * norm));
      }
    }

    if (phase === 'jump') {
      if (this.whaleSplashJumpBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.whaleSplashJumpBuffer;
        src.playbackRate.value = 0.97 + Math.random() * 0.06;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.105 * distAtten, now);
        src.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, pan);
        src.start(now);
        return;
      }
      this._ensureWhaleSplashJumpBuffer();
      if (this.gentleWaveClips && this.gentleWaveClips.length > 0) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.gentleWaveClips[0];
        src.playbackRate.value = 0.86;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 980;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.042 * distAtten, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
        src.connect(lp);
        lp.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, pan);
        src.start(now, 0.25, 1.5);
      }
      return;
    }

    // 낙하 스플래시('land'): 100% 실사 3-A 입수음(assets/whale_splash_land.m4a)
    if (this.whaleSplashLandBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whaleSplashLandBuffer;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.115 * distAtten, now);
      src.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, pan);
      src.start(now);
      return;
    }

    this._ensureWhaleSplashLandBuffer();
    if (this.gentleWaveClips && this.gentleWaveClips.length > 0) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.gentleWaveClips[0];
      src.playbackRate.value = 0.78;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1150;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.02);
      g.gain.linearRampToValueAtTime(0.065 * distAtten, now + 0.20);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      src.connect(lp);
      lp.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, pan);
      src.start(now + 0.02, 0.30, 2.25);
    }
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
    this.currentSpotId = null;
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

  // 알 부화 전용 사운드 시퀀스: 톡.. 토독! 알 금 가는 소리 -> 퐁! 껍질 깨짐 -> 탄생 축하 크리스탈 차임벨!
  playEggHatchSound(worldPos = null) {
    if (!this.ensureReady()) return;
    const crackSteps = [
      { ms: 40, freq: 540, pan: -0.15 },
      { ms: 380, freq: 680, pan: 0.15 },
      { ms: 700, freq: 820, pan: -0.10 },
      { ms: 960, freq: 980, pan: 0.12 }
    ];
    crackSteps.forEach((step) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled) return;
        const t = this.ctx.currentTime;
        // 톡! 조개·알 껍질에 금이 가는 경쾌한 우드·셸 스냅음
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(step.freq, t);
        osc.frequency.exponentialRampToValueAtTime(step.freq * 1.45, t + 0.055);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.068, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
        osc.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, step.pan, worldPos);
        osc.start(t);
        osc.stop(t + 0.09);
      }, step.ms);
    });

    // 1.18초: 톡! 껍질이 열리며 아기 물고기가 뿅 태어나는 버블 팝 + 탄생 벨 팡파르
    setTimeout(() => {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const popOsc = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(520, t);
      popOsc.frequency.exponentialRampToValueAtTime(1380, t + 0.14);
      popGain.gain.setValueAtTime(0.001, t);
      popGain.gain.linearRampToValueAtTime(0.082, t + 0.02);
      popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      popOsc.connect(popGain);
      this._connectToBusWithPan(popGain, this.sfxBus, 0, worldPos);
      popOsc.start(t);
      popOsc.stop(t + 0.20);

      this.playSoftBubble(0.14, worldPos);
      const birthChord = [523.25, 659.25, 783.99, 987.77, 1046.50];
      birthChord.forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled) return;
          this._playWarmChimeNote(freq, 0.062 - idx * 0.005, 0.65, (idx - 2) * 0.15, this.sfxBus, worldPos);
        }, idx * 80);
      });
      this._playSingingBowlTone(261.63, 0.024);
    }, 1180);
  }

  // 스파클라 소리 비활성화
  startSparklerSound() {
    this._sparklerActive = false;
  }

  stopSparklerSound() {
    this._sparklerActive = false;
    if (this.sparklerTimer) {
      clearTimeout(this.sparklerTimer);
      this.sparklerTimer = null;
    }
  }

  // =========================================================================
  // 펭귄 빙하섬 절제된 자연 앰비언스 (해변에서는 주기적 차임/벌레/갈매기 없이 순수 파도·모닥불만 유지)
  // =========================================================================
  _scheduleNatureAmbience() {
    if (this.natureAmbienceTimer) {
      clearTimeout(this.natureAmbienceTimer);
      this.natureAmbienceTimer = null;
    }
    const loop = () => {
      this.natureAmbienceTimer = null;
      if (this._isBackgrounded) {
        this.natureAmbienceTimer = setTimeout(loop, 5000);
        return;
      }

      const canPlay = Boolean(
        this.ctx &&
        this.ctx.state === 'running' &&
        this.enabled &&
        !this.userMuted &&
        !this.isLoadingScreenMode &&
        (this.waterMode === 'land' || this.waterMode === 'surface')
      );

      let nextDelayMs = 18000 + Math.random() * 10000;

      if (canPlay) {
        const mbLoud = (this._musicBoxAtten || 0) > 0.25 && !this.musicBoxMuted;

        if (this.isOnMusicBoxIceberg || this.nearestMusicBoxDist <= 13.5) {
          // 펭귄 빙하섬: 아기 펭귄 짹 소리 또는 맑은 얼음 결정 공명음
          if (Math.random() < 0.56) {
            this._playSoftPenguinChirp(mbLoud ? 0.62 : 1.0);
          } else {
            this._playIceCrystalCreak(mbLoud ? 0.55 : 1.0);
          }
          nextDelayMs = 14500 + Math.random() * 13000;
        }
      }

      this.natureAmbienceTimer = setTimeout(loop, nextDelayMs);
    };
    this.natureAmbienceTimer = setTimeout(loop, 8500 + Math.random() * 4500);
  }

  // 펭귄 빙하섬의 귀엽고 작은 아기 펭귄 짹/꾸엑 1~2음절
  _playSoftPenguinChirp(gainScale = 1.0) {
    if (!this.ctx || !this.enabled || this._isBackgrounded || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const pan = this.nearestMusicBoxPos
      ? this._computeCameraPan(this.nearestMusicBoxPos, 0.45, 5.0)
      : (Math.random() - 0.5) * 0.45;
    const chirps = Math.random() < 0.55 ? 2 : 1;

    for (let c = 0; c < chirps; c++) {
      const t0 = now + c * 0.16;
      const dur = 0.115;
      const fStart = 760 + Math.random() * 140 + c * 70;

      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(fStart * 1.38, t0 + 0.042);
      osc.frequency.exponentialRampToValueAtTime(fStart * 0.92, t0 + dur);

      lp.type = 'lowpass';
      lp.frequency.value = 1750;
      lp.Q.value = 0.7;

      const peak = 0.018 * gainScale * (c === 0 ? 1.0 : 0.82);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(lp);
      lp.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, pan);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
  }

  // 빙하 얼음이 수면에 둥실 흔들리며 내는 투명한 얼음 결정 울림
  _playIceCrystalCreak(gainScale = 1.0) {
    if (!this.ctx || !this.enabled || this._isBackgrounded || !this.sfxBus) return;
    const pan = (Math.random() - 0.5) * 0.58;
    const notes = [1108.73, 1396.91, 1661.22]; // Db 장조(오르골과 화성 통일!)
    const f = notes[Math.floor(Math.random() * notes.length)];
    this._playWarmChimeNote(f, 0.016 * gainScale, 0.72, pan, this.sfxBus);
  }

  // 별똥별 주기적 쉬머(도로롱) 소리 비활성화
  playShootingStarShimmer() {}

  // =========================================================================
  // [3순위 손맛] 대왕 해파리 트램펄린 1~10단 전용 효과음 세트
  // =========================================================================
  playJellyBounce(stage = 1, worldPos = null) {
    if (!this.ensureReady()) return;
    const stg = Math.max(1, Math.min(10, Math.floor(Number(stage) || 1)));
    const now = this.ctx.currentTime;

    // 1) 해파리 젤리 특유의 탄성 '보잉~ 탱글!' 저중역 탄력 바운스
    const boingOsc = this.ctx.createOscillator();
    const boingLp = this.ctx.createBiquadFilter();
    const boingGain = this.ctx.createGain();
    const fBase = 115 + stg * 14;
    boingOsc.type = 'sine';
    boingOsc.frequency.setValueAtTime(fBase * 0.78, now);
    boingOsc.frequency.exponentialRampToValueAtTime(fBase * 2.15, now + 0.095);
    boingOsc.frequency.exponentialRampToValueAtTime(fBase * 1.42, now + 0.22);

    boingLp.type = 'lowpass';
    boingLp.frequency.value = 920 + stg * 85;

    boingGain.gain.setValueAtTime(0.0001, now);
    boingGain.gain.linearRampToValueAtTime(0.072 + stg * 0.003, now + 0.014);
    boingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    boingOsc.connect(boingLp);
    boingLp.connect(boingGain);
    this._connectToBusWithPan(boingGain, this.sfxBus, 0, worldPos);
    boingOsc.start(now);
    boingOsc.stop(now + 0.26);

    // 2) 1단 -> 10단으로 치솟는 맑은 펜타토닉 상승 음계 (C5 -> C7!)
    const scaleHz = [
      523.25, // 1단 C5
      587.33, // 2단 D5
      659.25, // 3단 E5
      783.99, // 4단 G5
      880.00, // 5단 A5
      1046.50, // 6단 C6
      1174.66, // 7단 D6
      1318.51, // 8단 E6
      1567.98, // 9단 G6
      2093.00  // 10단 C7
    ];
    const mainHz = scaleHz[stg - 1];
    this._playWarmChimeNote(mainHz, 0.048 + stg * 0.0022, 0.36 + stg * 0.025, 0, this.sfxBus, worldPos);

    // 5단 이상에서는 5도 위 반짝임 화음 동반으로 도약 쾌감 증폭
    if (stg >= 5) {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        this._playWarmChimeNote(Math.min(2637, mainHz * 1.498), 0.032, 0.42, 0.14, this.sfxBus, worldPos);
      }, 55);
    }
  }

  playJellyLand(stage = 1, worldPos = null) {
    if (!this.ensureReady()) return;
    const stg = Math.max(1, Math.min(10, Math.floor(Number(stage) || 1)));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165 + stg * 6, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.056, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playJellyMiss(worldPos = null) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(168, now + 0.16);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.048, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(lp);
    lp.connect(g);
    this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
    osc.start(now);
    osc.stop(now + 0.20);
  }

  playJellyJackpot(worldPos = null) {
    if (!this.ensureReady()) return;
    const harp = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98, 2093.00];
    harp.forEach((freq, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        this._playWarmChimeNote(freq, 0.058 - idx * 0.004, 0.74, (idx - 3) * 0.16, this.sfxBus, worldPos);
      }, idx * 62);
    });
  }

  // =========================================================================
  // [3순위 손맛] 모닥불 마시멜로 굽기 · 1~10단 연속 강화 · 타기 · 먹기 전용 효과음
  // =========================================================================
  playMarshStart(targetLevel = 1, worldPos = null) {
    if (!this.ensureReady()) return;
    const lv = Math.max(1, Math.min(10, Math.floor(Number(targetLevel) || 1)));
    const now = this.ctx.currentTime;
    // 꼬치를 불 위로 내미는 경쾌한 우드 톡
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360 + lv * 22, now);
    osc.frequency.exponentialRampToValueAtTime(480 + lv * 28, now + 0.065);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1180;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(lp);
    lp.connect(g);
    this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  // 마시멜로 굽기·강화 성공 (보물 '도로로롱' 차임과 전혀 다른 따뜻한 우드 마림바 + 캐러멜 핑, 1~10단 음정 상승!)
  playMarshSuccess(level = 1, isPerfect = false, worldPos = null) {
    if (!this.ensureReady()) return;
    const lv = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    const baseHz = 349.23 * Math.pow(1.06, lv - 1); // F4 -> 약 F5까지 단계별 상승
    const notes = isPerfect
      ? [baseHz, baseHz * 1.25, baseHz * 1.5]
      : [baseHz, baseHz * 1.25];

    notes.forEach((f, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(f * 3.0, t);
        lp.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.16);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.056 - idx * 0.006, t + 0.010);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(lp);
        lp.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, (idx - 0.5) * 0.12, worldPos);
        osc.start(t);
        osc.stop(t + 0.24);
      }, idx * 65);
    });

    // 10단 [마시멜로 신] 달성 시에만 특별한 황금 왕관 팡파르
    if (lv >= 10) {
      [587.33, 739.99, 880.00, 1174.66].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, 0.055, 0.65, (idx - 1.5) * 0.16, this.sfxBus, worldPos);
        }, 160 + idx * 80);
      });
    }
  }

  // 마시멜로 새까맣게 탔을 때: 귀여운 '푸쉬익-' 연기 소멸음 + 살짝 힘 빠지는 코믹 2음 하강
  playMarshBurn(failedLevel = 1, worldPos = null) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    // 1) 짧은 '푸쉬익-' 연기 빠지는 소리
    if (this.velvetBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.velvetBuffer;
      src.playbackRate.value = 1.22;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.24);
      bp.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(failedLevel >= 4 ? 0.068 : 0.052, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      src.connect(bp);
      bp.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
      src.start(now, Math.random() * 4.0, 0.28);
    }

    // 2) 귀엽게 힘 빠지는 코믹 2음 하강 (F4 -> Db4)
    [
      { f0: 349.23, f1: 318.0, ms: 40, dur: 0.14 },
      { f0: 277.18, f1: 238.0, ms: 175, dur: 0.22 }
    ].forEach(step => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(step.f0, t);
        osc.frequency.exponentialRampToValueAtTime(step.f1, t + step.dur);
        lp.type = 'lowpass';
        lp.frequency.value = 780;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.048, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + step.dur);
        osc.connect(lp);
        lp.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
        osc.start(t);
        osc.stop(t + step.dur + 0.02);
      }, step.ms);
    });
  }

  // 마시멜로 냠냠 먹기: 겉바속촉 2박자 '바삭! 냠~' 식감 Foley + 만족 1음
  playMarshEat(level = 1, worldPos = null) {
    if (!this.ensureReady()) return;
    const lv = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    // 2박자 아삭·폭신 식감(0ms, 190ms)
    [0, 195].forEach((ms, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        const t = this.ctx.currentTime;
        // 겉바속촉 짧은 캐러멜 크런치(35ms)
        if (this.velvetBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.velvetBuffer;
          src.playbackRate.value = idx === 0 ? 1.45 : 1.28;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = idx === 0 ? 1550 : 1250;
          bp.Q.value = 1.25;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.052, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
          src.connect(bp);
          bp.connect(g);
          this._connectToBusWithPan(g, this.sfxBus, idx === 0 ? -0.06 : 0.06, worldPos);
          src.start(t, Math.random() * 4.0, 0.08);
        }
        // 귀여운 '냠!' 볼륨 저역 톡
        const osc = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 270 : 330, t);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 390 : 490, t + 0.075);
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.linearRampToValueAtTime(0.044, t + 0.012);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
        osc.connect(g2);
        this._connectToBusWithPan(g2, this.sfxBus, 0, worldPos);
        osc.start(t);
        osc.stop(t + 0.11);
      }, ms);
    });

    // 마지막 달콤한 만족 마림바 1음
    setTimeout(() => {
      if (!this.ctx || !this.enabled || this._isBackgrounded) return;
      const sweetHz = 523.25 * Math.pow(1.045, Math.min(9, lv - 1));
      this._playWarmChimeNote(sweetHz, 0.042, 0.36, 0, this.sfxBus, worldPos);
    }, 360);
  }

  // =========================================================================
  // [3순위 손맛] NPC 시그니처 보이스 · 모찌 퀴즈 변신 · 우파 점술 공개 · 소셜 디테일
  // =========================================================================
  playNpcVoice(npcId = 'mochi', worldPos = null) {
    if (!this.ensureReady()) return;
    if (npcId === 'axolotl') {
      // 우파(분홍 우파루파 점술사): 신비로운 수정구슬 셀레스타 3음
      [659.25, 880.00, 1174.66].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, 0.036 - idx * 0.004, 0.48, (idx - 1) * 0.14, this.sfxBus, worldPos);
        }, idx * 68);
      });
      return;
    }

    if (npcId === 'coco') {
      // 코코(퀘스트 수달): 경쾌한 아기 수달 물방울 2음절 인사
      [
        { ms: 0, f0: 440, f1: 660, pan: -0.08 },
        { ms: 105, f0: 520, f1: 780, pan: 0.08 }
      ].forEach(s => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this.playOrganicBubble({
            baseFreq: s.f0,
            endMult: s.f1 / s.f0,
            duration: 0.095,
            volume: 0.048,
            pan: s.pan,
            cutoff: 1750,
            bus: this.sfxBus,
            worldPos
          });
        }, s.ms);
      });
      return;
    }

    // 모찌(상인·퀴즈 NPC): 포근한 우드 마림바 2음 인사
    [392.00, 523.25].forEach((f, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        lp.type = 'lowpass';
        lp.frequency.value = f * 2.6;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.048, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        osc.connect(lp);
        lp.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, idx === 0 ? -0.07 : 0.07, worldPos);
        osc.start(t);
        osc.stop(t + 0.21);
      }, idx * 95);
    });
  }

  // 모찌 O/X 퀴즈 결과: 정답(띵동 + 대왕 거인 웅장 상승 화음) / 오답(다정한 2음 + 꼬마 요정 반짝임)
  playQuizResult(isCorrect = true, worldPos = null) {
    if (!this.ensureReady()) return;
    if (isCorrect) {
      // 정답 띵동 + 대왕 거인 변신 묵직한 상승 화음
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, 0.052 - idx * 0.005, 0.56, (idx - 1.5) * 0.14, this.sfxBus, worldPos);
        }, idx * 80);
      });
      // 거인화 든든한 저역 포근 상승(130Hz -> 261Hz)
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(130.81, t);
        osc.frequency.exponentialRampToValueAtTime(261.63, t + 0.34);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.058, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(g);
        this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
        osc.start(t);
        osc.stop(t + 0.45);
      }, 150);
    } else {
      // 오답 아차상 다정한 2음 + 꼬마 요정 뾰롱뾰롱 변신 차임
      [440.00, 349.23].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, 0.042, 0.34, (idx - 0.5) * 0.12, this.sfxBus, worldPos);
        }, idx * 120);
      });
      [1174.66, 1396.91, 1760.00].forEach((freq, idx) => {
        setTimeout(() => {
          if (!this.ctx || !this.enabled || this._isBackgrounded) return;
          this._playWarmChimeNote(freq, 0.032 - idx * 0.004, 0.32, (idx - 1) * 0.16, this.sfxBus, worldPos);
        }, 260 + idx * 62);
      });
    }
  }

  // 우파 점술사 바다 궁합·전생 카드 공개: 종이 카드 뒤집기 + 수정구슬 신비 화음
  playFortuneReveal(score = 80) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    // 1) 카드가 사각- 뒤집히는 부드러운 종이 스침음
    if (this.velvetBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.velvetBuffer;
      src.playbackRate.value = 1.25;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.frequency.linearRampToValueAtTime(1450, now + 0.15);
      bp.Q.value = 0.85;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.054, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(now, Math.random() * 4.0, 0.19);
    }

    // 2) 궁합 점수에 따른 수정구슬 신비 코드 (90%+ 환상 메이저9 화음 / 일반 신비 화음)
    const chord = Number(score) >= 90
      ? [523.25, 659.25, 783.99, 987.77, 1174.66]
      : [440.00, 554.37, 659.25, 880.00];
    chord.forEach((freq, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        this._playWarmChimeNote(freq, 0.044 - idx * 0.004, 0.68, (idx - (chord.length - 1) * 0.5) * 0.14, this.sfxBus);
      }, 95 + idx * 78);
    });
  }

  // 다른 다이버의 실시간 채팅 도착 시 아주 가볍고 투명한 초소형 물방울 톡 (연속 채팅 스팸 방어 쿨다운 포함)
  playChatReceive(worldPos = null) {
    if (!this.ctx || !this.enabled || this.userMuted || this._isBackgrounded || this.isLoadingScreenMode) return;
    const nowMs = Date.now();
    if (nowMs - (this._lastChatSfxAt || 0) < 380) return;
    this._lastChatSfxAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 660 + Math.random() * 70;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.058);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.010);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
    osc.connect(g);
    this._connectToBusWithPan(g, this.sfxBus, 0, worldPos);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  // 조개편지 열기·쓰기 시 조개껍데기 달그락 클릭 + 편지지 펼치는 부드러운 종이 사각거림
  playShellLetterOpen(isWrite = false) {
    if (!this.ensureReady()) return;
    const now = this.ctx.currentTime;
    // 1) 조개껍데기 달그락 2회 셸 클릭
    const shellFreqs = isWrite ? [520, 660] : [640, 500];
    shellFreqs.forEach((f, idx) => {
      const t0 = now + idx * 0.048;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.28, t0 + 0.042);
      lp.type = 'lowpass';
      lp.frequency.value = 1480;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.042 - idx * 0.008, t0 + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.062);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + 0.075);
    });

    // 2) 편지지 펼치는 부드러운 종이 사각거림
    if (this.velvetBuffer) {
      const t1 = now + 0.055;
      const src = this.ctx.createBufferSource();
      src.buffer = this.velvetBuffer;
      src.playbackRate.value = isWrite ? 1.18 : 1.08;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(840, t1);
      bp.frequency.linearRampToValueAtTime(1180, t1 + 0.16);
      bp.Q.value = 0.80;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t1);
      g.gain.linearRampToValueAtTime(0.046, t1 + 0.040);
      g.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.19);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t1, Math.random() * 4.0, 0.21);
    }
  }

  // =========================================================================
  // 오션뷰 라운지 물수제비 전용 공용 오디오 자산 디코더
  // =========================================================================
  _loadDecodedAudioAsset({ bufKey, rawKey, loadKey, triedKey, assetUrl }) {
    if (this[bufKey]) {
      return Promise.resolve(this[bufKey]);
    }
    if (this[loadKey]) {
      return this[loadKey];
    }

    const loadTask = (async () => {
      try {
        if (!this[rawKey] && !this[triedKey] && typeof fetch === 'function') {
          this[triedKey] = true;
          const res = await fetch(assetUrl);
          if (!res.ok) return null;
          this[rawKey] = await res.arrayBuffer();
        }
        if (!this[rawKey] || !this.ctx || this.ctx.state === 'closed') {
          return null;
        }
        const rawCopy = this[rawKey].slice(0);
        const decoded = await new Promise((resolve, reject) => {
          try {
            const p = this.ctx.decodeAudioData(
              rawCopy,
              buf => resolve(buf),
              err => reject(err)
            );
            if (p && typeof p.then === 'function') {
              p.then(resolve).catch(reject);
            }
          } catch (err) {
            reject(err);
          }
        });
        if (!decoded || !this.ctx || this.ctx.state === 'closed') return null;
        this[bufKey] = decoded;
        return this[bufKey];
      } catch (e) {
        return null;
      } finally {
        this[loadKey] = null;
      }
    })();

    this[loadKey] = loadTask;
    return loadTask;
  }

  _ensureStoneSkipBuffer(kind, assetUrl) {
    const isEnd = kind === 'end';
    return this._loadDecodedAudioAsset({
      bufKey: isEnd ? 'stoneSkipEndBuffer' : 'stoneSkipHitBuffer',
      rawKey: isEnd ? '_stoneSkipEndRaw' : '_stoneSkipHitRaw',
      loadKey: isEnd ? '_stoneSkipEndLoading' : '_stoneSkipHitLoading',
      triedKey: isEnd ? '_stoneSkipEndTriedFetch' : '_stoneSkipHitTriedFetch',
      assetUrl
    });
  }

  _ensureStoneSkipBuffers() {
    this._ensureStoneSkipBuffer('hit', 'assets/stone_skip_hit.m4a?v=587');
    this._ensureStoneSkipBuffer('end', 'assets/stone_skip_end.m4a?v=600');
  }

  // 심해 해파리꽃 개화 사운드 비활성화 (무음 유지)
  _ensureAbyssJellyBloomBuffer() {
    return Promise.resolve(null);
  }

  // 1~8연타는 C5 -> E6 오음계를 차곡차곡 오르고, 9연타 이상의 고연타는 상단 맑은 음역(G5 ~ G6)을 순환해 귀 시림 방지
  _getStoneSkipRateForCombo(combo) {
    const c = Math.max(1, Math.floor(Number(combo) || 1));
    const baseLadder = [
      1.00000, // 1연타 C5
      1.12246, // 2연타 D5
      1.25992, // 3연타 E5
      1.49831, // 4연타 G5
      1.68179, // 5연타 A5
      2.00000, // 6연타 C6
      2.24492, // 7연타 D6
      2.51984  // 8연타 E6
    ];
    if (c <= baseLadder.length) {
      return baseLadder[c - 1];
    }
    const highCycle = [
      2.99661, // G6
      1.49831, // G5
      1.68179, // A5
      2.00000, // C6
      2.24492, // D6
      2.51984  // E6
    ];
    return highCycle[(c - baseLadder.length - 1) % highCycle.length];
  }

  _playSingleStoneSkipXylo(rate, gainVal, delaySec = 0, pan = 0) {
    if (!this.ctx || !this.enabled || this.userMuted || this._isBackgrounded || !this.sfxBus) return;
    const t0 = this.ctx.currentTime + Math.max(0, delaySec);
    if (this.stoneSkipHitBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.stoneSkipHitBuffer;
      src.playbackRate.setValueAtTime(rate, t0);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainVal, t0);
      if (rate > 2.4) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5200, t0);
        src.connect(lp);
        lp.connect(g);
      } else {
        src.connect(g);
      }
      this._connectToBusWithPan(g, this.sfxBus, pan);
      src.start(t0);
      return;
    }
    this._ensureStoneSkipBuffers();
    setTimeout(() => {
      if (!this.ctx || !this.enabled || this._isBackgrounded) return;
      this._playWarmChimeNote(523.25 * rate, gainVal * 0.22, 0.34, pan, this.sfxBus);
    }, Math.round(delaySec * 1000));
  }

  // 물수제비 첫 투척 준비음: 잔잔하고 가벼운 우드 터치 (G4)
  playStoneSkipThrow(pan = 0) {
    if (!this.ensureReady()) return;
    this._ensureStoneSkipBuffers();
    this._playSingleStoneSkipXylo(0.74915, 0.14, 0, pan);
  }

  // 물수제비 수면 튕김 성공: 맑은 우드 실로폰 오음계 상승 (퍼펙트 시 2연속 '토-동↗!')
  playStoneSkipBounce(combo = 1, isPerfect = false, pan = 0) {
    if (!this.ensureReady()) return;
    const c = Math.max(1, Math.floor(Number(combo) || 1));
    const safePan = Math.max(-0.25, Math.min(0.25, Number(pan) || 0));
    if (isPerfect && c >= 2) {
      const r1 = this._getStoneSkipRateForCombo(c - 1);
      const r2 = this._getStoneSkipRateForCombo(c);
      this._playSingleStoneSkipXylo(r1, 0.21, 0, safePan - 0.04);
      this._playSingleStoneSkipXylo(r2, 0.25, 0.068, safePan + 0.04);
    } else {
      const r = this._getStoneSkipRateForCombo(c);
      this._playSingleStoneSkipXylo(r, 0.24, 0, safePan);
    }
  }

  // 물수제비 라운드 종료(타이밍 놓침/입수 실패): 연타 수와 무관하게 짧은 뮤트 나무 2타 실패음('뚁-툭↘') 재생
  playStoneSkipFinish(finalCombo = 0, pan = 0) {
    if (!this.ensureReady()) return;
    const safePan = Math.max(-0.25, Math.min(0.25, Number(pan) || 0));

    if (this.stoneSkipEndBuffer) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.stoneSkipEndBuffer;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.25, now);
      src.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, safePan);
      src.start(now);
      return;
    }

    this._ensureStoneSkipBuffers();
    [311.13, 261.63].forEach((freq, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.enabled || this._isBackgrounded) return;
        this._playWarmChimeNote(freq, 0.044, 0.16, safePan + (idx === 0 ? -0.03 : 0.03), this.sfxBus);
      }, idx * 82);
    });
  }

  // 심해 해파리꽃 산호수 개화 사운드 비활성화 (무음 시각 연출만 유지)
  playAbyssJellyBloom() {}

  _ensureRideSplashBuffer(kind, assetUrl) {
    const isLand = kind === 'land';
    return this._loadDecodedAudioAsset({
      bufKey: isLand ? 'rideSplashLandBuffer' : 'rideSplashJumpBuffer',
      rawKey: isLand ? '_rideSplashLandRaw' : '_rideSplashJumpRaw',
      loadKey: isLand ? '_rideSplashLandLoading' : '_rideSplashJumpLoading',
      triedKey: isLand ? '_rideSplashLandTriedFetch' : '_rideSplashJumpTriedFetch',
      assetUrl
    });
  }

  _ensureRideSplashBuffers() {
    this._ensureRideSplashBuffer('jump', 'assets/ride_splash_jump.m4a?v=715');
    this._ensureRideSplashBuffer('land', 'assets/ride_splash_land.m4a?v=715');
  }

  // 물고기 탑승 유영 시 본인 전용 수면 도약('jump') & 풍덩 입수('land') 실사 물첨벙 효과음
  playDiveSplash(phase = 'jump', isLocalOnly = true) {
    if (isLocalOnly === false) return;
    if (!this.ensureReady() || this.userMuted || this._isBackgrounded || this.isLoadingScreenMode) return;
    const kind = phase === 'land' ? 'land' : 'jump';
    const nowMs = Date.now();
    if (kind === 'land') {
      if (nowMs - (this._lastRideSplashLandAt || 0) < 350) return;
      this._lastRideSplashLandAt = nowMs;
    } else {
      if (nowMs - (this._lastRideSplashJumpAt || 0) < 350) return;
      this._lastRideSplashJumpAt = nowMs;
    }

    const buf = kind === 'land' ? this.rideSplashLandBuffer : this.rideSplashJumpBuffer;
    if (buf && this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(kind === 'land' ? 0.52 : 0.46, now);
      src.connect(g);
      this._connectToBusWithPan(g, this.sfxBus, 0);
      src.start(now);
      return;
    }

    this._ensureRideSplashBuffers();
    this.playSplash(kind === 'land', this.listenerPos, kind === 'land' ? 'dive' : 'emerge');
  }

  playBubble(worldPos = null) {
    this.playBubbleRing(worldPos);
  }
}

window.Game.SOUND_PRESETS = SOUND_PRESETS;
window.Game.SoundEngine = OceanSoundEngine;
