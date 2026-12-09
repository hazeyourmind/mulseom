/*
 * 물섬(MULSEOM) 다국어 지원 모듈 (KO / EN / JA)
 * ---------------------------------------------------------------------------
 * - 브라우저 언어·시간대 자동 감지 + 사용자 수동 선택(localStorage 'mulseom_lang') 유지
 * - 선택된 언어 1개만 비동기 지연 로딩 및 메모리 캐싱 (BUNDLED_LOCALES 통번들 제거)
 * - en/ja 전용 카탈로그(_catalogs: species, character, world) 동적 분리 적재
 */
(function () {
  'use strict';

  var G = (window.Game = window.Game || {});
  var LANG_STORAGE_KEY = 'mulseom_lang';

  G._localeCatalogs = G._localeCatalogs || { en: {}, ja: {} };

  function isPlainObject(val) {
    return Boolean(val && typeof val === 'object' && !Array.isArray(val));
  }

  function normalizeLang(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (s === 'en' || s.indexOf('en-') === 0 || s.indexOf('en_') === 0) return 'en';
    if (s === 'ja' || s.indexOf('ja-') === 0 || s.indexOf('ja_') === 0) return 'ja';
    if (s === 'ko' || s.indexOf('ko-') === 0 || s.indexOf('ko_') === 0) return 'ko';
    return '';
  }

  function readUrlLang() {
    try {
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        var sp = new URLSearchParams(window.location.search);
        var q = normalizeLang(sp.get('lang'));
        if (q) {
          try {
            localStorage.setItem(LANG_STORAGE_KEY, q);
          } catch (e0) {}
          return q;
        }
      }
    } catch (e) {}
    return '';
  }

  function readStoredLang() {
    try {
      return normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
    } catch (e) {
      return '';
    }
  }

  // 기기 언어·시간대 기준 시작 언어 결정 (ko -> ja -> en)
  function detectBrowserLang() {
    try {
      var list = [];
      if (Array.isArray(navigator.languages) || (navigator.languages && navigator.languages.length)) {
        for (var i = 0; i < navigator.languages.length; i++) {
          list.push(navigator.languages[i]);
        }
      }
      var primary = list.length ? list[0] : (navigator.language || navigator.userLanguage || '');
      var normPrimary = normalizeLang(primary);
      if (normPrimary === 'ko') return 'ko';

      var hasKo = normalizeLang(navigator.language) === 'ko' || normalizeLang(navigator.userLanguage) === 'ko';
      var hasJa = normalizeLang(navigator.language) === 'ja' || normalizeLang(navigator.userLanguage) === 'ja';
      for (var j = 0; j < list.length; j++) {
        var nl = normalizeLang(list[j]);
        if (nl === 'ko') hasKo = true;
        if (nl === 'ja') hasJa = true;
      }
      var tz = '';
      try {
        tz = String(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
      } catch (e2) {}
      if (hasKo && tz === 'Asia/Seoul') return 'ko';
      if (normPrimary === 'ja' || (hasJa && tz === 'Asia/Tokyo') || (tz === 'Asia/Tokyo' && normPrimary !== 'en')) {
        return 'ja';
      }
    } catch (e) {}
    return 'en';
  }

  function detectInitialLang() {
    var fromUrl = readUrlLang();
    if (fromUrl) return fromUrl;
    var stored = readStoredLang();
    if (stored) return stored;
    var pre = normalizeLang(window.__mulseomLang);
    if (pre) return pre;
    return detectBrowserLang();
  }

  var dicts = { ko: {}, en: {}, ja: {} };
  var loadedLangs = { ko: false, en: false, ja: false };
  var inflightPromises = {};
  var langSwitchSeq = 0;
  var currentLang = detectInitialLang();
  window.__mulseomLang = currentLang;

  function resolveKey(dict, key) {
    if (!dict || !key) return undefined;
    var parts = String(key).split('.');
    var cur = dict;
    for (var i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function interpolate(str, vars) {
    if (typeof str !== 'string' || !vars || typeof vars !== 'object') return str;
    return str.replace(/\{(\w+)\}/g, function (_, k) {
      return vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : '';
    });
  }

  // 한글 끝 글자 받침 유무 판별 (0: 받침 없음, 1: ㄹ 받침, 2: 그 외 받침)
  function getKoreanBatchimType(word) {
    var clean = String(word || '').replace(/['"’”)\]\}>.,!?\s]+$/g, '');
    if (!clean) return 0;
    var ch = clean.charAt(clean.length - 1);
    var code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      var jong = (code - 0xAC00) % 28;
      if (jong === 0) return 0;
      return jong === 8 ? 1 : 2;
    }
    if (/[013678]/.test(ch)) {
      return /[178]/.test(ch) ? 1 : 2;
    }
    if (/[2459]/.test(ch)) return 0;
    if (/[lLrR]/.test(ch)) return 1;
    if (/[mMnNbBpPkKtTgG]/.test(ch)) return 2;
    return 0;
  }

  function josa(word, pair) {
    var b = getKoreanBatchimType(word);
    var has = b > 0;
    var p = String(pair || '');
    if (p === '을/를' || p === '를/을' || p === '을(를)' || p === '를(을)') return has ? '을' : '를';
    if (p === '이/가' || p === '가/이' || p === '이(가)' || p === '가(이)') return has ? '이' : '가';
    if (p === '은/는' || p === '는/은' || p === '은(는)' || p === '는(은)') return has ? '은' : '는';
    if (p === '과/와' || p === '와/과' || p === '과(와)' || p === '와(과)') return has ? '과' : '와';
    if (p === '으로/로' || p === '로/으로' || p === '(으)로' || p === '으로(로)') return (b === 0 || b === 1) ? '로' : '으로';
    if (p === '아/야' || p === '야/아') return has ? '아' : '야';
    return p;
  }

  var JOSA_INLINE_RE = /([^\s]+?)(를\(을\)|을\(를\)|이\(가\)|가\(이\)|은\(는\)|는\(은\)|과\(와\)|와\(과\)|\(으\)로|으로\(로\))/g;

  function fixKoreanJosa(str) {
    if (typeof str !== 'string' || str.indexOf('(') === -1) return str;
    return str.replace(JOSA_INLINE_RE, function (_, stem, token) {
      return stem + josa(stem, token);
    });
  }

  var US_TZ_RE = /^America\/(New_York|Detroit|Indiana|Kentucky|Toronto|Montreal|Nassau|Iqaluit|Panama|Chicago|Menominee|North_Dakota|Winnipeg|Regina|Mexico_City|Cancun|Denver|Boise|Phoenix|Edmonton|Yellowknife|Los_Angeles|Vancouver|Tijuana|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Puerto_Rico|St_Thomas)|^Pacific\/(Honolulu|Guam|Pago_Pago)|^US\//i;

  function resolveUsDisplayTimezone() {
    var tz = '';
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
        tz = String(Intl.DateTimeFormat().resolvedOptions().timeZone || '').trim();
      }
    } catch (e) {}
    if (tz && US_TZ_RE.test(tz)) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return tz;
      } catch (e) {}
    }
    return 'America/New_York';
  }

  function formatTzHm(ms, tz) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date(ms));
    var hh = '00';
    var mm = '00';
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'hour') hh = parts[i].value === '24' ? '00' : parts[i].value.padStart(2, '0');
      else if (parts[i].type === 'minute') mm = parts[i].value.padStart(2, '0');
    }
    return { text: hh + ':' + mm, mins: Number(hh) * 60 + Number(mm) };
  }

  function getTzShortName(ms, tz) {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        timeZoneName: 'short'
      }).formatToParts(new Date(ms));
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === 'timeZoneName' && parts[i].value) return parts[i].value;
      }
    } catch (e) {}
    return 'ET';
  }

  // 전 세계 동일 KST 이벤트(12:00~13:30 / 22:00~24:00 KST)를 영문 유저의 미국 현지 24시간제로 환산
  function getUsDalsuScheduleStrings() {
    try {
      var tz = resolveUsDisplayTimezone();
      var now = new Date();
      var y = now.getUTCFullYear();
      var m = now.getUTCMonth();
      var d = now.getUTCDate();
      var lunchS = formatTzHm(Date.UTC(y, m, d, 3, 0, 0), tz);
      var lunchE = formatTzHm(Date.UTC(y, m, d, 4, 30, 0), tz);
      var nightS = formatTzHm(Date.UTC(y, m, d, 13, 0, 0), tz);
      var nightE = formatTzHm(Date.UTC(y, m, d, 15, 0, 0), tz);
      var lunchSlot = { start: lunchS.text, range: lunchS.text + '–' + lunchE.text, mins: lunchS.mins };
      var nightSlot = { start: nightS.text, range: nightS.text + '–' + nightE.text, mins: nightS.mins };
      var ordered = lunchSlot.mins <= nightSlot.mins ? [lunchSlot, nightSlot] : [nightSlot, lunchSlot];
      return {
        tz: getTzShortName(now.getTime(), tz),
        lunchRange: lunchSlot.range,
        nightRange: nightSlot.range,
        firstStart: ordered[0].start,
        firstRange: ordered[0].range,
        secondStart: ordered[1].start,
        secondRange: ordered[1].range
      };
    } catch (e) {
      return null;
    }
  }

  function getDynamicEnDalsuOverride(key) {
    var s = getUsDalsuScheduleStrings();
    if (!s) return undefined;
    switch (key) {
      case 'dalsu.bundle_limit_desc':
        return "Claim up to 4 more bundles during Mochi's next hours (" + s.firstStart + ' / ' + s.secondStart + ' ' + s.tz + ')!';
      case 'dalsu.event_ended_desc':
        return 'Waking up again at the next session (' + s.firstStart + ' / ' + s.secondStart + ' ' + s.tz + ').';
      case 'dalsu.intro_note':
        return "Mochi's Tiny Magic & bundle rewards run daily during event hours (" + s.firstRange + ' & ' + s.secondRange + ' ' + s.tz + ').';
      case 'dalsu.schedule_toast_title':
        return 'Mochi Hours · ' + s.firstRange + ' / ' + s.secondRange + ' ' + s.tz + ' (Next in {remain})';
      case 'dalsu.sleep_talk_1':
        return 'Zzz... I wake only during event hours\n' + s.firstRange + ' · ' + s.secondRange + ' ' + s.tz;
      case 'dalsu.sleep_talk_2':
        return 'Mmph... Bundles open on schedule\n' + s.firstRange + ' · ' + s.secondRange + ' ' + s.tz;
      case 'dalsu.sleep_talk_3':
        return 'Snore... So warm beside the campfire\n' + s.firstRange + ' · ' + s.secondRange + ' ' + s.tz;
      case 'dalsu.slot_lunch':
        return 'Event ' + s.lunchRange + ' ' + s.tz;
      case 'dalsu.slot_night':
        return 'Event ' + s.nightRange + ' ' + s.tz;
      default:
        return undefined;
    }
  }

  function t(key, vars, fallback) {
    var actualVars = vars;
    var actualFallback = fallback;
    if (typeof vars === 'string') {
      actualFallback = vars;
      actualVars = null;
    }
    var val = currentLang === 'en' && String(key).indexOf('dalsu.') === 0
      ? getDynamicEnDalsuOverride(key)
      : undefined;
    if (val === undefined) {
      val = resolveKey(dicts[currentLang], key);
    }
    if (val === undefined && currentLang !== 'en') {
      val = resolveKey(dicts.en, key);
    }
    if (val === undefined) {
      val = resolveKey(dicts.ko, key);
    }
    if (val === undefined) {
      val = actualFallback !== undefined ? actualFallback : key;
    }
    if (typeof val === 'string') {
      var out = interpolate(val, actualVars);
      return currentLang === 'ko' ? fixKoreanJosa(out) : out;
    }
    return val;
  }

  function syncLoadedCatalogs(lang) {
    var target = (lang === 'en' || lang === 'ja') ? lang : 'ko';
    if (typeof G.syncCharacterPresetsLocale === 'function') {
      try { G.syncCharacterPresetsLocale(target); } catch (e) {}
    }
    if (typeof G.syncSpeciesDataLocale === 'function') {
      try { G.syncSpeciesDataLocale(target); } catch (e) {}
    }
    if (typeof G.syncWorldDataLocale === 'function') {
      try { G.syncWorldDataLocale(target, window.oceanApp ? window.oceanApp.world : null); } catch (e) {}
    }
  }

  function applyI18n(root) {
    var scope = root || document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return;

    try {
      if (document.documentElement) {
        document.documentElement.lang = currentLang;
      }
      var pageTitle = t('meta.page_title');
      if (typeof pageTitle === 'string' && pageTitle && pageTitle !== 'meta.page_title' && document.title !== pageTitle) {
        document.title = pageTitle;
      }
    } catch (e) {}

    scope.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.textContent = val;
      }
    });

    scope.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-html');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.innerHTML = val;
      }
    });

    scope.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-placeholder');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.setAttribute('placeholder', val);
      }
    });

    scope.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-aria');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.setAttribute('aria-label', val);
      }
    });

    scope.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-title');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.setAttribute('title', val);
      }
    });

    scope.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-alt');
      if (!key) return;
      var val = t(key);
      if (typeof val === 'string' && val !== key) {
        el.setAttribute('alt', val);
      }
    });

    var termsLink = document.getElementById('terms-ext-link');
    if (termsLink) {
      termsLink.setAttribute('href', currentLang === 'en' ? 'terms_en.html' : (currentLang === 'ja' ? 'terms_ja.html' : 'terms.html'));
    }
    var privacyLink = document.getElementById('privacy-ext-link');
    if (privacyLink) {
      privacyLink.setAttribute('href', currentLang === 'en' ? 'privacy_en.html' : (currentLang === 'ja' ? 'privacy_ja.html' : 'privacy.html'));
    }

    var koBtn = document.getElementById('account-lang-ko-btn');
    var enBtn = document.getElementById('account-lang-en-btn');
    var jaBtn = document.getElementById('account-lang-ja-btn');
    if (koBtn) {
      var isKo = currentLang === 'ko';
      koBtn.classList.toggle('active', isKo);
      koBtn.setAttribute('aria-pressed', isKo ? 'true' : 'false');
      koBtn.textContent = (isKo ? '✓ ' : '') + t('account.lang_ko', '한국어');
    }
    if (enBtn) {
      var isEn = currentLang === 'en';
      enBtn.classList.toggle('active', isEn);
      enBtn.setAttribute('aria-pressed', isEn ? 'true' : 'false');
      enBtn.textContent = (isEn ? '✓ ' : '') + t('account.lang_en', 'English');
    }
    if (jaBtn) {
      var isJa = currentLang === 'ja';
      jaBtn.classList.toggle('active', isJa);
      jaBtn.setAttribute('aria-pressed', isJa ? 'true' : 'false');
      jaBtn.textContent = (isJa ? '✓ ' : '') + t('account.lang_ja', '日本語');
    }
  }

  function resolveLocaleVersion() {
    var localeVer = '723';
    try {
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        var scriptEl = document.querySelector('script[src*="js/i18n.js"]') || document.querySelector('script[src*="js/main.js"]');
        if (scriptEl && scriptEl.src) {
          var m = /[?&]v=([^&#]+)/.exec(scriptEl.src);
          if (m && m[1]) localeVer = m[1];
        }
      }
    } catch (e) {}
    return localeVer;
  }

  function ingestLocaleJson(target, json) {
    if (isPlainObject(json)) {
      if (isPlainObject(json._catalogs)) {
        G._localeCatalogs = G._localeCatalogs || { en: {}, ja: {} };
        G._localeCatalogs[target] = json._catalogs;
        delete json._catalogs;
      }
      dicts[target] = json;
      loadedLangs[target] = true;
    }
    return dicts[target];
  }

  function loadLocale(lang) {
    var target = (lang === 'en' || lang === 'ja') ? lang : 'ko';
    if (loadedLangs[target]) {
      return Promise.resolve(dicts[target]);
    }
    if (inflightPromises[target]) {
      return inflightPromises[target];
    }

    var rawFetchPromise = null;
    if (
      typeof window !== 'undefined' &&
      window.__mulseomEarlyLocaleFetch &&
      window.__mulseomEarlyLocaleFetch.lang === target &&
      window.__mulseomEarlyLocaleFetch.promise &&
      typeof window.__mulseomEarlyLocaleFetch.promise.then === 'function'
    ) {
      rawFetchPromise = window.__mulseomEarlyLocaleFetch.promise;
      window.__mulseomEarlyLocaleFetch = null;
    } else {
      try {
        if (window.location && window.location.protocol === 'file:') {
          return Promise.resolve(dicts[target]);
        }
      } catch (e) {}
      if (typeof fetch !== 'function') {
        return Promise.resolve(dicts[target]);
      }
      var localeVer = resolveLocaleVersion();
      rawFetchPromise = fetch('locales/' + target + '.json?v=' + encodeURIComponent(localeVer))
        .then(function (res) {
          if (!res || !res.ok) return null;
          return res.json();
        });
    }

    var p = rawFetchPromise
      .then(function (json) {
        delete inflightPromises[target];
        return ingestLocaleJson(target, json);
      })
      .catch(function () {
        delete inflightPromises[target];
        return dicts[target];
      });

    inflightPromises[target] = p;
    return p;
  }

  function commitLanguageSwitch(next, prevLang) {
    var changed = next !== prevLang;
    currentLang = next;
    window.__mulseomLang = next;
    syncLoadedCatalogs(next);
    applyI18n(document);
    if (window.oceanApp && typeof window.oceanApp.onLanguageChange === 'function') {
      try {
        window.oceanApp.onLanguageChange(next);
      } catch (e) {}
    }
    if (changed) {
      try {
        window.dispatchEvent(new CustomEvent('mulseom:langchange', { detail: { lang: next } }));
      } catch (e) {}
    }
  }

  function setLang(lang, options) {
    var next = (lang === 'en' || lang === 'ja') ? lang : 'ko';
    var opts = options || {};

    if (opts.persist !== false) {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch (e) {}
    }

    if (next === currentLang && loadedLangs[next]) {
      return next;
    }

    var prevLang = currentLang;
    var reqSeq = ++langSwitchSeq;

    if (loadedLangs[next]) {
      commitLanguageSwitch(next, prevLang);
      return next;
    }

    loadLocale(next).then(function () {
      if (reqSeq !== langSwitchSeq) return;
      commitLanguageSwitch(next, prevLang);
    });
    return next;
  }

  function getLang() {
    return currentLang;
  }

  var initialReadyPromise = null;

  function init() {
    var bootSeq = langSwitchSeq;
    initialReadyPromise = loadLocale(currentLang).then(function (dict) {
      if (bootSeq !== langSwitchSeq) return dict;
      syncLoadedCatalogs(currentLang);
      var notifyBootLocaleApplied = function () {
        applyI18n(document);
        if (window.oceanApp && typeof window.oceanApp.onLanguageChange === 'function') {
          try { window.oceanApp.onLanguageChange(currentLang); } catch (e) {}
        }
        try {
          window.dispatchEvent(new CustomEvent('mulseom:langchange', { detail: { lang: currentLang } }));
        } catch (e) {}
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
          if (bootSeq === langSwitchSeq) notifyBootLocaleApplied();
        }, { once: true });
      } else {
        notifyBootLocaleApplied();
      }
      return dict;
    });
    return currentLang;
  }

  function ready() {
    if (!initialReadyPromise) {
      init();
    }
    return initialReadyPromise || Promise.resolve(dicts[currentLang]);
  }

  var I18n = {
    init: init,
    ready: ready,
    getLang: getLang,
    setLang: setLang,
    t: t,
    josa: josa,
    fixKoreanJosa: fixKoreanJosa,
    applyI18n: applyI18n,
    loadLocale: loadLocale,
    detectInitialLang: detectInitialLang
  };

  G.I18n = I18n;
  G.i18n = I18n;
  G.getLang = getLang;
  G.setLang = setLang;
  G.t = t;
  G.josa = josa;
  G.fixKoreanJosa = fixKoreanJosa;
  G.applyI18n = applyI18n;

  init();
})();
