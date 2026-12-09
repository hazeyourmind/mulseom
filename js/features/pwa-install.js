// [v776] 물섬 PWA('홈 화면에 추가') 프로필 메뉴 버튼 · 설치 안내 모달 · 3분 체류 휴식 타이밍 권유 & 별모래 50개 보너스 모듈
(function () {
  window.Game = window.Game || {};

  const VISIT_COUNT_KEY = 'mulseom_visit_count_v1';
  const VISIT_DAY_KEY = 'mulseom_visit_day_v1';
  const STAY_PROMPT_LAST_AT_KEY = 'mulseom_pwa_stay3m_prompt_at_v1';
  const STAY_PROMPT_THRESHOLD_MS = 3 * 60 * 1000; // 누적 3분
  const STAY_PROMPT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7일 쿨다운
  const PWA_BONUS_AMOUNT = 50;
  const PWA_BONUS_GUEST_GRANTED_KEY = 'mulseom_pwa_bonus50_guest_granted_v1';
  const PWA_BONUS_PENDING_ACCOUNT_KEY = 'mulseom_pwa_bonus50_pending_account_v1';
  const PWA_BONUS_UID_PREFIX = 'mulseom_pwa_bonus50_uid_';

  let deferredPrompt = null;
  let initialized = false;
  let boundApp = null;
  let stayPromptShownThisVisit = false;
  let stayAccumMs = 0;
  let lastStayTickAt = Date.now();
  let stayPollTimer = null;

  (function seedInitialBootElapsed() {
    try {
      const bm = window.__mulseomBootMetric;
      if (bm && Number(bm.t0) > 0 && typeof performance !== 'undefined' && typeof performance.now === 'function') {
        const bootElapsed = Math.max(0, Math.min(30000, Math.floor(performance.now() - Number(bm.t0))));
        stayAccumMs = bootElapsed;
      }
    } catch (e) {}
  })();

  function getKstDayKey() {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    return now.toISOString().slice(0, 10);
  }

  function getVisitCount() {
    try {
      const n = parseInt(localStorage.getItem(VISIT_COUNT_KEY) || '0', 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch (e) {
      return 0;
    }
  }

  function recordDailyVisit() {
    try {
      const today = getKstDayKey();
      const prevDay = localStorage.getItem(VISIT_DAY_KEY) || '';
      let count = getVisitCount();
      if (prevDay !== today) {
        count += 1;
        localStorage.setItem(VISIT_COUNT_KEY, String(count));
        localStorage.setItem(VISIT_DAY_KEY, today);
      } else if (count < 1) {
        count = 1;
        localStorage.setItem(VISIT_COUNT_KEY, '1');
      }
      return count;
    } catch (e) {
      return 0;
    }
  }

  function getLang() {
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
      return 'ko';
    }
    if (typeof window.mulseomLang === 'function') {
      const l = window.mulseomLang();
      if (l === 'en' || l === 'ja') return l;
    }
    if (window.__mulseomLang === 'en' || window.__mulseomLang === 'ja') return window.__mulseomLang;
    return 'ko';
  }

  function T(key, fallbackKo, fallbackEn, fallbackJa) {
    const lang = getLang();
    const fb = lang === 'en' ? fallbackEn : (lang === 'ja' ? (fallbackJa || fallbackEn) : fallbackKo);
    if (window.Game && typeof window.Game.t === 'function' && key) {
      const val = window.Game.t(key, null, fb);
      if (val && val !== key) return val;
    }
    return fb;
  }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (typeof window.navigator !== 'undefined' && window.navigator.standalone === true) return true;
    } catch (e) {}
    return false;
  }

  function isPwaLaunchSession() {
    if (isStandalone()) return true;
    try {
      return new URLSearchParams(window.location.search || '').get('source') === 'pwa';
    } catch (e) {
      return false;
    }
  }

  function detectEnv() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    const isKakao = /KAKAOTALK/i.test(ua);
    const isNaver = /NAVER\(/i.test(ua) || /NAVER/i.test(ua);
    const isLine = /Line\//i.test(ua);
    const isInsta = /Instagram/i.test(ua);
    const isInApp = isKakao || isNaver || isLine || isInsta;
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isMobile = isIOS || isAndroid || (window.innerWidth <= 900);
    return { isKakao, isNaver, isInApp, isIOS, isAndroid, isMobile };
  }

  function getLoggedInUid() {
    const app = boundApp || window.oceanApp || null;
    if (!app || typeof app.isLoggedInAccount !== 'function' || !app.isLoggedInAccount()) return '';
    const auth = window.Game && window.Game.CloudAuth;
    const rawUid = String((auth && auth.user && (auth.user.uid || auth.user.id)) || '').trim();
    return rawUid;
  }

  function hasCurrentUserClaimedBonus() {
    const app = boundApp || window.oceanApp || null;
    const uid = getLoggedInUid();
    if (uid) {
      if (app && (app._pwaInstallBonusClaimed || (app.savedProfile && app.savedProfile.pwaInstallBonusClaimed))) {
        return true;
      }
      try {
        if (localStorage.getItem(PWA_BONUS_UID_PREFIX + uid) === '1') return true;
      } catch (e) {}
      return false;
    }
    if (app && app._pwaInstallBonusGrantedInGuestMemory) return true;
    try {
      if (localStorage.getItem(PWA_BONUS_GUEST_GRANTED_KEY) === '1') return true;
    } catch (e) {}
    return false;
  }

  function showBonusThankYouToast() {
    const app = boundApp || window.oceanApp || null;
    if (!app || typeof app.showToast !== 'function') return;
    app.showToast(
      '🎁',
      T(
        'pwa.install_bonus_toast_title',
        `홈 화면 추가 감사 선물! 별모래 +${PWA_BONUS_AMOUNT}개`,
        `Home Screen Gift! +${PWA_BONUS_AMOUNT} Starsand`,
        `ホーム画面追加プレゼント！星の砂 +${PWA_BONUS_AMOUNT}個`
      ),
      T(
        'pwa.install_bonus_toast_desc',
        '이제 아이콘 한 번으로 언제든 바로 물섬 바다에 들어올 수 있어요!',
        'Now you can dive into MULSEOM anytime with a single tap!',
        'これからはアイコンひとつでいつでもすぐ水の島に入れます！'
      ),
      6500
    );
  }

  function grantPwaInstallBonusIfEligible() {
    const app = boundApp || window.oceanApp || null;
    if (!app || typeof app.addTreasure !== 'function') return false;
    const uid = getLoggedInUid();

    if (uid) {
      if (hasCurrentUserClaimedBonus()) {
        try { localStorage.setItem(PWA_BONUS_UID_PREFIX + uid, '1'); } catch (e0) {}
        try { localStorage.removeItem(PWA_BONUS_PENDING_ACCOUNT_KEY); } catch (e1) {}
        syncProfileButtonVisibility();
        return false;
      }
      app._pwaInstallBonusClaimed = true;
      if (app.savedProfile && typeof app.savedProfile === 'object') {
        app.savedProfile.pwaInstallBonusClaimed = true;
      }
      try { localStorage.setItem(PWA_BONUS_UID_PREFIX + uid, '1'); } catch (e0) {}
      try { localStorage.removeItem(PWA_BONUS_PENDING_ACCOUNT_KEY); } catch (e1) {}
      app.addTreasure('starsand', PWA_BONUS_AMOUNT, false);
      if (typeof app._saveUserProfile === 'function') {
        app._saveUserProfile(true);
      }
      syncProfileButtonVisibility();
      showBonusThankYouToast();
      return true;
    }

    // 비회원: 현재 세션에 즉시 +50 지급하고 로컬 임시 보관 후 로그인 시 계정 프로필에 안전하게 합산
    if (hasCurrentUserClaimedBonus()) {
      syncProfileButtonVisibility();
      return false;
    }
    app._pwaInstallBonusGrantedInGuestMemory = true;
    try { localStorage.setItem(PWA_BONUS_GUEST_GRANTED_KEY, '1'); } catch (e0) {}
    try { localStorage.setItem(PWA_BONUS_PENDING_ACCOUNT_KEY, String(PWA_BONUS_AMOUNT)); } catch (e1) {}
    app.addTreasure('starsand', PWA_BONUS_AMOUNT, false);
    syncProfileButtonVisibility();
    showBonusThankYouToast();
    return true;
  }

  function reconcileAccountBonusOnLogin() {
    const app = boundApp || window.oceanApp || null;
    const uid = getLoggedInUid();
    if (!app || !uid) return false;

    // 1) 비회원 세션에서 이미 +50을 받은 직후 신규 가입으로 guestCarry.treasures.starsand가 그대로 승계된 경우 중복 지급 없이 수령 완료 마킹만 저장
    if (app.savedProfile && app.savedProfile.pwaInstallBonusInCarry) {
      app._pwaInstallBonusClaimed = true;
      app.savedProfile.pwaInstallBonusClaimed = true;
      delete app.savedProfile.pwaInstallBonusInCarry;
      try { localStorage.setItem(PWA_BONUS_UID_PREFIX + uid, '1'); } catch (e0) {}
      try { localStorage.removeItem(PWA_BONUS_PENDING_ACCOUNT_KEY); } catch (e1) {}
      if (typeof app._saveUserProfile === 'function') {
        app._saveUserProfile(true);
      }
      syncProfileButtonVisibility();
      return true;
    }

    if (hasCurrentUserClaimedBonus()) {
      app._pwaInstallBonusClaimed = true;
      try { localStorage.setItem(PWA_BONUS_UID_PREFIX + uid, '1'); } catch (e0) {}
      try { localStorage.removeItem(PWA_BONUS_PENDING_ACCOUNT_KEY); } catch (e1) {}
      syncProfileButtonVisibility();
      return false;
    }

    let hasPendingGuestBonus = false;
    try {
      hasPendingGuestBonus = localStorage.getItem(PWA_BONUS_PENDING_ACCOUNT_KEY) === String(PWA_BONUS_AMOUNT);
    } catch (e) {}

    if (hasPendingGuestBonus || isPwaLaunchSession()) {
      return grantPwaInstallBonusIfEligible();
    }
    syncProfileButtonVisibility();
    return false;
  }

  function checkStandaloneLaunchBonus() {
    if (!isPwaLaunchSession()) return false;
    const go = () => {
      const uid = getLoggedInUid();
      if (uid) {
        reconcileAccountBonusOnLogin();
      } else {
        grantPwaInstallBonusIfEligible();
      }
    };
    const ci = window.Game && window.Game.CinematicIntro;
    if (ci && typeof ci.runAfterEnter === 'function') {
      ci.runAfterEnter(() => setTimeout(go, 1200));
    } else {
      setTimeout(go, 1200);
    }
    return true;
  }

  function syncProfileButtonVisibility() {
    const btn = document.getElementById('account-pwa-install-btn');
    if (!btn) return;
    if (isStandalone()) {
      btn.classList.add('hidden');
      btn.hidden = true;
      return;
    }
    btn.classList.remove('hidden');
    btn.hidden = false;
    const lang = getLang();
    const baseLabel = lang === 'ja' ? 'ホーム画面に追加' : (lang === 'en' ? 'Add to Home' : '홈 화면에 추가');
    if (!hasCurrentUserClaimedBonus()) {
      const badgeLabel = T(
        'pwa.profile_bonus_badge',
        `설치 보너스 +${PWA_BONUS_AMOUNT}★`,
        `Install Bonus +${PWA_BONUS_AMOUNT}★`,
        `追加特典 +${PWA_BONUS_AMOUNT}★`
      );
      btn.innerHTML = `<span>${baseLabel}</span><span class="acct-mini-gift-badge">${badgeLabel}</span>`;
    } else {
      btn.textContent = baseLabel;
    }
  }

  function isAnyModalOrBusyGameActive() {
    const app = boundApp || window.oceanApp || null;
    if (!app || !app.isSceneReady) return true;
    if (window.Game && window.Game.CinematicIntro && typeof window.Game.CinematicIntro.isActive === 'function' && window.Game.CinematicIntro.isActive()) {
      return true;
    }
    if (
      app.isMulseomRiderOpen ||
      app.isWardrobeOpen ||
      app.isSanctuaryDecorating ||
      app.isSanctuaryFishObserveOpen ||
      app.isFishCustomizingOpen ||
      app.isOnJellyfishTrampoline ||
      app.isRecordingVideo
    ) {
      return true;
    }
    if (app._campfireRoastState && app._campfireRoastState.active) {
      return true;
    }
    const ol = window.Game && window.Game.OceanLounge;
    if (ol && ol.skipGame && ol.skipGame.active) {
      return true;
    }
    const blockingIds = [
      'account-modal', 'book-modal', 'spots-modal', 'sound-mixer-modal',
      'photo-modal', 'photo-studio-modal', 'shell-write-modal', 'shell-read-modal',
      'inquiry-write-modal', 'welcome-brief-modal', 'mulseom-news-modal',
      'pwa-install-guide-modal', 'mochi-shop-modal', 'axolotl-fortune-modal',
      'invite-reward-modal', 'axolotl-npc-dialog', 'mochi-npc-dialog', 'coco-npc-dialog',
      'wardrobe-panel', 'wardrobe-unlock-modal', 'sanctuary-fish-observe-panel',
      'sanctuary-fish-custom-drawer', 'my-fish-modal', 'channel-modal',
      'abyss-enter-confirm-modal', 'neighbor-cheer-modal', 'sanctuary-guestbook-modal',
      'ms-rider-guest-modal', 'ms-rider-root'
    ];
    for (let i = 0; i < blockingIds.length; i++) {
      const el = document.getElementById(blockingIds[i]);
      if (el && !el.classList.contains('hidden')) return true;
    }
    const retPopups = ['ms-ret-card', 'ms-ret-sheet', 'ms-ret-save-sheet'];
    for (let i = 0; i < retPopups.length; i++) {
      if (document.getElementById(retPopups[i])) return true;
    }
    return false;
  }

  function tickStayTimer() {
    const now = Date.now();
    const dt = Math.max(0, Math.min(15000, now - lastStayTickAt));
    lastStayTickAt = now;
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      stayAccumMs += dt;
    }
    if (stayAccumMs >= STAY_PROMPT_THRESHOLD_MS && !stayPromptShownThisVisit) {
      tryOfferStayInstallPrompt('beach_free_idle');
    }
  }

  function getStayElapsedMs() {
    const now = Date.now();
    const extra = (typeof document === 'undefined' || document.visibilityState !== 'hidden')
      ? Math.max(0, Math.min(15000, now - lastStayTickAt))
      : 0;
    return stayAccumMs + extra;
  }

  function canShowStayInstallPrompt() {
    if (stayPromptShownThisVisit) return false;
    if (isStandalone()) return false;
    if (getStayElapsedMs() < STAY_PROMPT_THRESHOLD_MS) return false;
    try {
      const lastAt = Number(localStorage.getItem(STAY_PROMPT_LAST_AT_KEY)) || 0;
      if (lastAt > 0 && (Date.now() - lastAt) < STAY_PROMPT_COOLDOWN_MS) {
        return false;
      }
    } catch (e) {}
    return true;
  }

  function tryOfferStayInstallPrompt(reason) {
    if (!canShowStayInstallPrompt()) return false;
    if (isAnyModalOrBusyGameActive()) return false;
    const app = boundApp || window.oceanApp || null;
    if (!app || typeof app.showToast !== 'function') return false;

    // 다른 클릭형 중요 알림(예: 비회원 미니게임 순위 등록 안내)이 방금 떴다면 겹치지 않게 다음 휴식 타이밍으로 양보
    const toastEl = document.getElementById('fish-toast');
    if (toastEl && toastEl.classList.contains('show') && typeof app._toastClickHandler === 'function') {
      return false;
    }

    stayPromptShownThisVisit = true;
    const now = Date.now();
    try {
      localStorage.setItem(STAY_PROMPT_LAST_AT_KEY, String(now));
    } catch (e) {}
    void reason;

    const title = T(
      'pwa.stay_3m_prompt_title',
      `홈 화면에 물섬을 추가하면 아이콘 한 번으로 바로 들어오고 별모래 ${PWA_BONUS_AMOUNT}개 선물도 드려요!`,
      `Add MULSEOM to your Home Screen for 1-tap entry and get a ${PWA_BONUS_AMOUNT} Starsand gift!`,
      `ホーム画面に水の島を追加するとワンタップで入れて、星の砂${PWA_BONUS_AMOUNT}個のプレゼントももらえます！`
    );
    const desc = T(
      'pwa.stay_3m_prompt_desc',
      '여기를 눌러 홈 화면에 바로 추가하기',
      'Tap here to add to Home Screen',
      'ここをタップしてホーム画面に追加'
    );

    app.showToast('🎁', title, desc, 8500, () => {
      triggerInstallOrGuide();
    });
    return true;
  }

  // 기존 사진 스튜디오 호출 호환 유지 ('이틀 이상 방문 + 사진 직후에만' 제한 해제 -> 3분 체류 조건 충족 시에만 동작)
  function maybePromptAfterPhotoAction() {
    return tryOfferStayInstallPrompt('photo_done');
  }

  function closeGuideModal() {
    const modal = document.getElementById('pwa-install-guide-modal');
    if (modal) modal.classList.add('hidden');
  }

  function openGuideModal() {
    const modal = document.getElementById('pwa-install-guide-modal');
    if (!modal) return;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const env = detectEnv();
    const bonusClaimed = hasCurrentUserClaimedBonus();

    const pillEl = document.getElementById('pwa-guide-pill');
    const titleEl = document.getElementById('pwa-guide-title');
    const subEl = document.getElementById('pwa-guide-sub');
    const stepsEl = document.getElementById('pwa-guide-steps');
    const actionBtn = document.getElementById('pwa-guide-action-btn');

    if (pillEl) {
      pillEl.textContent = !bonusClaimed
        ? (isJa ? `ワンタップ入場 · 星の砂 +${PWA_BONUS_AMOUNT}` : (isEn ? `Quick Access · +${PWA_BONUS_AMOUNT} Starsand` : `바로 입장 아이콘 · 별모래 +${PWA_BONUS_AMOUNT} 선물`))
        : (isJa ? 'ワンタップ入場' : (isEn ? 'Quick Access' : '바로 입장 아이콘'));
    }
    if (titleEl) titleEl.textContent = isJa ? 'ホーム画面に水の島を追加する' : (isEn ? 'Add MULSEOM to Home Screen' : '홈 화면에 물섬 꺼내두기');
    if (subEl) {
      subEl.textContent = !bonusClaimed
        ? (isJa
            ? `ホーム画面のアイコンから初めて入ると、星の砂 +${PWA_BONUS_AMOUNT}個のプレゼントがもらえます！`
            : (isEn
                ? `Open MULSEOM in one tap and receive a +${PWA_BONUS_AMOUNT} Starsand bonus on your first launch!`
                : `홈 화면 아이콘으로 처음 들어오면 별모래 +${PWA_BONUS_AMOUNT}개 보너스 선물을 드려요!`))
        : (isJa
            ? 'URLを探さなくても、アイコンを1回タップするだけで自分のビーチへすぐ入れます。'
            : (isEn
                ? 'Open your private beach in one tap without searching the link again.'
                : '주소를 다시 찾지 않고 아이콘 한 번으로 바로 내 해변에 들어올 수 있어요.'));
    }

    let steps = [];
    if (env.isKakao) {
      steps = isJa
        ? [
            '1. カカオトーク画面右下の <strong>⋮（メニュー）</strong> をタップしてください。',
            '2. <strong>他のブラウザで開く</strong>（Safari / Chrome）を選んでください。',
            '3. ブラウザの共有・メニューから <strong>ホーム画面に追加</strong> を選ぶと完了です！'
          ]
        : (isEn
          ? [
              '1. Tap the <strong>⋮ (More)</strong> menu at the bottom right of KakaoTalk.',
              '2. Select <strong>Open in Safari / Chrome</strong>.',
              '3. Tap <strong>Share / Menu → Add to Home Screen</strong>.'
            ]
          : [
              '1. 카카오톡 화면 우측 하단의 <strong>⋮ (더보기)</strong> 버튼을 눌러 주세요.',
              '2. <strong>다른 브라우저로 열기</strong>(사파리·크롬)를 선택해 주세요.',
              '3. 브라우저 메뉴에서 <strong>홈 화면에 추가</strong>를 누르면 완료돼요!'
            ]);
    } else if (env.isInApp) {
      steps = isJa
        ? [
            '1. アプリ内ブラウザのメニューから <strong>標準ブラウザで開く</strong> を選んでください。',
            '2. ブラウザのメニューから <strong>ホーム画面に追加</strong> をタップするとアイコンが作られます！'
          ]
        : (isEn
          ? [
              '1. Open the in-app browser menu and choose <strong>Open in Default Browser</strong>.',
              '2. Tap the browser menu and select <strong>Add to Home Screen</strong>.'
            ]
          : [
              '1. 현재 앱 브라우저 메뉴에서 <strong>기본 브라우저로 열기</strong>를 선택해 주세요.',
              '2. 브라우저 메뉴에서 <strong>홈 화면에 추가</strong>를 누르면 바로 아이콘이 생겨요!'
            ]);
    } else if (env.isIOS) {
      steps = isJa
        ? [
            '1. Safari画面下の <strong>共有ボタン（□↑）</strong> をタップしてください。',
            '2. 下にスクロールして <strong>ホーム画面に追加</strong> を選んでください。',
            '3. 右上の <strong>追加</strong> をタップすると、ホーム画面に水の島アイコンが並びます！'
          ]
        : (isEn
          ? [
              '1. Tap the <strong>Share (↑)</strong> icon at the bottom of Safari.',
              '2. Scroll down and tap <strong>Add to Home Screen</strong>.',
              '3. Tap <strong>Add</strong> at the top right to finish.'
            ]
          : [
              '1. 사파리 하단 가운데의 <strong>공유 버튼(□↑)</strong>을 눌러 주세요.',
              '2. 아래로 내려 <strong>홈 화면에 추가</strong>를 선택해 주세요.',
              '3. 우측 상단 <strong>추가</strong>를 누르면 바탕화면에 물섬 아이콘이 생겨요!'
            ]);
    } else {
      steps = isJa
        ? [
            '1. ブラウザ右上のメニュー（<strong>⋮</strong>）またはアドレスバーのインストールアイコンをタップしてください。',
            '2. <strong>ホーム画面に追加</strong> または <strong>アプリをインストール</strong> を選んでください。',
            '3. ホーム画面のアイコンからいつでもすぐに水の島へ入れます！'
          ]
        : (isEn
          ? [
              '1. Tap the browser menu (<strong>⋮</strong>) at the top right.',
              '2. Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.',
              '3. Confirm to launch MULSEOM like a standalone app.'
            ]
          : [
              '1. 브라우저 우측 상단 메뉴(<strong>⋮</strong>) 또는 주소창 우측 설치 아이콘을 눌러 주세요.',
              '2. <strong>홈 화면에 추가</strong> 또는 <strong>앱 설치</strong>를 선택해 주세요.',
              '3. 바탕화면 아이콘으로 설치 없이 바로 물섬에 입장할 수 있어요!'
            ]);
    }

    if (stepsEl) {
      stepsEl.innerHTML = steps.map(s => `<div class="pwa-guide-step">${s}</div>`).join('');
    }
    if (actionBtn) {
      actionBtn.textContent = isJa ? 'わかりました' : (isEn ? 'Got it' : '알겠어요');
    }

    const accountModal = document.getElementById('account-modal');
    if (accountModal) accountModal.classList.add('hidden');
    modal.classList.remove('hidden');
  }

  async function triggerInstallOrGuide() {
    if (isStandalone()) return;
    if (deferredPrompt && typeof deferredPrompt.prompt === 'function') {
      try {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          const granted = grantPwaInstallBonusIfEligible();
          syncProfileButtonVisibility();
          if (!granted && boundApp && typeof boundApp.showToast === 'function') {
            const lang = getLang();
            boundApp.showToast(
              '',
              lang === 'ja' ? 'ホーム画面に水の島を追加しました！' : (lang === 'en' ? 'Added to Home Screen!' : '홈 화면에 물섬을 추가했어요!'),
              lang === 'ja' ? 'アイコンを1回タップするだけで、いつでもすぐ海に入れます。' : (lang === 'en' ? 'Tap the MULSEOM icon anytime to dive right in.' : '이제 아이콘 한 번으로 바로 해변에 들어올 수 있어요.')
            );
          }
        }
        return;
      } catch (e) {}
    }
    openGuideModal();
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    syncProfileButtonVisibility();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    grantPwaInstallBonusIfEligible();
    syncProfileButtonVisibility();
  });

  window.Game.PwaInstall = {
    init(app) {
      boundApp = app || boundApp;
      if (!initialized) {
        initialized = true;

        const profBtn = document.getElementById('account-pwa-install-btn');
        if (profBtn) {
          profBtn.addEventListener('click', () => {
            triggerInstallOrGuide();
          });
        }

        const guideModal = document.getElementById('pwa-install-guide-modal');
        const guideClose = document.getElementById('pwa-guide-close-btn');
        const guideAction = document.getElementById('pwa-guide-action-btn');
        if (guideClose) guideClose.addEventListener('click', closeGuideModal);
        if (guideAction) guideAction.addEventListener('click', closeGuideModal);
        if (guideModal) {
          guideModal.addEventListener('click', (e) => {
            if (e.target === guideModal) closeGuideModal();
          });
        }

        lastStayTickAt = Date.now();
        if (!stayPollTimer) {
          stayPollTimer = setInterval(tickStayTimer, 4000);
        }
        document.addEventListener('visibilitychange', () => {
          lastStayTickAt = Date.now();
        });

        syncProfileButtonVisibility();
        recordDailyVisit();
        if (getLoggedInUid()) {
          reconcileAccountBonusOnLogin();
        }
        checkStandaloneLaunchBonus();
      } else {
        syncProfileButtonVisibility();
      }
    },
    syncUI: syncProfileButtonVisibility,
    closeModal: closeGuideModal,
    openOrInstall: triggerInstallOrGuide,
    maybePromptAfterPhotoAction,
    notifyRestMoment: tryOfferStayInstallPrompt,
    reconcileAccountBonusOnLogin,
    checkStandaloneLaunchBonus,
    grantPwaInstallBonusIfEligible,
    getStayElapsedMs,
    _setStayElapsedForTest(ms) {
      stayAccumMs = Math.max(0, Math.floor(Number(ms) || 0));
      lastStayTickAt = Date.now();
    },
    getVisitCount
  };
})();
