// [v539] 물섬 재방문 고리 모듈
// - "내가 없던 사이" 바다 소식 카드 (날짜가 바뀌었거나 6시간 이상 지나 다시 왔을 때)
// - 떠날 때 남기는 "내일의 약속" (조개편지 발송 완료 · 물고기 돌보기)
// - 약속 직후 맥락형 "홈 화면에 담기" 제안 (7일 쿨다운 · 최대 3회 · 설치 상태면 미노출)
// - 홈 화면 아이콘(?source=pwa) 첫 입장 1회 선물
// ※ 출석/연속 접속 보상은 의도적으로 넣지 않음
(function () {
  window.Game = window.Game || {};

  const STORE_KEY = 'mulseom_retention_v1';
  const RETURN_GAP_MS = 6 * 3600 * 1000;
  const PWA_COOLDOWN_MS = 7 * 86400 * 1000;
  const PWA_MAX_PROMPTS = 3;
  const PWA_LAUNCH_REWARD = 20;

  let app = null;
  let initialized = false;
  let state = {};

  function isEn() {
    return (window.Game && typeof window.Game.getLang === 'function' && window.Game.getLang() === 'en');
  }
  function T(ko, en) { return isEn() ? en : ko; }

  function kstDayKey(ms) {
    return new Date((ms || Date.now()) + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function metric(stage) {
    const bm = window.__mulseomBootMetric;
    if (!bm || !bm.api || !bm.vid) return;
    try {
      const body = JSON.stringify({ stage, env: bm.env, vid: bm.vid });
      const url = bm.api + '/api/metrics/boot';
      if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) return;
      fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    } catch (e) {}
  }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (navigator.standalone === true) return true;
    } catch (e) {}
    return false;
  }

  function hasBootIntent() {
    try {
      const p = new URLSearchParams(window.location.search || '');
      return p.has('beach') || p.has('upa') || p.has('shell') || String(window.location.hash || '').indexOf('ms_s') >= 0;
    } catch (e) { return false; }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function runAfterEnter(cb, delayMs) {
    const go = () => setTimeout(cb, delayMs);
    const ci = window.Game && window.Game.CinematicIntro;
    if (ci && typeof ci.runAfterEnter === 'function') ci.runAfterEnter(go);
    else go();
  }

  function injectStyles() {
    if (document.getElementById('ms-ret-styles')) return;
    const st = document.createElement('style');
    st.id = 'ms-ret-styles';
    st.textContent = `
      .ms-ret-card{position:fixed;left:50%;bottom:calc(max(14px, env(safe-area-inset-bottom, 0px)) + 74px);transform:translate(-50%,18px);opacity:0;z-index:88;width:min(380px,calc(100vw - 24px));padding:14px 14px 12px;border-radius:22px;background:rgba(10,30,46,0.82);border:1px solid rgba(186,230,253,0.32);box-shadow:0 14px 34px rgba(2,12,24,0.38);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#f0f9ff;transition:opacity .32s ease,transform .32s ease;pointer-events:auto;font-family:inherit}
      .ms-ret-card.show{opacity:1;transform:translate(-50%,0)}
      .ms-ret-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
      .ms-ret-title{font-size:14px;font-weight:800;letter-spacing:-0.02em}
      .ms-ret-close{flex:0 0 auto;width:28px;height:28px;border-radius:50%;border:0;background:rgba(255,255,255,0.12);color:#e0f2fe;font-size:15px;line-height:28px;cursor:pointer}
      .ms-ret-list{display:flex;flex-direction:column;gap:6px}
      .ms-ret-item{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:14px;border:0;background:rgba(255,255,255,0.08);color:inherit;text-align:left;cursor:pointer;font:inherit}
      .ms-ret-item:active{transform:scale(0.985)}
      .ms-ret-ico{flex:0 0 auto;font-size:18px;width:24px;text-align:center}
      .ms-ret-txt{flex:1 1 auto;min-width:0;font-size:12.5px;line-height:1.4;font-weight:600;word-break:keep-all}
      .ms-ret-txt b{color:#7dd3fc;font-weight:800}
      .ms-ret-quote{display:block;margin-top:2px;color:#cbd5e1;font-weight:500}
      .ms-ret-go{flex:0 0 auto;font-size:11.5px;font-weight:800;color:#bae6fd;white-space:nowrap}
      .ms-ret-sheet{position:fixed;left:50%;bottom:calc(max(14px, env(safe-area-inset-bottom, 0px)) + 74px);transform:translate(-50%,18px);opacity:0;z-index:89;width:min(360px,calc(100vw - 24px));padding:16px;border-radius:22px;background:linear-gradient(180deg,#f4fbff,#e3f3fd);border:2px solid #7dd3fc;box-shadow:0 16px 36px rgba(15,23,42,0.30);color:#0f2f40;transition:opacity .3s ease,transform .3s ease;font-family:inherit}
      .ms-ret-sheet.show{opacity:1;transform:translate(-50%,0)}
      .ms-ret-sheet-title{font-size:14.5px;font-weight:800;line-height:1.45;word-break:keep-all}
      .ms-ret-sheet-sub{margin-top:4px;font-size:12px;color:#335569;line-height:1.45;word-break:keep-all}
      .ms-ret-sheet-row{display:flex;gap:8px;margin-top:12px}
      .ms-ret-btn{flex:1 1 0;padding:10px 12px;border-radius:999px;border:0;font:inherit;font-size:13px;font-weight:800;cursor:pointer}
      .ms-ret-btn.primary{background:#1f7a8c;color:#fff}
      .ms-ret-btn.ghost{background:rgba(15,47,64,0.08);color:#335569}
      .ms-ret-promise{margin:12px auto 0;max-width:300px;padding:9px 12px;border-radius:14px;background:rgba(14,116,144,0.10);color:#0e5266;font-size:12.5px;font-weight:700;line-height:1.45;text-align:center;word-break:keep-all}
    `;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------------------
  // 물고기 오늘의 한마디 (D+N 이 바뀔 때마다 다른 대사 → "내일 오면 새 이야기" 약속을 실제로 지킴)
  // ---------------------------------------------------------------------------
  const GENERIC_DAILY_LINES = {
    ko: [
      '어제 그 파도 소리, 오늘도 들려요. 같이 들을래요?',
      '밤사이 해변에 반짝이는 게 떠내려왔어요!',
      '오늘은 물이 따뜻해요. 같이 헤엄치면 좋겠다',
      '기다리고 있었어요. 오늘 하루는 어땠어요?',
      '새로 배운 헤엄 동작이 있는데 보여줄까요?',
      '어제보다 조금 더 자란 것 같지 않아요?',
      '바다 친구들이 당신 얘기를 했어요'
    ],
    en: [
      "I can still hear yesterday's waves. Listen with me?",
      'Something sparkly washed up on the beach overnight!',
      "The water's warm today. Let's swim together!",
      'I was waiting for you. How was your day?',
      'I learned a new swim move. Want to see?',
      "Don't I look a little bigger than yesterday?",
      'The sea friends were talking about you.'
    ]
  };

  function fishDailyLine(fish) {
    const lang = isEn() ? 'en' : 'ko';
    let pool = [];
    try {
      const p = app && typeof app._getCustomFishPersonality === 'function' ? app._getCustomFishPersonality(fish) : null;
      const lines = p && p.lines && p.lines[lang];
      if (lines) pool = [].concat(lines.intro || [], lines.swim || []);
    } catch (e) {}
    pool = pool.concat(GENERIC_DAILY_LINES[lang]);
    const days = fishDays(fish);
    let seed = days * 7;
    const id = String((fish && fish.id) || '');
    for (let i = 0; i < id.length; i++) seed = (seed + id.charCodeAt(i)) % 9973;
    return pool[seed % pool.length];
  }

  function fishDays(fish) {
    try {
      if (app && typeof app._getCustomFishDaysTogether === 'function') return app._getCustomFishDaysTogether(fish);
    } catch (e) {}
    return 1;
  }

  function fishName(fish) {
    if (!fish) return '';
    if (fish.name) return String(fish.name);
    try {
      if (app && typeof app._getDefaultBabyFishName === 'function') return app._getDefaultBabyFishName(fish.species);
    } catch (e) {}
    return T('내 물고기', 'My fish');
  }

  function pickMainFish() {
    const list = (app && Array.isArray(app.myCustomFishes)) ? app.myCustomFishes : [];
    if (!list.length) return null;
    const outingId = app && app.activeOutingFishId;
    const hatched = list.filter(f => f && f.stage !== 'egg');
    if (outingId) {
      const o = hatched.find(f => String(f.id) === String(outingId));
      if (o) return o;
    }
    return hatched[0] || list[0];
  }

  function goToFish(fish) {
    if (!app) return;
    try {
      if (app.activeSpace !== 'my_sanctuary' && typeof app.visitCoralSanctuary === 'function') {
        app.visitCoralSanctuary(false);
        if (fish && fish.stage !== 'egg' && fish.habitat !== 'public' && typeof app.approachSanctuaryFish === 'function') {
          setTimeout(() => { try { app.approachSanctuaryFish(fish.id); } catch (e) {} }, 1600);
        }
      } else if (fish && typeof app.approachSanctuaryFish === 'function') {
        app.approachSanctuaryFish(fish.id);
      }
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // B1. "내가 없던 사이" 바다 소식 카드
  // ---------------------------------------------------------------------------
  function buildReturnItems() {
    const items = [];
    const unreadWave = Math.max(0, Number(app._unreadWaveReplyCount) || 0);
    const thanks = Math.max(0, Number(app._newWaveThanksCount) || 0);
    if (unreadWave > 0) {
      items.push({
        icon: '🐚',
        html: T(`띄운 조개편지에 <b>답장 ${unreadWave}통</b>이 떠내려왔어요`, `<b>${unreadWave} new repl${unreadWave > 1 ? 'ies' : 'y'}</b> to your shell letter`),
        go: T('읽기', 'Read'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('wave')
      });
    } else if (thanks > 0) {
      items.push({
        icon: '💗',
        html: T(`내가 건넨 위로에 <b>고마워요 ${thanks}건</b>이 도착했어요`, `<b>${thanks} thank-you${thanks > 1 ? 's' : ''}</b> for your kind replies`),
        go: T('보기', 'View'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('wave')
      });
    }

    const loggedIn = typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount();
    const gbUnread = loggedIn && Array.isArray(app.sanctuaryGuestbook)
      ? app.sanctuaryGuestbook.filter(it => it && it.isUnread).length
      : 0;
    if (gbUnread > 0) {
      items.push({
        icon: '👣',
        html: T(`내 해변에 <b>새 발자국 ${gbUnread}개</b>가 남아 있어요`, `<b>${gbUnread} new footprint${gbUnread > 1 ? 's' : ''}</b> on your beach`),
        go: T('보러 가기', 'Visit'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('sanctuary')
      });
    }

    const claimable = Array.isArray(app.inviteStatus && app.inviteStatus.claimableTiers) ? app.inviteStatus.claimableTiers : [];
    if (loggedIn && claimable.length > 0) {
      items.push({
        icon: '🎁',
        html: T('친구 초대 <b>선물</b>이 도착해 있어요', 'A <b>friend invite gift</b> is waiting'),
        go: T('받기', 'Claim'),
        act: () => app.openInviteRewardModal && app.openInviteRewardModal(true)
      });
    }

    const fish = pickMainFish();
    if (fish) {
      const name = esc(fishName(fish));
      if (fish.stage === 'egg') {
        items.push({
          icon: '🥚',
          html: T(`<b>${name}</b>이(가) 산호 요람에서 따뜻한 손길을 기다려요`, `<b>${name}</b> is waiting in the coral cradle`),
          go: T('품어주기', 'Warm'),
          act: () => goToFish(fish)
        });
      } else {
        items.push({
          icon: '🐟',
          html: `<b>${name}</b> · D+${fishDays(fish)}<span class="ms-ret-quote">“${esc(fishDailyLine(fish))}”</span>`,
          go: T('만나기', 'Meet'),
          act: () => goToFish(fish)
        });
      }
    }

    let fortuneSeenToday = false;
    try {
      const raw = localStorage.getItem('mulseom_upa_daily_streak_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      fortuneSeenToday = Boolean(parsed && parsed.lastDate === kstDayKey());
    } catch (e) {}
    if (!fortuneSeenToday && typeof app.openAxolotlFortuneModal === 'function') {
      items.push({
        icon: '🔮',
        html: T('우파가 <b>오늘의 바다 운세</b>를 펼쳐 두었어요', 'Upa laid out <b>today\'s ocean fortune</b>'),
        go: T('보기', 'Open'),
        act: () => app.openAxolotlFortuneModal('', '', false, 'daily')
      });
    }

    if (!items.length) {
      items.push({
        icon: '🌊',
        html: T('오늘도 파도가 잔잔해요. <b>내 해변</b>에서 쉬어 갈까요?', 'The waves are calm today. Rest at <b>your beach</b>?'),
        go: T('가기', 'Go'),
        act: () => goToFish(null)
      });
    }
    return items.slice(0, 3);
  }

  function anyBlockingModalOpen() {
    const ids = ['account-modal', 'invite-reward-modal', 'shell-write-modal', 'sanctuary-guestbook-modal', 'pwa-install-guide-modal'];
    return ids.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    }) || Boolean(app && app.isWardrobeOpen);
  }

  function showReturnCard(awayMs) {
    if (!app || document.getElementById('ms-ret-card')) return;
    if (anyBlockingModalOpen()) {
      // 다른 창이 떠 있으면 한 번만 잠시 미룸
      if (!showReturnCard._retried) {
        showReturnCard._retried = true;
        setTimeout(() => showReturnCard(awayMs), 6000);
      }
      return;
    }
    injectStyles();
    const items = buildReturnItems();
    const nick = esc((app.player && app.player.config && app.player.config.name) || '');
    const hours = Math.floor(awayMs / 3600000);
    const awayLabel = hours >= 24
      ? T(`${Math.floor(hours / 24)}일 만이에요`, `It's been ${Math.floor(hours / 24)} day${hours >= 48 ? 's' : ''}`)
      : T('다시 와 주셨네요', 'Welcome back');

    const card = document.createElement('div');
    card.id = 'ms-ret-card';
    card.className = 'ms-ret-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `
      <div class="ms-ret-head">
        <div class="ms-ret-title">${T(`${nick ? nick + '님, ' : ''}${awayLabel} 🌊`, `${awayLabel}${nick ? ', ' + nick : ''} 🌊`)}</div>
        <button type="button" class="ms-ret-close" aria-label="${T('닫기', 'Close')}">×</button>
      </div>
      <div class="ms-ret-list"></div>`;
    const listEl = card.querySelector('.ms-ret-list');
    items.forEach(it => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-ret-item';
      btn.innerHTML = `<span class="ms-ret-ico">${it.icon}</span><span class="ms-ret-txt">${it.html}</span><span class="ms-ret-go">${esc(it.go)} ›</span>`;
      btn.addEventListener('click', () => {
        try { app.sound && app.sound.ensureReady && app.sound.ensureReady(); app.sound && app.sound.playPop && app.sound.playPop(); } catch (e) {}
        metric('return_card_click');
        close();
        try { it.act(); } catch (e) {}
      });
      listEl.appendChild(btn);
    });

    let autoTimer = null;
    function close() {
      if (autoTimer) clearTimeout(autoTimer);
      card.classList.remove('show');
      setTimeout(() => card.remove(), 340);
    }
    card.querySelector('.ms-ret-close').addEventListener('click', close);
    document.body.appendChild(card);
    requestAnimationFrame(() => card.classList.add('show'));
    autoTimer = setTimeout(close, 16000);
    card.addEventListener('pointerdown', () => { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }, { once: true });
    metric('return_card_shown');
  }

  // ---------------------------------------------------------------------------
  // B3. 맥락형 홈 화면 담기 제안
  // ---------------------------------------------------------------------------
  function canPromptPwa() {
    if (isStandalone()) return false;
    const count = Number(state.pwaPromptCount) || 0;
    const lastAt = Number(state.pwaPromptAt) || 0;
    if (count >= PWA_MAX_PROMPTS) return false;
    if (lastAt && Date.now() - lastAt < PWA_COOLDOWN_MS) return false;
    return Boolean(window.Game.PwaInstall && typeof window.Game.PwaInstall.openOrInstall === 'function');
  }

  function showPwaSheet(reason, fish) {
    if (!canPromptPwa() || document.getElementById('ms-ret-sheet') || document.getElementById('ms-ret-card')) return;
    if (anyBlockingModalOpen()) return;
    injectStyles();
    state.pwaPromptAt = Date.now();
    state.pwaPromptCount = (Number(state.pwaPromptCount) || 0) + 1;
    save();

    const name = esc(fishName(fish));
    const title = reason === 'shell'
      ? T('파도에서 답장이 오면 바로 확인할 수 있게, 홈 화면에 물섬을 꺼내둘까요?', 'Keep MULSEOM on your home screen so you can check replies right away?')
      : T(`내일 ${name}이(가) 들려줄 이야기, 아이콘 한 번으로 바로 들으러 와요`, `Hear what ${name} says tomorrow with one tap from your home screen`);
    const sub = T(`주소를 다시 찾지 않아도 돼요 · 첫 입장 때 별모래 +${PWA_LAUNCH_REWARD} 선물`, `No need to find the link again · +${PWA_LAUNCH_REWARD} Starsand on first launch`);

    const sheet = document.createElement('div');
    sheet.id = 'ms-ret-sheet';
    sheet.className = 'ms-ret-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.innerHTML = `
      <div class="ms-ret-sheet-title">${title}</div>
      <div class="ms-ret-sheet-sub">${sub}</div>
      <div class="ms-ret-sheet-row">
        <button type="button" class="ms-ret-btn ghost" data-act="later">${T('다음에', 'Later')}</button>
        <button type="button" class="ms-ret-btn primary" data-act="add">${T('홈 화면에 담기', 'Add to Home')}</button>
      </div>`;
    function close() {
      sheet.classList.remove('show');
      setTimeout(() => sheet.remove(), 320);
    }
    sheet.querySelector('[data-act="later"]').addEventListener('click', close);
    sheet.querySelector('[data-act="add"]').addEventListener('click', () => {
      metric('pwa_prompt_accept');
      close();
      try { window.Game.PwaInstall.openOrInstall(); } catch (e) {}
    });
    document.body.appendChild(sheet);
    requestAnimationFrame(() => sheet.classList.add('show'));
    setTimeout(() => { if (document.body.contains(sheet)) close(); }, 20000);
    metric('pwa_prompt_shown');
  }

  // ---------------------------------------------------------------------------
  // B2. 떠날 때 남기는 "내일의 약속"
  // ---------------------------------------------------------------------------
  function attachShellPromise() {
    const doneEl = document.getElementById('shell-write-done-view');
    if (!doneEl) return;
    injectStyles();
    let note = document.getElementById('ms-ret-shell-promise');
    if (!note) {
      note = document.createElement('div');
      note.id = 'ms-ret-shell-promise';
      note.className = 'ms-ret-promise';
      doneEl.appendChild(note);
    }
    note.textContent = T('🌙 보통 반나절 안에 답장이 떠내려와요. 내일 다시 와서 확인해 보세요!', '🌙 Replies usually drift in within half a day. Come back tomorrow to check!');
    metric('promise_shown');

    // 편지 창이 닫히면 홈 화면 담기 제안
    const modal = document.getElementById('shell-write-modal');
    if (!modal) return;
    let waited = 0;
    const poll = setInterval(() => {
      waited += 1;
      if (modal.classList.contains('hidden')) {
        clearInterval(poll);
        setTimeout(() => showPwaSheet('shell', null), 900);
      } else if (waited > 120) {
        clearInterval(poll);
      }
    }, 1000);
  }

  function onFishCared() {
    const today = kstDayKey();
    if (state.fishPromiseDay === today) return;
    const fish = (app && Array.isArray(app.myCustomFishes) && app.myCustomFishes[app.selectedMyFishIndex]) || pickMainFish();
    if (!fish || fish.stage === 'egg') return;
    state.fishPromiseDay = today;
    save();
    setTimeout(() => {
      try {
        app.showToast('🌙',
          T(`내일 오면 ${fishName(fish)}이(가) 새로운 이야기를 들려줄 거예요`, `Come back tomorrow, ${fishName(fish)} will have something new to tell you`),
          '', 4200);
      } catch (e) {}
      metric('promise_shown');
      setTimeout(() => showPwaSheet('fish', fish), 5200);
    }, 1800);
  }

  function hookApp() {
    if (typeof app._setShellWriteModalDoneMode === 'function' && !app._setShellWriteModalDoneMode.__v539) {
      const orig = app._setShellWriteModalDoneMode.bind(app);
      const wrapped = function (isDone) {
        const r = orig(isDone);
        if (isDone) { try { attachShellPromise(); } catch (e) {} }
        return r;
      };
      wrapped.__v539 = true;
      app._setShellWriteModalDoneMode = wrapped;
    }
    if (typeof app._trackFeatureMetric === 'function' && !app._trackFeatureMetric.__v539) {
      const origTrack = app._trackFeatureMetric.bind(app);
      const wrappedTrack = function (key) {
        const r = origTrack(key);
        if (key === 'fish_care') { try { onFishCared(); } catch (e) {} }
        return r;
      };
      wrappedTrack.__v539 = true;
      app._trackFeatureMetric = wrappedTrack;
    }
  }

  // ---------------------------------------------------------------------------
  // 홈 화면 아이콘(?source=pwa) 첫 입장 선물
  // ---------------------------------------------------------------------------
  function handlePwaLaunch() {
    let fromPwa = false;
    try { fromPwa = new URLSearchParams(window.location.search || '').get('source') === 'pwa' || isStandalone(); } catch (e) {}
    if (!fromPwa) return;
    metric('pwa_launch');
    if (state.pwaLaunchRewarded) return;
    state.pwaLaunchRewarded = Date.now();
    save();
    runAfterEnter(() => {
      try {
        if (typeof app.addTreasure === 'function') app.addTreasure('starsand', PWA_LAUNCH_REWARD);
        app.showToast('🏝️',
          T(`홈 화면 바다 입장 선물: 별모래 +${PWA_LAUNCH_REWARD}`, `Home screen welcome gift: +${PWA_LAUNCH_REWARD} Starsand`),
          T('이제 아이콘 한 번으로 바로 바다에 올 수 있어요', 'Now you can dive in with a single tap'));
      } catch (e) {}
    }, 1400);
  }

  function markVisitNow() {
    state.lastVisitAt = Date.now();
    state.lastDayKey = kstDayKey();
    save();
  }

  window.Game.Retention = {
    init(boundApp) {
      if (initialized) return;
      initialized = true;
      app = boundApp;
      state = load();

      const now = Date.now();
      const prevAt = Number(state.lastVisitAt) || 0;
      const isReturn = prevAt > 0 && (state.lastDayKey !== kstDayKey(now) || now - prevAt >= RETURN_GAP_MS);
      const awayMs = prevAt > 0 ? now - prevAt : 0;
      markVisitNow();

      hookApp();
      handlePwaLaunch();

      if (isReturn && !hasBootIntent()) {
        // 파도 답장 배지 조회(1.2초)가 끝난 뒤 카드 표시
        runAfterEnter(() => showReturnCard(awayMs), 2600);
      }

      // 머무는 동안·떠날 때 마지막 방문 시각 갱신 (다음 재방문 판정용)
      setInterval(() => { if (document.visibilityState === 'visible') markVisitNow(); }, 60000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') markVisitNow(); });
      window.addEventListener('pagehide', markVisitNow);
    },
    showReturnCardForTest() { if (app) showReturnCard(26 * 3600 * 1000); },
    showPwaSheetForTest(reason) { if (app) { state.pwaPromptAt = 0; state.pwaPromptCount = 0; showPwaSheet(reason || 'shell', pickMainFish()); } }
  };
})();
