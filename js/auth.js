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
  var CARRY_KEY = 'mulseom_guest_carry_v1';
  var REAUTH_KEY = 'mulseom_reauth_v1';

  var PROVIDER_LABELS = {
    kakao: '카카오',
    google: 'Google',
    naver: '네이버'
  };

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

  var CloudAuth = {
    enabled: false,
    token: '',
    user: null,
    profile: null,
    grant: null,
    bootError: '',
    providers: { kakao: false, google: false, naver: false },
    _saveTimer: null,
    _pendingProfile: null,
    _saving: false,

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
        this.bootError = AUTH_ERROR_TEXT[err] || AUTH_ERROR_TEXT.login_failed;
      }
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (e) {
        window.location.hash = '';
      }
    },

    // 게임 시작 전에 로그인 상태와 저장된 기록을 미리 불러옴 (최대 timeoutMs 대기 후 방문자로 시작)
    boot: function (timeoutMs) {
      var self = this;
      this.enabled = this.isEnabled();
      if (!this.enabled) return Promise.resolve(null);
      this._consumeRedirectFragment();
      this.token = readToken();

      var provReq = fetch(apiBase() + '/auth/providers', { cache: 'no-store' })
        .then(function (r) {
          return r.json();
        })
        .then(function (j) {
          if (j && j.providers) self.providers = j.providers;
        })
        .catch(function () {});

      // 탈퇴한 계정이거나 미가입 소셜 계정인 경우: 자동 로그인하지 않고 반드시 회원가입 진행 여부를 먼저 물어봄
      var signupStep = Promise.resolve();
      if (this._pendingSignupToken) {
        var sTok = this._pendingSignupToken;
        this._pendingSignupToken = '';
        var sPayload = parseTokenPayload(sTok);
        var pLabel = (sPayload && PROVIDER_LABELS[sPayload.p]) || '소셜';
        var wantSignup = window.confirm(
          '[' + pLabel + '] 아직 물섬에 가입되지 않은 계정이에요.\n\n' +
          '새로 회원가입을 진행하고 시작할까요?\n(신규 가입 시 바다유리 +30개 환영 선물을 드려요!)'
        );
        if (wantSignup) {
          signupStep = fetch(apiBase() + '/api/auth/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sTok },
            body: '{}'
          })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
              if (j && j.ok && j.token) {
                writeToken(j.token);
                self.token = j.token;
                try { localStorage.removeItem(REAUTH_KEY); } catch (e) {}
              } else {
                self.bootError = AUTH_ERROR_TEXT.login_failed;
              }
            })
            .catch(function () {
              self.bootError = AUTH_ERROR_TEXT.login_failed;
            });
        } else {
          try { sessionStorage.removeItem(CARRY_KEY); } catch (e) {}
          writeToken('');
          this.token = '';
          this.bootError = '회원가입을 진행하지 않아 방문자 모드로 시작해요';
          fetch(apiBase() + '/api/auth/signup/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sTok },
            body: '{}'
          }).catch(function () {});
        }
      }

      return signupStep.then(function () {
        if (!self.token) {
          return withTimeout(provReq, 2500).catch(function () {}).then(function () {
            return null;
          });
        }

        var meReq = fetch(apiBase() + '/api/me', {
          headers: { Authorization: 'Bearer ' + self.token },
          cache: 'no-store'
        })
          .then(function (r) {
            if (r.status === 401) {
              writeToken('');
              self.token = '';
              return null;
            }
            return r.ok ? r.json() : null;
          })
          .then(function (j) {
            if (j && j.ok && j.user) {
              self.user = j.user;
              self.profile = j.profile || null;
              self.grant = j.grant || null;
              // 방문자로 플레이하다 로그인한 신규 유저: 직전 방문 기록을 첫 저장 기록으로 이어받기
              if (!self.profile) {
                var carry = self._takeGuestCarry();
                if (carry) self.profile = carry;
              } else {
                self._takeGuestCarry();
              }
            }
            return self.user;
          });

        return withTimeout(Promise.all([meReq, provReq]), 5000)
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

    // 로그인 버튼: 방문 중이던 기록을 잠시(탭 닫으면 사라지는 임시 저장소) 맡겨두고 소셜 로그인 화면으로 이동
    startLogin: function (provider, guestProfile) {
      if (!this.enabled) return false;
      if (guestProfile) {
        try {
          sessionStorage.setItem(CARRY_KEY, JSON.stringify(guestProfile));
        } catch (e) {
          // 무시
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
        var raw = sessionStorage.getItem(CARRY_KEY);
        sessionStorage.removeItem(CARRY_KEY);
        if (!raw) return null;
        var p = JSON.parse(raw);
        return p && typeof p === 'object' ? p : null;
      } catch (e) {
        return null;
      }
    },

    // 잦은 저장 요청을 묶어서 4초에 한 번만 서버에 저장 (무료 사용량 절약)
    scheduleSave: function (profile) {
      if (!this.isLoggedIn() || !profile) return;
      this._pendingProfile = profile;
      if (this._saveTimer) return;
      var self = this;
      this._saveTimer = setTimeout(function () {
        self._saveTimer = null;
        self.flush(false);
      }, 4000);
    },

    flush: function (keepalive) {
      if (!this.isLoggedIn() || !this._pendingProfile) return Promise.resolve(false);
      var body = JSON.stringify({ profile: this._pendingProfile });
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
            writeToken('');
            self.token = '';
            self.user = null;
          }
          return r.ok;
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
              try {
                sessionStorage.removeItem(CARRY_KEY);
                localStorage.setItem(REAUTH_KEY, '1');
              } catch (e) {}
              self.token = '';
              self.user = null;
              self.profile = null;
              self.grant = null;
            }
            return Boolean(ok || r.status === 401);
          });
        })
        .catch(function () {
          return false;
        });
    },

    logout: function () {
      var self = this;
      return this.flush(false).then(function () {
        writeToken('');
        try {
          sessionStorage.removeItem(CARRY_KEY);
          localStorage.setItem(REAUTH_KEY, '1');
        } catch (e) {}
        self.token = '';
        self.user = null;
        self.profile = null;
        self.grant = null;
      });
    }
  };

  // 탭을 닫거나 다른 앱으로 전환할 때 마지막 기록을 바로 저장 (오디오 무음 전환을 블로킹하지 않도록 비동기 스케줄링)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      setTimeout(function () { CloudAuth.flush(true); }, 0);
    }
  });
  window.addEventListener('pagehide', function () {
    setTimeout(function () { CloudAuth.flush(true); }, 0);
  });

  G.CloudAuth = CloudAuth;
})();
