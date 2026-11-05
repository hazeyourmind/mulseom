import { DurableObject } from 'cloudflare:workers';
import { filterChat, filterName, hasProfanity } from './chat-filter.js';

const VALID_SPACES = new Set([
  'public',
  'my_sanctuary',
  'coral_garden',
  'blue_cave',
  'kelp_forest',
  'sea_of_light'
]);

const VALID_EMOTES = new Set(['wave', 'heart', 'cheer', 'dance']);

const VALID_SWIM_STYLES = new Set([
  'breaststroke',
  'freestyle',
  'dolphin',
  'backfloat'
]);

const CFG_KEYS = [
  'hairStyle',
  'hairColor',
  'eyeStyle',
  'skin',
  'outfit',
  'headgear',
  'floatie'
];

function clampNum(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

function sanitizeName(raw) {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  const sliced = Array.from(cleaned).slice(0, 16).join('');
  if (Array.from(sliced).length < 1) return '윤슬다이버';
  return filterName(sliced) || '윤슬다이버';
}

function sanitizeCfg(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of CFG_KEYS) {
    if (typeof raw[k] === 'string') {
      const v = raw[k].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      if (v) out[k] = v;
    }
  }
  return out;
}

function sanitizeSpace(raw) {
  const s = String(raw || 'public');
  return VALID_SPACES.has(s) ? s : 'public';
}

function sanitizePose(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const st = String(p.st || 'breaststroke');
  return {
    x: clampNum(p.x, -450, 450, 0),
    y: clampNum(p.y, -120, 80, 0.3),
    z: clampNum(p.z, -450, 450, 12),
    r: clampNum(p.r, -6.5, 6.5, 0),
    mv: p.mv ? 1 : 0,
    uw: p.uw ? 1 : 0,
    sf: p.sf ? 1 : 0,
    rs: p.rs ? 1 : 0,
    tw: p.tw ? 1 : 0,
    ot: p.ot ? 1 : 0,
    sp: clampNum(p.sp, 0, 1.5, 0),
    st: VALID_SWIM_STYLES.has(st) ? st : 'breaststroke'
  };
}

function publicPeerView(session) {
  return {
    id: session.id,
    name: session.name,
    cfg: session.cfg,
    space: session.space,
    pose: session.space === 'my_sanctuary' ? null : session.pose
  };
}

function nextRoomName(room) {
  const m = /^([a-z0-9_-]+?)-(\d+)$/i.exec(room || 'island-1');
  if (!m) return 'island-2';
  const nextNum = Math.min(20, parseInt(m[2], 10) + 1);
  return `${m[1]}-${nextNum}`;
}

function getKstDateKey() {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  return kst.toISOString().slice(0, 10);
}

function isOriginAllowed(origin, env) {
  const isDev = String(env.ENV_NAME || '') === 'development';
  if (!origin || origin === 'null') {
    // 로컬 파일(file://) 테스트는 개발계에서만 허용
    return isDev;
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch (e) {
    return false;
  }
  if (isDev && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
    return true;
  }
  const allowedList = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  if (allowedList.includes(origin.toLowerCase())) {
    return true;
  }
  const suffixes = String(env.ALLOWED_ORIGIN_SUFFIXES || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'https:') {
    for (const suf of suffixes) {
      if (suf && host.endsWith(suf)) return true;
    }
  }
  return false;
}

function corsHeaders(origin, env) {
  const allow = isOriginAllowed(origin, env) ? origin : 'null';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin'
  };
}

