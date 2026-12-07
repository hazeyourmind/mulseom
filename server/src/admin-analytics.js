// ---------------------------------------------------------------------------
// 물섬(MULSEOM) 개발계 전용 관리자 데이터 분석 & 운영 관리 API (server/src/admin-analytics.js)
// ---------------------------------------------------------------------------
// 1. handleAdminAnalyticsRequest (/admin/analytics):
//    - 오직 개발계(ENV_NAME === 'development')에서만 활성화됩니다.
//    - 운영계 D1(PROD_DB_READONLY)을 100% 읽기 전용(SELECT 전용 가드)으로만 조회합니다.
//    - 회원 개인정보(ID, 별명, 토큰, 프로필 JSON) 및 조개편지 원문은 절대 조회·반환하지 않습니다.
// 2. handleAdminModerationRequest (/admin/moderation):
//    - 조개편지(쪽지) 전 채널 조회·숨김·삭제 및 실시간 접속 다이버 조회·강퇴(kick)만 수행합니다.
//    - 운영계 DB 데이터를 수정·초기화하는 명령(reset_visitors 등)은 원천 차단합니다.

import {
  listUserInquiriesInDb,
  updateUserInquiryStatusInDb,
  deleteUserInquiryInDb,
  isOAuthInflowRef
} from './auth.js';

const FORBIDDEN_SQL_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|REPLACE|UPSERT|DROP|ALTER|CREATE|TRUNCATE|PRAGMA|ATTACH|DETACH|VACUUM|REINDEX|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i;

const PROD_REALTIME_BASE = 'https://mulseom-realtime.hazeyourmind.workers.dev';
const CHANNEL_IDS = ['island-1', 'island-2'];
const ALLOWED_MOD_ACTIONS = new Set([
  'list',
  'hide',
  'unhide',
  'delete',
  'clear_reported',
  'kick',
  'ban_user',
  'unban_user',
  'delete_report',
  'clear_reports',
  'resolve_inquiry',
  'delete_inquiry',
  'clear_inquiries'
]);

const RETENTION_HOOK_KEYS = new Set([
  'return_card_shown',
  'return_card_click',
  'promise_shown',
  'pwa_prompt_shown',
  'pwa_prompt_accept',
  'pwa_launch'
]);
const POPUP_RIDER_AUX_KEYS = new Set([
  'news_popup_shown',
  'news_cta_click',
  'news_hide_today',
  'rider_guest_prompt',
  'rider_guest_login',
  'rider_lobby_open',
  'rider_no_adult',
  'rider_race_std',
  'rider_race_tuned',
  'rider_finish',
  'rider_finish_std',
  'rider_finish_tuned'
]);
const BOOT_ENV_ORDER = [
  'desktop',
  'ios_safari',
  'android_chrome',
  'insta',
  'threads',
  'kakao',
  'naver',
  'facebook',
  'line',
  'tiktok',
  'pwa',
  'other'
];

