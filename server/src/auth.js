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

import {
  filterName,
  validateName,
  validateShellLetter
} from './chat-filter.js';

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
// D1 저장소 (3단계: 회원 user_id · 비회원 anonymous_id · 30분 세션 방문 횟수 · 운영자 제외)
// ---------------------------------------------------------------------------
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30분 무활동 시 새로운 방문 세션으로 계산

let schemaReady = false;
export async function ensureSchema(env) {
  if (!env || !env.DB) return;
  if (schemaReady) return;
  schemaReady = true;
  await env.DB.batch([
    env.DB.prepare(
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
        nickname TEXT DEFAULT '',
        is_admin INTEGER NOT NULL DEFAULT 0,
        last_anonymous_id TEXT DEFAULT ''
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS daily_visitors (
        date_key TEXT NOT NULL,
        visit_token TEXT NOT NULL,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        room TEXT NOT NULL DEFAULT 'island-1',
        stay_sec INTEGER NOT NULL DEFAULT 0,
        nickname TEXT NOT NULL DEFAULT '',
        is_member INTEGER NOT NULL DEFAULT 0,
        user_id TEXT NOT NULL DEFAULT '',
        anonymous_id TEXT NOT NULL DEFAULT '',
        session_count INTEGER NOT NULL DEFAULT 1,
        is_admin INTEGER NOT NULL DEFAULT 0,
        active_stay_sec INTEGER NOT NULL DEFAULT 0,
        stay_version INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (date_key, visit_token)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS visitor_identity_links (
        anonymous_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        first_linked_at INTEGER NOT NULL,
        last_linked_at INTEGER NOT NULL,
        PRIMARY KEY (anonymous_id, user_id)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS visit_sessions (
        session_id TEXT PRIMARY KEY,
        date_key TEXT NOT NULL,
        visit_token TEXT NOT NULL,
        user_id TEXT NOT NULL DEFAULT '',
        anonymous_id TEXT NOT NULL DEFAULT '',
        is_member INTEGER NOT NULL DEFAULT 0,
        is_admin INTEGER NOT NULL DEFAULT 0,
        room TEXT NOT NULL DEFAULT 'island-1',
        started_at INTEGER NOT NULL,
        last_active_at INTEGER NOT NULL,
        active_stay_sec INTEGER NOT NULL DEFAULT 0,
        stay_version INTEGER NOT NULL DEFAULT 2
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS global_config (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS user_reports (
        id TEXT PRIMARY KEY,
        room TEXT NOT NULL DEFAULT 'island-1',
        space TEXT NOT NULL DEFAULT 'public',
        reporter_name TEXT NOT NULL DEFAULT '',
        reporter_uid TEXT NOT NULL DEFAULT '',
        reporter_token TEXT NOT NULL DEFAULT '',
        target_id TEXT NOT NULL DEFAULT '',
        target_name TEXT NOT NULL DEFAULT '',
        target_uid TEXT NOT NULL DEFAULT '',
        target_anon_id TEXT NOT NULL DEFAULT '',
        target_token TEXT NOT NULL DEFAULT '',
        target_ip TEXT NOT NULL DEFAULT '',
        reported_text TEXT NOT NULL DEFAULT '',
        recent_chats TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS banned_users (
        ban_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT '',
        anonymous_id TEXT NOT NULL DEFAULT '',
        visit_token TEXT NOT NULL DEFAULT '',
        ip_key TEXT NOT NULL DEFAULT '',
        nickname TEXT NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS user_inquiries (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL DEFAULT '건의사항',
        author_name TEXT NOT NULL DEFAULT '',
        user_id TEXT NOT NULL DEFAULT '',
        anonymous_id TEXT NOT NULL DEFAULT '',
        room TEXT NOT NULL DEFAULT 'island-1',
        ip_key TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS shell_letters_archive (
        id TEXT PRIMARY KEY,
        room TEXT NOT NULL DEFAULT 'island-1',
        author TEXT NOT NULL DEFAULT '',
        author_key TEXT NOT NULL DEFAULT '',
        author_uid TEXT NOT NULL DEFAULT '',
        author_anon_id TEXT NOT NULL DEFAULT '',
        author_ip TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        likes INTEGER NOT NULL DEFAULT 0,
        hidden INTEGER NOT NULL DEFAULT 0,
        report_count INTEGER NOT NULL DEFAULT 0,
        report_reasons TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    )
  ]).catch(() => {});
}

export function normalizeAnonymousId(raw) {
  const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return clean;
}

export function buildCanonicalVisitorKey(memberUid = '', anonymousId = '', fallbackToken = '') {
  const uid = String(memberUid || '').trim();
  if (uid) {
    return `u:${uid}`;
  }
  const anon = normalizeAnonymousId(anonymousId) || normalizeAnonymousId(fallbackToken);
  if (anon) {
    return anon.startsWith('a:') ? anon : `a:${anon}`;
  }
  return `a:anon_${Date.now()}`;
}

// 운영자 판별 및 익명-회원 병합 인메모리 캐시 (반복 D1 쿼리 제거)
const _operatorUidCache = new Map();
const _linkedAnonMemberCache = new Set();

export async function isOperatorUserOrSession(env, { memberUid = '', nickname = '', isAdminFlag = false } = {}) {
  if (isAdminFlag) return true;
  const cleanNick = String(nickname || '').trim();
  if (cleanNick === '운영자' || cleanNick === '물섬운영자') return true;

  const uid = String(memberUid || '').trim();
  if (!uid) return false;

  const envAdminIds = String((env && env.ADMIN_USER_IDS) || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (envAdminIds.includes(uid)) return true;

  const nowMs = Date.now();
  const cachedOp = _operatorUidCache.get(uid);
  if (cachedOp && nowMs - cachedOp.ts < 60000) {
    return cachedOp.isAdmin;
  }

  if (env && env.DB) {
    try {
      const row = await env.DB.prepare(`SELECT is_admin FROM users WHERE id = ?1 LIMIT 1`).bind(uid).first();
      const isOp = Boolean(row && Number(row.is_admin) === 1);
      if (_operatorUidCache.size > 1000) _operatorUidCache.clear();
      _operatorUidCache.set(uid, { isAdmin: isOp, ts: nowMs });
      if (isOp) return true;
    } catch (e) {}
  }
  return false;
}

// 비회원(anonymous_id)으로 방문 중 로그인(user_id)했을 때 기존 익명 방문 기록과 회원 ID를 연결·병합하여 중복 집계를 최소화
export async function linkAnonymousToMemberInDb(env, dateKey, anonymousId, memberUid, nowMs = Date.now(), meta = {}) {
  if (!env || !env.DB) return false;
  const cleanAnon = normalizeAnonymousId(anonymousId);
  const cleanUid = String(memberUid || '').trim();
  if (!cleanAnon || !cleanUid) return false;

  const targetDate = String(dateKey || kstDateKey(nowMs));
  const linkCacheKey = `${targetDate}|${cleanAnon}|${cleanUid}`;
  if (_linkedAnonMemberCache.has(linkCacheKey)) {
    return true;
  }

  try {
    await ensureSchema(env);
    const guestKey = cleanAnon.startsWith('a:') ? cleanAnon : `a:${cleanAnon}`;
    const memberKey = `u:${cleanUid}`;

    // 1) 익명 ID <-> 회원 ID 연결 이력 저장
    await env.DB.prepare(
      `INSERT INTO visitor_identity_links (anonymous_id, user_id, first_linked_at, last_linked_at)
       VALUES (?1, ?2, ?3, ?3)
       ON CONFLICT(anonymous_id, user_id) DO UPDATE SET last_linked_at = ?3`
    ).bind(cleanAnon, cleanUid, nowMs).run().catch(() => {});

    await env.DB.prepare(
      `UPDATE users SET last_anonymous_id = ?2 WHERE id = ?1`
    ).bind(cleanUid, cleanAnon).run().catch(() => {});

    // 2) 당일(targetDate)에 비회원(guestKey)으로 먼저 생성된 행이 있는지 확인
    const guestRow = await env.DB.prepare(
      `SELECT * FROM daily_visitors WHERE date_key = ?1 AND visit_token = ?2 LIMIT 1`
    ).bind(targetDate, guestKey).first();

    if (guestRow) {
      const memberRow = await env.DB.prepare(
        `SELECT * FROM daily_visitors WHERE date_key = ?1 AND visit_token = ?2 LIMIT 1`
      ).bind(targetDate, memberKey).first();

      const nick = String((meta && meta.nickname) || guestRow.nickname || '').trim().slice(0, 16);
      const room = String((meta && meta.room) || guestRow.room || 'island-1');
      const isAdmin = (meta && meta.isAdmin) || Number(guestRow.is_admin) === 1 ? 1 : 0;

      if (!memberRow) {
        // 비회원으로 접속 후 같은 날 로그인한 경우:
        // 비회원 마지막 활동 이후 30분 이내에 로그인했으면 같은 세션 유지, 30분 이후면 새 세션(+1)
        const elapsed = nowMs - (Number(guestRow.last_seen_at) || nowMs);
        const baseSessions = Math.max(1, Number(guestRow.session_count) || 1);
        const nextSessions = elapsed >= SESSION_TIMEOUT_MS ? baseSessions + 1 : baseSessions;
        const firstSeen = Math.min(Number(guestRow.first_seen_at) || nowMs, nowMs);
        const lastSeen = Math.max(Number(guestRow.last_seen_at) || nowMs, nowMs);
        const staySec = Math.max(0, Number(guestRow.stay_sec) || 0);
        const activeStaySec = Math.max(0, Number(guestRow.active_stay_sec) || 0);
        const stayVer = Math.max(1, Number(guestRow.stay_version) || 1);

        await env.DB.prepare(
          `INSERT INTO daily_visitors (
            date_key, visit_token, first_seen_at, last_seen_at, room,
            stay_sec, nickname, is_member, user_id, anonymous_id, session_count, is_admin,
            active_stay_sec, stay_version
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9, ?10, ?11, ?12, ?13)`
        ).bind(
          targetDate,
          memberKey,
          firstSeen,
          lastSeen,
          room,
          staySec,
          nick,
          cleanUid,
          cleanAnon,
          nextSessions,
          isAdmin,
          activeStaySec,
          stayVer
        ).run();
      } else {
        // 이미 다른 기기 등에서 오늘 회원 행이 생성되어 있던 경우:
        // 체류시간을 합산하고 비회원 임시 행을 제거하여 동일 회원 1명으로 통합
        const elapsedFromMember = nowMs - (Number(memberRow.last_seen_at) || nowMs);
        const elapsedFromGuest = nowMs - (Number(guestRow.last_seen_at) || nowMs);
        const minElapsed = Math.min(elapsedFromMember, elapsedFromGuest);
        const curMemSessions = Math.max(1, Number(memberRow.session_count) || 1);
        const extraGuestSessions = Math.max(0, (Number(guestRow.session_count) || 1) - 1);
        const nextSessions =
          curMemSessions + extraGuestSessions + (minElapsed >= SESSION_TIMEOUT_MS ? 1 : 0);

        const firstSeen = Math.min(
          Number(memberRow.first_seen_at) || nowMs,
          Number(guestRow.first_seen_at) || nowMs
        );
        const lastSeen = Math.max(
          Number(memberRow.last_seen_at) || nowMs,
          Number(guestRow.last_seen_at) || nowMs,
          nowMs
        );
        const mergedStay = (Number(memberRow.stay_sec) || 0) + (Number(guestRow.stay_sec) || 0);
        const mergedActiveStay =
          (Number(memberRow.active_stay_sec) || 0) + (Number(guestRow.active_stay_sec) || 0);
        const mergedStayVer = Math.max(
          Number(memberRow.stay_version) || 1,
          Number(guestRow.stay_version) || 1
        );

        await env.DB.prepare(
          `UPDATE daily_visitors SET
            first_seen_at = ?3,
            last_seen_at = ?4,
            room = ?5,
            stay_sec = ?6,
            nickname = CASE WHEN ?7 != '' THEN ?7 ELSE nickname END,
            is_member = 1,
            user_id = ?8,
            anonymous_id = ?9,
            session_count = ?10,
            is_admin = CASE WHEN ?11 = 1 THEN 1 ELSE is_admin END,
            active_stay_sec = ?12,
            stay_version = ?13
           WHERE date_key = ?1 AND visit_token = ?2`
        ).bind(
          targetDate,
          memberKey,
          firstSeen,
          lastSeen,
          room,
          mergedStay,
          nick,
          cleanUid,
          cleanAnon,
          nextSessions,
          isAdmin,
          mergedActiveStay,
          mergedStayVer
        ).run();
      }

      // 병합 완료된 당일 비회원 행 삭제 (중복 집계 제거)
      await env.DB.prepare(
        `DELETE FROM daily_visitors WHERE date_key = ?1 AND visit_token = ?2`
      ).bind(targetDate, guestKey).run();
    }

    // 2-B) visit_sessions 테이블에서도 당일 비회원 세션을 회원 세션으로 연결·통합
    const guestSessions = await env.DB.prepare(
      `SELECT session_id, started_at, last_active_at, active_stay_sec, room
       FROM visit_sessions
       WHERE date_key = ?1 AND visit_token = ?2
       ORDER BY started_at ASC`
    ).bind(targetDate, guestKey).all();
    const guestSessionRows = (guestSessions && Array.isArray(guestSessions.results)) ? guestSessions.results : [];
    if (guestSessionRows.length > 0) {
      const latestMemberSess = await env.DB.prepare(
        `SELECT session_id, started_at, last_active_at, active_stay_sec
         FROM visit_sessions
         WHERE date_key = ?1 AND visit_token = ?2
         ORDER BY last_active_at DESC
         LIMIT 1`
      ).bind(targetDate, memberKey).first();

      for (let i = 0; i < guestSessionRows.length; i++) {
        const gs = guestSessionRows[i];
        if (
          i === guestSessionRows.length - 1 &&
          latestMemberSess &&
          Math.abs((Number(gs.last_active_at) || nowMs) - (Number(latestMemberSess.last_active_at) || nowMs)) < SESSION_TIMEOUT_MS
        ) {
          await env.DB.prepare(
            `UPDATE visit_sessions SET
              started_at = MIN(started_at, ?2),
              last_active_at = MAX(last_active_at, ?3),
              active_stay_sec = MIN(86400, COALESCE(active_stay_sec, 0) + ?4),
              is_member = 1,
              user_id = ?5,
              anonymous_id = ?6
             WHERE session_id = ?1`
          ).bind(
            latestMemberSess.session_id,
            Number(gs.started_at) || nowMs,
            Math.max(Number(gs.last_active_at) || nowMs, nowMs),
            Number(gs.active_stay_sec) || 0,
            cleanUid,
            cleanAnon
          ).run().catch(() => {});
          await env.DB.prepare(`DELETE FROM visit_sessions WHERE session_id = ?1`).bind(gs.session_id).run().catch(() => {});
        } else {
          await env.DB.prepare(
            `UPDATE visit_sessions SET
              visit_token = ?2,
              user_id = ?3,
              anonymous_id = ?4,
              is_member = 1
             WHERE session_id = ?1`
          ).bind(gs.session_id, memberKey, cleanUid, cleanAnon).run().catch(() => {});
        }
      }
    }

    // 3) 만약 이 anonymous_id가 오직 이 user_id 1명에게만 연결된 단독 기기라면,
    //    과거 날짜의 미연결 비회원 행에도 user_id를 연결하여 기간별(7일/30일/90일) 순방문자 중복을 제거
    const linkCountRow = await env.DB.prepare(
      `SELECT COUNT(DISTINCT user_id) AS cnt FROM visitor_identity_links WHERE anonymous_id = ?1`
    ).bind(cleanAnon).first();
    if (Number(linkCountRow && linkCountRow.cnt) === 1) {
      await env.DB.prepare(
        `UPDATE daily_visitors
         SET user_id = ?2
         WHERE visit_token = ?1 AND (user_id = '' OR user_id IS NULL)`
      ).bind(guestKey, cleanUid).run().catch(() => {});
    }

    if (_linkedAnonMemberCache.size > 2000) {
      _linkedAnonMemberCache.clear();
    }
    _linkedAnonMemberCache.add(linkCacheKey);
    return true;
  } catch (e) {
    return false;
  }
}

async function syncVisitSessionRecordInDb(env, {
  dateKey,
  canonicalKey,
  cleanUid,
  cleanAnon,
  isMem,
  isAdmin,
  room,
  now,
  addActiveSec = 0
}) {
  if (!env || !env.DB || !dateKey || !canonicalKey) return;
  const latest = await env.DB.prepare(
    `SELECT session_id, last_active_at, active_stay_sec
     FROM visit_sessions
     WHERE date_key = ?1 AND visit_token = ?2
     ORDER BY last_active_at DESC
     LIMIT 1`
  ).bind(String(dateKey), canonicalKey).first();

  const deltaSec = Math.max(0, Math.min(3600, Math.round(Number(addActiveSec) || 0)));

  if (!latest || (now - (Number(latest.last_active_at) || 0)) >= SESSION_TIMEOUT_MS) {
    const sessionId = `${dateKey}|${canonicalKey}|${now}`;
    await env.DB.prepare(
      `INSERT INTO visit_sessions (
        session_id, date_key, visit_token, user_id, anonymous_id,
        is_member, is_admin, room, started_at, last_active_at, active_stay_sec, stay_version
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10, 2)
      ON CONFLICT(session_id) DO UPDATE SET
        last_active_at = MAX(visit_sessions.last_active_at, ?9),
        active_stay_sec = MIN(86400, COALESCE(visit_sessions.active_stay_sec, 0) + ?10)`
    ).bind(
      sessionId,
      String(dateKey),
      canonicalKey,
      cleanUid,
      cleanAnon,
      isMem,
      isAdmin,
      String(room || 'island-1'),
      now,
      deltaSec
    ).run().catch(() => {});
  } else {
    await env.DB.prepare(
      `UPDATE visit_sessions SET
        last_active_at = MAX(last_active_at, ?2),
        active_stay_sec = MIN(86400, COALESCE(active_stay_sec, 0) + ?3),
        room = ?4,
        is_member = CASE WHEN ?5 = 1 THEN 1 ELSE is_member END,
        user_id = CASE WHEN ?6 != '' THEN ?6 ELSE user_id END,
        anonymous_id = CASE WHEN ?7 != '' THEN ?7 ELSE anonymous_id END,
        is_admin = CASE WHEN ?8 = 1 THEN 1 ELSE is_admin END,
        stay_version = 2
       WHERE session_id = ?1`
    ).bind(
      latest.session_id,
      now,
      deltaSec,
      String(room || 'island-1'),
      isMem,
      cleanUid,
      cleanAnon,
      isAdmin
    ).run().catch(() => {});
  }
}

export async function recordDailyVisitInDb(env, dateKey, visitToken, room = 'island-1', meta = {}) {
  if (!env || !env.DB || !dateKey) return null;
  try {
    await ensureSchema(env);
    const now = Number(meta && meta.nowMs) || Date.now();
    const cleanUid = String((meta && meta.memberUid) || '').trim();
    const cleanAnon = normalizeAnonymousId((meta && meta.anonymousId) || '');
    const nick = String((meta && meta.nickname) || '').trim().slice(0, 16);
    const isMem = Boolean(cleanUid || (meta && meta.isMember)) ? 1 : 0;
    const isAdmin = (await isOperatorUserOrSession(env, {
      memberUid: cleanUid,
      nickname: nick,
      isAdminFlag: Boolean(meta && meta.isAdmin)
    }))
      ? 1
      : 0;

    // 비회원으로 방문했다가 로그인한 경우 먼저 당일 익명 행과 회원 행을 병합(중복 집계 방지)
    // 이미 오늘 동일 (anonymousId, memberUid) 병합을 완료했다면 반복 SQL 조회를 건너뜁니다.
    const linkCacheKey = `${String(dateKey)}|${cleanAnon}|${cleanUid}`;
    if (cleanUid && cleanAnon && !_linkedAnonMemberCache.has(linkCacheKey)) {
      const guestKey = cleanAnon.startsWith('a:') ? cleanAnon : `a:${cleanAnon}`;
      const existingGuest = await env.DB.prepare(
        `SELECT visit_token FROM daily_visitors WHERE date_key = ?1 AND visit_token = ?2 LIMIT 1`
      ).bind(String(dateKey), guestKey).first();
      if (existingGuest) {
        await linkAnonymousToMemberInDb(env, dateKey, cleanAnon, cleanUid, now, {
          room,
          nickname: nick,
          isAdmin: isAdmin === 1
        });
        const canonicalKeyAfterLink = buildCanonicalVisitorKey(cleanUid, cleanAnon, visitToken);
        await syncVisitSessionRecordInDb(env, {
          dateKey,
          canonicalKey: canonicalKeyAfterLink,
          cleanUid,
          cleanAnon,
          isMem: 1,
          isAdmin,
          room,
          now,
          addActiveSec: 0
        });
        const cntRow = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM daily_visitors WHERE date_key = ?1 AND COALESCE(is_admin, 0) = 0`
        ).bind(String(dateKey)).first();
        return Math.max(1, Number(cntRow && cntRow.cnt) || 1);
      }
      // 당일 비회원 행이 없더라도 연결 테이블 및 과거 기록 연결 유지 (1회 실행 후 _linkedAnonMemberCache에 캐싱됨)
      await linkAnonymousToMemberInDb(env, dateKey, cleanAnon, cleanUid, now, {
        room,
        nickname: nick,
        isAdmin: isAdmin === 1
      });
    }

    const canonicalKey = buildCanonicalVisitorKey(cleanUid, cleanAnon, visitToken);

    // 원자적(Atomic) 방문 기록 및 30분 세션 판정:
    // - 최초 접속: session_count = 1
    // - 마지막 활동(last_seen_at) 이후 30분(1,800,000ms) 미만: 새로고침·페이지 이동·다중 탭·단기 재접속이므로 동일 세션 유지
    // - 마지막 활동 이후 30분 이상 경과: 새로운 방문 세션으로 계산 (session_count + 1)
    await env.DB.prepare(
      `INSERT INTO daily_visitors (
        date_key, visit_token, first_seen_at, last_seen_at, room,
        stay_sec, nickname, is_member, user_id, anonymous_id, session_count, is_admin,
        active_stay_sec, stay_version
      )
      VALUES (?1, ?2, ?3, ?3, ?4, 0, ?5, ?6, ?7, ?8, 1, ?9, 0, 2)
      ON CONFLICT(date_key, visit_token) DO UPDATE SET
        session_count = CASE
          WHEN (?3 - daily_visitors.last_seen_at) >= 1800000 THEN COALESCE(daily_visitors.session_count, 1) + 1
          ELSE COALESCE(daily_visitors.session_count, 1)
        END,
        last_seen_at = MAX(daily_visitors.last_seen_at, ?3),
        room = ?4,
        nickname = CASE WHEN ?5 != '' THEN ?5 ELSE daily_visitors.nickname END,
        is_member = CASE WHEN ?6 = 1 THEN 1 ELSE daily_visitors.is_member END,
        user_id = CASE WHEN ?7 != '' THEN ?7 ELSE COALESCE(daily_visitors.user_id, '') END,
        anonymous_id = CASE WHEN ?8 != '' THEN ?8 ELSE COALESCE(daily_visitors.anonymous_id, '') END,
        is_admin = CASE WHEN ?9 = 1 THEN 1 ELSE COALESCE(daily_visitors.is_admin, 0) END,
        stay_version = 2`
    ).bind(
      String(dateKey),
      canonicalKey,
      now,
      String(room || 'island-1'),
      nick,
      isMem,
      cleanUid,
      cleanAnon,
      isAdmin
    ).run();

    await syncVisitSessionRecordInDb(env, {
      dateKey,
      canonicalKey,
      cleanUid,
      cleanAnon,
      isMem,
      isAdmin,
      room,
      now,
      addActiveSec: 0
    });

    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM daily_visitors WHERE date_key = ?1 AND COALESCE(is_admin, 0) = 0`
    ).bind(String(dateKey)).first();
    return Math.max(1, Number(row && row.cnt) || 1);
  } catch (e) {
    return null;
  }
}

export async function addDailyStayInDb(env, dateKey, visitToken, addSec = 0, meta = {}) {
  if (!env || !env.DB || !dateKey) return false;
  const cleanSec = Math.max(0, Math.min(3600, Math.round(Number(addSec) || 0)));
  try {
    await ensureSchema(env);
    const now = Number(meta && meta.nowMs) || Date.now();
    const room = String((meta && meta.room) || 'island-1');
    const nick = String((meta && meta.nickname) || '').trim().slice(0, 16);
    const cleanUid = String((meta && meta.memberUid) || '').trim();
    const cleanAnon = normalizeAnonymousId((meta && meta.anonymousId) || '');
    const isMem = Boolean(cleanUid || (meta && meta.isMember)) ? 1 : 0;
    const isAdmin = (await isOperatorUserOrSession(env, {
      memberUid: cleanUid,
      nickname: nick,
      isAdminFlag: Boolean(meta && meta.isAdmin)
    }))
      ? 1
      : 0;

    const canonicalKey = buildCanonicalVisitorKey(cleanUid, cleanAnon, visitToken);

    await env.DB.prepare(
      `INSERT INTO daily_visitors (
        date_key, visit_token, first_seen_at, last_seen_at, room,
        stay_sec, nickname, is_member, user_id, anonymous_id, session_count, is_admin,
        active_stay_sec, stay_version
      )
      VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, ?10, ?5, 2)
      ON CONFLICT(date_key, visit_token) DO UPDATE SET
        session_count = CASE
          WHEN (?3 - daily_visitors.last_seen_at) >= 1800000 THEN COALESCE(daily_visitors.session_count, 1) + 1
          ELSE COALESCE(daily_visitors.session_count, 1)
        END,
        last_seen_at = MAX(daily_visitors.last_seen_at, ?3),
        room = ?4,
        stay_sec = MIN(86400, daily_visitors.stay_sec + ?5),
        active_stay_sec = MIN(86400, COALESCE(daily_visitors.active_stay_sec, 0) + ?5),
        stay_version = 2,
        nickname = CASE WHEN ?6 != '' THEN ?6 ELSE daily_visitors.nickname END,
        is_member = CASE WHEN ?7 = 1 THEN 1 ELSE daily_visitors.is_member END,
        user_id = CASE WHEN ?8 != '' THEN ?8 ELSE COALESCE(daily_visitors.user_id, '') END,
        anonymous_id = CASE WHEN ?9 != '' THEN ?9 ELSE COALESCE(daily_visitors.anonymous_id, '') END,
        is_admin = CASE WHEN ?10 = 1 THEN 1 ELSE COALESCE(daily_visitors.is_admin, 0) END`
    ).bind(
      String(dateKey),
      canonicalKey,
      now,
      room,
      cleanSec,
      nick,
      isMem,
      cleanUid,
      cleanAnon,
      isAdmin
    ).run();

    await syncVisitSessionRecordInDb(env, {
      dateKey,
      canonicalKey,
      cleanUid,
      cleanAnon,
      isMem,
      isAdmin,
      room,
      now,
      addActiveSec: cleanSec
    });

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
      await env.DB.prepare(`DELETE FROM visit_sessions`).run().catch(() => {});
      await env.DB.prepare(`DELETE FROM visitor_identity_links`).run().catch(() => {});
    } else {
      const targetDate = String(dateKey || kstDateKey());
      await env.DB.prepare(`DELETE FROM daily_visitors WHERE date_key = ?1`).bind(targetDate).run();
      await env.DB.prepare(`DELETE FROM visit_sessions WHERE date_key = ?1`).bind(targetDate).run().catch(() => {});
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
              SUM(MAX(COALESCE(active_stay_sec, 0), COALESCE(stay_sec, 0))) AS total_stay_sec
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
              SUM(MAX(COALESCE(active_stay_sec, 0), COALESCE(stay_sec, 0))) AS total_stay_sec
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

    // 4. 최근 방문자 및 머문 시간 목록 (최대 50건 — 실제 전면 체류시간 기준)
    const recentVisitorRows = await env.DB.prepare(
      `SELECT date_key, visit_token, first_seen_at, last_seen_at, room,
              COALESCE(stay_sec, 0) AS stay_sec,
              COALESCE(active_stay_sec, 0) AS active_stay_sec,
              COALESCE(session_count, 1) AS session_count,
              COALESCE(nickname, '') AS nickname,
              COALESCE(is_member, 0) AS is_member,
              COALESCE(user_id, '') AS user_id,
              COALESCE(anonymous_id, '') AS anonymous_id
       FROM daily_visitors
       WHERE COALESCE(is_admin, 0) = 0
       ORDER BY date_key DESC, last_seen_at DESC
       LIMIT 50`
    ).all();
    const recentVisitors = ((recentVisitorRows && recentVisitorRows.results) || []).map(v => {
      const firstAt = Number(v.first_seen_at) || 0;
      const lastAt = Number(v.last_seen_at) || firstAt;
      const staySec = Math.max(Number(v.active_stay_sec) || 0, Number(v.stay_sec) || 0);
      const sessionCount = Math.max(1, Number(v.session_count) || 1);
      const tokenStr = String(v.visit_token || '');
      const isOnline = v.date_key === todayKey && onlineTokenSet.has(tokenStr);
      return {
        dateKey: String(v.date_key || ''),
        visitToken: tokenStr ? tokenStr.slice(0, 8) : '-',
        visitTokenFull: tokenStr,
        userId: String(v.user_id || ''),
        anonymousId: String(v.anonymous_id || ''),
        nickname: String(v.nickname || '').trim() || '바다 여행자',
        isMember: Boolean(Number(v.is_member)),
        sessionCount,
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

// ---------------------------------------------------------------------------
// 채팅·비매너 사용자 신고 기록 및 영구 차단(블랙리스트) DB 헬퍼
// ---------------------------------------------------------------------------
function hasDb(env) {
  return Boolean(env && env.DB && typeof env.DB.prepare === 'function');
}

function isProductionEnv(env) {
  return String((env && env.ENV_NAME) || '') === 'production';
}

export async function recordUserReportInDb(env, report = {}) {
  if (!hasDb(env) || !isProductionEnv(env)) return null;
  try {
    await ensureSchema(env);
    const now = Number(report.createdAt) || Date.now();
    const id = String(report.id || `rep_${now}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 64);
    const room = String(report.room || 'island-1').slice(0, 24);
    const space = String(report.space || 'public').slice(0, 48);
    const reporterName = String(report.reporterName || '익명').slice(0, 24);
    const reporterUid = String(report.reporterUid || '').slice(0, 80);
    const reporterToken = String(report.reporterToken || '').slice(0, 48);
    const targetId = String(report.targetId || '').slice(0, 64);
    const targetName = String(report.targetName || '익명').slice(0, 24);
    const targetUid = String(report.targetUid || '').slice(0, 80);
    const targetAnonId = String(report.targetAnonId || '').slice(0, 64);
    const targetToken = String(report.targetToken || '').slice(0, 48);
    const targetIp = String(report.targetIp || '').slice(0, 64);
    const reportedText = String(report.reportedText || '').slice(0, 300);
    const recentChats = String(report.recentChats || '').slice(0, 600);

    await env.DB.prepare(
      `INSERT INTO user_reports
         (id, room, space, reporter_name, reporter_uid, reporter_token,
          target_id, target_name, target_uid, target_anon_id, target_token, target_ip,
          reported_text, recent_chats, status, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 'pending', ?15)`
    )
      .bind(
        id,
        room,
        space,
        reporterName,
        reporterUid,
        reporterToken,
        targetId,
        targetName,
        targetUid,
        targetAnonId,
        targetToken,
        targetIp,
        reportedText,
        recentChats,
        now
      )
      .run();
    return id;
  } catch (e) {
    return null;
  }
}

export async function updateUserReportStatusInDb(env, reportId, status = 'kicked') {
  if (!hasDb(env) || !reportId) return false;
  try {
    await ensureSchema(env);
    await env.DB.prepare(`UPDATE user_reports SET status = ?1 WHERE id = ?2`)
      .bind(String(status || 'kicked').slice(0, 24), String(reportId).slice(0, 64))
      .run();
    return true;
  } catch (e) {
    return false;
  }
}

export async function deleteUserReportInDb(env, reportId = '', clearAll = false) {
  if (!hasDb(env)) return false;
  try {
    await ensureSchema(env);
    if (clearAll) {
      await env.DB.prepare(`DELETE FROM user_reports`).run();
      return true;
    }
    const cleanId = String(reportId || '').trim().slice(0, 64);
    if (!cleanId) return false;
    await env.DB.prepare(`DELETE FROM user_reports WHERE id = ?1`).bind(cleanId).run();
    return true;
  } catch (e) {
    return false;
  }
}

// 차단 유저(banned_users) 30초 TTL 인메모리 캐시 (매 접속마다 D1 쿼리하는 병목 제거)
const _bannedUsersCache = {
  loadedAt: 0,
  rows: null,
  pending: null
};

export function invalidateBannedUsersCache() {
  _bannedUsersCache.loadedAt = 0;
  _bannedUsersCache.rows = null;
  _bannedUsersCache.pending = null;
}

export async function banUserInDb(env, opts = {}) {
  if (!hasDb(env)) return null;
  try {
    await ensureSchema(env);
    const now = Date.now();
    const userId = String(opts.userId || '').trim().slice(0, 80);
    const anonymousId = String(opts.anonymousId || '').trim().slice(0, 64);
    const visitToken = String(opts.visitToken || '').trim().slice(0, 48);
    const ipKey = String(opts.ipKey || '').trim().slice(0, 64);
    const nickname = String(opts.nickname || opts.name || '차단 대상').trim().slice(0, 24);
    const reason = String(opts.reason || '비매너 채팅/행위 신고 처리').trim().slice(0, 240);
    const reportId = String(opts.reportId || '').trim().slice(0, 64);

    if (!userId && !anonymousId && !visitToken && !ipKey) {
      return null;
    }

    // 동일 식별자로 이미 차단된 항목이 있으면 최신 사유와 시간으로 덮어쓰기 위해 기존 중복 정리
    const conds = [];
    const params = [];
    if (userId) {
      conds.push(`user_id = ?${params.length + 1}`);
      params.push(userId);
    }
    if (anonymousId) {
      conds.push(`anonymous_id = ?${params.length + 1}`);
      params.push(anonymousId);
    }
    if (visitToken) {
      conds.push(`visit_token = ?${params.length + 1}`);
      params.push(visitToken);
    }
    if (conds.length > 0) {
      await env.DB.prepare(`DELETE FROM banned_users WHERE ${conds.join(' OR ')}`)
        .bind(...params)
        .run()
        .catch(() => {});
    }

    const banId = `ban_${now}_${Math.random().toString(36).slice(2, 7)}`;
    await env.DB.prepare(
      `INSERT INTO banned_users (ban_id, user_id, anonymous_id, visit_token, ip_key, nickname, reason, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    )
      .bind(banId, userId, anonymousId, visitToken, ipKey, nickname, reason, now)
      .run();

    invalidateBannedUsersCache();

    if (reportId) {
      await env.DB.prepare(`UPDATE user_reports SET status = 'banned' WHERE id = ?1`)
        .bind(reportId)
        .run()
        .catch(() => {});
    }
    if (userId) {
      await env.DB.prepare(`UPDATE user_reports SET status = 'banned' WHERE target_uid = ?1`)
        .bind(userId)
        .run()
        .catch(() => {});
    } else if (visitToken) {
      await env.DB.prepare(`UPDATE user_reports SET status = 'banned' WHERE target_token = ?1`)
        .bind(visitToken)
        .run()
        .catch(() => {});
    }

    return banId;
  } catch (e) {
    return null;
  }
}

export async function unbanUserInDb(env, banId = '') {
  if (!hasDb(env)) return false;
  try {
    await ensureSchema(env);
    const cleanId = String(banId || '').trim().slice(0, 64);
    if (!cleanId) return false;
    await env.DB.prepare(`DELETE FROM banned_users WHERE ban_id = ?1`).bind(cleanId).run();
    invalidateBannedUsersCache();
    return true;
  } catch (e) {
    return false;
  }
}

export async function isUserBannedInDb(env, { userId = '', anonymousId = '', visitToken = '', ipKey = '' } = {}) {
  if (!hasDb(env)) return null;
  try {
    const uid = String(userId || '').trim();
    const anon = String(anonymousId || '').trim();
    const tok = String(visitToken || '').trim();
    const ip = String(ipKey || '').trim();
    const checkIp = ip && ip !== 'unknown' ? ip : '';
    if (!uid && !anon && !tok && !checkIp) return null;

    const nowMs = Date.now();
    if (!Array.isArray(_bannedUsersCache.rows) || nowMs - _bannedUsersCache.loadedAt > 30000) {
      if (!_bannedUsersCache.pending) {
        _bannedUsersCache.pending = (async () => {
          try {
            await ensureSchema(env);
            const res = await env.DB.prepare(
              `SELECT ban_id, user_id, anonymous_id, visit_token, ip_key, nickname, reason, created_at
               FROM banned_users`
            ).all();
            _bannedUsersCache.rows = (res && Array.isArray(res.results)) ? res.results : [];
            _bannedUsersCache.loadedAt = Date.now();
          } catch (err) {
            if (!Array.isArray(_bannedUsersCache.rows)) _bannedUsersCache.rows = [];
          } finally {
            _bannedUsersCache.pending = null;
          }
        })();
      }
      await _bannedUsersCache.pending;
    }

    const rows = _bannedUsersCache.rows || [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      if (
        (uid && r.user_id && r.user_id === uid) ||
        (anon && r.anonymous_id && r.anonymous_id === anon) ||
        (tok && r.visit_token && r.visit_token === tok) ||
        (checkIp && r.ip_key && r.ip_key === checkIp)
      ) {
        return {
          ban_id: r.ban_id,
          nickname: r.nickname,
          reason: r.reason,
          created_at: r.created_at
        };
      }
    }
    return null;
  } catch (e) {
    return null;
  }
}

export async function listUserReportsAndBansInDb(env) {
  if (!hasDb(env)) return { userReports: [], bannedUsers: [] };
  try {
    await ensureSchema(env);
    const [repRes, banRes] = await Promise.all([
      env.DB.prepare(
        `SELECT id, room, space, reporter_name, reporter_uid, reporter_token,
                target_id, target_name, target_uid, target_anon_id, target_token, target_ip,
                reported_text, recent_chats, status, created_at
         FROM user_reports
         ORDER BY created_at DESC
         LIMIT 100`
      )
        .all()
        .catch(() => ({ results: [] })),
      env.DB.prepare(
        `SELECT ban_id, user_id, anonymous_id, visit_token, ip_key, nickname, reason, created_at
         FROM banned_users
         ORDER BY created_at DESC
         LIMIT 200`
      )
        .all()
        .catch(() => ({ results: [] }))
    ]);

    const bannedList = ((banRes && banRes.results) || []).map(b => ({
      banId: String(b.ban_id || ''),
      userId: String(b.user_id || ''),
      anonymousId: String(b.anonymous_id || ''),
      visitToken: String(b.visit_token || ''),
      ipKey: String(b.ip_key || ''),
      nickname: String(b.nickname || ''),
      reason: String(b.reason || ''),
      createdAt: Number(b.created_at) || 0
    }));

    const bannedUidSet = new Set(bannedList.map(b => b.userId).filter(Boolean));
    const bannedAnonSet = new Set(bannedList.map(b => b.anonymousId).filter(Boolean));
    const bannedTokenSet = new Set(bannedList.map(b => b.visitToken).filter(Boolean));

    const userReports = ((repRes && repRes.results) || []).map(r => {
      const tUid = String(r.target_uid || '');
      const tAnon = String(r.target_anon_id || '');
      const tTok = String(r.target_token || '');
      const isCurrentlyBanned =
        (tUid && bannedUidSet.has(tUid)) ||
        (tAnon && bannedAnonSet.has(tAnon)) ||
        (tTok && bannedTokenSet.has(tTok));
      const rawStatus = String(r.status || 'pending');
      return {
        id: String(r.id || ''),
        room: String(r.room || 'island-1'),
        space: String(r.space || 'public'),
        reporterName: String(r.reporter_name || '익명'),
        reporterUid: String(r.reporter_uid || ''),
        reporterToken: String(r.reporter_token || ''),
        targetId: String(r.target_id || ''),
        targetName: String(r.target_name || '익명'),
        targetUid: tUid,
        targetAnonId: tAnon,
        targetToken: tTok,
        targetIp: String(r.target_ip || ''),
        reportedText: String(r.reported_text || ''),
        recentChats: String(r.recent_chats || ''),
        status: isCurrentlyBanned ? 'banned' : rawStatus,
        isBanned: Boolean(isCurrentlyBanned),
        createdAt: Number(r.created_at) || 0
      };
    });

    return {
      userReports,
      bannedUsers: bannedList
    };
  } catch (e) {
    return { userReports: [], bannedUsers: [] };
  }
}

export async function saveUserInquiryToDb(env, payload = {}) {
  if (!hasDb(env)) return null;
  try {
    await ensureSchema(env);
    const now = Date.now();
    const id = 'inq_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    const rawCat = String(payload.category || '건의사항').trim();
    const allowedCats = ['건의사항', '버그·오류 제보', '기타 문의'];
    const category = allowedCats.includes(rawCat) ? rawCat : '건의사항';
    const authorName = String(payload.authorName || '윤슬다이버').trim().slice(0, 24) || '윤슬다이버';
    const userId = String(payload.userId || '').trim().slice(0, 80);
    const anonymousId = normalizeAnonymousId(payload.anonymousId || '');
    const room = String(payload.room || 'island-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'island-1';
    const ipKey = String(payload.ipKey || '').trim().slice(0, 64);
    const content = String(payload.content || '').replace(/\r\n/g, '\n').trim().slice(0, 500);
    if (!content) return null;

    await env.DB.prepare(
      `INSERT INTO user_inquiries (id, category, author_name, user_id, anonymous_id, room, ip_key, content, status, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'pending', ?9)`
    )
      .bind(id, category, authorName, userId, anonymousId, room, ipKey, content, now)
      .run();

    // 최대 500건까지만 유지 (오래된 확인완료 건 자동 정리)
    await env.DB.prepare(
      `DELETE FROM user_inquiries
       WHERE id NOT IN (
         SELECT id FROM user_inquiries ORDER BY created_at DESC LIMIT 500
       )`
    )
      .run()
      .catch(() => {});

    return {
      id,
      category,
      authorName,
      userId,
      anonymousId,
      room,
      ipKey,
      content,
      status: 'pending',
      createdAt: now
    };
  } catch (e) {
    return null;
  }
}

export async function listUserInquiriesInDb(env, limit = 200) {
  if (!hasDb(env)) return [];
  try {
    await ensureSchema(env);
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200));
    const res = await env.DB.prepare(
      `SELECT id, category, author_name, user_id, anonymous_id, room, ip_key, content, status, created_at
       FROM user_inquiries
       ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END ASC, created_at DESC
       LIMIT ?1`
    )
      .bind(safeLimit)
      .all()
      .catch(() => ({ results: [] }));

    return ((res && res.results) || []).map(row => ({
      id: String(row.id || ''),
      category: String(row.category || '건의사항'),
      authorName: String(row.author_name || '윤슬다이버'),
      userId: String(row.user_id || ''),
      anonymousId: String(row.anonymous_id || ''),
      room: String(row.room || 'island-1'),
      ipKey: String(row.ip_key || ''),
      content: String(row.content || ''),
      status: String(row.status || 'pending'),
      createdAt: Number(row.created_at) || 0
    }));
  } catch (e) {
    return [];
  }
}

export async function updateUserInquiryStatusInDb(env, inquiryId = '', status = 'resolved') {
  if (!hasDb(env)) return false;
  try {
    await ensureSchema(env);
    const cleanId = String(inquiryId || '').trim().slice(0, 64);
    if (!cleanId) return false;
    const nextStatus = status === 'pending' ? 'pending' : 'resolved';
    await env.DB.prepare(`UPDATE user_inquiries SET status = ?1 WHERE id = ?2`)
      .bind(nextStatus, cleanId)
      .run();
    return true;
  } catch (e) {
    return false;
  }
}

export async function deleteUserInquiryInDb(env, inquiryId = '', clearScope = '') {
  if (!hasDb(env)) return false;
  try {
    await ensureSchema(env);
    if (clearScope === 'all') {
      await env.DB.prepare(`DELETE FROM user_inquiries`).run();
      return true;
    }
    if (clearScope === 'resolved') {
      await env.DB.prepare(`DELETE FROM user_inquiries WHERE status = 'resolved'`).run();
      return true;
    }
    const cleanId = String(inquiryId || '').trim().slice(0, 64);
    if (!cleanId) return false;
    await env.DB.prepare(`DELETE FROM user_inquiries WHERE id = ?1`).bind(cleanId).run();
    return true;
  } catch (e) {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 메인 해변 조개편지 영구 보관(아카이브) DB 헬퍼 (운영계 전용)
// ---------------------------------------------------------------------------
export async function upsertShellLetterArchiveInDb(env, shell = {}, room = 'island-1') {
  if (!hasDb(env) || !isProductionEnv(env)) return false;
  try {
    await ensureSchema(env);
    const id = String(shell && shell.id ? shell.id : '').trim().slice(0, 48);
    const message = String(shell && shell.message ? shell.message : '').trim().slice(0, 400);
    if (!id || !message) return false;

    const cleanRoom = String(room || shell.room || 'island-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'island-1';
    const author = String(shell.author || '익명').trim().slice(0, 24) || '익명';
    const authorKey = String(shell.authorKey || '').trim().slice(0, 80);
    const authorUid = String(shell.authorUid || '').trim().slice(0, 80);
    const authorAnonId = String(shell.authorAnonId || '').trim().slice(0, 64);
    const authorIp = String(shell.authorIp || '').trim().slice(0, 64);
    const likes = Array.isArray(shell.likes)
      ? shell.likes.length
      : Math.max(0, Math.floor(Number(shell.likes !== undefined ? shell.likes : shell.likeCount) || 0));
    const hidden = shell.hidden ? 1 : 0;
    const reportsArr = Array.isArray(shell.reports) ? shell.reports : [];
    const reportCount = Math.max(reportsArr.length, Math.max(0, Math.floor(Number(shell.reportCount) || 0)));
    const reasonsArr = reportsArr.length > 0
      ? Array.from(new Set(reportsArr.map(r => r && (r.label || r.reason)).filter(Boolean)))
      : (Array.isArray(shell.reasons) ? shell.reasons.filter(Boolean) : []);
    const reportReasons = JSON.stringify(reasonsArr).slice(0, 400);
    const createdAt = Number(shell.createdAt) || Date.now();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO shell_letters_archive
         (id, room, author, author_key, author_uid, author_anon_id, author_ip,
          message, likes, hidden, report_count, report_reasons, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
       ON CONFLICT(id) DO UPDATE SET
         room = CASE WHEN excluded.room != '' THEN excluded.room ELSE shell_letters_archive.room END,
         author = CASE WHEN excluded.author != '' THEN excluded.author ELSE shell_letters_archive.author END,
         likes = MAX(shell_letters_archive.likes, excluded.likes),
         hidden = excluded.hidden,
         report_count = MAX(shell_letters_archive.report_count, excluded.report_count),
         report_reasons = CASE WHEN excluded.report_reasons != '[]' THEN excluded.report_reasons ELSE shell_letters_archive.report_reasons END,
         updated_at = excluded.updated_at`
    )
      .bind(
        id,
        cleanRoom,
        author,
        authorKey,
        authorUid,
        authorAnonId,
        authorIp,
        message,
        likes,
        hidden,
        reportCount,
        reportReasons,
        createdAt,
        now
      )
      .run();
    return true;
  } catch (e) {
    return false;
  }
}

export async function deleteShellLetterArchiveInDb(env, shellId = '', clearReported = false) {
  if (!hasDb(env) || !isProductionEnv(env)) return false;
  try {
    await ensureSchema(env);
    if (clearReported) {
      await env.DB.prepare(`DELETE FROM shell_letters_archive WHERE report_count > 0 OR hidden = 1`).run();
      return true;
    }
    const cleanId = String(shellId || '').trim().slice(0, 48);
    if (!cleanId) return false;
    await env.DB.prepare(`DELETE FROM shell_letters_archive WHERE id = ?1`).bind(cleanId).run();
    return true;
  } catch (e) {
    return false;
  }
}

export async function listShellLettersArchiveInDb(env, limit = 300) {
  if (!hasDb(env) || !isProductionEnv(env)) return [];
  try {
    await ensureSchema(env);
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 300));
    const res = await env.DB.prepare(
      `SELECT id, room, author, author_key, author_uid, author_anon_id, author_ip,
              message, likes, hidden, report_count, report_reasons, created_at, updated_at
       FROM shell_letters_archive
       ORDER BY created_at DESC
       LIMIT ?1`
    )
      .bind(safeLimit)
      .all()
      .catch(() => ({ results: [] }));

    return ((res && res.results) || []).map(row => {
      let reasons = [];
      try {
        const parsed = JSON.parse(String(row.report_reasons || '[]'));
        if (Array.isArray(parsed)) reasons = parsed.filter(Boolean);
      } catch (e) {}
      const createdAt = Number(row.created_at) || 0;
      return {
        id: String(row.id || ''),
        room: String(row.room || 'island-1'),
        author: String(row.author || '익명'),
        authorKey: String(row.author_key || ''),
        authorUid: String(row.author_uid || ''),
        authorAnonId: String(row.author_anon_id || ''),
        authorIp: String(row.author_ip || ''),
        message: String(row.message || ''),
        likes: Math.max(0, Number(row.likes) || 0),
        hidden: Boolean(Number(row.hidden)),
        reportCount: Math.max(0, Number(row.report_count) || 0),
        reasons,
        createdAt,
        expiresAt: createdAt + 24 * 60 * 60 * 1000,
        updatedAt: Number(row.updated_at) || createdAt
      };
    });
  } catch (e) {
    return [];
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
  return now;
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

    const loginAt = await upsertUserOnLogin(env, uid, p, accessToken, refreshToken);
    const token = await signPayload(
      { uid, p, lat: loginAt, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC },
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
  if (!payload || !payload.uid || payload.signup) return null;
  try {
    const user = await getUser(env, String(payload.uid));
    if (!user) return null;
    const dbLoginAt = Number(user.last_login_at) || 0;
    const tokenLat = Number(payload.lat) || 0;
    const tokenIatMs = (Number(payload.iat) || 0) * 1000;
    if (
      (tokenLat > 0 && dbLoginAt > tokenLat + 1000) ||
      (!tokenLat && dbLoginAt > 0 && tokenIatMs > 0 && dbLoginAt > tokenIatMs + 2000)
    ) {
      return { expiredByNewLogin: true, uid: String(payload.uid) };
    }
    payload._userRow = user;
  } catch (e) {}
  return payload;
}

// 실시간 서버(WebSocket)에서 '소셜 로그인 회원'인지 서명 및 최신 세션 버전(lat)으로 확인
export async function verifyMemberToken(env, token) {
  if (!token || typeof token !== 'string' || !authReady(env)) return null;
  const payload = await verifyPayload(token.trim(), env.SESSION_SECRET);
  if (payload && payload.uid && !payload.signup) {
    try {
      const user = await getUser(env, String(payload.uid));
      if (!user) return null;
      const dbLoginAt = Number(user.last_login_at) || 0;
      const tokenLat = Number(payload.lat) || 0;
      const tokenIatMs = (Number(payload.iat) || 0) * 1000;
      if (
        (tokenLat > 0 && dbLoginAt > tokenLat + 1000) ||
        (!tokenLat && dbLoginAt > 0 && tokenIatMs > 0 && dbLoginAt > tokenIatMs + 2000)
      ) {
        return null;
      }
    } catch (e) {}
    return String(payload.uid);
  }
  return null;
}

async function handleMe(request, env, cors) {
  const sess = await readSession(request, env);
  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  if (sess.expiredByNewLogin) {
    return Response.json(
      { ok: false, error: 'session_replaced', msg: '다른 기기에서 로그인되어 로그아웃되었어요.' },
      { status: 401, headers: cors }
    );
  }
  const user = sess._userRow || (await getUser(env, sess.uid));
  if (!user) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });

  // 하루 1회 접속 선물 + 최초 가입 환영 선물은 서버 시간(KST) 기준으로만 판정 (기기 날짜 조작 방지)
  const today = kstDateKey();
  const reqAnonId = normalizeAnonymousId(request.headers.get('X-Anonymous-Id') || '');
  if (reqAnonId) {
    await linkAnonymousToMemberInDb(env, today, reqAnonId, sess.uid, Date.now(), {
      nickname: user.nickname || ''
    }).catch(() => {});
  }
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
  const dbNick = user.nickname ? String(user.nickname).trim() : '';
  const profNick = (profile && profile.config && typeof profile.config.name === 'string')
    ? profile.config.name.trim()
    : '';
  const canonicalNick = dbNick || profNick || '';
  if (canonicalNick) {
    if (profile && typeof profile === 'object') {
      if (!profile.config || typeof profile.config !== 'object') profile.config = {};
      if (!profile.config.name || profile.config.name !== canonicalNick) {
        profile.config.name = canonicalNick;
      }
    }
    if (!dbNick && profNick) {
      try {
        await env.DB.prepare('UPDATE users SET nickname = ?2 WHERE id = ?1').bind(sess.uid, canonicalNick).run();
      } catch (e) {}
    }
  }
  const cfg = PROVIDERS[user.provider] || { label: '간편' };
  return Response.json(
    {
      ok: true,
      user: {
        uid: sess.uid,
        provider: user.provider,
        providerLabel: cfg.label,
        nickname: canonicalNick,
        createdAt: user.created_at
      },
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
  const nameCheck = validateName(rawName, 16);
  if (!nameCheck.ok) {
    return Response.json(
      { ok: true, name: rawName, available: false, taken: false, blocked: true, reason: nameCheck.reason },
      { headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }
  const sess = await readSession(request, env);
  const myUid = sess && sess.uid ? sess.uid : '';
  const taken = await isNicknameTakenByOther(env, nameCheck.text, myUid);
  return Response.json(
    { ok: true, name: nameCheck.text, available: !taken, taken },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

function sanitizePublicGuestbook(rawList, ownerName = '', ownerId = '') {
  if (!Array.isArray(rawList)) return [];
  const cleanOwnerName = String(ownerName || '').trim();
  const cleanOwnerBase = cleanOwnerName.replace(/\d+$/, '').trim();
  const cleanOwnerId = String(ownerId || '').trim();
  const rawUid = cleanOwnerId.startsWith('uid_') ? cleanOwnerId.slice(4) : cleanOwnerId;
  const uidPrefixed = rawUid ? `uid_${rawUid}` : '';
  return rawList
    .filter(g => {
      if (!g || typeof g !== 'object' || !g.message || !validateShellLetter(String(g.message)).ok) return false;
      const fromNm = String(g.fromName || '').trim();
      const fromBase = fromNm.replace(/\d+$/, '').trim();
      const fromId = String(g.fromOwnerId || '').trim();
      if (rawUid && fromId && (fromId === rawUid || fromId === uidPrefixed)) return false;
      if (cleanOwnerName && fromNm && (fromNm === cleanOwnerName || (cleanOwnerBase && fromBase === cleanOwnerBase))) return false;
      return true;
    })
    .slice(0, 30)
    .map(g => {
      const fromNm = filterName(String(g.fromName || '윤슬다이버').trim(), '윤슬다이버', 16);
      const legacyId = `gb_legacy_${fromNm}_${Number(g.createdAt) || 0}_${Math.round((Number(g.x) || 0) * 100)}_${Math.round((Number(g.z) || 0) * 100)}`
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 40);
      return {
        ...g,
        id: String(g.id || legacyId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        fromName: fromNm,
        fromOwnerId: String(g.fromOwnerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48),
        message: validateShellLetter(String(g.message)).text,
        x: Number.isFinite(Number(g.x)) ? Math.round(Number(g.x) * 100) / 100 : null,
        z: Number.isFinite(Number(g.z)) ? Math.round(Number(g.z) * 100) / 100 : null,
        rotY: Number.isFinite(Number(g.rotY)) ? Math.round(Number(g.rotY) * 100) / 100 : 0,
        likes: Math.max(0, Math.floor(Number(g.likes) || 0)),
        createdAt: Number(g.createdAt) || Date.now(),
        isUnread: Boolean(g.isUnread),
        rewarded: Boolean(g.rewarded)
      };
    });
}

async function handleSaveProfile(request, env, cors) {
  const sess = await readSession(request, env);
  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  if (sess.expiredByNewLogin) {
    return Response.json(
      { ok: false, error: 'session_replaced', msg: '다른 기기에서 로그인되어 로그아웃되었어요.' },
      { status: 401, headers: cors }
    );
  }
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
  const existing = await getUser(env, sess.uid);
  const rawPrevNick = (existing && existing.nickname) ? String(existing.nickname).trim() : '';
  const prevNick = rawPrevNick && validateName(rawPrevNick, 16).ok ? rawPrevNick : '';
  let desiredNick = (profile.config && typeof profile.config.name === 'string')
    ? profile.config.name.trim().slice(0, 16)
    : '';
  if (desiredNick && !validateName(desiredNick, 16).ok) {
    desiredNick = prevNick || '윤슬다이버';
    if (profile.config) profile.config.name = desiredNick;
  }
  // 방 내 임시 중복 숫자 접미사(예: 물섬주인장2)가 계정 프로필 별명을 덮어쓰지 않도록 원래 계정 별명으로 보호
  if (prevNick && desiredNick && desiredNick !== prevNick && desiredNick.startsWith(prevNick)) {
    const tail = desiredNick.slice(prevNick.length);
    if (/^\d+$/.test(tail)) {
      desiredNick = prevNick;
      if (profile.config) profile.config.name = prevNick;
    }
  }
  let nicknameTaken = false;
  let nickToSave = desiredNick || prevNick;
  if (desiredNick) {
    nicknameTaken = await isNicknameTakenByOther(env, desiredNick, sess.uid);
    if (nicknameTaken) {
      if (prevNick) {
        nickToSave = prevNick;
      } else {
        const baseCand = desiredNick.replace(/\d+$/, '').trim().slice(0, 12) || '윤슬다이버';
        let foundUnique = '';
        for (let suffix = 2; suffix <= 99; suffix++) {
          const cand = `${baseCand}${suffix}`;
          const candTaken = await isNicknameTakenByOther(env, cand, sess.uid);
          if (!candTaken) {
            foundUnique = cand;
            break;
          }
        }
        nickToSave = foundUnique || `${baseCand}${Math.floor(100 + Math.random() * 899)}`;
        nicknameTaken = false;
      }
      if (profile.config && nickToSave) {
        profile.config.name = nickToSave;
      }
    }
  }
  if (Array.isArray(profile.myCustomFishes)) {
    profile.myCustomFishes.forEach(f => {
      if (f && typeof f === 'object' && typeof f.name === 'string') {
        f.name = filterName(f.name.trim(), '바다친구', 6);
      }
    });
  }
  if (Array.isArray(profile.releasedCustomFishes)) {
    profile.releasedCustomFishes.forEach(f => {
      if (f && typeof f === 'object' && typeof f.name === 'string') {
        f.name = filterName(f.name.trim(), '바다친구', 6);
      }
    });
  }
  if (Array.isArray(profile.sanctuaryGuestbook)) {
    profile.sanctuaryGuestbook = sanitizePublicGuestbook(profile.sanctuaryGuestbook, nickToSave || prevNick, sess.uid);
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
  if (!sess || sess.expiredByNewLogin) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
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
  const loginAt = await upsertUserOnLogin(env, payload.uid, payload.p, payload.at || '', payload.rt || '');
  const signupAnonId = normalizeAnonymousId(request.headers.get('X-Anonymous-Id') || '');
  if (signupAnonId) {
    await linkAnonymousToMemberInDb(env, kstDateKey(), signupAnonId, payload.uid, Date.now()).catch(() => {});
  }
  const token = await signPayload(
    { uid: payload.uid, p: payload.p, lat: loginAt, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC },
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

function buildSanctuaryViewFromUserRow(row) {
  if (!row || !row.profile_json) return null;
  let profile = null;
  try {
    profile = JSON.parse(row.profile_json);
  } catch (e) {
    return null;
  }
  if (!profile || typeof profile !== 'object') return null;
  const dbNick = row.nickname ? String(row.nickname).trim() : '';
  const profNick = (profile.config && typeof profile.config.name === 'string')
    ? profile.config.name.trim()
    : '';
  const rawOwnerName = (dbNick || profNick).slice(0, 16);
  if (!rawOwnerName) return null;
  const ownerName = filterName(rawOwnerName, '윤슬다이버', 16);

  const rawDecors = Array.isArray(profile.sanctuaryDecors)
    ? profile.sanctuaryDecors
    : (Array.isArray(profile.sanctuaryDecorations) ? profile.sanctuaryDecorations : []);
  const decors = [];
  for (let i = 0; i < Math.min(50, rawDecors.length); i++) {
    const d = rawDecors[i];
    if (!d) continue;
    if (Array.isArray(d)) {
      const type = String(d[0] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      if (!type) continue;
      decors.push({
        id: `sd_${i}`,
        type,
        x: Math.round((Number(d[1]) || 0) * 100) / 100,
        z: Math.round((Number(d[2]) || 0) * 100) / 100,
        rotY: Math.round((Number(d[3]) || 0) * 100) / 100
      });
    } else if (typeof d === 'object') {
      const type = String(d.type || d.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
      if (!type) continue;
      decors.push({
        id: String(d.id || `sd_${i}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
        type,
        x: Math.round((Number(d.x) || 0) * 100) / 100,
        z: Math.round((Number(d.z) || 0) * 100) / 100,
        rotY: Math.round((Number(d.rotY) || 0) * 100) / 100
      });
    }
  }
  if (decors.length === 0 && !profile.sanctuaryExplicitlyCleared) {
    decors.push(
      { id: 'sd_0', type: 'parasol', x: -0.9, z: -0.8, rotY: 0.25 },
      { id: 'sd_1', type: 'beach_chair', x: 0.42, z: -0.42, rotY: -0.12 },
      { id: 'sd_2', type: 'linen_towel', x: -2.92, z: 1.3, rotY: 0.22 }
    );
  }

  const rawFishes = Array.isArray(profile.myCustomFishes)
    ? profile.myCustomFishes
    : (Array.isArray(profile.myFishes) ? profile.myFishes : []);
  const fishes = [];
  for (let i = 0; i < rawFishes.length && fishes.length < 5; i++) {
    const f = rawFishes[i];
    if (!f || typeof f !== 'object' || f.habitat === 'public') continue;
    const rawSp = String(f.species || 'shark');
    const species = rawSp === 'seadragon' ? 'turtle' : (rawSp === 'sunfish' ? 'seal' : rawSp);
    const stage = f.stage === 'egg' ? 'egg' : (f.stage === 'baby' ? 'baby' : (f.stage === 'youth' ? 'youth' : 'adult'));
    fishes.push({
      id: String(f.id || `cf_${i}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36),
      species,
      name: filterName(String(f.name || '바다친구').trim(), '바다친구', 6),
      stage,
      eggWarmCount: Math.max(0, Math.min(10, Math.floor(Number(f.eggWarmCount) || 0))),
      justHatchedOnCradle: Boolean(f.justHatchedOnCradle),
      habitat: 'sanctuary',
      bodyColor: String(f.bodyColor || '#38bdf8').slice(0, 16),
      finColor: String(f.finColor || '#bae6fd').slice(0, 16),
      eyeStyle: String(f.eyeStyle || 'sparkle').slice(0, 24),
      pattern: String(f.pattern || 'none').slice(0, 24),
      finShape: String(f.finShape || 'basic').slice(0, 24),
      accessory: String(f.accessory || 'none').slice(0, 24),
      aura: String(f.aura || 'none').slice(0, 24),
      mode: f.publicMode === 'free' ? 'free' : 'buddy',
      likes: Math.max(0, Math.floor(Number(f.likes) || 0))
    });
  }

  const rawGb = Array.isArray(profile.sanctuaryGuestbook) ? profile.sanctuaryGuestbook : [];
  const guestbook = sanitizePublicGuestbook(rawGb, ownerName, row.id).slice(0, 15);

  const rawCheers = profile.mySanctuaryCheers !== undefined ? profile.mySanctuaryCheers : profile.sanctuaryCheerCount;
  return {
    ownerId: `uid_${row.id}`,
    ownerName,
    isMember: true,
    level: Math.max(1, Math.min(5, Math.floor(Number(profile.sanctuaryLevel) || 1))),
    cheers: Math.max(0, Math.floor(Number(rawCheers) || 0)),
    decors,
    fishes,
    guestbook,
    updatedAt: Number(row.updated_at) || Number(profile.updatedAt) || Date.now()
  };
}

async function findUserRowByOwner(env, ownerId, ownerName, excludeOwnerId = '') {
  await ensureSchema(env);
  const cleanId = String(ownerId || '').trim();
  const cleanName = String(ownerName || '').trim().slice(0, 16);
  const cleanExclude = String(excludeOwnerId || '').trim();
  const rawExcludeUid = cleanExclude.startsWith('uid_') ? cleanExclude.slice(4) : cleanExclude;
  const isExcludedRow = r => Boolean(r && rawExcludeUid && String(r.id) === String(rawExcludeUid));

  if (cleanId) {
    const rawUid = cleanId.startsWith('uid_') ? cleanId.slice(4) : cleanId;
    if (rawUid && rawUid !== rawExcludeUid) {
      const byId = await env.DB.prepare(
        'SELECT id, nickname, profile_json, updated_at FROM users WHERE id = ?1 LIMIT 1'
      ).bind(rawUid).first();
      if (byId && !isExcludedRow(byId)) return byId;
    }
  }
  if (cleanName) {
    const byNick = rawExcludeUid
      ? await env.DB.prepare(
          'SELECT id, nickname, profile_json, updated_at FROM users WHERE nickname = ?1 AND id != ?2 ORDER BY updated_at DESC LIMIT 1'
        ).bind(cleanName, rawExcludeUid).first()
      : await env.DB.prepare(
          'SELECT id, nickname, profile_json, updated_at FROM users WHERE nickname = ?1 ORDER BY updated_at DESC LIMIT 1'
        ).bind(cleanName).first();
    if (byNick && !isExcludedRow(byNick)) return byNick;

    const baseName = cleanName.replace(/\d+$/, '').trim();
    if (baseName && baseName !== cleanName) {
      const byBaseNick = rawExcludeUid
        ? await env.DB.prepare(
            'SELECT id, nickname, profile_json, updated_at FROM users WHERE nickname = ?1 AND id != ?2 ORDER BY updated_at DESC LIMIT 1'
          ).bind(baseName, rawExcludeUid).first()
        : await env.DB.prepare(
            'SELECT id, nickname, profile_json, updated_at FROM users WHERE nickname = ?1 ORDER BY updated_at DESC LIMIT 1'
          ).bind(baseName).first();
      if (byBaseNick && !isExcludedRow(byBaseNick)) return byBaseNick;
    }

    const recent = await env.DB.prepare(
      'SELECT id, nickname, profile_json, updated_at FROM users WHERE profile_json IS NOT NULL ORDER BY updated_at DESC LIMIT 60'
    ).all();
    const rows = (recent && Array.isArray(recent.results)) ? recent.results : [];
    for (const r of rows) {
      if (!r || !r.profile_json || isExcludedRow(r)) continue;
      try {
        const p = JSON.parse(r.profile_json);
        const pName = (p && p.config && typeof p.config.name === 'string') ? p.config.name.trim() : '';
        if (pName === cleanName) return r;
      } catch (e) {}
    }
    if (baseName && baseName !== cleanName) {
      for (const r of rows) {
        if (!r || !r.profile_json || isExcludedRow(r)) continue;
        try {
          const p = JSON.parse(r.profile_json);
          const pName = (p && p.config && typeof p.config.name === 'string') ? p.config.name.trim() : '';
          if (pName === baseName) return r;
        } catch (e) {}
      }
    }
  }
  return null;
}

async function handleGetSanctuaries(request, env, cors) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'no_db' }, { status: 503, headers: cors });
  }
  await ensureSchema(env);
  const url = new URL(request.url);
  const ownerName = (url.searchParams.get('ownerName') || '').trim().slice(0, 16);
  const ownerId = (url.searchParams.get('ownerId') || '').trim().slice(0, 48);
  const excludeOwnerId = (url.searchParams.get('excludeOwnerId') || '').trim().slice(0, 48);

  if (ownerName || ownerId) {
    const row = await findUserRowByOwner(env, ownerId, ownerName, excludeOwnerId);
    const view = buildSanctuaryViewFromUserRow(row);
    if (!view) {
      return Response.json({ ok: false, error: 'not_found' }, { status: 404, headers: { ...cors, 'Cache-Control': 'no-store' } });
    }
    return Response.json({ ok: true, sanctuary: view }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
  }

  const res = await env.DB.prepare(
    'SELECT id, nickname, profile_json, updated_at FROM users WHERE profile_json IS NOT NULL ORDER BY updated_at DESC LIMIT 30'
  ).all();
  const rows = (res && Array.isArray(res.results)) ? res.results : [];
  const sanctuaries = [];
  for (const r of rows) {
    const v = buildSanctuaryViewFromUserRow(r);
    if (v) sanctuaries.push(v);
  }
  return Response.json({ ok: true, sanctuaries }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
}

async function handlePostSanctuaryCheer(request, env, cors) {
  const sess = await readSession(request, env);

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json({ ok: false, error: 'bad_json' }, { status: 400, headers: cors });
  }
  if (!body || typeof body !== 'object') {
    return Response.json({ ok: false, error: 'bad_body' }, { status: 400, headers: cors });
  }

  if (body.action === 'delete') {
    await ensureSchema(env);
    const targetOwnerName = String(body.targetOwnerName || '').trim().slice(0, 16);
    const targetOwnerId = String(body.targetOwnerId || (sess && sess.uid ? `uid_${sess.uid}` : '')).trim().slice(0, 48);
    const targetRow = await findUserRowByOwner(env, targetOwnerId, targetOwnerName);
    if (!targetRow || !targetRow.profile_json) {
      return Response.json({ ok: false, error: 'target_not_found' }, { status: 404, headers: cors });
    }
    let profile;
    try {
      profile = JSON.parse(targetRow.profile_json);
    } catch (e) {
      return Response.json({ ok: false, error: 'corrupt_profile' }, { status: 500, headers: cors });
    }
    if (!profile || typeof profile !== 'object') {
      return Response.json({ ok: false, error: 'corrupt_profile' }, { status: 500, headers: cors });
    }
    const ownerNick = String(targetRow.nickname || (profile.config && profile.config.name) || targetOwnerName || '').trim();
    const entryId = String(body.entryId || body.id || '').trim();
    const delFromName = String(body.fromName || '').trim();
    const delMsg = String(body.message || '').trim();
    const sanitized = sanitizePublicGuestbook(profile.sanctuaryGuestbook, ownerNick, targetRow.id);
    profile.sanctuaryGuestbook = sanitized.filter(g => {
      if (!g) return false;
      if (entryId && String(g.id || '') === entryId) return false;
      if (delFromName && delMsg && String(g.fromName || '').trim() === delFromName && String(g.message || '').trim() === delMsg) {
        return false;
      }
      if (!delFromName && delMsg && String(g.message || '').trim() === delMsg) {
        return false;
      }
      return true;
    });
    const now = Date.now();
    profile.updatedAt = now;
    await env.DB.prepare('UPDATE users SET profile_json = ?2, updated_at = ?3 WHERE id = ?1')
      .bind(targetRow.id, JSON.stringify(profile), now)
      .run();
    return Response.json(
      { ok: true, deleted: true, cheers: Math.max(0, Math.floor(Number(profile.mySanctuaryCheers) || 0)) },
      { headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  if (!sess) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });

  const senderRow = await getUser(env, sess.uid);
  let fromName = (senderRow && senderRow.nickname) ? String(senderRow.nickname).trim() : '';
  if (!fromName && senderRow && senderRow.profile_json) {
    try {
      const sp = JSON.parse(senderRow.profile_json);
      if (sp && sp.config && typeof sp.config.name === 'string') {
        fromName = sp.config.name.trim();
      }
    } catch (e) {}
  }
  fromName = filterName(fromName || '윤슬다이버', '윤슬다이버', 16);
  const fromOwnerId = `uid_${sess.uid}`;

  const targetOwnerName = String(body.targetOwnerName || '').trim().slice(0, 16);
  const targetOwnerId = String(body.targetOwnerId || '').trim().slice(0, 48);
  const targetRow = await findUserRowByOwner(env, targetOwnerId, targetOwnerName);
  if (!targetRow || !targetRow.profile_json) {
    return Response.json({ ok: false, error: 'target_not_found' }, { status: 404, headers: cors });
  }

  let profile;
  try {
    profile = JSON.parse(targetRow.profile_json);
  } catch (e) {
    return Response.json({ ok: false, error: 'corrupt_profile' }, { status: 500, headers: cors });
  }
  if (!profile || typeof profile !== 'object') {
    return Response.json({ ok: false, error: 'corrupt_profile' }, { status: 500, headers: cors });
  }

  let modified = false;
  const rawMsg = String(body.message || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  if (rawMsg) {
    const check = validateShellLetter(rawMsg);
    if (!check.ok) {
      return Response.json(
        { ok: false, error: check.code || 'cheer_blocked', reason: check.reason },
        { status: 400, headers: cors }
      );
    }
    const cleanId = String(body.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || `gb_${Date.now()}`;
    if (!Array.isArray(profile.sanctuaryGuestbook)) profile.sanctuaryGuestbook = [];
    const exists = profile.sanctuaryGuestbook.some(g => g && g.id === cleanId);
    if (!exists) {
      profile.mySanctuaryCheers = Math.max(0, Math.floor(Number(profile.mySanctuaryCheers) || 0)) + 1;
      profile.sanctuaryGuestbook.unshift({
        id: cleanId,
        fromName,
        fromOwnerId,
        message: check.text,
        x: Number.isFinite(Number(body.x)) ? Math.round(Number(body.x) * 100) / 100 : null,
        z: Number.isFinite(Number(body.z)) ? Math.round(Number(body.z) * 100) / 100 : null,
        rotY: Number.isFinite(Number(body.rotY)) ? Math.round(Number(body.rotY) * 100) / 100 : 0,
        createdAt: Date.now(),
        isUnread: true,
        rewarded: false
      });
      const targetNick = String(targetRow.nickname || (profile.config && profile.config.name) || targetOwnerName || '').trim();
      profile.sanctuaryGuestbook = sanitizePublicGuestbook(profile.sanctuaryGuestbook, targetNick, targetRow.id);
      modified = true;
    }
  }

  const fishId = String(body.fishId || '').trim().slice(0, 36);
  if (fishId && Array.isArray(profile.myCustomFishes)) {
    const f = profile.myCustomFishes.find(it => it && String(it.id) === fishId);
    if (f) {
      const delta = Number(body.delta) === -1 ? -1 : 1;
      f.likes = Math.max(0, Math.floor(Number(f.likes) || 0) + delta);
      modified = true;
    }
  }

  const guestbookId = String(body.guestbookId || '').trim().slice(0, 36);
  if (guestbookId && Array.isArray(profile.sanctuaryGuestbook)) {
    const g = profile.sanctuaryGuestbook.find(it => it && String(it.id) === guestbookId);
    if (g) {
      const delta = Number(body.delta) === -1 ? -1 : 1;
      g.likes = Math.max(0, Math.floor(Number(g.likes) || 0) + delta);
      modified = true;
    }
  }

  if (modified) {
    const now = Date.now();
    profile.updatedAt = now;
    await env.DB.prepare('UPDATE users SET profile_json = ?2, updated_at = ?3 WHERE id = ?1')
      .bind(targetRow.id, JSON.stringify(profile), now)
      .run();
  }

  return Response.json(
    { ok: true, cheers: Math.max(0, Math.floor(Number(profile.mySanctuaryCheers) || 0)) },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

async function handleGetPublicFishes(request, env, cors) {
  if (!env.DB) {
    return Response.json({ ok: true, fishes: [] }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
  }
  await ensureSchema(env);
  const res = await env.DB.prepare(
    'SELECT id, nickname, profile_json, updated_at FROM users WHERE profile_json IS NOT NULL ORDER BY updated_at DESC LIMIT 40'
  ).all();
  const rows = (res && Array.isArray(res.results)) ? res.results : [];
  const fishes = [];
  for (const r of rows) {
    if (!r || !r.profile_json) continue;
    let profile = null;
    try {
      profile = JSON.parse(r.profile_json);
    } catch (e) {
      continue;
    }
    if (!profile || typeof profile !== 'object') continue;
    const dbNick = r.nickname ? String(r.nickname).trim() : '';
    const profNick = (profile.config && typeof profile.config.name === 'string') ? profile.config.name.trim() : '';
    const ownerName = filterName((dbNick || profNick || '윤슬다이버').slice(0, 12), '윤슬다이버', 12);
    const list = Array.isArray(profile.myCustomFishes)
      ? profile.myCustomFishes
      : (Array.isArray(profile.myFishes) ? profile.myFishes : []);
    const relList = Array.isArray(profile.releasedCustomFishes) ? profile.releasedCustomFishes : [];
    const outing =
      list.find(f => f && f.stage === 'adult' && f.habitat === 'public') ||
      relList.find(f => f && f.habitat === 'public');
    if (!outing) continue;
    const rawSp = String(outing.species || 'shark');
    const species = rawSp === 'seadragon' ? 'turtle' : (rawSp === 'sunfish' ? 'seal' : rawSp);
    fishes.push({
      id: String(outing.id || `pub_${r.id}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36),
      ownerId: `uid_${r.id}`,
      ownerName,
      name: filterName(String(outing.name || '바다친구').trim(), '바다친구', 6),
      species,
      bodyColor: String(outing.bodyColor || '#38bdf8').slice(0, 16),
      finColor: String(outing.finColor || '#bae6fd').slice(0, 16),
      eyeStyle: String(outing.eyeStyle || 'sparkle').slice(0, 24),
      pattern: String(outing.pattern || 'none').slice(0, 24),
      finShape: String(outing.finShape || 'basic').slice(0, 24),
      accessory: String(outing.accessory || 'none').slice(0, 24),
      aura: String(outing.aura || 'none').slice(0, 24),
      likes: Math.max(0, Math.floor(Number(outing.likes) || 0)),
      publicMode: outing.publicMode === 'free' ? 'free' : 'buddy',
      updatedAt: Number(r.updated_at) || Number(profile.updatedAt) || Date.now()
    });
    if (fishes.length >= 20) break;
  }
  return Response.json({ ok: true, fishes }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
}

function sanitizeMainBeachLayoutArray(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : (raw && typeof raw === 'object' && Array.isArray(raw.layout)
      ? raw.layout
      : (raw && typeof raw === 'object' && Array.isArray(raw.decors) ? raw.decors : []));
  const out = [];
  for (let i = 0; i < Math.min(80, arr.length); i++) {
    const d = arr[i];
    if (!d) continue;
    if (Array.isArray(d)) {
      const type = String(d[0] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
      if (!type) continue;
      out.push([
        type,
        Math.round((Number(d[1]) || 0) * 100) / 100,
        Math.round((Number(d[2]) || 0) * 100) / 100,
        Math.round((Number(d[3]) || 0) * 100) / 100
      ]);
    } else if (typeof d === 'object') {
      const type = String(d.type || d.kindId || d.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
      if (!type) continue;
      out.push([
        type,
        Math.round((Number(d.x) || 0) * 100) / 100,
        Math.round((Number(d.z) || 0) * 100) / 100,
        Math.round((Number(d.rotY) || 0) * 100) / 100
      ]);
    }
  }
  return out;
}

async function ensureGlobalConfigTable(env) {
  if (!env || !env.DB) return;
  await ensureSchema(env);
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS global_config (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at INTEGER
    )`
  ).run().catch(() => {});
}

const LATEST_SEED_MAIN_BEACH_LAYOUT_TS = 1794552839447;
const LATEST_SEED_MAIN_BEACH_LAYOUT = [
  ['parasol', -4.6, -1.22, 0.96],
  ['beach_chair', -2.34, -1.24, 6.43],
  ['surfboard_rack', 14.82, -7, 8.88],
  ['sandcastle', 8.63, -12.76, -2.26],
  ['palm_tree', -15.78, 1.66, 2.77],
  ['hammock', -5.41, 15.18, 6.3],
  ['linen_towel', -9.95, 10.5, 5.5],
  ['linen_towel', -10.99, 9.54, 5.48],
  ['linen_towel', -11.94, 8.52, 5.4],
  ['palm_tree', -15.11, 4.29, 1.99],
  ['palm_tree', 15.38, -6.75, -0.64],
  ['campfire_main', 12.8, 5.2, 18.85],
  ['hammock', 8.17, -14.55, 5.82],
  ['dune_flora', 14.65, -6.44, -0.65],
  ['rock_cluster', 10.14, -13.31, -0.99],
  ['rock_cluster', -3.33, 15.97, 2.89],
  ['hammock', 5.75, -15.52, -0.28],
  ['palm_tree', 9.19, -14.06, -0.71],
  ['palm_tree', 7.02, -15.16, -0.52],
  ['palm_tree', 4.6, -16.16, -0.3],
  ['picnic_set', -5.19, 0.54, 1.27],
  ['beach_chair', -15.06, 2.96, 1.71],
  ['palm_tree', -5.47, -15.55, 1.98],
  ['flamingo_tube', -4.26, -16.27, 2.61],
  ['surfboard_rack', -4.42, -15.36, 6.57],
  ['dune_flora', 14.68, -6.48, 6.45],
  ['dune_flora', 15.02, -6.27, -1.16],
  ['parasol', -7.16, -13.97, -0.03],
  ['campfire_lounge', -16.37, -4.27, 4.74],
  ['dune_flora', -3.15, 14.83, 2.88],
  ['dune_flora', -3.51, 14.74, 2.94],
  ['dune_flora', -2.74, 14.92, 4.51],
  ['dune_flora', -2.31, 15.33, 2.88],
  ['dune_flora', -2.59, 14.53, 2.88],
  ['linen_towel', -8.9, 11.43, 5.66],
  ['flamingo_tube', -8.85, 12.97, 7.58],
  ['campfire_lounge', -16.63, -2.86, 4.47],
  ['palm_tree', 16.92, 2.69, -2.66],
  ['surfboard_rack', 16.16, 1.92, 0.42],
  ['palm_tree', -7.36, 13.66, 2.75],
  ['parasol', -5.88, 13.62, -3.12],
  ['beach_chair', -6.64, -15.33, 3.47],
  ['sparkler_bucket', 13.6, 10.41, -2.27],
  ['hammock', -0.47, -0.47, 3.99],
  ['palm_tree', -1.15, -2.33, 0.4],
  ['dune_flora', -0.58, -1.71, -0.84],
  ['dune_flora', -1.31, -1.99, -1.03],
  ['dune_flora', -0.66, -2.87, -1.35],
  ['dune_flora', -0.31, -2.1, -1.35]
];

// 메인 해변(public) 글로벌 레이아웃 조회 (누구나 조회 가능)
async function handleGetMainBeachLayout(request, env, cors) {
  if (!env || !env.DB) {
    return Response.json({ ok: true, layout: LATEST_SEED_MAIN_BEACH_LAYOUT, updatedAt: LATEST_SEED_MAIN_BEACH_LAYOUT_TS }, { headers: { ...cors, 'Cache-Control': 'no-store' } });
  }
  await ensureGlobalConfigTable(env);
  let row = await env.DB.prepare(
    `SELECT value, updated_at FROM global_config WHERE key = 'main_beach_layout' LIMIT 1`
  ).first().catch(() => null);
  const rowUpdatedAt = row ? Number(row.updated_at) || 0 : 0;
  if (!row || rowUpdatedAt < LATEST_SEED_MAIN_BEACH_LAYOUT_TS) {
    const cleanSeed = sanitizeMainBeachLayoutArray(LATEST_SEED_MAIN_BEACH_LAYOUT);
    await env.DB.prepare(
      `INSERT INTO global_config (key, value, updated_at)
       VALUES ('main_beach_layout', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(JSON.stringify(cleanSeed), LATEST_SEED_MAIN_BEACH_LAYOUT_TS).run().catch(() => {});
    return Response.json(
      { ok: true, layout: cleanSeed, updatedAt: LATEST_SEED_MAIN_BEACH_LAYOUT_TS },
      { headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }
  let layout = null;
  if (row && row.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) {
        layout = sanitizeMainBeachLayoutArray(parsed);
      } else if (parsed && typeof parsed === 'object') {
        layout = sanitizeMainBeachLayoutArray(parsed);
      }
    } catch (e) {
      layout = null;
    }
  }
  return Response.json(
    { ok: true, layout, updatedAt: rowUpdatedAt },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

// 메인 해변(public) 글로벌 레이아웃 저장 ('물섬주인장' 또는 'uid_kakao:5171804245' 전용)
async function handlePostMainBeachLayout(request, env, cors, helpers) {
  if (!env || !env.DB) {
    return Response.json({ ok: false, error: 'not_configured' }, { status: 503, headers: cors });
  }
  const sess = await readSession(request, env);
  if (!sess || !sess.uid) {
    return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: cors });
  }
  await ensureGlobalConfigTable(env);
  const user = await getUser(env, sess.uid);
  const rawUid = String(sess.uid || '').trim();
  const ownerId = rawUid.startsWith('uid_') ? rawUid : `uid_${rawUid}`;
  const dbNick = user && user.nickname ? String(user.nickname).trim() : '';
  let profNick = '';
  if (user && user.profile_json) {
    try {
      const p = JSON.parse(user.profile_json);
      if (p && p.config && typeof p.config.name === 'string') {
        profNick = p.config.name.trim();
      }
    } catch (e) {}
  }
  const nick = dbNick || profNick;
  const isOwner = nick === '물섬주인장' || ownerId === 'uid_kakao:5171804245' || rawUid === 'kakao:5171804245';
  if (!isOwner) {
    return Response.json({ ok: false, error: 'forbidden' }, { status: 403, headers: cors });
  }

  let body = null;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json({ ok: false, error: 'bad_json' }, { status: 400, headers: cors });
  }
  const cleanLayout = sanitizeMainBeachLayoutArray(body && body.layout !== undefined ? body.layout : body);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO global_config (key, value, updated_at)
     VALUES ('main_beach_layout', ?1, ?2)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(JSON.stringify(cleanLayout), now).run();

  if (helpers && typeof helpers.broadcastMainBeachLayout === 'function') {
    await helpers.broadcastMainBeachLayout(cleanLayout, now).catch(() => {});
  }

  return Response.json(
    { ok: true, layout: cleanLayout, updatedAt: now },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
}

const _inquiryRateMap = new Map();

async function handlePostInquiry(request, env, cors) {
  if (!hasDb(env)) {
    return Response.json(
      { ok: false, error: 'db_not_configured', msg: '데이터베이스 연결을 확인할 수 없어요.' },
      { status: 503, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }
  let body = null;
  try {
    body = await request.json();
  } catch (e) {
    return Response.json(
      { ok: false, error: 'bad_json', msg: '잘못된 요청 형식이에요.' },
      { status: 400, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }
  const content = String((body && body.content) || '').replace(/\r\n/g, '\n').trim().slice(0, 500);
  if (!content) {
    return Response.json(
      { ok: false, error: 'empty_content', msg: '내용을 입력해 주세요.' },
      { status: 400, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  const sess = await readSession(request, env).catch(() => null);
  const sessUid = sess && sess.uid && !sess.expiredByNewLogin ? String(sess.uid) : '';
  const userId = sessUid || String((body && body.userId) || '').trim().slice(0, 80);
  const anonymousId = normalizeAnonymousId((body && body.anonymousId) || '');
  const ipKey = String(request.headers.get('CF-Connecting-IP') || 'unknown').trim().slice(0, 45);

  const rateKey = userId || anonymousId || ipKey || 'anon';
  const now = Date.now();
  const lastAt = _inquiryRateMap.get(rateKey) || 0;
  if (now - lastAt < 50000) {
    const waitSec = Math.max(1, Math.ceil((50000 - (now - lastAt)) / 1000));
    return Response.json(
      { ok: false, error: 'rate_limit', msg: `잠시 후 다시 보내주세요 (${waitSec}초 뒤 가능)` },
      { status: 429, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }
  _inquiryRateMap.set(rateKey, now);

  const saved = await saveUserInquiryToDb(env, {
    category: body.category || '건의사항',
    authorName: body.authorName || '윤슬다이버',
    userId,
    anonymousId,
    room: body.room || 'island-1',
    ipKey,
    content
  });

  if (!saved) {
    return Response.json(
      { ok: false, error: 'save_failed', msg: '문의 접수 중 오류가 발생했어요.' },
      { status: 500, headers: { ...cors, 'Cache-Control': 'no-store' } }
    );
  }

  return Response.json(
    { ok: true, inquiry: saved },
    { headers: { ...cors, 'Cache-Control': 'no-store' } }
  );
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
    path === '/api/nickname/check' ||
    path === '/api/sanctuaries' ||
    path === '/api/sanctuaries/cheer' ||
    path === '/api/public-fishes' ||
    path === '/api/main-beach-layout' ||
    path === '/api/inquiry'
  ) {
    if (!isOriginAllowed(origin, env)) {
      return Response.json({ ok: false, error: 'forbidden_origin' }, { status: 403, headers: cors });
    }
    if (path === '/api/inquiry' && request.method === 'POST') {
      return handlePostInquiry(request, env, cors);
    }
    if (path === '/api/main-beach-layout' && request.method === 'GET') {
      return handleGetMainBeachLayout(request, env, cors);
    }
    if (path === '/api/public-fishes' && request.method === 'GET') {
      return handleGetPublicFishes(request, env, cors);
    }
    if (path === '/api/sanctuaries' && request.method === 'GET') {
      return handleGetSanctuaries(request, env, cors);
    }
    if (!authReady(env)) {
      return Response.json({ ok: false, error: 'not_configured' }, { status: 503, headers: cors });
    }
    if (path === '/api/main-beach-layout' && (request.method === 'POST' || request.method === 'PUT')) {
      return handlePostMainBeachLayout(request, env, cors, helpers);
    }
    if (path === '/api/sanctuaries/cheer' && request.method === 'POST') {
      return handlePostSanctuaryCheer(request, env, cors);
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
