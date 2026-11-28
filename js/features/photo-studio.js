// [v482] 물섬 바다 네컷 감성 공유 카드 스튜디오 독립 모듈
(function () {
  window.Game = window.Game || {};

  const THEMES = {
    cream: {
      bg: '#faf6ef',
      border: '#e7dccb',
      photoBorder: '#e2d5c3',
      title: '#3b4a59',
      sub: '#64748b',
      accent: '#7aa7c7',
      quote: '#526577'
    },
    ocean: {
      bg: '#102438',
      border: 'rgba(186, 230, 253, 0.28)',
      photoBorder: 'rgba(255, 255, 255, 0.18)',
      title: '#f0f9ff',
      sub: '#bae6fd',
      accent: '#7dd3fc',
      quote: '#e0f2fe'
    },
    rose: {
      bg: '#fdf2f6',
      border: '#f5d0de',
      photoBorder: '#f1c4d5',
      title: '#5c3c4c',
      sub: '#9d6b80',
      accent: '#e295b3',
      quote: '#7a4f63'
    }
  };

  const QUOTES_KO = [
    '파도 소리 사이로 잠깐 쉬어간 오늘의 바다',
    '반짝이는 윤슬을 주워 담은 작은 기억',
    '아무 걱정 없이 물멍하기 좋은 날',
    '우리만의 비밀 해변에서 보낸 포근한 순간',
    '별모래처럼 반짝였던 바다 산책 기록'
  ];
  const QUOTES_EN = [
    'A gentle pause between soft ocean waves',
    'Gathering sunlit ripples in a tiny sea',
    'A calm moment by our secret beach',
    'Warm breeze, drifting shells, and stardust'
  ];
  const QUOTES_JA = [
    '波音のあいだで少しひと休みした今日の海',
    'きらめく波光を集めて閉じ込めた小さな記憶',
    '何も考えずに海ぼーっとするのにぴったりの日',
    '私たちだけの秘密のビーチで過ごした温かい瞬間',
    '星の砂のようにきらめいた海のお散歩記録'
  ];

  let initialized = false;
  let boundApp = null;
  let currentMode = 'fourcut';
  let currentLayout = 'four'; // 'four' | 'story'
  let currentTheme = 'cream';
  let capturedFrames = []; // HTMLCanvasElement[]
  let currentQuote = '';
  let currentBlob = null;
  let currentDataUrl = '';
  let isShootingFourCut = false;
  let fourCutTimers = [];
  let brandLogoImg = null;
  let brandLogoLoaded = false;

  (function preloadBrandLogo() {
    try {
      if (typeof Image === 'undefined') return;
      const img = new Image();
      img.onload = () => {
        brandLogoLoaded = Boolean(img.naturalWidth > 0 && img.naturalHeight > 0);
        const modal = document.getElementById('photo-studio-modal');
        if (modal && !modal.classList.contains('hidden') && capturedFrames.length > 0) {
          renderPreview();
        }
      };
      img.onerror = () => {
        brandLogoLoaded = false;
      };
      img.src = 'assets/mulseom-logo-500.png';
      brandLogoImg = img;
    } catch (e) {
      brandLogoLoaded = false;
    }
  })();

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

  function getKstDateLabel() {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }

  function getContextMeta(app) {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const myName = (app && app.player && app.player.config && app.player.config.name)
      ? app.player.config.name
      : (isEn ? 'Ocean Diver' : (isJa ? 'きらめきダイバー' : '윤슬다이버'));

    let placeLabel = isEn ? 'MULSEOM Main Beach' : (isJa ? '水の島 メインビーチ' : '물섬 메인 해변');
    let peopleLabel = myName;

    if (app && app.activeSpace === 'my_sanctuary') {
      if (app.visitingNeighborSanctuary && app.visitingNeighborSanctuary.ownerName) {
        const host = app.visitingNeighborSanctuary.ownerName;
        placeLabel = isEn ? `${host}'s Secret Beach` : (isJa ? `${host}さんの秘密のビーチ` : `${host}님의 비밀 해변`);
        peopleLabel = isEn ? `${myName} & ${host}` : (isJa ? `${myName} · ${host}さんと一緒` : `${myName} · ${host}님과 함께`);
      } else {
        placeLabel = isEn ? `${myName}'s Secret Beach` : (isJa ? `${myName}の秘密のビーチ` : `${myName}의 비밀 해변`);
      }
    }
    return { myName, placeLabel, peopleLabel, dateLabel: getKstDateLabel() };
  }

  function grabWebGLFrame(app) {
    if (!app || !app.renderer || !app.scene || !app.camera) return null;
    app.renderer.render(app.scene, app.camera);
    const glCanvas = app.renderer.domElement;
    if (!glCanvas || !glCanvas.width || !glCanvas.height) return null;

    const snap = document.createElement('canvas');
    snap.width = glCanvas.width;
    snap.height = glCanvas.height;
    const sctx = snap.getContext('2d');
    sctx.drawImage(glCanvas, 0, 0);
    return snap;
  }

  function drawCoverImage(ctx, src, dx, dy, dw, dh, radius = 14) {
    const srcAspect = src.width / Math.max(1, src.height);
    const dstAspect = dw / Math.max(1, dh);
    let sx = 0, sy = 0, sw = src.width, sh = src.height;
    if (srcAspect > dstAspect) {
      sw = src.height * dstAspect;
      sx = (src.width - sw) / 2;
    } else {
      sh = src.width / dstAspect;
      sy = (src.height - sh) / 2;
    }
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(dx, dy, dw, dh, radius);
    else ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
  }

  function triggerShutterFlash(app) {
    if (app && app.sound) {
      app.sound.ensureReady();
      app.sound.playPop();
    }
    const flash = document.createElement('div');
    flash.className = 'pstudio-flash-overlay';
    document.body.appendChild(flash);
    setTimeout(() => {
      if (flash.parentNode) flash.parentNode.removeChild(flash);
    }, 240);
  }

  function getActiveMiracleStudioMeta(app) {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const worldMiracle = app && app.world && app.world.activeMiracle;
    const activeByTimer = app && app.miracleRemainTimer > 0 && worldMiracle;
    const mId = activeByTimer ? worldMiracle : null;
    if (!mId) return null;
    if (mId === 'bluetears') {
      return {
        header: isEn ? 'MULSEOM · Blue Tears Sea' : (isJa ? 'MULSEOM · 青い涙の海' : 'MULSEOM · 푸른 눈물의 바다'),
        quote: isEn ? 'Where blue tears bloomed across the sea' : (isJa ? '青い涙が咲き誇った海で' : '푸른 눈물이 피어난 바다에서')
      };
    }
    if (mId === 'whalebreach') {
      return {
        header: isEn ? 'MULSEOM · Humpback Breach' : (isJa ? 'MULSEOM · ザトウクジラの大ジャンプ' : 'MULSEOM · 혹등고래 대도약'),
        quote: isEn ? 'The moment a humpback leapt skyward' : (isJa ? 'ザトウクジラが空へ跳び上がった瞬間' : '혹등고래가 하늘로 뛰어오른 순간')
      };
    }
    if (mId === 'jellyparade') {
      return {
        header: isEn ? 'MULSEOM · Aurora Starlight Manta' : (isJa ? 'MULSEOM · オーロラ星光マンタ' : 'MULSEOM · 오로라 별빛 가오리'),
        quote: isEn
          ? 'Beneath the aurora curtain, a family of starlight manta rays glides across the sky'
          : (isJa ? '夜空のオーロラの幕の下、星光マンタが泳いでいた夜' : '밤하늘의 오로라 장막 아래, 별빛 만타가오리가 유영하던 밤')
      };
    }
    return null;
  }

  function getBrandTagline(lang) {
    if (lang === 'en') return 'MULSEOM · Your own little ocean';
    if (lang === 'ja') return '水の島 · 波音が流れるちいさな海';
    return '물섬 · 파도 소리가 흐르는 나만의 작은 바다';
  }

  function drawBrandFooter(ctx, W, footerTopY, theme, lang, opts = {}) {
    const cjkFontStack = '"Pretendard Variable", Pretendard, "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';
    const logoH = Number(opts.logoHeight) || 44;
    const taglineSize = Number(opts.taglineSize) || 15;
    const urlSize = Number(opts.urlSize) || 17;
    const isDark = currentTheme === 'ocean';
    let drewLogo = false;

    try {
      if (brandLogoImg && brandLogoLoaded && brandLogoImg.complete && brandLogoImg.naturalWidth > 0 && brandLogoImg.naturalHeight > 0) {
        const logoW = Math.round(logoH * (brandLogoImg.naturalWidth / brandLogoImg.naturalHeight));
        const logoX = Math.round((W - logoW) / 2);
        const logoY = Math.round(footerTopY);
        const logoR = Math.max(8, Math.round(logoH * 0.24));
        ctx.save();
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(logoX, logoY, logoW, logoH, logoR);
        else ctx.rect(logoX, logoY, logoW, logoH);
        ctx.clip();
        ctx.drawImage(brandLogoImg, logoX, logoY, logoW, logoH);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.32)' : theme.border;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(logoX, logoY, logoW, logoH, logoR);
        else ctx.rect(logoX, logoY, logoW, logoH);
        ctx.stroke();
        ctx.restore();
        drewLogo = true;
      }
    } catch (e) {
      drewLogo = false;
    }

    const textBaseY = drewLogo ? (footerTopY + logoH + (opts.afterLogoGap || 24)) : (footerTopY + (opts.noLogoOffset || 28));
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.sub;
    ctx.font = `600 ${taglineSize}px ${cjkFontStack}`;
    ctx.fillText(getBrandTagline(lang), W / 2, textBaseY, W - 72);

    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${urlSize}px ${cjkFontStack}`;
    ctx.fillText('mulseom.pages.dev', W / 2, textBaseY + (opts.urlGap || 26), W - 72);

    if (opts.extraNote) {
      ctx.fillStyle = theme.sub;
      ctx.font = `500 ${opts.extraNoteSize || 18}px ${cjkFontStack}`;
      ctx.fillText(opts.extraNote, W / 2, textBaseY + (opts.urlGap || 26) + (opts.extraGap || 32), W - 96);
    }
  }

  function composeCanvas() {
    if (!boundApp || !capturedFrames.length) return null;
    const theme = THEMES[currentTheme] || THEMES.cream;
    const meta = getContextMeta(boundApp);
    const miracleMeta = getActiveMiracleStudioMeta(boundApp);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';

    const W = 760;
    const H = 1740;
    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    // 상단 헤더
    ctx.fillStyle = theme.accent;
    ctx.font = '800 22px "Pretendard Variable", Pretendard, "Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    const defaultHeader = isEn ? 'MULSEOM · Ocean 4-Cut' : (isJa ? 'MULSEOM · 海の4コマ写真' : 'MULSEOM · 바다 네컷');
    ctx.fillText(miracleMeta ? miracleMeta.header : defaultHeader, W / 2, 64);

    const padX = 48;
    const topY = 92;
    const gap = 22;
    const shotW = W - padX * 2;
    const shotH = 330;

    for (let i = 0; i < 4; i++) {
      const frame = capturedFrames[i] || capturedFrames[capturedFrames.length - 1];
      const y = topY + i * (shotH + gap);
      drawCoverImage(ctx, frame, padX, y, shotW, shotH, 16);
      ctx.strokeStyle = theme.photoBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(padX, y, shotW, shotH, 16);
      else ctx.rect(padX, y, shotW, shotH);
      ctx.stroke();
    }

    // 하단 감성 메타
    const footY = topY + 4 * shotH + 3 * gap + 46;
    const cjkFontStack = '"Pretendard Variable", Pretendard, "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';
    ctx.fillStyle = theme.title;
    ctx.font = `800 25px ${cjkFontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(meta.peopleLabel, W / 2, footY, W - 80);

    ctx.fillStyle = theme.sub;
    ctx.font = `600 18px ${cjkFontStack}`;
    ctx.fillText(`${meta.placeLabel} · ${meta.dateLabel}`, W / 2, footY + 30, W - 80);

    ctx.fillStyle = theme.quote;
    ctx.font = `500 17px ${cjkFontStack}`;
    ctx.fillText(`“${currentQuote}”`, W / 2, footY + 60, W - 84);

    // 구분선 + 브랜드 워터마크 푸터
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + 24, footY + 80);
    ctx.lineTo(W - padX - 24, footY + 80);
    ctx.stroke();
    ctx.restore();

    drawBrandFooter(ctx, W, footY + 94, theme, lang, {
      logoHeight: 44,
      taglineSize: 15,
      urlSize: 17,
      afterLogoGap: 22,
      urlGap: 24
    });

    return canvas;
  }

  function composeStoryCard() {
    if (!boundApp || !capturedFrames.length) return null;
    const theme = THEMES[currentTheme] || THEMES.cream;
    const meta = getContextMeta(boundApp);
    const miracleMeta = getActiveMiracleStudioMeta(boundApp);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const cjkFontStack = '"Pretendard Variable", Pretendard, "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // 상단 날짜·장소·헤더
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accent;
    ctx.font = `800 28px ${cjkFontStack}`;
    const defaultHeader = isEn ? 'MULSEOM · Ocean Moment' : (isJa ? 'MULSEOM · 海のひととき' : 'MULSEOM · 바다 한 컷');
    ctx.fillText(miracleMeta ? miracleMeta.header : defaultHeader, W / 2, 108, W - 120);

    ctx.fillStyle = theme.title;
    ctx.font = `800 34px ${cjkFontStack}`;
    ctx.fillText(`${meta.placeLabel} · ${meta.dateLabel}`, W / 2, 166, W - 120);

    ctx.fillStyle = theme.sub;
    ctx.font = `600 24px ${cjkFontStack}`;
    ctx.fillText(meta.peopleLabel, W / 2, 212, W - 120);

    // 중앙 큼직한 1장 (가장 마지막 컷)
    const mainFrame = capturedFrames[capturedFrames.length - 1];
    const padX = 72;
    const photoY = 258;
    const photoW = W - padX * 2;
    const photoH = 1170;
    const photoRadius = 32;

    drawCoverImage(ctx, mainFrame, padX, photoY, photoW, photoH, photoRadius);
    ctx.strokeStyle = theme.photoBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(padX, photoY, photoW, photoH, photoRadius);
    else ctx.rect(padX, photoY, photoW, photoH);
    ctx.stroke();

    // 사진 하단 감성 한 줄
    ctx.fillStyle = theme.quote;
    ctx.font = `500 26px ${cjkFontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(`“${currentQuote}”`, W / 2, photoY + photoH + 64, W - 120);

    // 구분선
    const divY = photoY + photoH + 110;
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX + 60, divY);
    ctx.lineTo(W - padX - 60, divY);
    ctx.stroke();
    ctx.restore();

    const storySubNote = isEn
      ? 'Open in browser · Dive in 3 sec, no install'
      : (isJa ? 'ブラウザですぐ開けます · インストール不要・3秒で入場' : '브라우저에서 바로 열려요 · 설치 없이 3초 만에 입장');

    drawBrandFooter(ctx, W, divY + 38, theme, lang, {
      logoHeight: 68,
      taglineSize: 23,
      urlSize: 26,
      afterLogoGap: 38,
      urlGap: 38,
      extraNote: storySubNote,
      extraNoteSize: 19,
      extraGap: 36
    });

    return canvas;
  }

  function composeActiveCard() {
    return currentLayout === 'story' ? composeStoryCard() : composeCanvas();
  }

  function syncStudioLangUI() {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const tr = (key, fallback) => {
      if (window.Game && typeof window.Game.t === 'function') {
        const v = window.Game.t(key);
        if (typeof v === 'string' && v && v !== key) return v;
      }
      return fallback;
    };

    const titleEl = document.getElementById('pstudio-title');
    if (titleEl) {
      titleEl.textContent = isEn ? 'MULSEOM 4-Cut Strip' : (isJa ? '水の島 海の4コマ写真' : '물섬 바다 네컷');
    }
    const closeBtn = document.getElementById('pstudio-close-btn');
    if (closeBtn) {
      closeBtn.setAttribute('aria-label', isEn ? 'Close studio' : (isJa ? 'スタジオを閉じる' : '사진 스튜디오 닫기'));
    }
    const previewImg = document.getElementById('pstudio-preview-img');
    if (previewImg) {
      previewImg.setAttribute('alt', isEn ? 'MULSEOM photo preview' : (isJa ? '水の島 4コマ写真プレビュー' : '물섬 감성 공유 카드 미리보기'));
    }
    const fourLayoutBtn = document.querySelector('.pstudio-layout-btn[data-layout="four"]');
    if (fourLayoutBtn) {
      fourLayoutBtn.textContent = tr('photo.layout_four', isEn ? 'Photo Strip' : (isJa ? '4コマ' : '네컷'));
    }
    const storyLayoutBtn = document.querySelector('.pstudio-layout-btn[data-layout="story"]');
    if (storyLayoutBtn) {
      storyLayoutBtn.textContent = tr('photo.layout_story', isEn ? 'Story Card' : (isJa ? 'ストーリー1枚' : '스토리 한 장'));
    }
    const creamBtn = document.querySelector('.pstudio-theme-btn[data-theme="cream"]');
    if (creamBtn) creamBtn.textContent = isEn ? 'Pastel Cream' : (isJa ? 'クリーム' : '파스텔 크림');
    const oceanBtn = document.querySelector('.pstudio-theme-btn[data-theme="ocean"]');
    if (oceanBtn) oceanBtn.textContent = isEn ? 'Dark Ocean' : (isJa ? 'オーシャン' : '다크 오션');
    const roseBtn = document.querySelector('.pstudio-theme-btn[data-theme="rose"]');
    if (roseBtn) roseBtn.textContent = isEn ? 'Rose Pink' : (isJa ? 'ローズ' : '로즈 핑크');

    const saveBtn = document.getElementById('pstudio-save-btn');
    if (saveBtn) saveBtn.textContent = isEn ? 'Save Photo' : (isJa ? '画像を保存' : '이미지 저장');
    const shareBtn = document.getElementById('pstudio-share-btn');
    if (shareBtn) shareBtn.textContent = isEn ? 'Share' : (isJa ? 'シェアする' : '친구에게 공유');
    const fourCutMenuSpan = document.querySelector('#capture-choice-fourcut span');
    if (fourCutMenuSpan) fourCutMenuSpan.textContent = isEn ? '4-Cut Photo' : (isJa ? '4コマ写真' : '바다 네컷');
  }

  function renderPreview() {
    const outCanvas = composeActiveCard();
    if (!outCanvas) return;
    currentDataUrl = outCanvas.toDataURL('image/png');
    outCanvas.toBlob(blob => { currentBlob = blob; }, 'image/png');

    const img = document.getElementById('pstudio-preview-img');
    if (img) img.src = currentDataUrl;

    document.querySelectorAll('.pstudio-layout-btn').forEach(btn => {
      const isAct = btn.dataset.layout === currentLayout;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });

    document.querySelectorAll('.pstudio-theme-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.theme === currentTheme);
    });
  }

  function openPreviewModal() {
    const modal = document.getElementById('photo-studio-modal');
    if (!modal) return;
    syncStudioLangUI();
    renderPreview();
    modal.classList.remove('hidden');
  }

  function closePreviewModal() {
    const modal = document.getElementById('photo-studio-modal');
    if (modal) modal.classList.add('hidden');
  }

  function pickQuote() {
    const lang = getLang();
    const list = lang === 'en' ? QUOTES_EN : (lang === 'ja' ? QUOTES_JA : QUOTES_KO);
    return list[Math.floor(Math.random() * list.length)];
  }

  function cancelFourCut() {
    for (let i = 0; i < fourCutTimers.length; i++) {
      clearTimeout(fourCutTimers[i]);
    }
    fourCutTimers = [];
    isShootingFourCut = false;
    const badge = document.getElementById('photo-studio-countdown');
    if (badge) badge.classList.add('hidden');
  }

  function captureFourCut(app) {
    boundApp = app || boundApp;
    if (!boundApp || isShootingFourCut) return;
    const pop = document.getElementById('capture-mode-popover');
    if (pop) pop.classList.add('hidden');

    cancelFourCut();
    isShootingFourCut = true;
    currentMode = 'fourcut';
    const miracleMeta = getActiveMiracleStudioMeta(boundApp);
    currentQuote = miracleMeta ? miracleMeta.quote : pickQuote();
    capturedFrames = [];

    const badge = document.getElementById('photo-studio-countdown');
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    let shotIdx = 0;

    const showBadge = (text) => {
      if (!badge) return;
      badge.textContent = text;
      badge.classList.remove('hidden');
    };

    const runShot = () => {
      if (!boundApp || !isShootingFourCut) {
        cancelFourCut();
        return;
      }
      const num = shotIdx + 1;
      showBadge(
        isEn
          ? `Shot ${num}/4 · Pose!`
          : (isJa ? `海の4コマ ${num}/4 · ポーズをとってみましょう！` : `바다 네컷 ${num}/4 · 포즈를 잡아보세요!`)
      );
      fourCutTimers.push(setTimeout(() => {
        if (!boundApp || !isShootingFourCut) {
          cancelFourCut();
          return;
        }
        showBadge(
          isEn
            ? `Shot ${num}/4 · 1`
            : (isJa ? `海の4コマ ${num}/4 · パシャッ！` : `바다 네컷 ${num}/4 · 찰칵!`)
        );
        triggerShutterFlash(boundApp);
        const frame = grabWebGLFrame(boundApp);
        if (frame) capturedFrames.push(frame);
        shotIdx++;
        if (shotIdx < 4) {
          fourCutTimers.push(setTimeout(runShot, 900));
        } else {
          cancelFourCut();
          if (capturedFrames.length > 0) {
            openPreviewModal();
          }
        }
      }, 650));
    };

    showBadge(
      isEn
        ? '4-Cut Ready! Move camera or emote!'
        : (isJa ? '海の4コマ開始！角度や表情を変えてみましょう' : '바다 네컷 시작! 각도나 표정을 바꿔보세요')
    );
    fourCutTimers.push(setTimeout(runShot, 750));
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function notifyPhotoActionForPwaInstall() {
    if (window.Game && window.Game.PwaInstall && typeof window.Game.PwaInstall.maybePromptAfterPhotoAction === 'function') {
      try {
        window.Game.PwaInstall.maybePromptAfterPhotoAction();
      } catch (e) {}
    }
  }

  function getActiveFileSlug() {
    return currentLayout === 'story' ? 'story' : currentMode;
  }

  function buildPhotoShareUrl(lang) {
    const shareKind = currentLayout === 'story' ? 'photo_story' : 'photo_four';
    const refVal = currentLayout === 'story' ? 'photo_share_story' : 'photo_share_four';
    let url = (boundApp && typeof boundApp.getMyInviteShareUrl === 'function')
      ? boundApp.getMyInviteShareUrl(shareKind)
      : `https://mulseom.pages.dev/?ref=${refVal}`;
    if (!url || typeof url !== 'string') {
      url = `https://mulseom.pages.dev/?ref=${refVal}`;
    }
    if ((lang === 'en' || lang === 'ja') && !/[?&]lang=/i.test(url)) {
      url += (url.includes('?') ? '&' : '?') + `lang=${lang}`;
    }
    return url;
  }

  function downloadCurrentImage(showMobileHint = false) {
    if (!currentDataUrl) return;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const a = document.createElement('a');
    a.href = currentDataUrl;
    a.download = `mulseom-${getActiveFileSlug()}-${getKstDateLabel().replace(/\./g, '')}.png`;
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
    const pwaPromptShown = Boolean(
      window.Game &&
      window.Game.PwaInstall &&
      typeof window.Game.PwaInstall.maybePromptAfterPhotoAction === 'function' &&
      window.Game.PwaInstall.maybePromptAfterPhotoAction()
    );
    if (!pwaPromptShown && boundApp && typeof boundApp.showToast === 'function') {
      boundApp.showToast(
        '',
        isEn ? 'Photo downloaded!' : (isJa ? '写真をダウンロードしました！' : '사진을 다운로드했어요!'),
        showMobileHint
          ? (isEn
            ? 'Tip: Long-press the preview image to save directly to Photos.'
            : (isJa ? 'アルバムに直接保存するには上の写真を長押しして［写真に保存］してください' : '앨범에 바로 넣으려면 위 사진을 길게 눌러 [사진에 저장]해 보세요'))
          : '',
        3200
      );
    }
  }

  async function saveCurrentImage() {
    if (!currentDataUrl) return;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const fileName = `mulseom-${getActiveFileSlug()}-${getKstDateLabel().replace(/\./g, '')}.png`;
    // 모바일(iOS Safari / Android)에서는 Web Share API로 사진첩(앨범) 직접 저장 시트 호출
    if (isMobileDevice() && currentBlob && navigator.share && navigator.canShare) {
      try {
        const file = new File([currentBlob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          const pwaShown = Boolean(
            window.Game &&
            window.Game.PwaInstall &&
            typeof window.Game.PwaInstall.maybePromptAfterPhotoAction === 'function' &&
            window.Game.PwaInstall.maybePromptAfterPhotoAction()
          );
          if (!pwaShown && boundApp && typeof boundApp.showToast === 'function') {
            boundApp.showToast('', isEn ? 'Saved to Photos!' : (isJa ? 'アルバムに保存しました！' : '앨범 저장이 완료되었어요!'), '', 2400);
          }
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    downloadCurrentImage(isMobileDevice());
  }

  async function shareCurrentImage() {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const shareUrl = buildPhotoShareUrl(lang);
    const baseText = isEn
      ? 'Resting by the waves in MULSEOM 🌊 Jump in, no install needed'
      : (isJa
        ? '水の島で波音を聴きながら休憩中 🌊 インストール不要で3秒で入れます'
        : '지금 물섬에서 파도 소리 들으며 쉬는 중 🌊 설치 없이 3초면 들어와요');
    try {
      if (currentBlob && navigator.share && navigator.canShare) {
        const file = new File([currentBlob], `mulseom-${getActiveFileSlug()}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: isEn ? 'MULSEOM Ocean Moment' : (isJa ? '水の島 海の4コマ写真' : '물섬 바다 네컷'),
            text: `${baseText}\n${shareUrl}`,
            files: [file]
          });
          notifyPhotoActionForPwaInstall();
          return;
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    downloadCurrentImage(isMobileDevice());
  }

  window.Game.PhotoStudio = {
    init(app) {
      boundApp = app || boundApp;
      if (initialized) return;
      initialized = true;

      const fourBtn = document.getElementById('capture-choice-fourcut');
      if (fourBtn) {
        fourBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          captureFourCut(boundApp);
        });
      }

      const modal = document.getElementById('photo-studio-modal');
      const closeBtn = document.getElementById('pstudio-close-btn');
      const saveBtn = document.getElementById('pstudio-save-btn');
      const shareBtn = document.getElementById('pstudio-share-btn');
      if (closeBtn) closeBtn.addEventListener('click', closePreviewModal);
      if (modal) {
        modal.addEventListener('pointerdown', (e) => e.stopPropagation());
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closePreviewModal();
        });
      }
      if (saveBtn) saveBtn.addEventListener('click', saveCurrentImage);
      if (shareBtn) shareBtn.addEventListener('click', shareCurrentImage);

      document.querySelectorAll('.pstudio-layout-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.layout;
          if (next === 'four' || next === 'story') {
            currentLayout = next;
            renderPreview();
          }
        });
      });

      document.querySelectorAll('.pstudio-theme-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.theme;
          if (THEMES[next]) {
            currentTheme = next;
            renderPreview();
          }
        });
      });

      syncStudioLangUI();
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('mulseom:langchange', () => {
          syncStudioLangUI();
          const m = document.getElementById('photo-studio-modal');
          if (m && !m.classList.contains('hidden')) {
            renderPreview();
          }
        });
      }
    },
    captureFourCut,
    cancelFourCut,
    close: closePreviewModal
  };
})();
