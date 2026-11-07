import { DurableObject } from 'cloudflare:workers';
import {
  ALLOWED_SPEECH_SET,
  filterChat,
  filterName,
  validateShellLetter
} from './chat-filter.js';
import {
  handleAuthRoutes,
  recordDailyVisitInDb,
  addDailyStayInDb,
  resetDailyVisitorsInDb,
  getAdminDbStats,
  verifyMemberToken
} from './auth.js';

const SHELL_TTL_MS = 24 * 60 * 60 * 1000; // 24시간 뒤 자동 삭제
const VISIT_RESET_EPOCH = 2; // 방문자 카운터 초기화 에포크
const SHELL_LETTER_COOLDOWN_MS = 20 * 1000; // 편지 작성 최소 간격 20초
const SHELL_LETTER_WINDOW_MS = 10 * 60 * 1000; // 10분 내 최대 5회
const SHELL_LETTER_MAX_PER_WINDOW = 5;
const AUTO_HIDE_REPORT_COUNT = 2; // 서로 다른 이용자 2명 이상 신고 시 즉시 자동 숨김 보호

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

const VALID_REPORT_REASONS = new Map([
  ['profanity', '욕설·비속어'],
  ['sexual', '음담패설·성희롱'],
  ['contact_ad', '연락처·SNS·광고'],
  ['harassment_spam', '혐오·괴롭힘·도배']
]);

const CFG_KEYS = [
  'hairStyle',
  'hairColor',
  'eyeStyle',
  'skin',
  'outfit',
  'headgear',
  'floatie',
  'buddySpeciesId'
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
      const v = raw[k].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      if (v || k === 'buddySpeciesId') out[k] = v;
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
  const sw = typeof p.sw === 'string' ? p.sw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : '';
  const sm = sw ? (Number(p.sm) === 2 ? 2 : 1) : 0;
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
    st: VALID_SWIM_STYLES.has(st) ? st : 'breaststroke',
    // 함께 유영·동행 중인 바다 생물 종류(id) 및 실시간 물고기 좌표
    sw,
    sm,
    fx: sw ? clampNum(p.fx, -450, 450, 0) : 0,
    fy: sw ? clampNum(p.fy, -120, 80, -1.5) : 0,
    fz: sw ? clampNum(p.fz, -450, 450, 0) : 0,
    fr: sw ? clampNum(p.fr, -6.5, 6.5, 0) : 0
  };
}

function publicPeerView(session) {
  return {
    id: session.id,
    name: session.name,
    cfg: session.cfg,
    space: session.space,
    m: session.member ? 1 : 0,
    pose: session.space === 'my_sanctuary' ? null : session.pose
  };
}

function publicShellView(sh) {
  const createdAt = Number(sh.createdAt) || Date.now();
  return {
    id: sh.id,
    kindIndex: Number(sh.kindIndex) || 0,
    x: Number(sh.x) || 0,
    z: Number(sh.z) || 0,
    rotY: Number(sh.rotY) || 0,
    message: sh.message ? String(sh.message) : '',
    author: sh.author ? String(sh.author) : '',
    createdAt,
    expiresAt: createdAt + SHELL_TTL_MS
  };
}

function adminShellView(sh, now = Date.now()) {
  const createdAt = Number(sh.createdAt) || now;
  const reports = Array.isArray(sh.reports) ? sh.reports : [];
  return {
    id: sh.id,
    message: sh.message ? String(sh.message) : '',
    author: sh.author ? String(sh.author) : '익명',
    createdAt,
    expiresAt: createdAt + SHELL_TTL_MS,
    remainMin: Math.max(0, Math.ceil((createdAt + SHELL_TTL_MS - now) / 60000)),
    hidden: Boolean(sh.hidden),
    reportCount: reports.length,
    reasons: Array.from(new Set(reports.map(r => r && r.label).filter(Boolean)))
  };
}

