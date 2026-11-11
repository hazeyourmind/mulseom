window.Game = window.Game || {};

// 관리자 테스트 모드 스위치:
// - true  (테스트 모드)   : 상단 '바다의 기적' 버튼을 클릭할 때마다 이벤트를 즉시 전환하며 테스트 가능!
// - false (정식 배포 모드): 플레이어가 임의로 이벤트를 바꿀 수 없으며, 30분에 1번씩(매시 00분·30분) 다른 기적이 자동 발생!
// ※ 실제 값은 js/config.js 가 접속 주소로 자동 결정합니다(개발계 true / 운영계 false). 아래는 config.js가 없을 때의 안전한 기본값.
if (typeof window.Game.ADMIN_TEST_MODE !== 'boolean') {
  window.Game.ADMIN_TEST_MODE = false;
}
const IS_DEV = Boolean(
  (window.Game && (window.Game.ENV === 'development' || window.Game.ADMIN_TEST_MODE)) ||
  (typeof window !== 'undefined' && window.location && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    /^dev\.[a-z0-9-]+\.pages\.dev$/i.test(window.location.hostname || '')
  ))
);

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
    cost: { seaglass: 0, pearl: 2, starsand: 2 }
  },
  {
    id: 'bunny',
    slot: 'outfit',
    label: '🐰 토끼 딸기우유복',
    desc: '상큼한 당근 자수와 복슬복슬 하얀 토끼 꼬리 방울이 달린 딸기우유 프릴 수영복',
    cost: { seaglass: 0, pearl: 3, starsand: 2 }
  },
  {
    id: 'sealsuit',
    slot: 'outfit',
    label: '🦭 하프물범 잠수복',
    desc: '보송보송 하얀 아기물범 슈트에 하늘색 물방울 스카프와 물범 꼬리가 달린 잠수복',
    cost: { seaglass: 0, pearl: 3, starsand: 3 }
  },
  {
    id: 'starmermaid',
    slot: 'outfit',
    label: '🧜‍♀️ 별빛 인어공주복',
    desc: '에메랄드·코랄 인어 비늘과 진주 조개 장식, 반투명 지느러미 스커트가 빛나는 인어 옷',
    cost: { seaglass: 0, pearl: 5, starsand: 5 }
  },
  {
    id: 'pearlresort',
    slot: 'outfit',
    label: '🦪 자개 마린정장',
    desc: '진주 단추와 자개빛 벨트가 반짝이는 단정한 리조트 정장',
    cost: { seaglass: 0, pearl: 4, starsand: 3 }
  },
  {
    id: 'auroradress',
    slot: 'outfit',
    label: '✨ 오로라 물결옷',
    desc: '바닷속에서 오로라빛 물결무늬가 영롱하게 빛나는 옷',
    cost: { seaglass: 0, pearl: 5, starsand: 4 }
  },
  {
    id: 'froghat',
    slot: 'headgear',
    label: '🐸 왕눈이 개구리모자',
    desc: '머리 위에 초롱초롱 큰 개구리 두 눈과 발그레한 볼터치가 달린 귀여운 청개구리 모자',
    cost: { seaglass: 0, pearl: 2, starsand: 1 }
  },
  {
    id: 'bunnyears',
    slot: 'headgear',
    label: '🐰 쫑긋 토끼귀 밴드',
    desc: '머리 위에서 귀엽게 쫑긋 솟은 하얀·핑크 토끼 귀 헤어밴드',
    cost: { seaglass: 0, pearl: 3, starsand: 2 }
  },
  {
    id: 'halo',
    slot: 'headgear',
    label: '💫 바다천사 별빛링',
    desc: '머리 위에서 황금빛과 별모래 보석이 은은하게 빛나는 천사 고리',
    cost: { seaglass: 0, pearl: 4, starsand: 4 }
  },
  {
    id: 'frogfins',
    slot: 'floatie',
    label: '🐾 개구리 물갈퀴팩',
    desc: '등에 메는 왕눈이 개구리 미니 배낭과 양발 초록 물갈퀴 오리발 세트',
    cost: { seaglass: 0, pearl: 3, starsand: 2 }
  },
  {
    id: 'axolotl',
    slot: 'floatie',
    label: '🦎 우파루파 튜브',
    desc: '양옆에 분홍 아가미 뿔 3쌍이 달리고 해맑게 웃는 파스텔 우파루파 튜브',
    cost: { seaglass: 0, pearl: 3, starsand: 3 }
  },
  {
    id: 'clamfloat',
    slot: 'floatie',
    label: '🐚 진주조개 플로트',
    desc: '등 뒤에서 영롱한 진주 구슬과 분홍 조개껍데기가 반짝이는 바다 요정 장비',
    cost: { seaglass: 0, pearl: 4, starsand: 3 }
  },
  {
    id: 'angelwings',
    slot: 'floatie',
    label: '🪽 아기천사 날개',
    desc: '등 뒤에서 포근하게 퍼지는 순백색 3단 날개와 황금 별장식',
    cost: { seaglass: 0, pearl: 5, starsand: 5 }
  },
  {
    id: 'aurorawings',
    slot: 'floatie',
    label: '🦋 바다유리 망토',
    desc: '헤엄칠 때마다 물결처럼 하늘거리는 반투명 날개 망토',
    cost: { seaglass: 0, pearl: 4, starsand: 4 }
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
    sky: '#09152b',
    under: '#071d38',
    hemiSky: '#6892c4',
    underHemiSky: '#3b7ea6',
    hemiGround: '#162844',
    underHemiGround: '#0a223d',
    hemiInt: 0.17,
    dirCol: '#8eb8f0',
    dirInt: 0.24,
    ambInt: 0.16,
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
    statusLabel: '모래섬 해변 · 바닷가 산책 중',
    greetings: [
      '모래사장에 조개편지로 따뜻한 한마디를 남겨두고 있어요 🐚',
      '반짝이는 조개를 누르면 누군가 남긴 따뜻한 조개편지를 읽을 수 있어요 💌',
      '하단 ‘맵이동’ 메뉴에서 내 아지트로 가거나 모닥불로 바로 이동할 수 있어요 ✨'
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
    statusLabel: '해변 모닥불 라운지 · 통나무 휴식 중',
    greetings: [
      '타닥타닥 모닥불 소리와 파도 소리를 듣고 있으면 마음이 고요해져요 🔥',
      '통나무나 조개방석을 직접 클릭하면 원하는 자리로 옮겨 앉을 수 있어요 ✨',
      '오늘 하루도 정말 수고 많았어요, 모닥불가에서 천천히 쉬어가요 🤍'
    ]
  }
];

const SECRET_SPOT_DIVER_CONFIGS = {};

const ALL_NPC_NAMES = new Set([
  ...NPC_CONFIGS.map(c => c.name)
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
          if (this.onTurntableDrag) this.onTurntableDrag(dx * 0.012, dy * 0.010);
        } else if (typeof this.onCustomPreviewDrag === 'function' && this.onCustomPreviewDrag(dx * 0.012)) {
          if (p.maxDist > 4) this._gestureDidOrbit = true;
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
      } else if (this.pointers.size === 2) {
        this._gestureDidOrbit = true;
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.prevPinchDist > 0) {
          const delta = this.prevPinchDist - dist;
          if (this.turntableMode) {
            if (typeof this.onTurntableZoom === 'function') {
              this.onTurntableZoom(delta * 0.008);
            }
          } else {
            this.targetDistance = Math.max(
              this.minDistance,
              Math.min(this.maxDistance, this.targetDistance + delta * 0.035)
            );
          }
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
      if (this.turntableMode) {
        if (typeof this.onTurntableZoom === 'function') {
          e.preventDefault();
          this.onTurntableZoom(e.deltaY * 0.0018);
        }
        return;
      }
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

const PROXIMITY_CHAT_RADIUS = 7.5;
const PROXIMITY_CHAT_RECEIVE_RADIUS = 8.5;
const MUTED_DIVERS_STORAGE_KEY = 'mulseom_muted_divers_v1';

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
    this.isReturningAccountOnBoot = Boolean(this.isLoggedInAccount());

    // 로그인 유저는 꾸미기 창 없이 해변에서 바로 산책을 시작하고, 비로그인 방문자만 시작 스튜디오에서 출발!
    this.isWardrobeOpen = !this.isReturningAccountOnBoot;
    this.isFirstStart = !this.isReturningAccountOnBoot;
    this.isChillMode = false;
    this.isUnderwater = false;
    this.waterState = 'land'; // 'land'(해변 산책) | 'surface'(수면 위 동동 부유) | 'underwater'(바닷속 잠수)
    this.activeSpace = 'public'; // 'public' | 'my_sanctuary' | 'coral_garden' | 'blue_cave' | 'kelp_forest' | 'sea_of_light'
    this.lastPublicReturnState = null;
    this.isSanctuaryDecorating = false;
    this._wardrobeEntrySnapshot = null;
    this._sanctuaryDecorSnapshot = null;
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
          shellsLeft: Math.max(0, Math.floor(Number(rawSea.shellsLeft) || 0)),
          stroll: (rawSea.stroll && typeof rawSea.stroll === 'object') ? { ...rawSea.stroll } : undefined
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
    this.unlockedFishItems = Array.isArray(this.savedProfile && this.savedProfile.unlockedFishItems)
      ? this.savedProfile.unlockedFishItems.filter(id => typeof id === 'string')
      : [];
    const rawAtt = (this.savedProfile && this.savedProfile.attendance && typeof this.savedProfile.attendance === 'object')
      ? this.savedProfile.attendance
      : {};
    this.attendance = {
      lastDate: typeof rawAtt.lastDate === 'string' ? rawAtt.lastDate : '',
      streak: Number.isFinite(Number(rawAtt.streak)) ? Math.max(0, Math.floor(Number(rawAtt.streak))) : 0
    };

    // [나만의 물고기 시스템] 최대 5마리 순차 육성 · 3D 라이브 교감 & 3D 턴테이블 커스터마이징 상태 (회원은 profile_json 영구 복원, 비회원은 새로고침 시 초기화)
    this.myCustomFishes = (this.isReturningAccountOnBoot && this.savedProfile && Array.isArray(this.savedProfile.myCustomFishes))
      ? this._sanitizeCustomFishesList(this.savedProfile.myCustomFishes, 5)
      : [];
    this.releasedCustomFishes = (this.isReturningAccountOnBoot && this.savedProfile && Array.isArray(this.savedProfile.releasedCustomFishes))
      ? this._sanitizeCustomFishesList(this.savedProfile.releasedCustomFishes, 30)
      : [];
    this.activeOutingFishId = (this.isReturningAccountOnBoot && this.savedProfile && typeof this.savedProfile.activeOutingFishId === 'string')
      ? this.savedProfile.activeOutingFishId
      : '';
    this._reconcileCustomFishHabitats();
    this.sanctuaryFoodCount = (this.isReturningAccountOnBoot && this.savedProfile && Number.isFinite(Number(this.savedProfile.sanctuaryFoodCount)))
      ? Math.max(0, Math.floor(Number(this.savedProfile.sanctuaryFoodCount)))
      : 1;
    this.mySanctuaryCheers = (this.isReturningAccountOnBoot && this.savedProfile && Number.isFinite(Number(this.savedProfile.mySanctuaryCheers)))
      ? Math.max(0, Math.floor(Number(this.savedProfile.mySanctuaryCheers)))
      : 0;
    this.sanctuaryGuestbook = (this.isReturningAccountOnBoot && this.savedProfile && Array.isArray(this.savedProfile.sanctuaryGuestbook))
      ? this._sanitizeSanctuaryGuestbook(this.savedProfile.sanctuaryGuestbook)
      : [];
    this.visitingNeighborSanctuary = null;
    this._mySavedSanctuaryDecorsBackup = null;
    this._neighborSanctFishInstances = new Map();
    this._neighborCheerShellMeshes = [];
    this._lastVisitedNeighborKey = '';
    this._applyDevOrAdminResourceGrant();
    this.selectedMyFishIndex = 0;
    this.pendingEggSpecies = 'shark';
    this.activeMyFishCustomTab = 'color';
    this._sanctFishInstances = new Map();
    this._publicOutingFishInstance = null;
    this.sanctuarySwimWithFishSession = null;
    this.isSanctuaryFishObserveOpen = false;
    this.isFishCustomizingOpen = false;
    this.fishPetCooldownUntil = 0;
    this.fishCustomPreviewRotY = 0;
    this.cradlePreviewRotY = 0;
    this._activeFeedingOrb = null;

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
    this.playerRotY = Math.PI;
    this.wardrobePreviewRotY = Math.PI;
    this.targetWalkPoint = null;
    this.swimDepthOffset = -1.5;
    this.swimTrailTimer = 0;

    this.npcs = [];
    this.realmNpcs = {};
    this.remotePeers = new Map();
    this.mutedDiverKeys = this._loadMutedDiverKeys();
    this.recentPeerChatLog = new Map();
    this._proxChatUiAcc = 0;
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
    this._setupMyCustomFishSystem();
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
    this._prewarmUnderwaterGPU();
    this.renderer.render(this.scene, this.camera);
    this.isSceneReady = true;
    this._completeLoadingScreen();

    if (this.isReturningAccountOnBoot) {
      setTimeout(() => {
        if (!this.player) return;
        this.player.triggerWave(2.0);
        const nick = (this.player.config && this.player.config.name) ? this.player.config.name : '다이버';
        this.showToast('🌴', `다시 돌아오셨군요 ${nick}님!`, '');
      }, 360);
    }

    // 소셜 로그인 유저: 서버가 판정한 오늘의 접속 선물·가입 환영 선물 지급 (로그인 실패 안내 포함)
    this._applyCloudBootGrant();

    this.lastTime = performance.now();
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _prewarmUnderwaterGPU() {
    if (!this.renderer) return;
    if (typeof this.renderer.initTexture === 'function') {
      const uploaded = new Set();
      const uploadTex = (tex) => {
        if (!tex || uploaded.has(tex)) return;
        uploaded.add(tex);
        try {
          this.renderer.initTexture(tex);
        } catch (e) {}
      };
      if (this.world) {
        if (this.world.underDomeMapByMood) {
          Object.values(this.world.underDomeMapByMood).forEach(uploadTex);
        }
        if (this.world.skyDomeMapByMood) {
          Object.values(this.world.skyDomeMapByMood).forEach(uploadTex);
        }
        if (this.world.sunWindowMesh && this.world.sunWindowMesh.material && this.world.sunWindowMesh.material.map) {
          uploadTex(this.world.sunWindowMesh.material.map);
        }
        if (this.world.marineSnow && this.world.marineSnow.material && this.world.marineSnow.material.map) {
          uploadTex(this.world.marineSnow.material.map);
        }
        if (this.world.ambientBubbles && this.world.ambientBubbles.material && this.world.ambientBubbles.material.map) {
          uploadTex(this.world.ambientBubbles.material.map);
        }
      }
      if (this.creaturesMgr) {
        if (typeof this.creaturesMgr._getScaleBumpTex === 'function') {
          this.creaturesMgr._getScaleBumpTex();
        }
        uploadTex(this.creaturesMgr._scaleBumpTex);
        uploadTex(this.creaturesMgr._finRayTex);
        uploadTex(this.creaturesMgr.heartTex);
        uploadTex(this.creaturesMgr.popTex);
        if (this.creaturesMgr._skinMatCache instanceof Map) {
          this.creaturesMgr._skinMatCache.forEach((mat) => {
            if (mat && mat.map) uploadTex(mat.map);
            if (mat && mat.bumpMap) uploadTex(mat.bumpMap);
          });
        }
        if (this.creaturesMgr._matCache instanceof Map) {
          this.creaturesMgr._matCache.forEach((mat) => {
            if (mat && mat.map) uploadTex(mat.map);
            if (mat && mat.bumpMap) uploadTex(mat.bumpMap);
          });
        }
        if (Array.isArray(this.creaturesMgr.creatures)) {
          for (let i = 0; i < this.creaturesMgr.creatures.length; i++) {
            const c = this.creaturesMgr.creatures[i];
            if (!c || !c.root || typeof c.root.traverse !== 'function') continue;
            c.root.traverse((node) => {
              const m = node && node.material;
              if (!m) return;
              if (Array.isArray(m)) {
                for (let k = 0; k < m.length; k++) {
                  if (m[k] && m[k].map) uploadTex(m[k].map);
                  if (m[k] && m[k].bumpMap) uploadTex(m[k].bumpMap);
                }
              } else {
                if (m.map) uploadTex(m.map);
                if (m.bumpMap) uploadTex(m.bumpMap);
              }
            });
          }
        }
      }
    }
    if (typeof this.renderer.compile === 'function') {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch (e) {}
    }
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
      const CURRENT_CACHE_SCHEMA_VER = 'v245_clean';
      if (localStorage.getItem('mulseom_cache_schema_ver') !== CURRENT_CACHE_SCHEMA_VER) {
        [
          'mulseom_neighbor_sanctuaries_v1',
          'mulseom_public_ocean_fishes_v1',
          'mulseom_main_beach_layout_v1',
          'mulseom_neighbor_guestbook_inbox_v1',
          'mulseom_daily_cheer_reward_v1'
        ].forEach(k => localStorage.removeItem(k));
        localStorage.setItem('mulseom_cache_schema_ver', CURRENT_CACHE_SCHEMA_VER);
        if (window.caches && typeof window.caches.keys === 'function') {
          window.caches.keys().then(keys => {
            keys.forEach(k => window.caches.delete(k));
          }).catch(() => {});
        }
      }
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
    if (auth.profile && typeof auth.profile === 'object') {
      if (u.nickname && typeof u.nickname === 'string' && u.nickname.trim()) {
        if (!auth.profile.config || typeof auth.profile.config !== 'object') {
          auth.profile.config = {};
        }
        auth.profile.config.name = u.nickname.trim();
      }
      return auth.profile;
    }
    return null;
  }

  _buildCurrentProfilePayload(markCreated = false) {
    const hasCreated = markCreated || !this.isFirstStart || Boolean(this.savedProfile && this.savedProfile.hasCreatedCharacter);
    const buddyId = this.creaturesMgr && this.creaturesMgr.buddyCreature
      ? this.creaturesMgr.buddyCreature.speciesId
      : null;
    return {
      hasCreatedCharacter: hasCreated,
      config: (this.isWardrobeOpen && this._wardrobeEntrySnapshot)
        ? Object.assign({}, this._wardrobeEntrySnapshot)
        : Object.assign({}, this.player ? this.player.config : {}),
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
      sanctuaryDecors: (this.visitingNeighborSanctuary && Array.isArray(this._mySavedSanctuaryDecorsBackup))
        ? this._mySavedSanctuaryDecorsBackup.map(r => (Array.isArray(r) ? r.slice() : Object.assign({}, r)))
        : (this.world && typeof this.world.exportSanctuaryDecors === 'function'
            ? this.world.exportSanctuaryDecors()
            : []),
      beachShells: this.world && typeof this.world.exportBeachShells === 'function'
        ? this.world.exportBeachShells()
        : [],
      soundMix: this.sound && typeof this.sound.exportAccountMix === 'function'
        ? this.sound.exportAccountMix()
        : null,
      unlockedCraftIds: this.unlockedCraftIds.slice(),
      unlockedFishItems: Array.isArray(this.unlockedFishItems) ? this.unlockedFishItems.slice() : [],
      attendance: Object.assign({}, this.attendance),
      myCustomFishes: Array.isArray(this.myCustomFishes) ? this.myCustomFishes.map(f => Object.assign({}, f)) : [],
      releasedCustomFishes: Array.isArray(this.releasedCustomFishes) ? this.releasedCustomFishes.slice(0, 30).map(f => Object.assign({}, f)) : [],
      activeOutingFishId: this.activeOutingFishId || '',
      sanctuaryFoodCount: Number.isFinite(Number(this.sanctuaryFoodCount)) ? Math.max(0, Math.floor(Number(this.sanctuaryFoodCount))) : 0,
      mySanctuaryCheers: Number.isFinite(Number(this.mySanctuaryCheers)) ? Math.max(0, Math.floor(Number(this.mySanctuaryCheers))) : 0,
      sanctuaryGuestbook: Array.isArray(this.sanctuaryGuestbook) ? this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook) : [],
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
      this._saveAccountLocalFishBackup();
      this._syncMySanctuaryToNeighborRegistry();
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
    // 사람들이 직접 떨어트리고 주운 조개만 실시간 서버를 통해 환경에 반영
    return [];
  }

  _syncSharedUnreadMessageShellsFromWorld() {
    // 조개편지는 실시간 서버 + 로컬 캐시로 동기화
    this._savePublicBeachShellsCache();
  }

  _savePublicBeachShellsCache() {
    if (!this.world || !Array.isArray(this.world.droppedShells)) return;
    const roomKey = (this.online && this.online.room) ? String(this.online.room) : 'island-1';
    const nowMs = Date.now();
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
    const validShells = this.world.droppedShells
      .filter(s => s && s.id && s.message && !s.hidden && (Number(s.expiresAt) || ((Number(s.createdAt) || nowMs) + ttlMs)) > nowMs)
      .map(s => ({
        id: String(s.id),
        x: Number(s.x) || 0,
        z: Number(s.z) || 0,
        rotY: Number(s.rotY) || 0,
        kindIndex: Number(s.kindIndex) || 0,
        message: String(s.message || ''),
        author: String(s.author || ''),
        likes: Math.max(0, Math.floor(Number(s.likes) || 0)),
        isRead: Boolean(s.isRead),
        createdAt: Number(s.createdAt) || nowMs,
        expiresAt: Number(s.expiresAt) || (nowMs + ttlMs)
      }));
    try {
      const raw = localStorage.getItem('mulseom_public_shells_cache_v1');
      const map = raw ? JSON.parse(raw) : {};
      map[roomKey] = validShells.slice(-60);
      localStorage.setItem('mulseom_public_shells_cache_v1', JSON.stringify(map));
    } catch (e) {}
  }

  _restorePublicBeachShellsCache() {
    if (!this.world) return;
    const roomKey = (this.online && this.online.room) ? String(this.online.room) : 'island-1';
    const nowMs = Date.now();
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
    const hiddenSet = this._getHiddenShellIds();
    try {
      const raw = localStorage.getItem('mulseom_public_shells_cache_v1');
      if (!raw) return;
      const map = JSON.parse(raw);
      const list = Array.isArray(map && map[roomKey]) ? map[roomKey] : [];
      list.forEach(sh => {
        if (!sh || !sh.id || !sh.message || hiddenSet.has(String(sh.id))) return;
        const createdAt = Number(sh.createdAt) || nowMs;
        const expiresAt = Number(sh.expiresAt) || (createdAt + ttlMs);
        if (nowMs >= expiresAt) return;
        const exists = (this.world.droppedShells || []).some(s => s && s.id === sh.id);
        if (!exists) {
          this.world.dropBeachShell(
            Number(sh.x) || 0,
            Number(sh.z) || 0,
            Number(sh.kindIndex) || 0,
            true,
            Number.isFinite(Number(sh.rotY)) ? Number(sh.rotY) : 0,
            {
              id: String(sh.id),
              message: String(sh.message),
              author: String(sh.author || ''),
              likes: Math.max(0, Math.floor(Number(sh.likes) || 0)),
              isRead: Boolean(sh.isRead),
              createdAt,
              expiresAt,
              isRemote: true,
              isNatural: false
            }
          );
        }
      });
    } catch (e) {}
  }

  _seedAndSyncBeachShells() {
    this._restorePublicBeachShellsCache();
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
    if (this.visitingNeighborSanctuary) return;
    if (this.activeSpace === 'public') {
      if (this._canEditMainPublicBeach() && this.world && typeof this.world.exportMainBeachCustomLayout === 'function') {
        const layout = this.world.exportMainBeachCustomLayout();
        this._mainBeachDecorSnapshot = layout;
        try {
          localStorage.setItem('mulseom_main_beach_layout_v1', JSON.stringify(layout));
        } catch (e) {}
        if (this._mainBeachDecorFlushTimer) clearTimeout(this._mainBeachDecorFlushTimer);
        this._mainBeachDecorFlushTimer = setTimeout(() => {
          this._mainBeachDecorFlushTimer = null;
          this._saveMainBeachLayoutToServer(layout);
        }, 300);
      }
      return;
    }
    this._saveUserProfile();
    if (this.isLoggedInAccount() && this.online && typeof this.online.sendSanctuaryDecor === 'function' && this.world && typeof this.world.exportSanctuaryDecors === 'function') {
      this.online.sendSanctuaryDecor(this.world.exportSanctuaryDecors());
    }
    if (this._sanctDecorFlushTimer) clearTimeout(this._sanctDecorFlushTimer);
    this._sanctDecorFlushTimer = setTimeout(() => {
      this._sanctDecorFlushTimer = null;
      const flushAuth = this._cloudAuth();
      if (flushAuth && typeof flushAuth.flush === 'function') {
        flushAuth.flush(false);
      }
    }, 400);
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
    this._fetchPublicFishesFromServer();
    this._fetchMainBeachLayoutFromServer();
    if (!this.isLoggedInAccount() || !this.savedProfile) {
      if (this.world) {
        this.world.applyDefaultSanctuaryStarter(true);
        this._sanctuaryDecorSnapshot = typeof this.world.exportSanctuaryDecors === 'function'
          ? this.world.exportSanctuaryDecors()
          : [];
      }
      if (this.sound && typeof this.sound.loadAccountMix === 'function') {
        this.sound.loadAccountMix(null);
      }
      this._syncSwimStyleTabs();
      this._syncMyCustomFish3DEntities();
      this._syncMyCustomFishBadgeUI();
      this._syncActiveBuddyChipUI();
      this._updateTodaySeaCard(0, true);
      this._fetchMainBeachLayoutFromServer();
      return;
    }

    if (this.world) {
      const savedDecors = Array.isArray(this.savedProfile.sanctuaryDecors) ? this.savedProfile.sanctuaryDecors : [];
      if (savedDecors.length > 0) {
        this.world.importSanctuaryDecors(savedDecors);
        if (
          !this.savedProfile.sanctuaryTowelSeededV40 &&
          !this.world.placedSanctuaryDecors.some(d => d && d.kindId === 'linen_towel')
        ) {
          this.world.placeSanctuaryDecor('linen_towel', -3.25, 1.45, 0.22, true, 'my_sanctuary');
          this.world.refreshSanctuarySeat();
        }
      } else if (!this.savedProfile.sanctuaryPhilosophyV2) {
        this.world.applyDefaultSanctuaryStarter(true);
      } else {
        this.world.clearSanctuaryDecors(true, 'my_sanctuary');
      }
      this._sanctuaryDecorSnapshot = typeof this.world.exportSanctuaryDecors === 'function'
        ? this.world.exportSanctuaryDecors()
        : [];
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
    if (Array.isArray(this.savedProfile.unlockedFishItems)) {
      this.unlockedFishItems = this.savedProfile.unlockedFishItems.filter(id => typeof id === 'string');
    }
    if (Array.isArray(this.savedProfile.myCustomFishes)) {
      this.myCustomFishes = this._sanitizeCustomFishesList(this.savedProfile.myCustomFishes, 5);
    }
    if (Array.isArray(this.savedProfile.releasedCustomFishes)) {
      this.releasedCustomFishes = this._sanitizeCustomFishesList(this.savedProfile.releasedCustomFishes, 30);
    }
    if (typeof this.savedProfile.activeOutingFishId === 'string') {
      this.activeOutingFishId = this.savedProfile.activeOutingFishId;
    }
    this._mergeAccountLocalFishBackup();
    this._reconcileCustomFishHabitats();
    this._saveAccountLocalFishBackup();
    if (Number.isFinite(Number(this.savedProfile.sanctuaryFoodCount))) {
      this.sanctuaryFoodCount = Math.max(0, Math.floor(Number(this.savedProfile.sanctuaryFoodCount)));
    }
    if (Number.isFinite(Number(this.savedProfile.mySanctuaryCheers))) {
      this.mySanctuaryCheers = Math.max(0, Math.floor(Number(this.savedProfile.mySanctuaryCheers)));
    }
    if (Array.isArray(this.savedProfile.sanctuaryGuestbook)) {
      this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(this.savedProfile.sanctuaryGuestbook);
    }
    this._mergeLocalNeighborGuestbookInbox();
    this._applyDevOrAdminResourceGrant();
    this._syncMyCustomFish3DEntities();
    this._syncMyCustomFishBadgeUI();
    this._syncSpaceReturnBarUI();
    this._syncMySanctuaryToNeighborRegistry();
    this._syncSwimStyleTabs();
    this._syncActiveBuddyChipUI();
    this._fetchMainBeachLayoutFromServer();
  }

  _applyAccountProfileToLiveSession(profile) {
    this.savedProfile = profile || null;
    if (!profile) return;

    if (this.creaturesMgr) {
      this.creaturesMgr.resetAllProgress();
    }

    const auth = this._cloudAuth();
    const canonicalAuthNick = (auth && auth.user && typeof auth.user.nickname === 'string' && auth.user.nickname.trim())
      ? auth.user.nickname.trim()
      : '';
    const cfg = Object.assign(this._generateRandomStarterAppearance('윤슬다이버'), profile.config || {});
    if (canonicalAuthNick) {
      cfg.name = canonicalAuthNick;
      if (profile.config && typeof profile.config === 'object') {
        profile.config.name = canonicalAuthNick;
      }
    }
    this.player.applyConfig(cfg);
    this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);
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
    this.unlockedFishItems = Array.isArray(profile.unlockedFishItems) ? profile.unlockedFishItems.filter(id => typeof id === 'string') : [];
    const rawAtt = (profile.attendance && typeof profile.attendance === 'object') ? profile.attendance : {};
    this.attendance = {
      lastDate: typeof rawAtt.lastDate === 'string' ? rawAtt.lastDate : '',
      streak: Number.isFinite(Number(rawAtt.streak)) ? Math.max(0, Math.floor(Number(rawAtt.streak))) : 0
    };
    if (Array.isArray(profile.myCustomFishes)) {
      this.myCustomFishes = this._sanitizeCustomFishesList(profile.myCustomFishes, 5);
    } else if (!Array.isArray(this.myCustomFishes)) {
      this.myCustomFishes = [];
    }
    if (Array.isArray(profile.releasedCustomFishes)) {
      this.releasedCustomFishes = this._sanitizeCustomFishesList(profile.releasedCustomFishes, 30);
    } else if (!Array.isArray(this.releasedCustomFishes)) {
      this.releasedCustomFishes = [];
    }
    this.activeOutingFishId = typeof profile.activeOutingFishId === 'string' ? profile.activeOutingFishId : '';
    this._mergeAccountLocalFishBackup();
    this._reconcileCustomFishHabitats();
    this._saveAccountLocalFishBackup();
    if (Number.isFinite(Number(profile.sanctuaryFoodCount))) {
      this.sanctuaryFoodCount = Math.max(0, Math.floor(Number(profile.sanctuaryFoodCount)));
    }
    if (Number.isFinite(Number(profile.mySanctuaryCheers))) {
      this.mySanctuaryCheers = Math.max(0, Math.floor(Number(profile.mySanctuaryCheers)));
    }
    if (Array.isArray(profile.sanctuaryGuestbook)) {
      this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(profile.sanctuaryGuestbook);
    }
    this._mergeLocalNeighborGuestbookInbox();
    this._applyDevOrAdminResourceGrant();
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
      const curStroll = (this.todaySeaStats && this.todaySeaStats.stroll && this.todaySeaStats.stroll.v === 2)
        ? this.todaySeaStats.stroll
        : {};
      const cloudStroll = (rawSea.stroll && typeof rawSea.stroll === 'object' && rawSea.stroll.v === 2)
        ? rawSea.stroll
        : {};
      this.todaySeaStats = {
        dateKey: kstNow.key,
        staySec: Math.max(this.todaySeaStats.staySec || 0, Number(rawSea.staySec) || 0),
        shellsLeft: Math.max(this.todaySeaStats.shellsLeft || 0, Math.floor(Number(rawSea.shellsLeft) || 0)),
        stroll: {
          v: 2,
          shell: Boolean(curStroll.shell || cloudStroll.shell),
          creature: Boolean(curStroll.creature || cloudStroll.creature),
          treasure: Boolean(curStroll.treasure || cloudStroll.treasure),
          map: Boolean(curStroll.map || cloudStroll.map),
          bonusClaimed: Boolean(curStroll.bonusClaimed || cloudStroll.bonusClaimed)
        }
      };
    }

    this._applyRestoredProgress();
    this._syncTreasureHudUI();
    this._refreshWardrobeLocks();
    this._refreshSpotsButtonLabel();
    this._refreshAttendanceDot();
    this._updateBookBadge();
    this._refreshAccountUI();
    this._updateSanctuaryHUD();
    this._syncSanctuarySaveHint();
    this._updateTodaySeaCard(0, true);
    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
  }

  _isDevOrAdminUser() {
    const auth = this._cloudAuth();
    const uid = String((auth && auth.user && auth.user.id) || this.activeAccountKey || '').trim();
    const ownerId = typeof this._getSanctuaryOwnerId === 'function' ? String(this._getSanctuaryOwnerId() || '').trim() : '';
    if (
      uid === 'kakao:5171804245' ||
      uid === 'uid_kakao:5171804245' ||
      ownerId === 'kakao:5171804245' ||
      ownerId === 'uid_kakao:5171804245'
    ) {
      return true;
    }
    const isAdminNick = name => (name === '물섬주인장');
    const playerName = (this.player && this.player.config && typeof this.player.config.name === 'string')
      ? this.player.config.name.trim()
      : '';
    if (isAdminNick(playerName)) return true;
    const savedName = (this.savedProfile && this.savedProfile.config && typeof this.savedProfile.config.name === 'string')
      ? this.savedProfile.config.name.trim()
      : '';
    if (isAdminNick(savedName)) return true;
    const authName = (auth && auth.user && typeof auth.user.nickname === 'string')
      ? auth.user.nickname.trim()
      : '';
    if (isAdminNick(authName)) return true;
    return false;
  }

  _applyDevOrAdminResourceGrant() {
    if (!this._isDevOrAdminUser()) {
      let reverted = false;
      if (this.treasures && typeof this.treasures === 'object') {
        const sg = Math.floor(Number(this.treasures.seaglass) || 0);
        const pl = Math.floor(Number(this.treasures.pearl) || 0);
        const ss = Math.floor(Number(this.treasures.starsand) || 0);
        if (sg >= 200 && pl >= 200 && ss >= 200) {
          this.treasures = { seaglass: 5, pearl: 3, starsand: 3 };
          reverted = true;
        }
      }
      if (Math.floor(Number(this.sanctuaryFoodCount) || 0) >= 200) {
        this.sanctuaryFoodCount = 1;
        reverted = true;
      }
      if (reverted && typeof this.saveProfile === 'function') {
        this.saveProfile();
      }
      return false;
    }
    if (!this.treasures || typeof this.treasures !== 'object') {
      this.treasures = { seaglass: 300, pearl: 300, starsand: 300 };
    } else {
      this.treasures.seaglass = Math.max(300, Math.floor(Number(this.treasures.seaglass) || 0));
      this.treasures.pearl = Math.max(300, Math.floor(Number(this.treasures.pearl) || 0));
      this.treasures.starsand = Math.max(300, Math.floor(Number(this.treasures.starsand) || 0));
    }
    this.sanctuaryFoodCount = Math.max(300, Math.floor(Number(this.sanctuaryFoodCount) || 0));
    return true;
  }

  resetToGuestDefaults() {
    const wasInSanctuary = (this.activeSpace === 'my_sanctuary');
    this.savedProfile = null;
    this._mySavedSanctuaryDecorsBackup = null;
    this._movingSanctuaryShellEntry = null;

    if (this.isSanctuaryDecorating) {
      this.setSanctuaryDecorateMode(false, false, true);
    }
    if (this.visitingNeighborSanctuary) {
      this.visitingNeighborSanctuary = null;
      this.closeCreatureObservePanel(true);
      this._clearNeighborSanctuaryFishes3D();
    }
    this._clearNeighborCheerShellMeshes();
    this.closeNeighborCheerModal();
    this.closeSanctuaryGuestbookModal();

    if (this.creaturesMgr) {
      this.creaturesMgr.resetAllProgress();
    }
    if (this.world) {
      this.world.applyDefaultSanctuaryStarter(true);
      this.world.setSanctuaryLevel(1);
      this._sanctuaryDecorSnapshot = typeof this.world.exportSanctuaryDecors === 'function'
        ? this.world.exportSanctuaryDecors()
        : [];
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
    this.unlockedFishItems = [];
    this.attendance = { lastDate: '', streak: 0 };
    this.myCustomFishes = [];
    this.releasedCustomFishes = [];
    this.activeOutingFishId = '';
    this.sanctuaryFoodCount = 1;
    this._applyDevOrAdminResourceGrant();
    this.selectedMyFishIndex = 0;
    if (typeof this.closeMyFishLiveHUD === 'function') {
      this.closeMyFishLiveHUD(false);
    }
    this.mySanctuaryCheers = 0;
    this.sanctuaryGuestbook = [];
    this._syncMyCustomFish3DEntities();
    this._syncSanctuaryCheerShells3D();
    this._syncMyCustomFishBadgeUI();
    this._syncSpaceReturnBarUI();
    if (this.creaturesMgr && this.world) {
      this.creaturesMgr.syncSanctuaryVisitors(this.world.sanctuary, 1);
    }
    const guestName = this.generateUniqueNickname();
    const defaultCfg = this._generateRandomStarterAppearance(guestName);
    this.swimStyleIndex = 0;
    if (this.player) {
      this.player.applyConfig(defaultCfg);
      this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);
      this.player.setSwimStyle('breaststroke', false);
    }
    this._syncSwimStyleTabs();
    this._setCharacterLabelName(this.playerLabel, defaultCfg.name);
    const nickInput = document.getElementById('nickname-input');
    if (nickInput) nickInput.value = defaultCfg.name;

    if (wasInSanctuary && this.world && this.world.sanctuary) {
      const sc = this.world.sanctuary;
      if (this.isLyingOnTowel) {
        this.toggleBeachTowelRest(true, true);
      }
      this.isPlayerResting = false;
      this.restingAtSanctuary = false;
      this.sanctuaryRestMode = null;
      this.activeSanctuaryRestItem = null;
      this.currentHotSpringSeatIndex = -1;
      if (this.player) {
        this.player.setResting(false);
        this.player.setTowelLying(false);
      }
      this._setSpaceVisibility('my_sanctuary');
      this._setWaterState('land');
      const ep = sc.entryPos || { x: 0.0, y: 0.85, z: 5.8 };
      const gy = this.world.getGroundHeight(ep.x, ep.z);
      this.playerPos.set(ep.x, gy, ep.z);
      this.playerRotY = Math.PI;
      this.targetWalkPoint = null;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      if (this.player && this.player.group) {
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
      }
      if (this.controls) {
        const camDist = this._isMobileLayout() ? 10.4 : 9.2;
        this.controls.target.set(0, this.playerPos.y + 1.15, 1.0);
        this.controls.setOrbitState(0.0, 1.34, camDist, true);
      }
      this._updateHotSpringContextBtn();
      this._updateZoneStatusUI(gy);
      this._triggerSmoothSceneTransition(0.85, -0.04);
    }

    this._syncTreasureHudUI();
    this._refreshWardrobeLocks();
    this._refreshSpotsButtonLabel();
    this._refreshAttendanceDot();
    this._updateBookBadge();
    this._syncActiveBuddyChipUI();
    this._syncMyOnlineProfile();
    this._refreshAccountUI();
    this._updateSanctuaryHUD();
    this._syncSanctuarySaveHint();
    this._fetchMainBeachLayoutFromServer();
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
    this.controls.onTurntableDrag = (deltaAngle, deltaPitch = 0) => {
      if (this.isFishCustomizingOpen) {
        this.fishCustomPreviewRotY = (this.fishCustomPreviewRotY || 0) + deltaAngle;
        this.fishCustomPreviewRotX = Math.max(
          -1.18,
          Math.min(1.18, (typeof this.fishCustomPreviewRotX === 'number' ? this.fishCustomPreviewRotX : 0.08) + deltaPitch)
        );
        const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        const inst = fish ? this._sanctFishInstances.get(fish.id) : null;
        if (inst && inst.root) {
          inst.root.rotation.order = 'YXZ';
          inst.root.rotation.y = this.fishCustomPreviewRotY;
          inst.root.rotation.x = this.fishCustomPreviewRotX;
          inst.root.rotation.z = 0;
        }
        return;
      }
      if (this.isSanctuaryFishObserveOpen && this.world && this.world.sanctuaryClamCradle && this.world.sanctuaryClamCradle.eggGroup && this.world.sanctuaryClamCradle.eggGroup.visible) {
        this.cradlePreviewRotY = (typeof this.cradlePreviewRotY === 'number' ? this.cradlePreviewRotY : 0.72) + deltaAngle;
        this.world.sanctuaryClamCradle.eggGroup.rotation.y = this.cradlePreviewRotY;
        return;
      }
      this.wardrobePreviewRotY += deltaAngle;
      if (this.player) {
        this.player.group.rotation.y = this.wardrobePreviewRotY;
      }
    };
    this.controls.onCustomPreviewDrag = deltaAngle => {
      if (
        this.isSanctuaryFishObserveOpen &&
        this.world &&
        this.world.sanctuaryClamCradle &&
        this.world.sanctuaryClamCradle.eggGroup &&
        this.world.sanctuaryClamCradle.eggGroup.visible
      ) {
        this.cradlePreviewRotY = (typeof this.cradlePreviewRotY === 'number' ? this.cradlePreviewRotY : 0.72) + deltaAngle;
        this.world.sanctuaryClamCradle.eggGroup.rotation.y = this.cradlePreviewRotY;
        return true;
      }
      return false;
    };
    this.controls.onTurntableZoom = deltaZoom => {
      if (this.isFishCustomizingOpen) {
        this.fishCustomZoomScale = Math.max(0.65, Math.min(1.85, (this.fishCustomZoomScale || 1.0) + deltaZoom));
        const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        const inst = fish ? this._sanctFishInstances.get(fish.id) : null;
        if (inst && inst.root) {
          this._focusCameraForFishCustomizing(true, inst, true);
        }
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
    if (this.sound && typeof this.sound.setHotSpringPosition === 'function' && (this.world.underwaterBubbleSpring || this.world.hotSpring)) {
      this.sound.setHotSpringPosition(this.world.underwaterBubbleSpring || this.world.hotSpring);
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
    if (!window.Game.isPeperoEventActive || !window.Game.isPeperoEventActive()) {
      if (initialConfig.outfit === 'peperosuit') initialConfig.outfit = 'marine';
      if (initialConfig.headgear === 'peperopin') initialConfig.headgear = 'none';
      if (initialConfig.floatie === 'peperotube') initialConfig.floatie = 'duck';
    }
    if (!initialConfig.name || !String(initialConfig.name).trim()) {
      initialConfig.name = this.generateUniqueNickname();
    }

    this.player = new window.Game.CuteCharacter(initialConfig);
    this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);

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
        chatCooldown: 45 + Math.random() * 45
      };
      hit.userData.npc = npcObj;
      this.npcs.push(npcObj);
    });

    // 4대 비밀 명소 제거됨
    this.realmNpcs = {};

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

  showSpeechBubble(labelItem, text, duration = 5.5) {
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

    // 실시간 멀티플레이 원격 다이버 공간별 가시성 전환 (같은 해변 아지트를 방문 중인 다이버끼리는 서로 실시간 표시!)
    const myNetSpace = this._getMyNetSpaceId();
    if (this.remotePeers) {
      this.remotePeers.forEach(peer => {
        const showPeer = Boolean(myNetSpace !== 'my_sanctuary' && peer.spaceId && peer.spaceId === myNetSpace);
        if (peer.char && peer.char.group) peer.char.group.visible = showPeer;
        if (peer.buddyObj && peer.buddyObj.root) peer.buddyObj.root.visible = showPeer;
        if (peer.label) peer.label.hiddenSpace = !showPeer;
        if (peer.customFishObj && peer.customFishObj.root) {
          peer.customFishObj.root.visible = (next === 'public');
          if (peer.customFishObj.labelEl && next !== 'public') {
            peer.customFishObj.labelEl.classList.add('hidden');
          }
        }
      });
    }
    if (this._publicOutingFishInstance && this._publicOutingFishInstance.root) {
      this._publicOutingFishInstance.root.visible = (next === 'public');
      if (this._publicOutingFishInstance.domPill && next !== 'public') {
        this._publicOutingFishInstance.domPill.classList.add('hidden');
      }
    }
    if (this._persistentPublicFishes && this._persistentPublicFishes.size > 0) {
      this._persistentPublicFishes.forEach(pInst => {
        if (pInst && pInst.root) pInst.root.visible = (next === 'public');
      });
    }
    if (this.world && this.world.publicOutingFishGroup) {
      this.world.publicOutingFishGroup.visible = (next === 'public');
    }
    this._flushOnlinePoseNow();
    if (next === 'public') {
      this._fetchPublicFishesFromServer();
    }

    this.clearPendingHotSpringSeat();
    const isNeighborVisit = Boolean(next === 'my_sanctuary' && this.visitingNeighborSanctuary);
    this.currentSanctuaryMode = next === 'my_sanctuary'
      ? (isNeighborVisit ? 'neighbor' : 'my')
      : (next === 'public' ? 'public' : next);
    if (next !== 'my_sanctuary') {
      this.setSanctuaryDecorateMode(false, false);
      if (typeof this.closeMyFishLiveHUD === 'function') {
        this.closeMyFishLiveHUD(false);
      }
    }
    const inObserveAllowedSpace = next === 'public' || isNeighborVisit;
    if (!inObserveAllowedSpace) {
      this.swimTogetherSession = null;
      this.closeCreatureObservePanel();
    }

    const retBar = document.getElementById('space-return-bar');
    const retBadge = document.getElementById('space-return-badge');
    const spotThemeInline = document.getElementById('spot-theme-inline-ctrl');
    const spotThemeSlider = document.getElementById('spot-theme-inline-slider');
    const spotThemeVal = document.getElementById('spot-theme-inline-val');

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

    this._updateSanctuaryHUD();
    this._syncSpaceReturnBarUI();
    this._syncSanctuarySaveHint();
    this._syncDiveDockLabels();
    this._syncActiveBuddyChipUI();
    this._syncMyCustomFishBadgeUI();
  }

  _updateSanctuaryHUD() {
    const next = this.activeSpace || 'public';
    const isNeighborVisit = Boolean(next === 'my_sanctuary' && this.visitingNeighborSanctuary);
    this.currentSanctuaryMode = next === 'my_sanctuary'
      ? (isNeighborVisit ? 'neighbor' : 'my')
      : (next === 'public' ? 'public' : next);

    const canEditMy = this.currentSanctuaryMode === 'my';
    const canEditPublic = this.currentSanctuaryMode === 'public' && this._canEditMainPublicBeach();
    const canEditHere = canEditMy || canEditPublic;
    const isDecorating = Boolean(this.isSanctuaryDecorating && canEditHere);
    const onLandOrDecorating = this.waterState === 'land' || isDecorating;

    const sanctDockBar = document.getElementById('sanctuary-dock-bar');
    if (sanctDockBar) {
      const showDock = (next === 'my_sanctuary') || (this.currentSanctuaryMode === 'public' && canEditPublic && onLandOrDecorating);
      sanctDockBar.classList.toggle('hidden', !showDock);
    }

    const sanctToggleBtn = document.getElementById('sanctuary-decorate-toggle-btn');
    if (sanctToggleBtn) {
      const showToggle = canEditHere && onLandOrDecorating;
      sanctToggleBtn.classList.toggle('hidden', !showToggle);
      sanctToggleBtn.classList.toggle('active', isDecorating);
      sanctToggleBtn.setAttribute('aria-pressed', isDecorating ? 'true' : 'false');
      if (isDecorating) {
        sanctToggleBtn.textContent = '완료';
      } else if (this.currentSanctuaryMode === 'public') {
        sanctToggleBtn.textContent = '해변편집';
      } else {
        sanctToggleBtn.textContent = '꾸미기';
      }
    }

    const sanctFishBtn = document.getElementById('sanctuary-fish-btn');
    if (sanctFishBtn) {
      sanctFishBtn.classList.toggle('hidden', !(this.currentSanctuaryMode === 'my' && !isDecorating));
    }

    const neighborCheerBtn = document.getElementById('neighbor-cheer-btn');
    if (neighborCheerBtn) {
      const canShowCheerBtn = this.isLoggedInAccount() && isNeighborVisit && !isDecorating;
      neighborCheerBtn.classList.toggle('hidden', !canShowCheerBtn);
    }

    const dockCancelBtn = document.getElementById('sanctuary-dock-cancel-btn');
    if (dockCancelBtn) {
      dockCancelBtn.classList.toggle('hidden', !isDecorating);
      dockCancelBtn.hidden = !isDecorating;
    }

    const decoBar = document.getElementById('sanctuary-deco-bar');
    if (decoBar) {
      decoBar.classList.toggle('hidden', !isDecorating);
    }

    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) {
      sandBar.classList.toggle('hidden', !(this.waterState === 'land' && next === 'public' && !this._onFloatingIceberg && !isDecorating));
    }

    const waterStrokeBar = document.getElementById('water-stroke-bar');
    if (waterStrokeBar) {
      waterStrokeBar.classList.toggle('hidden', this.waterState === 'land' || isDecorating);
    }
  }

  setSanctuaryDecorateMode(active, showNotice = false, revertChanges = false) {
    const curSpace = this.activeSpace || 'public';
    const isNeighborVisit = Boolean(curSpace === 'my_sanctuary' && this.visitingNeighborSanctuary);
    this.currentSanctuaryMode = curSpace === 'my_sanctuary'
      ? (isNeighborVisit ? 'neighbor' : 'my')
      : (curSpace === 'public' ? 'public' : curSpace);
    if (active && this.currentSanctuaryMode === 'public' && !this._canEditMainPublicBeach()) {
      return;
    }
    const wasDecorating = Boolean(this.isSanctuaryDecorating);
    const canEditMy = this.currentSanctuaryMode === 'my';
    const canEditPublic = this.currentSanctuaryMode === 'public' && this._canEditMainPublicBeach();
    const next = Boolean(active) && (canEditMy || canEditPublic);
    if (next && this.waterState !== 'land') {
      this.returnToIslandBeach();
    }
    if (next && this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }
    if (next && this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    if (next) {
      if (typeof this.closeMyFishLiveHUD === 'function') {
        this.closeMyFishLiveHUD(false);
      }
      this.targetWalkPoint = null;
      this._pendingSanctuaryRestProp = null;
      if (!wasDecorating) {
        this._editingSanctuarySpace = canEditPublic ? 'public' : 'my_sanctuary';
        if (canEditPublic) {
          this._mainBeachDecorSnapshot = (this.world && typeof this.world.exportMainBeachCustomLayout === 'function')
            ? this.world.exportMainBeachCustomLayout()
            : [];
        } else {
          this._sanctuaryDecorSnapshot = (this.world && typeof this.world.exportSanctuaryDecors === 'function')
            ? this.world.exportSanctuaryDecors()
            : [];
        }
      }
    } else {
      if (this._sanctDragState) {
        if (this._sanctDragState.prop) this._sanctDragState.prop._isDragging = false;
        this._sanctDragState = null;
      }
      this.closeSanctuaryPropPopover();
      if (wasDecorating) {
        const editedSpace = this._editingSanctuarySpace || curSpace;
        this._editingSanctuarySpace = null;
        if (editedSpace === 'public') {
          if (revertChanges) {
            if (this.world && typeof this.world.applyMainBeachCustomLayout === 'function' && Array.isArray(this._mainBeachDecorSnapshot)) {
              this.world.applyMainBeachCustomLayout(this._mainBeachDecorSnapshot);
            }
          } else {
            const nextMainLayout = (this.world && typeof this.world.exportMainBeachCustomLayout === 'function')
              ? this.world.exportMainBeachCustomLayout()
              : [];
            this._mainBeachDecorSnapshot = nextMainLayout;
            this._saveMainBeachLayoutToServer(nextMainLayout);
          }
        } else {
          if (revertChanges) {
            if (this.world && typeof this.world.importSanctuaryDecors === 'function' && Array.isArray(this._sanctuaryDecorSnapshot)) {
              this.world.importSanctuaryDecors(this._sanctuaryDecorSnapshot);
              if (typeof this.world.refreshSanctuarySeat === 'function') {
                this.world.refreshSanctuarySeat();
              }
            }
            this.onSanctuaryDecorsChanged();
          } else {
            this._sanctuaryDecorSnapshot = (this.world && typeof this.world.exportSanctuaryDecors === 'function')
              ? this.world.exportSanctuaryDecors()
              : [];
          }
        }
      }
    }

    this.isSanctuaryDecorating = next;
    document.body.classList.toggle('sanctuary-decorating', next);
    if (!next && wasDecorating && !revertChanges && this.currentSanctuaryMode === 'my') {
      this._saveUserProfile(true);
      const flushAuth = this._cloudAuth();
      if (flushAuth && typeof flushAuth.flush === 'function') {
        flushAuth.flush(false);
      }
    }

    if (next) {
      this._renderSanctuaryDecorItems();
    }
    this._updateSanctuaryHUD();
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
          this.currentSanctuaryMode === 'public' ? '주인장 메인 해변 편집 모드예요' : '아지트 꾸미기 모드예요',
          '소품을 배치한 뒤 [완료]를 누르면 저장되고, [저장하지 않고 나가기]를 누르면 이전 배치로 돌아가요.'
        );
      } else if (revertChanges) {
        this.showToast(
          '↩️',
          '꾸미기 전 해변 모습으로 되돌렸어요',
          '변경 사항을 저장하지 않고 이전 배치를 그대로 유지했어요.'
        );
      } else {
        this.showToast(
          '✨',
          this.currentSanctuaryMode === 'public'
            ? '메인 해변 레이아웃을 전체 서버에 저장했어요!'
            : '해변 꾸미기를 완료하고 저장했어요!',
          '모래톱을 클릭해 돌아다니며 의자에 가까이 가면 앉기, 해변타올에 가까이 가면 눕기가 켜져요.'
        );
      }
    }
  }

  cancelSanctuaryDecorateMode(showNotice = true) {
    this.setSanctuaryDecorateMode(false, showNotice, true);
  }

  toggleSanctuaryEditMode(forceState = null, showNotice = true) {
    if (this.currentSanctuaryMode === 'public' && !this._canEditMainPublicBeach()) return;
    const target = typeof forceState === 'boolean' ? forceState : !this.isSanctuaryDecorating;
    this.setSanctuaryDecorateMode(target, showNotice, false);
  }

  toggleSanctuaryDecorateMode(showNotice = true) {
    if (this.currentSanctuaryMode === 'public' && !this._canEditMainPublicBeach()) return;
    this.setSanctuaryDecorateMode(!this.isSanctuaryDecorating, showNotice, false);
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
      hintEl.textContent = '✓ [완료]를 누르면 저장 · [저장하지 않고 나가기]로 이전 배치 복원';
    } else if (socialEnabled) {
      hintEl.textContent = '소품을 배치한 뒤 [완료]를 눌러보세요 (소셜 로그인하면 영구 저장돼요)';
    } else {
      hintEl.textContent = '소품을 배치한 뒤 [완료]를 누르면 반영되고 [저장하지 않고 나가기]로 되돌릴 수 있어요';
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
    if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') {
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
    if (this.visitingNeighborSanctuary) {
      this._exitNeighborSanctuaryRestoreMine();
    }
    const prevSpace = this.activeSpace;
    this._setSpaceVisibility('public');
    if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
      this.sound.setSecretSpotAudio(null);
    }
    this.currentSecretSpotId = null;
    const spotBannerEl = document.getElementById('spot-discovery-banner');
    if (spotBannerEl) spotBannerEl.classList.add('hidden');

    if (goToBeach) {
      this._onFloatingIceberg = false;
      this._isClimbingIcebergWithPenguin = false;
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.targetWalkPoint = null;
      this.playerPos.set(0, this.world.getGroundHeight(0, 12), 12);
      this.playerRotY = 0;
      if (this.player && this.player.group) {
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
      }
      this._setWaterState('land');
      const camDist = this._isMobileLayout() ? 8.8 : 7.8;
      if (this.controls) {
        this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
        this.controls.setOrbitState(Math.PI, 1.35, camDist, true);
      }
      this._updateHotSpringContextBtn();
      this._updateZoneStatusUI(this.playerPos.y);
      this._triggerSmoothSceneTransition(0.75, -0.035);
      this.showToast('', '모래섬 해변으로 이동했어요', '');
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

  _getCustomFishHonorTitle(likes) {
    const n = Math.max(0, Math.floor(Number(likes) || 0));
    if (n >= 50) return '모두의 워너비';
    if (n >= 20) return '물섬 인기스타';
    if (n >= 5) return '해변의 귀염둥이';
    return '';
  }

  _formatCustomFishLikesBadge(likes) {
    const n = Math.max(0, Math.floor(Number(likes) || 0));
    const title = this._getCustomFishHonorTitle(n);
    return title ? `${title} · ♥ ${n}` : `♥ ${n}`;
  }

  _formatCustomFishHeartHtml(likes, showTitle = false, forceLiked = null) {
    const n = Math.max(0, Math.floor(Number(likes) || 0));
    const title = showTitle ? this._getCustomFishHonorTitle(n) : '';
    const isLiked = typeof forceLiked === 'boolean' ? forceLiked : (n > 0);
    const likedClass = isLiked ? ' liked' : '';
    const titleHtml = title ? `<span class="fish-like-honor">${title}</span>` : '';
    return `<span class="fish-like-heart-chip${likedClass}">${titleHtml}<svg class="fish-like-heart-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg><span class="fish-like-count">${n}</span></span>`;
  }

  _ensureLikedCustomFishIds() {
    if (!this._likedCustomFishIds) {
      this._likedCustomFishIds = new Set();
      try {
        const raw = localStorage.getItem('mulseom_liked_custom_fishes_v1');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach(k => {
              if (k) this._likedCustomFishIds.add(String(k));
            });
          }
        }
      } catch (e) {}
    }
    return this._likedCustomFishIds;
  }

  _saveLikedCustomFishIds() {
    if (!this._likedCustomFishIds) return;
    try {
      const arr = Array.from(this._likedCustomFishIds).slice(-300);
      localStorage.setItem('mulseom_liked_custom_fishes_v1', JSON.stringify(arr));
    } catch (e) {}
  }

  _getCustomFishLikeKey(c) {
    if (!c || !c.isRemoteCustomFish) return '';
    const ownerPart = String(c.ownerId || c.ownerName || (c.ownerPeer && c.ownerPeer.id) || 'remote').trim();
    const fishPart = String((c.fishData && (c.fishData.id || c.fishData.name)) || c.speciesId || 'fish').trim();
    return `${ownerPart}__${fishPart}`;
  }

  _isCustomFishLiked(c) {
    const key = this._getCustomFishLikeKey(c);
    if (!key) return false;
    return this._ensureLikedCustomFishIds().has(key);
  }

  _hasBatchim(word) {
    if (!word || typeof word !== 'string') return false;
    const ch = word.trim().charCodeAt(word.trim().length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return false;
    return ((ch - 0xAC00) % 28) !== 0;
  }

  showCustomFishSpeechBubble(creature, text, duration = 4.5) {
    if (!creature || !creature.root || !text) return;
    if (!this._customFishSpeechBubbleWrap) {
      const container = document.getElementById('labels-container');
      if (!container) return;
      const wrap = document.createElement('div');
      wrap.className = 'char-label custom-fish-bubble-wrap hidden';
      const bubble = document.createElement('div');
      bubble.className = 'speech-bubble';
      bubble.style.display = 'block';
      wrap.appendChild(bubble);
      container.appendChild(wrap);
      this._customFishSpeechBubbleWrap = wrap;
      this._customFishSpeechBubbleEl = bubble;
    }
    this._customFishSpeechBubbleEl.textContent = text;
    this._customFishSpeechBubbleEl.style.display = 'block';
    this._customFishSpeechBubbleEl.style.animation = 'none';
    void this._customFishSpeechBubbleEl.offsetWidth;
    this._customFishSpeechBubbleEl.style.animation = '';
    this._customFishSpeechBubbleWrap.classList.remove('hidden');
    this._customFishSpeechBubbleWrap.style.display = '';
    this._customFishSpeechBubbleWrap.style.opacity = '1';
    this._customFishSpeechBubbleState = {
      creature,
      root: creature.root,
      text,
      untilMs: performance.now() + duration * 1000
    };
  }

  _serializeCustomFishForNet(fish) {
    if (!fish || fish.stage !== 'adult' || fish.habitat !== 'public') return null;
    return {
      id: fish.id || 'cf_1',
      species: fish.species || 'shark',
      name: String(fish.name || '바다친구').slice(0, 6),
      bodyColor: fish.bodyColor || '#74c0fc',
      finColor: fish.finColor || '#a5d8ff',
      eyeStyle: fish.eyeStyle || 'sparkle',
      pattern: fish.pattern || 'none',
      finShape: fish.finShape || 'basic',
      accessory: fish.accessory || 'none',
      aura: fish.aura || 'none',
      mode: fish.publicMode === 'free' ? 'free' : 'buddy',
      likes: Math.max(0, Math.floor(Number(fish.likes) || 0))
    };
  }

  _getCurrentOwnerId() {
    let raw = '';
    if (this.activeAccountInfo && this.activeAccountInfo.id) {
      raw = String(this.activeAccountInfo.id).trim();
    } else if (this.activeAccountKey) {
      raw = String(this.activeAccountKey).replace(/^cloud:/, '').trim();
    }
    if (!raw) return '';
    return raw.startsWith('uid_') ? raw : `uid_${raw}`;
  }

  _getCurrentOwnerName() {
    if (this.player && this.player.config && typeof this.player.config.name === 'string' && this.player.config.name.trim()) {
      return this.player.config.name.trim();
    }
    return '윤슬다이버';
  }

  _canEditMainPublicBeach() {
    if (!window.Game || window.Game.ENV !== 'development') return false;
    if (!this.isLoggedInAccount || !this.isLoggedInAccount()) return false;
    const ownerName = (typeof this._getCurrentOwnerName === 'function' ? this._getCurrentOwnerName() : '').trim();
    const ownerId = (typeof this._getCurrentOwnerId === 'function' ? this._getCurrentOwnerId() : '').trim();
    return ownerName === '물섬주인장' || ownerId === 'uid_kakao:5171804245';
  }

  _fetchMainBeachLayoutFromServer() {
    try {
      const cached = localStorage.getItem('mulseom_main_beach_layout_v1');
      if (cached && this.world && typeof this.world.applyMainBeachCustomLayout === 'function') {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.world.applyMainBeachCustomLayout(parsed);
        }
      }
    } catch (e) {}
    const base = this._getApiBaseUrl();
    if (!base || typeof fetch !== 'function') return;
    fetch(`${base}/api/main-beach-layout`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || !data.ok || !Array.isArray(data.layout)) return;
        try {
          localStorage.setItem('mulseom_main_beach_layout_v1', JSON.stringify(data.layout));
        } catch (e) {}
        if (this.world && typeof this.world.applyMainBeachCustomLayout === 'function') {
          if (!(this.activeSpace === 'public' && this.isSanctuaryDecorating)) {
            this.world.applyMainBeachCustomLayout(data.layout);
          }
        }
      })
      .catch(() => {});
  }

  _saveMainBeachLayoutToServer(layout) {
    if (!this._canEditMainPublicBeach() || !Array.isArray(layout)) return;
    try {
      localStorage.setItem('mulseom_main_beach_layout_v1', JSON.stringify(layout));
    } catch (e) {}
    if (this.online && typeof this.online.sendMainBeachLayout === 'function') {
      this.online.sendMainBeachLayout(layout);
    }
    const base = this._getApiBaseUrl();
    const auth = this._cloudAuth();
    const token = (auth && auth.token) ? String(auth.token) : '';
    if (!base || !token || typeof fetch !== 'function') return;
    fetch(`${base}/api/main-beach-layout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ layout })
    }).catch(() => {});
  }

  _handleIncomingMainBeachLayout(msg) {
    if (!msg || !Array.isArray(msg.layout)) return;
    try {
      localStorage.setItem('mulseom_main_beach_layout_v1', JSON.stringify(msg.layout));
    } catch (e) {}
    if (this.world && typeof this.world.applyMainBeachCustomLayout === 'function') {
      if (!(this.activeSpace === 'public' && this.isSanctuaryDecorating)) {
        this.world.applyMainBeachCustomLayout(msg.layout);
      }
    }
  }

  _getApiBaseUrl() {
    const cfg = (window.Game && window.Game.ENV_CONFIG) || {};
    return String(cfg.authApiBase || '').replace(/\/+$/, '');
  }

  _getMyNetSpaceId() {
    const raw = this.activeSpace || 'public';
    if (raw !== 'my_sanctuary') return raw;
    if (this.visitingNeighborSanctuary && this.visitingNeighborSanctuary.ownerName) {
      return `sanctuary:${this.visitingNeighborSanctuary.ownerName}`;
    }
    if (!this.isLoggedInAccount()) {
      return 'my_sanctuary';
    }
    const myName = this._getCurrentOwnerName();
    return myName ? `sanctuary:${myName}` : 'my_sanctuary';
  }

  _fetchPublicFishesFromServer() {
    const base = this._getApiBaseUrl();
    if (!base || typeof fetch !== 'function') return;
    fetch(`${base}/api/public-fishes`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || !data.ok || !Array.isArray(data.fishes)) return;
        const localList = this._loadPublicOceanFishesRegistry();
        const byKey = new Map();
        localList.forEach(it => {
          if (it && it.id) byKey.set(it.id, it);
        });
        const myOwnerId = this.isLoggedInAccount() ? this._getCurrentOwnerId() : '';
        data.fishes.forEach(rf => {
          if (!rf || !rf.id) return;
          const prev = byKey.get(rf.id);
          const mergedLikes = Math.max(
            Math.max(0, Math.floor(Number(rf.likes) || 0)),
            prev ? Math.max(0, Math.floor(Number(prev.likes) || 0)) : 0
          );
          byKey.set(rf.id, Object.assign({}, rf, { likes: mergedLikes }));
          if (myOwnerId && rf.ownerId === myOwnerId && Array.isArray(this.myCustomFishes)) {
            const mine = this.myCustomFishes.find(f => f && f.id === rf.id);
            if (mine && mergedLikes > (Number(mine.likes) || 0)) {
              mine.likes = mergedLikes;
            }
          }
        });
        const merged = Array.from(byKey.values())
          .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
          .slice(0, 20);
        this._savePublicOceanFishesRegistry(merged);
        if (typeof this._syncPersistentPublicCustomFishes === 'function') {
          this._syncPersistentPublicCustomFishes();
        }
      })
      .catch(() => {});
  }

  _loadPublicOceanFishesRegistry() {
    try {
      const raw = localStorage.getItem('mulseom_public_ocean_fishes_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(item => item && typeof item === 'object' && item.id).map(item => ({
        id: String(item.id),
        ownerId: String(item.ownerId || ''),
        ownerName: String(item.ownerName || '윤슬다이버').slice(0, 12),
        name: String(item.name || '바다친구').slice(0, 6),
        species: item.species === 'seadragon' ? 'turtle' : (item.species === 'sunfish' ? 'seal' : String(item.species || 'shark')),
        bodyColor: String(item.bodyColor || '#38bdf8'),
        finColor: String(item.finColor || '#38bdf8'),
        eyeStyle: String(item.eyeStyle || 'sparkle'),
        pattern: String(item.pattern || 'none'),
        finShape: String(item.finShape || 'basic'),
        accessory: String(item.accessory || 'none'),
        aura: String(item.aura || 'none'),
        likes: Math.max(0, Math.floor(Number(item.likes) || 0)),
        publicMode: item.publicMode === 'free' ? 'free' : 'buddy',
        updatedAt: Number(item.updatedAt) || Date.now()
      }));
    } catch (e) {
      return [];
    }
  }

  _savePublicOceanFishesRegistry(list) {
    try {
      const clean = Array.isArray(list) ? list.slice(0, 20) : [];
      localStorage.setItem('mulseom_public_ocean_fishes_v1', JSON.stringify(clean));
    } catch (e) {}
  }

  _syncMyFishToPublicOceanRegistry(fish) {
    if (!this.isLoggedInAccount() || !fish || fish.stage !== 'adult' || fish.habitat !== 'public') return;
    const ownerId = this._getCurrentOwnerId();
    const ownerName = this._getCurrentOwnerName();
    const list = this._loadPublicOceanFishesRegistry();
    const existing = list.find(it => it.id === fish.id || (ownerId && it.ownerId === ownerId));
    const mergedLikes = Math.max(
      Math.max(0, Math.floor(Number(fish.likes) || 0)),
      existing ? Math.max(0, Math.floor(Number(existing.likes) || 0)) : 0
    );
    fish.likes = mergedLikes;
    const nextEntry = {
      id: String(fish.id),
      ownerId,
      ownerName,
      name: String(fish.name || '바다친구').slice(0, 6),
      species: fish.species === 'seadragon' ? 'turtle' : (fish.species === 'sunfish' ? 'seal' : String(fish.species || 'shark')),
      bodyColor: String(fish.bodyColor || '#38bdf8'),
      finColor: String(fish.finColor || '#38bdf8'),
      eyeStyle: String(fish.eyeStyle || 'sparkle'),
      pattern: String(fish.pattern || 'none'),
      finShape: String(fish.finShape || 'basic'),
      accessory: String(fish.accessory || 'none'),
      aura: String(fish.aura || 'none'),
      likes: mergedLikes,
      publicMode: fish.publicMode === 'free' ? 'free' : 'buddy',
      updatedAt: Date.now()
    };
    const filtered = list.filter(it => it.id !== fish.id && (!ownerId || it.ownerId !== ownerId));
    filtered.unshift(nextEntry);
    this._savePublicOceanFishesRegistry(filtered);
  }

  _removeMyFishFromPublicOceanRegistry(fishId = '') {
    const ownerId = this._getCurrentOwnerId();
    const list = this._loadPublicOceanFishesRegistry();
    const next = list.filter(it => {
      if (fishId && it.id === fishId) return false;
      if (!fishId && ownerId && it.ownerId === ownerId) return false;
      return true;
    });
    if (next.length !== list.length) {
      this._savePublicOceanFishesRegistry(next);
    }
  }

  _saveAccountLocalFishBackup() {
    if (!this.isLoggedInAccount()) return;
    const ownerId = this._getCurrentOwnerId();
    if (!ownerId) return;
    try {
      const fishes = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
      localStorage.setItem('mulseom_my_custom_fishes_v1__' + ownerId, JSON.stringify(fishes));
      const outing = fishes.find(f => f && f.stage === 'adult' && f.habitat === 'public');
      if (outing) {
        this._syncMyFishToPublicOceanRegistry(outing);
      }
    } catch (e) {}
  }

  _mergeAccountLocalFishBackup() {
    if (!this.isLoggedInAccount() || !Array.isArray(this.myCustomFishes)) return;
    const ownerId = this._getCurrentOwnerId();
    const regList = this._loadPublicOceanFishesRegistry();
    let localFishes = [];
    if (ownerId) {
      try {
        const raw = localStorage.getItem('mulseom_my_custom_fishes_v1__' + ownerId);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) localFishes = parsed;
        }
      } catch (e) {}
    }
    this.myCustomFishes.forEach(f => {
      if (!f) return;
      const localMatch = localFishes.find(lf => lf && lf.id === f.id);
      const regMatch = regList.find(rf => rf && (rf.id === f.id || (ownerId && rf.ownerId === ownerId && f.stage === 'adult' && f.habitat === 'public')));
      const localLikes = localMatch ? Math.max(0, Math.floor(Number(localMatch.likes) || 0)) : 0;
      const regLikes = (regMatch && regMatch.id === f.id) ? Math.max(0, Math.floor(Number(regMatch.likes) || 0)) : 0;
      f.likes = Math.max(Math.max(0, Math.floor(Number(f.likes) || 0)), localLikes, regLikes);
      if (f.stage === 'adult' && regMatch && regMatch.id === f.id) {
        f.habitat = 'public';
        this.activeOutingFishId = f.id;
      }
    });
  }

  _incrementPersistentFishLikes(ownerId, fishId, nextLikes, ownerName = '') {
    const cleanLikes = Math.max(0, Math.floor(Number(nextLikes) || 0));
    const list = this._loadPublicOceanFishesRegistry();
    let changed = false;
    let resolvedOwnerId = ownerId || '';
    list.forEach(it => {
      if ((fishId && it.id === fishId) || (!fishId && ownerId && it.ownerId === ownerId) || (ownerName && it.ownerName === ownerName && it.id === fishId)) {
        it.likes = cleanLikes;
        it.updatedAt = Date.now();
        if (it.ownerId && !resolvedOwnerId) resolvedOwnerId = it.ownerId;
        changed = true;
      }
    });
    if (changed) {
      this._savePublicOceanFishesRegistry(list);
    }
    if (this.visitingNeighborSanctuary && Array.isArray(this.visitingNeighborSanctuary.fishes)) {
      this.visitingNeighborSanctuary.fishes.forEach(nf => {
        if (nf && (!fishId || nf.id === fishId)) {
          nf.likes = cleanLikes;
        }
      });
    }
    if (resolvedOwnerId) {
      try {
        const key = 'mulseom_my_custom_fishes_v1__' + resolvedOwnerId;
        const raw = localStorage.getItem(key);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            let arrChanged = false;
            arr.forEach(f => {
              if (f && (!fishId || f.id === fishId)) {
                f.likes = cleanLikes;
                arrChanged = true;
              }
            });
            if (arrChanged) {
              localStorage.setItem(key, JSON.stringify(arr));
            }
          }
        }
      } catch (e) {}
    }
  }

  _syncActiveBuddyChipUI() {
    const chip = document.getElementById('active-buddy-chip');
    const nameEl = document.getElementById('active-buddy-name');
    if (!this.creaturesMgr) return;
    const outingFish = this._getActiveOutingFish();
    const isCustomBuddyActive = Boolean(outingFish && outingFish.habitat === 'public' && outingFish.publicMode !== 'free');
    if (isCustomBuddyActive && this.creaturesMgr.buddyCreature) {
      // 단짝 동시 소환 겹침 원천 차단: 내 커스텀 물고기가 단짝 동행 중이면 야생 단짝은 자유 유영으로 전환
      this.creaturesMgr.clearBuddy();
    }
    const buddy = this.creaturesMgr.buddyCreature;
    const curBuddyId = (!isCustomBuddyActive && buddy && buddy.speciesId) ? buddy.speciesId : '';
    const netCustomFish = (this.isLoggedInAccount() && outingFish && outingFish.habitat === 'public')
      ? this._serializeCustomFishForNet(outingFish)
      : null;
    if (this.player && this.player.config) {
      this.player.config.buddySpeciesId = curBuddyId;
      this.player.config.customFish = netCustomFish;
    }
    const netSig = `${curBuddyId}|${netCustomFish ? JSON.stringify(netCustomFish) : ''}`;
    if (this._lastSyncedBuddyNetSig !== undefined && this._lastSyncedBuddyNetSig !== netSig) {
      this._lastSyncedBuddyNetSig = netSig;
      this._syncMyOnlineProfile();
    } else if (this._lastSyncedBuddyNetSig === undefined) {
      this._lastSyncedBuddyNetSig = netSig;
    }
    if (!chip || !nameEl) return;
    if (isCustomBuddyActive && this.activeSpace === 'public') {
      const spMeta = this._getMyFishSpeciesMeta(outingFish.species);
      nameEl.textContent = `${outingFish.name || spMeta.name}`;
      chip.classList.remove('hidden');
      return;
    }
    if (!buddy || !buddy.spec || this.activeSpace !== 'public') {
      chip.classList.add('hidden');
      return;
    }
    nameEl.textContent = `${buddy.spec.name}`;
    chip.classList.remove('hidden');
  }

  dismissActiveBuddy(showNotice = true) {
    const outingFish = this._getActiveOutingFish();
    if (outingFish && outingFish.habitat === 'public' && outingFish.publicMode !== 'free') {
      outingFish.publicMode = 'free';
      if (this._publicOutingFishInstance && this._publicOutingFishInstance.root && this.creaturesMgr) {
        const pos = this._publicOutingFishInstance.root.position;
        this._publicOutingFishInstance.freeSwimAngle = Math.atan2(pos.z, pos.x);
        this._publicOutingFishInstance.freeSwimRadius = Math.max(24.5, Math.min(37.5, Math.hypot(pos.x, pos.z)));
        this._publicOutingFishInstance.freeSwimDepth = Math.max(-2.6, Math.min(-1.2, pos.y));
        this.creaturesMgr.spawnHeartBubbles(pos, 6, true);
      }
      this._syncActiveBuddyChipUI();
      this._syncObservePanelUI();
      this._saveUserProfile();
      if (this.sound) this.sound.playPop();
      if (showNotice) {
        this.showToast('', `'${outingFish.name}'가 메인 해변을 자유롭게 헤엄쳐요`, '');
      }
      return outingFish;
    }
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
      this.showToast('🔥', `${occupiedNpc.cfg.name}님이 쉬고 있는 모닥불 좌석이에요`, '바로 옆의 비어 있는 통나무나 조개방석을 눌러 자리를 옮겨보세요!');
      return;
    }
    if (this.isPlayerResting && !this.restingAtSanctuary && this.currentHotSpringSeatIndex === seat.index) {
      this.sound.playPop();
      this.showToast('🔥', '지금 앉아 있는 모닥불 좌석이에요', '다른 비어 있는 통나무나 조개방석을 누르면 자리 이동하기 버튼이 나타납니다.');
      return;
    }

    this.pendingHotSpringSeat = seat;
    if (this.world && typeof this.world.setHighlightedHotSpringSeat === 'function') {
      this.world.setHighlightedHotSpringSeat(seat);
    }
    const bar = document.getElementById('hotspring-seat-move-bar');
    const lbl = document.getElementById('hotspring-seat-label');
    if (lbl) {
      const seatLabel = seat.label || (seat.tier === 'inner' ? '통나무 벤치' : '조개방석');
      lbl.textContent = `${seat.index + 1}번 ${seatLabel}`;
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
    this._pendingCampfireSeat = null;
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
      this.playerPos.y = this.world ? this.world.getGroundHeight(this.playerPos.x, this.playerPos.z) : 1.1;
      if (this.activeSpace === 'public' && this.waterState === 'land' && !this._onFloatingIceberg) {
        const sandBar = document.getElementById('sand-play-bar');
        if (sandBar) sandBar.classList.remove('hidden');
      }
    }
    this.player.group.position.copy(this.playerPos);
    this._updateHotSpringContextBtn();
    this._updateHotSpringRainbowState();
    if (showNotice) {
      this.sound.ensureReady();
      this.sound.playTowelRustle(this.playerPos);
      this.player.triggerHappy(1.4);
      this.showToast(
        '🙌',
        wasSanctuary
          ? (prevSanctMode === 'lie' ? '자리에서 가볍게 일어났어요!' : '의자에서 가볍게 일어났어요!')
          : '모닥불 자리에서 가볍게 일어났어요!',
        wasSanctuary
          ? '모래톱을 클릭해 자유롭게 돌아다니거나 아래 꾸미기 버튼으로 가구를 배치해보세요.'
          : '해변 백사장을 산책하거나 다른 통나무·조개방석을 눌러 자리를 옮겨보세요.'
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
        applyBtnState(btn, false, '일어나기', true, 'sanctuary');
        if (sanctDockRestBtn && this.activeSpace === 'my_sanctuary' && !this.isSanctuaryDecorating) {
          applyBtnState(sanctDockRestBtn, false, '일어나기', true);
        } else {
          applyBtnState(sanctDockRestBtn, true);
        }
      } else {
        applyBtnState(btn, false, '자리에서 일어나기', true, 'hotspring');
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
      if (this.waterState === 'land') {
        if (this.isLyingOnTowel) {
          applyBtnState(btn, false, '일어나기', true, 'towel');
          return;
        }
        const nearBed = typeof this.world.findNearestPublicSunbed === 'function'
          ? this.world.findNearestPublicSunbed(this.playerPos.x, this.playerPos.z, 2.75)
          : null;
        this._nearPublicSunbed = nearBed;
        if (nearBed) {
          const cleanBedLabel = nearBed.buttonLabel ? this._stripTextEmojis(nearBed.buttonLabel) : '';
          applyBtnState(btn, false, cleanBedLabel || (nearBed.mode === 'sit' ? '의자에 앉기' : '선베드에 눕기'), false, 'sunbed');
          return;
        }
      } else {
        this._nearPublicSunbed = null;
      }
      const hs = this.world.hotSpring;
      if (hs) {
        const dist = Math.hypot(this.playerPos.x - hs.x, this.playerPos.z - hs.z);
        if (dist <= (hs.proximityRadius || 6.8)) {
          const sitLabel = hs.rainbowActive
            ? '별빛 해변 모닥불 앉기'
            : '모닥불 앉기';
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
        const cleanPropLabel = nearProp.buttonLabel ? this._stripTextEmojis(nearProp.buttonLabel) : '';
        const actionLabel = cleanPropLabel || (nearProp.mode === 'lie' ? '눕기' : '앉기');
        const dockRestLabel = nearProp.mode === 'lie' ? '눕기' : '앉기';
        const nextMode = nearProp.mode || 'sit';
        const nextKind = nearProp.seatKindId || '';
        if (btn.dataset.restMode !== nextMode) btn.dataset.restMode = nextMode;
        if (btn.dataset.seatKindId !== nextKind) btn.dataset.seatKindId = nextKind;
        applyBtnState(btn, false, actionLabel, false, 'sanctuary');
        applyBtnState(sanctDockRestBtn, false, dockRestLabel, false);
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

    // 바닷속·수면·해변 어디에서나 해변 모닥불 통나무·조개방석 좌석으로 옮긴 뒤 육지(land) 착석 상태로 전환!
    this.targetWalkPoint = null;
    this._pendingCampfireSeat = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    if (this.joyVec) { this.joyVec.x = 0; this.joyVec.y = 0; }
    this._setWaterState('land');
    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) sandBar.classList.add('hidden');

    this.playerPos.set(chosenSeat.worldX, chosenSeat.worldY, chosenSeat.worldZ);
    this.playerRotY = chosenSeat.faceAngle;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;

    this._lastRestToggleMs = performance.now();
    this.isPlayerResting = true;
    this.restingAtSanctuary = false;
    this.currentHotSpringSeatIndex = chosenSeat.index;
    this.player.setTowelLying(false);
    this.player.setResting(true);

    this._updateHotSpringRainbowState();
    this._updateHotSpringContextBtn();

    const camDist = this._isMobileLayout() ? 8.6 : 7.6;
    this.controls.target.set(hs.x, hs.y + 0.82, hs.z);
    this.controls.setOrbitState(chosenSeat.faceAngle + Math.PI + 0.26, 1.24, camDist, !wasAlreadySeatedAtHS);
    if (!wasAlreadySeatedAtHS) {
      this._triggerSmoothSceneTransition(0.75, -0.035);
    } else {
      this.controls.update(0.016);
    }

    this.sound.playTowelRustle(this.playerPos);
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

    this.showToast('🔥', '해변 모닥불 라운지 착석', '모닥불 통나무에 옹기종기 앉아 파도 소리를 들으며 휴식 중입니다');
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
        const mobDist = 6.65;
        const mobCamY = 0.78;
        const mobLookY = -0.98;
        const camPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + mobCamY, this.playerPos.z + mobDist);
        const lookAtPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + mobLookY, this.playerPos.z);
        this.camera.position.copy(camPos);
        this.camera.lookAt(lookAtPos);
      } else {
        const shiftRight = 0.82;
        const camPos = new THREE.Vector3(this.playerPos.x + shiftRight, this.playerPos.y + 0.88, this.playerPos.z + 4.45);
        const lookAtPos = new THREE.Vector3(this.playerPos.x + shiftRight, this.playerPos.y + 0.76, this.playerPos.z);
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
    if (iconEl) {
      iconEl.textContent = '';
      iconEl.style.display = 'none';
    }
    if (labelEl) labelEl.textContent = labelText;
    if (chillBtn) chillBtn.textContent = mood.label;

    const chillBtnEl = document.getElementById('chill-btn');
    const chillTimeLabel = document.getElementById('chill-time-label');
    const chillTimeSvg = document.getElementById('chill-time-svg');
    const shortMoodName = mood.id === 'sunset' ? '노을' : (mood.id === 'moonlight' ? '밤' : '낮');
    if (chillBtnEl) {
      chillBtnEl.classList.toggle('manual-sky', !this.autoKoreaTimeMood);
    }
    if (chillTimeLabel) chillTimeLabel.textContent = shortMoodName;
    if (chillTimeSvg) {
      if (mood.id === 'sunset') {
        chillTimeSvg.innerHTML = '<path d="M12 3v3M5.64 6.64l2.12 2.12M18.36 6.64l-2.12 2.12M4 14a8 8 0 0 1 16 0M2 18h20M6 21h12"></path>';
      } else if (mood.id === 'moonlight') {
        chillTimeSvg.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
      } else {
        chillTimeSvg.innerHTML = '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>';
      }
    }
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

    const kstInfo = this._getKoreaTimeMoodInfo();
    const nextIdx = (this.moodIndex + 1) % OCEAN_MOODS.length;

    if (nextIdx === kstInfo.index) {
      this.autoKoreaTimeMood = true;
      this.manualMoodStepCount = 0;
      this._applyMoodState(nextIdx, false, kstInfo);
      const mood = OCEAN_MOODS[nextIdx];
      const shortName = mood.id === 'sunset' ? '노을' : (mood.id === 'moonlight' ? '밤' : '낮');
      this.showToast('', `현재 시간(${kstInfo.timeStr} · ${shortName}) 자동 맞춤으로 돌아왔어요`, '');
    } else {
      this.autoKoreaTimeMood = false;
      this.manualMoodStepCount = (this.manualMoodStepCount || 0) + 1;
      this._applyMoodState(nextIdx, false, kstInfo);
      const mood = OCEAN_MOODS[nextIdx];
      const shortName = mood.id === 'sunset' ? '노을' : (mood.id === 'moonlight' ? '밤' : '낮');
      this.showToast('', `${shortName} 시간대로 변경했어요 (내 화면에만 적용)`, '');
    }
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
    ctx.fillText(`머문 시간 ${stayMins}분 · 남긴 조개편지 ${shellsCount}개`, cardW - pad - 6, textY + 50);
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
      chillVideoBtn.textContent = this.isRecordingVideo ? '완료' : '영상';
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
        powerBtn.textContent = '켜짐';
        powerBtn.classList.add('on');
      } else {
        powerBtn.textContent = '꺼짐';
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
          powerBtn.textContent = '켜짐';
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
          powerBtn.textContent = '켜짐';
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
      const nickInput = document.getElementById('nickname-input');
      const typedName = nickInput && nickInput.value ? nickInput.value.trim() : '';
      if (typedName && this.player && this.player.config) {
        const cleanTyped = (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.cleanName === 'function')
          ? window.Game.ChatFilter.cleanName(typedName, this.player.config.name || '윤슬다이버', 16)
          : typedName.slice(0, 16);
        if (cleanTyped) {
          this.player.config.name = cleanTyped;
        }
      }
      if (this.player && this.player.config) {
        this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);
      }
      this.saveCurrentCustomFishName(true);
      const curFish = Array.isArray(this.myCustomFishes) ? this.myCustomFishes[this.selectedMyFishIndex] : null;
      if (curFish && this.fishCustomPreviewOverrides && this.fishCustomPreviewOverrides.fishId === curFish.id) {
        const ov = this.fishCustomPreviewOverrides;
        if (ov.bodyColor) curFish.bodyColor = ov.bodyColor;
        if (ov.finColor) curFish.finColor = ov.finColor;
        if (ov.eyeStyle) curFish.eyeStyle = ov.eyeStyle;
        if (ov.pattern) curFish.pattern = ov.pattern;
        if (ov.finShape) curFish.finShape = ov.finShape;
        if (ov.accessory) curFish.accessory = ov.accessory;
        if (ov.aura) curFish.aura = ov.aura;
      }
      guestCarry = this._buildCurrentProfilePayload(true);
    } catch (e) {
      guestCarry = null;
    }
    this.sound.ensureReady();
    this.sound.playPop();
    return auth.startLogin(provider, guestCarry);
  }

  applyLateBootLogin() {
    const auth = this._cloudAuth();
    if (!auth || !auth.isLoggedIn()) return false;
    const loaded = this._loadSavedProfile();
    this.isReturningAccountOnBoot = true;
    if (this.isWardrobeOpen || this.isFirstStart) {
      this.isWardrobeOpen = false;
      this.isFirstStart = false;
      document.body.classList.remove('wardrobe-open', 'start-studio-mode');
      const wp = document.getElementById('wardrobe-panel');
      if (wp) wp.classList.add('hidden');
      this._setStartStudioSceneMode(false);
      this._focusCameraForWardrobe(false);
    }
    if (loaded) {
      this._applyAccountProfileToLiveSession(loaded);
    } else {
      this._refreshAccountUI();
      this._updateSanctuaryHUD();
      this._syncSanctuarySaveHint();
    }
    this._applyCloudBootGrant();
    this._syncMyOnlineProfile();
    return true;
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
    if (this.isLoggedInAccount() && auth.inheritedFishName) {
      const inheritedName = auth.inheritedFishName;
      auth.inheritedFishName = '';
      if (Array.isArray(this.myCustomFishes) && this.myCustomFishes.length > 0) {
        this.selectedMyFishIndex = this.myCustomFishes.length - 1;
      }
      setTimeout(() => {
        this.showToast(
          '🐠',
          `방금 키운 '${inheritedName}'이(가) 내 계정에 안전하게 영구 저장되었어요!`,
          '이제 메인 해변 외출, 먼 대양으로 독립시키기, 두 번째 새 알 맞이가 모두 가능해요!'
        );
      }, 650);
    }
    if (!this.isLoggedInAccount() || !auth.grant) return;
    const daily = Math.max(0, Math.floor(Number(auth.grant.daily) || 0));
    const welcome = Math.max(0, Math.floor(Number(auth.grant.welcome) || 0));
    auth.grant = null;
    const total = daily + welcome;
    if (total <= 0) return;
    this.addTreasure('seaglass', total, true);
  }

  async logoutAccountToGuest() {
    const wasInSanctuary = (this.activeSpace === 'my_sanctuary');
    if (this.isSanctuaryDecorating) {
      if (this.activeSpace === 'public' && this._canEditMainPublicBeach() && this.world && typeof this.world.exportMainBeachCustomLayout === 'function') {
        const currentMainLayout = this.world.exportMainBeachCustomLayout();
        this._mainBeachDecorSnapshot = currentMainLayout;
        try {
          localStorage.setItem('mulseom_main_beach_layout_v1', JSON.stringify(currentMainLayout));
        } catch (e) {}
        try {
          await this._saveMainBeachLayoutToServer(currentMainLayout);
        } catch (e) {}
      }
      this.setSanctuaryDecorateMode(false, false);
    }
    const auth = this._cloudAuth();
    if (this.isLoggedInAccount()) {
      const payload = this._buildCurrentProfilePayload(false);
      this.savedProfile = payload;
      this._syncMySanctuaryToNeighborRegistry();
      if (auth && typeof auth.scheduleSave === 'function') auth.scheduleSave(payload);
      if (auth && typeof auth.flush === 'function') {
        try {
          await auth.flush(true);
        } catch (e) {}
      }
    }
    if (auth) auth.logout();
    this.activeAccountKey = null;
    this.activeAccountInfo = null;
    this.linkedProvider = null;
    this.resetToGuestDefaults();
    this.sound.ensureReady();
    this.sound.playPop();
    if (wasInSanctuary) {
      this.showToast('🏖️', '로그아웃해서 내 개인해변으로 이동했어요', '비회원 방문자 모드로 전환되었습니다.');
    } else {
      this.showToast('🫧', '로그아웃했어요 · 방문자 모드', '');
    }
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
          { id: 'island-2', num: 2, name: '채널 2 · 산호 여울', shortLabel: '채널 2', desc: '형형색색 산호와 물고기가 모이는 여울' }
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
    let targetRoom = String(channelId || 'island-1').trim();
    if (targetRoom.startsWith('island-') && targetRoom !== 'island-1' && targetRoom !== 'island-2') {
      targetRoom = 'island-1';
    }
    if (this.online.room === targetRoom) {
      this.closeChannelModal();
      this.showToast('🌊', `이미 ${channelName || '해당 채널'}에 접속 중이에요`, '');
      return;
    }
    // 이전 채널의 원격 조개편지 정리 (새 채널 입장 시 해당 채널의 조개편지 수신)
    if (this.world) {
      this.world.clearBeachShells();
    }
    const switched = this.online.switchRoom(targetRoom);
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
    summaryStats.textContent = `수집 도감 ${found}/${total}종 · ${buddy ? `단짝 ${buddy.name}` : '단짝 친구 없음'}`;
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
    this._updateSanctuaryHUD();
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
      isSanctuaryDecor: false,
      presetItem,
      craftInfo,
      slotKey: slotKey || craftInfo.slot
    };
    this._renderWardrobeUnlockModal();
    const modal = document.getElementById('wardrobe-unlock-modal');
    if (modal) modal.classList.remove('hidden');
  }

  openSanctuaryDecorUnlockModal(decorDef) {
    if (!decorDef || !decorDef.unlockId) return;
    this._pendingWardrobeUnlock = {
      isSanctuaryDecor: true,
      decorDef,
      craftInfo: {
        id: decorDef.unlockId,
        label: decorDef.label,
        desc: decorDef.desc || '무지개 자개와 별모래로 영구 해금하는 레어 해변 소품이에요',
        cost: decorDef.cost || { seaglass: 0, pearl: 12, starsand: 8 }
      }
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
    const { presetItem, craftInfo, slotKey, isSanctuaryDecor, decorDef } = pending;
    const cost = craftInfo.cost || { seaglass: 0, pearl: 0, starsand: 0 };
    const ownSg = Math.max(0, Math.floor(Number(this.treasures.seaglass) || 0));
    const ownPr = Math.max(0, Math.floor(Number(this.treasures.pearl) || 0));
    const ownSs = Math.max(0, Math.floor(Number(this.treasures.starsand) || 0));
    const reqSg = cost.seaglass || 0;
    const reqPr = cost.pearl || 0;
    const reqSs = cost.starsand || 0;
    const canBuy = this._canAffordCost(cost);

    const titleEl = document.getElementById('wardrobe-unlock-title');
    const thumbEl = document.getElementById('wardrobe-unlock-thumb');
    const nameEl = document.getElementById('wardrobe-unlock-item-name');
    const descEl = document.getElementById('wardrobe-unlock-desc');
    const needLineEl = document.getElementById('wardrobe-unlock-need-line');
    const statusEl = document.getElementById('wardrobe-unlock-status');
    const confirmBtn = document.getElementById('confirm-wardrobe-unlock-btn');

    if (titleEl) {
      titleEl.textContent = isSanctuaryDecor ? '레어 해변 소품 해금' : '바다 보물 한정 코디 해금';
    }
    if (isSanctuaryDecor && decorDef) {
      if (thumbEl && window.Game && typeof window.Game.getSanctuaryDecorThumbUrl === 'function') {
        thumbEl.src = window.Game.getSanctuaryDecorThumbUrl(decorDef.id);
        thumbEl.alt = decorDef.label;
      }
      if (nameEl) nameEl.textContent = decorDef.label;
      if (descEl) descEl.textContent = craftInfo.desc || '무지개 자개와 별모래로 영구 해금하는 레어 해변 소품이에요';
      if (needLineEl) {
        needLineEl.textContent = `무지개 자개 ${reqPr}개 · 별모래 ${reqSs}개가 필요해요 (한 번 해금하면 자유 배치 가능)`;
      }
    } else {
      if (thumbEl && window.Game && typeof window.Game.getWardrobeItemThumbUrl === 'function') {
        thumbEl.src = window.Game.getWardrobeItemThumbUrl(slotKey, presetItem.id, this._wardrobeThumbOpts());
        thumbEl.alt = craftInfo.label;
      }
      const cleanName = (craftInfo.label || (presetItem && presetItem.label) || '').replace(/^[^\s가-힣]+\s/, '');
      if (nameEl) nameEl.textContent = cleanName || craftInfo.label;
      if (descEl) descEl.textContent = craftInfo.desc || '바다 보물로 영구 해금하는 스페셜 코디예요';
      if (needLineEl) {
        needLineEl.textContent = `무지개 자개 ${reqPr}개 · 별모래 ${reqSs}개가 필요해요 (바다유리는 바다친구 친목 전용)`;
      }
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
        statusEl.textContent = isSanctuaryDecor
          ? '필요한 자개와 별모래를 모두 모았어요! 지금 바로 영구 해금하고 해변 아지트에 배치할 수 있어요.'
          : '필요한 자개와 별모래를 모두 모았어요! 지금 바로 영구 해금하고 입어볼 수 있어요.';
      } else {
        const lackParts = [];
        if (ownPr < reqPr) lackParts.push(`무지개 자개 ${reqPr - ownPr}개`);
        if (ownSs < reqSs) lackParts.push(`별모래 ${reqSs - ownSs}개`);
        statusEl.textContent = `조금만 더 모아보세요! (${lackParts.join(' · ')} 더 필요 · 바다생물 교감·심해 보물·보석상자에서 획득)`;
      }
    }
    if (confirmBtn) {
      confirmBtn.classList.toggle('ready', canBuy);
      confirmBtn.classList.toggle('short', !canBuy);
      confirmBtn.textContent = canBuy
        ? (isSanctuaryDecor ? '보물로 해금하고 선택하기' : '보물로 해금하고 착용하기')
        : '보물이 조금 더 필요해요';
    }
  }

  _renderSanctuaryModal() {
    this._syncTreasureHudUI();
  }

  visitCoralSanctuary(sitDown = false) {
    if (!this.world || !this.world.sanctuary) return;
    if (this.visitingNeighborSanctuary) {
      this._exitNeighborSanctuaryRestoreMine();
    }
    this._movingSanctuaryShellEntry = null;
    if (this.isWardrobeOpen) this.closeWardrobe();
    if (this.isChillMode) this.toggleChillMode(false);
    if (this.isLyingOnTowel) this.toggleBeachTowelRest(true, true);
    this._pendingSanctuaryRestProp = null;
    this.closeCreatureObservePanel();
    this.closeDiverCardPopover();

    const sc = this.world.sanctuary;
    ['sanctuary-modal', 'spots-modal', 'book-modal', 'admin-shell-modal', 'sound-mixer-modal', 'friends-modal', 'account-modal', 'photo-modal', 'shell-write-modal', 'shell-read-modal', 'shell-pickup-confirm-modal', 'spot-discovery-banner', 'neighbor-cheer-modal', 'sanctuary-guestbook-modal'].forEach(id => {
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
    this._syncMyCustomFish3DEntities();
    this._syncSpaceReturnBarUI();
    this._syncMySanctuaryToNeighborRegistry();
    this._syncSanctuaryCheerShells3D();
    this._fetchMyLatestSanctuaryGuestbookFromServer();
    const claimedCheerNotice = this._claimUnrewardedSanctuaryGuestbookCheers();
    if (!claimedCheerNotice) {
      const subNote = '모래톱을 클릭해 돌아다니며 의자와 해변타올에서 쉬어보세요! 아래 꾸미기 버튼을 누르면 나만의 해변을 꾸밀 수 있어요.';
      this.showToast('🏖️', '내 해변 아지트 입장!', subNote);
    }
    this._completeSeaStrollStep('map');
  }

  openSanctuaryPropPopover(item) {
    if (!item || (this.activeSpace !== 'my_sanctuary' && !(this.activeSpace === 'public' && this._canEditMainPublicBeach())) || this.visitingNeighborSanctuary) return;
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
    const sanctDockCancelBtn = document.getElementById('sanctuary-dock-cancel-btn');
    const sanctDecoCancelBtn = document.getElementById('sanctuary-deco-cancel-btn');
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
    if (sanctDockCancelBtn) {
      sanctDockCancelBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.cancelSanctuaryDecorateMode(true);
      });
    }
    if (sanctDecoCancelBtn) {
      sanctDecoCancelBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.cancelSanctuaryDecorateMode(true);
      });
    }
    if (sanctDecoDoneBtn) {
      sanctDecoDoneBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.setSanctuaryDecorateMode(false, true, false);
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
        if (!this.isSanctuaryDecorating) {
          this._saveUserProfile();
        }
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
        const { craftInfo, slotKey, isSanctuaryDecor, decorDef } = pending;
        if (this.unlockedCraftIds.includes(craftInfo.id)) {
          if (isSanctuaryDecor && decorDef) {
            this.selectedSanctuaryDecorId = decorDef.id;
            this._renderSanctuaryDecorItems();
          } else if (slotKey) {
            this.player.applyConfig({ [slotKey]: craftInfo.id });
            this._refreshWardrobeLocks();
          }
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
        this.player.triggerWave(2.2);
        this.sound.ensureReady();
        this.sound.playTreasureChime();
        this._syncTreasureHudUI();
        if (isSanctuaryDecor && decorDef) {
          this.selectedSanctuaryDecorId = decorDef.id;
          this._renderSanctuaryDecorItems();
          this._syncSanctuarySaveHint();
          this._saveUserProfile();
          this.closeWardrobeUnlockModal();
          this.showToast('🎉', `${decorDef.label} 해금 완료!`, '모래톱 위 원하는 곳을 눌러 나만의 해변에 자유롭게 배치해보세요!');
        } else {
          this.player.applyConfig({ [slotKey]: craftInfo.id });
          this._refreshWardrobeLocks();
          this._saveUserProfile();
          this.closeWardrobeUnlockModal();
          this.showToast('🎉', `${craftInfo.label} 해금 및 착용 완료!`, '옷장에 영구 등록되어 언제든 자유롭게 갈아입을 수 있어요!');
        }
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
    const neighborSurfBtn = document.getElementById('neighbor-surf-btn');
    if (neighborSurfBtn) {
      neighborSurfBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        if (!this.isLoggedInAccount()) {
          this.showToast('', '로그인하면 친구와 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
          this.openAccountModal('profile', true);
          return;
        }
        this.openFriendsModal();
      });
    }
    const returnMySanctBtn = document.getElementById('return-my-sanctuary-btn');
    if (returnMySanctBtn) {
      returnMySanctBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        this.visitCoralSanctuary(false);
      });
    }
    const sanctGuestbookBtn = document.getElementById('sanctuary-guestbook-btn');
    if (sanctGuestbookBtn) {
      sanctGuestbookBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        if (!this.isLoggedInAccount()) {
          this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
          this.openAccountModal('profile', true);
          return;
        }
        this.openSanctuaryGuestbookModal();
      });
    }
    const neighborCheerBtn = document.getElementById('neighbor-cheer-btn');
    if (neighborCheerBtn) {
      neighborCheerBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        this.openNeighborCheerModal();
      });
    }
    const closeNeighborCheerBtn = document.getElementById('close-neighbor-cheer-btn');
    const neighborCheerModal = document.getElementById('neighbor-cheer-modal');
    if (closeNeighborCheerBtn) {
      closeNeighborCheerBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeNeighborCheerModal();
      });
    }
    if (neighborCheerModal) {
      neighborCheerModal.addEventListener('click', e => {
        if (e.target === neighborCheerModal) {
          this.sound.playPop();
          this.closeNeighborCheerModal();
        }
      });
    }
    document.querySelectorAll('.neighbor-cheer-opt-btn[data-msg]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const msgText = btn.getAttribute('data-msg') || '';
        this.submitNeighborCheerMessage(msgText);
      });
    });
    const closeGuestbookBtn = document.getElementById('close-sanctuary-guestbook-btn');
    const closeGuestbookFooterBtn = document.getElementById('close-sanctuary-guestbook-footer-btn');
    const guestbookModal = document.getElementById('sanctuary-guestbook-modal');
    if (closeGuestbookBtn) {
      closeGuestbookBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeSanctuaryGuestbookModal();
      });
    }
    if (closeGuestbookFooterBtn) {
      closeGuestbookFooterBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeSanctuaryGuestbookModal();
      });
    }
    if (guestbookModal) {
      guestbookModal.addEventListener('click', e => {
        if (e.target === guestbookModal) {
          this.sound.playPop();
          this.closeSanctuaryGuestbookModal();
        }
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
      this._renderSanctuaryDecorItems();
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
        if (!this.isSanctuaryDecorating) {
          this._saveUserProfile();
        }
        this.sound.playPop();
        this.showToast('🏖️', '내 해변 아지트 소품을 모두 가방에 담았어요', '[완료]를 누르면 저장되고, [저장하지 않고 나가기]를 누르면 이전 배치로 돌아가요!');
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

  _renderSanctuaryDecorItems() {
    const box = document.getElementById('sanctuary-deco-items');
    if (!box) return;
    const catalog = (window.Game && window.Game.SANCTUARY_DECOR_CATALOG) || [];
    if (!this.selectedSanctuaryDecorId) {
      this.selectedSanctuaryDecorId = 'parasol';
    }
    const unlockedList = Array.isArray(this.unlockedCraftIds) ? this.unlockedCraftIds : [];
    const isMainOwnerEdit = Boolean(this.activeSpace === 'public' && this._canEditMainPublicBeach());
    if (!isMainOwnerEdit && this.selectedSanctuaryDecorId) {
      const selItem = catalog.find(it => it && it.id === this.selectedSanctuaryDecorId);
      if (selItem && selItem.mainBeachOnly) {
        this.selectedSanctuaryDecorId = 'parasol';
      }
    }
    box.innerHTML = '';

    catalog.forEach(item => {
      if (!item || !item.id) return;
      if (item.mainBeachOnly && !isMainOwnerEdit) return;
      const isRare = Boolean(item.rare && item.unlockId);
      const isLocked = Boolean(isRare && !isMainOwnerEdit && !unlockedList.includes(item.unlockId));
      const isSelected = this.selectedSanctuaryDecorId === item.id && !isLocked;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.decorId = item.id;
      btn.title = item.label;
      btn.className = 'chip-btn wardrobe-item-card sanct-deco-card title-font'
        + (isSelected ? ' selected active' : '')
        + (isRare ? ' rare-sanct-card' : '')
        + (isLocked ? ' locked-treasure' : '');

      const img = document.createElement('img');
      img.className = 'w-item-thumb sanct-item-thumb';
      img.alt = item.label;
      img.draggable = false;
      if (window.Game && typeof window.Game.getSanctuaryDecorThumbUrl === 'function') {
        img.src = window.Game.getSanctuaryDecorThumbUrl(item.id);
      }
      btn.appendChild(img);

      const label = document.createElement('span');
      label.className = 'w-item-label sanct-item-label';
      label.textContent = item.label;
      btn.appendChild(label);

      if (isLocked) {
        const lock = document.createElement('span');
        lock.className = 'w-item-lock';
        lock.textContent = '';
        btn.appendChild(lock);

        const costTag = document.createElement('span');
        costTag.className = 'sanct-rare-cost';
        const pr = (item.cost && item.cost.pearl) || 0;
        const ss = (item.cost && item.cost.starsand) || 0;
        costTag.textContent = `자개 ${pr} · 별모래 ${ss}`;
        btn.appendChild(costTag);
      } else if (isRare) {
        const rareBadge = document.createElement('span');
        rareBadge.className = 'sanct-rare-badge';
        rareBadge.textContent = '레어';
        btn.appendChild(rareBadge);
      }

      btn.addEventListener('click', e => {
        e.stopPropagation();
        const ownerBypass = Boolean(this.activeSpace === 'public' && this._canEditMainPublicBeach());
        const stillLocked = Boolean(isRare && !ownerBypass && !(Array.isArray(this.unlockedCraftIds) && this.unlockedCraftIds.includes(item.unlockId)));
        if (stillLocked) {
          this.sound.ensureReady();
          this.sound.playPop();
          this.openSanctuaryDecorUnlockModal(item);
          return;
        }
        this.selectedSanctuaryDecorId = item.id;
        this.closeSanctuaryPropPopover();
        box.querySelectorAll('.sanct-deco-card').forEach(c => {
          const activeNow = c === btn;
          c.classList.toggle('selected', activeNow);
          c.classList.toggle('active', activeNow);
        });
        this._syncSanctuarySaveHint();
        this.sound.playPop();
      });

      box.appendChild(btn);
    });
  }

  resetStarterSanctuaryDecor() {
    if (this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    this.closeSanctuaryPropPopover();
    if (this.activeSpace === 'public' && this._canEditMainPublicBeach()) {
      if (this.world && typeof this.world.applyDefaultMainBeachStarter === 'function') {
        this.world.applyDefaultMainBeachStarter(false);
      }
    } else {
      this._hasVisitedSanctuaryOnce = true;
      this.world.applyDefaultSanctuaryStarter(false);
    }
    this._syncSanctuarySaveHint();
    this._updateHotSpringContextBtn();
    if (this.world && this.playerPos) {
      this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    }
    if (!this.isSanctuaryDecorating && this.activeSpace === 'my_sanctuary') {
      this._saveUserProfile();
    }
    this.sound.ensureReady();
    this.sound.playShellDrop(false, this.playerPos);
    this.showToast('🏖️', '파라솔·해변의자·해변타올 기본 배치를 놓았어요!', '[완료]를 누르면 저장되고, [저장하지 않고 나가기]를 누르면 이전 배치로 돌아가요!');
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
    let gatherCount = 0; // 기본 3명의 NPC가 모닥불에서 휴식 중
    for (let i = 0, len = this.npcs.length; i < len; i++) {
      if (this.npcs[i] && this.npcs[i].restSeat) gatherCount++;
    }
    const inPublic = this.activeSpace === 'public';
    const playerDist = inPublic ? Math.hypot(this.playerPos.x - hs.x, this.playerPos.z - hs.z) : 999;
    if (inPublic && ((this.isPlayerResting && !this.restingAtSanctuary) || playerDist <= 7.5)) {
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
    const nextTopLabel = rainbowOn ? '별빛 해변 모닥불' : '해변 모닥불 라운지';
    if (topLabel && topLabel.textContent !== nextTopLabel) {
      topLabel.textContent = nextTopLabel;
    }

    if (rainbowOn && !prevRainbow && !this.hotSpringRainbowNotified && !this.isWardrobeOpen) {
      this.hotSpringRainbowNotified = true;
      this.sound.ensureReady();
      this.sound.playCoopWhaleBubble();
      this.showToast(
        '✨',
        `해변 모닥불에 ${gatherCount}명이 모여 별똥별 반딧불이가 피어났어요`,
        '다이버들의 온기가 더해져 모닥불 둘레로 황금빛 반딧불이와 별빛 불티가 감돌아요.'
      );
    } else if (!rainbowOn && playerDist > 11.0) {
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

  openSpotsModal() {
    const spotsModal = document.getElementById('spots-modal');
    if (!spotsModal) return;
    this.sound.ensureReady();
    this.sound.playPop();
    this._renderSpotsModal();
    spotsModal.classList.remove('hidden');
  }

  _setupSpotsAndObserveUI() {
    const spotsBtn = document.getElementById('spots-btn');
    const spotsModal = document.getElementById('spots-modal');
    const closeSpotsBtn = document.getElementById('close-spots-btn');
    const signpostBtn = document.getElementById('beach-map-signpost-btn');

    this._refreshSpotsButtonLabel();

    if (spotsBtn && spotsModal) {
      spotsBtn.addEventListener('click', () => {
        this.openSpotsModal();
      });
    }
    if (signpostBtn) {
      signpostBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.openSpotsModal();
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
        this.returnToPublicOcean(true);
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
    const obsAffText = document.getElementById('obs-affinity-text');
    if (obsAffText) {
      obsAffText.addEventListener('click', e => {
        if (this.observingCreature && this.observingCreature.isRemoteCustomFish) {
          e.stopPropagation();
          this.toggleRemoteCustomFishLike();
        }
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
        const c = this.observingCreature;
        if (c.isRemoteCustomFish) return;
        if (c.isMyPublicCustomFish && c.fishRef) {
          const nextMode = c.fishRef.publicMode === 'free' ? 'buddy' : 'free';
          this.followingCreature = null;
          this.approachingCreature = null;
          this.setCustomFishHabitat(c.fishRef, 'public', nextMode);
          if (c.root && this.creaturesMgr) {
            this.sound.ensureReady();
            this.sound.playBubbleRing(c.root.position);
            this.creaturesMgr.spawnHeartBubbles(c.root.position, 10, true);
          }
          if (nextMode === 'free') {
            this.showToast('', `'${c.fishRef.name}'가 메인 해변을 자유롭게 헤엄쳐요`, '');
          } else {
            this.showToast('', `'${c.fishRef.name}'가 내 곁을 따라다녀요`, '');
          }
          this._syncObservePanelUI();
          return;
        }
        const spec = c.spec;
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
          const outingFish = typeof this._getPublicOutingCustomFish === 'function' ? this._getPublicOutingCustomFish() : null;
          if (outingFish && outingFish.publicMode !== 'free') {
            outingFish.publicMode = 'free';
          }
          this._syncActiveBuddyChipUI();
          this._saveUserProfile();
          this.sound.ensureReady();
          this.sound.playBubbleRing(this.observingCreature.root.position);
          this.creaturesMgr.spawnHeartBubbles(this.observingCreature.root.position, 12, true);
          this._syncObservePanelUI();
          this._showBuddyCompleteSpeechBubble(spec && spec.name);
        }
      });
    }
  }

  _refreshSpotsButtonLabel() {
    const lbl = document.getElementById('spots-btn-label');
    if (lbl) lbl.textContent = '주요 쉼터';
  }

  _renderSpotsModal() {
    const sanctBadgeEl = document.getElementById('spots-sanctuary-buddy-badge');
    const sanctVisitorsEl = document.getElementById('spots-sanctuary-visitors');
    if (sanctBadgeEl) {
      sanctBadgeEl.textContent = '나만의 해변';
    }
    if (sanctVisitorsEl) {
      sanctVisitorsEl.textContent = '다양한 해변 소품과 레어 아이템으로 나만의 해변을 꾸며보세요';
    }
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

  toggleRemoteCustomFishLike() {
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!this.observingCreature || !this.observingCreature.isRemoteCustomFish || !inAllowedSpace) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    this._faceCreatureSmoothly(c, 1.0);
    const fishKey = this._getCustomFishLikeKey(c);
    const likedSet = this._ensureLikedCustomFishIds();
    const wasLiked = fishKey ? likedSet.has(fishKey) : false;
    const nextLiked = !wasLiked;
    if (fishKey) {
      if (nextLiked) likedSet.add(fishKey);
      else likedSet.delete(fishKey);
      this._saveLikedCustomFishIds();
    }
    if (c.fishData) {
      const curLikes = Math.max(0, Math.floor(Number(c.fishData.likes) || 0));
      c.fishData.likes = nextLiked ? Math.max(1, curLikes + 1) : Math.max(0, curLikes - 1);
      this._incrementPersistentFishLikes(c.ownerId || '', c.fishData.id || '', c.fishData.likes, c.ownerName || '');
      this._postSanctuaryCheerToServer({
        targetOwnerName: c.ownerName || '',
        targetOwnerId: c.ownerId || '',
        fishId: c.fishData.id || '',
        delta: nextLiked ? 1 : -1
      });
    }
    if (nextLiked) {
      if (this.creaturesMgr && typeof this.creaturesMgr.spawnEmoteVFX === 'function' && c.root) {
        this.creaturesMgr.spawnEmoteVFX('heart', c.root.position, this.playerRotY || 0, true);
      }
      if (c.instanceRef) {
        c.instanceRef.barrelRollTimer = 0.95;
        c.instanceRef.pettingAnimTimer = 2.2;
        c.instanceRef.happySpinTimer = 1.15;
        c.instanceRef.excitedTimer = 1.8;
      }
      if (this.creaturesMgr && c.root) {
        this.creaturesMgr.spawnHeartBubbles(c.root.position, 12, true);
        this.creaturesMgr.spawnBubbleRing(c.root.position, false);
      }
      if (this.sound && c.root) {
        this.sound.playFishTouch(c.root.position);
      }
      if (this.player) {
        this.player.triggerHappy(1.6);
      }
    } else if (this.sound) {
      this.sound.playPop();
    }
    this._syncObservePanelUI();
  }

  petObservedCreature() {
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!this.observingCreature || !inAllowedSpace) return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    if (c.isRemoteCustomFish) {
      this._faceCreatureSmoothly(c, 1.0);
      const fishKey = this._getCustomFishLikeKey(c);
      const likedSet = this._ensureLikedCustomFishIds();
      const wasLiked = fishKey ? likedSet.has(fishKey) : false;
      const ownerName = c.ownerName || '다이버';
      const fishName = (c.fishData && c.fishData.name) ? c.fishData.name : '바다친구';
      if (!wasLiked) {
        if (fishKey) {
          likedSet.add(fishKey);
          this._saveLikedCustomFishIds();
        }
        if (c.fishData) {
          const curLikes = Math.max(0, Math.floor(Number(c.fishData.likes) || 0));
          c.fishData.likes = Math.max(1, curLikes + 1);
          this._incrementPersistentFishLikes(c.ownerId || '', c.fishData.id || '', c.fishData.likes, ownerName);
          this._postSanctuaryCheerToServer({
            targetOwnerName: ownerName,
            targetOwnerId: c.ownerId || '',
            fishId: c.fishData.id || '',
            delta: 1
          });
        }
        this.addTreasure('seaglass', 3);
        this.showCustomFishSpeechBubble(c, `헤헤 간지러워! 고마워서 바다유리 3개를 줄게 💎`, 4.8);
      } else {
        const petReplies = [
          `헤헤 쓰다듬어 줘서 기분 최고야! 💖`,
          `${ownerName}님께도 내 신난 마음을 전해줄게 🫧`,
          `반가워! 나랑 나란히 바닷속 산책도 할래? 🌊`
        ];
        const pick = petReplies[Math.floor(Math.random() * petReplies.length)];
        this.showCustomFishSpeechBubble(c, pick, 4.2);
      }
      if (this.creaturesMgr && typeof this.creaturesMgr.spawnEmoteVFX === 'function' && c.root) {
        this.creaturesMgr.spawnEmoteVFX('heart', c.root.position, this.playerRotY || 0, true);
      }
      if (c.instanceRef) {
        c.instanceRef.barrelRollTimer = 0.95;
        c.instanceRef.pettingAnimTimer = 2.2;
        c.instanceRef.happySpinTimer = 1.35;
        c.instanceRef.excitedTimer = 1.8;
      }
      if (this.creaturesMgr && c.root) {
        this.creaturesMgr.spawnHeartBubbles(c.root.position, 12, true);
        this.creaturesMgr.spawnBubbleRing(c.root.position, false);
      }
      if (this.sound && c.root) {
        this.sound.playFishTouch(c.root.position);
      }
      if (this.player) {
        this.player.triggerHappy(1.6);
      }
      if (c.ownerPeer && this.online && this.online.isConnected && this.online.isConnected()) {
        this.online.sendAction('pet', 'custom_' + c.ownerPeer.id);
      }
      this._syncObservePanelUI();
      return;
    }
    if (c.isMyPublicCustomFish && c.fishRef) {
      this._faceCreatureSmoothly(c, 1.0);
      if (this.creaturesMgr && typeof this.creaturesMgr.spawnEmoteVFX === 'function' && c.root) {
        this.creaturesMgr.spawnEmoteVFX('heart', c.root.position, this.playerRotY || 0, true);
      }
      if (c.instanceRef) {
        c.instanceRef.barrelRollTimer = 0.95;
        c.instanceRef.pettingAnimTimer = 2.2;
        c.instanceRef.happySpinTimer = 1.15;
        c.instanceRef.excitedTimer = 1.8;
      }
      if (this.creaturesMgr && c.root) {
        this.creaturesMgr.spawnHeartBubbles(c.root.position, 12, true);
        this.creaturesMgr.spawnBubbleRing(c.root.position, false);
      }
      if (this.sound && c.root) {
        this.sound.playFishTouch(c.root.position);
      }
      if (this.player) {
        this.player.triggerHappy(1.6);
      }
      if (this.online && this.online.isConnected && this.online.isConnected() && this.online.myId) {
        this.online.sendAction('pet', 'custom_' + this.online.myId);
      }
      this.showCustomFishSpeechBubble(c, '헤헤, 주인님 손길이 제일 따뜻해! 💖', 4.0);
      this._syncObservePanelUI();
      return;
    }
    if (this.waterState === 'land' && !this._isLandInteractableShape(c.spec.shape)) {
      this.toggleDiveAction();
    }
    const isBuddy = Boolean(
      (this.creaturesMgr && this.creaturesMgr.buddyCreature === c) ||
      (c.isMyPublicCustomFish && c.fishRef && c.fishRef.publicMode !== 'free')
    );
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
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!creature || !creature.root || !this.playerPos || !inAllowedSpace) return;
    if (creature.isStaticCoral || (creature.spec && creature.spec.isStaticCoral)) return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    if (this.activeSpace === 'my_sanctuary' && this.visitingNeighborSanctuary && this.waterState === 'land') {
      this.toggleDiveAction();
    }
    this.openCreatureObservePanel(creature);

    // 메인 해변 커스텀 물고기(내 물고기 또는 타인의 물고기) 클릭 시: 거리가 멀 때만 부드럽게 다가가고, 가까우면 제자리에서 부드럽게 바라봄!
    if (creature.isMyPublicCustomFish || creature.isRemoteCustomFish) {
      const dist = this.playerPos ? creature.root.position.distanceTo(this.playerPos) : 0;
      const reachDist = this._getCreatureReachDist(creature);
      this.targetWalkPoint = null;
      if (dist > reachDist + 2.5 && this.waterState !== 'land') {
        this.approachingCreature = creature;
        this.followingCreature = creature;
        this._pendingFollowAction = pendingAction;
        const cPos = creature.root.position;
        if (this.waterState === 'surface' && cPos.y < -1.35) {
          this.swimDepthOffset = Math.max(-28.0, Math.min(-1.6, cPos.y));
          this._setWaterState('underwater');
        } else if (this.waterState === 'underwater') {
          const gY = this.world.getGroundHeight(cPos.x, cPos.z);
          this.swimDepthOffset = Math.max(gY + 0.85, Math.min(-0.75, cPos.y));
        }
      } else {
        this.approachingCreature = null;
        this._pendingFollowAction = null;
        this._faceCreatureSmoothly(creature, 1.0);
        if (pendingAction === 'pet') {
          this.petObservedCreature();
        } else if (pendingAction === 'gift') {
          this.giftTreasureToObservedCreature();
        }
      }
      this._syncObservePanelUI();
      this._flushOnlinePoseNow();
      return;
    }

    // 단짝 물고기(buddyCreature)는 이미 내 옆을 동행하므로 서로의 옆구리를 쫓으며 무한 회전하지 않도록 추적 이동 금지!
    const isMyFollowingBuddy = Boolean(
      this.creaturesMgr && this.creaturesMgr.buddyCreature === creature
    );
    if (isMyFollowingBuddy) {
      this.approachingCreature = null;
      this.followingCreature = null;
      this._pendingFollowAction = null;
      this.targetWalkPoint = null;
      this._faceCreatureSmoothly(creature, 1.0);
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
      const targetDepth = Math.max(gY + 0.35, Math.min(-0.62, pos.y + 0.15));
      this._manualDepthHoldUntil = performance.now() * 0.001 + 10.0;
      this.swimDepthOffset = targetDepth;
      const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      if (this.waterState === 'surface' && gHere < -0.68) {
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
    if (prop.type === 'chest') {
      if ((prop.rewardCooldown || 0) > 0 || !prop.group.visible) return;
      prop.openTimer = 0.85;
      prop.rewardCooldown = 60.0;
      if (this.player) this.player.triggerHappy(2.2);

      const lockedItem = TREASURE_CRAFT_ITEMS.find(it => !this.unlockedCraftIds.includes(it.id));
      const gemAmt = lockedItem ? 5 : 8;
      if (lockedItem) {
        this.unlockedCraftIds.push(lockedItem.id);
        this._refreshWardrobeLocks();
      }
      this.addTreasure('seaglass', gemAmt, true);
      this.addTreasure('pearl', gemAmt, true);
      this.addTreasure('starsand', gemAmt, false);

      this.sound.playBubbleRing(prop.group.position);
      this.creaturesMgr.spawnBubbleRing(prop.group.position, true);
      this.creaturesMgr.spawnHeartBubbles(prop.group.position, 16, true);
      this._completeSeaStrollStep('treasure');
      return;
    }

    prop.openTimer = 4.2;
    if (this.player) this.player.triggerHappy(2.2);
    this._completeSeaStrollStep('treasure');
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
      return `나란히 함께 유영 중 (${Math.max(1, Math.ceil(this.swimTogetherSession.remainSec))}초 남음)`;
    }
    if (creature.isMyPublicCustomFish && creature.fishRef) {
      return this._formatCustomFishLikesBadge(creature.fishRef.likes);
    }
    if (creature.isRemoteCustomFish && creature.fishData) {
      return this._formatCustomFishLikesBadge(creature.fishData.likes);
    }
    if (this.creaturesMgr && this.creaturesMgr.buddyCreature === creature) {
      return '내 곁을 든든히 동행하는 단짝 친구';
    }
    if (this.followingCreature === creature && !creature.isStaticCoral) return '내가 물고기를 따라 헤엄치는 중';
    if (this.approachingCreature === creature) return '가까이 헤엄쳐 다가가는 중';
    if (this.waterState === 'land' && !this._isLandInteractableShape(creature.spec.shape)) return '바닷속에 잠수하면 교감할 수 있어요';
    if (creature.isStaticCoral) return '제자리에서 살랑이는 산호';
    const b = creature.aiBehavior || 'cruising';
    if (b === 'peeking_shore') return '물가 위로 고개 내밀고 인사 중';
    if (b === 'sanctuary_visit') return '내 아지트 에메랄드 물가 마실 중';
    if (b === 'swimming_together') return '나와 함께 바닷속을 유영 중';
    if (b === 'hiding_burrow') return '바위굴·모래 은신처에 몸을 숨긴 중';
    if (b === 'kelp_gathering') return '살랑이는 해초숲 사이에 모여 노는 중';
    if (b === 'coral_gathering') return '알록달록 산호 꽃밭에 모여 노는 중';
    if (b === 'resting') return '산호 품에서 평화롭게 쉬는 중';
    if (b === 'schooling') return '친구들과 떼 지어 이동 중';
    return '바닷속을 유유히 헤엄치는 중';
  }

  openCreatureObservePanel(creature) {
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!creature || !inAllowedSpace || creature.isAmbientRealmCreature) return;
    if (creature.isStaticCoral || (creature.spec && creature.spec.isStaticCoral)) return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.observingCreature = creature;
    if (!creature.isMyPublicCustomFish && !creature.isRemoteCustomFish && creature.speciesId) {
      this.creaturesMgr.metMap[creature.speciesId] = true;
    }
    const panel = document.getElementById('creature-observe-panel');
    if (panel) panel.classList.remove('hidden');
    document.body.classList.add('observe-panel-open');
    this._syncObservePanelUI();
    this._updateHotSpringContextBtn();

    if (creature.isRemoteCustomFish && creature.fishData) {
      const spMeta = this._getMyFishSpeciesById(creature.fishData.species);
      const ownerName = creature.ownerName || '다이버';
      const fishName = creature.fishData.name || spMeta.name;
      const iya = this._hasBatchim(fishName) ? '이야' : '야';
      const introMsg = `안녕! 난 ${ownerName}님이 키운 ${spMeta.name} ${fishName}${iya} ✨`;
      this.showCustomFishSpeechBubble(creature, introMsg, 5.5);
    } else if (creature.isMyPublicCustomFish && creature.fishRef) {
      const spMeta = this._getMyFishSpeciesById(creature.fishRef.species);
      const fishName = creature.fishRef.name || spMeta.name;
      const introMsg = `헤헤, 넓은 바다에서 헤엄치니까 정말 신나! 🫧`;
      this.showCustomFishSpeechBubble(creature, introMsg, 4.5);
    }
  }

  closeCreatureObservePanel(stopSwim = false) {
    this.observingCreature = null;
    this._pendingFollowAction = null;
    if (this._customFishSpeechBubbleWrap) {
      this._customFishSpeechBubbleWrap.classList.add('hidden');
    }
    this._customFishSpeechBubbleState = null;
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

  stopObserveCreature() {
    this.closeCreatureObservePanel(false);
  }

  stopSwimTogether() {
    this.swimTogetherSession = null;
    this.followingCreature = null;
    this.approachingCreature = null;
    this._syncObservePanelUI();
  }

  _syncObservePanelUI() {
    const panel = document.getElementById('creature-observe-panel');
    if (!panel || !this.observingCreature) return;

    const c = this.observingCreature;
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
    const actionRow = document.getElementById('obs-action-row');

    if (c.isMyPublicCustomFish && c.fishRef) {
      const fish = c.fishRef;
      const spMeta = this._getMyFishSpeciesById(fish.species);
      const myNick = (this.player && this.player.config && this.player.config.name)
        ? String(this.player.config.name).trim()
        : '나';
      const likesCnt = Math.max(0, Math.floor(Number(fish.likes) || 0));
      if (rarityBadge) {
        rarityBadge.className = 'obs-rarity-badge title-font rarity-legendary';
        rarityBadge.textContent = `${myNick}님이 키운 ${spMeta.name}`;
      }
      if (nameEl) {
        nameEl.textContent = `${fish.name || spMeta.name}`;
      }
      if (behEl) {
        const honorTitle = this._getCustomFishHonorTitle(likesCnt);
        if (honorTitle) {
          behEl.textContent = honorTitle;
          behEl.classList.remove('hidden');
        } else {
          behEl.textContent = '';
          behEl.classList.add('hidden');
        }
      }
      if (fillEl) {
        fillEl.style.width = '100%';
        if (fillEl.parentElement) fillEl.parentElement.classList.add('hidden');
      }
      if (affTextEl) {
        affTextEl.innerHTML = this._formatCustomFishHeartHtml(likesCnt, false);
        affTextEl.classList.remove('clickable-fish-heart');
      }
      if (descEl) {
        descEl.textContent = '';
        descEl.classList.remove('custom-fish-intro');
        descEl.classList.add('hidden');
      }
      if (actionRow) {
        actionRow.classList.remove('coral-two-cols');
      }
      if (petBtn) {
        petBtn.innerHTML = '<span class="obs-btn-main">쓰다듬기</span>';
      }
      if (swimBtn) {
        swimBtn.classList.remove('hidden');
        swimBtn.classList.toggle('active', isSwimmingWithThis);
        if (isSwimmingWithThis) {
          const rem = Math.max(1, Math.ceil(this.swimTogetherSession.remainSec));
          swimBtn.innerHTML = `<span class="obs-btn-main">유영 ${rem}초</span>`;
        } else {
          swimBtn.innerHTML = '<span class="obs-btn-main">함께유영</span>';
        }
      }
      if (giftBtn) {
        giftBtn.classList.remove('hidden');
        giftBtn.style.opacity = '1';
        giftBtn.innerHTML = '<span class="obs-btn-main">내 해변 귀환</span>';
      }
      if (buddyBtn) {
        buddyBtn.classList.remove('hidden');
        const isBuddyMode = fish.publicMode !== 'free';
        buddyBtn.classList.toggle('dismiss', isBuddyMode);
        buddyBtn.textContent = isBuddyMode ? '자유유영' : '단짝';
      }
      return;
    }

    if (c.isRemoteCustomFish && c.fishData) {
      const fish = c.fishData;
      const spMeta = this._getMyFishSpeciesById(fish.species);
      const ownerName = c.ownerName || '다이버';
      const likesCnt = Math.max(0, Math.floor(Number(fish.likes) || 0));
      if (rarityBadge) {
        rarityBadge.className = 'obs-rarity-badge title-font rarity-legendary';
        rarityBadge.textContent = `${ownerName}님이 키운 ${spMeta.name}`;
      }
      if (nameEl) {
        nameEl.textContent = `${fish.name || spMeta.name}`;
      }
      if (behEl) {
        const honorTitle = this._getCustomFishHonorTitle(likesCnt);
        if (honorTitle) {
          behEl.textContent = honorTitle;
          behEl.classList.remove('hidden');
        } else {
          behEl.textContent = '';
          behEl.classList.add('hidden');
        }
      }
      if (fillEl) {
        fillEl.style.width = '100%';
        if (fillEl.parentElement) fillEl.parentElement.classList.add('hidden');
      }
      const isLikedByMe = this._isCustomFishLiked(c);
      if (affTextEl) {
        affTextEl.innerHTML = this._formatCustomFishHeartHtml(likesCnt, false, isLikedByMe);
        affTextEl.classList.add('clickable-fish-heart');
        affTextEl.title = isLikedByMe ? '하트 취소하기' : '하트 보내기';
      }
      if (descEl) {
        descEl.textContent = '';
        descEl.classList.remove('custom-fish-intro');
        descEl.classList.add('hidden');
      }
      if (actionRow) {
        actionRow.classList.remove('coral-two-cols');
      }
      if (petBtn) {
        petBtn.classList.remove('is-liked-active');
        petBtn.innerHTML = isLikedByMe
          ? `<span class="obs-btn-main">쓰다듬기</span>`
          : `<span class="obs-btn-main">쓰다듬기</span><span class="obs-btn-sub">보석 +3</span>`;
      }
      if (swimBtn) {
        swimBtn.classList.remove('hidden');
        swimBtn.classList.toggle('active', isSwimmingWithThis);
        if (isSwimmingWithThis) {
          const rem = Math.max(1, Math.ceil(this.swimTogetherSession.remainSec));
          swimBtn.innerHTML = `<span class="obs-btn-main">유영 ${rem}초</span>`;
        } else {
          swimBtn.innerHTML = '<span class="obs-btn-main">함께유영</span>';
        }
      }
      if (giftBtn) {
        giftBtn.classList.remove('hidden');
        giftBtn.style.opacity = '1';
        giftBtn.innerHTML = '<span class="obs-btn-main">나도 키우기</span>';
      }
      if (buddyBtn) {
        buddyBtn.classList.add('hidden');
        buddyBtn.classList.remove('dismiss');
      }
      return;
    }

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

    if (rarityBadge) {
      rarityBadge.className = `obs-rarity-badge title-font rarity-${spec.rarity || 'common'}`;
      rarityBadge.textContent = spec.rarityLabel || '일반';
    }
    if (nameEl) {
      nameEl.textContent = `${spec.name}`;
    }
    if (behEl) {
      behEl.textContent = this._getBehaviorLabelText(c);
      behEl.classList.add('hidden');
    }
    if (fillEl) {
      if (fillEl.parentElement) fillEl.parentElement.classList.remove('hidden');
      fillEl.style.width = `${pct}%`;
    }
    if (affTextEl) {
      affTextEl.classList.remove('clickable-fish-heart');
      affTextEl.textContent = discovered
        ? `${maxAff}/${maxAff} ✓`
        : `${aff}/${maxAff}`;
    }
    if (descEl) {
      descEl.classList.remove('custom-fish-intro');
      if (discovered && spec.eduDesc) {
        descEl.textContent = spec.eduDesc;
        descEl.classList.remove('hidden');
      } else {
        descEl.textContent = '';
        descEl.classList.add('hidden');
      }
    }
    if (actionRow) {
      actionRow.classList.toggle('coral-two-cols', Boolean(spec.isStaticCoral));
    }
    if (petBtn) {
      petBtn.innerHTML = `<span class="obs-btn-main">쓰다듬기</span><span class="obs-btn-sub">+${petGain}</span>`;
    }
    if (swimBtn) {
      if (spec.isStaticCoral) {
        swimBtn.classList.add('hidden');
      } else {
        swimBtn.classList.remove('hidden');
        swimBtn.classList.toggle('active', isSwimmingWithThis);
        if (isSwimmingWithThis) {
          const rem = Math.max(1, Math.ceil(this.swimTogetherSession.remainSec));
          swimBtn.innerHTML = `<span class="obs-btn-main">유영 ${rem}초</span><span class="obs-btn-sub">+${swimGain}</span>`;
        } else {
          swimBtn.innerHTML = `<span class="obs-btn-main">함께유영</span><span class="obs-btn-sub">+${swimGain}</span>`;
        }
      }
    }
    if (giftBtn) {
      giftBtn.classList.remove('hidden');
      const seaglassCount = this.treasures.seaglass || 0;
      if (this._giftBtnFlashTimer) {
        // 부족 안내 깜빡임 유지
      } else if (discovered) {
        giftBtn.innerHTML = `<span class="obs-btn-main">교감완료</span>`;
        giftBtn.style.opacity = '0.58';
      } else {
        giftBtn.innerHTML = `<span class="obs-btn-main">선물(${giftCost})</span><span class="obs-btn-sub">+${giftGain}</span>`;
        giftBtn.style.opacity = seaglassCount >= giftCost ? '1' : '0.64';
      }
    }
    if (buddyBtn) {
      if (discovered && !spec.isStaticCoral) {
        buddyBtn.classList.remove('hidden');
        buddyBtn.classList.toggle('dismiss', isBuddy);
        buddyBtn.textContent = isBuddy ? '보내기' : '단짝';
      } else {
        buddyBtn.classList.add('hidden');
        buddyBtn.classList.remove('dismiss');
      }
    }
  }

  startSwimTogetherWithObservedCreature() {
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!this.observingCreature || !inAllowedSpace) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    const spec = c.spec;
    if (spec.isStaticCoral) {
      this.sound.playPop();
      return;
    }

    if (this.isLyingOnTowel) {
      this._standUpFromTowel();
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

    if (this.waterState === 'land') {
      this.toggleDiveAction();
    }

    const isCustomFishTarget = Boolean(c.isRemoteCustomFish || c.isMyPublicCustomFish);
    const isBuddy = Boolean(
      (this.creaturesMgr && this.creaturesMgr.buddyCreature === c) ||
      (c.isMyPublicCustomFish && c.fishRef && c.fishRef.publicMode !== 'free')
    );
    const isSeabird = Boolean(c.spec && c.spec.shape === 'seabird');
    if (isSeabird) {
      // 괭이갈매기는 물 밖(수면 위)에서 유영하는 새이므로 잠수 중이었다면 수면으로 자동 부상!
      if (this.waterState === 'underwater') {
        this.swimDepthOffset = -0.58;
        this._surfaceEnteredAt = performance.now() * 0.001;
        this._setWaterState('surface');
      }
    } else if (this.waterState === 'surface' && (isCustomFishTarget || (!isBuddy && c.root.position.y < -0.75))) {
      const gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      this.swimDepthOffset = Math.max(gY + 0.85, Math.min(-1.35, c.root.position.y));
      this._setWaterState('underwater');
    }

    const turnDir = Math.random() > 0.5 ? 1 : -1;
    let customOrbitR = 0;
    let customSwimAng = 0;

    if (isCustomFishTarget && this.playerPos && c.root) {
      const isSanct = this.activeSpace === 'my_sanctuary';
      if (isSanct) {
        customOrbitR = Math.max(13.2, Math.min(16.2, Math.hypot(c.root.position.x, c.root.position.z) || 14.2));
        customSwimAng = Math.atan2(c.root.position.z, c.root.position.x);
        const fx = Math.cos(customSwimAng) * customOrbitR;
        const fz = Math.sin(customSwimAng) * customOrbitR;
        const gY = this.world._getRealmGroundHeight('my_sanctuary', fx, fz);
        const fy = this._clampFishSafeWaterY(Math.min(-1.25, c.root.position.y || -1.45), gY, 0.82, -0.82);
        c.root.position.set(fx, fy, fz);
      } else {
        customOrbitR = Math.max(28.2, Math.min(42.0, Math.hypot(c.root.position.x, c.root.position.z) || 28.5));
        customSwimAng = Math.atan2(c.root.position.z, c.root.position.x);
        const safeFish = this._ensurePublicFishDeepWaterPos(
          Math.cos(customSwimAng) * customOrbitR,
          Math.sin(customSwimAng) * customOrbitR,
          28.2
        );
        customOrbitR = Math.hypot(safeFish.x, safeFish.z);
        customSwimAng = Math.atan2(safeFish.z, safeFish.x);
        const fy = this._clampFishSafeWaterY(Math.min(-1.25, c.root.position.y || -1.45), safeFish.gY, 0.85, -0.82);
        c.root.position.set(safeFish.x, fy, safeFish.z);
      }
      const tanYaw = Math.atan2(-Math.sin(customSwimAng) * turnDir, Math.cos(customSwimAng) * turnDir);
      c.root.rotation.y = tanYaw;

      const rightX = Math.cos(tanYaw);
      const rightZ = -Math.sin(tanYaw);
      const flankSide = turnDir >= 0 ? 1 : -1;
      this._followSide = flankSide;
      const flankDist = Math.max(1.18, (c.bodyRadius || 0.45) + 0.80);
      let px = c.root.position.x + rightX * flankDist * flankSide;
      let pz = c.root.position.z + rightZ * flankDist * flankSide;
      const minSafePR = isSanct ? 13.0 : 25.8;
      const pr = Math.hypot(px, pz);
      if (pr > 0.01 && pr < minSafePR) {
        px *= minSafePR / pr;
        pz *= minSafePR / pr;
      }
      const pgY = this.world.getGroundHeight(px, pz);
      const py = Math.max(pgY + 0.85, Math.min(-0.85, c.root.position.y));
      this.playerPos.set(px, py, pz);
      this.playerVelX = 0;
      this.playerVelZ = 0;
      this.playerRotY = tanYaw;
      if (this.player && this.player.group) {
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
      }
      this.swimDepthOffset = py;
      if (this.waterState !== 'underwater') {
        this._setWaterState('underwater');
      }
      if (this.controls) {
        this.controls.target.set(
          (this.playerPos.x + c.root.position.x) * 0.5,
          this.playerPos.y + 0.55,
          (this.playerPos.z + c.root.position.z) * 0.5
        );
      }
    }

    // 내가 있던 위치·수심에서 바로 함께 유영을 시작하도록 기준 수심 및 궤도 동기화!
    const curStartDepth = isSeabird
      ? 0.06
      : this.waterState === 'underwater'
      ? (this.playerPos ? this.playerPos.y : this.swimDepthOffset)
      : -0.68;
    c._swimStartDepth = curStartDepth;
    c.baseDepth = curStartDepth;
    c._hasSwumWithPlayer = true;
    if (!isSeabird && this.waterState === 'underwater') {
      this.swimDepthOffset = curStartDepth;
    }

    if (this.playerPos && c.root && !isCustomFishTarget) {
      const curDist = Math.hypot(c.root.position.x - this.playerPos.x, c.root.position.z - this.playerPos.z);
      if (isBuddy) {
        if (curDist > 3.6 || c.penguinOnIce) {
          const pYaw = this.playerRotY || 0;
          const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;
          const sideDist = Math.max(1.38, 1.08 + sizeScale * 0.62);
          const startX = this.playerPos.x + Math.cos(pYaw) * sideDist;
          const startZ = this.playerPos.z - Math.sin(pYaw) * sideDist;
          const gY = this.world.getGroundHeight(startX, startZ);
          const startY = isSeabird
            ? 0.06
            : this.waterState === 'surface'
            ? Math.max(gY + 0.58, -0.62)
            : Math.min(-0.82, Math.max(gY + 0.68, curStartDepth));
          c.root.position.set(startX, startY, startZ);
          c.root.rotation.y = pYaw;
        }
      } else if (curDist > 4.5 && !c.penguinOnIce) {
        const cYaw = c.root.rotation.y || 0;
        const flankDist = Math.max(1.18, (c.bodyRadius || 0.35) + 0.85);
        let px = c.root.position.x + Math.cos(cYaw) * flankDist;
        let pz = c.root.position.z - Math.sin(cYaw) * flankDist;
        const pr = Math.hypot(px, pz);
        if (pr > 0.01 && pr < 24.2) {
          px *= 24.2 / pr;
          pz *= 24.2 / pr;
        }
        const pgY = this.world.getGroundHeight(px, pz);
        const py = isSeabird
          ? -0.58
          : Math.max(pgY + 0.85, Math.min(-0.85, c.root.position.y));
        this.playerPos.set(px, py, pz);
        this.playerVelX = 0;
        this.playerVelZ = 0;
        this.playerRotY = cYaw;
        if (this.player && this.player.group) {
          this.player.group.position.copy(this.playerPos);
          this.player.group.rotation.y = this.playerRotY;
        }
        if (!isSeabird) {
          this.swimDepthOffset = py;
          if (this.waterState !== 'underwater') {
            this._setWaterState('underwater');
          }
        }
        if (this.controls) {
          this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.65, this.playerPos.z);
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
    this._followPrevCreature = c;
    this._followPrevX = c.root.position.x;
    this._followPrevZ = c.root.position.z;
    if (!isCustomFishTarget) {
      this._faceCreatureSmoothly(c, 1.0);
    }

    this.swimTogetherSession = {
      creature: c,
      remainSec: dur,
      totalSec: dur,
      startDepth: this.playerPos ? this.playerPos.y : curStartDepth,
      turnDir,
      orbitR: customOrbitR,
      swimAng: customSwimAng
    };

    if (c.isRemoteCustomFish || c.isMyPublicCustomFish) {
      this.showCustomFishSpeechBubble(c, `와아! 나랑 나란히 바닷속 산책하자 🌊`, 4.5);
    }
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
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!this.observingCreature || !inAllowedSpace) return;
    if (this.isPlayerResting || this.isLyingOnTowel) return;
    this.sound.ensureReady();
    const c = this.observingCreature;
    if (c.isRemoteCustomFish) {
      this.closeCreatureObservePanel(true);
      this.visitCoralSanctuary(false);
      this.approachClamCradle(true);
      this.showToast('', '내 해변 요람에서 나만의 바다친구를 키울 수 있어요', '');
      return;
    }
    if (c.isMyPublicCustomFish && c.fishRef) {
      const fishName = c.fishRef.name || '내 물고기';
      this.setCustomFishHabitat(c.fishRef, 'sanctuary');
      this.closeCreatureObservePanel(true);
      if (this.sound) {
        this.sound.playBubbleRing(this.playerPos);
      }
      this.showToast('', `'${fishName}'를 내 해변으로 불렀어요`, '');
      return;
    }
    const spec = c.spec;

    if (this.waterState === 'land' && !this._isLandInteractableShape(spec.shape)) {
      this.toggleDiveAction();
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
        giftBtn.innerHTML = `<span class="obs-btn-main">부족(${seaglassCount}/${giftCost})</span>`;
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

  _handleCreatureInteractionResult(res, source = 'touch', _giftLabel = '') {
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

    const strollCleared = this._completeSeaStrollStep('creature');

    if (tooFast && !isDiscovered) {
      if (!strollCleared) {
        this.sound.playPop();
        this.player.triggerHappy(1.2);
      }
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
      if (!strollCleared) this.player.triggerWave(2.2);
      this._showBuddyCompleteSpeechBubble(res.info && res.info.name);
      return;
    }

    if (!isDiscovered) {
      if (!strollCleared) {
        if (source === 'pet' || source === 'touch') {
          this.sound.playFishTouch(worldPos);
        } else if (this.sound && typeof this.sound.playAffinityGain === 'function') {
          this.sound.playAffinityGain(false, worldPos);
        } else {
          this.sound.playFishTouch(worldPos);
        }
        this.player.triggerHappy(1.6);
      }
      return;
    }

    if (!strollCleared) {
      this.sound.playFishTouch(worldPos);
      this.player.triggerHappy(1.6);
    }
  }

  _showBuddyCompleteSpeechBubble(rawName) {
    if (!this.playerLabel) return;
    const cName = String(rawName || '바다친구').trim() || '바다친구';
    this.showSpeechBubble(
      this.playerLabel,
      `${cName}이랑 단짝친구가 되었어요! '도감'을 확인하세요!`,
      5.5
    );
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
    this._showBuddyCompleteSpeechBubble(res.info && res.info.name);
  }

  _updateObserveMode(dt) {
    const inAllowedSpace = this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary));
    if (!inAllowedSpace) {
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
        if (sc.spec && sc.spec.shape === 'seabird') {
          if (this.waterState === 'underwater') {
            this.swimDepthOffset = -0.58;
            this._surfaceEnteredAt = nowSwimSec;
            this._setWaterState('surface');
          }
        } else if (this.waterState === 'underwater' && (!this._manualDepthHoldUntil || nowSwimSec >= this._manualDepthHoldUntil)) {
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
          const isBuddyNow = Boolean(
            (this.creaturesMgr && this.creaturesMgr.buddyCreature === sc) ||
            (sc.isMyPublicCustomFish && sc.fishRef && sc.fishRef.publicMode !== 'free')
          );
          this.followingCreature = isBuddyNow ? null : sc;
          this.approachingCreature = null;
          if (sc.isMyPublicCustomFish || sc.isRemoteCustomFish) {
            if (sc.instanceRef) {
              sc.instanceRef.barrelRollTimer = 0.95;
              sc.instanceRef.happySpinTimer = 1.15;
              sc.instanceRef.excitedTimer = 1.8;
            }
            this.creaturesMgr.spawnBubbleRing(sc.root.position, true);
            this.creaturesMgr.spawnHeartBubbles(sc.root.position, 12, true);
            if (this.sound && typeof this.sound.playAffinityGain === 'function') {
              this.sound.playAffinityGain(false, sc.root.position);
            }
            if (this.player) this.player.triggerHappy(1.8);
          } else {
            const swimGain = (window.Game && window.Game.AFFINITY_RULES && window.Game.AFFINITY_RULES.swimTogetherGain) || 10;
            this.creaturesMgr.spawnBubbleRing(sc.root.position, true);
            const res = this.creaturesMgr.addAffinity(sc, swimGain, { incrementInteraction: true, heartCount: 10 });
            this._handleCreatureInteractionResult(res, 'swim');
          }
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
      if (c.spec && c.spec.shape === 'seabird') {
        if (this.waterState === 'underwater') {
          this.swimDepthOffset = -0.58;
          this._surfaceEnteredAt = nowSec;
          this._setWaterState('surface');
        }
      } else if (!isInSwimSession && this.waterState === 'underwater' && (!this._manualDepthHoldUntil || nowSec >= this._manualDepthHoldUntil)) {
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
      } else if ((c.isMyPublicCustomFish || c.isRemoteCustomFish) && !isInSwimSession && dist <= reachDist * 1.15) {
        this.approachingCreature = null;
        this.followingCreature = null;
        this.targetWalkPoint = null;
        this.playerVelX *= 0.3;
        this.playerVelZ *= 0.3;
        this._faceCreatureSmoothly(c, 1.0);
        if (this._pendingFollowAction === 'pet') {
          this._pendingFollowAction = null;
          this.petObservedCreature();
        } else if (this._pendingFollowAction === 'gift') {
          this._pendingFollowAction = null;
          this.giftTreasureToObservedCreature();
        }
      } else if (dist <= reachDist * 0.96 && this._pendingFollowAction) {
        const act = this._pendingFollowAction;
        this._pendingFollowAction = null;
        if (act === 'pet') {
          if (c.isMyPublicCustomFish || c.isRemoteCustomFish) {
            this.petObservedCreature();
          } else {
            const res = this.creaturesMgr.touchCreature(c);
            this._handleCreatureInteractionResult(res, 'pet');
            this._broadcastCreatureAction('pet', c);
          }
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
      if (
        e.key === 'Enter' &&
        !this.isWardrobeOpen &&
        !this.isFishCustomizingOpen &&
        !this._isAnyModalOpenForIdleBreath()
      ) {
        const proxChatInput = document.getElementById('proximity-chat-input');
        if (proxChatInput && !proxChatInput.disabled) {
          e.preventDefault();
          proxChatInput.focus();
          return;
        }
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
        if (e.code === 'KeyR') {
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
      if (document.activeElement && document.activeElement.id === 'proximity-chat-input') {
        document.activeElement.blur();
      }

      if (
        (this.activeSpace === 'my_sanctuary' || (this.activeSpace === 'public' && this._canEditMainPublicBeach())) &&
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
          const maxGrab = Math.max(0.85, (hitProp.footprintRadius || 0.96) * 0.95);
          const grabOffsetX = sandPt ? Math.max(-maxGrab, Math.min(maxGrab, curX - sandPt.x)) : 0;
          const grabOffsetZ = sandPt ? Math.max(-maxGrab, Math.min(maxGrab, curZ - sandPt.z)) : 0;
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
        } else if (this.activeSpace === 'my_sanctuary' && !this.visitingNeighborSanctuary) {
          const hitCheerMesh = this._pickSanctuaryCheerShell(this.raycaster, 48);
          const cheerEntry = hitCheerMesh && hitCheerMesh.userData ? hitCheerMesh.userData.sanctuaryCheerEntry : null;
          if (hitCheerMesh && cheerEntry) {
            const sandPt = raycastSanctuarySandPoint(e.clientX, e.clientY);
            const curX = Number.isFinite(Number(cheerEntry.x)) ? Number(cheerEntry.x) : hitCheerMesh.position.x;
            const curZ = Number.isFinite(Number(cheerEntry.z)) ? Number(cheerEntry.z) : hitCheerMesh.position.z;
            const grabOffsetX = sandPt ? Math.max(-0.6, Math.min(0.6, curX - sandPt.x)) : 0;
            const grabOffsetZ = sandPt ? Math.max(-0.6, Math.min(0.6, curZ - sandPt.z)) : 0;
            this._sanctDragState = {
              pointerId: e.pointerId,
              isCheerShell: true,
              shellMesh: hitCheerMesh,
              cheerEntry,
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
      }
    });

    window.addEventListener('pointermove', e => {
      const st = this._sanctDragState;
      if (!st || e.pointerId !== st.pointerId) return;
      if (this.controls && this.controls.pointers && this.controls.pointers.size >= 2) {
        if (st.prop) st.prop._isDragging = false;
        this._sanctDragState = null;
        if (this.world) this.world.clearSanctuaryPlacementRing();
        return;
      }
      const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
      if (st.isCheerShell) {
        if (!st.isDragging) {
          if (dist < 7) return;
          st.isDragging = true;
          this.closeSanctuaryPropPopover(true);
          this.sound.ensureReady();
          this.sound.playPop();
        }
        const sandPt = raycastSanctuarySandPoint(e.clientX, e.clientY);
        if (sandPt && this.world && st.shellMesh && st.cheerEntry) {
          let sx = sandPt.x + st.grabOffsetX;
          let sz = sandPt.z + st.grabOffsetZ;
          let r = Math.hypot(sx, sz);
          const baseAng = r > 0.01 ? Math.atan2(sz, sx) : Math.PI * 0.5;
          if (r > 7.8) {
            r = 7.8;
            sx = Math.cos(baseAng) * r;
            sz = Math.sin(baseAng) * r;
          }
          let guard = 0;
          while (this.world._getRealmGroundHeight('my_sanctuary', sx, sz) < 0.03 && r > 1.2 && guard < 28) {
            r = Math.max(1.2, r - 0.28);
            sx = Math.cos(baseAng) * r;
            sz = Math.sin(baseAng) * r;
            guard++;
          }
          const gy = Math.max(0.02, this.world._getRealmGroundHeight('my_sanctuary', sx, sz));
          st.cheerEntry.x = Math.round(sx * 100) / 100;
          st.cheerEntry.z = Math.round(sz * 100) / 100;
          st.shellMesh.position.set(sx, gy + 0.014, sz);
        }
        return;
      }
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
      if (st.prop) st.prop._isDragging = false;
      this._justHandledSanctPropAt = performance.now();

      if (st.isCheerShell) {
        if (cancelled) return;
        if (st.isDragging) {
          this._saveUserProfile();
          this.sound.ensureReady();
          const fxPos = st.shellMesh ? st.shellMesh.position : this.playerPos;
          this.sound.playShellDrop(false, fxPos);
          this.showToast('🐚', '조개편지 위치를 옮겼어요', '');
        } else if (st.shellMesh) {
          this.openSanctuaryCheerReadModal(st.shellMesh);
        }
        return;
      }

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
        (this.activeSpace === 'my_sanctuary' || this.activeSpace === 'public') &&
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

      // [독립 공간 A] 내 해변 아지트(파라솔·의자·해먹·조개 나만의 작은 모래톱 & 단짝 바다 친구 물가 마실 & 나만의 물고기)
      if (this.activeSpace === 'my_sanctuary') {
        if (this._movingSanctuaryShellEntry && !this.visitingNeighborSanctuary) {
          const movedEntry = this._movingSanctuaryShellEntry;
          const sandPt = raycastSanctuarySandPoint(e.clientX, e.clientY) || (this.world && this.world.pickRealmFloorPoint(this.raycaster));
          if (sandPt && this.world) {
            let sx = sandPt.x;
            let sz = sandPt.z;
            let r = Math.hypot(sx, sz);
            const baseAng = r > 0.01 ? Math.atan2(sz, sx) : Math.PI * 0.5;
            if (r > 7.8) {
              r = 7.8;
              sx = Math.cos(baseAng) * r;
              sz = Math.sin(baseAng) * r;
            }
            let guard = 0;
            while (this.world._getRealmGroundHeight('my_sanctuary', sx, sz) < 0.03 && r > 1.2 && guard < 28) {
              r = Math.max(1.2, r - 0.28);
              sx = Math.cos(baseAng) * r;
              sz = Math.sin(baseAng) * r;
              guard++;
            }
            movedEntry.x = Math.round(sx * 100) / 100;
            movedEntry.z = Math.round(sz * 100) / 100;
            this._movingSanctuaryShellEntry = null;
            this._syncSanctuaryCheerShells3D();
            const movedMesh = (this._neighborCheerShellMeshes || []).find(m => m && m.userData && m.userData.sanctuaryCheerEntry === movedEntry);
            if (movedMesh) {
              movedMesh.scale.setScalar(0.25);
              movedMesh.userData.popTimer = 0.55;
            }
            this._saveUserProfile();
            const fxPos = movedMesh ? movedMesh.position : this.playerPos;
            this.sound.playShellDrop(false, fxPos);
            if (this.creaturesMgr && fxPos) {
              this.creaturesMgr.spawnHeartBubbles(fxPos, 5, true);
            }
            this.showToast('🐚', '조개편지 위치를 옮겼어요', '');
          }
          return;
        }
        if (!this.isSanctuaryDecorating) {
          // 0-A) 해변 모래사장에 놓인 응원 조개편지(3D 분홍 가리비) 클릭 시 편지 읽기 모달 오픈
          const hitCheer = this._pickSanctuaryCheerShell(this.raycaster, 38);
          if (hitCheer) {
            this.closeDiverCardPopover();
            this.closeSanctuaryPropPopover();
            this.openSanctuaryCheerReadModal(hitCheer);
            return;
          }
          // 0-B) 같은 해변 아지트에 놀러 온 친구(실시간 원격 다이버) 아바타 클릭 시 인사 및 카드 팝오버 오픈
          const sanctPeers = this._getActiveSpaceRemotePeers();
          if (sanctPeers.length > 0) {
            const pHits = this.raycaster.intersectObjects(sanctPeers.map(n => n.hitMesh).filter(Boolean), false);
            if (pHits.length > 0 && pHits[0].object && pHits[0].object.userData && pHits[0].object.userData.npc) {
              const npc = pHits[0].object.userData.npc;
              const dx = npc.char.group.position.x - this.playerPos.x;
              const dz = npc.char.group.position.z - this.playerPos.z;
              this.playerRotY = Math.atan2(dx, dz);
              this.player.group.rotation.y = this.playerRotY;
              if (!this.isLyingOnTowel && !this.isPlayerResting) {
                this.player.triggerWave(2.0);
              }
              this._spawnPairBubbleRingBetween(this.playerPos, npc.char.group.position);
              this.openDiverCardPopover(npc);
              return;
            }
          }
        }
        if (!this.isSanctuaryDecorating && this._handleSanctuaryCustomFishRaycastTap(this.raycaster)) {
          return;
        }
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
            if (r <= 8.64 && groundAtTap >= 0.03) {
              const selId = this.selectedSanctuaryDecorId || 'parasol';
              const catalog = (window.Game && window.Game.SANCTUARY_DECOR_CATALOG) || [];
              const selDef = catalog.find(d => d && d.id === selId);
              if (selDef && selDef.rare && selDef.unlockId && !(Array.isArray(this.unlockedCraftIds) && this.unlockedCraftIds.includes(selDef.unlockId))) {
                this.sound.playPop();
                this.openSanctuaryDecorUnlockModal(selDef);
                return;
              }
              const faceCenterRot = Math.atan2(-floorPt.x, -floorPt.z - 2.0) + (Math.random() - 0.5) * 0.35;
              const placed = this.world.placeSanctuaryDecor(
                selId,
                floorPt.x,
                floorPt.z,
                faceCenterRot
              );
              if (placed) {
                this._updateHotSpringContextBtn();
                if (!this.isSanctuaryDecorating) {
                  this._saveUserProfile();
                }
                const fxPos = placed.mesh ? placed.mesh.position : new THREE.Vector3(placed.x, placed.y, placed.z);
                this.sound.playShellDrop(false, fxPos);
                this.creaturesMgr.spawnHeartBubbles(fxPos, 5, true);
                this.player.triggerHappy(1.2);
                const saveDesc = '소품을 끌어서 자리를 옮기거나 눌러 방향을 돌린 뒤 [완료]를 눌러보세요!';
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

        let floorPt = null;
        if (this.waterState === 'underwater' && this.raycaster.ray) {
          const ray = this.raycaster.ray;
          const planeY = this.playerPos.y;
          if (Math.abs(ray.direction.y) > 0.025) {
            const t = (planeY - ray.origin.y) / ray.direction.y;
            if (t > 0.4 && t < 55) {
              floorPt = new THREE.Vector3(
                ray.origin.x + ray.direction.x * t,
                planeY,
                ray.origin.z + ray.direction.z * t
              );
            }
          }
          if (!floorPt) {
            floorPt = new THREE.Vector3(
              this.playerPos.x + ray.direction.x * 9.5,
              planeY,
              this.playerPos.z + ray.direction.z * 9.5
            );
          }
        } else {
          const moveTargets = [
            this.world.realmFloorMeshes && this.world.realmFloorMeshes.my_sanctuary,
            this.world.waterMesh
          ].filter(Boolean);
          const groundHits = moveTargets.length > 0 ? this.raycaster.intersectObjects(moveTargets, false) : [];
          if (groundHits.length > 0) {
            floorPt = groundHits[0].point.clone();
          } else if (walkFloorPt) {
            floorPt = walkFloorPt;
          } else if (this.raycaster.ray) {
            const ray = this.raycaster.ray;
            const hLen = Math.hypot(ray.direction.x, ray.direction.z);
            if (hLen > 0.05) {
              const fx = this.playerPos.x + (ray.direction.x / hLen) * 6.5;
              const fz = this.playerPos.z + (ray.direction.z / hLen) * 6.5;
              floorPt = new THREE.Vector3(fx, Math.max(0, this.world.getGroundHeight(fx, fz)), fz);
            }
          }
        }
        if (floorPt) {
          // 내 해변 아지트에서 타올·의자에 누워/앉아 구도를 돌리거나 클릭할 때 단 한 번의 클릭으로 일어나지 않도록 보호
          if (this.isPlayerResting && this.restingAtSanctuary) {
            return;
          }
          this._pendingSanctuaryRestProp = null;
          this.approachingSanctuaryFishId = null;
          this.approachingClamCradle = false;
          if (this.isSanctuaryFishObserveOpen) {
            this.closeMyFishLiveHUD(false);
          }
          const maxR = this.world.MAX_RADIUS || 23.5;
          const r = Math.hypot(floorPt.x, floorPt.z);
          const clamped = floorPt.clone();
          if (r > maxR) {
            clamped.x *= maxR / r;
            clamped.z *= maxR / r;
          }
          const gH = this.world.getGroundHeight(clamped.x, clamped.z);
          if (this.waterState !== 'underwater') {
            clamped.y = gH;
          }
          this.targetWalkPoint = clamped;
          const markerY = this.waterState === 'underwater'
            ? Math.max(gH + 0.15, this.playerPos.y - 0.1)
            : Math.max(0.04, gH + 0.08);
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

      // [공개 맵 C-0] 개발계 물섬주인장 전용 메인 해변(public) 꾸미기 모드
      if (this.activeSpace === 'public' && this.isSanctuaryDecorating && this._canEditMainPublicBeach()) {
        if (this.selectedSanctuaryProp) {
          this.closeSanctuaryPropPopover();
          this.sound.playPop();
          return;
        }
        const floorPt = this.world ? this.world.pickRealmFloorPoint(this.raycaster) : null;
        if (floorPt && this.world) {
          const r = Math.hypot(floorPt.x, floorPt.z);
          const groundAtTap = this.world.getGroundHeight(floorPt.x, floorPt.z);
          if (r <= 17.20 && groundAtTap >= 0.03) {
            const selId = this.selectedSanctuaryDecorId || 'parasol';
            const faceCenterRot = Math.atan2(-floorPt.x, -floorPt.z) + (Math.random() - 0.5) * 0.25;
            const placed = this.world.placeSanctuaryDecor(
              selId,
              floorPt.x,
              floorPt.z,
              faceCenterRot
            );
            if (placed) {
              this._updateHotSpringContextBtn();
              const fxPos = placed.mesh ? placed.mesh.position : new THREE.Vector3(placed.x, placed.y, placed.z);
              this.sound.playShellDrop(false, fxPos);
              if (this.creaturesMgr) {
                this.creaturesMgr.spawnHeartBubbles(fxPos, 5, true);
              }
              this.player.triggerHappy(1.2);
              this.showToast(
                placed.icon || '🏖️',
                `${placed.label || '소품'}을(를) 메인 해변에 놓았어요!`,
                '소품을 끌어서 자리를 옮기거나 눌러 방향을 돌린 뒤 [완료]를 누르면 전체 서버에 반영돼요!'
              );
            }
          }
        }
        return;
      }

      // [공개 맵 C] 0) 섬 해변에 놓인 조개 터치 · 비밀 바다 이정표(소라 포털) 터치 · 파라솔 옆 선베드 터치
      if (this.waterState !== 'underwater') {
        if (this.world && typeof this.world.pickMapSignpost === 'function' && this.world.pickMapSignpost(this.raycaster, 42)) {
          this.closeDiverCardPopover();
          this.openSpotsModal();
          return;
        }
        const pickedSunbed = (this.world && typeof this.world.pickPublicSunbed === 'function')
          ? this.world.pickPublicSunbed(this.raycaster, 42)
          : null;
        if (pickedSunbed) {
          this.closeDiverCardPopover();
          if (this.isLyingOnTowel && this.lyingOnPublicSunbed === pickedSunbed) {
            this.toggleBeachTowelRest(true, false);
            return;
          }
          const dBed = Math.hypot(this.playerPos.x - pickedSunbed.worldX, this.playerPos.z - pickedSunbed.worldZ);
          if (this.waterState === 'land' && dBed <= 3.1) {
            this.lieOnPublicSunbed(pickedSunbed);
          } else {
            if (this.isLyingOnTowel) {
              this.toggleBeachTowelRest(true, true);
            }
            this._pendingPublicSunbed = pickedSunbed;
            this.followingCreature = null;
            this.approachingCreature = null;
            this.approachingTreasure = null;
            this.targetWalkPoint = new THREE.Vector3(
              pickedSunbed.worldX,
              this.world.getGroundHeight(pickedSunbed.worldX, pickedSunbed.worldZ),
              pickedSunbed.worldZ
            );
            this.sound.ensureReady();
            this.sound.playPop();
            if (this.clickMarker) {
              this.clickMarker.position.set(pickedSunbed.worldX, pickedSunbed.worldY + 0.06, pickedSunbed.worldZ);
              this.clickMarker.visible = true;
              this.clickMarkerLife = 1.0;
            }
          }
          return;
        }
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

      // 1-A) 황금 보석모둠상자 & 대왕 진주조개 클릭 시 주변 산호·물고기에 가리지 않고 최우선으로 상자가 있는 곳으로 다가가서 보석 획득!
      const clickedProp = (this.world && typeof this.world.findInteractiveProp === 'function')
        ? this.world.findInteractiveProp(this.raycaster, Math.min(62, solidSandDist + 0.8))
        : null;
      if (clickedProp && clickedProp.group && !(solidSandDist < Infinity && clickedProp.group.position.y < -0.35)) {
        this.closeDiverCardPopover();
        const pPos = clickedProp.group.position;
        const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
        const vDist = Math.abs(pPos.y - this.playerPos.y);
        if (hDist <= 1.45 && vDist <= 1.65) {
          this.approachingTreasure = null;
          this.targetWalkPoint = null;
          this._triggerInteractivePropReward(clickedProp);
        } else {
          this._startApproachTreasure({ type: 'prop', prop: clickedProp });
        }
        return;
      }

      // 1-B) 바다유리 · 무지개 자개 · 별모래 클릭 시 물고기처럼 해당 보물이 있는 곳으로 헤엄쳐/걸어가서 획득!
      const clickedTreasure = (this.world && typeof this.world.findTreasureNode === 'function')
        ? this.world.findTreasureNode(this.raycaster, Math.min(62, solidSandDist + 0.8))
        : null;
      if (clickedTreasure && !(solidSandDist < Infinity && clickedTreasure.y < -0.35)) {
        this.closeDiverCardPopover();
        const hDist = Math.hypot(clickedTreasure.x - this.playerPos.x, clickedTreasure.z - this.playerPos.z);
        const vDist = Math.abs((clickedTreasure.y + 0.2) - this.playerPos.y);
        if (hDist <= 1.15 && vDist <= 1.35) {
          const picked = this.world.collectTreasureNode(clickedTreasure);
          if (picked) {
            this.approachingTreasure = null;
            this.targetWalkPoint = null;
            this.addTreasure(picked.kind, 1, false);
            this._completeSeaStrollStep('treasure');
            this.creaturesMgr.spawnHeartBubbles(picked.position, 6, true);
          }
        } else {
          this._startApproachTreasure({ type: 'node', node: clickedTreasure });
        }
        return;
      }

      if (this.activeSpace === 'public' && this.waterState === 'underwater' && this.world && this.world.underwaterBubbleSpring && this.world.underwaterBubbleSpring.hitMesh) {
        const stHits = this.raycaster.intersectObject(this.world.underwaterBubbleSpring.hitMesh, false);
        if (stHits.length > 0 && stHits[0].distance <= 38) {
          this.triggerMulseomStatueLike(true);
          return;
        }
      }

      // 2) 공개 바다 생물 & 산호 (내 외출 커스텀 물고기 및 다른 다이버의 커스텀 물고기 포함!): 해저 노천온천 착석 중이거나 타올 휴식 중에는 일어난 뒤 물고기를 클릭할 수 있도록 버튼 중복 팝업 방지!
      let rawCreature = null;
      const canClickCreatureNow = !this.isPlayerResting && !this.isLyingOnTowel;
      if (canClickCreatureNow) {
        const pickedCustomFish = typeof this._pickPublicCustomFish === 'function'
          ? this._pickPublicCustomFish(this.raycaster, Math.min(48, solidSandDist + 0.5))
          : null;
        if (pickedCustomFish) {
          rawCreature = pickedCustomFish;
        } else if (this.waterState === 'underwater') {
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

      // 4-A) 해변 모닥불 라운지 개별 통나무·조개방석 터치 시: 착석 중이면 자리 이동 바 표시, 서 있을 때는 해당 좌석으로 걸어가 착석!
      if (!this.isLyingOnTowel && this.world.hotSpring && typeof this.world.pickHotSpringSeat === 'function') {
        const pickedSeat = this.world.pickHotSpringSeat(this.raycaster, 58);
        if (pickedSeat) {
          const occupiedNpc = this.npcs.find(n => n.restSeat && n.restSeat.index === pickedSeat.index);
          if (occupiedNpc || (this.isPlayerResting && !this.restingAtSanctuary)) {
            this.selectHotSpringSeatForMove(pickedSeat);
          } else if (this.waterState === 'land' && Math.hypot(this.playerPos.x - pickedSeat.worldX, this.playerPos.z - pickedSeat.worldZ) <= 14.5) {
            this.clearPendingHotSpringSeat();
            this._pendingCampfireSeat = pickedSeat;
            this.targetWalkPoint = new THREE.Vector3(pickedSeat.worldX, pickedSeat.worldY, pickedSeat.worldZ);
            this.sound.playPop();
          } else {
            this.sitAtHotSpringShelter(pickedSeat);
          }
          return;
        }
      }

      // 4-B) 해변 모닥불 중앙 화덕 터치 시 가장 가까운 빈 통나무·조개방석에 착석!
      if (!this.isLyingOnTowel && this.world.hotSpring && this.world.hotSpring.hitMesh && !this.isPlayerResting) {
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
        if (this.isLyingOnTowel) {
          this.toggleBeachTowelRest(true, true);
        }
        this._pendingPublicSunbed = null;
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
        if (this.isLyingOnTowel || hsContextBtn.dataset.contextTarget === 'towel') {
          this.toggleBeachTowelRest(true, false);
        } else if (hsContextBtn.dataset.contextTarget === 'sunbed') {
          const sb = this._nearPublicSunbed || (this.world && this.world.findNearestPublicSunbed && this.world.findNearestPublicSunbed(this.playerPos.x, this.playerPos.z, 3.2));
          if (sb) this.lieOnPublicSunbed(sb);
        } else if (this.isPlayerResting) {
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

    // 섬 해변 전용 행동 도구 바(조개편지 남기기 & 타올 깔고 누워 쉬기)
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

    const socialMenuBtn = document.getElementById('social-menu-btn');
    const socialDock = document.getElementById('social-dock');
    const chatForm = document.getElementById('chat-popover') || document.getElementById('proximity-chat-form');
    const proxInput = document.getElementById('proximity-chat-input');
    const proxSendBtn = document.getElementById('proximity-chat-send-btn');

    if (proxInput) proxInput.disabled = false;
    if (proxSendBtn) {
      proxSendBtn.disabled = false;
    }

    if (chatForm && proxInput) {
      chatForm.addEventListener('submit', e => {
        e.preventDefault();
        e.stopPropagation();
        const val = String(proxInput.value || '').replace(/\s+/g, ' ').trim();
        if (!val) {
          proxInput.blur();
          return;
        }
        const sent = this.triggerPlayerChatOrEmote(val, false, 'wave', true);
        if (sent) {
          proxInput.value = '';
          proxInput.blur();
          if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
          }
        }
      });
      proxInput.addEventListener('keydown', e => {
        e.stopPropagation();
        if (
          e.key === 'Escape' ||
          (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !String(proxInput.value || '').trim())
        ) {
          e.preventDefault();
          proxInput.blur();
        }
      });
      const joyZoneEl = document.getElementById('joystick-zone');
      if (joyZoneEl) {
        joyZoneEl.addEventListener('pointerdown', () => {
          if (document.activeElement === proxInput) {
            proxInput.blur();
          }
        }, { passive: true });
      }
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
      this.cycleOceanMood();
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
      if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') {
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
  }

  _closeQuickTalkPopover() {
    const proxInput = document.getElementById('proximity-chat-input');
    if (proxInput && document.activeElement === proxInput) {
      proxInput.blur();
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
    if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') {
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
    const beachR = this.activeSpace === 'my_sanctuary' ? 5.2 : 8.5;
    this.playerPos.x = Math.cos(angle) * beachR;
    this.playerPos.z = Math.sin(angle) * beachR;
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
    this._setupSeaStrollGuideUI();
    this._updateTodaySeaCard(0, true);
    if (this.isFirstStart && this.isWardrobeOpen) {
      this._setStartStudioSceneMode(true);
    }
  }

  _ensureTodaySeaStrollState() {
    if (!this.todaySeaStats) {
      this.todaySeaStats = { dateKey: '', staySec: 0, shellsLeft: 0 };
    }
    const kst = this._getKstDateInfo();
    if (this.todaySeaStats.dateKey !== kst.key) {
      this.todaySeaStats.dateKey = kst.key;
      this.todaySeaStats.staySec = 0;
      this.todaySeaStats.shellsLeft = 0;
      this.todaySeaStats.stroll = {
        v: 2,
        shell: false,
        creature: false,
        treasure: false,
        map: false,
        bonusClaimed: false
      };
    }
    if (!this.todaySeaStats.stroll || typeof this.todaySeaStats.stroll !== 'object' || this.todaySeaStats.stroll.v !== 2) {
      this.todaySeaStats.stroll = {
        v: 2,
        shell: false,
        creature: false,
        treasure: false,
        map: false,
        bonusClaimed: false
      };
    }
    return this.todaySeaStats.stroll;
  }

  _isDevMapPromoEnabled() {
    return true;
  }

  _setupSeaStrollGuideUI() {
    this._ensureTodaySeaStrollState();
    const pillEl = document.getElementById('sea-stroll-pill');
    if (pillEl && !this._seaStrollBound) {
      this._seaStrollBound = true;
      pillEl.addEventListener('click', e => {
        e.stopPropagation();
        const stroll = this._ensureTodaySeaStrollState();
        const includeMapStep = this._isDevMapPromoEnabled();
        const nextKey = !stroll.shell
          ? 'shell'
          : (!stroll.creature ? 'creature' : (!stroll.treasure ? 'treasure' : (includeMapStep && !stroll.map ? 'map' : '')));
        if (!nextKey) return;
        this._handleSeaStrollRowClick(nextKey);
      });
    }
    this._syncSeaStrollGuideUI();
  }

  _handleSeaStrollRowClick(key) {
    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playPop();
    }
    if (key === 'shell') {
      if (this.activeSpace === 'public' && this.waterState !== 'underwater') {
        this.openShellWriteModal();
      } else {
        this.showToast('🐚', '해변으로 올라가 [조개편지]를 남겨보세요!', '편지 쓰기를 완료하면 하트 동작과 함께 바다유리 5개를 드려요.');
      }
    } else if (key === 'creature') {
      if (this.waterState === 'land') {
        this.toggleDiveAction();
      }
      this.showToast('🐠', '바닷속 물고기나 거북이를 눌러 교감해보세요!', '교감 완료 시 만세 동작과 함께 무지개 자개 5개를 드려요.');
    } else if (key === 'treasure') {
      if (this.waterState === 'land') {
        this.toggleDiveAction();
      }
      this.showToast('💎', '바닷속 반짝이는 보석이나 보물상자를 주워보세요!', '획득 시 신나는 율동과 함께 별모래 5개를 드려요.');
    } else if (key === 'map') {
      this.openSpotsModal();
      this.showToast('🏝️', '[내 해변 아지트]에 놀러 가보세요!', '맵 이동에서 [내 해변 아지트]에 입장하면 무지개 자개 5개와 올클리어 보너스를 드려요.');
    }
  }

  _playMissionClearCelebration(emoteType, bubbleText) {
    const THREE = window.THREE;
    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
    }
    if (this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    } else if (this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    const durMap = { heart: 2.5, cheer: 2.5, dance: 2.8 };
    const dur = durMap[emoteType] || 2.4;
    if (this.player) {
      this.player.triggerEmote(emoteType, dur);
    }
    if (bubbleText && this.playerLabel) {
      this.showSpeechBubble(this.playerLabel, bubbleText, 5.2);
    }
    if (this.creaturesMgr && this.playerPos) {
      if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
        this.creaturesMgr.spawnEmoteVFX(emoteType, this.playerPos, this.playerRotY, false);
      }
      const frontPos = new THREE.Vector3(
        this.playerPos.x + Math.sin(this.playerRotY) * 1.0,
        this.playerPos.y + 0.45,
        this.playerPos.z + Math.cos(this.playerRotY) * 1.0
      );
      if (emoteType === 'heart') {
        this.creaturesMgr.spawnHeartBubbles(frontPos, 9, true);
      } else if (emoteType === 'cheer') {
        this.creaturesMgr.spawnBubbleRing(this.playerPos, true);
        this.creaturesMgr.spawnHeartBubbles(frontPos, 7, true);
      } else if (emoteType === 'dance') {
        this.creaturesMgr.spawnBubbleRing(this.playerPos, true);
        this.creaturesMgr.spawnHeartBubbles(frontPos, 12, true);
      }
    }
  }

  _completeSeaStrollStep(stepKey) {
    const stroll = this._ensureTodaySeaStrollState();
    const includeMapStep = this._isDevMapPromoEnabled();
    if (stepKey === 'map' && !includeMapStep) return false;
    if (!stepKey || stroll[stepKey]) return false;
    // 미션은 현재 표시 중인 순서(1:조개편지 -> 2:바다생물 교감 -> 3:바닷속 보물 줍기 -> 4:비밀 명소 탐험)대로만 완료되도록 처리
    if (stepKey === 'creature' && !stroll.shell) return false;
    if (stepKey === 'treasure' && (!stroll.shell || !stroll.creature)) return false;
    if (stepKey === 'map' && (!stroll.shell || !stroll.creature || !stroll.treasure)) return false;
    stroll[stepKey] = true;

    const allDoneNow = includeMapStep
      ? Boolean(stroll.shell && stroll.creature && stroll.treasure && stroll.map)
      : Boolean(stroll.shell && stroll.creature && stroll.treasure);

    if (stepKey === 'shell') {
      this.addTreasure('seaglass', 5, true);
      this._playMissionClearCelebration(
        'heart',
        '바다유리 5개를 얻었어요! 💎 바다친구랑 친해질 때 사용할 수 있어요!'
      );
    } else if (stepKey === 'creature') {
      this.addTreasure('pearl', 5, true);
      this._playMissionClearCelebration(
        'cheer',
        '무지개 자개 5개를 얻었어요! 🦪 옷장에서 예쁜 옷을 살 때 쓸 수 있어요!'
      );
    } else if (stepKey === 'treasure') {
      this.addTreasure('starsand', 5, true);
      this._playMissionClearCelebration(
        'dance',
        includeMapStep
          ? "별모래 5개를 얻었어요! ⭐ 이제 우측 상단 '맵 이동'에서 내 해변 아지트에 가보세요!"
          : (allDoneNow
              ? '별모래 5개를 얻었어요! ⭐ 오늘의 바다 산책 미션 모두 클리어! 🎉'
              : '별모래 5개를 얻었어요! ⭐ 자개와 별모래로 예쁜 옷을 장만해보세요!')
      );
    } else if (stepKey === 'map') {
      this.addTreasure('pearl', 5, true);
      this._playMissionClearCelebration(
        'dance',
        '무지개 자개 5개를 얻었어요! 🦪 오늘의 바다 산책 미션 모두 클리어! 🎉'
      );
    }

    if (allDoneNow && !stroll.bonusClaimed) {
      stroll.bonusClaimed = true;
      this.addTreasure('seaglass', 5, true);
      this.addTreasure('pearl', 5, true);
      this.addTreasure('starsand', 5, true);
    }

    this._syncSeaStrollGuideUI();
    this._saveUserProfile();
    return true;
  }

  _syncSeaStrollGuideUI() {
    const stroll = this._ensureTodaySeaStrollState();
    const pillEl = document.getElementById('sea-stroll-pill');
    const iconEl = document.getElementById('sea-stroll-icon');
    const textEl = document.getElementById('sea-stroll-text');
    const stepEl = document.getElementById('sea-stroll-step');
    if (!pillEl) return;

    const includeMapStep = this._isDevMapPromoEnabled();
    const steps = includeMapStep
      ? [
          { key: 'shell', icon: '🐚', label: '조개편지 쓰기' },
          { key: 'creature', icon: '🐠', label: '바다생물 교감' },
          { key: 'treasure', icon: '💎', label: '바닷속 보물 줍기' },
          { key: 'map', icon: '🏝️', label: '내 해변 아지트 가보기' }
        ]
      : [
          { key: 'shell', icon: '🐚', label: '조개편지 쓰기' },
          { key: 'creature', icon: '🐠', label: '바다생물 교감' },
          { key: 'treasure', icon: '💎', label: '바닷속 보물 줍기' }
        ];
    const totalCount = steps.length;
    const doneCount = steps.filter(s => Boolean(stroll[s.key])).length;
    const nextStep = steps.find(s => !stroll[s.key]);

    if (!nextStep || doneCount >= totalCount) {
      pillEl.classList.add('hidden');
      return;
    }

    pillEl.classList.remove('hidden');
    if (iconEl) {
      iconEl.textContent = '';
      iconEl.style.display = 'none';
    }
    if (textEl) textEl.textContent = nextStep.label;
    if (stepEl) stepEl.textContent = `${doneCount}/${totalCount}`;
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

    this._ensureTodaySeaStrollState();
    this._syncSeaStrollGuideUI();
    const kst = this._getKstDateInfo();

    const dateEl = document.getElementById('today-sea-date');
    const stayEl = document.getElementById('today-sea-stay');
    const shellsEl = document.getElementById('today-sea-shells');

    const stayMins = Math.floor((this.todaySeaStats.staySec || 0) / 60);
    const shellsCount = Math.max(0, Math.floor(this.todaySeaStats.shellsLeft || 0));

    if (dateEl) dateEl.textContent = kst.label;
    if (stayEl) stayEl.textContent = `머문 시간 ${stayMins}분`;
    if (shellsEl) shellsEl.textContent = `남긴 조개편지 ${shellsCount}개`;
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

    const readVisitBtn = document.getElementById('shell-read-visit-btn');
    if (readVisitBtn) {
      readVisitBtn.addEventListener('click', () => {
        const authorName = this._currentReadingShellAuthorName || (this.currentReadingShell && this.currentReadingShell.author) || '';
        this.closeShellReadModal();
        if (authorName) {
          this.visitNeighborSanctuaryByName(authorName);
        }
      });
    }

    const readDeleteBtn = document.getElementById('shell-read-delete-btn');
    if (readDeleteBtn) {
      readDeleteBtn.addEventListener('click', () => {
        this.deleteCurrentSanctuaryShellLetter();
      });
    }

    const readMoveBtn = document.getElementById('shell-read-move-btn');
    if (readMoveBtn) {
      readMoveBtn.addEventListener('click', () => {
        this.startMovingCurrentSanctuaryShellLetter();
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
    const diverVisitBtn = document.getElementById('diver-visit-sanctuary-btn');
    const reportToggleBtn = document.getElementById('shell-report-toggle-btn');
    const reportBox = document.getElementById('shell-report-box');
    const likeBtn = document.getElementById('shell-like-btn');

    if (likeBtn) {
      likeBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.likeCurrentShellLetter();
      });
    }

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
    if (diverVisitBtn) {
      diverVisitBtn.addEventListener('click', e => {
        e.stopPropagation();
        const targetNpc = this.selectedDiverNpc;
        this.closeDiverCardPopover();
        if (targetNpc) {
          this.visitNeighborSanctuaryFromPeer(targetNpc);
        }
      });
    }
    const diverMuteBtn = document.getElementById('diver-mute-btn');
    const diverReportBtn = document.getElementById('diver-report-btn');
    if (diverMuteBtn) {
      diverMuteBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (this.selectedDiverNpc) {
          this.toggleMuteDiver(this.selectedDiverNpc);
        }
      });
    }
    if (diverReportBtn) {
      diverReportBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (this.selectedDiverNpc) {
          this.reportDiver(this.selectedDiverNpc);
        }
      });
    }
  }

  _handlePickedBeachShell(pickedShell) {
    if (!pickedShell || !this.world || !pickedShell.message) return;
    this.sound.ensureReady();
    this._syncSoundButton();

    const pos = pickedShell.mesh ? pickedShell.mesh.position : this.playerPos;

    // 편지가 담긴 분홍 가리비를 클릭했을 때 -> 편지를 열어 읽음 (작성 후 24시간 동안 유지 후 자동 삭제)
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
  }

  openShellPickupConfirmModal(_pickedShell) {}

  closeShellPickupConfirmModal(_playSound = true) {
    this.pendingPickupShell = null;
  }

  confirmPickupBeachShell() {
    this.pendingPickupShell = null;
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
      const labelSpan = sealEl.querySelector('span');
      if (labelSpan) labelSpan.textContent = '조개편지';
    }
    if (titleEl) {
      titleEl.textContent = '가리비에 마음을 남겨볼까요?';
    }
    if (subEl) {
      subEl.classList.add('hidden');
      subEl.hidden = true;
    }
    const signEl = modal.querySelector('.shell-letter-sign');
    if (signEl) {
      signEl.textContent = '24시간 뒤 자동 삭제';
    }
    inputEl.placeholder = '해변에 남길 따뜻한 한마디를 적어보세요 (최대 60자)';
    if (keepBtn) {
      keepBtn.textContent = '취소';
    }
    const submitBtn = document.getElementById('shell-write-submit-btn');
    if (submitBtn) {
      submitBtn.textContent = '모래사장에 내려놓기';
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

    if (this.pendingShellWrite && this.pendingShellWrite.isSanctuaryCheer) {
      this.pendingShellWrite = null;
      if (modal) modal.classList.add('hidden');
      this.submitNeighborCheerMessage(check.text);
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

    const dx = Number.isFinite(info.x) ? info.x : this.playerPos.x;
    const dz = Number.isFinite(info.z) ? info.z : this.playerPos.z;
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
      const strollCleared = this._completeSeaStrollStep('shell');
      this._updateTodaySeaCard(0, true);
      this._syncSharedUnreadMessageShellsFromWorld();
      this._saveUserProfile();

      const fxPos = placed.mesh ? placed.mesh.position : this.playerPos;
      if (!strollCleared) {
        this.sound.playTreasureChime(fxPos);
        this.creaturesMgr.spawnHeartBubbles(fxPos, 6, true);
        this.player.triggerHappy(1.5);
      }
      this._triggerNearbyLivingReaction('shell');
      this.showToast('🐚', '조개편지를 놓았어요 (24시간 뒤 자동 삭제)', '');
    }
  }

  _ensureLikedShellIds() {
    if (!this._likedShellIds) {
      this._likedShellIds = new Set();
      try {
        const raw = localStorage.getItem('mulseom_liked_shells_v1');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach(k => {
              if (k) this._likedShellIds.add(String(k));
            });
          }
        }
      } catch (e) {}
    }
    return this._likedShellIds;
  }

  _saveLikedShellIds() {
    if (!this._likedShellIds) return;
    try {
      const arr = Array.from(this._likedShellIds).slice(-200);
      localStorage.setItem('mulseom_liked_shells_v1', JSON.stringify(arr));
    } catch (e) {}
  }

  openShellReadModal(shell) {
    const modal = document.getElementById('shell-read-modal');
    const kindEl = document.getElementById('shell-read-kind');
    const authorEl = document.getElementById('shell-read-author');
    const msgEl = document.getElementById('shell-read-message');
    const noteEl = document.getElementById('shell-read-wave-note');
    const reportBtn = document.getElementById('shell-report-toggle-btn');
    const reportBox = document.getElementById('shell-report-box');
    const likeBtn = document.getElementById('shell-like-btn');
    const likeCountEl = document.getElementById('shell-like-count');
    if (!modal || !shell) return;

    this._closeQuickTalkPopover();
    this.currentReadingShell = shell;
    const likedSet = this._ensureLikedShellIds();

    const shellKey = String(shell.id || shell.message || '');
    const alreadyLiked = Boolean(shellKey && likedSet.has(shellKey));
    const curLikes = Math.max(0, Math.floor(Number(shell.likes) || 0));
    shell.likes = curLikes;
    if (likeBtn) {
      likeBtn.classList.toggle('liked', alreadyLiked);
    }
    if (likeCountEl) {
      likeCountEl.textContent = String(curLikes);
    }

    if (reportBox) reportBox.classList.add('hidden');
    if (reportBtn) {
      // 내가 직접 놓은 편지만 신고 버튼 숨김 (다른 이용자·기본 안내 편지는 모두 신고 가능)
      const isMyOwnLetter = !shell.isRemote && !shell.isSeedVisitor && !shell.isNatural;
      reportBtn.classList.toggle('hidden', isMyOwnLetter);
    }

    if (kindEl) {
      kindEl.textContent = '해변의 작은 편지';
    }
    if (authorEl) {
      authorEl.textContent = `From. ${shell.author || '바다 여행자'}`;
    }
    if (msgEl) {
      msgEl.textContent = shell.message;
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
    const empathyRow = modal.querySelector('.shell-empathy-row');
    if (empathyRow) empathyRow.classList.remove('hidden');
    const moveBtn = document.getElementById('shell-read-move-btn');
    const deleteBtn = document.getElementById('shell-read-delete-btn');
    if (moveBtn) moveBtn.classList.add('hidden');
    if (deleteBtn) deleteBtn.classList.add('hidden');
    const visitBtn = document.getElementById('shell-read-visit-btn');
    this._currentReadingShellAuthorName = '';
    if (visitBtn) {
      visitBtn.classList.add('hidden');
    }
    modal.classList.remove('hidden');
  }

  openSanctuaryCheerReadModal(hitCheer) {
    const modal = document.getElementById('shell-read-modal');
    const kindEl = document.getElementById('shell-read-kind');
    const authorEl = document.getElementById('shell-read-author');
    const msgEl = document.getElementById('shell-read-message');
    const noteEl = document.getElementById('shell-read-wave-note');
    const reportBtn = document.getElementById('shell-report-toggle-btn');
    const reportBox = document.getElementById('shell-report-box');
    const visitBtn = document.getElementById('shell-read-visit-btn');
    if (!modal || !hitCheer) return;

    const isObj3D = Boolean(hitCheer.isObject3D || (hitCheer.userData && hitCheer.userData.sanctuaryCheerEntry));
    const entry = isObj3D ? hitCheer.userData.sanctuaryCheerEntry : hitCheer.entry;
    if (!entry) return;
    const meshObj = isObj3D ? hitCheer : (hitCheer.built && hitCheer.built.mesh ? hitCheer.built.mesh : null);
    const msgAura = isObj3D ? hitCheer.userData.msgAura : (hitCheer.built && hitCheer.built.msgAura ? hitCheer.built.msgAura : null);

    this._closeQuickTalkPopover();
    this.sound.ensureReady();
    this._syncSoundButton();
    const fxPos = meshObj ? meshObj.position : this.playerPos;
    this.sound.playTreasureChime(fxPos);
    if (this.creaturesMgr && fxPos) {
      this.creaturesMgr.spawnHeartBubbles(fxPos, 6, true);
    }
    if (!this.isLyingOnTowel && !this.isPlayerResting && this.player) {
      this.player.triggerHappy(1.4);
    }

    if (msgAura) {
      msgAura.visible = false;
    }
    if (entry.isUnread !== false) {
      entry.isUnread = false;
      if (!this.visitingNeighborSanctuary) {
        this._syncSpaceReturnBarUI();
        this._saveUserProfile();
      }
    }

    const fromName = String(entry.fromName || '윤슬다이버').trim();
    const myName = this._getCurrentOwnerName();
    const likedSet = this._ensureLikedShellIds();
    const shellKey = String(entry.id || entry.message || '');
    const alreadyLiked = Boolean(shellKey && likedSet.has(shellKey));
    const curLikes = Math.max(0, Math.floor(Number(entry.likes) || 0));
    entry.likes = curLikes;

    const isMyOwnSanctuary = Boolean(this.activeSpace === 'my_sanctuary' && !this.visitingNeighborSanctuary);
    this.currentReadingShell = {
      id: entry.id,
      author: fromName,
      message: entry.message,
      likes: curLikes,
      entryRef: entry,
      meshRef: meshObj,
      mesh: meshObj,
      isSanctuaryCheer: true
    };
    this._currentReadingShellAuthorName = (fromName && fromName !== myName) ? fromName : '';

    const likeBtn = document.getElementById('shell-like-btn');
    const likeCountEl = document.getElementById('shell-like-count');
    if (likeBtn) {
      likeBtn.classList.toggle('liked', alreadyLiked);
    }
    if (likeCountEl) {
      likeCountEl.textContent = String(curLikes);
    }

    if (reportBox) reportBox.classList.add('hidden');
    if (reportBtn) reportBtn.classList.add('hidden');
    const empathyRow = modal.querySelector('.shell-empathy-row');
    if (empathyRow) empathyRow.classList.remove('hidden');
    const moveBtn = document.getElementById('shell-read-move-btn');
    const deleteBtn = document.getElementById('shell-read-delete-btn');
    if (moveBtn) moveBtn.classList.toggle('hidden', !isMyOwnSanctuary);
    if (deleteBtn) deleteBtn.classList.toggle('hidden', !isMyOwnSanctuary);
    if (visitBtn) {
      visitBtn.classList.toggle('hidden', !this._currentReadingShellAuthorName);
    }
    if (kindEl) {
      kindEl.textContent = '해변의 작은 편지';
    }
    if (authorEl) {
      authorEl.textContent = `From. ${fromName}`;
    }
    if (msgEl) {
      msgEl.textContent = entry.message || '해변이 너무 예뻐요! 쉬었다 가요';
    }
    if (noteEl) {
      noteEl.textContent = isMyOwnSanctuary
        ? '내 해변에 영구 보관되는 편지예요. 원하는 위치로 옮기거나 삭제할 수 있어요.'
        : '해변 주인이 소중히 간직하고 있는 조개편지예요.';
    }
    modal.classList.remove('hidden');
  }

  deleteCurrentSanctuaryShellLetter() {
    const shell = this.currentReadingShell;
    if (!shell || !shell.isSanctuaryCheer || !shell.entryRef) return;
    const entryId = String(shell.entryRef.id || '');
    if (entryId) {
      this._markGuestbookIdDeleted(entryId);
    }
    this.sanctuaryGuestbook = (this.sanctuaryGuestbook || []).filter(it => it && it.id !== entryId);
    this.closeShellReadModal();
    this._syncSanctuaryCheerShells3D();
    this._syncSpaceReturnBarUI();
    this._saveUserProfile();
    this._syncMySanctuaryToNeighborRegistry();
    if (entryId && this.online && typeof this.online.sendSanctuaryCheerDelete === 'function') {
      this.online.sendSanctuaryCheerDelete({
        id: entryId,
        targetOwnerName: this._getCurrentOwnerName(),
        targetOwnerId: this._getCurrentOwnerId()
      });
    }
    this.showToast('🐚', '내 해변에서 조개편지를 삭제했어요', '');
  }

  startMovingCurrentSanctuaryShellLetter() {
    const shell = this.currentReadingShell;
    if (!shell || !shell.isSanctuaryCheer || !shell.entryRef) return;
    if (this.activeSpace !== 'my_sanctuary' || this.visitingNeighborSanctuary) return;
    const entryRef = shell.entryRef;
    this.closeShellReadModal();
    this._movingSanctuaryShellEntry = entryRef;
    this.showToast('🐚', '조개편지를 새로 놓을 모래사장 위치를 터치(클릭)해 주세요', '');
  }

  likeCurrentShellLetter() {
    const shell = this.currentReadingShell;
    if (!shell) return;
    const likedSet = this._ensureLikedShellIds();
    const shellKey = String(shell.id || shell.message || '');
    this.sound.ensureReady();
    this.sound.playPop();

    const likeBtn = document.getElementById('shell-like-btn');
    const likeCountEl = document.getElementById('shell-like-count');
    const alreadyLiked = Boolean(shellKey && likedSet.has(shellKey));

    if (alreadyLiked) {
      likedSet.delete(shellKey);
      this._saveLikedShellIds();
      shell.likes = Math.max(0, (Number(shell.likes) || 1) - 1);
      if (shell.entryRef) {
        shell.entryRef.likes = shell.likes;
        if (this.visitingNeighborSanctuary) {
          this._postSanctuaryCheerToServer({
            targetOwnerName: this.visitingNeighborSanctuary.ownerName,
            targetOwnerId: this.visitingNeighborSanctuary.ownerId || '',
            guestbookId: shell.id,
            delta: -1
          });
        } else {
          this._saveUserProfile();
        }
      }
      if (likeBtn) likeBtn.classList.remove('liked');
      if (likeCountEl) likeCountEl.textContent = String(shell.likes);
      if (!shell.isSanctuaryCheer && this.online && shell.id && typeof this.online.sendShellLike === 'function') {
        this.online.sendShellLike(shell.id, false);
      }
      return;
    }

    if (shellKey) {
      likedSet.add(shellKey);
      this._saveLikedShellIds();
    }
    shell.likes = Math.max(1, (Number(shell.likes) || 0) + 1);
    if (shell.entryRef) {
      shell.entryRef.likes = shell.likes;
      if (this.visitingNeighborSanctuary) {
        this._postSanctuaryCheerToServer({
          targetOwnerName: this.visitingNeighborSanctuary.ownerName,
          targetOwnerId: this.visitingNeighborSanctuary.ownerId || '',
          guestbookId: shell.id,
          delta: 1
        });
      } else {
        this._saveUserProfile();
      }
    }

    if (likeBtn) likeBtn.classList.add('liked');
    if (likeCountEl) likeCountEl.textContent = String(shell.likes);

    if (this.creaturesMgr) {
      const fxPos = shell.mesh ? shell.mesh.position : this.playerPos;
      this.creaturesMgr.spawnHeartBubbles(fxPos, 8, true);
    }
    if (!shell.isSanctuaryCheer && this.online && shell.id && typeof this.online.sendShellLike === 'function') {
      this.online.sendShellLike(shell.id, true);
    }
  }

  closeShellReadModal() {
    const modal = document.getElementById('shell-read-modal');
    const reportBox = document.getElementById('shell-report-box');
    if (modal) modal.classList.add('hidden');
    if (reportBox) reportBox.classList.add('hidden');
    this.currentReadingShell = null;
    if (this.sound) this.sound.playPop();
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
    this.closeShellReadModal(true);
    this.showToast('🚨', '신고 접수 · 내 화면에서 숨겼어요', '');
  }

  _setupAdminShellModerationUI() {
    const openBtn = document.getElementById('open-admin-shells-btn');
    const modal = document.getElementById('admin-shell-modal');
    if (openBtn) {
      openBtn.remove();
    }
    if (modal) {
      modal.classList.add('hidden');
      modal.hidden = true;
    }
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

  _runAdminShellAction(action, shellId, extraBody) {
    const pwInput = document.getElementById('admin-pw-input');
    const pw = pwInput ? pwInput.value.trim() : '';
    if (!pw || !this.online || typeof this.online.adminManageShells !== 'function') return;

    this.online.adminManageShells(pw, action, shellId, this._getAdminTargetBaseUrl(), extraBody)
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
          reset_visitors: '오늘 방문자 수를 초기화했어요',
          kick: '선택한 다이버를 강퇴했어요'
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

    const myNetId = (this.online && this.online.myId) || '';
    const myVisitPrefix = (this.online && this.online.visitToken) ? String(this.online.visitToken).slice(0, 8) : '';
    const onlinePeers = Array.isArray(rootData && rootData.onlinePeers) ? rootData.onlinePeers : [];
    const livePeersBarHtml = onlinePeers.length > 0
      ? `<div style="margin:8px 0 10px;padding:8px 10px;border-radius:10px;background:rgba(15,40,62,0.55);border:1px solid rgba(125,211,252,0.22);display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
          <span style="font-size:11px;font-weight:700;color:#7dd3fc;margin-right:4px;">🟢 실시간 접속 다이버 (${onlinePeers.length}명)</span>
          ${onlinePeers.map(p => {
            const pNick = String(p.name || '다이버').replace(/[<>&"']/g, '');
            const chNum = String(p.room || 'island-1').replace('island-', '');
            const isMe = (myNetId && p.id === myNetId) || (myVisitPrefix && p.visitToken === myVisitPrefix);
            const meTag = isMe ? ` <span style="color:#fde68a;font-size:10px;font-weight:700;">(나)</span>` : '';
            const kickBtn = isMe
              ? ''
              : `<button type="button" class="admin-kick-btn" data-kick-id="${String(p.id || '').replace(/[<>&"']/g, '')}" data-kick-name="${pNick}" style="margin-left:4px;padding:2px 6px;border-radius:6px;border:1px solid rgba(251,113,133,0.6);background:rgba(225,29,72,0.28);color:#fecdd3;font-size:10px;font-weight:700;cursor:pointer;">강퇴</button>`;
            return `<span style="display:inline-flex;align-items:center;padding:3px 8px;border-radius:999px;background:rgba(255,255,255,0.08);font-size:11px;color:#f0f9ff;">[채널${chNum}] ${pNick}${meTag}${kickBtn}</span>`;
          }).join('')}
        </div>`
      : '';

    const recentVisitors = Array.isArray(stats.recentVisitors) ? stats.recentVisitors.slice(0, 50) : [];
    const visitorRowsHtml = recentVisitors.length > 0
      ? recentVisitors.map(v => {
          const tStr = v.lastSeenAt
            ? new Date(v.lastSeenAt + 9 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ')
            : String(v.dateKey || '-');
          const nick = String(v.nickname || '바다 여행자').replace(/[<>&"']/g, '');
          const isMe = Boolean(myVisitPrefix && v.visitToken === myVisitPrefix);
          const meTag = isMe ? ` <span style="color:#fde68a;font-size:10px;font-weight:700;">(나)</span>` : '';
          const badge = v.isMember
            ? `<span style="color:#7dd3fc;font-size:10px;">회원</span>`
            : `<span style="opacity:0.7;font-size:10px;">방문자</span>`;
          const kickBtn = v.isOnline && !isMe
            ? ` <button type="button" class="admin-kick-btn" data-kick-token="${String(v.visitToken || '').replace(/[<>&"']/g, '')}" data-kick-name="${nick}" style="padding:1px 6px;border-radius:6px;border:1px solid rgba(251,113,133,0.6);background:rgba(225,29,72,0.28);color:#fecdd3;font-size:10px;font-weight:700;cursor:pointer;">강퇴</button>`
            : '';
          const liveBadge = v.isOnline
            ? ` <span style="color:#34d399;font-size:10px;font-weight:700;">●접속중</span>${kickBtn}`
            : '';
          const stayStr = this._formatStayDurationKo(v.staySec);
          return `<tr>
            <td>${tStr}</td>
            <td>${nick}${meTag} ${badge}${liveBadge}</td>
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
      ${livePeersBarHtml}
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

    panel.querySelectorAll('.admin-kick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const kickId = btn.getAttribute('data-kick-id') || '';
        const kickToken = btn.getAttribute('data-kick-token') || '';
        const kickName = btn.getAttribute('data-kick-name') || '';
        this.sound.playPop();
        this._runAdminShellAction('kick', kickId, {
          name: kickName,
          visitToken: kickToken
        });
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
      if (npc.spaceId === 'my_sanctuary' || (npc.spaceId && npc.spaceId.startsWith('sanctuary:'))) {
        return '개인 해변 아지트';
      }
      if (npc.spaceId && npc.spaceId !== 'public') {
        const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
        return sp ? sp.title : '비밀 명소';
      }
      const st = npc.animState || {};
      if (st.rs) return '해변 모닥불 라운지';
      if (st.tw) return '모래섬 해변';
      if (st.sf) return '해변 앞바다';
      if (st.uw) return '공개 바다';
      return '모래섬 해변';
    }
    if (npc.spaceId && npc.spaceId !== 'public') {
      const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
      return sp ? sp.title : '비밀 명소';
    }
    if (npc.restSeat || npc.cfg.mode === 'hotspring') return '해변 모닥불 라운지';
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
      return { zone: '해변 모닥불 라운지', detail: '모닥불 통나무 휴식 중' };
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
      const buddySuffix = buddySpec ? ` · 단짝 ${buddySpec.name} 동행` : '';
      if (npc.spaceId === 'my_sanctuary' || (npc.spaceId && npc.spaceId.startsWith('sanctuary:'))) {
        return `${live} · 개인 해변 아지트에서 쉬는 중${buddySuffix}`;
      }
      if (npc.spaceId && npc.spaceId !== 'public') {
        const sp = (this.world && this.world.secretSpots || []).find(s => s.id === npc.spaceId);
        return `${live} · ${sp ? sp.title : '비밀 명소'} 유영 중${buddySuffix}`;
      }
      const st = npc.animState || {};
      if (st.rs) return `${live} · 모닥불 통나무 휴식 중${buddySuffix}`;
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
    if (npc.restSeat) return '● 모닥불 통나무 휴식 중';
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

  _loadMutedDiverKeys() {
    try {
      const raw = localStorage.getItem(MUTED_DIVERS_STORAGE_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return new Set();
      return new Set(arr.filter(k => typeof k === 'string' && k.trim().length > 0));
    } catch (e) {
      return new Set();
    }
  }

  _saveMutedDiverKeys() {
    if (!this.mutedDiverKeys) return;
    try {
      const arr = Array.from(this.mutedDiverKeys).slice(-200);
      localStorage.setItem(MUTED_DIVERS_STORAGE_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  _getDiverIdentityKeys(peerOrNpc) {
    if (!peerOrNpc) return [];
    const keys = [];
    if (peerOrNpc.id) keys.push(`id:${String(peerOrNpc.id)}`);
    if (peerOrNpc.ownerId) keys.push(`owner:${String(peerOrNpc.ownerId)}`);
    if (peerOrNpc.anonymousId) keys.push(`anon:${String(peerOrNpc.anonymousId)}`);
    const name = (peerOrNpc.cfg && peerOrNpc.cfg.name) || peerOrNpc.name || '';
    if (name && !ALL_NPC_NAMES.has(name)) {
      keys.push(`name:${String(name)}`);
    }
    return keys;
  }

  isDiverMuted(peerOrNpc) {
    if (!peerOrNpc || !this.mutedDiverKeys || this.mutedDiverKeys.size === 0) return false;
    const keys = this._getDiverIdentityKeys(peerOrNpc);
    for (let i = 0; i < keys.length; i++) {
      if (this.mutedDiverKeys.has(keys[i])) return true;
    }
    return false;
  }

  toggleMuteDiver(npc) {
    if (!npc || !npc.isRemotePlayer) return;
    if (!this.mutedDiverKeys) this.mutedDiverKeys = new Set();
    const name = (npc.cfg && npc.cfg.name) || npc.name || '다이버';
    const keys = this._getDiverIdentityKeys(npc);
    const wasMuted = this.isDiverMuted(npc);
    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playPop();
    }
    if (wasMuted) {
      keys.forEach(k => this.mutedDiverKeys.delete(k));
      this._saveMutedDiverKeys();
      this.showToast('', `${name}님과의 대화 차단을 해제했어요`, '다시 가까이에서 말풍선 대화를 나눌 수 있어요.');
    } else {
      keys.forEach(k => this.mutedDiverKeys.add(k));
      this._saveMutedDiverKeys();
      if (npc.label && npc.label.bubble) {
        npc.label.bubble.style.display = 'none';
        npc.label.bubbleTimer = 0;
      }
      this.showToast('', `${name}님과의 대화를 그만두었어요`, '상대방의 말풍선이 더 이상 표시되지 않아요. 다시 카드를 눌러 해제할 수 있어요.');
    }
    if (this.selectedDiverNpc === npc) {
      this.openDiverCardPopover(npc);
    }
    this._syncProximityChatUI();
  }

  reportDiver(npc) {
    if (!npc || !npc.isRemotePlayer) return;
    if (!this.mutedDiverKeys) this.mutedDiverKeys = new Set();
    const name = (npc.cfg && npc.cfg.name) || npc.name || '다이버';
    const keys = this._getDiverIdentityKeys(npc);
    if (this.sound) {
      this.sound.ensureReady();
      this.sound.playPop();
    }
    const recent = this.recentPeerChatLog ? this.recentPeerChatLog.get(npc.id) : null;
    const lastChatText = recent && recent.text ? String(recent.text) : '';
    if (this.online && typeof this.online.reportPeerChat === 'function') {
      this.online.reportPeerChat(npc.id, name, lastChatText);
    }
    keys.forEach(k => this.mutedDiverKeys.add(k));
    this._saveMutedDiverKeys();
    if (npc.label && npc.label.bubble) {
      npc.label.bubble.style.display = 'none';
      npc.label.bubbleTimer = 0;
    }
    this._syncProximityChatUI();
    this.closeDiverCardPopover();
    this.showToast('', `${name}님을 신고하고 대화를 차단했어요`, '접수된 내용은 운영팀에서 확인하며 상대방의 말풍선은 더 이상 보이지 않아요.');
  }

  getNearbyChattablePeers(maxDist = PROXIMITY_CHAT_RADIUS) {
    if (!this.remotePeers || this.remotePeers.size === 0 || !this.playerPos) return [];
    const myNetSpace = this._getMyNetSpaceId();
    const list = [];
    this.remotePeers.forEach(peer => {
      if (!peer || !peer.char || !peer.char.group) return;
      if (peer.spaceId !== myNetSpace) return;
      if (this.isDiverMuted(peer)) return;
      const pPos = peer.char.group.position;
      const dist = Math.hypot(
        pPos.x - this.playerPos.x,
        pPos.y - this.playerPos.y,
        pPos.z - this.playerPos.z
      );
      if (dist <= maxDist) {
        list.push(peer);
      }
    });
    return list;
  }

  _syncProximityChatUI() {
    const inputEl = document.getElementById('proximity-chat-input');
    const sendBtn = document.getElementById('proximity-chat-send-btn');
    if (inputEl && inputEl.disabled) inputEl.disabled = false;
    if (sendBtn && sendBtn.disabled) sendBtn.disabled = false;
  }

  openDiverCardPopover(npc) {
    if (!npc || !npc.cfg || !npc.isRemotePlayer) return;
    this.selectedDiverNpc = npc;
    const pop = document.getElementById('diver-card-popover');
    const nameEl = document.getElementById('diver-card-name');
    const badgeEl = document.getElementById('diver-card-badge');
    const statusEl = document.getElementById('diver-card-status');
    const favBtn = document.getElementById('diver-fav-btn');
    const visitBtn = document.getElementById('diver-visit-sanctuary-btn');
    const muteBtn = document.getElementById('diver-mute-btn');
    const reportBtn = document.getElementById('diver-report-btn');
    if (!pop) return;

    if (nameEl) nameEl.textContent = npc.cfg.name;
    if (statusEl) statusEl.textContent = this._getDiverLiveStatusText(npc).replace(/^●\s*/, '');

    if (muteBtn) {
      const muted = this.isDiverMuted(npc);
      muteBtn.classList.remove('hidden');
      muteBtn.disabled = false;
      muteBtn.classList.toggle('is-muted', muted);
      muteBtn.textContent = muted ? '대화 차단 해제' : '대화 그만하기';
    }
    if (reportBtn) {
      reportBtn.classList.remove('hidden');
      reportBtn.disabled = false;
    }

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
      if (visitBtn) {
        visitBtn.classList.add('hidden');
      }
      pop.classList.remove('hidden');
      document.body.classList.add('diver-card-open');
      return;
    }

    const isFav = this.isFriendAccepted(npc.cfg.name);
    // 친구 추가는 소셜 로그인 회원끼리만: 나 또는 상대가 방문자면 친구 버튼을 숨김 (이미 친구면 해제 버튼만 유지)
    const canFriend = this._canFriendWithPeer(npc);
    if (visitBtn) {
      visitBtn.classList.toggle('hidden', !canFriend);
    }
    const pendingReq = !isFav && canFriend ? this._getPendingFriendRequest(npc.cfg.name) : null;
    const isPending = Boolean(pendingReq);
    const isIncoming = Boolean(pendingReq && pendingReq.direction === 'in');
    if (badgeEl) {
      badgeEl.textContent = isFav
        ? '내 친구'
        : (isIncoming ? '친구 요청 도착' : (isPending ? '수락 대기 중' : this._getDiverZoneShortLabel(npc)));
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
        ? '내 친구 (해제)'
        : (isIncoming
          ? '친구 요청 수락하기'
          : (isPending ? '수락 대기 중 (취소)' : '친구 요청 보내기'));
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
        ? `내 바다 친구 ${favs.length}명 보기`
        : '내 바다 친구 목록 보기';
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

      if (this.isLoggedInAccount()) {
        const visitSanctBtn = document.createElement('button');
        visitSanctBtn.type = 'button';
        visitSanctBtn.className = 'friend-join-btn friend-visit-btn title-font';
        visitSanctBtn.textContent = '해변 방문';
        visitSanctBtn.addEventListener('click', () => {
          const accModal = document.getElementById('account-modal');
          if (accModal) accModal.classList.add('hidden');
          const friendsModal = document.getElementById('friends-modal');
          if (friendsModal) friendsModal.classList.add('hidden');
          this.visitNeighborSanctuaryByName(f.name);
        });
        btns.appendChild(visitSanctBtn);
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
    if (npc.isRemotePlayer && (npc.spaceId === 'my_sanctuary' || (npc.spaceId && npc.spaceId.startsWith('sanctuary:')))) {
      this.closeFriendsModal(false);
      const accModal = document.getElementById('account-modal');
      if (accModal) accModal.classList.add('hidden');
      this.closeDiverCardPopover();
      const sanctOwner = (npc.spaceId && npc.spaceId.startsWith('sanctuary:'))
        ? npc.spaceId.slice(10)
        : name;
      this.visitNeighborSanctuaryByName(sanctOwner || name, npc);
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

  cycleShellKind() {}

  dropShellOrnamentAtPlayer() {}

  pickupNearbyShellAtPlayer() {}

  lieOnPublicSunbed(sunbed) {
    if (!sunbed || !this.world || this.isWardrobeOpen || this.activeSpace !== 'public') return;
    if (this.waterState !== 'land') {
      if (Math.hypot(this.playerPos.x, this.playerPos.z) <= 21.8) {
        this._setWaterState('land');
      } else {
        return;
      }
    }
    this.sound.ensureReady();
    this._syncSoundButton();

    this.world.removeBeachTowel();
    this._pendingPublicSunbed = null;
    this.isLyingOnTowel = true;
    this.lyingOnPublicSunbed = sunbed;
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    if (this.joyVec) { this.joyVec.x = 0; this.joyVec.y = 0; }
    this.playerPos.set(sunbed.worldX, sunbed.worldY, sunbed.worldZ);
    this.playerRotY = sunbed.faceAngle;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;
    const isSitMode = sunbed.mode === 'sit';
    if (isSitMode) {
      this.player.setTowelLying(false);
      this.player.setResting(true);
    } else {
      this.player.setResting(false);
      this.player.setTowelLying(true);
    }
    this.sound.setMovingActivity(false);
    this.sound.playTowelRustle(this.playerPos);

    const btn = document.getElementById('beach-towel-btn');
    if (btn) {
      btn.textContent = '일어나기';
      btn.classList.add('active');
    }
    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(this.world.getGroundHeight(this.playerPos.x, this.playerPos.z));
    this.showToast(
      sunbed.toastIcon || (isSitMode ? '🪑' : '🛏️'),
      sunbed.toastTitle || (isSitMode ? '해변 의자에 앉았어요' : '파라솔 옆 선베드에 누웠어요'),
      '일어나기 버튼을 누르거나 해변 바닥을 터치해 걸어가면 일어날 수 있어요.'
    );
  }

  toggleBeachTowelRest(forceStand = false, silent = false) {
    const btn = document.getElementById('beach-towel-btn');
    if (this.isLyingOnTowel || forceStand) {
      const wasLying = this.isLyingOnTowel;
      const wasSunbed = Boolean(this.lyingOnPublicSunbed);
      this.isLyingOnTowel = false;
      this.lyingOnPublicSunbed = null;
      this._pendingPublicSunbed = null;
      if (this.player) {
        this.player.setTowelLying(false);
        if (!this.isPlayerResting) {
          this.player.setResting(false);
        }
      }
      if (this.world) this.world.removeBeachTowel();
      if (wasSunbed && this.world && this.playerPos) {
        const stepAngle = this.playerRotY + Math.PI * 0.5;
        this.playerPos.x += Math.sin(stepAngle) * 0.62;
        this.playerPos.z += Math.cos(stepAngle) * 0.62;
        this.playerPos.y = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
        if (this.player && this.player.group) {
          this.player.group.position.copy(this.playerPos);
        }
      }
      if (btn) {
        btn.textContent = '타올눕기';
        btn.classList.remove('active');
      }
      this._updateHotSpringContextBtn();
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

    const nearBed = (this.world && typeof this.world.findNearestPublicSunbed === 'function')
      ? this.world.findNearestPublicSunbed(this.playerPos.x, this.playerPos.z, 2.35)
      : null;
    if (nearBed) {
      this.lieOnPublicSunbed(nearBed);
      return;
    }

    this.sound.ensureReady();
    this._syncSoundButton();

    const placed = this.world.placeBeachTowel(this.playerPos.x, this.playerPos.z, this.playerRotY);
    if (!placed) return;

    this.isLyingOnTowel = true;
    this.lyingOnPublicSunbed = null;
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
    this._updateHotSpringContextBtn();
    if (!silent) {
      this._triggerNearbyLivingReaction('towel');
    }
  }

  toggleDiveAction() {
    if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') {
      this.returnToPublicOcean(false);
      return;
    }
    if ((this.activeSpace === 'my_sanctuary' || this.activeSpace === 'public') && this.isSanctuaryDecorating) {
      this.setSanctuaryDecorateMode(false, false, false);
    }
    this.sound.ensureReady();
    this._syncSoundButton();

    this._standUpFromHotSpring();
    const camDist = this._isMobileLayout() ? 8.8 : 7.6;
    const isSanct = this.activeSpace === 'my_sanctuary';
    const minDiveR = isSanct ? 14.0 : 24.2;

    if (this.waterState === 'land') {
      this.playerVelX = 0;
      this.playerVelZ = 0;
      // 해변 또는 공중 펭귄 빙하섬 -> 바닷속 잠수
      let angle = Math.atan2(this.playerPos.z, this.playerPos.x);
      const ice = !isSanct && this.world && this.world.iceberg;
      const onIce = Boolean(!isSanct && (this._onFloatingIceberg || (ice && this.world.isOnIceberg && this.world.isOnIceberg(this.playerPos.x, this.playerPos.z))));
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
        const maxR = (this.world && this.world.MAX_RADIUS) ? (this.world.MAX_RADIUS - 0.8) : 90;
        const targetR = Math.min(maxR, Math.max(minDiveR, Math.hypot(this.playerPos.x, this.playerPos.z)));
        this.playerPos.x = Math.cos(angle) * targetR;
        this.playerPos.z = Math.sin(angle) * targetR;
      }
      this.swimDepthOffset = isSanct ? -2.4 : -2.6;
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
      const minSafeSurfR = isSanct ? 13.8 : 24.4;
      if (gY > -2.05 || curR < minSafeSurfR) {
        const ang = curR > 0.35 ? Math.atan2(this.playerPos.z, this.playerPos.x) : Math.PI * 0.5;
        const maxR = (this.world && this.world.MAX_RADIUS) ? (this.world.MAX_RADIUS - 0.8) : 90;
        const safeR = Math.min(maxR, Math.max(minSafeSurfR + 0.2, curR));
        this.playerPos.x = Math.cos(ang) * safeR;
        this.playerPos.z = Math.sin(ang) * safeR;
        gY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
      }
      if (this.targetWalkPoint) {
        const twR = Math.hypot(this.targetWalkPoint.x, this.targetWalkPoint.z);
        if (twR < minDiveR || this.world.getGroundHeight(this.targetWalkPoint.x, this.targetWalkPoint.z) > -1.2) {
          this.targetWalkPoint = null;
        }
      }
      this._manualDepthHoldUntil = performance.now() * 0.001 + 2.0;
      this.swimDepthOffset = Math.min(-2.1, Math.max(gY + 0.85, isSanct ? -2.6 : -2.9));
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
    if (nextState !== 'land' && this.isPlayerResting && !this.restingAtSanctuary) {
      this._standUpFromHotSpring(true);
    }
    if (nextState !== 'land' && this.isPlayerResting && this.restingAtSanctuary) {
      this._standUpFromHotSpring(false);
    }
    if (nextState !== 'land' && this.isLyingOnTowel) {
      this.toggleBeachTowelRest(true, true);
    }
    if (this.waterState === nextState) {
      this._updateSanctuaryHUD();
      this._syncDiveDockLabels();
      return;
    }
    if (nextState === 'land') {
      if (this.swimTogetherSession) {
        this.stopSwimTogether();
      }
      if (this.observingCreature && !this.observingCreature.isRemoteCustomFish && !this.observingCreature.isMyPublicCustomFish) {
        this.closeCreatureObservePanel(true);
      }
      if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
        this.sound.setSecretSpotAudio(null);
      }
      this.currentSecretSpotId = null;
      const spotBannerEl = document.getElementById('spot-discovery-banner');
      if (spotBannerEl) spotBannerEl.classList.add('hidden');
    }
    const prevState = this.waterState;
    this.waterState = nextState;
    this.isUnderwater = nextState === 'underwater';

    document.getElementById('underwater-overlay').classList.toggle('active', nextState === 'underwater');
    this._updateSanctuaryHUD();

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

  triggerPlayerChatOrEmote(text, isEmote = false, emoteOrWave = 'wave', isProximityFreeChat = false) {
    const THREE = window.THREE;

    const emoteType = typeof emoteOrWave === 'string'
      ? emoteOrWave
      : (emoteOrWave ? 'wave' : 'cheer');

    let cleanText = Array.from(String(text || '').replace(/\s+/g, ' ').trim()).slice(0, 36).join('');
    if (!cleanText && !isEmote) return false;

    if (cleanText) {
      const chatFilter = window.Game && window.Game.ChatFilter;
      if (chatFilter && typeof chatFilter.check === 'function') {
        const checkRes = chatFilter.check(cleanText);
        if (!checkRes.ok) {
          if (this.sound) this.sound.playPop();
          this.showToast('', checkRes.reason || '바르고 고운 말로 대화해 주세요.', '');
          return false;
        }
        cleanText = checkRes.text;
      }
    }

    if (this.online && mulseomFeatureOn('realtimeChat')) {
      const sendRes = this.online.prepareAndSendChat(cleanText, emoteType, isEmote, Boolean(cleanText || isProximityFreeChat));
      if (!sendRes.ok) {
        if (this.sound) this.sound.playPop();
        this.showToast('', sendRes.reason || '잠시 후 다시 말해 주세요', '');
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
      this.showSpeechBubble(this.playerLabel, cleanText, 6.0);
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

  _stripTextEmojis(str) {
    return String(str || '')
      .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  showToast(icon, title, desc = '') {
    const toast = document.getElementById('fish-toast');
    if (!toast) return;
    const iconEl = document.getElementById('toast-icon');
    const titleEl = document.getElementById('toast-title');
    const descEl = document.getElementById('toast-desc');
    if (iconEl) {
      iconEl.textContent = '';
      iconEl.style.display = 'none';
    }
    if (titleEl) titleEl.textContent = this._stripTextEmojis(title);
    if (descEl) descEl.textContent = this._stripTextEmojis(desc);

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
      const raw = nickInput.value.trim();
      if (raw && window.Game && window.Game.ChatFilter) {
        const check = typeof window.Game.ChatFilter.validateName === 'function'
          ? window.Game.ChatFilter.validateName(raw, 16)
          : { ok: !window.Game.ChatFilter.hasProfanity(raw) };
        if (!check.ok) {
          return;
        }
      }
      const name = raw || (this.player && this.player.config.name) || '윤슬다이버';
      this.player.config.name = name;
      this._setCharacterLabelName(this.playerLabel, name);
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
        lock.textContent = '';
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
      this._refreshWardrobeLocks();
    });

    const cancelWardrobeBtn = document.getElementById('cancel-wardrobe-btn');
    const triggerCancelWardrobeSafely = e => {
      if (e) {
        e.stopPropagation();
      }
      const nowMs = performance.now();
      if (this._lastStartPlayBtnMs && nowMs - this._lastStartPlayBtnMs < 320) return;
      this._lastStartPlayBtnMs = nowMs;
      if (nickInput && document.activeElement === nickInput) {
        nickInput.blur();
      }
      this.cancelWardrobe();
    };
    if (cancelWardrobeBtn) {
      cancelWardrobeBtn.addEventListener('pointerdown', e => {
        if (e.button === undefined || e.button === 0) {
          e.preventDefault();
          triggerCancelWardrobeSafely(e);
        }
      });
      cancelWardrobeBtn.addEventListener('click', triggerCancelWardrobeSafely);
    }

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
    this._renderSanctuaryDecorItems();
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
    if (this.player && this.player.config) {
      this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);
    }
    document.body.classList.add('wardrobe-open');
    document.getElementById('wardrobe-panel').classList.remove('hidden');
    const wTitle = document.getElementById('wardrobe-title');
    const nickInput = document.getElementById('nickname-input');
    if (wTitle) wTitle.textContent = '캐릭터 꾸미기';
    if (nickInput && this.player && this.player.config.name) {
      nickInput.value = this.player.config.name;
    }
    const cancelBtn = document.getElementById('cancel-wardrobe-btn');
    if (cancelBtn) {
      cancelBtn.disabled = false;
      cancelBtn.textContent = '저장하지 않고 나가기';
    }
    const startBtn = document.getElementById('start-play-btn');
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = '저장하고 나가기';
    }
    this.sound.playPop();
    this._focusCameraForWardrobe(true);
  }

  cancelWardrobe() {
    if (!this.isWardrobeOpen) return;
    const wasFirstStart = Boolean(this.isFirstStart);
    this._nicknameManuallyEdited = false;
    this.isWardrobeOpen = false;
    this.closeWardrobeUnlockModal();

    const snap = (this._wardrobeEntrySnapshot && typeof this._wardrobeEntrySnapshot === 'object')
      ? Object.assign({}, this._wardrobeEntrySnapshot)
      : null;
    if (snap && this.player) {
      this.player.applyConfig(snap);
      if (snap.name) {
        this._setCharacterLabelName(this.playerLabel, snap.name);
        const nickInput = document.getElementById('nickname-input');
        if (nickInput) {
          nickInput.value = snap.name;
          if (document.activeElement === nickInput && typeof nickInput.blur === 'function') {
            try {
              nickInput.blur();
            } catch (e) {}
          }
        }
      }
      this._refreshWardrobeLocks();
    }

    document.body.classList.remove('wardrobe-open', 'start-studio-mode');
    document.getElementById('wardrobe-panel').classList.add('hidden');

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
    this._refreshAccountUI();

    if (wasFirstStart) {
      this.isFirstStart = false;
      this.player.triggerWave(2.0);
      this.showToast('🌴', `환영해요, ${this.player.config.name}님!`, '');
    } else {
      this.showToast('↩️', '꾸미기 전 모습으로 돌아왔어요', '변경 사항을 저장하지 않고 이전 캐릭터 스타일을 유지했어요.');
    }
    this._syncMyOnlineProfile();
  }

  closeWardrobe() {
    if (!this.isWardrobeOpen) return;
    const nickInput = document.getElementById('nickname-input');
    const typedName = nickInput ? nickInput.value.trim() : '';
    if (typedName && window.Game && window.Game.ChatFilter) {
      const nameCheck = typeof window.Game.ChatFilter.validateName === 'function'
        ? window.Game.ChatFilter.validateName(typedName, 16)
        : { ok: !window.Game.ChatFilter.hasProfanity(typedName), reason: '욕설·비속어·부적절한 은어가 포함된 별명은 사용할 수 없어요.' };
      if (!nameCheck.ok) {
        const snapName = (this._wardrobeEntrySnapshot && this._wardrobeEntrySnapshot.name) || '윤슬다이버';
        if (this.player && this.player.config) {
          this.player.config.name = snapName;
          this._setCharacterLabelName(this.playerLabel, snapName);
        }
        nickInput.value = '';
        if (this.sound) this.sound.playPop();
        this.showToast('🫧', '고운 별명을 지어 주세요', nameCheck.reason || '욕설·비속어·부적절한 은어가 포함된 별명은 사용할 수 없어요.');
        nickInput.focus();
        return;
      }
    }

    const candidateRaw = typedName || (this.player && this.player.config.name) || this.generateUniqueNickname();
    let candidateClean = (window.Game && window.Game.ChatFilter)
      ? window.Game.ChatFilter.cleanName(candidateRaw, '윤슬다이버', 16)
      : candidateRaw;

    // 현재 바다(접속 다이버 + NPC)에 이미 같은 별명이 있는 경우:
    // 로그인 계정의 본래 별명(수동 수정하지 않은 상태)은 다른 기기·이전 유령 세션 때문에 임의 별명으로 바뀌지 않도록 그대로 유지!
    if (this._isNicknameTakenInWorld(candidateClean)) {
      if (this._nicknameManuallyEdited) {
        if (this.sound) this.sound.playPop();
        this.showToast('🫧', '이미 바다에 같은 별명을 가진 다이버가 있어요!', '다른 별명을 입력하거나 [별명추천]을 눌러보세요.');
        if (nickInput) nickInput.focus();
        return;
      }
      if (!this.isLoggedInAccount()) {
        candidateClean = this.generateUniqueNickname(candidateClean);
      }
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
    if (this._applyDevOrAdminResourceGrant()) {
      this._syncTreasureHudUI();
      this._refreshWardrobeLocks();
    }
    document.body.classList.remove('wardrobe-open', 'start-studio-mode');
    document.getElementById('wardrobe-panel').classList.add('hidden');

    // 서버 DB에 다른 회원이 먼저 등록한 별명인지는 화면 전환을 막지 않고 비동기로 확인
    const auth = this._cloudAuth();
    if (auth && auth.user && candidateClean) {
      auth.user.nickname = candidateClean;
    }
    if (manuallyEdited && auth && typeof auth.checkNickname === 'function' && mulseomFeatureOn('cloudAuth')) {
      auth.checkNickname(candidateClean).then(checkRes => {
        if (checkRes && checkRes.taken && this.player && this.player.config) {
          const fallbackName = this.generateUniqueNickname(candidateClean);
          this.player.config.name = fallbackName;
          if (auth && auth.user) auth.user.nickname = fallbackName;
          this._setCharacterLabelName(this.playerLabel, fallbackName);
          if (nickInput) nickInput.value = fallbackName;
          this._saveUserProfile(true);
          if (typeof auth.flush === 'function') auth.flush(true);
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
    if (this.player && this.player.config) {
      this._wardrobeEntrySnapshot = Object.assign({}, this.player.config);
    }
    this._saveUserProfile(true);
    const flushAuth = this._cloudAuth();
    if (flushAuth && typeof flushAuth.flush === 'function') {
      flushAuth.flush(true);
    }
    this._refreshAccountUI();

    if (wasFirstStart) {
      this.isFirstStart = false;
      this.player.triggerWave(2.0);
      this.showToast('🌴', `환영해요, ${this.player.config.name}님!`, '');
    } else {
      this.showToast('✨', '캐릭터 꾸미기를 저장했어요!', '바뀐 스타일과 별명이 그대로 반영되었어요.');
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

  _getBookCustomFishEntries() {
    const entries = [];
    const activeList = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    activeList.forEach(f => {
      if (!f || f.stage === 'egg') return;
      const spMeta = this._getMyFishSpeciesById(f.species);
      const stageName = f.stage === 'adult'
        ? spMeta.adultName
        : f.stage === 'youth'
        ? spMeta.youthName
        : spMeta.babyName;
      const likes = Math.max(0, Math.floor(Number(f.likes) || 0));
      const honorTitle = this._getCustomFishHonorTitle(likes);
      entries.push({
        id: `custom_active_${f.id}`,
        isCustomFishBookEntry: true,
        isReleasedCustomFish: false,
        customFishRef: f,
        name: f.name,
        species: f.species,
        rarity: 'legendary',
        rarityLabel: f.stage === 'adult'
          ? (honorTitle ? `${honorTitle} · 성체` : '내가 키운 성체')
          : f.stage === 'youth'
          ? '내가 키운 청년'
          : '내가 키운 아기',
        badge: f.stage === 'adult'
          ? this._formatCustomFishLikesBadge(likes)
          : (f.habitat === 'public' ? '메인 해변 외출중' : '내 해변 서식'),
        zone: f.habitat === 'public' ? '메인 해변 바다 (외출중)' : '나만의 해변 에메랄드 만',
        eduDesc: `${stageName} · 나만의 해변 조개 요람에서 태어나 정성껏 보살피고 꾸며준 세상에 하나뿐인 바다친구예요.`
      });
    });

    const releasedList = Array.isArray(this.releasedCustomFishes) ? this.releasedCustomFishes : [];
    releasedList.forEach(f => {
      if (!f) return;
      const spMeta = this._getMyFishSpeciesById(f.species);
      const likes = Math.max(0, Math.floor(Number(f.likes) || 0));
      const honorTitle = this._getCustomFishHonorTitle(likes);
      entries.push({
        id: `custom_released_${f.id}`,
        isCustomFishBookEntry: true,
        isReleasedCustomFish: true,
        customFishRef: f,
        name: f.name,
        species: f.species,
        rarity: 'legendary',
        rarityLabel: honorTitle ? `${honorTitle} · 바다 독립` : '바다로 독립한 친구',
        badge: this._formatCustomFishLikesBadge(likes),
        zone: '드넓은 대양 어딘가 (소중한 추억)',
        eduDesc: `${spMeta.adultName} · 내 해변에서 성체까지 키워낸 뒤 드넓은 바다로 독립시켜 준 소중한 친구예요.`
      });
    });
    return entries;
  }

  _refreshBookTabCounts() {
    const tabsWrap = document.getElementById('book-filter-tabs');
    if (!tabsWrap) return;
    const catalog = (window.Game.FISH_CATALOG || []).filter(f => f && !f.isStaticCoral && f.category !== 'coral');
    const ownedCount = catalog.filter(f => this.creaturesMgr.isSpeciesDiscovered(f.id)).length;
    const customEntries = this._getBookCustomFishEntries();

    tabsWrap.querySelectorAll('.book-tab').forEach(btn => {
      const f = btn.getAttribute('data-filter');
      if (f === 'all') btn.textContent = `전체 (${catalog.length})`;
      else if (f === 'owned') btn.textContent = `단짝·수집 (${ownedCount})`;
      else if (f === 'my_custom') btn.textContent = `내 물고기 (${customEntries.length})`;
      else if (f === 'mammal_shark') {
        const cnt = catalog.filter(x => x.category === 'mammal' || x.category === 'shark').length;
        btn.textContent = `고래·상어·거북 (${cnt})`;
      } else if (f === 'fish') {
        const cnt = catalog.filter(x => x.category === 'fish' || x.category === 'korea').length;
        btn.textContent = `바다·심해어 (${cnt})`;
      } else if (f === 'invert_jelly') {
        const cnt = catalog.filter(x => x.category === 'invert' || x.category === 'jelly').length;
        btn.textContent = `게·문어·해파리 (${cnt})`;
      }
    });
  }

  _updateBookBadge() {
    const { found, total } = this.creaturesMgr.getDiscoveredSummary();
    const textEl = document.getElementById('book-count-text');
    if (textEl) textEl.textContent = '도감';
    const btnEl = document.getElementById('open-book-btn');
    if (btnEl) btnEl.setAttribute('aria-label', `바다 생물 도감 열기 (${found}/${total})`);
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

    if (fish.isCustomFishBookEntry && fish.customFishRef) {
      const cf = fish.customFishRef;
      const spMeta = this._getMyFishSpeciesById(cf.species);
      const rawGrowth = Math.max(0, Math.min(100, Math.round(Number(cf.growth) || 0)));
      const pct = (cf.stage === 'adult' || fish.isReleasedCustomFish)
        ? 100
        : cf.stage === 'youth'
        ? Math.min(99, Math.round(50 + (rawGrowth / 100) * 50))
        : Math.min(49, Math.round(15 + (rawGrowth / 100) * 35));

      const card = document.createElement('div');
      card.className = 'book-detail-card';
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
      img.src = (this.creaturesMgr && typeof this.creaturesMgr.getCustomFishThumbnailUrl === 'function')
        ? this.creaturesMgr.getCustomFishThumbnailUrl(cf, false, this.renderer)
        : '';
      img.alt = `${cf.name} 3D 모습`;

      const title = document.createElement('h3');
      title.className = 'title-font';
      title.textContent = `${cf.name || spMeta.name}`;

      const badgeRow = document.createElement('div');
      badgeRow.className = 'book-detail-badges';
      const rBadge = document.createElement('span');
      rBadge.className = 'obs-rarity-badge title-font rarity-legendary';
      rBadge.textContent = fish.rarityLabel;
      const badge = document.createElement('span');
      badge.className = 'fish-badge-pill';
      badge.textContent = fish.badge;
      const zone = document.createElement('span');
      zone.className = 'fish-zone-line';
      zone.textContent = `${fish.zone}`;
      badgeRow.appendChild(rBadge);
      badgeRow.appendChild(badge);
      badgeRow.appendChild(zone);

      const affBox = document.createElement('div');
      affBox.className = 'book-affinity-box';
      const affHead = document.createElement('div');
      affHead.className = 'book-affinity-head title-font';
      const affLeft = document.createElement('span');
      affLeft.textContent = fish.isReleasedCustomFish
        ? '바다로 독립한 소중한 추억'
        : cf.stage === 'adult'
        ? '성체 100% 성장 완료'
        : '현재 성장 진행도';
      const affRight = document.createElement('span');
      if (cf.stage === 'adult' || fish.isReleasedCustomFish) {
        affRight.innerHTML = this._formatCustomFishHeartHtml(cf.likes, true);
      } else {
        affRight.textContent = `${pct}%`;
      }
      affHead.appendChild(affLeft);
      affHead.appendChild(affRight);
      const affTrack = document.createElement('div');
      affTrack.className = 'book-affinity-track';
      const affFill = document.createElement('div');
      affFill.className = 'book-affinity-bar-fill';
      affFill.style.width = `${pct}%`;
      affTrack.appendChild(affFill);
      affBox.appendChild(affHead);
      affBox.appendChild(affTrack);

      const desc = document.createElement('p');
      desc.className = 'fish-edu-box';
      desc.textContent = fish.eduDesc;

      const bottomRow = document.createElement('div');
      bottomRow.className = 'fish-bottom-row';
      bottomRow.style.flexWrap = 'wrap';
      bottomRow.style.gap = '8px';

      if (cf.stage === 'adult' || fish.isReleasedCustomFish) {
        const isInPublic = cf.habitat === 'public';
        const isBuddyMode = isInPublic && cf.publicMode !== 'free';
        const isFreePublic = isInPublic && cf.publicMode === 'free';

        const summonBtn = document.createElement('button');
        summonBtn.type = 'button';
        summonBtn.className = 'buddy-summon-btn title-font' + (isBuddyMode ? ' active' : '');
        summonBtn.textContent = isBuddyMode ? '단짝 보내기' : '단짝으로 부르기';
        summonBtn.addEventListener('click', e => {
          e.stopPropagation();
          if (isBuddyMode) {
            cf.publicMode = 'free';
            this._syncMyCustomFish3DEntities(false);
            this._syncActiveBuddyChipUI();
            this._saveUserProfile(true);
            this.sound.playPop();
            this.showToast('', `'${cf.name}'가 자유 유영으로 전환되었어요`, '');
          } else {
            const ok = this.setCustomFishHabitat(cf, 'public', 'buddy');
            if (!ok) return;
            this.sound.ensureReady();
            this.sound.playBubbleRing(this.playerPos);
            this.showToast('', `'${cf.name}'이(가) 내 단짝으로 헤엄쳐 와요!`, '바닷속에서 내 곁을 든든하게 따라다녀요.');
          }
          this._closeBookDetail();
          const modal = document.getElementById('book-modal');
          if (modal) modal.classList.add('hidden');
        });

        const habitatBtn = document.createElement('button');
        habitatBtn.type = 'button';
        habitatBtn.className = 'buddy-summon-btn title-font' + (isFreePublic ? ' active' : '');
        habitatBtn.textContent = isInPublic
          ? (fish.isReleasedCustomFish ? '바다로 보내기' : '내 해변으로 부르기')
          : '메인 해변으로 부르기';
        habitatBtn.addEventListener('click', e => {
          e.stopPropagation();
          if (isInPublic) {
            const returnTarget = fish.isReleasedCustomFish ? 'ocean' : 'sanctuary';
            const ok = this.setCustomFishHabitat(cf, returnTarget, 'buddy');
            if (!ok) return;
            this.sound.playPop();
            this.showToast(
              '',
              fish.isReleasedCustomFish
                ? `'${cf.name}'가 다시 넓은 바다로 여행을 떠났어요`
                : `'${cf.name}'를 내 해변으로 불렀어요`,
              ''
            );
          } else {
            const ok = this.setCustomFishHabitat(cf, 'public', 'free');
            if (!ok) return;
            this.sound.ensureReady();
            this.sound.playTreasureChime(this.playerPos);
            this.showToast('', `'${cf.name}'를 메인 해변으로 불렀어요!`, '메인 해변 앞바다에서 자유롭게 헤엄쳐요.');
          }
          this._closeBookDetail();
          const modal = document.getElementById('book-modal');
          if (modal) modal.classList.add('hidden');
        });

        bottomRow.appendChild(summonBtn);
        bottomRow.appendChild(habitatBtn);
      } else {
        const countBadge = document.createElement('span');
        countBadge.className = 'touch-count-badge';
        countBadge.textContent = `성체(100%)까지 자라면 메인 해변에 데려갈 수 있어요 (현재 ${pct}%)`;
        bottomRow.appendChild(countBadge);
      }

      card.appendChild(closeBtn);
      card.appendChild(img);
      card.appendChild(title);
      card.appendChild(badgeRow);
      card.appendChild(affBox);
      card.appendChild(desc);
      card.appendChild(bottomRow);
      spot.appendChild(card);
      return;
    }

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
    zone.textContent = `${fish.zone}`;
    badgeRow.appendChild(rBadge);
    badgeRow.appendChild(badge);
    badgeRow.appendChild(zone);

    const affBox = document.createElement('div');
    affBox.className = 'book-affinity-box';
    const affHead = document.createElement('div');
    affHead.className = 'book-affinity-head title-font';
    const affLeft = document.createElement('span');
    affLeft.textContent = discovered ? '친밀도 완성 (도감 정식 등록 ✓)' : '현재 쌓은 친밀도';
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
      : `발견 힌트: ${fish.hint} (공개 바다에서 쓰다듬기(+1)·함께 유영(+10)·영롱 바다유리 선물(+30)로 친밀도 ${maxAff}을 채우면 도감에 등록돼요!)`;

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
      headLabel.textContent = '실제 사진';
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
        lockIcon.textContent = '';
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
        countBadge.textContent = `바닷속 정착 산호 기록 완료 (교감 ${Math.max(1, count)}회)`;
        bottomRow.appendChild(countBadge);
      } else {
        countBadge.textContent = `친밀도 ${maxAff} 달성 · 단짝 동행 가능!`;
        bottomRow.appendChild(countBadge);

        const summonBtn = document.createElement('button');
        summonBtn.type = 'button';
        const isCurrentBuddy = activeBuddyId === fish.id;
        summonBtn.className = 'buddy-summon-btn title-font' + (isCurrentBuddy ? ' active' : '');
        summonBtn.textContent = isCurrentBuddy ? '단짝 보내기' : '단짝으로 부르기';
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
            const outingFish = typeof this._getPublicOutingCustomFish === 'function' ? this._getPublicOutingCustomFish() : null;
            if (outingFish && outingFish.publicMode !== 'free') {
              outingFish.publicMode = 'free';
            }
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
      subEl.textContent = `수집 도감 ${found}/${total}종 · 바닷속에서 만나 친밀도를 채우면 도감에 등록되고 단짝으로 데리고 다닐 수 있어요!`;
    }

    const activeBuddyId = this.creaturesMgr.buddyCreature ? this.creaturesMgr.buddyCreature.speciesId : null;
    const customEntries = this._getBookCustomFishEntries();

    const catalogList = (window.Game.FISH_CATALOG || []).filter(fish => {
      if (!fish || fish.isStaticCoral || fish.category === 'coral') return false;
      if (filterTag === 'my_custom') return false;
      const isDisc = this.creaturesMgr.isSpeciesDiscovered(fish.id);
      if (filterTag === 'all') return true;
      if (filterTag === 'owned') return isDisc;
      if (filterTag === 'mammal_shark') return fish.category === 'mammal' || fish.category === 'shark';
      if (filterTag === 'fish') return fish.category === 'fish' || fish.category === 'korea';
      if (filterTag === 'invert_jelly') return fish.category === 'invert' || fish.category === 'jelly';
      return fish.category === filterTag;
    });

    const list = (filterTag === 'my_custom') ? customEntries : catalogList;

    if (filterTag === 'my_custom' && list.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 38px 18px; color: rgba(230,248,255,0.88); font-size: 0.95rem; line-height: 1.6;';
      emptyEl.textContent = '아직 부화한 물고기가 없어요. 내 해변 조개 요람에서 알을 맞이해 보세요.';
      grid.appendChild(emptyEl);
      return;
    }
    if (filterTag === 'owned' && list.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 38px 18px; color: rgba(230,248,255,0.88); font-size: 0.95rem; line-height: 1.6;';
      emptyEl.textContent = '아직 단짝으로 등록된 바다 생물이 없어요. 바닷속에서 생물과 교감해 친밀도를 채워보세요.';
      grid.appendChild(emptyEl);
      return;
    }

    const pendingQueue = [];
    const has3DThumb = this.creaturesMgr && typeof this.creaturesMgr.getCreatureThumbnailUrl === 'function';
    const placeholderSrc = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';

    list.forEach((fish, idx) => {
      if (fish.isCustomFishBookEntry && fish.customFishRef) {
        const cf = fish.customFishRef;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'fish-entry fish-tile discovered rarity-legendary';
        card.dataset.fishId = fish.id;
        card.addEventListener('click', () => {
          this.sound.playPop();
          this.spotlightFishId = fish.id;
          this._renderSpotlight(fish, true);
        });

        const sqWrap = document.createElement('span');
        sqWrap.className = 'fish-tile-square';

        const img = document.createElement('img');
        img.className = 'fish-tile-img';
        img.width = 384;
        img.height = 384;
        img.alt = `${cf.name} 3D 모습`;
        img.src = (this.creaturesMgr && typeof this.creaturesMgr.getCustomFishThumbnailUrl === 'function')
          ? this.creaturesMgr.getCustomFishThumbnailUrl(cf, true, this.renderer)
          : placeholderSrc;

        const cfLikes = Math.max(0, Math.floor(Number(cf.likes) || 0));
        const likesBadge = this._formatCustomFishLikesBadge(cfLikes);
        const stateLabel = fish.isReleasedCustomFish ? '독립' : (cf.habitat === 'public' ? '외출' : '');
        if (stateLabel) {
          const tagEl = document.createElement('span');
          tagEl.className = 'fish-tile-korea-tag title-font';
          tagEl.textContent = stateLabel;
          sqWrap.appendChild(tagEl);
        }
        const status = document.createElement('span');
        status.className = 'fish-tile-status custom-fish-like-badge title-font';
        status.textContent = likesBadge;

        const name = document.createElement('span');
        name.className = 'fish-tile-name';
        name.textContent = cf.name;

        sqWrap.appendChild(img);
        sqWrap.appendChild(status);
        sqWrap.appendChild(name);
        card.appendChild(sqWrap);
        grid.appendChild(card);
        return;
      }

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
        korTag.textContent = '보호종';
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
      status.textContent = activeBuddyId === fish.id
        ? '단짝'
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

    if (this.isFishCustomizingOpen && this.activeSpace === 'my_sanctuary') {
      this.sound.setMovingActivity(false);
      if (this.player && this.player.group) {
        this.player.group.visible = false;
      }
      return;
    }
    const curEggCheckFish = (this.activeSpace === 'my_sanctuary' && this.isSanctuaryFishObserveOpen)
      ? ((this.myCustomFishes || [])[this.selectedMyFishIndex] || null)
      : null;
    const hideSelfForEggCloseup = Boolean(
      this.activeSpace === 'my_sanctuary' &&
      this.isSanctuaryFishObserveOpen &&
      !this._babySeaJumpAnim &&
      this.world &&
      this.world.sanctuaryClamCradle &&
      ((curEggCheckFish && (curEggCheckFish.stage === 'egg' || curEggCheckFish.justHatchedOnCradle)) || this.selectedMyFishIndex === -1 || (this.myCustomFishes || []).length === 0)
    );
    this.isObservingClamCradleEgg = hideSelfForEggCloseup;
    if (this.player && this.player.group && !this.isFishCustomizingOpen) {
      this.player.group.visible = !hideSelfForEggCloseup && !this.isChillMode;
    }
    if (this.playerLabel && !this.isFishCustomizingOpen && hideSelfForEggCloseup) {
      if (this.playerLabel.el) this.playerLabel.el.style.display = 'none';
      if (this.playerLabel.bubble) this.playerLabel.bubble.style.display = 'none';
    }
    if (this.remotePeers && hideSelfForEggCloseup) {
      this.remotePeers.forEach(peer => {
        if (peer && peer.char && peer.char.group) {
          peer.char.group.visible = false;
        }
        if (peer && peer.label) {
          if (peer.label.el) peer.label.el.style.display = 'none';
          if (peer.label.bubble) peer.label.bubble.style.display = 'none';
        }
      });
    }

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

    // 해변 모닥불 라운지 또는 내 해변 아지트 가구(의자 앉기 / 해변타올·해먹 눕기)에서 휴식 중일 때
    if (this.isPlayerResting) {
      if (Math.hypot(moveX, moveZ) > 0.14) {
        this._standUpFromHotSpring(true);
      } else {
        this.sound.setMovingActivity(false);
        if (!this.restingAtSanctuary && this.currentHotSpringSeatIndex >= 0 && this.world.hotSpring && Array.isArray(this.world.hotSpring.seats)) {
          const hsSeat = this.world.hotSpring.seats[this.currentHotSpringSeatIndex];
          if (hsSeat) {
            this.playerPos.set(hsSeat.worldX, hsSeat.worldY, hsSeat.worldZ);
            this.playerRotY = hsSeat.faceAngle;
          }
        }
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
        const isSanctLie = Boolean(this.restingAtSanctuary && this.sanctuaryRestMode === 'lie');
        this.player.update(dt, {
          isMoving: false,
          isUnderwater: false,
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
        if (this.lyingOnPublicSunbed) {
          if (this.lyingOnPublicSunbed.itemRef && this.world && typeof this.world.getSanctuaryRestDescriptor === 'function') {
            const desc = this.world.getSanctuaryRestDescriptor(this.lyingOnPublicSunbed.itemRef);
            if (desc && Number.isFinite(desc.worldX) && Number.isFinite(desc.worldZ)) {
              this.playerPos.set(desc.worldX, desc.worldY, desc.worldZ);
              this.playerRotY = desc.faceAngle;
            }
          } else if (Number.isFinite(this.lyingOnPublicSunbed.worldX) && Number.isFinite(this.lyingOnPublicSunbed.worldZ)) {
            this.playerPos.set(this.lyingOnPublicSunbed.worldX, this.lyingOnPublicSunbed.worldY, this.lyingOnPublicSunbed.worldZ);
            this.playerRotY = this.lyingOnPublicSunbed.faceAngle;
          }
        }
        this.player.group.position.copy(this.playerPos);
        this.player.group.rotation.y = this.playerRotY;
        const isSitMode = Boolean(this.lyingOnPublicSunbed && this.lyingOnPublicSunbed.mode === 'sit');
        this.player.update(dt, {
          isMoving: false,
          isUnderwater: false,
          isResting: isSitMode,
          isTowelLying: !isSitMode,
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
        if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') {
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
    } else if ((this.activeSpace === 'public' || this.activeSpace === 'my_sanctuary') && this.waterState === 'surface' && this.keys['KeyQ']) {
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
      this._pendingPublicSunbed = null;
      this._pendingCampfireSeat = null;
      this.approachingTreasure = null;
      this.approachingSanctuaryFishId = null;
      this.approachingClamCradle = false;
      if (inputMag > 0.20 && this.isSanctuaryFishObserveOpen) {
        this.closeMyFishLiveHUD(false);
      }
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
    } else if (
      this.followingCreature &&
      this.followingCreature.root &&
      (this.activeSpace === 'public' || (this.activeSpace === 'my_sanctuary' && Boolean(this.visitingNeighborSanctuary))) &&
      this.waterState !== 'land'
    ) {
      const fc = this.followingCreature;
      const isActivelySwimmingTogether = Boolean(this.swimTogetherSession && this.swimTogetherSession.creature === fc);
      const isFollowingMyBuddy = Boolean(
        (this.creaturesMgr && this.creaturesMgr.buddyCreature === fc) ||
        (fc.isMyPublicCustomFish && fc.fishRef && fc.fishRef.publicMode !== 'free')
      );
      if (fc._simActive === false || (!isActivelySwimmingTogether && isFollowingMyBuddy)) {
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
          const minSafeSwimR = this.activeSpace === 'my_sanctuary' ? 12.8 : 23.2;
          const gr0 = Math.hypot(goalX, goalZ);
          if (gr0 > 0.01 && gr0 < minSafeSwimR) {
            goalX *= minSafeSwimR / gr0;
            goalZ *= minSafeSwimR / gr0;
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
    } else if (this.sanctuarySwimWithFishSession && this.activeSpace === 'my_sanctuary' && this.waterState !== 'land') {
      const sess = this.sanctuarySwimWithFishSession;
      sess.swimAngle = (typeof sess.swimAngle === 'number' ? sess.swimAngle : Math.atan2(this.playerPos.z, this.playerPos.x)) + dt * 0.18;
      const swimOrbitR = sess.orbitR || 13.5;
      const goalX = Math.cos(sess.swimAngle) * swimOrbitR;
      const goalZ = Math.sin(sess.swimAngle) * swimOrbitR;
      const dx = goalX - this.playerPos.x;
      const dz = goalZ - this.playerPos.z;
      const remDist = Math.hypot(dx, dz);
      if (remDist > 0.08) {
        desiredDir.set(dx / remDist, 0, dz / remDist);
        desiredStrength = Math.min(0.88, Math.max(0.45, remDist / 2.0));
      }
    } else if (this.approachingSanctuaryFishId && this.activeSpace === 'my_sanctuary') {
      const inst = this._sanctFishInstances.get(this.approachingSanctuaryFishId);
      if (!inst || !inst.root || !inst.fishRef) {
        this.approachingSanctuaryFishId = null;
        this.targetWalkPoint = null;
      } else {
        const fPos = inst.root.position;
        const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
        if (this.waterState === 'surface' && gHere < -0.55) {
          this._setWaterState('underwater');
        }
        if (this.waterState === 'underwater') {
          this._manualDepthHoldUntil = performance.now() * 0.001 + 2.5;
          this.swimDepthOffset = Math.max(gHere + 0.55, Math.min(-0.68, fPos.y));
        }
        const dx = fPos.x - this.playerPos.x;
        const dz = fPos.z - this.playerPos.z;
        const hDist = Math.hypot(dx, dz);
        if (hDist <= 2.85) {
          this.approachingSanctuaryFishId = null;
          this.targetWalkPoint = null;
          this.playerRotY = Math.atan2(dx, dz);
          if (this.player && this.player.group) {
            this.player.group.rotation.y = this.playerRotY;
          }
          inst.observeAnchorX = fPos.x;
          inst.observeAnchorY = fPos.y;
          inst.observeAnchorZ = fPos.z;
          inst.root.rotation.y = Math.atan2(-dx, -dz);
          this._openSanctuaryFishObserveAtArrival(inst.fishRef);
        } else {
          desiredDir.set(dx / hDist, 0, dz / hDist);
          desiredStrength = Math.min(1.0, Math.max(0.42, (hDist - 1.8) / 2.2));
        }
      }
    } else if (this.approachingClamCradle && this.activeSpace === 'my_sanctuary' && this.world && this.world.sanctuaryClamCradle) {
      const cradle = this.world.sanctuaryClamCradle;
      const dx = cradle.x - this.playerPos.x;
      const dz = cradle.z - this.playerPos.z;
      const cDist = Math.hypot(dx, dz);
      if (cDist <= 2.85) {
        const preferNewEgg = Boolean(this._approachingCradlePreferNewEgg);
        this.approachingClamCradle = false;
        this._approachingCradlePreferNewEgg = false;
        this.targetWalkPoint = null;
        this.playerRotY = Math.atan2(dx, dz);
        if (this.player && this.player.group) {
          this.player.group.rotation.y = this.playerRotY;
        }
        this._openClamCradleAtArrival(preferNewEgg);
      } else {
        desiredDir.set(dx / cDist, 0, dz / cDist);
        desiredStrength = Math.min(1.0, Math.max(0.42, (cDist - 1.8) / 2.0));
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
            if (tn.y < -0.75) {
              const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
              if (this.waterState === 'surface' && gHere < -0.68) {
                this._setWaterState('underwater');
              }
              this._manualDepthHoldUntil = performance.now() * 0.001 + 3.5;
              this.swimDepthOffset = Math.max(gHere + 0.35, Math.min(-0.62, tn.y + 0.15));
            }
            const hDist = Math.hypot(tn.x - this.playerPos.x, tn.z - this.playerPos.z);
            const vDist = Math.abs((tn.y + 0.2) - this.playerPos.y);
            if (hDist <= 1.18 && vDist <= 1.40) {
              const picked = this.world.collectTreasureNode(tn);
              this.approachingTreasure = null;
              this.targetWalkPoint = null;
              if (picked) {
                this.addTreasure(picked.kind, 1, false);
                this._completeSeaStrollStep('treasure');
                this.creaturesMgr.spawnHeartBubbles(picked.position, 6, true);
              }
              return;
            }
          }
        } else if (at.type === 'prop') {
          const prop = at.prop;
          if (!prop || !prop.group || !prop.group.visible || (prop.type === 'chest' && (prop.rewardCooldown || 0) > 0)) {
            this.approachingTreasure = null;
            this.targetWalkPoint = null;
          } else {
            const pPos = prop.group.position;
            this.targetWalkPoint.set(pPos.x, pPos.y, pPos.z);
            if (pPos.y < -0.75) {
              const gHere = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
              if (this.waterState === 'surface' && gHere < -0.68) {
                this._setWaterState('underwater');
              }
              this._manualDepthHoldUntil = performance.now() * 0.001 + 3.5;
              this.swimDepthOffset = Math.max(gHere + 0.35, Math.min(-0.62, pPos.y + 0.20));
            }
            const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
            const vDist = Math.abs(pPos.y - this.playerPos.y);
            if (hDist <= 1.48 && vDist <= 1.70) {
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
        this._pendingCampfireSeat &&
        this.activeSpace === 'public' &&
        this.waterState === 'land'
      ) {
        const cs = this._pendingCampfireSeat;
        const dSeat = Math.hypot(this.playerPos.x - cs.worldX, this.playerPos.z - cs.worldZ);
        if (dSeat <= 1.85) {
          this._pendingCampfireSeat = null;
          this.targetWalkPoint = null;
          this.sitAtHotSpringShelter(cs);
          return;
        }
      } else if (
        this._pendingPublicSunbed &&
        this.activeSpace === 'public' &&
        this.waterState === 'land'
      ) {
        const sb = this._pendingPublicSunbed;
        const dBed = Math.hypot(this.playerPos.x - sb.worldX, this.playerPos.z - sb.worldZ);
        if (dBed <= 2.15) {
          this._pendingPublicSunbed = null;
          this.targetWalkPoint = null;
          this.lieOnPublicSunbed(sb);
          return;
        }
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
        if (remDist > 0.22) {
          desiredDir.set(dx / remDist, 0, dz / remDist);
          // 경쾌한 주행 속도를 끝까지 유지하다가 도착 직전(1.05m 이내)에만 매끄럽게 정지!
          desiredStrength = Math.min(1.0, Math.max(0.36, remDist / 1.05));
        } else if (this.approachingTreasure) {
          // 수평(X/Z) 위치에 먼저 도착했더라도 바닷속 상자·보물 깊이(Y)에 닿을 때까지 취소하지 않고 잠수 유지!
          desiredStrength = 0;
        } else {
          this.targetWalkPoint = null;
          this.approachingTreasure = null;
          if (
            this._pendingCampfireSeat &&
            this.activeSpace === 'public' &&
            this.waterState === 'land'
          ) {
            const cs = this._pendingCampfireSeat;
            this._pendingCampfireSeat = null;
            this.sitAtHotSpringShelter(cs);
            return;
          }
          if (
            this._pendingPublicSunbed &&
            this.activeSpace === 'public' &&
            this.waterState === 'land'
          ) {
            const sb = this._pendingPublicSunbed;
            this._pendingPublicSunbed = null;
            this.lieOnPublicSunbed(sb);
            return;
          }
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
        if (isSwimTogetherActive || this.sanctuarySwimWithFishSession) {
          const pr = Math.hypot(this.playerPos.x, this.playerPos.z);
          const pAng = pr > 0.05 ? Math.atan2(this.playerPos.z, this.playerPos.x) : 0.78;
          this.playerPos.x = Math.cos(pAng) * Math.max(13.2, pr + 0.8);
          this.playerPos.z = Math.sin(pAng) * Math.max(13.2, pr + 0.8);
          groundY = this.world.getGroundHeight(this.playerPos.x, this.playerPos.z);
        } else {
          this._setWaterState('land');
          const sandBar = document.getElementById('sand-play-bar');
          if (sandBar) sandBar.classList.add('hidden');
        }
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
      const verticalSpeed = isSwimTogetherActive ? 6.6 : (this.approachingTreasure ? 7.8 : 4.2);
      this.playerPos.y += (desiredY - this.playerPos.y) * Math.min(1, dt * verticalSpeed);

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
        this._completeSeaStrollStep('treasure');
        this.creaturesMgr.spawnHeartBubbles(pickedNearTreasure.position, 6, true);
      }
      if (Array.isArray(this.world.interactiveProps)) {
        for (let i = 0; i < this.world.interactiveProps.length; i++) {
          const prop = this.world.interactiveProps[i];
          if (!prop || prop.type !== 'chest' || !prop.group || !prop.group.visible || (prop.rewardCooldown || 0) > 0) continue;
          const pPos = prop.group.position;
          const hDist = Math.hypot(pPos.x - this.playerPos.x, pPos.z - this.playerPos.z);
          const vDist = Math.abs(pPos.y - this.playerPos.y);
          if (hDist <= 1.35 && vDist <= 1.55) {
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
    const sanctSwimFishInst = (this.sanctuarySwimWithFishSession && this.activeSpace === 'my_sanctuary')
      ? this._sanctFishInstances.get(this.sanctuarySwimWithFishSession.fishId)
      : null;
    const curSanctFish = (this.activeSpace === 'my_sanctuary' && this.isSanctuaryFishObserveOpen)
      ? ((this.myCustomFishes || [])[this.selectedMyFishIndex] || null)
      : null;
    const obsSanctFishInst = (curSanctFish && curSanctFish.stage !== 'egg' && !curSanctFish.justHatchedOnCradle)
      ? this._sanctFishInstances.get(curSanctFish.id)
      : null;
    const isObservingClamCradleEgg = Boolean(
      this.activeSpace === 'my_sanctuary' &&
      this.isSanctuaryFishObserveOpen &&
      this.world &&
      this.world.sanctuaryClamCradle &&
      ((curSanctFish && (curSanctFish.stage === 'egg' || curSanctFish.justHatchedOnCradle)) || this.selectedMyFishIndex === -1 || (this.myCustomFishes || []).length === 0)
    );
    const jumpingBabyInst = (this.activeSpace === 'my_sanctuary' && this._babySeaJumpAnim && this._babySeaJumpAnim.inst && this._babySeaJumpAnim.inst.root)
      ? this._babySeaJumpAnim.inst
      : null;
    const camTargetLift = this.waterState === 'land' ? 1.05 : 0.80;
    if (jumpingBabyInst) {
      const ba = this._babySeaJumpAnim;
      const uJump = Math.min(1, Math.max(0, ba.elapsed / Math.max(0.2, ba.duration)));
      const lookAhead = 0.65 * (1 - uJump * 0.5);
      const jYaw = typeof ba.jumpYaw === 'number' ? ba.jumpYaw : 0;
      desiredTarget.set(
        jumpingBabyInst.root.position.x + Math.sin(jYaw) * lookAhead,
        Math.max(ba.endPos.y, jumpingBabyInst.root.position.y * 0.85),
        jumpingBabyInst.root.position.z + Math.cos(jYaw) * lookAhead
      );
    } else if (swimPartner) {
      desiredTarget.set(
        this.playerPos.x * 0.72 + swimPartner.root.position.x * 0.28,
        (this.playerPos.y + 0.72) * 0.72 + swimPartner.root.position.y * 0.28,
        this.playerPos.z * 0.72 + swimPartner.root.position.z * 0.28
      );
    } else if (sanctSwimFishInst && sanctSwimFishInst.root) {
      desiredTarget.set(
        this.playerPos.x * 0.58 + sanctSwimFishInst.root.position.x * 0.42,
        (this.playerPos.y + 0.55) * 0.58 + sanctSwimFishInst.root.position.y * 0.42,
        this.playerPos.z * 0.58 + sanctSwimFishInst.root.position.z * 0.42
      );
    } else if (obsSanctFishInst && obsSanctFishInst.root) {
      // 물고기와 교감 중일 때는 내 캐릭터와 눈앞의 3D 물고기 사이 중간 지점을 부드럽게 비춰줌 (회전·이동 자유 유지)
      desiredTarget.set(
        this.playerPos.x * 0.48 + obsSanctFishInst.root.position.x * 0.52,
        (this.playerPos.y + 0.42) * 0.48 + obsSanctFishInst.root.position.y * 0.52,
        this.playerPos.z * 0.48 + obsSanctFishInst.root.position.z * 0.52
      );
    } else if (isObservingClamCradleEgg) {
      // 진주 조개 요람의 알/갓 태어난 아기 물고기 정면 클로즈업 유지 + OrbitControls 자유 시점 회전/줌 100% 허용!
      const cradle = this.world.sanctuaryClamCradle;
      desiredTarget.set(cradle.x, cradle.y + 0.42, cradle.z);
    } else {
      desiredTarget.set(this.playerPos.x, this.playerPos.y + camTargetLift, this.playerPos.z);
    }
    this.controls.target.lerp(desiredTarget, Math.min(1, dt * ((jumpingBabyInst || swimPartner || sanctSwimFishInst || obsSanctFishInst || isObservingClamCradleEgg) ? 7.5 : 8.5)));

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
    const buddyTag = buddy ? ` · ${buddy.name}` : '';

    let nextZoneName = '';
    let nextDepthText = '';
    let nextDotClass = 'zone-dot';

    if (this.isPlayerResting) {
      if (this.restingAtSanctuary) {
        if (this.visitingNeighborSanctuary) {
          const nb = this.visitingNeighborSanctuary;
          nextZoneName = `${nb.ownerName || '이웃'}님의 해변 아지트`;
          nextDepthText = `물고기 ${(nb.fishes || []).length}마리`;
        } else {
          nextZoneName = '내 해변 아지트';
          nextDepthText = '모래톱 휴식';
        }
      } else {
        const hs = this.world.hotSpring;
        nextZoneName = hs && hs.rainbowActive ? '별빛 해변 모닥불 라운지' : '해변 모닥불 라운지';
        nextDepthText = `모닥불 통나무 휴식${buddyTag}`;
      }
      nextDotClass = 'zone-dot hotspring';
    } else if (this.activeSpace === 'my_sanctuary') {
      if (this.visitingNeighborSanctuary) {
        const nb = this.visitingNeighborSanctuary;
        nextZoneName = `${nb.ownerName || '이웃'}님의 해변 아지트`;
        nextDepthText = `물고기 ${(nb.fishes || []).length}마리`;
        nextDotClass = this.waterState === 'land' ? 'zone-dot' : 'zone-dot shallow';
      } else {
        nextZoneName = '내 해변 아지트';
        if (this.isSanctuaryDecorating) {
          nextDepthText = this.isLoggedInAccount() ? '나만의 해변 꾸미기 중 (자동 저장)' : '나만의 해변 꾸미기 중';
          nextDotClass = 'zone-dot';
        } else if (this.waterState === 'surface') {
          nextDepthText = '아지트 앞바다 수면 수영';
          nextDotClass = 'zone-dot surface';
        } else if (this.waterState === 'underwater') {
          const depthM = Math.max(0.6, Math.abs(this.playerPos.y) * 1.4).toFixed(1);
          nextDepthText = `아지트 앞바다 · 수심 ${depthM}미터`;
          nextDotClass = 'zone-dot shallow';
        } else {
          nextDepthText = '나만의 모래톱 산책';
          nextDotClass = 'zone-dot';
        }
      }
    } else if (this.activeSpace !== 'public') {
      const spot = (this.world && this.world.secretSpots || []).find(s => s.id === this.activeSpace);
      nextZoneName = spot ? `${spot.title}` : '독립 신비 공간';
      const depthM = Math.max(2.0, Math.abs(this.playerPos.y)).toFixed(0);
      nextDepthText = `수심 약 ${depthM}미터 · 신비 공간 감상`;
      nextDotClass = this.activeSpace === 'sea_of_light' ? 'zone-dot deep' : 'zone-dot shallow';
    } else if (this.waterState === 'land') {
      if (this._onFloatingIceberg) {
        nextZoneName = '펭귄 빙하섬';
        nextDepthText = `만년설 유빙 산책${buddyTag}`;
        nextDotClass = 'zone-dot surface';
      } else if (this.world.hotSpring && Math.hypot(this.playerPos.x - this.world.hotSpring.x, this.playerPos.z - this.world.hotSpring.z) < 4.8) {
        nextZoneName = '해변 모닥불 라운지';
        nextDepthText = `모닥불 통나무 쉼터${buddyTag}`;
        nextDotClass = 'zone-dot hotspring';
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
      if (this.world.underwaterBubbleSpring && Math.hypot(this.playerPos.x - this.world.underwaterBubbleSpring.x, this.playerPos.z - this.world.underwaterBubbleSpring.z) < 7.5) {
        nextZoneName = '자연 해저 버블 샘';
        nextDotClass = 'zone-dot shallow';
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
          npc.char.update(animStepDt, { isMoving: false, isUnderwater: false, isResting: true, speedRatio: 0 });
        }
        npc.chatCooldown -= dt;
        if (npc.chatCooldown <= 0) {
          npc.chatCooldown = 75 + Math.random() * 45;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 3.2);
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
          npc.chatCooldown = 70 + Math.random() * 45;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 3.2);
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
          npc.chatCooldown = 70 + Math.random() * 45;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 3.2);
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
          npc.chatCooldown = 75 + Math.random() * 45;
          if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
            const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
            this.showSpeechBubble(npc.label, msg, 3.2);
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
        npc.chatCooldown = 75 + Math.random() * 45;
        if (distSq < 25 * 25 && Array.isArray(cfg.greetings) && cfg.greetings.length > 0) {
          const msg = cfg.greetings[Math.floor(Math.random() * cfg.greetings.length)];
          this.showSpeechBubble(npc.label, msg, 3.2);
        }
      }
    }
  }

  _isViewUnderwater() {
    if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') return true;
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
    window.addEventListener('input', wake, { passive: true });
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
    if (this.idleRestSec >= 15.0 && !this.isIdleBreathing) {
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
      if (this.isWardrobeOpen || this.isFishCustomizingOpen) {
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
      const activeDecorList = this.world
        ? (this.activeSpace === 'public' ? (this.world.placedMainBeachDecors || []) : (this.world.placedSanctuaryDecors || []))
        : [];
      if (
        (this.activeSpace === 'my_sanctuary' || (this.activeSpace === 'public' && this._canEditMainPublicBeach())) &&
        sel &&
        sel.mesh &&
        activeDecorList.includes(sel) &&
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

    this._updateMyCustomFishLabels(proj, viewW, viewH);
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
    this._updateMyCustomFishSystem(dt, elapsed);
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
      isUnderwater: Boolean(viewUnderwater || this.waterState === 'underwater'),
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
    this._proxChatUiAcc = (this._proxChatUiAcc || 0) + dt;
    if (this._proxChatUiAcc >= 0.25) {
      this._proxChatUiAcc = 0;
      this._syncProximityChatUI();
    }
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
        if (data.yourName && this.player && this.player.config && data.yourName !== this.player.config.name && !this.isWardrobeOpen) {
          this._setCharacterLabelName(this.playerLabel, data.yourName);
          if (!this.isLoggedInAccount()) {
            this.player.config.name = data.yourName;
            const nickInput = document.getElementById('nickname-input');
            if (nickInput) nickInput.value = data.yourName;
          }
          this._refreshAccountUI();
        }
        this._clearAllRemotePeers();
        if (mulseomFeatureOn('positionSync') && Array.isArray(data.peers)) {
          data.peers.forEach(p => this._spawnOrUpdateRemotePeer(p));
        }
        if (Array.isArray(data.shells)) {
          this._restorePublicBeachShellsCache();
          const serverShellIds = new Set(data.shells.map(sh => sh && sh.id).filter(Boolean));
          const nowMs = Date.now();
          const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
          const hiddenSet = this._getHiddenShellIds();
          if (this.world && Array.isArray(this.world.droppedShells)) {
            const stale = [];
            this.world.droppedShells.forEach(s => {
              if (!s || !s.id || hiddenSet.has(String(s.id))) {
                stale.push(s);
                return;
              }
              const exp = Number(s.expiresAt) || ((Number(s.createdAt) || nowMs) + ttlMs);
              if (nowMs >= exp) {
                stale.push(s);
                return;
              }
              if (!serverShellIds.has(s.id)) {
                stale.push(s);
              }
            });
            stale.forEach(s => this.world.pickupShellItem(s));
          }
          data.shells.forEach(sh => this._spawnRemoteBeachShell(sh, false));
          this._savePublicBeachShellsCache();
        }
        if (typeof this._renderLivePresenceCounts === 'function') {
          this._renderLivePresenceCounts();
        }
        this._syncFriendsBadgesUI();
      },
      onNameAssigned: assignedName => {
        if (!assignedName || !this.player || !this.player.config || this.isWardrobeOpen) return;
        if (assignedName !== this.player.config.name) {
          this._setCharacterLabelName(this.playerLabel, assignedName);
          if (!this.isLoggedInAccount()) {
            this.player.config.name = assignedName;
            const nickInput = document.getElementById('nickname-input');
            if (nickInput) nickInput.value = assignedName;
          }
          this._refreshAccountUI();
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
        if (msg.ownerId !== undefined) peer.ownerId = String(msg.ownerId || '');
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
        const myNetSpace = this._getMyNetSpaceId();
        const showPeer = Boolean(myNetSpace !== 'my_sanctuary' && peer.spaceId && peer.spaceId === myNetSpace);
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
      onSanctuaryCheer: msg => {
        this._handleIncomingSanctuaryCheer(msg);
      },
      onSanctuaryCheerDelete: msg => {
        this._handleIncomingSanctuaryCheerDelete(msg);
      },
      onSanctuaryFishLive: msg => {
        this._handleIncomingSanctuaryFishLive(msg);
      },
      onSanctuaryDecor: msg => {
        this._handleIncomingSanctuaryDecor(msg);
      },
      onMainBeachLayout: msg => {
        this._handleIncomingMainBeachLayout(msg);
      },
      onNotice: msg => {
        if (msg && msg.shellRejectedId && this.world) {
          const target = (this.world.droppedShells || []).find(s => s && s.id === msg.shellRejectedId);
          if (target) this.world.pickupShellItem(target);
        }
        if (msg && msg.msg) {
          this.showToast('', msg.msg, '');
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
        this._savePublicBeachShellsCache();
      },
      onShellHide: shellId => {
        if (!this.world || !shellId) return;
        const target = (this.world.droppedShells || []).find(s => s && s.id === shellId);
        if (!target) return;
        if (this.currentReadingShell === target) {
          this.closeShellReadModal();
        }
        this.world.pickupShellItem(target);
        this._savePublicBeachShellsCache();
      },
      onShellLike: msg => {
        if (!this.world || !msg || !msg.id) return;
        const target = (this.world.droppedShells || []).find(s => s && s.id === msg.id);
        const likes = Math.max(0, Math.floor(Number(msg.likes) || 0));
        if (msg.byId && this.online && msg.byId === this.online.myId && typeof msg.liked === 'boolean') {
          const likedSet = this._ensureLikedShellIds();
          if (msg.liked) likedSet.add(String(msg.id));
          else likedSet.delete(String(msg.id));
          this._saveLikedShellIds();
        }
        if (target) {
          target.likes = likes;
          if (msg.liked !== false && target.mesh && this.creaturesMgr && this.activeSpace === 'public') {
            this.creaturesMgr.spawnHeartBubbles(target.mesh.position, 6, true);
          }
        }
        if (this.currentReadingShell && this.currentReadingShell.id === msg.id) {
          this.currentReadingShell.likes = likes;
          const likeCountEl = document.getElementById('shell-like-count');
          if (likeCountEl) likeCountEl.textContent = String(likes);
          if (msg.byId && this.online && msg.byId === this.online.myId && typeof msg.liked === 'boolean') {
            const likeBtn = document.getElementById('shell-like-btn');
            if (likeBtn) likeBtn.classList.toggle('liked', msg.liked);
          }
        }
      }
    });

    const myBuddyId = (this.creaturesMgr && this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId) || '';
    if (this.player && this.player.config) {
      this.player.config.buddySpeciesId = myBuddyId;
    }
    const auth = this._cloudAuth();
    const memberToken = (auth && auth.token) ? String(auth.token) : '';
    this._restorePublicBeachShellsCache();
    this.online.connect({
      active: !this.isFirstStart,
      name: this.player ? this.player.config.name : '윤슬다이버',
      cfg: this.player ? this.player.config : { buddySpeciesId: myBuddyId },
      space: this._getMyNetSpaceId(),
      pose: this._buildMyNetPose(),
      memberToken
    });
  }

  _spawnRemoteBeachShell(sh, playFx = false) {
    if (!this.world || !sh || !sh.id) return;
    if (!sh.message || !String(sh.message).trim()) return;
    if (sh.hidden) return;
    if (this._getHiddenShellIds().has(String(sh.id))) return;
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || 86400000;
    const nowMs = Date.now();
    const createdAt = Number(sh.createdAt) || nowMs;
    const expiresAt = Number(sh.expiresAt) || (createdAt + ttlMs);
    if (nowMs >= expiresAt) return;

    const likedSet = this._ensureLikedShellIds();
    if (typeof sh.likedByMe === 'boolean') {
      if (sh.likedByMe) likedSet.add(String(sh.id));
      else likedSet.delete(String(sh.id));
      this._saveLikedShellIds();
    }

    const existingShell = (this.world.droppedShells || []).find(s => s && s.id === sh.id);
    if (existingShell) {
      existingShell.likes = Math.max(0, Math.floor(Number(sh.likes) || 0));
      return;
    }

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
        likes: Math.max(0, Math.floor(Number(sh.likes) || 0)),
        isRead: Boolean(sh.isRead),
        createdAt,
        expiresAt,
        isRemote: true,
        isNatural: true
      }
    );
    if (item) {
      this._savePublicBeachShellsCache();
    }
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
    let swimPartner = activeSwimCreature && activeSwimCreature.spec && activeSwimCreature.root
      ? String(activeSwimCreature.spec.id || '')
      : '';
    let fPos = swimPartner && activeSwimCreature.root ? activeSwimCreature.root.position : null;
    let fRotY = swimPartner && activeSwimCreature.root ? (activeSwimCreature.root.rotation.y || 0) : 0;

    if (
      this.activeSpace === 'public' &&
      this._publicOutingFishInstance &&
      this._publicOutingFishInstance.root &&
      this._publicOutingFishInstance.fishRef &&
      this._publicOutingFishInstance.fishRef.habitat === 'public' &&
      (!swimPartner || (activeSwimCreature && activeSwimCreature.isMyPublicCustomFish))
    ) {
      swimPartner = 'custom';
      swimMode = this._publicOutingFishInstance.fishRef.publicMode === 'free' ? 1 : 2;
      fPos = this._publicOutingFishInstance.root.position;
      fRotY = this._publicOutingFishInstance.root.rotation.y || 0;
    }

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
    const curSpace = this._getMyNetSpaceId();
    this.online.flushPoseNow(curSpace, this._buildMyNetPose());
  }

  // 쓰다듬기·선물 같은 순간 행동을 같은 공간의 다른 다이버에게 실시간 공유
  _broadcastCreatureAction(kind, creature) {
    if (!this.online || typeof this.online.sendAction !== 'function') return;
    const curSpace = this._getMyNetSpaceId();
    const speciesId = creature && creature.spec ? String(creature.spec.id || '') : '';
    if (!speciesId) return;
    this.online.sendAction(kind, speciesId, curSpace);
  }

  _handleRemotePeerAction(msg) {
    if (!msg || !msg.id) return;
    const peer = this.remotePeers.get(msg.id);
    if (!peer || !peer.char || !peer.char.group) return;
    const kind = msg.a === 'gift' ? 'gift' : 'pet';

    if (typeof msg.f === 'string' && msg.f.startsWith('custom_')) {
      const targetOwnerId = msg.f.slice(7);
      if (typeof peer.char.triggerHappy === 'function') peer.char.triggerHappy(1.6);
      if (this.online && this.online.myId && targetOwnerId === this.online.myId) {
        const outingFish = this._getPublicOutingCustomFish();
        if (outingFish) {
          outingFish.likes = Math.max(0, Math.floor(Number(outingFish.likes) || 0)) + 1;
          this._incrementPersistentFishLikes(this._getCurrentOwnerId(), outingFish.id, outingFish.likes, this._getCurrentOwnerName());
          this._saveUserProfile(true);
          this._syncMyOnlineProfile();
          if (this.observingCreature && this.observingCreature.isMyPublicCustomFish) {
            this._syncObservePanelUI();
          }
          if (this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen) {
            this._renderMyFishModal();
          }
        }
        if (this._publicOutingFishInstance && this._publicOutingFishInstance.root) {
          this._publicOutingFishInstance.barrelRollTimer = 0.95;
          this._publicOutingFishInstance.pettingAnimTimer = 2.2;
          this._publicOutingFishInstance.happySpinTimer = 1.15;
          this._publicOutingFishInstance.excitedTimer = 1.8;
          if (this.creaturesMgr) {
            this.creaturesMgr.spawnHeartBubbles(this._publicOutingFishInstance.root.position, 10, true);
            this.creaturesMgr.spawnBubbleRing(this._publicOutingFishInstance.root.position, false);
          }
          if (this.sound && typeof this.sound.playFishTouch === 'function') {
            this.sound.playFishTouch(this._publicOutingFishInstance.root.position);
          }
        }
        const peerName = (peer.cfg && peer.cfg.name) || '윤슬다이버';
        const fishName = (outingFish && outingFish.name) || (this._publicOutingFishInstance && this._publicOutingFishInstance.fishRef && this._publicOutingFishInstance.fishRef.name) || '내 물고기';
        const curLikes = outingFish ? outingFish.likes : 1;
        this.showToast('', `${peerName}님이 '${fishName}'을 예뻐했어요 (♥ ${curLikes})`, '');
        return;
      }
      if (this.activeSpace === 'my_sanctuary') return;
      const targetPeer = this.remotePeers.get(targetOwnerId);
      if (targetPeer && targetPeer.customFishObj && targetPeer.customFishObj.root) {
        if (targetPeer.customFishObj.fishData) {
          targetPeer.customFishObj.fishData.likes = Math.max(0, Math.floor(Number(targetPeer.customFishObj.fishData.likes) || 0)) + 1;
          this._incrementPersistentFishLikes('', targetPeer.customFishObj.fishData.id || '', targetPeer.customFishObj.fishData.likes, targetPeer.customFishObj.ownerName || '');
        }
        targetPeer.customFishObj.barrelRollTimer = 0.95;
        targetPeer.customFishObj.happySpinTimer = 1.15;
        targetPeer.customFishObj.excitedTimer = 1.8;
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnHeartBubbles(targetPeer.customFishObj.root.position, 9, true);
          this.creaturesMgr.spawnBubbleRing(targetPeer.customFishObj.root.position, false);
        }
        if (this.observingCreature && this.observingCreature.instanceRef === targetPeer.customFishObj) {
          this._syncObservePanelUI();
        }
      }
      return;
    }

    const myNetSpace = this._getMyNetSpaceId();
    if (myNetSpace === 'my_sanctuary' || peer.spaceId !== myNetSpace) return;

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
    if (sid === 'custom' || sid.startsWith('custom_')) {
      if (peer.interactFish && peer.interactFish.obj) {
        this.creaturesMgr.disposeRemotePeerBuddy(peer.interactFish.obj);
      }
      peer.interactFish = null;
      this._syncRemotePeerLabelText(peer);
      return;
    }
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
    if (swId && swId !== 'custom') {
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
    if (buddySpec) {
      this._setCharacterLabelName(peer.label, `${baseName} ${buddySpec.icon}`);
      return;
    }
    if (peer.cfg && peer.cfg.customFish && peer.cfg.customFish.name) {
      this._setCharacterLabelName(peer.label, baseName);
      return;
    }
    this._setCharacterLabelName(peer.label, baseName);
  }

  _syncMyOnlineProfile() {
    if (!this.online || !this.player) return;
    const myBuddyId = (this.creaturesMgr && this.creaturesMgr.buddyCreature && this.creaturesMgr.buddyCreature.speciesId) || '';
    this.player.config.buddySpeciesId = myBuddyId;
    const isMember = this.isLoggedInAccount();
    const outingFish = isMember ? this._getPublicOutingCustomFish() : null;
    this.player.config.customFish = outingFish ? this._serializeCustomFishForNet(outingFish) : null;
    if (isMember) {
      this._syncMySanctuaryToNeighborRegistry();
    }
    const auth = this._cloudAuth();
    const memberToken = (auth && auth.token) ? String(auth.token) : '';
    this.online.updateProfile({
      active: !this.isFirstStart,
      name: this.player.config.name,
      cfg: this.player.config,
      space: this._getMyNetSpaceId(),
      pose: this._buildMyNetPose(),
      memberToken
    });
  }

  _ensurePublicFishDeepWaterPos(tx, tz, minR = 25.5) {
    let x = Number.isFinite(tx) ? tx : 0;
    let z = Number.isFinite(tz) ? tz : minR;
    let r = Math.hypot(x, z);
    const ang = r > 0.001 ? Math.atan2(z, x) : Math.PI * 0.5;
    if (r < minR) {
      r = minR;
      x = Math.cos(ang) * r;
      z = Math.sin(ang) * r;
    }
    let gY = -2.6;
    if (this.world && typeof this.world.getGroundHeight === 'function') {
      gY = this.world.getGroundHeight(x, z);
      if (gY > -1.25) {
        r = Math.max(r, 26.8);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        gY = this.world.getGroundHeight(x, z);
      }
      if (gY > -1.15) {
        r = Math.max(r, 28.2);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        gY = this.world.getGroundHeight(x, z);
      }
    }
    return { x, z, gY };
  }

  _ensureSanctuaryFishDeepWaterPos(tx, tz, minR = 12.6, maxR = 16.8) {
    let x = Number.isFinite(tx) ? tx : 9.2;
    let z = Number.isFinite(tz) ? tz : 9.2;
    let r = Math.hypot(x, z);
    const cradle = this.world && this.world.sanctuaryClamCradle;
    const defaultAng = cradle ? Math.atan2(cradle.z, cradle.x) : 0.785;
    const ang = r > 0.001 ? Math.atan2(z, x) : defaultAng;
    if (r < minR) {
      r = minR;
      x = Math.cos(ang) * r;
      z = Math.sin(ang) * r;
    } else if (r > maxR) {
      r = maxR;
      x = Math.cos(ang) * r;
      z = Math.sin(ang) * r;
    }
    let gY = -2.4;
    if (this.world && typeof this.world._getRealmGroundHeight === 'function') {
      gY = this.world._getRealmGroundHeight('my_sanctuary', x, z);
      if (gY > -1.85) {
        r = Math.max(r, 13.6);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        gY = this.world._getRealmGroundHeight('my_sanctuary', x, z);
      }
      if (gY > -1.75) {
        r = Math.max(r, 14.4);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        gY = this.world._getRealmGroundHeight('my_sanctuary', x, z);
      }
    }
    return { x, z, gY };
  }

  _clampFishSafeWaterY(desiredY, gY, minClearance = 0.85, maxSurfaceY = -0.55) {
    const safeFloor = (Number.isFinite(gY) ? gY : -2.6) + minClearance;
    const rawY = Number.isFinite(desiredY) ? desiredY : -1.35;
    return Math.max(safeFloor, Math.min(maxSurfaceY, rawY));
  }

  _disposeRemotePeerCustomFish(peer) {
    if (!peer || !peer.customFishObj) return;
    const cf = peer.customFishObj;
    if (this.observingCreature && this.observingCreature.instanceRef === cf) {
      this.stopObserveCreature();
    }
    if (this.swimTogetherSession && this.swimTogetherSession.creature && this.swimTogetherSession.creature.instanceRef === cf) {
      this.stopSwimTogether();
    }
    if (cf.labelEl && cf.labelEl.parentNode) {
      cf.labelEl.parentNode.removeChild(cf.labelEl);
    }
    if (cf.root) {
      if (this.world && typeof this.world.disposeCustomFishMesh === 'function') {
        this.world.disposeCustomFishMesh(cf.root);
      }
      this.scene.remove(cf.root);
    }
    peer.customFishObj = null;
  }

  _syncRemotePeerCustomFish(peer) {
    if (!peer) return;
    const cfData = peer.cfg && peer.cfg.customFish ? peer.cfg.customFish : null;
    const ownerName = (peer.cfg && peer.cfg.name) || '윤슬다이버';
    if (!cfData || !this.world || typeof this.world.buildCustomFishMesh !== 'function') {
      if (peer.customFishObj && peer.customFishObj.fishData && peer.customFishObj.fishData.id) {
        this._removeMyFishFromPublicOceanRegistry(peer.customFishObj.fishData.id);
      }
      this._disposeRemotePeerCustomFish(peer);
      if (typeof this._syncPersistentPublicCustomFishes === 'function') {
        this._syncPersistentPublicCustomFishes();
      }
      return;
    }
    const sig = [
      cfData.species,
      cfData.name,
      cfData.bodyColor,
      cfData.finColor,
      cfData.eyeStyle,
      cfData.pattern,
      cfData.finShape,
      cfData.accessory,
      cfData.aura
    ].join('|');

    // 접속 중인 다른 다이버가 메인 해변에 보낸 물고기도 공유 레지스트리에 동기화 (로그아웃/접속종료 후에도 메인 해변에 남도록!)
    try {
      const list = this._loadPublicOceanFishesRegistry();
      const fid = String(cfData.id || `remote_${peer.id}`);
      const existing = list.find(it => it.id === fid || (ownerName && it.ownerName === ownerName));
      const mergedLikes = Math.max(
        Math.max(0, Math.floor(Number(cfData.likes) || 0)),
        existing ? Math.max(0, Math.floor(Number(existing.likes) || 0)) : 0
      );
      cfData.likes = mergedLikes;
      const nextEntry = {
        id: fid,
        ownerId: existing && existing.ownerId ? existing.ownerId : '',
        ownerName: String(ownerName).slice(0, 12),
        name: String(cfData.name || '바다친구').slice(0, 6),
        species: cfData.species === 'seadragon' ? 'turtle' : (cfData.species === 'sunfish' ? 'seal' : String(cfData.species || 'shark')),
        bodyColor: String(cfData.bodyColor || '#38bdf8'),
        finColor: String(cfData.finColor || '#38bdf8'),
        eyeStyle: String(cfData.eyeStyle || 'sparkle'),
        pattern: String(cfData.pattern || 'none'),
        finShape: String(cfData.finShape || 'basic'),
        accessory: String(cfData.accessory || 'none'),
        aura: String(cfData.aura || 'none'),
        likes: mergedLikes,
        publicMode: cfData.mode === 'free' ? 'free' : 'buddy',
        updatedAt: Date.now()
      };
      const filtered = list.filter(it => it.id !== fid && (!ownerName || it.ownerName !== ownerName));
      filtered.unshift(nextEntry);
      this._savePublicOceanFishesRegistry(filtered);
    } catch (e) {}

    // 주인이 개인 해변(my_sanctuary)에 들어가 있더라도 메인 해변(public)에 보낸 물고기는 메인 해변에서 계속 보이도록 유지!
    const showPeerFish = this.activeSpace === 'public';

    if (peer.customFishObj && peer.customFishObj.sig === sig && peer.customFishObj.root) {
      peer.customFishObj.fishData = cfData;
      peer.customFishObj.ownerName = ownerName;
      peer.customFishObj.root.visible = showPeerFish;
      if (peer.customFishObj.labelEl) {
        peer.customFishObj.labelEl.classList.add('hidden');
      }
      if (peer.customFishObj.creatureAdapter) {
        peer.customFishObj.creatureAdapter.ownerName = ownerName;
        peer.customFishObj.creatureAdapter.fishData = cfData;
      }
      if (typeof this._syncPersistentPublicCustomFishes === 'function') {
        this._syncPersistentPublicCustomFishes();
      }
      return;
    }

    this._disposeRemotePeerCustomFish(peer);
    const mesh = this.world.buildCustomFishMesh({
      id: cfData.id || `remote_${peer.id}`,
      species: cfData.species || 'shark',
      name: cfData.name || '커스텀 물고기',
      stage: 'adult',
      growth: 100,
      bodyColor: cfData.bodyColor || '#38bdf8',
      finColor: cfData.finColor || '#38bdf8',
      eyeStyle: cfData.eyeStyle || 'sparkle',
      pattern: cfData.pattern || 'none',
      finShape: cfData.finShape || 'basic',
      accessory: cfData.accessory || 'none',
      aura: cfData.aura || 'none'
    });
    if (!mesh || !mesh.isObject3D) return;

    const peerPos = (peer.char && peer.char.group) ? peer.char.group.position : peer.targetPos;
    const rawSpawnX = (peerPos ? peerPos.x : 0) + 1.4;
    const rawSpawnZ = (peerPos ? peerPos.z : 26.5) + 1.2;
    const safeSpawn = this._ensurePublicFishDeepWaterPos(rawSpawnX, rawSpawnZ, 26.5);
    const spawnY = this._clampFishSafeWaterY(peerPos ? peerPos.y : -1.35, safeSpawn.gY, 0.90, -0.65);
    mesh.position.set(safeSpawn.x, spawnY, safeSpawn.z);
    mesh.visible = showPeerFish;
    this.scene.add(mesh);

    const spMeta = this._getMyFishSpeciesById(cfData.species);
    const customFishObj = {
      root: mesh,
      sig,
      fishData: cfData,
      ownerPeer: peer,
      ownerName,
      labelEl: null,
      swimPhase: Math.random() * Math.PI * 2,
      affectionLoopTimer: 12.0 + Math.random() * 8.0,
      affectionLoopPhase: 0,
      happySpinTimer: 0,
      barrelRollTimer: 0,
      excitedTimer: 0
    };
    const creatureAdapter = {
      isRemoteCustomFish: true,
      ownerPeer: peer,
      ownerName,
      fishData: cfData,
      instanceRef: customFishObj,
      root: mesh,
      speciesId: `remote_custom_${peer.id}`,
      spec: {
        id: `remote_custom_${peer.id}`,
        name: cfData.name,
        icon: spMeta.icon,
        shape: 'fish',
        sizeScale: 1.0
      },
      bodyRadius: 0.45,
      bodyHalfLen: 0.48,
      effectiveScale: 1.0,
      velocity: new window.THREE.Vector3()
    };
    customFishObj.creatureAdapter = creatureAdapter;
    mesh.userData.customFishId = `remote_custom_${peer.id}`;
    mesh.userData.remoteCustomFishAdapter = creatureAdapter;
    peer.customFishObj = customFishObj;
    if (typeof this._syncPersistentPublicCustomFishes === 'function') {
      this._syncPersistentPublicCustomFishes();
    }
  }

  _syncRemotePeerBuddy(peer) {
    if (!peer) return;
    if (peer.isMember && peer.cfg && peer.cfg.sanctuarySnapshot) {
      this._mergeRemotePeerSanctuarySnapshot(peer);
    }
    this._syncRemotePeerCustomFish(peer);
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
        const myNetSpace = this._getMyNetSpaceId();
        const showPeer = Boolean(myNetSpace !== 'my_sanctuary' && peer.spaceId === myNetSpace);
        peer.buddyObj.root.visible = showPeer;
      }
    }
  }

  _tickOnlinePose(dt) {
    if (!this.online || !mulseomFeatureOn('positionSync')) return;
    const curSpace = this._getMyNetSpaceId();
    let sameSpacePeerCount = 0;
    if (this.remotePeers) {
      this.remotePeers.forEach(peer => {
        if (peer && peer.spaceId === curSpace) sameSpacePeerCount += 1;
      });
    }
    this.online.tickPose(dt, curSpace, this._buildMyNetPose(), sameSpacePeerCount);
  }

  _getActiveSpaceRemotePeers() {
    const list = [];
    const myNetSpace = this._getMyNetSpaceId();
    if (!this.remotePeers || myNetSpace === 'my_sanctuary') return list;
    this.remotePeers.forEach(peer => {
      if (peer && peer.spaceId === myNetSpace && peer.char && peer.char.group && peer.char.group.visible) {
        list.push(peer);
      }
    });
    return list;
  }

  _spawnOrUpdateRemotePeer(peerData) {
    if (!peerData || !peerData.id) return;
    const THREE = window.THREE;
    const existing = this.remotePeers.get(peerData.id);
    const myNetSpace = this._getMyNetSpaceId();
    if (existing) {
      const nextName = peerData.name || existing.cfg.name;
      existing.spaceId = peerData.space || existing.spaceId || 'public';
      if (peerData.m !== undefined) existing.isMember = Boolean(peerData.m);
      if (peerData.ownerId !== undefined) existing.ownerId = String(peerData.ownerId || '');
      existing.cfg = Object.assign({}, existing.cfg, peerData.cfg || {}, { name: nextName });
      if (existing.char && typeof existing.char.applyConfig === 'function') {
        existing.char.applyConfig(existing.cfg);
      }
      this._syncRemotePeerBuddy(existing);
      if (peerData.pose) this._applyRemotePeerPose(existing, peerData.pose, true);
      const showPeer = Boolean(myNetSpace !== 'my_sanctuary' && existing.spaceId === myNetSpace);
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
    const showPeer = Boolean(myNetSpace !== 'my_sanctuary' && spaceId === myNetSpace);
    char.group.visible = showPeer;
    this.scene.add(char.group);

    const label = this._createCharacterLabel(cfg.name, false, char.group, char, 'remote');
    label.hiddenSpace = !showPeer;

    const hit = new THREE.Mesh(this._sharedAvatarHitGeo, this._sharedAvatarHitMat);
    hit.position.y = 0.9;
    char.group.add(hit);

    const peerObj = {
      id: peerData.id,
      ownerId: String(peerData.ownerId || ''),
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
    this._disposeRemotePeerCustomFish(peer);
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
    if (typeof this._syncPersistentPublicCustomFishes === 'function') {
      this._syncPersistentPublicCustomFishes();
    }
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
    if (this.isDiverMuted(peer)) return;
    const myNetSpace = this._getMyNetSpaceId();
    if (peer.spaceId !== myNetSpace) return;

    if (msg.text) {
      if (!this.playerPos || !peer.char.group) return;
      const pPos = peer.char.group.position;
      const dist = Math.hypot(
        pPos.x - this.playerPos.x,
        pPos.y - this.playerPos.y,
        pPos.z - this.playerPos.z
      );
      if (dist > PROXIMITY_CHAT_RECEIVE_RADIUS) return;
    }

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
      if (this.recentPeerChatLog) {
        this.recentPeerChatLog.set(msg.id, {
          text: String(msg.text),
          name: (peer.cfg && peer.cfg.name) || msg.name || '',
          ts: Date.now()
        });
      }
      this.showSpeechBubble(peer.label, msg.text, 6.0);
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
    const myNetSpace = this._getMyNetSpaceId();
    const refX = this.playerPos ? this.playerPos.x : 0;
    const refZ = this.playerPos ? this.playerPos.z : 0;

    this.remotePeers.forEach(peer => {
      if (!peer.char || !peer.char.group) return;
      const hideRemoteForStudio = Boolean((this.isFishCustomizingOpen && this.activeSpace === 'my_sanctuary') || this.isObservingClamCradleEgg);
      const showPeer = Boolean(!hideRemoteForStudio && myNetSpace !== 'my_sanctuary' && peer.spaceId === myNetSpace);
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
        if (this.activeSpace !== 'public') {
          if (peer.customFishObj && peer.customFishObj.root) {
            peer.customFishObj.root.visible = false;
            if (peer.customFishObj.labelEl) peer.customFishObj.labelEl.classList.add('hidden');
          }
          return;
        }
      } else {
        if (!peer.char.group.visible) peer.char.group.visible = true;
        if (peer.label) peer.label.hiddenSpace = false;
      }

      const grp = peer.char.group;
      const pos = grp.position;
      const st = peer.animState || {};
      peer.timeSincePose = (peer.timeSincePose || 0) + dt;
      if (peer.timeSincePose > 1.6) {
        st.mv = 0;
        st.sp = 0;
      } else if (st.mv && peer.timeSincePose < 0.72) {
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

      if (peer.customFishObj && peer.customFishObj.root) {
        const cf = peer.customFishObj;
        const vis = this.activeSpace === 'public' && distSq < 360 * 360;
        cf.root.visible = vis;
        const nowSec = performance.now() * 0.001;
        const isLocalSwimWithCf = Boolean(
          this.swimTogetherSession &&
          this.swimTogetherSession.creature &&
          this.swimTogetherSession.creature.instanceRef === cf
        );
        const isLocalObservingCf = Boolean(
          this.observingCreature &&
          this.observingCreature.instanceRef === cf
        );

        if (isLocalSwimWithCf) {
          cf._swimHeartAcc = (cf._swimHeartAcc || 0) + dt;
          if (cf._swimHeartAcc >= 0.72 && this.creaturesMgr) {
            cf._swimHeartAcc = 0;
            this.creaturesMgr.spawnHeartBubbles(cf.root.position, 3, true);
          }
          const sess = this.swimTogetherSession;
          const turnDir = (sess && sess.turnDir) || 1;
          const curR = (sess && sess.orbitR)
            ? sess.orbitR
            : Math.max(28.2, Math.min(42.0, Math.hypot(cf.root.position.x, cf.root.position.z)));
          const curAng = (sess && typeof sess.swimAng === 'number')
            ? sess.swimAng
            : Math.atan2(cf.root.position.z, cf.root.position.x);
          const nextAng = curAng + turnDir * dt * 0.14;
          if (sess) {
            sess.swimAng = nextAng;
            sess.orbitR = curR;
          }
          const safeSwim = this._ensurePublicFishDeepWaterPos(Math.cos(nextAng) * curR, Math.sin(nextAng) * curR, 28.2);
          const tx = safeSwim.x;
          const tz = safeSwim.z;
          const ty = this._clampFishSafeWaterY(
            (this.playerPos ? this.playerPos.y : -1.2) + Math.sin(nowSec * 2.2) * 0.08,
            safeSwim.gY,
            0.85,
            -0.58
          );
          cf.root.position.set(tx, ty, tz);
          cf.root.rotation.y = Math.atan2(-Math.sin(nextAng) * turnDir, Math.cos(nextAng) * turnDir);
        } else {
          const hasExactCfPos = st.sw === 'custom' && Number.isFinite(st.fx) && Number.isFinite(st.fy) && Number.isFinite(st.fz) && (st.fx !== 0 || st.fz !== 0);
          let tx = 0;
          let ty = -1.25;
          let tz = 26.5;
          let tr = grp.rotation.y;
          if (isLocalObservingCf && this.playerPos) {
            tx = cf.root.position.x;
            ty = cf.root.position.y + Math.sin(nowSec * 2.4 + cf.swimPhase) * 0.004;
            tz = cf.root.position.z;
            tr = Math.atan2(this.playerPos.x - cf.root.position.x, this.playerPos.z - cf.root.position.z);
          } else if (hasExactCfPos) {
            tx = pos.x + (st.fx - peer.targetPos.x);
            ty = st.fy;
            tz = pos.z + (st.fz - peer.targetPos.z);
            tr = Number.isFinite(st.fr) ? st.fr : grp.rotation.y;
          } else if ((cf.fishData && (cf.fishData.mode === 'free' || cf.fishData.publicMode === 'free')) || peer.spaceId !== 'public') {
            const ang = nowSec * 0.34 + cf.swimPhase;
            const r = 28.5 + Math.sin(nowSec * 0.45 + cf.swimPhase) * 5.0;
            tx = Math.cos(ang) * r;
            tz = 18.5 + Math.sin(ang) * (r * 0.58);
            ty = -1.45 + Math.sin(nowSec * 1.6 + cf.swimPhase) * 0.22;
            tr = Math.atan2(-Math.sin(ang) * r, Math.cos(ang) * (r * 0.58));
          } else {
            cf.affectionLoopTimer = (typeof cf.affectionLoopTimer === 'number' ? cf.affectionLoopTimer : 18.0) - dt;
            if (cf.affectionLoopTimer <= 0) {
              cf.affectionLoopPhase = 2.0;
              cf.affectionLoopTimer = 18.0 + Math.random() * 4.0;
              if (this.creaturesMgr && distSq < 42 * 42) {
                this.creaturesMgr.spawnHeartBubbles(cf.root.position, 4, false);
              }
            }
            if ((cf.affectionLoopPhase || 0) > 0) {
              cf.affectionLoopPhase = Math.max(0, cf.affectionLoopPhase - dt);
              const prog = 1 - cf.affectionLoopPhase / 2.0;
              const loopAng = grp.rotation.y + prog * Math.PI * 2;
              tx = pos.x + Math.sin(loopAng) * 1.45;
              tz = pos.z + Math.cos(loopAng) * 1.45;
              ty = pos.y - 0.12 + Math.sin(prog * Math.PI * 2) * 0.18;
              tr = loopAng + Math.PI * 0.5;
            } else {
              const sideAng = grp.rotation.y - Math.PI * 0.5;
              tx = pos.x + Math.sin(sideAng) * 1.45 - Math.sin(grp.rotation.y) * 0.35;
              tz = pos.z + Math.cos(sideAng) * 1.45 - Math.cos(grp.rotation.y) * 0.35;
              ty = pos.y - 0.18 + Math.sin(nowSec * 2.2 + cf.swimPhase) * 0.1;
              tr = grp.rotation.y;
            }
          }
          const safeTarget = this._ensurePublicFishDeepWaterPos(tx, tz, 25.5);
          tx = safeTarget.x;
          tz = safeTarget.z;
          ty = this._clampFishSafeWaterY(ty, safeTarget.gY, 0.85, -0.55);

          const lerpRate = Math.min(1, dt * 6.8);
          cf.root.position.x += (tx - cf.root.position.x) * lerpRate;
          cf.root.position.y += (ty - cf.root.position.y) * lerpRate;
          cf.root.position.z += (tz - cf.root.position.z) * lerpRate;

          const safeCur = this._ensurePublicFishDeepWaterPos(cf.root.position.x, cf.root.position.z, 25.5);
          cf.root.position.x = safeCur.x;
          cf.root.position.z = safeCur.z;
          cf.root.position.y = this._clampFishSafeWaterY(cf.root.position.y, safeCur.gY, 0.85, -0.55);

          let crDiff = tr - cf.root.rotation.y;
          while (crDiff > Math.PI) crDiff -= Math.PI * 2;
          while (crDiff < -Math.PI) crDiff += Math.PI * 2;
          cf.root.rotation.y += crDiff * Math.min(1, dt * 8.0);
        }

        if (this.world && typeof this.world.animateCustomFishMesh === 'function') {
          this.world.animateCustomFishMesh(cf.root, nowSec, cf.excitedTimer > 0 ? 1.55 : 1.25, cf);
        }
        if (cf.excitedTimer > 0) cf.excitedTimer = Math.max(0, cf.excitedTimer - dt);
        if (cf.happySpinTimer > 0) {
          cf.happySpinTimer = Math.max(0, cf.happySpinTimer - dt);
          const spinProg = 1 - cf.happySpinTimer / 1.15;
          cf.root.rotation.z = Math.sin(spinProg * Math.PI * 2) * (cf.fishData && cf.fishData.species === 'manta' ? 0.55 : Math.PI);
        } else {
          cf.root.rotation.z *= Math.max(0, 1 - dt * 8);
        }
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

  // ═══════════════════════════════════════════════════════════════════════════
  // [나만의 물고기 시스템] 5대 어종 알 선택 · 4단계 정성 육성 · 일러스트 SVG 커스터마이징 · D1 승계
  // ═══════════════════════════════════════════════════════════════════════════
  _getMyFishSpeciesCatalog() {
    return [
      {
        id: 'shark',
        icon: '',
        name: '상어',
        eggShortName: '푸른 물결',
        eggName: '푸른 물결의 알',
        desc: '깊고 시원한 푸른 파도 결이 일렁이는 신비로운 알이에요.',
        defaultBodyColor: '#38bdf8',
        defaultFinColor: '#38bdf8'
      },
      {
        id: 'manta',
        icon: '',
        name: '만타가오리',
        eggShortName: '별구름',
        eggName: '보랏빛 별구름 알',
        desc: '밤바다 은하수처럼 잔잔한 별빛이 감도는 신비로운 알이에요.',
        defaultBodyColor: '#8b5cf6',
        defaultFinColor: '#a855f7'
      },
      {
        id: 'seal',
        icon: '',
        name: '하프물범',
        eggShortName: '눈송이 알',
        eggName: '하얀 눈송이 알',
        desc: '뽀얀 찹쌀떡 몸통과 까만 코, 파닥이는 물갈퀴가 사랑스러운 아기 물범',
        defaultBodyColor: '#e2e8f0',
        defaultFinColor: '#93c5fd'
      },
      {
        id: 'puffer',
        icon: '',
        name: '가시 복어',
        eggShortName: '분홍 산호',
        eggName: '분홍 산호의 알',
        desc: '몽글몽글하고 사랑스러운 산호빛 기운이 깃든 신비로운 알이에요.',
        defaultBodyColor: '#f472b6',
        defaultFinColor: '#fbcfe8'
      },
      {
        id: 'turtle',
        icon: '',
        name: '바다거북',
        eggShortName: '바다거북 알',
        eggName: '산호 거북의 알',
        desc: '동글동글 반짝이는 등껍질과 도톰한 패들 앞발로 헤엄치는 귀여운 바다거북이 태어나요.',
        defaultBodyColor: '#2dd4bf',
        defaultFinColor: '#fde047'
      }
    ];
  }

  _getMyFishSpeciesMeta(speciesId) {
    const normId = speciesId === 'seadragon' ? 'turtle' : (speciesId === 'sunfish' ? 'seal' : speciesId);
    const list = this._getMyFishSpeciesCatalog();
    return list.find(s => s.id === normId) || list[0];
  }

  _getDefaultBabyFishName(speciesId) {
    const id = speciesId === 'seadragon' ? 'turtle' : (speciesId === 'sunfish' ? 'seal' : speciesId);
    const map = {
      shark: '아기상어',
      manta: '아기가오리',
      seal: '아기물범',
      puffer: '아기복어',
      turtle: '아기거북이'
    };
    return map[id] || '아기물고기';
  }

  _pickRandomCuteFishName(arg1 = '', arg2 = '') {
    const validSpeciesSet = new Set(['shark', 'manta', 'seal', 'sunfish', 'puffer', 'turtle', 'seadragon']);
    let excludeName = '';
    let speciesId = '';
    if (validSpeciesSet.has(arg1) && !validSpeciesSet.has(arg2)) {
      speciesId = arg1;
      excludeName = arg2;
    } else {
      excludeName = arg1;
      speciesId = arg2;
    }

    // 공용 귀여운 이름 25종 + 5대 어종별 특색 이름 각 5종(총 50종)
    const commonPool = [
      '윤슬이', '물방울', '별모래', '은하수', '초승달',
      '조약돌', '진주알', '소라링', '오로라', '하늘빛',
      '퐁퐁이', '방울이', '몽글이', '말랑이', '포근이',
      '뽀짝이', '콩알이', '동글이', '솜사탕', '햇살이',
      '별사탕', '달콩이', '꼬물이', '보송이', '반짝이'
    ];

    const speciesPools = {
      shark: ['아쿠아', '청파도', '샤크링', '푸른핀', '세일러'],
      manta: ['별날개', '만타링', '밤하늘', '보라꿈', '달빛연'],
      seal: ['모찌', '찹쌀', '뽀송', '솜뭉치', '눈송이'],
      puffer: ['복실이', '말랑볼', '폼폼이', '산호볼', '풍선이'],
      turtle: ['꼬부기', '산호등', '초록별', '비취등', '클로버']
    };

    const normSp = speciesId === 'seadragon' ? 'turtle' : (speciesId === 'sunfish' ? 'seal' : speciesId);
    const spPool = (normSp && speciesPools[normSp]) ? speciesPools[normSp] : [];
    const merged = [...spPool, ...commonPool];

    if (!Array.isArray(this._recentRandomFishNames)) {
      this._recentRandomFishNames = [];
    }
    const ownedNames = new Set();
    if (excludeName) ownedNames.add(String(excludeName).trim());
    if (this._lastPickedRandomFishName) ownedNames.add(String(this._lastPickedRandomFishName).trim());
    if (Array.isArray(this.myCustomFishes)) {
      this.myCustomFishes.forEach(f => {
        if (f && f.name) ownedNames.add(String(f.name).trim());
      });
    }
    if (Array.isArray(this.releasedCustomFishes)) {
      this.releasedCustomFishes.forEach(f => {
        if (f && f.name) ownedNames.add(String(f.name).trim());
      });
    }
    const recentSet = new Set(this._recentRandomFishNames);

    // 1차 필터: 현재 입력값, 직전 추천값, 보유/독립 물고기 이름, 최근 15회 추천 이름을 모두 제외한 후보군
    let candidates = merged.filter(n => n && n.length <= 6 && !ownedNames.has(n) && !recentSet.has(n));
    if (candidates.length === 0) {
      this._recentRandomFishNames = [];
      candidates = merged.filter(n => n && n.length <= 6 && n !== excludeName && n !== this._lastPickedRandomFishName);
    }
    if (candidates.length === 0) {
      candidates = merged;
    }

    const spCandidates = spPool.filter(n => candidates.includes(n));
    const finalPool = (spCandidates.length > 0 && Math.random() < 0.30) ? spCandidates : candidates;

    const randIdx = Math.floor(Math.random() * finalPool.length);
    const picked = String(finalPool[randIdx] || '윤슬이').slice(0, 6);
    this._lastPickedRandomFishName = picked;
    this._recentRandomFishNames.push(picked);
    if (this._recentRandomFishNames.length > 15) {
      this._recentRandomFishNames.shift();
    }
    return picked;
  }

  _getMyFishSpeciesById(speciesId) {
    const meta = this._getMyFishSpeciesMeta(speciesId);
    return {
      ...meta,
      babyName: this._getDefaultBabyFishName(speciesId),
      youthName: `청년 ${meta.name}`,
      adultName: meta.name
    };
  }

  _getMyFishCustomizationCatalog() {
    return {
      bodyColors: [
        { id: '#38bdf8', label: '소다 아쿠아' },
        { id: '#f472b6', label: '피치 코랄' },
        { id: '#2dd4bf', label: '민트 라군' },
        { id: '#8b5cf6', label: '라벤더 퍼플' },
        { id: '#f59e0b', label: '레몬 버터' },
        { id: '#1e3a8a', label: '딥 네이비' },
        { id: '#059669', label: '에메랄드' },
        { id: '#dc2626', label: '체리 레드' },
        { id: '#e2e8f0', label: '진주 화이트' },
        { id: '#0f172a', label: '미드나잇 오닉스' }
      ],
      finColors: [
        { id: '#2563eb', label: '코발트 사파이어' },
        { id: '#fbcfe8', label: '베이비 핑크' },
        { id: '#99f6e4', label: '오로라 민트' },
        { id: '#fde047', label: '로얄 골드' },
        { id: '#a855f7', label: '오키드 바이올렛' },
        { id: '#ffffff', label: '퓨어 화이트' },
        { id: '#38bdf8', label: '네온 시안' },
        { id: '#fb7185', label: '로즈 코랄' },
        { id: '#f97316', label: '선셋 오렌지' },
        { id: '#1e293b', label: '다크 차콜' }
      ],
      eyeStyles: [
        { id: 'sparkle', label: '초롱 보석눈' },
        { id: 'boba', label: '똘망 콩알눈' },
        { id: 'heart', label: '러블리 하트눈' },
        { id: 'dreamy', label: '나른 몽환눈' }
      ],
      patterns: [
        { id: 'none', label: '민무늬' },
        { id: 'dots', label: '크림 물방울' },
        { id: 'stripes', label: '산호 줄무늬' },
        { id: 'lightning', label: '오로라 물결' },
        { id: 'constellation', label: '밤바다 별자리' },
        { id: 'scales', label: '황금 비늘결' }
      ],
      finShapes: [
        { id: 'basic', label: '기본 라운드 핀' },
        { id: 'sharp', label: '날렵 샤프 핀' },
        { id: 'veil', label: '천사 날개 베일 핀' },
        { id: 'heart', label: '통통 하트 핀' }
      ],
      accessories: [
        { id: 'none', label: '장식 없음' },
        { id: 'ribbon', label: '실크 나비 리본' },
        { id: 'flower_crown', label: '산호 꽃화관' },
        { id: 'duck_buddy', label: '노란 오리 친구' },
        { id: 'sailor_hat', label: '마린 세일러모' },
        { id: 'octopus_buddy', label: '복숭아 꼬마문어' },
        { id: 'otter_buddy', label: '아기 해달 친구' },
        { id: 'pearl_necklace', label: '진주 조개 목걸이' }
      ],
      specialAccessories: {
        shark: { id: 'captain_hat', label: '해적선장 모자', species: 'shark', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        manta: { id: 'wing_jewel', label: '날개 보석 체인', species: 'manta', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        seal: { id: 'moon_cap', label: '달님 방울모자', name: '달님 방울모자', species: 'seal', specialUnlock: true, cost: { pearl: 30, starsand: 30 }, unlockHint: '물범 성체 · 바다 보물 발견 시 해금' },
        puffer: { id: 'angel_halo', label: '천사 헤일로', species: 'puffer', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        turtle: { id: 'coral_island', label: '등 위의 산호섬', species: 'turtle', specialUnlock: true, cost: { pearl: 30, starsand: 30 } }
      },
      auras: [
        { id: 'none', label: '오라 없음' },
        { id: 'bubble', label: '무지개 비누방울' },
        { id: 'stardust', label: '은하수 별빛 궤도' },
        { id: 'electric', label: '푸른 윤슬 스파크' },
        { id: 'heart', label: '핑크 하트 버블' }
      ],
      specialAuras: {
        shark: { id: 'abyss_storm', label: '제왕의 번개폭풍', species: 'shark', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        manta: { id: 'aurora_wings', label: '오로라 은하날개', species: 'manta', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        seal: { id: 'sun_prism', label: '눈꽃 프리즘', name: '눈꽃 프리즘', color: '#7dd3fc', species: 'seal', specialUnlock: true, cost: { pearl: 30, starsand: 30 }, unlockHint: '물범 성체 · 바다 보물 발견 시 해금' },
        puffer: { id: 'candy_pop', label: '별사탕 캔디팝', species: 'puffer', specialUnlock: true, cost: { pearl: 30, starsand: 30 } },
        turtle: { id: 'emerald_bloom', label: '산호 꽃바람', species: 'turtle', specialUnlock: true, cost: { pearl: 30, starsand: 30 } }
      }
    };
  }

  _sanitizeCustomFishesList(rawList, maxLimit = 5) {
    if (!Array.isArray(rawList)) return [];
    const validSpecies = new Set(['shark', 'manta', 'seal', 'puffer', 'turtle']);
    const validStages = new Set(['egg', 'baby', 'youth', 'adult']);
    const validEyeStyles = new Set(['sparkle', 'boba', 'heart', 'dreamy']);
    const cap = Math.max(1, Math.min(50, Number(maxLimit) || 5));
    const out = [];
    for (let i = 0; i < rawList.length && out.length < cap; i++) {
      const item = rawList[i];
      if (!item || typeof item !== 'object') continue;
      if (item.species === 'seadragon') item.species = 'turtle';
      if (item.species === 'sunfish') item.species = 'seal';
      const rawSp = item.species === 'seadragon' ? 'turtle' : (item.species === 'sunfish' ? 'seal' : item.species);
      const sp = validSpecies.has(rawSp) ? rawSp : 'shark';
      const meta = this._getMyFishSpeciesMeta(sp);
      const stage = validStages.has(item.stage) ? item.stage : 'baby';
      const eggWarmCount = Math.max(0, Math.min(3, Math.floor(Number(item.eggWarmCount) || 0)));
      let growth = Math.max(0, Math.min(100, Math.floor(Number(item.growth) || 0)));

      if (!item.v2Growth) {
        if (stage === 'youth' && growth >= 50 && growth < 100) {
          growth = Math.max(0, Math.min(100, Math.round((growth - 50) * 2)));
        } else if (stage === 'baby' && growth === 50) {
          growth = 100;
        } else if (stage === 'egg') {
          growth = Math.round((eggWarmCount / 3) * 100);
        }
      }
      if (stage === 'adult') {
        growth = 100;
      } else if (stage === 'egg') {
        growth = Math.round((eggWarmCount / 3) * 100);
      }

      let cleanName = typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
            .replace(/^(아기\s+)+/, '아기')
            .replace(/\s*\(씨드래곤\)/, '')
            .replace(/신비\s*해마|해마/g, '거북이')
            .replace(/아기\s*개복치|아기개복치/g, '아기물범')
            .replace(/개복치/g, '물범')
            .replace(/하프물범/g, '물범')
            .replace(/만타가오리/g, '가오리')
            .replace(/바다거북/g, '거북이')
            .slice(0, 6)
        : this._getDefaultBabyFishName(sp);
      if (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.cleanName === 'function') {
        cleanName = window.Game.ChatFilter.cleanName(cleanName, this._getDefaultBabyFishName(sp), 6).slice(0, 6);
      }
      let acc = typeof item.accessory === 'string' ? item.accessory : 'none';
      if (acc === 'pirate_hat') acc = 'sailor_hat';
      if (acc === 'sunglasses') acc = 'duck_buddy';
      if (acc === 'crown') acc = 'octopus_buddy';
      const habitat = stage === 'adult' && item.habitat === 'public'
        ? 'public'
        : (item.habitat === 'ocean' ? 'ocean' : 'sanctuary');
      const publicMode = item.publicMode === 'free' ? 'free' : 'buddy';
      const justHatchedOnCradle = stage === 'baby' && Boolean(item.justHatchedOnCradle);

      out.push({
        id: typeof item.id === 'string' && item.id ? item.id : `fish_${Date.now()}_${i}`,
        species: sp,
        name: cleanName,
        stage,
        growth,
        eggWarmCount,
        v2Growth: true,
        bodyColor: (typeof item.bodyColor === 'string' && item.bodyColor && item.bodyColor !== '#f8fafc')
          ? item.bodyColor
          : (item.bodyColor === '#f8fafc' ? '#e2e8f0' : meta.defaultBodyColor),
        finColor: (typeof item.finColor === 'string' && item.finColor)
          ? (item.finColor === '#bae6fd' ? '#38bdf8' : (item.finColor === '#ddd6fe' ? '#a855f7' : item.finColor))
          : meta.defaultFinColor,
        eyeStyle: validEyeStyles.has(item.eyeStyle) ? item.eyeStyle : 'sparkle',
        pattern: typeof item.pattern === 'string' ? item.pattern : 'none',
        finShape: typeof item.finShape === 'string' ? item.finShape : 'basic',
        accessory: acc,
        aura: typeof item.aura === 'string' ? item.aura : 'none',
        wish: ['pet', 'swim', 'feed'].includes(item.wish) ? item.wish : 'pet',
        habitat,
        publicMode,
        likes: Math.max(0, Math.floor(Number(item.likes) || 0)),
        justHatchedOnCradle,
        releasedAt: Number(item.releasedAt) || 0,
        createdAt: Number(item.createdAt) || Date.now()
      });
    }
    return out;
  }

  _reconcileCustomFishHabitats() {
    let foundPublicFish = null;
    if (Array.isArray(this.myCustomFishes)) {
      for (let i = 0; i < this.myCustomFishes.length; i++) {
        const f = this.myCustomFishes[i];
        if (!f) continue;
        if (f.stage !== 'adult') {
          f.habitat = 'sanctuary';
          f.publicMode = 'buddy';
          continue;
        }
        if (f.habitat === 'public') {
          if (!foundPublicFish) {
            foundPublicFish = f;
            f.publicMode = f.publicMode === 'free' ? 'free' : 'buddy';
          } else {
            f.habitat = 'sanctuary';
            f.publicMode = 'buddy';
          }
        } else {
          f.habitat = 'sanctuary';
        }
      }
    }
    if (Array.isArray(this.releasedCustomFishes)) {
      for (let i = 0; i < this.releasedCustomFishes.length; i++) {
        const rf = this.releasedCustomFishes[i];
        if (!rf) continue;
        rf.stage = 'adult';
        if (rf.habitat === 'public') {
          if (!foundPublicFish) {
            foundPublicFish = rf;
            rf.publicMode = rf.publicMode === 'free' ? 'free' : 'buddy';
          } else {
            rf.habitat = 'ocean';
            rf.publicMode = 'buddy';
          }
        } else {
          rf.habitat = 'ocean';
        }
      }
    }
    if (!foundPublicFish && this.activeOutingFishId) {
      const legacyTarget =
        (Array.isArray(this.myCustomFishes) && this.myCustomFishes.find(f => f && f.id === this.activeOutingFishId && f.stage === 'adult')) ||
        (Array.isArray(this.releasedCustomFishes) && this.releasedCustomFishes.find(f => f && f.id === this.activeOutingFishId));
      if (legacyTarget) {
        legacyTarget.habitat = 'public';
        legacyTarget.publicMode = legacyTarget.publicMode === 'free' ? 'free' : 'buddy';
        foundPublicFish = legacyTarget;
      }
    }
    this.activeOutingFishId = foundPublicFish ? foundPublicFish.id : '';
  }

  _getPublicOutingCustomFish() {
    if (Array.isArray(this.myCustomFishes)) {
      const myPub = this.myCustomFishes.find(f => f && f.stage === 'adult' && f.habitat === 'public');
      if (myPub) return myPub;
    }
    if (Array.isArray(this.releasedCustomFishes)) {
      const relPub = this.releasedCustomFishes.find(f => f && f.habitat === 'public');
      if (relPub) return relPub;
    }
    return null;
  }

  _getActiveOutingFish() {
    return this._getPublicOutingCustomFish();
  }

  setCustomFishHabitat(fish, targetHabitat = 'sanctuary', targetPublicMode = 'buddy') {
    if (!fish) return false;
    const isReleased = Array.isArray(this.releasedCustomFishes) && this.releasedCustomFishes.some(rf => rf && rf.id === fish.id);
    if (fish.stage !== 'adult' && !isReleased) return false;
    if (isReleased) fish.stage = 'adult';

    if (targetHabitat === 'public') {
      (this.myCustomFishes || []).forEach(f => {
        if (!f) return;
        if (f.id === fish.id) {
          f.habitat = 'public';
          f.publicMode = targetPublicMode === 'free' ? 'free' : 'buddy';
        } else {
          f.habitat = 'sanctuary';
          f.publicMode = 'buddy';
        }
      });
      (this.releasedCustomFishes || []).forEach(f => {
        if (!f) return;
        if (f.id === fish.id) {
          f.habitat = 'public';
          f.publicMode = targetPublicMode === 'free' ? 'free' : 'buddy';
        } else {
          f.habitat = 'ocean';
          f.publicMode = 'buddy';
        }
      });
      fish.habitat = 'public';
      fish.publicMode = targetPublicMode === 'free' ? 'free' : 'buddy';
      this.activeOutingFishId = fish.id;
      this._syncMyFishToPublicOceanRegistry(fish);
      if (fish.publicMode === 'buddy' && this.creaturesMgr && this.creaturesMgr.buddyCreature) {
        this.creaturesMgr.dismissBuddy(false);
        if (this.player && this.player.config) {
          this.player.config.buddySpeciesId = '';
        }
      }
    } else {
      fish.habitat = isReleased ? 'ocean' : 'sanctuary';
      fish.publicMode = 'buddy';
      if (this.activeOutingFishId === fish.id) {
        this.activeOutingFishId = '';
      }
      this._removeMyFishFromPublicOceanRegistry(fish.id);
      if (this.observingCreature && this.observingCreature.isMyPublicCustomFish && this.observingCreature.fishRef === fish) {
        this.stopObserveCreature();
      }
      if (this.swimTogetherSession && this.swimTogetherSession.creature && this.swimTogetherSession.creature.isMyPublicCustomFish && this.swimTogetherSession.creature.fishRef === fish) {
        this.stopSwimTogether();
      }
    }

    this._syncMyCustomFish3DEntities(false);
    if (
      targetHabitat === 'public' &&
      this.activeSpace === 'public' &&
      this._publicOutingFishInstance &&
      this._publicOutingFishInstance.root &&
      this.playerPos
    ) {
      const pInst = this._publicOutingFishInstance;
      if (this.waterState !== 'land') {
        const pYaw = this.playerRotY || 0;
        const tx = this.playerPos.x + Math.cos(pYaw) * 1.8 - Math.sin(pYaw) * 0.35;
        const tz = this.playerPos.z - Math.sin(pYaw) * 1.8 - Math.cos(pYaw) * 0.35;
        const gY = this.world ? this.world.getGroundHeight(tx, tz) : -4.0;
        const ty = this._clampFishSafeWaterY(this.playerPos.y + 0.12, gY, 0.85, -0.58);
        pInst.root.position.set(tx, ty, tz);
        pInst.root.rotation.y = pYaw;
      } else {
        const ang = Math.hypot(this.playerPos.x, this.playerPos.z) > 0.5
          ? Math.atan2(this.playerPos.z, this.playerPos.x)
          : Math.PI * 0.5;
        const shoreR = 25.6;
        const safeShore = this._ensurePublicFishDeepWaterPos(Math.cos(ang) * shoreR, Math.sin(ang) * shoreR, 25.5);
        pInst.root.position.set(safeShore.x, -1.18, safeShore.z);
        pInst.root.rotation.y = Math.atan2(this.playerPos.x - safeShore.x, this.playerPos.z - safeShore.z);
        pInst.wpX = safeShore.x + Math.cos(ang + 0.35) * 2.4;
        pInst.wpZ = safeShore.z + Math.sin(ang + 0.35) * 2.4;
      }
      if (this.creaturesMgr && typeof this.creaturesMgr.spawnHeartBubbles === 'function') {
        this.creaturesMgr.spawnHeartBubbles(pInst.root.position, 10, true);
      }
    }
    this._syncActiveBuddyChipUI();
    this._saveUserProfile(true);
    this._syncMyOnlineProfile();
    this._broadcastSanctuaryFishLive('sync', fish);
    const flushAuth = this._cloudAuth();
    if (flushAuth && typeof flushAuth.flush === 'function') {
      flushAuth.flush(false);
    }
    if (this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen) {
      this._renderMyFishModal();
    }
    return true;
  }

  _pickPublicCustomFish(raycaster, maxDist = 48) {
    if (!raycaster || !raycaster.ray || this.activeSpace !== 'public') return null;
    let bestHit = null;
    const ray = raycaster.ray;
    const testCandidate = (rootMesh, adapter) => {
      if (!rootMesh || !rootMesh.visible || !adapter) return;
      const targetObj = (rootMesh.userData && rootMesh.userData.hitMesh)
        ? rootMesh.userData.hitMesh
        : rootMesh;
      const hits = raycaster.intersectObject(targetObj, true);
      if (hits.length > 0 && hits[0].distance <= maxDist) {
        if (!bestHit || hits[0].distance < bestHit.distance) {
          bestHit = {
            distance: hits[0].distance,
            creatureAdapter: adapter
          };
        }
        return;
      }
      // 모바일/수중 유영 중에도 물고기 주변을 가볍게 터치하면 쾌적하게 선택되도록 반경 판정 보조
      const pos = rootMesh.position;
      const vx = pos.x - ray.origin.x;
      const vy = pos.y - ray.origin.y;
      const vz = pos.z - ray.origin.z;
      const proj = vx * ray.direction.x + vy * ray.direction.y + vz * ray.direction.z;
      if (proj > 0 && proj <= maxDist) {
        const perpSq = (vx * vx + vy * vy + vz * vz) - proj * proj;
        const pickR = Math.min(1.65, 1.05 + proj * 0.025);
        if (perpSq <= pickR * pickR) {
          if (!bestHit || proj < bestHit.distance) {
            bestHit = {
              distance: proj,
              creatureAdapter: adapter
            };
          }
        }
      }
    };

    if (this._publicOutingFishInstance) {
      testCandidate(
        this._publicOutingFishInstance.root,
        this._publicOutingFishInstance.creatureAdapter
      );
    }

    if (this.remotePeers && this.remotePeers.size > 0) {
      this.remotePeers.forEach(peer => {
        if (!peer || !peer.customFishObj) return;
        testCandidate(peer.customFishObj.root, peer.customFishObj.creatureAdapter);
      });
    }

    if (this._persistentPublicFishes && this._persistentPublicFishes.size > 0) {
      this._persistentPublicFishes.forEach(inst => {
        if (!inst || !inst.root) return;
        testCandidate(inst.root, inst.creatureAdapter);
      });
    }

    return bestHit ? bestHit.creatureAdapter : null;
  }

  _canWelcomeNewEgg() {
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    if (list.length >= 5) {
      return { allowed: false, reason: 'full' };
    }
    const incomplete = list.find(f => f && (f.stage !== 'adult' || (Number(f.growth) || 0) < 100 || f.justHatchedOnCradle));
    if (incomplete) {
      return { allowed: false, reason: 'in_progress', fish: incomplete };
    }
    return { allowed: true };
  }

  _setupMyCustomFishSystem() {
    this._reconcileCustomFishHabitats();
    const fishBtn = document.getElementById('sanctuary-fish-btn');
    const cradlePill = document.getElementById('sanctuary-cradle-floating-pill');
    const closeHudBtn = document.getElementById('close-my-fish-btn');
    const closeEggBtn = document.getElementById('my-fish-egg-close-btn');
    const closeObsBtn = document.getElementById('my-fish-obs-close-btn');
    const confirmEggBtn = document.getElementById('my-fish-confirm-egg-btn');
    const warmEggBtn = document.getElementById('my-fish-warm-egg-btn');
    const hatchNameInput = document.getElementById('my-fish-hatch-name-input');
    const hatchRandomBtn = document.getElementById('my-fish-hatch-random-btn');
    const feedBtn = document.getElementById('my-fish-care-feed-btn');
    const petBtn = document.getElementById('my-fish-care-pet-btn');
    const swimBtn = document.getElementById('my-fish-care-swim-btn');
    const openCustomBtn = document.getElementById('my-fish-open-custom-btn');
    const adultCustomBtn = document.getElementById('my-fish-adult-custom-btn');
    const closeCustomBtn = document.getElementById('close-fish-custom-drawer-btn');
    const backCustomBtn = document.getElementById('fish-custom-back-btn');
    const diveFoodBtn = document.getElementById('my-fish-dive-food-btn');
    const evolveBtn = document.getElementById('my-fish-evolve-btn');
    const customRandomNameBtn = document.getElementById('my-fish-custom-random-name-btn');
    const nameSaveBtn = document.getElementById('my-fish-name-save-btn');
    const nameInput = document.getElementById('my-fish-name-input');
    const outingBtn = document.getElementById('my-fish-outing-btn');
    const recallFromPublicBtn = document.getElementById('my-fish-recall-from-public-btn');
    const releaseBtn = document.getElementById('my-fish-release-btn');
    const releaseModal = document.getElementById('my-fish-release-confirm-modal');
    const releaseCancelBtn = document.getElementById('my-fish-release-cancel-btn');
    const releaseConfirmBtn = document.getElementById('my-fish-release-confirm-btn');
    const saveCustomBtn = document.getElementById('my-fish-save-custom-btn');

    if (fishBtn) {
      fishBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        if (this.isFishCustomizingOpen) {
          this.closeFishCustomizingDrawer(false);
          return;
        }
        this._cycleAndApproachMySanctuaryFishOrCradle();
      });
    }
    if (cradlePill) {
      cradlePill.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        const activeEggIdx = (this.myCustomFishes || []).findIndex(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
        this.approachClamCradle(activeEggIdx < 0);
      });
    }
    const statueLikePill = document.getElementById('mulseom-statue-like-pill');
    if (statueLikePill) {
      this._initMulseomStatueLikes();
      statueLikePill.addEventListener('click', e => {
        e.stopPropagation();
        this.triggerMulseomStatueLike(true);
      });
    }
    if (closeHudBtn) {
      closeHudBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeMyFishLiveHUD();
      });
    }
    if (closeEggBtn) {
      closeEggBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeMyFishLiveHUD();
      });
    }
    if (closeObsBtn) {
      closeObsBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        this.closeMyFishLiveHUD();
      });
    }
    if (confirmEggBtn) {
      confirmEggBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.welcomeNewCustomFishEgg(this.pendingEggSpecies || 'shark');
      });
    }
    if (warmEggBtn) {
      warmEggBtn.addEventListener('click', e => {
        e.stopPropagation();
        const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        if (curFish && curFish.stage === 'baby' && curFish.justHatchedOnCradle) {
          this.releaseHatchedBabyToSanctuarySea();
          return;
        }
        this.warmCurrentEgg();
      });
    }
    if (hatchRandomBtn) {
      hatchRandomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        const curVal = hatchNameInput ? hatchNameInput.value.trim() : (curFish ? curFish.name : '');
        const randName = this._pickRandomCuteFishName(curVal, curFish ? curFish.species : '');
        if (hatchNameInput) {
          hatchNameInput.value = randName;
        }
        if (curFish) {
          curFish.name = randName;
          const dispName = document.getElementById('my-fish-display-name');
          if (dispName) dispName.textContent = randName;
        }
      });
    }
    if (hatchNameInput) {
      hatchNameInput.addEventListener('input', () => {
        const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        const v = hatchNameInput.value.trim().slice(0, 6);
        const dispName = document.getElementById('my-fish-display-name');
        if (dispName && curFish) {
          const isValid = !(v && window.Game && window.Game.ChatFilter && (
            typeof window.Game.ChatFilter.validateName === 'function'
              ? !window.Game.ChatFilter.validateName(v, 6).ok
              : window.Game.ChatFilter.hasProfanity(v)
          ));
          dispName.textContent = (isValid && v) ? v : (curFish.name || this._getDefaultBabyFishName(curFish.species));
        }
      });
      hatchNameInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.releaseHatchedBabyToSanctuarySea();
        }
      });
    }
    if (feedBtn) {
      feedBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.careCurrentCustomFish('feed');
      });
    }
    if (petBtn) {
      petBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.careCurrentCustomFish('pet');
      });
    }
    if (swimBtn) {
      swimBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.careCurrentCustomFish('swim');
      });
    }
    if (openCustomBtn) {
      openCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.openFishCustomizingDrawer();
      });
    }
    if (adultCustomBtn) {
      adultCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.openFishCustomizingDrawer();
      });
    }
    if (closeCustomBtn) {
      closeCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.closeFishCustomizingDrawer(true);
      });
    }
    if (backCustomBtn) {
      backCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.closeFishCustomizingDrawer(true);
      });
    }
    if (diveFoodBtn) {
      diveFoodBtn.addEventListener('click', e => {
        e.stopPropagation();
        this._guidePlayerToNearestSanctuaryFoodOrb();
      });
    }
    if (evolveBtn) {
      evolveBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.evolveCurrentCustomFish();
      });
    }
    if (customRandomNameBtn) {
      customRandomNameBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.ensureReady();
        this.sound.playPop();
        const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        const curVal = nameInput ? nameInput.value.trim() : (curFish ? curFish.name : '');
        const randName = this._pickRandomCuteFishName(curVal, curFish ? curFish.species : '');
        if (nameInput) {
          nameInput.value = randName;
        }
        this.saveCurrentCustomFishName(true);
      });
    }
    if (nameSaveBtn) {
      nameSaveBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.saveCurrentCustomFishName();
      });
    }
    if (nameInput) {
      nameInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.saveCurrentCustomFishName();
        }
      });
    }
    if (outingBtn) {
      outingBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.toggleCurrentCustomFishOuting();
      });
    }
    if (recallFromPublicBtn) {
      recallFromPublicBtn.addEventListener('click', e => {
        e.stopPropagation();
        const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        if (!fish) return;
        this.sound.ensureReady();
        this.sound.playTreasureChime(this.playerPos);
        this.setCustomFishHabitat(fish, 'sanctuary', 'buddy');
        this.approachSanctuaryFish(fish.id);
        this.showToast('', `'${fish.name}'를 내 해변으로 불렀어요`, '');
      });
    }
    if (releaseBtn) {
      releaseBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.releaseCurrentCustomFishToOcean();
      });
    }
    if (releaseCancelBtn) {
      releaseCancelBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.sound.playPop();
        if (releaseModal) releaseModal.classList.add('hidden');
      });
    }
    if (releaseConfirmBtn) {
      releaseConfirmBtn.addEventListener('click', e => {
        e.stopPropagation();
        this._confirmReleaseCurrentCustomFishToOcean();
      });
    }
    if (releaseModal) {
      releaseModal.addEventListener('click', e => {
        if (e.target === releaseModal) {
          this.sound.playPop();
          releaseModal.classList.add('hidden');
        }
      });
    }
    if (saveCustomBtn) {
      saveCustomBtn.addEventListener('click', e => {
        e.stopPropagation();
        this.handleSaveOrOutingCustomFishClick();
      });
    }

    document.querySelectorAll('.my-fish-custom-tab[data-fish-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', e => {
        e.stopPropagation();
        const nextTab = tabBtn.getAttribute('data-fish-tab') || 'color';
        this.activeMyFishCustomTab = nextTab;
        if (nextTab === 'youth') this._newlyUnlockedYouthTab = false;
        if (nextTab === 'adult') this._newlyUnlockedAdultTab = false;
        this.sound.playPop();
        this._renderMyFishModal();
      });
    });

    document.querySelectorAll('.my-fish-social-btn[data-fish-login]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const provider = btn.getAttribute('data-fish-login') || 'kakao';
        this.sound.ensureReady();
        this.sound.playPop();
        this.startSocialLogin(provider);
      });
    });

    // 3D 물고기 몸통을 마우스/손가락으로 직접 문질러 쓰다듬기 (Direct Rubbing Interaction — 레이아웃 리플로우 0 & pointermove 무중단 경량 판정)
    if (this.renderer && this.renderer.domElement && window.THREE) {
      const domEl = this.renderer.domElement;
      const rubRaycaster = new window.THREE.Raycaster();
      const rubNdc = new window.THREE.Vector2();
      this._fishRubState = { active: false, inst: null, accumDist: 0, lastX: 0, lastY: 0, lastBubbleAt: 0 };

      const checkFishHitAt = (clientX, clientY) => {
        if (!this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen || this.activeSpace !== 'my_sanctuary') return null;
        const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        if (!fish || fish.stage === 'egg') return null;
        const inst = this._sanctFishInstances.get(fish.id);
        if (!inst || !inst.root || !inst.root.userData || !inst.root.userData.hitMesh) return null;
        const vw = Math.max(1, window.innerWidth || 1);
        const vh = Math.max(1, window.innerHeight || 1);
        rubNdc.x = (clientX / vw) * 2 - 1;
        rubNdc.y = -(clientY / vh) * 2 + 1;
        rubRaycaster.setFromCamera(rubNdc, this.camera);
        const hits = rubRaycaster.intersectObject(inst.root.userData.hitMesh, false);
        return hits.length > 0 ? inst : null;
      };

      domEl.addEventListener('pointerdown', e => {
        const hitInst = checkFishHitAt(e.clientX, e.clientY);
        if (hitInst) {
          this._fishRubState.active = true;
          this._fishRubState.inst = hitInst;
          this._fishRubState.accumDist = 0;
          this._fishRubState.lastX = e.clientX;
          this._fishRubState.lastY = e.clientY;
        }
      });

      domEl.addEventListener('pointermove', e => {
        if (!this._fishRubState || !this._fishRubState.active) return;
        const rubInst = this._fishRubState.inst;
        if (!rubInst || !rubInst.root) {
          this._fishRubState.active = false;
          this._fishRubState.inst = null;
          return;
        }
        const step = Math.hypot(e.clientX - this._fishRubState.lastX, e.clientY - this._fishRubState.lastY);
        this._fishRubState.lastX = e.clientX;
        this._fishRubState.lastY = e.clientY;
        this._fishRubState.accumDist += step;

        const nowMs = performance.now();
        if (nowMs - this._fishRubState.lastBubbleAt > 150 && this.creaturesMgr) {
          this._fishRubState.lastBubbleAt = nowMs;
          this.creaturesMgr.spawnHeartBubbles(rubInst.root.position, 2, true);
          rubInst.pettingAnimTimer = Math.max(rubInst.pettingAnimTimer || 0, 0.8);
        }
        if (this._fishRubState.accumDist >= 48) {
          this._fishRubState.active = false;
          this._fishRubState.inst = null;
          this._fishRubState.accumDist = 0;
          this.careCurrentCustomFish('pet');
        }
      });

      const endRub = () => {
        if (this._fishRubState) {
          this._fishRubState.active = false;
          this._fishRubState.inst = null;
          this._fishRubState.accumDist = 0;
        }
      };
      window.addEventListener('pointerup', endRub);
      window.addEventListener('pointercancel', endRub);
    }

    // 자주 접근하는 교감 HUD DOM 요소 1회 캐싱 (매 프레임 getElementById 호출 차단)
    this._fishHudEls = {
      swimBanner: document.getElementById('my-fish-swim-slim-banner'),
      swimBannerText: document.getElementById('my-fish-swim-slim-text'),
      petSub: document.getElementById('my-fish-pet-sub'),
      petBtn: document.getElementById('my-fish-care-pet-btn'),
      swimSub: document.getElementById('my-fish-swim-sub'),
      swimBtn: document.getElementById('my-fish-care-swim-btn')
    };

    this._syncMyCustomFish3DEntities();
    this._syncMyCustomFishBadgeUI();
  }

  _syncMyCustomFishBadgeUI() {
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    const badge = document.getElementById('sanctuary-fish-badge');
    if (badge) {
      badge.textContent = `${list.length}/5`;
    }
    const foodPill = document.getElementById('my-fish-food-pill');
    if (foodPill) {
      foodPill.textContent = `먹이 ${this.sanctuaryFoodCount || 0}`;
    }
  }

  _cycleAndApproachMySanctuaryFishOrCradle() {
    if (this.activeSpace !== 'my_sanctuary') {
      this.visitCoralSanctuary(false);
    }
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    const canNewEgg = this._canWelcomeNewEgg();

    if (list.length === 0) {
      this.approachClamCradle(true);
      return;
    }

    if (this.isSanctuaryFishObserveOpen) {
      if (this.selectedMyFishIndex === -1) {
        this.selectedMyFishIndex = 0;
      } else if (this.selectedMyFishIndex + 1 < list.length) {
        this.selectedMyFishIndex += 1;
      } else if (canNewEgg.allowed && (this.isLoggedInAccount() || list.length === 0)) {
        this.selectedMyFishIndex = -1;
      } else {
        this.closeMyFishLiveHUD(false);
        return;
      }
    } else if (this.selectedMyFishIndex < 0 || this.selectedMyFishIndex >= list.length) {
      this.selectedMyFishIndex = list.length - 1;
    }

    if (this.selectedMyFishIndex === -1) {
      this.approachClamCradle(true);
      return;
    }
    const targetFish = list[this.selectedMyFishIndex];
    if (!targetFish) {
      this.approachClamCradle(true);
      return;
    }
    if (targetFish.stage === 'egg' || targetFish.justHatchedOnCradle) {
      this.approachClamCradle(false);
    } else {
      this.approachSanctuaryFish(targetFish.id);
    }
  }

  _showGrowingFishBlocksNewEggToast(fish) {
    if (!fish) return;
    this.sound.ensureReady();
    this.sound.playPop();
    this.showToast('', '지금 키우고 있는 물고기가 성체로 다 자라면 새 알을 맞이할 수 있어요', '');
  }

  approachSanctuaryFish(fishId) {
    if (!fishId) return;
    const fIdx = (this.myCustomFishes || []).findIndex(f => f && f.id === fishId);
    if (fIdx < 0) return;
    const fish = this.myCustomFishes[fIdx];
    this.selectedMyFishIndex = fIdx;
    if (fish.stage === 'egg' || fish.justHatchedOnCradle) {
      this.approachClamCradle(false);
      return;
    }
    if (fish.habitat === 'public') {
      this.approachingSanctuaryFishId = null;
      this.approachingClamCradle = false;
      this.targetWalkPoint = null;
      this.openMyFishModal(false);
      return;
    }

    if (this.activeSpace === 'my_sanctuary' && this.waterState === 'land') {
      this.toggleDiveAction();
    } else if (this.activeSpace === 'my_sanctuary' && this.waterState === 'surface') {
      this.swimDepthOffset = -1.55;
      this._setWaterState('underwater');
    }

    const inst = this._sanctFishInstances.get(fish.id);
    this.approachingClamCradle = false;

    if (inst && inst.root && this.playerPos && this.world) {
      inst.aiState = 'hover';
      inst.aiTimer = 6.0;
      inst.observeAnchorX = inst.root.position.x;
      inst.observeAnchorY = inst.root.position.y;
      inst.observeAnchorZ = inst.root.position.z;
      inst.root.rotation.y = Math.atan2(this.playerPos.x - inst.root.position.x, this.playerPos.z - inst.root.position.z);

      const dx = inst.root.position.x - this.playerPos.x;
      const dz = inst.root.position.z - this.playerPos.z;
      const hDist = Math.hypot(dx, dz);

      if (hDist <= 3.3) {
        this.approachingSanctuaryFishId = null;
        this.targetWalkPoint = null;
        this._openSanctuaryFishObserveAtArrival(fish);
        return;
      }

      if (this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen) {
        this.closeMyFishLiveHUD(false);
      }
      this.approachingSanctuaryFishId = fish.id;
      this.targetWalkPoint = new window.THREE.Vector3(inst.root.position.x, inst.root.position.y, inst.root.position.z);
      return;
    }

    this.approachingSanctuaryFishId = null;
    this.targetWalkPoint = null;
    this._openSanctuaryFishObserveAtArrival(fish);
  }

  _setupTwoShotFishObservePose(fish) {
    if (!fish || fish.stage === 'egg' || fish.justHatchedOnCradle || fish.habitat === 'public' || !this.playerPos || !this.world || !this.controls) return;
    const inst = this._sanctFishInstances.get(fish.id);
    if (!inst || !inst.root) return;

    // 물고기 위치를 기준으로 내 캐릭터(화면 좌측)와 물고기(화면 우측)가 약 1.32m 거리에서 얼짱 대각선(Three-Quarter View)으로 마주보게 정렬!
    const fx = inst.root.position.x;
    const fz = inst.root.position.z;
    const gY = this.world._getRealmGroundHeight('my_sanctuary', fx, fz);
    const fy = Math.min(-0.88, Math.max(gY + 0.86, inst.root.position.y));
    inst.root.position.set(fx, fy, fz);
    inst.observeAnchorX = fx;
    inst.observeAnchorY = fy;
    inst.observeAnchorZ = fz;

    const baseAng = Math.atan2(fz, fx);
    const pairAxis = baseAng + Math.PI * 0.5;
    const sep = 1.32;
    const px = fx - Math.sin(pairAxis) * sep;
    const pz = fz - Math.cos(pairAxis) * sep;
    const pgY = this.world._getRealmGroundHeight('my_sanctuary', px, pz);
    const py = Math.min(-0.92, Math.max(pgY + 0.85, fy - 0.14));

    this.playerPos.set(px, py, pz);
    this.swimDepthOffset = py;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.targetWalkPoint = null;
    this.playerRotY = Math.atan2(fx - px, fz - pz);
    if (this.player && this.player.group) {
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerRotY;
    }
    inst.root.rotation.y = Math.atan2(px - fx, pz - fz);

    if (this.player && typeof this.player.setFishObserveMode === 'function') {
      const dy = fy - (py + 0.42);
      const pitch = Math.max(-0.32, Math.min(0.32, -dy * 0.35));
      this.player.setFishObserveMode(true, pitch);
    }

    // 카메라를 두 캐릭터의 중심점(Midpoint) 정면 사선으로 부드럽게 포커싱해 상단 62% 뷰포트 중앙에 투샷 연출
    const midX = (px + fx) * 0.5;
    const midY = (py + 0.36 + fy) * 0.5 - 0.16;
    const midZ = (pz + fz) * 0.5;
    const camTheta = pairAxis + Math.PI * 0.5;
    const isMob = this._isMobileLayout();
    const isAdult = fish.stage === 'adult';
    const camDist = isMob ? (isAdult ? 5.35 : 4.95) : (isAdult ? 3.55 : 3.25);
    this.controls.turntableMode = false;
    this.controls.target.set(midX, midY, midZ);
    this.controls.setOrbitState(camTheta, isMob ? 1.24 : 1.22, camDist, false);
  }

  _openSanctuaryFishObserveAtArrival(fish) {
    if (!fish) return;
    const fIdx = (this.myCustomFishes || []).findIndex(f => f && f.id === fish.id);
    if (fIdx >= 0) {
      this.selectedMyFishIndex = fIdx;
    }
    this.openMyFishModal(false);
  }

  _initMulseomStatueLikes() {
    if (typeof this.mulseomStatueLikes === 'number') return;
    let saved = 0;
    try {
      saved = Math.max(0, Math.floor(Number(localStorage.getItem('mulseom_statue_likes_v1')) || 0));
    } catch (e) {}
    this.mulseomStatueLikes = saved;
    const countEl = document.getElementById('mulseom-statue-like-count');
    if (countEl) countEl.textContent = String(this.mulseomStatueLikes);
  }

  triggerMulseomStatueLike(fromLocalTap = true, incomingTotal = null) {
    this._initMulseomStatueLikes();
    if (typeof incomingTotal === 'number' && Number.isFinite(incomingTotal)) {
      this.mulseomStatueLikes = Math.max(this.mulseomStatueLikes || 0, Math.floor(incomingTotal));
    } else {
      this.mulseomStatueLikes = Math.max(0, Math.floor(Number(this.mulseomStatueLikes) || 0)) + 1;
    }
    try {
      localStorage.setItem('mulseom_statue_likes_v1', String(this.mulseomStatueLikes));
    } catch (e) {}

    const countEl = document.getElementById('mulseom-statue-like-count');
    if (countEl) {
      countEl.textContent = String(this.mulseomStatueLikes);
    }
    const pillEl = this._statueLikePillEl || (this._statueLikePillEl = document.getElementById('mulseom-statue-like-pill'));
    if (pillEl) {
      pillEl.classList.remove('is-popping');
      void pillEl.offsetWidth;
      pillEl.classList.add('is-popping');
      clearTimeout(this._statuePillPopTimer);
      this._statuePillPopTimer = setTimeout(() => {
        if (pillEl) pillEl.classList.remove('is-popping');
      }, 180);
    }

    const sp = this.world && this.world.underwaterBubbleSpring;
    if (sp) {
      sp.pulseTimer = 0.55;
      const fxPos = { x: sp.x, y: sp.y + 3.1, z: sp.z };
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnHeartBubbles(fxPos, 8, true);
        this.creaturesMgr.spawnBubbleRing({ x: sp.x, y: sp.y + 2.4, z: sp.z }, false);
      }
      if (fromLocalTap && this.sound) {
        this.sound.ensureReady();
        this.sound.playFishTouch(fxPos);
      }
    }

    if (fromLocalTap) {
      if (this.player && !this.isLyingOnTowel && !this.isPlayerResting) {
        this.player.triggerHappy(1.2);
      }
      if (this.online && typeof this.online.sendSanctuaryFishLive === 'function') {
        this.online.sendSanctuaryFishLive({
          ownerName: '__mulseom_statue__',
          ownerId: '__mulseom_statue__',
          event: 'statue_like',
          fish: {
            id: 'statue_puffer',
            species: 'puffer',
            name: '물섬동상',
            stage: 'adult',
            likes: this.mulseomStatueLikes
          }
        });
      }
    }
  }

  approachClamCradle(preferNewEgg = false) {
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    const activeEggIdx = list.findIndex(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
    const growingFish = list.find(f => f && !f.justHatchedOnCradle && (f.stage === 'baby' || f.stage === 'youth'));

    if (growingFish && activeEggIdx < 0) {
      this._showGrowingFishBlocksNewEggToast(growingFish);
      return;
    }
    if (!this.isLoggedInAccount() && list.length >= 1 && activeEggIdx < 0) {
      if (!this.isSanctuaryFishObserveOpen) {
        this.selectedMyFishIndex = list.length - 1;
        this.openMyFishModal(false);
      }
      this._promptGuestLoginForFishInheritance('첫 물고기를 로그인해 저장하면 두 번째 알을 맞이할 수 있어요');
      return;
    }
    const check = this._canWelcomeNewEgg();
    if (activeEggIdx < 0 && !check.allowed) {
      if (check.fish) {
        this._showGrowingFishBlocksNewEggToast(check.fish);
      } else if (check.reason === 'full') {
        this.sound.ensureReady();
        this.sound.playPop();
        this.showToast('', '내 해변에 이미 5마리가 모두 살고 있어요', '성체 물고기를 바다로 독립시키면 새 알을 맞이할 수 있어요.');
      }
      return;
    }

    // 캐릭터가 이동해서 알을 가리지 않도록 어디서 누르든 즉시 제자리에서 알만 클로즈업
    this.approachingClamCradle = false;
    this.approachingSanctuaryFishId = null;
    this.targetWalkPoint = null;
    this._openClamCradleAtArrival(preferNewEgg);
  }

  _openClamCradleAtArrival(preferNewEgg = false) {
    this.approachingClamCradle = false;
    this.isObservingClamCradleEgg = true;
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    const activeEggIdx = list.findIndex(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
    if (activeEggIdx >= 0 && !preferNewEgg) {
      this.selectedMyFishIndex = activeEggIdx;
      this.openMyFishModal(false);
    } else if (!this.isLoggedInAccount() && list.length >= 1) {
      this.selectedMyFishIndex = list.length - 1;
      this.openMyFishModal(false);
      this._promptGuestLoginForFishInheritance('첫 물고기를 로그인해 저장하면 두 번째 알을 맞이할 수 있어요');
      return;
    } else if (this._canWelcomeNewEgg().allowed) {
      this.selectedMyFishIndex = -1;
      this.openMyFishModal(true);
    } else if (list.length > 0) {
      this.selectedMyFishIndex = list.length - 1;
      this.openMyFishModal(false);
    } else {
      this.openMyFishModal(true);
    }
    if (this.player && this.player.group) {
      this.player.group.visible = false;
    }
    if (this.playerLabel) {
      if (this.playerLabel.el) this.playerLabel.el.style.display = 'none';
      if (this.playerLabel.bubble) this.playerLabel.bubble.style.display = 'none';
    }
    this._focusCameraOnClamCradleEgg(false);
  }

  _focusCameraOnClamCradleEgg(zoomCloser = false) {
    const cradle = this.world && this.world.sanctuaryClamCradle;
    if (!cradle || !this.controls) return;
    this.controls.turntableMode = false;
    this.isObservingClamCradleEgg = true;

    // 알 클로즈업 중에는 내 캐릭터가 카메라와 알 사이를 가리지 않도록 숨김 유지
    if (this.player && this.player.group) {
      this.player.group.visible = false;
    }
    if (this.playerLabel) {
      if (this.playerLabel.el) this.playerLabel.el.style.display = 'none';
      if (this.playerLabel.bubble) this.playerLabel.bubble.style.display = 'none';
    }

    // 열린 조개 요람의 정면(cradle.root.rotation.y === 0.34 방향)에서 알만 깨끗하게 클로즈업
    const cradleFrontYaw = (cradle.root && typeof cradle.root.rotation.y === 'number')
      ? cradle.root.rotation.y
      : 0.34;
    const isMob = this._isMobileLayout();
    const targetPhi = zoomCloser ? (isMob ? 1.18 : 1.22) : (isMob ? 1.15 : 1.18);
    const camDist = zoomCloser ? (isMob ? 2.25 : 1.95) : (isMob ? 2.65 : 2.30);

    this.controls.target.set(cradle.x, cradle.y + 0.42, cradle.z);
    this.controls.setOrbitState(cradleFrontYaw, targetPhi, camDist, false);
  }

  _focusCameraForFishCustomizing(open, inst = null, keepRotation = false) {
    const THREE = window.THREE;
    if (!THREE || !this.camera || !this.controls) return;

    if (open && inst && inst.root) {
      this.controls.turntableMode = true;
      if (!keepRotation) {
        this.fishCustomPreviewRotY = 0.55;
        this.fishCustomPreviewRotX = 0.08;
        this.fishCustomZoomScale = 1.0;
        inst.root.position.y = Math.min(-1.08, Math.max(-2.15, inst.root.position.y));
      }
      inst.root.rotation.order = 'YXZ';
      inst.root.rotation.y = this.fishCustomPreviewRotY || 0.55;
      inst.root.rotation.x = typeof this.fishCustomPreviewRotX === 'number' ? this.fishCustomPreviewRotX : 0.08;
      inst.root.rotation.z = 0;

      const fishPos = inst.root.position;
      const zScale = Math.max(0.65, Math.min(1.85, this.fishCustomZoomScale || 1.0));
      const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
      const isAdultFish = Boolean(
        (curFish && curFish.stage === 'adult') ||
        (inst.root.userData && inst.root.userData.stage === 'adult')
      );

      if (this._isMobileLayout()) {
        const baseMobDist = isAdultFish ? 3.45 : 3.15;
        const mobDist = baseMobDist * zScale;
        const camPos = new THREE.Vector3(fishPos.x, fishPos.y + 0.24, fishPos.z + mobDist);
        const lookAtPos = new THREE.Vector3(fishPos.x, fishPos.y - 0.42, fishPos.z);
        this.camera.position.copy(camPos);
        this.camera.lookAt(lookAtPos);
      } else {
        const shiftRight = 0.44;
        const baseDeskDist = isAdultFish ? 2.28 : 2.02;
        const deskDist = baseDeskDist * zScale;
        const camPos = new THREE.Vector3(fishPos.x + shiftRight, fishPos.y + 0.18, fishPos.z + deskDist);
        const lookAtPos = new THREE.Vector3(fishPos.x + shiftRight, fishPos.y - 0.04, fishPos.z);
        this.camera.position.copy(camPos);
        this.camera.lookAt(lookAtPos);
      }
    } else {
      this.controls.turntableMode = false;
      if (inst && inst.root) {
        inst.root.rotation.x = 0;
        inst.root.rotation.z = 0;
      }
      const isMob = this._isMobileLayout();
      const dist = isMob ? 5.0 : 3.6;
      const targetPhi = isMob ? 1.24 : 1.20;
      let targetTheta = 0;
      if (inst && inst.root && this.playerPos) {
        this.controls.target.set(
          this.playerPos.x * 0.48 + inst.root.position.x * 0.52,
          (this.playerPos.y + 0.38) * 0.48 + inst.root.position.y * 0.52,
          this.playerPos.z * 0.48 + inst.root.position.z * 0.52
        );
        targetTheta = Math.atan2(this.playerPos.x - inst.root.position.x, this.playerPos.z - inst.root.position.z) + 0.55;
      } else if (this.playerPos) {
        this.controls.target.set(this.playerPos.x, this.playerPos.y + 0.80, this.playerPos.z);
      }
      this.controls.setOrbitState(targetTheta, targetPhi, dist, true);
      this.controls.update(0.016);
    }
  }

  openMyFishModal(preferNewEgg = false) {
    const obsPanel = document.getElementById('sanctuary-fish-observe-panel');
    const customDrawer = document.getElementById('sanctuary-fish-custom-drawer');
    if (!obsPanel) return;

    if (this.activeSpace !== 'my_sanctuary') {
      this.visitCoralSanctuary(false);
    }

    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    if (list.length === 0) {
      this.selectedMyFishIndex = -1;
    } else if (preferNewEgg && this._canWelcomeNewEgg().allowed && (this.isLoggedInAccount() || list.length === 0)) {
      this.selectedMyFishIndex = -1;
    } else if (this.selectedMyFishIndex < 0 || this.selectedMyFishIndex >= list.length) {
      this.selectedMyFishIndex = list.length - 1;
    }

    const hadPreview = Boolean(this.fishCustomPreviewOverrides);
    this.fishCustomPreviewOverrides = null;
    this.isFishCustomizingOpen = false;
    this.isSanctuaryFishObserveOpen = true;
    document.body.classList.remove('fish-custom-open');
    document.body.classList.add('fish-observe-open');
    if (hadPreview) {
      this._syncMyCustomFish3DEntities(true);
    }
    if (this.player && this.player.group && !this.isChillMode) {
      this.player.group.visible = true;
    }
    if (this.controls) {
      this.controls.turntableMode = false;
    }
    if (customDrawer) customDrawer.classList.add('hidden');
    obsPanel.classList.remove('hidden');

    const guestBox = document.getElementById('my-fish-guest-login-box');
    if (guestBox) {
      guestBox.classList.add('hidden');
    }

    const selFish = list[this.selectedMyFishIndex];
    if (!selFish || selFish.stage === 'egg' || selFish.justHatchedOnCradle || this.selectedMyFishIndex === -1) {
      this.isObservingClamCradleEgg = true;
      if (this.player && typeof this.player.setFishObserveMode === 'function') {
        this.player.setFishObserveMode(false, 0);
      }
      if (this.player && this.player.group) {
        this.player.group.visible = false;
      }
      if (this.playerLabel) {
        if (this.playerLabel.el) this.playerLabel.el.style.display = 'none';
        if (this.playerLabel.bubble) this.playerLabel.bubble.style.display = 'none';
      }
      this._focusCameraOnClamCradleEgg(Boolean(selFish && selFish.justHatchedOnCradle));
    } else if (selFish.habitat === 'public') {
      this.isObservingClamCradleEgg = false;
      if (!this.isFishCustomizingOpen && !this.isChillMode) {
        if (this.player && this.player.group) this.player.group.visible = true;
      }
      if (this.player && typeof this.player.setFishObserveMode === 'function') {
        this.player.setFishObserveMode(false, 0);
      }
    } else {
      this.isObservingClamCradleEgg = false;
      if (!this.isFishCustomizingOpen && !this.isChillMode) {
        if (this.player && this.player.group) this.player.group.visible = true;
      }
      this._setupTwoShotFishObservePose(selFish);
    }

    this._renderMyFishModal();
  }

  closeMyFishLiveHUD(playSound = false) {
    const hadPreview = Boolean(this.fishCustomPreviewOverrides);
    const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
    const inst = fish ? this._sanctFishInstances.get(fish.id) : null;
    const wasCustomizing = this.isFishCustomizingOpen;
    this.fishCustomPreviewOverrides = null;
    this.isSanctuaryFishObserveOpen = false;
    this.isObservingClamCradleEgg = false;
    this.isFishCustomizingOpen = false;
    if (this.world && this.world.sanctuaryClamCradle && this.world.sanctuaryClamCradle.root && !this._babySeaJumpAnim) {
      this.world.sanctuaryClamCradle.root.visible = true;
    }
    document.body.classList.remove('fish-custom-open');
    document.body.classList.remove('fish-observe-open');
    if (this.player && typeof this.player.setFishObserveMode === 'function') {
      this.player.setFishObserveMode(false, 0);
    }
    if (hadPreview) {
      this._syncMyCustomFish3DEntities(true);
    }
    if (this.player && this.player.group && !this.isChillMode) {
      this.player.group.visible = true;
    }
    if (wasCustomizing) {
      this._focusCameraForFishCustomizing(false, inst);
    } else if (this.controls) {
      this.controls.turntableMode = false;
    }
    if (this.world && typeof this.world.setClamCradleSpeciesPreview === 'function') {
      this.world.setClamCradleSpeciesPreview(null);
    }
    const obsPanel = document.getElementById('sanctuary-fish-observe-panel');
    const customDrawer = document.getElementById('sanctuary-fish-custom-drawer');
    const releaseModal = document.getElementById('my-fish-release-confirm-modal');
    if (obsPanel) {
      obsPanel.classList.remove('is-swimming-slim');
      obsPanel.classList.add('hidden');
    }
    if (customDrawer) customDrawer.classList.add('hidden');
    if (releaseModal) releaseModal.classList.add('hidden');
    if (playSound && this.sound) this.sound.playPop();
  }

  openFishCustomizingDrawer() {
    const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
    if (!fish || fish.stage === 'egg' || fish.justHatchedOnCradle || fish.habitat === 'public') return;
    this.sound.ensureReady();
    this.sound.playPop();

    if (this.activeSpace === 'my_sanctuary' && this.waterState === 'land') {
      this.toggleDiveAction();
    }

    if (fish.stage === 'baby') {
      this.activeMyFishCustomTab = 'color';
    } else if (fish.stage === 'youth' && this.activeMyFishCustomTab === 'adult') {
      this.activeMyFishCustomTab = 'youth';
    }

    this.isFishCustomizingOpen = true;
    this.isSanctuaryFishObserveOpen = false;
    this.approachingSanctuaryFishId = null;
    this.approachingClamCradle = false;
    this.targetWalkPoint = null;
    this.fishCustomPreviewOverrides = {
      fishId: fish.id,
      bodyColor: fish.bodyColor,
      finColor: fish.finColor,
      eyeStyle: fish.eyeStyle || 'sparkle',
      pattern: fish.pattern,
      finShape: fish.finShape,
      accessory: fish.accessory,
      aura: fish.aura
    };
    document.body.classList.add('fish-custom-open');
    document.body.classList.remove('fish-observe-open');
    if (this.player && this.player.group) {
      this.player.group.visible = false;
    }
    if (this.world && typeof this.world.setClamCradleSpeciesPreview === 'function') {
      this.world.setClamCradleSpeciesPreview(null);
    }

    const obsPanel = document.getElementById('sanctuary-fish-observe-panel');
    const customDrawer = document.getElementById('sanctuary-fish-custom-drawer');
    if (obsPanel) obsPanel.classList.add('hidden');
    if (customDrawer) customDrawer.classList.remove('hidden');

    const inst = this._sanctFishInstances.get(fish.id);
    if (inst && inst.root) {
      this._focusCameraForFishCustomizing(true, inst, false);
    }
    this._renderMyFishModal();
  }

  closeFishCustomizingDrawer(returnToObserve = true) {
    const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
    const inst = fish ? this._sanctFishInstances.get(fish.id) : null;
    this.isFishCustomizingOpen = false;
    this.fishCustomPreviewOverrides = null;
    document.body.classList.remove('fish-custom-open');
    this._syncMyCustomFish3DEntities(true);
    const updatedInst = fish ? this._sanctFishInstances.get(fish.id) : inst;
    if (this.player && this.player.group && !this.isChillMode) {
      this.player.group.visible = true;
    }
    this._focusCameraForFishCustomizing(false, updatedInst);
    const customDrawer = document.getElementById('sanctuary-fish-custom-drawer');
    if (customDrawer) customDrawer.classList.add('hidden');
    this.sound.playPop();
    if (returnToObserve) {
      this.openMyFishModal(false);
    }
  }

  _focusCameraOnSelectedSanctuaryFishOrCradle() {
    const fish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
    if (!fish || fish.stage === 'egg' || fish.justHatchedOnCradle || this.selectedMyFishIndex === -1) {
      this._focusCameraOnClamCradleEgg(Boolean(fish && fish.justHatchedOnCradle));
    }
  }

  _promptGuestLoginForFishInheritance(reasonTitle = '로그인하면 키운 물고기가 계정에 영구 저장돼요') {
    const guestBox = document.getElementById('my-fish-guest-login-box');
    if (guestBox) {
      const guestText = guestBox.querySelector('.sanct-guest-inline-text');
      if (guestText) {
        guestText.innerHTML = `<strong>${reasonTitle}</strong>`;
      }
      guestBox.classList.remove('hidden');
      guestBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    this.sound.ensureReady();
    this.sound.playPop();
    this.showToast(
      '',
      reasonTitle,
      ''
    );
  }

  welcomeNewCustomFishEgg(speciesId) {
    const check = this._canWelcomeNewEgg();
    if (!check.allowed) {
      this.sound.playPop();
      if (check.reason === 'full') {
        this.showToast('', '내 해변에 이미 5마리가 모두 살고 있어요', '성체 물고기를 바다로 독립시키면 새 알을 맞이할 수 있어요.');
      } else if (check.fish) {
        this._showGrowingFishBlocksNewEggToast(check.fish);
      }
      return;
    }
    if (!this.isLoggedInAccount() && this.myCustomFishes.length >= 1) {
      this._promptGuestLoginForFishInheritance('첫 물고기를 로그인해 저장하면 두 번째 알을 맞이할 수 있어요');
      return;
    }

    const meta = this._getMyFishSpeciesMeta(speciesId);
    const newFish = {
      id: `fish_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      species: meta.id,
      name: this._getDefaultBabyFishName(meta.id),
      stage: 'egg',
      growth: 0,
      eggWarmCount: 0,
      v2Growth: true,
      bodyColor: meta.defaultBodyColor,
      finColor: meta.defaultFinColor,
      eyeStyle: 'sparkle',
      pattern: 'none',
      finShape: 'basic',
      accessory: 'none',
      aura: 'none',
      wish: 'pet',
      habitat: 'sanctuary',
      publicMode: 'buddy',
      likes: 0,
      justHatchedOnCradle: false,
      createdAt: Date.now()
    };
    this.myCustomFishes.push(newFish);
    this.selectedMyFishIndex = this.myCustomFishes.length - 1;
    if (this.world && typeof this.world.setClamCradleSpeciesPreview === 'function') {
      this.world.setClamCradleSpeciesPreview(null);
    }
    this._syncMyCustomFish3DEntities(true);
    this._syncMyCustomFishBadgeUI();
    this._saveUserProfile();
    this._syncMySanctuaryToNeighborRegistry();
    this._broadcastSanctuaryFishLive('egg_adopt', newFish);
    this._focusCameraOnSelectedSanctuaryFishOrCradle();
    this._renderMyFishModal();

    this.sound.ensureReady();
    this.sound.playTreasureChime(this.playerPos);
    this.showToast(
      '',
      `요람에 '${meta.eggName}'을 맞이했어요`,
      '알을 3번 쓰다듬으면 아기 물고기로 부화해요.'
    );
  }

  warmCurrentEgg() {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish) return;
    if (fish.stage === 'baby' && fish.justHatchedOnCradle) {
      this.releaseHatchedBabyToSanctuarySea();
      return;
    }
    if (fish.stage !== 'egg') return;
    if (this._eggHatchingSeq) return;
    this.sound.ensureReady();

    if ((Number(fish.eggWarmCount) || 0) >= 3) {
      this.hatchCurrentEggOnCradle();
      return;
    }

    fish.eggWarmCount = Math.min(3, (Number(fish.eggWarmCount) || 0) + 1);
    fish.growth = Math.round((fish.eggWarmCount / 3) * 100);
    fish.v2Growth = true;

    if (this.creaturesMgr && this.world && this.world.sanctuaryClamCradle) {
      this.creaturesMgr.spawnHeartBubbles(this.world.sanctuaryClamCradle.root.position, 10, true);
    }
    if (this.player && typeof this.player.triggerFishInteract === 'function') {
      this.player.triggerFishInteract('pet', 1.5);
    }
    this._focusCameraOnClamCradleEgg(true);
    this.sound.playFishTouch(this.playerPos);
    this._syncMyCustomFish3DEntities(true);
    this._saveUserProfile();
    this._syncMySanctuaryToNeighborRegistry();
    this._broadcastSanctuaryFishLive('egg_warm', fish);
    this._renderMyFishModal();

    if (fish.eggWarmCount < 3) {
      this.showToast(
        '',
        `알을 따뜻하게 쓰다듬었어요 (${fish.growth}%)`,
        ''
      );
    } else {
      this.sound.playTreasureChime(this.playerPos);
      this.showToast(
        '',
        '알 부화 준비 완료',
        '하단의 아기 물고기 부화 버튼을 눌러주세요.'
      );
    }
  }

  hatchCurrentEggOnCradle() {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage !== 'egg' || this._eggHatchingSeq) return;
    this.sound.ensureReady();

    const cradle = this.world && this.world.sanctuaryClamCradle;
    this._focusCameraOnClamCradleEgg(true);
    if (cradle) {
      cradle.wobbleTimer = 1.3;
    }
    if (this.sound && typeof this.sound.playEggHatchSound === 'function') {
      this.sound.playEggHatchSound(cradle && cradle.root ? cradle.root.position : this.playerPos);
    } else if (this.sound) {
      this.sound.playTreasureChime(this.playerPos);
    }
    if (this.creaturesMgr && cradle && cradle.root) {
      this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 12, true);
    }
    this._eggHatchingSeq = {
      fishId: fish.id,
      remainSec: 1.22
    };
    this._broadcastSanctuaryFishLive('egg_hatch_start', fish);
    this._renderMyFishModal();
  }

  _completeEggHatchOnCradle(fish) {
    if (!fish) return;
    const meta = this._getMyFishSpeciesMeta(fish.species);
    fish.stage = 'baby';
    fish.growth = 0;
    fish.v2Growth = true;
    fish.justHatchedOnCradle = true;
    fish.wish = 'pet';
    fish.habitat = 'sanctuary';
    const defaultBabyName = this._getDefaultBabyFishName ? this._getDefaultBabyFishName(fish.species) : '';
    if (!fish.name || fish.name.length > 6 || fish.name.startsWith('아기') || fish.name === defaultBabyName) {
      fish.name = this._pickRandomCuteFishName('', fish.species);
    }
    const hatchInput = document.getElementById('my-fish-hatch-name-input');
    if (hatchInput) {
      hatchInput.value = fish.name;
    }
    if ((this.sanctuaryFoodCount || 0) < 1) {
      this.sanctuaryFoodCount = 1;
    }
    this.activeMyFishCustomTab = 'color';
    this._syncMyCustomFish3DEntities(true);

    const cradle = this.world && this.world.sanctuaryClamCradle;
    const cradleFrontYaw = (cradle && cradle.root && typeof cradle.root.rotation.y === 'number')
      ? cradle.root.rotation.y
      : 0.34;
    const hatchedInst = this._sanctFishInstances.get(fish.id);
    if (hatchedInst && hatchedInst.root && cradle) {
      hatchedInst.root.position.set(cradle.x, cradle.y + 0.52, cradle.z);
      // 갓 태어난 아기 물고기가 정면 카메라를 바라보며 방긋 인사하도록 회전
      hatchedInst.root.rotation.y = cradleFrontYaw;
      hatchedInst.pettingAnimTimer = 2.4;
      hatchedInst.excitedTimer = 3.0;
    }
    if (cradle && cradle.root) {
      this._spawnEvolutionLightPillarVFX(cradle.root.position);
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnBubbleRing(cradle.root.position, true);
        this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 22, true);
      }
    }
    if (this.player) {
      this.player.triggerHappy(2.4);
    }
    this._focusCameraOnClamCradleEgg(true);
    this._syncMyCustomFishBadgeUI();
    this._refreshBookTabCounts();
    this._saveUserProfile();
    this._syncMySanctuaryToNeighborRegistry();
    this._broadcastSanctuaryFishLive('egg_hatch_complete', fish);
    this._renderMyFishModal();
    this.showToast(
      '',
      `아기 ${meta.name}가 태어났어요`,
      '첫 이름을 지어주고 바다에 놓아주세요.'
    );
  }

  releaseHatchedBabyToSanctuarySea() {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage !== 'baby' || !fish.justHatchedOnCradle) return;

    const hatchInput = document.getElementById('my-fish-hatch-name-input');
    const rawName = (hatchInput ? hatchInput.value : '').trim().slice(0, 6);
    if (rawName) {
      const nameCheck = (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateName === 'function')
        ? window.Game.ChatFilter.validateName(rawName, 6)
        : {
            ok: !(window.Game && window.Game.ChatFilter && window.Game.ChatFilter.hasProfanity(rawName)),
            text: rawName,
            reason: '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.'
          };
      if (!nameCheck.ok) {
        this.sound.ensureReady();
        this.sound.playPop();
        this.showToast('🫧', '고운 이름을 지어 주세요', nameCheck.reason || '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.');
        if (hatchInput) hatchInput.focus();
        return;
      }
      if (nameCheck.text) {
        fish.name = nameCheck.text.slice(0, 6);
      }
    }
    if (!fish.name || fish.name.length > 6) {
      fish.name = (fish.name || this._getDefaultBabyFishName(fish.species)).slice(0, 6);
    }
    if (hatchInput && document.activeElement === hatchInput && typeof hatchInput.blur === 'function') {
      try { hatchInput.blur(); } catch (e) {}
    }

    fish.justHatchedOnCradle = false;
    this.isObservingClamCradleEgg = false;
    this.sound.ensureReady();
    this.sound.playPop();
    this.sound.playBubbleRing(this.playerPos);

    const THREE = window.THREE;
    const cradle = this.world && this.world.sanctuaryClamCradle;
    const hatchedInst = this._sanctFishInstances.get(fish.id);
    this.closeMyFishLiveHUD(false);

    if (hatchedInst && hatchedInst.root && cradle && THREE) {
      // ★ 핵심: 조개 요람의 거대한 보라색 상단 뚜껑이 등 뒤 카메라를 가리지 않도록 점프 연출 중 요람을 일시 숨김
      if (cradle.root) {
        cradle.root.visible = false;
      }
      if (this.player && this.player.group && !this.isChillMode) {
        this.player.group.visible = true;
      }

      const cAng = Math.atan2(cradle.z, cradle.x);
      const spawnR = 13.6;
      const sx = Math.cos(cAng) * spawnR;
      const sz = Math.sin(cAng) * spawnR;
      const gY = this.world._getRealmGroundHeight('my_sanctuary', sx, sz);
      const sy = Math.min(-1.12, Math.max(gY + 0.85, -1.52));
      const jumpDx = sx - cradle.x;
      const jumpDz = sz - cradle.z;
      const jumpYaw = Math.atan2(jumpDx, jumpDz);

      const startPos = new THREE.Vector3(
        cradle.x + Math.sin(jumpYaw) * 0.45,
        cradle.y + 0.58,
        cradle.z + Math.cos(jumpYaw) * 0.45
      );
      const endPos = new THREE.Vector3(sx, sy, sz);

      // 캐릭터는 카메라 시야를 절대 가리지 않도록 왼쪽 뒤편에 배치
      if (this.playerPos) {
        const sideAngle = jumpYaw - Math.PI * 0.65;
        const px = cradle.x + Math.sin(sideAngle) * 1.85;
        const pz = cradle.z + Math.cos(sideAngle) * 1.85;
        const py = this.world._getRealmGroundHeight('my_sanctuary', px, pz);
        this.playerPos.set(px, py, pz);
        this.playerVelX = 0;
        this.playerVelZ = 0;
        this.targetWalkPoint = null;
        this.playerRotY = jumpYaw;
        if (this.player && this.player.group) {
          this.player.group.position.copy(this.playerPos);
          this.player.group.rotation.y = jumpYaw;
        }
      }
      if (this.player) {
        this.player.triggerHappy(2.4);
      }

      hatchedInst.angle = cAng;
      hatchedInst.orbitR = spawnR;
      hatchedInst.aiState = 'hover';
      hatchedInst.aiTimer = 5.0;
      hatchedInst.observeAnchorX = sx;
      hatchedInst.observeAnchorY = sy;
      hatchedInst.observeAnchorZ = sz;
      hatchedInst.root.position.copy(startPos);
      hatchedInst.root.rotation.set(-0.32, jumpYaw, 0);

      // 조개 뚜껑이 숨겨진 상태에서 아기 물고기 등 뒤(behindTheta) 위쪽에서 바다를 향해 시원하게 내려다보는 구도
      if (this.controls) {
        const isMob = this._isMobileLayout();
        const behindTheta = jumpYaw + Math.PI;
        this.controls.turntableMode = false;
        this.controls.target.set(
          startPos.x + Math.sin(jumpYaw) * 0.85,
          startPos.y + 0.12,
          startPos.z + Math.cos(jumpYaw) * 0.85
        );
        this.controls.setOrbitState(behindTheta, isMob ? 1.04 : 1.08, isMob ? 3.25 : 2.75, false);
      }

      this._babySeaJumpAnim = {
        fishId: fish.id,
        fishName: fish.name,
        inst: hatchedInst,
        startPos,
        endPos,
        jumpYaw,
        splashTriggered: false,
        elapsed: 0,
        duration: 1.65
      };
    }

    this._syncMyCustomFishBadgeUI();
    this._saveUserProfile();
    this._syncMySanctuaryToNeighborRegistry();
    this._broadcastSanctuaryFishLive('baby_release', fish);
  }

  _applyCustomFishGrowthGain(fish, baseGain, actionType, actionLabel) {
    if (!fish || fish.stage === 'egg') return;
    const isWishMatch = fish.wish === actionType;
    const wishBonus = isWishMatch ? 5 : 0;
    const totalGain = baseGain + wishBonus;
    const prevGrowth = Number(fish.growth) || 0;
    const maxForStage = 100;
    fish.growth = Math.min(maxForStage, prevGrowth + totalGain);
    fish.v2Growth = true;

    const wishes = ['pet', 'feed', 'swim'];
    fish.wish = wishes[(wishes.indexOf(fish.wish) + 1) % wishes.length];

    this._syncMyCustomFishBadgeUI();
    this._saveUserProfile();
    this._renderMyFishModal();

    if (fish.stage === 'baby' && fish.growth >= 100) {
      this.showToast('', `'${fish.name}' 청년 진화 가능`, '하단의 청년으로 진화 버튼을 눌러주세요.');
    } else if (fish.stage === 'youth' && fish.growth >= 100) {
      this.showToast('', `'${fish.name}' 성체 진화 가능`, '하단의 성체로 진화 버튼을 눌러주세요.');
    } else {
      this.showToast('', `${fish.name} ${actionLabel} · 친밀도 +${totalGain}% (${fish.growth}%)`, '');
    }
  }

  _guidePlayerToNearestSanctuaryFoodOrb() {
    this.sound.ensureReady();
    this.sound.playPop();
    if (this.activeSpace !== 'my_sanctuary') {
      this.visitCoralSanctuary(false);
    }
    if (this.waterState !== 'underwater') {
      this.toggleDiveAction();
    }
    this.closeMyFishLiveHUD(false);

    let nearestOrb = null;
    let bestDist = Infinity;
    if (this.world && Array.isArray(this.world.sanctuaryFoodOrbs)) {
      for (let i = 0; i < this.world.sanctuaryFoodOrbs.length; i++) {
        const orb = this.world.sanctuaryFoodOrbs[i];
        if (!orb) continue;
        if (!orb.active) {
          orb.active = true;
          orb.respawnTimer = 0;
          if (orb.root) orb.root.visible = true;
        }
        const d = this.playerPos ? Math.hypot(orb.x - this.playerPos.x, orb.z - this.playerPos.z) : i;
        if (d < bestDist) {
          bestDist = d;
          nearestOrb = orb;
        }
      }
    }
    if (nearestOrb && window.THREE) {
      this.targetWalkPoint = new window.THREE.Vector3(nearestOrb.x, nearestOrb.baseY, nearestOrb.z);
      if (this.controls) {
        const ang = this.playerPos
          ? Math.atan2(this.playerPos.x - nearestOrb.x, this.playerPos.z - nearestOrb.z)
          : 0.4;
        this.controls.setOrbitState(ang, 1.22, this._isMobileLayout() ? 5.6 : 4.8, false);
      }
    }
    this.showToast('', '가까운 빛방울 먹이로 안내해요', '가까이 다가가 주운 뒤 물고기에게 먹여주세요.');
  }

  careCurrentCustomFish(actionType = 'pet') {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage === 'egg' || fish.justHatchedOnCradle || fish.habitat === 'public') return;
    this.sound.ensureReady();

    if ((fish.stage === 'baby' || fish.stage === 'youth') && (Number(fish.growth) || 0) >= 100) {
      this.evolveCurrentCustomFish();
      return;
    }

    if (this.activeSpace === 'my_sanctuary' && this.waterState === 'land') {
      this.toggleDiveAction();
    }

    const inst = this._sanctFishInstances.get(fish.id);
    const nowSec = performance.now() * 0.001;

    if (actionType === 'pet') {
      const remainCd = Math.ceil((this.fishPetCooldownUntil || 0) - nowSec);
      if (remainCd > 0) {
        this.sound.playPop();
        this.showToast('', `쓰다듬기 대기시간 ${remainCd}초`, '');
        return;
      }
      this.fishPetCooldownUntil = nowSec + 12.0;

      this._setupTwoShotFishObservePose(fish);
      if (inst && inst.root && this.playerPos) {
        inst.pettingAnimTimer = 2.2;
        inst.excitedTimer = 2.5;
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnHeartBubbles(inst.root.position, 14, true);
          if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
            this.creaturesMgr.spawnEmoteVFX('heart', inst.root.position, this.playerRotY || 0, true);
          }
        }
      }
      this.sound.playFishTouch(this.playerPos);
      if (this.player) {
        if (typeof this.player.triggerFishInteract === 'function') {
          this.player.triggerFishInteract('pet', 2.1);
        } else {
          this.player.triggerWave(1.8);
        }
      }
      this._applyCustomFishGrowthGain(fish, 8, 'pet', '쓰다듬기');
      return;
    }

    if (actionType === 'feed') {
      if ((this.sanctuaryFoodCount || 0) <= 0) {
        this._guidePlayerToNearestSanctuaryFoodOrb();
        return;
      }
      this.sanctuaryFoodCount = Math.max(0, (this.sanctuaryFoodCount || 0) - 1);

      this._setupTwoShotFishObservePose(fish);
      if (inst && inst.root && this.playerPos && this.world) {
        inst.eatingAnimTimer = 2.0;
        inst.excitedTimer = 2.6;
        this._spawnLive3DFeedingOrbArc(this.playerPos, inst.root.position);
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnHeartBubbles(inst.root.position, 16, true);
        }
      }
      this.sound.playTreasureChime(this.playerPos);
      if (this.player) {
        if (typeof this.player.triggerFishInteract === 'function') {
          this.player.triggerFishInteract('feed', 2.0);
        } else {
          this.player.triggerHappy(1.8);
        }
      }
      this._applyCustomFishGrowthGain(fish, 12, 'feed', '먹이주기');
      return;
    }

    if (actionType === 'swim') {
      if (this.sanctuarySwimWithFishSession) {
        this.sound.playPop();
        this.showToast('', `'${fish.name}'와 함께 수영 중이에요 (${Math.ceil(this.sanctuarySwimWithFishSession.remainSec)}초)`, '');
        return;
      }
      this._startSwimWithSanctuaryCustomFish(fish);
      this.sound.playBubbleRing(this.playerPos);
      if (inst && inst.root && this.creaturesMgr) {
        this.creaturesMgr.spawnBubbleRing(inst.root.position, false);
      }
      this._renderMyFishModal();
      this.showToast('', `'${fish.name}'와 물방울 고리 수영을 시작해요`, '');
    }
  }

  _spawnLive3DFeedingOrbArc(fromPos, toPos) {
    const THREE = window.THREE;
    if (!THREE || !this.scene || !fromPos || !toPos) return;
    if (this._activeFeedingOrb && this._activeFeedingOrb.mesh) {
      this.scene.remove(this._activeFeedingOrb.mesh);
      if (this.world && typeof this.world.disposeCustomFishMesh === 'function') {
        this.world.disposeCustomFishMesh(this._activeFeedingOrb.mesh);
      }
      this._activeFeedingOrb = null;
    }
    const orbGroup = new THREE.Group();
    const sGeo = (this.world && this.world._sharedCustomFishGeos && this.world._sharedCustomFishGeos.unitSphere8)
      ? this.world._sharedCustomFishGeos.unitSphere8
      : new THREE.SphereGeometry(1, 10, 8);
    const core = new THREE.Mesh(
      sGeo,
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    core.scale.setScalar(0.14);
    const halo = new THREE.Mesh(
      sGeo,
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.48, depthWrite: false })
    );
    halo.scale.setScalar(0.25);
    orbGroup.add(core, halo);
    const startVec = new THREE.Vector3(
      fromPos.x + Math.sin(this.playerRotY || 0) * 0.42,
      (fromPos.y || -1.2) + 0.42,
      fromPos.z + Math.cos(this.playerRotY || 0) * 0.42
    );
    orbGroup.position.copy(startVec);
    this.scene.add(orbGroup);
    this._activeFeedingOrb = {
      mesh: orbGroup,
      start: startVec,
      end: new THREE.Vector3(toPos.x, toPos.y + 0.08, toPos.z),
      elapsed: 0,
      duration: 0.50
    };
  }

  _clearSanctuarySwimBubbleRings() {
    if (!Array.isArray(this._sanctSwimBubbleRings)) return;
    for (let i = 0; i < this._sanctSwimBubbleRings.length; i++) {
      const r = this._sanctSwimBubbleRings[i];
      if (r && r.mesh) {
        if (this.scene) this.scene.remove(r.mesh);
        if (this.world && typeof this.world.disposeCustomFishMesh === 'function') {
          this.world.disposeCustomFishMesh(r.mesh);
        }
      }
    }
    this._sanctSwimBubbleRings = [];
  }

  _startSwimWithSanctuaryCustomFish(fish) {
    if (!fish) return;
    const THREE = window.THREE;
    if (this.activeSpace === 'my_sanctuary' && this.waterState !== 'underwater') {
      this.swimDepthOffset = -1.65;
      this._setWaterState('underwater');
    }
    const startAng = this.playerPos ? Math.atan2(this.playerPos.z, this.playerPos.x) : 0.78;
    const prevStyle = (this.player && this.player.swimStyle) ? this.player.swimStyle : 'breaststroke';
    if (this.player) {
      this.player.setSwimStyle('dolphin', false);
      if (typeof this.player.triggerFishInteract === 'function') {
        this.player.triggerFishInteract('swim', 6.0);
      }
    }

    // 전방 수중 궤도를 따라 통과할 대형 3D 물방울 고리(Bubble Ring) 3개 생성! (Light-independent MeshBasicMaterial로 셰이더 부하 0)
    this._clearSanctuarySwimBubbleRings();
    this._sanctSwimBubbleRings = [];
    if (THREE && this.scene && this.world) {
      const baseR = this.playerPos ? Math.max(12.6, Math.min(15.2, Math.hypot(this.playerPos.x, this.playerPos.z))) : 13.6;
      const ringGeo = new THREE.TorusGeometry(0.76, 0.065, 12, 28);
      for (let i = 0; i < 3; i++) {
        const rAng = startAng + (i + 1) * 0.14;
        const rx = Math.cos(rAng) * baseR;
        const rz = Math.sin(rAng) * baseR;
        const gY = this.world._getRealmGroundHeight('my_sanctuary', rx, rz);
        const ry = Math.min(-0.95, Math.max(gY + 0.92, -1.48));
        const ringMat = new THREE.MeshBasicMaterial({
          color: i === 1 ? '#fbcfe8' : '#7dd3fc',
          transparent: true,
          opacity: 0.78
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.set(rx, ry, rz);
        ringMesh.rotation.y = rAng + Math.PI * 0.5;
        this.scene.add(ringMesh);
        this._sanctSwimBubbleRings.push({
          mesh: ringMesh,
          mat: ringMat,
          passed: false,
          ang: rAng,
          radius: baseR
        });
      }
    }

    this.sanctuarySwimWithFishSession = {
      fishId: fish.id,
      remainSec: 6.0,
      totalSec: 6.0,
      swimAngle: startAng,
      orbitR: this.playerPos ? Math.max(12.6, Math.min(15.2, Math.hypot(this.playerPos.x, this.playerPos.z))) : 13.6,
      prevSwimStyle: prevStyle
    };
  }

  _spawnEvolutionLightPillarVFX(pos) {
    const THREE = window.THREE;
    if (!THREE || !this.scene || !pos) return;
    if (this._activeEvoPillar && this._activeEvoPillar.group) {
      this.scene.remove(this._activeEvoPillar.group);
      if (this.world && typeof this.world.disposeCustomFishMesh === 'function') {
        this.world.disposeCustomFishMesh(this._activeEvoPillar.group);
      }
      this._activeEvoPillar = null;
    }
    const group = new THREE.Group();
    group.position.copy(pos);

    const beamGeo = new THREE.CylinderGeometry(0.65, 0.95, 4.2, 24, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 0.6;
    group.add(beam);

    const ringGeo = new THREE.TorusGeometry(0.82, 0.045, 12, 32);
    ringGeo.rotateX(Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    const ring2 = new THREE.Mesh(ringGeo, ringMat.clone());
    group.add(ring1, ring2);

    this.scene.add(group);
    this._activeEvoPillar = {
      group,
      beamMat,
      ring1,
      ring2,
      elapsed: 0,
      duration: 2.2
    };
  }

  evolveCurrentCustomFish() {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish) return;
    const meta = this._getMyFishSpeciesMeta(fish.species);

    // 1) 알 단계 -> 요람 위 아기 물고기로 2단계 탄생 연출!
    if (fish.stage === 'egg' && ((Number(fish.eggWarmCount) || 0) >= 3 || (Number(fish.growth) || 0) >= 100)) {
      this.hatchCurrentEggOnCradle();
      return;
    }

    // 2) 1단계 아기 물고기 -> 2단계 청년 물고기로 진화 + [무늬 · 지느러미 NEW] 탭 개방! (비회원도 첫 1마리는 막힘없이 진화 허용)
    if (fish.stage === 'baby' && (Number(fish.growth) || 0) >= 100) {
      fish.stage = 'youth';
      fish.growth = 0;
      fish.v2Growth = true;
      this.activeMyFishCustomTab = 'youth';
      this._newlyUnlockedYouthTab = true;
      this._syncMyCustomFish3DEntities(true);
      this._syncMyCustomFishBadgeUI();
      this._refreshBookTabCounts();
      this._saveUserProfile();
      this._syncMySanctuaryToNeighborRegistry();
      this._broadcastSanctuaryFishLive('fish_evolve', fish);
      this._renderMyFishModal();

      const inst = this._sanctFishInstances.get(fish.id);
      if (inst && inst.root) {
        inst.evolvingAnimTimer = 2.3;
        inst.pettingAnimTimer = 2.2;
        this._spawnEvolutionLightPillarVFX(inst.root.position);
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
          this.creaturesMgr.spawnHeartBubbles(inst.root.position, 20, true);
          if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
            this.creaturesMgr.spawnEmoteVFX('heart', inst.root.position, this.playerRotY || 0, true);
          }
        }
      }
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
      if (this.player) {
        if (typeof this.player.triggerFishInteract === 'function') {
          this.player.triggerFishInteract('evolve', 2.4);
        } else {
          this.player.triggerWave(2.2);
        }
      }
      this.showToast(
        '',
        '2단계 청년 진화 완료 · 무늬·꼬리 꾸미기 열림',
        ''
      );
      return;
    }

    // 3) 2단계 청년 물고기 -> 3단계 성체 물고기로 완성 진화 + [장식 · 오라 NEW] 탭 개방! (비회원도 첫 1마리는 성체까지 진화 및 1~3단계 꾸미기 전체 체험 허용)
    if (fish.stage === 'youth' && (Number(fish.growth) || 0) >= 100) {
      fish.stage = 'adult';
      fish.growth = 100;
      fish.v2Growth = true;
      fish.habitat = 'sanctuary';
      fish.publicMode = 'buddy';
      this.activeMyFishCustomTab = 'adult';
      this._newlyUnlockedAdultTab = true;
      this._syncMyCustomFish3DEntities(true);
      this._syncMyCustomFishBadgeUI();
      this._syncActiveBuddyChipUI();
      this._refreshBookTabCounts();
      this._saveUserProfile();
      this._syncMySanctuaryToNeighborRegistry();
      this._broadcastSanctuaryFishLive('fish_evolve', fish);
      this._renderMyFishModal();

      const inst = this._sanctFishInstances.get(fish.id);
      if (inst && inst.root) {
        inst.evolvingAnimTimer = 2.5;
        inst.pettingAnimTimer = 2.4;
        this._spawnEvolutionLightPillarVFX(inst.root.position);
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
          this.creaturesMgr.spawnHeartBubbles(inst.root.position, 24, true);
          if (typeof this.creaturesMgr.spawnEmoteVFX === 'function') {
            this.creaturesMgr.spawnEmoteVFX('heart', inst.root.position, this.playerRotY || 0, true);
          }
        }
      }
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
      if (this.player) {
        if (typeof this.player.triggerFishInteract === 'function') {
          this.player.triggerFishInteract('evolve', 2.6);
        } else {
          this.player.triggerWave(2.5);
        }
      }
      if (!this.isLoggedInAccount()) {
        this.showToast(
          '',
          '3단계 성체 진화 완료 · 장식·오라 꾸미기 열림',
          '로그인하면 키운 물고기가 계정에 영구 저장돼요.'
        );
      } else {
        this.showToast(
          '',
          '3단계 성체 진화 완료 · 장식·오라 및 메인 해변 외출 열림',
          ''
        );
      }
    }
  }

  saveCurrentCustomFishName(silentIfUnchanged = false) {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage === 'egg') return false;
    const input = document.getElementById('my-fish-name-input');
    const raw = (input ? input.value : '').trim().slice(0, 6);
    if (!raw) {
      if (!silentIfUnchanged) {
        this.sound.playPop();
        this.showToast('', '물고기 이름을 입력해 주세요 (최대 6자)', '');
      }
      return false;
    }
    const nameCheck = (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateName === 'function')
      ? window.Game.ChatFilter.validateName(raw, 6)
      : {
          ok: !(window.Game && window.Game.ChatFilter && window.Game.ChatFilter.hasProfanity(raw)),
          text: raw,
          reason: '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.'
        };
    if (!nameCheck.ok) {
      if (input) {
        input.value = fish.name || '';
        input.focus();
      }
      this.sound.playPop();
      this.showToast('🫧', '고운 이름을 지어 주세요', nameCheck.reason || '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.');
      return false;
    }
    const clean = (nameCheck.text || raw).slice(0, 6);
    if (silentIfUnchanged && fish.name === clean) return false;

    fish.name = clean;
    if (input) {
      input.value = clean;
      if (document.activeElement === input && typeof input.blur === 'function') {
        try { input.blur(); } catch (e) {}
      }
    }
    this._syncMyCustomFish3DEntities(false);
    this._syncActiveBuddyChipUI();
    this._saveUserProfile(true);
    this._syncMyOnlineProfile();
    this._broadcastSanctuaryFishLive('sync', fish);
    this._renderMyFishModal();
    if (!silentIfUnchanged) {
      this.sound.playTreasureChime(this.playerPos);
      this.showToast('', `이름을 '${clean}'로 변경했어요`, '');
    }
    return true;
  }

  toggleCurrentCustomFishOuting() {
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish) return;
    if (!this.isLoggedInAccount()) {
      this._promptGuestLoginForFishInheritance('로그인하면 다 키운 물고기를 메인 해변에 데리고 나갈 수 있어요');
      return;
    }
    if (fish.stage !== 'adult') {
      this.sound.playPop();
      this.showToast('', '성체로 다 자라면 메인 해변에 보낼 수 있어요', '');
      return;
    }
    if (fish.habitat === 'public') {
      this.sound.playPop();
      this.setCustomFishHabitat(fish, 'sanctuary', 'buddy');
      this.showToast('', `'${fish.name}'를 내 해변으로 불렀어요`, '');
    } else {
      this.sound.playTreasureChime(this.playerPos);
      this.setCustomFishHabitat(fish, 'public', 'buddy');
      this.showToast('', `'${fish.name}'를 메인 해변으로 보냈어요`, '');
    }
  }

  releaseCurrentCustomFishToOcean() {
    if (!this.isLoggedInAccount()) {
      this._promptGuestLoginForFishInheritance('로그인해 저장하면 물고기를 도감에 남기고 독립시킬 수 있어요');
      return;
    }
    if (this.activeSpace !== 'my_sanctuary') {
      this.sound.playPop();
      this.showToast('', '바다로 독립시키기는 내 해변에서만 할 수 있어요', '');
      return;
    }
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage !== 'adult' || fish.habitat === 'public') return;
    this.sound.ensureReady();
    this.sound.playPop();

    const modal = document.getElementById('my-fish-release-confirm-modal');
    const titleEl = document.getElementById('my-fish-release-modal-title');
    const descEl = document.getElementById('my-fish-release-modal-desc');
    if (titleEl) {
      titleEl.textContent = `'${fish.name}'를 바다로 독립시킬까요?`;
    }
    if (descEl) {
      descEl.innerHTML = `내 해변(현재 <strong>${(this.myCustomFishes || []).length}/5마리</strong>)에서 떠나 빈자리가 생기며,<br><strong>바다 생물 도감 [내 물고기]</strong>에 영원히 남습니다.`;
    }
    if (modal) {
      modal.classList.remove('hidden');
    }
  }

  _confirmReleaseCurrentCustomFishToOcean() {
    const modal = document.getElementById('my-fish-release-confirm-modal');
    if (modal) modal.classList.add('hidden');
    if (!this.isLoggedInAccount()) {
      this._promptGuestLoginForFishInheritance('로그인해 저장하면 물고기를 도감에 남기고 독립시킬 수 있어요');
      return;
    }
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (!fish || fish.stage !== 'adult' || this._farewellFishAnim) return;

    const farewellName = fish.name;
    const farewellId = fish.id;
    const inst = this._sanctFishInstances.get(farewellId);
    const obsPanel = document.getElementById('sanctuary-fish-observe-panel');
    if (obsPanel) obsPanel.classList.add('hidden');

    this._setupTwoShotFishObservePose(fish);
    if (this.controls) {
      const isMob = this._isMobileLayout();
      this.controls.setOrbitState(this.controls.targetTheta || 0.8, isMob ? 1.2 : 1.18, isMob ? 4.8 : 4.2, false);
    }

    this.sound.ensureReady();
    this.sound.playTreasureChime(this.playerPos);
    if (this.player) {
      if (typeof this.player.setFishObserveMode === 'function') {
        this.player.setFishObserveMode(false, 0);
      }
      if (typeof this.player.triggerFarewellCry === 'function') {
        this.player.triggerFarewellCry(6.2);
      } else {
        this.player.triggerWave(5.5);
      }
    }
    if (this.playerLabel) {
      this.showSpeechBubble(
        this.playerLabel,
        `고마웠어 '${farewellName}', 넓은 바다에서도 행복해!`,
        6.0
      );
    }

    if (inst && inst.root) {
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
        this.creaturesMgr.spawnHeartBubbles(inst.root.position, 22, true);
      }
      const outAngle = Math.atan2(inst.root.position.z, inst.root.position.x);
      this._farewellFishAnim = {
        fishId: farewellId,
        fishName: farewellName,
        inst,
        elapsed: 0,
        duration: 6.5,
        startPos: inst.root.position.clone(),
        outDirX: Math.cos(outAngle),
        outDirZ: Math.sin(outAngle),
        outYaw: Math.atan2(Math.cos(outAngle), Math.sin(outAngle)),
        lookBackHeartSent: false
      };
      return;
    }

    this._finalizeReleasedCustomFish(farewellId, farewellName);
  }

  _finalizeReleasedCustomFish(fishId, fishName) {
    if (this.activeOutingFishId === fishId) {
      this.activeOutingFishId = '';
    }
    this._removeMyFishFromPublicOceanRegistry(fishId);
    const idx = (this.myCustomFishes || []).findIndex(f => f && f.id === fishId);
    if (idx >= 0) {
      const [releasedFish] = this.myCustomFishes.splice(idx, 1);
      if (releasedFish) {
        if (!Array.isArray(this.releasedCustomFishes)) {
          this.releasedCustomFishes = [];
        }
        this.releasedCustomFishes.unshift({
          ...releasedFish,
          stage: 'adult',
          growth: 100,
          habitat: 'ocean',
          releasedAt: Date.now()
        });
        if (this.releasedCustomFishes.length > 30) {
          this.releasedCustomFishes.length = 30;
        }
      }
    }
    this.selectedMyFishIndex = this.myCustomFishes.length > 0 ? this.myCustomFishes.length - 1 : -1;
    this._syncMyCustomFish3DEntities(true);
    this._syncMyCustomFishBadgeUI();
    this._syncActiveBuddyChipUI();
    this._refreshBookTabCounts();
    this._saveUserProfile();
    this._syncMyOnlineProfile();
    this._broadcastSanctuaryFishLive('sync', null);
    this.closeMyFishLiveHUD(false);
    this.showToast(
      '',
      `'${fishName}'가 넓은 바다로 독립했어요`,
      '도감 [내 물고기] 탭에 영구 기록되었어요.'
    );
  }

  handleSaveOrOutingCustomFishClick() {
    const nameInput = document.getElementById('my-fish-name-input');
    const rawTypedName = (nameInput ? nameInput.value : '').trim().slice(0, 6);
    if (rawTypedName && window.Game && window.Game.ChatFilter) {
      const nameCheck = typeof window.Game.ChatFilter.validateName === 'function'
        ? window.Game.ChatFilter.validateName(rawTypedName, 6)
        : {
            ok: !window.Game.ChatFilter.hasProfanity(rawTypedName),
            reason: '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.'
          };
      if (!nameCheck.ok) {
        const curFish = this.myCustomFishes[this.selectedMyFishIndex];
        if (nameInput) {
          nameInput.value = (curFish && curFish.name) || '';
          nameInput.focus();
        }
        this.sound.playPop();
        this.showToast('🫧', '고운 이름을 지어 주세요', nameCheck.reason || '욕설·음담패설·부적절한 은어는 물고기 이름으로 쓸 수 없어요.');
        return;
      }
    }
    this.saveCurrentCustomFishName(true);
    const fish = this.myCustomFishes[this.selectedMyFishIndex];
    if (fish && this.fishCustomPreviewOverrides && this.fishCustomPreviewOverrides.fishId === fish.id) {
      const ov = this.fishCustomPreviewOverrides;
      if (ov.bodyColor) fish.bodyColor = ov.bodyColor;
      if (ov.finColor) fish.finColor = ov.finColor;
      if (ov.eyeStyle) fish.eyeStyle = ov.eyeStyle;
      if (ov.pattern) fish.pattern = ov.pattern;
      if (ov.finShape) fish.finShape = ov.finShape;
      if (ov.accessory) fish.accessory = ov.accessory;
      if (ov.aura) fish.aura = ov.aura;
    }
    if (!this.isLoggedInAccount()) {
      this._saveUserProfile(false);
      this.closeFishCustomizingDrawer(true);
      this._promptGuestLoginForFishInheritance('로그인하면 꾸민 물고기가 계정에 영구 저장돼요');
      return;
    }
    this._saveUserProfile(true);
    this._syncMyOnlineProfile();
    this._broadcastSanctuaryFishLive('sync', fish);
    const flushAuth = this._cloudAuth();
    if (flushAuth && typeof flushAuth.flush === 'function') {
      flushAuth.flush(false);
    }
    this.sound.playTreasureChime(this.playerPos);
    this.closeFishCustomizingDrawer(true);
    this.showToast('', `'${fish ? fish.name : '내 물고기'}' 꾸미기를 저장했어요`, '');
  }

  _getMyFishItemSvgThumb(category, item, fish) {
    const id = item ? item.id : '';
    const bodyCol = (this.fishCustomPreviewOverrides && this.fishCustomPreviewOverrides.bodyColor) || (fish && fish.bodyColor) || '#38bdf8';
    const finCol = (this.fishCustomPreviewOverrides && this.fishCustomPreviewOverrides.finColor) || (fish && fish.finColor) || '#facc15';
    const uid = `${category}_${String(id).replace(/[^a-zA-Z0-9]/g, '')}`;

    if (category === 'eyeStyle') {
      if (id === 'smile') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="22" rx="18" ry="13.5" fill="${bodyCol}" opacity="0.28"/>
          <path d="M9 21 Q15 13 21 21" fill="none" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M27 21 Q33 13 39 21" fill="none" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
          <ellipse cx="10" cy="26" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.72"/>
          <ellipse cx="38" cy="26" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.72"/>
          <path d="M20 27 Q24 31 28 27" fill="none" stroke="#1e293b" stroke-width="2.1" stroke-linecap="round"/>
        </svg>`;
      }
      if (id === 'boba') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="22" rx="18" ry="13.5" fill="${bodyCol}" opacity="0.28"/>
          <circle cx="15.5" cy="20" r="6.2" fill="#0f172a" stroke="#ffffff" stroke-width="1.4"/>
          <circle cx="32.5" cy="20" r="6.2" fill="#0f172a" stroke="#ffffff" stroke-width="1.4"/>
          <circle cx="13.8" cy="17.8" r="2.1" fill="#ffffff"/>
          <circle cx="30.8" cy="17.8" r="2.1" fill="#ffffff"/>
          <ellipse cx="9.5" cy="26.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.75"/>
          <ellipse cx="38.5" cy="26.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.75"/>
        </svg>`;
      }
      if (id === 'heart') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="22" rx="18" ry="13.5" fill="${bodyCol}" opacity="0.28"/>
          <circle cx="15.5" cy="20" r="5.6" fill="#1e1b4b"/>
          <circle cx="32.5" cy="20" r="5.6" fill="#1e1b4b"/>
          <path d="M15.5 23.5 C15.5 23.5 11.5 20.5 11.5 18 C11.5 16.5 13 15.6 14.3 16.5 C15 17 15.5 17.6 15.5 17.6 C15.5 17.6 16 17 16.7 16.5 C18 15.6 19.5 16.5 19.5 18 C19.5 20.5 15.5 23.5 15.5 23.5 Z" fill="#fb7185"/>
          <path d="M32.5 23.5 C32.5 23.5 28.5 20.5 28.5 18 C28.5 16.5 30 15.6 31.3 16.5 C32 17 32.5 17.6 32.5 17.6 C32.5 17.6 33 17 33.7 16.5 C35 15.6 36.5 16.5 36.5 18 C36.5 20.5 32.5 23.5 32.5 23.5 Z" fill="#fb7185"/>
          <ellipse cx="10" cy="26.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.75"/>
          <ellipse cx="38" cy="26.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.75"/>
        </svg>`;
      }
      if (id === 'dreamy') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="22" rx="18" ry="13.5" fill="${bodyCol}" opacity="0.28"/>
          <circle cx="15.5" cy="20.5" r="5.4" fill="#1e1b4b"/>
          <circle cx="32.5" cy="20.5" r="5.4" fill="#1e1b4b"/>
          <path d="M9.8 18.5 Q15.5 15 21.2 18.5 Z" fill="${bodyCol}"/>
          <path d="M26.8 18.5 Q32.5 15 38.2 18.5 Z" fill="${bodyCol}"/>
          <line x1="9.8" y1="18.5" x2="21.2" y2="18.5" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="26.8" y1="18.5" x2="38.2" y2="18.5" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="14.2" cy="21" r="1.6" fill="#ffffff"/>
          <circle cx="31.2" cy="21" r="1.6" fill="#ffffff"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <ellipse cx="24" cy="22" rx="18" ry="13.5" fill="${bodyCol}" opacity="0.28"/>
        <circle cx="15.5" cy="20" r="5.8" fill="#0f172a"/>
        <circle cx="32.5" cy="20" r="5.8" fill="#0f172a"/>
        <circle cx="13.8" cy="17.8" r="2.2" fill="#ffffff"/>
        <circle cx="17.4" cy="22.1" r="1.1" fill="#7dd3fc"/>
        <circle cx="30.8" cy="17.8" r="2.2" fill="#ffffff"/>
        <circle cx="34.4" cy="22.1" r="1.1" fill="#7dd3fc"/>
        <ellipse cx="10" cy="26.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.75"/>
        <ellipse cx="38" cy="26.5" rx="3.4" ry="1.9" fill="#fb7185" opacity="0.75"/>
      </svg>`;
    }

    if (category === 'pattern') {
      let patOverlay = '';
      if (id === 'stripes') {
        patOverlay = `
          <path d="M16 12 Q18 22 16 32" stroke="#ffffff" stroke-width="3.0" stroke-linecap="round" fill="none" opacity="0.88"/>
          <path d="M22.5 11.5 Q24.5 22 22.5 32.5" stroke="#fde047" stroke-width="2.8" stroke-linecap="round" fill="none"/>
          <path d="M28.5 13 Q30.2 22 28.5 31" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" fill="none" opacity="0.88"/>
        `;
      } else if (id === 'lightning') {
        patOverlay = `
          <path d="M11 19 Q18 13 24 19 T35 19" fill="none" stroke="#99f6e4" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M12 25 Q19 19 25 25 T34 25" fill="none" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>
        `;
      } else if (id === 'dots') {
        patOverlay = `
          <circle cx="17" cy="18" r="2.7" fill="#ffffff" opacity="0.92"/>
          <circle cx="24" cy="16" r="2.2" fill="#fde047" opacity="0.95"/>
          <circle cx="21" cy="25" r="2.9" fill="#fbcfe8" opacity="0.95"/>
          <circle cx="28" cy="22.5" r="2.3" fill="#ffffff" opacity="0.92"/>
          <circle cx="15" cy="26.5" r="1.9" fill="#bae6fd" opacity="0.92"/>
        `;
      } else if (id === 'constellation') {
        patOverlay = `
          <polyline points="14,25 20,16 26,23 31,15" fill="none" stroke="#fef08a" stroke-width="1.3" stroke-dasharray="2,1.5"/>
          <circle cx="14" cy="25" r="2.1" fill="#ffffff"/>
          <circle cx="20" cy="16" r="2.4" fill="#fde047"/>
          <circle cx="26" cy="23" r="2.1" fill="#ffffff"/>
          <circle cx="31" cy="15" r="2.5" fill="#fde047"/>
        `;
      } else if (id === 'scales') {
        patOverlay = `
          <path d="M15 16 A4 4 0 0 1 23 16 M23 16 A4 4 0 0 1 31 16 M18 22 A4 4 0 0 1 26 22 M15 27 A4 4 0 0 1 23 27 M23 27 A4 4 0 0 1 31 27" fill="none" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round"/>
        `;
      } else {
        patOverlay = `<ellipse cx="20" cy="17" rx="7" ry="3" fill="rgba(255,255,255,0.34)" transform="rotate(-10 20 17)"/>`;
      }
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M34 22 L44 13 L41 22 L44 31 Z" fill="${finCol}" opacity="0.92"/>
        <ellipse cx="21.5" cy="22" rx="14.5" ry="11" fill="${bodyCol}" stroke="rgba(255,255,255,0.62)" stroke-width="1.2"/>
        ${patOverlay}
        <circle cx="12" cy="20.5" r="1.9" fill="#0f172a"/>
        <circle cx="11.4" cy="19.8" r="0.7" fill="#ffffff"/>
      </svg>`;
    }

    if (category === 'finShape') {
      if (id === 'sharp') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M12 22 L24 22" stroke="${bodyCol}" stroke-width="9" stroke-linecap="round"/>
          <path d="M22 22 L42 6 L33 22 L42 38 Z" fill="${finCol}" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/>
        </svg>`;
      }
      if (id === 'veil') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M11 22 L22 22" stroke="${bodyCol}" stroke-width="9" stroke-linecap="round"/>
          <path d="M21 20 C29 5, 41 6, 44 16 C39 20, 39 24, 44 28 C41 38, 29 39, 21 24 Z" fill="${finCol}" stroke="#ffffff" stroke-width="1.2"/>
          <path d="M23 22 L38 14 M23 22 L39 22 M23 22 L38 30" stroke="rgba(255,255,255,0.55)" stroke-width="1.1"/>
        </svg>`;
      }
      if (id === 'heart') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M11 22 L22 22" stroke="${bodyCol}" stroke-width="9" stroke-linecap="round"/>
          <path d="M21 22 C27 9, 42 10, 41 19 C40 22, 35 22, 34 22 C35 22, 40 22, 41 25 C42 34, 27 35, 21 22 Z" fill="#fb7185" stroke="#ffffff" stroke-width="1.3"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M12 22 L24 22" stroke="${bodyCol}" stroke-width="9" stroke-linecap="round"/>
        <path d="M22 22 L39 12 Q36 22 39 32 Z" fill="${finCol}" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/>
      </svg>`;
    }

    if (category === 'accessory') {
      if (id === 'duck_buddy' || id === 'sunglasses') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="31" rx="15" ry="5.5" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.3"/>
          <ellipse cx="24" cy="25" rx="11" ry="8" fill="#facc15" stroke="#fef08a" stroke-width="1.2"/>
          <circle cx="21" cy="15.5" r="7.5" fill="#facc15" stroke="#fef08a" stroke-width="1.2"/>
          <ellipse cx="13.5" cy="16.5" rx="4.2" ry="2.3" fill="#f97316"/>
          <circle cx="19" cy="14.5" r="1.6" fill="#0f172a"/>
          <circle cx="18.5" cy="14" r="0.6" fill="#ffffff"/>
          <ellipse cx="21.5" cy="17.2" rx="1.8" ry="1.1" fill="#fb7185" opacity="0.8"/>
          <path d="M24 23 Q30 21 31 26 Q26 28 24 23 Z" fill="#eab308"/>
        </svg>`;
      }
      if (id === 'octopus_buddy' || id === 'crown') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <circle cx="12" cy="31" r="3.6" fill="#fb7185"/>
          <circle cx="17.5" cy="33" r="3.6" fill="#f43f5e"/>
          <circle cx="24" cy="33.8" r="3.6" fill="#fb7185"/>
          <circle cx="30.5" cy="33" r="3.6" fill="#f43f5e"/>
          <circle cx="36" cy="31" r="3.6" fill="#fb7185"/>
          <ellipse cx="24" cy="21" rx="12.5" ry="11" fill="#fb7185" stroke="#fecdd3" stroke-width="1.3"/>
          <ellipse cx="19" cy="15" rx="3.2" ry="1.8" fill="#ffffff" opacity="0.55" transform="rotate(-20 19 15)"/>
          <circle cx="19" cy="22" r="2.0" fill="#0f172a"/>
          <circle cx="29" cy="22" r="2.0" fill="#0f172a"/>
          <circle cx="18.4" cy="21.3" r="0.7" fill="#ffffff"/>
          <circle cx="28.4" cy="21.3" r="0.7" fill="#ffffff"/>
          <circle cx="24" cy="25" r="2.2" fill="#e11d48" stroke="#fecdd3" stroke-width="1"/>
        </svg>`;
      }
      if (id === 'flower_crown') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="24" rx="14" ry="8" fill="none" stroke="#34d399" stroke-width="2.6"/>
          <circle cx="13" cy="23" r="4" fill="#fb7185"/><circle cx="13" cy="23" r="1.5" fill="#fef08a"/>
          <circle cx="24" cy="17" r="4.5" fill="#f472b6"/><circle cx="24" cy="17" r="1.7" fill="#fef08a"/>
          <circle cx="35" cy="23" r="4" fill="#38bdf8"/><circle cx="35" cy="23" r="1.5" fill="#fef08a"/>
        </svg>`;
      }
      if (id === 'sailor_hat' || id === 'pirate_hat') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="22" rx="15" ry="9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4"/>
          <rect x="11" y="25" width="26" height="5" rx="2.5" fill="#1e3a8a"/>
          <circle cx="24" cy="13" r="3" fill="#38bdf8"/>
          <circle cx="24" cy="27.5" r="2" fill="#facc15"/>
        </svg>`;
      }
      if (id === 'otter_buddy') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <circle cx="15" cy="15" r="3.5" fill="#b45309"/>
          <circle cx="33" cy="15" r="3.5" fill="#b45309"/>
          <ellipse cx="24" cy="23" rx="12" ry="10" fill="#d97706" stroke="#fde68a" stroke-width="1.2"/>
          <ellipse cx="24" cy="25" rx="6.5" ry="4.5" fill="#fef3c7"/>
          <circle cx="19" cy="20.5" r="1.8" fill="#0f172a"/>
          <circle cx="29" cy="20.5" r="1.8" fill="#0f172a"/>
          <ellipse cx="24" cy="23.5" rx="2.2" ry="1.5" fill="#451a03"/>
        </svg>`;
      }
      if (id === 'crown') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <polygon points="9,31 12,14 20,22 24,11 28,22 36,14 39,31" fill="#facc15" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/>
          <rect x="9" y="30" width="30" height="4.5" rx="2" fill="#eab308"/>
          <circle cx="24" cy="24" r="3.2" fill="#ffffff" stroke="#99f6e4" stroke-width="1"/>
          <circle cx="16" cy="26" r="1.9" fill="#fb7185"/>
          <circle cx="32" cy="26" r="1.9" fill="#38bdf8"/>
        </svg>`;
      }
      if (id === 'pearl_necklace') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M11 16 C11 32, 37 32, 37 16" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
          <circle cx="12" cy="18" r="3.1" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>
          <circle cx="16.5" cy="24" r="3.4" fill="#fef9c3" stroke="#fde047" stroke-width="0.8"/>
          <circle cx="24" cy="27" r="4.4" fill="#fbcfe8" stroke="#ffffff" stroke-width="1.2"/>
          <circle cx="31.5" cy="24" r="3.4" fill="#fef9c3" stroke="#fde047" stroke-width="0.8"/>
          <circle cx="36" cy="18" r="3.1" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>
        </svg>`;
      }
      if (id === 'ribbon') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M24 22 L10 12 Q7 22 10 32 Z" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.3"/>
          <path d="M24 22 L38 12 Q41 22 38 32 Z" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.3"/>
          <circle cx="24" cy="22" r="4.5" fill="#fb7185" stroke="#ffffff" stroke-width="1.3"/>
        </svg>`;
      }
      if (id === 'captain_hat') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M6 27 Q24 9 42 27 Q33 31 24 31 Q15 31 6 27 Z" fill="#0f172a" stroke="#facc15" stroke-width="1.8"/>
          <path d="M12 27 Q24 23 36 27" fill="none" stroke="#fde047" stroke-width="2.2"/>
          <circle cx="24" cy="19" r="2.2" fill="#facc15"/>
          <path d="M24 21 L24 26 M20 24 Q24 27 28 24" fill="none" stroke="#facc15" stroke-width="1.6" stroke-linecap="round"/>
          <circle cx="38" cy="15" r="3.5" fill="none" stroke="#facc15" stroke-width="2"/>
        </svg>`;
      }
      if (id === 'wing_jewel') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M7 22 Q16 29 24 19 Q32 29 41 22" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="2,2"/>
          <polygon points="24,11 29,19 24,27 19,19" fill="#00f2fe" stroke="#ffffff" stroke-width="1.2"/>
          <circle cx="10" cy="24" r="3" fill="#facc15"/>
          <circle cx="38" cy="24" r="3" fill="#facc15"/>
          <circle cx="16" cy="26" r="2.2" fill="#38bdf8"/>
          <circle cx="32" cy="26" r="2.2" fill="#38bdf8"/>
        </svg>`;
      }
      if (id === 'moon_cap') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <path d="M11 29 Q15 11 33 13 Q39 14 37 22 Q31 19 26 29 Z" fill="#60a5fa" stroke="#bae6fd" stroke-width="1.4"/>
          <rect x="9" y="27" width="22" height="5.5" rx="2.8" fill="#ffffff" stroke="#fde68a" stroke-width="1.2"/>
          <path d="M36 22 A4.5 4.5 0 1 1 32 29 A3.5 3.5 0 1 0 36 22 Z" fill="#facc15" stroke="#fef08a" stroke-width="1"/>
        </svg>`;
      }
      if (id === 'angel_halo') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="13" rx="12" ry="4" fill="none" stroke="#fde047" stroke-width="3"/>
          <path d="M8 26 Q6 19 14 21 Q18 22 17 29 Q11 30 8 26 Z" fill="#ffffff" stroke="#bae6fd" stroke-width="1.2"/>
          <path d="M40 26 Q42 19 34 21 Q30 22 31 29 Q37 30 40 26 Z" fill="#ffffff" stroke="#bae6fd" stroke-width="1.2"/>
        </svg>`;
      }
      if (id === 'coral_island') {
        return `<svg viewBox="0 0 48 44" aria-hidden="true">
          <ellipse cx="24" cy="30" rx="15" ry="5.5" fill="#fde68a" stroke="#34d399" stroke-width="1.6"/>
          <path d="M16 29 L16 19 M16 23 L12 19 M16 22 L20 18" stroke="#f472b6" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M26 29 Q27 19 25 14" fill="none" stroke="#a16207" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M25 14 Q19 13 18 17 M25 14 Q31 12 33 16" fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="31" cy="27" r="3.2" fill="#fef08a" stroke="#fb7185" stroke-width="1.2"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <circle cx="24" cy="22" r="11" fill="none" stroke="rgba(226,232,240,0.45)" stroke-width="2" stroke-dasharray="3,3"/>
        <path d="M19 17 L29 27 M29 17 L19 27" stroke="rgba(226,232,240,0.65)" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    }

    if (id === 'abyss_storm') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M10 28 C16 12, 32 32, 38 14" fill="none" stroke="#00f2fe" stroke-width="2.2" stroke-linecap="round"/>
        <polygon points="22,7 14,21 21,21 17,36 30,19 23,19" fill="#facc15" stroke="#ffffff" stroke-width="1"/>
        <polygon points="35,10 30,19 34,19 32,28 39,18 35,18" fill="#00f2fe"/>
      </svg>`;
    }
    if (id === 'aurora_wings') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M6 25 Q16 12 24 22 Q32 12 42 25" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
        <path d="M8 31 Q17 19 24 27 Q31 19 40 31" fill="none" stroke="#e879f9" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M24 8 L26 14 L32 16 L26 18 L24 24 L22 18 L16 16 L22 14 Z" fill="#fde047"/>
      </svg>`;
    }
    if (id === 'sun_prism') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <polygon points="24,9 34,15 34,29 24,35 14,29 14,15" fill="rgba(253,224,71,0.32)" stroke="#fde047" stroke-width="2"/>
        <circle cx="24" cy="22" r="5" fill="#fb7185" stroke="#ffffff" stroke-width="1.2"/>
        <path d="M24 4 L24 8 M24 36 L24 40 M7 22 L11 22 M37 22 L41 22" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    }
    if (id === 'candy_pop') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <polygon points="16,11 18,15 23,16 19,20 20,25 16,22 12,25 13,20 9,16 14,15" fill="#f472b6" stroke="#ffffff" stroke-width="1"/>
        <polygon points="33,18 35,21 39,22 36,25 37,29 33,27 29,29 30,25 27,22 31,21" fill="#2dd4bf" stroke="#ffffff" stroke-width="1"/>
        <circle cx="22" cy="32" r="4" fill="#fde047" stroke="#ffffff" stroke-width="1"/>
      </svg>`;
    }
    if (id === 'emerald_bloom') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M8 31 Q20 18 39 24" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="21" cy="16" r="4" fill="#f472b6"/><circle cx="27" cy="16" r="4" fill="#f472b6"/>
        <circle cx="19" cy="22" r="4" fill="#f472b6"/><circle cx="29" cy="22" r="4" fill="#f472b6"/>
        <circle cx="24" cy="14" r="4" fill="#fb7185"/><circle cx="24" cy="19" r="2.6" fill="#fde047"/>
        <ellipse cx="36" cy="16" rx="4.5" ry="2.3" transform="rotate(-28 36 16)" fill="#34d399"/>
      </svg>`;
    }

    if (id === 'electric') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <circle cx="24" cy="22" r="14" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1.4" stroke-dasharray="4,2"/>
        <polygon points="26,8 15,23 23,23 20,36 33,20 25,20" fill="#fde047" stroke="#ffffff" stroke-width="1"/>
      </svg>`;
    }
    if (id === 'bubble') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <circle cx="17" cy="25" r="7.5" fill="rgba(125,211,252,0.28)" stroke="#bae6fd" stroke-width="1.5"/>
        <circle cx="14.5" cy="22.5" r="2" fill="#ffffff"/>
        <circle cx="31" cy="16" r="5.5" fill="rgba(167,243,208,0.28)" stroke="#99f6e4" stroke-width="1.4"/>
        <circle cx="29.5" cy="14" r="1.4" fill="#ffffff"/>
        <circle cx="29" cy="30" r="3.8" fill="rgba(244,114,182,0.28)" stroke="#fbcfe8" stroke-width="1.2"/>
      </svg>`;
    }
    if (id === 'stardust') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M24 8 L27 18 L37 21 L27 24 L24 34 L21 24 L11 21 L21 18 Z" fill="#fde047" stroke="#ffffff" stroke-width="1.1"/>
        <circle cx="13" cy="12" r="2.2" fill="#c084fc"/>
        <circle cx="35" cy="31" r="2.5" fill="#5eead4"/>
      </svg>`;
    }
    if (id === 'heart') {
      return `<svg viewBox="0 0 48 44" aria-hidden="true">
        <path d="M24 33 C24 33 11 25 11 16 C11 11.5 15 9 19 9 C21.8 9 24 11 24 13 C24 11 26.2 9 29 9 C33 9 37 11.5 37 16 C37 25 24 33 24 33 Z" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.4"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 48 44" aria-hidden="true">
      <circle cx="24" cy="22" r="11" fill="none" stroke="rgba(226,232,240,0.45)" stroke-width="2" stroke-dasharray="3,3"/>
      <path d="M19 17 L29 27 M29 17 L19 27" stroke="rgba(226,232,240,0.65)" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`;
  }

  _renderMyFishModal() {
    const eggSelectView = document.getElementById('my-fish-egg-select-view');
    const manageView = document.getElementById('my-fish-manage-view');
    const guestBox = document.getElementById('my-fish-guest-login-box');
    const quickSlotBar = document.getElementById('my-fish-quick-slot-bar');
    const obsPanel = document.getElementById('sanctuary-fish-observe-panel');
    if (!eggSelectView || !manageView) return;

    this._syncMyCustomFishBadgeUI();
    if (guestBox && this.isLoggedInAccount()) {
      guestBox.classList.add('hidden');
    }

    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
    const canNewEgg = this._canWelcomeNewEgg();

    // 1. 새 알 선택 화면(조개 요람 위 오직 3D 알만 프리뷰!) vs 기존 물고기 교감창 전환
    const showEggSelect = list.length === 0 || (this.selectedMyFishIndex === -1 && canNewEgg.allowed);
    eggSelectView.classList.toggle('hidden', !showEggSelect);
    manageView.classList.toggle('hidden', showEggSelect);

    // 상단 내 물고기 빠른 전환 미니 탭:
    if (quickSlotBar) {
      quickSlotBar.innerHTML = '';
      const hasEggNow = list.some(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
      const showNewEggTab = list.length > 0 && list.length < 5 && !hasEggNow && canNewEgg.allowed;
      if (list.length === 0 || (list.length === 1 && !showNewEggTab && list[0] && list[0].habitat !== 'public')) {
        quickSlotBar.classList.add('hidden');
      } else {
        quickSlotBar.classList.remove('hidden');
        list.forEach((f, idx) => {
          if (!f) return;
          const spMeta = this._getMyFishSpeciesMeta(f.species);
          const isSelected = !showEggSelect && this.selectedMyFishIndex === idx;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sanct-quick-slot-pill title-font' + (isSelected ? ' active' : '');
          const dotColor = f.bodyColor || spMeta.defaultBodyColor || '#38bdf8';
          if (f.stage === 'egg') {
            const eggPct = Math.round(((Number(f.eggWarmCount) || 0) / 3) * 100);
            btn.innerHTML = `<span class="sanct-quick-slot-dot" style="background:${dotColor}"></span><span>알 (${eggPct}%)</span>`;
          } else if (f.stage === 'baby' && f.justHatchedOnCradle) {
            const shortName = (f.name || spMeta.name).slice(0, 6);
            btn.innerHTML = `<span class="sanct-quick-slot-dot" style="background:${dotColor}"></span><span>${shortName} · 탄생!</span>`;
          } else {
            const shortName = (f.name || spMeta.name).slice(0, 6);
            const stageTag = f.habitat === 'public'
              ? ' · 외출중'
              : (f.stage === 'adult' ? ' · 성체' : '');
            btn.innerHTML = `<span class="sanct-quick-slot-dot" style="background:${dotColor}"></span><span>${shortName}${stageTag}</span>`;
          }
          btn.addEventListener('click', e => {
            e.stopPropagation();
            this.sound.ensureReady();
            this.sound.playPop();
            if (f.stage === 'egg' || f.justHatchedOnCradle) {
              this.selectedMyFishIndex = idx;
              this.approachClamCradle(false);
            } else {
              this.approachSanctuaryFish(f.id);
            }
          });
          quickSlotBar.appendChild(btn);
        });

        if (showNewEggTab) {
          const newEggBtn = document.createElement('button');
          newEggBtn.type = 'button';
          newEggBtn.className = 'sanct-quick-slot-pill new-egg title-font' + (showEggSelect ? ' active' : '');
          newEggBtn.textContent = '+ 새 알';
          newEggBtn.addEventListener('click', e => {
            e.stopPropagation();
            this.sound.ensureReady();
            this.sound.playPop();
            this.approachClamCradle(true);
          });
          quickSlotBar.appendChild(newEggBtn);
        }
      }
    }

    if (showEggSelect) {
      if (obsPanel) obsPanel.classList.remove('is-swimming-slim');
      if (!this.pendingEggSpecies) {
        this.pendingEggSpecies = 'shark';
      }
      if (typeof this.cradlePreviewRotY !== 'number') {
        this.cradlePreviewRotY = 0.72;
      }
      const selMeta = this._getMyFishSpeciesMeta(this.pendingEggSpecies);
      if (this.world && typeof this.world.setClamCradleSpeciesPreview === 'function') {
        this.world.setClamCradleSpeciesPreview(selMeta.id, {
          species: selMeta.id,
          bodyColor: selMeta.defaultBodyColor,
          finColor: selMeta.defaultFinColor
        });
        if (this.world.sanctuaryClamCradle && this.world.sanctuaryClamCradle.eggGroup) {
          this.world.sanctuaryClamCradle.eggGroup.rotation.y = this.cradlePreviewRotY;
        }
      }
      const speciesGrid = document.getElementById('my-fish-species-grid');
      if (speciesGrid) {
        speciesGrid.innerHTML = '';
        this._getMyFishSpeciesCatalog().forEach(sp => {
          const isSelected = this.pendingEggSpecies === sp.id;
          const pillBtn = document.createElement('button');
          pillBtn.type = 'button';
          pillBtn.className = 'sanct-species-pill-btn title-font' + (isSelected ? ' active selected' : '');
          pillBtn.innerHTML = `<span class="sp-label">${sp.eggShortName || sp.eggName}</span>`;
          pillBtn.addEventListener('click', e => {
            e.stopPropagation();
            this.pendingEggSpecies = sp.id;
            this.sound.playPop();
            this._renderMyFishModal();
          });
          speciesGrid.appendChild(pillBtn);
        });
      }
      const eggTitleEl = document.getElementById('sanct-egg-preview-title');
      if (eggTitleEl) {
        eggTitleEl.textContent = selMeta.eggName;
      }
      const eggDescEl = document.getElementById('sanct-egg-preview-desc');
      if (eggDescEl) {
        eggDescEl.textContent = selMeta.desc;
      }
      const confirmEggBtn = document.getElementById('my-fish-confirm-egg-btn');
      if (confirmEggBtn) {
        confirmEggBtn.textContent = `${selMeta.eggName} 맞이하기`;
      }
      return;
    }

    if (this.world && typeof this.world.setClamCradleSpeciesPreview === 'function') {
      this.world.setClamCradleSpeciesPreview(null);
    }

    // 2. 선택된 물고기 3D 라이브 교감 바 & 단계별 퀘스트 해금형 꾸미기 드로어 렌더링
    const fish = list[this.selectedMyFishIndex] || list[0];
    if (!fish) return;
    const meta = this._getMyFishSpeciesMeta(fish.species);
    const isJustHatched = Boolean(fish.stage === 'baby' && fish.justHatchedOnCradle);
    const isOutingPublic = Boolean(fish.stage === 'adult' && fish.habitat === 'public');

    const isSwimmingThis = Boolean(
      this.sanctuarySwimWithFishSession &&
      this.sanctuarySwimWithFishSession.fishId === fish.id
    );
    if (obsPanel) {
      obsPanel.classList.toggle('is-swimming-slim', isSwimmingThis);
    }
    manageView.classList.toggle('hidden', showEggSelect || isSwimmingThis);
    const slimBanner = document.getElementById('my-fish-swim-slim-banner');
    if (slimBanner) {
      slimBanner.classList.toggle('hidden', !isSwimmingThis);
      if (isSwimmingThis) {
        const remSec = Math.max(1, Math.ceil(this.sanctuarySwimWithFishSession.remainSec));
        const slimText = document.getElementById('my-fish-swim-slim-text');
        if (slimText) {
          slimText.textContent = `'${fish.name}'와 물방울 고리 수영 중 (${remSec}초)`;
        }
      }
    }

    const myNick = (this.player && this.player.config && this.player.config.name)
      ? String(this.player.config.name).trim()
      : '나';
    const speciesLabel = (meta && meta.name) ? meta.name : '물고기';
    const stageLabels = {
      egg: '알 단계',
      baby: isJustHatched ? `탄생 완료 · ${speciesLabel}` : `1단계 · 아기 ${speciesLabel}`,
      youth: `2단계 · 청년 ${speciesLabel}`,
      adult: isOutingPublic ? `외출중 · ${speciesLabel}` : `${myNick}님이 키운 ${speciesLabel}`
    };
    const stageBadge = document.getElementById('my-fish-stage-badge');
    if (stageBadge) stageBadge.textContent = stageLabels[fish.stage] || '';
    const dispName = document.getElementById('my-fish-display-name');
    if (dispName) dispName.textContent = fish.stage === 'egg' ? meta.eggName : (fish.name || this._getDefaultBabyFishName(fish.species));

    const gaugePct = document.getElementById('my-fish-gauge-pct');
    const gaugeFill = document.getElementById('my-fish-gauge-fill');
    const gaugeBar = gaugeFill ? gaugeFill.parentElement : null;
    if (gaugeBar) {
      gaugeBar.classList.toggle('hidden', fish.stage === 'adult' || isJustHatched);
    }
    if (fish.stage === 'egg') {
      const warmPct = Math.round(((Number(fish.eggWarmCount) || 0) / 3) * 100);
      if (gaugePct) gaugePct.textContent = `${warmPct}%`;
      if (gaugeFill) gaugeFill.style.width = `${warmPct}%`;
    } else if (isJustHatched) {
      if (gaugePct) gaugePct.textContent = '탄생 완료';
      if (gaugeFill) gaugeFill.style.width = '100%';
    } else if (fish.stage === 'adult') {
      if (gaugePct) gaugePct.innerHTML = this._formatCustomFishHeartHtml(fish.likes, true);
      if (gaugeFill) gaugeFill.style.width = '100%';
    } else {
      const pct = Math.max(0, Math.min(100, Number(fish.growth) || 0));
      if (gaugePct) gaugePct.textContent = `${pct}%`;
      if (gaugeFill) gaugeFill.style.width = `${pct}%`;
    }

    const eggPanel = document.getElementById('my-fish-egg-care-panel');
    const growthPanel = document.getElementById('my-fish-growth-care-panel');
    const adultPanel = document.getElementById('my-fish-adult-panel');
    const outingAwayBox = document.getElementById('my-fish-outing-away-box');
    const outingAwayText = document.getElementById('my-fish-outing-away-text');

    if (outingAwayBox) {
      outingAwayBox.classList.toggle('hidden', !isOutingPublic);
      if (isOutingPublic && outingAwayText) {
        outingAwayText.textContent = `'${fish.name}'가 메인 해변에서 헤엄치고 있어요`;
      }
    }

    if (eggPanel) {
      eggPanel.classList.toggle('hidden', !(fish.stage === 'egg' || isJustHatched));
      eggPanel.classList.toggle('is-hatch-naming', isJustHatched);
    }
    if (growthPanel) {
      growthPanel.classList.toggle('hidden', fish.stage === 'egg' || isJustHatched || isOutingPublic);
      growthPanel.classList.toggle('is-adult-three-cols', fish.stage === 'adult');
    }
    if (adultPanel) adultPanel.classList.toggle('hidden', fish.stage !== 'adult' || isOutingPublic);

    const hatchNameInput = document.getElementById('my-fish-hatch-name-input');
    const hatchRandomBtn = document.getElementById('my-fish-hatch-random-btn');
    if (hatchNameInput) {
      hatchNameInput.classList.toggle('hidden', !isJustHatched);
      if (isJustHatched && document.activeElement !== hatchNameInput) {
        hatchNameInput.value = (fish.name || this._getDefaultBabyFishName(fish.species)).slice(0, 6);
      }
    }
    if (hatchRandomBtn) {
      hatchRandomBtn.classList.toggle('hidden', !isJustHatched);
    }

    const warmEggBtn = document.getElementById('my-fish-warm-egg-btn');
    if (warmEggBtn && (fish.stage === 'egg' || isJustHatched)) {
      if (isJustHatched) {
        warmEggBtn.disabled = false;
        warmEggBtn.innerHTML = '<span>바다에 놓기</span>';
      } else if (this._eggHatchingSeq && this._eggHatchingSeq.fishId === fish.id) {
        warmEggBtn.disabled = true;
        warmEggBtn.innerHTML = '<span>알이 깨어나는 중...</span>';
      } else {
        warmEggBtn.disabled = false;
        const warmCnt = Number(fish.eggWarmCount) || 0;
        const warmPct = Math.round((warmCnt / 3) * 100);
        if (warmCnt >= 3) {
          warmEggBtn.innerHTML = '<span>아기 물고기 부화</span>';
        } else {
          warmEggBtn.innerHTML = `<span>알 쓰다듬기 (${warmPct}%)</span>`;
        }
      }
    }

    const foodCount = this.sanctuaryFoodCount || 0;
    const petBtn = document.getElementById('my-fish-care-pet-btn');
    const petSub = document.getElementById('my-fish-pet-sub');
    const feedBtn = document.getElementById('my-fish-care-feed-btn');
    const swimBtn = document.getElementById('my-fish-care-swim-btn');
    const swimSub = document.getElementById('my-fish-swim-sub');
    const isNotAdult = fish.stage !== 'adult';
    const nowSec = performance.now() * 0.001;
    const remCd = Math.max(0, Math.ceil((this.fishPetCooldownUntil || 0) - nowSec));

    if (petBtn) {
      petBtn.classList.toggle('wish-bonus', isNotAdult && fish.wish === 'pet');
      petBtn.classList.toggle('is-wish-target', isNotAdult && fish.wish === 'pet');
      petBtn.classList.toggle('on-cooldown', remCd > 0);
    }
    if (petSub) {
      const nextPetTxt = remCd > 0 ? `${remCd}초` : (isNotAdult ? (fish.wish === 'pet' ? '+13%' : '+8%') : '');
      this._lastPetSubText = nextPetTxt;
      petSub.textContent = nextPetTxt;
    }
    if (feedBtn) {
      feedBtn.classList.toggle('hidden', !isNotAdult);
      const noFood = foodCount <= 0;
      feedBtn.classList.toggle('wish-bonus', isNotAdult && fish.wish === 'feed' && !noFood);
      feedBtn.classList.toggle('is-wish-target', isNotAdult && fish.wish === 'feed' && !noFood);
      feedBtn.classList.toggle('find-food-guide', noFood);
      feedBtn.innerHTML = noFood
        ? `<span>빛방울 찾기</span>`
        : `<span>먹이주기</span><small id="my-fish-care-food-qty">${foodCount}개</small>`;
    }
    if (swimBtn) {
      swimBtn.classList.toggle('wish-bonus', isNotAdult && fish.wish === 'swim');
      swimBtn.classList.toggle('is-wish-target', isNotAdult && fish.wish === 'swim');
      swimBtn.classList.toggle('swimming-active', isSwimmingThis);
    }
    if (swimSub) {
      const nextSwimTxt = isSwimmingThis
        ? `${Math.max(1, Math.ceil(this.sanctuarySwimWithFishSession.remainSec))}초`
        : (isNotAdult ? (fish.wish === 'swim' ? '+20%' : '+15%') : '');
      this._lastSwimSubText = nextSwimTxt;
      swimSub.textContent = nextSwimTxt;
    }

    const evolveBanner = document.getElementById('my-fish-evolve-banner');
    const evolveTitle = document.getElementById('my-fish-evolve-title');
    const evolveBtn = document.getElementById('my-fish-evolve-btn');
    const readyYouth = fish.stage === 'baby' && !isJustHatched && (Number(fish.growth) || 0) >= 100;
    const readyAdult = fish.stage === 'youth' && (Number(fish.growth) || 0) >= 100;
    if (evolveBanner) {
      evolveBanner.classList.toggle('hidden', !(readyYouth || readyAdult));
      if (readyYouth) {
        if (evolveTitle) evolveTitle.textContent = '친밀도 100% · 청년 진화 가능';
        if (evolveBtn) evolveBtn.textContent = '청년으로 진화';
      } else if (readyAdult) {
        if (evolveTitle) evolveTitle.textContent = '친밀도 100% · 성체 진화 가능';
        if (evolveBtn) evolveBtn.textContent = '성체로 진화';
      }
    }
    if (guestBox) {
      const isGuestAdult = !this.isLoggedInAccount() && fish.stage === 'adult';
      if (isGuestAdult) {
        const guestText = guestBox.querySelector('.sanct-guest-inline-text');
        if (guestText) {
          guestText.innerHTML = '<strong>로그인하면 키운 성체 물고기가 계정에 영구 저장돼요</strong>';
        }
        guestBox.classList.remove('hidden');
      } else {
        guestBox.classList.add('hidden');
      }
    }

    if (fish.stage !== 'egg') {
      const nameInput = document.getElementById('my-fish-name-input');
      if (nameInput && document.activeElement !== nameInput) {
        nameInput.value = fish.name || '';
      }
    }
    if (fish.stage === 'adult') {
      const outingBtn = document.getElementById('my-fish-outing-btn');
      if (outingBtn) {
        const isOuting = fish.habitat === 'public';
        outingBtn.classList.toggle('active', isOuting);
        outingBtn.textContent = isOuting ? '내 해변으로 부르기' : '메인 해변 보내기';
      }
      const releaseBtn = document.getElementById('my-fish-release-btn');
      if (releaseBtn) {
        releaseBtn.textContent = '바다로 독립시키기';
      }
    }

    // 3. 단계별 퀘스트 보상형 꾸미기 드로어 (잠긴 미래 탭은 숨기고 진화 시 NEW 탭으로 오픈!)
    const isYouthUnlocked = fish.stage === 'youth' || fish.stage === 'adult';
    const isAdultUnlocked = fish.stage === 'adult';

    if (!isYouthUnlocked && this.activeMyFishCustomTab !== 'color') {
      this.activeMyFishCustomTab = 'color';
    } else if (!isAdultUnlocked && this.activeMyFishCustomTab === 'adult') {
      this.activeMyFishCustomTab = 'youth';
    }

    const tabColorBtn = document.getElementById('my-fish-tab-color');
    const tabYouthBtn = document.getElementById('my-fish-tab-youth');
    const tabAdultBtn = document.getElementById('my-fish-tab-adult');
    const youthNewBadge = document.getElementById('my-fish-youth-new-badge');
    const adultNewBadge = document.getElementById('my-fish-adult-new-badge');
    const questHintEl = document.getElementById('my-fish-custom-quest-hint');

    if (tabYouthBtn) tabYouthBtn.classList.toggle('hidden', !isYouthUnlocked);
    if (tabAdultBtn) tabAdultBtn.classList.toggle('hidden', !isAdultUnlocked);
    if (youthNewBadge) youthNewBadge.classList.toggle('hidden', !this._newlyUnlockedYouthTab);
    if (adultNewBadge) adultNewBadge.classList.toggle('hidden', !this._newlyUnlockedAdultTab);

    if (questHintEl) {
      if (fish.stage === 'baby') {
        questHintEl.textContent = '청년 진화 시 무늬·꼬리 열림';
        questHintEl.classList.remove('hidden');
      } else if (fish.stage === 'youth') {
        questHintEl.textContent = '성체 진화 시 장식·오라 열림';
        questHintEl.classList.remove('hidden');
      } else {
        questHintEl.textContent = '';
        questHintEl.classList.add('hidden');
      }
    }

    const drawerTitle = document.getElementById('sanct-custom-fish-title');
    if (drawerTitle) {
      drawerTitle.textContent = `${fish.name || meta.name} 꾸미기`;
    }
    const drawerSub = document.getElementById('sanct-custom-stage-sub');
    if (drawerSub) {
      drawerSub.textContent = `${stageLabels[fish.stage] || ''} · 드래그해 돌려보세요`;
    }
    [tabColorBtn, tabYouthBtn, tabAdultBtn].forEach(btn => {
      if (!btn) return;
      btn.classList.toggle('active', btn.getAttribute('data-fish-tab') === this.activeMyFishCustomTab);
    });

    const gridBox = document.getElementById('my-fish-custom-grid-container');
    if (!gridBox || fish.stage === 'egg') return;
    const prevScrollTop = gridBox.scrollTop;
    const isTabChanged = this._lastRenderedFishTab !== this.activeMyFishCustomTab;
    this._lastRenderedFishTab = this.activeMyFishCustomTab;
    gridBox.innerHTML = '';

    const cat = this._getMyFishCustomizationCatalog();
    if (!this.fishCustomPreviewOverrides || this.fishCustomPreviewOverrides.fishId !== fish.id) {
      this.fishCustomPreviewOverrides = {
        fishId: fish.id,
        bodyColor: fish.bodyColor,
        finColor: fish.finColor,
        eyeStyle: fish.eyeStyle || 'sparkle',
        pattern: fish.pattern,
        finShape: fish.finShape,
        accessory: fish.accessory,
        aura: fish.aura
      };
    }
    const previewState = this.fishCustomPreviewOverrides;

    const appendColorSwatchBlock = (titleText, propKey, items) => {
      const block = document.createElement('div');
      block.className = 'my-fish-subcat-block';
      const head = document.createElement('div');
      head.className = 'my-fish-subcat-title title-font';
      const curVal = previewState[propKey] !== undefined ? previewState[propKey] : fish[propKey];
      const curItem = items.find(x => x.id === curVal) || items[0];
      head.innerHTML = `<span>${titleText}</span><small>${curItem ? curItem.label : ''}</small>`;
      block.appendChild(head);

      const swatchBox = document.createElement('div');
      swatchBox.className = 'color-swatches';
      items.forEach(item => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.title = item.label;
        sw.setAttribute('aria-label', item.label);
        sw.className = 'color-swatch' + (curVal === item.id ? ' selected' : '');
        sw.style.background = item.id;
        sw.addEventListener('click', e => {
          e.stopPropagation();
          previewState[propKey] = item.id;
          fish[propKey] = item.id;
          this._saveUserProfile();
          this.sound.playPop();
          this._syncMyCustomFish3DEntities(true);
          const inst = this._sanctFishInstances.get(fish.id);
          if (inst && inst.root && this.isFishCustomizingOpen) {
            inst.root.rotation.order = 'YXZ';
            inst.root.rotation.y = this.fishCustomPreviewRotY || 0.55;
            inst.root.rotation.x = typeof this.fishCustomPreviewRotX === 'number' ? this.fishCustomPreviewRotX : 0.08;
            inst.root.rotation.z = 0;
          }
          this._renderMyFishModal();
        });
        swatchBox.appendChild(sw);
      });
      block.appendChild(swatchBox);
      gridBox.appendChild(block);
    };

    const appendWardrobeItemBlock = (titleText, subHint, propKey, thumbCategory, items) => {
      const block = document.createElement('div');
      block.className = 'my-fish-subcat-block';
      const head = document.createElement('div');
      head.className = 'my-fish-subcat-title title-font';
      const curVal = previewState[propKey] !== undefined ? previewState[propKey] : (fish[propKey] || items[0].id);
      const curItem = items.find(x => x.id === curVal) || items[0];
      head.innerHTML = `<span>${titleText}</span><small>${curItem ? curItem.label : subHint}</small>`;
      block.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'option-chips wardrobe-item-card-grid wardrobe-item-grid fish-wardrobe-grid';

      items.forEach(item => {
        const isSelected = curVal === item.id;
        const isSpecialUnlock = Boolean(item.specialUnlock);
        const isUnlocked = !isSpecialUnlock || (Array.isArray(this.unlockedFishItems) && this.unlockedFishItems.includes(item.id));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = isSpecialUnlock && !isUnlocked ? `${item.label} (자개 30 · 별모래 30 해금)` : item.label;
        btn.className = 'chip-btn wardrobe-item-card title-font'
          + (isSelected ? ' selected' : '')
          + (isSpecialUnlock ? ' special-fish-unlock-card' : '')
          + (!isUnlocked ? ' locked-special-fish-item' : '');

        const svgHtml = this._getMyFishItemSvgThumb(thumbCategory, item, fish);
        const subBadgeHtml = isSpecialUnlock
          ? `<span class="w-item-sub" style="display:block;font-size:10px;margin-top:2px;color:${isUnlocked ? '#fde047' : '#fbcfe8'};font-weight:700;">${isUnlocked ? '전용 스페셜' : '자개30·별모래30'}</span>`
          : '';
        btn.innerHTML = `
          <span class="w-item-thumb fish-svg-thumb">${svgHtml}</span>
          <span class="w-item-label">${item.label}${subBadgeHtml}</span>
        `;
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (isSpecialUnlock && !isUnlocked) {
            const reqPearl = (item.cost && item.cost.pearl) || 30;
            const reqStarsand = (item.cost && item.cost.starsand) || 30;
            const ownPearl = Math.max(0, Math.floor(Number(this.treasures && this.treasures.pearl) || 0));
            const ownStarsand = Math.max(0, Math.floor(Number(this.treasures && this.treasures.starsand) || 0));
            if (ownPearl < reqPearl || ownStarsand < reqStarsand) {
              this.sound.playPop();
              this.showToast('', '자개 30개·별모래 30개가 필요해요', `현재 자개 ${ownPearl}개 · 별모래 ${ownStarsand}개 보유 중`);
              return;
            }
            this.treasures.pearl = Math.max(0, ownPearl - reqPearl);
            this.treasures.starsand = Math.max(0, ownStarsand - reqStarsand);
            if (!Array.isArray(this.unlockedFishItems)) this.unlockedFishItems = [];
            if (!this.unlockedFishItems.includes(item.id)) {
              this.unlockedFishItems.push(item.id);
            }
            this._syncTreasureHudUI();
            if (this.sound && typeof this.sound.playLevelUp === 'function') {
              this.sound.playLevelUp();
            } else if (this.sound) {
              this.sound.playPop();
            }
            this.showToast('', `${item.label} 해금 완료`, '전용 스페셜 아이템이 영구 해금되어 장착되었어요');
          } else {
            this.sound.playPop();
          }
          previewState[propKey] = item.id;
          fish[propKey] = item.id;
          this._saveUserProfile(true);
          this._syncMyCustomFish3DEntities(true);
          const inst = this._sanctFishInstances.get(fish.id);
          if (inst && inst.root && this.isFishCustomizingOpen) {
            inst.root.rotation.order = 'YXZ';
            inst.root.rotation.y = this.fishCustomPreviewRotY || 0.55;
            inst.root.rotation.x = typeof this.fishCustomPreviewRotX === 'number' ? this.fishCustomPreviewRotX : 0.08;
            inst.root.rotation.z = 0;
          }
          this._renderMyFishModal();
        });
        grid.appendChild(btn);
      });
      block.appendChild(grid);
      gridBox.appendChild(block);
    };

    const fishSpKey = (fish && (fish.species === 'turtle' || fish.species === 'seadragon'))
      ? 'turtle'
      : ((fish && (fish.species === 'seal' || fish.species === 'sunfish'))
          ? 'seal'
          : ((fish && fish.species) || 'shark'));
    const isTurtleFish = fishSpKey === 'turtle';
    const isSealFish = fishSpKey === 'seal';
    const turtleFinShapes = [
      { id: 'basic', label: '기본 통통 패들발' },
      { id: 'sharp', label: '날렵 날개발·제비꼬리' },
      { id: 'veil', label: '물결 패들·물결꼬리' },
      { id: 'heart', label: '하트 패들·하트꼬리' }
    ];
    const sealFinShapes = [
      { id: 'basic', label: '기본 통통 물갈퀴' },
      { id: 'sharp', label: '날렵 유영 물갈퀴' },
      { id: 'veil', label: '눈꽃 프릴 물갈퀴' },
      { id: 'heart', label: '러블리 하트 물갈퀴' }
    ];

    const renderStage1Section = () => {
      appendColorSwatchBlock(isTurtleFish ? '1단계 · 등껍질 색상 (10종)' : '1단계 · 몸통 색상 (10종)', 'bodyColor', cat.bodyColors);
      appendColorSwatchBlock(isTurtleFish ? '1단계 · 앞·뒷발 포인트 색상 (10종)' : (isSealFish ? '1단계 · 물갈퀴 포인트 색상 (10종)' : '1단계 · 지느러미 포인트 색상 (10종)'), 'finColor', cat.finColors);
      appendWardrobeItemBlock('1단계 · 눈매 · 표정 (4종)', '초롱 · 콩알 · 하트 · 몽환', 'eyeStyle', 'eyeStyle', cat.eyeStyles);
    };

    const renderStage2Section = () => {
      appendWardrobeItemBlock(isTurtleFish ? '2단계 · 등껍질 무늬 (6종)' : '2단계 · 몸통 무늬 (6종)', '청년 진화 해금 완료', 'pattern', 'pattern', cat.patterns);
      appendWardrobeItemBlock(
        isTurtleFish ? '2단계 · 앞·뒷발 & 꼬리 모양 (4종)' : (isSealFish ? '2단계 · 앞·뒤 물갈퀴 모양 (4종)' : '2단계 · 지느러미 모양 (4종)'),
        '청년 진화 해금 완료',
        'finShape',
        'finShape',
        isTurtleFish ? turtleFinShapes : (isSealFish ? sealFinShapes : cat.finShapes)
      );
    };

    const renderStage3Section = () => {
      const spAcc = cat.specialAccessories && cat.specialAccessories[fishSpKey];
      const spAura = cat.specialAuras && cat.specialAuras[fishSpKey];
      const accList = spAcc ? [...cat.accessories, spAcc] : cat.accessories;
      const auraList = spAura ? [...cat.auras, spAura] : cat.auras;
      appendWardrobeItemBlock(`3단계 · 성체 특별 장식 (${accList.length}종)`, '성체 완성 · 전용 보물 해금 포함', 'accessory', 'accessory', accList);
      appendWardrobeItemBlock(`3단계 · 수중 헤엄 오라 (${auraList.length}종)`, '성체 완성 · 전용 각성 오라 포함', 'aura', 'aura', auraList);
    };

    // 탭별 아이템 완전 분리: 현재 선택된 탭(color / youth / adult)에 해당하는 단계의 아이템만 깔끔하게 단독 표시!
    if (this.activeMyFishCustomTab === 'adult' && fish.stage === 'adult') {
      renderStage3Section();
    } else if (this.activeMyFishCustomTab === 'youth' && (fish.stage === 'youth' || fish.stage === 'adult')) {
      renderStage2Section();
    } else {
      renderStage1Section();
    }
    if (isTabChanged) {
      gridBox.scrollTop = 0;
    } else {
      gridBox.scrollTop = prevScrollTop;
    }
  }

  _syncMyCustomFish3DEntities(rebuildMeshes = true) {
    if (!this.world) return;
    this._reconcileCustomFishHabitats();
    const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];

    // 1. 물가 진주 조개 요람의 알 동기화
    const activeEgg = list.find(f => f && f.stage === 'egg') || null;
    if (typeof this.world.syncSanctuaryClamCradle === 'function') {
      this.world.syncSanctuaryClamCradle(activeEgg, rebuildMeshes);
    }

    // 2. 내 해변 아지트 앞바다를 헤엄치는 물고기들 (baby / youth / adult) 동기화
    // 메인 해변(habitat === 'public')에 내보낸 물고기는 내 해변에서는 완전히 숨김 (단, 꾸미기 미리보기 중일 때만 표시)
    const fishGroup = this.world.sanctuaryCustomFishGroup;
    const bubblesLayer = document.getElementById('sanctuary-fish-bubbles-layer');
    if (fishGroup) {
      const activeIds = new Set();
      const swimmingFishes = list.filter(f => f && f.stage !== 'egg');

      swimmingFishes.forEach((fish, idx) => {
        activeIds.add(fish.id);
        const hasPreview = Boolean(
          this.isFishCustomizingOpen &&
          this.fishCustomPreviewOverrides &&
          this.fishCustomPreviewOverrides.fishId === fish.id
        );
        const renderFishSpec = hasPreview
          ? Object.assign({}, fish, this.fishCustomPreviewOverrides)
          : fish;
        const signature = `${renderFishSpec.species}|${renderFishSpec.stage}|${renderFishSpec.bodyColor}|${renderFishSpec.finColor}|${renderFishSpec.eyeStyle || 'sparkle'}|${renderFishSpec.pattern}|${renderFishSpec.finShape}|${renderFishSpec.accessory}|${renderFishSpec.aura}`;
        const isHiddenInSanctuary = (fish.habitat === 'public') && !hasPreview;
        let inst = this._sanctFishInstances.get(fish.id);
        if (!inst) {
          const baseAng = 0.78 + ((idx % 3) - 1) * 0.22 + idx * 0.06;
          const orbitR = 13.4 + (idx % 3) * 1.15;
          const mesh = this.world.buildCustomFishMesh(renderFishSpec);
          const cradle = this.world.sanctuaryClamCradle;
          const safeStart = this._ensureSanctuaryFishDeepWaterPos(Math.cos(baseAng) * orbitR, Math.sin(baseAng) * orbitR, 12.8, 16.5);
          let startX = safeStart.x;
          let startZ = safeStart.z;
          const gY = safeStart.gY;
          let startY = this._clampFishSafeWaterY(-1.45 - (idx % 3) * 0.22, gY, 0.82, -1.10);
          if (fish.stage === 'baby' && fish.justHatchedOnCradle && cradle) {
            startX = cradle.x;
            startY = cradle.y + 0.52;
            startZ = cradle.z;
          }
          mesh.position.set(startX, startY, startZ);
          mesh.visible = !isHiddenInSanctuary && !this.visitingNeighborSanctuary;
          fishGroup.add(mesh);

          let domPill = null;
          if (bubblesLayer) {
            domPill = document.createElement('button');
            domPill.type = 'button';
            domPill.className = 'sanct-fish-wish-pill hidden title-font';
            domPill.addEventListener('click', e => {
              e.stopPropagation();
              this.sound.ensureReady();
              this.sound.playFishTouch(this.playerPos);
              this.approachSanctuaryFish(fish.id);
            });
            bubblesLayer.appendChild(domPill);
          }

          inst = {
            id: fish.id,
            fishRef: fish,
            signature,
            root: mesh,
            domPill,
            angle: baseAng,
            orbitR,
            speed: 0.42 + (idx % 3) * 0.04,
            depthPref: startY,
            phase: idx * 1.45,
            aiState: idx % 2 === 0 ? 'hover' : 'glide',
            aiTimer: 4.0 + (idx % 3) * 1.1,
            wpX: startX + Math.cos(baseAng + 0.7) * 1.6,
            wpZ: startZ + Math.sin(baseAng + 0.7) * 1.6,
            observeAnchorX: startX,
            observeAnchorY: startY,
            observeAnchorZ: startZ,
            excitedTimer: 0,
            pettingAnimTimer: 0,
            eatingAnimTimer: 0,
            barrelRollTimer: 0,
            evolvingAnimTimer: 0
          };
          this._sanctFishInstances.set(fish.id, inst);
        } else {
          inst.fishRef = fish;
          if (rebuildMeshes || inst.signature !== signature) {
            const oldPos = inst.root.position.clone();
            const oldRotY = inst.root.rotation.y;
            fishGroup.remove(inst.root);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(inst.root);
            }
            const newMesh = this.world.buildCustomFishMesh(renderFishSpec);
            newMesh.position.copy(oldPos);
            newMesh.rotation.y = oldRotY;
            fishGroup.add(newMesh);
            inst.root = newMesh;
            inst.signature = signature;
          }
          if (inst.root) {
            inst.root.visible = !isHiddenInSanctuary && !this.visitingNeighborSanctuary;
          }
        }
      });

      for (const [fid, inst] of this._sanctFishInstances.entries()) {
        if (!activeIds.has(fid)) {
          if (inst.root) {
            fishGroup.remove(inst.root);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(inst.root);
            }
          }
          if (inst.domPill && inst.domPill.parentNode) {
            inst.domPill.parentNode.removeChild(inst.domPill);
          }
          this._sanctFishInstances.delete(fid);
        }
      }
    }

    // 3. 메인 해변(public) 외출 성체 물고기 동기화 (creatureAdapter 연결로 메인 해변 교류 지원!)
    const pubGroup = this.world.publicOutingFishGroup;
    if (pubGroup) {
      pubGroup.visible = (this.activeSpace === 'public');
      const outingFish = this._getPublicOutingCustomFish();
      if (!outingFish) {
        if (this._publicOutingFishInstance) {
          if (this.observingCreature && this.observingCreature.instanceRef === this._publicOutingFishInstance) {
            this.stopObserveCreature();
          }
          if (this.swimTogetherSession && this.swimTogetherSession.creature && this.swimTogetherSession.creature.instanceRef === this._publicOutingFishInstance) {
            this.stopSwimTogether();
          }
          if (this._publicOutingFishInstance.domPill && this._publicOutingFishInstance.domPill.parentNode) {
            this._publicOutingFishInstance.domPill.parentNode.removeChild(this._publicOutingFishInstance.domPill);
          }
          if (this._publicOutingFishInstance.root) {
            pubGroup.remove(this._publicOutingFishInstance.root);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(this._publicOutingFishInstance.root);
            }
          }
        }
        this._publicOutingFishInstance = null;
      } else {
        const sig = `${outingFish.id}|${outingFish.species}|${outingFish.bodyColor}|${outingFish.finColor}|${outingFish.eyeStyle || 'sparkle'}|${outingFish.pattern}|${outingFish.finShape}|${outingFish.accessory}|${outingFish.aura}`;
        const spMeta = this._getMyFishSpeciesById(outingFish.species);
        if (!this._publicOutingFishInstance || this._publicOutingFishInstance.signature !== sig) {
          const prevPos = (this._publicOutingFishInstance && this._publicOutingFishInstance.root)
            ? this._publicOutingFishInstance.root.position.clone()
            : null;
          if (this._publicOutingFishInstance && this._publicOutingFishInstance.domPill && this._publicOutingFishInstance.domPill.parentNode) {
            this._publicOutingFishInstance.domPill.parentNode.removeChild(this._publicOutingFishInstance.domPill);
          }
          if (this._publicOutingFishInstance && this._publicOutingFishInstance.root) {
            pubGroup.remove(this._publicOutingFishInstance.root);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(this._publicOutingFishInstance.root);
            }
          }
          const mesh = this.world.buildCustomFishMesh(outingFish);
          if (prevPos) {
            const safePrev = this._ensurePublicFishDeepWaterPos(prevPos.x, prevPos.z, 25.8);
            mesh.position.set(
              safePrev.x,
              this._clampFishSafeWaterY(prevPos.y, safePrev.gY, 0.88, -0.58),
              safePrev.z
            );
          } else if (this.playerPos) {
            const pAng = Math.hypot(this.playerPos.x, this.playerPos.z) > 0.5
              ? Math.atan2(this.playerPos.z, this.playerPos.x)
              : Math.PI * 0.5;
            const spawnR = Math.max(26.5, Math.hypot(this.playerPos.x, this.playerPos.z) + 1.5);
            const safeSpawn = this._ensurePublicFishDeepWaterPos(Math.cos(pAng) * spawnR, Math.sin(pAng) * spawnR, 26.5);
            const spawnY = this._clampFishSafeWaterY(Math.min(-1.15, this.playerPos.y), safeSpawn.gY, 0.90, -0.65);
            mesh.position.set(safeSpawn.x, spawnY, safeSpawn.z);
          } else {
            const safeSpawn = this._ensurePublicFishDeepWaterPos(2.0, 27.0, 26.5);
            mesh.position.set(safeSpawn.x, Math.max(safeSpawn.gY + 0.90, -1.35), safeSpawn.z);
          }
          mesh.visible = (this.activeSpace === 'public');
          pubGroup.add(mesh);

          const initWp = this._ensurePublicFishDeepWaterPos(mesh.position.x + 3.5, Math.max(26.5, mesh.position.z + 2.5), 26.5);
          const pInst = {
            fishRef: outingFish,
            signature: sig,
            root: mesh,
            domPill: null,
            aiState: 'glide',
            aiTimer: 4.8,
            wpX: initWp.x,
            wpZ: initWp.z,
            phase: Math.random() * Math.PI * 2,
            happySpinTimer: 0,
            barrelRollTimer: 0,
            excitedTimer: 0,
            pettingAnimTimer: 0,
            affectionLoopTimer: 16.0 + Math.random() * 4.0,
            affectionLoopPhase: 0
          };
          const creatureAdapter = {
            isMyPublicCustomFish: true,
            fishRef: outingFish,
            instanceRef: pInst,
            root: mesh,
            speciesId: `my_custom_${outingFish.id}`,
            spec: {
              id: `my_custom_${outingFish.id}`,
              name: outingFish.name,
              icon: spMeta.icon,
              shape: 'fish',
              sizeScale: 1.0
            },
            bodyRadius: 0.45,
            bodyHalfLen: 0.48,
            effectiveScale: 1.0,
            velocity: new window.THREE.Vector3()
          };
          pInst.creatureAdapter = creatureAdapter;
          mesh.userData.myPublicCustomFishAdapter = creatureAdapter;
          this._publicOutingFishInstance = pInst;
        } else {
          this._publicOutingFishInstance.fishRef = outingFish;
          if (this._publicOutingFishInstance.root) {
            this._publicOutingFishInstance.root.visible = (this.activeSpace === 'public');
          }
          if (this._publicOutingFishInstance.creatureAdapter) {
            this._publicOutingFishInstance.creatureAdapter.fishRef = outingFish;
            this._publicOutingFishInstance.creatureAdapter.spec.name = outingFish.name;
            this._publicOutingFishInstance.creatureAdapter.spec.icon = spMeta.icon;
          }
        }
        this._syncMyFishToPublicOceanRegistry(outingFish);
      }
      this._syncPersistentPublicCustomFishes();
    }
  }

  _syncPersistentPublicCustomFishes() {
    if (!this.world || !this.world.publicOutingFishGroup) return;
    const pubGroup = this.world.publicOutingFishGroup;
    pubGroup.visible = (this.activeSpace === 'public');
    if (!this._persistentPublicFishes) {
      this._persistentPublicFishes = new Map();
    }

    const myOutingFish = this._getPublicOutingCustomFish();
    const myOwnerId = this.isLoggedInAccount() ? this._getCurrentOwnerId() : '';
    const livePeerFishIds = new Set();
    const livePeerOwnerNames = new Set();
    if (this.remotePeers && this.remotePeers.size > 0) {
      this.remotePeers.forEach(peer => {
        if (!peer || !peer.customFishObj || !peer.customFishObj.fishData) return;
        if (peer.customFishObj.fishData.id) livePeerFishIds.add(String(peer.customFishObj.fishData.id));
        if (peer.customFishObj.ownerName) livePeerOwnerNames.add(String(peer.customFishObj.ownerName));
      });
    }

    const registry = this._loadPublicOceanFishesRegistry();
    const activeIds = new Set();

    registry.forEach((entry, idx) => {
      if (!entry || !entry.id) return;
      if (myOutingFish && entry.id === myOutingFish.id) return;
      if (myOwnerId && entry.ownerId && entry.ownerId === myOwnerId) return;
      if (livePeerFishIds.has(String(entry.id))) return;
      if (entry.ownerName && livePeerOwnerNames.has(String(entry.ownerName))) return;
      if (activeIds.size >= 12) return;

      activeIds.add(entry.id);
      const sig = `${entry.id}|${entry.species}|${entry.bodyColor}|${entry.finColor}|${entry.eyeStyle || 'sparkle'}|${entry.pattern}|${entry.finShape}|${entry.accessory}|${entry.aura}`;
      const spMeta = this._getMyFishSpeciesById(entry.species);
      let inst = this._persistentPublicFishes.get(entry.id);

      if (!inst || inst.signature !== sig) {
        const prevPos = (inst && inst.root) ? inst.root.position.clone() : null;
        if (inst && inst.root) {
          pubGroup.remove(inst.root);
          if (typeof this.world.disposeCustomFishMesh === 'function') {
            this.world.disposeCustomFishMesh(inst.root);
          }
        }
        const mesh = this.world.buildCustomFishMesh({
          id: entry.id,
          species: entry.species || 'shark',
          name: entry.name || spMeta.name,
          stage: 'adult',
          growth: 100,
          bodyColor: entry.bodyColor || '#38bdf8',
          finColor: entry.finColor || '#38bdf8',
          eyeStyle: entry.eyeStyle || 'sparkle',
          pattern: entry.pattern || 'none',
          finShape: entry.finShape || 'basic',
          accessory: entry.accessory || 'none',
          aura: entry.aura || 'none'
        });
        if (!mesh) return;

        if (prevPos) {
          const safePrev = this._ensurePublicFishDeepWaterPos(prevPos.x, prevPos.z, 26.0);
          mesh.position.set(safePrev.x, this._clampFishSafeWaterY(prevPos.y, safePrev.gY, 0.88, -0.60), safePrev.z);
        } else {
          const ang = (Math.PI * 0.22) + ((idx * 0.41) % (Math.PI * 0.56));
          const rad = 27.5 + (idx % 4) * 2.4;
          const safeSpawn = this._ensurePublicFishDeepWaterPos(Math.cos(ang) * rad, Math.max(26.5, Math.sin(ang) * rad), 26.5);
          const spawnY = this._clampFishSafeWaterY(-1.45 - (idx % 3) * 0.22, safeSpawn.gY, 0.90, -0.65);
          mesh.position.set(safeSpawn.x, spawnY, safeSpawn.z);
        }
        mesh.visible = (this.activeSpace === 'public');
        pubGroup.add(mesh);

        const initWp = this._ensurePublicFishDeepWaterPos(mesh.position.x + 3.2, Math.max(26.5, mesh.position.z + 2.2), 26.5);
        inst = {
          id: entry.id,
          fishData: entry,
          signature: sig,
          root: mesh,
          aiState: 'glide',
          aiTimer: 4.2 + (idx % 3) * 1.1,
          wpX: initWp.x,
          wpZ: initWp.z,
          phase: idx * 1.35,
          happySpinTimer: 0,
          barrelRollTimer: 0,
          excitedTimer: 0,
          pettingAnimTimer: 0
        };
        const creatureAdapter = {
          isRemoteCustomFish: true,
          isPersistentPublicCustomFish: true,
          ownerPeer: null,
          ownerId: entry.ownerId || '',
          ownerName: entry.ownerName || '윤슬다이버',
          fishData: entry,
          instanceRef: inst,
          root: mesh,
          speciesId: `public_custom_${entry.id}`,
          spec: {
            id: `public_custom_${entry.id}`,
            name: entry.name || spMeta.name,
            icon: spMeta.icon,
            shape: 'fish',
            sizeScale: 1.0
          },
          bodyRadius: 0.45,
          bodyHalfLen: 0.48,
          effectiveScale: 1.0,
          velocity: new window.THREE.Vector3()
        };
        inst.creatureAdapter = creatureAdapter;
        mesh.userData.customFishId = `public_custom_${entry.id}`;
        mesh.userData.remoteCustomFishAdapter = creatureAdapter;
        this._persistentPublicFishes.set(entry.id, inst);
      } else {
        inst.fishData = entry;
        if (inst.creatureAdapter) {
          inst.creatureAdapter.ownerId = entry.ownerId || '';
          inst.creatureAdapter.ownerName = entry.ownerName || '윤슬다이버';
          inst.creatureAdapter.fishData = entry;
          inst.creatureAdapter.spec.name = entry.name || spMeta.name;
          inst.creatureAdapter.spec.icon = spMeta.icon;
        }
      }
    });

    for (const [fid, inst] of this._persistentPublicFishes.entries()) {
      if (!activeIds.has(fid)) {
        if (this.observingCreature && this.observingCreature.instanceRef === inst) {
          this.stopObserveCreature();
        }
        if (this.swimTogetherSession && this.swimTogetherSession.creature && this.swimTogetherSession.creature.instanceRef === inst) {
          this.stopSwimTogether();
        }
        if (inst && inst.root) {
          pubGroup.remove(inst.root);
          if (typeof this.world.disposeCustomFishMesh === 'function') {
            this.world.disposeCustomFishMesh(inst.root);
          }
        }
        this._persistentPublicFishes.delete(fid);
      }
    }
  }

  _handleSanctuaryCustomFishRaycastTap(raycaster) {
    if (!this.world || !raycaster) return false;
    // 이웃 해변 방문 중일 때: 요람 클릭은 비활성화하고, 이웃 물고기 클릭 시 관찰·교감 캡슐 오픈!
    if (this.visitingNeighborSanctuary) {
      const nbHitMeshes = [];
      for (const inst of this._neighborSanctFishInstances.values()) {
        if (inst && inst.root && inst.root.visible && inst.root.userData && inst.root.userData.hitMesh) {
          nbHitMeshes.push(inst.root.userData.hitMesh);
        }
      }
      if (nbHitMeshes.length > 0) {
        const nbHits = raycaster.intersectObjects(nbHitMeshes, false);
        if (nbHits.length > 0 && nbHits[0].distance <= 48) {
          const hitObj = nbHits[0].object;
          const adapter = (hitObj.userData && hitObj.userData.remoteCustomFishAdapter) ||
            (hitObj.parent && hitObj.parent.userData && hitObj.parent.userData.remoteCustomFishAdapter);
          if (adapter) {
            this.sound.ensureReady();
            this.sound.playFishTouch(this.playerPos);
            this._startApproachCreature(adapter, null);
            return true;
          }
        }
      }
      return false;
    }

    // 1. 진주 조개 요람 클릭 판정 -> 내 캐릭터가 요람으로 걸어/헤엄쳐 다가가서 오픈!
    const cradle = this.world.sanctuaryClamCradle;
    if (cradle && cradle.hitMesh) {
      const hits = raycaster.intersectObject(cradle.hitMesh, false);
      if (hits.length > 0 && hits[0].distance <= 48) {
        this.sound.ensureReady();
        this.sound.playPop();
        const eggIdx = (this.myCustomFishes || []).findIndex(f => f && (f.stage === 'egg' || f.justHatchedOnCradle));
        if (eggIdx >= 0 && this.isSanctuaryFishObserveOpen && this.isObservingClamCradleEgg) {
          this.selectedMyFishIndex = eggIdx;
          this.openMyFishModal(false);
          const targetF = this.myCustomFishes[eggIdx];
          if (targetF && targetF.stage === 'egg') {
            this.warmCurrentEgg();
          }
        } else {
          this.approachClamCradle(eggIdx < 0);
        }
        return true;
      }
    }

    // 2. 바닷속 반짝이 먹이(빛방울) 클릭 판정
    if (Array.isArray(this.world.sanctuaryFoodOrbs)) {
      const orbHitMeshes = this.world.sanctuaryFoodOrbs.filter(o => o && o.active && o.hitMesh).map(o => o.hitMesh);
      if (orbHitMeshes.length > 0) {
        const orbHits = raycaster.intersectObjects(orbHitMeshes, false);
        if (orbHits.length > 0 && orbHits[0].distance <= 48) {
          const idx = orbHits[0].object.userData.orbIndex;
          const orb = this.world.sanctuaryFoodOrbs[idx];
          if (orb && orb.active) {
            const dist = this.playerPos ? Math.hypot(this.playerPos.x - orb.x, this.playerPos.z - orb.z) : 99;
            if (dist <= 3.6) {
              this._collectSanctuaryFoodOrb(orb);
            } else {
              if (this.isSanctuaryFishObserveOpen) {
                this.closeMyFishLiveHUD(false);
              }
              this.approachingSanctuaryFishId = null;
              this.approachingClamCradle = false;
              this.targetWalkPoint = new window.THREE.Vector3(orb.x, orb.baseY, orb.z);
              this.showToast('', '반짝이 먹이(빛방울)를 향해 헤엄쳐 가요!', '가까이 다가가면 자동으로 빛방울을 주울 수 있어요.');
            }
            return true;
          }
        }
      }
    }

    // 3. 내 해변 아지트 커스텀 물고기 클릭 판정 -> 물고기가 즉시 멈춰 마중하고 내 캐릭터가 다가간 뒤 교감창 오픈!
    const fishHitMeshes = [];
    for (const inst of this._sanctFishInstances.values()) {
      if (inst && inst.root && inst.root.visible && inst.root.userData && inst.root.userData.hitMesh) {
        fishHitMeshes.push(inst.root.userData.hitMesh);
      }
    }
    if (fishHitMeshes.length > 0) {
      const fHits = raycaster.intersectObjects(fishHitMeshes, false);
      if (fHits.length > 0 && fHits[0].distance <= 48) {
        const fid = fHits[0].object.userData.fishId;
        const fIdx = (this.myCustomFishes || []).findIndex(f => f && f.id === fid);
        if (fIdx >= 0) {
          const targetF = this.myCustomFishes[fIdx];
          if (targetF && targetF.justHatchedOnCradle) {
            this.selectedMyFishIndex = fIdx;
            this.openMyFishModal(false);
            return true;
          }
          this.sound.ensureReady();
          this.sound.playFishTouch(this.playerPos);
          this.approachSanctuaryFish(fid);
          return true;
        }
      }
    }
    return false;
  }

  _collectSanctuaryFoodOrb(orb) {
    if (!orb || !orb.active) return;
    orb.active = false;
    orb.respawnTimer = 14.0;
    orb.root.visible = false;
    this.sanctuaryFoodCount = (Number(this.sanctuaryFoodCount) || 0) + 1;
    this._syncMyCustomFishBadgeUI();
    if (this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen) {
      this._renderMyFishModal();
    }
    this._saveUserProfile();
    if (this.creaturesMgr) {
      this.creaturesMgr.spawnHeartBubbles(orb.root.position, 8, true);
    }
    this.sound.ensureReady();
    this.sound.playTreasureChime(orb.root.position);
    this.showToast(
      '',
      `빛방울 먹이 획득 (보유 ${this.sanctuaryFoodCount}개)`,
      ''
    );
  }

  _updateMyCustomFishSystem(dt, elapsed) {
    if (!this.world) return;

    // 3D 먹이 던지기 포물선 연출 업데이트
    if (this._activeFeedingOrb && this._activeFeedingOrb.mesh) {
      const fo = this._activeFeedingOrb;
      fo.elapsed += dt;
      const u = Math.min(1, fo.elapsed / Math.max(0.1, fo.duration));
      fo.mesh.position.lerpVectors(fo.start, fo.end, u);
      fo.mesh.position.y += Math.sin(u * Math.PI) * 0.48;
      if (u >= 1) {
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnHeartBubbles(fo.end, 8, true);
        }
        if (this.scene) this.scene.remove(fo.mesh);
        if (typeof this.world.disposeCustomFishMesh === 'function') {
          this.world.disposeCustomFishMesh(fo.mesh);
        }
        this._activeFeedingOrb = null;
      }
    }

    // 3D 진화 오라 빛기둥 업데이트
    if (this._activeEvoPillar && this._activeEvoPillar.group) {
      const ep = this._activeEvoPillar;
      ep.elapsed += dt;
      const u = Math.min(1, ep.elapsed / Math.max(0.2, ep.duration));
      const fade = Math.sin(u * Math.PI);
      if (ep.beamMat) ep.beamMat.opacity = 0.34 * fade;
      if (ep.ring1) {
        ep.ring1.position.y = -0.35 + u * 1.45;
        ep.ring1.scale.setScalar(0.85 + u * 0.65);
        ep.ring1.material.opacity = 0.72 * (1 - u * 0.85);
      }
      if (ep.ring2) {
        ep.ring2.position.y = -0.55 + u * 1.15;
        ep.ring2.scale.setScalar(0.65 + u * 0.95);
        ep.ring2.material.opacity = 0.56 * (1 - u * 0.85);
      }
      if (u >= 1) {
        if (this.scene) this.scene.remove(ep.group);
        if (typeof this.world.disposeCustomFishMesh === 'function') {
          this.world.disposeCustomFishMesh(ep.group);
        }
        this._activeEvoPillar = null;
      }
    }

    // 알 부화 1.3초 알 깨짐 카운트다운 처리
    if (this._eggHatchingSeq) {
      this._eggHatchingSeq.remainSec -= dt;
      if (this._eggHatchingSeq.remainSec <= 0) {
        const seqFishId = this._eggHatchingSeq.fishId;
        this._eggHatchingSeq = null;
        const hatchFish = (this.myCustomFishes || []).find(f => f && f.id === seqFishId);
        if (hatchFish && hatchFish.stage === 'egg') {
          this._completeEggHatchOnCradle(hatchFish);
        }
      }
    }

    // 아기 물고기 요람 -> 바다 입수 포물선 점프 연출 (물고기 뒷모습 팔로우 + 수면 통과 시 '풍덩!' 물보라 연출)
    if (this._babySeaJumpAnim) {
      const ba = this._babySeaJumpAnim;
      const inst = ba.inst;
      if (!inst || !inst.root || this.activeSpace !== 'my_sanctuary') {
        if (this.world && this.world.sanctuaryClamCradle && this.world.sanctuaryClamCradle.root) {
          this.world.sanctuaryClamCradle.root.visible = true;
        }
        this._babySeaJumpAnim = null;
      } else {
        ba.elapsed += dt;
        const u = Math.min(1, Math.max(0, ba.elapsed / Math.max(0.2, ba.duration)));
        const ease = 1 - Math.pow(1 - u, 2.2);
        inst.root.position.lerpVectors(ba.startPos, ba.endPos, ease);
        inst.root.position.y += Math.sin(u * Math.PI) * 1.45;
        const dx = ba.endPos.x - ba.startPos.x;
        const dz = ba.endPos.z - ba.startPos.z;
        const jumpYaw = typeof ba.jumpYaw === 'number' ? ba.jumpYaw : Math.atan2(dx, dz);
        const pitch = -Math.cos(u * Math.PI) * 0.62;
        inst.root.rotation.set(pitch, jumpYaw, Math.sin(u * Math.PI * 4) * 0.12);
        this.world.animateCustomFishMesh(inst.root, elapsed, 1.85, inst);

        if (this.controls) {
          const behindTheta = jumpYaw + Math.PI;
          const isMob = this._isMobileLayout();
          const curPhi = THREE.MathUtils.lerp(isMob ? 1.04 : 1.08, isMob ? 1.00 : 1.04, u);
          const curDist = THREE.MathUtils.lerp(isMob ? 3.25 : 2.75, isMob ? 3.85 : 3.20, u);
          this.controls.setOrbitState(behindTheta, curPhi, curDist, false);
        }

        // 수면 진입 순간(u >= 0.78) 1차 '풍덩!' 수면 물보라 & 입수 사운드
        if (!ba.splashTriggered && u >= 0.78) {
          ba.splashTriggered = true;
          const splashPos = { x: inst.root.position.x, y: -0.52, z: inst.root.position.z };
          if (this.creaturesMgr) {
            this.creaturesMgr.spawnBubbleRing(splashPos, true);
            if (typeof this.creaturesMgr.spawnSwimBubbles === 'function') {
              this.creaturesMgr.spawnSwimBubbles(splashPos, 18, {
                minScale: 0.12,
                maxScale: 0.28,
                spread: 0.85,
                spreadY: 0.45,
                minVy: 1.1,
                maxVy: 2.2,
                wobbleAmp: 0.25,
                opacity: 0.75,
                riseToSurface: false,
                life: 1.35
              });
            }
          }
          this.sound.ensureReady();
          this.sound.playBubbleRing(splashPos);
        }

        if (u >= 1) {
          if (this.world && this.world.sanctuaryClamCradle && this.world.sanctuaryClamCradle.root) {
            this.world.sanctuaryClamCradle.root.visible = true;
          }
          inst.root.rotation.x = 0;
          inst.root.rotation.z = 0;
          // 입수 완료 후 주인을 향해 반갑게 돌아보며 하트 인사!
          if (this.playerPos) {
            inst.root.rotation.y = Math.atan2(this.playerPos.x - ba.endPos.x, this.playerPos.z - ba.endPos.z);
          }
          inst.pettingAnimTimer = 1.8;
          inst.excitedTimer = 2.2;
          inst.observeAnchorX = ba.endPos.x;
          inst.observeAnchorY = ba.endPos.y;
          inst.observeAnchorZ = ba.endPos.z;
          if (this.creaturesMgr) {
            this.creaturesMgr.spawnBubbleRing(ba.endPos, true);
            this.creaturesMgr.spawnHeartBubbles(ba.endPos, 16, true);
          }
          this.sound.ensureReady();
          this.sound.playBubble();
          this.showToast(
            '',
            `'${ba.fishName}'가 풍덩! 내 해변 바다로 들어갔어요`,
            ''
          );
          this._babySeaJumpAnim = null;
        }
      }
    }

    // '먼 대양으로 독립시키기' 6.5초 3막 감동 작별 인사(캐릭터 눈물 인사 + 물고기 뒤돌아보기 유영) 업데이트
    if (this._farewellFishAnim) {
      const fa = this._farewellFishAnim;
      fa.elapsed += dt;
      const inst = fa.inst;
      const odx = typeof fa.outDirX === 'number' ? fa.outDirX : 0;
      const odz = typeof fa.outDirZ === 'number' ? fa.outDirZ : 1;
      const outYaw = Math.atan2(odx, odz);
      const backYaw = Math.atan2(-odx, -odz);
      const baseScale = (inst && inst.root && inst.root.userData && inst.root.userData.stageScale) || 1.15;

      if (inst && inst.root) {
        if (fa.elapsed < 2.2) {
          // [1막: 0.0 ~ 2.2초] 플레이어 바로 앞에서 작별 배럴롤 회전 & 하트 버블 뿜으며 마지막 인사
          const a = (fa.elapsed / 2.2) * Math.PI * 2;
          inst.root.position.x = fa.startPos.x + Math.cos(a) * 0.45;
          inst.root.position.z = fa.startPos.z + Math.sin(a) * 0.45;
          inst.root.position.y = fa.startPos.y + Math.sin(a * 2) * 0.16;
          inst.root.rotation.y = a + Math.PI * 0.5;
          inst.root.rotation.x = 0;
          inst.barrelRollTimer = Math.max(inst.barrelRollTimer || 0, 0.35);
          this.world.animateCustomFishMesh(inst.root, elapsed, 1.35, inst);
        } else if (fa.elapsed < 4.4) {
          // [2막: 2.2 ~ 4.4초] 바다 쪽으로 4.2m 헤엄쳐 나간 뒤, 아쉬운 듯 멈춰 서서 180도 뒤돌아보며(Look-back) 고개 끄덕임 & 마지막 큰 하트 버블!
          if (fa.elapsed < 3.2) {
            const subU = (fa.elapsed - 2.2) / 1.0;
            const ease = subU * subU * (3 - 2 * subU);
            inst.root.position.x = fa.startPos.x + odx * ease * 4.2;
            inst.root.position.z = fa.startPos.z + odz * ease * 4.2;
            inst.root.position.y = fa.startPos.y - ease * 0.18;
            let diff = outYaw - inst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            inst.root.rotation.y += diff * Math.min(1, dt * 8.0);
            inst.root.rotation.x = 0;
            this.world.animateCustomFishMesh(inst.root, elapsed, 1.25, inst);
          } else {
            inst.root.position.x = fa.startPos.x + odx * 4.2;
            inst.root.position.z = fa.startPos.z + odz * 4.2;
            inst.root.position.y = fa.startPos.y - 0.18 + Math.sin((fa.elapsed - 3.2) * 3.5) * 0.05;
            let diff = backYaw - inst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            inst.root.rotation.y += diff * Math.min(1, dt * 7.5);
            // 아쉬운 듯 고개를 위아래로 끄덕이며 인사
            inst.root.rotation.x = Math.sin((fa.elapsed - 3.2) * 7.8) * 0.22;
            if (fa.elapsed >= 3.35 && !fa.lookBackHeartSent) {
              fa.lookBackHeartSent = true;
              if (this.creaturesMgr) {
                this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
                this.creaturesMgr.spawnHeartBubbles(inst.root.position, 20, true);
              }
              this.sound.ensureReady();
              this.sound.playFishTouch(inst.root.position);
            }
            this.world.animateCustomFishMesh(inst.root, elapsed, 0.75, inst);
          }
        } else {
          // [3막: 4.4 ~ 6.5초] 다시 먼바다 수평선을 향해 몸을 돌려 힘차게 헤엄쳐 나가며 서서히 아련하게 작아짐
          const swimU = Math.min(1, (fa.elapsed - 4.4) / 2.1);
          const ease = swimU * swimU;
          const dist = 4.2 + ease * 14.8;
          inst.root.position.x = fa.startPos.x + odx * dist;
          inst.root.position.z = fa.startPos.z + odz * dist;
          inst.root.position.y = fa.startPos.y - 0.18 - ease * 0.35;
          inst.root.rotation.x = 0;
          let diff = outYaw - inst.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          inst.root.rotation.y += diff * Math.min(1, dt * 8.5);
          inst.root.scale.setScalar(Math.max(0.04, baseScale * (1 - swimU * 0.94)));
          this.world.animateCustomFishMesh(inst.root, elapsed, 1.45, inst);
        }
      }
      if (fa.elapsed >= fa.duration) {
        const doneId = fa.fishId;
        const doneName = fa.fishName;
        this._farewellFishAnim = null;
        this._finalizeReleasedCustomFish(doneId, doneName);
      }
    }

    // 1. 내 해변 아지트(my_sanctuary) 전용: 진주 조개 요람 호흡 & 신비의 알 심장박동 & 물고기 평화로운 유영 AI
    if (this.activeSpace === 'my_sanctuary') {
      const hudEls = this._fishHudEls || (this._fishHudEls = {
        swimBanner: document.getElementById('my-fish-swim-slim-banner'),
        swimBannerText: document.getElementById('my-fish-swim-slim-text'),
        petSub: document.getElementById('my-fish-pet-sub'),
        petBtn: document.getElementById('my-fish-care-pet-btn'),
        swimSub: document.getElementById('my-fish-swim-sub'),
        swimBtn: document.getElementById('my-fish-care-swim-btn')
      });

      const cradle = this.world.sanctuaryClamCradle;
      if (cradle && cradle.root) {
        const hasNeighborEgg = Boolean(
          this.visitingNeighborSanctuary &&
          Array.isArray(this.visitingNeighborSanctuary.fishes) &&
          this.visitingNeighborSanctuary.fishes.some(f => f && f.stage === 'egg')
        );
        if (this.visitingNeighborSanctuary && !hasNeighborEgg && cradle.eggGroup) {
          cradle.eggGroup.visible = false;
        }
        if (cradle.wobbleTimer > 0) {
          cradle.wobbleTimer = Math.max(0, cradle.wobbleTimer - dt);
          const w = Math.sin(elapsed * 22) * 0.14 * cradle.wobbleTimer;
          cradle.eggGroup.rotation.z = w;
        } else {
          cradle.eggGroup.rotation.z = 0;
        }
        // 신비의 알 심장박동(Heartbeat) 스케일 호흡 + 진주 조개 요람 중앙 0.76배 안착 + 드래그 회전
        const baseEggScale = typeof cradle.eggBaseScale === 'number' ? cradle.eggBaseScale : 0.76;
        const heartPulse = baseEggScale * (1.0 + Math.sin(elapsed * 2.8) * 0.042);
        cradle.eggGroup.scale.setScalar(heartPulse);
        cradle.eggGroup.position.y = 0.48 + Math.sin(elapsed * 1.8) * 0.024;
        if (cradle.previewActive && typeof this.cradlePreviewRotY === 'number') {
          cradle.eggGroup.rotation.y = this.cradlePreviewRotY;
        }
        cradle.eggRing.rotation.z = elapsed * 0.85;
        if (cradle.eggRing2) {
          cradle.eggRing2.rotation.z = -elapsed * 0.68;
        }
        if (Array.isArray(cradle.eggSparkleNodes)) {
          for (let i = 0; i < cradle.eggSparkleNodes.length; i++) {
            const sp = cradle.eggSparkleNodes[i];
            const a = elapsed * 1.25 + sp.phase;
            sp.mesh.position.set(
              Math.cos(a) * sp.radius,
              Math.sin(a * 1.6) * sp.yAmp,
              Math.sin(a) * sp.radius
            );
            sp.mesh.rotation.y = a;
          }
        }
        if (Array.isArray(cradle.cradleBubbleNodes)) {
          for (let i = 0; i < cradle.cradleBubbleNodes.length; i++) {
            const bn = cradle.cradleBubbleNodes[i];
            const cycle = (elapsed * bn.speed + bn.phase) % 1.0;
            const ang = bn.ang + Math.sin(elapsed * 0.9 + bn.phase) * 0.14;
            bn.mesh.position.set(
              Math.cos(ang) * bn.radius,
              0.22 + cycle * 0.95,
              Math.sin(ang) * bn.radius
            );
            bn.mesh.scale.setScalar(Math.max(0.2, Math.sin(cycle * Math.PI)));
          }
        }

        // 상단 진주 조개 뚜껑: 약 68도(-1.18 rad)로 우아하게 열려 입체적인 아치형 배경 유지
        cradle.upperLidPivot.rotation.x = -1.18 + Math.sin(elapsed * 1.2) * 0.035;
        cradle.haloMat.opacity = 0.36 + Math.sin(elapsed * 1.8) * 0.10;
      }

      if (Array.isArray(this.world.sanctuaryFoodOrbs)) {
        let activeOrbCount = 0;
        for (let i = 0; i < this.world.sanctuaryFoodOrbs.length; i++) {
          if (this.world.sanctuaryFoodOrbs[i] && this.world.sanctuaryFoodOrbs[i].active) {
            activeOrbCount++;
          }
        }
        for (let i = 0; i < this.world.sanctuaryFoodOrbs.length; i++) {
          const orb = this.world.sanctuaryFoodOrbs[i];
          if (!orb) continue;
          if (!orb.active) {
            orb.respawnTimer -= dt;
            // 수중 빛방울 먹이는 동시에 최대 3개까지만 활성화되도록 유지
            if (orb.respawnTimer <= 0 && activeOrbCount < 3) {
              orb.active = true;
              orb.root.visible = true;
              activeOrbCount++;
            }
            continue;
          }
          orb.root.position.y = orb.baseY + Math.sin(elapsed * 1.8 + orb.phase) * 0.12;
          orb.ringMesh.rotation.z = elapsed * 1.2 + orb.phase;
          const pulse = 0.92 + Math.sin(elapsed * 2.8 + orb.phase) * 0.10;
          orb.auraMesh.scale.setScalar(pulse);

          if (this.playerPos && this.waterState !== 'land') {
            const dx = this.playerPos.x - orb.x;
            const dz = this.playerPos.z - orb.z;
            const dy = (this.playerPos.y || 0) - orb.root.position.y;
            const distSq = dx * dx + dz * dz;
            // 같이 수영 중일 때는 3.8m 반경의 빛방울이 자석처럼 캐릭터 쪽으로 끌려와 자동 획득!
            if (this.sanctuarySwimWithFishSession && distSq <= 3.8 * 3.8) {
              orb.x += dx * Math.min(1, dt * 4.5);
              orb.z += dz * Math.min(1, dt * 4.5);
              orb.root.position.x = orb.x;
              orb.root.position.z = orb.z;
            }
            if (distSq <= 2.35 * 2.35 && Math.abs(dy) <= 2.4) {
              this._collectSanctuaryFoodOrb(orb);
            }
          }
        }
      }

      // 6초 같이 헤엄치기: 플레이어 이동은 _updatePlayerMovement(dt)에서 단일 처리하고, 여기서는 타이머·3D 버블 링 통과 배럴 롤·완료 보상만 처리!
      if (this.sanctuarySwimWithFishSession) {
        const sess = this.sanctuarySwimWithFishSession;
        sess.remainSec -= dt;
        const swimBanner = hudEls.swimBanner;
        const swimBannerText = hudEls.swimBannerText;
        const swimFish = (this.myCustomFishes || []).find(f => f && f.id === sess.fishId);
        if (swimBannerText && swimFish) {
          const nextBannerTxt = `'${swimFish.name}'와 물방울 고리 수영 중 (${Math.max(1, Math.ceil(sess.remainSec))}초)`;
          if (this._lastSwimBannerText !== nextBannerTxt) {
            this._lastSwimBannerText = nextBannerTxt;
            swimBannerText.textContent = nextBannerTxt;
          }
        }

        // 3D 버블 링 회전 및 물고기 통과 체크
        const partnerInst = this._sanctFishInstances.get(sess.fishId);
        if (Array.isArray(this._sanctSwimBubbleRings)) {
          for (let i = 0; i < this._sanctSwimBubbleRings.length; i++) {
            const br = this._sanctSwimBubbleRings[i];
            if (!br || !br.mesh) continue;
            br.mesh.rotation.z = elapsed * 1.6 + i;
            if (!br.passed && partnerInst && partnerInst.root) {
              const d = Math.hypot(
                partnerInst.root.position.x - br.mesh.position.x,
                partnerInst.root.position.z - br.mesh.position.z
              );
              if (d <= 1.55) {
                br.passed = true;
                if (br.mat) {
                  br.mat.color.setHex(0xfef08a);
                  br.mat.opacity = 0.92;
                }
                partnerInst.barrelRollTimer = 0.85;
                if (this.creaturesMgr) {
                  this.creaturesMgr.spawnHeartBubbles(br.mesh.position, 8, true);
                }
                this.sound.ensureReady();
                this.sound.playBubble();
              }
            } else if (br.passed) {
              br.mesh.scale.multiplyScalar(1 + dt * 1.4);
              if (br.mat) {
                br.mat.opacity = Math.max(0, br.mat.opacity - dt * 1.2);
              }
            }
          }
        }

        if (sess.remainSec <= 0) {
          const prevStyle = sess.prevSwimStyle || 'breaststroke';
          this.sanctuarySwimWithFishSession = null;
          this._clearSanctuarySwimBubbleRings();
          if (swimBanner && !swimBanner.classList.contains('hidden')) {
            swimBanner.classList.add('hidden');
          }
          if (this.player && typeof this.player.setSwimStyle === 'function') {
            this.player.setSwimStyle(prevStyle, false);
          }
          if (swimFish && swimFish.stage !== 'egg') {
            const inst = this._sanctFishInstances.get(swimFish.id);
            if (inst && inst.root) {
              inst.observeAnchorX = inst.root.position.x;
              inst.observeAnchorY = inst.root.position.y;
              inst.observeAnchorZ = inst.root.position.z;
              inst.aiState = 'hover';
              inst.aiTimer = 5.5;
              if (this.creaturesMgr) {
                inst.pettingAnimTimer = 1.8;
                this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
                this.creaturesMgr.spawnHeartBubbles(inst.root.position, 14, true);
              }
            }
            this.sound.ensureReady();
            this.sound.playTreasureChime(this.playerPos);
            if (this.player) this.player.triggerHappy(1.8);
            this._setupTwoShotFishObservePose(swimFish);
            this._applyCustomFishGrowthGain(swimFish, 15, 'swim', '6초 같이 헤엄치기 완료');
          }
        }
      }

      // 하단 3D 라이브 교감 바의 쓰다듬기 쿨타임(12초) & 6초 같이수영 진행 상태 실시간 표시 (값이 실제로 바뀔 때만 DOM 갱신)
      if (this.isSanctuaryFishObserveOpen) {
        const nowSec = performance.now() * 0.001;
        const petSub = hudEls.petSub;
        const petBtn = hudEls.petBtn;
        const swimSub = hudEls.swimSub;
        const swimBtn = hudEls.swimBtn;
        const curFish = (this.myCustomFishes || [])[this.selectedMyFishIndex];
        if (curFish && curFish.stage !== 'egg') {
          const remCd = Math.max(0, Math.ceil((this.fishPetCooldownUntil || 0) - nowSec));
          const nextPetTxt = remCd > 0
            ? `${remCd}초`
            : (curFish.stage !== 'adult' ? (curFish.wish === 'pet' ? '+13%' : '+8%') : '');
          if (petSub && this._lastPetSubText !== nextPetTxt) {
            this._lastPetSubText = nextPetTxt;
            petSub.textContent = nextPetTxt;
          }
          const isPetCooldown = remCd > 0;
          if (petBtn && this._lastPetCooldownState !== isPetCooldown) {
            this._lastPetCooldownState = isPetCooldown;
            petBtn.classList.toggle('on-cooldown', isPetCooldown);
          }
          const isSwimmingThis = Boolean(this.sanctuarySwimWithFishSession && this.sanctuarySwimWithFishSession.fishId === curFish.id);
          const nextSwimTxt = isSwimmingThis
            ? `${Math.max(1, Math.ceil(this.sanctuarySwimWithFishSession.remainSec))}초`
            : (curFish.stage !== 'adult' ? (curFish.wish === 'swim' ? '+20%' : '+15%') : '');
          if (swimSub && this._lastSwimSubText !== nextSwimTxt) {
            this._lastSwimSubText = nextSwimTxt;
            swimSub.textContent = nextSwimTxt;
          }
          if (swimBtn && this._lastSwimActiveState !== isSwimmingThis) {
            this._lastSwimActiveState = isSwimmingThis;
            swimBtn.classList.toggle('swimming-active', isSwimmingThis);
          }
        }
      }

      const activeCustomFish = this.isFishCustomizingOpen
        ? (this.myCustomFishes || [])[this.selectedMyFishIndex]
        : null;

      for (const inst of this._sanctFishInstances.values()) {
        if (!inst || !inst.root || !inst.fishRef) continue;
        if (this.visitingNeighborSanctuary) {
          inst.root.visible = false;
          continue;
        }
        if (this._farewellFishAnim && this._farewellFishAnim.fishId === inst.id) continue;
        if (this._babySeaJumpAnim && this._babySeaJumpAnim.fishId === inst.id) continue;
        if (inst.excitedTimer > 0) inst.excitedTimer = Math.max(0, inst.excitedTimer - dt);
        if (inst.pettingAnimTimer > 0) inst.pettingAnimTimer = Math.max(0, inst.pettingAnimTimer - dt);
        if (inst.eatingAnimTimer > 0) inst.eatingAnimTimer = Math.max(0, inst.eatingAnimTimer - dt);
        if (inst.barrelRollTimer > 0) inst.barrelRollTimer = Math.max(0, inst.barrelRollTimer - dt);
        if (inst.evolvingAnimTimer > 0) inst.evolvingAnimTimer = Math.max(0, inst.evolvingAnimTimer - dt);

        // 메인 해변 외출중(habitat === 'public')인 물고기는 개인 해변에서 완전히 숨김 (단, 꾸미기 미리보기 중일 때만 표시)
        if (inst.fishRef.habitat === 'public' && !(activeCustomFish && activeCustomFish.id === inst.id)) {
          inst.root.visible = false;
          continue;
        }
        inst.root.visible = true;

        // 3D 라이브 꾸미기 모드에서 선택된 물고기는 제자리에서 마우스 드래그로 360도 돌려볼 수 있도록 고정!
        if (activeCustomFish && activeCustomFish.id === inst.id) {
          this.world.animateCustomFishMesh(inst.root, elapsed, 0.45, inst);
          continue;
        }

        // 알에서 갓 태어나 조개 요람 진주 방석 위에 앉아 있는 아기 물고기!
        if (inst.fishRef.stage === 'baby' && inst.fishRef.justHatchedOnCradle && cradle) {
          inst.root.position.set(cradle.x, cradle.y + 0.52 + Math.sin(elapsed * 3.2) * 0.04, cradle.z);
          const cradleFrontYaw = (cradle.root && typeof cradle.root.rotation.y === 'number')
            ? cradle.root.rotation.y
            : 0.34;
          inst.root.rotation.y = cradleFrontYaw;
          this.world.animateCustomFishMesh(inst.root, elapsed, 1.15, inst);
          continue;
        }

        const isSwimPartner = Boolean(
          this.sanctuarySwimWithFishSession &&
          this.sanctuarySwimWithFishSession.fishId === inst.id &&
          this.playerPos &&
          this.waterState !== 'land'
        );

        const isApproachingMe = Boolean(
          this.approachingSanctuaryFishId &&
          this.approachingSanctuaryFishId === inst.id &&
          this.playerPos
        );

        const isBeingObservedNear = Boolean(
          this.isSanctuaryFishObserveOpen &&
          !isSwimPartner &&
          ((this.myCustomFishes || [])[this.selectedMyFishIndex] && (this.myCustomFishes || [])[this.selectedMyFishIndex].id === inst.id) &&
          this.playerPos
        );

        if (isSwimPartner) {
          const sess = this.sanctuarySwimWithFishSession;
          const swimAng = (sess && typeof sess.swimAngle === 'number') ? sess.swimAngle + 0.08 : 0.85;
          const r = (sess && sess.orbitR) ? sess.orbitR - 0.65 : 12.8;
          const safeSwim = this._ensureSanctuaryFishDeepWaterPos(Math.cos(swimAng) * r, Math.sin(swimAng) * r, 12.6, 16.8);
          const targetX = safeSwim.x;
          const targetZ = safeSwim.z;
          const gY = safeSwim.gY;
          const targetY = this._clampFishSafeWaterY(this.playerPos.y + 0.08, gY, 0.82, -1.10);
          const dx = targetX - inst.root.position.x;
          const dy = targetY - inst.root.position.y;
          const dz = targetZ - inst.root.position.z;
          const lerpRate = Math.min(1, dt * 6.2);
          inst.root.position.x += dx * lerpRate;
          inst.root.position.y += dy * lerpRate;
          inst.root.position.z += dz * lerpRate;
          const safeCur = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
          inst.root.position.x = safeCur.x;
          inst.root.position.z = safeCur.z;
          inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, safeCur.gY, 0.82, -1.10);
          const desiredYaw = Math.atan2(-Math.sin(swimAng), Math.cos(swimAng));
          let diff = desiredYaw - inst.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          inst.root.rotation.y += diff * Math.min(1, dt * 6.8);
          this.world.animateCustomFishMesh(inst.root, elapsed, 1.35, inst);
          continue;
        }

        // 유저가 물고기를 클릭해 다가오는 중이거나 교감창이 열려 있을 때:
        // 투샷 아이컨택 구도에서 물고기가 내 캐릭터의 오른쪽에 차분히 떠서 바라봄!
        if (isApproachingMe || isBeingObservedNear) {
          const rawAnchorX = typeof inst.observeAnchorX === 'number' ? inst.observeAnchorX : inst.root.position.x;
          const rawAnchorZ = typeof inst.observeAnchorZ === 'number' ? inst.observeAnchorZ : inst.root.position.z;
          const safeAnchor = this._ensureSanctuaryFishDeepWaterPos(rawAnchorX, rawAnchorZ, 12.4, 16.8);
          const anchorX = safeAnchor.x;
          const anchorZ = safeAnchor.z;
          const gY = safeAnchor.gY;
          const baseAnchorY = typeof inst.observeAnchorY === 'number'
            ? this._clampFishSafeWaterY(inst.observeAnchorY, gY, 0.82, -1.10)
            : this._clampFishSafeWaterY(inst.root.position.y, gY, 0.82, -1.10);
          const targetY = this._clampFishSafeWaterY(
            baseAnchorY + Math.sin(elapsed * 0.55 + (inst.phase || 0)) * 0.035,
            gY,
            0.82,
            -1.10
          );

          inst.root.position.x += (anchorX - inst.root.position.x) * Math.min(1, dt * 4.5);
          inst.root.position.y += (targetY - inst.root.position.y) * Math.min(1, dt * 3.5);
          inst.root.position.z += (anchorZ - inst.root.position.z) * Math.min(1, dt * 4.5);

          if (this.playerPos) {
            const faceYaw = Math.atan2(this.playerPos.x - inst.root.position.x, this.playerPos.z - inst.root.position.z);
            let diff = faceYaw - inst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            inst.root.rotation.y += diff * Math.min(1, dt * 4.8);
          }
          this.world.animateCustomFishMesh(inst.root, elapsed, 0.72, inst);
          continue;
        }

        // 평상시 자유 유영 AI: 진주 조개 요람 앞바다 구역을 경쾌하고 생동감 있게 유영(glide 4.5~7.0초, 짧은 호흡 hover 0.7~1.4초)!
        inst.aiTimer = (typeof inst.aiTimer === 'number' ? inst.aiTimer : 4.5) - dt;
        if (inst.aiTimer <= 0) {
          if (inst.aiState === 'glide') {
            inst.aiState = 'hover';
            inst.aiTimer = 0.7 + Math.random() * 0.7;
          } else {
            inst.aiState = 'glide';
            inst.aiTimer = 4.5 + Math.random() * 2.5;
            const cAng = cradle ? Math.atan2(cradle.z, cradle.x) : 0.785;
            const targetAng = cAng + (Math.random() - 0.5) * 0.68;
            const targetR = 13.0 + Math.random() * 3.4;
            const candX = Math.cos(targetAng) * targetR;
            const candZ = Math.sin(targetAng) * targetR;
            const stepDx = candX - inst.root.position.x;
            const stepDz = candZ - inst.root.position.z;
            const stepDist = Math.hypot(stepDx, stepDz);
            const maxStep = 5.5;
            let rawWpX = candX;
            let rawWpZ = candZ;
            if (stepDist > maxStep) {
              rawWpX = inst.root.position.x + (stepDx / stepDist) * maxStep;
              rawWpZ = inst.root.position.z + (stepDz / stepDist) * maxStep;
            }
            const safeWp = this._ensureSanctuaryFishDeepWaterPos(rawWpX, rawWpZ, 12.8, 16.5);
            inst.wpX = safeWp.x;
            inst.wpZ = safeWp.z;
          }
        }

        const safeBefore = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
        inst.root.position.x = safeBefore.x;
        inst.root.position.z = safeBefore.z;
        const gY = safeBefore.gY;
        const calmTargetY = this._clampFishSafeWaterY(
          (inst.depthPref || -1.45) + Math.sin(elapsed * 0.72 + (inst.phase || 0)) * 0.065,
          gY,
          0.82,
          -1.10
        );
        inst.root.position.y += (calmTargetY - inst.root.position.y) * Math.min(1, dt * 3.2);
        inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, gY, 0.82, -1.10);

        if (inst.aiState === 'glide' && typeof inst.wpX === 'number' && typeof inst.wpZ === 'number') {
          const dx = inst.wpX - inst.root.position.x;
          const dz = inst.wpZ - inst.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= 0.35) {
            inst.aiState = 'hover';
            inst.aiTimer = 0.7 + Math.random() * 0.7;
            this.world.animateCustomFishMesh(inst.root, elapsed, 0.75, inst);
          } else {
            const glideSpeed = Math.min(1.75, 1.35 + (inst.speed || 0.25) * 0.55);
            const moveStep = Math.min(dist, glideSpeed * dt);
            inst.root.position.x += (dx / dist) * moveStep;
            inst.root.position.z += (dz / dist) * moveStep;
            const safeNext = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
            inst.root.position.x = safeNext.x;
            inst.root.position.z = safeNext.z;
            inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, safeNext.gY, 0.82, -1.10);
            const desiredYaw = Math.atan2(dx, dz);
            let diff = desiredYaw - inst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            inst.root.rotation.y += diff * Math.min(1, dt * 5.2);
            this.world.animateCustomFishMesh(inst.root, elapsed, 1.35, inst);
          }
        } else {
          // 제자리 짧은 호흡(Hover): 탄력 있게 지느러미를 살랑이며 다음 유영 준비
          this.world.animateCustomFishMesh(inst.root, elapsed, 0.75, inst);
        }

        inst.observeAnchorX = inst.root.position.x;
        inst.observeAnchorY = inst.root.position.y;
        inst.observeAnchorZ = inst.root.position.z;
      }

      // 이웃 해변 방문 중일 때: 이웃이 키운 물고기들(최대 5마리) 유영 및 교감 애니메이션 업데이트
      if (this.visitingNeighborSanctuary && this._neighborSanctFishInstances && this._neighborSanctFishInstances.size > 0) {
        for (const inst of this._neighborSanctFishInstances.values()) {
          if (!inst || !inst.root) continue;
          inst.root.visible = true;
          if (inst.excitedTimer > 0) inst.excitedTimer = Math.max(0, inst.excitedTimer - dt);
          if (inst.pettingAnimTimer > 0) inst.pettingAnimTimer = Math.max(0, inst.pettingAnimTimer - dt);
          if (inst.barrelRollTimer > 0) inst.barrelRollTimer = Math.max(0, inst.barrelRollTimer - dt);
          if (inst.happySpinTimer > 0) inst.happySpinTimer = Math.max(0, inst.happySpinTimer - dt);

          // 이웃이 방금 부화시켜 조개 요람 진주 방석 위에 앉아 있는 아기 물고기!
          if (inst.fishData && inst.fishData.stage === 'baby' && inst.fishData.justHatchedOnCradle && cradle) {
            inst.root.position.set(cradle.x, cradle.y + 0.52 + Math.sin(elapsed * 3.2) * 0.04, cradle.z);
            if (this.playerPos) {
              inst.root.rotation.y = Math.atan2(this.playerPos.x - cradle.x, this.playerPos.z - cradle.z);
            }
            this.world.animateCustomFishMesh(inst.root, elapsed, 1.15, inst);
            continue;
          }

          const isSwimmingWithThis = Boolean(
            this.swimTogetherSession &&
            inst.creatureAdapter &&
            this.swimTogetherSession.creature === inst.creatureAdapter &&
            this.playerPos &&
            this.waterState !== 'land'
          );
          const isBeingObserved = Boolean(
            this.observingCreature &&
            inst.creatureAdapter &&
            this.observingCreature === inst.creatureAdapter &&
            this.playerPos
          );

          if (isSwimmingWithThis) {
            inst._swimHeartAcc = (inst._swimHeartAcc || 0) + dt;
            if (inst._swimHeartAcc >= 0.72 && this.creaturesMgr) {
              inst._swimHeartAcc = 0;
              this.creaturesMgr.spawnHeartBubbles(inst.root.position, 3, true);
            }
            const sess = this.swimTogetherSession;
            const turnDir = (sess && sess.turnDir) || 1;
            const curR = (sess && sess.orbitR)
              ? sess.orbitR
              : Math.max(13.2, Math.min(16.2, Math.hypot(inst.root.position.x, inst.root.position.z)));
            const curAng = (sess && typeof sess.swimAng === 'number')
              ? sess.swimAng
              : Math.atan2(inst.root.position.z, inst.root.position.x);
            const nextAng = curAng + turnDir * dt * 0.18;
            if (sess) {
              sess.swimAng = nextAng;
              sess.orbitR = curR;
            }
            const safeSwim = this._ensureSanctuaryFishDeepWaterPos(Math.cos(nextAng) * curR, Math.sin(nextAng) * curR, 12.8, 16.5);
            const tx = safeSwim.x;
            const tz = safeSwim.z;
            const gY = safeSwim.gY;
            const ty = this._clampFishSafeWaterY(
              (this.playerPos ? this.playerPos.y : -1.4) + Math.sin(elapsed * 2.2) * 0.06,
              gY,
              0.82,
              -1.10
            );
            inst.root.position.set(tx, ty, tz);
            inst.root.rotation.y = Math.atan2(-Math.sin(nextAng) * turnDir, Math.cos(nextAng) * turnDir);
            this.world.animateCustomFishMesh(inst.root, elapsed, 1.35, inst);
            continue;
          }

          if (isBeingObserved) {
            const safeObs = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
            inst.root.position.x = safeObs.x;
            inst.root.position.z = safeObs.z;
            const gY = safeObs.gY;
            const ty = this._clampFishSafeWaterY(
              (inst.depthPref || -1.45) + Math.sin(elapsed * 0.65 + (inst.phase || 0)) * 0.04,
              gY,
              0.82,
              -1.10
            );
            inst.root.position.y += (ty - inst.root.position.y) * Math.min(1, dt * 3.5);
            inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, gY, 0.82, -1.10);
            if (this.playerPos) {
              const faceYaw = Math.atan2(this.playerPos.x - inst.root.position.x, this.playerPos.z - inst.root.position.z);
              let diff = faceYaw - inst.root.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              inst.root.rotation.y += diff * Math.min(1, dt * 5.0);
            }
            this.world.animateCustomFishMesh(inst.root, elapsed, 0.85, inst);
            continue;
          }

          inst.aiTimer = (typeof inst.aiTimer === 'number' ? inst.aiTimer : 4.2) - dt;
          if (inst.aiTimer <= 0) {
            if (inst.aiState === 'glide') {
              inst.aiState = 'hover';
              inst.aiTimer = 0.8 + Math.random() * 0.8;
            } else {
              inst.aiState = 'glide';
              inst.aiTimer = 4.5 + Math.random() * 2.5;
              const cAng = cradle ? Math.atan2(cradle.z, cradle.x) : 0.785;
              const targetAng = cAng + (Math.random() - 0.5) * 0.72;
              const targetR = 13.0 + Math.random() * 3.5;
              const safeWp = this._ensureSanctuaryFishDeepWaterPos(
                Math.cos(targetAng) * targetR,
                Math.sin(targetAng) * targetR,
                12.8,
                16.5
              );
              inst.wpX = safeWp.x;
              inst.wpZ = safeWp.z;
            }
          }

          const safeCur = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
          inst.root.position.x = safeCur.x;
          inst.root.position.z = safeCur.z;
          const gY = safeCur.gY;
          const calmY = this._clampFishSafeWaterY(
            (inst.depthPref || -1.45) + Math.sin(elapsed * 0.72 + (inst.phase || 0)) * 0.065,
            gY,
            0.82,
            -1.10
          );
          inst.root.position.y += (calmY - inst.root.position.y) * Math.min(1, dt * 3.2);
          inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, gY, 0.82, -1.10);

          if (inst.aiState === 'glide' && typeof inst.wpX === 'number' && typeof inst.wpZ === 'number') {
            const dx = inst.wpX - inst.root.position.x;
            const dz = inst.wpZ - inst.root.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 0.35) {
              inst.aiState = 'hover';
              inst.aiTimer = 0.8 + Math.random() * 0.8;
              this.world.animateCustomFishMesh(inst.root, elapsed, 0.75, inst);
            } else {
              const glideSpeed = 1.42;
              const moveStep = Math.min(dist, glideSpeed * dt);
              inst.root.position.x += (dx / dist) * moveStep;
              inst.root.position.z += (dz / dist) * moveStep;
              const safeNext = this._ensureSanctuaryFishDeepWaterPos(inst.root.position.x, inst.root.position.z, 12.6, 16.8);
              inst.root.position.x = safeNext.x;
              inst.root.position.z = safeNext.z;
              inst.root.position.y = this._clampFishSafeWaterY(inst.root.position.y, safeNext.gY, 0.82, -1.10);
              const desiredYaw = Math.atan2(dx, dz);
              let diff = desiredYaw - inst.root.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              inst.root.rotation.y += diff * Math.min(1, dt * 5.0);
              this.world.animateCustomFishMesh(inst.root, elapsed, 1.32, inst);
            }
          } else {
            this.world.animateCustomFishMesh(inst.root, elapsed, 0.75, inst);
          }
        }
      }

      // 3D 응원 조개(분홍 가리비) 팝 애니메이션 및 빛나는 구슬 회전 업데이트
      if (Array.isArray(this._neighborCheerShellMeshes) && this._neighborCheerShellMeshes.length > 0) {
        for (let i = 0; i < this._neighborCheerShellMeshes.length; i++) {
          const cs = this._neighborCheerShellMeshes[i];
          if (!cs) continue;
          if (cs.userData.popTimer > 0) {
            cs.userData.popTimer = Math.max(0, cs.userData.popTimer - dt);
            const t = 1 - cs.userData.popTimer / 0.55;
            const bounce = t < 0.7 ? (t / 0.7) * 1.18 : 1.18 - ((t - 0.7) / 0.3) * 0.18;
            cs.scale.setScalar(Math.max(0.1, bounce));
          } else {
            cs.scale.setScalar(1.0);
          }
          const aura = cs.userData.msgAura;
          if (aura && aura.userData && aura.userData.noteOrb) {
            aura.userData.noteOrb.position.y = 0.24 + Math.sin(elapsed * 2.8 + i * 0.9) * 0.04;
            aura.userData.noteOrb.rotation.y += dt * 1.4;
          }
        }
      }
    }

    // 2. 메인 해변(public) 외출 성체 물고기 유영 (자유 유영 'free' vs 단짝 동행 'buddy' + 안전 수심 보장 & 해저 바닥 클램프)
    if (this.activeSpace === 'public' && this._publicOutingFishInstance && this._publicOutingFishInstance.root && this.playerPos) {
      const pInst = this._publicOutingFishInstance;
      pInst.root.visible = true;
      if (pInst.excitedTimer > 0) pInst.excitedTimer = Math.max(0, pInst.excitedTimer - dt);
      if (pInst.pettingAnimTimer > 0) pInst.pettingAnimTimer = Math.max(0, pInst.pettingAnimTimer - dt);
      if (pInst.barrelRollTimer > 0) pInst.barrelRollTimer = Math.max(0, pInst.barrelRollTimer - dt);

      const isSwimmingWithThis = Boolean(
        this.swimTogetherSession &&
        pInst.creatureAdapter &&
        this.swimTogetherSession.creature === pInst.creatureAdapter
      );
      const isBeingObserved = Boolean(
        this.observingCreature &&
        (this.observingCreature === pInst.creatureAdapter || this.observingCreature.instanceRef === pInst)
      );

      if (isSwimmingWithThis) {
        // 5.5초 함께 유영 진행 중: 하트 방울을 피워 올리며 앞바다 깊은 물 궤도를 유영하고, _updatePlayerMovement에서 플레이어가 옆을 나란히 동행!
        pInst._swimHeartAcc = (pInst._swimHeartAcc || 0) + dt;
        if (pInst._swimHeartAcc >= 0.72 && this.creaturesMgr) {
          pInst._swimHeartAcc = 0;
          this.creaturesMgr.spawnHeartBubbles(pInst.root.position, 3, true);
        }
        const sess = this.swimTogetherSession;
        const turnDir = (sess && sess.turnDir) || 1;
        const curR = (sess && sess.orbitR)
          ? sess.orbitR
          : Math.max(28.2, Math.min(42.0, Math.hypot(pInst.root.position.x, pInst.root.position.z)));
        const curAng = (sess && typeof sess.swimAng === 'number')
          ? sess.swimAng
          : Math.atan2(pInst.root.position.z, pInst.root.position.x);
        const nextAng = curAng + turnDir * dt * 0.14;
        if (sess) {
          sess.swimAng = nextAng;
          sess.orbitR = curR;
        }
        const safeSwim = this._ensurePublicFishDeepWaterPos(Math.cos(nextAng) * curR, Math.sin(nextAng) * curR, 28.2);
        const tx = safeSwim.x;
        const tz = safeSwim.z;
        const ty = this._clampFishSafeWaterY(
          this.playerPos.y + Math.sin(elapsed * 2.2) * 0.08,
          safeSwim.gY,
          0.85,
          -0.58
        );
        pInst.root.position.set(tx, ty, tz);
        pInst.root.rotation.y = Math.atan2(-Math.sin(nextAng) * turnDir, Math.cos(nextAng) * turnDir);
        this.world.animateCustomFishMesh(pInst.root, elapsed, 1.45, pInst);
      } else if (isBeingObserved) {
        // 메인 해변에서 내 물고기를 클릭해 관찰/교감 중일 때(free 및 buddy 모두): 무한 공전을 막기 위해 제자리 안전 수심에서 차분히 머물며 플레이어를 바라봄!
        pInst.affectionLoopPhase = 0;
        const safeObs = this._ensurePublicFishDeepWaterPos(pInst.root.position.x, pInst.root.position.z, 25.5);
        pInst.root.position.x = safeObs.x;
        pInst.root.position.z = safeObs.z;
        pInst.root.position.y = this._clampFishSafeWaterY(
          pInst.root.position.y + Math.sin(elapsed * 2.2) * 0.003,
          safeObs.gY,
          0.85,
          -0.55
        );
        const tr = Math.atan2(this.playerPos.x - pInst.root.position.x, this.playerPos.z - pInst.root.position.z);
        let diff = tr - pInst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        pInst.root.rotation.y += diff * Math.min(1, dt * 5.2);
        this.world.animateCustomFishMesh(pInst.root, elapsed, 0.78, pInst);
      } else if (pInst.fishRef && pInst.fishRef.publicMode === 'free') {
        // [자유 유영 모드 ('free')]: 메인 해변 앞바다 깊은 물(반경 26~38m, 수심 -1.2~-2.5m)을 경쾌하게 스스로 헤엄침
        pInst.aiTimer = (typeof pInst.aiTimer === 'number' ? pInst.aiTimer : 4.5) - dt;
        if (pInst.aiTimer <= 0 || typeof pInst.wpX !== 'number' || typeof pInst.wpZ !== 'number') {
          if (pInst.aiState === 'glide') {
            pInst.aiState = 'hover';
            pInst.aiTimer = 0.8 + Math.random() * 0.7;
          } else {
            pInst.aiState = 'glide';
            pInst.aiTimer = 4.5 + Math.random() * 2.5;
            const ang = (Math.PI * 0.16) + Math.random() * (Math.PI * 0.68);
            const rad = 26.2 + Math.random() * 11.5;
            const safeWp = this._ensurePublicFishDeepWaterPos(
              Math.cos(ang) * rad,
              Math.max(16.5, Math.sin(ang) * rad),
              26.0
            );
            pInst.wpX = safeWp.x;
            pInst.wpZ = safeWp.z;
          }
        }

        if (pInst.aiState === 'glide') {
          let vx = pInst.wpX - pInst.root.position.x;
          let vz = pInst.wpZ - pInst.root.position.z;
          const dist = Math.hypot(vx, vz);
          if (dist <= 0.48) {
            pInst.aiState = 'hover';
            pInst.aiTimer = 0.8 + Math.random() * 0.7;
            this.world.animateCustomFishMesh(pInst.root, elapsed, 0.75, pInst);
          } else {
            vx = (vx / dist) * 1.65;
            vz = (vz / dist) * 1.65;
            // 주변 야생 바다 생물 교감/반발 체크 (0.25초 주기 경량화 & AABB 사전 필터)
            pInst._creatureGreetCheckAcc = (pInst._creatureGreetCheckAcc || 0) + dt;
            if (pInst._creatureGreetCheckAcc >= 0.25) {
              pInst._creatureGreetCheckAcc = 0;
              let pushX = 0;
              let pushZ = 0;
              if (this.creaturesMgr && Array.isArray(this.creaturesMgr.creatures)) {
                for (let i = 0; i < this.creaturesMgr.creatures.length; i++) {
                  const c = this.creaturesMgr.creatures[i];
                  if (!c || !c.mesh || !c.mesh.visible) continue;
                  const cdx = pInst.root.position.x - c.mesh.position.x;
                  const cdz = pInst.root.position.z - c.mesh.position.z;
                  if (Math.abs(cdx) < 2.2 && Math.abs(cdz) < 2.2) {
                    const distSq = cdx * cdx + cdz * cdz;
                    if (distSq > 0.0001 && distSq < 4.84) {
                      const cDist = Math.sqrt(distSq);
                      const push = (2.2 - cDist) * 1.15;
                      pushX += (cdx / cDist) * push;
                      pushZ += (cdz / cDist) * push;
                    }
                  }
                }
              }
              pInst._cachedSepVx = pushX;
              pInst._cachedSepVz = pushZ;
            }
            vx += (pInst._cachedSepVx || 0);
            vz += (pInst._cachedSepVz || 0);
            pInst.root.position.x += vx * dt;
            pInst.root.position.z += vz * dt;
            const desiredYaw = Math.atan2(vx, vz);
            let diff = desiredYaw - pInst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            pInst.root.rotation.y += diff * Math.min(1, dt * 5.2);
            this.world.animateCustomFishMesh(pInst.root, elapsed, 1.35, pInst);
          }
        } else {
          this.world.animateCustomFishMesh(pInst.root, elapsed, 0.75, pInst);
        }

        const safeFreePos = this._ensurePublicFishDeepWaterPos(pInst.root.position.x, pInst.root.position.z, 25.5);
        pInst.root.position.x = safeFreePos.x;
        pInst.root.position.z = safeFreePos.z;
        const targetY = this._clampFishSafeWaterY(
          -1.65 + Math.sin(elapsed * 0.85) * 0.18,
          safeFreePos.gY,
          0.85,
          -0.58
        );
        pInst.root.position.y += (targetY - pInst.root.position.y) * Math.min(1, dt * 3.5);
        pInst.root.position.y = this._clampFishSafeWaterY(pInst.root.position.y, safeFreePos.gY, 0.85, -0.58);
      } else {
        // [내 옆 단짝 모드 ('buddy')]: 내 캐릭터 곁을 기민하게 따라다니며 18~20초마다 주인 주변을 빙그르르 도는 애교 유영 연출!
        const inWater = this.waterState !== 'land';
        const isInteractingOtherCreature = Boolean(
          (this.observingCreature && this.observingCreature !== pInst.creatureAdapter) ||
          (this.swimTogetherSession && this.swimTogetherSession.creature !== pInst.creatureAdapter)
        );
        pInst.affectionLoopTimer = (typeof pInst.affectionLoopTimer === 'number' ? pInst.affectionLoopTimer : 18.0) - dt;
        if (pInst.affectionLoopTimer <= 0) {
          pInst.affectionLoopTimer = 18.0 + Math.random() * 4.0;
          if (inWater && !isInteractingOtherCreature) {
            pInst.affectionLoopPhase = 2.0;
            pInst.excitedTimer = 2.0;
            if (this.creaturesMgr) {
              this.creaturesMgr.spawnHeartBubbles(pInst.root.position, 6, false);
            }
          }
        }
        let tx;
        let tz;
        let desiredY;
        if (inWater) {
          if (isInteractingOtherCreature) {
            pInst.affectionLoopPhase = 0;
            // 다른 바다 생물과 교감/같이 수영 중일 때는 우측 충돌을 피해 좌측 후방(side -2.0m, back -1.4m) 호위 위치로 이동!
            tx = this.playerPos.x - Math.cos(this.playerRotY) * 2.0 - Math.sin(this.playerRotY) * 1.4;
            tz = this.playerPos.z + Math.sin(this.playerRotY) * 2.0 - Math.cos(this.playerRotY) * 1.4;
          } else if (pInst.affectionLoopPhase > 0) {
            pInst.affectionLoopPhase = Math.max(0, pInst.affectionLoopPhase - dt);
            const prog = 1.0 - (pInst.affectionLoopPhase / 2.0);
            const orbitAng = (this.playerRotY || 0) + prog * Math.PI * 2;
            const orbitR = 1.45;
            tx = this.playerPos.x + Math.cos(orbitAng) * orbitR;
            tz = this.playerPos.z - Math.sin(orbitAng) * orbitR;
          } else {
            tx = this.playerPos.x + Math.cos(this.playerRotY) * 1.55 - Math.sin(this.playerRotY) * 0.45;
            tz = this.playerPos.z - Math.sin(this.playerRotY) * 1.55 - Math.cos(this.playerRotY) * 0.45;
          }
          desiredY = this.playerPos.y + 0.15 + (pInst.affectionLoopPhase > 0 ? Math.sin(pInst.affectionLoopPhase * Math.PI) * 0.18 : 0);
        } else {
          pInst.affectionLoopPhase = 0;
          const ang = (Math.hypot(this.playerPos.x, this.playerPos.z) > 0.5
            ? Math.atan2(this.playerPos.z, this.playerPos.x)
            : Math.PI * 0.5) + Math.sin(elapsed * 0.65) * 0.08;
          const shoreR = 26.2;
          tx = Math.cos(ang) * shoreR;
          tz = Math.sin(ang) * shoreR;
          desiredY = -1.15 + Math.sin(elapsed * 0.95) * 0.08;
        }
        // 주변 야생 바다 생물과 최소 2.2m 거리 유지 (0.25초 주기 경량화 & AABB 사전 필터)
        pInst._creatureGreetCheckAcc = (pInst._creatureGreetCheckAcc || 0) + dt;
        if (pInst._creatureGreetCheckAcc >= 0.25) {
          pInst._creatureGreetCheckAcc = 0;
          let pushX = 0;
          let pushZ = 0;
          if (this.creaturesMgr && Array.isArray(this.creaturesMgr.creatures)) {
            for (let i = 0; i < this.creaturesMgr.creatures.length; i++) {
              const c = this.creaturesMgr.creatures[i];
              if (!c || !c.mesh || !c.mesh.visible) continue;
              const cdx = tx - c.mesh.position.x;
              const cdz = tz - c.mesh.position.z;
              if (Math.abs(cdx) < 2.2 && Math.abs(cdz) < 2.2) {
                const distSq = cdx * cdx + cdz * cdz;
                if (distSq > 0.0001 && distSq < 4.84) {
                  const cDist = Math.sqrt(distSq);
                  const push = 2.2 - cDist;
                  pushX += (cdx / cDist) * push;
                  pushZ += (cdz / cDist) * push;
                }
              }
            }
          }
          pInst._cachedSepX = pushX;
          pInst._cachedSepZ = pushZ;
        }
        tx += (pInst._cachedSepX || 0);
        tz += (pInst._cachedSepZ || 0);
        // 모래섬 및 얕은 해변 모래톱 진입 원천 차단 (반경 >= 25.5m 및 수심 gY <= -1.25m 보장)
        const safeTarget = this._ensurePublicFishDeepWaterPos(tx, tz, inWater ? 25.5 : 26.2);
        tx = safeTarget.x;
        tz = safeTarget.z;
        const ty = this._clampFishSafeWaterY(desiredY, safeTarget.gY, 0.85, -0.55);

        const dx = tx - pInst.root.position.x;
        const dy = ty - pInst.root.position.y;
        const dz = tz - pInst.root.position.z;
        const alpha = Math.min(1, dt * (pInst.affectionLoopPhase > 0 ? 7.5 : 6.5));
        pInst.root.position.x += dx * alpha;
        pInst.root.position.y += dy * alpha;
        pInst.root.position.z += dz * alpha;

        // 보간 도중에도 모래섬 중심부를 가로지르거나 해저면 아래로 파고들지 않도록 현재 위치 재클램프
        const safeNow = this._ensurePublicFishDeepWaterPos(pInst.root.position.x, pInst.root.position.z, 25.5);
        pInst.root.position.x = safeNow.x;
        pInst.root.position.z = safeNow.z;
        pInst.root.position.y = this._clampFishSafeWaterY(pInst.root.position.y, safeNow.gY, 0.85, -0.55);

        if (dx * dx + dz * dz > 0.0004) {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - pInst.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          pInst.root.rotation.y += diff * Math.min(1, dt * (pInst.affectionLoopPhase > 0 ? 8.5 : 6.5));
        }
        this.world.animateCustomFishMesh(pInst.root, elapsed, pInst.affectionLoopPhase > 0 ? 1.45 : 1.25, pInst);
      }
    } else if (this._publicOutingFishInstance && this._publicOutingFishInstance.root) {
      this._publicOutingFishInstance.root.visible = false;
    }

    // 2-B. 메인 해변(public)에 상주 중인 타인의 커스텀 물고기(로그아웃 후에도 메인 해변에 남아 헤엄치는 물고기들) 유영 업데이트
    if (this.activeSpace === 'public' && this._persistentPublicFishes && this._persistentPublicFishes.size > 0) {
      const showPersistent = !this.isWardrobeOpen;
      this._persistentPublicFishes.forEach(pInst => {
        if (!pInst || !pInst.root) return;
        pInst.root.visible = showPersistent;
        if (!showPersistent) return;

        if (pInst.excitedTimer > 0) pInst.excitedTimer = Math.max(0, pInst.excitedTimer - dt);
        if (pInst.pettingAnimTimer > 0) pInst.pettingAnimTimer = Math.max(0, pInst.pettingAnimTimer - dt);
        if (pInst.barrelRollTimer > 0) pInst.barrelRollTimer = Math.max(0, pInst.barrelRollTimer - dt);
        if (pInst.happySpinTimer > 0) {
          pInst.happySpinTimer = Math.max(0, pInst.happySpinTimer - dt);
          pInst.root.rotation.y += dt * 7.8;
        }

        const isBeingObservedOrApproached = Boolean(
          (this.observingCreature && this.observingCreature.instanceRef === pInst) ||
          (this.approachingCreature && this.approachingCreature.instanceRef === pInst)
        );
        const isSwimTogetherPartner = Boolean(
          this.swimTogetherSession &&
          this.swimTogetherSession.creature &&
          this.swimTogetherSession.creature.instanceRef === pInst
        );

        if (isSwimTogetherPartner) {
          pInst._swimHeartAcc = (pInst._swimHeartAcc || 0) + dt;
          if (pInst._swimHeartAcc >= 0.72 && this.creaturesMgr) {
            pInst._swimHeartAcc = 0;
            this.creaturesMgr.spawnHeartBubbles(pInst.root.position, 3, true);
          }
          const sess = this.swimTogetherSession;
          const turnDir = (sess && sess.turnDir) || 1;
          const curR = (sess && sess.orbitR)
            ? sess.orbitR
            : Math.max(28.2, Math.min(42.0, Math.hypot(pInst.root.position.x, pInst.root.position.z)));
          const curAng = (sess && typeof sess.swimAng === 'number')
            ? sess.swimAng
            : Math.atan2(pInst.root.position.z, pInst.root.position.x);
          const nextAng = curAng + turnDir * dt * 0.14;
          if (sess) {
            sess.swimAng = nextAng;
            sess.orbitR = curR;
          }
          const safeSwim = this._ensurePublicFishDeepWaterPos(Math.cos(nextAng) * curR, Math.sin(nextAng) * curR, 28.2);
          const tx = safeSwim.x;
          const tz = safeSwim.z;
          const ty = this._clampFishSafeWaterY(
            (this.playerPos ? this.playerPos.y : -1.2) + Math.sin(elapsed * 2.2) * 0.08,
            safeSwim.gY,
            0.85,
            -0.58
          );
          pInst.root.position.set(tx, ty, tz);
          pInst.root.rotation.y = Math.atan2(-Math.sin(nextAng) * turnDir, Math.cos(nextAng) * turnDir);
          this.world.animateCustomFishMesh(pInst.root, elapsed, 1.35, pInst);
        } else if (isBeingObservedOrApproached && this.playerPos) {
          const safeHold = this._ensurePublicFishDeepWaterPos(pInst.root.position.x, pInst.root.position.z, 25.5);
          pInst.root.position.x = safeHold.x;
          pInst.root.position.z = safeHold.z;
          pInst.root.position.y = this._clampFishSafeWaterY(
            pInst.root.position.y + Math.sin(elapsed * 2.2 + (pInst.phase || 0)) * 0.003,
            safeHold.gY,
            0.85,
            -0.58
          );
          const lookDx = this.playerPos.x - pInst.root.position.x;
          const lookDz = this.playerPos.z - pInst.root.position.z;
          if (lookDx * lookDx + lookDz * lookDz > 0.0004) {
            const desiredYaw = Math.atan2(lookDx, lookDz);
            let diff = desiredYaw - pInst.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            pInst.root.rotation.y += diff * Math.min(1, dt * 6.5);
          }
          this.world.animateCustomFishMesh(pInst.root, elapsed, 0.85, pInst);
        } else {
          pInst.aiTimer = (typeof pInst.aiTimer === 'number' ? pInst.aiTimer : 4.5) - dt;
          if (pInst.aiTimer <= 0 || typeof pInst.wpX !== 'number' || typeof pInst.wpZ !== 'number') {
            if (pInst.aiState === 'glide') {
              pInst.aiState = 'hover';
              pInst.aiTimer = 0.8 + Math.random() * 0.7;
            } else {
              pInst.aiState = 'glide';
              pInst.aiTimer = 4.5 + Math.random() * 2.5;
              const ang = (Math.PI * 0.16) + Math.random() * (Math.PI * 0.68);
              const rad = 26.2 + Math.random() * 11.5;
              const safeWp = this._ensurePublicFishDeepWaterPos(
                Math.cos(ang) * rad,
                Math.max(16.5, Math.sin(ang) * rad),
                26.0
              );
              pInst.wpX = safeWp.x;
              pInst.wpZ = safeWp.z;
            }
          }
          if (pInst.aiState === 'glide') {
            let vx = pInst.wpX - pInst.root.position.x;
            let vz = pInst.wpZ - pInst.root.position.z;
            const dist = Math.hypot(vx, vz);
            if (dist <= 0.48) {
              pInst.aiState = 'hover';
              pInst.aiTimer = 0.8 + Math.random() * 0.7;
              this.world.animateCustomFishMesh(pInst.root, elapsed, 0.75, pInst);
            } else {
              vx = (vx / dist) * 1.55;
              vz = (vz / dist) * 1.55;
              pInst.root.position.x += vx * dt;
              pInst.root.position.z += vz * dt;
              const desiredYaw = Math.atan2(vx, vz);
              let diff = desiredYaw - pInst.root.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              pInst.root.rotation.y += diff * Math.min(1, dt * 5.2);
              this.world.animateCustomFishMesh(pInst.root, elapsed, 1.30, pInst);
            }
          } else {
            this.world.animateCustomFishMesh(pInst.root, elapsed, 0.75, pInst);
          }
          const safeFreePos = this._ensurePublicFishDeepWaterPos(pInst.root.position.x, pInst.root.position.z, 25.5);
          pInst.root.position.x = safeFreePos.x;
          pInst.root.position.z = safeFreePos.z;
          const targetY = this._clampFishSafeWaterY(
            -1.65 + Math.sin(elapsed * 0.85 + (pInst.phase || 0)) * 0.18,
            safeFreePos.gY,
            0.85,
            -0.58
          );
          pInst.root.position.y += (targetY - pInst.root.position.y) * Math.min(1, dt * 3.5);
          pInst.root.position.y = this._clampFishSafeWaterY(pInst.root.position.y, safeFreePos.gY, 0.85, -0.58);
        }
      });
    } else if (this.activeSpace !== 'public' && this._persistentPublicFishes && this._persistentPublicFishes.size > 0) {
      this._persistentPublicFishes.forEach(pInst => {
        if (pInst && pInst.root) pInst.root.visible = false;
      });
    }
    if (this.world && this.world.publicOutingFishGroup) {
      this.world.publicOutingFishGroup.visible = (this.activeSpace === 'public');
    }
  }

  _updateMyCustomFishLabels(proj, viewW, viewH) {
    const statuePill = this._statueLikePillEl || (this._statueLikePillEl = document.getElementById('mulseom-statue-like-pill'));
    if (statuePill) {
      const sp = this.world && this.world.underwaterBubbleSpring;
      if (sp && sp.statueFish && sp.pulseTimer > 0) {
        sp.pulseTimer = Math.max(0, sp.pulseTimer - 0.016);
        const s = 2.1 + Math.sin((sp.pulseTimer / 0.55) * Math.PI) * 0.22;
        sp.statueFish.scale.setScalar(s);
        if (sp.statueCrownMat) {
          sp.statueCrownMat.emissiveIntensity = 0.16 + Math.sin((sp.pulseTimer / 0.55) * Math.PI) * 0.55;
        }
      } else if (sp && sp.statueFish && sp.statueFish.scale.x !== 2.1) {
        sp.statueFish.scale.setScalar(2.1);
        if (sp.statueCrownMat) sp.statueCrownMat.emissiveIntensity = 0.16;
      }

      const showStatuePill = Boolean(
        this.activeSpace === 'public' &&
        this.waterState === 'underwater' &&
        this._isViewUnderwater() &&
        !this.isWardrobeOpen &&
        !this.isChillMode &&
        !this.isSanctuaryDecorating &&
        sp &&
        sp.group &&
        sp.group.visible &&
        this.playerPos
      );
      if (!showStatuePill) {
        if (!this._lastStatuePillHidden) {
          this._lastStatuePillHidden = true;
          statuePill.classList.add('hidden');
        }
      } else {
        const distSq = (this.playerPos.x - sp.x) * (this.playerPos.x - sp.x) + (this.playerPos.z - sp.z) * (this.playerPos.z - sp.z);
        proj.set(sp.x, sp.y + 3.52, sp.z);
        proj.project(this.camera);
        if (distSq > 36 * 36 || proj.z > 1 || proj.x < -1.08 || proj.x > 1.08 || proj.y < -1.08 || proj.y > 1.08) {
          if (!this._lastStatuePillHidden) {
            this._lastStatuePillHidden = true;
            statuePill.classList.add('hidden');
          }
        } else {
          const qx = Math.round(((proj.x * 0.5 + 0.5) * viewW) * 2) * 0.5;
          const qy = Math.round(((-proj.y * 0.5 + 0.5) * viewH) * 2) * 0.5;
          if (this._lastStatuePillHidden) {
            this._lastStatuePillHidden = false;
            statuePill.classList.remove('hidden');
          }
          if (this._lastStatuePillQx !== qx || this._lastStatuePillQy !== qy) {
            this._lastStatuePillQx = qx;
            this._lastStatuePillQy = qy;
            statuePill.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      }
    }

    const cradlePill = this._cradleFloatingPillEl || (this._cradleFloatingPillEl = document.getElementById('sanctuary-cradle-floating-pill'));
    const inSanct = this.activeSpace === 'my_sanctuary' && !this.isWardrobeOpen && !this.isChillMode && !this.isSanctuaryDecorating;

    if (cradlePill) {
      // 새 알 선택 창, 물고기 교감창, 꾸미기 드로어가 열려 있거나 이웃 해변 방문 중일 때는 플로팅 버튼 즉시 숨김!
      if (!inSanct || this.visitingNeighborSanctuary || this.isSanctuaryFishObserveOpen || this.isFishCustomizingOpen) {
        if (!this._lastCradlePillHidden) {
          this._lastCradlePillHidden = true;
          cradlePill.classList.add('hidden');
        }
      } else {
        const cradle = this.world && this.world.sanctuaryClamCradle;
        const list = Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [];
        const activeEgg = list.find(f => f && f.stage === 'egg');
        const hatchedBabyOnCradle = list.find(f => f && f.stage === 'baby' && f.justHatchedOnCradle);
        const check = this._canWelcomeNewEgg();
        const showCradlePill = Boolean(activeEgg || hatchedBabyOnCradle || list.length === 0 || check.allowed);
        if (cradle && cradle.root && showCradlePill) {
          let nextCradleTxt;
          if (hatchedBabyOnCradle) {
            const meta = this._getMyFishSpeciesMeta(hatchedBabyOnCradle.species);
            nextCradleTxt = `아기 ${meta.name} 탄생 · 바다에 놓기`;
          } else if (activeEgg) {
            const meta = this._getMyFishSpeciesMeta(activeEgg.species);
            const warmCnt = Number(activeEgg.eggWarmCount) || 0;
            const warmPct = Math.round((warmCnt / 3) * 100);
            nextCradleTxt = warmCnt >= 3
              ? `${meta.eggName} · 아기 물고기 부화`
              : `${meta.eggName} · 알 쓰다듬기 (${warmPct}%)`;
          } else {
            nextCradleTxt = '조개 요람 · 새 알 맞이';
          }
          if (this._lastCradlePillText !== nextCradleTxt) {
            this._lastCradlePillText = nextCradleTxt;
            cradlePill.textContent = nextCradleTxt;
          }
          proj.set(cradle.x, cradle.y + 1.35, cradle.z);
          proj.project(this.camera);
          if (proj.z > 1 || proj.x < -1.1 || proj.x > 1.1 || proj.y < -1.1 || proj.y > 1.1) {
            if (!this._lastCradlePillHidden) {
              this._lastCradlePillHidden = true;
              cradlePill.classList.add('hidden');
            }
          } else {
            const qx = Math.round(((proj.x * 0.5 + 0.5) * viewW) * 2) * 0.5;
            const qy = Math.round(((-proj.y * 0.5 + 0.5) * viewH) * 2) * 0.5;
            if (this._lastCradlePillHidden) {
              this._lastCradlePillHidden = false;
              cradlePill.classList.remove('hidden');
            }
            if (this._lastCradlePillQx !== qx || this._lastCradlePillQy !== qy) {
              this._lastCradlePillQx = qx;
              this._lastCradlePillQy = qy;
              cradlePill.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        } else {
          if (!this._lastCradlePillHidden) {
            this._lastCradlePillHidden = true;
            cradlePill.classList.add('hidden');
          }
        }
      }
    }

    for (const inst of this._sanctFishInstances.values()) {
      if (!inst || !inst.domPill) continue;
      const el = inst.domPill;
      if (
        !inSanct ||
        Boolean(this.visitingNeighborSanctuary) ||
        this.isFishCustomizingOpen ||
        this.isSanctuaryFishObserveOpen ||
        !inst.root ||
        !inst.root.visible ||
        !inst.fishRef ||
        inst.fishRef.habitat === 'public' ||
        inst.fishRef.justHatchedOnCradle
      ) {
        if (!inst._labelHidden) {
          inst._labelHidden = true;
          el.classList.add('hidden');
        }
        continue;
      }
      const f = inst.fishRef;
      const pctText = f.stage === 'adult' ? '' : ` (${f.growth || 0}%)`;
      const htmlKey = `${f.name}|${f.stage}|${pctText}`;
      if (inst._lastPillKey !== htmlKey) {
        inst._lastPillKey = htmlKey;
        el.innerHTML = `<span class="fish-pill-name">${f.name}${pctText}</span>`;
      }
      proj.copy(inst.root.position);
      proj.y += 0.85;
      proj.project(this.camera);
      if (proj.z > 1 || proj.x < -1.1 || proj.x > 1.1 || proj.y < -1.1 || proj.y > 1.1) {
        if (!inst._labelHidden) {
          inst._labelHidden = true;
          el.classList.add('hidden');
        }
      } else {
        const qx = Math.round(((proj.x * 0.5 + 0.5) * viewW) * 2) * 0.5;
        const qy = Math.round(((-proj.y * 0.5 + 0.5) * viewH) * 2) * 0.5;
        if (inst._labelHidden) {
          inst._labelHidden = false;
          el.classList.remove('hidden');
        }
        if (inst._labelQx !== qx || inst._labelQy !== qy) {
          inst._labelQx = qx;
          inst._labelQy = qy;
          el.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    }

    const activeBubbleState = this._customFishSpeechBubbleState;
    const activeBubbleRoot = (activeBubbleState && activeBubbleState.root && performance.now() < activeBubbleState.untilMs)
      ? activeBubbleState.root
      : null;

    if (this._neighborSanctFishInstances && this._neighborSanctFishInstances.size > 0) {
      for (const inst of this._neighborSanctFishInstances.values()) {
        if (!inst || !inst.domPill) continue;
        const el = inst.domPill;
        if (
          !inSanct ||
          !this.visitingNeighborSanctuary ||
          !inst.root ||
          !inst.root.visible ||
          !inst.fishData ||
          inst.fishData.justHatchedOnCradle ||
          inst.root === activeBubbleRoot
        ) {
          if (!inst._labelHidden) {
            inst._labelHidden = true;
            el.classList.add('hidden');
          }
          continue;
        }
        const f = inst.fishData;
        const htmlKey = `${f.name}|${f.likes || 0}`;
        if (inst._lastPillKey !== htmlKey) {
          inst._lastPillKey = htmlKey;
          el.innerHTML = `<span class="fish-pill-name">${f.name}</span>`;
        }
        proj.copy(inst.root.position);
        proj.y += 0.85;
        proj.project(this.camera);
        if (proj.z > 1 || proj.x < -1.1 || proj.x > 1.1 || proj.y < -1.1 || proj.y > 1.1) {
          if (!inst._labelHidden) {
            inst._labelHidden = true;
            el.classList.add('hidden');
          }
        } else {
          const qx = Math.round(((proj.x * 0.5 + 0.5) * viewW) * 2) * 0.5;
          const qy = Math.round(((-proj.y * 0.5 + 0.5) * viewH) * 2) * 0.5;
          if (inst._labelHidden) {
            inst._labelHidden = false;
            el.classList.remove('hidden');
          }
          if (inst._labelQx !== qx || inst._labelQy !== qy) {
            inst._labelQx = qx;
            inst._labelQy = qy;
            el.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        }
      }
    }

    if (this._customFishSpeechBubbleWrap) {
      const bubbleWrap = this._customFishSpeechBubbleWrap;
      if (!activeBubbleRoot || !activeBubbleRoot.visible || this.isWardrobeOpen || this.isChillMode) {
        if (!bubbleWrap.classList.contains('hidden')) {
          bubbleWrap.classList.add('hidden');
        }
      } else {
        proj.copy(activeBubbleRoot.position);
        proj.y += 0.92;
        proj.project(this.camera);
        if (proj.z > 1 || proj.x < -1.1 || proj.x > 1.1 || proj.y < -1.1 || proj.y > 1.1) {
          if (!bubbleWrap.classList.contains('hidden')) {
            bubbleWrap.classList.add('hidden');
          }
        } else {
          const qx = Math.round(((proj.x * 0.5 + 0.5) * viewW) * 2) * 0.5;
          const qy = Math.round(((-proj.y * 0.5 + 0.5) * viewH) * 2) * 0.5;
          if (bubbleWrap.classList.contains('hidden')) {
            bubbleWrap.classList.remove('hidden');
          }
          bubbleWrap.style.transform = `translate3d(${qx.toFixed(1)}px, ${qy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    }
  }

  // =========================================================================
  // 이웃 해변 파도타기 & 응원 방명록 (소셜 로그인 회원 전용 시스템)
  // =========================================================================
  _getDeletedGuestbookIds() {
    if (!this._deletedGuestbookIdSet) {
      this._deletedGuestbookIdSet = new Set();
      try {
        const raw = localStorage.getItem('mulseom_deleted_guestbook_ids_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach(id => {
              if (id) this._deletedGuestbookIdSet.add(String(id));
            });
          }
        }
      } catch (e) {}
    }
    return this._deletedGuestbookIdSet;
  }

  _markGuestbookIdDeleted(id) {
    const cleanId = String(id || '').trim();
    if (!cleanId) return;
    const set = this._getDeletedGuestbookIds();
    set.add(cleanId);
    try {
      localStorage.setItem('mulseom_deleted_guestbook_ids_v1', JSON.stringify(Array.from(set).slice(-300)));
    } catch (e) {}
  }

  _sanitizeSanctuaryGuestbook(rawList) {
    if (!Array.isArray(rawList)) return [];
    const deletedSet = this._getDeletedGuestbookIds();
    const cf = window.Game && window.Game.ChatFilter;
    return rawList
      .filter(it => {
        if (!it || typeof it !== 'object' || typeof it.fromName !== 'string' || !it.fromName.trim()) return false;
        if (it.id && deletedSet.has(String(it.id))) return false;
        const msg = String(it.message || '').trim();
        if (msg && cf && typeof cf.validateShellLetter === 'function' && !cf.validateShellLetter(msg).ok) {
          return false;
        }
        return true;
      })
      .slice(0, 30)
      .map(it => ({
        id: String(it.id || `gb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 40),
        fromName: cf && typeof cf.cleanName === 'function'
          ? cf.cleanName(String(it.fromName || '윤슬다이버').trim(), '윤슬다이버', 16)
          : String(it.fromName || '윤슬다이버').trim().slice(0, 16),
        fromOwnerId: String(it.fromOwnerId || '').slice(0, 48),
        message: String(it.message || '해변이 너무 예뻐요! 쉬었다 가요').trim().slice(0, 60),
        x: Number.isFinite(Number(it.x)) ? Number(it.x) : null,
        z: Number.isFinite(Number(it.z)) ? Number(it.z) : null,
        rotY: Number.isFinite(Number(it.rotY)) ? Number(it.rotY) : null,
        likes: Math.max(0, Math.floor(Number(it.likes) || 0)),
        createdAt: Number(it.createdAt) || Date.now(),
        isUnread: Boolean(it.isUnread),
        rewarded: Boolean(it.rewarded)
      }));
  }

  _syncSpaceReturnBarUI() {
    const surfBtn = document.getElementById('neighbor-surf-btn');
    const retMineBtn = document.getElementById('return-my-sanctuary-btn');
    const gbBtn = document.getElementById('sanctuary-guestbook-btn');
    const gbCountEl = document.getElementById('sanctuary-guestbook-count');
    const inSanct = this.activeSpace === 'my_sanctuary';
    const isVisiting = Boolean(inSanct && this.visitingNeighborSanctuary);

    if (surfBtn) {
      surfBtn.classList.toggle('hidden', !inSanct);
      surfBtn.textContent = '친구 해변 놀러가기';
    }
    if (retMineBtn) {
      retMineBtn.classList.toggle('hidden', !isVisiting);
    }
    if (gbBtn) {
      gbBtn.classList.toggle('hidden', !(inSanct && !isVisiting));
      const list = Array.isArray(this.sanctuaryGuestbook) ? this.sanctuaryGuestbook : [];
      const unreadCnt = list.filter(it => it && it.isUnread).length;
      if (gbCountEl) {
        gbCountEl.textContent = String(list.length);
      }
      gbBtn.classList.toggle('has-unread', unreadCnt > 0);
    }
  }

  _buildMySanctuarySnapshot() {
    if (!this.isLoggedInAccount()) return null;
    const ownerName = this._getCurrentOwnerName();
    const ownerId = this._getCurrentOwnerId();
    const decors = (this.visitingNeighborSanctuary && Array.isArray(this._mySavedSanctuaryDecorsBackup))
      ? this._mySavedSanctuaryDecorsBackup.map(d => Object.assign({}, d))
      : (this.world && typeof this.world.exportSanctuaryDecors === 'function'
          ? this.world.exportSanctuaryDecors()
          : []);
    const fishes = (Array.isArray(this.myCustomFishes) ? this.myCustomFishes : [])
      .filter(f => f && f.habitat !== 'public')
      .slice(0, 5)
      .map(f => ({
        id: String(f.id || 'cf_1'),
        species: f.species === 'seadragon' ? 'turtle' : (f.species === 'sunfish' ? 'seal' : String(f.species || 'shark')),
        name: String(f.name || '바다친구').slice(0, 6),
        stage: f.stage === 'egg' ? 'egg' : (f.stage === 'baby' ? 'baby' : (f.stage === 'youth' ? 'youth' : 'adult')),
        eggWarmCount: Math.max(0, Math.min(10, Math.floor(Number(f.eggWarmCount) || 0))),
        justHatchedOnCradle: Boolean(f.justHatchedOnCradle),
        habitat: 'sanctuary',
        bodyColor: String(f.bodyColor || '#38bdf8'),
        finColor: String(f.finColor || '#38bdf8'),
        eyeStyle: String(f.eyeStyle || 'sparkle'),
        pattern: String(f.pattern || 'none'),
        finShape: String(f.finShape || 'basic'),
        accessory: String(f.accessory || 'none'),
        aura: String(f.aura || 'none'),
        mode: f.publicMode === 'free' ? 'free' : 'buddy',
        likes: Math.max(0, Math.floor(Number(f.likes) || 0))
      }));
    return {
      ownerId,
      ownerName,
      isMember: true,
      level: Math.max(1, Math.min(5, Math.floor(Number(this.sanctuaryLevel) || 5))),
      cheers: Math.max(0, Math.floor(Number(this.mySanctuaryCheers) || 0)),
      decors,
      fishes,
      guestbook: this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook).slice(0, 12),
      updatedAt: Date.now()
    };
  }

  _getSeedMemberSanctuaries() {
    return [
      {
        ownerId: 'member_seed_1',
        ownerName: '윤슬산호지기',
        isMember: true,
        level: 5,
        cheers: 18,
        decors: [
          { id: 'sd_1', type: 'parasol', x: -2.3, z: 3.1, rotY: 0.35 },
          { id: 'sd_2', type: 'wood_chair', x: -1.1, z: 3.6, rotY: 0.15 },
          { id: 'sd_3', type: 'linen_towel', x: 2.1, z: 4.1, rotY: -0.25 },
          { id: 'sd_4', type: 'palm_tree', x: -4.2, z: 1.5, rotY: 0.8 },
          { id: 'sd_5', type: 'bonfire', x: 0.4, z: 2.4, rotY: 0.0 }
        ],
        fishes: [
          { id: 'sf_101', species: 'manta', name: '오로라별', stage: 'adult', bodyColor: '#a78bfa', finColor: '#f472b6', eyeStyle: 'crescent', pattern: 'starlight', finShape: 'wing', accessory: 'wing_jewel', aura: 'aurora_wings', likes: 34 },
          { id: 'sf_102', species: 'shark', name: '푸른번개', stage: 'adult', bodyColor: '#38bdf8', finColor: '#38bdf8', eyeStyle: 'sparkle', pattern: 'stripe', finShape: 'long', accessory: 'captain_hat', aura: 'abyss_storm', likes: 21 },
          { id: 'sf_103', species: 'puffer', name: '복숭아볼', stage: 'youth', bodyColor: '#fda4af', finColor: '#fef08a', eyeStyle: 'round', pattern: 'dots', finShape: 'round', accessory: 'none', aura: 'none', likes: 12 }
        ],
        guestbook: [
          { id: 'seed_gb_1', fromName: '별모래항해사', message: '윤슬산호지기님 해변 노을이랑 만타가오리가 너무 멋져요!', x: -0.8, z: 4.7, rotY: 0.2, createdAt: Date.now() - 1800000 }
        ],
        updatedAt: Date.now() - 3600000
      },
      {
        ownerId: 'member_seed_2',
        ownerName: '별모래항해사',
        isMember: true,
        level: 5,
        cheers: 24,
        decors: [
          { id: 'sd_21', type: 'hammock', x: -2.8, z: 2.8, rotY: 0.42 },
          { id: 'sd_22', type: 'parasol', x: 2.4, z: 3.4, rotY: -0.3 },
          { id: 'sd_23', type: 'wood_chair', x: 1.5, z: 3.8, rotY: -0.2 },
          { id: 'sd_24', type: 'surfboard', x: 4.1, z: 3.0, rotY: -0.5 },
          { id: 'sd_25', type: 'sandcastle', x: -0.5, z: 5.2, rotY: 0.1 }
        ],
        fishes: [
          { id: 'sf_201', species: 'seal', name: '눈송이모찌', stage: 'adult', bodyColor: '#e2e8f0', finColor: '#93c5fd', eyeStyle: 'sparkle', pattern: 'dots', finShape: 'basic', accessory: 'moon_cap', aura: 'sun_prism', likes: 42 },
          { id: 'sf_202', species: 'turtle', name: '비취산호', stage: 'adult', bodyColor: '#34d399', finColor: '#a7f3d0', eyeStyle: 'sparkle', pattern: 'dots', finShape: 'wing', accessory: 'coral_island', aura: 'emerald_bloom', likes: 29 }
        ],
        guestbook: [
          { id: 'seed_gb_2', fromName: '달빛진주조개', message: '아기 하프물범 눈송이모찌 너무 귀여워요! 힐링하고 가요', x: 1.1, z: 4.8, rotY: -0.3, createdAt: Date.now() - 2400000 }
        ],
        updatedAt: Date.now() - 7200000
      },
      {
        ownerId: 'member_seed_3',
        ownerName: '달빛진주조개',
        isMember: true,
        level: 5,
        cheers: 15,
        decors: [
          { id: 'sd_31', type: 'parasol', x: 0.0, z: 3.0, rotY: 0.0 },
          { id: 'sd_32', type: 'linen_towel', x: -1.6, z: 4.0, rotY: 0.18 },
          { id: 'sd_33', type: 'linen_towel', x: 1.6, z: 4.0, rotY: -0.18 },
          { id: 'sd_34', type: 'palm_tree', x: 3.8, z: 1.8, rotY: -0.6 }
        ],
        fishes: [
          { id: 'sf_301', species: 'puffer', name: '솜사탕별', stage: 'adult', bodyColor: '#f472b6', finColor: '#fbcfe8', eyeStyle: 'heart', pattern: 'heart_spot', finShape: 'round', accessory: 'angel_halo', aura: 'candy_pop', likes: 38 },
          { id: 'sf_302', species: 'manta', name: '은하물결', stage: 'youth', bodyColor: '#60a5fa', finColor: '#e0f2fe', eyeStyle: 'sparkle', pattern: 'wave', finShape: 'wing', accessory: 'none', aura: 'stardust', likes: 16 },
          { id: 'sf_303', species: 'shark', name: '윤슬꼬마', stage: 'baby', bodyColor: '#2dd4bf', finColor: '#ccfbf1', eyeStyle: 'round', pattern: 'none', finShape: 'basic', accessory: 'none', aura: 'none', likes: 9 }
        ],
        guestbook: [],
        updatedAt: Date.now() - 5400000
      },
      {
        ownerId: 'member_seed_4',
        ownerName: '에메랄드물멍',
        isMember: true,
        level: 5,
        cheers: 31,
        decors: [
          { id: 'sd_41', type: 'wood_chair', x: -1.8, z: 3.5, rotY: 0.25 },
          { id: 'sd_42', type: 'wood_chair', x: 1.8, z: 3.5, rotY: -0.25 },
          { id: 'sd_43', type: 'bonfire', x: 0.0, z: 3.2, rotY: 0.0 },
          { id: 'sd_44', type: 'palm_tree', x: -3.6, z: 1.8, rotY: 0.5 },
          { id: 'sd_45', type: 'surfboard', x: -3.2, z: 4.2, rotY: 0.4 }
        ],
        fishes: [
          { id: 'sf_401', species: 'turtle', name: '초록거북', stage: 'adult', bodyColor: '#10b981', finColor: '#6ee7b7', eyeStyle: 'sparkle', pattern: 'wave', finShape: 'standard', accessory: 'coral_island', aura: 'emerald_bloom', likes: 47 },
          { id: 'sf_402', species: 'shark', name: '심해왕자', stage: 'adult', bodyColor: '#3b82f6', finColor: '#93c5fd', eyeStyle: 'crescent', pattern: 'stripe', finShape: 'long', accessory: 'crown', aura: 'abyss_storm', likes: 33 }
        ],
        guestbook: [],
        updatedAt: Date.now() - 1800000
      }
    ];
  }

  _loadNeighborSanctuariesRegistry() {
    let stored = [];
    try {
      const raw = localStorage.getItem('mulseom_neighbor_sanctuaries_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          stored = parsed.filter(it => it && typeof it === 'object' && it.isMember && typeof it.ownerName === 'string' && it.ownerName.trim());
        }
      }
    } catch (e) {}

    const seeds = this._getSeedMemberSanctuaries();
    const byName = new Map();
    seeds.forEach(s => byName.set(s.ownerName, s));
    stored.forEach(s => {
      if (s && s.isMember && s.ownerName) {
        byName.set(s.ownerName, s);
      }
    });
    return Array.from(byName.values()).slice(0, 40);
  }

  _saveNeighborSanctuariesRegistry(list) {
    try {
      const clean = (Array.isArray(list) ? list : [])
        .filter(it => it && typeof it === 'object' && it.isMember && typeof it.ownerName === 'string' && it.ownerName.trim())
        .slice(0, 40);
      localStorage.setItem('mulseom_neighbor_sanctuaries_v1', JSON.stringify(clean));
    } catch (e) {}
  }

  _syncMySanctuaryToNeighborRegistry() {
    if (!this.isLoggedInAccount()) return;
    const snap = this._buildMySanctuarySnapshot();
    if (!snap || !snap.ownerName) return;
    const list = this._loadNeighborSanctuariesRegistry();
    const filtered = list.filter(it => it.ownerName !== snap.ownerName && (!snap.ownerId || it.ownerId !== snap.ownerId));
    filtered.unshift(snap);
    this._saveNeighborSanctuariesRegistry(filtered);
  }

  _mergeRemotePeerSanctuarySnapshot(peer) {
    if (!peer || !peer.isMember || !peer.cfg || !peer.cfg.sanctuarySnapshot) return;
    const snap = peer.cfg.sanctuarySnapshot;
    if (!snap.isMember) return;
    const ownerName = String(peer.cfg.name || snap.ownerName || '').trim();
    if (!ownerName) return;
    const merged = {
      ownerId: String(snap.ownerId || `peer_${peer.id}`),
      ownerName,
      isMember: true,
      level: Math.max(1, Math.min(5, Math.floor(Number(snap.level) || 5))),
      cheers: Math.max(0, Math.floor(Number(snap.cheers) || 0)),
      decors: Array.isArray(snap.decors) ? snap.decors : [],
      fishes: Array.isArray(snap.fishes) ? snap.fishes : [],
      guestbook: Array.isArray(snap.guestbook) ? snap.guestbook : [],
      updatedAt: Date.now()
    };
    const list = this._loadNeighborSanctuariesRegistry();
    const existing = list.find(it => it.ownerName === ownerName);
    if (existing && existing.cheers > merged.cheers) {
      merged.cheers = existing.cheers;
    }
    const filtered = list.filter(it => it.ownerName !== ownerName);
    filtered.unshift(merged);
    this._saveNeighborSanctuariesRegistry(filtered);
  }

  visitNeighborSanctuaryFromPeer(peer) {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    if (!peer || !peer.isRemotePlayer || !peer.isMember) {
      this.showToast('', '소셜 로그인 회원의 해변에만 놀러 갈 수 있어요', '');
      return;
    }
    const peerName = (peer.cfg && peer.cfg.name) || '윤슬다이버';
    this.visitNeighborSanctuaryByName(peerName, peer);
  }

  async visitNeighborSanctuaryByName(ownerName, livePeer = null) {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    const cleanName = String(ownerName || '').trim();
    if (!cleanName) return;
    const myName = this._getCurrentOwnerName();
    if (cleanName === myName) {
      this.visitCoralSanctuary(false);
      return;
    }

    let peer = livePeer;
    if (!peer && this.remotePeers) {
      for (const p of this.remotePeers.values()) {
        if (p && p.isMember && p.cfg && p.cfg.name === cleanName) {
          peer = p;
          break;
        }
      }
    }
    let ownerId = (peer && peer.ownerId) ? String(peer.ownerId) : '';
    if (!ownerId) {
      const regEntry = this._loadNeighborSanctuariesRegistry().find(it => it && it.ownerName === cleanName && it.ownerId);
      if (regEntry) ownerId = String(regEntry.ownerId);
    }

    // D1 서버에서 해당 회원의 최신 해변(가구 배치 + 키우는 물고기 5마리 + 방명록 조개) 온디맨드 조회
    let target = null;
    try {
      const base = this._getApiBaseUrl();
      const qs = `ownerName=${encodeURIComponent(cleanName)}${ownerId ? `&ownerId=${encodeURIComponent(ownerId)}` : ''}`;
      const res = await fetch(`${base}/api/sanctuaries?${qs}`, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.sanctuary && data.sanctuary.ownerName) {
          target = data.sanctuary;
          const reg = this._loadNeighborSanctuariesRegistry().filter(it => it && it.ownerName !== target.ownerName);
          reg.unshift(target);
          this._saveNeighborSanctuariesRegistry(reg);
        }
      }
    } catch (e) {}

    if (!target) {
      const list = this._loadNeighborSanctuariesRegistry();
      const baseName = cleanName.replace(/\d+$/, '').trim();
      target = list.find(it => it && it.isMember && (it.ownerName === cleanName || (ownerId && it.ownerId === ownerId) || (baseName && it.ownerName === baseName)));
    }
    if (!target) {
      const pubFishes = this._loadPublicOceanFishesRegistry().filter(f => f && f.ownerName === cleanName);
      target = {
        ownerId: ownerId || `member_${cleanName}`,
        ownerName: cleanName,
        isMember: true,
        level: 5,
        cheers: 1,
        decors: [
          { id: 'def_1', type: 'parasol', x: -1.8, z: 3.2, rotY: 0.25 },
          { id: 'def_2', type: 'wood_chair', x: -0.6, z: 3.6, rotY: 0.1 },
          { id: 'def_3', type: 'linen_towel', x: 1.8, z: 4.0, rotY: -0.2 }
        ],
        fishes: pubFishes.length > 0 ? pubFishes : [
          { id: `nb_f_${cleanName}`, species: 'manta', name: '윤슬단짝', stage: 'adult', bodyColor: '#38bdf8', finColor: '#a855f7', eyeStyle: 'sparkle', pattern: 'wave', finShape: 'wing', accessory: 'ribbon', aura: 'bubble', likes: 5 }
        ],
        guestbook: [],
        updatedAt: Date.now()
      };
    }
    this.visitNeighborSanctuary(target);
  }

  async surfRandomNeighborSanctuary() {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    // D1 서버에서 실제 회원들의 해변 목록을 온디맨드로 가져와 로컬 레지스트리에 병합
    try {
      const base = this._getApiBaseUrl();
      const res = await fetch(`${base}/api/sanctuaries`, { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.sanctuaries) && data.sanctuaries.length > 0) {
          const byName = new Map();
          this._loadNeighborSanctuariesRegistry().forEach(s => {
            if (s && s.ownerName) byName.set(s.ownerName, s);
          });
          data.sanctuaries.forEach(s => {
            if (s && s.ownerName) byName.set(s.ownerName, s);
          });
          this._saveNeighborSanctuariesRegistry(Array.from(byName.values()));
        }
      }
    } catch (e) {}

    const myName = this._getCurrentOwnerName();
    const myId = this._getCurrentOwnerId();
    const allMembers = this._loadNeighborSanctuariesRegistry().filter(
      it => it && it.isMember && it.ownerName && it.ownerName !== myName && (!myId || it.ownerId !== myId)
    );
    if (allMembers.length === 0) {
      this.showToast('', '아직 방문할 수 있는 이웃 회원 해변이 없어요', '');
      return;
    }
    let candidates = allMembers.filter(it => it.ownerName !== this._lastVisitedNeighborKey);
    if (candidates.length === 0) candidates = allMembers;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    this.visitNeighborSanctuary(picked);
  }

  visitNeighborSanctuary(target) {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    if (!target || !target.isMember || !this.world || !this.world.sanctuary) return;

    this._movingSanctuaryShellEntry = null;
    if (this.isWardrobeOpen) this.closeWardrobe();
    if (this.isChillMode) this.toggleChillMode(false);
    if (this.isLyingOnTowel) this.toggleBeachTowelRest(true, true);
    if (this.isSanctuaryDecorating) this.setSanctuaryDecorateMode(false, false, false);
    if (typeof this.closeMyFishLiveHUD === 'function') this.closeMyFishLiveHUD(false);
    this.closeCreatureObservePanel(true);
    this.closeDiverCardPopover();
    this.closeSanctuaryPropPopover();

    ['sanctuary-modal', 'spots-modal', 'book-modal', 'admin-shell-modal', 'sound-mixer-modal', 'friends-modal', 'account-modal', 'photo-modal', 'shell-write-modal', 'shell-read-modal', 'shell-pickup-confirm-modal', 'spot-discovery-banner', 'neighbor-cheer-modal', 'sanctuary-guestbook-modal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });

    // 내 해변 가구 원본 백업 (최초 이웃 방문 진입 시 1회 백업)
    if (!this.visitingNeighborSanctuary && typeof this.world.exportSanctuaryDecors === 'function') {
      this._mySavedSanctuaryDecorsBackup = this.world.exportSanctuaryDecors();
    }

    this.visitingNeighborSanctuary = Object.assign({}, target, {
      fishes: Array.isArray(target.fishes) ? target.fishes.map(f => Object.assign({}, f)) : [],
      guestbook: this._sanitizeSanctuaryGuestbook(target.guestbook)
    });
    this._lastVisitedNeighborKey = String(target.ownerName || '');

    // 내 물고기 3D 메시는 잠시 숨김
    for (const inst of this._sanctFishInstances.values()) {
      if (inst && inst.root) inst.root.visible = false;
      if (inst && inst.domPill) {
        inst._labelHidden = true;
        inst.domPill.classList.add('hidden');
      }
    }
    if (this.world.sanctuaryCustomFishGroup) {
      this.world.sanctuaryCustomFishGroup.visible = true;
    }

    // 이웃 해변 레벨 및 가구 배치 로드
    const targetLevel = Math.max(1, Math.min(5, Math.floor(Number(target.level) || 5)));
    this.world.setSanctuaryLevel(targetLevel);
    if (Array.isArray(target.decors) && target.decors.length > 0 && typeof this.world.importSanctuaryDecors === 'function') {
      this.world.importSanctuaryDecors(target.decors);
    } else if (typeof this.world.applyDefaultSanctuaryStarter === 'function') {
      this.world.applyDefaultSanctuaryStarter(true);
    }
    this.world.refreshSanctuarySeat();

    // 이웃 해변 커스텀 물고기 3D 스폰 & 해변 응원 조개(분홍 가리비) 렌더링
    this._syncNeighborSanctuaryFishes3D();
    this._syncSanctuaryCheerShells3D();

    this.sound.ensureReady();
    this._syncSoundButton();
    if (this.sound && typeof this.sound.setSecretSpotAudio === 'function') {
      this.sound.setSecretSpotAudio(null);
    }
    this.currentSecretSpotId = null;

    this._setSpaceVisibility('my_sanctuary');
    this._setWaterState('land');
    const sandBar = document.getElementById('sand-play-bar');
    if (sandBar) sandBar.classList.add('hidden');
    this._syncDiveDockLabels();

    const sc = this.world.sanctuary;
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
    this.targetWalkPoint = null;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerRotY;

    this._updateHotSpringContextBtn();
    this._updateZoneStatusUI(gy);
    this._syncSpaceReturnBarUI();

    const camDist = this._isMobileLayout() ? 10.4 : 9.2;
    this.controls.target.set(0, this.playerPos.y + 1.15, 1.0);
    this.controls.setOrbitState(0.0, 1.34, camDist, true);
    this._triggerSmoothSceneTransition(0.85, -0.04);

    this.sound.playTreasureChime(this.playerPos);
    if (this.creaturesMgr) {
      this.creaturesMgr.spawnHeartBubbles(this.playerPos, 8, true);
    }
    this.player.triggerHappy(1.8);
    const fishCount = (target.fishes || []).length;
    this.showToast(
      '',
      `${target.ownerName}님의 해변 아지트에 놀러 왔어요`,
      `바닷속 물고기 ${fishCount}마리와 교감하고 하단 [조개편지 남기기]로 따뜻한 마음을 남겨보세요`
    );
  }

  _exitNeighborSanctuaryRestoreMine() {
    if (!this.visitingNeighborSanctuary) return;
    this.visitingNeighborSanctuary = null;
    this._movingSanctuaryShellEntry = null;
    this.closeCreatureObservePanel(true);
    this._clearNeighborSanctuaryFishes3D();
    this._clearNeighborCheerShellMeshes();

    if (this.world) {
      this.world.setSanctuaryLevel(this.sanctuaryLevel);
      if (Array.isArray(this._mySavedSanctuaryDecorsBackup)) {
        if (typeof this.world.importSanctuaryDecors === 'function') {
          this.world.importSanctuaryDecors(this._mySavedSanctuaryDecorsBackup);
        }
        this._mySavedSanctuaryDecorsBackup = null;
        this.world.refreshSanctuarySeat();
      }
    }
    this._syncMyCustomFish3DEntities();
    this._syncSanctuaryCheerShells3D();
    this._syncSpaceReturnBarUI();
  }

  _clearNeighborSanctuaryFishes3D() {
    if (!this._neighborSanctFishInstances) return;
    const fishGroup = this.world && (this.world.sanctuaryCustomFishGroup || (this.world.sanctuary && this.world.sanctuary.group));
    for (const inst of this._neighborSanctFishInstances.values()) {
      if (inst && inst.domPill && inst.domPill.parentNode) {
        inst.domPill.parentNode.removeChild(inst.domPill);
      }
      if (inst && inst.root) {
        if (fishGroup) fishGroup.remove(inst.root);
        if (this.world && typeof this.world.disposeCustomFishMesh === 'function') {
          this.world.disposeCustomFishMesh(inst.root);
        }
      }
    }
    this._neighborSanctFishInstances.clear();
  }

  _syncNeighborSanctuaryFishes3D() {
    this._clearNeighborSanctuaryFishes3D();
    const fishGroup = this.world && (this.world.sanctuaryCustomFishGroup || (this.world.sanctuary && this.world.sanctuary.group));
    if (!this.visitingNeighborSanctuary || !fishGroup) return;
    fishGroup.visible = true;
    const cradle = this.world.sanctuaryClamCradle;
    const ownerName = this.visitingNeighborSanctuary.ownerName || '이웃';
    const ownerId = this.visitingNeighborSanctuary.ownerId || '';
    const rawFishes = Array.isArray(this.visitingNeighborSanctuary.fishes)
      ? this.visitingNeighborSanctuary.fishes
      : [];
    const neighborEgg = rawFishes.find(f => f && f.stage === 'egg') || null;
    if (typeof this.world.syncSanctuaryClamCradle === 'function') {
      this.world.syncSanctuaryClamCradle(neighborEgg, true);
    }
    const fishes = rawFishes
      .filter(f => f && f.stage !== 'egg' && f.habitat !== 'public')
      .slice(0, 5);
    const bubblesLayer = document.getElementById('sanctuary-fish-bubbles-layer');

    fishes.forEach((f, idx) => {
      const fishCfg = {
        id: String(f.id || `nb_fish_${idx}`),
        species: f.species === 'seadragon' ? 'turtle' : (f.species === 'sunfish' ? 'seal' : String(f.species || 'shark')),
        name: String(f.name || '바다친구').slice(0, 6),
        stage: f.stage === 'baby' ? 'baby' : f.stage === 'youth' ? 'youth' : 'adult',
        justHatchedOnCradle: Boolean(f.justHatchedOnCradle),
        growth: f.stage === 'adult' ? 100 : 50,
        bodyColor: String(f.bodyColor || '#38bdf8'),
        finColor: String(f.finColor || '#38bdf8'),
        eyeStyle: String(f.eyeStyle || 'sparkle'),
        pattern: String(f.pattern || 'none'),
        finShape: String(f.finShape || 'basic'),
        accessory: String(f.accessory || 'none'),
        aura: String(f.aura || 'none'),
        likes: Math.max(0, Math.floor(Number(f.likes) || 0))
      };
      const mesh = this.world.buildCustomFishMesh(fishCfg);
      if (!mesh || !mesh.isObject3D) return;

      const baseAng = (cradle ? Math.atan2(cradle.z, cradle.x) : 0.785) + (idx - (fishes.length - 1) * 0.5) * 0.22;
      const baseR = 13.4 + (idx % 3) * 1.15;
      const safePos = this._ensureSanctuaryFishDeepWaterPos(
        Math.cos(baseAng) * baseR,
        Math.sin(baseAng) * baseR,
        12.8,
        16.5
      );
      let sx = safePos.x;
      let sz = safePos.z;
      const gY = safePos.gY;
      const depthPref = -1.42 - (idx % 3) * 0.22;
      let sy = this._clampFishSafeWaterY(depthPref, gY, 0.82, -1.10);
      if (fishCfg.stage === 'baby' && fishCfg.justHatchedOnCradle && cradle) {
        sx = cradle.x;
        sy = cradle.y + 0.52;
        sz = cradle.z;
      }
      mesh.position.set(sx, sy, sz);
      mesh.rotation.y = baseAng + Math.PI * 0.5;
      fishGroup.add(mesh);

      let domPill = null;
      if (bubblesLayer) {
        domPill = document.createElement('button');
        domPill.type = 'button';
        domPill.className = 'sanctuary-fish-status-pill title-font hidden';
        bubblesLayer.appendChild(domPill);
      }

      const spMeta = this._getMyFishSpeciesById(fishCfg.species);
      const inst = {
        id: fishCfg.id,
        root: mesh,
        fishData: fishCfg,
        ownerName,
        ownerId,
        domPill,
        _labelHidden: true,
        phase: idx * 1.3,
        depthPref,
        aiState: 'glide',
        aiTimer: 2.5 + idx * 0.9,
        wpX: Math.cos(baseAng + 0.35) * (baseR + 1.2),
        wpZ: Math.sin(baseAng + 0.35) * (baseR + 1.2),
        barrelRollTimer: 0,
        pettingAnimTimer: 0,
        happySpinTimer: 0,
        excitedTimer: 0
      };

      const creatureAdapter = {
        isRemoteCustomFish: true,
        ownerPeer: null,
        ownerId,
        ownerName,
        fishData: fishCfg,
        instanceRef: inst,
        root: mesh,
        speciesId: `neighbor_custom_${fishCfg.id}`,
        spec: {
          id: `neighbor_custom_${fishCfg.id}`,
          name: fishCfg.name,
          icon: spMeta ? spMeta.icon : '🐠',
          shape: 'fish',
          sizeScale: fishCfg.stage === 'adult' ? 1.0 : 0.75
        },
        bodyRadius: 0.45,
        bodyHalfLen: 0.48,
        effectiveScale: fishCfg.stage === 'adult' ? 1.0 : 0.75,
        velocity: new window.THREE.Vector3()
      };
      inst.creatureAdapter = creatureAdapter;
      mesh.userData.remoteCustomFishAdapter = creatureAdapter;
      if (mesh.userData.hitMesh) {
        mesh.userData.hitMesh.userData.remoteCustomFishAdapter = creatureAdapter;
      }
      if (domPill) {
        domPill.addEventListener('click', e => {
          e.stopPropagation();
          this.sound.ensureReady();
          this.sound.playFishTouch(this.playerPos);
          this._startApproachCreature(creatureAdapter, null);
        });
      }
      this._neighborSanctFishInstances.set(fishCfg.id, inst);
    });
  }

  openNeighborCheerModal() {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 해변에 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    if (this.activeSpace !== 'my_sanctuary' || !this.visitingNeighborSanctuary) {
      this.showToast('🐚', '조개편지는 친구 해변에 놀러 갔을 때만 남길 수 있어요', '');
      return;
    }
    const nb = this.visitingNeighborSanctuary;
    this.pendingShellWrite = { isSanctuaryCheer: true };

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

    if (sealEl) {
      const labelSpan = sealEl.querySelector('span');
      if (labelSpan) labelSpan.textContent = '조개편지';
    }
    if (titleEl) {
      titleEl.textContent = nb
        ? `${nb.ownerName}님의 해변에 조개편지 남기기`
        : '내 해변에 조개편지 남기기';
    }
    if (subEl) {
      subEl.classList.add('hidden');
      subEl.hidden = true;
    }
    const signEl = modal.querySelector('.shell-letter-sign');
    if (signEl) {
      signEl.textContent = '해변 방명록에 영구 보관됨';
    }
    inputEl.placeholder = '해변에 남길 따뜻한 한마디를 적어보세요 (최대 60자)';
    if (keepBtn) {
      keepBtn.textContent = '취소';
    }
    const submitBtn = document.getElementById('shell-write-submit-btn');
    if (submitBtn) {
      submitBtn.textContent = '모래사장에 내려놓기';
    }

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
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const isDesktopFinePointer = !isTouchDevice && Boolean(
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
    if (isDesktopFinePointer) {
      inputEl.focus();
    }
  }

  closeNeighborCheerModal() {
    const modal = document.getElementById('neighbor-cheer-modal');
    if (modal) modal.classList.add('hidden');
  }

  _syncSanctuaryCheerShells3D() {
    this._clearNeighborCheerShellMeshes();
    if (this.activeSpace !== 'my_sanctuary' || !this.world || typeof this.world.buildSanctuaryCheerShellMesh !== 'function') return;

    const list = this.visitingNeighborSanctuary
      ? (Array.isArray(this.visitingNeighborSanctuary.guestbook) ? this.visitingNeighborSanctuary.guestbook : [])
      : (Array.isArray(this.sanctuaryGuestbook) ? this.sanctuaryGuestbook : []);

    const recent = list.slice(0, 12);
    recent.forEach((entry, idx) => {
      const hasCoords = Number.isFinite(Number(entry.x)) && Number.isFinite(Number(entry.z));
      const ang = -0.95 + (idx % 6) * 0.38 + Math.floor(idx / 6) * 0.19;
      const rad = 4.2 + (idx % 3) * 0.85;
      const sx = hasCoords ? Number(entry.x) : Math.sin(ang) * rad * 0.65;
      const sz = hasCoords ? Number(entry.z) : Math.max(2.6, Math.cos(ang) * rad);
      const sRot = Number.isFinite(Number(entry.rotY)) ? Number(entry.rotY) : (idx * 1.17);
      if (!hasCoords) {
        entry.x = sx;
        entry.z = sz;
      }
      if (!Number.isFinite(Number(entry.rotY))) {
        entry.rotY = sRot;
      }
      if (!entry.id) entry.id = `gb_shell_${idx}`;
      this._spawnNeighborCheerShellOnBeach(entry, false);
    });
  }

  _spawnNeighborCheerShellOnBeach(entryOrText, playBounce = true) {
    const parentGroup = this.world && (this.world.sanctuaryCustomFishGroup || (this.world.sanctuary && this.world.sanctuary.group));
    if (!this.world || !parentGroup || typeof this.world.buildSanctuaryCheerShellMesh !== 'function') return null;

    const isObj = entryOrText && typeof entryOrText === 'object';
    const px = isObj && Number.isFinite(Number(entryOrText.x))
      ? Number(entryOrText.x)
      : ((this.playerPos ? this.playerPos.x : 0) + (Math.random() - 0.5) * 0.7);
    const pz = isObj && Number.isFinite(Number(entryOrText.z))
      ? Number(entryOrText.z)
      : ((this.playerPos ? this.playerPos.z : 4.8) + 0.55);
    const rotY = isObj && Number.isFinite(Number(entryOrText.rotY))
      ? Number(entryOrText.rotY)
      : (Math.random() * Math.PI * 2);

    const entry = isObj ? entryOrText : {
      id: `gb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromName: this._getCurrentOwnerName(),
      fromOwnerId: this._getCurrentOwnerId(),
      message: String(entryOrText || ''),
      x: px,
      z: pz,
      rotY,
      createdAt: Date.now()
    };

    const built = this.world.buildSanctuaryCheerShellMesh({
      x: entry.x,
      z: entry.z,
      rotY: entry.rotY,
      isRead: entry.isUnread === false,
      entry
    });
    const shellGroup = built && built.isObject3D ? built : (built && built.mesh ? built.mesh : null);
    if (!shellGroup) return null;

    shellGroup.userData.sanctuaryCheerEntry = entry;
    shellGroup.userData.msgAura = built.msgAura || shellGroup.userData.msgAura;
    shellGroup.traverse(c => {
      if (c && c.userData) {
        c.userData.sanctuaryCheerEntry = entry;
      }
    });

    if (playBounce) {
      shellGroup.scale.setScalar(0.01);
      shellGroup.userData.popTimer = 0.55;
    } else {
      shellGroup.scale.setScalar(1.0);
      shellGroup.userData.popTimer = 0;
    }

    parentGroup.visible = true;
    parentGroup.add(shellGroup);
    this._neighborCheerShellMeshes.push(shellGroup);
    return shellGroup;
  }

  _clearNeighborCheerShellMeshes() {
    const parentGroup = this.world && (this.world.sanctuaryCustomFishGroup || (this.world.sanctuary && this.world.sanctuary.group));
    if (!Array.isArray(this._neighborCheerShellMeshes) || !parentGroup) {
      this._neighborCheerShellMeshes = [];
      return;
    }
    this._neighborCheerShellMeshes.forEach(m => {
      if (m) parentGroup.remove(m);
    });
    this._neighborCheerShellMeshes = [];
  }

  _pickSanctuaryCheerShell(raycaster, maxDist = 38) {
    if (!Array.isArray(this._neighborCheerShellMeshes) || this._neighborCheerShellMeshes.length === 0) return null;
    const hitTargets = [];
    for (let i = 0; i < this._neighborCheerShellMeshes.length; i++) {
      const g = this._neighborCheerShellMeshes[i];
      if (!g || !g.visible) continue;
      if (g.userData && g.userData.hitMesh) {
        hitTargets.push(g.userData.hitMesh);
      } else {
        hitTargets.push(g);
      }
    }
    if (hitTargets.length === 0) return null;
    const hits = raycaster.intersectObjects(hitTargets, true);
    if (!hits || hits.length === 0 || hits[0].distance > maxDist) return null;
    let obj = hits[0].object;
    while (obj && (!obj.userData || !obj.userData.sanctuaryCheerEntry)) {
      obj = obj.parent;
    }
    return obj || null;
  }

  async _postSanctuaryCheerToServer(payload) {
    if (!payload) return;
    try {
      const base = this._getApiBaseUrl();
      const auth = this._cloudAuth();
      const token = (auth && auth.token) ? String(auth.token) : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      await fetch(`${base}/api/sanctuaries/cheer`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
    } catch (e) {}
  }

  async _fetchMyLatestSanctuaryGuestbookFromServer() {
    if (!this.isLoggedInAccount()) return;
    const myName = this._getCurrentOwnerName();
    if (!myName) return;
    try {
      const base = this._getApiBaseUrl();
      const res = await fetch(`${base}/api/sanctuaries?ownerName=${encodeURIComponent(myName)}`, { method: 'GET' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.sanctuary) return;
      const remoteGb = Array.isArray(data.sanctuary.guestbook) ? data.sanctuary.guestbook : [];
      if (remoteGb.length > 0) {
        const deletedSet = this._getDeletedGuestbookIds();
        const existingIds = new Set((this.sanctuaryGuestbook || []).map(it => it && it.id));
        let added = 0;
        remoteGb.forEach(item => {
          if (item && item.id && !existingIds.has(item.id) && !deletedSet.has(String(item.id))) {
            this.sanctuaryGuestbook.unshift(item);
            added++;
          }
        });
        if (added > 0) {
          this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook);
          if (Number(data.sanctuary.cheers) > (Number(this.mySanctuaryCheers) || 0)) {
            this.mySanctuaryCheers = Number(data.sanctuary.cheers);
          }
          this._claimUnrewardedSanctuaryGuestbookCheers();
          if (this.activeSpace === 'my_sanctuary' && !this.visitingNeighborSanctuary) {
            this._syncSanctuaryCheerShells3D();
          }
        }
      }
    } catch (e) {}
  }

  submitNeighborCheerMessage(msgText) {
    if (!this.isLoggedInAccount() || this.activeSpace !== 'my_sanctuary' || !this.visitingNeighborSanctuary) return;
    const rawMsg = String(msgText || '해변이 너무 예뻐요! 쉬었다 가요').replace(/\s+/g, ' ').trim().slice(0, 60);
    let cleanMsg = rawMsg;
    if (window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateShellLetter === 'function') {
      const check = window.Game.ChatFilter.validateShellLetter(rawMsg);
      if (!check.ok) {
        this.sound.ensureReady();
        this.sound.playPop();
        this.showToast('🐚', check.reason || '부적절한 표현은 조개편지에 쓸 수 없어요.', '');
        return;
      }
      cleanMsg = check.text;
    }
    this.closeNeighborCheerModal();

    const nb = this.visitingNeighborSanctuary;
    const isMyOwnSanctuary = !nb;
    const targetOwnerName = isMyOwnSanctuary ? this._getCurrentOwnerName() : nb.ownerName;
    const targetOwnerId = isMyOwnSanctuary ? this._getCurrentOwnerId() : (nb.ownerId || '');

    if (!isMyOwnSanctuary) {
      const kst = this._getKstDateInfo();
      const todayKey = kst.key;

      let rewardState = { dateKey: todayKey, count: 0, cheeredTargets: [] };
      try {
        const raw = localStorage.getItem('mulseom_daily_cheer_reward_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dateKey === todayKey) {
            rewardState = {
              dateKey: todayKey,
              count: Math.max(0, Math.floor(Number(parsed.count) || 0)),
              cheeredTargets: Array.isArray(parsed.cheeredTargets) ? parsed.cheeredTargets : []
            };
          }
        }
      } catch (e) {}

      const targetKey = nb.ownerName || nb.ownerId || 'neighbor';
      if (!rewardState.cheeredTargets.includes(targetKey)) {
        rewardState.cheeredTargets.push(targetKey);
        nb.cheers = Math.max(0, Math.floor(Number(nb.cheers) || 0)) + 1;
        const reg = this._loadNeighborSanctuariesRegistry();
        const hit = reg.find(it => it && it.ownerName === nb.ownerName);
        if (hit) {
          hit.cheers = nb.cheers;
          this._saveNeighborSanctuariesRegistry(reg);
        }
      }
      try {
        localStorage.setItem('mulseom_daily_cheer_reward_v1', JSON.stringify(rewardState));
      } catch (e) {}
    }

    const fromName = this._getCurrentOwnerName();
    const fromOwnerId = this._getCurrentOwnerId();
    const rawX = (this.playerPos ? this.playerPos.x : 0) + Math.sin(this.playerRotY || 0) * 0.75 + (Math.random() - 0.5) * 0.45;
    const rawZ = Math.max(1.8, (this.playerPos ? this.playerPos.z : 4.8) + Math.cos(this.playerRotY || 0) * 0.75 + (Math.random() - 0.5) * 0.45);
    const rad = Math.hypot(rawX, rawZ);
    const clampScale = rad > 7.8 ? 7.8 / rad : 1.0;
    const shellX = Math.round(rawX * clampScale * 100) / 100;
    const shellZ = Math.round(rawZ * clampScale * 100) / 100;
    const shellRotY = Math.round(Math.random() * Math.PI * 2 * 100) / 100;

    const cheerEntry = {
      id: `gb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      targetOwnerName,
      targetOwnerId,
      fromName,
      fromOwnerId,
      message: cleanMsg,
      x: shellX,
      z: shellZ,
      rotY: shellRotY,
      isUnread: true,
      rewardClaimed: isMyOwnSanctuary,
      createdAt: Date.now()
    };

    if (isMyOwnSanctuary) {
      if (!Array.isArray(this.sanctuaryGuestbook)) this.sanctuaryGuestbook = [];
      this.sanctuaryGuestbook.unshift(cheerEntry);
      this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook);
      this._syncSpaceReturnBarUI();
      this._saveUserProfile(true);
    } else {
      if (!Array.isArray(nb.guestbook)) nb.guestbook = [];
      nb.guestbook.unshift(cheerEntry);
      const regAfter = this._loadNeighborSanctuariesRegistry();
      const hitAfter = regAfter.find(it => it && (it.ownerName === nb.ownerName || (nb.ownerId && it.ownerId === nb.ownerId)));
      if (hitAfter) {
        if (!Array.isArray(hitAfter.guestbook)) hitAfter.guestbook = [];
        hitAfter.guestbook.unshift(cheerEntry);
        hitAfter.guestbook = hitAfter.guestbook.slice(0, 12);
        this._saveNeighborSanctuariesRegistry(regAfter);
      }
    }

    this._spawnNeighborCheerShellOnBeach(cheerEntry, true);
    this.sound.ensureReady();
    this.sound.playTreasureChime(this.playerPos);
    if (this.creaturesMgr && this.playerPos) {
      this.creaturesMgr.spawnHeartBubbles(this.playerPos, 12, true);
    }
    if (this.player) {
      this.player.triggerHappy(1.8);
    }
    this._updateZoneStatusUI(this.playerPos ? this.playerPos.y : 0.8);

    // 1) 실시간 WebSocket 패킷 전송 (집주인이 접속 중이면 즉시 3D 조개 스폰 + 토스트)
    if (!isMyOwnSanctuary && this.online && typeof this.online.sendSanctuaryCheer === 'function') {
      this.online.sendSanctuaryCheer(cheerEntry);
    }
    // 2) D1 서버 영구 저장 (집주인이 오프라인이어도 방명록 & 해변 3D 조개 영구 보존)
    this._postSanctuaryCheerToServer(cheerEntry);

    try {
      const inboxRaw = localStorage.getItem('mulseom_neighbor_guestbook_inbox_v1');
      const inbox = inboxRaw ? JSON.parse(inboxRaw) : [];
      if (Array.isArray(inbox)) {
        inbox.unshift(cheerEntry);
        localStorage.setItem('mulseom_neighbor_guestbook_inbox_v1', JSON.stringify(inbox.slice(0, 60)));
      }
    } catch (e) {}

    this.showToast(
      '🐚 조개편지를 놓았어요',
      isMyOwnSanctuary
        ? '내 해변 모래사장에 소중한 조개편지를 남겼어요!'
        : `${targetOwnerName}님의 해변 모래사장에 다정한 조개편지를 남겼어요!`,
      ''
    );
  }

  _mergeLocalNeighborGuestbookInbox() {
    if (!this.isLoggedInAccount()) return;
    const myName = this._getCurrentOwnerName();
    const myId = this._getCurrentOwnerId();
    try {
      const inboxRaw = localStorage.getItem('mulseom_neighbor_guestbook_inbox_v1');
      if (!inboxRaw) return;
      const inbox = JSON.parse(inboxRaw);
      if (!Array.isArray(inbox) || inbox.length === 0) return;
      const deletedSet = this._getDeletedGuestbookIds();
      const existingIds = new Set((this.sanctuaryGuestbook || []).map(g => g.id));
      let added = 0;
      const remain = [];
      inbox.forEach(item => {
        if (!item) return;
        const isMine = (myName && item.targetOwnerName === myName) || (myId && item.targetOwnerId && item.targetOwnerId === myId);
        if (isMine) {
          if (item.id && deletedSet.has(String(item.id))) {
            return;
          }
          if (!existingIds.has(item.id)) {
            this.sanctuaryGuestbook.unshift({
              id: String(item.id || `gb_${Date.now()}`),
              fromName: String(item.fromName || '윤슬다이버').slice(0, 16),
              fromOwnerId: String(item.fromOwnerId || ''),
              message: String(item.message || '해변이 너무 예뻐요! 쉬었다 가요').slice(0, 60),
              x: Number.isFinite(Number(item.x)) ? Number(item.x) : null,
              z: Number.isFinite(Number(item.z)) ? Number(item.z) : null,
              rotY: Number.isFinite(Number(item.rotY)) ? Number(item.rotY) : null,
              createdAt: Number(item.createdAt) || Date.now(),
              isUnread: true,
              rewarded: false
            });
            this.mySanctuaryCheers = (Number(this.mySanctuaryCheers) || 0) + 1;
            added++;
          }
        } else {
          remain.push(item);
        }
      });
      if (added > 0) {
        this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook);
        localStorage.setItem('mulseom_neighbor_guestbook_inbox_v1', JSON.stringify(remain));
      }
    } catch (e) {}
  }

  _handleIncomingSanctuaryDecor(msg) {
    if (!msg || !Array.isArray(msg.decors)) return;
    const ownerName = String(msg.ownerName || '').trim();
    const ownerId = String(msg.ownerId || '').trim();
    if (!ownerName && !ownerId) return;
    const baseName = ownerName.replace(/\d+$/, '').trim();

    const list = this._loadNeighborSanctuariesRegistry();
    let updatedReg = false;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it) continue;
      if (
        (ownerId && it.ownerId && it.ownerId === ownerId) ||
        (ownerName && it.ownerName === ownerName) ||
        (baseName && it.ownerName === baseName)
      ) {
        it.decors = msg.decors;
        it.updatedAt = Date.now();
        updatedReg = true;
      }
    }
    if (updatedReg) {
      this._saveNeighborSanctuariesRegistry(list);
    }

    if (this.activeSpace === 'my_sanctuary' && this.visitingNeighborSanctuary && this.world) {
      const v = this.visitingNeighborSanctuary;
      const vBase = String(v.ownerName || '').replace(/\d+$/, '').trim();
      const isVisitingThisOwner =
        (ownerId && v.ownerId && v.ownerId === ownerId) ||
        (ownerName && v.ownerName === ownerName) ||
        (baseName && (v.ownerName === baseName || vBase === baseName));
      if (isVisitingThisOwner) {
        v.decors = msg.decors;
        if (typeof this.world.importSanctuaryDecors === 'function') {
          this.world.importSanctuaryDecors(msg.decors);
        }
        if (typeof this.world.refreshSanctuarySeat === 'function') {
          this.world.refreshSanctuarySeat();
        }
      }
    }
  }

  _handleIncomingSanctuaryCheer(msg) {
    if (!this.isLoggedInAccount() || !msg) return;
    const rawCheerMsg = String(msg.message || '').trim().slice(0, 60);
    if (rawCheerMsg && window.Game && window.Game.ChatFilter && typeof window.Game.ChatFilter.validateShellLetter === 'function') {
      if (!window.Game.ChatFilter.validateShellLetter(rawCheerMsg).ok) return;
    }
    const myName = this._getCurrentOwnerName();
    const myId = this._getCurrentOwnerId();
    const myBaseName = String(myName || '').replace(/\d+$/, '').trim();
    const targetBaseName = String(msg.targetOwnerName || '').replace(/\d+$/, '').trim();
    const isForMe =
      (myId && msg.targetOwnerId && msg.targetOwnerId === myId) ||
      (myName && (msg.targetOwnerName === myName || (myBaseName && targetBaseName === myBaseName)));

    // 같은 이웃 해변에 함께 있는 다른 방문자 화면에서도 3D 분홍 가리비가 실시간 스폰되도록 처리
    if (!isForMe) {
      if (this.activeSpace === 'my_sanctuary' && this.visitingNeighborSanctuary) {
        const v = this.visitingNeighborSanctuary;
        const vBase = String(v.ownerName || '').replace(/\d+$/, '').trim();
        const isSameSanctuary =
          (msg.targetOwnerId && v.ownerId && msg.targetOwnerId === v.ownerId) ||
          (msg.targetOwnerName && (v.ownerName === msg.targetOwnerName || (targetBaseName && vBase === targetBaseName)));
        if (isSameSanctuary) {
          const newEntry = {
            id: msg.id || `gb_${Date.now()}`,
            fromName: String(msg.fromName || '윤슬다이버').slice(0, 16),
            fromOwnerId: String(msg.fromOwnerId || ''),
            message: String(msg.message || '해변이 너무 예뻐요! 쉬었다 가요').slice(0, 60),
            x: Number.isFinite(Number(msg.x)) ? Number(msg.x) : 0,
            z: Number.isFinite(Number(msg.z)) ? Number(msg.z) : 4.6,
            rotY: Number.isFinite(Number(msg.rotY)) ? Number(msg.rotY) : 0,
            createdAt: Number(msg.createdAt) || Date.now()
          };
          if (!Array.isArray(v.guestbook)) v.guestbook = [];
          if (!v.guestbook.some(it => it && it.id === newEntry.id)) {
            v.guestbook.unshift(newEntry);
            this._spawnNeighborCheerShellOnBeach(newEntry, true);
          }
        }
      }
      return;
    }

    const fromName = String(msg.fromName || '윤슬다이버').trim().slice(0, 16);
    const cheerMsg = String(msg.message || '해변이 너무 예뻐요! 쉬었다 가요').trim().slice(0, 60);
    const inMyOwnSanctuary = this.activeSpace === 'my_sanctuary' && !this.visitingNeighborSanctuary;
    const entryId = String(msg.id || `gb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    if (this._getDeletedGuestbookIds().has(entryId)) return;

    if (!Array.isArray(this.sanctuaryGuestbook)) this.sanctuaryGuestbook = [];
    if (this.sanctuaryGuestbook.some(it => it && it.id === entryId)) return;

    const entry = {
      id: entryId,
      fromName,
      fromOwnerId: String(msg.fromOwnerId || ''),
      message: cheerMsg,
      x: Number.isFinite(Number(msg.x)) ? Number(msg.x) : null,
      z: Number.isFinite(Number(msg.z)) ? Number(msg.z) : null,
      rotY: Number.isFinite(Number(msg.rotY)) ? Number(msg.rotY) : null,
      createdAt: Number(msg.createdAt) || Date.now(),
      isUnread: true,
      rewarded: inMyOwnSanctuary
    };
    this.sanctuaryGuestbook.unshift(entry);
    this.sanctuaryGuestbook = this._sanitizeSanctuaryGuestbook(this.sanctuaryGuestbook);
    this.mySanctuaryCheers = (Number(this.mySanctuaryCheers) || 0) + 1;

    if (inMyOwnSanctuary) {
      this._spawnNeighborCheerShellOnBeach(entry, true);
      this.addTreasure('seaglass', 5, true);
      this._syncMyCustomFishBadgeUI();
      this.sound.ensureReady();
      this.sound.playTreasureChime(this.playerPos);
      if (this.creaturesMgr && this.playerPos) {
        this.creaturesMgr.spawnHeartBubbles(this.playerPos, 10, true);
      }
      this.showToast(
        '🐚 조개편지 도착!',
        `${fromName}님이 내 해변에 조개편지를 남겼어요! (바다유리 +5)`,
        `"${cheerMsg}"`
      );
    }
    this._syncSpaceReturnBarUI();
    this._saveUserProfile();
  }

  _handleIncomingSanctuaryCheerDelete(msg) {
    if (!msg || !msg.id) return;
    const entryId = String(msg.id);
    this._markGuestbookIdDeleted(entryId);

    const targetOwnerName = String(msg.targetOwnerName || '').trim();
    const targetOwnerId = String(msg.targetOwnerId || '').trim();
    const targetBaseName = targetOwnerName.replace(/\d+$/, '').trim();

    if (Array.isArray(this.sanctuaryGuestbook)) {
      const beforeLen = this.sanctuaryGuestbook.length;
      this.sanctuaryGuestbook = this.sanctuaryGuestbook.filter(it => it && String(it.id) !== entryId);
      if (this.sanctuaryGuestbook.length !== beforeLen) {
        this._syncSpaceReturnBarUI();
      }
    }

    const reg = this._loadNeighborSanctuariesRegistry();
    let regChanged = false;
    reg.forEach(s => {
      if (s && Array.isArray(s.guestbook)) {
        const prevLen = s.guestbook.length;
        s.guestbook = s.guestbook.filter(it => it && String(it.id) !== entryId);
        if (s.guestbook.length !== prevLen) regChanged = true;
      }
    });
    if (regChanged) {
      this._saveNeighborSanctuariesRegistry(reg);
    }

    if (this.activeSpace === 'my_sanctuary') {
      if (this.visitingNeighborSanctuary) {
        const v = this.visitingNeighborSanctuary;
        const vBase = String(v.ownerName || '').replace(/\d+$/, '').trim();
        const isSameSanctuary =
          !targetOwnerName ||
          (targetOwnerId && v.ownerId && targetOwnerId === v.ownerId) ||
          (targetOwnerName && (v.ownerName === targetOwnerName || (targetBaseName && vBase === targetBaseName)));
        if (isSameSanctuary && Array.isArray(v.guestbook)) {
          v.guestbook = v.guestbook.filter(it => it && String(it.id) !== entryId);
          if (this.currentReadingShell && this.currentReadingShell.entryRef && String(this.currentReadingShell.entryRef.id) === entryId) {
            this.closeShellReadModal();
          }
          this._syncSanctuaryCheerShells3D();
        }
      } else {
        if (this.currentReadingShell && this.currentReadingShell.entryRef && String(this.currentReadingShell.entryRef.id) === entryId) {
          this.closeShellReadModal();
        }
        this._syncSanctuaryCheerShells3D();
      }
    }
  }

  _broadcastSanctuaryFishLive(eventType, targetFish = null) {
    if (!this.isLoggedInAccount() || !this.online || typeof this.online.sendSanctuaryFishLive !== 'function') return;
    const snap = this._buildMySanctuarySnapshot();
    const fishes = snap && Array.isArray(snap.fishes) ? snap.fishes : [];
    const serializedFish = targetFish ? {
      id: String(targetFish.id || 'cf_1'),
      species: targetFish.species === 'seadragon' ? 'turtle' : (targetFish.species === 'sunfish' ? 'seal' : String(targetFish.species || 'shark')),
      name: String(targetFish.name || '바다친구').slice(0, 6),
      stage: targetFish.stage === 'egg' ? 'egg' : (targetFish.stage === 'baby' ? 'baby' : (targetFish.stage === 'youth' ? 'youth' : 'adult')),
      eggWarmCount: Math.max(0, Math.min(10, Math.floor(Number(targetFish.eggWarmCount) || 0))),
      justHatchedOnCradle: Boolean(targetFish.justHatchedOnCradle),
      habitat: targetFish.habitat === 'public' ? 'public' : 'sanctuary',
      bodyColor: String(targetFish.bodyColor || '#38bdf8'),
      finColor: String(targetFish.finColor || '#38bdf8'),
      eyeStyle: String(targetFish.eyeStyle || 'sparkle'),
      pattern: String(targetFish.pattern || 'none'),
      finShape: String(targetFish.finShape || 'basic'),
      accessory: String(targetFish.accessory || 'none'),
      aura: String(targetFish.aura || 'none'),
      mode: targetFish.publicMode === 'free' ? 'free' : 'buddy',
      likes: Math.max(0, Math.floor(Number(targetFish.likes) || 0))
    } : null;
    this.online.sendSanctuaryFishLive({
      ownerName: this._getCurrentOwnerName(),
      ownerId: this._getCurrentOwnerId(),
      event: eventType || 'sync',
      fish: serializedFish,
      fishes
    });
  }

  _handleIncomingSanctuaryFishLive(msg) {
    if (!msg) return;
    if (msg.event === 'statue_like' || msg.ownerName === '__mulseom_statue__') {
      const remoteLikes = msg.fish && typeof msg.fish.likes === 'number' ? msg.fish.likes : null;
      this.triggerMulseomStatueLike(false, remoteLikes);
      return;
    }
    const ownerName = String(msg.ownerName || '').trim();
    const ownerId = String(msg.ownerId || '').trim();
    if (!ownerName && !ownerId) return;
    const baseName = ownerName.replace(/\d+$/, '').trim();
    const incomingFishes = Array.isArray(msg.fishes) ? msg.fishes : null;
    const incomingFish = msg.fish && typeof msg.fish === 'object' ? msg.fish : null;

    const reg = this._loadNeighborSanctuariesRegistry();
    let regChanged = false;
    reg.forEach(it => {
      if (!it) return;
      if (
        (ownerId && it.ownerId && it.ownerId === ownerId) ||
        (ownerName && it.ownerName === ownerName) ||
        (baseName && it.ownerName === baseName)
      ) {
        if (incomingFishes) {
          it.fishes = incomingFishes;
          regChanged = true;
        }
      }
    });
    if (regChanged) {
      this._saveNeighborSanctuariesRegistry(reg);
    }

    if (this.activeSpace !== 'my_sanctuary' || !this.visitingNeighborSanctuary || !this.world) return;
    const v = this.visitingNeighborSanctuary;
    const vBase = String(v.ownerName || '').replace(/\d+$/, '').trim();
    const isVisitingThisOwner =
      (ownerId && v.ownerId && v.ownerId === ownerId) ||
      (ownerName && v.ownerName === ownerName) ||
      (baseName && (v.ownerName === baseName || vBase === baseName));
    if (!isVisitingThisOwner) return;

    if (incomingFishes) {
      v.fishes = incomingFishes.map(f => Object.assign({}, f));
    } else if (incomingFish) {
      if (!Array.isArray(v.fishes)) v.fishes = [];
      const idx = v.fishes.findIndex(f => f && f.id === incomingFish.id);
      if (idx >= 0) v.fishes[idx] = Object.assign({}, v.fishes[idx], incomingFish);
      else v.fishes.push(Object.assign({}, incomingFish));
    }

    this._syncNeighborSanctuaryFishes3D();

    const cradle = this.world.sanctuaryClamCradle;
    const ev = String(msg.event || 'sync');
    const meta = incomingFish ? this._getMyFishSpeciesMeta(incomingFish.species) : null;

    if (ev === 'egg_adopt' && cradle && cradle.root) {
      cradle.wobbleTimer = 0.9;
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnBubbleRing(cradle.root.position, true);
        this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 14, true);
      }
      if (this.sound) this.sound.playTreasureChime(cradle.root.position);
      this.showToast('🥚', `${v.ownerName}님이 진주 조개 요람에 '${meta ? meta.eggName : '신비의 알'}'을 맞이했어요!`, '');
    } else if (ev === 'egg_warm' && cradle && cradle.root) {
      cradle.wobbleTimer = 0.85;
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 10, true);
      }
      if (this.sound && typeof this.sound.playFishTouch === 'function') {
        this.sound.playFishTouch(cradle.root.position);
      }
    } else if (ev === 'egg_hatch_start' && cradle && cradle.root) {
      cradle.wobbleTimer = 1.3;
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 14, true);
      }
      if (this.sound && typeof this.sound.playEggHatchSound === 'function') {
        this.sound.playEggHatchSound(cradle.root.position);
      }
    } else if (ev === 'egg_hatch_complete' && cradle && cradle.root) {
      this._spawnEvolutionLightPillarVFX(cradle.root.position);
      if (this.creaturesMgr) {
        this.creaturesMgr.spawnBubbleRing(cradle.root.position, true);
        this.creaturesMgr.spawnHeartBubbles(cradle.root.position, 22, true);
      }
      if (this.sound) this.sound.playTreasureChime(cradle.root.position);
      this.showToast('🐣', `${v.ownerName}님의 요람에서 아기 ${meta ? meta.name : '바다친구'}가 태어났어요!`, '');
    } else if (ev === 'baby_release' && incomingFish) {
      const inst = this._neighborSanctFishInstances && this._neighborSanctFishInstances.get(incomingFish.id);
      if (inst && inst.root && cradle && window.THREE) {
        const cAng = Math.atan2(cradle.z, cradle.x);
        const safeSea = this._ensureSanctuaryFishDeepWaterPos(Math.cos(cAng) * 13.4, Math.sin(cAng) * 13.4, 12.8, 16.5);
        const sy = this._clampFishSafeWaterY(-1.42, safeSea.gY, 0.82, -1.10);
        this._babySeaJumpAnim = {
          fishId: incomingFish.id,
          fishName: incomingFish.name || '바다친구',
          inst,
          startPos: new window.THREE.Vector3(cradle.x, cradle.y + 0.52, cradle.z),
          endPos: new window.THREE.Vector3(safeSea.x, sy, safeSea.z),
          elapsed: 0,
          duration: 1.2
        };
      }
      if (this.sound) this.sound.playBubbleRing(this.playerPos);
      this.showToast('🌊', `${v.ownerName}님의 아기 물고기 '${incomingFish.name || '바다친구'}'가 첫 바다로 입수했어요!`, '');
    } else if (ev === 'fish_evolve' && incomingFish) {
      const inst = this._neighborSanctFishInstances && this._neighborSanctFishInstances.get(incomingFish.id);
      if (inst && inst.root) {
        inst.barrelRollTimer = 1.1;
        inst.excitedTimer = 2.2;
        this._spawnEvolutionLightPillarVFX(inst.root.position);
        if (this.creaturesMgr) {
          this.creaturesMgr.spawnBubbleRing(inst.root.position, true);
          this.creaturesMgr.spawnHeartBubbles(inst.root.position, 20, true);
        }
      }
      if (this.sound) this.sound.playTreasureChime(this.playerPos);
      const stageKor = incomingFish.stage === 'adult' ? '성체' : '청년';
      this.showToast('✨', `${v.ownerName}님의 '${incomingFish.name || '바다친구'}'가 ${stageKor} 단계로 진화했어요!`, '');
    }
  }

  _claimUnrewardedSanctuaryGuestbookCheers() {
    if (!this.isLoggedInAccount()) return false;
    this._mergeLocalNeighborGuestbookInbox();
    const list = Array.isArray(this.sanctuaryGuestbook) ? this.sanctuaryGuestbook : [];
    const unrewarded = list.filter(it => it && !it.rewarded);
    if (unrewarded.length === 0) return false;

    const glassGain = Math.min(25, unrewarded.length * 5);
    unrewarded.forEach(it => {
      it.rewarded = true;
    });
    this.addTreasure('seaglass', glassGain, true);
    this._syncMyCustomFishBadgeUI();
    this._syncSpaceReturnBarUI();
    this._saveUserProfile();

    const firstSender = unrewarded[0].fromName || '다이버';
    const extraCnt = unrewarded.length - 1;
    const whoText = extraCnt > 0 ? `[${firstSender}]님 외 ${extraCnt}명이` : `[${firstSender}]님이`;
    this.showToast(
      '🐚 조개편지 도착!',
      `반가운 다이버가 다녀갔어요! ${whoText} 내 해변에 조개편지를 남겼어요`,
      `선물: 바다유리 +${glassGain} 획득`
    );
    return true;
  }

  openSanctuaryGuestbookModal() {
    if (!this.isLoggedInAccount()) {
      this.showToast('', '로그인하면 이웃 해변에 놀러 가고 조개편지를 남길 수 있어요', '');
      this.openAccountModal('profile', true);
      return;
    }
    this._mergeLocalNeighborGuestbookInbox();
    this._fetchMyLatestSanctuaryGuestbookFromServer().then(() => {
      const modalNow = document.getElementById('sanctuary-guestbook-modal');
      if (modalNow && !modalNow.classList.contains('hidden')) {
        const subNow = document.getElementById('sanctuary-guestbook-sub');
        if (subNow) {
          subNow.textContent = `내 해변 누적 응원 ${this.mySanctuaryCheers || 0} · 다녀간 다이버들의 따뜻한 인사`;
        }
        this._renderSanctuaryGuestbookList();
      }
    });
    const modal = document.getElementById('sanctuary-guestbook-modal');
    const subEl = document.getElementById('sanctuary-guestbook-sub');
    if (subEl) {
      subEl.textContent = `내 해변 누적 응원 ${this.mySanctuaryCheers || 0} · 다녀간 다이버들의 따뜻한 인사`;
    }
    if (Array.isArray(this.sanctuaryGuestbook)) {
      this.sanctuaryGuestbook.forEach(it => {
        if (it) it.isUnread = false;
      });
    }
    this._syncSpaceReturnBarUI();
    this._saveUserProfile();
    this._renderSanctuaryGuestbookList();
    if (modal) modal.classList.remove('hidden');
  }

  closeSanctuaryGuestbookModal() {
    const modal = document.getElementById('sanctuary-guestbook-modal');
    if (modal) modal.classList.add('hidden');
  }

  _formatRelativeTimeKor(ts) {
    const diffSec = Math.max(1, Math.floor((Date.now() - (Number(ts) || Date.now())) / 1000));
    if (diffSec < 60) return '방금 전';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}분 전`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}시간 전`;
    return `${Math.floor(diffHr / 24)}일 전`;
  }

  _renderSanctuaryGuestbookList() {
    const listEl = document.getElementById('sanctuary-guestbook-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    const items = Array.isArray(this.sanctuaryGuestbook) ? this.sanctuaryGuestbook : [];
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'guestbook-empty-box';
      empty.textContent = '아직 남겨진 조개편지가 없어요. 상단 [이웃 해변 파도타기]로 다른 다이버의 해변에 놀러 가 조개편지를 남겨보세요!';
      listEl.appendChild(empty);
      return;
    }

    items.forEach(entry => {
      const card = document.createElement('div');
      card.className = 'guestbook-item-card';

      const main = document.createElement('div');
      main.className = 'guestbook-item-main';

      const head = document.createElement('div');
      head.className = 'guestbook-item-head';

      const author = document.createElement('span');
      author.className = 'guestbook-item-author title-font';
      author.textContent = entry.fromName;

      const time = document.createElement('span');
      time.className = 'guestbook-item-time';
      time.textContent = this._formatRelativeTimeKor(entry.createdAt);

      head.appendChild(author);
      head.appendChild(time);

      const msg = document.createElement('div');
      msg.className = 'guestbook-item-msg';
      msg.textContent = entry.message;

      main.appendChild(head);
      main.appendChild(msg);

      const actions = document.createElement('div');
      actions.className = 'guestbook-item-actions';

      const visitBtn = document.createElement('button');
      visitBtn.type = 'button';
      visitBtn.className = 'guestbook-visit-btn title-font';
      visitBtn.textContent = '답방 가기';
      visitBtn.addEventListener('click', () => {
        this.sound.ensureReady();
        this.sound.playPop();
        this.closeSanctuaryGuestbookModal();
        this.visitNeighborSanctuaryByName(entry.fromName);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'guestbook-delete-btn title-font';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', () => {
        this.sound.ensureReady();
        this.sound.playPop();
        const entryId = String(entry.id || '');
        if (entryId) {
          this._markGuestbookIdDeleted(entryId);
        }
        this.sanctuaryGuestbook = (this.sanctuaryGuestbook || []).filter(it => it && it.id !== entryId);
        this._syncSanctuaryCheerShells3D();
        this._syncSpaceReturnBarUI();
        this._saveUserProfile();
        this._syncMySanctuaryToNeighborRegistry();
        if (entryId && this.online && typeof this.online.sendSanctuaryCheerDelete === 'function') {
          this.online.sendSanctuaryCheerDelete({
            id: entryId,
            targetOwnerName: this._getCurrentOwnerName(),
            targetOwnerId: this._getCurrentOwnerId()
          });
        }
        this._renderSanctuaryGuestbookList();
        const subNow = document.getElementById('sanctuary-guestbook-sub');
        if (subNow) {
          subNow.textContent = `내 해변 누적 응원 ${this.mySanctuaryCheers || 0} · 다녀간 다이버들의 따뜻한 인사`;
        }
        this.showToast('🐚', '내 해변에서 조개편지를 삭제했어요', '');
      });

      actions.appendChild(visitBtn);
      actions.appendChild(delBtn);

      card.appendChild(main);
      card.appendChild(actions);
      listEl.appendChild(card);
    });
  }
}

window.Game.init = function () {
  window.oceanApp = new OceanMetaverseApp();
};
