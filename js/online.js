/*
 * 물섬(MULSEOM) 실시간 메타버스 클라이언트 (js/online.js)
 * ---------------------------------------------------------------------------
 * 외부 라이브러리 없이 표준 브라우저 WebSocket + Fetch 만으로 동작합니다.
 * - 실제 접속자 수(Presence) 동기화
 * - 다른 다이버 캐릭터 위치·모션·비치타올 실시간 송수신
 * - 7종 지정 인사말('말하기') 및 모션 동기화
 * - 조개편지 6대 유해 요소 차단 · 도배 제한 · 24시간 자동 삭제 · 신고 및 운영자 관리
 */
(function () {
  'use strict';

  var G = (window.Game = window.Game || {});

  function t(key, vars, fallback) {
    if (typeof G.t === 'function') return G.t(key, vars, fallback);
    var text = typeof vars === 'string' ? vars : (fallback || key);
    if (vars && typeof vars === 'object') {
      text = String(text).replace(/\{(\w+)\}/g, function (_, k) {
        return vars[k] !== undefined ? String(vars[k]) : '';
      });
    }
    return text;
  }

  function getLocalizedChannelMeta(num, base) {
    var n = Math.max(1, Number(num) || 1);
    var fb = base || {};
    if (n === 1 || n === 2) {
      return {
        name: t('channel.ch' + n + '_name', fb.name || ('채널 ' + n)),
        shortLabel: t('channel.ch' + n + '_short', fb.shortLabel || ('채널 ' + n)),
        desc: t('channel.ch' + n + '_desc', fb.desc || '')
      };
    }
    return {
      name: t('channel.fallback_name', { num: n }, fb.name || ('채널 ' + n + ' · 윤슬 해변')),
      shortLabel: t('channel.fallback_short', { num: n }, fb.shortLabel || ('채널 ' + n)),
      desc: t('channel.fallback_desc', fb.desc || '바다 채널')
    };
  }

  var ALLOWED_SPEECH_PHRASES = [
    '안녕하세요!',
    '안녕히계세요~',
    '같이 바다 구경할래요?',
    '같이 여기 누울까요?',
    '네',
    '아니요',
    '고마워요!'
  ];
  var ALLOWED_SPEECH_SET = new Set(ALLOWED_SPEECH_PHRASES);
  G.ALLOWED_SPEECH_PHRASES = ALLOWED_SPEECH_PHRASES;

  var SHELL_TTL_MS = 72 * 60 * 60 * 1000;
  var SHELL_LETTER_COOLDOWN_MS = 20 * 1000;
  var SHELL_LETTER_WINDOW_MS = 10 * 60 * 1000;
  var SHELL_LETTER_MAX_PER_WINDOW = 5;
  G.SHELL_TTL_MS = SHELL_TTL_MS;

  // 1) 클라이언트 안전 필터 (서버 server/src/chat-filter.js 와 동일 기준)
  var INVISIBLE_CHARS = /[\u0000-\u001F\u007F\u115F\u1160\u200B-\u200F\u2028-\u202F\u3164\uFEFF\uFFA0]/g;

  var SAFE_PATTERNS = [
    /바다물개|점박이물개|물개|진주조개|조개|가리비|꽃게|대게|멍게|성게|무지개|번개|안개|날개|베개|덮개|집게|마개|고개|소개|공개|전개|단계|경계|통계|설계|시계|기계|세계|두개|세개|네개|몇개|한개|여러개/g,
    /고추장|고추참치|고추잠자리|고춧가루|고추가루|청양고추|풋고추|홍고추|실고추|건고추|꽈리고추/g,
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
    /ㅗㅜㅑ/g,
    /ㅂㅈㄷㄱ/g
  ];

  var SAFE_JAMO_GREETING = /([ㄱ-ㅎ]?)(?:ㄱㅅ|ㄳ|ㅈㅅ|ㅅㄱ|ㅊㅋ|ㅂㅂ|ㅎㅇ|ㅇㅈ|ㄹㅇ|ㅇㅋ|ㅈㅈ|ㅇㄷ|ㄱㄷ|ㅍㅇㅌ|ㅇㅇ|ㄴㄴ|ㄷㄷ){1,2}(?![ㄱ-ㅊㅌ-ㅍ])/g;

  var KOR_PROFANITY_WORDS = [
    '시발', '씨발', '시바', '씨바', '시빨', '씨빨', '시팔', '씨팔', '십팔', '십발', '씹발', '씹팔',
    '쓰발', '쓰바', '슈발', '슈바', '쉬발', '쉬바', '쉬팔', '샤발', '샤바', '시벌', '씨벌', '시불', '씨불',
    '시부럴', '씨부럴', '시부랄', '씨부랄', '시방새', '씨방새', '시밸', '씨밸', '시봘', '씨봘',
    '띠발', '띠바', '찌발', '쒸발', '쒸바', '썅', '쌍놈', '쌍년', '쌍것', '썅것',
    '씹새', '씹년', '씹놈', '씹련', '썅련', '개련', '씹할', '씹탱', '씹창', '시뱅', '씨뱅',
    '병신', '븅신', '빙신', '병쉰', '븅쉰', '빙쉰', '뷩신', '붱신', '벵신', '뱅신', '병딱', '등신', '머저리',
    '빡대가리', '빡대갈', '돌대가리', '대가리깨', '대가리박', '뚝배기깨', '무뇌충', '저능아', '정박아', '지체아', '애자새끼',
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
    '느금', '느금마', '느금빠', '느개비', '느검마', '느그애미', '느그애비', '느그엄마', '느그아빠',
    '니애미', '니애비', '니엄마', '니아빠', '니미', '니미럴', '니기미', '애미', '애비', '노애미', '노애비', '엠창', '앰창',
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
    '염ㅂ', '옘ㅂ', '뻐큐', '뻑큐', '뻐킹', '퍼킹', '퍽유', 'ㅗ', '凸'
  ];

  var KOR_SEXUAL_WORDS = [
    '보지', '자지', '뷰지', '쥬지', '보짓', '자짓', '개보지', '개자지', '씹보지', '왕자지', '보전깨', '부랄', '불알', '고환', '고추', '꼬추', '꺼추', '고츄', '꼬츄', '왕고추', '대물고추', '고추털', '꼬추털', '고추빨',
    '잦이', '봊이', '보쥐', '자쥐', '잠지', '짬지', '보지털', '자지털', '보짓물', '자짓물', '성기', '음경', '음부', '음모', '음순', '음핵', '클리',
    '클리토리스', '자궁', '성감대', '애액', '쿠퍼액', '유두', '젖꼭지', '찌찌', '젖탱', '젖통', '야동', '포르노', '폰허브', '섹스', '쎅스', '색스', '섻스', '야스', '성교', '성행위', '성매매',
    '강간', '성폭행', '성추행', '성희롱', '강제추행', '윤간', '수간', '근친상간', '조건만남', '조건녀', '원조교제', '오피걸', '업소녀', '키스방', '룸살롱',
    '창녀', '창년', '창놈', '걸레년', '걸레새끼', '걸레같은', '화냥년', '갈보', '매춘부', '창부',
    '떡치자', '떡칠래', '원나잇', '섹파', '자위', '자위행위', '자위하', '딸딸이', '딸치', '정액', '질내사정', '사정해', '콘돔', '러브젤', '딜도', '오나홀', '바이브레이터', '자위기구', '페니스', '바기나',
    '색녀', '음탕', '발정', '몽정', '절정', '오르가즘', '피스톤질', '후장', '똥구멍', '보지구멍', '조개빨', '조개핥', '고추넣', '고추끼', '고추박', '꼬추빨', '꼬추넣', '꼬추박',
    '꼴리네', '꼴린다', '꼴림', '발정난', '발정났', '음란', '변태새끼', '야한짓', '야한말', '몸캠', '영섹', '폰섹',
    '가슴만져', '엉덩이만져', '속옷보여', '팬티보여', '브라보여', '벗어봐', '벗겨주', '빨아줘', '핥아줘', '박아줘', '따먹고',
    '모텔가자', '호텔가자', '같이잘래', '자고갈래', '한번주라', '한번만주', '초대남', '초대녀', '스와핑', '일탈계', '일탈녀', '일탈남',
    '오프만남', '스폰해', '용돈줄게', '조건하', '보ㅈ', '자ㅈ', 'ㅂㅈ', '섹ㅅ', '쎅ㅅ', 'ㅅ스', 'ㅅㅅ하자'
  ];

  // 문맥형 은어·사물 인용 성희롱 정규식 (maskSafeWords 이전에 원본 정규화 문자열에서 최우선 검사)
  var CONTEXTUAL_SEXUAL_PATTERNS = [
    // 0) 별명·물고기 이름·짧은 문구에서도 '조개'를 성기 은어로 악용한 복합어 즉시 차단 ('진주조개', '달빛진주조개', '바다조개' 등 정상 어휘는 통과)
    /(?:니|네|내|너의|언니|누나|여친|여자|암컷|야한|젖은|축축한|끈적한|벌린|홍합)\s*조개|조개\s*(?:구멍|살|속살|물|즙|털|냄새|맛|보여|벌려|열어|만져|빨|핥|박|쑤시|비비|끼우|끼워|넣)/,
    // 1) '조개/구멍/동굴/보석/가랑이/사타구니/다리사이/속옷/팬티/그곳' + 성적 삽입·접촉·노출 행위 결합
    /(?:조개|구멍|동굴|가랑이|사타구니|다리\s*사이|속옷|팬티|그곳)[을를에다속안도만좀]*\s*(?:끼우|끼워|끼고|넣어|넣고|넣을|넣자|박아|박고|박자|박을|쑤셔|쑤시|비벼|비비|문질|문지르|찔러|찌르|꽂아|꽂고|벌려|벌리|열어|만져|만지|주물|주무르|핥아|핥고|핥자|빨아|빨고|빨자|물고|먹고|적셔|적시|젖었|젖은|축축|싸고|싸주|싸줄|사정|삽입)/,
    // 2) 상대방 인칭('니/네/너/너의/그쪽/누나/언니/여친/여자/아기') + '조개/구멍/가랑이/사타구니/속옷/팬티' + 성희롱 서술/요구
    /(?:니|네|너|너의|그쪽|누나|언니|여친|여자)\s*(?:조개|구멍|가랑이|사타구니|다리\s*사이|속옷|팬티)\s*(?:에|를|을|좀|보여|보자|벌려|열어|만져|핥|빨|끼우|끼워|넣|박|쑤시|비비|맛|냄새)/,
    // 3) 남성 성기 은어('고추/꼬추/꺼추/고츄/꼬츄/대물/몽둥이/방망이/막대기/소시지/바나나/기둥') + 인칭 소유 또는 성적 행위 결합
    /(?:내|제|니|네|너의|남자|오빠|아저씨)\s*(?:고추(?!장|참치|잠자리|가루)|꼬추|꺼추|고츄|꼬츄|대물|몽둥이|방망이|막대기|소시지|바나나)/,
    /(?:고추(?!장|참치|잠자리|가루)|꼬추|꺼추|고츄|꼬츄)[가을를에로도만좀]*\s*(?:끼우|끼워|끼고|넣어|넣고|넣을|넣자|박아|박고|박자|쑤셔|쑤시|비벼|비비|문질|만져|만지|주물|보여|보자|빨아|빨고|빨자|핥아|핥고|물어|물고|세우|세워|섰|서네|크지|작지|꺼내|흔들|비벼|찔러|꽂아|싸고|싸주)/,
    /(?:소시지|바나나|막대기|방망이|몽둥이|기둥)[을를에로]*\s*(?:끼우|끼워|넣어|넣고|박아|박고|쑤셔|쑤시|비벼|비비|빨아|빨고|핥아|핥고|물어|물고|꽂아)/,
    // 4) '조개/구멍/보석'과 '고추/꼬추/꺼추/소시지/바나나/막대기/방망이/몽둥이/기둥/손가락/혀'가 한 문장에 동시 등장하는 성적 은유
    /(?:조개|구멍|동굴|가랑이|사타구니).*(?:고추(?!장|참치|잠자리|가루)|꼬추|꺼추|고츄|꼬츄|소시지|바나나|막대기|방망이|몽둥이|기둥|손가락|혀)/,
    /(?:고추(?!장|참치|잠자리|가루)|꼬추|꺼추|고츄|꼬츄|소시지|바나나|막대기|방망이|몽둥이).*(?:조개|구멍|동굴|가랑이|사타구니|입에|입속)/,
    // 5) 신체 부위('가슴/젖/찌찌/엉덩이/궁둥이/골반/허벅지/사타구니/가랑이/유두/젖꼭지') + 성희롱 행위 결합
    /(?:젖꼭지|유두|클리|음핵|성기|음경|음부|자궁|애액|쿠퍼액)/,
    /(?:가슴|젖|찌찌|엉덩이|궁둥이|골반|허벅지|사타구니|가랑이)[을를이가도좀]*\s*(?:만져|만지|주물|주무르|빨아|빨고|핥아|핥고|보여|보자|비벼|비비|박아|박고|때려|찰지게|벌려|열어|키스|뽀뽀)/,
    // 6) 직접적인 성적 행위 요구/묘사 구문 (우회 띄어쓰기·어미 대응)
    /(?:다리를?\s*벌려|다리\s*벌리|팬티\s*벗|속옷\s*벗|옷\s*벗어|벗고\s*자자|같이\s*자자|하룻밤\s*자자|모텔\s*가자|신음\s*소리|야한\s*짓|야한\s*말|성관계|몸\s*섞|살\s*섞)/
  ];

  var KOR_HARASSMENT_WORDS = [
    '한남충', '한녀충', '피싸개', '김치녀', '된장녀', '맘충', '틀딱', '틀딱충', '급식충', '일베충', '메갈', '워마드', '페미년',
    '보슬아치', '자박꼼', '삼일한', '퐁퐁남', '홍어새끼', '전라디언', '경상디언', '운지',
    '짱깨', '쪽바리', '섬짱깨', '깜둥이', '똥꼬충', '게이새끼', '레즈년',
    '장애년', '장애놈', '장애새끼', '장애인새끼', '찐따새끼', '찐따년', '찐따놈', '고아새끼', '고아년', '고아놈',
    '죽어라', '나가죽어', '패죽이', '쳐죽이', '때려죽이', '찢어죽이', '자살해', '재기해', '목매달', '투신해', '자해해',
    '칼부림', '살인예고', '신상털', '스토킹', '왕따시', '돼지년', '돼지놈', '몰카충', '로리충', '페도충', '여미새', '남미새'
  ];

  var NUM_SLANG_PATTERNS = [
    /(?:시|씨|십|씹|ㅅ|ㅆ)\s*8/i,
    /\bc\s*8\b/i,
    /18\s*(?:놈|년|새|ㅅㄲ|색|세|련)/i
  ];

  var ENG_PROFANITY_WORDS = [
    'fuck', 'fuxk', 'fvck', 'phuck', 'motherfucker', 'bullshit', 'bitch', 'sonofabitch',
    'asshole', 'bastard', 'dickhead', 'cunt', 'nigger', 'nigga', 'faggot', 'retard',
    'tlqkf', 'qudtls', 'whssk', 'wlfkf', 'rotorl', 'smrmawk', 'slaldml', 'ajwjfl'
  ];

  var ENG_SEXUAL_WORDS = [
    'pussy', 'whore', 'slut', 'pornhub', 'onlyfans', 'hentai', 'blowjob', 'handjob', 'fetish', 'bdsm',
    'qhwl', 'wkwl', 'tprtm'
  ];

  var ENG_BOUNDARY_PROFANITY = /\b(?:shit|wtf|stfu|gtfo|ass)\b/i;
  var ENG_BOUNDARY_SEXUAL = /\b(?:sex|porn|nude|nsfw|dick|cock|cum|boobs|penis|vagina|horny|milf|rape)\b/i;

  var KOR_SEP = '(?:[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]|[lI]){0,3}';
  function escapeChar(ch) {
    return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function buildKorPatterns(words) {
    return words.map(function (w) {
      return new RegExp(Array.from(w).map(escapeChar).join(KOR_SEP), 'gi');
    });
  }
  function buildEngPatterns(words) {
    return words.map(function (w) {
      return new RegExp(Array.from(w).map(escapeChar).join('[^a-zA-Z]{0,2}'), 'gi');
    });
  }

  var KOR_PROFANITY_PATTERNS = buildKorPatterns(KOR_PROFANITY_WORDS);
  var KOR_SEXUAL_PATTERNS = buildKorPatterns(KOR_SEXUAL_WORDS);
  var KOR_HARASSMENT_PATTERNS = buildKorPatterns(KOR_HARASSMENT_WORDS);
  var ENG_PROFANITY_PATTERNS = buildEngPatterns(ENG_PROFANITY_WORDS);
  var ENG_SEXUAL_PATTERNS = buildEngPatterns(ENG_SEXUAL_WORDS);

  var CHOSEONG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JUNGSEONG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
  var JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JAMO_SPLIT_TRIGGER = /[ㄱ-ㅎ][^가-힣a-zA-Z]{0,2}[ㅏ-ㅣ]/;
  var JAMO_PROFANITY_STEMS = [
    'ㅅㅣㅂㅏㄹ', 'ㅆㅣㅂㅏㄹ', 'ㅅㅣㅂㅏ', 'ㅆㅣㅂㅏ', 'ㅅㅣㅃㅏㄹ', 'ㅆㅣㅃㅏㄹ', 'ㅅㅣㅍㅏㄹ', 'ㅆㅣㅍㅏㄹ',
    'ㅂㅕㅇㅅㅣㄴ', 'ㅂㅠㅇㅅㅣㄴ', 'ㅂㅣㅇㅅㅣㄴ', 'ㄱㅐㅅㅐㄲㅣ', 'ㄱㅐㅅㅐㄱㅣ', 'ㅆㅣㅂㅅㅐ',
    'ㅈㅗㄴㄴㅏ', 'ㅈㅗㄹㄹㅏ', 'ㅈㅣㄹㅏㄹ', 'ㅇㅕㅁㅂㅕㅇ', 'ㄴㅡㄱㅡㅁ', 'ㄴㅣㅇㅐㅁㅣ', 'ㅇㅐㅁㅣ', 'ㅇㅐㅂㅣ', 'ㅁㅣㅊㅣㄴ'
  ];
  var JAMO_SEXUAL_STEMS = [
    'ㅂㅗㅈㅣ', 'ㅈㅏㅈㅣ', 'ㅅㅔㄱㅅㅡ', 'ㅆㅔㄱㅅㅡ', 'ㅊㅏㅇㄴㅕ', 'ㄱㅓㄹㄹㅔ', 'ㅇㅑㄷㅗㅇ', 'ㅈㅏㅇㅟ', 'ㄱㅏㅇㄱㅏㄴ'
  ];

  var CONTACT_KOR_WORDS = [
    '카톡', '카카오톡', '오픈톡', '오픈채팅', '오픈카톡', '옾챗', '옵챗', '톡디', '카디',
    '페메', '페이스북', '트위터', '엑스계정',
    '텔레그램', '텔레방', '라인아이디', '디스코드', '디코방', '틱톡', '스냅챗', '위챗',
    '연락처', '전화번호', '폰번호', '휴대폰번호', '전번', '번따', '번호주', '번호남', '번호따',
    '연락주', '연락해', '아이디남', '계정남'
  ];
  var CONTACT_KOR_PATTERNS = buildKorPatterns(CONTACT_KOR_WORDS);
  var CONTACT_ENG_PATTERN = /\b(?:kakao|kakaotalk|openchat|telegram|discord|snapchat|wechat|whatsapp|line\s*id|kakao\s*id)\b/i;
  var EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  var HANDLE_PATTERN = /(?:^|[\s(])@[a-zA-Z0-9_.]{2,}/;
  var PHONE_PATTERN = /(?:01[016789]|02|0[3-6][1-5]?|070|050\d?)[\s.\-_/*~]*\d{3,4}[\s.\-_/*~]*\d{4}/;
  var LONG_DIGIT_SEQ_PATTERN = /(?:\d[\s.\-_/*~]*){8,}/;
  var KOR_PHONE_PHONETIC = /(?:공일공|영일영|공일영|제로원제로)|(?:[공영일이삼사오육칠팔구][\s.\-_]*){8,}/;
  var SAFE_DATE_TIME_STRIP = /\b20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일?|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*시\s*\d{1,2}\s*분/g;

  var URL_LINK_PATTERN = /https?:\/\/|\bwww\.[a-zA-Z0-9-]|(?:^|[^@a-zA-Z0-9._+-])[a-zA-Z0-9-]{2,}\s*\.\s*(?:com|net|org|kr|co\.kr|go\.kr|or\.kr|me|io|gg|xyz|shop|store|site|link|page|app|dev|tv|cc|ly|to|gl|be|fm|ai|club|info|biz)\b|(?:bit\.ly|tinyurl|t\.me|open\.kakao|discord\.gg|naver\.me|forms\.gle|youtu\.be|linktr\.ee)/i;
  var AD_SPAM_WORDS = [
    '무료나눔', '무료증정', '수익보장', '고수익', '원금보장', '재택부업', '단기알바', '알바모집',
    '투자리딩', '리딩방', '코인리딩', '주식리딩', '급등주', '토토', '바카라', '카지노', '사다리타기',
    '슬롯머신', '꽁머니', '첫충', '매충', '먹튀', '성인용품', '대출상담', '작업대출', '소액결제',
    '현금화', '분양문의', '홍보합니다', '광고합니다', '구매문의', '판매합니다', '할인코드', '추천인코드', '초대코드', '가입코드'
  ];
  var AD_SPAM_PATTERNS = buildKorPatterns(AD_SPAM_WORDS);

  function normalizeInput(raw) {
    var s = String(raw || '')
      .replace(INVISIBLE_CHARS, '')
      .replace(/[\uFF01-\uFF5E]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      });
    if (typeof s.normalize === 'function') {
      s = s.normalize('NFC');
    }
    return s;
  }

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
    var s = normalizeInput(raw);
    for (var i = 0; i < SAFE_PATTERNS.length; i++) {
      SAFE_PATTERNS[i].lastIndex = 0;
      s = s.replace(SAFE_PATTERNS[i], '〇');
    }
    s = s.replace(SAFE_JAMO_GREETING, function (full, before) {
      return before ? full : '〇';
    });
    return s;
  }

  function testPatternList(patterns, text) {
    for (var i = 0; i < patterns.length; i++) {
      patterns[i].lastIndex = 0;
      if (patterns[i].test(text)) return true;
    }
    return false;
  }

  function detectTextViolationCategory(text) {
    var raw = String(text || '');
    if (!raw.trim()) return null;

    var rawNorm = normalizeInput(raw);
    var rawCompact = rawNorm.replace(/[\s~`!@#$%^&*()_\-+=\[\]{}|\\;:'",.<>/?0-9ㄱ-ㅎㅏ-ㅣ]+/g, '');
    var i;
    for (i = 0; i < CONTEXTUAL_SEXUAL_PATTERNS.length; i++) {
      if (CONTEXTUAL_SEXUAL_PATTERNS[i].test(rawNorm) || CONTEXTUAL_SEXUAL_PATTERNS[i].test(rawCompact)) {
        return 'sexual';
      }
    }

    var masked = maskSafeWords(raw);

    if (ENG_BOUNDARY_SEXUAL.test(masked) || testPatternList(KOR_SEXUAL_PATTERNS, masked) || testPatternList(ENG_SEXUAL_PATTERNS, masked)) {
      return 'sexual';
    }
    if (testPatternList(KOR_HARASSMENT_PATTERNS, masked)) {
      return 'harassment';
    }
    for (i = 0; i < NUM_SLANG_PATTERNS.length; i++) {
      if (NUM_SLANG_PATTERNS[i].test(masked)) return 'profanity';
    }
    if (ENG_BOUNDARY_PROFANITY.test(masked) || testPatternList(KOR_PROFANITY_PATTERNS, masked) || testPatternList(ENG_PROFANITY_PATTERNS, masked)) {
      return 'profanity';
    }
    if (JAMO_SPLIT_TRIGGER.test(masked)) {
      var jamoStream = decomposeHangulToJamo(masked);
      for (i = 0; i < JAMO_SEXUAL_STEMS.length; i++) {
        if (jamoStream.indexOf(JAMO_SEXUAL_STEMS[i]) >= 0) return 'sexual';
      }
      for (i = 0; i < JAMO_PROFANITY_STEMS.length; i++) {
        if (jamoStream.indexOf(JAMO_PROFANITY_STEMS[i]) >= 0) return 'profanity';
      }
    }
    return null;
  }

  function hasProfanity(text) {
    return Boolean(detectTextViolationCategory(text));
  }

  function hasContactOrSnsInfo(text) {
    var norm = normalizeInput(text);
    if (!norm.trim()) return false;
    if (EMAIL_PATTERN.test(norm) || HANDLE_PATTERN.test(norm)) return true;
    if (CONTACT_ENG_PATTERN.test(norm) || testPatternList(CONTACT_KOR_PATTERNS, norm)) return true;
    if (KOR_PHONE_PHONETIC.test(norm)) return true;
    var dateStripped = norm.replace(SAFE_DATE_TIME_STRIP, ' ');
    if (PHONE_PATTERN.test(dateStripped) || LONG_DIGIT_SEQ_PATTERN.test(dateStripped)) return true;
    return false;
  }

  function hasAdOrExternalLink(text) {
    var norm = normalizeInput(text);
    if (!norm.trim()) return false;
    if (URL_LINK_PATTERN.test(norm)) return true;
    if (testPatternList(AD_SPAM_PATTERNS, norm)) return true;
    return false;
  }

  function hasRepetitiveSpam(text) {
    var norm = normalizeInput(text).replace(/\s+/g, ' ').trim();
    if (!norm) return false;
    var compact = norm.replace(/\s+/g, '');
    // ㅋ, ㅎ, ㅠ, ㅜ는 20개까지 허용(21개 이상 차단), 일본어 웃음(w/W)은 12개까지 허용(13개 이상 차단), 그 외 일반 글자는 5회 이상 연속 시 차단
    if (/([ㅋㅎㅠㅜ])\1{20,}/u.test(compact) || /[ㅋㅎㅠㅜ]{21,}/u.test(compact)) return true;
    if (/[wWｗＷ]{13,}/u.test(compact)) return true;
    if (/([^ㅋㅎㅠㅜwWｗＷ])\1{4,}/u.test(compact)) return true;
    var compactWithoutLaugh = compact.replace(/[ㅋㅎㅠㅜ]{1,20}/g, '').replace(/[wWｗＷ]{1,12}/g, '');
    if (/(.{2,5})\1{2,}/u.test(compactWithoutLaugh)) return true;
    var strippedNorm = norm
      .replace(/(^|[^ㄱ-ㅎㅏ-ㅣ])(?:ㅎㅇ|ㅂㅂ|ㄱㅅ|ㄳ|ㅈㅅ|ㅅㄱ|ㅊㅋ|ㅇㅋ|ㅇㅈ|ㄹㅇ|ㅈㅈ|ㅇㄷ|ㄱㄷ|ㅍㅇㅌ|ㅇㅇ|ㄴㄴ|ㄷㄷ){1,2}(?:[ㅋㅎㅠㅜ]{1,20})?(?![ㄱ-ㅎㅏ-ㅣ])/g, '$1')
      .replace(/(^|[^ㄱ-ㅎㅏ-ㅣ])[ㅋㅎㅠㅜ]{1,20}(?![ㄱ-ㅎㅏ-ㅣ])/g, '$1');
    var stripped = strippedNorm.replace(/\s+/g, '');
    if (/[ㄱ-ㅎㅏ-ㅣ]{5,}/.test(stripped)) return true;
    var chars = Array.from(stripped);
    if (chars.length >= 4) {
      var jamoCount = chars.filter(function (c) { return /[ㄱ-ㅎㅏ-ㅣ]/.test(c); }).length;
      if (jamoCount >= 4 && jamoCount / chars.length >= 0.75) return true;
    }
    return false;
  }

  function validateShellLetter(text, opts) {
    var maxLen = (opts && Number(opts.maxLen) > 0) ? Math.floor(Number(opts.maxLen)) : 100;
    var cleaned = normalizeInput(text).replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      return { ok: false, code: 'empty', reason: t('chat.filter_shell_empty', '가리비에 남길 짧은 마음을 적어 주세요.') };
    }
    if (hasAdOrExternalLink(cleaned)) {
      return { ok: false, code: 'ad_link', reason: t('chat.filter_shell_ad', '광고·외부 링크는 조개편지에 쓸 수 없어요.') };
    }
    if (hasContactOrSnsInfo(cleaned)) {
      return { ok: false, code: 'contact', reason: t('chat.filter_shell_contact', '전화번호·SNS 계정·연락처는 쓸 수 없어요.') };
    }
    var cat = detectTextViolationCategory(cleaned);
    if (cat === 'sexual') {
      return { ok: false, code: 'sexual', reason: t('chat.filter_shell_sexual', '음담패설·성적 표현은 조개편지에 쓸 수 없어요.') };
    }
    if (cat === 'harassment') {
      return { ok: false, code: 'harassment', reason: t('chat.filter_shell_harass', '성희롱·혐오·괴롭힘 표현은 쓸 수 없어요.') };
    }
    if (cat) {
      return { ok: false, code: 'profanity', reason: t('chat.filter_shell_profanity', '욕설·비속어·약어는 조개편지에 쓸 수 없어요.') };
    }
    if (hasRepetitiveSpam(cleaned)) {
      return { ok: false, code: 'spam', reason: t('chat.filter_shell_spam', '반복 도배 표현은 조개편지에 쓸 수 없어요.') };
    }
    return { ok: true, code: 'ok', text: Array.from(cleaned).slice(0, maxLen).join('') };
  }

  function validateProximityChat(text) {
    var cleaned = normalizeInput(text).replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      return { ok: false, code: 'empty', reason: t('chat.filter_chat_empty', '전할 말을 입력해 주세요.') };
    }
    if (ALLOWED_SPEECH_SET.has(cleaned)) {
      return { ok: true, code: 'ok', text: cleaned };
    }
    if (hasAdOrExternalLink(cleaned)) {
      return { ok: false, code: 'ad_link', reason: t('chat.filter_chat_ad', '광고나 외부 링크는 대화에 입력할 수 없어요.') };
    }
    if (hasContactOrSnsInfo(cleaned)) {
      return { ok: false, code: 'contact', reason: t('chat.filter_chat_contact', '전화번호·SNS 계정·개인 연락처는 입력할 수 없어요.') };
    }
    var cat = detectTextViolationCategory(cleaned);
    if (cat === 'sexual') {
      return { ok: false, code: 'sexual', reason: t('chat.filter_chat_sexual', '부적절한 성적 표현은 대화에 사용할 수 없어요.') };
    }
    if (cat === 'harassment') {
      return { ok: false, code: 'harassment', reason: t('chat.filter_chat_harass', '혐오·괴롭힘 표현은 대화에 사용할 수 없어요.') };
    }
    if (cat) {
      return { ok: false, code: 'profanity', reason: t('chat.filter_chat_profanity', '욕설·비속어는 대화에 사용할 수 없어요.') };
    }
    if (hasRepetitiveSpam(cleaned)) {
      return { ok: false, code: 'spam', reason: t('chat.filter_chat_spam', '반복 도배 표현은 대화에 사용할 수 없어요.') };
    }
    return { ok: true, code: 'ok', text: Array.from(cleaned).slice(0, 36).join('') };
  }

  function validateName(name, maxLen) {
    var limit = Math.max(1, Math.min(32, Number(maxLen) || 16));
    var s = normalizeInput(name).replace(/\s+/g, ' ').trim();
    var sliced = Array.from(s).slice(0, limit).join('');
    if (!sliced) {
      return { ok: false, code: 'empty', reason: t('chat.filter_name_empty', '이름을 입력해 주세요.') };
    }
    if (hasAdOrExternalLink(sliced)) {
      return { ok: false, code: 'ad_link', reason: t('chat.filter_name_ad', '광고나 외부 링크는 이름에 사용할 수 없어요.') };
    }
    if (hasContactOrSnsInfo(sliced)) {
      return { ok: false, code: 'contact', reason: t('chat.filter_name_contact', '전화번호·SNS 계정·연락처는 이름에 사용할 수 없어요.') };
    }
    var cat = detectTextViolationCategory(sliced);
    if (cat === 'sexual') {
      return { ok: false, code: 'sexual', reason: t('chat.filter_name_sexual', '음담패설·부적절한 성적 은어는 이름에 사용할 수 없어요.') };
    }
    if (cat === 'harassment') {
      return { ok: false, code: 'harassment', reason: t('chat.filter_name_harass', '성희롱·혐오·괴롭힘 표현은 이름에 사용할 수 없어요.') };
    }
    if (cat) {
      return { ok: false, code: 'profanity', reason: t('chat.filter_name_profanity', '욕설·비속어·약어는 이름에 사용할 수 없어요.') };
    }
    var compact = sliced.replace(/\s+/g, '');
    if (hasRepetitiveSpam(sliced) || /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(compact)) {
      return { ok: false, code: 'spam', reason: t('chat.filter_name_spam', '자음·모음만 있거나 반복된 표현은 이름으로 쓸 수 없어요.') };
    }
    return { ok: true, code: 'ok', text: sliced };
  }

  G.ChatFilter = {
    hasProfanity: hasProfanity,
    hasRepetitiveSpam: hasRepetitiveSpam,
    validateName: validateName,
    validateShellLetter: validateShellLetter,
    validateProximityChat: validateProximityChat,
    check: function (text) {
      var res = validateProximityChat(text);
      return {
        ok: Boolean(res.ok),
        blocked: !res.ok,
        flagged: !res.ok,
        code: res.code,
        text: res.ok ? res.text : '',
        reason: res.reason || t('chat.filter_default', '바르고 고운 말로 대화해 주세요.')
      };
    },
    isAllowedSpeech: function (text) {
      return ALLOWED_SPEECH_SET.has(String(text || '').trim());
    },
    cleanName: function (name, fallback, maxLen) {
      var fb = typeof fallback === 'string' && fallback ? fallback : '윤슬다이버';
      var res = validateName(name, maxLen || 16);
      if (!res.ok) {
        return fb;
      }
      return res.text;
    }
  };

  function sanitizeNetCustomFish(cf) {
    if (!cf || typeof cf !== 'object') return null;
    var rawSp = String(cf.species || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    if (!rawSp) return null;
    var sp = rawSp === 'seadragon' ? 'turtle' : (rawSp === 'sunfish' ? 'seal' : rawSp);
    var rawName = String(cf.name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim()
      .replace(/아기\s*개복치|아기개복치/g, '아기물범')
      .replace(/개복치/g, '물범');
    var cleanName = (rawName && G.ChatFilter ? G.ChatFilter.cleanName(rawName, '바다친구', 6) : '바다친구').slice(0, 6) || '바다친구';
    var out = {
      id: String(cf.id || 'cf_1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
      species: sp,
      name: cleanName,
      bodyColor: String(cf.bodyColor || '#74c0fc').replace(/[^#a-zA-Z0-9]/g, '').slice(0, 16),
      finColor: String(cf.finColor || '#a5d8ff').replace(/[^#a-zA-Z0-9]/g, '').slice(0, 16),
      eyeStyle: String(cf.eyeStyle || 'sparkle').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
      pattern: String(cf.pattern || 'solid').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
      finShape: String(cf.finShape || 'standard').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
      accessory: String(cf.accessory || 'none').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
      aura: String(cf.aura || 'none').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20),
      mode: cf.mode === 'free' ? 'free' : 'buddy',
      likes: Math.max(0, Math.min(999999, Math.floor(Number(cf.likes) || 0))),
      stage: cf.stage === 'egg' ? 'egg' : (cf.stage === 'baby' ? 'baby' : (cf.stage === 'youth' ? 'youth' : 'adult')),
      eggWarmCount: Math.max(0, Math.min(10, Math.floor(Number(cf.eggWarmCount) || 0))),
      justHatchedOnCradle: Boolean(cf.justHatchedOnCradle),
      habitat: cf.habitat === 'public' ? 'public' : 'sanctuary'
    };
    if (Number.isFinite(Number(cf.fx)) && Number.isFinite(Number(cf.fy)) && Number.isFinite(Number(cf.fz))) {
      out.fx = round2(cf.fx);
      out.fy = round2(cf.fy);
      out.fz = round2(cf.fz);
      out.fRotY = round2(cf.fRotY);
    }
    if (Number.isFinite(Number(cf.px)) && Number.isFinite(Number(cf.py)) && Number.isFinite(Number(cf.pz))) {
      out.px = round2(cf.px);
      out.py = round2(cf.py);
      out.pz = round2(cf.pz);
      out.pRotY = round2(cf.pRotY);
    }
    if (typeof cf.space === 'string' && cf.space) {
      out.space = String(cf.space).replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 32);
    }
    return out;
  }

  function sanitizeNetSanctuarySnapshot(snap) {
    if (!snap || typeof snap !== 'object' || !snap.isMember) return null;
    var rawOwnerName = String(snap.ownerName || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
    if (!rawOwnerName) return null;
    var ownerName = G.ChatFilter ? G.ChatFilter.cleanName(rawOwnerName, '윤슬다이버', 16) : rawOwnerName;
    var decors = Array.isArray(snap.decors)
      ? snap.decors.slice(0, 30).map(function (d) {
          if (!d || typeof d !== 'object') return null;
          var t = String(d.type || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
          if (!t) return null;
          return {
            id: String(d.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32),
            type: t,
            x: round2(d.x),
            z: round2(d.z),
            rotY: round2(d.rotY)
          };
        }).filter(Boolean)
      : [];
    var fishes = Array.isArray(snap.fishes)
      ? snap.fishes.slice(0, 10).map(sanitizeNetCustomFish).filter(Boolean)
      : [];
    return {
      ownerId: String(snap.ownerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48),
      ownerName: ownerName,
      isMember: true,
      cheers: Math.max(0, Math.min(999999, Math.floor(Number(snap.cheers) || 0))),
      decors: decors,
      fishes: fishes,
      updatedAt: Number(snap.updatedAt) || Date.now()
    };
  }

  function pickCharacterNetConfig(cfg) {
    var src = cfg || {};
    var out = {
      hairStyle: src.hairStyle || 'bob',
      hairColor: src.hairColor || 'brown',
      eyeStyle: src.eyeStyle || 'jewel',
      skin: src.skin || 'milk',
      outfit: src.outfit || 'marine',
      headgear: src.headgear || 'none',
      floatie: src.floatie || 'duck',
      buddySpeciesId: typeof src.buddySpeciesId === 'string'
        ? src.buddySpeciesId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
        : '',
      bookTitle: typeof src.bookTitle === 'string'
        ? src.bookTitle.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
        : ''
    };
    var cleanCustom = sanitizeNetCustomFish(src.customFish);
    out.customFish = cleanCustom || null;
    return out;
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  var CHANNEL_LIST = [
    { id: 'island-1', num: 1, name: '채널 1 · 윤슬 해변', shortLabel: '채널 1', desc: '윤슬이 반짝이는 따스한 기본 해변' },
    { id: 'island-2', num: 2, name: '채널 2 · 산호 여울', shortLabel: '채널 2', desc: '형형색색 산호와 물고기가 모이는 여울' }
  ];
  G.CHANNEL_LIST = CHANNEL_LIST;

  function normalizeChannelRoomId(rawRoom) {
    var clean = String(rawRoom || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32);
    if (!clean) return 'island-1';
    if (clean.indexOf('island-') === 0) {
      var isValidIsland = CHANNEL_LIST.some(function (c) { return c.id === clean; });
      if (!isValidIsland) return 'island-1';
    }
    return clean;
  }

  var ANON_ID_STORAGE_KEY = 'mulseom_anon_id_v1';
  var INAPP_REF_MAP = {
    inapp_ig: 'inapp:ig',
    inapp_threads: 'inapp:threads',
    inapp_kakao: 'inapp:kakao',
    inapp_naver: 'inapp:naver',
    inapp_fb: 'inapp:fb',
    inapp_line: 'inapp:line',
    inapp_other: 'inapp:other',
    pwa: 'pwa'
  };

  function detectDeviceEnvClient() {
    var ua = '';
    try {
      ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
    } catch (e) {}
    if (/Instagram/i.test(ua)) return 'inapp_ig';
    if (/Barcelona|Threads/i.test(ua)) return 'inapp_threads';
    if (/KAKAOTALK/i.test(ua)) return 'inapp_kakao';
    if (/NAVER\(|NaverApp/i.test(ua)) return 'inapp_naver';
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'inapp_fb';
    if (/Line\//i.test(ua)) return 'inapp_line';
    if (/DaumApps|Everytime|Band\/|\bwv\b/i.test(ua)) return 'inapp_other';
    try {
      var isStandalone =
        (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        (typeof navigator !== 'undefined' && navigator.standalone === true);
      if (isStandalone) return 'pwa';
    } catch (e) {}
    if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) return 'mobile_web';
    return 'pc';
  }

  // 홍보 채널별 유입 경로 기록 (?ref=banggooso / ?utm_source=... / 외부 도메인 리퍼러)
  // - firstRef: 이 브라우저가 처음 물섬에 들어온 경로 (localStorage, 덮어쓰지 않음)
  // - sessionRef: 이번 방문의 경로 (sessionStorage)
  // - ref / utm_source 파라미터가 없으면 외부 사이트에서 넘어온 경우 'site:도메인' 으로 기록
  // - 소셜 로그인 인증 도메인(kauth.kakao.com 등)은 리퍼러에서 제외하여 기존 유입 채널 보존
  // - ref/referrer가 모두 비어 있고 첫 진입 인앱·PWA 환경이면 'inapp:ig', 'inapp:kakao', 'pwa' 등으로 자동 세분화
  // - 기록 후 주소창에서 ref / utm_* 만 지워서, 유저가 주소를 복사해 퍼뜨려도 경로가 섞이지 않게 함
  var OAUTH_INFLOW_HOST_RE = /^(?:kauth\.kakao\.com|accounts\.kakao\.com|logins\.daum\.net|nid\.naver\.com|accounts\.google\.com|appleid\.apple\.com)$/i;
  var OAUTH_SAVED_REF_RE = /^site:(?:kauth\.kakao\.com|accounts\.kakao\.com|logins\.daum\.net|nid\.naver\.com|accounts\.google\.com|appleid\.apple\.com)$/i;
  var SELF_INFLOW_HOST_RE = /(?:^|\.)mulseom\.pages\.dev$/i;

  function captureInflowSource(deviceEnv) {
    var clean = function (v) {
      return String(v || '').toLowerCase().replace(/[^a-z0-9_.:-]/g, '').slice(0, 40);
    };
    var explicitRef = '';
    var inappFallback = '';
    try {
      if (window.location && window.location.search) {
        var sp = new URLSearchParams(window.location.search);
        var rawParam = sp.get('ref') || sp.get('utm_source') || '';
        explicitRef = clean(rawParam);
        var utmKeys = ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
        var stripped = false;
        for (var i = 0; i < utmKeys.length; i++) {
          if (sp.has(utmKeys[i])) {
            sp.delete(utmKeys[i]);
            stripped = true;
          }
        }
        if (stripped) {
          var nextSearch = sp.toString();
          if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(window.history.state, '',
              window.location.pathname + (nextSearch ? '?' + nextSearch : '') + (window.location.hash || ''));
          }
        }
      }
      if (!explicitRef && document.referrer) {
        var refHost = new URL(document.referrer).hostname.replace(/^www\./, '').toLowerCase();
        var curHost = (window.location && window.location.hostname || '').replace(/^www\./, '').toLowerCase();
        if (
          refHost &&
          refHost !== curHost &&
          !SELF_INFLOW_HOST_RE.test(refHost) &&
          !OAUTH_INFLOW_HOST_RE.test(refHost)
        ) {
          explicitRef = clean('site:' + refHost);
        }
      }
      var uaStr = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
      if (/Banggooso/i.test(uaStr)) {
        inappFallback = 'inapp:banggooso';
      } else if (deviceEnv && INAPP_REF_MAP[deviceEnv]) {
        inappFallback = clean(INAPP_REF_MAP[deviceEnv]);
      }
    } catch (e) {}

    var firstRef = '';
    var sessionRef = '';
    try {
      firstRef = localStorage.getItem('mulseom_first_ref_v1') || '';
      if (OAUTH_SAVED_REF_RE.test(firstRef)) firstRef = '';
      if (!firstRef) {
        firstRef = explicitRef || inappFallback || 'direct';
        localStorage.setItem('mulseom_first_ref_v1', firstRef);
      }
    } catch (e) {
      firstRef = firstRef || explicitRef || inappFallback || 'direct';
    }
    try {
      sessionRef = sessionStorage.getItem('mulseom_session_ref_v1') || '';
      if (OAUTH_SAVED_REF_RE.test(sessionRef)) sessionRef = '';
      if (explicitRef && explicitRef !== sessionRef) {
        sessionRef = explicitRef;
        sessionStorage.setItem('mulseom_session_ref_v1', sessionRef);
      } else if (!sessionRef) {
        sessionRef = inappFallback || 'direct';
        sessionStorage.setItem('mulseom_session_ref_v1', sessionRef);
      }
    } catch (e) {
      sessionRef = sessionRef || explicitRef || inappFallback || 'direct';
    }
    return { firstRef: clean(firstRef) || 'direct', sessionRef: clean(sessionRef) || 'direct' };
  }

  function getOrCreateAnonymousId() {
    var saved = '';
    try {
      saved = localStorage.getItem(ANON_ID_STORAGE_KEY) || '';
    } catch (e) {}
    saved = String(saved || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    if (!saved || saved.length < 8) {
      var randPart =
        window.crypto && typeof window.crypto.randomUUID === 'function'
          ? window.crypto.randomUUID().replace(/-/g, '')
          : String(Math.random()).slice(2, 12) + String(Date.now());
      saved = ('anon_' + randPart).slice(0, 40);
      try {
        localStorage.setItem(ANON_ID_STORAGE_KEY, saved);
      } catch (e) {}
    }
    return saved;
  }
  function isOperatorBrowserFlag() {
    try {
      if (localStorage.getItem('mulseom_is_admin_account') === '1') return true;
      if (sessionStorage.getItem('mulseom_is_admin_account') === '1') return true;
    } catch (e) {}
    return false;
  }
  var USER_INAPP_UA_RE = /(?:KAKAOTALK|Instagram|Barcelona|Threads|FBAN|FBAV|FB_IAB|NAVER\(|Line\/|TikTok|BytedanceWebview|musical_ly)/i;
  var AUTOMATED_BOT_UA_RE = /(?:googlebot|adsbot-google|mediapartners-google|apis-google|google-inspectiontool|storebot-google|bingbot|adidxbot|bingpreview|msnbot|slurp|duckduckbot|baiduspider|yandexbot|sogou|exabot|applebot|naverbot|yeti|daumoa|facebookexternalhit|facebot|meta-externalagent|twitterbot|discordbot|slackbot|telegrambot|whatsapp|linkedinbot|pinterestbot|embedly|quora link preview|skypeuripreview|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bytespider|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|ccbot|perplexitybot|youbot|amazonbot|censysinspect|zgrab|uptimerobot|pingdom|statuscake|better stack|datadogsynthetics|gtmetrix|chrome-lighthouse|lighthouse|pagespeed|headlesschrome|phantomjs|prerender|screaming frog)/i;

  function isAutomatedBotClient() {
    try {
      var allowWebdriver = false;
      try {
        if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('mulseom_admin_pw')) {
          allowWebdriver = true;
        }
      } catch (e0) {}
      try {
        if (!allowWebdriver && typeof window !== 'undefined' && window.location && /[?&]allow_webdriver=1(?:&|$)/.test(String(window.location.search || ''))) {
          allowWebdriver = true;
        }
      } catch (e1) {}
      var nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && nav.webdriver === true && !allowWebdriver) {
        return true;
      }
      var ua = String((nav && nav.userAgent) || '');
      if (!ua) return false;
      if (USER_INAPP_UA_RE.test(ua)) return false;
      return AUTOMATED_BOT_UA_RE.test(ua);
    } catch (e) {
      return false;
    }
  }

  G.getAnonymousId = getOrCreateAnonymousId;
  G.isOperatorAccount = isOperatorBrowserFlag;
  G.isAutomatedBotClient = isAutomatedBotClient;

  var SESSION_ACT_TRAIL_KEY = 'mulseom_act_trail_v2';
  var MAX_ACT_TRAIL_STEPS = 6;

  var EXPLICIT_FLAG_TO_STEP = {
    chat: '채팅',
    emote: '감정표현',
    creature: '생물교감',
    marsh: '마시멜로',
    jelly: '해파리점프',
    quiz: '모찌퀴즈',
    letterWrite: '편지작성',
    shellDrop: '해변조개',
    letterLike: '편지공감',
    myFish: '내물고기',
    decor: '섬꾸미기',
    friend: '친구교류',
    cheer: '방명록',
    statue: '동상공감',
    riderLobby: '라이더입장',
    riderRace: '라이더경주',
    riderFinish: '라이더완주'
  };

  var SPACE_SHORT_NAMES = {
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

  function isTrailSpaceStep(step) {
    if (!step) return false;
    if (step === '이웃섬') return true;
    for (var k in SPACE_SHORT_NAMES) {
      if (Object.prototype.hasOwnProperty.call(SPACE_SHORT_NAMES, k) && SPACE_SHORT_NAMES[k] === step) {
        return true;
      }
    }
    return false;
  }

  // 2) 실시간 멀티플레이 클라이언트
  function MulseomOnlineClient(handlers) {
    this.handlers = handlers || {};
    var rt = G.REALTIME_CONFIG || {};
    this.wsBaseUrl = String(rt.wsUrl || '').trim();
    this.httpBaseUrl = this.wsBaseUrl
      ? this.wsBaseUrl.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/ws(?:\?.*)?$/i, '')
      : '';
    this.room = normalizeChannelRoomId(rt.defaultRoom || 'island-1');

    this.ws = null;
    this.myId = null;
    this.status = this.wsBaseUrl ? 'disconnected' : 'unconfigured';
    this.onlineCount = 1;
    this.todayCount = 1;
    this.anonymousId = getOrCreateAnonymousId();
    var savedVisitToken = '';
    try {
      savedVisitToken = sessionStorage.getItem('mulseom_visit_token_v1') || '';
    } catch (e) {}
    if (!savedVisitToken || savedVisitToken.length < 8) {
      savedVisitToken = this.anonymousId;
      try {
        sessionStorage.setItem('mulseom_visit_token_v1', savedVisitToken);
      } catch (e) {}
    }
    this.visitToken = savedVisitToken;
    this.deviceEnv = detectDeviceEnvClient();
    this._initialLoadMs = 0;
    this.inflow = captureInflowSource(this.deviceEnv);
    this.closedIntentionally = false;
    this._evictedByOtherSession = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;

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

    this._poseSendAcc = 0;
    this._idleKeepAcc = 0;
    this._lastRawSendAt = 0;
    this._lastServerMsgAt = 0;
    this._lastSentPose = null;
    this._lastFramePose = null;
    this._lastSentSpace = null;
    this._pendingProfileSync = false;
    this._peerReqAt = {};
    this._wakeProbeTimer = null;
    this._lastWakeCheckAt = 0;

    this._chatTimes = [];
    this._lastChatAt = 0;
    this._lastChatText = '';

    this._shellLetterTimes = [];
    this._lastShellLetterAt = 0;
    this._lastShellLetterText = '';
    this.serverTimeOffsetMs = 0;
    this._smoothOceanSec = null;

    // 4단계 체류시간 개선: 브라우저 전면(visible) 표시 시간 정밀 측정
    // - 마우스/키보드 입력이 없어도(ASMR 물멍 포함) 화면이 전면에 표시 중이면 측정
    // - 다른 탭으로 이동하거나 백그라운드(hidden)로 전환 시 즉시 정산 후 측정 일시정지
    // - 다시 돌아오면(visible) 측정 재개
    // - 15초마다 주기적으로 서버에 저장하여 갑작스러운 종료 대비 & 새로고침 시 중복 합산 방지
    this._fgVisible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
    this._fgAccumStartMs = this._fgVisible ? Date.now() : 0;
    this._staySeq = 0;
    this._stayFlushTimer = null;

    // 5단계: 이탈 지점 및 체험 콘텐츠 요약(시간순 최근 6단계 + 이탈 직전 마지막 행동 보존)
    this._actTrail = [];
    this._actTrailTruncated = false;
    this._lastTrailSpace = '';
    this._lastMeaningfulState = '';
    this._lastMeaningfulAt = 0;
    this._lastCoreActionAt = 0;
    this._idleStartMs = 0;
    this._walkStartMs = 0;
    this._lastWalkWasFiller = false;
    this._hasAnyMeaningfulActivity = false;
    this._sawMovingOnce = false;
    this._sawLookOrUiOnce = false;
    this._lastLookNotifyAt = 0;
    this._lookPromoteTimer = null;
    this._clientCreatedAt = Date.now();
    this._loadSessionActTrail();
    this._lastActSampleAt = 0;
    this._lastExplicitActText = '';
    this._lastExplicitActAt = 0;
    this._lastActionText = '[윤슬 해변] 입장 직후 이동 없이 대기';
    this._activitySummaryText = '메인해변 → 이동 없음';
    this._lastHbSentActionSig = '';

    var self = this;
    var onUnloadLeave = function () {
      self._flushForegroundStay(true, 'unload');
      self.disconnect();
    };
    window.addEventListener('pagehide', onUnloadLeave);
    window.addEventListener('beforeunload', onUnloadLeave);
    var wakeOrProbeConnection = function (forceNow) {
      if (isAutomatedBotClient()) return;
      var now = Date.now();
      if (!forceNow && now - (self._lastWakeCheckAt || 0) < 1200) return;
      self._lastWakeCheckAt = now;
      if (!self.wsBaseUrl || self.closedIntentionally || self._permanentlyBanned) return;
      self._evictedByOtherSession = false;
      if (!self.ws || self.ws.readyState === WebSocket.CLOSED || self.ws.readyState === WebSocket.CLOSING) {
        self.reconnectAttempts = 0;
        self._scheduleReconnect(60);
        return;
      }
      if (self.ws && self.ws.readyState === WebSocket.OPEN) {
        if (G.oceanApp && typeof G.oceanApp._flushOnlinePoseNow === 'function') {
          try { G.oceanApp._flushOnlinePoseNow(); } catch (e) {}
        }
        var silenceMs = now - (self._lastServerMsgAt || 0);
        if (silenceMs > 15000) {
          var probedSocket = self.ws;
          var preProbeMsgAt = self._lastServerMsgAt || 0;
          self._sendRaw({ t: 'ping' });
          if (self._wakeProbeTimer) clearTimeout(self._wakeProbeTimer);
          self._wakeProbeTimer = setTimeout(function () {
            self._wakeProbeTimer = null;
            if (self.closedIntentionally || self._permanentlyBanned) return;
            if (self.ws === probedSocket && (self._lastServerMsgAt || 0) <= preProbeMsgAt) {
              self.reconnectAttempts = 0;
              self._openSocket();
            }
          }, 2400);
        }
      }
    };
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        self._flushForegroundStay(true, 'hidden');
        self._fgVisible = false;
        self._fgAccumStartMs = 0;
      } else if (document.visibilityState === 'visible') {
        self._fgVisible = true;
        self._fgAccumStartMs = Date.now();
        wakeOrProbeConnection(true);
      }
    });
    var onWakeActivity = function () {
      wakeOrProbeConnection(false);
    };
    window.addEventListener('focus', onWakeActivity);
    window.addEventListener('pageshow', onWakeActivity);
    window.addEventListener('online', function () { wakeOrProbeConnection(true); });
    window.addEventListener('pointerdown', onWakeActivity, { passive: true });
    window.addEventListener('touchstart', onWakeActivity, { passive: true });
    window.addEventListener('keydown', onWakeActivity, { passive: true });
  }

  MulseomOnlineClient.prototype.isConfigured = function () {
    return Boolean(this.wsBaseUrl);
  };

  MulseomOnlineClient.prototype.isConnected = function () {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'connected');
  };

  // 소셜 로그인 회원 증명(서버가 서명을 검증해 '회원끼리만 친구 추가'를 판정)
  MulseomOnlineClient.prototype._getAuthToken = function () {
    var auth = G.CloudAuth;
    if (!auth || typeof auth.isLoggedIn !== 'function' || !auth.isLoggedIn()) return '';
    return typeof auth.token === 'string' ? auth.token.slice(0, 1200) : '';
  };

  // 모든 접속자가 서버 부하 0%로 똑같은 바닷속 물고기 위치를 보도록 공유 바다 시계(초) 계산
  MulseomOnlineClient.prototype.getSyncedOceanSeconds = function (dt) {
    var targetSec = ((Date.now() + (this.serverTimeOffsetMs || 0)) % 86400000) * 0.001;
    if (typeof this._smoothOceanSec !== 'number' || Math.abs(targetSec - this._smoothOceanSec) > 1.5) {
      this._smoothOceanSec = targetSec;
    } else {
      this._smoothOceanSec += typeof dt === 'number' && dt > 0 ? dt : 0.016;
      this._smoothOceanSec += (targetSec - this._smoothOceanSec) * 0.06;
    }
    return this._smoothOceanSec;
  };

  MulseomOnlineClient.prototype._loadSessionActTrail = function () {
    try {
      var raw = sessionStorage.getItem(SESSION_ACT_TRAIL_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.t)) {
        this._actTrail = parsed.t
          .map(function (s) { return String(s || '').trim().slice(0, 24); })
          .filter(Boolean)
          .slice(-MAX_ACT_TRAIL_STEPS);
        this._actTrailTruncated = Boolean(parsed.tr);
        this._lastTrailSpace = String(parsed.ls || '').trim().slice(0, 24);
        this._lastMeaningfulState = String(parsed.lm || '').trim().slice(0, 48);
        if (this._actTrailTruncated || this._actTrail.length >= 2 || this._lastMeaningfulState) {
          this._hasAnyMeaningfulActivity = true;
          var lastRestored = this._actTrail.length > 0 ? this._actTrail[this._actTrail.length - 1] : '';
          if (lastRestored === '풍경감상') {
            this._lastWalkWasFiller = true;
            this._sawLookOrUiOnce = true;
          } else {
            this._sawMovingOnce = true;
          }
          this._lastMeaningfulAt = Date.now();
        }
      }
    } catch (e) {}
  };

  MulseomOnlineClient.prototype._saveSessionActTrail = function () {
    try {
      sessionStorage.setItem(
        SESSION_ACT_TRAIL_KEY,
        JSON.stringify({
          t: (this._actTrail || []).slice(-MAX_ACT_TRAIL_STEPS),
          tr: Boolean(this._actTrailTruncated),
          ls: this._lastTrailSpace || '',
          lm: this._lastMeaningfulState || ''
        })
      );
    } catch (e) {}
  };

  MulseomOnlineClient.prototype._pushActStep = function (stepLabel, opts) {
    var step = String(stepLabel || '').trim().slice(0, 24);
    if (!step) return false;
    if (!Array.isArray(this._actTrail)) this._actTrail = [];
    var trail = this._actTrail;
    var last = trail.length > 0 ? trail[trail.length - 1] : '';
    var options = opts || {};

    if (options.isChat) {
      if (last === '채팅') {
        trail[trail.length - 1] = '채팅(2)';
        this._lastWalkWasFiller = false;
        return true;
      }
      var chatMatch = /^채팅\((\d+)\)$/.exec(last);
      if (chatMatch) {
        var nextCnt = Math.min(999, (Number(chatMatch[1]) || 1) + 1);
        trail[trail.length - 1] = '채팅(' + nextCnt + ')';
        this._lastWalkWasFiller = false;
        return true;
      }
    }

    if (step === '편지작성' && last === '편지창(미작성)') {
      trail[trail.length - 1] = '편지작성';
      this._lastWalkWasFiller = false;
      return true;
    }

    if (options.isFiller) {
      // '풍경감상' 필러 직후 짧은 산책이 시작되면 '산책' 필러로 자연 승격
      if (last === '풍경감상' && step === '산책') {
        trail[trail.length - 1] = '산책';
        this._lastWalkWasFiller = true;
        return true;
      }
      // 직전 스텝이 공간 진입일 때만 초기 산책·감상을 기록해 핵심 체험 사이의 짧은 노이즈를 억제
      if (last && !isTrailSpaceStep(last)) {
        return false;
      }
    } else if (step === '산책' && (last === '산책' || last === '풍경감상')) {
      // 20초 이상 긴 산책으로 승격
      trail[trail.length - 1] = '산책';
      this._lastWalkWasFiller = false;
      return last !== '산책';
    } else if (!isTrailSpaceStep(step) && (last === '산책' || last === '풍경감상') && this._lastWalkWasFiller) {
      // 짧은 이동·감상 필러('산책' / '풍경감상') 직후 핵심 체험이 이어지면 핵심 체험으로 교체
      trail[trail.length - 1] = step;
      this._lastWalkWasFiller = false;
      return true;
    }

    if (last === step) return false;

    this._lastWalkWasFiller = Boolean(options.isFiller);
    trail.push(step);
    while (trail.length > MAX_ACT_TRAIL_STEPS) {
      trail.shift();
      this._actTrailTruncated = true;
    }
    return true;
  };

  MulseomOnlineClient.prototype._formatActTrail = function (currentSpaceShort) {
    var trail = Array.isArray(this._actTrail) ? this._actTrail : [];
    var spaceShort = String(currentSpaceShort || this._lastTrailSpace || '메인해변').trim() || '메인해변';
    if (
      !this._actTrailTruncated &&
      !this._hasAnyMeaningfulActivity &&
      !this._sawMovingOnce &&
      (trail.length === 0 || (trail.length === 1 && isTrailSpaceStep(trail[0])))
    ) {
      return (trail[0] || spaceShort) + ' → 이동 없음';
    }
    if (trail.length === 0) {
      return spaceShort + ' → 이동 없음';
    }
    var prefix = this._actTrailTruncated ? '… → ' : '';
    return (prefix + trail.join(' → ')).slice(0, 140);
  };

  MulseomOnlineClient.prototype._isModalOpenById = function (id) {
    if (typeof document === 'undefined') return false;
    var el = document.getElementById(id);
    if (!el || el.hidden) return false;
    return !el.classList.contains('hidden');
  };

  MulseomOnlineClient.prototype._recordExplicitAct = function (flagKey, actionLabel) {
    var now = Date.now();
    var step = EXPLICIT_FLAG_TO_STEP[flagKey] || '';
    var changed = false;
    if (step) {
      changed = this._pushActStep(step, { isChat: flagKey === 'chat' });
    }
    this._hasAnyMeaningfulActivity = true;
    this._idleStartMs = 0;
    this._walkStartMs = 0;
    this._lastCoreActionAt = now;
    if (actionLabel) {
      var cleanLabel = String(actionLabel).slice(0, 48);
      this._lastExplicitActText = cleanLabel;
      this._lastExplicitActAt = now;
      this._lastMeaningfulState = cleanLabel.slice(0, 32);
      this._lastMeaningfulAt = now;
      changed = true;
    }
    if (changed) {
      this._saveSessionActTrail();
    }
    this._sampleUserActivityState(true);
  };

  MulseomOnlineClient.prototype._promoteLookActivityIfEligible = function (nowMs) {
    var now = Number(nowMs) || Date.now();
    if (!this._sawLookOrUiOnce) return false;
    if (this._hasAnyMeaningfulActivity || this._sawMovingOnce) return false;
    if (now - (this._clientCreatedAt || now) < 3000) return false;

    this._hasAnyMeaningfulActivity = true;
    if (!this._lastMeaningfulState) {
      this._lastMeaningfulState = '풍경·파도 감상';
      this._lastMeaningfulAt = now;
    }
    var space = String((this.selfState && this.selfState.space) || 'public');
    var spaceShort = SPACE_SHORT_NAMES[space] || '메인해변';
    if (!this._lastTrailSpace) {
      this._lastTrailSpace = spaceShort;
      this._pushActStep(spaceShort);
    } else if (!Array.isArray(this._actTrail) || this._actTrail.length === 0) {
      this._pushActStep(this._lastTrailSpace);
    }
    this._pushActStep('풍경감상', { isFiller: true });
    this._saveSessionActTrail();
    return true;
  };

  MulseomOnlineClient.prototype.notifyCameraOrUiLook = function () {
    var now = Date.now();
    if (now - (this._lastLookNotifyAt || 0) < 2000) return;
    this._lastLookNotifyAt = now;
    this._sawLookOrUiOnce = true;

    if (this._hasAnyMeaningfulActivity || this._sawMovingOnce) return;

    var stayMs = now - (this._clientCreatedAt || now);
    if (stayMs >= 3000) {
      if (this._promoteLookActivityIfEligible(now)) {
        this._flushForegroundStay(true, 'look');
      }
    } else if (!this._lookPromoteTimer) {
      var self = this;
      var waitMs = Math.max(100, 3050 - stayMs);
      this._lookPromoteTimer = setTimeout(function () {
        self._lookPromoteTimer = null;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (self._promoteLookActivityIfEligible(Date.now())) {
          self._flushForegroundStay(true, 'look');
        }
      }, waitMs);
    }
  };

  MulseomOnlineClient.prototype._sampleUserActivityState = function (force) {
    var now = Date.now();
    if (!force && now - (this._lastActSampleAt || 0) < 1000) {
      return {
        lastAction: this._lastActionText,
        activitySummary: this._activitySummaryText
      };
    }
    this._lastActSampleAt = now;

    var app = G.oceanApp || null;
    var space = String((this.selfState && this.selfState.space) || 'public');
    var pose = (this.selfState && this.selfState.pose) || {};

    var spaceLabels = {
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
    var spaceLabel = spaceLabels[space] || '윤슬 해변';
    var spaceShort = SPACE_SHORT_NAMES[space] || '메인해변';

    if (space === 'my_sanctuary' || space.indexOf('sanctuary:') === 0) {
      var sanctOwner = space.indexOf('sanctuary:') === 0 ? space.slice(10).trim() : '';
      var visitingOwner = (app && app.visitingNeighborSanctuary && app.visitingNeighborSanctuary.ownerName)
        ? String(app.visitingNeighborSanctuary.ownerName).trim()
        : '';
      var myCurName = String(
        (app && (app._assignedRoomName || (app.player && app.player.config && app.player.config.name))) ||
        (this.selfState && this.selfState.name) ||
        ''
      ).trim();
      var sanctBase = sanctOwner.replace(/\d+$/, '').trim();
      var myBase = myCurName.replace(/\d+$/, '').trim();
      var isNeighborSanct = Boolean(
        visitingOwner ||
        (sanctOwner && myCurName && sanctOwner !== myCurName && (!sanctBase || sanctBase !== myBase))
      );
      if (isNeighborSanct) {
        var nOwner = visitingOwner || sanctOwner;
        spaceLabel = nOwner ? ('이웃 섬(' + nOwner + ')') : '이웃 섬';
        spaceShort = '이웃섬';
      } else {
        spaceLabel = '내 섬';
        spaceShort = '내섬';
      }
    } else if (space.indexOf('visit_') === 0) {
      spaceLabel = '이웃 섬';
      spaceShort = '이웃섬';
    }

    var trailDirty = false;
    if (this._lastTrailSpace !== spaceShort) {
      this._lastTrailSpace = spaceShort;
      this._walkStartMs = 0;
      if (this._pushActStep(spaceShort)) trailDirty = true;
    }

    var modalState = '';
    var modalStep = '';
    var modalMeaningful = '';
    var modalIsCore = false;
    if (this._isModalOpenById('shell-read-modal')) {
      modalState = '조개편지 읽는 중';
      modalStep = '편지열람';
      modalMeaningful = '조개편지 열람';
      modalIsCore = true;
    } else if (this._isModalOpenById('shell-write-modal')) {
      modalState = '조개편지 작성 창 열람 중';
      modalStep = '편지창(미작성)';
      modalMeaningful = '편지창 열람(미작성)';
      modalIsCore = true;
    } else if (app && app.isWardrobeOpen) {
      modalState = '캐릭터 코디(옷장) 중';
      modalStep = '코디';
      modalMeaningful = '캐릭터 코디';
      modalIsCore = true;
    } else if (this._isModalOpenById('mochi-shop-modal')) {
      modalState = '모찌 상점 구경 중';
      modalStep = '모찌상점';
      modalMeaningful = '모찌 상점 구경';
      modalIsCore = true;
    } else if (this._isModalOpenById('photo-studio-modal') || this._isModalOpenById('photo-modal')) {
      modalState = '사진 촬영·저장 중';
      modalStep = '사진촬영';
      modalMeaningful = '사진 촬영';
      modalIsCore = true;
    } else if (this._isModalOpenById('dalsu-event-intro-modal')) {
      modalState = '모찌 O/X 퀴즈 중';
      modalStep = '모찌퀴즈';
      modalMeaningful = '모찌 O/X 퀴즈';
      modalIsCore = true;
    } else if (
      this._isModalOpenById('axolotl-fortune-modal') ||
      (app && (app._axolotlNpcDialogOpen || app._cocoNpcDialogOpen))
    ) {
      modalState = 'NPC 운세·퀘스트 대화 중';
      modalStep = 'NPC대화';
      modalMeaningful = 'NPC 대화';
      modalIsCore = true;
    } else if (app && app.isSanctuaryDecorating) {
      modalState = '내 섬 꾸미기 중';
      modalStep = '섬꾸미기';
      modalMeaningful = '내 섬 꾸미기';
      modalIsCore = true;
    } else if (app && (app.isSanctuaryFishObserveOpen || app.isFishCustomizingOpen)) {
      modalState = '내 물고기 돌보기·꾸미기 중';
      modalStep = '내물고기';
      modalMeaningful = '내 물고기 돌보기';
      modalIsCore = true;
    } else if (this._isModalOpenById('book-modal')) {
      modalState = '바다 도감 열람 중';
      modalStep = '도감';
      modalMeaningful = '바다 도감 열람';
      modalIsCore = true;
    } else if (this._isModalOpenById('neighbor-cheer-modal') || this._isModalOpenById('sanctuary-guestbook-modal')) {
      modalState = '이웃 섬 방명록 열람 중';
      modalStep = '방명록';
      modalMeaningful = '방명록 열람';
      modalIsCore = true;
    } else if (this._isModalOpenById('account-modal')) {
      modalState = '프로필·로그인 창 열람 중';
      modalMeaningful = '프로필·로그인 창';
    }

    var poseState = '';
    if (modalState) {
      poseState = modalState;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      if (modalIsCore) {
        this._hasAnyMeaningfulActivity = true;
        this._lastCoreActionAt = now;
        if (modalStep && this._pushActStep(modalStep)) trailDirty = true;
      }
      if (modalMeaningful && this._lastMeaningfulState !== modalMeaningful) {
        this._lastMeaningfulState = modalMeaningful;
        this._lastMeaningfulAt = now;
        trailDirty = true;
      }
    } else if (
      this._lastExplicitActText &&
      now - (this._lastExplicitActAt || 0) <= 20000 &&
      !pose.mv && !pose.uw && !pose.sf && !pose.rs && !pose.ot && !pose.tw
    ) {
      poseState = this._lastExplicitActText;
      this._idleStartMs = 0;
    } else if (pose.sw && Number(pose.sm) === 2) {
      poseState = '바다생물과 함께 유영 중';
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      this._lastCoreActionAt = now;
      this._lastMeaningfulState = '바다생물 유영';
      this._lastMeaningfulAt = now;
      if (this._pushActStep('생물유영')) trailDirty = true;
    } else if (pose.uw) {
      poseState = '바닷속 잠수 수영 중';
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      this._lastCoreActionAt = now;
      this._lastMeaningfulState = '바다수영';
      this._lastMeaningfulAt = now;
      if (this._pushActStep('바다수영')) trailDirty = true;
    } else if (pose.sf) {
      poseState = '수면 위 헤엄치는 중';
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      this._lastCoreActionAt = now;
      this._lastMeaningfulState = '바다수영';
      this._lastMeaningfulAt = now;
      if (this._pushActStep('바다수영')) trailDirty = true;
    } else if (pose.ot || pose.tw) {
      poseState = '누워서 파도소리(ASMR) 휴식 중';
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      this._lastCoreActionAt = now;
      this._lastMeaningfulState = 'ASMR 누워 휴식';
      this._lastMeaningfulAt = now;
      if (this._pushActStep('휴식·ASMR')) trailDirty = true;
    } else if (pose.rs) {
      poseState = '모닥불·의자에 앉아 쉬는 중';
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      this._walkStartMs = 0;
      this._lastCoreActionAt = now;
      this._lastMeaningfulState = '앉아서 휴식';
      this._lastMeaningfulAt = now;
      if (this._pushActStep('휴식·ASMR')) trailDirty = true;
    } else if (pose.mv) {
      this._sawMovingOnce = true;
      this._hasAnyMeaningfulActivity = true;
      this._idleStartMs = 0;
      if (!this._walkStartMs) this._walkStartMs = now;
      var walkDurMs = now - this._walkStartMs;
      if (walkDurMs >= 4000) {
        if (this._pushActStep('산책', { isFiller: walkDurMs < 20000 })) trailDirty = true;
      }
      poseState = spaceShort === '내섬' ? '내 섬 둘러보는 중' : '해변 산책·이동 중';
      if (!this._lastMeaningfulState || this._lastMeaningfulState === '풍경·파도 감상' || now - (this._lastCoreActionAt || 0) >= 10000) {
        var walkM = spaceShort === '내섬' ? '내 섬 산책' : '해변 산책';
        if (this._lastMeaningfulState !== walkM) {
          this._lastMeaningfulState = walkM;
          trailDirty = true;
        }
        this._lastMeaningfulAt = now;
      }
    } else {
      this._walkStartMs = 0;
      if (!this._idleStartMs) this._idleStartMs = now;
      if (!this._hasAnyMeaningfulActivity && this._sawLookOrUiOnce && (now - (this._clientCreatedAt || now) >= 3000)) {
        if (this._promoteLookActivityIfEligible(now)) {
          trailDirty = false;
        }
      }
      var idleSec = Math.floor((now - this._idleStartMs) / 1000);
      if (!this._hasAnyMeaningfulActivity && !this._sawMovingOnce && !this._lastMeaningfulState) {
        poseState = '입장 직후 이동 없이 대기';
      } else if (this._lastMeaningfulState && idleSec < 60) {
        poseState = this._lastMeaningfulState + ' 직후';
      } else if (this._lastMeaningfulState) {
        poseState = this._lastMeaningfulState + ' 후 대기 중';
      } else {
        poseState = '머무르며 풍경·파도 감상 중';
      }
    }

    if (trailDirty) {
      this._saveSessionActTrail();
    }

    this._lastActionText = ('[' + spaceLabel + '] ' + poseState).slice(0, 60);
    this._activitySummaryText = this._formatActTrail(spaceShort);

    return {
      lastAction: this._lastActionText,
      activitySummary: this._activitySummaryText
    };
  };

  // 쓰다듬기·선물 같은 순간 행동 공유
  MulseomOnlineClient.prototype.sendAction = function (kind, speciesId, space, extraText, pos) {
    if (!this.selfState.active || !this.isConnected()) return;
    var actId = String(speciesId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    var now = Date.now();
    var isSkyTrampolineAct = actId === 'cf_jelly_jackpot' || actId.indexOf('jelly_jump_') === 0;
    var isWishLanternAct = actId.indexOf('wish_lantern') === 0;
    var isStoneSkipAct = actId.indexOf('ol_sk_') === 0;
    if (isWishLanternAct) {
      if (now - (this._lastLanternActAt || 0) < 120) return;
      this._lastLanternActAt = now;
    } else if (isStoneSkipAct) {
      if (now - (this._lastSkipActAt || 0) < 90) return;
      this._lastSkipActAt = now;
    } else if (!isSkyTrampolineAct) {
      if (now - (this._lastActAt || 0) < 350) return;
      this._lastActAt = now;
    }
    if (actId.indexOf('cf_marsh_') === 0 || actId.indexOf('cf_roast_') === 0 || actId === 'cf_jackpot') {
      this._recordExplicitAct('marsh', '모닥불 마시멜로 굽기');
    } else if (actId === 'cf_jelly_jackpot' || actId.indexOf('jelly_jump_') === 0) {
      this._recordExplicitAct('jelly', '해파리 트램펄린 점프');
    } else if (actId.indexOf('mochi_quiz_') === 0) {
      this._recordExplicitAct('quiz', '모찌 바다 O/X 퀴즈');
    } else if (isWishLanternAct) {
      this._recordExplicitAct('lantern', '소원 풍등 띄우기');
    } else if (actId.indexOf('ol_') === 0) {
      if (actId !== 'ol_clear') this._recordExplicitAct('chill', '해변 휴식·물멍');
    } else if (actId && actId !== 'jump') {
      this._recordExplicitAct('creature', '바다생물 교감·쓰다듬기');
    }
    var payload = {
      t: 'act',
      a: kind === 'gift' ? 'gift' : (kind === 'glow' ? 'glow' : 'pet'),
      f: actId,
      s: space || this.selfState.space
    };
    if (typeof extraText === 'string') {
      var cleanTxt = extraText.replace(/[\x00-\x1F\x7F<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
      if (cleanTxt) payload.txt = cleanTxt;
    }
    if (pos && typeof pos === 'object') {
      if (Number.isFinite(Number(pos.x))) payload.x = Math.round(Number(pos.x) * 100) / 100;
      if (Number.isFinite(Number(pos.y))) payload.y = Math.round(Number(pos.y) * 100) / 100;
      if (Number.isFinite(Number(pos.z))) payload.z = Math.round(Number(pos.z) * 100) / 100;
    }
    this._sendRaw(payload);
  };

  MulseomOnlineClient.prototype.sendMarshKingClaim = function (level) {
    if (!this.selfState.active || !this.isConnected()) return;
    var lv = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    this._recordExplicitAct('marsh', '마시멜로 굽기 성공');
    this._sendRaw({
      t: 'marsh_king_claim',
      level: lv
    });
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

    if (!this.wsBaseUrl || isAutomatedBotClient()) {
      this.closedIntentionally = true;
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
    if (isAutomatedBotClient()) {
      this._emitStatus('unconfigured');
      return;
    }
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
      self._lastServerMsgAt = Date.now();
      self._lastSentPose = null;
      self._lastFramePose = null;
      self._lastSentSpace = null;
      self.anonymousId = getOrCreateAnonymousId();
      self._fgVisible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
      self._fgAccumStartMs = self._fgVisible ? Date.now() : 0;
      if (G.oceanApp) {
        try {
          if (typeof G.oceanApp._getMyNetSpaceId === 'function') {
            self.selfState.space = G.oceanApp._getMyNetSpaceId() || self.selfState.space || 'public';
          }
          if (typeof G.oceanApp._buildMyNetPose === 'function') {
            self.selfState.pose = self._normalizeNetPose(G.oceanApp._buildMyNetPose());
          }
          if (G.oceanApp.player && G.oceanApp.player.config) {
            self.selfState.name = G.ChatFilter.cleanName(G.oceanApp.player.config.name || self.selfState.name);
            self.selfState.cfg = pickCharacterNetConfig(G.oceanApp.player.config);
          }
        } catch (e) {}
      }
      var sampledJoin = self._sampleUserActivityState(true);
      if (!self._initialLoadMs) {
        var rawReady = typeof window !== 'undefined' && typeof window.__mulseomReadyMs === 'number' && window.__mulseomReadyMs > 0
          ? window.__mulseomReadyMs
          : (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0);
        var clampedMs = Math.round(Number(rawReady) || 0);
        if (clampedMs >= 50 && clampedMs <= 120000) {
          self._initialLoadMs = clampedMs;
        }
      }
      self._sendRaw({
        t: 'join',
        visitToken: self.visitToken,
        anonymousId: self.anonymousId,
        isAdmin: isOperatorBrowserFlag(),
        stayMode: 'v2_fg',
        env: self.deviceEnv || '',
        lms: self._initialLoadMs || 0,
        ref: self.inflow ? self.inflow.firstRef : '',
        sref: self.inflow ? self.inflow.sessionRef : '',
        la: sampledJoin.lastAction,
        as: sampledJoin.activitySummary,
        av: 2,
        auth: self._getAuthToken(),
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
      self._lastServerMsgAt = Date.now();
      var data = ev.data;
      if (data === 'pong' || typeof data !== 'string') return;
      var msg;
      try {
        msg = JSON.parse(data);
      } catch (e) {
        return;
      }
      if (!msg || !msg.t) return;
      if (msg.t === 'pong') return;
      self._handleServerMessage(msg);
    };

    socket.onclose = function (ev) {
      if (self.ws !== socket) return;
      self._stopPingLoop();
      if (self._wakeProbeTimer) {
        clearTimeout(self._wakeProbeTimer);
        self._wakeProbeTimer = null;
      }
      self._lastWakeCheckAt = 0;
      self.ws = null;
      self.myId = null;
      if (typeof self.handlers.onResetPeers === 'function') {
        self.handlers.onResetPeers();
      }
      if (self.closedIntentionally) {
        self._emitStatus('disconnected');
        return;
      }
      if (ev && ev.code === 4001) {
        if (!self.reconnectTimer) {
          self._evictedByOtherSession = true;
          self._emitStatus('disconnected');
        }
        return;
      }
      if (ev && ev.code === 4003) {
        self._permanentlyBanned = true;
        self._evictedByOtherSession = true;
        self._emitStatus('disconnected');
        return;
      }
      if (ev && ev.code === 4002 && ev.reason === 'session_replaced') {
        if (!self._handledSessionReplaced && typeof self.handlers.onSessionReplaced === 'function') {
          self.handlers.onSessionReplaced({
            t: 'session_replaced',
            code: 'session_replaced',
            msg: t('chat.system_session_replaced', '다른 기기에서 같은 계정으로 로그인되어 현재 기기에서는 로그아웃되었어요.')
          });
        }
        self._handledSessionReplaced = false;
        var isForegroundActive =
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          (!document.hasFocus || document.hasFocus());
        if (isForegroundActive) {
          self._evictedByOtherSession = false;
          self._scheduleReconnect(1200);
        } else {
          self._evictedByOtherSession = true;
          self._emitStatus('disconnected');
        }
        return;
      }
      if (ev && ev.code === 4000) {
        var isDocVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
        if (isDocVisible) {
          self._evictedByOtherSession = false;
          self.reconnectAttempts = 0;
          self._scheduleReconnect(180);
          return;
        }
        self._evictedByOtherSession = true;
        self._emitStatus('disconnected');
        return;
      }
      if (ev && ev.code === 4002) {
        self._evictedByOtherSession = true;
        self._emitStatus('disconnected');
        return;
      }
      self._evictedByOtherSession = false;
      self._scheduleReconnect();
    };

    socket.onerror = function () {};
  };

  MulseomOnlineClient.prototype._flushForegroundStay = function (isFinalOrPause, reason) {
    var actInfo = this._sampleUserActivityState(true);
    var actSig = actInfo.lastAction + '|' + actInfo.activitySummary;
    var actionChanged = actSig !== (this._lastHbSentActionSig || '');

    var now = Date.now();
    if (!this._fgVisible || !this._fgAccumStartMs || this._fgAccumStartMs <= 0) {
      if (isFinalOrPause && actionChanged && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this._staySeq += 1;
        this._lastHbSentActionSig = actSig;
        this._sendRaw({
          t: 'stay_hb',
          sec: 0,
          seq: this._staySeq,
          vis: this._fgVisible,
          reason: reason || 'pause',
          la: actInfo.lastAction,
          as: actInfo.activitySummary,
          av: 2
        });
      }
      return 0;
    }
    var elapsedMs = Math.max(0, now - this._fgAccumStartMs);
    var deltaSec = Math.floor(elapsedMs / 1000);
    if (deltaSec <= 0) {
      if (isFinalOrPause) {
        this._fgAccumStartMs = now;
        if (actionChanged && this.ws && this.ws.readyState === WebSocket.OPEN) {
          this._staySeq += 1;
          this._lastHbSentActionSig = actSig;
          this._sendRaw({
            t: 'stay_hb',
            sec: 0,
            seq: this._staySeq,
            vis: this._fgVisible,
            reason: reason || 'pause',
            la: actInfo.lastAction,
            as: actInfo.activitySummary,
            av: 2
          });
        }
      }
      return 0;
    }

    // 새로고침이나 다중 탭 환경에서 동일 브라우저의 체류시간이 중복 합산되지 않도록 로컬 타임스탬프 체크
    try {
      var lockKey = 'mulseom_fg_stay_last_ts_v1';
      var lastGlobalTs = Number(localStorage.getItem(lockKey)) || 0;
      if (lastGlobalTs > 0 && now >= lastGlobalTs) {
        var maxWallSec = Math.floor((now - lastGlobalTs) / 1000);
        if (maxWallSec < deltaSec) {
          deltaSec = Math.max(0, maxWallSec);
        }
      }
      if (deltaSec > 0) {
        localStorage.setItem(lockKey, String(now));
      }
    } catch (e) {}

    if (isFinalOrPause) {
      this._fgAccumStartMs = now;
    } else {
      this._fgAccumStartMs += deltaSec * 1000;
    }

    if ((deltaSec > 0 || (isFinalOrPause && actionChanged)) && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._staySeq += 1;
      this._lastHbSentActionSig = actSig;
      this._sendRaw({
        t: 'stay_hb',
        sec: Math.min(120, Math.max(0, deltaSec)),
        seq: this._staySeq,
        vis: this._fgVisible,
        reason: reason || 'periodic',
        la: actInfo.lastAction,
        as: actInfo.activitySummary,
        av: 2
      });
    }
    return deltaSec;
  };

  MulseomOnlineClient.prototype._startPingLoop = function () {
    this._stopPingLoop();
    var self = this;
    this.pingTimer = setInterval(function () {
      if (self.ws && self.ws.readyState === WebSocket.OPEN) {
        if (self._lastServerMsgAt > 0 && Date.now() - self._lastServerMsgAt > 30000) {
          self.reconnectAttempts = 0;
          self._openSocket();
          return;
        }
        self._sendRaw({ t: 'ping' });
      }
    }, 12000);

    // 15초마다 브라우저 전면 표시 시간을 서버에 주기적으로 저장 (ASMR 정적 감상 시간 포함 · 갑작스러운 종료 대비)
    this._stayFlushTimer = setInterval(function () {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        self._fgVisible = false;
        self._fgAccumStartMs = 0;
        return;
      }
      self._fgVisible = true;
      if (!self._fgAccumStartMs) {
        self._fgAccumStartMs = Date.now();
        return;
      }
      self._flushForegroundStay(false, 'periodic');
    }, 15000);
  };

  MulseomOnlineClient.prototype._stopPingLoop = function () {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this._stayFlushTimer) {
      clearInterval(this._stayFlushTimer);
      this._stayFlushTimer = null;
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
      this._lastRawSendAt = Date.now();
      return true;
    } catch (e) {
      return false;
    }
  };

  MulseomOnlineClient.prototype._handleServerMessage = function (msg) {
    switch (msg.t || msg.type) {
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
        this._peerReqAt = {};
        if (typeof msg.serverNow === 'number' && Number.isFinite(msg.serverNow)) {
          this.serverTimeOffsetMs = msg.serverNow - Date.now();
        }
        this.onlineCount = Math.max(1, Number(msg.onlineCount) || 1);
        this.todayCount = Math.max(this.onlineCount, Number(msg.todayCount) || this.todayCount || 1);
        this._emitStatus('connected');
        if (typeof this.handlers.onWelcome === 'function') {
          this.handlers.onWelcome({
            id: this.myId,
            yourName: typeof msg.yourName === 'string' ? msg.yourName : '',
            room: this.room,
            onlineCount: this.onlineCount,
            todayCount: this.todayCount,
            statueLikes: typeof msg.statueLikes === 'number' && Number.isFinite(msg.statueLikes)
              ? Math.max(0, Math.floor(msg.statueLikes))
              : null,
            marshKing: msg.marshKing && typeof msg.marshKing === 'object' ? msg.marshKing : null,
            serverNow: typeof msg.serverNow === 'number' && Number.isFinite(msg.serverNow) ? msg.serverNow : Date.now(),
            lanternState: msg.lanternState && typeof msg.lanternState === 'object' ? msg.lanternState : null,
            peers: Array.isArray(msg.peers) ? msg.peers : [],
            shells: Array.isArray(msg.shells) ? msg.shells : []
          });
        }
        if (this._pendingProfileSync) {
          this._pendingProfileSync = false;
          this.updateProfile({});
        }
        break;
      }
      case 'marsh_king': {
        if (typeof this.handlers.onMarshKing === 'function') {
          this.handlers.onMarshKing(msg.marshKing && typeof msg.marshKing === 'object' ? msg.marshKing : null);
        }
        break;
      }
      case 'lantern_event': {
        if (typeof this.handlers.onLanternEvent === 'function') {
          this.handlers.onLanternEvent(msg);
        }
        break;
      }
      case 'name_assigned': {
        if (msg.name && typeof this.handlers.onNameAssigned === 'function') {
          this.handlers.onNameAssigned(String(msg.name));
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
      case 'peer_act': {
        if (msg.id && msg.id !== this.myId && typeof this.handlers.onPeerAct === 'function') {
          this.handlers.onPeerAct(msg);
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
        if ((msg.fromId || msg.fromName) && msg.fromId !== this.myId && typeof this.handlers.onFriendRequest === 'function') {
          this.handlers.onFriendRequest(msg);
        }
        break;
      }
      case 'friend_res_in': {
        if ((msg.fromId || msg.fromName) && msg.fromId !== this.myId && typeof this.handlers.onFriendResponse === 'function') {
          this.handlers.onFriendResponse(msg);
        }
        break;
      }
      case 'sanctuary_cheer_in': {
        if (typeof this.handlers.onSanctuaryCheer === 'function') {
          this.handlers.onSanctuaryCheer(msg);
        }
        break;
      }
      case 'sanctuary_cheer_delete_in': {
        if (typeof this.handlers.onSanctuaryCheerDelete === 'function') {
          this.handlers.onSanctuaryCheerDelete(msg);
        }
        break;
      }
      case 'sanctuary_fish_live_in': {
        if (typeof this.handlers.onSanctuaryFishLive === 'function') {
          this.handlers.onSanctuaryFishLive(msg);
        }
        break;
      }
      case 'sanctuary_decor_in': {
        if (typeof this.handlers.onSanctuaryDecor === 'function') {
          this.handlers.onSanctuaryDecor(msg);
        }
        break;
      }
      case 'main_beach_layout': {
        if (typeof this.handlers.onMainBeachLayout === 'function') {
          this.handlers.onMainBeachLayout(msg);
        }
        break;
      }
      case 'rider_leaderboard': {
        if (typeof this.handlers.onRiderLeaderboard === 'function') {
          this.handlers.onRiderLeaderboard(msg);
        }
        if (window.Game && window.Game.MulseomRider && typeof window.Game.MulseomRider.onRealtimeLeaderboard === 'function') {
          window.Game.MulseomRider.onRealtimeLeaderboard(msg);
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
      case 'shell_hide': {
        if (msg.id && typeof this.handlers.onShellHide === 'function') {
          this.handlers.onShellHide(msg.id);
        } else if (msg.id && typeof this.handlers.onShellPickup === 'function') {
          this.handlers.onShellPickup(msg.id);
        }
        break;
      }
      case 'shell_like': {
        if (msg.id && typeof this.handlers.onShellLike === 'function') {
          this.handlers.onShellLike(msg);
        }
        break;
      }
      case 'shell_likes_sync': {
        if (Array.isArray(msg.ids) && typeof this.handlers.onShellLikesSync === 'function') {
          this.handlers.onShellLikesSync(msg.ids);
        }
        break;
      }
      case 'notice': {
        if (typeof this.handlers.onNotice === 'function') {
          this.handlers.onNotice(msg);
        }
        break;
      }
      case 'session_replaced': {
        this._handledSessionReplaced = true;
        if (typeof this.handlers.onSessionReplaced === 'function') {
          this.handlers.onSessionReplaced(msg);
        }
        break;
      }
      case 'banned':
      case 'kicked': {
        this.closedIntentionally = true;
        this._evictedByOtherSession = true;
        if (typeof this.handlers.onNotice === 'function') {
          this.handlers.onNotice({
            t: 'notice',
            code: msg.t || 'banned',
            msg:
              msg.msg ||
              (msg.t === 'banned'
                ? t('chat.system_banned', '운영 정책 위반으로 물섬 이용이 영구 제한되었습니다.')
                : t('chat.system_kicked', '운영자에 의해 강제 퇴장되었습니다.'))
          });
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
    if (o.pose !== undefined) this.selfState.pose = this._normalizeNetPose(o.pose);

    this.anonymousId = getOrCreateAnonymousId();
    if (!this.isConnected()) {
      this._pendingProfileSync = true;
      return;
    }
    this._pendingProfileSync = false;
    this._lastSentSpace = this.selfState.space;
    this._lastSentPose = this.selfState.pose;
    this._sendRaw({
      t: 'profile',
      anonymousId: this.anonymousId,
      isAdmin: isOperatorBrowserFlag(),
      auth: this._getAuthToken(),
      active: this.selfState.active,
      name: this.selfState.name,
      cfg: this.selfState.cfg,
      space: this.selfState.space,
      pose: this.selfState.pose
    });
  };

  MulseomOnlineClient.prototype.requestPeerSync = function (peerId) {
    if (!this.isConnected() || !peerId || peerId === this.myId) return false;
    var cleanId = String(peerId).trim().slice(0, 64);
    if (!cleanId) return false;
    var now = Date.now();
    if (!this._peerReqAt) this._peerReqAt = {};
    if (now - (this._peerReqAt[cleanId] || 0) < 3000) return false;
    this._peerReqAt[cleanId] = now;
    return this._sendRaw({
      t: 'req_peer',
      id: cleanId
    });
  };

  // 무료 요금제(10만 요청/일) 한도를 10배 이상 아끼는 스마트 위치 동기화:
  // 1) 가만히 물멍·휴식 중일 때는 불필요한 5초 주기 패킷 완전 제거(무료 ping/pong으로 연결 유지)
  // 2) 같은 공간에 다른 사람이 없을 때도 멈출 때/상태 변화 시 즉시 동기화하고 이동 중에는 1.2초 간격으로 최신 위치 유지
  // 3) 같은 공간에 다른 사람이 있을 때도 방향·속도 보간을 활용해 0.45~0.65초 간격으로 전송량 70% 절감
  MulseomOnlineClient.prototype._normalizeNetPose = function (rawPose) {
    var p = rawPose || {};
    var sw = typeof p.sw === 'string' ? p.sw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    var sm = sw ? (Number(p.sm) === 2 ? 2 : 1) : 0;
    return {
      x: round2(p.x),
      y: round2(p.y),
      z: round2(p.z),
      r: round2(p.r),
      mv: p.mv ? 1 : 0,
      uw: p.uw ? 1 : 0,
      sf: p.sf ? 1 : 0,
      rs: p.rs ? 1 : 0,
      tw: p.tw ? 1 : 0,
      ot: p.ot ? 1 : 0,
      tf: (Number(p.tf) === 1 || Number(p.tf) === 2) ? Number(p.tf) : 0,
      gw: p.gw ? 1 : 0,
      sp: round2(p.sp),
      st: p.st || 'breaststroke',
      sw: sw,
      sm: sm,
      fx: sw ? round2(p.fx) : 0,
      fy: sw ? round2(p.fy) : 0,
      fz: sw ? round2(p.fz) : 0,
      fr: sw ? round2(p.fr) : 0,
      lt: Math.max(0, Math.min(31, Math.floor(Number(p.lt) || 0)))
    };
  };

  MulseomOnlineClient.prototype.flushPoseNow = function (space, rawPose) {
    var pose = this._normalizeNetPose(rawPose);
    this.selfState.space = space || 'public';
    this.selfState.pose = pose;
    this._lastFramePose = pose;
    if (!this.selfState.active || !this.isConnected()) return;
    this._poseSendAcc = 0;
    this._idleKeepAcc = 0;
    this._lastSentSpace = this.selfState.space;
    this._lastSentPose = pose;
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
      tf: pose.tf,
      gw: pose.gw,
      sp: pose.sp,
      st: pose.st,
      sw: pose.sw,
      sm: pose.sm,
      fx: pose.fx,
      fy: pose.fy,
      fz: pose.fz,
      fr: pose.fr,
      lt: pose.lt
    });
  };

  MulseomOnlineClient.prototype.tickPose = function (dt, space, rawPose, peerCountInSpace) {
    var pose = this._normalizeNetPose(rawPose);
    var prevFramePose = this._lastFramePose;
    this._lastFramePose = pose;

    this.selfState.space = space || 'public';
    this.selfState.pose = pose;

    this._sampleUserActivityState(false);

    if (!this.selfState.active || !this.isConnected()) return;
    var nowMs = Date.now();
    if (nowMs - (this._lastRawSendAt || 0) >= 12000) {
      this._sendRaw({ t: 'ping' });
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    var stepDt = typeof dt === 'number' && dt > 0 ? Math.min(dt, 1.0) : 0.016;
    var spaceChanged = this._lastSentSpace !== this.selfState.space;
    this._poseSendAcc += stepDt;
    this._idleKeepAcc += stepDt;
    var forceIdleKeep = this._idleKeepAcc >= 20.0;

    var prev = this._lastSentPose;
    var justStoppedMoving = Boolean(
      (prevFramePose && prevFramePose.mv && !pose.mv) ||
      (prev && prev.mv && !pose.mv)
    );
    var stateChanged =
      spaceChanged ||
      justStoppedMoving ||
      !prev ||
      pose.mv !== prev.mv ||
      pose.uw !== prev.uw ||
      pose.sf !== prev.sf ||
      pose.rs !== prev.rs ||
      pose.tw !== prev.tw ||
      pose.ot !== prev.ot ||
      pose.tf !== prev.tf ||
      pose.gw !== prev.gw ||
      pose.st !== prev.st ||
      pose.sw !== prev.sw ||
      pose.sm !== prev.sm ||
      pose.lt !== prev.lt;

    var jumpedDistance = !prev || ((pose.x - prev.x) * (pose.x - prev.x) + (pose.z - prev.z) * (pose.z - prev.z) > 1.44);
    var hasSameSpacePeers = (Number(peerCountInSpace) || 0) > 0;
    var isSkyAirborne = Number(pose.y) > 2.2;
    var isLiveSwimTogether = Boolean(pose && pose.sw && Number(pose.sm) === 2);
    var minInterval = spaceChanged
      ? 0
      : !hasSameSpacePeers
        ? (stateChanged || justStoppedMoving ? 0.08 : (isLiveSwimTogether ? 0.35 : (pose.mv || jumpedDistance ? 1.2 : 8.0)))
        : isSkyAirborne
          ? 0.065
          : stateChanged
            ? 0.06
            : isLiveSwimTogether
              ? 0.10
              : pose.sw
                ? 0.16
                : 0.18;

    if (this._poseSendAcc < minInterval && !forceIdleKeep) return;

    var changed = stateChanged;
    if (!changed && prev) {
      var dx = pose.x - prev.x;
      var dy = pose.y - prev.y;
      var dz = pose.z - prev.z;
      var dr = Math.abs(pose.r - prev.r);
      if (dr > Math.PI) dr = Math.abs(dr - Math.PI * 2);
      changed = dx * dx + dy * dy + dz * dz > 0.012 || dr > 0.08;
      if (!changed && pose.sw) {
        var dfx = pose.fx - (prev.fx || 0);
        var dfy = pose.fy - (prev.fy || 0);
        var dfz = pose.fz - (prev.fz || 0);
        var dfr = Math.abs((pose.fr || 0) - (prev.fr || 0));
        if (dfr > Math.PI) dfr = Math.abs(dfr - Math.PI * 2);
        changed = dfx * dfx + dfy * dfy + dfz * dfz > (isLiveSwimTogether ? 0.006 : 0.03) || dfr > 0.05;
      }
    }

    // 제자리에 멈춰 쉬고 있을 때도 20초마다 1회씩은 생존·위치 유지 패킷을 전송해 유령 세션 오탐 방지
    if (!changed && !forceIdleKeep) return;

    this._poseSendAcc = 0;
    this._idleKeepAcc = 0;
    this._lastSentSpace = this.selfState.space;
    this._lastSentPose = pose;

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
      tf: pose.tf,
      gw: pose.gw,
      sp: pose.sp,
      st: pose.st,
      sw: pose.sw,
      sm: pose.sm,
      fx: pose.fx,
      fy: pose.fy,
      fz: pose.fz,
      fr: pose.fr,
      lt: pose.lt
    });
  };

  MulseomOnlineClient.prototype.prepareAndSendChat = function (rawText, emote, isEmote, isProximityFreeChat) {
    var now = Date.now();
    this._chatTimes = this._chatTimes.filter(function (ts) {
      return now - ts < 10000;
    });

    var cleaned = normalizeInput(rawText || '').replace(/\s+/g, ' ').trim();
    var isProx = Boolean(cleaned || isProximityFreeChat);

    if (cleaned) {
      var checkRes = validateProximityChat(cleaned);
      if (!checkRes.ok) {
        return {
          ok: false,
          blocked: true,
          flagged: true,
          reason: checkRes.reason || t('chat.filter_default', '바르고 고운 말로 대화해 주세요.')
        };
      }
      cleaned = checkRes.text;
    }

    var tooFast = now - this._lastChatAt < 900;
    var tooMany = this._chatTimes.length >= 5;
    var duplicateSpam =
      !isEmote &&
      cleaned.length > 0 &&
      cleaned === this._lastChatText &&
      now - this._lastChatAt < 2500;

    if (tooFast || tooMany || duplicateSpam) {
      return {
        ok: false,
        blocked: false,
        reason: t('chat.chat_rate_limit', '조금만 천천히 말해 주세요.')
      };
    }

    this._chatTimes.push(now);
    this._lastChatAt = now;
    if (cleaned) this._lastChatText = cleaned;
    this._recordExplicitAct(
      cleaned ? 'chat' : 'emote',
      cleaned ? '말풍선 채팅 대화' : '인사·감정표현'
    );

    if (this.isConnected()) {
      this._sendRaw({
        t: 'chat',
        text: cleaned,
        emote: emote || 'wave',
        isEmote: Boolean(isEmote),
        prox: isProx
      });
    }

    return {
      ok: true,
      text: cleaned,
      flagged: false,
      prox: isProx
    };
  };

  MulseomOnlineClient.prototype.reportPeerChat = function (targetPeerId, targetName, reasonText) {
    if (!this.isConnected()) return false;
    this._sendRaw({
      t: 'report_chat',
      targetId: String(targetPeerId || '').slice(0, 64),
      targetName: String(targetName || '').slice(0, 24),
      text: String(reasonText || '').slice(0, 80)
    });
    return true;
  };

  MulseomOnlineClient.prototype.checkShellLetterRateLimit = function (cleanText) {
    var now = Date.now();
    this._shellLetterTimes = this._shellLetterTimes.filter(function (ts) {
      return now - ts < SHELL_LETTER_WINDOW_MS;
    });
    if (cleanText && cleanText === this._lastShellLetterText) {
      return {
        ok: false,
        reason: t('chat.shell_dup', '같은 내용의 조개편지는 반복해서 남길 수 없어요.')
      };
    }
    if (now - this._lastShellLetterAt < SHELL_LETTER_COOLDOWN_MS) {
      var remain = Math.max(1, Math.ceil((SHELL_LETTER_COOLDOWN_MS - (now - this._lastShellLetterAt)) / 1000));
      return {
        ok: false,
        reason: t('chat.shell_cooldown', { sec: remain }, '조개편지는 ' + remain + '초 뒤에 다시 남길 수 있어요.')
      };
    }
    if (this._shellLetterTimes.length >= SHELL_LETTER_MAX_PER_WINDOW) {
      return {
        ok: false,
        reason: t('chat.shell_window_limit', '조개편지를 너무 자주 남겼어요. 잠시 후 다시 이용해 주세요.')
      };
    }
    return { ok: true };
  };

  MulseomOnlineClient.prototype.recordShellLetterSent = function (cleanText) {
    var now = Date.now();
    this._shellLetterTimes = this._shellLetterTimes.filter(function (ts) {
      return now - ts < SHELL_LETTER_WINDOW_MS;
    });
    this._shellLetterTimes.push(now);
    this._lastShellLetterAt = now;
    this._lastShellLetterText = cleanText || '';
  };

  MulseomOnlineClient.prototype._resolvePeerTarget = function (toId, toName) {
    var cleanId = typeof toId === 'string' ? toId.trim() : '';
    var cleanName = typeof toName === 'string' ? G.ChatFilter.cleanName(toName) : '';
    var app = G.oceanApp;
    if (app && app.remotePeers && typeof app.remotePeers.values === 'function') {
      var matchedById = cleanId && typeof app.remotePeers.get === 'function' ? app.remotePeers.get(cleanId) : null;
      if (matchedById && (!cleanName || (matchedById.cfg && matchedById.cfg.name === cleanName))) {
        return {
          toId: matchedById.id || cleanId,
          toName: (matchedById.cfg && matchedById.cfg.name) || cleanName
        };
      }
      if (cleanName) {
        var iter = app.remotePeers.values();
        for (var step = iter.next(); !step.done; step = iter.next()) {
          var peer = step.value;
          if (peer && peer.cfg && peer.cfg.name === cleanName) {
            return {
              toId: peer.id || '',
              toName: cleanName
            };
          }
        }
        return {
          toId: '',
          toName: cleanName
        };
      }
    }
    return {
      toId: cleanId,
      toName: cleanName
    };
  };

  MulseomOnlineClient.prototype.sendFriendRequest = function (toId, toName) {
    if (!this.isConnected()) return false;
    var target = this._resolvePeerTarget(toId, toName);
    this._recordExplicitAct('friend', '친구 신청·교류');
    return this._sendRaw({
      t: 'friend_req',
      toId: target.toId || '',
      toName: target.toName || ''
    });
  };

  MulseomOnlineClient.prototype.sendFriendResponse = function (toId, toName, accepted) {
    if (!this.isConnected()) return false;
    var target = this._resolvePeerTarget(toId, toName);
    this._recordExplicitAct('friend', '친구 신청·교류');
    return this._sendRaw({
      t: 'friend_res',
      toId: target.toId || '',
      toName: target.toName || '',
      accepted: Boolean(accepted)
    });
  };

  MulseomOnlineClient.prototype.sendSanctuaryDecor = function (decors) {
    if (!this.isConnected() || !Array.isArray(decors)) return false;
    this._recordExplicitAct('decor', '내 섬 꾸미기');
    return this._sendRaw({
      t: 'sanctuary_decor',
      decors: decors.slice(0, 60)
    });
  };

  MulseomOnlineClient.prototype.sendMainBeachLayout = function (layout) {
    if (!this.isConnected() || !Array.isArray(layout)) return false;
    return this._sendRaw({
      t: 'main_beach_layout',
      type: 'main_beach_layout',
      layout: layout.slice(0, 80)
    });
  };

  MulseomOnlineClient.prototype.sendSanctuaryCheer = function (payload) {
    if (!this.isConnected() || !payload) return false;
    var msgStr = String(payload.message || '').slice(0, 60);
    if (!msgStr) return false;
    var v = validateShellLetter(msgStr);
    if (!v.ok) return false;
    this._recordExplicitAct('cheer', '이웃 섬 방명록 작성');
    return this._sendRaw({
      t: 'sanctuary_cheer',
      id: String(payload.id || '').slice(0, 36),
      targetOwnerName: String(payload.targetOwnerName || '').slice(0, 16),
      targetOwnerId: String(payload.targetOwnerId || '').slice(0, 48),
      message: v.text,
      x: Number.isFinite(Number(payload.x)) ? round2(payload.x) : null,
      z: Number.isFinite(Number(payload.z)) ? round2(payload.z) : null,
      rotY: Number.isFinite(Number(payload.rotY)) ? round2(payload.rotY) : 0
    });
  };

  MulseomOnlineClient.prototype.sendSanctuaryCheerDelete = function (payload) {
    if (!this.isConnected() || !payload || !payload.id) return false;
    return this._sendRaw({
      t: 'sanctuary_cheer_delete',
      id: String(payload.id).slice(0, 48),
      targetOwnerName: String(payload.targetOwnerName || '').slice(0, 24),
      targetOwnerId: String(payload.targetOwnerId || '').slice(0, 64)
    });
  };

  MulseomOnlineClient.prototype.sendSanctuaryFishLive = function (payload) {
    if (!this.isConnected() || !payload) return false;
    if (payload.ownerName === '__mulseom_statue__') {
      if (payload.event === 'statue_like') {
        this._recordExplicitAct('statue', '물섬 동상 하트 누르기');
      }
    } else if (payload.event && payload.event !== 'sync') {
      this._recordExplicitAct('myFish', '나만의 물고기 돌보기');
    }
    return this._sendRaw({
      t: 'sanctuary_fish_live',
      ownerName: String(payload.ownerName || '').slice(0, 24),
      ownerId: String(payload.ownerId || '').slice(0, 64),
      event: String(payload.event || 'sync').slice(0, 32),
      fish: payload.fish ? sanitizeNetCustomFish(payload.fish) : null,
      fishes: Array.isArray(payload.fishes) ? payload.fishes.map(sanitizeNetCustomFish).filter(Boolean).slice(0, 10) : null
    });
  };

  MulseomOnlineClient.prototype.sendShellDrop = function (item) {
    if (!this.isConnected() || !item) return false;
    var msgStr = item.message ? Array.from(String(item.message)).slice(0, 100).join('') : '';
    var topicStr = item.topic ? String(item.topic).trim().toLowerCase() : '';
    if (topicStr !== 'worry' && topicStr !== 'wish' && topicStr !== 'comfort' && topicStr !== 'record') {
      topicStr = '';
    }
    if (msgStr) {
      var v = validateShellLetter(msgStr);
      if (!v.ok) return false;
      msgStr = v.text;
      this._recordExplicitAct('letterWrite', '조개편지 작성 완료');
    } else {
      topicStr = '';
      this._recordExplicitAct('shellDrop', '해변 조개 놓기');
    }
    return this._sendRaw({
      t: 'shell_drop',
      id: item.id || '',
      kindIndex: Number(item.kindIndex) || 0,
      x: round2(item.x),
      z: round2(item.z),
      rotY: round2(item.rotY),
      message: msgStr,
      topic: topicStr
    });
  };

  MulseomOnlineClient.prototype.sendShellPickup = function (shellId) {
    if (!this.isConnected() || !shellId) return false;
    return this._sendRaw({
      t: 'shell_pickup',
      id: String(shellId)
    });
  };

  MulseomOnlineClient.prototype.sendShellReport = function (shellId, reason) {
    if (!this.isConnected() || !shellId) return false;
    return this._sendRaw({
      t: 'shell_report',
      id: String(shellId),
      reason: String(reason || 'profanity')
    });
  };

  MulseomOnlineClient.prototype.sendShellLike = function (shellId, liked) {
    if (!this.isConnected() || !shellId) return false;
    if (liked !== false) {
      this._recordExplicitAct('letterLike', '조개편지 공감(하트)');
    }
    return this._sendRaw({
      t: 'shell_like',
      id: String(shellId),
      liked: liked !== false
    });
  };

  MulseomOnlineClient.prototype.adminManageShells = function (password, action, shellId, customBaseUrl, extraBody) {
    var base = String(customBaseUrl || this.httpBaseUrl || '').replace(/\/+$/, '');
    if (!base) {
      return Promise.reject(new Error(t('chat.admin_no_url', '실시간 서버 주소가 설정되지 않았어요.')));
    }
    var url = base + '/admin/shells';
    var payload = Object.assign({
      room: this.room || 'island-1',
      action: action || 'list',
      id: shellId || ''
    }, extraBody || {});
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + String(password || '').trim()
      },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || !data || !data.ok) {
          throw new Error((data && data.error) || t('chat.admin_req_fail', '요청을 처리하지 못했어요.'));
        }
        return data;
      });
    });
  };

  MulseomOnlineClient.prototype.getCurrentChannelInfo = function () {
    var curRoom = this.room || 'island-1';
    for (var i = 0; i < CHANNEL_LIST.length; i++) {
      if (CHANNEL_LIST[i].id === curRoom) {
        var baseCh = CHANNEL_LIST[i];
        var loc = getLocalizedChannelMeta(baseCh.num, baseCh);
        return {
          id: baseCh.id,
          num: baseCh.num,
          name: loc.name,
          shortLabel: loc.shortLabel,
          desc: loc.desc
        };
      }
    }
    var m = /(\d+)$/.exec(curRoom);
    var num = m ? parseInt(m[1], 10) : 1;
    var locFb = getLocalizedChannelMeta(num);
    return {
      id: curRoom,
      num: num,
      name: locFb.name,
      shortLabel: locFb.shortLabel,
      desc: locFb.desc
    };
  };

  MulseomOnlineClient.prototype.switchRoom = function (targetRoom) {
    var cleanRoom = normalizeChannelRoomId(targetRoom);
    if (!cleanRoom || cleanRoom === this.room) return false;
    this._flushForegroundStay(true, 'switch_room');
    this.room = cleanRoom;
    this.reconnectAttempts = 0;
    this.closedIntentionally = false;
    if (typeof this.handlers.onResetPeers === 'function') {
      this.handlers.onResetPeers();
    }
    this._openSocket();
    return true;
  };
  MulseomOnlineClient.prototype.switchChannel = MulseomOnlineClient.prototype.switchRoom;

  MulseomOnlineClient.prototype.fetchChannels = function (forceRefresh) {
    var self = this;
    var fallbackList = CHANNEL_LIST.map(function (ch) {
      var loc = getLocalizedChannelMeta(ch.num, ch);
      return {
        id: ch.id,
        num: ch.num,
        name: loc.name,
        shortLabel: loc.shortLabel,
        desc: loc.desc,
        onlineCount: ch.id === self.room && self.isConnected() ? Math.max(1, self.onlineCount) : 0,
        maxPlayers: 50
      };
    });
    if (!this.httpBaseUrl) {
      return Promise.resolve({ ok: true, maxPlayers: 50, channels: fallbackList });
    }
    var url = this.httpBaseUrl + '/channels' + (forceRefresh ? '?refresh=1' : '');
    return fetch(url, { method: 'GET' })
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.channels)) {
          return { ok: true, maxPlayers: 50, channels: fallbackList };
        }
        var validIds = new Set(CHANNEL_LIST.map(function (c) { return c.id; }));
        var merged = (Array.isArray(data.channels) ? data.channels : [])
          .filter(function (ch) { return ch && validIds.has(ch.id); })
          .map(function (ch, idx) {
            var meta = CHANNEL_LIST.find(function (c) { return c.id === ch.id; }) || CHANNEL_LIST[idx] || {};
            var count = Math.max(0, Number(ch.onlineCount) || 0);
            if (ch.id === self.room && self.isConnected()) {
              count = Math.max(1, self.onlineCount, count);
            }
            var num = Number(ch.num || meta.num || (idx + 1));
            var loc = getLocalizedChannelMeta(num, meta);
            return {
              id: ch.id || meta.id || ('island-' + (idx + 1)),
              num: num,
              name: loc.name || ch.name,
              shortLabel: loc.shortLabel,
              desc: loc.desc || ch.desc || '',
              onlineCount: count,
              maxPlayers: Number(ch.maxPlayers) || Number(data.maxPlayers) || 50
            };
          });
        return {
          ok: true,
          maxPlayers: Number(data.maxPlayers) || 50,
          channels: merged.length > 0 ? merged : fallbackList
        };
      })
      .catch(function () {
        return { ok: true, maxPlayers: 50, channels: fallbackList };
      });
  };

  MulseomOnlineClient.prototype.disconnect = function () {
    this.closedIntentionally = true;
    if (this._lookPromoteTimer) {
      clearTimeout(this._lookPromoteTimer);
      this._lookPromoteTimer = null;
    }
    var actInfo = this._sampleUserActivityState(true);
    this._flushForegroundStay(true, 'disconnect');
    this._stopPingLoop();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({
            t: 'leave',
            la: actInfo.lastAction,
            as: actInfo.activitySummary,
            av: 2
          }));
        }
        this.ws.close(1000, 'leave');
      } catch (e) {
        // 무시
      }
      this.ws = null;
    }
  };

  G.OnlineClient = MulseomOnlineClient;
})();
