// 물섬(MULSEOM) 카톡·SNS 초대 링크 및 다국어(ko/en/ja) 동적 OG 미리보기 미들웨어 (v613)
// - OG 미리보기 크롤러 봇(또는 ?og_preview=1) 요청일 때만 HTMLRewriter로 메타 태그를 개인화·다국어화하고, 실제 유저(카톡 인앱 브라우저 포함)는 즉시 통과합니다.
// - 언어는 Accept-Language 헤더를 추정하지 않고 오직 ?lang= 쿼리만 기준으로 판별합니다.

const SOCIAL_PREVIEW_BOT_RE = /(?:kakaotalk-scrap|facebookexternalhit|facebot|twitterbot|discordbot|slackbot|line-poker|line\/|telegrambot|whatsapp|yeti|naverbot|googlebot|bingbot|applebot|linkedinbot|pinterest|embedly|quora link preview|outbrain|vkshare|skypeuripreview|meta-externalagent)/i;
const OG_IMAGE_VER = '613';

function isSocialPreviewBot(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return SOCIAL_PREVIEW_BOT_RE.test(userAgent);
}

function parseQueryLang(url) {
  const raw = String(url.searchParams.get('lang') || '').trim().toLowerCase();
  if (raw === 'en' || raw.startsWith('en-') || raw.startsWith('en_')) return 'en';
  if (raw === 'ja' || raw.startsWith('ja-') || raw.startsWith('ja_')) return 'ja';
  return 'ko';
}

function sanitizeOwnerName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>'"`&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

function appendLangParam(rawUrl, lang) {
  if (lang !== 'en' && lang !== 'ja') return rawUrl;
  return `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}lang=${lang}`;
}

