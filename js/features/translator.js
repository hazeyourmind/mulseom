// [v598] 물섬 조개편지 · 해변 방명록 · 실시간 바다 대화창 공용 번역 매니저
// - 스마트 외국어 문자셋 자동 감지 (현재 설정 언어와 동일한 문자셋이면 버튼 미노출)
// - 4단 캐싱 (상용구 0ms 사전 -> 클라이언트 메모리 & localStorage -> 워커 인메모리 -> D1 영구 공유 캐시)
// - 동일 문장 동시 요청 병합(in-flight deduplication) 및 일일 무료 한도 안전 처리
(function () {
  window.Game = window.Game || {};

  const STORAGE_KEY = 'mulseom_trans_cache_v1';
  const MAX_CLIENT_CACHE = 250;

  const FALLBACK_BY_LANG = {
    ko: {
      btn: '번역 보기',
      short: '번역',
      hide: '번역 접기',
      loading: '번역 중...',
      failed: '번역을 불러오지 못했어요',
      daily_limit: '오늘의 무료 번역 한도가 모두 소진되었어요'
    },
    en: {
      btn: 'Translate',
      short: 'Translate',
      hide: 'Hide translation',
      loading: 'Translating...',
      failed: 'Could not translate right now',
      daily_limit: "Today's free translation limit has been reached"
    },
    ja: {
      btn: '翻訳を見る',
      short: '翻訳',
      hide: '翻訳を閉じる',
      loading: '翻訳中...',
      failed: '翻訳を読み込めませんでした',
      daily_limit: '本日の無料翻訳の上限に達しました'
    }
  };

  const PRESET_GROUPS = [
    {
      ko: '해변이 너무 예뻐요! 쉬었다 가요',
      en: 'Your beach is lovely! Resting by the waves',
      ja: 'とても素敵なビーチですね！ゆっくり休んでいきます'
    },
    {
      ko: '물고기가 정말 귀엽고 사랑스러워요',
      en: 'Your fish are so cute and adorable!',
      ja: 'お魚がとっても可愛くて癒やされます'
    },
    {
      ko: '물고기 예뻐하고 응원 남기고 가요',
      en: 'Stopped by to cheer on you and your fish!',
      ja: 'お魚をなでて応援を残していきますね'
    },
    {
      ko: '우리 서로 해변 자주 놀러 와요',
      en: "Let's visit each other's beaches often!",
      ja: 'またお互いのビーチに遊びに行きましょう'
    },
    {
      ko: '오늘도 잔잔하고 따뜻한 하루 보내세요.',
      en: 'Wishing you a calm and warm day by the sea.',
      ja: '今日も穏やかであたたかい一日になりますように。'
    }
  ];

  const TRANS_SVG =
    '<svg class="mulseom-trans-svg" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"/>' +
    '<path d="M3.6 9h16.8M3.6 15h16.8"/>' +
    '<path d="M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18z"/>' +
    '</svg>';

  const _clientMemCache = new Map();
  const _inflightMap = new Map();
  let _storageLoaded = false;

  function ensureStorageCacheLoaded() {
    if (_storageLoaded) return;
    _storageLoaded = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const entries = JSON.parse(raw);
      if (Array.isArray(entries)) {
        for (let i = 0; i < entries.length; i++) {
          const item = entries[i];
          if (Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'string' && item[0] && item[1]) {
            _clientMemCache.set(item[0], item[1]);
          }
        }
      }
    } catch (e) {}
  }

  function persistClientCache(cacheKey, translatedText) {
    if (!cacheKey || !translatedText) return;
    ensureStorageCacheLoaded();
    if (_clientMemCache.has(cacheKey)) {
      _clientMemCache.delete(cacheKey);
    }
    _clientMemCache.set(cacheKey, translatedText);
    while (_clientMemCache.size > MAX_CLIENT_CACHE) {
      const oldest = _clientMemCache.keys().next().value;
      if (!oldest) break;
      _clientMemCache.delete(oldest);
    }
    try {
      const serialized = JSON.stringify(Array.from(_clientMemCache.entries()));
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch (e) {}
  }

  function getAppInstance() {
    if (typeof window === 'undefined') return null;
    return window.oceanApp || window.game || null;
  }

  function getLang() {
    let l = 'ko';
    try {
      if (typeof mulseomLang === 'function') {
        l = mulseomLang();
      } else if (window.Game && typeof window.Game.getLang === 'function') {
        l = window.Game.getLang();
      } else if (typeof window !== 'undefined' && window.__mulseomLang) {
        l = window.__mulseomLang;
      }
    } catch (e) {}
    return (l === 'en' || l === 'ja') ? l : 'ko';
  }

  function label(key, langOverride) {
    const lang = (langOverride === 'en' || langOverride === 'ja' || langOverride === 'ko') ? langOverride : getLang();
    const fbTable = FALLBACK_BY_LANG[lang] || FALLBACK_BY_LANG.ko;
    const fb = fbTable[key] || FALLBACK_BY_LANG.ko[key] || key;
    try {
      if (typeof mulseomT === 'function') {
        const val = mulseomT('translate.' + key, null, fb);
        if (val && val !== 'translate.' + key) return val;
      } else if (window.Game && typeof window.Game.t === 'function') {
        const val = window.Game.t('translate.' + key, null, fb);
        if (val && val !== 'translate.' + key) return val;
      }
    } catch (e) {}
    return fb;
  }

  function normalizeSourceText(text) {
    return Array.from(
      String(text || '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    ).slice(0, 160).join('');
  }

  function shouldOffer(text, targetLang = getLang()) {
    const s = normalizeSourceText(text);
    if (!s) return false;
    const tLang = (targetLang === 'en' || targetLang === 'ja') ? targetLang : 'ko';

    const hasHangul = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(s);
    const hasKana = /[ぁ-んァ-ヶー]/.test(s);
    const hasHanja = /[\u4E00-\u9FFF]/.test(s);
    const hasLatin = /[A-Za-z]{2,}/.test(s);

    if (!hasHangul && !hasKana && !hasHanja && !hasLatin) {
      return false;
    }

    if (tLang === 'ko') {
      if (hasKana || hasHanja) return true;
      if (!hasHangul && hasLatin) return true;
      return false;
    }
    if (tLang === 'ja') {
      if (hasHangul) return true;
      if (!hasKana && !hasHanja && hasLatin) return true;
      return false;
    }
    if (tLang === 'en') {
      if (hasHangul || hasKana || hasHanja) return true;
      return false;
    }
    return false;
  }

  function lookupPresetGroup(norm, targetLang) {
    if (!norm) return '';
    const stripPunct = str => String(str || '').replace(/[.!~。！～\s]+$/g, '').trim();
    const normStripped = stripPunct(norm);
    for (let i = 0; i < PRESET_GROUPS.length; i++) {
      const g = PRESET_GROUPS[i];
      if (
        g.ko === norm || g.en === norm || g.ja === norm ||
        stripPunct(g.ko) === normStripped ||
        stripPunct(g.en) === normStripped ||
        stripPunct(g.ja) === normStripped
      ) {
        return g[targetLang] || '';
      }
    }
    return '';
  }

  function resolveApiBase() {
    const app = getAppInstance();
    if (app && typeof app._getShellApiBase === 'function') {
      try {
        const b = app._getShellApiBase();
        if (b) return b;
      } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.location) {
      const h = String(window.location.hostname || '');
      if (/^dev\.[a-z0-9-]+\.pages\.dev$/i.test(h) || h === 'localhost' || h === '127.0.0.1' || h === '[::1]') {
        return 'https://mulseom-realtime-dev.hazeyourmind.workers.dev';
      }
    }
    return 'https://mulseom-realtime.hazeyourmind.workers.dev';
  }

  function resolveApiHeaders() {
    const app = getAppInstance();
    if (app && typeof app._buildShellApiHeaders === 'function') {
      try {
        return app._buildShellApiHeaders(true);
      } catch (e) {}
    }
    return { 'Content-Type': 'application/json' };
  }

  function showFailureToast(errorCode) {
    const msgKey = errorCode === 'daily_limit' ? 'daily_limit' : 'failed';
    const app = getAppInstance();
    if (app && typeof app.showToast === 'function') {
      app.showToast('', label(msgKey), '');
    }
  }

  async function translate(text, targetLang = getLang()) {
    const tLang = (targetLang === 'en' || targetLang === 'ja') ? targetLang : 'ko';
    const norm = normalizeSourceText(text);
    if (!norm) {
      return { ok: false, error: 'failed' };
    }

    // ① 상용구 0ms 즉시 사전
    const presetHit = lookupPresetGroup(norm, tLang);
    if (presetHit) {
      return { ok: true, text: presetHit, cached: 'preset' };
    }

    // ② 클라이언트 메모리 & localStorage 캐시
    ensureStorageCacheLoaded();
    const cacheKey = `${tLang}|${norm}`;
    const localHit = _clientMemCache.get(cacheKey);
    if (localHit) {
      persistClientCache(cacheKey, localHit);
      return { ok: true, text: localHit, cached: 'local' };
    }

    // ③ 동일 문장 동시 요청 병합
    if (_inflightMap.has(cacheKey)) {
      return _inflightMap.get(cacheKey);
    }

    // ④ 백엔드 API 호출 (워커 메모리 -> D1 영구 공유 캐시 -> 일일 250회 무료 한도 내 AI)
    const reqPromise = (async () => {
      try {
        const base = resolveApiBase();
        const res = await fetch(`${base}/api/translate`, {
          method: 'POST',
          headers: resolveApiHeaders(),
          body: JSON.stringify({ text: norm, targetLang: tLang })
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.ok && data.translatedText) {
          const clean = String(data.translatedText).trim();
          if (clean) {
            persistClientCache(cacheKey, clean);
            return { ok: true, text: clean, cached: data.cached || false };
          }
        }
        if (data && data.error === 'daily_free_limit_reached') {
          return { ok: false, error: 'daily_limit' };
        }
        return { ok: false, error: 'failed' };
      } catch (e) {
        return { ok: false, error: 'failed' };
      } finally {
        _inflightMap.delete(cacheKey);
      }
    })();

    _inflightMap.set(cacheKey, reqPromise);
    return reqPromise;
  }

  const Translator = {
    _currentShellSourceText: '',
    _shellExpanded: false,
    _shellReqSeq: 0,

    getLang,
    label,
    shouldOffer,
    translate,

    bindShellReadModal(rawMessage) {
      this._currentShellSourceText = String(rawMessage || '');
      this._shellExpanded = false;
      this._shellReqSeq += 1;

      const wrapEl = document.getElementById('shell-translate-wrap');
      const btnEl = document.getElementById('shell-translate-btn');
      const labelEl = document.getElementById('shell-translate-label');
      const boxEl = document.getElementById('shell-translated-box');
      if (!wrapEl || !btnEl || !labelEl || !boxEl) return;

      boxEl.textContent = '';
      boxEl.classList.add('hidden');
      btnEl.disabled = false;

      if (!shouldOffer(this._currentShellSourceText)) {
        wrapEl.classList.add('hidden');
        return;
      }

      labelEl.textContent = label('btn');
      wrapEl.classList.remove('hidden');

      if (!btnEl._bound) {
        btnEl._bound = true;
        btnEl.addEventListener('click', async e => {
          e.stopPropagation();
          const curSource = this._currentShellSourceText;
          if (!curSource) return;

          const curBox = document.getElementById('shell-translated-box');
          const curLabel = document.getElementById('shell-translate-label');
          if (!curBox || !curLabel) return;

          if (this._shellExpanded) {
            this._shellExpanded = false;
            curBox.classList.add('hidden');
            curLabel.textContent = label('btn');
            return;
          }

          const mySeq = ++this._shellReqSeq;
          btnEl.disabled = true;
          curLabel.textContent = label('loading');

          const res = await translate(curSource);
          if (mySeq !== this._shellReqSeq) return;
          btnEl.disabled = false;

          if (res && res.ok && res.text) {
            this._shellExpanded = true;
            curBox.textContent = res.text;
            curBox.classList.remove('hidden');
            curLabel.textContent = label('hide');
          } else {
            this._shellExpanded = false;
            curBox.classList.add('hidden');
            curLabel.textContent = label('btn');
            showFailureToast(res && res.error);
          }
        });
      }
    },

    createCardTranslateBlock(rawMessage) {
      const sourceText = String(rawMessage || '');
      if (!shouldOffer(sourceText)) {
        return null;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card-trans-btn title-font';
      btn.innerHTML = `${TRANS_SVG}<span class="card-trans-label"></span>`;
      const labelSpan = btn.querySelector('.card-trans-label');
      if (labelSpan) labelSpan.textContent = label('btn');

      const box = document.createElement('div');
      box.className = 'card-trans-box hidden';

      let expanded = false;
      let reqSeq = 0;

      btn.addEventListener('click', async e => {
        e.stopPropagation();
        if (expanded) {
          expanded = false;
          box.classList.add('hidden');
          if (labelSpan) labelSpan.textContent = label('btn');
          return;
        }

        const mySeq = ++reqSeq;
        btn.disabled = true;
        if (labelSpan) labelSpan.textContent = label('loading');

        const res = await translate(sourceText);
        if (mySeq !== reqSeq) return;
        btn.disabled = false;

        if (res && res.ok && res.text) {
          expanded = true;
          box.textContent = res.text;
          box.classList.remove('hidden');
          if (labelSpan) labelSpan.textContent = label('hide');
        } else {
          expanded = false;
          box.classList.add('hidden');
          if (labelSpan) labelSpan.textContent = label('btn');
          showFailureToast(res && res.error);
        }
      });

      return { btn, box };
    },

    attachChatLineTranslate(lineEl, textSpanEl, rawMessage, onToggleScroll) {
      if (!lineEl) return;
      const sourceText = String(rawMessage || '');
      lineEl._rawChatText = sourceText;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'live-chat-trans-btn title-font';
      btn.innerHTML = `${TRANS_SVG}<span class="live-chat-trans-label"></span>`;
      const labelSpan = btn.querySelector('.live-chat-trans-label');
      if (labelSpan) labelSpan.textContent = label('short');

      const sub = document.createElement('div');
      sub.className = 'live-chat-trans-sub hidden';

      if (!shouldOffer(sourceText)) {
        btn.classList.add('hidden');
      }

      const stopAll = e => {
        e.stopPropagation();
      };
      ['pointerdown', 'mousedown', 'touchstart'].forEach(evtName => {
        btn.addEventListener(evtName, stopAll);
        sub.addEventListener(evtName, stopAll);
      });
      sub.addEventListener('click', stopAll);

      let expanded = false;
      let reqSeq = 0;

      lineEl._syncChatTranslateLang = () => {
        reqSeq += 1;
        expanded = false;
        btn.disabled = false;
        sub.textContent = '';
        sub.classList.add('hidden');
        if (labelSpan) labelSpan.textContent = label('short');
        if (shouldOffer(lineEl._rawChatText)) {
          btn.classList.remove('hidden');
        } else {
          btn.classList.add('hidden');
        }
      };

      btn.addEventListener('click', async e => {
        e.stopPropagation();
        if (expanded) {
          expanded = false;
          sub.classList.add('hidden');
          if (labelSpan) labelSpan.textContent = label('short');
          return;
        }

        const mySeq = ++reqSeq;
        btn.disabled = true;
        if (labelSpan) labelSpan.textContent = label('loading');

        const res = await translate(lineEl._rawChatText);
        if (mySeq !== reqSeq) return;
        btn.disabled = false;

        if (res && res.ok && res.text) {
          expanded = true;
          sub.textContent = res.text;
          sub.classList.remove('hidden');
          if (labelSpan) labelSpan.textContent = label('hide');
          if (typeof onToggleScroll === 'function') {
            try {
              onToggleScroll();
            } catch (err) {}
          }
        } else {
          expanded = false;
          sub.classList.add('hidden');
          if (labelSpan) labelSpan.textContent = label('short');
          showFailureToast(res && res.error);
        }
      });

      lineEl.appendChild(btn);
      lineEl.appendChild(sub);
    }
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('mulseom:langchange', () => {
      try {
        const shellModal = document.getElementById('shell-read-modal');
        if (shellModal && !shellModal.classList.contains('hidden') && Translator._currentShellSourceText) {
          Translator.bindShellReadModal(Translator._currentShellSourceText);
        }
        const chatWrap = document.getElementById('live-chat-messages');
        if (chatWrap) {
          const peerLines = chatWrap.querySelectorAll('.live-chat-line.is-peer');
          peerLines.forEach(line => {
            if (typeof line._syncChatTranslateLang === 'function') {
              line._syncChatTranslateLang();
            }
          });
        }
      } catch (e) {}
    });
  }

  window.Game.Translator = Translator;
})();
