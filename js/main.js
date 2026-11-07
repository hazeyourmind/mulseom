window.Game = window.Game || {};

// 관리자 테스트 모드 스위치:
// - true  (테스트 모드)   : 상단 '바다의 기적' 버튼을 클릭할 때마다 이벤트를 즉시 전환하며 테스트 가능!
// - false (정식 배포 모드): 플레이어가 임의로 이벤트를 바꿀 수 없으며, 30분에 1번씩(매시 00분·30분) 다른 기적이 자동 발생!
// ※ 실제 값은 js/config.js 가 접속 주소로 자동 결정합니다(개발계 true / 운영계 false). 아래는 config.js가 없을 때의 안전한 기본값.
if (typeof window.Game.ADMIN_TEST_MODE !== 'boolean') {
  window.Game.ADMIN_TEST_MODE = false;
}

const MIRACLE_INTERVAL_SEC = 30 * 60; // 30분(1800초) 간격 순환
const MIRACLE_DURATION_SEC = 90.0;    // 한 번 발생할 때 90초 동안 웅장하게 지속!

// 신규 기능 스위치 (js/config.js 의 features 값을 따름. 없으면 모두 꺼짐)
window.Game.FEATURES = window.Game.FEATURES || {};
function mulseomFeatureOn(key) {
  return Boolean(window.Game.FEATURES && window.Game.FEATURES[key]);
}

const LEGACY_GUEST_STORAGE_KEYS = [
  'mulmeong_user_profile_v1',
  'mulmeong_beach_shells_v1',
  'mulmeong_sound_mix_v2'
];
const VISIT_STATS_STORAGE_KEY = 'mulmeong_visit_stats_v1';

const RANDOM_NICKNAMES = [
  '윤슬다이버', '물방울탐험대', '파도산책러', '산호수집가', '달빛잠수부',
  '솜사탕튜브', '조개탐험가', '소다물멍러', '노을수영러', '보글여행자',
  '꼬마서퍼', '아기상어단', '해달친구', '고래노래방', '은하수해파리',
  '에메랄드물개', '복숭아산호', '별모래요정', '무지개자개', '바다유리수집가',
  '푸른만타', '민트거북이', '구름파도꾼', '조약돌수영러', '햇살가오리',
  '진주조개꿈', '코랄드리머', '흰동가리짝꿍', '초승달고래', '라벤더물결',
  '샤베트파도', '산들바다지기', '깊은바다별', '보라빛해마', '말랑해파리',
  '아기펭귄산책', '유빙탐험가', '따스한온천욕', '수평선관찰자', '몽글물방울'
];

const NICK_PREFIXES = [
  '윤슬', '물방울', '파도', '산호', '달빛', '솜사탕', '소다', '노을', '보글', '별모래',
  '에메랄드', '바다유리', '무지개', '은하수', '초승달', '민트', '복숭아', '라벤더', '샤베트', '햇살',
  '진주', '자개', '코랄', '푸른', '말랑', '몽글', '포근', '반짝', '산들', '아기',
  '꼬마', '꿈꾸는', '노래하는', '춤추는', '잠꾸러기', '구름', '별빛', '달콤', '시원한', '잔잔한',
  '수평선', '조약돌', '물안개', '조개껍질', '유빙', '청량', '하늘빛', '옥빛', '금빛', '은빛'
];

const NICK_SUFFIXES = [
  '다이버', '탐험가', '산책러', '수집가', '잠수부', '수영러', '물멍러', '여행자', '서퍼', '친구',
  '해달', '돌고래', '거북이', '해파리', '만타', '가오리', '흰동가리', '해마', '펭귄', '벨루가',
  '고래', '물개', '상어', '복어', '문어', '불가사리', '조개', '소라', '산호초', '물결',
  '요정', '대장', '수호자', '관찰자', '드리머', '튜브', '항해사', '선장', '지기', '단짝',
  '비치', '아지트', '스노클러', '유영러', '낮잠러'
];

function generateUniqueOceanNickname(excludeSet = null) {
  const isExcluded = name => {
    if (!name || name.length > 12) return true;
    if (typeof ALL_NPC_NAMES !== 'undefined' && ALL_NPC_NAMES.has(name)) return true;
    if (excludeSet && excludeSet.has(name)) return true;
    return false;
  };
  for (let i = 0; i < 60; i++) {
    const usePreset = (i < 12 && Math.random() < 0.28);
    let candidate = '';
    if (usePreset) {
      candidate = RANDOM_NICKNAMES[Math.floor(Math.random() * RANDOM_NICKNAMES.length)];
    } else {
      const p = NICK_PREFIXES[Math.floor(Math.random() * NICK_PREFIXES.length)];
      const s = NICK_SUFFIXES[Math.floor(Math.random() * NICK_SUFFIXES.length)];
      candidate = (p + s).slice(0, 12);
    }
    if (!isExcluded(candidate)) return candidate;
  }
  const p = NICK_PREFIXES[Math.floor(Math.random() * NICK_PREFIXES.length)];
  const s = NICK_SUFFIXES[Math.floor(Math.random() * NICK_SUFFIXES.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return (p + s).slice(0, 10) + String(num);
}

const SWIM_STYLES = [
  { id: 'breaststroke', label: '🏊 평영', desc: '팔로 물을 가르고 개구리 발차기 후 유선형으로 쓱 미끄러지는 정통 평영이에요.' },
  { id: 'freestyle', label: '🏊 자유형', desc: '하이엘보 팔젓기와 측면 호흡, 6비트 물장구가 어우러진 자유형이에요.' },
  { id: 'dolphin', label: '🐬 돌핀잠영', desc: '인어와 돌고래처럼 머리부터 발끝까지 유려하게 물결 타는 잠영이에요.' },
  { id: 'backfloat', label: '🛟 배영둥실', desc: '수면 윤슬을 바라보며 배영 팔젓기와 물장구로 둥실 떠다니는 배영이에요.' }
];

const MIRACLE_EVENTS = [
  {
    id: 'bluetears',
    icon: '✨',
    shortLabel: '푸른눈물',
    title: '야광 플랑크톤 푸른 눈물 대물결!',
    desc: '섬을 둘러싼 바다 전체에 수백 개의 에메랄드·사파이어 야광 플랑크톤과 네온 파문이 황홀하게 출렁이고 있어요!'
  },
  {
    id: 'whalebreach',
    icon: '🐋',
    shortLabel: '고래점프',
    title: '초대형 어미·아기 혹등고래 윤슬 빛기둥 대도약!',
    desc: '남쪽 해변 정면 바다 한곳에서 버블넷·배럴롤 대도약·가슴지느러미 인사와 윤슬 빛기둥이 집중 연출되어 촬영하기 편해요!'
  },
  {
    id: 'jellyparade',
    icon: '🪼',
    shortLabel: '해파리은하',
    title: '발광 해파리 은하수 승천 대행진!',
    desc: '섬 둘레 바다 전체에서 오색 발광 해파리들과 별빛 포자들이 은하수처럼 물결치며 하늘로 떠오르고 있어요!'
  }
];

const SANCTUARY_STAGES = [
  {
    level: 1,
    title: '작은 모래톱 해변 쉼터',
    desc: '거대한 집 대신 내가 좋아하는 파라솔 하나, 의자 하나, 조개 몇 개로 꾸미는 아늑한 나만의 해변 모래톱이에요.',
    cost: null
  },
  {
    level: 2,
    title: '잔잔한 윤슬 모래톱',
    desc: '투명한 에메랄드 여울 물결이 모래톱을 감싸고 작은 물고기 친구 4마리가 해변 둘레를 평화롭게 헤엄쳐요.',
    cost: { seaglass: 3, pearl: 2, starsand: 2 }
  },
  {
    level: 3,
    title: '파도소리 해변 라운지',
    desc: '부드러운 바닷바람과 파도 거품이 스며들며 바다 친구 6마리가 내 해변 여울을 찾아와 노닐어요.',
    cost: { seaglass: 5, pearl: 4, starsand: 4 }
  },
  {
    level: 4,
    title: '별모래 해변 정원',
    desc: '모래톱 물가에 은은한 별모래 빛깔이 반짝이고 바다 친구 7마리가 잔잔한 여울을 함께 맴돌아요.',
    cost: { seaglass: 7, pearl: 6, starsand: 6 }
  },
  {
    level: 5,
    title: '영원한 나만의 비밀 해변',
    desc: '언제 다시 돌아와도 마음이 편안해지는 나만의 완성된 비밀 해변이에요! 여울 물고기 8마리가 반겨줘요.',
    cost: { seaglass: 10, pearl: 8, starsand: 8 }
  }
];

const TREASURE_CRAFT_ITEMS = [
  {
    id: 'frogsuit',
    slot: 'outfit',
    label: '🐸 청개구리 우비복',
    desc: '크림빛 동그란 배와 연잎 케이프 카라, 발바닥 무늬가 사랑스러운 청개구리 우비 수영복',
    cost: { seaglass: 3, pearl: 1, starsand: 1 }
  },
  {
    id: 'bunny',
    slot: 'outfit',
    label: '🐰 토끼 딸기우유복',
    desc: '상큼한 당근 자수와 복슬복슬 하얀 토끼 꼬리 방울이 달린 딸기우유 프릴 수영복',
    cost: { seaglass: 4, pearl: 2, starsand: 1 }
  },
  {
    id: 'sealsuit',
    slot: 'outfit',
    label: '🦭 하프물범 잠수복',
    desc: '보송보송 하얀 아기물범 슈트에 하늘색 물방울 스카프와 물범 꼬리가 달린 잠수복',
    cost: { seaglass: 4, pearl: 2, starsand: 2 }
  },
  {
    id: 'starmermaid',
    slot: 'outfit',
    label: '🧜‍♀️ 별빛 인어공주복',
    desc: '에메랄드·코랄 인어 비늘과 진주 조개 장식, 반투명 지느러미 스커트가 빛나는 인어 옷',
    cost: { seaglass: 6, pearl: 4, starsand: 3 }
  },
  {
    id: 'pearlresort',
    slot: 'outfit',
    label: '🦪 자개 마린정장',
    desc: '진주 단추와 자개빛 벨트가 반짝이는 단정한 리조트 정장',
    cost: { seaglass: 3, pearl: 3, starsand: 2 }
  },
  {
    id: 'auroradress',
    slot: 'outfit',
    label: '✨ 오로라 물결옷',
    desc: '바닷속에서 오로라빛 물결무늬가 영롱하게 빛나는 옷',
    cost: { seaglass: 5, pearl: 4, starsand: 3 }
  },
  {
    id: 'froghat',
    slot: 'headgear',
    label: '🐸 왕눈이 개구리모자',
    desc: '머리 위에 초롱초롱 큰 개구리 두 눈과 발그레한 볼터치가 달린 귀여운 청개구리 모자',
    cost: { seaglass: 2, pearl: 1, starsand: 1 }
  },
  {
    id: 'bunnyears',
    slot: 'headgear',
    label: '🐰 쫑긋 토끼귀 밴드',
    desc: '머리 위에서 귀엽게 쫑긋 솟은 하얀·핑크 토끼 귀 헤어밴드',
    cost: { seaglass: 3, pearl: 2, starsand: 1 }
  },
  {
    id: 'halo',
    slot: 'headgear',
    label: '💫 바다천사 별빛링',
    desc: '머리 위에서 황금빛과 별모래 보석이 은은하게 빛나는 천사 고리',
    cost: { seaglass: 5, pearl: 3, starsand: 3 }
  },
  {
    id: 'frogfins',
    slot: 'floatie',
    label: '🐾 개구리 물갈퀴팩',
    desc: '등에 메는 왕눈이 개구리 미니 배낭과 양발 초록 물갈퀴 오리발 세트',
    cost: { seaglass: 3, pearl: 2, starsand: 1 }
  },
  {
    id: 'axolotl',
    slot: 'floatie',
    label: '🦎 우파루파 튜브',
    desc: '양옆에 분홍 아가미 뿔 3쌍이 달리고 해맑게 웃는 파스텔 우파루파 튜브',
    cost: { seaglass: 4, pearl: 2, starsand: 2 }
  },
  {
    id: 'clamfloat',
    slot: 'floatie',
    label: '🐚 진주조개 플로트',
    desc: '등 뒤에서 영롱한 진주 구슬과 분홍 조개껍데기가 반짝이는 바다 요정 장비',
    cost: { seaglass: 5, pearl: 3, starsand: 2 }
  },
  {
    id: 'angelwings',
    slot: 'floatie',
    label: '🪽 아기천사 날개',
    desc: '등 뒤에서 포근하게 퍼지는 순백색 3단 날개와 황금 별장식',
    cost: { seaglass: 6, pearl: 4, starsand: 3 }
  },
  {
    id: 'aurorawings',
    slot: 'floatie',
    label: '🦋 바다유리 망토',
    desc: '헤엄칠 때마다 물결처럼 하늘거리는 반투명 날개 망토',
    cost: { seaglass: 4, pearl: 3, starsand: 4 }
  }
];

const OCEAN_MOODS = [
  {
    id: 'day',
    icon: '🌤️',
    label: '윤슬낮',
    sky: '#76cbf2',
    under: '#239ab8',
    hemiSky: '#f8feff',
    underHemiSky: '#b6f6fa',
    hemiGround: '#a6e4e8',
    underHemiGround: '#3298b2',
    hemiInt: 0.30,
    dirCol: '#fff9ee',
    dirInt: 0.48,
    ambInt: 0.30,
    exposure: 1.0
  },
  {
    id: 'sunset',
    icon: '🌅',
    label: '노을빛',
    sky: '#eb9d8c',
    under: '#2482a8',
    hemiSky: '#fff2ea',
    underHemiSky: '#b8e8f2',
    hemiGround: '#c9ada0',
    underHemiGround: '#2f7a9e',
    hemiInt: 0.28,
    dirCol: '#ffdec0',
    dirInt: 0.45,
    ambInt: 0.28,
    exposure: 1.0
  },
  {
    id: 'moonlight',
    icon: '🌙',
    label: '달빛밤',
    sky: '#1d3c6a',
    under: '#175882',
    hemiSky: '#d4ecff',
    underHemiSky: '#7ce0f5',
    hemiGround: '#3d6f9c',
    underHemiGround: '#1e5278',
    hemiInt: 0.26,
    dirCol: '#e4f2ff',
    dirInt: 0.41,
    ambInt: 0.27,
    exposure: 1.0
  }
];

const REALM_ATMOSPHERE_TINTS = {
  coral_garden: { bg: '#2698ba', hemiSky: '#b2f4fa', hemiGround: '#3594b5' },
  blue_cave: { bg: '#1e7ba6', hemiSky: '#a6eaf7', hemiGround: '#28729c' },
  kelp_forest: { bg: '#1f8a94', hemiSky: '#acf2e6', hemiGround: '#287b85' },
  sea_of_light: { bg: '#14406e', hemiSky: '#88d4f7', hemiGround: '#1e4a7a' }
};

const NPC_CONFIGS = [
  {
    name: '파도멍낮잠러',
    hairStyle: 'bob',
    hairColor: 'brown',
    eyeStyle: 'dreamy',
    skin: 'peach',
    outfit: 'aloha',
    headgear: 'strawhat',
    floatie: 'none',
    mode: 'beach_towel',
    towelX: -3.6,
    towelZ: -0.6,
    towelRotY: 0.22,
    towelPrimary: '#7ed6cb',
    towelAccent: '#ffc2d1',
    statusLabel: '모래섬 해변 · 타올에 누워 쉬는 중',
    greetings: [
      '해변 타올에 누워 구름 흘러가는 거 보니까 세상 평화로워요 🏖️',
      '옆자리에 타올 깔고 같이 누워서 파도 소리 들어보세요 🌊',
      '상단 ‘1채널’ 버튼을 누르면 조용한 채널이나 북적이는 채널로 옮길 수 있어요 ✨'
    ]
  },
  {
    name: '에메랄드수영러',
    hairStyle: 'surfcut',
    hairColor: 'soda',
    eyeStyle: 'smile',
    skin: 'warm',
    outfit: 'marine',
    headgear: 'none',
    floatie: 'duck',
    mode: 'shore_swim',
    swimStyle: 'breaststroke',
    orbitR: 22.8,
    baseAngle: -Math.PI * 0.5,
    swayAmp: 0.36,
    speed: 0.34,
    depth: -0.68,
    statusLabel: '모래섬 앞바다 · 물살 가르며 수영 중',
    greetings: [
      '해변 바로 앞 에메랄드 물결이 정말 시원하고 맑아요! 🏊',
      '물속으로 잠수하면 반짝이는 바다유리와 보석상자를 클릭해 모을 수 있어요 💎',
      '물고기를 클릭하면 자동으로 다가가서 쓰다듬거나 함께 헤엄칠 수 있답니다 🐠'
    ]
  },
  {
    name: '조개수집산책러',
    hairStyle: 'fluffy',
    hairColor: 'blonde',
    eyeStyle: 'starry',
    skin: 'milk',
    outfit: 'cherry',
    headgear: 'ribbon',
    floatie: 'shellbag',
    mode: 'beach_shell_picker',
    swimStyle: 'breaststroke',
    waypoints: [
      { x: 2.8, z: -1.6 },
      { x: 4.4, z: -8.6 },
      { x: -0.8, z: -11.8 },
      { x: -4.2, z: -6.4 }
    ],
    walkSpeed: 2.05,
    statusLabel: '모래섬 해변 · 모래사장 조개 줍는 중',
    greetings: [
      '모래사장에서 예쁜 조개를 주워 짧은 메시지를 남겨두고 있어요 🐚',
      '반짝이는 조개를 누르면 누군가 남긴 따뜻한 익명 편지를 읽을 수 있어요 💌',
      '하단 ‘쉬기’ 메뉴에서 내 아지트로 가거나 온천으로 바로 이동할 수 있어요 ✨'
    ]
  },
  {
    name: '윤슬친구',
    hairStyle: 'twintail',
    hairColor: 'coral',
    eyeStyle: 'starry',
    skin: 'milk',
    outfit: 'cherry',
    headgear: 'ribbon',
    floatie: 'donut',
    mode: 'swim',
    swimStyle: 'breaststroke',
    orbitR: 29.5,
    angle: 0.6,
    speed: 0.15,
    depth: -3.2,
    statusLabel: '얕은 여울 바다 · 물고기와 유영 중',
    greetings: [
      '보글보글 반가워요! 물고기와 친밀도 100을 채우면 내 단짝으로 함께 다닐 수 있어요 💕',
      '바닷속에 흩어진 영롱 바다유리를 클릭하면 스르륵 다가가서 주울 수 있어요 💎',
      '웃는 돌고래 상괭이랑 펭귄 빙하섬도 꼭 구경해보세요 😊'
    ]
  },
  {
    name: '보글서퍼',
    hairStyle: 'surfcut',
    hairColor: 'brown',
    eyeStyle: 'cool',
    skin: 'warm',
    outfit: 'rashguard',
    headgear: 'cap',
    floatie: 'surfboard',
    mode: 'swim',
    swimStyle: 'freestyle',
    orbitR: 41.0,
    angle: 2.3,
    speed: -0.14,
    depth: -7.2,
    statusLabel: '산호초 정원 바다 · 자유형 잠영 중',
    greetings: [
      '달빛 수정 신전이랑 해초 숲의 빛나는 포털로 들어가면 신비한 비밀명소가 펼쳐져요 ✨',
      '황금 보석모둠상자나 대왕 진주조개를 클릭하면 보석을 한가득 얻을 수 있어요 🎁',
      '하단 ‘소리’ 버튼에서 파도·고래 노래·수면 모드를 취향껏 조절해보세요 🎧'
    ]
  },
  {
    name: '달빛몽상가',
    hairStyle: 'mermaid',
    hairColor: 'lavender',
    eyeStyle: 'dreamy',
    skin: 'rose',
    outfit: 'jellysuit',
    headgear: 'crown',
    floatie: 'starring',
    mode: 'swim',
    swimStyle: 'backfloat',
    orbitR: 56.0,
    angle: 4.1,
    speed: 0.11,
    depth: -12.0,
    statusLabel: '외해 푸른 회유길 · 배영 물멍 중',
    greetings: [
      '바닷속 별모래와 무지개 자개를 모으면 ‘옷장’에서 예쁜 수영복과 튜브로 바꿀 수 있어요 👗',
      '심해 해구에서 산갈치와 대왕오징어를 만나 도감을 채워보세요 📖',
      '우측 상단 ‘물멍’ 버튼을 누르면 모든 메뉴가 숨겨져 온전히 바다만 감상할 수 있어요 🫧'
    ]
  },
  {
    name: '소다다이버',
    hairStyle: 'ponytail',
    hairColor: 'soda',
    eyeStyle: 'bean',
    skin: 'tan',
    outfit: 'melon',
    headgear: 'flower',
    floatie: 'shellbag',
    mode: 'hotspring',
    seatIndex: 0,
    statusLabel: '해저 노천 온천 · 스파 라운지 휴식 중',
    greetings: [
      '석등 불빛 아래 잔잔한 온천 물결을 보고 있으면 마음이 고요해져요 ✨',
      '온천 스툴을 직접 클릭하면 원하는 자리로 옮겨 앉을 수 있어요 ♨️',
      '오늘 하루도 정말 수고 많았어요, 천천히 쉬어가요 🤍'
    ]
  },
  {
    name: '온천물멍러',
    hairStyle: 'bob',
    hairColor: 'navy',
    eyeStyle: 'dreamy',
    skin: 'milk',
    outfit: 'marine',
    headgear: 'none',
    floatie: 'none',
    mode: 'hotspring',
    seatIndex: 4,
    statusLabel: '해저 노천 온천 · 조용한 물멍 중',
    greetings: [
      '백옥 수반 위로 피어오르는 온천 기포만 바라봐도 참 평화로워요 🫧',
      '소리배합에서 수면 모드로 맞춰두고 쉬고 있어요 🎧',
      '반가워요! 자리가 여유로워서 도란도란 쉬기 참 좋아요 ✨'
    ]
  },
  {
    name: '산호탐험가',
    hairStyle: 'apple',
    hairColor: 'soda',
    eyeStyle: 'starry',
    skin: 'peach',
    outfit: 'sharkhood',
    headgear: 'sprout',
    floatie: 'none',
    mode: 'hotspring',
    seatIndex: 12,
    statusLabel: '해저 노천 온천 · 테라스 스툴 휴식 중',
    greetings: [
      '2단 석조 테라스 자리에서는 노천 온천 전경이 한눈에 내려다보여요 😊',
      '다른 빈 스툴을 누르면 자리 이동하기 버튼으로 옮겨 앉을 수 있어요 ♨️',
      '잔잔한 바닷속 온천에서 같이 물멍해요 🤍'
    ]
  }
];

// 4대 독립 비밀 명소마다 먼저 들어와 공간을 감상하며 대화를 나누는 다이버 여행자들
const SECRET_SPOT_DIVER_CONFIGS = {
  coral_garden: [
    {
      name: '산호정원사',
      hairStyle: 'ponytail',
      hairColor: 'coral',
      eyeStyle: 'starry',
      skin: 'milk',
      outfit: 'cherry',
      headgear: 'flower',
      floatie: 'shellbag',
      swimStyle: 'breaststroke',
      orbitR: 7.4,
      angle: 0.7,
      speed: 0.16,
      depthOffset: 7.2,
      statusLabel: '산호 정원 · 꽃산호 유영 감상 중',
      greetings: [
        '산호 정원에 오신 걸 환영해요! 꽃잎 산호 빛깔이 정말 곱죠? 🌸',
        '이곳 물고기들은 자유롭게 쉬어가는 친구들이라 눈으로만 평화롭게 감상해요 🐠',
        '정원 한가운데 진주 아치 아래에서 사진 찍으면 정말 예뻐요!'
      ]
    },
    {
      name: '봄물결다이버',
      hairStyle: 'bob',
      hairColor: 'blonde',
      eyeStyle: 'smile',
      skin: 'peach',
      outfit: 'marine',
      headgear: 'ribbon',
      floatie: 'none',
      swimStyle: 'backfloat',
      orbitR: 9.2,
      angle: 3.6,
      speed: -0.14,
      depthOffset: 3.8,
      statusLabel: '산호 정원 · 진주 아치 산책 중',
      greetings: [
        '분홍 벚꽃 돌고래가 방금 옆을 지나갔어요! 💕',
        '비밀 명소마다 들어온 사람들끼리 오손도손 대화할 수 있어서 좋아요 😊',
        '가만히 떠서 물결 흔들리는 것만 봐도 마음이 사르르 녹네요 🫧'
      ]
    }
  ],
  blue_cave: [
    {
      name: '사파이어탐험가',
      hairStyle: 'surfcut',
      hairColor: 'navy',
      eyeStyle: 'cool',
      skin: 'warm',
      outfit: 'rashguard',
      headgear: 'none',
      floatie: 'none',
      swimStyle: 'dolphin',
      orbitR: 7.4,
      angle: 1.2,
      speed: 0.15,
      depthOffset: 8.6,
      statusLabel: '달빛 수정 신전 · 궁륭 돔과 천구의 감상 중',
      greetings: [
        '달빛 환영 아치문을 지나 바라보는 크리스탈 궁륭과 초승달 천구의가 정말 장관이에요! 🏛️🌙',
        '열두 백옥 기둥을 감싸 오르는 나선 빛덩굴과 달빛 수정 분수 좀 보세요 💎',
        '수정 문어랑 별빛 일각고래가 신전 회랑 사이를 유영하는 모습이 환상적이에요 ✨'
      ]
    },
    {
      name: '고요한잠수부',
      hairStyle: 'fluffy',
      hairColor: 'soda',
      eyeStyle: 'dreamy',
      skin: 'milk',
      outfit: 'jellysuit',
      headgear: 'sprout',
      floatie: 'starring',
      swimStyle: 'breaststroke',
      orbitR: 9.2,
      angle: 4.2,
      speed: -0.13,
      depthOffset: 4.6,
      statusLabel: '달빛 수정 신전 · 연꽃 거울 수반 명상 중',
      greetings: [
        '복잡한 생각이 많을 때 달빛 수정 신전의 연꽃 수반 위에 떠 있으면 마음이 맑아져요 💙',
        '반가워요! 사방 분수에서 은빛 물방울이 피어오르는 걸 보며 같이 물멍해요 😊',
        '사방이 탁 트인 수중 신전이라 어느 각도에서 둘러봐도 그림 같아요!'
      ]
    }
  ],
  kelp_forest: [
    {
      name: '초록감태지기',
      hairStyle: 'apple',
      hairColor: 'brown',
      eyeStyle: 'bean',
      skin: 'peach',
      outfit: 'melon',
      headgear: 'strawhat',
      floatie: 'duck',
      swimStyle: 'breaststroke',
      orbitR: 7.4,
      angle: 0.4,
      speed: 0.15,
      depthOffset: 8.4,
      statusLabel: '해초 숲 · 천년 수중 세계수 유영 중',
      greetings: [
        '천년 수중 세계수와 비취 수련 성소가 빛나는 해초 숲에 오신 걸 환영해요! 🌿✨',
        '세계수 가지마다 매달린 바다등나무 진주 꽃줄기가 물결에 살랑거려요 💚',
        '따스한 셀틱 하프 선율을 들으며 알비노 바다거북이랑 같이 산책해 보세요 🐢'
      ]
    },
    {
      name: '거북이산책러',
      hairStyle: 'mermaid',
      hairColor: 'lavender',
      eyeStyle: 'smile',
      skin: 'tan',
      outfit: 'aloha',
      headgear: 'none',
      floatie: 'none',
      swimStyle: 'freestyle',
      orbitR: 9.2,
      angle: 3.5,
      speed: -0.14,
      depthOffset: 4.2,
      statusLabel: '해초 숲 · 비취 수련 성소 산책 중',
      greetings: [
        '덩굴 이슬종 아치문을 지나 비취 수련 성소를 바라보면 마음이 포근해져요 🌿',
        '어서 오세요! 새롭게 흐르는 숲속 하프 선율이 정말 평화롭죠? 👋',
        '거북이 뒤를 천천히 따라 헤엄치며 햇살 내리는 숲길을 힐링하고 있었어요 😊'
      ]
    }
  ],
  sea_of_light: [
    {
      name: '은하수관측자',
      hairStyle: 'mermaid',
      hairColor: 'soda',
      eyeStyle: 'starry',
      skin: 'milk',
      outfit: 'jellysuit',
      headgear: 'crown',
      floatie: 'starring',
      swimStyle: 'dolphin',
      orbitR: 7.8,
      angle: 0.9,
      speed: 0.14,
      depthOffset: 11.8,
      statusLabel: '빛의 바다 · 발광 오로라 감상 중',
      greetings: [
        '우와, 빛의 바다에 오셨군요! 발광 버섯산호랑 오로라가 은하수 같죠? 🌌',
        '전설의 무지개 수호고래가 머리 위를 유영할 때마다 감탄이 나와요 🐋',
        '달빛밤 시간대에 오면 온 공간이 열 배 더 영롱하게 빛난답니다 ✨'
      ]
    },
    {
      name: '별빛다이버',
      hairStyle: 'twintail',
      hairColor: 'lavender',
      eyeStyle: 'dreamy',
      skin: 'rose',
      outfit: 'sharkhood',
      headgear: 'none',
      floatie: 'donut',
      swimStyle: 'backfloat',
      orbitR: 9.8,
      angle: 4.0,
      speed: -0.12,
      depthOffset: 5.2,
      statusLabel: '빛의 바다 · 심해 은하수 물멍 중',
      greetings: [
        '반짝이는 반딧불 플랑크톤 한가운데 떠 있으니 우주 속 같아요 🌟',
        '반가워요! 이곳에서 같이 별빛 심해를 구경해요 💕',
        '아무 생각 없이 멍때리기엔 빛의 바다가 최고예요 🫧'
      ]
    }
  ]
};

const ALL_NPC_NAMES = new Set([
  ...NPC_CONFIGS.map(c => c.name),
  ...Object.values(SECRET_SPOT_DIVER_CONFIGS).flatMap(arr => arr.map(c => c.name))
]);

// 외부 의존성 없이 모바일 멀티터치·핀치줌·전 화면 다각도 관성 회전을 지원하는 부드러운 전용 카메라 컨트롤러
class CuteCameraController {
  constructor(camera, domElement) {
    const THREE = window.THREE;
    this.camera = camera;
    this.domElement = domElement;
    this.target = new THREE.Vector3(0, 1.5, 4.6);

    this.theta = 0;
    this.phi = 1.35;
    this.distance = 8.0;

    this.targetTheta = 0;
    this.targetPhi = 1.35;
    this.targetDistance = 8.0;

    this.minDistance = 2.6;
    this.maxDistance = 46.0;
    this.minPolarAngle = 0.14;
    this.maxPolarAngle = Math.PI * 0.76;
    this.groundClampFn = null;

    // 어지러움 방지를 위해 자동 회전은 항상 끔(false) 유지!
    this.autoRotate = false;
    this.autoRotateSpeed = 0.0;

    this.turntableMode = false;
    this.onTurntableDrag = null;

    this.pointers = new Map();
    this.ignoredSinglePointers = new Set();
    this.prevPinchDist = 0;

    // 자연스러운 다각도 감상을 위한 관성 속도 및 클릭·드래그 정밀 분리 플래그
    this.velTheta = 0;
    this.velPhi = 0;
    this.lastMoveAt = 0;
    this._gestureDidOrbit = false;

    this._bindEvents();
  }

  _nowMs() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  didGestureOrbit() {
    return Boolean(this._gestureDidOrbit);
  }

  setOrbitState(theta, phi, distance, instant = true) {
    this.velTheta = 0;
    this.velPhi = 0;
    if (!instant) {
      let diff = theta - this.theta;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.targetTheta = this.theta + diff;
    } else {
      this.targetTheta = theta;
    }
    this.targetPhi = Math.max(this.minPolarAngle, Math.min(this.maxPolarAngle, phi));
    this.targetDistance = Math.max(this.minDistance, Math.min(this.maxDistance, distance));
    if (instant) {
      this.theta = this.targetTheta;
      this.phi = this.targetPhi;
      this.distance = this.targetDistance;
    }
  }

  // 공간 전환 직후 시야가 딱딱하게 멈추지 않고 0.35초 동안 실크처럼 안착하는 미세 글라이드 연출
  triggerArrivalGlide(distOffset = 0.85, phiOffset = -0.04) {
    this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.targetDistance + distOffset));
    this.phi = Math.max(this.minPolarAngle, Math.min(this.maxPolarAngle, this.targetPhi + phiOffset));
  }

  _bindEvents() {
    const el = this.domElement;

    el.addEventListener('contextmenu', e => {
      e.preventDefault();
    });

    el.addEventListener('pointerdown', e => {
      if (this.pointers.size === 0) {
        this._gestureDidOrbit = false;
      }
      this.velTheta = 0;
      this.velPhi = 0;
      this.pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        maxDist: 0,
        orbiting: false
      });
      if (this.pointers.size >= 2) {
        this._gestureDidOrbit = true;
        if (this.pointers.size === 2) {
          const pts = Array.from(this.pointers.values());
          this.prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      }
    });

    window.addEventListener('pointermove', e => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.pointers.get(e.pointerId);
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      const distFromStart = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      if (distFromStart > p.maxDist) p.maxDist = distFromStart;

      if (this.pointers.size === 1) {
        if (this.turntableMode) {
          if (p.maxDist > 4) this._gestureDidOrbit = true;
          if (this.onTurntableDrag) this.onTurntableDrag(dx * 0.012);
        } else if (!this.ignoredSinglePointers.has(e.pointerId)) {
          const dragThreshold = e.pointerType === 'touch' ? 8 : 5;
          if (!p.orbiting) {
            if (p.maxDist <= dragThreshold) return;
            p.orbiting = true;
            this._gestureDidOrbit = true;
            if (el && el.classList) el.classList.add('camera-orbiting');
          }
          const dTheta = -dx * 0.0074;
          const dPhi = -dy * 0.0066;
          this.targetTheta += dTheta;
          this.targetPhi = Math.max(
            this.minPolarAngle,
            Math.min(this.maxPolarAngle, this.targetPhi + dPhi)
          );

          const now = this._nowMs();
          const dtMove = Math.max(0.008, Math.min(0.06, (now - (this.lastMoveAt || (now - 16))) * 0.001));
          this.lastMoveAt = now;
          const instVelTheta = Math.max(-6.2, Math.min(6.2, dTheta / dtMove));
          const instVelPhi = Math.max(-4.2, Math.min(4.2, dPhi / dtMove));
          this.velTheta = this.velTheta * 0.45 + instVelTheta * 0.55;
          this.velPhi = this.velPhi * 0.45 + instVelPhi * 0.55;
        }
      } else if (this.pointers.size === 2 && !this.turntableMode) {
        this._gestureDidOrbit = true;
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.prevPinchDist > 0) {
          const delta = this.prevPinchDist - dist;
          this.targetDistance = Math.max(
            this.minDistance,
            Math.min(this.maxDistance, this.targetDistance + delta * 0.035)
          );
        }
        this.prevPinchDist = dist;
      }
    });

    const endPointer = e => {
      this.pointers.delete(e.pointerId);
      this.ignoredSinglePointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.prevPinchDist = 0;
      }
      if (this.pointers.size === 0) {
        if (el && el.classList) el.classList.remove('camera-orbiting');
        if (this._nowMs() - this.lastMoveAt > 120) {
          this.velTheta = 0;
          this.velPhi = 0;
        }
      }
    };

    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    el.addEventListener('wheel', e => {
      if (this.turntableMode) return;
      e.preventDefault();
      this.targetDistance = Math.max(
        this.minDistance,
        Math.min(this.maxDistance, this.targetDistance + e.deltaY * 0.01)
      );
    }, { passive: false });
  }

  update(dt) {
    if (this.turntableMode) {
      return;
    }

    if (this.pointers.size === 0 && (Math.abs(this.velTheta) > 0.0002 || Math.abs(this.velPhi) > 0.0002)) {
      this.targetTheta += this.velTheta * dt;
      this.targetPhi += this.velPhi * dt;
      const decay = Math.exp(-dt * 6.8);
      this.velTheta *= decay;
      this.velPhi *= decay;
    }

    this.targetPhi = Math.max(this.minPolarAngle, Math.min(this.maxPolarAngle, this.targetPhi));
    const smoothRot = 1 - Math.exp(-dt * 16.5);
    const smoothDist = 1 - Math.exp(-dt * 14.0);
    this.theta += (this.targetTheta - this.theta) * smoothRot;
    this.phi += (this.targetPhi - this.phi) * smoothRot;
    this.distance += (this.targetDistance - this.distance) * smoothDist;

    const sinPhi = Math.sin(this.phi);
    const cosPhi = Math.cos(this.phi);
    const sinTheta = Math.sin(this.theta);
    const cosTheta = Math.cos(this.theta);

    this.camera.position.set(
      this.target.x + this.distance * sinPhi * sinTheta,
      this.target.y + this.distance * cosPhi,
      this.target.z + this.distance * sinPhi * cosTheta
    );
    if (typeof this.groundClampFn === 'function') {
      const minY = this.groundClampFn(this.camera.position.x, this.camera.position.z);
      if (Number.isFinite(minY) && this.camera.position.y < minY) {
        const dy = minY - this.target.y;
        const safeDist = Math.max(this.minDistance, this.distance);
        const horizR = Math.sqrt(Math.max(0.25, safeDist * safeDist - dy * dy));
        this.camera.position.set(
          this.target.x + horizR * sinTheta,
          minY,
          this.target.z + horizR * cosTheta
        );
        const clampedCos = Math.max(-0.98, Math.min(0.98, dy / safeDist));
        const maxSafePhi = Math.acos(clampedCos);
        if (this.targetPhi > maxSafePhi) {
          this.targetPhi = maxSafePhi;
          this.phi = Math.min(this.phi, maxSafePhi);
          if (this.velPhi > 0) this.velPhi = 0;
        }
      }
    }
    this.camera.lookAt(this.target);
  }
}

class OceanMetaverseApp {
  constructor() {
    this._cleanupLegacyGuestStorage();

    if (window.Game && window.Game._loadingSoundEngine) {
      this.sound = window.Game._loadingSoundEngine;
      window.Game._loadingSoundEngine = null;
    } else {
      this.sound = new window.Game.SoundEngine();
    }
    this.isSceneReady = false;
    this.keys = {};
    this.joyVec = { x: 0, y: 0 };

    this.activeAccountKey = null;
    this.activeAccountInfo = null;
    this.savedProfile = this._loadSavedProfile();
    this.isReturningAccountOnBoot = Boolean(this.isLoggedInAccount() && this.savedProfile && this.savedProfile.hasCreatedCharacter);

    // 게임 시작 시 무작위 공간에 바로 떨어지지 않고, 언제나 '캐릭터 꾸미기 & 이름 정하기' 전용 시작 스튜디오에서 먼저 출발!
    this.isWardrobeOpen = true;
    this.isFirstStart = true;
    this.isChillMode = false;
    this.isUnderwater = false;
    this.waterState = 'land'; // 'land'(해변 산책) | 'surface'(수면 위 동동 부유) | 'underwater'(바닷속 잠수)
    this.activeSpace = 'public'; // 'public' | 'my_sanctuary' | 'coral_garden' | 'blue_cave' | 'kelp_forest' | 'sea_of_light'
    this.lastPublicReturnState = null;
    this.isSanctuaryDecorating = false;
    this.sanctuaryRestMode = null;
    this.activeSanctuaryRestItem = null;
    this._nearSanctuaryRestTarget = null;
    this.selectedSanctuaryDecorId = 'parasol';
    this.selectedSanctuaryProp = null;
    this._sanctDragState = null;
    this._justHandledSanctPropAt = 0;

    this.selectedShellKindIndex = 0;
    this.pendingShellWrite = null;
    this.selectedDiverNpc = null;
    this.favoriteFriends = Array.isArray(this.savedProfile && this.savedProfile.favoriteFriends)
      ? this.savedProfile.favoriteFriends.filter(f => f && typeof f.name === 'string' && !ALL_NPC_NAMES.has(f.name))
      : [];
    this.pendingFriendRequests = Array.isArray(this.savedProfile && this.savedProfile.pendingFriendRequests)
      ? this.savedProfile.pendingFriendRequests
          .filter(r => r && typeof r.name === 'string' && !ALL_NPC_NAMES.has(r.name))
          .map(r => ({
            name: r.name,
            peerId: r.peerId || '',
            direction: r.direction === 'in' ? 'in' : 'out',
            spaceId: r.spaceId || 'public',
            requestedAt: Number(r.requestedAt) || Date.now()
          }))
      : [];
    this.idleRestSec = 0;
    this.isIdleBreathing = false;
    this.waterCrossingState = { active: false, dir: 'dive', elapsed: 0, duration: 0.72 };

    const kstDate = this._getKstDateInfo();
    const rawSea = (this.savedProfile && this.savedProfile.todaySeaStats && typeof this.savedProfile.todaySeaStats === 'object')
      ? this.savedProfile.todaySeaStats
      : null;
    this.todaySeaStats = (rawSea && rawSea.dateKey === kstDate.key)
      ? {
          dateKey: kstDate.key,
          staySec: Math.max(0, Number(rawSea.staySec) || 0),
          shellsLeft: Math.max(0, Math.floor(Number(rawSea.shellsLeft) || 0))
        }
      : {
          dateKey: kstDate.key,
          staySec: 0,
          shellsLeft: 0
        };
    this._todaySeaDomMin = -1;
    this._todaySeaDomShells = -1;

    this.isLyingOnTowel = false;
    this.isPlayerResting = false;
    this.restingAtSanctuary = false;
    this.currentHotSpringSeatIndex = -1;
    this.pendingHotSpringSeat = null;
    this.hotSpringRainbowNotified = false;
    this.activeBookFilter = 'all';
    this.spotlightFishId = null;
    this.visitedSpots = Array.isArray(this.savedProfile && this.savedProfile.visitedSpots)
      ? this.savedProfile.visitedSpots.filter(id => typeof id === 'string')
      : [];
    this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');
    this.spotBannerTimer = 0;
    this.observingCreature = null;
    this.swimTogetherSession = null;
    this.swimSeaglassDistAcc = 0;
    this.moodIndex = 0;
    this.autoKoreaTimeMood = true;
    this.manualMoodStepCount = 0;
    this.kstSyncTimer = 0;
    this.swimStyleIndex = 0;
    this.linkedProvider = this.activeAccountInfo ? this.activeAccountInfo.label : null;
    this.hintHideTimer = 13.0;

    // 보물 수집 · 산호 아지트 · 한정 코디 · 출석 도장 · 물멍 시계 · 바다의 기적 상태
    const rawTr = (this.savedProfile && this.savedProfile.treasures && typeof this.savedProfile.treasures === 'object')
      ? this.savedProfile.treasures
      : {};
    this.treasures = {
      seaglass: Number.isFinite(Number(rawTr.seaglass)) ? Math.max(0, Math.floor(Number(rawTr.seaglass))) : 5,
      pearl: Number.isFinite(Number(rawTr.pearl)) ? Math.max(0, Math.floor(Number(rawTr.pearl))) : 3,
      starsand: Number.isFinite(Number(rawTr.starsand)) ? Math.max(0, Math.floor(Number(rawTr.starsand))) : 3
    };
    const rawLv = Number(this.savedProfile && this.savedProfile.sanctuaryLevel);
    this.sanctuaryLevel = Number.isFinite(rawLv) ? Math.max(1, Math.min(5, Math.floor(rawLv))) : 1;
    this.unlockedCraftIds = Array.isArray(this.savedProfile && this.savedProfile.unlockedCraftIds)
      ? this.savedProfile.unlockedCraftIds.filter(id => typeof id === 'string')
      : [];
    const rawAtt = (this.savedProfile && this.savedProfile.attendance && typeof this.savedProfile.attendance === 'object')
      ? this.savedProfile.attendance
      : {};
    this.attendance = {
      lastDate: typeof rawAtt.lastDate === 'string' ? rawAtt.lastDate : '',
      streak: Number.isFinite(Number(rawAtt.streak)) ? Math.max(0, Math.floor(Number(rawAtt.streak))) : 0
    };

    this.activeMiracleIndex = -1;
    this.miracleNextTimer = this._computeSecondsUntilNextHalfHour();
    this.miracleRemainTimer = 0.0;
    this.lastHalfHourSlotKey = Math.floor(Date.now() / (MIRACLE_INTERVAL_SEC * 1000));
    this.lastTriggeredMiracleIdx = -1;

    this.focusTimer = {
      active: false,
      mode: 'focus',
      totalSec: 0,
      remainSec: 0,
      rewardAmt: 2
    };
    this.propRewardCooldown = 0;

    this.playerPos = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerRotY = 0;
    this.wardrobePreviewRotY = 0;
    this.targetWalkPoint = null;
    this.swimDepthOffset = -1.5;
    this.swimTrailTimer = 0;

    this.npcs = [];
    this.realmNpcs = {};
    this.remotePeers = new Map();
    this.online = null;
    this.onlineStatus = 'unconfigured';
    this.liveOnlineCount = 1;
    this.todayVisitorCount = 1;
    this.labelItems = [];
    this.toastTimer = null;
    this.lastPhotoBlob = null;
    this.lastPhotoDataUrl = null;

    if (this.isWardrobeOpen) {
      document.body.classList.add('wardrobe-open');
      if (this.isFirstStart) document.body.classList.add('start-studio-mode');
      const wp = document.getElementById('wardrobe-panel');
      if (wp) wp.classList.remove('hidden');
    } else {
      document.body.classList.remove('wardrobe-open', 'start-studio-mode');
      const wp = document.getElementById('wardrobe-panel');
      if (wp) wp.classList.add('hidden');
    }

    this._setupScene();
    if (this.sound && typeof this.sound.armAutoStartOnGesture === 'function') {
      this.sound.armAutoStartOnGesture(
        () => this.waterState || 'land',
        () => this._syncSoundButton()
      );
    }
    this._setupWorldAndEntities();
    this._syncKoreaTimeMood(true);
    this._applyRestoredProgress();
    this._setupControlsAndEvents();
    this._setupMobileJoystick();
    this._buildWardrobeUI();
    this._setupSoundMixerUI();
    this._setupAccountAndPresenceUI();
    this._setupSanctuaryAndMiracleUI();
    this._setupTimerAndAttendanceUI();
    this._setupSpotsAndObserveUI();
    this._setupTodaySeaCardUI();
    this._setupShellMessageAndFriendsUI();
    this._setupAdminShellModerationUI();
    this._setupIdleBreathListeners();
    this._setupBookFilterTabs();
    this._updateBookBadge();
    this._syncActiveBuddyChipUI();
    this._setupRealtimeMultiplayer();

    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
    this._focusCameraForWardrobe(this.isWardrobeOpen);

    // 실제 첫 입체 WebGL 프레임 렌더링이 완료된 직후에만 물섬 로딩 화면을 전환!
    if (this.controls && typeof this.controls.update === 'function') {
      this.controls.update(0.016);
    }
    this._updateLabels(0.016);
    this.renderer.render(this.scene, this.camera);
    this.isSceneReady = true;
    this._completeLoadingScreen();

    if (this.isReturningAccountOnBoot) {
      setTimeout(() => {
        if (!this.player) return;
        this.player.triggerWave(1.8);
      }, 320);
    }

    // 소셜 로그인 유저: 서버가 판정한 오늘의 접속 선물·가입 환영 선물 지급 (로그인 실패 안내 포함)
    this._applyCloudBootGrant();

    this.lastTime = performance.now();
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _completeLoadingScreen() {
    if (!this.isSceneReady) return;
    if (this.sound) {
      if (typeof this.sound.transitionFromLoadingToGame === 'function') {
        this.sound.transitionFromLoadingToGame(this.waterState || 'land', 0);
      } else if (typeof this.sound.ensureReady === 'function') {
        this.sound.ensureReady();
      }
    }
    this._syncSoundButton();
    if (window.__mulseomLoader && typeof window.__mulseomLoader.finish === 'function') {
      window.__mulseomLoader.finish();
    } else {
      const loader = document.getElementById('loading-indicator');
      if (loader) {
        loader.classList.add('fade-out', 'hidden');
      }
    }
  }

  _cleanupLegacyGuestStorage() {
    try {
      LEGACY_GUEST_STORAGE_KEYS.forEach(k => localStorage.removeItem(k));
    } catch (e) {
      // 무시
    }
  }

  isLoggedInAccount() {
    return Boolean(this.activeAccountKey);
  }

  _cloudAuth() {
    const auth = window.Game && window.Game.CloudAuth;
    return auth && auth.enabled ? auth : null;
  }

  // 소셜 로그인 유저만 서버(클라우드)에 저장된 기록을 불러옴. 방문자·기기 전용 로컬 프로필은 사용하지 않음.
  _loadSavedProfile() {
    const auth = this._cloudAuth();
    if (!auth || !auth.isLoggedIn()) return null;
    const u = auth.user;
    this.activeAccountKey = 'cloud:' + u.uid;
    this.activeAccountInfo = {
      id: u.uid,
      label: u.providerLabel || '간편',
      provider: u.providerLabel || '간편'
    };
    this.linkedProvider = u.providerLabel || '간편';
    return (auth.profile && typeof auth.profile === 'object') ? auth.profile : null;
  }

  _buildCurrentProfilePayload(markCreated = false) {
    const hasCreated = markCreated || !this.isFirstStart || Boolean(this.savedProfile && this.savedProfile.hasCreatedCharacter);
    const buddyId = this.creaturesMgr && this.creaturesMgr.buddyCreature
      ? this.creaturesMgr.buddyCreature.speciesId
      : null;
    return {
      hasCreatedCharacter: hasCreated,
      config: Object.assign({}, this.player ? this.player.config : {}),
      discoveredCounts: Object.assign({}, this.creaturesMgr ? this.creaturesMgr.discoveredCounts : {}),
      affinityMap: Object.assign({}, this.creaturesMgr ? this.creaturesMgr.affinityMap : {}),
      metMap: Object.assign({}, this.creaturesMgr ? this.creaturesMgr.metMap : {}),
      visitedSpots: this.visitedSpots.slice(),
      buddySpeciesId: buddyId,
      swimStyleIndex: this.swimStyleIndex,
      swimVersion: 2,
      sanctuaryPhilosophyV2: true,
      sanctuaryTowelSeededV40: true,
      linkedProvider: this.linkedProvider,
      favoriteFriends: this.favoriteFriends.filter(f => f && !ALL_NPC_NAMES.has(f.name)),
      pendingFriendRequests: this.pendingFriendRequests
        .filter(r => r && !ALL_NPC_NAMES.has(r.name))
        .map(r => ({
          name: r.name,
          peerId: r.peerId || '',
          direction: r.direction === 'in' ? 'in' : 'out',
          spaceId: r.spaceId || 'public',
          requestedAt: r.requestedAt || Date.now()
        })),
      todaySeaStats: Object.assign({}, this.todaySeaStats),
      treasures: Object.assign({}, this.treasures),
      sanctuaryLevel: this.sanctuaryLevel,
      sanctuaryDecors: this.world && typeof this.world.exportSanctuaryDecors === 'function'
        ? this.world.exportSanctuaryDecors()
        : [],
      beachShells: this.world && typeof this.world.exportBeachShells === 'function'
        ? this.world.exportBeachShells()
        : [],
      soundMix: this.sound && typeof this.sound.exportAccountMix === 'function'
        ? this.sound.exportAccountMix()
        : null,
      unlockedCraftIds: this.unlockedCraftIds.slice(),
      attendance: Object.assign({}, this.attendance),
      updatedAt: Date.now()
    };
  }

  _saveUserProfile(markCreated = false) {
    this._syncActiveBuddyChipUI();
    // 핵심 정책: 소셜 로그인한 유저만 기록이 서버(클라우드)에 저장되며, 비회원 방문자는 아무것도 저장하지 않아 재접속 시 초기화됨!
    if (!this.isLoggedInAccount()) {
      this._refreshAccountUI();
      this._syncSanctuarySaveHint();
      return;
    }
    try {
      const payload = this._buildCurrentProfilePayload(markCreated);
      this.savedProfile = payload;
      const auth = this._cloudAuth();
      if (auth) auth.scheduleSave(payload);
      this._refreshAccountUI();
      this._syncSanctuarySaveHint();
    } catch (e) {
      // 저장 실패 무시 (다음 저장 때 다시 시도)
    }
  }

  _getKstDateInfo() {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const y = kst.getUTCFullYear();
    const m = kst.getUTCMonth() + 1;
    const d = kst.getUTCDate();
    return {
      year: y,
      month: m,
      day: d,
      key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      display: `${y}년 ${m}월 ${d}일`,
      label: `${y}년 ${m}월 ${d}일`
    };
  }

  _getHiddenShellIds() {
    if (!this._hiddenShellIds) {
      this._hiddenShellIds = new Set();
    }
    return this._hiddenShellIds;
  }

  _readSharedUnreadMessageShells() {
    const defaultSeeds = [
      { id: 'seed_msg_1', kindIndex: 0, x: -1.4, z: 2.6, rotY: 0.42, message: '오늘도 좋은 하루 보내.', author: '윤슬산책자', isSeedVisitor: true },
      { id: 'seed_msg_2', kindIndex: 0, x: 2.2, z: 3.1, rotY: 1.18, message: '이 바다가 마음에 들어.', author: '파도멍여행자', isSeedVisitor: true },
      { id: 'seed_msg_3', kindIndex: 0, x: -3.2, z: 4.8, rotY: 2.15, message: '여기서 잠깐 쉬어가세요.', author: '달빛조개수집가', isSeedVisitor: true },
      { id: 'seed_msg_4', kindIndex: 0, x: 4.6, z: -0.8, rotY: 0.85, message: '구름 흘러가는 하늘 보며 숨 고르기 ☁️', author: '하늘물멍러', isSeedVisitor: true },
      { id: 'seed_msg_5', kindIndex: 0, x: -5.4, z: -4.2, rotY: 1.72, message: '파도 소리 들으며 편안한 시간 되길!', author: '노을편지', isSeedVisitor: true }
    ];
    // 조개편지는 실시간 서버에 24시간 보관되므로 기기에는 따로 저장하지 않음 (기본 안내 편지만 표시)
    return defaultSeeds.map(s => Object.assign({}, s));
  }

  _syncSharedUnreadMessageShellsFromWorld() {
    // 조개편지는 실시간 서버가 보관 · 동기화하므로 기기 저장은 하지 않음 (기존 호출부 호환용)
  }

  _seedAndSyncBeachShells() {
    if (!this.world) return;
    const existingIds = new Set((this.world.droppedShells || []).map(s => s.id).filter(Boolean));
    const sharedUnread = this._readSharedUnreadMessageShells();
    sharedUnread.forEach(sh => {
      if (!sh || !sh.message) return;
      if (sh.id && existingIds.has(sh.id)) return;
      const item = this.world.dropBeachShell(
        Number(sh.x) || 0,
        Number(sh.z) || 0,
        Number(sh.kindIndex) || 0,
        true,
        Number(sh.rotY) || 0,
        {
          id: sh.id,
          message: String(sh.message),
          author: sh.author ? String(sh.author) : '',
          isSeedVisitor: Boolean(sh.isSeedVisitor),
          isRead: false
        }
      );
      if (item && item.id) existingIds.add(item.id);
    });

    // 해변 곳곳에 주워서 바로 메시지를 적어 내려놓을 수 있는 자연 빈 조개들도 배치
    const naturalSpots = [
      { kindIndex: 0, x: 1.1, z: 4.5, rotY: 0.3 },
      { kindIndex: 1, x: -2.1, z: 6.4, rotY: 1.5 },
      { kindIndex: 2, x: 3.8, z: 1.4, rotY: 2.2 },
      { kindIndex: 3, x: -0.6, z: -3.2, rotY: 0.9 },
      { kindIndex: 4, x: 6.2, z: -2.8, rotY: 1.8 },
      { kindIndex: 0, x: -6.8, z: 2.2, rotY: 2.7 }
    ];
    const currentPlainCount = (this.world.droppedShells || []).filter(s => !s.message).length;
    if (currentPlainCount < 4) {
      naturalSpots.forEach((ns, idx) => {
        const nid = `nat_shell_${idx}`;
        if (existingIds.has(nid)) return;
        this.world.dropBeachShell(ns.x, ns.z, ns.kindIndex, true, ns.rotY, {
          id: nid,
          isNatural: true
        });
      });
    }
  }

  onBeachShellsChanged() {
    this._syncSharedUnreadMessageShellsFromWorld();
    this._saveUserProfile();
  }

  onShellWashedAway(shellItem) {
    this._syncSharedUnreadMessageShellsFromWorld();
    if (shellItem && shellItem.message && this.activeSpace === 'public' && !this.isWardrobeOpen) {
      this.sound.playSoftBubble(0.08, this.playerPos);
    }
  }

  onSanctuaryDecorsChanged() {
    this._saveUserProfile();
  }

  _applyRestoredProgress() {
    if (this.world) {
      this.world.setSanctuaryLevel(this.sanctuaryLevel);
      if (this.creaturesMgr) {
        this.creaturesMgr.syncSanctuaryVisitors(this.world.sanctuary, this.sanctuaryLevel);
      }
    }
    if (this.creaturesMgr) {
      this.creaturesMgr.onPassiveAffinityDiscovery = res => {
        this._handlePassiveAffinityDiscovery(res);
      };
    }
    if (!this.isLoggedInAccount() || !this.savedProfile) {
      if (this.world) {
        this.world.clearBeachShells();
        this._seedAndSyncBeachShells();
        this.world.applyDefaultSanctuaryStarter(true);
      }
      if (this.sound && typeof this.sound.loadAccountMix === 'function') {
        this.sound.loadAccountMix(null);
      }
      this._syncSwimStyleTabs();
      this._syncActiveBuddyChipUI();
      this._updateTodaySeaCard(0, true);
      return;
    }

    if (this.world) {
      this.world.importBeachShells(this.savedProfile.beachShells || []);
      this._seedAndSyncBeachShells();
      const savedDecors = Array.isArray(this.savedProfile.sanctuaryDecors) ? this.savedProfile.sanctuaryDecors : [];
      if (savedDecors.length > 0) {
        this.world.importSanctuaryDecors(savedDecors);
        if (
          !this.savedProfile.sanctuaryTowelSeededV40 &&
          !this.world.placedSanctuaryDecors.some(d => d && d.kindId === 'linen_towel')
        ) {
          this.world.placeSanctuaryDecor('linen_towel', -3.25, 1.45, 0.22, true);
          this.world.refreshSanctuarySeat();
        }
      } else if (!this.savedProfile.sanctuaryPhilosophyV2) {
        this.world.applyDefaultSanctuaryStarter(true);
      } else {
        this.world.clearSanctuaryDecors(true);
      }
    }
    if (this.sound && typeof this.sound.loadAccountMix === 'function') {
      this.sound.loadAccountMix(this.savedProfile.soundMix || null);
    }

    if (this.savedProfile.metMap && typeof this.savedProfile.metMap === 'object') {
      Object.keys(this.savedProfile.metMap).forEach(k => {
        if (this.savedProfile.metMap[k]) this.creaturesMgr.metMap[k] = true;
      });
    }
    if (this.savedProfile.affinityMap && typeof this.savedProfile.affinityMap === 'object') {
      Object.keys(this.savedProfile.affinityMap).forEach(k => {
        const v = Number(this.savedProfile.affinityMap[k]);
        if (Number.isFinite(v) && v >= 0) {
          this.creaturesMgr.affinityMap[k] = v;
        }
      });
    }
    if (this.savedProfile.discoveredCounts && typeof this.savedProfile.discoveredCounts === 'object') {
      Object.keys(this.savedProfile.discoveredCounts).forEach(k => {
        const v = Number(this.savedProfile.discoveredCounts[k]);
        if (Number.isFinite(v) && v >= 0) {
          this.creaturesMgr.discoveredCounts[k] = Math.floor(v);
          if (v > 0) {
            const maxAff = this.creaturesMgr.getMaxAffinity(k);
            this.creaturesMgr.affinityMap[k] = Math.max(this.creaturesMgr.affinityMap[k] || 0, maxAff);
            this.creaturesMgr.metMap[k] = true;
          }
        }
      });
    }
    if (typeof this.savedProfile.buddySpeciesId === 'string' && this.savedProfile.buddySpeciesId) {
      this.creaturesMgr.setBuddyBySpecies(this.savedProfile.buddySpeciesId, true);
    }
    if (this.creaturesMgr) {
      this.creaturesMgr.syncSanctuaryVisitors();
    }
    const rawSwimIdx = Number(this.savedProfile.swimStyleIndex);
    if (Number.isFinite(rawSwimIdx)) {
      let nextIdx = Math.max(0, Math.min(SWIM_STYLES.length - 1, Math.floor(rawSwimIdx)));
      if ((!this.savedProfile.swimVersion || this.savedProfile.swimVersion < 2) && SWIM_STYLES[nextIdx] && SWIM_STYLES[nextIdx].id === 'backfloat') {
        nextIdx = 0;
      }
      this.swimStyleIndex = nextIdx;
      const styleObj = SWIM_STYLES[this.swimStyleIndex];
      if (styleObj) {
        this.player.setSwimStyle(styleObj.id);
        const styleBtn = document.getElementById('swim-style-btn');
        if (styleBtn) styleBtn.textContent = styleObj.label;
      }
    }
    this._syncSwimStyleTabs();
    this._syncActiveBuddyChipUI();
  }

  _applyAccountProfileToLiveSession(profile) {
    this.savedProfile = profile || null;
    if (!profile) return;

    if (this.creaturesMgr) {
      this.creaturesMgr.resetAllProgress();
    }

    const cfg = Object.assign(this._generateRandomStarterAppearance('윤슬다이버'), profile.config || {});
    this.player.applyConfig(cfg);
    this._setCharacterLabelName(this.playerLabel, cfg.name);
    const nickInput = document.getElementById('nickname-input');
    if (nickInput) nickInput.value = cfg.name;

    this.visitedSpots = Array.isArray(profile.visitedSpots) ? profile.visitedSpots.filter(id => typeof id === 'string') : [];
    const rawTr = (profile.treasures && typeof profile.treasures === 'object') ? profile.treasures : {};
    this.treasures = {
      seaglass: Number.isFinite(Number(rawTr.seaglass)) ? Math.max(0, Math.floor(Number(rawTr.seaglass))) : 5,
      pearl: Number.isFinite(Number(rawTr.pearl)) ? Math.max(0, Math.floor(Number(rawTr.pearl))) : 3,
      starsand: Number.isFinite(Number(rawTr.starsand)) ? Math.max(0, Math.floor(Number(rawTr.starsand))) : 3
    };
    const rawLv = Number(profile.sanctuaryLevel);
    this.sanctuaryLevel = Number.isFinite(rawLv) ? Math.max(1, Math.min(5, Math.floor(rawLv))) : 1;
    this.unlockedCraftIds = Array.isArray(profile.unlockedCraftIds) ? profile.unlockedCraftIds.filter(id => typeof id === 'string') : [];
    const rawAtt = (profile.attendance && typeof profile.attendance === 'object') ? profile.attendance : {};
    this.attendance = {
      lastDate: typeof rawAtt.lastDate === 'string' ? rawAtt.lastDate : '',
      streak: Number.isFinite(Number(rawAtt.streak)) ? Math.max(0, Math.floor(Number(rawAtt.streak))) : 0
    };
    this.favoriteFriends = Array.isArray(profile.favoriteFriends)
      ? profile.favoriteFriends.filter(f => f && typeof f.name === 'string' && !ALL_NPC_NAMES.has(f.name))
      : [];
    this.pendingFriendRequests = Array.isArray(profile.pendingFriendRequests)
      ? profile.pendingFriendRequests
          .filter(r => r && typeof r.name === 'string' && !ALL_NPC_NAMES.has(r.name) && !this.favoriteFriends.some(f => f.name === r.name))
          .map(r => ({
            name: r.name,
            peerId: r.peerId || '',
            direction: r.direction === 'in' ? 'in' : 'out',
            spaceId: r.spaceId || 'public',
            requestedAt: Number(r.requestedAt) || Date.now()
          }))
      : [];
    const kstNow = this._getKstDateInfo();
    const rawSea = (profile.todaySeaStats && typeof profile.todaySeaStats === 'object') ? profile.todaySeaStats : null;
    if (rawSea && rawSea.dateKey === kstNow.key) {
      this.todaySeaStats = {
        dateKey: kstNow.key,
        staySec: Math.max(this.todaySeaStats.staySec || 0, Number(rawSea.staySec) || 0),
        shellsLeft: Math.max(this.todaySeaStats.shellsLeft || 0, Math.floor(Number(rawSea.shellsLeft) || 0))
      };
    }

    this._applyRestoredProgress();
    this._syncTreasureHudUI();
    this._refreshWardrobeLocks();
    this._refreshSpotsButtonLabel();
    this._refreshAttendanceDot();
    this._updateBookBadge();
    this._refreshAccountUI();
    this._syncSanctuarySaveHint();
    this._updateTodaySeaCard(0, true);
    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
  }

  resetToGuestDefaults() {
    this.savedProfile = null;
    if (this.creaturesMgr) {
      this.creaturesMgr.resetAllProgress();
    }
    if (this.world) {
      this.world.clearBeachShells();
      this._seedAndSyncBeachShells();
      this.world.applyDefaultSanctuaryStarter(true);
      this.world.setSanctuaryLevel(1);
    }
    if (this.sound && typeof this.sound.loadAccountMix === 'function') {
      this.sound.loadAccountMix(null);
    }
    this.visitedSpots = [];
    this.favoriteFriends = [];
    this.pendingFriendRequests = [];
    this.treasures = { seaglass: 5, pearl: 3, starsand: 3 };
    this.sanctuaryLevel = 1;
    this.unlockedCraftIds = [];
    this.attendance = { lastDate: '', streak: 0 };
    if (this.creaturesMgr && this.world) {
      this.creaturesMgr.syncSanctuaryVisitors(this.world.sanctuary, 1);
    }
    const guestName = this.generateUniqueNickname();
    const defaultCfg = this._generateRandomStarterAppearance(guestName);
    this.swimStyleIndex = 0;
    if (this.player) {
      this.player.applyConfig(defaultCfg);
      this.player.setSwimStyle('breaststroke', false);
    }
    this._syncSwimStyleTabs();
    this._setCharacterLabelName(this.playerLabel, defaultCfg.name);
    const nickInput = document.getElementById('nickname-input');
    if (nickInput) nickInput.value = defaultCfg.name;

    this._syncTreasureHudUI();
    this._refreshWardrobeLocks();
    this._refreshSpotsButtonLabel();
    this._refreshAttendanceDot();
    this._updateBookBadge();
    this._syncActiveBuddyChipUI();
    this._syncMyOnlineProfile();
    this._refreshAccountUI();
    this._syncSanctuarySaveHint();
    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
  }

  _isMobileLayout() {
    return window.innerWidth <= 768;
  }

  _updateCameraProjection() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 56 : 48;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _setupScene() {
    const THREE = window.THREE;
    const container = document.getElementById('canvas-container') || document.body;

    this.scene = new THREE.Scene();
    this.skyColor = new THREE.Color(OCEAN_MOODS[0].sky);
    this.underwaterColor = new THREE.Color(OCEAN_MOODS[0].under);
    this.currentBgColor = this.skyColor.clone();

    this.targetHemiSky = new THREE.Color(OCEAN_MOODS[0].hemiSky);
    this.targetHemiGround = new THREE.Color(OCEAN_MOODS[0].hemiGround);
    this.targetDirCol = new THREE.Color(OCEAN_MOODS[0].dirCol);

    this.scene.background = this.currentBgColor;
    // 근·중거리 맵이 희뿌옇게 흐려지지 않도록 안개 시작 거리를 125m 밖으로 멀리 배치!
    this.scene.fog = new THREE.Fog(this.currentBgColor.getHex(), 125, 290);

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 360);

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (glErr1) {
      try {
        this.renderer = new THREE.WebGLRenderer({ antialias: false });
      } catch (glErr2) {
        this.renderer = new THREE.WebGLRenderer();
      }
    }
    const isCompactViewport = Math.min(window.innerWidth || 1024, window.innerHeight || 768) <= 820;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.35 : 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (THREE.LinearEncoding) {
      // Three.js r149(legacyMode === true) 환경에서 중복 감마로 인한 희끄무레한 파스텔 물빠짐 현상 완벽 제거!
      this.renderer.outputEncoding = THREE.LinearEncoding;
    }
    // 톤매핑에 의한 채도 저하·뿌연 현상 및 r149 물리광원 광량 급감(검정 그림자) 방지
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = OCEAN_MOODS[0].exposure || 1.0;
    container.appendChild(this.renderer.domElement);

    this._updateCameraProjection();

    this.ambientLight = new THREE.AmbientLight('#ffffff', (OCEAN_MOODS[0].ambInt || 0.24) + 0.035);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#f5fbff', '#a8cde6', OCEAN_MOODS[0].hemiInt);
    this.hemiLight.position.set(0, 30, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#fff9ed', OCEAN_MOODS[0].dirInt);
    this.dirLight.position.set(16, 28, 18);
    this.dirLight.castShadow = true;
    const shadowRes = isCompactViewport ? 1024 : 1536;
    this.dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.dirLight.shadow.radius = isCompactViewport ? 1.8 : 2.2;
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 75;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.001;
    this.scene.add(this.dirLight);
    this.fillLight = null;

    this.controls = new CuteCameraController(this.camera, this.renderer.domElement);
    this.controls.groundClampFn = (cx, cz) => {
      if (!this.world) return null;
      if (this.isUnderwater) {
        return this.world.getGroundHeight(cx, cz) + 0.24;
      }
      return Math.max(0.18, this.world.getGroundHeight(cx, cz) + 0.22);
    };
    this.controls.onTurntableDrag = deltaAngle => {
      this.wardrobePreviewRotY += deltaAngle;
      if (this.player) {
        this.player.group.rotation.y = this.wardrobePreviewRotY;
      }
    };
  }

  _generateRandomStarterAppearance(customName = null) {
    const presets = (window.Game && window.Game.CHARACTER_PRESETS) || {};
    const unlocked = Array.isArray(this.unlockedCraftIds) ? this.unlockedCraftIds : [];
    const pickUnlocked = (arr, fallback) => {
      if (!Array.isArray(arr) || arr.length === 0) return fallback;
      const avail = arr.filter(x => x && (!x.specialTreasure || unlocked.includes(x.id)));
      const pool = avail.length > 0 ? avail : arr;
      return pool[Math.floor(Math.random() * pool.length)].id || fallback;
    };
    const name = (customName && String(customName).trim())
      ? String(customName).trim()
      : this.generateUniqueNickname();
    return {
      name,
      hairStyle: pickUnlocked(presets.hairStyles, 'bob'),
      hairColor: pickUnlocked(presets.hairColors, 'brown'),
      eyeStyle: pickUnlocked(presets.eyeStyles, 'jewel'),
      skin: pickUnlocked(presets.skinColors, 'milk'),
      outfit: pickUnlocked(presets.outfits, 'marine'),
      headgear: pickUnlocked(presets.headgears, 'none'),
      floatie: pickUnlocked(presets.floaties, 'duck')
    };
  }

  _setupWorldAndEntities() {
    const THREE = window.THREE;
    this.world = new window.Game.IslandOceanWorld(this.scene);
    if (this.sound && typeof this.sound.setHotSpringPosition === 'function' && this.world.hotSpring) {
      this.sound.setHotSpringPosition(this.world.hotSpring);
    }
    this.creaturesMgr = new window.Game.SeaCreaturesManager(this.scene, this.world);

    const savedCfg = (this.savedProfile && this.savedProfile.config) || {};
    const initialGuestName = (savedCfg.name && String(savedCfg.name).trim())
      ? String(savedCfg.name).trim()
      : this.generateUniqueNickname();
    const initialConfig = Object.assign(this._generateRandomStarterAppearance(initialGuestName), savedCfg);
    if (initialConfig.headgear === 'bubblecrown' || initialConfig.headgear === 'droplet') {
      initialConfig.headgear = 'none';
    }
    if (!initialConfig.name || !String(initialConfig.name).trim()) {
      initialConfig.name = this.generateUniqueNickname();
    }

    this.player = new window.Game.CuteCharacter(initialConfig);

    const startX = 0.0;
    const startZ = 6.2;
    const startY = this.world.getGroundHeight(startX, startZ);
    this.playerPos = new THREE.Vector3(startX, startY, startZ);
    this.playerRotY = Math.PI;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;
    this.scene.add(this.player.group);

    this.playerLabel = this._createCharacterLabel(this.player.config.name, true, this.player.group, this.player);

    // 바닥·수중 클릭 목표 지점 물결 링 표시 (depthWrite: false 및 비활성 시 visible: false 처리로 투명 깊이 펀칭 원천 차단)
    const ringGeo = new THREE.RingGeometry(0.28, 0.46, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xb8f8ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.clickMarker = new THREE.Mesh(ringGeo, ringMat);
    this.clickMarker.visible = false;
    this.scene.add(this.clickMarker);
    this.clickMarkerLife = 0;

    // 수면 위 인위적인 하얀 도넛 링(surfaceFloatRing) 비활성화 및 제거
    this.surfaceFloatRing = null;

    // 공개 바다·해변에서 각자 다른 행동을 하며 살아 숨 쉬는 다이버 아바타들 생성 (히트박스 지오메트리·재질 전역 공유)
    if (!this._sharedAvatarHitGeo) {
      this._sharedAvatarHitGeo = new THREE.SphereGeometry(1.28, 8, 8);
      this._sharedAvatarHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }
    NPC_CONFIGS.forEach(cfg => {
      const char = new window.Game.CuteCharacter(cfg);
      if (cfg.swimStyle) char.setSwimStyle(cfg.swimStyle);
      this.scene.add(char.group);
      const label = this._createCharacterLabel(cfg.name, false, char.group, char);

      const hit = new THREE.Mesh(this._sharedAvatarHitGeo, this._sharedAvatarHitMat);
      hit.position.y = 0.9;
      char.group.add(hit);

      let restSeat = null;
      let residentTowel = null;
      if (cfg.mode === 'hotspring' && this.world.hotSpring && this.world.hotSpring.seats[cfg.seatIndex]) {
        restSeat = this.world.hotSpring.seats[cfg.seatIndex];
        char.group.position.set(restSeat.worldX, restSeat.worldY, restSeat.worldZ);
        char.group.rotation.y = restSeat.faceAngle;
        char.setResting(true);
      } else if (cfg.mode === 'beach_towel') {
        residentTowel = this.world.createResidentBeachTowel(
          cfg.towelX,
          cfg.towelZ,
          cfg.towelRotY || 0,
          cfg.towelPrimary || '#7ed6cb',
          cfg.towelAccent || '#ffc2d1'
        );
        char.group.position.set(residentTowel.x, residentTowel.y, residentTowel.z);
        char.group.rotation.y = residentTowel.rotY;
        char.setTowelLying(true);
      } else if (cfg.mode === 'beach_shell_picker' && Array.isArray(cfg.waypoints) && cfg.waypoints.length > 0) {
        const wp0 = cfg.waypoints[0];
        const wy = this.world.getGroundHeight(wp0.x, wp0.z);
        char.group.position.set(wp0.x, wy, wp0.z);
      } else if (cfg.mode === 'shore_swim') {
        const a0 = cfg.baseAngle || -Math.PI * 0.5;
        const sr = cfg.orbitR || 22.8;
        char.group.position.set(Math.cos(a0) * sr, cfg.depth || -0.68, Math.sin(a0) * sr);
        char.group.rotation.y = a0 + Math.PI * 0.5;
      }

      const npcObj = {
        spaceId: 'public',
        cfg,
        char,
        label,
        hitMesh: hit,
        restSeat,
        residentTowel,
        wpIndex: 1,
        inspectTimer: 0,
        angle: cfg.angle || cfg.baseAngle || 0,
        pauseTimer: 0,
        faceTargetPos: null,
        chatCooldown: (cfg.mode === 'beach_towel' || cfg.mode === 'beach_shell_picker' || cfg.mode === 'shore_swim')
          ? (4.0 + Math.random() * 6.0)
          : (6 + Math.random() * 11)
      };
      hit.userData.npc = npcObj;
      this.npcs.push(npcObj);
    });

    // 4대 독립 비밀 명소에 머물며 방문자들과 대화를 나누는 전용 다이버 생성
    this.realmNpcs = {};
    Object.keys(SECRET_SPOT_DIVER_CONFIGS).forEach(spotId => {
      const list = [];
      (SECRET_SPOT_DIVER_CONFIGS[spotId] || []).forEach(cfg => {
        const char = new window.Game.CuteCharacter(cfg);
        if (cfg.swimStyle) char.setSwimStyle(cfg.swimStyle);
        char.group.visible = false;
        this.scene.add(char.group);
        const label = this._createCharacterLabel(cfg.name, false, char.group, char);
        label.hiddenSpace = true;

        const hit = new THREE.Mesh(this._sharedAvatarHitGeo, this._sharedAvatarHitMat);
        hit.position.y = 0.9;
        char.group.add(hit);

        const npcObj = {
          spaceId: spotId,
          cfg: Object.assign({ mode: 'swim' }, cfg),
          char,
          label,
          hitMesh: hit,
          restSeat: null,
          angle: cfg.angle || 0,
          pauseTimer: 0,
          faceTargetPos: null,
          chatCooldown: 5 + Math.random() * 9
        };
        hit.userData.npc = npcObj;
        list.push(npcObj);
      });
      this.realmNpcs[spotId] = list;
    });

    if (this.world && typeof this.world.finalizeStaticBatching === 'function') {
      this.world.finalizeStaticBatching();
    }
  }

  _createCharacterLabel(name, isMe, targetGroup, charRef = null, roleKind = null) {
    const container = document.getElementById('labels-container');
    const wrap = document.createElement('div');
    wrap.className = 'char-label';

    const bubble = document.createElement('div');
    bubble.className = 'speech-bubble';
    bubble.style.display = 'none';

    const role = isMe ? 'me' : (roleKind || 'npc');
    const tag = document.createElement('div');
    tag.className = 'char-name-tag' +
      (role === 'me' ? ' me' : role === 'remote' ? ' remote-peer' : '');
    if (role === 'npc') {
      tag.style.display = 'none';
      tag.hidden = true;
    }

    if (role === 'me') {
      const meBadge = document.createElement('span');
      meBadge.className = 'char-me-badge';
      meBadge.textContent = '나';
      tag.appendChild(meBadge);
    } else if (role === 'remote') {
      const peerDot = document.createElement('span');
      peerDot.className = 'char-peer-dot';
      peerDot.setAttribute('aria-hidden', 'true');
      tag.appendChild(peerDot);
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'char-name-text';
    nameSpan.textContent = role === 'npc' ? '' : name;
    tag.appendChild(nameSpan);

    wrap.appendChild(bubble);
    wrap.appendChild(tag);
    container.appendChild(wrap);

    const item = {
      wrap,
      bubble,
      tag,
      nameSpan,
      isMe: Boolean(isMe),
      isNpc: role === 'npc',
      targetGroup,
      charRef,
      bubbleTimer: 0,
      hiddenSpace: false,
      _domHidden: false,
      _domOpacity: '',
      _qx: -99999,
      _qy: -99999
    };
    this.labelItems.push(item);
    return item;
  }

  _setCharacterLabelName(labelItem, nextName) {
    if (!labelItem) return;
    if (labelItem.nameSpan) {
      labelItem.nameSpan.textContent = nextName;
    } else if (labelItem.tag) {
      labelItem.tag.textContent = nextName;
    }
  }

  showSpeechBubble(labelItem, text, duration = 4.0) {
    if (!labelItem || !text) return;
    labelItem.bubble.textContent = text;
    labelItem.bubble.style.display = 'block';
    labelItem.bubble.style.animation = 'none';
    void labelItem.bubble.offsetWidth;
    labelItem.bubble.style.animation = '';
    labelItem.bubbleTimer = duration;
  }

  _getActiveSpaceNpcs() {
    if (this.activeSpace === 'public') return this.npcs;
    return this.realmNpcs[this.activeSpace] || [];
  }

  _setSpaceVisibility(spaceId = 'public') {
    const next = spaceId || 'public';
    if (this.activeSpace === 'public' && next !== 'public' && this.playerPos) {
      this.lastPublicReturnState = {
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        rotY: this.playerRotY,
        waterState: this.waterState,
        swimDepthOffset: this.swimDepthOffset
      };
    }

    this.activeSpace = next;
    if (this.world && typeof this.world.setActiveSpace === 'function') {
      this.world.setActiveSpace(next);
    }
    if (this.creaturesMgr && typeof this.creaturesMgr.setActiveSpace === 'function') {
      this.creaturesMgr.setActiveSpace(next);
    }
    if (this.renderer && this.renderer.shadowMap) {
      this.renderer.shadowMap.needsUpdate = true;
      this._shadowClearedOutward = false;
    }

    document.body.classList.toggle('in-separate-space', next !== 'public');
    document.body.classList.toggle('in-subspace', next !== 'public');
    document.body.classList.toggle('in-sanctuary-space', next === 'my_sanctuary');
    this.closeDiverCardPopover();

    // 공개 바다 다이버 표시 전환
    this.npcs.forEach(npc => {
      npc.char.group.visible = (next === 'public');
      if (npc.label) npc.label.hiddenSpace = (next !== 'public');
    });

    // 4대 독립 비밀 명소 다이버 표시 전환 (내 해변 아지트는 오직 나만의 공간!)
    Object.keys(this.realmNpcs).forEach(sid => {
      const visible = (sid === next);
      (this.realmNpcs[sid] || []).forEach(npc => {
        npc.char.group.visible = visible;
        if (npc.label) npc.label.hiddenSpace = !visible;
      });
    });

    // 실시간 멀티플레이 원격 다이버 공간별 가시성 전환 (개인 아지트에서는 숨김)
    if (this.remotePeers) {
      this.remotePeers.forEach(peer => {
        const showPeer = next !== 'my_sanctuary' && peer.spaceId === next;
        if (peer.char && peer.char.group) peer.char.group.visible = showPeer;
        if (peer.buddyObj && peer.buddyObj.root) peer.buddyObj.root.visible = showPeer;
        if (peer.label) peer.label.hiddenSpace = !showPeer;
      });
    }

    this.clearPendingHotSpringSeat();
    if (next !== 'my_sanctuary') {
      this.setSanctuaryDecorateMode(false, false);
    }
    if (next !== 'public') {
      this.swimTogetherSession = null;
      this.closeCreatureObservePanel();
    }

    const retBar = document.getElementById('space-return-bar');
    const retBadge = document.getElementById('space-return-badge');
    const spotThemeInline = document.getElementById('spot-theme-inline-ctrl');
    const spotThemeSlider = document.getElementById('spot-theme-inline-slider');
    const spotThemeVal = document.getElementById('spot-theme-inline-val');
    const decoBar = document.getElementById('sanctuary-deco-bar');
    const sanctDockBar = document.getElementById('sanctuary-dock-bar');
    const sandBar = document.getElementById('sand-play-bar');

    if (retBar) {
      if (next === 'public') {
        retBar.classList.add('hidden');
        if (spotThemeInline) spotThemeInline.classList.add('hidden');
      } else {
        retBar.classList.remove('hidden');
        const isSecretSpot = next !== 'my_sanctuary';
        if (spotThemeInline) {
          spotThemeInline.classList.toggle('hidden', !isSecretSpot);
          if (isSecretSpot && this.sound && this.sound.levels) {
            const pct = Math.round((typeof this.sound.levels.spotTheme === 'number' ? this.sound.levels.spotTheme : 0.68) * 100);
            if (spotThemeSlider) spotThemeSlider.value = String(pct);
            if (spotThemeVal) spotThemeVal.textContent = `${pct}%`;
          }
        }
        if (retBadge) {
          retBadge.textContent = '';
          retBadge.classList.add('hidden');
        }
      }
    }

    if (sanctDockBar) {
      sanctDockBar.classList.toggle('hidden', next !== 'my_sanctuary');
    }
    if (decoBar) {
      decoBar.classList.toggle('hidden', !(next === 'my_sanctuary' && this.isSanctuaryDecorating));
    }
    if (sandBar) {
      sandBar.classList.toggle('hidden', !(this.waterState === 'land' && next === 'public'));
    }
    this._syncSanctuarySaveHint();
    this._syncDiveDockLabels();
    this._syncActiveBuddyChipUI();
  }

  setSanctuaryDecorateMode(active, showNotice = false) {
    const next = Boolean(active) && this.activeSpace === 'my_sanctuary';
    if (next && this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    if (next) {
      this.targetWalkPoint = null;
      this._pendingSanctuaryRestProp = null;
    } else {
      if (this._sanctDragState) {
        if (this._sanctDragState.prop) this._sanctDragState.prop._isDragging = false;
        this._sanctDragState = null;
      }
      this.closeSanctuaryPropPopover();
    }

    this.isSanctuaryDecorating = next;
    document.body.classList.toggle('sanctuary-decorating', next);

    const decoBar = document.getElementById('sanctuary-deco-bar');
    if (decoBar) {
      decoBar.classList.toggle('hidden', !next);
    }
    const toggleBtn = document.getElementById('sanctuary-decorate-toggle-btn');
    if (toggleBtn) {
      toggleBtn.classList.toggle('active', next);
      toggleBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      toggleBtn.textContent = next ? '꾸미기 완료' : '꾸미기';
    }

    this._syncSanctuarySaveHint();
    this._updateHotSpringContextBtn();
    if (this.world && this.playerPos) {
      this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    }

    if (showNotice) {
      this.sound.ensureReady();
      this.sound.playPop();
      if (next) {
        this.showToast(
          '🏖️',
          '아지트 꾸미기 모드예요',
          '모래 위를 눌러 가구를 배치하거나, 놓인 가구를 끌어서 옮기고 눌러 방향을 돌려보세요.'
        );
      } else {
        this.showToast(
          '👣',
          '꾸미기를 마쳤어요!',
          '모래톱을 클릭해 돌아다니며 의자에 가까이 가면 앉기, 해변타올에 가까이 가면 눕기가 켜져요.'
        );
      }
    }
  }

  toggleSanctuaryDecorateMode(showNotice = true) {
    this.setSanctuaryDecorateMode(!this.isSanctuaryDecorating, showNotice);
  }

  _syncSanctuarySaveHint() {
    const hintEl = document.getElementById('sanctuary-save-hint');
    if (!hintEl) return;
    const authObj = this._cloudAuth();
    const provReady = (authObj && authObj.providers) || {};
    const isProdEnv = Boolean(window.Game && window.Game.ENV === 'production');
    const anyProvReady = Boolean(provReady.kakao || provReady.google || provReady.naver);
    const socialEnabled = Boolean(authObj && mulseomFeatureOn('socialLogin') && (!isProdEnv || anyProvReady));
    if (this.isLoggedInAccount()) {
      hintEl.textContent = '✓ 자동 저장 · 소품을 끌어 옮기거나 눌러 방향을 돌려보세요';
    } else if (socialEnabled) {
      hintEl.textContent = '소품을 끌어 옮기거나 눌러 방향을 돌려보세요 (소셜 로그인하면 저장돼요)';
    } else {
      hintEl.textContent = '소품을 끌어 옮기거나 눌러 방향을 돌려보세요';
    }
  }

  _isNearIceberg(extraMargin = 4.5) {
    if (this.activeSpace !== 'public' || !this.world || !this.world.iceberg || !this.playerPos) return false;
    const ice = this.world.iceberg;
    return Math.hypot(this.playerPos.x - ice.x, this.playerPos.z - ice.z) <= (ice.radius || 4.65) + extraMargin;
  }

  _climbOntoIceberg(targetX = null, targetZ = null) {
    if (!this.world || !this.world.iceberg) return false;
    const ice = this.world.iceberg;
    const prevPartner = (this.swimTogetherSession && this.swimTogetherSession.creature)
      ? this.swimTogetherSession.creature
      : (this._pendingIcebergPenguinPartner || null);
    this._pendingIcebergPenguinPartner = null;
    const wasPenguinPartner = Boolean(prevPartner && prevPartner.spec && prevPartner.spec.shape === 'penguin');

    let lx = Number.isFinite(targetX) ? targetX : this.playerPos.x;
    let lz = Number.isFinite(targetZ) ? targetZ : this.playerPos.z;
    const dx = lx - ice.x;
    const dz = lz - ice.z;
    const dist = Math.hypot(dx, dz);
    const ang = dist > 0.08 ? Math.atan2(dz, dx) : 0.68;
    const maxSafeR = (this.world._getIcebergMaxR ? this.world._getIcebergMaxR(ang) : 4.55) * 0.80;
    if (dist > maxSafeR) {
      lx = ice.x + Math.cos(ang) * maxSafeR;
      lz = ice.z + Math.sin(ang) * maxSafeR;
    }
    const surfY = (this.world.getIcebergSurfaceY && this.world.getIcebergSurfaceY(lx, lz)) ?? (0.85 + (ice.bobOffset || 0));

    this._wantsClimbIceberg = false;
    this._onFloatingIceberg = true;
    this._isClimbingIcebergWithPenguin = false;
    this.followingCreature = null;
    this.approachingCreature = null;
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerPos.set(lx, surfY, lz);
    this.playerRotY = Math.atan2(ice.x - lx, ice.z - lz);
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;

    if (wasPenguinPartner) {
      prevPartner._climbOntoIceRequest = true;
      prevPartner._climbStarted = false;
    }

    this._setWaterState('land');
    if (this.player && typeof this.player.triggerHappy === 'function') {
      this.player.triggerHappy(1.5);
    }
    this.showToast(
      '🐧❄️',
      wasPenguinPartner ? '펭귄과 함께 빙하섬 위로 올라왔어요!' : '펭귄 빙하섬 설원 위로 올라왔어요!',
      '설원 위를 산책하다가 가장자리로 걸어 나가거나 잠수 버튼을 누르면 다시 바다로 내려갈 수 있어요.'
    );
    return true;
  }

  _syncDiveDockLabels() {
    const diveLabel = document.getElementById('dive-label');
    const diveIcon = document.getElementById('dive-icon');
    const shallowerLabel = document.getElementById('shallower-label');
    const setTxt = (el, txt) => {
      if (el && el.textContent !== txt) el.textContent = txt;
    };
    if (this.activeSpace !== 'public') {
      setTxt(diveIcon, '나가기');
      setTxt(diveLabel, '나가기');
      setTxt(shallowerLabel, '위로');
      return;
    }
    if (this.waterState === 'underwater') {
      setTxt(diveIcon, '수면');
      setTxt(diveLabel, '수면');
      setTxt(shallowerLabel, '위로');
    } else if (this.waterState === 'surface') {
      setTxt(diveIcon, '잠수');
      setTxt(diveLabel, '잠수');
      setTxt(shallowerLabel, this._isNearIceberg(4.5) ? '빙하섬' : '해변');
    } else {
      setTxt(diveIcon, '잠수');
      setTxt(diveLabel, '잠수');
    }
  }

  returnToPublicOcean(goToBeach = false) {
    this.sound.ensureReady();
    this._standUpFromHotSpring(false);
    const prevSpace = this.activeSpace;
    this._setSpaceVisibility('public');
    if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
      this.sound.setSecretSpotAudio(null);
    }
    this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');

    if (goToBeach) {
      this.returnToIslandBeach();
      return;
    }

    const saved = this.lastPublicReturnState;
    if (saved && saved.waterState === 'land') {
      this.playerPos.set(saved.x, this.world.getGroundHeight(saved.x, saved.z), saved.z);
      this.playerRotY = saved.rotY || Math.PI;
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;
      this.targetWalkPoint = null;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this._setWaterState('land');
      const camDist = this._isMobileLayout() ? 8.8 : 7.8;
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
      this.controls.setOrbitState(this.playerRotY + Math.PI, 1.35, camDist, true);
    } else {
      const rx = (saved && Math.hypot(saved.x, saved.z) >= 23.0) ? saved.x : 0.0;
      const rz = (saved && Math.hypot(saved.x, saved.z) >= 23.0) ? saved.z : 27.5;
      const gY = this.world.getGroundHeight(rx, rz);
      const ry = Math.max(gY + 0.9, Math.min(-1.6, (saved && saved.y < -0.8) ? saved.y : -2.8));
      this.playerPos.set(rx, ry, rz);
      this.swimDepthOffset = ry;
      this.playerRotY = (saved && typeof saved.rotY === 'number') ? saved.rotY : 0;
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;
      this.targetWalkPoint = null;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this._setWaterState('underwater');
      const camDist = this._isMobileLayout() ? 8.8 : 7.6;
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.85, this.playerPos.z);
      this.controls.setOrbitState(this.playerRotY + Math.PI, 1.18, camDist, true);
    }

    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    if (prevSpace !== 'public') {
      this._triggerSmoothSceneTransition(0.75, -0.035);
      this.sound.playSoftBubble(0.14);
    }
  }

  // 전환 속도는 빠르고 즉각적으로 유지하면서, 딱딱하게 끊기는 시각 충격만 0.36초 바다 빛안개와 카메라 안착으로 부드럽게 감쌈
  _triggerSmoothSceneTransition(distOffset = 0.85, phiOffset = -0.04) {
    if (this.controls && typeof this.controls.triggerArrivalGlide === 'function') {
      this.controls.triggerArrivalGlide(distOffset, phiOffset);
      this.controls.update(0.016);
    }
    const veil = document.getElementById('scene-transition-veil');
    if (!veil) return;
    const mood = OCEAN_MOODS[this.moodIndex] || OCEAN_MOODS[0];
    veil.classList.toggle('mood-sunset', mood.id === 'sunset');
    veil.classList.toggle('mood-moonlight', mood.id === 'moonlight');
    veil.classList.remove('instant-flash');
    veil.style.transition = 'none';
    veil.style.opacity = '0.68';
    void veil.offsetWidth;
    veil.style.transition = 'opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
    veil.style.opacity = '0';
  }

  _syncActiveBuddyChipUI() {
    const chip = document.getElementById('active-buddy-chip');
    const nameEl = document.getElementById('active-buddy-name');
    if (!this.creaturesMgr) return;
    const buddy = this.creaturesMgr.buddyCreature;
    const curBuddyId = (buddy && buddy.speciesId) || '';
    if (this.player && this.player.config) {
      this.player.config.buddySpeciesId = curBuddyId;
    }
    if (this._lastSyncedBuddySpeciesId !== undefined && this._lastSyncedBuddySpeciesId !== curBuddyId) {
      this._lastSyncedBuddySpeciesId = curBuddyId;
      this._syncMyOnlineProfile();
    } else if (this._lastSyncedBuddySpeciesId === undefined) {
      this._lastSyncedBuddySpeciesId = curBuddyId;
    }
    if (!chip || !nameEl) return;
    if (!buddy || !buddy.spec || this.activeSpace !== 'public') {
      chip.classList.add('hidden');
      return;
    }
    nameEl.textContent = `💞 ${buddy.spec.name}`;
    chip.classList.remove('hidden');
  }

  dismissActiveBuddy(showNotice = true) {
    if (!this.creaturesMgr || !this.creaturesMgr.buddyCreature) return null;
    const dismissedSpec = this.creaturesMgr.clearBuddy();
    if (!dismissedSpec) return null;

    if (this.sound) {
      this.sound.ensureReady();
      if (typeof this.sound.playBuddyDismiss === 'function') {
        this.sound.playBuddyDismiss(this.playerPos);
      } else {
        this.sound.playPop();
      }
    }
    this._syncActiveBuddyChipUI();
    this._syncObservePanelUI();
    this._saveUserProfile();

    if (showNotice) {
      if (this.player) this.player.triggerWave(1.8);
    }
    return dismissedSpec;
  }

  clearPendingHotSpringSeat() {
    this.pendingHotSpringSeat = null;
    if (this.world && typeof this.world.setHighlightedHotSpringSeat === 'function') {
      this.world.setHighlightedHotSpringSeat(null);
    }
    const bar = document.getElementById('hotspring-seat-move-bar');
    if (bar) bar.classList.add('hidden');
  }

  selectHotSpringSeatForMove(seat) {
    if (typeof seat === 'number' && this.world && this.world.hotSpring && this.world.hotSpring.seats) {
      seat = this.world.hotSpring.seats[seat];
    }
    if (!seat || this.activeSpace !== 'public') return;
    const occupiedNpc = this.npcs.find(n => n.restSeat && n.restSeat.index === seat.index);
    if (occupiedNpc) {
      this.sound.playPop();
      this.showToast('♨️', `${occupiedNpc.cfg.name}님이 쉬고 있는 스파 좌석이에요`, '바로 옆의 비어 있는 스툴을 눌러 자리를 옮겨보세요!');
      return;
    }
    if (this.isPlayerResting && !this.restingAtSanctuary && this.currentHotSpringSeatIndex === seat.index) {
      this.sound.playPop();
      this.showToast('♨️', '지금 앉아 있는 스파 스툴이에요', '다른 비어 있는 스툴을 누르면 자리 이동하기 버튼이 나타납니다.');
      return;
    }

    this.pendingHotSpringSeat = seat;
    if (this.world && typeof this.world.setHighlightedHotSpringSeat === 'function') {
      this.world.setHighlightedHotSpringSeat(seat);
    }
    const bar = document.getElementById('hotspring-seat-move-bar');
    const lbl = document.getElementById('hotspring-seat-label');
    if (lbl) {
      const tierLabel = seat.tier === 'inner' ? '안쪽 라운지' : '테라스 단';
      lbl.textContent = `♨️ ${tierLabel} ${seat.index + 1}번 스툴`;
    }
    if (bar) bar.classList.remove('hidden');
    this.sound.playPop();
  }

  moveToHotSpringSeat(seat) {
    if (!seat) return;
    this.clearPendingHotSpringSeat();
    this.sitAtHotSpringShelter(seat);
  }

  _standUpFromHotSpring(showNotice = false) {
    this.clearPendingHotSpringSeat();
    this._pendingSanctuaryRestProp = null;
    if (!this.isPlayerResting) return;
    this._lastRestToggleMs = performance.now();
    const wasSanctuary = this.restingAtSanctuary;
    const prevSanctMode = this.sanctuaryRestMode;
    this.isPlayerResting = false;
    this.restingAtSanctuary = false;
    this.sanctuaryRestMode = null;
    this.activeSanctuaryRestItem = null;
    this.currentHotSpringSeatIndex = -1;
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.player.setResting(false);
    this.player.setTowelLying(false);
    this.closeDiverCardPopover();
    if (this.playerLabel && this.playerLabel.bubble) {
      this.playerLabel.bubbleTimer = 0;
      this.playerLabel.bubble.style.display = 'none';
    }
    if (wasSanctuary) {
      const stepAngle = prevSanctMode === 'lie' ? (this.playerRotY + Math.PI * 0.5) : this.playerRotY;
      const stepDist = prevSanctMode === 'lie' ? 0.56 : 0.58;
      this.playerPos.x += Math.sin(stepAngle) * stepDist;
      this.playerPos.z += Math.cos(stepAngle) * stepDist;
      this.playerPos.y = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
    } else {
      this.playerPos.x += Math.sin(this.playerRotY) * 0.48;
      this.playerPos.z += Math.cos(this.playerRotY) * 0.48;
      const gY = this.world ? this.world.getGroundHeight(this.playerPos.x, this.playerPos.z) : -12.0;
      const liftedY = Math.max(gY + 0.85, Math.min(-1.05, this.playerPos.y + 0.62));
      this.swimDepthOffset = liftedY;
      this.playerPos.y = liftedY;
      this._manualDepthHoldUntil = performance.now() * 0.001 + 1.5;
    }
    this.player.group.position.copy(this.playerPos);
    this._updateHotSpringContextBtn();
    this._updateHotSpringRainbowState();
    if (showNotice) {
      this.sound.ensureReady();
      if (wasSanctuary) {
        this.sound.playTowelRustle(this.playerPos);
      } else {
        this.sound.playSoftBubble(0.14);
      }
      this.player.triggerHappy(1.4);
      this.showToast(
        '🙌',
        wasSanctuary
          ? (prevSanctMode === 'lie' ? '자리에서 가볍게 일어났어요!' : '의자에서 가볍게 일어났어요!')
          : '온천 방석에서 일어났어요!',
        wasSanctuary
          ? '모래톱을 클릭해 자유롭게 돌아다니거나 아래 꾸미기 버튼으로 가구를 배치해보세요.'
          : '다시 바닷속을 자유롭게 헤엄치거나 다른 좌석을 눌러 자리를 옮겨보세요.'
      );
    }
  }

  _updateHotSpringContextBtn() {
    const btn = this._hsContextBtnEl || (this._hsContextBtnEl = document.getElementById('hotspring-action-btn'));
    const sanctDockRestBtn = this._sanctDockRestBtnEl || (this._sanctDockRestBtnEl = document.getElementById('sanctuary-rest-btn'));
    if (!btn || !this.world || !this.playerPos) return;

    const applyBtnState = (el, hidden, text = null, standing = false, contextTarget = null) => {
      if (!el) return;
      if (hidden) {
        if (!el.classList.contains('hidden')) el.classList.add('hidden');
        return;
      }
      if (contextTarget !== null && el.dataset.contextTarget !== contextTarget) {
        el.dataset.contextTarget = contextTarget;
      }
      if (text !== null && el.textContent !== text) {
        el.textContent = text;
      }
      if (el.classList.contains('standing') !== standing) {
        el.classList.toggle('standing', standing);
      }
      if (el.classList.contains('hidden')) {
        el.classList.remove('hidden');
      }
    };

    if (this._sanctDragState && this._sanctDragState.isDragging) {
      applyBtnState(btn, true);
      applyBtnState(sanctDockRestBtn, true);
      return;
    }

    if (this.isPlayerResting) {
      if (this.observingCreature) {
        this.closeCreatureObservePanel();
      }
      if (this.restingAtSanctuary) {
        applyBtnState(btn, false, '🙌 일어나기', true, 'sanctuary');
        if (sanctDockRestBtn && this.activeSpace === 'my_sanctuary' && !this.isSanctuaryDecorating) {
          applyBtnState(sanctDockRestBtn, false, '🙌 일어나기', true);
        } else {
          applyBtnState(sanctDockRestBtn, true);
        }
      } else {
        applyBtnState(btn, false, '🙌 자리에서 일어나기', true, 'hotspring');
        applyBtnState(sanctDockRestBtn, true);
      }
      return;
    }

    if (this.activeSpace === 'public') {
      applyBtnState(sanctDockRestBtn, true);
      if (this.observingCreature) {
        applyBtnState(btn, true);
        return;
      }
      const hs = this.world.hotSpring;
      if (hs) {
        const dist = Math.hypot(this.playerPos.x - hs.x, this.playerPos.z - hs.z);
        if (dist <= (hs.proximityRadius || 15.2)) {
          const sitLabel = hs.rainbowActive
            ? '✨ 오로라 해저 노천 온천 앉기'
            : '♨️ 해저 노천 온천 앉아 쉬기';
          applyBtnState(btn, false, sitLabel, false, 'hotspring');
          return;
        }
      }
    } else if (this.activeSpace === 'my_sanctuary') {
      if (this.isSanctuaryDecorating) {
        this._nearSanctuaryRestTarget = null;
        applyBtnState(btn, true);
        applyBtnState(sanctDockRestBtn, true);
        return;
      }
      const nearProp = typeof this.world.findNearestSanctuaryRestProp === 'function'
        ? this.world.findNearestSanctuaryRestProp(this.playerPos.x, this.playerPos.z, 2.85)
        : null;
      this._nearSanctuaryRestTarget = nearProp;
      if (nearProp) {
        const actionLabel = nearProp.buttonLabel || (nearProp.mode === 'lie' ? '🧺 눕기' : '🪑 앉기');
        const nextMode = nearProp.mode || 'sit';
        const nextKind = nearProp.seatKindId || '';
        if (btn.dataset.restMode !== nextMode) btn.dataset.restMode = nextMode;
        if (btn.dataset.seatKindId !== nextKind) btn.dataset.seatKindId = nextKind;
        applyBtnState(btn, false, actionLabel, false, 'sanctuary');
        applyBtnState(sanctDockRestBtn, false, actionLabel, false);
        return;
      }
      applyBtnState(sanctDockRestBtn, true);
    } else {
      applyBtnState(sanctDockRestBtn, true);
    }

    applyBtnState(btn, true);
  }

  sitAtSanctuarySeat(explicitTarget = null) {
    if (!this.world || !this.world.sanctuary) return;
    this._pendingSanctuaryRestProp = null;
    if (this.activeSpace !== 'my_sanctuary') {
      this.visitCoralSanctuary(true);
      return;
    }

    let target = null;
    if (explicitTarget && typeof explicitTarget === 'object') {
      if (Number.isFinite(explicitTarget.worldX)) {
        target = explicitTarget;
      } else if (explicitTarget.kindId && typeof this.world.getSanctuaryRestDescriptor === 'function') {
        target = this.world.getSanctuaryRestDescriptor(explicitTarget);
      }
    }
    if (!target && typeof this.world.findNearestSanctuaryRestProp === 'function') {
      target = this.world.findNearestSanctuaryRestProp(this.playerPos.x, this.playerPos.z, 2.85);
    }
    if (!target) {
      this.world.refreshSanctuarySeat(this.selectedSanctuaryProp);
      target = this.world.sanctuary.seat;
    }
    if (!target) return;

    this.closeSanctuaryPropPopover();
    this._lastRestToggleMs = performance.now();
    const restMode = target.mode || ((target.seatKindId === 'linen_towel' || target.seatKindId === 'hammock') ? 'lie' : 'sit');
    this.isPlayerResting = true;
    this.restingAtSanctuary = true;
    this.sanctuaryRestMode = restMode;
    this.activeSanctuaryRestItem = target.itemRef || null;
    this.currentHotSpringSeatIndex = -1;
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    if (this.joyVec) { this.joyVec.x = 0; this.joyVec.y = 0; }
    this._setWaterState('land');
    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) sandBar.classList.add('hidden');

    if (restMode === 'lie') {
      this.player.setResting(false);
      this.player.setTowelLying(true);
    } else {
      this.player.setTowelLying(false);
      this.player.setResting(true);
    }

    this.playerPos.set(target.worldX, target.worldY, target.worldZ);
    this.playerRotY = target.faceAngle;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;
    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    this.sound.ensureReady();
    this.sound.playTowelRustle(this.playerPos);
    this.player.triggerHappy(1.5);

    const toastIcon = target.seatKindId === 'hammock' ? '🏝️' : (target.seatKindId === 'linen_towel' ? '🧺' : '🪑');
    const toastTitle = target.seatKindId === 'hammock'
      ? '해변 해먹에 누웠어요'
      : (target.seatKindId === 'linen_towel' ? '해변타올 위에 누웠어요' : '해변 의자에 앉았어요');
    this.showToast(toastIcon, toastTitle, '');
  }

  sitAtHotSpringShelter(explicitSeat = null) {
    if (!this.world || !this.world.hotSpring) return;

    if (this.activeSpace !== 'public') {
      this._setSpaceVisibility('public');
      if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
        this.sound.setSecretSpotAudio(null);
      }
      this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');
    }

    // 옷장·물멍모드·해변타올·열린 모달 등 어떤 상태에서도 막힘없이 즉시 이동하도록 정리!
    if (this.isWardrobeOpen) {
      this.closeWardrobe();
    }
    if (this.isChillMode) {
      this.toggleChillMode(false);
    }
    if (this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }
    if (this.focusTimer && this.focusTimer.active) {
      this.player.setOtterFloat(false);
    }
    this.swimTogetherSession = null;
    this.closeCreatureObservePanel();
    this.closeDiverCardPopover();
    this.clearPendingHotSpringSeat();
    ['book-modal', 'sanctuary-modal', 'admin-shell-modal', 'spots-modal', 'sound-mixer-modal', 'friends-modal', 'account-modal', 'photo-modal', 'shell-write-modal', 'shell-read-modal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });

    this.sound.ensureReady();
    this._syncSoundButton();

    const hs = this.world.hotSpring;
    const occupiedIndices = new Set(
      this.npcs.filter(n => n.restSeat).map(n => n.restSeat.index)
    );
    const openSeats = hs.seats.filter(s => !occupiedIndices.has(s.index));

    const wasAlreadySeatedAtHS = Boolean(this.isPlayerResting && !this.restingAtSanctuary);
    let chosenSeat = (explicitSeat && !occupiedIndices.has(explicitSeat.index)) ? explicitSeat : null;
    if (!chosenSeat) {
      chosenSeat = openSeats[0] || hs.seats[1];
      let bestDist = Infinity;
      for (const s of openSeats) {
        const d = Math.hypot(s.worldX - this.playerPos.x, s.worldZ - this.playerPos.z);
        if (this.isPlayerResting && d < 0.35) continue;
        if (d < bestDist) {
          bestDist = d;
          chosenSeat = s;
        }
      }
    }

    // 섬(육지)·수면 등 물 밖에서도 좌표를 해저 온천 방석으로 먼저 옮긴 뒤 즉시 잠수 상태로 전환!
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerPos.set(chosenSeat.worldX, chosenSeat.worldY, chosenSeat.worldZ);
    this.playerRotY = chosenSeat.faceAngle;
    this.swimDepthOffset = chosenSeat.worldY;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;

    this._setWaterState('underwater');
    this._lastRestToggleMs = performance.now();
    this.isPlayerResting = true;
    this.restingAtSanctuary = false;
    this.currentHotSpringSeatIndex = chosenSeat.index;
    this.player.setResting(true);

    this._updateHotSpringRainbowState();
    this._updateHotSpringContextBtn();

    const camDist = this._isMobileLayout() ? 11.4 : 10.2;
    this.controls.target.set(hs.x, hs.y + 1.02, hs.z);
    this.controls.setOrbitState(chosenSeat.faceAngle + Math.PI + 0.28, 1.15, camDist, !wasAlreadySeatedAtHS);
    if (!wasAlreadySeatedAtHS) {
      this._triggerSmoothSceneTransition(0.75, -0.035);
    } else {
      this.controls.update(0.016);
    }

    this.sound.playBubbleRing(this.playerPos);
    this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
    this.player.triggerHappy(2.0);

    if (explicitSeat && wasAlreadySeatedAtHS) {
      return;
    }

    this.npcs.forEach(npc => {
      if (npc.restSeat) {
        setTimeout(() => {
          npc.char.triggerWave(2.0);
          if (npc.cfg && Array.isArray(npc.cfg.greetings) && npc.cfg.greetings.length > 0) {
            const msg = npc.cfg.greetings[Math.floor(Math.random() * npc.cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
        }, 450 + Math.random() * 500);
      }
    });

    this.showToast('♨️', '해저 노천 온천에 앉았어요', '');
  }

  _setStartStudioSceneMode(inStudio) {
    if (!this.world || !this.player || !this.playerPos) return;
    if (inStudio) {
      // 시작 스튜디오에서는 뒤쪽으로 에메랄드 수평선·파도·윤슬 길·구름 하늘만 펼쳐지는 고요한 북쪽 물가에 캐릭터를 배치
      const sx = 0.0;
      const sz = -13.8;
      const sy = this.world.getGroundHeight(sx, sz);
      this.playerPos.set(sx, sy, sz);
      this.playerRotY = 0;
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = 0;

      this.npcs.forEach(npc => {
        if (npc.char && npc.char.group) npc.char.group.visible = false;
        if (npc.residentTowel && npc.residentTowel.group) npc.residentTowel.group.visible = false;
      });
      if (Array.isArray(this.world.treasureNodes)) {
        this.world.treasureNodes.forEach(tn => {
          if (tn && tn.group) tn.group.visible = false;
        });
      }
      if (this.world.droppedShellGroup) {
        this.world.droppedShellGroup.visible = false;
      }
      if (this.creaturesMgr && this.creaturesMgr.publicCreaturesGroup) {
        this.creaturesMgr.publicCreaturesGroup.visible = false;
      }
      if (this.world.iceberg && this.world.iceberg.group) {
        this.world.iceberg.group.visible = false;
      }
    } else {
      // 캐릭터 꾸미기 & 이름 정하기 완료 후 물멍섬 해변 산책 출발 지점으로 자연스럽게 입장!
      const startX = 0.0;
      const startZ = 6.2;
      const startY = this.world.getGroundHeight(startX, startZ);
      this.playerPos.set(startX, startY, startZ);
      this.playerRotY = Math.PI;
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;

      if (this.activeSpace === 'public') {
        this.npcs.forEach(npc => {
          if (npc.char && npc.char.group) npc.char.group.visible = true;
          if (npc.residentTowel && npc.residentTowel.group) npc.residentTowel.group.visible = true;
        });
        if (Array.isArray(this.world.treasureNodes)) {
          this.world.treasureNodes.forEach(tn => {
            if (tn && tn.group) tn.group.visible = Boolean(tn.active);
          });
        }
        if (this.world.droppedShellGroup) {
          this.world.droppedShellGroup.visible = true;
        }
        if (this.creaturesMgr && this.creaturesMgr.publicCreaturesGroup) {
          this.creaturesMgr.publicCreaturesGroup.visible = true;
        }
        if (this.world.iceberg && this.world.iceberg.group) {
          this.world.iceberg.group.visible = true;
        }
      }
    }
    if (this.renderer && this.renderer.shadowMap) {
      this.renderer.shadowMap.needsUpdate = true;
      this._shadowClearedOutward = false;
    }
  }

  _focusCameraForWardrobe(open) {
    const THREE = window.THREE;
    if (open) {
      this._standUpFromHotSpring();
      if (this.isLyingOnTowel) {
        this.toggleBeachTowelRest(true, true);
      }
      this.controls.turntableMode = true;
      this.wardrobePreviewRotY = 0;
      this.player.group.rotation.y = 0;

      if (this._isMobileLayout()) {
        const mobDist = 4.42;
        const mobCamY = 0.86;
        const mobLookY = -0.62;
        const camPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + mobCamY, this.playerPos.z + mobDist);
        const lookAtPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + mobLookY, this.playerPos.z);
        this.camera.position.copy(camPos);
        this.camera.lookAt(lookAtPos);
      } else {
        const shiftRight = 0.74;
        const camPos = new THREE.Vector3(this.playerPos.x + shiftRight, this.playerPos.y + 0.92, this.playerPos.z + 3.58);
        const lookAtPos = new THREE.Vector3(this.playerPos.x + shiftRight, this.playerPos.y + 0.74, this.playerPos.z);
        this.camera.position.copy(camPos);
        this.camera.lookAt(lookAtPos);
      }
    } else {
      this.controls.turntableMode = false;
      this.playerRotY = this.isFirstStart ? Math.PI : this.wardrobePreviewRotY;
      this.player.group.rotation.y = this.playerRotY;
      const dist = this._isMobileLayout() ? 8.6 : 7.6;
      const targetOffsetY = this.waterState === 'land' ? 1.05 : 0.82;
      const targetPhi = this.waterState === 'land' ? 1.35 : 1.18;
      this.controls.target.set(this.playerPos.x, this.playerPos.y + targetOffsetY, this.playerPos.z);
      this.controls.setOrbitState(0, targetPhi, dist, true);
      this.controls.update(0.016);
    }
  }

  _syncSwimStyleTabs() {
    const cur = SWIM_STYLES[this.swimStyleIndex];
    const curId = cur ? cur.id : 'breaststroke';
    document.querySelectorAll('.stroke-tab-btn[data-swim-style]').forEach(tab => {
      tab.classList.toggle('active', tab.getAttribute('data-swim-style') === curId);
    });
    const btn = document.getElementById('swim-style-btn');
    if (btn && cur) btn.textContent = cur.label;
  }

  setSwimStyleById(styleId, silent = false) {
    const idx = SWIM_STYLES.findIndex(s => s.id === styleId);
    if (idx < 0) return;
    this.swimStyleIndex = idx;
    const style = SWIM_STYLES[idx];

    if (!silent && this.isPlayerResting && !this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    if (!silent && this.focusTimer && this.focusTimer.active) {
      this.focusTimer.poseActive = (style.id === 'backfloat');
      if (this.player) this.player.setOtterFloat(this.focusTimer.poseActive);
    }

    if (this.player) {
      this.player.setSwimStyle(style.id, !silent);
    }
    this._syncSwimStyleTabs();
    this._saveUserProfile();

    if (!silent) {
      this.sound.ensureReady();
      this.sound.playPop();
      if (this.waterState !== 'land' && this.playerPos && this.world) {
        const fx = this.playerPos.x + Math.sin(this.playerRotY) * 1.1;
        const fz = this.playerPos.z + Math.cos(this.playerRotY) * 1.1;
        if (this.world.getGroundHeight(fx, fz) < -0.58 && Math.hypot(this.playerVelX, this.playerVelZ) < 0.72) {
          const impulse = style.id === 'backfloat' ? 0.45 : 0.88;
          this.playerVelX = Math.sin(this.playerRotY) * impulse;
          this.playerVelZ = Math.cos(this.playerRotY) * impulse;
        }
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnHeartBubbles(this.playerPos, 3, false);
        }
      }
    }
  }

  cycleSwimStyle() {
    const nextIdx = (this.swimStyleIndex + 1) % SWIM_STYLES.length;
    this.setSwimStyleById(SWIM_STYLES[nextIdx].id, false);
  }

  // 기기 시간대와 무관하게 실제 한국 표준시(UTC+9)를 기준으로 낮·노을·밤 자동 판별!
  _getKoreaTimeMoodInfo() {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    const hours = kst.getUTCHours();
    const mins = kst.getUTCMinutes();
    const totalMins = hours * 60 + mins;

    let moodId = 'moonlight';
    if (totalMins >= 7 * 60 && totalMins < 17 * 60 + 20) {
      // 오전 07:00 ~ 오후 17:19 -> 맑은 윤슬낮
      moodId = 'day';
    } else if (
      (totalMins >= 5 * 60 + 30 && totalMins < 7 * 60) ||
      (totalMins >= 17 * 60 + 20 && totalMins < 19 * 60 + 20)
    ) {
      // 새벽 여명(05:30~06:59) 및 저녁 노을(17:20~19:19) -> 따스한 노을빛
      moodId = 'sunset';
    } else {
      // 밤 19:20 ~ 새벽 05:29 -> 고요한 달빛밤
      moodId = 'moonlight';
    }

    const index = Math.max(0, OCEAN_MOODS.findIndex(m => m.id === moodId));
    const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    return { hours, mins, timeStr, moodId, index };
  }

  _applyMoodState(index, instant = false, kstInfo = null) {
    this.moodIndex = ((index % OCEAN_MOODS.length) + OCEAN_MOODS.length) % OCEAN_MOODS.length;
    const mood = OCEAN_MOODS[this.moodIndex];

    this.skyColor.set(mood.sky);
    this.underwaterColor.set(mood.under);
    this.targetHemiSky.set(mood.hemiSky);
    this.targetHemiGround.set(mood.hemiGround);
    this.targetDirCol.set(mood.dirCol);
    this.renderer.toneMappingExposure = mood.exposure;

    if (this.world && typeof this.world.setMoodId === 'function') {
      this.world.setMoodId(mood.id);
    }

    if (instant) {
      const viewUw = this._isViewUnderwater();
      const targetBg = viewUw ? this.underwaterColor : this.skyColor;
      this.currentBgColor.copy(targetBg);
      this.scene.background = this.currentBgColor;
      if (this.scene.fog && this.scene.fog.color) {
        this.scene.fog.color.copy(this.currentBgColor);
      }
      if (this.world && typeof this.world.syncUnderwaterBoundaryColor === 'function') {
        this.world.syncUnderwaterBoundaryColor(this.currentBgColor, viewUw);
      }
      if (this.ambientLight) {
        this.ambientLight.intensity = viewUw ? (mood.ambInt - 0.045) : (mood.ambInt + 0.035);
      }
      if (this.hemiLight) {
        if (viewUw && mood.underHemiSky) {
          this.hemiLight.color.set(mood.underHemiSky);
        } else {
          this.hemiLight.color.copy(this.targetHemiSky);
        }
        if (viewUw && mood.underHemiGround) {
          this.hemiLight.groundColor.set(mood.underHemiGround);
        } else {
          this.hemiLight.groundColor.copy(this.targetHemiGround);
        }
        this.hemiLight.intensity = viewUw ? (mood.hemiInt * 0.76) : mood.hemiInt;
      }
      if (this.dirLight) {
        this.dirLight.color.copy(this.targetDirCol);
        this.dirLight.intensity = viewUw ? (mood.dirInt + 0.16) : mood.dirInt;
      }
    }

    const overlay = document.getElementById('underwater-overlay');
    if (overlay) {
      overlay.classList.remove('mood-sunset', 'mood-moonlight');
      if (mood.id === 'sunset') overlay.classList.add('mood-sunset');
      if (mood.id === 'moonlight') overlay.classList.add('mood-moonlight');
    }
    const crossingVeil = document.getElementById('water-crossing-veil');
    if (crossingVeil) {
      crossingVeil.classList.remove('mood-sunset', 'mood-moonlight');
      if (mood.id === 'sunset') crossingVeil.classList.add('mood-sunset');
      if (mood.id === 'moonlight') crossingVeil.classList.add('mood-moonlight');
    }

    const info = kstInfo || this._getKoreaTimeMoodInfo();
    const labelText = this.autoKoreaTimeMood ? `${mood.label} · ${info.timeStr}` : mood.label;
    const iconEl = document.getElementById('mood-icon');
    const labelEl = document.getElementById('mood-label');
    const chillBtn = document.getElementById('chill-mood-btn');
    if (iconEl) iconEl.textContent = mood.icon;
    if (labelEl) labelEl.textContent = labelText;
    if (chillBtn) chillBtn.textContent = mood.label;
  }

  _syncKoreaTimeMood(instant = false) {
    if (!this.autoKoreaTimeMood) return;
    const info = this._getKoreaTimeMoodInfo();
    const prevIdx = this.moodIndex;
    this._applyMoodState(info.index, instant, info);
    if (!instant && prevIdx !== info.index && !this.isWardrobeOpen) {
      const mood = OCEAN_MOODS[info.index];
      this.showToast(
        mood.icon,
        `한국 시간(${info.timeStr})에 맞춰 ${mood.label}이 찾아왔어요`,
        '실제 한국 시각의 흐름에 따라 낮·노을·밤 바다 빛깔이 자연스럽게 바뀝니다.'
      );
    }
  }

  cycleOceanMood() {
    if (!this.sound.ctx) {
      this.sound.init();
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      this._syncSoundButton();
    }
    this.sound.playSoftBubble(0.05);

    if (this.autoKoreaTimeMood) {
      this.autoKoreaTimeMood = false;
      this.manualMoodStepCount = 1;
      const nextIdx = (this.moodIndex + 1) % OCEAN_MOODS.length;
      this._applyMoodState(nextIdx, false);
      const mood = OCEAN_MOODS[this.moodIndex];
      const descMap = {
        day: '투명한 윤슬이 반짝이는 에메랄드빛 낮바다 미리보기예요.',
        sunset: '따스한 복숭아빛 노을이 내려앉은 노을 바다 미리보기예요.',
        moonlight: '은은한 달빛이 물결을 비추는 고요한 밤바다 미리보기예요.'
      };
      this.showToast(mood.icon, `${mood.label} 미리보기로 전환했어요`, descMap[mood.id]);
      return;
    }

    if (this.manualMoodStepCount < OCEAN_MOODS.length - 1) {
      this.manualMoodStepCount += 1;
      const nextIdx = (this.moodIndex + 1) % OCEAN_MOODS.length;
      this._applyMoodState(nextIdx, false);
      const mood = OCEAN_MOODS[this.moodIndex];
      this.showToast(mood.icon, `${mood.label} 미리보기로 전환했어요`, '한 번 더 누르면 실시간 한국 시간 자동 맞춤으로 돌아갑니다.');
      return;
    }

    this.autoKoreaTimeMood = true;
    this.manualMoodStepCount = 0;
    const info = this._getKoreaTimeMoodInfo();
    this._applyMoodState(info.index, false, info);
    const mood = OCEAN_MOODS[this.moodIndex];
    this.showToast('🕒', `한국 시간(${info.timeStr}) 자동 맞춤 켜짐!`, `현재 한국 시각 기준 ‘${mood.label}’ 바다가 실시간으로 이어집니다.`);
  }

  takeSnapshotPhoto() {
    if (!this.sound.ctx) {
      this.sound.init();
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      this._syncSoundButton();
    }
    this.sound.playPop();
    this.player.triggerWave(1.8);

    this.renderer.render(this.scene, this.camera);
    const glCanvas = this.renderer.domElement;

    const isPortrait = glCanvas.height >= glCanvas.width;
    const cardW = isPortrait ? 900 : 1160;
    const cardH = isPortrait ? 1140 : 900;
    const pad = 42;
    const bottomSpace = 148;
    const photoW = cardW - pad * 2;
    const photoH = cardH - pad - bottomSpace;

    const shared = window.Game.getShared2DCanvas(cardW, cardH);
    const outCanvas = shared ? shared.canvas : document.createElement('canvas');
    if (!shared) {
      outCanvas.width = cardW;
      outCanvas.height = cardH;
    }
    const ctx = shared ? shared.ctx : outCanvas.getContext('2d');

    const srcAspect = glCanvas.width / Math.max(1, glCanvas.height);
    const fullAspect = cardW / cardH;
    let sx = 0, sy = 0, sw = glCanvas.width, sh = glCanvas.height;
    if (srcAspect > fullAspect) {
      sw = glCanvas.height * fullAspect;
      sx = (glCanvas.width - sw) / 2;
    } else {
      sh = glCanvas.width / fullAspect;
      sy = (glCanvas.height - sh) / 2;
    }

    // 1) 바다 촬영 원본 이미지를 카드 전체 영역에 꽉 차게 그림
    ctx.clearRect(0, 0, cardW, cardH);
    ctx.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, cardW, cardH);

    // 2) 이미지 위에 반투명 50% 폴라로이드 프레임 오버레이 (중앙 사진 창은 100% 선명하게 유지)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cardW, cardH);
    if (ctx.roundRect) {
      ctx.roundRect(pad, pad, photoW, photoH, 22);
    } else {
      ctx.rect(pad, pad, photoW, photoH);
    }
    ctx.fillStyle = 'rgba(15, 24, 36, 0.50)';
    ctx.fill('evenodd');
    ctx.restore();

    // 프레임 외곽선 및 내부 창 테두리 라인
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, cardW - 32, cardH - 32);

    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(pad, pad, photoW, photoH, 22);
    } else {
      ctx.rect(pad, pad, photoW, photoH);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const mood = OCEAN_MOODS[this.moodIndex];
    const zoneText = document.getElementById('zone-name').textContent || '고운 모래섬 해변';
    const buddy = this.creaturesMgr.buddyCreature
      ? window.Game.FISH_CATALOG.find(f => f.id === this.creaturesMgr.buddyCreature.speciesId)
      : null;
    const buddyCaption = buddy ? ` · 단짝 ${buddy.name}` : '';
    const textY = cardH - bottomSpace + 58;

    ctx.save();
    ctx.shadowColor = 'rgba(8, 15, 26, 0.55)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;

    // 좌측: 'MULSEOM · 물섬' 타이틀 & 장소·시간대·단짝 정보
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MULSEOM · 물섬', pad + 6, textY);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.font = '500 21px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(`${zoneText} · ${mood.label}${buddyCaption}`, pad + 6, textY + 38);

    // 우측: 유저 이름 & 그 바로 아래 오늘의 바다 기록(날짜 · 머문 시간 · 남긴 조개) 배치
    const kst = this._getKstDateInfo();
    const stayMins = Math.floor(((this.todaySeaStats && this.todaySeaStats.staySec) || 0) / 60);
    const shellsCount = Math.max(0, Math.floor((this.todaySeaStats && this.todaySeaStats.shellsLeft) || 0));

    const nameStr = (this.player && this.player.config && this.player.config.name) || '윤슬다이버';
    const nameRightX = cardW - pad - 6;
    const nameBaseY = textY - 4;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 26px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    const nameWidth = ctx.measureText(nameStr).width;
    ctx.fillText(nameStr, nameRightX, nameBaseY);

    // 닉네임 왼쪽에 동그라미 '나' 배지 표시
    const badgeR = 13.5;
    const badgeCx = nameRightX - nameWidth - 8 - badgeR;
    const badgeCy = nameBaseY - 9.5;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1.5;
    const badgeGrad = ctx.createLinearGradient(badgeCx - badgeR, badgeCy - badgeR, badgeCx + badgeR, badgeCy + badgeR);
    badgeGrad.addColorStop(0, '#a5f3fc');
    badgeGrad.addColorStop(1, '#72efdd');
    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#072638';
    ctx.font = '800 15px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('나', badgeCx, badgeCy + 0.5);
    ctx.restore();

    ctx.fillStyle = '#99f6e4';
    ctx.font = '600 18px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(`🌊 오늘의 바다 · ${kst.label}`, cardW - pad - 6, textY + 26);

    ctx.fillStyle = 'rgba(235, 248, 255, 0.92)';
    ctx.font = '500 18px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(`머문 시간 ${stayMins}분 · 남긴 조개 ${shellsCount}개`, cardW - pad - 6, textY + 50);
    ctx.restore();

    const dataUrl = outCanvas.toDataURL('image/png');
    this.lastPhotoDataUrl = dataUrl;
    this.lastCapturedMediaType = 'photo';

    const titleEl = document.getElementById('photo-modal-title');
    const descEl = document.getElementById('photo-modal-desc');
    if (titleEl) titleEl.textContent = 'MULSEOM · 물섬 추억 사진';
    if (descEl) descEl.textContent = '사진을 저장하거나 친구들에게 공유해보세요';

    const vidEl = document.getElementById('photo-preview-video');
    if (vidEl) {
      try { vidEl.pause(); } catch (e) {}
      vidEl.classList.add('hidden');
    }
    const imgEl = document.getElementById('photo-preview-img');
    if (imgEl) {
      imgEl.src = dataUrl;
      imgEl.classList.remove('hidden');
    }
    document.getElementById('photo-modal').classList.remove('hidden');

    outCanvas.toBlob(blob => {
      this.lastPhotoBlob = blob;
    }, 'image/png');
  }

  setCaptureMode(mode) {
    this.captureMode = mode === 'video' ? 'video' : 'photo';
    const svgPhoto = document.getElementById('snap-svg-photo');
    const svgVideo = document.getElementById('snap-svg-video');
    const choicePhoto = document.getElementById('capture-choice-photo');
    const choiceVideo = document.getElementById('capture-choice-video');
    if (svgPhoto && svgVideo) {
      svgPhoto.classList.toggle('hidden', this.captureMode === 'video');
      svgVideo.classList.toggle('hidden', this.captureMode !== 'video');
    }
    if (choicePhoto) choicePhoto.classList.toggle('active', this.captureMode === 'photo');
    if (choiceVideo) choiceVideo.classList.toggle('active', this.captureMode === 'video');
  }

  toggleVideoRecording() {
    if (this.isRecordingVideo) {
      this.stopVideoRecording();
    } else {
      this.startVideoRecording();
    }
  }

  startVideoRecording() {
    if (this.isRecordingVideo) return;
    if (!this.sound.ctx) {
      this.sound.init();
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      this._syncSoundButton();
    }
    this.sound.playPop();

    const glCanvas = this.renderer && this.renderer.domElement;
    const captureFn = glCanvas && (glCanvas.captureStream || glCanvas.mozCaptureStream || glCanvas.webkitCaptureStream);
    if (!captureFn || typeof window.MediaRecorder === 'undefined') {
      this.showToast('📷', '이 브라우저에서는 영상 녹화를 지원하지 않아요', '대신 기념사진을 촬영해 드릴게요!');
      this.takeSnapshotPhoto();
      return;
    }

    // 3D 화면 + 사진 프레임과 같은 투명 텍스트 오버레이를 합성하는 영상 전용 캔버스
    const maxSide = 1280;
    const srcW = Math.max(2, glCanvas.width);
    const srcH = Math.max(2, glCanvas.height);
    const fit = Math.min(1, maxSide / Math.max(srcW, srcH));
    const compCanvas = document.createElement('canvas');
    compCanvas.width = Math.round(srcW * fit / 2) * 2;
    compCanvas.height = Math.round(srcH * fit / 2) * 2;
    this._videoComposite = { canvas: compCanvas, ctx: compCanvas.getContext('2d'), src: glCanvas };
    this._videoOverlayInfo = this._buildVideoOverlayInfo();
    this._drawVideoCompositeFrame();

    const compCaptureFn = compCanvas.captureStream || compCanvas.mozCaptureStream || compCanvas.webkitCaptureStream;
    let canvasStream = null;
    try {
      canvasStream = compCaptureFn ? compCaptureFn.call(compCanvas, 30) : captureFn.call(glCanvas, 30);
    } catch (e) {
      this._videoComposite = null;
      this.showToast('📷', '영상 스트림을 시작할 수 없어요', '기념사진 촬영을 이용해 주세요.');
      return;
    }

    const combinedTracks = [...canvasStream.getVideoTracks()];
    this._videoAudioTapGain = null;
    this._videoAudioStreamDest = null;
    try {
      if (this.sound && this.sound.ctx && this.sound.masterGain && !this.sound.muted && typeof this.sound.ctx.createMediaStreamDestination === 'function') {
        const audioDest = this.sound.ctx.createMediaStreamDestination();
        const tapGain = this.sound.ctx.createGain();
        tapGain.gain.value = 1.0;
        this.sound.masterGain.connect(tapGain);
        tapGain.connect(audioDest);
        this._videoAudioTapGain = tapGain;
        this._videoAudioStreamDest = audioDest;
        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks && audioTracks.length > 0) {
          combinedTracks.push(audioTracks[0]);
        }
      }
    } catch (e) {}

    const recordStream = new MediaStream(combinedTracks);
    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    let chosenMime = '';
    for (let i = 0; i < mimeCandidates.length; i++) {
      try {
        if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(mimeCandidates[i])) {
          chosenMime = mimeCandidates[i];
          break;
        }
      } catch (e) {}
    }

    let recorder = null;
    try {
      const opts = chosenMime ? { mimeType: chosenMime, videoBitsPerSecond: 4500000 } : { videoBitsPerSecond: 4500000 };
      recorder = new MediaRecorder(recordStream, opts);
    } catch (e) {
      try {
        recorder = new MediaRecorder( canvasStream );
      } catch (e2) {
        this._videoComposite = null;
        if (this._videoAudioTapGain) { try { this._videoAudioTapGain.disconnect(); } catch (e3) {} this._videoAudioTapGain = null; }
        this.showToast('📷', '영상 녹화를 시작할 수 없어요', '기념사진 촬영을 이용해 주세요.');
        return;
      }
    }

    this._videoChunks = [];
    this._videoMimeType = (recorder && recorder.mimeType) || chosenMime || 'video/mp4';
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this._videoChunks.push(ev.data);
      }
    };
    recorder.onstop = () => {
      this._finalizeVideoRecording();
    };

    try {
      recorder.start(250);
    } catch (e) {
      this._videoComposite = null;
        if (this._videoAudioTapGain) { try { this._videoAudioTapGain.disconnect(); } catch (e3) {} this._videoAudioTapGain = null; }
        this.showToast('📷', '영상 녹화를 시작할 수 없어요', '기념사진 촬영을 이용해 주세요.');
      return;
    }

    this._mediaRecorder = recorder;
    this.isRecordingVideo = true;
    this._videoStartMs = performance.now();
    this._syncVideoRecordingUI();

    if (this._videoTimerInterval) clearInterval(this._videoTimerInterval);
    this._videoTimerInterval = setInterval(() => {
      if (!this.isRecordingVideo) return;
      const elapsedSec = Math.floor((performance.now() - this._videoStartMs) / 1000);
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const ss = String(elapsedSec % 60).padStart(2, '0');
      const timerEl = document.getElementById('video-rec-timer');
      if (timerEl) timerEl.textContent = `${mm}:${ss}`;
      if (elapsedSec >= 30) {
        this.stopVideoRecording();
      }
    }, 250);

    this.showToast('🎬', '바다 영상 촬영을 시작했어요', '최대 30초까지 녹화되며 [촬영 완료]를 누르면 저장돼요.');
  }

  _buildVideoOverlayInfo() {
    const mood = OCEAN_MOODS[this.moodIndex] || { label: '' };
    const zoneEl = document.getElementById('zone-name');
    const zoneText = (zoneEl && zoneEl.textContent) || '고운 모래섬 해변';
    const kst = this._getKstDateInfo();
    return {
      title: 'MULSEOM · 물섬',
      sub: `${zoneText}${mood.label ? ' · ' + mood.label : ''}`,
      name: (this.player && this.player.config && this.player.config.name) || '',
      date: `🌊 오늘의 바다 · ${kst.label}`
    };
  }

  // 매 프레임 렌더 직후 호출: WebGL 화면을 복사하고 상단에 배경 없는 투명 텍스트를 얹음
  _drawVideoCompositeFrame() {
    const comp = this._videoComposite;
    if (!comp || !comp.ctx) return;
    const ctx = comp.ctx;
    const w = comp.canvas.width;
    const h = comp.canvas.height;
    try {
      ctx.drawImage(comp.src, 0, 0, w, h);
    } catch (e) {
      return;
    }
    const info = this._videoOverlayInfo || this._buildVideoOverlayInfo();
    const k = Math.max(0.55, Math.min(w, h) / 900);
    const padX = Math.round(30 * k);
    const topY = Math.round(52 * k);
    const fontFam = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';

    ctx.save();
    ctx.shadowColor = 'rgba(8, 15, 26, 0.60)';
    ctx.shadowBlur = Math.round(8 * k);
    ctx.shadowOffsetY = Math.round(2 * k);
    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(32 * k)}px ${fontFam}`;
    ctx.fillText(info.title, padX, topY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = `500 ${Math.round(20 * k)}px ${fontFam}`;
    ctx.fillText(info.sub, padX, topY + Math.round(32 * k));

    const nameStr = info.name || '윤슬다이버';
    const nameRightX = w - padX;
    const nameBaseY = topY - Math.round(2 * k);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 ${Math.round(26 * k)}px ${fontFam}`;
    const nameWidth = ctx.measureText(nameStr).width;
    ctx.fillText(nameStr, nameRightX, nameBaseY);

    // 닉네임 왼쪽에 동그라미 '나' 배지 표시
    const badgeR = Math.max(8, 13.5 * k);
    const badgeCx = nameRightX - nameWidth - 8 * k - badgeR;
    const badgeCy = nameBaseY - 9.5 * k;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = Math.round(4 * k);
    ctx.shadowOffsetY = Math.round(1.5 * k);
    const badgeGrad = ctx.createLinearGradient(badgeCx - badgeR, badgeCy - badgeR, badgeCx + badgeR, badgeCy + badgeR);
    badgeGrad.addColorStop(0, '#a5f3fc');
    badgeGrad.addColorStop(1, '#72efdd');
    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#072638';
    ctx.font = `800 ${Math.max(10, Math.round(15 * k))}px ${fontFam}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('나', badgeCx, badgeCy + 0.5 * k);
    ctx.restore();

    ctx.fillStyle = '#99f6e4';
    ctx.font = `600 ${Math.round(18 * k)}px ${fontFam}`;
    ctx.fillText(info.date, w - padX, topY + Math.round(28 * k));
    ctx.restore();
  }

  stopVideoRecording() {
    if (!this.isRecordingVideo) return;
    this.isRecordingVideo = false;
    this._videoComposite = null;
    if (this._videoTimerInterval) {
      clearInterval(this._videoTimerInterval);
      this._videoTimerInterval = null;
    }
    if (this._videoAudioTapGain) {
      try { this._videoAudioTapGain.disconnect(); } catch (e) {}
      this._videoAudioTapGain = null;
    }
    this._videoAudioStreamDest = null;
    this._syncVideoRecordingUI();

    if (this._mediaRecorder && this._mediaRecorder.state !== 'inactive') {
      try {
        this._mediaRecorder.stop();
      } catch (e) {
        this._finalizeVideoRecording();
      }
    } else {
      this._finalizeVideoRecording();
    }
  }

  _syncVideoRecordingUI() {
    const recBanner = document.getElementById('video-rec-banner');
    const snapBtn = document.getElementById('snap-btn');
    const snapLabel = document.getElementById('snap-btn-label');
    const chillVideoBtn = document.getElementById('chill-video-btn');
    const timerEl = document.getElementById('video-rec-timer');

    if (recBanner) recBanner.classList.toggle('hidden', !this.isRecordingVideo);
    if (this.isRecordingVideo && timerEl) timerEl.textContent = '00:00';
    if (snapBtn) snapBtn.classList.toggle('recording', Boolean(this.isRecordingVideo));
    if (snapLabel) snapLabel.textContent = this.isRecordingVideo ? '완료' : '촬영';
    if (chillVideoBtn) {
      chillVideoBtn.classList.toggle('recording', Boolean(this.isRecordingVideo));
      chillVideoBtn.textContent = this.isRecordingVideo ? '⏹ 완료' : '🎬 영상';
    }
  }

  _finalizeVideoRecording() {
    this.sound.playPop();
    if (!this._videoChunks || this._videoChunks.length === 0) return;

    const mime = this._videoMimeType || 'video/mp4';
    const isMp4 = mime.indexOf('mp4') !== -1;
    const blob = new Blob(this._videoChunks, { type: isMp4 ? 'video/mp4' : 'video/webm' });
    this._videoChunks = [];
    this.lastVideoBlob = blob;
    this.lastVideoExt = isMp4 ? 'mp4' : 'webm';
    this.lastVideoMime = isMp4 ? 'video/mp4' : 'video/webm';

    if (this.lastVideoUrl) {
      try { URL.revokeObjectURL(this.lastVideoUrl); } catch (e) {}
    }
    this.lastVideoUrl = URL.createObjectURL(blob);
    this.lastCapturedMediaType = 'video';

    const titleEl = document.getElementById('photo-modal-title');
    const descEl = document.getElementById('photo-modal-desc');
    if (titleEl) titleEl.textContent = 'MULSEOM · 물섬 추억 영상';
    if (descEl) descEl.textContent = '영상을 저장하거나 친구들에게 공유해보세요';

    const imgEl = document.getElementById('photo-preview-img');
    if (imgEl) imgEl.classList.add('hidden');

    const vidEl = document.getElementById('photo-preview-video');
    if (vidEl) {
      vidEl.src = this.lastVideoUrl;
      vidEl.classList.remove('hidden');
      try {
        const p = vidEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    }

    document.getElementById('photo-modal').classList.remove('hidden');
  }

  async shareOrDownloadPhoto() {
    if (this.lastCapturedMediaType === 'video' && this.lastVideoBlob && this.lastVideoUrl) {
      const ext = this.lastVideoExt || 'mp4';
      const mime = this.lastVideoMime || 'video/mp4';
      const fileName = `MULSEOM_물섬_${this.player.config.name}.${ext}`;

      if (navigator.canShare && navigator.share) {
        try {
          const file = new File([this.lastVideoBlob], fileName, { type: mime });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: 'MULSEOM · 물섬',
              text: `${this.player.config.name}의 바닷속 물멍 영상 🫧`,
              files: [file]
            });
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      const link = document.createElement('a');
      link.href = this.lastVideoUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      this.showToast('📥', '추억 영상을 저장했어요!', '갤러리나 다운로드 폴더에서 확인해보세요.');
      return;
    }

    if (!this.lastPhotoDataUrl) return;
    const fileName = `MULSEOM_물섬_${this.player.config.name}.png`;

    if (this.lastPhotoBlob && navigator.canShare && navigator.share) {
      try {
        const file = new File([this.lastPhotoBlob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'MULSEOM · 물섬',
            text: `${this.player.config.name}의 바닷속 물멍 추억 한 장 🫧`,
            files: [file]
          });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const link = document.createElement('a');
    link.href = this.lastPhotoDataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.showToast('📥', '기념사진을 저장했어요!', '갤러리나 다운로드 폴더에서 확인해보세요.');
  }

  // 가상 조이스틱 비활성화: 화면 어느 곳에서나 클릭 이동 & 드래그 다각도 카메라 감상이 방해 없이 작동하도록 일원화
  _setupMobileJoystick() {
    const zone = document.getElementById('joystick-zone');
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (zone) zone.classList.add('hidden');
    if (base) base.classList.remove('active');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    this.joyVec.x = 0;
    this.joyVec.y = 0;
  }

  _spawnPairBubbleRingBetween(posA, posB) {
    const THREE = window.THREE;
    const diff = new THREE.Vector3().subVectors(posB, posA);
    const dist = diff.length();
    let ringPos;
    if (dist < 7.0) {
      ringPos = new THREE.Vector3().addVectors(posA, posB).multiplyScalar(0.5);
    } else {
      diff.normalize();
      ringPos = posA.clone().addScaledVector(diff, 2.2);
    }
    this.creaturesMgr.spawnBubbleRing(ringPos, true);
  }

  _setupSoundMixerUI() {
    const modal = document.getElementById('sound-mixer-modal');
    const powerBtn = document.getElementById('sound-power-btn');
    const presetWrap = document.getElementById('mixer-presets');
    const sliders = modal.querySelectorAll('.sound-slider');
    const inlineCtrl = document.getElementById('spot-theme-inline-ctrl');
    const inlineSlider = document.getElementById('spot-theme-inline-slider');
    const inlineVal = document.getElementById('spot-theme-inline-val');

    const syncInlineSpotSlider = () => {
      const pct = Math.round((typeof this.sound.levels.spotTheme === 'number' ? this.sound.levels.spotTheme : 0.68) * 100);
      if (inlineSlider) inlineSlider.value = String(pct);
      if (inlineVal) inlineVal.textContent = `${pct}%`;
    };

    const syncMixerControls = () => {
      sliders.forEach(sl => {
        const ch = sl.getAttribute('data-channel');
        const rawLv = typeof this.sound.levels[ch] === 'number' ? this.sound.levels[ch] : (ch === 'spotTheme' ? 0.68 : 0);
        const pct = Math.round(rawLv * 100);
        sl.value = String(pct);
        const valEl = document.getElementById(`val-${ch}`);
        if (valEl) valEl.textContent = `${pct}%`;
      });
      syncInlineSpotSlider();

      presetWrap.querySelectorAll('.preset-chip').forEach(chip => {
        chip.classList.toggle('active', chip.getAttribute('data-preset') === this.sound.presetId);
      });

      if (this.sound.enabled) {
        powerBtn.textContent = '🔊 켜짐';
        powerBtn.classList.add('on');
      } else {
        powerBtn.textContent = '🔇 꺼짐';
        powerBtn.classList.remove('on');
      }
      this._syncSoundButton();
    };

    const openMixer = () => {
      if (!this.sound.ctx) {
        this.sound.init();
        this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      }
      syncMixerControls();
      modal.classList.remove('hidden');
      this.sound.playPop();
    };

    document.getElementById('sound-btn').addEventListener('click', openMixer);
    document.getElementById('chill-sound-btn').addEventListener('click', openMixer);

    powerBtn.addEventListener('click', () => {
      this.sound.toggle();
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      syncMixerControls();
    });

    presetWrap.querySelectorAll('.preset-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const presetId = chip.getAttribute('data-preset');
        this.sound.applyPreset(presetId);
        this._saveUserProfile();
        syncMixerControls();
      });
    });

    sliders.forEach(sl => {
      sl.addEventListener('input', () => {
        const ch = sl.getAttribute('data-channel');
        const pct = Number(sl.value) || 0;
        this.sound.setChannelLevel(ch, pct / 100, true);
        this._saveUserProfile();
        const valEl = document.getElementById(`val-${ch}`);
        if (valEl) valEl.textContent = `${pct}%`;
        if (ch === 'spotTheme') {
          syncInlineSpotSlider();
        } else {
          presetWrap.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
        }
        if (this.sound.enabled) {
          powerBtn.textContent = '🔊 켜짐';
          powerBtn.classList.add('on');
        }
        this._syncSoundButton();
      });
    });

    if (inlineCtrl) {
      ['pointerdown', 'pointermove', 'pointerup', 'click'].forEach(ev => {
        inlineCtrl.addEventListener(ev, e => e.stopPropagation());
      });
    }
    if (inlineSlider) {
      inlineSlider.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, Number(inlineSlider.value) || 0));
        this.sound.setChannelLevel('spotTheme', pct / 100, true);
        this._saveUserProfile();
        if (inlineVal) inlineVal.textContent = `${pct}%`;
        const modalSpotVal = document.getElementById('val-spotTheme');
        if (modalSpotVal) modalSpotVal.textContent = `${pct}%`;
        sliders.forEach(sl => {
          if (sl.getAttribute('data-channel') === 'spotTheme') sl.value = String(pct);
        });
        if (this.sound.enabled && powerBtn) {
          powerBtn.textContent = '🔊 켜짐';
          powerBtn.classList.add('on');
        }
        this._syncSoundButton();
      });
    }

    document.getElementById('close-mixer-btn').addEventListener('click', () => {
      this.sound.playPop();
      modal.classList.add('hidden');
    });

    modal.addEventListener('click', e => {
      if (e.target === modal) {
        modal.classList.add('hidden');
      }
    });
  }

  // 간편 소셜 로그인 시작 (카카오·구글·네이버) — 방문 중이던 기록은 신규 가입 시 그대로 이어받음
  startSocialLogin(provider) {
    const auth = this._cloudAuth();
    if (!auth) {
      this.sound.playPop();
      this.showToast('🫧', '간편 로그인은 준비 중이에요', '');
      return false;
    }
    if (!auth.providers || !auth.providers[provider]) {
      this.sound.playPop();
      this.showToast('🫧', '아직 준비 중인 로그인 방식이에요', '');
      return false;
    }
    let guestCarry = null;
    try {
      guestCarry = this._buildCurrentProfilePayload(!this.isFirstStart);
    } catch (e) {
      guestCarry = null;
    }
    this.sound.ensureReady();
    this.sound.playPop();
    return auth.startLogin(provider, guestCarry);
  }

  // 접속 시 서버가 판정한 오늘의 접속 선물(30) · 가입 환영 선물(30)을 지급하고 한 번에 알림
  _applyCloudBootGrant() {
    const auth = this._cloudAuth();
    if (!auth) return;
    if (auth.bootError) {
      const errText = auth.bootError;
      auth.bootError = '';
      setTimeout(() => this.showToast('🫧', errText, ''), 900);
    }
    if (!this.isLoggedInAccount() || !auth.grant) return;
    const daily = Math.max(0, Math.floor(Number(auth.grant.daily) || 0));
    const welcome = Math.max(0, Math.floor(Number(auth.grant.welcome) || 0));
    auth.grant = null;
    const total = daily + welcome;
    if (total <= 0) return;
    this.addTreasure('seaglass', total, true);
    const title = welcome > 0 && daily > 0
      ? `가입 환영 선물 +${welcome} · 오늘의 접속 선물 +${daily}`
      : (welcome > 0 ? `가입 환영 선물 · 바다유리 +${welcome}` : `오늘의 접속 선물 · 바다유리 +${daily}`);
    setTimeout(() => {
      if (!this.isLoggedInAccount()) return;
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
      this.showToast('💎', title, '');
    }, 1600);
  }

  logoutAccountToGuest() {
    if (this.isLoggedInAccount()) {
      this._saveUserProfile();
    }
    const auth = this._cloudAuth();
    if (auth) auth.logout();
    this.activeAccountKey = null;
    this.activeAccountInfo = null;
    this.linkedProvider = null;
    this.resetToGuestDefaults();
    this.sound.ensureReady();
    this.sound.playPop();
    this.showToast('🫧', '로그아웃했어요 · 방문자 모드', '');
  }

  async deleteAccountPermanently() {
    const auth = this._cloudAuth();
    if (!auth || !this.isLoggedInAccount()) return;
    const ok1 = window.confirm('정말 탈퇴할까요?\n\n코디·도감·친밀도·아지트·바다 보물 등 저장된 모든 기록이 즉시 영구 삭제되며 되돌릴 수 없어요.');
    if (!ok1) return;
    const ok2 = window.confirm('마지막 확인이에요. 탈퇴하면 같은 계정으로 다시 로그인해도 기록이 복구되지 않아요.\n탈퇴를 진행할까요?');
    if (!ok2) return;
    const done = await auth.deleteAccount();
    if (!done) {
      this.showToast('⚠️', '탈퇴 처리에 실패했어요', '네트워크 상태를 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    this.activeAccountKey = null;
    this.activeAccountInfo = null;
    this.linkedProvider = null;
    this.resetToGuestDefaults();
    if (typeof this._refreshAccountUI === 'function') {
      try { this._refreshAccountUI(); } catch (e) {}
    }
    this.sound.ensureReady();
    this.sound.playPop();
    this.showToast('🌊', '회원 탈퇴가 완료되었어요', '그동안 물섬과 함께해 주셔서 고마워요.');
  }

  _setupAccountAndPresenceUI() {
    // 1. 왼쪽 상단 실시간 접속 다이버 수 & 현재 채널 표시 (클릭 시 바다 채널 선택 모달 오픈)
    const onlineEl = document.getElementById('online-count-text');
    const todayEl = document.getElementById('today-count-text');
    const friendsTodayPill = document.getElementById('friends-today-pill');
    const presenceBtn = document.getElementById('presence-btn');
    const curChannelBadge = document.getElementById('current-channel-badge');
    const channelModal = document.getElementById('channel-modal');
    const closeChannelBtn = document.getElementById('close-channel-modal-btn');
    const refreshChannelBtn = document.getElementById('refresh-channel-list-btn');

    if (!Number.isFinite(this.todayVisitorCount) || this.todayVisitorCount < 1) {
      this.todayVisitorCount = 1;
    }
    const renderPresence = () => {
      const chInfo = (this.online && typeof this.online.getCurrentChannelInfo === 'function')
        ? this.online.getCurrentChannelInfo()
        : { num: 1, shortLabel: '채널 1', name: '채널 1 · 윤슬 해변' };
      if (curChannelBadge) {
        curChannelBadge.textContent = chInfo.shortLabel || `채널 ${chInfo.num || 1}`;
      }

      const isOnlineConfigured = Boolean(
        mulseomFeatureOn('realtimePresence') &&
        window.Game.REALTIME_CONFIG &&
        window.Game.REALTIME_CONFIG.wsUrl
      );

      if (!isOnlineConfigured) {
        if (presenceBtn) {
          presenceBtn.setAttribute('aria-label', `${chInfo.shortLabel} · 실시간 접속 1명 · 오늘 방문자 1명 (클릭하여 채널 선택)`);
          presenceBtn.setAttribute('title', `${chInfo.name} · 클릭하여 바다 채널 선택`);
        }
        if (onlineEl) onlineEl.textContent = '실시간 1명';
        if (todayEl) todayEl.textContent = '오늘 1명';
        if (friendsTodayPill) friendsTodayPill.textContent = '오늘 1명';
        return;
      }

      if (this.onlineStatus === 'connected') {
        const livePlayers = Math.max(1, Number(this.liveOnlineCount) || 1);
        const todayTotal = Math.max(livePlayers, Number(this.todayVisitorCount) || livePlayers);
        const liveStr = livePlayers.toLocaleString('ko-KR');
        const todayStr = todayTotal.toLocaleString('ko-KR');
        const summaryLabel = `${chInfo.name} · 실시간 ${liveStr}명 · 오늘 방문자 ${todayStr}명 (클릭하여 채널 변경)`;
        if (presenceBtn) {
          presenceBtn.setAttribute('aria-label', summaryLabel);
          presenceBtn.setAttribute('title', summaryLabel);
        }
        if (onlineEl) onlineEl.textContent = `실시간 ${liveStr}명`;
        if (todayEl) todayEl.textContent = `오늘 ${todayStr}명`;
        if (friendsTodayPill) friendsTodayPill.textContent = `오늘 ${todayStr}명`;
      } else {
        const hasToday = Number(this.todayVisitorCount) > 1;
        const todayLabel = hasToday
          ? `오늘 ${Number(this.todayVisitorCount).toLocaleString('ko-KR')}명`
          : '오늘 -명';
        if (presenceBtn) {
          presenceBtn.setAttribute('aria-label', '실시간 바다 서버에 연결하는 중이에요 (클릭하여 채널 선택)');
          presenceBtn.setAttribute('title', '실시간 바다 서버에 연결하는 중이에요 (클릭하여 채널 선택)');
        }
        if (onlineEl) onlineEl.textContent = '바다 연결 중…';
        if (todayEl) todayEl.textContent = todayLabel;
        if (friendsTodayPill) friendsTodayPill.textContent = todayLabel;
      }

      if (channelModal && !channelModal.classList.contains('hidden')) {
        this._renderChannelModalList(this._lastChannelsPayload);
      }
    };
    this._renderLivePresenceCounts = renderPresence;
    renderPresence();

    if (presenceBtn) {
      presenceBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.openChannelModal(false);
      });
    }
    if (closeChannelBtn) {
      closeChannelBtn.addEventListener('click', () => {
        this.closeChannelModal();
      });
    }
    if (refreshChannelBtn) {
      refreshChannelBtn.addEventListener('click', () => {
        if (this.sound) {
          this.sound.ensureReady();
          this.sound.playPop();
        }
        this.openChannelModal(true);
      });
    }
    if (channelModal) {
      channelModal.addEventListener('click', e => {
        if (e.target === channelModal) this.closeChannelModal();
      });
    }

    // 2. 좌측 상단 접속자 배지는 순수 인원 표시 전용으로 유지하고, 친구 명수·리스트는 ‘내 계정’ 모달 내부 별도 메뉴 탭으로 통합!
    const friendsModal = document.getElementById('friends-modal');
    const openFriendsRailBtn = document.getElementById('open-friends-rail-btn');
    const closeFriendsBtn = document.getElementById('close-friends-btn');
    const goLoginFromFriendsBtn = document.getElementById('friends-go-login-btn');
    const accountOpenFriendsBtn = document.getElementById('account-open-friends-btn');
    const accountTabBtnProfile = document.getElementById('account-tab-btn-profile');
    const accountTabBtnFriends = document.getElementById('account-tab-btn-friends');
    const accountTabBtnInfo = document.getElementById('account-tab-btn-info');

    if (openFriendsRailBtn) {
      openFriendsRailBtn.addEventListener('click', () => {
        this.openFriendsModal();
      });
    }
    if (closeFriendsBtn) {
      closeFriendsBtn.addEventListener('click', () => {
        this.closeFriendsModal();
      });
    }
    if (friendsModal) {
      friendsModal.addEventListener('click', e => {
        if (e.target === friendsModal) this.closeFriendsModal();
      });
    }

    // 3. 계정 만들기 · 로그인 & ‘내 바다 친구’ 2탭 메뉴 통합 모달 제어
    const modal = document.getElementById('account-modal');
    const accountOpenBtn = document.getElementById('account-open-btn');
    const wardrobeAccountBtn = document.getElementById('wardrobe-account-btn');
    const logoutBtn = document.getElementById('logout-btn');

    if (accountOpenBtn) {
      accountOpenBtn.addEventListener('click', () => {
        this.openAccountModal('profile', true);
      });
    }
    if (wardrobeAccountBtn) {
      wardrobeAccountBtn.addEventListener('click', () => {
        this.openAccountModal('profile', true);
      });
    }
    if (accountTabBtnProfile) {
      accountTabBtnProfile.addEventListener('click', () => {
        this.switchAccountModalTab('profile', true);
      });
    }
    if (accountTabBtnFriends) {
      accountTabBtnFriends.addEventListener('click', () => {
        this.switchAccountModalTab('friends', true);
      });
    }
    if (accountTabBtnInfo) {
      accountTabBtnInfo.addEventListener('click', () => {
        this.switchAccountModalTab('info', true);
      });
    }
    if (goLoginFromFriendsBtn) {
      goLoginFromFriendsBtn.addEventListener('click', () => {
        this.switchAccountModalTab('profile', true);
      });
    }
    if (accountOpenFriendsBtn) {
      accountOpenFriendsBtn.addEventListener('click', () => {
        this.switchAccountModalTab('friends', true);
      });
    }

    document.getElementById('close-account-btn').addEventListener('click', () => {
      modal.classList.add('hidden');
      this.sound.playPop();
    });

    modal.addEventListener('click', e => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    // 간편 소셜 로그인 버튼 (카카오·구글·네이버)
    // - 1차(Stage A): 운영계 서버에 아직 로그인 키가 등록되지 않았거나 socialLogin이 꺼져 있으면 로그인·탈퇴 영역 전체를 깔끔하게 숨김
    // - 2차(Stage B): 운영계 서버에 로그인 키가 등록되는 즉시 별도 재배포 없이 자동으로 로그인 버튼 활성화
    const auth = this._cloudAuth();
    const provReady = (auth && auth.providers) || {};
    const isProdEnv = Boolean(window.Game && window.Game.ENV === 'production');
    const anyProvReady = Boolean(provReady.kakao || provReady.google || provReady.naver);
    const socialEnabled = Boolean(auth && mulseomFeatureOn('socialLogin') && (!isProdEnv || anyProvReady));
    const socialTitle = modal.querySelector('.social-login-section .social-section-title');
    const authBoxEl = document.getElementById('account-auth-box');
    const friendsGoLoginBtn = document.getElementById('friends-go-login-btn');
    const authGuideNote = document.getElementById('auth-guide-note');
    if (!socialEnabled) {
      if (socialTitle) socialTitle.classList.add('hidden');
      if (authBoxEl) authBoxEl.classList.add('hidden');
      if (friendsGoLoginBtn) friendsGoLoginBtn.classList.add('hidden');
      if (authGuideNote) {
        authGuideNote.textContent = '현재 방문자 모드로 플레이 중이며, 새로고침하면 진행 기록이 초기화돼요.';
      }
    } else {
      if (socialTitle) socialTitle.classList.remove('hidden');
      if (friendsGoLoginBtn) friendsGoLoginBtn.classList.remove('hidden');
    }
    modal.querySelectorAll('.social-login-btn').forEach(btn => {
      const provider = btn.getAttribute('data-provider') || '';
      const labelSpan = btn.querySelector('span');
      if (labelSpan && !btn.getAttribute('data-base-label')) {
        btn.setAttribute('data-base-label', labelSpan.textContent.replace(/\s*\(준비 중\)\s*$/, '').trim());
      }
      btn.addEventListener('click', () => {
        if (btn.disabled || btn.classList.contains('is-disabled')) return;
        this.startSocialLogin(provider);
      });
    });
    this._syncSocialLoginButtonsUI();

    const deleteAccountBtn = document.getElementById('delete-account-btn');
    if (deleteAccountBtn) {
      deleteAccountBtn.addEventListener('click', () => {
        this.deleteAccountPermanently();
      });
    }
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        this.logoutAccountToGuest();
        this._refreshAccountUI();
      });
    }

    this._refreshAccountUI();
    this.switchAccountModalTab('profile', false);
  }

  openChannelModal(forceRefresh = false) {
    const modal = document.getElementById('channel-modal');
    if (!modal) return;
    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playPop();
    }
    modal.classList.remove('hidden');
    this._renderChannelModalList(this._lastChannelsPayload || null);
    if (this.online && typeof this.online.fetchChannels === 'function') {
      this.online.fetchChannels(Boolean(forceRefresh)).then(data => {
        this._lastChannelsPayload = data;
        if (!modal.classList.contains('hidden')) {
          this._renderChannelModalList(data);
        }
      });
    }
  }

  closeChannelModal() {
    const modal = document.getElementById('channel-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    if (this.sound) this.sound.playPop();
  }

  _renderChannelModalList(data) {
    const container = document.getElementById('channel-list-container');
    const subEl = document.getElementById('channel-modal-sub');
    if (!container) return;

    const curRoom = (this.online && this.online.room) || 'island-1';
    const curOnline = this.onlineStatus === 'connected' ? Math.max(1, Number(this.liveOnlineCount) || 1) : 1;
    const rawList = (data && Array.isArray(data.channels) && data.channels.length > 0)
      ? data.channels
      : (window.Game.CHANNEL_LIST || [
          { id: 'island-1', num: 1, name: '채널 1 · 윤슬 해변', shortLabel: '채널 1', desc: '윤슬이 반짝이는 따스한 기본 해변' },
          { id: 'island-2', num: 2, name: '채널 2 · 산호 여울', shortLabel: '채널 2', desc: '형형색색 산호와 물고기가 모이는 여울' },
          { id: 'island-3', num: 3, name: '채널 3 · 달빛 파도', shortLabel: '채널 3', desc: '잔잔한 파도 소리와 함께 쉬는 바다' },
          { id: 'island-4', num: 4, name: '채널 4 · 별모래 만', shortLabel: '채널 4', desc: '별모래와 무지개 자개가 빛나는 해변' },
          { id: 'island-5', num: 5, name: '채널 5 · 고요한 심해', shortLabel: '채널 5', desc: '조용히 혼자만의 물멍을 즐기는 바다' }
        ]);

    let totalPlayers = 0;
    const items = rawList.map(ch => {
      const isCur = ch.id === curRoom;
      const maxP = Number(ch.maxPlayers) || 50;
      const cnt = isCur ? Math.max(curOnline, Number(ch.onlineCount) || 0) : Math.max(0, Number(ch.onlineCount) || 0);
      totalPlayers += cnt;
      return {
        id: ch.id,
        num: ch.num || 1,
        name: ch.name || `채널 ${ch.num || 1}`,
        desc: ch.desc || '바다 채널',
        isCur,
        cnt,
        maxP
      };
    });

    if (subEl) {
      const curMeta = items.find(it => it.isCur) || items[0];
      subEl.textContent = `현재 ${curMeta ? curMeta.name : '채널 1'} 접속 중 · 전체 바다 ${totalPlayers}명`;
    }

    container.innerHTML = '';
    items.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'channel-row-btn' + (item.isCur ? ' is-current' : '');

      let statusLabel = '한적';
      let badgeCls = 'channel-count-badge';
      if (item.cnt >= item.maxP) {
        statusLabel = '만원';
        badgeCls += ' full';
      } else if (item.cnt >= 35) {
        statusLabel = '혼잡';
        badgeCls += ' busy';
      } else if (item.cnt >= 10) {
        statusLabel = '보통';
      } else if (item.cnt >= 1) {
        statusLabel = '원활';
      }

      const left = document.createElement('div');
      left.className = 'channel-row-left';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'channel-row-title-wrap';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'channel-row-name title-font';
      nameSpan.textContent = item.name;
      titleWrap.appendChild(nameSpan);
      if (item.isCur) {
        const curPill = document.createElement('span');
        curPill.className = 'channel-current-pill title-font';
        curPill.textContent = '접속 중';
        titleWrap.appendChild(curPill);
      }
      const descSpan = document.createElement('span');
      descSpan.className = 'channel-row-desc';
      descSpan.textContent = item.desc;
      left.appendChild(titleWrap);
      left.appendChild(descSpan);

      const right = document.createElement('div');
      right.className = 'channel-row-right';
      const countBadge = document.createElement('span');
      countBadge.className = `${badgeCls} title-font`;
      countBadge.textContent = `${item.cnt}명`;
      const subStat = document.createElement('span');
      subStat.className = 'channel-status-sub';
      subStat.textContent = `${statusLabel} (${item.cnt}/${item.maxP}명)`;
      right.appendChild(countBadge);
      right.appendChild(subStat);

      btn.appendChild(left);
      btn.appendChild(right);

      btn.addEventListener('click', () => {
        this.switchChannel(item.id, item.name);
      });
      container.appendChild(btn);
    });
  }

  switchChannel(channelId, channelName = '') {
    if (!this.online || typeof this.online.switchRoom !== 'function') {
      this.closeChannelModal();
      return;
    }
    if (this.online.room === channelId) {
      this.closeChannelModal();
      this.showToast('🌊', `이미 ${channelName || '해당 채널'}에 접속 중이에요`, '');
      return;
    }
    // 이전 채널의 원격 조개편지 정리 (새 채널 입장 시 해당 채널의 조개편지 수신)
    if (this.world && Array.isArray(this.world.droppedShells)) {
      const remoteShells = this.world.droppedShells.filter(s => s && s.isRemote && !s.isSeedVisitor);
      remoteShells.forEach(s => this.world.pickupShellItem(s));
    }
    const switched = this.online.switchRoom(channelId);
    this.closeChannelModal();
    if (switched) {
      if (typeof this._renderLivePresenceCounts === 'function') {
        this._renderLivePresenceCounts();
      }
      const label = channelName || (this.online.getCurrentChannelInfo && this.online.getCurrentChannelInfo().name) || channelId;
      this.showToast('🌊', `${label}(으)로 이동했어요`, '');
    }
  }

  openAccountModal(tab = 'profile', playSound = true) {
    const modal = document.getElementById('account-modal');
    if (!modal) return;
    const legacyFriendsModal = document.getElementById('friends-modal');
    if (legacyFriendsModal) legacyFriendsModal.classList.add('hidden');
    if (typeof this._renderLivePresenceCounts === 'function') {
      this._renderLivePresenceCounts();
    }
    this._refreshAccountUI();
    this.switchAccountModalTab(tab, false);
    modal.classList.remove('hidden');
    if (playSound && this.sound) this.sound.playPop();
  }

  switchAccountModalTab(tab = 'profile', playSound = false) {
    const targetTab = tab === 'friends' ? 'friends' : tab === 'info' ? 'info' : 'profile';
    this.activeAccountTab = targetTab;
    const btnProfile = document.getElementById('account-tab-btn-profile');
    const btnFriends = document.getElementById('account-tab-btn-friends');
    const btnInfo = document.getElementById('account-tab-btn-info');
    const paneProfile = document.getElementById('account-pane-profile');
    const paneFriends = document.getElementById('account-pane-friends');
    const paneInfo = document.getElementById('account-pane-info');
    const shortcutBtn = document.getElementById('account-open-friends-btn');
    const summaryBox = document.querySelector('#account-modal .my-profile-summary');

    if (btnProfile) {
      btnProfile.classList.toggle('active', targetTab === 'profile');
      btnProfile.setAttribute('aria-selected', targetTab === 'profile' ? 'true' : 'false');
    }
    if (btnFriends) {
      btnFriends.classList.toggle('active', targetTab === 'friends');
      btnFriends.setAttribute('aria-selected', targetTab === 'friends' ? 'true' : 'false');
    }
    if (btnInfo) {
      btnInfo.classList.toggle('active', targetTab === 'info');
      btnInfo.setAttribute('aria-selected', targetTab === 'info' ? 'true' : 'false');
    }
    if (paneProfile) {
      paneProfile.classList.toggle('hidden', targetTab !== 'profile');
    }
    if (paneFriends) {
      paneFriends.classList.toggle('hidden', targetTab !== 'friends');
    }
    if (paneInfo) {
      paneInfo.classList.toggle('hidden', targetTab !== 'info');
    }
    if (summaryBox) {
      summaryBox.classList.toggle('hidden', targetTab === 'info');
    }
    if (shortcutBtn) {
      shortcutBtn.classList.toggle('hidden', targetTab !== 'profile');
    }

    if (targetTab === 'friends') {
      this._renderPendingFriendRequestsUI();
      this._renderFriendsListUI();
    }
    this._syncFriendsBadgesUI();
    if (playSound && this.sound) this.sound.playPop();
  }

  _buildFallbackAvatarSvgDataUrl(cfg = {}) {
    const presets = (window.Game && window.Game.CHARACTER_PRESETS) || {};
    const skinObj = (presets.skinColors || []).find(s => s.id === cfg.skin) || { hex: '#edd8c9' };
    const hairObj = (presets.hairColors || []).find(h => h.id === cfg.hairColor) || { hex: '#634132' };
    const skin = skinObj.hex || '#edd8c9';
    const hair = hairObj.hex || '#634132';
    const outfitPalette = {
      marine: '#4da7e0',
      rashguard: '#2f5280',
      sharkhood: '#6bb6e6',
      overalls: '#ebc044',
      diver: '#324966',
      aloha: '#5fc4db',
      sailor: '#3562b5',
      melon: '#7cdeaa',
      cherry: '#f0758e',
      jellysuit: '#b99ee8',
      pearlresort: '#cbe5f4',
      auroradress: '#87e4ee'
    };
    const topHex = outfitPalette[cfg.outfit] || '#55b5db';
    const hairSideMarkup = cfg.hairStyle === 'twintail'
      ? `<circle cx="30" cy="70" r="14" fill="${hair}"/><circle cx="130" cy="70" r="14" fill="${hair}"/>`
      : cfg.hairStyle === 'dango' || cfg.hairStyle === 'ponytail'
      ? `<circle cx="80" cy="24" r="13" fill="${hair}"/>`
      : '';
    const hatMarkup = cfg.headgear === 'strawhat'
      ? `<ellipse cx="80" cy="34" rx="54" ry="11" fill="#e2c489"/><path d="M46 34 Q80 12 114 34 Z" fill="#e8cd96"/>`
      : cfg.headgear === 'crown'
      ? `<polygon points="58,34 65,18 80,27 95,18 102,34" fill="#eed382"/>`
      : cfg.headgear === 'ribbon'
      ? `<circle cx="52" cy="36" r="8" fill="#f08ea2"/><circle cx="64" cy="33" r="8" fill="#f08ea2"/>`
      : cfg.headgear && cfg.headgear !== 'none'
      ? `<circle cx="106" cy="35" r="7" fill="#82dfe9"/>`
      : '';
    const eyeSparkle = cfg.eyeStyle === 'starry'
      ? `<circle cx="65" cy="79" r="2.1" fill="#96e2f2"/><circle cx="101" cy="79" r="2.1" fill="#96e2f2"/>`
      : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-cfg="${encodeURIComponent(`${cfg.hairStyle || ''}-${cfg.outfit || ''}-${cfg.headgear || ''}-${cfg.eyeStyle || ''}-${cfg.floatie || ''}`)}" viewBox="0 0 160 160">` +
      `<defs><linearGradient id="avbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#68b7dc"/><stop offset="56%" stop-color="#8ecde8"/><stop offset="100%" stop-color="#d5c6b2"/></linearGradient></defs>` +
      `<rect width="160" height="160" fill="url(#avbg)"/>` +
      `<circle cx="128" cy="30" r="16" fill="#fffaf0" opacity="0.16"/>` +
      `<path d="M36 160 Q42 116 80 116 Q118 116 124 160 Z" fill="${topHex}"/>` +
      `<rect x="69" y="102" width="22" height="18" rx="9" fill="${skin}"/>` +
      hairSideMarkup +
      `<ellipse cx="80" cy="70" rx="44" ry="42" fill="${hair}"/>` +
      `<circle cx="40" cy="78" r="9" fill="${skin}"/><circle cx="120" cy="78" r="9" fill="${skin}"/>` +
      `<rect x="40" y="42" width="80" height="63" rx="31.5" fill="${skin}"/>` +
      `<path d="M38 66 Q42 32 80 31 Q118 32 122 66 Q108 46 80 45 Q52 46 38 66 Z" fill="${hair}"/>` +
      hatMarkup +
      `<ellipse cx="62" cy="76" rx="9.5" ry="9" fill="#291b18"/><ellipse cx="98" cy="76" rx="9.5" ry="9" fill="#291b18"/>` +
      `<circle cx="59" cy="73" r="3.0" fill="#eef6fb"/><circle cx="95" cy="73" r="3.0" fill="#eef6fb"/>` +
      eyeSparkle +
      `<ellipse cx="50" cy="86" rx="7.5" ry="4.2" fill="#e88298" opacity="0.34"/><ellipse cx="110" cy="86" rx="7.5" ry="4.2" fill="#e88298" opacity="0.34"/>` +
      `<ellipse cx="80" cy="83.5" rx="3" ry="1.8" fill="#d39e8c"/>` +
      `<path d="M73 90.5 Q80 95 87 90.5" stroke="#a6695c" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
      `<rect width="160" height="160" fill="#182a3a" opacity="0.08"/>` +
      `</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  capturePlayerAvatarDataUrl() {
    const cfg = (this.player && this.player.config) ? this.player.config : {};
    const cacheKey = `${cfg.skin}|${cfg.hairStyle}|${cfg.hairColor}|${cfg.eyeStyle}|${cfg.outfit}|${cfg.headgear}|${cfg.floatie}|v45_orig`;
    if (
      this._avatarPortraitCacheKey === cacheKey &&
      this._avatarPortraitDataUrl &&
      (this._avatarPortraitIsWebGL || !this.renderer)
    ) {
      return this._avatarPortraitDataUrl;
    }

    const THREE = window.THREE;
    if (
      this.renderer &&
      THREE &&
      window.Game &&
      window.Game.CuteCharacter &&
      typeof this.renderer.readRenderTargetPixels === 'function' &&
      typeof this.renderer.setRenderTarget === 'function' &&
      typeof window.Game.getShared2DCanvas === 'function'
    ) {
      try {
        if (!this._avatarStudio) {
          const sz = 160;
          const stScene = new THREE.Scene();
          const stCam = new THREE.PerspectiveCamera(29, 1, 0.1, 15);
          // 명도·노출값을 차분하고 자연스럽게 낮춘 스튜디오 조명 (합계 0.96 -> 하얗게 날아가는 현상 방지 + 포근한 피부톤 유지)
          const amb = new THREE.AmbientLight(0xf5efe8, 0.41);
          const hemi = new THREE.HemisphereLight(0xd9eff9, 0xa28c7a, 0.20);
          hemi.position.set(0, 3.0, 0);
          const keyLight = new THREE.DirectionalLight(0xfff7ea, 0.27);
          keyLight.position.set(1.5, 2.2, 2.7);
          const rimLight = new THREE.DirectionalLight(0xb8e4f5, 0.08);
          rimLight.position.set(-1.6, 1.4, -1.2);
          stScene.add(amb, hemi, keyLight, rimLight);

          const portraitChar = new window.Game.CuteCharacter(cfg);
          stScene.add(portraitChar.group);

          const rt = new THREE.WebGLRenderTarget(sz, sz, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: true,
            stencilBuffer: false
          });
          this._avatarStudio = {
            size: sz,
            scene: stScene,
            camera: stCam,
            portraitChar,
            rt,
            pixelBuf: new Uint8Array(sz * sz * 4),
            tmpClearCol: new THREE.Color()
          };
        }

        const st = this._avatarStudio;
        const sz = st.size;
        st.portraitChar.applyConfig(cfg);
        st.portraitChar.setResting(false);
        st.portraitChar.setTowelLying(false);
        st.portraitChar.group.position.set(0, 0, 0);
        st.portraitChar.group.rotation.set(0, 0.15, 0);
        if (st.portraitChar.bodyPivot) {
          st.portraitChar.bodyPivot.position.set(0, 0, 0);
          st.portraitChar.bodyPivot.rotation.set(0, 0, 0);
        }
        if (st.portraitChar.headGroup) {
          st.portraitChar.headGroup.rotation.set(-0.02, -0.04, 0.035);
        }
        st.camera.position.set(0, 1.01, 1.94);
        st.camera.lookAt(0, 0.99, 0);
        st.scene.updateMatrixWorld(true);

        const prevTarget = this.renderer.getRenderTarget();
        const prevAlpha = typeof this.renderer.getClearAlpha === 'function' ? this.renderer.getClearAlpha() : 1;
        if (typeof this.renderer.getClearColor === 'function') this.renderer.getClearColor(st.tmpClearCol);
        const prevAutoClear = this.renderer.autoClear;
        const prevShadowAuto = this.renderer.shadowMap ? this.renderer.shadowMap.autoUpdate : true;
        const prevShadowNeeds = this.renderer.shadowMap ? this.renderer.shadowMap.needsUpdate : false;

        if (this.renderer.shadowMap) {
          this.renderer.shadowMap.autoUpdate = false;
          this.renderer.shadowMap.needsUpdate = false;
        }
        this.renderer.autoClear = true;
        this.renderer.setRenderTarget(st.rt);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, false);
        this.renderer.render(st.scene, st.camera);
        this.renderer.readRenderTargetPixels(st.rt, 0, 0, sz, sz, st.pixelBuf);

        this.renderer.setRenderTarget(prevTarget);
        this.renderer.setClearColor(st.tmpClearCol, prevAlpha);
        this.renderer.autoClear = prevAutoClear;
        if (this.renderer.shadowMap) {
          this.renderer.shadowMap.autoUpdate = prevShadowAuto;
          this.renderer.shadowMap.needsUpdate = prevShadowNeeds;
        }

        let nonZeroAlpha = 0;
        for (let i = 3; i < st.pixelBuf.length; i += 32) {
          if (st.pixelBuf[i] > 10) { nonZeroAlpha++; break; }
        }

        if (nonZeroAlpha > 0) {
          const shared = window.Game.getShared2DCanvas(sz, sz);
          const ctx = shared && shared.ctx;
          if (ctx && ctx.getImageData && ctx.putImageData) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            // 배경 역시 눈부신 흰색 대신 차분한 바다 하늘·모래빛으로 낮춰 피부·이목구비 윤곽이 또렷하게 살아나도록 조정
            const grad = ctx.createLinearGradient(0, 0, 0, sz);
            grad.addColorStop(0, '#68b7dc');
            grad.addColorStop(0.56, '#8ecde8');
            grad.addColorStop(1, '#d5c6b2');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, sz, sz);

            ctx.fillStyle = 'rgba(255, 250, 240, 0.15)';
            ctx.beginPath();
            ctx.arc(sz * 0.80, sz * 0.20, sz * 0.13, 0, Math.PI * 2);
            ctx.fill();

            const bgImg = ctx.getImageData(0, 0, sz, sz);
            const dst = bgImg.data;
            const buf = st.pixelBuf;
            for (let y = 0; y < sz; y++) {
              const srcRow = (sz - 1 - y) * sz * 4;
              const dstRow = y * sz * 4;
              for (let x = 0; x < sz; x++) {
                const si = srcRow + x * 4;
                const a = buf[si + 3];
                if (a === 0) continue;
                const di = dstRow + x * 4;
                const alpha = a / 255;
                const inv = 1 - alpha;
                // 가산 합성으로 가장자리가 하얗게 뜨던 현상을 제거하고, 감마(1.09)·노출(233) 롤오프로 피부 톤을 차분하게 안정화
                const toneR = Math.pow(Math.min(255, buf[si]) / 255, 1.09) * 233;
                const toneG = Math.pow(Math.min(255, buf[si + 1]) / 255, 1.09) * 231;
                const toneB = Math.pow(Math.min(255, buf[si + 2]) / 255, 1.09) * 230;
                dst[di] = Math.min(255, Math.round(toneR * alpha + dst[di] * inv));
                dst[di + 1] = Math.min(255, Math.round(toneG * alpha + dst[di + 1] * inv));
                dst[di + 2] = Math.min(255, Math.round(toneB * alpha + dst[di + 2] * inv));
                dst[di + 3] = 255;
              }
            }
            ctx.putImageData(bgImg, 0, 0);
            ctx.restore();

            const pngUrl = shared.canvas.toDataURL('image/png');
            if (pngUrl && pngUrl.startsWith('data:image/')) {
              this._avatarPortraitCacheKey = cacheKey;
              this._avatarPortraitDataUrl = pngUrl;
              this._avatarPortraitIsWebGL = true;
              return pngUrl;
            }
          }
        }
      } catch (err) {
        // 오프스크린 렌더링 불가 시 일러스트 프로필로 안전 폴백
      }
    }

    const fallbackUrl = this._buildFallbackAvatarSvgDataUrl(cfg);
    this._avatarPortraitCacheKey = cacheKey;
    this._avatarPortraitDataUrl = fallbackUrl;
    this._avatarPortraitIsWebGL = false;
    return fallbackUrl;
  }

  _refreshAccountUI() {
    const miniBadge = document.getElementById('auth-mini-badge');
    const summaryName = document.getElementById('profile-summary-name');
    const loginBadge = document.getElementById('profile-login-badge');
    const summaryStats = document.getElementById('profile-summary-stats');
    const authBox = document.getElementById('account-auth-box');
    const logoutBtn = document.getElementById('logout-btn');
    const avatarIcon = document.getElementById('profile-avatar-icon');

    if (!summaryName || !this.player || !this.creaturesMgr) return;

    const { found, total } = this.creaturesMgr.getDiscoveredSummary();
    const buddy = this.creaturesMgr.buddyCreature
      ? window.Game.FISH_CATALOG.find(f => f.id === this.creaturesMgr.buddyCreature.speciesId)
      : null;

    summaryName.textContent = this.player.config.name;
    summaryStats.textContent = `수집 도감 ${found}/${total}종 · ${buddy ? `단짝 ${buddy.name}💕` : '단짝 친구 없음'}`;
    if (avatarIcon) {
      let avatarImg = document.getElementById('profile-avatar-img');
      if (!avatarImg) {
        avatarIcon.textContent = '';
        avatarImg = document.createElement('img');
        avatarImg.id = 'profile-avatar-img';
        avatarImg.className = 'profile-avatar-img';
        avatarImg.alt = '내 캐릭터 아바타';
        avatarImg.draggable = false;
        avatarIcon.appendChild(avatarImg);
      }
      avatarImg.src = this.capturePlayerAvatarDataUrl();
    }

    const accountOpenBtn = document.getElementById('account-open-btn');
    const wardrobeAccountBtn = document.getElementById('wardrobe-account-btn');
    if (this.isLoggedInAccount()) {
      const tag = this.linkedProvider || (this.activeAccountInfo && this.activeAccountInfo.label) || '회원';
      if (miniBadge) {
        miniBadge.textContent = '프로필';
        miniBadge.classList.add('linked');
      }
      if (accountOpenBtn) {
        accountOpenBtn.classList.add('linked');
      }
      if (wardrobeAccountBtn) {
        wardrobeAccountBtn.textContent = '✓ 저장됨';
        wardrobeAccountBtn.classList.add('linked');
      }
      if (loginBadge) {
        loginBadge.textContent = `${tag} 로그인 · 클라우드 저장 중 ✓`;
        loginBadge.classList.remove('guest');
      }
      if (authBox) authBox.classList.add('hidden');
      if (logoutBtn) logoutBtn.classList.remove('hidden');
      const delBtnOn = document.getElementById('delete-account-btn');
      if (delBtnOn) delBtnOn.classList.remove('hidden');
    } else {
      if (miniBadge) {
        miniBadge.textContent = '프로필';
        miniBadge.classList.remove('linked');
      }
      if (accountOpenBtn) {
        accountOpenBtn.classList.remove('linked');
      }
      if (wardrobeAccountBtn) {
        wardrobeAccountBtn.textContent = '프로필';
        wardrobeAccountBtn.classList.remove('linked');
      }
      if (loginBadge) {
        loginBadge.textContent = '방문자 모드 (저장되지 않음)';
        loginBadge.classList.add('guest');
      }
      const authObj = this._cloudAuth();
      const provReady = (authObj && authObj.providers) || {};
      const isProdEnv = Boolean(window.Game && window.Game.ENV === 'production');
      const anyProvReady = Boolean(provReady.kakao || provReady.google || provReady.naver);
      const socialEnabled = Boolean(authObj && mulseomFeatureOn('socialLogin') && (!isProdEnv || anyProvReady));
      if (authBox) authBox.classList.toggle('hidden', !socialEnabled);
      const socialTitleEl = document.querySelector('#account-modal .social-login-section .social-section-title');
      if (socialTitleEl) socialTitleEl.classList.toggle('hidden', !socialEnabled);
      const friendsGoLoginBtn = document.getElementById('friends-go-login-btn');
      if (friendsGoLoginBtn) friendsGoLoginBtn.classList.toggle('hidden', !socialEnabled);
      if (logoutBtn) logoutBtn.classList.add('hidden');
      const delBtnOff = document.getElementById('delete-account-btn');
      if (delBtnOff) delBtnOff.classList.add('hidden');
      this._syncSocialLoginButtonsUI();
    }
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    this._syncFriendsBadgesUI();
  }

  _syncSocialLoginButtonsUI() {
    const modal = document.getElementById('account-modal');
    if (!modal) return;
    const auth = this._cloudAuth();
    const provReady = (auth && auth.providers) || { kakao: true, google: true, naver: true };
    const isProdEnv = Boolean(window.Game && window.Game.ENV === 'production');
    const anyProvReady = Boolean(provReady.kakao || provReady.google || provReady.naver);
    const socialEnabled = Boolean(auth && mulseomFeatureOn('socialLogin') && (!isProdEnv || anyProvReady));
    let hasNaverTestParam = false;
    try {
      hasNaverTestParam = new URLSearchParams(window.location.search || '').get('naver_test') === '1';
    } catch (e) {
      hasNaverTestParam = false;
    }
    modal.querySelectorAll('.social-login-btn').forEach(btn => {
      const provider = btn.getAttribute('data-provider') || '';
      const labelSpan = btn.querySelector('span');
      const baseLabel =
        btn.getAttribute('data-base-label') ||
        (labelSpan ? labelSpan.textContent.replace(/\s*\(준비 중\)\s*$/, '').trim() : '');
      if (baseLabel && !btn.getAttribute('data-base-label')) {
        btn.setAttribute('data-base-label', baseLabel);
      }
      const isNaverLockedOnProd = Boolean(
        provider === 'naver' &&
        isProdEnv &&
        mulseomFeatureOn('naverPendingReview') &&
        !hasNaverTestParam
      );
      const isDisabled = !socialEnabled || provReady[provider] === false || isNaverLockedOnProd;
      btn.disabled = isDisabled;
      btn.classList.toggle('is-disabled', isDisabled);
      if (isDisabled) {
        btn.setAttribute('aria-disabled', 'true');
        if (labelSpan && baseLabel) labelSpan.textContent = `${baseLabel} (준비 중)`;
      } else {
        btn.removeAttribute('aria-disabled');
        if (labelSpan && baseLabel) labelSpan.textContent = baseLabel;
      }
    });
  }

  _getTodayDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  addTreasure(kind, amount = 1, silent = false) {
    if (!this.treasures[kind] && this.treasures[kind] !== 0) {
      this.treasures[kind] = 0;
    }
    this.treasures[kind] = Math.max(0, this.treasures[kind] + amount);
    this._saveUserProfile();
    this._syncTreasureHudUI(amount > 0 ? kind : null);
    this._refreshSanctuaryButtonLabel();
    this._syncObservePanelUI();
    const unlockModal = document.getElementById('wardrobe-unlock-modal');
    if (unlockModal && !unlockModal.classList.contains('hidden')) {
      this._renderWardrobeUnlockModal();
    }
    if (!silent) {
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
    }
  }

  _syncTreasureHudUI(bumpedKind = null) {
    const sg = Math.max(0, Math.floor(Number(this.treasures && this.treasures.seaglass) || 0));
    const pr = Math.max(0, Math.floor(Number(this.treasures && this.treasures.pearl) || 0));
    const ss = Math.max(0, Math.floor(Number(this.treasures && this.treasures.starsand) || 0));
    const hudSg = document.getElementById('hud-count-seaglass');
    const hudPr = document.getElementById('hud-count-pearl');
    const hudSs = document.getElementById('hud-count-starsand');
    if (hudSg) hudSg.textContent = String(sg);
    if (hudPr) hudPr.textContent = String(pr);
    if (hudSs) hudSs.textContent = String(ss);
    const profSg = document.getElementById('profile-count-seaglass');
    const profPr = document.getElementById('profile-count-pearl');
    const profSs = document.getElementById('profile-count-starsand');
    if (profSg) profSg.textContent = String(sg);
    if (profPr) profPr.textContent = String(pr);
    if (profSs) profSs.textContent = String(ss);

    if (bumpedKind) {
      const stack = document.getElementById('hud-treasure-stack');
      if (stack) {
        stack.classList.add('temp-reveal');
        if (this._treasureHudRevealTimer) clearTimeout(this._treasureHudRevealTimer);
        this._treasureHudRevealTimer = setTimeout(() => {
          stack.classList.remove('temp-reveal');
          this._treasureHudRevealTimer = null;
        }, 3200);
      }
      const pill = document.getElementById(`hud-pill-${bumpedKind}`);
      if (pill) {
        pill.classList.remove('bump');
        void pill.offsetWidth;
        pill.classList.add('bump');
        if (pill._bumpTimer) clearTimeout(pill._bumpTimer);
        pill._bumpTimer = setTimeout(() => pill.classList.remove('bump'), 340);
      }
    }
  }

  _refreshSanctuaryButtonLabel() {
    this._syncTreasureHudUI();
    const lbl = document.getElementById('sanctuary-btn-label');
    if (lbl) lbl.textContent = '내 공간';
  }

  _canAffordCost(cost) {
    if (!cost) return false;
    return (
      (this.treasures.seaglass || 0) >= (cost.seaglass || 0) &&
      (this.treasures.pearl || 0) >= (cost.pearl || 0) &&
      (this.treasures.starsand || 0) >= (cost.starsand || 0)
    );
  }

  _spendCost(cost) {
    if (!this._canAffordCost(cost)) return false;
    this.treasures.seaglass -= cost.seaglass || 0;
    this.treasures.pearl -= cost.pearl || 0;
    this.treasures.starsand -= cost.starsand || 0;
    this._syncTreasureHudUI();
    return true;
  }

  openWardrobeUnlockModal(presetItem, slotKey) {
    if (!presetItem) return;
    const craftInfo = TREASURE_CRAFT_ITEMS.find(it => it.id === presetItem.id);
    if (!craftInfo) return;
    this._pendingWardrobeUnlock = {
      presetItem,
      craftInfo,
      slotKey: slotKey || craftInfo.slot
    };
    this._renderWardrobeUnlockModal();
    const modal = document.getElementById('wardrobe-unlock-modal');
    if (modal) modal.classList.remove('hidden');
  }

  closeWardrobeUnlockModal() {
    this._pendingWardrobeUnlock = null;
    const modal = document.getElementById('wardrobe-unlock-modal');
    if (modal) modal.classList.add('hidden');
  }

  _renderWardrobeUnlockModal() {
    const pending = this._pendingWardrobeUnlock;
    if (!pending || !pending.craftInfo) return;
    const { presetItem, craftInfo, slotKey } = pending;
    const cost = craftInfo.cost || { seaglass: 0, pearl: 0, starsand: 0 };
    const ownSg = Math.max(0, Math.floor(Number(this.treasures.seaglass) || 0));
    const ownPr = Math.max(0, Math.floor(Number(this.treasures.pearl) || 0));
    const ownSs = Math.max(0, Math.floor(Number(this.treasures.starsand) || 0));
    const reqSg = cost.seaglass || 0;
    const reqPr = cost.pearl || 0;
    const reqSs = cost.starsand || 0;
    const canBuy = this._canAffordCost(cost);

    const thumbEl = document.getElementById('wardrobe-unlock-thumb');
    const nameEl = document.getElementById('wardrobe-unlock-item-name');
    const descEl = document.getElementById('wardrobe-unlock-desc');
    const needLineEl = document.getElementById('wardrobe-unlock-need-line');
    const statusEl = document.getElementById('wardrobe-unlock-status');
    const confirmBtn = document.getElementById('confirm-wardrobe-unlock-btn');

    if (thumbEl && window.Game && typeof window.Game.getWardrobeItemThumbUrl === 'function') {
      thumbEl.src = window.Game.getWardrobeItemThumbUrl(slotKey, presetItem.id, this._wardrobeThumbOpts());
      thumbEl.alt = craftInfo.label;
    }
    const cleanName = (craftInfo.label || presetItem.label || '').replace(/^[^\s가-힣]+\s/, '');
    if (nameEl) nameEl.textContent = cleanName || craftInfo.label;
    if (descEl) descEl.textContent = craftInfo.desc || '바다 보물로 영구 해금하는 스페셜 코디예요';
    if (needLineEl) {
      needLineEl.textContent = `바다유리 ${reqSg}개 · 무지개 자개 ${reqPr}개 · 별모래 ${reqSs}개가 필요해요`;
    }

    const setPair = (kind, reqVal, ownVal) => {
      const reqEl = document.getElementById(`unlock-req-${kind}`);
      const ownEl = document.getElementById(`unlock-own-${kind}`);
      const reqCard = document.getElementById(`unlock-req-card-${kind}`);
      if (reqEl) reqEl.textContent = `${reqVal}개`;
      if (ownEl) ownEl.textContent = `${ownVal}개`;
      if (reqCard) {
        reqCard.classList.toggle('insufficient', ownVal < reqVal);
        reqCard.classList.toggle('sufficient', ownVal >= reqVal);
      }
    };
    setPair('seaglass', reqSg, ownSg);
    setPair('pearl', reqPr, ownPr);
    setPair('starsand', reqSs, ownSs);

    if (statusEl) {
      if (canBuy) {
        statusEl.textContent = '✨ 필요한 바다 보물을 모두 모았어요! 지금 바로 영구 해금하고 입어볼 수 있어요.';
      } else {
        const lackParts = [];
        if (ownSg < reqSg) lackParts.push(`바다유리 ${reqSg - ownSg}개`);
        if (ownPr < reqPr) lackParts.push(`무지개 자개 ${reqPr - ownPr}개`);
        if (ownSs < reqSs) lackParts.push(`별모래 ${reqSs - ownSs}개`);
        statusEl.textContent = `조금만 더 모아보세요! (${lackParts.join(' · ')} 더 필요 · 심해 보물·보석상자·출석에서 획득)`;
      }
    }
    if (confirmBtn) {
      confirmBtn.classList.toggle('ready', canBuy);
      confirmBtn.classList.toggle('short', !canBuy);
      confirmBtn.textContent = canBuy ? '보물로 해금하고 착용하기' : '보물이 조금 더 필요해요';
    }
  }

  _renderSanctuaryModal() {
    this._syncTreasureHudUI();
  }

  visitCoralSanctuary(sitDown = false) {
    if (!this.world || !this.world.sanctuary) return;
    if (this.isWardrobeOpen) this.closeWardrobe();
    if (this.isChillMode) this.toggleChillMode(false);
    if (this.isLyingOnTowel) this.toggleBeachTowelRest(true, true);
    this._pendingSanctuaryRestProp = null;
    this.closeCreatureObservePanel();
    this.closeDiverCardPopover();

    const sc = this.world.sanctuary;
    ['sanctuary-modal', 'spots-modal', 'book-modal', 'admin-shell-modal', 'sound-mixer-modal', 'friends-modal', 'account-modal', 'photo-modal', 'shell-write-modal', 'shell-read-modal', 'shell-pickup-confirm-modal', 'spot-discovery-banner'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });

    this.sound.ensureReady();
    this._syncSoundButton();
    if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
      this.sound.setSecretSpotAudio(null);
    }
    this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');

    this.closeSanctuaryPropPopover();
    this.world.setSanctuaryLevel(this.sanctuaryLevel);
    if (!this._hasVisitedSanctuaryOnce && this.world.placedSanctuaryDecors.length === 0) {
      this._hasVisitedSanctuaryOnce = true;
      this.world.applyDefaultSanctuaryStarter(true);
    } else {
      this._hasVisitedSanctuaryOnce = true;
      this.world.refreshSanctuarySeat();
    }
    this.creaturesMgr.syncSanctuaryVisitors();
    this._setSpaceVisibility('my_sanctuary');
    this.setSanctuaryDecorateMode(false, false);
    this._setWaterState('land');
    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) sandBar.classList.add('hidden');
    this._syncDiveDockLabels();

    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;

    if (sitDown && sc.seat) {
      const restMode = sc.seat.mode || ((sc.seat.seatKindId === 'linen_towel' || sc.seat.seatKindId === 'hammock') ? 'lie' : 'sit');
      this.isPlayerResting = true;
      this.restingAtSanctuary = true;
      this.sanctuaryRestMode = restMode;
      this.activeSanctuaryRestItem = sc.seat.itemRef || null;
      this.currentHotSpringSeatIndex = -1;
      if (restMode === 'lie') {
        this.player.setResting(false);
        this.player.setTowelLying(true);
      } else {
        this.player.setTowelLying(false);
        this.player.setResting(true);
      }
      this.playerPos.set(sc.seat.worldX, sc.seat.worldY, sc.seat.worldZ);
      this.playerRotY = sc.seat.faceAngle;
    } else {
      this.isPlayerResting = false;
      this.restingAtSanctuary = false;
      this.sanctuaryRestMode = null;
      this.activeSanctuaryRestItem = null;
      this.currentHotSpringSeatIndex = -1;
      this.player.setResting(false);
      this.player.setTowelLying(false);
      const ep = sc.entryPos || { x: 0.0, y: 0.85, z: 5.8 };
      const gy = this.world.getGroundHeight(ep.x, ep.z);
      this.playerPos.set(ep.x, gy, ep.z);
      this.playerRotY = Math.PI;
    }

    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;
    this._updateHotSpringContextBtn();
    this._updateHotSpringRainbowState();
    this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));

    const camDist = this._isMobileLayout() ? 10.4 : 9.2;
    this.controls.target.set(0, this.playerPos.y + 1.15, sitDown ? -0.4 : 1.0);
    this.controls.setOrbitState(0.0, 1.34, camDist, true);
    this._triggerSmoothSceneTransition(0.85, -0.04);

    this.sound.playTreasureChime(this.playerPos);
    this.creaturesMgr.spawnHeartBubbles(this.playerPos, 8, true);
    this.player.triggerHappy(2.0);
    const buddySpecs = this.creaturesMgr ? this.creaturesMgr.getSanctuaryBuddySpecs(6) : [];
    const subNote = buddySpecs.length > 0
      ? `${buddySpecs.slice(0, 3).map(s => s.name).join('·')} 친구가 물가로 마실 왔어요! 모래톱을 클릭해 걸어 다니고 아래 꾸미기 버튼으로 가구를 배치해보세요.`
      : '모래톱을 클릭해 돌아다니며 의자와 해변타올에서 쉬어보세요! 아래 꾸미기 버튼을 누르면 가구를 배치할 수 있어요.';
    this.showToast('🏖️', '내 해변 아지트 입장!', subNote);
  }

  openSanctuaryPropPopover(item) {
    if (!item || this.activeSpace !== 'my_sanctuary') return;
    this.selectedSanctuaryProp = item;
    if (this.world) {
      this.world.refreshSanctuarySeat(item);
      this.world.setSanctuaryPlacementRing(item, false);
    }
    const pop = document.getElementById('sanctuary-prop-popover');
    if (pop) {
      pop.classList.remove('hidden');
      pop.style.opacity = '1';
    }
    this._updateHotSpringContextBtn();
  }

  closeSanctuaryPropPopover(keepRing = false) {
    this.selectedSanctuaryProp = null;
    const pop = document.getElementById('sanctuary-prop-popover');
    if (pop) {
      pop.classList.add('hidden');
    }
    if (!keepRing && this.world) {
      this.world.clearSanctuaryPlacementRing();
    }
  }

  _setupSanctuaryAndMiracleUI() {
    const sanctModal = document.getElementById('sanctuary-modal');
    const sanctBtn = document.getElementById('sanctuary-btn');
    const closeSanctBtn = document.getElementById('close-sanctuary-btn');
    const visitBtn = document.getElementById('visit-sanctuary-btn');
    const miracleBtn = document.getElementById('miracle-btn');
    const exitSpaceBtn = document.getElementById('exit-space-btn');
    const activeBuddyChip = document.getElementById('active-buddy-chip');
    const seatMoveBtn = document.getElementById('hotspring-seat-move-btn');
    const seatCancelBtn = document.getElementById('hotspring-seat-cancel-btn');
    const decoItemsBox = document.getElementById('sanctuary-deco-items');
    const sanctRestBtn = document.getElementById('sanctuary-rest-btn');
    const sanctDecorateToggleBtn = document.getElementById('sanctuary-decorate-toggle-btn');
    const sanctDecoDoneBtn = document.getElementById('sanctuary-deco-done-btn');
    const sanctStarterBtn = document.getElementById('sanctuary-starter-btn');
    const sanctClearBtn = document.getElementById('sanctuary-clear-btn');
    const propPopover = document.getElementById('sanctuary-prop-popover');
    const propRotateBtn = document.getElementById('sanct-prop-rotate-btn');
    const propStowBtn = document.getElementById('sanct-prop-stow-btn');

    this._refreshSanctuaryButtonLabel();

    if (sanctRestBtn) {
      const handleSanctDockRest = e => {
        if (e) e.stopPropagation();
        const nowMs = performance.now();
        if (this._lastRestToggleMs && nowMs - this._lastRestToggleMs < 340) return;
        this._lastRestToggleMs = nowMs;
        if (this.isPlayerResting) {
          this._standUpFromHotSpring(true);
        } else {
          this.sitAtSanctuarySeat(this._nearSanctuaryRestTarget);
        }
      };
      sanctRestBtn.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button === undefined || e.button === 0) {
          handleSanctDockRest(e);
        }
      });
      sanctRestBtn.addEventListener('click', handleSanctDockRest);
    }

    if (sanctDecorateToggleBtn) {
      sanctDecorateToggleBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.toggleSanctuaryDecorateMode(true);
      });
    }
    if (sanctDecoDoneBtn) {
      sanctDecoDoneBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.setSanctuaryDecorateMode(false, true);
      });
    }

    if (propPopover) {
      propPopover.addEventListener('pointerdown', e => e.stopPropagation());
      propPopover.addEventListener('pointerup', e => e.stopPropagation());
    }
    if (propRotateBtn) {
      propRotateBtn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this.selectedSanctuaryProp;
        if (!item || !this.world) return;
        this.sound.ensureReady();
        this.sound.playPop();
        this.world.rotateSanctuaryDecor(item, Math.PI * 0.25, false);
        this.world.setSanctuaryPlacementRing(item, false);
        if (this.isPlayerResting && this.restingAtSanctuary && this.activeSanctuaryRestItem === item) {
          const desc = typeof this.world.getSanctuaryRestDescriptor === 'function'
            ? this.world.getSanctuaryRestDescriptor(item)
            : null;
          if (desc) {
            this.playerPos.set(desc.worldX, desc.worldY, desc.worldZ);
            this.playerRotY = desc.faceAngle;
            this.player.group.position.copy(this.playerPos);
            this.player.group.rotation.y = this.playerRotY;
          }
        }
        this._updateHotSpringContextBtn();
      });
    }
    if (propStowBtn) {
      propStowBtn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this.selectedSanctuaryProp;
        if (!item || !this.world) return;
        if (this.isPlayerResting && this.restingAtSanctuary && (this.activeSanctuaryRestItem === item || (this.world.sanctuary && this.world.sanctuary.seat && this.world.sanctuary.seat.itemRef === item))) {
          this._standUpFromHotSpring(false);
        }
        this.closeSanctuaryPropPopover();
        this.world.removeSanctuaryDecor(item, false);
        this._updateHotSpringContextBtn();
        this._saveUserProfile();
        this.sound.ensureReady();
        this.sound.playShellDrop(true, this.playerPos);
        this.showToast(
          item.icon || '🧺',
          `${item.label || '소품'}을(를) 가방에 넣었어요`,
          '언제든 아래 아지트 소품 바에서 골라 모래 위에 다시 놓을 수 있어요!'
        );
      });
    }

    if (sanctBtn && sanctModal) {
      sanctBtn.addEventListener('click', () => {
        this.sound.ensureReady();
        this.sound.playPop();
        this._renderSanctuaryModal();
        sanctModal.classList.remove('hidden');
      });
    }
    const hudTreasureStack = document.getElementById('hud-treasure-stack');
    if (hudTreasureStack) {
      hudTreasureStack.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        this.showToast(
          '💎',
          `바다유리 ${this.treasures.seaglass || 0} · 무지개 자개 ${this.treasures.pearl || 0} · 별모래 ${this.treasures.starsand || 0}`,
          '해양생물에게 바다유리를 선물(+30)하거나 캐릭터 꾸미기의 잠금 한정 의상을 해금할 수 있어요!'
        );
      });
    }
    const unlockModal = document.getElementById('wardrobe-unlock-modal');
    const closeUnlockBtn = document.getElementById('close-wardrobe-unlock-btn');
    const confirmUnlockBtn = document.getElementById('confirm-wardrobe-unlock-btn');
    if (closeUnlockBtn) {
      closeUnlockBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeWardrobeUnlockModal();
      });
    }
    if (unlockModal) {
      unlockModal.addEventListener('click', e => {
        if (e.target === unlockModal) {
          this.sound.playPop();
          this.closeWardrobeUnlockModal();
        }
      });
    }
    if (confirmUnlockBtn) {
      confirmUnlockBtn.addEventListener('click', e => {
        e.stopPropagation();
        const pending = this._pendingWardrobeUnlock;
        if (!pending || !pending.craftInfo) return;
        const { craftInfo, slotKey } = pending;
        if (this.unlockedCraftIds.includes(craftInfo.id)) {
          this.player.applyConfig({ [slotKey]: craftInfo.id });
          this._refreshWardrobeLocks();
          this._saveUserProfile();
          this.closeWardrobeUnlockModal();
          return;
        }
        if (!this._spendCost(craftInfo.cost)) {
          this.sound.ensureReady();
          this.sound.playPop();
          this._renderWardrobeUnlockModal();
          this.showToast(
            '💎',
            '바다 보물이 조금 더 필요해요!',
            '심해 에메랄드 보물·황금 보석상자·출석 도장으로 바다유리·자개·별모래를 모아보세요!'
          );
          return;
        }
        this.unlockedCraftIds.push(craftInfo.id);
        this.player.applyConfig({ [slotKey]: craftInfo.id });
        this.player.triggerWave(2.2);
        this.sound.ensureReady();
        this.sound.playTreasureChime();
        this._syncTreasureHudUI();
        this._refreshWardrobeLocks();
        this._saveUserProfile();
        this.closeWardrobeUnlockModal();
        this.showToast('🎉', `${craftInfo.label} 해금 및 착용 완료!`, '옷장에 영구 등록되어 언제든 자유롭게 갈아입을 수 있어요!');
      });
    }
    if (closeSanctBtn && sanctModal) {
      closeSanctBtn.addEventListener('click', () => {
        this.sound.playPop();
        sanctModal.classList.add('hidden');
      });
    }
    if (sanctModal) {
      sanctModal.addEventListener('click', e => {
        if (e.target === sanctModal) sanctModal.classList.add('hidden');
      });
    }
    if (visitBtn) {
      visitBtn.addEventListener('click', () => {
        this.visitCoralSanctuary(false);
      });
    }
    if (exitSpaceBtn) {
      exitSpaceBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.returnToPublicOcean(false);
      });
    }
    if (activeBuddyChip) {
      activeBuddyChip.addEventListener('click', e => {
        e.stopPropagation();
        this.dismissActiveBuddy(true);
      });
    }
    if (seatMoveBtn) {
      seatMoveBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (this.pendingHotSpringSeat) {
          this.moveToHotSpringSeat(this.pendingHotSpringSeat);
        }
      });
    }
    if (seatCancelBtn) {
      seatCancelBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.clearPendingHotSpringSeat();
      });
    }
    if (decoItemsBox) {
      decoItemsBox.querySelectorAll('.sanct-deco-chip[data-decor-id]').forEach(chip => {
        chip.addEventListener('click', e => {
          e.stopPropagation();
          const did = chip.getAttribute('data-decor-id') || 'parasol';
          this.selectedSanctuaryDecorId = did;
          this.closeSanctuaryPropPopover();
          decoItemsBox.querySelectorAll('.sanct-deco-chip').forEach(c => c.classList.toggle('active', c === chip));
          this._syncSanctuarySaveHint();
          this.sound.playPop();
        });
      });
    }
    if (sanctStarterBtn) {
      sanctStarterBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.resetStarterSanctuaryDecor();
      });
    }
    if (sanctClearBtn) {
      sanctClearBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (this.isPlayerResting && this.restingAtSanctuary) {
          this._standUpFromHotSpring(false);
        }
        this.closeSanctuaryPropPopover();
        this.world.clearSanctuaryDecors(false);
        this._syncSanctuarySaveHint();
        this._updateHotSpringContextBtn();
        this._saveUserProfile();
        this.sound.playPop();
        this.showToast('🏖️', '내 해변 아지트 소품을 모두 가방에 담았어요', '모래 위를 눌러 좋아하는 파라솔·의자·해먹·조개를 자유롭게 놓아보세요!');
      });
    }
    if (miracleBtn) {
      miracleBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.handleMiracleButtonClick();
      });
    }
    this._syncMiracleChipUI();
  }

  resetStarterSanctuaryDecor() {
    if (this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    this.closeSanctuaryPropPopover();
    this._hasVisitedSanctuaryOnce = true;
    this.world.applyDefaultSanctuaryStarter(false);
    this._syncSanctuarySaveHint();
    this._updateHotSpringContextBtn();
    if (this.world && this.playerPos) {
      this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    }
    this._saveUserProfile();
    this.sound.ensureReady();
    this.sound.playShellDrop(false, this.playerPos);
    this.showToast('🏖️', '파라솔·해변의자·해변타올 기본 배치를 놓았어요!', '꾸미기 완료 후 의자와 해변타올 가까이로 걸어가 앉기·눕기를 해보세요!');
  }

  _computeSecondsUntilNextHalfHour() {
    const nowSec = Math.floor(Date.now() / 1000);
    const rem = MIRACLE_INTERVAL_SEC - (nowSec % MIRACLE_INTERVAL_SEC);
    return rem > 0 ? rem : MIRACLE_INTERVAL_SEC;
  }

  handleMiracleButtonClick() {
    this.sound.ensureReady();
    this._syncSoundButton();

    // 정식 배포 모드(ADMIN_TEST_MODE === false)일 때는 플레이어가 임의로 이벤트를 바꿀 수 없음!
    if (!window.Game.ADMIN_TEST_MODE) {
      this.sound.playPop();
      if (this.miracleRemainTimer > 0 && MIRACLE_EVENTS[this.activeMiracleIndex]) {
        const cur = MIRACLE_EVENTS[this.activeMiracleIndex];
        const sec = Math.max(1, Math.ceil(this.miracleRemainTimer));
        this.showToast(
          cur.icon,
          `지금 ‘${cur.title}’ 진행 중! (${sec}초 남음)`,
          '바다의 기적은 30분에 한 번씩(매시 정각·30분) 서로 다른 자연 현상으로 찾아와요!'
        );
      } else {
        const waitTotal = Math.max(1, Math.ceil(this.miracleNextTimer));
        const mm = Math.floor(waitTotal / 60);
        const ss = waitTotal % 60;
        this.showToast(
          '🕒',
          `다음 바다의 기적까지 ${mm}분 ${String(ss).padStart(2, '0')}초 남았어요`,
          '30분에 한 번씩 푸른눈물 · 고래점프 · 해파리은하 기적이 순서대로 펼쳐집니다!'
        );
      }
      return;
    }

    // 관리자 테스트 모드(ADMIN_TEST_MODE === true)일 때는 클릭할 때마다 즉시 순환 테스트 가능!
    this.cycleMiracleEvent(null, true);
  }

  cycleMiracleEvent(forceIdx = null, isAdminManual = false) {
    this.sound.ensureReady();
    this._syncSoundButton();

    let nextIdx;
    if (typeof forceIdx === 'number') {
      nextIdx = ((forceIdx % MIRACLE_EVENTS.length) + MIRACLE_EVENTS.length) % MIRACLE_EVENTS.length;
      if (nextIdx === this.lastTriggeredMiracleIdx && MIRACLE_EVENTS.length > 1) {
        nextIdx = (nextIdx + 1) % MIRACLE_EVENTS.length;
      }
    } else if (isAdminManual && this.miracleRemainTimer > 0 && this.activeMiracleIndex === MIRACLE_EVENTS.length - 1) {
      // 관리자 테스트 중 3가지를 모두 확인한 뒤 한 번 더 누르면 평온한 기본 바다로 종료 테스트 가능
      this.activeMiracleIndex = -1;
      this.miracleRemainTimer = 0;
      this.miracleNextTimer = this._computeSecondsUntilNextHalfHour();
      this.world.setMiracleEvent(null);
      this._syncMiracleChipUI();
      this.sound.playPop();
      this.showToast('🌊', '[관리자 테스트] 기적 연출을 껐어요', '다시 누르면 1번 기적부터 테스트하거나 30분 자동 스케줄로 동작합니다.');
      return;
    } else {
      const base = this.activeMiracleIndex >= 0 ? this.activeMiracleIndex : this.lastTriggeredMiracleIdx;
      nextIdx = (base + 1 + MIRACLE_EVENTS.length) % MIRACLE_EVENTS.length;
    }

    const ev = MIRACLE_EVENTS[nextIdx];
    this.activeMiracleIndex = nextIdx;
    this.lastTriggeredMiracleIdx = nextIdx;
    this.miracleRemainTimer = MIRACLE_DURATION_SEC;
    this.miracleNextTimer = this._computeSecondsUntilNextHalfHour();
    this.world.setMiracleEvent(ev.id);
    this.sound.playMiracleSound(ev.id);
    this._syncMiracleChipUI();

    // 기적 시작 시 모든 NPC가 각 이벤트에 맞는 귀여운 감탄사 말풍선을 1회 띄우고 환호 모션을 연출!
    const miracleExclamations = {
      bluetears: [
        '우와~ 지금 바다에 푸른 눈물 야광 물결이 반짝이고 있어요! ✨',
        '바다 전체가 파란 별빛처럼 빛나요~ 너무 예쁘다! 💙',
        '물가랑 바닷속에 반짝이는 야광 플랑크톤이 피어났어요~',
        '지금 헤엄치면 물결마다 에메랄드빛 별가루가 따라와요! 🌊',
        '세상에, 바다가 은하수처럼 반짝이는 시간이에요~ ✨'
      ],
      whalebreach: [
        '우와! 지금 남쪽 바다에서 커다란 고래가 점프하고 있어요~ 🐋',
        '저기 앞바다 봐요! 어미랑 아기 고래가 하늘 위로 날아올라요!',
        '고래가 시원한 물보라를 일으키며 인사하고 있어요~ 🌊',
        '지금 해변 남쪽 바다에 혹등고래 가족이 찾아왔어요! ✨',
        '저렇게 가까이서 고래 점프를 보다니 행운이에요~ 🐋'
      ],
      jellyparade: [
        '지금 바다에 예쁜 해파리들이 둥실둥실 떠다녀요~ 🪼',
        '우와~ 바닷속에서 분홍빛 해파리 은하수가 떠오르고 있어요!',
        '반짝이는 발광 해파리들이 바다를 수놓고 있어요~ 예쁘다! 💕',
        '지금 물속에 들어가면 무지개 해파리들과 같이 헤엄칠 수 있어요~',
        '몽글몽글 빛나는 해파리 행진이에요~ 구경해 봐요! ✨'
      ]
    };
    const eventLines = miracleExclamations[ev.id] || ['우와~ 지금 바다에 신비로운 기적이 시작됐어요! ✨'];
    const allActiveNpcs = (typeof this._getActiveSpaceNpcs === 'function')
      ? this._getActiveSpaceNpcs()
      : (this.npcs || []);
    allActiveNpcs.forEach((npc, idx) => {
      if (!npc) return;
      // 일반 순환 대사가 기적 감탄사 말풍선을 덮어쓰지 않도록 쿨다운 연장
      npc.chatCooldown = Math.max(npc.chatCooldown || 0, 10.5);
      setTimeout(() => {
        if (!npc) return;
        if (npc.char) {
          npc.char.triggerEmote(idx % 2 === 0 ? 'cheer' : 'wave', 3.4);
        }
        if (npc.label) {
          const line = eventLines[idx % eventLines.length];
          this.showSpeechBubble(npc.label, line, 7.5);
        }
      }, 60 + idx * 90);
    });
  }

  _syncMiracleChipUI() {
    const btn = document.getElementById('miracle-btn');
    const iconEl = document.getElementById('miracle-icon');
    const labelEl = document.getElementById('miracle-label');
    const bannerEl = document.getElementById('miracle-banner');

    // 이벤트 진행 중 지속적으로 뜨던 상단 배너 팝업은 항상 숨김 처리
    if (bannerEl) {
      bannerEl.classList.add('hidden');
    }

    const isAdmin = Boolean(window.Game.ADMIN_TEST_MODE);
    if (btn) {
      if (isAdmin) {
        btn.classList.remove('hidden');
        btn.hidden = false;
        btn.title = '관리자 테스트 모드: 클릭하여 바다의 기적 3종 즉시 전환 (배포 시 ADMIN_TEST_MODE = false)';
      } else {
        btn.classList.add('hidden');
        btn.hidden = true;
      }
    }

    if (this.miracleRemainTimer > 0 && MIRACLE_EVENTS[this.activeMiracleIndex]) {
      const ev = MIRACLE_EVENTS[this.activeMiracleIndex];
      const sec = Math.max(0, Math.ceil(this.miracleRemainTimer));
      if (isAdmin && btn && iconEl && labelEl) {
        btn.classList.add('active-miracle');
        iconEl.textContent = ev.icon;
        labelEl.textContent = `${ev.shortLabel} ${sec}초·관리자`;
      }
    } else {
      if (isAdmin && btn && iconEl && labelEl) {
        btn.classList.remove('active-miracle');
        iconEl.textContent = '✧';
        const total = Math.max(0, Math.ceil(this.miracleNextTimer));
        const mm = String(Math.floor(total / 60)).padStart(2, '0');
        const ss = String(total % 60).padStart(2, '0');
        labelEl.textContent = `기적 ${mm}:${ss} · 테스트`;
      }
    }
  }

  _updateMiracleSystem(dt) {
    // 30분 간격(매시 00분, 30분 정각 슬롯)마다 직전과 다른 바다의 기적을 자동으로 발생시킴!
    // (바다의 기적 알림음은 시작 시 1회만 울리며, 진행 중 반복 경고음은 절대 재생하지 않음)
    const curSlot = Math.floor(Date.now() / (MIRACLE_INTERVAL_SEC * 1000));
    if (curSlot !== this.lastHalfHourSlotKey) {
      this.lastHalfHourSlotKey = curSlot;
      if (this.miracleRemainTimer <= 0) {
        const scheduledIdx = curSlot % MIRACLE_EVENTS.length;
        this.cycleMiracleEvent(scheduledIdx, false);
      }
    }

    const prevSec = Math.ceil(this.miracleRemainTimer > 0 ? this.miracleRemainTimer : this.miracleNextTimer);
    if (this.miracleRemainTimer > 0) {
      this.miracleRemainTimer -= dt;
      if (this.miracleRemainTimer <= 0) {
        this.miracleRemainTimer = 0;
        this.activeMiracleIndex = -1;
        this.world.setMiracleEvent(null);
        this.miracleNextTimer = this._computeSecondsUntilNextHalfHour();
        this._syncMiracleChipUI();
      } else if (Math.ceil(this.miracleRemainTimer) !== prevSec) {
        this._syncMiracleChipUI();
      }
    } else {
      this.miracleNextTimer = this._computeSecondsUntilNextHalfHour();
      if (Math.ceil(this.miracleNextTimer) !== prevSec) {
        this._syncMiracleChipUI();
      }
    }
  }

  _updateHotSpringRainbowState() {
    if (!this.world || !this.world.hotSpring || !this.playerPos) return;
    const hs = this.world.hotSpring;
    let gatherCount = 0; // 기본 3명의 NPC가 온천에서 휴식 중
    for (let i = 0, len = this.npcs.length; i < len; i++) {
      if (this.npcs[i] && this.npcs[i].restSeat) gatherCount++;
    }
    const inPublic = this.activeSpace === 'public';
    const playerDist = inPublic ? Math.hypot(this.playerPos.x - hs.x, this.playerPos.z - hs.z) : 999;
    if (inPublic && ((this.isPlayerResting && !this.restingAtSanctuary) || playerDist <= 12.2)) {
      gatherCount += 1;
    }

    const rainbowOn = gatherCount >= 4;
    const prevRainbow = Boolean(hs.rainbowActive);
    this.world.setHotSpringRainbow(rainbowOn);

    const topBtn = this._hsTopBtnEl || (this._hsTopBtnEl = document.getElementById('hotspring-btn'));
    const topLabel = this._hsTopLabelEl || (this._hsTopLabelEl = document.getElementById('hotspring-top-label'));
    if (topBtn && topBtn.classList.contains('rainbow-on') !== rainbowOn) {
      topBtn.classList.toggle('rainbow-on', rainbowOn);
    }
    const nextTopLabel = rainbowOn ? '오로라 해저 온천' : '해저 노천 온천';
    if (topLabel && topLabel.textContent !== nextTopLabel) {
      topLabel.textContent = nextTopLabel;
    }

    if (rainbowOn && !prevRainbow && !this.hotSpringRainbowNotified && !this.isWardrobeOpen) {
      this.hotSpringRainbowNotified = true;
      this.sound.ensureReady();
      this.sound.playCoopWhaleBubble();
      this.showToast(
        '✨',
        `노천 온천에 ${gatherCount}명이 모여 진주 오로라 윤슬이 피어났어요`,
        '여러 다이버의 온기가 더해져 온천 수면 위로 은은한 자개빛 파문이 감돌아요.'
      );
    } else if (!rainbowOn && playerDist > 16.0) {
      this.hotSpringRainbowNotified = false;
    }
  }

  _setupTimerAndAttendanceUI() {
    // 오른쪽 시계·출석·물멍시계 기능 비활성화 (사용자 요청으로 전면 제거)
    if (this.focusTimer) {
      this.focusTimer.active = false;
      this.focusTimer.poseActive = false;
      this.focusTimer.remainSec = 0;
    }
  }

  _refreshAttendanceDot() {}
  _renderTimerModal() {}
  startFocusTimer() {}
  stopFocusTimer() {}
  _syncFocusTimerUI() {}
  _updateFocusTimer() {}

  _setupSpotsAndObserveUI() {
    const spotsBtn = document.getElementById('spots-btn');
    const spotsModal = document.getElementById('spots-modal');
    const closeSpotsBtn = document.getElementById('close-spots-btn');

    this._refreshSpotsButtonLabel();

    if (spotsBtn && spotsModal) {
      spotsBtn.addEventListener('click', () => {
        this.sound.ensureReady();
        this.sound.playPop();
        this._renderSpotsModal();
        spotsModal.classList.remove('hidden');
      });
    }
    if (closeSpotsBtn && spotsModal) {
      closeSpotsBtn.addEventListener('click', () => {
        this.sound.playPop();
        spotsModal.classList.add('hidden');
      });
    }
    if (spotsModal) {
      spotsModal.addEventListener('click', e => {
        if (e.target === spotsModal) spotsModal.classList.add('hidden');
      });
    }

    const goBeachHubBtn = document.getElementById('go-beach-hub-btn');
    if (goBeachHubBtn) {
      goBeachHubBtn.addEventListener('click', () => {
        if (spotsModal) spotsModal.classList.add('hidden');
        this.returnToIslandBeach();
      });
    }
    const goSanctuaryHubBtn = document.getElementById('go-sanctuary-hub-btn');
    if (goSanctuaryHubBtn) {
      goSanctuaryHubBtn.addEventListener('click', () => {
        if (spotsModal) spotsModal.classList.add('hidden');
        this.visitCoralSanctuary(false);
      });
    }

    const obsCloseBtn = document.getElementById('obs-close-btn');
    const obsPetBtn = document.getElementById('obs-pet-btn');
    const obsSwimBtn = document.getElementById('obs-swim-btn');
    const obsGiftBtn = document.getElementById('obs-gift-btn');
    const obsBuddyBtn = document.getElementById('obs-buddy-btn');

    if (obsCloseBtn) {
      obsCloseBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeCreatureObservePanel();
      });
    }
    if (obsPetBtn) {
      obsPetBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.petObservedCreature();
      });
    }
    if (obsSwimBtn) {
      obsSwimBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.startSwimTogetherWithObservedCreature();
      });
    }
    if (obsGiftBtn) {
      obsGiftBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.giftTreasureToObservedCreature();
      });
    }
    if (obsBuddyBtn) {
      obsBuddyBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (!this.observingCreature || this.activeSpace !== 'public') return;
        const spec = this.observingCreature.spec;
        if (!this.creaturesMgr.isSpeciesDiscovered(spec.id) || spec.isStaticCoral) return;

        const isCurrentBuddy = Boolean(
          this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId === spec.id
        );
        if (isCurrentBuddy) {
          this.dismissActiveBuddy(true);
          return;
        }

        const summoned = this.creaturesMgr.setBuddyBySpecies(spec.id);
        if (summoned) {
          this._syncActiveBuddyChipUI();
          this._saveUserProfile();
          this.sound.ensureReady();
          this.sound.playBubbleRing(this.observingCreature.root.position);
          this.creaturesMgr.spawnHeartBubbles(this.observingCreature.root.position, 12, true);
          this._syncObservePanelUI();
        }
      });
    }
  }

  _refreshSpotsButtonLabel() {
    const lbl = document.getElementById('spots-btn-label');
    const total = (this.world && Array.isArray(this.world.secretSpots) && this.world.secretSpots.length) || 4;
    const found = Math.min(total, this.visitedSpots.length);
    if (lbl) lbl.textContent = `비밀명소 ${found}/${total}`;
  }

  _renderSpotsModal() {
    const buddySpecs = this.creaturesMgr ? this.creaturesMgr.getSanctuaryBuddySpecs(6) : [];
    const sanctBadgeEl = document.getElementById('spots-sanctuary-buddy-badge');
    const sanctVisitorsEl = document.getElementById('spots-sanctuary-visitors');
    if (sanctBadgeEl) {
      sanctBadgeEl.textContent = buddySpecs.length > 0
        ? `마실 ${buddySpecs.length}마리`
        : '마실 대기';
    }
    if (sanctVisitorsEl) {
      if (buddySpecs.length > 0) {
        const previewNames = buddySpecs.slice(0, 2).map(s => s.name).join(' · ');
        const extra = buddySpecs.length > 2 ? ` 외 ${buddySpecs.length - 2}` : '';
        sanctVisitorsEl.textContent = `🌊 마실 온 친구 · ${previewNames}${extra}`;
      } else {
        sanctVisitorsEl.textContent = '🌊 친해진 단짝 생물이 물가로 마실 와요';
      }
    }

    const listEl = document.getElementById('spots-list');
    if (!listEl || !this.world || !Array.isArray(this.world.secretSpots)) return;
    listEl.innerHTML = '';

    const spotDetails = {
      coral_garden: {
        summary: '윤슬이 내리는 파스텔 산호 화원과 진주 조개 정원',
        creatures: '백설 흰동가리 · 벚꽃 돌고래 · 태양 개복치'
      },
      blue_cave: {
        summary: '달빛 백옥 열주와 크리스탈 궁륭의 수중 신전',
        creatures: '달빛 수정 문어 · 유리 나비고기 · 일각고래'
      },
      kelp_forest: {
        summary: '수중 세계수와 비취 수련 성소가 숨 쉬는 감태 숲',
        creatures: '알비노 바다거북 · 에메랄드 잎사귀 해룡'
      },
      sea_of_light: {
        summary: '성운 수정 대첨탑과 여왕 해파리의 심해 은하',
        creatures: '무지개 수호고래 · 오로라 만타 · 여왕해파리'
      }
    };

    this.world.secretSpots.forEach(spot => {
      const visited = this.visitedSpots.includes(spot.id);
      const isCurrent = this.activeSpace === spot.id;
      const card = document.createElement('div');
      card.className = 'spot-item-card' + (visited ? ' visited' : '') + (isCurrent ? ' current-spot' : '');

      const info = document.createElement('div');
      info.className = 'spot-item-info';

      const head = document.createElement('div');
      head.className = 'spot-item-title-row';
      const title = document.createElement('strong');
      title.className = 'title-font';
      title.textContent = `${spot.icon} ${spot.title || spot.name || ''}`;
      const pill = document.createElement('span');
      pill.className = 'spot-visit-pill title-font' + ((visited || isCurrent) ? ' done' : '');
      pill.textContent = isCurrent ? '현재 위치' : (visited ? '발견 ✓' : '비밀 명소');
      head.appendChild(title);
      head.appendChild(pill);

      const detail = spotDetails[spot.id];
      const desc = document.createElement('p');
      desc.textContent = (detail && detail.summary) || spot.shortDesc || '';

      info.appendChild(head);
      info.appendChild(desc);

      const creatureLine = (detail && detail.creatures) || spot.featuredSpecies || '';
      if (creatureLine) {
        const meta = document.createElement('span');
        meta.className = 'spot-item-meta';
        meta.textContent = `✦ ${creatureLine}`;
        info.appendChild(meta);
      }

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'spot-go-btn title-font';
      goBtn.textContent = isCurrent ? '바다로' : '입장';
      goBtn.addEventListener('click', () => {
        if (this.activeSpace === spot.id) {
          const modal = document.getElementById('spots-modal');
          if (modal) modal.classList.add('hidden');
          this.returnToPublicOcean(false);
        } else {
          this.visitSecretSpot(spot.id);
        }
      });

      card.appendChild(info);
      card.appendChild(goBtn);
      listEl.appendChild(card);
    });
  }

  visitSecretSpot(spotId) {
    if (!this.world || !Array.isArray(this.world.secretSpots)) return;
    const spot = this.world.secretSpots.find(s => s.id === spotId);
    if (!spot) return;

    if (this.isWardrobeOpen) this.closeWardrobe();
    if (this.isChillMode) this.toggleChillMode(false);
    this._standUpFromHotSpring(false);
    if (this.isLyingOnTowel) this.toggleBeachTowelRest(true, true);
    this.swimTogetherSession = null;
    this.closeCreatureObservePanel();
    this.closeDiverCardPopover();

    ['spots-modal', 'sanctuary-modal', 'book-modal', 'admin-shell-modal', 'sound-mixer-modal', 'friends-modal', 'account-modal', 'photo-modal', 'shell-write-modal', 'shell-read-modal', 'shell-pickup-confirm-modal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });

    this.sound.ensureReady();
    this._syncSoundButton();

    this._setSpaceVisibility(spot.id);
    this._setWaterState('underwater');
    this._syncDiveDockLabels();

    const ep = spot.entryPos || { x: 0.0, y: spot.y + 4.5, z: 9.2 };
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerPos.set(ep.x, ep.y, ep.z);
    this.swimDepthOffset = ep.y;
    this.playerRotY = Math.PI;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;

    const camDist = this._isMobileLayout() ? 10.6 : 9.4;
    this.controls.target.set(0, ep.y + 0.90, 0.8);
    this.controls.setOrbitState(0.0, 1.18, camDist, true);
    this._triggerSmoothSceneTransition(0.90, -0.04);

    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));

    this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');
    this._updateSecretSpotDiscovery(0.016, true);

    // 독립 신비 공간에 함께 있는 배경 다이버들은 말풍선 없이 손인사 모션만 연출
    const divers = this.realmNpcs[spot.id] || [];
    divers.forEach((npc, idx) => {
      setTimeout(() => {
        if (this.activeSpace !== spot.id || !npc || !npc.char) return;
        npc.char.triggerWave(2.2);
      }, 480 + idx * 520);
    });
  }

  _getCreatureReachDist(creature) {
    const scale = (creature && creature.spec && creature.spec.sizeScale) || 1.0;
    return Math.max(7.2, 5.4 + scale * 1.85);
  }

  _faceCreatureSmoothly(creature, alpha = 1.0) {
    if (!creature || !creature.root || !this.playerPos || this.isPlayerResting || this.isLyingOnTowel) return;
    const dx = creature.root.position.x - this.playerPos.x;
    const dz = creature.root.position.z - this.playerPos.z;
    if (dx * dx + dz * dz < 0.001) return;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - this.playerRotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.playerRotY += diff * Math.min(1, alpha);
    if (this.player && this.player.group) {
      this.player.group.rotation.y = this.playerRotY;
    }
  }

  _isLandInteractableShape(shape) {
    return shape === 'crab' || shape === 'penguin';
  }

  petObservedCreature() {
    if (!this.observingCreature || this.activeSpace !== 'public') return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    if (this.waterState === 'land' && !this._isLandInteractableShape(c.spec.shape)) {
      this.sound.playPop();
      return;
    }
    const isBuddy = Boolean(this.creaturesMgr && this.creaturesMgr.buddyCreature === c);
    const dist = this.playerPos ? c.root.position.distanceTo(this.playerPos) : 0;
    const reachDist = this._getCreatureReachDist(c);
    if (!isBuddy && dist > reachDist + 2.5 && this.waterState !== 'land') {
      this.sound.playPop();
      if (this.creaturesMgr && c.root) {
        this.creaturesMgr.spawnHeartBubbles(c.root.position, 6, true);
      }
      this._startApproachCreature(c, 'pet');
      return;
    }
    this._faceCreatureSmoothly(c, 1.0);
    if (this.creaturesMgr && typeof this.creaturesMgr.spawnEmoteVFX === 'function' && c.root) {
      this.creaturesMgr.spawnEmoteVFX('heart', c.root.position, this.playerRotY || 0, true);
    }
    const res = this.creaturesMgr.touchCreature(c);
    this._handleCreatureInteractionResult(res, 'pet');
    this._broadcastCreatureAction('pet', c);
  }

  _startApproachCreature(creature, pendingAction = null) {
    if (!creature || !creature.root || !this.playerPos || this.activeSpace !== 'public') return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.openCreatureObservePanel(creature);

    // 단짝 물고기(buddyCreature)는 이미 내 옆을 동행하므로 서로의 옆구리를 쫓으며 무한 회전하지 않도록 추적 이동 금지!
    if (this.creaturesMgr && this.creaturesMgr.buddyCreature === creature) {
      this.approachingCreature = null;
      this.followingCreature = null;
      this._pendingFollowAction = null;
      this.targetWalkPoint = null;
      this._syncObservePanelUI();
      if (pendingAction === 'pet') {
        this.petObservedCreature();
      } else if (pendingAction === 'gift') {
        this.giftTreasureToObservedCreature();
      }
      return;
    }

    this.approachingCreature = creature;
    this.followingCreature = creature;
    this._pendingFollowAction = pendingAction;

    const cPos = creature.root.position;
    const cYaw = creature.root.rotation.y || 0;
    const rx = Math.cos(cYaw);
    const rz = -Math.sin(cYaw);
    const relDot = (this.playerPos.x - cPos.x) * rx + (this.playerPos.z - cPos.z) * rz;
    this._followSide = relDot >= 0 ? 1 : -1;

    if (this.waterState === 'surface' && cPos.y < -1.35 && !creature.isStaticCoral) {
      this.swimDepthOffset = Math.max(-28.0, Math.min(-1.6, cPos.y));
      this._setWaterState('underwater');
    } else if (this.waterState === 'underwater') {
      const gY = this.world.getGroundHeight(cPos.x, cPos.z);
      this.swimDepthOffset = Math.max(gY + 0.85, Math.min(-0.75, cPos.y));
    }

    this.targetWalkPoint = null;
    this._syncObservePanelUI();
    this._flushOnlinePoseNow();
  }

  // 바다유리 · 무지개 자개 · 별모래 · 황금 보석모둠상자 · 대왕 진주조개 클릭 시 해당 위치(수심 포함)로 다가가서 보물을 얻도록 유도
  _startApproachTreasure(targetInfo) {
    if (!targetInfo || !this.playerPos || !this.world || this.activeSpace !== 'public') return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    const THREE = window.THREE;

    this.approachingCreature = null;
    this.followingCreature = null;
    this._pendingFollowAction = null;
    this.approachingTreasure = targetInfo;

    const pos = targetInfo.type === 'node'
      ? targetInfo.node.group.position
      : targetInfo.prop.group.position;

    this.targetWalkPoint = new THREE.Vector3(pos.x, pos.y, pos.z);

    if (pos.y < -0.75) {
      const gY = this.world.getGroundHeight(pos.x, pos.z);
      const targetDepth = Math.max(gY + 0.65, Math.min(-0.65, pos.y + 0.35));
      this._manualDepthHoldUntil = performance.now() * 0.001 + 6.0;
      this.swimDepthOffset = targetDepth;
      if (this.waterState === 'surface') {
        this._setWaterState('underwater');
      }
    }

    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playPop();
    }
    if (this.clickMarker) {
      this.clickMarker.position.set(pos.x, pos.y + 0.12, pos.z);
      this.clickMarker.visible = true;
      this.clickMarkerLife = 1.25;
    }
  }

  _triggerInteractivePropReward(prop) {
    if (!prop || !prop.group) return;
    prop.openTimer = 4.2;
    if (this.player) this.player.triggerHappy(2.2);

    if (prop.type === 'chest') {
      if ((prop.rewardCooldown || 0) <= 0) {
        prop.rewardCooldown = 45.0;
        const lockedItem = TREASURE_CRAFT_ITEMS.find(it => !this.unlockedCraftIds.includes(it.id));
        const gemAmt = lockedItem ? 5 : 8;
        if (lockedItem) {
          this.unlockedCraftIds.push(lockedItem.id);
          this._refreshWardrobeLocks();
        }
        // 상단 텍스트 토스트 없이 효과음 + 왼쪽 보물 카운터 숫자 튀는 효과로 3종 보석 지급
        this.addTreasure('seaglass', gemAmt, true);
        this.addTreasure('pearl', gemAmt, true);
        this.addTreasure('starsand', gemAmt, false);

        this.sound.playBubbleRing(prop.group.position);
        this.creaturesMgr.spawnBubbleRing(prop.group.position, true);
        this.creaturesMgr.spawnHeartBubbles(prop.group.position, 16, true);
      } else {
        this.sound.playFishTouch(prop.group.position);
        this.creaturesMgr.spawnHeartBubbles(prop.group.position, 8, true);
      }
      return;
    }

    this.creaturesMgr.spawnHeartBubbles(prop.group.position, 10, true);
    if (this.propRewardCooldown <= 0) {
      this.propRewardCooldown = 8.0;
      this.addTreasure('pearl', 2, false);
    } else {
      this.sound.playFishTouch(prop.group.position);
    }
  }

  _getBehaviorLabelText(creature) {
    if (!creature) return '';
    if (this.swimTogetherSession && this.swimTogetherSession.creature === creature) {
      return `🏊 나란히 함께 유영 중 (${Math.max(1, Math.ceil(this.swimTogetherSession.remainSec))}초 남음)`;
    }
    if (this.creaturesMgr && this.creaturesMgr.buddyCreature === creature) {
      return '💕 내 곁을 든든히 동행하는 단짝 친구';
    }
    if (this.followingCreature === creature && !creature.isStaticCoral) return '🏊 내가 물고기를 따라 헤엄치는 중';
    if (this.approachingCreature === creature) return '🏊 가까이 헤엄쳐 다가가는 중';
    if (this.waterState === 'land' && !this._isLandInteractableShape(creature.spec.shape)) return '🌊 바닷속에 잠수하면 교감할 수 있어요';
    if (creature.isStaticCoral) return '🪸 제자리에서 살랑이는 산호';
    if (this.creaturesMgr && this.creaturesMgr.buddyCreature === creature) return '💞 내 곁을 따라오는 단짝';
    const b = creature.aiBehavior || 'cruising';
    if (b === 'peeking_shore') return '🫧 물가 위로 고개 내밀고 인사 중';
    if (b === 'sanctuary_visit') return '🏖️ 내 아지트 에메랄드 물가 마실 중';
    if (b === 'swimming_together') return '🏊 나와 함께 바닷속을 유영 중';
    if (b === 'hiding_burrow') return '🏺 바위굴·모래 은신처에 몸을 숨긴 중';
    if (b === 'kelp_gathering') return '🌿 살랑이는 해초숲 사이에 모여 노는 중';
    if (b === 'coral_gathering') return '🪸 알록달록 산호 꽃밭에 모여 노는 중';
    if (b === 'resting') return '🪸 산호 품에서 평화롭게 쉬는 중';
    if (b === 'schooling') return '🐟 친구들과 떼 지어 이동 중';
    return '🌊 바닷속을 유유히 헤엄치는 중';
  }

  openCreatureObservePanel(creature) {
    if (!creature || this.activeSpace !== 'public' || creature.isAmbientRealmCreature) return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.observingCreature = creature;
    this.creaturesMgr.metMap[creature.speciesId] = true;
    const panel = document.getElementById('creature-observe-panel');
    if (panel) panel.classList.remove('hidden');
    document.body.classList.add('observe-panel-open');
    this._syncObservePanelUI();
    this._updateHotSpringContextBtn();
  }

  closeCreatureObservePanel(stopSwim = false) {
    this.observingCreature = null;
    this._pendingFollowAction = null;
    if (stopSwim || !this.swimTogetherSession) {
      this.approachingCreature = null;
      this.followingCreature = null;
      this.swimTogetherSession = null;
    }
    const panel = document.getElementById('creature-observe-panel');
    if (panel) panel.classList.add('hidden');
    document.body.classList.remove('observe-panel-open');
    this._updateHotSpringContextBtn();
    this._flushOnlinePoseNow();
  }

  _syncObservePanelUI() {
    const panel = document.getElementById('creature-observe-panel');
    if (!panel || !this.observingCreature) return;

    const c = this.observingCreature;
    const spec = c.spec;
    const aff = Math.floor(this.creaturesMgr.getAffinity(spec.id));
    const maxAff = this.creaturesMgr.getMaxAffinity(spec);
    const pct = Math.min(100, Math.round((aff / Math.max(1, maxAff)) * 100));
    const discovered = this.creaturesMgr.isSpeciesDiscovered(spec.id);
    const isBuddy = Boolean(!spec.isStaticCoral && this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId === spec.id);
    const rules = (window.Game && window.Game.AFFINITY_RULES) || {};
    const petGain = rules.petGain || 1;
    const swimGain = rules.swimTogetherGain || 10;
    const giftGain = rules.giftGain || 30;
    const giftCost = rules.giftCost || 30;
    const isSwimmingWithThis = Boolean(this.swimTogetherSession && this.swimTogetherSession.creature === c);

    const rarityBadge = document.getElementById('obs-rarity-badge');
    const nameEl = document.getElementById('obs-fish-name');
    const behEl = document.getElementById('obs-behavior-tag');
    const fillEl = document.getElementById('obs-affinity-fill');
    const affTextEl = document.getElementById('obs-affinity-text');
    const descEl = document.getElementById('obs-fish-desc');
    const petBtn = document.getElementById('obs-pet-btn');
    const swimBtn = document.getElementById('obs-swim-btn');
    const giftBtn = document.getElementById('obs-gift-btn');
    const buddyBtn = document.getElementById('obs-buddy-btn');

    if (rarityBadge) {
      rarityBadge.className = `obs-rarity-badge title-font rarity-${spec.rarity || 'common'}`;
      rarityBadge.textContent = spec.rarityLabel || '일반';
    }
    if (nameEl) {
      nameEl.textContent = `${spec.icon} ${spec.name}`;
    }
    if (behEl) {
      behEl.textContent = this._getBehaviorLabelText(c);
    }
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
    }
    if (affTextEl) {
      affTextEl.textContent = discovered
        ? `${maxAff}/${maxAff} ✓`
        : `${aff}/${maxAff}`;
    }
    if (descEl) {
      if (discovered && spec.eduDesc) {
        descEl.textContent = spec.eduDesc;
        descEl.classList.remove('hidden');
      } else {
        descEl.textContent = '';
        descEl.classList.add('hidden');
      }
    }
    const actionRow = document.getElementById('obs-action-row');
    if (actionRow) {
      actionRow.classList.toggle('coral-two-cols', Boolean(spec.isStaticCoral));
    }
    if (petBtn) {
      petBtn.innerHTML = `<span class="obs-btn-main">🤲 쓰다듬기</span><span class="obs-btn-sub">+${petGain}</span>`;
    }
    if (swimBtn) {
      if (spec.isStaticCoral) {
        swimBtn.classList.add('hidden');
      } else {
        swimBtn.classList.remove('hidden');
        swimBtn.classList.toggle('active', isSwimmingWithThis);
        if (isSwimmingWithThis) {
          const rem = Math.max(1, Math.ceil(this.swimTogetherSession.remainSec));
          swimBtn.innerHTML = `<span class="obs-btn-main">🏊 유영 ${rem}초</span><span class="obs-btn-sub">+${swimGain}</span>`;
        } else {
          swimBtn.innerHTML = `<span class="obs-btn-main">🏊 함께유영</span><span class="obs-btn-sub">+${swimGain}</span>`;
        }
      }
    }
    if (giftBtn) {
      const seaglassCount = this.treasures.seaglass || 0;
      if (this._giftBtnFlashTimer) {
        // 부족 안내 깜빡임 유지
      } else if (discovered) {
        giftBtn.innerHTML = `<span class="obs-btn-main">💖 교감완료</span>`;
        giftBtn.style.opacity = '0.58';
      } else {
        giftBtn.innerHTML = `<span class="obs-btn-main">💎 선물(${giftCost})</span><span class="obs-btn-sub">+${giftGain}</span>`;
        giftBtn.style.opacity = seaglassCount >= giftCost ? '1' : '0.64';
      }
    }
    if (buddyBtn) {
      if (discovered && !spec.isStaticCoral) {
        buddyBtn.classList.remove('hidden');
        buddyBtn.classList.toggle('dismiss', isBuddy);
        buddyBtn.textContent = isBuddy ? '👋 보내기' : '💕 단짝';
      } else {
        buddyBtn.classList.add('hidden');
        buddyBtn.classList.remove('dismiss');
      }
    }
  }

  startSwimTogetherWithObservedCreature() {
    if (!this.observingCreature || this.activeSpace !== 'public') return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    const spec = c.spec;
    if (spec.isStaticCoral) {
      this.sound.playPop();
      return;
    }

    if (this.waterState === 'land') {
      this.sound.playPop();
      return;
    }

    if (this.isPlayerResting) {
      this._standUpFromHotSpring(false);
    }

    if (this.swimTogetherSession && this.swimTogetherSession.creature === c) {
      this.swimTogetherSession = null;
      this.followingCreature = null;
      this.approachingCreature = null;
      this.sound.playPop();
      this._syncObservePanelUI();
      this._flushOnlinePoseNow();
      return;
    }

    const isBuddy = Boolean(this.creaturesMgr && this.creaturesMgr.buddyCreature === c);
    if (this.waterState === 'surface' && !isBuddy && c.root.position.y < -1.0) {
      const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      this.swimDepthOffset = Math.max(gY + 0.85, Math.min(-1.6, c.root.position.y));
      this._setWaterState('underwater');
    }

    // 내가 있던 위치·수심에서 바로 함께 유영을 시작하도록 기준 수심 및 궤도 동기화!
    const curStartDepth = this.waterState === 'underwater'
      ? (this.playerPos ? this.playerPos.y : this.swimDepthOffset)
      : -0.68;
    c._swimStartDepth = curStartDepth;
    c.baseDepth = curStartDepth;
    c._hasSwumWithPlayer = true;
    if (this.waterState === 'underwater') {
      this.swimDepthOffset = curStartDepth;
    }

    if (this.playerPos && c.root) {
      if (isBuddy) {
        const curDist = Math.hypot(c.root.position.x - this.playerPos.x, c.root.position.z - this.playerPos.z);
        if (curDist > 3.6 || c.penguinOnIce) {
          const pYaw = this.playerRotY || 0;
          const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;
          const sideDist = Math.max(1.38, 1.08 + sizeScale * 0.62);
          const startX = this.playerPos.x + Math.cos(pYaw) * sideDist;
          const startZ = this.playerPos.z - Math.sin(pYaw) * sideDist;
          const gY = this.world.getGroundHeight(startX, startZ);
          const startY = this.waterState === 'surface'
            ? Math.max(gY + 0.58, -0.62)
            : Math.min(-0.82, Math.max(gY + 0.68, curStartDepth));
          c.root.position.set(startX, startY, startZ);
          c.root.rotation.y = pYaw;
        }
      }
      if (c.spec && c.spec.shape !== 'penguin') {
        c.centerOffset = null;
        c.burrowAnchor = null;
        c.kelpClusterAnchor = null;
        c.coralClusterAnchor = null;
        c.restAnchor = null;
      }
      if (c.schoolLeader) {
        c.schoolLeader = null;
      }
      const ox = c.centerOffset ? c.centerOffset.x : 0;
      const oz = c.centerOffset ? c.centerOffset.z : 0;
      const rx = c.root.position.x - ox;
      const rz = c.root.position.z - oz;
      if (rx * rx + rz * rz > 1.0) {
        c.angle = Math.atan2(rz, rx);
        c._needsOrbitSyncFromPos = true;
        c._needsAngleOffsetSync = true;
      }
      c._wasDisplaced = false;
    }

    const rules = (window.Game && window.Game.AFFINITY_RULES) || {};
    const dur = rules.swimTogetherDurationSec || 5.5;
    this.approachingCreature = c;
    this.followingCreature = c;
    this.targetWalkPoint = null;
    this._faceCreatureSmoothly(c, 1.0);

    this.swimTogetherSession = {
      creature: c,
      remainSec: dur,
      totalSec: dur,
      startDepth: curStartDepth,
      turnDir: Math.random() > 0.5 ? 1 : -1
    };

    if (typeof this.sound.playSwimTogetherStart === 'function') {
      this.sound.playSwimTogetherStart(c.root.position);
    } else {
      this.sound.playBubbleRing(c.root.position);
    }
    this.creaturesMgr.spawnBubbleRing(c.root.position, true);
    this._syncObservePanelUI();
    this._flushOnlinePoseNow();
  }

  giftTreasureToObservedCreature() {
    if (!this.observingCreature || this.activeSpace !== 'public') return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    const spec = c.spec;

    if (this.waterState === 'land' && !this._isLandInteractableShape(spec.shape)) {
      this.sound.playPop();
      return;
    }

    const isBuddy = Boolean(this.creaturesMgr && this.creaturesMgr.buddyCreature === c);
    const dist = this.playerPos ? c.root.position.distanceTo(this.playerPos) : 0;
    const reachDist = this._getCreatureReachDist(c);
    if (!isBuddy && dist > reachDist + 3.5 && this.waterState !== 'land') {
      this.sound.playPop();
      this._startApproachCreature(c, 'gift');
      return;
    }

    if (this.creaturesMgr.isSpeciesDiscovered(spec.id)) {
      this.sound.playPop();
      this.creaturesMgr.spawnHeartBubbles(c.root.position, 8, true);
      return;
    }

    const rules = (window.Game && window.Game.AFFINITY_RULES) || {};
    const giftGain = rules.giftGain || 30;
    const giftCost = rules.giftCost || 30;
    const seaglassCount = this.treasures.seaglass || 0;
    if (seaglassCount < giftCost) {
      this.sound.playPop();
      const giftBtn = document.getElementById('obs-gift-btn');
      if (giftBtn) {
        if (this._giftBtnFlashTimer) clearTimeout(this._giftBtnFlashTimer);
        giftBtn.innerHTML = `<span class="obs-btn-main">💎 부족(${seaglassCount}/${giftCost})</span>`;
        this._giftBtnFlashTimer = setTimeout(() => {
          this._giftBtnFlashTimer = null;
          this._syncObservePanelUI();
        }, 1400);
      }
      return;
    }

    this._faceCreatureSmoothly(c, 1.0);
    this.treasures.seaglass = Math.max(0, seaglassCount - giftCost);
    this._syncTreasureHudUI();
    const sgEl = document.getElementById('count-seaglass');
    if (sgEl) sgEl.textContent = String(this.treasures.seaglass);
    this.creaturesMgr.spawnBubbleRing(c.root.position, true);
    const res = this.creaturesMgr.addAffinity(c, giftGain, { incrementInteraction: true, heartCount: 14 });
    this._handleCreatureInteractionResult(res, 'gift', `영롱 바다유리 ${giftCost}개`);
    this._broadcastCreatureAction('gift', c);
  }

  _handleCreatureInteractionResult(res, source = 'touch', giftLabel = '') {
    if (!res) return;
    const { isDiscovered, justDiscovered, isBuddy, becameBuddyJustNow, tooFast } = res;
    const isActiveSwimPartner = Boolean(this.swimTogetherSession && this.swimTogetherSession.creature === this.followingCreature);
    if (!isActiveSwimPartner && (isBuddy || becameBuddyJustNow || (this.creaturesMgr && this.followingCreature === this.creaturesMgr.buddyCreature))) {
      this.followingCreature = null;
      this.approachingCreature = null;
      this._pendingFollowAction = null;
    }
    const worldPos = (this.observingCreature && this.observingCreature.root) ? this.observingCreature.root.position : this.playerPos;

    this._syncActiveBuddyChipUI();
    this._updateBookBadge();
    this._saveUserProfile();
    this._syncObservePanelUI();

    if (tooFast && !isDiscovered) {
      this.sound.playPop();
      this.player.triggerHappy(1.2);
      if (worldPos) {
        this.creaturesMgr.spawnHeartBubbles(worldPos, 6, true);
      }
      return;
    }

    if (justDiscovered) {
      if (this.sound && typeof this.sound.playAffinityGain === 'function') {
        this.sound.playAffinityGain(true, worldPos);
      } else {
        this.sound.playBubbleRing(worldPos);
      }
      this.player.triggerWave(2.2);
      return;
    }

    if (!isDiscovered) {
      if (source === 'pet' || source === 'touch') {
        this.sound.playFishTouch(worldPos);
      } else if (this.sound && typeof this.sound.playAffinityGain === 'function') {
        this.sound.playAffinityGain(false, worldPos);
      } else {
        this.sound.playFishTouch(worldPos);
      }
      this.player.triggerHappy(1.6);
      return;
    }

    this.sound.playFishTouch(worldPos);
    this.player.triggerHappy(1.6);
  }

  _handlePassiveAffinityDiscovery(res) {
    if (!res || !res.justDiscovered) return;
    this._syncActiveBuddyChipUI();
    this._updateBookBadge();
    this._saveUserProfile();
    this._syncObservePanelUI();
    if (this.sound && typeof this.sound.playAffinityGain === 'function') {
      this.sound.playAffinityGain(true, this.playerPos);
    }
  }

  _updateObserveMode(dt) {
    if (this.activeSpace !== 'public') {
      if (this.observingCreature) this.closeCreatureObservePanel();
      return;
    }

    // '함께 유영하기 (+10)' 진행 업데이트: 정해진 시간 동안 수면·수중 전환에도 끊기지 않고 유영한 뒤 깔끔하게 완료!
    if (this.swimTogetherSession) {
      const sess = this.swimTogetherSession;
      const sc = sess.creature;
      if (!sc || !sc.root || this.waterState === 'land' || this.isWardrobeOpen) {
        this.swimTogetherSession = null;
        this._isClimbingIcebergWithPenguin = false;
        this._syncObservePanelUI();
      } else {
        sess.remainSec -= dt;
        this._isClimbingIcebergWithPenguin = false;
        if (!this.followingCreature) {
          this.followingCreature = sc;
        }
        const nowSwimSec = performance.now() * 0.001;
        if (this.waterState === 'underwater' && (!this._manualDepthHoldUntil || nowSwimSec >= this._manualDepthHoldUntil)) {
          const gY = this.world.getGroundHeight(sc.root.position.x, sc.root.position.z);
          const refDepth = Number.isFinite(sess.startDepth) ? sess.startDepth : sc.root.position.y;
          const desiredDepth = Math.max(gY + 0.85, Math.min(-0.82, refDepth));
          this.swimDepthOffset += (desiredDepth - this.swimDepthOffset) * Math.min(1, dt * 6.5);
        } else if (this.waterState === 'underwater' && this.playerPos) {
          sess.startDepth = this.playerPos.y;
          sc._swimStartDepth = this.playerPos.y;
        }

        if (sess.remainSec <= 0) {
          this.swimTogetherSession = null;
          // 유영 종료 직후 생물이 원래 서식지·군집·심해 궤도로 튕겨 나가 사라지지 않고 현재 위치·수심에서 자연스럽게 유영을 이어가도록 동기화!
          if (sc && sc.root) {
            sc._hasSwumWithPlayer = true;
            sc._buddyFollowYaw = sc.root.rotation.y;
            sc.root.visible = true;
            sc._simActive = true;
            if (sc.spec && sc.spec.shape !== 'penguin') {
              sc.centerOffset = null;
              sc.burrowAnchor = null;
              sc.kelpClusterAnchor = null;
              sc.coralClusterAnchor = null;
              sc.restAnchor = null;
            }
            if (sc.schoolLeader) {
              sc.schoolLeader = null;
            }
            sc._wasDisplaced = false;
          }
          // 5.5초 친밀도 보너스 획득 후에도 조이스틱을 움직이거나 창을 닫기 전까지는 물고기 곁을 계속 나란히 유영! (단짝은 플레이어를 따라오므로 제외)
          const isBuddyNow = Boolean(this.creaturesMgr && this.creaturesMgr.buddyCreature === sc);
          this.followingCreature = isBuddyNow ? null : sc;
          this.approachingCreature = null;
          const swimGain = (window.Game && window.Game.AFFINITY_RULES && window.Game.AFFINITY_RULES.swimTogetherGain) || 10;
          this.creaturesMgr.spawnBubbleRing(sc.root.position, true);
          const res = this.creaturesMgr.addAffinity(sc, swimGain, { incrementInteraction: true, heartCount: 10 });
          this._handleCreatureInteractionResult(res, 'swim');
          this._syncObservePanelUI();
          this._flushOnlinePoseNow();
        } else if (this.observingCreature === sc) {
          this._syncObservePanelUI();
        }
      }
    }

    if (!this.observingCreature) return;
    const c = this.observingCreature;
    if (!c.root || c._simActive === false || this.isWardrobeOpen) {
      this.closeCreatureObservePanel();
      return;
    }
    c.root.visible = true;

    const dist = this.playerPos ? c.root.position.distanceTo(this.playerPos) : 0;
    const horizDist = this.playerPos ? Math.hypot(c.root.position.x - this.playerPos.x, c.root.position.z - this.playerPos.z) : 0;
    const reachDist = this._getCreatureReachDist(c);

    // 물고기를 클릭하면 물고기가 내게 오는 것이 아니라, 내가 물고기를 따라 헤엄치며 교감!
    if ((this.followingCreature === c || this.approachingCreature === c) && this.waterState !== 'land') {
      const cPos = c.root.position;
      const nowSec = performance.now() * 0.001;
      const isInSwimSession = Boolean(this.swimTogetherSession && this.swimTogetherSession.creature === c);
      if (!isInSwimSession && this.waterState === 'underwater' && (!this._manualDepthHoldUntil || nowSec >= this._manualDepthHoldUntil)) {
        const gY = this.world.getGroundHeight(cPos.x, cPos.z);
        const desiredDepth = Math.max(gY + 0.85, Math.min(-0.72, cPos.y));
        this.swimDepthOffset += (desiredDepth - this.swimDepthOffset) * Math.min(1, dt * 4.2);
      }

      if (c.isStaticCoral) {
        if (dist <= reachDist * 0.92) {
          this.approachingCreature = null;
          this.followingCreature = null;
          this.targetWalkPoint = null;
          this.playerVelX *= 0.3;
          this.playerVelZ *= 0.3;
          this._faceCreatureSmoothly(c, 1.0);
          if (this._pendingFollowAction === 'pet') {
            this._pendingFollowAction = null;
            const res = this.creaturesMgr.touchCreature(c);
            this._handleCreatureInteractionResult(res, 'pet');
            this._broadcastCreatureAction('pet', c);
          } else if (this._pendingFollowAction === 'gift') {
            this._pendingFollowAction = null;
            this.giftTreasureToObservedCreature();
          }
        }
      } else if (dist <= reachDist * 0.96 && this._pendingFollowAction) {
        const act = this._pendingFollowAction;
        this._pendingFollowAction = null;
        if (act === 'pet') {
          const res = this.creaturesMgr.touchCreature(c);
          this._handleCreatureInteractionResult(res, 'pet');
          this._broadcastCreatureAction('pet', c);
        } else if (act === 'gift') {
          this.giftTreasureToObservedCreature();
        }
      }
    } else if (
      this.waterState !== 'land' &&
      (!this.swimTogetherSession || this.swimTogetherSession.creature !== c) &&
      (this.waterState === 'surface' ? horizDist : dist) > Math.max(36.0, reachDist + 18.0)
    ) {
      this.closeCreatureObservePanel();
      return;
    }

    this._obsUiRefreshAcc = (this._obsUiRefreshAcc || 0) + dt;
    if (this._obsUiRefreshAcc >= 0.22) {
      this._obsUiRefreshAcc = 0;
      this._syncObservePanelUI();
    }
  }

  _updateSecretSpotDiscovery(dt, forceBanner = false) {
    const bannerEl = this._spotBannerEl || (this._spotBannerEl = document.getElementById('spot-discovery-banner'));
    if (bannerEl && !bannerEl.classList.contains('hidden')) {
      bannerEl.classList.add('hidden');
    }
    this.spotBannerTimer = 0;

    if (!this.world || typeof this.world.getSecretSpotAt !== 'function' || !this.playerPos) return;
    const spot = this.waterState === 'underwater'
      ? this.world.getSecretSpotAt(this.playerPos.x, this.playerPos.z)
      : null;

    const nextSpotId = spot ? spot.id : null;
    if (nextSpotId !== this.currentSecretSpotId || forceBanner) {
      this.currentSecretSpotId = nextSpotId;
      if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
        this.sound.setSecretSpotAudio(nextSpotId);
      }

      if (spot) {
        const isFirstVisit = !this.visitedSpots.includes(spot.id);
        if (isFirstVisit) {
          this.visitedSpots.push(spot.id);
          this._refreshSpotsButtonLabel();
          this._saveUserProfile();
          if (this.sound) this.sound.playTreasureChime(this.playerPos);
        } else if (this.sound) {
          this.sound.playSoftBubble(0.10, this.playerPos);
        }
      }
    }
  }

  _setupControlsAndEvents() {
    const THREE = window.THREE;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    window.addEventListener('resize', () => {
      this._updateCameraProjection();
      if (this.isWardrobeOpen) {
        this._focusCameraForWardrobe(true);
      }
    });

    window.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      this.keys[e.code] = true;

      if (e.code === 'Escape' && this.isChillMode) {
        this.toggleChillMode(false);
      }
      if (
        !this.isWardrobeOpen &&
        this.isPlayerResting &&
        (e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyR')
      ) {
        e.preventDefault();
        this._standUpFromHotSpring(true);
        return;
      }
      if (e.code === 'Space' && !this.isWardrobeOpen) {
        e.preventDefault();
        this.toggleDiveAction();
      }
      if (!this.isWardrobeOpen && this.waterState === 'land') {
        if (this.activeSpace === 'my_sanctuary') {
          if (!this.isSanctuaryDecorating && e.code === 'KeyR') {
            this.sitAtSanctuarySeat(this._nearSanctuaryRestTarget);
          }
          return;
        }
        if (e.code === 'KeyF') {
          this.dropShellOrnamentAtPlayer();
        } else if (e.code === 'KeyG') {
          this.pickupNearbyShellAtPlayer();
        } else if (e.code === 'KeyR') {
          this.toggleBeachTowelRest();
        }
      }
    });

    window.addEventListener('keyup', e => {
      this.keys[e.code] = false;
    });

    const dom = this.renderer.domElement;

    const raycastSanctuarySandPoint = (clientX, clientY) => {
      this.pointer.x = (clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const fp = this.world ? this.world.pickRealmFloorPoint(this.raycaster) : null;
      if (fp) return fp;
      const ray = this.raycaster.ray;
      if (Math.abs(ray.direction.y) > 0.0001) {
        const t = (0.35 - ray.origin.y) / ray.direction.y;
        if (t > 0 && t < 85) {
          return new THREE.Vector3(
            ray.origin.x + ray.direction.x * t,
            0.35,
            ray.origin.z + ray.direction.z * t
          );
        }
      }
      return null;
    };

    // 말하기 팝오버가 열려 있을 때 바깥 배경을 누르면 깔끔하게 닫힘
    window.addEventListener('pointerdown', e => {
      const talkPop = document.getElementById('quick-talk-popover');
      if (!talkPop || talkPop.classList.contains('hidden')) return;
      const target = e.target;
      if (target && typeof target.closest === 'function') {
        if (target.closest('#quick-talk-popover') || target.closest('#quick-talk-btn')) {
          return;
        }
      }
      this._closeQuickTalkPopover();
    }, true);

    dom.addEventListener('pointerdown', e => {
      downX = e.clientX;
      downY = e.clientY;

      if (
        this.activeSpace === 'my_sanctuary' &&
        this.isSanctuaryDecorating &&
        !this.isWardrobeOpen &&
        !this.isChillMode &&
        e.button !== 2 &&
        this.world
      ) {
        this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hitProp = this.world.pickPlacedSanctuaryDecor(this.raycaster, 48);
        if (hitProp) {
          const sandPt = raycastSanctuarySandPoint(e.clientX, e.clientY);
          const curX = Number.isFinite(hitProp.targetX) ? hitProp.targetX : hitProp.x;
          const curZ = Number.isFinite(hitProp.targetZ) ? hitProp.targetZ : hitProp.z;
          const grabOffsetX = sandPt ? Math.max(-0.85, Math.min(0.85, curX - sandPt.x)) : 0;
          const grabOffsetZ = sandPt ? Math.max(-0.85, Math.min(0.85, curZ - sandPt.z)) : 0;
          this._sanctDragState = {
            pointerId: e.pointerId,
            prop: hitProp,
            startX: e.clientX,
            startY: e.clientY,
            grabOffsetX,
            grabOffsetZ,
            isDragging: false
          };
          if (this.controls && this.controls.ignoredSinglePointers) {
            this.controls.ignoredSinglePointers.add(e.pointerId);
          }
        }
      }
    });

    window.addEventListener('pointermove', e => {
      const st = this._sanctDragState;
      if (!st || e.pointerId !== st.pointerId) return;
      if (this.controls && this.controls.pointers && this.controls.pointers.size >= 2) {
        st.prop._isDragging = false;
        this._sanctDragState = null;
        if (this.world) this.world.clearSanctuaryPlacementRing();
        return;
      }
      const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
      if (!st.isDragging) {
        if (dist < 7) return;
        st.isDragging = true;
        st.prop._isDragging = true;
        if (
          this.isPlayerResting &&
          this.restingAtSanctuary &&
          this.world &&
          this.world.sanctuary &&
          this.world.sanctuary.seat &&
          this.world.sanctuary.seat.itemRef === st.prop
        ) {
          this._standUpFromHotSpring(false);
        }
        this.closeSanctuaryPropPopover(true);
        this.sound.ensureReady();
        this.sound.playPop();
        this._updateHotSpringContextBtn();
      }
      const sandPt = raycastSanctuarySandPoint(e.clientX, e.clientY);
      if (sandPt && this.world) {
        this.world.moveSanctuaryDecor(
          st.prop,
          sandPt.x + st.grabOffsetX,
          sandPt.z + st.grabOffsetZ,
          false,
          true
        );
        this.world.setSanctuaryPlacementRing(st.prop, true);
      }
    });

    const finishSanctuaryPropPointer = (e, cancelled = false) => {
      const st = this._sanctDragState;
      if (!st || e.pointerId !== st.pointerId) return;
      this._sanctDragState = null;
      if (this.controls && this.controls.ignoredSinglePointers) {
        this.controls.ignoredSinglePointers.delete(e.pointerId);
      }
      st.prop._isDragging = false;
      this._justHandledSanctPropAt = performance.now();

      if (cancelled) {
        if (this.world) this.world.clearSanctuaryPlacementRing();
        this._updateHotSpringContextBtn();
        return;
      }

      if (st.isDragging) {
        if (this.world) {
          this.world.clearSanctuaryPlacementRing();
          this.world.refreshSanctuarySeat(st.prop);
        }
        this._updateHotSpringContextBtn();
        this.onSanctuaryDecorsChanged();
        this.sound.ensureReady();
        const fxPos = st.prop.mesh ? st.prop.mesh.position : this.playerPos;
        this.sound.playShellDrop(false, fxPos);
      } else {
        this.sound.ensureReady();
        this._syncSoundButton();
        this.sound.playPop();
        if (this.world) this.world.refreshSanctuarySeat(st.prop);
        if (this.selectedSanctuaryProp === st.prop) {
          this.closeSanctuaryPropPopover();
        } else {
          this.openSanctuaryPropPopover(st.prop);
        }
        this._updateHotSpringContextBtn();
      }
    };

    window.addEventListener('pointerup', e => finishSanctuaryPropPointer(e, false));
    window.addEventListener('pointercancel', e => finishSanctuaryPropPointer(e, true));

    dom.addEventListener('pointerup', e => {
      const dismissedChatThisTap = Boolean(this._dismissedChatOnCanvasDown);
      this._dismissedChatOnCanvasDown = false;
      if (e.button === 2) return;
      if (
        this.activeSpace === 'my_sanctuary' &&
        (this._sanctDragState || (performance.now() - (this._justHandledSanctPropAt || 0) < 120))
      ) {
        return;
      }
      // 카메라 다각도 회전(살짝 각도 조정 포함 및 한 바퀴 돌아 제자리로 온 드래그까지) 후 마우스를 뗄 때는 절대 오작동 이동하지 않도록 분리!
      if (this.controls && typeof this.controls.didGestureOrbit === 'function' && this.controls.didGestureOrbit()) {
        return;
      }
      const tolerance = e.pointerType === 'touch' ? 16 : 11;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > tolerance) return;
      if (this.isWardrobeOpen) return;

      this.sound.ensureReady();
      this._syncSoundButton();

      if (dismissedChatThisTap) {
        return;
      }
      this._closeQuickTalkPopover();
      const socialDockEl = document.getElementById('social-dock');
      const socialMenuBtnEl = document.getElementById('social-menu-btn');
      if (socialDockEl && !socialDockEl.classList.contains('hidden')) {
        socialDockEl.classList.add('hidden');
        document.body.classList.remove('social-open');
        if (socialMenuBtnEl) {
          socialMenuBtnEl.classList.remove('active');
          socialMenuBtnEl.setAttribute('aria-expanded', 'false');
        }
      }

      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // [독립 공간 A] 내 해변 아지트(파라솔·의자·해먹·조개 나만의 작은 모래톱 & 단짝 바다 친구 물가 마실)
      if (this.activeSpace === 'my_sanctuary') {
        // 비꾸미기(자유 산책) 모드에서는 모래톱 위의 의자·해변타올·해먹 클릭을 최우선으로 판별(파라솔·조개·뒤편 물가 친구에게 가려지지 않음!)
        const walkFloorPt = !this.isSanctuaryDecorating ? this.world.pickRealmFloorPoint(this.raycaster) : null;
        if (!this.isSanctuaryDecorating) {
          const clickedDecor = typeof this.world.pickPlacedSanctuaryDecor === 'function'
            ? this.world.pickPlacedSanctuaryDecor(this.raycaster, 48, true)
            : null;
          let clickedRestDesc = (clickedDecor && typeof this.world.getSanctuaryRestDescriptor === 'function')
            ? this.world.getSanctuaryRestDescriptor(clickedDecor)
            : null;
          if (!clickedRestDesc && walkFloorPt && typeof this.world.findNearestSanctuaryRestProp === 'function') {
            clickedRestDesc = this.world.findNearestSanctuaryRestProp(walkFloorPt.x, walkFloorPt.z, 1.20);
          }
          if (clickedRestDesc) {
            const targetItem = clickedRestDesc.itemRef || clickedDecor;
            // 이미 누워 있거나 앉아 있는 타올·의자를 다시 클릭하거나 카메라를 돌릴 때 실수로 일어나지 않도록 보호 (일어나기는 전용 버튼·방향키 사용)
            if (this.isPlayerResting && this.restingAtSanctuary && this.activeSanctuaryRestItem && this.activeSanctuaryRestItem === targetItem) {
              return;
            }
            if (this.isPlayerResting && this.restingAtSanctuary) {
              this._standUpFromHotSpring(false);
            }
            const dProp = Math.hypot(this.playerPos.x - clickedRestDesc.propX, this.playerPos.z - clickedRestDesc.propZ);
            if (dProp <= 3.60 || !targetItem) {
              this.sitAtSanctuarySeat(clickedRestDesc);
              return;
            }
            this._pendingSanctuaryRestProp = targetItem;
            const gy = this.world.getGroundHeight(clickedRestDesc.propX, clickedRestDesc.propZ);
            this.targetWalkPoint = new THREE.Vector3(clickedRestDesc.propX, gy, clickedRestDesc.propZ);
            this.clickMarker.position.set(clickedRestDesc.propX, Math.max(0.04, gy + 0.08), clickedRestDesc.propZ);
            this.clickMarker.visible = true;
            this.clickMarkerLife = 1.0;
            return;
          }
        }

        const visitor = this.creaturesMgr ? this.creaturesMgr.pickSanctuaryVisitor(this.raycaster, 48) : null;
        if (visitor) {
          this.closeSanctuaryPropPopover();
          if (!this.isPlayerResting && this.playerPos) {
            const dx = visitor.root.position.x - this.playerPos.x;
            const dz = visitor.root.position.z - this.playerPos.z;
            this.playerRotY = Math.atan2(dx, dz);
            this.player.group.rotation.y = this.playerRotY;
          }
          this.player.triggerWave(2.2);
          visitor.excitedTimer = 2.0;
          visitor._sanctPeekTimer = 5.4;
          visitor.aiBehavior = 'peeking_shore';
          this.sound.playFishTouch(visitor.spec.soundType || 'pop', visitor.root.position);
          this.creaturesMgr.spawnHeartBubbles(visitor.root.position, 8, true);
          this.showSpeechBubble(this.playerLabel, `${visitor.spec.name}야, 내 아지트 물가까지 놀러 와줘서 반가워! 💕`, 3.5);
          this.showToast(
            visitor.spec.icon || '🫧',
            `마실 온 단짝 ${visitor.spec.name}와(과) 눈인사했어요!`,
            '친해진 바다 친구가 아지트 앞 얕은 에메랄드 물가에서 고개를 내밀고 반겨줘요.'
          );
          return;
        }

        if (this.isSanctuaryDecorating) {
          if (this.selectedSanctuaryProp) {
            this.closeSanctuaryPropPopover();
            this.sound.playPop();
            return;
          }

          const floorPt = this.world.pickRealmFloorPoint(this.raycaster);
          if (floorPt) {
            const r = Math.hypot(floorPt.x, floorPt.z);
            const groundAtTap = this.world.getGroundHeight(floorPt.x, floorPt.z);
            if (r <= 10.6 && groundAtTap >= 0.03) {
              const faceCenterRot = Math.atan2(-floorPt.x, -floorPt.z - 2.0) + (Math.random() - 0.5) * 0.35;
              const placed = this.world.placeSanctuaryDecor(
                this.selectedSanctuaryDecorId || 'parasol',
                floorPt.x,
                floorPt.z,
                faceCenterRot
              );
              if (placed) {
                this._updateHotSpringContextBtn();
                this._saveUserProfile();
                const fxPos = placed.mesh ? placed.mesh.position : new THREE.Vector3(placed.x, placed.y, placed.z);
                this.sound.playShellDrop(false, fxPos);
                this.creaturesMgr.spawnHeartBubbles(fxPos, 5, true);
                this.player.triggerHappy(1.2);
                const saveDesc = this.isLoggedInAccount()
                  ? '소품을 끌어서 자리를 옮기거나, 가볍게 눌러 방향을 돌려보세요! (자동 저장됨)'
                  : '소품을 끌어서 자리를 옮기거나, 가볍게 눌러 방향을 돌려보세요!';
                this.showToast(
                  placed.icon,
                  `${placed.label}을(를) 모래톱에 놓았어요!`,
                  saveDesc
                );
              }
            }
          }
          return;
        }

        let floorPt = walkFloorPt;
        if (!floorPt && this.raycaster.ray) {
          const ray = this.raycaster.ray;
          const hLen = Math.hypot(ray.direction.x, ray.direction.z);
          if (hLen > 0.05) {
            const fx = this.playerPos.x + (ray.direction.x / hLen) * 6.5;
            const fz = this.playerPos.z + (ray.direction.z / hLen) * 6.5;
            floorPt = new THREE.Vector3(fx, this.world.getGroundHeight(fx, fz), fz);
          }
        }
        if (floorPt) {
          // 내 해변 아지트에서 타올·의자에 누워/앉아 구도를 돌리거나 클릭할 때 단 한 번의 클릭으로 일어나지 않도록 보호
          if (this.isPlayerResting && this.restingAtSanctuary) {
            return;
          }
          this._pendingSanctuaryRestProp = null;
          const r = Math.hypot(floorPt.x, floorPt.z);
          const clamped = new THREE.Vector3(floorPt.x, this.world.getGroundHeight(floorPt.x, floorPt.z), floorPt.z);
          if (r > 24.0) {
            clamped.x *= 24.0 / r;
            clamped.z *= 24.0 / r;
            clamped.y = this.world.getGroundHeight(clamped.x, clamped.z);
          }
          this.targetWalkPoint = clamped;
          const markerY = Math.max(0.04, clamped.y + 0.08);
          this.clickMarker.position.set(clamped.x, markerY, clamped.z);
          this.clickMarker.visible = true;
          this.clickMarkerLife = 1.0;
        }
        return;
      }

      // [독립 공간 B] 4대 수중 비밀 명소(산호 정원·달빛 수정 신전·해초 숲·빛의 바다): 공간 속 다이버와 대화 · 친구 즐겨찾기 & 자유 감상 유영
      if (this.activeSpace !== 'public') {
        const spaceDivers = this._getActiveSpaceNpcs().concat(this._getActiveSpaceRemotePeers());
        if (spaceDivers.length > 0) {
          const sNpcHits = this.raycaster.intersectObjects(spaceDivers.map(n => n.hitMesh).filter(Boolean), false);
          if (sNpcHits.length > 0) {
            const npc = sNpcHits[0].object.userData.npc;
            if (npc) {
              const dx = npc.char.group.position.x - this.playerPos.x;
              const dz = npc.char.group.position.z - this.playerPos.z;
              this.playerRotY = Math.atan2(dx, dz);
              this.player.group.rotation.y = this.playerRotY;

              if (npc.isRemotePlayer) {
                if (!this.isLyingOnTowel && !this.isPlayerResting) {
                  this.player.triggerWave(2.0);
                }
              } else {
                this.player.triggerWave(2.2);
                npc.pauseTimer = 3.0;
                npc.faceTargetPos = this.playerPos.clone();
                npc.char.triggerWave(2.4);
                if (npc.cfg && Array.isArray(npc.cfg.greetings) && npc.cfg.greetings.length > 0) {
                  const msg = npc.cfg.greetings[Math.floor(Math.random() * npc.cfg.greetings.length)];
                  this.showSpeechBubble(npc.label, msg, 4.2);
                }
              }

              this._spawnPairBubbleRingBetween(this.playerPos, npc.char.group.position);
              const mid = new THREE.Vector3().addVectors(this.playerPos, npc.char.group.position).multiplyScalar(0.5);
              this.creaturesMgr.spawnGiantWhaleBubble(mid);
              this.sound.playCoopWhaleBubble(mid);

              if (npc.isRemotePlayer) {
                this.openDiverCardPopover(npc);
              } else {
                this.closeDiverCardPopover();
              }
              return;
            }
          }
        }

        this.closeDiverCardPopover();
        if (this.isPlayerResting) return;

        let realmPt = null;
        if (this.raycaster.ray) {
          const ray = this.raycaster.ray;
          const planeY = this.playerPos.y;
          if (Math.abs(ray.direction.y) > 0.025) {
            const t = (planeY - ray.origin.y) / ray.direction.y;
            if (t > 0.4 && t < 55) {
              realmPt = new THREE.Vector3(
                ray.origin.x + ray.direction.x * t,
                planeY,
                ray.origin.z + ray.direction.z * t
              );
            }
          }
        }
        if (!realmPt) {
          const picked = this.world.pickRealmFloorPoint(this.raycaster);
          if (picked) realmPt = new THREE.Vector3(picked.x, this.playerPos.y, picked.z);
        }
        if (realmPt) {
          const r = Math.hypot(realmPt.x, realmPt.z);
          if (r > this.world.MAX_RADIUS) {
            realmPt.x *= this.world.MAX_RADIUS / r;
            realmPt.z *= this.world.MAX_RADIUS / r;
          }
          realmPt.y = this.playerPos.y;
          this.targetWalkPoint = realmPt;
          const markerY = Math.max(this.world.getGroundHeight(realmPt.x, realmPt.z) + 0.15, this.playerPos.y - 0.1);
          this.clickMarker.position.set(realmPt.x, markerY, realmPt.z);
          this.clickMarker.visible = true;
          this.clickMarkerLife = 1.0;
        }
        return;
      }

      // [공개 맵 C] 0) 섬 해변에 놓인 조개 터치: 메시지 조개면 편지 읽기(+잠시 후 파도에 씻김), 빈 조개면 주워서 메시지 적기!
      if (this.waterState !== 'underwater') {
        const pickedShell = this.world.pickDroppedShell(this.raycaster, 36);
        if (pickedShell) {
          this.closeDiverCardPopover();
          this._handlePickedBeachShell(pickedShell);
          return;
        }
      }

      // 물 밖(해변·수면)에서 다각도로 볼 때 불투명한 모래섬 뒤편 바닷속 생물·시설이 모래를 뚫고 잘못 클릭되지 않도록 차폐 거리 계산
      const preTerrainHits = (this.waterState !== 'underwater' && this.world && this.world.terrainMesh)
        ? this.raycaster.intersectObject(this.world.terrainMesh, false)
        : [];
      const solidSandDist = (preTerrainHits.length > 0 && preTerrainHits[0].point && preTerrainHits[0].point.y > -0.18)
        ? preTerrainHits[0].distance
        : Infinity;

      // 1) 공개 바다 생물 & 산호: 해저 노천온천 착석 중이거나 타올 휴식 중에는 일어난 뒤 물고기를 클릭할 수 있도록 버튼 중복 팝업 방지!
      let rawCreature = null;
      const canClickCreatureNow = !this.isPlayerResting && !this.isLyingOnTowel;
      if (canClickCreatureNow) {
        if (this.waterState === 'underwater') {
          rawCreature = this.creaturesMgr.pickCreature(this.raycaster, Math.min(48, solidSandDist + 0.5), {
            playerPos: this.playerPos,
            maxPlayerDist: 40
          });
        } else if (this.waterState === 'surface') {
          rawCreature = this.creaturesMgr.pickCreature(this.raycaster, Math.min(36, solidSandDist + 0.5), {
            playerPos: this.playerPos,
            maxPlayerDist: 30,
            minY: -7.5
          });
        } else {
          // 해변·펭귄섬(land) 위에서도 해안가 물고기·꽃게·펭귄이 잘 선택되도록 근해/육상 판정 지원
          rawCreature = this.creaturesMgr.pickCreature(this.raycaster, Math.min(18, solidSandDist + 0.6), {
            playerPos: this.playerPos,
            maxPlayerDist: 16,
            minY: -1.35
          });
        }
      }
      const creature = (rawCreature && !(solidSandDist < Infinity && rawCreature.root.position.y < -0.35))
        ? rawCreature
        : null;
      if (creature) {
        const dist = this.playerPos ? creature.root.position.distanceTo(this.playerPos) : 0;
        const reachDist = this._getCreatureReachDist(creature);

        if (this.waterState === 'land' && !this._isLandInteractableShape(creature.spec.shape)) {
          this.approachingCreature = null;
          this.followingCreature = null;
          this.sound.playPop();
          this.openCreatureObservePanel(creature);
          return;
        }

        this.sound.playPop();
        if (creature.isStaticCoral && dist <= reachDist) {
          this.approachingCreature = null;
          this.followingCreature = null;
          this.targetWalkPoint = null;
          this._faceCreatureSmoothly(creature, 1.0);
          this.openCreatureObservePanel(creature);
          return;
        }

        // 물고기를 클릭하면 내가 물고기를 따라 헤엄쳐 나란히 이동!
        this.approachingTreasure = null;
        this._startApproachCreature(creature, null);
        return;
      }

      // 1-B) 바다유리 · 무지개 자개 · 별모래 클릭 시 물고기처럼 해당 보물이 있는 곳으로 헤엄쳐/걸어가서 획득!
      const clickedTreasure = (this.world && typeof this.world.findTreasureNode === 'function')
        ? this.world.findTreasureNode(this.raycaster, Math.min(58, solidSandDist + 0.6))
        : null;
      if (clickedTreasure && !(solidSandDist < Infinity && clickedTreasure.y < -0.35)) {
        this.closeDiverCardPopover();
        const hDist = Math.hypot(clickedTreasure.x - this.playerPos.x, clickedTreasure.z - this.playerPos.z);
        const vDist = Math.abs((clickedTreasure.y + 0.2) - this.playerPos.y);
        if (hDist <= 2.85 && vDist <= 3.35) {
          const picked = this.world.collectTreasureNode(clickedTreasure);
          if (picked) {
            this.approachingTreasure = null;
            this.targetWalkPoint = null;
            this.addTreasure(picked.kind, 1, false);
            this.creaturesMgr.spawnHeartBubbles(picked.position, 6, true);
          }
        } else {
          this._startApproachTreasure({ type: 'node', node: clickedTreasure });
        }
        return;
      }

      // 2) 황금 보석모둠상자 & 대왕 진주조개 클릭 시 상자가 있는 곳으로 다가가서 보석 획득!
      const clickedProp = (this.world && typeof this.world.findInteractiveProp === 'function')
        ? this.world.findInteractiveProp(this.raycaster, Math.min(58, solidSandDist + 0.6))
        : null;
      if (clickedProp && clickedProp.group && !(solidSandDist < Infinity && clickedProp.group.position.y < -0.35)) {
        this.closeDiverCardPopover();
        const pPos = clickedProp.group.position;
        const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
        const vDist = Math.abs(pPos.y - this.playerPos.y);
        if (hDist <= 3.15 && vDist <= 3.55) {
          this.approachingTreasure = null;
          this.targetWalkPoint = null;
          this._triggerInteractivePropReward(clickedProp);
        } else {
          this._startApproachTreasure({ type: 'prop', prop: clickedProp });
        }
        return;
      }

      // 3) 다른 다이버 아바타 터치 시 반갑게 인사 + 프로필·친구 즐겨찾기 카드 오픈!
      const publicDivers = this.npcs.concat(this._getActiveSpaceRemotePeers());
      const npcHits = this.raycaster.intersectObjects(publicDivers.map(n => n.hitMesh).filter(Boolean), false);
      if (npcHits.length > 0 && npcHits[0].distance <= solidSandDist + 0.5) {
        const npc = npcHits[0].object.userData.npc;
        if (npc) {
          const dx = npc.char.group.position.x - this.playerPos.x;
          const dz = npc.char.group.position.z - this.playerPos.z;
          if (!this.isLyingOnTowel && !this.isPlayerResting) {
            this.playerRotY = Math.atan2(dx, dz);
            this.player.group.rotation.y = this.playerRotY;
          }

          if (npc.isRemotePlayer) {
            if (!this.isLyingOnTowel && !this.isPlayerResting) {
              this.player.triggerWave(2.0);
            } else {
              this.player.triggerHappy(1.6);
            }
          } else {
            if (!this.isLyingOnTowel && !this.isPlayerResting) {
              this.player.triggerWave(2.2);
            } else {
              this.player.triggerHappy(1.8);
            }
            if (npc.cfg.mode === 'beach_towel') {
              npc.char.triggerHappy(2.0);
            } else {
              npc.pauseTimer = 3.0;
              npc.faceTargetPos = this.playerPos.clone();
              npc.char.triggerWave(2.4);
            }
            if (npc.cfg && Array.isArray(npc.cfg.greetings) && npc.cfg.greetings.length > 0) {
              const msg = npc.cfg.greetings[Math.floor(Math.random() * npc.cfg.greetings.length)];
              this.showSpeechBubble(npc.label, msg, 4.2);
            }
          }

          this._spawnPairBubbleRingBetween(this.playerPos, npc.char.group.position);
          const mid = new THREE.Vector3().addVectors(this.playerPos, npc.char.group.position).multiplyScalar(0.5);
          this.creaturesMgr.spawnGiantWhaleBubble(mid);
          this.sound.playCoopWhaleBubble(mid);

          if (npc.isRemotePlayer) {
            this.openDiverCardPopover(npc);
          } else {
            this.closeDiverCardPopover();
          }
          return;
        }
      }

      this.closeDiverCardPopover();

      // 4-A) 24석 해저 온천 광장 개별 좌석 터치 시 ‘이동하기’ 팝업 바 표시! (해변 타올에 누워 쉬는 중이거나 불투명 모래사장 위 클릭 시 오작동 방지)
      if (!this.isLyingOnTowel && solidSandDist === Infinity && this.world.hotSpring && typeof this.world.pickHotSpringSeat === 'function') {
        const pickedSeat = this.world.pickHotSpringSeat(this.raycaster, 58);
        if (pickedSeat) {
          this.selectHotSpringSeatForMove(pickedSeat);
          return;
        }
      }

      // 4-B) 해저 온천 중앙 기포 풀 터치 시 가장 가까운 빈 방석에 즉시 착석!
      if (!this.isLyingOnTowel && solidSandDist === Infinity && this.world.hotSpring && this.world.hotSpring.hitMesh && !this.isPlayerResting) {
        const hsHits = this.raycaster.intersectObject(this.world.hotSpring.hitMesh, false);
        if (hsHits.length > 0) {
          this.sitAtHotSpringShelter();
          return;
        }
      }

      if (this.pendingHotSpringSeat) {
        this.clearPendingHotSpringSeat();
      }

      // 온천 방석 착석 중이나 해변 타올에 누워 쉬는 중에는 바닥 터치로 실수로 깨지 않고 버튼·조이스틱으로 일어나도록 보호
      if (this.isPlayerResting || this.isLyingOnTowel) {
        return;
      }

      // 5) 화면 속 원하는 지점 터치 시 정확한 깊이 평면으로 부드럽게 유영·산책 이동!
      let targetPt = null;
      if (this.waterState === 'underwater' && this.raycaster.ray) {
        const ray = this.raycaster.ray;
        const planeY = this.playerPos.y;
        if (Math.abs(ray.direction.y) > 0.025) {
          const t = (planeY - ray.origin.y) / ray.direction.y;
          if (t > 0.4 && t < 75) {
            targetPt = new THREE.Vector3(
              ray.origin.x + ray.direction.x * t,
              planeY,
              ray.origin.z + ray.direction.z * t
            );
          }
        }
        if (!targetPt) {
          targetPt = new THREE.Vector3(
            this.playerPos.x + ray.direction.x * 9.5,
            planeY,
            this.playerPos.z + ray.direction.z * 9.5
          );
        }
      } else {
        const moveTargets = [
          this.world.terrainMesh,
          this.world.waterMesh,
          ...(this.world.iceberg && this.world.iceberg.deckMesh ? [this.world.iceberg.deckMesh] : []),
          ...(this.world.iceberg && this.world.iceberg.hullMesh ? [this.world.iceberg.hullMesh] : [])
        ];
        const groundHits = this.raycaster.intersectObjects(moveTargets, false);
        if (groundHits.length > 0) {
          const topHit = groundHits[0];
          const hitIceberg = Boolean(
            this.world.iceberg &&
            (topHit.object === this.world.iceberg.deckMesh || topHit.object === this.world.iceberg.hullMesh)
          );
          if (hitIceberg && this.waterState !== 'land') {
            this._wantsClimbIceberg = true;
            // 수중에서 빙하섬을 클릭하면 수면 가까이 부상하며 자연스럽게 섬으로 헤엄쳐 올라감
            if (this.waterState === 'underwater') {
              this._manualDepthHoldUntil = performance.now() * 0.001 + 4.0;
              this.swimDepthOffset = Math.max(this.swimDepthOffset, -1.10);
            }
            if (this.swimTogetherSession) {
              const sc = this.swimTogetherSession.creature;
              if (sc && sc.spec && sc.spec.shape === 'penguin') {
                this._pendingIcebergPenguinPartner = sc;
              }
              this.swimTogetherSession = null;
            }
            const ice = this.world.iceberg;
            if (Math.hypot(this.playerPos.x - ice.x, this.playerPos.z - ice.z) <= (ice.radius || 4.65) + 1.8) {
              this._climbOntoIceberg(topHit.point.x, topHit.point.z);
              return;
            }
          } else {
            this._wantsClimbIceberg = false;
          }
          targetPt = topHit.point.clone();
        } else if (this.raycaster.ray) {
          const ray = this.raycaster.ray;
          const hLen = Math.hypot(ray.direction.x, ray.direction.z);
          if (hLen > 0.05) {
            const fx = this.playerPos.x + (ray.direction.x / hLen) * 7.5;
            const fz = this.playerPos.z + (ray.direction.z / hLen) * 7.5;
            targetPt = new THREE.Vector3(fx, Math.max(0, this.world.getGroundHeight(fx, fz)), fz);
          }
        }
      }

      if (targetPt) {
        const r = Math.hypot(targetPt.x, targetPt.z);
        if (r > this.world.MAX_RADIUS) {
          targetPt.x *= this.world.MAX_RADIUS / r;
          targetPt.z *= this.world.MAX_RADIUS / r;
        }
        this.followingCreature = null;
        this.approachingCreature = null;
        this.approachingTreasure = null;
        this._pendingFollowAction = null;
        this.targetWalkPoint = targetPt;
        const iceSurfAtTarget = (this._onFloatingIceberg && this.world && this.world.getIcebergSurfaceY)
          ? this.world.getIcebergSurfaceY(targetPt.x, targetPt.z)
          : null;
        const markerY = this.waterState === 'underwater'
          ? Math.max(this.world.getGroundHeight(targetPt.x, targetPt.z) + 0.15, this.playerPos.y - 0.1)
          : (iceSurfAtTarget !== null ? (iceSurfAtTarget + 0.06) : Math.max(0.05, this.world.getGroundHeight(targetPt.x, targetPt.z) + 0.08));
        this.clickMarker.position.set(targetPt.x, markerY, targetPt.z);
        this.clickMarker.visible = true;
        this.clickMarkerLife = 1.0;
      }
    });

    const hsHubBtn = document.getElementById('hotspring-btn');
    if (hsHubBtn) {
      hsHubBtn.addEventListener('click', e => {
        e.stopPropagation();
        const nowMs = performance.now();
        if (this._lastRestToggleMs && nowMs - this._lastRestToggleMs < 340) return;
        this._lastRestToggleMs = nowMs;
        if (this.activeSpace === 'public' && this.isPlayerResting && !this.restingAtSanctuary) {
          const spotsModalEl = document.getElementById('spots-modal');
          if (spotsModalEl) spotsModalEl.classList.add('hidden');
          this._standUpFromHotSpring(true);
        } else {
          this.sitAtHotSpringShelter();
        }
      });
    }

    const hsContextBtn = document.getElementById('hotspring-action-btn');
    if (hsContextBtn) {
      const triggerHotSpringContextBtn = e => {
        if (e) e.stopPropagation();
        const nowMs = performance.now();
        if (this._lastRestToggleMs && nowMs - this._lastRestToggleMs < 340) return;
        this._lastRestToggleMs = nowMs;
        if (this.isPlayerResting) {
          this._standUpFromHotSpring(true);
        } else if (hsContextBtn.dataset.contextTarget === 'sanctuary') {
          this.sitAtSanctuarySeat(this._nearSanctuaryRestTarget);
        } else {
          this.sitAtHotSpringShelter();
        }
      };
      hsContextBtn.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button === undefined || e.button === 0) {
          triggerHotSpringContextBtn(e);
        }
      });
      hsContextBtn.addEventListener('click', triggerHotSpringContextBtn);
    }

    // 섬 해변 전용 2대 행동 도구 바(조개장식 5종 놓기·줍기·종류 바꾸기 & 타올 깔고 누워 쉬기)
    const shellDropBtn = document.getElementById('shell-drop-btn');
    if (shellDropBtn) {
      shellDropBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.dropShellOrnamentAtPlayer();
      });
    }
    const shellPickupBtn = document.getElementById('shell-pickup-btn');
    if (shellPickupBtn) {
      shellPickupBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.pickupNearbyShellAtPlayer();
      });
    }
    const shellKindBtn = document.getElementById('shell-kind-btn');
    if (shellKindBtn) {
      shellKindBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.cycleShellKind();
      });
    }
    const shellLetterBtn = document.getElementById('shell-letter-btn');
    if (shellLetterBtn) {
      shellLetterBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.openShellWriteModal(null);
      });
    }
    const beachTowelBtn = document.getElementById('beach-towel-btn');
    if (beachTowelBtn) {
      beachTowelBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.toggleBeachTowelRest();
      });
    }

    document.getElementById('swim-style-btn').addEventListener('click', () => {
      this.cycleSwimStyle();
    });

    let lastStrokePointerSwitchMs = 0;
    document.querySelectorAll('.stroke-tab-btn[data-swim-style]').forEach(tab => {
      let downX = 0;
      let downY = 0;
      let activePid = null;
      tab.addEventListener('pointerdown', e => {
        e.stopPropagation();
        activePid = e.pointerId;
        downX = e.clientX;
        downY = e.clientY;
      });
      tab.addEventListener('pointerup', e => {
        e.stopPropagation();
        if (activePid !== null && e.pointerId === activePid) {
          activePid = null;
          if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 16) {
            const styleId = tab.getAttribute('data-swim-style');
            if (styleId) {
              lastStrokePointerSwitchMs = performance.now();
              this.setSwimStyleById(styleId, false);
            }
          }
        }
      });
      tab.addEventListener('pointercancel', () => {
        activePid = null;
      });
      tab.addEventListener('click', e => {
        e.stopPropagation();
        if (performance.now() - lastStrokePointerSwitchMs < 360) return;
        const styleId = tab.getAttribute('data-swim-style');
        if (styleId) this.setSwimStyleById(styleId, false);
      });
    });

    window.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || this.isWardrobeOpen || this.waterState === 'land') return;
      const strokeKeyMap = {
        Digit1: 'freestyle',
        Digit2: 'backfloat',
        Digit3: 'breaststroke',
        Digit4: 'dolphin'
      };
      if (strokeKeyMap[e.code]) {
        this.setSwimStyleById(strokeKeyMap[e.code], false);
      }
    });

    const rightRail = document.getElementById('right-rail');
    const railFoldBtn = document.getElementById('rail-fold-btn');
    const railFoldLabel = document.getElementById('rail-fold-label');
    if (railFoldBtn && rightRail) {
      railFoldBtn.addEventListener('click', e => {
        e.stopPropagation();
        const collapsed = rightRail.classList.toggle('collapsed');
        railFoldBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        if (railFoldLabel) railFoldLabel.textContent = collapsed ? '메뉴' : '접기';
        this.sound.playPop();
      });
    }

    const quickTalkBtn = document.getElementById('quick-talk-btn');
    const quickTalkPop = document.getElementById('quick-talk-popover');
    const socialMenuBtn = document.getElementById('social-menu-btn');
    const socialDock = document.getElementById('social-dock');

    if (quickTalkBtn && quickTalkPop) {
      quickTalkBtn.addEventListener('click', e => {
        e.stopPropagation();
        const willShow = quickTalkPop.classList.contains('hidden');
        if (willShow && socialDock && !socialDock.classList.contains('hidden')) {
          socialDock.classList.add('hidden');
          document.body.classList.remove('social-open');
          if (socialMenuBtn) {
            socialMenuBtn.classList.remove('active');
            socialMenuBtn.setAttribute('aria-expanded', 'false');
          }
        }
        quickTalkPop.classList.toggle('hidden', !willShow);
        quickTalkBtn.classList.toggle('active', willShow);
        quickTalkBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
        this.sound.playPop();
      });
    }

    if (socialMenuBtn && socialDock) {
      socialMenuBtn.addEventListener('click', e => {
        e.stopPropagation();
        const willShow = socialDock.classList.contains('hidden');
        if (willShow) {
          this._closeQuickTalkPopover();
        }
        socialDock.classList.toggle('hidden', !willShow);
        document.body.classList.toggle('social-open', willShow);
        socialMenuBtn.classList.toggle('active', willShow);
        socialMenuBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
        this.sound.playPop();
      });
    }

    document.getElementById('mood-btn').addEventListener('click', () => {
      this.cycleOceanMood();
    });

    document.getElementById('chill-mood-btn').addEventListener('click', () => {
      this.cycleOceanMood();
    });

    const snapBtn = document.getElementById('snap-btn');
    const capturePopover = document.getElementById('capture-mode-popover');
    const choicePhotoBtn = document.getElementById('capture-choice-photo');
    const choiceVideoBtn = document.getElementById('capture-choice-video');
    const chillSnapBtn = document.getElementById('chill-snap-btn');
    const chillVideoBtn = document.getElementById('chill-video-btn');
    const recStopBtn = document.getElementById('video-rec-stop-btn');

    this.captureMode = 'photo';
    this.setCaptureMode('photo');

    let snapHoldTimer = null;
    let snapLongPressTriggered = false;

    const closeCapturePopover = () => {
      if (capturePopover) capturePopover.classList.add('hidden');
    };

    const openCapturePopover = () => {
      if (!capturePopover) return;
      this.setCaptureMode(this.captureMode || 'photo');
      capturePopover.classList.remove('hidden');
      this.sound.playPop();
    };

    if (snapBtn) {
      let snapDownX = 0;
      let snapDownY = 0;
      const clearSnapHold = () => {
        if (snapHoldTimer) {
          clearTimeout(snapHoldTimer);
          snapHoldTimer = null;
        }
      };

      snapBtn.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        snapDownX = e.clientX || 0;
        snapDownY = e.clientY || 0;
        snapLongPressTriggered = false;
        clearSnapHold();
        snapHoldTimer = setTimeout(() => {
          snapHoldTimer = null;
          if (!this.isRecordingVideo) {
            snapLongPressTriggered = true;
            openCapturePopover();
          }
        }, 260);
      });

      snapBtn.addEventListener('pointermove', e => {
        if (!snapHoldTimer) return;
        const dx = (e.clientX || 0) - snapDownX;
        const dy = (e.clientY || 0) - snapDownY;
        if (dx * dx + dy * dy > 784) {
          clearSnapHold();
        }
      });

      snapBtn.addEventListener('pointerup', e => {
        clearSnapHold();
        if (snapLongPressTriggered && capturePopover && !capturePopover.classList.contains('hidden')) {
          const el = document.elementFromPoint(e.clientX || 0, e.clientY || 0);
          if (el && choicePhotoBtn && (el === choicePhotoBtn || choicePhotoBtn.contains(el))) {
            closeCapturePopover();
            this.setCaptureMode('photo');
            this.takeSnapshotPhoto();
          } else if (el && choiceVideoBtn && (el === choiceVideoBtn || choiceVideoBtn.contains(el))) {
            closeCapturePopover();
            this.setCaptureMode('video');
            this.startVideoRecording();
          }
        }
      });
      snapBtn.addEventListener('pointercancel', clearSnapHold);

      snapBtn.addEventListener('contextmenu', e => {
        e.preventDefault();
        clearSnapHold();
        if (!this.isRecordingVideo) {
          snapLongPressTriggered = true;
          openCapturePopover();
        }
      });

      snapBtn.addEventListener('click', e => {
        e.stopPropagation();
        clearSnapHold();
        if (snapLongPressTriggered) {
          snapLongPressTriggered = false;
          return;
        }
        if (this.isRecordingVideo) {
          closeCapturePopover();
          this.stopVideoRecording();
          return;
        }
        if (capturePopover && !capturePopover.classList.contains('hidden')) {
          closeCapturePopover();
          return;
        }
        if (this.captureMode === 'video') {
          this.startVideoRecording();
        } else {
          this.takeSnapshotPhoto();
        }
      });
    }

    if (choicePhotoBtn) {
      choicePhotoBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeCapturePopover();
        this.setCaptureMode('photo');
        this.takeSnapshotPhoto();
      });
    }

    if (choiceVideoBtn) {
      choiceVideoBtn.addEventListener('click', e => {
        e.stopPropagation();
        closeCapturePopover();
        this.setCaptureMode('video');
        this.startVideoRecording();
      });
    }

    document.addEventListener('pointerdown', e => {
      if (capturePopover && !capturePopover.classList.contains('hidden')) {
        if (!capturePopover.contains(e.target) && (!snapBtn || !snapBtn.contains(e.target))) {
          closeCapturePopover();
        }
      }
    });

    if (chillSnapBtn) {
      let chillHoldTimer = null;
      let chillLongPressed = false;
      chillSnapBtn.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        chillLongPressed = false;
        if (chillHoldTimer) clearTimeout(chillHoldTimer);
        chillHoldTimer = setTimeout(() => {
          chillHoldTimer = null;
          chillLongPressed = true;
          this.toggleVideoRecording();
        }, 320);
      });
      const clearChillHold = () => {
        if (chillHoldTimer) {
          clearTimeout(chillHoldTimer);
          chillHoldTimer = null;
        }
      };
      chillSnapBtn.addEventListener('pointerup', clearChillHold);
      chillSnapBtn.addEventListener('pointercancel', clearChillHold);
      chillSnapBtn.addEventListener('pointerleave', clearChillHold);
      chillSnapBtn.addEventListener('contextmenu', e => {
        e.preventDefault();
        clearChillHold();
        chillLongPressed = true;
        this.toggleVideoRecording();
      });
      chillSnapBtn.addEventListener('click', () => {
        clearChillHold();
        if (chillLongPressed) {
          chillLongPressed = false;
          return;
        }
        this.takeSnapshotPhoto();
      });
    }

    if (chillVideoBtn) {
      chillVideoBtn.addEventListener('click', () => {
        this.toggleVideoRecording();
      });
    }

    if (recStopBtn) {
      recStopBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.stopVideoRecording();
      });
    }

    const closePhotoModal = () => {
      const vidEl = document.getElementById('photo-preview-video');
      if (vidEl) {
        try { vidEl.pause(); } catch (e) {}
      }
      document.getElementById('photo-modal').classList.add('hidden');
    };

    document.getElementById('close-photo-btn').addEventListener('click', () => {
      this.sound.playPop();
      closePhotoModal();
    });

    document.getElementById('photo-modal').addEventListener('click', e => {
      if (e.target.id === 'photo-modal') {
        closePhotoModal();
      }
    });

    document.getElementById('download-photo-btn').addEventListener('click', () => {
      this.shareOrDownloadPhoto();
    });

    document.getElementById('open-wardrobe-btn').addEventListener('click', () => {
      if (this.isWardrobeOpen) {
        this.closeWardrobe();
      } else {
        this.openWardrobe();
      }
    });

    document.getElementById('open-book-btn').addEventListener('click', () => {
      this.sound.playPop();
      this._renderBookModal(this.activeBookFilter);
      document.getElementById('book-modal').classList.remove('hidden');
    });

    document.getElementById('close-book-btn').addEventListener('click', () => {
      this.sound.playPop();
      document.getElementById('book-modal').classList.add('hidden');
    });

    document.getElementById('book-modal').addEventListener('click', e => {
      if (e.target.id === 'book-modal') {
        document.getElementById('book-modal').classList.add('hidden');
      }
    });

    document.getElementById('chill-btn').addEventListener('click', () => {
      this.toggleChillMode(true);
    });

    document.getElementById('chill-exit-banner').addEventListener('click', () => {
      this.toggleChillMode(false);
    });

    const triggerDiveBtnSafely = e => {
      if (e) e.stopPropagation();
      const nowMs = performance.now();
      if (this._lastDiveBtnMs && nowMs - this._lastDiveBtnMs < 260) return;
      this._lastDiveBtnMs = nowMs;
      this.toggleDiveAction();
    };
    const diveToggleBtnEl = document.getElementById('dive-toggle-btn');
    if (diveToggleBtnEl) {
      diveToggleBtnEl.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button === undefined || e.button === 0) {
          triggerDiveBtnSafely(e);
        }
      });
      diveToggleBtnEl.addEventListener('click', triggerDiveBtnSafely);
    }

    const deeperBtnEl = document.getElementById('deeper-btn');
    const triggerDeeperSafely = e => {
      if (e) e.stopPropagation();
      const nowMs = performance.now();
      if (this._lastDeeperBtnMs && nowMs - this._lastDeeperBtnMs < 180) return;
      this._lastDeeperBtnMs = nowMs;
      this.sound.ensureReady();
      this._standUpFromHotSpring();
      if (this.waterState !== 'underwater') {
        this.toggleDiveAction();
      } else {
        this._manualDepthHoldUntil = performance.now() * 0.001 + 2.2;
        const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
        this.swimDepthOffset = Math.max(Math.max(-30.2, gY + 0.75), this.swimDepthOffset - 2.2);
        this.sound.playSoftBubble(0.10, this.playerPos);
      }
    };
    if (deeperBtnEl) {
      deeperBtnEl.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (e.button === undefined || e.button === 0) {
          triggerDeeperSafely(e);
        }
      });
      deeperBtnEl.addEventListener('click', triggerDeeperSafely);
    }

    document.getElementById('shallower-btn').addEventListener('click', () => {
      this.sound.ensureReady();
      this._standUpFromHotSpring();
      if (this.activeSpace !== 'public') {
        this._manualDepthHoldUntil = performance.now() * 0.001 + 2.2;
        this.swimDepthOffset = Math.min(-1.05, this.swimDepthOffset + 1.8);
        this.sound.playSoftBubble(0.10, this.playerPos);
        return;
      }
      if (this.waterState === 'underwater') {
        this._manualDepthHoldUntil = performance.now() * 0.001 + 2.5;
        this.swimDepthOffset += 2.2;
        if (this.swimDepthOffset >= -0.52) {
          this.swimDepthOffset = -0.76;
          this._surfaceEnteredAt = performance.now() * 0.001;
          this._setWaterState('surface');
        } else {
          this.sound.playSoftBubble(0.10, this.playerPos);
        }
      } else if (this.waterState === 'surface') {
        if (this._surfaceEnteredAt && (performance.now() * 0.001 - this._surfaceEnteredAt) < 0.65) {
          return;
        }
        if (this._isNearIceberg(4.5)) {
          this._climbOntoIceberg();
        } else {
          this.returnToIslandBeach();
        }
      }
    });

    document.querySelectorAll('.emote-btn[data-emote]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const emoteType = btn.getAttribute('data-emote') || 'wave';
        this.triggerPlayerChatOrEmote('', true, emoteType);
        const socialDockEl = document.getElementById('social-dock');
        const socialMenuBtnEl = document.getElementById('social-menu-btn');
        if (socialDockEl) socialDockEl.classList.add('hidden');
        document.body.classList.remove('social-open');
        if (socialMenuBtnEl) {
          socialMenuBtnEl.classList.remove('active');
          socialMenuBtnEl.setAttribute('aria-expanded', 'false');
        }
      });
    });

    document.querySelectorAll('.quick-talk-chip[data-talk]').forEach(chip => {
      chip.addEventListener('click', e => {
        e.stopPropagation();
        const phrase = chip.getAttribute('data-talk') || '';
        if (!phrase) return;
        this._closeQuickTalkPopover();
        this.triggerPlayerChatOrEmote(phrase, false, 'wave');
      });
    });
  }

  _closeQuickTalkPopover() {
    const pop = document.getElementById('quick-talk-popover');
    const btn = document.getElementById('quick-talk-btn');
    if (pop && !pop.classList.contains('hidden')) {
      pop.classList.add('hidden');
    }
    if (btn) {
      btn.classList.remove('active');
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  _syncSoundButton() {
    const btn = document.getElementById('sound-btn');
    const icon = document.getElementById('sound-icon');
    const label = document.getElementById('sound-label');
    const svgOn = document.getElementById('sound-svg-on');
    const svgOff = document.getElementById('sound-svg-off');
    if (this.sound.enabled) {
      if (icon) icon.textContent = '켜짐';
      if (label) label.textContent = '소리';
      if (svgOn) svgOn.classList.remove('hidden');
      if (svgOff) svgOff.classList.add('hidden');
      if (btn) btn.classList.add('sky');
    } else {
      if (icon) icon.textContent = '꺼짐';
      if (label) label.textContent = '꺼짐';
      if (svgOn) svgOn.classList.add('hidden');
      if (svgOff) svgOff.classList.remove('hidden');
      if (btn) btn.classList.remove('sky');
    }
  }

  // 물멍 모드: 어지러운 화면 회전 없이 고요히 멈춘 시선에서 물결·물고기·치유 물소리를 감상!
  toggleChillMode(active) {
    this.isChillMode = active;
    this.controls.autoRotate = false;
    document.body.classList.toggle('chill-mode', active);
    this._syncMiracleChipUI();
    if (active) {
      if (!this.sound.ctx) {
        this.sound.init();
      }
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      this._syncSoundButton();
      this.showToast('🫧', '물멍 모드 켜짐', '');
    }
  }

  returnToIslandBeach() {
    if (this.activeSpace !== 'public') {
      this.returnToPublicOcean(true);
      return;
    }
    this.sound.ensureReady();
    this._standUpFromHotSpring();
    this._onFloatingIceberg = false;
    this._isClimbingIcebergWithPenguin = false;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    const camDist = this._isMobileLayout() ? 8.8 : 7.8;

    let angle = Math.atan2(this.playerPos.z, this.playerPos.x);
    if (Math.hypot(this.playerPos.x, this.playerPos.z) < 0.5) angle = Math.PI / 2;
    this.playerPos.x = Math.cos(angle) * 8.5;
    this.playerPos.z = Math.sin(angle) * 8.5;
    this.playerPos.y = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
    this.targetWalkPoint = null;
    this.player.group.position.copy(this.playerPos);

    this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
    this.controls.setOrbitState(Math.atan2(Math.cos(angle), Math.sin(angle)), 1.35, camDist, true);
    this._triggerSmoothSceneTransition(0.75, -0.035);

    this._setWaterState('land');
  }

  _setupTodaySeaCardUI() {
    const card = document.getElementById('today-sea-card');
    const toggleBtn = document.getElementById('today-sea-toggle');
    if (card && toggleBtn) {
      toggleBtn.addEventListener('click', e => {
        e.stopPropagation();
        const collapsed = card.classList.toggle('collapsed');
        toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        this.sound.playPop();
      });
    }
    this._updateTodaySeaCard(0, true);
    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
  }

  _updateTodaySeaCard(dt = 0, force = false) {
    if (!this.todaySeaStats) return;
    if (dt > 0 && !this.isWardrobeOpen) {
      this.todaySeaStats.staySec = (this.todaySeaStats.staySec || 0) + dt;
      this._todaySeaSaveAcc = (this._todaySeaSaveAcc || 0) + dt;
      if (this._todaySeaSaveAcc >= 30.0) {
        this._todaySeaSaveAcc = 0;
        if (this.isLoggedInAccount()) {
          this._saveUserProfile();
        }
      }
    }

    this._todaySeaUiAcc = (this._todaySeaUiAcc || 0) + dt;
    if (!force && this._todaySeaUiAcc < 1.0) return;
    this._todaySeaUiAcc = 0;

    const kst = this._getKstDateInfo();
    if (this.todaySeaStats.dateKey !== kst.key) {
      this.todaySeaStats.dateKey = kst.key;
      this.todaySeaStats.staySec = 0;
      this.todaySeaStats.shellsLeft = 0;
    }

    const dateEl = document.getElementById('today-sea-date');
    const stayEl = document.getElementById('today-sea-stay');
    const shellsEl = document.getElementById('today-sea-shells');

    const stayMins = Math.floor((this.todaySeaStats.staySec || 0) / 60);
    const shellsCount = Math.max(0, Math.floor(this.todaySeaStats.shellsLeft || 0));

    if (dateEl) dateEl.textContent = kst.label;
    if (stayEl) stayEl.textContent = `머문 시간 ${stayMins}분`;
    if (shellsEl) shellsEl.textContent = `남긴 조개 ${shellsCount}개`;
  }

  _setupShellMessageAndFriendsUI() {
    const writeModal = document.getElementById('shell-write-modal');
    const msgInput = document.getElementById('shell-msg-input');
    const charCountEl = document.getElementById('shell-char-count');
    const submitBtn = document.getElementById('shell-write-submit-btn');
    const keepBtn = document.getElementById('shell-write-keep-btn');
    const readModal = document.getElementById('shell-read-modal');
    const closeReadBtn = document.getElementById('close-shell-read-btn');
    const pickupConfirmModal = document.getElementById('shell-pickup-confirm-modal');
    const pickupCancelBtn = document.getElementById('shell-pickup-cancel-btn');
    const pickupConfirmBtn = document.getElementById('shell-pickup-confirm-btn');

    if (msgInput) {
      const updateCharCount = () => {
        if (charCountEl) {
          charCountEl.textContent = `${msgInput.value.length} / 60자`;
        }
      };
      msgInput.addEventListener('input', updateCharCount);
      msgInput.addEventListener('compositionend', updateCharCount);
      msgInput.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.submitShellMessage();
        }
      });
      const paperBox = writeModal ? writeModal.querySelector('.shell-letter-paper') : null;
      if (paperBox) {
        paperBox.addEventListener('click', e => {
          if (e.target !== msgInput) {
            msgInput.focus();
          }
        });
      }
    }

    if (submitBtn) {
      submitBtn.addEventListener('click', () => {
        this.submitShellMessage();
      });
    }

    if (keepBtn) {
      keepBtn.addEventListener('click', () => {
        this.closeShellWriteModal(true);
      });
    }

    if (writeModal) {
      writeModal.addEventListener('click', e => {
        if (e.target === writeModal) {
          this.closeShellWriteModal(true);
        }
      });
    }

    if (closeReadBtn) {
      closeReadBtn.addEventListener('click', () => {
        this.closeShellReadModal();
      });
    }

    if (readModal) {
      readModal.addEventListener('click', e => {
        if (e.target === readModal) {
          this.closeShellReadModal();
        }
      });
    }

    if (pickupCancelBtn) {
      pickupCancelBtn.addEventListener('click', () => {
        this.closeShellPickupConfirmModal(true);
      });
    }

    if (pickupConfirmBtn) {
      pickupConfirmBtn.addEventListener('click', () => {
        this.confirmPickupBeachShell();
      });
    }

    if (pickupConfirmModal) {
      pickupConfirmModal.addEventListener('click', e => {
        if (e.target === pickupConfirmModal) {
          this.closeShellPickupConfirmModal(true);
        }
      });
    }

    const diverCloseBtn = document.getElementById('diver-card-close');
    const diverGreetBtn = document.getElementById('diver-greet-btn');
    const diverFavBtn = document.getElementById('diver-fav-btn');
    const reportToggleBtn = document.getElementById('shell-report-toggle-btn');
    const reportBox = document.getElementById('shell-report-box');

    if (reportToggleBtn && reportBox) {
      reportToggleBtn.addEventListener('click', e => {
        e.stopPropagation();
        reportBox.classList.toggle('hidden');
        this.sound.playPop();
      });
    }

    document.querySelectorAll('.shell-report-chip[data-report-reason]').forEach(chip => {
      chip.addEventListener('click', e => {
        e.stopPropagation();
        const reason = chip.getAttribute('data-report-reason') || 'profanity';
        this.reportCurrentShell(reason);
      });
    });

    if (diverCloseBtn) {
      diverCloseBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeDiverCardPopover();
      });
    }
    if (diverGreetBtn) {
      diverGreetBtn.addEventListener('click', e => {
        e.stopPropagation();
        const npc = this.selectedDiverNpc;
        if (!npc) return;
        this.triggerPlayerChatOrEmote('안녕하세요!', false, 'wave');
        if (!this.isLyingOnTowel && !this.isPlayerResting && this.player) {
          this.player.triggerWave(2.0);
        }
      });
    }
    if (diverFavBtn) {
      diverFavBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (this.selectedDiverNpc) {
          this.toggleFavoriteFriend(this.selectedDiverNpc);
        }
      });
    }
  }

  _handlePickedBeachShell(pickedShell) {
    if (!pickedShell || !this.world) return;
    this.sound.ensureReady();
    this._syncSoundButton();

    const pos = pickedShell.mesh ? pickedShell.mesh.position : this.playerPos;

    // 1) 편지가 담긴 분홍 가리비를 클릭했을 때 -> 편지를 열어 읽음 (작성 후 24시간 동안 유지 후 자동 삭제)
    if (pickedShell.message) {
      this.world.markShellMessageRead(pickedShell);
      this._syncSharedUnreadMessageShellsFromWorld();
      this.sound.playTreasureChime(pos);
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnHeartBubbles(pos, 6, true);
      }
      if (!this.isLyingOnTowel) {
        this.player.triggerHappy(1.4);
      }
      this.openShellReadModal(pickedShell);
      return;
    }

    // 2) 조개놓기로 놓은 장식 조개 또는 모래 위의 빈 조개를 클릭했을 때 -> "조개를 주울까요?" 확인 창 오픈
    this.openShellPickupConfirmModal(pickedShell);
  }

  openShellPickupConfirmModal(pickedShell) {
    if (!pickedShell || !this.world) return;
    const modal = document.getElementById('shell-pickup-confirm-modal');
    const chipEl = document.getElementById('shell-pickup-kind-chip');
    const titleEl = document.getElementById('shell-pickup-title');
    const descEl = document.getElementById('shell-pickup-desc');
    this.pendingPickupShell = pickedShell;

    if (chipEl) {
      chipEl.textContent = `${pickedShell.icon || '🐚'} ${pickedShell.label || '조개 장식'}`;
    }
    if (titleEl) {
      titleEl.textContent = '조개를 주울까요?';
    }
    if (descEl) {
      descEl.textContent = `모래사장 위의 ${pickedShell.label || '조개'} 장식을 거둘 수 있어요.`;
    }
    if (modal) {
      modal.classList.remove('hidden');
    }
    this.sound.playPop();
  }

  closeShellPickupConfirmModal(playSound = true) {
    const modal = document.getElementById('shell-pickup-confirm-modal');
    if (modal) modal.classList.add('hidden');
    this.pendingPickupShell = null;
    if (playSound && this.sound) this.sound.playPop();
  }

  confirmPickupBeachShell() {
    const target = this.pendingPickupShell;
    this.pendingPickupShell = null;
    const modal = document.getElementById('shell-pickup-confirm-modal');
    if (modal) modal.classList.add('hidden');
    if (!target || !this.world) return;

    const pos = target.mesh ? target.mesh.position.clone() : this.playerPos;
    const removed = this.world.pickupShellItem(target);
    if (removed) {
      if (this.online && target.id) {
        this.online.sendShellPickup(target.id);
      }
      this.sound.ensureReady();
      this.sound.playShellDrop(true, pos);
      if (!this.isLyingOnTowel && this.player) {
        this.player.triggerHappy(1.1);
      }
    }
  }

  openShellWriteModal(_pickedInfo = null) {
    if (this.isWardrobeOpen || this.waterState === 'underwater' || this.activeSpace !== 'public') return;
    const modal = document.getElementById('shell-write-modal');
    const sealEl = document.getElementById('shell-picked-kind-chip');
    const titleEl = document.getElementById('shell-write-title');
    const subEl = document.getElementById('shell-write-sub');
    const inputEl = document.getElementById('shell-msg-input');
    const charCountEl = document.getElementById('shell-char-count');
    const keepBtn = document.getElementById('shell-write-keep-btn');
    if (!modal || !inputEl) return;

    this._closeQuickTalkPopover();
    this.sound.ensureReady();
    this._syncSoundButton();
    const kinds = window.Game.BEACH_SHELL_KINDS || [];
    const letterKindIdx = 0;
    const kindDef = kinds[letterKindIdx] || { icon: '🐚', label: '분홍 가리비' };

    this.pendingShellWrite = {
      fromPickedShell: false,
      kindIndex: letterKindIdx,
      icon: kindDef.icon,
      label: kindDef.label,
      x: null,
      z: null
    };

    if (sealEl) {
      sealEl.textContent = `${kindDef.icon} ${kindDef.label} 편지`;
    }
    if (titleEl) {
      titleEl.textContent = '가리비에 마음을 남겨볼까요?';
    }
    if (subEl) {
      subEl.textContent = '다정한 한마디를 적어 모래사장에 놓아보세요. (24시간 뒤 자동 삭제)';
    }
    if (keepBtn) {
      keepBtn.textContent = '닫기';
    }

    // 이전 버튼 포커스를 먼저 해제하고, 모달을 먼저 화면에 표시·레이아웃 확정한 뒤 텍스트를 비워야
    // 안드로이드(갤럭시 삼성 키보드) 첫 1회 입력 시 한글 조합기(IME)가 정상 바인딩됨
    if (document.activeElement && document.activeElement !== inputEl && typeof document.activeElement.blur === 'function') {
      try {
        document.activeElement.blur();
      } catch (e) {}
    }
    modal.classList.remove('hidden');
    void modal.offsetWidth;
    inputEl.value = '';
    if (charCountEl) {
      charCountEl.textContent = '0 / 60자';
    }
    // 터치 기기(갤럭시 S 울트라 S펜 포함)에서는 자동 focus()를 호출하지 않고, 사용자가 직접 입력란을 터치할 때 네이티브 한글 IME가 열리도록 함
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const isDesktopFinePointer = !isTouchDevice && Boolean(
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
    if (isDesktopFinePointer) {
      inputEl.focus();
    }
  }

  closeShellWriteModal(_keepPlainShell = true) {
    const modal = document.getElementById('shell-write-modal');
    if (modal) modal.classList.add('hidden');
    this.pendingShellWrite = null;
    this.sound.playPop();
  }

  submitShellMessage() {
    const modal = document.getElementById('shell-write-modal');
    const inputEl = document.getElementById('shell-msg-input');
    if (!inputEl || !this.world) return;
    const rawMsg = inputEl.value.replace(/\s+/g, ' ').trim();
    if (!rawMsg) {
      this.sound.playPop();
      this.showToast('🐚', '남길 말을 적어주세요', '');
      inputEl.focus();
      return;
    }

    const validator = window.Game && window.Game.ChatFilter && window.Game.ChatFilter.validateShellLetter;
    const check = typeof validator === 'function'
      ? validator(rawMsg)
      : { ok: !(window.Game && window.Game.ChatFilter && window.Game.ChatFilter.hasProfanity(rawMsg)), text: rawMsg, reason: '부적절한 표현은 조개편지에 쓸 수 없어요.' };

    if (!check.ok) {
      this.sound.playPop();
      this.showToast('🐚', check.reason || '부적절한 표현은 조개편지에 쓸 수 없어요.', '');
      inputEl.focus();
      return;
    }

    if (this.online && typeof this.online.checkShellLetterRateLimit === 'function') {
      const rl = this.online.checkShellLetterRateLimit(check.text);
      if (!rl.ok) {
        this.sound.playPop();
        this.showToast('🐚', rl.reason || '잠시 후 다시 남겨 주세요.', '');
        return;
      }
    }

    if (this.waterState !== 'land' && Math.hypot(this.playerPos.x, this.playerPos.z) <= 21.2) {
      this._setWaterState('land');
    }
    if (this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }

    const info = this.pendingShellWrite || {};
    this.pendingShellWrite = null;
    if (modal) modal.classList.add('hidden');

    const dx = Number.isFinite(info.x) ? info.x : (this.playerPos.x + Math.sin(this.playerRotY) * 0.52);
    const dz = Number.isFinite(info.z) ? info.z : (this.playerPos.z + Math.cos(this.playerRotY) * 0.52);
    const letterKindIdx = 0;
    const nowMs = Date.now();
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;

    const placed = this.world.dropBeachShell(dx, dz, letterKindIdx, false, null, {
      message: check.text,
      author: this.player ? this.player.config.name : '윤슬다이버',
      isRead: false,
      createdAt: nowMs,
      expiresAt: nowMs + ttlMs
    });

    if (placed) {
      if (this.online) {
        if (typeof this.online.recordShellLetterSent === 'function') {
          this.online.recordShellLetterSent(check.text);
        }
        this.online.sendShellDrop(placed);
      }
      this.todaySeaStats.shellsLeft = (this.todaySeaStats.shellsLeft || 0) + 1;
      this._updateTodaySeaCard(0, true);
      this._syncSharedUnreadMessageShellsFromWorld();
      this._saveUserProfile();

      const fxPos = placed.mesh ? placed.mesh.position : this.playerPos;
      this.sound.playTreasureChime(fxPos);
      this.creaturesMgr.spawnHeartBubbles(fxPos, 6, true);
      this.player.triggerHappy(1.5);
      this._triggerNearbyLivingReaction('shell');
      this.showToast('🐚', '조개편지를 놓았어요 (24시간 뒤 자동 삭제)', '');
    }
  }

  openShellReadModal(shell) {
    const modal = document.getElementById('shell-read-modal');
    const kindEl = document.getElementById('shell-read-kind');
    const authorEl = document.getElementById('shell-read-author');
    const msgEl = document.getElementById('shell-read-message');
    const noteEl = document.getElementById('shell-read-wave-note');
    const reportBtn = document.getElementById('shell-report-toggle-btn');
    const reportBox = document.getElementById('shell-report-box');
    if (!modal || !shell) return;

    this._closeQuickTalkPopover();
    this.currentReadingShell = shell;
    if (reportBox) reportBox.classList.add('hidden');
    if (reportBtn) {
      // 내가 직접 놓은 편지만 신고 버튼 숨김 (다른 이용자·기본 안내 편지는 모두 신고 가능)
      const isMyOwnLetter = !shell.isRemote && !shell.isSeedVisitor && !shell.isNatural;
      reportBtn.classList.toggle('hidden', isMyOwnLetter);
    }

    if (kindEl) {
      kindEl.textContent = `${shell.icon || '🐚'} 조개편지`;
    }
    if (authorEl) {
      authorEl.textContent = shell.author
        ? `${shell.author}님의 편지`
        : '바다 여행자의 편지';
    }
    if (msgEl) {
      msgEl.textContent = `“${shell.message}”`;
    }
    if (noteEl) {
      const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
      const expMs = Number(shell.expiresAt) || ((Number(shell.createdAt) || Date.now()) + ttlMs);
      const remainMs = Math.max(0, expMs - Date.now());
      const remainHours = Math.ceil(remainMs / 3600000);
      noteEl.textContent = remainHours >= 1
        ? `약 ${remainHours}시간 뒤 파도에 씻겨 자동 삭제돼요.`
        : '잠시 후 파도에 씻겨 자동 삭제돼요.';
    }
    modal.classList.remove('hidden');
  }

  closeShellReadModal() {
    const modal = document.getElementById('shell-read-modal');
    const reportBox = document.getElementById('shell-report-box');
    if (modal) modal.classList.add('hidden');
    if (reportBox) reportBox.classList.add('hidden');
    this.currentReadingShell = null;
    this.sound.playPop();
  }

  reportCurrentShell(reason = 'profanity') {
    const shell = this.currentReadingShell;
    if (!shell) return;
    if (shell.id) {
      this._getHiddenShellIds().add(String(shell.id));
    }
    if (this.world) {
      this.world.pickupShellItem(shell);
    }
    this._syncSharedUnreadMessageShellsFromWorld();
    if (this.online && shell.id && shell.isRemote && typeof this.online.sendShellReport === 'function') {
      this.online.sendShellReport(shell.id, reason);
    }
    this.closeShellReadModal();
    this.showToast('🚨', '신고 접수 · 내 화면에서 숨겼어요', '');
  }

  _setupAdminShellModerationUI() {
    const openBtn = document.getElementById('open-admin-shells-btn');
    const modal = document.getElementById('admin-shell-modal');
    const closeBtn = document.getElementById('close-admin-shell-btn');
    const pwInput = document.getElementById('admin-pw-input');
    const loadBtn = document.getElementById('admin-load-btn');
    const clearReportedBtn = document.getElementById('admin-clear-reported-btn');
    const resetVisitorsBtn = document.getElementById('admin-reset-visitors-btn');

    if (!modal) return;

    const showAdminEntry = Boolean(window.Game && window.Game.ENV === 'development');
    if (!showAdminEntry) {
      if (openBtn) {
        openBtn.classList.add('hidden');
        openBtn.hidden = true;
        openBtn.style.display = 'none';
      }
      modal.classList.add('hidden');
      return;
    }

    if (openBtn) {
      if (showAdminEntry) {
        openBtn.classList.remove('hidden');
        openBtn.hidden = false;
        openBtn.style.display = '';
      } else {
        openBtn.classList.add('hidden');
        openBtn.hidden = true;
        openBtn.style.display = 'none';
      }

      openBtn.addEventListener('click', () => {
        if (!showAdminEntry) return;
        const accModal = document.getElementById('account-modal');
        if (accModal) accModal.classList.add('hidden');
        modal.classList.remove('hidden');
        this.sound.playPop();
        let savedPw = '';
        try {
          savedPw = sessionStorage.getItem('mulseom_admin_pw') || '';
        } catch (e) {
          savedPw = '';
        }
        if (pwInput && savedPw && !pwInput.value) {
          pwInput.value = savedPw;
        }
        if (pwInput && pwInput.value.trim()) {
          this._loadAdminShellList();
        } else if (pwInput) {
          setTimeout(() => pwInput.focus(), 40);
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
        this.sound.playPop();
      });
    }

    modal.addEventListener('click', e => {
      if (e.target === modal) {
        modal.classList.add('hidden');
      }
    });

    if (loadBtn) {
      loadBtn.addEventListener('click', () => {
        this._loadAdminShellList();
      });
    }

    if (pwInput) {
      pwInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this._loadAdminShellList();
        }
      });
    }

    if (clearReportedBtn) {
      clearReportedBtn.addEventListener('click', () => {
        this._runAdminShellAction('clear_reported', '');
      });
    }

    if (resetVisitorsBtn) {
      resetVisitorsBtn.addEventListener('click', () => {
        this._runAdminShellAction('reset_visitors', '');
      });
    }

    this._adminTargetEnv = 'prod';
    this._adminActiveSection = 'stats';
    this._adminStatViewTab = 'daily';
    this._adminLoadedOnce = false;
    this._adminReportedCount = 0;

    const mainTabBtns = modal.querySelectorAll('.admin-main-tab-btn[data-admin-section]');
    mainTabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = btn.getAttribute('data-admin-section') || 'stats';
        this._switchAdminMainSection(sec);
        this.sound.playPop();
      });
    });
  }

  _switchAdminMainSection(section) {
    this._adminActiveSection = section === 'letters' ? 'letters' : 'stats';
    const statsPanel = document.getElementById('admin-stats-panel');
    const listEl = document.getElementById('admin-shell-list');
    const resetBtn = document.getElementById('admin-reset-visitors-btn');
    const clearBtn = document.getElementById('admin-clear-reported-btn');
    const tabBtns = document.querySelectorAll('#admin-main-tabs .admin-main-tab-btn[data-admin-section]');

    tabBtns.forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-admin-section') === this._adminActiveSection);
    });

    if (statsPanel) {
      statsPanel.classList.toggle('hidden', this._adminActiveSection !== 'stats');
    }
    if (listEl) {
      listEl.classList.toggle('hidden', this._adminActiveSection !== 'letters');
    }
    if (resetBtn) {
      resetBtn.classList.toggle('hidden', !(this._adminLoadedOnce && this._adminActiveSection === 'stats'));
    }
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !(this._adminLoadedOnce && this._adminActiveSection === 'letters' && this._adminReportedCount > 0));
    }
  }

  _formatStayDurationKo(rawSec) {
    const sec = Math.max(0, Math.round(Number(rawSec) || 0));
    if (sec <= 0) return '1분 미만';
    if (sec < 60) return `${sec}초`;
    if (sec < 3600) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return s > 0 ? `${m}분 ${s}초` : `${m}분`;
    }
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return m > 0 ? `${h}시간 ${m}분` : `${h}시간`;
  }

  _getAdminTargetBaseUrl() {
    // 개발계에서도 항상 운영계(mulseom-realtime) 방문자 집계 및 편지 DB를 직접 조회·관리
    return 'https://mulseom-realtime.hazeyourmind.workers.dev';
  }

  _loadAdminShellList() {
    const pwInput = document.getElementById('admin-pw-input');
    const listEl = document.getElementById('admin-shell-list');
    const statusEl = document.getElementById('admin-shell-status');
    const clearBtn = document.getElementById('admin-clear-reported-btn');
    const resetBtn = document.getElementById('admin-reset-visitors-btn');
    const mainTabs = document.getElementById('admin-main-tabs');
    if (!pwInput || !listEl) return;

    const pw = pwInput.value.trim();
    if (!pw) {
      this.showToast('🔒', '운영자 비밀번호를 입력해 주세요', '');
      pwInput.focus();
      return;
    }
    if (!this.online || typeof this.online.adminManageShells !== 'function') {
      this.showToast('🫧', '실시간 서버에 연결 중이에요', '');
      return;
    }

    if (statusEl) statusEl.textContent = '운영계 방문자·머문시간 집계 및 편지 목록을 불러오는 중...';
    this.online.adminManageShells(pw, 'list', '', this._getAdminTargetBaseUrl())
      .then(data => {
        try {
          sessionStorage.setItem('mulseom_admin_pw', pw);
        } catch (e) {
          // 무시
        }
        this._adminLoadedOnce = true;
        if (mainTabs) mainTabs.classList.remove('hidden');
        this._lastAdminStatsData = { stats: data.stats, rootData: data };
        this._renderAdminStatsPanel(data.stats, data);
        const items = Array.isArray(data.shells) ? data.shells : (Array.isArray(data.letters) ? data.letters : []);
        this._renderAdminShellItems(items);
        this._switchAdminMainSection(this._adminActiveSection || 'stats');
      })
      .catch(err => {
        this._adminLoadedOnce = false;
        if (clearBtn) clearBtn.classList.add('hidden');
        if (resetBtn) resetBtn.classList.add('hidden');
        if (mainTabs) mainTabs.classList.add('hidden');
        if (statusEl) statusEl.textContent = (err && err.message) || '인증에 실패했어요.';
        this.showToast('🔒', (err && err.message) || '비밀번호를 확인해 주세요', '');
      });
  }

  _runAdminShellAction(action, shellId) {
    const pwInput = document.getElementById('admin-pw-input');
    const pw = pwInput ? pwInput.value.trim() : '';
    if (!pw || !this.online || typeof this.online.adminManageShells !== 'function') return;

    this.online.adminManageShells(pw, action, shellId, this._getAdminTargetBaseUrl())
      .then(data => {
        const list = Array.isArray(data.shells) ? data.shells : (Array.isArray(data.letters) ? data.letters : []);
        if ((action === 'hide' || action === 'delete') && shellId && this.world) {
          const target = (this.world.droppedShells || []).find(s => s && s.id === shellId);
          if (target) this.world.pickupShellItem(target);
        } else if (action === 'clear_reported' && this.world) {
          const aliveIds = new Set(list.filter(s => !s.hidden).map(s => s.id));
          const toRemove = (this.world.droppedShells || []).filter(s => s && s.message && !s.isSeedVisitor && !aliveIds.has(s.id));
          toRemove.forEach(s => this.world.pickupShellItem(s));
        } else if (action === 'reset_visitors') {
          const liveNow = Math.max(1, Number(this.liveOnlineCount) || 1);
          this.todayVisitorCount = liveNow;
          if (typeof this._renderLivePresenceCounts === 'function') {
            this._renderLivePresenceCounts();
          }
        }
        this._lastAdminStatsData = { stats: data.stats, rootData: data };
        this._renderAdminStatsPanel(data.stats, data);
        this._renderAdminShellItems(list);
        this._switchAdminMainSection(this._adminActiveSection || 'stats');
        const msgMap = {
          hide: '편지를 숨겼어요',
          unhide: '편지 숨김을 해제했어요',
          delete: '편지를 영구 삭제했어요',
          clear_reported: '신고된 편지를 모두 삭제했어요',
          reset_visitors: '오늘 방문자 수를 초기화했어요'
        };
        if (msgMap[action]) {
          this.showToast('🛡️', msgMap[action], '');
        }
      })
      .catch(err => {
        this.showToast('🔒', (err && err.message) || '요청을 처리하지 못했어요', '');
      });
  }

  _renderAdminStatsPanel(stats, rootData) {
    const panel = document.getElementById('admin-stats-panel');
    if (!panel) return;
    if (!stats || !stats.dbBound) {
      panel.innerHTML = `<div class="admin-empty-msg">통계 데이터를 불러오지 못했어요.</div>`;
      return;
    }
    const byP = stats.byProvider || { kakao: 0, naver: 0, google: 0 };
    const totalMembers = Number(stats.totalMembers) || 0;
    const todayVisitors = Math.max(
      Number(stats.todayVisitors) || 0,
      Number(rootData && rootData.todayCount) || 0
    );
    const todayTotalStaySec = Number(stats.todayTotalStaySec) || 0;
    const todayAvgStaySec = Number(stats.todayAvgStaySec) || (todayVisitors > 0 ? Math.round(todayTotalStaySec / todayVisitors) : 0);
    const todayNew = Number(stats.todayNewMembers) || 0;
    const todayActive = Number(stats.todayActiveMembers) || 0;
    const onlineNow = Number(rootData && rootData.onlineCount) || 0;
    const activeTab = this._adminStatViewTab || 'daily';

    const dailySeries = Array.isArray(stats.dailySeries) ? stats.dailySeries.slice(0, 30) : [];
    const dailyRowsHtml = dailySeries.map(r => {
      const dStr = String(r.date || '');
      const vis = Number(r.visitors) || 0;
      const avgStay = vis > 0 ? this._formatStayDurationKo(r.avgStaySec) : '-';
      const totStay = vis > 0 && Number(r.totalStaySec) > 0 ? this._formatStayDurationKo(r.totalStaySec) : '';
      const nw = Number(r.newMembers) || 0;
      const act = Number(r.activeMembers) || 0;
      return `<tr>
        <td>${dStr}</td>
        <td class="num">${vis.toLocaleString('ko-KR')}명</td>
        <td class="num">${avgStay}${totStay ? ` <span style="opacity:0.7;font-size:10px;">(총 ${totStay})</span>` : ''}</td>
        <td class="num">${nw.toLocaleString('ko-KR')}명 <span style="opacity:0.72;font-size:10px;">(카${r.kakaoNew || 0}·네${r.naverNew || 0}·구${r.googleNew || 0})</span></td>
        <td class="num">${act.toLocaleString('ko-KR')}명</td>
      </tr>`;
    }).join('');

    const recentVisitors = Array.isArray(stats.recentVisitors) ? stats.recentVisitors.slice(0, 50) : [];
    const visitorRowsHtml = recentVisitors.length > 0
      ? recentVisitors.map(v => {
          const tStr = v.lastSeenAt
            ? new Date(v.lastSeenAt + 9 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ')
            : String(v.dateKey || '-');
          const nick = String(v.nickname || '바다 여행자').replace(/[<>&"']/g, '');
          const badge = v.isMember
            ? `<span style="color:#7dd3fc;font-size:10px;">회원</span>`
            : `<span style="opacity:0.7;font-size:10px;">방문자</span>`;
          const liveBadge = v.isOnline
            ? ` <span style="color:#34d399;font-size:10px;font-weight:700;">●접속중</span>`
            : '';
          const stayStr = this._formatStayDurationKo(v.staySec);
          return `<tr>
            <td>${tStr}</td>
            <td>${nick} ${badge}${liveBadge}</td>
            <td class="num">${stayStr}</td>
          </tr>`;
        }).join('')
      : `<tr><td colspan="3" style="text-align:center;opacity:0.75;padding:8px;">아직 집계된 방문 기록이 없어요</td></tr>`;

    const monthlySeries = Array.isArray(stats.monthlySeries) ? stats.monthlySeries : [];
    const monthlyRowsHtml = monthlySeries.map(r => {
      const mStr = String(r.month || '');
      const vis = Number(r.visitors) || 0;
      const uniq = Number(r.uniqueVisitors) || 0;
      const avgStay = vis > 0 ? this._formatStayDurationKo(r.avgStaySec) : '-';
      const nw = Number(r.newMembers) || 0;
      const act = Number(r.activeMembers) || 0;
      return `<tr>
        <td>${mStr}</td>
        <td class="num">${vis.toLocaleString('ko-KR')}명 <span style="opacity:0.72;font-size:10px;">(순 ${uniq})</span></td>
        <td class="num">${avgStay}</td>
        <td class="num">${nw.toLocaleString('ko-KR')}명 <span style="opacity:0.72;font-size:10px;">(카${r.kakaoNew || 0}·네${r.naverNew || 0}·구${r.googleNew || 0})</span></td>
        <td class="num">${act.toLocaleString('ko-KR')}회</td>
      </tr>`;
    }).join('');

    const recentUsers = Array.isArray(stats.recentUsers) ? stats.recentUsers.slice(0, 30) : [];
    const userRowsHtml = recentUsers.length > 0
      ? recentUsers.map(u => {
          const dt = u.createdAt ? new Date(u.createdAt + 9 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') : '-';
          const nick = String(u.nickname || '별명 미설정').replace(/[<>&"']/g, '');
          const pLabel = String(u.providerLabel || u.provider || '').replace(/[<>&"']/g, '');
          return `<tr>
            <td>${nick}</td>
            <td>${pLabel}</td>
            <td class="num">${dt}</td>
          </tr>`;
        }).join('')
      : `<tr><td colspan="3" style="text-align:center;opacity:0.75;padding:8px;">아직 가입한 소셜 회원이 없어요</td></tr>`;

    let detailTableHtml = '';
    if (activeTab === 'visitors') {
      detailTableHtml = `
        <div class="admin-sub-title">⏱️ 최근 방문자별 머문시간 기록 (최신 50건, KST)</div>
        <table class="admin-mini-table">
          <thead>
            <tr><th>최근 접속(월-일 시:분)</th><th>다이버 별명 · 구분</th><th class="num">머문 시간</th></tr>
          </thead>
          <tbody>${visitorRowsHtml}</tbody>
        </table>
      `;
    } else if (activeTab === 'monthly') {
      detailTableHtml = `
        <div class="admin-sub-title">🗓️ 월별 누적 방문자 · 머문시간 · 가입 통계 (최근 12개월)</div>
        <table class="admin-mini-table">
          <thead>
            <tr><th>년-월</th><th class="num">월간 방문(순방문)</th><th class="num">평균 머문시간</th><th class="num">신규 가입</th><th class="num">로그인</th></tr>
          </thead>
          <tbody>${monthlyRowsHtml}</tbody>
        </table>
      `;
    } else if (activeTab === 'users') {
      detailTableHtml = `
        <div class="admin-sub-title">👥 가입 회원 목록 (최신 30명)</div>
        <table class="admin-mini-table">
          <thead>
            <tr><th>별명</th><th>소셜</th><th class="num">가입일시(KST)</th></tr>
          </thead>
          <tbody>${userRowsHtml}</tbody>
        </table>
      `;
    } else {
      detailTableHtml = `
        <div class="admin-sub-title">📅 일별 방문자 · 머문시간 · 가입 통계 (최근 30일, KST)</div>
        <table class="admin-mini-table">
          <thead>
            <tr><th>날짜</th><th class="num">방문자</th><th class="num">머문시간(평균)</th><th class="num">신규 가입</th><th class="num">로그인</th></tr>
          </thead>
          <tbody>${dailyRowsHtml}</tbody>
        </table>
      `;
    }

    panel.innerHTML = `
      <div class="admin-kpi-grid">
        <div class="admin-kpi-box">
          <span class="admin-kpi-label">오늘 운영계 방문자</span>
          <span class="admin-kpi-val">${todayVisitors.toLocaleString('ko-KR')}명</span>
          <span class="admin-kpi-sub">현재 채널 실시간 접속 ${onlineNow}명</span>
        </div>
        <div class="admin-kpi-box">
          <span class="admin-kpi-label">오늘 평균 머문시간</span>
          <span class="admin-kpi-val">${todayVisitors > 0 ? this._formatStayDurationKo(todayAvgStaySec) : '-'}</span>
          <span class="admin-kpi-sub">오늘 총 체류 ${todayVisitors > 0 ? this._formatStayDurationKo(todayTotalStaySec) : '0분'}</span>
        </div>
        <div class="admin-kpi-box">
          <span class="admin-kpi-label">현재 총 회원 수</span>
          <span class="admin-kpi-val">${totalMembers.toLocaleString('ko-KR')}명</span>
          <span class="admin-kpi-sub">카카오 ${byP.kakao || 0} · 네이버 ${byP.naver || 0} · 구글 ${byP.google || 0}</span>
        </div>
        <div class="admin-kpi-box">
          <span class="admin-kpi-label">오늘 가입 · 로그인(DAU)</span>
          <span class="admin-kpi-val">신규 ${todayNew}명 · 접속 ${todayActive}명</span>
          <span class="admin-kpi-sub">${stats.todayDate || ''} 기준</span>
        </div>
      </div>
      <div class="admin-stat-tabs">
        <button type="button" class="admin-stat-tab-btn title-font ${activeTab === 'daily' ? 'active' : ''}" data-stat-tab="daily">📅 일별 집계</button>
        <button type="button" class="admin-stat-tab-btn title-font ${activeTab === 'visitors' ? 'active' : ''}" data-stat-tab="visitors">⏱️ 머문시간 목록</button>
        <button type="button" class="admin-stat-tab-btn title-font ${activeTab === 'monthly' ? 'active' : ''}" data-stat-tab="monthly">🗓️ 월별 집계</button>
        <button type="button" class="admin-stat-tab-btn title-font ${activeTab === 'users' ? 'active' : ''}" data-stat-tab="users">👥 가입 회원</button>
      </div>
      ${detailTableHtml}
    `;

    panel.querySelectorAll('.admin-stat-tab-btn[data-stat-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._adminStatViewTab = btn.getAttribute('data-stat-tab') || 'daily';
        this.sound.playPop();
        if (this._lastAdminStatsData) {
          this._renderAdminStatsPanel(this._lastAdminStatsData.stats, this._lastAdminStatsData.rootData);
        }
      });
    });
  }

  _renderAdminShellItems(shells) {
    const listEl = document.getElementById('admin-shell-list');
    const statusEl = document.getElementById('admin-shell-status');
    const clearBtn = document.getElementById('admin-clear-reported-btn');
    const lettersTabBtn = document.getElementById('admin-tab-letters-btn');
    if (!listEl) return;

    const letters = (shells || []).filter(s => s && s.message);
    letters.sort((a, b) => {
      const ra = Number(a.reportCount) || 0;
      const rb = Number(b.reportCount) || 0;
      if (rb !== ra) return rb - ra;
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
    });

    const reportedCount = letters.filter(s => (Number(s.reportCount) || 0) > 0).length;
    this._adminReportedCount = reportedCount;
    if (lettersTabBtn) {
      lettersTabBtn.textContent = `🐚 조개편지 관리 (${letters.length}${reportedCount > 0 ? ' · 🚨' + reportedCount : ''})`;
    }
    if (statusEl) {
      statusEl.textContent = `운영계 방문 집계 완료 · 현재 편지 ${letters.length}개 (신고 ${reportedCount}건)`;
    }
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !(this._adminActiveSection === 'letters' && reportedCount > 0));
    }

    listEl.innerHTML = '';
    if (letters.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'admin-empty-msg';
      empty.textContent = '현재 해변에 남겨진 조개편지가 없어요.';
      listEl.appendChild(empty);
      return;
    }

    const reasonLabelMap = {
      profanity: '욕설·비속어',
      sexual: '음담패설·성희롱',
      contact_ad: '연락처·광고',
      harassment_spam: '혐오·도배'
    };

    letters.forEach(sh => {
      const card = document.createElement('div');
      const rCount = Number(sh.reportCount) || 0;
      card.className = 'admin-shell-item' + (rCount > 0 ? ' is-reported' : '') + (sh.hidden ? ' is-hidden' : '');

      const top = document.createElement('div');
      top.className = 'admin-shell-top';

      const authorEl = document.createElement('span');
      authorEl.className = 'admin-shell-author';
      authorEl.textContent = sh.author || '익명';

      const badge = document.createElement('span');
      if (rCount > 0) {
        const rLabels = Array.isArray(sh.reasons)
          ? Array.from(new Set(sh.reasons.map(r => reasonLabelMap[r] || r))).join(', ')
          : '';
        badge.className = 'admin-shell-badge reported';
        badge.textContent = `🚨 신고 ${rCount}건${rLabels ? ' · ' + rLabels : ''}`;
      } else if (sh.hidden) {
        badge.className = 'admin-shell-badge hidden-state';
        badge.textContent = '🙈 숨김 중';
      } else {
        badge.className = 'admin-shell-badge';
        badge.textContent = '🌊 노출 중';
      }

      top.appendChild(authorEl);
      top.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'admin-shell-msg';
      body.textContent = `“${sh.message || ''}”`;

      const foot = document.createElement('div');
      foot.className = 'admin-shell-foot';

      const meta = document.createElement('span');
      meta.className = 'admin-shell-time';
      const remainH = Math.max(0, Math.ceil(((Number(sh.expiresAt) || 0) - Date.now()) / 3600000));
      meta.textContent = `약 ${remainH}시간 남음`;

      const actions = document.createElement('div');
      actions.className = 'admin-shell-btns';

      const toggleHideBtn = document.createElement('button');
      toggleHideBtn.type = 'button';
      toggleHideBtn.className = 'admin-act-btn';
      toggleHideBtn.textContent = sh.hidden ? '숨김해제' : '숨기기';
      toggleHideBtn.addEventListener('click', () => {
        this._runAdminShellAction(sh.hidden ? 'unhide' : 'hide', sh.id);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'admin-act-btn delete';
      delBtn.textContent = '영구삭제';
      delBtn.addEventListener('click', () => {
        this._runAdminShellAction('delete', sh.id);
      });

      actions.appendChild(toggleHideBtn);
      actions.appendChild(delBtn);

      foot.appendChild(meta);
      foot.appendChild(actions);

      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(foot);
      listEl.appendChild(card);
    });
  }

  _getAllLiveDivers() {
    const all = Array.isArray(this.npcs) ? this.npcs.slice() : [];
    const realmKeys = Object.keys(this.realmNpcs || {});
    for (let i = 0; i < realmKeys.length; i++) {
      const arr = this.realmNpcs[realmKeys[i]];
      if (Array.isArray(arr)) {
        for (let j = 0; j < arr.length; j++) {
          all.push(arr[j]);
        }
      }
    }
    return all;
  }

  _getDiverZoneShortLabel(npc) {
    if (!npc || !npc.cfg) return '물멍섬';
    if (npc.isRemotePlayer) {
      if (npc.spaceId === 'my_sanctuary') return '개인 해변 아지트';
      if (npc.spaceId && npc.spaceId !== 'public') {
        const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
        return sp ? sp.title : '비밀 명소';
      }
      const st = npc.animState || {};
      if (st.rs) return '해저 노천 온천';
      if (st.tw) return '모래섬 해변';
      if (st.sf) return '해변 앞바다';
      if (st.uw) return '공개 바다';
      return '모래섬 해변';
    }
    if (npc.spaceId && npc.spaceId !== 'public') {
      const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
      return sp ? sp.title : '비밀 명소';
    }
    if (npc.restSeat || npc.cfg.mode === 'hotspring') return '해저 노천 온천';
    if (npc.cfg.mode === 'beach_towel' || npc.cfg.mode === 'beach_shell_picker' || npc.cfg.mode === 'walk') {
      return '모래섬 해변';
    }
    if (npc.cfg.mode === 'shore_swim') return '해변 앞바다';
    return '공개 바다';
  }

  _getMyLiveStatusInfo() {
    if (this.activeSpace === 'my_sanctuary') {
      return { zone: '내 해변 아지트', detail: '개인 해변 모래톱에서 쉬는 중' };
    }
    if (this.activeSpace && this.activeSpace !== 'public') {
      const sp = (this.world && this.world.secretSpots || []).find(s => s.id === this.activeSpace);
      const title = sp ? sp.title : '비밀 명소';
      return { zone: title, detail: `${title} 유영 감상 중` };
    }
    if (this.isPlayerResting && !this.restingAtSanctuary) {
      return { zone: '해저 노천 온천', detail: '해저 노천 온천 스파 휴식 중' };
    }
    if (this.isLyingOnTowel) {
      return { zone: '모래섬 해변', detail: '모래섬 해변 타올에 누워 쉬는 중' };
    }
    if (this.waterState === 'land') {
      if (this._onFloatingIceberg) {
        return { zone: '펭귄 빙하섬', detail: '만년설 유빙 설원 위 산책 중' };
      }
      return { zone: '모래섬 해변', detail: '고운 모래섬 백사장 산책 중' };
    }
    if (this.waterState === 'surface') {
      return { zone: '해변 앞바다', detail: '윤슬 반짝이는 수면 유영 중' };
    }
    return { zone: '공개 바다', detail: '푸른 바닷속 잠수 유영 중' };
  }

  _getDiverLiveStatusText(npc) {
    if (!npc || !npc.cfg) return '물멍섬 체류 중';
    if (npc.isRemotePlayer) {
      const live = '● 실시간 다이버';
      const buddyId = npc.cfg.buddySpeciesId || '';
      const buddySpec = buddyId
        ? (window.Game.FISH_CATALOG || []).find(f => f && f.id === buddyId)
        : null;
      const buddySuffix = buddySpec ? ` · 단짝 ${buddySpec.icon} ${buddySpec.name} 동행` : '';
      if (npc.spaceId === 'my_sanctuary') return `${live} · 개인 해변 아지트에서 쉬는 중${buddySuffix}`;
      if (npc.spaceId && npc.spaceId !== 'public') {
        const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
        return `${live} · ${sp ? sp.title : '비밀 명소'} 유영 중${buddySuffix}`;
      }
      const st = npc.animState || {};
      if (st.rs) return `${live} · 해저 노천 온천 스파 휴식 중${buddySuffix}`;
      if (st.tw) return `${live} · 모래섬 해변 타올에 누워 쉬는 중${buddySuffix}`;
      if (st.sf) return `${live} · 해변 앞바다 수면 유영 중${buddySuffix}`;
      if (st.uw) return `${live} · 공개 바닷속 잠수 유영 중${buddySuffix}`;
      return `${live} · 모래섬 해변 산책 중${buddySuffix}`;
    }
    if (npc.cfg.statusLabel) return `● ${npc.cfg.statusLabel}`;
    if (npc.spaceId && npc.spaceId !== 'public') {
      const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
      return `● ${sp ? sp.title : '비밀 명소'} 유영 중`;
    }
    if (npc.restSeat) return '● 해저 노천 온천 스파 휴식 중';
    if (npc.cfg.mode === 'beach_towel') return '● 모래섬 해변 타올에 누워 쉬는 중';
    if (npc.cfg.mode === 'shore_swim') return '● 해변 앞바다에서 수영 중';
    if (npc.cfg.mode === 'beach_shell_picker') return '● 모래사장에서 조개를 줍는 중';
    return '● 공개 바다 유영 중';
  }

  isFriendAccepted(name) {
    if (!name || ALL_NPC_NAMES.has(name)) return false;
    return Array.isArray(this.favoriteFriends) && this.favoriteFriends.some(f => f && f.name === name);
  }

  _getPendingFriendRequest(name) {
    if (!name || ALL_NPC_NAMES.has(name) || !Array.isArray(this.pendingFriendRequests)) return null;
    return this.pendingFriendRequests.find(r => r && r.name === name) || null;
  }

  isPendingFriendRequest(name) {
    return Boolean(this._getPendingFriendRequest(name));
  }

  openDiverCardPopover(npc) {
    if (!npc || !npc.cfg || !npc.isRemotePlayer) return;
    this.selectedDiverNpc = npc;
    const pop = document.getElementById('diver-card-popover');
    const nameEl = document.getElementById('diver-card-name');
    const badgeEl = document.getElementById('diver-card-badge');
    const statusEl = document.getElementById('diver-card-status');
    const favBtn = document.getElementById('diver-fav-btn');
    if (!pop) return;

    if (nameEl) nameEl.textContent = npc.cfg.name;
    if (statusEl) statusEl.textContent = this._getDiverLiveStatusText(npc).replace(/^●\s*/, '');

    // NPC는 친구 추가 불가 — 실제 접속한 다이버(isRemotePlayer)에게만 친구 요청 버튼 노출
    if (!npc.isRemotePlayer) {
      if (badgeEl) {
        badgeEl.textContent = this._getDiverZoneShortLabel(npc);
        badgeEl.classList.remove('is-friend', 'is-pending');
      }
      if (favBtn) {
        favBtn.classList.add('hidden');
        favBtn.disabled = true;
      }
      pop.classList.remove('hidden');
      document.body.classList.add('diver-card-open');
      return;
    }

    const isFav = this.isFriendAccepted(npc.cfg.name);
    // 친구 추가는 소셜 로그인 회원끼리만: 나 또는 상대가 방문자면 친구 버튼을 숨김 (이미 친구면 해제 버튼만 유지)
    const canFriend = this._canFriendWithPeer(npc);
    const pendingReq = !isFav && canFriend ? this._getPendingFriendRequest(npc.cfg.name) : null;
    const isPending = Boolean(pendingReq);
    const isIncoming = Boolean(pendingReq && pendingReq.direction === 'in');
    if (badgeEl) {
      badgeEl.textContent = isFav
        ? '★ 내 친구'
        : (isIncoming ? '💌 친구 요청 도착' : (isPending ? '⏳ 수락 대기 중' : this._getDiverZoneShortLabel(npc)));
      badgeEl.classList.toggle('is-friend', isFav);
      badgeEl.classList.toggle('is-pending', isPending);
    }
    if (favBtn && !isFav && !canFriend) {
      favBtn.classList.add('hidden');
      favBtn.disabled = true;
    } else if (favBtn) {
      favBtn.classList.remove('hidden');
      favBtn.disabled = false;
      favBtn.classList.toggle('saved', isFav);
      favBtn.classList.toggle('pending', isPending && !isIncoming);
      favBtn.textContent = isFav
        ? '★ 내 친구 (해제)'
        : (isIncoming
          ? '💌 친구 요청 수락하기'
          : (isPending ? '⏳ 수락 대기 중 (취소)' : '💌 친구 요청 보내기'));
    }
    pop.classList.remove('hidden');
    document.body.classList.add('diver-card-open');
  }

  closeDiverCardPopover() {
    this.selectedDiverNpc = null;
    const pop = document.getElementById('diver-card-popover');
    if (pop) pop.classList.add('hidden');
    document.body.classList.remove('diver-card-open');
  }

  openFriendsModal() {
    this.openAccountModal('friends', true);
  }

  closeFriendsModal(playSound = true) {
    let closedAny = false;
    const modal = document.getElementById('friends-modal');
    if (modal && !modal.classList.contains('hidden')) {
      modal.classList.add('hidden');
      closedAny = true;
    }
    const accModal = document.getElementById('account-modal');
    if (accModal && !accModal.classList.contains('hidden') && this.activeAccountTab === 'friends') {
      accModal.classList.add('hidden');
      closedAny = true;
    }
    if (closedAny && playSound && this.sound) this.sound.playPop();
  }

  setFriendsModalTab(_tab = 'favorites', playSound = false) {
    this.activeFriendsTab = 'favorites';
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    if (playSound && this.sound) this.sound.playPop();
  }

  _syncFriendsBadgesUI() {
    const favs = Array.isArray(this.favoriteFriends) ? this.favoriteFriends : [];
    const pending = Array.isArray(this.pendingFriendRequests) ? this.pendingFriendRequests : [];
    let onlineFavCount = 0;
    for (let i = 0; i < favs.length; i++) {
      if (this._findDiverByName(favs[i].name)) onlineFavCount++;
    }

    const accFriendsBadge = document.getElementById('account-friends-count-badge');
    if (accFriendsBadge) {
      accFriendsBadge.textContent = pending.length > 0
        ? `${favs.length}명 · 요청 ${pending.length}`
        : `${favs.length}명`;
    }
    const shortcutBtn = document.getElementById('account-open-friends-btn');
    if (shortcutBtn) {
      shortcutBtn.textContent = favs.length > 0
        ? `★ 내 바다 친구 ${favs.length}명 보기`
        : '★ 내 바다 친구 목록 보기';
    }
    const topLabel = document.getElementById('friends-top-label');
    if (topLabel) {
      topLabel.textContent = '';
      topLabel.classList.add('hidden');
    }
    const railDot = document.getElementById('friends-rail-dot');
    if (railDot) {
      railDot.classList.add('hidden');
    }
    const guestHint = document.getElementById('friends-guest-save-hint');
    if (guestHint) {
      guestHint.classList.toggle('hidden', this.isLoggedInAccount());
    }
  }

  // 나와 상대 모두 소셜 로그인 회원일 때만 친구 추가 가능
  _canFriendWithPeer(npc) {
    return Boolean(
      this.isLoggedInAccount() &&
      npc && npc.isRemotePlayer && npc.isMember &&
      npc.cfg && npc.cfg.name && !ALL_NPC_NAMES.has(npc.cfg.name)
    );
  }

  sendFriendRequest(npc, keepCardClosed = false) {
    // NPC는 친구 추가 불가 (오직 실제 접속 플레이어만 가능)
    if (!npc || !npc.isRemotePlayer || !npc.cfg || !npc.cfg.name || ALL_NPC_NAMES.has(npc.cfg.name)) {
      return false;
    }
    // 소셜 로그인 회원끼리만 친구 추가 가능
    if (!this._canFriendWithPeer(npc)) return false;
    const targetName = npc.cfg.name;
    if (this.isFriendAccepted(targetName)) return false;

    const existingReq = this._getPendingFriendRequest(targetName);
    if (existingReq) {
      if (existingReq.direction === 'in') {
        return this.respondIncomingFriendRequest(targetName, true, keepCardClosed);
      }
      return false;
    }

    this.sound.ensureReady();
    this.pendingFriendRequests.push({
      name: targetName,
      peerId: npc.id || '',
      direction: 'out',
      spaceId: npc.spaceId || 'public',
      requestedAt: Date.now()
    });

    if (this.online && typeof this.online.sendFriendRequest === 'function') {
      this.online.sendFriendRequest(npc.id, targetName);
    }

    this.sound.playPop();
    if (this.creaturesMgr && npc.char) {
      this.creaturesMgr.spawnHeartBubbles(npc.char.group.position, 4, false);
    }
    this.showToast(
      '💌',
      `${targetName}님에게 친구 요청을 보냈어요`,
      '상대방이 요청을 수락하면 내 바다 친구 창에 추가됩니다.'
    );

    this._saveUserProfile();
    if (!keepCardClosed && this.selectedDiverNpc && this.selectedDiverNpc.cfg.name === targetName) {
      this.openDiverCardPopover(npc);
    }
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    this._syncFriendsBadgesUI();
    return true;
  }

  respondIncomingFriendRequest(name, accepted = true, keepCardClosed = false) {
    if (!name || ALL_NPC_NAMES.has(name)) return false;
    const reqObj = this._getPendingFriendRequest(name);
    const livePeer = this._findDiverByName(name);
    const peerId = (reqObj && reqObj.peerId) || (livePeer && livePeer.id) || '';

    if (this.online && typeof this.online.sendFriendResponse === 'function') {
      this.online.sendFriendResponse(peerId, name, accepted);
    }

    if (accepted) {
      return this.acceptPendingFriendRequest(name, true);
    }

    this.pendingFriendRequests = (this.pendingFriendRequests || []).filter(r => r && r.name !== name);
    if (this.sound) this.sound.playPop();
    this.showToast('🫧', `${name}님의 친구 요청을 닫았어요`, '언제든 다시 만나면 친구 요청을 주고받을 수 있어요.');
    this._saveUserProfile();
    if (!keepCardClosed && this.selectedDiverNpc && this.selectedDiverNpc.cfg && this.selectedDiverNpc.cfg.name === name) {
      this.openDiverCardPopover(this.selectedDiverNpc);
    }
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    this._syncFriendsBadgesUI();
    return true;
  }

  cancelFriendRequest(name, showNotice = true, keepCardClosed = false) {
    if (!name || !Array.isArray(this.pendingFriendRequests)) return false;
    const prevLen = this.pendingFriendRequests.length;
    this.pendingFriendRequests = this.pendingFriendRequests.filter(r => r && r.name !== name);
    if (this.pendingFriendRequests.length === prevLen) return false;

    if (showNotice) {
      this.sound.playPop();
      this.showToast('⏳', `${name}님에게 보낸 친구 요청을 취소했어요`, '언제든 다이버 프로필에서 다시 친구 요청을 보낼 수 있어요.');
    }
    this._saveUserProfile();
    if (!keepCardClosed && this.selectedDiverNpc && this.selectedDiverNpc.cfg.name === name) {
      this.openDiverCardPopover(this.selectedDiverNpc);
    }
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    this._syncFriendsBadgesUI();
    return true;
  }

  acceptPendingFriendRequest(name, showNotice = true) {
    if (!name || ALL_NPC_NAMES.has(name)) return false;
    const reqIdx = Array.isArray(this.pendingFriendRequests)
      ? this.pendingFriendRequests.findIndex(r => r && r.name === name)
      : -1;
    const reqObj = reqIdx >= 0 ? this.pendingFriendRequests[reqIdx] : null;
    const wasIncoming = Boolean(reqObj && reqObj.direction === 'in');
    if (reqIdx >= 0) {
      this.pendingFriendRequests.splice(reqIdx, 1);
    }

    const liveNpc = this._findDiverByName(name);
    if (!this.isFriendAccepted(name)) {
      this.favoriteFriends.push({
        name,
        spaceId: (liveNpc && liveNpc.spaceId) || (reqObj && reqObj.spaceId) || 'public',
        addedAt: Date.now()
      });
    }

    if (liveNpc && liveNpc.char) {
      if (typeof liveNpc.char.triggerEmote === 'function') liveNpc.char.triggerEmote('wave', 2.4);
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnHeartBubbles(liveNpc.char.group.position, 8, true);
      }
    }
    if (liveNpc && liveNpc.label) {
      this.showSpeechBubble(liveNpc.label, '반가워요! 우리 바다 친구 해요 ✨', 4.2);
    }

    if (showNotice) {
      if (this.sound) {
        this.sound.playTreasureChime(liveNpc && liveNpc.char ? liveNpc.char.group.position : this.playerPos);
      }
      const guideMsg = this.isLoggedInAccount()
        ? '이제 ‘내 바다 친구’ 창에서 접속 위치를 확인하고 옆으로 갈 수 있어요!'
        : '‘내 바다 친구’ 창에 추가되었으며, 프로필을 만들어 두면 이 브라우저에서 다음 방문 때도 유지돼요.';
      const titleMsg = wasIncoming
        ? `${name}님과 바다 친구가 되었어요!`
        : `${name}님이 친구 요청을 수락했어요!`;
      this.showToast('🤝', titleMsg, guideMsg);
    }

    this._saveUserProfile();
    if (this.selectedDiverNpc && this.selectedDiverNpc.cfg && this.selectedDiverNpc.cfg.name === name) {
      this.openDiverCardPopover(this.selectedDiverNpc);
    }
    this._renderPendingFriendRequestsUI();
    this._renderFriendsListUI();
    this._syncFriendsBadgesUI();
    return true;
  }

  _updatePendingFriendRequests(_dt) {
    // 실제 접속자 간 실시간 수락 방식으로 동작하므로 자동 수락 타이머는 사용하지 않음
  }

  toggleFavoriteFriend(npc, keepCardClosed = false) {
    if (!npc || !npc.isRemotePlayer || !npc.cfg || ALL_NPC_NAMES.has(npc.cfg.name)) return false;
    this.sound.ensureReady();
    const targetName = npc.cfg.name;

    if (this.isFriendAccepted(targetName)) {
      this.favoriteFriends = this.favoriteFriends.filter(f => f && f.name !== targetName);
      this.sound.playPop();
      this.showToast('☆', `${targetName}님을 내 친구 목록에서 해제했어요`, '언제든 다이버에게 다시 친구 요청을 보낼 수 있어요.');
      this._saveUserProfile();
      if (!keepCardClosed && this.selectedDiverNpc && this.selectedDiverNpc.cfg.name === targetName) {
        this.openDiverCardPopover(npc);
      }
      this._renderPendingFriendRequestsUI();
      this._renderFriendsListUI();
      this._syncFriendsBadgesUI();
      return true;
    }

    const pendingReq = this._getPendingFriendRequest(targetName);
    if (pendingReq) {
      if (pendingReq.direction === 'in') {
        return this.respondIncomingFriendRequest(targetName, true, keepCardClosed);
      }
      return this.cancelFriendRequest(targetName, true, keepCardClosed);
    }

    return this.sendFriendRequest(npc, keepCardClosed);
  }

  _findDiverByName(name) {
    if (!name || ALL_NPC_NAMES.has(name)) return null;
    if (this.remotePeers) {
      for (const peer of this.remotePeers.values()) {
        if (peer && peer.cfg && peer.cfg.name === name) return peer;
      }
    }
    return null;
  }

  _renderPendingFriendRequestsUI() {
    const secEl = document.getElementById('pending-friends-section');
    const badgeEl = document.getElementById('pending-friends-badge');
    const listEl = document.getElementById('pending-friends-list');
    const pending = Array.isArray(this.pendingFriendRequests) ? this.pendingFriendRequests : [];

    if (badgeEl) badgeEl.textContent = pending.length > 0 ? `대기 ${pending.length}명` : '0명';
    if (!secEl || !listEl) return;

    listEl.innerHTML = '';
    if (pending.length === 0) {
      secEl.classList.add('hidden');
      return;
    }

    secEl.classList.remove('hidden');
    pending.forEach(req => {
      if (!req || !req.name) return;
      const isIncoming = req.direction === 'in';
      const liveNpc = this._findDiverByName(req.name);
      const row = document.createElement('div');
      row.className = 'friend-row';

      const info = document.createElement('div');
      info.className = 'friend-row-info';

      const nameLine = document.createElement('div');
      nameLine.className = 'friend-row-name title-font';
      const dot = document.createElement('span');
      dot.className = 'friend-dot pending';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = req.name;
      nameLine.appendChild(dot);
      nameLine.appendChild(nameSpan);

      if (liveNpc) {
        const zoneChip = document.createElement('span');
        zoneChip.className = 'friend-zone-chip';
        zoneChip.textContent = this._getDiverZoneShortLabel(liveNpc);
        nameLine.appendChild(zoneChip);
      }

      const where = document.createElement('div');
      where.className = 'friend-row-where';
      where.textContent = isIncoming
        ? '내게 바다 친구 요청을 보냈어요 · 수락하면 친구로 연결돼요'
        : '친구 요청 전송됨 · 상대방의 수락을 기다리는 중이에요';

      info.appendChild(nameLine);
      info.appendChild(where);

      const btns = document.createElement('div');
      btns.className = 'friend-row-btns';
      if (isIncoming) {
        const acceptBtn = document.createElement('button');
        acceptBtn.type = 'button';
        acceptBtn.className = 'pending-accept-btn title-font';
        acceptBtn.textContent = '수락';
        acceptBtn.addEventListener('click', () => {
          this.respondIncomingFriendRequest(req.name, true, true);
        });
        btns.appendChild(acceptBtn);

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'pending-cancel-btn title-font';
        rejectBtn.textContent = '거절';
        rejectBtn.addEventListener('click', () => {
          this.respondIncomingFriendRequest(req.name, false, true);
        });
        btns.appendChild(rejectBtn);
      } else {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'pending-cancel-btn title-font';
        cancelBtn.textContent = '요청 취소';
        cancelBtn.addEventListener('click', () => {
          this.cancelFriendRequest(req.name, true, true);
        });
        btns.appendChild(cancelBtn);
      }

      row.appendChild(info);
      row.appendChild(btns);
      listEl.appendChild(row);
    });
  }

  _renderFriendsListUI() {
    const listEl = document.getElementById('friends-list');
    const badgeEl = document.getElementById('friends-online-badge');
    if (!listEl) return;

    listEl.innerHTML = '';
    const favs = Array.isArray(this.favoriteFriends) ? this.favoriteFriends : [];

    if (favs.length === 0) {
      if (badgeEl) badgeEl.textContent = '내 친구 0명';
      const wrap = document.createElement('div');
      wrap.className = 'friend-empty-wrap';
      const empty = document.createElement('div');
      empty.className = 'friend-empty-note';
      empty.textContent = '아직 수락된 바다 친구가 없어요. 해변이나 바다에서 마주친 다이버를 눌러 친구 요청을 보내보세요.';
      wrap.appendChild(empty);
      listEl.appendChild(wrap);
      return;
    }

    const sortedFavs = favs.slice().sort((a, b) => {
      const aOn = Boolean(this._findDiverByName(a.name)) ? 1 : 0;
      const bOn = Boolean(this._findDiverByName(b.name)) ? 1 : 0;
      return bOn - aOn;
    });

    let onlineCount = 0;
    sortedFavs.forEach(f => {
      const liveNpc = this._findDiverByName(f.name);
      const isOnline = Boolean(liveNpc);
      if (isOnline) onlineCount++;

      const row = document.createElement('div');
      row.className = 'friend-row';

      const info = document.createElement('div');
      info.className = 'friend-row-info';

      const nameLine = document.createElement('div');
      nameLine.className = 'friend-row-name title-font';
      const dot = document.createElement('span');
      dot.className = 'friend-dot' + (isOnline ? '' : ' away');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = f.name;
      nameLine.appendChild(dot);
      nameLine.appendChild(nameSpan);

      if (liveNpc) {
        const zoneChip = document.createElement('span');
        zoneChip.className = 'friend-zone-chip';
        zoneChip.textContent = this._getDiverZoneShortLabel(liveNpc);
        nameLine.appendChild(zoneChip);
      }

      const where = document.createElement('div');
      where.className = 'friend-row-where';
      where.textContent = liveNpc
        ? this._getDiverLiveStatusText(liveNpc).replace(/^●\s*/, '')
        : '오프라인 · 바다 밖에서 쉬는 중';

      info.appendChild(nameLine);
      info.appendChild(where);

      const btns = document.createElement('div');
      btns.className = 'friend-row-btns';

      if (isOnline) {
        const joinBtn = document.createElement('button');
        joinBtn.type = 'button';
        joinBtn.className = 'friend-join-btn title-font';
        joinBtn.textContent = '옆으로 가기';
        joinBtn.addEventListener('click', () => {
          this.joinFriendDiver(f.name);
        });
        btns.appendChild(joinBtn);
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'friend-remove-btn';
      rmBtn.setAttribute('aria-label', `${f.name} 친구 해제`);
      rmBtn.textContent = '✕';
      rmBtn.addEventListener('click', () => {
        this.favoriteFriends = this.favoriteFriends.filter(item => item.name !== f.name);
        this._saveUserProfile();
        this._renderPendingFriendRequestsUI();
        this._renderFriendsListUI();
        this._syncFriendsBadgesUI();
        this.sound.playPop();
      });
      btns.appendChild(rmBtn);

      row.appendChild(info);
      row.appendChild(btns);
      listEl.appendChild(row);
    });

    if (badgeEl) {
      badgeEl.textContent = `내 친구 ${favs.length}명 · 접속 ${onlineCount}명`;
    }
  }

  joinFriendDiver(name) {
    const npc = this._findDiverByName(name);
    if (!npc || !npc.char) return;
    if (npc.isRemotePlayer && npc.spaceId === 'my_sanctuary') {
      this.sound.playPop();
      this.showToast('🏖️', `${name}님은 개인 아지트에 있어요`, '개인 해변 아지트는 혼자만의 공간이라 공개 바다로 나오면 함께 만날 수 있어요!');
      return;
    }

    this.closeFriendsModal(false);
    const accModal = document.getElementById('account-modal');
    if (accModal) accModal.classList.add('hidden');
    this.closeDiverCardPopover();

    if (npc.spaceId && npc.spaceId !== 'public') {
      this.visitSecretSpot(npc.spaceId);
      const fPos = npc.char.group.position;
      const offsetX = fPos.x + 1.45;
      const offsetZ = fPos.z + 0.85;
      const gY = this.world.getGroundHeight(offsetX, offsetZ);
      const py = Math.max(gY + 1.0, fPos.y);
      this.playerPos.set(offsetX, py, offsetZ);
      this.swimDepthOffset = py;
      this.playerRotY = Math.atan2(fPos.x - this.playerPos.x, fPos.z - this.playerPos.z);
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.85, this.playerPos.z);
    } else if (npc.restSeat && this.world && this.world.hotSpring) {
      const hs = this.world.hotSpring;
      const occupied = new Set(this.npcs.filter(n => n.restSeat).map(n => n.restSeat.index));
      let neighborSeat = null;
      let bestDist = Infinity;
      for (let i = 0; i < hs.seats.length; i++) {
        const s = hs.seats[i];
        if (occupied.has(s.index)) continue;
        const d = Math.hypot(s.worldX - npc.restSeat.worldX, s.worldZ - npc.restSeat.worldZ);
        if (d < bestDist) {
          bestDist = d;
          neighborSeat = s;
        }
      }
      this.sitAtHotSpringShelter(neighborSeat);
      setTimeout(() => {
        if (!npc || !npc.char) return;
        npc.char.triggerWave(2.2);
        this.showSpeechBubble(npc.label, '옆자리에 앉으셨네요! 따뜻하게 쉬어가요 ✨', 3.8);
      }, 420);
      return;
    } else {
      if (this.activeSpace !== 'public') {
        this.returnToPublicOcean(false);
      }
      this._standUpFromHotSpring(false);
      if (this.isLyingOnTowel) {
        this.toggleBeachTowelRest(true, true);
      }
      const fPos = npc.char.group.position;
      const offsetX = fPos.x + 1.45;
      const offsetZ = fPos.z + 0.85;

      if (npc.cfg.mode === 'beach_towel' || npc.cfg.mode === 'beach_shell_picker' || npc.cfg.mode === 'walk') {
        const gy = this.world.getGroundHeight(offsetX, offsetZ);
        this.playerPos.set(offsetX, gy, offsetZ);
        this._setWaterState('land');
        this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
        this.controls.setOrbitState(0.0, 1.35, this._isMobileLayout() ? 8.8 : 7.8, true);
      } else if (npc.cfg.mode === 'shore_swim') {
        this.playerPos.set(offsetX, -0.72, offsetZ);
        this._setWaterState('surface');
        this.controls.target.set(this.playerPos.x, 0.35, this.playerPos.z);
        this.controls.setOrbitState(0.0, 1.32, this._isMobileLayout() ? 8.8 : 7.8, true);
      } else {
        const gY = this.world.getGroundHeight(offsetX, offsetZ);
        const py = Math.max(gY + 0.85, Math.min(-1.2, fPos.y));
        this.playerPos.set(offsetX, py, offsetZ);
        this.swimDepthOffset = py;
        this._setWaterState('underwater');
        this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.85, this.playerPos.z);
        this.controls.setOrbitState(0.0, 1.20, this._isMobileLayout() ? 8.8 : 7.8, true);
      }
      this.playerRotY = Math.atan2(fPos.x - this.playerPos.x, fPos.z - this.playerPos.z);
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;
      this.targetWalkPoint = null;
      this.playerVelX = 0;
      this.playerVelZ = 0;
    }

    this.sound.ensureReady();
    this.sound.playBubbleRing(this.playerPos);
    this.player.triggerWave(2.2);
    this.showSpeechBubble(this.playerLabel, `${npc.cfg.name}님 옆으로 놀러 왔어요! 👋`, 3.6);
    setTimeout(() => {
      if (!npc || !npc.char) return;
      if (npc.cfg.mode === 'beach_towel') npc.char.triggerHappy(2.0);
      else npc.char.triggerWave(2.2);
      this.showSpeechBubble(npc.label, `와아 반가워요! 같이 쉬어가요 ✨`, 3.8);
    }, 420);
    this.showToast('💞', `${npc.cfg.name}님 바로 옆으로 이동했어요!`, '함께 쉬거나 헤엄치며 도란도란 이야기를 나누어 보세요.');
  }

  _triggerNearbyLivingReaction(actionType = 'chat') {
    // 100명 이상 다중 접속 시 시끄럽거나 정신없지 않도록 플레이어 행동에 대한 주변 NPC 자동 반응 비활성화
    return;
  }

  cycleShellKind() {
    const kinds = window.Game.BEACH_SHELL_KINDS || [];
    if (kinds.length === 0) return;
    this.selectedShellKindIndex = (this.selectedShellKindIndex + 1) % kinds.length;
    const kind = kinds[this.selectedShellKindIndex];
    const btn = document.getElementById('shell-kind-btn');
    if (btn) {
      btn.textContent = `${kind.label.replace(/\s+/g, '')} ▾`;
    }
    this.sound.ensureReady();
    this.sound.playPop();
  }

  dropShellOrnamentAtPlayer() {
    if (this.isWardrobeOpen || this.waterState === 'underwater' || this.activeSpace !== 'public') return;
    if (this.waterState !== 'land') {
      if (Math.hypot(this.playerPos.x, this.playerPos.z) <= 21.2) {
        this._setWaterState('land');
      } else {
        return;
      }
    }
    this.sound.ensureReady();
    this._syncSoundButton();

    if (this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }

    const dx = this.playerPos.x + Math.sin(this.playerRotY) * 0.46;
    const dz = this.playerPos.z + Math.cos(this.playerRotY) * 0.46;

    const placed = this.world.dropBeachShell(dx, dz, this.selectedShellKindIndex);
    if (placed) {
      if (this.online) {
        this.online.sendShellDrop(placed);
      }
      this.todaySeaStats.shellsLeft = (this.todaySeaStats.shellsLeft || 0) + 1;
      this._updateTodaySeaCard(0, true);
      this._saveUserProfile();
      this.sound.playShellDrop(false, placed.mesh ? placed.mesh.position : this.playerPos);
      this.player.triggerHappy(1.2);
      this._triggerNearbyLivingReaction('shell');
    }
  }

  pickupNearbyShellAtPlayer() {
    if (this.isWardrobeOpen || this.waterState === 'underwater' || this.activeSpace !== 'public') return;
    this.sound.ensureReady();
    this._syncSoundButton();

    if (!this.world || this.world.droppedShells.length === 0) {
      this.sound.playPop();
      this.showToast('🐚', '아직 주변에 놓인 조개가 없어요', '먼저 ‘조개놓기’나 ‘조개편지’를 눌러 해변에 아기자기한 조개를 놓아보세요!');
      return;
    }

    let target = null;
    let bestDist = 6.2;
    for (let i = this.world.droppedShells.length - 1; i >= 0; i--) {
      const s = this.world.droppedShells[i];
      if (!s) continue;
      const d = Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z);
      if (d <= bestDist) {
        bestDist = d;
        target = s;
      }
    }
    if (!target) {
      target = this.world.droppedShells[this.world.droppedShells.length - 1];
    }
    if (target) {
      if (target.message) {
        this._handlePickedBeachShell(target);
      } else {
        const pos = target.mesh ? target.mesh.position.clone() : this.playerPos;
        this.world.pickupShellItem(target);
        if (this.online && target.id) {
          this.online.sendShellPickup(target.id);
        }
        this.sound.playShellDrop(true, pos);
      }
    }
  }

  toggleBeachTowelRest(forceStand = false, silent = false) {
    const btn = document.getElementById('beach-towel-btn');
    if (this.isLyingOnTowel || forceStand) {
      const wasLying = this.isLyingOnTowel;
      this.isLyingOnTowel = false;
      if (this.player) this.player.setTowelLying(false);
      if (this.world) this.world.removeBeachTowel();
      if (btn) {
        btn.textContent = '타올눕기';
        btn.classList.remove('active');
      }
      if (wasLying && !silent) {
        this.sound.ensureReady();
        this.sound.playTowelRustle(this.playerPos);
        this.player.triggerHappy(1.2);
      }
      return;
    }

    if (this.isWardrobeOpen || this.waterState === 'underwater' || this.activeSpace !== 'public') return;
    if (this.waterState !== 'land') {
      if (Math.hypot(this.playerPos.x, this.playerPos.z) <= 21.2) {
        this._setWaterState('land');
      } else {
        return;
      }
    }
    this.sound.ensureReady();
    this._syncSoundButton();

    const placed = this.world.placeBeachTowel(this.playerPos.x, this.playerPos.z, this.playerRotY);
    if (!placed) return;

    this.isLyingOnTowel = true;
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    if (this.joyVec) { this.joyVec.x = 0; this.joyVec.y = 0; }
    this.playerPos.set(placed.x, placed.y, placed.z);
    this.playerRotY = placed.rotY;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;
    this.player.setTowelLying(true);
    this.sound.setMovingActivity(false);
    this.sound.playTowelRustle(this.playerPos);

    if (btn) {
      btn.textContent = '일어나기';
      btn.classList.add('active');
    }
    if (!silent) {
      this._triggerNearbyLivingReaction('towel');
    }
  }

  toggleDiveAction() {
    if (this.activeSpace !== 'public') {
      this.returnToPublicOcean(false);
      return;
    }
    this.sound.ensureReady();
    this._syncSoundButton();

    this._standUpFromHotSpring();
    const camDist = this._isMobileLayout() ? 8.8 : 7.6;

    if (this.waterState === 'land') {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      // 해변 또는 공중 펭귄 빙하섬 -> 바닷속 잠수
      let angle = Math.atan2(this.playerPos.z, this.playerPos.x);
      const ice = this.world && this.world.iceberg;
      const onIce = Boolean(this._onFloatingIceberg || (ice && this.world.isOnIceberg && this.world.isOnIceberg(this.playerPos.x, this.playerPos.z)));
      this._onFloatingIceberg = false;
      this._isClimbingIcebergWithPenguin = false;
      if (onIce && ice) {
        const idx = this.playerPos.x - ice.x;
        const idz = this.playerPos.z - ice.z;
        angle = Math.hypot(idx, idz) > 0.35 ? Math.atan2(idz, idx) : 0.74;
        const stepOut = (ice.radius || 4.15) + 1.8;
        this.playerPos.x = ice.x + Math.cos(angle) * stepOut;
        this.playerPos.z = ice.z + Math.sin(angle) * stepOut;
      } else {
        if (Math.hypot(this.playerPos.x, this.playerPos.z) < 0.5) angle = Math.PI / 2;
        const targetR = Math.max(24.2, Math.hypot(this.playerPos.x, this.playerPos.z));
        this.playerPos.x = Math.cos(angle) * targetR;
        this.playerPos.z = Math.sin(angle) * targetR;
      }
      this.swimDepthOffset = -2.6;
      this.targetWalkPoint = null;

      const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      this.playerPos.y = Math.max(gY + 0.8, this.swimDepthOffset);
      this.player.group.position.copy(this.playerPos);

      this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.85, this.playerPos.z);
      this.controls.setOrbitState(Math.atan2(Math.cos(angle), Math.sin(angle)), 1.22, camDist, true);
      this.controls.triggerArrivalGlide(0.70, -0.04);

      this._setWaterState('underwater');
      this.creaturesMgr.spawnHeartBubbles(this.playerPos, 10, false);
    } else if (this.waterState === 'underwater') {
      // 바닷속 잠수 -> 현재 위치 그대로 물 위로 떠올라 수면 수영! (함께 유영 중에도 끊기지 않고 나란히 유지)
      const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      this.swimDepthOffset = -0.76;
      this._surfaceEnteredAt = performance.now() * 0.001;
      this.playerPos.y = Math.max(gY + 0.05, -0.76);
      this.player.group.position.copy(this.playerPos);
      this.controls.target.set(this.playerPos.x, 0.45, this.playerPos.z);

      this._setWaterState('surface');
      this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
    } else {
      // 수면 위 수영·이동 중에도 멈추거나 튕기지 않고 즉시 바닷속으로 잠수!
      const curR = Math.hypot(this.playerPos.x, this.playerPos.z);
      let gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      if (gY > -2.15 || curR < 24.4) {
        const ang = curR > 0.35 ? Math.atan2(this.playerPos.z, this.playerPos.x) : Math.PI * 0.5;
        const safeR = Math.max(24.6, curR);
        this.playerPos.x = Math.cos(ang) * safeR;
        this.playerPos.z = Math.sin(ang) * safeR;
        gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      }
      if (this.targetWalkPoint) {
        const twR = Math.hypot(this.targetWalkPoint.x, this.targetWalkPoint.z);
        if (twR < 24.2 || this.world.getGroundHeight(this.targetWalkPoint.x, this.targetWalkPoint.z) > -1.2) {
          this.targetWalkPoint = null;
        }
      }
      this._manualDepthHoldUntil = performance.now() * 0.001 + 2.0;
      this.swimDepthOffset = Math.min(-2.2, Math.max(gY + 0.85, -2.9));
      this.playerPos.y = Math.min(-1.45, this.swimDepthOffset);
      this.player.group.position.copy(this.playerPos);
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.82, this.playerPos.z);
      if (this.controls.targetPhi < 1.08) {
        this.controls.setOrbitState(this.controls.targetTheta, 1.18, this.controls.targetDistance, false);
      }

      this._setWaterState('underwater');
      this.creaturesMgr.spawnHeartBubbles(this.playerPos, 8, false);
    }
  }

  _setUnderwaterState(underwater) {
    this._setWaterState(underwater ? 'underwater' : 'land');
  }

  _setWaterState(nextState) {
    if (nextState !== 'land') {
      this._onFloatingIceberg = false;
      this._isClimbingIcebergWithPenguin = false;
    }
    if (nextState !== 'underwater' && this.isPlayerResting && !this.restingAtSanctuary) {
      this._standUpFromHotSpring(true);
    }
    if (nextState !== 'land' && this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    if (nextState !== 'land' && this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }
    if (nextState === 'land') {
      this.closeCreatureObservePanel(true);
      if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
        this.sound.setSecretSpotAudio(null);
      }
      this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');
    }
    if (this.waterState === nextState) {
      const sandBar = document.getElementById('sand-play-bar');
      if (sandBar) sandBar.classList.toggle('hidden', !(nextState === 'land' && this.activeSpace === 'public' && !this._onFloatingIceberg));
      const sanctDockBar = document.getElementById('sanctuary-dock-bar');
      if (sanctDockBar) sanctDockBar.classList.toggle('hidden', this.activeSpace !== 'my_sanctuary');
      this._syncDiveDockLabels();
      return;
    }
    const prevState = this.waterState;
    this.waterState = nextState;
    this.isUnderwater = nextState === 'underwater';

    document.getElementById('underwater-overlay').classList.toggle('active', nextState === 'underwater');
    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) sandBar.classList.toggle('hidden', !(nextState === 'land' && this.activeSpace === 'public' && !this._onFloatingIceberg));
    const sanctDockBar = document.getElementById('sanctuary-dock-bar');
    if (sanctDockBar) sanctDockBar.classList.toggle('hidden', this.activeSpace !== 'my_sanctuary');
    const waterStrokeBar = document.getElementById('water-stroke-bar');
    if (waterStrokeBar) waterStrokeBar.classList.toggle('hidden', nextState === 'land' || this.activeSpace === 'my_sanctuary');

    const depthRatio = nextState === 'underwater' ? Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 2) / 28) : 0;
    this.sound.setWaterMode(nextState, depthRatio);

    // 수면 경계를 넘나들 때 3D 동심원 물결 & 부드러운 잠수 감각 전환 연출 (약 0.72초)
    if (prevState !== nextState && this.playerPos) {
      const crossedUnderwaterBoundary = (prevState === 'underwater') !== (nextState === 'underwater');
      const crossedShoreWaterline = (prevState === 'land' && nextState === 'surface') || (prevState === 'surface' && nextState === 'land');
      if ((crossedUnderwaterBoundary || crossedShoreWaterline) && this.world && typeof this.world.spawnSurfaceCrossingRipples === 'function') {
        this.world.spawnSurfaceCrossingRipples(this.playerPos.x, this.playerPos.z, nextState === 'underwater');
      }
      if (crossedUnderwaterBoundary && !this.isWardrobeOpen) {
        this._triggerWaterCrossingTransition(nextState === 'underwater');
        if (this.sound && typeof this.sound.playSubmergeTransition === 'function') {
          this.sound.playSubmergeTransition(nextState === 'underwater', this.playerPos);
        }
      }
    }

    if (prevState === 'land' && (nextState === 'surface' || nextState === 'underwater')) {
      // 해변 모래사장에서 바다로 발을 들여놓거나 풍덩 입수할 때 청량한 '첨벙~!' 물소리 & 물결 파문 연출
      this.sound.playSplash(true, this.playerPos, 'beach_entry');
      if (this.creaturesMgr && this.playerPos) {
        this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
      }
    } else if (nextState === 'underwater' && prevState !== 'underwater') {
      this.sound.playSplash(true, this.playerPos, 'dive');
      if (this.creaturesMgr && this.playerPos) {
        this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
      }
    } else if (prevState === 'underwater' && nextState !== 'underwater') {
      this.sound.playSplash(false, this.playerPos, 'emerge');
      if (this.creaturesMgr && this.playerPos) {
        this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
      }
    } else if (prevState === 'surface' && nextState === 'land') {
      this.sound.playSplash(false, this.playerPos, 'emerge');
    }
    this._syncSoundButton();

    const diveBtn = document.getElementById('dive-toggle-btn');
    const depthControls = document.getElementById('depth-controls');
    const deeperBtn = document.getElementById('deeper-btn');
    const deeperLabel = document.getElementById('deeper-label');

    diveBtn.classList.remove('surface-mode', 'float-mode');

    if (nextState === 'underwater') {
      diveBtn.classList.add('float-mode');
      depthControls.classList.remove('hidden');
      if (deeperLabel) deeperLabel.textContent = '깊이';
      else if (deeperBtn) deeperBtn.textContent = '깊이';
      this.controls.maxPolarAngle = Math.PI * 0.89;
    } else if (nextState === 'surface') {
      diveBtn.classList.add('surface-mode');
      depthControls.classList.remove('hidden');
      if (deeperLabel) deeperLabel.textContent = '잠수';
      else if (deeperBtn) deeperBtn.textContent = '잠수';
      this.controls.maxPolarAngle = Math.PI * 0.74;
    } else {
      depthControls.classList.add('hidden');
      this.controls.maxPolarAngle = Math.PI * 0.76;
    }
    this._syncDiveDockLabels();
  }

  _triggerWaterCrossingTransition(enteringUnderwater) {
    this.waterCrossingState = {
      active: true,
      dir: enteringUnderwater ? 'dive' : 'emerge',
      elapsed: 0,
      duration: 0.72
    };
    const veil = document.getElementById('water-crossing-veil');
    if (veil) {
      veil.style.setProperty('--veil-op', '0.02');
      veil.style.setProperty('--veil-y', enteringUnderwater ? '34%' : '-30%');
      veil.style.setProperty('--veil-scale', '1');
    }
  }

  _updateWaterCrossingVeil(dt) {
    const st = this.waterCrossingState;
    if (!st || !st.active) return;

    st.elapsed += dt;
    const rawT = Math.min(1, st.elapsed / Math.max(0.01, st.duration));
    // 양끝이 매끄럽게 감속하는 S-커브 보간 (Hermite smoothstep)
    const smoothT = rawT * rawT * (3 - 2 * rawT);
    const veil = this._waterCrossingVeilEl || (this._waterCrossingVeilEl = document.getElementById('water-crossing-veil'));

    if (rawT >= 1) {
      st.active = false;
      if (veil) {
        veil.style.setProperty('--veil-op', '0');
        veil.style.setProperty('--veil-scale', '1');
      }
      return;
    }

    if (veil) {
      const env = Math.sin(Math.PI * smoothT);
      const op = env * 0.90;
      const yPct = st.dir === 'dive'
        ? (34 - smoothT * 64)
        : (-30 + smoothT * 64);
      const scaleY = 1.0 + env * 0.16;
      veil.style.setProperty('--veil-op', op.toFixed(3));
      veil.style.setProperty('--veil-y', `${yPct.toFixed(2)}%`);
      veil.style.setProperty('--veil-scale', scaleY.toFixed(3));
    }
  }

  triggerPlayerChatOrEmote(text, isEmote = false, emoteOrWave = 'wave') {
    const THREE = window.THREE;

    const emoteType = typeof emoteOrWave === 'string'
      ? emoteOrWave
      : (emoteOrWave ? 'wave' : 'cheer');

    let cleanText = String(text || '').trim();
    const allowedPhrases = window.Game && Array.isArray(window.Game.ALLOWED_SPEECH_PHRASES)
      ? window.Game.ALLOWED_SPEECH_PHRASES
      : null;
    if (cleanText && allowedPhrases && !allowedPhrases.includes(cleanText)) {
      if (this.sound) this.sound.playPop();
      this.showToast('🫧', '말하기 메뉴의 문구만 선택할 수 있어요', '');
      return false;
    }

    if (this.online && mulseomFeatureOn('realtimeChat')) {
      const sendRes = this.online.prepareAndSendChat(cleanText, emoteType, isEmote);
      if (!sendRes.ok) {
        if (this.sound) this.sound.playPop();
        this.showToast('🫧', sendRes.reason || '잠시 후 다시 말해 주세요', '');
        return false;
      }
      cleanText = sendRes.text;
    }

    // 모션 버튼을 직접 눌렀을 때만 타올·아지트 의자에서 일어나 동작 연출 (말하기 문구는 누운 채로도 자연스럽게 대화!)
    if (this.isLyingOnTowel && isEmote) {
      this.toggleBeachTowelRest(true, true);
    } else if (this.isPlayerResting && this.restingAtSanctuary && isEmote) {
      this._standUpFromHotSpring(false);
    }

    const durMap = { wave: 2.0, heart: 2.2, cheer: 2.0, dance: 2.4 };
    if (isEmote || (!this.isLyingOnTowel && !this.isPlayerResting)) {
      this.player.triggerEmote(emoteType, durMap[emoteType] || 2.0);
    } else if (this.player) {
      this.player.triggerHappy(1.5);
    }
    if (cleanText) {
      this.showSpeechBubble(this.playerLabel, cleanText, 4.0);
    }

    if (!isEmote) return true;

    const frontPos = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.playerRotY) * 1.05,
      this.playerPos.y + 0.42,
      this.playerPos.z + Math.cos(this.playerRotY) * 1.05
    );

    if (this.creaturesMgr && typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
      this.creaturesMgr.spawnEmoteVFX(emoteType, this.playerPos, this.playerRotY, false);
    }

    if (emoteType === 'heart') {
      this.creaturesMgr.spawnHeartBubbles(frontPos, 7, true);
    } else if (emoteType === 'cheer') {
      this.creaturesMgr.spawnBubbleRing(this.playerPos, true);
    } else if (emoteType === 'dance') {
      setTimeout(() => {
        if (!this.playerPos) return;
        this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
      }, 420);
    } else {
      this.creaturesMgr.spawnBubbleRing(frontPos, false);
    }
    return true;
  }

  showToast(icon, title, desc = '') {
    const toast = document.getElementById('fish-toast');
    if (!toast) return;
    const iconEl = document.getElementById('toast-icon');
    const titleEl = document.getElementById('toast-title');
    const descEl = document.getElementById('toast-desc');
    if (iconEl) iconEl.textContent = icon || '';
    if (titleEl) titleEl.textContent = title || '';
    if (descEl) descEl.textContent = desc || '';

    toast.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2300);
  }

  _getTakenWorldNicknames() {
    const set = new Set();
    if (typeof ALL_NPC_NAMES !== 'undefined') {
      ALL_NPC_NAMES.forEach(n => set.add(n));
    }
    if (this.remotePeers) {
      for (const peer of this.remotePeers.values()) {
        if (peer && peer.cfg && peer.cfg.name) {
          set.add(String(peer.cfg.name).trim());
        }
      }
    }
    return set;
  }

  _isNicknameTakenInWorld(name) {
    const clean = String(name || '').trim();
    if (!clean) return false;
    return this._getTakenWorldNicknames().has(clean);
  }

  generateUniqueNickname(excludeName = '') {
    const taken = this._getTakenWorldNicknames();
    if (excludeName) taken.add(String(excludeName).trim());
    return generateUniqueOceanNickname(taken);
  }

  _buildWardrobeUI() {
    const presets = window.Game.CHARACTER_PRESETS;
    const nickInput = document.getElementById('nickname-input');
    // 신규 방문자에게도 겹치지 않는 다양한 바다 별명을 바로 추천해 주고, 원하면 언제든 수정·재추천 가능
    nickInput.value = (this.player && this.player.config && this.player.config.name) || this.generateUniqueNickname();
    this._nicknameManuallyEdited = false;

    document.querySelectorAll('#wardrobe-tabs .w-tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('#wardrobe-tabs .w-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('#wardrobe-panel .tab-pane').forEach(p => p.classList.remove('active'));
        tabBtn.classList.add('active');
        const targetId = tabBtn.getAttribute('data-tab');
        document.getElementById(targetId).classList.add('active');
        this.sound.playPop();
      });
    });

    nickInput.addEventListener('input', () => {
      this._nicknameManuallyEdited = true;
      const name = nickInput.value.trim() || (this.player && this.player.config.name) || '윤슬다이버';
      this.player.config.name = name;
      this._setCharacterLabelName(this.playerLabel, name);
      this._saveUserProfile();
    });

    nickInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        nickInput.blur();
        this.closeWardrobe();
      }
    });

    document.getElementById('random-nick-btn').addEventListener('click', () => {
      this._nicknameManuallyEdited = false;
      const pick = this.generateUniqueNickname(nickInput.value.trim());
      nickInput.value = pick;
      this.player.config.name = pick;
      this._setCharacterLabelName(this.playerLabel, pick);
      this.sound.playPop();
      this._saveUserProfile();
    });

    const chipRegistry = {};
    this._wardrobeChipRegistry = chipRegistry;
    const makeChips = (containerId, list, key) => {
      const box = document.getElementById(containerId);
      box.innerHTML = '';
      box.classList.add('wardrobe-item-grid');
      chipRegistry[key] = { box, type: 'chip', list };
      list.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.val = item.id;
        btn.title = item.label;
        const isLocked = Boolean(item.specialTreasure && !this.unlockedCraftIds.includes(item.id));
        btn.className = 'chip-btn wardrobe-item-card'
          + (this.player.config[key] === item.id ? ' selected' : '')
          + (isLocked ? ' locked-treasure' : '');

        const img = document.createElement('img');
        img.className = 'w-item-thumb';
        img.alt = item.label;
        img.draggable = false;
        img.src = window.Game.getWardrobeItemThumbUrl(key, item.id, this._wardrobeThumbOpts());
        const label = document.createElement('span');
        label.className = 'w-item-label';
        label.textContent = item.label.replace(/^[^\s가-힣]+\s/, '');
        const lock = document.createElement('span');
        lock.className = 'w-item-lock';
        lock.textContent = '🔒';
        btn.appendChild(img);
        btn.appendChild(label);
        btn.appendChild(lock);

        btn.addEventListener('click', () => {
          const stillLocked = Boolean(item.specialTreasure && !this.unlockedCraftIds.includes(item.id));
          if (stillLocked) {
            this.sound.ensureReady();
            this.sound.playPop();
            this.openWardrobeUnlockModal(item, key);
            return;
          }
          box.querySelectorAll('.chip-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          this.player.applyConfig({ [key]: item.id });
          this.sound.playPop();
          this._saveUserProfile();
          this._refreshWardrobeLocks();
        });
        box.appendChild(btn);
      });
    };

    const makeSwatches = (containerId, list, key) => {
      const box = document.getElementById(containerId);
      box.innerHTML = '';
      chipRegistry[key] = { box, type: 'swatch', list };
      list.forEach(sc => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.dataset.val = sc.id;
        sw.title = sc.label;
        sw.className = 'color-swatch' + (this.player.config[key] === sc.id ? ' selected' : '');
        sw.style.background = sc.hex;
        sw.addEventListener('click', () => {
          box.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('selected'));
          sw.classList.add('selected');
          this.player.applyConfig({ [key]: sc.id });
          this.sound.playPop();
          this._saveUserProfile();
          this._refreshWardrobeLocks();
        });
        box.appendChild(sw);
      });
    };

    makeChips('eye-style-options', presets.eyeStyles, 'eyeStyle');
    makeSwatches('skin-options', presets.skinColors, 'skin');
    makeChips('hair-style-options', presets.hairStyles, 'hairStyle');
    makeSwatches('hair-color-options', presets.hairColors, 'hairColor');
    makeChips('outfit-options', presets.outfits, 'outfit');
    makeChips('headgear-options', presets.headgears, 'headgear');
    makeChips('floatie-options', presets.floaties, 'floatie');

    document.getElementById('random-all-btn').addEventListener('click', () => {
      const pickUnlocked = arr => {
        const avail = arr.filter(x => !x.specialTreasure || this.unlockedCraftIds.includes(x.id));
        const pool = avail.length > 0 ? avail : arr;
        return pool[Math.floor(Math.random() * pool.length)].id;
      };
      const nextCfg = {
        eyeStyle: pickUnlocked(presets.eyeStyles),
        skin: pickUnlocked(presets.skinColors),
        hairStyle: pickUnlocked(presets.hairStyles),
        hairColor: pickUnlocked(presets.hairColors),
        outfit: pickUnlocked(presets.outfits),
        headgear: pickUnlocked(presets.headgears),
        floatie: pickUnlocked(presets.floaties)
      };
      this.player.applyConfig(nextCfg);
      this.player.triggerWave(1.8);
      this.sound.playPop();
      this._saveUserProfile();
      this._refreshWardrobeLocks();
    });

    const startPlayBtn = document.getElementById('start-play-btn');
    const triggerCloseWardrobeSafely = e => {
      if (e) {
        e.stopPropagation();
      }
      const nowMs = performance.now();
      if (this._lastStartPlayBtnMs && nowMs - this._lastStartPlayBtnMs < 320) return;
      this._lastStartPlayBtnMs = nowMs;
      if (nickInput && document.activeElement === nickInput) {
        nickInput.blur();
      }
      this.closeWardrobe();
    };
    if (startPlayBtn) {
      startPlayBtn.addEventListener('pointerdown', e => {
        if (e.button === undefined || e.button === 0) {
          e.preventDefault();
          triggerCloseWardrobeSafely(e);
        }
      });
      startPlayBtn.addEventListener('click', triggerCloseWardrobeSafely);
    }
  }

  _wardrobeThumbOpts() {
    const presets = window.Game.CHARACTER_PRESETS;
    const cfg = this.player ? this.player.config : {};
    const hairP = presets.hairColors.find(c => c.id === cfg.hairColor) || presets.hairColors[0];
    const skinP = presets.skinColors.find(s => s.id === cfg.skin) || presets.skinColors[0];
    return { hairHex: hairP.hex, skinHex: skinP.hex };
  }

  _refreshWardrobeLocks() {
    const regMap = this._wardrobeChipRegistry;
    if (!regMap) return;
    const thumbOpts = this._wardrobeThumbOpts();
    Object.keys(regMap).forEach(key => {
      const reg = regMap[key];
      if (!reg || !reg.box) return;
      if (reg.type === 'swatch') {
        reg.box.querySelectorAll('.color-swatch').forEach(el => {
          el.classList.toggle('selected', el.dataset.val === this.player.config[key]);
        });
      } else {
        reg.box.querySelectorAll('.chip-btn').forEach(el => {
          const item = (reg.list || []).find(x => x.id === el.dataset.val);
          const locked = Boolean(item && item.specialTreasure && !this.unlockedCraftIds.includes(item.id));
          el.classList.toggle('locked-treasure', locked);
          if (item && (key === 'hairStyle' || key === 'eyeStyle') && el.querySelector) {
            const img = el.querySelector('.w-item-thumb');
            if (img) img.src = window.Game.getWardrobeItemThumbUrl(key, item.id, thumbOpts);
          }
          el.classList.toggle('selected', el.dataset.val === this.player.config[key]);
        });
      }
    });
  }

  openWardrobe() {
    this._closeQuickTalkPopover();
    this.isWardrobeOpen = true;
    this._nicknameManuallyEdited = false;
    document.body.classList.add('wardrobe-open');
    document.getElementById('wardrobe-panel').classList.remove('hidden');
    const wTitle = document.getElementById('wardrobe-title');
    const nickInput = document.getElementById('nickname-input');
    if (wTitle) wTitle.textContent = '캐릭터 꾸미기';
    if (nickInput && this.player && this.player.config.name) {
      nickInput.value = this.player.config.name;
    }
    const startBtn = document.getElementById('start-play-btn');
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = '저장하고 돌아가기';
    }
    this.sound.playPop();
    this._focusCameraForWardrobe(true);
  }

  closeWardrobe() {
    if (!this.isWardrobeOpen) return;
    const nickInput = document.getElementById('nickname-input');
    const typedName = nickInput ? nickInput.value.trim() : '';
    if (typedName && window.Game && window.Game.ChatFilter && window.Game.ChatFilter.hasProfanity(typedName)) {
      nickInput.value = '';
      if (this.sound) this.sound.playPop();
      this.showToast('🫧', '고운 별명을 지어 주세요', '욕설·비속어·약어가 포함된 별명은 사용할 수 없어요.');
      nickInput.focus();
      return;
    }

    const candidateRaw = typedName || (this.player && this.player.config.name) || this.generateUniqueNickname();
    let candidateClean = (window.Game && window.Game.ChatFilter)
      ? window.Game.ChatFilter.cleanName(candidateRaw)
      : candidateRaw;

    // 현재 바다(접속 다이버 + NPC)에 이미 같은 별명이 있는 경우:
    // 직접 입력한 별명이면 안내 토스트를 띄우고, 기본/자동 별명이면 즉시 새 별명을 배정해 버튼이 한 번에 눌리도록 처리
    if (this._isNicknameTakenInWorld(candidateClean)) {
      if (this._nicknameManuallyEdited) {
        if (this.sound) this.sound.playPop();
        this.showToast('🫧', '이미 바다에 같은 별명을 가진 다이버가 있어요!', '다른 별명을 입력하거나 [별명추천]을 눌러보세요.');
        if (nickInput) nickInput.focus();
        return;
      }
      candidateClean = this.generateUniqueNickname(candidateClean);
    }

    const wasFirstStart = Boolean(this.isFirstStart);
    const manuallyEdited = Boolean(this._nicknameManuallyEdited);
    this._nicknameManuallyEdited = false;
    this.isWardrobeOpen = false;
    this.closeWardrobeUnlockModal();
    if (nickInput) {
      this.player.config.name = candidateClean;
      this._setCharacterLabelName(this.playerLabel, candidateClean);
      nickInput.value = candidateClean;
      if (document.activeElement === nickInput && typeof nickInput.blur === 'function') {
        try {
          nickInput.blur();
        } catch (e) {}
      }
    }
    document.body.classList.remove('wardrobe-open', 'start-studio-mode');
    document.getElementById('wardrobe-panel').classList.add('hidden');

    // 서버 DB에 다른 회원이 먼저 등록한 별명인지는 화면 전환을 막지 않고 비동기로 확인
    const auth = this._cloudAuth();
    if (manuallyEdited && auth && typeof auth.checkNickname === 'function' && mulseomFeatureOn('cloudAuth')) {
      auth.checkNickname(candidateClean).then(checkRes => {
        if (checkRes && checkRes.taken && this.player && this.player.config) {
          const fallbackName = this.generateUniqueNickname(candidateClean);
          this.player.config.name = fallbackName;
          this._setCharacterLabelName(this.playerLabel, fallbackName);
          if (nickInput) nickInput.value = fallbackName;
          this._saveUserProfile(true);
          this._refreshAccountUI();
          this._syncMyOnlineProfile();
          this.showToast('🫧', `'${candidateClean}' 별명은 이미 사용 중이라 '${fallbackName}'(으)로 설정되었어요`, '꾸미기 창에서 언제든 다른 별명으로 바꿀 수 있어요.');
        }
      }).catch(() => {});
    }

    if (wasFirstStart) {
      this._setStartStudioSceneMode(false);
    }

    this.sound.ensureReady();
    if (typeof this.sound.transitionFromLoadingToGame === 'function' && this.sound.isLoadingScreenMode) {
      this.sound.transitionFromLoadingToGame(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
    } else {
      this.sound.setWaterMode(this.waterState, Math.min(1, Math.abs(this.playerPos ? this.playerPos.y : 0) / 28));
      if (wasFirstStart && this.waterState === 'land' && typeof this.sound.playShoreWaveWelcome === 'function') {
        this.sound.playShoreWaveWelcome();
      }
    }
    this._syncSoundButton();
    this.sound.playPop();

    this._focusCameraForWardrobe(false);
    this._saveUserProfile(true);
    this._refreshAccountUI();

    if (wasFirstStart) {
      this.isFirstStart = false;
      this.player.triggerWave(2.0);
      this.showToast('🌴', `환영해요, ${this.player.config.name}님!`, '');
    }
    this._syncMyOnlineProfile();
  }

  _showSaveModeNotice() {
    // 첫 입장 시 중복 알림창이 뜨지 않도록 비활성화 (프로필 버튼에서 언제든 확인 가능)
  }

  _setupBookFilterTabs() {
    const tabsWrap = document.getElementById('book-filter-tabs');
    if (!tabsWrap) return;

    tabsWrap.querySelectorAll('.book-tab').forEach(btn => {
      const f = btn.getAttribute('data-filter');
      btn.addEventListener('click', () => {
        tabsWrap.querySelectorAll('.book-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeBookFilter = f;
        this.sound.playPop();
        this._renderBookModal(f);
      });
    });
    this._refreshBookTabCounts();
  }

  _refreshBookTabCounts() {
    const tabsWrap = document.getElementById('book-filter-tabs');
    if (!tabsWrap) return;
    const catalog = window.Game.FISH_CATALOG || [];
    const countCat = cat => catalog.filter(f => f.category === cat || (f.tags || []).includes(cat)).length;
    const ownedCount = catalog.filter(f => this.creaturesMgr.isSpeciesDiscovered(f.id)).length;
    const unfoundCount = catalog.length - ownedCount;

    tabsWrap.querySelectorAll('.book-tab').forEach(btn => {
      const f = btn.getAttribute('data-filter');
      if (f === 'all') btn.textContent = `전체 (${catalog.length})`;
      else if (f === 'owned') btn.textContent = `💕 단짝·수집 (${ownedCount})`;
      else if (f === 'unfound') btn.textContent = `🔎 미발견 (${unfoundCount})`;
      else if (f === 'rare_legend') btn.textContent = `🌟 희귀·전설 (${countCat('rare_legend')})`;
      else if (f === 'korea') btn.textContent = `🇰🇷 한국보호종 (${countCat('korea')})`;
      else if (f === 'coral') btn.textContent = `🪸 산호·꽃밭 (${catalog.filter(x => x.category === 'coral').length})`;
      else if (f === 'mammal') btn.textContent = `🐬 고래·거북 (${catalog.filter(x => x.category === 'mammal').length})`;
      else if (f === 'shark') btn.textContent = `🦈 상어·가오리 (${catalog.filter(x => x.category === 'shark').length})`;
      else if (f === 'fish') btn.textContent = `🐠 바다·심해어 (${catalog.filter(x => x.category === 'fish' || x.category === 'korea').length})`;
      else if (f === 'invert') btn.textContent = `🦀 게·문어·조개 (${catalog.filter(x => x.category === 'invert').length})`;
      else if (f === 'jelly') btn.textContent = `🪼 해파리·천사 (${catalog.filter(x => x.category === 'jelly').length})`;
    });
  }

  _updateBookBadge() {
    const { found, total } = this.creaturesMgr.getDiscoveredSummary();
    document.getElementById('book-count-text').textContent = `${found}/${total}`;
  }

  _closeBookDetail() {
    const spot = document.getElementById('book-spotlight');
    if (spot) spot.classList.add('hidden');
  }

  // 정사각형 타일을 누르면 뜨는 생물 상세 설명 팝업 카드
  _renderSpotlight(fish, discovered) {
    const spot = document.getElementById('book-spotlight');
    if (!spot || !fish) return;
    spot.innerHTML = '';
    spot.classList.remove('hidden');

    const count = this.creaturesMgr.discoveredCounts[fish.id] || 0;
    const aff = Math.floor(this.creaturesMgr.getAffinity(fish.id));
    const maxAff = this.creaturesMgr.getMaxAffinity(fish);
    const affPct = Math.min(100, Math.round((aff / Math.max(1, maxAff)) * 100));
    const hasMet = this.creaturesMgr.hasMetSpecies(fish.id);
    const isKoreaSpecial = (fish.tags || []).includes('korea');
    const activeBuddyId = this.creaturesMgr.buddyCreature ? this.creaturesMgr.buddyCreature.speciesId : null;

    const card = document.createElement('div');
    card.className = 'book-detail-card' + (discovered ? '' : ' undiscovered');
    card.addEventListener('click', e => e.stopPropagation());

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'book-detail-close';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', '닫기');
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.sound.playPop();
      this._closeBookDetail();
    });

    const img = document.createElement('img');
    img.className = 'spotlight-illust';
    img.width = 288;
    img.height = 192;
    img.src = this.creaturesMgr && typeof this.creaturesMgr.getCreatureThumbnailUrl === 'function'
      ? this.creaturesMgr.getCreatureThumbnailUrl(fish, discovered, false, this.renderer)
      : window.Game.getSpeciesIllustrationUrl(fish, discovered, false);
    img.alt = discovered ? fish.name : '미발견 해양 생물 실루엣';

    const title = document.createElement('h3');
    title.className = 'title-font';
    title.textContent = (discovered || hasMet)
      ? `#${String(fish.no).padStart(3, '0')} ${fish.name}${discovered ? '' : ' (교감 중)'}`
      : `#${String(fish.no).padStart(3, '0')} 아직 못 만난 친구`;

    const badgeRow = document.createElement('div');
    badgeRow.className = 'book-detail-badges';
    const rBadge = document.createElement('span');
    rBadge.className = `obs-rarity-badge title-font rarity-${fish.rarity || 'common'}`;
    rBadge.textContent = `${fish.rarityLabel || '일반'} · 목표 친밀도 ${maxAff}`;
    const badge = document.createElement('span');
    badge.className = 'fish-badge-pill' + (isKoreaSpecial ? ' korea' : '');
    badge.textContent = fish.badge || '바다 친구';
    const zone = document.createElement('span');
    zone.className = 'fish-zone-line';
    zone.textContent = `📍 ${fish.zone}`;
    badgeRow.appendChild(rBadge);
    badgeRow.appendChild(badge);
    badgeRow.appendChild(zone);

    const affBox = document.createElement('div');
    affBox.className = 'book-affinity-box';
    const affHead = document.createElement('div');
    affHead.className = 'book-affinity-head title-font';
    const affLeft = document.createElement('span');
    affLeft.textContent = discovered ? '💖 친밀도 완성 (도감 정식 등록 ✓)' : '🫧 현재 쌓은 친밀도';
    const affRight = document.createElement('span');
    affRight.textContent = `${aff} / ${maxAff} (${affPct}%)`;
    affHead.appendChild(affLeft);
    affHead.appendChild(affRight);
    const affTrack = document.createElement('div');
    affTrack.className = 'book-affinity-track';
    const affFill = document.createElement('div');
    affFill.className = 'book-affinity-bar-fill';
    affFill.style.width = `${affPct}%`;
    affTrack.appendChild(affFill);
    affBox.appendChild(affHead);
    affBox.appendChild(affTrack);

    const desc = document.createElement('p');
    desc.className = 'fish-edu-box';
    desc.textContent = discovered
      ? fish.eduDesc
      : `🔎 발견 힌트: ${fish.hint} (공개 바다에서 쓰다듬기(+1)·함께 유영(+10)·영롱 바다유리 선물(+30)로 친밀도 ${maxAff}을 채우면 도감에 등록돼요!)`;

    const realPhotoMeta = (isKoreaSpecial && window.Game && window.Game.KOREA_SPECIES_REAL_PHOTOS)
      ? window.Game.KOREA_SPECIES_REAL_PHOTOS[fish.id]
      : null;

    card.appendChild(closeBtn);
    card.appendChild(img);
    card.appendChild(title);
    card.appendChild(badgeRow);
    card.appendChild(affBox);

    if (isKoreaSpecial && realPhotoMeta) {
      const eduWrap = document.createElement('div');
      eduWrap.className = 'fish-edu-with-photo';

      const photoCard = document.createElement('div');
      photoCard.className = 'korea-real-photo-card' + (discovered ? '' : ' locked');

      const photoHead = document.createElement('div');
      photoHead.className = 'korea-real-photo-head title-font';
      const headLabel = document.createElement('span');
      headLabel.textContent = '📸 실제 사진';
      const zoomHint = document.createElement('span');
      zoomHint.className = 'korea-real-photo-zoom-hint';
      zoomHint.textContent = discovered ? '크게보기' : '잠김';
      photoHead.appendChild(headLabel);
      photoHead.appendChild(zoomHint);

      photoCard.appendChild(photoHead);

      if (discovered) {
        photoCard.title = '눌러서 실제 사진 크게 보기';
        const frame = document.createElement('div');
        frame.className = 'korea-real-photo-frame';
        const realImg = document.createElement('img');
        realImg.className = 'korea-real-photo-img';
        realImg.alt = `${fish.name} 실제 사진`;
        realImg.loading = 'eager';
        realImg.referrerPolicy = 'no-referrer';
        const primaryUrl = realPhotoMeta.localPhotoUrl || realPhotoMeta.photoUrl || '';
        const backupUrl = realPhotoMeta.photoUrl || '';
        const fallbackSrc = (window.Game && typeof window.Game.getRealPhotoFallbackDataUrl === 'function')
          ? window.Game.getRealPhotoFallbackDataUrl(fish, realPhotoMeta)
          : '';
        realImg.addEventListener('error', () => {
          if (backupUrl && realImg.dataset.triedRemote !== '1' && realImg.src !== backupUrl) {
            realImg.dataset.triedRemote = '1';
            realImg.src = backupUrl;
          } else if (fallbackSrc && realImg.dataset.usedFallback !== '1') {
            realImg.dataset.usedFallback = '1';
            realImg.src = fallbackSrc;
          }
        });
        realImg.addEventListener('load', () => {
          if (!realImg.dataset.usedFallback) {
            realImg.dataset.realPhotoLoaded = '1';
          }
        });
        realImg.src = primaryUrl;
        frame.appendChild(realImg);

        const caption = document.createElement('div');
        caption.className = 'korea-real-photo-caption';
        caption.textContent = realPhotoMeta.caption || `${fish.name} · ${realPhotoMeta.grade || '한국 특별·보호종'}`;

        photoCard.addEventListener('click', e => {
          e.stopPropagation();
          if (this.sound) this.sound.playPop();
          const expanded = eduWrap.classList.toggle('photo-expanded');
          zoomHint.textContent = expanded ? '작게보기' : '크게보기';
        });

        photoCard.appendChild(frame);
        photoCard.appendChild(caption);
      } else {
        photoCard.title = '친밀도를 채워 단짝이 되면 실제 사진이 열려요';
        const lockBox = document.createElement('div');
        lockBox.className = 'korea-real-photo-lock-box';
        const lockIcon = document.createElement('span');
        lockIcon.className = 'korea-real-photo-lock-icon';
        lockIcon.textContent = '🔒';
        const lockText = document.createElement('span');
        lockText.className = 'korea-real-photo-lock-text title-font';
        lockText.textContent = '단짝이 되면 실제 사진이 열려요';
        lockBox.appendChild(lockIcon);
        lockBox.appendChild(lockText);

        const caption = document.createElement('div');
        caption.className = 'korea-real-photo-caption';
        caption.textContent = `친밀도 ${maxAff}을 채워 단짝이 되면 실제 모습을 볼 수 있어요!`;

        photoCard.appendChild(lockBox);
        photoCard.appendChild(caption);
      }

      eduWrap.appendChild(desc);
      eduWrap.appendChild(photoCard);
      card.appendChild(eduWrap);
    } else {
      card.appendChild(desc);
    }

    if (discovered) {
      const bottomRow = document.createElement('div');
      bottomRow.className = 'fish-bottom-row';
      const countBadge = document.createElement('span');
      countBadge.className = 'touch-count-badge';
      if (fish.isStaticCoral) {
        countBadge.textContent = `🪸 바닷속 정착 산호 기록 완료 (교감 ${Math.max(1, count)}회)`;
        bottomRow.appendChild(countBadge);
      } else {
        countBadge.textContent = `친밀도 ${maxAff} 달성 · 단짝 동행 가능!`;
        bottomRow.appendChild(countBadge);

        const summonBtn = document.createElement('button');
        summonBtn.type = 'button';
        const isCurrentBuddy = activeBuddyId === fish.id;
        summonBtn.className = 'buddy-summon-btn title-font' + (isCurrentBuddy ? ' active' : '');
        summonBtn.textContent = isCurrentBuddy ? '👋 단짝 보내기' : '💕 단짝으로 부르기';
        summonBtn.addEventListener('click', e => {
          e.stopPropagation();
          if (isCurrentBuddy) {
            this.dismissActiveBuddy(true);
            this._closeBookDetail();
            document.getElementById('book-modal').classList.add('hidden');
            return;
          }
          const summoned = this.creaturesMgr.setBuddyBySpecies(fish.id);
          if (summoned) {
            this._syncActiveBuddyChipUI();
            this._saveUserProfile();
            this.sound.playBubbleRing(this.playerPos);
            this._closeBookDetail();
            document.getElementById('book-modal').classList.add('hidden');
            this.showToast('💕', `${summoned.name}이(가) 내 곁으로 헤엄쳐 와요!`, '이제 나의 단짝 친구가 되어 따라다녀요. (상단 배지로 언제든 단짝 보내기 가능)');
          }
        });
        bottomRow.appendChild(summonBtn);
      }
      card.appendChild(bottomRow);
    }

    spot.appendChild(card);
  }

  // 정사각형 타일 도감 (데스크톱 4칸 · 모바일 3칸) — 맵에 등장하는 실제 3D 바다생물 모델 그대로 촬영!
  _renderBookModal(filterTag = 'all') {
    const grid = document.getElementById('book-grid');
    const subEl = document.getElementById('book-subtitle');
    if (this._bookThumbRafId) {
      cancelAnimationFrame(this._bookThumbRafId);
      this._bookThumbRafId = 0;
    }
    grid.innerHTML = '';
    this._refreshBookTabCounts();
    this._closeBookDetail();

    const spot = document.getElementById('book-spotlight');
    if (spot && !spot.dataset.bound) {
      spot.dataset.bound = '1';
      spot.addEventListener('click', e => {
        if (e.target === spot) this._closeBookDetail();
      });
    }

    const { found, total } = this.creaturesMgr.getDiscoveredSummary();
    if (subEl) {
      subEl.textContent = `수집 도감 ${found}/${total}종 · 바닷속에서 만나 친밀도를 채우면 도감에 등록되고 단짝💕으로 데리고 다닐 수 있어요!`;
    }

    const activeBuddyId = this.creaturesMgr.buddyCreature ? this.creaturesMgr.buddyCreature.speciesId : null;

    const list = window.Game.FISH_CATALOG.filter(fish => {
      const isDisc = this.creaturesMgr.isSpeciesDiscovered(fish.id);
      if (filterTag === 'all') return true;
      if (filterTag === 'owned') return isDisc;
      if (filterTag === 'unfound') return !isDisc;
      if (filterTag === 'rare_legend') return (fish.tags || []).includes('rare_legend');
      if (filterTag === 'korea') return (fish.tags || []).includes('korea');
      if (filterTag === 'fish') return fish.category === 'fish' || fish.category === 'korea';
      return fish.category === filterTag;
    });

    const pendingQueue = [];
    const has3DThumb = this.creaturesMgr && typeof this.creaturesMgr.getCreatureThumbnailUrl === 'function';
    const placeholderSrc = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';

    list.forEach((fish, idx) => {
      const discovered = this.creaturesMgr.isSpeciesDiscovered(fish.id);
      const aff = Math.floor(this.creaturesMgr.getAffinity(fish.id));
      const maxAff = this.creaturesMgr.getMaxAffinity(fish);
      const affPct = Math.min(99, Math.round((aff / Math.max(1, maxAff)) * 100));
      const isKoreaSpecial = (fish.tags || []).includes('korea');

      const card = document.createElement('button');
      card.type = 'button';
      card.className =
        'fish-entry fish-tile ' +
        (discovered ? 'discovered' : 'undiscovered') +
        (isKoreaSpecial ? ' korea-special' : '') +
        (fish.rarity ? ` rarity-${fish.rarity}` : '');
      card.dataset.fishId = fish.id;

      card.addEventListener('click', () => {
        this.sound.playPop();
        this.spotlightFishId = fish.id;
        this._renderSpotlight(fish, discovered);
      });

      const sqWrap = document.createElement('span');
      sqWrap.className = 'fish-tile-square';

      const img = document.createElement('img');
      img.className = 'fish-tile-img';
      img.width = 200;
      img.height = 200;
      img.alt = discovered ? `${fish.name} 3D 모습` : '미발견 해양 생물 실루엣';

      const cacheKey = `${fish.id}|${discovered ? 1 : 0}|1`;
      const isCached = has3DThumb && this.creaturesMgr._thumbUrlCache && this.creaturesMgr._thumbUrlCache.has(cacheKey);

      if (!has3DThumb) {
        img.src = window.Game.getSpeciesIllustrationUrl(fish, discovered, true);
      } else if (isCached || idx < 16) {
        img.src = this.creaturesMgr.getCreatureThumbnailUrl(fish, discovered, true, this.renderer);
      } else {
        img.src = placeholderSrc;
        pendingQueue.push({ img, fish, discovered });
      }

      if (isKoreaSpecial) {
        const korTag = document.createElement('span');
        korTag.className = 'fish-tile-korea-tag title-font';
        korTag.textContent = '🇰🇷 보호종';
        sqWrap.appendChild(korTag);
      }

      if (!discovered && aff > 0) {
        const affMini = document.createElement('span');
        affMini.className = 'fish-tile-affinity-mini title-font';
        affMini.textContent = `교감 ${affPct}%`;
        sqWrap.appendChild(affMini);
      }

      const status = document.createElement('span');
      status.className = 'fish-tile-status';
      const isCoral = Boolean(fish.isStaticCoral);
      status.textContent = activeBuddyId === fish.id
        ? '💞'
        : (!isCoral && discovered)
        ? '💕'
        : (isCoral && discovered)
        ? '🪸'
        : discovered
        ? '✓'
        : '';
      if (!status.textContent) status.classList.add('empty');

      const name = document.createElement('span');
      name.className = 'fish-tile-name';
      name.textContent = discovered ? fish.name : (aff > 0 ? `${fish.name}` : '???');

      sqWrap.appendChild(img);
      sqWrap.appendChild(status);
      sqWrap.appendChild(name);
      card.appendChild(sqWrap);
      grid.appendChild(card);
    });

    if (pendingQueue.length > 0) {
      let cursor = 0;
      const pump = () => {
        const batchEnd = Math.min(pendingQueue.length, cursor + 10);
        for (; cursor < batchEnd; cursor++) {
          const job = pendingQueue[cursor];
          if (job.img && job.img.isConnected) {
            job.img.src = this.creaturesMgr.getCreatureThumbnailUrl(job.fish, job.discovered, true, this.renderer);
          }
        }
        if (cursor < pendingQueue.length) {
          this._bookThumbRafId = requestAnimationFrame(pump);
        } else {
          this._bookThumbRafId = 0;
        }
      };
      this._bookThumbRafId = requestAnimationFrame(pump);
    }
  }

  // 물속 부력과 관성 글라이드가 살아있는 자연스러운 캐릭터 이동·유영 물리
  _updatePlayerMovement(dt) {
    const THREE = window.THREE;
    this.player.isWardrobePreview = Boolean(this.isWardrobeOpen);
    if (this.isWardrobeOpen) {
      this.sound.setMovingActivity(false);
      this.player.update(dt, { isMoving: false, isUnderwater: this.isUnderwater, isResting: false });
      return;
    }

    const desiredTarget = this._camDesiredTargetVec || (this._camDesiredTargetVec = new THREE.Vector3());

    let moveX = this.joyVec.x;
    let moveZ = this.joyVec.y;

    let keyX = 0;
    let keyZ = 0;
    if (this.keys['ArrowUp'] || this.keys['KeyW']) keyZ -= 1;
    if (this.keys['ArrowDown'] || this.keys['KeyS']) keyZ += 1;
    if (this.keys['ArrowLeft'] || this.keys['KeyA']) keyX -= 1;
    if (this.keys['ArrowRight'] || this.keys['KeyD']) keyX += 1;
    if (keyX !== 0 || keyZ !== 0) {
      const kLen = Math.hypot(keyX, keyZ);
      moveX += keyX / kLen;
      moveZ += keyZ / kLen;
    }

    // 해저 온천 방석 또는 내 해변 아지트 가구(의자 앉기 / 해변타올·해먹 눕기)에서 휴식 중일 때
    if (this.isPlayerResting) {
      if (Math.hypot(moveX, moveZ) > 0.14) {
        this._standUpFromHotSpring(true);
      } else {
        this.sound.setMovingActivity(false);
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
        const isSanctLie = Boolean(this.restingAtSanctuary && this.sanctuaryRestMode === 'lie');
        this.player.update(dt, {
          isMoving: false,
          isUnderwater: !this.restingAtSanctuary,
          isResting: !isSanctLie,
          isTowelLying: isSanctLie,
          speedRatio: 0
        });

        const restHub = this.restingAtSanctuary ? this.world.sanctuary : this.world.hotSpring;
        if (this.restingAtSanctuary) {
          desiredTarget.set(this.playerPos.x, this.playerPos.y + (isSanctLie ? 0.88 : 1.02), this.playerPos.z);
        } else if (restHub) {
          desiredTarget.set(
            (this.playerPos.x + restHub.x) * 0.5,
            this.playerPos.y + 0.80,
            (this.playerPos.z + restHub.z) * 0.5
          );
        } else {
          desiredTarget.set(this.playerPos.x, this.playerPos.y + 0.80, this.playerPos.z);
        }
        this.controls.target.lerp(desiredTarget, Math.min(1, dt * 6));

        this._updateHotSpringRainbowState();
        this._updateHotSpringContextBtn();
        this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
        return;
      }
    }

    // 섬 해변 타올 위에 편안히 누워 쉬는 중일 때 (조이스틱·방향키를 밀면 자연스럽게 타올을 개고 일어남)
    if (this.isLyingOnTowel && this.waterState === 'land') {
      if (Math.hypot(moveX, moveZ) > 0.14) {
        this.toggleBeachTowelRest(true, true);
      } else {
        this.sound.setMovingActivity(false);
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
        this.player.update(dt, {
          isMoving: false,
          isUnderwater: false,
          isResting: false,
          isTowelLying: true,
          speedRatio: 0
        });
        desiredTarget.set(this.playerPos.x, this.playerPos.y + 0.88, this.playerPos.z);
        this.controls.target.lerp(desiredTarget, Math.min(1, dt * 6.5));
        this._updateHotSpringContextBtn();
        this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
        return;
      }
    }

    if (this.waterState === 'underwater' && (this.keys['KeyQ'] || this.keys['KeyE'])) {
      this._manualDepthHoldUntil = performance.now() * 0.001 + 1.8;
      const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      if (this.keys['KeyQ']) {
        this.swimDepthOffset = Math.max(Math.max(-30.2, gY + 0.75), this.swimDepthOffset - dt * 4.5);
      }
      if (this.keys['KeyE']) {
        if (this.activeSpace !== 'public') {
          this.swimDepthOffset = Math.min(-1.05, this.swimDepthOffset + dt * 4.5);
        } else {
          this.swimDepthOffset += dt * 4.5;
          if (this.swimDepthOffset >= -0.48) {
            this.swimDepthOffset = -0.76;
            this._surfaceEnteredAt = performance.now() * 0.001;
            this._setWaterState('surface');
          }
        }
      }
    } else if (this.activeSpace === 'public' && this.waterState === 'surface' && this.keys['KeyQ']) {
      this._manualDepthHoldUntil = performance.now() * 0.001 + 1.8;
      this.swimDepthOffset = -2.4;
      this._setWaterState('underwater');
    }

    const inputMag = Math.min(1.0, Math.hypot(moveX, moveZ));

    const desiredDir = (this._moveDesiredDirVec || (this._moveDesiredDirVec = new THREE.Vector3())).set(0, 0, 0);
    let desiredStrength = 0;
    let followFeedVx = 0;
    let followFeedVz = 0;

    if (inputMag > 0.05) {
      this.targetWalkPoint = null;
      this._pendingSanctuaryRestProp = null;
      this.approachingTreasure = null;
      if (this.followingCreature || this.approachingCreature) {
        this.followingCreature = null;
        this.approachingCreature = null;
        this._pendingFollowAction = null;
      }
      desiredStrength = inputMag;

      const camForward = this._moveCamForwardVec || (this._moveCamForwardVec = new THREE.Vector3());
      this.camera.getWorldDirection(camForward);
      camForward.y = 0;
      if (camForward.length() < 0.001) camForward.set(0, 0, -1);
      else camForward.normalize();
      const camRight = (this._moveCamRightVec || (this._moveCamRightVec = new THREE.Vector3())).set(-camForward.z, 0, camForward.x);

      desiredDir
        .addScaledVector(camForward, -moveZ)
        .addScaledVector(camRight, moveX)
        .normalize();
    } else if (this.followingCreature && this.followingCreature.root && this.activeSpace === 'public' && this.waterState !== 'land') {
      const fc = this.followingCreature;
      const isActivelySwimmingTogether = Boolean(this.swimTogetherSession && this.swimTogetherSession.creature === fc);
      if (fc._simActive === false || (!isActivelySwimmingTogether && this.creaturesMgr && this.creaturesMgr.buddyCreature === fc)) {
        this.followingCreature = null;
        this.approachingCreature = null;
        this._pendingFollowAction = null;
      } else {
        fc.root.visible = true;
        const cPos = fc.root.position;
        if (fc.isStaticCoral) {
          const stopR = Math.max(1.25, (fc.bodyRadius || 0.45) + 0.95);
          const dx = cPos.x - this.playerPos.x;
          const dz = cPos.z - this.playerPos.z;
          const hDist = Math.hypot(dx, dz);
          const remDist = hDist - stopR;
          if (remDist > 0.16 && hDist > 0.01) {
            desiredDir.set(dx / hDist, 0, dz / hDist);
            desiredStrength = Math.min(1.0, Math.max(0.24, remDist / 1.8));
          }
        } else {
          const cYaw = fc.root.rotation.y || 0;
          const fwdX = Math.sin(cYaw);
          const fwdZ = Math.cos(cYaw);
          const rightX = Math.cos(cYaw);
          const rightZ = -Math.sin(cYaw);
          const side = this._followSide || 1;
          const flankDist = isActivelySwimmingTogether
            ? Math.max(1.08, (fc.bodyRadius || 0.35) + 0.80)
            : Math.max(1.18, (fc.bodyRadius || 0.35) + 0.92);
          const trailBack = isActivelySwimmingTogether
            ? Math.min(0.65, Math.max(0.08, (fc.bodyHalfLen || 0.4) * 0.14))
            : Math.min(1.35, Math.max(0.25, (fc.bodyHalfLen || 0.5) * 0.28));
          let goalX = cPos.x + rightX * flankDist * side - fwdX * trailBack;
          let goalZ = cPos.z + rightZ * flankDist * side - fwdZ * trailBack;
          // 함께 유영 또는 바다 생물 추종 중 얕은 해변 모래톱에 걸려 강제로 육지 전환되지 않도록 수심 안전 반경 보정!
          const gr0 = Math.hypot(goalX, goalZ);
          if (gr0 > 0.01 && gr0 < 23.2) {
            goalX *= 23.2 / gr0;
            goalZ *= 23.2 / gr0;
          }
          if (this.world.iceberg && !this._wantsClimbIceberg) {
            const ice = this.world.iceberg;
            const idx = goalX - ice.x;
            const idz = goalZ - ice.z;
            const idist = Math.hypot(idx, idz);
            const minSafeIceR = (ice.radius || 4.65) + 0.95;
            if (idist > 0.01 && idist < minSafeIceR) {
              goalX = ice.x + (idx / idist) * minSafeIceR;
              goalZ = ice.z + (idz / idist) * minSafeIceR;
            }
          }
          const gr = Math.hypot(goalX, goalZ);
          if (gr > this.world.MAX_RADIUS - 1.5) {
            goalX *= (this.world.MAX_RADIUS - 1.5) / gr;
            goalZ *= (this.world.MAX_RADIUS - 1.5) / gr;
          }
          const dx = goalX - this.playerPos.x;
          const dz = goalZ - this.playerPos.z;
          const remDist = Math.hypot(dx, dz);
          if (this._followPrevCreature === fc && dt > 0.001) {
            const rawVx = Math.max(-7.4, Math.min(7.4, (cPos.x - this._followPrevX) / dt));
            const rawVz = Math.max(-7.4, Math.min(7.4, (cPos.z - this._followPrevZ) / dt));
            const blend = isActivelySwimmingTogether
              ? (remDist < 7.0 ? 1.0 : 0.72)
              : (remDist < 4.5 ? Math.max(0.45, 1.0 - remDist / 6.0) : 0.45);
            followFeedVx = rawVx * blend;
            followFeedVz = rawVz * blend;
          }
          this._followPrevCreature = fc;
          this._followPrevX = cPos.x;
          this._followPrevZ = cPos.z;
          if (remDist > (isActivelySwimmingTogether ? 0.08 : 0.18)) {
            desiredDir.set(dx / remDist, 0, dz / remDist);
            desiredStrength = isActivelySwimmingTogether
              ? Math.min(1.0, remDist / 1.35)
              : Math.min(1.0, remDist / 1.85);
          }
          if (remDist < 1.15 && this.approachingCreature === fc) {
            this.approachingCreature = null;
          }
        }
      }
    } else if (this.targetWalkPoint) {
      if (this.approachingTreasure && this.activeSpace === 'public') {
        const at = this.approachingTreasure;
        if (at.type === 'node') {
          const tn = at.node;
          if (!tn || !tn.active || (tn.spaceId || 'public') !== this.activeSpace) {
            this.approachingTreasure = null;
            this.targetWalkPoint = null;
          } else {
            this.targetWalkPoint.set(tn.x, tn.y, tn.z);
            if (tn.y < -0.75 && this.waterState !== 'land') {
              if (this.waterState === 'surface') {
                this._setWaterState('underwater');
              }
              const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
              this._manualDepthHoldUntil = performance.now() * 0.001 + 2.5;
              this.swimDepthOffset = Math.max(gHere + 0.65, Math.min(-0.65, tn.y + 0.35));
            }
          }
        } else if (at.type === 'prop') {
          const prop = at.prop;
          if (!prop || !prop.group) {
            this.approachingTreasure = null;
            this.targetWalkPoint = null;
          } else {
            const pPos = prop.group.position;
            this.targetWalkPoint.set(pPos.x, pPos.y, pPos.z);
            if (pPos.y < -0.75 && this.waterState !== 'land') {
              if (this.waterState === 'surface') {
                this._setWaterState('underwater');
              }
              const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
              this._manualDepthHoldUntil = performance.now() * 0.001 + 2.5;
              this.swimDepthOffset = Math.max(gHere + 0.65, Math.min(-0.65, pPos.y + 0.45));
            }
            const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
            const vDist = Math.abs(pPos.y - this.playerPos.y);
            if (hDist <= 3.05 && vDist <= 3.55) {
              this.approachingTreasure = null;
              this.targetWalkPoint = null;
              this.playerRotY = Math.atan2(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
              this.player.group.rotation.y = this.playerRotY;
              this._triggerInteractivePropReward(prop);
              return;
            }
          }
        }
      }
      if (!this.targetWalkPoint) {
        // 보물/상자 도착 처리 완료
      } else if (
        this._pendingSanctuaryRestProp &&
        this.activeSpace === 'my_sanctuary' &&
        !this.isSanctuaryDecorating &&
        this.world &&
        this.world.placedSanctuaryDecors.includes(this._pendingSanctuaryRestProp)
      ) {
        const pItem = this._pendingSanctuaryRestProp;
        const dRest = Math.hypot(this.playerPos.x - pItem.x, this.playerPos.z - pItem.z);
        if (dRest <= 1.95) {
          this._pendingSanctuaryRestProp = null;
          this.targetWalkPoint = null;
          this.sitAtSanctuarySeat(pItem);
          return;
        }
      }
      if (this.targetWalkPoint) {
        const dx = this.targetWalkPoint.x - this.playerPos.x;
        const dz = this.targetWalkPoint.z - this.playerPos.z;
        const remDist = Math.hypot(dx, dz);
        if (remDist > 0.20) {
          desiredDir.set(dx / remDist, 0, dz / remDist);
          // 경쾌한 주행 속도를 끝까지 유지하다가 도착 직전(1.05m 이내)에만 매끄럽게 정지!
          desiredStrength = Math.min(1.0, Math.max(0.36, remDist / 1.05));
        } else {
          this.targetWalkPoint = null;
          this.approachingTreasure = null;
          if (
            this._pendingSanctuaryRestProp &&
            this.activeSpace === 'my_sanctuary' &&
            !this.isSanctuaryDecorating
          ) {
            const pItem = this._pendingSanctuaryRestProp;
            this._pendingSanctuaryRestProp = null;
            this.sitAtSanctuarySeat(pItem);
            return;
          }
        }
      }
    }

    const inWater = this.waterState !== 'land';
    const isSwimTogetherActive = Boolean(inWater && this.swimTogetherSession && this.swimTogetherSession.creature);
    const strokeSurge = inWater && this.player ? (this.player.currentStrokeSurge || 0) : 0;
    const baseMaxSpeed = this.waterState === 'underwater'
      ? (isSwimTogetherActive ? 7.2 : 6.4)
      : this.waterState === 'surface'
      ? (isSwimTogetherActive ? 6.2 : 5.4)
      : 6.2;
    const maxSpeed = baseMaxSpeed * (1.0 + strokeSurge * 0.16);
    let targetVx = desiredDir.x * maxSpeed * desiredStrength + followFeedVx;
    let targetVz = desiredDir.z * maxSpeed * desiredStrength + followFeedVz;
    const targetSpeed = Math.hypot(targetVx, targetVz);
    if (targetSpeed > maxSpeed * 1.15) {
      const capScale = (maxSpeed * 1.15) / targetSpeed;
      targetVx *= capScale;
      targetVz *= capScale;
    }

    // 해변 육지에서는 지연 없이 빠릿빠릿하고 부드럽게(19.5 / 15.0) 반응하고, 함께 유영 중에는 시원하게 밀착 추진!
    const hasFollowDrive = Math.hypot(followFeedVx, followFeedVz) > 0.05;
    const responseRate = (desiredStrength > 0.02 || hasFollowDrive)
      ? (inWater ? (isSwimTogetherActive ? 12.8 : 8.4) : 19.5)
      : (inWater ? 3.8 : 15.0);
    const velLerp = Math.min(1, dt * responseRate);

    this.playerVelX += (targetVx - this.playerVelX) * velLerp;
    this.playerVelZ += (targetVz - this.playerVelZ) * velLerp;

    const curSpeed = Math.hypot(this.playerVelX, this.playerVelZ);
    let turnRoll = 0;

    if (curSpeed > 0.04) {
      this.playerPos.x += this.playerVelX * dt;
      this.playerPos.z += this.playerVelZ * dt;

      const r = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (r > this.world.MAX_RADIUS) {
        this.playerPos.x *= this.world.MAX_RADIUS / r;
        this.playerPos.z *= this.world.MAX_RADIUS / r;
      }

      const moveHeading = Math.atan2(this.playerVelX, this.playerVelZ);
      let angleDiff = moveHeading - this.playerRotY;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const turnSpeed = inWater ? 8.5 : 17.5;
      this.playerRotY += angleDiff * Math.min(1, dt * turnSpeed);
      this.player.group.rotation.y = this.playerRotY;

      turnRoll = Math.max(-0.42, Math.min(0.42, -angleDiff * 0.35 * (curSpeed / maxSpeed)));
    }

    let groundY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
    const isPenguinClimbArc = Boolean(
      this.activeSpace === 'public' &&
      this._isClimbingIcebergWithPenguin &&
      this.swimTogetherSession &&
      this.swimTogetherSession.creature &&
      this.world &&
      this.world.iceberg
    );

    // 공개 맵 및 내 해변 아지트에서 해변·빙하섬 <-> 물가 자연스러운 전환!
    if (this.activeSpace === 'public') {
      if (this.waterState === 'surface') {
        const nearIceNow = this._isNearIceberg(4.5);
        if (this._prevNearIceDock !== nearIceNow) {
          this._prevNearIceDock = nearIceNow;
          this._syncDiveDockLabels();
        }
      }
      if (this.waterState === 'land' && this._onFloatingIceberg) {
        const iceSurfY = (this.world && this.world.getIcebergSurfaceY)
          ? this.world.getIcebergSurfaceY(this.playerPos.x, this.playerPos.z)
          : null;
        if (iceSurfY !== null) {
          groundY = iceSurfY;
        } else {
          // 빙하섬 가장자리 밖으로 걸어 나가면 바다 수면으로 자연스럽게 입수!
          this._onFloatingIceberg = false;
          this._icebergLeftAt = performance.now() * 0.001;
          this._surfaceEnteredAt = performance.now() * 0.001;
          this._setWaterState('surface');
          if (this.creaturesMgr) this.creaturesMgr.spawnBubbleRing(this.playerPos, false);
        }
      } else if (
        this.waterState !== 'land' &&
        this.world &&
        this.world.iceberg &&
        (!isSwimTogetherActive || this._wantsClimbIceberg) &&
        (this.waterState === 'surface' || this.playerPos.y > -1.95) &&
        (!this._icebergLeftAt || (performance.now() * 0.001 - this._icebergLeftAt) > 0.85)
      ) {
        const iceSurfHere = this.world.getIcebergSurfaceY
          ? this.world.getIcebergSurfaceY(this.playerPos.x, this.playerPos.z)
          : null;
        if (iceSurfHere !== null) {
          this._climbOntoIceberg(this.playerPos.x, this.playerPos.z);
          groundY = this.playerPos.y;
        } else if (groundY > -0.32 && !isPenguinClimbArc) {
          if (isSwimTogetherActive) {
            const pr = Math.hypot(this.playerPos.x, this.playerPos.z);
            const pAng = pr > 0.05 ? Math.atan2(this.playerPos.z, this.playerPos.x) : 0;
            this.playerPos.x = Math.cos(pAng) * Math.max(23.4, pr + 0.8);
            this.playerPos.z = Math.sin(pAng) * Math.max(23.4, pr + 0.8);
            groundY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
          } else {
            this._setWaterState('land');
          }
        }
      } else if (groundY < -0.52 && this.waterState === 'land') {
        this._setWaterState('surface');
      } else if (groundY > -0.32 && this.waterState !== 'land' && !isPenguinClimbArc) {
        if (isSwimTogetherActive) {
          const pr = Math.hypot(this.playerPos.x, this.playerPos.z);
          const pAng = pr > 0.05 ? Math.atan2(this.playerPos.z, this.playerPos.x) : 0;
          this.playerPos.x = Math.cos(pAng) * Math.max(23.4, pr + 0.8);
          this.playerPos.z = Math.sin(pAng) * Math.max(23.4, pr + 0.8);
          groundY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
        } else {
          this._setWaterState('land');
        }
      }
    } else if (this.activeSpace === 'my_sanctuary') {
      if (groundY < -0.50 && this.waterState === 'land') {
        this._setWaterState('surface');
      } else if (groundY > -0.30 && this.waterState !== 'land') {
        this._setWaterState('land');
        const sandBar = document.getElementById('sand-play-bar');
        if (sandBar) sandBar.classList.add('hidden');
      }
    }

    const prevY = this.playerPos.y;
    const nowSec = performance.now() * 0.001;
    if (isPenguinClimbArc) {
      // 펭귄이 공중 빙하섬으로 점프해 올라갈 때 플레이어도 나란히 포물선 아치를 그리며 섬 위로 따라 올라감!
      const sess = this.swimTogetherSession;
      const sc = sess.creature;
      const ice = this.world.iceberg;
      const landX = (sc && typeof sc._playerLandX === 'number') ? sc._playerLandX : (ice.x + 1.15);
      const landZ = (sc && typeof sc._playerLandZ === 'number') ? sc._playerLandZ : (ice.z + 1.15);
      const landSurfY = (this.world.getIcebergSurfaceY && this.world.getIcebergSurfaceY(landX, landZ)) ?? (1.88 + (ice.bobOffset || 0));
      const u = Math.max(0, Math.min(1, (1.75 - sess.remainSec) / 1.75));
      const easeU = u * u * (3 - 2 * u);
      const sX = typeof sess._pStartX === 'number' ? sess._pStartX : this.playerPos.x;
      const sY = typeof sess._pStartY === 'number' ? sess._pStartY : this.playerPos.y;
      const sZ = typeof sess._pStartZ === 'number' ? sess._pStartZ : this.playerPos.z;
      this.playerPos.x = sX + (landX - sX) * easeU;
      this.playerPos.z = sZ + (landZ - sZ) * easeU;
      this.playerPos.y = sY * (1 - easeU) + landSurfY * easeU + Math.sin(u * Math.PI) * 1.55;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerRotY = Math.atan2(landX - sX, landZ - sZ);
      this.player.group.rotation.y = this.playerRotY;
    } else if (this.waterState === 'underwater') {
      const desiredY = Math.max(groundY + 0.75, Math.min(-0.55, this.swimDepthOffset));
      this.playerPos.y += (desiredY - this.playerPos.y) * Math.min(1, dt * (isSwimTogetherActive ? 6.6 : 4.2));

      // 수심 깊이에 따라 수중 음향 깊이감을 실시간 반영
      const depthRatio = Math.min(1, Math.abs(this.playerPos.y) / 28);
      if (this.sound.ctx && this.sound.waterMode === 'underwater') {
        this.sound.depthRatio = depthRatio;
      }

      if (curSpeed > 0.85) {
        const speedFactor = Math.min(1.6, curSpeed / 2.6);
        this.swimTrailTimer -= dt * ((isSwimTogetherActive ? 1.15 : 0.95) + speedFactor * 0.45 + strokeSurge * 0.45);
        if (this.swimTrailTimer <= 0) {
          this.swimTrailTimer = isSwimTogetherActive ? 0.24 : 0.30;
          const behindDist = 0.48 + Math.random() * 0.34;
          const sideJitter = (Math.random() - 0.5) * 0.38;
          const sinR = Math.sin(this.playerRotY);
          const cosR = Math.cos(this.playerRotY);
          const behindPos = {
            x: this.playerPos.x - sinR * behindDist + cosR * sideJitter,
            y: this.playerPos.y + 0.04 + (Math.random() - 0.3) * 0.20,
            z: this.playerPos.z - cosR * behindDist - sinR * sideJitter
          };
          const bubbleCount = strokeSurge > 0.72 ? 3 : 2;
          if (this.creaturesMgr.spawnSwimBubbles) {
            this.creaturesMgr.spawnSwimBubbles(behindPos, bubbleCount, {
              minScale: 0.095,
              maxScale: 0.215,
              spread: 0.42,
              spreadY: 0.26,
              minVy: 0.72,
              maxVy: 1.18,
              vx: -sinR * 0.14,
              vz: -cosR * 0.14,
              wobbleAmp: 0.20,
              opacity: 0.46,
              riseToSurface: false,
              life: 1.55
            });
          } else {
            this.creaturesMgr.spawnHeartBubbles(behindPos, bubbleCount, false);
          }
        }
      }
    } else if (this.waterState === 'surface') {
      const curSwimId = SWIM_STYLES[this.swimStyleIndex] ? SWIM_STYLES[this.swimStyleIndex].id : 'breaststroke';
      const isSupineSurface = (curSwimId === 'backfloat') || Boolean(this.focusTimer.active && this.focusTimer.poseActive !== false && curSpeed <= 0.18);
      const baseSurfY = isSupineSurface ? -0.45 : -0.58;
      const targetFloatY = baseSurfY + Math.sin(nowSec * 2.0) * 0.035;
      const floatY = Math.max(groundY + 0.02, targetFloatY);
      this.playerPos.y += (floatY - this.playerPos.y) * Math.min(1, dt * 8.5);
    } else {
      this.playerPos.y += (groundY - this.playerPos.y) * Math.min(1, dt * 18);
    }

    // 가만히 물멍할 때는 거슬리는 물방울 소리가 잦아들고, 헤엄쳐 움직일 때만 은은한 물살 질감이 반응하도록 동기화
    this.sound.setMovingActivity(curSpeed > 0.25);

    const vy = (this.playerPos.y - prevY) / Math.max(0.001, dt);
    const verticalPitch = this.waterState === 'underwater' ? Math.max(-0.45, Math.min(0.45, -vy * 0.12)) : 0;
    const speedRatio = isSwimTogetherActive
      ? Math.max(0.84, Math.min(1.0, curSpeed / 5.0))
      : Math.min(1.0, curSpeed / maxSpeed);

    this.player.group.position.copy(this.playerPos);
    this.player.update(dt, {
      isMoving: isSwimTogetherActive || curSpeed > 0.14,
      isUnderwater: inWater,
      isSurface: this.waterState === 'surface',
      isResting: false,
      isOtterFloating: Boolean(this.focusTimer.active && this.focusTimer.poseActive !== false && inWater && curSpeed <= 0.18),
      speedRatio,
      turnRoll,
      verticalPitch,
      swimStyle: SWIM_STYLES[this.swimStyleIndex].id
    });

    // 해변·아지트 모래사장 위를 걸을 때 발걸음 박자에 맞춰 작고 보드라운 '사각사각' 모래 발자국 소리 재생
    if (!inWater && this.waterState === 'land' && !isPenguinClimbArc && curSpeed > 0.28 && this.player && typeof this.player.walkCycle === 'number') {
      const stepPhase = Math.floor(this.player.walkCycle / Math.PI);
      if (this._lastSandFootstepPhase === undefined) {
        this._lastSandFootstepPhase = stepPhase;
      } else if (stepPhase !== this._lastSandFootstepPhase) {
        this._lastSandFootstepPhase = stepPhase;
        if (this.sound && typeof this.sound.playSandFootstep === 'function') {
          const isDampShore = groundY < 0.14 && !this._onFloatingIceberg;
          this.sound.playSandFootstep(stepPhase % 2 === 0, speedRatio, isDampShore);
        }
      }
    } else if (this.player && typeof this.player.walkCycle === 'number') {
      this._lastSandFootstepPhase = Math.floor(this.player.walkCycle / Math.PI);
    }

    if (this.activeSpace === 'public') {
      const pickedNearTreasure = this.world.checkTreasureProximity(this.playerPos);
      if (pickedNearTreasure) {
        if (this.approachingTreasure && this.approachingTreasure.type === 'node' && !this.approachingTreasure.node.active) {
          this.approachingTreasure = null;
          this.targetWalkPoint = null;
        }
        // 알림 글 없이 반짝 효과음 + 왼쪽 보물 숫자 통통 튀는 효과로만 표시
        this.addTreasure(pickedNearTreasure.kind, 1, false);
        this.creaturesMgr.spawnHeartBubbles(pickedNearTreasure.position, 6, true);
      }
      if (Array.isArray(this.world.interactiveProps)) {
        for (let i = 0; i < this.world.interactiveProps.length; i++) {
          const prop = this.world.interactiveProps[i];
          if (!prop || prop.type !== 'chest' || !prop.group || (prop.rewardCooldown || 0) > 0) continue;
          const pPos = prop.group.position;
          const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
          const vDist = Math.abs(pPos.y - this.playerPos.y);
          if (hDist <= 2.45 && vDist <= 2.95) {
            if (this.approachingTreasure && this.approachingTreasure.prop === prop) {
              this.approachingTreasure = null;
              this.targetWalkPoint = null;
            }
            this._triggerInteractivePropReward(prop);
            break;
          }
        }
      }
    }

    if (inputMag > 0.25 && this.approachingCreature) {
      this.approachingCreature = null;
      this._syncObservePanelUI();
    }

    const swimPartner = (this.swimTogetherSession && this.swimTogetherSession.creature && this.swimTogetherSession.creature.root)
      ? this.swimTogetherSession.creature
      : null;
    const camTargetLift = this.waterState === 'land' ? 1.05 : 0.80;
    if (swimPartner) {
      desiredTarget.set(
        this.playerPos.x * 0.72 + swimPartner.root.position.x * 0.28,
        (this.playerPos.y + 0.72) * 0.72 + swimPartner.root.position.y * 0.28,
        this.playerPos.z * 0.72 + swimPartner.root.position.z * 0.28
      );
    } else {
      desiredTarget.set(this.playerPos.x, this.playerPos.y + camTargetLift, this.playerPos.z);
    }
    this.controls.target.lerp(desiredTarget, Math.min(1, dt * (swimPartner ? 6.5 : 8.5)));

    this._updateHotSpringRainbowState();
    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(groundY);
  }

  _updateZoneStatusUI(groundY) {
    const zoneNameEl = this._zoneNameEl || (this._zoneNameEl = document.getElementById('zone-name'));
    const depthEl = this._depthTextEl || (this._depthTextEl = document.getElementById('depth-text'));
    const dotEl = this._zoneDotEl || (this._zoneDotEl = document.getElementById('zone-dot'));
    if (!zoneNameEl || !depthEl || !dotEl) return;

    const buddyCreature = (this.activeSpace === 'public' && this.creaturesMgr)
      ? this.creaturesMgr.buddyCreature
      : null;
    const buddy = buddyCreature
      ? (buddyCreature.spec || window.Game.FISH_CATALOG.find(f => f.id === buddyCreature.speciesId))
      : null;
    const buddyTag = buddy ? ` · 💕${buddy.name}` : '';

    let nextZoneName = '';
    let nextDepthText = '';
    let nextDotClass = 'zone-dot';

    if (this.isPlayerResting) {
      if (this.restingAtSanctuary) {
        const visitCnt = this.creaturesMgr ? this.creaturesMgr.getSanctuaryBuddySpecs(6).length : 0;
        nextZoneName = '🏖️ 내 해변 아지트';
        nextDepthText = visitCnt > 0 ? `모래톱 휴식 · 🫧친구 ${visitCnt}마리 마실` : '모래톱 휴식';
      } else {
        const hs = this.world.hotSpring;
        nextZoneName = hs && hs.rainbowActive ? '✨ 오로라 해저 노천 온천' : '♨️ 해저 노천 온천';
        nextDepthText = `온천 스파 휴식${buddyTag}`;
      }
      nextDotClass = 'zone-dot hotspring';
    } else if (this.activeSpace === 'my_sanctuary') {
      const visitCnt = this.creaturesMgr ? this.creaturesMgr.getSanctuaryBuddySpecs(6).length : 0;
      nextZoneName = '🏖️ 내 해변 아지트';
      if (this.isSanctuaryDecorating) {
        nextDepthText = this.isLoggedInAccount() ? '가구 꾸미기 중 (자동 저장)' : '가구 꾸미기 중';
      } else {
        nextDepthText = visitCnt > 0
          ? `모래톱 산책 · 🫧친구 ${visitCnt}마리 마실`
          : '나만의 모래톱 산책';
      }
      nextDotClass = 'zone-dot';
    } else if (this.activeSpace !== 'public') {
      const spot = (this.world && this.world.secretSpots || []).find(s => s.id === this.activeSpace);
      nextZoneName = spot ? `${spot.icon} ${spot.title}` : '독립 신비 공간';
      const depthM = Math.max(2.0, Math.abs(this.playerPos.y)).toFixed(0);
      nextDepthText = `수심 약 ${depthM}미터 · 신비 공간 감상`;
      nextDotClass = this.activeSpace === 'sea_of_light' ? 'zone-dot deep' : 'zone-dot shallow';
    } else if (this.waterState === 'land') {
      if (this._onFloatingIceberg) {
        nextZoneName = '🐧 펭귄 빙하섬';
        nextDepthText = `만년설 유빙 산책${buddyTag}`;
        nextDotClass = 'zone-dot surface';
      } else {
        nextZoneName = '고운 모래섬 해변';
        nextDepthText = this.isLyingOnTowel
          ? `타올 휴식${buddyTag}`
          : `해변 산책${buddyTag}`;
        nextDotClass = 'zone-dot';
      }
    } else if (this.waterState === 'surface') {
      nextZoneName = '바다 수면 위';
      nextDepthText = `수면 수영${buddyTag}`;
      nextDotClass = 'zone-dot surface';
    } else {
      const depthM = Math.max(0.6, Math.abs(this.playerPos.y) * 1.4).toFixed(1);
      nextDepthText = `수심 ${depthM}미터${buddyTag}`;
      if (this.world.hotSpring && Math.hypot(this.playerPos.x - this.world.hotSpring.x, this.playerPos.z - this.world.hotSpring.z) < 13.5) {
        nextZoneName = '해저 노천 온천';
        nextDotClass = 'zone-dot hotspring';
      } else if (this.world.iceberg && Math.hypot(this.playerPos.x - this.world.iceberg.x, this.playerPos.z - this.world.iceberg.z) < 10.5) {
        nextZoneName = '북쪽 빙하섬 아래 바다';
        nextDotClass = 'zone-dot surface';
      } else if (groundY > -6.0) {
        nextZoneName = '얕은 여울 바다';
        nextDotClass = 'zone-dot shallow';
      } else if (groundY > -15.0) {
        nextZoneName = '산호초 정원 바다';
        nextDotClass = 'zone-dot shallow';
      } else if (groundY > -23.0) {
        nextZoneName = '외해 푸른 회유길';
        nextDotClass = 'zone-dot deep';
      } else {
        nextZoneName = '신비의 심해 해구';
        nextDotClass = 'zone-dot deep';
      }
    }

    if (this._lastZoneNameText !== nextZoneName) {
      this._lastZoneNameText = nextZoneName;
      zoneNameEl.textContent = nextZoneName;
    }
    if (this._lastDepthText !== nextDepthText) {
      this._lastDepthText = nextDepthText;
      depthEl.textContent = nextDepthText;
    }
    if (this._lastZoneDotClass !== nextDotClass) {
      this._lastZoneDotClass = nextDotClass;
      dotEl.className = nextDotClass;
    }
  }

  // 100~500명 대규모 동시 접속 아바타 시뮬레이션·멀티플레이어 확장 테스트 API
  spawnCrowdStressTest(count = 200) {
    const THREE = window.THREE;
    this.clearCrowdStressTest();
    this._crowdTestNpcs = [];
    const presets = window.Game.CHARACTER_PRESETS || {};
    const hairs = (presets.hairStyles || [{ id: 'bob' }]).map(x => x.id);
    const hairCols = (presets.hairColors || [{ id: 'brown' }]).map(x => x.id);
    const eyes = (presets.eyeStyles || [{ id: 'jewel' }]).map(x => x.id);
    const skins = (presets.skinColors || [{ id: 'milk' }]).map(x => x.id);
    const outfits = (presets.outfits || [{ id: 'marine' }]).map(x => x.id);
    const headgears = ['none', 'none', 'goggles', 'cap', 'strawhat', 'sprout', 'ribbon', 'flower'];
    const floaties = ['none', 'none', 'duck', 'fins', 'watermelon', 'starring', 'shellbag'];
    const swimStyles = ['breaststroke', 'freestyle', 'backfloat', 'dolphin'];

    if (!this._sharedAvatarHitGeo) {
      this._sharedAvatarHitGeo = new THREE.SphereGeometry(1.28, 8, 8);
      this._sharedAvatarHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }

    const total = Math.max(1, Math.min(600, count | 0));
    for (let i = 0; i < total; i++) {
      const isBeachWalker = (i % 3 !== 2);
      const ang = (i * 2.39996) % (Math.PI * 2);
      const orbitR = isBeachWalker
        ? (4.2 + (i % 13) * 1.15)
        : (25.0 + (i % 20) * 2.8);
      const cfg = {
        name: `다이버${i + 1}`,
        hairStyle: hairs[i % hairs.length],
        hairColor: hairCols[(i * 3) % hairCols.length],
        eyeStyle: eyes[(i * 5) % eyes.length],
        skin: skins[(i * 2) % skins.length],
        outfit: outfits[(i * 7) % outfits.length],
        headgear: headgears[i % headgears.length],
        floatie: floaties[(i * 3) % floaties.length],
        swimStyle: swimStyles[i % swimStyles.length],
        mode: isBeachWalker ? 'walk' : 'swim',
        orbitR,
        depth: -1.4 - (i % 8) * 2.2,
        angle: ang,
        speed: (i % 2 === 0 ? 1 : -1) * (0.95 + (i % 5) * 0.16),
        greetings: ['🌊', '🫧']
      };
      const char = new window.Game.CuteCharacter(cfg);
      char.setSwimStyle(cfg.swimStyle);
      char.setCrowdLOD(1, false);
      const x = Math.cos(ang) * orbitR;
      const z = Math.sin(ang) * orbitR;
      const gY = this.world.getGroundHeight(x, z);
      const y = isBeachWalker ? gY : Math.max(gY + 0.8, cfg.depth);
      char.group.position.set(x, y, z);
      this.scene.add(char.group);

      const label = this._createCharacterLabel(cfg.name, false, char.group, char);
      const hit = new THREE.Mesh(this._sharedAvatarHitGeo, this._sharedAvatarHitMat);
      hit.position.y = 0.9;
      char.group.add(hit);

      const npcObj = {
        spaceId: 'public',
        isCrowdClone: true,
        cfg,
        char,
        label,
        hitMesh: hit,
        restSeat: null,
        residentTowel: null,
        wpIndex: 0,
        inspectTimer: 0,
        angle: ang,
        pauseTimer: 0,
        faceTargetPos: null,
        chatCooldown: 999999
      };
      hit.userData.npc = npcObj;
      this.npcs.push(npcObj);
      this._crowdTestNpcs.push(npcObj);
    }
    return this._crowdTestNpcs.length;
  }

  clearCrowdStressTest() {
    if (!this._crowdTestNpcs || this._crowdTestNpcs.length === 0) return 0;
    const removed = this._crowdTestNpcs.length;
    const set = new Set(this._crowdTestNpcs);
    for (let i = 0; i < this._crowdTestNpcs.length; i++) {
      const n = this._crowdTestNpcs[i];
      if (n.char && n.char.group) {
        this.scene.remove(n.char.group);
      }
      if (n.label && n.label.wrap && n.label.wrap.parentNode) {
        n.label.wrap.parentNode.removeChild(n.label.wrap);
      }
    }
    this.npcs = this.npcs.filter(n => !set.has(n));
    this.labelItems = this.labelItems.filter(it => !it.charRef || !this._crowdTestNpcs.some(n => n.char === it.charRef));
    this._crowdTestNpcs = [];
    return removed;
  }

  _updateNPCs(dt, elapsed) {
    const THREE = window.THREE;
    if (!this._npcLookVec) this._npcLookVec = new THREE.Vector3();
    if (!this._npcCamDir) this._npcCamDir = new THREE.Vector3();
    const lookNext = this._npcLookVec;
    const camDir = this._npcCamDir;
    const npcList = this._getActiveSpaceNpcs();
    const totalCount = npcList.length;
    if (totalCount === 0) return;

    const inPublic = this.activeSpace === 'public';
    this._npcFrameTick = ((this._npcFrameTick || 0) + 1) & 1023;
    const frameTick = this._npcFrameTick;

    const camPos = this.camera ? this.camera.position : this.playerPos;
    const refX = this.playerPos ? this.playerPos.x : camPos.x;
    const refZ = this.playerPos ? this.playerPos.z : camPos.z;
    if (!this._npcFrustum) {
      this._npcFrustum = new THREE.Frustum();
      this._npcProjScreenMat = new THREE.Matrix4();
      this._npcCullSphere = new THREE.Sphere(new THREE.Vector3(), 1.48);
    }
    let hasFrustum = false;
    if (this.camera) {
      this.camera.getWorldDirection(camDir);
      this.camera.updateMatrixWorld();
      this._npcProjScreenMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this._npcFrustum.setFromProjectionMatrix(this._npcProjScreenMat);
      hasFrustum = true;
    } else {
      camDir.set(0, 0, -1);
    }

    let shadowBudgetLeft = 10;
    const quietCrowdMode = totalCount > 24;
    const maxVisibleDistSq = quietCrowdMode ? (66 * 66) : (120 * 120);

    for (let idx = 0; idx < totalCount; idx++) {
      const npc = npcList[idx];
      const cfg = npc.cfg;
      const grp = npc.char.group;
      const pos = grp.position;

      // 군중 모드에서 원거리 순환 아바타는 화면 밖에서도 가볍게 궤도 위상만 유지하여 자연스러운 분포 보장
      if (inPublic && cfg.mode === 'swim' && npc.pauseTimer <= 0 && !npc.restSeat) {
        npc.angle += (cfg.speed * dt) / Math.max(3.6, cfg.orbitR * 0.25);
        if (((idx + frameTick) & 7) === 0 || grp.visible) {
          pos.x = Math.cos(npc.angle) * cfg.orbitR;
          pos.z = Math.sin(npc.angle) * cfg.orbitR;
        }
      }

      // 카메라 시야 프러스텀(Frustum) 및 가시 반경 정밀 판정: 화면 밖 아바타는 루트 단위로 즉시 컬링하여 500명에서도 드로우콜 최소화!
      const pdx = pos.x - refX;
      const pdz = pos.z - refZ;
      const distSq = pdx * pdx + pdz * pdz;

      if (distSq > maxVisibleDistSq) {
        if (grp.visible) grp.visible = false;
        continue;
      }

      if (hasFrustum && distSq > 4.5 * 4.5) {
        this._npcCullSphere.center.set(pos.x, pos.y + 0.78, pos.z);
        if (!this._npcFrustum.intersectsSphere(this._npcCullSphere)) {
          if (grp.visible) grp.visible = false;
          continue;
        }
      }
      if (!grp.visible) grp.visible = true;

      let lodTier = 0;
      let animStepDt = dt;
      let runJointAnim = true;

      if (distSq > 46 * 46) {
        lodTier = 3;
        runJointAnim = ((idx + frameTick) & 7) === 0;
        animStepDt = Math.min(0.16, dt * 8);
      } else if (distSq > 28 * 28) {
        lodTier = 2;
        runJointAnim = ((idx + frameTick) & 3) === 0;
        animStepDt = Math.min(0.12, dt * 4);
      } else if (distSq > 15 * 15) {
        lodTier = 1;
        runJointAnim = ((idx + frameTick) & 1) === 0;
        animStepDt = Math.min(0.08, dt * 2);
      }

      const allowShadow = (lodTier === 0 && shadowBudgetLeft > 0);
      if (allowShadow) shadowBudgetLeft--;
      if (typeof npc.char.setCrowdLOD === 'function') {
        npc.char.setCrowdLOD(lodTier, allowShadow);
      }

      if (npc.restSeat) {
        const seat = npc.restSeat;
        pos.set(seat.worldX, seat.worldY, seat.worldZ);
        let desiredRot = seat.faceAngle;
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          if (npc.faceTargetPos) {
            desiredRot = Math.atan2(
              npc.faceTargetPos.x - seat.worldX,
              npc.faceTargetPos.z - seat.worldZ
            );
          }
        }
        let diff = desiredRot - grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        grp.rotation.y += diff * Math.min(1, dt * 6);

        if (runJointAnim) {
          npc.char.update(animStepDt, { isMoving: false, isUnderwater: true, isResting: true, speedRatio: 0 });
        }
        npc.chatCooldown -= dt;
        if (npc.chatCooldown <= 0) {
          npc.chatCooldown = 14 + Math.random() * 14;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
        }
        continue;
      }

      // [살아 있는 공간 1] 해변 모래사장 위 비치타올에 편안히 누워 하늘과 파도를 즐기는 다이버
      if (inPublic && cfg.mode === 'beach_towel' && npc.residentTowel) {
        const tw = npc.residentTowel;
        pos.set(tw.x, tw.y, tw.z);
        grp.rotation.y = tw.rotY;
        if (runJointAnim) {
          npc.char.update(animStepDt, {
            isMoving: false,
            isUnderwater: false,
            isResting: false,
            isTowelLying: true,
            speedRatio: 0
          });
        }
        npc.chatCooldown -= dt;
        if (npc.chatCooldown <= 0) {
          npc.chatCooldown = 12 + Math.random() * 12;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
        }
        continue;
      }

      // [살아 있는 공간 2] 해변 바로 앞 에메랄드 물가에서 시원하게 수면 수영을 즐기는 다이버
      if (inPublic && cfg.mode === 'shore_swim') {
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          if (npc.faceTargetPos) {
            const dx = npc.faceTargetPos.x - pos.x;
            const dz = npc.faceTargetPos.z - pos.z;
            let diff = Math.atan2(dx, dz) - grp.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            grp.rotation.y += diff * Math.min(1, dt * 7);
          }
          if (runJointAnim) {
            npc.char.update(animStepDt, {
              isMoving: false,
              isUnderwater: true,
              isSurface: true,
              speedRatio: 0,
              swimStyle: cfg.swimStyle
            });
          }
          continue;
        }
        const phase = elapsed * (cfg.speed || 0.34);
        const swayAmp = cfg.swayAmp || 0.36;
        const a = (cfg.baseAngle || -Math.PI * 0.5) + Math.sin(phase) * swayAmp;
        const da = Math.cos(phase) * swayAmp * (cfg.speed || 0.34);
        const r = cfg.orbitR || 22.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = (cfg.depth || -0.68) + Math.sin(elapsed * 2.0) * 0.04;
        pos.set(x, y, z);
        const tx = -Math.sin(a) * (da >= 0 ? 1 : -1);
        const tz = Math.cos(a) * (da >= 0 ? 1 : -1);
        let diff = Math.atan2(tx, tz) - grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        grp.rotation.y += diff * Math.min(1, dt * 6);
        if (runJointAnim) {
          npc.char.update(animStepDt, {
            isMoving: true,
            isUnderwater: true,
            isSurface: true,
            speedRatio: 0.68,
            swimStyle: cfg.swimStyle
          });
        }
        npc.chatCooldown -= dt;
        if (npc.chatCooldown <= 0) {
          npc.chatCooldown = 13 + Math.random() * 12;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
        }
        continue;
      }

      // [살아 있는 공간 3] 넓은 모래사장을 오가며 예쁜 조개를 살펴보고 줍는 해변 산책 다이버
      if (inPublic && cfg.mode === 'beach_shell_picker' && Array.isArray(cfg.waypoints) && cfg.waypoints.length > 1) {
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          if (npc.faceTargetPos) {
            const dx = npc.faceTargetPos.x - pos.x;
            const dz = npc.faceTargetPos.z - pos.z;
            let diff = Math.atan2(dx, dz) - grp.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            grp.rotation.y += diff * Math.min(1, dt * 8);
          }
          if (runJointAnim) npc.char.update(animStepDt, { isMoving: false, isUnderwater: false, speedRatio: 0 });
          continue;
        }

        if (npc.inspectTimer > 0) {
          npc.inspectTimer -= dt;
          if (runJointAnim) npc.char.update(animStepDt, { isMoving: false, isUnderwater: false, speedRatio: 0 });
          continue;
        }

        const wp = cfg.waypoints[npc.wpIndex % cfg.waypoints.length];
        const dx = wp.x - pos.x;
        const dz = wp.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          npc.wpIndex = (npc.wpIndex + 1) % cfg.waypoints.length;
          npc.inspectTimer = 2.6 + Math.random() * 1.4;
          npc.char.triggerHappy(1.8);
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
          if (runJointAnim) npc.char.update(animStepDt, { isMoving: false, isUnderwater: false, speedRatio: 0 });
          continue;
        }

        const walkSpd = cfg.walkSpeed || 1.55;
        const nx = pos.x + (dx / dist) * walkSpd * dt;
        const nz = pos.z + (dz / dist) * walkSpd * dt;
        const ny = this.world.getGroundHeight(nx, nz);
        pos.set(nx, ny, nz);

        let diff = Math.atan2(dx, dz) - grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        grp.rotation.y += diff * Math.min(1, dt * 10);

        if (runJointAnim) npc.char.update(animStepDt, { isMoving: true, isUnderwater: false, speedRatio: 0.68 });
        npc.chatCooldown -= dt;
        if (npc.chatCooldown <= 0) {
          npc.chatCooldown = 14 + Math.random() * 12;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 4.2);
          }
        }
        continue;
      }

      const npcUnder = cfg.mode === 'swim';

      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
        if (npc.faceTargetPos) {
          const dx = npc.faceTargetPos.x - pos.x;
          const dz = npc.faceTargetPos.z - pos.z;
          const targetRot = Math.atan2(dx, dz);
          let diff = targetRot - grp.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          grp.rotation.y += diff * Math.min(1, dt * 8);
        }
        if (runJointAnim) {
          npc.char.update(animStepDt, {
            isMoving: false,
            isUnderwater: npcUnder,
            isResting: false,
            speedRatio: 0,
            swimStyle: cfg.swimStyle
          });
        }
        continue;
      }

      if (!(inPublic && cfg.mode === 'swim')) {
        npc.angle += (cfg.speed * dt) / Math.max(3.6, cfg.orbitR * 0.25);
      }

      const x = Math.cos(npc.angle) * cfg.orbitR;
      const z = Math.sin(npc.angle) * cfg.orbitR;
      let gY = npc._cachedGY;
      if (typeof gY !== 'number' || lodTier < 2 || ((idx + frameTick) & 7) === 0) {
        gY = this.world.getGroundHeight(x, z);
        npc._cachedGY = gY;
      }

      let y = gY;
      if (!inPublic) {
        y = Math.min(-1.1, gY + (cfg.depthOffset || 2.4) + Math.sin(elapsed * 1.1 + (cfg.angle || 0)) * 0.25);
      } else if (npcUnder) {
        y = Math.max(gY + 0.8, cfg.depth + Math.sin(elapsed * 1.1 + cfg.angle) * 0.3);
      }

      const nextA = npc.angle + (cfg.speed > 0 ? 0.06 : -0.06);
      lookNext.set(Math.cos(nextA) * cfg.orbitR, y, Math.sin(nextA) * cfg.orbitR);

      pos.set(x, y, z);
      const dx = lookNext.x - x;
      const dz = lookNext.z - z;
      grp.rotation.y = Math.atan2(dx, dz);

      if (runJointAnim) {
        npc.char.update(animStepDt, {
          isMoving: true,
          isUnderwater: npcUnder,
          isResting: false,
          speedRatio: 0.72,
          turnRoll: cfg.speed > 0 ? -0.08 : 0.08,
          swimStyle: cfg.swimStyle
        });
      }
      npc.chatCooldown -= dt;
      if (npc.chatCooldown <= 0) {
        npc.chatCooldown = 14 + Math.random() * 14;
        if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
          const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
          this.showSpeechBubble(npc.label, msg, 4.2);
        }
      }
    }
  }

  _isViewUnderwater() {
    if (this.activeSpace === 'my_sanctuary') return false;
    if (this.activeSpace !== 'public') return true;
    if (!this.isUnderwater) {
      this._lastCamUnderwater = false;
      return false;
    }
    if (!this.camera || !this.world) return true;
    const waterY = this.world.WATER_LEVEL || 0;
    const camY = this.camera.position.y;
    if (this._lastCamUnderwater === false) {
      this._lastCamUnderwater = camY <= waterY + 0.02;
    } else {
      this._lastCamUnderwater = camY <= waterY + 0.12;
    }
    return this._lastCamUnderwater;
  }

  _updateAtmosphere(dt) {
    const mood = OCEAN_MOODS[this.moodIndex];
    const inRealm = this.activeSpace !== 'public';
    const viewUnderwater = this._isViewUnderwater();
    const isCrossing = Boolean(this.waterCrossingState && this.waterCrossingState.active);
    const rate = Math.min(1, dt * (isCrossing ? 6.5 : 4.6));

    const uwOverlay = this._uwOverlayEl || (this._uwOverlayEl = document.getElementById('underwater-overlay'));
    if (uwOverlay) {
      const shouldShowUwOverlay = Boolean(viewUnderwater && !this.isWardrobeOpen);
      if (uwOverlay.classList.contains('active') !== shouldShowUwOverlay) {
        uwOverlay.classList.toggle('active', shouldShowUwOverlay);
      }
    }

    const realmTint = (viewUnderwater && inRealm && REALM_ATMOSPHERE_TINTS[this.activeSpace])
      ? REALM_ATMOSPHERE_TINTS[this.activeSpace]
      : null;
    if (!this._realmBgTmp) {
      this._realmBgTmp = new window.THREE.Color();
    }
    const targetBg = realmTint
      ? this._realmBgTmp.set(realmTint.bg).lerp(this.underwaterColor, mood.id === 'day' ? 0.18 : 0.30)
      : (viewUnderwater ? this.underwaterColor : this.skyColor);
    this.currentBgColor.lerp(targetBg, rate);
    this.scene.background = this.currentBgColor;
    this.scene.fog.color.copy(this.currentBgColor);

    if (this.world && typeof this.world.syncUnderwaterBoundaryColor === 'function') {
      this.world.syncUnderwaterBoundaryColor(this.currentBgColor, viewUnderwater);
    }

    if (this.ambientLight) {
      const baseAmb = typeof mood.ambInt === 'number' ? mood.ambInt : 0.25;
      const targetAmb = viewUnderwater ? (baseAmb - 0.035) : (baseAmb + 0.035);
      this.ambientLight.intensity += (targetAmb - this.ambientLight.intensity) * rate;
    }

    if (!this._underHemiGroundTmp) {
      this._underHemiGroundTmp = new window.THREE.Color();
    }
    if (!this._underHemiSkyTmp) {
      this._underHemiSkyTmp = new window.THREE.Color();
    }
    const desiredHemiSky = realmTint
      ? this._underHemiSkyTmp.set(realmTint.hemiSky)
      : ((viewUnderwater && mood.underHemiSky)
          ? this._underHemiSkyTmp.set(mood.underHemiSky)
          : this.targetHemiSky);
    const desiredHemiGround = realmTint
      ? this._underHemiGroundTmp.set(realmTint.hemiGround)
      : ((viewUnderwater && mood.underHemiGround)
          ? this._underHemiGroundTmp.set(mood.underHemiGround)
          : this.targetHemiGround);
    const desiredHemiInt = viewUnderwater ? (mood.hemiInt * 0.80) : mood.hemiInt;

    this.hemiLight.color.lerp(desiredHemiSky, rate);
    this.hemiLight.groundColor.lerp(desiredHemiGround, rate);
    this.hemiLight.intensity += (desiredHemiInt - this.hemiLight.intensity) * rate;

    const targetDirInt = viewUnderwater ? (mood.dirInt + 0.16) : mood.dirInt;
    this.dirLight.color.lerp(this.targetDirCol, rate);
    this.dirLight.intensity += (targetDirInt - this.dirLight.intensity) * rate;

    if (this.scene.fog && typeof this.scene.fog.near === 'number') {
      // 물속 시야는 탁하거나 뿌옇지 않게 수정처럼 선명·또렷하게 유지(비밀명소 산호 정원도 끝까지 화사하게 가시거리 확보!)
      const isDeepDarkRealm = this.activeSpace === 'sea_of_light';
      const targetNear = viewUnderwater ? (inRealm ? (isDeepDarkRealm ? 32 : 68) : 112) : 128;
      const targetFar = viewUnderwater ? (inRealm ? (isDeepDarkRealm ? 105 : 165) : 224) : 295;
      this.scene.fog.near += (targetNear - this.scene.fog.near) * rate;
      this.scene.fog.far += (targetFar - this.scene.fog.far) * rate;
      if (this.camera) {
        const desiredCamFar = viewUnderwater ? 290 : 360;
        if (Math.abs(this.camera.far - desiredCamFar) >= 2.0) {
          this.camera.far = desiredCamFar;
          this.camera.updateProjectionMatrix();
        }
      }
    }
  }

  _setupIdleBreathListeners() {
    if (this._idleBreathListenersBound) return;
    this._idleBreathListenersBound = true;
    this._idleLastPtr = { x: -1, y: -1 };

    const wake = () => {
      this._wakeIdleBreath();
    };
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('touchstart', wake, { passive: true });
    window.addEventListener('wheel', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    window.addEventListener('pointermove', e => {
      if (this._idleLastPtr.x < 0) {
        this._idleLastPtr.x = e.clientX;
        this._idleLastPtr.y = e.clientY;
        return;
      }
      const dist = Math.hypot(e.clientX - this._idleLastPtr.x, e.clientY - this._idleLastPtr.y);
      if (dist >= 2.5) {
        this._idleLastPtr.x = e.clientX;
        this._idleLastPtr.y = e.clientY;
        this._wakeIdleBreath();
      }
    }, { passive: true });
  }

  _wakeIdleBreath() {
    this.idleRestSec = 0;
    if (this.isIdleBreathing) {
      this.isIdleBreathing = false;
      document.body.classList.remove('idle-breath-fade');
    }
  }

  _isAnyModalOpenForIdleBreath() {
    if (!this._idleModalEls) {
      const modalIds = [
        'spots-modal',
        'sound-mixer-modal',
        'friends-modal',
        'account-modal',
        'book-modal',
        'photo-modal',
        'sanctuary-modal',
        'admin-shell-modal',
        'shell-write-modal',
        'shell-read-modal',
        'shell-pickup-confirm-modal',
        'diver-card-popover',
        'creature-observe-panel',
        'quick-talk-popover'
      ];
      this._idleModalEls = modalIds.map(id => document.getElementById(id)).filter(Boolean);
    }
    for (let i = 0; i < this._idleModalEls.length; i++) {
      if (!this._idleModalEls[i].classList.contains('hidden')) return true;
    }
    return false;
  }

  _updateIdleBreathMode(dt) {
    const hasJoy = Boolean(this.joyVec && Math.hypot(this.joyVec.x, this.joyVec.y) > 0.05);
    const hasKeys = Boolean(
      this.keys && (
        this.keys['ArrowUp'] || this.keys['ArrowDown'] || this.keys['ArrowLeft'] || this.keys['ArrowRight'] ||
        this.keys['KeyW'] || this.keys['KeyA'] || this.keys['KeyS'] || this.keys['KeyD'] ||
        this.keys['KeyQ'] || this.keys['KeyE']
      )
    );
    const curSpeed = Math.hypot(this.playerVelX || 0, this.playerVelZ || 0);
    const curSwimId = (SWIM_STYLES[this.swimStyleIndex] && SWIM_STYLES[this.swimStyleIndex].id) || 'breaststroke';
    const isBackfloatPose =
      this.waterState !== 'land' &&
      (curSwimId === 'backfloat' || Boolean(this.focusTimer && this.focusTimer.active && this.focusTimer.poseActive !== false)) &&
      curSpeed <= 0.22 &&
      !this.swimTogetherSession &&
      !this.targetWalkPoint;

    const isQualifiedRest = Boolean(this.isLyingOnTowel || this.isPlayerResting || isBackfloatPose);
    const canIdleBreathe =
      isQualifiedRest &&
      !this.isWardrobeOpen &&
      !this.isChillMode &&
      !hasJoy &&
      !hasKeys &&
      !this._isAnyModalOpenForIdleBreath();

    if (!canIdleBreathe) {
      this._wakeIdleBreath();
      return;
    }

    this.idleRestSec += dt;
    if (this.idleRestSec >= 7.0 && !this.isIdleBreathing) {
      this.isIdleBreathing = true;
      document.body.classList.add('idle-breath-fade');
    }
  }

  _updateLabels(dt) {
    const THREE = window.THREE;
    if (!this._labelProjVec) this._labelProjVec = new THREE.Vector3();
    if (!this._labelCamDir) this._labelCamDir = new THREE.Vector3();
    const proj = this._labelProjVec;
    const camDir = this._labelCamDir;
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const camPos = this.camera.position;
    this.camera.getWorldDirection(camDir);
    const refX = this.playerPos ? this.playerPos.x : camPos.x;
    const refZ = this.playerPos ? this.playerPos.z : camPos.z;

    const hideLabelDOM = (item, fullNone = false) => {
      if (fullNone) {
        if (!item._domHidden) {
          item.wrap.style.display = 'none';
          item._domHidden = true;
          item._domOpacity = '0';
        }
        return;
      }
      if (item._domOpacity !== '0') {
        item.wrap.style.opacity = '0';
        item._domOpacity = '0';
      }
      if (!item._domHidden) {
        item.wrap.style.display = 'none';
        item._domHidden = true;
      }
    };

    // 100~500명 동시 접속 시 원거리·비가시권 이름표 DOM 레이아웃 부하를 0으로 만드는 가상화 예산
    // 실제 접속 다이버(isNpc === false)는 멀리서도(맵 전체 어디서든) 닉네임 택이 선명하게 보이도록 무제한 표시!
    let remoteVisibleCount = 0;
    const maxRemoteLabels = 22;
    const maxRemoteDistSq = 34 * 34;

    for (let i = 0, len = this.labelItems.length; i < len; i++) {
      const item = this.labelItems[i];
      if (item.bubbleTimer > 0) {
        item.bubbleTimer -= dt;
        if (item.bubbleTimer <= 0) {
          item.bubble.style.display = 'none';
        }
      }

      if (item.isNpc && item.bubbleTimer <= 0) {
        hideLabelDOM(item, false);
        continue;
      }
      if (item.hiddenSpace || !item.targetGroup || !item.targetGroup.visible) {
        hideLabelDOM(item, true);
        continue;
      }
      if (this.isWardrobeOpen) {
        hideLabelDOM(item, false);
        continue;
      }

      const tPos = item.targetGroup.position;
      const isMe = item.isMe || item === this.playerLabel;

      if (!isMe) {
        // 해변·수면 위에서 다각도로 둘러볼 때 바닷속 깊은 곳 NPC 이름표가 모래사장 위로 겹쳐 보이지 않도록 처리
        // 단, 실제 접속 중인 다른 다이버(isNpc === false)의 이름표는 멀리서도, 물속·물위 어디서든 항상 표시!
        if (item.isNpc && this.waterState !== 'underwater' && tPos.y < -1.1 && (item.bubbleTimer <= 0 || tPos.y < -5.5)) {
          hideLabelDOM(item, false);
          continue;
        }
        const dx = tPos.x - refX;
        const dz = tPos.z - refZ;
        const distSq = dx * dx + dz * dz;
        const maxDistSq = item.isNpc ? maxRemoteDistSq : (600 * 600);
        if (distSq > maxDistSq && item.bubbleTimer <= 0) {
          hideLabelDOM(item, false);
          continue;
        }
        const cdx = tPos.x - camPos.x;
        const cdy = (tPos.y + 1.2) - camPos.y;
        const cdz = tPos.z - camPos.z;
        if (cdx * camDir.x + cdy * camDir.y + cdz * camDir.z <= 0.05) {
          hideLabelDOM(item, false);
          continue;
        }
        if (item.isNpc && remoteVisibleCount >= maxRemoteLabels && item.bubbleTimer <= 0) {
          hideLabelDOM(item, false);
          continue;
        }
      }

      // 배영·타올 눕기 등 어떤 자세에서도 캐릭터 머리 정수리(headGroup 로컬 +Y 꼭대기) 바로 위에 이름표가 위치하도록 계산!
      if (item.charRef && item.charRef.headGroup) {
        item.charRef.headGroup.updateWorldMatrix(true, false);
        proj.set(0, 0.46, 0);
        item.charRef.headGroup.localToWorld(proj);
        proj.y += 0.22;
      } else {
        proj.copy(tPos);
        proj.y += 1.66;
      }
      proj.project(this.camera);

      if (proj.z > 1 || proj.x < -1.15 || proj.x > 1.15 || proj.y < -1.15 || proj.y > 1.15) {
        hideLabelDOM(item, false);
        continue;
      }

      if (item.isNpc) remoteVisibleCount++;

      if (item._domHidden) {
        item.wrap.style.display = '';
        item._domHidden = false;
      }
      if (item._domOpacity !== '1') {
        item.wrap.style.opacity = '1';
        item._domOpacity = '1';
      }

      const x = (proj.x * 0.5 + 0.5) * viewW;
      const y = (-proj.y * 0.5 + 0.5) * viewH;
      const qx = Math.round(x * 2) * 0.5;
      const qy = Math.round(y * 2) * 0.5;
      if (qx !== item._qx || qy !== item._qy) {
        item._qx = qx;
        item._qy = qy;
        item.wrap.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }

    if (!this._sanctPropPopEl) {
      this._sanctPropPopEl = document.getElementById('sanctuary-prop-popover');
    }
    const propPop = this._sanctPropPopEl;
    if (propPop) {
      const sel = this.selectedSanctuaryProp;
      if (
        this.activeSpace === 'my_sanctuary' &&
        sel &&
        sel.mesh &&
        this.world &&
        this.world.placedSanctuaryDecors.includes(sel) &&
        !(this._sanctDragState && this._sanctDragState.isDragging)
      ) {
        proj.copy(sel.mesh.position);
        proj.y += (sel.labelHeight || 1.15);
        proj.project(this.camera);
        if (proj.z > 1) {
          propPop.style.opacity = '0';
        } else {
          const px = Math.max(96, Math.min(viewW - 96, (proj.x * 0.5 + 0.5) * viewW));
          const py = Math.max(70, Math.min(viewH - 185, (-proj.y * 0.5 + 0.5) * viewH));
          propPop.classList.remove('hidden');
          if (!this.isIdleBreathing) {
            propPop.style.opacity = '1';
          }
          propPop.style.transform = `translate3d(${px.toFixed(1)}px, ${(py - 8).toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      } else if (!propPop.classList.contains('hidden')) {
        propPop.classList.add('hidden');
      }
    }
  }

  _animate(now) {
    requestAnimationFrame(this._animate);
    if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
      this.lastTime = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const elapsed = now / 1000;

    if (this.propRewardCooldown > 0) this.propRewardCooldown -= dt;
    if (this.hintHideTimer > 0) {
      this.hintHideTimer -= dt;
      if (this.hintHideTimer <= 0) {
        const hintEl = this._controlHintEl || (this._controlHintEl = document.getElementById('control-hint'));
        if (hintEl) hintEl.classList.add('fade-out');
      }
    }
    this.kstSyncTimer += dt;
    if (this.kstSyncTimer >= 10.0) {
      this.kstSyncTimer = 0;
      this._syncKoreaTimeMood(false);
    }
    this._updateTodaySeaCard(dt, false);
    this._updatePendingFriendRequests(dt);
    this._updateWaterCrossingVeil(dt);
    this._updateIdleBreathMode(dt);
    this._updateMiracleSystem(dt);
    this._updateFocusTimer(dt);
    this._updatePlayerMovement(dt);
    this._updateSecretSpotDiscovery(dt);
    this._updateObserveMode(dt);
    this.controls.update(dt);
    const viewUnderwater = this._isViewUnderwater();
    this._updateNPCs(dt, elapsed);
    this._updateRemotePeers(dt);
    this.world.update(dt, viewUnderwater, this.playerPos, this.camera, this.isUnderwater);
    if (this.sound && typeof this.sound.setSunshowerAudio === 'function' && this.world && this.world.sunshowerState) {
      const sunInt = (this.activeSpace === 'public' || this.activeSpace === 'my_sanctuary')
        ? (this.world.sunshowerState.intensity || 0)
        : 0;
      this.sound.setSunshowerAudio(sunInt, this.waterState);
    }
    const oceanElapsed = (this.online && typeof this.online.getSyncedOceanSeconds === 'function')
      ? this.online.getSyncedOceanSeconds(dt)
      : elapsed;
    this.creaturesMgr.update(dt, oceanElapsed, {
      pos: this.playerPos,
      rotY: this.playerRotY,
      waterState: this.waterState,
      isUnderwater: this.waterState !== 'land',
      speed: Math.hypot(this.playerVelX, this.playerVelZ),
      camera: this.camera,
      swimTogetherCreature: (this.activeSpace === 'public' && this.swimTogetherSession)
        ? this.swimTogetherSession.creature
        : null,
      swimTogetherRemainSec: (this.activeSpace === 'public' && this.swimTogetherSession)
        ? this.swimTogetherSession.remainSec
        : 0
    });
    this._tickOnlinePose(dt);
    this._updateAtmosphere(dt);

    if (this.clickMarkerLife > 0) {
      this.clickMarkerLife -= dt * 1.4;
      if (this.clickMarkerLife <= 0) {
        this.clickMarkerLife = 0;
        this.clickMarker.material.opacity = 0;
        this.clickMarker.visible = false;
      } else {
        const s = 1 + (1 - this.clickMarkerLife) * 1.3;
        this.clickMarker.scale.set(s, s, 1);
        this.clickMarker.material.opacity = Math.max(0, this.clickMarkerLife * 0.75);
      }
    }

    if (this.sound && typeof this.sound.updateSpatialListener === 'function') {
      this.sound.updateSpatialListener(this.camera, this.playerPos);
    }
    this._updateLabels(dt);

    if (this.renderer.shadowMap && this.renderer.shadowMap.enabled) {
      this._shadowFrameTick = ((this._shadowFrameTick || 0) + 1) & 1023;
      const inShadowSpace = this.activeSpace === 'public' || this.activeSpace === 'my_sanctuary';
      if (!inShadowSpace) {
        if (!this._shadowClearedOutward) {
          this.renderer.shadowMap.needsUpdate = true;
          this._shadowClearedOutward = true;
        }
      } else if (!viewUnderwater) {
        this._shadowClearedOutward = false;
        const crowdHeavy = this.activeSpace === 'public' && this.npcs && this.npcs.length > 60;
        if (!crowdHeavy || (this._shadowFrameTick & 1) === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      } else {
        const px = this.playerPos ? this.playerPos.x : 0;
        const pz = this.playerPos ? this.playerPos.z : 0;
        if (px * px + pz * pz <= 24 * 24) {
          this._shadowClearedOutward = false;
          if ((this._shadowFrameTick & 3) === 0) {
            this.renderer.shadowMap.needsUpdate = true;
          }
        } else if (!this._shadowClearedOutward) {
          this.renderer.shadowMap.needsUpdate = true;
          this._shadowClearedOutward = true;
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
    if (this.isRecordingVideo && this._videoComposite) {
      this._videoOverlayTick = (this._videoOverlayTick || 0) + 1;
      if ((this._videoOverlayTick % 60) === 0) {
        this._videoOverlayInfo = this._buildVideoOverlayInfo();
      }
      this._drawVideoCompositeFrame();
    }
  }

  // =========================================================================
  // 실시간 멀티플레이 (Cloudflare Workers + Durable Objects WebSocket 연동)
  // =========================================================================
  _setupRealtimeMultiplayer() {
    if (!window.Game || typeof window.Game.OnlineClient !== 'function') return;
    if (!mulseomFeatureOn('realtimePresence') && !mulseomFeatureOn('positionSync')) return;

    // showNpcs 스위치가 꺼져 있을 때만 배경 NPC 숨김 (기본값: 켜짐)
    if (window.Game.FEATURES && window.Game.FEATURES.showNpcs === false) {
      this.npcs.forEach(n => {
        if (n.char && n.char.group) n.char.group.visible = false;
        if (n.label) n.label.hiddenSpace = true;
      });
    }

    this.online = new window.Game.OnlineClient({
      onStatusChange: info => {
        this.onlineStatus = info.status;
        if (typeof info.onlineCount === 'number') {
          this.liveOnlineCount = Math.max(1, info.onlineCount);
        }
        if (typeof info.todayCount === 'number') {
          this.todayVisitorCount = Math.max(this.liveOnlineCount, info.todayCount);
        }
        if (typeof this._renderLivePresenceCounts === 'function') {
          this._renderLivePresenceCounts();
        }
      },
      onResetPeers: () => {
        this._clearAllRemotePeers();
      },
      onWelcome: data => {
        this.liveOnlineCount = Math.max(1, Number(data.onlineCount) || 1);
        if (typeof data.todayCount === 'number') {
          this.todayVisitorCount = Math.max(this.liveOnlineCount, data.todayCount);
        }
        if (data.yourName && this.player && this.player.config && data.yourName !== this.player.config.name) {
          this.player.config.name = data.yourName;
          this._setCharacterLabelName(this.playerLabel, data.yourName);
          const nickInput = document.getElementById('nickname-input');
          if (nickInput && !this.isWardrobeOpen) nickInput.value = data.yourName;
          this._refreshAccountUI();
        }
        this._clearAllRemotePeers();
        if (mulseomFeatureOn('positionSync') && Array.isArray(data.peers)) {
          data.peers.forEach(p => this._spawnOrUpdateRemotePeer(p));
        }
        if (Array.isArray(data.shells)) {
          data.shells.forEach(sh => this._spawnRemoteBeachShell(sh, false));
        }
        if (typeof this._renderLivePresenceCounts === 'function') {
          this._renderLivePresenceCounts();
        }
        this._syncFriendsBadgesUI();
      },
      onNameAssigned: assignedName => {
        if (!assignedName || !this.player || !this.player.config) return;
        if (assignedName !== this.player.config.name) {
          this.player.config.name = assignedName;
          this._setCharacterLabelName(this.playerLabel, assignedName);
          const nickInput = document.getElementById('nickname-input');
          if (nickInput) nickInput.value = assignedName;
          this._refreshAccountUI();
          this.showToast('🫧', `같은 별명이 있어 '${assignedName}'(으)로 구분되었어요`, '꾸미기 창에서 언제든 원하는 별명으로 바꿀 수 있어요.');
        }
      },
      onPeerJoin: peer => {
        if (mulseomFeatureOn('positionSync')) {
          this._spawnOrUpdateRemotePeer(peer);
        }
        this._syncFriendsBadgesUI();
        if (this.activeAccountTab === 'friends') this._renderFriendsListUI();
      },
      onPeerLeave: peerId => {
        this._removeRemotePeer(peerId);
        this._syncFriendsBadgesUI();
        if (this.activeAccountTab === 'friends') this._renderFriendsListUI();
      },
      onPeerProfile: msg => {
        const peer = this.remotePeers.get(msg.id);
        if (!peer) return;
        const nextName = msg.name || peer.cfg.name;
        peer.cfg = Object.assign({}, peer.cfg, msg.cfg || {}, { name: nextName });
        if (msg.m !== undefined) peer.isMember = Boolean(msg.m);
        if (peer.char && typeof peer.char.applyConfig === 'function') {
          peer.char.applyConfig(peer.cfg);
        }
        this._syncRemotePeerBuddy(peer);
        if (this.selectedDiverNpc === peer) {
          this.openDiverCardPopover(peer);
        }
        this._syncFriendsBadgesUI();
        if (this.activeAccountTab === 'friends') this._renderFriendsListUI();
      },
      onPeerSpace: msg => {
        const peer = this.remotePeers.get(msg.id);
        if (!peer) return;
        peer.spaceId = msg.space || 'public';
        if (msg.pose) {
          this._applyRemotePeerPose(peer, msg.pose, true);
        }
        const showPeer = this.activeSpace !== 'my_sanctuary' && peer.spaceId === this.activeSpace;
        if (peer.char && peer.char.group) peer.char.group.visible = showPeer;
        if (peer.buddyObj && peer.buddyObj.root) peer.buddyObj.root.visible = showPeer;
        if (peer.label) peer.label.hiddenSpace = !showPeer;
        if (this.selectedDiverNpc === peer && !showPeer) {
          this.closeDiverCardPopover();
        }
        if (this.activeAccountTab === 'friends') this._renderFriendsListUI();
      },
      onPeerPose: msg => {
        const peer = this.remotePeers.get(msg.id);
        if (!peer) return;
        if (msg.s) peer.spaceId = msg.s;
        this._applyRemotePeerPose(peer, msg, false);
      },
      onPeerAct: msg => {
        this._handleRemotePeerAction(msg);
      },
      onPeerChat: msg => {
        if (!mulseomFeatureOn('realtimeChat')) return;
        this._handleRemotePeerChat(msg);
      },
      onFriendRequest: msg => {
        if (!msg || !msg.fromName || ALL_NPC_NAMES.has(msg.fromName)) return;
        // 방문자(비로그인)는 친구 요청을 받지 않음
        if (!this.isLoggedInAccount()) return;
        const fromName = msg.fromName;
        if (this.isFriendAccepted(fromName)) {
          if (this.online) this.online.sendFriendResponse(msg.fromId || '', fromName, true);
          return;
        }
        const existing = this._getPendingFriendRequest(fromName);
        if (existing && existing.direction === 'out') {
          // 서로 요청을 보낸 경우 즉시 친구로 연결
          this.acceptPendingFriendRequest(fromName, true);
          if (this.online) this.online.sendFriendResponse(msg.fromId || '', fromName, true);
          return;
        }
        if (!existing) {
          this.pendingFriendRequests.push({
            name: fromName,
            peerId: msg.fromId || '',
            direction: 'in',
            spaceId: msg.space || 'public',
            requestedAt: Date.now()
          });
          this._saveUserProfile();
        }
        if (this.sound) this.sound.playPop();
        this.showToast(
          '💌',
          `${fromName}님이 바다 친구 요청을 보냈어요!`,
          '상단 [프로필] › [내 바다 친구] 탭이나 캐릭터 카드를 눌러 수락해 보세요.'
        );
        if (this.selectedDiverNpc && this.selectedDiverNpc.cfg && this.selectedDiverNpc.cfg.name === fromName) {
          this.openDiverCardPopover(this.selectedDiverNpc);
        }
        this._renderPendingFriendRequestsUI();
        this._renderFriendsListUI();
        this._syncFriendsBadgesUI();
      },
      onFriendResponse: msg => {
        if (!msg || !msg.fromName || ALL_NPC_NAMES.has(msg.fromName)) return;
        const fromName = msg.fromName;
        if (msg.accepted) {
          this.acceptPendingFriendRequest(fromName, true);
        } else {
          this.pendingFriendRequests = (this.pendingFriendRequests || []).filter(r => r && r.name !== fromName);
          this._saveUserProfile();
          if (this.selectedDiverNpc && this.selectedDiverNpc.cfg && this.selectedDiverNpc.cfg.name === fromName) {
            this.openDiverCardPopover(this.selectedDiverNpc);
          }
          this._renderPendingFriendRequestsUI();
          this._renderFriendsListUI();
          this._syncFriendsBadgesUI();
        }
      },
      onNotice: msg => {
        if (msg && msg.shellRejectedId && this.world) {
          const target = (this.world.droppedShells || []).find(s => s && s.id === msg.shellRejectedId);
          if (target) this.world.pickupShellItem(target);
        }
        if (msg && msg.msg) {
          this.showToast('🫧', msg.msg, '');
        }
      },
      onShellDrop: sh => {
        this._spawnRemoteBeachShell(sh, true);
      },
      onShellPickup: shellId => {
        if (!this.world || !shellId) return;
        const target = (this.world.droppedShells || []).find(s => s && s.id === shellId);
        if (!target) return;
        if (this.pendingPickupShell === target) {
          this.closeShellPickupConfirmModal(false);
        }
        if (this.currentReadingShell === target) {
          this.closeShellReadModal();
        }
        this.world.pickupShellItem(target);
      },
      onShellHide: shellId => {
        if (!this.world || !shellId) return;
        const target = (this.world.droppedShells || []).find(s => s && s.id === shellId);
        if (!target) return;
        if (this.currentReadingShell === target) {
          this.closeShellReadModal();
        }
        this.world.pickupShellItem(target);
      }
    });

    const myBuddyId = (this.creaturesMgr && this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId) || '';
    if (this.player && this.player.config) {
      this.player.config.buddySpeciesId = myBuddyId;
    }
    this.online.connect({
      active: !this.isFirstStart,
      name: this.player ? this.player.config.name : '윤슬다이버',
      cfg: this.player ? this.player.config : { buddySpeciesId: myBuddyId },
      space: this.activeSpace || 'public',
      pose: this._buildMyNetPose()
    });
  }

  _spawnRemoteBeachShell(sh, playFx = false) {
    if (!this.world || !sh || !sh.id) return;
    if (sh.hidden) return;
    if (this._getHiddenShellIds().has(String(sh.id))) return;
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
    const nowMs = Date.now();
    const createdAt = Number(sh.createdAt) || nowMs;
    const expiresAt = Number(sh.expiresAt) || (createdAt + ttlMs);
    if (nowMs >= expiresAt) return;

    const exists = (this.world.droppedShells || []).some(s => s && s.id === sh.id);
    if (exists) return;

    const item = this.world.dropBeachShell(
      Number(sh.x) || 0,
      Number(sh.z) || 0,
      Number(sh.kindIndex) || 0,
      true,
      Number.isFinite(Number(sh.rotY)) ? Number(sh.rotY) : 0,
      {
        id: String(sh.id),
        message: sh.message ? String(sh.message) : '',
        author: sh.author ? String(sh.author) : '',
        isRead: Boolean(sh.isRead),
        createdAt,
        expiresAt,
        isRemote: true,
        isNatural: true
      }
    );
    if (item && playFx) {
      item.popTimer = 0.28;
      if (item.mesh) item.mesh.scale.setScalar(0.25);
      if (this.activeSpace === 'public' && !this.isWardrobeOpen && this.sound) {
        const fxPos = item.mesh ? item.mesh.position : this.playerPos;
        if (item.message) {
          this.sound.playTreasureChime(fxPos);
          if (this.creaturesMgr) this.creaturesMgr.spawnHeartBubbles(fxPos, 5, true);
        } else {
          this.sound.playShellDrop(false, fxPos);
        }
      }
    }
  }

  _buildMyNetPose() {
    const pos = this.playerPos || { x: 0, y: 0.3, z: 12 };
    const speed = Math.hypot(this.playerVelX || 0, this.playerVelZ || 0);
    const inWater = this.waterState !== 'land';
    const isSwimTogether = Boolean(this.activeSpace === 'public' && inWater && this.swimTogetherSession && this.swimTogetherSession.creature);
    let activeSwimCreature = null;
    let swimMode = 0; // 2: 함께유영, 1: 따라유영·교감
    if (this.activeSpace === 'public' && inWater) {
      if (isSwimTogether && !this.swimTogetherSession.creature.isStaticCoral) {
        activeSwimCreature = this.swimTogetherSession.creature;
        swimMode = 2;
      } else if (this.followingCreature && !this.followingCreature.isStaticCoral) {
        activeSwimCreature = this.followingCreature;
        swimMode = 1;
      } else if (this.approachingCreature && !this.approachingCreature.isStaticCoral) {
        activeSwimCreature = this.approachingCreature;
        swimMode = 1;
      } else if (
        this.observingCreature &&
        !this.observingCreature.isStaticCoral &&
        this.observingCreature.root &&
        this.playerPos &&
        this.playerPos.distanceTo(this.observingCreature.root.position) <= this._getCreatureReachDist(this.observingCreature) + 4.5
      ) {
        activeSwimCreature = this.observingCreature;
        swimMode = 1;
      }
    }
    const isMoving = !this.isWardrobeOpen && !this.isPlayerResting && !this.isLyingOnTowel && (isSwimTogether || Boolean(this.followingCreature && inWater) || speed > 0.14);
    const isOtter = Boolean(
      this.focusTimer &&
      this.focusTimer.active &&
      this.focusTimer.poseActive !== false &&
      inWater &&
      speed <= 0.18
    );
    const swimStyle = (SWIM_STYLES[this.swimStyleIndex] && SWIM_STYLES[this.swimStyleIndex].id) || 'breaststroke';
    // 함께 유영·동행 중인 바다 생물 종류와 실시간 물고기 3D 좌표를 함께 보내, 다른 사람 화면에서도 똑같이 나란히 헤엄치게 함
    const swimPartner = activeSwimCreature && activeSwimCreature.spec && activeSwimCreature.root
      ? String(activeSwimCreature.spec.id || '')
      : '';
    const fPos = swimPartner && activeSwimCreature.root ? activeSwimCreature.root.position : null;
    const fRotY = swimPartner && activeSwimCreature.root ? (activeSwimCreature.root.rotation.y || 0) : 0;
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      r: this.playerRotY || 0,
      mv: isMoving ? 1 : 0,
      uw: inWater ? 1 : 0,
      sf: this.waterState === 'surface' ? 1 : 0,
      rs: Boolean(this.isPlayerResting && !this.restingAtSanctuary) ? 1 : 0,
      tw: Boolean(this.isLyingOnTowel) ? 1 : 0,
      ot: isOtter ? 1 : 0,
      sp: isMoving ? Math.min(1.0, Math.max(0.25, speed / 4.8)) : 0,
      st: swimStyle,
      sw: swimPartner,
      sm: swimPartner ? swimMode : 0,
      fx: fPos ? fPos.x : 0,
      fy: fPos ? fPos.y : 0,
      fz: fPos ? fPos.z : 0,
      fr: fRotY
    };
  }

  _flushOnlinePoseNow() {
    if (!this.online || typeof this.online.flushPoseNow !== 'function' || !mulseomFeatureOn('positionSync')) return;
    const curSpace = this.activeSpace || 'public';
    if (curSpace === 'my_sanctuary') return;
    this.online.flushPoseNow(curSpace, this._buildMyNetPose());
  }

  // 쓰다듬기·선물 같은 순간 행동을 같은 공간의 다른 다이버에게 실시간 공유
  _broadcastCreatureAction(kind, creature) {
    if (!this.online || typeof this.online.sendAction !== 'function') return;
    if (this.activeSpace === 'my_sanctuary') return;
    const speciesId = creature && creature.spec ? String(creature.spec.id || '') : '';
    if (!speciesId) return;
    this.online.sendAction(kind, speciesId, this.activeSpace || 'public');
  }

  _handleRemotePeerAction(msg) {
    if (!msg || !msg.id) return;
    const peer = this.remotePeers.get(msg.id);
    if (!peer || !peer.char || !peer.char.group) return;
    if (this.activeSpace === 'my_sanctuary' || peer.spaceId !== this.activeSpace) return;
    const kind = msg.a === 'gift' ? 'gift' : 'pet';
    // 쓰다듬기·선물 장면: 그 생물이 잠시 다이버 앞에 나타나 다이버를 바라보며 하트를 띄움
    this._setRemotePeerInteractFish(peer, msg.f, 'face', kind === 'gift' ? 3.6 : 2.8);
    if (typeof peer.char.triggerHappy === 'function') peer.char.triggerHappy(1.6);
    if (!this.creaturesMgr) return;
    const THREE = window.THREE;
    const pos = peer.char.group.position;
    const rotY = peer.char.group.rotation.y;
    const frontPos = new THREE.Vector3(pos.x + Math.sin(rotY) * 1.1, pos.y + 0.5, pos.z + Math.cos(rotY) * 1.1);
    if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
      this.creaturesMgr.spawnEmoteVFX('heart', frontPos, rotY, true);
    }
    if (kind === 'gift') {
      this.creaturesMgr.spawnBubbleRing(frontPos, true);
      this.creaturesMgr.spawnHeartBubbles(frontPos, 12, true);
    } else {
      this.creaturesMgr.spawnHeartBubbles(frontPos, 8, true);
    }
  }

  // 다른 다이버 곁에 보여줄 '함께 하는 생물'(함께 유영 파트너 / 쓰다듬기·선물 대상)
  _setRemotePeerInteractFish(peer, speciesId, mode, durSec = 0) {
    if (!peer || !this.creaturesMgr) return;
    const sid = typeof speciesId === 'string' ? speciesId : '';
    const cur = peer.interactFish;
    if (!sid) {
      if (cur && cur.obj) this.creaturesMgr.disposeRemotePeerBuddy(cur.obj);
      peer.interactFish = null;
      this._syncRemotePeerLabelText(peer);
      return;
    }
    const until = durSec > 0 ? performance.now() * 0.001 + durSec : 0;
    if (cur && cur.obj && cur.obj.speciesId === sid) {
      // 함께 유영 중일 때 들어온 쓰다듬기는 유영 모드를 유지
      if (!(cur.mode === 'swim' && mode === 'face')) {
        cur.mode = mode;
        cur.until = until;
      }
      this._syncRemotePeerLabelText(peer);
      return;
    }
    if (cur && cur.obj) {
      if (cur.mode === 'swim' && mode === 'face') return;
      this.creaturesMgr.disposeRemotePeerBuddy(cur.obj);
    }
    const st = peer.animState || {};
    const hasExactFishPos = mode === 'swim' && Number.isFinite(st.fx) && Number.isFinite(st.fy) && Number.isFinite(st.fz) && (st.fx !== 0 || st.fz !== 0);
    const charPos = (peer.char && peer.char.group) ? peer.char.group.position : peer.targetPos;
    const initFx = hasExactFishPos && charPos && peer.targetPos ? (charPos.x + (st.fx - peer.targetPos.x)) : st.fx;
    const initFy = hasExactFishPos && charPos && peer.targetPos ? (charPos.y + (st.fy - peer.targetPos.y)) : st.fy;
    const initFz = hasExactFishPos && charPos && peer.targetPos ? (charPos.z + (st.fz - peer.targetPos.z)) : st.fz;
    const spawnPos = hasExactFishPos
      ? { x: initFx, y: initFy, z: initFz }
      : charPos;
    const obj = typeof this.creaturesMgr.createRemotePeerBuddy === 'function'
      ? this.creaturesMgr.createRemotePeerBuddy(sid, spawnPos)
      : null;
    if (obj && obj.root && hasExactFishPos) {
      obj.root.position.set(initFx, initFy, initFz);
      obj.root.rotation.y = Number(st.fr) || 0;
    }
    peer.interactFish = obj ? { obj, mode, until } : null;
    if (obj && mode === 'swim') {
      this.creaturesMgr.spawnBubbleRing(obj.root.position, true);
    }
    this._syncRemotePeerLabelText(peer);
  }

  _syncRemotePeerLabelText(peer) {
    if (!peer || !peer.label) return;
    const baseName = (peer.cfg && peer.cfg.name) || '윤슬다이버';
    const swId = (peer.animState && peer.animState.sw) || '';
    if (swId) {
      const swSpec = (window.Game.FISH_CATALOG || []).find(f => f && f.id === swId);
      if (swSpec) {
        this._setCharacterLabelName(peer.label, `${baseName} · 🏊 ${swSpec.name}와 유영 중`);
        return;
      }
    }
    const buddyId = (peer.cfg && typeof peer.cfg.buddySpeciesId === 'string') ? peer.cfg.buddySpeciesId : '';
    const buddySpec = buddyId
      ? (window.Game.FISH_CATALOG || []).find(f => f && f.id === buddyId && !f.isStaticCoral)
      : null;
    const labelText = buddySpec ? `${baseName} ${buddySpec.icon}` : baseName;
    this._setCharacterLabelName(peer.label, labelText);
  }

  _syncMyOnlineProfile() {
    if (!this.online || !this.player) return;
    const myBuddyId = (this.creaturesMgr && this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId) || '';
    this.player.config.buddySpeciesId = myBuddyId;
    this.online.updateProfile({
      active: !this.isFirstStart,
      name: this.player.config.name,
      cfg: this.player.config,
      space: this.activeSpace || 'public',
      pose: this._buildMyNetPose()
    });
  }

  _syncRemotePeerBuddy(peer) {
    if (!peer) return;
    const buddyId = (peer.cfg && typeof peer.cfg.buddySpeciesId === 'string')
      ? peer.cfg.buddySpeciesId
      : '';
    const buddySpec = buddyId
      ? (window.Game.FISH_CATALOG || []).find(f => f && f.id === buddyId && !f.isStaticCoral)
      : null;
    this._syncRemotePeerLabelText(peer);

    const prevBuddyId = (peer.buddyObj && peer.buddyObj.speciesId) || '';
    if (prevBuddyId === (buddySpec ? buddySpec.id : '')) {
      return;
    }
    if (peer.buddyObj && this.creaturesMgr && typeof this.creaturesMgr.disposeRemotePeerBuddy === 'function') {
      this.creaturesMgr.disposeRemotePeerBuddy(peer.buddyObj);
      peer.buddyObj = null;
    }
    if (buddySpec && this.creaturesMgr && typeof this.creaturesMgr.createRemotePeerBuddy === 'function') {
      const peerPos = (peer.char && peer.char.group) ? peer.char.group.position : peer.targetPos;
      peer.buddyObj = this.creaturesMgr.createRemotePeerBuddy(buddySpec.id, peerPos);
      if (peer.buddyObj && peer.buddyObj.root) {
        const showPeer = this.activeSpace !== 'my_sanctuary' && peer.spaceId === this.activeSpace;
        peer.buddyObj.root.visible = showPeer;
      }
    }
  }

  _tickOnlinePose(dt) {
    if (!this.online || !mulseomFeatureOn('positionSync')) return;
    const curSpace = this.activeSpace || 'public';
    let sameSpacePeerCount = 0;
    if (this.remotePeers && curSpace !== 'my_sanctuary') {
      this.remotePeers.forEach(peer => {
        if (peer && peer.spaceId === curSpace) sameSpacePeerCount += 1;
      });
    }
    this.online.tickPose(dt, curSpace, this._buildMyNetPose(), sameSpacePeerCount);
  }

  _getActiveSpaceRemotePeers() {
    const list = [];
    if (!this.remotePeers || this.activeSpace === 'my_sanctuary') return list;
    this.remotePeers.forEach(peer => {
      if (peer && peer.spaceId === this.activeSpace && peer.char && peer.char.group && peer.char.group.visible) {
        list.push(peer);
      }
    });
    return list;
  }

  _spawnOrUpdateRemotePeer(peerData) {
    if (!peerData || !peerData.id) return;
    const THREE = window.THREE;
    const existing = this.remotePeers.get(peerData.id);
    if (existing) {
      const nextName = peerData.name || existing.cfg.name;
      existing.spaceId = peerData.space || existing.spaceId || 'public';
      if (peerData.m !== undefined) existing.isMember = Boolean(peerData.m);
      existing.cfg = Object.assign({}, existing.cfg, peerData.cfg || {}, { name: nextName });
      if (existing.char && typeof existing.char.applyConfig === 'function') {
        existing.char.applyConfig(existing.cfg);
      }
      this._syncRemotePeerBuddy(existing);
      if (peerData.pose) this._applyRemotePeerPose(existing, peerData.pose, true);
      const showPeer = this.activeSpace !== 'my_sanctuary' && existing.spaceId === this.activeSpace;
      if (existing.char && existing.char.group) existing.char.group.visible = showPeer;
      if (existing.buddyObj && existing.buddyObj.root) existing.buddyObj.root.visible = showPeer;
      if (existing.label) existing.label.hiddenSpace = !showPeer;
      return;
    }

    const cfg = Object.assign(
      {
        name: peerData.name || '윤슬다이버',
        hairStyle: 'bob',
        hairColor: 'brown',
        eyeStyle: 'jewel',
        skin: 'milk',
        outfit: 'marine',
        headgear: 'none',
        floatie: 'duck',
        buddySpeciesId: ''
      },
      peerData.cfg || {}
    );
    cfg.name = peerData.name || cfg.name || '윤슬다이버';

    const char = new window.Game.CuteCharacter(cfg);
    const p = peerData.pose || { x: 0, y: 0.3, z: 12, r: 0 };
    char.group.position.set(Number(p.x) || 0, Number(p.y) || 0.3, Number(p.z) || 12);
    char.group.rotation.y = Number(p.r) || 0;

    const spaceId = peerData.space || 'public';
    const showPeer = this.activeSpace !== 'my_sanctuary' && spaceId === this.activeSpace;
    char.group.visible = showPeer;
    this.scene.add(char.group);

    const label = this._createCharacterLabel(cfg.name, false, char.group, char, 'remote');
    label.hiddenSpace = !showPeer;

    const hit = new THREE.Mesh(this._sharedAvatarHitGeo, this._sharedAvatarHitMat);
    hit.position.y = 0.9;
    char.group.add(hit);

    const peerObj = {
      id: peerData.id,
      isRemotePlayer: true,
      isMember: Boolean(peerData.m),
      spaceId,
      cfg,
      char,
      label,
      hitMesh: hit,
      buddyObj: null,
      targetPos: new THREE.Vector3(Number(p.x) || 0, Number(p.y) || 0.3, Number(p.z) || 12),
      targetRotY: Number(p.r) || 0,
      animState: {
        mv: p.mv ? 1 : 0,
        uw: p.uw ? 1 : 0,
        sf: p.sf ? 1 : 0,
        rs: p.rs ? 1 : 0,
        tw: p.tw ? 1 : 0,
        ot: p.ot ? 1 : 0,
        sp: Number(p.sp) || 0,
        st: p.st || 'breaststroke',
        sw: typeof p.sw === 'string' ? p.sw : '',
        sm: Number(p.sm) || 0,
        fx: Number.isFinite(Number(p.fx)) ? Number(p.fx) : 0,
        fy: Number.isFinite(Number(p.fy)) ? Number(p.fy) : -1.5,
        fz: Number.isFinite(Number(p.fz)) ? Number(p.fz) : 0,
        fr: Number.isFinite(Number(p.fr)) ? Number(p.fr) : 0
      }
    };
    hit.userData.npc = peerObj;
    this._syncRemotePeerBuddy(peerObj);
    this.remotePeers.set(peerData.id, peerObj);
    this._syncRemotePeerSwimPartner(peerObj);
  }

  _applyRemotePeerPose(peer, p, snap = false) {
    if (!peer || !p) return;
    peer.timeSincePose = 0;
    const nx = Number(p.x);
    const ny = Number(p.y);
    const nz = Number(p.z);
    if (Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz)) {
      peer.targetPos.set(nx, ny, nz);
      if (snap && peer.char && peer.char.group) {
        peer.char.group.position.set(nx, ny, nz);
      }
    }
    if (Number.isFinite(Number(p.r))) {
      peer.targetRotY = Number(p.r);
      if (snap && peer.char && peer.char.group) {
        peer.char.group.rotation.y = peer.targetRotY;
      }
    }
    const sw = typeof p.sw === 'string' ? p.sw : '';
    peer.animState = {
      mv: p.mv ? 1 : 0,
      uw: p.uw ? 1 : 0,
      sf: p.sf ? 1 : 0,
      rs: p.rs ? 1 : 0,
      tw: p.tw ? 1 : 0,
      ot: p.ot ? 1 : 0,
      sp: Number(p.sp) || 0,
      st: p.st || (peer.animState && peer.animState.st) || 'breaststroke',
      sw,
      sm: sw ? (Number(p.sm) === 2 ? 2 : 1) : 0,
      fx: sw && Number.isFinite(Number(p.fx)) ? Number(p.fx) : 0,
      fy: sw && Number.isFinite(Number(p.fy)) ? Number(p.fy) : -1.5,
      fz: sw && Number.isFinite(Number(p.fz)) ? Number(p.fz) : 0,
      fr: sw && Number.isFinite(Number(p.fr)) ? Number(p.fr) : 0
    };
    this._syncRemotePeerSwimPartner(peer);
  }

  _syncRemotePeerSwimPartner(peer) {
    if (!peer || !peer.animState) return;
    const sw = peer.animState.sw || '';
    const cur = peer.interactFish;
    if (sw) {
      this._setRemotePeerInteractFish(peer, sw, 'swim', 0);
    } else if (cur && cur.mode === 'swim') {
      this._setRemotePeerInteractFish(peer, '', 'swim', 0);
    }
    this._syncRemotePeerLabelText(peer);
  }

  _removeRemotePeer(peerId) {
    const peer = this.remotePeers.get(peerId);
    if (!peer) return;
    if (this.selectedDiverNpc === peer) {
      this.closeDiverCardPopover();
    }
    if (peer.buddyObj && this.creaturesMgr && typeof this.creaturesMgr.disposeRemotePeerBuddy === 'function') {
      this.creaturesMgr.disposeRemotePeerBuddy(peer.buddyObj);
      peer.buddyObj = null;
    }
    if (peer.interactFish && peer.interactFish.obj && this.creaturesMgr) {
      this.creaturesMgr.disposeRemotePeerBuddy(peer.interactFish.obj);
      peer.interactFish = null;
    }
    if (peer.towelGroup && this.world && typeof this.world.disposeRemoteBeachTowel === 'function') {
      this.world.disposeRemoteBeachTowel(peer.towelGroup);
      peer.towelGroup = null;
    }
    if (peer.char && peer.char.group) {
      this.scene.remove(peer.char.group);
    }
    if (peer.label && peer.label.wrap && peer.label.wrap.parentNode) {
      peer.label.wrap.parentNode.removeChild(peer.label.wrap);
    }
    this.labelItems = this.labelItems.filter(it => it !== peer.label);
    this.remotePeers.delete(peerId);
  }

  _clearAllRemotePeers() {
    if (!this.remotePeers || this.remotePeers.size === 0) return;
    const ids = Array.from(this.remotePeers.keys());
    for (let i = 0; i < ids.length; i++) {
      this._removeRemotePeer(ids[i]);
    }
  }

  _handleRemotePeerChat(msg) {
    const peer = this.remotePeers.get(msg.id);
    if (!peer || !peer.char) return;
    if (this.activeSpace === 'my_sanctuary' || peer.spaceId !== this.activeSpace) return;

    const THREE = window.THREE;
    const emoteType = msg.emote || 'wave';
    const durMap = { wave: 2.0, heart: 2.2, cheer: 2.0, dance: 2.4 };
    const isPeerOnTowel = Boolean(peer.animState && peer.animState.tw);
    if (msg.isEmote || !isPeerOnTowel) {
      peer.char.triggerEmote(emoteType, durMap[emoteType] || 2.0);
    } else if (typeof peer.char.triggerHappy === 'function') {
      peer.char.triggerHappy(1.5);
    }
    if (msg.text) {
      this.showSpeechBubble(peer.label, msg.text, 4.2);
    }

    if (!msg.isEmote || !this.creaturesMgr) return;
    const pos = peer.char.group.position;
    const rotY = peer.char.group.rotation.y;
    const frontPos = new THREE.Vector3(
      pos.x + Math.sin(rotY) * 1.05,
      pos.y + 0.42,
      pos.z + Math.cos(rotY) * 1.05
    );
    if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
      this.creaturesMgr.spawnEmoteVFX(emoteType, pos, rotY, false);
    }
    if (emoteType === 'heart') {
      this.creaturesMgr.spawnHeartBubbles(frontPos, 8, true);
    } else if (emoteType === 'cheer') {
      this.creaturesMgr.spawnBubbleRing(pos, false);
    } else {
      this.creaturesMgr.spawnBubbleRing(frontPos, false);
    }
  }

  _updateRemotePeers(dt) {
    if (!this.remotePeers || this.remotePeers.size === 0) return;
    const inSanctuary = this.activeSpace === 'my_sanctuary';
    const refX = this.playerPos ? this.playerPos.x : 0;
    const refZ = this.playerPos ? this.playerPos.z : 0;

    this.remotePeers.forEach(peer => {
      if (!peer.char || !peer.char.group) return;
      const showPeer = !inSanctuary && peer.spaceId === this.activeSpace;
      if (!showPeer) {
        if (peer.char.group.visible) peer.char.group.visible = false;
        if (peer.buddyObj && peer.buddyObj.root && peer.buddyObj.root.visible) {
          peer.buddyObj.root.visible = false;
        }
        if (peer.towelGroup) peer.towelGroup.visible = false;
        if (peer.interactFish && peer.interactFish.obj && peer.interactFish.obj.root) {
          peer.interactFish.obj.root.visible = false;
        }
        if (peer.label) peer.label.hiddenSpace = true;
        return;
      }
      if (!peer.char.group.visible) peer.char.group.visible = true;
      if (peer.label) peer.label.hiddenSpace = false;

      const grp = peer.char.group;
      const pos = grp.position;
      const st = peer.animState || {};
      peer.timeSincePose = (peer.timeSincePose || 0) + dt;
      if (st.mv && peer.timeSincePose < 0.72) {
        const predSpeed = Math.max(1.2, (Number(st.sp) || 0.65) * 4.4) * 0.55;
        peer.targetPos.x += Math.sin(peer.targetRotY) * predSpeed * dt;
        peer.targetPos.z += Math.cos(peer.targetRotY) * predSpeed * dt;
        if (st.sw && (st.fx !== 0 || st.fz !== 0)) {
          st.fx += Math.sin(st.fr || peer.targetRotY) * predSpeed * dt;
          st.fz += Math.cos(st.fr || peer.targetRotY) * predSpeed * dt;
        }
      }
      const dx = peer.targetPos.x - pos.x;
      const dy = peer.targetPos.y - pos.y;
      const dz = peer.targetPos.z - pos.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist > 18) {
        pos.copy(peer.targetPos);
      } else if (dist > 0.001) {
        const alpha = Math.min(1, dt * 8.2);
        pos.x += dx * alpha;
        pos.y += dy * alpha;
        pos.z += dz * alpha;
      }

      let rDiff = peer.targetRotY - grp.rotation.y;
      while (rDiff > Math.PI) rDiff -= Math.PI * 2;
      while (rDiff < -Math.PI) rDiff += Math.PI * 2;
      grp.rotation.y += rDiff * Math.min(1, dt * 10.5);

      const pdx = pos.x - refX;
      const pdz = pos.z - refZ;
      const distSq = pdx * pdx + pdz * pdz;
      const lodTier = distSq > 46 * 46 ? 2 : distSq > 20 * 20 ? 1 : 0;
      if (typeof peer.char.setCrowdLOD === 'function') {
        peer.char.setCrowdLOD(lodTier, lodTier === 0);
      }

      if (peer.buddyObj && this.creaturesMgr && typeof this.creaturesMgr.updateRemotePeerBuddy === 'function') {
        // 단짝과 현재 유영 파트너가 같은 종이면 유영 파트너 하나만 깔끔하게 표시
        const sameAsInteract = Boolean(
          peer.interactFish &&
          peer.interactFish.obj &&
          peer.buddyObj.speciesId === peer.interactFish.obj.speciesId
        );
        this.creaturesMgr.updateRemotePeerBuddy(
          peer.buddyObj,
          pos,
          grp.rotation.y,
          st,
          dt,
          performance.now() * 0.001,
          !sameAsInteract && distSq < 360 * 360
        );
      }

      // 함께 유영 파트너 / 쓰다듬기·선물 대상 생물을 다른 다이버 곁에 실시간 표시
      const iFish = peer.interactFish;
      if (iFish && iFish.obj && this.creaturesMgr) {
        const nowSec = performance.now() * 0.001;
        if (iFish.mode === 'face' && iFish.until > 0 && nowSec > iFish.until) {
          this._setRemotePeerInteractFish(peer, '', 'face', 0);
        } else {
          const hasExactFishPos = iFish.mode === 'swim' && Number.isFinite(st.fx) && Number.isFinite(st.fy) && Number.isFinite(st.fz) && (st.fx !== 0 || st.fz !== 0);
          // 상대방 다이버의 보간된 현재 위치(pos)에 물고기의 상대 오프셋을 더해, 다이버 옆에 100% 빈틈없이 밀착 동기화!
          const syncedFx = hasExactFishPos ? (pos.x + (st.fx - peer.targetPos.x)) : st.fx;
          const syncedFy = hasExactFishPos ? (pos.y + (st.fy - peer.targetPos.y)) : st.fy;
          const syncedFz = hasExactFishPos ? (pos.z + (st.fz - peer.targetPos.z)) : st.fz;
          this.creaturesMgr.updateRemotePeerBuddy(
            iFish.obj,
            pos,
            grp.rotation.y,
            st,
            dt,
            nowSec,
            distSq < 360 * 360,
            iFish.mode === 'face'
              ? { face: true }
              : {
                  sideSign: peer.buddyObj ? -1 : 1,
                  exactFishPos: hasExactFishPos,
                  fx: syncedFx,
                  fy: syncedFy,
                  fz: syncedFz,
                  fr: st.fr,
                  swimTogetherHearts: st.sm === 2
                }
          );
        }
      }

      if (Boolean(st.tw) && this.activeSpace === 'public' && this.world && typeof this.world.createRemoteBeachTowel === 'function') {
        const sandY = Math.max(0.08, this.world.getGroundHeight(pos.x, pos.z));
        pos.y = sandY;
        peer.targetPos.y = sandY;
        if (!peer.towelGroup) {
          peer.towelGroup = this.world.createRemoteBeachTowel();
        }
        if (peer.towelGroup) {
          this.world.updateRemoteBeachTowel(peer.towelGroup, pos.x, pos.z, grp.rotation.y, true);
        }
      } else if (peer.towelGroup) {
        peer.towelGroup.visible = false;
      }

      if (typeof peer.char.setResting === 'function') peer.char.setResting(Boolean(st.rs));
      if (typeof peer.char.setTowelLying === 'function') peer.char.setTowelLying(Boolean(st.tw));
      if (typeof peer.char.setOtterFloat === 'function') peer.char.setOtterFloat(Boolean(st.ot));

      const stillInterpolating = Math.hypot(dx, dz) > 0.08;
      peer.char.update(dt, {
        isMoving: Boolean(st.mv) || stillInterpolating,
        isUnderwater: Boolean(st.uw),
        isSurface: Boolean(st.sf),
        isResting: Boolean(st.rs),
        isTowelLying: Boolean(st.tw),
        isOtterFloating: Boolean(st.ot),
        speedRatio: st.mv ? Math.max(0.35, st.sp || 0.75) : (stillInterpolating ? 0.55 : 0),
        swimStyle: st.st || 'breaststroke'
      });
    });
  }
}

window.Game.init = function () {
  window.oceanApp = new OceanMetaverseApp();
};
