/*
 * 물섬(MULSEOM) 간편 소셜 로그인 + 클라우드 프로필 저장
 * ---------------------------------------------------------------------------
 * - 지원: 카카오 · 구글 · 네이버 (OAuth 2.0 Authorization Code 방식)
 * - 저장소: Cloudflare D1 (binding: DB) — 로그인한 유저의 게임 기록만 저장
 * - 세션: HMAC-SHA256 서명 토큰 (SESSION_SECRET) — 서버에 비밀번호를 저장하지 않음
 *
 * 필요한 Worker Secret (wrangler secret put ...):
 *   SESSION_SECRET
 *   KAKAO_CLIENT_ID   (카카오 REST API 키)      KAKAO_CLIENT_SECRET (선택)
 *   GOOGLE_CLIENT_ID                             GOOGLE_CLIENT_SECRET
 *   NAVER_CLIENT_ID                              NAVER_CLIENT_SECRET
 * 키가 설정되지 않은 로그인 방식은 자동으로 '준비 중'으로 표시됩니다.
 */

const SESSION_TTL_SEC = 60 * 24 * 3600; // 60일
const STATE_TTL_SEC = 10 * 60; // 10분
const MAX_PROFILE_BYTES = 256 * 1024;
const DAILY_SEAGLASS = 30;
const WELCOME_SEAGLASS = 30;

const PROVIDERS = {
  kakao: {
    label: '카카오',
    authorizeUrl: 'https://kauth.kakao.com/oauth/authorize',
    tokenUrl: 'https://kauth.kakao.com/oauth/token',
    userUrl: 'https://kapi.kakao.com/v2/user/me',
    scope: '',
    idKey: 'KAKAO_CLIENT_ID',
    secretKey: 'KAKAO_CLIENT_SECRET',
    secretRequired: false
  },
  google: {
    label: '구글',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid',
    idKey: 'GOOGLE_CLIENT_ID',
    secretKey: 'GOOGLE_CLIENT_SECRET',
    secretRequired: true
  },
  naver: {
    label: '네이버',
    authorizeUrl: 'https://nid.naver.com/oauth2.0/authorize',
    tokenUrl: 'https://nid.naver.com/oauth2.0/token',
    userUrl: 'https://openapi.naver.com/v1/nid/me',
    scope: '',
    idKey: 'NAVER_CLIENT_ID',
    secretKey: 'NAVER_CLIENT_SECRET',
    secretRequired: true
  }
};

// ---------------------------------------------------------------------------
// 공통 유틸
// ---------------------------------------------------------------------------
const enc = new TextEncoder();

function b64urlEncodeBytes(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlEncodeStr(str) {
  return b64urlEncodeBytes(enc.encode(str));
}

function b64urlDecodeStr(s) {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signPayload(payload, secret) {
  const body = b64urlEncodeStr(JSON.stringify(payload));
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return `${body}.${b64urlEncodeBytes(sig)}`;
}

async function verifyPayload(token, secret) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const key = await hmacKey(secret);
    const pad = sig.length % 4 === 0 ? '' : '='.repeat(4 - (sig.length % 4));
    const sigBin = atob(sig.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const sigBytes = new Uint8Array(sigBin.length);
    for (let i = 0; i < sigBin.length; i++) sigBytes[i] = sigBin.charCodeAt(i);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(b64urlDecodeStr(body));
    if (!payload || typeof payload !== 'object') return null;
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function randomId(len = 16) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return b64urlEncodeBytes(bytes);
}

function kstDateKey() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function providerConfigured(env, p) {
  const cfg = PROVIDERS[p];
  if (!cfg) return false;
  const id = cleanKey(env[cfg.idKey]);
  const secret = cleanKey(env[cfg.secretKey]);
  return Boolean(id && (!cfg.secretRequired || secret));
}

// 터미널에서 붙여넣을 때 섞여 들어간 방향키(ESC 시퀀스)·공백·줄바꿈 제거
// + 화면에 안 보여서 같은 키를 여러 번 붙여넣은 경우(예: 7번 반복) 한 번만 남김
function cleanKey(v) {
  const s = String(v || '')
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .replace(/[\x00-\x1f\x7f\s]/g, '')
    .trim();
  // 구글 클라이언트 ID는 형식이 정해져 있으므로 여러 번 붙여넣었어도 마지막 1개만 정확히 추출
  const g = s.match(/[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com/g);
  if (g && g.length) return g[g.length - 1];
  for (let len = 8; len <= s.length / 2; len++) {
    if (s.length % len === 0 && s.slice(0, len).repeat(s.length / len) === s) {
      return s.slice(0, len);
    }
  }
  return s;
}

function authReady(env) {
  return Boolean(env.DB && String(env.SESSION_SECRET || '').trim().length >= 16);
}

function callbackUrl(requestUrl, p) {
  const u = new URL(requestUrl);
  return `${u.origin}/auth/${p}/callback`;
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
}

function withFragment(returnUrl, key, value) {
  const base = String(returnUrl).split('#')[0];
  return `${base}#${key}=${encodeURIComponent(value)}`;
}

// ---------------------------------------------------------------------------
// D1 저장소
// ---------------------------------------------------------------------------
let schemaReady = false;
export async function ensureSchema(env) {
  if (!env || !env.DB) return;
  if (schemaReady) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER NOT NULL,
      daily_key TEXT NOT NULL DEFAULT '',
      welcome_given INTEGER NOT NULL DEFAULT 0,
      profile_json TEXT,
      oauth_token TEXT DEFAULT '',
      oauth_refresh TEXT DEFAULT '',
      nickname TEXT DEFAULT ''
    )`
  ).run();
  await env.DB.prepare(`ALTER TABLE users ADD COLUMN oauth_token TEXT DEFAULT ''`).run().catch(() => {});
  await env.DB.prepare(`ALTER TABLE users ADD COLUMN oauth_refresh TEXT DEFAULT ''`).run().catch(() => {});
  await env.DB.prepare(`ALTER TABLE users ADD COLUMN nickname TEXT DEFAULT ''`).run().catch(() => {});
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_users_nickname ON users(nickname)`).run().catch(() => {});
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS daily_visitors (
      date_key TEXT NOT NULL,
      visit_token TEXT NOT NULL,
      first_seen_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      room TEXT NOT NULL DEFAULT 'island-1',
      stay_sec INTEGER NOT NULL DEFAULT 0,
      nickname TEXT NOT NULL DEFAULT '',
      is_member INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (date_key, visit_token)
    )`
  ).run();
  await env.DB.prepare(`ALTER TABLE daily_visitors ADD COLUMN stay_sec INTEGER NOT NULL DEFAULT 0`).run().catch(() => {});
  await env.DB.prepare(`ALTER TABLE daily_visitors ADD COLUMN nickname TEXT NOT NULL DEFAULT ''`).run().catch(() => {});
  await env.DB.prepare(`ALTER TABLE daily_visitors ADD COLUMN is_member INTEGER NOT NULL DEFAULT 0`).run().catch(() => {});
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_daily_visitors_date ON daily_visitors(date_key)`).run().catch(() => {});
  schemaReady = true;
}

