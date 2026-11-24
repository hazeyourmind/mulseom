// =====================================================================
// [물섬 v6.10] 오션뷰 1열 명당 라운지 — 초미니멀 2알약 UI · 반투명 로그아웃 잔상 다이버 · 물수제비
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

  const STORAGE_KEY_SKIP_DAILY = 'mulseom_stone_skip_daily_v1';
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

    // 현생 상태표 & 방치 보상 타이머 (보상 타이머와 물고기 마중 타이머 완전 분리)
    activeStatusText: '',
    statusElapsedSec: 0,
    statusLastRenderedMin: 0,
    lastSavedTraceText: '',
    afkRewardTimer: 0,
    fishVisitTimer: 0,
    nextFishVisitInterval: 180,
    _ghostSeatCheckTimer: 0,
    dailyReward: {
      dateKey: '',
      earnedCount: 0
    },
    _shoreFishJump: null,

    // 실제 조개편지 기반 로그아웃 잔상 다이버 (최대 2명)
    ghostDivers: [],
    selectedGhost: null,
    _ghostHitGeo: null,
    _ghostHitMat: null,

    // 물수제비 미니게임 & 오늘 해변 1위 기록
    dailyRecord: {
      dateKey: '',
      holderName: '윤슬다이버',
      bestCombo: 6,
      isMeHolder: false
    },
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
      peakY: 1.45,
      pointerPos: 0,
      goldStart: 0.58,
      goldEnd: 0.88,
      perfectStart: 0.69,
      perfectEnd: 0.79,
      hitConsumedThisArc: false,
      sinking: false,
      sinkTimer: 0,
      stoneMesh: null,
      ripples: [],
      celebDolphin: null
    },

    init(app) {
      if (!app) return;
      this.app = app;
      if (window.Game.CuteCharacter && !window.Game.Character) {
        window.Game.Character = window.Game.CuteCharacter;
      }
      this._parseSeatUrlIntent();
      this._loadDailySkipRecord();
      this._getSyncedDailyRewardState();
      this.nextFishVisitInterval = this._rollNextFishVisitInterval();
      this._ensureDOM();
      this._ensurePlayerSkipKingBadge();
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

    _loadDailySkipRecord() {
      const todayKey = getKstDateKey();
      const defaultHolder = isEnLang() ? 'OceanDiver' : '윤슬다이버';
      this.dailyRecord = {
        dateKey: todayKey,
        holderName: defaultHolder,
        bestCombo: 6,
        isMeHolder: false
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_SKIP_DAILY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dateKey === todayKey && Number(parsed.bestCombo) >= 6) {
            this.dailyRecord.holderName = String(parsed.holderName || defaultHolder).slice(0, 16);
            this.dailyRecord.bestCombo = Math.floor(Number(parsed.bestCombo) || 6);
            this.dailyRecord.isMeHolder = Boolean(parsed.isMeHolder);
          }
        }
      } catch (e) {}
    },

    _saveDailySkipRecord() {
      try {
        localStorage.setItem(STORAGE_KEY_SKIP_DAILY, JSON.stringify(this.dailyRecord));
      } catch (e) {}
    },

    _rollNextFishVisitInterval() {
      return 150 + Math.random() * 90;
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

    _ensurePlayerSkipKingBadge() {
      const app = this.app;
      if (!app || !app.playerLabel || !app.playerLabel.wrap) return;
      let badge = app.playerLabel.wrap.querySelector('.char-skip-king-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'char-skip-king-badge title-font hidden';
        if (app.playerLabel.tag) {
          app.playerLabel.wrap.insertBefore(badge, app.playerLabel.tag);
        } else {
          app.playerLabel.wrap.appendChild(badge);
        }
      }
      app.playerLabel.skipKingBadge = badge;
      this._syncPlayerSkipKingBadgeUI();
    },

    _syncPlayerSkipKingBadgeUI() {
      const app = this.app;
      if (!app || !app.playerLabel) return;
      const badge = app.playerLabel.skipKingBadge || (app.playerLabel.wrap && app.playerLabel.wrap.querySelector('.char-skip-king-badge'));
      if (!badge) return;
      if (this.dailyRecord && this.dailyRecord.isMeHolder && this.dailyRecord.bestCombo >= 7) {
        const isEn = isEnLang();
        badge.textContent = isEn
          ? `[Today Skip #1 · ${this.dailyRecord.bestCombo} Hits]`
          : `[오늘 물수제비 1위 · ${this.dailyRecord.bestCombo}연타]`;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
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

        <div id="ol-skip-gauge-wrap" class="ol-skip-gauge-wrap hidden">
          <div class="ol-skip-gauge-head">
            <span id="ol-skip-combo-badge" class="ol-skip-combo-badge title-font">${isEn ? 'Stone Skipping · Golden Zone!' : '물수제비 · 황금 구간에서 톡!'}</span>
            <span id="ol-top-record-text" class="ol-skip-record-inline"></span>
          </div>
          <div class="ol-skip-gauge-row">
            <div id="ol-skip-track" class="ol-skip-track">
              <div id="ol-skip-gold-zone" class="ol-skip-gold-zone"></div>
              <div id="ol-skip-perfect-zone" class="ol-skip-perfect-zone"></div>
              <div id="ol-skip-pointer" class="ol-skip-pointer"></div>
            </div>
            <button id="ol-skip-hit-btn" class="ol-skip-hit-btn title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"></circle>
                <circle cx="12" cy="12" r="3" fill="currentColor"></circle>
              </svg>
              <span>${isEn ? 'Skip!' : '톡! 튕기기'}</span>
            </button>
          </div>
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
            <span id="ol-stone-skip-label">${isEn ? 'Skip Stone' : '물수제비'}</span>
          </button>
        </div>
      `;
      this._syncRecordBoardText();
    },

    _bindEvents() {
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar && !bar._olBound) {
        bar._olBound = true;
        bar.addEventListener('pointerdown', e => e.stopPropagation());
        bar.addEventListener('click', e => {
          e.stopPropagation();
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
          if (e.target.closest('#ol-skip-hit-btn')) {
            this.tryHitStoneSkip();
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
      this._syncPlayerSkipKingBadgeUI();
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
      this.fishVisitTimer = 0;
      this.nextFishVisitInterval = this._rollNextFishVisitInterval();
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      this.toggleMemoDrawer(false);
      this.closeGhostPopover();
      this._syncLoungeBarVisibility();
      if (this.activeStatusText) {
        this._renderPlayerStatusOverhead(true);
      }
    },

    onPlayerStand() {
      this._stopStoneSkip(true);
      this.toggleMemoDrawer(false);
      this.afkRewardTimer = 0;
      this.fishVisitTimer = 0;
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
      if (shouldShow) {
        this._syncRecordBoardText();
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
      const alreadySavedSameText = (this.lastSavedTraceText === text);
      this.lastSavedTraceText = text;
      if (alreadySavedSameText) return;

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

    async _copyTextToClipboard(text) {
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (e) {}
      if (!copied && typeof document !== 'undefined') {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (e) {}
      }
      return copied;
    },

    // =====================================================================
    // 실제 조개편지 기반 반투명 '로그아웃 잔상 다이버(최대 2명)' · 터치 시에만 말풍선 표시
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

      // 가짜 시드 다이버 보충 없이 실제 조개편지 데이터에서 최대 2명까지만 배치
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

      // 양끝 좌석(0, 4)을 우선 선택해 정중앙(1, 2, 3) 시야와 빈자리가 시원하게 비어 있도록 배치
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

        // 3D 캐릭터 메쉬 전체 반투명 홀로그램 잔상 처리 (transparent: true, opacity: 0.42, depthWrite: false)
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

      // 상시 검은 말풍선 비표시 (클릭 시에만 4.5초 표시)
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

      // 최초 로드 시(기준값이 한 번도 없었던 경우)에는 기존 누적 좋아요 전체에 대해 보상이 잘못 지급되지 않도록 기준값만 먼저 동기화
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

    // =====================================================================
    // 오션뷰 물수제비 튕기기(Stone Skipping) & 1줄 게이지 자동 전환
    // =====================================================================
    _syncRecordBoardText() {
      const el = document.getElementById('ol-top-record-text');
      if (!el) return;
      const todayKey = getKstDateKey();
      if (this.dailyRecord.dateKey !== todayKey) {
        this._loadDailySkipRecord();
      }
      const isEn = isEnLang();
      el.textContent = isEn
        ? `Best: ${this.dailyRecord.holderName} ${this.dailyRecord.bestCombo}`
        : `오늘 1위: ${this.dailyRecord.holderName} ${this.dailyRecord.bestCombo}연타`;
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

      const px = app.playerPos ? app.playerPos.x : 0;
      const py = app.playerPos ? app.playerPos.y : 0.35;
      const pz = app.playerPos ? app.playerPos.z : 11.75;

      sg.startX = px;
      sg.startY = py + 0.55;
      sg.startZ = pz + 0.45;
      sg.endX = px + (Math.random() - 0.5) * 0.4;
      sg.endZ = 16.5;
      sg.peakY = 1.38;

      this._configureGaugeForCombo(0);

      const stoneGroup = new THREE.Group();
      const pebbleGeo = new THREE.CylinderGeometry(0.18, 0.20, 0.065, 16);
      const pebbleMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.42,
        metalness: 0.08,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.22
      });
      const pebbleMesh = new THREE.Mesh(pebbleGeo, pebbleMat);
      stoneGroup.add(pebbleMesh);
      stoneGroup.position.set(sg.startX, sg.startY, sg.startZ);
      app.scene.add(stoneGroup);
      sg.stoneMesh = stoneGroup;

      const pillRow = document.getElementById('ol-pill-row');
      const gaugeWrap = document.getElementById('ol-skip-gauge-wrap');
      if (pillRow) pillRow.classList.add('hidden');
      if (gaugeWrap) gaugeWrap.classList.remove('hidden');
      this._syncRecordBoardText();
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
          badgeEl.textContent = isEn ? 'Stone Skipping · Golden Zone!' : '물수제비 · 황금 구간에서 톡!';
        } else {
          badgeEl.textContent = isEn ? `${sg.combo} Hits!` : `${sg.combo}연타 진행 중!`;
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
        this._spawnWaterSkipRipple(hitX, hitZ, isPerfect);
        if (isPerfect) {
          setTimeout(() => {
            this._spawnWaterSkipRipple(hitX, hitZ + 0.9, true);
          }, 90);
        }

        if (app.sound) {
          app.sound.ensureReady();
          if (typeof app.sound.playSoftBubble === 'function') {
            app.sound.playSoftBubble(0.24, { x: hitX, y: 0.05, z: hitZ });
          }
          app.sound.playPop();
        }

        const isEn = isEnLang();
        const bubbleMsg = isPerfect
          ? (isEn ? `Perfect! ${sg.combo} Hits!` : `퍼펙트! ${sg.combo}연타!`)
          : (isEn ? `${sg.combo} Hits!` : `${sg.combo}연타!`);
        if (app.playerLabel) {
          app.showSpeechBubble(app.playerLabel, bubbleMsg, 1.8);
        }

        sg.startX = hitX;
        sg.startY = 0.04;
        sg.startZ = hitZ;
        const stepZ = Math.max(1.85, 3.4 - sg.combo * 0.12);
        sg.endX = hitX + (Math.random() - 0.5) * 0.55;
        sg.endZ = Math.min(44.5, hitZ + stepZ);
        sg.peakY = Math.max(0.32, 0.96 - sg.combo * 0.045);
        sg.arcElapsed = 0;
        sg.arcDuration = Math.max(0.45, 0.84 - sg.combo * 0.032);
        sg.hitConsumedThisArc = false;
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
      const sx = sg.stoneMesh ? sg.stoneMesh.position.x : sg.endX;
      const sz = sg.stoneMesh ? sg.stoneMesh.position.z : sg.endZ;
      this._spawnWaterSkipRipple(sx, sz, false);
      if (app && app.sound && typeof app.sound.playSoftBubble === 'function') {
        app.sound.playSoftBubble(0.18, { x: sx, y: 0.02, z: sz });
      }
      const badgeEl = document.getElementById('ol-skip-combo-badge');
      if (badgeEl) {
        const isEn = isEnLang();
        badgeEl.textContent = sg.combo > 0
          ? (isEn ? `Plop! ${sg.combo} Hits` : `퐁당! ${sg.combo}연타 달성`)
          : (isEn ? 'Plop! Missed timing' : '퐁당! 아깝다');
      }
    },

    _spawnWaterSkipRipple(x, z, isGolden = false) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return;
      const geo = new THREE.RingGeometry(0.12, 0.25, 28);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: isGolden ? 0xfef08a : 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.04, z);
      app.scene.add(mesh);
      this.skipGame.ripples.push({
        mesh,
        mat,
        age: 0,
        maxAge: isGolden ? 0.95 : 0.78
      });
    },

    _finishStoneSkipRound() {
      const sg = this.skipGame;
      const app = this.app;
      const finalCombo = sg.combo;
      const finalX = sg.stoneMesh ? sg.stoneMesh.position.x : sg.endX;
      const finalZ = sg.stoneMesh ? sg.stoneMesh.position.z : sg.endZ;

      sg.active = false;
      sg.sinking = false;
      if (sg.stoneMesh && app && app.scene) {
        app.scene.remove(sg.stoneMesh);
      }
      sg.stoneMesh = null;

      // 라운드 종료 1.2초 뒤 게이지가 자동으로 닫히고 원래 알약 버튼 2개로 복귀
      if (sg.closingGaugeTimer) clearTimeout(sg.closingGaugeTimer);
      sg.closingGaugeTimer = setTimeout(() => {
        sg.closingGaugeTimer = null;
        if (!sg.active) {
          const gaugeWrap = document.getElementById('ol-skip-gauge-wrap');
          const pillRow = document.getElementById('ol-pill-row');
          if (gaugeWrap) gaugeWrap.classList.add('hidden');
          if (pillRow) pillRow.classList.remove('hidden');
        }
      }, 1200);

      if (!app) return;

      const isEn = isEnLang();
      if (finalCombo >= 1) {
        const rewardStarsand = finalCombo >= 7 ? 4 : (finalCombo >= 4 ? 2 : 1);
        if (typeof app.addTreasure === 'function') {
          app.addTreasure('starsand', rewardStarsand, true);
        }

        if (finalCombo >= 7) {
          this._spawnCelebrationSeaFriendJump(finalX, Math.min(35.0, Math.max(20.5, finalZ + 1.5)));
        }

        const todayKey = getKstDateKey();
        if (this.dailyRecord.dateKey !== todayKey) {
          this._loadDailySkipRecord();
        }

        const myName = String(
          (app.player && app.player.config && app.player.config.name) ||
          (isEn ? 'Ocean Diver' : '윤슬다이버')
        ).trim().slice(0, 16);

        if (finalCombo > this.dailyRecord.bestCombo) {
          this.dailyRecord.dateKey = todayKey;
          this.dailyRecord.holderName = myName;
          this.dailyRecord.bestCombo = finalCombo;
          this.dailyRecord.isMeHolder = true;
          this._saveDailySkipRecord();
          this._syncRecordBoardText();
          this._syncPlayerSkipKingBadgeUI();

          if (app.online && typeof app.online.sendAction === 'function') {
            const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
            app.online.sendAction('pet', `stone_skip_rec_${finalCombo}`, curSpace, myName);
          }
          if (app.sound && typeof app.sound.playTreasureChime === 'function') {
            app.sound.playTreasureChime(app.playerPos);
          }
          app.showToast(
            '',
            isEn
              ? `New Today's Beach Skip #1! (${finalCombo} Hits · Starsand +${rewardStarsand})`
              : `오늘 해변 물수제비 1위 등극! (${finalCombo}연타 · 별모래 +${rewardStarsand})`,
            isEn
              ? 'Tap here to share your #1 record!'
              : '여기를 눌러 내 기록 깨보라고 공유하기',
            5600,
            () => {
              this.shareTopSkipRecord();
            }
          );
        }
      }

      if (this.activeStatusText && this.isSeatedInLounge()) {
        setTimeout(() => {
          this._renderPlayerStatusOverhead(true);
        }, 1400);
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
      const gaugeWrap = document.getElementById('ol-skip-gauge-wrap');
      const pillRow = document.getElementById('ol-pill-row');
      if (gaugeWrap) gaugeWrap.classList.add('hidden');
      if (pillRow) pillRow.classList.remove('hidden');

      if (clearRipples) {
        for (let i = 0; i < sg.ripples.length; i++) {
          const r = sg.ripples[i];
          if (r && r.mesh && app && app.scene) {
            app.scene.remove(r.mesh);
          }
        }
        sg.ripples = [];
      }
    },

    async shareTopSkipRecord() {
      const app = this.app;
      if (!app) return;
      if (app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }
      const combo = Math.max(7, Number(this.dailyRecord.bestCombo) || 7);
      const isEn = isEnLang();
      const shareText = isEn
        ? `Today's MULSEOM Beach Stone Skipping #1 is ${combo} Hits! Come beat my record -> https://mulseom.pages.dev`
        : `오늘 물섬 해변 물수제비 1위는 ${combo}연타! 기록 깨러 오기 -> https://mulseom.pages.dev`;

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: isEn ? 'MULSEOM Beach Stone Skipping #1' : '물섬 해변 물수제비 1위 도전',
            text: shareText,
            url: 'https://mulseom.pages.dev'
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      await this._copyTextToClipboard(shareText);
      app.showToast(
        '',
        isEn ? 'Copied your #1 Stone Skipping record!' : '물수제비 1위 도발 문구와 링크를 복사했어요!',
        shareText,
        4200
      );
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
      const recMatch = /^stone_skip_rec_(\d+)$/.exec(actionCode);
      if (recMatch) {
        const remoteCombo = Math.floor(Number(recMatch[1]) || 0);
        const peerName = String(
          extraText || (peer && peer.cfg && peer.cfg.name) || (isEnLang() ? 'Ocean Diver' : '윤슬다이버')
        ).trim().slice(0, 16);
        const todayKey = getKstDateKey();
        if (this.dailyRecord.dateKey !== todayKey) {
          this._loadDailySkipRecord();
        }
        if (remoteCombo > this.dailyRecord.bestCombo) {
          this.dailyRecord.dateKey = todayKey;
          this.dailyRecord.holderName = peerName;
          this.dailyRecord.bestCombo = remoteCombo;
          this.dailyRecord.isMeHolder = false;
          this._saveDailySkipRecord();
          this._syncRecordBoardText();
          this._syncPlayerSkipKingBadgeUI();
        }
        return true;
      }
      return false;
    },

    // =====================================================================
    // 7연타 이상 바다 친구(돌고래) 축하 점프 & 90초 방치 내 물고기 물가 마중 점프
    // =====================================================================
    _spawnCelebrationSeaFriendJump(x, z) {
      const app = this.app;
      const THREE = window.THREE;
      if (!app || !app.scene || !THREE) return;

      if (this.skipGame.celebDolphin && this.skipGame.celebDolphin.group) {
        app.scene.remove(this.skipGame.celebDolphin.group);
      }

      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.28,
        metalness: 0.12,
        emissive: 0x0284c7,
        emissiveIntensity: 0.25
      });
      const bellyMat = new THREE.MeshStandardMaterial({
        color: 0xf0f9ff,
        roughness: 0.35
      });

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.95, 8, 14), bodyMat);
      torso.rotation.x = Math.PI / 2;
      group.add(torso);

      const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.82, 6, 12), bellyMat);
      belly.rotation.x = Math.PI / 2;
      belly.position.y = -0.07;
      group.add(belly);

      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 6), bodyMat);
      dorsal.position.set(0, 0.32, -0.08);
      dorsal.rotation.x = -0.35;
      group.add(dorsal);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.36, 4), bodyMat);
      tail.position.set(0, 0, -0.72);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(1.4, 0.35, 1.0);
      group.add(tail);

      group.position.set(x - 1.8, -0.6, z);
      app.scene.add(group);

      if (app.creaturesMgr) {
        if (typeof app.creaturesMgr.spawnBubbleRing === 'function') {
          app.creaturesMgr.spawnBubbleRing({ x, y: 0.15, z }, true);
        }
        if (typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
          app.creaturesMgr.spawnHeartBubbles({ x, y: 0.8, z }, 12, true);
        }
      }
      if (app.sound && typeof app.sound.playTreasureChime === 'function') {
        app.sound.playTreasureChime({ x, y: 0.5, z });
      }

      this.skipGame.celebDolphin = {
        group,
        startX: x - 1.8,
        endX: x + 1.8,
        z,
        age: 0,
        duration: 1.45
      };
    },

    _triggerAfkMyFishShoreVisit() {
      const app = this.app;
      if (!app || !app.playerPos) return;
      const hasAnyCustomFish =
        (Array.isArray(app.myCustomFishes) && app.myCustomFishes.length > 0) ||
        (Array.isArray(app.releasedCustomFishes) && app.releasedCustomFishes.length > 0);
      if (!hasAnyCustomFish) return;

      const targetX = app.playerPos.x;
      const targetZ = 17.8;

      if (app._publicOutingFishInstance && app._publicOutingFishInstance.root) {
        const inst = app._publicOutingFishInstance;
        inst.wpX = targetX;
        inst.wpZ = targetZ;
        this._shoreFishJump = {
          root: inst.root,
          baseX: targetX,
          baseZ: targetZ,
          baseY: inst.root.position.y || -0.75,
          age: 0,
          duration: 1.35,
          isTempMesh: false
        };
      } else {
        this._spawnCelebrationSeaFriendJump(targetX, targetZ);
      }

      if (app.creaturesMgr) {
        if (typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
          app.creaturesMgr.spawnHeartBubbles({ x: targetX, y: 0.45, z: targetZ }, 9, true);
        }
        if (typeof app.creaturesMgr.spawnBubbleRing === 'function') {
          app.creaturesMgr.spawnBubbleRing({ x: targetX, y: 0.12, z: targetZ }, true);
        }
      }
    },

    // =====================================================================
    // 매 프레임 업데이트 루프
    // =====================================================================
    update(dt) {
      if (!this._initialized || !this.app) return;
      this._syncLoungeBarVisibility();

      // 1) 오션뷰 착석 중 상태표 분 단위 갱신 + 90초 방치 별모래(하루 최대 20개 상한) + 내 물고기 랜덤 마중(150~240초) 분리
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

        this.fishVisitTimer += dt;
        if (this.fishVisitTimer >= this.nextFishVisitInterval) {
          this.fishVisitTimer = 0;
          this.nextFishVisitInterval = this._rollNextFishVisitInterval();
          this._triggerAfkMyFishShoreVisit();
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

      // 3) 물수제비 포물선 & 게이지 업데이트
      const sg = this.skipGame;
      if (sg.active) {
        if (sg.sinking) {
          sg.sinkTimer -= dt;
          if (sg.stoneMesh) {
            sg.stoneMesh.position.y -= dt * 1.1;
          }
          if (sg.sinkTimer <= 0) {
            this._finishStoneSkipRound();
          }
        } else {
          sg.arcElapsed += dt;
          const t = Math.min(1.05, sg.arcElapsed / Math.max(0.25, sg.arcDuration));
          sg.pointerPos = Math.min(1.0, t);
          this._updateSkipGaugeDOM();

          if (sg.stoneMesh) {
            const clampedT = Math.min(1.0, t);
            const curX = sg.startX + (sg.endX - sg.startX) * clampedT;
            const curZ = sg.startZ + (sg.endZ - sg.startZ) * clampedT;
            const linearY = sg.startY + (0.03 - sg.startY) * clampedT;
            const arcLift = 4.0 * sg.peakY * clampedT * (1.0 - clampedT);
            sg.stoneMesh.position.set(curX, linearY + arcLift, curZ);
            sg.stoneMesh.rotation.y += dt * 14.0;
          }

          if (t >= 1.0 && !sg.hitConsumedThisArc) {
            this._triggerStoneSink();
          }
        }
      }

      // 4) 수면 파문 링 확산 애니메이션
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
          const scale = 1.0 + p * 6.2;
          r.mesh.scale.setScalar(scale);
          r.mat.opacity = (1.0 - p) * 0.88;
        }
      }

      // 5) 7연타 축하 돌고래 도약 애니메이션
      if (sg.celebDolphin) {
        const cd = sg.celebDolphin;
        cd.age += dt;
        const p = cd.age / cd.duration;
        if (p >= 1.0) {
          if (cd.group && this.app.scene) this.app.scene.remove(cd.group);
          sg.celebDolphin = null;
        } else if (cd.group) {
          const cx = cd.startX + (cd.endX - cd.startX) * p;
          const cy = -0.6 + Math.sin(p * Math.PI) * 2.95;
          cd.group.position.set(cx, cy, cd.z);
          cd.group.rotation.y = Math.PI * 0.5;
          cd.group.rotation.x = -(0.5 - p) * 1.45;
        }
      }

      // 6) 90초 방치 내 물고기 물가 마중 점프 애니메이션
      if (this._shoreFishJump) {
        const sj = this._shoreFishJump;
        sj.age += dt;
        const p = sj.age / sj.duration;
        if (p >= 1.0) {
          if (sj.root) sj.root.position.y = sj.baseY;
          this._shoreFishJump = null;
        } else if (sj.root) {
          sj.root.position.x = sj.baseX;
          sj.root.position.z = sj.baseZ;
          sj.root.position.y = sj.baseY + Math.sin(p * Math.PI) * 1.65;
        }
      }
    }
  };

  window.Game.OceanLounge = OceanLounge;
})();
