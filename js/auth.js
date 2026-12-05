/*
 * 물섬(MULSEOM) 간편 소셜 로그인 클라이언트 (카카오 · 구글 · 네이버)
 * ---------------------------------------------------------------------------
 * - 로그인하지 않은 방문자: 아무것도 저장하지 않음 (새로고침 시 초기화)
 * - 소셜 로그인 유저: 게임 기록을 서버(클라우드)에 저장 → 다른 기기에서도 이어하기
 * - 이 브라우저에는 로그인 상태를 증명하는 '세션 토큰' 하나만 보관 (게임 기록은 보관하지 않음)
 */
(function () {
  'use strict';

  var G = (window.Game = window.Game || {});
  var TOKEN_KEY = 'mulseom_session_v1';
  var NICK_CACHE_KEY = 'mulseom_auth_nick_v1';
  var CARRY_KEY = 'mulseom_guest_carry_v1';
  var REAUTH_KEY = 'mulseom_reauth_v1';
  var PENDING_INVITE_KEY = 'mulseom_pending_invite_v1';
  var INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  function normalizeInviteCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  }

  function readPendingInviteFromStorage() {
    try {
      var raw = localStorage.getItem(PENDING_INVITE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        localStorage.removeItem(PENDING_INVITE_KEY);
        return null;
      }
      var code = normalizeInviteCode(parsed.code);
      var savedAt = Number(parsed.savedAt) || 0;
      if (code.length < 4 || !savedAt || Date.now() - savedAt > INVITE_TTL_MS) {
        localStorage.removeItem(PENDING_INVITE_KEY);
        return null;
      }
      return {
        code: code,
        source: String(parsed.source || 'link').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'link',
        savedAt: savedAt
      };
    } catch (e) {
      return null;
    }
  }

  function clearPendingInviteStorage() {
    try {
      localStorage.removeItem(PENDING_INVITE_KEY);
    } catch (e) {}
  }

  function capturePendingInviteFromUrl() {
    try {
      var sp = new URLSearchParams(window.location.search || '');
      var rawInv = sp.get('inv');
      if (rawInv) {
        var cleanCode = normalizeInviteCode(rawInv);
        if (cleanCode.length >= 4) {
          var source = 'link';
          if (sp.get('beach')) source = 'beach';
          else if (sp.get('upa') || sp.get('fortune')) source = 'upa';
          else if (sp.get('shell') || sp.get('letter')) source = 'shell';
          else if (sp.get('ref')) {
            source = String(sp.get('ref') || 'link').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'link';
          }
          try {
            localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({
              code: cleanCode,
              source: source,
              savedAt: Date.now()
            }));
          } catch (e) {}
        }
        sp.delete('inv');
        var nextSearch = sp.toString();
        var nextUrl = window.location.pathname + (nextSearch ? '?' + nextSearch : '') + (window.location.hash || '');
        if (window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState(null, '', nextUrl);
        }
      } else {
        readPendingInviteFromStorage();
      }
    } catch (e) {}
  }

  function t(key, vars, fallback) {
    if (typeof G.t === 'function') return G.t(key, vars, fallback);
    return typeof vars === 'string' ? vars : (fallback || key);
  }

  var PROVIDER_LABELS = {
    kakao: '카카오',
    google: 'Google',
    naver: '네이버'
  };

  function getProviderLabel(provider) {
    var key = String(provider || '').toLowerCase();
    if (key === 'kakao' || key === 'naver' || key === 'google') {
      return t('auth.provider_' + key, PROVIDER_LABELS[key]);
    }
    return t('auth.provider_social', '소셜');
  }

  function parseTokenPayload(tok) {
    try {
      if (!tok || tok.indexOf('.') < 0) return null;
      var body = tok.split('.')[0];
      var pad = body.length % 4 === 0 ? '' : '='.repeat(4 - (body.length % 4));
      var jsonStr = atob(body.replace(/-/g, '+').replace(/_/g, '/') + pad);
      return JSON.parse(jsonStr);
    } catch (e) {
      return null;
    }
  }

  function apiBase() {
    var cfg = G.ENV_CONFIG || {};
    return String(cfg.authApiBase || '').replace(/\/+$/, '');
  }

  function readToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function writeToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) {
      // 저장소 제한 환경 무시
    }
  }

  function writeCachedNickname(nick) {
    try {
      var clean = String(nick || '').trim().slice(0, 12);
      if (clean) localStorage.setItem(NICK_CACHE_KEY, clean);
      else localStorage.removeItem(NICK_CACHE_KEY);
    } catch (e) {}
  }

  function readCachedNickname() {
    try {
      return String(localStorage.getItem(NICK_CACHE_KEY) || '').trim().slice(0, 12);
    } catch (e) {
      return '';
    }
  }

  function readAnonymousId() {
    if (typeof G.getAnonymousId === 'function') {
      return G.getAnonymousId();
    }
    try {
      var saved = localStorage.getItem('mulseom_anon_id_v1') || '';
      saved = String(saved).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      if (saved && saved.length >= 8) return saved;
      var randPart =
        window.crypto && typeof window.crypto.randomUUID === 'function'
          ? window.crypto.randomUUID().replace(/-/g, '')
          : String(Math.random()).slice(2, 12) + String(Date.now());
      saved = ('anon_' + randPart).slice(0, 40);
      localStorage.setItem('mulseom_anon_id_v1', saved);
      return saved;
    } catch (e) {
      return '';
    }
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () {
        reject(new Error('timeout'));
      }, ms);
      promise.then(
        function (v) {
          clearTimeout(t);
          resolve(v);
        },
        function (e) {
          clearTimeout(t);
          reject(e);
        }
      );
    });
  }

  var AUTH_ERROR_TEXT = {
    not_configured: '아직 준비 중인 로그인 방식이에요',
    cancelled: '로그인을 취소했어요',
    no_code: '로그인이 완료되지 않았어요. 다시 시도해 주세요',
    login_failed: '로그인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요'
  };

  function getAuthErrorText(errCode) {
    var code = AUTH_ERROR_TEXT[errCode] ? errCode : 'login_failed';
    return t('auth.err_' + code, AUTH_ERROR_TEXT[code]);
  }

  var CloudAuth = {
    enabled: false,
    token: '',
    user: null,
    profile: null,
    grant: null,
    inviteCode: '',
    lastSignupInviteResult: null,
    bootError: '',
    providers: { kakao: true, google: true, naver: true },
    _saveTimer: null,
    _pendingProfile: null,
    _saving: false,
    _serverProfileLoaded: false,

    readPendingInvite: function () {
      return readPendingInviteFromStorage();
    },

    clearPendingInvite: function () {
      clearPendingInviteStorage();
    },

    isEnabled: function () {
      var f = G.FEATURES || {};
      return Boolean(f.socialLogin && apiBase());
    },

    // 소셜 로그인 후 돌아온 주소(#ms_session=... / #ms_signup=... / #ms_auth_error=...)에서 결과를 읽고 주소창을 깨끗하게 정리
    _consumeRedirectFragment: function () {
      var hash = String(window.location.hash || '');
      if (hash.indexOf('ms_session=') < 0 && hash.indexOf('ms_signup=') < 0 && hash.indexOf('ms_auth_error=') < 0) return;
      var params = new URLSearchParams(hash.replace(/^#/, ''));
      var tok = params.get('ms_session');
      var signupTok = params.get('ms_signup');
      var err = params.get('ms_auth_error');
      if (tok) {
        writeToken(tok);
        try { localStorage.removeItem(REAUTH_KEY); } catch (e) {}
      }
      if (signupTok) {
        this._pendingSignupToken = signupTok;
      }
      if (err) {
        this.bootError = getAuthErrorText(err);
      }
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (e) {
        window.location.hash = '';
      }
    },

    // 게임 시작 전에 로그인 상태와 저장된 기록을 미리 불러옴 (비로그인 방문자는 0ms 즉시 시작!)
    boot: function (timeoutMs) {
      var self = this;
      capturePendingInviteFromUrl();
      this.enabled = this.isEnabled();
      if (!this.enabled) return Promise.resolve(null);
      this._consumeRedirectFragment();
      this.token = readToken();

      // 제공자 목록은 백그라운드에서 비동기로 갱신 (부팅 차단 안 함)
      fetch(apiBase() + '/auth/providers', { cache: 'no-store' })
        .then(function (r) {
          return r.json();
        })
        .then(function (j) {
          if (j && j.providers) {
            self.providers = j.providers;
            if (window.oceanApp && typeof window.oceanApp._syncSocialLoginButtonsUI === 'function') {
              try {
                window.oceanApp._syncSocialLoginButtonsUI();
              } catch (e) {}
            }
          }
        })
        .catch(function () {});

      // 비로그인 방문자(!self.token & !this._pendingSignupToken)는 네트워크 응답을 기다리지 않고 0ms 즉시 부팅!
      if (!this.token && !this._pendingSignupToken) {
        return Promise.resolve(null);
      }

      // 탈퇴한 계정이거나 미가입 소셜 계정인 경우: 인앱 브라우저에서도 차단되지 않는 커스텀 모달로 회원가입 여부 확인
      function askSignupConfirm(providerLabel) {
        window.__mulseomWaitingSignupConfirm = true;
        return new Promise(function (resolve) {
          function openConfirmModal() {
            var modal = document.getElementById('mulseom-signup-confirm-modal');
            var titleEl = document.getElementById('ms-signup-modal-title');
            var descEl = document.getElementById('ms-signup-modal-desc');
            var okBtn = document.getElementById('ms-signup-confirm-ok');
            var cancelBtn = document.getElementById('ms-signup-confirm-cancel');
            if (!modal || !okBtn || !cancelBtn) {
              window.__mulseomWaitingSignupConfirm = false;
              resolve(true);
              return;
            }
            if (titleEl) {
              titleEl.textContent = t(
                'auth.signup_modal_title',
                { provider: providerLabel },
                '[' + providerLabel + '] 물섬을 새로 시작할까요?'
              );
            }
            if (descEl) {
              var baseDesc = t(
                'auth.signup_modal_desc',
                '아직 가입되지 않은 계정이에요. 가입하면 캐릭터·해변·물고기가 안전하게 저장되고 별모래 +30 환영 선물을 드려요!'
              );
              var pendingInviteForDesc = readPendingInviteFromStorage();
              if (pendingInviteForDesc && pendingInviteForDesc.code) {
                descEl.textContent = baseDesc + t(
                  'auth.signup_modal_invite_bonus',
                  ' (+ 친구 초대 환영 별모래 +30 & 자동 바다 친구 연결!)'
                );
              } else {
                descEl.textContent = baseDesc;
              }
            }
            okBtn.textContent = t('auth.signup_modal_ok', '가입하고 시작하기');
            cancelBtn.textContent = t('auth.signup_modal_cancel', '방문자로 둘러보기');

            var settled = false;
            function finish(accepted) {
              if (settled) return;
              settled = true;
              okBtn.removeEventListener('click', onOk);
              cancelBtn.removeEventListener('click', onCancel);
              modal.removeEventListener('click', onBackdrop);
              modal.classList.add('hidden');
              window.__mulseomWaitingSignupConfirm = false;
              resolve(Boolean(accepted));
            }
            function onOk() { finish(true); }
            function onCancel() { finish(false); }
            function onBackdrop(e) {
              if (e && e.target === modal) finish(false);
            }

            okBtn.addEventListener('click', onOk);
            cancelBtn.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
            modal.classList.remove('hidden');
          }

          if (document.getElementById('mulseom-signup-confirm-modal') || document.readyState !== 'loading') {
            openConfirmModal();
          } else {
            document.addEventListener('DOMContentLoaded', openConfirmModal, { once: true });
          }
        });
      }

      var signupStep = Promise.resolve();
      if (this._pendingSignupToken) {
        var sTok = this._pendingSignupToken;
        this._pendingSignupToken = '';
        var sPayload = parseTokenPayload(sTok);
        var pLabel = getProviderLabel(sPayload && sPayload.p);
        signupStep = askSignupConfirm(pLabel).then(function (wantSignup) {
          if (wantSignup) {
            var signupHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sTok };
            var anonForSignup = readAnonymousId();
            if (anonForSignup) signupHeaders['X-Anonymous-Id'] = anonForSignup;
            var pendingInvite = readPendingInviteFromStorage();
            var signupBody = pendingInvite && pendingInvite.code
              ? JSON.stringify({ inviteCode: pendingInvite.code, inviteSource: pendingInvite.source || 'link' })
              : '{}';
            return fetch(apiBase() + '/api/auth/signup', {
              method: 'POST',
              headers: signupHeaders,
              body: signupBody
            })
              .then(function (r) { return r.ok ? r.json() : null; })
              .then(function (j) {
                if (j && j.ok && j.token) {
                  writeToken(j.token);
                  self.token = j.token;
                  self.lastSignupInviteResult = j.inviteResult || null;
                  clearPendingInviteStorage();
                  try { localStorage.removeItem(REAUTH_KEY); } catch (e) {}
                } else {
                  self.bootError = getAuthErrorText('login_failed');
                }
              })
              .catch(function () {
                self.bootError = getAuthErrorText('login_failed');
              });
          }
          try { sessionStorage.removeItem(CARRY_KEY); } catch (e) {}
          try { localStorage.removeItem(CARRY_KEY); } catch (e) {}
          writeToken('');
          writeCachedNickname('');
          self.token = '';
          self.bootError = t('auth.signup_cancelled', '회원가입을 진행하지 않아 방문자 모드로 시작해요');
          fetch(apiBase() + '/api/auth/signup/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sTok },
            body: '{}'
          }).catch(function () {});
        });
      }

      return signupStep.then(function () {
        if (!self.token) {
          return null;
        }

        function fetchMeOnce() {
          var meHeaders = { Authorization: 'Bearer ' + self.token };
          var anonForMe = readAnonymousId();
          if (anonForMe) meHeaders['X-Anonymous-Id'] = anonForMe;
          return withTimeout(
            fetch(apiBase() + '/api/me', {
              headers: meHeaders,
              cache: 'no-store'
            }),
            5000
          ).then(function (r) {
            if (r.status === 401) {
              self.forceLocalLogout();
              if (window.oceanApp && typeof window.oceanApp.handleForceLogoutByOtherDevice === 'function') {
                try { window.oceanApp.handleForceLogoutByOtherDevice(); } catch (e) {}
              }
              return null;
            }
            return r.ok ? r.json() : null;
          });
        }

        function isDefaultStarterDecors(decors) {
          if (!Array.isArray(decors) || decors.length === 0) return true;
          if (decors.length !== 3) return false;
          var kinds = decors.map(function (d) {
            return Array.isArray(d) ? d[0] : (d && (d.type || d.kindId || d.id));
          });
          return (
            kinds.indexOf('parasol') >= 0 &&
            kinds.indexOf('beach_chair') >= 0 &&
            kinds.indexOf('linen_towel') >= 0
          );
        }

        function applyGuestCarryToLoadedUser() {
          // 1) 신규 가입 계정(!self.profile): 방문자 시절 꾸민 개인 해변·캐릭터 외형·별명·물고기·도감을 그대로 계정에 승계
          if (!self.profile) {
            var carry = self._takeGuestCarry();
            if (carry) {
              carry.hasCreatedCharacter = true;
              if (!carry.config || typeof carry.config !== 'object') {
                carry.config = {};
              }
              if (carry.config.name && self.user && !self.user.nickname) {
                self.user.nickname = String(carry.config.name).trim();
                writeCachedNickname(self.user.nickname);
              } else if (self.user && self.user.nickname) {
                carry.config.name = self.user.nickname;
                writeCachedNickname(self.user.nickname);
              }
              if (
                (!Array.isArray(carry.sanctuaryDecors) || carry.sanctuaryDecors.length === 0) &&
                !carry.sanctuaryExplicitlyCleared
              ) {
                carry.sanctuaryDecors = [
                  ['parasol', -0.9, -0.8, 0.25],
                  ['beach_chair', 0.42, -0.42, -0.12],
                  ['linen_towel', -2.92, 1.3, 0.22]
                ];
              }
              if (Array.isArray(carry.myCustomFishes) && carry.myCustomFishes.length > 0) {
                var lastNewFish = carry.myCustomFishes[carry.myCustomFishes.length - 1];
                if (lastNewFish && lastNewFish.name) {
                  self.inheritedFishName = lastNewFish.name;
                }
              }
              self.profile = carry;
              self.scheduleSave(self.profile);
              self.flush(true);
            }
          } else {
            // 2) 기존 회원 계정(self.profile 존재): 서버에 저장된 캐릭터 옷(self.profile.config)과 별명은 보존하되,
            //    방문자 상태에서 키우던 물고기·새로 꾸민 개인 해변(기존 해변이 비어 있거나 기본 상태일 때)·해금 아이템·도감 진행도를 안전하게 병합!
            var existingCarry = self._takeGuestCarry();
            if (existingCarry && typeof existingCarry === 'object') {
              var changedProfile = false;

              // 2-1) 개인 해변 가구 배치: 기존 계정에 저장된 가구가 없거나 기본 스타터(3종) 그대로인데, 방문자 때 해변을 새로 꾸몄다면 승계
              if (
                Array.isArray(existingCarry.sanctuaryDecors) &&
                existingCarry.sanctuaryDecors.length > 0
              ) {
                var curDecors = Array.isArray(self.profile.sanctuaryDecors) ? self.profile.sanctuaryDecors : [];
                if (
                  curDecors.length === 0 ||
                  (isDefaultStarterDecors(curDecors) && !isDefaultStarterDecors(existingCarry.sanctuaryDecors))
                ) {
                  self.profile.sanctuaryDecors = existingCarry.sanctuaryDecors;
                  changedProfile = true;
                }
              } else if (
                (!Array.isArray(self.profile.sanctuaryDecors) || self.profile.sanctuaryDecors.length === 0) &&
                !self.profile.sanctuaryExplicitlyCleared
              ) {
                self.profile.sanctuaryDecors = [
                  ['parasol', -0.9, -0.8, 0.25],
                  ['beach_chair', 0.42, -0.42, -0.12],
                  ['linen_towel', -2.92, 1.3, 0.22]
                ];
                changedProfile = true;
              }

              // 2-2) 개인 해변 레벨 보존
              var carryLv = Number(existingCarry.sanctuaryLevel) || 1;
              var curLv = Number(self.profile.sanctuaryLevel) || 1;
              if (carryLv > curLv) {
                self.profile.sanctuaryLevel = Math.min(5, Math.floor(carryLv));
                changedProfile = true;
              }

              // 2-3) 방문자 때 해금한 가구·의상·물고기 꾸미기 아이템 병합
              if (Array.isArray(existingCarry.unlockedCraftIds) && existingCarry.unlockedCraftIds.length > 0) {
                if (!Array.isArray(self.profile.unlockedCraftIds)) self.profile.unlockedCraftIds = [];
                for (var ci = 0; ci < existingCarry.unlockedCraftIds.length; ci++) {
                  var cid = existingCarry.unlockedCraftIds[ci];
                  if (typeof cid === 'string' && self.profile.unlockedCraftIds.indexOf(cid) < 0) {
                    self.profile.unlockedCraftIds.push(cid);
                    changedProfile = true;
                  }
                }
              }
              if (Array.isArray(existingCarry.unlockedFishItems) && existingCarry.unlockedFishItems.length > 0) {
                if (!Array.isArray(self.profile.unlockedFishItems)) self.profile.unlockedFishItems = [];
                for (var ufi = 0; ufi < existingCarry.unlockedFishItems.length; ufi++) {
                  var ufid = existingCarry.unlockedFishItems[ufi];
                  if (typeof ufid === 'string' && self.profile.unlockedFishItems.indexOf(ufid) < 0) {
                    self.profile.unlockedFishItems.push(ufid);
                    changedProfile = true;
                  }
                }
              }

              // 2-4) 방문자 때 발견한 해양생물 도감·친밀도·명소 병합
              if (existingCarry.discoveredCounts && typeof existingCarry.discoveredCounts === 'object') {
                if (!self.profile.discoveredCounts || typeof self.profile.discoveredCounts !== 'object') {
                  self.profile.discoveredCounts = {};
                }
                Object.keys(existingCarry.discoveredCounts).forEach(function (k) {
                  var gv = Number(existingCarry.discoveredCounts[k]) || 0;
                  var ev = Number(self.profile.discoveredCounts[k]) || 0;
                  if (gv > ev) {
                    self.profile.discoveredCounts[k] = gv;
                    changedProfile = true;
                  }
                });
              }
              if (existingCarry.affinityMap && typeof existingCarry.affinityMap === 'object') {
                if (!self.profile.affinityMap || typeof self.profile.affinityMap !== 'object') {
                  self.profile.affinityMap = {};
                }
                Object.keys(existingCarry.affinityMap).forEach(function (k) {
                  var gv = Number(existingCarry.affinityMap[k]) || 0;
                  var ev = Number(self.profile.affinityMap[k]) || 0;
                  if (gv > ev) {
                    self.profile.affinityMap[k] = gv;
                    changedProfile = true;
                  }
                });
              }
              if (existingCarry.metMap && typeof existingCarry.metMap === 'object') {
                if (!self.profile.metMap || typeof self.profile.metMap !== 'object') {
                  self.profile.metMap = {};
                }
                Object.keys(existingCarry.metMap).forEach(function (k) {
                  if (existingCarry.metMap[k] && !self.profile.metMap[k]) {
                    self.profile.metMap[k] = true;
                    changedProfile = true;
                  }
                });
              }
              if (Array.isArray(existingCarry.visitedSpots) && existingCarry.visitedSpots.length > 0) {
                if (!Array.isArray(self.profile.visitedSpots)) self.profile.visitedSpots = [];
                for (var vsi = 0; vsi < existingCarry.visitedSpots.length; vsi++) {
                  var spId = existingCarry.visitedSpots[vsi];
                  if (typeof spId === 'string' && self.profile.visitedSpots.indexOf(spId) < 0) {
                    self.profile.visitedSpots.push(spId);
                    changedProfile = true;
                  }
                }
              }

              // 2-5) 방문자 상태에서 새로 키우던 물고기 병합
              if (Array.isArray(existingCarry.myCustomFishes) && existingCarry.myCustomFishes.length > 0) {
                if (!Array.isArray(self.profile.myCustomFishes)) {
                  self.profile.myCustomFishes = [];
                }
                for (var fi = 0; fi < existingCarry.myCustomFishes.length; fi++) {
                  var gFish = existingCarry.myCustomFishes[fi];
                  if (!gFish || typeof gFish !== 'object') continue;
                  var dupIdx = -1;
                  for (var ei = 0; ei < self.profile.myCustomFishes.length; ei++) {
                    if (self.profile.myCustomFishes[ei] && self.profile.myCustomFishes[ei].id === gFish.id) {
                      dupIdx = ei;
                      break;
                    }
                  }
                  if (dupIdx >= 0) {
                    self.profile.myCustomFishes[dupIdx] = gFish;
                    changedProfile = true;
                  } else if (self.profile.myCustomFishes.length < 5) {
                    self.profile.myCustomFishes.push(gFish);
                    changedProfile = true;
                  } else {
                    var replaceIdx = -1;
                    for (var ri = 0; ri < self.profile.myCustomFishes.length; ri++) {
                      if (self.profile.myCustomFishes[ri] && self.profile.myCustomFishes[ri].habitat !== 'public') {
                        replaceIdx = ri;
                        break;
                      }
                    }
                    if (replaceIdx < 0) replaceIdx = self.profile.myCustomFishes.length - 1;
                    self.profile.myCustomFishes[replaceIdx] = gFish;
                    changedProfile = true;
                  }
                  if (gFish.name) {
                    self.inheritedFishName = gFish.name;
                  }
                }
                if (Number.isFinite(Number(existingCarry.sanctuaryFoodCount))) {
                  self.profile.sanctuaryFoodCount = Math.max(
                    Number(self.profile.sanctuaryFoodCount) || 0,
                    Number(existingCarry.sanctuaryFoodCount) || 0
                  );
                }
                if (existingCarry.activeOutingFishId && !self.profile.activeOutingFishId) {
                  self.profile.activeOutingFishId = existingCarry.activeOutingFishId;
                }
              }

              if (changedProfile) {
                self.scheduleSave(self.profile);
                self.flush(true);
              }
            }
          }
        }

        var meReq = fetchMeOnce()
          .catch(function () {
            if (!self.token) return null;
            return fetchMeOnce();
          })
          .then(function (j) {
            if (j && j.ok && j.user) {
              self._serverProfileLoaded = true;
              self.user = j.user;
              self.inviteCode = normalizeInviteCode(j.user.inviteCode || '');
              self.profile = j.profile || null;
              self.grant = j.grant || null;
              if (self.user.nickname) {
                writeCachedNickname(self.user.nickname);
              }
              if (self.user.nickname && self.profile && typeof self.profile === 'object') {
                if (!self.profile.config || typeof self.profile.config !== 'object') {
                  self.profile.config = {};
                }
                self.profile.config.name = self.user.nickname;
              }
              applyGuestCarryToLoadedUser();
              if (
                window.oceanApp &&
                typeof window.oceanApp.applyLateBootLogin === 'function' &&
                !window.oceanApp.isLoggedInAccount()
              ) {
                try {
                  window.oceanApp.applyLateBootLogin();
                } catch (e) {}
              }
            }
            return self.user;
          })
          .catch(function () {
            return self.user;
          });

        return withTimeout(meReq, 8500)
          .then(function () {
            return self.user;
          })
          .catch(function () {
            return self.user;
          });
      });
    },

    isLoggedIn: function () {
      return Boolean(this.token && this.user);
    },

    getCachedMemberNickname: function () {
      var tok = this.token || readToken();
      if (!tok) return '';
      if (this.user && typeof this.user.nickname === 'string' && this.user.nickname.trim()) {
        return this.user.nickname.trim();
      }
      return readCachedNickname();
    },

    // 로그인 버튼: 방문 중이던 기록을 잠시(탭 닫으면 사라지는 임시 저장소 + OAuth 리다이렉트 대비 로컬 백업) 맡겨두고 소셜 로그인 화면으로 이동
    startLogin: function (provider, guestProfile) {
      if (!this.enabled) return false;
      if (guestProfile) {
        var jsonStr = '';
        try {
          jsonStr = JSON.stringify(guestProfile);
        } catch (e) {
          jsonStr = '';
        }
        if (jsonStr) {
          try { sessionStorage.setItem(CARRY_KEY, jsonStr); } catch (e) {}
          try { localStorage.setItem(CARRY_KEY, jsonStr); } catch (e) {}
        }
      }
      var reauth = '1';
      try {
        if (localStorage.getItem(REAUTH_KEY) === '1') reauth = '1';
      } catch (e) {}
      var ret = window.location.origin + window.location.pathname + window.location.search;
      window.location.href =
        apiBase() +
        '/auth/' +
        encodeURIComponent(provider) +
        '/start?reauth=' +
        reauth +
        '&return=' +
        encodeURIComponent(ret);
      return true;
    },

    _takeGuestCarry: function () {
      try {
        var raw = '';
        try {
          raw = sessionStorage.getItem(CARRY_KEY) || '';
          sessionStorage.removeItem(CARRY_KEY);
        } catch (e) {}
        if (!raw) {
          try {
            raw = localStorage.getItem(CARRY_KEY) || '';
          } catch (e) {}
        }
        try {
          localStorage.removeItem(CARRY_KEY);
        } catch (e) {}
        if (!raw) return null;
        var p = JSON.parse(raw);
        return p && typeof p === 'object' ? p : null;
      } catch (e) {
        return null;
      }
    },

    // 잦은 저장 요청을 묶어서 0.8초에 한 번 서버에 빠르게 반영 (PC·모바일 간 별명·프로필 즉시 동기화)
    scheduleSave: function (profile) {
      if (!this.isLoggedIn() || !this._serverProfileLoaded || !profile) return;
      this.profile = profile;
      if (this.user && profile.config && typeof profile.config.name === 'string' && profile.config.name.trim()) {
        this.user.nickname = profile.config.name.trim();
        writeCachedNickname(this.user.nickname);
      }
      this._pendingProfile = profile;
      if (this._saveTimer) return;
      var self = this;
      this._saveTimer = setTimeout(function () {
        self._saveTimer = null;
        self.flush(false);
      }, 800);
    },

    flush: function (keepalive) {
      if (!this.isLoggedIn() || !this._serverProfileLoaded || !this._pendingProfile) return Promise.resolve(false);
      var savingProfile = this._pendingProfile;
      if (this.user && savingProfile.config && typeof savingProfile.config.name === 'string' && savingProfile.config.name.trim()) {
        this.user.nickname = savingProfile.config.name.trim();
        writeCachedNickname(this.user.nickname);
      }
      var body = JSON.stringify({ profile: savingProfile });
      this._pendingProfile = null;
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      var self = this;
      return fetch(apiBase() + '/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.token },
        body: body,
        keepalive: Boolean(keepalive) && body.length < 60000
      })
        .then(function (r) {
          if (r.status === 401) {
            self.forceLocalLogout();
            if (window.oceanApp && typeof window.oceanApp.handleForceLogoutByOtherDevice === 'function') {
              try { window.oceanApp.handleForceLogoutByOtherDevice(); } catch (e) {}
            }
            return false;
          }
          if (!r.ok) return false;
          return r.json().catch(function () { return null; }).then(function (j) {
            if (j && j.savedNickname && self.user) {
              self.user.nickname = String(j.savedNickname).trim();
              writeCachedNickname(self.user.nickname);
              if (self.profile && self.profile.config) {
                self.profile.config.name = self.user.nickname;
              }
            }
            return true;
          });
        })
        .catch(function () {
          return false;
        });
    },

    // 닉네임 중복 확인: 다른 회원이 이미 사용 중인 별명인지 실시간 조회
    checkNickname: function (name) {
      var clean = String(name || '').trim().slice(0, 12);
      if (!clean) return Promise.resolve({ ok: true, available: true, taken: false });
      var headers = {};
      if (this.token) headers.Authorization = 'Bearer ' + this.token;
      return fetch(apiBase() + '/api/nickname/check?name=' + encodeURIComponent(clean), {
        method: 'GET',
        headers: headers
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; });
        })
        .then(function (j) {
          if (!j || typeof j.available !== 'boolean') {
            return { ok: true, available: true, taken: false };
          }
          return { ok: true, available: Boolean(j.available), taken: Boolean(j.taken) };
        })
        .catch(function () {
          return { ok: true, available: true, taken: false };
        });
    },

    // 회원 탈퇴: 서버에서 계정·저장 기록·소셜 연동을 영구 해제한 뒤 이 기기의 로그인·임시 캐시도 모두 지움
    deleteAccount: function () {
      if (!this.isLoggedIn()) return Promise.resolve(false);
      var self = this;
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      this._pendingProfile = null;
      return fetch(apiBase() + '/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.token },
        body: '{}'
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            var ok = r.ok && j && j.ok;
            if (ok || r.status === 401) {
              writeToken('');
              writeCachedNickname('');
              try {
                sessionStorage.removeItem(CARRY_KEY);
                localStorage.setItem(REAUTH_KEY, '1');
              } catch (e) {}
              self.token = '';
              self.user = null;
              self.profile = null;
              self.grant = null;
              self.inviteCode = '';
              self.lastSignupInviteResult = null;
            }
            return Boolean(ok || r.status === 401);
          });
        })
        .catch(function () {
          return false;
        });
    },

    getInviteStatus: function () {
      if (!this.isLoggedIn() || !apiBase()) return Promise.resolve(null);
      var self = this;
      return withTimeout(
        fetch(apiBase() + '/api/invite/status', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + this.token },
          cache: 'no-store'
        }),
        6000
      )
        .then(function (r) {
          if (r.status === 401) return null;
          return r.ok ? r.json().catch(function () { return null; }) : null;
        })
        .then(function (j) {
          if (j && j.ok && j.inviteCode) {
            self.inviteCode = normalizeInviteCode(j.inviteCode);
          }
          return j && j.ok ? j : null;
        })
        .catch(function () {
          return null;
        });
    },

    claimInviteReward: function (tierKey) {
      if (!this.isLoggedIn() || !apiBase() || !tierKey) return Promise.resolve(null);
      return withTimeout(
        fetch(apiBase() + '/api/invite/claim', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + this.token
          },
          body: JSON.stringify({ tierKey: String(tierKey || '').trim() })
        }),
        6000
      )
        .then(function (r) {
          return r.ok ? r.json().catch(function () { return null; }) : null;
        })
        .catch(function () {
          return null;
        });
    },

    forceLocalLogout: function () {
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      this._pendingProfile = null;
      writeToken('');
      writeCachedNickname('');
      try {
        sessionStorage.removeItem(CARRY_KEY);
        localStorage.removeItem(CARRY_KEY);
        localStorage.setItem(REAUTH_KEY, '1');
      } catch (e) {}
      this.token = '';
      this.user = null;
      this.profile = null;
      this.grant = null;
      this.inviteCode = '';
      this.lastSignupInviteResult = null;
      this._serverProfileLoaded = false;
    },

    logout: function () {
      var self = this;
      return this.flush(true).then(function () {
        writeToken('');
        writeCachedNickname('');
        try {
          sessionStorage.removeItem(CARRY_KEY);
          localStorage.removeItem(CARRY_KEY);
          localStorage.setItem(REAUTH_KEY, '1');
        } catch (e) {}
        self.token = '';
        self.user = null;
        self.profile = null;
        self.grant = null;
        self.inviteCode = '';
        self.lastSignupInviteResult = null;
        self._serverProfileLoaded = false;
      });
    }
  };

  capturePendingInviteFromUrl();

  // 탭을 닫거나 화면을 끄거나 다른 앱으로 전환할 때 마지막 기록을 즉시 keepalive로 저장
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      CloudAuth.flush(true);
    }
  });
  window.addEventListener('pagehide', function () {
    CloudAuth.flush(true);
  });

  G.CloudAuth = CloudAuth;
})();
