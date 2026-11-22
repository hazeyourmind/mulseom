// 물섬(MULSEOM) 카톡·SNS 초대 링크 동적 OG 미리보기 미들웨어 (v520)
// - OG 미리보기 크롤러 봇(또는 ?og_preview=1) 요청일 때만 HTMLRewriter로 메타 태그를 개인화하고, 실제 유저(카톡 인앱 브라우저 포함)는 즉시 통과합니다.

const SOCIAL_PREVIEW_BOT_RE = /(?:kakaotalk-scrap|facebookexternalhit|facebot|twitterbot|discordbot|slackbot|line-poker|line\/|telegrambot|whatsapp|yeti|naverbot|googlebot|bingbot|applebot|linkedinbot|pinterest|embedly|quora link preview|outbrain|vkshare|skypeuripreview|meta-externalagent)/i;

function isSocialPreviewBot(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return SOCIAL_PREVIEW_BOT_RE.test(userAgent);
}

function sanitizeOwnerName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>'"`&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export async function onRequest(context) {
  const { request, next } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return next();
  }

  const url = new URL(request.url);
  if (url.pathname !== '/' && url.pathname !== '/index.html') {
    return next();
  }

  const ua = request.headers.get('User-Agent') || '';
  const forceOgPreview = url.searchParams.get('og_preview') === '1';
  if (!forceOgPreview && !isSocialPreviewBot(ua)) {
    return next();
  }

  // 1) 프라이빗 해변 초대 링크 (?beach=닉네임)
  // 2) 우파 릴스·공유 다이렉트 링크 (?upa=1, 구 ?fortune= 폴백 포함)
  // 3) 파도 조개편지 (?shell=1) / 친구 초대 (?inv=코드)
  let pageTitle = '';
  let ogTitle = '';
  let ogDesc = '';
  let shareUrl = '';

  const rawBeach = url.searchParams.get('beach');
  const rawFortune = url.searchParams.get('fortune');
  const rawUpa = url.searchParams.get('upa');
  const rawShell = url.searchParams.get('shell') || url.searchParams.get('letter');
  const rawInv = url.searchParams.get('inv');
  const cleanInv = String(rawInv || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const invQuery = cleanInv.length >= 4 ? `&inv=${encodeURIComponent(cleanInv)}` : '';

  if (rawBeach) {
    const ownerName = sanitizeOwnerName(rawBeach);
    if (!ownerName) {
      return next();
    }
    pageTitle = `${ownerName}님의 비밀 해변 — 물섬 (MULSEOM)`;
    ogTitle = `🌊 ${ownerName}님의 비밀 해변에 초대받았어요!`;
    ogDesc = `설치 없이 3초 만에 입수 ✨ ${ownerName}님이 꾸민 프라이빗 해변에 놀러 가서 아기 물고기를 만나고 조개편지를 남겨보세요.`;
    shareUrl = `${url.origin}/?beach=${encodeURIComponent(ownerName)}${invQuery}`;
  } else if (rawShell) {
    pageTitle = '파도 조개편지 — 물섬 (MULSEOM)';
    ogTitle = '🐚 바다에 고민을 띄웠더니 모르는 사람에게 답장이 왔다 — 물섬';
    ogDesc = '설치 없이 3초 만에 입수 🌊 해변에 마음을 띄워두면 파도를 타고 따뜻한 익명 답장이 돌아와요.';
    shareUrl = `${url.origin}/?shell=1${invQuery}`;
  } else if (rawUpa && rawUpa.toLowerCase() === 'daily') {
    pageTitle = '점술사 우파의 오늘의 바다 운세 — 물섬 (MULSEOM)';
    ogTitle = '🔮 점술사 우파의 오늘의 바다 운세 — 물섬';
    ogDesc = '매일 자정 바뀌는 나만의 사주 바다 운세 🫧 오늘의 물결 지수와 행운의 색, 한 줄 처방을 우파에게 물어보세요!';
    shareUrl = `${url.origin}/?upa=daily${invQuery}`;
  } else if (rawUpa || rawFortune) {
    pageTitle = '점술사 우파의 전생 바다 궁합 — 물섬 (MULSEOM)';
    ogTitle = '🔮 점술사 우파의 전생 바다 궁합 — 물섬';
    ogDesc = '설치 없이 3초 만에 입수 🫧 해변의 분홍 우파루파 점술사 우파에게 전생 바다생물과 궁합을 물어보세요!';
    shareUrl = `${url.origin}/?upa=1${invQuery}`;
  } else if (cleanInv.length >= 4) {
    pageTitle = '친구의 물섬 초대장 — 물섬 (MULSEOM)';
    ogTitle = '🌊 친구가 물섬 바다로 초대했어요! 지금 들어오면 환영 선물 ✨';
    ogDesc = '설치 없이 3초 만에 입수 🫧 파도 소리 들으며 나만의 해변과 물고기를 키우고, 친구와 함께 별모래 환영 선물도 받아보세요.';
    shareUrl = `${url.origin}/?inv=${encodeURIComponent(cleanInv)}`;
  } else {
    return next();
  }

  const response = await next();
  const contentType = response.headers.get('Content-Type') || '';
  if (!contentType.toLowerCase().includes('text/html')) {
    return response;
  }

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(pageTitle);
      }
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', ogDesc);
      }
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', shareUrl);
      }
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', ogTitle);
      }
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', ogDesc);
      }
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', ogTitle);
      }
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', ogDesc);
      }
    });

  const rewritten = rewriter.transform(response);

  const headers = new Headers(rewritten.headers);
  headers.set('Cache-Control', 'no-cache, must-revalidate');
  headers.set('Vary', 'User-Agent');
  return new Response(rewritten.body, {
    status: rewritten.status,
    statusText: rewritten.statusText,
    headers
  });
}
