// 물섬(MULSEOM) 통합 안전 필터 (욕설·비속어 · 음담패설·성적 표현 · 성희롱·혐오·괴롭힘 · 전화번호·SNS · 광고·링크 · 반복 도배)

export const ALLOWED_SPEECH_PHRASES = [
  '안녕하세요!',
  '안녕히계세요~',
  '같이 바다 구경할래요?',
  '같이 여기 누울까요?',
  '네',
  '아니요',
  '고마워요!'
];

export const ALLOWED_SPEECH_SET = new Set(ALLOWED_SPEECH_PHRASES);

// 투명 공백·한글 채움 문자(ㅤ)·제어 문자 제거 정규식
const INVISIBLE_CHARS = /[\u0000-\u001F\u007F\u115F\u1160\u200B-\u200F\u2028-\u202F\u3164\uFEFF\uFFA0]/g;

// 1) 정상 일상어·바다 어휘 사전 마스킹 (욕설 부분문자열과 경계가 겹치는 정상 표현 보호)
const SAFE_PATTERNS = [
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

const SAFE_JAMO_GREETING = /([ㄱ-ㅎ]?)(?:ㄱㅅ|ㄳ|ㅈㅅ|ㅅㄱ|ㅊㅋ|ㅂㅂ|ㅎㅇ|ㅇㅈ|ㄹㅇ|ㅇㅋ|ㅈㅈ|ㅇㄷ|ㄱㄷ|ㅍㅇㅌ|ㅇㅇ|ㄴㄴ|ㄷㄷ){1,2}(?![ㄱ-ㅊㅌ-ㅍ])/g;

// 2) 욕설·비속어·초성 약어
const KOR_PROFANITY_WORDS = [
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

// 3) 음담패설·성적 표현
const KOR_SEXUAL_WORDS = [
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
const CONTEXTUAL_SEXUAL_PATTERNS = [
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

// 4) 성희롱·혐오·괴롭힘 표현
const KOR_HARASSMENT_WORDS = [
  '한남충', '한녀충', '피싸개', '김치녀', '된장녀', '맘충', '틀딱', '틀딱충', '급식충', '일베충', '메갈', '워마드', '페미년',
  '보슬아치', '자박꼼', '삼일한', '퐁퐁남', '홍어새끼', '전라디언', '경상디언', '운지',
  '짱깨', '쪽바리', '섬짱깨', '깜둥이', '똥꼬충', '게이새끼', '레즈년',
  '장애년', '장애놈', '장애새끼', '장애인새끼', '찐따새끼', '찐따년', '찐따놈', '고아새끼', '고아년', '고아놈',
  '죽어라', '나가죽어', '패죽이', '쳐죽이', '때려죽이', '찢어죽이', '자살해', '재기해', '목매달', '투신해', '자해해',
  '칼부림', '살인예고', '신상털', '스토킹', '왕따시', '돼지년', '돼지놈', '몰카충', '로리충', '페도충', '여미새', '남미새'
];

const NUM_SLANG_PATTERNS = [
  /(?:시|씨|십|씹|ㅅ|ㅆ)\s*8/i,
  /\bc\s*8\b/i,
  /18\s*(?:놈|년|새|ㅅㄲ|색|세|련)/i
];

const ENG_PROFANITY_WORDS = [
  'fuck', 'fuxk', 'fvck', 'phuck', 'motherfucker', 'bullshit', 'bitch', 'sonofabitch',
  'asshole', 'bastard', 'dickhead', 'cunt', 'nigger', 'nigga', 'faggot', 'retard',
  'tlqkf', 'qudtls', 'whssk', 'wlfkf', 'rotorl', 'smrmawk', 'slaldml', 'ajwjfl'
];

const ENG_SEXUAL_WORDS = [
  'pussy', 'whore', 'slut', 'pornhub', 'onlyfans', 'hentai', 'blowjob', 'handjob', 'fetish', 'bdsm',
  'qhwl', 'wkwl', 'tprtm'
];

const ENG_BOUNDARY_PROFANITY = /\b(?:shit|wtf|stfu|gtfo|ass)\b/i;
const ENG_BOUNDARY_SEXUAL = /\b(?:sex|porn|nude|nsfw|dick|cock|cum|boobs|penis|vagina|horny|milf|rape)\b/i;

const KOR_SEP = '(?:[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z]|[lI]){0,3}';

function escapeChar(ch) {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildKorPatterns(words) {
  return words.map(w => new RegExp(Array.from(w).map(escapeChar).join(KOR_SEP), 'gi'));
}

function buildEngPatterns(words) {
  return words.map(w => new RegExp(Array.from(w).map(escapeChar).join('[^a-zA-Z]{0,2}'), 'gi'));
}

const KOR_PROFANITY_PATTERNS = buildKorPatterns(KOR_PROFANITY_WORDS);
const KOR_SEXUAL_PATTERNS = buildKorPatterns(KOR_SEXUAL_WORDS);
const KOR_HARASSMENT_PATTERNS = buildKorPatterns(KOR_HARASSMENT_WORDS);

const ENG_PROFANITY_PATTERNS = buildEngPatterns(ENG_PROFANITY_WORDS);
const ENG_SEXUAL_PATTERNS = buildEngPatterns(ENG_SEXUAL_WORDS);

// 자모 분리 우회 탐지
const CHOSEONG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNGSEONG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const JAMO_SPLIT_TRIGGER = /[ㄱ-ㅎ][^가-힣a-zA-Z]{0,2}[ㅏ-ㅣ]/;
const JAMO_PROFANITY_STEMS = [
  'ㅅㅣㅂㅏㄹ', 'ㅆㅣㅂㅏㄹ', 'ㅅㅣㅂㅏ', 'ㅆㅣㅂㅏ', 'ㅅㅣㅃㅏㄹ', 'ㅆㅣㅃㅏㄹ', 'ㅅㅣㅍㅏㄹ', 'ㅆㅣㅍㅏㄹ',
  'ㅂㅕㅇㅅㅣㄴ', 'ㅂㅠㅇㅅㅣㄴ', 'ㅂㅣㅇㅅㅣㄴ', 'ㄱㅐㅅㅐㄲㅣ', 'ㄱㅐㅅㅐㄱㅣ', 'ㅆㅣㅂㅅㅐ',
  'ㅈㅗㄴㄴㅏ', 'ㅈㅗㄹㄹㅏ', 'ㅈㅣㄹㅏㄹ', 'ㅇㅕㅁㅂㅕㅇ', 'ㄴㅡㄱㅡㅁ', 'ㄴㅣㅇㅐㅁㅣ', 'ㅇㅐㅁㅣ', 'ㅇㅐㅂㅣ', 'ㅁㅣㅊㅣㄴ'
];
const JAMO_SEXUAL_STEMS = [
  'ㅂㅗㅈㅣ', 'ㅈㅏㅈㅣ', 'ㅅㅔㄱㅅㅡ', 'ㅆㅔㄱㅅㅡ', 'ㅊㅏㅇㄴㅕ', 'ㄱㅓㄹㄹㅔ', 'ㅇㅑㄷㅗㅇ', 'ㅈㅏㅇㅟ', 'ㄱㅏㅇㄱㅏㄴ'
];

// 5) 전화번호 · SNS 계정 · 개인 연락처 패턴
const CONTACT_KOR_WORDS = [
  '카톡', '카카오톡', '오픈톡', '오픈채팅', '오픈카톡', '옾챗', '옵챗', '톡디', '카디',
  '페메', '페이스북', '트위터', '엑스계정',
  '텔레그램', '텔레방', '라인아이디', '디스코드', '디코방', '틱톡', '스냅챗', '위챗',
  '연락처', '전화번호', '폰번호', '휴대폰번호', '전번', '번따', '번호주', '번호남', '번호따',
  '연락주', '연락해', '아이디남', '계정남'
];
const CONTACT_KOR_PATTERNS = buildKorPatterns(CONTACT_KOR_WORDS);
const CONTACT_ENG_PATTERN = /\b(?:kakao|kakaotalk|openchat|telegram|discord|snapchat|wechat|whatsapp|line\s*id|kakao\s*id)\b/i;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const HANDLE_PATTERN = /(?:^|[\s(])@[a-zA-Z0-9_.]{2,}/;
const PHONE_PATTERN = /(?:01[016789]|02|0[3-6][1-5]?|070|050\d?)[\s.\-_/*~]*\d{3,4}[\s.\-_/*~]*\d{4}/;
const LONG_DIGIT_SEQ_PATTERN = /(?:\d[\s.\-_/*~]*){8,}/;
const KOR_PHONE_PHONETIC = /(?:공일공|영일영|공일영|제로원제로)|(?:[공영일이삼사오육칠팔구][\s.\-_]*){8,}/;
const SAFE_DATE_TIME_STRIP = /\b20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일?|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*시\s*\d{1,2}\s*분/g;

// 6) 광고 · 외부 링크 패턴
const URL_LINK_PATTERN = /https?:\/\/|\bwww\.[a-zA-Z0-9-]|(?:^|[^@a-zA-Z0-9._+-])[a-zA-Z0-9-]{2,}\s*\.\s*(?:com|net|org|kr|co\.kr|go\.kr|or\.kr|me|io|gg|xyz|shop|store|site|link|page|app|dev|tv|cc|ly|to|gl|be|fm|ai|club|info|biz)\b|(?:bit\.ly|tinyurl|t\.me|open\.kakao|discord\.gg|naver\.me|forms\.gle|youtu\.be|linktr\.ee)/i;
const AD_SPAM_WORDS = [
  '무료나눔', '무료증정', '수익보장', '고수익', '원금보장', '재택부업', '단기알바', '알바모집',
  '투자리딩', '리딩방', '코인리딩', '주식리딩', '급등주', '토토', '바카라', '카지노', '사다리타기',
  '슬롯머신', '꽁머니', '첫충', '매충', '먹튀', '성인용품', '대출상담', '작업대출', '소액결제',
  '현금화', '분양문의', '홍보합니다', '광고합니다', '구매문의', '판매합니다', '할인코드', '추천인코드', '초대코드', '가입코드'
];
const AD_SPAM_PATTERNS = buildKorPatterns(AD_SPAM_WORDS);

function normalizeInput(raw) {
  return String(raw || '')
    .replace(INVISIBLE_CHARS, '')
    .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .normalize('NFC');
}

function decomposeHangulToJamo(str) {
  let out = '';
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const cho = Math.floor(offset / 588);
      const jung = Math.floor((offset % 588) / 28);
      const jong = offset % 28;
      out += CHOSEONG[cho] + JUNGSEONG[jung] + JONGSEONG[jong];
    } else if (code >= 0x3131 && code <= 0x3163) {
      out += ch;
    }
  }
  return out;
}

function maskSafeWords(raw) {
  let s = normalizeInput(raw);
  for (const re of SAFE_PATTERNS) {
    re.lastIndex = 0;
    s = s.replace(re, '〇');
  }
  s = s.replace(SAFE_JAMO_GREETING, (full, before) => (before ? full : '〇'));
  return s;
}

function testPatternList(patterns, text) {
  for (const re of patterns) {
    re.lastIndex = 0;
    if (re.test(text)) return true;
  }
  return false;
}

export function detectTextViolationCategory(text) {
  const raw = String(text || '');
  if (!raw.trim()) return null;

  const rawNorm = normalizeInput(raw);
  const rawCompact = rawNorm.replace(/[\s~`!@#$%^&*()_\-+=\[\]{}|\\;:'",.<>/?0-9ㄱ-ㅎㅏ-ㅣ]+/g, '');
  for (const pattern of CONTEXTUAL_SEXUAL_PATTERNS) {
    if (pattern.test(rawNorm) || pattern.test(rawCompact)) {
      return 'sexual';
    }
  }

  const masked = maskSafeWords(raw);

  // 1) 음담패설·성적 표현
  if (ENG_BOUNDARY_SEXUAL.test(masked) || testPatternList(KOR_SEXUAL_PATTERNS, masked) || testPatternList(ENG_SEXUAL_PATTERNS, masked)) {
    return 'sexual';
  }

  // 2) 성희롱·혐오·괴롭힘
  if (testPatternList(KOR_HARASSMENT_PATTERNS, masked)) {
    return 'harassment';
  }

  // 3) 욕설·비속어·약어
  for (const re of NUM_SLANG_PATTERNS) {
    if (re.test(masked)) return 'profanity';
  }
  if (ENG_BOUNDARY_PROFANITY.test(masked) || testPatternList(KOR_PROFANITY_PATTERNS, masked) || testPatternList(ENG_PROFANITY_PATTERNS, masked)) {
    return 'profanity';
  }

  if (JAMO_SPLIT_TRIGGER.test(masked)) {
    const jamoStream = decomposeHangulToJamo(masked);
    for (const stem of JAMO_SEXUAL_STEMS) {
      if (jamoStream.includes(stem)) return 'sexual';
    }
    for (const stem of JAMO_PROFANITY_STEMS) {
      if (jamoStream.includes(stem)) return 'profanity';
    }
  }

  return null;
}

export function hasProfanity(text) {
  return Boolean(detectTextViolationCategory(text));
}

export function hasContactOrSnsInfo(text) {
  const norm = normalizeInput(text);
  if (!norm.trim()) return false;

  if (EMAIL_PATTERN.test(norm) || HANDLE_PATTERN.test(norm)) return true;
  if (CONTACT_ENG_PATTERN.test(norm) || testPatternList(CONTACT_KOR_PATTERNS, norm)) return true;
  if (KOR_PHONE_PHONETIC.test(norm)) return true;

  const dateStripped = norm.replace(SAFE_DATE_TIME_STRIP, ' ');
  if (PHONE_PATTERN.test(dateStripped) || LONG_DIGIT_SEQ_PATTERN.test(dateStripped)) return true;

  return false;
}

export function hasAdOrExternalLink(text) {
  const norm = normalizeInput(text);
  if (!norm.trim()) return false;
  if (URL_LINK_PATTERN.test(norm)) return true;
  if (testPatternList(AD_SPAM_PATTERNS, norm)) return true;
  return false;
}

export function hasRepetitiveSpam(text) {
  const norm = normalizeInput(text).replace(/\s+/g, ' ').trim();
  if (!norm) return false;
  const compact = norm.replace(/\s+/g, '');
  // ㅋ, ㅎ, ㅠ, ㅜ는 20개까지 허용(21개 이상 차단), 일본어 웃음(w/W)은 12개까지 허용(13개 이상 차단), 그 외 일반 글자는 5회 이상 연속 시 차단
  if (/([ㅋㅎㅠㅜ])\1{20,}/u.test(compact) || /[ㅋㅎㅠㅜ]{21,}/u.test(compact)) return true;
  if (/[wWｗＷ]{13,}/u.test(compact)) return true;
  if (/([^ㅋㅎㅠㅜwWｗＷ])\1{4,}/u.test(compact)) return true;
  // 2~5글자 토막 3회 이상 반복 (ㅎㅇㅎㅇㅎㅇ, 안녕안녕안녕) — ㅋ/ㅎ/ㅠ/ㅜ 1~20개 및 w/W 1~12개 구간 제외 후 검사
  const compactWithoutLaugh = compact.replace(/[ㅋㅎㅠㅜ]{1,20}/g, '').replace(/[wWｗＷ]{1,12}/g, '');
  if (/(.{2,5})\1{2,}/u.test(compactWithoutLaugh)) return true;
  // 일상 초성 인사(최대 2회 반복) 및 1~20개 감정 표현 자모(ㅋ,ㅎ,ㅠ,ㅜ)를 제외한 무의미 자모 도배 검사
  const strippedNorm = norm
    .replace(/(^|[^ㄱ-ㅎㅏ-ㅣ])(?:ㅎㅇ|ㅂㅂ|ㄱㅅ|ㄳ|ㅈㅅ|ㅅㄱ|ㅊㅋ|ㅇㅋ|ㅇㅈ|ㄹㅇ|ㅈㅈ|ㅇㄷ|ㄱㄷ|ㅍㅇㅌ|ㅇㅇ|ㄴㄴ|ㄷㄷ){1,2}(?:[ㅋㅎㅠㅜ]{1,20})?(?![ㄱ-ㅎㅏ-ㅣ])/g, '$1')
    .replace(/(^|[^ㄱ-ㅎㅏ-ㅣ])[ㅋㅎㅠㅜ]{1,20}(?![ㄱ-ㅎㅏ-ㅣ])/g, '$1');
  const stripped = strippedNorm.replace(/\s+/g, '');
  if (/[ㄱ-ㅎㅏ-ㅣ]{5,}/.test(stripped)) return true;
  const chars = Array.from(stripped);
  if (chars.length >= 4) {
    const jamoCount = chars.filter(c => /[ㄱ-ㅎㅏ-ㅣ]/.test(c)).length;
    if (jamoCount >= 4 && jamoCount / chars.length >= 0.75) return true;
  }
  return false;
}

export function validateShellLetter(text, opts = null) {
  const maxLen = (opts && Number(opts.maxLen) > 0) ? Math.floor(Number(opts.maxLen)) : 100;
  const cleaned = normalizeInput(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return { ok: false, code: 'empty', reason: '가리비에 남길 짧은 마음을 적어 주세요.' };
  }

  // 1) 광고·외부 링크 먼저 검사 (도메인/링크 내 문자열 구분 명확화)
  if (hasAdOrExternalLink(cleaned)) {
    return { ok: false, code: 'ad_link', reason: '광고·외부 링크는 조개편지에 쓸 수 없어요.' };
  }

  // 2) 전화번호·SNS 계정·개인 연락처 검사
  if (hasContactOrSnsInfo(cleaned)) {
    return { ok: false, code: 'contact', reason: '전화번호·SNS 계정·연락처는 쓸 수 없어요.' };
  }

  // 3) 욕설·음담패설·성희롱·혐오 검사
  const cat = detectTextViolationCategory(cleaned);
  if (cat === 'sexual') {
    return { ok: false, code: 'sexual', reason: '음담패설·성적 표현은 조개편지에 쓸 수 없어요.' };
  }
  if (cat === 'harassment') {
    return { ok: false, code: 'harassment', reason: '성희롱·혐오·괴롭힘 표현은 쓸 수 없어요.' };
  }
  if (cat) {
    return { ok: false, code: 'profanity', reason: '욕설·비속어·약어는 조개편지에 쓸 수 없어요.' };
  }

  // 4) 반복 문자·자모 도배 검사
  if (hasRepetitiveSpam(cleaned)) {
    return { ok: false, code: 'spam', reason: '반복 도배 표현은 조개편지에 쓸 수 없어요.' };
  }

  return { ok: true, code: 'ok', text: Array.from(cleaned).slice(0, maxLen).join('') };
}

export function validateShellReply(text) {
  return validateShellLetter(text, { maxLen: 80 });
}

export function filterChat(text) {
  const cleaned = normalizeInput(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return { text: '', flagged: false, blocked: false };
  if (ALLOWED_SPEECH_SET.has(cleaned)) {
    return { text: cleaned, flagged: false, blocked: false };
  }
  if (hasAdOrExternalLink(cleaned)) {
    return { text: '', flagged: true, blocked: true, code: 'ad_link', reason: '광고나 외부 링크는 대화에 입력할 수 없어요.' };
  }
  if (hasContactOrSnsInfo(cleaned)) {
    return { text: '', flagged: true, blocked: true, code: 'contact', reason: '전화번호·SNS 계정·개인 연락처는 입력할 수 없어요.' };
  }
  const cat = detectTextViolationCategory(cleaned);
  if (cat === 'sexual') {
    return { text: '', flagged: true, blocked: true, code: 'sexual', reason: '부적절한 성적 표현은 대화에 사용할 수 없어요.' };
  }
  if (cat === 'harassment') {
    return { text: '', flagged: true, blocked: true, code: 'harassment', reason: '혐오·괴롭힘 표현은 대화에 사용할 수 없어요.' };
  }
  if (cat) {
    return { text: '', flagged: true, blocked: true, code: 'profanity', reason: '욕설·비속어는 대화에 사용할 수 없어요.' };
  }
  if (hasRepetitiveSpam(cleaned)) {
    return { text: '', flagged: true, blocked: true, code: 'spam', reason: '반복 도배 표현은 대화에 사용할 수 없어요.' };
  }
  return {
    text: Array.from(cleaned).slice(0, 36).join(''),
    flagged: false,
    blocked: false
  };
}

export function validateName(name, maxLen = 16) {
  const s = normalizeInput(name).replace(/\s+/g, ' ').trim();
  const sliced = Array.from(s).slice(0, maxLen).join('');
  if (!sliced) {
    return { ok: false, code: 'empty', reason: '이름을 입력해 주세요.' };
  }
  if (hasAdOrExternalLink(sliced)) {
    return { ok: false, code: 'ad_link', reason: '광고나 외부 링크는 이름에 사용할 수 없어요.' };
  }
  if (hasContactOrSnsInfo(sliced)) {
    return { ok: false, code: 'contact', reason: '전화번호·SNS 계정·연락처는 이름에 사용할 수 없어요.' };
  }
  const cat = detectTextViolationCategory(sliced);
  if (cat === 'sexual') {
    return { ok: false, code: 'sexual', reason: '음담패설·부적절한 성적 은어는 이름에 사용할 수 없어요.' };
  }
  if (cat === 'harassment') {
    return { ok: false, code: 'harassment', reason: '성희롱·혐오·괴롭힘 표현은 이름에 사용할 수 없어요.' };
  }
  if (cat) {
    return { ok: false, code: 'profanity', reason: '욕설·비속어·약어는 이름에 사용할 수 없어요.' };
  }
  const compact = sliced.replace(/\s+/g, '');
  if (hasRepetitiveSpam(sliced) || /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(compact)) {
    return { ok: false, code: 'spam', reason: '자음·모음만 있거나 반복된 표현은 이름으로 쓸 수 없어요.' };
  }
  return { ok: true, code: 'ok', text: sliced };
}

export function filterName(name, fallback = '윤슬다이버', maxLen = 16) {
  const res = validateName(name, maxLen);
  if (!res.ok) {
    return fallback;
  }
  return res.text;
}