export async function recordDailyVisitInDb(env, dateKey, visitToken, room = 'island-1', meta = {}) {
  if (!env || !env.DB || !dateKey || !visitToken) return null;
  // 개발계 DB는 방문자 집계를 따로 수집하지 않고 운영계(production)만 수집
  if (String(env.ENV_NAME || '') !== 'production') return null;
  try {
    await ensureSchema(env);
    const now = Date.now();
    const nick = String((meta && meta.nickname) || '').trim().slice(0, 16);
    const isMem = meta && meta.isMember ? 1 : 0;
    await env.DB.prepare(
      `INSERT INTO daily_visitors (date_key, visit_token, first_seen_at, last_seen_at, room, stay_sec, nickname, is_member)
       VALUES (?1, ?2, ?3, ?3, ?4, 0, ?5, ?6)
       ON CONFLICT(date_key, visit_token) DO UPDATE SET
         last_seen_at = ?3,
         room = ?4,
         nickname = CASE WHEN ?5 != '' THEN ?5 ELSE daily_visitors.nickname END,
         is_member = CASE WHEN ?6 = 1 THEN 1 ELSE daily_visitors.is_member END`
    ).bind(String(dateKey), String(visitToken), now, String(room || 'island-1'), nick, isMem).run();
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM daily_visitors WHERE date_key = ?1`
    ).bind(String(dateKey)).first();
    return Math.max(1, Number(row && row.cnt) || 1);
  } catch (e) {
    return null;
  }
}

export async function addDailyStayInDb(env, dateKey, visitToken, addSec = 0, meta = {}) {
  if (!env || !env.DB || !dateKey || !visitToken) return false;
  if (String(env.ENV_NAME || '') !== 'production') return false;
  const cleanSec = Math.max(0, Math.min(3600, Math.round(Number(addSec) || 0)));
  try {
    await ensureSchema(env);
    const now = Date.now();
    const room = String((meta && meta.room) || 'island-1');
    const nick = String((meta && meta.nickname) || '').trim().slice(0, 16);
    const isMem = meta && meta.isMember ? 1 : 0;
    await env.DB.prepare(
      `INSERT INTO daily_visitors (date_key, visit_token, first_seen_at, last_seen_at, room, stay_sec, nickname, is_member)
       VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(date_key, visit_token) DO UPDATE SET
         last_seen_at = ?3,
         room = ?4,
         stay_sec = daily_visitors.stay_sec + ?5,
         nickname = CASE WHEN ?6 != '' THEN ?6 ELSE daily_visitors.nickname END,
         is_member = CASE WHEN ?7 = 1 THEN 1 ELSE daily_visitors.is_member END`
    ).bind(String(dateKey), String(visitToken), now, room, cleanSec, nick, isMem).run();
    return true;
  } catch (e) {
    return false;
  }
}

export async function resetDailyVisitorsInDb(env, dateKey, scope = 'today') {
  if (!env || !env.DB) return false;
  try {
    await ensureSchema(env);
    if (scope === 'all') {
      await env.DB.prepare(`DELETE FROM daily_visitors`).run();
    } else {
      const targetDate = String(dateKey || kstDateKey());
      await env.DB.prepare(`DELETE FROM daily_visitors WHERE date_key = ?1`).bind(targetDate).run();
    }
    return true;
  } catch (e) {
    return false;
  }
}

export async function getAdminDbStats(env, days = 30, liveOnlineTokens = []) {
  if (!env || !env.DB) {
    return { dbBound: false };
  }
  try {
    await ensureSchema(env);
    const todayKey = kstDateKey();
    const onlineTokenSet = new Set(Array.isArray(liveOnlineTokens) ? liveOnlineTokens.map(String) : []);
    const dayKeys = [];
    const baseMs = Date.now() + 9 * 3600 * 1000;
    for (let i = 0; i < days; i++) {
      const d = new Date(baseMs - i * 86400 * 1000).toISOString().slice(0, 10);
      dayKeys.push(d);
    }
    const oldestKey = dayKeys[dayKeys.length - 1] || todayKey;

    const monthKeys = [];
    const nowKst = new Date(baseMs);
    const curYear = nowKst.getUTCFullYear();
    const curMonth = nowKst.getUTCMonth();
    for (let m = 0; m < 12; m++) {
      const dt = new Date(Date.UTC(curYear, curMonth - m, 1));
      const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      monthKeys.push(ym);
    }
    const oldestMonthPrefix = `${monthKeys[monthKeys.length - 1] || todayKey.slice(0, 7)}-01`;

    // 1. 전체 회원 수 및 소셜 공급자별 회원 수
    const providerRows = await env.DB.prepare(
      `SELECT provider, COUNT(*) AS cnt FROM users GROUP BY provider`
    ).all();
    const byProvider = { kakao: 0, naver: 0, google: 0 };
    let totalMembers = 0;
    for (const r of (providerRows && providerRows.results) || []) {
      const p = String(r.provider || '');
      const c = Number(r.cnt) || 0;
      totalMembers += c;
      if (byProvider[p] !== undefined) byProvider[p] += c;
    }

    // 2. 일별 순방문자 수 및 체류시간(머문 시간) 집계 (daily_visitors 테이블)
    const visitRows = await env.DB.prepare(
      `SELECT date_key,
              COUNT(*) AS cnt,
              SUM(MAX(COALESCE(stay_sec, 0), MIN(7200, MAX(0, CAST((last_seen_at - first_seen_at) / 1000 AS INTEGER))))) AS total_stay_sec
       FROM daily_visitors
       WHERE date_key >= ?1
       GROUP BY date_key`
    ).bind(oldestKey).all();
    const visitMap = new Map();
    const stayMap = new Map();
    for (const r of (visitRows && visitRows.results) || []) {
      const dk = String(r.date_key);
      visitMap.set(dk, Number(r.cnt) || 0);
      stayMap.set(dk, Number(r.total_stay_sec) || 0);
    }

    // 2-b. 월별 방문자 수 (월간 일별 방문 합계, 월간 고유 방문 기기 수, 체류시간 합계)
    const monthlyVisitRows = await env.DB.prepare(
      `SELECT substr(date_key, 1, 7) AS month_key,
              COUNT(*) AS total_visits,
              COUNT(DISTINCT visit_token) AS unique_visitors,
              SUM(MAX(COALESCE(stay_sec, 0), MIN(7200, MAX(0, CAST((last_seen_at - first_seen_at) / 1000 AS INTEGER))))) AS total_stay_sec
       FROM daily_visitors
       WHERE date_key >= ?1
       GROUP BY month_key`
    ).bind(oldestMonthPrefix).all();
    const monthlyVisitMap = new Map();
    for (const r of (monthlyVisitRows && monthlyVisitRows.results) || []) {
      monthlyVisitMap.set(String(r.month_key || ''), {
        totalVisits: Number(r.total_visits) || 0,
        uniqueVisitors: Number(r.unique_visitors) || 0,
        totalStaySec: Number(r.total_stay_sec) || 0
      });
    }

    // 3. 일별·월별 신규 소셜 가입자 수 및 로그인 활성 회원 수 (KST 기준)
    const signupRows = await env.DB.prepare(
      `SELECT strftime('%Y-%m-%d', (created_at + 32400000) / 1000, 'unixepoch') AS date_key,
              provider,
              COUNT(*) AS cnt
       FROM users
       GROUP BY date_key, provider`
    ).all();
    const signupMap = new Map();
    const monthlySignupMap = new Map();
    for (const r of (signupRows && signupRows.results) || []) {
      const dk = String(r.date_key || '');
      if (!dk) continue;
      if (!signupMap.has(dk)) {
        signupMap.set(dk, { total: 0, kakao: 0, naver: 0, google: 0 });
      }
      const entry = signupMap.get(dk);
      const c = Number(r.cnt) || 0;
      entry.total += c;
      if (entry[r.provider] !== undefined) entry[r.provider] += c;

      const mk = dk.slice(0, 7);
      if (mk) {
        if (!monthlySignupMap.has(mk)) {
          monthlySignupMap.set(mk, { total: 0, kakao: 0, naver: 0, google: 0 });
        }
        const mEntry = monthlySignupMap.get(mk);
        mEntry.total += c;
        if (mEntry[r.provider] !== undefined) mEntry[r.provider] += c;
      }
    }

    const activeRows = await env.DB.prepare(
      `SELECT strftime('%Y-%m-%d', (last_login_at + 32400000) / 1000, 'unixepoch') AS date_key,
              COUNT(*) AS cnt
       FROM users
       GROUP BY date_key`
    ).all();
    const activeMap = new Map();
    const monthlyActiveMap = new Map();
    for (const r of (activeRows && activeRows.results) || []) {
      const dk = String(r.date_key || '');
      const c = Number(r.cnt) || 0;
      activeMap.set(dk, c);
      const mk = dk.slice(0, 7);
      if (mk) {
        monthlyActiveMap.set(mk, (monthlyActiveMap.get(mk) || 0) + c);
      }
    }

    const dailySeries = dayKeys.map(dk => {
      const sg = signupMap.get(dk) || { total: 0, kakao: 0, naver: 0, google: 0 };
      const vis = visitMap.get(dk) || 0;
      const totStay = stayMap.get(dk) || 0;
      return {
        date: dk,
        visitors: vis,
        totalStaySec: totStay,
        avgStaySec: vis > 0 ? Math.round(totStay / vis) : 0,
        newMembers: sg.total,
        kakaoNew: sg.kakao,
        naverNew: sg.naver,
        googleNew: sg.google,
        activeMembers: activeMap.get(dk) || 0
      };
    });

    const monthlySeries = monthKeys.map(mk => {
      const mv = monthlyVisitMap.get(mk) || { totalVisits: 0, uniqueVisitors: 0, totalStaySec: 0 };
      const ms = monthlySignupMap.get(mk) || { total: 0, kakao: 0, naver: 0, google: 0 };
      const vis = mv.totalVisits;
      const totStay = mv.totalStaySec || 0;
      return {
        month: mk,
        visitors: vis,
        uniqueVisitors: mv.uniqueVisitors,
        totalStaySec: totStay,
        avgStaySec: vis > 0 ? Math.round(totStay / vis) : 0,
        newMembers: ms.total,
        kakaoNew: ms.kakao,
        naverNew: ms.naver,
        googleNew: ms.google,
        activeMembers: monthlyActiveMap.get(mk) || 0
      };
    });

    // 4. 최근 방문자 및 머문 시간 목록 (최대 50건)
    const recentVisitorRows = await env.DB.prepare(
      `SELECT date_key, visit_token, first_seen_at, last_seen_at, room,
              COALESCE(stay_sec, 0) AS stay_sec,
              COALESCE(nickname, '') AS nickname,
              COALESCE(is_member, 0) AS is_member
       FROM daily_visitors
       ORDER BY date_key DESC, last_seen_at DESC
       LIMIT 50`
    ).all();
    const recentVisitors = ((recentVisitorRows && recentVisitorRows.results) || []).map(v => {
      const firstAt = Number(v.first_seen_at) || 0;
      const lastAt = Number(v.last_seen_at) || firstAt;
      const spanSec = Math.min(7200, Math.max(0, Math.round((lastAt - firstAt) / 1000)));
      const staySec = Math.max(Number(v.stay_sec) || 0, spanSec);
      const tokenStr = String(v.visit_token || '');
      const isOnline = v.date_key === todayKey && onlineTokenSet.has(tokenStr);
      return {
        dateKey: String(v.date_key || ''),
        visitToken: tokenStr ? tokenStr.slice(0, 8) : '-',
        nickname: String(v.nickname || '').trim() || '바다 여행자',
        isMember: Boolean(Number(v.is_member)),
        room: String(v.room || 'island-1'),
        firstSeenAt: firstAt,
        lastSeenAt: lastAt,
        staySec,
        isOnline
      };
    });

    // 5. 최근 가입·접속 회원 목록 (최대 30명)
    const recentRows = await env.DB.prepare(
      `SELECT id, provider, nickname, created_at, last_login_at, daily_key
       FROM users
       ORDER BY created_at DESC
       LIMIT 30`
    ).all();
    const recentUsers = ((recentRows && recentRows.results) || []).map(u => {
      const pCfg = PROVIDERS[u.provider] || { label: String(u.provider || '간편') };
      let nick = String(u.nickname || '').trim();
      return {
        id: String(u.id || ''),
        provider: String(u.provider || ''),
        providerLabel: pCfg.label,
        nickname: nick || '별명 미설정',
        createdAt: Number(u.created_at) || 0,
        lastLoginAt: Number(u.last_login_at) || 0,
        dailyKey: String(u.daily_key || '')
      };
    });

    const todayEntry = dailySeries[0] || { visitors: 0, totalStaySec: 0, avgStaySec: 0, newMembers: 0, activeMembers: 0 };
    return {
      dbBound: true,
      todayDate: todayKey,
      totalMembers,
      byProvider,
      todayVisitors: todayEntry.visitors,
      todayTotalStaySec: todayEntry.totalStaySec || 0,
      todayAvgStaySec: todayEntry.avgStaySec || 0,
      todayNewMembers: todayEntry.newMembers,
      todayActiveMembers: todayEntry.activeMembers,
      dailySeries,
      monthlySeries,
      recentVisitors,
      recentUsers
    };
  } catch (e) {
    return {
      dbBound: true,
      error: String((e && e.message) || e)
    };
  }
}

async function upsertUserOnLogin(env, uid, provider, accessToken = '', refreshToken = '') {
  await ensureSchema(env);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO users (id, provider, created_at, updated_at, last_login_at, oauth_token, oauth_refresh)
     VALUES (?1, ?2, ?3, ?3, ?3, ?4, ?5)
     ON CONFLICT(id) DO UPDATE SET
       last_login_at = ?3,
       oauth_token = CASE WHEN ?4 != '' THEN ?4 ELSE users.oauth_token END,
       oauth_refresh = CASE WHEN ?5 != '' THEN ?5 ELSE users.oauth_refresh END`
  ).bind(uid, provider, now, String(accessToken || ''), String(refreshToken || '')).run();
}

