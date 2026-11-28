// [v524] 물섬 PWA('홈 화면에 추가') 프로필 메뉴 버튼 & 설치 안내 모달 독립 모듈 (자동 플로팅 배너 제거)
(function () {
  window.Game = window.Game || {};

  const VISIT_COUNT_KEY = 'mulseom_visit_count_v1';
  const VISIT_DAY_KEY = 'mulseom_visit_day_v1';
  const PHOTO_PWA_PROMPTED_KEY = 'mulseom_photo_pwa_prompted_v1';

  let deferredPrompt = null;
  let initialized = false;
  let boundApp = null;
  let photoPromptShownThisSession = false;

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

  function maybePromptAfterPhotoAction() {
    if (photoPromptShownThisSession) return false;
    if (isStandalone()) return false;
    if (!deferredPrompt || typeof deferredPrompt.prompt !== 'function') return false;
    if (getVisitCount() < 2) return false;
    try {
      if (localStorage.getItem(PHOTO_PWA_PROMPTED_KEY) === '1') return false;
    } catch (e) {}

    photoPromptShownThisSession = true;
    try {
      localStorage.setItem(PHOTO_PWA_PROMPTED_KEY, '1');
    } catch (e) {}

    const lang = getLang();
    const title = lang === 'ja'
      ? 'ホーム画面に追加するとアイコン1回ですぐ入れます'
      : (lang === 'en'
        ? 'Add to Home Screen to jump in with one tap'
        : '홈 화면에 추가하면 아이콘 한 번으로 바로 입장해요');
    const desc = lang === 'ja'
      ? 'タップして今すぐホーム画面に追加する'
      : (lang === 'en'
        ? 'Tap to add MULSEOM to your Home Screen'
        : '눌러서 홈 화면에 바로 추가해 보세요');

    if (boundApp && typeof boundApp.showToast === 'function') {
      boundApp.showToast('', title, desc, 6500, () => {
        triggerInstallOrGuide();
      });
    }
    setTimeout(() => {
      if (!isStandalone() && deferredPrompt && typeof deferredPrompt.prompt === 'function') {
        triggerInstallOrGuide();
      }
    }, 450);
    return true;
  }

  function getLang() {
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
      return 'ko';
    }
    if (window.__mulseomLang === 'en' || window.__mulseomLang === 'ja') return window.__mulseomLang;
    return 'ko';
  }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (typeof window.navigator !== 'undefined' && window.navigator.standalone === true) return true;
    } catch (e) {}
    return false;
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
    btn.textContent = lang === 'ja' ? 'ホーム画面に追加' : (lang === 'en' ? 'Add to Home' : '홈 화면에 추가');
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

    const pillEl = document.getElementById('pwa-guide-pill');
    const titleEl = document.getElementById('pwa-guide-title');
    const subEl = document.getElementById('pwa-guide-sub');
    const stepsEl = document.getElementById('pwa-guide-steps');
    const actionBtn = document.getElementById('pwa-guide-action-btn');

    if (pillEl) pillEl.textContent = isJa ? 'ワンタップ入場' : (isEn ? 'Quick Access' : '바로 입장 아이콘');
    if (titleEl) titleEl.textContent = isJa ? 'ホーム画面に水の島を追加する' : (isEn ? 'Add MULSEOM to Home Screen' : '홈 화면에 물섬 꺼내두기');
    if (subEl) {
      subEl.textContent = isJa
        ? 'URLを探さなくても、アイコンを1回タップするだけで自分のビーチへすぐ入れます。'
        : (isEn
          ? 'Open your private beach in one tap without searching the link again.'
          : '주소를 다시 찾지 않고 아이콘 한 번으로 바로 내 해변에 들어올 수 있어요.');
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
          syncProfileButtonVisibility();
          if (boundApp && typeof boundApp.showToast === 'function') {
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

        syncProfileButtonVisibility();
        recordDailyVisit();
      } else {
        syncProfileButtonVisibility();
      }
    },
    syncUI: syncProfileButtonVisibility,
    closeModal: closeGuideModal,
    openOrInstall: triggerInstallOrGuide,
    maybePromptAfterPhotoAction,
    getVisitCount
  };
})();
