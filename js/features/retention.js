// [v539 + v6.0] 물섬 재방문 고리 모듈 (1단계: 첫 입장 동선 · 윤슬 해변 집결 · 오늘의 파도 질문 · 3초 저장 전환)
// - "내가 없던 사이" 바다 소식 카드 (날짜가 바뀌었거나 6시간 이상 지나 다시 왔을 때 / 재방문 윤슬 해변 시작 시)
// - 내 섬 20초 무입력 시 윤슬 해변 초대 칩
// - 바다의 기적 2분 전 윤슬 해변 집결 알림
// - 오늘의 파도 질문 (해변 상단 칩 + 조개편지 작성 모달 연동)
// - 3초 저장(로그인) 전환 시트 (부화 직후 · 비회원 편지 발송/돌보기 직후)
// - 약속 직후 맥락형 "홈 화면에 담기" 제안 (7일 쿨다운 · 최대 3회 · 설치 상태면 미노출)
// - 홈 화면 아이콘(?source=pwa) 첫 입장 1회 선물
// ※ 출석/연속 접속 보상·패널티는 의도적으로 넣지 않음
(function () {
  window.Game = window.Game || {};

  const STAGE1_ON = true;

  const STORE_KEY = 'mulseom_retention_v1';
  const RETURN_GAP_MS = 6 * 3600 * 1000;
  const PWA_COOLDOWN_MS = 7 * 86400 * 1000;
  const PWA_MAX_PROMPTS = 3;
  const PWA_LAUNCH_REWARD = 20;
  const SAVE_SHEET_MAX_PROMPTS = 4;

  let app = null;
  let initialized = false;
  let state = {};
  let idleNudgeShownThisSession = false;
  let idleNudgeTimer = null;
  let dailyChipShownThisSession = false;
  let dailyChipPendingTimer = null;
  let dailyChipCollapseTimer = null;
  let lastMiracleSpace = '';
  let hatchPollTimer = null;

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
  function isEn() {
    return getLang() === 'en';
  }
  function isJa() {
    return getLang() === 'ja';
  }
  function T(ko, en, ja) {
    const l = getLang();
    if (l === 'en') return en;
    if (l === 'ja') return ja !== undefined ? ja : en;
    return ko;
  }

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
    if (window.__mulseomIsBot || (window.Game && typeof window.Game.isAutomatedBotClient === 'function' && window.Game.isAutomatedBotClient())) return;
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
      if (window.oceanApp && (window.oceanApp._bootCradleDirect || window.oceanApp._bootedToUpaDirect)) return true;
      const p = new URLSearchParams(window.location.search || '');
      return p.has('beach') || p.has('upa') || p.has('cradle') || p.has('shell') || String(window.location.hash || '').indexOf('ms_s') >= 0;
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

  function isRetUiBusy() {
    const ids = ['ms-ret-card', 'ms-ret-sheet', 'ms-ret-save-sheet', 'ms-ret-idle', 'ms-ret-miracle'];
    return ids.some(id => Boolean(document.getElementById(id)));
  }

  function isMyFishUiOpen() {
    const ids = ['sanctuary-fish-observe-panel', 'sanctuary-fish-custom-drawer', 'my-fish-hatch-slot-overlay', 'my-fish-modal', 'my-fish-release-confirm-modal', 'my-fish-outing-swap-modal'];
    const domOpen = ids.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    return domOpen || Boolean(app && (app.isSanctuaryFishObserveOpen || app.isFishCustomizingOpen));
  }

  function anyBlockingModalOpen() {
    const ids = [
      'account-modal',
      'invite-reward-modal',
      'shell-write-modal',
      'shell-read-modal',
      'sanctuary-guestbook-modal',
      'pwa-install-guide-modal',
      'book-modal',
      'spots-modal',
      'sound-mixer-modal',
      'photo-modal',
      'mochi-shop-modal',
      'photo-studio-modal',
      'axolotl-fortune-modal',
      'welcome-brief-modal',
      'mulseom-news-modal',
      'channel-modal'
    ];
    return ids.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    }) || Boolean(app && app.isWardrobeOpen);
  }

  function injectStyles() {
    if (document.getElementById('ms-ret-styles')) return;
    const st = document.createElement('style');
    st.id = 'ms-ret-styles';
    st.textContent = `
      .ms-ret-card{position:fixed;left:50%;bottom:calc(max(14px, env(safe-area-inset-bottom, 0px)) + 74px);transform:translate(-50%,18px);opacity:0;z-index:88;width:min(380px,calc(100vw - 24px));box-sizing:border-box;padding:14px 14px 12px;border-radius:22px;background:rgba(10,30,46,0.86);border:1px solid rgba(186,230,253,0.34);box-shadow:0 14px 34px rgba(2,12,24,0.42);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#f0f9ff;transition:opacity .32s ease,transform .32s ease;pointer-events:auto;font-family:inherit}
      .ms-ret-card.show{opacity:1;transform:translate(-50%,0)}
      .ms-ret-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
      .ms-ret-title{font-size:14px;font-weight:800;letter-spacing:-0.02em;line-height:1.4;word-break:keep-all}
      .ms-ret-sub{font-size:12.5px;color:#bae6fd;line-height:1.45;margin:-2px 0 10px;word-break:keep-all}
      .ms-ret-close{flex:0 0 auto;width:28px;height:28px;border-radius:50%;border:0;background:rgba(255,255,255,0.12);color:#e0f2fe;font-size:15px;line-height:28px;cursor:pointer}
      .ms-ret-list{display:flex;flex-direction:column;gap:6px}
      .ms-ret-item{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:9px 10px;border-radius:14px;border:0;background:rgba(255,255,255,0.08);color:inherit;text-align:left;cursor:pointer;font:inherit}
      .ms-ret-item:active{transform:scale(0.985)}
      .ms-ret-ico{flex:0 0 auto;font-size:18px;width:24px;text-align:center}
      .ms-ret-txt{flex:1 1 auto;min-width:0;font-size:12.5px;line-height:1.4;font-weight:600;word-break:keep-all}
      .ms-ret-txt b{color:#7dd3fc;font-weight:800}
      .ms-ret-quote{display:block;margin-top:2px;color:#cbd5e1;font-weight:500}
      .ms-ret-go{flex:0 0 auto;font-size:11.5px;font-weight:800;color:#bae6fd;white-space:nowrap}
      .ms-ret-card-row{display:flex;gap:8px;margin-top:10px}
      .ms-ret-cbtn{flex:1 1 0;min-width:0;padding:10px 10px;border-radius:999px;border:0;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ms-ret-cbtn.primary{background:linear-gradient(135deg,#38bdf8,#0284c7);color:#fff;box-shadow:0 4px 12px rgba(2,132,199,0.35)}
      .ms-ret-cbtn.ghost{background:rgba(255,255,255,0.12);color:#e0f2fe}
      .ms-ret-sheet{position:fixed;left:50%;bottom:calc(max(14px, env(safe-area-inset-bottom, 0px)) + 74px);transform:translate(-50%,18px);opacity:0;z-index:89;width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:16px;border-radius:22px;background:linear-gradient(180deg,#f4fbff,#e3f3fd);border:2px solid #7dd3fc;box-shadow:0 16px 36px rgba(15,23,42,0.30);color:#0f2f40;transition:opacity .3s ease,transform .3s ease;font-family:inherit}
      .ms-ret-sheet.show{opacity:1;transform:translate(-50%,0)}
      .ms-ret-sheet-title{font-size:14.5px;font-weight:800;line-height:1.45;word-break:keep-all}
      .ms-ret-sheet-sub{margin-top:4px;font-size:12px;color:#335569;line-height:1.45;word-break:keep-all}
      .ms-ret-sheet-row{display:flex;gap:8px;margin-top:12px}
      .ms-ret-btn{flex:1 1 0;min-width:0;padding:10px 10px;border-radius:999px;border:0;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ms-ret-btn.primary{background:#1f7a8c;color:#fff}
      .ms-ret-btn.ghost{background:rgba(15,47,64,0.08);color:#335569}
      .ms-ret-promise{margin:12px auto 0;max-width:300px;padding:9px 12px;border-radius:14px;background:rgba(14,116,144,0.10);color:#0e5266;font-size:12.5px;font-weight:700;line-height:1.45;text-align:center;word-break:keep-all}
      .ms-ret-daily-chip{position:fixed;left:50%;top:calc(max(12px, env(safe-area-inset-top, 0px)) + 54px);transform:translate(-50%,-10px);opacity:0;z-index:84;max-width:min(420px,calc(100vw - 20px));box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:8px 10px 8px 13px;border-radius:999px;background:rgba(10,30,46,0.84);border:1px solid rgba(125,211,252,0.42);box-shadow:0 10px 26px rgba(2,12,24,0.34);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#f0f9ff;font-family:inherit;transition:opacity .28s ease,transform .28s ease;pointer-events:auto}
      .ms-ret-daily-chip.show{opacity:1;transform:translate(-50%,0)}
      .ms-ret-daily-chip-txt{flex:1 1 auto;min-width:0;font-size:12px;font-weight:700;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ms-ret-daily-chip-btn{flex:0 0 auto;padding:6px 11px;border-radius:999px;border:0;background:linear-gradient(135deg,#38bdf8,#0284c7);color:#fff;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap}
      .ms-ret-daily-chip-close{flex:0 0 auto;width:22px;height:22px;border-radius:50%;border:0;background:rgba(255,255,255,0.12);color:#bae6fd;font-size:13px;line-height:22px;padding:0;cursor:pointer}
      .ms-ret-daily-q{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 12px;border-radius:12px;border:1.5px solid rgba(2,132,199,0.36);background:rgba(14,165,233,0.11);color:#0f2f40 !important;font:inherit;font-size:12.5px;font-weight:700;line-height:1.38;text-align:left;cursor:pointer;transition:background .18s ease,border-color .18s ease}
      .ms-ret-daily-q:hover,.ms-ret-daily-q.active{background:rgba(14,165,233,0.20);border-color:#0284c7;color:#0c2536 !important}
      .ms-ret-daily-q-text{flex:1 1 auto;min-width:0;color:#0f2f40 !important;word-break:keep-all}
      .ms-ret-daily-q-use{flex:0 0 auto;font-size:11.5px;font-weight:800;color:#0284c7 !important;white-space:nowrap}
      html[lang="ja"] .ms-ret-daily-q-text{word-break:normal;overflow-wrap:anywhere}
      #ms-ret-q-picker.hidden{display:none !important}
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
    ],
    ja: [
      '昨日のあの波音、今日も聞こえます。一緒に聴きませんか？',
      '夜のあいだにビーチへきらきらしたものが流れ着きました！',
      '今日は水が温かいですよ。一緒に泳げたら嬉しいな',
      '待っていましたよ。今日一日はどうでしたか？',
      '新しく覚えた泳ぎ方があるんです。見てくれますか？',
      '昨日より少し大きくなった気がしませんか？',
      '海の仲間たちがあなたの話をしていましたよ'
    ]
  };

  function fishDailyLine(fish) {
    const lang = getLang();
    let pool = [];
    try {
      const p = app && typeof app._getCustomFishPersonality === 'function' ? app._getCustomFishPersonality(fish) : null;
      const lines = p && p.lines && (p.lines[lang] || p.lines.ko);
      if (lines) pool = [].concat(lines.intro || [], lines.swim || []);
    } catch (e) {}
    pool = pool.concat(GENERIC_DAILY_LINES[lang] || GENERIC_DAILY_LINES.ko);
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
    return T('내 물고기', 'My fish', '私のお魚');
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

  function withSubject(word) {
    const s = String(word || '').trim();
    if (!s) return '가';
    const code = s.charCodeAt(s.length - 1);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      return (((code - 0xAC00) % 28 !== 0) ? '이' : '가');
    }
    return '가';
  }

  // ---------------------------------------------------------------------------
  // B1. "내가 없던 사이" 바다 소식 카드 (+ 과제 1: 재방문자 윤슬 해변 시작 시 내 물고기 만나러 가기 최상단 배치)
  // ---------------------------------------------------------------------------
  function buildReturnItems() {
    const items = [];
    const bootedPublicReturning = Boolean(STAGE1_ON && app && app._bootedIntoPublicAsReturning);
    const fish = pickMainFish();

    const unreadWave = Math.max(0, Number(app._unreadWaveReplyCount) || 0);
    const thanks = Math.max(0, Number(app._newWaveThanksCount) || 0);
    if (unreadWave > 0) {
      items.push({
        icon: '',
        html: T(
          `띄운 조개편지에 <b>답장 ${unreadWave}통</b>이 떠내려왔어요`,
          `<b>${unreadWave} new repl${unreadWave > 1 ? 'ies' : 'y'}</b> to your shell letter`,
          `流した貝殻の手紙に<b>お返事 ${unreadWave}通</b>が届いています`
        ),
        go: T('읽기', 'Read', '読む'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('wave')
      });
    } else if (thanks > 0) {
      items.push({
        icon: '',
        html: T(
          `내가 건넨 위로에 <b>고마워요 ${thanks}건</b>이 도착했어요`,
          `<b>${thanks} thank-you${thanks > 1 ? 's' : ''}</b> for your kind replies`,
          `あなたが届けた言葉に<b>ありがとう ${thanks}件</b>が届きました`
        ),
        go: T('보기', 'View', '見る'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('wave')
      });
    }

    const loggedIn = typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount();
    const gbUnread = loggedIn && Array.isArray(app.sanctuaryGuestbook)
      ? app.sanctuaryGuestbook.filter(it => it && it.isUnread).length
      : 0;
    if (gbUnread > 0) {
      items.push({
        icon: '',
        html: T(
          `내 해변에 <b>새 발자국 ${gbUnread}개</b>가 남아 있어요`,
          `<b>${gbUnread} new footprint${gbUnread > 1 ? 's' : ''}</b> on your beach`,
          `プライベートビーチに<b>新しい足跡 ${gbUnread}件</b>が残っています`
        ),
        go: T('보러 가기', 'Visit', '見に行く'),
        act: () => app.openSanctuaryGuestbookModal && app.openSanctuaryGuestbookModal('sanctuary')
      });
    }

    const claimable = Array.isArray(app.inviteStatus && app.inviteStatus.claimableTiers) ? app.inviteStatus.claimableTiers : [];
    if (loggedIn && claimable.length > 0) {
      items.push({
        icon: '',
        html: T(
          '친구 초대 <b>선물</b>이 도착해 있어요',
          'A <b>friend invite gift</b> is waiting',
          '友だち招待の<b>プレゼント</b>が届いています'
        ),
        go: T('받기', 'Claim', '受け取る'),
        act: () => app.openInviteRewardModal && app.openInviteRewardModal(true)
      });
    }

    if (fish && !bootedPublicReturning) {
      const rawName = fishName(fish);
      const name = esc(rawName);
      const subj = withSubject(rawName);
      if (fish.stage === 'egg') {
        items.push({
          icon: '',
          html: T(
            `<b>${name}</b>${subj} 산호 요람에서 따뜻한 손길을 기다려요`,
            `<b>${name}</b> is waiting in the coral cradle`,
            `<b>${name}</b>がサンゴのゆりかごで温かいぬくもりを待っています`
          ),
          go: T('품어주기', 'Warm', 'あたためる'),
          act: () => goToFish(fish)
        });
      } else {
        items.push({
          icon: '',
          html: `<b>${name}</b> · D+${fishDays(fish)}<span class="ms-ret-quote">“${esc(fishDailyLine(fish))}”</span>`,
          go: T('만나기', 'Meet', '会いに行く'),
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
        icon: '',
        html: T(
          '우파가 <b>오늘의 바다 운세</b>를 펼쳐 두었어요',
          'Upa laid out <b>today\'s ocean fortune</b>',
          'ウパが<b>今日の海みくじ</b>を用意しています'
        ),
        go: T('보기', 'Open', '見る'),
        act: () => app.openAxolotlFortuneModal('', '', false, 'daily')
      });
    }

    if (bootedPublicReturning && fish) {
      const rawName = fishName(fish);
      const name = esc(rawName);
      const subj = withSubject(rawName);
      const days = fishDays(fish);
      items.unshift({
        icon: '',
        html: T(
          `<b>${name}</b>${subj} 내 섬에서 기다리고 있어요 · D+${days}`,
          `<b>${name}</b> is waiting on your island · D+${days}`,
          `<b>${name}</b>がプライベートビーチで待っています · D+${days}`
        ),
        go: T('만나러 가기', 'Visit', '会いに行く'),
        act: () => goToFish(fish)
      });
    }

    if (!items.length) {
      items.push({
        icon: '',
        html: T(
          '오늘도 파도가 잔잔해요. <b>내 해변</b>에서 쉬어 갈까요?',
          'The waves are calm today. Rest at <b>your beach</b>?',
          '今日も波が穏やかです。<b>プライベートビーチ</b>で休んでいきませんか？'
        ),
        go: T('가기', 'Go', '行く'),
        act: () => goToFish(null)
      });
    }
    return items.slice(0, 3);
  }

  function showReturnCard(_awayMs) {
    // [v6.2-modal] 하단 카드(#ms-ret-card) 폐기 — 중앙 모달(#welcome-brief-modal)로 완전 통일
    return false;
  }

  // ---------------------------------------------------------------------------
  // [과제 2] 내 섬 20초 무입력 → 윤슬 해변 초대 칩 (startSanctuaryIdleNudge)
  // ---------------------------------------------------------------------------
  function getOnlineDiverCount() {
    if (!app) return 1;
    const fromLive = Number(app.liveOnlineCount) || 0;
    const fromClient = Number(app.online && app.online.onlineCount) || 0;
    const fromPeers = (app.remotePeers && typeof app.remotePeers.size === 'number') ? (app.remotePeers.size + 1) : 0;
    return Math.max(1, fromLive, fromClient, fromPeers);
  }

  function showSanctuaryIdleNudge() {
    // [v6.2-modal] 내 섬 20초 무입력 자동 팝업 비활성화
    return false;
  }

  function startSanctuaryIdleNudge() {
    return false;
  }

  // ---------------------------------------------------------------------------
  // [과제 3] 바다의 기적 2분 전 윤슬 해변 집결 알림 (onMiracleSoon)
  // ---------------------------------------------------------------------------
  function getMiracleSlotKey() {
    try {
      if (app && typeof app._getCurrentScheduledMiracleWindow === 'function') {
        const win = app._getCurrentScheduledMiracleWindow();
        if (win && win.slotKey) return String(win.slotKey);
      }
    } catch (e) {}
    return String(Math.floor(Date.now() / (20 * 60 * 1000)));
  }

  function onMiracleSoon(_sec, fromTimer) {
    if (!STAGE1_ON || !app) return false;
    const slotKey = getMiracleSlotKey();
    const curSpace = String(app.activeSpace || 'public');
    if (state.miracleSoonSlot === slotKey) {
      if (fromTimer || lastMiracleSpace === curSpace) return false;
    }
    state.miracleSoonSlot = slotKey;
    lastMiracleSpace = curSpace;
    save();

    metric('miracle_soon_shown');

    if (curSpace === 'public') {
      try {
        if (typeof app.showToast === 'function') {
          app.showToast(
            '',
            T(
              '2분 뒤 이 해변에 바다의 기적이 찾아와요',
              'A Sea Miracle arrives here in 2 minutes',
              '2分後にこのビーチに海の奇跡が訪れます'
            ),
            '',
            5200
          );
        }
      } catch (e) {}
      return true;
    }

    if (anyBlockingModalOpen() || isRetUiBusy()) {
      try {
        if (typeof app.showToast === 'function') {
          app.showToast(
            '',
            T(
              '2분 뒤 윤슬 해변에 바다의 기적이 찾아와요',
              'A Sea Miracle arrives at Main Beach in 2 minutes',
              '2分後にメインビーチに海の奇跡が訪れます'
            ),
            T(
              '다른 다이버들과 함께 보러 갈까요?',
              'Watch it together with other divers?',
              '他のダイバーたちと一緒に見に行きませんか？'
            ),
            5200
          );
        }
      } catch (e) {}
      return true;
    }

    injectStyles();
    const card = document.createElement('div');
    card.id = 'ms-ret-miracle';
    card.className = 'ms-ret-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `
      <div class="ms-ret-head" style="margin-bottom:4px">
        <div class="ms-ret-title">${T('2분 뒤 윤슬 해변에 바다의 기적이 찾아와요', 'A Sea Miracle arrives at Main Beach in 2 minutes', '2分後にメインビーチに海の奇跡が訪れます')}</div>
        <button type="button" class="ms-ret-close" aria-label="${T('닫기', 'Close', '閉じる')}">×</button>
      </div>
      <div class="ms-ret-sub">${T('다른 다이버들과 함께 보러 갈까요?', 'Watch it together with other divers?', '他のダイバーたちと一緒に見に行きませんか？')}</div>
      <div class="ms-ret-card-row">
        <button type="button" class="ms-ret-cbtn ghost" data-act="stay">${T('괜찮아요', 'Maybe Later', 'あとで')}</button>
        <button type="button" class="ms-ret-cbtn primary" data-act="go">${T('함께 보러 가기', 'Watch Together', '一緒に見に行く')}</button>
      </div>`;

    let autoTimer = null;
    function close() {
      if (autoTimer) clearTimeout(autoTimer);
      card.classList.remove('show');
      setTimeout(() => card.remove(), 320);
    }
    card.querySelector('.ms-ret-close').addEventListener('click', close);
    card.querySelector('[data-act="stay"]').addEventListener('click', close);
    card.querySelector('[data-act="go"]').addEventListener('click', () => {
      try { app.sound && app.sound.ensureReady && app.sound.ensureReady(); app.sound && app.sound.playPop && app.sound.playPop(); } catch (e) {}
      metric('miracle_soon_go');
      close();
      try { if (typeof app.enterSpace === 'function') app.enterSpace('public', {}); } catch (e) {}
    });

    document.body.appendChild(card);
    requestAnimationFrame(() => card.classList.add('show'));
    autoTimer = setTimeout(close, 15000);
    return true;
  }

  // ---------------------------------------------------------------------------
  // [과제 4] 오늘의 파도 질문 (날짜 시드 14문항 · 해변 상단 칩 · 편지 모달 안내 줄)
  // ---------------------------------------------------------------------------
  const DAILY_WAVE_QUESTIONS = (window.Game && Array.isArray(window.Game.SHELL_WAVE_QUESTIONS) && window.Game.SHELL_WAVE_QUESTIONS.length === 14)
    ? window.Game.SHELL_WAVE_QUESTIONS
    : [
      { ko: '오늘 하루 점수는 몇 점이었나요?', en: 'How would you score your day today?', ja: '今日一日は何点くらいの日でしたか？' },
      { ko: '요즘 나를 웃게 하는 작은 것 하나는?', en: 'What is one small thing that makes you smile lately?', ja: '最近あなたを笑顔にしてくれる小さなことは何ですか？' },
      { ko: '지금 누군가에게 듣고 싶은 말은?', en: 'What words would you love to hear from someone right now?', ja: '今、誰かにかけてほしい言葉は何ですか？' },
      { ko: '오늘 버리고 싶은 걱정 하나를 파도에 띄워 보세요', en: 'Float away one worry you want to let go of today', ja: '今日手放したい心配事をひとつ、波に流してみましょう' },
      { ko: '이번 주 나에게 주고 싶은 선물은?', en: 'What gift would you like to give yourself this week?', ja: '今週の自分にあげたいご褒美は何ですか？' },
      { ko: '오늘 고마웠던 사람이 있나요?', en: 'Is there someone you felt grateful for today?', ja: '今日「ありがとう」を伝えたい人はいますか？' },
      { ko: '내일의 나에게 한마디', en: 'Leave a short note for tomorrow’s you', ja: '明日の自分へひとこと' },
      { ko: '요즘 가장 자주 듣는 노래는?', en: 'What song have you been listening to the most lately?', ja: '最近一番よく聴いている曲は何ですか？' },
      { ko: '오늘 먹은 것 중 최고는?', en: 'What was the best thing you ate today?', ja: '今日食べた中で一番おいしかったものは？' },
      { ko: '지금 가장 가고 싶은 곳은?', en: 'Where is the one place you want to go most right now?', ja: '今一番行ってみたい場所はどこですか？' },
      { ko: '최근에 용기 냈던 순간은?', en: 'When was a recent moment you showed courage?', ja: '最近、少し勇気を出した瞬間はいつですか？' },
      { ko: '잠들기 전 떠오르는 생각은?', en: 'What thought comes to mind before you fall asleep?', ja: '眠る前にふと浮かぶ考えは何ですか？' },
      { ko: '오늘 하늘은 어떤 색이었나요?', en: 'What color was the sky when you looked up today?', ja: '今日見上げた空はどんな色でしたか？' },
      { ko: '나만 아는 작은 행복은?', en: 'What is a little happiness only you know about?', ja: '自分だけが知っている小さな幸せは何ですか？' }
    ];

  function getTodayWaveQuestionIndex(dayKey) {
    const key = String(dayKey || kstDayKey());
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % DAILY_WAVE_QUESTIONS.length;
  }

  function getTodayWaveQuestion(dayKey) {
    return DAILY_WAVE_QUESTIONS[getTodayWaveQuestionIndex(dayKey)];
  }

  function getLocalizedQuestionText(qObj) {
    if (!qObj) return '';
    return isEn() ? (qObj.en || qObj.ko) : (isJa() ? (qObj.ja || qObj.ko) : qObj.ko);
  }

  function applyDailyQuestionToShellModal(qIdxOrObj) {
    let idx = -1;
    if (typeof qIdxOrObj === 'number' && Number.isInteger(qIdxOrObj) && qIdxOrObj >= 0 && qIdxOrObj < DAILY_WAVE_QUESTIONS.length) {
      idx = qIdxOrObj;
    } else if (qIdxOrObj && typeof qIdxOrObj === 'object') {
      idx = DAILY_WAVE_QUESTIONS.indexOf(qIdxOrObj);
    }
    if (idx < 0) idx = getTodayWaveQuestionIndex();

    if (app && typeof app._applySelectedShellQuestion === 'function') {
      app._applySelectedShellQuestion(idx);
      return;
    }

    const q = DAILY_WAVE_QUESTIONS[idx];
    const qText = getLocalizedQuestionText(q);
    const inputEl = document.getElementById('shell-msg-input');
    if (inputEl) {
      inputEl.placeholder = qText;
      inputEl.focus();
    }
    if (app) {
      app._selectedShellTopic = 'q' + idx;
    }
  }

  function renderWaveQuestionPicker(picker, todayIdx) {
    if (!picker) return;
    picker.innerHTML = '';
    const orderedIndices = [todayIdx];
    for (let i = 0; i < DAILY_WAVE_QUESTIONS.length; i++) {
      if (i !== todayIdx) orderedIndices.push(i);
    }
    const curSelected = String((app && app._selectedShellTopic) || '').trim().toLowerCase();

    orderedIndices.forEach(idx => {
      const q = DAILY_WAVE_QUESTIONS[idx];
      if (!q) return;
      const isToday = idx === todayIdx;
      const isSelected = curSelected === ('q' + idx);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-ret-q-option' + (isSelected ? ' active' : '');
      btn.dataset.qIdx = String(idx);

      const labelSpan = document.createElement('span');
      labelSpan.className = 'ms-ret-q-opt-label';
      labelSpan.textContent = getLocalizedQuestionText(q);
      btn.appendChild(labelSpan);

      const rightWrap = document.createElement('span');
      rightWrap.className = 'ms-ret-q-opt-right';
      if (isToday) {
        const pill = document.createElement('span');
        pill.className = 'ms-ret-q-today-pill';
        pill.textContent = T('오늘', 'Today', '今日');
        rightWrap.appendChild(pill);
      }
      if (isSelected) {
        const chk = document.createElement('span');
        chk.className = 'ms-ret-q-check';
        chk.setAttribute('aria-hidden', 'true');
        chk.textContent = '✓';
        rightWrap.appendChild(chk);
      }
      if (rightWrap.childNodes.length > 0) {
        btn.appendChild(rightWrap);
      }

      btn.addEventListener('click', () => {
        try { app && app.sound && app.sound.playPop && app.sound.playPop(); } catch (e) {}
        metric('daily_q_select');
        picker.classList.add('hidden');
        picker.hidden = true;
        const dqEl = document.getElementById('ms-ret-daily-q');
        if (dqEl) {
          dqEl.classList.add('active');
          const useEl = dqEl.querySelector('.ms-ret-daily-q-use');
          if (useEl) useEl.textContent = T('질문 변경 ›', 'Change ›', '質問を変更 ›');
        }
        applyDailyQuestionToShellModal(idx);
      });

      picker.appendChild(btn);
    });
  }

  function attachDailyQuestionInShellModal(autoApply) {
    if (!STAGE1_ON) return;
    const modal = document.getElementById('shell-write-modal');
    const formBody = document.getElementById('shell-write-form-body');
    const paperEl = formBody ? formBody.querySelector('.shell-letter-paper') : null;
    if (!modal || !formBody || !paperEl) return;

    injectStyles();
    const todayIdx = getTodayWaveQuestionIndex();
    const q = DAILY_WAVE_QUESTIONS[todayIdx];
    const qText = getLocalizedQuestionText(q);

    let dq = document.getElementById('ms-ret-daily-q');
    let picker = document.getElementById('ms-ret-q-picker');
    if (!dq) {
      dq = document.createElement('button');
      dq.type = 'button';
      dq.id = 'ms-ret-daily-q';
      dq.className = 'ms-ret-daily-q';
      formBody.insertBefore(dq, paperEl);
      dq.addEventListener('click', () => {
        try { app && app.sound && app.sound.playPop && app.sound.playPop(); } catch (e) {}
        metric('daily_q_click');
        const pEl = document.getElementById('ms-ret-q-picker');
        if (!pEl) return;
        const willOpen = pEl.classList.contains('hidden');
        const useEl = dq.querySelector('.ms-ret-daily-q-use');
        if (willOpen) {
          renderWaveQuestionPicker(pEl, getTodayWaveQuestionIndex());
          pEl.classList.remove('hidden');
          pEl.hidden = false;
          if (useEl) useEl.textContent = T('질문 접기 ▴', 'Close ▴', '閉じる ▴');
        } else {
          pEl.classList.add('hidden');
          pEl.hidden = true;
          const hasQ = /^q(?:[0-9]|1[0-3])$/.test(String((app && app._selectedShellTopic) || ''));
          if (useEl) {
            useEl.textContent = hasQ
              ? T('질문 변경 ›', 'Change ›', '質問を変更 ›')
              : T('질문 선택 ›', 'Choose ›', '質問を選ぶ ›');
          }
        }
      });
    }
    if (!picker) {
      picker = document.createElement('div');
      picker.id = 'ms-ret-q-picker';
      picker.className = 'ms-ret-q-picker hidden';
      picker.hidden = true;
      picker.setAttribute('role', 'listbox');
      picker.setAttribute('aria-label', T('질문 선택 목록', 'Choose a wave question', '波の質問リスト'));
      formBody.insertBefore(picker, paperEl);
    } else {
      picker.classList.add('hidden');
      picker.hidden = true;
    }

    const hasActiveQuestion = /^q(?:[0-9]|1[0-3])$/.test(String((app && app._selectedShellTopic) || ''));
    dq.classList.toggle('active', hasActiveQuestion);
    dq.innerHTML = `
      <span class="ms-ret-daily-q-text">${T('오늘의 질문:', "Today's Question:", '今日の質問:')} “${esc(qText)}”</span>
      <span class="ms-ret-daily-q-use">${hasActiveQuestion ? T('질문 변경 ›', 'Change ›', '質問を変更 ›') : T('질문 선택 ›', 'Choose ›', '質問を選ぶ ›')}</span>`;

    if (autoApply) {
      applyDailyQuestionToShellModal(todayIdx);
    }
  }

  function removeDailyQuestionChip() {
    if (dailyChipCollapseTimer) {
      clearTimeout(dailyChipCollapseTimer);
      dailyChipCollapseTimer = null;
    }
    const el = document.getElementById('ms-ret-daily-chip');
    if (el) {
      el.classList.remove('show');
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 280);
    }
  }

  function showDailyQuestionChip() {
    // [v6.2-modal] 상단 자동 플로팅 파도 질문 배너(#ms-ret-daily-chip) 비활성화
    return false;
  }

  function scheduleDailyQuestionChipCheck() {
    return false;
  }

  // ---------------------------------------------------------------------------
  // [과제 5] 3초 저장(로그인) 전환 시트 — 부화 직후 / 편지 띄운 직후 (showSaveSheet)
  // ---------------------------------------------------------------------------
  function canPromptSaveSheet() {
    if (!STAGE1_ON || !app) return false;
    if (typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount()) return false;
    const today = kstDayKey();
    if (state.saveSheetDay === today) return false;
    const count = Number(state.saveSheetCount) || 0;
    if (count >= SAVE_SHEET_MAX_PROMPTS) return false;
    return true;
  }

  function showSaveSheet(reason, fish) {
    if (!canPromptSaveSheet() || isRetUiBusy() || anyBlockingModalOpen()) return false;
    injectStyles();
    state.saveSheetDay = kstDayKey();
    state.saveSheetCount = (Number(state.saveSheetCount) || 0) + 1;
    save();

    const name = esc(fishName(fish || pickMainFish()));
    const title = reason === 'hatch'
      ? T(
          `방금 태어난 ${name}을(를) 잃어버리지 않게, 3초 만에 저장해 둘까요?`,
          `Save newborn ${name} in 3 seconds so you don't lose them?`,
          `生まれたばかりの${name}がいなくならないよう、3秒で保存しておきませんか？`
        )
      : T(
          '파도에서 돌아올 답장을 어떤 기기에서도 받을 수 있게 저장해 둘까요?',
          'Save your account so you can receive wave replies on any device?',
          '波から届くお返事をどの端末でも受け取れるように保存しておきませんか？'
        );
    const sub = T(
      '카카오·구글·네이버로 3초 · 물고기와 해변이 그대로 보관돼요',
      '3 seconds with Kakao, Google, or Naver · keeps your fish and beach safe',
      'Googleで3秒 · お魚とビーチがそのまま安全に保管されます'
    );

    const sheet = document.createElement('div');
    sheet.id = 'ms-ret-save-sheet';
    sheet.className = 'ms-ret-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.innerHTML = `
      <div class="ms-ret-sheet-title">${title}</div>
      <div class="ms-ret-sheet-sub">${sub}</div>
      <div class="ms-ret-sheet-row">
        <button type="button" class="ms-ret-btn ghost" data-act="later">${T('나중에', 'Later', 'あとで')}</button>
        <button type="button" class="ms-ret-btn primary" data-act="save">${T('3초 만에 저장하기', 'Save in 3s', '3秒で保存する')}</button>
      </div>`;

    function close() {
      sheet.classList.remove('show');
      setTimeout(() => sheet.remove(), 320);
    }
    sheet.querySelector('[data-act="later"]').addEventListener('click', close);
    sheet.querySelector('[data-act="save"]').addEventListener('click', () => {
      try { app.sound && app.sound.ensureReady && app.sound.ensureReady(); app.sound && app.sound.playPop && app.sound.playPop(); } catch (e) {}
      metric('save_sheet_accept');
      close();
      try {
        if (app && typeof app.openAccountModal === 'function') {
          app.openAccountModal('profile', true);
        }
      } catch (e) {}
    });

    document.body.appendChild(sheet);
    requestAnimationFrame(() => sheet.classList.add('show'));
    setTimeout(() => { if (document.body.contains(sheet)) close(); }, 20000);
    metric('save_sheet_shown');
    return true;
  }

  function onFishHatched(fish) {
    if (!STAGE1_ON || !app) return;
    if (typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount()) return;
    if (hatchPollTimer) {
      clearInterval(hatchPollTimer);
      hatchPollTimer = null;
    }
    let waited = 0;
    hatchPollTimer = setInterval(() => {
      waited += 1;
      if (!anyBlockingModalOpen() && !isMyFishUiOpen()) {
        clearInterval(hatchPollTimer);
        hatchPollTimer = null;
        setTimeout(() => {
          showSaveSheet('hatch', fish || pickMainFish());
        }, 3000);
      } else if (waited > 120) {
        clearInterval(hatchPollTimer);
        hatchPollTimer = null;
      }
    }, 1000);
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
    if (!canPromptPwa() || isRetUiBusy()) return false;
    if (anyBlockingModalOpen()) return false;
    injectStyles();
    state.pwaPromptAt = Date.now();
    state.pwaPromptCount = (Number(state.pwaPromptCount) || 0) + 1;
    save();

    const name = esc(fishName(fish));
    const title = reason === 'shell'
      ? T(
          '파도에서 답장이 오면 바로 확인할 수 있게, 홈 화면에 물섬을 꺼내둘까요?',
          'Keep MULSEOM on your home screen so you can check replies right away?',
          '波からお返事が届いたらすぐ見られるよう、ホーム画面に水の島を追加しませんか？'
        )
      : T(
          `내일 ${name}이(가) 들려줄 이야기, 아이콘 한 번으로 바로 들으러 와요`,
          `Hear what ${name} says tomorrow with one tap from your home screen`,
          `明日${name}が話してくれる物語を、ホーム画面からワンタップで聴きに来ましょう`
        );
    const sub = T(
      `주소를 다시 찾지 않아도 돼요 · 첫 입장 때 별모래 +${PWA_LAUNCH_REWARD} 선물`,
      `No need to find the link again · +${PWA_LAUNCH_REWARD} Starsand on first launch`,
      `URLを探さなくてもすぐ海へ · 初回起動時に星の砂 +${PWA_LAUNCH_REWARD} プレゼント`
    );

    const sheet = document.createElement('div');
    sheet.id = 'ms-ret-sheet';
    sheet.className = 'ms-ret-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.innerHTML = `
      <div class="ms-ret-sheet-title">${title}</div>
      <div class="ms-ret-sheet-sub">${sub}</div>
      <div class="ms-ret-sheet-row">
        <button type="button" class="ms-ret-btn ghost" data-act="later">${T('다음에', 'Later', 'あとで')}</button>
        <button type="button" class="ms-ret-btn primary" data-act="add">${T('홈 화면에 담기', 'Add to Home', 'ホーム画面に追加')}</button>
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
    return true;
  }

  // ---------------------------------------------------------------------------
  // B2. 떠날 때 남기는 "내일의 약속" (+ 과제 4 편지 발송 완료 처리 · 과제 5 비회원 저장 시트 분기)
  // ---------------------------------------------------------------------------
  function attachShellPromise() {
    if (STAGE1_ON) {
      const today = kstDayKey();
      if (state.qDoneDay !== today) {
        state.qDoneDay = today;
        save();
      }
      removeDailyQuestionChip();
      metric('daily_q_sent');
    }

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
    note.textContent = T(
      '보통 반나절 안에 답장이 떠내려와요. 내일 다시 와서 확인해 보세요!',
      'Replies usually drift in within half a day. Come back tomorrow to check!',
      'たいてい半日ほどでお返事が流れ着きます。また明日見に来てくださいね！'
    );
    metric('promise_shown');

    // 편지 창이 닫히면 비회원은 3초 저장 시트, 회원은 홈 화면 담기 제안
    const modal = document.getElementById('shell-write-modal');
    if (!modal) return;
    let waited = 0;
    const poll = setInterval(() => {
      waited += 1;
      if (modal.classList.contains('hidden')) {
        clearInterval(poll);
        setTimeout(() => {
          const isLoggedIn = Boolean(app && typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount());
          if (STAGE1_ON && !isLoggedIn) {
            showSaveSheet('shell', null);
          } else {
            showPwaSheet('shell', null);
          }
        }, 900);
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
      const isLoggedIn = Boolean(app && typeof app.isLoggedInAccount === 'function' && app.isLoggedInAccount());
      if (STAGE1_ON && !isLoggedIn) {
        if (!showSaveSheet('hatch', fish)) {
          showPwaSheet('fish', fish);
        }
      } else {
        showPwaSheet('fish', fish);
      }
    }, 3600);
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
    if (STAGE1_ON && typeof app.openShellWriteModal === 'function' && !app.openShellWriteModal.__v60) {
      const origOpenWrite = app.openShellWriteModal.bind(app);
      const wrappedOpenWrite = function (pickedInfo) {
        const autoApply = Boolean(app._openingFromDailyQ);
        app._openingFromDailyQ = false;
        const r = origOpenWrite(pickedInfo);
        try {
          const modal = document.getElementById('shell-write-modal');
          if (modal && !modal.classList.contains('hidden')) {
            attachDailyQuestionInShellModal(autoApply);
          }
        } catch (e) {}
        return r;
      };
      wrappedOpenWrite.__v60 = true;
      app.openShellWriteModal = wrappedOpenWrite;
    }
    const beachQChip = document.getElementById('ms-ret-beach-q-chip');
    if (beachQChip && !beachQChip.__boundDailyQ) {
      beachQChip.__boundDailyQ = true;
      beachQChip.addEventListener('click', () => {
        if (!app || typeof app.openShellWriteModal !== 'function') return;
        app._openingFromDailyQ = true;
        app.openShellWriteModal(null);
      });
    }
    try {
      const modalNow = document.getElementById('shell-write-modal');
      if (STAGE1_ON && modalNow && !modalNow.classList.contains('hidden')) {
        const autoNow = Boolean(app && app._openingFromDailyQ);
        if (app) app._openingFromDailyQ = false;
        attachDailyQuestionInShellModal(autoNow);
      }
    } catch (e) {}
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
        app.showToast(
          '',
          T(
            `홈 화면 바다 입장 선물: 별모래 +${PWA_LAUNCH_REWARD}`,
            `Home screen welcome gift: +${PWA_LAUNCH_REWARD} Starsand`,
            `ホーム画面からの海入場プレゼント: 星の砂 +${PWA_LAUNCH_REWARD}`
          ),
          T(
            '이제 아이콘 한 번으로 바로 바다에 올 수 있어요',
            'Now you can dive in with a single tap',
            'これからはアイコンひとつですぐ海へ来られます'
          )
        );
      } catch (e) {}
    }, 1400);
  }

  function markVisitNow() {
    state.lastVisitAt = Date.now();
    state.lastDayKey = kstDayKey();
    save();
  }

  window.Game.Retention = {
    STAGE1_ON,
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

      // 머무는 동안·떠날 때 마지막 방문 시각 갱신 (다음 재방문 판정용)
      setInterval(() => { if (document.visibilityState === 'visible') markVisitNow(); }, 60000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') markVisitNow(); });
      window.addEventListener('pagehide', markVisitNow);
    },
    getReturnItems: buildReturnItems,
    onMiracleSoon(sec, fromTimer) {
      return onMiracleSoon(sec, fromTimer);
    },
    onFishHatched(fish) {
      return onFishHatched(fish);
    },
    showSaveSheet(reason, fish) {
      return showSaveSheet(reason, fish);
    },
    isRetUiBusy() {
      return isRetUiBusy();
    },
    getTodayWaveQuestion() {
      return getTodayWaveQuestion();
    },
    getTodayWaveQuestionIndex() {
      return getTodayWaveQuestionIndex();
    },
    showReturnCardForTest() { if (app) showReturnCard(26 * 3600 * 1000); },
    showPwaSheetForTest(reason) { if (app) { state.pwaPromptAt = 0; state.pwaPromptCount = 0; showPwaSheet(reason || 'shell', pickMainFish()); } },
    showSaveSheetForTest(reason) { if (app) { state.saveSheetDay = ''; state.saveSheetCount = 0; showSaveSheet(reason || 'shell', pickMainFish()); } }
  };
})();