async function getUser(env, uid) {
  await ensureSchema(env);
  return env.DB.prepare('SELECT * FROM users WHERE id = ?1').bind(uid).first();
}

// 소셜 공급자(카카오·네이버·구글) 측 앱 연결 해제(Unlink / Revoke) — 탈퇴 또는 가입 취소 시 호출
async function unlinkSocialProvider(env, p, accessToken, refreshToken) {
  const cfg = PROVIDERS[p];
  if (!cfg) return;
  const clientId = cleanKey(env[cfg.idKey]);
  const clientSecret = cleanKey(env[cfg.secretKey]);
  let token = String(accessToken || '').trim();
  const refresh = String(refreshToken || '').trim();

  if (refresh && clientId) {
    try {
      const rf = new URLSearchParams();
      rf.set('grant_type', 'refresh_token');
      rf.set('client_id', clientId);
      if (clientSecret) rf.set('client_secret', clientSecret);
      rf.set('refresh_token', refresh);
      const rRes = await fetch(cfg.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8', Accept: 'application/json' },
        body: rf.toString()
      });
      const rJson = await rRes.json().catch(() => ({}));
      if (rJson && rJson.access_token) {
        token = String(rJson.access_token);
      }
    } catch (e) {}
  }

  if (!token && !refresh) return;

  try {
    if (p === 'kakao' && token) {
      await fetch('https://kapi.kakao.com/v1/user/unlink', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' }
      });
    } else if (p === 'naver' && token && clientId && clientSecret) {
      const nf = new URLSearchParams();
      nf.set('grant_type', 'delete');
      nf.set('client_id', clientId);
      nf.set('client_secret', clientSecret);
      nf.set('access_token', token);
      nf.set('service_provider', 'NAVER');
      await fetch(`${cfg.tokenUrl}?${nf.toString()}`, { method: 'POST' });
    } else if (p === 'google') {
      const revokeTok = token || refresh;
      if (revokeTok) {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(revokeTok)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
      }
    }
  } catch (e) {
    console.warn('[auth] unlink failed for ' + p, e);
  }
}

