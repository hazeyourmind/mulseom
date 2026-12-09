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
  recordVisitInflowInDb,
  sanitizeInflowRef,
  sanitizeDeviceEnv,
  sanitizeLoadMs,
  addDailyStayInDb,
  resetDailyVisitorsInDb,
  getAdminDbStats,
  verifyMemberToken,
  normalizeAnonymousId,
  buildCanonicalVisitorKey,
  recordUserReportInDb,
  updateUserReportStatusInDb,
  deleteUserReportInDb,
  banUserInDb,
  unbanUserInDb,
  isUserBannedInDb,
  listUserReportsAndBansInDb,
  listUserInquiriesInDb,
  updateUserInquiryStatusInDb,
  deleteUserInquiryInDb,
  upsertShellLetterArchiveInDb,
  syncShellLetterLikeInDb,
  computePearlStageFromCounts,
  computeShellPearlStateFromDb,
  deleteShellLetterArchiveInDb,
  listShellLettersArchiveInDb,
  pruneOldOperationalDataInDb,
  isAutomatedBotRequest
} from './auth.js';
import {
  handleAdminAnalyticsRequest,
  handleAdminModerationRequest
} from './admin-analytics.js';

const SHELL_TTL_MS = 72 * 60 * 60 * 1000; // 72시간(3일) 해변 유지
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
  'sea_of_light',
  'mulseom_rider'
]);

const VALID_EMOTES = new Set(['wave', 'heart', 'cheer', 'dance', 'cry']);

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
  'buddySpeciesId',
  'bookTitle',
  'crownPref'
];

function clampNum(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

function normalizeAngleRad(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  const twoPi = Math.PI * 2;
  let r = ((n + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (r <= -Math.PI && n > 0) r = Math.PI;
  const rounded = Math.round(r * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function sanitizeName(raw) {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  const sliced = Array.from(cleaned).slice(0, 16).join('');
  if (Array.from(sliced).length < 1) return '윤슬다이버';
  return filterName(sliced) || '윤슬다이버';
}

function sanitizeSessionLastAction(raw) {
  return String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 60);
}

function sanitizeSessionActSummary(raw) {
  return String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 140);
}

const SERVER_SPACE_LABELS = {
  public: '윤슬 해변',
  my_sanctuary: '내 섬',
  jelly_haven: '해파리 안식처',
  turtle_cove: '바다거북 만',
  coral_garden: '산호 정원',
  star_abyss: '별빛 심해',
  blue_cave: '푸른 동굴',
  kelp_forest: '해초 숲',
  sea_of_light: '빛의 바다',
  mulseom_rider: '물섬 라이더'
};

const SERVER_SPACE_SHORT_LABELS = {
  public: '메인해변',
  my_sanctuary: '내섬',
  jelly_haven: '해파리안식처',
  turtle_cove: '바다거북만',
  coral_garden: '산호정원',
  star_abyss: '별빛심해',
  blue_cave: '푸른동굴',
  kelp_forest: '해초숲',
  sea_of_light: '빛의바다',
  mulseom_rider: '라이더'
};

const MAX_SERVER_ACT_STEPS = 6;

function isOwnSanctuarySpace(space, selfName = '') {
  const s = String(space || 'public').trim();
  if (s === 'my_sanctuary') return true;
  if (!s.startsWith('sanctuary:')) return false;
  const owner = s.slice(10).trim();
  const me = String(selfName || '').trim();
  if (!owner || !me) return true;
  if (owner === me) return true;
  const ownerBase = owner.replace(/\d+$/, '').trim();
  const meBase = me.replace(/\d+$/, '').trim();
  return Boolean(ownerBase && ownerBase === meBase);
}

function getServerSpaceLabel(space, selfName = '') {
  const s = String(space || 'public').trim();
  if (SERVER_SPACE_LABELS[s]) return SERVER_SPACE_LABELS[s];
  if (s.startsWith('sanctuary:')) {
    const owner = s.slice(10).trim();
    return isOwnSanctuarySpace(s, selfName) ? '내 섬' : (owner ? `이웃 섬(${owner})` : '이웃 섬');
  }
  if (s.startsWith('visit_')) return '이웃 섬';
  return '윤슬 해변';
}

function getServerSpaceShortTag(space, selfName = '') {
  const s = String(space || 'public').trim();
  if (SERVER_SPACE_SHORT_LABELS[s]) return SERVER_SPACE_SHORT_LABELS[s];
  if (s.startsWith('sanctuary:')) {
    return isOwnSanctuarySpace(s, selfName) ? '내섬' : '이웃섬';
  }
  if (s.startsWith('visit_')) return '이웃섬';
  return '메인해변';
}

function isServerSpaceStep(step) {
  if (!step) return false;
  if (step === '이웃섬') return true;
  return Object.values(SERVER_SPACE_SHORT_LABELS).includes(step);
}

function normalizeActionSpacePrefix(lastAction, space, selfName = '') {
  const text = sanitizeSessionLastAction(lastAction);
  if (!text) return '';
  const correctLabel = getServerSpaceLabel(space, selfName);
  const body = text.replace(/^\[[^\]]+\]\s*/, '').trim();
  return sanitizeSessionLastAction(body ? `[${correctLabel}] ${body}` : `[${correctLabel}]`);
}

function ensureSessionTrailState(session) {
  if (!session) return;
  if (!Array.isArray(session.actTrail)) {
    session.actTrail = [];
    session.actTrailTruncated = false;
  }
}

function pushServerActStep(session, stepLabel, { isFiller = false, isChat = false } = {}) {
  if (!session) return false;
  ensureSessionTrailState(session);
  const step = String(stepLabel || '').trim().slice(0, 24);
  if (!step) return false;
  const trail = session.actTrail;
  const last = trail.length > 0 ? trail[trail.length - 1] : '';

  if (isChat) {
    if (last === '채팅') {
      trail[trail.length - 1] = '채팅(2)';
      session.lastWalkWasFiller = false;
      return true;
    }
    const chatMatch = /^채팅\((\d+)\)$/.exec(last);
    if (chatMatch) {
      const nextCnt = Math.min(999, (Number(chatMatch[1]) || 1) + 1);
      trail[trail.length - 1] = `채팅(${nextCnt})`;
      session.lastWalkWasFiller = false;
      return true;
    }
  }

  if (step === '편지작성' && last === '편지창(미작성)') {
    trail[trail.length - 1] = '편지작성';
    session.lastWalkWasFiller = false;
    return true;
  }

  if (isFiller) {
    if (last === '풍경감상' && step === '산책') {
      trail[trail.length - 1] = '산책';
      session.lastWalkWasFiller = true;
      return true;
    }
    if (last && !isServerSpaceStep(last)) {
      return false;
    }
  } else if (step === '산책' && (last === '산책' || last === '풍경감상')) {
    trail[trail.length - 1] = '산책';
    session.lastWalkWasFiller = false;
    return last !== '산책';
  } else if (!isServerSpaceStep(step) && (last === '산책' || last === '풍경감상') && session.lastWalkWasFiller) {
    trail[trail.length - 1] = step;
    session.lastWalkWasFiller = false;
    return true;
  }

  if (last === step) return false;

  session.lastWalkWasFiller = Boolean(isFiller);
  trail.push(step);
  while (trail.length > MAX_SERVER_ACT_STEPS) {
    trail.shift();
    session.actTrailTruncated = true;
  }
  return true;
}

function formatServerActTrail(session, now = Date.now()) {
  if (!session) return '';
  ensureSessionTrailState(session);
  const trail = session.actTrail;
  const spaceShort = session.lastTrailSpace || getServerSpaceShortTag(session.space, session.name);
  const connectedAgo = now - (Number(session.connectedAt) || now);
  if (
    !session.actTrailTruncated &&
    !session.hasAnyMeaningfulActivity &&
    !session.sawMovingOnce &&
    (trail.length === 0 || (trail.length === 1 && isServerSpaceStep(trail[0])))
  ) {
    // 배포 직후 재시작 등으로 이력이 초기화된 장기 접속자(2분 초과)는 가짜 '이동 없음'으로 DB를 덮지 않음
    if (connectedAgo > 120000) return '';
    return `${trail[0] || spaceShort} → 이동 없음`;
  }
  if (trail.length === 0) {
    if (connectedAgo > 120000) return '';
    return `${spaceShort} → 이동 없음`;
  }
  const prefix = session.actTrailTruncated ? '… → ' : '';
  return sanitizeSessionActSummary(`${prefix}${trail.join(' → ')}`);
}

function parseLegacyModalAction(body) {
  const b = String(body || '').trim();
  if (!b) return null;
  if (b.includes('조개편지 읽는 중')) return { step: '편지열람', meaningful: '조개편지 열람' };
  if (b.includes('조개편지 작성 창')) return { step: '편지창(미작성)', meaningful: '편지창 열람(미작성)' };
  if (b.includes('캐릭터 코디')) return { step: '코디', meaningful: '캐릭터 코디' };
  if (b.includes('모찌 상점')) return { step: '모찌상점', meaningful: '모찌 상점 구경' };
  if (b.includes('사진 촬영')) return { step: '사진촬영', meaningful: '사진 촬영' };
  if (b.includes('모찌 O/X')) return { step: '모찌퀴즈', meaningful: '모찌 O/X 퀴즈' };
  if (b.includes('NPC 운세')) return { step: 'NPC대화', meaningful: 'NPC 대화' };
  if (b.includes('내 섬 꾸미기')) return { step: '섬꾸미기', meaningful: '내 섬 꾸미기' };
  if (b.includes('물고기 돌보기')) return { step: '내물고기', meaningful: '내 물고기 돌보기' };
  if (b.includes('바다 도감')) return { step: '도감', meaningful: '바다 도감 열람' };
  if (b.includes('방명록 열람')) return { step: '방명록', meaningful: '방명록 열람' };
  if (b.includes('프로필·로그인')) return { isUtilityModal: true, meaningful: '프로필·로그인 창' };
  if (
    b.includes('섬 지도') ||
    b.includes('소리 믹서') ||
    b.includes('(ASMR) 믹서') ||
    b.includes('출석 도장판') ||
    b.includes('바다 채널 선택') ||
    b.includes('문의·건의')
  ) {
    return { ignore: true };
  }
  return null;
}

function resolveIdleLastActionText(session, spaceLabel, now) {
  if (!session.hasAnyMeaningfulActivity && !session.sawMovingOnce && !session.lastMeaningfulAction) {
    if (now - (Number(session.connectedAt) || now) > 120000) {
      return '';
    }
    return sanitizeSessionLastAction(`[${spaceLabel}] 입장 직후 이동 없이 대기`);
  }
  if (session.lastMeaningfulAction) {
    const idleSec = session.idleStartAt ? Math.floor(Math.max(0, now - session.idleStartAt) / 1000) : 0;
    const suffix = idleSec < 60 ? '직후' : '후 대기 중';
    return sanitizeSessionLastAction(`[${spaceLabel}] ${session.lastMeaningfulAction} ${suffix}`);
  }
  return sanitizeSessionLastAction(`[${spaceLabel}] 머무르며 풍경·파도 감상 중`);
}

function applyClientActivityReport(session, msg, now = Date.now()) {
  if (!session || !msg || typeof msg !== 'object') return;
  ensureSessionTrailState(session);
  const space = String(session.space || 'public').trim();
  const selfName = String(session.name || '').trim();
  const spaceLabel = getServerSpaceLabel(space, selfName);
  const spaceShort = getServerSpaceShortTag(space, selfName);

  if (session.lastTrailSpace !== spaceShort) {
    session.lastTrailSpace = spaceShort;
    session.walkStartAt = 0;
    pushServerActStep(session, spaceShort);
  } else if (session.actTrail.length === 0) {
    pushServerActStep(session, spaceShort);
  }

  const hasLa = typeof msg.la === 'string' && msg.la.trim().length > 0;
  const hasAs = typeof msg.as === 'string' && msg.as.trim().length > 0;
  const isV2 = Number(msg.av) >= 2 || (hasAs && msg.as.includes('→'));

  if (isV2) {
    session.clientActVersion = 2;
    session.clientActActive = true;
    if (hasLa) {
      session.lastAction = normalizeActionSpacePrefix(msg.la, space, selfName);
      const body = sanitizeSessionLastAction(msg.la).replace(/^\[[^\]]+\]\s*/, '').trim();
      const isIdleEntrance = body.includes('입장 직후 이동 없이 대기');
      const isIdleGeneric = body.includes('풍경·파도 감상 중');
      const isWalkBody = body.includes('산책') || body.includes('둘러보는 중');
      const isModalOpenBody = /(?:읽는 중|열람 중|코디\(옷장\) 중|퀴즈 중|대화 중|꾸미기 중|돌보기·꾸미기 중|촬영·저장 중|구경 중|설정 중|확인 중|작성 중)$/.test(body);
      session.clientModalAt = isModalOpenBody ? now : 0;

      if (!isIdleEntrance && !isIdleGeneric) {
        let stripped = body.replace(/\s*(?:직후|후 대기 중)$/, '').trim();

        if (isWalkBody) {
          session.sawMovingOnce = true;
          session.hasAnyMeaningfulActivity = true;
          session.idleStartAt = 0;
          if (!session.lastMeaningfulAction || session.lastMeaningfulAction === '풍경·파도 감상' || now - (session.lastCoreActionAt || 0) >= 10000) {
            session.lastMeaningfulAction = spaceShort === '내섬' ? '내 섬 산책' : '해변 산책';
            session.lastMeaningfulAt = now;
          }
        } else if (stripped) {
          session.hasAnyMeaningfulActivity = true;
          if (!body.includes('직후') && !body.includes('대기 중')) {
            session.idleStartAt = 0;
            if (!body.includes('프로필·로그인') && stripped !== '풍경·파도 감상') {
              session.lastCoreActionAt = now;
            }
          }
          session.lastMeaningfulAction = stripped.slice(0, 32);
          session.lastMeaningfulAt = now;
        }
      }
    }
    if (hasAs) {
      session.activitySummary = sanitizeSessionActSummary(msg.as);
      const tokens = msg.as
        .split('→')
        .map(s => s.trim())
        .filter(Boolean);
      const hadEllipsis = tokens[0] === '…';
      const cleaned = (hadEllipsis ? tokens.slice(1) : tokens).filter(t => t !== '이동 없음');
      if (cleaned.length > 0) {
        session.actTrail = cleaned.slice(-MAX_SERVER_ACT_STEPS);
        session.actTrailTruncated = hadEllipsis || tokens.length - (hadEllipsis ? 1 : 0) > MAX_SERVER_ACT_STEPS;
        if (cleaned[cleaned.length - 1] === '풍경감상') {
          session.lastWalkWasFiller = true;
        }
        if (cleaned.length >= 2 || !isServerSpaceStep(cleaned[0])) {
          session.hasAnyMeaningfulActivity = true;
        }
      }
    }
    return;
  }

  // 구버전(v1) 클라이언트 하위 호환: 구식 고정 나열(·) 대신 서버 시간순 타임라인으로 정제
  session.clientActVersion = 1;
  if (hasLa) {
    const body = sanitizeSessionLastAction(msg.la).replace(/^\[[^\]]+\]\s*/, '').trim();
    const modalInfo = parseLegacyModalAction(body);
    if (modalInfo) {
      if (modalInfo.ignore) {
        // 부수 유틸 창(지도/ASMR/출석/채널/문의)은 노이즈이므로 저장하지 않고 무시
      } else {
        session.idleStartAt = 0;
        session.walkStartAt = 0;
        if (modalInfo.isUtilityModal) {
          session.clientModalAt = now;
          if (modalInfo.meaningful) {
            session.lastMeaningfulAction = modalInfo.meaningful;
            session.lastMeaningfulAt = now;
          }
          session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] ${body}`);
        } else {
          session.hasAnyMeaningfulActivity = true;
          session.clientModalAt = now;
          session.lastCoreActionAt = now;
          session.lastMeaningfulAction = modalInfo.meaningful;
          session.lastMeaningfulAt = now;
          pushServerActStep(session, modalInfo.step);
          session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] ${body}`);
        }
      }
    } else if (body.includes('풍경·파도 감상 중')) {
      session.clientModalAt = 0;
      session.walkStartAt = 0;
      session.idleStartAt = session.idleStartAt || now;
      session.lastAction = resolveIdleLastActionText(session, spaceLabel, now);
    } else if (body.includes('입장 직후 이동 없이 대기')) {
      session.clientModalAt = 0;
      session.idleStartAt = session.idleStartAt || now;
      session.lastAction = resolveIdleLastActionText(session, spaceLabel, now);
    } else if (body) {
      session.clientModalAt = 0;
      session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] ${body}`);
      if (!body.includes('산책') && !body.includes('둘러보는 중')) {
        session.hasAnyMeaningfulActivity = true;
        session.lastCoreActionAt = now;
        session.lastMeaningfulAction = body.slice(0, 32);
        session.lastMeaningfulAt = now;
      }
    }
  }
  session.activitySummary = formatServerActTrail(session, now);
}

function updateSessionActivityFallback(session, eventType, detail = '') {
  if (!session) return;
  const now = Date.now();
  ensureSessionTrailState(session);

  const pose = session.pose || {};
  const space = String(session.space || 'public').trim();
  const selfName = String(session.name || '').trim();
  const spaceLabel = getServerSpaceLabel(space, selfName);
  const spaceShort = getServerSpaceShortTag(space, selfName);

  if (session.lastTrailSpace !== spaceShort) {
    session.lastTrailSpace = spaceShort;
    session.walkStartAt = 0;
    pushServerActStep(session, spaceShort);
  } else if (session.actTrail.length === 0) {
    pushServerActStep(session, spaceShort);
  }

  let explicitState = '';
  let explicitMeaningful = '';
  let explicitStep = '';
  let isChatStep = false;

  if (eventType === 'chat') {
    explicitState = '말풍선 채팅 대화';
    explicitMeaningful = '채팅 대화';
    explicitStep = '채팅';
    isChatStep = true;
  } else if (eventType === 'emote') {
    explicitState = '인사·감정표현';
    explicitMeaningful = '인사·감정표현';
    explicitStep = '감정표현';
  } else if (eventType === 'act') {
    const actId = String(detail || '');
    if (actId.startsWith('cf_marsh_') || actId.startsWith('cf_roast_') || actId === 'cf_jackpot') {
      explicitState = '모닥불 마시멜로 굽기';
      explicitMeaningful = '모닥불 마시멜로 굽기';
      explicitStep = '마시멜로';
    } else if (actId === 'cf_jelly_jackpot' || actId.startsWith('jelly_jump_')) {
      explicitState = '해파리 트램펄린 점프';
      explicitMeaningful = '해파리 트램펄린 점프';
      explicitStep = '해파리점프';
    } else if (actId.startsWith('mochi_quiz_')) {
      explicitState = '모찌 바다 O/X 퀴즈';
      explicitMeaningful = '모찌 바다 O/X 퀴즈';
      explicitStep = '모찌퀴즈';
    } else if (actId && actId !== 'jump') {
      explicitState = '바다생물 교감·쓰다듬기';
      explicitMeaningful = '바다생물 교감·쓰다듬기';
      explicitStep = '생물교감';
    }
  } else if (eventType === 'letterWrite') {
    explicitState = '조개편지 작성 완료';
    explicitMeaningful = '조개편지 작성';
    explicitStep = '편지작성';
  } else if (eventType === 'shellDrop') {
    explicitState = '해변 조개 놓기';
    explicitMeaningful = '해변 조개 놓기';
    explicitStep = '해변조개';
  } else if (eventType === 'letterLike') {
    explicitState = '조개편지 공감(하트)';
    explicitMeaningful = '조개편지 공감';
    explicitStep = '편지공감';
  } else if (eventType === 'decor') {
    explicitState = '내 섬 꾸미기';
    explicitMeaningful = '내 섬 꾸미기';
    explicitStep = '섬꾸미기';
  } else if (eventType === 'cheer') {
    explicitState = '이웃 섬 방명록 작성';
    explicitMeaningful = '이웃 섬 방명록 작성';
    explicitStep = '방명록';
  } else if (eventType === 'statue') {
    explicitState = '물섬 동상 하트 누르기';
    explicitMeaningful = '물섬 동상 공감';
    explicitStep = '동상공감';
  } else if (eventType === 'myFish') {
    explicitState = '나만의 물고기 돌보기';
    explicitMeaningful = '내 물고기 돌보기';
    explicitStep = '내물고기';
  } else if (eventType === 'friend') {
    explicitState = '친구 신청·교류';
    explicitMeaningful = '친구 신청·교류';
    explicitStep = '친구교류';
  }

  if (explicitState) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = explicitMeaningful || explicitState;
    session.lastMeaningfulAt = now;
    if (explicitStep) {
      pushServerActStep(session, explicitStep, { isChat: isChatStep });
    }
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] ${explicitState}`);
    session.activitySummary = formatServerActTrail(session);
    return;
  }

  if (pose.sw && Number(pose.sm) === 2) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = '바다생물 유영';
    session.lastMeaningfulAt = now;
    pushServerActStep(session, '생물유영');
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] 바다생물과 함께 유영 중`);
  } else if (pose.uw) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = '바다수영';
    session.lastMeaningfulAt = now;
    pushServerActStep(session, '바다수영');
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] 바닷속 잠수 수영 중`);
  } else if (pose.sf) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = '바다수영';
    session.lastMeaningfulAt = now;
    pushServerActStep(session, '바다수영');
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] 수면 위 헤엄치는 중`);
  } else if (pose.ot || pose.tw) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = 'ASMR 누워 휴식';
    session.lastMeaningfulAt = now;
    pushServerActStep(session, '휴식·ASMR');
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] 누워서 파도소리(ASMR) 휴식 중`);
  } else if (pose.rs) {
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.walkStartAt = 0;
    session.lastCoreActionAt = now;
    session.clientModalAt = 0;
    session.lastMeaningfulAction = '앉아서 휴식';
    session.lastMeaningfulAt = now;
    pushServerActStep(session, '휴식·ASMR');
    session.lastAction = sanitizeSessionLastAction(`[${spaceLabel}] 모닥불·의자에 앉아 쉬는 중`);
  } else if (pose.mv) {
    session.sawMovingOnce = true;
    session.hasAnyMeaningfulActivity = true;
    session.idleStartAt = 0;
    session.clientModalAt = 0;
    if (!session.walkStartAt) session.walkStartAt = now;
    const walkDurMs = now - session.walkStartAt;
    if (walkDurMs >= 4000) {
      pushServerActStep(session, '산책', { isFiller: walkDurMs < 20000 });
    }
    if (!session.lastMeaningfulAction || now - (session.lastCoreActionAt || 0) >= 10000) {
      session.lastMeaningfulAction = spaceShort === '내섬' ? '내 섬 산책' : '해변 산책';
      session.lastMeaningfulAt = now;
    }
    session.lastAction = sanitizeSessionLastAction(
      `[${spaceLabel}] ${spaceShort === '내섬' ? '내 섬 둘러보는 중' : '해변 산책·이동 중'}`
    );
  } else if (eventType === 'pose') {
    session.walkStartAt = 0;
    const modalRecentlyActive = Boolean(session.clientModalAt && now - session.clientModalAt <= 20000);
    if (modalRecentlyActive && session.lastAction) {
      session.lastAction = normalizeActionSpacePrefix(session.lastAction, space, selfName);
    } else {
      session.idleStartAt = session.idleStartAt || now;
      session.lastAction = resolveIdleLastActionText(session, spaceLabel, now);
    }
  } else if (!session.lastAction) {
    session.lastAction = resolveIdleLastActionText(session, spaceLabel, now);
  }

  session.activitySummary = formatServerActTrail(session, now);
}