function safeTimingEqual(a, b) {
  const enc = new TextEncoder();
  const bufA = enc.encode(String(a || ''));
  const bufB = enc.encode(String(b || ''));
  if (bufA.byteLength === 0 || bufA.byteLength !== bufB.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < bufA.byteLength; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

const CHANNEL_DEFS = [
  { id: 'island-1', num: 1, name: '채널 1 · 윤슬 해변', desc: '윤슬이 반짝이는 따스한 기본 해변' },
  { id: 'island-2', num: 2, name: '채널 2 · 산호 여울', desc: '형형색색 산호와 물고기가 모이는 여울' },
  { id: 'island-3', num: 3, name: '채널 3 · 달빛 파도', desc: '잔잔한 파도 소리와 함께 쉬는 바다' },
  { id: 'island-4', num: 4, name: '채널 4 · 별모래 만', desc: '별모래와 무지개 자개가 빛나는 해변' },
  { id: 'island-5', num: 5, name: '채널 5 · 고요한 심해', desc: '조용히 혼자만의 물멍을 즐기는 바다' }
];

let _channelSnapshotCache = { at: 0, payload: null };
let _lastMetamoaPushAt = 0;

async function getChannelSnapshot(env, forceRefresh = false) {
  const now = Date.now();
  const cacheTtl = forceRefresh ? 3000 : 10000;
  if (_channelSnapshotCache.payload && now - _channelSnapshotCache.at < cacheTtl) {
    return _channelSnapshotCache.payload;
  }
  const maxPlayers = Math.max(2, parseInt(env.MAX_PLAYERS || '50', 10) || 50);
  const channels = await Promise.all(
    CHANNEL_DEFS.map(async ch => {
      try {
        const id = env.ROOMS.idFromName(ch.id);
        const stub = env.ROOMS.get(id);
        const res = await stub.fetch('https://internal/internal/count');
        const data = await res.json();
        return {
          id: ch.id,
          num: ch.num,
          name: ch.name,
          desc: ch.desc,
          onlineCount: Math.max(0, Math.floor(Number(data && data.onlineCount) || 0)),
          maxPlayers
        };
      } catch (e) {
        return {
          id: ch.id,
          num: ch.num,
          name: ch.name,
          desc: ch.desc,
          onlineCount: 0,
          maxPlayers
        };
      }
    })
  );
  const totalOnline = channels.reduce((sum, c) => sum + (c.onlineCount || 0), 0);
  const payload = {
    ok: true,
    maxPlayers,
    totalOnline,
    channels
  };
  _channelSnapshotCache = { at: now, payload };
  return payload;
}

async function verifyMetamoaSignature(secret, timestamp, rawBody, signatureHeader) {
  if (!secret || !timestamp || !signatureHeader) return false;
  const sigPrefix = 'sha256=';
  const sigHex = signatureHeader.startsWith(sigPrefix)
    ? signatureHeader.slice(sigPrefix.length).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sigHex)) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signedBuf = await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${rawBody}`));
  const computedHex = Array.from(new Uint8Array(signedBuf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return safeTimingEqual(computedHex, sigHex);
}

async function pushLiveCountToMetamoa(env) {
  if (String(env.ENV_NAME || '') !== 'production') return { skipped: 'not_production' };
  const spaceId = String(env.METAMOA_SPACE_ID || '').trim();
  const apiKey = String(env.METAMOA_KEY || '').trim();
  if (!spaceId || !apiKey) return { skipped: 'missing_credentials' };

  const now = Date.now();
  if (now - _lastMetamoaPushAt < 9 * 60 * 1000 + 15000) {
    return { skipped: 'too_soon' };
  }

  const snap = await getChannelSnapshot(env, true);
  const count = Math.max(0, Math.min(100000, Math.floor(Number(snap && snap.totalOnline) || 0)));
  _lastMetamoaPushAt = now;

  const res = await fetch(`https://metamoa.com/api/live/${encodeURIComponent(spaceId)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ count })
  });
  return { ok: res.status === 204 || res.ok, status: res.status, count };
}

function nextRoomName(room) {
  const m = /^([a-z0-9_-]+?)-(\d+)$/i.exec(room || 'island-1');
  if (!m) return 'island-2';
  const nextNum = Math.min(CHANNEL_DEFS.length, parseInt(m[2], 10) + 1);
  return `${m[1]}-${nextNum}`;
}

function getKstDateKey() {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  return kst.toISOString().slice(0, 10);
}

function isOriginAllowed(origin, env) {
  const isDev = String(env.ENV_NAME || '') === 'development';
  if (!origin || origin === 'null') {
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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin'
  };
}