// ---------------------------------------------------------------------------
// OAuth 흐름
// ---------------------------------------------------------------------------
async function exchangeCodeForUserId(env, p, code, state, redirectUri) {
  const cfg = PROVIDERS[p];
  const clientId = cleanKey(env[cfg.idKey]);
  const clientSecret = cleanKey(env[cfg.secretKey]);

  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('client_id', clientId);
  if (clientSecret) form.set('client_secret', clientSecret);
  form.set('code', code);
  form.set('redirect_uri', redirectUri);
  if (p === 'naver') form.set('state', state);

  const tokenRes = await fetch(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8', Accept: 'application/json' },
    body: form.toString()
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  const accessToken = tokenJson && tokenJson.access_token ? String(tokenJson.access_token) : '';
  const refreshToken = tokenJson && tokenJson.refresh_token ? String(tokenJson.refresh_token) : '';
  if (!tokenRes.ok || !accessToken) {
    const errInfo = tokenJson ? `${tokenJson.error || ''} ${tokenJson.error_code || ''} ${tokenJson.error_description || ''}` : '';
    throw new Error(`token_failed:${tokenRes.status} ${errInfo}`.trim());
  }

  const userRes = await fetch(cfg.userUrl, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }
  });
  const userJson = await userRes.json().catch(() => ({}));
  if (!userRes.ok) throw new Error(`user_failed:${userRes.status} ${JSON.stringify(userJson).slice(0, 160)}`);

  let sub = '';
  if (p === 'kakao') sub = userJson && userJson.id != null ? String(userJson.id) : '';
  if (p === 'google') sub = userJson && userJson.sub ? String(userJson.sub) : '';
  if (p === 'naver') sub = userJson && userJson.response && userJson.response.id ? String(userJson.response.id) : '';
  if (!sub) throw new Error('no_user_id');
  return { sub, accessToken, refreshToken };
}