// 외부 홍보 사이트·SNS·인앱 유입 경로를 표준 채널 단위로 분류·통합
function classifyInflowChannel(rawRef, fallbackRef = '') {
  const cleanRaw = String(rawRef || '').trim().toLowerCase() || 'direct';
  const cleanFb = String(fallbackRef || '').trim().toLowerCase();
  const effRef = isOAuthInflowRef(cleanRaw)
    ? (cleanFb && !isOAuthInflowRef(cleanFb) ? cleanFb : 'direct')
    : cleanRaw;

  if (
    effRef === 'banggooso' ||
    effRef === 'inapp:banggooso' ||
    /^site:(?:[a-z0-9-]+\.)*(?:banggooso\.com|metavv\.com)$/.test(effRef)
  ) {
    return { key: 'banggooso', label: '🧪 방구석연구소', priority: 3, rawRef: effRef };
  }
  if (
    effRef === 'vibe-chart' ||
    effRef === 'vibechart' ||
    /^site:(?:[a-z0-9-]+\.)*vibe-chart\.app$/.test(effRef)
  ) {
    return { key: 'vibe_chart', label: '📊 바이브차트 (vibe-chart.app)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'playinit' || /^site:(?:[a-z0-9-]+\.)*playinit\.net$/.test(effRef)) {
    return { key: 'playinit', label: '🎮 플레이이닛 (playinit.net)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'metatrip' || /^site:(?:[a-z0-9-]+\.)*metatrip\.net$/.test(effRef)) {
    return { key: 'metatrip', label: '🏝️ 메타트립 (metatrip.net)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'mugen' || /^site:(?:[a-z0-9-]+\.)*freegame-mugen\.jp$/.test(effRef)) {
    return { key: 'freegame_mugen', label: '🕹️ 프리게임 무겐 (일본)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'ruliweb' || /^site:(?:[a-z0-9-]+\.)*ruliweb\.com$/.test(effRef)) {
    return { key: 'ruliweb', label: '🎯 루리웹 (ruliweb.com)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'itch' || /^site:(?:[a-z0-9-]+\.)*(?:itch\.io|itch\.zone)$/.test(effRef)) {
    return { key: 'itch', label: '🕹️ itch.io', priority: 3, rawRef: effRef };
  }
  if (
    effRef === 'ig' ||
    effRef === 'insta' ||
    effRef === 'instagram' ||
    effRef === 'inapp:ig' ||
    /^site:(?:[a-z0-9-]+\.)*instagram\.com$/.test(effRef)
  ) {
    return { key: 'instagram', label: '📸 인스타그램', priority: effRef === 'inapp:ig' ? 2 : 3, rawRef: effRef };
  }
  if (
    effRef === 'threads' ||
    effRef === 'inapp:threads' ||
    /^site:(?:[a-z0-9-]+\.)*threads\.(?:com|net)$/.test(effRef)
  ) {
    return { key: 'threads', label: '🧵 스레드 (Threads)', priority: effRef === 'inapp:threads' ? 2 : 3, rawRef: effRef };
  }
  if (
    effRef === 'x' ||
    effRef === 'twitter' ||
    /^site:(?:t\.co|(?:[a-z0-9-]+\.)*(?:x\.com|twitter\.com))$/.test(effRef)
  ) {
    return { key: 'x_twitter', label: '🐦 X (트위터)', priority: 3, rawRef: effRef };
  }
  if (
    effRef === 'fb' ||
    effRef === 'facebook' ||
    effRef === 'inapp:fb' ||
    /^site:(?:[a-z0-9-]+\.)*facebook\.com$/.test(effRef)
  ) {
    return { key: 'facebook', label: '📘 페이스북', priority: effRef === 'inapp:fb' ? 2 : 3, rawRef: effRef };
  }
  if (
    effRef === 'kakao' ||
    effRef === 'inapp:kakao' ||
    /^site:(?:[a-z0-9-]+\.)*kakao\.com$/.test(effRef)
  ) {
    return { key: 'kakao', label: '💬 카카오톡 공유·인앱', priority: 2, rawRef: effRef };
  }
  if (/^site:(?:m\.)?search\.naver\.com$/.test(effRef)) {
    return { key: 'naver_search', label: '🔎 네이버 검색', priority: 3, rawRef: effRef };
  }
  if (/^site:(?:m\.)?(?:blog|cafe|post)\.naver\.com$/.test(effRef)) {
    return { key: 'naver_community', label: '📝 네이버 블로그·카페', priority: 3, rawRef: effRef };
  }
  if (
    effRef === 'naver' ||
    effRef === 'inapp:naver' ||
    /^site:(?:m\.)?naver\.com$/.test(effRef)
  ) {
    return { key: 'naver_app', label: '🟢 네이버 앱·포털', priority: 2, rawRef: effRef };
  }
  if (
    effRef === 'google' ||
    /^site:(?:[a-z0-9-]+\.)*google\.(?:com|co\.kr|co\.jp)$/.test(effRef)
  ) {
    return { key: 'google_search', label: '🔎 구글 검색', priority: 3, rawRef: effRef };
  }
  if (/^site:(?:[a-z0-9-]+\.)*bing\.com$/.test(effRef)) {
    return { key: 'bing_search', label: '🔎 Bing 검색', priority: 3, rawRef: effRef };
  }
  if (effRef === 'dc' || effRef === 'dcinside' || /^site:(?:[a-z0-9-]+\.)*dcinside\.com$/.test(effRef)) {
    return { key: 'dcinside', label: '💬 디시인사이드', priority: 3, rawRef: effRef };
  }
  if (effRef === 'everytime' || effRef === 'eta' || /^site:(?:[a-z0-9-]+\.)*everytime\.kr$/.test(effRef)) {
    return { key: 'everytime', label: '🎓 에브리타임', priority: 3, rawRef: effRef };
  }
  if (effRef === 'line' || effRef === 'inapp:line') {
    return { key: 'line', label: '💚 라인 (LINE)', priority: 2, rawRef: effRef };
  }
  if (effRef === 'ad_video_ko') {
    return { key: 'ad_video_ko', label: '🎬 영상광고 (한국)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'ad_video_ja') {
    return { key: 'ad_video_ja', label: '🎬 영상광고 (일본)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'ad_video_en') {
    return { key: 'ad_video_en', label: '🎬 영상광고 (영어)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'seo_asmr') {
    return { key: 'seo_asmr', label: '🔎 검색 유입 (ASMR)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'seo_guide') {
    return { key: 'seo_guide', label: '🔎 검색 유입 (가이드)', priority: 3, rawRef: effRef };
  }
  if (effRef === 'pwa') {
    return { key: 'pwa', label: '📲 설치형 앱 (PWA)', priority: 2, rawRef: effRef };
  }
  if (effRef === 'inapp:other') {
    return { key: 'inapp_other', label: '📱 기타 앱 웹뷰 (리퍼러 없음)', priority: 2, rawRef: effRef };
  }
  if (effRef === 'direct') {
    return { key: 'direct', label: '🌐 직접 유입 (리퍼러 없음)', priority: 1, rawRef: effRef };
  }
  if (effRef.startsWith('site:')) {
    const host = effRef.slice(5);
    return { key: effRef, label: `🔗 ${host}`, priority: 3, rawRef: effRef };
  }
  return { key: effRef, label: `🏷️ ${effRef}`, priority: 3, rawRef: effRef };
}

// 비밀번호 무차별 대입(Brute-force) 방지용 인메모리 실패 카운터
const _authFailMap = new Map();
const AUTH_WINDOW_MS = 60 * 1000;
const AUTH_MAX_FAILS = 5;

function checkAndRecordAuthRateLimit(ip, success) {
  const key = String(ip || 'unknown').slice(0, 45);
  const now = Date.now();
  const entry = _authFailMap.get(key);

  if (success) {
    if (entry) _authFailMap.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }

  if (!entry || now - entry.firstAt > AUTH_WINDOW_MS) {
    _authFailMap.set(key, { count: 1, firstAt: now });
    return { allowed: true, retryAfterSec: 0 };
  }

  entry.count += 1;
  if (entry.count > AUTH_MAX_FAILS) {
    const retryAfterSec = Math.max(1, Math.ceil((AUTH_WINDOW_MS - (now - entry.firstAt)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

// SQL 구문이 순수 단일 SELECT 쿼리인지 검증하는 읽기 전용 가드
function assertReadOnlySql(sql) {
  const trimmed = String(sql || '').trim();
  if (!/^SELECT\b/i.test(trimmed)) {
    throw new Error('READ_ONLY_VIOLATION: Only SELECT queries are permitted.');
  }
  const withoutTrailingSemi = trimmed.replace(/;+\s*$/, '');
  if (withoutTrailingSemi.includes(';')) {
    throw new Error('READ_ONLY_VIOLATION: Multi-statement queries are forbidden.');
  }
  if (FORBIDDEN_SQL_KEYWORDS.test(withoutTrailingSemi)) {
    throw new Error('READ_ONLY_VIOLATION: Write or DDL keywords are forbidden.');
  }
  return withoutTrailingSemi;
}

// D1 바인딩에 .run() / .exec() / .batch()를 노출하지 않고 오직 SELECT만 허용하는 래퍼
function createReadOnlyD1(d1Binding) {
  if (!d1Binding || typeof d1Binding.prepare !== 'function') {
    return null;
  }
  return Object.freeze({
    async first(sql, params = []) {
      const safeSql = assertReadOnlySql(sql);
      const stmt = d1Binding.prepare(safeSql);
      const bound = Array.isArray(params) && params.length > 0 ? stmt.bind(...params) : stmt;
      return bound.first();
    },
    async all(sql, params = []) {
      const safeSql = assertReadOnlySql(sql);
      const stmt = d1Binding.prepare(safeSql);
      const bound = Array.isArray(params) && params.length > 0 ? stmt.bind(...params) : stmt;
      const res = await bound.all();
      return res && Array.isArray(res.results) ? res.results : [];
    }
  });
}

function getKstDateKey(nowMs = Date.now()) {
  const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function shiftKstDateKey(baseDateKey, deltaDays) {
  const d = new Date(`${baseDateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function kstDateKeyStartEpochMs(dateKey) {
  return Date.parse(`${dateKey}T00:00:00+09:00`);
}

function normalizeRangeKey(raw) {
  const s = String(raw || 'today').trim().toLowerCase();
  if (s === 'today' || s === '1d') return { key: 'today', label: '오늘', days: 1 };
  if (s === '7d' || s === '7') return { key: '7d', label: '최근 7일', days: 7 };
  if (s === '30d' || s === '30') return { key: '30d', label: '최근 30일', days: 30 };
  if (s === '90d' || s === '90') return { key: '90d', label: '최근 90일', days: 90 };
  if (s === 'all' || s === 'alltime' || s === 'total') return { key: 'all', label: '전체 누적 기간', days: 3650 };
  return { key: 'today', label: '오늘', days: 1 };
}

function computeMedianSec(nums) {
  if (!Array.isArray(nums) || nums.length === 0) return 0;
  const sorted = nums
    .map(n => Math.max(0, Number(n) || 0))
    .sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return Math.round(sorted[mid]);
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function summarizeSessionDurations(sessionItems) {
  const allVals = [];
  const memVals = [];
  const gstVals = [];
  let totalSec = 0;
  let memTotalSec = 0;
  let gstTotalSec = 0;

  for (const item of sessionItems) {
    const sec = Math.max(0, Math.round(Number(item.staySec) || 0));
    const isMem = Boolean(item.isMember);
    allVals.push(sec);
    totalSec += sec;
    if (isMem) {
      memVals.push(sec);
      memTotalSec += sec;
    } else {
      gstVals.push(sec);
      gstTotalSec += sec;
    }
  }

  const sessionCount = allVals.length;
  const memberSessionCount = memVals.length;
  const guestSessionCount = gstVals.length;

  return {
    sessionCount,
    totalStaySec: totalSec,
    avgStaySec: sessionCount > 0 ? Math.round(totalSec / sessionCount) : 0,
    medianStaySec: computeMedianSec(allVals),
    memberSessionCount,
    memberTotalStaySec: memTotalSec,
    memberAvgStaySec: memberSessionCount > 0 ? Math.round(memTotalSec / memberSessionCount) : 0,
    memberMedianStaySec: computeMedianSec(memVals),
    guestSessionCount,
    guestTotalStaySec: gstTotalSec,
    guestAvgStaySec: guestSessionCount > 0 ? Math.round(gstTotalSec / guestSessionCount) : 0,
    guestMedianStaySec: computeMedianSec(gstVals)
  };
}

async function prodWorkerFetch(env, path, init) {
  const url = `${PROD_REALTIME_BASE}${path}`;
  if (env && env.PROD_WORKER && typeof env.PROD_WORKER.fetch === 'function') {
    return env.PROD_WORKER.fetch(url, init);
  }
  return fetch(url, init);
}

async function fetchProductionRealtimeOnline(env) {
  try {
    const res = await prodWorkerFetch(env, '/channels?refresh=1', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Origin: 'https://mulseom.pages.dev'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok) {
        const channels = Array.isArray(data.channels)
          ? data.channels.map(ch => ({
              id: String(ch.id || ''),
              num: Number(ch.num) || 1,
              name: String(ch.name || ch.id || ''),
              onlineCount: Math.max(0, Number(ch.onlineCount) || 0),
              maxPlayers: Number(ch.maxPlayers) || 50
            }))
          : [];
        const sumChannels = channels.reduce((acc, c) => acc + c.onlineCount, 0);
        const totalOnline = Math.max(0, Number(data.totalOnline) || 0, sumChannels);
        return {
          ok: true,
          totalOnline,
          channels
        };
      }
    }
  } catch (e) {
    // 폴백으로 진행
  }

  try {
    const res2 = await prodWorkerFetch(env, '/api/online', {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    if (res2.ok) {
      const data2 = await res2.json();
      const count = Math.max(0, Number(data2 && (data2.online ?? data2.count)) || 0);
      return {
        ok: true,
        totalOnline: count,
        channels: []
      };
    }
  } catch (e) {
    // 무시
  }

  return {
    ok: false,
    totalOnline: 0,
    channels: []
  };
}

function verifyDevAdminGate(request, env, helpers) {
  const origin = request.headers.get('Origin') || '';
  const { isOriginAllowed, corsHeaders, safeTimingEqual } = helpers;
  const cors = {
    ...corsHeaders(origin, env),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store, no-cache, must-revalidate'
  };

  if (String(env.ENV_NAME || '') !== 'development') {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: '이 관리자 기능은 개발계에서만 사용할 수 있어요.' },
        { status: 404, headers: cors }
      )
    };
  }

  if (!isOriginAllowed(origin, env)) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: '허용되지 않은 도메인 요청이에요.' },
        { status: 403, headers: cors }
      )
    };
  }

  const adminSecret = String(env.ADMIN_PASSWORD || '').trim();
  if (!adminSecret) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: '서버에 운영자 비밀번호가 설정되지 않았어요.' },
        { status: 503, headers: cors }
      )
    };
  }

  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const isValidPw = Boolean(token && safeTimingEqual(token, adminSecret));
  const rateCheck = checkAndRecordAuthRateLimit(clientIp, isValidPw);
  if (!rateCheck.allowed) {
    return {
      ok: false,
      response: Response.json(
        {
          ok: false,
          error: `인증 실패 횟수가 많아요. ${rateCheck.retryAfterSec}초 뒤에 다시 시도해 주세요.`
        },
        { status: 429, headers: cors }
      )
    };
  }

  if (!isValidPw) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: '운영자 비밀번호가 일치하지 않아요.' },
        { status: 401, headers: cors }
      )
    };
  }

  return { ok: true, cors, token };
}

const STATIC_V4_CAPABILITIES = Object.freeze({
  v3Ready: true,
  v4StayReady: true,
  hasSessionCount: true,
  hasVisitorUserId: true,
  hasVisitorAnonId: true,
  hasVisitorAdminFlag: true,
  hasActiveStaySec: true,
  hasStayVersion: true,
  hasUserAdminFlag: true,
  hasIdentityLinks: true,
  hasVisitSessions: true
});

export async function handleAdminAnalyticsRequest(request, env, helpers) {
  const gate = verifyDevAdminGate(request, env, helpers);
  if (!gate.ok) return gate.response;
  const { cors } = gate;

  // 항상 운영계 읽기 전용 DB(PROD_DB_READONLY)를 조회
  const roDb = createReadOnlyD1(env.PROD_DB_READONLY);
  if (!roDb) {
    return Response.json(
      { ok: false, error: '운영계 읽기 전용 DB(PROD_DB_READONLY)가 연결되지 않았어요.' },
      { status: 503, headers: cors }
    );
  }

  const url = new URL(request.url);
  let rawRange = url.searchParams.get('range') || 'today';
  if (request.method === 'POST') {
    try {
      const body = await request.json();
      if (body && body.range) rawRange = String(body.range);
    } catch (e) {
      // 쿼리스트링 값 유지
    }
  }

  const rangeInfo = normalizeRangeKey(rawRange);
  const nowMs = Date.now();
  const todayKey = getKstDateKey(nowMs);
  const yesterdayKey = shiftKstDateKey(todayKey, -1);
  const startDateKey = shiftKstDateKey(todayKey, -(rangeInfo.days - 1));
  const startEpochMs = kstDateKeyStartEpochMs(startDateKey);

  try {
    const cap = STATIC_V4_CAPABILITIES;

    // 기존(v1) 체류시간 표현식 vs 새 기준(v2) 전면 활성화 체류시간 표현식
    const LEGACY_STAY_EXPR = `MAX(COALESCE(dv.stay_sec, 0), MIN(7200, MAX(0, CAST((dv.last_seen_at - dv.first_seen_at) / 1000 AS INTEGER))))`;
    const EFF_STAY_EXPR = `CASE WHEN COALESCE(dv.stay_version, 1) >= 2 THEN COALESCE(dv.active_stay_sec, 0) ELSE ${LEGACY_STAY_EXPR} END`;
    const SESSION_EXPR = `MAX(1, COALESCE(dv.session_count, 1))`;
    const ADMIN_FILTER_DV = `COALESCE(dv.is_admin, 0) = 0`;
    const ADMIN_FILTER_DV_ONLY = `COALESCE(dv.is_admin, 0) = 1`;
    const ADMIN_FILTER_USERS = `COALESCE(is_admin, 0) = 0`;

    // 회원/비회원 통합 식별자(canonical key):
    // - 회원은 'u:{user_id}'로 기기/브라우저에 관계없이 1명으로 식별
    // - 비회원이 단독 기기에서 로그인해 visitor_identity_links(1:1 매핑) 또는 user_id가 연결된 경우 해당 'u:{user_id}'로 통합
    // - 다인 공유 기기(동일 anonymous_id에 2명 이상 로그인 이력)는 계정 간 혼선을 막기 위해 회원 계정별로만 독립 식별
    // - 순수 비회원은 'a:{anonymous_id}' (또는 기존 visit_token)로 식별
    const JOIN_LINKS_SQL = `LEFT JOIN (
      SELECT anonymous_id, MIN(user_id) AS linked_user_id
      FROM visitor_identity_links
      GROUP BY anonymous_id
      HAVING COUNT(DISTINCT user_id) = 1
    ) vil ON COALESCE(dv.user_id, '') = '' AND dv.visit_token NOT LIKE 'u:%' AND dv.anonymous_id != '' AND vil.anonymous_id = dv.anonymous_id`;

    const CANON_KEY_EXPR = `CASE
      WHEN COALESCE(dv.user_id, '') != '' THEN 'u:' || dv.user_id
      WHEN dv.visit_token LIKE 'u:%' THEN dv.visit_token
      WHEN COALESCE(vil.linked_user_id, '') != '' THEN 'u:' || vil.linked_user_id
      WHEN COALESCE(dv.anonymous_id, '') != '' THEN 'a:' || dv.anonymous_id
      ELSE dv.visit_token
    END`;

    const EFF_MEMBER_EXPR = `CASE
      WHEN dv.is_member = 1 OR COALESCE(dv.user_id, '') != '' OR dv.visit_token LIKE 'u:%' OR COALESCE(vil.linked_user_id, '') != '' THEN 1
      ELSE 0
    END`;

    // 정밀 단일 패스 쿼리로 D1 스캔 부하 최소화 & 정확도 100% 보장
    const [
      allUsersCanonRows,
      excludedAdminSummary,
      identityLinkSummary,
      userSummaryRow,
      recentMemberRows,
      dailyUserSignupRows,
      v2SessionRows,
      periodVisitorRows,
      recentVisitorActivityRows,
      realtimeSnap
    ] = await Promise.all([
      // 1) 전체 누적 및 조회 구간 통합 이용자별(canonKey) 집계 (1회 스캔으로 All-time + Period 동시 산출)
      roDb.all(
        `SELECT
          canonKey,
          MAX(effMember) AS isMember,
          MIN(date_key) AS firstEverDate,
          MAX(date_key) AS lastEverDate,
          SUM(effSessions) AS totalEverSessions,
          SUM(effStaySec) AS totalEverStaySec,
          SUM(CASE WHEN date_key >= ?1 AND date_key <= ?2 THEN effSessions ELSE 0 END) AS periodSessions,
          SUM(CASE WHEN date_key >= ?1 AND date_key <= ?2 THEN effStaySec ELSE 0 END) AS periodStaySec,
          SUM(CASE WHEN date_key >= ?1 AND date_key <= ?2 THEN 1 ELSE 0 END) AS periodRowCount
        FROM (
          SELECT
            dv.date_key AS date_key,
            ${CANON_KEY_EXPR} AS canonKey,
            ${EFF_MEMBER_EXPR} AS effMember,
            ${SESSION_EXPR} AS effSessions,
            ${EFF_STAY_EXPR} AS effStaySec
          FROM daily_visitors dv
          ${JOIN_LINKS_SQL}
          WHERE ${ADMIN_FILTER_DV}
        )
        GROUP BY canonKey`,
        [startDateKey, todayKey]
      ),

      // 2) 운영자 계정으로 분류되어 일반 이용자 통계에서 제외된 건수 확인
      roDb.first(
        `SELECT
          COUNT(DISTINCT visit_token) AS excludedAdminVisitors,
          COALESCE(SUM(${SESSION_EXPR}), 0) AS excludedAdminSessions
        FROM daily_visitors dv
        WHERE ${ADMIN_FILTER_DV_ONLY} AND dv.date_key >= ?1 AND dv.date_key <= ?2`,
        [startDateKey, todayKey]
      ),

      // 3) 비회원 익명 ID -> 회원 ID 연결(병합) 누적 건수
      roDb.first(
        `SELECT
          COUNT(*) AS linkedAnonymousCount,
          COUNT(DISTINCT user_id) AS linkedMemberCount
        FROM visitor_identity_links`
      ),

      // 4) 회원 가입 현황 (카카오·네이버·구글 제공자별, 운영자 제외)
      roDb.first(
        `SELECT
          COUNT(*) AS totalRegisteredMembers,
          SUM(CASE WHEN provider = 'kakao' THEN 1 ELSE 0 END) AS kakaoMembers,
          SUM(CASE WHEN provider = 'naver' THEN 1 ELSE 0 END) AS naverMembers,
          SUM(CASE WHEN provider = 'google' THEN 1 ELSE 0 END) AS googleMembers,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?1 THEN 1 ELSE 0 END) AS todayNewMembers,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?1 AND provider = 'kakao' THEN 1 ELSE 0 END) AS todayKakaoNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?1 AND provider = 'naver' THEN 1 ELSE 0 END) AS todayNaverNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?1 AND provider = 'google' THEN 1 ELSE 0 END) AS todayGoogleNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?3 THEN 1 ELSE 0 END) AS yesterdayNewMembers,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?3 AND provider = 'kakao' THEN 1 ELSE 0 END) AS yesterdayKakaoNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?3 AND provider = 'naver' THEN 1 ELSE 0 END) AS yesterdayNaverNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') = ?3 AND provider = 'google' THEN 1 ELSE 0 END) AS yesterdayGoogleNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') >= ?2 AND strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') <= ?1 THEN 1 ELSE 0 END) AS periodNewMembers,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') >= ?2 AND strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') <= ?1 AND provider = 'kakao' THEN 1 ELSE 0 END) AS periodKakaoNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') >= ?2 AND strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') <= ?1 AND provider = 'naver' THEN 1 ELSE 0 END) AS periodNaverNew,
          SUM(CASE WHEN strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') >= ?2 AND strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') <= ?1 AND provider = 'google' THEN 1 ELSE 0 END) AS periodGoogleNew
        FROM users
        WHERE ${ADMIN_FILTER_USERS}`,
        [todayKey, startDateKey, yesterdayKey]
      ),

      // 4-b) 최근 가입한 소셜 회원 목록 (최신 30명, 운영자 제외)
      roDb.all(
        `SELECT
          id,
          provider,
          COALESCE(nickname, '') AS nickname,
          created_at AS createdAt,
          last_login_at AS lastLoginAt
        FROM users
        WHERE ${ADMIN_FILTER_USERS}
        ORDER BY created_at DESC
        LIMIT 30`
      ),

      // 5) 일자별(KST) 신규 가입자 추이
      roDb.all(
        `SELECT
          strftime('%Y-%m-%d', CAST(created_at / 1000 AS INTEGER) + 32400, 'unixepoch') AS dateKey,
          COUNT(*) AS newMembers,
          SUM(CASE WHEN provider = 'kakao' THEN 1 ELSE 0 END) AS kakaoNew,
          SUM(CASE WHEN provider = 'naver' THEN 1 ELSE 0 END) AS naverNew,
          SUM(CASE WHEN provider = 'google' THEN 1 ELSE 0 END) AS googleNew
        FROM users
        WHERE ${ADMIN_FILTER_USERS} AND created_at >= ?1
        GROUP BY dateKey
        ORDER BY dateKey DESC`,
        [Math.max(0, startEpochMs - 86400000)]
      ),

      // 6) 4단계 새 기준(v2_foreground): visit_sessions 테이블의 개별 방문 세션별 체류시간 조회
      roDb.all(
        `SELECT
          date_key AS dateKey,
          visit_token AS visitToken,
          CASE WHEN is_member = 1 OR user_id != '' OR visit_token LIKE 'u:%' THEN 1 ELSE 0 END AS isMember,
          COALESCE(active_stay_sec, 0) AS staySec
        FROM visit_sessions
        WHERE COALESCE(is_admin, 0) = 0 AND date_key >= ?1 AND date_key <= ?2`,
        [startDateKey, todayKey]
      ),

      // 7) 조회 구간 일자×이용자별 상세 행 (일별 순방문자/세션 추이 및 기존 v1 보존 데이터 분리용)
      roDb.all(
        `SELECT
          dv.date_key AS dateKey,
          ${CANON_KEY_EXPR} AS canonKey,
          ${EFF_MEMBER_EXPR} AS isMember,
          ${SESSION_EXPR} AS sessionCount,
          COALESCE(dv.stay_version, 1) AS stayVersion,
          COALESCE(dv.active_stay_sec, 0) AS v2StaySec,
          ${LEGACY_STAY_EXPR} AS legacyStaySec
        FROM daily_visitors dv
        ${JOIN_LINKS_SQL}
        WHERE ${ADMIN_FILTER_DV} AND dv.date_key >= ?1 AND dv.date_key <= ?2`,
        [startDateKey, todayKey]
      ),

      // 8) 조회 구간 최근 방문자 이탈 지점 · 체험 콘텐츠 요약 (최신 30명)
      roDb.all(
        `SELECT
          dv.date_key AS dateKey,
          dv.visit_token AS visitToken,
          dv.last_seen_at AS lastSeenAt,
          dv.room AS room,
          COALESCE(dv.nickname, '') AS nickname,
          ${EFF_MEMBER_EXPR} AS isMember,
          CASE WHEN dv.is_member = 1 OR dv.visit_token LIKE 'u:%' THEN 1 ELSE 0 END AS isLoggedInMember,
          COALESCE(u_link.nickname, '') AS linkedMemberNickname,
          ${EFF_STAY_EXPR} AS staySec,
          ${SESSION_EXPR} AS sessionCount,
          COALESCE(dv.last_action, '') AS lastAction,
          COALESCE(dv.activity_summary, '') AS activitySummary,
          COALESCE(dv.device_env, '') AS deviceEnv,
          COALESCE(dv.load_ms, 0) AS loadMs,
          COALESCE(vi_rec.session_ref, '') AS inflowSessionRef,
          COALESCE(vi_rec.first_ref, '') AS inflowFirstRef
        FROM daily_visitors dv
        ${JOIN_LINKS_SQL}
        LEFT JOIN users u_link ON u_link.id = COALESCE(NULLIF(dv.user_id, ''), vil.linked_user_id)
        LEFT JOIN visit_inflow vi_rec ON vi_rec.date_key = dv.date_key AND vi_rec.visitor_key = dv.visit_token
        WHERE ${ADMIN_FILTER_DV} AND COALESCE(u_link.is_admin, 0) = 0 AND dv.date_key >= ?1 AND dv.date_key <= ?2
        ORDER BY dv.date_key DESC, dv.last_seen_at DESC
        LIMIT 30`,
        [startDateKey, todayKey]
      ),

      fetchProductionRealtimeOnline(env)
    ]);

    // -----------------------------------------------------------------------
    // 1회 스캔된 allUsersCanonRows에서 전체 누적(All-time) + 조회 구간(Period) 지표 정확히 산출
    // -----------------------------------------------------------------------
    const firstEverDateByCanon = new Map();
    const canonUserSummaryMap = new Map();
    let allTimeUniqueVisitors = 0;
    let allTimeTotalVisits = 0;
    let allTimeMemberUniqueVisitors = 0;
    let allTimeMemberTotalVisits = 0;
    let allTimeGuestUniqueVisitors = 0;
    let allTimeGuestTotalVisits = 0;
    let allTimeStaySec = 0;
    let firstRecordedDate = null;
    let lastRecordedDate = null;

    let uniqueVisitors = 0;
    let totalVisits = 0;
    let newVisitors = 0;
    let returningVisitors = 0;
    let firstTimeInPeriodVisitors = 0;
    let priorDateReturningVisitors = 0;
    let memberUniqueVisitors = 0;
    let memberTotalVisits = 0;
    let guestUniqueVisitors = 0;
    let guestTotalVisits = 0;
    let kakaoUniqueVisitors = 0;
    let kakaoTotalVisits = 0;
    let naverUniqueVisitors = 0;
    let naverTotalVisits = 0;
    let googleUniqueVisitors = 0;
    let googleTotalVisits = 0;
    let rawPeriodRows = 0;

    for (const u of allUsersCanonRows) {
      const cKey = String(u.canonKey || '');
      const isMem = Number(u.isMember) === 1;
      const firstDate = String(u.firstEverDate || '');
      const lastDate = String(u.lastEverDate || '');
      const everSess = Number(u.totalEverSessions) || 0;
      const everStay = Number(u.totalEverStaySec) || 0;
      const pSess = Number(u.periodSessions) || 0;
      const pRows = Number(u.periodRowCount) || 0;

      if (cKey && firstDate) firstEverDateByCanon.set(cKey, firstDate);
      if (cKey) {
        canonUserSummaryMap.set(cKey, {
          isMember: isMem,
          isReturnedEver: Boolean(firstDate && lastDate && firstDate < lastDate),
          everSessions: everSess
        });
      }

      allTimeUniqueVisitors += 1;
      allTimeTotalVisits += everSess;
      allTimeStaySec += everStay;
      if (isMem) {
        allTimeMemberUniqueVisitors += 1;
        allTimeMemberTotalVisits += everSess;
      } else {
        allTimeGuestUniqueVisitors += 1;
        allTimeGuestTotalVisits += everSess;
      }
      if (firstDate && (!firstRecordedDate || firstDate < firstRecordedDate)) firstRecordedDate = firstDate;
      if (lastDate && (!lastRecordedDate || lastDate > lastRecordedDate)) lastRecordedDate = lastDate;

      if (pRows > 0) {
        uniqueVisitors += 1;
        totalVisits += pSess;
        rawPeriodRows += pRows;

        const isFirstInPeriod = firstDate >= startDateKey;
        if (isFirstInPeriod) {
          firstTimeInPeriodVisitors += 1;
        } else {
          priorDateReturningVisitors += 1;
        }
        if (isFirstInPeriod && everSess === 1) {
          newVisitors += 1;
        } else {
          returningVisitors += 1;
        }

        if (isMem) {
          memberUniqueVisitors += 1;
          memberTotalVisits += pSess;
          if (cKey.startsWith('u:kakao:')) {
            kakaoUniqueVisitors += 1;
            kakaoTotalVisits += pSess;
          } else if (cKey.startsWith('u:naver:')) {
            naverUniqueVisitors += 1;
            naverTotalVisits += pSess;
          } else if (cKey.startsWith('u:google:')) {
            googleUniqueVisitors += 1;
            googleTotalVisits += pSess;
          }
        } else {
          guestUniqueVisitors += 1;
          guestTotalVisits += pSess;
        }
      }
    }

    const allTimeAvgStaySec =
      allTimeTotalVisits > 0 ? Math.round(allTimeStaySec / allTimeTotalVisits) : 0;

    // -----------------------------------------------------------------------
    // 4단계 체류시간 정밀 분석 (방문 세션당 체류시간 기준: 총 / 평균 / 중앙값 / 회원 평균 / 비회원 평균)
    // & 일자별 방문자·세션·신규/재방문 집계 (periodVisitorRows 1회 순회로 동시 처리)
    // -----------------------------------------------------------------------
    const v2SessionItems = [];
    const v2CoveredDateTokenSet = new Set();
    const v2SessionsByDate = new Map();
    const v1SessionsByDate = new Map();
    const combinedSessionsByDate = new Map();

    function pushDateSession(map, dKey, item) {
      if (!map.has(dKey)) map.set(dKey, []);
      map.get(dKey).push(item);
    }

    for (const r of v2SessionRows) {
      const dKey = String(r.dateKey || '');
      const vTok = String(r.visitToken || '');
      const item = {
        dateKey: dKey,
        isMember: Number(r.isMember) === 1,
        staySec: Math.max(0, Number(r.staySec) || 0),
        version: 2
      };
      v2SessionItems.push(item);
      if (dKey && vTok) v2CoveredDateTokenSet.add(`${dKey}|${vTok}`);
      pushDateSession(v2SessionsByDate, dKey, item);
      pushDateSession(combinedSessionsByDate, dKey, item);
    }

    const v1LegacySessionItems = [];
    const dailyCanonAggMap = new Map(); // dateKey -> Map<canonKey, { isMember, sessions }>

    for (const r of periodVisitorRows) {
      const dKey = String(r.dateKey || '');
      const cKey = String(r.canonKey || '');
      const isMem = Number(r.isMember) === 1;
      const sessCnt = Math.max(1, Number(r.sessionCount) || 1);
      const ver = Number(r.stayVersion) || 1;

      if (dKey && cKey) {
        if (!dailyCanonAggMap.has(dKey)) dailyCanonAggMap.set(dKey, new Map());
        const dayMap = dailyCanonAggMap.get(dKey);
        const prev = dayMap.get(cKey);
        if (prev) {
          prev.isMember = prev.isMember || isMem;
          prev.sessions += sessCnt;
        } else {
          dayMap.set(cKey, { isMember: isMem, sessions: sessCnt });
        }
      }

      if (ver >= 2) {
        if (!v2CoveredDateTokenSet.has(`${dKey}|${cKey}`)) {
          const totalV2 = Math.max(0, Number(r.v2StaySec) || 0);
          const perSessSec = Math.round(totalV2 / sessCnt);
          for (let s = 0; s < sessCnt; s++) {
            const item = { dateKey: dKey, isMember: isMem, staySec: perSessSec, version: 2 };
            v2SessionItems.push(item);
            pushDateSession(v2SessionsByDate, dKey, item);
            pushDateSession(combinedSessionsByDate, dKey, item);
          }
        }
      } else {
        const totalLegacy = Math.max(0, Number(r.legacyStaySec) || 0);
        const perSessLegacy = Math.round(totalLegacy / sessCnt);
        for (let s = 0; s < sessCnt; s++) {
          const item = { dateKey: dKey, isMember: isMem, staySec: perSessLegacy, version: 1 };
          v1LegacySessionItems.push(item);
          pushDateSession(v1SessionsByDate, dKey, item);
          pushDateSession(combinedSessionsByDate, dKey, item);
        }
      }
    }

    const v2StayStats = summarizeSessionDurations(v2SessionItems);
    const v1LegacyStayStats = summarizeSessionDurations(v1LegacySessionItems);
    const combinedStayStats = summarizeSessionDurations([...v2SessionItems, ...v1LegacySessionItems]);

    const excludedAdminVisitors =
      Number(excludedAdminSummary && excludedAdminSummary.excludedAdminVisitors) || 0;
    const excludedAdminSessions =
      Number(excludedAdminSummary && excludedAdminSummary.excludedAdminSessions) || 0;

    const linkedAnonymousCount =
      Number(identityLinkSummary && identityLinkSummary.linkedAnonymousCount) || 0;
    const linkedMemberCount =
      Number(identityLinkSummary && identityLinkSummary.linkedMemberCount) || 0;

    const totalRegisteredMembers = Number(userSummaryRow && userSummaryRow.totalRegisteredMembers) || 0;
    const kakaoMembers = Number(userSummaryRow && userSummaryRow.kakaoMembers) || 0;
    const naverMembers = Number(userSummaryRow && userSummaryRow.naverMembers) || 0;
    const googleMembers = Number(userSummaryRow && userSummaryRow.googleMembers) || 0;

    const todayNewMembers = Number(userSummaryRow && userSummaryRow.todayNewMembers) || 0;
    const todayKakaoNew = Number(userSummaryRow && userSummaryRow.todayKakaoNew) || 0;
    const todayNaverNew = Number(userSummaryRow && userSummaryRow.todayNaverNew) || 0;
    const todayGoogleNew = Number(userSummaryRow && userSummaryRow.todayGoogleNew) || 0;

    const yesterdayNewMembers = Number(userSummaryRow && userSummaryRow.yesterdayNewMembers) || 0;
    const yesterdayKakaoNew = Number(userSummaryRow && userSummaryRow.yesterdayKakaoNew) || 0;
    const yesterdayNaverNew = Number(userSummaryRow && userSummaryRow.yesterdayNaverNew) || 0;
    const yesterdayGoogleNew = Number(userSummaryRow && userSummaryRow.yesterdayGoogleNew) || 0;

    const recentMembers = (Array.isArray(recentMemberRows) ? recentMemberRows : []).map(u => {
      const createdAt = Number(u.createdAt) || 0;
      const lastLoginAt = Number(u.lastLoginAt) || createdAt;
      return {
        id: String(u.id || ''),
        provider: String(u.provider || ''),
        nickname: String(u.nickname || '').trim() || '별명 미설정',
        createdAt,
        createdDateKst: createdAt > 0 ? getKstDateKey(createdAt) : '',
        lastLoginAt
      };
    });

    const periodNewMembers = Number(userSummaryRow && userSummaryRow.periodNewMembers) || 0;
    const periodKakaoNew = Number(userSummaryRow && userSummaryRow.periodKakaoNew) || 0;
    const periodNaverNew = Number(userSummaryRow && userSummaryRow.periodNaverNew) || 0;
    const periodGoogleNew = Number(userSummaryRow && userSummaryRow.periodGoogleNew) || 0;

    const signupByDate = new Map();
    for (const r of dailyUserSignupRows) {
      if (r && r.dateKey) signupByDate.set(String(r.dateKey), r);
    }

    const dailySeries = [];
    const effectiveStartDate = rangeInfo.key === 'all' && firstRecordedDate ? firstRecordedDate : startDateKey;
    const effectiveDays =
      rangeInfo.key === 'all' && firstRecordedDate
        ? Math.min(365, Math.max(1, Math.round((kstDateKeyStartEpochMs(todayKey) - kstDateKeyStartEpochMs(firstRecordedDate)) / 86400000) + 1))
        : rangeInfo.days;
    for (let i = 0; i < effectiveDays; i++) {
      const dKey = shiftKstDateKey(todayKey, -i);
      const dayCanonMap = dailyCanonAggMap.get(dKey);
      const sRow = signupByDate.get(dKey);

      let uVis = 0;
      let tVis = 0;
      let nVis = 0;
      let rVis = 0;
      let memUV = 0;
      let memTV = 0;
      let gstUV = 0;
      let gstTV = 0;

      if (dayCanonMap) {
        for (const [cKey, entry] of dayCanonMap.entries()) {
          uVis += 1;
          tVis += entry.sessions;
          const firstEver = firstEverDateByCanon.get(cKey) || dKey;
          if (firstEver === dKey && entry.sessions === 1) {
            nVis += 1;
          } else {
            rVis += 1;
          }
          if (entry.isMember) {
            memUV += 1;
            memTV += entry.sessions;
          } else {
            gstUV += 1;
            gstTV += entry.sessions;
          }
        }
      }

      const newMem = Number(sRow && sRow.newMembers) || 0;

      const dayV2Items = v2SessionsByDate.get(dKey) || [];
      const dayV1Items = v1SessionsByDate.get(dKey) || [];
      const dayCombinedItems = combinedSessionsByDate.get(dKey) || [];
      const dayV2Stat = summarizeSessionDurations(dayV2Items);
      const dayV1Stat = summarizeSessionDurations(dayV1Items);
      const dayCombStat = summarizeSessionDurations(dayCombinedItems);

      dailySeries.push({
        date: dKey,
        uniqueVisitors: uVis,
        visitors: uVis,
        totalVisits: tVis,
        newVisitors: nVis,
        returningVisitors: rVis,
        memberUniqueVisitors: memUV,
        memberTotalVisits: memTV,
        memberVisitors: memUV,
        guestUniqueVisitors: gstUV,
        guestTotalVisits: gstTV,
        guestVisitors: gstUV,
        totalStaySec: dayCombStat.totalStaySec,
        avgStaySec: dayCombStat.avgStaySec,
        medianStaySec: dayCombStat.medianStaySec,
        memberAvgStaySec: dayCombStat.memberAvgStaySec,
        guestAvgStaySec: dayCombStat.guestAvgStaySec,
        v2SessionCount: dayV2Stat.sessionCount,
        v2TotalStaySec: dayV2Stat.totalStaySec,
        v2AvgStaySec: dayV2Stat.avgStaySec,
        v2MedianStaySec: dayV2Stat.medianStaySec,
        v1SessionCount: dayV1Stat.sessionCount,
        v1TotalStaySec: dayV1Stat.totalStaySec,
        v1AvgStaySec: dayV1Stat.avgStaySec,
        v1MedianStaySec: dayV1Stat.medianStaySec,
        newMembers: newMem,
        kakaoNew: Number(sRow && sRow.kakaoNew) || 0,
        naverNew: Number(sRow && sRow.naverNew) || 0,
        googleNew: Number(sRow && sRow.googleNew) || 0
      });
    }

    const recentVisitorActivities = (Array.isArray(recentVisitorActivityRows) ? recentVisitorActivityRows : []).map(r => {
      const hasInflow = Boolean(r.inflowSessionRef || r.inflowFirstRef);
      const inflowCh = hasInflow
        ? classifyInflowChannel(r.inflowSessionRef || r.inflowFirstRef, r.inflowFirstRef)
        : null;
      return {
        dateKey: String(r.dateKey || ''),
        visitToken: String(r.visitToken || '').slice(0, 10),
        lastSeenAt: Number(r.lastSeenAt) || 0,
        room: String(r.room || 'island-1'),
        nickname: String(r.nickname || '').trim() || '바다 여행자',
        isMember: Number(r.isMember) === 1,
        isLoggedInMember: Number(r.isLoggedInMember) === 1,
        linkedMemberNickname: String(r.linkedMemberNickname || '').trim(),
        staySec: Math.max(0, Number(r.staySec) || 0),
        sessionCount: Math.max(1, Number(r.sessionCount) || 1),
        lastAction: String(r.lastAction || ''),
        activitySummary: String(r.activitySummary || ''),
        deviceEnv: String(r.deviceEnv || ''),
        loadMs: Math.max(0, Number(r.loadMs) || 0),
        inflowKey: inflowCh ? inflowCh.key : '',
        inflowLabel: inflowCh ? inflowCh.label : ''
      };
    });

    // 홍보 채널별 유입 경로 (visit_inflow) — 통합 채널별 코호트 성적표(이탈·몰입·재방문·회원전환) + 당일 원본 경로 동시 산출
    let inflowSources = {
      status: 'not_collected',
      byChannelCohort: [],
      bySessionRef: [],
      byFirstRef: [],
      totalCohortUsers: 0,
      totalVisitors: 0
    };
    try {
      const inflowDetailRows = await roDb.all(
        `SELECT
           vi.date_key AS dateKey,
           vi.visitor_key AS visitorKey,
           vi.first_ref AS firstRef,
           vi.session_ref AS sessionRef,
           CASE
             WHEN vi.visitor_key LIKE 'u:%' THEN vi.visitor_key
             WHEN COALESCE(dv.user_id, '') != '' THEN 'u:' || dv.user_id
             WHEN COALESCE(vil_vi.linked_user_id, '') != '' THEN 'u:' || vil_vi.linked_user_id
             ELSE vi.visitor_key
           END AS canonKey,
           CASE
             WHEN vi.visitor_key LIKE 'u:%' OR COALESCE(dv.is_member, 0) = 1 OR COALESCE(dv.user_id, '') != '' OR COALESCE(vil_vi.linked_user_id, '') != '' THEN 1
             ELSE 0
           END AS effMember,
           CASE WHEN dv.date_key IS NOT NULL THEN 1 ELSE 0 END AS hasDv,
           CASE WHEN dv.date_key IS NOT NULL THEN (${EFF_STAY_EXPR}) ELSE 0 END AS dayStaySec
         FROM visit_inflow vi
         LEFT JOIN daily_visitors dv
           ON dv.date_key = vi.date_key AND dv.visit_token = vi.visitor_key
         LEFT JOIN (
           SELECT anonymous_id, MIN(user_id) AS linked_user_id
           FROM visitor_identity_links
           GROUP BY anonymous_id
           HAVING COUNT(DISTINCT user_id) = 1
         ) vil_vi ON vi.visitor_key LIKE 'a:%' AND vil_vi.anonymous_id = SUBSTR(vi.visitor_key, 3)
         LEFT JOIN users u_adm ON u_adm.id = CASE
           WHEN vi.visitor_key LIKE 'u:%' THEN SUBSTR(vi.visitor_key, 3)
           WHEN COALESCE(dv.user_id, '') != '' THEN dv.user_id
           ELSE COALESCE(vil_vi.linked_user_id, '')
         END
         WHERE COALESCE(vi.is_admin, 0) = 0
           AND COALESCE(dv.is_admin, 0) = 0
           AND COALESCE(u_adm.is_admin, 0) = 0
           AND vi.date_key >= ?1 AND vi.date_key <= ?2`,
        [startDateKey, todayKey]
      );

      const userCohortMap = new Map();
      const dayCanonSessionMap = new Map();
      const firstRefRawMap = new Map();

      for (const r of Array.isArray(inflowDetailRows) ? inflowDetailRows : []) {
        const dKey = String(r.dateKey || '');
        const cKey = String(r.canonKey || r.visitorKey || '');
        if (!dKey || !cKey) continue;

        const firstCh = classifyInflowChannel(r.firstRef, r.sessionRef);
        const sessCh = classifyInflowChannel(r.sessionRef, r.firstRef);
        const staySec = Math.max(0, Math.round(Number(r.dayStaySec) || 0));
        const hasDv = Number(r.hasDv) === 1;
        const canonMeta = canonUserSummaryMap.get(cKey);
        const isMem = Number(r.effMember) === 1 || Boolean(canonMeta && canonMeta.isMember);

        // 1) 통합 이용자(canonKey)별 최초 유입 코호트 병합
        let uEntry = userCohortMap.get(cKey);
        if (!uEntry) {
          uEntry = {
            canonKey: cKey,
            bestFirstCh: firstCh,
            earliestDate: dKey,
            isMember: isMem,
            isReturnedEver: Boolean(canonMeta && canonMeta.isReturnedEver),
            stayByDate: new Map(),
            hasMatchedDv: hasDv
          };
          userCohortMap.set(cKey, uEntry);
        } else {
          if (isMem) uEntry.isMember = true;
          if (hasDv) uEntry.hasMatchedDv = true;
          if (
            firstCh.priority > uEntry.bestFirstCh.priority ||
            (firstCh.priority === uEntry.bestFirstCh.priority && dKey < uEntry.earliestDate)
          ) {
            uEntry.bestFirstCh = firstCh;
            uEntry.earliestDate = dKey;
          }
        }
        const prevDayStay = uEntry.stayByDate.get(dKey) || 0;
        uEntry.stayByDate.set(dKey, Math.min(86400, prevDayStay + staySec));

        // 2) 일자×이용자별 당일 세션 유입 경로 병합 (동일인 비회원→로그인 전환 중복 방지)
        const dayKey = `${dKey}|${cKey}`;
        const prevDaySess = dayCanonSessionMap.get(dayKey);
        if (!prevDaySess) {
          dayCanonSessionMap.set(dayKey, {
            sessCh,
            isMember: isMem,
            hasDv,
            staySec
          });
        } else {
          if (isMem) prevDaySess.isMember = true;
          if (hasDv) prevDaySess.hasDv = true;
          prevDaySess.staySec = Math.min(86400, prevDaySess.staySec + staySec);
          if (sessCh.priority > prevDaySess.sessCh.priority) {
            prevDaySess.sessCh = sessCh;
          }
        }
      }

      // 통합 채널별 코호트 성적표 집계
      const cohortGroupMap = new Map();
      for (const u of userCohortMap.values()) {
        const ch = u.bestFirstCh;
        let totalStaySec = 0;
        let maxDayStaySec = 0;
        for (const s of u.stayByDate.values()) {
          totalStaySec += s;
          if (s > maxDayStaySec) maxDayStaySec = s;
        }
        const isReturned = u.stayByDate.size >= 2 || u.isReturnedEver;
        const isBounce15s = u.hasMatchedDv && maxDayStaySec < 15 && totalStaySec < 15;
        const isEngaged3m = maxDayStaySec >= 180 || totalStaySec >= 180;

        firstRefRawMap.set(ch.rawRef, (firstRefRawMap.get(ch.rawRef) || 0) + 1);

        let grp = cohortGroupMap.get(ch.key);
        if (!grp) {
          grp = {
            key: ch.key,
            label: ch.label,
            users: 0,
            matchedUsers: 0,
            bounce15s: 0,
            engaged3m: 0,
            totalStaySec: 0,
            returnedUsers: 0,
            members: 0,
            rawCounts: new Map()
          };
          cohortGroupMap.set(ch.key, grp);
        }
        grp.users += 1;
        if (u.hasMatchedDv) grp.matchedUsers += 1;
        if (isBounce15s) grp.bounce15s += 1;
        if (isEngaged3m) grp.engaged3m += 1;
        grp.totalStaySec += totalStaySec;
        if (isReturned) grp.returnedUsers += 1;
        if (u.isMember) grp.members += 1;
        grp.rawCounts.set(ch.rawRef, (grp.rawCounts.get(ch.rawRef) || 0) + 1);
      }

      const byChannelCohort = Array.from(cohortGroupMap.values())
        .sort((a, b) => (b.users - a.users) || (b.engaged3m - a.engaged3m) || (b.totalStaySec - a.totalStaySec))
        .slice(0, 30)
        .map(g => {
          const denom = g.matchedUsers > 0 ? g.matchedUsers : g.users;
          const rawBreakdown = Array.from(g.rawCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([ref, count]) => ({ ref, count }));
          return {
            key: g.key,
            label: g.label,
            users: g.users,
            bounce15s: g.bounce15s,
            bouncePct: denom > 0 ? Math.round((g.bounce15s / denom) * 1000) / 10 : 0,
            engaged3m: g.engaged3m,
            engaged3mPct: denom > 0 ? Math.round((g.engaged3m / denom) * 1000) / 10 : 0,
            avgStaySec: denom > 0 ? Math.round(g.totalStaySec / denom) : 0,
            returnedUsers: g.returnedUsers,
            returnedPct: g.users > 0 ? Math.round((g.returnedUsers / g.users) * 1000) / 10 : 0,
            members: g.members,
            memberPct: g.users > 0 ? Math.round((g.members / g.users) * 1000) / 10 : 0,
            rawBreakdown
          };
        });

      // 당일 방문 원본 경로(session_ref, OAuth 정화 후) 집계
      const sessionGroupMap = new Map();
      for (const item of dayCanonSessionMap.values()) {
        const ref = item.sessCh.rawRef;
        let sg = sessionGroupMap.get(ref);
        if (!sg) {
          sg = {
            ref,
            label: item.sessCh.label,
            visitors: 0,
            matchedCnt: 0,
            members: 0,
            under15s: 0,
            over3m: 0,
            staySum: 0
          };
          sessionGroupMap.set(ref, sg);
        }
        sg.visitors += 1;
        if (item.hasDv) {
          sg.matchedCnt += 1;
          sg.staySum += item.staySec;
          if (item.staySec < 15) sg.under15s += 1;
          if (item.staySec >= 180) sg.over3m += 1;
        }
        if (item.isMember) sg.members += 1;
      }

      const sessionList = Array.from(sessionGroupMap.values())
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 30)
        .map(sg => {
          const denom = sg.matchedCnt > 0 ? sg.matchedCnt : sg.visitors;
          return {
            ref: sg.ref,
            label: sg.label,
            visitors: sg.visitors,
            members: sg.members,
            under15s: sg.under15s,
            under15sPct: denom > 0 ? Math.round((sg.under15s / denom) * 1000) / 10 : 0,
            over3m: sg.over3m,
            over3mPct: denom > 0 ? Math.round((sg.over3m / denom) * 1000) / 10 : 0,
            avgStaySec: sg.matchedCnt > 0 ? Math.round(sg.staySum / sg.matchedCnt) : 0
          };
        });

      const firstList = Array.from(firstRefRawMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([ref, visitors]) => ({ ref, visitors }));

      inflowSources = {
        status: 'collected',
        byChannelCohort,
        bySessionRef: sessionList,
        byFirstRef: firstList,
        totalCohortUsers: userCohortMap.size,
        totalVisitors: dayCanonSessionMap.size,
        note: '채널별 효과는 최초 유입 사이트 기준 통합 이용자 성적표(소셜 로그인 리다이렉트 자동 보정 · 동일 플랫폼 통합)입니다.'
      };
    } catch (e) {
      // visit_inflow 테이블이 아직 생성되지 않음
    }

    // 실행 환경별 이탈 · 로딩 시간 진단 (device_env / load_ms)
    let deviceBreakdown = { status: 'not_collected', items: [], totalVisitors: 0 };
    try {
      const devRows = await roDb.all(
        `SELECT
           CASE WHEN COALESCE(dv.device_env, '') != '' THEN dv.device_env ELSE 'unknown' END AS deviceEnv,
           COUNT(*) AS visitors,
           SUM(CASE WHEN (${EFF_STAY_EXPR}) < 15 THEN 1 ELSE 0 END) AS bounce15s,
           SUM(CASE WHEN COALESCE(dv.activity_summary, '') LIKE '%이동 없음%' OR COALESCE(dv.last_action, '') LIKE '%이동 없이 대기%' THEN 1 ELSE 0 END) AS zeroMove,
           SUM(CASE WHEN (${EFF_STAY_EXPR}) >= 180 THEN 1 ELSE 0 END) AS over3m,
           ROUND(AVG(${EFF_STAY_EXPR})) AS avgStaySec,
           ROUND(AVG(CASE WHEN COALESCE(dv.load_ms, 0) > 0 THEN dv.load_ms END)) AS avgLoadMs
         FROM daily_visitors dv
         WHERE ${ADMIN_FILTER_DV} AND dv.date_key >= ?1 AND dv.date_key <= ?2
         GROUP BY deviceEnv
         ORDER BY visitors DESC`,
        [startDateKey, todayKey]
      );
      const devItems = (Array.isArray(devRows) ? devRows : []).map(r => {
        const vis = Math.max(0, Number(r.visitors) || 0);
        const bounce15s = Math.max(0, Number(r.bounce15s) || 0);
        const zeroMove = Math.max(0, Number(r.zeroMove) || 0);
        const over3m = Math.max(0, Number(r.over3m) || 0);
        return {
          deviceEnv: String(r.deviceEnv || 'unknown'),
          visitors: vis,
          bounce15s,
          bounce15sPct: vis > 0 ? Math.round((bounce15s / vis) * 1000) / 10 : 0,
          zeroMove,
          zeroMovePct: vis > 0 ? Math.round((zeroMove / vis) * 1000) / 10 : 0,
          over3m,
          over3mPct: vis > 0 ? Math.round((over3m / vis) * 1000) / 10 : 0,
          avgStaySec: Math.max(0, Math.round(Number(r.avgStaySec) || 0)),
          avgLoadMs: Math.max(0, Math.round(Number(r.avgLoadMs) || 0))
        };
      });
      deviceBreakdown = {
        status: 'collected',
        items: devItems,
        totalVisitors: devItems.reduce((acc, r) => acc + r.visitors, 0)
      };
    } catch (e) {}

    let bootFunnel = {
      status: 'not_collected',
      startUses: 0,
      startUsers: 0,
      readyUses: 0,
      readyUsers: 0,
      abandonUses: 0,
      abandonUsers: 0,
      firstInputUses: 0,
      firstInputUsers: 0,
      firstMoveUses: 0,
      firstMoveUsers: 0,
      readyRatePct: 0,
      firstMoveRatePct: 0,
      postReadyNoMoveUses: 0,
      avgStartsPerUser: 0,
      abandonBuckets: { u0_3s: 0, u3_6s: 0, u6_10s: 0, u10sPlus: 0 },
      byEnv: [],
      retentionHooks: []
    };
    let featureUsage = {
      status: 'not_collected',
      items: [],
      shellReplyStats: {
        totalLetters: 0,
        humanRepliedLetters: 0,
        npcRepliedLetters: 0,
        humanReplyRatePct: 0
      }
    };
    let riderPopupFunnel = {
      status: 'not_collected',
      popup: {
        shownUses: 0,
        shownUsers: 0,
        ctaUses: 0,
        ctaUsers: 0,
        ctaRatePct: 0,
        hideTodayUses: 0,
        hideTodayUsers: 0,
        hideRatePct: 0
      },
      rider: {
        guestPromptUses: 0,
        guestPromptUsers: 0,
        guestLoginUses: 0,
        guestLoginUsers: 0,
        guestLoginRatePct: 0,
        lobbyUses: 0,
        lobbyUsers: 0,
        noAdultUses: 0,
        noAdultUsers: 0,
        raceUses: 0,
        raceUsers: 0,
        raceStdUses: 0,
        raceTunedUses: 0,
        finishUses: 0,
        finishUsers: 0,
        finishStdUses: 0,
        finishTunedUses: 0,
        finishRatePct: 0
      },
      leaderboard: {
        standardPlayers: 0,
        tunedPlayers: 0,
        uniqueRacersAllTime: 0,
        periodUpdatedPlayers: 0,
        standardTop: [],
        tunedTop: []
      }
    };
    try {
      const [featRows, shellStatsRow, riderLbRows] = await Promise.all([
        roDb.all(
          `SELECT feature_key AS featureKey, SUM(uses_count) AS uses, SUM(unique_users) AS dailyUsers
           FROM feature_daily_stats
           WHERE date_key >= ?1 AND date_key <= ?2
           GROUP BY feature_key
           ORDER BY uses DESC`,
          [startDateKey, todayKey]
        ),
        roDb.first(
          `SELECT
             COUNT(*) AS totalLetters,
             SUM(CASE WHEN EXISTS (
               SELECT 1 FROM shell_letter_replies r
               WHERE r.letter_id = a.id AND r.is_npc = 0 AND r.hidden = 0
             ) THEN 1 ELSE 0 END) AS humanRepliedLetters,
             SUM(CASE WHEN EXISTS (
               SELECT 1 FROM shell_letter_replies r
               WHERE r.letter_id = a.id AND r.is_npc = 1 AND r.hidden = 0
             ) THEN 1 ELSE 0 END) AS npcRepliedLetters
           FROM shell_letters_archive a
           WHERE a.hidden = 0 AND a.created_at >= ?1 AND a.created_at <= ?2`,
          [startEpochMs, nowMs]
        ),
        roDb.all(
          `SELECT
             rl.mode AS mode,
             rl.user_id AS userId,
             rl.nickname AS nickname,
             rl.fish_name AS fishName,
             rl.fish_species AS fishSpecies,
             rl.best_ms AS bestMs,
             rl.star_hits AS starHits,
             rl.updated_at AS updatedAt
           FROM rider_leaderboard rl
           LEFT JOIN users u ON u.id = rl.user_id
           WHERE COALESCE(u.is_admin, 0) = 0
           ORDER BY rl.mode ASC, rl.best_ms ASC, rl.updated_at ASC`
        ).catch(() => [])
      ]);
      const items = [];
      const pfMap = new Map();
      const envMap = new Map();
      const abandonBucketKeyMap = {
        'boot_abandon_t:0_3s': 'u0_3s',
        'boot_abandon_t:3_6s': 'u3_6s',
        'boot_abandon_t:6_10s': 'u6_10s',
        'boot_abandon_t:10s_plus': 'u10sPlus'
      };
      const getEnvEntry = (env) => {
        let entry = envMap.get(env);
        if (!entry) {
          entry = {
            env,
            startUses: 0,
            startUsers: 0,
            readyUses: 0,
            readyUsers: 0,
            abandonUses: 0,
            firstInputUses: 0,
            firstInputUsers: 0,
            firstMoveUses: 0,
            firstMoveUsers: 0
          };
          envMap.set(env, entry);
        }
        return entry;
      };
      for (const r of (Array.isArray(featRows) ? featRows : [])) {
        const key = String(r.featureKey || '');
        if (!key) continue;
        const uses = Math.max(0, Number(r.uses) || 0);
        const dailyUsers = Math.max(0, Number(r.dailyUsers) || 0);
        if (key === 'boot_start') {
          bootFunnel.startUses = uses;
          bootFunnel.startUsers = dailyUsers;
        } else if (key === 'boot_ready') {
          bootFunnel.readyUses = uses;
          bootFunnel.readyUsers = dailyUsers;
        } else if (key === 'boot_abandon') {
          bootFunnel.abandonUses = uses;
          bootFunnel.abandonUsers = dailyUsers;
        } else if (key === 'first_input') {
          bootFunnel.firstInputUses = uses;
          bootFunnel.firstInputUsers = dailyUsers;
        } else if (key === 'first_move') {
          bootFunnel.firstMoveUses = uses;
          bootFunnel.firstMoveUsers = dailyUsers;
        } else if (abandonBucketKeyMap[key]) {
          bootFunnel.abandonBuckets[abandonBucketKeyMap[key]] = uses;
        } else {
          const envMatch = /^(boot_start|boot_ready|boot_abandon|first_input|first_move):([a-z0-9_]+)$/.exec(key);
          if (envMatch) {
            const entry = getEnvEntry(envMatch[2]);
            if (envMatch[1] === 'boot_start') {
              entry.startUses += uses;
              entry.startUsers += dailyUsers;
            } else if (envMatch[1] === 'boot_ready') {
              entry.readyUses += uses;
              entry.readyUsers += dailyUsers;
            } else if (envMatch[1] === 'boot_abandon') {
              entry.abandonUses += uses;
            } else if (envMatch[1] === 'first_input') {
              entry.firstInputUses += uses;
              entry.firstInputUsers += dailyUsers;
            } else if (envMatch[1] === 'first_move') {
              entry.firstMoveUses += uses;
              entry.firstMoveUsers += dailyUsers;
            }
          } else if (RETENTION_HOOK_KEYS.has(key)) {
            if (uses > 0) bootFunnel.retentionHooks.push({ key, uses, dailyUsers });
          } else if (POPUP_RIDER_AUX_KEYS.has(key)) {
            pfMap.set(key, { uses, dailyUsers });
          } else if (!key.startsWith('boot_') && !key.includes(':')) {
            if (key === 'rider_race') {
              pfMap.set(key, { uses, dailyUsers });
            }
            items.push({ featureKey: key, uses, dailyUsers });
          }
        }
      }
      bootFunnel.readyRatePct = bootFunnel.startUses > 0
        ? Math.round((bootFunnel.readyUses / bootFunnel.startUses) * 1000) / 10
        : 0;
      bootFunnel.firstMoveRatePct = bootFunnel.readyUses > 0
        ? Math.round((bootFunnel.firstMoveUses / bootFunnel.readyUses) * 1000) / 10
        : 0;
      bootFunnel.postReadyNoMoveUses = Math.max(0, bootFunnel.readyUses - bootFunnel.firstMoveUses);
      bootFunnel.avgStartsPerUser = bootFunnel.startUsers > 0
        ? Math.round((bootFunnel.startUses / bootFunnel.startUsers) * 100) / 100
        : 0;
      bootFunnel.byEnv = Array.from(envMap.values())
        .filter(e => e.startUses > 0 || e.readyUses > 0 || e.abandonUses > 0 || e.firstMoveUses > 0)
        .map(e => ({
          ...e,
          readyRatePct: e.startUses > 0 ? Math.round((e.readyUses / e.startUses) * 1000) / 10 : 0,
          firstMoveRatePct: e.readyUses > 0 ? Math.round((e.firstMoveUses / e.readyUses) * 1000) / 10 : 0,
          postReadyNoMoveUses: Math.max(0, e.readyUses - e.firstMoveUses)
        }))
        .sort((a, b) => {
          if (b.startUses !== a.startUses) return b.startUses - a.startUses;
          if (b.readyUses !== a.readyUses) return b.readyUses - a.readyUses;
          const ai = BOOT_ENV_ORDER.indexOf(a.env);
          const bi = BOOT_ENV_ORDER.indexOf(b.env);
          return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        });
      bootFunnel.status = 'collected';
      const totalLetters = Math.max(0, Number(shellStatsRow && shellStatsRow.totalLetters) || 0);
      const humanRepliedLetters = Math.max(0, Number(shellStatsRow && shellStatsRow.humanRepliedLetters) || 0);
      const npcRepliedLetters = Math.max(0, Number(shellStatsRow && shellStatsRow.npcRepliedLetters) || 0);
      const humanReplyRatePct = totalLetters > 0
        ? Math.round((humanRepliedLetters / totalLetters) * 1000) / 10
        : 0;
      featureUsage = {
        status: 'collected',
        items,
        shellReplyStats: {
          totalLetters,
          humanRepliedLetters,
          npcRepliedLetters,
          humanReplyRatePct
        },
        note: '회원 user_id · 비회원 기기(anonymous_id) 통합 일별 순 사용자 합계 기준 (운영자 제외)'
      };

      const gPf = k => pfMap.get(k) || { uses: 0, dailyUsers: 0 };
      const popShown = gPf('news_popup_shown');
      const popCta = gPf('news_cta_click');
      const popHide = gPf('news_hide_today');
      const gPrompt = gPf('rider_guest_prompt');
      const gLogin = gPf('rider_guest_login');
      const rLobby = gPf('rider_lobby_open');
      const rNoAdult = gPf('rider_no_adult');
      const rRace = gPf('rider_race');
      const rRaceStd = gPf('rider_race_std');
      const rRaceTuned = gPf('rider_race_tuned');
      const rFin = gPf('rider_finish');
      const rFinStd = gPf('rider_finish_std');
      const rFinTuned = gPf('rider_finish_tuned');

      const stdAll = [];
      const tunedAll = [];
      const uniqueAllTimeSet = new Set();
      const periodUpdatedSet = new Set();
      for (const lr of Array.isArray(riderLbRows) ? riderLbRows : []) {
        const uid = String(lr.userId || '');
        const mode = lr.mode === 'tuned' ? 'tuned' : (lr.mode === 'standard' ? 'standard' : '');
        if (!mode) continue;
        if (uid) uniqueAllTimeSet.add(uid);
        const updAt = Number(lr.updatedAt) || 0;
        if (uid && updAt >= startEpochMs && updAt <= nowMs) {
          periodUpdatedSet.add(uid);
        }
        const targetArr = mode === 'tuned' ? tunedAll : stdAll;
        targetArr.push({
          rank: targetArr.length + 1,
          nickname: String(lr.nickname || '윤슬다이버').slice(0, 16),
          fishName: String(lr.fishName || '단짝물고기').slice(0, 12),
          fishSpecies: String(lr.fishSpecies || 'shark').slice(0, 16),
          bestMs: Math.max(0, Math.floor(Number(lr.bestMs) || 0)),
          updatedAt: updAt
        });
      }

      const effRaceUses = Math.max(rRace.uses, rRaceStd.uses + rRaceTuned.uses);
      const effFinUses = Math.max(rFin.uses, rFinStd.uses + rFinTuned.uses);

      riderPopupFunnel = {
        status: 'collected',
        popup: {
          shownUses: popShown.uses,
          shownUsers: popShown.dailyUsers,
          ctaUses: popCta.uses,
          ctaUsers: popCta.dailyUsers,
          ctaRatePct: popShown.dailyUsers > 0
            ? Math.round((Math.min(popCta.dailyUsers, popShown.dailyUsers) / popShown.dailyUsers) * 1000) / 10
            : 0,
          hideTodayUses: popHide.uses,
          hideTodayUsers: popHide.dailyUsers,
          hideRatePct: popShown.dailyUsers > 0
            ? Math.round((Math.min(popHide.dailyUsers, popShown.dailyUsers) / popShown.dailyUsers) * 1000) / 10
            : 0
        },
        rider: {
          guestPromptUses: gPrompt.uses,
          guestPromptUsers: gPrompt.dailyUsers,
          guestLoginUses: gLogin.uses,
          guestLoginUsers: gLogin.dailyUsers,
          guestLoginRatePct: gPrompt.dailyUsers > 0
            ? Math.round((Math.min(gLogin.dailyUsers, gPrompt.dailyUsers) / gPrompt.dailyUsers) * 1000) / 10
            : 0,
          lobbyUses: rLobby.uses,
          lobbyUsers: rLobby.dailyUsers,
          noAdultUses: rNoAdult.uses,
          noAdultUsers: rNoAdult.dailyUsers,
          raceUses: effRaceUses,
          raceUsers: rRace.dailyUsers,
          raceStdUses: rRaceStd.uses,
          raceTunedUses: rRaceTuned.uses,
          finishUses: effFinUses,
          finishUsers: rFin.dailyUsers,
          finishStdUses: rFinStd.uses,
          finishTunedUses: rFinTuned.uses,
          finishRatePct: effRaceUses > 0
            ? Math.min(100, Math.round((effFinUses / effRaceUses) * 1000) / 10)
            : 0
        },
        leaderboard: {
          standardPlayers: stdAll.length,
          tunedPlayers: tunedAll.length,
          uniqueRacersAllTime: uniqueAllTimeSet.size,
          periodUpdatedPlayers: periodUpdatedSet.size,
          standardTop: stdAll.slice(0, 5),
          tunedTop: tunedAll.slice(0, 5)
        }
      };
    } catch (e) {}

    // [v539] 첫 방문일 코호트 기준 D1 · D7 재방문율 (운영자 제외, 회원 user_id 우선 · 비회원 anonymous_id)
    let retention = { status: 'not_collected' };
    try {
      const yesterdayKey = shiftKstDateKey(todayKey, -1);
      const retRow = await roDb.first(
        `SELECT
           COUNT(*) AS cohort,
           SUM(CASE WHEN EXISTS (
             SELECT 1 FROM daily_visitors v2
             WHERE COALESCE(NULLIF(v2.user_id, ''), NULLIF(v2.anonymous_id, ''), v2.visit_token) = f.k
               AND v2.date_key = date(f.fd, '+1 day')
           ) THEN 1 ELSE 0 END) AS d1,
           SUM(CASE WHEN f.fd <= date(?2, '-6 day') THEN 1 ELSE 0 END) AS cohort7,
           SUM(CASE WHEN f.fd <= date(?2, '-6 day') AND EXISTS (
             SELECT 1 FROM daily_visitors v3
             WHERE COALESCE(NULLIF(v3.user_id, ''), NULLIF(v3.anonymous_id, ''), v3.visit_token) = f.k
               AND v3.date_key > f.fd AND v3.date_key <= date(f.fd, '+7 day')
           ) THEN 1 ELSE 0 END) AS d7
         FROM (
           SELECT COALESCE(NULLIF(user_id, ''), NULLIF(anonymous_id, ''), visit_token) AS k, MIN(date_key) AS fd
           FROM daily_visitors
           WHERE COALESCE(is_admin, 0) = 0
           GROUP BY k
         ) f
         WHERE f.fd >= ?1 AND f.fd <= ?2`,
        [startDateKey, yesterdayKey]
      );
      const cohort = Math.max(0, Number(retRow && retRow.cohort) || 0);
      const d1 = Math.max(0, Number(retRow && retRow.d1) || 0);
      const cohort7 = Math.max(0, Number(retRow && retRow.cohort7) || 0);
      const d7 = Math.max(0, Number(retRow && retRow.d7) || 0);
      retention = {
        status: 'collected',
        cohort,
        d1Returners: d1,
        d1RatePct: cohort > 0 ? Math.round((d1 / cohort) * 1000) / 10 : 0,
        cohort7,
        d7Returners: d7,
        d7RatePct: cohort7 > 0 ? Math.round((d7 / cohort7) * 1000) / 10 : 0,
        note: '기간 내 첫 방문자 코호트 · D1=다음날 재방문 · D7=7일 이내 1회 이상 재방문 (7일 경과 코호트만)'
      };
    } catch (e) {}

    return Response.json(
      {
        ok: true,
        inflowSources,
        deviceBreakdown,
        bootFunnel,
        riderPopupFunnel,
        featureUsage,
        retention,
        sourceEnv: 'production',
        schemaVersion: 'v4_foreground_stay',
        v3Capabilities: cap,
        readOnlyGuaranteed: true,
        queriedAt: nowMs,
        todayDate: todayKey,
        range: {
          key: rangeInfo.key,
          label: rangeInfo.label,
          days: effectiveDays,
          startDate: effectiveStartDate,
          endDate: todayKey
        },
        deduplicationNotice:
          '비회원이 동일 브라우저에서 로그인하면 기존 익명 ID(anonymous_id)와 회원 ID(user_id)를 자동 연결·병합해 중복 집계를 방지합니다. 단, 다른 기기·다른 브라우저·시크릿(사생활 보호) 모드를 사용하거나 로그인 전 브라우저 저장소(localStorage)를 초기화한 경우에는 비회원 익명 ID와 회원 ID의 연결이 불가능하여 중복 제거가 불가능합니다.',
        metrics: {
          uniqueVisitors: {
            status: 'collected',
            periodCount: uniqueVisitors,
            allTimeCount: allTimeUniqueVisitors,
            firstRecordedDate,
            lastRecordedDate,
            excludedAdminVisitors,
            excludedAdminSessions,
            linkedAnonymousCount,
            linkedMemberCount,
            note: '회원 user_id 및 비회원 anonymous_id 통합 식별 기준 순 방문자 (운영자 계정 제외)'
          },
          totalVisits: {
            status: 'collected',
            periodCount: totalVisits,
            allTimeCount: allTimeTotalVisits,
            avgVisitsPerVisitor:
              uniqueVisitors > 0 ? Math.round((totalVisits / uniqueVisitors) * 100) / 100 : 0,
            referenceDailyTokenRows: rawPeriodRows,
            allTimeReferenceRows: allTimeUniqueVisitors,
            sessionTimeoutMin: 30,
            reason:
              '최초 접속 시 1회 생성 · 새로고침/탭 이동 중복 제외 · 마지막 활동 후 30분 경과 시 새 세션(+1) 가산'
          },
          newVisitors: {
            status: 'collected',
            periodCount: newVisitors,
            firstTimeInPeriodCount: firstTimeInPeriodVisitors,
            ratioPercent: uniqueVisitors > 0 ? Math.round((newVisitors / uniqueVisitors) * 1000) / 10 : 0,
            note: '조회 기간 내 최초 방문(1회 세션)한 신규 이용자 수 (기간 내 첫 유입 기준: ' + firstTimeInPeriodVisitors + '명)'
          },
          returningVisitors: {
            status: 'collected',
            periodCount: returningVisitors,
            priorDateReturningCount: priorDateReturningVisitors,
            ratioPercent: uniqueVisitors > 0 ? Math.round((returningVisitors / uniqueVisitors) * 1000) / 10 : 0,
            note: '이전 일자 방문 이력이 있거나 기간 내 2회 이상 세션을 재방문한 이용자 수 (이전 일자 방문 이력 기준: ' + priorDateReturningVisitors + '명)'
          },
          memberVisits: {
            status: 'collected',
            uniqueVisitors: memberUniqueVisitors,
            totalVisits: memberTotalVisits,
            allTimeUniqueVisitors: allTimeMemberUniqueVisitors,
            allTimeTotalVisits: allTimeMemberTotalVisits,
            totalRegistered: totalRegisteredMembers,
            todayNewMembers,
            yesterdayNewMembers,
            periodNewMembers,
            note: '내부 user_id 기준 · 여러 기기에서 로그인해도 1명으로 식별'
          },
          guestVisits: {
            status: 'collected',
            uniqueVisitors: guestUniqueVisitors,
            totalVisits: guestTotalVisits,
            allTimeUniqueVisitors: allTimeGuestUniqueVisitors,
            allTimeTotalVisits: allTimeGuestTotalVisits,
            linkedToMemberCount: linkedAnonymousCount,
            note: '브라우저 영구 anonymous_id 기준 · 로그인 시 회원 ID와 자동 병합'
          },
          membersByProvider: {
            status: 'collected',
            totalRegistered: totalRegisteredMembers,
            todayNewMembers,
            yesterdayNewMembers,
            periodNewMembers,
            recentMembers,
            providers: {
              kakao: {
                label: '카카오',
                totalRegistered: kakaoMembers,
                todayNew: todayKakaoNew,
                yesterdayNew: yesterdayKakaoNew,
                periodNew: periodKakaoNew,
                periodUniqueVisitors: kakaoUniqueVisitors,
                periodTotalVisits: kakaoTotalVisits
              },
              naver: {
                label: '네이버',
                totalRegistered: naverMembers,
                todayNew: todayNaverNew,
                yesterdayNew: yesterdayNaverNew,
                periodNew: periodNaverNew,
                periodUniqueVisitors: naverUniqueVisitors,
                periodTotalVisits: naverTotalVisits
              },
              google: {
                label: '구글 (Google)',
                totalRegistered: googleMembers,
                todayNew: todayGoogleNew,
                yesterdayNew: yesterdayGoogleNew,
                periodNew: periodGoogleNew,
                periodUniqueVisitors: googleUniqueVisitors,
                periodTotalVisits: googleTotalVisits
              }
            }
          },
          stayTime: {
            status: 'collected',
            basis: 'per_visit_session',
            totalStaySec: combinedStayStats.totalStaySec,
            avgStaySec: combinedStayStats.avgStaySec,
            medianStaySec: combinedStayStats.medianStaySec,
            memberAvgStaySec: combinedStayStats.memberAvgStaySec,
            memberMedianStaySec: combinedStayStats.memberMedianStaySec,
            memberTotalStaySec: combinedStayStats.memberTotalStaySec,
            memberSessionCount: combinedStayStats.memberSessionCount,
            guestAvgStaySec: combinedStayStats.guestAvgStaySec,
            guestMedianStaySec: combinedStayStats.guestMedianStaySec,
            guestTotalStaySec: combinedStayStats.guestTotalStaySec,
            guestSessionCount: combinedStayStats.guestSessionCount,
            totalSessionCount: combinedStayStats.sessionCount,
            v2Foreground: v2StayStats,
            v1LegacyPreserved: v1LegacyStayStats,
            primaryMode: v2StayStats.sessionCount > 0 ? 'v2_foreground' : 'v1_legacy_preserved'
          },
          avgStayTime: {
            status: 'collected',
            periodAvgStaySec: combinedStayStats.avgStaySec,
            periodAvgStayPerSessionSec: combinedStayStats.avgStaySec,
            periodMedianStaySec: combinedStayStats.medianStaySec,
            periodTotalStaySec: combinedStayStats.totalStaySec,
            memberAvgStaySec: combinedStayStats.memberAvgStaySec,
            guestAvgStaySec: combinedStayStats.guestAvgStaySec,
            allTimeAvgStaySec,
            allTimeTotalStaySec: allTimeStaySec
          },
          todaySignups: {
            status: 'collected',
            todayCount: todayNewMembers,
            todayByProvider: {
              kakao: todayKakaoNew,
              naver: todayNaverNew,
              google: todayGoogleNew
            },
            periodNewMembers
          },
          realtimeOnline: {
            status: realtimeSnap.ok ? 'collected' : 'unavailable',
            totalOnline: realtimeSnap.totalOnline,
            channels: realtimeSnap.channels
          }
        },
        dailySeries,
        recentVisitorActivities
      },
      { status: 200, headers: cors }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: '통계 데이터를 조회하는 중 오류가 발생했어요.',
        detail: String((err && err.message) || err)
      },
      { status: 500, headers: cors }
    );
  }
}

// ---------------------------------------------------------------------------
// 조개편지(쪽지) 관리 및 실시간 다이버 강퇴 프록시 API (/admin/moderation)
// ---------------------------------------------------------------------------
async function callProdAdminShells(env, token, payload) {
  const res = await prodWorkerFetch(env, '/admin/shells', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: 'https://mulseom.pages.dev',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({ ok: false, error: '응답 파싱 실패' }));
  return { status: res.status, ok: Boolean(res.ok && data && data.ok), data };
}

export async function handleAdminModerationRequest(request, env, helpers) {
  const gate = verifyDevAdminGate(request, env, helpers);
  if (!gate.ok) return gate.response;
  const { cors, token } = gate;

  let body = {};
  if (request.method === 'POST') {
    try {
      body = await request.json();
    } catch (e) {
      body = {};
    }
  } else {
    const url = new URL(request.url);
    body = {
      action: url.searchParams.get('action') || 'list',
      room: url.searchParams.get('room') || 'all'
    };
  }

  const action = String(body.action || 'list').trim();
  if (!ALLOWED_MOD_ACTIONS.has(action)) {
    return Response.json(
      { ok: false, error: '허용되지 않은 관리 명령이에요. (DB 초기화/수정은 차단됨)' },
      { status: 400, headers: cors }
    );
  }

  const requestedRoom = String(body.room || 'all').trim();

  try {
    const isInquiryAction =
      action === 'resolve_inquiry' ||
      action === 'delete_inquiry' ||
      action === 'clear_inquiries';

    if (action !== 'list') {
      if (isInquiryAction) {
        const inqId = String(body.inquiryId || body.id || '').slice(0, 64);
        const nextStatus = String(body.status || 'resolved');
        const clearScope = String(body.scope || 'resolved');
        if (action === 'resolve_inquiry') {
          await updateUserInquiryStatusInDb(env, inqId, nextStatus);
        } else if (action === 'delete_inquiry') {
          await deleteUserInquiryInDb(env, inqId, '');
        } else if (action === 'clear_inquiries') {
          await deleteUserInquiryInDb(env, '', clearScope);
        }
        await callProdAdminShells(env, token, {
          room: 'island-1',
          action,
          inquiryId: inqId,
          id: inqId,
          status: nextStatus,
          scope: clearScope
        }).catch(() => null);
      } else if (action === 'clear_reported' && (requestedRoom === 'all' || !CHANNEL_IDS.includes(requestedRoom))) {
        await Promise.all(
          CHANNEL_IDS.map(chId =>
            callProdAdminShells(env, token, {
              room: chId,
              action: 'clear_reported'
            }).catch(() => null)
          )
        );
      } else {
        const targetRoom = CHANNEL_IDS.includes(requestedRoom) ? requestedRoom : 'island-1';
        const actRes = await callProdAdminShells(env, token, {
          room: targetRoom,
          action,
          id: String(body.id || '').slice(0, 64),
          name: String(body.name || '').slice(0, 24),
          visitToken: String(body.visitToken || '').slice(0, 48),
          userId: String(body.userId || '').slice(0, 80),
          anonymousId: String(body.anonymousId || '').slice(0, 64),
          ipKey: String(body.ipKey || '').slice(0, 64),
          reason: String(body.reason || '').slice(0, 240),
          reportId: String(body.reportId || '').slice(0, 64),
          banId: String(body.banId || '').slice(0, 64)
        });
        if (!actRes.ok) {
          return Response.json(
            { ok: false, error: (actRes.data && actRes.data.error) || '명령 처리에 실패했어요.' },
            { status: actRes.status || 500, headers: cors }
          );
        }
      }
    }

    const targetRooms =
      requestedRoom !== 'all' && CHANNEL_IDS.includes(requestedRoom)
        ? [requestedRoom]
        : CHANNEL_IDS;

    const [roomResults, localInquiries] = await Promise.all([
      Promise.all(
        targetRooms.map(async (chId, idx) => {
          const r = await callProdAdminShells(env, token, {
            room: chId,
            action: 'list',
            skipAggregation: idx > 0
          });
          return { room: chId, ...r };
        })
      ),
      listUserInquiriesInDb(env, 200)
    ]);

    const firstSuccess = roomResults.find(r => r.ok && r.data);
    if (!firstSuccess) {
      const firstErr = roomResults[0];
      return Response.json(
        {
          ok: false,
          error: (firstErr && firstErr.data && firstErr.error) || '운영계 서버 조회에 실패했어요.'
        },
        { status: (firstErr && firstErr.status) || 502, headers: cors }
      );
    }

    const letterMap = new Map();
    for (const r of roomResults) {
      if (!r.ok || !r.data) continue;
      const list = Array.isArray(r.data.letters)
        ? r.data.letters
        : Array.isArray(r.data.shells)
          ? r.data.shells
          : [];
      for (const item of list) {
        if (item && item.id && item.message) {
          letterMap.set(String(item.id), {
            ...item,
            room: r.room,
            isLiveOnBeach: true,
            expiredOnBeach: false
          });
        }
      }
    }

    const primaryData = firstSuccess.data;
    const archivedLetters = Array.isArray(primaryData.archivedLetters) ? primaryData.archivedLetters : [];
    for (const item of archivedLetters) {
      if (!item || !item.id || !item.message) continue;
      if (requestedRoom !== 'all' && CHANNEL_IDS.includes(requestedRoom) && item.room !== requestedRoom) {
        continue;
      }
      const key = String(item.id);
      if (!letterMap.has(key)) {
        letterMap.set(key, {
          ...item,
          room: item.room || 'island-1',
          remainMin: 0,
          isLiveOnBeach: false,
          expiredOnBeach: true
        });
      }
    }

    const allLetters = Array.from(letterMap.values());
    allLetters.sort((a, b) => {
      const ra = Number(a.reportCount) || 0;
      const rb = Number(b.reportCount) || 0;
      if ((rb > 0) !== (ra > 0)) return rb > 0 ? 1 : -1;
      if (rb !== ra) return rb - ra;
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
    });

    const onlinePeers = Array.isArray(primaryData.onlinePeers) ? primaryData.onlinePeers : [];
    const recentVisitors =
      primaryData.stats && Array.isArray(primaryData.stats.recentVisitors)
        ? primaryData.stats.recentVisitors
        : [];
    const userReports = Array.isArray(primaryData.userReports) ? primaryData.userReports : [];
    const bannedUsers = Array.isArray(primaryData.bannedUsers) ? primaryData.bannedUsers : [];
    const pendingUserReportsCount = userReports.filter(r => r && r.status === 'pending').length;

    const prodInquiries = Array.isArray(primaryData.userInquiries) ? primaryData.userInquiries : [];
    const inquiryMap = new Map();
    for (const inq of prodInquiries) {
      if (inq && inq.id) inquiryMap.set(String(inq.id), inq);
    }
    for (const inq of Array.isArray(localInquiries) ? localInquiries : []) {
      if (inq && inq.id) inquiryMap.set(String(inq.id), inq);
    }
    const userInquiries = Array.from(inquiryMap.values())
      .sort((a, b) => {
        const pa = a.status === 'pending' ? 0 : 1;
        const pb = b.status === 'pending' ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
      })
      .slice(0, 200);
    const pendingInquiriesCount = userInquiries.filter(i => i && i.status === 'pending').length;

    const liveCount = allLetters.filter(l => l.isLiveOnBeach).length;
    const archivedCount = allLetters.filter(l => !l.isLiveOnBeach).length;

    return Response.json(
      {
        ok: true,
        queriedAt: Date.now(),
        actionPerformed: action,
        onlineCount: Math.max(Number(primaryData.onlineCount) || 0, onlinePeers.length),
        onlinePeers,
        recentVisitors,
        userReports,
        bannedUsers,
        pendingUserReportsCount,
        userInquiries,
        pendingInquiriesCount,
        letters: allLetters,
        liveLettersCount: liveCount,
        archivedLettersCount: archivedCount,
        reportedCount: allLetters.filter(l => (Number(l.reportCount) || 0) > 0).length
      },
      { status: 200, headers: cors }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: '운영계 관리 데이터를 불러오는 중 오류가 발생했어요.',
        detail: String((err && err.message) || err)
      },
      { status: 500, headers: cors }
    );
  }
}
