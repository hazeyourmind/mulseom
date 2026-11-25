// [v479] 모찌의 '오늘의 보따리' 일일 로테이션 상점 & 인터랙티브 가구 사운드(오르골/바다유리 풍경) 독립 모듈
(function () {
  window.Game = window.Game || {};

  const DAILY_CONSUMABLE_KEY = 'mulseom_mochi_shop_daily_v1';
  const INTERACTIVE_DECOR_IDS = [
    'shell_orgel',
    'moon_swing',
    'glow_fountain',
    'glass_windchime',
    'star_lantern_post'
  ];

  let initialized = false;
  let boundApp = null;
  let orgelLoopTimer = null;
  let orgelStepIdx = 0;
  let orgelNextTime = 0;
  let orgelAudioCtxRef = null;
  let orgelBusNode = null;
  let orgelLpNode = null;
  let orgelRevSendNode = null;
  let orgelTineClips = null;
  let orgelActiveNodes = new Set();
  let activeTab = 'lantern';
  let selectedShapeIdx = 0;
  let selectedColorIdx = 0;

  // [후보 1 · 달빛 진주 바다 왈츠] F Major · 3/4박자 · 16마디 서정적 자개 브라스 조개 오르골 악보
  const ORGEL_SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const _orgelFreqCache = Object.create(null);
  function getOrgelNoteHz(name) {
    if (_orgelFreqCache[name]) return _orgelFreqCache[name];
    const m = /^([A-G][#b]?)(\d)$/.exec(name);
    if (!m) return 880;
    const midi = (Number(m[2]) + 1) * 12 + (ORGEL_SEMI[m[1]] || 0);
    const hz = 440.0 * Math.pow(2, (midi - 69) / 12);
    _orgelFreqCache[name] = hz;
    return hz;
  }

  const W = 0.56; // 4분음표 (느긋하고 아련한 바다 왈츠 템포)
  const WE = W * 0.5;
  const SHELL_ORGEL_WALTZ_SCORE = [
    // m1 Fmaj7
    [['F5', 'C6', 'A6'], W, 0.88], [['C6'], WE, 0.54], [['G6'], WE, 0.72], [['E6', 'A6'], W, 0.80],
    // m2 Am7
    [['A5', 'E6', 'C7'], W, 0.90], [['E6'], WE, 0.54], [['A6'], WE, 0.74], [['C6', 'G6'], W, 0.78],
    // m3 Bbmaj7
    [['Bb5', 'F6', 'D7'], W, 0.92], [['F6'], WE, 0.56], [['C7'], WE, 0.76], [['A5', 'A6'], W, 0.80],
    // m4 C7sus4 -> C7
    [['C6', 'F6', 'G6'], W, 0.82], [['G5', 'E6'], W, 0.64], [['C6', 'G6'], W + 0.06, 0.72],

    // m5 Dm7
    [['D5', 'A5', 'F6'], W, 0.86], [['A5'], WE, 0.54], [['G6'], WE, 0.74], [['C6', 'A6'], W, 0.82],
    // m6 Am7
    [['A5', 'E6', 'C7'], W, 0.90], [['E6'], WE, 0.54], [['D7'], WE, 0.78], [['G6', 'C7'], W, 0.82],
    // m7 Gm7
    [['G5', 'D6', 'Bb6'], W, 0.88], [['D6', 'A6'], W, 0.78], [['F6', 'G6'], W, 0.76],
    // m8 C9sus4 -> C7 (부드러운 호흡)
    [['C5', 'G5', 'D6', 'A6'], W * 2, 0.86], [['G6'], W + 0.14, 0.72],

    // m9 Bbmaj7 (B파트 클라이맥스 별빛 개방)
    [['Bb5', 'F6', 'D7'], W, 0.92], [['F6'], WE, 0.56], [['E7'], WE, 0.80], [['D6', 'F7'], W, 0.90],
    // m10 C/Bb
    [['Bb5', 'G6', 'E7'], W, 0.90], [['G6'], WE, 0.56], [['D7'], WE, 0.78], [['E6', 'C7'], W, 0.82],
    // m11 Am7
    [['A5', 'E6', 'C7'], W, 0.88], [['E6', 'D7'], W, 0.82], [['G6', 'C7'], W, 0.78],
    // m12 Dm7
    [['D5', 'A5', 'F6', 'A6'], W * 2, 0.88], [['C6', 'F6'], W, 0.72],

    // m13 Gm7
    [['G5', 'D6', 'Bb6'], W, 0.88], [['D6'], WE, 0.54], [['C7'], WE, 0.78], [['F6', 'Bb6'], W, 0.80],
    // m14 C7
    [['C5', 'G5', 'A6'], W, 0.84], [['E6', 'G6'], W, 0.76], [['C6', 'E6'], W + 0.05, 0.72],
    // m15 Fmaj7
    [['F5', 'C6', 'A6'], W, 0.84], [['C6', 'G6'], W, 0.74], [['A5', 'F6'], W + 0.06, 0.72],
    // m16 Fadd9 별빛 코다 아르페지오 & 긴 여운
    [['F5'], WE * 0.8, 0.68], [['C6'], WE * 0.8, 0.70], [['G6'], WE * 0.8, 0.72],
    [['A6'], WE * 0.9, 0.78], [['C7'], W * 2.8, 0.84]
  ];

  function getLang() {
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

  function getKstDateKey() {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getTimeUntilKstMidnightText(langOrIsEn) {
    const kstMs = Date.now() + 9 * 60 * 60 * 1000;
    const dayMs = 24 * 60 * 60 * 1000;
    const remainSec = Math.max(60, Math.floor((dayMs - (kstMs % dayMs)) / 1000));
    const h = Math.floor(remainSec / 3600);
    const m = Math.floor((remainSec % 3600) / 60);
    const lang = langOrIsEn === true ? 'en' : (langOrIsEn === 'en' || langOrIsEn === 'ja' ? langOrIsEn : getLang());
    if (lang === 'en') return `Refreshes in ${h}h ${m}m`;
    if (lang === 'ja') return `次の包みまで ${h}時間${m}分`;
    return `다음 보따리까지 ${h}시간 ${m}분`;
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function getDailyBoughtMap() {
    try {
      const raw = localStorage.getItem(DAILY_CONSUMABLE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function markDailyBought(dateKey, slotId) {
    try {
      const map = getDailyBoughtMap();
      const next = {};
      next[dateKey] = Object.assign({}, map[dateKey] || {}, { [slotId]: true });
      localStorage.setItem(DAILY_CONSUMABLE_KEY, JSON.stringify(next));
    } catch (e) {}
  }

  function hasDailyBought(dateKey, slotId) {
    const map = getDailyBoughtMap();
    return Boolean(map && map[dateKey] && map[dateKey][slotId]);
  }

  function getAudioCtx(app) {
    const snd = app && app.sound;
    if (!snd) return null;
    if (typeof snd.ensureReady === 'function') snd.ensureReady();
    return snd.ctx || null;
  }

  function isSoundBlocked(app) {
    const snd = app && app.sound;
    if (!snd) return true;
    return Boolean(snd.userMuted || snd.isMuted || snd.enabled === false || snd._isBackgrounded || snd._isBackgroundSuspended);
  }

  function playSoftTone(app, freq, durSec, peakGain, type = 'sine', delaySec = 0) {
    const ctx = getAudioCtx(app);
    if (!ctx || ctx.state !== 'running') return;
    if (isSoundBlocked(app)) return;
    try {
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2.0, t0);

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.18, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peakGain), t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);

      osc.connect(gain);
      harmonic.connect(hGain);
      hGain.connect(gain);
      const dest = (app.sound && (app.sound.sfxBus || app.sound.masterPreBus || app.sound.masterGain)) || ctx.destination;
      gain.connect(dest);

      osc.start(t0);
      harmonic.start(t0);
      osc.stop(t0 + durSec + 0.04);
      harmonic.stop(t0 + durSec + 0.04);
    } catch (e) {}
  }

  // 실제 스위스 강철 빗살 음판 + 브라스 핀 클릭 + 자개 원목 공명통 물리 모델링 클립 생성기
  function ensureShellOrgelNodes(app) {
    const snd = app && app.sound;
    const ctx = getAudioCtx(app);
    if (!snd || !ctx || ctx.state === 'closed') return null;

    if (orgelAudioCtxRef === ctx && orgelBusNode && orgelTineClips) {
      return { ctx, snd };
    }

    orgelAudioCtxRef = ctx;
    orgelActiveNodes.clear();

    orgelBusNode = ctx.createGain();
    orgelBusNode.gain.value = 0.13;

    orgelLpNode = ctx.createBiquadFilter();
    orgelLpNode.type = 'lowpass';
    orgelLpNode.frequency.value = 4800;
    orgelLpNode.Q.value = 0.38;

    orgelBusNode.connect(orgelLpNode);
    const mainDest = snd.masterPreBus || snd.masterGain || ctx.destination;
    orgelLpNode.connect(mainDest);

    if (snd.meditationReverbInput) {
      orgelRevSendNode = ctx.createGain();
      orgelRevSendNode.gain.value = 0.30;
      orgelLpNode.connect(orgelRevSendNode);
      orgelRevSendNode.connect(snd.meditationReverbInput);
    } else {
      orgelRevSendNode = null;
    }

    // 음판 3음역 버퍼 생성 (공용 캐시 활용으로 iOS 복귀 시에도 0.3ms 만에 즉시 복구)
    const sr = ctx.sampleRate;
    const twoPi = 2 * Math.PI;
    const specs = [
      { key: 'low',  baseFreq: 783.99,  tau: 1.05, durSec: 2.9, seed: 13 },
      { key: 'mid',  baseFreq: 1318.51, tau: 0.68, durSec: 2.2, seed: 29 },
      { key: 'high', baseFreq: 2093.00, tau: 0.34, durSec: 1.3, seed: 47 }
    ];
    const clips = {};
    specs.forEach(spec => {
      const cacheKey = `shell_orgel_tine|${sr}|${spec.key}`;
      let buf = (typeof snd._getCachedAudioBuffer === 'function') ? snd._getCachedAudioBuffer(cacheKey) : null;
      if (!buf) {
        const len = Math.floor(sr * spec.durSec);
        buf = ctx.createBuffer(2, len, sr);
        const chL = buf.getChannelData(0);
        const chR = buf.getChannelData(1);
        const logPos = Math.max(0, Math.min(1, (Math.log2(spec.baseFreq) - Math.log2(523)) / (Math.log2(2793) - Math.log2(523))));
        const hScale = Math.max(0.26, 1.0 - logPos * 0.52);

        const partials = [
          { mult: 1.0000, amp: 1.00, tau: spec.tau },
          { mult: 1.0014, amp: 0.21, tau: spec.tau * 0.94 },
          { mult: 2.0000, amp: 0.026 * hScale, tau: spec.tau * 0.44 },
          { mult: 2.7560, amp: 0.038 * hScale, tau: spec.tau * 0.19 },
          { mult: 4.7200, amp: 0.014 * hScale, tau: spec.tau * 0.08 },
          { mult: 5.4040, amp: 0.016 * hScale, tau: spec.tau * 0.06 }
        ];
        const atkN = Math.max(8, Math.floor(0.0024 * sr));
        partials.forEach((p, idx) => {
          const f = spec.baseFreq * p.mult;
          if (f >= sr * 0.44) return;
          const w = (twoPi * f) / sr;
          const cs = Math.cos(w);
          const ss = Math.sin(w);
          let cL = 1.0, sL = 0.0;
          const phR = idx === 0 ? 0.045 : 0.13 * idx;
          let cR = Math.cos(phR), sR = Math.sin(phR);
          const dec = Math.exp(-1.0 / (sr * p.tau));
          let env = p.amp;
          for (let i = 0; i < len; i++) {
            const e = env * (i < atkN ? i / atkN : 1.0);
            chL[i] += sL * e;
            chR[i] += sR * e;
            env *= dec;
            const nL = cL * cs - sL * ss; sL = sL * cs + cL * ss; cL = nL;
            const nR = cR * cs - sR * ss; sR = sR * cs + cR * ss; cR = nR;
            if (env < 1e-5 && i > atkN) break;
          }
        });

        // 브라스 핀 클릭(0~3.5ms) + 자개·티크 공명통 바디 울림(430Hz/790Hz)
        let rng = (0x85ebca6b ^ (spec.seed * 7919)) >>> 0;
        const clickLen = Math.min(len, Math.floor(0.017 * sr));
        const wB1 = (twoPi * 430.0) / sr;
        const wB2 = (twoPi * 790.0) / sr;
        const wPin = (twoPi * (3350.0 + (spec.seed % 5) * 260.0)) / sr;
        for (let i = 0; i < clickLen; i++) {
          const t = i / sr;
          rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
          const wn = ((rng >>> 0) / 2147483648.0) - 1.0;
          const pinEnv = Math.exp(-t / 0.0013) * (1.0 - Math.exp(-t / 0.00022));
          const boxEnv = Math.exp(-t / 0.0052) * (1.0 - Math.exp(-t / 0.0007));
          const imp = pinEnv * (wn * 0.32 + Math.sin(wPin * i) * 0.68) * 0.042 +
                      boxEnv * (Math.sin(wB1 * i) * 0.65 + Math.sin(wB2 * i) * 0.35) * 0.038;
          chL[i] += imp;
          chR[i] += imp * 0.94;
        }
        const tailN = Math.min(len, Math.floor(0.040 * sr));
        for (let k = 0; k < tailN; k++) {
          const w = 0.5 * (1.0 + Math.cos((Math.PI * k) / tailN));
          const idx = len - tailN + k;
          chL[idx] *= w;
          chR[idx] *= w;
        }
        if (typeof snd._saveCachedAudioBuffer === 'function') {
          buf = snd._saveCachedAudioBuffer(cacheKey, buf);
        }
      }
      clips[spec.key] = { buf, baseFreq: spec.baseFreq };
    });
    orgelTineClips = clips;
    return { ctx, snd };
  }

  function triggerShellOrgelNote(app, noteName, playAtTime, velocity, chordIdx, spatialPan) {
    const ready = ensureShellOrgelNodes(app);
    if (!ready || !orgelTineClips || !orgelBusNode) return;
    const { ctx } = ready;
    if (ctx.state !== 'running') return;

    const hz = getOrgelNoteHz(noteName);
    const entry = hz < 1020 ? orgelTineClips.low : (hz < 1680 ? orgelTineClips.mid : orgelTineClips.high);
    if (!entry || !entry.buf) return;

    const rate = Math.max(0.5, Math.min(2.0, hz / entry.baseFreq));
    const humanJitter = (Math.random() - 0.5) * 0.007;
    const t0 = Math.max(ctx.currentTime, playAtTime + chordIdx * 0.022 + humanJitter);
    const notePan = ((Math.log2(hz) - Math.log2(1244)) / 1.45) * 0.24;
    const finalPan = Math.max(-0.62, Math.min(0.62, notePan + (spatialPan || 0)));

    const src = ctx.createBufferSource();
    src.buffer = entry.buf;
    src.playbackRate.setValueAtTime(rate, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.05, Math.min(1.0, velocity)) * 0.15, t0);

    src.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = finalPan;
      g.connect(p);
      p.connect(orgelBusNode);
    } else {
      g.connect(orgelBusNode);
    }
    orgelActiveNodes.add(src);
    src.onended = () => {
      orgelActiveNodes.delete(src);
      try { src.disconnect(); } catch (e) {}
    };
    src.start(t0);
  }

  // 자개 뚜껑이 부드럽게 열리고 닫히는 작은 셸 클릭음
  function playShellOrgelLidClick(app, opening = true) {
    const ctx = getAudioCtx(app);
    if (!ctx || ctx.state !== 'running' || isSoundBlocked(app)) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(opening ? 580 : 480, t0);
      osc.frequency.exponentialRampToValueAtTime(opening ? 860 : 340, t0 + 0.048);
      lp.type = 'lowpass';
      lp.frequency.value = 1650;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.014, t0 + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);
      osc.connect(lp);
      lp.connect(g);
      const dest = (app.sound && (app.sound.sfxBus || app.sound.masterPreBus || app.sound.masterGain)) || ctx.destination;
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    } catch (e) {}
  }

  function stopOrgelMelody() {
    if (orgelLoopTimer) {
      clearTimeout(orgelLoopTimer);
      clearInterval(orgelLoopTimer);
      orgelLoopTimer = null;
    }
    if (orgelBusNode && orgelAudioCtxRef && orgelAudioCtxRef.state === 'running') {
      try {
        const now = orgelAudioCtxRef.currentTime;
        orgelBusNode.gain.cancelScheduledValues(now);
        orgelBusNode.gain.setValueAtTime(Math.max(0.0001, orgelBusNode.gain.value || 0.0001), now);
        orgelBusNode.gain.linearRampToValueAtTime(0.0001, now + 0.18);
      } catch (e) {}
    }
    const nodesToStop = Array.from(orgelActiveNodes);
    orgelActiveNodes.clear();
    setTimeout(() => {
      nodesToStop.forEach(src => {
        try { src.stop(0); } catch (e) {}
        try { src.disconnect(); } catch (e) {}
      });
    }, 200);
  }

  function startOrgelMelody(app) {
    stopOrgelMelody();
    const targetApp = app || boundApp;
    if (!targetApp) return;
    orgelStepIdx = 0;

    const ready = ensureShellOrgelNodes(targetApp);
    if (!ready) return;
    playShellOrgelLidClick(targetApp, true);

    const { ctx } = ready;
    orgelNextTime = ctx.currentTime + 0.14;

    const tick = () => {
      orgelLoopTimer = null;
      if (!targetApp || targetApp.activeSpace !== 'my_sanctuary') {
        stopOrgelMelody();
        return;
      }
      const list = (targetApp.world && Array.isArray(targetApp.world.placedSanctuaryDecors))
        ? targetApp.world.placedSanctuaryDecors
        : [];
      const openOrgel = list.find(it => it && it.kindId === 'shell_orgel' && it._orgelOpen);
      if (!openOrgel) {
        stopOrgelMelody();
        return;
      }

      if (isSoundBlocked(targetApp)) {
        orgelLoopTimer = setTimeout(tick, 350);
        return;
      }

      const curReady = ensureShellOrgelNodes(targetApp);
      if (!curReady || curReady.ctx.state !== 'running') {
        orgelLoopTimer = setTimeout(tick, 220);
        return;
      }

      const curCtx = curReady.ctx;
      const snd = curReady.snd;
      const now = curCtx.currentTime;

      // 조개 오르골 위치와 플레이어 거리에 따른 부드러운 공간 감쇠 & 카메라 기준 스테레오 패닝
      let atten = 1.0;
      let spatialPan = 0;
      if (targetApp.playerPos && Number.isFinite(openOrgel.x) && Number.isFinite(openOrgel.z)) {
        const dist = Math.hypot(openOrgel.x - targetApp.playerPos.x, openOrgel.z - targetApp.playerPos.z);
        if (dist > 4.5) {
          const norm = Math.max(0, Math.min(1, (dist - 4.5) / 14.0));
          atten = 0.42 + 0.58 * (0.5 * (1 + Math.cos(Math.PI * norm)));
        }
        if (typeof snd._computeCameraPan === 'function') {
          spatialPan = snd._computeCameraPan({ x: openOrgel.x, y: openOrgel.y || 0.5, z: openOrgel.z }, 0.34, 4.5);
        }
      }
      if (orgelBusNode) {
        const targetGain = 0.13 * atten;
        try {
          orgelBusNode.gain.cancelScheduledValues(now);
          orgelBusNode.gain.setTargetAtTime(targetGain, now, 0.12);
        } catch (e) {
          orgelBusNode.gain.value = targetGain;
        }
      }

      if (orgelNextTime < now - 0.18 || orgelNextTime > now + 3.0) {
        orgelNextTime = now + 0.05;
      }

      const lookAheadSec = 0.24;
      while (orgelNextTime < now + lookAheadSec) {
        const step = SHELL_ORGEL_WALTZ_SCORE[orgelStepIdx % SHELL_ORGEL_WALTZ_SCORE.length];
        if (step) {
          const [notes, dur, vel] = step;
          for (let j = 0; j < notes.length; j++) {
            triggerShellOrgelNote(targetApp, notes[j], orgelNextTime, vel, j, spatialPan);
          }
          orgelNextTime += dur;
        } else {
          orgelNextTime += W;
        }
        orgelStepIdx = (orgelStepIdx + 1) % SHELL_ORGEL_WALTZ_SCORE.length;
      }

      orgelLoopTimer = setTimeout(tick, 75);
    };

    tick();
  }

  function playWindchimeSound(app) {
    const notes = [1046.5, 1318.5, 1567.98, 1760.0, 2093.0];
    notes.forEach((hz, idx) => {
      const jitter = idx * 0.095 + Math.random() * 0.03;
      playSoftTone(app || boundApp, hz, 1.25, 0.055, 'sine', jitter);
    });
  }

  function playFountainSparkleSound(app) {
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    notes.forEach((hz, idx) => {
      playSoftTone(app || boundApp, hz, 0.72, 0.052, 'triangle', idx * 0.065);
    });
  }

  function playLanternSwitchSound(app) {
    playSoftTone(app || boundApp, 659.25, 0.35, 0.05, 'sine', 0);
    playSoftTone(app || boundApp, 987.77, 0.45, 0.045, 'sine', 0.06);
  }

  function getBundleSvgThumb(kind) {
    const svg = kind === 'lucky_pouch'
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="16" fill="#132d48"/><circle cx="40" cy="40" r="28" fill="#1e4266" opacity="0.72"/><path d="M26 30 Q40 24 54 30 L50 38 L30 38 Z" fill="#f3cf7a"/><path d="M22 50 C22 39 28 34 40 34 C52 34 58 39 58 50 C58 61 50 66 40 66 C30 66 22 61 22 50 Z" fill="#f8e6b8" stroke="#d8b470" stroke-width="2"/><rect x="29" y="34" width="22" height="5" rx="2.5" fill="#e5a93c"/><path d="M40 43 L42.8 49.2 L49 52 L42.8 54.8 L40 61 L37.2 54.8 L31 52 L37.2 49.2 Z" fill="#fffbeb" stroke="#e5a93c" stroke-width="1.2"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="16" fill="#132d48"/><circle cx="40" cy="42" r="28" fill="#1e4266" opacity="0.72"/><path d="M18 44 Q40 68 62 44 Q40 50 18 44 Z" fill="#f6b09e" stroke="#e08976" stroke-width="1.8"/><ellipse cx="40" cy="44" rx="22" ry="7" fill="#fde2d8" stroke="#e08976" stroke-width="1.5"/><circle cx="31" cy="41" r="4.5" fill="#ffd166"/><circle cx="40" cy="39" r="5" fill="#ff9f68"/><circle cx="49" cy="42" r="4.4" fill="#ffe08a"/><circle cx="36" cy="45" r="3.8" fill="#f48fb1"/><circle cx="45" cy="45" r="3.8" fill="#7de08e"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function buildTodayOfferList(app) {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const dateKey = getKstDateKey();
    const seed = hashSeed('mochi_shop_v479_' + dateKey);
    const decorCatalog = (window.Game && Array.isArray(window.Game.SANCTUARY_DECOR_CATALOG))
      ? window.Game.SANCTUARY_DECOR_CATALOG
      : [];
    const craftCatalog = (window.Game && Array.isArray(window.Game.TREASURE_CRAFT_ITEMS))
      ? window.Game.TREASURE_CRAFT_ITEMS
      : [];
    const unlocked = (app && Array.isArray(app.unlockedCraftIds)) ? app.unlockedCraftIds : [];

    // 1~2번 슬롯: 인터랙티브 신규 가구 5종 중 매일 2종 결정적 로테이션
    const idxA = seed % INTERACTIVE_DECOR_IDS.length;
    const idxB = (idxA + 1 + ((seed >>> 5) % (INTERACTIVE_DECOR_IDS.length - 1))) % INTERACTIVE_DECOR_IDS.length;
    const pickedInteractiveIds = [INTERACTIVE_DECOR_IDS[idxA], INTERACTIVE_DECOR_IDS[idxB]];

    const offers = [];
    pickedInteractiveIds.forEach((decorId) => {
      const def = decorCatalog.find(d => d && d.id === decorId);
      if (!def) return;
      const baseCost = (def.cost && def.cost.starsand) ? def.cost.starsand : 40;
      const owned = Boolean(def.unlockId && unlocked.includes(def.unlockId));
      offers.push({
        slotType: 'interactive_decor',
        key: def.id,
        unlockId: def.unlockId,
        decorId: def.id,
        badge: isEn ? 'Interactive Decor' : (isJa ? '体験デコ家具' : '인터랙티브 가구'),
        title: def.label,
        desc: def.desc || '',
        thumbUrl: (window.Game && typeof window.Game.getSanctuaryDecorThumbUrl === 'function')
          ? window.Game.getSanctuaryDecorThumbUrl(def.id, { cacheOnly: true })
          : '',
        price: baseCost,
        origPrice: baseCost,
        owned
      });
    });

    // 3번 슬롯: 기존 희귀 의상·튜브·가구 중 미보유 1종 오늘의 20% 반짝 특가!
    const discountPool = [];
    craftCatalog.forEach(it => {
      if (!it || !it.id || unlocked.includes(it.id)) return;
      const base = (it.cost && it.cost.starsand) ? it.cost.starsand : 18;
      discountPool.push({
        kind: 'craft',
        id: it.id,
        slot: it.slot,
        label: it.label,
        desc: it.desc || '',
        baseCost: base
      });
    });
    decorCatalog.forEach(d => {
      if (!d || !d.rare || !d.unlockId || d.mochiShopOnly || d.inviteOnly || unlocked.includes(d.unlockId)) return;
      const base = (d.cost && d.cost.starsand) ? d.cost.starsand : 20;
      discountPool.push({
        kind: 'decor',
        id: d.id,
        unlockId: d.unlockId,
        label: d.label,
        desc: d.desc || '',
        baseCost: base
      });
    });

    if (discountPool.length > 0) {
      const pick = discountPool[(seed >>> 10) % discountPool.length];
      const salePrice = Math.max(8, Math.round(pick.baseCost * 0.8));
      offers.push({
        slotType: pick.kind === 'decor' ? 'sale_decor' : 'sale_craft',
        key: pick.id,
        unlockId: pick.kind === 'decor' ? pick.unlockId : pick.id,
        decorId: pick.kind === 'decor' ? pick.id : null,
        craftSlot: pick.slot || null,
        badge: isEn ? 'Today 20% OFF' : (isJa ? '本日20%セール' : '오늘 20% 특가'),
        title: pick.label,
        desc: pick.desc,
        thumbUrl: pick.kind === 'decor' && window.Game && typeof window.Game.getSanctuaryDecorThumbUrl === 'function'
          ? window.Game.getSanctuaryDecorThumbUrl(pick.id, { cacheOnly: true })
          : (pick.kind === 'craft' && window.Game && typeof window.Game.getWardrobeItemThumbUrl === 'function'
            ? window.Game.getWardrobeItemThumbUrl(pick.slot, pick.id)
            : ''),
        emoji: '',
        price: salePrice,
        origPrice: pick.baseCost,
        owned: false
      });
    } else {
      // 모든 기존 희귀 품목을 보유했다면 남은 인터랙티브 가구 중 1종 추가 진열
      const remainingInteractive = INTERACTIVE_DECOR_IDS.filter(id => !pickedInteractiveIds.includes(id));
      const bonusId = remainingInteractive[(seed >>> 10) % remainingInteractive.length] || INTERACTIVE_DECOR_IDS[0];
      const bDef = decorCatalog.find(d => d && d.id === bonusId);
      if (bDef) {
        const baseCost = (bDef.cost && bDef.cost.starsand) ? bDef.cost.starsand : 40;
        const owned = Boolean(bDef.unlockId && unlocked.includes(bDef.unlockId));
        offers.push({
          slotType: 'interactive_decor',
          key: bDef.id,
          unlockId: bDef.unlockId,
          decorId: bDef.id,
          badge: isEn ? 'Bonus Pick' : (isJa ? 'ボーナス展示' : '보너스 진열'),
          title: bDef.label,
          desc: bDef.desc || '',
          thumbUrl: (window.Game && typeof window.Game.getSanctuaryDecorThumbUrl === 'function')
            ? window.Game.getSanctuaryDecorThumbUrl(bDef.id, { cacheOnly: true })
            : '',
          price: baseCost,
          origPrice: baseCost,
          owned
        });
      }
    }

    return { dateKey, offers };
  }

  function closeModal() {
    const modal = document.getElementById('mochi-shop-modal');
    if (modal) modal.classList.add('hidden');
    if (window.Game && window.Game.WishLantern && typeof window.Game.WishLantern.stopPreview === 'function') {
      window.Game.WishLantern.stopPreview();
    }
  }

  function handleBuyOffer(app, offer, dateKey) {
    if (!app || !offer || offer.owned) return;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const costObj = { seaglass: 0, pearl: 0, starsand: offer.price };
    if (typeof app._spendCost !== 'function' || !app._spendCost(costObj)) {
      flashBalanceShort();
      if (app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }
      if (typeof app.showToast === 'function') {
        app.showToast(
          '',
          isEn ? 'Not enough Starsand yet' : (isJa ? '星の砂がもう少し必要です' : '별모래가 조금 더 필요해요'),
          isEn
            ? 'Collect Starsand from Coco, quizzes, campfire, or sea treasures.'
            : (isJa ? 'ココのお使い・モチのクイズ・焚き火・海の宝物で星の砂を集めてみましょう。' : '코코 심부름·모찌 퀴즈·마시멜로·바다 보물로 별모래를 모아보세요.')
        );
      }
      return;
    }

    if (offer.slotType === 'interactive_decor' || offer.slotType === 'sale_decor') {
      if (offer.unlockId && Array.isArray(app.unlockedCraftIds) && !app.unlockedCraftIds.includes(offer.unlockId)) {
        app.unlockedCraftIds.push(offer.unlockId);
      }
      if (offer.decorId) {
        app.selectedSanctuaryDecorId = offer.decorId;
      }
      if (typeof app._renderSanctuaryDecorItems === 'function') app._renderSanctuaryDecorItems();
      if (typeof app._syncTreasureHudUI === 'function') app._syncTreasureHudUI();
      if (typeof app._saveUserProfile === 'function') app._saveUserProfile(true);
      if (app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playTreasureChime === 'function') app.sound.playTreasureChime(app.playerPos);
      }
      if (typeof app.showToast === 'function') {
        app.showToast(
          '',
          isEn ? `Unlocked ${offer.title}!` : (isJa ? `${offer.title}を購入しました！` : `${offer.title} 구매 완료!`),
          isEn
            ? 'Open [Decorate] on your private beach to place and play with it.'
            : (isJa ? 'プライベートビーチの［飾る］ですぐ砂浜に置いて遊んでみましょう！' : '개인 해변 [꾸미기]에서 바로 모래톱에 놓고 놀아보세요!')
        );
      }
    } else if (offer.slotType === 'sale_craft') {
      if (offer.unlockId && Array.isArray(app.unlockedCraftIds) && !app.unlockedCraftIds.includes(offer.unlockId)) {
        app.unlockedCraftIds.push(offer.unlockId);
      }
      if (typeof app._refreshWardrobeLocks === 'function') app._refreshWardrobeLocks();
      if (typeof app._syncTreasureHudUI === 'function') app._syncTreasureHudUI();
      if (typeof app._saveUserProfile === 'function') app._saveUserProfile(true);
      if (app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playTreasureChime === 'function') app.sound.playTreasureChime(app.playerPos);
      }
      if (typeof app.showToast === 'function') {
        app.showToast(
          '',
          isEn ? `Unlocked ${offer.title}!` : (isJa ? `${offer.title}をセール解放しました！` : `${offer.title} 특가 해금 완료!`),
          isEn
            ? 'You can equip it anytime in [Style].'
            : (isJa ? '右側の［着せ替え］クローゼットでいつでも着用できます！' : '우측 [꾸미기] 옷장에서 언제든 착용할 수 있어요!')
        );
      }
    }

    renderShopModal(app);
  }

  function switchTab(tab) {
    activeTab = tab === 'bundle' ? 'bundle' : 'lantern';
    const tabLantern = document.getElementById('mshop-tab-lantern');
    const tabBundle = document.getElementById('mshop-tab-bundle');
    const paneLantern = document.getElementById('mshop-pane-lantern');
    const paneBundle = document.getElementById('mshop-pane-bundle');
    if (tabLantern) {
      tabLantern.classList.toggle('active', activeTab === 'lantern');
      tabLantern.setAttribute('aria-selected', activeTab === 'lantern' ? 'true' : 'false');
    }
    if (tabBundle) {
      tabBundle.classList.toggle('active', activeTab === 'bundle');
      tabBundle.setAttribute('aria-selected', activeTab === 'bundle' ? 'true' : 'false');
    }
    if (paneLantern) paneLantern.classList.toggle('hidden', activeTab !== 'lantern');
    if (paneBundle) paneBundle.classList.toggle('hidden', activeTab !== 'bundle');
    if (activeTab !== 'lantern' && window.Game && window.Game.WishLantern && typeof window.Game.WishLantern.stopPreview === 'function') {
      window.Game.WishLantern.stopPreview();
    }
  }

  function syncPreviewWishTag(app) {
    const tagEl = document.getElementById('mshop-preview-wish-tag');
    if (!tagEl) return;
    const inputEl = document.getElementById('mshop-wish-input');
    const raw = inputEl ? String(inputEl.value || '').trim().slice(0, 18) : '';
    tagEl.textContent = raw;
  }

  function flashBalanceShort() {
    const balEl = document.getElementById('mochi-shop-balance');
    if (!balEl) return;
    balEl.classList.remove('is-short-flash');
    void balEl.offsetWidth;
    balEl.classList.add('is-short-flash');
    clearTimeout(balEl._shortTimer);
    balEl._shortTimer = setTimeout(() => {
      balEl.classList.remove('is-short-flash');
    }, 750);
  }

  function showLanternNotice(message, isError = false, shake = false) {
    const noticeEl = document.getElementById('mshop-lantern-notice');
    if (!noticeEl) return;
    if (!message) {
      noticeEl.textContent = '';
      noticeEl.classList.add('hidden');
      noticeEl.classList.remove('is-error', 'is-shake');
      return;
    }
    noticeEl.textContent = message;
    noticeEl.classList.remove('hidden');
    noticeEl.classList.toggle('is-error', Boolean(isError));
    if (shake) {
      noticeEl.classList.remove('is-shake');
      void noticeEl.offsetWidth;
      noticeEl.classList.add('is-shake');
    } else {
      noticeEl.classList.remove('is-shake');
    }
  }

  function renderLanternPane(app) {
    const targetApp = app || boundApp;
    const wl = window.Game && window.Game.WishLantern;
    if (!targetApp || !wl) return;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const shapes = wl.SHAPES || [];
    const colors = wl.COLORS || [];

    const shapesWrap = document.getElementById('mshop-lantern-shapes');
    if (shapesWrap) {
      shapesWrap.innerHTML = '';
      shapes.forEach((sh, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mshop-shape-card' + (selectedShapeIdx === idx ? ' selected' : '');
        const thumbUrl = typeof wl.getThumbUrl === 'function'
          ? wl.getThumbUrl(targetApp, sh.id, selectedColorIdx, { cacheOnly: true })
          : '';
        const shName = isEn ? sh.en : (isJa ? (sh.ja || sh.ko) : sh.ko);
        btn.innerHTML = `
          <div class="mshop-shape-thumb-wrap">
            <img class="mshop-shape-thumb" ${thumbUrl ? `src="${thumbUrl}"` : ''} alt="" draggable="false" />
          </div>
          <div class="mshop-shape-info">
            <div class="mshop-shape-name title-font">${shName}</div>
            <div class="mshop-shape-cost">${isEn ? `${sh.cost} Sand` : (isJa ? `星の砂 ${sh.cost}` : `별모래 ${sh.cost}`)}</div>
          </div>
        `;
        if (!thumbUrl && typeof wl.queueThumb === 'function') {
          const thumbImg = btn.querySelector('.mshop-shape-thumb');
          if (thumbImg) wl.queueThumb(targetApp, sh.id, selectedColorIdx, thumbImg);
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedShapeIdx = idx;
          if (targetApp.sound) { targetApp.sound.ensureReady(); targetApp.sound.playPop(); }
          renderLanternPane(targetApp);
        });
        shapesWrap.appendChild(btn);
      });
    }

    const colorsWrap = document.getElementById('mshop-lantern-colors');
    if (colorsWrap) {
      colorsWrap.innerHTML = '';
      colors.forEach((col, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'mshop-color-chip title-font' + (selectedColorIdx === idx ? ' selected' : '');
        const colName = isEn ? col.en : (isJa ? (col.ja || col.ko) : col.ko);
        chip.innerHTML = `<span class="mshop-color-dot" style="background:${col.hex}"></span><span>${colName}</span>`;
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedColorIdx = idx;
          if (targetApp.sound) { targetApp.sound.ensureReady(); targetApp.sound.playPop(); }
          renderLanternPane(targetApp);
        });
        colorsWrap.appendChild(chip);
      });
    }

    const inputEl = document.getElementById('mshop-wish-input');
    if (inputEl) {
      inputEl.placeholder = isEn
        ? 'Leave blank to use your nickname'
        : (isJa ? '空欄の場合はニックネームが入ります' : '비워두면 닉네임이 달려요');
    }

    const prevCanvas = document.getElementById('mshop-preview-canvas');
    if (prevCanvas && activeTab === 'lantern' && typeof wl.startPreview === 'function') {
      wl.startPreview(targetApp, prevCanvas, selectedShapeIdx, selectedColorIdx);
    }
    syncPreviewWishTag(targetApp);

    const hintEl = document.getElementById('mshop-coop-hint');
    if (hintEl && typeof wl.getCoopState === 'function') {
      const st = wl.getCoopState();
      if (st.festivalRemain > 0) {
        hintEl.textContent = isEn
          ? `Wish Lantern Festival active! (${Math.ceil(st.festivalRemain)}s left)`
          : (isJa
            ? `ただいま願いのランタン祭り開催中！（残り${Math.ceil(st.festivalRemain)}秒）`
            : `지금 소원 풍등 축제 진행 중! (${Math.ceil(st.festivalRemain)}초 남음)`);
      } else {
        hintEl.textContent = isEn
          ? `Beach lanterns ${st.count}/${st.goal} · Reach 5 for the Lantern Festival!`
          : (isJa
            ? `現在のビーチランタン ${st.count}/${st.goal} · 5個集まるとランタン祭り！`
            : `현재 해변 풍등 ${st.count}/${st.goal} · 5개 모이면 풍등 축제!`);
      }
    }

    const launchBtn = document.getElementById('mshop-lantern-launch-btn');
    const curShape = shapes[selectedShapeIdx] || shapes[0];
    const curStarsand = Math.max(0, Math.floor(Number(targetApp.treasures && targetApp.treasures.starsand) || 0));
    if (launchBtn && curShape) {
      const shortfall = Math.max(0, curShape.cost - curStarsand);
      const isShort = shortfall > 0;
      launchBtn.classList.toggle('is-short', isShort);
      if (isShort) {
        launchBtn.textContent = isEn
          ? `Need ${curShape.cost} Starsand (${shortfall} short)`
          : (isJa ? `星の砂 ${curShape.cost} 必要 (${shortfall}個不足)` : `별모래 ${curShape.cost} 필요 (${shortfall}개 부족)`);
        showLanternNotice(
          isEn
            ? `You need ${shortfall} more Starsand · Collect from sea treasures, Mochi quiz, or Coco.`
            : (isJa
              ? `星の砂が${shortfall}個不足しています · 海の宝物・モチのクイズ・ココのお使いで集めてみましょう`
              : `별모래가 ${shortfall}개 부족해요 · 바닷속 보물·모찌 퀴즈·코코 심부름으로 모아보세요`),
          false,
          false
        );
      } else {
        launchBtn.textContent = isEn
          ? `Launch Lantern (${curShape.cost} Starsand)`
          : (isJa ? `星の砂 ${curShape.cost} · 願いのランタンを飛ばす` : `별모래 ${curShape.cost} · 소원 풍등 띄우기`);
        showLanternNotice('', false, false);
      }
    }
  }

  function renderShopModal(app) {
    const targetApp = app || boundApp;
    const grid = document.getElementById('mochi-shop-grid');
    if (!grid || !targetApp) return;

    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const { dateKey, offers } = buildTodayOfferList(targetApp);
    const curStarsand = Math.max(0, Math.floor(Number(targetApp.treasures && targetApp.treasures.starsand) || 0));

    const pillEl = document.getElementById('mochi-shop-pill');
    const titleEl = document.getElementById('mochi-shop-title');
    const subEl = document.getElementById('mochi-shop-sub');
    const closeBtnEl = document.getElementById('mochi-shop-close-btn');
    const tabLanternEl = document.getElementById('mshop-tab-lantern');
    const tabBundleEl = document.getElementById('mshop-tab-bundle');
    const previewHintEl = document.getElementById('mshop-preview-hint') || document.querySelector('#mshop-preview-stage .mshop-preview-hint');
    const secShapeEl = document.getElementById('mshop-sec-shape');
    const secColorEl = document.getElementById('mshop-sec-color');
    const secWishEl = document.getElementById('mshop-sec-wish');
    const balEl = document.getElementById('mochi-shop-balance');
    const timerEl = document.getElementById('mochi-shop-timer');

    if (pillEl) pillEl.textContent = isEn ? 'Beach Craft Workshop' : (isJa ? '海の工房' : '바다 공방');
    if (titleEl) titleEl.textContent = isEn ? "Wish Lanterns & Today's Bundle" : (isJa ? '願いランタン＆今日の包み' : '소원 풍등 & 오늘의 보따리');
    if (subEl) {
      subEl.textContent = isEn
        ? 'Craft custom sky lanterns or browse daily refreshed beach treasures.'
        : (isJa ? '自分だけのランタンを飛ばしたり、毎日変わるビーチの包みを見てみましょう。' : '나만의 풍등을 띄우거나 매일 바뀌는 해변 보따리를 구경해 보세요.');
    }
    if (closeBtnEl) closeBtnEl.setAttribute('aria-label', isEn ? 'Close workshop' : (isJa ? '工房を閉じる' : '바다 공방 닫기'));
    if (tabLanternEl) tabLanternEl.textContent = isEn ? 'Wish Lantern' : (isJa ? '願いランタン' : '소원 풍등');
    if (tabBundleEl) tabBundleEl.textContent = isEn ? 'Daily Bundle' : (isJa ? '今日の包み' : '오늘의 보따리');
    if (previewHintEl) previewHintEl.textContent = isEn ? 'Drag to rotate' : (isJa ? 'ドラッグで回転' : '드래그해서 돌려보기');
    if (secShapeEl) secShapeEl.textContent = isEn ? '1. Lantern Shape' : (isJa ? '1. ランタンの形' : '1. 풍등 모양');
    if (secColorEl) secColorEl.textContent = isEn ? '2. Lantern Color' : (isJa ? '2. ランタンの色' : '2. 풍등 색상');
    if (secWishEl) secWishEl.textContent = isEn ? '3. Name or Wish (Optional)' : (isJa ? '3. 名前・願い事（任意）' : '3. 새길 이름 · 소원 (선택)');
    if (balEl) balEl.textContent = isEn ? `Starsand ${curStarsand}` : (isJa ? `所持 星の砂 ${curStarsand}` : `보유 별모래 ${curStarsand}`);
    if (timerEl) timerEl.textContent = getTimeUntilKstMidnightText(lang);

    renderLanternPane(targetApp);

    grid.innerHTML = '';
    offers.forEach(offer => {
      const card = document.createElement('div');
      card.className = 'mshop-card' + (offer.owned ? ' is-owned' : '');

      const thumbHtml = offer.thumbUrl
        ? `<img class="mshop-thumb" src="${offer.thumbUrl}" alt="" />`
        : '';

      const origPriceTxt = isEn ? `${offer.origPrice} Sand` : (isJa ? `星の砂 ${offer.origPrice}` : `별모래 ${offer.origPrice}`);
      const nowPriceTxt = isEn ? `${offer.price} Sand` : (isJa ? `星の砂 ${offer.price}` : `별모래 ${offer.price}`);
      const priceHtml = offer.origPrice > offer.price
        ? `<span class="mshop-price-orig">${origPriceTxt}</span> <span class="mshop-price-now">${nowPriceTxt}</span>`
        : `<span class="mshop-price-now">${nowPriceTxt}</span>`;

      const canAfford = curStarsand >= offer.price;
      const btnText = offer.owned
        ? (offer.slotType.startsWith('daily_')
          ? (isEn ? 'Bought Today' : (isJa ? '本日購入済み' : '오늘 구매 완료'))
          : (isEn ? 'Owned' : (isJa ? '所持中' : '보유 중')))
        : (isEn ? `Buy (${offer.price})` : (isJa ? `星の砂 ${offer.price}で購入` : `별모래 ${offer.price} 구매`));

      card.innerHTML = `
        <div class="mshop-card-top">
          ${thumbHtml}
          <div class="mshop-card-meta">
            <span class="mshop-badge title-font">${offer.badge}</span>
            <strong class="mshop-name title-font">${offer.title}</strong>
            <div class="mshop-price-line">${priceHtml}</div>
          </div>
        </div>
        <p class="mshop-desc">${offer.desc}</p>
        <button type="button" class="mshop-buy-btn title-font${!offer.owned && !canAfford ? ' is-short' : ''}" ${offer.owned ? 'disabled' : ''}>${btnText}</button>
      `;

      const buyBtn = card.querySelector('.mshop-buy-btn');
      if (buyBtn && !offer.owned) {
        buyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleBuyOffer(targetApp, offer, dateKey);
        });
      }
      if (offer.decorId && window.Game && typeof window.Game.queueSanctuaryDecor3DThumb === 'function') {
        const thumbImgEl = card.querySelector('.mshop-thumb');
        if (thumbImgEl) window.Game.queueSanctuaryDecor3DThumb(offer.decorId, thumbImgEl);
      }
      grid.appendChild(card);
    });
  }

  function openModal(app, initialTab = 'bundle') {
    boundApp = app || boundApp;
    const modal = document.getElementById('mochi-shop-modal');
    if (!modal || !boundApp) return;
    if (typeof boundApp.closeMochiQuizBubble === 'function') {
      boundApp.closeMochiQuizBubble();
    }
    const inputEl = document.getElementById('mshop-wish-input');
    if (inputEl) inputEl.value = '';
    switchTab(initialTab === 'lantern' ? 'lantern' : 'bundle');
    renderShopModal(boundApp);
    modal.classList.remove('hidden');
    if (boundApp.sound) {
      boundApp.sound.ensureReady();
      boundApp.sound.playPop();
    }
  }

  window.Game.MochiShop = {
    INTERACTIVE_DECOR_IDS,
    init(app) {
      boundApp = app || boundApp;
      if (initialized) return;
      initialized = true;

      const modal = document.getElementById('mochi-shop-modal');
      const closeBtn = document.getElementById('mochi-shop-close-btn');
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (modal) {
        modal.addEventListener('pointerdown', (e) => e.stopPropagation());
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeModal();
        });
      }

      const tabLantern = document.getElementById('mshop-tab-lantern');
      const tabBundle = document.getElementById('mshop-tab-bundle');
      if (tabLantern) {
        tabLantern.addEventListener('click', (e) => {
          e.stopPropagation();
          switchTab('lantern');
          renderLanternPane(boundApp);
          if (boundApp && boundApp.sound) { boundApp.sound.ensureReady(); boundApp.sound.playPop(); }
        });
      }
      if (tabBundle) {
        tabBundle.addEventListener('click', (e) => {
          e.stopPropagation();
          switchTab('bundle');
          renderShopModal(boundApp);
          if (boundApp && boundApp.sound) { boundApp.sound.ensureReady(); boundApp.sound.playPop(); }
        });
      }

      const launchBtn = document.getElementById('mshop-lantern-launch-btn');
      if (launchBtn) {
        launchBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wl = window.Game && window.Game.WishLantern;
          const inputEl = document.getElementById('mshop-wish-input');
          const rawWish = inputEl ? inputEl.value : '';
          if (wl && typeof wl.launchCustom === 'function') {
            const ok = wl.launchCustom(boundApp, selectedShapeIdx, selectedColorIdx, rawWish, { suppressToast: true });
            if (ok) {
              if (inputEl) inputEl.value = '';
              syncPreviewWishTag(boundApp);
              closeModal();
            } else {
              const fail = typeof wl.getLastFailReason === 'function' ? wl.getLastFailReason() : null;
              if (fail && fail.message) {
                showLanternNotice(fail.message, fail.code === 'profanity', true);
              }
              if (fail && fail.code === 'starsand') {
                flashBalanceShort();
              }
            }
          }
        });
      }

      const wishInputEl = document.getElementById('mshop-wish-input');
      if (wishInputEl) {
        wishInputEl.addEventListener('input', () => {
          syncPreviewWishTag(boundApp);
          const noticeEl = document.getElementById('mshop-lantern-notice');
          if (noticeEl && noticeEl.classList.contains('is-error')) {
            renderLanternPane(boundApp);
          }
        });
      }

      const previewStage = document.getElementById('mshop-preview-stage');
      if (previewStage) {
        let dragging = false;
        let lastX = 0;
        previewStage.addEventListener('pointerdown', (e) => {
          dragging = true;
          lastX = e.clientX;
          if (typeof previewStage.setPointerCapture === 'function') {
            try { previewStage.setPointerCapture(e.pointerId); } catch (err) {}
          }
        });
        previewStage.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          const dx = e.clientX - lastX;
          lastX = e.clientX;
          const wl = window.Game && window.Game.WishLantern;
          if (wl && typeof wl.rotatePreviewBy === 'function') {
            wl.rotatePreviewBy(dx * 0.015);
          }
        });
        const stopDrag = () => { dragging = false; };
        previewStage.addEventListener('pointerup', stopDrag);
        previewStage.addEventListener('pointercancel', stopDrag);
      }

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('mulseom:langchange', () => {
          const m = document.getElementById('mochi-shop-modal');
          if (boundApp && m && !m.classList.contains('hidden')) {
            renderShopModal(boundApp);
          }
        });
      }
    },
    open: openModal,
    close: closeModal,
    startOrgelMelody,
    stopOrgelMelody,
    playWindchimeSound,
    playFountainSparkleSound,
    playLanternSwitchSound
  };
})();