async function handleStart(request, env, p, isOriginAllowed) {
  const url = new URL(request.url);
  const returnUrl = url.searchParams.get('return') || '';
  const forceReauth = url.searchParams.get('reauth') === '1';
  let returnOrigin = '';
  try {
    returnOrigin = new URL(returnUrl).origin;
  } catch (e) {
    returnOrigin = '';
  }
  if (!returnOrigin || !isOriginAllowed(returnOrigin, env)) {
    return new Response('허용되지 않은 게임 주소예요.', { status: 400 });
  }
  if (!authReady(env) || !providerConfigured(env, p)) {
    return redirect(withFragment(returnUrl, 'ms_auth_error', 'not_configured'));
  }

  const cfg = PROVIDERS[p];
  const state = await signPayload(
    { p, r: returnUrl, n: randomId(9), exp: Math.floor(Date.now() / 1000) + STATE_TTL_SEC },
    env.SESSION_SECRET
  );
  const auth = new URL(cfg.authorizeUrl);
  auth.searchParams.set('response_type', 'code');
  auth.searchParams.set('client_id', cleanKey(env[cfg.idKey]));
  auth.searchParams.set('redirect_uri', callbackUrl(request.url, p));
  auth.searchParams.set('state', state);
  if (cfg.scope) auth.searchParams.set('scope', cfg.scope);
  // 브라우저 캐시로 인해 동의·로그인 화면 없이 자동 로그인되는 현상 방지
  if (p === 'kakao') auth.searchParams.set('prompt', 'login');
  if (p === 'naver') auth.searchParams.set('auth_type', 'reauthenticate');
  if (p === 'google') auth.searchParams.set('prompt', forceReauth ? 'consent select_account' : 'select_account');
  return redirect(auth.toString());
}

