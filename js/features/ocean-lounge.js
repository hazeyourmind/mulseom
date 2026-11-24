// =====================================================================
// [물섬 v6.9] 오션뷰 1열 명당 라운지 · 인스타 메모식 현생 상태표 & 잔상 다이버 · 물수제비 튕기기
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

  const SEED_GHOSTS_KO = [
    {
      id: 'ghost_seed_mon',
      author: '판교불나방',
      message: '월요일 실화냐...',
      likes: 4,
      isSeed: true,
      skin: '#ffe0cc',
      suit: '#38bdf8',
      hair: 'short',
      hairColor: '#1e293b'
    },
    {
      id: 'ghost_seed_coffee',
      author: '아아수혈러',
      message: '바다 소리 들으며 작업 중',
      likes: 7,
      isSeed: true,
      skin: '#ffeadb',
      suit: '#f472b6',
      hair: 'bob',
      hairColor: '#451a03'
    },
    {
      id: 'ghost_seed_job',
      author: '취준생다이버',
      message: '오늘 면접 붙게 해주세요',
      likes: 12,
      isSeed: true,
      skin: '#ffd8be',
      suit: '#34d399',
      hair: 'parted',
      hairColor: '#334155'
    }
  ];

  const SEED_GHOSTS_EN = [
    {
      id: 'ghost_seed_mon',
      author: 'OfficeDiver',
      message: 'Is it really Monday...',
      likes: 4,
      isSeed: true,
      skin: '#ffe0cc',
      suit: '#38bdf8',
      hair: 'short',
      hairColor: '#1e293b'
    },
    {
      id: 'ghost_seed_coffee',
      author: 'IcedLatte',
      message: 'Working with ocean waves',
      likes: 7,
      isSeed: true,
      skin: '#ffeadb',
      suit: '#f472b6',
      hair: 'bob',
      hairColor: '#451a03'
    },
    {
      id: 'ghost_seed_job',
      author: 'DreamSeeker',
      message: 'Hope I pass my interview today',
      likes: 12,
      isSeed: true,
      skin: '#ffd8be',
      suit: '#34d399',
      hair: 'parted',
      hairColor: '#334155'
    }
  ];

  const GHOST_STYLE_PALETTES = [
    { skin: '#ffe2ce', suit: '#38bdf8', fins: '#7dd3fc', hair: 'short', hairColor: '#1e293b' },
    { skin: '#ffeadb', suit: '#f472b6', fins: '#f9a8d4', hair: 'bob', hairColor: '#3f2314' },
    { skin: '#ffd8be', suit: '#34d399', fins: '#6ee7b7', hair: 'parted', hairColor: '#334155' },
    { skin: '#ffe6d5', suit: '#a78bfa', fins: '#c4b5fd', hair: 'ponytail', hairColor: '#27272a' },
    { skin: '#ffdfc8', suit: '#fb923c', fins: '#fdba74', hair: 'short', hairColor: '#431407' }
  ];

  const STORAGE_KEY_SKIP_DAILY = 'mulseom_stone_skip_daily_v1';
  const STORAGE_KEY_KNOWN_SHELL_LIKES = 'mulseom_last_known_shell_likes_v1';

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

    // 현생 상태표 & 방치 보상 타이머
    activeStatusText: '',
    statusElapsedSec: 0,
    statusLastRenderedMin: 0,
    traceAutoSaveTimer: 0,
    lastSavedTraceText: '',
    afkRewardTimer: 0,
    _shoreFishJump: null,

    // 잔상 다이버 (최대 3명)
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
      this._ensureDOM();
      this._ensurePlayerSkipKingBadge();
      this._bindEvents();
      this._initialized = true;

      // 부팅 직후 기본 잔상 다이버 선배치 (이후 _fetchAndSpawnDriftShells 완료 시 실제 유저 흔적으로 즉시 갱신)
      setTimeout(() => {
        if (this.app && this.app.activeSpace === 'public') {
          this.refreshGhostDivers();
        }
      }, 950);

      // ?seat=0..4 옆자리 초대 링크 자동 착석 처리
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
          <div id="ol-ghost-msg" class="ol-ghost-msg">바다 소리 들으며 작업 중</div>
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

    _renderBarContents(bar) {
      const isEn = isEnLang();
      const chips = isEn ? PRESET_CHIPS_EN : PRESET_CHIPS_KO;
      const chipsHtml = chips.map((c, idx) => {
        const activeCls = this.activeStatusText === c ? ' active' : '';
        return `<button type="button" class="ol-status-chip title-font${activeCls}" data-chip-idx="${idx}">${c}</button>`;
      }).join('');

      bar.innerHTML = `
        <div id="ol-skip-gauge-wrap" class="ol-skip-gauge-wrap hidden">
          <div class="ol-skip-gauge-head">
            <span id="ol-skip-combo-badge" class="ol-skip-combo-badge title-font">${isEn ? 'Stone Skipping · Ready' : '물수제비 · 황금 구간에서 톡!'}</span>
            <span id="ol-skip-hint-sub" class="ol-skip-hint-sub">${isEn ? 'Space or Tap button' : '스페이스바 또는 버튼 터치'}</span>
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

        <div class="ol-top-row">
          <div id="ol-chip-scroll" class="ol-chip-scroll" role="group" aria-label="${isEn ? 'Current status presets' : '현생 상태 프리셋'}">
            ${chipsHtml}
          </div>
          <form id="ol-status-form" class="ol-status-form" autocomplete="off">
            <input id="ol-status-input" class="ol-status-input" type="text" maxlength="18" placeholder="${isEn ? 'Your status memo (18 chars)' : '지금 내 상태 한마디 (18자)'}" value="${this.activeStatusText.replace(/"/g, '&quot;')}" />
            <button id="ol-leave-trace-btn" class="ol-action-btn trace-btn title-font" type="submit">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M12 20h9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"></path>
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"></path>
              </svg>
              <span id="ol-leave-trace-label">${isEn ? 'Leave Trace' : '흔적 남기기'}</span>
            </button>
          </form>
        </div>

        <div class="ol-bottom-row">
          <div class="ol-record-wrap">
            <span class="ol-record-badge title-font">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>
                <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path>
              </svg>
              <span id="ol-top-record-text"></span>
            </span>
            <button id="ol-share-record-btn" class="ol-mini-share-btn title-font hidden" type="button">
              <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
                <circle cx="18" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.8"></circle>
                <circle cx="6" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"></circle>
                <circle cx="18" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="1.8"></circle>
                <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" stroke="currentColor" stroke-width="1.8"></line>
                <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" stroke="currentColor" stroke-width="1.8"></line>
              </svg>
              <span id="ol-share-record-label">${isEn ? 'Brag #1' : '내 기록 공유'}</span>
            </button>
          </div>

          <div class="ol-actions-right">
            <button id="ol-stone-skip-btn" class="ol-action-btn primary title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <ellipse cx="12" cy="17" rx="8" ry="3" fill="none" stroke="currentColor" stroke-width="1.8"></ellipse>
                <path d="M5 10c2.5-3.5 6-3.5 8.5 0 2-2.2 4.5-2.2 6.5 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
              </svg>
              <span id="ol-stone-skip-label">${isEn ? 'Skip Stone' : '물수제비'}</span>
            </button>

            <button id="ol-invite-seat-btn" class="ol-action-btn title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
                <circle cx="9" cy="7" r="4" fill="none" stroke="currentColor" stroke-width="1.8"></circle>
                <line x1="19" y1="8" x2="19" y2="14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></line>
                <line x1="22" y1="11" x2="16" y2="11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></line>
              </svg>
              <span id="ol-invite-seat-label">${isEn ? 'Invite Next Seat' : '옆자리 초대'}</span>
            </button>

            <button id="ol-stand-up-btn" class="ol-action-btn stand-btn title-font" type="button">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <polyline points="18 15 12 9 6 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></polyline>
              </svg>
              <span id="ol-stand-up-label">${isEn ? 'Stand Up' : '일어나기'}</span>
            </button>
          </div>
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
          const chipBtn = e.target.closest('.ol-status-chip');
          if (chipBtn) {
            const text = String(chipBtn.textContent || '').trim();
            if (text) {
              this.setPlayerStatusMemo(text, false);
            }
            return;
          }
          if (e.target.closest('#ol-stone-skip-btn')) {
            this.startStoneSkip();
            return;
          }
          if (e.target.closest('#ol-skip-hit-btn')) {
            this.tryHitStoneSkip();
            return;
          }
          if (e.target.closest('#ol-invite-seat-btn')) {
            this.shareAdjacentSeatInviteLink();
            return;
          }
          if (e.target.closest('#ol-share-record-btn')) {
            this.shareTopSkipRecord();
            return;
          }
          if (e.target.closest('#ol-stand-up-btn')) {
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
            const raw = input ? String(input.value || '').trim().slice(0, 18) : '';
            const textToSave = raw || this.activeStatusText || (isEnLang() ? PRESET_CHIPS_EN[3] : PRESET_CHIPS_KO[3]);
            this.setPlayerStatusMemo(textToSave, true);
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

    onLanguageChange() {
      const bar = document.getElementById('ocean-lounge-bar');
      if (bar) {
        this._renderBarContents(bar);
      }
      this._syncPlayerSkipKingBadgeUI();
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
      this.traceAutoSaveTimer = 0;
      this.statusElapsedSec = 0;
      this.statusLastRenderedMin = 0;
      this.closeGhostPopover();
      this._syncLoungeBarVisibility();
      if (this.activeStatusText) {
        this._renderPlayerStatusOverhead(true);
      }
    },

    onPlayerStand() {
      this._stopStoneSkip(true);
      this.afkRewardTimer = 0;
      this.traceAutoSaveTimer = 0;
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
        this.closeGhostPopover();
      }
      this._syncGhostDiversVisibility();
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

    setPlayerStatusMemo(rawText, immediateSaveTrace = false) {
      const app = this.app;
      if (!app) return;
      const clean = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 18);
      if (!clean) return;

      if (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateShellLetter === 'function') {
        const chk = window.Game.ChatFilter.validateShellLetter(clean, { maxLen: 18 });
        if (chk && !chk.ok) {
          if (app.sound) app.sound.playPop();
          app.showToast('', chk.reason || '사용할 수 없는 표현이 포함되어 있어요', '');
          return;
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
        this.traceAutoSaveTimer = 0;
      }

      const input = document.getElementById('ol-status-input');
      if (input && input.value !== clean) {
        input.value = clean;
      }
      document.querySelectorAll('#ocean-lounge-bar .ol-status-chip').forEach(btn => {
        btn.classList.toggle('active', String(btn.textContent || '').trim() === clean);
      });

      this._renderPlayerStatusOverhead(true);

      if (app.online && typeof app.online.sendAction === 'function') {
        const curSpace = typeof app._getMyNetSpaceId === 'function' ? app._getMyNetSpaceId() : 'public:island-1';
        app.online.sendAction('pet', 'ol_status', curSpace, clean);
      }

      if (immediateSaveTrace) {
        this.saveOceanLoungeTrace(clean, true);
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
      if (!isManualClick && this.lastSavedTraceText === text) return;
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
        app.creaturesMgr.spawnHeartBubbles(app.playerPos, 6, true);
      }
      app.showToast(
        '',
        isEn
          ? 'Left your trace in the 1st-row Ocean Lounge! Your diver will guard the beach even after you leave.'
          : '오션뷰 1열에 내 흔적을 남겼어요! 창을 닫아도 내 캐릭터가 잠시 해변을 지켜요',
        '',
        4200
      );
    },

    // =====================================================================
    // 오션뷰 1열 좌석 조회 & 옆자리 초대 & ?seat= 자동 착석
    // =====================================================================
    getOceanViewFirstRowSeats() {
      const app = this.app;
      if (!app || !app.world) return [];
      if (typeof app.world.ensureOceanViewFirstRowSeats === 'function') {
        if (!Array.isArray(app.world.publicSunbeds) || app.world.publicSunbeds.filter(s => s && s.isOceanViewFirstRow).length < 5) {
          app.world.ensureOceanViewFirstRowSeats();
        }
      }
      const list = Array.isArray(app.world.publicSunbeds)
        ? app.world.publicSunbeds.filter(s => s && s.isOceanViewFirstRow)
        : [];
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
        // 해당 슬롯에 실제 다른 접속자가 앉아 있으면 가장 가까운 빈 오션뷰 1열 좌석 선택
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

    async shareAdjacentSeatInviteLink() {
      const app = this.app;
      if (!app) return;
      if (app.sound) {
        app.sound.ensureReady();
        app.sound.playPop();
      }
      const seats = this.getOceanViewFirstRowSeats();
      const curSeat = app.lyingOnPublicSunbed;
      const curSlot = (curSeat && Number.isInteger(curSeat.oceanRowSlot) && curSeat.oceanRowSlot >= 0)
        ? curSeat.oceanRowSlot
        : 2;

      const candidateSlots = [curSlot + 1, curSlot - 1, 2, 1, 3, 0, 4].filter(s => s >= 0 && s <= 4);
      let targetSlot = (curSlot + 1) <= 4 ? (curSlot + 1) : (curSlot - 1);
      for (let i = 0; i < candidateSlots.length; i++) {
        const slotNum = candidateSlots[i];
        if (slotNum === curSlot) continue;
        const seatObj = seats.find(s => s.oceanRowSlot === slotNum);
        const occupiedByPeer = seatObj && typeof app._findSeatOccupantAt === 'function'
          ? Boolean(app._findSeatOccupantAt(seatObj.worldX, seatObj.worldZ, 0.82))
          : false;
        if (!occupiedByPeer) {
          targetSlot = slotNum;
          break;
        }
      }

      const origin = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null')
        ? window.location.origin
        : 'https://mulseom.pages.dev';
      const pathname = (typeof window !== 'undefined' && window.location && window.location.pathname)
        ? window.location.pathname
        : '/';
      const inviteUrl = `${origin}${pathname}?seat=${targetSlot}`;

      await this._copyTextToClipboard(inviteUrl);
      const isEn = isEnLang();
      app.showToast(
        '',
        isEn
          ? 'Copied the next-seat invite link! Send it to a friend to sit side by side.'
          : '옆자리 초대 링크를 복사했어요! 친구에게 보내 나란히 앉아보세요',
        inviteUrl,
        4200
      );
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
    // 잔상 다이버(Ghost Diver) 스폰 · 자리 양보 · 원클릭 공감 콕 · 재방문 알림
    // =====================================================================
    refreshGhostDivers() {
      const app = this.app;
      if (!app || !app.world || !app.scene) return;
      const CharClass = window.Game.CuteCharacter || window.Game.Character;
      if (!CharClass) return;

      const seats = this.getOceanViewFirstRowSeats();
      if (seats.length === 0) return;

      const myName = String(
        (app.player && app.player.config && app.player.config.name) || ''
      ).trim();

      // 플레이어나 실제 접속 다이버(remotePeers)가 앉지 않은 빈 오션뷰 좌석 계산
      const availableSeats = seats.filter(seat => {
        if (app.isLyingOnTowel && app.lyingOnPublicSunbed === seat) return false;
        if (app.playerPos && Math.hypot(app.playerPos.x - seat.worldX, app.playerPos.z - seat.worldZ) <= 0.85) return false;
        if (typeof app._findSeatOccupantAt === 'function' && app._findSeatOccupantAt(seat.worldX, seat.worldZ, 0.85)) {
          return false;
        }
        return true;
      });

      // 항상 최소 2석(좌석이 부족하면 최소 1석)은 플레이어가 바로 앉을 수 있게 빈자리로 남겨두고 최대 3석에만 잔상 다이버 배치
      const maxGhostCount = Math.max(0, Math.min(3, availableSeats.length - 2));
      if (maxGhostCount === 0) {
        this._clearAllGhostDivers();
        return;
      }

      // 1순위: 서버/월드 조개편지 (topic === 'ocean_lounge' 우선, 그다음 최신 표류 조개편지)
      const rawLetters = [];
      const seenIds = new Set();
      const pushCandidate = (it) => {
        if (!it || !it.message) return;
        const id = String(it.id || `${it.author}_${it.message}`);
        if (seenIds.has(id)) return;
        const author = String(it.author || it.authorName || (isEnLang() ? 'Ocean Diver' : '바다 여행자')).trim();
        if (myName && author === myName) return;
        seenIds.add(id);
        rawLetters.push({
          id: String(it.id || id),
          author,
          message: String(it.message).trim().slice(0, 28),
          topic: String(it.topic || ''),
          likes: Math.max(0, Math.floor(Number(it.likes) || 0)),
          createdAt: Number(it.createdAt) || Date.now(),
          isSeed: Boolean(it.isSeed),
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

      rawLetters.sort((a, b) => {
        const aLounge = a.topic === 'ocean_lounge' ? 1 : 0;
        const bLounge = b.topic === 'ocean_lounge' ? 1 : 0;
        if (aLounge !== bLounge) return bLounge - aLounge;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });

      const seeds = isEnLang() ? SEED_GHOSTS_EN : SEED_GHOSTS_KO;
      for (let i = 0; i < seeds.length && rawLetters.length < maxGhostCount; i++) {
        pushCandidate(seeds[i]);
      }

      const chosenLetters = rawLetters.slice(0, maxGhostCount);

      // 좌석 배치: 양끝과 징검다리 슬롯(예: 0, 3, 4 또는 0, 1, 4)을 선택하여 정중앙(slot 2) 근처 빈자리가 자연스럽게 남도록 정렬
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
          skin: entry.skin || pal.skin,
          suit: entry.suit || pal.suit,
          fins: pal.fins,
          hair: entry.hair || pal.hair,
          hairColor: entry.hairColor || pal.hairColor,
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
        app.scene.add(char.group);

        let hitMesh = null;
        if (this._ghostHitGeo && this._ghostHitMat) {
          hitMesh = new THREE.Mesh(this._ghostHitGeo, this._ghostHitMat);
          hitMesh.position.y = 0.85;
          char.group.add(hitMesh);
        }

        const label = typeof app._createCharacterLabel === 'function'
          ? app._createCharacterLabel(entry.author, false, char.group, char, 'remote')
          : null;

        const ghostObj = {
          id: entry.id,
          author: entry.author,
          message: entry.message,
          likes: entry.likes,
          isSeed: entry.isSeed,
          shellRef: entry.shellRef,
          seat,
          char,
          hitMesh,
          label,
          bubbleMaintainTimer: 0
        };
        if (hitMesh) {
          hitMesh.userData.ghostDiver = ghostObj;
        }
        this.ghostDivers.push(ghostObj);
        this._applyGhostBubble(ghostObj);
      }
    },

    _applyGhostBubble(ghostObj) {
      const app = this.app;
      if (!app || !ghostObj || !ghostObj.label) return;
      const isEn = isEnLang();
      const likeSuffix = ghostObj.likes > 0
        ? (isEn ? ` · Like ${ghostObj.likes}` : ` · 공감 ${ghostObj.likes}`)
        : '';
      const bubbleText = `${ghostObj.message}${likeSuffix}`;
      app.showSpeechBubble(ghostObj.label, bubbleText, 120.0, {
        onClick: () => {
          this.openGhostPopover(ghostObj);
        }
      });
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
      const visible = Boolean(app && app.activeSpace === 'public' && !app.isWardrobeOpen);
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
        if (hitGhost.label) {
          const isEn = isEnLang();
          this.app.showSpeechBubble(
            hitGhost.label,
            isEn ? 'Here, take this seat! Enjoy the ocean view' : '자리 양보할게요, 오션뷰 편히 쉬세요',
            3.6,
            {
              onClick: () => this.openGhostPopover(hitGhost)
            }
          );
          setTimeout(() => {
            if (this.ghostDivers.includes(hitGhost)) {
              this._applyGhostBubble(hitGhost);
            }
          }, 3700);
        }
      } else {
        // 빈자리가 없으면 해당 잔상 다이버를 제거해 플레이어 착석을 100% 보장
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
      // 물수제비 진행 중이면 화면 탭으로 즉시 타이밍 타격!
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
          this.openGhostPopover(ghost);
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

      if (authorEl) authorEl.textContent = `From. ${ghost.author}`;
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

      this._applyGhostBubble(ghost);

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

      if (!ghost.isSeed && ghost.id) {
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

      // 실제 조개편지 또는 시드 편지를 조개편지 읽기/답장 모달로 연결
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
      const letters = Array.isArray(data.letters) ? data.letters : [];
      const totalLikes = letters.reduce((acc, it) => acc + Math.max(0, Math.floor(Number(it && it.likes) || 0)), 0);
      let prevKnown = 0;
      let hasPrevRecord = false;
      try {
        const raw = localStorage.getItem(STORAGE_KEY_KNOWN_SHELL_LIKES);
        if (raw !== null) {
          hasPrevRecord = true;
          prevKnown = Math.max(0, Math.floor(Number(raw) || 0));
        }
      } catch (e) {}

      try {
        localStorage.setItem(STORAGE_KEY_KNOWN_SHELL_LIKES, String(totalLikes));
      } catch (e) {}

      if (hasPrevRecord && totalLikes > prevKnown) {
        const delta = totalLikes - prevKnown;
        const bonus = Math.min(12, delta * 2);
        if (typeof this.app.addTreasure === 'function') {
          this.app.addTreasure('starsand', bonus, true);
        }
        const isEn = isEnLang();
        this.app.showToast(
          '',
          isEn
            ? `While you were away, ${delta} divers empathized with your trace! (Starsand +${bonus})`
            : `자리 비운 사이 다이버 ${delta}명이 내 흔적에 공감하고 갔어요! (별모래 +${bonus})`,
          '',
          4800
        );
      }
    },

    // =====================================================================
    // 오션뷰 물수제비 튕기기(Stone Skipping) & 오늘 해변 1위
    // =====================================================================
    _syncRecordBoardText() {
      const el = document.getElementById('ol-top-record-text');
      const shareBtn = document.getElementById('ol-share-record-btn');
      if (!el) return;
      const todayKey = getKstDateKey();
      if (this.dailyRecord.dateKey !== todayKey) {
        this._loadDailySkipRecord();
      }
      const isEn = isEnLang();
      el.textContent = isEn
        ? `Today Skip #1: ${this.dailyRecord.holderName} ${this.dailyRecord.bestCombo} Hits`
        : `오늘 물수제비 1위: ${this.dailyRecord.holderName} ${this.dailyRecord.bestCombo}연타`;
      if (shareBtn) {
        shareBtn.classList.toggle('hidden', !(this.dailyRecord.isMeHolder && this.dailyRecord.bestCombo >= 7));
      }
    },

    startStoneSkip() {
      const app = this.app;
      if (!app || !app.world || !app.scene || !this.isSeatedInLounge()) return;
      const THREE = window.THREE;
      if (!THREE) return;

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

      // 납작한 조약돌 3D 메쉬 생성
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

      const gaugeWrap = document.getElementById('ol-skip-gauge-wrap');
      if (gaugeWrap) gaugeWrap.classList.remove('hidden');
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
      if (badgeEl) {
        const isEn = isEnLang();
        if (sg.combo === 0) {
          badgeEl.textContent = isEn ? 'Stone Skipping · Hit the Golden Zone!' : '물수제비 · 황금 구간에서 톡!';
        } else {
          badgeEl.textContent = isEn ? `${sg.combo} Hits! Keep going!` : `${sg.combo}연타 진행 중!`;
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

        // 다음 포물선 도약 세팅 (z = 16.5 -> 42.0 방향으로 점점 빠르고 낮게 통통 도약)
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
        // 너무 일찍 또는 너무 늦게 누름 -> 퐁당!
        this._triggerStoneSink();
      }
    },

    _triggerStoneSink() {
      const sg = this.skipGame;
      const app = this.app;
      if (!sg.active || sg.sinking) return;
      sg.sinking = true;
      sg.sinkTimer = 0.45;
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
          ? (isEn ? `Plop! Finished at ${sg.combo} Hits` : `퐁당! ${sg.combo}연타 달성`)
          : (isEn ? 'Plop! Try timing the golden zone' : '퐁당! 황금 구간에 맞춰 눌러보세요');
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

      this._stopStoneSkip(false);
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
              ? 'Tap here to share your #1 record and challenge friends!'
              : '여기를 눌러 내 기록 깨보라고 공유하기',
            6200,
            () => {
              this.shareTopSkipRecord();
            }
          );
        } else {
          app.showToast(
            '',
            isEn
              ? `Stone Skip ${finalCombo} Hits! (Starsand +${rewardStarsand})`
              : `물수제비 ${finalCombo}연타 성공! (별모래 +${rewardStarsand})`,
            finalCombo >= 7
              ? (isEn ? 'A sea friend jumped out to celebrate with you!' : '앞바다에서 바다 친구가 축하 점프를 해줬어요!')
              : '',
            3200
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
      sg.active = false;
      sg.sinking = false;
      if (sg.stoneMesh && app && app.scene) {
        app.scene.remove(sg.stoneMesh);
      }
      sg.stoneMesh = null;
      const gaugeWrap = document.getElementById('ol-skip-gauge-wrap');
      if (gaugeWrap) gaugeWrap.classList.add('hidden');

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

      // 1) 오션뷰 착석 중 상태표 분 단위 갱신 + 10초 자동 흔적 보관 + 90초 방치 별모래/내 물고기 보상
      if (this.isSeatedInLounge()) {
        if (this.activeStatusText) {
          this.statusElapsedSec += dt;
          this._renderPlayerStatusOverhead(false);

          if (this.lastSavedTraceText !== this.activeStatusText) {
            this.traceAutoSaveTimer += dt;
            if (this.traceAutoSaveTimer >= 10.0) {
              this.traceAutoSaveTimer = 0;
              this.saveOceanLoungeTrace(this.activeStatusText, false);
            }
          }
        }

        this.afkRewardTimer += dt;
        if (this.afkRewardTimer >= 90.0) {
          this.afkRewardTimer = 0;
          if (typeof this.app.addTreasure === 'function') {
            this.app.addTreasure('starsand', 2, true);
          }
          if (this.app.sound && typeof this.app.sound.playSoftBubble === 'function') {
            this.app.sound.playSoftBubble(0.14, this.app.playerPos);
          }
          this._triggerAfkMyFishShoreVisit();
        }
      }

      // 2) 잔상 다이버 숨쉬기 애니메이션 및 말풍선 유지
      if (this.app.activeSpace === 'public' && this.ghostDivers.length > 0) {
        for (let i = 0; i < this.ghostDivers.length; i++) {
          const g = this.ghostDivers[i];
          if (!g || !g.char) continue;
          g.char.update(dt, {
            isMoving: false,
            isUnderwater: false,
            isResting: true,
            isTowelLying: false,
            speedRatio: 0
          });
          if (g.label && g.label.bubbleTimer < 30.0) {
            this._applyGhostBubble(g);
          }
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