export class MulseomRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this._todayStats = null;
    this._roomShells = null;
    // 유휴 상태에서 keepalive ping이 DO를 깨우지 않도록 엣지 자동 응답 등록 (무료 한도 절약)
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async _loadRoomShells(now = Date.now()) {
    if (!Array.isArray(this._roomShells)) {
      try {
        const stored = await this.ctx.storage.get('beach_shells');
        this._roomShells = Array.isArray(stored) ? stored : [];
      } catch (e) {
        this._roomShells = [];
      }
    }
    const beforeLen = this._roomShells.length;
    this._roomShells = this._roomShells.filter(
      sh => sh && typeof sh.id === 'string' && !(sh.isRead && sh.readAt && now - sh.readAt > 16000)
    );
    if (this._roomShells.length !== beforeLen) {
      try {
        await this.ctx.storage.put('beach_shells', this._roomShells);
      } catch (e) {
        // 무시
      }
    }
    return this._roomShells;
  }

  async _saveRoomShells() {
    if (!Array.isArray(this._roomShells)) return;
    try {
      await this.ctx.storage.put('beach_shells', this._roomShells);
    } catch (e) {
      // 무시
    }
  }

  _getJoinedSessions(excludeWs = null) {
    const list = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === excludeWs) continue;
      try {
        const s = ws.deserializeAttachment();
        if (s && s.joined) list.push({ ws, session: s });
      } catch (e) {
        // 무시
      }
    }
    return list;
  }

  _safeSend(ws, payloadStr) {
    try {
      ws.send(payloadStr);
    } catch (e) {
      // 닫힌 소켓 무시
    }
  }

  _broadcast(obj, filterFn = null, excludeWs = null) {
    const str = JSON.stringify(obj);
    for (const { ws, session } of this._getJoinedSessions(excludeWs)) {
      if (!filterFn || filterFn(session)) {
        this._safeSend(ws, str);
      }
    }
  }

  async _loadTodayStats() {
    const dateKey = getKstDateKey();
    if (this._todayStats && this._todayStats.date === dateKey) {
      return this._todayStats;
    }
    let stats = null;
    try {
      stats = await this.ctx.storage.get('daily_visits');
    } catch (e) {
      stats = null;
    }
    if (!stats || stats.date !== dateKey || typeof stats.count !== 'number' || !Array.isArray(stats.tokens)) {
      stats = { date: dateKey, count: 0, tokens: [] };
    }
    this._todayStats = stats;
    return stats;
  }

  async _recordVisitAndGetTodayCount(visitToken, currentOnline) {
    const stats = await this._loadTodayStats();
    const cleanToken = typeof visitToken === 'string'
      ? visitToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
      : '';
    if (!cleanToken || !stats.tokens.includes(cleanToken)) {
      stats.count += 1;
      if (cleanToken) {
        stats.tokens.push(cleanToken);
        if (stats.tokens.length > 500) {
          stats.tokens = stats.tokens.slice(-500);
        }
      }
      try {
        await this.ctx.storage.put('daily_visits', stats);
      } catch (e) {
        // 무시
      }
    }
    if (stats.count < currentOnline) {
      stats.count = currentOnline;
    }
    return Math.max(1, stats.count);
  }

  async _getTodayCount(currentOnline) {
    const stats = await this._loadTodayStats();
    return Math.max(1, stats.count, currentOnline);
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      const joined = this._getJoinedSessions().length;
      const todayCount = await this._getTodayCount(joined);
      return Response.json({ ok: true, onlineCount: joined, todayCount });
    }

    const url = new URL(request.url);
    const room = (url.searchParams.get('room') || 'island-1').slice(0, 32);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const session = {
      id: crypto.randomUUID().replace(/-/g, '').slice(0, 12),
      room,
      joined: false,
      active: false,
      name: '윤슬다이버',
      cfg: {},
      space: 'public',
      pose: sanitizePose({}),
      lastPoseAt: 0,
      lastProfileAt: 0,
      chatTimes: [],
      lastChatText: '',
      lastChatAt: 0,
      connectedAt: Date.now()
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(session);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    if (typeof rawMessage !== 'string' || rawMessage.length > 2048) return;

    let msg;
    try {
      msg = JSON.parse(rawMessage);
    } catch (e) {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;

    let session;
    try {
      session = ws.deserializeAttachment();
    } catch (e) {
      return;
    }
    if (!session) return;

    const now = Date.now();
    const maxPlayers = Math.max(2, parseInt(this.env.MAX_PLAYERS || '50', 10) || 50);

    if (msg.t === 'join') {
      const others = this._getJoinedSessions(ws);
      if (others.length >= maxPlayers) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'room_full',
            room: session.room,
            nextRoom: nextRoomName(session.room)
          })
        );
        try {
          ws.close(4001, 'room_full');
        } catch (e) {
          // 무시
        }
        return;
      }

      session.joined = true;
      session.active = Boolean(msg.active);
      session.name = sanitizeName(msg.name);
      session.cfg = sanitizeCfg(msg.cfg);
      session.space = sanitizeSpace(msg.space);
      if (msg.pose) session.pose = sanitizePose(msg.pose);
      ws.serializeAttachment(session);

      const onlineCount = others.length + 1;
      const todayCount = await this._recordVisitAndGetTodayCount(msg.visitToken, onlineCount);
      const shells = await this._loadRoomShells(now);
      const peers = [];
      for (const { session: peerSession } of others) {
        if (peerSession.active) {
          peers.push(publicPeerView(peerSession));
        }
      }

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'welcome',
          id: session.id,
          room: session.room,
          onlineCount,
          todayCount,
          peers,
          shells
        })
      );

      if (session.active) {
        this._broadcast(
          {
            t: 'peer_join',
            peer: publicPeerView(session),
            onlineCount,
            todayCount
          },
          null,
          ws
        );
      } else {
        this._broadcast({ t: 'presence', onlineCount, todayCount }, null, ws);
      }
      return;
    }

    if (!session.joined) return;

    if (msg.t === 'profile') {
      if (now - session.lastProfileAt < 300 && session.active === Boolean(msg.active)) {
        return;
      }
      session.lastProfileAt = now;
      const wasActive = session.active;
      if (typeof msg.active === 'boolean') session.active = msg.active;
      if (msg.name !== undefined) session.name = sanitizeName(msg.name);
      if (msg.cfg !== undefined) session.cfg = sanitizeCfg(msg.cfg);
      if (msg.space !== undefined) session.space = sanitizeSpace(msg.space);
      if (msg.pose !== undefined) session.pose = sanitizePose(msg.pose);
      ws.serializeAttachment(session);

      const onlineCount = this._getJoinedSessions().length;
      const todayCount = await this._getTodayCount(onlineCount);
      if (!wasActive && session.active) {
        this._broadcast(
          {
            t: 'peer_join',
            peer: publicPeerView(session),
            onlineCount,
            todayCount
          },
          null,
          ws
        );
      } else if (session.active) {
        this._broadcast(
          {
            t: 'peer_profile',
            id: session.id,
            name: session.name,
            cfg: session.cfg
          },
          null,
          ws
        );
      }
      return;
    }

    if (msg.t === 'pose') {
      if (now - session.lastPoseAt < 70) return;
      session.lastPoseAt = now;

      const prevSpace = session.space;
      const nextSpace = sanitizeSpace(msg.s || session.space);
      session.space = nextSpace;
      if (nextSpace !== 'my_sanctuary') {
        session.pose = sanitizePose(msg);
      }
      ws.serializeAttachment(session);

      if (!session.active) return;

      if (prevSpace !== nextSpace) {
        this._broadcast(
          {
            t: 'peer_space',
            id: session.id,
            space: nextSpace,
            pose: nextSpace === 'my_sanctuary' ? null : session.pose
          },
          null,
          ws
        );
        return;
      }

      if (nextSpace === 'my_sanctuary') return;

      this._broadcast(
        Object.assign({ t: 'peer_pose', id: session.id, s: nextSpace }, session.pose),
        peer => peer.space === nextSpace,
        ws
      );
      return;
    }

    if (msg.t === 'chat') {
      const recent = (session.chatTimes || []).filter(ts => now - ts < 10000);
      const tooFast = now - (session.lastChatAt || 0) < 900;
      const tooMany = recent.length >= 5;

      const rawText = String(msg.text || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const sliced = Array.from(rawText).slice(0, 40).join('');
      const isEmote = Boolean(msg.isEmote);
      const emote = VALID_EMOTES.has(msg.emote) ? msg.emote : 'wave';

      const duplicateSpam =
        !isEmote &&
        sliced.length > 0 &&
        sliced === session.lastChatText &&
        now - (session.lastChatAt || 0) < 3000;

      if (tooFast || tooMany || duplicateSpam) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'rate_limit',
            msg: duplicateSpam
              ? '같은 말은 잠시 뒤에 다시 보낼 수 있어요 🫧'
              : '조금만 천천히 이야기해 주세요 🫧'
          })
        );
        return;
      }

      if (!sliced && !isEmote) return;

      if (sliced && hasProfanity(sliced)) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'profanity_blocked',
            msg: '욕설·비속어·약어는 채팅에 입력할 수 없어요 🫧'
          })
        );
        return;
      }

      const filtered = filterChat(sliced);
      recent.push(now);
      session.chatTimes = recent;
      session.lastChatAt = now;
      if (!isEmote) session.lastChatText = sliced;
      ws.serializeAttachment(session);

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'chat_ack',
          text: filtered.text,
          emote,
          isEmote,
          flagged: filtered.flagged
        })
      );

      if (!session.active || session.space === 'my_sanctuary') return;

      this._broadcast(
        {
          t: 'peer_chat',
          id: session.id,
          name: session.name,
          text: filtered.text,
          emote,
          isEmote
        },
        peer => peer.space === session.space,
        ws
      );
      return;
    }

    if (msg.t === 'friend_req' || msg.t === 'friend_res') {
      if (now - (session.lastFriendAt || 0) < 600) return;
      session.lastFriendAt = now;
      ws.serializeAttachment(session);

      const toId = typeof msg.toId === 'string' ? msg.toId.slice(0, 24) : '';
      const toName = typeof msg.toName === 'string' ? sanitizeName(msg.toName) : '';
      if (!toId && !toName) return;

      const others = this._getJoinedSessions(ws);
      const target = others.find(
        ({ session: s }) => (toId && s.id === toId) || (!toId && toName && s.name === toName)
      );
      if (!target) return;

      if (msg.t === 'friend_req') {
        this._safeSend(
          target.ws,
          JSON.stringify({
            t: 'friend_req_in',
            fromId: session.id,
            fromName: session.name,
            space: session.space
          })
        );
      } else {
        this._safeSend(
          target.ws,
          JSON.stringify({
            t: 'friend_res_in',
            fromId: session.id,
            fromName: session.name,
            space: session.space,
            accepted: Boolean(msg.accepted)
          })
        );
      }
      return;
    }

    if (msg.t === 'shell_drop') {
      if (now - (session.lastShellAt || 0) < 280) return;
      session.lastShellAt = now;
      ws.serializeAttachment(session);

      const cleanId =
        String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) ||
        `sh_${now.toString(36)}_${session.id.slice(0, 4)}`;
      const rawMsg = String(msg.message || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const slicedMsg = Array.from(rawMsg).slice(0, 80).join('');
      if (slicedMsg && hasProfanity(slicedMsg)) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'profanity_blocked',
            msg: '욕설·비속어·약어는 조개편지에 쓸 수 없어요 🐚'
          })
        );
        return;
      }
      const cleanMsg = slicedMsg;
      const kindIndex = cleanMsg ? 0 : Math.max(0, Math.min(4, Math.floor(Number(msg.kindIndex) || 0)));

      const shell = {
        id: cleanId,
        kindIndex,
        x: clampNum(msg.x, -25, 25, 0),
        z: clampNum(msg.z, -25, 25, 10),
        rotY: clampNum(msg.rotY, -6.5, 6.5, 0),
        message: cleanMsg,
        author: cleanMsg ? session.name : '',
        isRead: false,
        readAt: 0,
        createdAt: now
      };

      const shells = await this._loadRoomShells(now);
      const dupIdx = shells.findIndex(s => s && s.id === cleanId);
      if (dupIdx >= 0) shells.splice(dupIdx, 1);
      if (shells.length >= 120) {
        let rmIdx = shells.findIndex(s => !s.message || s.isRead);
        if (rmIdx < 0) rmIdx = 0;
        shells.splice(rmIdx, 1);
      }
      shells.push(shell);
      await this._saveRoomShells();

      this._broadcast({ t: 'shell_drop', shell }, null, ws);
      return;
    }

    if (msg.t === 'shell_pickup') {
      if (now - (session.lastShellAt || 0) < 120) return;
      session.lastShellAt = now;
      ws.serializeAttachment(session);

      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
      if (!cleanId) return;

      const shells = await this._loadRoomShells(now);
      const idx = shells.findIndex(s => s && s.id === cleanId);
      if (idx >= 0) {
        shells.splice(idx, 1);
        await this._saveRoomShells();
      }
      this._broadcast({ t: 'shell_pickup', id: cleanId }, null, ws);
      return;
    }

    if (msg.t === 'shell_read') {
      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
      if (!cleanId) return;

      const shells = await this._loadRoomShells(now);
      const target = shells.find(s => s && s.id === cleanId);
      if (target && !target.isRead) {
        target.isRead = true;
        target.readAt = now;
        await this._saveRoomShells();
      }
      this._broadcast({ t: 'shell_read', id: cleanId }, null, ws);
    }
  }

  async _handleDisconnect(ws) {
    let session = null;
    try {
      session = ws.deserializeAttachment();
    } catch (e) {
      // 무시
    }
    const remaining = this._getJoinedSessions(ws);
    if (session && session.joined) {
      session.joined = false;
      try {
        ws.serializeAttachment(session);
      } catch (e) {
        // 무시
      }
      const todayCount = await this._getTodayCount(remaining.length);
      const msg = JSON.stringify({
        t: 'peer_leave',
        id: session.id,
        onlineCount: remaining.length,
        todayCount
      });
      for (const { ws: peerWs } of remaining) {
        this._safeSend(peerWs, msg);
      }
    }
  }

  async webSocketClose(ws, code, reason) {
    await this._handleDisconnect(ws);
    try {
      ws.close(code || 1000, reason || 'bye');
    } catch (e) {
      // 무시
    }
  }

  async webSocketError(ws) {
    await this._handleDisconnect(ws);
    try {
      ws.close(1011, 'error');
    } catch (e) {
      // 무시
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }

    if (url.pathname === '/health') {
      return Response.json(
        { ok: true, service: 'mulseom-realtime', env: env.ENV_NAME || 'unknown' },
        { headers: corsHeaders(origin, env) }
      );
    }

    if (url.pathname === '/ws' || url.pathname === '/room') {
      if (!isOriginAllowed(origin, env)) {
        return new Response('Forbidden origin', { status: 403 });
      }
      const rawRoom = (url.searchParams.get('room') || 'island-1')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32) || 'island-1';
      const id = env.ROOMS.idFromName(rawRoom);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    return new Response('Mulseom Realtime Server', {
      status: 200,
      headers: corsHeaders(origin, env)
    });
  }
};
