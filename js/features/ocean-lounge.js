// =====================================================================
// [물섬 v6.13] 오션뷰 1열 명당 라운지 — 2알약 바([상태 한마디] · [물수제비]) · 1줄 슬림 유리 캡슐 바
// 로그아웃 잔상(유령) 3D 캐릭터 완전 제거 (해변 의자에는 실제 실시간 접속자만 착석 · 공개 흔적은 3D 조개편지만 배치)
// 자연 조약돌 3D 스컬프팅 + 물방울 트레일 + 수면 물결 과녁 타이밍 링 + 2중 파문·스플래시
// =====================================================================
(function () {
  'use strict';

  window.Game = window.Game || {};

  const PRESET_CHIPS_KO = ['작업중', '업무중', '멍때리는중'];
  const PRESET_CHIPS_EN = ['Working', 'Focusing', 'Zoning Out'];
  const PRESET_CHIPS_JA = ['作業中', '仕事中', 'ぼーっと中'];

  const LEGACY_PRESET_INDEX_MAP = {
    '코딩·작업 중': 0,
    'Coding / Working': 0,
    '作業・コーディング中': 0,
    '업무 집중 중': 1,
    'Deep Focus': 1,
    '集中モード': 1,
    '멍때리는 중': 2,
    'Spacing Out': 2
  };

  const STORAGE_KEY_SKIP_DAILY = 'mulseom_stone_skip_daily_v2';
  const STORAGE_KEY_KNOWN_SHELL_LIKES = 'mulseom_last_known_shell_likes_v1';
  const STORAGE_KEY_DAILY_REWARD = 'mulseom_ocean_lounge_daily_reward_v1';
  const DAILY_REWARD_CAP = 20;

  function getLang() {
    if (typeof window.mulseomLang === 'function') {
      const l = window.mulseomLang();
      if (l === 'en' || l === 'ja') return l;
    }
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
    }
    const g = window.__mulseomLang;
    return (g === 'en' || g === 'ja') ? g : 'ko';
  }

  function localizePresetStatusMemo(rawMemo) {
    const clean = String(rawMemo || '').replace(/^\[+|\]+$/g, '').trim();
    if (!clean) return '';
    let idx = PRESET_CHIPS_KO.indexOf(clean);
    if (idx < 0) idx = PRESET_CHIPS_EN.indexOf(clean);
    if (idx < 0) idx = PRESET_CHIPS_JA.indexOf(clean);
    if (idx < 0 && Object.prototype.hasOwnProperty.call(LEGACY_PRESET_INDEX_MAP, clean)) {
      idx = LEGACY_PRESET_INDEX_MAP[clean];
    }
    if (idx < 0) return clean;
    const lang = getLang();
    if (lang === 'en') return PRESET_CHIPS_EN[idx] || clean;
    if (lang === 'ja') return PRESET_CHIPS_JA[idx] || clean;
    return PRESET_CHIPS_KO[idx] || clean;
  }

  function getKstDateKey() {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const yyyy = kst.getUTCFullYear();
    const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(kst.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function encCoord(v) {
    const n = Math.round((Number(v) || 0) * 10);
    return (n < 0 ? 'm' : 'p') + Math.abs(n);
  }

  function decCoord(s) {
    if (!s || s.length < 2) return 0;
    const sign = s[0] === 'm' ? -1 : 1;
    const mag = Number(s.slice(1)) || 0;
    return (sign * mag) / 10;
  }

  const OceanLounge = {
    app: null,
    _initialized: false,
    _pendingSeatParam: null,
    memoDrawerOpen: false,

    // 현생 상태표 & 90초 휴식 보상 타이머 (하루 최대 20개 상한)
    activeStatusText: '',
    statusElapsedSec: 0,
    statusLastRenderedMin: 0,
    lastSavedTraceText: '',
    afkRewardTimer: 0,
    _statusBroadcastTimer: 0,
    _hasBroadcastedStatus: false,
    dailyReward: {
      dateKey: '',
      earnedCount: 0
    },

    // 로그아웃 잔상 다이버 3D 캐릭터 스폰 완전 비활성화 (항상 빈 배열 유지)
    ghostDivers: [],

    // 오늘 내 물수제비 최고 연타 기록 & 3D 조약돌 물수제비 상태
    myDailyBestCombo: {
      dateKey: '',
      bestCombo: 0
    },
    _barEl: null,
    _lastShouldShowBar: null,
    _pebbleBakedTex: null,
    _pebbleGeo: null,
    _sharedPebbleMat: null,
    _trailDropGeo: null,
    _sharedInnerRippleGeo: null,
    _sharedOuterRippleGeo: null,
    remoteSkips: new Map(),
    skipGame: {
      active: false,
      closingGaugeTimer: null,
      combo: 0,
      arcElapsed: 0,
      arcDuration: 0.84,
      startX: 0,
      startY: 0.7,
      startZ: 12.2,
      endX: 0,
      endZ: 16.8,
      peakY: 1.38,
      pointerPos: 0,
      goldStart: 0.58,
      goldEnd: 0.88,
      perfectStart: 0.69,
      perfectEnd: 0.79,
      hitConsumedThisArc: false,
      sinking: false,
      sinkTimer: 0,
      stoneMesh: null,
      trailDrops: [],
      trailSampleTimer: 0,
      targetGroup: null,
      targetInnerRing: null,
      targetInnerMat: null,
      targetOuterRing: null,
      targetOuterMat: null,
      ripples: [],
      splashDrops: []
    },

    init(app) {
      if (!app) return;
      this.app = app;
      this._parseSeatUrlIntent();
      this._loadMyDailySkipBest();
      this._getSyncedDailyRewardState();
      this._clearAllGhostDivers();
      this._ensureDOM();
      this._bindEvents();
      this._initialized = true;

      if (this._pendingSeatParam !== null) {
        const targetSlot = this._pendingSeatParam;
        this._pendingSeatParam = null;
        const doAutoSit = () => {
          setTimeout(() => {
            this.sitAtOceanRowSlot(targetSlot);
          }, 420);
        };
        if (window.Game && window.Game.CinematicIntro && typeof window.Game.CinematicIntro.runAfterEnter === 'function') {
          window.Game.CinematicIntro.runAfterEnter(doAutoSit);
        } else {
          doAutoSit();
        }
      }
    },

    _parseSeatUrlIntent() {
      try {
        if (!window.location || !window.location.search) return;
        const sp = new URLSearchParams(window.location.search);
        const rawSeat = sp.get('seat');
        if (rawSeat === null || rawSeat === '') return;
        const slot = Number(rawSeat);
        if (Number.isInteger(slot) && slot >= 0 && slot <= 4) {
          this._pendingSeatParam = slot;
          if (this.app) {
            this.app._skipCinematicIntroOnBoot = true;
          }
        }
        sp.delete('seat');
        const nextSearch = sp.toString();
        const nextUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + (window.location.hash || '');
        if (window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState(null, '', nextUrl);
        }
      } catch (e) {}
    },

    _loadMyDailySkipBest() {
      const todayKey = getKstDateKey();
      this.myDailyBestCombo = {
        dateKey: todayKey,
        bestCombo: 0,
        savedAt: 0
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SKIP_DAILY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dateKey === todayKey && Number(parsed.bestCombo) > 0) {
            this.myDailyBestCombo.bestCombo = Math.max(0, Math.floor(Number(parsed.bestCombo) || 0));
            this.myDailyBestCombo.savedAt = Number(parsed.savedAt) || Date.now();
          }
        }
      } catch (e) {}
      if (this.myDailyBestCombo.bestCombo >= 1 && this.app && typeof this.app.initLocalSkipRecordFromStorage === 'function') {
        this.app.initLocalSkipRecordFromStorage(this.myDailyBestCombo.bestCombo, todayKey, this.myDailyBestCombo.savedAt);
      }
    },

    _saveMyDailySkipBest() {
      try {
        localStorage.setItem(STORAGE_KEY_SKIP_DAILY, JSON.stringify(this.myDailyBestCombo));
      } catch (e) {}
    },

    _getSkipBtnLabelText() {
      const todayKey = getKstDateKey();
      if (this.myDailyBestCombo.dateKey !== todayKey) {
        this._loadMyDailySkipBest();
      }
      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      const best = Math.max(0, Math.floor(Number(this.myDailyBestCombo.bestCombo) || 0));
      const beachBest = Math.max(5, Math.floor(Number(this.app && this.app.beachDailyRecords && this.app.beachDailyRecords.skipCombo) || 5));
      const displayBest = Math.max(best, beachBest);
      const isCompactMobile = typeof window !== 'undefined' && (window.innerWidth || 1024) <= 430;
      if (isCompactMobile) {
        return isEn ? `Skip · ${displayBest}x` : (isJa ? `水切り · ${displayBest}連` : `물수제비 · 최고 ${displayBest}`);
      }
      return isEn
        ? `Skip Stone · Today's Best ${displayBest}x`
        : (isJa ? `水切り · 今日の最高 ${displayBest}連打` : `물수제비 · 오늘 최고 ${displayBest}연타`);
    },

    _syncSkipBtnLabelText() {
      const el = document.getElementById('ol-stone-skip-label');
      if (el) {
        el.textContent = this._getSkipBtnLabelText();
      }
    },

    _getSyncedDailyRewardState() {
      const todayKey = getKstDateKey();
      let maxEarned = 0;

      if (this.dailyReward && this.dailyReward.dateKey === todayKey) {
        maxEarned = Math.max(maxEarned, Math.floor(Number(this.dailyReward.earnedCount) || 0));
      }

      try {
        const raw = localStorage.getItem(STORAGE_KEY_DAILY_REWARD);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dateKey === todayKey) {
            maxEarned = Math.max(maxEarned, Math.floor(Number(parsed.earnedCount) || 0));
          }
        }
      } catch (e) {}

      const app = this.app;
      if (app) {
        const appRec = app.oceanLoungeDailyReward;
        if (appRec && appRec.dateKey === todayKey) {
          maxEarned = Math.max(maxEarned, Math.floor(Number(appRec.earnedCount) || 0));
        }
        const profRec = app.savedProfile && app.savedProfile.oceanLoungeDailyReward;
        if (profRec && profRec.dateKey === todayKey) {
          maxEarned = Math.max(maxEarned, Math.floor(Number(profRec.earnedCount) || 0));
        }
      }

      const clamped = Math.max(0, Math.min(DAILY_REWARD_CAP, maxEarned));
      this.dailyReward = {
        dateKey: todayKey,
        earnedCount: clamped
      };
      if (app) {
        app.oceanLoungeDailyReward = {
          dateKey: todayKey,
          earnedCount: clamped
        };
        if (app.savedProfile && typeof app.savedProfile === 'object') {
          app.savedProfile.oceanLoungeDailyReward = {
            dateKey: todayKey,
            earnedCount: clamped
          };
        }
      }
      try {
        localStorage.setItem(STORAGE_KEY_DAILY_REWARD, JSON.stringify(this.dailyReward));
      } catch (e) {}
      return this.dailyReward;
    },

    syncProfileState() {
      this._getSyncedDailyRewardState();
      const app = this.app;
      if (!app) return;
      let localLikes = -1;
      try {
        const raw = localStorage.getItem(STORAGE_KEY_KNOWN_SHELL_LIKES);
        if (raw !== null) {
          localLikes = Math.max(0, Math.floor(Number(raw) || 0));
        }
      } catch (e) {}
      const profLikes = (app.savedProfile && Number.isFinite(Number(app.savedProfile.lastKnownShellLikes)))
        ? Math.max(0, Math.floor(Number(app.savedProfile.lastKnownShellLikes)))
        : -1;
      const appLikes = Number.isFinite(Number(app.lastKnownShellLikes))
        ? Math.max(0, Math.floor(Number(app.lastKnownShellLikes)))
        : -1;
      const bestLikes = Math.max(localLikes, profLikes, appLikes);
      if (bestLikes >= 0) {
        app.lastKnownShellLikes = bestLikes;
        if (app.savedProfile && typeof app.savedProfile === 'object') {
          app.savedProfile.lastKnownShellLikes = bestLikes;
        }
        try {
          localStorage.setItem(STORAGE_KEY_KNOWN_SHELL_LIKES, String(bestLikes));
        } catch (e) {}
      }
    },

    _ensureDOM() {
      if (typeof document === 'undefined') return;
      const staleGhostPop = document.getElementById('ocean-ghost-popover');
      if (staleGhostPop && staleGhostPop.parentNode) {
        staleGhostPop.parentNode.removeChild(staleGhostPop);
      }

      let bar = document.getElementById('ocean-lounge-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ocean-lounge-bar';
        bar.className = 'ocean-lounge-bar hidden';
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', '오션뷰 1열 라운지 컨트롤 바');
        document.body.appendChild(bar);
      }
      this._renderBarContents(bar);
    },

    _getMemoBtnLabelText() {
      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      if (this.activeStatusText) {
        const localMemo = localizePresetStatusMemo(this.activeStatusText);
        return isEn ? `Status: ${localMemo}` : (isJa ? `状態: ${localMemo}` : `상태: ${localMemo}`);
      }
      return isEn ? 'Status Memo' : (isJa ? 'ひとこと状態' : '상태 한마디');
    },

    _renderBarContents(bar) {
      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      const chips = isEn ? PRESET_CHIPS_EN : (isJa ? PRESET_CHIPS_JA : PRESET_CHIPS_KO);
      const localActiveMemo = localizePresetStatusMemo(this.activeStatusText);
      const chipsHtml = chips.map((c, idx) => {
        const activeCls = localActiveMemo === c ? ' active' : '';
        return `<button type="button" class="ol-status-chip title-font${activeCls}" data-chip-idx="${idx}">${c}</button>`;
      }).join('');

      bar.innerHTML = `
        <div id="ol-memo-drawer" class="ol-memo-drawer hidden" role="dialog" aria-label="${isEn ? 'Choose status memo' : (isJa ? 'ひとこと状態を選択' : '상태 한마디 선택')}">
          <div class="ol-chip-grid">
            ${chipsHtml}
          </div>
          <form id="ol-status-form" class="ol-status-form" autocomplete="off">
            <input id="ol-status-input" class="ol-status-input" type="text" maxlength="18" placeholder="${isEn ? 'Direct input (18 chars)' : (isJa ? '直接入力 (18文字)' : '직접 입력 (18자)')}" value="${localActiveMemo.replace(/"/g, '&quot;')}" />
            <button id="ol-memo-confirm-btn" class="ol-memo-confirm-btn title-font" type="submit">${isEn ? 'Apply' : (isJa ? '適用' : '적용')}</button>
            <button id="ol-memo-clear-btn" class="ol-memo-clear-btn title-font${this.activeStatusText ? '' : ' hidden'}" type="button">${isEn ? 'Clear' : (isJa ? '解除' : '해제')}</button>
          </form>
        </div>

        <div id="ol-skip-capsule" class="ol-skip-capsule hidden" role="group" aria-label="${isEn ? 'Stone skipping timing capsule' : (isJa ? '水切りタイミングカプセル' : '물수제비 타이밍 캡슐')}">
          <span id="ol-skip-combo-badge" class="ol-skip-combo-badge title-font">${isEn ? 'Ready' : (isJa ? '準備' : '준비')}</span>
          <div id="ol-skip-track" class="ol-skip-track">
            <div id="ol-skip-gold-zone" class="ol-skip-gold-zone"></div>
            <div id="ol-skip-perfect-zone" class="ol-skip-perfect-zone"></div>
            <div id="ol-skip-pointer" class="ol-skip-pointer"></div>
          </div>
          <button id="ol-skip-hit-btn" class="ol-skip-hit-btn title-font" type="button">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
              <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"></circle>
              <circle cx="12" cy="12" r="3" fill="currentColor"></circle>
            </svg>
            <span>${isEn ? 'Tap! Skip' : (isJa ? 'タップ！水切り' : '톡! 튕기기')}</span>
          </button>
        </div>

        <div id="ol-pill-row" class="ol-pill-row">
          <button id="ol-toggle-memo-btn" class="ol-floating-pill title-font" type="button" aria-expanded="false">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"></path>
            </svg>
            <span id="ol-toggle-memo-label">${this._getMemoBtnLabelText()}</span>
          </button>

          <button id="ol-chill-btn" class="ol-floating-pill title-font" type="button">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"></circle>
              <path d="M8 13.2c1.3-1.2 2.7-1.2 4 0s2.7 1.2 4 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"></path>
              <path d="M12 7.2v3.3l2 1.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"></path>
            </svg>
            <span id="ol-chill-label">${isEn ? 'Chill' : (isJa ? '海ぼーっと' : '물멍')}</span>
          </button>

          <button id="ol-stone-skip-btn" class="ol-floating-pill primary title-font" type="button">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <ellipse cx="12" cy="17" rx="8" ry="3" fill="none" stroke="currentColor" stroke-width="1.8"></ellipse>
              <path d="M5 10c2.5-3.5 6-3.5 8.5 0 2-2.2 4.5-2.2 6.5 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
            </svg>
            <span id="ol-stone-skip-label">${this._getSkipBtnLabelText()}</span>
          </button>

          <button id="ol-stand-btn" class="ol-floating-pill title-font" type="button">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path>
            </svg>
            <span id="ol-stand-label">${isEn ? 'Stand' : (isJa ? '立つ' : '일어나기')}</span>
          </button>
        </div>
      `;
      this._syncSkipBtnAvailability();
    },

    _bindEvents() {
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar && !bar._olBound) {
        bar._olBound = true;
        bar.addEventListener('pointerdown', e => {
          e.stopPropagation();
          if (e.target.closest('#ol-skip-capsule') || e.target.closest('#ol-skip-hit-btn')) {
            e.preventDefault();
            if (!this.skipGame.active && this.skipGame.closingGaugeTimer) {
              clearTimeout(this.skipGame.closingGaugeTimer);
              this.skipGame.closingGaugeTimer = null;
              this.startStoneSkip();
              return;
            }
            this.tryHitStoneSkip();
          }
        });
        bar.addEventListener('click', e => {
          e.stopPropagation();
          if (e.target.closest('#ol-skip-capsule') || e.target.closest('#ol-skip-hit-btn')) {
            return;
          }
          if (e.target.closest('#ol-toggle-memo-btn')) {
            if (this.app && typeof this.app.closeChillTimerPopover === 'function') {
              this.app.closeChillTimerPopover();
            }
            this.toggleMemoDrawer();
            return;
          }
          if (e.target.closest('#ol-chill-btn')) {
            this.toggleMemoDrawer(false);
            if (this.app && typeof this.app.toggleChillTimerPopover === 'function') {
              this.app.toggleChillTimerPopover();
            }
            return;
          }
          const chipBtn = e.target.closest('.ol-status-chip');
          if (chipBtn) {
            const text = String(chipBtn.textContent || '').trim();
            if (text) {
              this.setPlayerStatusMemo(text);
            }
            return;
          }
          if (e.target.closest('#ol-memo-clear-btn')) {
            this.clearPlayerStatusMemo();
            this.toggleMemoDrawer(false);
            return;
          }
          if (e.target.closest('#ol-stone-skip-btn')) {
            if (this.app && typeof this.app.closeChillTimerPopover === 'function') {
              this.app.closeChillTimerPopover();
            }
            this.toggleMemoDrawer(false);
            this.startStoneSkip();
            return;
          }
          if (e.target.closest('#ol-stand-btn')) {
            if (this.app && typeof this.app.closeChillTimerPopover === 'function') {
              this.app.closeChillTimerPopover();
            }
            this.toggleMemoDrawer(false);
            if (this.app && typeof this.app.toggleBeachTowelRest === 'function') {
              this.app.toggleBeachTowelRest(true, false);
            }
            return;
          }
        });

        bar.addEventListener('submit', e => {
          if (e.target && e.target.id === 'ol-status-form') {
            e.preventDefault();
            e.stopPropagation();
            const input = document.getElementById('ol-status-input');
            const raw = input ? String(input.value || '').replace(/^\[+|\]+$/g, '').trim().slice(0, 18) : '';
            const lang = getLang();
            const defaultChip = lang === 'en' ? PRESET_CHIPS_EN[2] : (lang === 'ja' ? PRESET_CHIPS_JA[2] : PRESET_CHIPS_KO[2]);
            const textToApply = raw || this.activeStatusText || defaultChip;
            if (this.setPlayerStatusMemo(textToApply) !== false) {
              this.toggleMemoDrawer(false);
            }
          }
        });
      }

      if (!this._keyListenerBound && typeof window !== 'undefined') {
        this._keyListenerBound = true;
        window.addEventListener('keydown', e => {
          if (!this.skipGame.active || this.skipGame.sinking) return;
          const activeTag = document.activeElement ? document.activeElement.tagName : '';
          if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
          if (e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            this.tryHitStoneSkip();
          }
        });
        window.addEventListener('resize', () => {
          this._syncSkipBtnLabelText();
        });
      }
    },

    toggleMemoDrawer(forceState = undefined) {
      const drawer = document.getElementById('ol-memo-drawer');
      const btn = document.getElementById('ol-toggle-memo-btn');
      if (!drawer) return;
      const next = typeof forceState === 'boolean' ? forceState : drawer.classList.contains('hidden');
      this.memoDrawerOpen = next;
      drawer.classList.toggle('hidden', !next);
      if (btn) {
        btn.setAttribute('aria-expanded', next ? 'true' : 'false');
        btn.classList.toggle('active', next);
      }
      if (next && this.app && this.app.sound) {
        this.app.sound.ensureReady();
        this.app.sound.playPop();
      }
    },

    onLanguageChange() {
      if (this.activeStatusText) {
        this.activeStatusText = localizePresetStatusMemo(this.activeStatusText);
      }
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar) {
        this._renderBarContents(bar);
      }
      if (this.isSeatedInLounge() && this.activeStatusText) {
        this._renderPlayerStatusOverhead(true);
      }
    },

    isSeatedInLounge() {
      const app = this.app;
      return Boolean(
        app &&
        app.activeSpace === 'public' &&
        app.isLyingOnTowel &&
        app.lyingOnPublicSunbed
      );
    },

    canStoneSkipOnCurrentSeat() {
      const app = this.app;
      if (!this.isSeatedInLounge() || !app || !app.lyingOnPublicSunbed) return false;
      const seat = app.lyingOnPublicSunbed;
      return Boolean(seat.seatKindId === 'beach_chair' || seat.isOceanViewFirstRow === true);
    },

    _syncSkipBtnAvailability() {
      const allowed = this.canStoneSkipOnCurrentSeat();
      const btn = document.getElementById('ol-stone-skip-btn');
      if (btn) {
        btn.classList.toggle('hidden', !allowed);
      }
      if (!allowed && this.skipGame && this.skipGame.active) {
        this._stopStoneSkip(true);
      }
    },

    onPlayerSit(sunbed) {
      if (!sunbed || !this.app) return;
      this.afkRewardTimer = 0;
      this._statusBroadcastTimer = 0;
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      this.toggleMemoDrawer(false);
      if (typeof this.app.setLiveChatCollapsed === 'function') {
        this.app.setLiveChatCollapsed(true);
      }
      this._syncSkipBtnLabelText();
      this._syncSkipBtnAvailability();
      this._syncLoungeBarVisibility();
      if (this.activeStatusText) {
        this._renderPlayerStatusOverhead(true);
        this.broadcastCurrentStatus();
      }
    },

    onPlayerStand() {
      this._stopStoneSkip(true);
      this.toggleMemoDrawer(false);
      if (this.app && typeof this.app.closeChillTimerPopover === 'function') {
        this.app.closeChillTimerPopover();
      }
      this.afkRewardTimer = 0;
      this._statusBroadcastTimer = 0;
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      if (this.app && this.app.playerLabel && this.app.playerLabel.bubble && this._showingPersistentStatusBubble) {
        this._showingPersistentStatusBubble = false;
        this.app.playerLabel.bubbleTimer = 0;
        this.app.playerLabel.bubble.style.display = 'none';
      }
      if (this._hasBroadcastedStatus && this.app && !this.app.isChillMode && this.app.online && typeof this.app.online.sendAction === 'function') {
        this._hasBroadcastedStatus = false;
        const curSpace = typeof this.app._getMyNetSpaceId === 'function' ? this.app._getMyNetSpaceId() : 'public:island-1';
        this.app.online.sendAction('pet', 'ol_clear', curSpace, '');
      }
      this._syncLoungeBarVisibility();
    },

    onChillModeChanged(active) {
      const app = this.app;
      if (!app) return;
      this._statusBroadcastTimer = 0;
      if (active) {
        this.toggleMemoDrawer(false);
        this._stopStoneSkip(false);
        this._syncLoungeBarVisibility();
        this.broadcastCurrentStatus();
      } else {
        this._syncLoungeBarVisibility();
        if (this.isSeatedInLounge() && this.activeStatusText) {
          this._renderPlayerStatusOverhead(true);
          this.broadcastCurrentStatus();
        } else {
          if (app.playerLabel && app.playerLabel.bubble && this._showingPersistentStatusBubble) {
            this._showingPersistentStatusBubble = false;
            app.playerLabel.bubbleTimer = 0;
            app.playerLabel.bubble.style.display = 'none';
          }
          if (this._hasBroadcastedStatus && app.online && typeof app.online.sendAction === 'function') {
            this._hasBroadcastedStatus = false;
            const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
            app.online.sendAction('pet', 'ol_clear', curSpace, '');
          }
        }
      }
    },

    broadcastCurrentStatus() {
      const app = this.app;
      if (!app || !app.online || typeof app.online.sendAction !== 'function') return;
      const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';

      if (app.isChillMode) {
        this._hasBroadcastedStatus = true;
        if (app.chillTimer && app.chillTimer.durationSec > 0) {
          const remMin = Math.max(1, Math.ceil((app.chillTimer.remainSec || 60) / 60));
          app.online.sendAction('pet', `ol_chill_${remMin}`, curSpace, this.activeStatusText || '');
        } else {
          const elapMin = Math.max(1, Math.floor((Date.now() - ((app.chillTimer && app.chillTimer.startedAtMs) || Date.now())) / 60000) + 1);
          app.online.sendAction('pet', `ol_chillf_${elapMin}`, curSpace, this.activeStatusText || '');
        }
        return;
      }

      if (this.isSeatedInLounge() && this.activeStatusText) {
        this._hasBroadcastedStatus = true;
        const mins = Math.max(1, Math.floor(this.statusElapsedSec / 60) + 1);
        app.online.sendAction('pet', `ol_st_${mins}`, curSpace, this.activeStatusText);
      }
    },

    onSpaceChanged(nextSpace) {
      if (nextSpace !== 'public') {
        this._stopStoneSkip(true);
        this._clearAllRemoteSkips();
        this.toggleMemoDrawer(false);
      }
      this._clearAllGhostDivers();
      this._syncLoungeBarVisibility();
    },

    onDecorateModeChanged(isDecorating) {
      if (isDecorating) {
        this._stopStoneSkip(true);
      }
      this._clearAllGhostDivers();
      this._syncLoungeBarVisibility();
    },

    _syncLoungeBarVisibility() {
      const bar = this._barEl || (this._barEl = document.getElementById('ocean-lounge-bar'));
      if (!bar || !this.app) return;
      this._syncSkipBtnAvailability();
      const modalOpen = (typeof this.app._getModalThrottleIntervalMs === 'function' && this.app._getModalThrottleIntervalMs() > 0) ||
        Boolean(this.app.isWardrobeOpen);
      const shouldShow = Boolean(
        this.isSeatedInLounge() &&
        !this.app.isChillMode &&
        !this.app.isSkyViewMode &&
        !modalOpen
      );
      if (this._lastShouldShowBar === shouldShow) return;
      this._lastShouldShowBar = shouldShow;
      bar.classList.toggle('hidden', !shouldShow);
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('ocean-lounge-seated', shouldShow);
      }
    },

    setPlayerStatusMemo(rawText) {
      const app = this.app;
      if (!app) return false;
      const clean = String(rawText || '').replace(/\s+/g, ' ').replace(/^\[+|\]+$/g, '').trim().slice(0, 18);
      if (!clean) return false;

      if (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateShellLetter === 'function') {
        const chk = window.Game.ChatFilter.validateShellLetter(clean, { maxLen: 18 });
        if (chk && !chk.ok) {
          if (app.sound) app.sound.playPop();
          const lang = getLang();
          const fallbackMsg = lang === 'en'
            ? 'Contains words that cannot be used.'
            : (lang === 'ja' ? '使用できない表現が含まれています' : '사용할 수 없는 표현이 포함되어 있어요');
          app.showToast('', chk.reason || fallbackMsg, '');
          return false;
        }
      }

      if (app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }

      const changed = this.activeStatusText !== clean;
      this.activeStatusText = clean;
      if (changed) {
        this.statusElapsedSec = 0;
        this.statusLastRenderedMin = 0;
      }

      const input = document.getElementById('ol-status-input');
      if (input && input.value !== clean) {
        input.value = clean;
      }
      const memoBtnLabel = document.getElementById('ol-toggle-memo-label');
      if (memoBtnLabel) {
        memoBtnLabel.textContent = this._getMemoBtnLabelText();
      }
      const clearBtn = document.getElementById('ol-memo-clear-btn');
      if (clearBtn) {
        clearBtn.classList.remove('hidden');
      }
      document.querySelectorAll('#ocean-lounge-bar .ol-status-chip').forEach(btn => {
        btn.classList.toggle('active', String(btn.textContent || '').trim() === clean);
      });

      this._renderPlayerStatusOverhead(true);
      this._statusBroadcastTimer = 0;
      this.broadcastCurrentStatus();
      return true;
    },

    clearPlayerStatusMemo() {
      const app = this.app;
      this.activeStatusText = '';
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      this._statusBroadcastTimer = 0;

      if (app && app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }

      const input = document.getElementById('ol-status-input');
      if (input) {
        input.value = '';
      }
      const memoBtnLabel = document.getElementById('ol-toggle-memo-label');
      if (memoBtnLabel) {
        memoBtnLabel.textContent = this._getMemoBtnLabelText();
      }
      const clearBtn = document.getElementById('ol-memo-clear-btn');
      if (clearBtn) {
        clearBtn.classList.add('hidden');
      }
      document.querySelectorAll('#ocean-lounge-bar .ol-status-chip').forEach(btn => {
        btn.classList.remove('active');
      });

      if (app && app.playerLabel && app.playerLabel.bubble && this._showingPersistentStatusBubble) {
        this._showingPersistentStatusBubble = false;
        app.playerLabel.bubbleTimer = 0;
        app.playerLabel.bubble.style.display = 'none';
      }

      if (app && !app.isChillMode && app.online && typeof app.online.sendAction === 'function') {
        this._hasBroadcastedStatus = false;
        const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
        app.online.sendAction('pet', 'ol_clear', curSpace, '');
      }
    },

    _renderPlayerStatusOverhead(force = false) {
      const app = this.app;
      if (!app || !app.playerLabel || !this.activeStatusText || !this.isSeatedInLounge()) return;
      const mins = Math.max(1, Math.floor(this.statusElapsedSec / 60) + 1);
      if (!force && mins === this.statusLastRenderedMin && app.playerLabel.bubbleTimer > 5) {
        return;
      }
      this.statusLastRenderedMin = mins;
      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      const localMemo = localizePresetStatusMemo(this.activeStatusText);
      const formatted = isEn
        ? `${localMemo} · ${mins}m`
        : (isJa ? `${localMemo} · ${mins}分目` : `${localMemo} · ${mins}분째`);

      this._showingPersistentStatusBubble = true;
      if (force || app.playerLabel._lastMainText !== formatted) {
        app.showSpeechBubble(app.playerLabel, formatted, 95.0);
      } else {
        app.playerLabel.bubbleTimer = 95.0;
      }
    },

    // [과제 1] 공개 흔적 남기기는 유령 캐릭터가 아니라 의자 앞 모래사장에 3D 조개편지만 깔끔하게 배치
    saveOceanLoungeTrace(statusText, isManualClick = false) {
      const app = this.app;
      if (!app || !app.world) return;
      const text = String(statusText || this.activeStatusText || '').trim().slice(0, 18);
      if (!text) return;
      if (this.lastSavedTraceText === text && !isManualClick) return;
      this.lastSavedTraceText = text;

      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      const myName = String(
        (app.player && app.player.config && app.player.config.name) ||
        (isEn ? 'Ocean Diver' : (isJa ? 'きらめきダイバー' : '윤슬다이버'))
      ).trim().slice(0, 16);

      const nowMs = Date.now();
      const shellId = `sh_ol_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const seat = app.lyingOnPublicSunbed;
      const baseX = seat ? seat.worldX : (app.playerPos ? app.playerPos.x : 0);
      const baseZ = seat ? (seat.worldZ + 1.15) : (app.playerPos ? app.playerPos.z + 1.15 : 12.8);

      let dropX = baseX;
      let dropZ = baseZ;
      if (typeof app._canPlaceShellLetterHere === 'function' && !app._canPlaceShellLetterHere(dropX, dropZ)) {
        if (typeof app.world.findSafeShellLetterPosition === 'function') {
          const safePos = app.world.findSafeShellLetterPosition(dropX, dropZ);
          if (safePos) {
            dropX = safePos.x;
            dropZ = safePos.z;
          }
        }
      }

      const placed = typeof app.world.dropBeachShell === 'function'
        ? app.world.dropBeachShell(dropX, dropZ, 0, true, Math.random() * Math.PI * 2, {
            id: shellId,
            message: text,
            author: myName,
            topic: 'ocean_lounge',
            likes: 0,
            isRead: false,
            createdAt: nowMs,
            expiresAt: nowMs + 72 * 3600 * 1000
          })
        : null;

      const apiBase = typeof app._getShellApiBase === 'function' ? app._getShellApiBase() : '';
      if (apiBase && typeof app._buildShellApiHeaders === 'function') {
        fetch(`${apiBase}/api/shell-letters`, {
          method: 'POST',
          headers: app._buildShellApiHeaders(true),
          body: JSON.stringify({
            id: (placed && placed.id) || shellId,
            message: text,
            topic: 'ocean_lounge',
            authorName: myName,
            room: (app.online && (app.online.room || app.online.roomId)) || 'island-1'
          })
        }).catch(() => {});
      }

      if (placed && app.online && typeof app.online.sendShellDrop === 'function') {
        app.online.sendShellDrop({
          id: placed.id,
          x: placed.x,
          z: placed.z,
          kindIndex: placed.kindIndex || 0,
          rotY: placed.rotY || 0,
          message: text,
          author: myName,
          topic: 'ocean_lounge',
          likes: 0,
          createdAt: nowMs,
          expiresAt: placed.expiresAt
        });
      }

      if (app.sound && typeof app.sound.playTreasureChime === 'function') {
        app.sound.playTreasureChime(app.playerPos);
      }
      if (app.creaturesMgr && app.playerPos) {
        app.creaturesMgr.spawnHeartBubbles(app.playerPos, 5, true);
      }
      if (typeof app.showToast === 'function') {
        app.showToast(
          '',
          isEn
            ? 'Left your trace shell letter on the sand!'
            : (isJa ? 'チェアの前の砂浜に痕跡の貝殻の手紙を残しました' : '의자 앞 모래사장에 내 흔적 조개편지를 남겼어요'),
          '',
          2800
        );
      }
    },

    // =====================================================================
    // 오션뷰 좌석 조회 (강제 자동 배치 없이 현재 배치된 publicSunbeds 그대로 참조) & ?seat= 자동 착석
    // =====================================================================
    getOceanViewFirstRowSeats() {
      const app = this.app;
      if (!app || !app.world) return [];
      const allSunbeds = Array.isArray(app.world.publicSunbeds)
        ? app.world.publicSunbeds.filter(Boolean)
        : [];
      const firstRow = allSunbeds.filter(s => s && s.isOceanViewFirstRow);
      const list = firstRow.length > 0 ? firstRow.slice() : allSunbeds.slice();
      list.sort((a, b) => (a.oceanRowSlot ?? 0) - (b.oceanRowSlot ?? 0));
      return list;
    },

    sitAtOceanRowSlot(preferredSlot = 2) {
      const app = this.app;
      if (!app || !app.world) return false;
      if (app.activeSpace !== 'public') {
        app.enterSpace('public', { silentToast: true });
      }
      const seats = this.getOceanViewFirstRowSeats();
      if (seats.length === 0) return false;

      let chosen = seats.find(s => s.oceanRowSlot === preferredSlot) || seats[Math.min(seats.length - 1, Math.max(0, preferredSlot))];
      if (chosen && typeof app._findSeatOccupantAt === 'function' && app._findSeatOccupantAt(chosen.worldX, chosen.worldZ, 0.82)) {
        let bestAlt = null;
        let bestDiff = 99;
        for (let i = 0; i < seats.length; i++) {
          const s = seats[i];
          if (!app._findSeatOccupantAt(s.worldX, s.worldZ, 0.82)) {
            const diff = Math.abs((s.oceanRowSlot ?? i) - preferredSlot);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestAlt = s;
            }
          }
        }
        if (bestAlt) chosen = bestAlt;
      }
      if (!chosen) return false;

      app.lieOnPublicSunbed(chosen);
      return true;
    },

    // =====================================================================
    // [과제 1] 반투명 유령 잔상 다이버(ghostDivers) 3D 캐릭터 스폰 완전 제거
    // =====================================================================
    refreshGhostDivers() {
      this._clearAllGhostDivers();
    },

    _clearAllGhostDivers() {
      const app = this.app;
      if (Array.isArray(this.ghostDivers) && this.ghostDivers.length > 0) {
        for (let i = 0; i < this.ghostDivers.length; i++) {
          const g = this.ghostDivers[i];
          if (!g) continue;
          if (g.char && g.char.group && app && app.scene) {
            app.scene.remove(g.char.group);
          }
          if (g.label) {
            if (g.label.wrap && g.label.wrap.parentNode) {
              g.label.wrap.parentNode.removeChild(g.label.wrap);
            }
            if (app && Array.isArray(app.labelItems)) {
              const idx = app.labelItems.indexOf(g.label);
              if (idx >= 0) app.labelItems.splice(idx, 1);
            }
          }
        }
      }
      this.ghostDivers = [];
    },

    _syncGhostDiversVisibility() {
      this._clearAllGhostDivers();
    },

    yieldSeatForPlayer() {
      this._clearAllGhostDivers();
    },

    closeGhostPopover() {},

    handleCanvasTap() {
      if (!this.app || this.app.activeSpace !== 'public') return false;
      if (this.memoDrawerOpen) {
        this.toggleMemoDrawer(false);
      }
      if (this.skipGame.active && !this.skipGame.sinking) {
        this.tryHitStoneSkip();
        return true;
      }
      return false;
    },

    onMyShellLettersLoaded(data) {
      if (!data || !this.app) return;
      const app = this.app;
      const letters = Array.isArray(data.letters) ? data.letters : [];
      const totalLikes = letters.reduce((acc, it) => acc + Math.max(0, Math.floor(Number(it && it.likes) || 0)), 0);

      let localKnown = -1;
      let hasLocalRecord = false;
      try {
        const raw = localStorage.getItem(STORAGE_KEY_KNOWN_SHELL_LIKES);
        if (raw !== null) {
          hasLocalRecord = true;
          localKnown = Math.max(0, Math.floor(Number(raw) || 0));
        }
      } catch (e) {}

      let profileKnown = -1;
      let hasProfileRecord = false;
      if (app.savedProfile && Number.isFinite(Number(app.savedProfile.lastKnownShellLikes))) {
        hasProfileRecord = true;
        profileKnown = Math.max(0, Math.floor(Number(app.savedProfile.lastKnownShellLikes)));
      }
      let appKnown = -1;
      let hasAppRecord = false;
      if (Number.isFinite(Number(app.lastKnownShellLikes))) {
        hasAppRecord = true;
        appKnown = Math.max(0, Math.floor(Number(app.lastKnownShellLikes)));
      }

      const hasAnyBaseline = hasLocalRecord || hasProfileRecord || hasAppRecord;
      const prevKnown = Math.max(0, localKnown, profileKnown, appKnown);
      const nextKnown = Math.max(prevKnown, totalLikes);

      app.lastKnownShellLikes = nextKnown;
      if (app.savedProfile && typeof app.savedProfile === 'object') {
        app.savedProfile.lastKnownShellLikes = nextKnown;
      }
      try {
        localStorage.setItem(STORAGE_KEY_KNOWN_SHELL_LIKES, String(nextKnown));
      } catch (e) {}

      if (!hasAnyBaseline) {
        if (typeof app._saveUserProfile === 'function') {
          app._saveUserProfile();
        }
        return;
      }

      if (totalLikes > prevKnown) {
        const delta = totalLikes - prevKnown;
        const bonus = Math.min(10, delta * 2);
        if (typeof app.addTreasure === 'function') {
          app.addTreasure('starsand', bonus, true);
        } else if (typeof app._saveUserProfile === 'function') {
          app._saveUserProfile();
        }
        const lang = getLang();
        const isEn = lang === 'en';
        const isJa = lang === 'ja';
        app.showToast(
          '',
          isEn
            ? `While you were away, ${delta} divers empathized with your trace! (Starsand +${bonus})`
            : (isJa
              ? `席を外している間にダイバー${delta}人があなたの痕跡に共感しました！（星の砂 +${bonus}）`
              : `자리 비운 사이 다이버 ${delta}명이 내 흔적에 공감하고 갔어요! (별모래 +${bonus})`),
          '',
          4800
        );
      } else if (nextKnown > profileKnown && typeof app._saveUserProfile === 'function') {
        app._saveUserProfile();
      }
    },

    _disposeRemoteSkip(peerId) {
      if (!peerId || !this.remoteSkips) return;
      const rsg = this.remoteSkips.get(peerId);
      if (!rsg) return;
      const app = this.app;
      if (rsg.stoneMesh && app && app.scene) {
        app.scene.remove(rsg.stoneMesh);
      }
      rsg.stoneMesh = null;
      if (Array.isArray(rsg.trailDrops)) {
        for (let i = 0; i < rsg.trailDrops.length; i++) {
          const td = rsg.trailDrops[i];
          if (!td) continue;
          if (td.mesh && app && app.scene) {
            app.scene.remove(td.mesh);
          }
          if (td.mat && typeof td.mat.dispose === 'function') {
            td.mat.dispose();
          }
        }
      }
      rsg.trailDrops = [];
      this.remoteSkips.delete(peerId);
    },

    _clearAllRemoteSkips() {
      if (!this.remoteSkips || this.remoteSkips.size === 0) return;
      const keys = Array.from(this.remoteSkips.keys());
      for (let i = 0; i < keys.length; i++) {
        this._disposeRemoteSkip(keys[i]);
      }
    },

    _createRemoteSkipVisuals(startX, startY, startZ) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return null;
      this._ensureNaturalPebbleAssets();

      const stoneGroup = new THREE.Group();
      const pebbleMesh = new THREE.Mesh(this._pebbleGeo, this._sharedPebbleMat);
      pebbleMesh.rotation.z = 0.07;
      stoneGroup.add(pebbleMesh);
      stoneGroup.position.set(startX, startY, startZ);
      app.scene.add(stoneGroup);

      const trailDrops = [];
      for (let i = 0; i < 4; i++) {
        const dropMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.0,
          depthWrite: false
        });
        const dropMesh = new THREE.Mesh(this._trailDropGeo, dropMat);
        dropMesh.visible = false;
        app.scene.add(dropMesh);
        trailDrops.push({
          mesh: dropMesh,
          mat: dropMat,
          x: startX,
          y: startY,
          z: startZ,
          active: false
        });
      }
      return { stoneMesh: stoneGroup, trailDrops };
    },

    onRemoteAction(peer, actionCode, extraText) {
      if (!actionCode) return false;
      const isSkipAction = actionCode.indexOf('ol_sk_') === 0;
      const isOlAction =
        isSkipAction ||
        actionCode === 'ol_clear' ||
        actionCode === 'ol_status' ||
        actionCode.indexOf('ol_chill_') === 0 ||
        actionCode.indexOf('ol_chillf_') === 0 ||
        actionCode.indexOf('ol_st_') === 0;
      if (!isOlAction) return false;

      if (!peer || !this.app || (typeof this.app._isPeerInSameSpace === 'function' && !this.app._isPeerInSameSpace(peer))) {
        return true;
      }

      if (isSkipAction) {
        if (this.app.activeSpace !== 'public' || !this.app.scene || !peer.char || !peer.char.group) {
          return true;
        }
        const peerKey = peer.id || (peer.cfg && peer.cfg.name) || 'peer';
        const peerPos = peer.char.group.position;

        const throwMatch = /^ol_sk_t_([mp]\d+)_([mp]\d+)$/.exec(actionCode);
        if (throwMatch) {
          this._disposeRemoteSkip(peerKey);
          const startX = peerPos.x || 0;
          const startY = (peerPos.y || 0.35) + 0.52;
          const startZ = (peerPos.z || 14.0) + 0.45;
          const endX = decCoord(throwMatch[1]);
          const endZ = decCoord(throwMatch[2]);
          const visuals = this._createRemoteSkipVisuals(startX, startY, startZ);
          if (visuals) {
            this.remoteSkips.set(peerKey, {
              peerId: peerKey,
              startX,
              startY,
              startZ,
              endX,
              endZ,
              peakY: 1.32,
              arcElapsed: 0,
              arcDuration: 0.86,
              sinking: false,
              sinkTimer: 0,
              stoneMesh: visuals.stoneMesh,
              trailDrops: visuals.trailDrops,
              trailSampleTimer: 0,
              lastPacketAt: typeof performance !== 'undefined' ? performance.now() : Date.now()
            });
          }
          return true;
        }

        const bounceMatch = /^ol_sk_b_(\d{1,3})_([01])_([mp]\d+)_([mp]\d+)$/.exec(actionCode);
        if (bounceMatch) {
          const combo = Math.max(1, Math.min(999, Number(bounceMatch[1]) || 1));
          const isPerfect = bounceMatch[2] === '1';
          const nextEndX = decCoord(bounceMatch[3]);
          const nextEndZ = decCoord(bounceMatch[4]);

          let rsg = this.remoteSkips.get(peerKey);
          const hitX = rsg ? rsg.endX : (peerPos.x || 0);
          const hitZ = rsg ? rsg.endZ : 16.5;

          this._spawnWaterSkipRippleAndSplash(hitX, hitZ, isPerfect);

          if (peer.label && typeof this.app.showSpeechBubble === 'function') {
            const lang = getLang();
            const isEn = lang === 'en';
            const isJa = lang === 'ja';
            const bubbleMsg = isPerfect
              ? (isEn ? `Perfect! ${combo} Hits!` : (isJa ? `パーフェクト！ ${combo}連打！` : `퍼펙트! ${combo}연타!`))
              : (isEn ? `${combo} Hits!` : (isJa ? `${combo}連打！` : `${combo}연타!`));
            this.app.showSpeechBubble(peer.label, bubbleMsg, 1.6);
          }

          if (!rsg || !rsg.stoneMesh) {
            this._disposeRemoteSkip(peerKey);
            const visuals = this._createRemoteSkipVisuals(hitX, 0.04, hitZ);
            if (visuals) {
              rsg = {
                peerId: peerKey,
                startX: hitX,
                startY: 0.04,
                startZ: hitZ,
                endX: nextEndX,
                endZ: nextEndZ,
                peakY: Math.max(0.32, 0.92 - combo * 0.042),
                arcElapsed: 0,
                arcDuration: Math.max(0.45, 0.84 - combo * 0.032),
                sinking: false,
                sinkTimer: 0,
                stoneMesh: visuals.stoneMesh,
                trailDrops: visuals.trailDrops,
                trailSampleTimer: 0,
                lastPacketAt: typeof performance !== 'undefined' ? performance.now() : Date.now()
              };
              this.remoteSkips.set(peerKey, rsg);
            }
          } else {
            rsg.startX = hitX;
            rsg.startY = 0.04;
            rsg.startZ = hitZ;
            rsg.endX = nextEndX;
            rsg.endZ = nextEndZ;
            rsg.peakY = Math.max(0.32, 0.92 - combo * 0.042);
            rsg.arcElapsed = 0;
            rsg.arcDuration = Math.max(0.45, 0.84 - combo * 0.032);
            rsg.sinking = false;
            rsg.sinkTimer = 0;
            rsg.lastPacketAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
          }
          return true;
        }

        const sinkMatch = /^ol_sk_s_(\d{1,3})_([mp]\d+)_([mp]\d+)$/.exec(actionCode);
        if (sinkMatch) {
          const sx = decCoord(sinkMatch[2]);
          const sz = decCoord(sinkMatch[3]);
          this._spawnWaterSkipRippleAndSplash(sx, sz, false);

          const rsg = this.remoteSkips.get(peerKey);
          if (rsg) {
            if (rsg.stoneMesh) {
              rsg.stoneMesh.position.set(sx, 0.03, sz);
            }
            rsg.sinking = true;
            rsg.sinkTimer = 0.35;
          }
          return true;
        }

        return true;
      }

      if (!peer.label) return true;

      if (actionCode === 'ol_clear') {
        peer.label.bubbleTimer = 0;
        if (peer.label.bubble) {
          peer.label.bubble.style.display = 'none';
        }
        return true;
      }

      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      const rawMemo = String(extraText || '').trim().slice(0, 18);
      const memo = localizePresetStatusMemo(rawMemo);

      const chillMatch = /^ol_chill_(\d+)$/.exec(actionCode);
      if (chillMatch) {
        const remMin = Math.max(1, Number(chillMatch[1]) || 1);
        const text = memo
          ? (isEn ? `${memo} · Chill ${remMin}m` : (isJa ? `${memo} · 海ぼーっと ${remMin}分` : `${memo} · 물멍 ${remMin}분`))
          : (isEn ? `Quietly Chilling · ${remMin}m` : (isJa ? `静かに海ぼーっと中 · ${remMin}分` : `조용히 물멍 중 · ${remMin}분`));
        this.app.showSpeechBubble(peer.label, text, 65.0);
        return true;
      }

      const chillFreeMatch = /^ol_chillf_(\d+)$/.exec(actionCode);
      if (chillFreeMatch) {
        const text = memo
          ? (isEn ? `${memo} · Chilling` : (isJa ? `${memo} · 海ぼーっと中` : `${memo} · 물멍 중`))
          : (isEn ? `Quietly Chilling` : (isJa ? `静かに海ぼーっと中` : `조용히 물멍 중`));
        this.app.showSpeechBubble(peer.label, text, 65.0);
        return true;
      }

      if (actionCode.indexOf('ol_st_') === 0 || actionCode === 'ol_status') {
        const mins = actionCode.indexOf('ol_st_') === 0
          ? Math.max(1, Number(actionCode.slice(6)) || 1)
          : 1;
        if (memo) {
          this.app.showSpeechBubble(
            peer.label,
            isEn ? `${memo} · ${mins}m` : (isJa ? `${memo} · ${mins}分目` : `${memo} · ${mins}분째`),
            65.0
          );
        }
        return true;
      }

      return false;
    },

    // =====================================================================
    // [과제 2] 자연 조약돌 3D 스컬프팅 + 물방울 잔상 트레일 + 수면 물결 과녁 링 + 2중 파문·스플래시
    // =====================================================================
    _ensureNaturalPebbleAssets() {
      const THREE = window.THREE;
      if (!THREE) return;

      if (!this._pebbleBakedTex && window.Game && typeof window.Game.createBakedTexture === 'function') {
        this._pebbleBakedTex = window.Game.createBakedTexture(128, 128, (ctx) => {
          const g = ctx.createRadialGradient(54, 48, 8, 64, 64, 72);
          g.addColorStop(0.0, '#f5ebe0');
          g.addColorStop(0.55, '#e3d5ca');
          g.addColorStop(1.0, '#d6ccc2');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 128, 128);

          // 자연 조약돌의 미세한 광물 잔점과 따뜻한 모래 결
          const dotColors = ['rgba(140, 122, 107, 0.22)', 'rgba(255, 252, 247, 0.35)', 'rgba(168, 150, 136, 0.18)'];
          for (let i = 0; i < 64; i++) {
            const px = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 124 + 2;
            const py = (Math.cos(i * 78.233) * 0.5 + 0.5) * 124 + 2;
            const pr = 0.8 + (i % 3) * 0.65;
            ctx.fillStyle = dotColors[i % dotColors.length];
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      if (!this._pebbleGeo) {
        const geo = new THREE.SphereGeometry(0.22, 24, 16);
        geo.scale(1.18, 0.32, 0.94);
        const posAttr = geo.attributes && geo.attributes.position;
        if (posAttr) {
          for (let i = 0; i < posAttr.count; i++) {
            let vx = posAttr.getX(i);
            let vy = posAttr.getY(i);
            let vz = posAttr.getZ(i);
            const asym = 1.0 + 0.055 * Math.sin(vx * 9.0 + vz * 7.0) + 0.035 * Math.cos(vz * 11.0);
            vx *= asym;
            vz *= (1.0 + 0.045 * Math.cos(vx * 8.0));
            if (vy < 0) vy *= 0.78;
            posAttr.setXYZ(i, vx, vy, vz);
          }
          posAttr.needsUpdate = true;
          geo.computeVertexNormals();
        }
        this._pebbleGeo = geo;
      }

      if (!this._trailDropGeo) {
        this._trailDropGeo = new THREE.SphereGeometry(0.045, 8, 8);
      }

      if (!this._sharedPebbleMat) {
        this._sharedPebbleMat = new THREE.MeshStandardMaterial({
          color: 0xf5ebe0,
          map: this._pebbleBakedTex || null,
          roughness: 0.34,
          metalness: 0.04
        });
      }

      if (!this._sharedInnerRippleGeo) {
        this._sharedInnerRippleGeo = new THREE.RingGeometry(0.10, 0.22, 32);
        this._sharedInnerRippleGeo.rotateX(-Math.PI / 2);
      }

      if (!this._sharedOuterRippleGeo) {
        this._sharedOuterRippleGeo = new THREE.RingGeometry(0.18, 0.28, 32);
        this._sharedOuterRippleGeo.rotateX(-Math.PI / 2);
      }
    },

    _ensureTargetRingsOnWater(x, z) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return;
      const sg = this.skipGame;

      if (!sg.targetGroup) {
        const group = new THREE.Group();

        // 안쪽 목표 링 (반지름 0.38 ~ 0.46 진주·샴페인 골드빛)
        const innerGeo = new THREE.RingGeometry(0.38, 0.46, 36);
        innerGeo.rotateX(-Math.PI / 2);
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0.76,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const innerMesh = new THREE.Mesh(innerGeo, innerMat);

        // 바깥쪽 수축 링 (기준 반지름 1.0 -> scale로 1.35m에서 0.15m로 수축)
        const outerGeo = new THREE.RingGeometry(0.93, 1.0, 40);
        outerGeo.rotateX(-Math.PI / 2);
        const outerMat = new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const outerMesh = new THREE.Mesh(outerGeo, outerMat);

        group.add(innerMesh);
        group.add(outerMesh);
        sg.targetGroup = group;
        sg.targetInnerRing = innerMesh;
        sg.targetInnerMat = innerMat;
        sg.targetOuterRing = outerMesh;
        sg.targetOuterMat = outerMat;
      }

      if (!sg.targetGroup.parent) {
        app.scene.add(sg.targetGroup);
      }
      sg.targetGroup.visible = true;
      sg.targetGroup.position.set(x, 0.035, z);
      if (sg.targetOuterRing) {
        sg.targetOuterRing.scale.setScalar(1.35);
      }
    },

    startStoneSkip() {
      if (!this.canStoneSkipOnCurrentSeat()) return;
      const app = this.app;
      if (!app || !app.world || !app.scene || !this.isSeatedInLounge()) return;
      const THREE = window.THREE;
      if (!THREE) return;

      if (this.skipGame.closingGaugeTimer) {
        clearTimeout(this.skipGame.closingGaugeTimer);
        this.skipGame.closingGaugeTimer = null;
      }

      if (app && typeof app.clearCarriedMarshmallow === 'function') {
        app.clearCarriedMarshmallow(true);
      }
      this._stopStoneSkip(true);
      this._ensureNaturalPebbleAssets();

      if (app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playStoneSkipThrow === 'function') {
          app.sound.playStoneSkipThrow(0);
        } else {
          app.sound.playPop();
        }
      }

      const sg = this.skipGame;
      sg.active = true;
      if (typeof app._syncMinigameTop5HudUI === 'function') {
        app._syncMinigameTop5HudUI();
      }
      sg.combo = 0;
      sg.sinking = false;
      sg.sinkTimer = 0;
      sg.hitConsumedThisArc = false;
      sg.arcElapsed = 0;
      sg.arcDuration = 0.86;
      sg.trailSampleTimer = 0;

      const px = app.playerPos ? app.playerPos.x : 0;
      const py = app.playerPos ? app.playerPos.y : 0.35;
      const pz = app.playerPos ? app.playerPos.z : 11.75;

      sg.startX = px;
      sg.startY = py + 0.52;
      sg.startZ = pz + 0.45;
      sg.endX = px + (Math.random() - 0.5) * 0.36;
      sg.endZ = 16.5;
      sg.peakY = 1.32;

      this._configureGaugeForCombo(0);

      const stoneGroup = new THREE.Group();
      const pebbleMesh = new THREE.Mesh(this._pebbleGeo, this._sharedPebbleMat);
      pebbleMesh.rotation.z = 0.07;
      stoneGroup.add(pebbleMesh);
      stoneGroup.position.set(sg.startX, sg.startY, sg.startZ);
      app.scene.add(stoneGroup);
      sg.stoneMesh = stoneGroup;

      // 뒤쪽 4개의 반투명 물방울 잔상 트레일 구체 생성
      sg.trailDrops = [];
      for (let i = 0; i < 4; i++) {
        const dropMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.0,
          depthWrite: false
        });
        const dropMesh = new THREE.Mesh(this._trailDropGeo, dropMat);
        dropMesh.visible = false;
        app.scene.add(dropMesh);
        sg.trailDrops.push({
          mesh: dropMesh,
          mat: dropMat,
          x: sg.startX,
          y: sg.startY,
          z: sg.startZ,
          active: false
        });
      }

      this._ensureTargetRingsOnWater(sg.endX, sg.endZ);

      if (app.online && typeof app.online.sendAction === 'function') {
        const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
        app.online.sendAction('pet', `ol_sk_t_${encCoord(sg.endX)}_${encCoord(sg.endZ)}`, curSpace);
      }

      const pillRow = document.getElementById('ol-pill-row');
      const capsule = document.getElementById('ol-skip-capsule');
      if (pillRow) pillRow.classList.add('hidden');
      if (capsule) capsule.classList.remove('hidden');
      this._updateSkipGaugeDOM();
    },

    _configureGaugeForCombo(combo) {
      const sg = this.skipGame;
      const center = 0.74;
      const halfWidth = Math.max(0.062, 0.165 - combo * 0.0095);
      const perfHalf = Math.max(0.024, halfWidth * 0.36);
      sg.goldStart = Math.max(0.45, center - halfWidth);
      sg.goldEnd = Math.min(0.94, center + halfWidth);
      sg.perfectStart = center - perfHalf;
      sg.perfectEnd = center + perfHalf;
      sg.pointerPos = 0;

      const goldEl = document.getElementById('ol-skip-gold-zone');
      const perfEl = document.getElementById('ol-skip-perfect-zone');
      if (goldEl) {
        goldEl.style.left = `${(sg.goldStart * 100).toFixed(1)}%`;
        goldEl.style.width = `${((sg.goldEnd - sg.goldStart) * 100).toFixed(1)}%`;
      }
      if (perfEl) {
        perfEl.style.left = `${(sg.perfectStart * 100).toFixed(1)}%`;
        perfEl.style.width = `${((sg.perfectEnd - sg.perfectStart) * 100).toFixed(1)}%`;
      }
    },

    _updateSkipGaugeDOM() {
      const sg = this.skipGame;
      const pointerEl = document.getElementById('ol-skip-pointer');
      const badgeEl = document.getElementById('ol-skip-combo-badge');
      if (pointerEl) {
        const pct = Math.max(0, Math.min(100, sg.pointerPos * 100));
        pointerEl.style.left = `${pct.toFixed(1)}%`;
      }
      if (badgeEl && !sg.sinking) {
        const lang = getLang();
        const isEn = lang === 'en';
        const isJa = lang === 'ja';
        if (sg.combo === 0) {
          badgeEl.textContent = isEn ? 'Ready' : (isJa ? '準備' : '준비');
        } else {
          badgeEl.textContent = isEn ? `${sg.combo} Hits!` : (isJa ? `${sg.combo}連打！` : `${sg.combo}연타!`);
        }
      }
    },

    tryHitStoneSkip() {
      const sg = this.skipGame;
      const app = this.app;
      if (!sg.active || sg.sinking || sg.hitConsumedThisArc || !app) return;

      const p = sg.pointerPos;
      if (p >= sg.goldStart && p <= sg.goldEnd) {
        sg.hitConsumedThisArc = true;
        const isPerfect = (p >= sg.perfectStart && p <= sg.perfectEnd);
        const addHits = isPerfect ? 2 : 1;
        sg.combo += addHits;
        if (app.isLoggedInAccount && app.isLoggedInAccount()) {
          const lb = typeof app._ensureMinigameLeaderboardsState === 'function' ? app._ensureMinigameLeaderboardsState() : null;
          const curBest = (lb && lb.myBest && lb.myBest.skip && Number(lb.myBest.skip.bestScore)) || 0;
          if (sg.combo > curBest) {
            if (sg.combo % 5 === 0 && typeof app.submitMinigameRecord === 'function') {
              app.submitMinigameRecord('skip', sg.combo);
            } else if (typeof app.submitMinigameRecordDebounced === 'function') {
              app.submitMinigameRecordDebounced('skip', sg.combo, 1200);
            }
          }
        }

        const hitX = sg.endX;
        const hitZ = sg.endZ;
        this._spawnWaterSkipRippleAndSplash(hitX, hitZ, isPerfect);

        if (app.sound) {
          app.sound.ensureReady();
          const pxRef = app.playerPos ? app.playerPos.x : 0;
          const skipPan = Math.max(-0.22, Math.min(0.22, (hitX - pxRef) * 0.10));
          if (typeof app.sound.playStoneSkipBounce === 'function') {
            app.sound.playStoneSkipBounce(sg.combo, isPerfect, skipPan);
          } else {
            app.sound.playPop();
          }
        }

        const lang = getLang();
        const isEn = lang === 'en';
        const isJa = lang === 'ja';
        const bubbleMsg = isPerfect
          ? (isEn ? `Perfect! ${sg.combo} Hits!` : (isJa ? `パーフェクト！ ${sg.combo}連打！` : `퍼펙트! ${sg.combo}연타!`))
          : (isEn ? `${sg.combo} Hits!` : (isJa ? `${sg.combo}連打！` : `${sg.combo}연타!`));
        if (app.playerLabel) {
          app.showSpeechBubble(app.playerLabel, bubbleMsg, 1.6);
        }
        if (sg.combo >= 3 && typeof app.triggerMyFishLoungeCheerAndGrowth === 'function') {
          app.triggerMyFishLoungeCheerAndGrowth('skip', sg.combo);
        }

        sg.startX = hitX;
        sg.startY = 0.04;
        sg.startZ = hitZ;
        const stepZ = Math.max(1.85, 3.4 - sg.combo * 0.12);
        sg.endX = hitX + (Math.random() - 0.5) * 0.52;
        sg.endZ = Math.min(44.5, hitZ + stepZ);
        sg.peakY = Math.max(0.32, 0.92 - sg.combo * 0.042);
        sg.arcElapsed = 0;
        sg.arcDuration = Math.max(0.45, 0.84 - sg.combo * 0.032);
        sg.hitConsumedThisArc = false;

        this._ensureTargetRingsOnWater(sg.endX, sg.endZ);
        this._configureGaugeForCombo(sg.combo);
        this._updateSkipGaugeDOM();

        if (app.online && typeof app.online.sendAction === 'function') {
          const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
          app.online.sendAction('pet', `ol_sk_b_${Math.min(999, sg.combo)}_${isPerfect ? 1 : 0}_${encCoord(sg.endX)}_${encCoord(sg.endZ)}`, curSpace);
        }
      } else {
        this._triggerStoneSink();
      }
    },

    _triggerStoneSink() {
      const sg = this.skipGame;
      const app = this.app;
      if (!sg.active || sg.sinking) return;
      sg.sinking = true;
      sg.sinkTimer = 0.35;
      if (sg.targetGroup) {
        sg.targetGroup.visible = false;
      }
      const sx = sg.stoneMesh ? sg.stoneMesh.position.x : sg.endX;
      const sz = sg.stoneMesh ? sg.stoneMesh.position.z : sg.endZ;
      this._spawnWaterSkipRippleAndSplash(sx, sz, false);
      if (app && app.online && typeof app.online.sendAction === 'function') {
        const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
        app.online.sendAction('pet', `ol_sk_s_${Math.min(999, sg.combo)}_${encCoord(sx)}_${encCoord(sz)}`, curSpace);
      }
      if (app && app.sound) {
        const pxRef = app.playerPos ? app.playerPos.x : 0;
        const sinkPan = Math.max(-0.22, Math.min(0.22, (sx - pxRef) * 0.10));
        if (typeof app.sound.playStoneSkipFinish === 'function') {
          app.sound.playStoneSkipFinish(sg.combo, sinkPan);
        } else if (typeof app.sound.playSoftBubble === 'function') {
          app.sound.playSoftBubble(0.15, { x: sx, y: 0.02, z: sz });
        }
      }
      const badgeEl = document.getElementById('ol-skip-combo-badge');
      if (badgeEl) {
        const lang = getLang();
        const isEn = lang === 'en';
        const isJa = lang === 'ja';
        badgeEl.textContent = sg.combo > 0
          ? (isEn ? `${sg.combo} Hits!` : (isJa ? `${sg.combo}連打！` : `${sg.combo}연타!`))
          : (isEn ? 'Plop!' : (isJa ? 'ぽちゃん！' : '퐁당!'));
      }
    },

    _spawnWaterSkipRippleAndSplash(x, z, isGolden = false) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return;
      this._ensureNaturalPebbleAssets();

      // 1) 속도와 크기가 다른 2중 동심원 물결 파문 (공유 지오메트리 재사용 + 일회성 머티리얼은 만료 시 dispose)
      const innerMat = new THREE.MeshBasicMaterial({
        color: isGolden ? 0xfef08a : 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const innerMesh = new THREE.Mesh(this._sharedInnerRippleGeo, innerMat);
      innerMesh.position.set(x, 0.038, z);
      app.scene.add(innerMesh);
      this.skipGame.ripples.push({
        mesh: innerMesh,
        mat: innerMat,
        age: 0,
        maxAge: isGolden ? 0.85 : 0.72,
        maxScale: 5.2
      });

      const outerMat = new THREE.MeshBasicMaterial({
        color: isGolden ? 0x7dd3fc : 0xe0f2fe,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const outerMesh = new THREE.Mesh(this._sharedOuterRippleGeo, outerMat);
      outerMesh.position.set(x, 0.034, z);
      app.scene.add(outerMesh);
      this.skipGame.ripples.push({
        mesh: outerMesh,
        mat: outerMat,
        age: 0,
        maxAge: isGolden ? 1.15 : 0.96,
        maxScale: 8.4
      });

      // 2) 위로 톡 튀어 올랐다가 중력으로 수면에 떨어지는 작은 물방울 스플래시 입자 6개
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const spd = 0.75 + Math.random() * 0.75;
        const dropMat = new THREE.MeshBasicMaterial({
          color: isGolden ? 0xfef9c3 : 0xe0f2fe,
          transparent: true,
          opacity: 0.88,
          depthWrite: false
        });
        const dropMesh = new THREE.Mesh(this._trailDropGeo, dropMat);
        dropMesh.position.set(x, 0.06, z);
        dropMesh.scale.setScalar(0.75 + Math.random() * 0.35);
        app.scene.add(dropMesh);
        this.skipGame.splashDrops.push({
          mesh: dropMesh,
          mat: dropMat,
          vx: Math.cos(ang) * spd,
          vy: 1.9 + Math.random() * 1.15,
          vz: Math.sin(ang) * spd,
          age: 0,
          maxAge: 0.52 + Math.random() * 0.16
        });
      }
    },

    _finishStoneSkipRound() {
      const sg = this.skipGame;
      const app = this.app;
      const finalCombo = sg.combo;

      sg.active = false;
      sg.sinking = false;
      if (sg.stoneMesh && app && app.scene) {
        app.scene.remove(sg.stoneMesh);
      }
      sg.stoneMesh = null;

      if (sg.targetGroup) {
        sg.targetGroup.visible = false;
      }
      for (let i = 0; i < sg.trailDrops.length; i++) {
        const td = sg.trailDrops[i];
        if (td) {
          if (td.mesh && app && app.scene) {
            app.scene.remove(td.mesh);
          }
          if (td.mat && typeof td.mat.dispose === 'function') {
            td.mat.dispose();
          }
        }
      }
      sg.trailDrops = [];

      // 라운드 종료 1.05초 뒤 캡슐 게이지가 닫히고 원래 알약 버튼 2개로 복귀
      if (sg.closingGaugeTimer) clearTimeout(sg.closingGaugeTimer);
      sg.closingGaugeTimer = setTimeout(() => {
        sg.closingGaugeTimer = null;
        if (!sg.active) {
          const capsule = document.getElementById('ol-skip-capsule');
          const pillRow = document.getElementById('ol-pill-row');
          if (capsule) capsule.classList.add('hidden');
          if (pillRow) pillRow.classList.remove('hidden');
        }
        if (app && typeof app._syncMinigameTop5HudUI === 'function') {
          app._syncMinigameTop5HudUI();
        }
      }, 1050);

      if (!app) return;
      if (typeof app._syncMinigameTop5HudUI === 'function') {
        app._syncMinigameTop5HudUI();
      }

      const lang = getLang();
      const isEn = lang === 'en';
      const isJa = lang === 'ja';
      if (finalCombo >= 1) {
        const rewardStarsand = finalCombo >= 7 ? 4 : (finalCombo >= 4 ? 2 : 1);
        if (typeof app.addTreasure === 'function') {
          app.addTreasure('starsand', rewardStarsand, true);
        }

        const beachBestBefore = Math.max(5, Math.floor(Number(app.beachDailyRecords && app.beachDailyRecords.skipCombo) || 5));
        const isNewBeachRecord = finalCombo > beachBestBefore;
        if (isNewBeachRecord && typeof app._reportBeachDailyRecord === 'function') {
          app._reportBeachDailyRecord('skip', finalCombo);
        }
        if (finalCombo >= 2 && typeof app.triggerMyFishLoungeCheerAndGrowth === 'function') {
          app.triggerMyFishLoungeCheerAndGrowth('skip_done', finalCombo);
        }

        const todayKey = getKstDateKey();
        if (this.myDailyBestCombo.dateKey !== todayKey) {
          this._loadMyDailySkipBest();
        }
        const isNewPersonalBest = finalCombo > this.myDailyBestCombo.bestCombo;
        if (isNewPersonalBest) {
          this.myDailyBestCombo.dateKey = todayKey;
          this.myDailyBestCombo.bestCombo = finalCombo;
          this.myDailyBestCombo.savedAt = Date.now();
          this._saveMyDailySkipBest();
          this._syncSkipBtnLabelText();
        }
        const crowned = typeof app.reportLocalSkipCombo === 'function'
          ? app.reportLocalSkipCombo(finalCombo)
          : false;
        if (typeof app.submitMinigameRecord === 'function') {
          app.submitMinigameRecord('skip', finalCombo);
        }
        if (isNewBeachRecord && !crowned) {
          if (app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function' && app.playerPos) {
            app.creaturesMgr.spawnHeartBubbles(app.playerPos, 10, true);
          }
          app.showToast(
            '',
            isEn
              ? `New Beach Record Today: ${finalCombo} Hits! (Starsand +${rewardStarsand})`
              : (isJa
                ? `今日のビーチ水切り新記録達成！（${finalCombo}連打 · 星の砂 +${rewardStarsand}）`
                : `오늘의 해변 물수제비 신기록 달성! (${finalCombo}연타 · 별모래 +${rewardStarsand})`),
            '',
            4200
          );
        } else if (isNewPersonalBest && !crowned) {
          app.showToast(
            '',
            isEn
              ? `New personal best today: ${finalCombo} Hits! (Starsand +${rewardStarsand})`
              : (isJa
                ? `今日の水切り自己ベスト更新！ (${finalCombo}連打 · 星の砂 +${rewardStarsand})`
                : `오늘 내 물수제비 최고 기록 경신! (${finalCombo}연타 · 별모래 +${rewardStarsand})`),
            '',
            3400
          );
        }
      }

      if (this.activeStatusText && this.isSeatedInLounge()) {
        setTimeout(() => {
          this._renderPlayerStatusOverhead(true);
        }, 1250);
      }
    },

    _stopStoneSkip(clearRipples = false) {
      const sg = this.skipGame;
      const app = this.app;
      if (sg.closingGaugeTimer) {
        clearTimeout(sg.closingGaugeTimer);
        sg.closingGaugeTimer = null;
      }
      sg.active = false;
      sg.sinking = false;
      if (sg.stoneMesh && app && app.scene) {
        app.scene.remove(sg.stoneMesh);
      }
      sg.stoneMesh = null;

      if (sg.targetGroup) {
        sg.targetGroup.visible = false;
      }
      for (let i = 0; i < sg.trailDrops.length; i++) {
        const td = sg.trailDrops[i];
        if (td) {
          if (td.mesh && app && app.scene) {
            app.scene.remove(td.mesh);
          }
          if (td.mat && typeof td.mat.dispose === 'function') {
            td.mat.dispose();
          }
        }
      }
      sg.trailDrops = [];

      const capsule = document.getElementById('ol-skip-capsule');
      const pillRow = document.getElementById('ol-pill-row');
      if (capsule) capsule.classList.add('hidden');
      if (pillRow) pillRow.classList.remove('hidden');

      if (clearRipples) {
        for (let i = 0; i < sg.ripples.length; i++) {
          const r = sg.ripples[i];
          if (r) {
            if (r.mesh && app && app.scene) {
              app.scene.remove(r.mesh);
            }
            if (r.mat && typeof r.mat.dispose === 'function') {
              r.mat.dispose();
            }
          }
        }
        sg.ripples = [];
        for (let i = 0; i < sg.splashDrops.length; i++) {
          const sd = sg.splashDrops[i];
          if (sd) {
            if (sd.mesh && app && app.scene) {
              app.scene.remove(sd.mesh);
            }
            if (sd.mat && typeof sd.mat.dispose === 'function') {
              sd.mat.dispose();
            }
          }
        }
        sg.splashDrops = [];
      }
      if (app && typeof app._syncMinigameTop5HudUI === 'function') {
        app._syncMinigameTop5HudUI();
      }
    },

    // =====================================================================
    // 매 프레임 업데이트 루프
    // =====================================================================
    update(dt) {
      if (!this._initialized || !this.app) return;
      this._syncLoungeBarVisibility();

      // 1) 오션뷰 착석 중 상태표 분 단위 갱신 + 90초 휴식 별모래 자동 보상(하루 최대 20개 상한 · 조용한 물방울 사운드만 표시) + 45초 상태 하트비트 브로드캐스트
      if (this.app.isChillMode || (this.isSeatedInLounge() && this.activeStatusText)) {
        this._statusBroadcastTimer += dt;
        if (this._statusBroadcastTimer >= 45.0) {
          this._statusBroadcastTimer = 0;
          this.broadcastCurrentStatus();
        }
      } else {
        this._statusBroadcastTimer = 0;
      }

      if (this.isSeatedInLounge()) {
        if (this.activeStatusText) {
          this.statusElapsedSec += dt;
          this._renderPlayerStatusOverhead(false);
        }

        this.afkRewardTimer += dt;
        if (this.afkRewardTimer >= 90.0) {
          this.afkRewardTimer = 0;
          const dailyState = this._getSyncedDailyRewardState();
          if (dailyState.earnedCount < DAILY_REWARD_CAP) {
            const grant = Math.min(2, DAILY_REWARD_CAP - dailyState.earnedCount);
            if (grant > 0) {
              dailyState.earnedCount += grant;
              this.dailyReward = {
                dateKey: dailyState.dateKey,
                earnedCount: dailyState.earnedCount
              };
              this.app.oceanLoungeDailyReward = {
                dateKey: dailyState.dateKey,
                earnedCount: dailyState.earnedCount
              };
              if (this.app.savedProfile && typeof this.app.savedProfile === 'object') {
                this.app.savedProfile.oceanLoungeDailyReward = {
                  dateKey: dailyState.dateKey,
                  earnedCount: dailyState.earnedCount
                };
              }
              try {
                localStorage.setItem(STORAGE_KEY_DAILY_REWARD, JSON.stringify(this.dailyReward));
              } catch (e) {}

              if (typeof this.app.addTreasure === 'function') {
                this.app.addTreasure('starsand', grant, true);
              }
              if (typeof this.app.triggerMyFishLoungeCheerAndGrowth === 'function') {
                this.app.triggerMyFishLoungeCheerAndGrowth('lounge_afk', 1);
              }
              if (this.app.sound && typeof this.app.sound.playSoftBubble === 'function') {
                this.app.sound.playSoftBubble(0.08, this.app.playerPos);
              }
            }
          }
        }
      }

      // 2) 물수제비 자연 조약돌 포물선 & 물방울 트레일 & 수면 물결 과녁 링 업데이트
      const sg = this.skipGame;
      if (sg.active) {
        if (sg.sinking) {
          sg.sinkTimer -= dt;
          if (sg.stoneMesh) {
            sg.stoneMesh.position.y -= dt * 1.1;
          }
          for (let i = 0; i < sg.trailDrops.length; i++) {
            const td = sg.trailDrops[i];
            if (td && td.mesh) td.mesh.visible = false;
          }
          if (sg.sinkTimer <= 0) {
            this._finishStoneSkipRound();
          }
        } else {
          sg.arcElapsed += dt;
          const t = Math.min(1.05, sg.arcElapsed / Math.max(0.25, sg.arcDuration));
          sg.pointerPos = Math.min(1.0, t);
          this._updateSkipGaugeDOM();

          const clampedT = Math.min(1.0, t);
          const curX = sg.startX + (sg.endX - sg.startX) * clampedT;
          const curZ = sg.startZ + (sg.endZ - sg.startZ) * clampedT;
          const linearY = sg.startY + (0.03 - sg.startY) * clampedT;
          const arcLift = 4.0 * sg.peakY * clampedT * (1.0 - clampedT);
          const curY = linearY + arcLift;

          if (sg.stoneMesh) {
            sg.stoneMesh.position.set(curX, curY, curZ);
            sg.stoneMesh.rotation.y += dt * 15.0;
          }

          // 뒤쪽 4개 물방울 구체 잔상 트레일 갱신
          sg.trailSampleTimer += dt;
          if (sg.trailSampleTimer >= 0.032 && sg.trailDrops.length === 4) {
            sg.trailSampleTimer = 0;
            for (let i = 3; i > 0; i--) {
              sg.trailDrops[i].x = sg.trailDrops[i - 1].x;
              sg.trailDrops[i].y = sg.trailDrops[i - 1].y;
              sg.trailDrops[i].z = sg.trailDrops[i - 1].z;
              sg.trailDrops[i].active = sg.trailDrops[i - 1].active;
            }
            sg.trailDrops[0].x = curX;
            sg.trailDrops[0].y = curY;
            sg.trailDrops[0].z = curZ;
            sg.trailDrops[0].active = true;
          }
          for (let i = 0; i < sg.trailDrops.length; i++) {
            const td = sg.trailDrops[i];
            if (!td || !td.mesh) continue;
            if (!td.active) {
              td.mesh.visible = false;
              continue;
            }
            td.mesh.visible = true;
            td.mesh.position.set(td.x, td.y, td.z);
            const scaleRatio = Math.max(0.28, 1.0 - i * 0.22);
            td.mesh.scale.setScalar(scaleRatio);
            td.mat.opacity = 0.65 * scaleRatio;
          }

          // 수면 위 물결 과녁 타이밍 링 수축 & 황금 구간 진입 시 발광 연출
          if (sg.targetGroup && sg.targetOuterRing && sg.targetOuterMat && sg.targetInnerMat) {
            const outerR = Math.max(0.15, 1.35 - 1.20 * clampedT);
            sg.targetOuterRing.scale.setScalar(outerR);
            const inGold = (clampedT >= sg.goldStart && clampedT <= sg.goldEnd);
            const inPerfect = (clampedT >= sg.perfectStart && clampedT <= sg.perfectEnd);
            if (inPerfect) {
              sg.targetOuterMat.color.setHex(0xfef08a);
              sg.targetOuterMat.opacity = 0.98;
              sg.targetInnerMat.color.setHex(0xfef9c3);
              sg.targetInnerMat.opacity = 0.96;
            } else if (inGold) {
              sg.targetOuterMat.color.setHex(0x7dd3fc);
              sg.targetOuterMat.opacity = 0.92;
              sg.targetInnerMat.color.setHex(0xfde68a);
              sg.targetInnerMat.opacity = 0.90;
            } else {
              sg.targetOuterMat.color.setHex(0xbae6fd);
              sg.targetOuterMat.opacity = 0.62;
              sg.targetInnerMat.color.setHex(0xfde68a);
              sg.targetInnerMat.opacity = 0.72;
            }
          }

          if (t >= 1.0 && !sg.hitConsumedThisArc) {
            this._triggerStoneSink();
          }
        }
      }

      // 2-2) 상대방 화면 원격 물수제비 조약돌 포물선·트레일·입수 애니메이션
      if (this.remoteSkips && this.remoteSkips.size > 0) {
        const remoteEntries = Array.from(this.remoteSkips.entries());
        for (let rIdx = 0; rIdx < remoteEntries.length; rIdx++) {
          const [peerId, rsg] = remoteEntries[rIdx];
          if (!rsg || !this.app.remotePeers || !this.app.remotePeers.has(peerId)) {
            this._disposeRemoteSkip(peerId);
            continue;
          }
          if (rsg.sinking) {
            rsg.sinkTimer -= dt;
            if (rsg.stoneMesh) {
              rsg.stoneMesh.position.y -= dt * 1.1;
            }
            for (let i = 0; i < rsg.trailDrops.length; i++) {
              const td = rsg.trailDrops[i];
              if (td && td.mesh) td.mesh.visible = false;
            }
            if (rsg.sinkTimer <= 0) {
              this._disposeRemoteSkip(peerId);
            }
          } else {
            rsg.arcElapsed += dt;
            if (rsg.arcElapsed > Math.max(0.25, rsg.arcDuration) + 0.6) {
              this._spawnWaterSkipRippleAndSplash(rsg.endX, rsg.endZ, false);
              this._disposeRemoteSkip(peerId);
              continue;
            }
            const clampedT = Math.min(1.0, rsg.arcElapsed / Math.max(0.25, rsg.arcDuration));
            const curX = rsg.startX + (rsg.endX - rsg.startX) * clampedT;
            const curZ = rsg.startZ + (rsg.endZ - rsg.startZ) * clampedT;
            const linearY = rsg.startY + (0.03 - rsg.startY) * clampedT;
            const arcLift = 4.0 * rsg.peakY * clampedT * (1.0 - clampedT);
            const curY = linearY + arcLift;

            if (rsg.stoneMesh) {
              rsg.stoneMesh.position.set(curX, curY, curZ);
              rsg.stoneMesh.rotation.y += dt * 15.0;
            }

            rsg.trailSampleTimer += dt;
            if (rsg.trailSampleTimer >= 0.032 && rsg.trailDrops.length === 4) {
              rsg.trailSampleTimer = 0;
              for (let i = 3; i > 0; i--) {
                rsg.trailDrops[i].x = rsg.trailDrops[i - 1].x;
                rsg.trailDrops[i].y = rsg.trailDrops[i - 1].y;
                rsg.trailDrops[i].z = rsg.trailDrops[i - 1].z;
                rsg.trailDrops[i].active = rsg.trailDrops[i - 1].active;
              }
              rsg.trailDrops[0].x = curX;
              rsg.trailDrops[0].y = curY;
              rsg.trailDrops[0].z = curZ;
              rsg.trailDrops[0].active = true;
            }
            for (let i = 0; i < rsg.trailDrops.length; i++) {
              const td = rsg.trailDrops[i];
              if (!td || !td.mesh) continue;
              if (!td.active) {
                td.mesh.visible = false;
                continue;
              }
              td.mesh.visible = true;
              td.mesh.position.set(td.x, td.y, td.z);
              const scaleRatio = Math.max(0.28, 1.0 - i * 0.22);
              td.mesh.scale.setScalar(scaleRatio);
              td.mat.opacity = 0.65 * scaleRatio;
            }
          }
        }
      }

      // 3) 2중 동심원 수면 파문 링 확산 애니메이션
      if (sg.ripples.length > 0) {
        for (let i = sg.ripples.length - 1; i >= 0; i--) {
          const r = sg.ripples[i];
          r.age += dt;
          const p = r.age / r.maxAge;
          if (p >= 1.0) {
            if (r.mesh && this.app.scene) this.app.scene.remove(r.mesh);
            if (r.mat && typeof r.mat.dispose === 'function') r.mat.dispose();
            sg.ripples.splice(i, 1);
            continue;
          }
          const scale = 1.0 + p * (r.maxScale || 6.0);
          r.mesh.scale.setScalar(scale);
          r.mat.opacity = (1.0 - p) * 0.88;
        }
      }

      // 4) 착수 물방울 스플래시 입자 6개 포물선 낙하 애니메이션
      if (sg.splashDrops.length > 0) {
        for (let i = sg.splashDrops.length - 1; i >= 0; i--) {
          const sd = sg.splashDrops[i];
          sd.age += dt;
          const p = sd.age / sd.maxAge;
          if (p >= 1.0 || (sd.mesh && sd.mesh.position.y < 0.01 && sd.vy < 0)) {
            if (sd.mesh && this.app.scene) this.app.scene.remove(sd.mesh);
            if (sd.mat && typeof sd.mat.dispose === 'function') sd.mat.dispose();
            sg.splashDrops.splice(i, 1);
            continue;
          }
          sd.vy -= 6.8 * dt;
          if (sd.mesh) {
            sd.mesh.position.x += sd.vx * dt;
            sd.mesh.position.y += sd.vy * dt;
            sd.mesh.position.z += sd.vz * dt;
          }
          if (sd.mat) {
            sd.mat.opacity = Math.max(0, (1.0 - p) * 0.88);
          }
        }
      }
    }
  };

  window.Game.OceanLounge = OceanLounge;
})();