const VALID_FISH_ACCESSORIES = new Set([
  'none', 'ribbon', 'flower_crown', 'duck_buddy', 'octopus_buddy', 'sunglasses', 'sailor_hat', 'pirate_hat', 'crown', 'otter_buddy', 'pearl_necklace',
  'captain_hat', 'wing_jewel', 'moon_cap', 'angel_halo', 'coral_island'
]);
const VALID_FISH_AURAS = new Set([
  'none', 'bubble', 'stardust', 'electric', 'heart',
  'abyss_storm', 'aurora_wings', 'sun_prism', 'candy_pop', 'emerald_bloom'
]);

function sanitizeCustomFishCfg(cf) {
  if (!cf || typeof cf !== 'object') return null;
  const rawSp = String(cf.species || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  if (!rawSp) return null;
  const species = rawSp === 'seadragon' ? 'turtle' : (rawSp === 'sunfish' ? 'seal' : rawSp);
  const rawName = String(cf.name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim()
    .replace(/아기\s*개복치|아기개복치/g, '아기물범')
    .replace(/개복치/g, '물범');
  const slicedName = Array.from(rawName).slice(0, 6).join('');
  const cleanName = (slicedName && filterName(slicedName, '바다친구', 6)) || '바다친구';
  const rawAcc = String(cf.accessory || 'none').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const rawAura = String(cf.aura || 'none').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return {
    id: String(cf.id || 'cf_1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
    species,
    name: cleanName,
    bodyColor: String(cf.bodyColor || '#74c0fc').replace(/[^#a-zA-Z0-9]/g, '').slice(0, 16),
    finColor: String(cf.finColor || '#a5d8ff').replace(/[^#a-zA-Z0-9]/g, '').slice(0, 16),
    eyeStyle: String(cf.eyeStyle || 'sparkle').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
    pattern: String(cf.pattern || 'solid').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
    finShape: String(cf.finShape || 'standard').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
    accessory: VALID_FISH_ACCESSORIES.has(rawAcc) ? rawAcc : 'none',
    aura: VALID_FISH_AURAS.has(rawAura) ? rawAura : 'none',
    personality: (cf.personality === 'shy' || cf.personality === 'playful' || cf.personality === 'chill' || cf.personality === 'curious') ? cf.personality : '',
    mode: cf.mode === 'free' ? 'free' : 'buddy',
    likes: Math.max(0, Math.min(999999, Math.floor(Number(cf.likes) || 0))),
    stage: cf.stage === 'baby' ? 'baby' : cf.stage === 'youth' ? 'youth' : 'adult'
  };
}

function sanitizeCfg(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of CFG_KEYS) {
    if (typeof raw[k] === 'string') {
      const maxLen = k === 'bookTitle' ? 64 : 32;
      const v = raw[k].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
      if (v || k === 'buddySpeciesId' || k === 'bookTitle') out[k] = v;
    }
  }
  if (raw.customFish && typeof raw.customFish === 'object') {
    const cf = sanitizeCustomFishCfg(raw.customFish);
    out.customFish = cf || null;
  } else {
    out.customFish = null;
  }
  return out;
}

function sanitizeSpace(raw, fallbackOwnerName = '') {
  const s = String(raw || 'public').trim();
  if (s === 'my_sanctuary' && fallbackOwnerName) {
    return `sanctuary:${sanitizeName(fallbackOwnerName)}`;
  }
  if (VALID_SPACES.has(s)) return s;
  if (s.startsWith('sanctuary:')) {
    const ownerPart = sanitizeName(s.slice(10));
    if (ownerPart) return `sanctuary:${ownerPart}`;
  }
  return 'public';
}

function isSameNetSpace(spaceA, nameA, spaceB, nameB) {
  const sa = String(spaceA || 'public');
  const sb = String(spaceB || 'public');
  if (sa === sb) return true;
  const isSanctA = sa === 'my_sanctuary' || sa.startsWith('sanctuary:');
  const isSanctB = sb === 'my_sanctuary' || sb.startsWith('sanctuary:');
  if (isSanctA && isSanctB) {
    const ownerA = (sa === 'my_sanctuary' ? String(nameA || '') : sa.slice(10)).trim();
    const ownerB = (sb === 'my_sanctuary' ? String(nameB || '') : sb.slice(10)).trim();
    if (!ownerA || !ownerB) return false;
    if (ownerA === ownerB) return true;
    const baseA = ownerA.replace(/\d+$/, '').trim();
    const baseB = ownerB.replace(/\d+$/, '').trim();
    if (baseA && baseA === baseB) return true;
  }
  return false;
}

function sanitizePose(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const st = String(p.st || 'breaststroke');
  const sw = typeof p.sw === 'string' ? p.sw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const sm = sw ? (Number(p.sm) === 2 ? 2 : 1) : 0;
  return {
    x: clampNum(p.x, -450, 450, 0),
    y: clampNum(p.y, -120, 80, 0.3),
    z: clampNum(p.z, -450, 450, 12),
    r: normalizeAngleRad(p.r, 0),
    mv: p.mv ? 1 : 0,
    uw: p.uw ? 1 : 0,
    sf: p.sf ? 1 : 0,
    rs: p.rs ? 1 : 0,
    tw: p.tw ? 1 : 0,
    ot: p.ot ? 1 : 0,
    tf: (Number(p.tf) === 1 || Number(p.tf) === 2) ? Number(p.tf) : 0,
    gw: p.gw ? 1 : 0,
    sp: clampNum(p.sp, 0, 1.5, 0),
    st: VALID_SWIM_STYLES.has(st) ? st : 'breaststroke',
    // 함께 유영·동행 중인 바다 생물 종류(id) 및 실시간 물고기 좌표
    sw,
    sm,
    fx: sw ? clampNum(p.fx, -450, 450, 0) : 0,
    fy: sw ? clampNum(p.fy, -120, 80, -1.5) : 0,
    fz: sw ? clampNum(p.fz, -450, 450, 0) : 0,
    fr: sw ? normalizeAngleRad(p.fr, 0) : 0,
    lt: Math.max(0, Math.min(31, Math.floor(Number(p.lt) || 0)))
  };
}

function publicPeerView(session) {
  return {
    id: session.id,
    name: session.name,
    ownerId: session.memberUid ? `uid_${session.memberUid}` : '',
    cfg: session.cfg,
    space: session.space,
    m: session.member ? 1 : 0,
    pose: session.pose
  };
}

function isShellOwnedBySession(sh, session) {
  if (!sh || !session) return false;
  const shUid = String(sh.authorUid || '').trim();
  const sessUid = String(session.memberUid || '').trim();
  if (shUid) {
    return Boolean(sessUid && shUid === sessUid);
  }
  if (sessUid) return false;
  const shAnon = String(sh.authorAnonId || '').trim();
  const sessAnon = String(session.anonymousId || '').trim();
  if (shAnon) {
    return Boolean(sessAnon && shAnon === sessAnon);
  }
  const requesterKey = session.visitToken || session.id || '';
  return Boolean(sh.authorKey && requesterKey && String(sh.authorKey) === String(requesterKey));
}

function buildShellViewerKeys(session) {
  if (!session) return [];
  if (session.memberUid) {
    return [`uid_${session.memberUid}`];
  }
  return [
    session.anonymousId ? `anon_${session.anonymousId}` : '',
    session.visitToken || '',
    session.id || ''
  ].filter(Boolean);
}

function publicShellView(sh, viewerKeys = [], ownerSession = null) {
  const createdAt = Number(sh.createdAt) || Date.now();
  const likesArr = Array.isArray(sh.likes) ? sh.likes : [];
  const likes = Number.isFinite(Number(sh.likeCount))
    ? Math.max(0, Math.floor(Number(sh.likeCount)))
    : (Array.isArray(sh.likes) ? likesArr.length : Math.max(0, Math.floor(Number(sh.likes) || 0)));
  const likedByMe = Array.isArray(viewerKeys) && viewerKeys.length > 0
    ? viewerKeys.some(k => k && likesArr.includes(k))
    : false;
  const humanReplyCount = Math.max(0, Math.floor(Number(sh.humanReplyCount) || 0));
  const publicReplyCount = Math.max(0, Math.floor(Number(sh.publicReplyCount) || 0));
  const hasThankedReply = Boolean(sh.hasThankedReply);
  const pearlStage = Number.isFinite(Number(sh.pearlStage))
    ? Math.max(0, Math.min(2, Math.floor(Number(sh.pearlStage))))
    : computePearlStageFromCounts(likes, humanReplyCount, hasThankedReply);
  return {
    id: sh.id,
    kindIndex: Number(sh.kindIndex) || 0,
    x: Number(sh.x) || 0,
    z: Number(sh.z) || 0,
    rotY: Number(sh.rotY) || 0,
    message: sh.message ? String(sh.message) : '',
    topic: sh.topic ? String(sh.topic) : '',
    author: sh.author ? String(sh.author) : '',
    likes,
    likedByMe,
    humanReplyCount,
    publicReplyCount,
    hasThankedReply,
    pearlStage,
    isMine: isShellOwnedBySession(sh, ownerSession),
    createdAt,
    expiresAt: createdAt + SHELL_TTL_MS
  };
}

function adminShellView(sh, now = Date.now()) {
  const createdAt = Number(sh.createdAt) || now;
  const reports = Array.isArray(sh.reports) ? sh.reports : [];
  const likes = Array.isArray(sh.likes) ? sh.likes.length : Math.max(0, Math.floor(Number(sh.likeCount) || 0));
  return {
    id: sh.id,
    message: sh.message ? String(sh.message) : '',
    author: sh.author ? String(sh.author) : '익명',
    authorKey: sh.authorKey ? String(sh.authorKey) : '',
    authorUid: sh.authorUid ? String(sh.authorUid) : '',
    authorAnonId: sh.authorAnonId ? String(sh.authorAnonId) : '',
    authorIp: sh.authorIp ? String(sh.authorIp) : '',
    likes,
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
  { id: 'island-2', num: 2, name: '채널 2 · 산호 여울', desc: '형형색색 산호와 물고기가 모이는 여울' }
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
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Anonymous-Id',
    Vary: 'Origin'
  };
}

export class MulseomRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this._todayStats = null;
    this._roomShells = null;
    this._deletedShellIds = null;
    this._statueLikes = null;
    this._lanternState = null;
    this._lanternStateLoaded = false;
    this._backfilledShellArchive = false;
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async _ensureLanternStateLoaded(now = Date.now()) {
    if (!this._lanternStateLoaded) {
      this._lanternStateLoaded = true;
      try {
        const saved = await this.ctx.storage.get('lantern_state');
        if (saved && typeof saved === 'object') {
          this._lanternState = {
            count: Math.max(0, Math.min(4, Math.floor(Number(saved.count) || 0))),
            goal: 5,
            festivalEndsAt: Number(saved.festivalEndsAt) || 0,
            festivalSeq: Math.max(0, Math.floor(Number(saved.festivalSeq) || 0))
          };
        }
      } catch (e) {
        this._lanternState = null;
      }
    }
    if (!this._lanternState) {
      this._lanternState = { count: 0, goal: 5, festivalEndsAt: 0, festivalSeq: 0 };
    }
    if (this._lanternState.festivalEndsAt > 0 && this._lanternState.festivalEndsAt <= now) {
      this._lanternState.festivalEndsAt = 0;
    }
    return {
      count: this._lanternState.festivalEndsAt > now ? 0 : Math.max(0, Math.min(4, this._lanternState.count)),
      goal: 5,
      festivalEndsAt: this._lanternState.festivalEndsAt > now ? this._lanternState.festivalEndsAt : 0,
      festivalSeq: this._lanternState.festivalSeq
    };
  }

  async _recordLanternLaunch(now = Date.now()) {
    await this._ensureLanternStateLoaded(now);
    const st = this._lanternState;
    const isFestivalActive = st.festivalEndsAt > now;
    let festivalTriggered = false;
    if (!isFestivalActive) {
      st.count = Math.max(0, Math.floor(Number(st.count) || 0)) + 1;
      if (st.count >= 5) {
        st.count = 0;
        st.festivalSeq = Math.max(0, Math.floor(Number(st.festivalSeq) || 0)) + 1;
        st.festivalEndsAt = now + 45000;
        festivalTriggered = true;
      }
    }
    try {
      await this.ctx.storage.put('lantern_state', st);
    } catch (e) {}
    return {
      state: {
        count: st.festivalEndsAt > now ? 0 : st.count,
        goal: 5,
        festivalEndsAt: st.festivalEndsAt > now ? st.festivalEndsAt : 0,
        festivalSeq: st.festivalSeq
      },
      festivalTriggered
    };
  }

  async _loadStatueLikes(forceRefresh = false) {
    if (!forceRefresh && typeof this._statueLikes === 'number' && Number.isFinite(this._statueLikes)) {
      return Math.max(0, Math.floor(this._statueLikes));
    }
    let best = typeof this._statueLikes === 'number' && Number.isFinite(this._statueLikes)
      ? Math.max(0, Math.floor(this._statueLikes))
      : 0;
    const tasks = [
      this.ctx.storage.get('statue_likes').catch(() => null)
    ];
    if (this.env && this.env.DB) {
      tasks.push(
        this.env.DB.prepare(
          `SELECT value FROM global_config WHERE key = 'mulseom_statue_likes' LIMIT 1`
        ).first().catch(() => null),
        this.env.DB.prepare(
          `SELECT value FROM app_meta WHERE key = 'mulseom_statue_likes' LIMIT 1`
        ).first().catch(() => null)
      );
    }
    const [doVal, row1, row2] = await Promise.all(tasks);
    if (Number.isFinite(Number(doVal))) {
      best = Math.max(best, Math.max(0, Math.floor(Number(doVal))));
    }
    if (row1 && Number.isFinite(Number(row1.value))) {
      best = Math.max(best, Math.max(0, Math.floor(Number(row1.value))));
    }
    if (row2 && Number.isFinite(Number(row2.value))) {
      best = Math.max(best, Math.max(0, Math.floor(Number(row2.value))));
    }
    this._statueLikes = best;
    return best;
  }

  async _saveStatueLikes(nextLikes, syncOtherChannels = true, currentRoom = '') {
    const cur = await this._loadStatueLikes();
    const finalLikes = Math.max(0, cur, Math.min(9999999, Math.floor(Number(nextLikes) || 0)));
    this._statueLikes = finalLikes;
    const now = Date.now();
    try {
      await this.ctx.storage.put('statue_likes', finalLikes);
    } catch (e) {}
    if (this.env && this.env.DB) {
      const valStr = String(finalLikes);
      try {
        await this.env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT,
            updated_at INTEGER
          )`
        ).run().catch(() => {});
        await this.env.DB.prepare(
          `INSERT INTO app_meta (key, value, updated_at)
           VALUES ('mulseom_statue_likes', ?1, ?2)
           ON CONFLICT(key) DO UPDATE SET
             value = CASE
               WHEN CAST(excluded.value AS INTEGER) > CAST(COALESCE(app_meta.value, '0') AS INTEGER)
               THEN excluded.value
               ELSE app_meta.value
             END,
             updated_at = excluded.updated_at`
        ).bind(valStr, now).run().catch(() => {});
      } catch (e) {}
      try {
        await this.env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS global_config (
            key TEXT PRIMARY KEY,
            value TEXT,
            updated_at INTEGER
          )`
        ).run().catch(() => {});
        await this.env.DB.prepare(
          `INSERT INTO global_config (key, value, updated_at)
           VALUES ('mulseom_statue_likes', ?1, ?2)
           ON CONFLICT(key) DO UPDATE SET
             value = CASE
               WHEN CAST(excluded.value AS INTEGER) > CAST(COALESCE(global_config.value, '0') AS INTEGER)
               THEN excluded.value
               ELSE global_config.value
             END,
             updated_at = excluded.updated_at`
        ).bind(valStr, now).run().catch(() => {});
      } catch (e) {}
    }
    if (syncOtherChannels && this.env && this.env.ROOMS) {
      for (const ch of CHANNEL_DEFS) {
        if (!ch || !ch.id || ch.id === currentRoom) continue;
        try {
          const id = this.env.ROOMS.idFromName(ch.id);
          const stub = this.env.ROOMS.get(id);
          stub.fetch('https://internal/internal/sync-statue-likes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ likes: finalLikes })
          }).catch(() => {});
        } catch (e) {}
      }
    }
    return finalLikes;
  }

  async _loadDeletedShellIds() {
    if (!(this._deletedShellIds instanceof Set)) {
      try {
        const stored = await this.ctx.storage.get('deleted_shell_ids');
        this._deletedShellIds = new Set(Array.isArray(stored) ? stored.slice(-300) : []);
      } catch (e) {
        this._deletedShellIds = new Set();
      }
    }
    return this._deletedShellIds;
  }

  async _markShellIdDeleted(id) {
    if (!id) return;
    const set = await this._loadDeletedShellIds();
    set.add(String(id));
    const arr = Array.from(set).slice(-300);
    this._deletedShellIds = new Set(arr);
    try {
      await this.ctx.storage.put('deleted_shell_ids', arr);
    } catch (e) {}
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
    // 생성 후 24시간(SHELL_TTL_MS)이 지난 조개편지 및 메시지 없는 일반 장식 조개는 서버에서 정리
    this._roomShells = this._roomShells.filter(sh => {
      if (!sh || typeof sh.id !== 'string') return false;
      if (!sh.message || !String(sh.message).trim()) return false;
      const createdAt = Number(sh.createdAt) || now;
      return now - createdAt < SHELL_TTL_MS;
    });
    if (this._roomShells.length !== beforeLen) {
      const saveTask = this.ctx.storage.put('beach_shells', this._roomShells).catch(() => {});
      if (this.ctx && typeof this.ctx.waitUntil === 'function') {
        this.ctx.waitUntil(saveTask);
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
    const roomName = String((body && body.room) || 'island-1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'island-1';
    const targetId = String((body && body.id) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);

    if (!this._backfilledShellArchive && action === 'list') {
      this._backfilledShellArchive = true;
      const liveMsgShells = shells.filter(s => s && s.message);
      if (liveMsgShells.length > 0) {
        await Promise.all(
          liveMsgShells.map(sh => upsertShellLetterArchiveInDb(this.env, sh, roomName).catch(() => false))
        );
      }
    }

    if (action === 'hide' && targetId) {
      const target = shells.find(s => s && s.id === targetId);
      if (target && !target.hidden) {
        target.hidden = true;
        await this._saveRoomShells();
        await upsertShellLetterArchiveInDb(this.env, target, roomName).catch(() => false);
        this._broadcast({ t: 'shell_hide', id: targetId });
      }
    } else if (action === 'unhide' && targetId) {
      const target = shells.find(s => s && s.id === targetId);
      if (target && target.hidden) {
        target.hidden = false;
        await this._saveRoomShells();
        await upsertShellLetterArchiveInDb(this.env, target, roomName).catch(() => false);
        this._broadcast({ t: 'shell_drop', shell: publicShellView(target) });
      }
    } else if (action === 'delete' && targetId) {
      const idx = shells.findIndex(s => s && s.id === targetId);
      if (idx >= 0) {
        shells.splice(idx, 1);
        await this._saveRoomShells();
      }
      await deleteShellLetterArchiveInDb(this.env, targetId, false);
      await this._markShellIdDeleted(targetId);
      this._broadcast({ t: 'shell_pickup', id: targetId });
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
          await this._markShellIdDeleted(id);
          this._broadcast({ t: 'shell_pickup', id });
        }
      }
      await deleteShellLetterArchiveInDb(this.env, '', true);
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
    } else if (action === 'kick') {
      const kickName = String((body && body.name) || '').trim();
      const kickId = String((body && body.id) || '').trim();
      const kickToken = String((body && body.visitToken) || '').trim();
      const kickUid = String((body && body.userId) || '').trim();
      const kickAnon = String((body && body.anonymousId) || '').trim();
      const kickIp = String((body && body.ipKey) || '').trim();
      const isBanKick = Boolean(body && body.isBan);
      for (const peerWs of this.ctx.getWebSockets()) {
        try {
          const peerSess = peerWs.deserializeAttachment();
          if (!peerSess) continue;
          const matchName = Boolean(kickName && String(peerSess.name || '').trim() === kickName);
          const matchId = Boolean(kickId && peerSess.id === kickId);
          const matchToken = Boolean(
            kickToken && peerSess.visitToken && String(peerSess.visitToken).startsWith(kickToken)
          );
          const matchUid = Boolean(kickUid && peerSess.memberUid && peerSess.memberUid === kickUid);
          const matchAnon = Boolean(kickAnon && peerSess.anonymousId && peerSess.anonymousId === kickAnon);
          const matchIp = Boolean(kickIp && kickIp !== 'unknown' && peerSess.ipKey && peerSess.ipKey === kickIp);
          if (matchName || matchId || matchToken || matchUid || matchAnon || matchIp) {
            this._safeSend(
              peerWs,
              JSON.stringify({
                t: isBanKick ? 'banned' : 'kicked',
                code: isBanKick ? 'banned' : 'kicked',
                msg: isBanKick
                  ? '운영 정책 위반으로 물섬 이용이 영구 제한되었습니다.'
                  : '운영자에 의해 강제 퇴장되었습니다.'
              })
            );
            this._evictGhostSocket(peerWs, peerSess, null, 4003, isBanKick ? 'banned' : 'kicked');
          }
        } catch (e) {}
      }
    }

    const summary = this._buildAdminSummary(shells, now);
    const joinedSessions = this._getJoinedSessions();
    const joinedNow = joinedSessions.length;
    const onlineTokens = [];
    const onlinePeers = [];
    for (const { ws: peerWs, session: peerSess } of joinedSessions) {
      if (peerSess && (peerSess.visitToken || peerSess.id)) {
        const canonicalKey = buildCanonicalVisitorKey(
          peerSess.memberUid || '',
          peerSess.anonymousId || '',
          peerSess.visitToken || peerSess.id
        );
        onlineTokens.push(String(peerSess.visitToken || peerSess.id));
        if (canonicalKey) onlineTokens.push(canonicalKey);
      }
      if (peerSess) {
        onlinePeers.push({
          id: peerSess.id,
          name: peerSess.name,
          space: peerSess.space,
          visitToken: String(peerSess.visitToken || '').slice(0, 8),
          visitTokenFull: String(peerSess.visitToken || ''),
          userId: String(peerSess.memberUid || ''),
          anonymousId: String(peerSess.anonymousId || ''),
          ipKey: String(peerSess.ipKey || ''),
          lastChatText: String(peerSess.lastChatText || ''),
          lastAction: normalizeActionSpacePrefix(peerSess.lastAction || '', peerSess.space, peerSess.name),
          activitySummary: String(peerSess.activitySummary || ''),
          deviceEnv: String(peerSess.deviceEnv || ''),
          loadMs: Number(peerSess.loadMs) || 0,
          member: Boolean(peerSess.member)
        });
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
      onlinePeers,
      shells: summary.letters,
      letters: summary.letters,
      ornamentCount: summary.ornamentCount
    });
  }

  async _commitPendingFgStay(ws, session, now = Date.now(), allowZeroSec = false) {
    if (!session) return;
    const pendingSec = Math.max(0, Math.min(3600, Math.round(Number(session.pendingFgSec) || 0)));
    const hasAction = Boolean(session.lastAction || session.activitySummary);
    const actionSig = hasAction ? `${session.lastAction || ''}|${session.activitySummary || ''}` : '';
    const actionChanged = Boolean(allowZeroSec && actionSig && actionSig !== (session.lastCommittedActionSig || ''));
    if (pendingSec <= 0 && !actionChanged) return;

    session.pendingFgSec = 0;
    session.lastFgDbCommitAt = now;
    session.lastStayFlushedAt = now;
    if (actionSig) session.lastCommittedActionSig = actionSig;
    if (ws) {
      try {
        ws.serializeAttachment(session);
      } catch (e) {}
    }

    const canonicalKey = buildCanonicalVisitorKey(
      session.memberUid || '',
      session.anonymousId || '',
      session.visitToken || session.id
    );
    await addDailyStayInDb(
      this.env,
      getKstDateKey(),
      canonicalKey,
      pendingSec,
      {
        nowMs: now,
        room: session.room || 'island-1',
        nickname: session.name || '',
        isMember: Boolean(session.member),
        memberUid: session.memberUid || '',
        anonymousId: session.anonymousId || '',
        isAdmin: Boolean(session.isAdmin),
        lastAction: normalizeActionSpacePrefix(session.lastAction || '', session.space, session.name),
        activitySummary: session.activitySummary || '',
        deviceEnv: session.deviceEnv || '',
        loadMs: Number(session.loadMs) || 0
      }
    );
  }

  async _flushSessionStay(ws, session, now = Date.now(), force = false) {
    if (!session || !session.joined) return;
    // 4단계(v2_fg) 클라이언트는 브라우저 전면(visible) 활성화 시간만 stay_hb 패킷으로 정확히 보고하므로,
    // 버퍼링된 pendingFgSec만 조건 충족(force 또는 60초 누적) 시 DB에 커밋하고 단순 연결 유지 시간은 합산하지 않습니다.
    if (session.stayMode === 'v2_fg') {
      if (force || (Number(session.pendingFgSec) || 0) >= 60) {
        await this._commitPendingFgStay(ws, session, now, Boolean(force));
      }
      return;
    }
    const lastFlush = Number(session.lastStayFlushedAt) || Number(session.connectedAt) || now;
    const lastActive = Math.max(
      Number(session.lastPoseAt) || 0,
      Number(session.lastProfileAt) || 0,
      Number(session.lastChatAt) || 0,
      Number(session.connectedAt) || now
    );
    // 장시간 방치 후 탭을 닫거나 새로고침할 때 방치 시간이 활동 시각으로 덮어써지지 않도록 보정
    const effectiveNow = force && now - lastActive > 120000
      ? Math.max(lastFlush, lastActive + 60000)
      : now;
    const elapsedMs = Math.max(0, effectiveNow - lastFlush);
    if (!force && elapsedMs < 25000) return;
    const deltaSec = Math.max(0, Math.min(600, Math.round(elapsedMs / 1000)));
    const hasAction = Boolean(session.lastAction || session.activitySummary);
    const actionSig = hasAction ? `${session.lastAction || ''}|${session.activitySummary || ''}` : '';
    const actionChanged = Boolean(force && actionSig && actionSig !== (session.lastCommittedActionSig || ''));
    session.lastStayFlushedAt = effectiveNow;
    if ((deltaSec > 0 || actionChanged) && actionSig) {
      session.lastCommittedActionSig = actionSig;
    }
    try {
      ws.serializeAttachment(session);
    } catch (e) {
      // 무시
    }
    if (deltaSec > 0 || actionChanged) {
      const canonicalKey = buildCanonicalVisitorKey(
        session.memberUid || '',
        session.anonymousId || '',
        session.visitToken || session.id
      );
      await addDailyStayInDb(
        this.env,
        getKstDateKey(),
        canonicalKey,
        deltaSec,
        {
          nowMs: effectiveNow,
          room: session.room || 'island-1',
          nickname: session.name || '',
          isMember: Boolean(session.member),
          memberUid: session.memberUid || '',
          anonymousId: session.anonymousId || '',
          isAdmin: Boolean(session.isAdmin),
          lastAction: session.lastAction || '',
          activitySummary: session.activitySummary || '',
          deviceEnv: session.deviceEnv || '',
          loadMs: Number(session.loadMs) || 0
        }
      );
    }
  }

  _getJoinedSessions(excludeWs = null) {
    const now = Date.now();
    const list = [];
    const staleList = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === excludeWs) continue;
      try {
        const s = ws.deserializeAttachment();
        if (s && s.joined) {
          const lastSeen = Number(s.lastSeenAt || s.lastPoseAt || s.connectedAt || now);
          if (now - lastSeen > 180000) {
            staleList.push({ ws, session: s });
            continue;
          }
          list.push({ ws, session: s });
        }
      } catch (e) {
        // 무시
      }
    }
    if (staleList.length > 0) {
      for (const { ws: staleWs, session: staleSess } of staleList) {
        this._evictGhostSocket(staleWs, staleSess, list, 4000, 'idle_stale');
      }
    }
    return list;
  }

  _evictGhostSocket(targetWs, targetSess, activeList = null, closeCode = 4000, closeReason = 'idle_stale') {
    if (!targetWs) return;
    if (targetSess && (Number(targetSess.pendingFgSec) || 0) > 0) {
      this._commitPendingFgStay(targetWs, targetSess, Date.now()).catch(() => {});
    }
    try {
      if (targetSess) {
        targetSess.joined = false;
        targetSess.active = false;
        targetWs.serializeAttachment(targetSess);
      }
    } catch (e) {}
    try {
      targetWs.close(closeCode, closeReason);
    } catch (e) {}
    if (targetSess && targetSess.id) {
      const survivors = activeList || this._getJoinedSessions(targetWs);
      const leaveMsg = JSON.stringify({
        t: 'peer_leave',
        id: targetSess.id,
        onlineCount: survivors.length,
        todayCount: Math.max(1, (this._todayStats && this._todayStats.count) || survivors.length, survivors.length)
      });
      for (const { ws: peerWs } of survivors) {
        if (peerWs !== targetWs) this._safeSend(peerWs, leaveMsg);
      }
    }
  }

  _evictDuplicateUserSessions(currentWs, { visitToken = '', anonymousId = '', memberUid = '', ipKey = '', requestedName = '' } = {}) {
    const now = Date.now();
    const cleanBase = sanitizeName(requestedName).replace(/\d+$/, '');
    const allSockets = this.ctx.getWebSockets();
    const toEvict = [];
    for (const ws of allSockets) {
      if (ws === currentWs) continue;
      try {
        const s = ws.deserializeAttachment();
        if (!s || !s.joined) continue;
        const sameVisit = Boolean(visitToken && s.visitToken && s.visitToken === visitToken);
        const sameAnon = Boolean(anonymousId && s.anonymousId && s.anonymousId === anonymousId);
        const sameMember = Boolean(memberUid && s.memberUid && s.memberUid === memberUid);
        const sameBrowser = Boolean(sameVisit || sameAnon);
        const peerBase = String(s.name || '').trim().replace(/\d+$/, '');
        const peerIdleMs = now - Number(s.lastSeenAt || s.lastPoseAt || s.connectedAt || 0);
        const sameIpGhost = Boolean(
          (!visitToken || !s.visitToken || s.visitToken === visitToken) &&
          ipKey &&
          s.ipKey &&
          s.ipKey === ipKey &&
          cleanBase &&
          (s.name === requestedName || peerBase === cleanBase) &&
          peerIdleMs > 120000
        );
        if (sameVisit || sameMember || sameIpGhost) {
          toEvict.push({ ws, session: s, sameMember, sameBrowser });
        }
      } catch (e) {}
    }
    for (const item of toEvict) {
      if (item.sameMember && !item.sameBrowser) {
        this._safeSend(
          item.ws,
          JSON.stringify({
            t: 'session_replaced',
            code: 'session_replaced',
            msg: '다른 기기에서 같은 계정으로 로그인되어 현재 기기에서는 로그아웃되었어요.'
          })
        );
      }
      this._evictGhostSocket(item.ws, item.session, null, 4001, 'duplicate_session');
    }
  }

  _evictMemberAcrossOtherChannels(memberUid, excludeSessionId = '', currentRoom = '', anonymousId = '') {
    const cleanUid = String(memberUid || '').trim();
    if (!cleanUid || !this.env || !this.env.ROOMS) return;
    for (const ch of CHANNEL_DEFS) {
      if (!ch || !ch.id || ch.id === currentRoom) continue;
      try {
        const id = this.env.ROOMS.idFromName(ch.id);
        const stub = this.env.ROOMS.get(id);
        stub.fetch('https://internal/internal/evict-member', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            memberUid: cleanUid,
            excludeSessionId: String(excludeSessionId || '').trim(),
            anonymousId: String(anonymousId || '').trim()
          })
        }).catch(() => {});
      } catch (e) {}
    }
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

  async _recordGlobalVisitOnPrimary(visitToken, currentOnline, roomName = 'island-1', meta = {}) {
    const stats = await this._loadTodayStats();
    const isAdmin = Boolean(meta && meta.isAdmin);
    const cleanUid = (meta && typeof meta.memberUid === 'string' && meta.memberUid.trim())
      ? meta.memberUid.trim().slice(0, 80)
      : '';
    const cleanAnon = normalizeAnonymousId((meta && meta.anonymousId) || '');
    const cleanToken = typeof visitToken === 'string'
      ? visitToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : '';

    const canonicalKey = buildCanonicalVisitorKey(cleanUid, cleanAnon, cleanToken);
    const hasCanonical = Boolean(canonicalKey && stats.tokens.includes(canonicalKey));
    const hasAnon = Boolean(cleanAnon && stats.tokens.includes(`a:${cleanAnon}`));
    const isNewVisitorToday = !isAdmin && !hasCanonical && !(cleanUid && hasAnon);

    let changed = false;
    if (isNewVisitorToday) {
      stats.count += 1;
      changed = true;
    }
    if (!isAdmin && canonicalKey && !hasCanonical) {
      stats.tokens.push(canonicalKey);
      changed = true;
    }
    if (stats.tokens.length > 1000) {
      stats.tokens = stats.tokens.slice(-1000);
      changed = true;
    }

    const dbCount = await recordDailyVisitInDb(
      this.env,
      stats.date,
      canonicalKey,
      roomName,
      {
        ...meta,
        memberUid: cleanUid,
        anonymousId: cleanAnon,
        isAdmin
      }
    );
    if (typeof dbCount === 'number' && dbCount > stats.count) {
      stats.count = dbCount;
      changed = true;
    }
    if (stats.count < currentOnline) {
      stats.count = currentOnline;
      changed = true;
    }
    if (changed) {
      try {
        await this.ctx.storage.put('daily_visits', stats);
      } catch (e) {
        // 무시
      }
    }
    return Math.max(1, stats.count);
  }

  async _recordVisitAndGetTodayCount(visitToken, currentOnline, roomName = 'island-1', meta = {}) {
    const cleanRoom = String(roomName || 'island-1').trim() || 'island-1';
    if (cleanRoom !== 'island-1' && this.env && this.env.ROOMS) {
      try {
        const primaryId = this.env.ROOMS.idFromName('island-1');
        const primaryStub = this.env.ROOMS.get(primaryId);
        const res = await primaryStub.fetch('https://internal/internal/visit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            visitToken,
            currentOnline,
            roomName: cleanRoom,
            meta
          })
        });
        const data = await res.json();
        if (data && typeof data.todayCount === 'number') {
          const globalCount = Math.max(1, data.todayCount, currentOnline);
          const localStats = await this._loadTodayStats();
          localStats.count = globalCount;
          return globalCount;
        }
      } catch (e) {
        // 기본 방 호출 실패 시 로컬 폴백
      }
    }
    return this._recordGlobalVisitOnPrimary(visitToken, currentOnline, cleanRoom, meta);
  }

  async _getTodayCount(currentOnline, roomName = 'island-1') {
    const cleanRoom = String(roomName || 'island-1').trim() || 'island-1';
    if (cleanRoom !== 'island-1' && this.env && this.env.ROOMS) {
      try {
        const primaryId = this.env.ROOMS.idFromName('island-1');
        const primaryStub = this.env.ROOMS.get(primaryId);
        const res = await primaryStub.fetch('https://internal/internal/visit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ queryOnly: true, currentOnline })
        });
        const data = await res.json();
        if (data && typeof data.todayCount === 'number') {
          const globalCount = Math.max(1, data.todayCount, currentOnline);
          const localStats = await this._loadTodayStats();
          localStats.count = globalCount;
          return globalCount;
        }
      } catch (e) {
        // 무시
      }
    }
    const stats = await this._loadTodayStats();
    return Math.max(1, stats.count, currentOnline);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/internal/visit') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      const joined = this._getJoinedSessions().length;
      const curOnline = Math.max(joined, Number(body.currentOnline) || 0);
      if (body.queryOnly) {
        const stats = await this._loadTodayStats();
        return Response.json({ ok: true, todayCount: Math.max(1, stats.count, curOnline) });
      }
      const todayCount = await this._recordGlobalVisitOnPrimary(
        body.visitToken || '',
        curOnline,
        body.roomName || 'island-1',
        body.meta || {}
      );
      return Response.json({ ok: true, todayCount });
    }
    if (url.pathname === '/internal/admin') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      return this._handleAdminAction(body);
    }
    if (url.pathname === '/internal/broadcast-main-beach-layout') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      if (body && body.layout !== undefined) {
        this._broadcast({
          t: 'main_beach_layout',
          type: 'main_beach_layout',
          layout: body.layout,
          updatedAt: body.updatedAt || Date.now()
        });
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === '/internal/broadcast-rider-leaderboard') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      if (body && (Array.isArray(body.standard) || Array.isArray(body.tuned))) {
        this._broadcast({
          t: 'rider_leaderboard',
          type: 'rider_leaderboard',
          standard: Array.isArray(body.standard) ? body.standard : [],
          tuned: Array.isArray(body.tuned) ? body.tuned : [],
          banner: body.banner || null,
          updatedAt: Date.now()
        });
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === '/internal/broadcast-minigame-leaderboard') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      if (body && (body.top5 || body.champions || body.legends)) {
        this._broadcast({
          t: 'notice',
          code: 'minigame_leaderboard',
          top5: body.top5 || null,
          weeklyTop5: body.weeklyTop5 || body.top5 || null,
          champions: body.champions || null,
          weeklyChampions: body.weeklyChampions || body.champions || null,
          legends: body.legends || null,
          weekKey: body.weekKey || '',
          nextResetAt: Number(body.nextResetAt) || 0,
          banner: body.banner || null,
          throneChange: body.throneChange || null,
          updatedAt: Date.now()
        });
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === '/internal/sync-shell-state') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      const cleanId = String((body && body.id) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      if (cleanId) {
        const likes = Math.max(0, Math.floor(Number(body.likes) || 0));
        const humanReplyCount = Math.max(0, Math.floor(Number(body.humanReplyCount) || 0));
        const publicReplyCount = Math.max(0, Math.floor(Number(body.publicReplyCount) || 0));
        const hasThankedReply = Boolean(body.hasThankedReply);
        const pearlStage = Number.isFinite(Number(body.pearlStage))
          ? Math.max(0, Math.min(2, Math.floor(Number(body.pearlStage))))
          : computePearlStageFromCounts(likes, humanReplyCount, hasThankedReply);

        const shells = await this._loadRoomShells();
        const target = shells.find(s => s && s.id === cleanId);
        if (target) {
          target.likeCount = likes;
          target.humanReplyCount = humanReplyCount;
          target.publicReplyCount = publicReplyCount;
          target.hasThankedReply = hasThankedReply;
          target.pearlStage = pearlStage;
          if (body.hidden === true && !target.hidden) {
            target.hidden = true;
            this._broadcast({ t: 'shell_hide', id: cleanId });
          }
          await this._saveRoomShells();
        }
        this._broadcast({
          t: 'shell_state',
          id: cleanId,
          likes,
          humanReplyCount,
          publicReplyCount,
          hasThankedReply,
          pearlStage
        });
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === '/internal/evict-member') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      const targetUid = String(body.memberUid || '').trim();
      const excludeSid = String(body.excludeSessionId || '').trim();
      const targetAnonId = String(body.anonymousId || '').trim();
      let evicted = 0;
      if (targetUid) {
        for (const ws of this.ctx.getWebSockets()) {
          try {
            const s = ws.deserializeAttachment();
            if (s && s.joined && s.memberUid === targetUid && s.id !== excludeSid) {
              const sameBrowser = Boolean(targetAnonId && s.anonymousId && s.anonymousId === targetAnonId);
              if (!sameBrowser) {
                this._safeSend(
                  ws,
                  JSON.stringify({
                    t: 'session_replaced',
                    code: 'session_replaced',
                    msg: '다른 기기에서 같은 계정으로 로그인되어 현재 기기에서는 로그아웃되었어요.'
                  })
                );
              }
              this._evictGhostSocket(ws, s, null, 4001, 'duplicate_session');
              evicted++;
            }
          } catch (e) {}
        }
      }
      return Response.json({ ok: true, evicted });
    }
    if (url.pathname === '/internal/sync-statue-likes') {
      let body = {};
      try {
        body = await request.json();
      } catch (e) {
        body = {};
      }
      const incoming = Math.max(0, Math.min(9999999, Math.floor(Number(body.likes) || 0)));
      if (incoming > 0) {
        const cur = typeof this._statueLikes === 'number' ? this._statueLikes : 0;
        const merged = Math.max(cur, incoming);
        this._statueLikes = merged;
        try {
          await this.ctx.storage.put('statue_likes', merged);
        } catch (e) {}
        this._broadcast({
          t: 'sanctuary_fish_live_in',
          fromPeerId: '__server__',
          ownerName: '__mulseom_statue__',
          ownerId: '__mulseom_statue__',
          event: 'statue_like',
          fish: {
            id: 'statue_puffer',
            species: 'puffer',
            name: '물섬동상',
            stage: 'adult',
            likes: merged
          },
          fishes: null
        });
      }
      return Response.json({ ok: true, statueLikes: this._statueLikes || 0 });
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
    const rawIp = request.headers.get('CF-Connecting-IP') || '';
    const ipKey = rawIp ? rawIp.trim().slice(0, 45) : '';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const nowInit = Date.now();
    const session = {
      id: crypto.randomUUID().replace(/-/g, '').slice(0, 12),
      visitToken: '',
      anonymousId: '',
      memberUid: '',
      deviceEnv: '',
      loadMs: 0,
      isAdmin: false,
      ipKey,
      room,
      joined: false,
      active: false,
      name: '윤슬다이버',
      cfg: {},
      space: 'public',
      pose: sanitizePose({}),
      lastPoseAt: 0,
      lastProfileAt: 0,
      lastSeenAt: nowInit,
      chatTimes: [],
      lastChatText: '',
      lastChatAt: 0,
      recentChats: [],
      shellLetterTimes: [],
      lastShellLetterAt: 0,
      lastShellLetterText: '',
      connectedAt: nowInit,
      lastStayFlushedAt: nowInit,
      stayMode: 'v1',
      lastFgHbAt: nowInit,
      lastFgSeq: 0,
      pendingFgSec: 0,
      lastFgDbCommitAt: nowInit,
      lastAction: '[윤슬 해변] 입장 직후 이동 없이 대기',
      activitySummary: '메인해변 → 이동 없음',
      actTrail: [],
      actTrailTruncated: false,
      lastTrailSpace: '',
      lastMeaningfulAction: '',
      lastMeaningfulAt: 0,
      lastCoreActionAt: 0,
      idleStartAt: 0,
      walkStartAt: 0,
      lastWalkWasFiller: false,
      clientModalAt: 0,
      clientActVersion: 0,
      lastCommittedActionSig: '',
      clientActActive: false
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(session);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, rawMessage) {
    if (typeof rawMessage !== 'string' || rawMessage.length > 16384) return;

    if (rawMessage === 'ping') {
      try {
        const s = ws.deserializeAttachment();
        if (s) {
          s.lastSeenAt = Date.now();
          ws.serializeAttachment(s);
        }
      } catch (e) {}
      this._safeSend(ws, 'pong');
      return;
    }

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
    session.lastSeenAt = now;
    const maxPlayers = Math.max(2, parseInt(this.env.MAX_PLAYERS || '50', 10) || 50);

    if (msg.t === 'leave') {
      applyClientActivityReport(session, msg, now);
      await this._handleDisconnect(ws);
      try {
        ws.close(1000, 'client_leave');
      } catch (e) {}
      return;
    }

    if (msg.t === 'ping') {
      ws.serializeAttachment(session);
      this._safeSend(ws, JSON.stringify({ t: 'pong', now }));
      return;
    }

    if (msg.t === 'join') {
      const cleanVisitToken = typeof msg.visitToken === 'string'
        ? msg.visitToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
        : session.id;
      const cleanAnonId = normalizeAnonymousId(msg.anonymousId || '') || cleanVisitToken;
      let requestedName = sanitizeName(msg.name);

      const [verifiedUid, stats, allShells, statueLikes, lanternState] = await Promise.all([
        verifyMemberToken(this.env, msg.auth),
        this._loadTodayStats(),
        this._loadRoomShells(now),
        this._loadStatueLikes(),
        this._ensureLanternStateLoaded(now)
      ]);

      if (verifiedUid && this.env && this.env.DB) {
        try {
          const uRow = await this.env.DB.prepare('SELECT nickname FROM users WHERE id = ?')
            .bind(verifiedUid)
            .first();
          if (uRow && typeof uRow.nickname === 'string' && uRow.nickname.trim()) {
            const dbNick = sanitizeName(uRow.nickname);
            if (dbNick) requestedName = dbNick;
          }
        } catch (e) {}
      }

      // 영구 차단(블랙리스트) 여부 즉시 확인: 회원 user_id, 비회원 anonymous_id, visit_token, IP 중 하나라도 차단되어 있으면 접속 거부
      const banRecord = await isUserBannedInDb(this.env, {
        userId: verifiedUid || '',
        anonymousId: cleanAnonId,
        visitToken: cleanVisitToken,
        ipKey: session.ipKey || ''
      });
      if (banRecord) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'banned',
            code: 'banned',
            msg: '운영 정책 위반으로 물섬 이용이 영구 제한되었습니다.'
          })
        );
        try {
          ws.close(4003, 'banned');
        } catch (e) {}
        return;
      }

      // 같은 유저(동일 visitToken / 동일 소셜 계정 memberUid / 동일 IP 유령 세션)가 재접속·로그인할 때 이전 유령 캐릭터를 먼저 즉시 정리!
      this._evictDuplicateUserSessions(ws, {
        visitToken: cleanVisitToken,
        anonymousId: cleanAnonId,
        memberUid: verifiedUid || '',
        ipKey: session.ipKey || '',
        requestedName
      });
      if (verifiedUid) {
        this._evictMemberAcrossOtherChannels(verifiedUid, session.id, session.room, cleanAnonId);
      }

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
      session.lastSeenAt = now;
      session.memberUid = verifiedUid || '';
      session.member = Boolean(verifiedUid);
      session.visitToken = cleanVisitToken;
      session.anonymousId = cleanAnonId;
      session.isAdmin = Boolean(msg.isAdmin);
      session.deviceEnv = sanitizeDeviceEnv(msg.env) || session.deviceEnv || '';
      session.loadMs = sanitizeLoadMs(msg.lms) || Number(session.loadMs) || 0;
      session.inflowFirstRef = sanitizeInflowRef(msg.ref);
      session.inflowSessionRef = sanitizeInflowRef(msg.sref);
      if (msg.stayMode === 'v2_fg') {
        session.stayMode = 'v2_fg';
        session.lastFgHbAt = now;
      }
      session.active = Boolean(msg.active);
      session.name = this._ensureUniqueRoomName(requestedName, ws);
      session.cfg = sanitizeCfg(msg.cfg);
      session.space = sanitizeSpace(msg.space, session.name);
      if (msg.pose) session.pose = sanitizePose(msg.pose);
      ensureSessionTrailState(session);
      if (typeof msg.la === 'string' || typeof msg.as === 'string') {
        applyClientActivityReport(session, msg, now);
      }
      updateSessionActivityFallback(session, 'join');
      ws.serializeAttachment(session);

      const onlineCount = others.length + 1;
      const canonicalKey = buildCanonicalVisitorKey(
        session.memberUid || '',
        session.anonymousId || '',
        session.visitToken
      );
      const tokenList = stats && Array.isArray(stats.tokens) ? stats.tokens : [];
      const hasCanonical = Boolean(canonicalKey && tokenList.includes(canonicalKey));
      const hasAnon = Boolean(session.anonymousId && tokenList.includes(`a:${session.anonymousId}`));
      const estIncrement = (!session.isAdmin && !hasCanonical && !(session.memberUid && hasAnon)) ? 1 : 0;
      const todayCount = Math.max(1, (Number(stats && stats.count) || 0) + estIncrement, onlineCount);

      const viewerKeys = buildShellViewerKeys(session);
      const visibleShells = allShells.filter(s => s && !s.hidden).map(sh => publicShellView(sh, viewerKeys, session));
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
          statueLikes,
          lanternState: lanternState || { count: 0, goal: 5, festivalEndsAt: 0, festivalSeq: 0 },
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

      // D1 DB 방문 기록 및 익명->회원 연결 쿼리는 welcome 응답 후 백그라운드에서 비동기 처리
      const visitMeta = {
        nickname: session.name,
        isMember: Boolean(session.member),
        memberUid: session.memberUid || '',
        anonymousId: session.anonymousId || '',
        isAdmin: Boolean(session.isAdmin),
        lastAction: normalizeActionSpacePrefix(session.lastAction || '', session.space, session.name),
        activitySummary: session.activitySummary || '',
        deviceEnv: session.deviceEnv || '',
        loadMs: Number(session.loadMs) || 0
      };
      const bgVisitTask = this._recordVisitAndGetTodayCount(
        session.visitToken,
        onlineCount,
        session.room || 'island-1',
        visitMeta
      ).then(confirmedTodayCount => {
        if (typeof confirmedTodayCount === 'number' && confirmedTodayCount !== todayCount) {
          const curOnline = this._getJoinedSessions().length;
          this._broadcast({
            t: 'presence',
            onlineCount: curOnline,
            todayCount: Math.max(1, curOnline, confirmedTodayCount)
          });
        }
      }).catch(() => {});
      if (this.ctx && typeof this.ctx.waitUntil === 'function') {
        this.ctx.waitUntil(bgVisitTask);
      }
      // 홍보 채널 유입 경로(?ref=) 기록 — 별도 테이블, 실패해도 무시
      const inflowVisitorKey = session.memberUid
        ? `u:${session.memberUid}`
        : (session.anonymousId ? `a:${session.anonymousId}` : `t:${session.visitToken || session.id}`);
      const inflowTask = recordVisitInflowInDb(this.env, {
        dateKey: stats && stats.date,
        visitorKey: inflowVisitorKey,
        firstRef: session.inflowFirstRef,
        sessionRef: session.inflowSessionRef,
        isAdmin: Boolean(session.isAdmin),
        nowMs: now
      });
      if (this.ctx && typeof this.ctx.waitUntil === 'function') {
        this.ctx.waitUntil(inflowTask);
      }
      // [v777] 기존 방 저장소의 조개편지 중 DB 답장·진주 단계가 아직 동기화되지 않은 항목을 백그라운드에서 1회 보정
      const legacyShells = allShells.filter(s => s && !s.hidden && s.message && typeof s.pearlStage !== 'number');
      if (legacyShells.length > 0) {
        const syncLegacyShellsTask = (async () => {
          let changed = false;
          for (const sh of legacyShells.slice(0, 24)) {
            const st = await computeShellPearlStateFromDb(this.env, sh.id).catch(() => null);
            if (!st) continue;
            sh.likeCount = st.likes;
            sh.humanReplyCount = st.humanReplyCount;
            sh.publicReplyCount = st.publicReplyCount;
            sh.hasThankedReply = st.hasThankedReply;
            sh.pearlStage = st.pearlStage;
            changed = true;
            if (st.pearlStage > 0 || st.humanReplyCount > 0) {
              this._broadcast({
                t: 'shell_state',
                id: sh.id,
                likes: st.likes,
                humanReplyCount: st.humanReplyCount,
                publicReplyCount: st.publicReplyCount,
                hasThankedReply: st.hasThankedReply,
                pearlStage: st.pearlStage
              });
            }
          }
          if (changed) {
            await this._saveRoomShells().catch(() => {});
          }
        })();
        if (this.ctx && typeof this.ctx.waitUntil === 'function') {
          this.ctx.waitUntil(syncLegacyShellsTask);
        }
      }
      return;
    }

    if (!session.joined) return;

    if (msg.t === 'stay_hb') {
      session.stayMode = 'v2_fg';
      const seq = Math.floor(Number(msg.seq) || 0);
      if (seq > 0 && seq <= (Number(session.lastFgSeq) || 0)) {
        return;
      }
      if (seq > 0) {
        session.lastFgSeq = seq;
      }
      applyClientActivityReport(session, msg, now);
      const rawSec = Math.max(0, Math.min(120, Math.round(Number(msg.sec) || 0)));
      const prevHb = Number(session.lastFgHbAt) || Number(session.connectedAt) || now;
      const maxWallSec = Math.max(1, Math.ceil((now - prevHb) / 1000) + 2);
      const deltaSec = Math.min(rawSec, maxWallSec);
      session.lastFgHbAt = now;
      session.lastSeenAt = now;

      if (deltaSec > 0) {
        session.pendingFgSec = Math.min(3600, (Number(session.pendingFgSec) || 0) + deltaSec);
      }

      const reason = String(msg.reason || 'periodic');
      const isFlushNowReason =
        reason === 'visibility_hide' ||
        reason === 'hidden' ||
        reason === 'pagehide' ||
        reason === 'unload' ||
        reason === 'beforeunload' ||
        reason === 'disconnect' ||
        reason === 'switch_room' ||
        Number(msg.vis) === 0;
      const pendingSec = Number(session.pendingFgSec) || 0;
      const sinceLastCommitMs = now - (Number(session.lastFgDbCommitAt) || Number(session.connectedAt) || now);
      const hasAction = Boolean(session.lastAction || session.activitySummary);
      const actionSig = hasAction ? `${session.lastAction || ''}|${session.activitySummary || ''}` : '';
      const actionChangedOnFlush = Boolean(isFlushNowReason && actionSig && actionSig !== (session.lastCommittedActionSig || ''));

      // 정확도는 1초 단위까지 100% 보존하면서 D1 DB 쓰기 부하를 1/4로 줄이기:
      // - 평상시(15초 주기 하트비트): Durable Object 영속 어태치먼트(pendingFgSec)에 즉시 저장하고 60초 누적 시마다 D1에 일괄 커밋
      // - 백그라운드 전환 / 탭 종료 / 새로고침 / 채널 이동 시: 지체 없이 즉시 D1에 커밋
      if ((pendingSec > 0 || actionChangedOnFlush) && (isFlushNowReason || pendingSec >= 60 || sinceLastCommitMs >= 60000)) {
        await this._commitPendingFgStay(ws, session, now, isFlushNowReason);
      } else {
        ws.serializeAttachment(session);
      }
      return;
    }

    if (msg.t === 'profile') {
      if (now - session.lastProfileAt < 220 && !msg.cfg && session.active === Boolean(msg.active) && msg.name === session.name) {
        return;
      }
      session.lastProfileAt = now;
      const wasActive = session.active;
      const prevMemberUid = session.memberUid || '';
      if (typeof msg.anonymousId === 'string' && msg.anonymousId.trim()) {
        session.anonymousId = normalizeAnonymousId(msg.anonymousId);
      }
      if (typeof msg.isAdmin === 'boolean') {
        session.isAdmin = msg.isAdmin;
      }
      if (typeof msg.auth === 'string') {
        const cleanAuth = msg.auth.trim();
        const verifiedUid = cleanAuth ? await verifyMemberToken(this.env, cleanAuth) : null;
        if (cleanAuth && prevMemberUid && !verifiedUid) {
          this._safeSend(
            ws,
            JSON.stringify({
              t: 'session_replaced',
              code: 'session_replaced',
              msg: '다른 기기에서 같은 계정으로 로그인되어 현재 기기에서는 로그아웃되었어요.'
            })
          );
        }
        session.memberUid = verifiedUid || '';
        session.member = Boolean(verifiedUid);
      }

      if (session.memberUid && session.memberUid !== prevMemberUid) {
        const banRecord = await isUserBannedInDb(this.env, {
          userId: session.memberUid,
          anonymousId: session.anonymousId || '',
          visitToken: session.visitToken || '',
          ipKey: session.ipKey || ''
        });
        if (banRecord) {
          this._safeSend(
            ws,
            JSON.stringify({
              t: 'banned',
              code: 'banned',
              msg: '운영 정책 위반으로 물섬 이용이 영구 제한되었습니다.'
            })
          );
          this._evictGhostSocket(ws, session, null, 4003, 'banned');
          return;
        }
      }
      try {
        const latest = ws.deserializeAttachment();
        if (latest && latest.joined) {
          if (latest.pose) session.pose = latest.pose;
          if (latest.space) session.space = latest.space;
          if (latest.lastPoseAt) session.lastPoseAt = latest.lastPoseAt;
          if (typeof latest.pendingFgSec === 'number') session.pendingFgSec = latest.pendingFgSec;
          if (typeof latest.lastFgSeq === 'number') session.lastFgSeq = latest.lastFgSeq;
        }
      } catch (e) {}
      if (typeof msg.active === 'boolean') session.active = msg.active;
      if (msg.name !== undefined) {
        const prevSessionName = session.name || '';
        const requestedName = sanitizeName(msg.name);
        this._evictDuplicateUserSessions(ws, {
          visitToken: session.visitToken || '',
          memberUid: session.memberUid || '',
          ipKey: session.ipKey || '',
          requestedName
        });
        const assignedName = this._ensureUniqueRoomName(requestedName, ws);
        session.name = assignedName;
        if (assignedName !== requestedName || assignedName !== prevSessionName) {
          this._safeSend(ws, JSON.stringify({ t: 'name_assigned', name: assignedName }));
        }
      } else if (session.memberUid && session.memberUid !== prevMemberUid) {
        this._evictDuplicateUserSessions(ws, {
          visitToken: session.visitToken || '',
          memberUid: session.memberUid || '',
          ipKey: session.ipKey || '',
          requestedName: session.name || ''
        });
      }
      if (session.memberUid) {
        this._evictMemberAcrossOtherChannels(session.memberUid, session.id, session.room);
      }
      if (msg.cfg !== undefined) session.cfg = sanitizeCfg(msg.cfg);
      if (msg.space !== undefined) session.space = sanitizeSpace(msg.space, session.name);
      if (msg.pose !== undefined) session.pose = sanitizePose(msg.pose);
      ws.serializeAttachment(session);

      if ((session.memberUid || '') !== prevMemberUid) {
        try {
          const profileViewerKeys = buildShellViewerKeys(session);
          const roomShellsNow = await this._loadRoomShells(now);
          const myLikedRoomShellIds = [];
          if (Array.isArray(roomShellsNow) && profileViewerKeys.length > 0) {
            for (let i = 0; i < roomShellsNow.length; i++) {
              const sh = roomShellsNow[i];
              if (!sh || sh.hidden || !sh.id || !Array.isArray(sh.likes)) continue;
              if (profileViewerKeys.some(k => sh.likes.includes(k))) {
                myLikedRoomShellIds.push(String(sh.id));
              }
            }
          }
          this._safeSend(ws, JSON.stringify({ t: 'shell_likes_sync', ids: myLikedRoomShellIds }));
        } catch (e) {}
      }

      // 비회원 상태에서 로그인(memberUid 확정)되었거나 계정이 전환된 경우 먼저 미커밋된 비회원 체류시간을 반영한 뒤 즉시 방문 기록 병합·갱신
      if (session.memberUid && session.memberUid !== prevMemberUid) {
        if ((Number(session.pendingFgSec) || 0) > 0) {
          await this._commitPendingFgStay(ws, session, now);
        }
        this._recordVisitAndGetTodayCount(
          session.visitToken,
          this._getJoinedSessions().length,
          session.room || 'island-1',
          {
            nickname: session.name,
            isMember: true,
            memberUid: session.memberUid,
            anonymousId: session.anonymousId || '',
            isAdmin: Boolean(session.isAdmin),
            lastAction: session.lastAction || '',
            activitySummary: session.activitySummary || '',
            deviceEnv: session.deviceEnv || '',
            loadMs: Number(session.loadMs) || 0
          }
        ).catch(() => {});
      } else {
        this._flushSessionStay(ws, session, now, false).catch(() => {});
      }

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
            ownerId: session.memberUid ? `uid_${session.memberUid}` : '',
            cfg: session.cfg,
            space: session.space,
            pose: session.pose,
            m: session.member ? 1 : 0
          },
          null,
          ws
        );
      }
      return;
    }

    if (msg.t === 'req_peer') {
      const targetId = typeof msg.id === 'string' ? msg.id.trim().slice(0, 64) : '';
      if (!targetId) return;
      const others = this._getJoinedSessions(ws);
      const found = others.find(item => item.session && item.session.id === targetId && item.session.active);
      if (found && found.session) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'peer_join',
            peer: publicPeerView(found.session),
            onlineCount: others.length + 1
          })
        );
      }
      return;
    }

    if (msg.t === 'pose') {
      const prevSpace = session.space;
      const nextSpace = sanitizeSpace(msg.s || session.space, session.name);
      const nextPose = sanitizePose(msg);
      const prevPose = session.pose || {};
      const stateOrStopChanged =
        prevSpace !== nextSpace ||
        prevPose.mv !== nextPose.mv ||
        prevPose.uw !== nextPose.uw ||
        prevPose.sf !== nextPose.sf ||
        prevPose.rs !== nextPose.rs ||
        prevPose.tw !== nextPose.tw ||
        prevPose.ot !== nextPose.ot ||
        prevPose.tf !== nextPose.tf ||
        prevPose.sw !== nextPose.sw ||
        prevPose.sm !== nextPose.sm ||
        prevPose.lt !== nextPose.lt ||
        Math.hypot((nextPose.x || 0) - (prevPose.x || 0), (nextPose.z || 0) - (prevPose.z || 0)) > 1.2;
      if (!stateOrStopChanged && now - session.lastPoseAt < 55) return;
      session.lastPoseAt = now;

      session.space = nextSpace;
      session.pose = nextPose;
      updateSessionActivityFallback(session, 'pose');
      ws.serializeAttachment(session);
      this._flushSessionStay(ws, session, now, false).catch(() => {});

      if (!session.active) return;

      if (prevSpace !== nextSpace) {
        this._broadcast(
          {
            t: 'peer_space',
            id: session.id,
            space: nextSpace,
            pose: session.pose
          },
          null,
          ws
        );
        return;
      }

      this._broadcast(
        Object.assign({ t: 'peer_pose', id: session.id, s: nextSpace }, session.pose),
        peer => isSameNetSpace(peer.space, peer.name, nextSpace, session.name),
        ws
      );
      return;
    }

    // 근거리(반경 8.5m) 자유 말풍선 대화(최대 36자 · 유해어 필터 적용) 및 인사 동작(emote)
    if (msg.t === 'chat') {
      const recent = (session.chatTimes || []).filter(ts => now - ts < 10000);
      const tooFast = now - (session.lastChatAt || 0) < 900;
      const tooMany = recent.length >= 5;

      const rawText = Array.from(
        String(msg.text || '')
          .replace(/[\u0000-\u001F\u007F]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      ).slice(0, 36).join('');
      const isEmote = Boolean(msg.isEmote);
      const emote = VALID_EMOTES.has(msg.emote) ? msg.emote : 'wave';

      if (!rawText && !isEmote) return;

      const filtered = filterChat(rawText);
      if (rawText && (filtered.blocked || filtered.flagged)) {
        this._safeSend(
          ws,
          JSON.stringify({
            t: 'notice',
            code: 'chat_filtered',
            msg: filtered.reason || '부적절한 표현이 포함되어 전송할 수 없어요.'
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

      const isProx = Boolean(rawText);

      recent.push(now);
      session.chatTimes = recent;
      session.lastChatAt = now;
      if (rawText) {
        session.lastChatText = rawText;
        const chatHist = Array.isArray(session.recentChats) ? session.recentChats.slice(-4) : [];
        chatHist.push(rawText);
        session.recentChats = chatHist;
      }
      updateSessionActivityFallback(session, rawText ? 'chat' : 'emote');
      ws.serializeAttachment(session);

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'chat_ack',
          text: filtered.text,
          emote,
          isEmote,
          prox: isProx,
          flagged: false
        })
      );

      if (!session.active) return;

      this._broadcast(
        {
          t: 'peer_chat',
          id: session.id,
          name: session.name,
          s: session.space || 'public',
          text: filtered.text,
          emote,
          isEmote,
          prox: isProx
        },
        peer => {
          return isSameNetSpace(peer.space, peer.name, session.space, session.name);
        },
        ws
      );
      return;
    }

    if (msg.t === 'report_chat') {
      if (now - (session.lastChatReportAt || 0) < 1500) return;
      session.lastChatReportAt = now;
      ws.serializeAttachment(session);

      const targetId = String(msg.targetId || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 64);
      const targetName = sanitizeName(msg.targetName || '');
      const clientText = Array.from(
        String(msg.text || '').replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim()
      ).slice(0, 120).join('');

      // 방 안의 피신고자 세션을 찾아 실제 식별자(user_id, anonymous_id, visit_token, IP)와 최근 채팅 내역까지 정확히 확보
      let targetSess = null;
      for (const peerWs of this.ctx.getWebSockets()) {
        try {
          const ps = peerWs.deserializeAttachment();
          if (!ps) continue;
          if ((targetId && ps.id === targetId) || (targetName && ps.name === targetName)) {
            targetSess = ps;
            break;
          }
        } catch (e) {}
      }

      const finalTargetName = (targetSess && targetSess.name) || targetName || '익명';
      const targetUid = (targetSess && targetSess.memberUid) || '';
      const targetAnonId = (targetSess && targetSess.anonymousId) || '';
      const targetToken = (targetSess && targetSess.visitToken) || '';
      const targetIp = (targetSess && targetSess.ipKey) || '';
      const serverLastChat = (targetSess && targetSess.lastChatText) || '';
      const serverChatHistory =
        targetSess && Array.isArray(targetSess.recentChats) && targetSess.recentChats.length > 0
          ? targetSess.recentChats.join(' / ')
          : serverLastChat;
      const reportedText = clientText || serverLastChat || '(대화 내용 없음 · 비매너 행동 신고)';
      const reportId = `cr_${now}_${Math.random().toString(36).slice(2, 7)}`;

      const isProd = String((this.env && this.env.ENV_NAME) || '') === 'production';
      if (isProd) {
        await recordUserReportInDb(this.env, {
          id: reportId,
          room: session.room || 'island-1',
          space: (targetSess && targetSess.space) || session.space || 'public',
          reporterName: session.name || '익명',
          reporterUid: session.memberUid || '',
          reporterToken: session.visitToken || '',
          targetId: (targetSess && targetSess.id) || targetId,
          targetName: finalTargetName,
          targetUid,
          targetAnonId,
          targetToken,
          targetIp,
          reportedText,
          recentChats: serverChatHistory || reportedText,
          createdAt: now
        });

        try {
          const prevReports = (await this.ctx.storage.get('chatReports')) || [];
          const list = Array.isArray(prevReports) ? prevReports.slice(-199) : [];
          list.push({
            id: reportId,
            reporterId: session.id || '',
            reporterName: session.name || '익명',
            reporterUid: session.memberUid || null,
            targetId: (targetSess && targetSess.id) || targetId,
            targetName: finalTargetName,
            targetUid,
            targetAnonId,
            targetToken,
            text: reportedText,
            recentChats: serverChatHistory || reportedText,
            space: session.space || 'public',
            createdAt: now
          });
          await this.ctx.storage.put('chatReports', list);
        } catch (e) {}
      }

      this._safeSend(
        ws,
        JSON.stringify({
          t: 'report_chat_ack',
          ok: true
        })
      );
      return;
    }

    // 쓰다듬기·선물 같은 순간 행동을 같은 공간 다이버에게 실시간 공유
    if (msg.t === 'act') {
      const rawF = typeof msg.f === 'string' ? msg.f.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : '';
      const isWishLanternAct = /^wish_lantern(?:_([0-3])_([0-3]))?$/.test(rawF);
      const isStoneSkipAct = /^ol_sk_/.test(rawF);
      if (isWishLanternAct) {
        if (now - (session.lastLanternActAt || 0) < 120) return;
        session.lastLanternActAt = now;
      } else if (isStoneSkipAct) {
        if (now - (session.lastSkipActAt || 0) < 90) return;
        session.lastSkipActAt = now;
      } else {
        if (now - (session.lastActAt || 0) < 300) return;
        session.lastActAt = now;
      }
      const f = rawF;
      if (!f) {
        ws.serializeAttachment(session);
        return;
      }
      updateSessionActivityFallback(session, 'act', f);
      ws.serializeAttachment(session);
      if (!session.active) return;

      if (isWishLanternAct) {
        const effSpace = sanitizeSpace(msg.s || session.space, session.name);
        if (effSpace !== 'public') return;
        const lm = /^wish_lantern(?:_([0-3])_([0-3]))?$/.exec(f);
        const shapeIdx = lm && lm[1] !== undefined ? Number(lm[1]) : 0;
        const colorIdx = lm && lm[2] !== undefined ? Number(lm[2]) : 0;
        let safeWishTxt = '';
        if (typeof msg.txt === 'string') {
          const rawWish = msg.txt.replace(/[\x00-\x1F\x7F<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
          if (rawWish) {
            const checked = filterChat(rawWish);
            if (checked && !checked.blocked && checked.text) {
              safeWishTxt = String(checked.text).trim().slice(0, 18);
            }
          }
        }
        const rawX = Number(msg.x);
        const rawY = Number(msg.y);
        const rawZ = Number(msg.z);
        const pose = session.pose || {};
        const lx = Number.isFinite(rawX) ? clampNum(rawX, -200, 200, 0) : (Number.isFinite(Number(pose.x)) ? clampNum(pose.x, -200, 200, 0) : null);
        const ly = Number.isFinite(rawY) ? clampNum(rawY, -10, 40, 0.5) : (Number.isFinite(Number(pose.y)) ? clampNum(pose.y, -10, 40, 0.5) : 0.5);
        const lz = Number.isFinite(rawZ) ? clampNum(rawZ, -200, 200, 0) : (Number.isFinite(Number(pose.z)) ? clampNum(pose.z, -200, 200, 0) : null);
        const { state: nextLanternState, festivalTriggered } = await this._recordLanternLaunch(now);
        this._broadcast({
          t: 'lantern_event',
          fromId: session.id,
          fromName: session.name,
          space: 'public',
          shapeIdx,
          colorIdx,
          wishText: safeWishTxt,
          x: lx,
          y: ly,
          z: lz,
          serverNow: now,
          lanternState: nextLanternState,
          festivalTriggered
        });
        return;
      }

      const marshOkMatch = /^cf_marsh_ok_(\d+)$/.exec(f);
      if (marshOkMatch) {
        await this._tryClaimMarshKing(session, Number(marshOkMatch[1]));
      }
      const actPayload = {
        t: 'peer_act',
        id: session.id,
        s: session.space || 'public',
        a: msg.a === 'gift' ? 'gift' : (msg.a === 'glow' ? 'glow' : 'pet'),
        f
      };
      this._broadcast(
        actPayload,
        peer => isSameNetSpace(peer.space, peer.name, session.space, session.name),
        ws
      );
      return;
    }

    if (msg.t === 'friend_req' || msg.t === 'friend_res') {
      if (now - (session.lastFriendAt || 0) < 600) return;
      session.lastFriendAt = now;
      updateSessionActivityFallback(session, 'friend');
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
      const target =
        (toId && others.find(({ session: s }) => s.id === toId)) ||
        (toName && others.find(({ session: s }) => s.name === toName)) ||
        null;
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

    if (msg.t === 'sanctuary_decor') {
      if (now - (session.lastDecorAt || 0) < 250) return;
      session.lastDecorAt = now;
      updateSessionActivityFallback(session, 'decor');
      ws.serializeAttachment(session);
      if (!session.member) return;

      const rawDecors = Array.isArray(msg.decors) ? msg.decors : [];
      const decors = [];
      for (let i = 0; i < Math.min(60, rawDecors.length); i++) {
        const d = rawDecors[i];
        if (!d) continue;
        if (Array.isArray(d)) {
          const type = String(d[0] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
          if (!type) continue;
          decors.push([
            type,
            clampNum(d[1], -15, 15, 0),
            clampNum(d[2], -15, 15, 3),
            normalizeAngleRad(d[3], 0)
          ]);
        } else if (typeof d === 'object') {
          const type = String(d.type || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
          if (!type) continue;
          decors.push({
            id: String(d.id || `sd_${i}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
            type,
            x: clampNum(d.x, -15, 15, 0),
            z: clampNum(d.z, -15, 15, 3),
            rotY: normalizeAngleRad(d.rotY, 0)
          });
        }
      }

      this._broadcast(
        {
          t: 'sanctuary_decor_in',
          fromId: session.id,
          ownerName: session.name,
          ownerId: session.memberUid ? `uid_${session.memberUid}` : '',
          decors
        },
        null,
        ws
      );
      return;
    }

    if (msg.t === 'main_beach_layout' || msg.type === 'main_beach_layout') {
      if (!session.member) return;
      const baseName = String(session.name || '').trim().replace(/\d+$/, '');
      const ownerId = session.memberUid ? (String(session.memberUid).startsWith('uid_') ? String(session.memberUid) : `uid_${session.memberUid}`) : '';
      const isMainBeachOwner = session.name === '물섬주인장' || baseName === '물섬주인장' || ownerId === 'uid_kakao:5171804245' || session.memberUid === 'kakao:5171804245';
      if (!isMainBeachOwner) return;

      const rawList = Array.isArray(msg.layout) ? msg.layout : (Array.isArray(msg.decors) ? msg.decors : []);
      const layout = [];
      for (let i = 0; i < Math.min(80, rawList.length); i++) {
        const d = rawList[i];
        if (!d) continue;
        if (Array.isArray(d)) {
          const type = String(d[0] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
          if (!type) continue;
          layout.push([
            type,
            clampNum(d[1], -28, 28, 0),
            clampNum(d[2], -28, 28, 0),
            clampNum(d[3], -100, 100, 0)
          ]);
        } else if (typeof d === 'object') {
          const type = String(d.type || d.kindId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
          if (!type) continue;
          layout.push([
            type,
            clampNum(d.x, -28, 28, 0),
            clampNum(d.z, -28, 28, 0),
            clampNum(d.rotY, -100, 100, 0)
          ]);
        }
      }

      this._broadcast(
        {
          t: 'main_beach_layout',
          type: 'main_beach_layout',
          layout,
          updatedAt: now
        },
        null,
        ws
      );
      return;
    }

    if (msg.t === 'sanctuary_cheer') {
      if (now - (session.lastCheerAt || 0) < 1200) return;
      session.lastCheerAt = now;
      updateSessionActivityFallback(session, 'cheer');
      ws.serializeAttachment(session);
      if (!session.member) return;

      const rawMsg = String(msg.message || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);
      if (!rawMsg) return;
      const check = validateShellLetter(rawMsg);
      if (!check.ok) return;
      const cheerMsg = check.text;

      const targetOwnerName = typeof msg.targetOwnerName === 'string' ? sanitizeName(msg.targetOwnerName) : '';
      const targetOwnerId = typeof msg.targetOwnerId === 'string' ? msg.targetOwnerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
      if (!targetOwnerName && !targetOwnerId) return;

      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || `gb_${now}`;
      const x = Number.isFinite(Number(msg.x)) ? clampNum(msg.x, -9.5, 9.5, 0) : null;
      const z = Number.isFinite(Number(msg.z)) ? clampNum(msg.z, -9.5, 9.5, 4.5) : null;
      const rotY = normalizeAngleRad(msg.rotY, 0);

      this._broadcast(
        {
          t: 'sanctuary_cheer_in',
          id: cleanId,
          fromId: session.id,
          fromName: session.name,
          fromOwnerId: session.memberUid ? `uid_${session.memberUid}` : session.id,
          targetOwnerName,
          targetOwnerId,
          message: cheerMsg,
          x,
          z,
          rotY,
          createdAt: now
        },
        null,
        ws
      );
      return;
    }

    if (msg.t === 'sanctuary_cheer_delete') {
      if (!session.member) return;
      const entryId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      if (!entryId) return;
      const targetOwnerName = String(msg.targetOwnerName || session.name || '').slice(0, 24);
      const targetOwnerId = String(msg.targetOwnerId || (session.memberUid ? `uid_${session.memberUid}` : session.id) || '').slice(0, 64);
      this._broadcast({
        t: 'sanctuary_cheer_delete_in',
        id: entryId,
        targetOwnerName,
        targetOwnerId,
        deletedByPeerId: session.id
      });
      return;
    }

    if (msg.t === 'sanctuary_fish_live') {
      const rawEvent = String(msg.event || 'sync').slice(0, 32);
      const rawOwnerName = String(msg.ownerName || session.name || '').slice(0, 24);
      const isStatueLike =
        rawEvent === 'statue_like' ||
        rawEvent === 'statue_like_sync' ||
        rawOwnerName === '__mulseom_statue__';

      if (isStatueLike) {
        if (now - (session.lastStatueLikeAt || 0) < 120) return;
        session.lastStatueLikeAt = now;
        if (rawEvent === 'statue_like') {
          updateSessionActivityFallback(session, 'statue');
        }
        ws.serializeAttachment(session);

        const curLikes = await this._loadStatueLikes();
        const incomingLikes = Math.max(
          0,
          Math.min(9999999, Math.floor(Number(msg.fish && msg.fish.likes) || 0))
        );
        const targetLikes =
          rawEvent === 'statue_like_sync'
            ? Math.max(curLikes, incomingLikes)
            : Math.max(curLikes + 1, incomingLikes);
        const savedLikes = await this._saveStatueLikes(
          targetLikes,
          true,
          session.room || 'island-1'
        );
        this._broadcast({
          t: 'sanctuary_fish_live_in',
          fromPeerId: session.id,
          ownerName: '__mulseom_statue__',
          ownerId: '__mulseom_statue__',
          event: 'statue_like',
          fish: {
            id: 'statue_puffer',
            species: 'puffer',
            name: '물섬동상',
            stage: 'adult',
            likes: savedLikes
          },
          fishes: null
        });
        return;
      }

      if (!session.active && !session.member) return;
      if (rawEvent && rawEvent !== 'sync') {
        updateSessionActivityFallback(session, 'myFish');
        ws.serializeAttachment(session);
      }
      const ownerName = rawOwnerName;
      const ownerId = String(msg.ownerId || (session.memberUid ? `uid_${session.memberUid}` : session.id) || '').slice(0, 64);
      const event = rawEvent;
      const fish = msg.fish && typeof msg.fish === 'object' ? msg.fish : null;
      const fishes = Array.isArray(msg.fishes) ? msg.fishes.slice(0, 10) : null;
      this._broadcast(
        {
          t: 'sanctuary_fish_live_in',
          fromPeerId: session.id,
          ownerName,
          ownerId,
          event,
          fish,
          fishes
        },
        null,
        ws
      );
      return;
    }

    if (msg.t === 'shell_drop') {
      if (now - (session.lastShellAt || 0) < 280) return;
      session.lastShellAt = now;

      const cleanId =
        String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) ||
        `sh_${now.toString(36)}_${session.id.slice(0, 4)}`;
      const deletedSet = await this._loadDeletedShellIds();
      if (deletedSet.has(cleanId)) {
        this._safeSend(ws, JSON.stringify({ t: 'shell_pickup', id: cleanId }));
        return;
      }
      const rawMsg = String(msg.message || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawMsg) return;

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

      updateSessionActivityFallback(session, cleanMsg ? 'letterWrite' : 'shellDrop');
      ws.serializeAttachment(session);

      const kindIndex = cleanMsg ? 0 : Math.max(0, Math.min(4, Math.floor(Number(msg.kindIndex) || 0)));
      const rawTopic = typeof msg.topic === 'string' ? msg.topic.trim().toLowerCase() : '';
      const cleanTopic = (cleanMsg && /^(?:worry|wish|comfort|record|q(?:[0-9]|1[0-3]))$/.test(rawTopic)) ? rawTopic : '';
      const shell = {
        id: cleanId,
        kindIndex,
        x: clampNum(msg.x, -60, 60, 0),
        z: clampNum(msg.z, -60, 60, 10),
        rotY: normalizeAngleRad(msg.rotY, 0),
        message: cleanMsg,
        topic: cleanTopic,
        author: cleanMsg ? session.name : '',
        authorKey: session.visitToken || session.id,
        authorUid: session.memberUid || '',
        authorAnonId: session.anonymousId || '',
        authorIp: session.ipKey || '',
        likeCount: 0,
        humanReplyCount: 0,
        publicReplyCount: 0,
        hasThankedReply: false,
        pearlStage: 0,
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
      if (cleanMsg) {
        const archiveTask = upsertShellLetterArchiveInDb(this.env, shell, session.room || 'island-1').catch(() => false);
        if (this.ctx && typeof this.ctx.waitUntil === 'function') {
          this.ctx.waitUntil(archiveTask);
        }
      }

      const pubShell = publicShellView(shell, buildShellViewerKeys(session), session);
      this._safeSend(ws, JSON.stringify({ t: 'shell_drop_ack', shell: { ...pubShell, isMine: true } }));
      this._broadcast({ t: 'shell_drop', shell: { ...pubShell, isMine: false } }, null, ws);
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
      if (target.message && !isShellOwnedBySession(target, session)) {
        return;
      }

      const idx = shells.indexOf(target);
      if (idx >= 0) {
        shells.splice(idx, 1);
        await this._saveRoomShells();
      }
      await this._markShellIdDeleted(cleanId);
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
        const archiveTask = upsertShellLetterArchiveInDb(this.env, target, session.room || 'island-1').catch(() => false);
        if (this.ctx && typeof this.ctx.waitUntil === 'function') {
          this.ctx.waitUntil(archiveTask);
        }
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

    if (msg.t === 'shell_like') {
      const cleanId = String(msg.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      if (!cleanId) return;

      const likerKey = session.memberUid
        ? `uid_${session.memberUid}`
        : ((session.anonymousId ? `anon_${session.anonymousId}` : '') || session.visitToken || session.id);
      const viewerKeys = buildShellViewerKeys(session);

      const shells = await this._loadRoomShells(now);
      const target = shells.find(s => s && s.id === cleanId && s.message && !s.hidden);

      let shouldLike = typeof msg.liked === 'boolean' ? msg.liked : true;
      let likeCount = 0;
      let authorName = '';

      if (target) {
        if (!Array.isArray(target.likes)) target.likes = [];
        const currentlyLiked = viewerKeys.some(k => target.likes.includes(k));
        shouldLike = typeof msg.liked === 'boolean' ? msg.liked : !currentlyLiked;
        if (shouldLike) {
          if (!currentlyLiked && likerKey) {
            target.likes.push(likerKey);
          }
          updateSessionActivityFallback(session, 'letterLike');
          ws.serializeAttachment(session);
        } else if (currentlyLiked) {
          target.likes = target.likes.filter(k => !viewerKeys.includes(k));
        }
        authorName = target.author || '';
        likeCount = target.likes.length;
      } else if (shouldLike) {
        updateSessionActivityFallback(session, 'letterLike');
        ws.serializeAttachment(session);
      }

      let dbRes = await syncShellLetterLikeInDb(this.env, cleanId, viewerKeys, shouldLike).catch(() => null);
      if (!dbRes && target && target.message) {
        await upsertShellLetterArchiveInDb(this.env, { ...target, likes: Math.max(0, likeCount - (shouldLike ? 1 : 0)) }, session.room || 'island-1').catch(() => false);
        dbRes = await syncShellLetterLikeInDb(this.env, cleanId, viewerKeys, shouldLike).catch(() => null);
      }
      if (dbRes && typeof dbRes.likes === 'number') {
        likeCount = dbRes.likes;
        if (!authorName && dbRes.author) authorName = dbRes.author;
      }

      const pearlState = await computeShellPearlStateFromDb(this.env, cleanId).catch(() => null);
      const humanReplyCount = pearlState ? pearlState.humanReplyCount : Math.max(0, Number(target && target.humanReplyCount) || 0);
      const publicReplyCount = pearlState ? pearlState.publicReplyCount : Math.max(0, Number(target && target.publicReplyCount) || 0);
      const hasThankedReply = pearlState ? pearlState.hasThankedReply : Boolean(target && target.hasThankedReply);
      const pearlStage = pearlState
        ? pearlState.pearlStage
        : computePearlStageFromCounts(likeCount, humanReplyCount, hasThankedReply);

      if (target) {
        target.likeCount = likeCount;
        target.humanReplyCount = humanReplyCount;
        target.publicReplyCount = publicReplyCount;
        target.hasThankedReply = hasThankedReply;
        target.pearlStage = pearlStage;
        await this._saveRoomShells();
      }

      this._broadcast({
        t: 'shell_like',
        id: cleanId,
        likes: likeCount,
        liked: shouldLike,
        humanReplyCount,
        publicReplyCount,
        hasThankedReply,
        pearlStage,
        byId: session.id,
        byName: session.name || '다이버',
        authorName
      });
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
      const todayCount = await this._getTodayCount(remaining.length, session.room || 'island-1');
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

    // 간편 소셜 로그인(카카오·구글·네이버) + 로그인 유저 클라우드 프로필 저장 + 메인 해변 레이아웃
    if (url.pathname.startsWith('/auth/') || url.pathname.startsWith('/api/')) {
      const broadcastMainBeachLayout = async (layout, updatedAt = Date.now()) => {
        if (!env || !env.ROOMS) return;
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/broadcast-main-beach-layout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ layout, updatedAt })
              });
            } catch (e) {}
          })
        );
      };
      const broadcastRiderLeaderboard = async payload => {
        if (!env || !env.ROOMS) return;
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/broadcast-rider-leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload || {})
              });
            } catch (e) {}
          })
        );
      };
      const broadcastMinigameLeaderboard = async payload => {
        if (!env || !env.ROOMS) return;
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/broadcast-minigame-leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload || {})
              });
            } catch (e) {}
          })
        );
      };
      const syncRoomShellPearlState = async (_room, shellState) => {
        if (!env || !env.ROOMS || !shellState || !shellState.id) return;
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/sync-shell-state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(shellState)
              });
            } catch (e) {}
          })
        );
      };
      const authRes = await handleAuthRoutes(request, env, {
        isOriginAllowed,
        corsHeaders,
        broadcastMainBeachLayout,
        broadcastRiderLeaderboard,
        broadcastMinigameLeaderboard,
        syncRoomShellPearlState
      });
      if (authRes) return authRes;
    }

    // 개발계 전용 관리자 데이터 분석(읽기 전용 운영계 DB 조회) API
    if (url.pathname === '/admin/analytics' && (request.method === 'GET' || request.method === 'POST')) {
      return handleAdminAnalyticsRequest(request, env, {
        isOriginAllowed,
        corsHeaders,
        safeTimingEqual
      });
    }

    // 개발계 전용 조개편지(쪽지) 관리 및 실시간 다이버 강퇴 API
    if (url.pathname === '/admin/moderation' && (request.method === 'GET' || request.method === 'POST')) {
      return handleAdminModerationRequest(request, env, {
        isOriginAllowed,
        corsHeaders,
        safeTimingEqual
      });
    }

    // 개발계 첫 화면 관리자 암호 검증 API
    if (url.pathname === '/admin/verify' && request.method === 'POST') {
      if (!isOriginAllowed(origin, env)) {
        return Response.json(
          { ok: false, error: '허용되지 않은 도메인 요청이에요.' },
          { status: 403, headers: corsHeaders(origin, env) }
        );
      }
      const adminSecret = String(env.ADMIN_PASSWORD || '').trim();
      if (!adminSecret) {
        return Response.json(
          { ok: false, error: '서버에 운영자 비밀번호가 설정되지 않았어요.' },
          { status: 503, headers: corsHeaders(origin, env) }
        );
      }
      const authHeader = request.headers.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!safeTimingEqual(token, adminSecret)) {
        return Response.json(
          { ok: false, error: '관리자 암호가 일치하지 않아요.' },
          { status: 401, headers: corsHeaders(origin, env) }
        );
      }
      return Response.json({ ok: true }, { headers: corsHeaders(origin, env) });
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
      if (action === 'ban_user') {
        await banUserInDb(env, {
          userId: body.userId || '',
          anonymousId: body.anonymousId || '',
          visitToken: body.visitToken || '',
          ipKey: body.ipKey || '',
          nickname: body.name || body.nickname || '차단 대상',
          reason: body.reason || '비매너 채팅/행위 신고 처리',
          reportId: body.reportId || ''
        });
      } else if (action === 'unban_user') {
        await unbanUserInDb(env, body.banId || '');
      } else if (action === 'delete_report') {
        await deleteUserReportInDb(env, body.reportId || '', false);
      } else if (action === 'clear_reports') {
        await deleteUserReportInDb(env, '', true);
      } else if (action === 'kick' && body.reportId) {
        await updateUserReportStatusInDb(env, body.reportId, 'kicked');
      } else if (action === 'resolve_inquiry') {
        await updateUserInquiryStatusInDb(env, body.inquiryId || body.id || '', body.status || 'resolved');
      } else if (action === 'delete_inquiry') {
        await deleteUserInquiryInDb(env, body.inquiryId || body.id || '', '');
      } else if (action === 'clear_inquiries') {
        await deleteUserInquiryInDb(env, '', body.scope || 'resolved');
      } else if (action === 'delete' && body.id) {
        await deleteShellLetterArchiveInDb(env, body.id || '', false);
      } else if (action === 'clear_reported') {
        await deleteShellLetterArchiveInDb(env, '', true);
      }

      if (action === 'reset_visitors' || action === 'kick' || action === 'ban_user') {
        if (action === 'reset_visitors') {
          await resetDailyVisitorsInDb(env, getKstDateKey(), body.scope || 'today');
        }
        const doKickBody =
          action === 'ban_user'
            ? Object.assign({}, body, { action: 'kick', isBan: true })
            : action === 'reset_visitors'
              ? { action: 'reset_visitors' }
              : body;
        await Promise.all(
          CHANNEL_DEFS.map(async ch => {
            try {
              const cid = env.ROOMS.idFromName(ch.id);
              const cstub = env.ROOMS.get(cid);
              await cstub.fetch('https://internal/internal/admin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(doKickBody)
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
      const skipAggregation = Boolean(body.skipAggregation);
      const id = env.ROOMS.idFromName(rawRoom);
      const stub = env.ROOMS.get(id);
      const isGlobalAdminAct =
        action === 'reset_visitors' ||
        action === 'kick' ||
        action === 'ban_user' ||
        action === 'unban_user' ||
        action === 'delete_report' ||
        action === 'clear_reports' ||
        action === 'resolve_inquiry' ||
        action === 'delete_inquiry' ||
        action === 'clear_inquiries';
      const doRes = await stub.fetch('https://internal/internal/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isGlobalAdminAct ? { action: 'list', room: rawRoom } : Object.assign({}, body, { room: rawRoom }))
      });
      const data = await doRes.json();

      if (skipAggregation) {
        return Response.json(data, { status: doRes.status, headers: corsHeaders(origin, env) });
      }

      // 전 채널(1~5) 실시간 접속자 목록·토큰 통합 조회
      const allOnlineTokens = new Set(Array.isArray(data.onlineTokens) ? data.onlineTokens : []);
      const allOnlinePeers = Array.isArray(data.onlinePeers)
        ? data.onlinePeers.map(p => Object.assign({ room: rawRoom }, p))
        : [];
      await Promise.all(
        CHANNEL_DEFS.filter(ch => ch.id !== rawRoom).map(async ch => {
          try {
            const cid = env.ROOMS.idFromName(ch.id);
            const cstub = env.ROOMS.get(cid);
            const r = await cstub.fetch('https://internal/internal/admin', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'list', room: ch.id })
            });
            const cd = await r.json();
            if (Array.isArray(cd.onlineTokens)) {
              cd.onlineTokens.forEach(t => allOnlineTokens.add(t));
            }
            if (Array.isArray(cd.onlinePeers)) {
              cd.onlinePeers.forEach(p => allOnlinePeers.push(Object.assign({ room: ch.id }, p)));
            }
          } catch (e) {}
        })
      );
      data.onlineTokens = Array.from(allOnlineTokens);
      data.onlinePeers = allOnlinePeers;
      data.onlineCount = Math.max(Number(data.onlineCount) || 0, allOnlinePeers.length);

      const [dbStats, repAndBan, userInquiries, archivedLetters] = await Promise.all([
        getAdminDbStats(env, 30, data.onlineTokens),
        listUserReportsAndBansInDb(env),
        listUserInquiriesInDb(env, 200),
        listShellLettersArchiveInDb(env, 300)
      ]);
      if (dbStats && typeof dbStats.todayVisitors === 'number' && typeof data.todayCount === 'number') {
        dbStats.todayVisitors = Math.max(dbStats.todayVisitors, action === 'reset_visitors' ? 0 : data.todayCount);
      }
      if (dbStats && Array.isArray(dbStats.recentVisitors) && Array.isArray(allOnlinePeers) && allOnlinePeers.length > 0) {
        const liveByKey = new Map();
        for (const lp of allOnlinePeers) {
          if (!lp) continue;
          const ck = buildCanonicalVisitorKey(lp.userId || '', lp.anonymousId || '', lp.visitTokenFull || '');
          if (ck) liveByKey.set(ck, lp);
          if (lp.visitTokenFull) liveByKey.set(String(lp.visitTokenFull), lp);
          if (lp.userId) liveByKey.set(`uid:${lp.userId}`, lp);
          if (lp.anonymousId) liveByKey.set(`anon:${lp.anonymousId}`, lp);
        }
        for (const rv of dbStats.recentVisitors) {
          if (!rv) continue;
          const matchedLive =
            liveByKey.get(rv.visitTokenFull) ||
            (rv.userId && liveByKey.get(`uid:${rv.userId}`)) ||
            (rv.anonymousId && liveByKey.get(`anon:${rv.anonymousId}`)) ||
            null;
          if (matchedLive) {
            rv.isOnline = true;
            if (matchedLive.lastAction) rv.lastAction = matchedLive.lastAction;
            if (matchedLive.activitySummary) rv.activitySummary = matchedLive.activitySummary;
          }
        }
      }
      data.stats = dbStats;
      data.userReports = (repAndBan && repAndBan.userReports) || [];
      data.bannedUsers = (repAndBan && repAndBan.bannedUsers) || [];
      data.userInquiries = Array.isArray(userInquiries) ? userInquiries : [];
      data.archivedLetters = Array.isArray(archivedLetters) ? archivedLetters : [];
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
      if (isAutomatedBotRequest(request)) {
        return new Response('Bot ignored', { status: 204, headers: corsHeaders(origin, env) });
      }
      _channelSnapshotCache.at = 0;
      let rawRoom = (url.searchParams.get('room') || 'island-1')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32) || 'island-1';
      if (rawRoom.startsWith('island-') && !CHANNEL_DEFS.some(c => c.id === rawRoom)) {
        rawRoom = 'island-1';
      }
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
      Promise.allSettled([
        pushLiveCountToMetamoa(env),
        pruneOldOperationalDataInDb(env)
      ])
    );
  }
};