async function handleCallback(request, env, p, isOriginAllowed) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  const providerError = url.searchParams.get('error') || '';

  if (!authReady(env)) return new Response('로그인 서버 설정이 아직 완료되지 않았어요.', { status: 503 });
  const st = await verifyPayload(state, env.SESSION_SECRET);
  if (!st || st.p !== p || !st.r) {
    return new Response('로그인 요청이 만료되었어요. 게임으로 돌아가 다시 시도해 주세요.', { status: 400 });
  }
  let returnOrigin = '';
  try {
    returnOrigin = new URL(st.r).origin;
  } catch (e) {
    returnOrigin = '';
  }
  if (!returnOrigin || !isOriginAllowed(returnOrigin, env)) {
    return new Response('허용되지 않은 게임 주소예요.', { status: 400 });
  }
  if (providerError || !code) {
    return redirect(withFragment(st.r, 'ms_auth_error', providerError ? 'cancelled' : 'no_code'));
  }

  try {
    const { sub, accessToken, refreshToken } = await exchangeCodeForUserId(env, p, code, state, callbackUrl(request.url, p));
    const uid = `${p}:${sub}`;
    const existingUser = await getUser(env, uid);

    // 탈퇴했거나 아직 물섬에 가입하지 않은 소셜 계정인 경우: 자동 가입·로그인하지 않고 가입 확인 토큰(ms_signup) 전달
    if (!existingUser) {
      const signupToken = await signPayload(
        {
          signup: true,
          uid,
          p,
          at: accessToken,
          rt: refreshToken,
          iat: Math.floor(Date.now() / 1000),
          exp: Math.floor(Date.now() / 1000) + STATE_TTL_SEC
        },
        env.SESSION_SECRET
      );
      return redirect(withFragment(st.r, 'ms_signup', signupToken));
    }

    await upsertUserOnLogin(env, uid, p, accessToken, refreshToken);
    const token = await signPayload(
      { uid, p, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC },
      env.SESSION_SECRET
    );
    return redirect(withFragment(st.r, 'ms_session', token));
  } catch (e) {
    console.error('[auth] ' + p + ' login failed: ' + (e && e.message ? e.message : e));
    return redirect(withFragment(st.r, 'ms_auth_error', 'login_failed'));
  }
}

async function readSession(request, env) {
  const h = request.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  const payload = await verifyPayload(token, env.SESSION_SECRET);
  if (!payload || !payload.uid) return null;
  return payload;
}