export class MulseomRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this._todayStats = null;
    this._roomShells = null;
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
    // 생성 후 24시간(SHELL_TTL_MS)이 지난 조개편지·장식은 서버에서 자동 만료 삭제
    this._roomShells = this._roomShells.filter(sh => {
      if (!sh || typeof sh.id !== 'string') return false;
      const createdAt = Number(sh.createdAt) || now;
      return now - createdAt < SHELL_TTL_MS;
    });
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

  _buildAdminSummary(shells, now = Date.now()) {
    const letters = shells
      .filter(sh => sh && sh.message)
      .map(sh => adminShellView(sh, now))
      .sort((a, b) => {
        if ((b.reportCount > 0) !== (a.reportCount > 0)) return b.reportCount > 0 ? 1 : -1;
        if (b.reportCount !== a.reportCount) return b.reportCount - a.reportCount;
        return b.createdAt - a.createdAt;
      });
    const ornamentCount = shells.filter(sh => sh && !sh.message).length;
    return { letters, ornamentCount };
  }

  async _handleAdminAction(body) {
    const now = Date.now();
    const shells = await this._loadRoomShells(now);
    const action = String((body && body.action) || 'list');
    const targetId = String((body && body.id) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);

    if (action === 'hide' && targetId) {
      const target = shells.find(s => s && s.id === targetId);
      if (target && !target.hidden) {
        target.hidden = true;
        await this._saveRoomShells();
        this._broadcast({ t: 'shell_hide', id: targetId });
      }
    } else if (action === 'unhide' && targetId) {
      const target = shells.find(s => s && s.id === targetId);
      if (target && target.hidden) {
        target.hidden = false;
        await this._saveRoomShells();
        this._broadcast({ t: 'shell_drop', shell: publicShellView(target) });
      }
    } else if (action === 'delete' && targetId) {
      const idx = shells.findIndex(s => s && s.id === targetId);
      if (idx >= 0) {
        shells.splice(idx, 1);
        await this._saveRoomShells();
        this._broadcast({ t: 'shell_pickup', id: targetId });
      }
    } else if (action === 'clear_reported') {
      const removedIds = [];
      for (let i = shells.length - 1; i >= 0; i--) {
        const sh = shells[i];
        if (sh && sh.message && ((Array.isArray(sh.reports) && sh.reports.length > 0) || sh.hidden)) {
          removedIds.push(sh.id);
          shells.splice(i, 1);
        }
      }
      if (removedIds.length > 0) {
        await this._saveRoomShells();
        for (const id of removedIds) {
          this._broadcast({ t: 'shell_pickup', id });
        }
      }
    } else if (action === 'reset_visitors') {
      const joinedCount = this._getJoinedSessions().length;
      const dateKey = getKstDateKey();
      this._todayStats = {
        date: dateKey,
        epoch: VISIT_RESET_EPOCH,
        count: joinedCount,
        tokens: []
      };
      try {
        await this.ctx.storage.put('daily_visits', this._todayStats);
      } catch (e) {
        // 무시
      }
      this._broadcast({
        t: 'presence',
        onlineCount: joinedCount,
        todayCount: Math.max(1, joinedCount)
      });
    }

    const summary = this._buildAdminSummary(shells, now);
    const joinedSessions = this._getJoinedSessions();
    const joinedNow = joinedSessions.length;
    const onlineTokens = [];
    for (const { ws: peerWs, session: peerSess } of joinedSessions) {
      if (peerSess && (peerSess.visitToken || peerSess.id)) {
        onlineTokens.push(String(peerSess.visitToken || peerSess.id));
      }
      if (action !== 'reset_visitors') {
        await this._flushSessionStay(peerWs, peerSess, now, true);
      }
    }
    const todayCount = await this._getTodayCount(joinedNow);
    return Response.json({
      ok: true,
      onlineCount: joinedNow,
      todayCount,
      onlineTokens,
      shells: summary.letters,
      letters: summary.letters,
      ornamentCount: summary.ornamentCount
    });
  }

  async _flushSessionStay(ws, session, now = Date.now(), force = false) {
    if (!session || !session.joined) return;
    const lastFlush = Number(session.lastStayFlushedAt) || Number(session.connectedAt) || now;
    const elapsedMs = now - lastFlush;
    if (!force && elapsedMs < 25000) return;
    const deltaSec = Math.max(0, Math.min(600, Math.round(elapsedMs / 1000)));
    session.lastStayFlushedAt = now;
    try {
      ws.serializeAttachment(session);
    } catch (e) {
      // 무시
    }
    if (deltaSec > 0) {
      await addDailyStayInDb(
        this.env,
        getKstDateKey(),
        session.visitToken || session.id,
        deltaSec,
        {
          room: session.room || 'island-1',
          nickname: session.name || '',
          isMember: Boolean(session.member)
        }
      );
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

  _ensureUniqueRoomName(rawName, excludeWs = null) {
    const base = sanitizeName(rawName);
    const taken = new Set();
    for (const { session: peer } of this._getJoinedSessions(excludeWs)) {
      if (peer && peer.name) taken.add(String(peer.name).trim());
    }
    if (!taken.has(base)) return base;
    for (let n = 2; n <= 99; n++) {
      const suffix = String(n);
      const maxBaseLen = Math.max(2, 12 - suffix.length);
      const candidate = base.slice(0, maxBaseLen) + suffix;
      if (!taken.has(candidate)) return candidate;
    }
    return base.slice(0, 9) + Math.floor(100 + Math.random() * 900);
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
    if (this._todayStats && this._todayStats.date === dateKey && this._todayStats.epoch === VISIT_RESET_EPOCH) {
      return this._todayStats;
    }
    let stats = null;
    try {
      stats = await this.ctx.storage.get('daily_visits');
    } catch (e) {
      stats = null;
    }
    if (
      !stats ||
      stats.date !== dateKey ||
      stats.epoch !== VISIT_RESET_EPOCH ||
      typeof stats.count !== 'number' ||
      !Array.isArray(stats.tokens)
    ) {
      stats = { date: dateKey, epoch: VISIT_RESET_EPOCH, count: 0, tokens: [] };
      try {
        await this.ctx.storage.put('daily_visits', stats);
      } catch (e) {
        // 무시
      }
    }
    this._todayStats = stats;
    return stats;
  }

  async _recordVisitAndGetTodayCount(visitToken, currentOnline, roomName = 'island-1', meta = {}) {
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
    const dbCount = await recordDailyVisitInDb(
      this.env,
      stats.date,
      cleanToken || `anon_${Date.now()}`,
      roomName,
      meta
    );
    if (typeof dbCount === 'number' && dbCount > stats.count) {
      stats.count = dbCount;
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
    const url = new URL(request.url);
    if (url.pathname === '/internal/admin') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      return this._handleAdminAction(body);
    }

    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      const joined = this._getJoinedSessions().length;
      if (url.pathname === '/internal/count') {
        const memToday = this._todayStats && typeof this._todayStats.count === 'number'
          ? Math.max(this._todayStats.count, joined)
          : joined;
        return Response.json({ ok: true, onlineCount: joined, todayCount: memToday });
      }
      const todayCount = await this._getTodayCount(joined);
      return Response.json({ ok: true, onlineCount: joined, todayCount });
    }

    const room = (url.searchParams.get('room') || 'island-1').slice(0, 32);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const session = {
      id: crypto.randomUUID().replace(/-/g, '').slice(0, 12),
      visitToken: '',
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
      shellLetterTimes: [],
      lastShellLetterAt: 0,
      lastShellLetterText: '',
      connectedAt: Date.now(),
      lastStayFlushedAt: Date.now()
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
      session.connectedAt = now;
      session.lastStayFlushedAt = now;
      session.member = await verifyMemberToken(this.env, msg.auth);
      session.visitToken = typeof msg.visitToken === 'string'
        ? msg.visitToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
        : session.id;
      session.active = Boolean(msg.active);
      session.name = this._ensureUniqueRoomName(sanitizeName(msg.name), ws);
      session.cfg = sanitizeCfg(msg.cfg);
      session.space = sanitizeSpace(msg.space);
      if (msg.pose) session.pose = sanitizePose(msg.pose);
      ws.serializeAttachment(session);

      const onlineCount = others.length + 1;
      const todayCount = await this._recordVisitAndGetTodayCount(
        session.visitToken,
        onlineCount,
        session.room || 'island-1',
        { nickname: session.name, isMember: Boolean(session.member) }
      );
      const allShells = await this._loadRoomShells(now);
      const visibleShells = allShells.filter(s => s && !s.hidden).map(publicShellView);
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
          yourName: session.name,
          room: session.room,
          serverNow: now,
          onlineCount,
          todayCount,
          peers,
          shells: visibleShells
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
      if (typeof msg.auth === 'string') {
        session.member = await verifyMemberToken(this.env, msg.auth);
      }
      if (typeof msg.active === 'boolean') session.active = msg.active;
      if (msg.name !== undefined) {
        const requestedName = sanitizeName(msg.name);
        const assignedName = this._ensureUniqueRoomName(requestedName, ws);
        session.name = assignedName;
        if (assignedName !== requestedName) {
          this._safeSend(ws, JSON.stringify({ t: 'name_assigned', name: assignedName }));
        }
      }
      if (msg.cfg !== undefined) session.cfg = sanitizeCfg(msg.cfg);
      if (msg.space !== undefined) session.space = sanitizeSpace(msg.space);
      if (msg.pose !== undefined) session.pose = sanitizePose(msg.pose);
      ws.serializeAttachment(session);
      this._flushSessionStay(ws, session, now, false).catch(() => {});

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
            cfg: session.cfg,
            m: session.member ? 1 : 0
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
      this._flushSessionStay(ws, session, now, false).catch(() => {});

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

    // 자유 채팅 폐지: 지정된 7가지 '말하기' 문구 또는 순수 모션(빈 문자열)만 허용
    if (msg.t === 'chat') {
      const recent = (session.chatTimes || []).filter(ts => now - ts < 10000);
      const tooFast = now - (session.lastChatAt || 0) < 900;
      const tooMany = recent.length >= 5;

      const rawText = String(msg.text || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const isEmote = Boolean(msg.isEmote);
      const emote = VALID_EMOTES.has(msg.emote) ? msg.emote : 'wave';

      if (!rawText && !isEmote) return;

      // 지정된 7가지 말하기 문구 외의 자유 입력 문자열은 서버에서 전면 차단
      if (rawText && !ALLOWED_SPEECH_SET.has(rawText)) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'speech_restricted',
            msg: '말하기 메뉴의 인사말만 선택할 수 있어요.'
          })
        );
        return;
      }

      const duplicateSpam =
        !isEmote &&
        rawText.length > 0 &&
        rawText === session.lastChatText &&
        now - (session.lastChatAt || 0) < 2500;

      if (tooFast || tooMany || duplicateSpam) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'rate_limit',
            msg: '조금만 천천히 말해 주세요.'
          })
        );
        return;
      }

      const filtered = filterChat(rawText);
      recent.push(now);
      session.chatTimes = recent;
      session.lastChatAt = now;
      if (rawText) session.lastChatText = rawText;
      ws.serializeAttachment(session);

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'chat_ack',
          text: filtered.text,
          emote,
          isEmote,
          flagged: false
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

    // 쓰다듬기·선물 같은 순간 행동을 같은 공간 다이버에게 실시간 공유
    if (msg.t === 'act') {
      if (now - (session.lastActAt || 0) < 300) return;
      session.lastActAt = now;
      ws.serializeAttachment(session);
      if (!session.active || session.space === 'my_sanctuary') return;
      const f = typeof msg.f === 'string' ? msg.f.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : '';
      if (!f) return;
      this._broadcast(
        { t: 'peer_act', id: session.id, a: msg.a === 'gift' ? 'gift' : 'pet', f },
        peer => peer.space === session.space,
        ws
      );
      return;
    }

    if (msg.t === 'friend_req' || msg.t === 'friend_res') {
      if (now - (session.lastFriendAt || 0) < 600) return;
      session.lastFriendAt = now;
      ws.serializeAttachment(session);

      // 친구 추가는 소셜 로그인 회원끼리만 가능 (방문자는 보내지도 받지도 못함)
      if (!session.member) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'friend_member_only',
            msg: '친구 추가는 소셜 로그인한 다이버끼리만 할 수 있어요.'
          })
        );
        return;
      }

      const toId = typeof msg.toId === 'string' ? msg.toId.slice(0, 24) : '';
      const toName = typeof msg.toName === 'string' ? sanitizeName(msg.toName) : '';
      if (!toId && !toName) return;

      const others = this._getJoinedSessions(ws);
      const target = others.find(
        ({ session: s }) => (toId && s.id === toId) || (!toId && toName && s.name === toName)
      );
      if (!target) return;
      if (!target.session.member) return;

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

      const cleanId =
        String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) ||
        `sh_${now.toString(36)}_${session.id.slice(0, 4)}`;
      const rawMsg = String(msg.message || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      let cleanMsg = '';
      if (rawMsg) {
        const validation = validateShellLetter(rawMsg);
        if (!validation.ok) {
          ws.serializeAttachment(session);
          this._safeSend(
            ws,
            JSON.stringify({
              t: 'notice',
              code: validation.code || 'shell_blocked',
              shellRejectedId: cleanId,
              msg: validation.reason
            })
          );
          return;
        }

        // 조개편지 도배 제한: 최소 20초 간격 & 10분당 최대 5회 & 동일 문구 반복 금지
        const recentLetters = (session.shellLetterTimes || []).filter(
          ts => now - ts < SHELL_LETTER_WINDOW_MS
        );
        const letterTooFast = now - (session.lastShellLetterAt || 0) < SHELL_LETTER_COOLDOWN_MS;
        const letterTooMany = recentLetters.length >= SHELL_LETTER_MAX_PER_WINDOW;
        const shellsNow = await this._loadRoomShells(now);
        const authorKey = session.visitToken || session.id;
        const duplicateLetter =
          validation.text === session.lastShellLetterText ||
          shellsNow.some(
            s => s && !s.hidden && s.authorKey === authorKey && s.message === validation.text
          );

        if (letterTooFast || letterTooMany || duplicateLetter) {
          ws.serializeAttachment(session);
          const remainSec = Math.max(
            1,
            Math.ceil((SHELL_LETTER_COOLDOWN_MS - (now - (session.lastShellLetterAt || 0))) / 1000)
          );
          const rateMsg = duplicateLetter
            ? '같은 내용의 조개편지는 반복해서 남길 수 없어요.'
            : letterTooFast
              ? `조개편지는 ${remainSec}초 뒤에 다시 남길 수 있어요.`
              : '조개편지를 너무 자주 남겼어요. 잠시 후 다시 이용해 주세요.';
          this._safeSend(
            ws,
            JSON.stringify({
              t: 'notice',
              code: 'shell_rate_limit',
              shellRejectedId: cleanId,
              msg: rateMsg
            })
          );
          return;
        }

        recentLetters.push(now);
        session.shellLetterTimes = recentLetters;
        session.lastShellLetterAt = now;
        session.lastShellLetterText = validation.text;
        cleanMsg = validation.text;
      }

      ws.serializeAttachment(session);

      const kindIndex = cleanMsg ? 0 : Math.max(0, Math.min(4, Math.floor(Number(msg.kindIndex) || 0)));
      const shell = {
        id: cleanId,
        kindIndex,
        x: clampNum(msg.x, -25, 25, 0),
        z: clampNum(msg.z, -25, 25, 10),
        rotY: clampNum(msg.rotY, -6.5, 6.5, 0),
        message: cleanMsg,
        author: cleanMsg ? session.name : '',
        authorKey: session.visitToken || session.id,
        hidden: false,
        reports: [],
        createdAt: now
      };

      const shells = await this._loadRoomShells(now);
      const dupIdx = shells.findIndex(s => s && s.id === cleanId);
      if (dupIdx >= 0) shells.splice(dupIdx, 1);
      if (shells.length >= 120) {
        let rmIdx = shells.findIndex(s => !s.message);
        if (rmIdx < 0) rmIdx = 0;
        shells.splice(rmIdx, 1);
      }
      shells.push(shell);
      await this._saveRoomShells();

      const pubShell = publicShellView(shell);
      this._safeSend(ws, JSON.stringify({ t: 'shell_drop_ack', shell: pubShell }));
      this._broadcast({ t: 'shell_drop', shell: pubShell }, null, ws);
      return;
    }

    if (msg.t === 'shell_pickup') {
      if (now - (session.lastShellAt || 0) < 120) return;
      session.lastShellAt = now;
      ws.serializeAttachment(session);

      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
      if (!cleanId) return;

      const shells = await this._loadRoomShells(now);
      const target = shells.find(s => s && s.id === cleanId);
      if (!target) return;

      // 편지가 담긴 가리비는 작성자 본인만 직접 수거 가능 (타인의 편지는 24시간 유지 또는 신고/운영자 처리)
      const requesterKey = session.visitToken || session.id;
      if (target.message && target.authorKey && target.authorKey !== requesterKey) {
        return;
      }

      const idx = shells.indexOf(target);
      if (idx >= 0) {
        shells.splice(idx, 1);
        await this._saveRoomShells();
      }
      this._broadcast({ t: 'shell_pickup', id: cleanId }, null, ws);
      return;
    }

    if (msg.t === 'shell_report') {
      if (now - (session.lastReportAt || 0) < 500) return;
      session.lastReportAt = now;
      ws.serializeAttachment(session);

      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
      if (!cleanId) return;

      const reasonKey = VALID_REPORT_REASONS.has(msg.reason) ? msg.reason : 'profanity';
      const reasonLabel = VALID_REPORT_REASONS.get(reasonKey);
      const reporterKey = session.visitToken || session.id;

      const shells = await this._loadRoomShells(now);
      const target = shells.find(s => s && s.id === cleanId && s.message);
      if (!target) {
        this._safeSend(ws, JSON.stringify({ t: 'shell_report_ack', id: cleanId, ok: true }));
        return;
      }

      if (!Array.isArray(target.reports)) target.reports = [];
      const alreadyReported = target.reports.some(r => r && r.key === reporterKey);
      if (!alreadyReported) {
        target.reports.push({
          key: reporterKey,
          reason: reasonKey,
          label: reasonLabel,
          by: session.name,
          at: now
        });
        if (target.reports.length >= AUTO_HIDE_REPORT_COUNT && !target.hidden) {
          target.hidden = true;
          this._broadcast({ t: 'shell_hide', id: cleanId });
        }
        await this._saveRoomShells();
      }

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'shell_report_ack',
          id: cleanId,
          ok: true,
          autoHidden: Boolean(target.hidden)
        })
      );
      return;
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
      await this._flushSessionStay(ws, session, Date.now(), true);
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

    // 메타모아(metamoa.com) 접속자 수 API (live_api):
    // 지금 함께 있는 실제 접속자 수(모든 방 합계, 봇·테스트·개인정보 제외)만 응답
    if (
      (url.pathname === '/api/online' || url.pathname === '/api/live' || url.pathname === '/live') &&
      request.method === 'GET'
    ) {
      const snap = await getChannelSnapshot(env, false);
      const count = Math.max(0, Math.min(100000, Math.floor(Number(snap && snap.totalOnline) || 0)));
      const accept = String(request.headers.get('Accept') || '').toLowerCase();
      const format = String(url.searchParams.get('format') || '').toLowerCase();
      const pubHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cache-Control': 'no-store, max-age=0'
      };
      if (format === 'text' || format === 'number' || url.searchParams.get('raw') === '1' || (accept.includes('text/plain') && !accept.includes('application/json'))) {
        return new Response(String(count), {
          status: 200,
          headers: { ...pubHeaders, 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      return Response.json(
        { count, online: count },
        { status: 200, headers: pubHeaders }
      );
    }

    // 메타모아(metamoa.com) 웹훅 수신 엔드포인트 (등록 심사 결과 · 문의 답 · 일일 통계)
    if (
      (url.pathname === '/api/metamoa-webhook' || url.pathname === '/metamoa-webhook') &&
      request.method === 'POST'
    ) {
      const rawBody = await request.text();
      const timestamp = request.headers.get('X-Metamoa-Timestamp') || '';
      const signature = request.headers.get('X-Metamoa-Signature') || '';
      const eventType = request.headers.get('X-Metamoa-Event') || '';
      const deliveryId = request.headers.get('X-Metamoa-Delivery') || '';
      const webhookSecret = String(env.METAMOA_WEBHOOK_SECRET || '').trim();

      if (webhookSecret) {
        const valid = await verifyMetamoaSignature(webhookSecret, timestamp, rawBody, signature);
        if (!valid) {
          return Response.json({ ok: false, error: 'invalid_signature' }, { status: 401 });
        }
      }

      if (env.DB) {
        try {
          await env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS metamoa_webhooks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              delivery_id TEXT,
              event_type TEXT,
              payload TEXT,
              received_at INTEGER NOT NULL
            )`
          ).run();
          await env.DB.prepare(
            `INSERT INTO metamoa_webhooks (delivery_id, event_type, payload, received_at) VALUES (?, ?, ?, ?)`
          ).bind(
            String(deliveryId).slice(0, 120),
            String(eventType).slice(0, 80),
            String(rawBody).slice(0, 16000),
            Date.now()
          ).run();
        } catch (e) {
          // DB 저장 실패 시에도 웹훅 응답은 200 반환
        }
      }
      return Response.json({ ok: true });
    }

    // 간편 소셜 로그인(카카오·구글·네이버) + 로그인 유저 클라우드 프로필 저장
    if (url.pathname.startsWith('/auth/') || url.pathname.startsWith('/api/')) {
      const authRes = await handleAuthRoutes(request, env, { isOriginAllowed, corsHeaders });
      if (authRes) return authRes;
    }

    // 1인 운영자용 조개편지 신고 조회 · 숨김 · 삭제 관리 API
    if (url.pathname === '/admin/shells' && request.method === 'POST') {
      if (!isOriginAllowed(origin, env)) {
        return Response.json(
          { ok: false, error: '허용되지 않은 도메인 요청이에요.' },
          { status: 403, headers: corsHeaders(origin, env) }
        );
      }
      const adminSecret = String(env.ADMIN_PASSWORD || '').trim();
      if (!adminSecret) {
        return Response.json(
          { ok: false, error: '서버에 운영자 비밀번호(ADMIN_PASSWORD)가 아직 설정되지 않았어요.' },
          { status: 503, headers: corsHeaders(origin, env) }
        );
      }
      const authHeader = request.headers.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!safeTimingEqual(token, adminSecret)) {
        return Response.json(
          { ok: false, error: '운영자 비밀번호가 일치하지 않아요.' },
          { status: 401, headers: corsHeaders(origin, env) }
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      const action = String(body.action || 'list');
      if (action === 'reset_visitors') {
        await resetDailyVisitorsInDb(env, getKstDateKey(), body.scope || 'today');
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/admin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'reset_visitors' })
              });
            } catch (e) {
              // 무시
            }
          })
        );
        _channelSnapshotCache.at = 0;
      }
      const rawRoom = String(body.room || url.searchParams.get('room') || 'island-1')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32) || 'island-1';
      const id = env.ROOMS.idFromName(rawRoom);
      const stub = env.ROOMS.get(id);
      const doRes = await stub.fetch('https://internal/internal/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'reset_visitors' ? { action: 'list' } : body)
      });
      const data = await doRes.json();
      const dbStats = await getAdminDbStats(env, 30, Array.isArray(data.onlineTokens) ? data.onlineTokens : []);
      if (dbStats && typeof dbStats.todayVisitors === 'number' && typeof data.todayCount === 'number') {
        dbStats.todayVisitors = Math.max(dbStats.todayVisitors, action === 'reset_visitors' ? 0 : data.todayCount);
      }
      data.stats = dbStats;
      return Response.json(data, { status: doRes.status, headers: corsHeaders(origin, env) });
    }

    // 채널 목록 및 각 채널 실시간 접속자 수 조회 (무료 한도 절약을 위해 10초 메모리 캐시 + 스토리지 무읽기 경량 조회)
    if (url.pathname === '/channels' && request.method === 'GET') {
      if (!isOriginAllowed(origin, env)) {
        return Response.json(
          { ok: false, error: '허용되지 않은 도메인 요청이에요.' },
          { status: 403, headers: corsHeaders(origin, env) }
        );
      }
      const forceRefresh = url.searchParams.get('refresh') === '1';
      const payload = await getChannelSnapshot(env, forceRefresh);
      return Response.json(payload, {
        headers: corsHeaders(origin, env)
      });
    }

    if (url.pathname === '/ws' || url.pathname === '/room') {
      if (!isOriginAllowed(origin, env)) {
        return new Response('Forbidden origin', { status: 403 });
      }
      _channelSnapshotCache.at = 0;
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
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      pushLiveCountToMetamoa(env).catch(() => {})
    );
  }
};
