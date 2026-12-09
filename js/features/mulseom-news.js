// 물섬(MULSEOM) — 폴더 관리형 인스타그램 감성 '물섬 소식' 피드 팝업 모듈
// - /updates/posts.json 및 /updates/<날짜>/ 이미지 폴더를 읽어 렌더링합니다.
// - 접속 시 기본 자동 노출되며, 우측 하단 '오늘 하루 보지 않기' 선택 시에만 당일(KST 기준) 비노출됩니다.
// - 내 프로필 > [물섬 소식] 탭에서는 언제든 상시 열람할 수 있으며, 새 포스트 id 기준 미열람 알림 점을 표시합니다.
(function () {
  'use strict';

  const SEEN_STORAGE_KEY = 'mulseom_last_seen_news_id';
  const HIDE_TODAY_STORAGE_KEY = 'mulseom_news_hide_kst_day_v2';
  let appRef = null;
  let postsCache = null;
  let fetchPromise = null;
  let autoOpenAttempted = false;
  let autoOpenTimer = null;
  const newsMetricCooldowns = new Map();

  function trackNewsMetric(featureKey, cooldownMs) {
    if (!featureKey) return;
    try {
      if (window.Game && typeof window.Game.isAutomatedBotClient === 'function' && window.Game.isAutomatedBotClient()) return;
      if (window.Game && typeof window.Game.isOperatorAccount === 'function' && window.Game.isOperatorAccount()) return;
      const now = Date.now();
      const gap = typeof cooldownMs === 'number' ? cooldownMs : 10000;
      const prev = Number(newsMetricCooldowns.get(featureKey)) || 0;
      if (now - prev < gap) return;
      newsMetricCooldowns.set(featureKey, now);

      const app = appRef || window.oceanApp || null;
      const base = (app && typeof app._getShellApiBase === 'function')
        ? app._getShellApiBase()
        : ((window.Game && window.Game.CONFIG && window.Game.CONFIG.REALTIME_HTTP_URL) || '').replace(/\/+$/, '');
      if (!base) return;

      let headers = null;
      if (app && typeof app._buildShellApiHeaders === 'function') {
        headers = app._buildShellApiHeaders(true);
      } else {
        headers = { 'Content-Type': 'application/json' };
        const anonId = (window.Game && typeof window.Game.getAnonymousId === 'function')
          ? window.Game.getAnonymousId()
          : (localStorage.getItem('mulseom_anon_id_v1') || '');
        if (anonId) headers['X-Anonymous-Id'] = anonId;
        const tok = (window.Game && window.Game.Auth && typeof window.Game.Auth.getToken === 'function')
          ? window.Game.Auth.getToken()
          : '';
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }

      fetch(base + '/api/metrics/feature', {
        method: 'POST',
        headers,
        body: JSON.stringify({ feature: featureKey }),
        keepalive: true
      }).catch(() => {});
    } catch (e) {}
  }

  function getKstTodayKey() {
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function isHiddenForToday() {
    try {
      const saved = String(localStorage.getItem(HIDE_TODAY_STORAGE_KEY) || '').trim();
      return Boolean(saved && saved === getKstTodayKey());
    } catch (e) {
      return false;
    }
  }

  function hideForToday() {
    try {
      localStorage.setItem(HIDE_TODAY_STORAGE_KEY, getKstTodayKey());
    } catch (e) {}
  }

  function clearHideForToday() {
    try {
      localStorage.removeItem(HIDE_TODAY_STORAGE_KEY);
      localStorage.removeItem('mulseom_news_hide_kst_day');
    } catch (e) {}
  }

  function getLang() {
    try {
      if (window.Game && window.Game.I18n && typeof window.Game.I18n.getLang === 'function') {
        return window.Game.I18n.getLang() || 'ko';
      }
    } catch (e) {}
    return 'ko';
  }

  function L(koText, enText, jaText) {
    const lang = getLang();
    if (lang === 'en') return enText || koText;
    if (lang === 'ja') return jaText || koText;
    return koText;
  }

  function getSeenNewsId() {
    try {
      return String(localStorage.getItem(SEEN_STORAGE_KEY) || '').trim();
    } catch (e) {
      return '';
    }
  }

  function setSeenNewsId(id) {
    const clean = String(id || '').trim();
    if (!clean) return;
    try {
      localStorage.setItem(SEEN_STORAGE_KEY, clean);
    } catch (e) {}
  }

  function getLatestPostId(posts) {
    if (!Array.isArray(posts) || posts.length === 0) return '';
    const first = posts[0];
    return first && first.id ? String(first.id).trim() : '';
  }

  function hasUnreadLatest(posts) {
    const latestId = getLatestPostId(posts);
    if (!latestId) return false;
    return getSeenNewsId() !== latestId;
  }

  async function loadPosts(forceReload) {
    if (!forceReload && Array.isArray(postsCache)) {
      return postsCache;
    }
    if (!forceReload && fetchPromise) {
      return fetchPromise;
    }
    fetchPromise = fetch('updates/posts.json', { cache: 'no-store' })
      .then((res) => (res && res.ok ? res.json() : []))
      .then((raw) => {
        const list = Array.isArray(raw)
          ? raw.filter((item) => item && typeof item === 'object' && String(item.id || '').trim())
          : [];
        postsCache = list;
        fetchPromise = null;
        syncUnreadIndicators();
        return list;
      })
      .catch(() => {
        fetchPromise = null;
        if (!Array.isArray(postsCache)) postsCache = [];
        syncUnreadIndicators();
        return postsCache;
      });
    return fetchPromise;
  }

  function syncUnreadIndicators() {
    const unread = hasUnreadLatest(postsCache);
    const tabDot = document.getElementById('account-tab-news-dot');
    const railDot = document.getElementById('account-news-rail-dot');
    const reqBadge = document.getElementById('account-open-req-badge');
    const reqBadgeVisible = Boolean(reqBadge && !reqBadge.classList.contains('hidden'));

    if (tabDot) tabDot.classList.toggle('hidden', !unread);
    if (railDot) railDot.classList.toggle('hidden', !(unread && !reqBadgeVisible));
  }

  function markLatestAsRead() {
    const latestId = getLatestPostId(postsCache);
    if (latestId) {
      setSeenNewsId(latestId);
    }
    syncUnreadIndicators();
  }

  function isAnyBlockingScreenActive() {
    if (!appRef) return false;
    if (appRef.isWardrobeOpen || appRef.isFirstStart || appRef.isMulseomRiderOpen) return true;
    const blockingIds = [
      'account-modal',
      'spots-modal',
      'book-modal',
      'sound-mixer-modal',
      'photo-modal',
      'shell-write-modal',
      'shell-read-modal',
      'sanctuary-guestbook-modal',
      'mochi-shop-modal',
      'photo-studio-modal',
      'axolotl-fortune-modal',
      'invite-reward-modal',
      'channel-modal'
    ];
    for (let i = 0; i < blockingIds.length; i++) {
      const el = document.getElementById(blockingIds[i]);
      if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
  }

  function runPostAction(action) {
    if (!action || typeof action !== 'object') return;
    const target = String(action.target || '').trim();
    if (!target) return;

    trackNewsMetric('news_cta_click', 3000);
    closeModal(true);

    if (/^https?:\/\//i.test(target)) {
      try {
        window.open(target, '_blank', 'noopener,noreferrer');
      } catch (e) {}
      return;
    }

    const accountModal = document.getElementById('account-modal');
    if (accountModal && !accountModal.classList.contains('hidden')) {
      accountModal.classList.add('hidden');
    }

    if (!appRef && window.oceanApp) {
      appRef = window.oceanApp;
    }
    if (target === 'rider') {
      if (window.Game && window.Game.MulseomRider && typeof window.Game.MulseomRider.open === 'function') {
        window.Game.MulseomRider.open();
      } else {
        const riderBtn = document.getElementById('go-rider-hub-btn');
        if (riderBtn) riderBtn.click();
      }
      return;
    }
    if (!appRef) return;
    if (target === 'wardrobe' && typeof appRef.openWardrobe === 'function') {
      appRef.openWardrobe();
      return;
    }
    if (target === 'sanctuary' && typeof appRef.visitCoralSanctuary === 'function') {
      appRef.visitCoralSanctuary(false);
      return;
    }
    if (target === 'abyss' && typeof appRef.enterAbyssSanctuary === 'function') {
      appRef.enterAbyssSanctuary();
      return;
    }
    if (target === 'spots' && typeof appRef.openSpotsModal === 'function') {
      appRef.openSpotsModal();
      return;
    }
    if (target === 'book') {
      const bookBtn = document.getElementById('open-book-btn');
      if (bookBtn) bookBtn.click();
    }
  }

  function buildCarouselElement(images, altBase, options) {
    const opts = options || {};
    const isHero = opts.mode === 'hero';
    const cleanImgs = (Array.isArray(images) ? images : [])
      .map((u) => String(u || '').trim())
      .filter(Boolean);
    if (cleanImgs.length === 0) return null;

    const mediaWrap = document.createElement('div');
    mediaWrap.className = isHero ? 'mnews-hero-banner' : 'mnews-media-wrap';

    const viewport = document.createElement('div');
    viewport.className = 'mnews-viewport';

    const track = document.createElement('div');
    track.className = 'mnews-track';

    cleanImgs.forEach((src, idx) => {
      const slide = document.createElement('div');
      slide.className = 'mnews-slide';
      const img = document.createElement('img');
      img.className = 'mnews-slide-img';
      img.src = src;
      img.alt = altBase ? `${altBase} (${idx + 1}/${cleanImgs.length})` : `물섬 소식 이미지 ${idx + 1}`;
      img.loading = idx === 0 ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        slide.style.display = 'none';
      });
      slide.appendChild(img);
      track.appendChild(slide);
    });

    viewport.appendChild(track);
    mediaWrap.appendChild(viewport);

    if (cleanImgs.length >= 2) {
      let currentIdx = 0;
      const total = cleanImgs.length;
      let counter = null;

      if (!isHero) {
        counter = document.createElement('span');
        counter.className = 'mnews-counter-pill title-font';
        counter.textContent = `1 / ${total}`;
        viewport.appendChild(counter);
      }

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'mnews-nav-btn prev is-end';
      prevBtn.setAttribute('aria-label', L('이전 사진', 'Previous image', '前の画像'));
      prevBtn.textContent = '‹';

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'mnews-nav-btn next';
      nextBtn.setAttribute('aria-label', L('다음 사진', 'Next image', '次の画像'));
      nextBtn.textContent = '›';

      viewport.appendChild(prevBtn);
      viewport.appendChild(nextBtn);

      const dotsWrap = document.createElement('div');
      dotsWrap.className = 'mnews-dots';
      const dots = [];

      const goToSlide = (nextIdx) => {
        currentIdx = Math.max(0, Math.min(total - 1, nextIdx));
        track.style.transform = `translate3d(-${currentIdx * 100}%, 0, 0)`;
        if (counter) {
          counter.textContent = `${currentIdx + 1} / ${total}`;
        }
        prevBtn.classList.toggle('is-end', currentIdx === 0);
        nextBtn.classList.toggle('is-end', currentIdx === total - 1);
        for (let i = 0; i < dots.length; i++) {
          dots[i].classList.toggle('active', i === currentIdx);
        }
      };

      for (let i = 0; i < total; i++) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'mnews-dot' + (i === 0 ? ' active' : '');
        dot.setAttribute('aria-label', `${i + 1} / ${total}`);
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          goToSlide(i);
        });
        dotsWrap.appendChild(dot);
        dots.push(dot);
      }

      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(currentIdx - 1);
      });
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(currentIdx + 1);
      });

      // 터치 좌우 스와이프 및 마우스 드래그 제스처 지원
      let dragStartX = 0;
      let dragStartY = 0;
      let isDragging = false;
      let activePtrId = null;

      viewport.addEventListener('pointerdown', (e) => {
        if (e.target && e.target.closest && e.target.closest('.mnews-nav-btn, .mnews-dot')) return;
        activePtrId = e.pointerId;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        isDragging = true;
      });
      viewport.addEventListener('pointerup', (e) => {
        if (!isDragging || e.pointerId !== activePtrId) return;
        isDragging = false;
        activePtrId = null;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          if (dx < 0) goToSlide(currentIdx + 1);
          else goToSlide(currentIdx - 1);
        }
      });
      viewport.addEventListener('pointercancel', () => {
        isDragging = false;
        activePtrId = null;
      });

      if (isHero) {
        viewport.appendChild(dotsWrap);
      } else {
        mediaWrap.appendChild(dotsWrap);
      }
    }

    return mediaWrap;
  }

  function resolveLocalizedPostFields(post, lang) {
    const tagTxt = String(
      (lang === 'en' && post.tagEn) ? post.tagEn
      : (lang === 'ja' && post.tagJa) ? post.tagJa
      : (post.tag || L('새 업데이트', 'NEW UPDATE', 'アップデート'))
    ).trim();

    const titleTxt = String(
      (lang === 'en' && post.titleEn) ? post.titleEn
      : (lang === 'ja' && post.titleJa) ? post.titleJa
      : (post.title || '')
    ).trim();

    const bodyTxt = String(
      (lang === 'en' && post.bodyEn) ? post.bodyEn
      : (lang === 'ja' && post.bodyJa) ? post.bodyJa
      : (post.body || '')
    ).trim();

    const rawSummary = String(
      (lang === 'en' && post.summaryEn) ? post.summaryEn
      : (lang === 'ja' && post.summaryJa) ? post.summaryJa
      : (post.summary || '')
    ).trim();

    const summaryTxt = rawSummary || (bodyTxt ? bodyTxt.split(/\n\s*\n/)[0].trim() : '');

    let actLabel = '';
    if (post.action && typeof post.action === 'object' && post.action.target) {
      actLabel = String(
        (lang === 'en' && post.action.labelEn) ? post.action.labelEn
        : (lang === 'ja' && post.action.labelJa) ? post.action.labelJa
        : (post.action.label || L('바로 가기', 'Explore', '開く'))
      ).trim().replace(/물섬라이더/g, '물섬 라이더');
    }

    return { tagTxt, titleTxt, bodyTxt, summaryTxt, actLabel };
  }

  function renderPopupCard(posts) {
    const hideTodayBtnEl = document.getElementById('mnews-hide-today-btn');
    if (hideTodayBtnEl) {
      hideTodayBtnEl.textContent = L('오늘 하루 보지 않기', "Don't show again today", '今日はもう表示しない');
    }
    const closeBtnEl = document.getElementById('mnews-close-btn');
    if (closeBtnEl) {
      closeBtnEl.setAttribute('aria-label', L('닫기', 'Close', '閉じる'));
    }

    const contentEl = document.getElementById('mnews-popup-content') || document.getElementById('mnews-feed-scroll');
    if (!contentEl) return;
    contentEl.innerHTML = '';

    if (!Array.isArray(posts) || posts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mnews-empty';
      empty.textContent = L(
        '아직 등록된 새로운 바다 소식이 없어요.',
        'No ocean update posts yet.',
        'まだ新しいお知らせはありません。'
      );
      contentEl.appendChild(empty);
      return;
    }

    const post = posts[0];
    const lang = getLang();
    const { tagTxt, titleTxt, summaryTxt, actLabel } = resolveLocalizedPostFields(post, lang);

    const heroEl = buildCarouselElement(post.images, titleTxt, { mode: 'hero' });
    if (heroEl) {
      contentEl.appendChild(heroEl);
    }

    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'mnews-popup-body' + (heroEl ? '' : ' no-hero');

    if (tagTxt) {
      const badge = document.createElement('span');
      badge.className = 'mnews-popup-badge title-font';
      badge.textContent = tagTxt;
      bodyWrap.appendChild(badge);
    }

    if (titleTxt) {
      const h2 = document.createElement('h2');
      h2.className = 'mnews-popup-title title-font';
      h2.textContent = titleTxt;
      bodyWrap.appendChild(h2);
    }

    if (summaryTxt) {
      const p = document.createElement('p');
      p.className = 'mnews-popup-summary';
      p.textContent = summaryTxt;
      bodyWrap.appendChild(p);
    }

    if (actLabel && post.action && post.action.target) {
      const ctaBtn = document.createElement('button');
      ctaBtn.type = 'button';
      ctaBtn.className = 'mnews-popup-cta title-font';
      ctaBtn.textContent = `${actLabel} ›`;
      ctaBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (appRef && appRef.sound && typeof appRef.sound.playPop === 'function') {
          appRef.sound.ensureReady();
          appRef.sound.playPop();
        }
        runPostAction(post.action);
      });
      bodyWrap.appendChild(ctaBtn);
    }

    contentEl.appendChild(bodyWrap);
  }

  function renderFeed(posts, targetContainerEl) {
    const feedEl = targetContainerEl || document.getElementById('account-news-feed-list');
    if (!feedEl) return;
    feedEl.innerHTML = '';

    if (!Array.isArray(posts) || posts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mnews-empty';
      empty.textContent = L(
        '아직 등록된 새로운 바다 소식이 없어요.',
        'No ocean update posts yet.',
        'まだ新しいお知らせはありません。'
      );
      feedEl.appendChild(empty);
      return;
    }

    const lang = getLang();
    posts.forEach((post, idx) => {
      const article = document.createElement('article');
      article.className = 'mnews-post';

      const { tagTxt, titleTxt, bodyTxt, actLabel } = resolveLocalizedPostFields(post, lang);

      const meta = document.createElement('div');
      meta.className = 'mnews-post-meta';

      const tagSpan = document.createElement('span');
      tagSpan.className = 'mnews-feed-tag title-font';
      tagSpan.textContent = tagTxt;
      meta.appendChild(tagSpan);

      const metaRight = document.createElement('div');
      metaRight.className = 'mnews-meta-right';
      if (post.date) {
        const dateSpan = document.createElement('span');
        dateSpan.className = 'mnews-post-date';
        dateSpan.textContent = String(post.date);
        metaRight.appendChild(dateSpan);
      }
      if (idx === 0) {
        const reopenBtn = document.createElement('button');
        reopenBtn.type = 'button';
        reopenBtn.className = 'mnews-reopen-popup-btn title-font';
        reopenBtn.textContent = L('팝업 보기', 'Popup', 'ポップアップ');
        reopenBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          clearHideForToday();
          const accModal = document.getElementById('account-modal');
          if (accModal) accModal.classList.add('hidden');
          openModal({ reload: false, silent: false });
        });
        metaRight.appendChild(reopenBtn);
      }
      meta.appendChild(metaRight);
      article.appendChild(meta);

      const carouselEl = buildCarouselElement(post.images, titleTxt, { mode: 'feed' });
      if (carouselEl) {
        article.appendChild(carouselEl);
      }

      if (titleTxt) {
        const h3 = document.createElement('h3');
        h3.className = 'mnews-title title-font';
        h3.textContent = titleTxt;
        article.appendChild(h3);
      }

      if (bodyTxt) {
        const p = document.createElement('p');
        p.className = 'mnews-body';
        p.textContent = bodyTxt;
        article.appendChild(p);
      }

      if (actLabel && post.action && post.action.target) {
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = 'mnews-action-btn title-font';
        actBtn.textContent = `${actLabel} ›`;
        actBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (appRef && appRef.sound && typeof appRef.sound.playPop === 'function') {
            appRef.sound.ensureReady();
            appRef.sound.playPop();
          }
          runPostAction(post.action);
        });
        article.appendChild(actBtn);
      }

      feedEl.appendChild(article);
    });
  }

  async function openModal(options) {
    const opts = options || {};
    const modal = document.getElementById('mulseom-news-modal');
    if (!modal) return false;

    if (appRef && typeof appRef._closeQuickTalkPopover === 'function') {
      appRef._closeQuickTalkPopover();
    }

    const posts = await loadPosts(Boolean(opts.reload));
    if (opts.respectHideToday) {
      if (!Array.isArray(posts) || posts.length === 0 || isHiddenForToday()) {
        return false;
      }
    } else if (opts.onlyIfUnread && !hasUnreadLatest(posts)) {
      return false;
    }

    renderPopupCard(posts);

    const wasHidden = modal.classList.contains('hidden');
    modal.classList.remove('hidden');
    markLatestAsRead();
    if (wasHidden) {
      trackNewsMetric('news_popup_shown', 30000);
    }

    if (!opts.silent && appRef && appRef.sound && typeof appRef.sound.playPop === 'function') {
      appRef.sound.ensureReady();
      appRef.sound.playPop();
    }
    return true;
  }

  async function renderInlineFeed(targetContainerEl, options) {
    const opts = options || {};
    const container = targetContainerEl || document.getElementById('account-news-feed-list');
    if (!container) return false;
    const posts = await loadPosts(Boolean(opts.reload));
    renderFeed(posts, container);
    markLatestAsRead();
    return true;
  }

  function closeModal(silent) {
    const modal = document.getElementById('mulseom-news-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    markLatestAsRead();
    if (!silent && appRef && appRef.sound && typeof appRef.sound.playPop === 'function') {
      appRef.sound.ensureReady();
      appRef.sound.playPop();
    }
  }

  function scheduleAutoOpenCheck(delayMs) {
    if (autoOpenAttempted) return;
    if (autoOpenTimer) clearTimeout(autoOpenTimer);
    autoOpenTimer = setTimeout(async () => {
      autoOpenTimer = null;
      if (autoOpenAttempted) return;
      const posts = await loadPosts(false);
      if (!Array.isArray(posts) || posts.length === 0 || isHiddenForToday()) {
        autoOpenAttempted = true;
        return;
      }
      if (isAnyBlockingScreenActive()) {
        // 옷장·첫 시작 캐릭터 생성 중이면 완료 후 열리도록 잠시 뒤 재확인
        scheduleAutoOpenCheck(1400);
        return;
      }
      autoOpenAttempted = true;
      openModal({ respectHideToday: true, silent: true });
    }, typeof delayMs === 'number' ? delayMs : 900);
  }

  function bindEvents() {
    const modal = document.getElementById('mulseom-news-modal');
    const closeBtn = document.getElementById('mnews-close-btn');
    const hideTodayBtn = document.getElementById('mnews-hide-today-btn');

    if (modal && !modal._mnewsBound) {
      modal._mnewsBound = true;
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      modal.addEventListener('click', (e) => {
        e.stopPropagation();
        if (
          e.target === modal ||
          (e.target && e.target.classList && (e.target.classList.contains('mnews-popup-wrap') || e.target.classList.contains('mnews-outside-foot')))
        ) {
          closeModal(false);
        }
      });
    }
    if (closeBtn && !closeBtn._mnewsBound) {
      closeBtn._mnewsBound = true;
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeModal(false);
      });
    }
    if (hideTodayBtn && !hideTodayBtn._mnewsBound) {
      hideTodayBtn._mnewsBound = true;
      hideTodayBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        trackNewsMetric('news_hide_today', 30000);
        hideForToday();
        closeModal(false);
      });
    }
  }

  window.Game = window.Game || {};
  window.Game.MulseomNews = {
    init(app) {
      appRef = app || window.oceanApp || null;
      try { localStorage.removeItem('mulseom_news_hide_kst_day'); } catch (e) {}
      bindEvents();
      loadPosts(false).then(() => {
        syncUnreadIndicators();
        if (appRef && appRef.activeAccountTab === 'news') {
          renderInlineFeed(document.getElementById('account-news-feed-list'));
        }
        const runEntryAutoOpen = () => scheduleAutoOpenCheck(900);
        if (window.Game && window.Game.CinematicIntro && typeof window.Game.CinematicIntro.runAfterEnter === 'function') {
          window.Game.CinematicIntro.runAfterEnter(runEntryAutoOpen);
        } else {
          runEntryAutoOpen();
        }
      });
    },
    open: (opts) => openModal(opts),
    close: (silent) => closeModal(silent),
    renderInlineFeed: (containerEl, opts) => renderInlineFeed(containerEl, opts),
    syncBadges: () => syncUnreadIndicators(),
    isHiddenForToday: () => isHiddenForToday(),
    hideForToday: () => hideForToday(),
    clearHideForToday: () => clearHideForToday(),
    tryAutoOpenOnBoot: () => scheduleAutoOpenCheck(900)
  };
})();