// 실시간 서버(WebSocket)에서 '소셜 로그인 회원'인지 서명으로 확인 (가입 대기 토큰은 제외)
export async function verifyMemberToken(env, token) {
  if (!token || typeof token !== 'string' || !authReady(env)) return false;
  const payload = await verifyPayload(token.trim(), env.SESSION_SECRET);
  return Boolean(payload && payload.uid && !payload.signup);
}

async function handleMe(request, env, cors) {
  const sess = await readSession(request, env);
  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  const user = await getUser(env, sess.uid);
  if (!user) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });

  // 하루 1회 접속 선물 + 최초 가입 환영 선물은 서버 시간(KST) 기준으로만 판정 (기기 날짜 조작 방지)
  const today = kstDateKey();
  const dailyDue = user.daily_key !== today;
  const welcomeDue = !user.welcome_given;
  if (dailyDue || welcomeDue) {
    await env.DB.prepare('UPDATE users SET daily_key = ?2, welcome_given = 1, updated_at = ?3 WHERE id = ?1')
      .bind(sess.uid, today, Date.now())
      .run();
  }

  let profile = null;
  if (user.profile_json) {
    try {
      profile = JSON.parse(user.profile_json);
    } catch (e) {
      profile = null;
    }
  }
  const cfg = PROVIDERS[user.provider] || { label: '간편' };
  return Response.json(
    {
      ok: true,
      user: { uid: sess.uid, provider: user.provider, providerLabel: cfg.label, createdAt: user.created_at },
      profile,
      grant: { daily: dailyDue ? DAILY_SEAGLASS : 0, welcome: welcomeDue ? WELCOME_SEAGLASS : 0 }
    },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

async function isNicknameTakenByOther(env, rawNick, myUid = '') {
  const clean = String(rawNick || '').trim().slice(0, 16);
  if (!clean) return false;
  await ensureSchema(env);
  const row = await env.DB.prepare(
    `SELECT id FROM users WHERE nickname = ?1 AND (?2 = '' OR id != ?2) LIMIT 1`
  ).bind(clean, String(myUid || '')).first();
  return Boolean(row && row.id);
}

async function handleCheckNickname(request, env, cors) {
  const url = new URL(request.url);
  const rawName = (url.searchParams.get('name') || '').trim().slice(0, 16);
  if (!rawName) {
    return Response.json({ ok: true, available: false, taken: true }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
  }
  const sess = await readSession(request, env);
  const myUid = sess && sess.uid ? sess.uid : '';
  const taken = await isNicknameTakenByOther(env, rawName, myUid);
  return Response.json(
    { ok: true, name: rawName, available: !taken, taken },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

async function handleSaveProfile(request, env, cors) {
  const sess = await readSession(request, env);
  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  const raw = await request.text();
  if (raw.length > MAX_PROFILE_BYTES) {
    return Response.json({ ok: false, error: 'too_large' }, { status: 413, headers: cors });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch (e) {
    return Response.json({ ok: false, error: 'bad_json' }, { status: 400, headers: cors });
  }
  const profile = body && typeof body.profile === 'object' && body.profile ? body.profile : null;
  if (!profile) return Response.json({ ok: false, error: 'no_profile' }, { status: 400, headers: cors });

  await ensureSchema(env);
  const desiredNick = (profile.config && typeof profile.config.name === 'string')
    ? profile.config.name.trim().slice(0, 16)
    : '';
  let nicknameTaken = false;
  let nickToSave = desiredNick;
  if (desiredNick) {
    nicknameTaken = await isNicknameTakenByOther(env, desiredNick, sess.uid);
    if (nicknameTaken) {
      const existing = await getUser(env, sess.uid);
      nickToSave = (existing && existing.nickname) ? String(existing.nickname) : '';
      if (profile.config && nickToSave) {
        profile.config.name = nickToSave;
      }
    }
  }

  const res = await env.DB.prepare('UPDATE users SET profile_json = ?2, updated_at = ?3, nickname = ?4 WHERE id = ?1')
    .bind(sess.uid, JSON.stringify(profile), Date.now(), nickToSave)
    .run();
  if (!res || !res.meta || res.meta.changes === 0) {
    return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  }
  return Response.json({ ok: true, savedAt: Date.now(), nicknameTaken, savedNickname: nickToSave }, { headers: cors });
}

// 회원 탈퇴: 소셜 공급자 측 앱 연결 해제(Unlink/Revoke) 후 D1에서 계정 행과 게임 기록을 즉시 영구 삭제
async function handleDeleteAccount(request, env, cors) {
  const sess = await readSession(request, env);
  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  await ensureSchema(env);
  const existing = await getUser(env, sess.uid);
  if (existing) {
    await unlinkSocialProvider(env, existing.provider || sess.p, existing.oauth_token, existing.oauth_refresh);
  }
  await env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(sess.uid).run();
  return Response.json({ ok: true, deletedAt: Date.now() }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
}

// 신규 회원가입 확정: 사용자가 가입 확인을 눌렀을 때만 D1에 계정을 생성하고 세션 토큰 발급
async function handleCompleteSignup(request, env, cors) {
  const h = request.headers.get('Authorization') || '';
  const sTok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const payload = await verifyPayload(sTok, env.SESSION_SECRET);
  if (!payload || !payload.signup || !payload.uid || !payload.p) {
    return Response.json({ ok: false, error: 'invalid_signup_token' }, { status: 401, headers: cors });
  }
  await upsertUserOnLogin(env, payload.uid, payload.p, payload.at || '', payload.rt || '');
  const token = await signPayload(
    { uid: payload.uid, p: payload.p, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC },
    env.SESSION_SECRET
  );
  return Response.json({ ok: true, token }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
}

// 신규 회원가입 취소: 소셜 공급자 측 앱 연결도 함께 해제하여 자동 로그인 방지
async function handleCancelSignup(request, env, cors) {
  const h = request.headers.get('Authorization') || '';
  const sTok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const payload = await verifyPayload(sTok, env.SESSION_SECRET);
  if (payload && payload.signup && payload.p) {
    await unlinkSocialProvider(env, payload.p, payload.at || '', payload.rt || '');
  }
  return Response.json({ ok: true }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
}

// ---------------------------------------------------------------------------
// 라우터 (index.js 에서 호출) — 처리하지 않는 경로면 null 반환
// ---------------------------------------------------------------------------
export async function handleAuthRoutes(request, env, helpers) {
  const url = new URL(request.url);
  const path = url.pathname;
  const origin = request.headers.get('Origin') || '';
  const { isOriginAllowed, corsHeaders } = helpers;
  const cors = { ...corsHeaders(origin, env), 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS' };

  if (path === '/auth/providers' && request.method === 'GET') {
    const ready = authReady(env);
    return Response.json(
      {
        ok: true,
        ready,
        providers: {
          kakao: ready && providerConfigured(env, 'kakao'),
          google: ready && providerConfigured(env, 'google'),
          naver: ready && providerConfigured(env, 'naver')
        }
      },
      { headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  // 개발계 전용 점검: 가짜 인증코드로 토큰 요청을 보내 키 조합이 맞는지만 확인 (실제 로그인·개인정보 없음)
  const st = /^\/auth\/(kakao|google|naver)\/selftest$/.exec(path);
  if (st && String(env.ENV_NAME || '') === 'development') {
    const pp = st[1];
    const cfg = PROVIDERS[pp];
    const cid = cleanKey(env[cfg.idKey]);
    const sec = cleanKey(env[cfg.secretKey]);
    const form = new URLSearchParams();
    form.set('grant_type', 'authorization_code');
    form.set('client_id', cid);
    if (sec) form.set('client_secret', sec);
    form.set('code', 'selftest-invalid-code');
    form.set('redirect_uri', callbackUrl(request.url, pp));
    if (pp === 'naver') form.set('state', 'selftest');
    const r = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8', Accept: 'application/json' },
      body: form.toString()
    });
    const j = await r.json().catch(() => ({}));
    return Response.json({
      provider: pp, status: r.status, error: j.error || '', code: j.error_code || '', desc: String(j.error_description || '').slice(0, 80),
      idLen: cid.length, idShapeOk: pp !== 'google' || /\.apps\.googleusercontent\.com$/.test(cid), secretLen: sec.length
    });
  }

  const m = /^\/auth\/(kakao|google|naver)\/(start|callback)$/.exec(path);
  if (m && request.method === 'GET') {
    const p = m[1];
    return m[2] === 'start'
      ? handleStart(request, env, p, isOriginAllowed)
      : handleCallback(request, env, p, isOriginAllowed);
  }

  if (
    path === '/api/me' ||
    path === '/api/profile' ||
    path === '/api/account/delete' ||
    path === '/api/auth/signup' ||
    path === '/api/auth/signup/cancel' ||
    path === '/api/nickname/check'
  ) {
    if (!isOriginAllowed(origin, env)) {
      return Response.json({ ok: false, error: 'forbidden_origin' }, { status: 403, headers: cors });
    }
    if (!authReady(env)) {
      return Response.json({ ok: false, error: 'not_configured' }, { status: 503, headers: cors });
    }
    if (path === '/api/nickname/check' && request.method === 'GET') return handleCheckNickname(request, env, cors);
    if (path === '/api/me' && request.method === 'GET') return handleMe(request, env, cors);
    if (path === '/api/account/delete' && request.method === 'POST') return handleDeleteAccount(request, env, cors);
    if (path === '/api/auth/signup' && request.method === 'POST') return handleCompleteSignup(request, env, cors);
    if (path === '/api/auth/signup/cancel' && request.method === 'POST') return handleCancelSignup(request, env, cors);
    if (path === '/api/profile' && (request.method === 'PUT' || request.method === 'POST')) {
      return handleSaveProfile(request, env, cors);
    }
    return Response.json({ ok: false, error: 'method' }, { status: 405, headers: cors });
  }

  return null;
}
