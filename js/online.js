/*
 * 물섬(MULSEOM) 실시간 메타버스 클라이언트 (js/online.js)
 * ---------------------------------------------------------------------------
 * 외부 라이브러리 없이 표준 브라우저 WebSocket 만으로 동작합니다.
 * - 실제 접속자 수(Presence) 동기화
 * - 다른 다이버 캐릭터 위치·모션 실시간 송수신 (초당 최대 5회 + 정지 시 전송 생략으로 무료 한도 절약)
 * - 실시간 말풍선 채팅·이모션 동기화
 * - 욕설 필터 및 도배 방지(클라이언트 + 서버 이중 보호)
 */
(function () {
  'use strict';

  var G = (window.Game = window.Game || {});

  // 1) 클라이언트 욕설 필터 (서버 server/src/chat-filter.js 와 동일 기준)
  var BAD_WORDS = [
    '시발', '씨발', '씨바', '시바', '씨빨', '시빨', '씨팔', '시팔', '쓰발', '슈발', '십발', 'ㅅㅂ', 'ㅆㅂ', 'ㅅㅃ',
    '병신', '븅신', '빙신', '병쉰', 'ㅂㅅ',
    '좆', '존나', '졸라', '좃나', 'ㅈㄴ', 'ㅈ같',
    '개새끼', '개새', '개색', '개쌔', '씨새끼', '썅', '쌍놈', '쌍년',
    '미친놈', '미친년', '미친새', '또라이', '돌아이',
    '지랄', 'ㅈㄹ', '염병', '엠창', '느금', '니애미', '니미럴', '니엄마', '애미뒤', '애비뒤',
    '보지', '자지', '섹스', '야동', '창녀', '걸레년', '꼴리',
    '닥쳐', '꺼져라', '죽어라', '자살해',
    'fuck', 'fuk', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt', 'nigger', 'nigga', 'faggot', 'motherfucker', 'slut', 'whore'
  ];

  var SEP = '[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]{0,3}';
  function escapeChar(ch) {
    return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  var BAD_PATTERNS = BAD_WORDS.map(function (w) {
    return new RegExp(Array.from(w).map(escapeChar).join(SEP), 'gi');
  });

  function filterChatText(text) {
    var out = String(text || '');
    var flagged = false;
    for (var i = 0; i < BAD_PATTERNS.length; i++) {
      var re = BAD_PATTERNS[i];
      re.lastIndex = 0;
      if (re.test(out)) {
        flagged = true;
        re.lastIndex = 0;
        out = out.replace(re, function (m) {
          var len = Array.from(m.replace(/\s/g, '')).length;
          return '♡'.repeat(Math.max(1, Math.min(4, len)));
        });
      }
    }
    return { text: out, flagged: flagged };
  }

  G.ChatFilter = {
    filter: filterChatText,
    cleanName: function (name) {
      var s = String(name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
      var sliced = Array.from(s).slice(0, 16).join('');
      return filterChatText(sliced).text || '윤슬다이버';
    }
  };

  function pickCharacterNetConfig(cfg) {
    var src = cfg || {};
    return {
      hairStyle: src.hairStyle || 'bob',
      hairColor: src.hairColor || 'brown',
      eyeStyle: src.eyeStyle || 'jewel',
      skin: src.skin || 'milk',
      outfit: src.outfit || 'marine',
      headgear: src.headgear || 'none',
      floatie: src.floatie || 'duck'
    };
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  // 2) 실시간 멀티플레이 클라이언트
  function MulseomOnlineClient(handlers) {
    this.handlers = handlers || {};
    var rt = G.REALTIME_CONFIG || {};
    this.wsBaseUrl = String(rt.wsUrl || '').trim();
    this.room = String(rt.defaultRoom || 'island-1');

    this.ws = null;
    this.myId = null;
    this.status = this.wsBaseUrl ? 'disconnected' : 'unconfigured';
    this.onlineCount = 1;
    this.todayCount = 1;
    this.visitToken =
      window.crypto && typeof window.crypto.randomUUID === 'function'
        ? window.crypto.randomUUID().replace(/-/g, '')
        : String(Math.random()).slice(2, 12) + String(Date.now());
    this.closedIntentionally = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;

    // 내 최신 상태 (연결/재연결 시 자동 복구 전송용)
    this.selfState = {
      active: false,
      name: '윤슬다이버',
      cfg: pickCharacterNetConfig({}),
      space: 'public',
      pose: {
        x: 0, y: 0.3, z: 12, r: 0,
        mv: 0, uw: 0, sf: 0, rs: 0, tw: 0, ot: 0, sp: 0, st: 'breaststroke'
      }
    };

    // 위치 전송 스로틀링 상태
    this._poseSendAcc = 0;
    this._idleKeepAcc = 0;
    this._lastSentPose = null;
    this._lastSentSpace = null;

    // 클라이언트 도배 방지 상태
    this._chatTimes = [];
    this._lastChatAt = 0;
    this._lastChatText = '';

    var self = this;
    window.addEventListener('pagehide', function () {
      self.disconnect();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && self.wsBaseUrl && !self.closedIntentionally) {
        if (!self.ws || self.ws.readyState === WebSocket.CLOSED) {
          self.reconnectAttempts = 0;
          self._scheduleReconnect(120);
        }
      }
    });
  }

  MulseomOnlineClient.prototype.isConfigured = function () {
    return Boolean(this.wsBaseUrl);
  };

  MulseomOnlineClient.prototype.isConnected = function () {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'connected');
  };

  MulseomOnlineClient.prototype._emitStatus = function (nextStatus) {
    this.status = nextStatus;
    if (typeof this.handlers.onStatusChange === 'function') {
      this.handlers.onStatusChange({
        status: this.status,
        onlineCount: this.onlineCount,
        todayCount: this.todayCount,
        room: this.room
      });
    }
  };

  MulseomOnlineClient.prototype.connect = function (initial) {
    if (initial) {
      if (typeof initial.active === 'boolean') this.selfState.active = initial.active;
      if (initial.name) this.selfState.name = G.ChatFilter.cleanName(initial.name);
      if (initial.cfg) this.selfState.cfg = pickCharacterNetConfig(initial.cfg);
      if (initial.space) this.selfState.space = initial.space;
      if (initial.pose) this.selfState.pose = initial.pose;
    }

    if (!this.wsBaseUrl) {
      this._emitStatus('unconfigured');
      return;
    }

    this.closedIntentionally = false;
    this._openSocket();
  };

  MulseomOnlineClient.prototype._buildWsUrl = function () {
    var sep = this.wsBaseUrl.indexOf('?') >= 0 ? '&' : '?';
    return this.wsBaseUrl + sep + 'room=' + encodeURIComponent(this.room);
  };

  MulseomOnlineClient.prototype._openSocket = function () {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch (e) {
        // 무시
      }
      this.ws = null;
    }

    this._emitStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    var self = this;
    var socket;
    try {
      socket = new WebSocket(this._buildWsUrl());
    } catch (err) {
      this._scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = function () {
      if (self.ws !== socket) return;
      self.reconnectAttempts = 0;
      self._lastSentPose = null;
      self._lastSentSpace = null;
      self._sendRaw({
        t: 'join',
        visitToken: self.visitToken,
        active: self.selfState.active,
        name: self.selfState.name,
        cfg: self.selfState.cfg,
        space: self.selfState.space,
        pose: self.selfState.pose
      });
      self._startPingLoop();
    };

    socket.onmessage = function (ev) {
      if (self.ws !== socket) return;
      var data = ev.data;
      if (data === 'pong' || typeof data !== 'string') return;
      var msg;
      try {
        msg = JSON.parse(data);
      } catch (e) {
        return;
      }
      if (!msg || !msg.t) return;
      self._handleServerMessage(msg);
    };

    socket.onclose = function (ev) {
      if (self.ws !== socket) return;
      self._stopPingLoop();
      self.ws = null;
      self.myId = null;
      if (typeof self.handlers.onResetPeers === 'function') {
        self.handlers.onResetPeers();
      }
      if (self.closedIntentionally) {
        self._emitStatus('disconnected');
        return;
      }
      // 방 정원 초과로 닫힌 경우 즉시 다음 방으로 이동
      if (ev && ev.code === 4001) return;
      self._scheduleReconnect();
    };

    socket.onerror = function () {
      // onclose 에서 재연결 처리
    };
  };

  MulseomOnlineClient.prototype._startPingLoop = function () {
    this._stopPingLoop();
    var self = this;
    this.pingTimer = setInterval(function () {
      if (self.ws && self.ws.readyState === WebSocket.OPEN) {
        try {
          self.ws.send('ping');
        } catch (e) {
          // 무시
        }
      }
    }, 25000);
  };

  MulseomOnlineClient.prototype._stopPingLoop = function () {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  };

  MulseomOnlineClient.prototype._scheduleReconnect = function (customDelayMs) {
    if (this.closedIntentionally || !this.wsBaseUrl) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectAttempts += 1;
    var delay = typeof customDelayMs === 'number'
      ? customDelayMs
      : Math.min(15000, 1400 * Math.pow(1.6, Math.min(6, this.reconnectAttempts - 1)));
    this._emitStatus('reconnecting');
    var self = this;
    this.reconnectTimer = setTimeout(function () {
      self.reconnectTimer = null;
      self._openSocket();
    }, delay);
  };

  MulseomOnlineClient.prototype._sendRaw = function (obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  };

  MulseomOnlineClient.prototype._handleServerMessage = function (msg) {
    switch (msg.t) {
      case 'room_full': {
        if (msg.nextRoom && msg.nextRoom !== this.room) {
          this.room = msg.nextRoom;
          this.reconnectAttempts = 0;
          this._scheduleReconnect(150);
        }
        break;
      }
      case 'welcome': {
        this.myId = msg.id;
        this.room = msg.room || this.room;
        this.onlineCount = Math.max(1, Number(msg.onlineCount) || 1);
        this.todayCount = Math.max(this.onlineCount, Number(msg.todayCount) || this.todayCount || 1);
        this._emitStatus('connected');
        if (typeof this.handlers.onWelcome === 'function') {
          this.handlers.onWelcome({
            id: this.myId,
            room: this.room,
            onlineCount: this.onlineCount,
            todayCount: this.todayCount,
            peers: Array.isArray(msg.peers) ? msg.peers : [],
            shells: Array.isArray(msg.shells) ? msg.shells : []
          });
        }
        break;
      }
      case 'presence': {
        this.onlineCount = Math.max(1, Number(msg.onlineCount) || 1);
        if (typeof msg.todayCount === 'number') {
          this.todayCount = Math.max(this.onlineCount, msg.todayCount);
        }
        this._emitStatus('connected');
        break;
      }
      case 'peer_join': {
        if (typeof msg.onlineCount === 'number') {
          this.onlineCount = Math.max(1, msg.onlineCount);
        }
        if (typeof msg.todayCount === 'number') {
          this.todayCount = Math.max(this.onlineCount, msg.todayCount);
        }
        this._emitStatus('connected');
        if (msg.peer && msg.peer.id !== this.myId && typeof this.handlers.onPeerJoin === 'function') {
          this.handlers.onPeerJoin(msg.peer);
        }
        break;
      }
      case 'peer_leave': {
        if (typeof msg.onlineCount === 'number') {
          this.onlineCount = Math.max(1, msg.onlineCount);
        }
        if (typeof msg.todayCount === 'number') {
          this.todayCount = Math.max(this.onlineCount, msg.todayCount);
        }
        this._emitStatus('connected');
        if (msg.id && typeof this.handlers.onPeerLeave === 'function') {
          this.handlers.onPeerLeave(msg.id);
        }
        break;
      }
      case 'peer_profile': {
        if (msg.id && msg.id !== this.myId && typeof this.handlers.onPeerProfile === 'function') {
          this.handlers.onPeerProfile(msg);
        }
        break;
      }
      case 'peer_space': {
        if (msg.id && msg.id !== this.myId && typeof this.handlers.onPeerSpace === 'function') {
          this.handlers.onPeerSpace(msg);
        }
        break;
      }
      case 'peer_pose': {
        if (msg.id && msg.id !== this.myId && typeof this.handlers.onPeerPose === 'function') {
          this.handlers.onPeerPose(msg);
        }
        break;
      }
      case 'peer_chat': {
        if (msg.id && msg.id !== this.myId && typeof this.handlers.onPeerChat === 'function') {
          this.handlers.onPeerChat(msg);
        }
        break;
      }
      case 'friend_req_in': {
        if (msg.fromId && msg.fromId !== this.myId && typeof this.handlers.onFriendRequest === 'function') {
          this.handlers.onFriendRequest(msg);
        }
        break;
      }
      case 'friend_res_in': {
        if (msg.fromId && msg.fromId !== this.myId && typeof this.handlers.onFriendResponse === 'function') {
          this.handlers.onFriendResponse(msg);
        }
        break;
      }
      case 'shell_drop': {
        if (msg.shell && typeof this.handlers.onShellDrop === 'function') {
          this.handlers.onShellDrop(msg.shell);
        }
        break;
      }
      case 'shell_pickup': {
        if (msg.id && typeof this.handlers.onShellPickup === 'function') {
          this.handlers.onShellPickup(msg.id);
        }
        break;
      }
      case 'shell_read': {
        if (msg.id && typeof this.handlers.onShellRead === 'function') {
          this.handlers.onShellRead(msg.id);
        }
        break;
      }
      case 'notice': {
        if (typeof this.handlers.onNotice === 'function') {
          this.handlers.onNotice(msg);
        }
        break;
      }
      default:
        break;
    }
  };

  MulseomOnlineClient.prototype.updateProfile = function (opts) {
    var o = opts || {};
    if (typeof o.active === 'boolean') this.selfState.active = o.active;
    if (o.name !== undefined) this.selfState.name = G.ChatFilter.cleanName(o.name);
    if (o.cfg !== undefined) this.selfState.cfg = pickCharacterNetConfig(o.cfg);
    if (o.space !== undefined) this.selfState.space = o.space;
    if (o.pose !== undefined) this.selfState.pose = o.pose;

    this._sendRaw({
      t: 'profile',
      active: this.selfState.active,
      name: this.selfState.name,
      cfg: this.selfState.cfg,
      space: this.selfState.space,
      pose: this.selfState.pose
    });
  };

  MulseomOnlineClient.prototype.tickPose = function (dt, space, rawPose) {
    var pose = {
      x: round2(rawPose.x),
      y: round2(rawPose.y),
      z: round2(rawPose.z),
      r: round2(rawPose.r),
      mv: rawPose.mv ? 1 : 0,
      uw: rawPose.uw ? 1 : 0,
      sf: rawPose.sf ? 1 : 0,
      rs: rawPose.rs ? 1 : 0,
      tw: rawPose.tw ? 1 : 0,
      ot: rawPose.ot ? 1 : 0,
      sp: round2(rawPose.sp),
      st: rawPose.st || 'breaststroke'
    };

    this.selfState.space = space || 'public';
    this.selfState.pose = pose;

    if (!this.selfState.active || !this.isConnected()) return;

    var spaceChanged = this._lastSentSpace !== this.selfState.space;
    this._poseSendAcc += dt;
    this._idleKeepAcc += dt;

    // 공간 이동은 즉시 전송, 일반 이동은 최소 200ms(초당 5회) 간격
    if (!spaceChanged && this._poseSendAcc < 0.20) return;

    var prev = this._lastSentPose;
    var changed = spaceChanged || !prev;
    if (!changed && prev) {
      var dx = pose.x - prev.x;
      var dy = pose.y - prev.y;
      var dz = pose.z - prev.z;
      var dr = Math.abs(pose.r - prev.r);
      if (dr > Math.PI) dr = Math.abs(dr - Math.PI * 2);
      changed =
        dx * dx + dy * dy + dz * dz > 0.0016 ||
        dr > 0.04 ||
        pose.mv !== prev.mv ||
        pose.uw !== prev.uw ||
        pose.sf !== prev.sf ||
        pose.rs !== prev.rs ||
        pose.tw !== prev.tw ||
        pose.ot !== prev.ot ||
        pose.st !== prev.st;
    }

    // 정지 중일 때는 패킷을 보내지 않음 (단, 새로 들어온 이용자와 오차 방지를 위해 5초에 1번만 가볍게 동기화)
    if (!changed && this._idleKeepAcc < 5.0) return;

    this._poseSendAcc = 0;
    this._idleKeepAcc = 0;
    this._lastSentSpace = this.selfState.space;
    this._lastSentPose = pose;

    if (this.selfState.space === 'my_sanctuary' && !spaceChanged) {
      return;
    }

    this._sendRaw({
      t: 'pose',
      s: this.selfState.space,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      r: pose.r,
      mv: pose.mv,
      uw: pose.uw,
      sf: pose.sf,
      rs: pose.rs,
      tw: pose.tw,
      ot: pose.ot,
      sp: pose.sp,
      st: pose.st
    });
  };

  MulseomOnlineClient.prototype.prepareAndSendChat = function (rawText, emote, isEmote) {
    var now = Date.now();
    this._chatTimes = this._chatTimes.filter(function (ts) {
      return now - ts < 10000;
    });

    var cleaned = String(rawText || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    var sliced = Array.from(cleaned).slice(0, 40).join('');

    var tooFast = now - this._lastChatAt < 900;
    var tooMany = this._chatTimes.length >= 5;
    var duplicateSpam =
      !isEmote &&
      sliced.length > 0 &&
      sliced === this._lastChatText &&
      now - this._lastChatAt < 3000;

    if (tooFast || tooMany || duplicateSpam) {
      return {
        ok: false,
        reason: duplicateSpam
          ? '같은 말은 잠시 뒤에 다시 보낼 수 있어요 🫧'
          : '조금만 천천히 이야기해 주세요 🫧'
      };
    }

    var filtered = filterChatText(sliced);
    this._chatTimes.push(now);
    this._lastChatAt = now;
    if (!isEmote) this._lastChatText = sliced;

    if (this.isConnected()) {
      this._sendRaw({
        t: 'chat',
        text: filtered.text,
        emote: emote || 'wave',
        isEmote: Boolean(isEmote)
      });
    }

    return {
      ok: true,
      text: filtered.text,
      flagged: filtered.flagged
    };
  };

  MulseomOnlineClient.prototype.sendFriendRequest = function (toId, toName) {
    if (!this.isConnected()) return false;
    return this._sendRaw({
      t: 'friend_req',
      toId: toId || '',
      toName: toName || ''
    });
  };

  MulseomOnlineClient.prototype.sendFriendResponse = function (toId, toName, accepted) {
    if (!this.isConnected()) return false;
    return this._sendRaw({
      t: 'friend_res',
      toId: toId || '',
      toName: toName || '',
      accepted: Boolean(accepted)
    });
  };

  MulseomOnlineClient.prototype.sendShellDrop = function (item) {
    if (!this.isConnected() || !item) return false;
    return this._sendRaw({
      t: 'shell_drop',
      id: item.id || '',
      kindIndex: Number(item.kindIndex) || 0,
      x: round2(item.x),
      z: round2(item.z),
      rotY: round2(item.rotY),
      message: item.message ? String(item.message).slice(0, 80) : ''
    });
  };

  MulseomOnlineClient.prototype.sendShellPickup = function (shellId) {
    if (!this.isConnected() || !shellId) return false;
    return this._sendRaw({
      t: 'shell_pickup',
      id: String(shellId)
    });
  };

  MulseomOnlineClient.prototype.sendShellRead = function (shellId) {
    if (!this.isConnected() || !shellId) return false;
    return this._sendRaw({
      t: 'shell_read',
      id: String(shellId)
    });
  };

  MulseomOnlineClient.prototype.disconnect = function () {
    this.closedIntentionally = true;
    this._stopPingLoop();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'leave');
      } catch (e) {
        // 무시
      }
      this.ws = null;
    }
  };

  G.OnlineClient = MulseomOnlineClient;
})();
