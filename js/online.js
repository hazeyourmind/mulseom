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

  // 1) 클라이언트 욕설·비속어·초성 약어·우회 표현 통합 차단 필터 (서버 server/src/chat-filter.js 와 동일 기준)
  var INVISIBLE_CHARS = /[\u0000-\u001F\u007F\u115F\u1160\u200B-\u200F\u2028-\u202F\u3164\uFEFF\uFFA0]/g;

  var SAFE_PATTERNS = [
    /바다물개|점박이물개|물개|진주조개|조개|가리비|꽃게|대게|멍게|성게|무지개|번개|안개|날개|베개|덮개|집게|마개|고개|소개|공개|전개|단계|경계|통계|설계|시계|기계|세계|두개|세개|네개|몇개|한개|여러개/g,
    /(?:다시|혹시|역시|잠시|동시|즉시|일시|임시|상시|수시|정시|표시|도시|접시|입시|공시|전시|출시|택시|낚시|원시|무시|개시|몇시|[0-9]+시|시)\s*발(?:견|생|전|표|매|송|걸|자|딛|언|휘|동|효|화|달|육|굴|령|포|사|주|착|판|행|점|역)/g,
    /(?:다시|혹시|역시|잠시|동시|즉시|일시|임시|상시|수시|정시|표시|도시|접시|입시|공시|전시|출시|택시|낚시|원시|무시|개시|날씨|아저씨|아가씨|몇시|[0-9]+시)\s*바(?:다|닷|람|닥|위|로|른|보|쁜|빠|꾸|꿔|뀌|꼈|지|구니|늘|퀴)/g,
    /시바견|시바스|까치발|맨발|발걸음|애비뉴|미니미|야스민|재스민|자스민/g,
    /(?:가|해|와|나|써|봐|입어|먹어|들어|물어|찾아|알아|살펴|바라|쳐다|돌아|지켜|만나|걸어|만져|키워|꾸며|던져|주워|놓아|열어|눌러|타|놀아|쉬어|헤엄쳐|잠수해|구경해)\s*보지/g,
    /보지\s*(?:마|말|않|못|만|요|그래|도|는|를)/g,
    /(?:정|홍|화|속|일|주|월|신|특|회|사|학|교|문)보지/g,
    /(?:잠|잠을|일찍|늦게|혼자|같이|함께|잘|푹|그만|더|안)\s*자지/g,
    /자지\s*(?:마|말|않|못|만|요|그래|도|러)/g,
    /(?:불|소리|음악|화면|조명|전원|촛불|거품|파도)[이가은는도]?\s*꺼져/g,
    /(?:가방|주머니|모래|서랍|바닥|상자)[을를도]?\s*뒤져/g,
    /ㅗㅜㅑ/g
  ];

  var SAFE_JAMO_GREETING = /([ㄱ-ㅎ]?)(ㄱㅅ|ㄳ|ㅈㅅ|ㅅㄱ|ㅊㅋ|ㅂㅂ|ㅎㅇ|ㅇㅈ|ㄹㅇ|ㅇㅋ|ㅈㅈ|ㅇㄷ|ㄱㄷ|ㅍㅇㅌ)(?![ㄱ-ㅎ])/g;

  var KOR_BAD_WORDS = [
    '시발', '씨발', '시바', '씨바', '시빨', '씨빨', '시팔', '씨팔', '십팔', '십발', '씹발', '씹팔',
    '쓰발', '쓰바', '슈발', '슈바', '쉬발', '쉬바', '쉬팔', '샤발', '샤바', '시벌', '씨벌', '시불', '씨불',
    '시부럴', '씨부럴', '시부랄', '씨부랄', '시방새', '씨방새', '시밸', '씨밸', '시봘', '씨봘',
    '띠발', '띠바', '찌발', '쒸발', '쒸바', '썅', '쌍놈', '쌍년', '쌍것', '썅것',
    '씹새', '씹년', '씹놈', '씹련', '썅련', '개련', '씹할', '씹탱', '씹창', '시뱅', '씨뱅',
    '병신', '븅신', '빙신', '병쉰', '븅쉰', '빙쉰', '뷩신', '붱신', '벵신', '뱅신', '병딱', '등신', '머저리',
    '빡대가리', '빡대갈', '돌대가리', '대가리깨', '대가리박', '뚝배기깨', '무뇌충', '저능아', '정박아', '지체아', '애자새끼',
    '장애년', '장애놈', '장애새끼', '장애인새끼', '찐따새끼', '찐따년', '찐따놈',
    '미친놈', '미친년', '미친새', '미친개', '미친것', '미친자', '미친련', '또라이', '돌아이', '똘아이',
    '개새끼', '개새기', '개색기', '개색끼', '개세끼', '개세이', '개쉐끼', '개쉐이', '개쉐리', '개쇄끼', '개쌔끼', '개자슥',
    '새꺄', '새끼야', '색꺄', '색끼', '샠기', '샠끼', '쉐끼', '쉐키', '쇄끼',
    '개썅', '개년', '개놈', '개자식', '개지랄', '개소리', '개수작', '개같은', '개같네', '개같다',
    '씨새끼', '씹새끼', '호로새끼', '호로자식', '후레자식', '후래자식', '잡놈', '잡년', '썅년', '썅놈',
    '양아치새끼', '쓰레기새끼', '버러지새끼', '구더기새끼', '육시럴', '육실할', '우라질',
    '좆', '좇같', '좇나', '좇까', '좇밥', '좇망',
    '존나', '졸라', '존내', '존니', '조온나',
    '지랄', '지롤', '지럴', '염병', '옘병', '엠병', '엿먹어', '엿이나',
    '닥쳐', '닥치셈', '아가리', '입닥쳐', '입싸물', '주둥아리',
    '꺼져', '꺼지셈', '뒤져', '뒤질래', '디져', '디질래', '뒈져', '뒈질래',
    '죽어라', '나가죽어', '패죽이', '쳐죽이', '찢어죽이', '자살해', '재기해', '목매달',
    '느금', '느금마', '느금빠', '느개비', '느검마', '느그애미', '느그애비', '느그엄마', '느그아빠',
    '니애미', '니애비', '니엄마', '니아빠', '니미', '니미럴', '니기미', '애미', '애비', '노애미', '노애비', '엠창', '앰창',
    '고아새끼', '고아년', '고아놈',
    '보지', '자지', '뷰지', '쥬지', '보짓', '자짓', '개보지', '개자지', '씹보지', '왕자지', '보전깨', '부랄', '불알', '고추빨',
    '클리토리스', '야동', '포르노', '폰허브', '섹스', '쎅스', '색스', '섻스', '야스', '성교', '성매매',
    '강간', '성폭행', '성추행', '강제추행', '윤간', '수간', '근친상간', '조건만남', '조건녀', '원조교제', '오피걸', '업소녀', '키스방', '룸살롱',
    '창녀', '창년', '창놈', '걸레년', '걸레새끼', '걸레같은', '화냥년', '갈보', '매춘부', '창부',
    '떡치자', '떡칠래', '원나잇', '섹파', '자위행위', '딸딸이', '딸치', '정액', '질내사정', '딜도', '오나홀', '페니스', '바기나',
    '꼴리네', '꼴린다', '꼴림', '발정난', '몰카충', '로리충', '페도충',
    '한남충', '한녀충', '피싸개', '김치녀', '된장녀', '맘충', '틀딱', '급식충', '일베충', '메갈', '워마드', '페미년',
    '보슬아치', '자박꼼', '삼일한', '퐁퐁남', '홍어새끼', '전라디언', '경상디언', '운지',
    '짱깨', '쪽바리', '섬짱깨', '깜둥이', '똥꼬충', '게이새끼', '레즈년',
    'ㅅㅂ', 'ㅆㅂ', 'ㅅㅃ', 'ㅆㅃ', 'ㅅㅂㄹㅁ', 'ㅅㅂㄹㅇ', 'ㅆㅂㄹㅇ', 'ㅅㅂㄴ', 'ㅆㅂㄴ', 'ㅅㅂㄹ', 'ㅆㅂㄹ',
    'ㅅㅂ놈', 'ㅆㅂ놈', 'ㅅㅂ년', 'ㅆㅂ년', 'ㅅㅂ새', 'ㅆㅂ새',
    '시ㅂ', '씨ㅂ', 'ㅅ발', 'ㅆ발', 'ㅅ바', 'ㅆ바', 'ㅅ팔', 'ㅆ팔', '십ㅂ', '人ㅂ',
    'ㅂㅅ', 'ㅄ', 'ㅂ人', '병ㅅ', 'ㅂ신', '븅ㅅ', '빙ㅅ', 'ㅂ쉰', 'ㅂㅅㅅㄲ', 'ㅄㅅㄲ', 'ㅂㅅ년', 'ㅂㅅ놈',
    'ㅈㄴ', '존ㄴ', 'ㅈ나', 'ㅈ내', '졸ㄹ', 'ㅈ노잼', 'ㅈ망겜',
    'ㅈㄹ', '지ㄹ', 'ㅈ랄', 'ㅈ롤', 'ㄱㅈㄹ', '개ㅈㄹ',
    'ㅈ같', '개ㅈ같', 'ㅈ까', 'ㅈ밥', 'ㅈ망', 'ㅈ됐', 'ㅈ되', 'ㅈ됬', 'ㅈ빠', 'ㅈ털', 'ㅈ탱', 'ㅈ집',
    'ㅁㅊ', 'ㅁㅊㄴ', 'ㅁㅊㅅㄲ', 'ㅁ친', '미ㅊ',
    'ㅅㄲ', 'ㅆㄲ', 'ㄱㅅㄲ', 'ㅆㅅㄲ', '개ㅅㄲ', '씹ㅅㄲ', '씨ㅅㄲ', '미친ㅅㄲ', '병신ㅅㄲ',
    'ㄱ소리', '개ㅅㄹ',
    'ㄴㄱㅁ', 'ㄴㄱㅂ', '느ㄱㅁ', 'ㄴ금마', 'ㄴ개비', 'ㄴ애미', 'ㄴ애비', 'ㄴ미', '애ㅁ', '애ㅂ', 'ㅇㅁ뒤진', 'ㅇㅂ뒤진', '엠ㅊ', '앰ㅊ',
    '염ㅂ', '옘ㅂ', '보ㅈ', '자ㅈ', 'ㅂㅈ', '섹ㅅ', '쎅ㅅ', 'ㅅ스', 'ㅅㅅ하자',
    '뻐큐', '뻑큐', '뻐킹', '퍼킹', '퍽유', 'ㅗ', '凸'
  ];

  var NUM_SLANG_PATTERNS = [
    /(?:시|씨|십|씹|ㅅ|ㅆ)\s*8/i,
    /\bc\s*8\b/i,
    /18\s*(?:놈|년|새|ㅅㄲ|색|세|련)/i
  ];

  var ENG_SUBSTRING_WORDS = [
    'fuck', 'fuxk', 'fvck', 'phuck', 'motherfucker', 'bullshit', 'bitch', 'sonofabitch',
    'asshole', 'bastard', 'dickhead', 'pussy', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'retard',
    'tlqkf', 'qudtls', 'whssk', 'wlfkf', 'rotorl', 'smrmawk', 'slaldml', 'qhwl', 'wkwl', 'tprtm', 'ajwjfl'
  ];

  var ENG_BOUNDARY_PATTERN = /\b(?:shit|dick|cock|ass|cum|wtf|stfu|gtfo|milf)\b/i;

  var KOR_SEP = '(?:[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]|[lI]){0,3}';
  function escapeChar(ch) {
    return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  var KOR_PATTERNS = KOR_BAD_WORDS.map(function (w) {
    return new RegExp(Array.from(w).map(escapeChar).join(KOR_SEP), 'gi');
  });
  var ENG_PATTERNS = ENG_SUBSTRING_WORDS.map(function (w) {
    return new RegExp(Array.from(w).map(escapeChar).join('[^a-zA-Z]{0,2}'), 'gi');
  });

  var CHOSEONG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JUNGSEONG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
  var JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JAMO_SPLIT_TRIGGER = /[ㄱ-ㅎ][^가-힣a-zA-Z]{0,2}[ㅏ-ㅣ]/;
  var JAMO_BAD_STEMS = [
    'ㅅㅣㅂㅏㄹ', 'ㅆㅣㅂㅏㄹ', 'ㅅㅣㅂㅏ', 'ㅆㅣㅂㅏ', 'ㅅㅣㅃㅏㄹ', 'ㅆㅣㅃㅏㄹ', 'ㅅㅣㅍㅏㄹ', 'ㅆㅣㅍㅏㄹ',
    'ㅂㅕㅇㅅㅣㄴ', 'ㅂㅠㅇㅅㅣㄴ', 'ㅂㅣㅇㅅㅣㄴ', 'ㄱㅐㅅㅐㄲㅣ', 'ㄱㅐㅅㅐㄱㅣ', 'ㅆㅣㅂㅅㅐ',
    'ㅈㅗㄴㄴㅏ', 'ㅈㅗㄹㄹㅏ', 'ㅈㅣㄹㅏㄹ', 'ㅇㅕㅁㅂㅕㅇ', 'ㄴㅡㄱㅡㅁ', 'ㄴㅣㅇㅐㅁㅣ', 'ㅇㅐㅁㅣ', 'ㅇㅐㅂㅣ',
    'ㅂㅗㅈㅣ', 'ㅈㅏㅈㅣ', 'ㅅㅔㄱㅅㅡ', 'ㅆㅔㄱㅅㅡ', 'ㅊㅏㅇㄴㅕ', 'ㄱㅓㄹㄹㅔ', 'ㅁㅣㅊㅣㄴ'
  ];

  function decomposeHangulToJamo(str) {
    var out = '';
    var chars = Array.from(str);
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var code = ch.charCodeAt(0);
      if (code >= 0xac00 && code <= 0xd7a3) {
        var offset = code - 0xac00;
        var cho = Math.floor(offset / 588);
        var jung = Math.floor((offset % 588) / 28);
        var jong = offset % 28;
        out += CHOSEONG[cho] + JUNGSEONG[jung] + JONGSEONG[jong];
      } else if (code >= 0x3131 && code <= 0x3163) {
        out += ch;
      }
    }
    return out;
  }

  function maskSafeWords(raw) {
    var s = String(raw || '')
      .replace(INVISIBLE_CHARS, '')
      .replace(/[\uFF01-\uFF5E]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      });
    if (typeof s.normalize === 'function') {
      s = s.normalize('NFC');
    }
    for (var i = 0; i < SAFE_PATTERNS.length; i++) {
      SAFE_PATTERNS[i].lastIndex = 0;
      s = s.replace(SAFE_PATTERNS[i], '〇');
    }
    s = s.replace(SAFE_JAMO_GREETING, function (full, before) {
      return before ? full : '〇';
    });
    return s;
  }

  function hasProfanity(text) {
    var raw = String(text || '');
    if (!raw.trim()) return false;

    var masked = maskSafeWords(raw);
    var i;
    for (i = 0; i < NUM_SLANG_PATTERNS.length; i++) {
      if (NUM_SLANG_PATTERNS[i].test(masked)) return true;
    }
    if (ENG_BOUNDARY_PATTERN.test(masked)) return true;

    for (i = 0; i < KOR_PATTERNS.length; i++) {
      KOR_PATTERNS[i].lastIndex = 0;
      if (KOR_PATTERNS[i].test(masked)) return true;
    }
    for (i = 0; i < ENG_PATTERNS.length; i++) {
      ENG_PATTERNS[i].lastIndex = 0;
      if (ENG_PATTERNS[i].test(masked)) return true;
    }

    if (JAMO_SPLIT_TRIGGER.test(masked)) {
      var jamoStream = decomposeHangulToJamo(masked);
      for (i = 0; i < JAMO_BAD_STEMS.length; i++) {
        if (jamoStream.indexOf(JAMO_BAD_STEMS[i]) >= 0) return true;
      }
    }
    return false;
  }

  function filterChatText(text) {
    var out = String(text || '');
    var flagged = hasProfanity(out);
    return { text: flagged ? '' : out, flagged: flagged };
  }

  G.ChatFilter = {
    hasProfanity: hasProfanity,
    filter: filterChatText,
    cleanName: function (name) {
      var s = String(name || '').replace(INVISIBLE_CHARS, '').trim();
      var sliced = Array.from(s).slice(0, 16).join('');
      if (!sliced || hasProfanity(sliced)) return '윤슬다이버';
      return sliced;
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

    if (!isEmote && sliced && hasProfanity(sliced)) {
      return {
        ok: false,
        blocked: true,
        reason: '욕설·비속어·약어는 채팅에 입력할 수 없어요 🫧'
      };
    }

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
        blocked: false,
        reason: duplicateSpam
          ? '같은 말은 잠시 뒤에 다시 보낼 수 있어요 🫧'
          : '조금만 천천히 이야기해 주세요 🫧'
      };
    }

    this._chatTimes.push(now);
    this._lastChatAt = now;
    if (!isEmote) this._lastChatText = sliced;

    if (this.isConnected()) {
      this._sendRaw({
        t: 'chat',
        text: sliced,
        emote: emote || 'wave',
        isEmote: Boolean(isEmote)
      });
    }

    return {
      ok: true,
      text: sliced,
      flagged: false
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
    var msgStr = item.message ? String(item.message).slice(0, 80) : '';
    if (msgStr && hasProfanity(msgStr)) return false;
    return this._sendRaw({
      t: 'shell_drop',
      id: item.id || '',
      kindIndex: Number(item.kindIndex) || 0,
      x: round2(item.x),
      z: round2(item.z),
      rotY: round2(item.rotY),
      message: msgStr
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
