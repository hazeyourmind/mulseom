// =====================================================================
// [물섬 v6.13] 오션뷰 1열 명당 라운지 — 2알약 바([상태 한마디] · [물수제비]) · 1줄 슬림 유리 캡슐 바
// 자연 조약돌 3D 스컬프팅 + 물방울 트레일 + 수면 물결 과녁 타이밍 링 + 2중 파문·스플래시 (돌발 물고기 점프 영구 제외)
// =====================================================================
(function () {
  'use strict';

  window.Game = window.Game || {};

  const PRESET_CHIPS_KO = [
    '집 가고 싶다',
    '퇴근 버티는 중',
    '커피 수혈 중',
    '멍때리는 중',
    '건들면 뭄',
    '칼퇴 기원',
    '로또 1등 기원'
  ];

  const PRESET_CHIPS_EN = [
    'Wanna go home',
    'Surviving work',
    'Need coffee',
    'Spacing out',
    'Do not disturb',
    'Leave on time',
    'Manifesting luck'
  ];

  const GHOST_STYLE_PALETTES = [
    { skin: '#ffe2ce', suit: '#38bdf8', fins: '#7dd3fc', hair: 'short', hairColor: '#1e293b' },
    { skin: '#ffeadb', suit: '#f472b6', fins: '#f9a8d4', hair: 'bob', hairColor: '#3f2314' },
    { skin: '#ffd8be', suit: '#34d399', fins: '#6ee7b7', hair: 'parted', hairColor: '#334155' },
    { skin: '#ffe6d5', suit: '#a78bfa', fins: '#c4b5fd', hair: 'ponytail', hairColor: '#27272a' }
  ];

  const STORAGE_KEY_SKIP_DAILY = 'mulseom_stone_skip_daily_v2';
  const STORAGE_KEY_KNOWN_SHELL_LIKES = 'mulseom_last_known_shell_likes_v1';
  const STORAGE_KEY_DAILY_REWARD = 'mulseom_ocean_lounge_daily_reward_v1';
  const DAILY_REWARD_CAP = 20;
  const GHOST_MAX_AGE_MS = 48 * 3600 * 1000;

  function isEnLang() {
    if (typeof window.mulseomLang === 'function') {
      return window.mulseomLang() === 'en';
    }
    return window.__mulseomLang === 'en';
  }

  function getKstDateKey() {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const yyyy = kst.getUTCFullYear();
    const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(kst.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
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
    _ghostSeatCheckTimer: 0,
    dailyReward: {
      dateKey: '',
      earnedCount: 0
    },

    // 실제 조개편지 기반 로그아웃 잔상 다이버 (최근 48시간 이내, 최대 2명)
    ghostDivers: [],
    selectedGhost: null,
    _ghostHitGeo: null,
    _ghostHitMat: null,

    // 오늘 내 물수제비 최고 연타 기록 & 3D 조약돌 물수제비 상태
    myDailyBestCombo: {
      dateKey: '',
      bestCombo: 0
    },
    _pebbleBakedTex: null,
    _pebbleGeo: null,
    _trailDropGeo: null,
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
      if (window.Game.CuteCharacter && !window.Game.Character) {
        window.Game.Character = window.Game.CuteCharacter;
      }
      this._parseSeatUrlIntent();
      this._loadMyDailySkipBest();
      this._getSyncedDailyRewardState();
      this._ensureDOM();
      this._bindEvents();
      this._initialized = true;

      setTimeout(() => {
        if (this.app && this.app.activeSpace === 'public') {
          this.refreshGhostDivers();
        }
      }, 1100);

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
        bestCombo: 0
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SKIP_DAILY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dateKey === todayKey && Number(parsed.bestCombo) > 0) {
            this.myDailyBestCombo.bestCombo = Math.max(0, Math.floor(Number(parsed.bestCombo) || 0));
          }
        }
      } catch (e) {}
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
      const isEn = isEnLang();
      const best = Math.max(0, Math.floor(Number(this.myDailyBestCombo.bestCombo) || 0));
      if (best >= 1) {
        return isEn ? `Skip Stone · Best ${best}` : `물수제비 · 최고 ${best}연타`;
      }
      return isEn ? 'Skip Stone' : '물수제비';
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

      let ghostPop = document.getElementById('ocean-ghost-popover');
      if (!ghostPop) {
        ghostPop = document.createElement('div');
        ghostPop.id = 'ocean-ghost-popover';
        ghostPop.className = 'ocean-ghost-popover hidden';
        ghostPop.innerHTML = `
          <div class="ol-ghost-head">
            <span id="ol-ghost-author" class="ol-ghost-author title-font">From. 다이버</span>
            <button id="ol-ghost-close-btn" class="ol-ghost-close-btn" type="button" aria-label="닫기">
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
                <line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
              </svg>
            </button>
          </div>
          <div id="ol-ghost-msg" class="ol-ghost-msg"></div>
          <div class="ol-ghost-actions">
            <button id="ol-ghost-like-btn" class="ol-ghost-btn primary title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M12 20.5l-1.35-1.23C5.4 14.5 2 11.4 2 7.7 2 4.7 4.4 2.3 7.4 2.3c1.7 0 3.4.8 4.6 2.1 1.2-1.3 2.9-2.1 4.6-2.1 3 0 5.4 2.4 5.4 5.4 0 3.7-3.4 6.8-8.65 11.57L12 20.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"></path>
              </svg>
              <span id="ol-ghost-like-label">공감하기</span>
              <span id="ol-ghost-like-count" class="ol-ghost-like-count">0</span>
            </button>
            <button id="ol-ghost-reply-btn" class="ol-ghost-btn title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"></path>
              </svg>
              <span id="ol-ghost-reply-label">파도 답장 남기기</span>
            </button>
            <button id="ol-ghost-sit-btn" class="ol-ghost-btn subtle title-font" type="button">
              <span id="ol-ghost-sit-label">이 자리에 앉기</span>
            </button>
          </div>
        `;
        document.body.appendChild(ghostPop);
      }
    },

    _getMemoBtnLabelText() {
      const isEn = isEnLang();
      if (this.activeStatusText) {
        return isEn ? `Status: ${this.activeStatusText}` : `상태: ${this.activeStatusText}`;
      }
      return isEn ? 'Status Memo' : '상태 한마디';
    },

    _renderBarContents(bar) {
      const isEn = isEnLang();
      const chips = isEn ? PRESET_CHIPS_EN : PRESET_CHIPS_KO;
      const chipsHtml = chips.map((c, idx) => {
        const activeCls = this.activeStatusText === c ? ' active' : '';
        return `<button type="button" class="ol-status-chip title-font${activeCls}" data-chip-idx="${idx}">${c}</button>`;
      }).join('');

      bar.innerHTML = `
        <div id="ol-memo-drawer" class="ol-memo-drawer hidden" role="dialog" aria-label="${isEn ? 'Choose status memo' : '상태 한마디 선택'}">
          <div class="ol-chip-grid">
            ${chipsHtml}
          </div>
          <form id="ol-status-form" class="ol-status-form" autocomplete="off">
            <input id="ol-status-input" class="ol-status-input" type="text" maxlength="18" placeholder="${isEn ? 'Direct input (18 chars)' : '직접 입력 (18자)'}" value="${this.activeStatusText.replace(/"/g, '&quot;')}" />
            <button id="ol-memo-confirm-btn" class="ol-memo-confirm-btn title-font" type="submit">${isEn ? 'Apply' : '적용'}</button>
          </form>
          <div class="ol-trace-action-box">
            <button id="ol-leave-trace-btn" class="ol-leave-trace-btn title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M12 3C7.03 3 3 7.03 3 12c0 2.8 1.28 5.3 3.29 6.95L12 22l5.71-3.05C19.72 17.3 21 14.8 21 12c0-4.97-4.03-9-9-9zm0 4v6m-3-3h6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path>
              </svg>
              <span>${isEn ? 'Leave Public Trace Here' : '이 자리에 공개 흔적 남기기'}</span>
            </button>
            <p class="ol-trace-notice-sub">${isEn ? 'Your nickname and memo will be shared on the beach as a trace letter' : '내 닉네임과 한마디가 해변에 잔상 편지로 공개됩니다'}</p>
          </div>
        </div>

        <div id="ol-skip-capsule" class="ol-skip-capsule hidden" role="group" aria-label="${isEn ? 'Stone skipping timing capsule' : '물수제비 타이밍 캡슐'}">
          <span id="ol-skip-combo-badge" class="ol-skip-combo-badge title-font">${isEn ? 'Ready' : '준비'}</span>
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
            <span>${isEn ? 'Tap! Skip' : '톡! 튕기기'}</span>
          </button>
        </div>

        <div id="ol-pill-row" class="ol-pill-row">
          <button id="ol-toggle-memo-btn" class="ol-floating-pill title-font" type="button" aria-expanded="false">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"></path>
            </svg>
            <span id="ol-toggle-memo-label">${this._getMemoBtnLabelText()}</span>
          </button>

          <button id="ol-stone-skip-btn" class="ol-floating-pill primary title-font" type="button">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <ellipse cx="12" cy="17" rx="8" ry="3" fill="none" stroke="currentColor" stroke-width="1.8"></ellipse>
              <path d="M5 10c2.5-3.5 6-3.5 8.5 0 2-2.2 4.5-2.2 6.5 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
            </svg>
            <span id="ol-stone-skip-label">${this._getSkipBtnLabelText()}</span>
          </button>
        </div>
      `;
    },

    _bindEvents() {
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar && !bar._olBound) {
        bar._olBound = true;
        bar.addEventListener('pointerdown', e => {
          e.stopPropagation();
          if (e.target.closest('#ol-skip-capsule') || e.target.closest('#ol-skip-hit-btn')) {
            e.preventDefault();
            this.tryHitStoneSkip();
          }
        });
        bar.addEventListener('click', e => {
          e.stopPropagation();
          if (e.target.closest('#ol-skip-capsule') || e.target.closest('#ol-skip-hit-btn')) {
            return;
          }
          if (e.target.closest('#ol-toggle-memo-btn')) {
            this.toggleMemoDrawer();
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
          if (e.target.closest('#ol-leave-trace-btn')) {
            const input = document.getElementById('ol-status-input');
            const raw = input ? String(input.value || '').trim().slice(0, 18) : '';
            const textToLeave = raw || this.activeStatusText || (isEnLang() ? PRESET_CHIPS_EN[3] : PRESET_CHIPS_KO[3]);
            if (this.setPlayerStatusMemo(textToLeave) !== false) {
              this.saveOceanLoungeTrace(textToLeave, true);
              this.toggleMemoDrawer(false);
            }
            return;
          }
          if (e.target.closest('#ol-stone-skip-btn')) {
            this.toggleMemoDrawer(false);
            this.startStoneSkip();
            return;
          }
        });

        bar.addEventListener('submit', e => {
          if (e.target && e.target.id === 'ol-status-form') {
            e.preventDefault();
            e.stopPropagation();
            const input = document.getElementById('ol-status-input');
            const raw = input ? String(input.value || '').trim().slice(0, 18) : '';
            const textToApply = raw || this.activeStatusText || (isEnLang() ? PRESET_CHIPS_EN[3] : PRESET_CHIPS_KO[3]);
            if (this.setPlayerStatusMemo(textToApply) !== false) {
              this.toggleMemoDrawer(false);
            }
          }
        });
      }

      const ghostPop = document.getElementById('ocean-ghost-popover');
      if (ghostPop && !ghostPop._olBound) {
        ghostPop._olBound = true;
        ghostPop.addEventListener('pointerdown', e => e.stopPropagation());
        ghostPop.addEventListener('click', e => {
          e.stopPropagation();
          if (e.target.closest('#ol-ghost-close-btn')) {
            this.closeGhostPopover();
            return;
          }
          if (e.target.closest('#ol-ghost-like-btn')) {
            this.likeSelectedGhostDiver();
            return;
          }
          if (e.target.closest('#ol-ghost-reply-btn')) {
            this.openReplyForSelectedGhostDiver();
            return;
          }
          if (e.target.closest('#ol-ghost-sit-btn')) {
            const g = this.selectedGhost;
            this.closeGhostPopover();
            if (g && g.seat && this.app) {
              this.yieldSeatForPlayer(g.seat);
              this.app.lieOnPublicSunbed(g.seat);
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
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar) {
        this._renderBarContents(bar);
      }
      this._refreshGhostOfflineTagTexts();
      const ghostLikeLabel = document.getElementById('ol-ghost-like-label');
      const ghostReplyLabel = document.getElementById('ol-ghost-reply-label');
      const ghostSitLabel = document.getElementById('ol-ghost-sit-label');
      const isEn = isEnLang();
      if (ghostLikeLabel) ghostLikeLabel.textContent = isEn ? 'Empathize' : '공감하기';
      if (ghostReplyLabel) ghostReplyLabel.textContent = isEn ? 'Send Wave Reply' : '파도 답장 남기기';
      if (ghostSitLabel) ghostSitLabel.textContent = isEn ? 'Sit Here' : '이 자리에 앉기';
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

    onPlayerSit(sunbed) {
      if (!sunbed || !this.app) return;
      this.yieldSeatForPlayer(sunbed);
      this.afkRewardTimer = 0;
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      this.toggleMemoDrawer(false);
      this.closeGhostPopover();
      this._syncSkipBtnLabelText();
      this._syncLoungeBarVisibility();
      if (this.activeStatusText) {
        this._renderPlayerStatusOverhead(true);
      }
    },

    onPlayerStand() {
      this._stopStoneSkip(true);
      this.toggleMemoDrawer(false);
      this.afkRewardTimer = 0;
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      if (this.app && this.app.playerLabel && this.app.playerLabel.bubble && this._showingPersistentStatusBubble) {
        this._showingPersistentStatusBubble = false;
        this.app.playerLabel.bubbleTimer = 0;
        this.app.playerLabel.bubble.style.display = 'none';
      }
      this._syncLoungeBarVisibility();
    },

    onSpaceChanged(nextSpace) {
      if (nextSpace !== 'public') {
        this._stopStoneSkip(true);
        this.toggleMemoDrawer(false);
        this.closeGhostPopover();
      }
      this._syncGhostDiversVisibility();
      this._syncLoungeBarVisibility();
    },

    onDecorateModeChanged(isDecorating) {
      if (isDecorating) {
        this._stopStoneSkip(true);
        this.closeGhostPopover();
        this._clearAllGhostDivers();
      } else {
        this.refreshGhostDivers();
      }
      this._syncLoungeBarVisibility();
    },

    _syncLoungeBarVisibility() {
      const bar = document.getElementById('ocean-lounge-bar');
      if (!bar || !this.app) return;
      const modalOpen = (typeof this.app._getModalThrottleIntervalMs === 'function' && this.app._getModalThrottleIntervalMs() > 0) ||
        Boolean(this.app.isWardrobeOpen);
      const shouldShow = Boolean(
        this.isSeatedInLounge() &&
        !this.app.isSkyViewMode &&
        !modalOpen
      );
      bar.classList.toggle('hidden', !shouldShow);
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('ocean-lounge-seated', shouldShow);
      }
    },

    setPlayerStatusMemo(rawText) {
      const app = this.app;
      if (!app) return false;
      const clean = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 18);
      if (!clean) return false;

      if (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateShellLetter === 'function') {
        const chk = window.Game.ChatFilter.validateShellLetter(clean, { maxLen: 18 });
        if (chk && !chk.ok) {
          if (app.sound) app.sound.playPop();
          app.showToast('', chk.reason || '사용할 수 없는 표현이 포함되어 있어요', '');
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
      document.querySelectorAll('#ocean-lounge-bar .ol-status-chip').forEach(btn => {
        btn.classList.toggle('active', String(btn.textContent || '').trim() === clean);
      });

      this._renderPlayerStatusOverhead(true);

      if (app.online && typeof app.online.sendAction === 'function') {
        const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
        app.online.sendAction('pet', 'ol_status', curSpace, clean);
      }
      return true;
    },

    _renderPlayerStatusOverhead(force = false) {
      const app = this.app;
      if (!app || !app.playerLabel || !this.activeStatusText || !this.isSeatedInLounge()) return;
      const mins = Math.max(1, Math.floor(this.statusElapsedSec / 60) + 1);
      if (!force && mins === this.statusLastRenderedMin && app.playerLabel.bubbleTimer > 5) {
        return;
      }
      this.statusLastRenderedMin = mins;
      const isEn = isEnLang();
      const formatted = isEn
        ? `[${this.activeStatusText} · ${mins}m]`
        : `[${this.activeStatusText} · ${mins}분째]`;

      this._showingPersistentStatusBubble = true;
      if (force || app.playerLabel._lastMainText !== formatted) {
        app.showSpeechBubble(app.playerLabel, formatted, 95.0);
      } else {
        app.playerLabel.bubbleTimer = 95.0;
      }
    },

    saveOceanLoungeTrace(statusText, isManualClick = false) {
      const app = this.app;
      if (!app || !app.world) return;
      const text = String(statusText || this.activeStatusText || '').trim().slice(0, 18);
      if (!text) return;
      if (this.lastSavedTraceText === text && !isManualClick) return;
      this.lastSavedTraceText = text;

      const isEn = isEnLang();
      const myName = String(
        (app.player && app.player.config && app.player.config.name) ||
        (isEn ? 'Ocean Diver' : '윤슬다이버')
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
          isEn ? 'Left your trace letter on the beach!' : '이 자리에 내 한마디 흔적 편지를 남겼어요',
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

      this.yieldSeatForPlayer(chosen);
      app.lieOnPublicSunbed(chosen);
      return true;
    },

    // =====================================================================
    // 실제 조개편지 기반 반투명 '로그아웃 잔상 다이버(최근 48시간 이내, 최대 2명)' · 터치 시에만 말풍선 표시
    // =====================================================================
    refreshGhostDivers() {
      const app = this.app;
      if (!app || !app.world || !app.scene) return;
      if (app.isSanctuaryDecorating) {
        this._clearAllGhostDivers();
        return;
      }
      const CharClass = window.Game.CuteCharacter || window.Game.Character;
      if (!CharClass) return;

      const seats = this.getOceanViewFirstRowSeats();
      if (seats.length === 0) return;

      const myName = String(
        (app.player && app.player.config && app.player.config.name) || ''
      ).trim();

      const availableSeats = seats.filter(seat => {
        if (app.isLyingOnTowel && app.lyingOnPublicSunbed === seat) return false;
        if (app.playerPos && Math.hypot(app.playerPos.x - seat.worldX, app.playerPos.z - seat.worldZ) <= 0.85) return false;
        if (typeof app._findSeatOccupantAt === 'function' && app._findSeatOccupantAt(seat.worldX, seat.worldZ, 0.85)) {
          return false;
        }
        return true;
      });

      const maxGhostCount = Math.max(0, Math.min(2, availableSeats.length - 2));
      if (maxGhostCount === 0) {
        this._clearAllGhostDivers();
        return;
      }

      const rawLetters = [];
      const seenIds = new Set();
      const nowMs = Date.now();
      const cutoffMs = nowMs - GHOST_MAX_AGE_MS;
      const pushCandidate = (it) => {
        if (!it || !it.message || it.isSeed) return;
        const createdAt = Number(it.createdAt) || 0;
        if (!createdAt || createdAt < cutoffMs) return;
        const msgText = String(it.message).trim();
        if (!msgText) return;
        const id = String(it.id || `${it.author}_${msgText}`);
        if (seenIds.has(id)) return;
        const author = String(it.author || it.authorName || (isEnLang() ? 'Ocean Diver' : '바다 여행자')).trim();
        if (myName && author === myName) return;
        seenIds.add(id);
        rawLetters.push({
          id: String(it.id || id),
          author,
          message: msgText.slice(0, 28),
          topic: String(it.topic || ''),
          likes: Math.max(0, Math.floor(Number(it.likes) || 0)),
          createdAt,
          shellRef: it
        });
      };

      if (Array.isArray(app._driftShellQueue)) {
        app._driftShellQueue.forEach(pushCandidate);
      }
      if (Array.isArray(app.world.droppedShells)) {
        app.world.droppedShells.forEach(s => {
          if (s && s.message) pushCandidate(s);
        });
      }

      if (rawLetters.length === 0) {
        this._clearAllGhostDivers();
        return;
      }

      rawLetters.sort((a, b) => {
        const aLounge = a.topic === 'ocean_lounge' ? 1 : 0;
        const bLounge = b.topic === 'ocean_lounge' ? 1 : 0;
        if (aLounge !== bLounge) return bLounge - aLounge;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

      const chosenLetters = rawLetters.slice(0, maxGhostCount);

      const slotPriority = [0, 4, 1, 3, 2];
      availableSeats.sort((a, b) => {
        const pa = slotPriority.indexOf(a.oceanRowSlot);
        const pb = slotPriority.indexOf(b.oceanRowSlot);
        return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb);
      });
      const chosenSeats = availableSeats.slice(0, chosenLetters.length);

      this._clearAllGhostDivers();
      const THREE = window.THREE;
      if (!this._ghostHitGeo && THREE) {
        this._ghostHitGeo = new THREE.SphereGeometry(1.18, 8, 8);
        this._ghostHitMat = new THREE.MeshBasicMaterial({ visible: false });
      }

      for (let i = 0; i < chosenLetters.length; i++) {
        const entry = chosenLetters[i];
        const seat = chosenSeats[i];
        if (!entry || !seat) continue;

        const pal = GHOST_STYLE_PALETTES[i % GHOST_STYLE_PALETTES.length];
        const cfg = {
          name: entry.author,
          skin: pal.skin,
          suit: pal.suit,
          fins: pal.fins,
          hair: pal.hair,
          hairColor: pal.hairColor,
          goggles: 'none'
        };
        const char = new CharClass(cfg);
        char.setTowelLying(false);
        char.setResting(true);
        char.group.position.set(seat.worldX, seat.worldY, seat.worldZ);
        char.group.rotation.y = seat.faceAngle;
        char.group.visible = (app.activeSpace === 'public');
        char.update(0.016, {
          isMoving: false,
          isUnderwater: false,
          isResting: true,
          isTowelLying: false,
          speedRatio: 0
        });

        let hitMesh = null;
        if (this._ghostHitGeo && this._ghostHitMat) {
          hitMesh = new THREE.Mesh(this._ghostHitGeo, this._ghostHitMat);
          hitMesh.position.y = 0.85;
          char.group.add(hitMesh);
        }

        const cloneAsGhostMat = (mat) => {
          if (!mat || typeof mat.clone !== 'function') return mat;
          const c = mat.clone();
          c.transparent = true;
          c.opacity = 0.42;
          c.depthWrite = false;
          return c;
        };
        char.group.traverse(node => {
          if (!node || !node.isMesh || node === hitMesh || !node.material) return;
          if (Array.isArray(node.material)) {
            node.material = node.material.map(cloneAsGhostMat);
          } else {
            node.material = cloneAsGhostMat(node.material);
          }
        });

        app.scene.add(char.group);

        const label = typeof app._createCharacterLabel === 'function'
          ? app._createCharacterLabel(entry.author, false, char.group, char, 'remote')
          : null;

        const ghostObj = {
          id: entry.id,
          author: entry.author,
          message: entry.message,
          likes: entry.likes,
          shellRef: entry.shellRef,
          seat,
          char,
          hitMesh,
          label
        };
        if (hitMesh) {
          hitMesh.userData.ghostDiver = ghostObj;
        }
        this._configureGhostOfflineLabel(ghostObj);
        this.ghostDivers.push(ghostObj);
      }
    },

    _configureGhostOfflineLabel(ghostObj) {
      if (!ghostObj || !ghostObj.label) return;
      const label = ghostObj.label;
      label.isGhostOffline = true;
      if (label.wrap && label.wrap.classList) {
        label.wrap.classList.add('ghost-offline-label');
      }
      if (label.peerDot && label.peerDot.style) {
        label.peerDot.style.background = '#94a3b8';
        label.peerDot.style.boxShadow = 'none';
        label.peerDot.style.opacity = '0.7';
      }
      this._setGhostOfflineNameDOM(ghostObj);

      if (label.bubble && label.bubble.style) {
        label.bubble.style.display = 'none';
      }
      label.bubbleTimer = 0;

      if (label.tag && label.tag.style) {
        label.tag.style.pointerEvents = 'auto';
        label.tag.style.cursor = 'pointer';
        label.tag.onpointerdown = (ev) => {
          if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        };
        label.tag.onclick = (ev) => {
          if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
          this.onGhostDiverTapped(ghostObj);
        };
      }
    },

    _setGhostOfflineNameDOM(ghostObj) {
      if (!ghostObj || !ghostObj.label || !ghostObj.label.nameSpan) return;
      const isEn = isEnLang();
      const suffixText = isEn ? ' · Offline' : ' · 로그아웃';
      const nameSpan = ghostObj.label.nameSpan;
      nameSpan.innerHTML = '';
      nameSpan.appendChild(document.createTextNode(ghostObj.author));
      const sub = document.createElement('span');
      sub.className = 'ghost-offline-tag-sub';
      sub.textContent = suffixText;
      nameSpan.appendChild(sub);
    },

    _refreshGhostOfflineTagTexts() {
      for (let i = 0; i < this.ghostDivers.length; i++) {
        this._setGhostOfflineNameDOM(this.ghostDivers[i]);
      }
    },

    onGhostDiverTapped(ghostObj) {
      if (!ghostObj || !this.app) return;
      if (ghostObj.label) {
        const isEn = isEnLang();
        const likeSuffix = ghostObj.likes > 0
          ? (isEn ? ` · Like ${ghostObj.likes}` : ` · 공감 ${ghostObj.likes}`)
          : '';
        this.app.showSpeechBubble(ghostObj.label, `${ghostObj.message}${likeSuffix}`, 4.5);
      }
      this.openGhostPopover(ghostObj);
    },

    _clearAllGhostDivers() {
      const app = this.app;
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
      this.ghostDivers = [];
    },

    _syncGhostDiversVisibility() {
      const app = this.app;
      const visible = Boolean(app && app.activeSpace === 'public' && !app.isWardrobeOpen && !app.isSanctuaryDecorating);
      for (let i = 0; i < this.ghostDivers.length; i++) {
        const g = this.ghostDivers[i];
        if (!g) continue;
        if (g.char && g.char.group) {
          g.char.group.visible = visible;
        }
        if (g.label) {
          g.label.hiddenSpace = !visible;
        }
      }
    },

    yieldSeatForPlayer(targetSunbed) {
      if (!targetSunbed || !this.app) return;
      const hitGhost = this.ghostDivers.find(g => g && (
        g.seat === targetSunbed ||
        Math.hypot((g.seat ? g.seat.worldX : 0) - targetSunbed.worldX, (g.seat ? g.seat.worldZ : 0) - targetSunbed.worldZ) <= 0.65
      ));
      if (!hitGhost) return;

      const seats = this.getOceanViewFirstRowSeats();
      const emptySeat = seats.find(s => {
        if (s === targetSunbed) return false;
        if (Math.hypot(s.worldX - targetSunbed.worldX, s.worldZ - targetSunbed.worldZ) <= 0.65) return false;
        if (this.app.isLyingOnTowel && this.app.lyingOnPublicSunbed === s) return false;
        if (typeof this.app._findSeatOccupantAt === 'function' && this.app._findSeatOccupantAt(s.worldX, s.worldZ, 0.82)) return false;
        if (this.ghostDivers.some(other => other && other !== hitGhost && other.seat === s)) return false;
        return true;
      });

      if (emptySeat) {
        hitGhost.seat = emptySeat;
        if (hitGhost.char && hitGhost.char.group) {
          hitGhost.char.group.position.set(emptySeat.worldX, emptySeat.worldY, emptySeat.worldZ);
          hitGhost.char.group.rotation.y = emptySeat.faceAngle;
        }
      } else {
        if (hitGhost.char && hitGhost.char.group && this.app.scene) {
          this.app.scene.remove(hitGhost.char.group);
        }
        if (hitGhost.label) {
          if (hitGhost.label.wrap && hitGhost.label.wrap.parentNode) {
            hitGhost.label.wrap.parentNode.removeChild(hitGhost.label.wrap);
          }
          if (Array.isArray(this.app.labelItems)) {
            const idx = this.app.labelItems.indexOf(hitGhost.label);
            if (idx >= 0) this.app.labelItems.splice(idx, 1);
          }
        }
        this.ghostDivers = this.ghostDivers.filter(g => g !== hitGhost);
      }
    },

    handleCanvasTap(raycaster) {
      if (!this.app || this.app.activeSpace !== 'public') return false;
      if (this.memoDrawerOpen) {
        this.toggleMemoDrawer(false);
      }
      if (this.skipGame.active && !this.skipGame.sinking) {
        this.tryHitStoneSkip();
        return true;
      }
      if (!raycaster || this.ghostDivers.length === 0) return false;
      const hitMeshes = this.ghostDivers.map(g => g && g.hitMesh).filter(Boolean);
      if (hitMeshes.length === 0) return false;
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits && hits.length > 0 && hits[0].distance <= 45) {
        const ghost = hits[0].object && hits[0].object.userData && hits[0].object.userData.ghostDiver;
        if (ghost) {
          this.onGhostDiverTapped(ghost);
          return true;
        }
      }
      return false;
    },

    openGhostPopover(ghost) {
      if (!ghost || !this.app) return;
      this.selectedGhost = ghost;
      const pop = document.getElementById('ocean-ghost-popover');
      if (!pop) return;
      if (this.app.sound) {
        this.app.sound.ensureReady();
        this.app.sound.playPop();
      }
      const isEn = isEnLang();
      const authorEl = document.getElementById('ol-ghost-author');
      const msgEl = document.getElementById('ol-ghost-msg');
      const likeCountEl = document.getElementById('ol-ghost-like-count');
      const likeBtn = document.getElementById('ol-ghost-like-btn');
      const likeLabel = document.getElementById('ol-ghost-like-label');

      if (authorEl) authorEl.textContent = isEn ? `From. ${ghost.author} (Offline)` : `From. ${ghost.author} · 로그아웃`;
      if (msgEl) msgEl.textContent = ghost.message;
      if (likeCountEl) likeCountEl.textContent = String(ghost.likes || 0);

      const likedSet = typeof this.app._ensureLikedShellIds === 'function' ? this.app._ensureLikedShellIds() : new Set();
      const alreadyLiked = likedSet.has(String(ghost.id));
      if (likeBtn) likeBtn.classList.toggle('liked', alreadyLiked);
      if (likeLabel) {
        likeLabel.textContent = alreadyLiked
          ? (isEn ? 'Empathized' : '공감 완료')
          : (isEn ? 'Empathize' : '공감하기');
      }

      pop.classList.remove('hidden');
    },

    closeGhostPopover() {
      this.selectedGhost = null;
      const pop = document.getElementById('ocean-ghost-popover');
      if (pop) pop.classList.add('hidden');
    },

    async likeSelectedGhostDiver() {
      const ghost = this.selectedGhost;
      const app = this.app;
      if (!ghost || !app) return;
      const likedSet = typeof app._ensureLikedShellIds === 'function' ? app._ensureLikedShellIds() : new Set();
      const key = String(ghost.id);
      const isEn = isEnLang();

      if (likedSet.has(key)) {
        if (app.sound) app.sound.playPop();
        app.showToast('', isEn ? 'You already sent empathy to this trace.' : '이미 공감을 보낸 흔적이에요', '');
        return;
      }

      likedSet.add(key);
      if (typeof app._saveLikedShellIds === 'function') {
        app._saveLikedShellIds();
      }
      ghost.likes = Math.max(0, Number(ghost.likes) || 0) + 1;
      if (ghost.shellRef) {
        ghost.shellRef.likes = ghost.likes;
      }

      const likeCountEl = document.getElementById('ol-ghost-like-count');
      const likeBtn = document.getElementById('ol-ghost-like-btn');
      const likeLabel = document.getElementById('ol-ghost-like-label');
      if (likeCountEl) likeCountEl.textContent = String(ghost.likes);
      if (likeBtn) likeBtn.classList.add('liked');
      if (likeLabel) likeLabel.textContent = isEn ? 'Empathized' : '공감 완료';

      if (ghost.label) {
        const likeSuffix = isEn ? ` · Like ${ghost.likes}` : ` · 공감 ${ghost.likes}`;
        app.showSpeechBubble(ghost.label, `${ghost.message}${likeSuffix}`, 4.5);
      }

      if (app.sound && typeof app.sound.playTreasureChime === 'function') {
        app.sound.playTreasureChime(ghost.char ? ghost.char.group.position : app.playerPos);
      }
      if (app.creaturesMgr && ghost.char && ghost.char.group) {
        app.creaturesMgr.spawnHeartBubbles(ghost.char.group.position, 8, true);
      }
      if (typeof app.addTreasure === 'function') {
        app.addTreasure('starsand', 1, true);
      }
      app.showToast(
        '',
        isEn ? 'Sent warm empathy! (Starsand +1)' : '공감을 전하고 별모래 +1개를 받았어요',
        '',
        3000
      );

      if (ghost.id) {
        const base = typeof app._getShellApiBase === 'function' ? app._getShellApiBase() : '';
        if (base && typeof app._buildShellApiHeaders === 'function') {
          fetch(`${base}/api/shell-letters/${encodeURIComponent(ghost.id)}/like`, {
            method: 'POST',
            headers: app._buildShellApiHeaders(true),
            body: JSON.stringify({ like: true })
          }).catch(() => {});
        }
        if (app.online && typeof app.online.sendShellLike === 'function') {
          app.online.sendShellLike(ghost.id, true);
        }
      }
    },

    openReplyForSelectedGhostDiver() {
      const ghost = this.selectedGhost;
      const app = this.app;
      if (!ghost || !app) return;
      this.closeGhostPopover();

      let shellObj = (app.world && Array.isArray(app.world.droppedShells))
        ? app.world.droppedShells.find(s => s && String(s.id) === String(ghost.id))
        : null;
      if (!shellObj) {
        shellObj = {
          id: ghost.id,
          author: ghost.author,
          message: ghost.message,
          topic: 'ocean_lounge',
          likes: ghost.likes || 0,
          isRemote: true,
          isRead: false,
          createdAt: Date.now()
        };
      }
      if (typeof app.openShellReadModal === 'function') {
        app.openShellReadModal(shellObj);
        setTimeout(() => {
          const replyInput = document.getElementById('shell-reply-input');
          if (replyInput && replyInput.style.display !== 'none') {
            replyInput.focus();
          }
        }, 120);
      }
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
        const isEn = isEnLang();
        app.showToast(
          '',
          isEn
            ? `While you were away, ${delta} divers empathized with your trace! (Starsand +${bonus})`
            : `자리 비운 사이 다이버 ${delta}명이 내 흔적에 공감하고 갔어요! (별모래 +${bonus})`,
          '',
          4800
        );
      } else if (nextKnown > profileKnown && typeof app._saveUserProfile === 'function') {
        app._saveUserProfile();
      }
    },

    onRemoteAction(peer, actionCode, extraText) {
      if (!actionCode) return false;
      if (actionCode === 'ol_status') {
        if (peer && peer.label && extraText) {
          const clean = String(extraText).trim().slice(0, 18);
          if (clean && this.app) {
            const isEn = isEnLang();
            this.app.showSpeechBubble(peer.label, isEn ? `[${clean} · 1m]` : `[${clean} · 1분째]`, 60.0);
          }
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
      const app = this.app;
      if (!app || !app.world || !app.scene || !this.isSeatedInLounge()) return;
      const THREE = window.THREE;
      if (!THREE) return;

      if (this.skipGame.closingGaugeTimer) {
        clearTimeout(this.skipGame.closingGaugeTimer);
        this.skipGame.closingGaugeTimer = null;
      }

      this._stopStoneSkip(true);
      this._ensureNaturalPebbleAssets();

      if (app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }

      const sg = this.skipGame;
      sg.active = true;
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
      const pebbleMat = new THREE.MeshStandardMaterial({
        color: 0xf5ebe0,
        map: this._pebbleBakedTex || null,
        roughness: 0.34,
        metalness: 0.04
      });
      const pebbleMesh = new THREE.Mesh(this._pebbleGeo, pebbleMat);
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
        const isEn = isEnLang();
        if (sg.combo === 0) {
          badgeEl.textContent = isEn ? 'Ready' : '준비';
        } else {
          badgeEl.textContent = isEn ? `${sg.combo} Hits!` : `${sg.combo}연타!`;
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

        const hitX = sg.endX;
        const hitZ = sg.endZ;
        this._spawnWaterSkipRippleAndSplash(hitX, hitZ, isPerfect);

        if (app.sound) {
          app.sound.ensureReady();
          if (typeof app.sound.playSoftBubble === 'function') {
            app.sound.playSoftBubble(0.20, { x: hitX, y: 0.05, z: hitZ });
          }
          app.sound.playPop();
        }

        const isEn = isEnLang();
        const bubbleMsg = isPerfect
          ? (isEn ? `Perfect! ${sg.combo} Hits!` : `퍼펙트! ${sg.combo}연타!`)
          : (isEn ? `${sg.combo} Hits!` : `${sg.combo}연타!`);
        if (app.playerLabel) {
          app.showSpeechBubble(app.playerLabel, bubbleMsg, 1.6);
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
      if (app && app.sound && typeof app.sound.playSoftBubble === 'function') {
        app.sound.playSoftBubble(0.15, { x: sx, y: 0.02, z: sz });
      }
      const badgeEl = document.getElementById('ol-skip-combo-badge');
      if (badgeEl) {
        const isEn = isEnLang();
        badgeEl.textContent = sg.combo > 0
          ? (isEn ? `${sg.combo} Hits!` : `${sg.combo}연타!`)
          : (isEn ? 'Plop!' : '퐁당!');
      }
    },

    _spawnWaterSkipRippleAndSplash(x, z, isGolden = false) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return;
      this._ensureNaturalPebbleAssets();

      // 1) 속도와 크기가 다른 2중 동심원 물결 파문 (안쪽 진한 물결 + 바깥쪽 넓은 잔물결)
      const innerGeo = new THREE.RingGeometry(0.10, 0.22, 32);
      innerGeo.rotateX(-Math.PI / 2);
      const innerMat = new THREE.MeshBasicMaterial({
        color: isGolden ? 0xfef08a : 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.position.set(x, 0.038, z);
      app.scene.add(innerMesh);
      this.skipGame.ripples.push({
        mesh: innerMesh,
        mat: innerMat,
        age: 0,
        maxAge: isGolden ? 0.85 : 0.72,
        maxScale: 5.2
      });

      const outerGeo = new THREE.RingGeometry(0.18, 0.28, 32);
      outerGeo.rotateX(-Math.PI / 2);
      const outerMat = new THREE.MeshBasicMaterial({
        color: isGolden ? 0x7dd3fc : 0xe0f2fe,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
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
        if (td && td.mesh && app && app.scene) {
          app.scene.remove(td.mesh);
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
      }, 1050);

      if (!app) return;

      const isEn = isEnLang();
      if (finalCombo >= 1) {
        const rewardStarsand = finalCombo >= 7 ? 4 : (finalCombo >= 4 ? 2 : 1);
        if (typeof app.addTreasure === 'function') {
          app.addTreasure('starsand', rewardStarsand, true);
        }

        const todayKey = getKstDateKey();
        if (this.myDailyBestCombo.dateKey !== todayKey) {
          this._loadMyDailySkipBest();
        }
        if (finalCombo > this.myDailyBestCombo.bestCombo) {
          this.myDailyBestCombo.dateKey = todayKey;
          this.myDailyBestCombo.bestCombo = finalCombo;
          this._saveMyDailySkipBest();
          this._syncSkipBtnLabelText();
          app.showToast(
            '',
            isEn
              ? `New personal best today: ${finalCombo} Hits! (Starsand +${rewardStarsand})`
              : `오늘 내 물수제비 최고 기록 경신! (${finalCombo}연타 · 별모래 +${rewardStarsand})`,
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
        if (td && td.mesh && app && app.scene) {
          app.scene.remove(td.mesh);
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
          if (r && r.mesh && app && app.scene) {
            app.scene.remove(r.mesh);
          }
        }
        sg.ripples = [];
        for (let i = 0; i < sg.splashDrops.length; i++) {
          const sd = sg.splashDrops[i];
          if (sd && sd.mesh && app && app.scene) {
            app.scene.remove(sd.mesh);
          }
        }
        sg.splashDrops = [];
      }
    },

    // =====================================================================
    // 매 프레임 업데이트 루프
    // =====================================================================
    update(dt) {
      if (!this._initialized || !this.app) return;
      this._syncLoungeBarVisibility();

      // 1) 오션뷰 착석 중 상태표 분 단위 갱신 + 90초 휴식 별모래 자동 보상(하루 최대 20개 상한 · 조용한 물방울 사운드만 표시)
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
              if (this.app.sound && typeof this.app.sound.playSoftBubble === 'function') {
                this.app.sound.playSoftBubble(0.08, this.app.playerPos);
              }
            }
          }
        }
      }

      // 2) 잔상 다이버 숨쉬기 애니메이션 & 실제 접속자/플레이어 접근 시 좌석 동적 양보
      if (this.app.activeSpace === 'public' && this.ghostDivers.length > 0) {
        this._ghostSeatCheckTimer += dt;
        const doSeatCheck = this._ghostSeatCheckTimer >= 1.2;
        if (doSeatCheck) {
          this._ghostSeatCheckTimer = 0;
        }
        for (let i = this.ghostDivers.length - 1; i >= 0; i--) {
          const g = this.ghostDivers[i];
          if (!g || !g.char) continue;
          if (doSeatCheck && g.seat) {
            const playerNear = Boolean(
              (this.app.isLyingOnTowel && this.app.lyingOnPublicSunbed === g.seat) ||
              (this.app.playerPos && Math.hypot(this.app.playerPos.x - g.seat.worldX, this.app.playerPos.z - g.seat.worldZ) <= 0.85)
            );
            const peerNear = Boolean(
              typeof this.app._findSeatOccupantAt === 'function' &&
              this.app._findSeatOccupantAt(g.seat.worldX, g.seat.worldZ, 0.85)
            );
            if (playerNear || peerNear) {
              this.yieldSeatForPlayer(g.seat);
              continue;
            }
          }
          g.char.update(dt, {
            isMoving: false,
            isUnderwater: false,
            isResting: true,
            isTowelLying: false,
            speedRatio: 0
          });
        }
      }

      // 3) 물수제비 자연 조약돌 포물선 & 물방울 트레일 & 수면 물결 과녁 링 업데이트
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

      // 4) 2중 동심원 수면 파문 링 확산 애니메이션
      if (sg.ripples.length > 0) {
        for (let i = sg.ripples.length - 1; i >= 0; i--) {
          const r = sg.ripples[i];
          r.age += dt;
          const p = r.age / r.maxAge;
          if (p >= 1.0) {
            if (r.mesh && this.app.scene) this.app.scene.remove(r.mesh);
            sg.ripples.splice(i, 1);
            continue;
          }
          const scale = 1.0 + p * (r.maxScale || 6.0);
          r.mesh.scale.setScalar(scale);
          r.mat.opacity = (1.0 - p) * 0.88;
        }
      }

      // 5) 착수 물방울 스플래시 입자 6개 포물선 낙하 애니메이션
      if (sg.splashDrops.length > 0) {
        for (let i = sg.splashDrops.length - 1; i >= 0; i--) {
          const sd = sg.splashDrops[i];
          sd.age += dt;
          const p = sd.age / sd.maxAge;
          if (p >= 1.0 || (sd.mesh && sd.mesh.position.y < 0.01 && sd.vy < 0)) {
            if (sd.mesh && this.app.scene) this.app.scene.remove(sd.mesh);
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