export async function onRequest(context) {
  const { request, next } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return next();
  }

  const url = new URL(request.url);
  const cleanPath = url.pathname.replace(/\/+$/, '') || '/';
  if (
    cleanPath === '/asmr' ||
    cleanPath === '/asmr.html' ||
    cleanPath === '/guide' ||
    cleanPath === '/guide.html'
  ) {
    const dest = new URL('/', url.origin);
    const qLang = parseQueryLang(url);
    if (qLang === 'en' || qLang === 'ja') {
      dest.searchParams.set('lang', qLang);
    }
    return Response.redirect(dest.toString(), 301);
  }
  const isUpaPath = url.pathname === '/upa' || url.pathname === '/upa.html';
  if (url.pathname !== '/' && url.pathname !== '/index.html' && !isUpaPath) {
    return next();
  }

  const ua = request.headers.get('User-Agent') || '';
  const forceOgPreview = url.searchParams.get('og_preview') === '1';
  if (!forceOgPreview && !isSocialPreviewBot(ua)) {
    return next();
  }

  const lang = parseQueryLang(url);
  const isEn = lang === 'en';
  const isJa = lang === 'ja';
  const ogLocale = isEn ? 'en_US' : (isJa ? 'ja_JP' : 'ko_KR');
  const ogImage = isEn
    ? `${url.origin}/assets/og-thumbnail-en.png?v=${OG_IMAGE_VER}`
    : (isJa
      ? `${url.origin}/assets/og-thumbnail-ja.png?v=${OG_IMAGE_VER}`
      : `${url.origin}/assets/og-thumbnail.png?v=${OG_IMAGE_VER}`);
  const ogImageAlt = isEn
    ? 'MULSEOM — Your own little ocean · Dive in 3 sec, no install'
    : (isJa
      ? '水の島 (MULSEOM) — 波音が流れるちいさな海 · インストール不要・3秒で入場'
      : '물섬 (MULSEOM) — 파도 소리가 흐르는 나만의 작은 바다');

  // 1) 프라이빗 해변 초대 링크 (?beach=닉네임)
  // 2) 우파 릴스·공유 다이렉트 링크 (?upa=1, ?upa=daily, 구 ?fortune= 폴백 포함)
  // 3) 파도 조개편지 (?shell=1) / 친구 초대 (?inv=코드)
  // 4) 일반 다국어 링크 (?lang=en / ?lang=ja)
  let pageTitle = '';
  let ogTitle = '';
  let ogDesc = '';
  let shareUrl = '';

  const rawBeach = url.searchParams.get('beach');
  const rawFortune = url.searchParams.get('fortune');
  const rawUpa = url.searchParams.get('upa') || (isUpaPath ? (url.searchParams.get('tab') || '1') : null);
  const rawShell = url.searchParams.get('shell') || url.searchParams.get('letter');
  const rawInv = url.searchParams.get('inv');
  const cleanInv = String(rawInv || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const invQuery = cleanInv.length >= 4 ? `&inv=${encodeURIComponent(cleanInv)}` : '';

  if (rawBeach) {
    const ownerName = sanitizeOwnerName(rawBeach);
    if (!ownerName) {
      if (!isEn && !isJa) return next();
    } else {
      if (isEn) {
        pageTitle = `${ownerName}'s Secret Beach — MULSEOM`;
        ogTitle = `🌊 You're invited to ${ownerName}'s Secret Beach!`;
        ogDesc = `Dive in within 3 sec, no install ✨ Visit ${ownerName}'s private beach, meet baby fish, and leave a shell letter.`;
      } else if (isJa) {
        pageTitle = `${ownerName}さんの秘密のビーチ — 水の島 (MULSEOM)`;
        ogTitle = `🌊 ${ownerName}さんの秘密のビーチに招待されました！`;
        ogDesc = `インストール不要・3秒で入場 ✨ ${ownerName}さんが飾ったプライベートビーチでお魚に会い、貝殻の手紙を残してみませんか。`;
      } else {
        pageTitle = `${ownerName}님의 비밀 해변 — 물섬 (MULSEOM)`;
        ogTitle = `🌊 ${ownerName}님의 비밀 해변에 초대받았어요!`;
        ogDesc = `설치 없이 3초 만에 입수 ✨ ${ownerName}님이 꾸민 프라이빗 해변에 놀러 가서 아기 물고기를 만나고 조개편지를 남겨보세요.`;
      }
      shareUrl = appendLangParam(`${url.origin}/?beach=${encodeURIComponent(ownerName)}${invQuery}`, lang);
    }
  }

  if (!shareUrl && rawShell) {
    if (isEn) {
      pageTitle = 'Wave Shell Letter — MULSEOM';
      ogTitle = '🐚 Float a worry to the sea and receive a warm reply — MULSEOM';
      ogDesc = 'Dive in within 3 sec, no install 🌊 Drift your thoughts onto the beach and receive kind anonymous replies across the waves.';
    } else if (isJa) {
      pageTitle = '波の貝殻の手紙 — 水の島 (MULSEOM)';
      ogTitle = '🐚 海に悩みを流したら、知らない人からお返事が届いた — 水の島';
      ogDesc = 'インストール不要・3秒で入場 🌊 浜辺に気持ちを流しておくと、波に乗って温かい匿名のお返事が届きます。';
    } else {
      pageTitle = '파도 조개편지 — 물섬 (MULSEOM)';
      ogTitle = '🐚 바다에 고민을 띄웠더니 모르는 사람에게 답장이 왔다 — 물섬';
      ogDesc = '설치 없이 3초 만에 입수 🌊 해변에 마음을 띄워두면 파도를 타고 따뜻한 익명 답장이 돌아와요.';
    }
    shareUrl = appendLangParam(`${url.origin}/?shell=1${invQuery}`, lang);
  } else if (!shareUrl && rawUpa && rawUpa.toLowerCase() === 'daily') {
    if (isEn) {
      pageTitle = "Upa's Daily Ocean Fortune — MULSEOM";
      ogTitle = "🔮 Upa's Daily Ocean Fortune — MULSEOM";
      ogDesc = "Your daily ocean fortune refreshed at midnight 🫧 Ask Upa for today's tide index, lucky color, and gentle tip!";
    } else if (isJa) {
      pageTitle = '占い師ウパの今日の海みくじ — 水の島 (MULSEOM)';
      ogTitle = '🔮 占い師ウパの今日の海みくじ — 水の島';
      ogDesc = '毎日0時に変わるあなただけの海占い 🫧 今日の波指数とラッキーカラー、ひとこと処方をウパに聞いてみよう！';
    } else {
      pageTitle = '점술사 우파의 오늘의 바다 운세 — 물섬 (MULSEOM)';
      ogTitle = '🔮 점술사 우파의 오늘의 바다 운세 — 물섬';
      ogDesc = '매일 자정 바뀌는 나만의 사주 바다 운세 🫧 오늘의 물결 지수와 행운의 색, 한 줄 처방을 우파에게 물어보세요!';
    }
    const baseDailyPath = isUpaPath ? `${url.origin}/upa?tab=daily${invQuery}` : `${url.origin}/?upa=daily${invQuery}`;
    shareUrl = appendLangParam(baseDailyPath, lang);
  } else if (!shareUrl && (rawUpa || rawFortune)) {
    if (isEn) {
      pageTitle = "Upa's Past-Life Ocean Match — MULSEOM";
      ogTitle = "🔮 Upa's Past-Life Ocean Match — MULSEOM";
      ogDesc = 'Dive in within 3 sec, no install 🫧 Ask Upa the pink axolotl fortune-teller about your past-life sea creature and match!';
    } else if (isJa) {
      pageTitle = '占い師ウパの前世の海相性 — 水の島 (MULSEOM)';
      ogTitle = '🔮 占い師ウパの前世の海相性 — 水の島';
      ogDesc = 'インストール不要・3秒で入場 🫧 浜辺のピンクウーパールーパー占い師ウパに前世の海の生き物と相性を占ってもらおう！';
    } else {
      pageTitle = '점술사 우파의 전생 바다 궁합 — 물섬 (MULSEOM)';
      ogTitle = '🔮 점술사 우파의 전생 바다 궁합 — 물섬';
      ogDesc = '설치 없이 3초 만에 입수 🫧 해변의 분홍 우파루파 점술사 우파에게 전생 바다생물과 궁합을 물어보세요!';
    }
    const baseUpaPath = isUpaPath
      ? (invQuery ? `${url.origin}/upa?${invQuery.slice(1)}` : `${url.origin}/upa`)
      : `${url.origin}/?upa=1${invQuery}`;
    shareUrl = appendLangParam(baseUpaPath, lang);
  } else if (!shareUrl && cleanInv.length >= 4) {
    if (isEn) {
      pageTitle = "Friend's MULSEOM Invite — MULSEOM";
      ogTitle = '🌊 A friend invited you to MULSEOM! Claim your welcome gift ✨';
      ogDesc = 'Dive in within 3 sec, no install 🫧 Relax by the waves, raise your own fish, and claim a Starsand welcome gift together.';
    } else if (isJa) {
      pageTitle = 'お友だちからの水の島招待状 — 水の島 (MULSEOM)';
      ogTitle = '🌊 お友だちが水の島の海へ招待してくれました！今なら歓迎ギフト ✨';
      ogDesc = 'インストール不要・3秒で入場 🫧 波音を聴きながら自分だけのビーチとお魚を育てて、星の砂の歓迎プレゼントを受け取ろう。';
    } else {
      pageTitle = '친구의 물섬 초대장 — 물섬 (MULSEOM)';
      ogTitle = '🌊 친구가 물섬 바다로 초대했어요! 지금 들어오면 환영 선물 ✨';
      ogDesc = '설치 없이 3초 만에 입수 🫧 파도 소리 들으며 나만의 해변과 물고기를 키우고, 친구와 함께 별모래 환영 선물도 받아보세요.';
    }
    shareUrl = appendLangParam(`${url.origin}/?inv=${encodeURIComponent(cleanInv)}`, lang);
  } else if (!shareUrl && (isEn || isJa)) {
    if (isEn) {
      pageTitle = 'MULSEOM — Your Own Little Ocean';
      ogTitle = 'MULSEOM — Your own little ocean';
      ogDesc = 'Dive in within 3 sec, no install 🌊 Gather shimmering starsand, raise your fish buddy, and unwind on your own private beach.';
    } else {
      pageTitle = '水の島 (MULSEOM) — 波音が流れるちいさな海';
      ogTitle = '水の島 (MULSEOM) — 波音が流れるちいさな海';
      ogDesc = 'インストール不要・3秒で入場 🌊 きらめく星の砂を集めて、お魚の相棒と自分だけのプライベートビーチでひと休みしませんか。';
    }
    shareUrl = `${url.origin}/?lang=${lang}`;
  } else if (!shareUrl) {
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
    .on('meta[property="og:locale"]', {
      element(el) {
        el.setAttribute('content', ogLocale);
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
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', ogImage);
      }
    })
    .on('meta[property="og:image:alt"]', {
      element(el) {
        el.setAttribute('content', ogImageAlt);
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
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', ogImage);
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
