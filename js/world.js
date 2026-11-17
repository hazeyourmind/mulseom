window.Game = window.Game || {};

window.Game.setSRGB = window.Game.setSRGB || function (tex) {
  const T = window.THREE;
  if (!T || !tex) return;
  if (T.SRGBColorSpace && !(T.ColorManagement && T.ColorManagement.legacyMode === true)) {
    tex.colorSpace = T.SRGBColorSpace;
  } else if (T.LinearEncoding !== undefined) {
    tex.encoding = T.LinearEncoding;
  }
};

window.Game.createBakedTexture = window.Game.createBakedTexture || function (width, height, drawFn, opts) {
  opts = opts || {};
  const T = window.THREE;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  drawFn(ctx, width, height);
  let tex = null;
  if (T.DataTexture && ctx.getImageData) {
    try {
      const img = ctx.getImageData(0, 0, width, height);
      const bytes = new Uint8Array(img.data.length);
      bytes.set(img.data);
      tex = new T.DataTexture(bytes, width, height);
      tex.flipY = true;
      tex.magFilter = T.LinearFilter;
      tex.minFilter = T.LinearFilter;
      tex.generateMipmaps = false;
    } catch (e) { tex = null; }
  }
  if (!tex) tex = new T.CanvasTexture(c);
  if (opts.repeat && T.RepeatWrapping) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  if (opts.isSRGB !== false) window.Game.setSRGB(tex);
  tex.needsUpdate = true;
  return tex;
};

const BEACH_SHELL_KINDS = [
  { id: 'pinkscallop', icon: '🌸', label: '분홍 가리비', primary: '#ff9ebb', secondary: '#ffe5ec' },
  { id: 'conch', icon: '🐚', label: '달콤 소라껍데기', primary: '#f4a261', secondary: '#fff1e6' },
  { id: 'starfish', icon: '⭐', label: '산호 별불가사리', primary: '#ff758f', secondary: '#ffd166' },
  { id: 'pearlclam', icon: '🦪', label: '진주 품은 조개', primary: '#c8b6ff', secondary: '#fffdf7' },
  { id: 'seaglass', icon: '💎', label: '민트 바다유리', primary: '#64dfdf', secondary: '#caf0f8' }
];
window.Game.BEACH_SHELL_KINDS = BEACH_SHELL_KINDS;

// 나만의 해변 만들기: 아기자기한 기본 해변 소품 7종 + 무지개 자개·별모래로 해금하는 레어 해변 아이템 3종 (총 10종)
const SANCTUARY_DECOR_CATALOG = [
  { id: 'parasol', icon: '🏖️', label: '라탄 태슬 파라솔', primary: '#dfc298', secondary: '#fffaf2', footprintRadius: 1.48, labelHeight: 2.68 },
  { id: 'beach_chair', icon: '🛏️', label: '화이트 캐노피 데이베드', primary: '#b5835a', secondary: '#fffaf2', isChair: true, footprintRadius: 1.48, labelHeight: 2.34 },
  { id: 'hammock', icon: '🏝️', label: '마크라메 레이스 해먹', primary: '#faf3e8', secondary: '#dfc298', isChair: true, footprintRadius: 1.38, labelHeight: 1.24 },
  { id: 'linen_towel', icon: '🧺', label: '원형 라탄 러그 & 코코넛', primary: '#ebd5b3', secondary: '#fffdf9', isChair: true, footprintRadius: 1.16, labelHeight: 0.56 },
  { id: 'palm_tree', icon: '🌴', label: '해변 야자수', primary: '#56c26b', secondary: '#d8b48a', footprintRadius: 1.28, labelHeight: 3.15 },
  { id: 'sandcastle', icon: '🏰', label: '산호석 미니 등대 정원', primary: '#fdfaf5', secondary: '#d4a373', footprintRadius: 0.92, labelHeight: 1.35 },
  { id: 'surfboard_rack', icon: '🏄', label: '우드 롱보드 & 플루메리아', primary: '#c99364', secondary: '#fff8ee', footprintRadius: 0.95, labelHeight: 1.85 },
  {
    id: 'picnic_set',
    icon: '🧺',
    label: '발리 좌식 티 테이블',
    primary: '#a97449',
    secondary: '#fffaf2',
    isChair: true,
    rare: true,
    unlockId: 'sanct_picnic_set',
    cost: { seaglass: 0, pearl: 0, starsand: 16 },
    desc: '라탄 방석과 원목 좌식 테이블 위에 열대과일 플래터가 놓인 발리 리조트 티타임 존이에요',
    footprintRadius: 1.32,
    labelHeight: 0.88
  },
  {
    id: 'flamingo_tube',
    icon: '🦢',
    label: '화이트 스완 & 진주 튜브',
    primary: '#ffffff',
    secondary: '#e9c46a',
    rare: true,
    unlockId: 'sanct_flamingo_tube',
    cost: { seaglass: 0, pearl: 0, starsand: 20 },
    desc: '우아한 화이트 스완 튜브와 영롱한 진주조개 비치볼이 어우러진 리조트 물놀이 세트예요',
    footprintRadius: 1.08,
    labelHeight: 1.06
  },
  {
    id: 'campfire_lounge',
    icon: '🔥',
    label: '별빛 모닥불',
    primary: '#ffb703',
    secondary: '#cfa97e',
    isChair: true,
    rare: true,
    unlockId: 'sanct_campfire_lounge',
    cost: { seaglass: 0, pearl: 0, starsand: 25 },
    desc: '조약돌 화로 속 따스하게 타오르는 모닥불과 유목 통나무 벤치가 어우러진 낭만 쉼터예요',
    footprintRadius: 1.36,
    labelHeight: 1.12
  },
  {
    id: 'parasol_sunbed',
    icon: '🏖️',
    label: '파라솔&선베드',
    primary: '#e89384',
    secondary: '#8ad4c8',
    isChair: true,
    mainBeachOnly: true,
    footprintRadius: 1.68,
    labelHeight: 2.68
  },
  {
    id: 'rock_cluster',
    icon: '🪨',
    label: '해안 바위',
    primary: '#c9b59c',
    secondary: '#e6d8c5',
    mainBeachOnly: true,
    footprintRadius: 1.28,
    labelHeight: 0.72
  },
  {
    id: 'dune_flora',
    icon: '🌼',
    label: '해안 꽃풀',
    primary: '#ffadc2',
    secondary: '#88b88a',
    mainBeachOnly: true,
    footprintRadius: 0.72,
    labelHeight: 0.65
  },
  {
    id: 'campfire_main',
    icon: '🔥',
    label: '대형 모닥불 라운지',
    primary: '#ff9248',
    secondary: '#cdb396',
    mainBeachOnly: true,
    isUniqueMainCampfire: true,
    footprintRadius: 3.55,
    labelHeight: 1.45
  },
  {
    id: 'sparkler_bucket',
    icon: '🎇',
    label: '스파클러 통',
    primary: '#ffd166',
    secondary: '#d69e66',
    mainBeachOnly: true,
    isUniqueMainSparkler: true,
    footprintRadius: 1.15,
    labelHeight: 1.18
  }
];
const SANCTUARY_REMOVED_DECOR_IDS = new Set([
  'wood_table',
  'cooler_basket',
  'sunset_cabana',
  'pearl_arch',
  'crystal_table',
  'glass_lantern',
  'shell_set',
  'pearl_lamp',
  'lantern',
  'rainbow_coral'
]);
const SANCTUARY_LEGACY_DECOR_MAP = {
  clam_bed: 'beach_chair',
  wood_chair: 'beach_chair',
  fan_arch: 'parasol',
  star_fountain: 'linen_towel',
  bonfire: 'campfire_lounge',
  surfboard: 'surfboard_rack',
  picnic_spot: 'picnic_set',
  float_toys: 'flamingo_tube'
};
const _worldT = (key, params, fallback) => {
  if (key === 'world.hotspring.stone_stool') {
    return _worldLang() === 'en' ? 'Stone Stool' : '자연석 바위 의자';
  }
  if (window.Game && typeof window.Game.t === 'function') {
    const val = window.Game.t(key, params, fallback);
    if (val && val !== key) return val;
  }
  return fallback;
};

const _worldLang = () => (window.Game && window.Game.i18n && typeof window.Game.i18n.getLang === 'function')
  ? window.Game.i18n.getLang()
  : 'ko';

const BEACH_SHELL_KINDS_EN = {
  pinkscallop: 'Pink Scallop',
  conch: 'Sweet Conch Shell',
  starfish: 'Coral Sea Star',
  pearlclam: 'Pearl Clam',
  seaglass: 'Mint Sea Glass'
};

const SANCTUARY_DECOR_CATALOG_EN = {
  parasol: { label: 'Rattan Tassel Parasol' },
  beach_chair: { label: 'White Canopy Daybed' },
  hammock: { label: 'Macrame Lace Hammock' },
  linen_towel: { label: 'Round Rattan Rug & Coconut' },
  palm_tree: { label: 'Beach Palm' },
  sandcastle: { label: 'Coral Stone Mini Lighthouse' },
  surfboard_rack: { label: 'Wood Longboard & Plumeria' },
  picnic_set: {
    label: 'Bali Low Tea Table',
    desc: 'A Bali resort tea nook with rattan cushions, a low teak table, and a tropical fruit platter.'
  },
  flamingo_tube: {
    label: 'White Swan & Pearl Float',
    desc: 'A resort water play set featuring a graceful white swan float and a pearl shell beach ball.'
  },
  campfire_lounge: {
    label: 'Starlight Campfire',
    desc: 'A romantic beach nook with a warm pebble campfire and driftwood benches.'
  },
  parasol_sunbed: { label: 'Parasol & Sunbed' },
  rock_cluster: { label: 'Coastal Rocks' },
  dune_flora: { label: 'Dune Flowers' },
  campfire_main: { label: 'Grand Campfire Lounge' },
  sparkler_bucket: { label: 'Sparkler Barrel' }
};

function syncWorldDataLocale(lang, worldInstance = null) {
  const activeLang = lang === 'en' ? 'en' : 'ko';
  BEACH_SHELL_KINDS.forEach(k => {
    if (!k) return;
    if (typeof k._koLabel !== 'string') k._koLabel = k.label;
    k.label = (activeLang === 'en' && BEACH_SHELL_KINDS_EN[k.id]) ? BEACH_SHELL_KINDS_EN[k.id] : k._koLabel;
  });
  SANCTUARY_DECOR_CATALOG.forEach(d => {
    if (!d) return;
    if (typeof d._koLabel !== 'string') d._koLabel = d.label;
    if (d.desc && typeof d._koDesc !== 'string') d._koDesc = d.desc;
    const enItem = SANCTUARY_DECOR_CATALOG_EN[d.id];
    d.label = (activeLang === 'en' && enItem && enItem.label) ? enItem.label : d._koLabel;
    if (d.desc || d._koDesc) {
      d.desc = (activeLang === 'en' && enItem && enItem.desc) ? enItem.desc : d._koDesc;
    }
  });

  if (worldInstance) {
    if (Array.isArray(worldInstance.droppedShells)) {
      worldInstance.droppedShells.forEach(sh => {
        if (!sh) return;
        const kindDef = BEACH_SHELL_KINDS.find(k => k.id === sh.kindId);
        if (kindDef) sh.label = kindDef.label;
      });
    }
    const updateDecorLabels = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(it => {
        if (!it) return;
        const def = SANCTUARY_DECOR_CATALOG.find(d => d.id === it.kindId);
        if (def) it.label = def.label;
      });
    };
    updateDecorLabels(worldInstance.placedSanctuaryDecors);
    updateDecorLabels(worldInstance.placedMainBeachDecors);

    if (worldInstance.hotSpring && Array.isArray(worldInstance.hotSpring.seats)) {
      worldInstance.hotSpring.seats.forEach(seat => {
        if (!seat) return;
        seat.label = seat.tier === 'inner'
          ? (activeLang === 'en' ? 'Stone Stool' : _worldT('world.hotspring.stone_stool' || '', null, '자연석 바위 의자'))
          : _worldT('world.hotspring.log_bench', null, '통나무 벤치');
      });
    }
    if (Array.isArray(worldInstance.interactiveProps)) {
      worldInstance.interactiveProps.forEach(p => {
        if (!p) return;
        if (p.type === 'clam') {
          p.title = _worldT('world.prop.clam_title', null, '반짝이는 대왕 진주조개!');
          p.desc = _worldT('world.prop.clam_desc', null, '조개가 살짝 열리며 영롱한 분홍빛 진주가 인사를 건네네요!');
        } else if (p.type === 'chest') {
          p.title = _worldT('world.prop.chest_title', null, '황금 보석상자 발견 대박 보상!');
          p.desc = _worldT('world.prop.chest_desc', null, '상자 안에서 반짝이는 별모래 보따리가 쏟아져 나왔어요!');
        }
      });
    }
    if (Array.isArray(worldInstance.treasures)) {
      const starLabel = _worldT('world.treasure.starsand', null, '별모래');
      worldInstance.treasures.forEach(tr => {
        if (tr) tr.label = starLabel;
      });
    }
    if (typeof worldInstance.redrawSparklerSign === 'function') {
      worldInstance.redrawSparklerSign();
    }
    if (worldInstance.dalsuMerchant) {
      worldInstance.dalsuMerchant.lastClockKey = '';
      if (typeof worldInstance.updateDalsuClockDisplay === 'function' && Number.isFinite(worldInstance._lastClockRemainSec)) {
        worldInstance.updateDalsuClockDisplay(worldInstance._lastClockRemainSec, worldInstance._lastClockZoneCount || 0, worldInstance._lastClockUrgent);
      }
    }
    if (typeof worldInstance.refreshSanctuarySeat === 'function') {
      worldInstance.refreshSanctuarySeat();
    }
  }
}

window.Game.SANCTUARY_DECOR_CATALOG = SANCTUARY_DECOR_CATALOG;
window.Game.syncWorldDataLocale = syncWorldDataLocale;
syncWorldDataLocale(_worldLang());

const _sanctuaryDecorThumbCache = new Map();
window.Game.getSanctuaryDecorThumbUrl = function (decorId) {
  if (_sanctuaryDecorThumbCache.has(decorId)) return _sanctuaryDecorThumbCache.get(decorId);
  const bg = `<rect width="80" height="80" rx="18" fill="#eaf8fa"/><path d="M0 54 Q40 49 80 54 L80 80 L0 80 Z" fill="#f7ead4"/><path d="M0 52 Q20 49 40 52 T80 52 L80 57 L0 57 Z" fill="#8be3ec" opacity="0.55"/>`;
  let art = '';
  switch (decorId) {
    case 'parasol':
      art = `<ellipse cx="40" cy="65" rx="18" ry="5" fill="#d9c3a5" opacity="0.55"/><rect x="38" y="30" width="4" height="35" rx="2" fill="#b5835a"/><path d="M12 34 Q40 12 68 34 Z" fill="#dfc298" stroke="#c8a273" stroke-width="1.5"/><path d="M22 33 Q40 15 40 18 M58 33 Q40 15 40 18 M40 18 L40 34" stroke="#c8a273" stroke-width="1.3" fill="none"/><path d="M14 34 L14 39 M21 34 L21 40 M28 34 L28 40 M35 34 L35 40 M42 34 L42 40 M49 34 L49 40 M56 34 L56 40 M63 34 L63 39" stroke="#fffaf2" stroke-width="2.8" stroke-linecap="round"/><circle cx="40" cy="17" r="3" fill="#b5835a"/>`;
      break;
    case 'beach_chair':
      art = `<ellipse cx="40" cy="65" rx="22" ry="5" fill="#d9c3a5" opacity="0.55"/><rect x="18" y="45" width="44" height="10" rx="3" fill="#b5835a"/><rect x="20" y="40" width="40" height="7" rx="3" fill="#fffaf2" stroke="#e2d5c4" stroke-width="1"/><rect x="22" y="35" width="11" height="6" rx="2.5" fill="#cfe8df"/><line x1="20" y1="20" x2="20" y2="62" stroke="#b5835a" stroke-width="3" stroke-linecap="round"/><line x1="60" y1="20" x2="60" y2="62" stroke="#b5835a" stroke-width="3" stroke-linecap="round"/><line x1="18" y1="20" x2="62" y2="20" stroke="#b5835a" stroke-width="3.2" stroke-linecap="round"/><path d="M20 20 Q28 34 21 52 L25 52 Q31 35 28 20 Z" fill="#ffffff" opacity="0.86"/><path d="M60 20 Q52 34 59 52 L55 52 Q49 35 52 20 Z" fill="#ffffff" opacity="0.86"/><path d="M20 20 Q40 27 60 20 Z" fill="#ffffff" opacity="0.82"/>`;
      break;
    case 'hammock':
      art = `<ellipse cx="40" cy="64" rx="22" ry="5" fill="#d9c3a5" opacity="0.55"/><path d="M12 58 Q16 40 22 34 M68 58 Q64 40 58 34 M16 58 L64 58" stroke="#b07d52" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M18 35 Q40 56 62 35 Q40 45 18 35 Z" fill="#faf3e8" stroke="#dfc298" stroke-width="1.8"/><path d="M26 39 L33 45 M36 41 L44 46 M47 41 L54 39 M25 41 L25 48 M32 45 L32 52 M40 46 L40 53 M48 45 L48 52 M55 41 L55 48" stroke="#fffaf2" stroke-width="1.8" stroke-linecap="round"/><circle cx="27" cy="39" r="4.5" fill="#dfc298" stroke="#fffaf2" stroke-width="1.2"/>`;
      break;
    case 'linen_towel':
      art = `<ellipse cx="38" cy="48" rx="24" ry="15" fill="#ebd5b3" stroke="#c8a273" stroke-width="2"/><ellipse cx="38" cy="48" rx="16" ry="9.5" fill="#fffdf9" stroke="#e2d5c4" stroke-width="1.5" stroke-dasharray="3 2"/><ellipse cx="29" cy="44" rx="6" ry="3.6" fill="#fffaf2" stroke="#dfc298" stroke-width="1.2"/><ellipse cx="56" cy="52" rx="10" ry="5" fill="#b5835a"/><circle cx="52" cy="48" r="5" fill="#6f4e37"/><ellipse cx="52" cy="45" rx="3.2" ry="1.8" fill="#fffdf9"/><line x1="53" y1="45" x2="57" y2="37" stroke="#52b788" stroke-width="2" stroke-linecap="round"/><ellipse cx="62" cy="50" rx="5.5" ry="2.5" fill="#f3d59b"/><ellipse cx="62" cy="48" rx="3" ry="2" fill="#e6c07b"/>`;
      break;
    case 'glass_lantern':
      art = `<ellipse cx="40" cy="64" rx="15" ry="4.5" fill="#d9c3a5" opacity="0.55"/><circle cx="40" cy="42" r="20" fill="#fff3b0" opacity="0.42"/><path d="M30 28 A10 10 0 0 1 50 28" stroke="#c89f70" stroke-width="3" fill="none"/><rect x="27" y="28" width="26" height="30" rx="8" fill="#80e5de" fill-opacity="0.82" stroke="#fff" stroke-width="2"/><circle cx="40" cy="45" r="7.5" fill="#fff3b0"/><ellipse cx="40" cy="59" rx="15" ry="4" fill="#c89f70"/>`;
      break;
    case 'shell_set':
      art = `<path d="M16 48 Q16 28 32 28 Q48 28 48 48 Z" fill="#ff9ebb" stroke="#fff" stroke-width="1.8"/><line x1="32" y1="30" x2="24" y2="47" stroke="#ffe5ec" stroke-width="1.6"/><line x1="32" y1="30" x2="32" y2="47" stroke="#ffe5ec" stroke-width="1.6"/><line x1="32" y1="30" x2="40" y2="47" stroke="#ffe5ec" stroke-width="1.6"/><polygon points="55,34 58,42 66,43 60,48 62,56 55,52 48,56 50,48 44,43 52,42" fill="#ff758f" stroke="#ffd166" stroke-width="1.2"/><ellipse cx="32" cy="58" rx="9" ry="6" fill="#f4a261" stroke="#fff1e6" stroke-width="1.5"/>`;
      break;
    case 'palm_tree':
      art = `<ellipse cx="40" cy="65" rx="16" ry="4.5" fill="#d9c3a5" opacity="0.55"/><path d="M38 64 Q33 45 42 26" stroke="#c89b6e" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M42 26 Q20 16 12 29 Q26 26 42 26 Z" fill="#52b765"/><path d="M42 26 Q64 16 70 29 Q56 26 42 26 Z" fill="#52b765"/><path d="M42 26 Q24 8 18 16 Q32 18 42 26 Z" fill="#70d47b"/><path d="M42 26 Q60 8 66 16 Q52 18 42 26 Z" fill="#70d47b"/><circle cx="39" cy="29" r="3.4" fill="#8d5b34"/><circle cx="45" cy="29" r="3.4" fill="#8d5b34"/>`;
      break;
    case 'sandcastle':
      art = `<ellipse cx="40" cy="64" rx="22" ry="5.5" fill="#d9c3a5" opacity="0.58"/><rect x="30" y="30" width="20" height="32" rx="3" fill="#fdfaf5" stroke="#e5dccf" stroke-width="1.5"/><rect x="27" y="27" width="26" height="5" rx="2" fill="#b5835a"/><polygon points="27,27 40,14 53,27" fill="#d4a373"/><rect x="36" y="21" width="8" height="6" rx="2" fill="#ffe066"/><circle cx="40" cy="13" r="2.2" fill="#b5835a"/><path d="M36 62 L36 53 Q40 49 44 53 L44 62 Z" fill="#b5835a"/><circle cx="24" cy="59" r="4.5" fill="#fffaf2"/><circle cx="24" cy="59" r="1.6" fill="#ffd166"/><circle cx="55" cy="59" r="4.5" fill="#fffaf2"/><circle cx="55" cy="59" r="1.6" fill="#ffd166"/>`;
      break;
    case 'surfboard_rack':
      art = `<ellipse cx="40" cy="65" rx="20" ry="4.5" fill="#d9c3a5" opacity="0.55"/><rect x="18" y="45" width="44" height="3.5" rx="1.5" fill="#c8a273"/><g transform="rotate(-10 31 38)"><ellipse cx="31" cy="38" rx="9" ry="24" fill="#c99364" stroke="#8d5b34" stroke-width="1.5"/><line x1="31" y1="15" x2="31" y2="61" stroke="#fff8ee" stroke-width="3.2"/></g><g transform="rotate(10 49 40)"><ellipse cx="49" cy="40" rx="8.5" ry="22" fill="#b07d52" stroke="#8d5b34" stroke-width="1.5"/><line x1="49" y1="19" x2="49" y2="61" stroke="#fff8ee" stroke-width="3"/></g><circle cx="27" cy="24" r="4.8" fill="#ffffff"/><circle cx="27" cy="24" r="1.8" fill="#ffd166"/><circle cx="52" cy="28" r="4.2" fill="#ffffff"/><circle cx="52" cy="28" r="1.6" fill="#ffd166"/>`;
      break;
    case 'picnic_set':
      art = `<polygon points="10,55 32,39 70,48 48,66" fill="#fffaf2" stroke="#dfc298" stroke-width="1.8"/><ellipse cx="22" cy="54" rx="7" ry="4" fill="#dfc298" stroke="#b5835a" stroke-width="1.2"/><ellipse cx="58" cy="52" rx="7" ry="4" fill="#dfc298" stroke="#b5835a" stroke-width="1.2"/><rect x="28" y="38" width="24" height="8" rx="2" fill="#a97449"/><line x1="31" y1="46" x2="31" y2="54" stroke="#8d5b34" stroke-width="3" stroke-linecap="round"/><line x1="49" y1="46" x2="49" y2="54" stroke="#8d5b34" stroke-width="3" stroke-linecap="round"/><ellipse cx="40" cy="35" rx="9" ry="3.2" fill="#c8a273"/><circle cx="37" cy="32" r="3" fill="#ffb703"/><circle cx="43" cy="32" r="2.8" fill="#ff5d8f"/><circle cx="40" cy="28" r="2.6" fill="#6f4e37"/>`;
      break;
    case 'flamingo_tube':
      art = `<ellipse cx="37" cy="49" rx="20" ry="11" fill="#ffffff" stroke="#e5e7eb" stroke-width="1.8"/><ellipse cx="37" cy="49" rx="8" ry="4.2" fill="#eaf8fa"/><path d="M23 45 Q17 23 28 19" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round" fill="none"/><circle cx="29" cy="19" r="5.5" fill="#ffffff" stroke="#e5e7eb" stroke-width="1"/><polygon points="27,13 30,9 32,13" fill="#e9c46a"/><polygon points="34,18 40,20 34,22" fill="#e9c46a"/><circle cx="28" cy="18" r="1.2" fill="#374151"/><circle cx="58" cy="54" r="9" fill="#fdf2f8" stroke="#fbcfe8" stroke-width="1.5"/><path d="M58 45 A9 9 0 0 1 67 54 L58 54 Z" fill="#ffffff" opacity="0.85"/><path d="M49 54 A9 9 0 0 1 58 45 L58 54 Z" fill="#fce7f3"/>`;
      break;
    case 'campfire_lounge':
    case 'campfire_main':
      art = `<ellipse cx="40" cy="60" rx="22" ry="6.5" fill="#d9c3a5" opacity="0.65"/><rect x="12" y="42" width="16" height="7" rx="3.5" transform="rotate(-18 20 45)" fill="#cfa97e"/><rect x="52" y="42" width="16" height="7" rx="3.5" transform="rotate(18 60 45)" fill="#cfa97e"/><path d="M40 16 Q52 30 46 46 Q40 52 34 46 Q28 30 40 16 Z" fill="#ff9f1c"/><path d="M40 24 Q47 34 43 45 Q40 49 37 45 Q33 34 40 24 Z" fill="#fff3b0"/><circle cx="29" cy="52" r="4.5" fill="#b8aa98"/><circle cx="36" cy="54" r="4.8" fill="#cfc2b0"/><circle cx="44" cy="54" r="4.8" fill="#b8aa98"/><circle cx="51" cy="52" r="4.5" fill="#cfc2b0"/>`;
      break;
    case 'sparkler_bucket':
      art = `<ellipse cx="40" cy="65" rx="18" ry="4.5" fill="#d9c3a5" opacity="0.58"/><path d="M27 38 L29 63 L51 63 L53 38 Z" fill="#d69e66" stroke="#9c6638" stroke-width="2"/><ellipse cx="40" cy="38" rx="13" ry="4" fill="#fff1d0" stroke="#9c6638" stroke-width="1.5"/><line x1="28" y1="47" x2="52" y2="47" stroke="#ffd166" stroke-width="2.6"/><line x1="29" y1="56" x2="51" y2="56" stroke="#ffd166" stroke-width="2.6"/><line x1="34" y1="38" x2="31" y2="20" stroke="#9aa5b1" stroke-width="2"/><line x1="40" y1="38" x2="40" y2="16" stroke="#9aa5b1" stroke-width="2"/><line x1="46" y1="38" x2="49" y2="21" stroke="#9aa5b1" stroke-width="2"/><circle cx="40" cy="15" r="5" fill="#ffd166" opacity="0.9"/><circle cx="40" cy="15" r="2.2" fill="#fff"/><circle cx="49" cy="20" r="3.6" fill="#ffd166" opacity="0.85"/><circle cx="49" cy="20" r="1.5" fill="#fff"/>`;
      break;
    case 'parasol_sunbed':
      art = `<rect x="34" y="42" width="32" height="22" rx="4" transform="rotate(-10 50 53)" fill="#8ad4c8" stroke="#fffaf2" stroke-width="1.8"/><rect x="28" y="24" width="3.5" height="36" rx="1.8" fill="#d7b388"/><path d="M8 30 Q30 10 52 30 Z" fill="#e89384"/><path d="M18 30 Q30 12 30 18 L30 30 Z" fill="#fffaf2"/>`;
      break;
    case 'rock_cluster':
      art = `<ellipse cx="40" cy="58" rx="24" ry="7" fill="#d9c3a5" opacity="0.55"/><ellipse cx="36" cy="48" rx="18" ry="11" fill="#c9b59c"/><ellipse cx="52" cy="52" rx="12" ry="8" fill="#d9c8b2"/><ellipse cx="24" cy="53" rx="9" ry="6" fill="#e6d8c5"/>`;
      break;
    case 'dune_flora':
      art = `<ellipse cx="40" cy="60" rx="18" ry="5" fill="#d9c3a5" opacity="0.5"/><path d="M38 58 Q30 38 22 28 M40 58 Q40 34 40 22 M42 58 Q50 38 58 28" stroke="#7ab37c" stroke-width="3.5" stroke-linecap="round" fill="none"/><circle cx="30" cy="44" r="6" fill="#ffadc2"/><circle cx="30" cy="44" r="2.5" fill="#ffd166"/><circle cx="50" cy="46" r="5.5" fill="#ffc6ff"/><circle cx="50" cy="46" r="2.2" fill="#ffd166"/>`;
      break;
    default:
      art = `<circle cx="40" cy="40" r="16" fill="#80e5de"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">${bg}${art}</svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  _sanctuaryDecorThumbCache.set(decorId, url);
  return url;
};

class IslandOceanWorld {
  constructor(scene) {
    this.scene = scene;
    this.WATER_LEVEL = 0.0;
    this.PUBLIC_MAX_RADIUS = 94.0;
    this.REALM_MAX_RADIUS = 23.5;
    this.SANCTUARY_MAX_RADIUS = 23.5;
    this.MAX_RADIUS = 94.0;
    this.activeSpace = 'public'; // 'public' | 'coral_garden' | 'blue_cave' | 'kelp_forest' | 'sea_of_light' | 'my_sanctuary'

    this._matCache = new Map();
    this._initSharedGeos();

    // 공개 바다 전용 루트 그룹 & 물 밖에서는 100% 숨겨지는 수중 해초·미역 전용 그룹
    this.publicSpaceGroup = new window.THREE.Group();
    this.scene.add(this.publicSpaceGroup);
    this.publicUnderwaterFloraGroup = new window.THREE.Group();
    this.publicSpaceGroup.add(this.publicUnderwaterFloraGroup);
    this.publicUnderwaterCoralGroup = new window.THREE.Group();
    this.publicSpaceGroup.add(this.publicUnderwaterCoralGroup);

    // 4대 비밀 명소 + 내 산호 아지트 각각 분리된 독립 3D 가상 공간 그룹
    this.realmGroups = {};
    this.realmFloorMeshes = {};
    this.realmKelpRibbons = [];

    this.seaweeds = [];
    this.kelpRibbons = [];
    this.shoreWaves = [];
    this.interactiveProps = [];
    this.godRays = [];
    this.hotSpring = null;
    this.sanctuary = null;
    this.sanctuaryCustomGroup = null;
    this.placedSanctuaryDecors = [];
    this.mainBeachCustomGroup = null;
    this.publicBeachCustomGroup = null;
    this.placedMainBeachDecors = [];
    this.placedPublicBeachDecors = this.placedMainBeachDecors;
    this.mainBeachPlacementRing = null;
    this.mainBeachPlacementRingMat = null;
    this.secretSpots = [];
    this.coralRestAnchors = [];
    this.kelpGatherAnchors = [];
    this.seabedHideouts = [];
    this.underwaterObstacles = [];
    this._uwObsGrid = new Map();
    this.sandPuffRings = [];
    this.beachSwayFloras = [];
    this.seaOfLightState = null;
    this.treasureNodes = [];
    this.activeMiracle = null; // null | 'bluetears' | 'whalebreach' | 'jellyparade'
    this.miracleTime = 0;
    this.iceberg = null;
    this.dalsuMerchant = null;
    this.droppedShells = [];
    this.droppedShellGroup = new window.THREE.Group();
    this.publicSpaceGroup.add(this.droppedShellGroup);
    this.beachTowel = null;
    this.time = 0;
    this.currentMoodId = 'day';

    this._buildEnvironmentDome();
    this._buildTerrain();
    this._buildWaterSurface();
    this._buildBeachShellAndTowelSystem();
    this._buildHotSpringShelter();
    this._buildIslandProps();
    try { this._buildDalsuMerchant(); } catch (e) { console.warn('Dalsu merchant build warning:', e); }
    this._buildIcebergRest(-42.0, -38.0);
    try { this._buildCoralSanctuary(); } catch (e) { console.warn('Sanctuary build warning:', e); }
    this.secretSpots = [];
    try { this._buildTreasureNodes(); } catch (e) { console.warn('Treasure build warning:', e); }
    try { this._buildMiraclePhenomena(); } catch (e) { console.warn('Miracle build warning:', e); }
    this._buildUnderwaterProps();
    this._buildGodRaysAndParticles();
    this._buildCrossingAndNatureFX();
  }

  _initSharedGeos() {
    const THREE = window.THREE;

    // 단색 플라스틱 느낌을 없애면서 산호 색감을 칙칙하게 죽이지 않는 맑은 진주·석회 미세 음영 공용 텍스처
    this._coralVelvetTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, '#ffffff');
      vg.addColorStop(0.40, '#fbf9f5');
      vg.addColorStop(0.78, '#f0ebe2');
      vg.addColorStop(1.00, '#dfd8cc');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      const rg = ctx.createRadialGradient(w * 0.5, h * 0.28, 6, w * 0.5, h * 0.5, w * 0.62);
      rg.addColorStop(0.0, 'rgba(255, 255, 255, 0.34)');
      rg.addColorStop(1.0, 'rgba(210, 204, 194, 0.0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    });

    // 빛이 은은히 투과되는 실제 감태·미역(Ecklonia/Undaria) 잎맥·물결 테두리 고해상도 텍스처
    this._kelpFrondTex = window.Game.createBakedTexture(256, 512, (ctx, w, h) => {
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, '#f0fff4');
      vg.addColorStop(0.24, '#c7f5dc');
      vg.addColorStop(0.58, '#8ad9b8');
      vg.addColorStop(0.84, '#5fb396');
      vg.addColorStop(1.00, '#3e8973');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      // 좌우 반투명 물결 주름 음영과 중앙 잎줄기(중륵 Midrib) 광택
      const hg = ctx.createLinearGradient(0, 0, w, 0);
      hg.addColorStop(0.00, 'rgba(255,255,245,0.34)');
      hg.addColorStop(0.18, 'rgba(130,205,175,0.12)');
      hg.addColorStop(0.45, 'rgba(70,145,120,0.14)');
      hg.addColorStop(0.50, 'rgba(255,255,235,0.52)');
      hg.addColorStop(0.55, 'rgba(70,145,120,0.14)');
      hg.addColorStop(0.82, 'rgba(130,205,175,0.12)');
      hg.addColorStop(1.00, 'rgba(255,255,245,0.34)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);

      // 감태·해초 특유의 비스듬한 깃털 곁잎맥(측맥)과 은은한 광합성 기포 윤기
      ctx.strokeStyle = 'rgba(245, 255, 240, 0.24)';
      ctx.lineWidth = 1.5;
      for (let y = 18; y < h - 18; y += 22) {
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(w * 0.5, y);
          ctx.quadraticCurveTo(w * (0.5 + dir * 0.22), y - 8, w * (0.5 + dir * 0.46), y - 18);
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255, 252, 220, 0.16)';
      for (let i = 0; i < 32; i++) {
        const bx = ((i * 53 + 19) % (w - 40)) + 20;
        const by = ((i * 79 + 31) % (h - 40)) + 20;
        ctx.beginPath();
        ctx.ellipse(bx, by, 6 + (i % 4) * 3, 12 + (i % 3) * 5, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 실제 경산호·연산호 표면의 별꽃 산호충 폴립(Corallite Polyp) 기공과 맑은 입체 음영 텍스처 (회갈색 칙칙함 제로!)
    this._coralPolypTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, '#fffefb');
      vg.addColorStop(0.35, '#faf6f0');
      vg.addColorStop(0.75, '#f0e9df');
      vg.addColorStop(1.00, '#dfd6ca');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      // 미세 세로 골결(Skeletal Coenosteum Ridges)
      for (let x = 3; x < w; x += 6) {
        ctx.strokeStyle = (x % 12 === 3) ? 'rgba(255, 255, 255, 0.32)' : 'rgba(110, 86, 80, 0.10)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + Math.sin(x * 0.2) * 3, h);
        ctx.stroke();
      }

      // 별꽃 산호충 폴립 기공 & 맑은 환형 테두리(Calice Rim)
      for (let i = 0; i < 128; i++) {
        const px = ((i * 47 + 13) % (w - 16)) + 8;
        const py = ((i * 71 + 29) % (h - 16)) + 8;
        const pr = 3.0 + (i % 4) * 0.95;
        ctx.fillStyle = 'rgba(255, 253, 250, 0.38)';
        ctx.beginPath();
        ctx.arc(px, py, pr + 1.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(98, 72, 68, 0.18)';
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.46, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 254, 250, 0.42)';
        ctx.lineWidth = 0.9;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + (i % 2) * 0.2;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(a) * (pr * 0.28), py + Math.sin(a) * (pr * 0.28));
          ctx.lineTo(px + Math.cos(a) * (pr * 1.08), py + Math.sin(a) * (pr * 1.08));
          ctx.stroke();
        }
      }
    });

    // 테이블·스크롤 접시산호(Acropora hyacinthus / Montipora) 전용: 산호 본연의 맑은 색감을 살려주는 방사형 골주름 텍스처
    this._coralPlateTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.50);
      rg.addColorStop(0.00, '#dad1c7');
      rg.addColorStop(0.32, '#efe9e1');
      rg.addColorStop(0.74, '#faf7f2');
      rg.addColorStop(0.94, '#fffefb');
      rg.addColorStop(1.00, '#ffffff');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // 동심원 나이테 생장선
      for (let r = 14; r < w * 0.49; r += 10) {
        ctx.strokeStyle = (r % 20 === 14) ? 'rgba(105, 80, 74, 0.12)' : 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = (r % 20 === 14) ? 1.4 : 1.0;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 정교한 방사형 격벽 주름(Septocostae Radial Ridges)
      for (let k = 0; k < 108; k++) {
        const a = (k / 108) * Math.PI * 2;
        ctx.strokeStyle = (k % 2 === 0) ? 'rgba(255, 255, 255, 0.36)' : 'rgba(105, 80, 74, 0.11)';
        ctx.lineWidth = (k % 3 === 0) ? 1.35 : 0.85;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
        ctx.quadraticCurveTo(
          cx + Math.cos(a + 0.03) * (w * 0.26),
          cy + Math.sin(a + 0.03) * (h * 0.26),
          cx + Math.cos(a) * (w * 0.49),
          cy + Math.sin(a) * (h * 0.49)
        );
        ctx.stroke();
      }

      const rimGlow = ctx.createRadialGradient(cx, cy, w * 0.41, cx, cy, w * 0.50);
      rimGlow.addColorStop(0.0, 'rgba(255, 253, 248, 0.0)');
      rimGlow.addColorStop(1.0, 'rgba(255, 253, 248, 0.30)');
      ctx.fillStyle = rimGlow;
      ctx.fillRect(0, 0, w, h);
    });

    // 뇌산호·별산호(Diploria / Symphyllia) 전용 미로형 능선·맑은 골짜기 텍스처
    this._coralBrainTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f5f0e8';
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 18; row++) {
        const baseY = (row + 0.5) * (h / 18);
        ctx.strokeStyle = 'rgba(92, 72, 68, 0.22)';
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const wy = baseY + Math.sin(x * 0.075 + row * 1.1) * 5.8 + Math.cos(x * 0.035 - row * 0.7) * 3.4;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 254, 250, 0.56)';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const wy = baseY - 2.5 + Math.sin(x * 0.075 + row * 1.1) * 5.8 + Math.cos(x * 0.035 - row * 0.7) * 3.4;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    });

    // 해저 모래·석회질과 자연스럽게 어우러지는 밝고 깨끗한 수중 산호암·석회암(Reef Limestone) 텍스처
    this._liveRockTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.0, '#edf4f6');
      bg.addColorStop(0.55, '#d6e3e8');
      bg.addColorStop(1.0, '#bccdd6');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const patches = ['#cbe0dc', '#c3d5de', '#dcd8cf', '#b5cdd6', '#cce0da'];
      for (let i = 0; i < 54; i++) {
        ctx.fillStyle = patches[i % patches.length];
        ctx.globalAlpha = 0.34;
        const rx = (i * 61 + 17) % w;
        const ry = (i * 83 + 23) % h;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 15 + (i % 5) * 6, 10 + (i % 4) * 5, i * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#859ca8';
      for (let p = 0; p < 76; p++) {
        const px = (p * 37 + 11) % w;
        const py = (p * 59 + 7) % h;
        ctx.beginPath();
        ctx.arc(px, py, 1.2 + (p % 3) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1.0;
    });

    // 바닷속 세월의 석회·해조 파티나가 내려앉아 돌 틈새와 자연스럽게 어우러지는 차분한 해저 옛 단지 텍스처
    this._terracottaPotTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.00, '#bfb3a8');
      bg.addColorStop(0.38, '#a6988c');
      bg.addColorStop(0.75, '#8c7e73');
      bg.addColorStop(1.00, '#706359');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 도공의 은은한 물레 가로 결과 바닷속 석회·이끼 흔적
      for (let y = 4; y < h; y += 6) {
        ctx.strokeStyle = (y % 12 === 0) ? 'rgba(226, 224, 216, 0.18)' : 'rgba(58, 50, 44, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + ((y % 18 === 0) ? 1.4 : -1.0));
        ctx.stroke();
      }
      for (let i = 0; i < 46; i++) {
        ctx.fillStyle = (i % 2 === 0) ? 'rgba(182, 202, 198, 0.24)' : 'rgba(84, 96, 92, 0.18)';
        const sx = (i * 53 + 9) % w;
        const sy = (i * 71 + 15) % h;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 7 + (i % 4) * 4, 5 + (i % 3) * 3, i * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 각진 다면체 대신 매끄럽고 둥글게 다듬어진 자연 암초 조약돌 지오메트리
    const smoothRock = new THREE.SphereGeometry(0.58, 13, 10);
    const rPos = smoothRock.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rz = rPos.getZ(i);
      const warp = 1.0 + Math.sin(rx * 3.8 + ry * 2.6) * 0.08 + Math.cos(rz * 4.1 - rx * 2.4) * 0.07;
      rPos.setXYZ(i, rx * warp, ry * (0.86 + Math.sin(rz * 3.0) * 0.06), rz * warp);
    }
    smoothRock.computeVertexNormals();

    // 세로 주름 골(Fluted Ribs)과 나팔꽃처럼 활짝 벌어진 화관 테두리가 살아있는 3D 태양·튜브산호 지오메트리
    const smoothTubeGeo = new THREE.CylinderGeometry(0.118, 0.068, 0.62, 16, 7, true);
    {
      const tp = smoothTubeGeo.attributes.position;
      for (let i = 0; i < tp.count; i++) {
        const vx = tp.getX(i);
        const vy = tp.getY(i);
        const vz = tp.getZ(i);
        const t = Math.max(0, Math.min(1, (vy + 0.31) / 0.62));
        const ang = Math.atan2(vz, vx);
        const flute = 1.0 + (0.08 + t * 0.11) * Math.sin(ang * 8.0 + t * 1.1);
        const flare = 0.84 + Math.pow(t, 1.85) * 0.48;
        const curveX = Math.pow(t, 1.6) * 0.035;
        tp.setXYZ(i, vx * flute * flare + curveX, vy, vz * flute * flare);
      }
      smoothTubeGeo.computeVertexNormals();
    }

    // 둥글고 도톰한 버섯·접시형 테이블 산호 지오메트리
    const tablePts = [
      new THREE.Vector2(0.01, -0.09),
      new THREE.Vector2(0.24, -0.07),
      new THREE.Vector2(0.56, -0.02),
      new THREE.Vector2(0.78, 0.04),
      new THREE.Vector2(0.74, 0.09),
      new THREE.Vector2(0.36, 0.08),
      new THREE.Vector2(0.01, 0.06)
    ];
    const smoothTableGeo = new THREE.LatheGeometry(tablePts, 24);

    // 자연 침식·산호초 결이 살아 있는 비대칭 라이브락(산호 기반암) 지오메트리
    const naturalReefRock = new THREE.SphereGeometry(0.56, 12, 9);
    const nrPos = naturalReefRock.attributes.position;
    for (let i = 0; i < nrPos.count; i++) {
      const rx = nrPos.getX(i);
      const ry = nrPos.getY(i);
      const rz = nrPos.getZ(i);
      const crag = 1.0
        + Math.sin(rx * 5.4 + rz * 4.2) * 0.18
        + Math.cos(ry * 6.1 - rx * 4.5) * 0.14
        + Math.sin(rz * 7.2 + ry * 3.6) * 0.09;
      const flatBase = ry < -0.14 ? 0.52 : (0.68 + Math.sin(rx * 3.4 + rz * 2.9) * 0.11);
      nrPos.setXYZ(i, rx * crag * 1.14, ry * flatBase, rz * crag * 1.08);
    }
    naturalReefRock.computeVertexNormals();

    // 가장자리가 꽃잎 프릴(Scalloped Ruffle)처럼 깊고 우아하게 주름진 판상 테이블·빛산호(Montipora) 엽체 지오메트리
    const wavyPlateCoral = new THREE.LatheGeometry(tablePts, 64);
    const wpPos = wavyPlateCoral.attributes.position;
    for (let i = 0; i < wpPos.count; i++) {
      const px = wpPos.getX(i);
      const py = wpPos.getY(i);
      const pz = wpPos.getZ(i);
      const r = Math.hypot(px, pz);
      const rNorm = Math.min(1.0, r / 0.78);
      const ang = Math.atan2(pz, px);
      const lobe = 1.0
        + Math.sin(ang * 5.0) * 0.18 * rNorm
        + Math.cos(ang * 10.0 + 0.7) * 0.082 * rNorm;
      const cupLift = rNorm * rNorm * 0.075;
      const rimWaveY = Math.pow(Math.max(0, rNorm), 1.35) * (Math.sin(ang * 7.0) * 0.072 + Math.cos(ang * 4.0) * 0.044);
      wpPos.setXYZ(i, px * lobe, py + cupLift + rimWaveY, pz * lobe);
    }
    wavyPlateCoral.computeVertexNormals();

    // 장미꽃잎·소라껍데기처럼 나선형으로 우아하게 말려 올라가는 스크롤 엽상 산호(Turbinaria / Foliosa) 지오메트리
    const roseScrollFolia = new THREE.SphereGeometry(0.5, 44, 18);
    {
      const rp = roseScrollFolia.attributes.position;
      for (let i = 0; i < rp.count; i++) {
        const vx = rp.getX(i);
        const vy = rp.getY(i);
        const vz = rp.getZ(i);
        const r = Math.hypot(vx, vz) * 2.0;
        const ang = Math.atan2(vz, vx);
        const petal = 1.0 + 0.15 * Math.sin(ang * 6.0 + r * 1.8) + 0.06 * Math.cos(ang * 12.0);
        const curlY = Math.pow(Math.max(0, r), 1.45) * 0.24 + Math.sin(ang * 3.0) * r * 0.06;
        rp.setXYZ(i, vx * 1.08 * petal, vy * 0.065 + curlY, vz * 0.96 * petal);
      }
      roseScrollFolia.computeVertexNormals();
    }

    // 튜브산호·연산호·꽃밭 위에 화사하게 피어나는 8갈래 별꽃 산호충 촉수 왕관(Starburst Polyp Crown) 지오메트리
    const polypStarCrown = new THREE.SphereGeometry(0.24, 24, 10);
    {
      const pp = polypStarCrown.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const vx = pp.getX(i);
        const vy = pp.getY(i);
        const vz = pp.getZ(i);
        const rNorm = Math.min(1.0, Math.hypot(vx, vz) / 0.24);
        const ang = Math.atan2(vz, vx);
        const tentacle = 0.56 + 0.68 * Math.pow(Math.max(0, 0.5 + 0.5 * Math.cos(ang * 8.0)), 1.35) * rNorm;
        const archY = Math.sin(rNorm * Math.PI * 0.85) * 0.065 - Math.pow(Math.max(0, rNorm), 2.2) * 0.035;
        pp.setXYZ(i, vx * tentacle, vy * 0.16 + archY, vz * tentacle);
      }
      polypStarCrown.computeVertexNormals();
    }

    // 실제 한국 연안 미역(Undaria)·감태(Ecklonia)처럼 28단 세로 분할을 따라 유연하게 휘어지고 양옆 날개 엽체가 물결치는 3D 해조류 잎 지오메트리!
    const wakameFrond = new THREE.SphereGeometry(0.5, 10, 20);
    const wfPos = wakameFrond.attributes.position;
    for (let i = 0; i < wfPos.count; i++) {
      const sx = wfPos.getX(i);
      const sy = wfPos.getY(i);
      const sz = wfPos.getZ(i);
      const u = Math.max(0.0, Math.min(1.0, sy + 0.5)); // 0(줄기 뿌리) ~ 1(잎 끝)
      const edgeFrac = Math.min(1.0, Math.abs(sx) / 0.5);
      const sideSign = sx >= 0 ? 1 : -1;

      // 아랫부분(u < 0.13)은 가느다란 미역·감태 줄기(Stipe), 그 위로는 깃털 모양 갈래(Pinnate lobes)로 넓게 퍼지는 엽체
      let halfSpan = 0.032;
      if (u >= 0.10) {
        const bladeU = (u - 0.10) / 0.90;
        const env = Math.sin(Math.pow(bladeU, 0.76) * Math.PI);
        const pinnate = 0.64 + 0.38 * Math.sin(bladeU * Math.PI * 6.5 + (sideSign > 0 ? 0.15 : 1.05));
        halfSpan = 0.028 + 0.31 * env * pinnate;
      }
      const outX = (sx / 0.5) * halfSpan + Math.sin(u * Math.PI * 1.6) * 0.045;
      const outY = (u - 0.5) * 1.24;

      // 얇고 부드러운 3D 입체 잎 두께 + 해류를 따라 우아하게 휘는 S자 곡선 + 가장자리 물결 주름(Ruffle)
      const midribBump = (1.0 - edgeFrac) * 0.014;
      const thinZ = sz * 0.052 * (1.0 - u * 0.38) + (sz >= 0 ? midribBump : -midribBump);
      const archZ = Math.sin(u * Math.PI * 1.85) * 0.11 + u * u * 0.18;
      const marginRuffle = Math.pow(edgeFrac, 1.3) * Math.sin(u * Math.PI * 8.5 + (sideSign > 0 ? 0.3 : 2.2)) * 0.095;
      wfPos.setXYZ(i, outX, outY, thinZ + archZ + marginRuffle);
    }
    wakameFrond.computeVertexNormals();

    // 모래 해저 초원(잘피밭 Zostera marina)을 이루는 20단 다관절 곡선 3D 물풀 잎사귀 지오메트리
    const seagrassBlade = new THREE.SphereGeometry(0.5, 6, 12);
    const sgPos = seagrassBlade.attributes.position;
    for (let i = 0; i < sgPos.count; i++) {
      const sx = sgPos.getX(i);
      const sy = sgPos.getY(i);
      const sz = sgPos.getZ(i);
      const u = Math.max(0.0, Math.min(1.0, sy + 0.5));
      const taper = 1.0 - Math.pow(u, 1.55) * 0.78;
      const archZ = Math.pow(u, 1.75) * 0.28 + Math.sin(u * Math.PI * 1.4) * 0.04;
      const swayX = Math.pow(u, 2.0) * 0.06;
      sgPos.setXYZ(
        i,
        (sx / 0.5) * 0.048 * taper + swayX,
        u * 0.98,
        sz * 0.022 * taper + archZ
      );
    }
    seagrassBlade.computeVertexNormals();

    // 사슴뿔산호(Acropora)의 구슬 캡 없이 매끈하게 돔형 생장점으로 수렴하며 우아하게 휘는 10각 곡선 가지 지오메트리
    const staghornBranch = new THREE.CylinderGeometry(0.018, 0.068, 0.62, 10, 9);
    const sbPos = staghornBranch.attributes.position;
    for (let i = 0; i < sbPos.count; i++) {
      const bx = sbPos.getX(i);
      const by = sbPos.getY(i);
      const bz = sbPos.getZ(i);
      const u = Math.max(0, Math.min(1, (by + 0.31) / 0.62));
      const ang = Math.atan2(bz, bx);
      const coralliteBump = 1.0 + 0.12 * Math.sin(u * Math.PI * 7.0 + ang * 3.0) * (1.0 - u * 0.55);
      const tipRound = u > 0.88 ? Math.cos(((u - 0.88) / 0.12) * Math.PI * 0.42) : 1.0;
      const bendX = Math.pow(u, 1.65) * 0.145;
      const bendZ = Math.sin(u * Math.PI * 1.2) * 0.028;
      sbPos.setXYZ(
        i,
        bx * coralliteBump * tipRound + bendX,
        u * 0.62,
        bz * coralliteBump * tipRound + bendZ
      );
    }
    staghornBranch.computeVertexNormals();

    // 해송·고르고니안 부채산호(Gorgonian Sea Fan) 전용 유려한 S자 곡선 테이퍼드 부채살 지오메트리
    const gorgonianRib = new THREE.CylinderGeometry(0.008, 0.028, 0.78, 7, 8);
    {
      const gp = gorgonianRib.attributes.position;
      for (let i = 0; i < gp.count; i++) {
        const gx = gp.getX(i);
        const gy = gp.getY(i);
        const gz = gp.getZ(i);
        const u = Math.max(0, Math.min(1, (gy + 0.39) / 0.78));
        const waveX = Math.sin(u * Math.PI * 1.35) * 0.065 + Math.pow(u, 1.8) * 0.08;
        const waveZ = Math.sin(u * Math.PI * 2.0) * 0.018;
        gp.setXYZ(i, gx + waveX, u * 0.78, gz * 0.78 + waveZ);
      }
      gorgonianRib.computeVertexNormals();
    }

    // 2D 종이 느낌이 전혀 없는 22단 곡면 3D 감태·해초 잎 지오메트리
    const kelpBlade = new THREE.SphereGeometry(0.5, 8, 16);
    const kbPos = kelpBlade.attributes.position;
    for (let i = 0; i < kbPos.count; i++) {
      const kx = kbPos.getX(i);
      const ky = kbPos.getY(i);
      const kz = kbPos.getZ(i);
      const u = Math.max(0.0, Math.min(1.0, ky + 0.5));
      const leafHalfW = 0.22 * Math.sin(Math.max(0.06, Math.min(0.97, u)) * Math.PI);
      const edgeF = Math.min(1.0, Math.abs(kx) / 0.5);
      const ruffleZ = Math.sin(u * Math.PI * 5.5) * 0.07 + Math.pow(edgeF, 1.2) * Math.sin(u * Math.PI * 9.0) * 0.065;
      kbPos.setXYZ(i, (kx / 0.5) * leafHalfW, (u - 0.5) * 1.06, kz * 0.045 + ruffleZ);
    }
    kelpBlade.computeVertexNormals();

    // 뇌산호(Diploria) 미로형 주름 골 지오메트리 & 연산호(Alcyonacea) 유기적 손가락 엽상체 지오메트리
    const brainMeanderDome = new THREE.SphereGeometry(0.42, 26, 18);
    const bmPos = brainMeanderDome.attributes.position;
    for (let i = 0; i < bmPos.count; i++) {
      const vx = bmPos.getX(i);
      const vy = bmPos.getY(i);
      const vz = bmPos.getZ(i);
      const ny = vy < -0.06 ? -0.06 + (vy + 0.06) * 0.22 : vy;
      const meander = Math.sin(vx * 16.5 + Math.sin(vz * 11.5) * 2.0) * Math.cos(vz * 15.5 - Math.cos(vx * 11.0) * 1.8);
      const disp = 1.0 + Math.max(0, ny + 0.06) * 0.165 * meander;
      const asym = 1.0 + 0.10 * Math.sin(Math.atan2(vz, vx) * 3.0 + 0.6);
      bmPos.setXYZ(i, vx * disp * asym, ny * disp, vz * disp * asym);
    }
    brainMeanderDome.computeVertexNormals();

    const alcyonaceanLobe = new THREE.SphereGeometry(0.5, 14, 14);
    const alPos = alcyonaceanLobe.attributes.position;
    for (let i = 0; i < alPos.count; i++) {
      const vx = alPos.getX(i);
      const vy = alPos.getY(i);
      const vz = alPos.getZ(i);
      const u = Math.max(0, Math.min(1, vy + 0.5));
      const ang = Math.atan2(vz, vx);
      const floret = 1.0 + (u > 0.45 ? 0.15 * Math.sin(ang * 5.0 + u * 4.0) * ((u - 0.45) / 0.55) : 0);
      const swell = (0.48 + 0.62 * Math.sin(Math.pow(u, 0.78) * Math.PI * 0.90)) * floret;
      const archX = Math.pow(u, 1.45) * 0.095;
      alPos.setXYZ(i, vx * 0.34 * swell + archX, u * 0.54, vz * 0.32 * swell);
    }
    alcyonaceanLobe.computeVertexNormals();

    this._geos = {
      coralStem: new THREE.CapsuleGeometry(0.14, 0.46, 5, 10),
      coralBranch: new THREE.CapsuleGeometry(0.095, 0.44, 5, 10),
      coralTipBulb: new THREE.SphereGeometry(0.115, 9, 7),
      coralTube: smoothTubeGeo,
      rockDodec: smoothRock,
      naturalReefRock,
      coralDome: new THREE.SphereGeometry(0.36, 14, 10),
      brainMeanderDome,
      alcyonaceanLobe,
      tableDisc: smoothTableGeo,
      wavyPlateCoral,
      roseScrollFolia,
      polypStarCrown,
      gorgonianRib,
      fanBlade: new THREE.SphereGeometry(0.54, 12, 10),
      seaweedBlade: kelpBlade,
      wakameFrond,
      seagrassBlade,
      staghornBranch,
      kelpBladder: new THREE.SphereGeometry(0.075, 8, 6),
      abyssCrystal: new THREE.OctahedronGeometry(0.45, 1),
      cushionCyl: new THREE.CylinderGeometry(0.56, 0.62, 0.26, 20),
      pearlRim: new THREE.TorusGeometry(0.56, 0.068, 8, 20),
      pebbleSphere: new THREE.SphereGeometry(0.42, 11, 8)
    };
  }

  // 북쪽 바다(-42, -38) 해저 바닥(-13.4m)과 이어지지 않고 수면에 자연스럽게 떠 있는 '작은 펭귄 빙하섬'
  _getIcebergMaxR(ang) {
    return 4.55
      + 0.28 * Math.sin(ang * 3.0 + 0.50)
      + 0.16 * Math.cos(ang * 5.0 - 0.72)
      + 0.09 * Math.sin(ang * 7.0 + 1.15);
  }

  _getIcebergLocalDeckY(dx, dz) {
    const r = Math.hypot(dx, dz);
    const ang = Math.atan2(dz, dx);
    const maxR = this._getIcebergMaxR(ang);
    if (r > maxR) return null;

    const u = r / maxR; // 0(설원 상판 중심) ~ 1(빙하섬 가장자리)
    const baseDeck = u <= 0.72
      ? (0.98 - u * u * 0.22)
      : (0.866 - Math.pow((u - 0.72) / 0.28, 1.45) * 0.34);

    // 남동쪽(모래섬 방향 ang ≈ 0.68 rad) 완만한 승하선 설원 경사로: 수면(+0.16m)까지 부드럽게 이어져 물에서 바로 오르내릴 수 있음
    let dAng = ang - 0.68;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    const rampWeight = Math.exp(-(dAng * dAng) / 0.52) * Math.pow(Math.max(0, (u - 0.28) / 0.72), 1.35);
    const rampDrop = rampWeight * 0.36;

    const nwSnowDrift = Math.exp(-((dx + 1.55) * (dx + 1.55) + (dz + 1.35) * (dz + 1.35)) / 2.6) * 0.16;
    const snowRipple = Math.sin(dx * 1.1 + dz * 0.85) * 0.016;
    return baseDeck - rampDrop + nwSnowDrift + snowRipple;
  }

  getIcebergSurfaceY(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const ix = this.iceberg ? this.iceberg.x : -42.0;
    const iz = this.iceberg ? this.iceberg.z : -38.0;
    const dx = x - ix;
    const dz = z - iz;
    if (Math.hypot(dx, dz) > 5.25) return null;

    const localY = this._getIcebergLocalDeckY(dx, dz);
    if (localY === null) return null;
    const bob = (this.iceberg && typeof this.iceberg.bobOffset === 'number') ? this.iceberg.bobOffset : 0;
    return localY + bob;
  }

  isOnIceberg(x, z) {
    if (this.activeSpace && this.activeSpace !== 'public') return false;
    return this.getIcebergSurfaceY(x, z) !== null;
  }

  // 공개 맵(확장된 백사장 해변 + 순수 해저 지형)과 분리된 5개 독립 공간 지형 높이 계산
  // (공중에 뜬 작은 펭귄 빙하섬은 해저 바닥과 절대 잇지 않고 완전히 분리!)
  getGroundHeight(x, z) {
    if (this.activeSpace && this.activeSpace !== 'public') {
      return this._getRealmGroundHeight(this.activeSpace, x, z);
    }
    return this._getPublicGroundHeight(x, z);
  }

  // 해저 경사면이나 삼각형 격자 사이에서도 산호·해초·받침암이 절대 공중에 뜨지 않도록 반경 내 최저 지면 높이를 샘플링!
  _getAnchoredSeabedY(x, z, footprintR = 0.65, spaceId = 'public', sinkOffset = 0.10) {
    const sampleFn = (!spaceId || spaceId === 'public')
      ? (px, pz) => this._getPublicGroundHeight(px, pz)
      : (px, pz) => this._getRealmGroundHeight(spaceId, px, pz);
    const r = Math.max(0.25, Number(footprintR) || 0.65);
    const d = r * 0.7071;
    const cY = sampleFn(x, z);
    const minEdgeY = Math.min(
      cY,
      sampleFn(x + r, z),
      sampleFn(x - r, z),
      sampleFn(x, z + r),
      sampleFn(x, z - r),
      sampleFn(x + d, z + d),
      sampleFn(x - d, z - d)
    );
    // 중심 높이와 경사면 최저 높이의 가중 하단값에서 sinkOffset만큼 더 내려 경사면 틈새를 완벽히 차단
    return (cY * 0.30 + minEdgeY * 0.70) - Math.max(0, Number(sinkOffset) || 0);
  }

  _getPublicGroundHeight(x, z) {
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const coastWave = Math.sin(angle * 3) * 0.85 + Math.cos(angle * 5 - 0.8) * 0.42;
    const rEff = Math.max(0, r + coastWave * Math.min(1, r / 8));

    let baseH = -33.5;
    if (rEff <= 13.4) {
      // 기존보다 약 2.6배 넓어진 탁 트인 크림빛 중앙 백사장!
      const t = rEff / 13.4;
      baseH = 1.32 - t * t * 0.28;
    } else if (rEff <= 24.8) {
      // 넓어진 해변 모래사장에서 물가(해안선 반경 약 19.26m)로 완만하게 이어지는 해안 경사
      const t = (rEff - 13.4) / (24.8 - 13.4);
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      baseH = 1.04 * (1 - smooth) + (-0.95) * smooth;
    } else if (rEff <= 39.0) {
      const t = (rEff - 24.8) / (39.0 - 24.8);
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      baseH = -0.95 * (1 - smooth) + (-5.8) * smooth + Math.sin(x * 0.20) * Math.cos(z * 0.20) * 0.24;
    } else if (rEff <= 60.0) {
      const t = (rEff - 39.0) / (60.0 - 39.0);
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      baseH = -5.8 * (1 - smooth) + (-14.2) * smooth + Math.sin(x * 0.16 + z * 0.14) * 0.42;
    } else if (rEff <= 78.0) {
      const t = (rEff - 60.0) / (78.0 - 60.0);
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      baseH = -14.2 * (1 - smooth) + (-22.8) * smooth + Math.cos(x * 0.12 - z * 0.12) * 0.48 * (1 - smooth);
    } else if (rEff <= 138.0) {
      // 93m 부근 급격한 평지 꺾임 모서리를 없애고 외곽 심해까지 C1 연속 곡면으로 매끄럽게 연장
      const t = Math.min(1, (rEff - 78.0) / (138.0 - 78.0));
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      baseH = -22.8 * (1 - smooth) + (-33.5) * smooth;
    }

    // 해저(31.5, 32.5) 자연 버블 샘터 주변 완만한 해저 분지 지형
    const dSpring = Math.hypot(x - 31.5, z - 32.5);
    if (dSpring < 8.5) {
      const springFlatY = -5.85;
      if (dSpring <= 4.0) {
        return springFlatY;
      }
      const u = (dSpring - 4.0) / (8.5 - 4.0);
      const w = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return springFlatY * (1 - w) + baseH * w;
    }

    return baseH;
  }

  _getRealmGroundHeight(spaceId, x, z) {
    if (!spaceId || spaceId === 'public') {
      return this._getPublicGroundHeight(x, z);
    }
    const r = Math.hypot(x, z);
    if (spaceId === 'my_sanctuary') {
      // 나만의 작은 해변 모래톱 아지트: 모래사장은 아담하게(해안선 반경 약 9.20m) 유지하고, 바깥 앞바다는 반경 23.5m·수심 -6.4m까지 완만하게 깊어져 수영과 잠수가 가능!
      const angle = Math.atan2(z, x);
      const coveWave = Math.sin(angle * 3 + 0.5) * 0.31 + Math.cos(angle * 4 - 0.4) * 0.18;
      const rCove = Math.max(0, r + coveWave * Math.min(1, r / 4.5));
      if (rCove <= 6.97) {
        const t = rCove / 6.97;
        return 0.86 - t * t * 0.22;
      }
      if (rCove <= 10.20) {
        const t = (rCove - 6.97) / (13.28 - 6.97);
        const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
        return 0.64 * (1 - s) + (-1.65) * s;
      }
      const u = Math.min(1, (rCove - 10.20) / (23.5 - 10.20));
      const s = Math.sin(u * Math.PI * 0.5);
      const ripple = Math.sin(x * 0.22) * Math.cos(z * 0.22) * 0.08 * u;
      return -0.5477 - s * 5.85 + ripple;
    }

    // 4대 시크릿존: 얕은 수조 느낌을 완전히 없애고 깊고 웅장한 진짜 심해·수중 공간(-19.5m ~ -29.5m)으로 확장!
    const rimLift = r > 17.5 ? Math.pow(Math.min(1, (r - 17.5) / 12.5), 1.55) * 3.4 : 0;
    if (spaceId === 'blue_cave') {
      return -23.50 + rimLift * 1.05;
    }
    if (spaceId === 'kelp_forest') {
      const outerWave = r > 16.6
        ? Math.min(1, (r - 16.6) / 3.5) * Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.16
        : 0;
      return -22.50 + rimLift * 0.90 + outerWave;
    }
    if (spaceId === 'sea_of_light') {
      return -29.50 + rimLift * 0.95 + Math.sin(x * 0.16) * Math.cos(z * 0.16) * 0.18;
    }
    // coral_garden (산호 정원)
    return -19.50 + rimLift * 0.85 + Math.sin(x * 0.15) * Math.cos(z * 0.15) * 0.14;
  }

  setActiveSpace(spaceId = 'public') {
    const next = spaceId || 'public';
    this.activeSpace = next;
    const isPublic = next === 'public';
    const hasOpenWater = isPublic || next === 'my_sanctuary';
    this.MAX_RADIUS = isPublic
      ? this.PUBLIC_MAX_RADIUS
      : (next === 'my_sanctuary' ? this.SANCTUARY_MAX_RADIUS : this.REALM_MAX_RADIUS);

    if (this.publicSpaceGroup) {
      this.publicSpaceGroup.visible = isPublic;
    }
    if (this.terrainMesh) {
      this.terrainMesh.visible = isPublic;
    }
    if (this.waterMesh) {
      this.waterMesh.visible = true;
    }
    if (this.waterSubMesh) {
      this.waterSubMesh.visible = true;
    }
    if (this.skySceneryGroup) {
      this.skySceneryGroup.visible = Boolean(hasOpenWater && !this._lastUnderwater);
    }
    if (this.sunPathGroup) {
      this.sunPathGroup.visible = Boolean(hasOpenWater && !this._lastUnderwater);
    }
    if (this.surfaceDepthVeilMesh) {
      this.surfaceDepthVeilMesh.visible = Boolean(isPublic && !this._lastUnderwater);
    }
    if (this.causticFloorMesh) {
      this.causticFloorMesh.visible = Boolean(isPublic);
    }
    if (this.causticFloorMesh2) {
      this.causticFloorMesh2.visible = Boolean(isPublic);
    }
    if (this._waterBoundaryUniforms) {
      this._waterBoundaryUniforms.uSpaceMode.value = isPublic ? 0.0 : (next === 'my_sanctuary' ? 1.0 : 2.0);
    }
    if (this.wetShoreSheenRing) {
      this.wetShoreSheenRing.visible = Boolean(isPublic && !this._lastUnderwater);
    }
    if (this.crossingRippleGroup) {
      this.crossingRippleGroup.visible = hasOpenWater;
    }
    if (this.sunshowerGroup) {
      this.sunshowerGroup.visible = Boolean(hasOpenWater && this.sunshowerState && this.sunshowerState.intensity > 0.003);
    }
    if (this.foamRing) {
      this.foamRing.visible = Boolean(isPublic && !this._lastUnderwater);
    }
    if (this.shoreWaves) {
      for (let i = 0; i < this.shoreWaves.length; i++) {
        this.shoreWaves[i].mesh.visible = isPublic;
      }
    }
    if (this.hotSpring) {
      this.hotSpring.group.visible = isPublic;
      if (this.hotSpring.bubbles) this.hotSpring.bubbles.visible = isPublic;
      if (this.hotSpring.warmLight) {
        this.hotSpring.warmLight.visible = true;
        if (!isPublic) this.hotSpring.warmLight.intensity = 0;
      }
    }
    if (this.sparklerBucket && this.sparklerBucket.group) {
      this.sparklerBucket.group.visible = isPublic;
    }
    if (this.underwaterBubbleSpring) {
      this.underwaterBubbleSpring.group.visible = isPublic;
      if (this.underwaterBubbleSpring.bubbles) this.underwaterBubbleSpring.bubbles.visible = isPublic;
      if (this.underwaterBubbleSpring.light) {
        this.underwaterBubbleSpring.light.visible = true;
        if (!isPublic) this.underwaterBubbleSpring.light.intensity = 0;
      }
    }
    if (this.iceberg && this.iceberg.group) {
      this.iceberg.group.visible = isPublic;
    }
    if (this.publicFoodOrbGroup) {
      this.publicFoodOrbGroup.visible = isPublic;
    }

    Object.keys(this.realmGroups).forEach(k => {
      if (this.realmGroups[k]) {
        this.realmGroups[k].visible = (k === next);
      }
    });
  }

  // 칙칙한 회색 기운 없이 바닷속에서도 맑고 화사하게 피어나는 산뜻한 파스텔 산호 톤 헬퍼
  _shiftCoralHex(hex, lightMul = 1.0) {
    const THREE = window.THREE;
    const c = new THREE.Color(hex || '#ffa8c4');
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    if (lightMul < 1.0) {
      hsl.s = Math.min(0.82, Math.max(0.48, hsl.s * 0.96));
      hsl.l = Math.max(0.58, Math.min(0.76, hsl.l * Math.max(0.88, lightMul)));
    } else {
      hsl.s = Math.min(0.86, Math.max(0.52, hsl.s * 1.02));
      hsl.l = Math.max(0.70, Math.min(0.87, hsl.l * Math.min(1.08, lightMul)));
    }
    c.setHSL(hsl.h, hsl.s, hsl.l);
    return '#' + c.getHexString();
  }

  _makeSoftMat(hex, extra = {}) {
    const softAmt = typeof extra.soften === 'number' ? extra.soften : 0.66;
    const softHex = window.Game.softenHex ? window.Game.softenHex(hex, softAmt) : hex;
    const useVelvet = extra.velvet !== false;
    const isCoralMat = Boolean(
      extra.map &&
      (extra.map === this._coralPolypTex || extra.map === this._coralPlateTex || extra.map === this._coralBrainTex)
    );
    const mapId = extra.map ? (extra.map.uuid || 'M') : (useVelvet ? 'V1' : 'V0');
    const emHex = extra.emissive
      ? (typeof extra.emissive.getHexString === 'function' ? extra.emissive.getHexString() : String(extra.emissive))
      : '';
    const keepToneFlag = extra.keepTone ? 1 : 0;
    const depthWriteFlag = extra.depthWrite === false ? 0 : 1;
    const key = `MP83|${isCoralMat ? 1 : 0}|${keepToneFlag}|${softHex}|${mapId}|${emHex}|${extra.emissiveIntensity || 0}|${extra.roughness || 0.56}|${extra.side || 0}|${extra.transparent ? 1 : 0}|${extra.opacity !== undefined ? extra.opacity : 1}|${depthWriteFlag}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const cleanExtra = Object.assign({}, extra);
    delete cleanExtra.velvet;
    delete cleanExtra.soften;
    delete cleanExtra.keepTone;
    const c = new THREE.Color(softHex);
    if (isCoralMat && !extra.keepTone) {
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl);
      hsl.s = Math.min(0.84, Math.max(0.54, hsl.s));
      hsl.l = Math.max(0.68, Math.min(0.85, hsl.l));
      c.setHSL(hsl.h, hsl.s, hsl.l);
      cleanExtra.emissive = c.clone();
      cleanExtra.emissiveIntensity = Math.min(0.25, Math.max(0.19, cleanExtra.emissiveIntensity || 0.21));
    }
    const mat = new THREE.MeshStandardMaterial(Object.assign({
      color: c,
      map: (useVelvet && !cleanExtra.map) ? this._coralVelvetTex : (cleanExtra.map || null),
      roughness: 0.56,
      metalness: 0.01
    }, cleanExtra));
    this._matCache.set(key, mat);
    return mat;
  }

  // 바닷속 항아리·바위굴·대형 산호초·해초 뿌리 3D 장애물 공간 해시 등록 및 물고기 끼임·가려짐 원천 차단!
  registerUnderwaterObstacle(x, y, z, radius = 0.85, height = 1.1, spaceId = 'public', ref = null) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const obs = {
      x,
      y: Number.isFinite(y) ? y : this.getGroundHeight(x, z),
      z,
      r: Math.max(0.25, radius),
      h: Math.max(0.25, height),
      spaceId: spaceId || 'public',
      ref
    };
    const idx = this.underwaterObstacles.length;
    this.underwaterObstacles.push(obs);

    const CELL = 6.0;
    const minCX = Math.floor((obs.x - obs.r - 0.5) / CELL);
    const maxCX = Math.floor((obs.x + obs.r + 0.5) / CELL);
    const minCZ = Math.floor((obs.z - obs.r - 0.5) / CELL);
    const maxCZ = Math.floor((obs.z + obs.r + 0.5) / CELL);
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const gKey = `${obs.spaceId}|${cx}|${cz}`;
        let bucket = this._uwObsGrid.get(gKey);
        if (!bucket) {
          bucket = [];
          this._uwObsGrid.set(gKey, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  resolveUnderwaterObstacles(pos, bodyRadius = 0.34, spaceId = 'public', skipRef = null) {
    if (!pos || !this._uwObsGrid || this._uwObsGrid.size === 0) return false;
    const CELL = 6.0;
    const cx = Math.floor(pos.x / CELL);
    const cz = Math.floor(pos.z / CELL);
    const sp = spaceId || 'public';
    let pushed = false;

    for (let dzCell = -1; dzCell <= 1; dzCell++) {
      for (let dxCell = -1; dxCell <= 1; dxCell++) {
        const bucket = this._uwObsGrid.get(`${sp}|${cx + dxCell}|${cz + dzCell}`);
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const obs = this.underwaterObstacles[bucket[b]];
          if (!obs || (skipRef && obs.ref === skipRef)) continue;
          const topY = obs.y + obs.h + bodyRadius * 0.55;
          if (pos.y > topY || pos.y < obs.y - 0.95) continue;

          const dx = pos.x - obs.x;
          const dz = pos.z - obs.z;
          const minR = obs.r + bodyRadius;
          const dSq = dx * dx + dz * dz;
          if (dSq >= minR * minR) continue;

          const d = Math.sqrt(dSq);
          const nx = d > 1e-4 ? (dx / d) : 0.7071;
          const nz = d > 1e-4 ? (dz / d) : 0.7071;
          const pen = minR - d;
          if (pos.y > obs.y + obs.h * 0.62 && pen > 0.04) {
            pos.y = Math.min(-0.42, pos.y + pen * 0.52);
            pos.x += nx * pen * 0.65;
            pos.z += nz * pen * 0.65;
          } else {
            pos.x += nx * pen;
            pos.z += nz * pen;
          }
          pushed = true;
        }
      }
    }
    return pushed;
  }

  _ensureContactShadowTexture() {
    if (!this._contactShadowTex) {
      this._contactShadowTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.49);
        rg.addColorStop(0.00, 'rgba(68, 48, 34, 0.34)');
        rg.addColorStop(0.42, 'rgba(78, 56, 40, 0.20)');
        rg.addColorStop(0.76, 'rgba(92, 68, 48, 0.07)');
        rg.addColorStop(1.00, 'rgba(92, 68, 48, 0.00)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      });
    }
    return this._contactShadowTex;
  }

  _createContactShadowDisc(radX = 1.0, radZ = 1.0, opacity = 0.72) {
    const THREE = window.THREE;
    const tex = this._ensureContactShadowTexture();
    const geo = new THREE.PlaneGeometry(radX * 2, radZ * 2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -1;
    return mesh;
  }

  _ensureSkyDomeTex(moodId = 'day') {
    if (!this.skyDomeMapByMood) this.skyDomeMapByMood = {};
    const key = (moodId === 'sunset' || moodId === 'moonlight') ? moodId : 'day';
    if (this.skyDomeMapByMood[key]) return this.skyDomeMapByMood[key];

    if (key === 'day') {
      this.skyDomeMapByMood.day = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, '#3686c6');
        g.addColorStop(0.18, '#4fa2d8');
        g.addColorStop(0.34, '#72c0e6');
        g.addColorStop(0.44, '#9be0f0');
        g.addColorStop(0.50, '#ccf2f5');
        g.addColorStop(0.54, '#8ce6ec');
        g.addColorStop(0.62, '#4ac4d6');
        g.addColorStop(1.00, '#2490b0');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const hz = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.55);
        hz.addColorStop(0.0, 'rgba(255, 254, 246, 0.0)');
        hz.addColorStop(0.45, 'rgba(232, 252, 250, 0.22)');
        hz.addColorStop(0.75, 'rgba(190, 244, 246, 0.14)');
        hz.addColorStop(1.0, 'rgba(190, 248, 246, 0.0)');
        ctx.fillStyle = hz;
        ctx.fillRect(0, h * 0.40, w, h * 0.15);

        for (let i = 0; i < 28; i++) {
          const cx = (i * 97 + 31) % w;
          const cy = h * (0.16 + (i % 7) * 0.038);
          const rx = 85 + (i % 4) * 42;
          const ry = 6.5 + (i % 3) * 3.2;
          for (const ox of [-w, 0, w]) {
            ctx.save();
            ctx.translate(cx + ox, cy);
            ctx.scale(1.0, ry / rx);
            const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
            cg.addColorStop(0.0, 'rgba(255, 255, 255, 0.08)');
            cg.addColorStop(0.52, 'rgba(246, 253, 255, 0.03)');
            cg.addColorStop(1.0, 'rgba(246, 253, 255, 0.0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(0, 0, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      });
    } else if (key === 'sunset') {
      this.skyDomeMapByMood.sunset = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, '#364578');
        g.addColorStop(0.15, '#6b5b96');
        g.addColorStop(0.29, '#b6719c');
        g.addColorStop(0.40, '#f08e85');
        g.addColorStop(0.47, '#fdbd88');
        g.addColorStop(0.50, '#ffecba');
        g.addColorStop(0.54, '#f7cba8');
        g.addColorStop(0.60, '#56a6bf');
        g.addColorStop(1.00, '#247c9e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const sg = ctx.createLinearGradient(0, h * 0.35, 0, h * 0.54);
        sg.addColorStop(0.0, 'rgba(255, 168, 140, 0.0)');
        sg.addColorStop(0.5, 'rgba(255, 212, 158, 0.38)');
        sg.addColorStop(1.0, 'rgba(255, 236, 190, 0.0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, h * 0.35, w, h * 0.19);

        for (let i = 0; i < 26; i++) {
          const cx = (i * 103 + 29) % w;
          const cy = h * (0.21 + (i % 6) * 0.040);
          const rx = 92 + (i % 4) * 38;
          const ry = 7.0 + (i % 3) * 3.0;
          for (const ox of [-w, 0, w]) {
            ctx.save();
            ctx.translate(cx + ox, cy);
            ctx.scale(1.0, ry / rx);
            const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
            cg.addColorStop(0.0, i % 2 === 0 ? 'rgba(255, 234, 196, 0.26)' : 'rgba(255, 188, 202, 0.22)');
            cg.addColorStop(0.58, 'rgba(255, 206, 184, 0.09)');
            cg.addColorStop(1.0, 'rgba(255, 216, 198, 0.0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(0, 0, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      });
    } else {
      this.skyDomeMapByMood.moonlight = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, '#020612');
        g.addColorStop(0.16, '#050d21');
        g.addColorStop(0.32, '#0a1936');
        g.addColorStop(0.44, '#10254a');
        g.addColorStop(0.50, '#183666');
        g.addColorStop(0.54, '#112952');
        g.addColorStop(0.64, '#0a1b38');
        g.addColorStop(1.00, '#051024');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const mHz = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.53);
        mHz.addColorStop(0.0, 'rgba(96, 156, 220, 0.0)');
        mHz.addColorStop(0.55, 'rgba(96, 156, 220, 0.10)');
        mHz.addColorStop(1.0, 'rgba(96, 156, 220, 0.0)');
        ctx.fillStyle = mHz;
        ctx.fillRect(0, h * 0.38, w, h * 0.15);

        for (let i = 0; i < 44; i++) {
          const t = i / 44;
          const cx = t * w;
          const arch = Math.sin(t * Math.PI * 2 + 0.65);
          const cy = h * (0.21 + arch * 0.075);
          const rx = 115 + (i % 5) * 28;
          const ry = 34 + (i % 4) * 11;
          const rot = Math.cos(t * Math.PI * 2 + 0.65) * 0.28;
          for (const ox of [-w, 0, w]) {
            ctx.save();
            ctx.translate(cx + ox, cy);
            ctx.rotate(rot);
            ctx.scale(1.0, ry / rx);
            const ng = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
            if (i % 3 === 0) {
              ng.addColorStop(0.0, 'rgba(132, 232, 248, 0.065)');
              ng.addColorStop(0.5, 'rgba(104, 196, 242, 0.028)');
            } else if (i % 3 === 1) {
              ng.addColorStop(0.0, 'rgba(176, 188, 255, 0.058)');
              ng.addColorStop(0.5, 'rgba(140, 166, 245, 0.024)');
            } else {
              ng.addColorStop(0.0, 'rgba(150, 242, 232, 0.052)');
              ng.addColorStop(0.5, 'rgba(116, 208, 236, 0.022)');
            }
            ng.addColorStop(1.0, 'rgba(90, 160, 220, 0.0)');
            ctx.fillStyle = ng;
            ctx.beginPath();
            ctx.arc(0, 0, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      });
    }
    return this.skyDomeMapByMood[key];
  }

  _paintUnderwaterDomeCanvas(ctx, w, h, stops, zenithRgba, curtainRgb) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, col]) => g.addColorStop(p, col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const zg = ctx.createRadialGradient(w * 0.5, 0, w * 0.02, w * 0.5, 0, h * 0.46);
    zg.addColorStop(0.0, zenithRgba);
    zg.addColorStop(0.48, `rgba(${curtainRgb}, 0.085)`);
    zg.addColorStop(1.0, `rgba(${curtainRgb}, 0.0)`);
    ctx.fillStyle = zg;
    ctx.fillRect(0, 0, w, h * 0.48);

    const maxH = h * 0.47;
    for (let x = 0; x < w; x += 2) {
      const th = (x / w) * Math.PI * 2;
      const wave =
        Math.pow(0.5 + 0.5 * Math.sin(th * 3 + 0.4), 2.6) * 0.52 +
        Math.pow(0.5 + 0.5 * Math.cos(th * 5 - 1.1), 3.2) * 0.34 +
        Math.pow(0.5 + 0.5 * Math.sin(th * 8 + 2.0), 4.0) * 0.14;
      const aTop = (0.032 + wave * 0.095).toFixed(4);
      const aMid = (0.010 + wave * 0.036).toFixed(4);
      const rg = ctx.createLinearGradient(0, 0, 0, maxH);
      rg.addColorStop(0.00, `rgba(${curtainRgb}, ${aTop})`);
      rg.addColorStop(0.45, `rgba(${curtainRgb}, ${aMid})`);
      rg.addColorStop(1.00, `rgba(${curtainRgb}, 0.0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(x, 0, 2, maxH);
    }
  }

  _ensureUnderDomeTex(moodId = 'day') {
    if (!this.underDomeMapByMood) this.underDomeMapByMood = {};
    const key = (moodId === 'sunset' || moodId === 'moonlight') ? moodId : 'day';
    if (this.underDomeMapByMood[key]) return this.underDomeMapByMood[key];

    if (key === 'day') {
      this.underDomeMapByMood.day = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        this._paintUnderwaterDomeCanvas(ctx, w, h, [
          [0.00, '#c0fcf8'],
          [0.16, '#5cd6e2'],
          [0.36, '#2daec6'],
          [0.48, '#239ab8'],
          [1.00, '#239ab8']
        ], 'rgba(222, 255, 252, 0.24)', '200, 252, 248');
      });
    } else if (key === 'sunset') {
      this.underDomeMapByMood.sunset = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        this._paintUnderwaterDomeCanvas(ctx, w, h, [
          [0.00, '#f5d9c4'],
          [0.17, '#58b4cc'],
          [0.36, '#2b90b4'],
          [0.48, '#2482a8'],
          [1.00, '#2482a8']
        ], 'rgba(255, 236, 212, 0.18)', '246, 228, 206');
      });
    } else {
      this.underDomeMapByMood.moonlight = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        this._paintUnderwaterDomeCanvas(ctx, w, h, [
          [0.00, '#2b6e99'],
          [0.18, '#123e66'],
          [0.36, '#0a2747'],
          [0.48, '#071d38'],
          [1.00, '#071d38']
        ], 'rgba(120, 188, 232, 0.14)', '110, 178, 224');
      });
    }
    try {
      if (window.oceanApp && window.oceanApp.renderer && typeof window.oceanApp.renderer.initTexture === 'function') {
        window.oceanApp.renderer.initTexture(this.underDomeMapByMood[key]);
      }
    } catch (e) {}
    return this.underDomeMapByMood[key];
  }

  // 살아 숨 쉬는 하늘(구름·태양·노을해·보름달·별빛·은하수)과 바닷속 수직 빛창 그라데이션 환경 돔! (초기 무드 1개만 즉시 생성 후 나머지는 백그라운드 지연 생성)
  _buildEnvironmentDome() {
    const THREE = window.THREE;
    const backSide = THREE.BackSide !== undefined ? THREE.BackSide : THREE.DoubleSide;

    this.skyDomeMapByMood = {};
    this.underDomeMapByMood = {};
    this._ensureSkyDomeTex('day');

    const domeGeo = new THREE.SphereGeometry(215, 32, 22);
    this.envDomeMat = new THREE.MeshBasicMaterial({
      map: this.skyDomeMapByMood.day,
      side: backSide,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    this.envDomeMesh = new THREE.Mesh(domeGeo, this.envDomeMat);
    this.envDomeMesh.renderOrder = -100;
    this.scene.add(this.envDomeMesh);

    // 로딩 종료 후 백그라운드에서 프레임당 1개씩 나머지 하늘·수중 돔 텍스처를 여유 있게 생성
    const deferredJobs = [
      () => this._ensureUnderDomeTex(this.currentMoodId || 'day'),
      () => this._ensureUnderDomeTex('day'),
      () => this._ensureSkyDomeTex('sunset'),
      () => this._ensureSkyDomeTex('moonlight'),
      () => this._ensureUnderDomeTex('sunset'),
      () => this._ensureUnderDomeTex('moonlight')
    ];
    setTimeout(() => {
      const stepJob = () => {
        const fn = deferredJobs.shift();
        if (fn) {
          try { fn(); } catch (e) {}
        }
        if (deferredJobs.length > 0 && typeof requestAnimationFrame === 'function') {
          setTimeout(() => requestAnimationFrame(stepJob), 120);
        }
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(stepJob);
      }
    }, 180);

    // 물 밖(해변·수면·내 해변 아지트)에서 올려다볼 때 마음을 탁 트이게 해주는 심리스 3D 볼륨 뭉게구름 16점과 고해상도 태양·노을해·보름달!
    this.skySceneryGroup = new THREE.Group();
    this.scene.add(this.skySceneryGroup);

    this.cloudUniforms = {
      uCloudTop: { value: new THREE.Color('#ffffff') },
      uCloudMid: { value: new THREE.Color('#f2fbff') },
      uCloudBot: { value: new THREE.Color('#cdebfb') }
    };

    this.cloudVolumeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      fog: false
    });
    this.cloudVolumeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCloudTop = this.cloudUniforms.uCloudTop;
      shader.uniforms.uCloudMid = this.cloudUniforms.uCloudMid;
      shader.uniforms.uCloudBot = this.cloudUniforms.uCloudBot;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCloudPos;
          varying vec3 vCloudNorm;
          varying vec3 vCloudWorldDir;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vCloudPos = position;
          vCloudNorm = normalize(normal);
          vec4 cwPos = modelMatrix * vec4(position, 1.0);
          vCloudWorldDir = normalize(cameraPosition - cwPos.xyz);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uCloudTop;
          uniform vec3 uCloudMid;
          uniform vec3 uCloudBot;
          varying vec3 vCloudPos;
          varying vec3 vCloudNorm;
          varying vec3 vCloudWorldDir;`
        )
        .replace(
          'vec4 diffuseColor = vec4( diffuse, opacity );',
          `float hFactor = smoothstep(-1.25, 2.35, vCloudPos.y);
          float nFactor = clamp(vCloudNorm.y * 0.5 + 0.5, 0.0, 1.0);
          float fluffWave = sin(vCloudPos.x * 0.55 + vCloudPos.z * 0.45) * 0.04;
          float cBlend = clamp(hFactor * 0.58 + nFactor * 0.42 + fluffWave, 0.0, 1.0);
          vec3 cCol = mix(uCloudBot, uCloudMid, smoothstep(0.0, 0.50, cBlend));
          cCol = mix(cCol, uCloudTop, smoothstep(0.42, 0.95, cBlend));
          float cRim = pow(1.0 - abs(dot(normalize(vCloudNorm), normalize(vCloudWorldDir))), 2.2);
          cCol = mix(cCol, uCloudTop, cRim * 0.30);
          vec4 diffuseColor = vec4(cCol, 1.0);`
        );
    };

    // 구름 하단을 공기 중에 포근하게 녹여주는 소프트 미스트 쿠션 텍스처
    const cloudMistTex = window.Game.createBakedTexture(256, 128, (ctx, w, h) => {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(1.0, 0.48);
      const rg = ctx.createRadialGradient(0, 0, 6, 0, 0, w * 0.48);
      rg.addColorStop(0.00, 'rgba(255, 255, 255, 0.55)');
      rg.addColorStop(0.52, 'rgba(242, 250, 255, 0.24)');
      rg.addColorStop(1.00, 'rgba(242, 250, 255, 0.0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    this.cloudMistMat = new THREE.MeshBasicMaterial({
      map: cloudMistTex,
      color: new THREE.Color('#d4f0f8'),
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false
    });

    // 구름 내부 원형 겹침선이 전혀 보이지 않도록 단일 3D 볼륨 메쉬로 병합된 3종의 자연스러운 뭉게구름 템플릿
    const basePuffGeo = new THREE.SphereGeometry(1.0, 20, 16);
    const buildCloudTemplateGeo = (puffList) => {
      const posArr = [];
      const normArr = [];
      const idxArr = [];
      let vertOffset = 0;
      const srcPos = basePuffGeo.attributes.position;
      const srcIdx = basePuffGeo.index;
      for (let p = 0; p < puffList.length; p++) {
        const [px, py, pz, sx, sy, sz] = puffList[p];
        for (let v = 0; v < srcPos.count; v++) {
          const vx = srcPos.getX(v);
          const vy = srcPos.getY(v);
          const vz = srcPos.getZ(v);
          // 밑단은 평평하고 위쪽 봉우리는 폭신하게 부풀어 오르는 적운(Cumulus) 곡률 보정
          const flatBottomY = vy < 0 ? vy * 0.72 : vy * 1.06;
          posArr.push(px + vx * sx, py + flatBottomY * sy, pz + vz * sz);
          const nx = vx / Math.max(0.1, sx);
          const ny = (vy < 0 ? vy * 0.85 : vy) / Math.max(0.1, sy);
          const nz = vz / Math.max(0.1, sz);
          const nLen = Math.hypot(nx, ny, nz) || 1;
          normArr.push(nx / nLen, ny / nLen, nz / nLen);
        }
        if (srcIdx) {
          for (let k = 0; k < srcIdx.count; k++) {
            idxArr.push(vertOffset + srcIdx.getX(k));
          }
        }
        vertOffset += srcPos.count;
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      if (idxArr.length > 0) merged.setIndex(idxArr);
      return merged;
    };

    const cloudTemplates = [
      // 템플릿 0: 웅장하고 폭신한 왕방울 뭉게구름
      buildCloudTemplateGeo([
        [0.0, 1.35, -0.15, 4.2, 2.8, 3.5],
        [-2.6, 0.92, 0.20, 3.6, 2.4, 3.1],
        [2.8, 0.80, -0.10, 3.4, 2.25, 2.9],
        [-1.1, 1.55, 0.35, 2.9, 2.2, 2.6],
        [1.4, 1.25, 0.30, 2.8, 2.1, 2.5],
        [0.0, 0.18, 0.15, 6.2, 2.4, 4.2],
        [-4.5, 0.05, 0.32, 4.3, 2.0, 3.3],
        [4.7, -0.02, -0.22, 4.4, 2.05, 3.4],
        [-6.6, -0.42, 0.15, 3.1, 1.45, 2.5],
        [6.8, -0.45, -0.10, 3.0, 1.40, 2.4],
        [-2.4, -0.52, 1.05, 4.6, 1.55, 3.2],
        [2.5, -0.48, 0.95, 4.5, 1.50, 3.1]
      ]),
      // 템플릿 1: 비대칭 쌍봉이 매력적인 감성 뭉게구름
      buildCloudTemplateGeo([
        [-1.6, 1.42, 0.0, 3.9, 2.7, 3.3],
        [2.2, 1.05, 0.15, 3.5, 2.35, 3.0],
        [0.2, 0.85, -0.25, 3.8, 2.2, 3.2],
        [-3.9, 0.42, 0.25, 3.4, 2.0, 2.8],
        [4.2, 0.25, -0.15, 3.3, 1.9, 2.7],
        [0.0, 0.05, 0.10, 5.8, 2.15, 3.9],
        [-5.6, -0.35, 0.10, 3.2, 1.5, 2.5],
        [5.7, -0.38, 0.05, 3.1, 1.45, 2.4],
        [-1.8, -0.48, 0.90, 4.2, 1.45, 2.9],
        [2.1, -0.45, 0.85, 4.0, 1.40, 2.8]
      ]),
      // 템플릿 2: 낮고 길게 흐르는 부드러운 파스텔 양떼/층적운
      buildCloudTemplateGeo([
        [-0.5, 0.95, 0.0, 4.1, 2.15, 3.2],
        [-3.4, 0.62, 0.20, 3.5, 1.85, 2.8],
        [2.9, 0.68, -0.15, 3.6, 1.90, 2.9],
        [0.0, 0.08, 0.12, 6.4, 1.95, 3.8],
        [-5.4, -0.18, 0.25, 3.8, 1.55, 2.7],
        [5.5, -0.20, -0.18, 3.9, 1.55, 2.8],
        [-2.2, -0.42, 0.85, 4.4, 1.35, 2.9],
        [2.3, -0.40, 0.80, 4.3, 1.35, 2.8]
      ])
    ];

    const cushionPlaneGeo = new THREE.PlaneGeometry(18.5, 6.2);
    this.skyClouds = [];
    for (let i = 0; i < 16; i++) {
      const cWrap = new THREE.Group();
      const cloudMesh = new THREE.Mesh(cloudTemplates[i % cloudTemplates.length], this.cloudVolumeMat);
      cWrap.add(cloudMesh);

      const cushionMesh = new THREE.Mesh(cushionPlaneGeo, this.cloudMistMat);
      cushionMesh.position.set(0, -0.75, 1.2);
      cWrap.add(cushionMesh);

      const baseAngle = (i / 16) * Math.PI * 2 + (i % 3) * 0.18;
      const dist = 106 + (i % 4) * 17;
      const height = 19 + (i % 5) * 6.5;
      const sc = 0.88 + (i % 3) * 0.26;
      cWrap.scale.setScalar(sc);
      cWrap.position.set(Math.cos(baseAngle) * dist, height, Math.sin(baseAngle) * dist);
      cWrap.lookAt(0, height * 0.6, 0);
      this.skySceneryGroup.add(cWrap);
      this.skyClouds.push({
        group: cWrap,
        angle: baseAngle,
        dist,
        height,
        speed: 0.0042 + (i % 4) * 0.0016
      });
    }

    // 하늘의 고해상도 태양 / 노을해 / 보름달(달의 바다·구름결 음영 포함) 원반과 다중 코로나 빛무리
    this.sunOrbTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.32;
      // 부드러운 태양 외곽 코로나 번짐
      const aura = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, w * 0.49);
      aura.addColorStop(0.00, 'rgba(255, 253, 238, 0.95)');
      aura.addColorStop(0.32, 'rgba(255, 244, 206, 0.52)');
      aura.addColorStop(0.68, 'rgba(255, 230, 176, 0.16)');
      aura.addColorStop(1.00, 'rgba(255, 224, 168, 0.0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // 태양 코어 원반
      const core = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.12, r * 0.05, cx, cy, r);
      core.addColorStop(0.00, '#ffffff');
      core.addColorStop(0.55, '#fffdf0');
      core.addColorStop(0.88, '#fff2c2');
      core.addColorStop(1.00, 'rgba(255, 236, 184, 0.92)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    this.moonOrbTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.33;

      // 보름달 가장자리를 감싸는 은은한 진주·실버블루 달빛 아우라
      const aura = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, w * 0.49);
      aura.addColorStop(0.00, 'rgba(236, 246, 255, 0.82)');
      aura.addColorStop(0.30, 'rgba(186, 222, 255, 0.36)');
      aura.addColorStop(0.65, 'rgba(140, 194, 250, 0.12)');
      aura.addColorStop(1.00, 'rgba(120, 180, 245, 0.0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // 입체적인 구면 음영이 살아있는 진주빛 보름달 본체
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.24, r * 0.08, cx + r * 0.08, cy + r * 0.10, r * 1.08);
      bodyGrad.addColorStop(0.00, '#fffff8');
      bodyGrad.addColorStop(0.42, '#f7faff');
      bodyGrad.addColorStop(0.76, '#ddebfc');
      bodyGrad.addColorStop(1.00, '#b8d2f2');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      // 감성적이고 섬세한 달의 바다(Lunar Maria) 음영 패턴
      const mariaPatches = [
        [-0.26, -0.18, 0.34, 0.26, -0.3, 0.21],
        [0.14, -0.24, 0.28, 0.22, 0.4, 0.19],
        [-0.08, 0.06, 0.36, 0.25, 0.15, 0.20],
        [0.26, 0.08, 0.25, 0.30, -0.25, 0.18],
        [-0.28, 0.24, 0.24, 0.18, 0.35, 0.16],
        [0.06, 0.32, 0.22, 0.15, -0.1, 0.14],
        [-0.04, -0.34, 0.20, 0.14, 0.1, 0.14]
      ];
      mariaPatches.forEach(([mx, my, rx, ry, rot, alpha]) => {
        ctx.save();
        ctx.translate(cx + mx * r, cy + my * r);
        ctx.rotate(rot);
        ctx.scale(1.0, ry / rx);
        const mg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx * r);
        mg.addColorStop(0.00, `rgba(126, 158, 204, ${alpha})`);
        mg.addColorStop(0.58, `rgba(142, 174, 216, ${(alpha * 0.55).toFixed(3)})`);
        mg.addColorStop(1.00, 'rgba(160, 190, 228, 0.0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, rx * r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 달 표면의 밝은 고원(Highlands) 및 은은한 진주 광택 하이라이트
      const glowSpots = [
        [-0.18, 0.42, 0.18, 0.28],
        [0.32, -0.16, 0.15, 0.24],
        [-0.38, -0.02, 0.14, 0.22]
      ];
      glowSpots.forEach(([gx, gy, gr, ga]) => {
        const hg = ctx.createRadialGradient(cx + gx * r, cy + gy * r, 1, cx + gx * r, cy + gy * r, gr * r);
        hg.addColorStop(0.0, `rgba(255, 255, 252, ${ga})`);
        hg.addColorStop(1.0, 'rgba(255, 255, 252, 0.0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(cx + gx * r, cy + gy * r, gr * r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 보름달 둘레를 또렷하고 영롱하게 감싸는 진주빛 림 라이트
      const rimGrad = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r);
      rimGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      rimGrad.addColorStop(0.75, 'rgba(235, 246, 255, 0.18)');
      rimGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.52)');
      ctx.fillStyle = rimGrad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    });

    const haloTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.49);
      rg.addColorStop(0.00, 'rgba(255, 254, 248, 0.92)');
      rg.addColorStop(0.18, 'rgba(255, 246, 220, 0.56)');
      rg.addColorStop(0.42, 'rgba(255, 236, 200, 0.24)');
      rg.addColorStop(0.72, 'rgba(255, 228, 188, 0.07)');
      rg.addColorStop(1.00, 'rgba(255, 220, 175, 0.0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    });

    this.celestialGroup = new THREE.Group();
    this.celestialHaloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: new THREE.Color('#fff2c6'),
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false
    });
    this.celestialHaloMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), this.celestialHaloMat);
    this.celestialGroup.add(this.celestialHaloMesh);

    this.celestialOuterGlowMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: new THREE.Color('#ffecc4'),
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false
    });
    this.celestialOuterGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(88, 88), this.celestialOuterGlowMat);
    this.celestialGroup.add(this.celestialOuterGlowMesh);

    this.celestialOrbMat = new THREE.MeshBasicMaterial({
      map: this.sunOrbTex,
      color: new THREE.Color('#fff9e2'),
      transparent: true,
      side: THREE.DoubleSide,
      fog: false,
      depthWrite: false
    });
    this.celestialOrbMesh = new THREE.Mesh(new THREE.PlaneGeometry(19.5, 19.5), this.celestialOrbMat);
    this.celestialOrbMesh.position.z = 0.25;
    this.celestialGroup.add(this.celestialOrbMesh);

    this.celestialGroup.position.set(42, 36, -138);
    this.celestialGroup.lookAt(0, 4, 0);
    this.skySceneryGroup.add(this.celestialGroup);
  }

  setMoodId(moodId) {
    this.currentMoodId = moodId || 'day';
  }

  _buildTerrain() {
    const THREE = window.THREE;
    const diskRadius = 216;
    const segs = 192;
    const geo = new THREE.PlaneGeometry(diskRadius * 2, diskRadius * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // 따스한 크림 베이지 해변 모래결에서 얕은 물가 젖은 모래 → 밤이나 역광 경사면에서도 바닷물 배경과 뚜렷이 구분되는 밝은 산호모래 해저 바닥!
    const colCrownSand = new THREE.Color('#fcf5e6');
    const colDrySand = new THREE.Color('#f6e8cf');
    const colMidSand = new THREE.Color('#ebd3b0');
    const colWetShore = new THREE.Color('#d6b892');
    const colShoalSand = new THREE.Color('#b4efe6');
    const colShallowBed = new THREE.Color('#82dce0');
    const colMidBed = new THREE.Color('#5ec2d4');
    const colAbyssBed = new THREE.Color('#44a4c0');
    const tmp = new THREE.Color();
    const colWarmDuneTint = new THREE.Color('#e6c89c');
    const colCreamShellTint = new THREE.Color('#fff9ef');

    for (let i = 0; i < pos.count; i++) {
      // 정사각형 격자를 동심 원판(반지름 216m)으로 정칙 매핑하여 사각형 수족관 모서리를 100% 제거!
      const u = pos.getX(i) / diskRadius;
      const v = pos.getZ(i) / diskRadius;
      const x = u * Math.sqrt(Math.max(0, 1 - v * v * 0.5)) * diskRadius;
      const z = v * Math.sqrt(Math.max(0, 1 - u * u * 0.5)) * diskRadius;
      pos.setX(i, x);
      pos.setZ(i, z);

      const y = this.getGroundHeight(x, z);
      pos.setY(i, y);

      if (y > 0.78) {
        const blend = Math.min(1, (y - 0.78) / 0.52);
        tmp.copy(colDrySand).lerp(colCrownSand, blend);
      } else if (y > 0.34) {
        const blend = Math.min(1, (y - 0.34) / 0.44);
        tmp.copy(colMidSand).lerp(colDrySand, blend);
      } else if (y > 0.02) {
        // 파도가 밀려 올라와 적시는 촉촉한 해안 모래
        const blend = (y - 0.02) / 0.32;
        tmp.copy(colWetShore).lerp(colMidSand, blend * (0.45 + 0.55 * blend));
      } else if (y > -0.78) {
        // 물가 바로 아래 여울(0 ~ -0.78m): 인위적인 형광 띠 없이 젖은 모래가 맑은 바닷물 속으로 자연스럽게 스며듦
        const t = Math.min(1, (0.02 - y) / 0.80);
        const s = t * t * (3 - 2 * t);
        tmp.copy(colWetShore).lerp(colShoalSand, s);
      } else if (y > -3.2) {
        const t = Math.min(1, (-0.78 - y) / 2.42);
        const s = t * t * (3 - 2 * t);
        tmp.copy(colShoalSand).lerp(colShallowBed, s);
      } else if (y > -12.5) {
        const t = Math.min(1, (-3.2 - y) / 9.3);
        tmp.copy(colShallowBed).lerp(colMidBed, t);
      } else {
        const t = Math.min(1, (-12.5 - y) / 16.5);
        tmp.copy(colMidBed).lerp(colAbyssBed, t);
      }

      // 마른 백사장(y > 0.18) 위에 바람에 쓸린 모래언덕의 은은한 금빛·조개크림 색조 변화 부여
      if (y > 0.18) {
        const sandWave = Math.sin(x * 0.42 + z * 0.31) * 0.5 + Math.cos(x * 0.23 - z * 0.48) * 0.5;
        const dryWeight = Math.min(1, (y - 0.18) / 0.45);
        if (sandWave > 0) {
          tmp.lerp(colCreamShellTint, sandWave * 0.22 * dryWeight);
        } else {
          tmp.lerp(colWarmDuneTint, (-sandWave) * 0.18 * dryWeight);
        }
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // 고운 석영·산호 모래알 입자와 부드러운 사구 결이 살아있는 고해상도 천연 해변 모래 알베도 & 범프 텍스처 베이크!
    const bakeNaturalSandTextures = (repeatCount) => {
      const albedoTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        const img = ctx.createImageData(w, h);
        const d = img.data;
        const TAU = Math.PI * 2;
        for (let py = 0; py < h; py++) {
          const uy = py / h;
          for (let px = 0; px < w; px++) {
            const ux = px / w;
            // 규칙적인 격자나 사선 줄무늬 없이 자연스럽게 굽이치는 다중 주파수 모래 언덕 결
            const dune =
              Math.sin(TAU * (ux * 1 + uy * 2) + 0.4) * 0.38 +
              Math.cos(TAU * (ux * 2 - uy * 1) - 0.9) * 0.34 +
              Math.sin(TAU * (ux * 3 + uy * 1) + 1.7) * 0.28;
            const breeze =
              Math.sin(TAU * (ux * 2 + uy * 5 + dune * 0.22)) * 0.5 + 0.5;
            // 고운 석영·산호·조개 모래알 입자 해시 (부드러운 2중 혼합으로 거친 도트 방지)
            const h1 = Math.sin(px * 127.1 + py * 311.7) * 43758.5453;
            const h2 = Math.sin((px + 1) * 127.1 + py * 311.7) * 43758.5453;
            const h3 = Math.sin(px * 269.5 + py * 183.3) * 24634.6345;
            const g1 = ((h1 - Math.floor(h1)) * 0.65 + (h2 - Math.floor(h2)) * 0.35);
            const g2 = h3 - Math.floor(h3);

            let r = 246 + dune * 4.5 + (breeze - 0.5) * 4.2 + (g1 - 0.5) * 15;
            let g = 239 + dune * 4.2 + (breeze - 0.5) * 3.8 + (g1 - 0.5) * 14;
            let b = 228 + dune * 3.6 + (breeze - 0.5) * 3.4 + (g1 - 0.5) * 13;

            // 햇살에 반짝이는 하얀 석영·조개 모래알과 따뜻한 산호·호박 모래알
            if (g2 > 0.955) {
              r += 9; g += 10; b += 11;
            } else if (g2 < 0.038) {
              r -= 11; g -= 14; b -= 18;
            } else if (g2 > 0.49 && g2 < 0.518) {
              r += 5; g -= 3; b -= 4;
            }

            const idx = (py * w + px) * 4;
            d[idx] = Math.max(210, Math.min(255, Math.round(r)));
            d[idx + 1] = Math.max(200, Math.min(255, Math.round(g)));
            d[idx + 2] = Math.max(188, Math.min(255, Math.round(b)));
            d[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }, { repeat: true, isSRGB: true });
      albedoTex.repeat.set(repeatCount, repeatCount);

      const bumpTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        const img = ctx.createImageData(w, h);
        const d = img.data;
        const TAU = Math.PI * 2;
        for (let py = 0; py < h; py++) {
          const uy = py / h;
          for (let px = 0; px < w; px++) {
            const ux = px / w;
            const dune =
              Math.sin(TAU * (ux * 1 + uy * 2) + 0.4) * 0.38 +
              Math.cos(TAU * (ux * 2 - uy * 1) - 0.9) * 0.34;
            const breeze = Math.sin(TAU * (ux * 2 + uy * 5 + dune * 0.22)) * 0.5 + 0.5;
            const h1 = Math.sin(px * 127.1 + py * 311.7) * 43758.5453;
            const h2 = Math.sin((px + 1) * 127.1 + (py + 1) * 311.7) * 43758.5453;
            const g1 = ((h1 - Math.floor(h1)) * 0.6 + (h2 - Math.floor(h2)) * 0.4);
            const val = Math.max(0, Math.min(255, Math.round(108 + breeze * 42 + g1 * 48)));
            const idx = (py * w + px) * 4;
            d[idx] = val;
            d[idx + 1] = val;
            d[idx + 2] = val;
            d[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }, { repeat: true, isSRGB: false });
      bumpTex.repeat.set(repeatCount, repeatCount);
      return { albedoTex, bumpTex };
    };

    const mainSandTex = bakeNaturalSandTextures(92);
    this._naturalSandAlbedoTex = mainSandTex.albedoTex;
    this._naturalSandBumpTex = mainSandTex.bumpTex;

    const sanctSandTex = bakeNaturalSandTextures(28);
    this._sanctSandAlbedoTex = sanctSandTex.albedoTex;
    this._sanctSandBumpTex = sanctSandTex.bumpTex;

    this._terrainBoundaryUniforms = {
      uIsUnderwater: { value: 0.0 }
    };
    const terrainBoundaryUniforms = this._terrainBoundaryUniforms;

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this._naturalSandAlbedoTex,
      bumpMap: this._naturalSandBumpTex,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.0,
      dithering: true
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uIsUnderwater = terrainBoundaryUniforms.uIsUnderwater;
      shader.vertexShader = 'varying vec2 vTerrainXZ;\nvarying float vTerrainY;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vTerrainXZ = position.xz;\n  vTerrainY = position.y;'
      );
      shader.fragmentShader = 'uniform float uIsUnderwater;\nvarying vec2 vTerrainXZ;\nvarying float vTerrainY;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          if (uIsUnderwater > 0.5 && vTerrainY < -0.25) {
            float depthFactor = clamp((-vTerrainY - 0.25) / 28.0, 0.0, 1.0);
            vec3 sandFloorLift = mix(vec3(0.18, 0.42, 0.48), vec3(0.09, 0.26, 0.34), depthFactor);
            gl_FragColor.rgb = max(gl_FragColor.rgb, sandFloorLift);
          }
          float tAng = atan(vTerrainXZ.y, vTerrainXZ.x);
          float tWave = sin(tAng * 3.0) * 1.8 + cos(tAng * 5.0 - 0.8) * 1.1;
          float tRad = length(vTerrainXZ) + tWave;
          float bInner = mix(154.0, 102.0, uIsUnderwater);
          float bSpan = mix(58.0, 56.0, uIsUnderwater);
          float bU = clamp((tRad - bInner) / bSpan, 0.0, 1.0);
          float bFade = bU * bU * bU * (bU * (bU * 6.0 - 15.0) + 10.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, bFade);
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          gl_FragColor.rgb += ((ign - 0.5) / 255.0) * 2.2;
        #endif`
      );
    };

    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // 해변 백사장 위 자연 바람 모래결 & 파도 물자국 & 잔잔한 산호모래·조개조각 디테일 레이어!
    this._buildIslandSandDetails();

    // 바닷속 모래·암초 바닥 위로 자연스럽게 굴절되어 일렁이는 2겹 주기적 보로노이(Voronoi) 수중 윤슬 그물망!
    const bakeVoronoiCausticWeb = (ctx, w, h, gridN, seedBase, warpAmt) => {
      const ptsX = new Float32Array(gridN * gridN);
      const ptsY = new Float32Array(gridN * gridN);
      for (let gy = 0; gy < gridN; gy++) {
        for (let gx = 0; gx < gridN; gx++) {
          const idx = gy * gridN + gx;
          const h1 = Math.sin(gx * 127.1 + gy * 311.7 + seedBase * 74.7) * 43758.5453;
          const h2 = Math.sin(gx * 269.5 + gy * 183.3 + seedBase * 41.3) * 43758.5453;
          const jx = h1 - Math.floor(h1);
          const jy = h2 - Math.floor(h2);
          ptsX[idx] = gx + 0.16 + jx * 0.68;
          ptsY[idx] = gy + 0.16 + jy * 0.68;
        }
      }
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const v = py / h;
        const tv = v * twoPi;
        for (let px = 0; px < w; px++) {
          const u = px / w;
          const tu = u * twoPi;
          let uw = u + warpAmt * (Math.sin(tv * 2 + seedBase) * 0.64 + Math.cos(tu * 3 - tv) * 0.36);
          let vw = v + warpAmt * (Math.cos(tu * 2 - seedBase * 0.7) * 0.64 + Math.sin(tv * 3 + tu) * 0.36);
          uw -= Math.floor(uw);
          vw -= Math.floor(vw);

          const sx = uw * gridN;
          const sy = vw * gridN;
          const cx = Math.floor(sx);
          const cy = Math.floor(sy);

          let d1 = 99.0;
          let d2 = 99.0;
          let d3 = 99.0;
          for (let oy = -1; oy <= 1; oy++) {
            const ccy = cy + oy;
            const ny = ((ccy % gridN) + gridN) % gridN;
            const shiftY = ccy - ny;
            for (let ox = -1; ox <= 1; ox++) {
              const ccx = cx + ox;
              const nx = ((ccx % gridN) + gridN) % gridN;
              const nIdx = ny * gridN + nx;
              const dx = sx - (ptsX[nIdx] + (ccx - nx));
              const dy = sy - (ptsY[nIdx] + shiftY);
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < d1) {
                d3 = d2;
                d2 = d1;
                d1 = dist;
              } else if (dist < d2) {
                d3 = d2;
                d2 = dist;
              } else if (dist < d3) {
                d3 = dist;
              }
            }
          }

          const ridge = d2 - d1;
          const vertex = d3 - d1;
          const softGlow = Math.exp(-ridge * 5.8);
          const filament = Math.exp(-ridge * 19.5);
          const star = Math.exp(-vertex * 12.0);
          const lum = Math.min(1, softGlow * 0.30 + filament * 0.62 + star * 0.34);
          const coreMix = Math.min(1, filament * 0.85 + star * 0.55);

          const o = (py * w + px) * 4;
          data[o] = Math.round(184 + coreMix * 71);
          data[o + 1] = Math.round(244 + coreMix * 11);
          data[o + 2] = 255;
          data[o + 3] = Math.round(lum * 246);
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    this.causticTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      bakeVoronoiCausticWeb(ctx, w, h, 5, 1.37, 0.036);
    }, { repeat: true });
    this.causticTex.repeat.set(1, 1);

    this.causticTex2 = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      bakeVoronoiCausticWeb(ctx, w, h, 4, 4.82, 0.042);
    }, { repeat: true });
    this.causticTex2.repeat.set(1.34, 1.34);

    const causticInR = 17.0;
    const causticOutR = 96.0;
    const causticGeo = new THREE.RingGeometry(causticInR, causticOutR, 128, 72);
    causticGeo.rotateX(-Math.PI / 2);
    const cPos = causticGeo.attributes.position;
    const cUv = causticGeo.attributes.uv;
    const cColors = new Float32Array(cPos.count * 3);
    for (let i = 0; i < cPos.count; i++) {
      const cx = cPos.getX(i);
      const cz = cPos.getZ(i);
      const gy = this.getGroundHeight(cx, cz);
      // 해저 경사면에서 terrainMesh 삼각형이 윤슬 그물망을 파고들어 가리지 않도록 충분한 여유 높이(+0.14m) 확보
      cPos.setY(i, gy + 0.14);
      if (cUv) {
        cUv.setXY(i, cx * 0.088, cz * 0.088);
      }
      const r = Math.hypot(cx, cz);
      const depthBelow = Math.max(0, -gy);
      const shoreT = Math.max(0, Math.min(1, (depthBelow - 0.25) / 1.15));
      const shoreFade = shoreT * shoreT * (3 - 2 * shoreT);
      const outerT = Math.max(0, Math.min(1, (causticOutR - r) / 18.0));
      const outerFade = outerT * outerT * (3 - 2 * outerT);
      const depthFade = Math.max(0.24, Math.min(1, 1.0 - Math.max(0, depthBelow - 3.0) / 34.0));
      const fade = shoreFade * outerFade * depthFade;
      cColors[i * 3] = fade;
      cColors[i * 3 + 1] = fade;
      cColors[i * 3 + 2] = fade;
    }
    causticGeo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));

    this.causticFloorMat = new THREE.MeshBasicMaterial({
      map: this.causticTex,
      color: 0xdffaff,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide
    });
    this.causticFloorMesh = new THREE.Mesh(causticGeo, this.causticFloorMat);
    this.causticFloorMesh.renderOrder = 1;
    this.causticFloorMesh.visible = true;
    this.scene.add(this.causticFloorMesh);

    this.causticFloorMat2 = new THREE.MeshBasicMaterial({
      map: this.causticTex2,
      color: 0xb8f4ff,
      vertexColors: true,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide
    });
    this.causticFloorMesh2 = new THREE.Mesh(causticGeo, this.causticFloorMat2);
    this.causticFloorMesh2.position.y = 0.02;
    this.causticFloorMesh2.renderOrder = 1;
    this.causticFloorMesh2.visible = true;
    this.scene.add(this.causticFloorMesh2);
  }

  syncUnderwaterBoundaryColor(bgCol, isUnderwater = false) {
    const uwVal = isUnderwater ? 1.0 : 0.0;
    if (this._terrainBoundaryUniforms) {
      this._terrainBoundaryUniforms.uIsUnderwater.value = uwVal;
    }
    if (this._waterBoundaryUniforms) {
      this._waterBoundaryUniforms.uIsUnderwater.value = uwVal;
    }
  }

  // 단조로운 민무늬 모래가 아니라, 바람이 빚은 모래결·파도 물자국·고운 조개조각과 산호모래 알갱이가 느껴지는 해변 디테일 레이어!
  _buildIslandSandDetails() {
    const THREE = window.THREE;
    const sandGroup = new THREE.Group();
    this.beachSandDetailGroup = sandGroup;

    // 1) 해변 지형 곡면을 그대로 감싸며 바람 물결(Wind Ripple)과 물가 윤기 띠를 그려주는 전용 샌드바 디테일 맵
    const sandbarDetailTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = w * 0.49;

      // 1-A) 마른 백사장 위로 부드럽게 퍼지는 금빛·조개크림 사구 음영 패치 (인위적인 과녁 동심원 완전 배제!)
      for (let p = 0; p < 28; p++) {
        const pa = p * 2.39996 + 0.5;
        const pr = Math.sqrt((p + 0.5) / 28) * maxR * 0.78;
        const px = cx + Math.cos(pa) * pr;
        const py = cy + Math.sin(pa) * pr;
        const rad = 28 + (p % 4) * 14;
        const gPatch = ctx.createRadialGradient(px, py, 2, px, py, rad);
        if (p % 2 === 0) {
          gPatch.addColorStop(0.0, 'rgba(255, 252, 244, 0.22)');
          gPatch.addColorStop(1.0, 'rgba(255, 252, 244, 0.0)');
        } else {
          gPatch.addColorStop(0.0, 'rgba(226, 192, 145, 0.16)');
          gPatch.addColorStop(1.0, 'rgba(226, 192, 145, 0.0)');
        }
        ctx.fillStyle = gPatch;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 1-B) 파도가 실제로 닿는 해안선 물가 가장자리(ratio 0.89, 0.94)에만 은은하게 남는 물거품 모래 흔적 2줄
      [0.89, 0.94].forEach((ratio, idx) => {
        const rad = maxR * ratio;
        ctx.beginPath();
        for (let s = 0; s <= 96; s++) {
          const a = (s / 96) * Math.PI * 2;
          const coastMatch = -(Math.sin(a * 3 + 0.4) * 0.025 + Math.cos(a * 4 - 0.6) * 0.015) * maxR;
          const wave = Math.sin(a * 7 + idx * 1.6) * 2.6 + Math.cos(a * 5 - idx * 1.1) * 1.8;
          const rr = rad + coastMatch + wave;
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = idx === 0 ? 'rgba(232, 204, 166, 0.22)' : 'rgba(255, 252, 246, 0.30)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      });

      // 1-C) 해풍을 따라 자연스럽게 결이 난 잔잔한 바람 모래결(Wind-combed sand ripples)
      for (let i = 0; i < 180; i++) {
        const h1 = Math.sin(i * 91.7 + 13.1) * 43758.5453;
        const h2 = Math.sin(i * 217.3 + 47.9) * 24634.6345;
        const u1 = h1 - Math.floor(h1);
        const u2 = h2 - Math.floor(h2);
        const a = u1 * Math.PI * 2;
        const r = Math.sqrt(u2) * maxR * 0.86;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        const len = 12 + (i % 5) * 5;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(218, 184, 138, 0.18)' : 'rgba(255, 253, 246, 0.24)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(px - len * 0.5, py - 1.8);
        ctx.quadraticCurveTo(px, py + (i % 2 === 0 ? 2.6 : -2.6), px + len * 0.5, py + 1.6);
        ctx.stroke();
      }

      // 햇빛을 받아 반짝이는 미세 조개조각·산호모래·호박빛 모래알 점묘 디테일
      const speckPalette = [
        'rgba(255, 253, 248, 0.62)',
        'rgba(255, 214, 224, 0.46)',
        'rgba(206, 164, 116, 0.42)',
        'rgba(242, 212, 172, 0.48)'
      ];
      for (let s = 0; s < 520; s++) {
        const h1 = Math.sin(s * 127.1 + 7.3) * 43758.5453;
        const h2 = Math.sin(s * 311.7 + 19.7) * 24634.6345;
        const u1 = h1 - Math.floor(h1);
        const u2 = h2 - Math.floor(h2);
        const a = u1 * Math.PI * 2;
        const r = Math.sqrt(u2) * maxR * 0.90;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        ctx.fillStyle = speckPalette[s % speckPalette.length];
        ctx.beginPath();
        ctx.arc(px, py, 0.8 + (s % 3) * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // 물가 가장자리에서 경계선 없이 사르르 스며들도록 방사형 소프트 알파 마스크 적용
      ctx.globalCompositeOperation = 'destination-in';
      const mask = ctx.createRadialGradient(cx, cy, maxR * 0.62, cx, cy, maxR);
      mask.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      mask.addColorStop(0.72, 'rgba(255, 255, 255, 0.85)');
      mask.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
    this._beachSandbarDetailTex = sandbarDetailTex;

    const capRadius = 19.25;
    const capGeo = new THREE.RingGeometry(0.06, capRadius, 84, 22);
    capGeo.rotateX(-Math.PI / 2);
    const capPos = capGeo.attributes.position;
    const capUv = capGeo.attributes.uv;
    for (let i = 0; i < capPos.count; i++) {
      const vx = capPos.getX(i);
      const vz = capPos.getZ(i);
      const vy = this.getGroundHeight(vx, vz);
      capPos.setY(i, vy + 0.012);
      if (capUv) {
        capUv.setXY(i, vx / (capRadius * 2) + 0.5, vz / (capRadius * 2) + 0.5);
      }
    }
    capGeo.computeVertexNormals();

    const capMesh = new THREE.Mesh(
      capGeo,
      new THREE.MeshBasicMaterial({
        map: sandbarDetailTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2
      })
    );
    sandGroup.add(capMesh);

    // 2) 모래사장 곳곳에 소박하게 흩뿌려진 낮은 모래 바람언덕(Micro Sand Drift) & 꼬마 조개조각·해안 조약돌 디테일 40곳!
    const sandDriftMat = this._makeSoftMat('#f6e4c4', { roughness: 0.90 });
    const shellSpeckPink = this._makeSoftMat('#ffd6e0', { roughness: 0.48 });
    const shellSpeckCream = this._makeSoftMat('#fffaf0', { roughness: 0.46 });
    const pebbleSandMat = this._makeSoftMat('#dec6a4', { roughness: 0.84 });

    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996 + 0.37;
      const r = 4.2 + ((i * 7) % 19) * 0.72;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      // 중앙 스폰 지점과 동남쪽 온천 돌다리 동선은 깔끔하게 비워둠
      if (Math.hypot(sx, sz - 14.5) < 2.2) continue;
      if (sx > 8.5 && sz > 8.5 && Math.abs(sx - sz) < 4.2) continue;
      const sy = this.getGroundHeight(sx, sz);
      if (sy < 0.08) continue;

      if (i % 3 === 0) {
        // 바람에 낮게 쌓인 부드러운 모래 물결 둔덕
        const drift = new THREE.Mesh(this._geos.coralDome, sandDriftMat);
        drift.scale.set(0.95 + (i % 3) * 0.28, 0.055 + (i % 2) * 0.02, 0.48 + (i % 2) * 0.16);
        drift.position.set(sx, sy - 0.012, sz);
        drift.rotation.y = a + 0.65;
        sandGroup.add(drift);
      }

      // 모래알 사이에 반쯤 묻힌 아기자기한 꼬마 조개껍질 조각과 고운 조약돌
      const speckCount = 2 + (i % 2);
      for (let k = 0; k < speckCount; k++) {
        const ka = a + k * 2.1;
        const kr = 0.16 + k * 0.18;
        const px = sx + Math.cos(ka) * kr;
        const pz = sz + Math.sin(ka) * kr;
        const py = this.getGroundHeight(px, pz);
        const matChoice = (i + k) % 3 === 0 ? shellSpeckPink : ((i + k) % 3 === 1 ? shellSpeckCream : pebbleSandMat);
        const bit = new THREE.Mesh(this._geos.pebbleSphere || this._geos.coralTipBulb, matChoice);
        const bSc = 0.045 + ((i + k) % 3) * 0.018;
        bit.scale.set(bSc * 1.35, bSc * 0.48, bSc * 1.12);
        bit.position.set(px, py + 0.008, pz);
        bit.rotation.y = ka;
        sandGroup.add(bit);
      }
    }

    this.publicSpaceGroup.add(sandGroup);
  }

  _buildWaterSurface() {
    const THREE = window.THREE;
    // 물섬의 파스텔 3D 그래픽 톤과 조화를 이루면서도 물결 마루·골의 일렁임이 또렷하게 보이는 에메랄드 해수면 텍스처
    this.waterTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const tv = (py / h) * twoPi;
        for (let px = 0; px < w; px++) {
          const tu = (px / w) * twoPi;
          const warp = Math.sin(tu + tv * 0.5) * 0.68 + Math.cos(tu * 2 - tv) * 0.32;
          const swellA = Math.sin(tv * 2 + warp + 0.4) * 0.50;
          const swellB = Math.cos(tu * 2 + tv * 2 - warp * 0.55) * 0.46;
          const swellC = Math.sin(tu * 3 - tv * 2 + warp * 0.7) * 0.30;
          const t = Math.max(0, Math.min(1, 0.5 + 0.40 * (swellA + swellB + swellC * 0.5)));
          const crest = Math.pow(Math.max(0, t), 2.2);
          const ridge = Math.pow(Math.max(0, 1.0 - Math.abs(swellA - swellB) * 1.25), 2.4);

          const o = (py * w + px) * 4;
          data[o] = Math.min(236, Math.round(74 + t * 86 + crest * 38 + ridge * 24));
          data[o + 1] = Math.min(248, Math.round(188 + t * 38 + crest * 14 + ridge * 8));
          data[o + 2] = Math.min(252, Math.round(212 + t * 26 + crest * 8 + ridge * 6));
          data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: true });
    this.waterTex.repeat.set(7, 7);

    // 2차 보조 물결: 1차 물결과 교차하며 찰랑이는 파스텔 민트·아쿠아 물결 리본이 살아나도록 베이크
    this.waterTex2 = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const tv = (py / h) * twoPi;
        for (let px = 0; px < w; px++) {
          const tu = (px / w) * twoPi;
          const ribbon1 = 0.5 + 0.5 * Math.sin(tv * 3 + Math.sin(tu * 2) * 0.90);
          const ribbon2 = 0.5 + 0.5 * Math.cos(tu * 3 - Math.cos(tv * 2) * 0.85);
          const cell = Math.pow(Math.max(0, 1.0 - Math.abs(ribbon1 - ribbon2) * 1.45), 2.2);
          const combined = 0.44 * Math.pow(ribbon1, 2.0) + 0.36 * Math.pow(ribbon2, 2.1) + 0.48 * cell;

          const o = (py * w + px) * 4;
          data[o] = 178;
          data[o + 1] = 244;
          data[o + 2] = 250;
          data[o + 3] = Math.round(Math.min(1, combined * 1.28) * 182);
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: true });
    this.waterTex2.repeat.set(8, 8);

    // 반지름 216m 고밀도(84x84) 원형 입체 해수면 격자 + 실시간 해석적 파동 법선(Analytic Wave Normals) 사전 메타 캐싱!
    const waterDiskR = 216;
    const waterGeo = new THREE.PlaneGeometry(waterDiskR * 2, waterDiskR * 2, 84, 84);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    this._waterOrigXZ = new Float32Array(wPos.count * 2);
    // [wx, wz, rPhase, shoalPub, blendPub, shoalSanc, blendSanc, ux, uz] 9채널 사전 캐싱
    this._waterVertMeta = new Float32Array(wPos.count * 9);
    for (let i = 0; i < wPos.count; i++) {
      const wu = wPos.getX(i) / waterDiskR;
      const wv = wPos.getZ(i) / waterDiskR;
      const wx = wu * Math.sqrt(Math.max(0, 1 - wv * wv * 0.5)) * waterDiskR;
      const wz = wv * Math.sqrt(Math.max(0, 1 - wu * wu * 0.5)) * waterDiskR;
      wPos.setX(i, wx);
      wPos.setZ(i, wz);
      this._waterOrigXZ[i * 2] = wx;
      this._waterOrigXZ[i * 2 + 1] = wz;

      const rDist = Math.hypot(wx, wz);
      const invR = rDist > 0.01 ? (0.44 / rDist) : 0;
      const dampPub = Math.min(1, Math.abs(rDist - 19.3) / 3.2);
      const shoalPub = Math.exp(-Math.max(0, rDist - 20.8) * 0.042) * 0.135;
      const dampSanc = Math.min(1, Math.abs(rDist - 9.23) / 3.0);
      const shoalSanc = Math.exp(-Math.max(0, rDist - 10.45) * 0.042) * 0.135;
      const base = i * 9;
      this._waterVertMeta[base] = wx;
      this._waterVertMeta[base + 1] = wz;
      this._waterVertMeta[base + 2] = rDist * 0.44;
      this._waterVertMeta[base + 3] = shoalPub;
      this._waterVertMeta[base + 4] = 0.38 + 0.62 * dampPub;
      this._waterVertMeta[base + 5] = shoalSanc;
      this._waterVertMeta[base + 6] = 0.38 + 0.62 * dampSanc;
      this._waterVertMeta[base + 7] = wx * invR;
      this._waterVertMeta[base + 8] = wz * invR;
    }

    this._waterBoundaryUniforms = {
      uIsUnderwater: { value: 0.0 },
      uSpaceMode: { value: 0.0 },
      uTime: { value: 0.0 },
      uMood: { value: 0.0 }
    };
    const waterBoundaryUniforms = this._waterBoundaryUniforms;

    const waterMat = new THREE.MeshPhongMaterial({
      color: new THREE.Color('#28bed0'),
      emissive: new THREE.Color('#126c82'),
      emissiveIntensity: 0.20,
      specular: new THREE.Color('#c6f6fa'),
      shininess: 72,
      map: this.waterTex,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
      depthWrite: false,
      dithering: true
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uIsUnderwater = waterBoundaryUniforms.uIsUnderwater;
      shader.uniforms.uSpaceMode = waterBoundaryUniforms.uSpaceMode;
      shader.uniforms.uTime = waterBoundaryUniforms.uTime;
      shader.uniforms.uMood = waterBoundaryUniforms.uMood;
      shader.vertexShader =
        'varying vec2 vWaterXZ;\nvarying float vWaterCamDist;\nvarying float vWaveH;\nvarying vec2 vWaveSlope;\nvarying vec3 vWaterWorldPos;\n' +
        shader.vertexShader
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n  vWaterXZ = position.xz;\n  vWaveH = position.y;\n  vWaveSlope = normal.xz;'
          )
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\n  vWaterCamDist = -mvPosition.z;\n  vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
          );
      shader.fragmentShader =
        'uniform float uIsUnderwater;\nuniform float uSpaceMode;\nuniform float uTime;\nuniform float uMood;\nvarying vec2 vWaterXZ;\nvarying float vWaterCamDist;\nvarying float vWaveH;\nvarying vec2 vWaveSlope;\nvarying vec3 vWaterWorldPos;\n' +
        shader.fragmentShader.replace(
          '#include <fog_fragment>',
          [
            '// 물섬 파스텔 그래픽 톤을 해치지 않으면서도 물 위·물 아래 어디서나 파도와 물결이 생동감 있게 일렁이는 셰이딩',
            'vec2 uvA = vWaterXZ * 0.23 + vec2(uTime * 0.42, uTime * 0.28);',
            'vec2 uvB = vWaterXZ * 0.30 + vec2(-uTime * 0.36, uTime * 0.32);',
            'float wA = sin(uvA.x * 2.5 + sin(uvA.y * 2.1 + uTime * 0.68)) * cos(uvA.y * 2.3 - cos(uvA.x * 1.9 - uTime * 0.58));',
            'float wB = sin(uvB.x * 2.9 - sin(uvB.y * 2.4 - uTime * 0.64)) * cos(uvB.y * 2.7 + cos(uvB.x * 2.2 + uTime * 0.74));',
            'float wC = sin((vWaterXZ.x * 0.44 - vWaterXZ.y * 0.36) + uTime * 1.65 + wA * 1.15);',
            'float waveMix = (wA + wB) * 0.5;',
            'float swellBand = smoothstep(-0.42, 0.52, waveMix);',
            'float rippleRibbon = smoothstep(0.40, 0.88, 1.0 - abs(wA - wB) * 0.92);',
            'float shimmerWave = smoothstep(0.24, 0.86, 0.5 + 0.5 * wC);',
            'float crestFactor = smoothstep(-0.15, 0.20, vWaveH + waveMix * 0.08);',
            'float slopeEnergy = clamp(length(vWaveSlope * 2.1), 0.0, 1.0);',
            'float nearDetailFade = 1.0 - smoothstep(34.0, 115.0, vWaterCamDist);',
            'if (uIsUnderwater > 0.5) {',
            '  vec3 toSurf = normalize(vWaterWorldPos - cameraPosition);',
            '  float upAlign = smoothstep(0.10, 0.78, max(0.0, toSurf.y));',
            '  vec3 underTroughCol = uMood > 1.5 ? vec3(0.03, 0.12, 0.25) : (uMood > 0.5 ? vec3(0.18, 0.52, 0.66) : vec3(0.14, 0.58, 0.72));',
            '  vec3 underCrestCol = uMood > 1.5 ? vec3(0.10, 0.28, 0.48) : (uMood > 0.5 ? vec3(0.42, 0.80, 0.86) : vec3(0.42, 0.88, 0.92));',
            '  vec3 underSunlightCol = uMood > 1.5 ? vec3(0.32, 0.58, 0.82) : (uMood > 0.5 ? vec3(0.92, 0.86, 0.76) : vec3(0.74, 0.96, 0.95));',
            '  float waveWavelet = clamp(crestFactor * 0.52 + swellBand * 0.30 + slopeEnergy * 0.26, 0.0, 1.0);',
            '  vec3 underCol = mix(underTroughCol, underCrestCol, waveWavelet);',
            '  float ribbonLight = clamp((rippleRibbon * 0.54 + shimmerWave * 0.28 * crestFactor) * (0.45 + upAlign * 0.55) + upAlign * 0.24, 0.0, 0.78);',
            '  underCol = mix(underCol, underSunlightCol, ribbonLight);',
            '  gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, underCol, 0.68), vec3(0.0), vec3(0.92));',
            '  gl_FragColor.a = clamp(0.50 + crestFactor * 0.12 + rippleRibbon * 0.09 + upAlign * 0.06, 0.46, 0.74);',
            '} else {',
            '  vec3 troughCol = uMood > 1.5 ? vec3(0.03, 0.11, 0.24) : (uMood > 0.5 ? vec3(0.18, 0.58, 0.70) : vec3(0.14, 0.67, 0.77));',
            '  vec3 crestCol = uMood > 1.5 ? vec3(0.09, 0.26, 0.46) : (uMood > 0.5 ? vec3(0.52, 0.84, 0.88) : vec3(0.48, 0.90, 0.93));',
            '  vec3 rippleCol = uMood > 1.5 ? vec3(0.36, 0.62, 0.88) : (uMood > 0.5 ? vec3(0.90, 0.86, 0.76) : vec3(0.75, 0.96, 0.95));',
            '  float topWaveFactor = clamp(crestFactor * 0.54 + swellBand * 0.28 + slopeEnergy * 0.24, 0.0, 1.0);',
            '  vec3 topCol = mix(troughCol, crestCol, topWaveFactor);',
            '  float topRibbon = clamp((rippleRibbon * 0.48 + shimmerWave * 0.24 * crestFactor) * nearDetailFade, 0.0, 0.65);',
            '  topCol = mix(topCol, rippleCol, topRibbon);',
            '  gl_FragColor.rgb = clamp(mix(gl_FragColor.rgb, topCol, 0.58), vec3(0.0), vec3(0.92));',
            '  gl_FragColor.a = clamp(0.46 + crestFactor * 0.10 + rippleRibbon * 0.08 * nearDetailFade, 0.44, 0.66);',
            '}',
            'float wR = length(vWaterXZ);',
            'float wAng = atan(vWaterXZ.y, vWaterXZ.x);',
            'float shoreAlpha = 1.0;',
            'float shoreFoamBoost = 0.0;',
            'if (uSpaceMode < 1.5) {',
            '  float shoreEdgeR = 0.0;',
            '  float shoreSpan = 1.0;',
            '  float rMapped = wR;',
            '  float angFreq = 38.0;',
            '  if (uSpaceMode < 0.5) {',
            '    float cWave = sin(wAng * 3.0) * 0.85 + cos(wAng * 5.0 - 0.8) * 0.42;',
            '    rMapped = wR + cWave;',
            '    shoreEdgeR = 19.06;',
            '    shoreSpan = 4.15;',
            '    shoreAlpha = smoothstep(19.06, 23.10, rMapped);',
            '  } else {',
            '    float cvWave = sin(wAng * 3.0 + 0.5) * 0.31 + cos(wAng * 4.0 - 0.4) * 0.18;',
            '    rMapped = wR + cvWave;',
            '    shoreEdgeR = 9.00;',
            '    shoreSpan = 2.25;',
            '    angFreq = 22.0;',
            '    shoreAlpha = smoothstep(9.00, 11.10, rMapped);',
            '  }',
            '  if (uIsUnderwater < 0.5) {',
            '    float swashSurge = sin(uTime * 1.32 + sin(wAng * 3.0) * 0.75) * 0.085;',
            '    float sNorm = (rMapped - shoreEdgeR) / shoreSpan + swashSurge;',
            '    if (sNorm > -0.02 && sNorm < 1.08) {',
            '      float scallop = sin(wAng * angFreq + uTime * 1.15 + wA * 1.8) * 0.032 + cos(wAng * (angFreq * 0.62) - uTime * 0.92) * 0.022;',
            '      float sPos = sNorm + scallop;',
            '      float leadFoam = smoothstep(0.01, 0.08, sPos) * (1.0 - smoothstep(0.11, 0.29, sPos));',
            '      float trailWave = fract(sPos * 1.85 + uTime * 0.26);',
            '      float secondBand = smoothstep(0.18, 0.34, sPos) * (1.0 - smoothstep(0.46, 0.84, sPos)) * smoothstep(0.54, 0.88, sin(trailWave * 6.28318));',
            '      float laceWeb = 0.62 + 0.38 * smoothstep(-0.25, 0.65, sin(wAng * (angFreq * 1.45) - uTime * 1.5) * cos(sPos * 24.0 + uTime * 2.1));',
            '      float foamMask = clamp((leadFoam * 0.92 + secondBand * 0.56 * laceWeb) * nearDetailFade, 0.0, 0.92);',
            '      vec3 foamCol = uMood > 1.5 ? vec3(0.68, 0.93, 1.0) : (uMood > 0.5 ? vec3(1.0, 0.94, 0.88) : vec3(0.97, 0.996, 1.0));',
            '      gl_FragColor.rgb = mix(gl_FragColor.rgb, foamCol, foamMask * 0.86);',
            '      shoreFoamBoost = foamMask * 0.76;',
            '    }',
            '  }',
            '}',
            '#include <fog_fragment>',
            'float rimInner = mix(154.0, 78.0, uIsUnderwater);',
            'float rimOuter = mix(213.0, 136.0, uIsUnderwater);',
            'float outerAlpha = 1.0 - smoothstep(rimInner, rimOuter, wR);',
            'float camNearFade = smoothstep(0.32, 1.45, vWaterCamDist);',
            'gl_FragColor.a = clamp(gl_FragColor.a * shoreAlpha + shoreFoamBoost, 0.0, 0.92) * outerAlpha * camNearFade;'
          ].join('\n')
        );
    };

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = this.WATER_LEVEL;
    this.waterMesh.renderOrder = 6;
    this.scene.add(this.waterMesh);

    // 원형 점박이 없이 잔물결 능선을 따라 부드럽게 흘러내리는 연속 '바다 윤슬 길(Sun/Moon Shimmer Path)'!
    this.sunPathTex = window.Game.createBakedTexture(256, 512, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let py = 0; py < h; py++) {
        const v = py / h;
        const envV = Math.sin(Math.min(1, v * 1.05) * Math.PI);
        const waveShift = Math.sin(py * 0.14) * 0.06 + Math.cos(py * 0.05) * 0.04;
        const halfSpread = 0.14 + v * 0.26;
        const ripple = 0.76 + 0.24 * Math.sin(py * 0.32 + Math.cos(py * 0.09) * 1.5);
        for (let px = 0; px < w; px++) {
          const u = (px / w) - 0.5 - waveShift;
          const normX = Math.abs(u) / Math.max(0.06, halfSpread);
          if (normX >= 1.0) continue;
          const falloffX = Math.pow(1.0 - normX * normX, 2.2);
          const alpha = Math.min(0.72, envV * falloffX * ripple * 0.58);
          const o = (py * w + px) * 4;
          data[o] = 255;
          data[o + 1] = 251;
          data[o + 2] = 232;
          data[o + 3] = Math.round(alpha * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
    });

    this.sunPathGroup = new THREE.Group();
    const sunPathGeo = new THREE.PlaneGeometry(34, 148, 1, 1);
    sunPathGeo.rotateX(-Math.PI / 2);
    sunPathGeo.translate(0, 0, -96);
    this.sunPathMat = new THREE.MeshBasicMaterial({
      map: this.sunPathTex,
      color: new THREE.Color('#fff9de'),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      fog: false
    });
    this.sunPathMesh = new THREE.Mesh(sunPathGeo, this.sunPathMat);
    this.sunPathMesh.renderOrder = 7;
    this.sunPathGroup.position.y = this.WATER_LEVEL + 0.035;
    this.sunPathGroup.add(this.sunPathMesh);
    this.scene.add(this.sunPathGroup);

    // 물 밖에서 앞바다 여울~산호초 대역은 맑은 에메랄드빛으로 비쳐 보이고, 중·원거리 바다는 청량한 터콰이즈로 이어진 뒤 수평선 끝에서 하늘과 매끄럽게 녹아드는 베일!
    const veilTex = window.Game.createBakedTexture(64, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, 'rgba(64, 206, 214, 0.00)');
      g.addColorStop(0.16, 'rgba(54, 194, 208, 0.07)');
      g.addColorStop(0.38, 'rgba(42, 178, 202, 0.20)');
      g.addColorStop(0.66, 'rgba(34, 162, 194, 0.36)');
      g.addColorStop(0.86, 'rgba(72, 192, 216, 0.20)');
      g.addColorStop(1.00, 'rgba(136, 224, 242, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const veilInR = 21.0;
    const veilOutR = 214.0;
    const veilGeo = new THREE.RingGeometry(veilInR, veilOutR, 108, 28);
    veilGeo.rotateX(-Math.PI / 2);
    const vp = veilGeo.attributes.position;
    const vuv = veilGeo.attributes.uv;
    for (let i = 0; i < vp.count; i++) {
      const vx = vp.getX(i);
      const vz = vp.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.01) {
        const ang = Math.atan2(vz, vx);
        const coastMatch = -(Math.sin(ang * 3) * 0.85 + Math.cos(ang * 5 - 0.8) * 0.42);
        const tRad = Math.max(0, Math.min(1, (r - veilInR) / (veilOutR - veilInR)));
        const nr = r + coastMatch * (1 - tRad);
        vp.setX(i, (vx / r) * nr);
        vp.setZ(i, (vz / r) * nr);
        vp.setY(i, 0);
        if (vuv) {
          vuv.setXY(i, 0.5, Math.pow(tRad, 0.78));
        }
      }
    }
    this.surfaceDepthVeilMat = new THREE.MeshBasicMaterial({
      map: veilTex,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.72,
      side: THREE.FrontSide,
      depthWrite: false
    });
    this.surfaceDepthVeilMesh = new THREE.Mesh(veilGeo, this.surfaceDepthVeilMat);
    this.surfaceDepthVeilMesh.position.y = this.WATER_LEVEL - 0.16;
    this.surfaceDepthVeilMesh.renderOrder = 4;
    this.scene.add(this.surfaceDepthVeilMesh);

    // 물 안팎에서 해수면이 찰랑거리며 일렁이는 모습이 한눈에 보이도록 돕는 연속 물결 리본 레이어
    const subWaterGeo = new THREE.CircleGeometry(212, 72);
    subWaterGeo.rotateX(-Math.PI / 2);
    this.waterSubMat = new THREE.MeshBasicMaterial({
      map: this.waterTex2,
      color: 0xd8fcff,
      transparent: true,
      opacity: 0.20,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.waterSubMat.onBeforeCompile = (shader) => {
      shader.uniforms.uIsUnderwater = waterBoundaryUniforms.uIsUnderwater;
      shader.uniforms.uSpaceMode = waterBoundaryUniforms.uSpaceMode;
      shader.vertexShader = 'varying vec2 vSubWaterXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vSubWaterXZ = position.xz;'
      );
      shader.fragmentShader = 'uniform float uIsUnderwater;\nuniform float uSpaceMode;\nvarying vec2 vSubWaterXZ;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        float swR = length(vSubWaterXZ);
        float swAng = atan(vSubWaterXZ.y, vSubWaterXZ.x);
        float swShore = 1.0;
        if (uIsUnderwater < 0.5 && uSpaceMode < 1.5) {
          if (uSpaceMode < 0.5) {
            swShore = smoothstep(19.4, 24.0, swR + sin(swAng * 3.0) * 0.85 + cos(swAng * 5.0 - 0.8) * 0.42);
          } else {
            swShore = smoothstep(9.23, 11.50, swR + sin(swAng * 3.0 + 0.5) * 0.31 + cos(swAng * 4.0 - 0.4) * 0.18);
          }
        }
        float swOuter = 1.0 - smoothstep(mix(148.0, 74.0, uIsUnderwater), mix(208.0, 128.0, uIsUnderwater), swR);
        gl_FragColor.a *= swShore * swOuter;`
      );
    };
    this.waterSubMesh = new THREE.Mesh(subWaterGeo, this.waterSubMat);
    this.waterSubMesh.position.y = this.WATER_LEVEL - 0.02;
    this.waterSubMesh.renderOrder = 5;
    this.scene.add(this.waterSubMesh);

    // 바닷속에서 위쪽 해수면을 올려다볼 때 하얗게 튀지 않으면서도 물결이 신비롭게 일렁이는 파스텔 수중 빛창(Snell's Window)
    const sunWinTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const halfW = w * 0.5;
      const halfH = h * 0.5;
      for (let py = 0; py < h; py++) {
        const ny = (py - halfH) / halfH;
        for (let px = 0; px < w; px++) {
          const nx = (px - halfW) / halfW;
          const r = Math.sqrt(nx * nx + ny * ny);
          const o = (py * w + px) * 4;
          if (r >= 0.98) {
            data[o + 3] = 0;
            continue;
          }
          const ripple =
            0.5 +
            0.20 * Math.sin(nx * 7.5 + ny * 5.5 + 0.5) +
            0.18 * Math.cos(nx * 5.8 - ny * 8.4 - 0.8) +
            0.14 * Math.sin(-nx * 9.2 + ny * 4.2 + 1.5);
          const radialMask = Math.pow(Math.max(0, 1 - r / 0.98), 1.95);
          const coreGlow = Math.exp(-r * r * 4.2);
          const dapple = Math.pow(Math.max(0, ripple), 1.9) * 0.34;
          const alpha = Math.min(1, radialMask * (0.38 + coreGlow * 0.38 + dapple));

          data[o] = Math.min(228, Math.round(116 + coreGlow * 68 + dapple * 42));
          data[o + 1] = Math.min(248, Math.round(224 + coreGlow * 18 + dapple * 8));
          data[o + 2] = 250;
          data[o + 3] = Math.round(alpha * 192);
        }
      }
      ctx.putImageData(img, 0, 0);
    });
    const sunWinGeo = new THREE.CircleGeometry(64, 52);
    sunWinGeo.rotateX(Math.PI / 2);
    const sunWinMat = new THREE.MeshBasicMaterial({
      map: sunWinTex,
      color: new THREE.Color('#92f2f8'),
      transparent: true,
      opacity: 0.36,
      side: THREE.FrontSide,
      depthWrite: false
    });
    sunWinMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterBoundaryUniforms.uTime;
      shader.vertexShader =
        'varying vec2 vSunWinUv;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vSunWinUv = uv * 2.0 - 1.0;'
        );
      shader.fragmentShader =
        'uniform float uTime;\nvarying vec2 vSunWinUv;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            'float swR = length(vSunWinUv);',
            'float swW1 = sin(vSunWinUv.x * 7.2 + vSunWinUv.y * 5.4 + uTime * 1.65) * cos(vSunWinUv.y * 6.8 - vSunWinUv.x * 4.8 - uTime * 1.35);',
            'float swW2 = sin(vSunWinUv.x * 9.6 - vSunWinUv.y * 7.8 - uTime * 1.45);',
            'float swBand = smoothstep(0.28, 0.86, 0.5 + 0.35 * swW1 + 0.25 * swW2);',
            'float swRing = smoothstep(0.35, 0.85, 0.5 + 0.5 * sin(swR * 12.0 - uTime * 1.85 + swW1 * 1.4)) * (1.0 - smoothstep(0.62, 0.96, swR));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.97, 0.96), clamp(swBand * 0.36 + swRing * 0.28, 0.0, 0.55));',
            'diffuseColor.a *= (0.76 + swBand * 0.32 + swRing * 0.26);'
          ].join('\n')
        );
    };
    this.sunWindowMesh = new THREE.Mesh(sunWinGeo, sunWinMat);
    this.sunWindowMesh.position.y = this.WATER_LEVEL - 0.04;
    this.sunWindowMesh.visible = false;
    this.scene.add(this.sunWindowMesh);

    // 해안선을 따라 인위적인 하늘색 띠 절단선 없이 하얀 물거품 레이스만 모래와 물결 사이에 부드럽게 스며드는 해안 파도 텍스처!
    this.shoreWaveTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const foamN = 7;
      const fPtsX = new Float32Array(foamN * foamN);
      const fPtsY = new Float32Array(foamN * foamN);
      for (let gy = 0; gy < foamN; gy++) {
        for (let gx = 0; gx < foamN; gx++) {
          const idx = gy * foamN + gx;
          const h1 = Math.sin(gx * 91.7 + gy * 241.3 + 19.1) * 43758.5453;
          const h2 = Math.sin(gx * 197.9 + gy * 139.7 + 53.7) * 43758.5453;
          fPtsX[idx] = gx + 0.15 + (h1 - Math.floor(h1)) * 0.70;
          fPtsY[idx] = gy + 0.15 + (h2 - Math.floor(h2)) * 0.70;
        }
      }

      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      const smooth01 = (a, b, x) => {
        const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
      for (let py = 0; py < h; py++) {
        const v = py / (h - 1);
        for (let px = 0; px < w; px++) {
          const u = px / w;
          const tu = u * twoPi;
          const o = (py * w + px) * 4;

          // 양 끝단(v=0 모래 안쪽, v=1 바다 바깥쪽) 모두 알파 0으로 완벽히 페더링하여 링 테두리 절단선을 100% 원천 제거!
          const edgeFeather = smooth01(0.03, 0.16, v) * (1.0 - smooth01(0.62, 0.96, v));
          if (edgeFeather <= 0.001) {
            data[o + 3] = 0;
            continue;
          }

          const front =
            0.16 +
            Math.sin(tu * 2 + 0.5) * 0.032 +
            Math.cos(tu * 5 - 0.9) * 0.018 +
            Math.sin(tu * 9 + 1.7) * 0.009;

          if (v < front - 0.055) {
            data[o + 3] = 0;
            continue;
          }

          const lipRise = smooth01(front - 0.055, front + 0.025, v);
          const crestDist = Math.max(0, v - front);
          const mainCrest = Math.exp(-crestDist * 14.0) * lipRise;

          let uw = u + Math.sin(v * twoPi * 1.3 + tu) * 0.024;
          let vw = (v * 1.10) % 1.0;
          uw -= Math.floor(uw);
          vw -= Math.floor(vw);
          const sx = uw * foamN;
          const sy = vw * foamN;
          const cx = Math.floor(sx);
          const cy = Math.floor(sy);
          let d1 = 99.0;
          let d2 = 99.0;
          for (let oy = -1; oy <= 1; oy++) {
            const ccy = cy + oy;
            const ny = ((ccy % foamN) + foamN) % foamN;
            const shY = ccy - ny;
            for (let ox = -1; ox <= 1; ox++) {
              const ccx = cx + ox;
              const nx = ((ccx % foamN) + foamN) % foamN;
              const nIdx = ny * foamN + nx;
              const dx = sx - (fPtsX[nIdx] + (ccx - nx));
              const dy = sy - (fPtsY[nIdx] + shY);
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < d1) {
                d2 = d1;
                d1 = dist;
              } else if (dist < d2) {
                d2 = dist;
              }
            }
          }
          const trailEnv = Math.max(0, Math.min(1, 1 - crestDist / 0.62)) * lipRise;
          const foamLace = Math.exp(-(d2 - d1) * 15.0) * Math.pow(trailEnv, 1.25) * 0.72;
          const secondRipple =
            Math.exp(-Math.pow((crestDist - 0.20 - Math.cos(tu * 4 + 0.8) * 0.018) * 15.0, 2)) * 0.34 * lipRise;

          const foamStrength = Math.min(1, mainCrest * 0.92 + foamLace * 0.78 + secondRipple * 0.62);
          const alpha = foamStrength * edgeFeather;

          data[o] = Math.round(234 + Math.min(1, foamStrength) * 21);
          data[o + 1] = Math.round(249 + Math.min(1, foamStrength) * 6);
          data[o + 2] = 255;
          data[o + 3] = Math.round(alpha * 228);
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: false });
    this.shoreWaveTex.wrapS = THREE.RepeatWrapping;
    this.shoreWaveTex.wrapT = THREE.ClampToEdgeWrapping;
    this.shoreWaveTex.needsUpdate = true;

    const makeOrganicShoreWaveGeo = (rIn, rOut, lobeSeed = 0) => {
      const segs = 120;
      const fGeo = new THREE.RingGeometry(rIn, rOut, segs, 8);
      fGeo.rotateX(-Math.PI / 2);
      const fp = fGeo.attributes.position;
      const uv = fGeo.attributes.uv;
      for (let i = 0; i < fp.count; i++) {
        const fx = fp.getX(i);
        const fz = fp.getZ(i);
        const ang = Math.atan2(fz, fx);
        const coastMatch = -(Math.sin(ang * 3) * 0.85 + Math.cos(ang * 5 - 0.8) * 0.42);
        const scallop = Math.sin(ang * 8 + lobeSeed) * 0.14 + Math.cos(ang * 13 - lobeSeed) * 0.08;
        const r = Math.hypot(fx, fz);
        if (r > 0.01) {
          const tRadial = Math.max(0, Math.min(1, (r - rIn) / Math.max(0.01, rOut - rIn)));
          const nr = r + coastMatch + scallop * (1 - tRadial * 0.6);
          const nx = (fx / r) * nr;
          const nz = (fz / r) * nr;
          const groundY = this.getGroundHeight(nx, nz);
          fp.setX(i, nx);
          fp.setZ(i, nz);
          fp.setY(i, Math.max(this.WATER_LEVEL + 0.014, groundY + 0.020));
          if (uv) {
            uv.setXY(i, (ang / (Math.PI * 2) + 0.5) * 14.0, tRadial);
          }
        }
      }
      return fGeo;
    };

    // 파도가 스르르 빠져나간 젖은 모래사장 위로 하늘빛이 은은하게 비치는 촉촉한 윤기 (양 끝단 알파 0 완전 페더링)
    const wetSheenTex = window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, 'rgba(240, 250, 255, 0.00)');
      g.addColorStop(0.28, 'rgba(232, 248, 255, 0.22)');
      g.addColorStop(0.65, 'rgba(205, 238, 250, 0.15)');
      g.addColorStop(1.00, 'rgba(205, 238, 250, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    this.wetShoreSheenMat = new THREE.MeshBasicMaterial({
      map: wetSheenTex,
      color: new THREE.Color('#eefaff'),
      transparent: true,
      opacity: 0.22,
      side: THREE.FrontSide,
      depthWrite: false
    });
    this.wetShoreSheenRing = new THREE.Mesh(makeOrganicShoreWaveGeo(18.15, 19.75, 1.1), this.wetShoreSheenMat);
    this.wetShoreSheenRing.position.y = 0.0;
    this.scene.add(this.wetShoreSheenRing);

    // 물가 경계선을 따라 잔잔히 일렁이는 흰 물거품 레이스 마루
    this.foamRing = new THREE.Mesh(
      makeOrganicShoreWaveGeo(18.75, 20.45, 0.0),
      new THREE.MeshBasicMaterial({
        map: this.shoreWaveTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.foamRing.position.y = 0.004;
    this.scene.add(this.foamRing);

    // 서로 다른 호흡과 결로 모래 해변에 자연스럽게 밀려 들어왔다 스며드는 3겹 파도 거품!
    this.shoreWaves = [];
    const waveConfigs = [
      { rIn: 18.45, rOut: 20.60, phase: 0.0, period: 6.6, seed: 0.4, maxOp: 0.58 },
      { rIn: 18.70, rOut: 20.90, phase: 2.20, period: 6.6, seed: 2.1, maxOp: 0.46 },
      { rIn: 18.95, rOut: 21.20, phase: 4.40, period: 6.6, seed: 3.9, maxOp: 0.38 }
    ];
    waveConfigs.forEach((wc, idx) => {
      const wMat = new THREE.MeshBasicMaterial({
        map: this.shoreWaveTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const wMesh = new THREE.Mesh(makeOrganicShoreWaveGeo(wc.rIn, wc.rOut, wc.seed), wMat);
      wMesh.position.y = 0.008 + idx * 0.004;
      this.scene.add(wMesh);
      this.shoreWaves.push({
        mesh: wMesh,
        mat: wMat,
        phase: wc.phase,
        period: wc.period,
        maxOp: wc.maxOp,
        idx
      });
    });
  }

  // 중앙 산책 광장 동선은 시원하게 비워두면서, 반경 약 19.3m 메인 모래섬 해변 둘레를 아늑하고 생동감 있게 꾸밈!
  _buildIslandProps() {
    const THREE = window.THREE;
    this.publicSunbeds = [];
    this.publicSunbedHitMeshes = [];
    this.mapSignpostHitMeshes = [];
    this.mapSignpostGroups = [];

    // 주인장이 편집 가능한 메인 해변 소품 그룹 & 자리 표시 링 (바위·꽃풀·파라솔·야자수·모닥불 모두 포함)
    this.mainBeachCustomGroup = new THREE.Group();
    this.publicBeachCustomGroup = this.mainBeachCustomGroup;
    this.publicSpaceGroup.add(this.mainBeachCustomGroup);
    this.placedMainBeachDecors = [];
    this.placedPublicBeachDecors = this.placedMainBeachDecors;

    if (!this._sanctPlacementRingTex) {
      this._sanctPlacementRingTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.5;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.48);
        g.addColorStop(0.0, 'rgba(255, 252, 240, 0.16)');
        g.addColorStop(0.62, 'rgba(165, 243, 235, 0.12)');
        g.addColorStop(0.80, 'rgba(255, 255, 255, 0.72)');
        g.addColorStop(0.90, 'rgba(130, 236, 224, 0.55)');
        g.addColorStop(1.0, 'rgba(130, 236, 224, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
    }
    const mbRingGeo = new THREE.PlaneGeometry(2.0, 2.0);
    mbRingGeo.rotateX(-Math.PI / 2);
    this.mainBeachPlacementRingMat = new THREE.MeshBasicMaterial({
      map: this._sanctPlacementRingTex,
      color: 0xf7fffe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.mainBeachPlacementRing = new THREE.Mesh(mbRingGeo, this.mainBeachPlacementRingMat);
    this.mainBeachPlacementRing.visible = false;
    this.publicSpaceGroup.add(this.mainBeachPlacementRing);

    this.applyDefaultMainBeachStarter(true);

    // 4) 모래 물가 곳곳의 별불가사리와 파스텔 조개껍데기는 모두 실제로 주울 수 있는(droppedShells) 인터랙티브 오브젝트로 배치됨 (_seedAndSyncBeachShells)
  }

  _createBeachPalmTree(x, z, scale = 1.0, rotY = 0, flowerHex = '#ff9ebb') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y - 0.02, z);
    g.rotation.y = rotY;
    g.scale.setScalar(scale);

    const shadow = this._createContactShadowDisc(1.65, 1.55, 0.56);
    shadow.position.set(0.32, 0.015, 0.06);
    g.add(shadow);

    // 1) 매끄럽게 휘어지며 위로 갈수록 얇아지는 일체형 곡선 야자수 줄기 (구슬 끊김 없이 자연스러운 나무 마디 결)
    if (!this._palmTrunkTex) {
      this._palmTrunkTex = window.Game.createBakedTexture(64, 256, (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#c28e5c');
        grad.addColorStop(0.5, '#d8a775');
        grad.addColorStop(1, '#ba8554');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        for (let py = 12; py < h; py += 28) {
          ctx.fillStyle = 'rgba(130, 82, 42, 0.28)';
          ctx.fillRect(0, py, w, 5);
          ctx.fillStyle = 'rgba(255, 238, 212, 0.26)';
          ctx.fillRect(0, py + 5, w, 4);
        }
      });
    }

    const trunkH = 2.22;
    const hSegs = 20;
    const rSegs = 16;
    const tPos = [];
    const tUvs = [];
    const tIdx = [];

    for (let iy = 0; iy <= hSegs; iy++) {
      const v = iy / hSegs;
      const centerX = 0.44 * v * v;
      const centerY = trunkH * v;
      const slopeAngle = Math.atan2(0.88 * v, trunkH);
      const baseR = 0.21 * (1 - v * 0.46) + (v < 0.12 ? (0.12 - v) * 0.28 : 0);
      const ringWave = Math.sin(v * Math.PI * 8.0) * 0.009;
      const rad = baseR + ringWave;

      const cosS = Math.cos(slopeAngle);
      const sinS = Math.sin(slopeAngle);

      for (let ir = 0; ir <= rSegs; ir++) {
        const u = ir / rSegs;
        const theta = u * Math.PI * 2;
        const lx = Math.cos(theta) * rad;
        const lz = Math.sin(theta) * rad;

        const wx = centerX + lx * cosS;
        const wy = centerY - lx * sinS;
        tPos.push(wx, wy, lz);
        tUvs.push(u, v);
      }
    }

    for (let iy = 0; iy < hSegs; iy++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const a = iy * (rSegs + 1) + ir;
        const b = a + rSegs + 1;
        tIdx.push(a, b, a + 1);
        tIdx.push(b, b + 1, a + 1);
      }
    }

    const trunkGeo = new THREE.BufferGeometry();
    trunkGeo.setIndex(tIdx);
    trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUvs, 2));
    trunkGeo.computeVertexNormals();

    const trunkMat = new THREE.MeshStandardMaterial({
      map: this._palmTrunkTex,
      roughness: 0.72,
      metalness: 0.02
    });
    const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    g.add(trunkMesh);

    // 밑동에 작은 해변 꽃 한 송이
    const flowerGroup = new THREE.Group();
    flowerGroup.position.set(0.22, 0.08, 0.18);
    flowerGroup.rotation.set(0.2, 0.4, -0.18);
    const petalMat = this._makeSoftMat(flowerHex, { roughness: 0.44 });
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), petalMat);
      pet.scale.set(1.25, 0.45, 0.9);
      pet.position.set(Math.cos(pa) * 0.054, 0, Math.sin(pa) * 0.054);
      pet.rotation.y = -pa;
      flowerGroup.add(pet);
    }
    const flowerCore = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), this._makeSoftMat('#ffe066', { roughness: 0.4 }));
    flowerCore.position.y = 0.012;
    flowerGroup.add(flowerCore);
    g.add(flowerGroup);

    // 2) 줄기 꼭대기 코코넛 열매와 일체형 곡면 야자 잎사귀 왕관
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0.44, trunkH - 0.02, 0);

    const cocoMat1 = this._makeSoftMat('#9e633c', { roughness: 0.62 });
    const cocoMat2 = this._makeSoftMat('#b5764a', { roughness: 0.58 });
    [
      [0.13, -0.07, 0.11, cocoMat1],
      [-0.12, -0.08, 0.12, cocoMat2],
      [0.02, -0.08, -0.14, cocoMat1]
    ].forEach(([ox, oy, oz, cMat]) => {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), cMat);
      coco.scale.set(0.95, 1.08, 0.95);
      coco.position.set(ox, oy, oz);
      coco.castShadow = true;
      crownGroup.add(coco);
    });

    // 매끄럽고 넓게 아치형으로 휘어지는 일체형 야자 잎사귀 지오메트리 생성 함수
    const createCurvedPalmFrondGeo = (len = 1.36, maxWidth = 0.34, archHeight = 0.26, droopDepth = 0.54) => {
      const lSegs = 16;
      const wSegs = 4; // 좌측 끝 -> 좌측 중간 -> 중앙 줄기(솟음) -> 우측 중간 -> 우측 끝
      const pos = [];
      const uvs = [];
      const idx = [];

      for (let il = 0; il <= lSegs; il++) {
        const u = il / lSegs;
        const px = u * len;
        const py = Math.sin(u * Math.PI * 0.62) * archHeight - (u * u) * droopDepth;

        // 잎사귀 폭 프로파일: 중간이 통통하고 끝이 뾰족하며 야자잎 특유의 잔물결 톱니 실루엣 가미
        const baseEnvelope = Math.sin(Math.pow(u, 0.72) * Math.PI);
        const notchWave = (u > 0.12 && u < 0.92) ? (0.88 + 0.12 * Math.sin(u * Math.PI * 7.0)) : 1.0;
        const halfW = baseEnvelope * maxWidth * notchWave;
        const ribLift = (1 - u * 0.65) * 0.045;

        for (let iw = 0; iw <= wSegs; iw++) {
          const wNorm = (iw / wSegs) * 2 - 1; // -1 .. +1
          const pz = wNorm * halfW;
          // 가운데 줄기는 살짝 솟아오르고 양옆 잎날은 부드럽게 아래로 감싸는 입체 단면
          const camberY = (1 - Math.abs(wNorm)) * ribLift - (wNorm * wNorm) * 0.028 * baseEnvelope;
          pos.push(px, py + camberY, pz);
          uvs.push(u, iw / wSegs);
        }
      }

      for (let il = 0; il < lSegs; il++) {
        for (let iw = 0; iw < wSegs; iw++) {
          const a = il * (wSegs + 1) + iw;
          const b = a + (wSegs + 1);
          idx.push(a, b, a + 1);
          idx.push(b, b + 1, a + 1);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    if (!this._palmFrondGeoLarge) {
      this._palmFrondGeoLarge = createCurvedPalmFrondGeo(1.38, 0.35, 0.25, 0.56);
      this._palmFrondGeoUpper = createCurvedPalmFrondGeo(0.98, 0.27, 0.28, 0.34);
    }

    const leafMatLower1 = this._makeSoftMat('#58c98b', { roughness: 0.48, side: THREE.DoubleSide });
    const leafMatLower2 = this._makeSoftMat('#6dd69b', { roughness: 0.46, side: THREE.DoubleSide });
    const leafMatUpper = this._makeSoftMat('#88e6ad', { roughness: 0.44, side: THREE.DoubleSide });

    // 아래쪽 풍성한 큰 야자 잎 6장
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      const frondMesh = new THREE.Mesh(
        this._palmFrondGeoLarge,
        i % 2 === 0 ? leafMatLower1 : leafMatLower2
      );
      frondMesh.rotation.y = a;
      frondMesh.rotation.x = (i % 2 === 0 ? 0.05 : -0.05);
      frondMesh.castShadow = true;
      crownGroup.add(frondMesh);
    }

    // 위쪽 엇갈려 솟은 산뜻한 속잎 5장
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.52;
      const upperMesh = new THREE.Mesh(this._palmFrondGeoUpper, leafMatUpper);
      upperMesh.position.y = 0.06;
      upperMesh.rotation.y = a;
      upperMesh.rotation.z = 0.16;
      upperMesh.castShadow = true;
      crownGroup.add(upperMesh);
    }

    g.add(crownGroup);
    this.publicSpaceGroup.add(g);
    if (this.beachSwayFloras) {
      this.beachSwayFloras.push({ group: crownGroup, phase: (x * 0.5 + z * 0.4) });
    }
  }

  _createBeachFloatAndToys(x, z, rotY = 0, ringHex = '#ff8fab', ballHex = '#72efdd') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const shadow = this._createContactShadowDisc(0.95, 0.85, 0.58);
    shadow.position.y = 0.012;
    g.add(shadow);

    // 1) 폭신한 파스텔 튜브 (플라밍고/도넛 스타일)
    const ringMat = this._makeSoftMat(ringHex, { roughness: 0.36 });
    const tube = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 14, 24), ringMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(-0.18, 0.13, 0);
    tube.castShadow = true;
    g.add(tube);

    // 귀여운 튜브 목·머리 장식
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.22, 8, 10), ringMat);
    neck.position.set(-0.18, 0.30, 0.30);
    neck.rotation.x = 0.22;
    g.add(neck);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 8), this._makeSoftMat('#fff3b0'));
    beak.rotation.x = Math.PI * 0.55;
    beak.position.set(-0.18, 0.40, 0.41);
    g.add(beak);

    // 2) 옆에 놓인 알록달록 파스텔 비치볼
    const ballTex = window.Game.createBakedTexture(128, 64, (ctx, w, h) => {
      const cols = [ballHex, '#ffffff', ringHex, '#ffffff', '#fde047', '#ffffff'];
      const sw = w / cols.length;
      for (let i = 0; i < cols.length; i++) {
        ctx.fillStyle = cols[i];
        ctx.fillRect(i * sw, 0, sw, h);
      }
    });
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 16, 14),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.32 })
    );
    ball.position.set(0.38, 0.19, 0.22);
    ball.rotation.set(0.35, 0.5, -0.2);
    ball.castShadow = true;
    g.add(ball);

    this.publicSpaceGroup.add(g);
  }

  _createCoastalDuneFlora(x, z, scale = 1.0, flowerHex = '#ffadc2') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y - 0.02, z);
    g.scale.setScalar(scale);

    const grassMat = this._makeSoftMat('#88b88a', { roughness: 0.62, side: THREE.DoubleSide });
    const dryGrassMat = this._makeSoftMat('#b8c48a', { roughness: 0.66, side: THREE.DoubleSide });
    const petalMat = this._makeSoftMat(flowerHex, { roughness: 0.48 });
    const centerMat = this._makeSoftMat('#ffd166', { roughness: 0.44 });

    const swayWrap = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const r = 0.08 + (i % 3) * 0.09;
      const h = 0.34 + (i % 3) * 0.12;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.036, h, 5), i % 2 === 0 ? grassMat : dryGrassMat);
      blade.position.set(Math.cos(a) * r, h * 0.46, Math.sin(a) * r);
      blade.rotation.z = -Math.cos(a) * 0.28;
      blade.rotation.x = Math.sin(a) * 0.28;
      swayWrap.add(blade);
    }

    // 귀여운 해변 다섯잎 꽃송이 2송이
    [[-0.14, 0.16, 0.12], [0.18, 0.14, -0.08]].forEach(([fx, fy, fz]) => {
      const fg = new THREE.Group();
      fg.position.set(fx, fy, fz);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), petalMat);
        pet.scale.set(1.25, 0.45, 0.85);
        pet.position.set(Math.cos(pa) * 0.048, 0, Math.sin(pa) * 0.048);
        pet.rotation.y = -pa;
        fg.add(pet);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), centerMat);
      core.position.y = 0.012;
      fg.add(core);
      swayWrap.add(fg);
    });

    g.add(swayWrap);
    this.publicSpaceGroup.add(g);
    this.beachSwayFloras.push({ group: swayWrap, phase: (x * 0.7 + z * 0.5) });
  }

  _createSurfboardRack(x, z, rotY = 0) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const shadow = this._createContactShadowDisc(0.92, 0.58, 0.65);
    shadow.position.y = 0.012;
    g.add(shadow);

    const makeBoard = (bx, bz, tiltZ, tiltY, mainHex, stripeHex) => {
      const bTex = window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
        ctx.fillStyle = mainHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#fffaf2';
        ctx.fillRect(w * 0.42, 0, w * 0.16, h);
        ctx.fillStyle = stripeHex;
        ctx.fillRect(0, h * 0.56, w, h * 0.10);
      });
      const board = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 1.18, 8, 16),
        new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.36, metalness: 0.02 })
      );
      board.scale.set(1.0, 1.0, 0.20);
      board.position.set(bx, 0.72, bz);
      board.rotation.set(-0.16, tiltY, tiltZ);
      board.castShadow = true;
      g.add(board);
    };

    makeBoard(-0.28, 0.0, 0.10, 0.16, '#6edcd0', '#ffd166');
    makeBoard(0.28, 0.08, -0.12, -0.18, '#ff9ebb', '#84d8f0');

    this.publicSpaceGroup.add(g);
  }

  _createBeachPicnicSpot(x, z, rotY = 0) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const shadow = this._createContactShadowDisc(1.18, 1.02, 0.64);
    shadow.position.y = 0.008;
    g.add(shadow);

    const checkTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const cell = 16;
      for (let r = 0; r < h / cell; r++) {
        for (let c = 0; c < w / cell; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#fffaf2' : ((r % 2 === 0) ? '#ffcad4' : '#ffe5ec');
          ctx.fillRect(c * cell, r * cell, cell, cell);
        }
      }
    });
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.68, 0.032, 1.42),
      new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.84 })
    );
    blanket.position.y = 0.022;
    blanket.receiveShadow = true;
    g.add(blanket);

    // 라탄 피크닉 바구니
    const rattanMat = this._makeSoftMat('#d8b07e', { roughness: 0.72 });
    const lidMat = this._makeSoftMat('#ebd0a9', { roughness: 0.68 });
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.34), rattanMat);
    basket.position.set(-0.38, 0.16, -0.26);
    basket.rotation.y = 0.28;
    basket.castShadow = true;
    g.add(basket);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.05, 0.37), lidMat);
    lid.position.set(-0.38, 0.30, -0.26);
    lid.rotation.y = 0.28;
    g.add(lid);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 16, Math.PI), rattanMat);
    handle.position.set(-0.38, 0.31, -0.26);
    handle.rotation.y = 0.28;
    g.add(handle);

    // 작은 밀짚모자 소품 & 열대 과일 접시
    const strawMat = this._makeSoftMat('#f3d599', { roughness: 0.66 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.025, 16), strawMat);
    brim.position.set(0.38, 0.052, 0.24);
    g.add(brim);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat);
    crown.position.set(0.38, 0.055, 0.24);
    g.add(crown);
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.02, 8, 16), this._makeSoftMat('#ff8fab'));
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.set(0.38, 0.072, 0.24);
    g.add(ribbon);

    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.035, 14), this._makeSoftMat('#ffffff', { roughness: 0.42 }));
    plate.position.set(0.14, 0.055, -0.16);
    g.add(plate);
    const orange = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), this._makeSoftMat('#ff9f1c'));
    orange.position.set(0.10, 0.11, -0.18);
    g.add(orange);
    const peach = new THREE.Mesh(new THREE.SphereGeometry(0.060, 10, 10), this._makeSoftMat('#ff758f'));
    peach.position.set(0.20, 0.105, -0.13);
    g.add(peach);

    this.publicSpaceGroup.add(g);
  }

  _createDriftwoodCampSpot(x, z, rotY = 0) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const woodMat = this._makeSoftMat('#cdb396', { roughness: 0.78 });
    const barkMat = this._makeSoftMat('#b49678', { roughness: 0.82 });

    // 한가운데 조약돌 링 + 따뜻한 진주조개 무드등
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const peb = new THREE.Mesh(this._geos.pebbleSphere, this._makeSoftMat('#dfd1be', { roughness: 0.76 }));
      peb.scale.set(0.22, 0.13, 0.19);
      peb.position.set(Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34);
      g.add(peb);
    }
    const pearlOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12),
      new THREE.MeshPhongMaterial({
        color: '#fff4d8',
        emissive: '#ffb703',
        emissiveIntensity: 0.38,
        specular: 0xffffff,
        shininess: 90
      })
    );
    pearlOrb.position.set(0, 0.15, 0);
    g.add(pearlOrb);

    // 둘레 유목 통나무 벤치 2개 + 둥근 그루터기 스툴
    [[-0.78, 0.25, 0.45], [0.76, 0.28, -0.48]].forEach(([lx, lz, lr]) => {
      const log = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.62, 8, 12), woodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = lr;
      log.position.set(lx, 0.13, lz);
      log.castShadow = true;
      g.add(log);
    });
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.28, 12), barkMat);
    stump.position.set(0.02, 0.14, -0.82);
    stump.castShadow = true;
    g.add(stump);

    this.publicSpaceGroup.add(g);
  }

  _createCuteSandcastle(x, z, rotY = 0, flagHex = '#ff9ebb') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const sandMat = this._makeSoftMat('#ead6b8', { roughness: 0.88 });
    const roofMat = this._makeSoftMat('#dfc49e', { roughness: 0.84 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.18, 16), sandMat);
    base.position.y = 0.09;
    base.castShadow = true;
    g.add(base);

    const mainKeep = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.42, 14), sandMat);
    mainKeep.position.y = 0.34;
    mainKeep.castShadow = true;
    g.add(mainKeep);
    const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 14), roofMat);
    mainRoof.position.y = 0.64;
    g.add(mainRoof);

    // 네 모서리 꼬마 모래탑
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tx = Math.cos(a) * 0.34;
      const tz = Math.sin(a) * 0.34;
      const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 12), sandMat);
      tMesh.position.set(tx, 0.22, tz);
      tMesh.castShadow = true;
      g.add(tMesh);
      const tCap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.14, 12), roofMat);
      tCap.position.set(tx, 0.42, tz);
      g.add(tCap);
    }

    // 꼭대기 귀여운 파스텔 미니 깃발 + 조개 성문 장식
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), this._makeSoftMat('#ffffff'));
    pole.position.set(0, 0.82, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 3), this._makeSoftMat(flagHex, { roughness: 0.52 }));
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(0.075, 0.88, 0);
    g.add(flag);

    const doorShell = new THREE.Mesh(this._geos.coralDome, this._makeSoftMat('#ffc2d1', { roughness: 0.50 }));
    doorShell.scale.set(0.20, 0.22, 0.10);
    doorShell.position.set(0, 0.16, 0.45);
    g.add(doorShell);

    this.publicSpaceGroup.add(g);
  }

  // 해변에서 이미 타올을 펴고 누워 쉬고 있는 이웃 다이버용 아늑한 전용 비치타올 생성기
  createResidentBeachTowel(x, z, rotY = 0, stripePrimary = '#84d8cc', stripeAccent = '#ffc2d1') {
    const THREE = window.THREE;
    const tg = new THREE.Group();
    const ty = Math.max(0.08, this.getGroundHeight(x, z));
    const hF = this.getGroundHeight(x + Math.sin(rotY) * 0.5, z + Math.cos(rotY) * 0.5);
    const hB = this.getGroundHeight(x - Math.sin(rotY) * 0.5, z - Math.cos(rotY) * 0.5);
    const slopeX = Math.atan2(hB - hF, 1.0) * 0.65;

    const rTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const cols = [stripePrimary, '#fffaf2', stripeAccent, '#fffaf2', stripePrimary, '#fffaf2'];
      const sw = w / cols.length;
      for (let i = 0; i < cols.length; i++) {
        ctx.fillStyle = cols[i];
        ctx.fillRect(i * sw, 0, sw, h);
      }
    });
    const shadow = this._createContactShadowDisc(0.76, 1.24, 0.68);
    shadow.position.y = 0.006;
    tg.add(shadow);

    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.042, 2.02),
      new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.82, metalness: 0.0 })
    );
    matMesh.position.y = 0.028;
    matMesh.receiveShadow = true;
    tg.add(matMesh);

    const pillow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.48, 8, 12),
      this._makeSoftMat('#ffffff', { roughness: 0.72 })
    );
    pillow.rotation.z = Math.PI / 2;
    pillow.position.set(0, 0.115, -0.54);
    tg.add(pillow);

    tg.position.set(x, ty + 0.015, z);
    tg.rotation.set(slopeX, rotY, 0);
    tg.updateMatrix();
    tg.matrixAutoUpdate = false;
    if (!this.residentTowels) this.residentTowels = [];
    this.residentTowels.push(tg);
    this.publicSpaceGroup.add(tg);
    return { x, y: ty, z, rotY, group: tg };
  }

  _createCoastalRockCluster(x, z, scale = 1) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y - 0.08, z);
    g.scale.setScalar(scale);

    const shadow = this._createContactShadowDisc(1.48, 1.24, 0.72);
    shadow.position.y = 0.092;
    g.add(shadow);

    const warmStone = this._makeSoftMat('#c9b59c', { roughness: 0.84 });
    const paleStone = this._makeSoftMat('#d9c8b2', { roughness: 0.82 });
    const smoothPebble = this._makeSoftMat('#e6d8c5', { roughness: 0.76 });

    const r1 = new THREE.Mesh(this._geos.rockDodec, warmStone);
    r1.scale.set(1.35, 0.62, 1.12);
    r1.position.set(0, 0.16, 0);
    r1.castShadow = true;
    r1.receiveShadow = true;
    g.add(r1);

    const r2 = new THREE.Mesh(this._geos.pebbleSphere, paleStone);
    r2.scale.set(1.1, 0.55, 0.92);
    r2.position.set(0.55, 0.10, 0.28);
    r2.castShadow = true;
    g.add(r2);

    const r3 = new THREE.Mesh(this._geos.pebbleSphere, warmStone);
    r3.scale.set(0.72, 0.44, 0.68);
    r3.position.set(-0.48, 0.08, 0.34);
    g.add(r3);

    const p4 = new THREE.Mesh(this._geos.pebbleSphere, smoothPebble);
    p4.scale.set(0.42, 0.26, 0.38);
    p4.position.set(0.24, 0.08, -0.46);
    g.add(p4);

    const p5 = new THREE.Mesh(this._geos.pebbleSphere, smoothPebble);
    p5.scale.set(0.32, 0.22, 0.30);
    p5.position.set(-0.66, 0.07, -0.14);
    g.add(p5);

    this.publicSpaceGroup.add(g);
  }

  _createBeachShell(x, z, hex, rotY = 0) {
    const THREE = window.THREE;
    const y = this.getGroundHeight(x, z);
    const shell = new THREE.Mesh(this._geos.coralDome, this._makeSoftMat(hex, { roughness: 0.55 }));
    shell.scale.set(0.52, 0.22, 0.46);
    shell.position.set(x, y + 0.02, z);
    shell.rotation.y = rotY;
    this.publicSpaceGroup.add(shell);
  }

  // 북쪽 바다(-42, -38) 해저 바닥(-13.4m)과 분리된 채 수면에 둥실 떠 있는 사파이어 청빙 흘수부 일체형 '펭귄 빙하섬'
  _buildIcebergRest(ix, iz) {
    const THREE = window.THREE;
    this.iceberg = { x: ix, z: iz, radius: 4.65, bobOffset: 0, group: null, deckMesh: null, hullMesh: null };

    const g = new THREE.Group();
    g.position.set(ix, 0, iz);

    const polarSnowTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const rg = ctx.createRadialGradient(w * 0.46, h * 0.44, 10, w * 0.5, h * 0.5, w * 0.56);
      rg.addColorStop(0.00, '#ffffff');
      rg.addColorStop(0.62, '#f4fbff');
      rg.addColorStop(0.88, '#d8f1ff');
      rg.addColorStop(1.00, '#9bdaf8');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.20)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 12; i++) {
        const sx = 28 + ((i * 47) % (w - 56));
        const sy = 28 + ((i * 67) % (h - 56));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(i * 1.1) * 22, sy + Math.sin(i * 1.1) * 18);
        ctx.stroke();
      }
    });

    const glacierCliffTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      // UV v=1(수면 위 눈처마) -> v=0(수면 아래 깊은 사파이어 청빙 흘수부)
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, '#f4fcff');
      vg.addColorStop(0.22, '#bae6fd');
      vg.addColorStop(0.48, '#38bdf8');
      vg.addColorStop(0.78, '#0284c7');
      vg.addColorStop(1.00, '#075985');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      for (let x = 8; x < w; x += 16) {
        ctx.strokeStyle = (x % 32 === 8) ? 'rgba(224,247,255,0.34)' : 'rgba(7,89,133,0.28)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x, h * 0.04);
        ctx.lineTo(x + ((x % 3) - 1) * 6, h * 0.96);
        ctx.stroke();
      }
    });

    const snowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f8fdff'),
      map: polarSnowTex,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.08,
      roughness: 0.36,
      metalness: 0.02
    });

    const glacierWallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: glacierCliffTex,
      vertexColors: true,
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.06,
      flatShading: true
    });

    const crystalSpireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8f3ff'),
      map: glacierCliffTex,
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.08,
      flatShading: true
    });

    // 1) 펭귄과 플레이어가 자유롭게 오르내리는 설원 상판 메쉬 (_getIcebergLocalDeckY 1:1 일치)
    const rSegs = 14;
    const aSegs = 36;
    const positions = [];
    const uvs = [];
    const indices = [];

    positions.push(0, this._getIcebergLocalDeckY(0, 0) || 0.98, 0);
    uvs.push(0.5, 0.5);

    for (let ir = 1; ir <= rSegs; ir++) {
      const u = ir / rSegs;
      for (let ia = 0; ia < aSegs; ia++) {
        const ang = (ia / aSegs) * Math.PI * 2;
        const maxR = this._getIcebergMaxR(ang);
        const rad = maxR * u;
        const lx = Math.cos(ang) * rad;
        const lz = Math.sin(ang) * rad;
        const ly = this._getIcebergLocalDeckY(lx, lz);
        positions.push(lx, ly !== null ? ly : 0.52, lz);
        uvs.push(0.5 + (lx / 10.2), 0.5 + (lz / 10.2));
      }
    }

    for (let ia = 0; ia < aSegs; ia++) {
      const nextA = (ia + 1) % aSegs;
      indices.push(0, 1 + nextA, 1 + ia);
    }
    for (let ir = 1; ir < rSegs; ir++) {
      const ring0 = 1 + (ir - 1) * aSegs;
      const ring1 = 1 + ir * aSegs;
      for (let ia = 0; ia < aSegs; ia++) {
        const nextA = (ia + 1) % aSegs;
        const a = ring0 + ia;
        const b = ring1 + ia;
        const c = ring1 + nextA;
        const d = ring0 + nextA;
        indices.push(a, d, b, b, d, c);
      }
    }

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setIndex(indices);
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    deckGeo.computeVertexNormals();

    const deckMesh = new THREE.Mesh(deckGeo, snowMat);
    g.add(deckMesh);

    // 2) 수면 아래(y = -1.85m)까지 매끄럽고 단단한 사파이어 청빙 다면체로 닫힌 자연 유빙 흘수부(Keel)
    //    외곽 법선이 정확히 바깥쪽(+R, -Y)을 향하도록 정방향 와인딩 적용 (해저 -13.4m와는 약 11.5m 완전히 분리!)
    const hullSegs = aSegs;
    const ringsPerCol = 5;
    const hullPos = [];
    const hullCol = [];
    const hullUv = [];
    const hullIdx = [];

    const colTop = new THREE.Color('#eefaff');
    const colWater = new THREE.Color('#7cd4f8');
    const colSub1 = new THREE.Color('#2185b8');
    const colSub2 = new THREE.Color('#0f5687');
    const colKeel = new THREE.Color('#083659');

    for (let i = 0; i <= hullSegs; i++) {
      const ia = i % hullSegs;
      const t = i / hullSegs;
      const ang = (ia / hullSegs) * Math.PI * 2;
      const rimR = this._getIcebergMaxR(ang);
      const rx = Math.cos(ang) * rimR;
      const rz = Math.sin(ang) * rimR;
      const edgeY = this._getIcebergLocalDeckY(rx, rz) ?? 0.52;

      const facet1 = 1.0 + Math.sin(ang * 6.0 + 0.4) * 0.035 + ((ia % 2 === 0) ? 0.022 : -0.018);
      const facet2 = 0.82 + Math.cos(ang * 4.0 - 0.8) * 0.055 + ((ia % 3 === 0) ? 0.030 : -0.020);
      const facet3 = 0.44 + Math.sin(ang * 5.0 + 1.2) * 0.045;

      const r1 = rimR * 1.015 * facet1;
      const y1 = -0.22 - Math.abs(Math.sin(ang * 3.0)) * 0.12;

      const r2 = rimR * facet2;
      const y2 = -0.86 - Math.sin(ang * 4.0 + 0.7) * 0.14;

      const r3 = rimR * facet3;
      const y3 = -1.46 - Math.cos(ang * 3.0 - 0.5) * 0.12;

      // Ring 0: 상판 눈처마 경계 (빈틈 0)
      hullPos.push(rx, edgeY + 0.005, rz);
      hullCol.push(colTop.r, colTop.g, colTop.b);
      hullUv.push(t * 3.0, 0.98);

      // Ring 1: 흘수선 직하부 아쿠아 청빙 선반
      hullPos.push(Math.cos(ang) * r1, y1, Math.sin(ang) * r1);
      hullCol.push(colWater.r, colWater.g, colWater.b);
      hullUv.push(t * 3.0, 0.74);

      // Ring 2: 수중 중상부 다면체 청빙 암벽
      hullPos.push(Math.cos(ang) * r2, y2, Math.sin(ang) * r2);
      hullCol.push(colSub1.r, colSub1.g, colSub1.b);
      hullUv.push(t * 3.0, 0.46);

      // Ring 3: 수중 하부 사파이어 테이퍼
      hullPos.push(Math.cos(ang) * r3, y3, Math.sin(ang) * r3);
      hullCol.push(colSub2.r, colSub2.g, colSub2.b);
      hullUv.push(t * 3.0, 0.20);

      // Ring 4: 닫힌 유빙 용골 끝단(Keel Tip, y = -1.84m)
      hullPos.push(0, -1.84, 0);
      hullCol.push(colKeel.r, colKeel.g, colKeel.b);
      hullUv.push(t * 3.0, 0.02);
    }

    for (let i = 0; i < hullSegs; i++) {
      const b0 = i * ringsPerCol;
      const b1 = (i + 1) * ringsPerCol;
      for (let k = 0; k < ringsPerCol - 1; k++) {
        // 정방향(외부 법선) 삼각형 와인딩: (b0+k, b1+k, b0+k+1), (b1+k, b1+k+1, b0+k+1)
        hullIdx.push(b0 + k, b1 + k, b0 + k + 1);
        hullIdx.push(b1 + k, b1 + k + 1, b0 + k + 1);
      }
    }

    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setIndex(hullIdx);
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPos, 3));
    hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(hullCol, 3));
    hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUv, 2));
    hullGeo.computeVertexNormals();
    const hullMesh = new THREE.Mesh(hullGeo, glacierWallMat);
    g.add(hullMesh);

    // 수면 아래 흘수부 옆면에 자연스럽게 붙어 있는 큼직한 청빙 결정 능선 볼륨 (원뿔 고드름 대신 자연 빙하 덩어리)
    const keelLobes = [
      [-1.75, -0.78, -1.25, 1.35, 0.72, 1.10, 0.3],
      [1.65, -0.82, -1.05, 1.20, 0.68, 1.02, 1.4],
      [-0.85, -0.88, 1.72, 1.25, 0.66, 1.08, 2.5],
      [0.25, -1.18, -0.20, 1.55, 0.64, 1.42, 0.9]
    ];
    const subLobeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1974a6'),
      emissive: new THREE.Color('#074f7a'),
      emissiveIntensity: 0.16,
      roughness: 0.24,
      metalness: 0.06,
      flatShading: true
    });
    keelLobes.forEach(([lx, ly, lz, sx, sy, sz, ry]) => {
      const lobe = new THREE.Mesh(this._geos.rockDodec, subLobeMat);
      lobe.scale.set(sx, sy, sz);
      lobe.position.set(lx, ly, lz);
      lobe.rotation.set(0.18, ry, -0.14);
      g.add(lobe);
    });

    // 개발계 시즌 연출: 검은 전선 줄 없는 1.45배 5단 통통한 클레이 스캘럽 크리스마스 트리 & 3색 요정 전구
    let xmasTreeGroup = null;
    let xmasStarTopper = null;
    const xmasLights = [];
    const treeLocalX = -0.72;
    const treeLocalZ = -0.82;
    const treeCollisionR = 1.78;
    if (this._isMochiCampfireFeatureOn()) {
      xmasTreeGroup = new THREE.Group();
      const tx = treeLocalX;
      const tz = treeLocalZ;
      const ty = this._getIcebergLocalDeckY(tx, tz) ?? 0.90;
      xmasTreeGroup.position.set(tx, ty, tz);

      // 1) 나팔형 다크 브라운 원목 기둥 베이스 (1.45배 비율 맞춤)
      const trunkMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.72, 0.78, 28),
        this._makeSoftMat('#5c341a', { roughness: 0.48 })
      );
      trunkMesh.position.y = 0.36;
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      xmasTreeGroup.add(trunkMesh);

      // 2) 통통하고 입체적인 5단 클레이 물결 주름(Scalloped Clay Tier)
      const buildScallopedClayTierGeo = (topR, baseR, h, lobes, phaseOffset = 0) => {
        const geo = new THREE.CylinderGeometry(topR, baseR, h, 96, 36, false);
        const pos = geo.attributes.position;
        if (pos && typeof pos.getX === 'function') {
          for (let i = 0; i < pos.count; i++) {
            let vx = pos.getX(i);
            let vy = pos.getY(i);
            let vz = pos.getZ(i);
            const horizR = Math.hypot(vx, vz);
            if (horizR > 0.0001) {
              const v = Math.max(0, Math.min(1, (vy + h * 0.5) / h)); // 0(아랫단) ~ 1(윗단)
              const theta = Math.atan2(vz, vx) + phaseOffset;
              const wave = 0.5 + 0.5 * Math.cos(theta * lobes); // 0(오목 골) ~ 1(볼록 물결 코)
              // 중간 배 부분은 살짝 볼록(belly)하고 아랫단으로 갈수록 굵직한 물결 주름(ridge)이 도드라짐
              const belly = Math.sin(v * Math.PI) * 0.10;
              const scallopAmp = Math.pow(1 - v, 0.80) * (0.26 * wave - 0.05);
              // 아랫단(v < 0.22)을 동그랗고 두툼한 클레이 소시지 끝단처럼 둥글게 말아 넣음
              const lip = v < 0.22 ? (0.22 - v) / 0.22 : 0;
              const lipRound = 1.0 - Math.pow(lip, 1.8) * 0.22;
              const rMult = (1.0 + belly + scallopAmp) * lipRound;
              vx *= rMult;
              vz *= rMult;
              // 볼록한 물결 코(wave=1)는 아래로 통통하게 처지고 오목한 골(wave=0)은 위로 살짝 올라가는 물결 스커트 라인
              vy -= Math.pow(1 - v, 1.45) * (wave - 0.35) * h * 0.18;
              if (lip > 0) {
                vy += (1 - Math.cos(lip * Math.PI * 0.5)) * h * 0.075;
              }
              pos.setXYZ(i, vx, vy, vz);
            }
          }
          geo.computeVertexNormals();
        }
        return geo;
      };

      const clayGreenMat = new THREE.MeshStandardMaterial({
        color: '#34b83f',
        emissive: '#14532d',
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.04
      });
      const tiers = [
        { topR: 0.38, baseR: 1.68, h: 1.28, y: 1.04, lobes: 10, phase: 0.0 },
        { topR: 0.32, baseR: 1.38, h: 1.12, y: 1.72, lobes: 9,  phase: 0.35 },
        { topR: 0.25, baseR: 1.08, h: 0.98, y: 2.34, lobes: 8,  phase: 0.70 },
        { topR: 0.18, baseR: 0.78, h: 0.84, y: 2.88, lobes: 7,  phase: 1.05 },
        { topR: 0.04, baseR: 0.50, h: 0.72, y: 3.34, lobes: 6,  phase: 1.40 }
      ];
      tiers.forEach((tr) => {
        const tierMesh = new THREE.Mesh(
          buildScallopedClayTierGeo(tr.topR, tr.baseR, tr.h, tr.lobes, tr.phase),
          clayGreenMat
        );
        tierMesh.position.y = tr.y;
        tierMesh.castShadow = true;
        tierMesh.receiveShadow = true;
        xmasTreeGroup.add(tierMesh);
      });
      const topCapMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 16, 12),
        clayGreenMat
      );
      topCapMesh.position.set(0, 3.68, 0);
      xmasTreeGroup.add(topCapMesh);

      const glowTex = window.Game.createBakedTexture(64, 64, (ctx, w, h) => {
        const gGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, w * 0.48);
        gGrad.addColorStop(0.00, 'rgba(255, 255, 255, 1.00)');
        gGrad.addColorStop(0.26, 'rgba(255, 255, 255, 0.85)');
        gGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.28)');
        gGrad.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
        ctx.fillStyle = gGrad;
        ctx.fillRect(0, 0, w, h);
      });

      // 3) 꼭대기 통통한 3D 노란 별 토퍼 확대 (높이 y = 3.92) + 황금 후광 스프라이트
      const starStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.045, 0.16, 12),
        clayGreenMat
      );
      starStem.position.set(0, 3.74, 0);
      xmasTreeGroup.add(starStem);

      xmasStarTopper = new THREE.Group();
      xmasStarTopper.position.set(0, 3.92, 0);
      const starShape = new THREE.Shape();
      const outerR = 0.32;
      const innerR = 0.155;
      for (let p = 0; p < 10; p++) {
        const sa = (p / 10) * Math.PI * 2 + Math.PI * 0.5;
        const sr = p % 2 === 0 ? outerR : innerR;
        const sx = Math.cos(sa) * sr;
        const sy = Math.sin(sa) * sr;
        if (p === 0) starShape.moveTo(sx, sy);
        else starShape.lineTo(sx, sy);
      }
      starShape.closePath();
      const starGeo = new THREE.ExtrudeGeometry(starShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelSegments: 5,
        steps: 1,
        bevelSize: 0.036,
        bevelThickness: 0.036
      });
      if (typeof starGeo.center === 'function') starGeo.center();
      const starMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#eab308',
        emissiveIntensity: 0.48,
        roughness: 0.26,
        metalness: 0.14
      });
      const starMesh = new THREE.Mesh(starGeo, starMat);
      xmasStarTopper.add(starMesh);

      const starHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const starHaloSprite = new THREE.Sprite(starHaloMat);
      starHaloSprite.position.set(0, 0, -0.02);
      starHaloSprite.scale.set(0.95, 0.95, 1);
      xmasStarTopper.add(starHaloSprite);
      xmasTreeGroup.add(xmasStarTopper);

      // 각 단의 실제 클레이 물결 표면 좌표 계산 헬퍼
      const evalTierSurface = (tr, v, thetaWorld) => {
        const baseRad = tr.baseR * (1 - v) + tr.topR * v;
        const theta = thetaWorld + tr.phase;
        const wave = 0.5 + 0.5 * Math.cos(theta * tr.lobes);
        const belly = Math.sin(v * Math.PI) * 0.10;
        const scallopAmp = Math.pow(1 - v, 0.80) * (0.26 * wave - 0.05);
        const lip = v < 0.22 ? (0.22 - v) / 0.22 : 0;
        const lipRound = 1.0 - Math.pow(lip, 1.8) * 0.22;
        const r = baseRad * (1.0 + belly + scallopAmp) * lipRound;
        let y = tr.y + (v - 0.5) * tr.h - Math.pow(1 - v, 1.45) * (wave - 0.35) * tr.h * 0.18;
        if (lip > 0) {
          y += (1 - Math.cos(lip * Math.PI * 0.5)) * tr.h * 0.075;
        }
        return { r, y };
      };

      // 4) 밤에도 어둡지 않고 선명하게 빛나는 루비레드 & 골드 클레이 오너먼트 볼 22개 (6 / 6 / 5 / 5)
      const ornGeo = new THREE.SphereGeometry(0.115, 18, 16);
      const ornCapGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.036, 12);
      const ornCapMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        metalness: 0.65,
        roughness: 0.22
      });
      const redOrbMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.32,
        roughness: 0.18,
        metalness: 0.15
      });
      const goldOrbMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#d97706',
        emissiveIntensity: 0.32,
        roughness: 0.20,
        metalness: 0.30
      });
      const tierOrnCounts = [6, 6, 5, 5];
      let ornGlobalIdx = 0;
      for (let ti = 0; ti < tierOrnCounts.length; ti++) {
        const tr = tiers[ti];
        const cnt = tierOrnCounts[ti];
        for (let k = 0; k < cnt; k++) {
          const lobeIdx = Math.round((k * tr.lobes) / cnt);
          const thetaWorld = (lobeIdx * Math.PI * 2) / tr.lobes - tr.phase;
          const surf = evalTierSurface(tr, 0.26, thetaWorld);
          const placeR = surf.r + 0.048;
          const oGrp = new THREE.Group();
          oGrp.position.set(
            Math.cos(thetaWorld) * placeR,
            surf.y - 0.035,
            Math.sin(thetaWorld) * placeR
          );
          oGrp.rotation.set(
            Math.sin(thetaWorld) * 0.24,
            0,
            -Math.cos(thetaWorld) * 0.24
          );
          const ball = new THREE.Mesh(ornGeo, ornGlobalIdx % 2 === 0 ? redOrbMat : goldOrbMat);
          ball.castShadow = true;
          const cap = new THREE.Mesh(ornCapGeo, ornCapMat);
          cap.position.y = 0.118;
          oGrp.add(ball, cap);
          xmasTreeGroup.add(oGrp);
          ornGlobalIdx++;
        }
      }

      // 5) 검은 전선 줄 없이 1~5단 클레이 솔잎 표면에 보석처럼 박혀 반짝이는 44개 요정 전구 (아이스 시안·웜 골드·소프트 핑크)
      const bulbGeo = new THREE.SphereGeometry(0.042, 10, 8);
      const lightPalette = [
        { coreMat: new THREE.MeshBasicMaterial({ color: 0xe0f2fe }), haloColor: 0x67e8f9 },
        { coreMat: new THREE.MeshBasicMaterial({ color: 0xfef9c3 }), haloColor: 0xfef08a },
        { coreMat: new THREE.MeshBasicMaterial({ color: 0xffe4e6 }), haloColor: 0xfda4af }
      ];
      const tierLightCounts = [12, 10, 9, 8, 5];
      let lightGlobalIdx = 0;
      for (let ti = 0; ti < tierLightCounts.length; ti++) {
        const tr = tiers[ti];
        const cnt = tierLightCounts[ti];
        for (let li = 0; li < cnt; li++) {
          const frac = cnt > 1 ? li / cnt : 0;
          const v = 0.28 + ((li % 2 === 0 ? 0.14 : 0.36) + frac * 0.18);
          const thetaWorld = frac * Math.PI * 2 + ti * 0.74 + 0.32;
          const surf = evalTierSurface(tr, Math.min(0.84, v), thetaWorld);
          const lx = Math.cos(thetaWorld) * (surf.r + 0.022);
          const lz = Math.sin(thetaWorld) * (surf.r + 0.022);
          const ly = surf.y;

          const pal = lightPalette[lightGlobalIdx % lightPalette.length];
          const coreMesh = new THREE.Mesh(bulbGeo, pal.coreMat);
          coreMesh.scale.set(0.85, 1.25, 0.85);
          coreMesh.position.set(lx, ly, lz);
          xmasTreeGroup.add(coreMesh);

          const haloMat = new THREE.SpriteMaterial({
            map: glowTex,
            color: pal.haloColor,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const haloSprite = new THREE.Sprite(haloMat);
          haloSprite.position.set(lx, ly, lz);
          haloSprite.scale.set(0.38, 0.38, 1);
          xmasTreeGroup.add(haloSprite);

          xmasLights.push({
            mesh: coreMesh,
            halo: haloSprite,
            mat: haloMat,
            baseScale: 0.38,
            phase: lightGlobalIdx * 0.58
          });
          lightGlobalIdx++;
        }
      }

      g.add(xmasTreeGroup);
    }

    this.publicSpaceGroup.add(g);
    this.iceberg = {
      x: ix,
      z: iz,
      radius: 4.65,
      bobOffset: 0,
      group: g,
      deckMesh,
      hullMesh,
      xmasTreeGroup,
      xmasStarTopper,
      xmasLights,
      treeLocalX,
      treeLocalZ,
      treeRadius: treeCollisionR
    };
  }

  _createParasolAndBed(x, z, rotY = 0, stripeHex = '#e39284', towelHex = '#6bd9c9') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const canopyShade = this._createContactShadowDisc(1.56, 1.56, 0.62);
    canopyShade.position.set(-0.12, 0.015, 0.02);
    g.add(canopyShade);

    const bedShade = this._createContactShadowDisc(0.74, 1.08, 0.72);
    bedShade.position.set(0.95, 0.016, 0.2);
    g.add(bedShade);

    const lightWood = this._makeSoftMat('#eedfc8', { roughness: 0.68 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.24, 12), lightWood);
    pole.position.y = 1.06;
    pole.rotation.z = 0.1;
    pole.castShadow = true;
    g.add(pole);

    const pTex = window.Game.createBakedTexture(256, 128, (ctx) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? stripeHex : '#f9f2e6';
        ctx.fillRect(i * 32, 0, 32, 128);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
      ctx.fillRect(0, 114, 256, 14);
    });

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.42, 0.68, 24, 1, true),
      new THREE.MeshStandardMaterial({ map: pTex, side: THREE.DoubleSide, roughness: 0.65 })
    );
    canopy.position.set(-0.1, 2.10, 0);
    canopy.rotation.z = 0.1;
    canopy.castShadow = true;
    g.add(canopy);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), lightWood);
    finial.position.set(-0.14, 2.46, 0);
    g.add(finial);

    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 1.65), this._makeSoftMat('#e4c27c', { roughness: 0.72 }));
    bedFrame.position.set(0.95, 0.14, 0.2);
    bedFrame.castShadow = true;
    bedFrame.receiveShadow = true;
    g.add(bedFrame);

    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 1.45), this._makeSoftMat(towelHex, { roughness: 0.76 }));
    towel.position.set(0.95, 0.25, 0.2);
    towel.receiveShadow = true;
    g.add(towel);

    const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 8, 12), this._makeSoftMat('#f8fbff', { roughness: 0.70 }));
    pillow.rotation.z = Math.PI / 2;
    pillow.position.set(0.95, 0.34, -0.35);
    g.add(pillow);

    // 파라솔 옆 아담한 원목 사이드 테이블과 시원한 에메랄드 에이드 잔
    const sideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.045, 16), lightWood);
    sideTop.position.set(0.18, 0.34, 0.36);
    sideTop.castShadow = true;
    g.add(sideTop);
    const sideLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 10), lightWood);
    sideLeg.position.set(0.18, 0.17, 0.36);
    g.add(sideLeg);
    const glassCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.052, 0.15, 12),
      this._makeSoftMat('#72efdd', { roughness: 0.28 })
    );
    glassCup.position.set(0.18, 0.43, 0.36);
    g.add(glassCup);

    // 방문자가 클릭하거나 다가가서 선베드 위에 누웠다가 일어날 수 있는 인터랙션 히트박스 & 좌표 등록
    const lx = 0.95;
    const lz = 0.22;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const bedWorldX = x + lx * cosR + lz * sinR;
    const bedWorldZ = z - lx * sinR + lz * cosR;
    const bedWorldY = y + 0.27;

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.76, 2.08),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0.95, 0.36, 0.18);
    g.add(hitMesh);

    const bedInfo = {
      group: g,
      hitMesh,
      worldX: bedWorldX,
      worldY: bedWorldY,
      worldZ: bedWorldZ,
      faceAngle: rotY,
      x: bedWorldX,
      z: bedWorldZ
    };
    hitMesh.userData.publicSunbed = bedInfo;
    if (!this.publicSunbeds) this.publicSunbeds = [];
    this.publicSunbeds.push(bedInfo);
    if (!this.publicSunbedHitMeshes) this.publicSunbedHitMeshes = [];
    this.publicSunbedHitMeshes.push(hitMesh);

    this.publicSpaceGroup.add(g);
  }

  pickPublicSunbed(raycaster, maxDist = 42) {
    if (!raycaster || !Array.isArray(this.publicSunbedHitMeshes) || this.publicSunbedHitMeshes.length === 0) {
      return null;
    }
    const hits = raycaster.intersectObjects(this.publicSunbedHitMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance <= maxDist && hits[i].object && hits[i].object.userData && hits[i].object.userData.publicSunbed) {
        return hits[i].object.userData.publicSunbed;
      }
    }
    return null;
  }

  findNearestPublicSunbed(px, pz, maxDist = 2.75) {
    if (!Array.isArray(this.publicSunbeds) || this.publicSunbeds.length === 0) return null;
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < this.publicSunbeds.length; i++) {
      const sb = this.publicSunbeds[i];
      if (!sb) continue;
      const dWorld = Math.hypot(px - sb.worldX, pz - sb.worldZ);
      const dProp = (Number.isFinite(sb.propX) && Number.isFinite(sb.propZ))
        ? Math.hypot(px - sb.propX, pz - sb.propZ)
        : dWorld;
      const d = Math.min(dWorld, dProp);
      if (d <= bestD) {
        bestD = d;
        best = sb;
      }
    }
    return best;
  }

  _createStarfish(x, z, colorHex) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y + 0.04, z);
    const mat = this._makeSoftMat(colorHex);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 6, 8), mat);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = a;
      arm.position.set(Math.sin(a) * 0.09, 0, Math.cos(a) * 0.09);
      g.add(arm);
    }
    this.publicSpaceGroup.add(g);
  }

  // =====================================================================
  // 섬 해변 전용 2대 힐링 행동: ① 아기자기 조개장식 5종 놓기·줍기(중복 가능) ② 타올 깔고 누워 쉬기
  // =====================================================================
  _buildBeachShellAndTowelSystem() {
    const THREE = window.THREE;

    // 1) 해변 타올 + 태슬 프린지 + 폭신 구름 베개 + 미니 불가사리 장식 소품! (캐릭터가 베개 밖으로 절대 튀어나오지 않는 넉넉한 정중앙 치수)
    const towelGroup = new THREE.Group();
    towelGroup.visible = false;

    const towelTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#fff9f0';
      ctx.fillRect(0, 0, w, h);
      // 산뜻한 파스텔 스카이·코랄 리조트 스트라이프 타올 패턴
      const stripes = ['#7fd1eb', '#fff9f0', '#ffadc2', '#fff9f0', '#7fd1eb', '#fff9f0', '#ffd97d', '#fff9f0'];
      const sw = w / stripes.length;
      for (let i = 0; i < stripes.length; i++) {
        ctx.fillStyle = stripes[i];
        ctx.fillRect(i * sw, 0, sw, h);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 12, w - 16, h - 24);
    });

    const matCloth = new THREE.MeshStandardMaterial({
      map: towelTex,
      roughness: 0.80,
      metalness: 0.0
    });
    const towelShadow = this._createContactShadowDisc(0.78, 1.28, 0.68);
    towelShadow.position.y = 0.006;
    towelGroup.add(towelShadow);

    const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.045, 2.08), matCloth);
    matMesh.position.y = 0.03;
    matMesh.castShadow = true;
    matMesh.receiveShadow = true;
    towelGroup.add(matMesh);

    // 양끝 하얀 실 술(프린지) 디테일
    const fringeMat = this._makeSoftMat('#fffaf2', { roughness: 0.82 });
    for (let f = -4; f <= 4; f++) {
      [-1.08, 1.08].forEach(fz => {
        const tassel = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 6), fringeMat);
        tassel.rotation.x = Math.PI / 2;
        tassel.position.set(f * 0.11, 0.024, fz);
        towelGroup.add(tassel);
      });
    }

    // 머리 쪽(-Z 방향) 폭신폭신한 구름 베개 (누웠을 때 캐릭터 뒤통수가 정확히 베개 정중앙에 안착!)
    const pillow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.145, 0.50, 10, 14),
      this._makeSoftMat('#ffffff', { roughness: 0.72 })
    );
    pillow.rotation.z = Math.PI / 2;
    pillow.scale.set(0.88, 1.0, 1.10);
    pillow.position.set(0, 0.12, -0.55);
    pillow.castShadow = true;
    towelGroup.add(pillow);

    // 타올 모서리에 놓인 귀여운 미니 소라 포인트
    const miniStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      this._makeSoftMat('#ff9ebb', { roughness: 0.55 })
    );
    miniStar.scale.set(1.2, 0.45, 1.2);
    miniStar.position.set(0.40, 0.068, -0.82);
    towelGroup.add(miniStar);

    this.publicSpaceGroup.add(towelGroup);
    this.beachTowel = {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      rotY: 0,
      group: towelGroup
    };
  }

  isBeachSandSpot(x, z) {
    if (this.isOnIceberg && this.isOnIceberg(x, z)) return true;
    const r = Math.hypot(x, z);
    if (r > 19.2) return false;
    const y = this.getGroundHeight(x, z);
    return y >= 0.04 && y <= 1.40;
  }

  /**
   * activeSpace 상태와 무관하게 펭귄 빙하섬 영역 여부를 판정 (조개편지 배치·유지용)
   */
  _isIcebergShellArea(x, z) {
    if (!this.iceberg || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (typeof this.getIcebergSurfaceY === 'function' && this.getIcebergSurfaceY(x, z) !== null) {
      return true;
    }
    return Math.hypot(x - this.iceberg.x, z - this.iceberg.z) <= (this.iceberg.radius || 4.65) + 1.5;
  }

  isBlockedForShellLetter(x, z) {
    const px = Number(x) || 0;
    const pz = Number(z) || 0;

    // 0) 펭귄 빙하섬 위인 경우 크리스마스 트리 충돌 반경만 검사 (메인 해변 선베드·NPC와 무관하게 처리)
    if (this._isIcebergShellArea(px, pz)) {
      const treeWX = this.iceberg.x + (typeof this.iceberg.treeLocalX === 'number' ? this.iceberg.treeLocalX : -0.72);
      const treeWZ = this.iceberg.z + (typeof this.iceberg.treeLocalZ === 'number' ? this.iceberg.treeLocalZ : -0.82);
      const treeR = (this.iceberg.treeRadius || 1.78) + 0.35;
      return Math.hypot(px - treeWX, pz - treeWZ) <= treeR;
    }

    // 1) 해변 선베드·의자·돗자리 (worldX/worldZ 및 propX/propZ 반경 1.55m 이내)
    if (Array.isArray(this.publicSunbeds)) {
      for (let i = 0; i < this.publicSunbeds.length; i++) {
        const sb = this.publicSunbeds[i];
        if (!sb) continue;
        if (Number.isFinite(sb.worldX) && Number.isFinite(sb.worldZ)) {
          if (Math.hypot(px - sb.worldX, pz - sb.worldZ) <= 1.55) return true;
        }
        if (Number.isFinite(sb.propX) && Number.isFinite(sb.propZ)) {
          if (Math.hypot(px - sb.propX, pz - sb.propZ) <= 1.55) return true;
        }
      }
    }

    // 2) 해변 모닥불 중심(반경 4.3m, 개발계 확장 18석 4.6m 이내) 및 개별 모닥불 통나무/조개방석(반경 1.25m 이내)
    if (this.hotSpring) {
      const fireExcludeRadius = this._isMochiCampfireFeatureOn() ? 4.6 : 4.3;
      if (Number.isFinite(this.hotSpring.x) && Number.isFinite(this.hotSpring.z)) {
        if (Math.hypot(px - this.hotSpring.x, pz - this.hotSpring.z) <= fireExcludeRadius) return true;
      }
      if (Array.isArray(this.hotSpring.seats)) {
        for (let i = 0; i < this.hotSpring.seats.length; i++) {
          const seat = this.hotSpring.seats[i];
          if (!seat) continue;
          if (Number.isFinite(seat.worldX) && Number.isFinite(seat.worldZ)) {
            if (Math.hypot(px - seat.worldX, pz - seat.worldZ) <= 1.25) return true;
          }
        }
      }
    }

    // 3) 스파클라 통/푯말 (반경 1.45m 이내)
    if (typeof this.getSparklerBucketWorldPos === 'function') {
      const sbPos = this.getSparklerBucketWorldPos();
      if (sbPos && Number.isFinite(sbPos.x) && Number.isFinite(sbPos.z)) {
        if (Math.hypot(px - sbPos.x, pz - sbPos.z) <= 1.45) return true;
      }
    }

    // 3-B) 보따리 물범 모찌 & LED 전자시계 (각 반경 1.45m 이내 조개편지 겹침 방지)
    if (this.dalsuMerchant) {
      const dm = this.dalsuMerchant;
      const bx = Number.isFinite(dm.bodyX) ? dm.bodyX : dm.x;
      const bz = Number.isFinite(dm.bodyZ) ? dm.bodyZ : dm.z;
      if (Math.hypot(px - bx, pz - bz) <= 1.45) return true;
      if (Number.isFinite(dm.clockWorldX) && Number.isFinite(dm.clockWorldZ)) {
        if (Math.hypot(px - dm.clockWorldX, pz - dm.clockWorldZ) <= 1.45) return true;
      }
    }

    // 4) 장소 이동 이정표 (반경 1.5m 이내)
    if (this.mapSignpost) {
      const mx = Number.isFinite(this.mapSignpost.x)
        ? this.mapSignpost.x
        : (this.mapSignpost.group && this.mapSignpost.group.position ? this.mapSignpost.group.position.x : NaN);
      const mz = Number.isFinite(this.mapSignpost.z)
        ? this.mapSignpost.z
        : (this.mapSignpost.group && this.mapSignpost.group.position ? this.mapSignpost.group.position.z : NaN);
      if (Number.isFinite(mx) && Number.isFinite(mz) && Math.hypot(px - mx, pz - mz) <= 1.5) {
        return true;
      }
    }
    if (Array.isArray(this.mapSignpostGroups)) {
      for (let i = 0; i < this.mapSignpostGroups.length; i++) {
        const grp = this.mapSignpostGroups[i];
        if (grp && grp.position && Math.hypot(px - grp.position.x, pz - grp.position.z) <= 1.5) {
          return true;
        }
      }
    }

    // 5) 해변 고정 NPC (반경 1.25m 이내)
    if (window.oceanApp && Array.isArray(window.oceanApp.npcs)) {
      const npcs = window.oceanApp.npcs;
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (!n) continue;
        if (n.restSeat && Number.isFinite(n.restSeat.worldX) && Number.isFinite(n.restSeat.worldZ)) {
          if (Math.hypot(px - n.restSeat.worldX, pz - n.restSeat.worldZ) <= 1.25) return true;
        }
        if (n.residentTowel && n.residentTowel.group) {
          const tp = n.residentTowel.group.position;
          if (Math.hypot(px - tp.x, pz - tp.z) <= 1.25) return true;
        }
        if (n.char && n.char.group) {
          const np = n.char.group.position;
          if (Math.hypot(px - np.x, pz - np.z) <= 1.25) return true;
        }
      }
    }

    return false;
  }

  findSafeShellLetterPosition(x, z) {
    const sx = Number.isFinite(x) ? x : 0;
    const sz = Number.isFinite(z) ? z : 10.5;
    if (this._isIcebergShellArea(sx, sz)) {
      const ice = this.iceberg;
      const treeWX = ice.x + (typeof ice.treeLocalX === 'number' ? ice.treeLocalX : -0.72);
      const treeWZ = ice.z + (typeof ice.treeLocalZ === 'number' ? ice.treeLocalZ : -0.82);
      const minTreeR = (ice.treeRadius || 1.78) + 0.42;
      const tdx = sx - treeWX;
      const tdz = sz - treeWZ;
      const tAng = Math.hypot(tdx, tdz) > 0.01 ? Math.atan2(tdz, tdx) : 0.78;
      let nx = treeWX + Math.cos(tAng) * minTreeR;
      let nz = treeWZ + Math.sin(tAng) * minTreeR;
      const idx = nx - ice.x;
      const idz = nz - ice.z;
      const ir = Math.hypot(idx, idz);
      const maxIceR = (ice.radius || 4.65) * 0.78;
      if (ir > maxIceR) {
        nx = ice.x + (idx / ir) * maxIceR;
        nz = ice.z + (idz / ir) * maxIceR;
      }
      return { x: nx, z: nz };
    }
    if (!this.isBlockedForShellLetter(sx, sz)) {
      return { x: sx, z: sz };
    }
    const baseAng = Math.atan2(sz, sx);
    for (let dist = 0.6; dist <= 8.5; dist += 0.45) {
      const steps = 16;
      for (let s = 0; s < steps; s++) {
        const offset = (s % 2 === 0 ? 1 : -1) * Math.ceil(s / 2) * ((Math.PI * 2) / steps);
        const ang = baseAng + offset;
        const nx = sx + Math.cos(ang) * dist;
        const nz = sz + Math.sin(ang) * dist;
        const nr = Math.hypot(nx, nz);
        if (nr > 17.8 || nr < 1.5) continue;
        if (this.getGroundHeight(nx, nz) < 0.04) continue;
        if (!this.isBlockedForShellLetter(nx, nz)) {
          return { x: nx, z: nz };
        }
      }
    }
    return { x: sx, z: sz };
  }

  _getUprightHeartGeo() {
    if (this._uprightHeartGeo) return this._uprightHeartGeo;
    const THREE = window.THREE;
    const s = new THREE.Shape();
    s.moveTo(0, -0.042);
    s.bezierCurveTo(-0.012, -0.052, -0.058, -0.022, -0.058, 0.014);
    s.bezierCurveTo(-0.058, 0.042, -0.022, 0.054, 0, 0.026);
    s.bezierCurveTo(0.022, 0.054, 0.058, 0.042, 0.058, 0.014);
    s.bezierCurveTo(0.058, -0.022, 0.012, -0.052, 0, -0.042);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.018,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.009,
      bevelThickness: 0.009
    });
    geo.center();
    this._uprightHeartGeo = geo;
    return geo;
  }

  _buildSingleShellOrnamentMesh(kindDef, isLetter = false) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const matP = this._makeSoftMat(kindDef.primary || '#ff9ebb', { roughness: 0.44 });
    const matS = this._makeSoftMat(kindDef.secondary || '#ffe5ec', { roughness: 0.36 });

    if (isLetter) {
      // ① 바닥 은은한 그림자 디스크 (노란색 원반 테두리 제거)
      const shadowDisc = this._createContactShadowDisc(0.28, 0.26, 0.38);
      shadowDisc.position.y = 0.005;
      g.add(shadowDisc);

      // ② 파스텔 연보라(라벤더 퍼플) 패각 & 진주빛 화이트 안감 & 소프트 라벤더 부채살
      const lavenderShellMat = new THREE.MeshPhongMaterial({
        color: 0xb79ced,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.26,
        specular: 0xf3e8ff,
        shininess: 95
      });
      const pearlWhiteMat = new THREE.MeshPhongMaterial({
        color: 0xfaf5ff,
        emissive: 0xf3e8ff,
        emissiveIntensity: 0.28,
        specular: 0xffffff,
        shininess: 110
      });
      const softRibMat = new THREE.MeshPhongMaterial({
        color: 0xe9d5ff,
        emissive: 0xc084fc,
        emissiveIntensity: 0.25,
        specular: 0xffffff,
        shininess: 100
      });

      const botValve = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), lavenderShellMat);
      botValve.scale.set(1.42, 0.40, 1.22);
      botValve.position.y = 0.042;
      g.add(botValve);

      const botLining = new THREE.Mesh(new THREE.SphereGeometry(0.172, 14, 10), pearlWhiteMat);
      botLining.scale.set(1.34, 0.30, 1.12);
      botLining.position.set(0, 0.058, 0.01);
      g.add(botLining);

      for (let r = -3; r <= 3; r++) {
        const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.20, 4, 6), softRibMat);
        rib.rotation.x = Math.PI / 2;
        rib.rotation.z = r * 0.19;
        rib.position.set(r * 0.043, 0.072, 0.018);
        g.add(rib);
      }

      const topGroup = new THREE.Group();
      topGroup.position.set(0, 0.076, -0.135);
      topGroup.rotation.x = -0.76;
      const topValve = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), lavenderShellMat);
      topValve.scale.set(1.38, 0.36, 1.16);
      topValve.position.set(0, 0.038, 0.10);
      topGroup.add(topValve);
      const topLining = new THREE.Mesh(new THREE.SphereGeometry(0.168, 14, 10), pearlWhiteMat);
      topLining.scale.set(1.30, 0.26, 1.06);
      topLining.position.set(0, 0.026, 0.105);
      topGroup.add(topLining);
      for (let r = -2; r <= 2; r++) {
        const topRib = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.18, 4, 6), softRibMat);
        topRib.rotation.x = Math.PI / 2;
        topRib.rotation.z = r * 0.22;
        topRib.position.set(r * 0.044, 0.060, 0.10);
        topGroup.add(topRib);
      }
      g.add(topGroup);

      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.075), softRibMat);
      hinge.position.set(0, 0.054, -0.175);
      g.add(hinge);

      // 조개 안쪽 양옆 진주알 (화이트 진주 & 연분홍 진주)
      const whitePearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 12),
        new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xf3e8ff, emissiveIntensity: 0.35, specular: 0xffffff, shininess: 120 })
      );
      whitePearl.position.set(-0.12, 0.09, 0.04);
      g.add(whitePearl);

      const pinkPearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 12, 12),
        new THREE.MeshPhongMaterial({ color: 0xfbcfe8, emissive: 0xf472b6, emissiveIntensity: 0.32, specular: 0xffffff, shininess: 120 })
      );
      pinkPearl.position.set(0.12, 0.086, 0.045);
      g.add(pinkPearl);

      // ③ 조개 품 안의 아이보리 화이트 편지 봉투 + 연보라 리본 + 정방향 핑크 하트 실링
      const envGroup = new THREE.Group();
      envGroup.position.set(0, 0.148, 0.02);
      envGroup.rotation.x = -0.26;

      const envMat = new THREE.MeshPhongMaterial({
        color: 0xfffdf9,
        emissive: 0xfaf5ff,
        emissiveIntensity: 0.38,
        specular: 0xffffff,
        shininess: 90
      });
      const envBody = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.155, 0.03), envMat);
      envGroup.add(envBody);

      const ribbonMat = new THREE.MeshPhongMaterial({
        color: 0xd8b4fe,
        emissive: 0xa855f7,
        emissiveIntensity: 0.28
      });
      const ribbonH = new THREE.Mesh(new THREE.BoxGeometry(0.236, 0.020, 0.034), ribbonMat);
      envGroup.add(ribbonH);
      const ribbonV = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.161, 0.034), ribbonMat);
      envGroup.add(ribbonV);

      const heartSealMat = new THREE.MeshPhongMaterial({
        color: 0xff4d79,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.55,
        specular: 0xffffff,
        shininess: 120
      });
      const uprightHeartGeo = this._getUprightHeartGeo();
      const heartFront = new THREE.Mesh(uprightHeartGeo, heartSealMat);
      heartFront.scale.set(0.42, 0.42, 0.38);
      heartFront.position.set(0, 0.004, 0.018);
      envGroup.add(heartFront);

      const heartBack = heartFront.clone();
      heartBack.position.z = -0.018;
      heartBack.rotation.y = Math.PI;
      envGroup.add(heartBack);

      g.add(envGroup);
    } else if (kindDef.id === 'pinkscallop' || kindDef.id === 'pink_scallop') {
      // 🌸 분홍 가리비: 아기자기한 부채꼴 주름 조개껍데기
      const valve = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), matP);
      valve.scale.set(1.22, 0.36, 1.05);
      valve.position.y = 0.04;
      g.add(valve);
      for (let r = -2; r <= 2; r++) {
        const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.18, 4, 6), matS);
        rib.rotation.x = Math.PI / 2;
        rib.rotation.z = r * 0.22;
        rib.position.set(r * 0.042, 0.068, 0.01);
        g.add(rib);
      }
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.06), matS);
      hinge.position.set(0, 0.04, -0.15);
      g.add(hinge);
    } else if (kindDef.id === 'conch') {
      // 🐚 달콤 소라껍데기: 겹겹이 말린 파스텔 나선 고동
      [0, 1, 2, 3].forEach(lv => {
        const s = 0.135 - lv * 0.028;
        const whorl = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.035, s), 12, 10), lv % 2 === 0 ? matP : matS);
        whorl.scale.set(1.15, 0.85, 1.0);
        whorl.position.set(0, 0.075, -0.09 + lv * 0.075);
        g.add(whorl);
      });
    } else if (kindDef.id === 'starfish') {
      // ⭐ 산호 별불가사리: 통통한 다섯 갈래 별과 도트 구슬
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.13, 6, 8), matP);
        arm.rotation.x = Math.PI / 2;
        arm.rotation.z = a;
        arm.position.set(Math.sin(a) * 0.075, 0.045, Math.cos(a) * 0.075);
        g.add(arm);
      }
      const centerDot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), matS);
      centerDot.scale.set(1, 0.65, 1);
      centerDot.position.y = 0.068;
      g.add(centerDot);
    } else if (kindDef.id === 'pearlclam') {
      // 🦪 진주 품은 조개: 살짝 열린 연보라 조개 속 반짝이는 하얀 진주알!
      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), matP);
      bot.scale.set(1.18, 0.32, 1.0);
      bot.position.y = 0.035;
      g.add(bot);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), matP);
      top.scale.set(1.15, 0.30, 0.98);
      top.position.set(0, 0.11, -0.05);
      top.rotation.x = -0.52;
      g.add(top);
      const pearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 12, 12),
        new THREE.MeshPhongMaterial({ color: 0xfffdf8, emissive: 0xffd6e8, emissiveIntensity: 0.28, specular: 0xffffff, shininess: 110 })
      );
      pearl.position.set(0, 0.09, 0.02);
      g.add(pearl);
    } else {
      // 💎 민트 바다유리: 파도에 둥글게 다듬어진 반투명 민트 보석 자갈
      const glassMat = new THREE.MeshPhongMaterial({
        color: kindDef.primary,
        emissive: '#1ca3b8',
        emissiveIntensity: 0.24,
        specular: 0xffffff,
        shininess: 120,
        transparent: true,
        opacity: 0.88
      });
      const gemMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.135, 1), glassMat);
      gemMain.scale.set(1.22, 0.54, 0.95);
      gemMain.position.set(-0.03, 0.06, 0);
      g.add(gemMain);
      const gemSub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), matS);
      gemSub.scale.set(1.1, 0.52, 0.95);
      gemSub.position.set(0.11, 0.042, 0.05);
      g.add(gemSub);
    }

    // 조개편지는 1.65배 커진 외형에 맞춰 넉넉한 히트 구체(반경 0.32m), 일반 조개는 반경 0.20m 적용
    if (!this._shellHitGeo) {
      this._shellHitGeo = new THREE.SphereGeometry(0.20, 8, 8);
      this._shellHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }
    if (!this._shellLetterHitGeo) {
      this._shellLetterHitGeo = new THREE.SphereGeometry(0.32, 8, 8);
    }
    const hitSphere = new THREE.Mesh(isLetter ? this._shellLetterHitGeo : this._shellHitGeo, this._shellHitMat);
    hitSphere.position.y = isLetter ? 0.14 : 0.08;
    g.add(hitSphere);
    g.userData.hitMesh = hitSphere;

    return g;
  }

  _buildShellLetterAura(isRead = false) {
    const THREE = window.THREE;
    const msgAura = new THREE.Group();
    const innerRingGeo = this._msgShellInnerRingGeo || (this._msgShellInnerRingGeo = new THREE.RingGeometry(0.27, 0.315, 32));
    const outerRingGeo = this._msgShellRingGeo || (this._msgShellRingGeo = new THREE.RingGeometry(0.35, 0.385, 32));
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd8b4fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const innerRing = new THREE.Mesh(innerRingGeo, ringMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.017;
    msgAura.add(innerRing);

    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    msgAura.add(outerRing);

    // 공중에서 빙글빙글 돌며 위치를 알려주는 정방향 3D 입체 하트 (노란 링 제거)
    const heartGeo = this._getUprightHeartGeo();
    const envMat = new THREE.MeshPhongMaterial({
      color: 0xff4d79,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.58,
      specular: 0xffffff,
      shininess: 125
    });
    const noteOrb = new THREE.Mesh(heartGeo, envMat);
    noteOrb.scale.setScalar(1.05);
    noteOrb.position.y = 0.38;

    msgAura.add(noteOrb);
    msgAura.userData.noteOrb = noteOrb;
    msgAura.userData.ringMat = ringMat;
    msgAura.userData.outerRingMat = outerRingMat;
    msgAura.visible = !isRead;
    return msgAura;
  }

  dropBeachShell(x, z, kindIndex = 0, skipSave = false, fixedRotY = null, meta = null) {
    const THREE = window.THREE;
    const opts = meta && typeof meta === 'object' ? meta : {};
    const msgText = opts.message ? String(opts.message).trim().slice(0, 80) : '';
    // 조개편지는 헷갈리지 않도록 오직 '분홍 가리비(kindIndex = 0)' 단 1종류로만 통일!
    const idx = msgText
      ? 0
      : (((Number(kindIndex) || 0) % BEACH_SHELL_KINDS.length + BEACH_SHELL_KINDS.length) % BEACH_SHELL_KINDS.length);
    const kindDef = BEACH_SHELL_KINDS[idx];

    let sx = Number.isFinite(x) ? x : 0;
    let sz = Number.isFinite(z) ? z : 10.5;
    if (this.iceberg && sx <= -24 && sz <= -24 && !this._isIcebergShellArea(sx, sz)) {
      sx = this.iceberg.x + 0.6;
      sz = this.iceberg.z + 0.6;
    }
    const onIceberg = this._isIcebergShellArea(sx, sz);
    if (onIceberg) {
      const ice = this.iceberg;
      const idx = sx - ice.x;
      const idz = sz - ice.z;
      const ir = Math.hypot(idx, idz);
      const maxIceR = (ice.radius || 4.65) * 0.78;
      if (ir > maxIceR && ir > 0.001) {
        sx = ice.x + (idx / ir) * maxIceR;
        sz = ice.z + (idz / ir) * maxIceR;
      }
      if (this.isBlockedForShellLetter(sx, sz)) {
        const safePos = this.findSafeShellLetterPosition(sx, sz);
        sx = safePos.x;
        sz = safePos.z;
      }
    } else {
      let r = Math.hypot(sx, sz);
      const baseAng = r > 0.01 ? Math.atan2(sz, sx) : Math.PI * 0.5;
      if (r > 18.2) {
        r = 17.8;
        sx = Math.cos(baseAng) * r;
        sz = Math.sin(baseAng) * r;
      }

      // 해안선 굴곡(만곡부) 물가 어디에 서 있더라도 마른 모래사장(높이 >= 0.03m) 안쪽으로 자동 보정하여 100% 놓기 성공 보장!
      let guard = 0;
      while (this.getGroundHeight(sx, sz) < 0.03 && r > 1.2 && guard < 36) {
        r = Math.max(1.2, r - 0.36);
        sx = Math.cos(baseAng) * r;
        sz = Math.sin(baseAng) * r;
        guard++;
      }

      // 의자·돗자리·모닥불·스파클라·이정표 등 상호작용 반경 안에 겹쳐 있다면 반경 바깥의 가장 가까운 빈 모래사장 위치로 자동 보정
      if (this.isBlockedForShellLetter(sx, sz)) {
        const safePos = this.findSafeShellLetterPosition(sx, sz);
        sx = safePos.x;
        sz = safePos.z;
      }
    }

    // 캐릭터 발아래 정확한 위치(sx, sz)에 놓이도록 수평 밀어내기 없이 겹침 수만 계산해 높이(stackLift)로 깜빡임 방지
    let overlapCount = 0;
    for (let i = 0; i < this.droppedShells.length; i++) {
      const other = this.droppedShells[i];
      if (Math.hypot(other.x - sx, other.z - sz) < 0.12) {
        overlapCount++;
      }
    }

    const groundY = onIceberg
      ? (this.getIcebergSurfaceY(sx, sz) ?? (1.88 + (this.iceberg.bobOffset || 0)))
      : Math.max(0.02, this.getGroundHeight(sx, sz));

    if (this.droppedShells.length >= 160) {
      // 읽지 않은 메시지 조개는 지우지 않고 일반 조개부터 정리
      let removeIdx = this.droppedShells.findIndex(s => !s.message || s.isRead);
      if (removeIdx < 0) removeIdx = 0;
      const [oldest] = this.droppedShells.splice(removeIdx, 1);
      if (oldest && oldest.mesh) this.droppedShellGroup.remove(oldest.mesh);
    }

    const mesh = this._buildSingleShellOrnamentMesh(kindDef, Boolean(msgText));
    const stackLift = Math.min(0.06, overlapCount * 0.008);
    const rotY = fixedRotY !== null ? fixedRotY : Math.random() * Math.PI * 2;
    const baseY = groundY + 0.014 + stackLift;
    mesh.position.set(sx, baseY, sz);
    mesh.rotation.y = rotY;

    // 메시지가 담긴 조개에는 은은한 진주빛 테두리와 작은 편지 봉투 표시를 더해 누구나 알아보고 주워 읽을 수 있도록 연출!
    let msgAura = null;
    let washRing = null;
    if (msgText) {
      msgAura = this._buildShellLetterAura(Boolean(opts.isRead));
      mesh.add(msgAura);

      const wGeo = this._washShellRingGeo || (this._washShellRingGeo = new THREE.RingGeometry(0.24, 0.40, 28));
      washRing = new THREE.Mesh(
        wGeo,
        new THREE.MeshBasicMaterial({
          color: 0xbaf4ff,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      washRing.rotation.x = -Math.PI / 2;
      washRing.position.y = 0.022;
      washRing.visible = false;
      mesh.add(washRing);
    }

    this.droppedShellGroup.add(mesh);

    const isRead = Boolean(opts.isRead);
    const nowMs = Date.now();
    const createdAt = Number.isFinite(Number(opts.createdAt)) && Number(opts.createdAt) > 0
      ? Number(opts.createdAt)
      : nowMs;
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || (24 * 60 * 60 * 1000);
    const expiresAt = Number.isFinite(Number(opts.expiresAt)) && Number(opts.expiresAt) > 0
      ? Number(opts.expiresAt)
      : (createdAt + ttlMs);

    const item = {
      id: opts.id || ('sh_' + nowMs.toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
      kindIndex: idx,
      kindId: kindDef.id,
      icon: kindDef.icon,
      label: kindDef.label,
      x: sx,
      y: baseY,
      baseY,
      z: sz,
      onIceberg,
      stackLift,
      rotY,
      mesh,
      message: msgText,
      author: opts.author ? String(opts.author).slice(0, 20) : '',
      likes: Math.max(0, Math.floor(Number(opts.likes) || 0)),
      isNatural: Boolean(opts.isNatural),
      isSeedVisitor: Boolean(opts.isSeedVisitor),
      isRemote: Boolean(opts.isRemote),
      createdAt,
      expiresAt,
      isRead,
      washTimer: null,
      washDuration: 2.8,
      msgAura,
      washRing,
      popTimer: skipSave ? 0 : 0.28
    };
    mesh.traverse(c => { c.userData.droppedShell = item; });
    this.droppedShells.push(item);

    if (!skipSave) {
      mesh.scale.setScalar(0.25);
      this._saveBeachShells();
    }
    return item;
  }

  // 메시지 조개를 읽음 표시 (조개편지는 읽어도 바로 사라지지 않고 작성 후 24시간 뒤 자동 삭제되며, 읽은 뒤에는 오라와 하트 마커가 꺼짐)
  markShellMessageRead(item) {
    if (!item || !item.message) return false;
    if (item.msgAura) {
      item.msgAura.visible = false;
    }
    if (!item.isRead) {
      item.isRead = true;
      this._saveBeachShells();
      return true;
    }
    return false;
  }

  buildSanctuaryCheerShellMesh(opts = {}) {
    const THREE = window.THREE;
    const kindDef = BEACH_SHELL_KINDS[0] || { id: 'pink_scallop', icon: '🌸', label: _worldT('world.shell.pinkscallop', null, '분홍 가리비') };
    let sx = Number.isFinite(Number(opts.x)) ? Number(opts.x) : 0;
    let sz = Number.isFinite(Number(opts.z)) ? Number(opts.z) : 4.8;
    let r = Math.hypot(sx, sz);
    const baseAng = r > 0.01 ? Math.atan2(sz, sx) : Math.PI * 0.5;
    if (r > 8.2) {
      r = 8.0;
      sx = Math.cos(baseAng) * r;
      sz = Math.sin(baseAng) * r;
    }
    let guard = 0;
    while (this._getRealmGroundHeight('my_sanctuary', sx, sz) < 0.03 && r > 1.2 && guard < 28) {
      r = Math.max(1.2, r - 0.32);
      sx = Math.cos(baseAng) * r;
      sz = Math.sin(baseAng) * r;
      guard++;
    }
    const groundY = Math.max(0.02, this._getRealmGroundHeight('my_sanctuary', sx, sz));
    const rotY = Number.isFinite(Number(opts.rotY)) ? Number(opts.rotY) : Math.random() * Math.PI * 2;
    const isRead = Boolean(opts.isRead);

    const mesh = this._buildSingleShellOrnamentMesh(kindDef, true);
    const baseY = groundY + 0.014;
    mesh.position.set(sx, baseY, sz);
    mesh.rotation.y = rotY;

    const msgAura = this._buildShellLetterAura(isRead);
    mesh.add(msgAura);

    const entry = opts.entry || null;
    mesh.userData.sanctuaryCheerEntry = entry;
    mesh.userData.msgAura = msgAura;
    mesh.userData.popTimer = 0;
    mesh.userData.icon = kindDef.icon;
    mesh.userData.label = kindDef.label;
    mesh.traverse(c => {
      if (c && c.userData) {
        c.userData.sanctuaryCheerEntry = entry;
      }
    });
    mesh.mesh = mesh;
    mesh.msgAura = msgAura;
    return mesh;
  }

  pickDroppedShell(raycaster, maxDist = 32) {
    if (!raycaster || !raycaster.ray || this.droppedShells.length === 0) return null;

    // 1순위: 투명 히트 구체 및 조개 메쉬 직접 교차 판정
    if (this.droppedShellGroup && this.droppedShellGroup.children.length > 0 && typeof raycaster.intersectObjects === 'function') {
      const hits = raycaster.intersectObjects(this.droppedShellGroup.children, true);
      for (let h = 0; h < hits.length; h++) {
        if (hits[h].distance > maxDist) continue;
        let obj = hits[h].object;
        while (obj) {
          if (obj.userData && obj.userData.droppedShell && obj.userData.droppedShell.message) {
            return obj.userData.droppedShell;
          }
          obj = obj.parent;
        }
      }
    }

    // 2순위: 광선 근접 반경(0.22m) 정밀 판정으로 주변 모래 터치 시 오선택 방지
    const ray = raycaster.ray;
    let best = null;
    let bestPerpSq = 0.22 * 0.22;

    for (let i = this.droppedShells.length - 1; i >= 0; i--) {
      const item = this.droppedShells[i];
      if (!item || !item.mesh || !item.message) continue;
      const pos = item.mesh.position;
      const dx = pos.x - ray.origin.x;
      const dy = pos.y - ray.origin.y;
      const dz = pos.z - ray.origin.z;
      const camDistSq = dx * dx + dy * dy + dz * dz;
      if (camDistSq > maxDist * maxDist) continue;
      if (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z < 0) continue;

      const perpSq = ray.distanceSqToPoint(pos);
      if (perpSq <= bestPerpSq) {
        bestPerpSq = perpSq;
        best = item;
      }
    }
    return best;
  }

  pickupNearestDroppedShell(px, pz, maxDist = 4.2) {
    if (this.droppedShells.length === 0) return null;
    let best = null;
    let bestDist = maxDist;
    for (let i = this.droppedShells.length - 1; i >= 0; i--) {
      const item = this.droppedShells[i];
      if (!item) continue;
      const d = Math.hypot(item.x - px, item.z - pz);
      if (d <= bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best ? this.pickupShellItem(best) : null;
  }

  pickupShellItem(item) {
    if (!item) return null;
    const idx = this.droppedShells.indexOf(item);
    if (idx >= 0) {
      this.droppedShells.splice(idx, 1);
    }
    if (item.mesh) {
      this.droppedShellGroup.remove(item.mesh);
    }
    this._saveBeachShells();
    return item;
  }

  _saveBeachShells() {
    if (window.oceanApp && typeof window.oceanApp.onBeachShellsChanged === 'function') {
      window.oceanApp.onBeachShellsChanged();
    }
  }

  clearBeachShells() {
    if (this.droppedShells && this.droppedShells.length > 0) {
      for (let i = 0; i < this.droppedShells.length; i++) {
        const it = this.droppedShells[i];
        if (it && it.mesh && this.droppedShellGroup) {
          this.droppedShellGroup.remove(it.mesh);
        }
      }
    }
    this.droppedShells = [];
  }

  exportBeachShells() {
    return [];
  }

  importBeachShells(_list) {
    this.clearBeachShells();
  }

  placeBeachTowel(x, z, rotY = 0) {
    if (!this.beachTowel) return null;
    let tx = Number.isFinite(x) ? x : 0;
    let tz = Number.isFinite(z) ? z : 11.2;
    const onIceberg = Boolean(
      this.iceberg && (
        (this.isOnIceberg && this.isOnIceberg(tx, tz)) ||
        Math.hypot(tx - this.iceberg.x, tz - this.iceberg.z) <= (this.iceberg.radius || 4.65) + 1.2
      )
    );
    let ty = 0.08;
    let slopeX = 0;

    if (onIceberg) {
      const ice = this.iceberg;
      const treeWX = ice.x + (typeof ice.treeLocalX === 'number' ? ice.treeLocalX : -0.72);
      const treeWZ = ice.z + (typeof ice.treeLocalZ === 'number' ? ice.treeLocalZ : -0.82);
      const minTreeR = (ice.treeRadius || 1.78) + 0.62;
      const tdx = tx - treeWX;
      const tdz = tz - treeWZ;
      const tDist = Math.hypot(tdx, tdz);
      if (tDist < minTreeR) {
        const tAng = tDist > 0.01 ? Math.atan2(tdz, tdx) : 0.78;
        tx = treeWX + Math.cos(tAng) * minTreeR;
        tz = treeWZ + Math.sin(tAng) * minTreeR;
      }
      const idx = tx - ice.x;
      const idz = tz - ice.z;
      const ir = Math.hypot(idx, idz);
      const maxIceR = (ice.radius || 4.65) * 0.72;
      if (ir > maxIceR && ir > 0.001) {
        tx = ice.x + (idx / ir) * maxIceR;
        tz = ice.z + (idz / ir) * maxIceR;
      }
      ty = (this.getIcebergSurfaceY && this.getIcebergSurfaceY(tx, tz)) ?? (1.88 + (ice.bobOffset || 0));
      const hF = (this.getIcebergSurfaceY && this.getIcebergSurfaceY(tx + Math.sin(rotY) * 0.4, tz + Math.cos(rotY) * 0.4)) ?? ty;
      const hB = (this.getIcebergSurfaceY && this.getIcebergSurfaceY(tx - Math.sin(rotY) * 0.4, tz - Math.cos(rotY) * 0.4)) ?? ty;
      slopeX = Math.atan2(hB - hF, 0.8) * 0.55;
    } else {
      let r = Math.hypot(tx, tz);
      const ang = r > 0.01 ? Math.atan2(tz, tx) : Math.PI * 0.5;
      if (r > 16.8) {
        r = 16.0;
        tx = Math.cos(ang) * r;
        tz = Math.sin(ang) * r;
      }

      // 해안 만곡부 물가에 서 있어도 파도에 젖지 않는 보송한 백사장(높이 >= 0.14m)을 자동으로 찾아 100% 타올 펴기 성공!
      let guard = 0;
      while (this.getGroundHeight(tx, tz) < 0.14 && r > 1.5 && guard < 36) {
        r = Math.max(1.5, r - 0.38);
        tx = Math.cos(ang) * r;
        tz = Math.sin(ang) * r;
        guard++;
      }
      ty = Math.max(0.08, this.getGroundHeight(tx, tz));

      // 해변 모래 경사면에 자연스럽게 밀착되도록 미세 기울기 계산
      const hF = this.getGroundHeight(tx + Math.sin(rotY) * 0.5, tz + Math.cos(rotY) * 0.5);
      const hB = this.getGroundHeight(tx - Math.sin(rotY) * 0.5, tz - Math.cos(rotY) * 0.5);
      slopeX = Math.atan2(hB - hF, 1.0) * 0.65;
    }

    const tg = this.beachTowel.group;
    tg.position.set(tx, ty + 0.015, tz);
    tg.rotation.set(slopeX, rotY, 0);
    tg.visible = true;

    this.beachTowel.active = true;
    this.beachTowel.onIceberg = onIceberg;
    this.beachTowel.x = tx;
    this.beachTowel.y = ty;
    this.beachTowel.z = tz;
    this.beachTowel.rotY = rotY;
    return this.beachTowel;
  }

  removeBeachTowel() {
    if (!this.beachTowel) return;
    this.beachTowel.active = false;
    this.beachTowel.group.visible = false;
  }

  createRemoteBeachTowel() {
    if (!this.beachTowel || !this.beachTowel.group || !this.publicSpaceGroup) return null;
    const clone = this.beachTowel.group.clone(true);
    clone.visible = false;
    this.publicSpaceGroup.add(clone);
    return clone;
  }

  updateRemoteBeachTowel(towelGroup, x, z, rotY = 0, visible = false) {
    if (!towelGroup) return;
    if (!visible) {
      towelGroup.visible = false;
      return;
    }
    const tx = Number.isFinite(x) ? x : 0;
    const tz = Number.isFinite(z) ? z : 11.2;
    const onIce = Boolean(this.isOnIceberg && this.isOnIceberg(tx, tz) && this.getIcebergSurfaceY);
    const ty = onIce
      ? (this.getIcebergSurfaceY(tx, tz) ?? 1.88)
      : Math.max(0.08, this.getGroundHeight(tx, tz));
    const hF = onIce
      ? (this.getIcebergSurfaceY(tx + Math.sin(rotY) * 0.4, tz + Math.cos(rotY) * 0.4) ?? ty)
      : this.getGroundHeight(tx + Math.sin(rotY) * 0.5, tz + Math.cos(rotY) * 0.5);
    const hB = onIce
      ? (this.getIcebergSurfaceY(tx - Math.sin(rotY) * 0.4, tz - Math.cos(rotY) * 0.4) ?? ty)
      : this.getGroundHeight(tx - Math.sin(rotY) * 0.5, tz - Math.cos(rotY) * 0.5);
    const slopeX = Math.atan2(hB - hF, 1.0) * 0.65;
    towelGroup.position.set(tx, ty + 0.015, tz);
    towelGroup.rotation.set(slopeX, rotY, 0);
    towelGroup.visible = true;
  }

  disposeRemoteBeachTowel(towelGroup) {
    if (!towelGroup) return;
    towelGroup.visible = false;
    if (towelGroup.parent) {
      towelGroup.parent.remove(towelGroup);
    }
  }

  // =====================================================================
  // 1) 바닷속(31.5, 32.5) 심플 『물섬 · MULSEOM 물고기 동상』 (착석 슬롯 없음)
  // =====================================================================
  _buildUnderwaterBubbleSpring() {
    const THREE = window.THREE;
    const hx = 31.5;
    const hz = 32.5;
    const hy = this.getGroundHeight(hx, hz);

    const uwGroup = new THREE.Group();
    uwGroup.position.set(hx, hy, hz);

    // 1. 바닥 그림자 디스크
    const baseShadow = this._createContactShadowDisc(3.2, 3.2, 0.4);
    baseShadow.position.y = 0.015;
    uwGroup.add(baseShadow);

    // 해변(원점 0, 0) 쪽을 정면(+Z)으로 바라보도록 회전 정렬된 동상 본체 그룹
    const monumentWrap = new THREE.Group();
    monumentWrap.rotation.y = Math.atan2(-hx, -hz);
    uwGroup.add(monumentWrap);

    // 2. 심플한 2단 석조 받침대 (Pedestal) — 밝은 회백색·청록 대리석 톤
    const pedestalMat = this._makeSoftMat('#dce8e6', {
      roughness: 0.55,
      metalness: 0.06
    });

    // 아래 받침단 (y = 0.2)
    const lowerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 2.0, 0.4, 16),
      pedestalMat
    );
    lowerBase.position.y = 0.2;
    lowerBase.castShadow = true;
    lowerBase.receiveShadow = true;
    monumentWrap.add(lowerBase);

    // 중앙 기둥 (y = 1.05)
    const centerPillar = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.3, 1.4),
      pedestalMat
    );
    centerPillar.position.y = 1.05;
    centerPillar.castShadow = true;
    centerPillar.receiveShadow = true;
    monumentWrap.add(centerPillar);

    // 상판 받침 (y = 1.8)
    const upperCap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.1, 0.22, 16),
      pedestalMat
    );
    upperCap.position.y = 1.8;
    upperCap.castShadow = true;
    upperCap.receiveShadow = true;
    monumentWrap.add(upperCap);

    // 기단 발치에 작은 파스텔 산호 3송이만 살짝 곁들여 바닥과 자연스럽게 어우러지게 구성
    const coralPinkMat = this._makeSoftMat('#ffa8c5', {
      emissive: new THREE.Color('#ff7aa2'),
      emissiveIntensity: 0.10,
      roughness: 0.46
    });
    const coralMintMat = this._makeSoftMat('#82ebd8', {
      emissive: new THREE.Color('#38d9a9'),
      emissiveIntensity: 0.12,
      roughness: 0.44
    });
    const coralLavMat = this._makeSoftMat('#c8b6ff', {
      emissive: new THREE.Color('#9d75ff'),
      emissiveIntensity: 0.10,
      roughness: 0.46
    });
    const footCorals = [
      { x: 1.58, z: 0.88, rotY: 0.4, mat: coralPinkMat, sc: 0.72 },
      { x: -1.62, z: 0.76, rotY: -0.5, mat: coralMintMat, sc: 0.68 },
      { x: 0.35, z: -1.72, rotY: 1.8, mat: coralLavMat, sc: 0.64 }
    ];
    footCorals.forEach((fc) => {
      const cWrap = new THREE.Group();
      cWrap.position.set(fc.x, 0.02, fc.z);
      cWrap.rotation.y = fc.rotY;
      for (let b = 0; b < 3; b++) {
        const stalk = new THREE.Mesh(this._geos.coralBranch, fc.mat);
        stalk.scale.set(0.62 * fc.sc, (0.72 + b * 0.14) * fc.sc, 0.62 * fc.sc);
        stalk.position.set((-0.14 + b * 0.14) * fc.sc, 0.14 * fc.sc, ((b % 2) * 0.08) * fc.sc);
        stalk.rotation.z = (b - 1) * 0.22;
        cWrap.add(stalk);
      }
      monumentWrap.add(cWrap);
    });

    // 3. 기단 정면 『물섬 / MULSEOM』 각인 명패 (중앙 기둥 정면 y = 1.08)
    const plaqueFrameMat = new THREE.MeshStandardMaterial({
      color: 0x3b5963,
      emissive: 0x162c34,
      emissiveIntensity: 0.12,
      roughness: 0.42,
      metalness: 0.36
    });
    const plaqueBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.62, 0.08),
      plaqueFrameMat
    );
    plaqueBox.position.set(0, 1.08, 0.71);
    monumentWrap.add(plaqueBox);

    const plaqueTex = window.Game.createBakedTexture(512, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.0, '#1e3a46');
      bg.addColorStop(1.0, '#132832');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 깔끔한 이중 테두리 라인
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.72)';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = 'rgba(220, 232, 230, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 위쪽: 물 섬 (크고 단정한 굵은 글씨, 밝은 크림화이트 #ffffff)
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 8;
      ctx.font = '800 86px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      ctx.fillText('물 섬', w * 0.5, h * 0.41);

      // 아래쪽: M U L S E O M (깔끔한 영문 서브 타이틀, 은은한 골드 #ffe082)
      ctx.fillStyle = '#ffe082';
      ctx.shadowBlur = 6;
      ctx.font = '700 34px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText('M U L S E O M', w * 0.5, h * 0.74);
    });

    const plaqueFront = new THREE.Mesh(
      new THREE.PlaneGeometry(1.27, 0.54),
      new THREE.MeshBasicMaterial({
        map: plaqueTex
      })
    );
    plaqueFront.position.set(0, 1.08, 0.752);
    monumentWrap.add(plaqueFront);

    // 4. 기단 위 『물고기 동상 1개』 (y = 2.55, 성체 복어 + 베일 꼬리 + 왕관)
    const statueStoneMat = new THREE.MeshStandardMaterial({
      color: 0xeef7f6,
      emissive: 0x2ec4b6,
      emissiveIntensity: 0.12,
      roughness: 0.35,
      metalness: 0.15,
      side: THREE.DoubleSide
    });
    const statueCrownMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.16,
      roughness: 0.28,
      metalness: 0.55,
      side: THREE.DoubleSide
    });

    const statueFish = this.buildCustomFishMesh({
      species: 'puffer',
      stage: 'adult',
      finShape: 'veil',
      accessory: 'crown',
      aura: 'none'
    });
    statueFish.scale.setScalar(2.1);
    statueFish.position.set(0, 2.55, 0);

    // buildCustomFishMesh에서 'crown'이 꼬마문어(octopus_buddy)로 매핑되므로,
    // 동상 정수리(headMount)에는 깔끔한 왕관(Gold Crown) 조형을 장착하고 왕관만 골드 톤으로 지정
    const ud = statueFish.userData || {};
    if (ud.animWrap) {
      const geos = this._ensureCustomFishGeos();
      ud.animWrap.children.forEach((ch) => {
        if (ch && ch.isGroup && ch.position.y > 0.18 && ch.children.length > 0) {
          ch.clear();
          const crownGrp = new THREE.Group();
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.122, 0.058, 16), statueCrownMat);
          band.position.y = 0.028;
          band.userData.isStatueCrown = true;
          crownGrp.add(band);

          const rim = new THREE.Mesh(geos.unitTorusThick16, statueCrownMat);
          rim.scale.set(0.128, 0.128, 0.085);
          rim.rotation.x = Math.PI * 0.5;
          rim.position.y = 0.006;
          rim.userData.isStatueCrown = true;
          crownGrp.add(rim);

          const prongCount = 5;
          for (let p = 0; p < prongCount; p++) {
            const pa = (p / prongCount) * Math.PI * 2 + Math.PI * 0.5;
            const prong = new THREE.Mesh(geos.unitCone8, statueCrownMat);
            prong.scale.set(0.036, 0.068, 0.036);
            prong.position.set(Math.cos(pa) * 0.122, 0.078, Math.sin(pa) * 0.122);
            prong.userData.isStatueCrown = true;
            const tipPearl = new THREE.Mesh(geos.unitSphere8, statueCrownMat);
            tipPearl.scale.setScalar(0.018);
            tipPearl.position.set(Math.cos(pa) * 0.125, 0.114, Math.sin(pa) * 0.125);
            tipPearl.userData.isStatueCrown = true;
            crownGrp.add(prong, tipPearl);
          }
          ch.add(crownGrp);
        }
      });
    }

    if (ud.hitMesh) {
      ud.hitMesh.visible = false;
      ud.hitMesh.raycast = () => {};
      if (ud.hitMesh.parent) ud.hitMesh.parent.remove(ud.hitMesh);
    }
    if (Array.isArray(ud.blushMeshes)) {
      ud.blushMeshes.forEach((bm) => {
        if (bm) bm.visible = false;
      });
    }
    if (Array.isArray(ud.happyEyeArcs)) {
      ud.happyEyeArcs.forEach((hm) => {
        if (hm) hm.visible = false;
      });
    }

    statueFish.traverse((child) => {
      if (!child || !child.isMesh) return;
      if (child.userData && child.userData.isSanctuaryCustomFish) {
        child.visible = false;
        child.raycast = () => {};
        return;
      }
      if (child.userData && child.userData.isStatueCrown) {
        child.material = statueCrownMat;
      } else if (child.userData && child.userData.isFlushDecalMouth && child.material && child.material.map) {
        child.material = new THREE.MeshStandardMaterial({
          color: 0xcbe4e2,
          emissive: 0x2ec4b6,
          emissiveIntensity: 0.12,
          roughness: 0.35,
          metalness: 0.15,
          map: child.material.map,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3
        });
      } else {
        child.material = statueStoneMat;
      }
      child.castShadow = true;
      child.receiveShadow = true;
    });
    monumentWrap.add(statueFish);

    const statueHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, 3.6, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    statueHitMesh.position.set(0, 1.85, 0);
    statueHitMesh.userData.isMulseomStatueHit = true;
    monumentWrap.add(statueHitMesh);

    const uwLight = new THREE.PointLight(0x72efdd, 0, 12);
    uwLight.visible = true;
    uwLight.intensity = 0;
    uwLight.position.set(0, 2.2, 0);
    uwGroup.add(uwLight);

    // 5. 기단 주변에서 은은하게 올라오는 잔잔한 해저 기포(uwBubbles) 유지
    const ventOffsets = [
      { x: 1.55, z: 0.85 },
      { x: -1.55, z: 0.85 },
      { x: 0.0, z: -1.65 }
    ];
    const uwCount = 36;
    const uwGeo = new THREE.BufferGeometry();
    const uwPos = new Float32Array(uwCount * 3);
    for (let i = 0; i < uwCount; i++) {
      const v = ventOffsets[i % ventOffsets.length];
      uwPos[i * 3] = hx + v.x + (Math.random() - 0.5) * 0.35;
      uwPos[i * 3 + 1] = hy + 0.15 + Math.random() * Math.max(2.0, Math.abs(hy) - 0.4);
      uwPos[i * 3 + 2] = hz + v.z + (Math.random() - 0.5) * 0.35;
    }
    uwGeo.setAttribute('position', new THREE.BufferAttribute(uwPos, 3));

    const uwTex = window.Game.createBakedTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(24, 22, 2, 32, 32, 28);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
      g.addColorStop(0.5, 'rgba(184, 252, 246, 0.52)');
      g.addColorStop(1.0, 'rgba(184, 252, 246, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(32, 32, 28, 0, Math.PI * 2);
      ctx.fill();
    });
    const uwBubbles = new THREE.Points(
      uwGeo,
      new THREE.PointsMaterial({
        size: 0.18,
        map: uwTex,
        color: 0xe8fffe,
        transparent: true,
        opacity: 0.52,
        depthWrite: false
      })
    );
    this.scene.add(uwGroup);
    this.scene.add(uwBubbles);

    this.registerUnderwaterObstacle(hx, hy, hz, 2.0, 3.4, 'public');

    this.underwaterBubbleSpring = {
      x: hx,
      y: hy,
      z: hz,
      radius: 3.2,
      group: uwGroup,
      monumentWrap,
      statueFish,
      statueStoneMat,
      statueCrownMat,
      hitMesh: statueHitMesh,
      pulseTimer: 0,
      bubbles: uwBubbles,
      ventOffsets,
      causticCone: null,
      light: uwLight
    };
  }

  _isMochiCampfireFeatureOn() {
    if (typeof window !== 'undefined' && window.Game && window.Game.FEATURES && typeof window.Game.FEATURES.mochiQuizAndCampfire === 'boolean') {
      return window.Game.FEATURES.mochiQuizAndCampfire;
    }
    if (typeof mulseomFeatureOn === 'function') {
      return mulseomFeatureOn('mochiQuizAndCampfire');
    }
    return false;
  }

  // =====================================================================
  // 2) 메인 모래섬 해변(cx=9.2, cz=2.2) '🔥 해변 모닥불 & 통나무·조개방석 라운지'
  // =====================================================================
  _getStylizedFlameGeo(variant = 0) {
    if (!this._stylizedFlameGeos) this._stylizedFlameGeos = {};
    if (this._stylizedFlameGeos[variant]) return this._stylizedFlameGeos[variant];
    const THREE = window.THREE;
    const radialSegs = 20;
    const heightSegs = 28;
    const geo = new THREE.CylinderGeometry(0.003, 0.34, 1.0, radialSegs, heightSegs, true);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const h = Math.max(0, Math.min(1, v.y));
      const angle = Math.atan2(v.z, v.x);
      const belly = Math.sin(Math.pow(h, 0.58) * Math.PI);
      const taper = Math.pow(1 - h, 0.88);
      // 불꽃 둘레에 3~5개의 날렵한 불꽃 결(Tongue Ridges) 굴곡 부여
      const flutes = 1.0
        + 0.22 * Math.sin(angle * 3 + h * 4.2 + variant * 1.3) * Math.pow(h, 0.45)
        + 0.14 * Math.cos(angle * 5 - h * 5.5 + variant * 0.7) * Math.pow(h, 0.65);
      const profile = (0.30 * taper + 0.92 * belly) * (1 - 0.22 * h) * flutes;
      const sCurveX = Math.sin(h * Math.PI * 1.65 + variant * 1.25) * 0.16 * Math.pow(h, 1.18);
      const sCurveZ = Math.cos(h * Math.PI * 1.35 + variant * 0.85) * 0.11 * Math.pow(h, 1.25);
      v.x = v.x * profile * 1.08 + sCurveX;
      v.z = v.z * profile * 0.92 + sCurveZ;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    this._stylizedFlameGeos[variant] = geo;
    return geo;
  }

  _getFlameRibbonGeo(variant = 0) {
    if (!this._flameRibbonGeos) this._flameRibbonGeos = {};
    if (this._flameRibbonGeos[variant]) return this._flameRibbonGeos[variant];
    const THREE = window.THREE;
    const geo = new THREE.PlaneGeometry(0.88, 1.0, 14, 24);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const h = Math.max(0, Math.min(1, v.y));
      const u = v.x / 0.44; // -1 ~ 1
      const widthEnvelope = Math.sin(Math.pow(h, 0.52) * Math.PI) * (1.0 - 0.25 * h) + 0.22 * Math.pow(1 - h, 1.4);
      v.x = u * 0.44 * widthEnvelope + Math.sin(h * Math.PI * 1.8 + variant * 1.4) * 0.12 * Math.pow(h, 1.15);
      v.z = Math.sin(u * Math.PI * 0.65) * 0.11 * (1 - 0.4 * h)
        + Math.cos(h * Math.PI * 2.1 + variant * 0.9 + u * 1.2) * 0.08 * Math.pow(h, 1.1);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    this._flameRibbonGeos[variant] = geo;
    return geo;
  }

  _getDetailedFlameTexture(tier = 'mid') {
    if (!this._detailedFlameTextures) this._detailedFlameTextures = {};
    if (this._detailedFlameTextures[tier]) return this._detailedFlameTextures[tier];
    const tex = window.Game.createBakedTexture(256, 512, (ctx, w, h) => {
      if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, w, h);
      if (typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') {
        const g = ctx.createLinearGradient(0, h, 0, 0);
        if (tier === 'core') {
          g.addColorStop(0.0, 'rgba(255, 255, 235, 0.95)');
          g.addColorStop(0.6, 'rgba(255, 232, 120, 0.72)');
          g.addColorStop(1.0, 'rgba(255, 200, 60, 0.00)');
        } else if (tier === 'smoke') {
          g.addColorStop(0.0, 'rgba(215, 198, 190, 0.00)');
          g.addColorStop(0.5, 'rgba(205, 188, 180, 0.28)');
          g.addColorStop(1.0, 'rgba(180, 168, 165, 0.00)');
        } else {
          g.addColorStop(0.0, 'rgba(255, 220, 80, 0.88)');
          g.addColorStop(0.5, 'rgba(255, 128, 32, 0.68)');
          g.addColorStop(1.0, 'rgba(255, 60, 16, 0.00)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        return;
      }
      const imgData = ctx.createImageData(w, h);
      const data = imgData.data;

      for (let py = 0; py < h; py++) {
        // v: 0.0(바닥 뿌리) -> 1.0(불꽃 상단 끝)
        const v = 1.0 - (py / (h - 1));
        for (let px = 0; px < w; px++) {
          const u = px / (w - 1);
          const centeredU = (u - 0.5) * 2.0; // -1 ~ 1

          // 가로 가장자리 소프트 페더링 + 세로 불꽃 줄기(Filament) 물결
          const wave1 = Math.sin(v * 11.0 + u * 9.5) * 0.12 * Math.pow(v, 0.7);
          const wave2 = Math.cos(v * 17.5 - u * 12.0) * 0.08 * Math.pow(v, 0.9);
          const distFromCenter = Math.min(1.0, Math.abs(centeredU + wave1 + wave2));
          const edgeAlpha = Math.pow(Math.max(0, 1.0 - distFromCenter * distFromCenter), 1.45);

          // 여러 가닥의 내부 불꽃 혀(Streaks) 패턴으로 반투명 결 형성
          const streak1 = 0.5 + 0.5 * Math.sin((u + Math.sin(v * 5.2) * 0.08) * Math.PI * 6.0);
          const streak2 = 0.5 + 0.5 * Math.cos((u * 1.4 - Math.cos(v * 7.8) * 0.06) * Math.PI * 10.0);
          const filament = 0.52 + 0.32 * Math.pow(streak1, 1.6) + 0.16 * Math.pow(streak2, 2.0);

          // 수직 알파 프로파일: 뿌리(0~0.08)에서 부드럽게 시작 -> 중하단(0.1~0.45) 선명 -> 상단(0.45~1.0)으로 갈수록 반투명하게 소멸
          const bottomFade = Math.min(1.0, v / 0.09);
          const topFade = Math.pow(Math.max(0, 1.0 - Math.pow(v, 1.12)), 1.65) * (0.72 + 0.28 * filament);
          let alpha = bottomFade * topFade * (0.35 + 0.65 * edgeAlpha) * filament;

          let r = 255, g = 180, b = 40;
          if (tier === 'core') {
            // 중심 코어: 눈부신 백색 -> 레몬 크림 -> 골드 앰버
            r = 255;
            g = Math.round(255 - Math.pow(v, 0.85) * 42);
            b = Math.round(235 * Math.pow(Math.max(0, 1.0 - v * 1.15), 1.5) + 45);
            alpha = Math.min(1.0, alpha * 1.28);
          } else if (tier === 'mid') {
            // 중간 불길: 밝은 골드 옐로우 -> 선명한 오렌지 -> 반투명 다홍 끝단
            r = 255;
            g = Math.round(232 * Math.pow(1.0 - v * 0.72, 1.25));
            b = Math.round(96 * Math.pow(Math.max(0, 1.0 - v * 1.35), 2.0));
            alpha = Math.min(1.0, alpha * 1.12);
          } else if (tier === 'outer') {
            // 바깥 불길 베일: 오렌지 앰버 -> 딥 크림슨 레드 -> 반투명 열기
            r = Math.round(255 - Math.pow(v, 1.4) * 28);
            g = Math.round(165 * Math.pow(Math.max(0, 1.0 - v * 0.88), 1.45));
            b = Math.round(36 * Math.pow(Math.max(0, 1.0 - v * 1.5), 2.2));
            alpha = Math.min(1.0, alpha * 0.95);
          } else if (tier === 'smoke') {
            // 불꽃 끝에서 피어오르는 반투명 연기 아지랑이
            const smokeBell = Math.sin(v * Math.PI) * edgeAlpha * filament;
            r = Math.round(215 - v * 35);
            g = Math.round(198 - v * 30);
            b = Math.round(190 - v * 25);
            alpha = Math.min(0.32, smokeBell * 0.30);
          }

          const idx = (py * w + px) * 4;
          data[idx] = Math.max(0, Math.min(255, r));
          data[idx + 1] = Math.max(0, Math.min(255, g));
          data[idx + 2] = Math.max(0, Math.min(255, b));
          data[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    });
    tex.wrapS = window.THREE.ClampToEdgeWrapping;
    tex.wrapT = window.THREE.ClampToEdgeWrapping;
    this._detailedFlameTextures[tier] = tex;
    return tex;
  }

  _getCampfireLogMaterials() {
    if (this._campfireLogMats) return this._campfireLogMats;
    const THREE = window.THREE;
    // 1) 둥근 참나무 장작 껍질 + 안쪽 불길이 닿는 하단부의 강렬한 붉은 숯불 잉걸 균열
    const sideTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#ff8826');
      g.addColorStop(0.14, '#e04212');
      g.addColorStop(0.28, '#7a2c14');
      g.addColorStop(0.46, '#4c2c19');
      g.addColorStop(0.78, '#3d2212');
      g.addColorStop(1.00, '#2f190c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 굵은 나무껍질 세로 골
      for (let i = 0; i < 34; i++) {
        const x = (i / 34) * w;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 9, 4, 0.38)' : 'rgba(128, 82, 46, 0.18)';
        ctx.fillRect(x, h * 0.16, 2 + (i % 3), h * 0.84);
      }
      // 불길 쪽 붉게 갈라진 숯불 크랙 디테일
      ctx.strokeStyle = 'rgba(255, 130, 36, 0.65)';
      ctx.lineWidth = 2;
      for (let c = 0; c < 14; c++) {
        const cx = (c / 14) * w + 6;
        ctx.beginPath();
        ctx.moveTo(cx, h * 0.04);
        ctx.lineTo(cx + ((c % 2 === 0) ? 5 : -5), h * (0.22 + (c % 3) * 0.06));
        ctx.stroke();
      }
    });

    // 2) 도끼로 반을 쪼갠 밝은 황금·황토빛 장작 속살(Split Wood Grain) 텍스처 (레퍼런스 2번 스타일)
    const splitGrainTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#ff9a38');
      g.addColorStop(0.16, '#e66824');
      g.addColorStop(0.35, '#d9a166');
      g.addColorStop(0.72, '#c88d52');
      g.addColorStop(1.00, '#b3773e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 쪼갠 장작 특유의 결(Fine vertical wood fibers)
      for (let i = 0; i < 48; i++) {
        const x = (i / 48) * w;
        ctx.fillStyle = i % 3 === 0
          ? 'rgba(92, 48, 18, 0.24)'
          : (i % 2 === 0 ? 'rgba(255, 224, 178, 0.22)' : 'rgba(148, 86, 38, 0.18)');
        ctx.fillRect(x, 0, 2 + (i % 2), h);
      }
    });

    // 3) 장작 절단면 나이테 텍스처
    const capTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const cx = w * 0.5, cy = h * 0.5, r = w * 0.48;
      ctx.fillStyle = '#331b0d';
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
      ctx.fillStyle = '#d9a36c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(128, 72, 32, 0.48)';
      ctx.lineWidth = 2.5;
      [0.64, 0.42, 0.22].forEach(ringR => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * ringR, 0, Math.PI * 2);
        ctx.stroke();
      });
    });

    const logSideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      emissive: new THREE.Color('#ff4508'),
      emissiveMap: sideTex,
      emissiveIntensity: 0.28,
      roughness: 0.80,
      metalness: 0.02
    });
    const logCapMat = new THREE.MeshStandardMaterial({
      map: capTex,
      roughness: 0.72,
      metalness: 0.02
    });
    const splitWoodMat = new THREE.MeshStandardMaterial({
      map: splitGrainTex,
      emissive: new THREE.Color('#ff5510'),
      emissiveMap: splitGrainTex,
      emissiveIntensity: 0.18,
      roughness: 0.74,
      metalness: 0.02
    });

    this._campfireLogMats = [logSideMat, logCapMat, logCapMat];
    this._campfireSplitLogMats = [
      logSideMat,   // +x
      logSideMat,   // -x
      logCapMat,    // +y (절단면)
      logCapMat,    // -y (절단면)
      splitWoodMat, // +z (밝은 쪼갠 나무 속살)
      logSideMat    // -z (바깥 나무껍질)
    ];
    return this._campfireLogMats;
  }

  _buildHotSpringShelter() {
    this._buildUnderwaterBubbleSpring();

    const THREE = window.THREE;
    const cx = 9.2;
    const cz = 2.2;
    const baseY = this.getGroundHeight(cx, cz);

    const group = new THREE.Group();
    group.position.set(cx, baseY, cz);

    // 애니메이션 전용 서브그룹 (compactStaticGroup 병합 대상에서 제외)
    const animGroup = new THREE.Group();
    group.add(animGroup);

    const baseShadow = this._createContactShadowDisc(3.8, 3.8, 0.38);
    baseShadow.position.y = 0.015;
    group.add(baseShadow);

    const woodMat = this._makeSoftMat('#cdb396', { roughness: 0.76 });
    const barkMat = this._makeSoftMat('#a88767', { roughness: 0.82 });
    const stoneMat = this._makeSoftMat('#dfd3c2', { roughness: 0.78 });
    const warmCobbleMat = this._makeSoftMat('#cfc1ae', { roughness: 0.80 });
    const ropeMat = this._makeSoftMat('#e6d2b5', { roughness: 0.70 });

    // 1. 중앙 화덕(Hearth): 조약돌 링 + 타오르는 숯불 바닥 + 교차 통나무 장작 + 3D 다층 불꽃 코어 (~1.4배 넉넉하게 확대)
    const emberTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
      g.addColorStop(0.00, 'rgba(255, 244, 180, 0.98)');
      g.addColorStop(0.38, 'rgba(255, 146, 56, 0.90)');
      g.addColorStop(0.76, 'rgba(214, 68, 28, 0.72)');
      g.addColorStop(1.00, 'rgba(92, 36, 20, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const poolGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff9b42'),
      map: emberTex,
      emissive: new THREE.Color('#ff5412'),
      emissiveIntensity: 0.78,
      roughness: 0.45,
      transparent: true,
      opacity: 0.94,
      depthWrite: false
    });
    const poolDiskGeo = new THREE.CircleGeometry(1.30, 32);
    poolDiskGeo.rotateX(-Math.PI / 2);
    const poolDisk = new THREE.Mesh(poolDiskGeo, poolGlowMat);
    poolDisk.position.y = 0.045;
    animGroup.add(poolDisk);

    // 1-A) 모닥불 가장자리를 낮고 아담하게 감싸는 작은 차콜·슬레이트 강돌 링 (주 강돌 18개 + 작은 자갈 10개)
    const stoneColors = ['#57534e', '#68645e', '#44403c', '#78716c', '#52525b'];
    const stoneMats = stoneColors.map(hex => this._makeSoftMat(hex, { roughness: 0.86 }));
    const rockBaseGeo = new THREE.DodecahedronGeometry(0.145, 1);

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.025;
      const r = 1.04 + (i % 3) * 0.03;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const sy = this.getGroundHeight(cx + sx, cz + sz) - baseY;
      const rock = new THREE.Mesh(rockBaseGeo, stoneMats[i % stoneMats.length]);
      const wScale = 1.08 + (i % 3) * 0.14;
      const hScale = 0.42 + (i % 2) * 0.08;
      const dScale = 0.82 + ((i + 1) % 3) * 0.10;
      rock.scale.set(wScale, hScale, dScale);
      rock.position.set(sx, sy + 0.048, sz);
      rock.rotation.set((i % 2 === 0 ? 0.05 : -0.04), -a + Math.PI * 0.5, (i % 3 - 1) * 0.04);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.19;
      const r = 1.16 + (i % 2) * 0.035;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const sy = this.getGroundHeight(cx + sx, cz + sz) - baseY;
      const subRock = new THREE.Mesh(rockBaseGeo, stoneMats[(i + 2) % stoneMats.length]);
      subRock.scale.set(0.68 + (i % 2) * 0.10, 0.30 + (i % 3) * 0.05, 0.58);
      subRock.position.set(sx, sy + 0.032, sz);
      subRock.rotation.y = -a + 0.25;
      subRock.castShadow = true;
      group.add(subRock);
    }

    // 1-B) 작은 돌 테두리 위로 큼직하고 굵직하게 쌓아 올린 통나무 장작 5개 + 반쪽 쪼갠 참나무 장작(Split Firewood) 4개
    const logMats = this._getCampfireLogMaterials();
    const splitLogMats = this._campfireSplitLogMats || logMats;
    const mainLogGeo = new THREE.CylinderGeometry(0.135, 0.158, 1.46, 14, 1, false);
    const splitTimberGeo = new THREE.BoxGeometry(0.22, 1.42, 0.135);

    // 굵은 원통형 참나무 장작 5개 (경사 35°~41°로 시원하게 교차)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.12;
      const logHolder = new THREE.Group();
      logHolder.rotation.y = a;
      const tilt = 0.60 + (i % 2) * 0.08;
      const distFromCenter = 0.36 + (i % 2) * 0.04;
      const logMesh = new THREE.Mesh(mainLogGeo, logMats);
      logMesh.rotation.x = -(Math.PI * 0.5 - tilt);
      logMesh.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
      logMesh.position.set(0, 0.34 + (i % 2) * 0.04, distFromCenter);
      logMesh.castShadow = true;
      logMesh.receiveShadow = true;
      logHolder.add(logMesh);
      group.add(logHolder);
    }

    // 도끼로 쪼갠 밝은 나뭇결 속살이 보이는 큼직한 반쪽 장작 4개 (레퍼런스 2번 이미지 포인트)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.48;
      const logHolder = new THREE.Group();
      logHolder.rotation.y = a;
      const tilt = 0.64 + (i % 2) * 0.09;
      const splitMesh = new THREE.Mesh(splitTimberGeo, splitLogMats);
      splitMesh.rotation.x = -(Math.PI * 0.5 - tilt);
      splitMesh.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.09;
      splitMesh.position.set(0, 0.37 + (i % 2) * 0.03, 0.33);
      splitMesh.castShadow = true;
      splitMesh.receiveShadow = true;
      logHolder.add(splitMesh);
      group.add(logHolder);
    }

    // 장작 아래에서 붉고 뜨겁게 타오르는 숯불 잉걸 덩어리 16개
    const glowingCoalMat = new THREE.MeshBasicMaterial({ color: 0xff4d12 });
    const brightCoalMat = new THREE.MeshBasicMaterial({ color: 0xffb833 });
    for (let c = 0; c < 16; c++) {
      const ca = (c / 16) * Math.PI * 2 + (c % 3) * 0.18;
      const cr = 0.08 + (c % 4) * 0.15;
      const coal = new THREE.Mesh(rockBaseGeo, c % 3 === 0 ? brightCoalMat : glowingCoalMat);
      coal.scale.set(0.75, 0.42, 0.65);
      coal.position.set(Math.cos(ca) * cr, 0.09 + (c % 3) * 0.04, Math.sin(ca) * cr);
      coal.rotation.set(c * 0.4, ca, 0);
      group.add(coal);
    }

    // 1-C) 반투명 알파 그라데이션 & AdditiveBlending(빛 가산 합성)이 적용된 진짜 불꽃 + 상단 연기 아지랑이
    const flameOuterMat = new THREE.MeshBasicMaterial({
      map: this._getDetailedFlameTexture('outer'),
      color: 0xff6b24,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const flameMidMat = new THREE.MeshBasicMaterial({
      map: this._getDetailedFlameTexture('mid'),
      color: 0xffb838,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const flameCoreMat = new THREE.MeshBasicMaterial({
      map: this._getDetailedFlameTexture('core'),
      color: 0xfff8b8,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const flameSmokeMat = new THREE.MeshBasicMaterial({
      map: this._getDetailedFlameTexture('smoke'),
      color: 0xd6ccc2,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const flameLayers = [];
    const addStylizedFlame = ({ x = 0, y = 0.24, z = 0, sx = 1, sy = 1, sz = 1, rotY = 0, tiltZ = 0, mat, speed = 6.0, phase = 0, isCore = false, isSmoke = false, useRibbon = false, variant = 0 }) => {
      const geo = useRibbon ? this._getFlameRibbonGeo(variant) : this._getStylizedFlameGeo(variant);
      const fMesh = new THREE.Mesh(geo, mat);
      fMesh.position.set(x, y, z);
      fMesh.scale.set(sx, sy, sz);
      fMesh.rotation.set(0, rotY, tiltZ);
      fMesh.renderOrder = isSmoke ? 4 : (isCore ? 7 : 6);
      animGroup.add(fMesh);
      flameLayers.push({
        mesh: fMesh,
        baseX: x,
        baseY: y,
        baseZ: z,
        baseSx: sx,
        baseSy: sy,
        baseSz: sz,
        baseRotY: rotY,
        baseTiltZ: tiltZ,
        speed,
        phase,
        isCore,
        isSmoke
      });
    };

    // (1) 중심부 고휘도 볼륨 불기둥 3줄기 (겹쳐지며 중심은 하얗게 빛나고 끝단은 반투명하게 흩어짐)
    addStylizedFlame({ x: 0.00, y: 0.26, z: 0.00, sx: 1.42, sy: 1.68, sz: 1.42, rotY: 0.0, tiltZ: 0.0, mat: flameOuterMat, speed: 5.2, phase: 0.0, isCore: true, variant: 0 });
    addStylizedFlame({ x: 0.00, y: 0.28, z: 0.00, sx: 1.08, sy: 1.48, sz: 1.08, rotY: 1.1, tiltZ: 0.03, mat: flameMidMat, speed: 6.4, phase: 1.3, isCore: true, variant: 1 });
    addStylizedFlame({ x: 0.00, y: 0.30, z: 0.00, sx: 0.76, sy: 1.24, sz: 0.76, rotY: 2.3, tiltZ: -0.03, mat: flameCoreMat, speed: 7.8, phase: 2.6, isCore: true, variant: 2 });

    // (2) 장작 틈새를 감싸며 타오르는 반투명 교차 불꽃 리본 시트(Flame Veils) 8장
    for (let r = 0; r < 8; r++) {
      const ra = (r / 8) * Math.PI * 2 + 0.18;
      const rr = 0.14 + (r % 2) * 0.07;
      addStylizedFlame({
        x: Math.cos(ra) * rr,
        y: 0.25 + (r % 2) * 0.04,
        z: Math.sin(ra) * rr,
        sx: 0.96 + (r % 3) * 0.14,
        sy: 1.22 + (r % 3) * 0.22,
        sz: 0.96,
        rotY: -ra + (r % 2 === 0 ? 0.35 : -0.35),
        tiltZ: (r % 2 === 0 ? 1 : -1) * 0.11,
        mat: r % 3 === 0 ? flameCoreMat : (r % 2 === 0 ? flameMidMat : flameOuterMat),
        speed: 6.2 + r * 0.48,
        phase: r * 0.85,
        isCore: false,
        useRibbon: true,
        variant: r % 3
      });
    }

    // (3) 바깥쪽에서 너울거리는 다홍·앰버 반투명 불꽃 혀 7줄기
    for (let t = 0; t < 7; t++) {
      const ta = (t / 7) * Math.PI * 2 + 0.08;
      const tr = 0.28 + (t % 2) * 0.05;
      addStylizedFlame({
        x: Math.cos(ta) * tr,
        y: 0.24,
        z: Math.sin(ta) * tr,
        sx: 0.82 + (t % 2) * 0.10,
        sy: 0.92 + (t % 3) * 0.16,
        sz: 0.82,
        rotY: -ta,
        tiltZ: -0.15,
        mat: t % 2 === 0 ? flameOuterMat : flameMidMat,
        speed: 7.0 + t * 0.55,
        phase: t * 0.95,
        isCore: false,
        variant: t % 3
      });
    }

    // (4) 불꽃 꼭대기에서 피어오르는 은은한 반투명 연기 아지랑이(Smoke Wisps) 4줄기 (레퍼런스 2번 상단 디테일)
    for (let s = 0; s < 4; s++) {
      const sa = (s / 4) * Math.PI * 2 + 0.4;
      addStylizedFlame({
        x: Math.cos(sa) * 0.08,
        y: 1.22 + (s % 2) * 0.14,
        z: Math.sin(sa) * 0.08,
        sx: 0.78 + (s % 2) * 0.15,
        sy: 0.95 + (s % 2) * 0.18,
        sz: 0.78,
        rotY: sa,
        tiltZ: (s % 2 === 0 ? 1 : -1) * 0.08,
        mat: flameSmokeMat,
        speed: 3.1 + s * 0.35,
        phase: s * 1.57,
        isCore: false,
        isSmoke: true,
        useRibbon: true,
        variant: s % 3
      });
    }

    // 불꽃 중심을 감싸는 따뜻한 소프트 글로우 헤일로 Sprite
    const fireGlowTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.48);
      g.addColorStop(0.00, 'rgba(255, 248, 196, 0.82)');
      g.addColorStop(0.35, 'rgba(255, 168, 52, 0.46)');
      g.addColorStop(0.70, 'rgba(255, 92, 24, 0.16)');
      g.addColorStop(1.00, 'rgba(255, 60, 10, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const fireHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: fireGlowTex,
        color: 0xffb74d,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    fireHaloSprite.position.set(0, 0.86, 0);
    fireHaloSprite.scale.set(2.25, 2.45, 1);
    animGroup.add(fireHaloSprite);

    // 공중 6각형(coreGem) 비표시 처리 (호환성만 유지)
    const coreGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ff922b', emissiveIntensity: 0.85 })
    );
    coreGem.position.y = 0.65;
    coreGem.visible = false;
    animGroup.add(coreGem);

    const warmLight = new THREE.PointLight('#ff9248', 1.35, 19);
    warmLight.visible = true;
    warmLight.position.set(0, 1.45, 0);
    animGroup.add(warmLight);

    // 2. 모닥불 뒤편(북동쪽 호) 아늑한 유목 방풍림 파티션 & 웜글로우 유리 랜턴 가랜드 2기
    const spaLanternOrbs = [];
    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: '#fff5d6',
      emissive: '#ffaa33',
      emissiveIntensity: 0.68,
      roughness: 0.22,
      transparent: true,
      opacity: 0.94
    });
    const postAngles = [-1.02, -0.85, -0.68, -0.51, -0.34];
    const postTops = [];
    postAngles.forEach((pa, pIdx) => {
      const pr = 3.55 + (pIdx % 2) * 0.08;
      const px = Math.cos(pa) * pr;
      const pz = Math.sin(pa) * pr;
      const py = this.getGroundHeight(cx + px, cz + pz) - baseY;
      const postH = 1.16 + Math.sin((pIdx / 4) * Math.PI) * 0.28;
      const post = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.088, postH, 6, 10),
        pIdx % 2 === 0 ? woodMat : barkMat
      );
      post.position.set(px, py + postH * 0.5, pz);
      post.rotation.z = (pIdx - 2) * 0.03;
      post.castShadow = true;
      group.add(post);
      postTops.push(new THREE.Vector3(px, py + postH * 0.86, pz));
    });

    // 기둥 사이를 잇는 감성 마끈 가랜드 & 흔들리는 유리 등불 2개
    for (let i = 0; i < postTops.length - 1; i++) {
      const pA = postTops[i];
      const pB = postTops[i + 1];
      const mid = pA.clone().add(pB).multiplyScalar(0.5);
      mid.y -= 0.08;
      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      const ropeGeo = new THREE.TubeGeometry(curve, 10, 0.016, 6, false);
      const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
      group.add(ropeMesh);

      if (i === 1 || i === 2) {
        const lGroup = new THREE.Group();
        lGroup.position.copy(mid);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.04, 10), barkMat);
        cap.position.y = -0.04;
        lGroup.add(cap);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), lanternGlassMat);
        globe.position.y = -0.14;
        lGroup.add(globe);
        spaLanternOrbs.push(globe);
        animGroup.add(lGroup);
      }
    }

    // 3. 알록달록 조개방석을 제거하고 자연스러운 '해변 자연석 바위 의자(돌 스툴)' & '유목 통나무 벤치'로 구성
    const seatStonePalette = ['#8c857b', '#79726a', '#9a9287', '#6e685f'];
    const seatStoneMats = seatStonePalette.map(hex => this._makeSoftMat(hex, { roughness: 0.85 }));
    const seatStoneTopMat = this._makeSoftMat('#aba296', { roughness: 0.78 });
    const benchWoodMat = this._makeSoftMat('#9e7b56', { roughness: 0.80 });
    const benchCutMat = this._makeSoftMat('#d8b084', { roughness: 0.72 });
    const stoneSeatGeo = new THREE.DodecahedronGeometry(0.28, 1);

    const seatHitGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.60, 8);
    const seatHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const isDevCampfire = this._isMochiCampfireFeatureOn();
    const seats = [];
    const seatHitMeshes = [];
    const seatCount = isDevCampfire ? 18 : 13;

    for (let i = 0; i < seatCount; i++) {
      // 모닥불 둘레 원형 배치 (개발계 18석 2.18m / 2.58m, 운영계 13석 2.18m / 2.34m)
      const sa = (i / seatCount) * Math.PI * 2 + 0.18;
      const radius = isDevCampfire
        ? ((i % 2 === 0) ? 2.18 : 2.58)
        : ((i % 2 === 0) ? 2.18 : 2.34);
      const sx = Math.cos(sa) * radius;
      const sz = Math.sin(sa) * radius;
      const wx = cx + sx;
      const wz = cz + sz;
      const groundH = this.getGroundHeight(wx, wz);
      const localGroundY = groundH - baseY;
      const localFaceAngle = Math.atan2(-sx, -sz);
      const faceAngle = Math.atan2(cx - wx, cz - wz);

      const seatGroup = new THREE.Group();
      seatGroup.position.set(sx, localGroundY, sz);
      seatGroup.rotation.y = localFaceAngle;

      const sShadow = this._createContactShadowDisc(0.62, 0.54, 0.34);
      sShadow.position.y = 0.012;
      seatGroup.add(sShadow);

      const sMat = seatStoneMats[i % seatStoneMats.length];
      let cushionMesh = null;

      if (i % 2 === 0) {
        // 짝수번: 납작하고 묵직한 해변 자연석 바위 의자(돌 스툴) + 옆에 받쳐진 작은 강돌
        const mainBoulder = new THREE.Mesh(stoneSeatGeo, sMat);
        mainBoulder.scale.set(1.22, 0.52, 1.02);
        mainBoulder.position.y = 0.12;
        mainBoulder.rotation.set(0.03, (i % 3) * 0.4, -0.02);
        mainBoulder.castShadow = true;
        mainBoulder.receiveShadow = true;
        seatGroup.add(mainBoulder);

        // 앉는 윗면을 매끈하고 평평하게 다듬은 상판 자연석 레이어
        cushionMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.29, 0.06, 10),
          seatStoneTopMat
        );
        cushionMesh.scale.set(1.14, 1.0, 0.94);
        cushionMesh.position.y = 0.22;
        cushionMesh.rotation.y = (i % 4) * 0.3;
        cushionMesh.castShadow = true;
        cushionMesh.receiveShadow = true;
        seatGroup.add(cushionMesh);

        // 바위 의자 옆에 자연스럽게 기대어 있는 작은 보조 조약돌
        const sidePebble = new THREE.Mesh(rockBaseGeo, seatStoneMats[(i + 1) % seatStoneMats.length]);
        sidePebble.scale.set(0.82, 0.45, 0.72);
        sidePebble.position.set((i % 4 === 0 ? 0.26 : -0.26), 0.055, 0.08);
        sidePebble.rotation.y = 0.5;
        sidePebble.castShadow = true;
        seatGroup.add(sidePebble);
      } else {
        // 홀수번: 자연석 받침돌 위에 얹힌 묵직한 통나무 벤치 (알록달록한 방석 없이 순수 자연목 & 돌 조화)
        [-0.20, 0.20].forEach(bx => {
          const propStone = new THREE.Mesh(rockBaseGeo, sMat);
          propStone.scale.set(0.76, 0.46, 0.82);
          propStone.position.set(bx, 0.055, 0);
          propStone.castShadow = true;
          seatGroup.add(propStone);
        });

        const logBench = new THREE.Mesh(
          new THREE.CylinderGeometry(0.145, 0.145, 0.62, 14),
          benchWoodMat
        );
        logBench.rotation.z = Math.PI / 2;
        logBench.position.y = 0.165;
        logBench.castShadow = true;
        logBench.receiveShadow = true;
        seatGroup.add(logBench);

        // 통나무 양끝 밝은 절단면 캡
        [-0.312, 0.312].forEach(cxPos => {
          const endCap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.128, 0.128, 0.012, 12),
            benchCutMat
          );
          endCap.rotation.z = Math.PI / 2;
          endCap.position.set(cxPos, 0.165, 0);
          seatGroup.add(endCap);
        });

        // 윗면을 살짝 깎아 앉기 편하게 만든 밝은 나뭇결 좌판 면
        cushionMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.028, 0.20),
          benchCutMat
        );
        cushionMesh.position.y = 0.285;
        cushionMesh.castShadow = true;
        cushionMesh.receiveShadow = true;
        seatGroup.add(cushionMesh);
      }

      group.add(seatGroup);

      const seatHit = new THREE.Mesh(seatHitGeo, seatHitMat);
      seatHit.position.set(sx, localGroundY + 0.22, sz);
      group.add(seatHit);
      seatHitMeshes.push(seatHit);

      const wy = groundH + 0.04;
      const seatObj = {
        index: i,
        tier: (i % 2 === 0) ? 'inner' : 'outer',
        label: (i % 2 === 0)
          ? _worldT('world.hotspring.stone_stool' || '', null, '자연석 바위 의자')
          : _worldT('world.hotspring.log_bench', null, '통나무 벤치'),
        baseLocalX: sx,
        baseLocalZ: sz,
        localX: sx,
        localY: wy - baseY,
        localZ: sz,
        worldX: wx,
        worldY: wy,
        worldZ: wz,
        faceAngle,
        cushion: cushionMesh,
        seatGroup,
        seatHit
      };
      seatHit.userData.hotSpringSeat = seatObj;
      seats.push(seatObj);
    }

    // 선택한 좌석 하이라이트 링
    const selRingTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.49);
      g.addColorStop(0.00, 'rgba(255, 224, 150, 0.00)');
      g.addColorStop(0.52, 'rgba(255, 200, 110, 0.88)');
      g.addColorStop(0.82, 'rgba(255, 145, 90, 0.52)');
      g.addColorStop(1.00, 'rgba(255, 145, 90, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const selRingGeo = new THREE.PlaneGeometry(1.18, 1.18);
    selRingGeo.rotateX(-Math.PI / 2);
    const selectedSeatRing = new THREE.Mesh(
      selRingGeo,
      new THREE.MeshBasicMaterial({
        map: selRingTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    selectedSeatRing.visible = false;
    group.add(selectedSeatRing);

    // 모닥불 중앙 클릭 판정용 투명 히트 디스크 (반경 3.25)
    const hitDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.25, 1.4, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitDisk.position.y = 0.55;
    group.add(hitDisk);

    let firepitHitMesh = null;
    if (isDevCampfire) {
      firepitHitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.3, 1.35, 18),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      firepitHitMesh.position.y = 0.65;
      firepitHitMesh.userData.hotSpringFirepit = true;
      group.add(firepitHitMesh);
    }

    // 하늘로 따뜻하게 피어오르는 모닥불 불티(Ember Spark) 파티클
    const bCount = 54;
    const bGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.62;
      bPos[i * 3] = cx + Math.cos(a) * r;
      bPos[i * 3 + 1] = baseY + 0.18 + Math.random() * 2.4;
      bPos[i * 3 + 2] = cz + Math.sin(a) * r;
    }
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));

    const emberSparkTex = window.Game.createBakedTexture(64, 64, (hbCtx) => {
      const hbGrad = hbCtx.createRadialGradient(32, 32, 2, 32, 32, 28);
      hbGrad.addColorStop(0.0, 'rgba(255, 250, 210, 0.96)');
      hbGrad.addColorStop(0.45, 'rgba(255, 176, 68, 0.72)');
      hbGrad.addColorStop(1.0, 'rgba(255, 110, 40, 0.0)');
      hbCtx.fillStyle = hbGrad;
      hbCtx.beginPath();
      hbCtx.arc(32, 32, 28, 0, Math.PI * 2);
      hbCtx.fill();
    });

    const bMat = new THREE.PointsMaterial({
      size: 0.16,
      map: emberSparkTex,
      color: 0xffd166,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const hotBubbles = new THREE.Points(bGeo, bMat);
    this.scene.add(hotBubbles);

    // 4명 이상 모닥불에 둘러앉았을 때 피어나는 황금·오로라 별똥별 반딧불이 링 (auroraHalo)
    const auroraRingTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.24, w * 0.5, h * 0.5, w * 0.49);
      g.addColorStop(0.00, 'rgba(255, 230, 150, 0.00)');
      g.addColorStop(0.45, 'rgba(255, 214, 120, 0.68)');
      g.addColorStop(0.75, 'rgba(255, 168, 198, 0.46)');
      g.addColorStop(1.00, 'rgba(180, 248, 232, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const auroraHaloMat = new THREE.MeshBasicMaterial({
      map: auroraRingTex,
      color: 0xffe599,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const auroraGeo = new THREE.PlaneGeometry(6.4, 6.4);
    auroraGeo.rotateX(-Math.PI / 2);
    const auroraHalo = new THREE.Mesh(auroraGeo, auroraHaloMat);
    auroraHalo.position.y = 0.08;
    auroraHalo.visible = false;
    group.add(auroraHalo);

    // 5. 여자애 NPC(소다다이버, seatIndex: 0)의 오른편 바다 쪽(모닥불 좌석 링 바깥 해변가)에
    //    캐릭터 허리~가슴 높이로 2.2배 키운 '별빛 스파클라 배럴 & 미니 별 장식 나무 입간판 세트' 배치!
    //    (PointLight 없이 순수 MeshBasicMaterial AdditiveBlending + 샘플 스파클라 2개 끝단 실제 스파크 방출)
    const sbLx = 2.85;
    const sbLz = 4.15;
    const sbWx = cx + sbLx;
    const sbWz = cz + sbLz;
    const sbGroundH = this.getGroundHeight(sbWx, sbWz);
    const sbLocalY = sbGroundH - baseY;
    const sbBaseRotY = Math.atan2(-2.64, -0.48);

    const sparklerBucketGroup = new THREE.Group();
    sparklerBucketGroup.position.set(sbWx, sbGroundH, sbWz);
    sparklerBucketGroup.rotation.y = sbBaseRotY;

    const sbShadow = this._createContactShadowDisc(1.28, 0.92, 0.42);
    sbShadow.position.set(0.24, 0.012, 0);
    sparklerBucketGroup.add(sbShadow);

    // 바닥 은은한 황금빛 별빛 글로우 링 (MeshBasicMaterial · AdditiveBlending)
    const sbGlowRingGeo = new THREE.PlaneGeometry(1.78, 1.78);
    sbGlowRingGeo.rotateX(-Math.PI / 2);
    const sbGlowRingMat = new THREE.MeshBasicMaterial({
      map: selRingTex,
      color: 0xffd166,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sbGlowRing = new THREE.Mesh(sbGlowRingGeo, sbGlowRingMat);
    sbGlowRing.position.set(0, 0.02, 0);
    sparklerBucketGroup.add(sbGlowRing);

    // 5-A) 캐릭터 허리 높이의 큼직한 우드 오크 배럴 본체 (기존 대비 약 2.2배 확대)
    const barrelWoodMat = this._makeSoftMat('#d69e66', { roughness: 0.62 });
    const barrelDarkWoodMat = this._makeSoftMat('#9c6638', { roughness: 0.68 });
    const barrelRimMat = this._makeSoftMat('#fff1d0', { roughness: 0.46 });
    const barrelBrassMat = this._makeSoftMat('#ffd166', {
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.22,
      roughness: 0.35
    });
    const barrelSandMat = this._makeSoftMat('#f7e3c4', { roughness: 0.78 });

    const barrelBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.38, 0.76, 18),
      barrelWoodMat
    );
    barrelBody.position.y = 0.38;
    barrelBody.castShadow = true;
    barrelBody.receiveShadow = true;
    sparklerBucketGroup.add(barrelBody);

    const barrelTopRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.034, 10, 24),
      barrelRimMat
    );
    barrelTopRim.rotation.x = Math.PI / 2;
    barrelTopRim.position.y = 0.75;
    sparklerBucketGroup.add(barrelTopRim);

    for (const bandY of [0.22, 0.56]) {
      const bandR = 0.38 + (bandY / 0.76) * 0.08;
      const bandMesh = new THREE.Mesh(
        new THREE.TorusGeometry(bandR, 0.024, 8, 24),
        barrelBrassMat
      );
      bandMesh.rotation.x = Math.PI / 2;
      bandMesh.position.y = bandY;
      sparklerBucketGroup.add(bandMesh);
    }

    const barrelFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.40, 0.06, 16),
      barrelSandMat
    );
    barrelFill.position.y = 0.71;
    sparklerBucketGroup.add(barrelFill);

    // 배럴 정면 황금 별 엠블럼
    const starEmblemMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const starEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starEmblemMat);
    starEmblem.scale.set(1.0, 1.0, 0.32);
    starEmblem.position.set(0, 0.40, 0.43);
    sparklerBucketGroup.add(starEmblem);

    // 5-B) 배럴 바로 옆 귀여운 '미니 별 장식 나무 입간판' 세트 (배럴과 최소 15cm 이상 떨어진 오른쪽 옆 정면 배치 · 5% 확대)
    const signGroup = new THREE.Group();
    signGroup.position.set(0.92, 0, 0.0);
    signGroup.rotation.y = 0;
    signGroup.scale.setScalar(1.05);

    const signPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.044, 0.88, 10),
      barrelDarkWoodMat
    );
    signPost.position.y = 0.44;
    signPost.castShadow = true;
    signGroup.add(signPost);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.30, 0.045),
      barrelWoodMat
    );
    signBoard.position.set(0, 0.68, 0.03);
    signBoard.rotation.z = 0.04;
    signBoard.castShadow = true;
    signGroup.add(signBoard);

    // 입간판 앞면 캔버스 텍스처 ('✨ 스파클라' / '✨ Sparklers')
    const signCvs = document.createElement('canvas');
    signCvs.width = 256;
    signCvs.height = 128;
    const signTex = new THREE.CanvasTexture(signCvs);
    this._sparklerSignCanvas = signCvs;
    this._sparklerSignTex = signTex;
    this.redrawSparklerSign();
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.50, 0.26),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
    );
    signFace.position.set(0, 0.68, 0.056);
    signFace.rotation.z = 0.04;
    signGroup.add(signFace);

    // 입간판 꼭대기 미니 별 장식
    const signTopStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
    );
    signTopStar.scale.set(1.0, 1.0, 0.42);
    signTopStar.position.set(0, 0.93, 0.02);
    signGroup.add(signTopStar);
    sparklerBucketGroup.add(signGroup);

    // 5-C) 배럴 안에 꽂혀 있는 슬림하고 긴 실제 스파클라 막대 9개
    //      (브라운 기가 없는 밝은 실버 그레이 철사 + 애쉬 그레이 화약 심지 + 샘플 2개 끝단 스파크 방출)
    const wireStemMat = this._makeSoftMat('#c5ced8', {
      roughness: 0.32,
      metalness: 0.65,
      emissive: new THREE.Color('#64748b'),
      emissiveIntensity: 0.25
    });
    const pyrotechMat = this._makeSoftMat('#8d99ae', {
      roughness: 0.72,
      metalness: 0.12,
      emissive: new THREE.Color('#64748b'),
      emissiveIntensity: 0.22
    });

    // 샘플 스파클라 끝단용 바늘형 스타버스트 텍스처
    const sbStarCvs = document.createElement('canvas');
    sbStarCvs.width = 128;
    sbStarCvs.height = 128;
    const sbCtx = sbStarCvs.getContext('2d');
    const sbGlow = sbCtx.createRadialGradient(64, 64, 1, 64, 64, 48);
    sbGlow.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    sbGlow.addColorStop(0.22, 'rgba(255, 243, 196, 0.92)');
    sbGlow.addColorStop(0.55, 'rgba(255, 209, 102, 0.35)');
    sbGlow.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
    sbCtx.fillStyle = sbGlow;
    sbCtx.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 16; r++) {
      const ang = (r / 16) * Math.PI * 2;
      const len = (r % 2 === 0) ? 60 : 40;
      sbCtx.save();
      sbCtx.translate(64, 64);
      sbCtx.rotate(ang);
      const rg = sbCtx.createLinearGradient(0, 0, len, 0);
      rg.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      rg.addColorStop(0.5, 'rgba(255, 209, 102, 0.85)');
      rg.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
      sbCtx.fillStyle = rg;
      sbCtx.beginPath();
      sbCtx.moveTo(0, -1.5);
      sbCtx.lineTo(len, 0);
      sbCtx.lineTo(0, 1.5);
      sbCtx.closePath();
      sbCtx.fill();
      sbCtx.restore();
    }
    const sbStarTex = new THREE.CanvasTexture(sbStarCvs);

    const wandConfigs = [
      { x: 0.00, z: 0.02, rx: 0.04, rz: -0.03, lit: true },
      { x: -0.14, z: 0.10, rx: 0.16, rz: 0.18, lit: false },
      { x: 0.15, z: 0.09, rx: 0.14, rz: -0.20, lit: true },
      { x: -0.16, z: -0.11, rx: -0.18, rz: 0.18, lit: false },
      { x: 0.14, z: -0.12, rx: -0.16, rz: -0.19, lit: false },
      { x: -0.05, z: 0.19, rx: 0.22, rz: 0.06, lit: false },
      { x: 0.05, z: -0.18, rx: -0.21, rz: -0.05, lit: false },
      { x: -0.22, z: 0.00, rx: 0.02, rz: 0.24, lit: false },
      { x: 0.22, z: -0.01, rx: -0.03, rz: -0.23, lit: false }
    ];

    const wireGeo = new THREE.CylinderGeometry(0.007, 0.008, 0.66, 6);
    const coatGeo = new THREE.CylinderGeometry(0.013, 0.014, 0.42, 8);
    const starPlaneGeo = new THREE.PlaneGeometry(0.32, 0.32);

    const sparklerTipOrbs = [];
    const sampleTipNodes = [];

    for (let i = 0; i < wandConfigs.length; i++) {
      const wc = wandConfigs[i];
      const wandGrp = new THREE.Group();
      wandGrp.position.set(wc.x, 0.68, wc.z);
      wandGrp.rotation.set(wc.rx, i * 0.7, wc.rz);

      const wire = new THREE.Mesh(wireGeo, wireStemMat);
      wire.position.y = 0.33;
      wandGrp.add(wire);

      const coat = new THREE.Mesh(coatGeo, pyrotechMat);
      coat.position.y = 0.45;
      wandGrp.add(coat);

      if (wc.lit) {
        const tipNode = new THREE.Object3D();
        tipNode.position.set(0, 0.66, 0);
        wandGrp.add(tipNode);
        sampleTipNodes.push(tipNode);

        const starMat = new THREE.MeshBasicMaterial({
          map: sbStarTex,
          color: 0xfff8e1,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const starCluster = new THREE.Group();
        const sp1 = new THREE.Mesh(starPlaneGeo, starMat);
        const sp2 = new THREE.Mesh(starPlaneGeo, starMat);
        sp2.rotation.y = Math.PI * 0.5;
        starCluster.add(sp1, sp2);
        tipNode.add(starCluster);

        sparklerTipOrbs.push({ halo: starCluster, mat: starMat, phase: i * 1.4 });
      }

      sparklerBucketGroup.add(wandGrp);
    }

    const sbHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const sbBarrelHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.39, 1.05, 12),
      sbHitMat
    );
    sbBarrelHitMesh.position.set(0, 0.525, 0);
    sbBarrelHitMesh.userData.isSparklerBucket = true;
    sparklerBucketGroup.add(sbBarrelHitMesh);

    const sbSignHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.92, 0.12),
      sbHitMat
    );
    sbSignHitMesh.position.set(0, 0.48, 0.03);
    sbSignHitMesh.userData.isSparklerBucket = true;
    signGroup.add(sbSignHitMesh);

    this.scene.add(sparklerBucketGroup);
    this.sparklerBucket = {
      group: sparklerBucketGroup,
      hitMesh: sbBarrelHitMesh,
      hitMeshes: [sbBarrelHitMesh, sbSignHitMesh],
      glowRing: sbGlowRing,
      glowRingMat: sbGlowRingMat,
      tipOrbs: sparklerTipOrbs,
      sampleTipNodes,
      baseLocalX: sbLx,
      baseLocalZ: sbLz,
      localX: sbLx,
      localY: sbLocalY,
      localZ: sbLz,
      x: sbWx,
      y: sbGroundH,
      z: sbWz,
      rotY: sbBaseRotY,
      worldX: sbWx,
      worldY: sbGroundH,
      worldZ: sbWz
    };

    this.scene.add(group);
    this.hotSpring = {
      isBeachCampfire: true,
      x: cx,
      y: baseY,
      baseY,
      z: cz,
      rotY: 0,
      radius: 3.75,
      proximityRadius: 7.4,
      group,
      animGroup,
      flameLayers,
      hitMesh: hitDisk,
      firepitHitMesh,
      fireBoostTimer: 0,
      feverModeTimer: 0,
      seats,
      seatHitMeshes,
      selectedSeatRing,
      bubbles: hotBubbles,
      poolDisk,
      poolGlowMat,
      spaRipples: [],
      spaMistVeil: null,
      floatingLotuses: [],
      spaLanternOrbs,
      auroraHalo,
      auroraHaloMat,
      rainbowActive: false,
      coreGem,
      warmLight,
      sparklerBucket: this.sparklerBucket
    };
    hitDisk.userData.hotSpring = this.hotSpring;
    if (firepitHitMesh) {
      firepitHitMesh.userData.hotSpring = this.hotSpring;
    }
  }

  moveHotSpringLounge(nx, nz, rotY = 0, hoverLift = 0) {
    if (!this.hotSpring || !this.hotSpring.group) return;
    const hs = this.hotSpring;
    const prevX = hs.x;
    const prevY = hs.y;
    const prevZ = hs.z;
    const baseY = this._getPublicGroundHeight(nx, nz);

    hs.x = nx;
    hs.z = nz;
    hs.baseY = baseY;
    hs.y = baseY;
    hs.rotY = Number.isFinite(rotY) ? rotY : 0;

    hs.group.position.set(nx, baseY + (hoverLift || 0), nz);
    hs.group.rotation.y = hs.rotY;

    const cosR = Math.cos(hs.rotY);
    const sinR = Math.sin(hs.rotY);

    if (Array.isArray(hs.seats)) {
      for (let i = 0; i < hs.seats.length; i++) {
        const s = hs.seats[i];
        if (!s) continue;
        const lx = Number.isFinite(s.baseLocalX) ? s.baseLocalX : s.localX;
        const lz = Number.isFinite(s.baseLocalZ) ? s.baseLocalZ : s.localZ;
        const wx = nx + lx * cosR + lz * sinR;
        const wz = nz - lx * sinR + lz * cosR;
        const groundH = this._getPublicGroundHeight(wx, wz);
        const localGroundY = groundH - baseY;
        const wy = groundH + 0.04;

        s.localX = lx;
        s.localZ = lz;
        s.localY = wy - baseY;
        s.worldX = wx;
        s.worldY = wy;
        s.worldZ = wz;
        s.faceAngle = Math.atan2(nx - wx, nz - wz);

        if (s.seatGroup) {
          s.seatGroup.position.set(lx, localGroundY, lz);
        }
        if (s.seatHit) {
          s.seatHit.position.set(lx, localGroundY + 0.22, lz);
        }
      }
    }

    const dx = nx - prevX;
    const dy = baseY - prevY;
    const dz = nz - prevZ;
    if (hs.bubbles && hs.bubbles.geometry && hs.bubbles.geometry.attributes.position && (Math.abs(dx) > 0.0001 || Math.abs(dz) > 0.0001)) {
      const hPos = hs.bubbles.geometry.attributes.position;
      for (let i = 0; i < hPos.count; i++) {
        hPos.setX(i, hPos.getX(i) + dx);
        hPos.setY(i, hPos.getY(i) + dy);
        hPos.setZ(i, hPos.getZ(i) + dz);
      }
      hPos.needsUpdate = true;
    }

    if (typeof this._syncDalsuToCampfire === 'function') {
      this._syncDalsuToCampfire();
    }
  }

  moveSparklerBucket(nx, nz, rotY = 0, hoverLift = 0) {
    if (!this.sparklerBucket || !this.sparklerBucket.group) return;
    const sb = this.sparklerBucket;
    const groundH = this._getPublicGroundHeight(nx, nz);
    const nextRot = Number.isFinite(rotY) ? rotY : 0;

    sb.x = nx;
    sb.y = groundH;
    sb.z = nz;
    sb.rotY = nextRot;
    sb.worldX = nx;
    sb.worldY = groundH;
    sb.worldZ = nz;
    sb.localX = nx;
    sb.localY = groundH;
    sb.localZ = nz;

    sb.group.position.set(nx, groundH + (hoverLift || 0), nz);
    sb.group.rotation.y = nextRot;
    if (typeof sb.group.updateMatrixWorld === 'function') {
      sb.group.updateMatrixWorld(true);
    }
  }

  getSparklerBucketWorldPos() {
    if (!this.sparklerBucket) return null;
    const sb = this.sparklerBucket;
    return {
      x: Number.isFinite(sb.worldX) ? sb.worldX : 0,
      y: Number.isFinite(sb.worldY) ? sb.worldY : 0.3,
      z: Number.isFinite(sb.worldZ) ? sb.worldZ : 0
    };
  }

  pickSparklerBucket(raycaster, maxDist = 48) {
    if (!this.sparklerBucket || this.activeSpace !== 'public' || !raycaster || typeof raycaster.intersectObjects !== 'function') {
      return false;
    }
    const hitMeshes = this.sparklerBucket.hitMeshes;
    if (!Array.isArray(hitMeshes) || hitMeshes.length === 0) return false;
    const hits = raycaster.intersectObjects(hitMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance <= maxDist) {
        return true;
      }
    }
    return false;
  }

  // =====================================================================
  // 점심(12:00~13:30) & 밤(22:00~24:00) 하루 2회 해변 방문 — 보따리 해달 장수 '달수'
  // =====================================================================
  _buildDalsuMerchant() {
    const THREE = window.THREE;
    const hs = this.hotSpring;
    const x = (hs && Number.isFinite(hs.x)) ? hs.x : 9.35;
    const z = (hs && Number.isFinite(hs.z)) ? hs.z : -2.42;
    const y = this.getGroundHeight(x, z);
    const bodyX = x - 3.80;
    const bodyZ = z - 2.85;
    const bodyY = this.getGroundHeight(bodyX, bodyZ);
    const rotY = Math.atan2(x - bodyX, z - bodyZ);

    const rootGroup = new THREE.Group();
    rootGroup.position.set(0, 0, 0);
    this.publicSpaceGroup.add(rootGroup);

    // 1) 출현 상태: 1.45배 크기의 뽀송한 하얀색 3D 보따리 물범 장수 '모찌'
    const otterRoot = new THREE.Group();
    otterRoot.position.set(bodyX, bodyY, bodyZ);
    otterRoot.rotation.y = rotY;
    otterRoot.visible = false;
    rootGroup.add(otterRoot);

    const otterGroup = new THREE.Group();
    otterGroup.scale.setScalar(1.22);
    otterRoot.add(otterGroup);

    const otterShadow = this._createContactShadowDisc(0.62, 0.60, 0.32);
    otterShadow.position.set(0, 0.22, 0);
    otterGroup.add(otterShadow);

    const sealWhiteMat = this._makeSoftMat('#f8fbff', { roughness: 0.68, soften: 0.50 });
    const sealBellyMat = this._makeSoftMat('#eef4fb', { roughness: 0.72, soften: 0.50 });
    const sealFlipperMat = this._makeSoftMat('#e3edf8', { roughness: 0.70, soften: 0.45 });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff9aa2 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.22 });
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.14 });
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bandanaMat = this._makeSoftMat('#d94f3d', { roughness: 0.62, soften: 0.40 });
    const hatStrawMat = this._makeSoftMat('#eab66a', { roughness: 0.68, soften: 0.45 });
    const stickWoodMat = this._makeSoftMat('#8b5a2b', { roughness: 0.75, soften: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.38,
      roughness: 0.28,
      metalness: 0.28
    });
    const brightStarMat = new THREE.MeshStandardMaterial({
      color: 0xffe484,
      emissive: 0xffbe0b,
      emissiveIntensity: 0.62,
      roughness: 0.22
    });

    const bodyPivot = new THREE.Group();
    otterGroup.add(bodyPivot);

    // 토실토실한 하얀 하프물범 몸통 & 크림화이트 배
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.44, 22, 18), sealWhiteMat);
    torso.scale.set(1.06, 0.95, 1.00);
    torso.position.set(0, 0.45, 0.02);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyPivot.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), sealBellyMat);
    belly.scale.set(0.92, 0.86, 0.48);
    belly.position.set(0, 0.43, 0.25);
    bodyPivot.add(belly);

    // 물범 특유의 뒤쪽 꼬리지느러미
    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), sealWhiteMat);
    tailBase.scale.set(0.92, 0.58, 1.35);
    tailBase.position.set(0, 0.20, -0.36);
    tailBase.rotation.x = 0.16;
    tailBase.castShadow = true;
    bodyPivot.add(tailBase);

    [-1, 1].forEach(side => {
      const tailFin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), sealFlipperMat);
      tailFin.scale.set(0.68, 0.26, 1.38);
      tailFin.position.set(side * 0.14, 0.10, -0.60);
      tailFin.rotation.set(-0.10, side * 0.36, 0);
      tailFin.castShadow = true;
      bodyPivot.add(tailFin);
    });

    // 목에 두른 빨간 상인 스카프(두건)
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.066, 10, 24), bandanaMat);
    scarfRing.rotation.x = Math.PI / 2 + 0.12;
    scarfRing.position.set(0, 0.76, 0.04);
    bodyPivot.add(scarfRing);

    const scarfKnot = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 8), bandanaMat);
    scarfKnot.rotation.z = -0.35;
    scarfKnot.rotation.x = -0.22;
    scarfKnot.position.set(0.12, 0.66, 0.30);
    bodyPivot.add(scarfKnot);

    // 물범 앞지느러미(양옆 납작한 패들 지느러미)
    const makeFlipperPivot = side => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.56, 0.11);
      const finMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), sealFlipperMat);
      finMesh.scale.set(0.56, 1.28, 0.92);
      finMesh.position.set(side * 0.07, -0.15, 0.11);
      finMesh.rotation.x = -0.55;
      finMesh.rotation.z = -side * 0.42;
      finMesh.castShadow = true;
      pivot.add(finMesh);
      return pivot;
    };
    const leftArmPivot = makeFlipperPivot(-1);
    const rightArmPivot = makeFlipperPivot(1);
    bodyPivot.add(leftArmPivot);
    bodyPivot.add(rightArmPivot);

    // 오른손으로 잡고 어깨 뒤로 짊어진 나무 막대기 & 끝에 대롱대롱 매달린 큰 보따리(봇짐)
    const bundleTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#e76f51';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4a261';
      for (let py = 0; py < h; py += 32) {
        for (let px = 0; px < w; px += 32) {
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#ffe8d6';
      for (let py = 16; py < h; py += 32) {
        for (let px = 16; px < w; px += 32) {
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
    const bundleClothMat = new THREE.MeshStandardMaterial({ map: bundleTex, roughness: 0.72 });

    // 왼쪽 어깨(시계 간판 반대쪽)로 메고 뒤로 뻗은 나무 막대기 & 끝에 매달린 큰 보따리(봇짐)
    const stickAnchor = new THREE.Group();
    stickAnchor.position.set(-0.38, 0.68, 0.14);
    bodyPivot.add(stickAnchor);

    const stickPivot = new THREE.Group();
    stickPivot.rotation.x = -1.16;
    stickPivot.rotation.z = 0.12;
    stickAnchor.add(stickPivot);

    const staffMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.56, 10), stickWoodMat);
    staffMesh.position.set(0, 0.44, 0);
    staffMesh.castShadow = true;
    stickPivot.add(staffMesh);

    const staffTipKnob = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 8), goldMat);
    staffTipKnob.position.set(0, 1.22, 0);
    stickPivot.add(staffTipKnob);

    // 막대기 뒤쪽 끝에서 중력 방향으로 대롱대롱 매달린 큰 보따리
    const bundleHangPivot = new THREE.Group();
    bundleHangPivot.position.set(0, 1.15, 0);
    bundleHangPivot.rotation.x = 1.16;
    stickPivot.add(bundleHangPivot);

    const bundleCord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), goldMat);
    bundleCord.position.set(0, -0.11, 0);
    bundleHangPivot.add(bundleCord);

    const bundleGroup = new THREE.Group();
    bundleGroup.position.set(0, -0.44, 0);
    bundleHangPivot.add(bundleGroup);

    const sackMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), bundleClothMat);
    sackMesh.scale.set(1.06, 1.02, 0.98);
    sackMesh.castShadow = true;
    bundleGroup.add(sackMesh);

    const sackTieRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.038, 8, 20), goldMat);
    sackTieRing.rotation.x = Math.PI / 2;
    sackTieRing.position.set(0, 0.29, 0.01);
    bundleGroup.add(sackTieRing);

    [
      [-0.11, 0.35, 0, 0.28, 0.0],
      [0.11, 0.35, 0, -0.28, 0.0],
      [0, 0.35, 0.11, 0.0, -0.28],
      [0, 0.35, -0.11, 0.0, 0.28]
    ].forEach(([kx, ky, kz, rz, rx]) => {
      const earTie = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.19, 8), bundleClothMat);
      earTie.position.set(kx, ky, kz);
      earTie.rotation.set(rx, 0, rz);
      bundleGroup.add(earTie);
    });

    // 보따리 위로 쏟아질 듯 삐져나온 황금 별모래 결정들
    const bundleStars = [];
    [
      [0, 0.37, 0.02, 0.12],
      [-0.09, 0.35, -0.04, 0.095],
      [0.09, 0.36, 0.06, 0.10],
      [0.02, 0.44, -0.03, 0.08]
    ].forEach(([sx, sy, sz, sr], idx) => {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(sr, 0), brightStarMat);
      star.position.set(sx, sy, sz);
      star.rotation.set(idx * 0.5, idx * 0.8, 0.3);
      bundleGroup.add(star);
      bundleStars.push({ mesh: star, baseY: sy, phase: idx * 1.4 });
    });

    // 동글동글 귀 없는 하얀 물범 얼굴 & 상인 모자
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.94, 0.04);
    bodyPivot.add(headGroup);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 18), sealWhiteMat);
    headSphere.scale.set(1.12, 0.98, 1.04);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // 물범 특유의 통통한 입가 볼록살 & 깨어있는 눈 / 자는 감은 눈
    const awakeEyeMeshes = [];
    const sleepEyeMeshes = [];
    const sleepEyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    [-1, 1].forEach(side => {
      const cheekPuff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), sealWhiteMat);
      cheekPuff.scale.set(1.08, 0.86, 0.82);
      cheekPuff.position.set(side * 0.095, -0.055, 0.31);
      headGroup.add(cheekPuff);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), eyeMat);
      eye.position.set(side * 0.14, 0.065, 0.325);
      headGroup.add(eye);
      awakeEyeMeshes.push(eye);

      const eyeShine = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeShineMat);
      eyeShine.position.set(side * 0.14 + 0.015, 0.082, 0.362);
      headGroup.add(eyeShine);
      awakeEyeMeshes.push(eyeShine);

      // 수면 상태용 포근한 감은 눈 아치
      const sleepEye = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 14, Math.PI), sleepEyeMat);
      sleepEye.position.set(side * 0.14, 0.058, 0.348);
      sleepEye.rotation.set(-0.14, side * 0.36, Math.PI - side * 0.08);
      sleepEye.visible = false;
      headGroup.add(sleepEye);
      sleepEyeMeshes.push(sleepEye);

      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), blushMat);
      blush.scale.set(1.20, 0.72, 0.32);
      blush.position.set(side * 0.22, -0.045, 0.30);
      headGroup.add(blush);

      // 깜찍한 수염 3가닥
      [-0.025, 0, 0.025].forEach((wy, wIdx) => {
        const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.15, 4), whiskerMat);
        whisker.rotation.z = Math.PI / 2 + side * (wIdx - 1) * 0.14;
        whisker.rotation.y = -side * 0.25;
        whisker.position.set(side * 0.20, -0.05 + wy, 0.34);
        headGroup.add(whisker);
      });
    });

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), noseMat);
    nose.scale.set(1.22, 0.84, 0.72);
    nose.position.set(0, 0.005, 0.395);
    headGroup.add(nose);

    const sleepBubbleMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    });
    const sleepBubbleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), sleepBubbleMat);
    sleepBubbleMesh.position.set(0.042, -0.008, 0.435);
    sleepBubbleMesh.visible = false;
    headGroup.add(sleepBubbleMesh);

    // 앙증맞은 상인 모자 & 붉은 두건 띠
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.30, -0.01);
    hatGroup.rotation.x = -0.10;
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.045, 22), hatStrawMat);
    hatBrim.castShadow = true;
    hatGroup.add(hatBrim);
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.18, 18), hatStrawMat);
    hatCrown.position.y = 0.095;
    hatCrown.castShadow = true;
    hatGroup.add(hatCrown);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.245, 0.055, 18), bandanaMat);
    hatBand.position.y = 0.055;
    hatGroup.add(hatBand);
    const hatCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 14), goldMat);
    hatCoin.rotation.x = Math.PI / 2;
    hatCoin.position.set(0, 0.075, 0.235);
    hatGroup.add(hatCoin);
    headGroup.add(hatGroup);

    // 이름표 앵커 & 클릭 히트박스 & 수면 'Zzz' 스프라이트 그룹
    const labelAnchor = new THREE.Object3D();
    labelAnchor.position.set(0, 2.28, 0);
    otterRoot.add(labelAnchor);

    const sleepZGroup = new THREE.Group();
    sleepZGroup.position.set(0.24, 1.26, 0.24);
    sleepZGroup.visible = true;
    otterRoot.add(sleepZGroup);

    const sleepZSprites = [];
    const makeZTex = (glyph) => window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = '900 84px "Jua", "Pretendard", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(glyph, w * 0.5, h * 0.5);
    });
    [
      { glyph: 'z', scale: 0.30, phase: 0.0, bx: 0.04 },
      { glyph: 'z', scale: 0.38, phase: 0.33, bx: 0.14 },
      { glyph: 'Z', scale: 0.46, phase: 0.66, bx: 0.24 }
    ].forEach(cfg => {
      const mat = new THREE.SpriteMaterial({ map: makeZTex(cfg.glyph), transparent: true, opacity: 0.9, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(cfg.scale, cfg.scale, 1);
      sp.position.set(cfg.bx, 0, 0);
      sleepZGroup.add(sp);
      sleepZSprites.push({ sprite: sp, mat, baseX: cfg.bx, baseScale: cfg.scale, phase: cfg.phase });
    });

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const otterHitMesh = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 10), hitMat);
    otterHitMesh.position.set(0, 1.15, 0);
    otterHitMesh.userData.dalsuMerchant = 'otter';
    otterRoot.add(otterHitMesh);

    // 2-B) 모찌 바로 앞쪽 옆에 세워둔 커다란 스탠드형 3D 디지털 LED 전자시계
    const clockStandRoot = new THREE.Group();
    clockStandRoot.position.set(bodyX, bodyY, bodyZ);
    clockStandRoot.rotation.y = rotY;
    clockStandRoot.visible = false;
    rootGroup.add(clockStandRoot);

    const clockStandOffset = new THREE.Group();
    const offX = 1.32;
    const offZ = -0.92;
    const clockWX = bodyX + offX * Math.cos(rotY) + offZ * Math.sin(rotY);
    const clockWZ = bodyZ - offX * Math.sin(rotY) + offZ * Math.cos(rotY);
    const clockWY = this.getGroundHeight(clockWX, clockWZ);
    clockStandOffset.position.set(offX, clockWY - bodyY, offZ);
    clockStandOffset.rotation.y = -0.20;
    clockStandRoot.add(clockStandOffset);

    const clockShadow = this._createContactShadowDisc(1.45, 0.78, 0.36);
    clockShadow.position.set(0, 0.015, 0);
    clockStandOffset.add(clockShadow);

    const frameDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.28 });
    const clockAccentMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.45
    });
    const standWoodMat = this._makeSoftMat('#7c4a26', { roughness: 0.70, soften: 0.35 });
    [-0.78, 0.78].forEach(lx => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.078, 1.98, 10), standWoodMat);
      leg.position.set(lx, 0.99, 0);
      leg.castShadow = true;
      clockStandOffset.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 12), clockAccentMat);
      foot.position.set(lx, 0.04, 0);
      clockStandOffset.add(foot);
    });
    const standCrossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.56, 8), standWoodMat);
    standCrossBar.rotation.z = Math.PI / 2;
    standCrossBar.position.set(0, 1.32, 0);
    standCrossBar.castShadow = true;
    clockStandOffset.add(standCrossBar);

    const boardBezel = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.34, 0.16), frameDarkMat);
    boardBezel.position.set(0, 2.15, 0);
    boardBezel.castShadow = true;
    boardBezel.userData.dalsuMerchant = 'otter';
    clockStandOffset.add(boardBezel);

    const bezelTrim = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.40, 0.10), clockAccentMat);
    bezelTrim.position.set(0, 2.15, -0.02);
    clockStandOffset.add(bezelTrim);

    const clockCanvas = document.createElement('canvas');
    clockCanvas.width = 512;
    clockCanvas.height = 256;
    const clockCtx = clockCanvas.getContext('2d');
    const clockTex = new THREE.CanvasTexture(clockCanvas);
    clockTex.colorSpace = THREE.SRGBColorSpace;
    const clockScreenMat = new THREE.MeshBasicMaterial({ map: clockTex });
    const clockScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.14), clockScreenMat);
    clockScreen.position.set(0, 2.15, 0.086);
    clockScreen.userData.dalsuMerchant = 'otter';
    clockStandOffset.add(clockScreen);

    // 모찌 O/X 바다 퀴즈 바닥 원판 구역 (초기 숨김, 모찌 기준 모래사장 앞쪽 좌/우 1.60m, -2.30m)
    const oxZoneGroup = new THREE.Group();
    oxZoneGroup.visible = false;
    rootGroup.add(oxZoneGroup);

    const makeOxPadSet = (isO, choiceIdx, localX, localZ) => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 118);
      if (isO) {
        grad.addColorStop(0, 'rgba(41, 182, 246, 0.42)');
        grad.addColorStop(0.75, 'rgba(14, 165, 233, 0.28)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0.06)');
      } else {
        grad.addColorStop(0, 'rgba(255, 82, 82, 0.42)');
        grad.addColorStop(0.75, 'rgba(239, 68, 68, 0.28)');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0.06)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 116, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isO ? '#7dd3fc' : '#fca5a5';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(128, 128, 110, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineCap = 'round';
      if (isO) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.arc(128, 128, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(128, 128, 52, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.moveTo(84, 84);
        ctx.lineTo(172, 172);
        ctx.moveTo(172, 84);
        ctx.lineTo(84, 172);
        ctx.stroke();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(84, 84);
        ctx.lineTo(172, 172);
        ctx.moveTo(172, 84);
        ctx.lineTo(84, 172);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(cvs);
      tex.colorSpace = THREE.SRGBColorSpace;
      const visualMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const visualMesh = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), visualMat);
      visualMesh.rotation.x = -Math.PI / 2;
      visualMesh.position.set(localX, 0.04, localZ);
      oxZoneGroup.add(visualMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: isO ? '#38bdf8' : '#fb7185',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.24, 32), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(localX, 0.05, localZ);
      oxZoneGroup.add(ringMesh);

      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.22, 1.22, 0.22, 24),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(localX, 0.11, localZ);
      hitMesh.userData.mochiOxPad = true;
      hitMesh.userData.mochiOxChoice = choiceIdx;
      oxZoneGroup.add(hitMesh);

      return { hitMesh, visualMesh, visualMat, ringMesh, ringMat, localX, localZ };
    };

    const oPadSet = makeOxPadSet(true, 0, 1.60, -2.30);
    const xPadSet = makeOxPadSet(false, 1, -1.60, -2.30);

    this.dalsuMerchant = {
      x,
      y,
      z,
      bodyX,
      bodyY,
      bodyZ,
      baseRotY: rotY,
      seatIndex: 0,
      clockOffX: offX,
      clockOffZ: offZ,
      clockWorldX: clockWX,
      clockWorldZ: clockWZ,
      rootGroup,
      otterRoot,
      otterGroup,
      bodyPivot,
      headGroup,
      hatGroup,
      leftArmPivot,
      rightArmPivot,
      stickAnchor,
      stickPivot,
      bundleHangPivot,
      bundleGroup,
      bundleStars,
      awakeEyeMeshes,
      sleepEyeMeshes,
      sleepBubbleMesh,
      sleepZGroup,
      sleepZSprites,
      clockStandRoot,
      clockStandOffset,
      clockCanvas,
      clockCtx,
      clockTex,
      boardBezel,
      clockScreen,
      oxZoneGroup,
      oPadMesh: oPadSet.hitMesh,
      oRingMesh: oPadSet.ringMesh,
      oRingMat: oPadSet.ringMat,
      oPadVisual: oPadSet.visualMesh,
      oPadVisualMat: oPadSet.visualMat,
      oLocalX: oPadSet.localX,
      oLocalZ: oPadSet.localZ,
      xPadMesh: xPadSet.hitMesh,
      xRingMesh: xPadSet.ringMesh,
      xRingMat: xPadSet.ringMat,
      xPadVisual: xPadSet.visualMesh,
      xPadVisualMat: xPadSet.visualMat,
      xLocalX: xPadSet.localX,
      xLocalZ: xPadSet.localZ,
      oxHighlightWinner: -1,
      oZoneWorld: null,
      xZoneWorld: null,
      lastClockKey: '',
      labelAnchor,
      otterHitMesh,
      active: false,
      danceTimer: 0,
      sleepTwitchTimer: 0
    };
    this._syncDalsuToCampfire();
    this.setDalsuVisible(false);
    this.updateDalsuClockDisplay(180, 0, false);
  }

  _syncDalsuToCampfire() {
    const dm = this.dalsuMerchant;
    const hs = this.hotSpring;
    if (!dm || !hs || !Number.isFinite(hs.x) || !Number.isFinite(hs.z)) return;

    const seatIdx = Number.isInteger(dm.seatIndex) ? dm.seatIndex : 0;
    const seat = Array.isArray(hs.seats) ? hs.seats[seatIdx] : null;

    let wx;
    let wy;
    let wz;
    let baseRotY;

    if (seat && Number.isFinite(seat.worldX) && Number.isFinite(seat.worldZ)) {
      wx = seat.worldX;
      wz = seat.worldZ;
      wy = Number.isFinite(seat.worldY) ? seat.worldY : this.getGroundHeight(wx, wz);
      baseRotY = Number.isFinite(seat.faceAngle) ? seat.faceAngle : Math.atan2(hs.x - wx, hs.z - wz);
    } else {
      wx = hs.x;
      wz = hs.z - 2.38;
      wy = this.getGroundHeight(wx, wz);
      baseRotY = Math.atan2(hs.x - wx, hs.z - wz);
    }

    dm.x = hs.x;
    dm.y = Number.isFinite(hs.baseY) ? hs.baseY : this.getGroundHeight(hs.x, hs.z);
    dm.z = hs.z;
    dm.bodyX = wx;
    dm.bodyY = wy;
    dm.bodyZ = wz;
    dm.baseRotY = baseRotY;

    if (dm.otterRoot) {
      dm.otterRoot.position.set(wx, wy, wz);
      dm.otterRoot.rotation.y = baseRotY;
    }
    if (dm.clockStandRoot) {
      dm.clockStandRoot.position.set(wx, wy, wz);
      dm.clockStandRoot.rotation.y = baseRotY;
    }

    const offX = Number.isFinite(dm.clockOffX) ? dm.clockOffX : 1.32;
    const offZ = Number.isFinite(dm.clockOffZ) ? dm.clockOffZ : -0.92;
    const clockWX = wx + offX * Math.cos(baseRotY) + offZ * Math.sin(baseRotY);
    const clockWZ = wz - offX * Math.sin(baseRotY) + offZ * Math.cos(baseRotY);
    const clockWY = this.getGroundHeight(clockWX, clockWZ);
    dm.clockWorldX = clockWX;
    dm.clockWorldZ = clockWZ;
    if (dm.clockStandOffset) {
      dm.clockStandOffset.position.set(offX, clockWY - wy, offZ);
    }

    if (dm.oxZoneGroup) {
      dm.oxZoneGroup.position.set(wx, wy, wz);
      dm.oxZoneGroup.rotation.y = baseRotY;
      const syncPadHeight = (lx, lz, hitMesh, visualMesh, ringMesh) => {
        const pwx = wx + lx * Math.cos(baseRotY) + lz * Math.sin(baseRotY);
        const pwz = wz - lx * Math.sin(baseRotY) + lz * Math.cos(baseRotY);
        const pwy = this.getGroundHeight(pwx, pwz);
        const relY = pwy - wy;
        if (visualMesh) visualMesh.position.y = relY + 0.04;
        if (ringMesh) ringMesh.position.y = relY + 0.05;
        if (hitMesh) hitMesh.position.y = relY + 0.11;
        return { x: pwx, y: pwy, z: pwz };
      };
      dm.oZoneWorld = syncPadHeight(dm.oLocalX ?? 1.60, dm.oLocalZ ?? -2.30, dm.oPadMesh, dm.oPadVisual, dm.oRingMesh);
      dm.xZoneWorld = syncPadHeight(dm.xLocalX ?? -1.60, dm.xLocalZ ?? -2.30, dm.xPadMesh, dm.xPadVisual, dm.xRingMesh);
    }

    if (dm.rootGroup) {
      dm.rootGroup.updateMatrixWorld(true);
    }
  }

  redrawSparklerSign() {
    const signCvs = this._sparklerSignCanvas;
    const signTex = this._sparklerSignTex;
    if (!signCvs || !signTex) return;
    const sCtx = signCvs.getContext('2d');
    if (!sCtx) return;
    sCtx.clearRect(0, 0, signCvs.width, signCvs.height);
    sCtx.fillStyle = '#3b2313';
    sCtx.beginPath();
    if (typeof sCtx.roundRect === 'function') {
      sCtx.roundRect(8, 8, 240, 112, 18);
    } else {
      sCtx.rect(8, 8, 240, 112);
    }
    sCtx.fill();
    sCtx.strokeStyle = '#ffd166';
    sCtx.lineWidth = 5;
    sCtx.stroke();
    sCtx.fillStyle = '#fff3c4';
    const labelText = _worldT('world.sparkler.sign', null, '✨ 스파클라');
    sCtx.font = (_worldLang() === 'en')
      ? 'bold 34px "Pretendard", "Apple SD Gothic Neo", sans-serif'
      : 'bold 40px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText(labelText, 128, 66);
    signTex.needsUpdate = true;
  }

  updateDalsuClockDisplay(remainSec = 180, zoneCount = 0, isUrgent = false) {
    const dm = this.dalsuMerchant;
    if (!dm || !dm.clockCtx || !dm.clockTex) return;
    const secClamped = Math.max(0, Math.floor(Number(remainSec) || 0));
    const countClamped = Math.max(0, Math.floor(Number(zoneCount) || 0));
    const urgentFlag = Boolean(isUrgent);
    this._lastClockRemainSec = secClamped;
    this._lastClockZoneCount = countClamped;
    this._lastClockUrgent = urgentFlag;
    const blinkPhase = urgentFlag ? (secClamped % 2 === 0 ? 1 : 0) : 0;
    const lang = _worldLang();
    const key = `${lang}|${secClamped}|${countClamped}|${urgentFlag ? 1 : 0}|${blinkPhase}`;
    if (dm.lastClockKey === key) return;
    dm.lastClockKey = key;

    const ctx = dm.clockCtx;
    const w = dm.clockCanvas.width;
    const h = dm.clockCanvas.height;

    ctx.fillStyle = urgentFlag && blinkPhase === 0 ? '#0c233c' : '#08182e';
    ctx.fillRect(0, 0, w, h);

    // 은은한 도트 그리드 LED 질감
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let gy = 8; gy < h; gy += 16) {
      for (let gx = 8; gx < w; gx += 16) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    ctx.strokeStyle = urgentFlag ? '#5eead4' : '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // 윗줄: 보따리 오픈까지 + 크고 선명한 네온 시안 '착석 N명' 캡슐 배지
    ctx.fillStyle = '#a5f3fc';
    ctx.font = lang === 'en'
      ? 'bold 26px "Pretendard Variable", Pretendard, sans-serif'
      : 'bold 28px "Pretendard Variable", Pretendard, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(_worldT('dalsu.clock_countdown', null, '보따리 오픈까지'), 28, 56);

    const badgeText = countClamped === 0
      ? _worldT('dalsu.clock_seated_0', null, '착석 0명')
      : (countClamped === 1
        ? _worldT('dalsu.clock_seated_1', null, '착석 1명 ★')
        : (countClamped === 2
          ? _worldT('dalsu.clock_seated_2', null, '착석 2명 ♡')
          : _worldT('dalsu.clock_seated_n', { count: countClamped }, `착석 ${countClamped}명 ★`)));
    const badgeFill = countClamped === 0
      ? '#1e293b'
      : (countClamped === 1 ? '#0284c7' : (countClamped === 2 ? '#0d9488' : '#0891b2'));
    const badgeStroke = countClamped === 0
      ? '#64748b'
      : (countClamped === 1 ? '#38bdf8' : (countClamped === 2 ? '#5eead4' : '#fde047'));
    const badgeTextColor = countClamped === 0
      ? '#cbd5e1'
      : (countClamped >= 3 ? '#fef08a' : '#ffffff');
    const badgeShadowColor = countClamped === 0
      ? 'rgba(15, 23, 42, 0.25)'
      : (countClamped === 1
        ? 'rgba(56, 189, 248, 0.65)'
        : (countClamped === 2 ? 'rgba(45, 212, 191, 0.65)' : 'rgba(253, 224, 71, 0.70)'));
    const badgeShadowBlur = countClamped === 0 ? 4 : (countClamped >= 3 ? 16 : 14);

    ctx.font = 'bold 34px "Pretendard Variable", Pretendard, sans-serif';
    const bw = Math.max(176, ctx.measureText(badgeText).width + 44);
    const bh = 58;
    const bx = w - bw - 24;
    const by = 24;
    ctx.save();
    ctx.shadowColor = badgeShadowColor;
    ctx.shadowBlur = badgeShadowBlur;
    ctx.fillStyle = badgeFill;
    ctx.strokeStyle = badgeStroke;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bx, by, bw, bh, 29);
    } else {
      ctx.rect(bx, by, bw, bh);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = badgeTextColor;
    ctx.font = 'bold 34px "Pretendard Variable", Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 1);

    // 아랫줄: 큼직한 LED 디지털 숫자 카운트다운
    const mm = String(Math.floor(secClamped / 60)).padStart(2, '0');
    const ss = String(secClamped % 60).padStart(2, '0');
    const timeText = `${mm}:${ss}`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 118px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    ctx.shadowColor = urgentFlag ? 'rgba(94, 234, 212, 0.85)' : 'rgba(56, 189, 248, 0.65)';
    ctx.shadowBlur = urgentFlag ? 24 : 16;
    ctx.fillStyle = urgentFlag ? (blinkPhase === 0 ? '#5eead4' : '#ecfeff') : '#67e8f9';
    ctx.fillText(timeText, w * 0.5, 168);
    ctx.restore();

    dm.clockTex.needsUpdate = true;
  }

  getDalsuSpotWorldPos() {
    if (this.hotSpring && Number.isFinite(this.hotSpring.x) && Number.isFinite(this.hotSpring.z)) {
      const hs = this.hotSpring;
      return {
        x: hs.x,
        y: Number.isFinite(hs.baseY) ? hs.baseY : this.getGroundHeight(hs.x, hs.z),
        z: hs.z
      };
    }
    if (!this.dalsuMerchant) return { x: 9.35, y: this.getGroundHeight(9.35, -2.42), z: -2.42 };
    const dm = this.dalsuMerchant;
    return { x: dm.x, y: dm.y, z: dm.z };
  }

  getDalsuMerchantWorldPos() {
    return this.getDalsuSpotWorldPos();
  }

  getDalsuMerchantBodyWorldPos() {
    if (!this.dalsuMerchant) return this.getDalsuSpotWorldPos();
    const dm = this.dalsuMerchant;
    return {
      x: Number.isFinite(dm.bodyX) ? dm.bodyX : dm.x,
      y: Number.isFinite(dm.bodyY) ? dm.bodyY : dm.y,
      z: Number.isFinite(dm.bodyZ) ? dm.bodyZ : dm.z
    };
  }

  setDalsuVisible(isActive) {
    if (!this.dalsuMerchant) return;
    const dm = this.dalsuMerchant;
    dm.active = Boolean(isActive);
    const devCompact = this._isMochiCampfireFeatureOn();
    if (dm.otterRoot) dm.otterRoot.visible = true;
    if (dm.clockStandRoot) dm.clockStandRoot.visible = devCompact ? false : dm.active;
    if (dm.oxZoneGroup) dm.oxZoneGroup.visible = false;
    if (Array.isArray(dm.awakeEyeMeshes)) {
      for (let i = 0; i < dm.awakeEyeMeshes.length; i++) {
        dm.awakeEyeMeshes[i].visible = dm.active;
      }
    }
    if (Array.isArray(dm.sleepEyeMeshes)) {
      for (let i = 0; i < dm.sleepEyeMeshes.length; i++) {
        dm.sleepEyeMeshes[i].visible = !dm.active;
      }
    }
    if (dm.sleepBubbleMesh) dm.sleepBubbleMesh.visible = !dm.active;
    if (dm.sleepZGroup) dm.sleepZGroup.visible = !dm.active;
    if (dm.labelAnchor) dm.labelAnchor.position.y = dm.active ? 2.28 : 2.22;
    if (dm.otterHitMesh) dm.otterHitMesh.position.y = dm.active ? 1.22 : 1.05;
    if (!dm.active) {
      dm.danceTimer = 0;
      if (dm.bodyPivot) {
        dm.bodyPivot.position.set(0, -0.04, 0);
        dm.bodyPivot.rotation.set(0.03, 0, 0.03);
        dm.bodyPivot.scale.set(1, 1, 1);
      }
      if (dm.headGroup) {
        dm.headGroup.position.set(0, 0.94, 0.04);
        dm.headGroup.rotation.set(0.06, -0.04, 0.05);
      }
      if (dm.hatGroup) dm.hatGroup.rotation.x = -0.08;
      if (dm.leftArmPivot) dm.leftArmPivot.rotation.set(-0.28, 0.22, -0.32);
      if (dm.rightArmPivot) dm.rightArmPivot.rotation.set(-0.28, -0.22, 0.32);
      if (dm.stickAnchor) dm.stickAnchor.position.set(-0.38, 0.68, 0.14);
      if (dm.stickPivot) dm.stickPivot.rotation.set(-1.16, 0, 0.12);
      if (dm.bundleHangPivot) {
        dm.bundleHangPivot.position.set(0, 1.15, 0);
        dm.bundleHangPivot.rotation.set(1.16, 0, 0);
      }
      if (dm.bundleGroup) dm.bundleGroup.position.set(0, -0.44, 0);
    } else {
      dm.sleepTwitchTimer = 0;
      if (dm.bodyPivot) {
        dm.bodyPivot.position.set(0, -0.04, 0);
        dm.bodyPivot.rotation.set(0, 0, 0);
        dm.bodyPivot.scale.set(1, 1, 1);
      }
      if (dm.headGroup) {
        dm.headGroup.position.set(0, 0.94, 0.04);
        dm.headGroup.rotation.set(0, 0, 0);
      }
      if (dm.hatGroup) dm.hatGroup.rotation.x = -0.10;
      if (dm.stickAnchor) dm.stickAnchor.position.set(-0.38, 0.68, 0.14);
      if (dm.stickPivot) dm.stickPivot.rotation.set(-1.16, 0, 0.12);
      if (dm.bundleHangPivot) {
        dm.bundleHangPivot.position.set(0, 1.15, 0);
        dm.bundleHangPivot.rotation.set(1.16, 0, 0);
      }
      if (dm.bundleGroup) dm.bundleGroup.position.set(0, -0.44, 0);
    }
  }

  triggerDalsuDance(duration = 4.2) {
    if (!this.dalsuMerchant) return;
    this.dalsuMerchant.danceTimer = Math.max(this.dalsuMerchant.danceTimer || 0, duration);
  }

  triggerDalsuSleepTwitch(duration = 1.15) {
    if (!this.dalsuMerchant) return;
    this.dalsuMerchant.sleepTwitchTimer = Math.max(this.dalsuMerchant.sleepTwitchTimer || 0, duration);
  }

  pickDalsuMerchant(raycaster, maxDist = 48) {
    if (!this.dalsuMerchant || this.activeSpace !== 'public' || !raycaster || typeof raycaster.intersectObjects !== 'function') {
      return null;
    }
    const dm = this.dalsuMerchant;
    const targets = [];
    if (dm.otterHitMesh) targets.push(dm.otterHitMesh);
    if (dm.clockStandRoot && dm.clockStandRoot.visible && this._isMochiCampfireFeatureOn()) {
      if (dm.boardBezel) targets.push(dm.boardBezel);
      if (dm.clockScreen) targets.push(dm.clockScreen);
    }
    if (targets.length === 0) return null;
    const hits = raycaster.intersectObjects(targets, false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance <= maxDist) {
        return dm.active ? 'otter' : 'sleeping';
      }
    }
    return null;
  }

  setMochiOxZonesVisible(visible, highlightWinner = -1) {
    const dm = this.dalsuMerchant;
    if (!dm || !dm.oxZoneGroup) return;
    // 개발계 개편: 바닥 O/X 원판 대신 모달 팝업 퀴즈 사용 — 바닥 원판 항상 숨김 유지
    dm.oxZoneGroup.visible = false;
    dm.oxHighlightWinner = -1;
    return;

    const win = dm.oxHighlightWinner;
    if (dm.oRingMat && dm.oPadVisualMat) {
      dm.oRingMat.color.set(win === 0 ? '#ffd43b' : '#38bdf8');
      dm.oPadVisualMat.opacity = win === 1 ? 0.35 : 0.96;
      dm.oRingMat.opacity = win === 1 ? 0.32 : 0.92;
    }
    if (dm.xRingMat && dm.xPadVisualMat) {
      dm.xRingMat.color.set(win === 1 ? '#ffd43b' : '#fb7185');
      dm.xPadVisualMat.opacity = win === 0 ? 0.35 : 0.96;
      dm.xRingMat.opacity = win === 0 ? 0.32 : 0.92;
    }
  }

  pickMochiOxPad(raycaster, maxDist = 48) {
    if (!this._isMochiCampfireFeatureOn()) return -1;
    const dm = this.dalsuMerchant;
    if (!dm || this.activeSpace !== 'public' || !dm.oxZoneGroup || !dm.oxZoneGroup.visible || !raycaster || typeof raycaster.intersectObjects !== 'function') {
      return -1;
    }
    const targets = [];
    if (dm.oPadMesh) targets.push(dm.oPadMesh);
    if (dm.xPadMesh) targets.push(dm.xPadMesh);
    if (targets.length === 0) return -1;
    const hits = raycaster.intersectObjects(targets, false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance <= maxDist && hits[i].object && typeof hits[i].object.userData.mochiOxChoice === 'number') {
        return hits[i].object.userData.mochiOxChoice;
      }
    }
    return -1;
  }

  updateMochiQuizBoard(topLeft, badgeRight, bigCenter, isUrgent = false) {
    const dm = this.dalsuMerchant;
    if (!dm || !dm.clockCtx || !dm.clockTex || !dm.clockCanvas) return;
    const key = `${topLeft || ''}|${badgeRight || ''}|${bigCenter || ''}|${isUrgent ? 1 : 0}`;
    if (dm.lastClockKey === key) return;
    dm.lastClockKey = key;

    const ctx = dm.clockCtx;
    const w = dm.clockCanvas.width;
    const h = dm.clockCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // 딥 네이비-틸 전광판 배경
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, isUrgent ? '#2b0f1b' : '#0b1c2e');
    bg.addColorStop(1, isUrgent ? '#160912' : '#0f273c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 외곽 네온 프레임
    ctx.strokeStyle = isUrgent ? '#ff4d6d' : '#fbbf24';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // 상단 상태 바
    ctx.fillStyle = isUrgent ? 'rgba(255, 77, 109, 0.22)' : 'rgba(251, 191, 36, 0.16)';
    ctx.fillRect(20, 20, w - 40, 54);

    ctx.font = 'bold 26px "Pretendard", "Apple SD Gothic Neo", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(String(topLeft || ''), 32, 47);

    // 우측 카운트다운 / 배지
    const badgeText = String(badgeRight || '');
    if (badgeText) {
      ctx.font = 'bold 26px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      const tw = Math.min(180, Math.max(88, ctx.measureText(badgeText).width + 26));
      ctx.fillStyle = isUrgent ? '#ef4444' : '#f59e0b';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(w - 28 - tw, 26, tw, 42, 12);
      } else {
        ctx.rect(w - 28 - tw, 26, tw, 42);
      }
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(badgeText, w - 28 - tw / 2, 47);
    }

    // 하단 중앙 큰 안내/문제 문구 (최대 2줄 자동 줄바꿈)
    const mainStr = String(bigCenter || '');
    const lines = [];
    if (mainStr.includes('\n')) {
      mainStr.split('\n').forEach((ln) => { if (ln.trim()) lines.push(ln.trim()); });
    } else if (mainStr.length > 20) {
      const mid = Math.ceil(mainStr.length / 2);
      const sp = mainStr.lastIndexOf(' ', mid + 3);
      const splitIdx = sp >= 8 ? sp : mid;
      lines.push(mainStr.slice(0, splitIdx).trim());
      lines.push(mainStr.slice(splitIdx).trim());
    } else {
      lines.push(mainStr);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = isUrgent ? '#ffe4e6' : '#ffffff';
    if (lines.length >= 2) {
      ctx.font = 'bold 31px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(lines[0], w / 2, 134, w - 44);
      ctx.fillText(lines[1], w / 2, 186, w - 44);
    } else {
      ctx.font = 'bold 42px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(lines[0] || '', w / 2, 162, w - 44);
    }

    dm.clockTex.needsUpdate = true;
  }

  _updateDalsuMerchant(dt, px, pz) {
    const dm = this.dalsuMerchant;
    if (!dm) return;

    const t = this.time;

    // 플레이어를 따라 몸 방향을 돌리지 않고 원래 정면 방향 고정
    dm.otterRoot.rotation.y = dm.baseRotY;

    if (!dm.active) {
      const breath = Math.sin(t * 1.15);
      const isTwitching = dm.sleepTwitchTimer > 0;
      const twitch = isTwitching ? Math.sin(t * 24.0) * (dm.sleepTwitchTimer / 1.15) : 0;
      if (isTwitching) {
        dm.sleepTwitchTimer = Math.max(0, dm.sleepTwitchTimer - dt);
      }
      dm.bodyPivot.position.set(0, -0.04 + breath * 0.010, 0);
      dm.bodyPivot.rotation.set(0.03 + breath * 0.012, twitch * 0.05, 0.03 + twitch * 0.04);
      dm.bodyPivot.scale.set(1.0 + breath * 0.016, 1.0 - breath * 0.012, 1.0 + breath * 0.016);
      dm.headGroup.position.set(0, 0.94, 0.04);
      dm.headGroup.rotation.set(0.06 + breath * 0.025, -0.04 + twitch * 0.08, 0.05 + twitch * 0.06);
      if (dm.hatGroup) dm.hatGroup.rotation.x = -0.08 + twitch * 0.06;
      dm.leftArmPivot.rotation.set(-0.28 + twitch * 0.18, 0.22, -0.32);
      dm.rightArmPivot.rotation.set(-0.28 - twitch * 0.18, -0.22, 0.32);
      if (dm.stickAnchor) dm.stickAnchor.position.set(-0.38, 0.68, 0.14);
      if (dm.stickPivot) dm.stickPivot.rotation.set(-1.16, 0, 0.12);
      if (dm.bundleHangPivot) {
        dm.bundleHangPivot.position.set(0, 1.15, 0);
        dm.bundleHangPivot.rotation.set(1.16, 0, 0);
      }
      if (dm.bundleGroup) dm.bundleGroup.position.set(0, -0.44, 0);
      if (dm.sleepBubbleMesh) {
        const bScale = isTwitching ? 0.25 : (0.83 + breath * 0.35);
        dm.sleepBubbleMesh.scale.setScalar(bScale);
        dm.sleepBubbleMesh.position.set(0.042, -0.008, 0.435 + breath * 0.014);
      }
      if (Array.isArray(dm.sleepZSprites)) {
        for (let i = 0; i < dm.sleepZSprites.length; i++) {
          const zs = dm.sleepZSprites[i];
          const p = (t * 0.36 + zs.phase) % 1;
          zs.sprite.position.set(
            zs.baseX + p * 0.22 + Math.sin(t * 2.0 + zs.phase * 6.0) * 0.05,
            p * 0.68,
            0
          );
          const sc = zs.baseScale * (0.78 + p * 0.45);
          zs.sprite.scale.set(sc, sc, 1);
          zs.mat.opacity = p < 0.15 ? (p / 0.15) * 0.98 : (p < 0.75 ? 0.98 : Math.max(0, (1 - p) / 0.25) * 0.98);
        }
      }
      return;
    }

    if (dm.danceTimer > 0) {
      dm.danceTimer = Math.max(0, dm.danceTimer - dt);
    }
    if (dm.oxZoneGroup && dm.oxZoneGroup.visible) {
      const p0 = 1.0 + Math.sin(t * 4.5) * (dm.oxHighlightWinner === 0 ? 0.10 : 0.045);
      const p1 = 1.0 + Math.sin(t * 4.5 + 1.2) * (dm.oxHighlightWinner === 1 ? 0.10 : 0.045);
      if (dm.oRingMesh) dm.oRingMesh.scale.set(dm.oxHighlightWinner === 0 ? p0 * 1.08 : p0, dm.oxHighlightWinner === 0 ? p0 * 1.08 : p0, 1);
      if (dm.xRingMesh) dm.xRingMesh.scale.set(dm.oxHighlightWinner === 1 ? p1 * 1.08 : p1, dm.oxHighlightWinner === 1 ? p1 * 1.08 : p1, 1);
    }
    const dancing = dm.danceTimer > 0;

    // 1) 몸통 & 머리 통통 리듬 (만세 춤일 때는 흥겹게 폴짝!)
    dm.bodyPivot.scale.set(1, 1, 1);
    dm.bodyPivot.rotation.x = 0;
    dm.headGroup.position.set(0, 0.94, 0.04);
    dm.headGroup.rotation.y = 0;
    if (dm.hatGroup) dm.hatGroup.rotation.x = -0.10;
    if (dm.stickAnchor) dm.stickAnchor.position.set(-0.38, 0.68, 0.14);
    if (dm.stickPivot) {
      dm.stickPivot.rotation.set(-1.16, 0, 0.12);
    }
    if (dm.bundleHangPivot) {
      dm.bundleHangPivot.position.set(0, 1.15, 0);
    }
    if (dm.bundleGroup) dm.bundleGroup.position.set(0, -0.44, 0);
    if (dancing) {
      const hop = Math.abs(Math.sin(t * 7.8));
      dm.bodyPivot.position.y = hop * 0.18 - 0.04;
      dm.bodyPivot.rotation.x = 0;
      dm.bodyPivot.rotation.z = Math.sin(t * 7.8) * 0.14;
      dm.headGroup.rotation.z = Math.sin(t * 7.8 + 0.5) * 0.12;
      dm.headGroup.rotation.x = 0;
      dm.leftArmPivot.rotation.x = -1.65 + Math.sin(t * 11.0) * 0.25;
      dm.leftArmPivot.rotation.z = -0.65;
      dm.rightArmPivot.rotation.x = -1.65 - Math.sin(t * 11.0) * 0.25;
      dm.rightArmPivot.rotation.z = 0.65;
    } else {
      dm.bodyPivot.position.y = Math.sin(t * 2.2) * 0.022 - 0.04;
      dm.bodyPivot.rotation.x = -0.05;
      dm.bodyPivot.rotation.z = Math.sin(t * 1.4) * 0.03;
      dm.headGroup.rotation.z = Math.sin(t * 1.8) * 0.045;
      dm.headGroup.rotation.x = Math.sin(t * 2.1) * 0.03;
      dm.leftArmPivot.rotation.x = Math.sin(t * 2.2) * 0.06;
      dm.leftArmPivot.rotation.z = 0;
      dm.rightArmPivot.rotation.x = Math.sin(t * 2.2 + 0.3) * 0.06;
      dm.rightArmPivot.rotation.z = 0;
    }

    // 2) 막대기 끝 보따리 흔들림 & 황금 별모래 결정 반짝 회전
    if (dm.bundleHangPivot) {
      dm.bundleHangPivot.rotation.z = Math.sin(t * (dancing ? 7.8 : 2.1)) * (dancing ? 0.22 : 0.06);
      dm.bundleHangPivot.rotation.x = 1.16 + Math.cos(t * (dancing ? 7.8 : 1.7)) * (dancing ? 0.14 : 0.04);
    }
    for (let i = 0; i < dm.bundleStars.length; i++) {
      const bs = dm.bundleStars[i];
      bs.mesh.rotation.y += dt * (dancing ? 2.4 : 0.9);
      bs.mesh.position.y = bs.baseY + Math.sin(t * 2.8 + bs.phase) * 0.025;
    }
  }

  pickHotSpringSeat(raycaster, maxDist = 48) {
    if (!this.hotSpring || this.activeSpace !== 'public' || !raycaster || !raycaster.ray) return null;
    const hs = this.hotSpring;

    const dalsuSeatIdx = this.dalsuMerchant && Number.isInteger(this.dalsuMerchant.seatIndex)
      ? this.dalsuMerchant.seatIndex
      : 0;

    if (hs.seatHitMeshes && hs.seatHitMeshes.length > 0 && typeof raycaster.intersectObjects === 'function') {
      const hits = raycaster.intersectObjects(hs.seatHitMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const hitSeat = hits[i].object && hits[i].object.userData.hotSpringSeat;
        if (hits[i].distance <= maxDist && hitSeat && hitSeat.index !== dalsuSeatIdx) {
          return hitSeat;
        }
      }
    }

    return null;
  }

  pickCampfireFirepit(raycaster, maxDist = 48) {
    if (!this._isMochiCampfireFeatureOn()) return false;
    if (!this.hotSpring || !this.hotSpring.firepitHitMesh || this.activeSpace !== 'public' || !raycaster || typeof raycaster.intersectObjects !== 'function') {
      return false;
    }
    const hits = raycaster.intersectObjects([this.hotSpring.firepitHitMesh], false);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].distance <= maxDist) return true;
    }
    return false;
  }

  boostCampfireFlames(duration = 12, isFever = false) {
    if (!this._isMochiCampfireFeatureOn() || !this.hotSpring) return;
    const hs = this.hotSpring;
    const dur = Math.max(0, Number(duration) || 0);
    hs.fireBoostTimer = Math.max(hs.fireBoostTimer || 0, dur);
    if (isFever) {
      hs.feverModeTimer = Math.max(hs.feverModeTimer || 0, dur);
    }
  }

  setHighlightedHotSpringSeat(_seat) {
    if (!this.hotSpring || !this.hotSpring.selectedSeatRing) return;
    this.hotSpring.selectedSeatRing.visible = false;
  }

  // 현재 활성 공간(본섬 또는 개인섬/친구섬)의 모닥불들과 플레이어 간 최근접 3D 거리 및 위치 계산
  getNearestCampfire(playerPos, spaceOverride = null) {
    if (!playerPos) return { dist: 999, pos: null };
    const px = Number(playerPos.x) || 0;
    const py = Number(playerPos.y) || 0;
    const pz = Number(playerPos.z) || 0;
    const space = spaceOverride || this.activeSpace || 'public';

    let bestDist = 999;
    let bestPos = null;
    const checkPoint = (cx, cy, cz) => {
      if (!Number.isFinite(cx) || !Number.isFinite(cz)) return;
      const safeY = Number.isFinite(cy) ? cy : 0.25;
      const d = Math.hypot(cx - px, safeY - py, cz - pz);
      if (d < bestDist) {
        bestDist = d;
        bestPos = { x: cx, y: safeY, z: cz };
      }
    };

    if (space === 'public') {
      if (this.hotSpring && (!this.hotSpring.group || this.hotSpring.group.visible !== false)) {
        const hy = (this.hotSpring.group && this.hotSpring.group.position)
          ? this.hotSpring.group.position.y
          : (this.hotSpring.y || 0.3);
        checkPoint(this.hotSpring.x, hy, this.hotSpring.z);
      }
      if (Array.isArray(this.placedMainBeachDecors)) {
        for (let i = 0; i < this.placedMainBeachDecors.length; i++) {
          const d = this.placedMainBeachDecors[i];
          if (!d || d.kindId !== 'campfire_main') continue;
          const cx = Number.isFinite(d.x) ? d.x : (d.mesh && d.mesh.position ? d.mesh.position.x : NaN);
          const cy = Number.isFinite(d.y) ? d.y : (d.mesh && d.mesh.position ? d.mesh.position.y : 0.25);
          const cz = Number.isFinite(d.z) ? d.z : (d.mesh && d.mesh.position ? d.mesh.position.z : NaN);
          checkPoint(cx, cy, cz);
        }
      }
    } else if (Array.isArray(this.placedSanctuaryDecors)) {
      for (let i = 0; i < this.placedSanctuaryDecors.length; i++) {
        const d = this.placedSanctuaryDecors[i];
        if (!d || d.kindId !== 'campfire_main') continue;
        const cx = Number.isFinite(d.x) ? d.x : (d.mesh && d.mesh.position ? d.mesh.position.x : NaN);
        const cy = Number.isFinite(d.y) ? d.y : (d.mesh && d.mesh.position ? d.mesh.position.y : 0.25);
        const cz = Number.isFinite(d.z) ? d.z : (d.mesh && d.mesh.position ? d.mesh.position.z : NaN);
        checkPoint(cx, cy, cz);
      }
    }

    return { dist: bestDist, pos: bestPos };
  }

  // 펭귄 빙하섬 크리스마스 트리 오르골과 플레이어 간 최근접 거리·위치 및 빙하섬 탑승 여부 계산
  getNearestMusicBox(playerPos, spaceOverride = null) {
    if (!playerPos) return { dist: 999, pos: null, isOnIceberg: false };
    const space = spaceOverride || this.activeSpace || 'public';
    if (
      space !== 'public' ||
      !this.iceberg ||
      (this.iceberg.group && this.iceberg.group.visible === false)
    ) {
      return { dist: 999, pos: null, isOnIceberg: false };
    }
    const px = Number(playerPos.x) || 0;
    const py = Number(playerPos.y) || 0;
    const pz = Number(playerPos.z) || 0;
    const tx = this.iceberg.x + (typeof this.iceberg.treeLocalX === 'number' ? this.iceberg.treeLocalX : -0.72);
    const tz = this.iceberg.z + (typeof this.iceberg.treeLocalZ === 'number' ? this.iceberg.treeLocalZ : -0.82);
    const ty = (this.iceberg.bobOffset || 0) + 1.85;
    const dist = Math.hypot(tx - px, (ty - py) * 0.35, tz - pz);
    const isOnIceberg = Boolean(typeof this.isOnIceberg === 'function' && this.isOnIceberg(px, pz));
    return { dist, pos: { x: tx, y: ty, z: tz }, isOnIceberg };
  }

  // 화사한 파스텔 산호 화단과 싱그러운 초록 미역·해초 숲, 탁 트인 모래 물길이 조화롭게 어우러진 바닷속 생태 풍경!
  _buildUnderwaterProps() {
    const THREE = window.THREE;

    // 칙칙함 없이 맑고 사랑스러운 파스텔 산호초 팔레트 (돌판 남발 제거 & 모래와 어우러지는 밝은 산호모래암)
    const reefFamilies = [
      { main: '#ffa3c2', sub: '#ffc7dc', accent: '#ffe49e', rock: '#a8d6ea' }, // 벚꽃 핑크 & 베이비 로즈 & 레몬 버터
      { main: '#82ebd8', sub: '#b4f5ea', accent: '#9eceff', rock: '#a2d3e8' }, // 아쿠아 민트 & 밀크 민트 & 스카이 블루
      { main: '#c7a4ff', sub: '#e2ccff', accent: '#ffb0ca', rock: '#a9d5eb' }, // 소프트 라벤더 & 라일락 & 피치 로즈
      { main: '#ffb599', sub: '#ffd5c2', accent: '#ffe294', rock: '#abd7ea' }, // 살구 피치 & 크림 코랄 & 버터 옐로우
      { main: '#96c8ff', sub: '#bfe0ff', accent: '#ffa8c5', rock: '#a3d3e8' }, // 스카이 페리윙클 & 베이비 블루 & 벚꽃 핑크
      { main: '#ffe08c', sub: '#fff0bd', accent: '#8be8d6', rock: '#a7d6ea' }  // 레몬 버터 크림 & 바닐라 & 아쿠아 민트
    ];

    const deepFamilies = [
      { main: '#9ac4ff', sub: '#c4deff', accent: '#ffa8ca', rock: '#89bcd8' },
      { main: '#c2a3ff', sub: '#dfd0ff', accent: '#88e8d8', rock: '#88bad6' },
      { main: '#ffa3c4', sub: '#ffc8dd', accent: '#9cc8ff', rock: '#8cbdd8' }
    ];

    this.publicUnderwaterFloraGroup.visible = true;
    this.reefPatchCenters = [];

    const isExcluded = (px, pz, pad = 0) => {
      if (this.underwaterBubbleSpring && Math.hypot(px - this.underwaterBubbleSpring.x, pz - this.underwaterBubbleSpring.z) < 6.4 + pad) return true;
      if (this.hotSpring && Math.hypot(px - this.hotSpring.x, pz - this.hotSpring.z) < 4.5 + pad) return true;
      return false;
    };

    const hash01 = n => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    // 1. 과밀하고 복잡했던 배치를 정돈하여 시원한 모래 여백을 살린 24곳 파스텔 산호 화원 패치 (렉 방지 & 개성 강화!)
    const patchDefs = [
      // 안쪽 라군 패치 리프 (r = 26.5 ~ 34.5m, 8곳)
      [0.22, 27.6, 5.2, 'lagoon', 0],
      [0.98, 33.2, 5.5, 'lagoon', 1],
      [1.76, 28.2, 5.3, 'lagoon', 2],
      [2.54, 33.8, 5.6, 'lagoon', 3],
      [3.32, 27.8, 5.2, 'lagoon', 4],
      [4.10, 33.4, 5.5, 'lagoon', 5],
      [4.88, 28.4, 5.3, 'lagoon', 0],
      [5.66, 32.8, 5.4, 'lagoon', 2],

      // 중층 산호 정원 벨트 (r = 40 ~ 52m, 10곳)
      [0.12, 41.5, 6.6, 'slope', 1],
      [0.74, 49.5, 7.0, 'slope', 3],
      [1.38, 42.4, 6.8, 'slope', 5],
      [2.02, 50.8, 7.2, 'slope', 0],
      [2.64, 42.0, 6.7, 'slope', 2],
      [3.28, 50.2, 7.1, 'slope', 4],
      [3.90, 43.0, 6.8, 'slope', 1],
      [4.54, 49.6, 7.0, 'slope', 3],
      [5.16, 42.2, 6.7, 'slope', 5],
      [5.80, 50.4, 7.1, 'slope', 0],

      // 외곽 깊은 바다 부채산호·연산호·산호초 화원 (해저 시야 선명 구간 r = 55.5 ~ 68.0m, 20곳)
      [0.24, 55.5, 7.2, 'deep', 0],
      [0.62, 62.5, 7.6, 'deep', 1],
      [0.98, 65.2, 7.6, 'deep', 2],
      [1.32, 67.2, 7.8, 'deep', 0],
      [1.68, 56.8, 7.4, 'deep', 1],
      [2.04, 63.8, 7.6, 'deep', 2],
      [2.38, 66.0, 7.7, 'deep', 0],
      [2.72, 67.5, 7.8, 'deep', 1],
      [3.06, 57.5, 7.3, 'deep', 2],
      [3.42, 64.2, 7.6, 'deep', 0],
      [3.76, 66.4, 7.7, 'deep', 1],
      [4.12, 67.8, 7.8, 'deep', 2],
      [4.46, 56.0, 7.3, 'deep', 0],
      [4.80, 63.5, 7.6, 'deep', 1],
      [5.14, 65.8, 7.7, 'deep', 2],
      [5.48, 67.0, 7.8, 'deep', 0],
      [5.82, 58.5, 7.5, 'deep', 1],
      [6.12, 64.8, 7.7, 'deep', 2],
      [0.44, 68.0, 7.8, 'deep', 0],
      [3.24, 66.8, 7.8, 'deep', 2]
    ];

    patchDefs.forEach(([ang, dist, patchR, tier, famIdx], pIdx) => {
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      if (isExcluded(cx, cz, patchR * 0.42)) return;
      const rawCy = this.getGroundHeight(cx, cz);
      if (rawCy > -1.42) return;
      const coreScale = tier === 'lagoon' ? 0.96 : (tier === 'slope' ? 1.12 : 1.24);
      const cy = this._getAnchoredSeabedY(cx, cz, 0.95 * coreScale, 'public', 0.10);

      const fam = tier === 'deep'
        ? (pIdx % 2 === 0 ? deepFamilies[famIdx % deepFamilies.length] : reefFamilies[(famIdx + pIdx) % reefFamilies.length])
        : reefFamilies[famIdx % reefFamilies.length];
      const ridgeYaw = ang + Math.PI * 0.5 + (hash01(pIdx * 3.1) - 0.5) * 0.45;

      this.reefPatchCenters.push({
        x: cx,
        y: cy,
        z: cz,
        radius: patchR,
        tier,
        family: fam
      });

      // (A) 군락 중심 포인트: 패치마다 서로 다른 테마 조합으로 다채롭게 피어나는 중심 산호 군락
      this._createNaturalReefColony(cx, cy, cz, fam.main, fam.sub, fam.accent, coreScale, fam.rock, pIdx);

      if (tier !== 'deep') {
        this.coralRestAnchors.push({ spotId: 'public', isNaturalReef: true, x: cx, y: Math.min(-0.85, cy + 1.05), z: cz });
      } else {
        this.coralRestAnchors.push({ spotId: 'public', isDeepAnchor: true, x: cx, y: Math.min(-8.5, cy + 1.20), z: cz });
      }

      // (B) 주변 산호들도 경사면 최저 바닥(_getAnchoredSeabedY)과 자연 산호모래 받침암(fam.rock)으로 해저에 완벽 밀착!
      const midCount = tier === 'deep' ? 5 : (tier === 'slope' ? 4 : 3);
      for (let m = 0; m < midCount; m++) {
        const t = (m / midCount) * Math.PI * 2 + hash01(pIdx * 17 + m) * 0.55;
        const along = Math.cos(t) * patchR * (0.48 + hash01(pIdx * 11 + m * 3) * 0.42);
        const across = Math.sin(t) * patchR * (0.34 + hash01(pIdx * 19 + m * 5) * 0.32);
        const mx = cx + Math.cos(ridgeYaw) * along - Math.sin(ridgeYaw) * across;
        const mz = cz + Math.sin(ridgeYaw) * along + Math.cos(ridgeYaw) * across;
        if (isExcluded(mx, mz, 0.5)) continue;
        const rawMy = this.getGroundHeight(mx, mz);
        if (rawMy > -1.35) continue;

        const distRatio = Math.hypot(mx - cx, mz - cz) / patchR;
        const sc = (1.14 - distRatio * 0.24) * (rawMy > -2.1 ? 0.86 : (tier === 'deep' ? 1.14 : 1.0));
        const my = this._getAnchoredSeabedY(mx, mz, 0.68 * sc, 'public', 0.12);
        const cPrimary = m % 3 === 0 ? fam.main : (m % 3 === 1 ? fam.sub : fam.accent);
        const cSecondary = m % 2 === 0 ? fam.accent : fam.sub;

        if (tier === 'deep') {
          const dKind = (pIdx + m) % 7;
          if (dKind === 0) {
            this._createSeaFan(mx, my, mz, cPrimary, sc * 1.24, ridgeYaw + 0.3, this.publicUnderwaterFloraGroup, 'public', fam.rock);
          } else if (dKind === 1) {
            this._createTubeCoral(mx, my, mz, cPrimary, sc * 1.16, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (dKind === 2) {
            this._createJejuSoftCoralBouquet(mx, my, mz, cPrimary, cSecondary, sc * 1.16, this.publicUnderwaterFloraGroup, 'public', fam.rock);
          } else if (dKind === 3) {
            this._createBubbleCoralCluster(mx, my, mz, cPrimary, cSecondary, sc * 1.10, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (dKind === 4) {
            this._createDreamCrystalLotusGarden(mx, my, mz, cPrimary, cSecondary, fam.accent, sc * 1.08, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (dKind === 5) {
            this._createTableCoral(mx, my, mz, cPrimary, sc * 1.14, this.publicUnderwaterCoralGroup, fam.rock);
          } else {
            this._createStaghornThicket(mx, my, mz, cPrimary, cSecondary, sc * 1.14, this.publicUnderwaterCoralGroup, fam.rock);
          }
        } else {
          const rKind = (pIdx * 3 + m * 2) % 8;
          if (rKind === 0) {
            this._createTableCoral(mx, my, mz, cPrimary, sc * 1.08, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (rKind === 1) {
            this._createStaghornThicket(mx, my, mz, cPrimary, cSecondary, sc * 1.08, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (rKind === 2) {
            this._createJejuSoftCoralBouquet(mx, my, mz, cPrimary, cSecondary, sc * 1.08, this.publicUnderwaterFloraGroup, 'public', fam.rock);
          } else if (rKind === 3) {
            this._createSeaFan(mx, my, mz, cPrimary, sc * 1.12, ridgeYaw + m * 0.6, this.publicUnderwaterFloraGroup, 'public', fam.rock);
          } else if (rKind === 4) {
            this._createTubeCoral(mx, my, mz, cPrimary, sc * 1.02, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (rKind === 5) {
            this._createBubbleCoralCluster(mx, my, mz, cPrimary, cSecondary, sc * 1.00, this.publicUnderwaterCoralGroup, fam.rock);
          } else if (rKind === 6) {
            this._createDreamCrystalLotusGarden(mx, my, mz, cPrimary, cSecondary, fam.accent, sc * 0.98, this.publicUnderwaterCoralGroup, fam.rock);
          } else {
            this._createBrainCoralAndRock(mx, my, mz, cPrimary, sc * 0.96, this.publicUnderwaterCoralGroup, fam.rock);
          }
        }

        if (m === 0) {
          this.coralRestAnchors.push({
            spotId: 'public',
            isDeepAnchor: tier === 'deep',
            x: mx,
            y: Math.min(-0.80, my + 0.88),
            z: mz
          });
        }
      }

      // (C) 군락 가장자리 말미잘·꽃송이 포인트도 경사면 최저 바닥 밀착
      const edgeCount = tier === 'deep' ? 3 : 2;
      for (let f = 0; f < edgeCount; f++) {
        const fa = ridgeYaw + (f / edgeCount) * Math.PI * 2 + 0.42;
        const fr = patchR * (0.74 + hash01(pIdx * 23 + f * 7) * 0.24);
        const fx = cx + Math.cos(fa) * fr;
        const fz = cz + Math.sin(fa) * fr;
        if (isExcluded(fx, fz, 0.4)) continue;
        const rawFy = this.getGroundHeight(fx, fz);
        if (rawFy > -1.32) continue;
        const fy = this._getAnchoredSeabedY(fx, fz, 0.62, 'public', 0.12);

        if ((pIdx + f) % 2 === 0) {
          this._createSoftAnemoneCluster(fx, fy, fz, fam.main, fam.accent, tier === 'deep' ? 1.02 : 0.90, this.publicUnderwaterFloraGroup, 'public', fam.rock);
        } else {
          this._createCoralFlowerbedPatch(fx, fy, fz, fam.sub, fam.accent, tier === 'deep' ? 1.04 : 0.92, this.publicUnderwaterCoralGroup, fam.rock);
        }
      }
    });

    // 1-b. 넓은 모래 물길과 깊은 해저 바닥 사이사이에 피어난 단독 파스텔 산호 꽃송이 34곳
    for (let sIdx = 0; sIdx < 34; sIdx++) {
      const isDeepScatter = sIdx >= 14;
      const sAng = isDeepScatter
        ? ((sIdx - 14) / 20) * Math.PI * 2 + 0.17
        : (sIdx / 14) * Math.PI * 2 + 0.24;
      const sDist = isDeepScatter
        ? (54.0 + ((sIdx - 14) % 5) * 6.8 + hash01(sIdx * 37) * 3.5)
        : (25.5 + (sIdx % 3) * 9.5 + hash01(sIdx * 31) * 3.0);
      const sx = Math.cos(sAng) * sDist;
      const sz = Math.sin(sAng) * sDist;
      if (isExcluded(sx, sz, 0.8)) continue;
      const rawSy = this.getGroundHeight(sx, sz);
      if (rawSy > -1.38) continue;
      const fam = isDeepScatter && sIdx % 2 === 0
        ? deepFamilies[sIdx % deepFamilies.length]
        : reefFamilies[sIdx % reefFamilies.length];
      const sc = isDeepScatter ? 1.12 : 0.92;
      const sy = this._getAnchoredSeabedY(sx, sz, 0.65 * sc, 'public', 0.12);
      if (sIdx % 4 === 0) {
        this._createJejuSoftCoralBouquet(sx, sy, sz, fam.main, fam.sub, sc, this.publicUnderwaterFloraGroup, 'public', fam.rock);
      } else if (sIdx % 4 === 1) {
        this._createStaghornThicket(sx, sy, sz, fam.sub, fam.accent, sc * 0.98, this.publicUnderwaterCoralGroup, fam.rock);
      } else if (sIdx % 4 === 2) {
        this._createDreamCrystalLotusGarden(sx, sy, sz, fam.main, fam.sub, fam.accent, sc * 0.96, this.publicUnderwaterCoralGroup, fam.rock);
      } else {
        this._createSeaFan(sx, sy, sz, fam.main, sc * 1.15, sAng + 0.8, this.publicUnderwaterFloraGroup, 'public', fam.rock);
      }
    }

    // 2. 싱그러운 초록 미역·다시마·감태 숲 40곳 & 초록 잘피 풀밭 26곳 & 하늘거리는 리본 해초 26곳 (경사면 바닥 완전 밀착)
    for (let kIdx = 0; kIdx < 40; kIdx++) {
      let x, z;
      if (kIdx < 24 && this.reefPatchCenters.length > 0) {
        const refPatch = this.reefPatchCenters[kIdx % this.reefPatchCenters.length];
        const angle = kIdx * 2.39996 + 0.72;
        const offsetR = refPatch.radius * (0.62 + (kIdx % 3) * 0.22);
        x = refPatch.x + Math.cos(angle) * offsetR;
        z = refPatch.z + Math.sin(angle) * offsetR;
      } else {
        const angle = (kIdx - 24) * (Math.PI * 2 / 16) + 0.18;
        const dist = 25.0 + (kIdx % 4) * 5.8;
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist;
      }
      if (isExcluded(x, z, 1.0)) continue;
      const rawY = this.getGroundHeight(x, z);
      if (rawY > -1.38) continue;
      const y = this._getAnchoredSeabedY(x, z, 0.55, 'public', 0.12);
      const kScale = y > -2.6 ? (0.95 + (kIdx % 2) * 0.14) : (1.14 + (kIdx % 3) * 0.15);
      this._createWavyKelpCluster(x, y, z, this.publicUnderwaterFloraGroup, 'public', kScale);
      if (Math.hypot(x, z) < 68.0) {
        this.kelpGatherAnchors.push({
          spotId: 'public',
          x,
          y: Math.min(-1.20, y + 1.25),
          z
        });
      }
    }

    for (let sg = 0; sg < 26; sg++) {
      const ang = (sg / 26) * Math.PI * 2 + 0.15;
      const dist = 24.4 + (sg % 5) * 4.8 + hash01(sg * 13) * 1.8;
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      if (isExcluded(sx, sz, 0.8)) continue;
      const rawSy = this.getGroundHeight(sx, sz);
      if (rawSy > -1.22) continue;
      const sy = this._getAnchoredSeabedY(sx, sz, 0.85, 'public', 0.14);
      this._createSeagrassMeadowPatch(sx, sy, sz, 1.04 + (sg % 3) * 0.12, this.publicUnderwaterFloraGroup, 'public');
      this.kelpGatherAnchors.push({
        spotId: 'public',
        x: sx,
        y: Math.min(-1.05, sy + 0.78),
        z: sz
      });
    }

    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996 + 0.45;
      const dist = 25.6 + (i % 6) * 6.2;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (isExcluded(x, z, 0.6)) continue;
      const rawY = this.getGroundHeight(x, z);
      if (rawY > -1.32) continue;
      const y = this._getAnchoredSeabedY(x, z, 0.45, 'public', 0.12);
      this._createSeaweed(x, y, z, this.publicUnderwaterFloraGroup, 'public');
    }

    // 3. 심해 해구 가장자리의 차분한 청회색 수중 광물 암반 노두 16곳
    const mineralColors = ['#48798c', '#4e8482', '#56788e', '#4c8086'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (i % 3) * 0.11;
      const dist = 73.0 + (i % 4) * 3.8;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      if (isExcluded(cx, cz, 0.6)) continue;
      const cy = this.getGroundHeight(cx, cz);
      const col = mineralColors[i % mineralColors.length];
      const cry = new THREE.Mesh(
        this._geos.abyssCrystal,
        this._makeSoftMat(col, { soften: 1.0, emissive: new THREE.Color(col), emissiveIntensity: 0.04, roughness: 0.68 })
      );
      cry.scale.set(0.76, 1.35 + (i % 3) * 0.28, 0.76);
      cry.position.set(cx, cy + 0.36, cz);
      cry.rotation.set(0.14, a, -0.10);
      this.publicUnderwaterCoralGroup.add(cry);
    }

    // 4. 바닷속 황금 보석모둠상자 10곳 (얕은 산호초·중수심·심해 골고루 배치 — 구형 분홍 조개 제거)

    const chestSpots = [
      // 메인 해변 정면·좌우 산호초 앞바다 (잠수 즉시 발견하기 쉬운 여울·산호초 구간)
      [0.92, 27.2],
      [1.18, 31.0],
      [1.36, 26.8],
      [1.48, 36.5],
      [1.57, 29.2],
      [1.78, 27.0],
      [1.96, 33.0],
      [2.22, 28.2],
      // 섬 둘레 중수심·심해 탐험 구간
      [0.28, 27.5],
      [2.05, 39.5],
      [2.72, 28.5],
      [3.25, 52.0],
      [3.95, 33.5],
      [4.35, 65.0],
      [4.95, 29.5],
      [5.25, 44.0],
      [5.95, 76.5]
    ];
    chestSpots.forEach(([ang, dist], idx) => {
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const cy = this.getGroundHeight(cx, cz);
      if (cy > -1.5) return;
      if (this.underwaterBubbleSpring && Math.hypot(cx - this.underwaterBubbleSpring.x, cz - this.underwaterBubbleSpring.z) < 4.5) return;
      const faceBeachYaw = Math.atan2(-cx, -cz) + ((idx % 3) - 1) * 0.25;
      this._createTreasureChest(cx, cz, faceBeachYaw);
    });

    // 5. 바닷속을 은은하게 부유하는 미세 자연 해양 플랑크톤(Marine Snow & Bioluminescence) 280개
    const spCount = 280;
    const spGeo = new THREE.BufferGeometry();
    const spPos = new Float32Array(spCount * 3);
    const spCols = new Float32Array(spCount * 3);
    const spPalette = [
      new THREE.Color('#cbeff2'),
      new THREE.Color('#e8f6f8'),
      new THREE.Color('#b6e6e0'),
      new THREE.Color('#f4efe4')
    ];
    for (let i = 0; i < spCount; i++) {
      const a = i * 2.39996;
      const r = 25.0 + (i % 20) * 2.3 + Math.sin(i * 0.7) * 1.4;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      const gy = this.getGroundHeight(sx, sz);
      const sy = Math.min(-0.85, gy + 0.65 + (i % 7) * 0.68);
      spPos[i * 3] = sx;
      spPos[i * 3 + 1] = sy;
      spPos[i * 3 + 2] = sz;
      const c = spPalette[i % spPalette.length];
      spCols[i * 3] = c.r;
      spCols[i * 3 + 1] = c.g;
      spCols[i * 3 + 2] = c.b;
    }
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    spGeo.setAttribute('color', new THREE.BufferAttribute(spCols, 3));
    const spDotTex = window.Game.createBakedTexture(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.45, 'rgba(225, 246, 250, 0.55)');
      g.addColorStop(1.0, 'rgba(225, 246, 250, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    this.reefStarlightPlankton = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({
        size: 0.26,
        map: spDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.publicSpaceGroup.add(this.reefStarlightPlankton);

    // 6. 문어·꽃게·광어·가오리·붕장어·곰치가 몸을 숨기는 자연 암초 바위틈 굴 · 모래 보금자리 · 해저 단지 56곳 (모래 물길 가장자리에 자연 배치!)
    const hideoutPattern = ['crevice', 'hollow', 'pot', 'crevice', 'hollow'];
    for (let hIdx = 0; hIdx < 56; hIdx++) {
      const ang = hIdx * 2.39996 + 0.19;
      const dist = hIdx < 42
        ? (28.5 + (hIdx % 7) * 5.2)
        : (65.5 + ((hIdx - 42) % 3) * 4.4);
      let hx = Math.cos(ang) * dist;
      let hz = Math.sin(ang) * dist;
      if (isExcluded(hx, hz, 0.9)) continue;
      let hy = this.getGroundHeight(hx, hz);
      if (hy > -2.35) continue;
      const kind = hideoutPattern[hIdx % hideoutPattern.length];
      const baseScale = dist > 62 ? 1.20 : (1.04 + (hIdx % 3) * 0.08);
      const testPos = { x: hx, y: hy + 0.35, z: hz };
      for (let p = 0; p < 3; p++) {
        this.resolveUnderwaterObstacles(testPos, 2.25 * baseScale, 'public');
      }
      hx = testPos.x;
      hz = testPos.z;
      if (isExcluded(hx, hz, 0.9)) continue;
      hy = this.getGroundHeight(hx, hz);
      if (hy > -2.35) continue;
      const faceOutwardYaw = Math.atan2(hx, hz);
      const rotY = faceOutwardYaw + ((hIdx % 5) - 2) * 0.24;
      this._createSeabedHideout(hx, hy, hz, kind, rotY, baseScale);
    }
  }

  // 엽상 스크롤 장미산호(Montipora foliosa / Turbinaria) 3단 나선 소용돌이 화관 & 별꽃 산호충 정원
  _createDreamCrystalLotusGarden(x, y, z, mainHex, subHex, glowHex, scale = 1.0, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.08 : 0.14), z);
    g.scale.setScalar(scale);

    const targetGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const scrollGeo = this._geos.roseScrollFolia || this._geos.wavyPlateCoral || this._geos.tableDisc;
    const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    const innerHex = this._shiftCoralHex(glowHex || subHex || mainHex, 1.08);
    const petalMatA = this._makeSoftMat(mainHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(mainHex),
      emissiveIntensity: 0.21,
      roughness: 0.44,
      side: THREE.DoubleSide
    });
    const petalMatB = this._makeSoftMat(subHex || innerHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(subHex || mainHex),
      emissiveIntensity: 0.22,
      roughness: 0.42,
      side: THREE.DoubleSide
    });
    const rimGlowMat = this._makeSoftMat('#fff1bf', {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color('#fff1bf'),
      emissiveIntensity: 0.24,
      roughness: 0.40,
      side: THREE.DoubleSide
    });

    if (hasRock) {
      const baseMat = this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 });
      const base = new THREE.Mesh(reefGeo, baseMat);
      base.scale.set(1.12, 0.34, 1.04);
      base.position.y = 0.07;
      g.add(base);
    }

    // 3단 나선 장미 스크롤 엽상체 레이어 (바깥 넓은 프릴 판상 → 중간 나선 꽃잎 → 안쪽 말린 장미 코어)
    const tiers = [
      { count: 6, rad: 0.58, py: 0.20, tilt: 0.26, sc: 0.68, useScroll: false },
      { count: 5, rad: 0.36, py: 0.36, tilt: 0.42, sc: 0.64, useScroll: true },
      { count: 4, rad: 0.16, py: 0.52, tilt: 0.58, sc: 0.46, useScroll: true }
    ];
    tiers.forEach((tr, rIdx) => {
      for (let p = 0; p < tr.count; p++) {
        const a = (p / tr.count) * Math.PI * 2 + rIdx * 0.62;
        const mat = rIdx === 2 ? petalMatB : ((p + rIdx) % 2 === 0 ? petalMatA : petalMatB);
        const petal = new THREE.Mesh(tr.useScroll ? scrollGeo : plateGeo, mat);
        petal.scale.set(tr.sc, tr.useScroll ? 1.08 : 0.92, tr.sc * 0.88);
        petal.position.set(Math.cos(a) * tr.rad, tr.py + (p % 2) * 0.025, Math.sin(a) * tr.rad);
        petal.rotation.set(Math.sin(a) * tr.tilt, -a + 0.35, -Math.cos(a) * tr.tilt);
        g.add(petal);
      }
    });

    // 장미 스크롤 중심부에 활짝 피어난 크림 파스텔 별꽃 산호충 화관 3송이
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2 + 0.2;
      const cr = c === 0 ? 0.0 : 0.11;
      const crown = new THREE.Mesh(crownGeo, c === 0 ? rimGlowMat : petalMatB);
      crown.scale.setScalar(c === 0 ? 0.74 : 0.54);
      crown.position.set(Math.cos(ca) * cr, 0.64 + (c === 0 ? 0.05 : 0), Math.sin(ca) * cr);
      crown.rotation.y = ca;
      g.add(crown);
    }

    targetGrp.add(g);
    const obsSpaceLotus = (targetGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceLotus) {
      this.registerUnderwaterObstacle(x, y, z, 0.96 * scale, 0.88 * scale, obsSpaceLotus);
    }
    return g;
  }

  // 군락마다 서로 다른 테마로 다채롭게 피어나는 여백 있는 파스텔 산호초 포인트 군락! (과밀 돌판 제거)
  _createNaturalReefColony(x, y, z, colA, colB, colC, scale = 1.0, rockHex = '#a8d6ea', themeSeed = 0, parentCoralGroup = null, parentFloraGroup = null, spaceId = 'public') {
    const THREE = window.THREE;
    const coralGrp = parentCoralGroup || this.publicUnderwaterCoralGroup;
    const floraGrp = parentFloraGroup || this.publicUnderwaterFloraGroup;
    const baseColonyY = this._getAnchoredSeabedY(x, z, 0.95 * scale, spaceId, 0.12);
    const g = new THREE.Group();
    g.position.set(x, baseColonyY - 0.12, z);
    g.scale.setScalar(scale);

    // 중심부에는 해저 경사면 속으로 깊숙이 뿌리내린 산호모래 석회암 배치
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const liveRockMain = this._makeSoftMat(rockHex, {
      soften: 1.0,
      velvet: false,
      map: this._liveRockTex,
      roughness: 0.86
    });
    const rocks = [
      [0, 0.08, 0, 1.44, 0.58, 1.30, 0.3 + themeSeed * 0.5],
      [-0.74, 0.04, 0.34, 0.96, 0.48, 0.88, 1.4 + themeSeed * 0.3]
    ];
    rocks.forEach(([rx, ry, rz, sx, sy, sz, rot]) => {
      const m = new THREE.Mesh(reefGeo, liveRockMain);
      m.scale.set(sx, sy, sz);
      m.position.set(rx, ry, rz);
      m.rotation.y = rot;
      g.add(m);
    });

    coralGrp.add(g);
    this.registerUnderwaterObstacle(x, baseColonyY, z, 1.32 * scale, 1.12 * scale, spaceId);

    const subY = (sx, sz, rFoot = 0.58) => this._getAnchoredSeabedY(sx, sz, rFoot * scale, spaceId, 0.12);
    const rk = rockHex || '#a8d6ea';

    // 모든 서브 산호를 각자의 실제 (subX, subZ) 해저 경사면 최저 높이에 맞추고 받침암(rk)을 함께 생성해 공중 부유를 100% 방지!
    const variant = Math.abs(themeSeed) % 4;
    if (variant === 0) {
      const x1 = x - 0.28 * scale, z1 = z + 0.16 * scale;
      const x2 = x + 0.72 * scale, z2 = z - 0.28 * scale;
      const x3 = x - 0.56 * scale, z3 = z - 0.54 * scale;
      this._createTableCoral(x1, subY(x1, z1, 0.65), z1, colA, 1.12 * scale, coralGrp, rk);
      this._createSeaFan(x2, subY(x2, z2, 0.55), z2, colB, 1.18 * scale, x * 0.4, floraGrp, spaceId, rk);
      this._createTubeCoral(x3, subY(x3, z3, 0.55), z3, colC, 0.96 * scale, coralGrp, rk);
    } else if (variant === 1) {
      const x1 = x + 0.12 * scale, z1 = z + 0.08 * scale;
      const x2 = x - 0.72 * scale, z2 = z + 0.32 * scale;
      const x3 = x + 0.62 * scale, z3 = z + 0.64 * scale;
      this._createStaghornThicket(x1, subY(x1, z1, 0.62), z1, colA, colC, 1.18 * scale, coralGrp, rk);
      this._createJejuSoftCoralBouquet(x2, subY(x2, z2, 0.58), z2, colB, colC, 1.12 * scale, floraGrp, spaceId, rk);
      this._createSoftAnemoneCluster(x3, subY(x3, z3, 0.56), z3, colC, colA, 0.94 * scale, floraGrp, spaceId, rk);
    } else if (variant === 2) {
      const x1 = x - 0.10 * scale, z1 = z + 0.10 * scale;
      const x2 = x + 0.74 * scale, z2 = z - 0.22 * scale;
      const x3 = x - 0.78 * scale, z3 = z - 0.36 * scale;
      this._createDreamCrystalLotusGarden(x1, subY(x1, z1, 0.65), z1, colA, colB, colC, 1.14 * scale, coralGrp, rk);
      this._createBubbleCoralCluster(x2, subY(x2, z2, 0.58), z2, colB, colC, 1.02 * scale, coralGrp, rk);
      this._createSeaFan(x3, subY(x3, z3, 0.55), z3, colC, 1.14 * scale, z * 0.5, floraGrp, spaceId, rk);
    } else {
      const x1 = x - 0.16 * scale, z1 = z - 0.08 * scale;
      const x2 = x + 0.68 * scale, z2 = z + 0.26 * scale;
      const x3 = x - 0.58 * scale, z3 = z + 0.68 * scale;
      this._createBrainCoralAndRock(x1, subY(x1, z1, 0.65), z1, colA, 1.04 * scale, coralGrp, rk);
      this._createJejuSoftCoralBouquet(x2, subY(x2, z2, 0.58), z2, colB, colA, 1.14 * scale, floraGrp, spaceId, rk);
      this._createCoralFlowerbedPatch(x3, subY(x3, z3, 0.58), z3, colC, colB, 0.98 * scale, coralGrp, rk);
    }
    const swX = x + 0.88 * scale, swZ = z - 0.68 * scale;
    this._createSeaweed(swX, subY(swX, swZ, 0.45), swZ, floraGrp, spaceId);
    return g;
  }

  // 3단 비대칭 분지와 크림 파스텔 생장점이 살아있는 아크로포라 사슴뿔산호(Acropora cervicornis)
  _createStaghornThicket(x, y, z, mainHex, tipHex, scale = 1.0, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.12), z);
    g.scale.setScalar(scale);

    const targetGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const brGeo = this._geos.staghornBranch || this._geos.coralBranch;
    if (hasRock) {
      const baseRock = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 }));
      baseRock.scale.set(0.86, 0.30, 0.80);
      baseRock.position.y = 0.06;
      baseRock.rotation.y = (x + z) * 0.3;
      g.add(baseRock);
    }

    const midTintHex = tipHex || this._shiftCoralHex(mainHex, 1.08);
    const tipGemHex = '#ecfdf5';
    const branchMat = this._makeSoftMat(mainHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(mainHex),
      emissiveIntensity: 0.20,
      roughness: 0.44
    });
    const subBranchMat = this._makeSoftMat(midTintHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(midTintHex),
      emissiveIntensity: 0.22,
      roughness: 0.42
    });
    const axialTipMat = this._makeSoftMat(tipGemHex, {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color(tipGemHex),
      emissiveIntensity: 0.34,
      roughness: 0.36
    });
    const tipBulbGeo = this._geos.coralTipBulb;
    const hasCustomStag = Boolean(this._geos.staghornBranch);
    const tipLocalX = hasCustomStag ? 0.145 : 0.0;
    const tipLocalY = hasCustomStag ? 0.605 : 0.32;
    const tipLocalZ = hasCustomStag ? -0.016 : 0.0;

    const mainCount = 9;
    for (let i = 0; i < mainCount; i++) {
      const a = i * 2.39996 + 0.15;
      const ringR = i === 0 ? 0.0 : (0.09 + (i % 3) * 0.065);
      const tilt = i === 0 ? 0.07 : (0.24 + (i % 4) * 0.14);
      const lenSc = 0.94 + (i % 4) * 0.22;

      const limb = new THREE.Group();
      limb.position.set(Math.cos(a) * ringR, 0.10, Math.sin(a) * ringR);
      limb.rotation.y = a;
      limb.rotation.z = -tilt;

      // 1차 주가지 + 밝은 아이스 민트 생장점 팁 캡
      const mainBr = new THREE.Mesh(brGeo, branchMat);
      mainBr.scale.set(0.96, lenSc, 0.96);
      limb.add(mainBr);

      const mainTipCap = new THREE.Mesh(tipBulbGeo, axialTipMat);
      mainTipCap.scale.set(0.24, 0.30, 0.24);
      mainTipCap.position.set(tipLocalX * 0.96, tipLocalY * lenSc, tipLocalZ * 0.96);
      limb.add(mainTipCap);

      // 2차 상단 Y자 분지 + 생장점 팁 캡
      const forkWrap = new THREE.Group();
      forkWrap.position.set(0.06, 0.31 * lenSc, 0.01);
      forkWrap.rotation.z = -0.50;
      forkWrap.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.34;
      const upperFork = new THREE.Mesh(brGeo, subBranchMat);
      upperFork.scale.set(0.68, lenSc * 0.64, 0.68);
      forkWrap.add(upperFork);

      const forkTipCap = new THREE.Mesh(tipBulbGeo, axialTipMat);
      forkTipCap.scale.set(0.19, 0.24, 0.19);
      forkTipCap.position.set(tipLocalX * 0.68, tipLocalY * lenSc * 0.64, tipLocalZ * 0.68);
      forkWrap.add(forkTipCap);
      limb.add(forkWrap);

      // 3차 반대편 비대칭 곁가지 + 생장점 팁 캡
      if (i % 3 !== 2) {
        const twigWrap = new THREE.Group();
        twigWrap.position.set(0.03, 0.19 * lenSc, -0.01);
        twigWrap.rotation.z = 0.44;
        twigWrap.rotation.x = (i % 2 === 0 ? -1 : 1) * 0.38;
        const sideTwig = new THREE.Mesh(brGeo, subBranchMat);
        sideTwig.scale.set(0.54, lenSc * 0.46, 0.54);
        twigWrap.add(sideTwig);

        const twigTipCap = new THREE.Mesh(tipBulbGeo, axialTipMat);
        twigTipCap.scale.set(0.16, 0.20, 0.16);
        twigTipCap.position.set(tipLocalX * 0.54, tipLocalY * lenSc * 0.46, tipLocalZ * 0.54);
        twigWrap.add(twigTipCap);
        limb.add(twigWrap);
      }

      g.add(limb);
    }

    targetGrp.add(g);
    const obsSpaceStag = (targetGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceStag) {
      this.registerUnderwaterObstacle(x, y, z, 0.64 * scale, 0.84 * scale, obsSpaceStag);
    }
    return g;
  }

  // 화사하고 생기 있는 연산호 플로렛과 폴립 화관이 피어난 제주 수지맨드라미 연산호(Dendronephthya)!
  _createJejuSoftCoralBouquet(x, y, z, stalkHex, polypHex, scale = 1.0, parentGroup = null, spaceId = 'public', rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.10), z);
    g.scale.setScalar(scale);

    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const lobeGeo = this._geos.alcyonaceanLobe || this._geos.coralStem;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    let baseRock = null;
    if (hasRock) {
      baseRock = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 }));
      baseRock.scale.set(0.88, 0.34, 0.80);
      baseRock.position.y = 0.06;
      g.add(baseRock);
    }

    const lightStemHex = '#ffe8ef';
    const subPolypHex = polypHex || this._shiftCoralHex(stalkHex, 1.08);
    const tipCrownHex = '#fff6d6';

    const stemMat = this._makeSoftMat(lightStemHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(lightStemHex),
      emissiveIntensity: 0.19,
      roughness: 0.46
    });
    const polypMatA = this._makeSoftMat(stalkHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(stalkHex),
      emissiveIntensity: 0.21,
      roughness: 0.43
    });
    const polypMatB = this._makeSoftMat(subPolypHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(subPolypHex),
      emissiveIntensity: 0.23,
      roughness: 0.41
    });
    const blossomTipMat = this._makeSoftMat(tipCrownHex, {
      soften: 1.0,
      velvet: false,
      emissive: new THREE.Color(tipCrownHex),
      emissiveIntensity: 0.24,
      roughness: 0.38
    });

    const swayCluster = new THREE.Group();
    swayCluster.position.y = 0.10;

    const trunks = [
      [0.00, 0.02, 0.00, 1.16, 0.04, 0.02],
      [-0.26, -0.02, 0.16, 0.88, 0.25, -0.13],
      [0.25, -0.02, -0.15, 0.84, -0.23, 0.15]
    ];
    trunks.forEach(([tx, ty, tz, tSc, rz, rx], tIdx) => {
      const stalkGrp = new THREE.Group();
      stalkGrp.position.set(tx, ty, tz);
      stalkGrp.rotation.set(rx, tIdx * 1.25, rz);

      const trunk = new THREE.Mesh(lobeGeo, stemMat);
      trunk.scale.set(1.38 * tSc, 0.86 * tSc, 1.30 * tSc);
      stalkGrp.add(trunk);

      const fingers = [
        [0.00, 0.27, 0.00, 1.10, 0.05, 0.0],
        [-0.15, 0.22, 0.10, 0.88, 0.36, 0.7],
        [0.16, 0.23, -0.09, 0.90, -0.34, 2.2],
        [-0.10, 0.19, -0.14, 0.82, 0.30, 3.8],
        [0.12, 0.18, 0.14, 0.82, -0.32, 5.1]
      ];
      fingers.forEach(([fx, fy, fz, fSc, tilt, yaw], fIdx) => {
        const lb = new THREE.Mesh(lobeGeo, (tIdx + fIdx) % 2 === 0 ? polypMatA : polypMatB);
        lb.scale.set(fSc * tSc * 0.96, fSc * tSc * 1.02, fSc * tSc * 0.92);
        lb.position.set(fx * tSc, fy * tSc, fz * tSc);
        lb.rotation.set(Math.sin(yaw) * Math.abs(tilt) * 0.5, yaw, tilt);
        stalkGrp.add(lb);

        if (fIdx < 3) {
          const floretCrown = new THREE.Mesh(crownGeo, fIdx === 0 ? blossomTipMat : polypMatB);
          floretCrown.scale.setScalar(0.48 * fSc * tSc);
          floretCrown.position.set((fx + Math.sin(tilt) * 0.08) * tSc, (fy + 0.48 * fSc) * tSc, fz * tSc);
          floretCrown.rotation.set(0.15, yaw, tilt * 0.6);
          stalkGrp.add(floretCrown);
        }
      });

      swayCluster.add(stalkGrp);
    });

    const targetFloraGrp = parentGroup || this.publicUnderwaterFloraGroup;
    if (baseRock && targetFloraGrp === this.publicUnderwaterFloraGroup && spaceId === 'public' && this.publicUnderwaterCoralGroup) {
      g.remove(baseRock);
      const staticWrap = new THREE.Group();
      staticWrap.position.set(x, y - 0.06, z);
      staticWrap.scale.setScalar(scale);
      staticWrap.add(baseRock);
      this.publicUnderwaterCoralGroup.add(staticWrap);
    }
    if (window.Game.BatchUtils) {
      window.Game.BatchUtils.compactStaticGroup(swayCluster, { minBatchSize: 2, freezeStatic: false });
    }
    g.add(swayCluster);
    g.updateMatrix();
    g.matrixAutoUpdate = false;
    targetFloraGrp.add(g);
    this.seaweeds.push({
      spaceId,
      root: g,
      group: swayCluster,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 0.78 + Math.random() * 0.35
    });
    return g;
  }

  // 모래 해저 위에 싱그러운 연초록·에메랄드 물결 포인트를 더하는 잘피 풀밭 패치!
  _createSeagrassMeadowPatch(x, y, z, scale = 1.0, parentGroup = null, spaceId = 'public') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    g.position.set(x, y - 0.04, z);
    g.scale.setScalar(scale);

    const grassColors = ['#3ad98e', '#58e5a2', '#3ec99a', '#76edb4'];
    const bladeGeo = this._geos.seagrassBlade || this._geos.seaweedBlade;
    const maxH = Math.max(0.50, (Math.abs(y) - 0.82) / scale);
    const bladeCount = 14;

    for (let i = 0; i < bladeCount; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.4) / bladeCount) * 1.05;
      const hSc = Math.min(maxH, 0.72 + (i % 4) * 0.22);
      const cHex = grassColors[i % grassColors.length];
      const mat = this._makeSoftMat(cHex, {
        velvet: false,
        emissive: new THREE.Color(cHex),
        emissiveIntensity: 0.12,
        roughness: 0.44,
        side: THREE.DoubleSide
      });
      const bl = new THREE.Mesh(bladeGeo, mat);
      bl.scale.set(1.12, hSc, 1.05);
      bl.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      bl.rotation.y = a + 0.4;
      g.add(bl);
    }

    if (window.Game.BatchUtils) {
      window.Game.BatchUtils.compactStaticGroup(g, { minBatchSize: 2, freezeStatic: false });
    }
    (parentGroup || this.publicUnderwaterFloraGroup).add(g);
    this.seaweeds.push({
      spaceId,
      root: g,
      group: g,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 1.05 + Math.random() * 0.35
    });
    return g;
  }

  _ensureHideoutResources() {
    if (this._hideoutGeos) return;
    const THREE = window.THREE;

    // 돌 틈새 안쪽에 자연스럽게 숨어 있는 전통 해저 도자기 단지(옹기/암포라) 지오메트리
    const potPts = [
      new THREE.Vector2(0.01, -0.96),
      new THREE.Vector2(0.56, -0.94),
      new THREE.Vector2(0.96, -0.62),
      new THREE.Vector2(1.14, -0.10),
      new THREE.Vector2(1.08, 0.44),
      new THREE.Vector2(0.84, 0.88),
      new THREE.Vector2(0.82, 1.12),
      new THREE.Vector2(0.95, 1.24),
      new THREE.Vector2(0.92, 1.32),
      new THREE.Vector2(0.76, 1.28),
      new THREE.Vector2(0.70, 0.96),
      new THREE.Vector2(0.86, 0.35),
      new THREE.Vector2(0.68, -0.35),
      new THREE.Vector2(0.01, -0.48)
    ];
    const amphoraPotGeo = new THREE.LatheGeometry(potPts, 22);
    amphoraPotGeo.computeVertexNormals();

    // 해저 지형(terrainMesh) 모래알과 동일한 미세 석영·산호모래 알베도 텍스처 (1x1 로컬 패드용)
    this._hideoutSandGrainTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const d = img.data;
      const TAU = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const uy = py / h;
        for (let px = 0; px < w; px++) {
          const ux = px / w;
          const ripple = Math.sin(TAU * (ux * 2 + uy * 3) + 0.4) * 4.0;
          const h1 = Math.sin(px * 127.1 + py * 311.7) * 43758.5453;
          const g1 = (h1 - Math.floor(h1)) - 0.5;
          const o = (py * w + px) * 4;
          d[o] = Math.max(216, Math.min(255, Math.round(244 + ripple + g1 * 12)));
          d[o + 1] = Math.max(208, Math.min(255, Math.round(238 + ripple + g1 * 11)));
          d[o + 2] = Math.max(198, Math.min(255, Math.round(228 + ripple + g1 * 10)));
          d[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { isSRGB: true });
    this._seabedSandMatCache = new Map();

    this._hideoutGeos = {
      amphoraPot: amphoraPotGeo,
      potLip: new THREE.TorusGeometry(0.86, 0.088, 10, 22),
      potCord: new THREE.TorusGeometry(0.85, 0.048, 8, 20),
      potHandle: new THREE.TorusGeometry(0.20, 0.048, 8, 12, Math.PI),
      potHole: new THREE.CircleGeometry(0.72, 20),
      caveShadow: new THREE.SphereGeometry(0.96, 12, 10)
    };
    this._hideoutMats = {
      stoneMain: this._makeSoftMat('#5f8293', { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.88 }),
      stoneRoof: this._makeSoftMat('#6a8b9a', { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.86 }),
      stoneDeep: this._makeSoftMat('#4d6f82', { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.90 }),
      clayBody: this._makeSoftMat('#7c7068', {
        soften: 1.0,
        velvet: false,
        map: this._terracottaPotTex,
        roughness: 0.84
      }),
      clayRim: this._makeSoftMat('#897d74', {
        soften: 1.0,
        velvet: false,
        map: this._terracottaPotTex,
        roughness: 0.82,
        side: THREE.DoubleSide
      }),
      ropeCord: this._makeSoftMat('#6d655b', { soften: 1.0, roughness: 0.88 }),
      barnacle: this._makeSoftMat('#7c8b8f', { soften: 1.0, velvet: false, map: this._coralPolypTex, roughness: 0.78 }),
      coralPink: this._makeSoftMat('#ffa8c5', {
        soften: 1.0,
        velvet: false,
        map: this._coralPolypTex,
        emissive: new THREE.Color('#ffa8c5'),
        emissiveIntensity: 0.20,
        roughness: 0.46
      }),
      coralMint: this._makeSoftMat('#88ebd8', {
        soften: 1.0,
        velvet: false,
        map: this._coralPlateTex,
        emissive: new THREE.Color('#88ebd8'),
        emissiveIntensity: 0.20,
        roughness: 0.45
      }),
      shellCream: this._makeSoftMat('#d8ebf2', { soften: 1.0, velvet: false, map: this._coralPlateTex, roughness: 0.68 }),
      kelpGreen: this._makeSoftMat('#3fd696', { velvet: false, map: this._kelpFrondTex, emissive: new THREE.Color('#3fd696'), emissiveIntensity: 0.10, roughness: 0.50, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
      kelpOlive: this._makeSoftMat('#62e0a8', { velvet: false, map: this._kelpFrondTex, emissive: new THREE.Color('#62e0a8'), emissiveIntensity: 0.10, roughness: 0.52, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
      darkHole: new THREE.MeshBasicMaterial({ color: 0x051322, side: THREE.DoubleSide })
    };
  }

  // 은신처 바닥 모래 색상을 실제 해저 지형(_buildTerrain)과 수심까지 100% 동일하게 일치시키는 재질 헬퍼!
  _getSeabedSandMatAtY(y, rDist = 40.0) {
    this._ensureHideoutResources();
    const THREE = window.THREE;
    const bucketKey = `${Math.round(y * 2)}|${Math.round(rDist * 0.25)}`;
    if (this._seabedSandMatCache.has(bucketKey)) {
      return this._seabedSandMatCache.get(bucketKey);
    }

    const colShoalSand = new THREE.Color('#8ee0de');
    const colShallowBed = new THREE.Color('#58cbd8');
    const colMidBed = new THREE.Color('#3cb0c8');
    const colAbyssBed = new THREE.Color('#2c92b0');
    const tmp = new THREE.Color();

    if (y > -3.2) {
      const t = Math.max(0, Math.min(1, (-0.78 - y) / 2.42));
      const s = t * t * (3 - 2 * t);
      tmp.copy(colShoalSand).lerp(colShallowBed, s);
    } else if (y > -12.5) {
      const t = Math.max(0, Math.min(1, (-3.2 - y) / 9.3));
      tmp.copy(colShallowBed).lerp(colMidBed, t);
    } else {
      const t = Math.max(0, Math.min(1, (-12.5 - y) / 16.5));
      tmp.copy(colMidBed).lerp(colAbyssBed, t);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: tmp,
      map: this._hideoutSandGrainTex,
      roughness: 0.88,
      metalness: 0.0
    });
    this._seabedSandMatCache.set(bucketKey, mat);
    return mat;
  }

  _createSeabedHideout(x, y, z, kind = 'pot', rotY = 0, sizeScale = 1.0) {
    const THREE = window.THREE;
    this._ensureHideoutResources();
    const geos = this._hideoutGeos;
    const mats = this._hideoutMats;
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const frondGeo = this._geos.wakameFrond || this._geos.seaweedBlade;
    const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;

    const sampleR = 1.35 * sizeScale;
    const localMaxY = Math.max(
      y,
      this.getGroundHeight(x + sampleR, z),
      this.getGroundHeight(x - sampleR, z),
      this.getGroundHeight(x, z + sampleR),
      this.getGroundHeight(x, z - sampleR)
    );
    const seatY = Math.min(-1.85, Math.max(y, localMaxY - 0.04));
    const rDist = Math.hypot(x, z);
    const seabedSandMat = this._getSeabedSandMatAtY(seatY, rDist);
    const isDeepZone = rDist > 58.0;
    const rockMatMain = isDeepZone ? mats.stoneDeep : mats.stoneMain;
    const rockMatRoof = isDeepZone ? mats.stoneMain : mats.stoneRoof;

    const g = new THREE.Group();
    g.position.set(x, seatY, z);
    g.rotation.y = rotY;
    g.scale.setScalar(sizeScale);

    let outerSpan = 3.8;

    if (kind === 'pot') {
      // 겹겹이 포개진 자연 해저 바위들과 판석 지붕 '돌 사이 틈새' 안쪽에 세월 낀 아담한 옛 단지가 반쯤 묻혀 숨어 있는 문어 은신처!
      outerSpan = 3.8;
      const sandPad = new THREE.Mesh(reefGeo, seabedSandMat);
      sandPad.scale.set(3.25, 0.56, 2.95);
      sandPad.position.set(0, -0.22, 0.02);
      g.add(sandPad);

      // 좌·우·뒤를 감싸며 자연 바위굴 틈새를 이루는 수중 석회암 바위들
      const leftRock = new THREE.Mesh(reefGeo, rockMatMain);
      leftRock.scale.set(1.52, 0.96, 1.44);
      leftRock.position.set(-0.96, 0.30, -0.06);
      leftRock.rotation.y = 0.62;
      g.add(leftRock);

      const rightRock = new THREE.Mesh(reefGeo, rockMatRoof);
      rightRock.scale.set(1.42, 0.88, 1.38);
      rightRock.position.set(0.94, 0.27, -0.10);
      rightRock.rotation.y = -0.78;
      g.add(rightRock);

      const backRock = new THREE.Mesh(reefGeo, rockMatMain);
      backRock.scale.set(1.92, 1.02, 1.26);
      backRock.position.set(-0.04, 0.34, -0.94);
      backRock.rotation.y = 1.75;
      g.add(backRock);

      // 단지 위쪽을 자연스럽게 가려 주어 '돌 사이에 숨어 있는 항아리 집' 실루엣을 완성하는 비스듬한 판석 지붕(Overhang Ledge)
      const roofSlab = new THREE.Mesh(reefGeo, rockMatRoof);
      roofSlab.scale.set(2.08, 0.48, 1.56);
      roofSlab.position.set(-0.06, 0.86, -0.26);
      roofSlab.rotation.set(0.10, 0.32, -0.08);
      g.add(roofSlab);

      const sidePebble = new THREE.Mesh(reefGeo, rockMatMain);
      sidePebble.scale.set(0.76, 0.38, 0.68);
      sidePebble.position.set(-1.18, 0.10, 0.62);
      sidePebble.rotation.y = 1.1;
      g.add(sidePebble);

      const caveShadow = new THREE.Mesh(geos.caveShadow, mats.darkHole);
      caveShadow.scale.set(0.88, 0.58, 0.68);
      caveShadow.position.set(0.02, 0.30, -0.32);
      g.add(caveShadow);

      // 바위 틈새 안쪽 모래에 반쯤 파묻혀 입구(+Z)만 돌 사이로 빼꼼 내민 아담한 옛 단지(크기 0.52배로 절제!)
      const potWrap = new THREE.Group();
      potWrap.scale.setScalar(0.52);
      potWrap.position.set(0.04, 0.28, -0.14);
      potWrap.rotation.set(1.16, 0.08, -0.12);

      const potBody = new THREE.Mesh(geos.amphoraPot, mats.clayBody);
      potWrap.add(potBody);

      const cord = new THREE.Mesh(geos.potCord, mats.ropeCord);
      cord.rotation.x = Math.PI / 2;
      cord.position.y = 0.90;
      potWrap.add(cord);

      const lip = new THREE.Mesh(geos.potLip, mats.clayRim);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 1.28;
      potWrap.add(lip);

      for (const side of [-1, 1]) {
        const handle = new THREE.Mesh(geos.potHandle, mats.clayRim);
        handle.position.set(side * 0.96, 0.72, 0);
        handle.rotation.z = -side * Math.PI * 0.5;
        potWrap.add(handle);
      }

      const hole = new THREE.Mesh(geos.potHole, mats.darkHole);
      hole.rotation.x = -Math.PI / 2;
      hole.scale.setScalar(1.04);
      hole.position.y = 0.24;
      potWrap.add(hole);
      g.add(potWrap);

      // 바위 지붕과 돌 틈 옆으로 자연스럽게 피어난 차분한 접시산호와 감태 줄기
      const roofCoral = new THREE.Mesh(plateGeo, mats.coralMint);
      roofCoral.scale.set(0.78, 0.86, 0.74);
      roofCoral.position.set(0.58, 1.00, -0.18);
      roofCoral.rotation.z = -0.10;
      g.add(roofCoral);

      for (let k = 0; k < 2; k++) {
        const kelp = new THREE.Mesh(frondGeo, k === 0 ? mats.kelpGreen : mats.kelpOlive);
        kelp.scale.set(0.96, 0.98 + k * 0.16, 0.92);
        kelp.position.set(k === 0 ? -1.16 : 1.08, 0.74, -0.36 - k * 0.18);
        kelp.rotation.set(0.12, k * 1.1, k === 0 ? 0.22 : -0.20);
        g.add(kelp);
      }

      const middenOffsets = [[-0.44, 0.82], [0.52, 0.86]];
      middenOffsets.forEach(([mx, mz], mIdx) => {
        const sh = new THREE.Mesh(plateGeo, mIdx === 0 ? mats.shellCream : mats.barnacle);
        sh.scale.set(0.22, 0.36, 0.20);
        sh.position.set(mx, 0.08, mz);
        sh.rotation.set(0.16, mIdx * 1.4, -0.12);
        g.add(sh);
      });

    } else if (kind === 'crevice') {
      // 실제 바닷속 문어·곰치·붕장어·닭새우가 선호하는 자연 수중 석회암 바위틈 동굴
      outerSpan = 3.95;
      const sandApron = new THREE.Mesh(reefGeo, seabedSandMat);
      sandApron.scale.set(3.35, 0.56, 3.05);
      sandApron.position.set(0, -0.22, 0);
      g.add(sandApron);

      const leftBoulder = new THREE.Mesh(reefGeo, rockMatMain);
      leftBoulder.scale.set(1.72, 1.10, 1.62);
      leftBoulder.position.set(-1.10, 0.34, -0.12);
      leftBoulder.rotation.y = 0.55;
      g.add(leftBoulder);

      const rightBoulder = new THREE.Mesh(reefGeo, rockMatRoof);
      rightBoulder.scale.set(1.62, 1.02, 1.56);
      rightBoulder.position.set(1.08, 0.32, -0.16);
      rightBoulder.rotation.y = -0.85;
      g.add(rightBoulder);

      const backWall = new THREE.Mesh(reefGeo, rockMatMain);
      backWall.scale.set(2.12, 1.16, 1.34);
      backWall.position.set(0, 0.40, -1.04);
      backWall.rotation.y = 1.9;
      g.add(backWall);

      const overhangLedge = new THREE.Mesh(reefGeo, rockMatRoof);
      overhangLedge.scale.set(2.38, 0.56, 1.76);
      overhangLedge.position.set(-0.06, 0.98, -0.24);
      overhangLedge.rotation.set(0.08, 0.42, -0.06);
      g.add(overhangLedge);

      const caveShadow = new THREE.Mesh(geos.caveShadow, mats.darkHole);
      caveShadow.scale.set(1.12, 0.72, 0.78);
      caveShadow.position.set(0, 0.38, -0.34);
      g.add(caveShadow);

      const shelfCoralA = new THREE.Mesh(plateGeo, mats.coralPink);
      shelfCoralA.scale.set(0.96, 0.90, 0.92);
      shelfCoralA.position.set(0.64, 1.16, -0.10);
      shelfCoralA.rotation.z = -0.10;
      g.add(shelfCoralA);

      const shelfCoralB = new THREE.Mesh(plateGeo, mats.coralMint);
      shelfCoralB.scale.set(0.80, 0.88, 0.78);
      shelfCoralB.position.set(-0.78, 1.04, 0.06);
      shelfCoralB.rotation.z = 0.12;
      g.add(shelfCoralB);

      for (let k = 0; k < 2; k++) {
        const frond = new THREE.Mesh(frondGeo, k === 0 ? mats.kelpGreen : mats.kelpOlive);
        frond.scale.set(1.10, 1.10 + k * 0.18, 0.95);
        frond.position.set(k === 0 ? -1.28 : 1.24, 0.80, -0.34);
        frond.rotation.set(0.14, k * 1.2, k === 1 ? -0.20 : 0.20);
        g.add(frond);
      }

    } else {
      // 꽃게·대게·왕게·소라게·가오리·광어가 납작하고 넓적한 해저 갯바위 판석들 '돌 사이 그늘 틈새'에 몸을 숨기고 쉬는 자연 바위 은신처! (인위적인 도넛 모래둑 완전 제거!)
      outerSpan = 4.10;
      const sandBed = new THREE.Mesh(reefGeo, seabedSandMat);
      sandBed.scale.set(3.55, 0.54, 3.30);
      sandBed.position.y = -0.22;
      g.add(sandBed);

      // 양옆과 뒤쪽에서 낮게 맞물리며 돌 사이 그늘 방을 만드는 자연 해저 바위 & 넓적한 판석 지붕(Rock Ledges)
      const leftSlab = new THREE.Mesh(reefGeo, rockMatMain);
      leftSlab.scale.set(1.56, 0.68, 1.48);
      leftSlab.position.set(-1.18, 0.20, -0.08);
      leftSlab.rotation.set(0.05, 0.48, -0.08);
      g.add(leftSlab);

      const rightSlab = new THREE.Mesh(reefGeo, rockMatRoof);
      rightSlab.scale.set(1.48, 0.64, 1.42);
      rightSlab.position.set(1.16, 0.19, -0.12);
      rightSlab.rotation.set(-0.04, -0.66, 0.08);
      g.add(rightSlab);

      const backShelf = new THREE.Mesh(reefGeo, rockMatMain);
      backShelf.scale.set(2.16, 0.78, 1.32);
      backShelf.position.set(-0.04, 0.25, -1.02);
      backShelf.rotation.y = 0.28;
      g.add(backShelf);

      // 게들이 그 아래 그늘에 쏙 들어가 쉬도록 비스듬히 얹힌 넓적한 상단 갯바위 판석 지붕
      const canopyLedge = new THREE.Mesh(reefGeo, rockMatRoof);
      canopyLedge.scale.set(2.36, 0.38, 1.68);
      canopyLedge.position.set(0.02, 0.66, -0.34);
      canopyLedge.rotation.set(0.09, -0.18, 0.05);
      g.add(canopyLedge);

      const underShadow = new THREE.Mesh(geos.caveShadow, mats.darkHole);
      underShadow.scale.set(1.16, 0.42, 0.78);
      underShadow.position.set(0, 0.22, -0.38);
      g.add(underShadow);

      // 앞쪽 가장자리에 자연스럽게 흩어진 작은 바위 조각들과 해조류
      const frontRocks = [
        [-1.36, 0.72, 0.64],
        [1.32, 0.68, 0.58]
      ];
      frontRocks.forEach(([rx, rz, rsc], idx) => {
        const subRock = new THREE.Mesh(reefGeo, idx === 0 ? rockMatRoof : rockMatMain);
        subRock.scale.set(rsc * 1.18, rsc * 0.46, rsc * 0.96);
        subRock.position.set(rx, 0.10, rz);
        subRock.rotation.y = idx * 1.4 + 0.5;
        g.add(subRock);
      });

      const ledgeCoral = new THREE.Mesh(plateGeo, mats.coralMint);
      ledgeCoral.scale.set(0.76, 0.84, 0.74);
      ledgeCoral.position.set(-0.58, 0.80, -0.36);
      g.add(ledgeCoral);

      for (let sk = 0; sk < 2; sk++) {
        const shelterKelp = new THREE.Mesh(frondGeo, sk === 0 ? mats.kelpGreen : mats.kelpOlive);
        shelterKelp.scale.set(1.04, 1.05 + sk * 0.18, 0.92);
        shelterKelp.position.set(sk === 0 ? -1.32 : 1.24, 0.68, -0.68);
        shelterKelp.rotation.set(0.14, sk * 0.9, 0.20 - sk * 0.36);
        g.add(shelterKelp);
      }
    }

    this.publicUnderwaterCoralGroup.add(g);
    const hideoutRecord = {
      kind,
      group: g,
      scale: sizeScale,
      outerSpan: outerSpan * sizeScale,
      x,
      y: seatY,
      z,
      rotY,
      _assignedCount: 0,
      _activeBurrower: null
    };
    this.seabedHideouts.push(hideoutRecord);
    this.registerUnderwaterObstacle(
      x,
      seatY,
      z,
      (kind === 'hollow' ? 1.42 : 1.52) * sizeScale,
      (kind === 'hollow' ? 0.78 : 1.22) * sizeScale,
      'public',
      hideoutRecord
    );
  }

  // 모래 은신 생물이 은신처에서 오갈 때 피어오르는 해저 수심 톤 모래 연기 고리
  spawnSandPuff(x, y, z, scale = 1.45) {
    const THREE = window.THREE;
    if (!this.publicSpaceGroup || this.sandPuffRings.length >= 20) return;
    if (!this._sandPuffGeo) {
      this._sandPuffGeo = new THREE.RingGeometry(0.42, 1.12, 20);
      this._sandPuffGeo.rotateX(-Math.PI / 2);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: y < -12 ? 0x2b7fb5 : 0x4dbbe0,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(this._sandPuffGeo, mat);
    ring.scale.setScalar(scale);
    ring.position.set(x, y + 0.11, z);
    this.publicSpaceGroup.add(ring);
    this.sandPuffRings.push({ mesh: ring, mat, age: 0, maxLife: 1.35 });
  }

  _createCoralArch(x, z, rotY, scale, accentHex, parentGroup = null, customY = null) {
    // 수중 산호석 주춧돌과 묵직한 암초 산호 줄기 위로 접시산호·해송 가지가 얽혀 피어난 수중 산호 아치문!
    const THREE = window.THREE;
    const y = customY !== null ? customY : this.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y - 0.12, z);
    g.rotation.y = rotY;
    g.scale.setScalar(scale);

    const targetArchGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetArchGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;
    const scrollGeo = this._geos.roseScrollFolia || plateGeo;
    const lobeGeo = this._geos.alcyonaceanLobe || this._geos.coralStem;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    const brGeo = this._geos.staghornBranch || this._geos.coralBranch;

    const darkArchHex = this._shiftCoralHex(accentHex, 0.90);
    const subToneHex = this._shiftCoralHex(accentHex, 1.04);
    const gemCrownHex = '#fff5cf';

    const rockMat = this._makeSoftMat(isPublicCoral ? '#a8d5ea' : '#bce4f5', { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 });
    const archBoneMat = this._makeSoftMat(darkArchHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(darkArchHex),
      emissiveIntensity: 0.19,
      roughness: 0.46
    });
    const coralMat = this._makeSoftMat(accentHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.22,
      roughness: 0.43
    });
    const subMat = this._makeSoftMat(subToneHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(subToneHex),
      emissiveIntensity: 0.21,
      roughness: 0.44
    });
    const pearlGemMat = this._makeSoftMat(gemCrownHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(gemCrownHex),
      emissiveIntensity: 0.24,
      roughness: 0.38
    });

    const spanX = 1.92;
    const archH = 2.68;

    // 좌·우 아치 주춧돌 암초 & 뿌리 접시산호
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(reefGeo, rockMat);
      foot.scale.set(1.26, 0.76, 1.16);
      foot.position.set(side * spanX, 0.22, 0);
      foot.rotation.y = side * 0.6;
      g.add(foot);

      const footPlate = new THREE.Mesh(plateGeo, side < 0 ? coralMat : subMat);
      footPlate.scale.set(0.88, 0.95, 0.82);
      footPlate.position.set(side * (spanX + 0.18), 0.56, 0.16);
      footPlate.rotation.z = -side * 0.18;
      g.add(footPlate);
    }

    // 반원 곡선을 따라 맞물리는 두 가닥의 묵직한 산호 줄기 + 다층 산호 군체
    const segCount = 12;
    for (let s = 0; s <= segCount; s++) {
      const u = s / segCount;
      const theta = u * Math.PI;
      const ax = Math.cos(theta) * spanX;
      const ay = 0.28 + Math.sin(theta) * archH;

      if (s < segCount) {
        const nextTheta = ((s + 1) / segCount) * Math.PI;
        const mx = (ax + Math.cos(nextTheta) * spanX) * 0.5;
        const my = (ay + (0.28 + Math.sin(nextTheta) * archH)) * 0.5;
        const dx = Math.cos(nextTheta) * spanX - ax;
        const dy = (0.28 + Math.sin(nextTheta) * archH) - ay;
        const segLen = Math.hypot(dx, dy);
        const segAng = Math.atan2(dy, dx);

        for (let strand = 0; strand < 2; strand++) {
          const twist = Math.sin(u * Math.PI * 4.0 + strand * Math.PI) * 0.11;
          const segMesh = new THREE.Mesh(this._geos.coralStem, strand === 0 ? archBoneMat : coralMat);
          const thick = (0.86 - Math.sin(theta) * 0.18) * (strand === 0 ? 1.0 : 0.74);
          segMesh.scale.set(thick, segLen * 1.48, thick);
          segMesh.position.set(mx, my + twist * 0.35, twist);
          segMesh.rotation.z = segAng - Math.PI * 0.5;
          g.add(segMesh);
        }
      }

      if (s >= 1 && s <= segCount - 1) {
        const garland = new THREE.Mesh(s % 2 === 0 ? scrollGeo : plateGeo, s % 2 === 0 ? coralMat : subMat);
        const gSc = s === segCount / 2 ? 0.92 : (0.62 + Math.sin(theta) * 0.18);
        garland.scale.set(gSc, 1.02, gSc * 0.88);
        garland.position.set(ax * 1.03, ay + 0.14, (s % 2 === 0 ? 1 : -1) * 0.12);
        garland.rotation.set(0.18 * (s % 2 === 0 ? 1 : -1), s * 0.7, (theta - Math.PI * 0.5) * 0.45);
        g.add(garland);

        if (s % 2 === 1) {
          const sprout = new THREE.Mesh(brGeo, subMat);
          sprout.scale.set(0.76, 0.92, 0.76);
          sprout.position.set(ax * 1.04, ay + 0.10, 0);
          sprout.rotation.z = theta - Math.PI * 0.5;
          sprout.rotation.y = (s % 4 === 1 ? 0.4 : -0.4);
          g.add(sprout);
        } else {
          const lobe = new THREE.Mesh(lobeGeo, coralMat);
          lobe.scale.set(0.95, 0.88, 0.95);
          lobe.position.set(ax * 0.98, ay + 0.18, 0.08);
          lobe.rotation.z = (theta - Math.PI * 0.5) * 0.55;
          g.add(lobe);
        }

        if (s === 3 || s === 6 || s === 9) {
          const pearl = new THREE.Mesh(crownGeo, pearlGemMat);
          pearl.scale.setScalar(s === 6 ? 0.88 : 0.64);
          pearl.position.set(ax * 0.94, ay - 0.18, 0);
          pearl.rotation.x = Math.PI;
          g.add(pearl);
        }
      }
    }

    const apexCrown = new THREE.Mesh(crownGeo, pearlGemMat);
    apexCrown.scale.setScalar(1.18);
    apexCrown.position.set(0, 0.28 + archH + 0.30, 0);
    g.add(apexCrown);

    targetArchGrp.add(g);
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 1.48 * scale, 1.85 * scale, 'public');
    }
    return g;
  }

  _createTableCoral(x, y, z, colorHex, scale, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.16), z);
    g.scale.setScalar(scale);

    const targetTableGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetTableGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;
    const scrollGeo = this._geos.roseScrollFolia || plateGeo;
    const brGeo = this._geos.staghornBranch || this._geos.coralBranch;
    const stalkHex = this._shiftCoralHex(colorHex, 0.90);
    const upperPlateHex = this._shiftCoralHex(colorHex, 1.08);

    const stalkMat = this._makeSoftMat(stalkHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(stalkHex),
      emissiveIntensity: 0.19,
      roughness: 0.46,
      side: THREE.DoubleSide
    });
    const plateMat = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.44,
      side: THREE.DoubleSide
    });
    const subPlateMat = this._makeSoftMat(upperPlateHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(upperPlateHex),
      emissiveIntensity: 0.23,
      roughness: 0.42,
      side: THREE.DoubleSide
    });

    if (hasRock) {
      const rockMat = this._makeSoftMat(rockHex, {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.84
      });
      const base = new THREE.Mesh(reefGeo, rockMat);
      base.scale.set(0.96, 0.42, 0.88);
      base.position.y = 0.10;
      base.rotation.y = (x - z) * 0.4;
      g.add(base);
    }

    const pedestal = new THREE.Mesh(this._geos.coralStem, stalkMat);
    pedestal.scale.set(1.06, 0.96, 1.02);
    pedestal.position.set(-0.04, 0.38, 0.02);
    pedestal.rotation.z = 0.08;
    g.add(pedestal);

    const rimGlowMat = this._makeSoftMat('#ecfeff', {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPlateTex,
      emissive: new THREE.Color('#ecfeff'),
      emissiveIntensity: 0.32,
      roughness: 0.38,
      side: THREE.DoubleSide
    });
    const shelves = [
      [-0.26, 0.32, 0.15, 0.82, 0.09, -0.06, false],
      [0.22, 0.50, -0.12, 1.08, -0.07, 0.05, false],
      [-0.10, 0.68, 0.06, 1.34, 0.04, -0.03, false],
      [0.06, 0.84, -0.03, 0.78, -0.05, 0.04, true]
    ];
    shelves.forEach(([sx, sy, sz, sc, rz, rx, isScroll], lv) => {
      const disc = new THREE.Mesh(isScroll ? scrollGeo : plateGeo, (lv === 2 || isScroll) ? subPlateMat : plateMat);
      disc.scale.set(sc, isScroll ? 0.98 : 0.92, sc * 0.92);
      disc.position.set(sx, sy, sz);
      disc.rotation.set(rx, lv * 1.18, rz);
      g.add(disc);

      if (!isScroll && lv >= 1) {
        const laceRim = new THREE.Mesh(plateGeo, rimGlowMat);
        laceRim.scale.set(sc * 1.045, 0.56, sc * 0.96);
        laceRim.position.set(sx, sy - 0.012, sz);
        laceRim.rotation.copy(disc.rotation);
        g.add(laceRim);
      }
    });

    const twigTipGeo = this._geos.coralTipBulb;
    const hasCustomTwig = Boolean(this._geos.staghornBranch);
    for (let b = 0; b < 6; b++) {
      const ba = b * 1.047 + 0.3;
      const br = 0.14 + (b % 3) * 0.14;
      const twigY = 0.34 + (b % 2) * 0.08;
      const twigWrap = new THREE.Group();
      twigWrap.position.set(-0.08 + Math.cos(ba) * br, 0.71 + (b % 2) * 0.06, 0.04 + Math.sin(ba) * br);
      twigWrap.rotation.set(Math.sin(ba) * 0.18, ba, -Math.cos(ba) * 0.18);

      const twig = new THREE.Mesh(brGeo, b % 2 === 0 ? subPlateMat : plateMat);
      twig.scale.set(0.42, twigY, 0.42);
      twigWrap.add(twig);

      const twigTip = new THREE.Mesh(twigTipGeo, rimGlowMat);
      twigTip.scale.setScalar(0.14);
      twigTip.position.set(hasCustomTwig ? 0.145 * 0.42 : 0, (hasCustomTwig ? 0.605 : 0.32) * twigY, hasCustomTwig ? -0.016 * 0.42 : 0);
      twigWrap.add(twigTip);
      g.add(twigWrap);
    }

    targetTableGrp.add(g);
    const obsSpaceTable = (targetTableGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetTableGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceTable) {
      this.registerUnderwaterObstacle(x, y, z, 0.84 * scale, 0.90 * scale, obsSpaceTable);
    }
    return g;
  }

  _createSeaFan(x, y, z, colorHex, scale, rotY, parentGroup = null, spaceId = 'public', rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.12), z);
    g.rotation.y = rotY;
    g.scale.setScalar(scale);

    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const ribGeo = this._geos.gorgonianRib || this._geos.staghornBranch || this._geos.coralBranch;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    const laceSubHex = this._shiftCoralHex(colorHex, 1.08);
    const stemDarkHex = this._shiftCoralHex(colorHex, 0.90);

    const mat = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.44
    });
    const subMat = this._makeSoftMat(laceSubHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(laceSubHex),
      emissiveIntensity: 0.23,
      roughness: 0.42
    });
    const stemHoldMat = this._makeSoftMat(stemDarkHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(stemDarkHex),
      emissiveIntensity: 0.18,
      roughness: 0.48
    });
    let baseRock = null;
    if (hasRock) {
      baseRock = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.84
      }));
      baseRock.scale.set(0.76, 0.30, 0.68);
      baseRock.position.y = 0.06;
      g.add(baseRock);
    }

    const tipBudMat = this._makeSoftMat('#fff1f2', {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color('#fff1f2'),
      emissiveIntensity: 0.34,
      roughness: 0.36
    });
    const budGeo = this._geos.coralTipBulb;
    const hasCustomRib = Boolean(this._geos.gorgonianRib);
    const swayWrap = new THREE.Group();
    const stem = new THREE.Mesh(this._geos.coralStem, stemHoldMat);
    stem.scale.set(0.46, 0.56, 0.42);
    stem.position.y = 0.16;
    swayWrap.add(stem);

    for (let r = -4; r <= 4; r++) {
      const ang = r * 0.22;
      const hLen = 1.24 - Math.abs(r) * 0.08;
      const ribWrap = new THREE.Group();
      ribWrap.position.set(Math.sin(ang) * 0.14, 0.22 + Math.cos(ang) * 0.06, (r % 2) * 0.014);
      ribWrap.rotation.z = -ang;
      ribWrap.rotation.y = (r % 2 === 0 ? 1 : -1) * 0.08;

      const rib = new THREE.Mesh(ribGeo, Math.abs(r) % 2 === 1 ? subMat : mat);
      rib.scale.set(0.98, hLen, 0.84);
      ribWrap.add(rib);

      // 각 부채살 끝단에 진주빛 미세 폴립 꽃봉오리 점찍기
      const tipBud = new THREE.Mesh(budGeo, tipBudMat);
      tipBud.scale.setScalar(0.18);
      tipBud.position.set(hasCustomRib ? 0.022 : 0, (hasCustomRib ? 0.76 : 0.44) * hLen, 0);
      ribWrap.add(tipBud);
      swayWrap.add(ribWrap);

      if (Math.abs(r) <= 3) {
        const crossL = new THREE.Mesh(ribGeo, r % 2 === 0 ? subMat : mat);
        crossL.scale.set(0.64, hLen * 0.56, 0.56);
        crossL.position.set(Math.sin(ang) * 0.36, 0.48 + Math.cos(ang) * 0.10, 0.008);
        crossL.rotation.z = -ang * 1.25 + 0.34;
        swayWrap.add(crossL);

        const crossR = new THREE.Mesh(ribGeo, subMat);
        crossR.scale.set(0.54, hLen * 0.46, 0.50);
        crossR.position.set(Math.sin(ang) * 0.48, 0.64 + Math.cos(ang) * 0.12, -0.008);
        crossR.rotation.z = -ang * 1.28 - 0.32;
        swayWrap.add(crossR);
      }

      if (r % 2 === 0) {
        const blossom = new THREE.Mesh(crownGeo, tipBudMat);
        blossom.scale.setScalar(0.36);
        const bDist = 0.58 + (Math.abs(r) % 2) * 0.20;
        blossom.position.set(Math.sin(ang) * bDist, 0.26 + Math.cos(ang) * bDist, 0.025);
        blossom.rotation.x = Math.PI * 0.5;
        swayWrap.add(blossom);
      }
    }

    const targetFanGrp = parentGroup || this.publicUnderwaterFloraGroup;
    if (baseRock && targetFanGrp === this.publicUnderwaterFloraGroup && spaceId === 'public' && this.publicUnderwaterCoralGroup) {
      g.remove(baseRock);
      const staticWrap = new THREE.Group();
      staticWrap.position.set(x, y - 0.06, z);
      staticWrap.rotation.y = rotY;
      staticWrap.scale.setScalar(scale);
      staticWrap.add(baseRock);
      this.publicUnderwaterCoralGroup.add(staticWrap);
    }
    if (window.Game.BatchUtils) {
      window.Game.BatchUtils.compactStaticGroup(swayWrap, { minBatchSize: 2, freezeStatic: false });
    }
    g.add(swayWrap);
    g.updateMatrix();
    g.matrixAutoUpdate = false;
    targetFanGrp.add(g);
    this.seaweeds.push({
      spaceId,
      root: g,
      group: swayWrap,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 0.85 + Math.random() * 0.42
    });
    return g;
  }

  _createBranchCoral(x, y, z, colorHex, scale, parentGroup = null) {
    return this._createStaghornThicket(x, y, z, colorHex, this._shiftCoralHex(colorHex, 1.12), scale, parentGroup, 'none');
  }

  _createTubeCoral(x, y, z, colorHex, scale, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.14), z);
    g.scale.setScalar(scale);
    const targetTubeGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetTubeGrp === this.publicUnderwaterCoralGroup);
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    const darkTubeHex = this._shiftCoralHex(colorHex, 0.92);
    const crownSoftHex = '#fff3b8';

    const mat = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.44,
      side: THREE.DoubleSide
    });
    const subMat = this._makeSoftMat(darkTubeHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(darkTubeHex),
      emissiveIntensity: 0.19,
      roughness: 0.46,
      side: THREE.DoubleSide
    });
    const polypCrownMat = this._makeSoftMat(crownSoftHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(crownSoftHex),
      emissiveIntensity: 0.24,
      roughness: 0.38
    });

    if (hasRock) {
      const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
      const mound = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 }));
      mound.scale.set(0.90, 0.34, 0.84);
      mound.position.y = 0.08;
      g.add(mound);
    }

    const mouthPearlMat = this._makeSoftMat('#fffbeb', {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color('#fffbeb'),
      emissiveIntensity: 0.36,
      roughness: 0.32
    });
    const beadGeo = this._geos.coralTipBulb;
    for (let t = 0; t < 7; t++) {
      const a = t * 2.39996;
      const rad = t === 0 ? 0.02 : (0.14 + (t % 3) * 0.09);
      const scY = 0.70 + (t % 4) * 0.24;
      const scXZ = 0.66 + (t % 3) * 0.08;
      const tiltZ = t === 0 ? 0 : -Math.cos(a) * 0.24;
      const tiltX = t === 0 ? 0 : Math.sin(a) * 0.24;

      const pipeWrap = new THREE.Group();
      pipeWrap.position.set(Math.cos(a) * rad, 0.11, Math.sin(a) * rad);
      pipeWrap.rotation.set(tiltX, 0, tiltZ);

      const cyl = new THREE.Mesh(this._geos.coralTube, t % 3 === 1 ? subMat : mat);
      cyl.scale.set(scXZ, scY, scXZ);
      cyl.position.y = 0.30 * scY;
      pipeWrap.add(cyl);

      const crown = new THREE.Mesh(crownGeo, polypCrownMat);
      crown.scale.setScalar(scXZ * 0.78);
      crown.position.set(0.022 * scXZ, 0.60 * scY, 0);
      crown.rotation.y = a;
      pipeWrap.add(crown);

      const upperCrown = new THREE.Mesh(crownGeo, mat);
      upperCrown.scale.setScalar(scXZ * 0.58);
      upperCrown.position.set(0.022 * scXZ, 0.62 * scY, 0);
      upperCrown.rotation.y = a + Math.PI * 0.125;
      pipeWrap.add(upperCrown);

      const centerBead = new THREE.Mesh(beadGeo, mouthPearlMat);
      centerBead.scale.setScalar(scXZ * 0.36);
      centerBead.position.set(0.022 * scXZ, 0.615 * scY, 0);
      pipeWrap.add(centerBead);

      g.add(pipeWrap);
    }
    targetTubeGrp.add(g);
    const obsSpaceTube = (targetTubeGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetTubeGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceTube) {
      this.registerUnderwaterObstacle(x, y, z, 0.64 * scale, 0.82 * scale, obsSpaceTube);
    }
    return g;
  }

  _createBrainCoralAndRock(x, y, z, colorHex, scale, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.08 : 0.22), z);
    g.scale.setScalar(scale);

    const targetBrainGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetBrainGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const brainGeo = this._geos.brainMeanderDome || this._geos.coralDome;
    const scrollGeo = this._geos.roseScrollFolia || this._geos.wavyPlateCoral || this._geos.tableDisc;
    if (hasRock) {
      const rock = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 }));
      rock.scale.set(1.06, 0.42, 0.96);
      rock.position.y = 0.14;
      rock.rotation.y = x * 0.35;
      g.add(rock);
    }

    const subBrainHex = this._shiftCoralHex(colorHex, 1.08);
    const foliaHex = '#fff1bf';
    const brainTex = this._coralBrainTex || this._coralPolypTex;
    const brainMat = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: brainTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.20,
      roughness: 0.46
    });
    const subBrainMat = this._makeSoftMat(subBrainHex, {
      soften: 1.0,
      velvet: false,
      map: brainTex,
      emissive: new THREE.Color(subBrainHex),
      emissiveIntensity: 0.22,
      roughness: 0.44
    });
    const accentPlateMat = this._makeSoftMat(foliaHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(foliaHex),
      emissiveIntensity: 0.23,
      roughness: 0.42,
      side: THREE.DoubleSide
    });

    const dome = new THREE.Mesh(brainGeo, brainMat);
    dome.scale.set(1.18, 0.96, 1.12);
    dome.position.set(0.06, 0.38, 0.04);
    g.add(dome);

    const babyDome = new THREE.Mesh(brainGeo, subBrainMat);
    babyDome.scale.set(0.70, 0.62, 0.66);
    babyDome.position.set(-0.38, 0.28, -0.18);
    babyDome.rotation.y = 1.4;
    g.add(babyDome);

    const sideFolia = new THREE.Mesh(scrollGeo, accentPlateMat);
    sideFolia.scale.set(0.48, 0.86, 0.44);
    sideFolia.position.set(0.48, 0.26, -0.24);
    sideFolia.rotation.set(0.18, 0.6, -0.22);
    g.add(sideFolia);

    targetBrainGrp.add(g);
    const obsSpaceBrain = (targetBrainGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetBrainGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceBrain) {
      this.registerUnderwaterObstacle(x, y, z, 0.76 * scale, 0.76 * scale, obsSpaceBrain);
    }
    return g;
  }

  _createSoftAnemoneCluster(x, y, z, colorHex, tipHex, scale, parentGroup = null, spaceId = 'public', rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.14), z);
    g.scale.setScalar(scale);

    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const lobeGeo = this._geos.alcyonaceanLobe || this._geos.coralBranch;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    let rockBase = null;
    if (hasRock) {
      rockBase = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 }));
      rockBase.scale.set(0.88, 0.34, 0.80);
      rockBase.position.y = 0.06;
      g.add(rockBase);
    }

    const colDarkHex = this._shiftCoralHex(colorHex, 0.90);
    const tentToneHex = tipHex || '#fff4c4';

    const base = new THREE.Mesh(this._geos.brainMeanderDome || this._geos.coralDome, this._makeSoftMat(colDarkHex, { soften: 1.0, velvet: false, map: this._coralPolypTex, emissive: new THREE.Color(colDarkHex), emissiveIntensity: 0.18, roughness: 0.48 }));
    base.scale.set(0.88, 0.44, 0.84);
    base.position.y = 0.14;
    g.add(base);

    const tentMat = this._makeSoftMat(tentToneHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(tentToneHex),
      emissiveIntensity: 0.24,
      roughness: 0.40
    });
    const bodyMat = this._makeSoftMat(colorHex, { soften: 1.0, velvet: false, map: this._coralPolypTex, emissive: new THREE.Color(colorHex), emissiveIntensity: 0.21, roughness: 0.44 });
    const pearlTipMat = this._makeSoftMat('#ffe4f2', {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color('#ffe4f2'),
      emissiveIntensity: 0.36,
      roughness: 0.28
    });
    const neonTipMat = this._makeSoftMat('#ff85b3', {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color('#ff85b3'),
      emissiveIntensity: 0.32,
      roughness: 0.30
    });
    const bubbleBulbGeo = this._geos.coralTipBulb;
    const hasCustomLobe = Boolean(this._geos.alcyonaceanLobe);

    const swayHead = new THREE.Group();
    swayHead.position.y = 0.17;

    const oralCore = new THREE.Mesh(crownGeo, tentMat);
    oralCore.scale.setScalar(0.76);
    oralCore.position.y = 0.16;
    swayHead.add(oralCore);

    for (let i = 0; i < 18; i++) {
      const isInner = i < 6;
      const idx = isInner ? i : (i - 6);
      const cnt = isInner ? 6 : 12;
      const a = (idx / cnt) * Math.PI * 2 + (isInner ? 0.2 : 0);
      const r = isInner ? 0.12 : (0.24 + (idx % 2) * 0.045);
      const spread = isInner ? 0.28 : 0.56;
      const tLen = isInner ? (0.80 + (idx % 2) * 0.12) : (0.68 + (idx % 3) * 0.13);

      const tentWrap = new THREE.Group();
      tentWrap.position.set(Math.cos(a) * r, isInner ? 0.06 : 0.03, Math.sin(a) * r);
      tentWrap.rotation.set(Math.sin(a) * spread, -a, -Math.cos(a) * spread);

      const tent = new THREE.Mesh(lobeGeo, (i % 2 === 0 || isInner) ? tentMat : bodyMat);
      tent.scale.set(0.58, tLen, 0.58);
      tentWrap.add(tent);

      // 버블팁 말미잘(Bubble-Tip Anemone): 18개 촉수 끝단마다 반짝이는 진주·네온 핑크 버블 팁 부착
      const tipBulb = new THREE.Mesh(bubbleBulbGeo, i % 2 === 0 ? pearlTipMat : neonTipMat);
      tipBulb.scale.setScalar(isInner ? 0.32 : 0.26);
      tipBulb.position.set(hasCustomLobe ? 0.095 * 0.58 : 0, (hasCustomLobe ? 0.525 : 0.32) * tLen, 0);
      tentWrap.add(tipBulb);

      swayHead.add(tentWrap);
    }

    const targetAnemGrp = parentGroup || this.publicUnderwaterFloraGroup;
    if (targetAnemGrp === this.publicUnderwaterFloraGroup && spaceId === 'public' && this.publicUnderwaterCoralGroup) {
      if (rockBase) g.remove(rockBase);
      g.remove(base);
      const staticWrap = new THREE.Group();
      staticWrap.position.set(x, y - (hasRock ? 0.06 : 0.14), z);
      staticWrap.scale.setScalar(scale);
      if (rockBase) staticWrap.add(rockBase);
      staticWrap.add(base);
      this.publicUnderwaterCoralGroup.add(staticWrap);
    }
    if (window.Game.BatchUtils) {
      window.Game.BatchUtils.compactStaticGroup(swayHead, { minBatchSize: 2, freezeStatic: false });
    }
    g.add(swayHead);
    g.updateMatrix();
    g.matrixAutoUpdate = false;
    targetAnemGrp.add(g);
    this.seaweeds.push({
      spaceId,
      root: g,
      group: swayHead,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 1.05 + Math.random() * 0.36
    });
    return g;
  }

  _createBubbleCoralCluster(x, y, z, colorHex, subHex, scale, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.08 : 0.22), z);
    g.scale.setScalar(scale);

    const targetBubGrp = parentGroup || this.publicUnderwaterCoralGroup;
    const isPublicCoral = (targetBubGrp === this.publicUnderwaterCoralGroup);
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    if (hasRock) {
      const rock = new THREE.Mesh(reefGeo, this._makeSoftMat(rockHex, {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.84
      }));
      rock.scale.set(0.94, 0.36, 0.86);
      rock.position.y = 0.10;
      g.add(rock);
    }

    const altOrbHex = subHex || this._shiftCoralHex(colorHex, 1.10);
    const coreDarkHex = '#6d28d9';
    const coreMat = this._makeSoftMat(coreDarkHex, {
      soften: 1.0,
      velvet: false,
      keepTone: true,
      map: this._coralPolypTex,
      emissive: new THREE.Color(coreDarkHex),
      emissiveIntensity: 0.14,
      roughness: 0.52
    });
    const matA = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const matB = this._makeSoftMat(altOrbHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(altOrbHex),
      emissiveIntensity: 0.23,
      roughness: 0.20,
      transparent: true,
      opacity: 0.76,
      depthWrite: false
    });
    const orbs = [
      [0.00, 0.44, 0.00, 0.46],
      [-0.23, 0.37, 0.15, 0.39],
      [0.25, 0.38, -0.11, 0.40],
      [-0.15, 0.34, -0.23, 0.36],
      [0.17, 0.34, 0.22, 0.37],
      [-0.32, 0.29, -0.04, 0.31],
      [0.32, 0.30, 0.09, 0.32],
      [-0.06, 0.54, 0.08, 0.33],
      [0.11, 0.52, -0.07, 0.30]
    ];
    orbs.forEach(([ox, oy, oz, os], idx) => {
      const innerNucleus = new THREE.Mesh(this._geos.coralDome, coreMat);
      innerNucleus.scale.set(os * 0.58, os * 0.42, os * 0.48);
      innerNucleus.position.set(ox, oy - 0.01, oz);
      innerNucleus.rotation.set((idx % 3 - 1) * 0.14, idx * 1.15, 0.10);
      g.add(innerNucleus);

      const m = new THREE.Mesh(this._geos.coralDome, idx % 2 === 0 ? matB : matA);
      m.scale.set(os * 1.26, os * 0.88, os * 1.04);
      m.position.set(ox, oy, oz);
      m.rotation.set((idx % 3 - 1) * 0.14, idx * 1.15, 0.10);
      m.renderOrder = 1;
      g.add(m);
    });

    // 가장자리 작은 위성 버블 4알
    for (let s = 0; s < 4; s++) {
      const sa = s * 1.57 + 0.5;
      const miniOrb = new THREE.Mesh(this._geos.coralDome, s % 2 === 0 ? matB : matA);
      miniOrb.scale.set(0.22, 0.18, 0.20);
      miniOrb.position.set(Math.cos(sa) * 0.38, 0.24, Math.sin(sa) * 0.36);
      miniOrb.renderOrder = 1;
      g.add(miniOrb);
    }

    const innerPolyp = new THREE.Mesh(crownGeo, coreMat);
    innerPolyp.scale.setScalar(0.68);
    innerPolyp.position.set(0.0, 0.48, 0.0);
    g.add(innerPolyp);

    targetBubGrp.add(g);
    const obsSpaceBub = (targetBubGrp === this.publicUnderwaterCoralGroup) ? 'public'
      : (targetBubGrp === this.sanctuaryUnderwaterCoralGroup ? 'my_sanctuary' : null);
    if (obsSpaceBub) {
      this.registerUnderwaterObstacle(x, y, z, 0.72 * scale, 0.74 * scale, obsSpaceBub);
    }
    return g;
  }

  // 모래 해저를 화사하게 수놓는 파스텔 리코르데아·조안시드 버튼산호 꽃밭
  _createCoralFlowerbedPatch(x, y, z, colorHex, subHex, scale = 1.0, parentGroup = null, rockHex = 'none') {
    const THREE = window.THREE;
    const hasRock = Boolean(rockHex && rockHex !== 'none');
    const g = new THREE.Group();
    g.position.set(x, y - (hasRock ? 0.06 : 0.12), z);
    g.scale.setScalar(scale);

    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;
    const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
    const altHex = subHex || this._shiftCoralHex(colorHex, 1.08);
    const mouthGemHex = '#fff4bf';

    const matA = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.44,
      side: THREE.DoubleSide
    });
    const matB = this._makeSoftMat(altHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPlateTex,
      emissive: new THREE.Color(altHex),
      emissiveIntensity: 0.23,
      roughness: 0.42,
      side: THREE.DoubleSide
    });
    const centerStarMat = this._makeSoftMat(mouthGemHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(mouthGemHex),
      emissiveIntensity: 0.24,
      roughness: 0.38
    });

    if (hasRock) {
      const bedMat = this._makeSoftMat(rockHex, { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.84 });
      const mound = new THREE.Mesh(reefGeo, bedMat);
      mound.scale.set(1.18, 0.26, 1.08);
      mound.position.y = 0.05;
      mound.rotation.y = (x + z) * 0.5;
      g.add(mound);
    }

    const polyps = [
      [0.00, 0.20, 0.00, 0.44],
      [-0.40, 0.16, 0.18, 0.36],
      [0.38, 0.17, -0.18, 0.37],
      [-0.22, 0.15, -0.34, 0.34],
      [0.24, 0.15, 0.32, 0.35],
      [-0.54, 0.13, -0.12, 0.29],
      [0.52, 0.13, 0.16, 0.30]
    ];
    polyps.forEach(([bx, by, bz, br], idx) => {
      const disc = new THREE.Mesh(plateGeo, idx % 2 === 0 ? matA : matB);
      disc.scale.set(br * 0.98, 0.72, br * 0.92);
      disc.position.set(bx, by, bz);
      disc.rotation.set(bz * 0.20, idx * 0.95, -bx * 0.20);
      g.add(disc);

      const star = new THREE.Mesh(crownGeo, idx % 2 === 0 ? centerStarMat : matB);
      star.scale.setScalar(br * 0.84);
      star.position.set(bx, by + 0.045, bz);
      star.rotation.set(bz * 0.20, idx * 0.95 + 0.4, -bx * 0.20);
      g.add(star);
    });

    (parentGroup || this.publicUnderwaterCoralGroup).add(g);
    return g;
  }

  // 해초 숲 비밀 명소에서는 거목 숲으로, 공개 바다와 산호 정원에서는 싱그러운 에메랄드·연초록 미역·다시마로 너울거리는 3단 엽체!
  _createWavyKelpCluster(x, y, z, parentGroup = null, spaceId = 'public', tallScale = 1.0) {
    const THREE = window.THREE;
    const isSanctuaryForest = spaceId === 'kelp_forest';
    const kelpColors = isSanctuaryForest
      ? ['#34d399', '#52b788', '#74c69d', '#48cae4', '#80ed99', '#a7f3d0']
      : ['#38d992', '#56e3a4', '#3ec9a2', '#74ebb4', '#4cd4b6'];
    const root = new THREE.Group();
    root.position.set(x, y - 0.06, z);

    // 모래 바닥과 자연스럽게 어우러지는 작고 밝은 조약돌 부착기(시커먼 돌 느낌 제거!)
    const reefGeo = this._geos.naturalReefRock || this._geos.pebbleSphere;
    const holdfast = new THREE.Mesh(
      reefGeo,
      this._makeSoftMat(isSanctuaryForest ? '#40916c' : '#96cae0', { soften: 1.0, velvet: false, map: this._liveRockTex, roughness: 0.86 })
    );
    holdfast.scale.set(0.46, 0.18, 0.42);
    holdfast.position.y = 0.03;
    holdfast.rotation.y = x * 0.7;
    root.add(holdfast);

    // 실제 자이언트 켈프·모자반처럼 엽체 마디마다 맺혀 부력을 주는 반투명 에메랄드 기포낭(Pneumatocyst)!
    const bladderMat = this._makeSoftMat(isSanctuaryForest ? '#d8f3dc' : '#c6f5e2', {
      velvet: false,
      emissive: new THREE.Color(isSanctuaryForest ? '#74e3b8' : '#65dfb2'),
      emissiveIntensity: isSanctuaryForest ? 0.26 : 0.14,
      roughness: isSanctuaryForest ? 0.28 : 0.42
    });

    const frondGeo = this._geos.wakameFrond || this._geos.seaweedBlade;
    const maxAllowedTotalH = Math.max(0.68, Math.abs(y) - 0.88);
    const stalkCount = 3;
    const stalks = [];

    for (let s = 0; s < stalkCount; s++) {
      const cHex = kelpColors[(Math.floor(Math.abs(x * 3 + z * 5)) + s) % kelpColors.length];
      const mat = this._makeSoftMat(
        cHex,
        {
          velvet: false,
          map: this._kelpFrondTex,
          emissive: new THREE.Color(cHex),
          emissiveIntensity: isSanctuaryForest ? 0.14 : 0.12,
          roughness: isSanctuaryForest ? 0.38 : 0.46,
          transparent: true,
          opacity: isSanctuaryForest ? 0.94 : 0.92,
          side: THREE.DoubleSide
        }
      );
      const rawSegLen = (0.86 + (s % 3) * 0.20 + Math.random() * 0.18) * tallScale;
      const segLen = Math.min(rawSegLen, maxAllowedTotalH / 2.75);
      const widthScale = (1.02 + (s % 3) * 0.16) * (isSanctuaryForest ? 1.48 : 1.04);

      const spreadAng = (s / stalkCount) * Math.PI * 2 + 0.3;
      const spreadR = s === 0 ? 0.08 : (0.30 + (s % 2) * 0.18);

      // 감태·미역 줄기가 직선 막대처럼 서지 않고 바깥쪽으로 부드럽게 아치를 그리며 펼쳐지도록 기울임 부여!
      const seg1 = new THREE.Group();
      seg1.position.set(Math.cos(spreadAng) * spreadR, 0.04, Math.sin(spreadAng) * spreadR);
      const m1 = new THREE.Mesh(frondGeo, mat);
      m1.scale.set(widthScale, segLen * 0.94, 1.0);
      m1.position.y = segLen * 0.48;
      m1.rotation.y = spreadAng;
      m1.rotation.x = s === 0 ? 0.08 : 0.18;
      seg1.add(m1);

      if (bladderMat) {
        const b1 = new THREE.Mesh(this._geos.kelpBladder, bladderMat);
        b1.scale.setScalar(isSanctuaryForest ? 0.55 : 0.42);
        b1.position.set(0.04, segLen * 0.88, 0.03);
        seg1.add(b1);
      }

      const seg2 = new THREE.Group();
      seg2.position.y = segLen * 0.86;
      const m2 = new THREE.Mesh(frondGeo, mat);
      m2.scale.set(widthScale * 1.12, segLen * 0.94, 1.02);
      m2.position.y = segLen * 0.46;
      m2.rotation.y = spreadAng + 0.48;
      m2.rotation.x = 0.22;
      seg2.add(m2);

      // 감태(Ecklonia) 특유의 좌우로 풍성하게 갈라져 드리워진 날개 곁잎(측엽) 표현!
      if (!isSanctuaryForest) {
        for (const side of (s % 2 === 0 ? [-1, 1] : [1])) {
          const sideLeaf = new THREE.Mesh(frondGeo, mat);
          sideLeaf.scale.set(widthScale * 0.76, segLen * 0.70, 0.95);
          sideLeaf.position.set(Math.cos(spreadAng) * 0.06, segLen * (side > 0 ? 0.42 : 0.28), Math.sin(spreadAng) * 0.06);
          sideLeaf.rotation.y = spreadAng + side * 0.85;
          sideLeaf.rotation.x = 0.46;
          seg2.add(sideLeaf);
        }
      }

      if (bladderMat) {
        const b2 = new THREE.Mesh(this._geos.kelpBladder, bladderMat);
        b2.scale.setScalar(isSanctuaryForest ? 0.48 : 0.36);
        b2.position.set(-0.03, segLen * 0.84, 0.03);
        seg2.add(b2);
      }
      seg1.add(seg2);

      const seg3 = new THREE.Group();
      seg3.position.y = segLen * 0.82;
      const m3 = new THREE.Mesh(frondGeo, mat);
      m3.scale.set(widthScale * 0.88, segLen * 0.86, 0.96);
      m3.position.y = segLen * 0.40;
      m3.rotation.y = spreadAng - 0.36;
      m3.rotation.x = 0.26;
      seg3.add(m3);
      seg2.add(seg3);

      if (window.Game.BatchUtils) {
        window.Game.BatchUtils.compactStaticGroup(seg2, {
          minBatchSize: 2,
          freezeStatic: false,
          skipSubtreeSet: new Set([seg3])
        });
      }
      root.add(seg1);
      stalks.push({ seg1, seg2, seg3, offset: s * 0.85 });
    }

    const targetKelpGrp = parentGroup || this.publicUnderwaterFloraGroup;
    if (targetKelpGrp === this.publicUnderwaterFloraGroup && spaceId === 'public' && this.publicUnderwaterCoralGroup) {
      root.remove(holdfast);
      const staticWrap = new THREE.Group();
      staticWrap.position.set(x, y - 0.06, z);
      staticWrap.add(holdfast);
      this.publicUnderwaterCoralGroup.add(staticWrap);
    }
    root.updateMatrix();
    root.matrixAutoUpdate = false;
    targetKelpGrp.add(root);
    this.registerUnderwaterObstacle(x, y, z, isSanctuaryForest ? 0.86 : 0.62, Math.min(2.2, maxAllowedTotalH * 0.72), spaceId);
    this.kelpRibbons.push({
      spaceId,
      root,
      x,
      z,
      stalks,
      phase: Math.random() * Math.PI * 2,
      speed: 0.88 + Math.random() * 0.38
    });
    return root;
  }

  _createSeaweed(x, y, z, parentGroup = null, spaceId = 'public') {
    const THREE = window.THREE;
    const coastalAlgaePalette = ['#3fd996', '#5ee6ac', '#46c8b6', '#ffa8c8', '#78edb8', '#c8a8ff'];
    const cHex = coastalAlgaePalette[Math.floor(Math.abs(x * 7 + z * 11)) % coastalAlgaePalette.length];
    const mat = this._makeSoftMat(cHex, {
      velvet: false,
      map: this._kelpFrondTex,
      emissive: new THREE.Color(cHex),
      emissiveIntensity: 0.14,
      roughness: 0.42,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const frondGeo = this._geos.wakameFrond || this._geos.seaweedBlade;
    const bladeGroup = new THREE.Group();
    bladeGroup.position.set(x, y - 0.05, z);

    const maxH = Math.max(0.55, Math.abs(y) - 0.92);
    const count = 4 + (Math.random() > 0.35 ? 2 : 1);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.25;
      const hScale = Math.min(maxH, 1.02 + Math.random() * 1.28);
      const blade = new THREE.Mesh(frondGeo, mat);
      blade.scale.set(1.28, hScale * 0.88, 0.98);
      blade.position.set(Math.cos(a) * 0.22, hScale * 0.44, Math.sin(a) * 0.22);
      blade.rotation.y = a + 0.4;
      blade.rotation.x = 0.24 + (i % 2) * 0.12;
      bladeGroup.add(blade);
    }

    if (window.Game.BatchUtils) {
      window.Game.BatchUtils.compactStaticGroup(bladeGroup, { minBatchSize: 2, freezeStatic: false });
    }
    (parentGroup || this.publicUnderwaterFloraGroup).add(bladeGroup);
    this.seaweeds.push({
      spaceId,
      root: bladeGroup,
      group: bladeGroup,
      x,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 0.98 + Math.random() * 0.54
    });
    return bladeGroup;
  }

  _createInteractiveClam(x, z) {
    const THREE = window.THREE;
    const y = this.getGroundHeight(x, z);
    const root = new THREE.Group();
    root.position.set(x, y + 0.05, z);
    root.rotation.y = Math.random() * Math.PI * 2;

    const shellMat = this._makeSoftMat('#ff9ebb');
    const pearlMat = new THREE.MeshPhongMaterial({
      color: 0xfffdf7,
      emissive: 0x3b2830,
      specular: 0xffffff,
      shininess: 100
    });

    const bottomShell = new THREE.Mesh(new THREE.SphereGeometry(0.60, 16, 12), shellMat);
    bottomShell.scale.set(1.15, 0.35, 1.0);
    root.add(bottomShell);

    const topPivot = new THREE.Group();
    topPivot.position.set(0, 0.08, -0.48);
    const topShell = new THREE.Mesh(new THREE.SphereGeometry(0.60, 16, 12), shellMat);
    topShell.scale.set(1.15, 0.38, 1.0);
    topShell.position.set(0, 0, 0.48);
    topPivot.add(topShell);
    topPivot.rotation.x = -0.35;
    root.add(topPivot);

    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), pearlMat);
    pearl.position.set(0, 0.24, 0);
    root.add(pearl);

    this.publicSpaceGroup.add(root);

    const propObj = {
      type: 'clam',
      group: root,
      topPivot,
      pearl,
      openTimer: 0,
      icon: '🦪',
      title: _worldT('world.prop.clam_title', null, '반짝이는 대왕 진주조개!'),
      desc: _worldT('world.prop.clam_desc', null, '조개가 살짝 열리며 영롱한 분홍빛 진주가 인사를 건네네요!')
    };
    const clamHitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 8, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    clamHitSphere.position.set(0, 0.22, 0);
    root.add(clamHitSphere);
    root.traverse(c => { c.userData.interactiveProp = propObj; });
    this.interactiveProps.push(propObj);
  }

  _getStarSandCrystalGeo() {
    const THREE = window.THREE;
    if (!this._starSandCrystalGeo) {
      if (THREE.Shape && THREE.ExtrudeGeometry) {
        const starShape = new THREE.Shape();
        const outerR = 0.255;
        const innerR = 0.112;
        for (let pt = 0; pt < 10; pt++) {
          const ang = (pt / 10) * Math.PI * 2 - Math.PI / 2;
          const rad = pt % 2 === 0 ? outerR : innerR;
          const sx = Math.cos(ang) * rad;
          const sy = -Math.sin(ang) * rad;
          if (pt === 0) starShape.moveTo(sx, sy);
          else starShape.lineTo(sx, sy);
        }
        starShape.closePath();
        const extGeo = new THREE.ExtrudeGeometry(starShape, {
          depth: 0.076,
          bevelEnabled: true,
          bevelThickness: 0.032,
          bevelSize: 0.024,
          bevelSegments: 3,
          curveSegments: 4
        });
        extGeo.translate(0, 0, -0.038);
        this._starSandCrystalGeo = extGeo;
      } else {
        this._starSandCrystalGeo = new THREE.OctahedronGeometry(0.24, 0);
      }
    }
    return this._starSandCrystalGeo;
  }

  _createTreasureChest(x, z, rotY) {
    const THREE = window.THREE;
    const y = this.getGroundHeight(x, z);
    const root = new THREE.Group();
    root.position.set(x, y + 0.28, z);
    root.rotation.y = rotY;
    root.scale.setScalar(1.22);

    const woodMat = this._makeSoftMat('#9c6644');
    const goldMat = new THREE.MeshPhongMaterial({
      color: 0xffd166,
      emissive: 0x3d2800,
      specular: 0xffffff,
      shininess: 95
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.56, 0.72), woodMat);
    root.add(box);

    const band = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.13, 0.76), goldMat);
    band.position.y = 0.17;
    root.add(band);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.28, -0.36);
    lidPivot.rotation.x = -0.85;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 14, 1, false, 0, Math.PI), woodMat);
    lid.rotation.z = Math.PI / 2;
    lid.rotation.x = -Math.PI / 2;
    lid.position.set(0, 0, 0.36);
    lidPivot.add(lid);
    root.add(lidPivot);

    const coins = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), goldMat);
    coins.scale.set(1.32, 0.62, 0.92);
    coins.position.y = 0.25;
    root.add(coins);

    // 반쯤 열린 상자 위로 탐스럽게 솟아올라 멀리서도 황금빛으로 반짝이는 별무더기 5개
    const starGeo = this._getStarSandCrystalGeo();
    const chestStarMat = new THREE.MeshPhongMaterial({
      color: 0xffe46b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.68,
      specular: 0xffffff,
      shininess: 130
    });
    const starClusterLayout = [
      { pos: [-0.28, 0.44, 0.06], rot: [-0.22, 0.38, -0.18], scale: 0.68 },
      { pos: [-0.14, 0.50, -0.05], rot: [-0.15, -0.28, 0.12], scale: 0.74 },
      { pos: [0.0, 0.56, 0.05], rot: [-0.10, 0.0, 0.0], scale: 0.82 },
      { pos: [0.14, 0.50, -0.05], rot: [-0.16, 0.32, -0.14], scale: 0.74 },
      { pos: [0.28, 0.44, 0.06], rot: [-0.24, -0.36, 0.18], scale: 0.68 }
    ];
    starClusterLayout.forEach(cfg => {
      const starMesh = new THREE.Mesh(starGeo, chestStarMat);
      starMesh.scale.setScalar(cfg.scale);
      starMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      starMesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      root.add(starMesh);
    });

    const haloGeo = new THREE.RingGeometry(0.68, 1.08, 28);
    haloGeo.rotateX(-Math.PI / 2);
    const chestHalo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffe169,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    chestHalo.position.y = -0.20;
    root.add(chestHalo);

    this.publicSpaceGroup.add(root);

    const propObj = {
      type: 'chest',
      group: root,
      topPivot: lidPivot,
      chestHalo,
      openTimer: 0,
      rewardCooldown: 0,
      icon: '👑',
      title: _worldT('world.prop.chest_title', null, '황금 보석상자 발견 대박 보상!'),
      desc: _worldT('world.prop.chest_desc', null, '상자 안에서 반짝이는 별모래 보따리가 쏟아져 나왔어요!')
    };
    const chestHitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 8, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    chestHitSphere.position.set(0, 0.20, 0);
    root.add(chestHitSphere);
    root.traverse(c => { c.userData.interactiveProp = propObj; });
    this.interactiveProps.push(propObj);
  }

  _buildGodRaysAndParticles() {
    const THREE = window.THREE;

    // 뾰족한 원뿔(Cone) 모서리가 전혀 없이 비단 커튼처럼 해수면 아래로 은은히 퍼져 내리는 볼류메트릭 수중 햇살 커튼!
    const rayTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const twoPi = Math.PI * 2;
      for (let x = 0; x < w; x += 2) {
        const th = ((x + 1) / w) * twoPi;
        const silk =
          Math.pow(0.5 + 0.5 * Math.sin(th * 2 + 0.3), 2.4) * 0.50 +
          Math.pow(0.5 + 0.5 * Math.cos(th * 3 - 1.0), 3.0) * 0.34 +
          Math.pow(0.5 + 0.5 * Math.sin(th * 5 + 1.8), 3.8) * 0.16;
        const vGrad = ctx.createLinearGradient(0, 0, 0, h);
        vGrad.addColorStop(0.00, 'rgba(232, 253, 255, 0.0)');
        vGrad.addColorStop(0.16, `rgba(226, 252, 255, ${(0.56 * silk).toFixed(4)})`);
        vGrad.addColorStop(0.44, `rgba(154, 236, 255, ${(0.34 * silk).toFixed(4)})`);
        vGrad.addColorStop(0.76, `rgba(96, 202, 246, ${(0.11 * silk).toFixed(4)})`);
        vGrad.addColorStop(1.00, 'rgba(96, 202, 246, 0.0)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(x, 0, 2, h);
      }
    });
    this._sharedRayTex = rayTex;

    const rayGeo = new THREE.CylinderGeometry(2.8, 6.2, 20.4, 28, 1, true);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (i % 2) * 0.12;
      const dist = 22.5 + (i % 4) * 11.8;
      const rayMat = new THREE.MeshBasicMaterial({
        map: rayTex,
        color: 0xdafaff,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(Math.cos(a) * dist, -9.8, Math.sin(a) * dist);
      ray.rotation.z = 0.12 + (i % 3) * 0.025;
      ray.rotation.x = -0.06;
      ray.renderOrder = 2;
      ray.visible = true;
      this.publicSpaceGroup.add(ray);
      this.godRays.push({ mesh: ray, mat: rayMat, baseA: a, phase: i * 0.72 });
    }

    const bubbleTex = window.Game.createBakedTexture(64, 64, (bCtx) => {
      const grad = bCtx.createRadialGradient(26, 24, 4, 32, 32, 28);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.55, 'rgba(185, 245, 255, 0.55)');
      grad.addColorStop(0.88, 'rgba(140, 230, 255, 0.22)');
      grad.addColorStop(1, 'rgba(140, 230, 255, 0.0)');
      bCtx.fillStyle = grad;
      bCtx.beginPath();
      bCtx.arc(32, 32, 28, 0, Math.PI * 2);
      bCtx.fill();
    });
    this._sharedBubbleTex = bubbleTex;

    const count = 240;
    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 22.5 + Math.random() * 68;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = -26.0 + Math.random() * 25.4;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pMat = new THREE.PointsMaterial({
      size: 0.25,
      map: bubbleTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });

    this.ambientBubbles = new THREE.Points(pGeo, pMat);
    this.ambientBubbles.visible = false;
    this.publicSpaceGroup.add(this.ambientBubbles);

    // 바닷속 공간 원근감을 살려주는 은은한 부유 플랑크톤(마린 스노우) 입자 300개!
    const snowCount = 300;
    const sGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 21.0 + Math.random() * 70;
      sPos[i * 3] = Math.cos(a) * r;
      sPos[i * 3 + 1] = -28.0 + Math.random() * 27.2;
      sPos[i * 3 + 2] = Math.sin(a) * r;
    }
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.marineSnow = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        size: 0.13,
        map: bubbleTex,
        color: 0xdcf8ff,
        transparent: true,
        opacity: 0.54,
        depthWrite: false
      })
    );
    this.marineSnow.visible = false;
    this.publicSpaceGroup.add(this.marineSnow);
  }

  update(dt, isUnderwater, playerPos, camera = null, playerUnderwater = isUnderwater) {
    this.time += dt;
    this._lastUnderwater = Boolean(isUnderwater);
    const hasSubmergedFocus = Boolean(isUnderwater || playerUnderwater);
    const isPublic = this.activeSpace === 'public';
    const isSanctuary = this.activeSpace === 'my_sanctuary';
    const isOpenSkySpace = Boolean(!isUnderwater && (isPublic || isSanctuary));
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;
    const moodKey = this.currentMoodId || 'day';

    // 0. 공개 바다에서는 물 밖(해변·수면)에서도 투명한 물결 너머로 산호와 해초가 끊김 없이 비쳐 보이도록 상시 표시!
    if (this.publicUnderwaterFloraGroup) {
      this.publicUnderwaterFloraGroup.visible = Boolean(isPublic);
    }

    // 1. 살아 숨 쉬는 하늘(뭉게구름·태양·노을해·보름달) & 수직 그라데이션 환경 돔 동기화
    if (this.envDomeMesh && this.envDomeMat) {
      this.envDomeMesh.position.set(px, 0, pz);
      this.envDomeMesh.scale.setScalar(isOpenSkySpace ? 1.0 : 0.40);
      const desiredMap = isOpenSkySpace
        ? (this._ensureSkyDomeTex(moodKey) || this._ensureSkyDomeTex('day'))
        : (this._ensureUnderDomeTex(moodKey) || this._ensureUnderDomeTex('day'));
      if (desiredMap && this.envDomeMat.map !== desiredMap) {
        this.envDomeMat.map = desiredMap;
      }
    }

    if (this.skySceneryGroup) {
      this.skySceneryGroup.visible = isOpenSkySpace;
      if (isOpenSkySpace) {
        this.skySceneryGroup.position.set(px, 0, pz);
        if (this._lastSkyMood !== moodKey) {
          this._lastSkyMood = moodKey;
          if (moodKey === 'sunset') {
            if (this.cloudUniforms) {
              this.cloudUniforms.uCloudTop.value.set('#fff5e8');
              this.cloudUniforms.uCloudMid.value.set('#ffd0be');
              this.cloudUniforms.uCloudBot.value.set('#cf88a0');
            }
            if (this.cloudMistMat) {
              this.cloudMistMat.color.set('#f6b2b0');
              this.cloudMistMat.opacity = 0.46;
            }
            if (this.celestialOrbMat) {
              this.celestialOrbMat.map = this.sunOrbTex;
              this.celestialOrbMat.color.set('#ffc88a');
              this.celestialOrbMat.needsUpdate = true;
            }
            this.celestialHaloMat.color.set('#ff9b73');
            if (this.celestialOuterGlowMat) {
              this.celestialOuterGlowMat.color.set('#ff7b6b');
              this.celestialOuterGlowMat.opacity = 0.42;
            }
            this.celestialGroup.position.set(-38, 17, -142);
          } else if (moodKey === 'moonlight') {
            if (this.cloudUniforms) {
              this.cloudUniforms.uCloudTop.value.set('#4a6b9c');
              this.cloudUniforms.uCloudMid.value.set('#233b63');
              this.cloudUniforms.uCloudBot.value.set('#0f1d38');
            }
            if (this.cloudMistMat) {
              this.cloudMistMat.color.set('#1b3156');
              this.cloudMistMat.opacity = 0.24;
            }
            if (this.celestialOrbMat) {
              this.celestialOrbMat.map = this.moonOrbTex;
              this.celestialOrbMat.color.set('#ffffff');
              this.celestialOrbMat.needsUpdate = true;
            }
            this.celestialHaloMat.color.set('#9ec6f5');
            if (this.celestialOuterGlowMat) {
              this.celestialOuterGlowMat.color.set('#4c7ec4');
              this.celestialOuterGlowMat.opacity = 0.28;
            }
            this.celestialGroup.position.set(36, 35, -136);
          } else {
            if (this.cloudUniforms) {
              this.cloudUniforms.uCloudTop.value.set('#ffffff');
              this.cloudUniforms.uCloudMid.value.set('#f2fbff');
              this.cloudUniforms.uCloudBot.value.set('#cdebfb');
            }
            if (this.cloudMistMat) {
              this.cloudMistMat.color.set('#d4f0f8');
              this.cloudMistMat.opacity = 0.34;
            }
            if (this.celestialOrbMat) {
              this.celestialOrbMat.map = this.sunOrbTex;
              this.celestialOrbMat.color.set('#fff9e2');
              this.celestialOrbMat.needsUpdate = true;
            }
            this.celestialHaloMat.color.set('#fff2c6');
            if (this.celestialOuterGlowMat) {
              this.celestialOuterGlowMat.color.set('#ffe8b8');
              this.celestialOuterGlowMat.opacity = 0.36;
            }
            this.celestialGroup.position.set(42, 36, -138);
          }
          this.celestialGroup.lookAt(0, 4, 0);
        }
        for (let i = 0; i < this.skyClouds.length; i++) {
          const sc = this.skyClouds[i];
          sc.angle += dt * sc.speed;
          const cy = sc.height + Math.sin(this.time * 0.35 + i) * 0.35;
          sc.group.position.set(Math.cos(sc.angle) * sc.dist, cy, Math.sin(sc.angle) * sc.dist);
          sc.group.lookAt(0, cy * 0.6, 0);
        }
        if (this.celestialHaloMesh) {
          const haloPulse = 1.0 + Math.sin(this.time * 1.1) * 0.04;
          this.celestialHaloMesh.scale.set(haloPulse, haloPulse, 1);
        }
        if (this.celestialOuterGlowMesh) {
          const outerPulse = 1.0 + Math.cos(this.time * 0.78) * 0.055;
          this.celestialOuterGlowMesh.scale.set(outerPulse, outerPulse, 1);
        }
      }
    }

    // 태양·노을해·보름달 방향을 따라 해수면 위에 반짝이며 드리워지는 바다 윤슬 길!
    if (this.sunPathGroup && this.sunPathMesh && this.sunPathMat) {
      this.sunPathGroup.visible = isOpenSkySpace;
      if (isOpenSkySpace && this.celestialGroup) {
        const cx = this.celestialGroup.position.x;
        const cz = this.celestialGroup.position.z;
        const cLen = Math.max(0.01, Math.hypot(cx, cz));
        const ux = cx / cLen;
        const uz = cz / cLen;
        const startPush = isSanctuary ? -6.0 : 2.2;
        this.sunPathGroup.position.set(ux * startPush, this.WATER_LEVEL + 0.025, uz * startPush);
        this.sunPathGroup.rotation.y = Math.atan2(-ux, -uz);

        let baseSunPathOp = 0.46;
        if (isPublic && this.activeMiracle === 'bluetears') {
          this.sunPathMat.color.set('#80ffea');
          baseSunPathOp = 0.50;
        } else if (moodKey === 'sunset') {
          this.sunPathMat.color.set('#ffc694');
          baseSunPathOp = 0.54;
        } else if (moodKey === 'moonlight') {
          this.sunPathMat.color.set('#cde6ff');
          baseSunPathOp = 0.42;
        } else {
          this.sunPathMat.color.set('#fff9de');
          baseSunPathOp = 0.46;
        }
        this.sunPathMat.opacity = baseSunPathOp + Math.sin(this.time * 1.9) * 0.04;
        const shimmerW = 1.0 + Math.sin(this.time * 1.45) * 0.06;
        this.sunPathMesh.scale.set(shimmerW, 1, 1);
      }
    }

    // 2. 물 안팎에서 찰랑찰랑 일렁이는 입체 에메랄드 해수면(다중 파동 변위 + 실시간 스넬의 창 수중 빛 굴절 & 커스틱 간섭)
    if (this._waterBoundaryUniforms) {
      this._waterBoundaryUniforms.uTime.value = this.time;
      this._waterBoundaryUniforms.uMood.value = moodKey === 'moonlight' ? 2.0 : (moodKey === 'sunset' ? 1.0 : 0.0);
    }
    if (isPublic || isSanctuary) {
      if (this.waterTex) {
        this.waterTex.offset.x = Math.sin(this.time * 0.38) * 0.095 + this.time * 0.032;
        this.waterTex.offset.y = Math.cos(this.time * 0.30) * 0.095 + this.time * 0.026;
      }
      if (this.waterTex2) {
        this.waterTex2.offset.x = -this.time * 0.035 + Math.cos(this.time * 0.44) * 0.085;
        this.waterTex2.offset.y = this.time * 0.042 + Math.sin(this.time * 0.36) * 0.085;
      }
      if (this.waterMesh) {
        this.waterMesh.material.opacity = isUnderwater ? 0.62 : 0.54;
        if (isPublic && this.activeMiracle === 'bluetears') {
          this.waterMesh.material.color.set('#46e6dc');
          if (this.waterMesh.material.emissive) this.waterMesh.material.emissive.set('#126c82');
        } else if (moodKey === 'sunset') {
          this.waterMesh.material.color.set('#38a8c4');
          if (this.waterMesh.material.emissive) this.waterMesh.material.emissive.set('#126c82');
        } else if (moodKey === 'moonlight') {
          this.waterMesh.material.color.set('#0c3454');
          if (this.waterMesh.material.emissive) this.waterMesh.material.emissive.set('#041529');
        } else {
          this.waterMesh.material.color.set('#2eb4d0');
          if (this.waterMesh.material.emissive) this.waterMesh.material.emissive.set('#126c82');
        }

        // 16,641개 수면 정점 파동 연산을 ~45Hz 간격으로 스로틀링하여 찰랑이는 시각 품질은 그대로 유지하면서 프레임 속도를 대폭 향상!
        this._waterWaveStepAcc = (this._waterWaveStepAcc || 0) + dt;
        const inTransitionGrace = this._waterTransitionGraceFrames > 0;
        if (inTransitionGrace) {
          this._waterTransitionGraceFrames--;
        }
        const shouldStepWaterVerts = !inTransitionGrace && (!this._waterWaveInitialized || this._waterWaveStepAcc >= 0.022);
        const wPos = this.waterMesh.geometry.attributes.position;
        const wNorm = this.waterMesh.geometry.attributes.normal;
        if (shouldStepWaterVerts && wPos && wNorm && this._waterVertMeta && this._waterVertMeta.length >= wPos.count * 9) {
          this._waterWaveStepAcc = 0;
          this._waterWaveInitialized = true;
          const t1 = this.time * 1.95;
          const t2 = this.time * 1.55;
          const t3 = this.time * 2.65;
          const t4 = this.time * 2.25;
          const tShoal = this.time * 2.40;
          const posArr = wPos.array;
          const normArr = wNorm.array;
          const meta = this._waterVertMeta;
          const shoalOff = isSanctuary ? 5 : 3;
          const blendOff = isSanctuary ? 6 : 4;
          for (let i = 0, m = 0, p = 1; i < wPos.count; i++, m += 9, p += 3) {
            const wx = meta[m];
            const wz = meta[m + 1];
            const blend = meta[m + blendOff];
            const shoalAmp = meta[m + shoalOff] * 0.92;

            const a1 = wx * 0.20 + wz * 0.10 + t1;
            const a2 = wz * 0.24 - wx * 0.12 - t2;
            const a3 = wx * 0.44 - wz * 0.34 + t3;
            const a4 = wz * 0.48 + wx * 0.32 - t4;
            const aShoal = meta[m + 2] + tShoal;

            const h =
              Math.sin(a1) * 0.190 +
              Math.cos(a2) * 0.155 +
              Math.sin(a3) * 0.084 +
              Math.cos(a4) * 0.068 +
              Math.sin(aShoal) * shoalAmp;
            posArr[p] = h * blend;

            const c1 = Math.cos(a1) * 0.190;
            const s2 = -Math.sin(a2) * 0.155;
            const c3 = Math.cos(a3) * 0.084;
            const s4 = -Math.sin(a4) * 0.068;
            const cShoal = Math.cos(aShoal) * shoalAmp;
            const slopeGain = blend * 2.55;
            const dhx = (c1 * 0.20 - s2 * 0.12 + c3 * 0.44 + s4 * 0.32 + cShoal * meta[m + 7]) * slopeGain;
            const dhz = (c1 * 0.10 + s2 * 0.24 - c3 * 0.34 + s4 * 0.48 + cShoal * meta[m + 8]) * slopeGain;
            const invLen = 1.0 / Math.sqrt(dhx * dhx + 1.0 + dhz * dhz);
            normArr[p - 1] = -dhx * invLen;
            normArr[p] = invLen;
            normArr[p + 1] = -dhz * invLen;
          }
          wPos.needsUpdate = true;
          wNorm.needsUpdate = true;
        }
      }
    }
    if (this.surfaceDepthVeilMesh && this.surfaceDepthVeilMat) {
      this.surfaceDepthVeilMesh.visible = Boolean(!isUnderwater && isPublic);
      if (!isUnderwater && isPublic) {
        if (moodKey === 'sunset') {
          this.surfaceDepthVeilMat.color.set('#b4eaf2');
          this.surfaceDepthVeilMat.opacity = 0.72;
        } else if (moodKey === 'moonlight') {
          this.surfaceDepthVeilMat.color.set('#081e38');
          this.surfaceDepthVeilMat.opacity = 0.88;
        } else {
          this.surfaceDepthVeilMat.color.set('#c4f8f5');
          this.surfaceDepthVeilMat.opacity = 0.70;
        }
      }
    }
    if (this.waterSubMesh) {
      this.waterSubMesh.position.y = this.WATER_LEVEL - 0.02 + Math.sin(this.time * 1.75) * 0.038;
      this.waterSubMesh.material.color.set(moodKey === 'moonlight' ? '#3b729c' : '#d8fcff');
      this.waterSubMesh.material.opacity = (isUnderwater ? 0.28 : 0.22) + Math.sin(this.time * 1.95) * 0.035;
    }
    if (this.sunWindowMesh) {
      this.sunWindowMesh.visible = Boolean(isUnderwater);
      if (isUnderwater) {
        this.sunWindowMesh.position.set(
          px + Math.sin(this.time * 1.3) * 0.65,
          this.WATER_LEVEL - 0.035 + Math.cos(this.time * 1.6) * 0.025,
          pz + Math.cos(this.time * 1.1) * 0.65
        );
        this.sunWindowMesh.rotation.z = this.time * 0.055 + Math.sin(this.time * 0.90) * 0.07;
        const winScaleX = 1.0 + Math.sin(this.time * 1.35) * 0.06;
        const winScaleY = 1.0 + Math.cos(this.time * 1.55) * 0.06;
        this.sunWindowMesh.scale.set(winScaleX, winScaleY, 1);
        const baseWinOp = moodKey === 'moonlight' ? 0.26 : moodKey === 'sunset' ? 0.32 : 0.38;
        this.sunWindowMesh.material.opacity = baseWinOp + Math.sin(this.time * 1.6) * 0.04;
      }
    }
    if (this.causticTex) {
      this.causticTex.offset.x = this.time * 0.015 + Math.sin(this.time * 0.31) * 0.028;
      this.causticTex.offset.y = -this.time * 0.012 + Math.cos(this.time * 0.27) * 0.028;
    }
    if (this.causticTex2) {
      this.causticTex2.offset.x = -this.time * 0.013 + Math.cos(this.time * 0.25) * 0.024;
      this.causticTex2.offset.y = this.time * 0.016 + Math.sin(this.time * 0.22) * 0.024;
    }
    // 물속은 물론 물 바깥(해변·수면 위·빙하섬)에서도 맑은 수면 너머로 해저 햇빛 윤슬 그물망이 자연스럽게 비쳐 보이도록 상시 표시!
    if (this.causticFloorMesh && this.causticFloorMat) {
      this.causticFloorMesh.visible = Boolean(isPublic);
      if (isPublic) {
        const cBase = isUnderwater
          ? (moodKey === 'moonlight' ? 0.19 : moodKey === 'sunset' ? 0.26 : 0.34)
          : (moodKey === 'moonlight' ? 0.14 : moodKey === 'sunset' ? 0.18 : 0.22);
        this.causticFloorMat.opacity = cBase + Math.sin(this.time * 1.1) * 0.026;
      }
    }
    if (this.causticFloorMesh2 && this.causticFloorMat2) {
      this.causticFloorMesh2.visible = Boolean(isPublic);
      if (isPublic) {
        const cBase2 = isUnderwater
          ? (moodKey === 'moonlight' ? 0.12 : moodKey === 'sunset' ? 0.16 : 0.21)
          : (moodKey === 'moonlight' ? 0.09 : moodKey === 'sunset' ? 0.12 : 0.14);
        this.causticFloorMat2.opacity = cBase2 + Math.cos(this.time * 0.95 + 0.8) * 0.020;
      }
    }

    // 3. 물과 해변의 경계를 자연스럽게 이어주는 젖은 모래 윤기 띠 & 3겹 레이스 거품 해안 파도! (물 밖 공개 바다일 때만)
    let wetSandPulse = 0;
    const showShoreSurf = Boolean(!isUnderwater && isPublic);
    if (this.foamRing) {
      this.foamRing.visible = showShoreSurf;
    }
    if (this.shoreWaves && this.shoreWaves.length > 0 && !showShoreSurf) {
      for (let i = 0; i < this.shoreWaves.length; i++) {
        this.shoreWaves[i].mesh.visible = false;
      }
    }
    if (showShoreSurf) {
      if (this.shoreWaveTex) {
        this.shoreWaveTex.offset.x = Math.sin(this.time * 0.24) * 0.05 + this.time * 0.010;
      }
      if (this.foamRing) {
        const s = 1.001 + Math.sin(this.time * 1.22) * 0.005;
        this.foamRing.scale.set(s, 1, s);
        this.foamRing.position.y = 0.008 + Math.max(0, 1.0 - s) * 4.5;
        if (this.activeMiracle === 'bluetears') {
          this.foamRing.material.color.setHex(0x00f5d4);
          this.foamRing.material.opacity = 0.56 + Math.sin(this.time * 2.6) * 0.12;
        } else {
          this.foamRing.material.color.setHex(0xf8feff);
          this.foamRing.material.opacity = 0.24 + Math.sin(this.time * 1.22) * 0.06;
        }
      }
      if (this.shoreWaves && this.shoreWaves.length > 0) {
        for (let i = 0; i < this.shoreWaves.length; i++) {
          const sw = this.shoreWaves[i];
          sw.mesh.visible = true;
          const u = ((this.time + sw.phase) % sw.period) / sw.period;
          let radialScale;
          let alpha;
          // 실제 해변 파도 호흡: 잔잔한 밀려 올라옴(Run-up) -> 백사장 끝 머무름(Crest Hold) -> 모래에 스며들며 쓸려 내려감(Backwash)
          if (u < 0.46) {
            const k = u / 0.46;
            const easeOut = 1 - Math.pow(1 - k, 2.35);
            radialScale = 1.032 - easeOut * 0.064;
            alpha = Math.sin(Math.min(1, k * 1.45) * Math.PI * 0.5) * sw.maxOp;
          } else if (u < 0.56) {
            const k = (u - 0.46) / 0.10;
            radialScale = 0.968 + k * 0.004;
            alpha = (1 - k * 0.08) * sw.maxOp;
            if (i === 0) wetSandPulse = Math.max(wetSandPulse, 0.6 + k * 0.4);
          } else {
            const k = (u - 0.56) / 0.44;
            const easeIn = Math.pow(k, 1.25);
            radialScale = 0.972 + easeIn * 0.050;
            alpha = Math.pow(1 - k, 1.55) * sw.maxOp * 0.90;
            if (i === 0) wetSandPulse = Math.max(wetSandPulse, 1 - k);
          }
          sw.mesh.scale.set(radialScale, 1, radialScale);
          sw.mesh.rotation.y = Math.sin(this.time * 0.28 + sw.idx * 1.9) * 0.012;
          // 모래 경사면을 타고 올라올 때 지형 높이 위로 부드럽게 따라 올라가 클리핑 절단선이 절대 생기지 않게 함
          const slopeLift = Math.max(0, 1.0 - radialScale) * 5.2;
          sw.mesh.position.y = 0.012 + slopeLift;
          if (this.activeMiracle === 'bluetears') {
            sw.mat.color.setHex(0x38f9d7);
            sw.mat.opacity = Math.min(0.86, alpha * 1.15);
          } else {
            sw.mat.color.setHex(sw.idx === 0 ? 0xffffff : 0xf0fcff);
            sw.mat.opacity = alpha;
          }
        }
      }
    }
    if (this.wetShoreSheenRing && this.wetShoreSheenMat) {
      this.wetShoreSheenRing.visible = showShoreSurf;
      if (showShoreSurf) {
        if (this.activeMiracle === 'bluetears') {
          this.wetShoreSheenMat.color.set('#56f7df');
        } else if (moodKey === 'sunset') {
          this.wetShoreSheenMat.color.set('#ffd8c4');
        } else if (moodKey === 'moonlight') {
          this.wetShoreSheenMat.color.set('#a8d4f5');
        } else {
          this.wetShoreSheenMat.color.set('#eefaff');
        }
        this.wetShoreSheenMat.opacity = 0.14 + wetSandPulse * 0.10 + Math.sin(this.time * 0.95) * 0.02;
      }
    }

    // 4. 해변에 떨어뜨린 조개장식(메시지 조개 반짝임 & 읽힌 조개 파도 씻김 소멸!) & 내 아지트 꾸미기 소품 통통 안착 애니메이션
    let anyShellWashed = false;
    for (let i = this.droppedShells.length - 1; i >= 0; i--) {
      const ds = this.droppedShells[i];
      if (ds.popTimer > 0) {
        ds.popTimer = Math.max(0, ds.popTimer - dt);
        const p = 1 - ds.popTimer / 0.28;
        const bounce = p < 0.7 ? (0.25 + (p / 0.7) * 0.90) : (1.15 - ((p - 0.7) / 0.3) * 0.15);
        ds.mesh.scale.setScalar(bounce);
      }

      if (ds.onIceberg && this.getIcebergSurfaceY) {
        const surfY = this.getIcebergSurfaceY(ds.x, ds.z);
        if (surfY !== null) {
          ds.baseY = surfY + 0.014 + (ds.stackLift || 0);
          ds.y = ds.baseY;
          if (!Number.isFinite(ds.washTimer) && ds.mesh) {
            ds.mesh.position.y = ds.baseY;
          }
        }
      }

      if (ds.msgAura && ds.msgAura.userData && ds.msgAura.userData.noteOrb) {
        ds.msgAura.userData.noteOrb.position.y = 0.38 + Math.sin(this.time * 2.4 + i) * 0.035;
        ds.msgAura.userData.noteOrb.rotation.y += dt * 1.4;
      }

      // 작성 후 24시간이 지난 조개편지는 파도에 스르르 씻겨 자동 삭제됨
      if (!ds.isNatural && !ds.isSeedVisitor && ds.expiresAt && !Number.isFinite(ds.washTimer)) {
        if (Date.now() >= ds.expiresAt) {
          ds.washTimer = 2.8;
        }
      }

      if (Number.isFinite(ds.washTimer)) {
        ds.washTimer -= dt;
        if (ds.washTimer <= 0) {
          if (ds.mesh && this.droppedShellGroup) {
            this.droppedShellGroup.remove(ds.mesh);
          }
          this.droppedShells.splice(i, 1);
          anyShellWashed = true;
          if (window.oceanApp && typeof window.oceanApp.onShellWashedAway === 'function') {
            window.oceanApp.onShellWashedAway(ds);
          }
          continue;
        }
        const u = 1 - Math.max(0, ds.washTimer / 2.8);
        if (ds.washRing) {
          ds.washRing.visible = true;
          const ws = 1.0 + u * 2.4;
          ds.washRing.scale.set(ws, ws, 1);
          ds.washRing.material.opacity = Math.sin(u * Math.PI) * 0.76;
        }
        const shrink = Math.max(0.08, 1 - u * 0.88);
        ds.mesh.scale.setScalar(shrink);
        ds.mesh.position.y = (ds.baseY || ds.y) - u * 0.03;
      }
    }
    if (anyShellWashed) {
      this._saveBeachShells();
    }
    if (window.oceanApp && Array.isArray(window.oceanApp._neighborCheerShellMeshes)) {
      const cheerMeshes = window.oceanApp._neighborCheerShellMeshes;
      for (let idx = 0; idx < cheerMeshes.length; idx++) {
        const cm = cheerMeshes[idx];
        if (!cm) continue;
        if (cm.userData && cm.userData.popTimer > 0) {
          cm.userData.popTimer = Math.max(0, cm.userData.popTimer - dt);
          const p = 1 - cm.userData.popTimer / 0.55;
          const bounce = p < 0.7 ? (0.25 + (p / 0.7) * 0.90) : (1.15 - ((p - 0.7) / 0.3) * 0.15);
          cm.scale.setScalar(bounce);
        }
        const aura = (cm.userData && cm.userData.msgAura) || cm.msgAura;
        if (aura && aura.userData && aura.userData.noteOrb) {
          aura.userData.noteOrb.position.y = 0.38 + Math.sin(this.time * 2.4 + idx) * 0.035;
          aura.userData.noteOrb.rotation.y += dt * 1.4;
        }
      }
    }
    const activeDecorSpace = this.activeSpace === 'public' ? 'public' : 'my_sanctuary';
    const activeDecors = activeDecorSpace === 'public' ? this.placedMainBeachDecors : this.placedSanctuaryDecors;
    if (activeDecors && activeDecors.length > 0) {
      const glideRate = Math.min(1, dt * 16.5);
      const rotRate = Math.min(1, dt * 14.0);
      for (let i = 0; i < activeDecors.length; i++) {
        const pd = activeDecors[i];
        if (!pd || !pd.mesh) continue;
        if (pd.popTimer > 0) {
          pd.popTimer = Math.max(0, pd.popTimer - dt);
          const p = 1 - pd.popTimer / 0.30;
          const bounce = p < 0.72 ? (0.25 + (p / 0.72) * 0.88) : (1.13 - ((p - 0.72) / 0.28) * 0.13);
          pd.mesh.scale.setScalar(bounce);
        }
        const tx = Number.isFinite(pd.targetX) ? pd.targetX : pd.x;
        const tz = Number.isFinite(pd.targetZ) ? pd.targetZ : pd.z;
        const hoverLift = pd._isDragging ? 0.045 : 0.0;
        const dx = tx - pd.x;
        const dz = tz - pd.z;
        let movedOrRotated = false;
        if (dx * dx + dz * dz > 0.000004 || pd._isDragging || Math.abs(pd.mesh.position.y - (pd.y + hoverLift)) > 0.001) {
          pd.x += dx * glideRate;
          pd.z += dz * glideRate;
          const gy = Math.max(0.03, this._getRealmGroundHeight(activeDecorSpace, pd.x, pd.z));
          pd.y = (pd.kindId === 'campfire_main' || pd.kindId === 'sparkler_bucket') ? gy : (gy + 0.015);
          const desiredY = pd.y + hoverLift;
          pd.mesh.position.set(
            pd.x,
            pd.mesh.position.y + (desiredY - pd.mesh.position.y) * glideRate,
            pd.z
          );
          movedOrRotated = true;
        }
        if (Number.isFinite(pd.targetRotY)) {
          const curR = pd.mesh.rotation.y;
          let diffR = pd.targetRotY - curR;
          if (Math.abs(diffR) > 0.0004) {
            pd.mesh.rotation.y = curR + diffR * rotRate;
            movedOrRotated = true;
          } else {
            pd.mesh.rotation.y = pd.targetRotY;
          }
          pd.rotY = pd.mesh.rotation.y;
        }
        if (movedOrRotated) {
          if (pd.kindId === 'campfire_main') {
            this.moveHotSpringLounge(pd.x, pd.z, pd.mesh.rotation.y, hoverLift);
          } else if (pd.kindId === 'sparkler_bucket') {
            this.moveSparklerBucket(pd.x, pd.z, pd.mesh.rotation.y, hoverLift);
          } else if (activeDecorSpace === 'public' && this.getSanctuaryRestDescriptor(pd)) {
            this.refreshMainBeachSeats();
          }
        }
      }
    }

    if (this._sanctRingState) {
      const rs = this._sanctRingState;
      const isPublicSpace = this.activeSpace === 'public';
      const inEditableBeach = this.activeSpace === 'my_sanctuary' || isPublicSpace;
      const activeRingMesh = isPublicSpace ? this.mainBeachPlacementRing : this.sanctuaryPlacementRing;
      const activeRingMat = isPublicSpace ? this.mainBeachPlacementRingMat : this.sanctuaryPlacementRingMat;
      const inactiveRingMesh = isPublicSpace ? this.sanctuaryPlacementRing : this.mainBeachPlacementRing;
      if (inactiveRingMesh) inactiveRingMesh.visible = false;
      const targetOp = (inEditableBeach && rs.active)
        ? (rs.dragging ? 0.86 : 0.56 + Math.sin(this.time * 3.0) * 0.08)
        : 0.0;
      rs.opacity += (targetOp - rs.opacity) * Math.min(1, dt * 13.0);
      if (activeRingMesh && activeRingMat) {
        if (rs.opacity > 0.015) {
          activeRingMesh.visible = true;
          const moveAlpha = Math.min(1, dt * 18.0);
          activeRingMesh.position.x += (rs.x - activeRingMesh.position.x) * moveAlpha;
          activeRingMesh.position.y = rs.y;
          activeRingMesh.position.z += (rs.z - activeRingMesh.position.z) * moveAlpha;
          const pulse = rs.dragging ? (1.04 + Math.sin(this.time * 4.2) * 0.03) : (0.96 + Math.sin(this.time * 2.8) * 0.025);
          const targetScale = (rs.radius || 1.0) * pulse;
          const curScale = activeRingMesh.scale.x || 1.0;
          const nextScale = curScale + (targetScale - curScale) * Math.min(1, dt * 14.0);
          activeRingMesh.scale.set(nextScale, 1, nextScale);
          activeRingMat.opacity = rs.opacity;
        } else {
          activeRingMesh.visible = false;
          activeRingMat.opacity = 0;
        }
      }
    }

    if (this.iceberg && this.iceberg.group && isPublic) {
      const bob = Math.sin(this.time * 1.15) * 0.08;
      this.iceberg.bobOffset = bob;
      this.iceberg.group.position.y = bob;

      if (this.beachTowel && this.beachTowel.active && this.beachTowel.onIceberg && this.getIcebergSurfaceY) {
        const ty = this.getIcebergSurfaceY(this.beachTowel.x, this.beachTowel.z);
        if (ty !== null) {
          this.beachTowel.y = ty;
          if (this.beachTowel.group) this.beachTowel.group.position.y = ty + 0.015;
        }
      }

      if (this.iceberg.xmasStarTopper) {
        this.iceberg.xmasStarTopper.rotation.y = Math.sin(this.time * 1.1) * 0.14;
        this.iceberg.xmasStarTopper.rotation.z = Math.sin(this.time * 2.2) * 0.06;
        const starScale = 1.0 + Math.sin(this.time * 3.2) * 0.05;
        this.iceberg.xmasStarTopper.scale.setScalar(starScale);
      }
      if (Array.isArray(this.iceberg.xmasLights) && this.iceberg.xmasLights.length > 0) {
        for (let i = 0; i < this.iceberg.xmasLights.length; i++) {
          const light = this.iceberg.xmasLights[i];
          const tw = 0.5 + 0.5 * Math.sin(this.time * 4.2 + light.phase);
          if (light.halo) {
            const hScale = (light.baseScale || 0.38) * (0.78 + tw * 0.46);
            light.halo.scale.set(hScale, hScale, 1);
          }
          if (light.mat) {
            light.mat.opacity = 0.62 + tw * 0.36;
          }
          if (light.mesh) {
            const cPulse = 0.90 + tw * 0.22;
            light.mesh.scale.set(0.85 * cPulse, 1.25 * cPulse, 0.85 * cPulse);
          }
        }
      }
    }

    // 5. 연산호·말미잘·부채산호 & 해초류: 메트로놈 같은 규칙 진동을 없애고, 바닷속 해류 너울(진행파 + 불규칙 잔물결 호흡)을 따라 자연스럽게 물결침!
    {
      const THREE = window.THREE;
      let hasFrustum = false;
      if (camera && THREE) {
        if (!this._floraFrustum) {
          this._floraFrustum = new THREE.Frustum();
          this._floraProjMat = new THREE.Matrix4();
          this._floraSphere = new THREE.Sphere();
        }
        camera.updateMatrixWorld();
        this._floraProjMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this._floraFrustum.setFromProjectionMatrix(this._floraProjMat);
        hasFrustum = true;
      }
      const swellT = this.time * 0.62;
      const gustGlobal = 0.78 + 0.28 * Math.sin(this.time * 0.29) + 0.16 * Math.sin(this.time * 0.71 + 1.3);
      const targetVisDist = hasSubmergedFocus ? 148 : 64;
      this._smoothFloraVisDist = (this._smoothFloraVisDist === undefined)
        ? targetVisDist
        : (this._smoothFloraVisDist + (targetVisDist - this._smoothFloraVisDist) * Math.min(1, dt * 3.5));
      const visDistSq = this._smoothFloraVisDist * this._smoothFloraVisDist;
      let floraRevealedCount = 0;
      for (let i = 0; i < this.seaweeds.length; i++) {
        const sw = this.seaweeds[i];
        if ((sw.spaceId || 'public') !== this.activeSpace) continue;
        const dx = sw.x - px;
        const dz = sw.z - pz;
        const d2 = dx * dx + dz * dz;
        if (sw.root) {
          let shouldVis = d2 <= visDistSq;
          if (shouldVis && hasFrustum) {
            this._floraSphere.center.set(sw.x, (sw.root.position ? sw.root.position.y : -4.0) + 1.1, sw.z);
            this._floraSphere.radius = 3.6;
            shouldVis = this._floraFrustum.intersectsSphere(this._floraSphere);
          }
          if (shouldVis && !sw.root.visible) {
            if (floraRevealedCount < 8) {
              floraRevealedCount++;
            } else {
              shouldVis = false;
            }
          }
          if (sw.root.visible !== shouldVis) sw.root.visible = shouldVis;
          if (!shouldVis) continue;
        }
        if (d2 > 50 * 50) continue;
        const spatialLag = sw.x * 0.085 + sw.z * 0.062;
        const localRate = sw.speed * (0.68 + ((i * 7) % 9) * 0.07);
        const w1 = this.time * localRate + sw.phase + spatialLag;
        if (d2 < 32 * 32) {
          const surge = gustGlobal * (0.76 + 0.28 * Math.sin(swellT * 0.75 + spatialLag * 0.6 + sw.phase * 0.4));
          const driftZ = Math.sin(swellT + spatialLag) * 0.055;
          const driftX = Math.cos(swellT * 0.83 - spatialLag * 0.8) * 0.038;
          sw.group.rotation.z = driftZ + (Math.sin(w1) * 0.115 + Math.sin(w1 * 1.73 + 1.1) * 0.042) * surge;
          sw.group.rotation.x = driftX + (Math.cos(w1 * 0.81 + 0.4) * 0.072 + Math.sin(w1 * 1.41) * 0.028) * surge;
        } else {
          sw.group.rotation.z = Math.sin(w1) * 0.12;
          sw.group.rotation.x = Math.cos(w1 * 0.8) * 0.075;
        }
      }
      for (let i = 0; i < this.kelpRibbons.length; i++) {
        const kp = this.kelpRibbons[i];
        if ((kp.spaceId || 'public') !== this.activeSpace) continue;
        const dx = kp.x - px;
        const dz = kp.z - pz;
        const d2 = dx * dx + dz * dz;
        if (kp.root) {
          let shouldVis = d2 <= visDistSq;
          if (shouldVis && hasFrustum) {
            this._floraSphere.center.set(kp.x, (kp.root.position ? kp.root.position.y : -5.0) + 1.8, kp.z);
            this._floraSphere.radius = 4.4;
            shouldVis = this._floraFrustum.intersectsSphere(this._floraSphere);
          }
          if (shouldVis && !kp.root.visible) {
            if (floraRevealedCount < 8) {
              floraRevealedCount++;
            } else {
              shouldVis = false;
            }
          }
          if (kp.root.visible !== shouldVis) kp.root.visible = shouldVis;
          if (!shouldVis) continue;
        }
        if (d2 > 52 * 52) continue;
        const spatialLag = kp.x * 0.075 + kp.z * 0.055;
        const localSpeed = kp.speed * (0.64 + ((i * 5) % 7) * 0.085);
        const baseT = this.time * localSpeed + kp.phase + spatialLag;
        const kelpGust = gustGlobal * (0.74 + 0.32 * Math.sin(swellT * 0.68 + spatialLag * 0.5));
        const currentLeanZ = Math.sin(swellT * 0.9 + spatialLag) * 0.07;
        const currentLeanX = Math.cos(swellT * 0.76 - spatialLag) * 0.048;
        for (let s = 0; s < kp.stalks.length; s++) {
          const st = kp.stalks[s];
          const w = baseT + st.offset;
          const flutter = d2 < 34 * 34 ? Math.sin(w * 1.87 + s) * 0.045 : 0;
          st.seg1.rotation.z = currentLeanZ * 0.6 + (Math.sin(w) * 0.13 + flutter * 0.5) * kelpGust;
          st.seg1.rotation.x = currentLeanX * 0.6 + Math.cos(w * 0.77) * 0.08 * kelpGust;
          st.seg2.rotation.z = currentLeanZ * 0.9 + (Math.sin(w - 0.92) * 0.20 + flutter * 0.8) * kelpGust;
          st.seg2.rotation.x = currentLeanX * 0.9 + Math.cos(w * 0.77 - 0.92) * 0.115 * kelpGust;
          st.seg3.rotation.z = currentLeanZ * 1.15 + (Math.sin(w - 1.85) * 0.27 + flutter * 1.15) * kelpGust;
          st.seg3.rotation.x = currentLeanX * 1.15 + Math.cos(w * 0.77 - 1.85) * 0.145 * kelpGust;
        }
      }
    }

    if (this.reefStarlightPlankton) {
      this.reefStarlightPlankton.visible = Boolean(isPublic);
      if (isPublic) {
        this.reefStarlightPlankton.rotation.y = this.time * 0.015;
        this.reefStarlightPlankton.position.y = Math.sin(this.time * 0.9) * 0.18;
        this.reefStarlightPlankton.material.opacity = isUnderwater
          ? (0.74 + Math.sin(this.time * 1.8) * 0.10)
          : 0.34;
      }
    }

    // 5-1. 메인 모래섬 해변 바닷바람에 살랑이는 갯그령 풀포기 & 해저 모래 은신 연기 고리 업데이트
    if (isPublic && !isUnderwater && this.beachSwayFloras && this.beachSwayFloras.length > 0) {
      for (let i = 0; i < this.beachSwayFloras.length; i++) {
        const bf = this.beachSwayFloras[i];
        bf.group.rotation.z = Math.sin(this.time * 1.45 + bf.phase) * 0.085;
        bf.group.rotation.x = Math.cos(this.time * 1.15 + bf.phase) * 0.055;
      }
    }
    if (this.sandPuffRings && this.sandPuffRings.length > 0) {
      for (let i = this.sandPuffRings.length - 1; i >= 0; i--) {
        const sp = this.sandPuffRings[i];
        sp.age += dt;
        if (sp.age >= sp.maxLife) {
          if (this.publicSpaceGroup) this.publicSpaceGroup.remove(sp.mesh);
          sp.mat.dispose();
          this.sandPuffRings.splice(i, 1);
          continue;
        }
        const u = sp.age / sp.maxLife;
        const sc = 0.65 + u * 2.25;
        sp.mesh.scale.set(sc, 1, sc);
        sp.mesh.position.y += dt * 0.18;
        sp.mat.opacity = (1 - u) * 0.52;
      }
    }

    // 6. 공개 바다 물속 햇살 커튼(물 안팎 모두 수면 너머로 표시!) & 부유 플랑크톤 & 수중 기포
    const showPublicSubFX = Boolean(isUnderwater && isPublic);
    const showGodRays = Boolean(isPublic);
    const baseRayOp = isUnderwater
      ? (moodKey === 'moonlight' ? 0.048 : moodKey === 'sunset' ? 0.064 : 0.078)
      : (moodKey === 'moonlight' ? 0.042 : moodKey === 'sunset' ? 0.058 : 0.072);
    for (const r of this.godRays) {
      r.mesh.visible = showGodRays;
      if (showGodRays) {
        r.mesh.rotation.y = r.phase + this.time * 0.042;
        r.mesh.material.opacity = baseRayOp + Math.sin(this.time * 0.78 + r.phase) * 0.018;
      }
    }

    if (this.marineSnow) {
      this.marineSnow.visible = showPublicSubFX;
      if (showPublicSubFX) {
        this.marineSnow.rotation.y = this.time * 0.012;
        this.marineSnow.position.y = Math.sin(this.time * 0.55) * 0.22;
      }
    }

    if (this.ambientBubbles) {
      this.ambientBubbles.visible = showPublicSubFX;
      if (showPublicSubFX) {
        const pos = this.ambientBubbles.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let py = pos.getY(i) + dt * 0.68;
          if (py > -0.22) {
            py = -25.5 - Math.random() * 2.0;
          }
          pos.setY(i, py);
        }
        pos.needsUpdate = true;
      }
    }

    // 바닷속(31.5, 32.5) 순수 자연 해저 버블 샘 기포 애니메이션
    if (this.underwaterBubbleSpring && isPublic) {
      const ubs = this.underwaterBubbleSpring;
      const uDx = ubs.x - px;
      const uDz = ubs.z - pz;
      const uDistSq = uDx * uDx + uDz * uDz;
      if (ubs.light) {
        ubs.light.visible = true;
        if (hasSubmergedFocus && uDistSq <= 36 * 36) {
          ubs.light.intensity = 0.42 + Math.sin(this.time * 2.2) * 0.06;
        } else {
          ubs.light.intensity = 0;
        }
      }
      if (uDistSq <= 62 * 62 && ubs.bubbles) {
        const uPos = ubs.bubbles.geometry.attributes.position;
        const vents = ubs.ventOffsets || [{ x: 0, z: 0 }];
        for (let i = 0; i < uPos.count; i++) {
          let py = uPos.getY(i) + dt * (0.78 + (i % 3) * 0.22);
          let bx = uPos.getX(i) + Math.sin(this.time * 2.1 + i) * 0.004;
          if (py > -0.22) {
            const v = vents[i % vents.length];
            bx = ubs.x + v.x + (Math.random() - 0.5) * 0.34;
            py = ubs.y + 0.12;
            uPos.setZ(i, ubs.z + v.z + (Math.random() - 0.5) * 0.34);
          }
          uPos.setX(i, bx);
          uPos.setY(i, py);
        }
        uPos.needsUpdate = true;
        if (ubs.causticCone) {
          ubs.causticCone.rotation.y = this.time * 0.08;
          ubs.causticCone.material.opacity = 0.08 + Math.sin(this.time * 1.5) * 0.025;
        }
      }
    } else if (this.underwaterBubbleSpring && this.underwaterBubbleSpring.light) {
      this.underwaterBubbleSpring.light.visible = true;
      this.underwaterBubbleSpring.light.intensity = 0;
    }

    // 메인 해변(9.2, 2.2) 모닥불 & 통나무·조개방석 라운지 불꽃·불티 애니메이션
    if (this.hotSpring && isPublic) {
      const hs = this.hotSpring;
      const devCampfireOn = this._isMochiCampfireFeatureOn();
      if (devCampfireOn) {
        if (hs.fireBoostTimer > 0) hs.fireBoostTimer = Math.max(0, hs.fireBoostTimer - dt);
        if (hs.feverModeTimer > 0) hs.feverModeTimer = Math.max(0, hs.feverModeTimer - dt);
      } else {
        hs.fireBoostTimer = 0;
        hs.feverModeTimer = 0;
      }
      if (hs.selectedSeatRing && hs.selectedSeatRing.visible) {
        const pulse = 1.0 + Math.sin(this.time * 3.4) * 0.06;
        hs.selectedSeatRing.scale.set(pulse, 1, pulse);
      }
      const hDx = hs.x - px;
      const hDz = hs.z - pz;
      const hDistSq = hDx * hDx + hDz * hDz;
      const feverActive = devCampfireOn && hs.feverModeTimer > 0;
      const boostActive = devCampfireOn && hs.fireBoostTimer > 0;
      const flameBoostMult = feverActive ? 1.65 : (boostActive ? 1.35 : 1.0);
      if (hs.warmLight) {
        hs.warmLight.visible = true;
        if (!isUnderwater && hDistSq <= 42 * 42) {
          const baseWarmInt = (moodKey === 'moonlight' ? 1.95 : 1.12) * (feverActive ? 1.25 : (boostActive ? 1.14 : 1.0));
          hs.warmLight.distance = moodKey === 'moonlight' ? 22 : 16;
          hs.warmLight.intensity = baseWarmInt + Math.sin(this.time * 8.5) * 0.14 + Math.cos(this.time * 13.2) * 0.08;
        } else {
          hs.warmLight.intensity = 0;
        }
      }
      if (hDistSq <= 58 * 58) {
        const hPos = hs.bubbles.geometry.attributes.position;
        for (let i = 0; i < hPos.count; i++) {
          let py = hPos.getY(i) + dt * (0.58 + (i % 3) * 0.18) * (feverActive ? 1.35 : (boostActive ? 1.18 : 1.0));
          let bx = hPos.getX(i) + Math.sin(this.time * 3.2 + i) * 0.005;
          let bz = hPos.getZ(i) + Math.cos(this.time * 2.7 + i) * 0.005;
          if (py > hs.y + 2.65) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * 0.58;
            bx = hs.x + Math.cos(a) * r;
            py = hs.y + 0.18;
            bz = hs.z + Math.sin(a) * r;
          }
          hPos.setX(i, bx);
          hPos.setY(i, py);
          hPos.setZ(i, bz);
        }
        hPos.needsUpdate = true;

        if (hs.flameLayers) {
          const flameWScale = 1 + (flameBoostMult - 1) * 0.45;
          for (let i = 0; i < hs.flameLayers.length; i++) {
            const fl = hs.flameLayers[i];
            const w = this.time * fl.speed + fl.phase;
            const bSx = fl.baseSx || 1.0;
            const bSy = fl.baseSy || 1.0;
            const bSz = fl.baseSz || 1.0;
            if (fl.isSmoke) {
              // 상단 연기 아지랑이: 위로 부드럽게 피어오르며 좌우로 하늘거림
              const smokeCycle = (this.time * 0.55 + fl.phase) % 1.0;
              fl.mesh.position.y = fl.baseY + smokeCycle * 0.42;
              fl.mesh.position.x = fl.baseX + Math.sin(w * 0.7) * 0.06;
              fl.mesh.position.z = fl.baseZ + Math.cos(w * 0.6) * 0.06;
              const sExpand = 0.85 + smokeCycle * 0.45;
              fl.mesh.scale.set(bSx * sExpand, bSy * (0.9 + Math.sin(w) * 0.12), bSz * sExpand);
              fl.mesh.rotation.y = (fl.baseRotY || 0) + Math.sin(w * 0.4) * 0.25;
              fl.mesh.rotation.z = (fl.baseTiltZ || 0) + Math.sin(w * 0.8) * 0.08;
            } else {
              const sy = bSy * (0.88 + Math.sin(w) * 0.18 + Math.cos(w * 1.85) * 0.08) * flameBoostMult;
              const sx = bSx * (0.92 + Math.cos(w * 0.9) * 0.09) * flameWScale;
              const sz = bSz * (0.92 + Math.sin(w * 1.05) * 0.09) * flameWScale;
              fl.mesh.scale.set(sx, sy, sz);
              fl.mesh.rotation.y = (fl.baseRotY || 0) + Math.sin(w * 0.65) * 0.22;
              fl.mesh.rotation.z = (fl.baseTiltZ || 0) + Math.sin(w * 1.15) * 0.10;
              fl.mesh.rotation.x = Math.cos(w * 0.95) * 0.08;
              fl.mesh.position.x = fl.baseX + Math.sin(w * 0.95) * 0.022;
              fl.mesh.position.z = fl.baseZ + Math.cos(w * 1.15) * 0.022;
            }
          }
        }
        if (hs.poolDisk) {
          hs.poolDisk.rotation.y = this.time * 0.12;
        }
        if (hs.coreGem) {
          hs.coreGem.rotation.y += dt * 1.4;
          hs.coreGem.position.y = 1.32 + Math.sin(this.time * 3.6) * 0.045;
        }
        if (this.sparklerBucket && Array.isArray(this.sparklerBucket.tipOrbs)) {
          for (let i = 0; i < this.sparklerBucket.tipOrbs.length; i++) {
            const orb = this.sparklerBucket.tipOrbs[i];
            const tw = 0.78 + Math.sin(this.time * 7.5 + orb.phase) * 0.28;
            orb.halo.scale.setScalar(tw);
            orb.halo.rotation.y = this.time * 2.4 + orb.phase;
            orb.mat.opacity = 0.62 + Math.sin(this.time * 9.0 + orb.phase) * 0.26;
          }
          if (this.sparklerBucket.glowRingMat) {
            this.sparklerBucket.glowRingMat.opacity = 0.44 + Math.sin(this.time * 3.2) * 0.16;
          }
        }
      }

      if (hs.rainbowActive || feverActive) {
        // 4명 이상 또는 직화구이 잭팟 피버 타임: 오로라 무지갯빛 광채
        const fireWave = 0.5 + 0.5 * Math.sin(this.time * 1.2);
        const auroraHue = feverActive
          ? ((this.time * 0.24) % 1.0)
          : ((0.08 + Math.sin(this.time * 0.45) * 0.06 + 1.0) % 1.0);
        hs.poolGlowMat.color.setHSL(feverActive ? auroraHue : 0.09, 0.95, 0.64);
        hs.poolGlowMat.emissive.setHSL(feverActive ? auroraHue : (0.05 + fireWave * 0.04), 0.92, 0.46);
        hs.coreGem.material.emissive.setHSL(auroraHue, 0.90, 0.55);
        hs.warmLight.color.setHSL(feverActive ? auroraHue : (0.08 + fireWave * 0.04), 0.92, 0.72);
        hs.bubbles.material.color.setHSL((feverActive ? auroraHue : (0.10 + this.time * 0.08)) % 1.0, 0.85, 0.78);
        if (hs.auroraHalo) {
          hs.auroraHalo.visible = true;
          hs.auroraHalo.rotation.y = -this.time * 0.14;
          hs.auroraHaloMat.color.setHSL(feverActive ? auroraHue : (0.11 + Math.sin(this.time * 0.7) * 0.05), 0.88, 0.76);
          hs.auroraHaloMat.opacity = 0.34 + Math.sin(this.time * 2.2) * 0.08;
          const hsScale = 0.96 + Math.sin(this.time * 1.6) * 0.05;
          hs.auroraHalo.scale.set(hsScale, 1, hsScale);
        }
        hs._wasFeverGlow = feverActive;
      } else if (hs._wasFeverGlow) {
        hs._wasFeverGlow = false;
        hs.poolGlowMat.color.set('#ff9b42');
        hs.poolGlowMat.emissive.set('#ff5412');
        hs.coreGem.material.emissive.set('#ff922b');
        hs.warmLight.color.set('#ff9248');
        hs.bubbles.material.color.setHex(0xffd166);
        if (hs.auroraHalo) hs.auroraHalo.visible = false;
      }
    } else if (this.hotSpring && this.hotSpring.warmLight) {
      this.hotSpring.warmLight.visible = true;
      this.hotSpring.warmLight.intensity = 0;
    }

    // 나만의 작은 해변 아지트(독립 개인 공간) 잔파도 애니메이션
    if (this.sanctuary && this.activeSpace === 'my_sanctuary') {
      const sc = this.sanctuary;
      if (this.shoreWaveTex) {
        this.shoreWaveTex.offset.x = Math.sin(this.time * 0.24) * 0.05 + this.time * 0.010;
      }
      if (sc.coveFoamRing) {
        sc.coveFoamRing.visible = !isUnderwater;
        if (!isUnderwater) {
          const fs = 0.985 + Math.sin(this.time * 1.25) * 0.022;
          sc.coveFoamRing.scale.set(fs, 1, fs);
          sc.coveFoamRing.material.opacity = 0.60 + Math.sin(this.time * 1.25) * 0.12;
        }
      }
      if (sc.coveWaveRing) {
        sc.coveWaveRing.visible = !isUnderwater;
        if (!isUnderwater) {
          const u = (this.time % 6.2) / 6.2;
          const rScale = u < 0.56 ? (1.10 - (u / 0.56) * 0.16) : (0.94 + ((u - 0.56) / 0.44) * 0.10);
          sc.coveWaveRing.scale.set(rScale, 1, rScale);
          sc.coveWaveRing.material.opacity = Math.sin(u * Math.PI) * 0.62;
        }
      }
      if (sc.coveCausticRing && sc.coveCausticMat) {
        const cBase = isUnderwater
          ? (moodKey === 'moonlight' ? 0.20 : moodKey === 'sunset' ? 0.27 : 0.35)
          : (moodKey === 'moonlight' ? 0.14 : moodKey === 'sunset' ? 0.19 : 0.24);
        sc.coveCausticMat.opacity = cBase + Math.sin(this.time * 1.1) * 0.026;
      }
      if (sc.coveCausticRing2 && sc.coveCausticMat2) {
        const cBase2 = isUnderwater
          ? (moodKey === 'moonlight' ? 0.13 : moodKey === 'sunset' ? 0.17 : 0.22)
          : (moodKey === 'moonlight' ? 0.09 : moodKey === 'sunset' ? 0.12 : 0.15);
        sc.coveCausticMat2.opacity = cBase2 + Math.cos(this.time * 0.95 + 0.8) * 0.020;
      }
    }

    // 공개 바다 및 심해(빛의 바다 포함) 반짝이는 수집 보물(영롱·에메랄드 바다유리·무지개자개·별모래) 회전 및 자동 재생성
    if (this.activeSpace !== 'my_sanctuary') {
      for (let i = 0; i < this.treasureNodes.length; i++) {
        const tn = this.treasureNodes[i];
        const tnSpace = tn.spaceId || 'public';
        if (!tn.active) {
          tn.respawnTimer -= dt;
          if (tn.respawnTimer <= 0) {
            this._placeTreasureNodeRandomly(tn);
            tn.active = true;
            tn.group.visible = true;
          }
          continue;
        }
        if (tnSpace !== this.activeSpace) continue;
        const dx = tn.x - px;
        const dz = tn.z - pz;
        if (dx * dx + dz * dz > 68 * 68) continue;
        tn.mesh.rotation.y += dt * (tn.preferDeepSea ? 1.85 : 1.5);
        tn.mesh.position.y = 0.22 + Math.sin(this.time * 2.4 + tn.phase) * (tn.hoverOffset > 0 ? 0.14 : 0.06);
      }

      if (isPublic) {
        this._updateMiracles(dt);
        this._updateDalsuMerchant(dt, px, pz);
      }

      if (isPublic) for (const prop of this.interactiveProps) {
        if (prop.rewardCooldown > 0) {
          prop.rewardCooldown = Math.max(0, prop.rewardCooldown - dt);
        }
        if (prop.type === 'chest' && prop.group) {
          const shouldHide = prop.rewardCooldown > 0 && prop.openTimer <= 0;
          prop.group.visible = !shouldHide;
        }
        if (prop.chestHalo) {
          const ready = prop.rewardCooldown <= 0;
          prop.chestHalo.visible = ready;
          if (ready) {
            const hs = 1.0 + Math.sin(this.time * 2.5) * 0.09;
            prop.chestHalo.scale.set(hs, hs, 1);
            prop.chestHalo.material.opacity = 0.52 + Math.sin(this.time * 2.5) * 0.14;
          }
        }
        const defaultClosedRot = prop.type === 'clam' ? -0.25 : -0.85;
        if (prop.openTimer > 0) {
          prop.openTimer -= dt;
          const targetRot = prop.type === 'clam' ? -1.05 : -1.35;
          prop.topPivot.rotation.x += (targetRot - prop.topPivot.rotation.x) * Math.min(1, dt * 6);
          if (prop.pearl) {
            prop.pearl.position.y = 0.30 + Math.sin(this.time * 5) * 0.05;
          }
        } else if (Math.abs(prop.topPivot.rotation.x - defaultClosedRot) > 0.005) {
          prop.topPivot.rotation.x += (defaultClosedRot - prop.topPivot.rotation.x) * Math.min(1, dt * 3);
        }
      }
    }

    // 수면 경계 동심원 파문 & 예고 없이 찾아오는 잔잔한 자연의 숨결(수면 여우비 · 달빛 별똥별)
    this._updateCrossingAndNatureFX(dt, isUnderwater, px, pz);
  }

  // =====================================================================
  // 수면 경계 잠수 감각 동심원 물결 & 자연의 숨결 (수면 여우비 · 달빛 별똥별)
  // =====================================================================
  _buildCrossingAndNatureFX() {
    const THREE = window.THREE;

    // 1. 잠수·부상 시 수면에 부드럽게 번져 나가는 이중 굴절 동심원 물결 (풀링 9개)
    this._crossingRippleTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let py = 0; py < h; py++) {
        const ny = (py - cy) / cy;
        for (let px = 0; px < w; px++) {
          const nx = (px - cx) / cx;
          const r = Math.sqrt(nx * nx + ny * ny);
          const o = (py * w + px) * 4;
          if (r > 0.99 || r < 0.18) {
            data[o + 3] = 0;
            continue;
          }
          const outerCrest = Math.exp(-Math.pow((r - 0.80) / 0.075, 2.0));
          const innerCrest = Math.exp(-Math.pow((r - 0.54) / 0.095, 2.0)) * 0.58;
          const softSheen = Math.exp(-Math.pow((r - 0.68) / 0.20, 2.0)) * 0.20;
          const a = Math.min(1, outerCrest * 0.88 + innerCrest + softSheen);
          data[o] = 224;
          data[o + 1] = 251;
          data[o + 2] = 255;
          data[o + 3] = Math.round(a * 242);
        }
      }
      ctx.putImageData(img, 0, 0);
    });

    this.crossingRippleGroup = new THREE.Group();
    this.scene.add(this.crossingRippleGroup);
    this.surfaceCrossingRipples = [];
    const crossGeo = new THREE.PlaneGeometry(2.0, 2.0);
    crossGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this._crossingRippleTex,
        color: new THREE.Color('#e6fcff'),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(crossGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.crossingRippleGroup.add(mesh);
      this.surfaceCrossingRipples.push({
        mesh,
        mat,
        active: false,
        delay: 0,
        age: 0,
        duration: 0.76,
        startScale: 0.45,
        endScale: 3.4,
        maxOp: 0.55
      });
    }

    // 2. 수면 여우비(Sunshower): 가느다란 햇살 빗줄기 + 해수면 위 수백 개의 작은 물방울 동심원 파문(220슬롯 단일 배치 메시)
    this.sunshowerGroup = new THREE.Group();
    this.sunshowerGroup.visible = false;
    this.scene.add(this.sunshowerGroup);

    const streakCount = 220;
    const streakPositions = new Float32Array(streakCount * 6);
    const streakColors = new Float32Array(streakCount * 6);
    this._sunshowerDrops = [];
    for (let i = 0; i < streakCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * 36.0;
      const ox = Math.cos(ang) * rad;
      const oz = Math.sin(ang) * rad;
      const y = 0.4 + Math.random() * 15.5;
      const len = 0.72 + Math.random() * 0.56;
      const speed = 13.5 + Math.random() * 4.5;
      this._sunshowerDrops.push({ ox, oz, y, len, speed });

      const v0 = i * 6;
      streakColors[v0] = 0.72;
      streakColors[v0 + 1] = 0.90;
      streakColors[v0 + 2] = 0.98;
      streakColors[v0 + 3] = 0.98;
      streakColors[v0 + 4] = 0.99;
      streakColors[v0 + 5] = 1.00;
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    streakGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));
    this.sunshowerStreakMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      color: new THREE.Color('#eefbff'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.sunshowerStreaks = new THREE.LineSegments(streakGeo, this.sunshowerStreakMat);
    this.sunshowerStreaks.frustumCulled = false;
    this.sunshowerGroup.add(this.sunshowerStreaks);

    // 4x4(16단계) 생애주기 알파 아틀라스: 물방울이 해수면에 닿아 동심원 파문으로 퍼지며 스르르 녹아 사라지는 과정
    this._raindropAtlasTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const grid = 4;
      const cell = w / grid;
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let step = 0; step < 16; step++) {
        if (step === 15) continue; // 15번 셀은 완전 투명(비활성 슬롯용)
        const uLife = (step + 0.5) / 15.0; // 0.033 ~ 1.0
        const envAlpha = Math.sin(Math.pow(uLife, 0.78) * Math.PI);
        const colX = (step % grid) * cell;
        const rowY = Math.floor(step / grid) * cell;
        const half = cell * 0.5;
        const ringWidth = 0.085 + uLife * 0.055;

        for (let ly = 0; ly < cell; ly++) {
          const ny = (ly + 0.5 - half) / half;
          for (let lx = 0; lx < cell; lx++) {
            const nx = (lx + 0.5 - half) / half;
            const r = Math.sqrt(nx * nx + ny * ny);
            if (r > 0.96) continue;
            const mainRing = Math.exp(-Math.pow((r - 0.76) / ringWidth, 2.0));
            const innerEcho = uLife < 0.72
              ? Math.exp(-Math.pow((r - 0.42) / (ringWidth * 1.15), 2.0)) * 0.48 * (1 - uLife)
              : 0;
            const centerDrop = uLife < 0.22
              ? Math.exp(-r * r * 18.0) * (1 - uLife / 0.22) * 0.65
              : 0;
            const a = Math.min(1, (mainRing * 0.92 + innerEcho + centerDrop) * envAlpha);
            if (a <= 0.004) continue;
            const px = colX + lx;
            const py = rowY + ly;
            const o = (py * w + px) * 4;
            data[o] = 230;
            data[o + 1] = 252;
            data[o + 2] = 255;
            data[o + 3] = Math.round(a * 238);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { anisotropy: 2 });

    const rippleSlotCount = 220;
    const rPosArr = new Float32Array(rippleSlotCount * 12);
    const rUvArr = new Float32Array(rippleSlotCount * 8);
    const rIndices = new Uint16Array(rippleSlotCount * 6);
    this._raindropRippleSlots = [];

    for (let i = 0; i < rippleSlotCount; i++) {
      const vi = i * 4;
      const ii = i * 6;
      rIndices[ii] = vi;
      rIndices[ii + 1] = vi + 1;
      rIndices[ii + 2] = vi + 2;
      rIndices[ii + 3] = vi;
      rIndices[ii + 4] = vi + 2;
      rIndices[ii + 5] = vi + 3;

      this._raindropRippleSlots.push({
        active: false,
        x: 0,
        z: 0,
        age: Math.random() * 0.85,
        life: 0.65 + Math.random() * 0.45,
        maxRadius: 0.18 + Math.random() * 0.26
      });
    }

    const rainRippleGeo = new THREE.BufferGeometry();
    rainRippleGeo.setAttribute('position', new THREE.BufferAttribute(rPosArr, 3));
    rainRippleGeo.setAttribute('uv', new THREE.BufferAttribute(rUvArr, 2));
    rainRippleGeo.setIndex(new THREE.BufferAttribute(rIndices, 1));

    this.sunshowerRipplesMat = new THREE.MeshBasicMaterial({
      map: this._raindropAtlasTex,
      color: new THREE.Color('#eefcff'),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sunshowerRipplesMesh = new THREE.Mesh(rainRippleGeo, this.sunshowerRipplesMat);
    this.sunshowerRipplesMesh.frustumCulled = false;
    this.sunshowerRipplesMesh.renderOrder = 2;
    this.sunshowerGroup.add(this.sunshowerRipplesMesh);

    this.sunshowerState = {
      active: false,
      intensity: 0,
      elapsed: 0,
      duration: 28.0,
      fadeInSec: 4.8,
      fadeOutSec: 5.8,
      nextTimer: 32.0 + Math.random() * 28.0
    };

    // 3. 달빛 별똥별(Shooting Stars): 밤하늘·노을 하늘을 우아한 곡선으로 스쳐 지나가는 유성 풀(4개)
    this._shootingStarTailTex = window.Game.createBakedTexture(256, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const halfH = h * 0.5;
      for (let py = 0; py < h; py++) {
        const ny = (py + 0.5 - halfH) / halfH;
        const cross = Math.exp(-ny * ny * 8.2);
        for (let px = 0; px < w; px++) {
          const u = px / (w - 1); // 0 = 꼬리 끝, 1 = 유성 머리
          const along = Math.pow(u, 2.55) * (1.0 - Math.pow(Math.max(0, (u - 0.94) / 0.06), 2.0) * 0.35);
          const a = Math.min(1, cross * along);
          const o = (py * w + px) * 4;
          data[o] = Math.round(192 + u * 63);
          data[o + 1] = Math.round(234 + u * 20);
          data[o + 2] = 255;
          data[o + 3] = Math.round(a * 246);
        }
      }
      ctx.putImageData(img, 0, 0);
    });

    this._shootingStarHeadTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, w * 0.48);
      rg.addColorStop(0.00, 'rgba(255, 254, 245, 0.98)');
      rg.addColorStop(0.24, 'rgba(218, 244, 255, 0.62)');
      rg.addColorStop(0.58, 'rgba(156, 214, 255, 0.16)');
      rg.addColorStop(1.00, 'rgba(156, 214, 255, 0.00)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    });

    this.shootingStarPool = [];
    const segCount = 15;
    for (let s = 0; s < 4; s++) {
      const vertCount = (segCount + 1) * 2;
      const posArr = new Float32Array(vertCount * 3);
      const uvArr = new Float32Array(vertCount * 2);
      const idxArr = new Uint16Array(segCount * 6);
      for (let k = 0; k <= segCount; k++) {
        const u = k / segCount;
        uvArr[k * 4] = u;
        uvArr[k * 4 + 1] = 0;
        uvArr[k * 4 + 2] = u;
        uvArr[k * 4 + 3] = 1;
        if (k < segCount) {
          const b = k * 2;
          const o = k * 6;
          idxArr[o] = b;
          idxArr[o + 1] = b + 1;
          idxArr[o + 2] = b + 2;
          idxArr[o + 3] = b + 1;
          idxArr[o + 4] = b + 3;
          idxArr[o + 5] = b + 2;
        }
      }
      const tailGeo = new THREE.BufferGeometry();
      tailGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      tailGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      tailGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));

      const tailMat = new THREE.MeshBasicMaterial({
        map: this._shootingStarTailTex,
        color: new THREE.Color('#eef8ff'),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
      });
      const tailMesh = new THREE.Mesh(tailGeo, tailMat);
      tailMesh.visible = false;
      tailMesh.frustumCulled = false;

      const headMat = new THREE.MeshBasicMaterial({
        map: this._shootingStarHeadTex,
        color: new THREE.Color('#fffdf2'),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
      });
      const headMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), headMat);
      headMesh.visible = false;
      headMesh.frustumCulled = false;

      if (this.skySceneryGroup) {
        this.skySceneryGroup.add(tailMesh);
        this.skySceneryGroup.add(headMesh);
      }

      this.shootingStarPool.push({
        active: false,
        segCount,
        tailMesh,
        tailMat,
        headMesh,
        headMat,
        age: 0,
        duration: 1.45,
        az0: 0,
        el0: 0.65,
        dAz: 0.42,
        dEl: -0.22,
        tailArc: 0.24,
        radius: 164
      });
    }
    this._shootingStarNextTimer = 8.5 + Math.random() * 8.0;

    // 4. 네이티브 해상도 원형 별빛 파티클 260개 + 반짝이는 십자 일등성 42개 (픽셀 번짐 없이 또렷하고 영롱한 밤하늘 별무리)
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starR = 178.0;
    for (let i = 0; i < starCount; i++) {
      const az = ((i * 137.508) % 360) * (Math.PI / 180);
      const el = 0.08 + ((i * 53 + 17) % 100) / 100 * 1.18;
      const ce = Math.cos(el);
      starPos[i * 3] = Math.sin(az) * ce * starR;
      starPos[i * 3 + 1] = Math.sin(el) * starR;
      starPos[i * 3 + 2] = Math.cos(az) * ce * starR;
      if (i % 5 === 0) {
        starCol[i * 3] = 1.00; starCol[i * 3 + 1] = 0.96; starCol[i * 3 + 2] = 0.86;
      } else if (i % 3 === 0) {
        starCol[i * 3] = 0.78; starCol[i * 3 + 1] = 0.95; starCol[i * 3 + 2] = 1.00;
      } else {
        starCol[i * 3] = 0.92; starCol[i * 3 + 1] = 0.96; starCol[i * 3 + 2] = 1.00;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    this.nightSkyStarsMat = new THREE.PointsMaterial({
      size: 2.35,
      map: this._shootingStarHeadTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.nightSkyStars = new THREE.Points(starGeo, this.nightSkyStarsMat);
    this.nightSkyStars.frustumCulled = false;
    this.nightSkyStars.visible = false;
    if (this.skySceneryGroup) {
      this.skySceneryGroup.add(this.nightSkyStars);
    }

    this._crossStarTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.44);
      rg.addColorStop(0.00, 'rgba(255, 255, 255, 1.0)');
      rg.addColorStop(0.22, 'rgba(218, 246, 255, 0.65)');
      rg.addColorStop(0.55, 'rgba(170, 224, 255, 0.16)');
      rg.addColorStop(1.00, 'rgba(170, 224, 255, 0.0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // 십자 다이아몬드 광선 (가로·세로 빛살)
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.translate(cx, cy);
        if (k === 1) ctx.rotate(Math.PI * 0.5);
        ctx.scale(1.0, 0.13);
        const sg = ctx.createRadialGradient(0, 0, 1, 0, 0, w * 0.48);
        sg.addColorStop(0.00, 'rgba(255, 255, 255, 0.98)');
        sg.addColorStop(0.45, 'rgba(210, 245, 255, 0.48)');
        sg.addColorStop(1.00, 'rgba(210, 245, 255, 0.0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });

    const crossCount = 42;
    const crossPos = new Float32Array(crossCount * 3);
    const crossCol = new Float32Array(crossCount * 3);
    const crossR = 176.5;
    for (let i = 0; i < crossCount; i++) {
      const az = ((i * 83.4 + 29) % 360) * (Math.PI / 180);
      const el = 0.14 + ((i * 37 + 11) % 88) / 100 * 1.05;
      const ce = Math.cos(el);
      crossPos[i * 3] = Math.sin(az) * ce * crossR;
      crossPos[i * 3 + 1] = Math.sin(el) * crossR;
      crossPos[i * 3 + 2] = Math.cos(az) * ce * crossR;
      if (i % 3 === 0) {
        crossCol[i * 3] = 0.78; crossCol[i * 3 + 1] = 0.97; crossCol[i * 3 + 2] = 1.00;
      } else if (i % 4 === 0) {
        crossCol[i * 3] = 1.00; crossCol[i * 3 + 1] = 0.94; crossCol[i * 3 + 2] = 0.82;
      } else {
        crossCol[i * 3] = 0.94; crossCol[i * 3 + 1] = 0.97; crossCol[i * 3 + 2] = 1.00;
      }
    }
    const crossStarGeo = new THREE.BufferGeometry();
    crossStarGeo.setAttribute('position', new THREE.BufferAttribute(crossPos, 3));
    crossStarGeo.setAttribute('color', new THREE.BufferAttribute(crossCol, 3));
    this.nightCrossStarsMat = new THREE.PointsMaterial({
      size: 5.4,
      map: this._crossStarTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.nightCrossStars = new THREE.Points(crossStarGeo, this.nightCrossStarsMat);
    this.nightCrossStars.frustumCulled = false;
    this.nightCrossStars.visible = false;
    if (this.skySceneryGroup) {
      this.skySceneryGroup.add(this.nightCrossStars);
    }
  }

  spawnSurfaceCrossingRipples(x = 0, z = 0, enteringUnderwater = true) {
    if (!Array.isArray(this.surfaceCrossingRipples) || this.surfaceCrossingRipples.length === 0) return;
    if (this.activeSpace !== 'public' && this.activeSpace !== 'my_sanctuary') return;

    let rx = Number(x) || 0;
    let rz = Number(z) || 0;
    const minWaterR = this.activeSpace === 'my_sanctuary' ? 10.3 : 19.65;
    const r = Math.hypot(rx, rz);
    if (r < minWaterR) {
      const ang = r > 0.05 ? Math.atan2(rz, rx) : Math.PI * 0.5;
      rx = Math.cos(ang) * minWaterR;
      rz = Math.sin(ang) * minWaterR;
    }

    const ringSpecs = [
      { delay: 0.00, dur: 0.70, s0: 0.42, s1: enteringUnderwater ? 2.55 : 2.35, maxOp: enteringUnderwater ? 0.60 : 0.52 },
      { delay: 0.11, dur: 0.78, s0: 0.50, s1: enteringUnderwater ? 3.35 : 3.05, maxOp: enteringUnderwater ? 0.48 : 0.42 },
      { delay: 0.23, dur: 0.86, s0: 0.58, s1: enteringUnderwater ? 4.10 : 3.70, maxOp: enteringUnderwater ? 0.36 : 0.32 }
    ];

    let cursor = 0;
    for (let k = 0; k < ringSpecs.length; k++) {
      let slot = null;
      while (cursor < this.surfaceCrossingRipples.length) {
        const cand = this.surfaceCrossingRipples[cursor++];
        if (!cand.active) {
          slot = cand;
          break;
        }
      }
      if (!slot) slot = this.surfaceCrossingRipples[k % this.surfaceCrossingRipples.length];
      const sp = ringSpecs[k];
      slot.active = true;
      slot.delay = sp.delay;
      slot.age = 0;
      slot.duration = sp.dur;
      slot.startScale = sp.s0;
      slot.endScale = sp.s1;
      slot.maxOp = sp.maxOp;
      slot.mesh.position.set(rx, this.WATER_LEVEL + 0.038, rz);
      slot.mesh.scale.set(sp.s0, 1, sp.s0);
      slot.mat.opacity = 0;
      slot.mesh.visible = sp.delay <= 0.001;
    }
  }

  triggerSunshower(durationSec = 26.0, immediateWarmup = false) {
    if (!this.sunshowerState) return;
    const dur = Math.max(10.0, Number(durationSec) || 26.0);
    this.sunshowerState.active = true;
    this.sunshowerState.duration = dur;
    this.sunshowerState.elapsed = immediateWarmup ? Math.min(this.sunshowerState.fadeInSec, dur * 0.35) : 0.0;
    if (immediateWarmup) {
      this.sunshowerState.intensity = 1.0;
    }
    if (this.sunshowerGroup) {
      this.sunshowerGroup.visible = true;
    }
  }

  stopSunshower() {
    if (!this.sunshowerState) return;
    this.sunshowerState.active = false;
    this.sunshowerState.intensity = 0;
    this.sunshowerState.elapsed = 0;
    if (this.sunshowerGroup) this.sunshowerGroup.visible = false;
  }

  spawnShootingStar(opts = {}) {
    if (!Array.isArray(this.shootingStarPool) || this.shootingStarPool.length === 0) return null;
    let slot = this.shootingStarPool.find(s => !s.active) || this.shootingStarPool[0];
    const optAz = typeof opts.azimuth === 'number' ? opts.azimuth : opts.azStart;
    const optEl = typeof opts.elevation === 'number' ? opts.elevation : opts.elevStart;
    const optDAz = typeof opts.deltaAzimuth === 'number' ? opts.deltaAzimuth : opts.azDelta;
    const optDEl = typeof opts.deltaElevation === 'number'
      ? opts.deltaElevation
      : (typeof opts.elevEnd === 'number' && typeof optEl === 'number' ? (opts.elevEnd - optEl) : undefined);

    const baseAz = typeof optAz === 'number'
      ? optAz
      : (Math.PI + (Math.random() - 0.5) * Math.PI * 1.85);
    const baseEl = typeof optEl === 'number'
      ? optEl
      : (0.24 + Math.random() * 0.28);
    const dirSign = (typeof opts.dir === 'number' ? opts.dir : (Math.random() > 0.5 ? 1 : -1));

    slot.active = true;
    slot.duration = typeof opts.duration === 'number' ? opts.duration : (1.45 + Math.random() * 0.45);
    slot.age = typeof opts.initialProgress === 'number'
      ? Math.max(0, Math.min(0.95, opts.initialProgress)) * slot.duration
      : 0;
    slot.az0 = baseAz;
    slot.el0 = baseEl;
    slot.dAz = typeof optDAz === 'number' ? optDAz : dirSign * (0.34 + Math.random() * 0.18);
    slot.dEl = typeof optDEl === 'number' ? optDEl : -(0.12 + Math.random() * 0.09);
    slot.tailArc = 0.26 + Math.random() * 0.08;
    slot.tailMesh.visible = true;
    slot.headMesh.visible = true;
    return slot;
  }

  _pickSunshowerWaterPoint(px, pz, isSanctuary) {
    const minWaterR = isSanctuary ? 10.4 : 19.8;
    const maxWaterR = isSanctuary ? 46.0 : 88.0;
    for (let tries = 0; tries < 5; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 1.4 + Math.sqrt(Math.random()) * 32.0;
      const rx = px + Math.cos(ang) * dist;
      const rz = pz + Math.sin(ang) * dist;
      const worldR = Math.hypot(rx, rz);
      if (worldR >= minWaterR && worldR <= maxWaterR) {
        return { x: rx, z: rz };
      }
    }
    const fallbackAng = Math.atan2(pz, px) + (Math.random() - 0.5) * 1.4;
    const fallbackR = minWaterR + 1.5 + Math.random() * 14.0;
    return {
      x: Math.cos(fallbackAng) * fallbackR,
      z: Math.sin(fallbackAng) * fallbackR
    };
  }

  _updateCrossingAndNatureFX(dt, isUnderwater, px, pz) {
    const isPublic = this.activeSpace === 'public';
    const isSanctuary = this.activeSpace === 'my_sanctuary';
    const hasOpenWater = isPublic || isSanctuary;
    const moodKey = this.currentMoodId || 'day';

    // 1. 잠수·부상 수면 동심원 물결 업데이트
    if (this.surfaceCrossingRipples && this.surfaceCrossingRipples.length > 0) {
      for (let i = 0; i < this.surfaceCrossingRipples.length; i++) {
        const rp = this.surfaceCrossingRipples[i];
        if (!rp.active) continue;
        if (rp.delay > 0) {
          rp.delay -= dt;
          if (rp.delay > 0) continue;
          rp.mesh.visible = hasOpenWater;
        }
        rp.age += dt;
        const p = rp.age / Math.max(0.1, rp.duration);
        if (p >= 1.0 || !hasOpenWater) {
          rp.active = false;
          rp.mesh.visible = false;
          rp.mat.opacity = 0;
          continue;
        }
        const easeOut = 1 - Math.pow(1 - p, 2.6);
        const sc = rp.startScale + (rp.endScale - rp.startScale) * easeOut;
        rp.mesh.scale.set(sc, 1, sc);
        if (moodKey === 'sunset') rp.mat.color.set('#ffe6d2');
        else if (moodKey === 'moonlight') rp.mat.color.set('#c6e7ff');
        else rp.mat.color.set('#e8fdff');
        rp.mat.opacity = Math.sin(p * Math.PI) * rp.maxOp;
      }
    }

    // 2. 예고 없이 찾아오는 수면 여우비(낮·노을 시간대) 자연 호흡 및 물방울 파문 220개 업데이트
    const ss = this.sunshowerState;
    if (ss) {
      const canHaveSunshower = hasOpenWater && (moodKey === 'day' || moodKey === 'sunset') && !this.activeMiracle;
      if (!ss.active) {
        if (canHaveSunshower) {
          ss.nextTimer -= dt;
          if (ss.nextTimer <= 0) {
            this.triggerSunshower(24.0 + Math.random() * 10.0, false);
            ss.nextTimer = 68.0 + Math.random() * 48.0;
          }
        }
        ss.intensity = Math.max(0, ss.intensity - dt * 0.25);
      } else {
        if (!hasOpenWater || moodKey === 'moonlight') {
          // 달빛 밤으로 바뀌거나 실내 수중 명소로 들어가면 부드럽게 여우비를 거둠
          ss.elapsed = Math.max(ss.elapsed, ss.duration - ss.fadeOutSec);
        }
        ss.elapsed += dt;
        if (ss.elapsed >= ss.duration) {
          ss.active = false;
          ss.intensity = 0;
          ss.elapsed = 0;
        } else if (ss.elapsed < ss.fadeInSec) {
          const u = Math.max(0, Math.min(1, ss.elapsed / ss.fadeInSec));
          ss.intensity = u * u * (3 - 2 * u);
        } else if (ss.elapsed > ss.duration - ss.fadeOutSec) {
          const u = Math.max(0, Math.min(1, (ss.duration - ss.elapsed) / ss.fadeOutSec));
          ss.intensity = u * u * (3 - 2 * u);
        } else {
          ss.intensity = 1.0;
        }
      }

      const activeRainVis = hasOpenWater && ss.intensity > 0.003;
      if (this.sunshowerGroup) {
        this.sunshowerGroup.visible = activeRainVis;
      }

      if (activeRainVis) {
        // 2-A) 물 밖 시점: 햇살·노을빛을 머금은 가느다란 대각선 여우비 빗줄기
        if (this.sunshowerStreaks && this.sunshowerStreakMat) {
          const showStreaks = !isUnderwater;
          this.sunshowerStreaks.visible = showStreaks;
          if (showStreaks) {
            this.sunshowerStreakMat.color.set(moodKey === 'sunset' ? '#ffe5cf' : '#eafbff');
            this.sunshowerStreakMat.opacity = ss.intensity * 0.28;
            const posAttr = this.sunshowerStreaks.geometry.attributes.position;
            const pArr = posAttr.array;
            const windSlantX = 0.09;
            const windSlantZ = 0.04;
            for (let i = 0; i < this._sunshowerDrops.length; i++) {
              const d = this._sunshowerDrops[i];
              d.y -= dt * d.speed;
              if (d.y < 0.05) {
                d.y = 13.5 + Math.random() * 3.5;
                const ang = Math.random() * Math.PI * 2;
                const rad = Math.sqrt(Math.random()) * 35.0;
                d.ox = Math.cos(ang) * rad;
                d.oz = Math.sin(ang) * rad;
              }
              const wx = px + d.ox;
              const wz = pz + d.oz;
              const o = i * 6;
              pArr[o] = wx + windSlantX * d.len;
              pArr[o + 1] = d.y + d.len;
              pArr[o + 2] = wz + windSlantZ * d.len;
              pArr[o + 3] = wx;
              pArr[o + 4] = d.y;
              pArr[o + 5] = wz;
            }
            posAttr.needsUpdate = true;
          }
        }

        // 2-B) 해수면 위 수백 개(220개)의 작은 물방울 동심원 파문 업데이트
        if (this.sunshowerRipplesMesh && this.sunshowerRipplesMat) {
          this.sunshowerRipplesMesh.visible = true;
          this.sunshowerRipplesMat.color.set(moodKey === 'sunset' ? '#ffe9d6' : '#eefdff');
          this.sunshowerRipplesMat.opacity = ss.intensity * (isUnderwater ? 0.36 : 0.68);

          const posAttr = this.sunshowerRipplesMesh.geometry.attributes.position;
          const uvAttr = this.sunshowerRipplesMesh.geometry.attributes.uv;
          const pArr = posAttr.array;
          const uArr = uvAttr.array;
          const wy = this.WATER_LEVEL + (isUnderwater ? -0.025 : 0.034);

          for (let i = 0; i < this._raindropRippleSlots.length; i++) {
            const slot = this._raindropRippleSlots[i];
            slot.age += dt;
            if (!slot.active || slot.age >= slot.life) {
              if (Math.random() <= ss.intensity * 0.96 + 0.04) {
                const pt = this._pickSunshowerWaterPoint(px, pz, isSanctuary);
                slot.active = true;
                slot.x = pt.x;
                slot.z = pt.z;
                slot.age = 0;
                slot.life = 0.62 + Math.random() * 0.48;
                slot.maxRadius = 0.16 + Math.random() * 0.28;
              } else {
                slot.active = false;
                slot.age = 0;
              }
            }

            const vo = i * 12;
            const uo = i * 8;
            if (!slot.active) {
              for (let k = 0; k < 12; k += 3) {
                pArr[vo + k] = 0;
                pArr[vo + k + 1] = -999;
                pArr[vo + k + 2] = 0;
              }
              continue;
            }

            const prog = Math.min(0.999, slot.age / slot.life);
            const easeR = 1 - Math.pow(1 - prog, 2.3);
            const rad = 0.045 + slot.maxRadius * easeR;

            pArr[vo] = slot.x - rad;
            pArr[vo + 1] = wy;
            pArr[vo + 2] = slot.z - rad;

            pArr[vo + 3] = slot.x + rad;
            pArr[vo + 4] = wy;
            pArr[vo + 5] = slot.z - rad;

            pArr[vo + 6] = slot.x + rad;
            pArr[vo + 7] = wy;
            pArr[vo + 8] = slot.z + rad;

            pArr[vo + 9] = slot.x - rad;
            pArr[vo + 10] = wy;
            pArr[vo + 11] = slot.z + rad;

            const step = Math.min(14, Math.floor(prog * 15));
            const u0 = (step % 4) * 0.25 + 0.004;
            const u1 = u0 + 0.242;
            // DataTexture(flipY = true) 기준 상단 행(row=0)이 v=[0.75..1.0]에 대응
            const row = Math.floor(step / 4);
            const vTop = 1.0 - row * 0.25 - 0.004;
            const vBot = vTop - 0.242;

            uArr[uo] = u0;
            uArr[uo + 1] = vBot;
            uArr[uo + 2] = u1;
            uArr[uo + 3] = vBot;
            uArr[uo + 4] = u1;
            uArr[uo + 5] = vTop;
            uArr[uo + 6] = u0;
            uArr[uo + 7] = vTop;
          }
          posAttr.needsUpdate = true;
          uvAttr.needsUpdate = true;
        }
      }
    }

    // 3. 달빛 밤하늘(및 늦은 노을 하늘) 별빛·십자 일등성 및 잔잔히 스치는 별똥별 업데이트
    const isStarrySky = hasOpenWater && !isUnderwater && (moodKey === 'moonlight' || moodKey === 'sunset');
    if (this.nightSkyStars && this.nightSkyStarsMat) {
      const targetStarOp = (!hasOpenWater || isUnderwater)
        ? 0
        : (moodKey === 'moonlight' ? 0.98 : (moodKey === 'sunset' ? 0.24 : 0));
      this.nightSkyStarsMat.opacity += (targetStarOp - this.nightSkyStarsMat.opacity) * Math.min(1, dt * 2.4);
      this.nightSkyStars.visible = this.nightSkyStarsMat.opacity > 0.01;
    }
    if (this.nightCrossStars && this.nightCrossStarsMat) {
      const shimmer = 0.94 + Math.sin(this.time * 2.1) * 0.06;
      const targetCrossOp = (!hasOpenWater || isUnderwater)
        ? 0
        : (moodKey === 'moonlight' ? Math.min(1.0, 0.95 * shimmer) : (moodKey === 'sunset' ? 0.26 * shimmer : 0));
      this.nightCrossStarsMat.opacity += (targetCrossOp - this.nightCrossStarsMat.opacity) * Math.min(1, dt * 3.0);
      this.nightCrossStars.visible = this.nightCrossStarsMat.opacity > 0.01;
    }
    if (isStarrySky) {
      this._shootingStarNextTimer -= dt;
      if (this._shootingStarNextTimer <= 0) {
        this.spawnShootingStar();
        // 가끔 두 번째 작은 별똥별이 나란히 뒤따라 스쳐 지나가는 낭만 연출
        if (moodKey === 'moonlight' && Math.random() < 0.28) {
          this._twinStarDelay = 0.48 + Math.random() * 0.35;
        }
        this._shootingStarNextTimer = moodKey === 'moonlight'
          ? (8.0 + Math.random() * 9.5)
          : (22.0 + Math.random() * 14.0);
      }
      if (this._twinStarDelay > 0) {
        this._twinStarDelay -= dt;
        if (this._twinStarDelay <= 0) {
          this._twinStarDelay = 0;
          this.spawnShootingStar();
        }
      }
    }

    if (this.shootingStarPool && this.shootingStarPool.length > 0) {
      for (let s = 0; s < this.shootingStarPool.length; s++) {
        const st = this.shootingStarPool[s];
        if (!st.active) continue;
        st.age += dt;
        const p = st.age / Math.max(0.2, st.duration);
        if (p >= 1.0 || !hasOpenWater || isUnderwater) {
          st.active = false;
          st.tailMesh.visible = false;
          st.headMesh.visible = false;
          continue;
        }

        const env = Math.sin(Math.pow(p, 0.82) * Math.PI);
        const curTailArc = st.tailArc * (0.35 + 0.65 * Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5));
        const posAttr = st.tailMesh.geometry.attributes.position;
        const arr = posAttr.array;
        const segs = st.segCount;
        const R = st.radius;

        let headX = 0;
        let headY = 40;
        let headZ = -140;

        for (let k = 0; k <= segs; k++) {
          const u = k / segs; // 0 = 꼬리, 1 = 머리
          const tSample = Math.max(0, p - (1 - u) * curTailArc);
          const easeT = 1 - Math.pow(1 - tSample, 1.35);
          const az = st.az0 + st.dAz * easeT;
          const el = st.el0 + st.dEl * easeT;
          const cosEl = Math.cos(el);
          const cx = Math.sin(az) * cosEl * R;
          const cy = Math.sin(el) * R;
          const cz = Math.cos(az) * cosEl * R;

          const tPrev = Math.max(0, tSample - 0.02);
          const tNext = Math.min(1, tSample + 0.02);
          const azA = st.az0 + st.dAz * (1 - Math.pow(1 - tPrev, 1.35));
          const elA = st.el0 + st.dEl * (1 - Math.pow(1 - tPrev, 1.35));
          const azB = st.az0 + st.dAz * (1 - Math.pow(1 - tNext, 1.35));
          const elB = st.el0 + st.dEl * (1 - Math.pow(1 - tNext, 1.35));

          const tx = (Math.sin(azB) * Math.cos(elB) - Math.sin(azA) * Math.cos(elA)) * R;
          const ty = (Math.sin(elB) - Math.sin(elA)) * R;
          const tz = (Math.cos(azB) * Math.cos(elB) - Math.cos(azA) * Math.cos(elA)) * R;

          // 원점(플레이어 시점)과 유성 진행 방향의 외적으로 카메라를 정면으로 향하는 부드러운 리본 폭 벡터 계산
          let sx = ty * cz - tz * cy;
          let sy = tz * cx - tx * cz;
          let sz = tx * cy - ty * cx;
          const sLen = Math.hypot(sx, sy, sz) || 1;
          const halfW = (0.08 + Math.pow(u, 1.4) * 0.56);
          sx = (sx / sLen) * halfW;
          sy = (sy / sLen) * halfW;
          sz = (sz / sLen) * halfW;

          const base = k * 6;
          arr[base] = cx - sx;
          arr[base + 1] = cy - sy;
          arr[base + 2] = cz - sz;
          arr[base + 3] = cx + sx;
          arr[base + 4] = cy + sy;
          arr[base + 5] = cz + sz;

          if (k === segs) {
            headX = cx;
            headY = cy;
            headZ = cz;
          }
        }
        posAttr.needsUpdate = true;

        const tintHex = moodKey === 'sunset' ? '#fff0dc' : '#eef8ff';
        st.tailMat.color.set(tintHex);
        st.tailMat.opacity = env * (moodKey === 'moonlight' ? 0.86 : 0.62);
        st.headMesh.position.set(headX, headY, headZ);
        st.headMesh.lookAt(0, 3, 0);
        const hs = 0.72 + env * 0.48;
        st.headMesh.scale.set(hs, hs, 1);
        st.headMat.opacity = env * (moodKey === 'moonlight' ? 0.92 : 0.68);
      }
    }
  }

  // =====================================================================
  // 여러 명이 모이면 발동하는 '오로라 무지갯빛 치유 온천' 전환
  // =====================================================================
  setHotSpringRainbow(active) {
    if (!this.hotSpring) return;
    const hs = this.hotSpring;
    if (hs.rainbowActive === Boolean(active)) return;
    hs.rainbowActive = Boolean(active);

    if (!hs.rainbowActive) {
      hs.poolGlowMat.color.set('#ff9b42');
      hs.poolGlowMat.emissive.set('#ff5412');
      hs.coreGem.material.emissive.set('#ff922b');
      hs.warmLight.color.set('#ff9248');
      hs.bubbles.material.color.setHex(0xffd166);
      if (hs.auroraHalo) hs.auroraHalo.visible = false;
    }
  }

  // =====================================================================
  // 해변·바닷속 영롱 바다유리·자개·별모래 수집 시스템 & 분리된 개인 가상 공간 '내 산호 아지트'
  // =====================================================================
  _buildTreasureNodes() {
    const THREE = window.THREE;
    const starSandLabel = _worldT('world.treasure.starsand', null, '별모래');
    const kindDefs = {
      seaglass: { kind: 'starsand', label: starSandLabel, icon: '⭐', color: '#38d9a9', emissive: '#0ca678' },
      deep_emerald: { kind: 'starsand', label: starSandLabel, icon: '⭐', color: '#20c997', emissive: '#099268' },
      pearl: { kind: 'starsand', label: starSandLabel, icon: '⭐', color: '#ffafcc', emissive: '#fb6f92' },
      starsand: { kind: 'starsand', label: starSandLabel, icon: '⭐', color: '#ffd166', emissive: '#f4a261' }
    };

    const ringGeo = new THREE.RingGeometry(0.28, 0.42, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const sharedGemGeo = new THREE.DodecahedronGeometry(0.23, 1);
    const sharedEmeraldGeo = new THREE.OctahedronGeometry(0.26, 1);
    const sharedShellGeo = new THREE.SphereGeometry(0.24, 14, 10);
    const sharedPearlCoreGeo = new THREE.SphereGeometry(0.11, 12, 12);
    const sharedStarCoreGeo = new THREE.SphereGeometry(0.072, 10, 10);
    const sharedCoreGlowMat = new THREE.MeshPhongMaterial({
      color: 0xe6fcf5,
      emissive: 0x38d9a9,
      emissiveIntensity: 0.72,
      specular: 0xffffff,
      shininess: 130
    });
    const sharedPearlCoreMat = new THREE.MeshPhongMaterial({
      color: 0xfffdf8,
      emissive: 0xffd6e0,
      emissiveIntensity: 0.45,
      specular: 0xffffff,
      shininess: 120
    });
    const sharedStarCoreMat = new THREE.MeshPhongMaterial({
      color: 0xfffef4,
      emissive: 0xffd166,
      emissiveIntensity: 0.55,
      specular: 0xffffff,
      shininess: 120
    });

    const sharedGemMats = {};
    const sharedHaloMats = {};
    Object.keys(kindDefs).forEach(k => {
      const d = kindDefs[k];
      const isDeepEm = k === 'deep_emerald';
      sharedGemMats[k] = new THREE.MeshPhongMaterial({
        color: d.color,
        emissive: d.emissive,
        emissiveIntensity: isDeepEm ? 0.76 : 0.48,
        specular: 0xffffff,
        shininess: isDeepEm ? 135 : 115,
        transparent: true,
        opacity: isDeepEm ? 0.95 : 0.92
      });
      sharedHaloMats[k] = new THREE.MeshBasicMaterial({
        color: isDeepEm ? '#63e6be' : d.color,
        transparent: true,
        opacity: isDeepEm ? 0.62 : 0.48,
        side: THREE.DoubleSide,
        depthWrite: false
      });
    });

    this._getStarSandCrystalGeo();

    // 공개 바다·해변 전용 보물 노드 (해변·산호초·심해 모든 구역 보물을 100% 별모래 3D 메쉬로 통일, 총 50개)
    const publicTotal = 50;
    const realmExtra = 0;
    const totalNodes = publicTotal + realmExtra;

    for (let i = 0; i < totalNodes; i++) {
      const inSeaOfLight = false;
      const isBeachNode = i < 6;
      const isReefNode = i >= 6 && i < 32;
      const isDeepNode = i >= 32;

      const defKey = 'starsand';
      const def = kindDefs[defKey];
      const gemMat = sharedGemMats[defKey];
      const group = new THREE.Group();

      const mesh = new THREE.Group();
      const starBody = new THREE.Mesh(this._starSandCrystalGeo, gemMat);
      mesh.add(starBody);
      const starCore = new THREE.Mesh(sharedStarCoreGeo, sharedStarCoreMat);
      mesh.add(starCore);
      mesh.position.y = 0.22;
      group.add(mesh);

      const halo = new THREE.Mesh(ringGeo, sharedHaloMats[defKey]);
      if (isDeepNode) halo.scale.setScalar(1.22);
      halo.position.y = 0.05;
      group.add(halo);

      // 모든 보물 노드는 허공에 뜨지 않고 해저 암반·모래 바닥 위에 자연스럽게 안착!
      const hoverOffset = 0;

      const node = {
        index: i,
        spaceId: inSeaOfLight ? 'sea_of_light' : 'public',
        kind: def.kind,
        label: def.label,
        icon: def.icon,
        preferBeach: isBeachNode,
        preferDeepSea: isDeepNode,
        preferReef: isReefNode,
        hoverOffset,
        group,
        mesh,
        x: 0,
        y: 0,
        z: 0,
        active: true,
        respawnTimer: 0,
        phase: i * 0.85
      };
      this._placeTreasureNodeRandomly(node, i);
      group.traverse(c => { c.userData.treasureNode = node; });
      if (inSeaOfLight && this.realmGroups.sea_of_light) {
        this.realmGroups.sea_of_light.add(group);
      } else {
        this.publicSpaceGroup.add(group);
      }
      this.treasureNodes.push(node);
    }
  }

  _placeTreasureNodeRandomly(node, seedIdx = -1) {
    const spaceId = (node && node.spaceId) || 'public';
    let x = 0;
    let z = 0;

    if (spaceId === 'sea_of_light') {
      const localIdx = seedIdx >= 66 ? (seedIdx - 66) : Math.floor(Math.random() * 18);
      const a = (seedIdx >= 0 ? (localIdx / 18) * Math.PI * 2 + 0.4 : Math.random() * Math.PI * 2);
      const dist = 5.5 + Math.random() * 25.5;
      x = Math.cos(a) * dist;
      z = Math.sin(a) * dist;
      const baseY = this._getRealmGroundHeight('sea_of_light', x, z);
      const y = baseY + (node.hoverOffset || 0);
      node.x = x;
      node.y = y;
      node.z = z;
      node.group.position.set(x, y + 0.06, z);
      return;
    }

    if (node && node.preferReef) {
      // 얕은 바닷속 산호초·암초 지대: 실제 수심 1.5m 이상 바닷속 지점에만 배치 (26개 균등 분포)
      let best = null;
      const reefLocalIdx = seedIdx >= 6 ? (seedIdx - 6) : Math.floor(Math.random() * 26);
      for (let attempt = 0; attempt < 24; attempt++) {
        const a = (seedIdx >= 0 && attempt === 0)
          ? (reefLocalIdx / 26) * Math.PI * 2 + 0.11 * (reefLocalIdx % 5)
          : Math.random() * Math.PI * 2;
        const dist = attempt < 16 ? (20.5 + Math.random() * 26.5) : (29.0 + Math.random() * 18.0);
        const cx = Math.cos(a) * dist;
        const cz = Math.sin(a) * dist;
        if (this.underwaterBubbleSpring && Math.hypot(cx - this.underwaterBubbleSpring.x, cz - this.underwaterBubbleSpring.z) <= 5.5) continue;
        if (this.hotSpring && Math.hypot(cx - this.hotSpring.x, cz - this.hotSpring.z) <= 4.2) continue;
        const prevSpaceR = this.activeSpace;
        this.activeSpace = 'public';
        const gy = this.getGroundHeight(cx, cz);
        this.activeSpace = prevSpaceR;
        if (gy < -1.55) {
          best = { x: cx, z: cz, y: gy };
          break;
        }
        if (!best || gy < best.y) best = { x: cx, z: cz, y: gy };
      }
      node.x = best.x;
      node.y = best.y;
      node.z = best.z;
      node.group.position.set(best.x, best.y + 0.04, best.z);
      return;
    }

    for (let attempt = 0; attempt < 14; attempt++) {
      let a;
      if (seedIdx >= 0 && attempt === 0) {
        a = node && node.preferDeepSea
          ? ((seedIdx - 32) / 18) * Math.PI * 2 + 0.19
          : (seedIdx / 6) * Math.PI * 2 + 0.32;
      } else {
        a = Math.random() * Math.PI * 2;
      }

      let dist;
      if (node && node.preferBeach) {
        dist = 6.5 + Math.random() * 9.8;
      } else if (node && node.preferDeepSea) {
        // 심해 해구 및 깊은 바닷속 전역(반경 47m ~ 85m, 수심 -10m ~ -29m)에 바다유리·자개·별모래 골고루 배치!
        const deepBand = (seedIdx >= 0 ? seedIdx : Math.floor(Math.random() * 64)) % 3;
        dist = deepBand === 0
          ? 47.0 + Math.random() * 11.5
          : deepBand === 1
          ? 58.5 + Math.random() * 13.0
          : 71.5 + Math.random() * 13.5;
      } else {
        const band = (seedIdx >= 0 ? seedIdx : Math.floor(Math.random() * 22)) % 3;
        dist = band === 0
          ? 7.5 + Math.random() * 9.2
          : band === 1
          ? 23.2 + Math.random() * 11.5
          : 35.5 + Math.random() * 16.0;
      }
      x = Math.cos(a) * dist;
      z = Math.sin(a) * dist;
      const clearHotSpring = (!this.hotSpring || Math.hypot(x - this.hotSpring.x, z - this.hotSpring.z) > 4.2) &&
        (!this.underwaterBubbleSpring || Math.hypot(x - this.underwaterBubbleSpring.x, z - this.underwaterBubbleSpring.z) > 5.5);
      if (clearHotSpring) {
        break;
      }
    }

    const prevSpace = this.activeSpace;
    this.activeSpace = 'public';
    const groundY = this.getGroundHeight(x, z);
    this.activeSpace = prevSpace;

    const lift = (node && node.preferDeepSea && groundY < -8.0) ? (node.hoverOffset || 0) : 0;
    const y = Math.min(-2.2, groundY + lift) === groundY + lift || !(node && node.preferDeepSea)
      ? (groundY + lift)
      : groundY;

    node.x = x;
    node.y = y;
    node.z = z;
    node.group.position.set(x, y + 0.04, z);
  }

  checkTreasureProximity(playerPos) {
    if (!playerPos || this.activeSpace !== 'public') return null;
    const isUnder = playerPos.y < -0.6;
    const horizLimSq = isUnder ? (1.15 * 1.15) : (1.05 * 1.05);
    const vertLim = isUnder ? 1.35 : 1.15;
    for (let i = 0; i < this.treasureNodes.length; i++) {
      const tn = this.treasureNodes[i];
      if (!tn.active || (tn.spaceId || 'public') !== this.activeSpace) continue;
      const dx = tn.x - playerPos.x;
      const dy = (tn.y + 0.2) - playerPos.y;
      const dz = tn.z - playerPos.z;
      if (dx * dx + dz * dz < horizLimSq && Math.abs(dy) < vertLim) {
        return this.collectTreasureNode(tn);
      }
    }
    return null;
  }

  // 보물(바다유리·무지개 자개·별모래) 클릭 시 즉시 원격 수거하지 않고 대상 노드를 반환하여 다가가서 줍도록 지원
  findTreasureNode(raycaster, maxDist = 58) {
    if (!raycaster || !raycaster.ray || this.activeSpace !== 'public') return null;
    const ray = raycaster.ray;
    let bestNode = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.treasureNodes.length; i++) {
      const tn = this.treasureNodes[i];
      if (!tn.active || (tn.spaceId || 'public') !== this.activeSpace) continue;
      const pos = tn.group.position;
      const originDistSq = ray.origin.distanceToSquared(pos);
      if (originDistSq > maxDist * maxDist) continue;
      const hitRad = tn.preferDeepSea ? 1.55 : 1.35;
      const rayDistSq = ray.distanceSqToPoint(pos);
      if (rayDistSq <= hitRad * hitRad && originDistSq < bestDistSq) {
        bestDistSq = originDistSq;
        bestNode = tn;
      }
    }
    return bestNode;
  }

  // 황금 보석모둠상자(chest) 및 대왕 진주조개(clam) 클릭 시 대상 오브젝트 반환
  findInteractiveProp(raycaster, maxDist = 58) {
    if (!raycaster || !raycaster.ray || this.activeSpace !== 'public' || !Array.isArray(this.interactiveProps)) {
      return null;
    }
    const activeProps = this.interactiveProps.filter(
      p => p && p.group && p.group.visible && !(p.type === 'chest' && (p.rewardCooldown || 0) > 0)
    );
    const propGroups = activeProps.map(p => p.group);
    const hits = raycaster.intersectObjects(propGroups, true);
    if (hits.length > 0 && hits[0].distance <= maxDist) {
      const hitProp = hits[0].object && hits[0].object.userData && hits[0].object.userData.interactiveProp;
      if (hitProp && hitProp.group && hitProp.group.visible && !(hitProp.type === 'chest' && (hitProp.rewardCooldown || 0) > 0)) {
        return hitProp;
      }
    }
    const ray = raycaster.ray;
    let bestProp = null;
    let bestOriginDistSq = Infinity;
    for (let i = 0; i < activeProps.length; i++) {
      const p = activeProps[i];
      const pos = p.group.position;
      const originDistSq = ray.origin.distanceToSquared(pos);
      if (originDistSq > maxDist * maxDist) continue;
      const hitRad = p.type === 'chest' ? 1.85 : 1.65;
      if (ray.distanceSqToPoint(pos) <= hitRad * hitRad && originDistSq < bestOriginDistSq) {
        bestOriginDistSq = originDistSq;
        bestProp = p;
      }
    }
    return bestProp;
  }

  pickTreasureNode(raycaster, maxDist = 42) {
    const tn = this.findTreasureNode(raycaster, maxDist);
    return tn ? this.collectTreasureNode(tn) : null;
  }

  collectTreasureNode(tn) {
    if (!tn || !tn.active) return null;
    tn.active = false;
    tn.group.visible = false;
    tn.respawnTimer = tn.preferDeepSea ? (12.0 + Math.random() * 5.0) : (tn.preferReef ? (14.0 + Math.random() * 6.0) : (20.0 + Math.random() * 8.0));
    return {
      kind: tn.kind,
      label: tn.label,
      icon: tn.icon,
      position: tn.group.position.clone()
    };
  }

  // 분리된 독립 가상 공간(나만의 작은 해변 아지트 + 깊어진 4대 비밀 명소)의 둥근 3D 지형과 윤슬을 생성하는 공용 빌더
  _createRealmBase(spaceId, opts = {}) {
    const THREE = window.THREE;
    const realm = new THREE.Group();
    realm.visible = false;
    this.scene.add(realm);
    this.realmGroups[spaceId] = realm;

    const diskR = opts.diskR || 38.0;
    const segs = opts.segs || 64;
    const floorGeo = new THREE.PlaneGeometry(diskR * 2, diskR * 2, segs, segs);
    floorGeo.rotateX(-Math.PI / 2);

    const pos = floorGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cCenter = new THREE.Color(opts.centerColor || '#dfd2be');
    const cMid = new THREE.Color(opts.midColor || '#3da9d4');
    const cRim = new THREE.Color(opts.rimColor || '#164d82');
    const cWetSand = new THREE.Color('#c29568');
    const cDrySand = new THREE.Color('#f7ead4');
    const cMidSand = new THREE.Color('#edd6b5');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / diskR;
      const v = pos.getZ(i) / diskR;
      const x = u * Math.sqrt(Math.max(0, 1 - v * v * 0.5)) * diskR;
      const z = v * Math.sqrt(Math.max(0, 1 - u * u * 0.5)) * diskR;
      const y = this._getRealmGroundHeight(spaceId, x, z);
      pos.setXYZ(i, x, y, z);

      if (opts.useBeachShoreShading) {
        if (y > 0.28) {
          const b = Math.min(1, (y - 0.28) / 0.58);
          tmp.copy(cMidSand).lerp(cDrySand, b);
        } else if (y > 0.02) {
          const b = (y - 0.02) / 0.26;
          tmp.copy(cWetSand).lerp(cMidSand, b * b);
        } else if (y > -0.34) {
          const b = (0.02 - y) / 0.36;
          tmp.copy(cWetSand).lerp(cMid, Math.min(1, b));
        } else {
          const b = Math.min(1, (-0.34 - y) / 5.80);
          tmp.copy(cMid).lerp(cRim, b);
        }
      } else {
        const rNorm = Math.min(1, Math.hypot(x, z) / diskR);
        if (rNorm < 0.46) {
          tmp.copy(cCenter).lerp(cMid, rNorm / 0.46);
        } else {
          tmp.copy(cMid).lerp(cRim, (rNorm - 0.46) / 0.54);
        }
      }
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    floorGeo.computeVertexNormals();

    const floorMesh = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: opts.useBeachShoreShading ? this._sanctSandAlbedoTex : null,
        bumpMap: opts.useBeachShoreShading ? this._sanctSandBumpTex : null,
        bumpScale: opts.useBeachShoreShading ? 0.056 : 0.0,
        roughness: opts.useBeachShoreShading ? 0.88 : 0.80,
        metalness: 0.0
      })
    );
    floorMesh.receiveShadow = true;
    realm.add(floorMesh);
    this.realmFloorMeshes[spaceId] = floorMesh;

    // 바닥 위 은은한 2겹 교차 수중 윤슬 링 (해상 모래섬 아지트에서는 생략, 지파이팅 방지 오프셋 적용)
    const causticOp = opts.causticOpacity !== undefined ? opts.causticOpacity : 0.22;
    const causticLift = opts.causticLift !== undefined ? opts.causticLift : 0.08;
    if (this.causticTex && causticOp > 0.005) {
      const cGeo = new THREE.CircleGeometry(24.0, 48);
      cGeo.rotateX(-Math.PI / 2);
      const cp = cGeo.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const cx = cp.getX(i);
        const cz = cp.getZ(i);
        cp.setY(i, this._getRealmGroundHeight(spaceId, cx, cz) + causticLift);
      }
      const cMesh = new THREE.Mesh(
        cGeo,
        new THREE.MeshBasicMaterial({
          map: this.causticTex,
          color: opts.causticColor || 0xbaf4ff,
          transparent: true,
          opacity: causticOp,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -3,
          side: THREE.DoubleSide
        })
      );
      realm.add(cMesh);

      if (this.causticTex2) {
        const cMesh2 = new THREE.Mesh(
          cGeo,
          new THREE.MeshBasicMaterial({
            map: this.causticTex2,
            color: opts.causticColor || 0x9ef0ff,
            transparent: true,
            opacity: causticOp * 0.62,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -4,
            side: THREE.DoubleSide
          })
        );
        cMesh2.position.y = 0.032;
        realm.add(cMesh2);
      }
    }

    // 가장자리 자연 암초 테두리 + 원경 실루엣 산호 능선 (해상 모래섬 아지트에서는 탁 트인 바다 수평선을 위해 생략!)
    if (!opts.skipRimRocks) {
      const rimRockMat = this._makeSoftMat(opts.rimRockColor || '#4b789c', { roughness: 0.72 });
      const outerRidgeMat = this._makeSoftMat(opts.rimColor || '#26537d', { roughness: 0.80 });
      const baseRimR = opts.rimRadius || 25.0;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.12;
        const rr = baseRimR + (i % 3) * 1.2;
        const rx = Math.cos(a) * rr;
        const rz = Math.sin(a) * rr;
        const ry = this._getRealmGroundHeight(spaceId, rx, rz);
        const rk = new THREE.Mesh(this._geos.rockDodec, rimRockMat);
        rk.scale.set(2.8 + (i % 3) * 0.55, 1.85 + (i % 2) * 0.65, 2.35);
        rk.position.set(rx, ry + 0.45, rz);
        rk.rotation.y = a;
        realm.add(rk);
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.28;
        const rr = baseRimR + 5.8 + (i % 2) * 1.6;
        const rx = Math.cos(a) * rr;
        const rz = Math.sin(a) * rr;
        const ry = this._getRealmGroundHeight(spaceId, rx, rz);
        const ridge = new THREE.Mesh(this._geos.rockDodec, outerRidgeMat);
        ridge.scale.set(4.1 + (i % 3) * 0.7, 2.8 + (i % 3) * 0.85, 3.2);
        ridge.position.set(rx, ry + 0.9, rz);
        ridge.rotation.set((i % 2) * 0.14, a + 0.3, 0);
        realm.add(ridge);
      }
    }

    return realm;
  }

  // 거대한 집이나 섬 개발이 아닌, 하늘과 파도가 감싸는 아담한 개인 모래톱 위 '내가 좋아하는 파라솔 하나, 의자 하나, 조개 몇 개'의 아지트!
  _buildCoralSanctuary() {
    const THREE = window.THREE;
    const sanctRealm = this._createRealmBase('my_sanctuary', {
      diskR: 84.0,
      segs: 96,
      centerColor: '#f7ead4',
      midColor: '#56cce8',
      rimColor: '#2584c4',
      useBeachShoreShading: true,
      causticOpacity: 0.0,
      skipRimRocks: true
    });

    // 아지트 앞바다 수중 해저 바닥 2겹 교차 윤슬 링 (여울 8.8m부터 수중 35.0m까지 절단선 없이 영롱하게 일렁임)
    let coveCausticRing = null;
    let coveCausticMat = null;
    let coveCausticRing2 = null;
    let coveCausticMat2 = null;
    if (this.causticTex) {
      const cInR = 8.8;
      const cOutR = 35.0;
      const cGeo = new THREE.RingGeometry(cInR, cOutR, 92, 28);
      cGeo.rotateX(-Math.PI / 2);
      const cp = cGeo.attributes.position;
      const cUv = cGeo.attributes.uv;
      const cColors = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) {
        const cx = cp.getX(i);
        const cz = cp.getZ(i);
        const gy = this._getRealmGroundHeight('my_sanctuary', cx, cz);
        cp.setY(i, gy + 0.048);
        if (cUv) {
          cUv.setXY(i, cx * 0.092, cz * 0.092);
        }
        const r = Math.hypot(cx, cz);
        const depthBelow = Math.max(0, -gy);
        const shoreT = Math.max(0, Math.min(1, (depthBelow - 0.16) / 1.45));
        const shoreFade = shoreT * shoreT * (3 - 2 * shoreT);
        const outerT = Math.max(0, Math.min(1, (cOutR - r) / 8.5));
        const outerFade = outerT * outerT * (3 - 2 * outerT);
        const depthFade = Math.max(0.10, Math.min(1, 1.0 - Math.max(0, depthBelow - 1.6) / 18.0));
        const fade = shoreFade * outerFade * depthFade;
        cColors[i * 3] = fade;
        cColors[i * 3 + 1] = fade;
        cColors[i * 3 + 2] = fade;
      }
      cGeo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));

      coveCausticMat = new THREE.MeshBasicMaterial({
        map: this.causticTex,
        color: 0xdffaff,
        vertexColors: true,
        transparent: true,
        opacity: 0.30,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      coveCausticRing = new THREE.Mesh(cGeo, coveCausticMat);
      coveCausticRing.renderOrder = 1;
      sanctRealm.add(coveCausticRing);

      if (this.causticTex2) {
        coveCausticMat2 = new THREE.MeshBasicMaterial({
          map: this.causticTex2,
          color: 0xb8f4ff,
          vertexColors: true,
          transparent: true,
          opacity: 0.19,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        coveCausticRing2 = new THREE.Mesh(cGeo, coveCausticMat2);
        coveCausticRing2.position.y = 0.02;
        coveCausticRing2.renderOrder = 1;
        sanctRealm.add(coveCausticRing2);
      }
    }

    // 시크릿존에서도 공용으로 쓰는 빛기둥 텍스처 준비
    if (!this._realmShaftTex) {
      this._realmShaftTex = window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        for (let x = 0; x < w; x += 2) {
          const u = (x + 1) / w;
          const hm = Math.sin(u * Math.PI);
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0.0, 'rgba(235, 253, 255, 0.0)');
          g.addColorStop(0.18, `rgba(235, 253, 255, ${(0.58 * hm).toFixed(3)})`);
          g.addColorStop(0.75, `rgba(130, 226, 250, ${(0.20 * hm).toFixed(3)})`);
          g.addColorStop(1.0, 'rgba(130, 226, 250, 0.0)');
          ctx.fillStyle = g;
          ctx.fillRect(x, 0, 2, h);
        }
      });
    }

    // 작은 모래톱 둘레(반경 약 9.20m)로 잔잔히 밀려오는 하얀 파도 거품 띠
    const makeCoveWaveGeo = (rIn, rOut, seed = 0) => {
      const fGeo = new THREE.RingGeometry(rIn, rOut, 84, 6);
      fGeo.rotateX(-Math.PI / 2);
      const fp = fGeo.attributes.position;
      const uv = fGeo.attributes.uv;
      for (let i = 0; i < fp.count; i++) {
        const fx = fp.getX(i);
        const fz = fp.getZ(i);
        const r = Math.hypot(fx, fz);
        if (r > 0.01) {
          const ang = Math.atan2(fz, fx);
          const coveMatch = -(Math.sin(ang * 3 + 0.5) * 0.31 + Math.cos(ang * 4 - 0.4) * 0.18);
          const scallop = Math.sin(ang * 7 + seed) * 0.09;
          const tRad = Math.max(0, Math.min(1, (r - rIn) / Math.max(0.01, rOut - rIn)));
          const nr = r + coveMatch + scallop * (1 - tRad * 0.5);
          const nx = (fx / r) * nr;
          const nz = (fz / r) * nr;
          const gy = this._getRealmGroundHeight('my_sanctuary', nx, nz);
          fp.setXYZ(i, nx, Math.max(this.WATER_LEVEL + 0.014, gy + 0.020), nz);
          if (uv) uv.setXY(i, (ang / (Math.PI * 2) + 0.5) * 8.0, tRad);
        }
      }
      return fGeo;
    };

    const coveFoamRing = new THREE.Mesh(
      makeCoveWaveGeo(8.97, 9.77, 0.2),
      new THREE.MeshBasicMaterial({
        map: this.shoreWaveTex,
        color: 0xf8feff,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    coveFoamRing.position.y = 0.004;
    sanctRealm.add(coveFoamRing);

    const coveWaveRing = new THREE.Mesh(
      makeCoveWaveGeo(8.87, 10.04, 1.7),
      new THREE.MeshBasicMaterial({
        map: this.shoreWaveTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.30,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    coveWaveRing.position.y = 0.010;
    sanctRealm.add(coveWaveRing);

    // 모래톱 가장자리 한쪽에 자연스러운 둥근 해안 자갈돌 두 무더기만 소박하게 배치 (가운데 모래사장은 온전히 비워둠!)
    const warmStone = this._makeSoftMat('#ccb9a0', { roughness: 0.84 });
    const paleStone = this._makeSoftMat('#dfd0bc', { roughness: 0.82 });
    [[-5.49, -4.50, 0.74], [5.85, -4.05, 0.65]].forEach(([rx, rz, sc]) => {
      const rg = new THREE.Group();
      const ry = this._getRealmGroundHeight('my_sanctuary', rx, rz);
      rg.position.set(rx, ry - 0.05, rz);
      rg.scale.setScalar(sc);
      const m1 = new THREE.Mesh(this._geos.rockDodec, warmStone);
      m1.scale.set(1.2, 0.55, 0.98);
      m1.position.y = 0.14;
      rg.add(m1);
      const m2 = new THREE.Mesh(this._geos.pebbleSphere, paleStone);
      m2.scale.set(0.88, 0.45, 0.78);
      m2.position.set(0.48, 0.08, 0.24);
      rg.add(m2);
      sanctRealm.add(rg);
    });

    // 내 해변 아지트 앞바다 수중 산호 화원: 메인 해변(public)과 100% 동일한 산호·해초 생성 함수 & 파스텔 팔레트(reefFamilies) 재사용!
    // 한곳에 몰리지 않고 앞바다 전역(r = 12.2m ~ 29.5m)에 모래 여백을 두고 듬성듬성 고르게 퍼지도록 배치!
    this.sanctuaryUnderwaterCoralGroup = new THREE.Group();
    this.sanctuaryUnderwaterFloraGroup = new THREE.Group();
    sanctRealm.add(this.sanctuaryUnderwaterCoralGroup);
    sanctRealm.add(this.sanctuaryUnderwaterFloraGroup);

    const reefFamilies = [
      { main: '#ffa3c2', sub: '#ffc7dc', accent: '#ffe49e', rock: '#a8d6ea' }, // 벚꽃 핑크 & 베이비 로즈 & 레몬 버터
      { main: '#82ebd8', sub: '#b4f5ea', accent: '#9eceff', rock: '#a2d3e8' }, // 아쿠아 민트 & 밀크 민트 & 스카이 블루
      { main: '#c7a4ff', sub: '#e2ccff', accent: '#ffb0ca', rock: '#a9d5eb' }, // 소프트 라벤더 & 라일락 & 피치 로즈
      { main: '#ffb599', sub: '#ffd5c2', accent: '#ffe294', rock: '#abd7ea' }, // 살구 피치 & 크림 코랄 & 버터 옐로우
      { main: '#96c8ff', sub: '#bfe0ff', accent: '#ffa8c5', rock: '#a3d3e8' }, // 스카이 페리윙클 & 베이비 블루 & 벚꽃 핑크
      { main: '#ffe08c', sub: '#fff0bd', accent: '#8be8d6', rock: '#a7d6ea' }  // 레몬 버터 크림 & 바닐라 & 아쿠아 민트
    ];
    const hash01 = n => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    const placedSpots = [];
    const canPlaceSpot = (px, pz, minDist = 2.8) => {
      const minSq = minDist * minDist;
      for (let i = 0; i < placedSpots.length; i++) {
        const dx = px - placedSpots[i].x;
        const dz = pz - placedSpots[i].z;
        if (dx * dx + dz * dz < minSq) return false;
      }
      placedSpots.push({ x: px, z: pz });
      return true;
    };

    // (1) 아담한 중심 산호 군락 10곳: 뭉치지 않도록 내·외곽(r = 13.6m ~ 24.8m)에 넉넉한 간격으로 분산 배치
    const colonySpots = [
      [0.18, 14.0, 0],
      [0.82, 19.4, 1],
      [1.46, 24.4, 2],
      [2.10, 14.6, 3],
      [2.72, 20.2, 4],
      [3.36, 15.2, 5],
      [3.98, 23.8, 0],
      [4.62, 18.2, 2],
      [5.24, 14.2, 4],
      [5.86, 21.6, 1]
    ];
    colonySpots.forEach(([ang, dist, famIdx], pIdx) => {
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const rawCy = this._getRealmGroundHeight('my_sanctuary', cx, cz);
      if (rawCy > -1.40 || !canPlaceSpot(cx, cz, 4.4)) return;
      const cy = this._getAnchoredSeabedY(cx, cz, 0.82, 'my_sanctuary', 0.10);
      const fam = reefFamilies[famIdx % reefFamilies.length];
      this._createNaturalReefColony(
        cx, cy, cz,
        fam.main, fam.sub, fam.accent,
        0.86, fam.rock, pIdx,
        this.sanctuaryUnderwaterCoralGroup,
        this.sanctuaryUnderwaterFloraGroup,
        'my_sanctuary'
      );
    });

    // (2) 해저 전역(r = 12.4m ~ 29.5m)에 듬성듬성 피어난 단독 파스텔 산호·말미잘·산호꽃밭 38곳 (경사면 밀착 + 받침암 적용)
    for (let sIdx = 0; sIdx < 38; sIdx++) {
      const sAng = sIdx * 2.39996 + 0.31;
      const bandU = (sIdx + 0.5) / 38;
      const sDist = 12.5 + bandU * 16.8 + (hash01(sIdx * 19 + 7) - 0.5) * 1.6;
      const sx = Math.cos(sAng) * sDist;
      const sz = Math.sin(sAng) * sDist;
      const rawSy = this._getRealmGroundHeight('my_sanctuary', sx, sz);
      if (rawSy > -1.35 || !canPlaceSpot(sx, sz, 2.85)) continue;

      const fam = reefFamilies[(sIdx * 2) % reefFamilies.length];
      const cPrimary = sIdx % 3 === 0 ? fam.main : (sIdx % 3 === 1 ? fam.sub : fam.accent);
      const cSecondary = sIdx % 2 === 0 ? fam.accent : fam.sub;
      const sc = (rawSy > -2.1 ? 0.84 : 0.96) + (sIdx % 3) * 0.06;
      const sy = this._getAnchoredSeabedY(sx, sz, 0.62 * sc, 'my_sanctuary', 0.10);
      const rKind = sIdx % 10;

      if (rKind === 0) {
        this._createTableCoral(sx, sy, sz, cPrimary, sc * 1.04, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 1) {
        this._createStaghornThicket(sx, sy, sz, cPrimary, cSecondary, sc * 1.05, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 2) {
        this._createJejuSoftCoralBouquet(sx, sy, sz, cPrimary, cSecondary, sc * 1.05, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary', fam.rock);
      } else if (rKind === 3) {
        this._createSeaFan(sx, sy, sz, cPrimary, sc * 1.10, sAng + 0.7, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary', fam.rock);
      } else if (rKind === 4) {
        this._createTubeCoral(sx, sy, sz, cPrimary, sc * 0.98, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 5) {
        this._createBubbleCoralCluster(sx, sy, sz, cPrimary, cSecondary, sc * 0.96, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 6) {
        this._createDreamCrystalLotusGarden(sx, sy, sz, cPrimary, cSecondary, fam.accent, sc * 0.96, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 7) {
        this._createBrainCoralAndRock(sx, sy, sz, cPrimary, sc * 0.94, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      } else if (rKind === 8) {
        this._createSoftAnemoneCluster(sx, sy, sz, fam.main, fam.accent, sc * 0.92, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary', fam.rock);
      } else {
        this._createCoralFlowerbedPatch(sx, sy, sz, fam.sub, fam.accent, sc * 0.94, this.sanctuaryUnderwaterCoralGroup, fam.rock);
      }
    }

    // (3) 산호 사이사이 모래 해저에 듬성듬성 어우러지는 초록 미역·잘피 풀밭·리본 해초 36곳
    for (let fIdx = 0; fIdx < 36; fIdx++) {
      const fAng = fIdx * 2.39996 + 1.18;
      const fDist = 12.4 + ((fIdx + 0.4) / 36) * 16.5 + (hash01(fIdx * 29 + 3) - 0.5) * 1.4;
      const fx = Math.cos(fAng) * fDist;
      const fz = Math.sin(fAng) * fDist;
      const rawFy = this._getRealmGroundHeight('my_sanctuary', fx, fz);
      if (rawFy > -1.35 || !canPlaceSpot(fx, fz, 2.55)) continue;
      const fy = this._getAnchoredSeabedY(fx, fz, 0.55, 'my_sanctuary', 0.10);

      if (fIdx % 3 === 0) {
        const kScale = fy > -2.6 ? 0.90 : 1.06;
        this._createWavyKelpCluster(fx, fy, fz, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary', kScale);
      } else if (fIdx % 3 === 1) {
        this._createSeagrassMeadowPatch(fx, fy, fz, 0.96 + (fIdx % 2) * 0.10, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary');
      } else {
        this._createSeaweed(fx, fy, fz, this.sanctuaryUnderwaterFloraGroup, 'my_sanctuary');
      }
    }

    const sx = 0.0;
    const sz = 0.0;
    const sy = this._getRealmGroundHeight('my_sanctuary', sx, sz);
    const group = new THREE.Group();
    group.position.set(sx, sy, sz);

    // 기존 단계 호환용 빈 그룹 유지
    const lv2Group = new THREE.Group();
    const lv3Group = new THREE.Group();
    const lv4Group = new THREE.Group();
    const lv5Group = new THREE.Group();
    group.add(lv2Group, lv3Group, lv4Group, lv5Group);

    const hitDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 2.2, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitDisk.position.y = 0.9;
    group.add(hitDisk);
    sanctRealm.add(group);

    // 플레이어가 직접 좋아하는 파라솔·해변의자·해먹·조개 몇 개를 두는 아지트 소품 그룹
    this.sanctuaryCustomGroup = new THREE.Group();
    sanctRealm.add(this.sanctuaryCustomGroup);
    this.placedSanctuaryDecors = [];

    // 소품을 잡고 끌거나 선택했을 때 모래 위에 스르르 피어나는 부드러운 원형 자리 표시
    if (!this._sanctPlacementRingTex) {
      this._sanctPlacementRingTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.5;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.48);
        g.addColorStop(0.0, 'rgba(255, 252, 240, 0.16)');
        g.addColorStop(0.62, 'rgba(165, 243, 235, 0.12)');
        g.addColorStop(0.80, 'rgba(255, 255, 255, 0.72)');
        g.addColorStop(0.90, 'rgba(130, 236, 224, 0.55)');
        g.addColorStop(1.0, 'rgba(130, 236, 224, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
    }
    const placeRingGeo = new THREE.PlaneGeometry(2.0, 2.0);
    placeRingGeo.rotateX(-Math.PI / 2);
    this.sanctuaryPlacementRingMat = new THREE.MeshBasicMaterial({
      map: this._sanctPlacementRingTex,
      color: 0xf7fffe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.sanctuaryPlacementRing = new THREE.Mesh(placeRingGeo, this.sanctuaryPlacementRingMat);
    this.sanctuaryPlacementRing.visible = false;
    sanctRealm.add(this.sanctuaryPlacementRing);
    this._sanctRingState = {
      active: false,
      dragging: false,
      x: 0,
      y: sy + 0.03,
      z: 0,
      radius: 1.0,
      opacity: 0
    };

    // ── [나만의 물고기 시스템] 물가 '진주 조개 요람' + 바닷속 '반짝이 먹이(빛방울)' + 물고기 유영 그룹 ──
    this._buildSanctuaryClamCradleAndFoodOrbs(sanctRealm, sy);

    this.sanctuary = {
      isSeparateSpace: true,
      isBeachCove: true,
      spaceId: 'my_sanctuary',
      x: sx,
      y: sy,
      z: sz,
      level: 1,
      group,
      hitMesh: hitDisk,
      lv2Group,
      lv3Group,
      lv4Group,
      lv5Group,
      crownCrystal: null,
      bubbles: null,
      coveFoamRing,
      coveWaveRing,
      coveCausticRing,
      coveCausticMat,
      coveCausticRing2,
      coveCausticMat2,
      entryPos: { x: 0.0, y: 0.85, z: 4.68, lookX: 0.0, lookZ: -1.5 },
      seat: {
        seatKindId: 'beach_chair',
        mode: 'lie',
        buttonLabel: _worldT('world.rest.canopy_lie', null, '🛏️ 눕기'),
        seatLabel: _worldT('world.rest.canopy_label', null, '화이트 캐노피 데이베드에 누워 쉬기'),
        worldX: 0.85,
        worldY: sy + 0.34,
        worldZ: -0.42,
        faceAngle: -0.12
      }
    };

    // 첫 방문 시에도 휑하지 않고 포근한 애착이 느껴지도록 기본 아늑 배치(파라솔 1 + 의자 1 + 조개 3) 세팅
    this.applyDefaultSanctuaryStarter(true);
  }

  setSanctuaryPlacementRing(item, isDragging = false) {
    if (!this._sanctRingState) return;
    if (!item) {
      this._sanctRingState.active = false;
      this._sanctRingState.dragging = false;
      return;
    }
    const spaceKey = (item.spaceId === 'public' || this.activeSpace === 'public') ? 'public' : 'my_sanctuary';
    const tx = Number.isFinite(item.targetX) ? item.targetX : item.x;
    const tz = Number.isFinite(item.targetZ) ? item.targetZ : item.z;
    const gy = Math.max(0.03, this._getRealmGroundHeight(spaceKey, tx, tz));
    this._sanctRingState.active = true;
    this._sanctRingState.dragging = Boolean(isDragging);
    this._sanctRingState.x = tx;
    this._sanctRingState.y = gy + 0.028;
    this._sanctRingState.z = tz;
    this._sanctRingState.radius = Math.max(0.68, item.footprintRadius || 1.0);
  }

  clearSanctuaryPlacementRing() {
    if (!this._sanctRingState) return;
    this._sanctRingState.active = false;
    this._sanctRingState.dragging = false;
  }

  getSanctuaryRestDescriptor(item, preferX = null, preferZ = null) {
    if (!item || !item.kindId) return null;
    const ix = Number.isFinite(item.targetX) ? item.targetX : item.x;
    const iz = Number.isFinite(item.targetZ) ? item.targetZ : item.z;
    const irot = Number.isFinite(item.targetRotY) ? item.targetRotY : item.rotY;

    if (item.kindId === 'beach_chair') {
      const isPrivateCanopy = item.spaceId !== 'public';
      if (isPrivateCanopy) {
        const lbl = _worldT('world.rest.canopy_lie', null, '🛏️ 눕기');
        return {
          seatKindId: 'beach_chair',
          mode: 'lie',
          buttonLabel: lbl,
          seatLabel: lbl,
          itemRef: item,
          propX: ix,
          propZ: iz,
          worldX: ix,
          worldY: item.y + 0.34,
          worldZ: iz,
          faceAngle: irot
        };
      }
      const lbl = _worldT('world.rest.chair_sit', null, '🪑 앉기');
      return {
        seatKindId: 'beach_chair',
        mode: 'sit',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix + Math.sin(irot) * 0.05,
        worldY: item.y + 0.08,
        worldZ: iz + Math.cos(irot) * 0.05,
        faceAngle: irot
      };
    }
    if (item.kindId === 'parasol_sunbed') {
      const towelOffsetX = Math.cos(irot) * 0.45;
      const towelOffsetZ = -Math.sin(irot) * 0.45;
      const lbl = _worldT('world.rest.sunbed_lie', null, '🏖️ 눕기');
      return {
        seatKindId: 'parasol_sunbed',
        mode: 'lie',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix + towelOffsetX,
        propZ: iz + towelOffsetZ,
        worldX: ix + towelOffsetX,
        worldY: item.y + 0.02,
        worldZ: iz + towelOffsetZ,
        faceAngle: irot
      };
    }
    if (item.kindId === 'linen_towel') {
      const lbl = _worldT('world.rest.towel_lie', null, '🧺 눕기');
      return {
        seatKindId: 'linen_towel',
        mode: 'lie',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix,
        worldY: item.y + 0.02,
        worldZ: iz,
        faceAngle: irot
      };
    }
    if (item.kindId === 'hammock') {
      const lbl = _worldT('world.rest.hammock_lie', null, '🏝️ 눕기');
      return {
        seatKindId: 'hammock',
        mode: 'lie',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix,
        worldY: item.y + 0.20,
        worldZ: iz,
        faceAngle: irot + Math.PI * 0.5
      };
    }
    if (item.kindId === 'picnic_set') {
      const lbl = _worldT('world.rest.picnic_sit', null, '🧺 앉기');
      const isPrivateResort = item.spaceId !== 'public';
      if (isPrivateResort) {
        const cosR = Math.cos(irot);
        const sinR = Math.sin(irot);
        const toWorldXZ = (lx, lz) => ({
          x: ix + lx * cosR + lz * sinR,
          z: iz - lx * sinR + lz * cosR
        });
        const tablePos = toWorldXZ(0.06, -0.30);
        const seats = [[0.06, 0.30], [-0.58, -0.24]].map(([cx, cz], seatIndex) => {
          const seatPos = toWorldXZ(cx, cz);
          const faceAngle = Math.atan2(tablePos.x - seatPos.x, tablePos.z - seatPos.z);
          return {
            seatIndex,
            seatKindId: 'picnic_set',
            mode: 'sit',
            buttonLabel: lbl,
            seatLabel: lbl,
            itemRef: item,
            propX: seatPos.x,
            propZ: seatPos.z,
            worldX: seatPos.x,
            worldY: item.y + 0.09,
            worldZ: seatPos.z,
            faceAngle
          };
        });
        let primary = seats[0];
        if (Number.isFinite(preferX) && Number.isFinite(preferZ)) {
          const d0 = Math.hypot(seats[0].worldX - preferX, seats[0].worldZ - preferZ);
          const d1 = Math.hypot(seats[1].worldX - preferX, seats[1].worldZ - preferZ);
          primary = d1 < d0 ? seats[1] : seats[0];
        }
        return Object.assign({}, primary, {
          propX: ix,
          propZ: iz,
          seats
        });
      }
      return {
        seatKindId: 'picnic_set',
        mode: 'sit',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix + Math.sin(irot) * 0.18,
        worldY: item.y + 0.04,
        worldZ: iz + Math.cos(irot) * 0.18,
        faceAngle: irot
      };
    }
    if (item.kindId === 'campfire_lounge') {
      const benchDist = 0.72;
      const lbl = _worldT('world.rest.campfire_sit', null, '🔥 앉기');
      return {
        seatKindId: 'campfire_lounge',
        mode: 'sit',
        buttonLabel: lbl,
        seatLabel: lbl,
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix - Math.sin(irot) * benchDist,
        worldY: item.y + 0.08,
        worldZ: iz - Math.cos(irot) * benchDist,
        faceAngle: irot
      };
    }
    return null;
  }

  findNearestSanctuaryRestProp(px, pz, maxDist = 2.65) {
    if (!Array.isArray(this.placedSanctuaryDecors) || this.placedSanctuaryDecors.length === 0) {
      return null;
    }
    let bestDesc = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.placedSanctuaryDecors.length; i++) {
      const it = this.placedSanctuaryDecors[i];
      const desc = this.getSanctuaryRestDescriptor(it, px, pz);
      if (!desc) continue;
      const d = Math.hypot(px - desc.propX, pz - desc.propZ);
      if (d <= bestDist) {
        bestDist = d;
        bestDesc = Object.assign({}, desc, { distance: d });
      }
    }
    return bestDesc;
  }

  refreshSanctuarySeat(preferredItem = null) {
    if (!this.sanctuary) return;
    const restIds = ['beach_chair', 'hammock', 'linen_towel', 'picnic_set', 'campfire_lounge'];
    if (preferredItem && restIds.includes(preferredItem.kindId)) {
      this._preferredSanctSeatItem = preferredItem;
    }
    let chairItem = null;
    if (this._preferredSanctSeatItem && this.placedSanctuaryDecors.includes(this._preferredSanctSeatItem)) {
      chairItem = this._preferredSanctSeatItem;
    }
    if (!chairItem) {
      for (let i = this.placedSanctuaryDecors.length - 1; i >= 0; i--) {
        const it = this.placedSanctuaryDecors[i];
        if (it && (it.kindId === 'beach_chair' || it.kindId === 'hammock')) {
          chairItem = it;
          break;
        }
      }
    }
    if (!chairItem) {
      for (let i = this.placedSanctuaryDecors.length - 1; i >= 0; i--) {
        const it = this.placedSanctuaryDecors[i];
        if (it && restIds.includes(it.kindId)) {
          chairItem = it;
          break;
        }
      }
    }
    const desc = chairItem ? this.getSanctuaryRestDescriptor(chairItem) : null;
    if (desc) {
      this.sanctuary.seat = desc;
    } else {
      const gy = this._getRealmGroundHeight('my_sanctuary', 0, 0);
      const sandSitLbl = _worldT('world.rest.sand_sit', null, '🏖️ 앉기');
      this.sanctuary.seat = {
        seatKindId: 'sand',
        mode: 'sit',
        buttonLabel: sandSitLbl,
        seatLabel: sandSitLbl,
        itemRef: null,
        propX: 0.0,
        propZ: 0.0,
        worldX: 0.0,
        worldY: gy + 0.16,
        worldZ: 0.0,
        faceAngle: 0.0
      };
    }
  }

  applyDefaultSanctuaryStarter(skipSave = true) {
    this.clearSanctuaryDecors(true, 'my_sanctuary');
    // 산책하며 의자(앉기)와 해변타올(눕기)을 모두 바로 체험할 수 있는 아늑한 기본 배치
    this.placeSanctuaryDecor('parasol', -0.90, -0.80, 0.25, true, 'my_sanctuary');
    this.placeSanctuaryDecor('beach_chair', 0.85, -0.42, -0.12, true, 'my_sanctuary');
    this.placeSanctuaryDecor('linen_towel', -2.92, 1.30, 0.22, true, 'my_sanctuary');
    this.refreshSanctuarySeat();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
  }

  _buildSanctuaryDecorMesh(kindDef, spaceKey = 'my_sanctuary') {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const isPrivateResort = spaceKey !== 'public';
    const matP = this._makeSoftMat(kindDef.primary, { roughness: 0.58 });
    const matS = this._makeSoftMat(kindDef.secondary, { roughness: 0.62 });
    const woodMat = this._makeSoftMat('#cfa97e', { roughness: 0.72 });
    const lightWoodMat = this._makeSoftMat('#e6cca8', { roughness: 0.68 });
    const teakMat = this._makeSoftMat('#b5835a', { roughness: 0.68 });
    const rattanMat = this._makeSoftMat('#dfc298', { roughness: 0.74 });
    const ivoryMat = this._makeSoftMat('#fffaf2', { roughness: 0.76 });

    const createPlumeriaFlower = (scale = 1.0) => {
      const fg = new THREE.Group();
      const petalMat = this._makeSoftMat('#ffffff', { roughness: 0.52 });
      const centerMat = this._makeSoftMat('#ffd166', { roughness: 0.45 });
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), petalMat);
        petal.scale.set(1.25, 0.34, 0.72);
        petal.position.set(Math.cos(a) * 0.038, 0, Math.sin(a) * 0.038);
        petal.rotation.y = -a;
        fg.add(petal);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), centerMat);
      center.position.y = 0.008;
      fg.add(center);
      fg.scale.setScalar(scale);
      return fg;
    };

    if (kindDef.id === 'parasol') {
      if (isPrivateResort) {
        // 🏖️ [개인 해변 리디자인] 라탄 태슬 파라솔: 티크 원목 기둥 + 라탄 돔 지붕 + 아이보리 프린지 태슬
        const pShade = this._createContactShadowDisc(1.58, 1.58, 0.62);
        pShade.position.set(-0.08, 0.012, 0);
        g.add(pShade);

        if (!this._sanctResortRattanParasolTex) {
          this._sanctResortRattanParasolTex = window.Game.createBakedTexture(256, 128, (ctx) => {
            ctx.fillStyle = '#dfc298';
            ctx.fillRect(0, 0, 256, 128);
            for (let y = 0; y < 128; y += 8) {
              ctx.fillStyle = (y / 8) % 2 === 0 ? '#c8a273' : '#e9d3b0';
              ctx.fillRect(0, y, 256, 4);
            }
            for (let x = 0; x < 256; x += 12) {
              ctx.fillStyle = 'rgba(181, 131, 90, 0.28)';
              ctx.fillRect(x, 0, 3, 128);
            }
          });
        }

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 2.38, 12), teakMat);
        pole.position.y = 1.16;
        pole.rotation.z = 0.08;
        pole.castShadow = true;
        g.add(pole);

        const canopyGroup = new THREE.Group();
        canopyGroup.position.set(-0.08, 1.92, 0);
        canopyGroup.rotation.z = 0.08;
        g.add(canopyGroup);

        const domeGeo = new THREE.SphereGeometry(1.46, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
        const dome = new THREE.Mesh(
          domeGeo,
          new THREE.MeshStandardMaterial({ map: this._sanctResortRattanParasolTex, side: THREE.DoubleSide, roughness: 0.72 })
        );
        dome.scale.set(1.0, 0.45, 1.0);
        dome.castShadow = true;
        canopyGroup.add(dome);

        const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.026, 8, 28), this._makeSoftMat('#c8a273', { roughness: 0.74 }));
        rimRing.rotation.x = Math.PI / 2;
        canopyGroup.add(rimRing);

        const tasselCount = 18;
        for (let t = 0; t < tasselCount; t++) {
          const ta = (t / tasselCount) * Math.PI * 2;
          const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.22, 8), ivoryMat);
          tassel.position.set(Math.cos(ta) * 1.44, -0.10, Math.sin(ta) * 1.44);
          canopyGroup.add(tassel);
        }

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), teakMat);
        finial.position.set(0, 0.68, 0);
        canopyGroup.add(finial);
      } else {
        // 🏖️ [메인 해변] 기존 해변 파라솔: 따뜻한 원목 기둥과 크림·코랄 스트라이프 린넨 그늘막
        const pShade = this._createContactShadowDisc(1.58, 1.58, 0.62);
        pShade.position.set(-0.08, 0.012, 0);
        g.add(pShade);

        if (!this._sanctParasolTex) {
          this._sanctParasolTex = window.Game.createBakedTexture(256, 128, (ctx) => {
            for (let i = 0; i < 8; i++) {
              ctx.fillStyle = i % 2 === 0 ? '#e58e7e' : '#fbf4e8';
              ctx.fillRect(i * 32, 0, 32, 128);
            }
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.fillRect(0, 114, 256, 14);
          });
        }
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 12), lightWoodMat);
        pole.position.y = 1.14;
        pole.rotation.z = 0.08;
        pole.castShadow = true;
        g.add(pole);

        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(1.48, 0.68, 24, 1, true),
          new THREE.MeshStandardMaterial({ map: this._sanctParasolTex, side: THREE.DoubleSide, roughness: 0.68 })
        );
        canopy.position.set(-0.09, 2.22, 0);
        canopy.rotation.z = 0.08;
        canopy.castShadow = true;
        g.add(canopy);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), lightWoodMat);
        finial.position.set(-0.12, 2.58, 0);
        g.add(finial);
      }
    } else if (kindDef.id === 'beach_chair') {
      if (isPrivateResort) {
        // 🛏️ [개인 해변 리디자인] 화이트 캐노피 데이베드: 대형 티크 원목 4주 프레임 + 푹신한 더블 매트리스 + 헤드보드 & 볼스터 베개 + 상단 루프 캐노피 & 4코너 쉬폰 커튼
        const cShade = this._createContactShadowDisc(1.56, 1.72, 0.72);
        cShade.position.set(0, 0.010, 0);
        g.add(cShade);

        const sheerMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.55,
          transparent: true,
          opacity: 0.80,
          side: THREE.DoubleSide
        });
        const mintPointMat = this._makeSoftMat('#8fd9ce', { roughness: 0.65 });
        const warmBeigeMat = this._makeSoftMat('#edd8bb', { roughness: 0.68 });

        // 하단 티크 원목 평상 데크 (폭 1.88m × 높이 0.12m × 길이 2.12m, 상단면 y = 0.24)
        const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 2.12), teakMat);
        baseDeck.position.set(0, 0.18, 0);
        baseDeck.castShadow = true;
        baseDeck.receiveShadow = true;
        g.add(baseDeck);

        // 푹신한 아이보리 호텔식 매트리스 (폭 1.72m × 높이 0.14m × 길이 1.96m, 상단면 y = 0.36)
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.96), ivoryMat);
        mattress.position.set(0, 0.29, 0);
        mattress.castShadow = true;
        mattress.receiveShadow = true;
        g.add(mattress);

        // 헤드보드 원목 패널 (머리쪽 -Z)
        const headBoard = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.42, 0.06), teakMat);
        headBoard.position.set(0, 0.42, -0.99);
        headBoard.castShadow = true;
        g.add(headBoard);

        // 캐릭터 머리가 정중앙에 포근하게 닿는 대형 볼스터 헤드 베개 (z = -0.58)
        const mainBolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.92, 10, 14), ivoryMat);
        mainBolster.rotation.z = Math.PI / 2;
        mainBolster.position.set(0, 0.43, -0.58);
        mainBolster.castShadow = true;
        g.add(mainBolster);

        // 헤드보드 뒤쪽을 받쳐주는 장식용 서브 쿠션 2개 (민트 & 웜베이지)
        [-0.44, 0.44].forEach((px, idx) => {
          const backPillow = new THREE.Mesh(
            new THREE.BoxGeometry(0.48, 0.26, 0.12),
            idx === 0 ? mintPointMat : warmBeigeMat
          );
          backPillow.position.set(px, 0.48, -0.82);
          backPillow.rotation.x = 0.24;
          backPillow.rotation.y = idx === 0 ? 0.08 : -0.08;
          backPillow.castShadow = true;
          g.add(backPillow);
        });

        // 4모서리 원목 다리 & 대형 4주 캐노피 기둥 (높이 2.16m, 상단 y = 2.18m)
        const postX = 0.88;
        const postZ = 1.00;
        const postTopY = 2.18;
        [[-postX, -postZ], [postX, -postZ], [-postX, postZ], [postX, postZ]].forEach(([px, pz]) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 2.16, 12), teakMat);
          post.position.set(px, 1.10, pz);
          post.castShadow = true;
          g.add(post);

          // 기둥 하단 받침목
          const footBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.12, 10), teakMat);
          footBlock.position.set(px, 0.06, pz);
          g.add(footBlock);
        });

        // 상단 4면 테두리 원목 프레임 바 (y = 2.18)
        [-postZ, postZ].forEach((bz) => {
          const topBarX = new THREE.Mesh(new THREE.BoxGeometry(postX * 2 + 0.10, 0.06, 0.06), teakMat);
          topBarX.position.set(0, postTopY, bz);
          topBarX.castShadow = true;
          g.add(topBarX);
        });
        [-postX, postX].forEach((bx) => {
          const topBarZ = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, postZ * 2 + 0.10), teakMat);
          topBarZ.position.set(bx, postTopY, 0);
          topBarZ.castShadow = true;
          g.add(topBarZ);
        });

        // 상단 리조트 루프 캐노피 천장 패브릭 (부드럽게 드리워진 반투명 화이트 천장)
        const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(postX * 2 - 0.04, 0.025, postZ * 2 - 0.04), sheerMat);
        roofCanopy.position.set(0, postTopY - 0.02, 0);
        g.add(roofCanopy);

        // 4모서리 기둥을 따라 우아하게 묶인 화이트 쉬폰 드레이프 커튼 + 리본 타이백
        [[-postX, -postZ], [postX, -postZ], [-postX, postZ], [postX, postZ]].forEach(([cx, cz]) => {
          const signX = cx < 0 ? -1 : 1;
          const signZ = cz < 0 ? -1 : 1;
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.15, 1.76, 10, 1, true), sheerMat);
          drape.position.set(cx - signX * 0.04, 1.26, cz - signZ * 0.04);
          drape.rotation.z = signX * 0.045;
          drape.rotation.x = -signZ * 0.035;
          g.add(drape);

          const tieBand = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.016, 8, 16), rattanMat);
          tieBand.rotation.x = Math.PI / 2;
          tieBand.position.set(cx - signX * 0.03, 0.92, cz - signZ * 0.03);
          g.add(tieBand);
        });
      } else {
        // 🪑 [메인 해변] 기존 해변 캔버스의자
        const cShade = this._createContactShadowDisc(0.68, 0.78, 0.68);
        cShade.position.set(0, 0.012, 0.02);
        g.add(cShade);

        if (!this._sanctChairTex) {
          this._sanctChairTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            const cols = ['#74c7d6', '#fffaf2', '#74c7d6', '#fffaf2', '#74c7d6'];
            const sw = 128 / cols.length;
            cols.forEach((c, i) => {
              ctx.fillStyle = c;
              ctx.fillRect(i * sw, 0, sw, 128);
            });
          });
        }
        const canvasMat = new THREE.MeshStandardMaterial({ map: this._sanctChairTex, roughness: 0.76, side: THREE.DoubleSide });
        [-0.44, 0.44].forEach(lx => {
          const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 1.12), woodMat);
          legFront.position.set(lx, 0.24, 0.05);
          legFront.rotation.x = 0.24;
          g.add(legFront);

          const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.96, 0.065), woodMat);
          legBack.position.set(lx, 0.44, -0.34);
          legBack.rotation.x = -0.36;
          g.add(legBack);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.68), lightWoodMat);
          arm.position.set(lx, 0.46, 0.02);
          g.add(arm);
        });

        const seatSling = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.055, 0.72), canvasMat);
        seatSling.position.set(0, 0.27, 0.14);
        seatSling.rotation.x = -0.08;
        seatSling.castShadow = true;
        g.add(seatSling);

        const backSling = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.74, 0.05), canvasMat);
        backSling.position.set(0, 0.58, -0.28);
        backSling.rotation.x = -0.36;
        backSling.castShadow = true;
        g.add(backSling);

        const headPillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 8, 10), this._makeSoftMat('#fffaf2'));
        headPillow.rotation.z = Math.PI / 2;
        headPillow.position.set(0, 0.84, -0.35);
        g.add(headPillow);
      }
    } else if (kindDef.id === 'hammock') {
      const hShade = this._createContactShadowDisc(1.22, 0.78, 0.66);
      hShade.position.set(0, 0.010, 0);
      g.add(hShade);

      if (isPrivateResort) {
        // 🏝️ [개인 해변 리디자인] 마크라메 레이스 해먹: 아치형 원목 스탠드 + 보헤미안 크림 마크라메 그물 + 레이스 프린지 + 라탄 쿠션
        const archWoodMat = this._makeSoftMat('#b07d52', { roughness: 0.72 });
        if (!this._sanctResortMacrameTex) {
          this._sanctResortMacrameTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            ctx.fillStyle = '#faf3e8';
            ctx.fillRect(0, 0, 128, 128);
            ctx.strokeStyle = '#d9c09e';
            ctx.lineWidth = 3;
            for (let i = -128; i < 256; i += 20) {
              ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke();
            }
            ctx.fillStyle = '#fffaf2';
            for (let y = 10; y < 128; y += 20) {
              for (let x = 10; x < 128; x += 20) {
                ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
              }
            }
          });
        }
        const macrameMat = new THREE.MeshStandardMaterial({
          map: this._sanctResortMacrameTex,
          roughness: 0.80,
          side: THREE.DoubleSide
        });

        [-0.24, 0.24].forEach(zf => {
          const baseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.56, 10), archWoodMat);
          baseBar.rotation.z = Math.PI / 2;
          baseBar.position.set(0, 0.05, zf);
          g.add(baseBar);
        });
        [-1, 1].forEach(dir => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.054, 0.98, 10), archWoodMat);
          post.position.set(dir * 0.94, 0.38, 0);
          post.rotation.z = -dir * 0.56;
          post.castShadow = true;
          g.add(post);

          const spreader = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.76, 10), teakMat);
          spreader.rotation.x = Math.PI / 2;
          spreader.position.set(dir * 0.84, 0.56, 0);
          g.add(spreader);

          [-0.24, -0.08, 0.08, 0.24].forEach(rz => {
            const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.35, 6), ivoryMat);
            rope.position.set(dir * 1.00, 0.64, rz * 0.7);
            rope.rotation.z = -dir * 0.82;
            g.add(rope);
          });
        });

        const bedGeo = new THREE.PlaneGeometry(1.66, 0.76, 18, 6);
        bedGeo.rotateX(-Math.PI / 2);
        const bPos = bedGeo.attributes.position;
        for (let i = 0; i < bPos.count; i++) {
          const bx = bPos.getX(i);
          const bz = bPos.getZ(i);
          const u = bx / 0.83;
          const v = bz / 0.38;
          const sagY = 0.30 + (u * u) * 0.25 + (v * v) * 0.05;
          bPos.setY(i, sagY);
        }
        bedGeo.computeVertexNormals();
        const bedMesh = new THREE.Mesh(bedGeo, macrameMat);
        bedMesh.castShadow = true;
        g.add(bedMesh);

        // 양옆 보헤미안 레이스 프린지 매듭 장식
        for (let f = -3; f <= 3; f++) {
          const fx = f * 0.21;
          const u = fx / 0.83;
          const edgeY = 0.30 + (u * u) * 0.25 + 0.05;
          [-0.38, 0.38].forEach(fz => {
            const fringe = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), ivoryMat);
            fringe.position.set(fx, edgeY - 0.06, fz);
            fringe.rotation.x = Math.PI;
            g.add(fringe);
          });
        }

        const roundCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 16), rattanMat);
        roundCushion.rotation.z = -0.35;
        roundCushion.position.set(-0.54, 0.45, 0);
        g.add(roundCushion);
      } else {
        // 🏝️ [메인 해변] 기존 해변 해먹
        if (!this._sanctHammockTex) {
          this._sanctHammockTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            const cols = ['#fdf6ea', '#88dcd2', '#fdf6ea', '#f4b5a4', '#fdf6ea', '#88dcd2', '#fdf6ea'];
            const sw = 128 / cols.length;
            cols.forEach((c, i) => {
              ctx.fillStyle = c;
              ctx.fillRect(0, i * sw, 128, sw);
            });
          });
        }
        const hammockFabricMat = new THREE.MeshStandardMaterial({
          map: this._sanctHammockTex,
          roughness: 0.78,
          side: THREE.DoubleSide
        });

        [-0.24, 0.24].forEach(zf => {
          const baseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.56, 10), woodMat);
          baseBar.rotation.z = Math.PI / 2;
          baseBar.position.set(0, 0.05, zf);
          g.add(baseBar);
        });
        [-1, 1].forEach(dir => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.96, 10), woodMat);
          post.position.set(dir * 0.94, 0.38, 0);
          post.rotation.z = -dir * 0.56;
          post.castShadow = true;
          g.add(post);

          const spreader = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.74, 10), lightWoodMat);
          spreader.rotation.x = Math.PI / 2;
          spreader.position.set(dir * 0.84, 0.56, 0);
          g.add(spreader);

          [-0.22, 0, 0.22].forEach(rz => {
            const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 6), this._makeSoftMat('#f7efe2'));
            rope.position.set(dir * 1.00, 0.64, rz * 0.7);
            rope.rotation.z = -dir * 0.82;
            g.add(rope);
          });
        });

        const bedGeo = new THREE.PlaneGeometry(1.66, 0.76, 18, 6);
        bedGeo.rotateX(-Math.PI / 2);
        const bPos = bedGeo.attributes.position;
        for (let i = 0; i < bPos.count; i++) {
          const bx = bPos.getX(i);
          const bz = bPos.getZ(i);
          const u = bx / 0.83;
          const v = bz / 0.38;
          const sagY = 0.30 + (u * u) * 0.25 + (v * v) * 0.05;
          bPos.setY(i, sagY);
        }
        bedGeo.computeVertexNormals();
        const bedMesh = new THREE.Mesh(bedGeo, hammockFabricMat);
        bedMesh.castShadow = true;
        g.add(bedMesh);

        const hPillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 8, 10), this._makeSoftMat('#fffaf2'));
        hPillow.rotation.x = Math.PI / 2;
        hPillow.rotation.z = 0.24;
        hPillow.position.set(-0.54, 0.44, 0);
        g.add(hPillow);
      }
    } else if (kindDef.id === 'shell_set') {
      // 🐚 아기자기 조개들: 모래 위에 소담하게 모아둔 가리비·소라·별불가사리 꾸러미
      const s1 = this._buildSingleShellOrnamentMesh(BEACH_SHELL_KINDS[0]);
      s1.position.set(-0.20, 0.01, 0.08);
      s1.rotation.y = 0.4;
      s1.scale.setScalar(1.18);
      g.add(s1);

      const s2 = this._buildSingleShellOrnamentMesh(BEACH_SHELL_KINDS[1]);
      s2.position.set(0.22, 0.01, -0.10);
      s2.rotation.y = -0.7;
      s2.scale.setScalar(1.12);
      g.add(s2);

      const s3 = this._buildSingleShellOrnamentMesh(BEACH_SHELL_KINDS[2]);
      s3.position.set(0.04, 0.01, 0.24);
      s3.rotation.y = 1.1;
      s3.scale.setScalar(1.08);
      g.add(s3);
    } else if (kindDef.id === 'linen_towel') {
      if (isPrivateResort) {
        // 🧺 [개인 해변 리디자인] 원형 라탄 러그 & 코코넛: 라탄·레이스 원형 러그 + 트레이 위 코코넛 음료 & 밀짚모자
        const tShade = this._createContactShadowDisc(1.02, 1.02, 0.66);
        tShade.position.y = 0.006;
        g.add(tShade);

        if (!this._sanctResortRoundRugTex) {
          this._sanctResortRoundRugTex = window.Game.createBakedTexture(256, 256, (ctx) => {
            ctx.fillStyle = '#ebd5b3';
            ctx.fillRect(0, 0, 256, 256);
            ctx.strokeStyle = '#c8a273';
            ctx.lineWidth = 5;
            for (let r = 24; r <= 120; r += 16) {
              ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.fillStyle = '#fffdf9';
            ctx.beginPath(); ctx.arc(128, 128, 72, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#dfc298';
            ctx.setLineDash([6, 5]);
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(128, 128, 66, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          });
        }
        const rugMat = new THREE.MeshStandardMaterial({ map: this._sanctResortRoundRugTex, roughness: 0.84 });
        const rugMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.94, 0.032, 28), rugMat);
        rugMesh.position.y = 0.018;
        rugMesh.receiveShadow = true;
        g.add(rugMesh);

        const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.42, 8, 10), ivoryMat);
        pillow.rotation.z = Math.PI / 2;
        pillow.position.set(0, 0.09, -0.56);
        g.add(pillow);

        // 가장자리 원목 트레이 + 빨대 꽂힌 코코넛 음료 + 밀짚모자
        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.03, 18), teakMat);
        tray.position.set(0.62, 0.045, 0.26);
        g.add(tray);

        const cocoShell = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), this._makeSoftMat('#6f4e37', { roughness: 0.76 }));
        cocoShell.position.set(0.56, 0.14, 0.28);
        g.add(cocoShell);

        const cocoTop = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 12), this._makeSoftMat('#fffdf9'));
        cocoTop.position.set(0.56, 0.21, 0.28);
        g.add(cocoTop);

        const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 8), this._makeSoftMat('#52b788'));
        straw.position.set(0.59, 0.27, 0.28);
        straw.rotation.z = -0.35;
        g.add(straw);

        const strawMat = this._makeSoftMat('#f3d59b', { roughness: 0.72 });
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.02, 16), strawMat);
        hatBrim.position.set(0.66, 0.045, -0.26);
        g.add(hatBrim);
        const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.09, 14), strawMat);
        hatCrown.position.set(0.66, 0.09, -0.26);
        g.add(hatCrown);
      } else {
        // 🧺 [메인 해변] 기존 린넨 비치타올
        const tShade = this._createContactShadowDisc(0.72, 1.12, 0.66);
        tShade.position.y = 0.006;
        g.add(tShade);

        if (!this._sanctTowelTex) {
          this._sanctTowelTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            const cols = ['#8ad4c8', '#fffaf2', '#ffb8c9', '#fffaf2', '#8ad4c8', '#fffaf2'];
            const sw = 128 / cols.length;
            cols.forEach((c, i) => {
              ctx.fillStyle = c;
              ctx.fillRect(i * sw, 0, sw, 128);
            });
          });
        }
        const towelMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.98, 0.04, 1.78),
          new THREE.MeshStandardMaterial({ map: this._sanctTowelTex, roughness: 0.82 })
        );
        towelMesh.position.y = 0.025;
        towelMesh.receiveShadow = true;
        g.add(towelMesh);

        const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.44, 8, 10), matS);
        pillow.rotation.z = Math.PI / 2;
        pillow.position.set(0, 0.10, -0.48);
        g.add(pillow);
      }
    } else if (kindDef.id === 'palm_tree') {
      // 🌴 해변 야자수: 매끈하게 휘어진 일체형 원목 줄기와 아치형 야자수 잎, 코코넛 열매
      const pShade = this._createContactShadowDisc(1.52, 1.52, 0.56);
      pShade.position.set(0.18, 0.012, 0.06);
      g.add(pShade);

      const trunkMat = this._makeSoftMat('#cfa67c', { roughness: 0.78 });
      const collarMat = this._makeSoftMat('#b5885c', { roughness: 0.80 });
      const leafMat = this._makeSoftMat('#58c46c', { roughness: 0.56, side: THREE.DoubleSide });
      const leafLightMat = this._makeSoftMat('#78d87e', { roughness: 0.54, side: THREE.DoubleSide });
      const cocoMat = this._makeSoftMat('#8d5b34', { roughness: 0.65 });

      const trunkGeo = new THREE.CylinderGeometry(0.11, 0.23, 2.75, 16, 18);
      const tPos = trunkGeo.attributes.position;
      for (let i = 0; i < tPos.count; i++) {
        const py = tPos.getY(i);
        const u = (py + 1.375) / 2.75;
        const bendX = Math.pow(u, 1.65) * 0.36;
        const bendZ = Math.sin(u * Math.PI) * 0.08;
        const groove = 1.0 + Math.sin(u * Math.PI * 12) * 0.028;
        tPos.setX(i, tPos.getX(i) * groove + bendX);
        tPos.setZ(i, tPos.getZ(i) * groove + bendZ);
      }
      trunkGeo.computeVertexNormals();
      const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
      trunkMesh.position.y = 1.34;
      trunkMesh.castShadow = true;
      g.add(trunkMesh);

      const crown = new THREE.Group();
      crown.position.set(0.36, 2.68, 0.0);
      crown.rotation.z = -0.14;
      g.add(crown);

      const collar = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), collarMat);
      collar.scale.set(1.1, 0.78, 1.1);
      crown.add(collar);

      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2 + 0.4;
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), cocoMat);
        coco.scale.set(0.95, 1.12, 0.95);
        coco.position.set(Math.cos(ca) * 0.15, -0.10, Math.sin(ca) * 0.15);
        crown.add(coco);
      }

      if (!this._sanctPalmFrondGeo) {
        const fGeo = new THREE.PlaneGeometry(0.46, 1.56, 7, 14);
        fGeo.translate(0, 0.78, 0);
        fGeo.rotateX(Math.PI * 0.5);
        const fp = fGeo.attributes.position;
        for (let i = 0; i < fp.count; i++) {
          const lx = fp.getX(i);
          const lz = fp.getZ(i);
          const u = Math.max(0, Math.min(1, lz / 1.56));
          const widthEnv = Math.sin(Math.pow(u, 0.68) * Math.PI) * (1.0 - u * 0.16);
          const notch = 1.0 - Math.abs(Math.sin(u * Math.PI * 6.5)) * 0.14 * (u > 0.1 ? 1 : 0);
          const nx = lx * widthEnv * notch;
          const archY = Math.sin(u * Math.PI * 0.76) * 0.24 - Math.pow(u, 2.15) * 0.62 - Math.abs(nx) * 0.16;
          fp.setXYZ(i, nx, archY, lz * (1.0 - u * 0.08));
        }
        fGeo.computeVertexNormals();
        this._sanctPalmFrondGeo = fGeo;
      }

      for (let f = 0; f < 7; f++) {
        const fa = (f / 7) * Math.PI * 2;
        const frond = new THREE.Mesh(this._sanctPalmFrondGeo, f % 2 === 0 ? leafMat : leafLightMat);
        frond.rotation.y = fa;
        frond.rotation.x = -0.12;
        frond.castShadow = true;
        crown.add(frond);
      }
      for (let f = 0; f < 4; f++) {
        const fa = (f / 4) * Math.PI * 2 + 0.45;
        const topFrond = new THREE.Mesh(this._sanctPalmFrondGeo, leafLightMat);
        topFrond.scale.set(0.76, 0.78, 0.72);
        topFrond.position.y = 0.06;
        topFrond.rotation.y = fa;
        topFrond.rotation.x = -0.34;
        crown.add(topFrond);
      }
    } else if (kindDef.id === 'sandcastle') {
      const sShade = this._createContactShadowDisc(0.95, 0.95, 0.66);
      sShade.position.y = 0.008;
      g.add(sShade);

      if (isPrivateResort) {
        // 🏮 [개인 해변 리디자인] 산호석 미니 등대 정원: 화이트 산호석 탑 + 라탄 베이지 지붕 + 따뜻한 등불 + 조개·플루메리아 화단
        const coralStoneMat = this._makeSoftMat('#fdfaf5', { roughness: 0.86 });
        const stoneBaseMat = this._makeSoftMat('#efe8dc', { roughness: 0.88 });
        const rattanRoofMat = this._makeSoftMat('#d4a373', { roughness: 0.72 });

        const baseDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.14, 18), stoneBaseMat);
        baseDeck.position.y = 0.07;
        baseDeck.receiveShadow = true;
        g.add(baseDeck);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.78, 18), coralStoneMat);
        tower.position.y = 0.50;
        tower.castShadow = true;
        g.add(tower);

        const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 12), teakMat);
        doorArch.position.set(0, 0.24, 0.30);
        g.add(doorArch);

        const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.31, 0.06, 18), teakMat);
        gallery.position.y = 0.90;
        g.add(gallery);

        const lanternMat = new THREE.MeshStandardMaterial({
          color: 0xffe599,
          emissive: 0xffd166,
          emissiveIntensity: 0.72,
          roughness: 0.25
        });
        const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.20, 14), lanternMat);
        lanternGlass.position.y = 1.02;
        g.add(lanternGlass);

        for (let p = 0; p < 4; p++) {
          const pa = (p / 4) * Math.PI * 2 + Math.PI * 0.25;
          const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), teakMat);
          lPost.position.set(Math.cos(pa) * 0.23, 1.02, Math.sin(pa) * 0.23);
          g.add(lPost);
        }

        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 18), rattanRoofMat);
        roof.position.y = 1.24;
        roof.castShadow = true;
        g.add(roof);

        const capFinial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), teakMat);
        capFinial.position.y = 1.40;
        g.add(capFinial);

        // 하단 플루메리아 꽃 화단
        const gardenAngles = [0.5, 2.0, 3.6, 5.1];
        gardenAngles.forEach((ga, idx) => {
          const fl = createPlumeriaFlower(1.25);
          fl.position.set(Math.cos(ga) * 0.56, 0.14, Math.sin(ga) * 0.56);
          fl.rotation.x = 0.22 * (idx % 2 === 0 ? 1 : -1);
          g.add(fl);
        });
      } else {
        // 🏰 [메인 해변] 기존 산호 모래성
        const sandMat = this._makeSoftMat('#edd2a8', { roughness: 0.88 });
        const towerMat = this._makeSoftMat('#f5dec0', { roughness: 0.85 });
        const roofPinkMat = this._makeSoftMat('#ff9ebb', { roughness: 0.56 });
        const roofCoralMat = this._makeSoftMat('#ff758f', { roughness: 0.54 });
        const flagMat = this._makeSoftMat('#64dfdf', { roughness: 0.48, side: THREE.DoubleSide });
        const doorMat = this._makeSoftMat('#b58d5c', { roughness: 0.90 });

        const baseMound = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.16, 20), sandMat);
        baseMound.position.y = 0.08;
        g.add(baseMound);

        const wallKeep = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.76), sandMat);
        wallKeep.position.y = 0.28;
        wallKeep.castShadow = true;
        g.add(wallKeep);

        const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 12), doorMat);
        doorArch.position.set(0, 0.19, 0.35);
        g.add(doorArch);

        const corners = [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]];
        corners.forEach(([cx, cz]) => {
          const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 14), towerMat);
          tw.position.set(cx, 0.34, cz);
          tw.castShadow = true;
          g.add(tw);

          const roof = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.22, 14), roofPinkMat);
          roof.position.set(cx, 0.68, cz);
          g.add(roof);
        });

        const centerTower = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.62, 16), towerMat);
        centerTower.position.y = 0.46;
        centerTower.castShadow = true;
        g.add(centerTower);

        const centerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.28, 16), roofCoralMat);
        centerRoof.position.y = 0.90;
        g.add(centerRoof);

        const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 8), lightWoodMat);
        flagPole.position.y = 1.14;
        g.add(flagPole);

        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), flagMat);
        flag.position.set(0.11, 1.22, 0);
        g.add(flag);

        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.20, 14), this._makeSoftMat('#ffd166', { roughness: 0.48 }));
        bucket.position.set(0.58, 0.12, 0.38);
        bucket.rotation.z = -0.12;
        g.add(bucket);
      }
    } else if (kindDef.id === 'surfboard_rack') {
      const bShade = this._createContactShadowDisc(0.95, 0.72, 0.62);
      bShade.position.y = 0.008;
      g.add(bShade);

      if (isPrivateResort) {
        // 🏄 [개인 해변 리디자인] 우드 롱보드 & 플루메리아: 티크·코아 우드 스트라이프 롱보드 2개 + 대나무 거치대 + 플루메리아 꽃
        if (!this._sanctResortWoodBoard1Tex) {
          this._sanctResortWoodBoard1Tex = window.Game.createBakedTexture(128, 256, (ctx) => {
            ctx.fillStyle = '#c99364';
            ctx.fillRect(0, 0, 128, 256);
            ctx.fillStyle = '#b57b4c';
            ctx.fillRect(24, 0, 14, 256);
            ctx.fillRect(90, 0, 14, 256);
            ctx.fillStyle = '#fff8ee';
            ctx.fillRect(52, 0, 24, 256);
            ctx.fillStyle = '#8d5b34';
            ctx.fillRect(61, 0, 6, 256);
          });
          this._sanctResortWoodBoard2Tex = window.Game.createBakedTexture(128, 256, (ctx) => {
            ctx.fillStyle = '#b07d52';
            ctx.fillRect(0, 0, 128, 256);
            ctx.fillStyle = '#d4a373';
            ctx.fillRect(20, 0, 18, 256);
            ctx.fillRect(90, 0, 18, 256);
            ctx.fillStyle = '#fff8ee';
            ctx.fillRect(50, 0, 28, 256);
            ctx.fillStyle = '#dfc298';
            ctx.fillRect(59, 0, 10, 256);
          });
        }

        // 대나무 거치대 프레임
        const bambooMat = this._makeSoftMat('#c8a273', { roughness: 0.66 });
        [-0.46, 0.46].forEach(bx => {
          const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.56, 8), bambooMat);
          foot.rotation.x = Math.PI / 2;
          foot.position.set(bx, 0.03, 0);
          g.add(foot);
          const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.92, 8), bambooMat);
          upright.position.set(bx, 0.48, -0.18);
          g.add(upright);
        });
        const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.04, 8), bambooMat);
        crossBar.rotation.z = Math.PI / 2;
        crossBar.position.set(0, 0.84, -0.18);
        g.add(crossBar);

        const makeWoodBoard = (tex, bx, bz, rotZ, rotY, hScale = 1.0) => {
          const bGeo = new THREE.CapsuleGeometry(0.24, 1.18 * hScale, 10, 16);
          const board = new THREE.Mesh(
            bGeo,
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05 })
          );
          board.scale.set(1.0, 1.0, 0.22);
          board.position.set(bx, 0.78 * hScale, bz);
          board.rotation.set(-0.14, rotY, rotZ);
          board.castShadow = true;
          g.add(board);
        };
        makeWoodBoard(this._sanctResortWoodBoard1Tex, -0.24, -0.02, 0.12, 0.16, 1.04);
        makeWoodBoard(this._sanctResortWoodBoard2Tex, 0.26, 0.06, -0.14, -0.18, 0.92);

        const f1 = createPlumeriaFlower(1.45);
        f1.position.set(-0.34, 1.24, 0.05);
        f1.rotation.x = 1.3;
        g.add(f1);
        const f2 = createPlumeriaFlower(1.25);
        f2.position.set(0.34, 1.12, 0.10);
        f2.rotation.x = 1.3;
        g.add(f2);
        const f3 = createPlumeriaFlower(1.15);
        f3.position.set(0.02, 0.05, 0.28);
        g.add(f3);
      } else {
        // 🏄 [메인 해변] 기존 서핑보드 세트
        if (!this._sanctSurfMintTex) {
          this._sanctSurfMintTex = window.Game.createBakedTexture(128, 256, (ctx) => {
            ctx.fillStyle = '#72efdd';
            ctx.fillRect(0, 0, 128, 256);
            ctx.fillStyle = '#fffaf2';
            ctx.fillRect(50, 0, 28, 256);
            ctx.fillStyle = '#ff9ebb';
            ctx.fillRect(59, 0, 10, 256);
          });
          this._sanctSurfCoralTex = window.Game.createBakedTexture(128, 256, (ctx) => {
            ctx.fillStyle = '#ff9ebb';
            ctx.fillRect(0, 0, 128, 256);
            ctx.fillStyle = '#fffaf2';
            ctx.fillRect(48, 0, 32, 256);
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(58, 0, 12, 256);
          });
        }

        const makeBoard = (tex, bx, bz, rotZ, rotY, hScale = 1.0) => {
          const bGeo = new THREE.CapsuleGeometry(0.24, 1.18 * hScale, 10, 16);
          const board = new THREE.Mesh(
            bGeo,
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.04 })
          );
          board.scale.set(1.0, 1.0, 0.22);
          board.position.set(bx, 0.78 * hScale, bz);
          board.rotation.set(-0.14, rotY, rotZ);
          board.castShadow = true;
          g.add(board);
        };
        makeBoard(this._sanctSurfMintTex, -0.24, -0.04, 0.14, 0.18, 1.04);
        makeBoard(this._sanctSurfCoralTex, 0.26, 0.05, -0.16, -0.22, 0.92);
      }
    } else if (kindDef.id === 'picnic_set') {
      const pShade = this._createContactShadowDisc(1.36, 1.36, 0.66);
      pShade.position.y = 0.006;
      g.add(pShade);

      if (isPrivateResort) {
        // 🧺 [개인 해변 리디자인] 발리 좌식 티 테이블: 아이보리 린넨 매트 + 원목 좌식 테이블 + 라탄 방석 2개 + 2단 과일 플래터 & 티포트
        if (!this._sanctResortLinenMatTex) {
          this._sanctResortLinenMatTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            ctx.fillStyle = '#fffaf2';
            ctx.fillRect(0, 0, 128, 128);
            ctx.strokeStyle = '#eadbc6';
            ctx.lineWidth = 4;
            ctx.strokeRect(8, 8, 112, 112);
            ctx.strokeStyle = '#dfc298';
            ctx.lineWidth = 2;
            ctx.strokeRect(14, 14, 100, 100);
          });
        }
        const matMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.78, 0.032, 1.58),
          new THREE.MeshStandardMaterial({ map: this._sanctResortLinenMatTex, roughness: 0.84 })
        );
        matMesh.position.y = 0.018;
        matMesh.receiveShadow = true;
        g.add(matMesh);

        // 둥근 라탄 방석 2개 (앞쪽 좌석 자리 & 옆/대각선 자리)
        [[0.06, 0.30], [-0.58, -0.24]].forEach(([cx, cz]) => {
          const cushionBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.055, 18), rattanMat);
          cushionBase.position.set(cx, 0.058, cz);
          cushionBase.castShadow = true;
          g.add(cushionBase);
          const cushionTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 18), ivoryMat);
          cushionTop.position.set(cx, 0.088, cz);
          g.add(cushionTop);
        });

        // 낮은 티크 원목 좌식 테이블 (z = -0.30)
        const tableWoodMat = this._makeSoftMat('#a97449', { roughness: 0.70 });
        const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.055, 0.56), tableWoodMat);
        tableTop.position.set(0.06, 0.24, -0.30);
        tableTop.castShadow = true;
        g.add(tableTop);

        [[-0.30, -0.50], [0.42, -0.50], [-0.30, -0.10], [0.42, -0.10]].forEach(([lx, lz]) => {
          const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.21, 10), tableWoodMat);
          tLeg.position.set(lx, 0.125, lz);
          g.add(tLeg);
        });

        // 2단 라탄 트레이 + 열대과일 플래터 (망고, 용과, 코코넛)
        const tierRattanMat = this._makeSoftMat('#c8a273', { roughness: 0.72 });
        const tierBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.024, 16), tierRattanMat);
        tierBottom.position.set(0.20, 0.28, -0.30);
        g.add(tierBottom);
        const tierStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), teakMat);
        tierStem.position.set(0.20, 0.36, -0.30);
        g.add(tierStem);
        const tierTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.02, 16), tierRattanMat);
        tierTop.position.set(0.20, 0.43, -0.30);
        g.add(tierTop);

        const mango = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), this._makeSoftMat('#ffb703'));
        mango.scale.set(1.2, 0.9, 0.9);
        mango.position.set(0.13, 0.32, -0.26);
        g.add(mango);
        const dragonfruit = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), this._makeSoftMat('#ff5d8f'));
        dragonfruit.position.set(0.26, 0.32, -0.33);
        g.add(dragonfruit);
        const miniCoco = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), this._makeSoftMat('#6f4e37'));
        miniCoco.position.set(0.20, 0.48, -0.30);
        g.add(miniCoco);

        // 화이트 세라믹 티포트 & 찻잔
        const ceramicMat = this._makeSoftMat('#ffffff', { roughness: 0.26 });
        const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), ceramicMat);
        teapot.scale.set(1.0, 0.86, 1.0);
        teapot.position.set(-0.16, 0.33, -0.32);
        g.add(teapot);
        const potLid = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), ceramicMat);
        potLid.position.set(-0.16, 0.41, -0.32);
        g.add(potLid);
        const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.048, 10), ceramicMat);
        cup1.position.set(-0.04, 0.29, -0.18);
        g.add(cup1);
      } else {
        // 🧺 [메인 해변] 기존 피크닉 매트
        if (!this._sanctPicnicMatTex) {
          this._sanctPicnicMatTex = window.Game.createBakedTexture(128, 128, (ctx) => {
            const sz = 16;
            for (let y = 0; y < 8; y++) {
              for (let x = 0; x < 8; x++) {
                ctx.fillStyle = (x + y) % 2 === 0 ? '#fffaf2' : ((x % 2 === 0) ? '#ffb3c6' : '#ffd6e0');
                ctx.fillRect(x * sz, y * sz, sz, sz);
              }
            }
          });
        }
        const matMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.76, 0.035, 1.56),
          new THREE.MeshStandardMaterial({ map: this._sanctPicnicMatTex, roughness: 0.84 })
        );
        matMesh.position.y = 0.02;
        matMesh.receiveShadow = true;
        g.add(matMesh);

        const basketMat = this._makeSoftMat('#d8a674', { roughness: 0.74 });
        const basket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), basketMat);
        basket.position.set(-0.44, 0.17, -0.34);
        basket.rotation.y = 0.28;
        basket.castShadow = true;
        g.add(basket);
        const bLid = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.05, 0.37), lightWoodMat);
        bLid.position.set(-0.44, 0.32, -0.34);
        bLid.rotation.y = 0.28;
        g.add(bLid);
        const bHandle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 16, Math.PI), basketMat);
        bHandle.position.set(-0.44, 0.34, -0.34);
        bHandle.rotation.y = 0.28;
        g.add(bHandle);

        const strawMat = this._makeSoftMat('#f3d59b', { roughness: 0.72 });
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.025, 18), strawMat);
        hatBrim.position.set(0.42, 0.05, -0.28);
        g.add(hatBrim);
        const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 16), strawMat);
        hatCrown.position.set(0.42, 0.12, -0.28);
        g.add(hatCrown);
        const hatRibbon = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.182, 0.04, 16), this._makeSoftMat('#ff758f'));
        hatRibbon.position.set(0.42, 0.08, -0.28);
        g.add(hatRibbon);

        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.03, 16), lightWoodMat);
        tray.position.set(0.05, 0.05, -0.18);
        g.add(tray);
        const fruit1 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), this._makeSoftMat('#ffb703'));
        fruit1.position.set(0.0, 0.11, -0.18);
        g.add(fruit1);
        const fruit2 = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), this._makeSoftMat('#ff5d8f'));
        fruit2.position.set(0.11, 0.10, -0.14);
        g.add(fruit2);
      }
    } else if (kindDef.id === 'flamingo_tube') {
      const fShade = this._createContactShadowDisc(1.08, 0.96, 0.62);
      fShade.position.y = 0.008;
      g.add(fShade);

      if (isPrivateResort) {
        // 🦢 [개인 해변 리디자인] 화이트 스완 & 진주 튜브: 골드 왕관 화이트 스완 + 진주빛 핑크 조개 비치볼
        const swanWhiteMat = this._makeSoftMat('#ffffff', { roughness: 0.24 });
        const swanFeatherMat = this._makeSoftMat('#f8fafc', { roughness: 0.30 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.28, metalness: 0.35 });
        const eyeMat = this._makeSoftMat('#374151', { roughness: 0.35 });

        const torus = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.19, 16, 28), swanWhiteMat);
        torus.rotation.x = Math.PI / 2;
        torus.position.set(-0.10, 0.19, 0);
        torus.castShadow = true;
        g.add(torus);

        // S자 백조 목
        const neckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.34, 12), swanWhiteMat);
        neckLower.position.set(-0.10, 0.42, 0.38);
        neckLower.rotation.x = 0.32;
        neckLower.castShadow = true;
        g.add(neckLower);

        const neckUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.30, 12), swanWhiteMat);
        neckUpper.position.set(-0.10, 0.68, 0.44);
        neckUpper.rotation.x = -0.16;
        neckUpper.castShadow = true;
        g.add(neckUpper);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), swanWhiteMat);
        head.position.set(-0.10, 0.82, 0.42);
        g.add(head);

        // 골드 부리 & 미니 골드 왕관
        const goldBeak = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.14, 10), goldMat);
        goldBeak.rotation.x = Math.PI * 0.56;
        goldBeak.position.set(-0.10, 0.80, 0.54);
        g.add(goldBeak);

        const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.035, 12), goldMat);
        crownBand.position.set(-0.10, 0.93, 0.42);
        g.add(crownBand);
        [-0.035, 0, 0.035].forEach((cx, ci) => {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 6), goldMat);
          spike.position.set(-0.10 + cx, 0.96, 0.42 + (ci === 1 ? 0.025 : -0.015));
          g.add(spike);
        });

        [-0.08, 0.08].forEach((ex, idx) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
          eye.position.set(-0.10 + (idx === 0 ? -0.085 : 0.085), 0.84, 0.47);
          g.add(eye);
        });

        // 백조 입체 날개 2장 & 꼬리 깃털
        [-1, 1].forEach(side => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), swanFeatherMat);
          wing.scale.set(0.42, 0.68, 1.42);
          wing.position.set(-0.10 + side * 0.48, 0.28, -0.04);
          wing.rotation.z = side * -0.18;
          g.add(wing);
        });
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 8), swanFeatherMat);
        tail.position.set(-0.10, 0.30, -0.52);
        tail.rotation.x = -0.78;
        g.add(tail);

        // 진주빛 핑크 조개 비치볼
        if (!this._sanctResortPearlBallTex) {
          this._sanctResortPearlBallTex = window.Game.createBakedTexture(256, 128, (ctx) => {
            const cols = ['#fdf2f8', '#ffffff', '#fce7f3', '#ffffff', '#fff1f2', '#ffffff'];
            const sw = 256 / cols.length;
            cols.forEach((c, i) => {
              ctx.fillStyle = c;
              ctx.fillRect(i * sw, 0, sw, 128);
            });
          });
        }
        const pearlBall = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 18, 14),
          new THREE.MeshStandardMaterial({ map: this._sanctResortPearlBallTex, roughness: 0.22, metalness: 0.08 })
        );
        pearlBall.position.set(0.58, 0.24, 0.24);
        pearlBall.rotation.set(0.35, 0.5, 0.2);
        pearlBall.castShadow = true;
        g.add(pearlBall);
      } else {
        // 🦩 [메인 해변] 기존 플라밍고 튜브·비치볼 세트
        const pinkMat = this._makeSoftMat('#ff8fab', { roughness: 0.34 });
        const wingMat = this._makeSoftMat('#ffb3c6', { roughness: 0.38 });
        const beakMat = this._makeSoftMat('#2b2d42', { roughness: 0.42 });
        const whiteMat = this._makeSoftMat('#ffffff', { roughness: 0.35 });

        const torus = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.19, 16, 28), pinkMat);
        torus.rotation.x = Math.PI / 2;
        torus.position.set(-0.10, 0.19, 0);
        torus.castShadow = true;
        g.add(torus);

        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 0.56, 12), pinkMat);
        neck.position.set(-0.10, 0.52, 0.38);
        neck.rotation.x = 0.22;
        neck.castShadow = true;
        g.add(neck);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), pinkMat);
        head.position.set(-0.10, 0.80, 0.45);
        g.add(head);

        const beakBase = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 10), whiteMat);
        beakBase.rotation.x = Math.PI * 0.62;
        beakBase.position.set(-0.10, 0.78, 0.57);
        g.add(beakBase);

        const beakTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.11, 10), beakMat);
        beakTip.rotation.x = Math.PI * 0.78;
        beakTip.position.set(-0.10, 0.73, 0.63);
        g.add(beakTip);

        [-0.08, 0.08].forEach((ex, idx) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), beakMat);
          eye.position.set(-0.10 + (idx === 0 ? -0.09 : 0.09), 0.82, 0.49);
          g.add(eye);
        });

        [-1, 1].forEach(side => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), wingMat);
          wing.scale.set(0.45, 0.65, 1.35);
          wing.position.set(-0.10 + side * 0.48, 0.26, -0.04);
          g.add(wing);
        });

        if (!this._sanctBeachBallTex) {
          this._sanctBeachBallTex = window.Game.createBakedTexture(256, 128, (ctx) => {
            const cols = ['#ff8fab', '#ffffff', '#ffd166', '#ffffff', '#72efdd', '#ffffff'];
            const sw = 256 / cols.length;
            cols.forEach((c, i) => {
              ctx.fillStyle = c;
              ctx.fillRect(i * sw, 0, sw, 128);
            });
          });
        }
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 18, 14),
          new THREE.MeshStandardMaterial({ map: this._sanctBeachBallTex, roughness: 0.34 })
        );
        ball.position.set(0.58, 0.24, 0.24);
        ball.rotation.set(0.35, 0.5, 0.2);
        ball.castShadow = true;
        g.add(ball);
      }
    } else if (kindDef.id === 'campfire_lounge') {
      // 🔥 [레어] 별빛 모닥불 화로: 작고 낮은 차콜 강돌 테두리 + 큼직한 쪼갠 참나무 장작 더미 + 반투명 다층 불꽃 + 통나무 벤치
      const cShade = this._createContactShadowDisc(1.32, 1.32, 0.68);
      cShade.position.y = 0.008;
      g.add(cShade);

      const sStoneCols = ['#57534e', '#68645e', '#44403c', '#78716c'];
      const sStoneMats = sStoneCols.map(hex => this._makeSoftMat(hex, { roughness: 0.86 }));
      const sRockGeo = new THREE.DodecahedronGeometry(0.08, 1);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.03;
        const r = 0.46 + (i % 2) * 0.02;
        const st = new THREE.Mesh(sRockGeo, sStoneMats[i % sStoneMats.length]);
        st.scale.set(1.12 + (i % 3) * 0.12, 0.44 + (i % 2) * 0.08, 0.85);
        st.position.set(Math.cos(a) * r, 0.028, Math.sin(a) * r);
        st.rotation.set((i % 2 === 0 ? 0.05 : -0.04), -a + Math.PI * 0.5, 0);
        st.castShadow = true;
        g.add(st);
      }

      // 큼직하게 쌓아 올린 통나무 & 반쪽 쪼갠 장작 7개
      const lMats = this._getCampfireLogMaterials();
      const sSplitMats = this._campfireSplitLogMats || lMats;
      const sLogGeo = new THREE.CylinderGeometry(0.064, 0.076, 0.68, 12, 1, false);
      const sSplitGeo = new THREE.BoxGeometry(0.105, 0.66, 0.065);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + (i % 2) * 0.1;
        const logHolder = new THREE.Group();
        logHolder.rotation.y = a;
        const log = new THREE.Mesh(i % 2 === 0 ? sSplitGeo : sLogGeo, i % 2 === 0 ? sSplitMats : lMats);
        log.rotation.x = -(Math.PI * 0.5 - (0.60 + (i % 2) * 0.08));
        log.position.set(0, 0.16 + (i % 2) * 0.02, 0.16);
        log.castShadow = true;
        logHolder.add(log);
        g.add(logHolder);
      }

      // 반투명 알파 그라데이션 & AdditiveBlending 다층 불꽃
      const sOuterFlame = new THREE.Mesh(
        this._getStylizedFlameGeo(0),
        new THREE.MeshBasicMaterial({
          map: this._getDetailedFlameTexture('outer'),
          color: 0xff6b24,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      sOuterFlame.scale.set(0.74, 0.78, 0.74);
      sOuterFlame.position.set(0, 0.12, 0);
      g.add(sOuterFlame);

      const sMidFlame = new THREE.Mesh(
        this._getStylizedFlameGeo(1),
        new THREE.MeshBasicMaterial({
          map: this._getDetailedFlameTexture('mid'),
          color: 0xffb838,
          transparent: true,
          opacity: 0.86,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      sMidFlame.scale.set(0.56, 0.68, 0.56);
      sMidFlame.rotation.y = 1.1;
      sMidFlame.position.set(0, 0.13, 0);
      g.add(sMidFlame);

      const sInnerFlame = new THREE.Mesh(
        this._getStylizedFlameGeo(2),
        new THREE.MeshBasicMaterial({
          map: this._getDetailedFlameTexture('core'),
          color: 0xfff8b8,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      sInnerFlame.scale.set(0.40, 0.56, 0.40);
      sInnerFlame.rotation.y = 2.4;
      sInnerFlame.position.set(0, 0.14, 0);
      g.add(sInnerFlame);

      // 앉아서 불멍할 수 있는 유목 통나무 벤치
      const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.96, 12), lightWoodMat);
      bench.rotation.z = Math.PI / 2;
      bench.position.set(0, 0.16, -0.72);
      bench.castShadow = true;
      g.add(bench);
    } else if (kindDef.id === 'parasol_sunbed') {
      // 🏖️ 파라솔 & 선베드 세트: 스트라이프 해변 파라솔 + 파스텔 비치타올 + 폭신 베개 세트
      const pShade = this._createContactShadowDisc(1.88, 1.58, 0.64);
      pShade.position.set(0.12, 0.010, 0);
      g.add(pShade);

      if (!this._sanctParasolTex) {
        this._sanctParasolTex = window.Game.createBakedTexture(256, 128, (ctx) => {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#e58e7e' : '#fbf4e8';
            ctx.fillRect(i * 32, 0, 32, 128);
          }
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.fillRect(0, 114, 256, 14);
        });
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 12), lightWoodMat);
      pole.position.set(-0.38, 1.14, -0.10);
      pole.rotation.z = -0.08;
      pole.castShadow = true;
      g.add(pole);

      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.48, 0.68, 24, 1, true),
        new THREE.MeshStandardMaterial({ map: this._sanctParasolTex, side: THREE.DoubleSide, roughness: 0.68 })
      );
      canopy.position.set(-0.30, 2.22, -0.10);
      canopy.rotation.z = -0.08;
      canopy.castShadow = true;
      g.add(canopy);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), lightWoodMat);
      finial.position.set(-0.27, 2.58, -0.10);
      g.add(finial);

      if (!this._sanctTowelTex) {
        this._sanctTowelTex = window.Game.createBakedTexture(128, 128, (ctx) => {
          const cols = ['#8ad4c8', '#fffaf2', '#ffb8c9', '#fffaf2', '#8ad4c8', '#fffaf2'];
          const sw = 128 / cols.length;
          cols.forEach((c, i) => {
            ctx.fillStyle = c;
            ctx.fillRect(i * sw, 0, sw, 128);
          });
        });
      }
      const towelMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.04, 1.78),
        new THREE.MeshStandardMaterial({ map: this._sanctTowelTex, roughness: 0.82 })
      );
      towelMesh.position.set(0.45, 0.025, 0);
      towelMesh.receiveShadow = true;
      g.add(towelMesh);

      const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.44, 8, 10), this._makeSoftMat('#fffaf2'));
      pillow.rotation.z = Math.PI / 2;
      pillow.position.set(0.45, 0.10, -0.48);
      g.add(pillow);
    } else if (kindDef.id === 'rock_cluster') {
      // 🪨 해변 바위 군락: 자연스러운 해안가 둥근 바위와 조약돌 모음
      const shadow = this._createContactShadowDisc(1.48, 1.24, 0.68);
      shadow.position.y = 0.008;
      g.add(shadow);

      const warmStone = this._makeSoftMat('#c9b59c', { roughness: 0.84 });
      const paleStone = this._makeSoftMat('#d9c8b2', { roughness: 0.82 });
      const smoothPebble = this._makeSoftMat('#e6d8c5', { roughness: 0.76 });

      const r1 = new THREE.Mesh(this._geos.rockDodec, warmStone);
      r1.scale.set(1.25, 0.58, 1.05);
      r1.position.set(0, 0.14, 0);
      r1.castShadow = true;
      r1.receiveShadow = true;
      g.add(r1);

      const r2 = new THREE.Mesh(this._geos.pebbleSphere, paleStone);
      r2.scale.set(1.02, 0.50, 0.86);
      r2.position.set(0.52, 0.09, 0.26);
      r2.castShadow = true;
      g.add(r2);

      const r3 = new THREE.Mesh(this._geos.pebbleSphere, warmStone);
      r3.scale.set(0.68, 0.40, 0.64);
      r3.position.set(-0.46, 0.07, 0.32);
      g.add(r3);

      const p4 = new THREE.Mesh(this._geos.pebbleSphere, smoothPebble);
      p4.scale.set(0.40, 0.24, 0.36);
      p4.position.set(0.22, 0.06, -0.44);
      g.add(p4);

      const p5 = new THREE.Mesh(this._geos.pebbleSphere, smoothPebble);
      p5.scale.set(0.30, 0.20, 0.28);
      p5.position.set(-0.62, 0.05, -0.14);
      g.add(p5);
    } else if (kindDef.id === 'dune_flora') {
      // 🌺 해변 꽃풀 떨기: 바닷바람에 살랑이는 해안 풀잎과 분홍 다섯잎 꽃송이
      const grassMat = this._makeSoftMat('#88b88a', { roughness: 0.62, side: THREE.DoubleSide });
      const dryGrassMat = this._makeSoftMat('#b8c48a', { roughness: 0.66, side: THREE.DoubleSide });
      const petalMat = this._makeSoftMat('#ffadc2', { roughness: 0.48 });
      const centerMat = this._makeSoftMat('#ffd166', { roughness: 0.44 });

      const swayWrap = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const r = 0.09 + (i % 3) * 0.10;
        const h = 0.38 + (i % 3) * 0.14;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.04, h, 5), i % 2 === 0 ? grassMat : dryGrassMat);
        blade.position.set(Math.cos(a) * r, h * 0.46, Math.sin(a) * r);
        blade.rotation.z = -Math.cos(a) * 0.28;
        blade.rotation.x = Math.sin(a) * 0.28;
        swayWrap.add(blade);
      }

      [[-0.15, 0.18, 0.13], [0.19, 0.16, -0.09], [0.02, 0.22, 0.18]].forEach(([fx, fy, fz]) => {
        const fg = new THREE.Group();
        fg.position.set(fx, fy, fz);
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          const pet = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), petalMat);
          pet.scale.set(1.25, 0.45, 0.85);
          pet.position.set(Math.cos(pa) * 0.052, 0, Math.sin(pa) * 0.052);
          pet.rotation.y = -pa;
          fg.add(pet);
        }
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), centerMat);
        core.position.y = 0.012;
        fg.add(core);
        swayWrap.add(fg);
      });

      g.add(swayWrap);
      if (this.beachSwayFloras) {
        this.beachSwayFloras.push({ group: swayWrap, phase: Math.random() * 6.28 });
      }
    } else {
      // 🕯️ 바다유리 작은등: 노을·달빛 아래 은은하게 켜지는 반투명 바다유리 소품등
      const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 16), woodMat);
      coaster.position.y = 0.025;
      g.add(coaster);

      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.18, 0.34, 16),
        new THREE.MeshPhongMaterial({
          color: '#80e5de',
          emissive: '#2ec4b6',
          emissiveIntensity: 0.24,
          specular: 0xffffff,
          shininess: 105,
          transparent: true,
          opacity: 0.78
        })
      );
      jar.position.y = 0.21;
      g.add(jar);

      const warmCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
      );
      warmCore.position.y = 0.18;
      g.add(warmCore);

      const ropeHandle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 20, Math.PI), lightWoodMat);
      ropeHandle.position.y = 0.38;
      g.add(ropeHandle);
    }

    if (!this._sanctDecorHitGeo) {
      this._sanctDecorHitGeo = new THREE.CylinderGeometry(0.86, 0.86, 1.75, 12);
      this._sanctTowelHitGeo = new THREE.BoxGeometry(0.95, 0.35, 1.65);
      this._sanctHammockHitGeo = new THREE.BoxGeometry(1.75, 0.75, 0.88);
      this._sanctChairHitGeo = new THREE.BoxGeometry(0.82, 0.95, 0.88);
      this._sanctCanopyBedHitGeo = new THREE.BoxGeometry(1.92, 2.18, 2.16);
      this._sanctPicnicHitGeo = new THREE.BoxGeometry(1.35, 0.55, 1.25);
      this._sanctDecorHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }
    let hitGeo = this._sanctDecorHitGeo;
    let hitY = 0.82;
    if (kindDef.id === 'linen_towel') {
      hitGeo = this._sanctTowelHitGeo;
      hitY = 0.34;
    } else if (kindDef.id === 'hammock') {
      hitGeo = this._sanctHammockHitGeo;
      hitY = 0.52;
    } else if (kindDef.id === 'beach_chair') {
      hitGeo = isPrivateResort ? this._sanctCanopyBedHitGeo : this._sanctChairHitGeo;
      hitY = isPrivateResort ? 1.10 : 0.62;
    } else if (kindDef.id === 'picnic_set' || kindDef.id === 'campfire_lounge' || kindDef.id === 'parasol_sunbed') {
      hitGeo = this._sanctPicnicHitGeo;
      hitY = 0.42;
    }
    const hitMesh = new THREE.Mesh(hitGeo, this._sanctDecorHitMat);
    hitMesh.position.y = hitY;
    g.add(hitMesh);

    return g;
  }

  _clampSanctuarySandPos(rawX, rawZ, targetSpace = null) {
    const spaceKey = (targetSpace || this.activeSpace) === 'public' ? 'public' : 'my_sanctuary';
    const maxR = spaceKey === 'public' ? 17.20 : 7.74;
    const clampR = spaceKey === 'public' ? 16.80 : 7.56;
    const minGroundY = spaceKey === 'public' ? 0.08 : 0.045;
    let dx = Number.isFinite(rawX) ? rawX : 0;
    let dz = Number.isFinite(rawZ) ? rawZ : 1.35;
    let r = Math.hypot(dx, dz);
    const ang = r > 0.01 ? Math.atan2(dz, dx) : Math.PI * 0.5;
    if (r > maxR) {
      r = clampR;
      dx = Math.cos(ang) * r;
      dz = Math.sin(ang) * r;
    }
    let guard = 0;
    while (this._getRealmGroundHeight(spaceKey, dx, dz) < minGroundY && r > 0.8 && guard < 28) {
      r = Math.max(0.8, r - 0.34);
      dx = Math.cos(ang) * r;
      dz = Math.sin(ang) * r;
      guard++;
    }
    const gy = Math.max(0.03, this._getRealmGroundHeight(spaceKey, dx, dz));
    return { x: dx, y: gy + 0.015, z: dz };
  }

  refreshMainBeachSeats() {
    this.publicSunbeds = [];
    this.publicSunbedHitMeshes = [];
    if (!Array.isArray(this.placedMainBeachDecors)) return;
    for (let i = 0; i < this.placedMainBeachDecors.length; i++) {
      const it = this.placedMainBeachDecors[i];
      if (!it || !it.mesh) continue;
      const desc = this.getSanctuaryRestDescriptor(it);
      if (!desc) continue;
      let hitMesh = null;
      it.mesh.traverse(c => {
        if (c && c.isMesh && c.material === this._sanctDecorHitMat) {
          hitMesh = c;
        }
      });
      const bedInfo = {
        group: it.mesh,
        hitMesh,
        itemRef: it,
        seatKindId: desc.seatKindId,
        mode: desc.mode || 'lie',
        buttonLabel: desc.buttonLabel,
        propX: desc.propX ?? desc.worldX,
        propZ: desc.propZ ?? desc.worldZ,
        worldX: desc.worldX,
        worldY: desc.worldY,
        worldZ: desc.worldZ,
        faceAngle: desc.faceAngle,
        x: desc.worldX,
        z: desc.worldZ
      };
      if (hitMesh) {
        hitMesh.userData.publicSunbed = bedInfo;
        this.publicSunbedHitMeshes.push(hitMesh);
      }
      this.publicSunbeds.push(bedInfo);
    }

    // 기존에 로드된 조개편지가 새로 갱신된 의자/돗자리 반경과 겹치면 안전 위치로 자동 보정 (펭귄섬 조개편지는 제외)
    if (Array.isArray(this.droppedShells)) {
      for (let s = 0; s < this.droppedShells.length; s++) {
        const sh = this.droppedShells[s];
        if (!sh || sh.onIceberg || this._isIcebergShellArea(sh.x, sh.z)) {
          continue;
        }
        if (!this.isBlockedForShellLetter(sh.x, sh.z)) continue;
        const safePos = this.findSafeShellLetterPosition(sh.x, sh.z);
        sh.x = safePos.x;
        sh.z = safePos.z;
        const groundY = Math.max(0.02, this.getGroundHeight(sh.x, sh.z));
        sh.y = groundY + 0.014;
        sh.baseY = sh.y;
        if (sh.mesh) {
          sh.mesh.position.set(sh.x, sh.y, sh.z);
        }
      }
    }
  }

  placeSanctuaryDecor(kindId, x, z, fixedRotY = null, skipSave = false, targetSpace = null) {
    const spaceKey = (targetSpace || this.activeSpace) === 'public' ? 'public' : 'my_sanctuary';
    const customGroup = spaceKey === 'public' ? this.mainBeachCustomGroup : this.sanctuaryCustomGroup;
    const decorList = spaceKey === 'public' ? this.placedMainBeachDecors : this.placedSanctuaryDecors;
    const maxItems = spaceKey === 'public' ? 80 : 60;
    if (!customGroup || !decorList || !kindId) return null;
    if (SANCTUARY_REMOVED_DECOR_IDS.has(kindId)) return null;
    const mappedId = SANCTUARY_LEGACY_DECOR_MAP[kindId] || kindId;
    if (SANCTUARY_REMOVED_DECOR_IDS.has(mappedId)) return null;
    const def = SANCTUARY_DECOR_CATALOG.find(d => d.id === mappedId);
    if (!def) return null;
    const clamped = this._clampSanctuarySandPos(x, z, spaceKey);
    const rotY = fixedRotY !== null ? Number(fixedRotY) : Math.random() * Math.PI * 2;

    if (spaceKey === 'public' && def.id === 'campfire_main' && this.hotSpring && this.hotSpring.group) {
      for (let i = decorList.length - 1; i >= 0; i--) {
        if (decorList[i] && decorList[i].kindId === 'campfire_main') {
          decorList.splice(i, 1);
        }
      }
      this.moveHotSpringLounge(clamped.x, clamped.z, rotY, 0);
      const hsMesh = this.hotSpring.group;
      const hsY = hsMesh.position.y;
      const hsItem = {
        spaceId: 'public',
        kindId: 'campfire_main',
        icon: def.icon,
        label: def.label,
        footprintRadius: def.footprintRadius || 3.60,
        labelHeight: def.labelHeight || 1.85,
        x: clamped.x,
        y: hsY,
        z: clamped.z,
        targetX: clamped.x,
        targetY: hsY,
        targetZ: clamped.z,
        rotY,
        targetRotY: rotY,
        _isDragging: false,
        mesh: hsMesh,
        popTimer: 0
      };
      hsMesh.traverse(c => { c.userData.sanctuaryDecor = hsItem; });
      decorList.push(hsItem);
      if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
        window.oceanApp.onSanctuaryDecorsChanged();
      }
      return hsItem;
    }

    if (spaceKey === 'public' && def.id === 'sparkler_bucket' && this.sparklerBucket && this.sparklerBucket.group) {
      for (let i = decorList.length - 1; i >= 0; i--) {
        if (decorList[i] && decorList[i].kindId === 'sparkler_bucket') {
          decorList.splice(i, 1);
        }
      }
      this.moveSparklerBucket(clamped.x, clamped.z, rotY, 0);
      const sbMesh = this.sparklerBucket.group;
      const sbY = sbMesh.position.y;
      const sbItem = {
        spaceId: 'public',
        kindId: 'sparkler_bucket',
        icon: def.icon,
        label: def.label,
        footprintRadius: def.footprintRadius || 1.15,
        labelHeight: def.labelHeight || 1.18,
        x: clamped.x,
        y: sbY,
        z: clamped.z,
        targetX: clamped.x,
        targetY: sbY,
        targetZ: clamped.z,
        rotY,
        targetRotY: rotY,
        _isDragging: false,
        mesh: sbMesh,
        popTimer: 0
      };
      sbMesh.traverse(c => { c.userData.sanctuaryDecor = sbItem; });
      decorList.push(sbItem);
      if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
        window.oceanApp.onSanctuaryDecorsChanged();
      }
      return sbItem;
    }

    if (decorList.length >= maxItems) {
      const oldestIdx = decorList.findIndex(d => d && d.kindId !== 'campfire_main' && d.kindId !== 'sparkler_bucket');
      const oldest = oldestIdx >= 0 ? decorList.splice(oldestIdx, 1)[0] : decorList.shift();
      if (oldest && oldest.mesh && oldest.kindId !== 'campfire_main' && oldest.kindId !== 'sparkler_bucket') customGroup.remove(oldest.mesh);
    }

    const mesh = this._buildSanctuaryDecorMesh(def, spaceKey);
    mesh.position.set(clamped.x, clamped.y, clamped.z);
    mesh.rotation.y = rotY;
    customGroup.add(mesh);

    const item = {
      spaceId: spaceKey,
      kindId: def.id,
      icon: def.icon,
      label: def.label,
      footprintRadius: def.footprintRadius || 0.96,
      labelHeight: def.labelHeight || 1.15,
      x: clamped.x,
      y: clamped.y,
      z: clamped.z,
      targetX: clamped.x,
      targetY: clamped.y,
      targetZ: clamped.z,
      rotY,
      targetRotY: rotY,
      _isDragging: false,
      mesh,
      popTimer: skipSave ? 0 : 0.30
    };
    mesh.traverse(c => { c.userData.sanctuaryDecor = item; });
    decorList.push(item);
    if (spaceKey === 'public') {
      this.refreshMainBeachSeats();
    } else {
      this.refreshSanctuarySeat(item);
    }

    if (!skipSave) {
      mesh.scale.setScalar(0.25);
      if (window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
        window.oceanApp.onSanctuaryDecorsChanged();
      }
    }
    return item;
  }

  moveSanctuaryDecor(item, rawX, rawZ, immediate = false, skipSave = true) {
    if (!item || !item.mesh) return null;
    const spaceKey = (item.spaceId === 'public' || this.activeSpace === 'public') ? 'public' : 'my_sanctuary';
    const clamped = this._clampSanctuarySandPos(rawX, rawZ, spaceKey);
    item.targetX = clamped.x;
    item.targetY = clamped.y;
    item.targetZ = clamped.z;
    if (immediate) {
      item.x = clamped.x;
      item.y = clamped.y;
      item.z = clamped.z;
      if (item.kindId === 'campfire_main') {
        this.moveHotSpringLounge(clamped.x, clamped.z, item.rotY || 0, 0);
        if (this.hotSpring && this.hotSpring.group) {
          item.y = this.hotSpring.group.position.y;
          item.targetY = item.y;
        }
      } else if (item.kindId === 'sparkler_bucket') {
        this.moveSparklerBucket(clamped.x, clamped.z, item.rotY || 0, 0);
        if (this.sparklerBucket && this.sparklerBucket.group) {
          item.y = this.sparklerBucket.group.position.y;
          item.targetY = item.y;
        }
      } else {
        item.mesh.position.set(clamped.x, clamped.y, clamped.z);
      }
    }
    if (spaceKey === 'public') {
      this.refreshMainBeachSeats();
    } else {
      this.refreshSanctuarySeat(item);
    }
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  rotateSanctuaryDecor(item, deltaAngle = Math.PI * 0.25, skipSave = false) {
    if (!item || !item.mesh) return null;
    const spaceKey = (item.spaceId === 'public' || this.activeSpace === 'public') ? 'public' : 'my_sanctuary';
    const baseRot = Number.isFinite(item.targetRotY) ? item.targetRotY : (item.rotY || 0);
    const nextRot = baseRot + deltaAngle;
    item.targetRotY = nextRot;
    item.rotY = nextRot;
    if (item.kindId === 'campfire_main') {
      this.moveHotSpringLounge(item.x, item.z, nextRot, item._isDragging ? 0.14 : 0);
    } else if (item.kindId === 'sparkler_bucket') {
      this.moveSparklerBucket(item.x, item.z, nextRot, item._isDragging ? 0.14 : 0);
    }
    if (spaceKey === 'public') {
      this.refreshMainBeachSeats();
    } else {
      this.refreshSanctuarySeat(item);
    }
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  pickPlacedSanctuaryDecor(raycaster, maxDist = 44, onlyRestable = false) {
    const isPublic = this.activeSpace === 'public';
    if ((this.activeSpace !== 'my_sanctuary' && !isPublic) || !raycaster || !raycaster.ray) {
      return null;
    }
    const customGroup = isPublic ? this.mainBeachCustomGroup : this.sanctuaryCustomGroup;
    const decorList = isPublic ? this.placedMainBeachDecors : this.placedSanctuaryDecors;
    if (!decorList || !decorList.length) {
      return null;
    }
    const pickRoots = [];
    if (customGroup && customGroup.children.length > 0) {
      if (typeof customGroup.updateMatrixWorld === 'function') {
        customGroup.updateMatrixWorld(true);
      }
      pickRoots.push(...customGroup.children);
    }
    if (isPublic && !onlyRestable && this.hotSpring && this.hotSpring.group) {
      if (typeof this.hotSpring.group.updateMatrixWorld === 'function') {
        this.hotSpring.group.updateMatrixWorld(true);
      }
      pickRoots.push(this.hotSpring.group);
    }
    if (isPublic && !onlyRestable && this.sparklerBucket && this.sparklerBucket.group) {
      if (typeof this.sparklerBucket.group.updateMatrixWorld === 'function') {
        this.sparklerBucket.group.updateMatrixWorld(true);
      }
      pickRoots.push(this.sparklerBucket.group);
    }
    if (pickRoots.length > 0 && typeof raycaster.intersectObjects === 'function') {
      const hits = raycaster.intersectObjects(pickRoots, true);
      for (let i = 0; i < hits.length; i++) {
        if (hits[i].distance > maxDist) continue;
        let obj = hits[i].object;
        let foundDecor = null;
        while (obj) {
          if (obj.userData && obj.userData.sanctuaryDecor) {
            foundDecor = obj.userData.sanctuaryDecor;
            break;
          }
          obj = obj.parent;
        }
        if (foundDecor) {
          if (onlyRestable && !this.getSanctuaryRestDescriptor(foundDecor)) {
            continue;
          }
          return foundDecor;
        }
      }
    }
    if (onlyRestable) {
      return null;
    }
    const ray = raycaster.ray;
    let best = null;
    let bestNorm = 1.0;
    for (let i = decorList.length - 1; i >= 0; i--) {
      const it = decorList[i];
      if (!it) continue;
      if (onlyRestable && !this.getSanctuaryRestDescriptor(it)) continue;
      const centerOffsetY = it.kindId === 'linen_towel' ? 0.14 : (it.kindId === 'hammock' ? 0.44 : 0.58);
      const pt = { x: it.x, y: it.y + centerOffsetY, z: it.z };
      const dx = pt.x - ray.origin.x;
      const dy = pt.y - ray.origin.y;
      const dz = pt.z - ray.origin.z;
      if (dx * dx + dy * dy + dz * dz > maxDist * maxDist) continue;
      if (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z < 0) continue;
      const dSq = ray.distanceSqToPoint(pt);
      const hitRad = onlyRestable ? 1.28 : Math.max(1.05, (it.footprintRadius || 1.0) * 0.85);
      const maxSq = hitRad * hitRad;
      if (dSq <= maxSq && (dSq / maxSq) <= bestNorm) {
        bestNorm = dSq / maxSq;
        best = it;
      }
    }
    return best;
  }

  removeSanctuaryDecor(item, skipSave = false) {
    if (!item) return null;
    if (item.kindId === 'campfire_main') {
      // 메인 해변 모닥불 라운지는 영구 핵심 랜드마크이므로 삭제 시 기본 위치로 복귀
      this.moveSanctuaryDecor(item, 0.0, -9.8, true, skipSave);
      return item;
    }
    if (item.kindId === 'sparkler_bucket') {
      // 스파클러 통은 메인 해변 핵심 상호작용 소품이므로 삭제 시 기본 위치로 복귀
      item.rotY = -1.75;
      item.targetRotY = -1.75;
      this.moveSanctuaryDecor(item, 12.20, 1.73, true, skipSave);
      return item;
    }
    const isPublic = item.spaceId === 'public' || this.activeSpace === 'public';
    const decorList = isPublic ? this.placedMainBeachDecors : this.placedSanctuaryDecors;
    const customGroup = isPublic ? this.mainBeachCustomGroup : this.sanctuaryCustomGroup;
    if (decorList) {
      const idx = decorList.indexOf(item);
      if (idx >= 0) decorList.splice(idx, 1);
    }
    if (this._preferredSanctSeatItem === item) {
      this._preferredSanctSeatItem = null;
    }
    if (item.mesh && customGroup) {
      customGroup.remove(item.mesh);
    }
    this.clearSanctuaryPlacementRing();
    if (isPublic) {
      this.refreshMainBeachSeats();
    } else {
      this.refreshSanctuarySeat();
    }
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  clearMainBeachDecors(skipSave = true) {
    if (this.placedMainBeachDecors && this.placedMainBeachDecors.length > 0) {
      for (let i = 0; i < this.placedMainBeachDecors.length; i++) {
        const it = this.placedMainBeachDecors[i];
        if (it && it.mesh && it.kindId !== 'campfire_main' && it.kindId !== 'sparkler_bucket' && this.mainBeachCustomGroup) {
          this.mainBeachCustomGroup.remove(it.mesh);
        }
      }
    }
    this.placedMainBeachDecors.length = 0;
    if (!skipSave) {
      if (this.hotSpring && this.hotSpring.group) {
        this.placeSanctuaryDecor('campfire_main', this.hotSpring.x || 0.0, this.hotSpring.z || -9.8, this.hotSpring.rotY || 0.0, true, 'public');
      }
      if (this.sparklerBucket && this.sparklerBucket.group) {
        this.placeSanctuaryDecor(
          'sparkler_bucket',
          Number.isFinite(this.sparklerBucket.x) ? this.sparklerBucket.x : 12.20,
          Number.isFinite(this.sparklerBucket.z) ? this.sparklerBucket.z : 1.73,
          Number.isFinite(this.sparklerBucket.rotY) ? this.sparklerBucket.rotY : -1.75,
          true,
          'public'
        );
      }
    }
    this.clearSanctuaryPlacementRing();
    this.refreshMainBeachSeats();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
  }

  applyDefaultMainBeachStarter(skipSave = true) {
    this.clearMainBeachDecors(true);
    const defaults = [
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
    defaults.forEach(([k, x, z, r]) => {
      this.placeSanctuaryDecor(k, x, z, r, true, 'public');
    });
    this.refreshMainBeachSeats();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
  }

  exportMainBeachCustomLayout() {
    return (this.placedMainBeachDecors || []).slice(-80).map(d => [
      d.kindId,
      Number((Number.isFinite(d.targetX) ? d.targetX : d.x).toFixed(2)),
      Number((Number.isFinite(d.targetZ) ? d.targetZ : d.z).toFixed(2)),
      Number((Number.isFinite(d.targetRotY) ? d.targetRotY : d.rotY).toFixed(2))
    ]);
  }

  applyMainBeachCustomLayout(layout) {
    const list = Array.isArray(layout)
      ? layout
      : (layout && typeof layout === 'object'
        ? (Array.isArray(layout.layout) ? layout.layout : (Array.isArray(layout.decors) ? layout.decors : (Array.isArray(layout.items) ? layout.items : null)))
        : null);
    if (!Array.isArray(list)) return;
    this.clearMainBeachDecors(true);
    let hasCampfireMain = false;
    let hasSparklerBucket = false;
    list.slice(0, 80).forEach(row => {
      if (Array.isArray(row) && row.length >= 3) {
        const k = String(row[0]).trim();
        if (k === 'campfire_main') hasCampfireMain = true;
        if (k === 'sparkler_bucket') hasSparklerBucket = true;
        this.placeSanctuaryDecor(k, Number(row[1]) || 0, Number(row[2]) || 0, Number(row[3]) || 0, true, 'public');
      } else if (row && typeof row === 'object') {
        const k = String(row.type || row.kindId || row.id || '').trim();
        if (k) {
          if (k === 'campfire_main') hasCampfireMain = true;
          if (k === 'sparkler_bucket') hasSparklerBucket = true;
          this.placeSanctuaryDecor(k, Number(row.x) || 0, Number(row.z) || 0, Number(row.rotY) || 0, true, 'public');
        }
      }
    });
    if (!hasCampfireMain && this.hotSpring && this.hotSpring.group) {
      this.placeSanctuaryDecor('campfire_main', this.hotSpring.x || 0.0, this.hotSpring.z || -9.8, this.hotSpring.rotY || 0.0, true, 'public');
    }
    if (!hasSparklerBucket && this.sparklerBucket && this.sparklerBucket.group) {
      const hs = this.hotSpring;
      const sbLx = Number.isFinite(this.sparklerBucket.baseLocalX) ? this.sparklerBucket.baseLocalX : 2.85;
      const sbLz = Number.isFinite(this.sparklerBucket.baseLocalZ) ? this.sparklerBucket.baseLocalZ : 4.15;
      const hsRot = (hs && Number.isFinite(hs.rotY)) ? hs.rotY : 0;
      const defX = (hs && Number.isFinite(hs.x)) ? (hs.x + sbLx * Math.cos(hsRot) + sbLz * Math.sin(hsRot)) : 12.20;
      const defZ = (hs && Number.isFinite(hs.z)) ? (hs.z - sbLx * Math.sin(hsRot) + sbLz * Math.cos(hsRot)) : 1.73;
      const defRot = hsRot + Math.atan2(-2.64, -0.48);
      this.placeSanctuaryDecor('sparkler_bucket', defX, defZ, defRot, true, 'public');
    }
    this.refreshMainBeachSeats();
  }

  clearSanctuaryDecors(skipSave = true, targetSpace = null) {
    const spaceKey = targetSpace || (this.activeSpace === 'public' ? 'public' : 'my_sanctuary');
    if (spaceKey === 'public') {
      this.clearMainBeachDecors(skipSave);
      return;
    }
    if (this.placedSanctuaryDecors && this.placedSanctuaryDecors.length > 0) {
      for (let i = 0; i < this.placedSanctuaryDecors.length; i++) {
        const it = this.placedSanctuaryDecors[i];
        if (it && it.mesh && this.sanctuaryCustomGroup) {
          this.sanctuaryCustomGroup.remove(it.mesh);
        }
      }
    }
    this.placedSanctuaryDecors = [];
    this._preferredSanctSeatItem = null;
    this.clearSanctuaryPlacementRing();
    this.refreshSanctuarySeat();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
  }

  exportSanctuaryDecors(targetSpace = null) {
    const spaceKey = targetSpace || 'my_sanctuary';
    if (spaceKey === 'public') {
      return this.exportMainBeachCustomLayout();
    }
    return (this.placedSanctuaryDecors || []).slice(-60).map(d => [
      d.kindId,
      Number((Number.isFinite(d.targetX) ? d.targetX : d.x).toFixed(2)),
      Number((Number.isFinite(d.targetZ) ? d.targetZ : d.z).toFixed(2)),
      Number((Number.isFinite(d.targetRotY) ? d.targetRotY : d.rotY).toFixed(2))
    ]);
  }

  importSanctuaryDecors(list, targetSpace = null) {
    const spaceKey = targetSpace || 'my_sanctuary';
    if (spaceKey === 'public') {
      this.applyMainBeachCustomLayout(list);
      return;
    }
    this.clearSanctuaryDecors(true, 'my_sanctuary');
    if (!Array.isArray(list)) return;
    list.slice(0, 60).forEach(row => {
      if (Array.isArray(row) && row.length >= 3) {
        const k = String(row[0]);
        let rx = Number(row[1]) || 0;
        const rz = Number(row[2]) || 0;
        const rrot = Number(row[3]) || 0;
        if (k === 'beach_chair' && Math.abs(rx - 0.42) < 0.08 && Math.abs(rz - (-0.42)) < 0.08) {
          rx = 0.85;
        }
        this.placeSanctuaryDecor(k, rx, rz, rrot, true, 'my_sanctuary');
      } else if (row && typeof row === 'object') {
        const k = String(row.type || row.kindId || '').trim();
        if (k) {
          let rx = Number(row.x) || 0;
          const rz = Number(row.z) || 0;
          const rrot = Number(row.rotY) || 0;
          if (k === 'beach_chair' && Math.abs(rx - 0.42) < 0.08 && Math.abs(rz - (-0.42)) < 0.08) {
            rx = 0.85;
          }
          this.placeSanctuaryDecor(k, rx, rz, rrot, true, 'my_sanctuary');
        }
      }
    });
  }

  pickRealmFloorPoint(raycaster) {
    if (!raycaster || !raycaster.ray) return null;
    const isPublic = this.activeSpace === 'public';
    const floorMesh = isPublic ? this.terrainMesh : this.realmFloorMeshes[this.activeSpace];
    if (floorMesh && typeof raycaster.intersectObject === 'function') {
      const hits = raycaster.intersectObject(floorMesh, false);
      if (hits && hits.length > 0 && hits[0].point) {
        return { x: hits[0].point.x, y: hits[0].point.y, z: hits[0].point.z };
      }
    }
    // 해석적 평면 교차 폴백
    const ray = raycaster.ray;
    const targetY = this._getRealmGroundHeight(this.activeSpace, 0, 0);
    if (Math.abs(ray.direction.y) > 0.001) {
      const t = (targetY - ray.origin.y) / ray.direction.y;
      if (t > 0.2 && t < 65) {
        const hx = ray.origin.x + ray.direction.x * t;
        const hz = ray.origin.z + ray.direction.z * t;
        return { x: hx, y: this._getRealmGroundHeight(this.activeSpace, hx, hz), z: hz };
      }
    }
    return null;
  }

  setSanctuaryLevel(level) {
    if (!this.sanctuary) return;
    const lv = Math.max(1, Math.min(5, Number(level) || 1));
    this.sanctuary.level = lv;
    this.sanctuary.lv2Group.visible = lv >= 2;
    this.sanctuary.lv3Group.visible = lv >= 3;
    this.sanctuary.lv4Group.visible = lv >= 4;
    this.sanctuary.lv5Group.visible = lv >= 5;
    if (this.sanctuary.bubbles) {
      this.sanctuary.bubbles.visible = lv >= 4;
    }
  }

  // =====================================================================
  // 30분 간격으로 찾아오는 압도적 장관 '바다의 기적' 3대 스펙터클 자연 현상!
  // 1) 야광 플랑크톤 푸른 눈물 대물결 / 2) 대왕 혹등고래 무지개 연속 도약 / 3) 발광 해파리 은하수 승천 대행진
  // =====================================================================
  _buildMiraclePhenomena() {
    const THREE = window.THREE;

    const glowDotTex = window.Game.createBakedTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(240, 255, 255, 1.0)');
      g.addColorStop(0.38, 'rgba(0, 245, 212, 0.90)');
      g.addColorStop(0.75, 'rgba(56, 189, 248, 0.42)');
      g.addColorStop(1, 'rgba(0, 180, 216, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });

    // 초대형 혹등고래 도약은 촬영하기 좋은 남쪽 해변 정면 무대에 유지하고, 푸른 눈물과 발광 해파리 대행진은 섬을 감싼 360도 바다 전체로 황홀하게 연출!
    this.miracleStageCenter = { x: 0.0, z: 35.8 };

    // 1) '야광 플랑크톤 푸른 눈물 대물결' (섬 둘레 360도 바다 전체에 수백 개 야광 플랑크톤과 8개 네온 파문 링 배치!)
    const btCount = 880;
    const btGeo = new THREE.BufferGeometry();
    const btPos = new Float32Array(btCount * 3);
    this._btAngles = new Float32Array(btCount);
    this._btRadii = new Float32Array(btCount);
    this._btDepthOffset = new Float32Array(btCount);
    for (let i = 0; i < btCount; i++) {
      const a = (i / btCount) * Math.PI * 2 + Math.sin(i * 1.9) * 0.06;
      const band = i < 420
        ? (18.8 + (i % 14) * 1.15)
        : (32.0 + ((i - 420) / (btCount - 420)) * 52.0);
      this._btAngles[i] = a;
      this._btRadii[i] = band;
      this._btDepthOffset[i] = i % 5 === 0 ? -(0.4 + (i % 9) * 0.45) : 0.06;
      btPos[i * 3] = Math.cos(a) * band;
      btPos[i * 3 + 1] = this._btDepthOffset[i];
      btPos[i * 3 + 2] = Math.sin(a) * band;
    }
    btGeo.setAttribute('position', new THREE.BufferAttribute(btPos, 3));

    const btMat = new THREE.PointsMaterial({
      size: 0.74,
      map: glowDotTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.blueTearsPoints = new THREE.Points(btGeo, btMat);
    this.blueTearsPoints.visible = false;
    this.publicSpaceGroup.add(this.blueTearsPoints);

    // 푸른 눈물 수면 발광 파문 링 8개 (섬 둘레 360도 바다 전체에 고르게 배치!)
    this.blueTearsGroup = new THREE.Group();
    this.blueTearsGroup.visible = false;
    this.blueTearsRipples = [];
    const btRingGeo = new THREE.RingGeometry(1.4, 2.5, 40);
    btRingGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x00f5d4 : 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const rMesh = new THREE.Mesh(btRingGeo, rMat);
      const a = (i / 8) * Math.PI * 2;
      const dist = 23.5 + (i % 3) * 6.5;
      rMesh.position.set(Math.cos(a) * dist, 0.06, Math.sin(a) * dist);
      this.blueTearsGroup.add(rMesh);
      this.blueTearsRipples.push({ mesh: rMesh, mat: rMat, phase: i * 0.85 });
    }
    this.publicSpaceGroup.add(this.blueTearsGroup);

    // 2) '초대형 어미·아기 혹등고래 3막 오션 심포니 대장관'
    //    (정밀 조각 해부학 어미·아기 혹등고래 + 천사 날개 가슴지느러미 + 발광 나선 버블넷 + 420개 왕관 물기둥 + 160개 숨구멍 물분수 + 14밴드 쌍무지개!)
    const whaleWrap = new THREE.Group();
    whaleWrap.visible = false;

    // 혹등고래 전용 카운터셰이딩(짙은 심해 남색 등 + 새하얀 배 주름결 + 은하수 따개비 점무늬) 베이크 텍스처
    const whaleSkinTex = window.Game.createBakedTexture(256, 128, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.00, '#102544');
      bg.addColorStop(0.46, '#1c3d6e');
      bg.addColorStop(0.62, '#4d7aa8');
      bg.addColorStop(0.74, '#e6f6ff');
      bg.addColorStop(1.00, '#ffffff');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 혹등고래 특유의 턱~배 세로 주름결(Ventral pleats)
      ctx.strokeStyle = 'rgba(42, 82, 126, 0.34)';
      ctx.lineWidth = 1.6;
      for (let py = Math.floor(h * 0.72); py < h - 3; py += 4) {
        ctx.beginPath();
        ctx.moveTo(w * 0.36, py);
        ctx.quadraticCurveTo(w * 0.68, py + 1.5, w * 0.96, py);
        ctx.stroke();
      }
      // 등·옆구리의 은은한 별빛 반점 디테일
      ctx.fillStyle = 'rgba(186, 240, 255, 0.35)';
      for (let s = 0; s < 28; s++) {
        const sx = 24 + ((s * 43) % (w - 48));
        const sy = 16 + ((s * 19) % Math.floor(h * 0.52));
        ctx.beginPath();
        ctx.arc(sx, sy, (s % 2) + 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    const wSkinMat = new THREE.MeshStandardMaterial({
      map: whaleSkinTex,
      roughness: 0.32,
      metalness: 0.05
    });
    const wDarkMat = this._makeSoftMat('#16325c', { roughness: 0.32 });
    const wWingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f4fcff'),
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.14,
      roughness: 0.30,
      metalness: 0.02
    });
    const wGlowTrimMat = new THREE.MeshPhongMaterial({
      color: 0xbaf6ff,
      emissive: 0x38d9a9,
      emissiveIntensity: 0.42,
      specular: 0xffffff,
      shininess: 110
    });

    // 정밀 유선형 혹등고래 몸통 지오메트리 (LatheGeometry)
    let humpBodyGeo;
    if (THREE.LatheGeometry && THREE.Vector2) {
      const profile = [
        [0.00, -4.85], [0.22, -4.40], [0.46, -3.55], [0.78, -2.50],
        [1.14, -1.35], [1.42, -0.20], [1.48, 0.85], [1.36, 1.85],
        [1.06, 2.75], [0.64, 3.42], [0.24, 3.82], [0.00, 3.96]
      ].map(([r, z]) => new THREE.Vector2(r, z));
      humpBodyGeo = new THREE.LatheGeometry(profile, 28);
      humpBodyGeo.rotateX(Math.PI / 2);
      humpBodyGeo.scale(0.96, 0.86, 1.0);
      // UV를 측면 투영으로 재매핑해 등(어두운 남색)-배(하얀 주름결)가 정확히 일치하도록 설정
      const posAttr = humpBodyGeo.attributes.position;
      const uvArr = new Float32Array(posAttr.count * 2);
      for (let vi = 0; vi < posAttr.count; vi++) {
        const vy = posAttr.getY(vi);
        const vz = posAttr.getZ(vi);
        const u = Math.max(0, Math.min(1, (vz + 4.85) / 8.85));
        const v = Math.max(0, Math.min(1, (vy + 1.32) / 2.64));
        uvArr[vi * 2] = u;
        uvArr[vi * 2 + 1] = v;
      }
      humpBodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    } else {
      humpBodyGeo = new THREE.SphereGeometry(1.5, 24, 18);
      humpBodyGeo.scale(0.95, 0.85, 2.9);
    }

    // 앞날개 물결 돌기(결절)가 살아있는 균형 잡힌 가슴지느러미 지오메트리 (+X 방향)
    let angelPecGeo;
    let flukeGeo;
    if (THREE.Shape && THREE.ExtrudeGeometry) {
      const pShape = new THREE.Shape();
      pShape.moveTo(0, 0.48);
      pShape.quadraticCurveTo(0.46, 0.52, 0.84, 0.34);
      pShape.quadraticCurveTo(1.16, 0.24, 1.52, 0.06);
      pShape.quadraticCurveTo(1.88, -0.10, 2.12, -0.36);
      pShape.quadraticCurveTo(2.20, -0.48, 1.96, -0.56);
      pShape.bezierCurveTo(1.38, -0.56, 0.72, -0.40, 0, -0.34);
      pShape.closePath();
      angelPecGeo = new THREE.ExtrudeGeometry(pShape, {
        depth: 0.10,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.035,
        bevelSegments: 2
      });
      angelPecGeo.rotateX(Math.PI / 2);
      angelPecGeo.translate(0, 0.05, 0);

      // 나비 날개 모양의 웅장한 혹등고래 꼬리지느러미(Flukes) 지오메트리
      const fShape = new THREE.Shape();
      fShape.moveTo(0, 0.24);
      fShape.bezierCurveTo(0.85, 0.22, 1.85, -0.10, 2.48, -0.58);
      fShape.quadraticCurveTo(2.58, -0.78, 2.15, -0.82);
      fShape.quadraticCurveTo(1.10, -0.58, 0.14, -0.56);
      fShape.lineTo(0, -0.40);
      fShape.lineTo(-0.14, -0.56);
      fShape.quadraticCurveTo(-1.10, -0.58, -2.15, -0.82);
      fShape.quadraticCurveTo(-2.58, -0.78, -2.48, -0.58);
      fShape.bezierCurveTo(-1.85, -0.10, -0.85, 0.22, 0, 0.24);
      fShape.closePath();
      flukeGeo = new THREE.ExtrudeGeometry(fShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.03,
        bevelSegments: 2
      });
      flukeGeo.rotateX(Math.PI / 2);
    } else {
      angelPecGeo = new THREE.SphereGeometry(0.6, 14, 10);
      angelPecGeo.scale(1.85, 0.15, 0.66);
      flukeGeo = new THREE.SphereGeometry(0.8, 14, 10);
      flukeGeo.scale(2.8, 0.15, 0.8);
    }

    const buildSculptedHumpback = (scaleMul) => {
      const rig = new THREE.Group();
      rig.scale.setScalar(scaleMul);

      const torso = new THREE.Mesh(humpBodyGeo, wSkinMat);
      rig.add(torso);

      // 볼록한 아래턱(하악) 입체 볼륨
      const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 14), wWingMat);
      jaw.scale.set(0.84, 0.56, 1.85);
      jaw.position.set(0, -0.34, 2.05);
      rig.add(jaw);

      // 혹등고래 머리 위 특징적인 따개비 결절(Tubercles)과 초롱초롱한 눈동자
      for (let tb = 0; tb < 5; tb++) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), wDarkMat);
        knob.position.set(0, 0.58 - tb * 0.09, 2.35 + tb * 0.32);
        rig.add(knob);
      }
      const eyeMat = new THREE.MeshPhongMaterial({ color: 0x091526, specular: 0xffffff, shininess: 140 });
      [-1, 1].forEach(side => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), eyeMat);
        eye.position.set(side * 1.12, 0.06, 1.72);
        rig.add(eye);
      });

      // 등 뒤쪽 혹등 등지느러미
      const dorsalHump = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.72, 10), wDarkMat);
      dorsalHump.position.set(0, 1.06, -1.85);
      dorsalHump.rotation.x = -0.58;
      rig.add(dorsalHump);

      // 양쪽 관절형 유선형 가슴지느러미 + 발광 진주 앞전 포인트
      let pecL = null;
      let pecR = null;
      [-1, 1].forEach(side => {
        const pecPivot = new THREE.Group();
        pecPivot.position.set(side * 1.08, -0.26, 0.86);
        const wing = new THREE.Mesh(angelPecGeo, wWingMat);
        if (side < 0) wing.rotation.z = Math.PI;
        pecPivot.add(wing);

        // 앞날개 물결 결절에 반짝이는 바다 별빛 포인트
        for (let k = 1; k <= 4; k++) {
          const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), wGlowTrimMat);
          pearl.position.set(side * (k * 0.44), 0.03, 0.36 - k * 0.15);
          pecPivot.add(pearl);
        }
        pecPivot.rotation.z = -side * 0.18;
        pecPivot.rotation.y = side * 0.24;
        rig.add(pecPivot);
        if (side < 0) pecL = pecPivot;
        else pecR = pecPivot;
      });

      // 관절형 대형 나비 꼬리지느러미(Tail Flukes) + 하얀 배면 무늬
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.02, -4.65);
      const flukes = new THREE.Mesh(flukeGeo, wDarkMat);
      tailPivot.add(flukes);
      [-1, 1].forEach(side => {
        const tipPatch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), wWingMat);
        tipPatch.scale.set(1.65, 0.14, 0.62);
        tipPatch.position.set(side * 1.45, -0.03, -0.48);
        tipPatch.rotation.y = side * 0.25;
        tailPivot.add(tipPatch);
      });
      rig.add(tailPivot);

      return { group: rig, pecL, pecR, tailPivot };
    };

    // 압도적인 스케일의 초대형 어미 혹등고래(1.92배, 체감 약 17m급!) + 옆을 따르는 귀여운 아기 혹등고래(0.92배)
    const motherRig = buildSculptedHumpback(1.92);
    const whaleBodyGroup = motherRig.group;
    whaleWrap.add(whaleBodyGroup);

    const calfRig = buildSculptedHumpback(0.92);
    calfRig.group.position.set(5.4, -2.5, -2.2);
    whaleWrap.add(calfRig.group);

    // 출수 직전 수면에서 신비롭게 소용돌이치며 피어오르는 에메랄드 발광 나선 버블넷(Bubble-Net)!
    const bubbleNetGroup = new THREE.Group();
    const bNetMat = new THREE.MeshPhongMaterial({
      color: 0x9bf6ff,
      emissive: 0x2ec4b6,
      emissiveIntensity: 0.62,
      specular: 0xffffff,
      shininess: 120,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    const bNetOrbs = [];
    const bOrbGeo = new THREE.SphereGeometry(0.28, 10, 8);
    for (let b = 0; b < 28; b++) {
      const ang = b * 0.62;
      const rad = 2.2 + (b / 28) * 5.8;
      const orb = new THREE.Mesh(bOrbGeo, bNetMat);
      const sc = 0.55 + (b % 4) * 0.28;
      orb.scale.setScalar(sc);
      orb.position.set(Math.cos(ang) * rad, 0.08 + (b % 3) * 0.08, Math.sin(ang) * rad);
      bubbleNetGroup.add(orb);
      bNetOrbs.push({ mesh: orb, baseA: ang, rad, phase: b * 0.4 });
    }
    whaleWrap.add(bubbleNetGroup);

    // 3중 확장 백파·청록 충격파 링
    const splashRingGeo = new THREE.RingGeometry(2.4, 6.8, 48);
    splashRingGeo.rotateX(-Math.PI / 2);
    const splashRing = new THREE.Mesh(
      splashRingGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    splashRing.position.y = 0.10;
    whaleWrap.add(splashRing);

    const splashRing2 = new THREE.Mesh(
      splashRingGeo,
      new THREE.MeshBasicMaterial({ color: 0xbaf4ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    splashRing2.position.y = 0.08;
    whaleWrap.add(splashRing2);

    const splashRing3 = new THREE.Mesh(
      splashRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x64dfdf, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    splashRing3.position.y = 0.06;
    whaleWrap.add(splashRing3);

    // 420개 초대형 볼류메트릭 왕관 물기둥 & 윤슬 물보라 입자!
    const spCount = 420;
    const spGeo = new THREE.BufferGeometry();
    const spPos = new Float32Array(spCount * 3);
    this._whaleSplashSeeds = [];
    for (let i = 0; i < spCount; i++) {
      const isCoreGeyser = i < 160;
      const a = (i / spCount) * Math.PI * 2 * 3 + (i % 7) * 0.21;
      const speedR = isCoreGeyser ? (0.8 + (i % 7) * 0.52) : (3.2 + (i % 11) * 0.82);
      const peakH = isCoreGeyser ? (6.2 + (i % 13) * 0.65) : (2.6 + (i % 9) * 0.68);
      this._whaleSplashSeeds.push({ a, speedR, peakH });
    }
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const whaleSplashPoints = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({
        size: 0.68,
        map: glowDotTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      })
    );
    whaleWrap.add(whaleSplashPoints);

    // 숨구멍에서 하늘 높이(+9.6m) 치솟아 오르는 160개 하트·브이형 고래 물안개 분수(Blowhole Spout)!
    const spoutCount = 160;
    const spoutGeo = new THREE.BufferGeometry();
    const spoutPos = new Float32Array(spoutCount * 3);
    this._whaleSpoutSeeds = [];
    for (let i = 0; i < spoutCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const spreadA = (i / spoutCount) * Math.PI * 2;
      const uRank = (i % 40) / 40;
      this._whaleSpoutSeeds.push({
        side,
        spreadA,
        uRank,
        isCalf: i >= 120
      });
    }
    spoutGeo.setAttribute('position', new THREE.BufferAttribute(spoutPos, 3));
    const whaleSpoutPoints = new THREE.Points(
      spoutGeo,
      new THREE.PointsMaterial({
        size: 0.62,
        map: glowDotTex,
        color: 0xe8fbff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      })
    );
    whaleWrap.add(whaleSpoutPoints);

    // 공중 도약 중 거대한 가슴지느러미 끝에서 흩날리는 120개 은하수 물방울 리본 트레일!
    const wtCount = 120;
    const wtGeo = new THREE.BufferGeometry();
    const wtPos = new Float32Array(wtCount * 3);
    wtGeo.setAttribute('position', new THREE.BufferAttribute(wtPos, 3));
    const wingTrailPoints = new THREE.Points(
      wtGeo,
      new THREE.PointsMaterial({
        size: 0.48,
        map: glowDotTex,
        color: 0xcaf8ff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    whaleWrap.add(wingTrailPoints);

    // 유치한 알록달록 무지개 아치를 완전히 제거하고, 대자연 다큐멘터리 감성의
    // '천상의 바다 윤슬 빛기둥(Crepuscular Sun-Shafts) · 진주빛 다이아몬드 물안개 베일 · 청록 발광 플랑크톤 수면 윤슬 파동'으로 품격 있게 구현!
    const sunbeamGroup = new THREE.Group();
    const beamShaftTex = window.Game.createBakedTexture(64, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let x = 0; x < w; x += 2) {
        const u = (x + 1) / w;
        const edgeFade = Math.pow(Math.sin(u * Math.PI), 1.6);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, 'rgba(255, 252, 240, 0.00)');
        g.addColorStop(0.18, `rgba(255, 251, 235, ${(0.42 * edgeFade).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(218, 250, 255, ${(0.34 * edgeFade).toFixed(3)})`);
        g.addColorStop(0.88, `rgba(176, 244, 248, ${(0.20 * edgeFade).toFixed(3)})`);
        g.addColorStop(1.00, 'rgba(160, 238, 245, 0.00)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 2, h);
      }
    });
    const mistVeilTex = window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, 'rgba(240, 252, 255, 0.00)');
      g.addColorStop(0.45, 'rgba(232, 252, 255, 0.34)');
      g.addColorStop(0.82, 'rgba(206, 248, 252, 0.48)');
      g.addColorStop(1.00, 'rgba(220, 252, 255, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const haloGlowRingTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.16, w * 0.5, h * 0.5, w * 0.49);
      g.addColorStop(0.00, 'rgba(186, 250, 255, 0.00)');
      g.addColorStop(0.42, 'rgba(186, 252, 250, 0.52)');
      g.addColorStop(0.72, 'rgba(254, 249, 218, 0.36)');
      g.addColorStop(1.00, 'rgba(186, 250, 255, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    const beamSpecs = [
      { x: 0.0, y: 14.5, z: 0.0, rTop: 1.9, rBot: 5.5, h: 29.0, tiltZ: 0.00, col: 0xfff8e1, opScale: 0.26 },
      { x: -3.8, y: 13.5, z: -0.6, rTop: 1.6, rBot: 4.5, h: 27.0, tiltZ: 0.14, col: 0xe6faff, opScale: 0.20 },
      { x: 3.8, y: 13.5, z: 0.6, rTop: 1.6, rBot: 4.5, h: 27.0, tiltZ: -0.14, col: 0xe6faff, opScale: 0.20 },
      { x: -7.2, y: 12.2, z: -1.2, rTop: 1.35, rBot: 3.8, h: 24.5, tiltZ: 0.25, col: 0xc4f6f2, opScale: 0.15 },
      { x: 7.2, y: 12.2, z: 1.2, rTop: 1.35, rBot: 3.8, h: 24.5, tiltZ: -0.25, col: 0xc4f6f2, opScale: 0.15 },
      { x: -1.9, y: 15.0, z: 1.4, rTop: 1.45, rBot: 4.0, h: 29.5, tiltZ: 0.07, col: 0xfffbeb, opScale: 0.17 },
      { x: 2.1, y: 15.0, z: -1.4, rTop: 1.45, rBot: 4.0, h: 29.5, tiltZ: -0.07, col: 0xdff9ff, opScale: 0.17 }
    ];
    const beamMeshes = beamSpecs.map((bs, idx) => {
      const bMat = new THREE.MeshBasicMaterial({
        map: beamShaftTex,
        color: bs.col,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const bMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(bs.rTop, bs.rBot, bs.h, 20, 1, true),
        bMat
      );
      bMesh.position.set(bs.x, bs.y, bs.z);
      bMesh.rotation.z = bs.tiltZ;
      bMesh.userData = { baseOpScale: bs.opScale, baseTiltZ: bs.tiltZ, phase: idx * 0.9 };
      sunbeamGroup.add(bMesh);
      return bMesh;
    });

    const mistVeilMat = new THREE.MeshBasicMaterial({
      map: mistVeilTex,
      color: 0xf0fcff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mistVeilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 13.8, 7.6, 36, 1, true),
      mistVeilMat
    );
    mistVeilMesh.position.set(0, 3.6, 0);
    mistVeilMesh.userData = { baseOpScale: 0.42 };
    sunbeamGroup.add(mistVeilMesh);

    const surfaceGlowRings = [0, 1].map(rIdx => {
      const sgMat = new THREE.MeshBasicMaterial({
        map: haloGlowRingTex,
        color: rIdx === 0 ? 0xa5f8f5 : 0xfff8dc,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sgPlane = new THREE.PlaneGeometry(rIdx === 0 ? 22.0 : 30.0, rIdx === 0 ? 22.0 : 30.0);
      sgPlane.rotateX(-Math.PI / 2);
      const sgMesh = new THREE.Mesh(sgPlane, sgMat);
      sgMesh.position.set(0, 0.13 + rIdx * 0.02, 0);
      sgMesh.userData = { baseOpScale: rIdx === 0 ? 0.58 : 0.36, baseScale: 1.0 };
      sunbeamGroup.add(sgMesh);
      return sgMesh;
    });

    const mhCount = 180;
    const mhGeo = new THREE.BufferGeometry();
    const mhPos = new Float32Array(mhCount * 3);
    for (let i = 0; i < mhCount; i++) {
      const a = (i / mhCount) * Math.PI * 2 * 4.0;
      const r = 2.8 + (i % 13) * 0.95;
      mhPos[i * 3] = Math.cos(a) * r;
      mhPos[i * 3 + 1] = 0.6 + (i / mhCount) * 14.2;
      mhPos[i * 3 + 2] = Math.sin(a) * r;
    }
    mhGeo.setAttribute('position', new THREE.BufferAttribute(mhPos, 3));
    const mistHaloPoints = new THREE.Points(
      mhGeo,
      new THREE.PointsMaterial({
        size: 0.38,
        map: glowDotTex,
        color: 0xf4fcff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    mistHaloPoints.userData = { baseOpScale: 0.85 };
    sunbeamGroup.add(mistHaloPoints);

    sunbeamGroup.position.set(0, 0.08, 0);
    sunbeamGroup.visible = false;
    whaleWrap.add(sunbeamGroup);

    this.publicSpaceGroup.add(whaleWrap);
    this.miracleWhale = {
      wrap: whaleWrap,
      body: whaleBodyGroup,
      motherRig,
      calfRig,
      bubbleNetGroup,
      bNetMat,
      bNetOrbs,
      splashRing,
      splashRing2,
      splashRing3,
      splashPoints: whaleSplashPoints,
      spoutPoints: whaleSpoutPoints,
      wingTrailPoints,
      sunbeamGroup,
      beamMeshes,
      mistVeilMesh,
      surfaceGlowRings,
      mistHaloPoints,
      rainbowGroup: null,
      cycleTimer: 0,
      breachIndex: 0,
      actType: 0,
      justBreached: false
    };

    // 3) '발광 해파리 은하수 승천 대행진' (대왕 여왕해파리 포함 48마리 3색 해파리가 수중에서 하늘 위까지 승천 + 320개 별빛 포자!)
    const jellyGroup = new THREE.Group();
    jellyGroup.visible = false;
    const bellGeo = new THREE.SphereGeometry(0.50, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const tentGeo = new THREE.CylinderGeometry(0.024, 0.008, 1.32, 6);
    const jMats = [
      new THREE.MeshPhongMaterial({
        color: '#ff9ebb', emissive: '#ff4d8d', emissiveIntensity: 0.68,
        specular: 0xffffff, shininess: 115, transparent: true, opacity: 0.82, side: THREE.DoubleSide
      }),
      new THREE.MeshPhongMaterial({
        color: '#e0aaff', emissive: '#9d4edd', emissiveIntensity: 0.68,
        specular: 0xffffff, shininess: 115, transparent: true, opacity: 0.82, side: THREE.DoubleSide
      }),
      new THREE.MeshPhongMaterial({
        color: '#90f1ef', emissive: '#00bbf9', emissiveIntensity: 0.64,
        specular: 0xffffff, shininess: 115, transparent: true, opacity: 0.82, side: THREE.DoubleSide
      })
    ];

    this.miracleJellies = [];
    const jellyTotal = 48;
    for (let i = 0; i < jellyTotal; i++) {
      const jItem = new THREE.Group();
      const mat = jMats[i % jMats.length];
      const isQueen = i % 12 === 0;
      const baseScale = isQueen ? 1.85 : (0.88 + (i % 4) * 0.16);
      jItem.scale.setScalar(baseScale);

      const bell = new THREE.Mesh(bellGeo, mat);
      jItem.add(bell);
      const tentCount = isQueen ? 6 : 4;
      for (let t = 0; t < tentCount; t++) {
        const ta = (t / tentCount) * Math.PI * 2;
        const tent = new THREE.Mesh(tentGeo, mat);
        tent.position.set(Math.cos(ta) * 0.20, -0.64, Math.sin(ta) * 0.20);
        jItem.add(tent);
      }
      // 섬을 감싼 360도 바다 전체에서 은하수처럼 피어오르도록 원형 전역 배치!
      const a = (i / jellyTotal) * Math.PI * 2 + (i % 3) * 0.14;
      const r = 24.5 + (i % 7) * 7.2;
      const y = -19.0 + (i / jellyTotal) * 23.2;
      jItem.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      jellyGroup.add(jItem);
      this.miracleJellies.push({ group: jItem, bell, baseA: a, radius: r, y, baseScale, phase: i * 0.55 });
    }

    // 360도 바다 전체 해파리 행렬 둘레에 흩날리는 360개 분홍·보라 은하수 별빛 포자 입자!
    const jdCount = 360;
    const jdGeo = new THREE.BufferGeometry();
    const jdPos = new Float32Array(jdCount * 3);
    for (let i = 0; i < jdCount; i++) {
      const a = (i / jdCount) * Math.PI * 2 + Math.sin(i * 1.3) * 0.08;
      const r = 23.0 + (i % 12) * 4.6;
      jdPos[i * 3] = Math.cos(a) * r;
      jdPos[i * 3 + 1] = -18.5 + (i / jdCount) * 23.0;
      jdPos[i * 3 + 2] = Math.sin(a) * r;
    }
    jdGeo.setAttribute('position', new THREE.BufferAttribute(jdPos, 3));
    this.jellyStardustPoints = new THREE.Points(
      jdGeo,
      new THREE.PointsMaterial({
        size: 0.48,
        map: glowDotTex,
        color: 0xffb3ec,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    jellyGroup.add(this.jellyStardustPoints);

    this.jellyParadeGroup = jellyGroup;
    this.publicSpaceGroup.add(jellyGroup);
  }

  setMiracleEvent(type) {
    this.activeMiracle = type || null;
    this.miracleTime = 0;
    if (this.blueTearsPoints) {
      this.blueTearsPoints.visible = this.activeMiracle === 'bluetears';
    }
    if (this.blueTearsGroup) {
      this.blueTearsGroup.visible = this.activeMiracle === 'bluetears';
    }
    if (this.miracleWhale && this.miracleWhale.wrap) {
      const mw = this.miracleWhale;
      mw.wrap.visible = this.activeMiracle === 'whalebreach';
      mw.cycleTimer = 0.05;
      mw.breachIndex = 0;
      mw.actType = 0;
      mw.justBreached = false;
      mw.wrap.position.set(0.0, 0, 35.6);
      mw.wrap.rotation.y = Math.atan2(0.0, -35.6) + 1.30; // 남쪽 해변 정면에서 한 카메라 앵글로 담기도록 가로 측면 구도 고정!
      if (mw.bNetMat) mw.bNetMat.opacity = 0;
      if (mw.spoutPoints) mw.spoutPoints.material.opacity = 0;
      if (mw.wingTrailPoints) mw.wingTrailPoints.material.opacity = 0;
      if (mw.splashPoints) mw.splashPoints.material.opacity = 0;
      if (mw.splashRing) mw.splashRing.material.opacity = 0;
      if (mw.splashRing2) mw.splashRing2.material.opacity = 0;
      if (mw.splashRing3) mw.splashRing3.material.opacity = 0;
      if (mw.sunbeamGroup) mw.sunbeamGroup.visible = false;
    }
    if (this.jellyParadeGroup) {
      this.jellyParadeGroup.visible = this.activeMiracle === 'jellyparade';
    }
  }

  _updateMiracles(dt) {
    if (!this.activeMiracle) return;
    this.miracleTime += dt;

    if (this.activeMiracle === 'bluetears' && this.blueTearsPoints) {
      const pos = this.blueTearsPoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        // 섬 둘레 360도 바다 전체를 감싸며 천천히 해류를 따라 흐르는 야광 플랑크톤 대물결!
        const a = this._btAngles[i] + this.miracleTime * 0.08 + Math.sin(this.time * 0.5 + (i % 11)) * 0.04;
        const waveSurge = Math.sin(this.time * 1.9 + this._btAngles[i] * 3.0) * 1.05;
        const r = this._btRadii[i] + waveSurge;
        const baseY = this._btDepthOffset ? this._btDepthOffset[i] : 0.06;
        pos.setXYZ(
          i,
          Math.cos(a) * r,
          baseY + Math.sin(this.time * 2.5 + i * 0.35) * 0.08,
          Math.sin(a) * r
        );
      }
      pos.needsUpdate = true;
      this.blueTearsPoints.material.opacity = 0.78 + Math.sin(this.time * 3.0) * 0.20;

      if (this.blueTearsRipples) {
        for (let i = 0; i < this.blueTearsRipples.length; i++) {
          const rp = this.blueTearsRipples[i];
          const u = ((this.miracleTime * 0.55 + rp.phase) % 1);
          const sc = 0.6 + u * 3.4;
          rp.mesh.scale.set(sc, sc, 1);
          rp.mat.opacity = Math.sin(u * Math.PI) * 0.68;
        }
      }

    } else if (this.activeMiracle === 'whalebreach' && this.miracleWhale) {
      const mw = this.miracleWhale;
      mw.justBreached = false;
      const period = 8.4;
      const prevT = mw.cycleTimer;
      mw.cycleTimer += dt;
      if (mw.cycleTimer >= period) {
        mw.cycleTimer -= period;
        mw.breachIndex = (mw.breachIndex + 1) % 6;
        mw.actType = mw.breachIndex % 3;
        // 카메라를 계속 돌릴 필요 없이 남쪽 해변 정면 바다 한곳에서 1~3막이 연속으로 펼쳐지도록 집중 배치!
        const spots = [
          [0.0, 35.6, 1],
          [-2.2, 36.0, -1],
          [2.2, 35.6, 1],
          [-1.4, 36.2, -1],
          [1.4, 35.8, 1],
          [0.0, 36.0, -1]
        ];
        const sp = spots[mw.breachIndex];
        mw.wrap.position.set(sp[0], 0, sp[1]);
        mw.wrap.rotation.y = Math.atan2(-sp[0], -sp[1]) + sp[2] * 1.30;
        mw.justBreached = true;
      } else if (prevT < 0.85 && mw.cycleTimer >= 0.85) {
        mw.justBreached = true;
      }

      const t = mw.cycleTimer;
      const act = mw.actType || 0;
      const mRig = mw.motherRig;
      const cRig = mw.calfRig;

      // 매 프레임 기본 리셋
      if (mw.bNetMat) mw.bNetMat.opacity = 0;
      if (mw.spoutPoints) mw.spoutPoints.material.opacity = 0;
      if (mw.wingTrailPoints) mw.wingTrailPoints.material.opacity = 0;
      if (mw.splashRing3) mw.splashRing3.material.opacity = 0;

      // 공통 물보라 파티클 & 무지개 헬퍼
      const updateSplashCrown = (burstU, centerZ, opacityVal, heightMul = 1.0) => {
        if (!mw.splashPoints || !this._whaleSplashSeeds) return;
        const spAttr = mw.splashPoints.geometry.attributes.position;
        const clampedU = Math.min(1, Math.max(0, burstU));
        const burstSin = Math.sin(clampedU * Math.PI);
        for (let i = 0; i < this._whaleSplashSeeds.length; i++) {
          const sd = this._whaleSplashSeeds[i];
          const rad = clampedU * sd.speedR;
          const sy = Math.max(0.05, burstSin * sd.peakH * heightMul - clampedU * clampedU * 1.9);
          spAttr.setXYZ(i, Math.cos(sd.a) * rad, sy, centerZ + Math.sin(sd.a) * rad);
        }
        spAttr.needsUpdate = true;
        mw.splashPoints.material.opacity = opacityVal;
      };

      const updateSunbeamHalo = (alphaVal, zOff = 0) => {
        if (!mw.sunbeamGroup) return;
        mw.sunbeamGroup.position.z = zOff;
        mw.sunbeamGroup.rotation.y = Math.atan2(-mw.wrap.position.x, -mw.wrap.position.z) - mw.wrap.rotation.y;
        mw.sunbeamGroup.visible = alphaVal > 0.015;
        if (!mw.sunbeamGroup.visible) return;

        if (mw.beamMeshes) {
          for (let i = 0; i < mw.beamMeshes.length; i++) {
            const bm = mw.beamMeshes[i];
            const ud = bm.userData || {};
            const shimmer = 0.86 + Math.sin(this.time * 1.8 + (ud.phase || 0)) * 0.14;
            bm.material.opacity = alphaVal * (ud.baseOpScale || 0.4) * shimmer;
            bm.rotation.z = (ud.baseTiltZ || 0) + Math.sin(this.time * 0.9 + (ud.phase || 0)) * 0.03;
          }
        }
        if (mw.mistVeilMesh) {
          mw.mistVeilMesh.material.opacity = alphaVal * 0.40;
          mw.mistVeilMesh.rotation.y = this.time * 0.14;
        }
        if (mw.surfaceGlowRings) {
          for (let i = 0; i < mw.surfaceGlowRings.length; i++) {
            const sg = mw.surfaceGlowRings[i];
            const pulse = 0.94 + Math.sin(this.time * 2.1 + i * 1.4) * 0.10;
            sg.scale.set(pulse, pulse, 1);
            sg.material.opacity = alphaVal * (sg.userData.baseOpScale || 0.45);
          }
        }
        if (mw.mistHaloPoints) {
          mw.mistHaloPoints.rotation.y = this.time * 0.18;
          mw.mistHaloPoints.position.y = Math.sin(this.time * 1.3) * 0.45;
          mw.mistHaloPoints.material.opacity = alphaVal * 0.86;
        }
      };

      const updateWingRibbon = (mx, my, mz, rollZ, alphaVal) => {
        if (!mw.wingTrailPoints) return;
        const wtAttr = mw.wingTrailPoints.geometry.attributes.position;
        const count = wtAttr.count;
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const lag = (i / count) * 6.5;
          const span = 7.4 * side;
          const rx = mx + Math.cos(rollZ) * span + Math.sin(this.time * 4.0 + i) * 0.35;
          const ry = Math.max(0.12, my + Math.sin(rollZ) * span - lag * 0.42);
          const rz = mz - lag * 1.15;
          wtAttr.setXYZ(i, rx, ry, rz);
        }
        wtAttr.needsUpdate = true;
        mw.wingTrailPoints.material.opacity = alphaVal;
      };

      if (act === 0) {
        // =========================================================
        // [제1막] 에메랄드 나선 버블넷 전조 -> 어미·아기 천공 360도 배럴롤 대도약 & 14밴드 쌍무지개!
        // =========================================================
        if (t < 1.35 && mw.bNetMat && mw.bNetOrbs) {
          const bu = t / 1.35;
          mw.bNetMat.opacity = Math.sin(bu * Math.PI) * 0.82;
          for (let b = 0; b < mw.bNetOrbs.length; b++) {
            const ob = mw.bNetOrbs[b];
            const ang = ob.baseA + t * 2.6;
            const r = ob.rad * (0.72 + bu * 0.45);
            ob.mesh.position.set(Math.cos(ang) * r, 0.08 + Math.sin(t * 5.0 + ob.phase) * 0.16, -6.5 + Math.sin(ang) * r);
          }
        }

        const jumpStart = 0.80;
        const jumpDur = 5.45;
        if (t >= jumpStart && t <= jumpStart + jumpDur) {
          const u = (t - jumpStart) / jumpDur;
          const arcSin = Math.sin(u * Math.PI);
          const wy = -13.2 + arcSin * 28.0; // 수심 -13.2m에서 상공 +14.8m까지 경이로운 천공 도약!
          const wz = (u - 0.5) * 11.8; // 한 화면 프레임 안에서 온전히 담기도록 도약 폭 응축!
          const pitch = -Math.cos(u * Math.PI) * 1.08;
          const roll = Math.sin(u * Math.PI) * Math.PI * 1.85; // 우아한 슬로우모션 공중 배럴롤 회전!

          mw.body.visible = true;
          mw.body.position.set(-1.0, wy, wz);
          mw.body.rotation.set(pitch, 0, roll);
          if (mRig) {
            const wingFlap = Math.sin(u * Math.PI * 3.0) * 0.34;
            if (mRig.pecL) mRig.pecL.rotation.z = 0.28 + wingFlap;
            if (mRig.pecR) mRig.pecR.rotation.z = -0.28 - wingFlap;
            if (mRig.tailPivot) mRig.tailPivot.rotation.x = Math.sin(u * Math.PI * 4.0) * 0.28;
          }

          // 옆에서 함께 귀엽게 동반 도약하는 아기 혹등고래!
          if (cRig && cRig.group) {
            const cu = Math.min(1, Math.max(0, (u - 0.08) / 0.86));
            cRig.group.visible = cu > 0 && cu < 1;
            const cy = -9.5 + Math.sin(cu * Math.PI) * 18.2;
            cRig.group.position.set(5.2, cy, wz - 1.6);
            cRig.group.rotation.set(-Math.cos(cu * Math.PI) * 0.96, -0.08, Math.sin(cu * Math.PI) * 0.45);
            if (cRig.tailPivot) cRig.tailPivot.rotation.x = Math.sin(this.time * 7.5) * 0.35;
          }

          const nearSurf = Math.max(0, 1 - Math.abs(wy) / 6.2);
          const rs = 0.9 + u * 3.8;
          mw.splashRing.position.set(-1.0, 0.10, wz);
          mw.splashRing2.position.set(-1.0, 0.08, wz);
          mw.splashRing3.position.set(-1.0, 0.06, wz);
          mw.splashRing.scale.set(rs, rs, 1);
          mw.splashRing2.scale.set(rs * 1.38, rs * 1.38, 1);
          mw.splashRing3.scale.set(rs * 1.78, rs * 1.78, 1);
          mw.splashRing.material.opacity = Math.max(nearSurf * 0.92, Math.sin(u * Math.PI) * 0.42);
          mw.splashRing2.material.opacity = Math.max(nearSurf * 0.65, Math.sin(u * Math.PI) * 0.30);
          mw.splashRing3.material.opacity = Math.sin(u * Math.PI) * 0.42;

          updateSplashCrown(u * 1.12, wz * 0.55, Math.sin(u * Math.PI) * 0.94, 1.18);
          updateWingRibbon(-1.0, Math.max(0.5, wy), wz, roll, Math.sin(u * Math.PI) * 0.86);
          updateSunbeamHalo(Math.sin(Math.min(1, Math.max(0, (u - 0.06) / 0.92)) * Math.PI) * 0.82, wz * 0.25);
        } else if (t < jumpStart) {
          mw.body.visible = false;
          if (cRig && cRig.group) cRig.group.visible = false;
          updateSunbeamHalo(0);
        } else {
          mw.body.visible = false;
          if (cRig && cRig.group) cRig.group.visible = false;
          const fade = Math.max(0, 1 - (t - (jumpStart + jumpDur)) / 2.15);
          mw.splashRing.scale.setScalar(4.7 + (1 - fade) * 1.8);
          mw.splashRing2.scale.setScalar(6.2 + (1 - fade) * 2.2);
          mw.splashRing3.scale.setScalar(7.8 + (1 - fade) * 2.6);
          mw.splashRing.material.opacity = fade * 0.48;
          mw.splashRing2.material.opacity = fade * 0.32;
          mw.splashRing3.material.opacity = fade * 0.24;
          if (mw.splashPoints) mw.splashPoints.material.opacity = fade * 0.30;
          updateSunbeamHalo(fade * 0.58);
        }

      } else if (act === 1) {
        // =========================================================
        // [제2막] 수면 유영 · 초대형 트윈 하트 물안개 분수(+9.8m) & 천사 날개 손인사(Pectoral Wave)!
        // =========================================================
        const swimDur = 7.4;
        if (t <= swimDur) {
          const u = t / swimDur;
          const surfFade = Math.sin(u * Math.PI);
          const wy = -3.8 + Math.min(1, surfFade * 2.2) * 3.55 + Math.sin(this.time * 2.1) * 0.18;
          const wz = -7.0 + u * 14.0;

          // 2.6초 ~ 6.4초 구간: 어미 고래가 몸을 옆으로 살짝 기울여 거대한 하얀 가슴지느러미를 하늘 높이 흔들어 인사!
          const waveWindow = (t > 2.4 && t < 6.4) ? Math.sin(((t - 2.4) / 4.0) * Math.PI) : 0;
          mw.body.visible = true;
          mw.body.position.set(-1.2, wy, wz);
          mw.body.rotation.set(Math.sin(this.time * 1.8) * 0.08, 0, waveWindow * 0.86);
          if (mRig) {
            if (mRig.pecL) {
              mRig.pecL.rotation.z = 0.25 + waveWindow * (0.68 + Math.sin(this.time * 4.8) * 0.26);
            }
            if (mRig.pecR) mRig.pecR.rotation.z = -0.26;
            if (mRig.tailPivot) mRig.tailPivot.rotation.x = Math.sin(this.time * 3.4) * 0.32;
          }

          if (cRig && cRig.group) {
            cRig.group.visible = true;
            cRig.group.position.set(4.8, wy - 0.22 + Math.sin(this.time * 3.0 + 1.0) * 0.18, wz - 2.2);
            cRig.group.rotation.set(Math.sin(this.time * 2.6) * 0.10, 0.05, Math.sin(this.time * 2.2) * 0.14);
            if (cRig.tailPivot) cRig.tailPivot.rotation.x = Math.sin(this.time * 5.2) * 0.36;
          }

          // 숨구멍에서 하늘 높이(+9.8m) 뿜어져 나오는 초대형 브이(V)·하트 물안개 분수!
          if (mw.spoutPoints && this._whaleSpoutSeeds && t > 0.55 && t < 5.4) {
            const su = (t - 0.55) / 4.85;
            const sAlpha = Math.sin(su * Math.PI) * 0.92;
            const spAttr = mw.spoutPoints.geometry.attributes.position;
            for (let i = 0; i < this._whaleSpoutSeeds.length; i++) {
              const sd = this._whaleSpoutSeeds[i];
              const prog = ((su * 2.2 + sd.uRank) % 1.0);
              const baseX = sd.isCalf ? 4.8 : -1.2;
              const baseZ = sd.isCalf ? (wz - 0.8) : (wz + 2.6);
              const maxH = sd.isCalf ? 5.4 : 9.8;
              const flare = prog * prog * (sd.isCalf ? 1.5 : 2.9);
              const px = baseX + sd.side * flare + Math.cos(sd.spreadA + this.time * 2.0) * prog * 0.95;
              const py = 0.35 + Math.sin(prog * Math.PI * 0.72) * maxH;
              const pz = baseZ + Math.sin(sd.spreadA) * prog * 1.1;
              spAttr.setXYZ(i, px, py, pz);
            }
            spAttr.needsUpdate = true;
            mw.spoutPoints.material.opacity = sAlpha;
          }

          if (waveWindow > 0.08) {
            updateWingRibbon(-1.2, 2.8 * waveWindow, wz + 1.0, 0.85, waveWindow * 0.72);
          }

          const rs = 1.3 + Math.sin(this.time * 2.4) * 0.25 + u * 1.4;
          mw.splashRing.position.set(0.6, 0.10, wz);
          mw.splashRing2.position.set(0.6, 0.08, wz - 1.6);
          mw.splashRing.scale.set(rs, rs, 1);
          mw.splashRing2.scale.set(rs * 1.45, rs * 1.45, 1);
          mw.splashRing.material.opacity = surfFade * 0.66;
          mw.splashRing2.material.opacity = surfFade * 0.44;
          updateSplashCrown(u, wz, surfFade * 0.42, 0.52);
          updateSunbeamHalo(surfFade * 0.74, wz * 0.25);
        } else {
          mw.body.visible = false;
          if (cRig && cRig.group) cRig.group.visible = false;
          const fade = Math.max(0, 1 - (t - swimDur) / 1.0);
          mw.splashRing.material.opacity = fade * 0.35;
          mw.splashRing2.material.opacity = fade * 0.22;
          updateSunbeamHalo(fade * 0.44);
        }

      } else {
        // =========================================================
        // [제3막] 어미·아기 나란히 동반 트윈 아치 점프 & 대왕 나비 꼬리 수면 강타(Tail-Lob Finale)!
        // =========================================================
        const archDur = 4.6;
        if (t <= archDur) {
          const u = t / archDur;
          const arcSin = Math.sin(u * Math.PI);
          const wy = -11.5 + arcSin * 23.8; // +12.3m 동반 트윈 점프!
          const wz = -6.0 + u * 12.0;
          const pitch = -Math.cos(u * Math.PI) * 1.12;

          mw.body.visible = true;
          mw.body.position.set(-2.4, wy, wz);
          mw.body.rotation.set(pitch, 0.10, -Math.sin(u * Math.PI) * 0.28);
          if (mRig) {
            const glideSpan = Math.sin(u * Math.PI) * 0.42;
            if (mRig.pecL) mRig.pecL.rotation.z = 0.22 + glideSpan;
            if (mRig.pecR) mRig.pecR.rotation.z = -0.22 - glideSpan;
            if (mRig.tailPivot) mRig.tailPivot.rotation.x = Math.sin(u * Math.PI * 3.0) * 0.34;
          }

          if (cRig && cRig.group) {
            cRig.group.visible = true;
            const cy = -9.2 + arcSin * 19.6;
            cRig.group.position.set(4.2, cy, wz - 0.6);
            cRig.group.rotation.set(pitch * 0.95, -0.12, Math.sin(u * Math.PI) * 0.32);
            if (cRig.tailPivot) cRig.tailPivot.rotation.x = Math.sin(u * Math.PI * 4.0) * 0.38;
          }

          const rs = 1.0 + u * 3.4;
          mw.splashRing.position.set(0.4, 0.10, wz);
          mw.splashRing2.position.set(0.4, 0.08, wz);
          mw.splashRing3.position.set(0.4, 0.06, wz);
          mw.splashRing.scale.set(rs, rs, 1);
          mw.splashRing2.scale.set(rs * 1.4, rs * 1.4, 1);
          mw.splashRing3.scale.set(rs * 1.85, rs * 1.85, 1);
          mw.splashRing.material.opacity = Math.sin(u * Math.PI) * 0.85;
          mw.splashRing2.material.opacity = Math.sin(u * Math.PI) * 0.58;
          mw.splashRing3.material.opacity = Math.sin(u * Math.PI) * 0.38;

          updateSplashCrown(u * 1.1, wz * 0.5, Math.sin(u * Math.PI) * 0.88, 1.05);
          updateWingRibbon(-2.4, Math.max(0.4, wy), wz, -0.25, Math.sin(u * Math.PI) * 0.78);
          updateSunbeamHalo(Math.sin(u * Math.PI) * 0.78, wz * 0.25);
        } else {
          // 4.6초 ~ 8.4초: 정면 프레임 중앙에서 거대한 나비 꼬리지느러미가 수면 위로 솟아 강렬한 물보라 피날레 강타!
          const subU = (t - archDur) / (period - archDur);
          if (cRig && cRig.group) cRig.group.visible = false;
          if (subU < 0.65) {
            const tu = subU / 0.65;
            mw.body.visible = true;
            mw.body.position.set(-1.6, -8.6 - tu * 5.2, 4.2);
            mw.body.rotation.set(Math.PI * 0.46, 0, 0);
            if (mRig && mRig.tailPivot) {
              mRig.tailPivot.rotation.x = Math.sin(tu * Math.PI * 2.0) * 0.62;
            }
          } else {
            mw.body.visible = false;
          }
          const slapBurst = Math.sin(subU * Math.PI);
          const rs = 1.6 + subU * 4.8;
          mw.splashRing.position.set(-1.6, 0.10, 4.2);
          mw.splashRing2.position.set(-1.6, 0.08, 4.2);
          mw.splashRing3.position.set(-1.6, 0.06, 4.2);
          mw.splashRing.scale.set(rs, rs, 1);
          mw.splashRing2.scale.set(rs * 1.42, rs * 1.42, 1);
          mw.splashRing3.scale.set(rs * 1.88, rs * 1.88, 1);
          mw.splashRing.material.opacity = slapBurst * 0.90;
          mw.splashRing2.material.opacity = slapBurst * 0.62;
          mw.splashRing3.material.opacity = slapBurst * 0.44;
          updateSplashCrown(subU, 4.2, slapBurst * 0.92, 1.25);
          updateSunbeamHalo((1 - subU) * 0.68, 2.5);
        }
      }

    } else if (this.activeMiracle === 'jellyparade' && this.jellyParadeGroup) {
      // 360도 바다 전체에서 바닷속(-19m)부터 하늘(+4.2m)까지 부드럽게 선회하며 솟아오르는 발광 해파리 대행진!
      for (let i = 0; i < this.miracleJellies.length; i++) {
        const j = this.miracleJellies[i];
        j.y += dt * 1.15;
        if (j.y > 4.2) j.y = -19.0;
        const curA = j.baseA + this.miracleTime * 0.065 + Math.sin(this.miracleTime * 0.34 + j.phase) * 0.05;
        const pulse = 1.0 + Math.sin(this.time * 2.8 + j.phase) * 0.16;
        j.bell.scale.set(pulse, 1 / pulse, pulse);
        j.group.position.set(
          Math.cos(curA) * j.radius,
          j.y,
          Math.sin(curA) * j.radius
        );
      }
      if (this.jellyStardustPoints) {
        this.jellyStardustPoints.rotation.y = this.miracleTime * 0.06;
        this.jellyStardustPoints.position.y = Math.sin(this.miracleTime * 1.2) * 0.6;
      }
    }
  }

  // 모든 정적 산호초 · 해저 은신처 · 해변 소품 · 수중 온천 · 비밀 명소 건축물을 공간 섹터 단위로 정밀 병합 + 월드 행렬 동결!
  finalizeStaticBatching() {
    if (this._staticBatchedDone) return;
    this._staticBatchedDone = true;
    const BU = window.Game && window.Game.BatchUtils;
    if (!BU) return;

    // 1. 공개 바다 해저 산호초 & 68개 해저 보금자리(최종 생태 스케일 반영 완료): 48m 섹터 그리드 정적 배칭 + 매트릭스 동결!
    if (this.publicUnderwaterCoralGroup) {
      BU.compactStaticGroup(this.publicUnderwaterCoralGroup, {
        sectorSize: 48,
        minBatchSize: 1,
        flattenSingle: true,
        freezeStatic: true
      });
    }

    // 2. 해변 바닷바람 풀포기 내부 잎사귀 병합
    if (this.beachSwayFloras) {
      for (let i = 0; i < this.beachSwayFloras.length; i++) {
        const bf = this.beachSwayFloras[i];
        if (bf && bf.group) {
          BU.compactStaticGroup(bf.group, { minBatchSize: 2, freezeStatic: false });
        }
      }
    }

    // 3. 공개 바다 섬 · 백사장 정적 소품(모래결, 조개알갱이, 야자수, 모래성, 바위, 파라솔, 타올 등) 섹터 병합
    if (this.publicSpaceGroup) {
      const pubSkip = new Set();
      if (this.publicUnderwaterFloraGroup) pubSkip.add(this.publicUnderwaterFloraGroup);
      if (this.publicUnderwaterCoralGroup) pubSkip.add(this.publicUnderwaterCoralGroup);
      if (this.droppedShellGroup) pubSkip.add(this.droppedShellGroup);
      if (this.mainBeachCustomGroup) pubSkip.add(this.mainBeachCustomGroup);
      if (this.mainBeachPlacementRing) pubSkip.add(this.mainBeachPlacementRing);
      if (this.beachTowel && this.beachTowel.group) pubSkip.add(this.beachTowel.group);
      if (this.ambientBubbles) pubSkip.add(this.ambientBubbles);
      if (this.marineSnow) pubSkip.add(this.marineSnow);
      if (this.reefStarlightPlankton) pubSkip.add(this.reefStarlightPlankton);
      if (this.beachSwayFloras) {
        for (let i = 0; i < this.beachSwayFloras.length; i++) {
          if (this.beachSwayFloras[i] && this.beachSwayFloras[i].group) pubSkip.add(this.beachSwayFloras[i].group);
        }
      }
      if (this.interactiveProps) {
        for (let i = 0; i < this.interactiveProps.length; i++) {
          if (this.interactiveProps[i] && this.interactiveProps[i].group) pubSkip.add(this.interactiveProps[i].group);
        }
      }
      if (this.treasureNodes) {
        for (let i = 0; i < this.treasureNodes.length; i++) {
          if (this.treasureNodes[i] && this.treasureNodes[i].group) pubSkip.add(this.treasureNodes[i].group);
        }
      }
      if (this.godRays) {
        for (let i = 0; i < this.godRays.length; i++) {
          if (this.godRays[i] && this.godRays[i].mesh) pubSkip.add(this.godRays[i].mesh);
        }
      }
      if (this.residentTowels) {
        for (let i = 0; i < this.residentTowels.length; i++) {
          const rt = this.residentTowels[i];
          if (rt) {
            pubSkip.add(rt);
            BU.compactStaticGroup(rt, { minBatchSize: 2, freezeStatic: true });
          }
        }
      }
      if (this.iceberg && this.iceberg.group) {
        pubSkip.add(this.iceberg.group);
      }
      if (this.mapSignpostGroups) {
        for (let i = 0; i < this.mapSignpostGroups.length; i++) {
          if (this.mapSignpostGroups[i]) pubSkip.add(this.mapSignpostGroups[i]);
        }
      }
      if (this.publicSunbeds) {
        for (let i = 0; i < this.publicSunbeds.length; i++) {
          if (this.publicSunbeds[i] && this.publicSunbeds[i].group) pubSkip.add(this.publicSunbeds[i].group);
        }
      }
      if (this.dalsuMerchant && this.dalsuMerchant.rootGroup) {
        pubSkip.add(this.dalsuMerchant.rootGroup);
      }
      if (this.mainBeachCustomGroup) {
        pubSkip.add(this.mainBeachCustomGroup);
      }
      if (this.publicBeachCustomGroup) {
        pubSkip.add(this.publicBeachCustomGroup);
      }
      BU.compactStaticGroup(this.publicSpaceGroup, {
        sectorSize: 36,
        minBatchSize: 2,
        freezeStatic: true,
        skipSubtreeSet: pubSkip
      });
    }

    if (this.iceberg && this.iceberg.group) {
      const iceSkip = new Set();
      if (this.iceberg.deckMesh) iceSkip.add(this.iceberg.deckMesh);
      if (this.iceberg.hullMesh) iceSkip.add(this.iceberg.hullMesh);
      if (this.iceberg.xmasTreeGroup) iceSkip.add(this.iceberg.xmasTreeGroup);
      BU.compactStaticGroup(this.iceberg.group, {
        minBatchSize: 2,
        freezeStatic: true,
        skipSubtreeSet: iceSkip
      });
    }

    // 4. 해변 모닥불 라운지 및 해저 버블 샘 정적 구조물 병합 + 동결
    if (this.underwaterBubbleSpring && this.underwaterBubbleSpring.group) {
      const ubs = this.underwaterBubbleSpring;
      const ubsSkip = new Set();
      if (ubs.causticCone) ubsSkip.add(ubs.causticCone);
      if (ubs.light) ubsSkip.add(ubs.light);
      if (ubs.statueFish) ubsSkip.add(ubs.statueFish);
      if (ubs.hitMesh) ubsSkip.add(ubs.hitMesh);
      BU.compactStaticGroup(ubs.group, {
        minBatchSize: 2,
        freezeStatic: false,
        skipSubtreeSet: ubsSkip
      });
    }
    if (this.hotSpring && this.hotSpring.group) {
      const hs = this.hotSpring;
      const hsSkip = new Set();
      if (hs.animGroup) hsSkip.add(hs.animGroup);
      if (hs.hitMesh) hsSkip.add(hs.hitMesh);
      if (hs.selectedSeatRing) hsSkip.add(hs.selectedSeatRing);
      if (hs.poolDisk) hsSkip.add(hs.poolDisk);
      if (hs.spaMistVeil) hsSkip.add(hs.spaMistVeil);
      if (hs.auroraHalo) hsSkip.add(hs.auroraHalo);
      if (hs.coreGem) hsSkip.add(hs.coreGem);
      if (hs.warmLight) hsSkip.add(hs.warmLight);
      if (hs.seatHitMeshes) hs.seatHitMeshes.forEach(m => hsSkip.add(m));
      if (hs.seats) hs.seats.forEach(s => { if (s && s.seatGroup) hsSkip.add(s.seatGroup); });
      if (hs.spaRipples) hs.spaRipples.forEach(r => { if (r && r.mesh) hsSkip.add(r.mesh); });
      if (hs.floatingLotuses) hs.floatingLotuses.forEach(l => { if (l && l.mesh) hsSkip.add(l.mesh); });
      BU.compactStaticGroup(hs.group, {
        minBatchSize: 2,
        freezeStatic: false,
        skipSubtreeSet: hsSkip
      });
    }

    // 5. 나만의 해변 아지트(기본 지형·식생 + 단계별 확장 그룹 + 수중 산호 화원) 정적 병합
    if (this.sanctuaryUnderwaterCoralGroup) {
      BU.compactStaticGroup(this.sanctuaryUnderwaterCoralGroup, {
        sectorSize: 28,
        minBatchSize: 1,
        flattenSingle: true,
        freezeStatic: true
      });
    }
    if (this.sanctuary && this.sanctuary.group) {
      const sc = this.sanctuary;
      [sc.lv2Group, sc.lv3Group, sc.lv4Group, sc.lv5Group].forEach(lvGrp => {
        if (lvGrp) BU.compactStaticGroup(lvGrp, { minBatchSize: 2, freezeStatic: false });
      });
      const scSkip = new Set();
      [
        sc.hitMesh, sc.lv2Group, sc.lv3Group, sc.lv4Group, sc.lv5Group,
        sc.coveFoamRing, sc.coveWaveRing, this.sanctuaryCustomGroup, this.sanctuaryPlacementRing
      ].forEach(n => { if (n) scSkip.add(n); });
      BU.compactStaticGroup(sc.group, {
        minBatchSize: 2,
        freezeStatic: false,
        skipSubtreeSet: scSkip
      });
    }

  }

  // ═══════════════════════════════════════════════════════════════════════════
  // [나만의 물고기 시스템] 물가 '진주 조개 요람' + 바닷속 '반짝이 먹이(빛방울)' + 5대 어종 3D 빌더
  // ═══════════════════════════════════════════════════════════════════════════
  _buildSanctuaryClamCradleAndFoodOrbs(sanctRealm, sy = 0) {
    // 1. 물가 '진주 조개 요람' (x = -2.85, z = 8.15, 모래톱 물가 여울 구간)
    const cradleX = -2.85;
    const cradleZ = 8.15;
    const cradleY = this._getRealmGroundHeight('my_sanctuary', cradleX, cradleZ);
    const cradleRoot = new THREE.Group();
    cradleRoot.position.set(cradleX, cradleY + 0.04, cradleZ);
    cradleRoot.rotation.y = 0.34;
    cradleRoot.scale.setScalar(1.55);
    sanctRealm.add(cradleRoot);

    // 바닥 하늘색 원형 링 비표시 (참조 호환성만 유지)
    const haloGeo = new THREE.RingGeometry(0.76, 1.32, 36);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      visible: false,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const cradleHalo = new THREE.Mesh(haloGeo, haloMat);
    cradleHalo.position.y = 0.025;
    cradleHalo.visible = false;
    haloMat.opacity = 0;
    cradleRoot.add(cradleHalo);

    const pedestalPearlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.22
    });

    // 1) [모래 받침 — 조개 골을 뚫지 않도록 축소·비표시하여 조개 요람이 해변 모래 위에 직접 놓이도록 처리]
    const bowlSandMat = new THREE.MeshStandardMaterial({
      color: 0xfdf6e2,
      map: this._sandTex || null,
      roughness: 0.88,
      metalness: 0.02,
      visible: false
    });
    const bowlSandBed = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.04, 32), bowlSandMat);
    bowlSandBed.position.set(0, 0.015, -0.08);
    bowlSandBed.visible = false;
    bowlSandBed.receiveShadow = true;
    cradleRoot.add(bowlSandBed);

    // 2) [일체형 3D 부채꼴 가리비/대왕조개 패각 빌더 (Single-Mesh Parametric Scallop)]
    const clamShellMat = new THREE.MeshStandardMaterial({
      map: this._getClamCradleShellTexture(),
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 0.10,
      roughness: 0.26,
      metalness: 0.05,
      side: THREE.DoubleSide
    });

    const buildTrueScallopValveGeo = (isUpper = false) => {
      const nRad = 32;
      const nAng = 72;
      const stride = nAng + 1;
      const layerVerts = (nRad + 1) * stride;
      const totalVerts = layerVerts * 2;
      const positions = new Float32Array(totalVerts * 3);
      const uvs = new Float32Array(totalVerts * 2);
      const indices = [];

      for (let iu = 0; iu <= nRad; iu++) {
        const u = iu / nRad;
        for (let iv = 0; iv <= nAng; iv++) {
          const v = (iv / nAng) * 2 - 1;
          const az = v * 1.15;
          const earBoost = (u < 0.22 && Math.abs(v) > 0.78) ? 0.08 * Math.sin((u / 0.22) * Math.PI) : 0;
          const fanEnv = 0.70 + 0.30 * Math.cos(v * Math.PI * 0.5) + earBoost;
          const ribWave = Math.cos(v * 8.0 * Math.PI);
          const scallopMargin = 1.0 + 0.048 * Math.pow(u, 1.5) * ribWave;
          const r = (0.06 + 0.90 * u) * fanEnv * scallopMargin;
          const px = Math.sin(az) * r * 1.10;
          const pz = Math.cos(az) * r - 0.06;

          const bowlArch = Math.sin(u * Math.PI * 0.86) * (1.0 - 0.20 * v * v) * 0.165;
          const fluteRelief = Math.sin(u * Math.PI * 0.88) * (0.014 + 0.026 * u) * ribWave;
          const shellThick = 0.042 * (1.0 - 0.35 * u);
          const yCenter = isUpper
            ? (bowlArch + fluteRelief * 0.75)
            : (-bowlArch * 0.65 + fluteRelief * 0.55 + Math.pow(u, 2.2) * 0.08);
          const yIn = yCenter + shellThick * 0.5;
          const yOut = yCenter - shellThick;

          const idxTop = iu * stride + iv;
          const idxBot = layerVerts + idxTop;
          const tBase = idxTop * 3;
          const bBase = idxBot * 3;
          positions[tBase] = px;
          positions[tBase + 1] = yIn;
          positions[tBase + 2] = pz;
          positions[bBase] = px;
          positions[bBase + 1] = yOut;
          positions[bBase + 2] = pz;

          const uTex = (v + 1) * 0.5;
          const vTex = u;
          uvs[idxTop * 2] = uTex;
          uvs[idxTop * 2 + 1] = vTex;
          uvs[idxBot * 2] = uTex;
          uvs[idxBot * 2 + 1] = vTex;
        }
      }

      for (let iu = 0; iu < nRad; iu++) {
        for (let iv = 0; iv < nAng; iv++) {
          const a = iu * stride + iv;
          const b = a + 1;
          const c = (iu + 1) * stride + iv;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);

          const ba = layerVerts + a;
          const bb = layerVerts + b;
          const bc = layerVerts + c;
          const bd = layerVerts + d;
          indices.push(ba, bb, bc, bb, bd, bc);
        }
      }

      // 앞쪽 스캘럽 테두리(u = 1) 및 경첩(u = 0) 닫기
      for (let iv = 0; iv < nAng; iv++) {
        const ft0 = nRad * stride + iv;
        const ft1 = ft0 + 1;
        const fb0 = layerVerts + ft0;
        const fb1 = layerVerts + ft1;
        indices.push(ft0, fb0, ft1, ft1, fb0, fb1);

        const ht0 = iv;
        const ht1 = iv + 1;
        const hb0 = layerVerts + ht0;
        const hb1 = layerVerts + ht1;
        indices.push(ht0, ht1, hb0, ht1, hb1, hb0);
      }

      // 좌우 옆면 닫기
      for (let iu = 0; iu < nRad; iu++) {
        const lt0 = iu * stride;
        const lt1 = (iu + 1) * stride;
        const lb0 = layerVerts + lt0;
        const lb1 = layerVerts + lt1;
        indices.push(lt0, lt1, lb0, lt1, lb1, lb0);

        const rt0 = iu * stride + nAng;
        const rt1 = (iu + 1) * stride + nAng;
        const rb0 = layerVerts + rt0;
        const rb1 = layerVerts + rt1;
        indices.push(rt0, rb0, rt1, rt1, rb0, rb1);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const lowerClamMesh = new THREE.Mesh(buildTrueScallopValveGeo(false), clamShellMat);
    lowerClamMesh.position.set(0, 0.155, -0.40);
    lowerClamMesh.scale.setScalar(1.22);
    lowerClamMesh.castShadow = true;
    lowerClamMesh.receiveShadow = true;
    cradleRoot.add(lowerClamMesh);

    const eggCushionMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef9c3,
      emissiveIntensity: 0.12,
      roughness: 0.34,
      metalness: 0.02
    });
    const eggCushion = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), eggCushionMat);
    eggCushion.scale.set(1.18, 0.20, 1.10);
    eggCushion.position.set(0, 0.15, 0.04);
    eggCushion.receiveShadow = true;
    cradleRoot.add(eggCushion);

    // 3) [조개 뒤쪽·양옆 바깥 모래 바닥 파스텔 산호 5송이 & 진주알 5개]
    const gardenGroup = new THREE.Group();
    cradleRoot.add(gardenGroup);

    const scrollCoralSpecs = [
      { x: -0.74, z: -0.22, col: 0xf472b6, rotY: 0.45, scale: 0.95 },
      { x: 0.0, z: -0.78, col: 0xc084fc, rotY: 0.15, scale: 1.02 },
      { x: 0.74, z: -0.22, col: 0xfb7185, rotY: -0.55, scale: 0.95 }
    ];
    const scrollDiscGeo = new THREE.TorusGeometry(0.052, 0.016, 8, 18, Math.PI * 1.42);
    const scrollInnerGeo = new THREE.TorusGeometry(0.030, 0.012, 8, 14, Math.PI * 1.5);
    scrollCoralSpecs.forEach((sc) => {
      const sMat = new THREE.MeshStandardMaterial({
        color: sc.col,
        emissive: sc.col,
        emissiveIntensity: 0.14,
        roughness: 0.42
      });
      const sg = new THREE.Group();
      sg.position.set(sc.x, 0.06, sc.z);
      sg.rotation.y = sc.rotY;
      sg.scale.setScalar(sc.scale);
      for (let p = 0; p < 3; p++) {
        const fold = new THREE.Mesh(scrollDiscGeo, sMat);
        fold.rotation.set(-0.35 + p * 0.22, p * 0.95, 0.15 * (p % 2 ? 1 : -1));
        fold.position.set((p - 1) * 0.016, 0.025 + p * 0.014, 0);
        sg.add(fold);
      }
      const centerCurl = new THREE.Mesh(scrollInnerGeo, sMat);
      centerCurl.rotation.set(-0.5, 0.4, 0);
      centerCurl.position.set(0, 0.05, 0.008);
      sg.add(centerCurl);
      gardenGroup.add(sg);
    });

    const bubbleCoralSpecs = [
      { x: -0.56, z: -0.56, col: 0x2dd4bf, scale: 0.92 },
      { x: 0.56, z: -0.56, col: 0xfbcfe8, scale: 0.92 }
    ];
    const bubbleOffsets = [
      { dx: 0.0, dy: 0.042, dz: 0.0, r: 0.042 },
      { dx: -0.036, dy: 0.026, dz: 0.022, r: 0.034 },
      { dx: 0.038, dy: 0.024, dz: 0.018, r: 0.032 },
      { dx: -0.020, dy: 0.028, dz: -0.034, r: 0.036 },
      { dx: 0.028, dy: 0.032, dz: -0.026, r: 0.030 },
      { dx: 0.004, dy: 0.018, dz: 0.042, r: 0.026 }
    ];
    bubbleCoralSpecs.forEach((bc) => {
      const bMat = new THREE.MeshStandardMaterial({
        color: bc.col,
        emissive: bc.col,
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.06
      });
      const bg = new THREE.Group();
      bg.position.set(bc.x, 0.06, bc.z);
      bg.scale.setScalar(bc.scale);
      bubbleOffsets.forEach((bo) => {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(bo.r, 10, 8), bMat);
        orb.position.set(bo.dx, bo.dy, bo.dz);
        bg.add(orb);
      });
      gardenGroup.add(bg);
    });

    const floorPearlGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const floorPearlSpots = [
      { x: -0.78, z: 0.06, s: 1.0 },
      { x: -0.66, z: -0.42, s: 0.92 },
      { x: -0.32, z: -0.72, s: 0.95 },
      { x: 0.32, z: -0.72, s: 0.95 },
      { x: 0.78, z: 0.06, s: 1.0 }
    ];
    floorPearlSpots.forEach((fp) => {
      const pMesh = new THREE.Mesh(floorPearlGeo, pedestalPearlMat);
      pMesh.position.set(fp.x, 0.06, fp.z);
      pMesh.scale.setScalar(fp.s);
      gardenGroup.add(pMesh);
    });

    // 상단 일체형 가리비 뚜껑 (약 48도 자연스럽게 반쯤 열린 각도)
    const upperLidPivot = new THREE.Group();
    upperLidPivot.position.set(0, 0.16, -0.38);
    upperLidPivot.rotation.x = -0.84;
    const upperClamLid = new THREE.Mesh(buildTrueScallopValveGeo(true), clamShellMat);
    upperClamLid.scale.setScalar(1.18);
    upperClamLid.castShadow = true;
    upperClamLid.receiveShadow = true;
    upperLidPivot.add(upperClamLid);
    cradleRoot.add(upperLidPivot);

    // 둥지 주변에 피어오르는 은은한 물방울·생명 빛방울 파티클 (10개)
    const cradleBubbleNodes = [];
    const cradleBubbleMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.68
    });
    for (let i = 0; i < 10; i++) {
      const bAng = (i / 10) * Math.PI * 2;
      const bRad = 0.54 + (i % 3) * 0.14;
      const bMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.024 + (i % 3) * 0.010, 8, 8),
        cradleBubbleMat
      );
      bMesh.position.set(Math.cos(bAng) * bRad, 0.24 + (i % 4) * 0.16, Math.sin(bAng) * bRad);
      cradleRoot.add(bMesh);
      cradleBubbleNodes.push({
        mesh: bMesh,
        ang: bAng,
        radius: bRad,
        phase: i * 0.65,
        speed: 0.45 + (i % 3) * 0.15
      });
    }

    // 4) 진짜 달걀·물방울 곡선 지오메트리 조각 + 불투명 고채도 딥 오션 보석 알(Egg)
    const buildTrueEggGeo = (rad, wSeg = 36, hSeg = 28) => {
      const geo = new THREE.SphereGeometry(rad, wSeg, hSeg);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const yn = vy / Math.max(0.0001, rad); // -1 ~ +1
        // 아래쪽은 도톰(1.05배)하고 위쪽은 우아하게 좁아지는(0.76배) 진짜 알 비율
        const taper = yn >= 0
          ? (1.0 - 0.24 * Math.pow(yn, 1.35))
          : (1.0 + 0.05 * Math.sin(Math.abs(yn) * Math.PI * 0.65));
        const ny = yn >= 0 ? (vy * 1.26) : (vy * 1.08);
        pos.setXYZ(i, vx * 0.92 * taper, ny, vz * 0.92 * taper);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };

    const eggGroup = new THREE.Group();
    eggGroup.position.set(0, 0.34, 0.05);
    cradleRoot.add(eggGroup);

    // 내부 흰 코어 & 바깥 반투명 막은 파스텔·뿌연 느낌 제거를 위해 비표시(참조 호환성만 유지)
    const eggCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: false,
      opacity: 1.0,
      visible: false
    });
    const eggCoreGeo = buildTrueEggGeo(0.21, 16, 12);
    const eggCoreMesh = new THREE.Mesh(eggCoreGeo, eggCoreMat);
    eggCoreMesh.visible = false;
    eggGroup.add(eggCoreMesh);

    // 불투명(Opaque) 부드러운 파스텔 마카롱·도자기 질감 알 본체
    const eggMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.10,
      roughness: 0.28,
      metalness: 0.03,
      transparent: false,
      opacity: 1.0,
      map: this._getCustomEggTexture('shark')
    });
    const eggGeo = buildTrueEggGeo(0.38, 36, 28);
    const eggMesh = new THREE.Mesh(eggGeo, eggMat);
    eggMesh.castShadow = true;
    eggMesh.receiveShadow = true;
    eggGroup.add(eggMesh);

    const eggOuterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.03,
      transparent: false,
      opacity: 1.0,
      visible: false
    });
    const eggOuterGeo = buildTrueEggGeo(0.405, 16, 12);
    const eggOuterShell = new THREE.Mesh(eggOuterGeo, eggOuterMat);
    eggOuterShell.visible = false;
    eggGroup.add(eggOuterShell);

    // 둥지 위 수평 파문 링 비표시 (참조 호환성만 유지)
    const eggRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      visible: false,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const eggRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.43, 36), eggRingMat);
    eggRing.rotation.x = -Math.PI * 0.5;
    eggRing.rotation.z = 0;
    eggRing.position.set(0, -0.14, 0);
    eggRing.visible = false;
    eggGroup.add(eggRing);

    const eggRing2Mat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0,
      visible: false,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const eggRing2 = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.51, 36), eggRing2Mat);
    eggRing2.rotation.x = -Math.PI * 0.5;
    eggRing2.rotation.z = 0;
    eggRing2.position.set(0, -0.14, 0);
    eggRing2.visible = false;
    eggGroup.add(eggRing2);

    // 큼직한 노란 마름모 스파클 제거 (호환성 프로퍼티 유지)
    const eggSparkleNodes = [];
    const eggSparkleMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.0,
      visible: false
    });

    // 요람 중앙 3D 어종 라이브 프리뷰 홀더 (새 알 선택 시 요람 한가운데에서 3D 아기 물고기만 단독으로 유영)
    const previewFishHolder = new THREE.Group();
    previewFishHolder.position.set(0, 0.72, 0.06);
    previewFishHolder.visible = false;
    cradleRoot.add(previewFishHolder);

    // 클릭 판정용 투명 구체
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 0.48;
    hitMesh.userData = { isSanctuaryClamCradle: true };
    cradleRoot.add(hitMesh);

    this.sanctuaryClamCradle = {
      root: cradleRoot,
      x: cradleX,
      y: cradleY,
      z: cradleZ,
      halo: cradleHalo,
      haloMat,
      upperLidPivot,
      cradleBubbleNodes,
      eggBaseScale: 0.82,
      eggGroup,
      eggCoreMesh,
      eggCoreMat,
      eggMesh,
      eggMat,
      eggOuterShell,
      eggOuterMat,
      eggRing,
      eggRingMat,
      eggRing2,
      eggRing2Mat,
      eggSparkleNodes,
      eggSparkleMat,
      previewFishHolder,
      previewFishMesh: null,
      previewMesh: null,
      previewSpeciesKey: '',
      hitMesh,
      wobbleTimer: 0,
      hasActiveEgg: false,
      eggSpecies: 'shark'
    };

    // 2. 바닷속 '반짝이 먹이(빛방울)' 스폰 포인트 7곳 중 동시에 최대 3개까지만 활성화 (r = 12.6m ~ 20.2m 수중 구간)
    this.sanctuaryFoodOrbs = [];
    this.sanctuaryFoodOrbGroup = new THREE.Group();
    sanctRealm.add(this.sanctuaryFoodOrbGroup);

    const orbCoreGeo = new THREE.SphereGeometry(0.22, 16, 14);
    const orbAuraGeo = new THREE.SphereGeometry(0.40, 16, 14);
    const orbRingGeo = new THREE.RingGeometry(0.32, 0.44, 20);
    orbRingGeo.rotateX(-Math.PI / 2);
    const orbHitGeo = new THREE.SphereGeometry(0.95, 8, 8);
    const orbHitMat = new THREE.MeshBasicMaterial({ visible: false });

    const orbSpots = [
      { r: 13.2, ang: 0.25, hOff: 1.05, color: 0xfef08a, aura: 0x5eead4 },
      { r: 16.5, ang: 2.08, hOff: 1.45, color: 0xfde68a, aura: 0xf472b6 },
      { r: 15.6, ang: 4.02, hOff: 1.25, color: 0xfef08a, aura: 0x34d399 },
      { r: 14.8, ang: 1.15, hOff: 1.35, color: 0xa7f3d0, aura: 0x38bdf8 },
      { r: 18.2, ang: 3.05, hOff: 1.60, color: 0x99f6e4, aura: 0x818cf8 },
      { r: 19.4, ang: 4.95, hOff: 1.75, color: 0xbae6fd, aura: 0xfbbf24 },
      { r: 13.8, ang: 5.68, hOff: 1.15, color: 0xfbcfe8, aura: 0x2dd4bf }
    ];

    orbSpots.forEach((sp, idx) => {
      const ox = Math.cos(sp.ang) * sp.r;
      const oz = Math.sin(sp.ang) * sp.r;
      const floorY = this._getRealmGroundHeight('my_sanctuary', ox, oz);
      const baseY = Math.min(-1.05, Math.max(floorY + 0.72, floorY + sp.hOff));

      const isInitiallyActive = idx < 3;
      const orbRoot = new THREE.Group();
      orbRoot.position.set(ox, baseY, oz);
      orbRoot.visible = isInitiallyActive;
      this.sanctuaryFoodOrbGroup.add(orbRoot);

      const coreMat = new THREE.MeshBasicMaterial({ color: sp.color });
      const coreMesh = new THREE.Mesh(orbCoreGeo, coreMat);
      orbRoot.add(coreMesh);

      const auraMat = new THREE.MeshBasicMaterial({
        color: sp.aura,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      const auraMesh = new THREE.Mesh(orbAuraGeo, auraMat);
      orbRoot.add(auraMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(orbRingGeo, ringMat);
      orbRoot.add(ringMesh);

      const orbHit = new THREE.Mesh(orbHitGeo, orbHitMat);
      orbHit.userData = { isSanctuaryFoodOrb: true, orbIndex: idx };
      orbRoot.add(orbHit);

      this.sanctuaryFoodOrbs.push({
        index: idx,
        root: orbRoot,
        coreMesh,
        auraMesh,
        ringMesh,
        hitMesh: orbHit,
        x: ox,
        baseY,
        z: oz,
        phase: idx * 1.17,
        respawnTimer: isInitiallyActive ? 0 : (8.0 + idx * 2.5),
        active: isInitiallyActive
      });
    });

    // 2-B. 메인 해변(public) 앞바다 수중 '반짝이 먹이(빛방울)' 스폰 포인트 10곳 중 동시 최대 5개 활성화 (r = 27.2m ~ 36.5m)
    this.publicFoodOrbs = [];
    this.publicFoodOrbGroup = new THREE.Group();
    if (this.realmGroups && this.realmGroups.public) {
      this.realmGroups.public.add(this.publicFoodOrbGroup);
    } else {
      this.scene.add(this.publicFoodOrbGroup);
    }
    this.publicFoodOrbGroup.visible = (this.activeSpace === 'public');

    const publicOrbSpots = [
      { r: 27.5, ang: 1.57, hOff: 1.15, color: 0xfef08a, aura: 0x5eead4 },
      { r: 28.4, ang: 1.18, hOff: 1.15, color: 0xfde68a, aura: 0xf472b6 },
      { r: 28.6, ang: 1.96, hOff: 1.20, color: 0xa7f3d0, aura: 0x38bdf8 },
      { r: 30.8, ang: 0.85, hOff: 1.30, color: 0xfef08a, aura: 0x34d399 },
      { r: 31.2, ang: 2.28, hOff: 1.35, color: 0x99f6e4, aura: 0x818cf8 },
      { r: 33.0, ang: 0.55, hOff: 1.40, color: 0xfbcfe8, aura: 0x2dd4bf },
      { r: 33.6, ang: 2.55, hOff: 1.45, color: 0xfef08a, aura: 0x38bdf8 },
      { r: 34.4, ang: 1.42, hOff: 1.50, color: 0xa7f3d0, aura: 0xf472b6 },
      { r: 35.8, ang: 1.76, hOff: 1.55, color: 0xfde68a, aura: 0x5eead4 },
      { r: 36.5, ang: 1.02, hOff: 1.55, color: 0xfbcfe8, aura: 0x818cf8 }
    ];

    publicOrbSpots.forEach((sp, idx) => {
      const ox = Math.cos(sp.ang) * sp.r;
      const oz = Math.sin(sp.ang) * sp.r;
      const floorY = this._getRealmGroundHeight('public', ox, oz);
      const baseY = Math.min(-1.05, Math.max(floorY + 0.75, floorY + sp.hOff));

      const isInitiallyActive = idx < 5;
      const orbRoot = new THREE.Group();
      orbRoot.position.set(ox, baseY, oz);
      orbRoot.visible = isInitiallyActive;
      this.publicFoodOrbGroup.add(orbRoot);

      const coreMat = new THREE.MeshBasicMaterial({ color: sp.color });
      const coreMesh = new THREE.Mesh(orbCoreGeo, coreMat);
      orbRoot.add(coreMesh);

      const auraMat = new THREE.MeshBasicMaterial({
        color: sp.aura,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      const auraMesh = new THREE.Mesh(orbAuraGeo, auraMat);
      orbRoot.add(auraMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(orbRingGeo, ringMat);
      orbRoot.add(ringMesh);

      const orbHit = new THREE.Mesh(orbHitGeo, orbHitMat);
      orbHit.userData = { isPublicFoodOrb: true, isSanctuaryFoodOrb: true, orbIndex: idx, space: 'public' };
      orbRoot.add(orbHit);

      this.publicFoodOrbs.push({
        index: idx,
        space: 'public',
        root: orbRoot,
        coreMesh,
        auraMesh,
        ringMesh,
        hitMesh: orbHit,
        x: ox,
        baseY,
        z: oz,
        phase: idx * 1.17,
        respawnTimer: isInitiallyActive ? 0 : (8.0 + idx * 2.5),
        active: isInitiallyActive
      });
    });

    // 3. 내 해변 아지트 물고기 3D 그룹 & 메인 해변 외출 물고기 3D 그룹
    this.sanctuaryCustomFishGroup = new THREE.Group();
    sanctRealm.add(this.sanctuaryCustomFishGroup);

    this.publicOutingFishGroup = new THREE.Group();
    if (this.realmGroups && this.realmGroups.public) {
      this.realmGroups.public.add(this.publicOutingFishGroup);
    } else {
      this.scene.add(this.publicOutingFishGroup);
    }
  }

  _getClamCradleShellTexture() {
    if (this._clamCradleShellTexIvoryV2) return this._clamCradleShellTexIvoryV2;
    this._clamCradleShellTexIvoryV2 = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.00, '#fffdf9');
      grad.addColorStop(0.35, '#fdf8ee');
      grad.addColorStop(0.72, '#f5e6cc');
      grad.addColorStop(1.00, '#e8d0ad');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 9줄 방사형 부채살 음영 (진주빛 산 하이라이트 & 은은한 웜 베이지 골 음영)
      ctx.save();
      for (let x = 0; x < w; x += 2) {
        const wave = Math.cos((x / w) * Math.PI * 18);
        ctx.globalAlpha = Math.abs(wave);
        ctx.fillStyle = wave >= 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(196, 164, 124, 0.16)';
        ctx.fillRect(x, 0, 2, h);
      }
      ctx.restore();

      // 조개 동심원 나이테 곡선
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 2.2;
      for (let ring = 1; ring <= 7; ring++) {
        const ry = (ring / 8) * h;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const waveY = ry + Math.cos((x / w) * Math.PI * 18) * (2.5 + ring * 0.45);
          if (x === 0) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
      }
    });
    this._clamCradleShellTex = this._clamCradleShellTexIvoryV2;
    return this._clamCradleShellTexIvoryV2;
  }

  _getCustomEggTexture(species = 'shark') {
    if (!this._customEggTexCache) this._customEggTexCache = new Map();
    const key = `${species}|egg_v6_pastel`;
    if (this._customEggTexCache.has(key)) {
      return this._customEggTexCache.get(key);
    }
    const tex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      const drawStarPoint = (cx, cy, outerR, innerR, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 - Math.PI * 0.5;
          const r = k % 2 === 0 ? outerR : innerR;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };
      const drawDiamondDot = (cx, cy, r, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.72, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.72, cy);
        ctx.closePath();
        ctx.fill();
      };

      if (species === 'shark') {
        // 푸른 물결의 알: 소프트 파스텔 스카이·소다 블루 + 크림 화이트 & 파스텔 레몬크림 이중 물결 & 별사탕 점묘
        grad.addColorStop(0.0, '#dff2fe');
        grad.addColorStop(0.50, '#93d5fd');
        grad.addColorStop(1.0, '#60a5fa');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const midBand = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, w * 0.48);
        midBand.addColorStop(0.0, 'rgba(255, 255, 255, 0.28)');
        midBand.addColorStop(1.0, 'rgba(147, 213, 253, 0.0)');
        ctx.fillStyle = midBand;
        ctx.fillRect(0, 0, w, h);

        ctx.lineCap = 'round';
        for (let r = 0; r < 6; r++) {
          const y0 = 72 + r * 70;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
          ctx.lineWidth = 4.2 - (r % 2) * 1.2;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const wy = y0 + Math.sin((x / w) * Math.PI * 4 + r * 0.9) * 18;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();

          ctx.strokeStyle = 'rgba(254, 249, 195, 0.85)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const wy = y0 - 11 + Math.cos((x / w) * Math.PI * 6 + r * 1.25) * 13;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }
        for (let i = 0; i < 42; i++) {
          const sx = (i * 97 + 23) % w;
          const sy = 44 + ((i * 131 + 19) % (h - 88));
          const sr = 1.6 + (i % 3) * 1.1;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.90)' : 'rgba(254, 249, 195, 0.88)';
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (species === 'manta') {
        // 보라 별빛의 알: 소프트 파스텔 라일락·라벤더 + 파스텔 핑크·하늘 성운 & 크림 옐로우·화이트 별자리
        grad.addColorStop(0.0, '#f3e8ff');
        grad.addColorStop(0.50, '#d8b4fe');
        grad.addColorStop(1.0, '#a78bfa');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate(-0.42);
        const neb = ctx.createLinearGradient(0, -110, 0, 110);
        neb.addColorStop(0.0, 'rgba(251, 207, 232, 0.0)');
        neb.addColorStop(0.5, 'rgba(251, 207, 232, 0.35)');
        neb.addColorStop(1.0, 'rgba(186, 230, 253, 0.35)');
        ctx.fillStyle = neb;
        ctx.fillRect(-w, -115, w * 2, 230);
        ctx.restore();

        const constellations = [
          [[36, 148], [92, 116], [148, 152], [116, 214], [52, 210]],
          [[204, 182], [258, 136], [312, 168], [286, 238], [228, 256]],
          [[368, 144], [426, 118], [476, 162], [442, 224], [386, 206]],
          [[76, 326], [138, 296], [192, 342], [146, 392]],
          [[284, 324], [346, 288], [412, 336], [362, 398], [302, 378]]
        ];
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.lineWidth = 1.8;
        constellations.forEach((pts) => {
          ctx.beginPath();
          pts.forEach(([px, py], idx) => {
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.stroke();

          pts.forEach(([px, py], idx) => {
            drawStarPoint(px, py, idx % 2 === 0 ? 9.5 : 6.5, 2.4, idx % 2 === 0 ? '#fef3c7' : '#ffffff');
          });
        });
        for (let i = 0; i < 36; i++) {
          const sx = (i * 89 + 17) % w;
          const sy = 36 + ((i * 149 + 29) % (h - 72));
          ctx.fillStyle = i % 2 === 0 ? '#fef3c7' : '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5 + (i % 2) * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (species === 'seal' || species === 'sunfish') {
        // 하얀 눈꽃의 알: 밀크화이트 바탕 + 부드러운 파스텔 스카이블루(#60a5fa)·소프트 페리윙클(#7dd3fc) 눈꽃 패턴
        grad.addColorStop(0.0, '#ffffff');
        grad.addColorStop(0.55, '#f8fafc');
        grad.addColorStop(1.0, '#e0f2fe');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
        ctx.lineWidth = 2.0;
        for (let d = -w; d < w * 2; d += 64) {
          ctx.beginPath();
          ctx.moveTo(d, 0);
          ctx.lineTo(d + h * 0.5, h);
          ctx.moveTo(d + h * 0.5, 0);
          ctx.lineTo(d, h);
          ctx.stroke();
        }

        ctx.lineCap = 'round';
        const snowCenters = [
          [w * 0.16, h * 0.24, 36, true],
          [w * 0.50, h * 0.20, 42, true],
          [w * 0.84, h * 0.24, 36, true],
          [w * 0.33, h * 0.48, 40, true],
          [w * 0.67, h * 0.48, 40, true],
          [w * 0.16, h * 0.72, 34, true],
          [w * 0.50, h * 0.76, 38, true],
          [w * 0.84, h * 0.72, 34, true],
          [w * 0.33, h * 0.32, 19, false],
          [w * 0.67, h * 0.32, 19, false],
          [w * 0.33, h * 0.64, 18, false],
          [w * 0.67, h * 0.64, 18, false]
        ];
        snowCenters.forEach(([cx, cy, r, isLarge]) => {
          ctx.strokeStyle = '#60a5fa';
          ctx.lineWidth = isLarge ? 3.4 : 2.3;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            const ex = cx + Math.cos(a) * r;
            const ey = cy + Math.sin(a) * r;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(ex, ey);
            ctx.stroke();

            for (const frac of [0.44, 0.72]) {
              const bx = cx + Math.cos(a) * (r * frac);
              const by = cy + Math.sin(a) * (r * frac);
              const armLen = r * (frac === 0.44 ? 0.30 : 0.22);
              for (const s of [-1, 1]) {
                const ba = a + s * 0.58;
                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(bx + Math.cos(ba) * armLen, by + Math.sin(ba) * armLen);
                ctx.stroke();
              }
            }
          }

          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = isLarge ? 2.0 : 1.4;
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(a) * (r * 0.66), cy + Math.sin(a) * (r * 0.66));
            ctx.stroke();

            drawDiamondDot(
              cx + Math.cos(a) * (r + (isLarge ? 5.5 : 3.5)),
              cy + Math.sin(a) * (r + (isLarge ? 5.5 : 3.5)),
              isLarge ? 4.4 : 2.8,
              k % 2 === 0 ? '#60a5fa' : '#7dd3fc'
            );
          }

          ctx.strokeStyle = '#60a5fa';
          ctx.lineWidth = isLarge ? 2.1 : 1.4;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
            const px = cx + Math.cos(a) * (r * 0.28);
            const py = cy + Math.sin(a) * (r * 0.28);
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          drawStarPoint(cx, cy, isLarge ? 7.2 : 4.5, isLarge ? 3.0 : 1.8, '#7dd3fc');
        });
        for (let i = 0; i < 28; i++) {
          const sx = (i * 97 + 19) % w;
          const sy = 36 + ((i * 139 + 29) % (h - 72));
          drawDiamondDot(sx, sy, 2.2 + (i % 3) * 0.8, i % 2 === 0 ? '#7dd3fc' : '#60a5fa');
        }
      } else if (species === 'puffer') {
        // 분홍 산호의 알: 소프트 파스텔 피치·벚꽃 핑크 + 크림 화이트·바닐라 버터 산호초 곡선 & 진주 도트 가랜드
        grad.addColorStop(0.0, '#ffe4ec');
        grad.addColorStop(0.50, '#fda4ba');
        grad.addColorStop(1.0, '#fb7185');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.lineCap = 'round';
        const coralRoots = [64, 192, 320, 448];
        coralRoots.forEach((rx, idx) => {
          const colMain = idx % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(254, 243, 199, 0.85)';
          ctx.strokeStyle = colMain;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(rx, h * 0.82);
          ctx.bezierCurveTo(rx - 22, h * 0.64, rx + 26, h * 0.50, rx - 8, h * 0.30);
          ctx.stroke();

          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(rx + 2, h * 0.58);
          ctx.quadraticCurveTo(rx + 36, h * 0.46, rx + 30, h * 0.32);
          ctx.moveTo(rx - 6, h * 0.46);
          ctx.quadraticCurveTo(rx - 36, h * 0.38, rx - 30, h * 0.25);
          ctx.stroke();
        });

        for (let row = 0; row < 2; row++) {
          const baseY = row === 0 ? h * 0.22 : h * 0.68;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const gy = baseY + Math.sin((x / w) * Math.PI * 8 + row) * 16;
            if (x === 0) ctx.moveTo(x, gy);
            else ctx.lineTo(x, gy);
          }
          ctx.stroke();

          for (let d = 0; d < 24; d++) {
            const dx = (d / 24) * w + 10;
            const dy = baseY + Math.sin((dx / w) * Math.PI * 8 + row) * 16;
            ctx.fillStyle = d % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(254, 243, 199, 0.85)';
            ctx.beginPath();
            ctx.arc(dx, dy, d % 2 === 0 ? 4.2 : 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // 초록 윤슬의 알 (거북/해룡): 소프트 파스텔 애플민트·윤슬 그린 + 크림 화이트 & 파스텔 레몬크림 이중 육각 세공
        grad.addColorStop(0.0, '#d1fae5');
        grad.addColorStop(0.50, '#86efac');
        grad.addColorStop(1.0, '#4ade80');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const step = 64;
        const hexH = step * 0.86;
        for (let row = 0; row <= 9; row++) {
          for (let col = 0; col <= 9; col++) {
            const cx = col * step + (row % 2) * (step * 0.5);
            const cy = row * hexH;

            const facetGrad = ctx.createRadialGradient(cx, cy - 6, 3, cx, cy, 32);
            facetGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.30)');
            facetGrad.addColorStop(0.65, 'rgba(134, 239, 172, 0.16)');
            facetGrad.addColorStop(1.0, '#34d399');
            ctx.fillStyle = facetGrad;
            ctx.beginPath();
            for (let s = 0; s < 6; s++) {
              const ang = (s / 6) * Math.PI * 2 + Math.PI / 6;
              const hx = cx + Math.cos(ang) * 33;
              const hy = cy + Math.sin(ang) * 33;
              if (s === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
            ctx.lineWidth = 3.8;
            ctx.stroke();

            ctx.strokeStyle = 'rgba(254, 249, 195, 0.88)';
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            for (let s = 0; s < 6; s++) {
              const ang = (s / 6) * Math.PI * 2 + Math.PI / 6;
              const hx = cx + Math.cos(ang) * 26;
              const hy = cy + Math.sin(ang) * 26;
              if (s === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.stroke();

            drawStarPoint(cx, cy, 4.0, 1.5, 'rgba(254, 249, 195, 0.88)');
          }
        }
      }
    });
    this._customEggTexCache.set(key, tex);
    return tex;
  }

  syncSanctuaryClamCradle(eggFishData = null, triggerWobble = false) {
    const cradle = this.sanctuaryClamCradle;
    if (!cradle) return;
    const speciesColors = {
      shark: { color: 0xffffff, emissive: 0x7dd3fc, outer: 0xbae6fd, ring: 0xbae6fd, ring2: 0xfef08a, core: 0xf0f9ff },
      manta: { color: 0xffffff, emissive: 0xc4b5fd, outer: 0xddd6fe, ring: 0xddd6fe, ring2: 0xfef08a, core: 0xf5f3ff },
      seal: { color: 0xffffff, emissive: 0xbae6fd, outer: 0xe0f2fe, ring: 0xbae6fd, ring2: 0x93c5fd, core: 0xffffff },
      sunfish: { color: 0xffffff, emissive: 0xbae6fd, outer: 0xe0f2fe, ring: 0xbae6fd, ring2: 0x93c5fd, core: 0xffffff },
      puffer: { color: 0xffffff, emissive: 0xfda4af, outer: 0xfecdd3, ring: 0xfecdd3, ring2: 0xfef08a, core: 0xfff1f2 },
      turtle: { color: 0xffffff, emissive: 0x6ee7b7, outer: 0xa7f3d0, ring: 0xa7f3d0, ring2: 0xfef08a, core: 0xecfdf5 },
      seadragon: { color: 0xffffff, emissive: 0x6ee7b7, outer: 0xa7f3d0, ring: 0xa7f3d0, ring2: 0xfef08a, core: 0xecfdf5 }
    };
    if (eggFishData && eggFishData.stage === 'egg') {
      this._lastActiveEggData = eggFishData;
      cradle.hasActiveEgg = true;
      const rawEggSp = eggFishData.species || 'shark';
      cradle.eggSpecies = rawEggSp === 'seadragon' ? 'turtle' : (rawEggSp === 'sunfish' ? 'seal' : rawEggSp);
      cradle.eggBaseScale = 0.82;
      const pal = speciesColors[cradle.eggSpecies] || speciesColors.shark;
      cradle.eggMat.map = this._getCustomEggTexture(cradle.eggSpecies);
      cradle.eggMat.color.setHex(pal.color);
      cradle.eggMat.emissive.setHex(pal.emissive);
      cradle.eggMat.roughness = 0.28;
      cradle.eggMat.metalness = 0.03;
      cradle.eggMat.emissiveIntensity = 0.10;
      cradle.eggMat.transparent = false;
      cradle.eggMat.opacity = 1.0;
      cradle.eggMat.needsUpdate = true;
      if (cradle.eggCoreMesh) cradle.eggCoreMesh.visible = false;
      if (cradle.eggOuterShell) cradle.eggOuterShell.visible = false;
      cradle.eggRingMat.color.setHex(pal.ring);
      if (cradle.eggRing2Mat) cradle.eggRing2Mat.color.setHex(pal.ring2);
      cradle.eggGroup.scale.setScalar(0.82);
      cradle.eggGroup.visible = true;
      cradle.eggMesh.visible = true;
      cradle.eggRing.visible = false;
      if (cradle.eggRing2) cradle.eggRing2.visible = false;
      const warmScale = 1.0 + (Number(eggFishData.eggWarmCount) || 0) * 0.05;
      cradle.eggMesh.scale.setScalar(warmScale);
      if (cradle.previewFishHolder) {
        cradle.previewFishHolder.visible = false;
      }
    } else {
      this._lastActiveEggData = null;
      cradle.hasActiveEgg = false;
      cradle.eggBaseScale = 0.82;
      if (!cradle.previewActive) {
        cradle.eggGroup.visible = false;
        cradle.eggMesh.visible = false;
        if (cradle.eggCoreMesh) cradle.eggCoreMesh.visible = false;
        if (cradle.eggOuterShell) cradle.eggOuterShell.visible = false;
        cradle.eggRing.visible = false;
        if (cradle.eggRing2) cradle.eggRing2.visible = false;
      }
      if (cradle.previewFishHolder) {
        cradle.previewFishHolder.visible = false;
      }
    }
    if (triggerWobble && cradle.hasActiveEgg) {
      cradle.wobbleTimer = 1.15;
    }
  }

  setClamCradleSpeciesPreview(speciesId = null, fishMeta = null) {
    const cradle = this.sanctuaryClamCradle;
    if (!cradle) return;
    if (cradle.previewFishHolder) {
      cradle.previewFishHolder.visible = false;
    }
    const speciesColors = {
      shark: { color: 0xffffff, emissive: 0x7dd3fc, outer: 0xbae6fd, ring: 0xbae6fd, ring2: 0xfef08a, core: 0xf0f9ff },
      manta: { color: 0xffffff, emissive: 0xc4b5fd, outer: 0xddd6fe, ring: 0xddd6fe, ring2: 0xfef08a, core: 0xf5f3ff },
      seal: { color: 0xffffff, emissive: 0xbae6fd, outer: 0xe0f2fe, ring: 0xbae6fd, ring2: 0x93c5fd, core: 0xffffff },
      sunfish: { color: 0xffffff, emissive: 0xbae6fd, outer: 0xe0f2fe, ring: 0xbae6fd, ring2: 0x93c5fd, core: 0xffffff },
      puffer: { color: 0xffffff, emissive: 0xfda4af, outer: 0xfecdd3, ring: 0xfecdd3, ring2: 0xfef08a, core: 0xfff1f2 },
      turtle: { color: 0xffffff, emissive: 0x6ee7b7, outer: 0xa7f3d0, ring: 0xa7f3d0, ring2: 0xfef08a, core: 0xecfdf5 },
      seadragon: { color: 0xffffff, emissive: 0x6ee7b7, outer: 0xa7f3d0, ring: 0xa7f3d0, ring2: 0xfef08a, core: 0xecfdf5 }
    };

    if (!speciesId) {
      cradle.previewActive = false;
      cradle.eggBaseScale = 0.82;
      if (cradle.hasActiveEgg && this._lastActiveEggData) {
        this.syncSanctuaryClamCradle(this._lastActiveEggData, false);
      } else {
        cradle.eggGroup.visible = false;
        cradle.eggMesh.visible = false;
        if (cradle.eggCoreMesh) cradle.eggCoreMesh.visible = false;
        if (cradle.eggOuterShell) cradle.eggOuterShell.visible = false;
        cradle.eggRing.visible = false;
        if (cradle.eggRing2) cradle.eggRing2.visible = false;
      }
      return;
    }

    // 새 알 선택 중에는 3D 물고기 스포일러(previewFishHolder)를 절대 띄우지 않고,
    // 대왕 조개 요람 중앙에 안착한 부드러운 파스텔톤 알만 선명하게 노출!
    cradle.previewActive = true;
    cradle.eggBaseScale = 0.82;
    const pal = speciesColors[speciesId] || speciesColors.shark;
    cradle.eggMat.map = this._getCustomEggTexture(speciesId);
    cradle.eggMat.color.setHex(pal.color);
    cradle.eggMat.emissive.setHex(pal.emissive);
    cradle.eggMat.roughness = 0.28;
    cradle.eggMat.metalness = 0.03;
    cradle.eggMat.emissiveIntensity = 0.10;
    cradle.eggMat.transparent = false;
    cradle.eggMat.opacity = 1.0;
    cradle.eggMat.needsUpdate = true;
    if (cradle.eggCoreMesh) cradle.eggCoreMesh.visible = false;
    if (cradle.eggOuterShell) cradle.eggOuterShell.visible = false;
    cradle.eggRingMat.color.setHex(pal.ring);
    if (cradle.eggRing2Mat) cradle.eggRing2Mat.color.setHex(pal.ring2);

    cradle.eggMesh.scale.setScalar(1.0);
    cradle.eggGroup.scale.setScalar(0.82);
    cradle.eggGroup.visible = true;
    cradle.eggMesh.visible = true;
    cradle.eggRing.visible = false;
    if (cradle.eggRing2) cradle.eggRing2.visible = false;
  }

  _getCustomFinRayTexture() {
    if (this._customFinRayTex) return this._customFinRayTex;
    this._customFinRayTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, h, w * 0.85, 0);
      bg.addColorStop(0.00, '#ffffff');
      bg.addColorStop(0.54, '#f0f7fc');
      bg.addColorStop(0.86, '#dcebf7');
      bg.addColorStop(1.00, '#c8dff0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const webGlow = ctx.createRadialGradient(w * 0.18, h * 0.88, w * 0.05, w * 0.42, h * 0.52, w * 0.82);
      webGlow.addColorStop(0.00, 'rgba(255,255,255,0.45)');
      webGlow.addColorStop(0.55, 'rgba(224,242,254,0.18)');
      webGlow.addColorStop(1.00, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = webGlow;
      ctx.fillRect(0, 0, w, h);

      // 지느러미 기저부에서 끝단으로 부채꼴처럼 뻗어 나가는 28가닥 듀얼 레이어 연조(Fin Ray) 결 (creatures.js _getFinMat 동일 수식)
      ctx.lineCap = 'round';
      for (let r = 0; r < 28; r++) {
        const t = r / 27;
        const ex = w * (0.06 + t * 0.90);
        const ey = h * (0.03 + Math.pow(1 - t, 1.32) * 0.24);
        const cx = w * (0.16 + t * 0.44);
        const cy = h * 0.46;

        ctx.strokeStyle = 'rgba(51, 85, 120, 0.20)';
        ctx.lineWidth = (r <= 1) ? 3.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(w * 0.13 + 1.2, h * 0.93 + 1.0);
        ctx.quadraticCurveTo(cx + 1.2, cy + 1.0, ex + 1.0, ey + 0.8);
        ctx.stroke();

        ctx.strokeStyle = (r % 2 === 0) ? 'rgba(255, 255, 255, 0.78)' : 'rgba(240, 249, 255, 0.52)';
        ctx.lineWidth = (r <= 1) ? 2.6 : 1.35;
        ctx.beginPath();
        ctx.moveTo(w * 0.13, h * 0.93);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();
      }

      const rimGrad = ctx.createLinearGradient(0, 0, w, h * 0.35);
      rimGrad.addColorStop(0.0, 'rgba(255,255,255,0.34)');
      rimGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = rimGrad;
      ctx.fillRect(0, 0, w, h * 0.22);
    });
    return this._customFinRayTex;
  }

  _getCustomSmoothFinTexture() {
    if (this._customSmoothFinTex) return this._customSmoothFinTex;
    this._customSmoothFinTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, h, w * 0.85, 0);
      bg.addColorStop(0.00, '#ffffff');
      bg.addColorStop(0.65, '#f4f9fc');
      bg.addColorStop(1.00, '#dbeafe');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    });
    return this._customSmoothFinTex;
  }

  _getTurtleLimbTexture(bodyHex = '#10b981', finHex = '#fde047') {
    if (!this._turtleLimbTexCache) this._turtleLimbTexCache = new Map();
    const key = `${bodyHex}|${finHex}|turtle_limb_v2`;
    if (this._turtleLimbTexCache.has(key)) return this._turtleLimbTexCache.get(key);

    const tex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      // 아기 바다거북 머리·패들 지느러미발 전용 불투명 모찌 피부 텍스처:
      // 상단(v=0.5~1.0)은 부드러운 거북 피부 그라데이션, 앞전(v=0.0~0.5)은 귀여운 둥근 바다거북 앞발 비늘 패치!
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.00, bodyHex);
      bg.addColorStop(0.55, bodyHex);
      bg.addColorStop(0.82, finHex);
      bg.addColorStop(1.00, '#fff7ed');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 부드러운 하이라이트 윤기
      const glow = ctx.createRadialGradient(w * 0.45, h * 0.32, w * 0.05, w * 0.45, h * 0.32, w * 0.48);
      glow.addColorStop(0.0, 'rgba(255, 255, 255, 0.32)');
      glow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // 패들 지느러미발 앞전(Leading edge, 캔버스 하단 y=0.58h~0.92h)에 콕콕 박힌 동글동글 귀여운 아기 바다거북 비늘 무늬
      ctx.fillStyle = finHex;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 3.0;
      const scaleSpots = [
        [44, 176, 18, 12],
        [88, 172, 20, 13],
        [136, 174, 19, 12],
        [182, 178, 16, 11],
        [220, 182, 13, 9],
        [66, 204, 14, 10],
        [114, 204, 15, 10],
        [160, 206, 13, 9]
      ];
      scaleSpots.forEach(([cx, cy, rx, ry]) => {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    });
    this._turtleLimbTexCache.set(key, tex);
    return tex;
  }

  createFishBodyCanvasTexture(species = 'shark', bodyColorObj = '#38bdf8', finColorObj = '#fef08a', patternId = 'none', eyeStyle = 'sparkle', stage = 'baby') {
    const sp = (species === 'seadragon' || species === 'turtle')
      ? 'turtle'
      : ((species === 'sunfish' || species === 'seal') ? 'seal' : species);
    const bodyHex = typeof bodyColorObj === 'string'
      ? bodyColorObj
      : (bodyColorObj && typeof bodyColorObj.getStyle === 'function' ? `#${bodyColorObj.getHexString()}` : '#38bdf8');
    const finHex = typeof finColorObj === 'string'
      ? finColorObj
      : (finColorObj && typeof finColorObj.getStyle === 'function' ? `#${finColorObj.getHexString()}` : '#fef08a');
    const stageKey = (stage === 3 || stage === '3' || stage === 'adult')
      ? 'adult'
      : ((stage === 2 || stage === '2' || stage === 'youth') ? 'youth' : 'baby');

    if (!this._customFishTexCache) this._customFishTexCache = new Map();
    const key = `${sp}|${bodyHex}|${finHex}|${patternId}|${eyeStyle}|${stageKey}|sd_mochi_v11`;
    if (this._customFishTexCache.has(key)) {
      const cached = this._customFishTexCache.get(key);
      this._customFishTexCache.delete(key);
      this._customFishTexCache.set(key, cached);
      return cached;
    }

    const tex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      if (sp === 'turtle') {
        // 🐢 바다거북(turtle) 전용 등껍질 & 배딱지 텍스처:
        // 상단~중단(y=0 ~ 0.72h)은 둥근 돔 등껍질(Carapace) + 육각 갑판 문양 & 어종별 맞춤 무늬,
        // 하단(y=0.72h ~ h)은 부드러운 크림빛 배딱지(Plastron) & 아기 거북 피부 톤!
        const shellGrad = ctx.createLinearGradient(0, 0, 0, h);
        shellGrad.addColorStop(0.00, bodyHex);
        shellGrad.addColorStop(0.62, bodyHex);
        shellGrad.addColorStop(0.78, '#fff7ed');
        shellGrad.addColorStop(1.00, '#fffbeb');
        ctx.fillStyle = shellGrad;
        ctx.fillRect(0, 0, w, h);

        // 등껍질 중앙 입체 하이라이트 & 육각 거북 갑판(Scute) 베이스 결
        const domeGlow = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.04, w * 0.5, h * 0.36, w * 0.44);
        domeGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.28)');
        domeGlow.addColorStop(0.7, 'rgba(255, 255, 255, 0.08)');
        domeGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0.10)');
        ctx.fillStyle = domeGlow;
        ctx.fillRect(0, 0, w, h * 0.72);

        const drawHex = (cx, cy, rx, ry, strokeCol, lineW, fillCol = null) => {
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (s / 6) * Math.PI * 2 + Math.PI / 6;
            const hx = cx + Math.cos(a) * rx;
            const hy = cy + Math.sin(a) * ry;
            if (s === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          if (fillCol) {
            ctx.fillStyle = fillCol;
            ctx.fill();
          }
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = lineW;
          ctx.stroke();
        };

        // 기본 거북 등껍질 육각 갑판 테두리 (은은한 크림 골드 라인)
        const scuteCenters = [
          [w * 0.50, h * 0.20, 56, 44],
          [w * 0.50, h * 0.36, 62, 48],
          [w * 0.50, h * 0.52, 56, 44],
          [w * 0.27, h * 0.26, 50, 42],
          [w * 0.73, h * 0.26, 50, 42],
          [w * 0.27, h * 0.44, 50, 42],
          [w * 0.73, h * 0.44, 50, 42]
        ];
        ctx.save();
        scuteCenters.forEach(([cx, cy, rx, ry]) => {
          drawHex(cx, cy, rx, ry, 'rgba(255, 255, 255, 0.38)', 5.5, 'rgba(255, 255, 255, 0.06)');
        });

        // 2단계 청년 이상 바다거북 등껍질 맞춤 무늬 (stripes / lightning / dots / constellation / scales)
        if (patternId === 'stripes') {
          // 산호 줄무늬: 각 육각 갑판 중심에서 6방향 꼭짓점으로 햇살처럼 뻗어 나가는 방사형(Sunburst) 산호 무늬
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.90;
          scuteCenters.forEach(([cx, cy, rx, ry]) => {
            for (let s = 0; s < 6; s++) {
              const a = (s / 6) * Math.PI * 2 + Math.PI / 6;
              const midA = a + Math.PI / 6;
              ctx.strokeStyle = finHex;
              ctx.lineWidth = 7.5;
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(a) * (rx * 0.18), cy + Math.sin(a) * (ry * 0.18));
              ctx.lineTo(cx + Math.cos(a) * (rx * 0.78), cy + Math.sin(a) * (ry * 0.78));
              ctx.stroke();

              ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
              ctx.lineWidth = 4.0;
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(midA) * (rx * 0.24), cy + Math.sin(midA) * (ry * 0.24));
              ctx.lineTo(cx + Math.cos(midA) * (rx * 0.62), cy + Math.sin(midA) * (ry * 0.62));
              ctx.stroke();
            }
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(cx, cy, 5.0, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (patternId === 'lightning' || patternId === 'waves') {
          // 오로라 물결: 각 육각 갑판 테두리를 따라 물결치는 동심 오로라 물결 리본 문양
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.globalAlpha = 0.90;
          scuteCenters.forEach(([cx, cy, rx, ry]) => {
            [0.72, 0.42].forEach((scaleR, ringIdx) => {
              ctx.strokeStyle = ringIdx === 0 ? finHex : 'rgba(255, 255, 255, 0.85)';
              ctx.lineWidth = ringIdx === 0 ? 7.5 : 4.5;
              ctx.beginPath();
              const steps = 36;
              for (let i = 0; i <= steps; i++) {
                const t = (i / steps) * Math.PI * 2;
                const wave = 1.0 + 0.08 * Math.sin(t * 6);
                const wx = cx + Math.cos(t) * rx * scaleR * wave;
                const wy = cy + Math.sin(t) * ry * scaleR * wave;
                if (i === 0) ctx.moveTo(wx, wy);
                else ctx.lineTo(wx, wy);
              }
              ctx.closePath();
              ctx.stroke();
            });
          });
        } else if (patternId === 'dots') {
          // 크림 물방울: 등껍질 갑판마다 콕콕 박힌 크림 & 포인트 물방울 도트
          ctx.globalAlpha = 0.90;
          scuteCenters.forEach(([cx, cy], idx) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(cx, cy, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            for (let d = 0; d < 6; d++) {
              const da = (d / 6) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(cx + Math.cos(da) * 32, cy + Math.sin(da) * 26, 7.5, 0, Math.PI * 2);
              ctx.fill();
            }
          });
        } else if (patternId === 'constellation') {
          // 밤바다 별자리: 등껍질 위를 수놓은 황금 별자리 라인과 빛나는 별
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 4.5;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          scuteCenters.forEach(([cx, cy], idx) => {
            if (idx === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
          });
          ctx.stroke();
          scuteCenters.forEach(([cx, cy]) => {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(cx, cy, 6, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (patternId === 'scales') {
          // 황금 비늘결: 육각 갑판마다 이중 골드 테두리와 보석 비늘 문양
          scuteCenters.forEach(([cx, cy, rx, ry]) => {
            drawHex(cx, cy, rx * 0.86, ry * 0.86, finHex, 7.5, null);
            drawHex(cx, cy, rx * 0.48, ry * 0.48, '#ffffff', 4.5, finHex);
          });
        }
        ctx.restore();
        return;
      }

      // 1) 일체형 소프트 벨리 카운터셰이딩 (UV y=0 등마루 ~ y=h 아기 배):
      // 상어(shark)는 배 경계를 더욱 칼같이 또렷하고 새하얗게(카운터셰이딩) 잡아 정통 상어 입체감을 살림!
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (sp === 'shark') {
        grad.addColorStop(0.00, bodyHex);
        grad.addColorStop(0.50, bodyHex);
        grad.addColorStop(0.56, '#ffffff');
        grad.addColorStop(1.00, '#ffffff');
      } else {
        grad.addColorStop(0.00, bodyHex);
        grad.addColorStop(0.48, bodyHex);
        grad.addColorStop(0.68, '#fff7ed');
        grad.addColorStop(0.82, '#fffdf9');
        grad.addColorStop(1.00, '#ffffff');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 앞배~가슴 구간을 더욱 뽀얗고 폭신하게 감싸는 크림 벨리 라운드 패치
      const bellyGlow = ctx.createRadialGradient(w * 0.68, h * 0.88, w * 0.04, w * 0.68, h * 0.86, w * 0.42);
      bellyGlow.addColorStop(0.00, 'rgba(255, 255, 255, 0.96)');
      bellyGlow.addColorStop(0.62, 'rgba(255, 252, 245, 0.72)');
      bellyGlow.addColorStop(1.00, 'rgba(255, 252, 245, 0.0)');
      ctx.fillStyle = bellyGlow;
      ctx.fillRect(0, h * 0.42, w, h * 0.58);

      // 등마루 파스텔 모찌 윤기 & 옆구리 진주빛 윤슬(Pearl Sheen)
      const dorsalGlow = ctx.createLinearGradient(0, 0, 0, h * 0.28);
      dorsalGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.24)');
      dorsalGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = dorsalGlow;
      ctx.fillRect(0, 0, w, h * 0.28);

      const sheen = ctx.createLinearGradient(0, h * 0.28, 0, h * 0.58);
      sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.28)');
      sheen.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, h * 0.28, w, h * 0.30);

      // 2) 청년·성체 어종별 맞춤 몸통 무늬(patternId)
      const drawFourPointStar = (sx, sy2, outerR, innerR = outerR * 0.38, fillCol = '#ffffff') => {
        ctx.save();
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 - Math.PI * 0.5;
          const r = (i % 2 === 0) ? outerR : innerR;
          const px = sx + Math.cos(a) * r;
          const py = sy2 + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      ctx.save();
      if (sp === 'manta') {
        // 만타가오리(Top-Down 날개 UV): u=0.5(w*0.5)가 등 중앙 척추선, 좌(0.02)/우(0.98)가 양쪽 날개 끝, y=0~0.47h가 등판 영역!
        ctx.beginPath();
        ctx.rect(0, 0, w, h * 0.47);
        ctx.clip();
        const cx = w * 0.5;

        if (patternId === 'stripes') {
          // 실제 만타가오리 시그니처 어깨 V-쉐브론 & 양 날개 대칭 3단 스트라이프
          ctx.lineCap = 'round';
          [0, 1, 2].forEach(tier => {
            const yCenter = 42 + tier * 58;
            const spanW = 195 - tier * 26;
            const yTip = yCenter + 46 + tier * 6;
            [-1, 1].forEach(side => {
              ctx.strokeStyle = finHex;
              ctx.lineWidth = 16 - tier * 2;
              ctx.globalAlpha = 0.88;
              ctx.beginPath();
              ctx.moveTo(cx + side * 14, yCenter);
              ctx.quadraticCurveTo(cx + side * (spanW * 0.52), yCenter - 16, cx + side * spanW, yTip);
              ctx.stroke();

              ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
              ctx.lineWidth = 5.5;
              ctx.beginPath();
              ctx.moveTo(cx + side * 18, yCenter + 11);
              ctx.quadraticCurveTo(cx + side * (spanW * 0.50), yCenter - 4, cx + side * (spanW - 10), yTip + 9);
              ctx.stroke();
            });
          });
        } else if (patternId === 'lightning' || patternId === 'waves') {
          // 등 중앙에서 양 날개 끝으로 우아하게 퍼져 나가는 대칭 오로라 물결 리본
          ctx.lineCap = 'round';
          for (let row = 0; row < 3; row++) {
            const y0 = 48 + row * 56;
            const spanW = 205 - row * 22;
            [-1, 1].forEach(side => {
              ctx.strokeStyle = finHex;
              ctx.lineWidth = 14 - row * 1.5;
              ctx.globalAlpha = 0.88;
              ctx.beginPath();
              ctx.moveTo(cx, y0);
              ctx.bezierCurveTo(
                cx + side * (spanW * 0.34), y0 - 28,
                cx + side * (spanW * 0.68), y0 + 34,
                cx + side * spanW, y0 + 8
              );
              ctx.stroke();

              ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
              ctx.lineWidth = 5.0;
              ctx.beginPath();
              ctx.moveTo(cx, y0 + 10);
              ctx.bezierCurveTo(
                cx + side * (spanW * 0.34), y0 - 18,
                cx + side * (spanW * 0.68), y0 + 44,
                cx + side * (spanW - 8), y0 + 18
              );
              ctx.stroke();
            });
          }
        } else if (patternId === 'dots') {
          // 만타 양 날개와 등마루를 따라 대칭으로 수놓아진 크림 & 포인트 물방울 도트
          const centerDots = [[cx, 44, 16], [cx, 108, 19], [cx, 174, 15]];
          const wingPairs = [
            [62, 58, 18], [126, 78, 21], [188, 102, 16],
            [56, 128, 20], [118, 142, 17], [172, 156, 13],
            [52, 190, 15], [106, 198, 13]
          ];
          ctx.globalAlpha = 0.90;
          centerDots.forEach(([px, py, pr]) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, pr * 0.45, 0, Math.PI * 2);
            ctx.fill();
          });
          wingPairs.forEach(([dx, py, pr]) => {
            [-1, 1].forEach(side => {
              const px = cx + side * dx;
              ctx.fillStyle = finHex;
              ctx.beginPath();
              ctx.arc(px, py, pr, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(px - side * 3, py - 3, pr * 0.42, 0, Math.PI * 2);
              ctx.fill();
            });
          });
        } else if (patternId === 'constellation') {
          // 양 날개를 가로지르는 은하수 대칭 별자리 라인 & 반짝이는 사각별(✦)
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.92;
          const wingChain = [[0, 48], [58, 64], [122, 54], [184, 88], [136, 146], [68, 132], [0, 168]];
          [-1, 1].forEach(side => {
            ctx.beginPath();
            wingChain.forEach(([dx, py], idx) => {
              const px = cx + side * dx;
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.stroke();
            wingChain.forEach(([dx, py], idx) => {
              if (dx === 0 && side === -1) return;
              const px = cx + side * dx;
              ctx.fillStyle = finHex;
              ctx.beginPath();
              ctx.arc(px, py, 10, 0, Math.PI * 2);
              ctx.fill();
              drawFourPointStar(px, py, idx % 2 === 0 ? 13 : 9, 4.5, '#ffffff');
            });
          });
        } else if (patternId === 'scales') {
          // 천사 가오리의 날개 곡률을 따라 대칭으로 펼쳐지는 깃털 아치 비늘결
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 6.0;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.85;
          for (let row = 0; row < 4; row++) {
            const baseY = 46 + row * 44;
            const maxCol = 4 - Math.floor(row * 0.5);
            for (let col = 0; col <= maxCol; col++) {
              const dx = col * 42 + (row % 2) * 21;
              const sides = dx === 0 ? [1] : [-1, 1];
              sides.forEach(side => {
                const px = cx + side * dx;
                const py = baseY + col * 8;
                ctx.beginPath();
                ctx.arc(px, py, 24, 0.15 * Math.PI, 0.85 * Math.PI);
                ctx.stroke();
              });
            }
          }
        }
      } else if (sp === 'seal' || sp === 'sunfish') {
        // 하프물범(seal): 얼굴(x > 312)과 하얀 배(y > 0.55h)를 철저히 보호하고 등·옆구리(x = 44~304, y = 0~0.55h)에만 포유류 맞춤 무늬 배치!
        ctx.beginPath();
        ctx.rect(42, 0, 266, h * 0.55);
        ctx.clip();

        if (patternId === 'stripes') {
          // 실제 하프물범(Harp Seal)의 시그니처 등판 위시본(Wishbone) 하프 아치 밴드 + 엉덩이 미니 리본 스트라이프
          ctx.lineCap = 'round';
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 24;
          ctx.globalAlpha = 0.86;
          ctx.beginPath();
          ctx.moveTo(262, 10);
          ctx.bezierCurveTo(224, 24, 168, 96, 118, 176);
          ctx.quadraticCurveTo(96, 206, 78, 186);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 7.0;
          ctx.beginPath();
          ctx.moveTo(256, 24);
          ctx.bezierCurveTo(220, 38, 170, 106, 122, 182);
          ctx.stroke();

          // 엉덩이 쪽 귀여운 미니 서브 스트라이프 2줄
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 14;
          [86, 122].forEach((x0, idx) => {
            ctx.beginPath();
            ctx.moveTo(x0 + 18, 8);
            ctx.quadraticCurveTo(x0, 56 + idx * 14, x0 - 10, 108 + idx * 16);
            ctx.stroke();
          });
        } else if (patternId === 'lightning' || patternId === 'waves') {
          // 북극 오로라 투톤 물결 리본 (얼굴 침범 없이 등~옆구리 구간에서만 부드럽게 물결침)
          ctx.lineCap = 'round';
          for (let row = 0; row < 2; row++) {
            const y0 = 76 + row * 78;
            ctx.strokeStyle = finHex;
            ctx.lineWidth = 16;
            ctx.globalAlpha = 0.86;
            ctx.beginPath();
            ctx.moveTo(58, y0);
            ctx.bezierCurveTo(118, y0 - 34, 178, y0 + 34, 238, y0 - 12);
            ctx.quadraticCurveTo(268, y0 - 28, 290, y0 - 6);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.80)';
            ctx.lineWidth = 6.0;
            ctx.beginPath();
            ctx.moveTo(60, y0 + 11);
            ctx.bezierCurveTo(118, y0 - 23, 178, y0 + 45, 238, y0 - 1);
            ctx.quadraticCurveTo(266, y0 - 17, 288, y0 + 5);
            ctx.stroke();
          }
        } else if (patternId === 'dots') {
          // 점박이 모찌 물범(Spotted Seal) 파스텔 원형 반점 & 미니 눈송이 도트
          const sealSpots = [
            [78, 64, 18], [148, 52, 22], [220, 60, 20], [278, 72, 15],
            [108, 128, 21], [184, 122, 24], [252, 134, 18],
            [76, 192, 15], [146, 196, 18], [216, 190, 16]
          ];
          ctx.globalAlpha = 0.88;
          sealSpots.forEach(([px, py, pr], idx) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, pr * (idx % 2 === 0 ? 0.46 : 0.32), 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (patternId === 'constellation') {
          // 북극성(Polaris)과 작은곰자리 별자리 라인 (얼굴 뒤쪽 등판에 위치)
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 5.0;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.92;
          const stars = [[74, 92], [128, 64], [188, 98], [248, 68], [282, 122], [218, 172], [142, 164]];
          ctx.beginPath();
          stars.forEach(([sx, sy2], idx) => {
            if (idx === 0) ctx.moveTo(sx, sy2);
            else ctx.lineTo(sx, sy2);
          });
          ctx.lineTo(stars[2][0], stars[2][1]);
          ctx.stroke();
          stars.forEach(([sx, sy2], idx) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(sx, sy2, 10, 0, Math.PI * 2);
            ctx.fill();
            drawFourPointStar(sx, sy2, idx === 3 ? 15 : 10, 4.2, '#ffffff');
          });
        } else if (patternId === 'scales') {
          // 물범은 어류 비늘 대신 포근한 눈송이 결정(Snowflake) & 다이아몬드 아가일 니트 무늬!
          ctx.strokeStyle = finHex;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.86;
          const snowCenters = [
            [92, 68, 18], [176, 62, 20], [258, 72, 17],
            [134, 136, 20], [218, 134, 19],
            [94, 198, 16], [178, 198, 17], [254, 194, 15]
          ];
          snowCenters.forEach(([cx2, cy2, sr]) => {
            ctx.lineWidth = 4.5;
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI;
              ctx.beginPath();
              ctx.moveTo(cx2 - Math.cos(a) * sr, cy2 - Math.sin(a) * sr);
              ctx.lineTo(cx2 + Math.cos(a) * sr, cy2 + Math.sin(a) * sr);
              ctx.stroke();
            }
            drawFourPointStar(cx2, cy2, sr * 0.55, sr * 0.22, '#ffffff');
          });
        }
      } else if (sp === 'puffer') {
        // 가시복어(puffer): 동글동글 풍선 체형에 맞춘 별사탕·도넛·생크림·육각 복어 무늬 (얼굴 x > 322 및 하얀 배 y > 0.55h 보호!)
        ctx.beginPath();
        ctx.rect(32, 0, 288, h * 0.55);
        ctx.clip();

        if (patternId === 'stripes') {
          // 둥근 풍선 복어 등판을 감싸는 4줄의 통통한 곡선 캔디 스트라이프
          ctx.lineCap = 'round';
          const stripeXs = [74, 134, 194, 254];
          stripeXs.forEach((x0) => {
            ctx.strokeStyle = finHex;
            ctx.lineWidth = 22;
            ctx.globalAlpha = 0.84;
            ctx.beginPath();
            ctx.moveTo(x0, 12);
            ctx.quadraticCurveTo(x0 + 20, h * 0.24, x0 - 4, h * 0.47);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
            ctx.lineWidth = 6.0;
            ctx.beginPath();
            ctx.moveTo(x0 + 5, 18);
            ctx.quadraticCurveTo(x0 + 24, h * 0.24, x0 + 2, h * 0.45);
            ctx.stroke();
          });
        } else if (patternId === 'lightning' || patternId === 'waves') {
          // 둥근 복어 등판 위에서 크림 시럽처럼 녹아내리는 2단 스캘럽 물결 무늬
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          [72, 152].forEach((y0, idx) => {
            ctx.strokeStyle = finHex;
            ctx.lineWidth = 16 - idx * 2;
            ctx.globalAlpha = 0.88;
            ctx.beginPath();
            for (let x = 48; x <= 296; x += 8) {
              const wy = y0 + Math.sin(((x - 48) / 62) * Math.PI * 2) * 18;
              if (x === 48) ctx.moveTo(x, wy);
              else ctx.lineTo(x, wy);
            }
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            for (let x = 48; x <= 296; x += 8) {
              const wy = y0 + 10 + Math.sin(((x - 48) / 62) * Math.PI * 2) * 18;
              if (x === 48) ctx.moveTo(x, wy);
              else ctx.lineTo(x, wy);
            }
            ctx.stroke();
          });
        } else if (patternId === 'dots') {
          // 복어 특유의 귀여운 이중 도넛 물방울(Double-ring Puffer Spots) 무늬
          const pufferDots = [
            [74, 58, 20], [156, 48, 23], [238, 56, 21],
            [112, 126, 22], [198, 120, 24], [276, 128, 18],
            [72, 194, 17], [154, 196, 20], [236, 192, 18]
          ];
          ctx.globalAlpha = 0.90;
          pufferDots.forEach(([px, py, pr]) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, pr * 0.56, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(px, py, pr * 0.26, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (patternId === 'constellation') {
          // 별사탕(Konpeito) 복어 별자리 & 반짝이는 사각별
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 5.0;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.92;
          const stars = [[68, 86], [136, 54], [212, 92], [280, 64], [254, 156], [174, 178], [96, 158]];
          ctx.beginPath();
          stars.forEach(([sx, sy2], idx) => {
            if (idx === 0) ctx.moveTo(sx, sy2);
            else ctx.lineTo(sx, sy2);
          });
          ctx.closePath();
          ctx.stroke();
          stars.forEach(([sx, sy2], idx) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(sx, sy2, 11, 0, Math.PI * 2);
            ctx.fill();
            drawFourPointStar(sx, sy2, idx % 2 === 0 ? 13 : 10, 4.5, '#ffffff');
          });
        } else if (patternId === 'scales') {
          // 거북복(Boxfish) 스타일의 파스텔 육각 허니콤(Honeycomb) + 중앙 크림 도트 무늬
          const hexR = 26;
          ctx.lineJoin = 'round';
          ctx.globalAlpha = 0.86;
          for (let row = 0; row < 4; row++) {
            const cy2 = 48 + row * 48;
            const xOff = (row % 2) * 28;
            for (let col = 0; col < 4; col++) {
              const cx2 = 74 + col * 56 + xOff;
              if (cx2 > 292) continue;
              ctx.strokeStyle = finHex;
              ctx.lineWidth = 5.5;
              ctx.beginPath();
              for (let s = 0; s < 6; s++) {
                const a = (s / 6) * Math.PI * 2 + Math.PI / 6;
                const hx = cx2 + Math.cos(a) * hexR;
                const hy = cy2 + Math.sin(a) * (hexR * 0.88);
                if (s === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
              }
              ctx.closePath();
              ctx.stroke();

              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(cx2, cy2, 6.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else {
        // 상어(shark): 유선형 등마루와 옆구리를 따라 흐르는 선명한 상어 무늬
        // 5줄 아가미 슬릿(x = 0.60w ~ 0.73w)과 상어 얼굴, 새하얀 아랫배(y > 0.52h)를 침범하지 않도록 클리핑!
        ctx.beginPath();
        ctx.rect(0, 0, w * 0.585, h * 0.52);
        ctx.clip();

        if (patternId === 'stripes') {
          // 타이거샤크(호랑이상어) 스타일의 날렵한 테이퍼드 등 줄무늬
          ctx.fillStyle = finHex;
          ctx.globalAlpha = 0.84;
          for (let i = 0; i < 5; i++) {
            const x = 42 + i * 52;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + 26, 0);
            ctx.quadraticCurveTo(x + 20, h * 0.25, x + 6, h * 0.45);
            ctx.quadraticCurveTo(x - 2, h * 0.49, x - 10, h * 0.43);
            ctx.quadraticCurveTo(x + 2, h * 0.24, x, 0);
            ctx.closePath();
            ctx.fill();
          }
        } else if (patternId === 'lightning' || patternId === 'waves') {
          // 상어 등마루를 따라 흐르는 날렵한 투톤 파도 스트림라인
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let row = 0; row < 2; row++) {
            const y0 = 76 + row * 82;
            ctx.strokeStyle = finHex;
            ctx.lineWidth = 15;
            ctx.globalAlpha = 0.88;
            ctx.beginPath();
            ctx.moveTo(28, y0);
            ctx.bezierCurveTo(96, y0 - 38, 164, y0 + 38, 232, y0 - 14);
            ctx.quadraticCurveTo(264, y0 - 32, 288, y0 - 8);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.lineWidth = 5.0;
            ctx.beginPath();
            ctx.moveTo(30, y0 + 11);
            ctx.bezierCurveTo(96, y0 - 27, 164, y0 + 49, 232, y0 - 3);
            ctx.quadraticCurveTo(262, y0 - 21, 286, y0 + 3);
            ctx.stroke();
          }
        } else if (patternId === 'dots') {
          // 고래상어(Whale Shark) 스타일의 체커보드 도트 & 은은한 격자 점선 무늬
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.lineWidth = 3.0;
          ctx.setLineDash([6, 8]);
          [66, 128, 190, 252].forEach(gx => {
            ctx.beginPath();
            ctx.moveTo(gx, 18);
            ctx.lineTo(gx, h * 0.46);
            ctx.stroke();
          });
          ctx.setLineDash([]);

          const whaleSharkDots = [
            [42, 48, 12], [96, 46, 15], [158, 48, 16], [220, 46, 15], [276, 52, 12],
            [68, 108, 14], [128, 106, 17], [190, 108, 16], [250, 110, 14],
            [44, 168, 11], [98, 170, 14], [158, 168, 15], [220, 170, 13], [274, 172, 10],
            [70, 222, 10], [130, 224, 12], [190, 222, 11], [248, 220, 9]
          ];
          ctx.globalAlpha = 0.92;
          whaleSharkDots.forEach(([px, py, pr], idx) => {
            ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : finHex;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (patternId === 'constellation') {
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 5.0;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.92;
          const stars = [
            [52, 78], [116, 52], [184, 96], [256, 62],
            [274, 146], [206, 178], [126, 162], [64, 184]
          ];
          ctx.beginPath();
          stars.forEach(([sx, sy2], idx) => {
            if (idx === 0) ctx.moveTo(sx, sy2);
            else ctx.lineTo(sx, sy2);
          });
          ctx.stroke();
          stars.forEach(([sx, sy2], idx) => {
            ctx.fillStyle = finHex;
            ctx.beginPath();
            ctx.arc(sx, sy2, 10, 0, Math.PI * 2);
            ctx.fill();
            drawFourPointStar(sx, sy2, idx % 2 === 0 ? 13 : 9, 4.2, '#ffffff');
          });
        } else if (patternId === 'scales') {
          // 상어 특유의 날렵한 V-쉐브론(Chevron) 방패비늘 스트림라인 무늬
          ctx.strokeStyle = finHex;
          ctx.lineWidth = 6.0;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.globalAlpha = 0.85;
          for (let row = 0; row < 4; row++) {
            const cy2 = 46 + row * 48;
            const xOff = (row % 2) * 24;
            for (let col = 0; col < 5; col++) {
              const cx2 = 52 + col * 48 + xOff;
              if (cx2 > 282) continue;
              ctx.beginPath();
              ctx.moveTo(cx2 - 14, cy2 - 14);
              ctx.lineTo(cx2 + 8, cy2);
              ctx.lineTo(cx2 - 14, cy2 + 14);
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();

      // 3) 옆구리 시그니처 아가미 슬릿 (상어: 선명한 5줄 상어 아가미 슬릿 + 하이라이트 / 만타: 아랫배 대칭 아가미 슬릿)
      if (sp === 'shark') {
        ctx.save();
        ctx.lineCap = 'round';
        for (let g = 0; g < 5; g++) {
          const gx = w * (0.60 + g * 0.0325);
          const yTop = h * (0.34 + g * 0.006);
          const yBot = h * (0.54 - g * 0.006);
          const yMid = 0.5 * (yTop + yBot);

          ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(gx + 5, yTop);
          ctx.quadraticCurveTo(gx - 6, yMid, gx + 4, yBot);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(gx + 9, yTop + 2);
          ctx.quadraticCurveTo(gx - 2, yMid, gx + 8, yBot - 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (sp === 'manta') {
        // 만타가오리 아랫배(캔버스 하단 y=0.72h~0.84h) 좌우 대칭 아가미 슬릿
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.26)';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        [-1, 1].forEach(side => {
          for (let g = 0; g < 3; g++) {
            const gy = h * (0.72 + g * 0.045);
            const gx = w * 0.5 + side * (46 - g * 4);
            ctx.beginPath();
            ctx.moveTo(gx - side * 16, gy - 4);
            ctx.quadraticCurveTo(gx, gy + 2, gx + side * 16, gy + 6);
            ctx.stroke();
          }
        });
        ctx.restore();
      }

      // 발그레한 수채화 핑크 볼터치 그라데이션 (측면 UV 어종 전용 — 만타는 Top-Down 날개 UV이므로 3D 볼터치 데칼만 사용하여 날개 끝 오점 방지!)
      if (sp !== 'manta') {
        const blushX = w * 0.80;
        const blushY = h * 0.54;
        const blushGrad = ctx.createRadialGradient(blushX, blushY, 4, blushX, blushY, 44);
        blushGrad.addColorStop(0.0, 'rgba(255, 118, 162, 0.58)');
        blushGrad.addColorStop(0.55, 'rgba(255, 143, 178, 0.30)');
        blushGrad.addColorStop(1.0, 'rgba(255, 143, 178, 0.0)');
        ctx.fillStyle = blushGrad;
        ctx.beginPath();
        ctx.arc(blushX, blushY, 44, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    tex.userData = { isCachedCustomFishTex: true };
    if (this._customFishTexCache.size >= 48) {
      const oldestKey = this._customFishTexCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldTex = this._customFishTexCache.get(oldestKey);
        this._customFishTexCache.delete(oldestKey);
        if (oldTex && typeof oldTex.dispose === 'function') oldTex.dispose();
      }
    }
    this._customFishTexCache.set(key, tex);
    return tex;
  }

  _getCustomFishTexture(bodyHex = '#38bdf8', finHex = '#fef08a', patternId = 'none', species = 'shark', eyeStyle = 'sparkle', stage = 'baby') {
    return this.createFishBodyCanvasTexture(species, bodyHex, finHex, patternId, eyeStyle, stage);
  }

  _getCustomEyeCapTexture(eyeStyle = 'sparkle', finHex = '#fef08a', bodyHex = '#38bdf8', side = 1) {
    if (!this._customEyeTexCache) this._customEyeTexCache = new Map();
    const normStyle = eyeStyle || 'sparkle';
    const key = `${normStyle}|${finHex}|${bodyHex}|${side}|v6`;
    if (this._customEyeTexCache.has(key)) {
      const cached = this._customEyeTexCache.get(key);
      this._customEyeTexCache.delete(key);
      this._customEyeTexCache.set(key, cached);
      return cached;
    }

    const tex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.44;

      const isWinkClosed = (normStyle === 'wink' && side < 0);
      if (normStyle === 'smile' || isWinkClosed) {
        // 방긋 웃는 반달눈(^ ^) 또는 윙크(> <): 다크 코코아 브라운 소프트 아치 + 속눈썹 포인트
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 30, 42, 0.24)';
        ctx.lineWidth = 28;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.28, r * 0.68, Math.PI * 1.16, Math.PI * 1.84);
        ctx.stroke();

        ctx.strokeStyle = '#2d1622';
        ctx.lineWidth = 20;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.28, r * 0.68, Math.PI * 1.16, Math.PI * 1.84);
        ctx.stroke();

        // 눈꼬리 분홍빛 포인트 & 하이라이트 점
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(cx + side * r * 0.58, cy - r * 0.04, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - side * r * 0.18, cy - r * 0.38, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // 1) 다크 브라운 소프트 아웃라인 림 (산리오·포켓몬풍 따뜻하고 선명한 눈매 윤곽)
      const outerGlow = ctx.createRadialGradient(cx, cy, r * 0.78, cx, cy, r * 1.04);
      outerGlow.addColorStop(0.0, '#2a1621');
      outerGlow.addColorStop(0.76, '#2a1621');
      outerGlow.addColorStop(1.0, 'rgba(42, 22, 33, 0.0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.04, 0, Math.PI * 2);
      ctx.fill();

      // 2) 눈 베이스 및 투톤 보석 홍채 그라데이션
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.90, 0, Math.PI * 2);
      ctx.clip();

      if (normStyle === 'boba' || normStyle === 'round') {
        // 똘망 콩알눈: 깊고 윤기 나는 다크 초콜릿/흑진주 그라데이션
        const bobaGrad = ctx.createRadialGradient(cx, cy + r * 0.28, r * 0.08, cx, cy, r * 0.92);
        bobaGrad.addColorStop(0.0, '#4c2838');
        bobaGrad.addColorStop(0.45, '#24121d');
        bobaGrad.addColorStop(1.0, '#140910');
        ctx.fillStyle = bobaGrad;
        ctx.fillRect(0, 0, w, h);
      } else {
        // 투톤 보석 홍채: 위쪽은 깊은 사파이어/코코아, 아래쪽은 영롱하게 빛나는 finHex/아쿠아 보석 그라데이션
        const irisGrad = ctx.createLinearGradient(0, cy - r * 0.9, 0, cy + r * 0.9);
        irisGrad.addColorStop(0.00, '#1e132a');
        irisGrad.addColorStop(0.46, '#2b1d3d');
        irisGrad.addColorStop(0.80, finHex);
        irisGrad.addColorStop(1.00, '#7dd3fc');
        ctx.fillStyle = irisGrad;
        ctx.fillRect(0, 0, w, h);

        // 홍채 하단 반달 루미너스 글로우
        const lowerGlow = ctx.createRadialGradient(cx, cy + r * 0.48, r * 0.05, cx, cy + r * 0.42, r * 0.56);
        lowerGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.72)');
        lowerGlow.addColorStop(0.45, finHex);
        lowerGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        ctx.fillStyle = lowerGlow;
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.35, r * 0.58, 0, Math.PI * 2);
        ctx.fill();

        // 중심 동공
        ctx.fillStyle = '#180d1c';
        ctx.beginPath();
        ctx.ellipse(cx, cy - r * 0.04, r * 0.46, r * 0.50, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (normStyle === 'heart') {
        // 러블리 하트눈: 동공 중앙에 큼직하고 사랑스러운 핑크 하트 베이크
        ctx.save();
        ctx.translate(cx, cy + r * 0.08);
        const hs = r * 0.48;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(0, hs * 0.65);
        ctx.bezierCurveTo(-hs * 1.15, hs * 0.05, -hs * 0.95, -hs * 0.85, 0, -hs * 0.30);
        ctx.bezierCurveTo(hs * 0.95, -hs * 0.85, hs * 1.15, hs * 0.05, 0, hs * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 3) 큼직한 순백 하이라이트 2개 (+ 초롱 보석눈 반짝이 별빛)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - side * r * 0.28, cy - r * 0.30, r * 0.26, r * 0.22, -side * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + side * r * 0.28, cy + r * 0.26, r * 0.13, 0, Math.PI * 2);
      ctx.fill();

      if (normStyle === 'sparkle' || normStyle === 'gentle') {
        ctx.beginPath();
        ctx.arc(cx + side * r * 0.32, cy - r * 0.16, r * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 나른 몽환눈(dreamy / sleepy) 또는 부드러운 눈매(gentle) 상단 눈꺼풀
      if (normStyle === 'dreamy' || normStyle === 'sleepy' || normStyle === 'gentle') {
        const lidH = (normStyle === 'gentle') ? cy - r * 0.34 : cy - r * 0.04;
        ctx.fillStyle = bodyHex;
        ctx.beginPath();
        ctx.rect(0, 0, w, lidH);
        ctx.fill();

        ctx.strokeStyle = '#2a1621';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.86, lidH + 4);
        ctx.quadraticCurveTo(cx, lidH - 14, cx + r * 0.86, lidH + 4);
        ctx.stroke();
      }

      ctx.restore();
    });
    tex.userData = { isCachedCustomFishTex: true };
    if (this._customEyeTexCache.size >= 48) {
      const oldestKey = this._customEyeTexCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldTex = this._customEyeTexCache.get(oldestKey);
        this._customEyeTexCache.delete(oldestKey);
        if (oldTex && typeof oldTex.dispose === 'function') oldTex.dispose();
      }
    }
    this._customEyeTexCache.set(key, tex);
    return tex;
  }

  _getCustomFaceMouthTexture(style = 'w_smile') {
    if (!this._customMouthTexCache) this._customMouthTexCache = new Map();
    if (this._customMouthTexCache.has(style)) {
      return this._customMouthTexCache.get(style);
    }
    const texW = style === 'shark_smile' ? 256 : 128;
    const texH = 128;
    const tex = window.Game.createBakedTexture(texW, texH, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (style === 'shark_smile') {
        // 상어 전용 시그니처 입매: 둥근 반달 입안(#be123c) + 윗입술에 앙증맞게 돋아난 새하얀 상어 톱니 이빨 4개!
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(w * 0.14, h * 0.36);
        ctx.quadraticCurveTo(w * 0.50, h * 0.26, w * 0.86, h * 0.36);
        ctx.quadraticCurveTo(w * 0.78, h * 0.80, w * 0.50, h * 0.82);
        ctx.quadraticCurveTo(w * 0.22, h * 0.80, w * 0.14, h * 0.36);
        ctx.closePath();
        ctx.fillStyle = '#be123c';
        ctx.fill();
        ctx.clip();

        // 귀여운 삼각 상어 이빨 4개 (#ffffff)
        ctx.fillStyle = '#ffffff';
        const teethX = [0.28, 0.43, 0.57, 0.72];
        teethX.forEach(tx => {
          const cx = w * tx;
          const topY = h * 0.28;
          const tipY = h * 0.58;
          const halfToothW = w * 0.058;
          ctx.beginPath();
          ctx.moveTo(cx - halfToothW, topY);
          ctx.lineTo(cx + halfToothW, topY);
          ctx.lineTo(cx, tipY);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();

        // 또렷한 입술 외곽선
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.14, h * 0.36);
        ctx.quadraticCurveTo(w * 0.50, h * 0.26, w * 0.86, h * 0.36);
        ctx.quadraticCurveTo(w * 0.78, h * 0.80, w * 0.50, h * 0.82);
        ctx.quadraticCurveTo(w * 0.22, h * 0.80, w * 0.14, h * 0.36);
        ctx.closePath();
        ctx.stroke();
        return;
      }

      ctx.strokeStyle = '#3b1d2a';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (style === 'o_happy') {
        // 먹이 먹을 때 앙! 벌린 귀여운 입
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.52, w * 0.22, h * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // 산리오·포켓몬 감성의 사랑스러운 'ω' 미소 입매
        ctx.beginPath();
        ctx.moveTo(w * 0.16, h * 0.42);
        ctx.quadraticCurveTo(w * 0.33, h * 0.72, w * 0.50, h * 0.48);
        ctx.quadraticCurveTo(w * 0.67, h * 0.72, w * 0.84, h * 0.42);
        ctx.stroke();
      }
    });
    tex.userData = { isCachedCustomFishTex: true };
    this._customMouthTexCache.set(style, tex);
    return tex;
  }

  _getCustomBlushCapTexture() {
    if (this._customBlushCapTex) return this._customBlushCapTex;
    this._customBlushCapTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.46);
      g.addColorStop(0.0, 'rgba(255, 110, 158, 0.82)');
      g.addColorStop(0.55, 'rgba(255, 138, 175, 0.42)');
      g.addColorStop(1.0, 'rgba(255, 138, 175, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    this._customBlushCapTex.userData = { isCachedCustomFishTex: true };
    return this._customBlushCapTex;
  }

  // 유기적 3D 로프트 곡면 젤리/물방울 지느러미 생성기 (기저부 뿌리 rootEmbed 매립으로 몸통 분리 현상 원천 차단!)
  createJellyFinGeo(options = {}) {
    const mode = options.mode || 'droplet'; // 'droplet' | 'crescent' | 'veil' | 'heart' | 'ribbon' | 'butterfly' | 'shark_tail'
    const length = options.length || 0.36;
    const width = options.width || 0.28;
    const thickness = options.thickness || 0.056;
    const sweep = options.sweep !== undefined ? options.sweep : -0.10;
    const camber = options.camber !== undefined ? options.camber : 0.025;
    const tipCurl = options.tipCurl !== undefined ? options.tipCurl : 0.03;
    const zTilt = Boolean(options.zTilt);
    const noRootEmbed = Boolean(options.noRootEmbed);
    const embedRatio = noRootEmbed ? 0.0 : (options.embedRatio !== undefined ? options.embedRatio : 0.15);

    const uSegs = options.uSegs || 24;
    const vSegs = options.vSegs || 20;
    const ringStride = vSegs + 1;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = 0.5 - 0.5 * Math.cos((iu / uSegs) * Math.PI); // 0(기저부 뿌리) -> 1(물방울 끝단)
      // 끝단(u -> 1)이 칼날처럼 끊기지 않고 탱글한 물방울 반구형으로 매끄럽게 닫히는 포락선
      const tipCap = u > 0.76
        ? Math.sqrt(Math.max(0.0004, 1 - Math.pow((u - 0.76) / 0.24, 2)))
        : 1.0;
      const rootPlump = noRootEmbed
        ? (0.72 + 0.28 * Math.sin(Math.min(1, u / 0.45) * Math.PI * 0.5))
        : (0.94 + 0.10 * Math.sin(Math.min(1, u / 0.45) * Math.PI * 0.5));

      // 기저부(u=0)가 몸통 살갗 안쪽으로 깊숙이(-embedRatio * length) 파고들도록 연장!
      let spanDist = ((-embedRatio) + (1.0 + embedRatio) * u) * length;
      let chordCenter = sweep * Math.pow(u, 1.35);
      let halfChord = width * 0.5 * (0.74 + 0.46 * Math.sin(u * Math.PI * 0.82)) * tipCap;
      let halfThick = thickness * 0.5 * (1.0 - 0.50 * u) * tipCap * rootPlump;

      if (mode === 'ribbon') {
        halfChord = width * 0.5 * (1.0 - 0.42 * u) * tipCap;
        halfThick = thickness * 0.5 * (1.0 - 0.35 * u) * tipCap;
        chordCenter = sweep * u + Math.sin(u * Math.PI * 2.2) * 0.035;
      } else if (mode === 'butterfly') {
        const wingBulge = Math.sin(u * Math.PI * 0.88);
        halfChord = width * 0.5 * (0.48 + 0.78 * wingBulge) * tipCap;
        halfThick = thickness * 0.5 * (0.95 - 0.45 * u) * tipCap;
      }

      const tailRootForward = noRootEmbed ? 0 : (0.10 * length * (1.0 - u));

      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const theta = v * Math.PI * 2;
        const sc = Math.cos(theta); // +1 앞전(위쪽), -1 뒷전(아래쪽)
        const st = Math.sin(theta); // +1 바깥 볼록면, -1 안쪽 볼록면

        // 앞뒤 모서리 모두 둥글고 도톰한 젤리 타원 단면 유지
        const edgeRound = 0.76 + 0.24 * (0.5 * (1 + sc));
        let localSpan = spanDist;
        let localChord = chordCenter + sc * halfChord;
        let localThick = st * halfThick * edgeRound;

        if (mode === 'shark_dorsal') {
          const tipRound = u > 0.86 ? Math.sqrt(Math.max(0.001, 1 - Math.pow((u - 0.86) / 0.14, 2))) : 1.0;
          const leadZ = width * (0.52 * Math.pow(1.0 - u, 0.72) - 0.24 * Math.pow(u, 1.15));
          const trailNotch = Math.sin(u * Math.PI) * width * 0.16;
          const trailZ = -width * (0.48 - 0.12 * u) + trailNotch - 0.20 * width * Math.pow(u, 1.15);
          const midZ = 0.5 * (leadZ + trailZ);
          const halfC = Math.max(0.012, 0.5 * (leadZ - trailZ) * tipRound);
          localSpan = spanDist;
          localChord = midZ + sc * halfC;
          localThick = st * halfThick * (0.85 + 0.15 * sc) * (1.0 - 0.35 * u) * tipRound;
        } else if (mode === 'shark_pectoral') {
          const tipRound = u > 0.86 ? Math.sqrt(Math.max(0.001, 1 - Math.pow((u - 0.86) / 0.14, 2))) : 1.0;
          const leadZ = width * (0.48 * Math.pow(1.0 - u, 0.68) - 0.32 * Math.pow(u, 1.12));
          const trailZ = -width * (0.44 - 0.10 * u) + Math.sin(u * Math.PI) * width * 0.10 - 0.26 * width * Math.pow(u, 1.12);
          const midZ = 0.5 * (leadZ + trailZ);
          const halfC = Math.max(0.010, 0.5 * (leadZ - trailZ) * tipRound);
          localSpan = spanDist;
          localChord = midZ + sc * halfC;
          localThick = st * halfThick * (1.0 - 0.42 * u) * tipRound - Math.pow(u, 1.6) * 0.024;
        } else if (mode === 'shark_veil') {
          const asymScale = sc >= 0 ? (1.0 + 0.42 * sc) : (1.0 + 0.22 * Math.abs(sc));
          const lobeFork = Math.pow(Math.abs(sc), 1.12) * u * length * 0.56 * asymScale;
          const centerNotch = (1 - Math.abs(sc) * 0.78) * u * length * 0.28;
          const softWave = Math.sin(sc * Math.PI * 2.0) * 0.04 * u * length;
          localSpan = tailRootForward - (u * length * (0.74 * asymScale) + lobeFork - centerNotch + softWave);
          const asymHeight = sc >= 0 ? (sc * 1.16) : (sc * 0.78);
          const tipTap = u > 0.88 ? (1.0 - 0.20 * Math.pow((u - 0.88) / 0.12, 2)) : 1.0;
          localChord = asymHeight * (width * 0.5 * (0.28 + 0.84 * Math.pow(u, 0.74)) * tipTap) + u * 0.05 * length;
          localThick = st * halfThick * 0.88 + Math.sin(u * Math.PI * 1.5) * camber;
        } else if (mode === 'shark_tail') {
          // 상어 전용 비대칭(Heterocercal) 꼬리지느러미: 위쪽 로브(sc > 0)는 길고 당당하게 뻗고, 아래쪽 로브(sc < 0)는 날렵하고 아담한 상어 꼬리 실루엣!
          const asymScale = sc >= 0 ? (1.0 + 0.36 * sc) : (1.0 + 0.26 * sc);
          const lobeFork = Math.pow(Math.abs(sc), 1.20) * u * length * 0.54 * asymScale;
          const centerNotch = (1 - Math.abs(sc) * 0.74) * u * length * 0.24;
          localSpan = tailRootForward - (u * length * (0.76 * asymScale) + lobeFork - centerNotch);
          const asymHeight = sc >= 0 ? (sc * 1.18) : (sc * 0.76);
          const sharkEdgeRound = u > 0.86 ? (1.0 - 0.14 * Math.pow((u - 0.86) / 0.14, 2)) : 1.0;
          localChord = asymHeight * (width * 0.5 * (0.30 + 0.86 * Math.pow(u, 0.76)) * sharkEdgeRound) + u * 0.06 * length;
          const lobePlump = 1.0 + 0.34 * Math.exp(-Math.pow((Math.abs(sc) - 0.65) / 0.35, 2)) * u;
          localThick = st * halfThick * lobePlump + Math.sin(u * Math.PI) * camber * (1 - sc * sc);
        } else if (mode === 'round_fan') {
          // 1) basic (기본 라운드 핀): 갈라짐 없이 뒷전이 동글동글하고 통통한 반원형 부채꼴(Round Fan) 실루엣!
          const fanSpread = 0.28 + 0.72 * Math.sin(u * Math.PI * 0.54);
          localChord = sc * (width * 0.5 * fanSpread);
          const roundArc = 0.62 + 0.38 * Math.cos(sc * Math.PI * 0.48);
          localSpan = tailRootForward - (Math.pow(u, 0.88) * length * roundArc);
          const fanPlump = 1.0 + 0.28 * (1.0 - sc * sc) * Math.sin(u * Math.PI);
          localThick = st * halfThick * fanPlump + Math.sin(u * Math.PI) * camber * (1 - sc * sc);
        } else if (mode === 'fork_sharp') {
          // 2) sharp (날렵 샤프 핀): 중앙이 전체 길이의 58% 깊이까지 V자로 파이고 위·아래 두 갈래가 뾰족하게 뻗은 제비갈래(Swallowtail) 꼬리!
          const aAbs = Math.abs(sc);
          const prongSpread = (0.20 + 0.86 * Math.pow(u, 0.76)) * (0.76 + 0.32 * Math.pow(aAbs, 0.85));
          localChord = sc * (width * 0.5 * prongSpread);
          // 중앙(aAbs=0)은 0.42*length까지만 뻗어 깊은 V-Notch를 형성하고, 상·하단 팁(aAbs=1)은 1.08*length까지 날렵하게 뻗음!
          const forkReach = 0.42 + 0.66 * Math.pow(aAbs, 1.15);
          localSpan = tailRootForward - (Math.pow(u, 0.90) * length * forkReach);
          const bladeProfile = (1.0 - 0.28 * aAbs * u) * (1.0 + 0.25 * Math.exp(-Math.pow((aAbs - 0.72) / 0.28, 2)) * u);
          localThick = st * halfThick * bladeProfile + Math.sin(u * Math.PI) * camber * (1 - sc * sc);
        } else if (mode === 'crescent') {
          // 통통한 초승달/돌고래 물방울 꼬리지느러미 (개복치 클라부스 등 공용)
          const lobeFork = Math.pow(Math.abs(sc), 1.25) * u * length * 0.48;
          const centerNotch = (1 - Math.abs(sc) * 0.72) * u * length * 0.22;
          localSpan = tailRootForward - (u * length * 0.78 + lobeFork - centerNotch);
          localChord = sc * (width * 0.5 * (0.32 + 0.90 * Math.pow(u, 0.78)) * tipCap);
          const lobePlump = 1.0 + 0.32 * Math.exp(-Math.pow((Math.abs(sc) - 0.65) / 0.35, 2)) * u;
          localThick = st * halfThick * lobePlump + Math.sin(u * Math.PI) * camber * (1 - sc * sc);
        } else if (mode === 'veil') {
          // 3) veil (천사 날개 베일 핀): 5갈래 물결 스캘럽(Scallop Lobes)으로 풍성하게 퍼지며 살랑이는 프릴 레이스 베일 꼬리!
          const veilSpread = 0.26 + 0.86 * Math.pow(u, 0.68);
          const gracefulDrape = -0.035 * Math.pow(u, 1.5) * length;
          localChord = sc * (width * 0.5 * veilSpread) + gracefulDrape;
          // 5개의 뚜렷한 꽃잎 물결 로브(sc = -1, -0.5, 0, +0.5, +1 봉우리)와 골짜기 주름
          const scallopWave = (0.5 + 0.5 * Math.cos(sc * Math.PI * 4.0)) * 0.26 * Math.pow(u, 1.10);
          const baseEnvelope = (0.82 - 0.14 * sc * sc) * Math.pow(u, 0.86);
          localSpan = tailRootForward - length * (baseEnvelope + scallopWave);
          // 좌우(X축)로 입체감 있게 물결치는 실크 드레스 주름 캠버
          const pleatWave = Math.sin(sc * Math.PI * 4.0) * 0.038 * Math.pow(u, 1.08);
          localThick = st * halfThick * 0.78 + pleatWave;
        } else if (mode === 'heart') {
          // 4) heart (통통 하트 핀): 뿌리는 뾰족한 하트 꼭짓점, 뒤쪽은 봉긋한 두 개의 반원 볼과 선명한 중앙 하트 골(Heart Cleft)이 파인 100% 하트(♥) 모양!
          const aAbs = Math.abs(sc);
          // u=0.66 부근에서 위·아래 하트 볼이 가장 통통하게 부풀고(1.06), u=1.0 끝단에서는 안쪽(0.70)으로 동그랗게 말려 들어가는 하트 아치 곡선
          const heartCheekEnv = 0.07 * (1.0 - u) + 1.06 * Math.sin(u * Math.PI * 0.76);
          const yShape = Math.sign(sc) * Math.pow(aAbs, 0.80);
          localChord = yShape * (width * 0.5) * heartCheekEnv;
          // aAbs ≈ 0.72에서 뒤쪽(-Z)으로 가장 봉긋하게 솟아오르고(1.08), 정중앙(sc=0)에서는 0.46*length 깊이까지 선명한 하트 골이 파임!
          const lobePeak = Math.sin(aAbs * Math.PI * 0.68);
          const cleftFactor = 0.46 + 0.62 * lobePeak;
          localSpan = tailRootForward - (Math.pow(u, 0.86) * length * cleftFactor);
          const cushion = 1.0 + 0.46 * Math.sin(aAbs * Math.PI * 0.88) * Math.sin(u * Math.PI);
          localThick = st * halfThick * cushion;
        } else {
          // 'droplet' / 'butterfly' / 'ribbon': 도톰한 물방울 곡면 핀 + 부드러운 3D 캠버/팁 컬
          const archCamber = Math.sin(u * Math.PI) * camber * (0.6 + 0.4 * (1 - sc * sc));
          const curlShift = Math.pow(u, 2.0) * tipCurl;
          localThick += archCamber + curlShift;
        }

        let px, py, pz;
        if (
          mode === 'round_fan' ||
          mode === 'fork_sharp' ||
          mode === 'crescent' ||
          mode === 'veil' ||
          mode === 'heart' ||
          mode === 'shark_tail' ||
          mode === 'shark_veil'
        ) {
          // 꼬리지느러미: +Z/-Z가 길이 방향(뒤쪽 -Z로 뻗음), Y가 상하 폭, X가 좌우 두께
          px = localThick;
          py = localChord;
          pz = localSpan;
        } else if (zTilt) {
          // 등지느러미/벼슬: Y가 높이(span), Z가 앞뒤 폭(chord), X가 좌우 두께
          px = localThick;
          py = localSpan;
          pz = localChord;
        } else {
          // 가슴지느러미/날개: X가 옆 방향(span), Z가 앞뒤 폭(chord), Y가 상하 두께
          px = localSpan;
          py = localThick;
          pz = localChord;
        }

        positions.push(px, py, pz);
        uvs.push(Math.max(0.02, Math.min(0.98, u)), Math.max(0.02, Math.min(0.98, 0.5 + 0.48 * sc)));
      }
    }

    for (let iu = 0; iu < uSegs; iu++) {
      for (let iv = 0; iv < vSegs; iv++) {
        const a = iu * ringStride + iv;
        const b = (iu + 1) * ringStride + iv;
        const c = (iu + 1) * ringStride + (iv + 1);
        const d = iu * ringStride + (iv + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    // 경도 봉합선(iv=0, iv=vSegs) 법선 스무딩으로 젤리처럼 매끈한 광택 보장
    const nAttr = geo.attributes.normal;
    if (nAttr) {
      for (let iu = 0; iu <= uSegs; iu++) {
        const i0 = iu * ringStride;
        const i1 = i0 + vSegs;
        const nx = nAttr.getX(i0) + nAttr.getX(i1);
        const ny = nAttr.getY(i0) + nAttr.getY(i1);
        const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
        nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
      }
      nAttr.needsUpdate = true;
    }
    return geo;
  }

  _getSharedCustomFishGeos() {
    return this._ensureCustomFishGeos();
  }

  _ensureCustomFishGeos() {
    if (this._customFishGeos) return this._customFishGeos;
    const geos = {};

    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    // 1) 구형 연속 곡면 조형기 (경도 봉합선/극점 노멀 완벽 일치 + UV v=1 등, v=0 배)
    const sculptSphereBodyGeo = (wSeg, hSeg, sculptFn, uvMode = 'side') => {
      const geo = new THREE.SphereGeometry(0.5, wSeg, hSeg);
      const pos = geo.attributes && geo.attributes.position;
      if (!pos) return geo;

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;

      const cnt = pos.count;
      const outX = new Float32Array(cnt);
      const outY = new Float32Array(cnt);
      const outZ = new Float32Array(cnt);

      for (let i = 0; i < cnt; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const [nx, ny, nz] = sculptFn(x, y, z);
        outX[i] = nx;
        outY[i] = ny;
        outZ[i] = nz;
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny;
        if (ny > maxY) maxY = ny;
        if (nz < minZ) minZ = nz;
        if (nz > maxZ) maxZ = nz;
        pos.setXYZ(i, nx, ny, nz);
      }

      const spanX = Math.max(0.001, maxX - minX);
      const spanY = Math.max(0.001, maxY - minY);
      const spanZ = Math.max(0.001, maxZ - minZ);

      if (THREE.BufferAttribute && geo.setAttribute) {
        const uvs = new Float32Array(cnt * 2);
        for (let i = 0; i < cnt; i++) {
          let u = 0.5;
          let v = 0.5;
          if (uvMode === 'side') {
            u = (outZ[i] - minZ) / spanZ; // 0(꼬리) -> 1(코끝)
            v = (outY[i] - minY) / spanY; // 0(배) -> 1(등)
          } else {
            u = (outX[i] - minX) / spanX;
            v = (outZ[i] - minZ) / spanZ;
          }
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, u));
          uvs[i * 2 + 1] = Math.max(0.01, Math.min(0.99, v));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }

      pos.needsUpdate = true;
      if (geo.computeVertexNormals) geo.computeVertexNormals();
      const nAttr = geo.attributes && geo.attributes.normal;
      if (nAttr && nAttr.count === (wSeg + 1) * (hSeg + 1)) {
        const stride = wSeg + 1;
        for (let iy = 1; iy < hSeg; iy++) {
          const i0 = iy * stride;
          const i1 = i0 + wSeg;
          const nx = nAttr.getX(i0) + nAttr.getX(i1);
          const ny = nAttr.getY(i0) + nAttr.getY(i1);
          const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
          const len = Math.hypot(nx, ny, nz) || 1;
          nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
          nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
        }
        for (const poleRow of [0, hSeg]) {
          let px = 0, py = 0, pz = 0;
          const base = poleRow * stride;
          for (let ix = 0; ix <= wSeg; ix++) {
            px += nAttr.getX(base + ix);
            py += nAttr.getY(base + ix);
            pz += nAttr.getZ(base + ix);
          }
          const plen = Math.hypot(px, py, pz) || 1;
          for (let ix = 0; ix <= wSeg; ix++) {
            nAttr.setXYZ(base + ix, px / plen, py / plen, pz / plen);
          }
        }
        nAttr.needsUpdate = true;
      }
      return geo;
    };

    // 2) 연속 단면 로프트 조형기 (코사인 샘플링 + 양끝 라운드 캡)
    const loftCetaceanGeo = (zSegs, rSegs, profileFn) => {
      const ringCount = zSegs + 1;
      const vertCount = ringCount * rSegs;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);

      let minZ = Infinity;
      let maxZ = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (let iz = 0; iz <= zSegs; iz++) {
        const u = 0.5 - 0.5 * Math.cos((iz / zSegs) * Math.PI);
        const prof = profileFn(u, smooth01);
        const z = prof.z;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;

        const tailCap = u < 0.04 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.04 - u) / 0.04, 2))) : 1.0;
        const noseSpan = prof.noseCapSpan || 0.18;
        const noseCap = u > (1 - noseSpan) ? Math.sqrt(Math.max(0, 1 - Math.pow((u - (1 - noseSpan)) / noseSpan, 2))) : 1.0;
        const endCap = tailCap * noseCap;

        const rawMidY = 0.5 * (prof.topY + prof.botY);
        const midY = (prof.tipY !== undefined && u > (1 - noseSpan))
          ? (prof.tipY + (rawMidY - prof.tipY) * noseCap)
          : rawMidY;
        const halfH = Math.max(0.0004, 0.5 * (prof.topY - prof.botY) * endCap);
        const halfW = Math.max(0.0004, prof.halfW * endCap);
        const crossExp = prof.crossExp || 0.90;
        const upperW = prof.upperWScale !== undefined ? prof.upperWScale : 1.0;
        const lowerW = prof.lowerWScale !== undefined ? prof.lowerWScale : 1.0;
        const ridgeLift = (prof.ridgeLift || 0) * endCap;

        for (let ir = 0; ir < rSegs; ir++) {
          const theta = (ir / rSegs) * Math.PI * 2;
          const cy = Math.cos(theta); // +1 등마루, -1 배 중앙
          const sx = Math.sin(theta); // +1 우측 옆구리, -1 좌측 옆구리

          const shapedY = Math.sign(cy) * Math.pow(Math.abs(cy), crossExp);
          const shapedX = Math.sign(sx) * Math.pow(Math.abs(sx), crossExp);
          const wMod = cy >= 0 ? (1 + (upperW - 1) * cy) : (1 + (lowerW - 1) * (-cy));
          const dorsalRidge = (cy > 0 && ridgeLift !== 0) ? Math.exp(-sx * sx * 12.0) * cy * ridgeLift : 0;

          const vx = shapedX * halfW * wMod;
          const vy = midY + shapedY * halfH + dorsalRidge;
          const idx = iz * rSegs + ir;

          positions[idx * 3] = vx;
          positions[idx * 3 + 1] = vy;
          positions[idx * 3 + 2] = z;

          if (vy < minY) minY = vy;
          if (vy > maxY) maxY = vy;

          uvs[idx * 2] = Math.max(0.008, Math.min(0.992, u));
          uvs[idx * 2 + 1] = Math.max(0.012, Math.min(0.988, 0.5 + 0.488 * cy));
        }
      }

      const spanZ = Math.max(0.001, maxZ - minZ);
      const skinIndices = new Uint16Array(vertCount * 4);
      const skinWeights = new Float32Array(vertCount * 4);
      for (let i = 0; i < vertCount; i++) {
        const vz = positions[i * 3 + 2];
        const linU = (vz - minZ) / spanZ;
        uvs[i * 2] = Math.max(0.008, Math.min(0.992, linU));

        // 3-Bone 척추 스키닝 가중치 부여 (Bone 0: 머리·가슴 z=0 / Bone 1: 뒷몸통 z=-0.14 / Bone 2: 꼬리자루 z=-0.56)
        let w0 = 1.0, w1 = 0.0, w2 = 0.0;
        if (vz < -0.04 && vz >= -0.48) {
          const s = smooth01(-0.04, -0.48, vz);
          w0 = 1.0 - s;
          w1 = s;
        } else if (vz < -0.48) {
          const s = smooth01(-0.48, minZ + 0.02, vz);
          w0 = 0.0;
          w1 = 1.0 - s;
          w2 = s;
        }
        skinIndices[i * 4] = 0;
        skinIndices[i * 4 + 1] = 1;
        skinIndices[i * 4 + 2] = 2;
        skinIndices[i * 4 + 3] = 0;
        skinWeights[i * 4] = w0;
        skinWeights[i * 4 + 1] = w1;
        skinWeights[i * 4 + 2] = w2;
        skinWeights[i * 4 + 3] = 0.0;
      }

      const indices = [];
      for (let iz = 0; iz < zSegs; iz++) {
        for (let ir = 0; ir < rSegs; ir++) {
          const irNext = (ir + 1) % rSegs;
          const a = iz * rSegs + ir;
          const b = (iz + 1) * rSegs + ir;
          const c = (iz + 1) * rSegs + irNext;
          const d = iz * rSegs + irNext;
          indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (THREE.Uint16BufferAttribute && THREE.Float32BufferAttribute) {
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      }
      geo.computeVertexNormals();

      const norm = geo.attributes.normal;
      if (norm) {
        for (let ir = 0; ir < rSegs; ir++) {
          norm.setXYZ(ir, 0, 0, -1);
          norm.setXYZ(zSegs * rSegs + ir, 0, 0, 1);
        }
        norm.needsUpdate = true;
      }
      geo.userData = { minZ, maxZ, minY, maxY };
      return geo;
    };

    const taperedCurveGeo = (pts3D, rStart, rEnd, tubularSegs = 28, radialSegs = 14, roundTipCap = true) => {
      const vecs = pts3D.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let i = 0; i <= tubularSegs; i++) {
        const u = i / tubularSegs;
        const pt = curve.getPointAt(u);
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const tipRound = (roundTipCap && u > 0.88)
          ? Math.sqrt(Math.max(0.001, 1 - Math.pow((u - 0.88) / 0.12, 2)))
          : 1.0;
        const r = (rStart * Math.pow(1 - u, 0.92) + rEnd * u) * tipRound;
        for (let j = 0; j <= radialSegs; j++) {
          const v = j / radialSegs;
          const a = v * Math.PI * 2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          positions.push(
            pt.x + r * (cos * N.x + sin * B.x),
            pt.y + r * (cos * N.y + sin * B.y),
            pt.z + r * (cos * N.z + sin * B.z)
          );
          uvs.push(u, v);
        }
      }
      const stride = radialSegs + 1;
      for (let i = 0; i < tubularSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = (i + 1) * stride + (j + 1);
          const d = i * stride + (j + 1);
          indices.push(a, b, c, a, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    // 3) 단일 매끄러운 반구형 클리어코트 아이 캡(eyeCapGeo) & 얼굴 표면 밀착 곡면 데칼(faceDecalGeo)
    const buildEyeCapDomeGeo = (rings = 12, segs = 24) => {
      const positions = [];
      const uvs = [];
      const indices = [];
      const stride = segs + 1;
      for (let ir = 0; ir <= rings; ir++) {
        const rho = ir / rings; // 0(중심) -> 1(가장자리)
        // 가장자리는 살갗 안쪽으로 살짝(-0.14) 파고들어 틈새가 전혀 보이지 않고, 중심은 +0.44 볼록 솟아오른 3D 안구 돔!
        const z = 0.44 * Math.cos(rho * Math.PI * 0.56) - 0.04 * rho * rho;
        for (let is = 0; is <= segs; is++) {
          const th = (is / segs) * Math.PI * 2;
          const x = rho * Math.cos(th);
          const y = rho * Math.sin(th);
          positions.push(x, y, z);
          // 왜곡 0% 정면 평면 투영 UV (256x256 캔버스 일러스트가 완벽한 비율로 맺힘)
          uvs.push(0.5 + 0.47 * x, 0.5 + 0.47 * y);
        }
      }
      for (let ir = 0; ir < rings; ir++) {
        for (let is = 0; is < segs; is++) {
          const a = ir * stride + is;
          const b = (ir + 1) * stride + is;
          const c = (ir + 1) * stride + (is + 1);
          const d = ir * stride + (is + 1);
          indices.push(a, b, c, a, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };
    geos.eyeCapGeo = buildEyeCapDomeGeo(12, 24);

    const buildFaceSurfaceDecalGeo = (rings = 6, segs = 18) => {
      const positions = [];
      const uvs = [];
      const indices = [];
      const stride = segs + 1;
      for (let ir = 0; ir <= rings; ir++) {
        const rho = ir / rings;
        const z = 0.14 * Math.cos(rho * Math.PI * 0.5);
        for (let is = 0; is <= segs; is++) {
          const th = (is / segs) * Math.PI * 2;
          const x = rho * Math.cos(th);
          const y = rho * Math.sin(th);
          positions.push(x, y, z);
          uvs.push(0.5 + 0.48 * x, 0.5 + 0.48 * y);
        }
      }
      for (let ir = 0; ir < rings; ir++) {
        for (let is = 0; is < segs; is++) {
          const a = ir * stride + is;
          const b = (ir + 1) * stride + is;
          const c = (ir + 1) * stride + (is + 1);
          const d = ir * stride + (is + 1);
          indices.push(a, b, c, a, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };
    geos.faceDecalGeo = buildFaceSurfaceDecalGeo(6, 18);

    // ═══════════════════════════════════════════════════════════════════════════
    // [3] 5대 어종 '2등신 SD 모찌 아쿠아 펫' 체형 & 젤리 지느러미 지오메트리
    // ═══════════════════════════════════════════════════════════════════════════

    // 1) 🦈 아기 상어 (shark) — 정통 상어 해부학 실루엣 (앞으로 돌출된 쐐기형 콧등 + 뒤로 들어간 아래턱 단차 + 날렵한 꼬리자루)
    geos.sharkBody = loftCetaceanGeo(52, 34, (u, sm01) => {
      const z = -0.86 + 1.68 * u; // z: -0.86(날렵한 꼬리자루) ~ +0.82(앞으로 뻗은 쐐기형 상어 콧등 끝)
      let topY, botY, halfW;
      if (u <= 0.58) {
        const s = u / 0.58;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.055 + 0.945 * Math.pow(sinS, 1.35);
        const kw = 0.050 + 0.950 * Math.pow(sinS, 1.25);
        topY = 0.235 * kv;
        botY = -0.155 * kv;
        halfW = 0.245 * kw;
      } else {
        const ft = (u - 0.58) / 0.42;
        topY = 0.235 * Math.pow(Math.max(0.08, Math.cos(ft * Math.PI * 0.48)), 0.78) + 0.022 * ft;
        // 상어 특유의 아래턱 단차(subterminal jaw step): ft = 0.25 ~ 0.85 구간에서 가파르게 위로 파고들어 콧등(tipY=0.040) 아래로 쏙 들어감!
        const jawStep = sm01(0.25, 0.85, ft);
        botY = -0.155 * (1 - jawStep) * Math.pow(Math.max(0.05, Math.cos(ft * Math.PI * 0.35)), 0.85) + 0.025 * jawStep;
        halfW = 0.245 * Math.pow(Math.max(0.12, Math.cos(ft * Math.PI * 0.45)), 0.82);
      }
      return {
        z,
        topY,
        botY,
        halfW,
        upperWScale: 0.92,
        lowerWScale: 1.18,
        ridgeLift: 0.018,
        crossExp: 0.88,
        noseCapSpan: 0.035,
        tipY: 0.040
      };
    });

    // 정통 상어 칼날 지느러미 익스트루전 빌더 (creatures.js 야생 상어와 동일한 THREE.Shape + ExtrudeGeometry 방식)
    const buildExtrudedSharkFin = (drawFn, depth = 0.028, plane = 'YZ') => {
      const shape = new THREE.Shape();
      drawFn(shape);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: depth * 0.42,
        bevelSize: depth * 0.38,
        bevelSegments: 3,
        curveSegments: 20
      });
      geo.translate(0, 0, -depth * 0.5);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      let maxDist = 0.001;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        if (vx < minU) minU = vx;
        if (vx > maxU) maxU = vx;
        if (vy < minV) minV = vy;
        if (vy > maxV) maxV = vy;
        const d = Math.hypot(vx, vy);
        if (d > maxDist) maxDist = d;
      }
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const dist01 = Math.min(1, Math.hypot(vx, vy) / maxDist);
        const sm = dist01 * dist01 * (3 - 2 * dist01);
        const taper = Math.max(0.22, 1.04 - sm * 0.82);
        const vz = pos.getZ(i) * taper;
        if (plane === 'YZ') {
          // 2D shape (vx -> z, vy -> y), extrude 두께 vz -> -x (행렬식 +1 유지)
          pos.setXYZ(i, -vz, vy, vx);
        } else if (plane === 'XZ') {
          // 2D shape (vx -> x, vy -> z), extrude 두께 vz -> -y (행렬식 +1 유지)
          pos.setXYZ(i, vx, -vz, vy);
        }
      }
      const spanU = Math.max(0.001, maxU - minU);
      const spanV = Math.max(0.001, maxV - minV);
      if (uv) {
        for (let i = 0; i < pos.count; i++) {
          const zOrX = plane === 'YZ' ? pos.getZ(i) : pos.getX(i);
          const yOrZ = plane === 'YZ' ? pos.getY(i) : pos.getZ(i);
          uv.setXY(i, (zOrX - minU) / spanU, (yOrZ - minV) / spanV);
        }
        uv.needsUpdate = true;
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };

    // 1) 상어 시그니처 제1등지느러미 (우뚝 솟은 삼각-낫 상어 등지느러미)
    geos.sharkDorsalFin = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.20, -0.04);
      sh.quadraticCurveTo(0.06, 0.24, -0.18, 0.46);
      sh.quadraticCurveTo(-0.08, 0.18, -0.20, -0.04);
      sh.closePath();
    }, 0.028, 'YZ');
    geos.sharkDorsalSharp = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.20, -0.04);
      sh.quadraticCurveTo(0.05, 0.27, -0.22, 0.52);
      sh.quadraticCurveTo(-0.09, 0.19, -0.20, -0.04);
      sh.closePath();
    }, 0.028, 'YZ');

    // 2) 상어 보조 제2등지느러미 & 뒷지느러미(Anal Fin) (꼬리자루 앞 앙증맞은 삼각 지느러미)
    geos.sharkSecondDorsal = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.20 * 0.38, -0.04 * 0.38);
      sh.quadraticCurveTo(0.06 * 0.38, 0.24 * 0.38, -0.18 * 0.38, 0.46 * 0.38);
      sh.quadraticCurveTo(-0.08 * 0.38, 0.18 * 0.38, -0.20 * 0.38, -0.04 * 0.38);
      sh.closePath();
    }, 0.018, 'YZ');
    geos.sharkAnalFin = geos.sharkSecondDorsal;

    // 3) 상어 수평 델타 가슴지느러미 (옆으로 시원하게 뻗고 뒤로 젖혀진 상어 날개)
    geos.sharkPectoralFin = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0, 0.12);
      sh.quadraticCurveTo(0.28, 0.10, 0.62, -0.16);
      sh.quadraticCurveTo(0.32, -0.22, 0, -0.10);
      sh.closePath();
    }, 0.024, 'XZ');

    geos.falcateDorsal = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.30,
      width: 0.28,
      thickness: 0.068,
      sweep: -0.09,
      camber: 0.018,
      tipCurl: 0.015,
      zTilt: true
    });
    geos.ribbonDorsal = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.24,
      width: 0.34,
      thickness: 0.058,
      sweep: -0.12,
      camber: 0.024,
      tipCurl: 0.025,
      zTilt: true
    });
    geos.sweptPectoral = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.38,
      width: 0.25,
      thickness: 0.056,
      sweep: -0.12,
      camber: 0.022,
      tipCurl: -0.022,
      zTilt: false
    });

    // 4) 상어 전용 비대칭(Heterocercal) 상어 꼬리지느러미 4종 (윗갈래가 길게 뻗고 결각이 살아있는 진짜 상어 꼬리!)
    geos.sharkTailBasic = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.06, 0.045);
      sh.quadraticCurveTo(-0.16, 0.24, -0.44, 0.44);
      sh.quadraticCurveTo(-0.42, 0.34, -0.35, 0.27);
      sh.quadraticCurveTo(-0.26, 0.16, -0.14, 0.02);
      sh.quadraticCurveTo(-0.21, -0.14, -0.26, -0.28);
      sh.quadraticCurveTo(-0.10, -0.16, 0.06, -0.045);
      sh.closePath();
    }, 0.026, 'YZ');
    geos.sharkTailSharp = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.06, 0.048);
      sh.quadraticCurveTo(-0.18, 0.28, -0.52, 0.50);
      sh.quadraticCurveTo(-0.48, 0.37, -0.40, 0.29);
      sh.quadraticCurveTo(-0.28, 0.16, -0.15, 0.02);
      sh.quadraticCurveTo(-0.24, -0.16, -0.30, -0.32);
      sh.quadraticCurveTo(-0.11, -0.18, 0.06, -0.048);
      sh.closePath();
    }, 0.026, 'YZ');
    geos.sharkTailVeil = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.06, 0.050);
      sh.bezierCurveTo(-0.14, 0.32, -0.38, 0.52, -0.58, 0.48);
      sh.quadraticCurveTo(-0.46, 0.28, -0.22, 0.03);
      sh.quadraticCurveTo(-0.29, -0.16, -0.35, -0.32);
      sh.quadraticCurveTo(-0.14, -0.20, 0.06, -0.050);
      sh.closePath();
    }, 0.024, 'YZ');
    geos.sharkTailHeart = buildExtrudedSharkFin((sh) => {
      sh.moveTo(0.06, 0.048);
      sh.bezierCurveTo(-0.12, 0.34, -0.36, 0.48, -0.42, 0.38);
      sh.bezierCurveTo(-0.46, 0.28, -0.28, 0.12, -0.16, 0.03);
      sh.bezierCurveTo(-0.26, -0.08, -0.34, -0.22, -0.26, -0.29);
      sh.bezierCurveTo(-0.18, -0.34, -0.06, -0.16, 0.06, -0.048);
      sh.closePath();
    }, 0.026, 'YZ');

    // 2) 🛸 만타가오리 (manta) — "하늘 나는 아기 천사 가오리 (타만타 스타일)"
    // 중앙 몸통과 머리가 복숭아/만두처럼 통통하게 볼록 솟아오르고, 양옆 날개 끝은 둥글고 우아하게 들린 천사 날개 곡면!
    const buildMantaWingBodyGeo = () => {
      const halfSpan = 0.96;
      const w1X = 0.24;
      const w2StepX = 0.34;
      const xSegs = 46;
      const cSegs = 24;
      const ringCnt = xSegs + 1;
      const vCnt = ringCnt * cSegs;
      const positions = new Float32Array(vCnt * 3);
      const uvs = new Float32Array(vCnt * 2);
      const skinIndices = new Uint16Array(vCnt * 4);
      const skinWeights = new Float32Array(vCnt * 4);

      const zMinTex = -0.54;
      const zMaxTex = 0.50;

      for (let ix = 0; ix <= xSegs; ix++) {
        const lin = (ix / xSegs) * 2 - 1;
        const s = 0.78 * lin + 0.22 * Math.sin(lin * Math.PI * 0.5);
        const a = Math.abs(s);
        const x = s * halfSpan;

        // 앞전(zFront): 중앙 얼굴이 동글동글하게 앞으로 나와 있고 날개 끝으로 부드럽게 이어짐
        const zFront = 0.48 * Math.pow(Math.max(0.05, 1 - Math.pow(a, 1.38)), 0.72) - 0.14 * Math.pow(a, 1.6);
        const zBack = -0.52 + 0.36 * Math.pow(a, 0.82);

        const tipRound = a > 0.88 ? Math.sqrt(Math.max(0.015, 1 - Math.pow((a - 0.88) / 0.12, 2))) : 1.0;
        const midZ = 0.5 * (zFront + zBack);
        const halfChord = Math.max(0.018, 0.5 * (zFront - zBack) * (0.48 + 0.52 * tipRound));

        // 중앙 몸통·머리가 만두/복숭아처럼 통통하게 부풀어 오른 타만타(Mantyke) 비율!
        const mochiCoreBump = 0.145 * Math.exp(-a * a * 5.2);
        const wingThick = 0.068 * Math.pow(Math.max(0.10, 1 - a * 0.82), 1.05);
        const spanThick = (mochiCoreBump + wingThick) * tipRound;
        // 양옆 천사 날개가 끝으로 갈수록 살짝 위로 들리는 우아한 디헤드럴 곡률
        const angelWingLift = 0.085 * Math.pow(a, 1.45);

        let bi0 = 0, bi1 = 0, bw0 = 1.0, bw1 = 0.0;
        const w1Norm = w1X / halfSpan;
        const w2Norm = (w1X + w2StepX) / halfSpan;
        if (a > 0.15 && a <= w2Norm) {
          const blend = smooth01(0.15, w2Norm, a);
          bi0 = 0;
          bi1 = s < 0 ? 1 : 3;
          bw0 = 1.0 - blend;
          bw1 = blend;
        } else if (a > w2Norm) {
          const blend = smooth01(w2Norm, 0.92, a);
          bi0 = s < 0 ? 1 : 3;
          bi1 = s < 0 ? 2 : 4;
          bw0 = 1.0 - blend;
          bw1 = blend;
        }

        for (let ic = 0; ic < cSegs; ic++) {
          const th = (ic / cSegs) * Math.PI * 2;
          const sz = Math.cos(th); // +1 앞전(코끝), -1 뒷전(꼬리)
          const sy = Math.sin(th); // +1 등면, -1 배면
          const chordFrac = 0.5 * (1 - sz);
          const foilEnv = Math.sin(Math.min(1, Math.max(0.05, chordFrac * 0.88 + 0.08)) * Math.PI * 0.86);
          const bellySoft = sy < 0 ? 0.82 : 1.06;

          const vz = midZ + sz * halfChord;
          const vy = angelWingLift + sy * spanThick * (0.38 + 0.62 * foilEnv) * bellySoft;

          const idx = ix * cSegs + ic;
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = vy;
          positions[idx * 3 + 2] = vz;

          const xNorm = Math.max(-1, Math.min(1, x / halfSpan));
          const uTex = Math.max(0.02, Math.min(0.98, 0.50 + 0.48 * xNorm));
          const zTex = Math.max(0.02, Math.min(0.98, (vz - zMinTex) / (zMaxTex - zMinTex)));
          // 등면(sy >= -1e-5)은 좌우 날개폭(u=0.02~0.98) + 앞뒤(v=0.52~0.98, 캔버스 상단 y=0~0.48h) Top-Down 매핑!
          // 배면(sy < -1e-5)은 캔버스 하단 우유빛 아기 배 영역(v=0.04~0.36) 매핑!
          const vTex = (sy >= -1e-5)
            ? (0.52 + 0.46 * zTex)
            : (0.04 + 0.32 * zTex);
          uvs[idx * 2] = uTex;
          uvs[idx * 2 + 1] = vTex;

          skinIndices[idx * 4] = bi0;
          skinIndices[idx * 4 + 1] = bi1;
          skinIndices[idx * 4 + 2] = 0;
          skinIndices[idx * 4 + 3] = 0;
          skinWeights[idx * 4] = bw0;
          skinWeights[idx * 4 + 1] = bw1;
          skinWeights[idx * 4 + 2] = 0;
          skinWeights[idx * 4 + 3] = 0;
        }
      }

      const indices = [];
      for (let ix = 0; ix < xSegs; ix++) {
        for (let ic = 0; ic < cSegs; ic++) {
          const icN = (ic + 1) % cSegs;
          const a = ix * cSegs + ic;
          const b = (ix + 1) * cSegs + ic;
          const c = (ix + 1) * cSegs + icN;
          const d = ix * cSegs + icN;
          indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      geo.computeVertexNormals();
      geo.userData = { halfSpan, w1X, w2StepX };
      return geo;
    };

    // 만타 머리 앞쪽의 앙증맞은 아기 토끼 귀 / 타만타 안테나 모양 두각(Horn)
    const buildMantaBunnyAntennaGeo = (side = 1) => {
      return taperedCurveGeo([
        [side * 0.125, 0.085, 0.34],
        [side * 0.148, 0.145, 0.41],
        [side * 0.162, 0.195, 0.45],
        [side * 0.155, 0.228, 0.46]
      ], 0.044, 0.034, 18, 14, true);
    };

    geos.mantaWingBodyGeo = buildMantaWingBodyGeo();
    geos.mantaHornGeoR = buildMantaBunnyAntennaGeo(1);
    geos.mantaHornGeoL = buildMantaBunnyAntennaGeo(-1);
    geos.mantaWhipTailGeo = taperedCurveGeo([
      [0, 0.0, -0.46],
      [0, -0.005, -0.66],
      [0, 0.004, -0.84],
      [0, 0.012, -0.98]
    ], 0.032, 0.012, 18, 10, true);

    // 3) 🦭 아기 하프물범 (seal) — 메인 해변 물범(creatures.js pinnipedBody / sealionForeFlipper / pinnipedHindFlipper / sealionWhiskerGeo)의 검증된 조형 차용 + 더 통통한 '찹쌀떡 모찌 아기 하프물범' 튜닝!
    const mirrorGeoX = (srcGeo) => {
      const g = srcGeo.clone();
      if (g.attributes && g.attributes.position) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          p.setX(i, -p.getX(i));
        }
        p.needsUpdate = true;
      }
      if (g.index) {
        const idx = g.index.array;
        for (let i = 0; i + 2 < idx.length; i += 3) {
          const tmp = idx[i + 1];
          idx[i + 1] = idx[i + 2];
          idx[i + 2] = tmp;
        }
        g.index.needsUpdate = true;
      }
      if (g.computeVertexNormals) g.computeVertexNormals();
      return g;
    };

    const extrudeFinGeo = (drawShapeFn, depth = 0.024, plane = 'xz') => {
      if (!THREE.Shape || !THREE.ExtrudeGeometry) {
        return new THREE.SphereGeometry(0.25, 12, 10);
      }
      const sh = new THREE.Shape();
      drawShapeFn(sh);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: false,
        steps: 1,
        curveSegments: 12
      });
      if (geo.translate) {
        geo.translate(0, 0, -depth * 0.5);
        if (plane === 'yz') {
          geo.rotateY(-Math.PI / 2);
        } else if (plane === 'xz') {
          geo.rotateX(Math.PI / 2);
        }
      }
      if (geo.computeVertexNormals) geo.computeVertexNormals();
      return geo;
    };

    // 포동포동 찹쌀떡 모찌 몸통 + 동그란 아기 물범 두상과 앙증맞은 강아지 코 주둥이가 자연스럽게 이어진 3-Bone 스키닝 일체형 몸통!
    geos.sealBody = loftCetaceanGeo(42, 28, (u, sm01) => {
      const z = -0.72 + 1.34 * u; // z: -0.72(꼬리자루) ~ +0.62(도톰한 주둥이 코끝)
      let topY, botY, halfW;
      if (u <= 0.58) {
        const s = u / 0.58;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const env = 0.26 + 0.74 * Math.pow(sinS, 0.80);
        // 메인 해변 물범보다 이마·볼·아랫배를 약 14% 더 동글동글하고 통통하게 부풀린 찹쌀떡 실루엣!
        topY = 0.292 * env - (1 - s) * 0.018;
        botY = -0.276 * env - (1 - s) * 0.018;
        halfW = 0.308 * (0.30 + 0.70 * Math.pow(sinS, 0.88));
      } else {
        const ft = (u - 0.58) / 0.42;
        const lift = sm01(0.05, 0.54, ft) * 0.072;
        const crown = Math.exp(-Math.pow((ft - 0.44) / 0.28, 2)) * 0.068;
        const snoutB = sm01(0.62, 0.88, ft);
        topY = (0.292 * (1 - ft * 0.20) + lift + crown) * (1 - snoutB) + (0.236 - Math.max(0, ft - 0.68) * 0.034) * snoutB;
        botY = (-0.276 * (1 - sm01(0.0, 0.58, ft) * 0.76) + lift * 0.54) * (1 - snoutB) + (0.036 + Math.max(0, ft - 0.68) * 0.022) * snoutB;
        const headW = 0.308 * (1 - sm01(0.0, 0.50, ft) * 0.22);
        const muzzleW = 0.156 - Math.max(0, ft - 0.66) * 0.026;
        halfW = headW * (1 - snoutB) + muzzleW * snoutB;
      }
      return { z, topY, botY, halfW, crossExp: 0.92, noseCapSpan: 0.18 };
    });
    geos.sunfishBody = geos.sealBody;

    // 아기 물범 앞물갈퀴(Fore Flippers) & 몸통 어깨 슬리브 (creatures.js sealionForeFlipper / sealionShoulderGeo 차용)
    geos.sealForeFlipperR = (() => {
      const geo = sculptSphereBodyGeo(34, 20, (x, y, z) => {
        const u = Math.max(0, Math.min(1, x + 0.5)); // 0(몸통 안쪽 어깨 뿌리) -> 1(물갈퀴 끝단)
        const theta = Math.atan2(y, z);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const cx = -0.055 + u * 0.425; // -0.055 ~ +0.37 (아기 물범답게 통통하고 아담한 길이)
        const cy = 0.042 - Math.pow(u, 1.15) * 0.168;
        const cz = 0.018 - Math.pow(u, 1.45) * 0.185;

        const rootBlend = Math.pow(1 - u, 1.6);
        const tipTaper = 1 - Math.pow(Math.max(0, (u - 0.70) / 0.30), 1.60) * 0.68;
        const chordHalf = (0.074 * rootBlend + 0.124 * (1 - rootBlend * 0.38)) * tipTaper;
        const thickHalf = (0.048 * rootBlend + 0.020) * (1 - u * 0.46);

        const trailingScallop = (cosT < -0.25 && u > 0.35 && u < 0.95)
          ? Math.sin(u * Math.PI * 5.0) * 0.011 * (-cosT)
          : 0;

        const localZ = cosT * chordHalf + trailingScallop;
        const localY = sinT * thickHalf;
        const bank = -0.44 * Math.min(1, u * 1.25);
        const cosB = Math.cos(bank);
        const sinB = Math.sin(bank);
        const wx = cx - localY * sinB;
        const wy = cy + localY * cosB;
        const wz = cz + localZ;
        return [wx, wy, wz];
      }, 'side');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, (vx + 0.055) / 0.425));
          uvs[i * 2 + 1] = Math.max(0.02, Math.min(0.98, 0.5 + vz * 1.8));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    geos.sealForeFlipperL = mirrorGeoX(geos.sealForeFlipperR);

    geos.sealShoulderR = taperedCurveGeo([
      [-0.045, 0.042, 0.010],
      [0.015, 0.008, 0.014],
      [0.082, -0.032, -0.006]
    ], 0.062, 0.046, 10, 10, true);
    geos.sealShoulderL = mirrorGeoX(geos.sealShoulderR);

    // 아기 물범 뒷물갈퀴(Hind Flippers, creatures.js pinnipedHindFlipper 차용 — 3발가락 물결 주름)
    geos.sealHindFlipperR = (() => {
      const geo = extrudeFinGeo(sh => {
        sh.moveTo(-0.035, 0.12);
        sh.lineTo(0.035, 0.12);
        sh.bezierCurveTo(0.10, -0.02, 0.21, -0.19, 0.24, -0.35);
        sh.quadraticCurveTo(0.19, -0.40, 0.15, -0.34);
        sh.quadraticCurveTo(0.11, -0.41, 0.075, -0.35);
        sh.quadraticCurveTo(0.035, -0.41, 0.00, -0.34);
        sh.quadraticCurveTo(-0.04, -0.38, -0.055, -0.31);
        sh.quadraticCurveTo(-0.045, -0.12, -0.035, 0.12);
        sh.closePath();
      }, 0.026, 'xz');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, (0.12 - vz) / 0.53));
          uvs[i * 2 + 1] = 0.5;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    geos.sealHindFlipperL = mirrorGeoX(geos.sealHindFlipperR);

    // 아기 물범 주둥이 양옆 하얀 감각 수염 3가닥용 지오메트리 (creatures.js sealionWhiskerGeo 차용)
    geos.sealWhiskerR = taperedCurveGeo([
      [0, 0, 0],
      [0.048, -0.007, -0.011],
      [0.096, -0.022, -0.034],
      [0.136, -0.042, -0.064]
    ], 0.0038, 0.0010, 8, 6, true);
    geos.sealWhiskerL = mirrorGeoX(geos.sealWhiskerR);

    // 4) 🐡 가시 복어 (puffer) — "별사탕 모찌 풍선 복어" (완전한 동글동글 찹쌀떡 풍선 체형 + 볼록한 우유빛 앞배)
    geos.pufferBody = sculptSphereBodyGeo(40, 32, (x, y, z) => {
      const t = z * 2;
      const tailTaper = 0.5 * (1 - Math.tanh((t + 0.64) * 4.5));
      const peduncle = 1.0 - 0.32 * tailTaper;
      const mochiCheek = 1.0 + 0.16 * Math.exp(-Math.pow((t - 0.14) / 0.58, 2));
      const tummyPuff = (y < 0)
        ? -0.058 * Math.sin(Math.min(1, Math.abs(y) * 2) * Math.PI * 0.5) * Math.exp(-Math.pow((t - 0.08) / 0.68, 2))
        : 0;
      return [
        x * 0.92 * peduncle * mochiCheek,
        y * 0.88 * peduncle + tummyPuff,
        z * 0.96
      ];
    }, 'side');

    // 복어 전용 끝이 동글동글한 원뿔형 파스텔 별사탕 콘(Star-candy Cone)
    geos.konpeitoConeGeo = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.072,
      width: 0.068,
      thickness: 0.068,
      sweep: 0.0,
      camber: 0.0,
      tipCurl: 0.0,
      zTilt: true
    });

    // 통통하고 동그란 부채 모양 젤리 지느러미 (복어·개복치 볼 옆 귀 지느러미 및 기본 꼬리)
    geos.fanTailFin = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.28,
      width: 0.34,
      thickness: 0.052,
      sweep: 0.0,
      camber: 0.018,
      tipCurl: 0.015,
      zTilt: true
    });
    geos.roundEarFinGeo = this.createJellyFinGeo({
      mode: 'butterfly',
      length: 0.20,
      width: 0.20,
      thickness: 0.046,
      sweep: -0.04,
      camber: 0.020,
      tipCurl: 0.015,
      zTilt: false
    });

    // 개복치 뒤쪽 클라부스(Clavus) 전용 물결 프릴 지느러미 4종 (일반 물고기 갈래 꼬리 대신 개복치 고유의 수직 물결 레이스 꼬리!)
    geos.sunfishClavusBasic = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.18,
      width: 0.56,
      thickness: 0.056,
      camber: 0.016,
      embedRatio: 0.22
    });
    geos.sunfishClavusSharp = this.createJellyFinGeo({
      mode: 'crescent',
      length: 0.24,
      width: 0.62,
      thickness: 0.058,
      camber: 0.022,
      embedRatio: 0.22
    });
    geos.sunfishClavusVeil = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.30,
      width: 0.68,
      thickness: 0.052,
      camber: 0.028,
      embedRatio: 0.22
    });
    geos.sunfishClavusHeart = this.createJellyFinGeo({
      mode: 'heart',
      length: 0.25,
      width: 0.60,
      thickness: 0.064,
      camber: 0.022,
      embedRatio: 0.22
    });

    // 5) 🐢 아기 바다거북 (turtle) — '니모를 찾아서'의 아기 거북 스쿼트(Squirt) 스타일!
    // 동글동글 볼록한 육각 갑판 돔 등껍질(turtleCarapaceGeo) + 포근한 크림 배딱지(turtlePlastronGeo) +
    // 등껍질 앞쪽에서 쏙 나온 큼직하고 귀여운 2등신 아기 거북 머리(turtleHeadGeo) +
    // 진짜 바다거북처럼 수평(X-Z 평면)으로 두툼하게 뻗은 3D 패들 앞발(buildTurtlePaddleFlipperGeo) & 둥근 물갈퀴 뒷발 + 짤막하고 통통한 원뿔형 거북 꼬리!
    const buildTurtleCarapaceGeo = () => {
      const geo = sculptSphereBodyGeo(44, 32, (x, y, z) => {
        const rHoriz = Math.hypot(x, z) * 2.0;
        const rimMask = Math.exp(-Math.pow((rHoriz - 0.92) / 0.18, 2));
        const ang = Math.atan2(x, z);
        // 등껍질 테두리를 따라 동글동글하게 이어지는 귀여운 거북 갑판 스캘럽(Scute Rim) 굴곡
        const scuteWave = Math.cos(ang * 10.0) * 0.016 * rimMask;
        const rearTaper = z < 0 ? (1.0 - 0.15 * Math.pow(Math.abs(z * 2), 1.32)) : (1.0 - 0.05 * Math.pow(z * 2, 1.6));
        const nx = (x * 0.86 * rearTaper) * (1.0 + scuteWave);
        const nz = (z * 0.94 - 0.06) * (1.0 + scuteWave);
        let ny;
        if (y >= 0) {
          // 볼록하고 매끈한 하트형 돔 등껍질 + 테두리 브림(Brim) 플레어
          ny = Math.pow(y * 2.0, 0.82) * 0.27 + 0.025 * rimMask - 0.01;
        } else {
          // 등껍질 아랫단은 배딱지와 빈틈없이 맞물리도록 안쪽으로 부드럽게 말려 들어감
          ny = y * 2.0 * 0.055 - 0.01;
        }
        return [nx, ny, nz];
      }, 'top');

      // 등껍질 상면 전체에 육각 거북 갑판 & 커스텀 무늬(캔버스 상~중단 v: 0.36 ~ 0.96)가 선명하게 맺히도록 Top-Down UV 매핑!
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      if (pos && uv) {
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          const uCoord = Math.max(0.03, Math.min(0.97, 0.5 + vx / 0.90));
          const vCoord = Math.max(0.35, Math.min(0.97, 0.36 + ((vz + 0.54) / 0.96) * 0.60));
          uv.setXY(i, uCoord, vCoord);
        }
        uv.needsUpdate = true;
      }
      return geo;
    };
    geos.turtleCarapaceGeo = buildTurtleCarapaceGeo();

    const buildTurtlePlastronGeo = () => {
      const geo = sculptSphereBodyGeo(32, 24, (x, y, z) => {
        const rearTaper = z < 0 ? (1.0 - 0.16 * Math.pow(Math.abs(z * 2), 1.3)) : 1.0;
        const nx = x * 0.72 * rearTaper;
        const nz = z * 0.80 - 0.06;
        const ny = y >= 0 ? (y * 2.0 * 0.04) : (y * 2.0 * 0.135 - 0.01);
        return [nx, ny, nz];
      }, 'top');
      const uv = geo.attributes.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, 0.5, 0.08); // 캔버스 하단 포근한 크림빛 배딱지 컬러 영역
        }
        uv.needsUpdate = true;
      }
      return geo;
    };
    geos.turtlePlastronGeo = buildTurtlePlastronGeo();

    // 등껍질 앞쪽에서 쏙 내민 동글동글 2등신 아기 바다거북 머리 & 목 (스쿼트 스타일 둥근 이마와 볼살!)
    const buildTurtleHeadGeo = () => {
      const geo = loftCetaceanGeo(34, 28, (u, sm01) => {
        const z = 0.12 + 0.50 * u; // z: +0.12(등껍질 안쪽 목 뿌리) ~ +0.62(동그란 아기 거북 코끝)
        const headBulge = Math.sin(Math.min(1, Math.max(0, (u - 0.10) / 0.90)) * Math.PI * 0.88);
        const neckBridge = 1.0 - 0.24 * Math.exp(-Math.pow((u - 0.16) / 0.16, 2));
        const liftY = 0.042 * sm01(0.08, 0.74, u);
        const topY = liftY + (0.108 + 0.078 * headBulge) * neckBridge;
        const botY = liftY - (0.082 + 0.052 * headBulge) * neckBridge;
        const halfW = (0.114 + 0.076 * headBulge) * neckBridge;
        return {
          z,
          topY,
          botY,
          halfW,
          upperWScale: 0.98,
          lowerWScale: 1.10,
          crossExp: 0.88,
          noseCapSpan: 0.26
        };
      });
      // 머리에는 등껍질 육각 갑판 무늬가 묻어나지 않도록 깨끗한 거북 피부 그라데이션 영역(v: 0.45 ~ 0.96)으로 UV 매핑!
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      if (pos && uv) {
        for (let i = 0; i < pos.count; i++) {
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          const uCoord = Math.max(0.05, Math.min(0.95, (vz - 0.12) / 0.50));
          const vCoord = Math.max(0.46, Math.min(0.96, 0.52 + ((vy + 0.10) / 0.30) * 0.42));
          uv.setXY(i, uCoord, vCoord);
        }
        uv.needsUpdate = true;
      }
      return geo;
    };
    geos.turtleHeadGeo = buildTurtleHeadGeo();

    // 진짜 바다거북처럼 수평(X-Z 평면)으로 뻗어 나가는 두툼한 3D 유선형 패들 지느러미발(Hydrofoil Paddle Flipper) 생성기!
    // (기존 물고기 지느러미처럼 수직 Y-Z 평면에 세워진 반투명 아가미 형태가 아니라, 어깨에서 좌우 ±X 수평 방향으로 날개처럼 뻗고 앞전(+Z)이 도톰한 진짜 거북이 패들 팔!)
    const buildTurtlePaddleFlipperGeo = (opts = {}) => {
      const length = opts.length || 0.46;       // 어깨에서 바깥쪽(+X)으로 뻗는 패들 날개 길이
      const width = opts.width || 0.25;         // 앞전(+Z)에서 뒷전(-Z)까지의 패들 폭(Chord)
      const thickness = opts.thickness || 0.068;// 상하(Y) 볼록한 모찌 패들 두께
      const sweep = opts.sweep !== undefined ? opts.sweep : -0.10;
      const archY = opts.archY !== undefined ? opts.archY : 0.022;
      const tipDroop = opts.tipDroop !== undefined ? opts.tipDroop : -0.024;
      const mode = opts.mode || 'basic';        // 'basic' | 'sharp' | 'veil' | 'heart' | 'hind'
      const embedRatio = opts.embedRatio !== undefined ? opts.embedRatio : 0.20;

      const uSegs = 22;
      const vSegs = 16;
      const ringCols = vSegs * 2;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs; // 0: 어깨 뿌리(등껍질 안쪽 매립) ~ 1: 패들 끝단(+X)
        const spanU = (u - embedRatio) / (1.0 - embedRatio);
        const clampedU = Math.max(0, Math.min(1, spanU));
        const x = (u * (1.0 + embedRatio) - embedRatio) * length;

        // 어종·모드별 앞전(leadZ) / 뒷전(trailZ) 수평 프로파일 계산
        let chordScale = Math.sin(Math.pow(u, 0.62) * Math.PI * 0.94);
        let sweepOffset = sweep * Math.pow(clampedU, 1.25);
        let extraTrailScallop = 0;

        if (mode === 'sharp') {
          // 날렵 날개발: 매끈하고 길게 뻗으며 끝이 유선형으로 샤프하게 모아지는 바다거북 윙 패들
          chordScale = Math.sin(Math.pow(u, 0.55) * Math.PI * 0.97) * (1.0 - 0.18 * Math.pow(clampedU, 1.6));
          sweepOffset = sweep * Math.pow(clampedU, 1.35);
        } else if (mode === 'veil') {
          // 물결 패들: 뒷전 가장자리가 산호 물결처럼 우아하게 물결치는 패들
          chordScale = Math.sin(Math.pow(u, 0.58) * Math.PI * 0.93);
          extraTrailScallop = Math.sin(clampedU * Math.PI * 3.5) * 0.026 * Math.sin(clampedU * Math.PI);
        } else if (mode === 'heart') {
          // 하트 패들: 패들 바깥쪽 끝단(clampedU: 0.35~1.0)이 통통하고 사랑스러운 하트 두 갈래 로브(Heart Lobe)로 벌어짐!
          const heartLobe = Math.sin(Math.max(0, (clampedU - 0.22) / 0.78) * Math.PI);
          chordScale = Math.sin(Math.pow(u, 0.58) * Math.PI * 0.92) + 0.34 * heartLobe;
        } else if (mode === 'hind') {
          // 뒷발(Hind Flipper): 아기 거북 특유의 동글동글하고 납작한 물갈퀴 발 모양
          chordScale = Math.sin(Math.pow(u, 0.52) * Math.PI * 0.90);
        }

        const rootChord = width * 0.52 * (1.0 - clampedU * 0.55);
        const halfChord = Math.max(0.012, (width * 0.54 * chordScale) + rootChord * 0.35);
        let leadZ = halfChord * 0.58 + sweepOffset;
        let trailZ = -halfChord * 0.62 + sweepOffset - extraTrailScallop;

        if (mode === 'heart' && clampedU > 0.68) {
          // 하트 패들 끝단 중앙 오목한 하트 골(Heart Notch) 표현
          const notchT = (clampedU - 0.68) / 0.32;
          const notchDepth = Math.sin(notchT * Math.PI) * 0.032;
          leadZ -= notchDepth * 0.35;
          trailZ += notchDepth * 0.35;
        }

        const spanThick = thickness * (1.0 - 0.58 * Math.pow(u, 1.35)) * (u === 1 ? 0.08 : 1.0);
        const centerLiftY = Math.sin(clampedU * Math.PI) * archY + Math.pow(clampedU, 1.8) * tipDroop;

        for (let iv = 0; iv < ringCols; iv++) {
          const isUpper = iv <= vSegs;
          const vNorm = isUpper ? (iv / vSegs) : ((ringCols - iv) / vSegs); // 0: 앞전(+Z) ~ 1: 뒷전(-Z)
          const z = leadZ * (1.0 - vNorm) + trailZ * vNorm;

          // 바다거북 패들은 앞전(vNorm ≈ 0.22)이 도톰하고 뒷전(vNorm → 1)으로 갈수록 매끄럽게 얇아지는 에어포일(Hydrofoil) 단면!
          const foilProfile = Math.pow(Math.sin(vNorm * Math.PI), 0.72) * (1.18 - 0.36 * vNorm);
          const halfH = 0.5 * spanThick * foilProfile;
          const y = centerLiftY + (isUpper ? halfH : -halfH * 0.82);

          positions.push(x, y, z);
          // UV: u는 어깨→끝단, v는 앞전(0.18, 비늘 패치 영역)→뒷전(0.88, 부드러운 피부 영역)
          uvs.push(clampedU, 0.18 + vNorm * 0.72);
        }
      }

      for (let iu = 0; iu < uSegs; iu++) {
        const rowA = iu * ringCols;
        const rowB = (iu + 1) * ringCols;
        for (let iv = 0; iv < ringCols; iv++) {
          const nextIv = (iv + 1) % ringCols;
          const a = rowA + iv;
          const b = rowA + nextIv;
          const c = rowB + nextIv;
          const d = rowB + iv;
          indices.push(a, d, c, a, c, b);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    // 바다거북 전용 수평 3D 패들 앞발 4종 (finShape: basic / sharp / veil / heart 맞춤 변화!)
    geos.turtleFlipperBasic = buildTurtlePaddleFlipperGeo({
      mode: 'basic',
      length: 0.46,
      width: 0.26,
      thickness: 0.068,
      sweep: -0.10,
      archY: 0.022,
      tipDroop: -0.024
    });
    geos.turtleFlipperSharp = buildTurtlePaddleFlipperGeo({
      mode: 'sharp',
      length: 0.56,
      width: 0.24,
      thickness: 0.064,
      sweep: -0.20,
      archY: 0.026,
      tipDroop: -0.030
    });
    geos.turtleFlipperVeil = buildTurtlePaddleFlipperGeo({
      mode: 'veil',
      length: 0.50,
      width: 0.29,
      thickness: 0.066,
      sweep: -0.12,
      archY: 0.024,
      tipDroop: -0.020
    });
    geos.turtleFlipperHeart = buildTurtlePaddleFlipperGeo({
      mode: 'heart',
      length: 0.48,
      width: 0.31,
      thickness: 0.072,
      sweep: -0.06,
      archY: 0.024,
      tipDroop: -0.018
    });

    // 바다거북 뒷발(동글동글 물갈퀴 패들) & 짤막하고 통통한 진짜 거북 꼬리!
    geos.turtleHindFlipperGeo = buildTurtlePaddleFlipperGeo({
      mode: 'hind',
      length: 0.26,
      width: 0.19,
      thickness: 0.054,
      sweep: -0.12,
      archY: 0.012,
      tipDroop: -0.014
    });
    geos.turtleTailGeo = taperedCurveGeo([
      [0, -0.010, -0.34],
      [0, -0.012, -0.48],
      [0, 0.005, -0.62],
      [0, 0.028, -0.74]
    ], 0.078, 0.024, 16, 12, true);

    // 커스텀 꼬리지느러미 4종(basic / sharp / veil / heart) — 옆모습 실루엣이 한눈에 확연히 구분되는 4가지 입체 조형!
    // 1) basic: 갈라짐 없이 동글동글하고 통통한 반원형 부채꼴(Round Fan) 꼬리
    geos.customTailBasic = this.createJellyFinGeo({
      mode: 'round_fan',
      length: 0.32,
      width: 0.42,
      thickness: 0.068,
      camber: 0.020,
      uSegs: 28,
      vSegs: 36
    });
    // 2) sharp: 중앙이 깊숙이 V자로 파이고 위·아래 두 갈래가 날렵하게 뻗은 제비갈래(Forked / Swallowtail) 꼬리
    geos.customTailSharp = this.createJellyFinGeo({
      mode: 'fork_sharp',
      length: 0.46,
      width: 0.56,
      thickness: 0.066,
      camber: 0.024,
      uSegs: 28,
      vSegs: 36
    });
    // 3) veil: 5갈래 물결 스캘럽 주름으로 풍성하게 펼쳐지는 천사 날개 레이스 베일(Ruffled Angel Veil) 꼬리
    geos.customTailVeil = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.54,
      width: 0.70,
      thickness: 0.054,
      camber: 0.032,
      uSegs: 30,
      vSegs: 44
    });
    // 4) heart: 뿌리는 뾰족하고 뒤쪽은 봉긋한 두 개의 반원 로브와 선명한 하트 골이 파인 100% 하트(♥) 꼬리
    geos.customTailHeart = this.createJellyFinGeo({
      mode: 'heart',
      length: 0.44,
      width: 0.58,
      thickness: 0.074,
      camber: 0.026,
      uSegs: 30,
      vSegs: 40
    });
    geos.sharkTailFin = geos.sharkTailSharp;

    // ── [4] 성장 단계별(2단계 청년 · 3단계 성체) 실제 진화 파츠 전용 3D 지오메트리 ──
    // 청년기(stage 2) 보조 요정 날개 핀(Secondary Winglet)
    geos.youthWingletFinGeo = this.createJellyFinGeo({
      mode: 'butterfly',
      length: 0.24,
      width: 0.20,
      thickness: 0.042,
      sweep: -0.08,
      camber: 0.024,
      tipCurl: 0.025,
      zTilt: false,
      embedRatio: 0.20
    });
    // 성체(stage 3) 듀얼 레이어 반투명 실크 베일 지느러미(Dual-layer Translucent Veil Fin)
    geos.adultVeilFinGeo = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.42,
      width: 0.52,
      thickness: 0.038,
      camber: 0.034
    });
    // 성체(stage 3) 꼬리 양끝에서 우아하게 흩날리는 트윈 리본 스트리머(Twin Tail Streamers)
    geos.adultTailStreamerGeo = this.createJellyFinGeo({
      mode: 'ribbon',
      length: 0.56,
      width: 0.095,
      thickness: 0.032,
      sweep: -0.06,
      camber: 0.038,
      tipCurl: 0.045,
      zTilt: true
    });
    // 성체(stage 3) 정수리/등 라인 로얄 크라운 엠블럼 핀(Royal Crown Crest)
    geos.royalCrownCrestGeo = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.18,
      width: 0.14,
      thickness: 0.048,
      sweep: -0.05,
      camber: 0.020,
      tipCurl: 0.025,
      zTilt: true,
      embedRatio: 0.22
    });

    // 하트 오라용 3D 통통 미니 하트 지오메트리 및 거북이 꼬리 끝 4종 미니 핀 지오메트리
    geos.miniHeartGeo = this.createJellyFinGeo({
      mode: 'heart',
      length: 0.055,
      width: 0.065,
      thickness: 0.028,
      camber: 0.008,
      noRootEmbed: true
    });
    geos.miniBasicTailGeo = this.createJellyFinGeo({
      mode: 'round_fan',
      length: 0.054,
      width: 0.062,
      thickness: 0.026,
      camber: 0.008,
      noRootEmbed: true
    });
    geos.miniSharpTailGeo = this.createJellyFinGeo({
      mode: 'fork_sharp',
      length: 0.062,
      width: 0.070,
      thickness: 0.026,
      camber: 0.008,
      noRootEmbed: true
    });
    geos.miniVeilTailGeo = this.createJellyFinGeo({
      mode: 'veil',
      length: 0.060,
      width: 0.074,
      thickness: 0.024,
      camber: 0.010,
      noRootEmbed: true
    });

    // ── 5종 개체별 전용 스페셜 장식 & 각성 오라 전용 3D 지오메트리 ──
    // 하프물범 달님 잠옷모자(moon_cap) 전용 뒤로 포근히 젖혀진 고깔 & 초승달 참
    geos.moonNightcapConeGeo = taperedCurveGeo([
      [0.0, 0.008, 0.0],
      [0.012, 0.072, -0.024],
      [0.042, 0.126, -0.068],
      [0.088, 0.138, -0.115],
      [0.128, 0.098, -0.145]
    ], 0.138, 0.016, 18, 14, true);

    geos.crescentMoonCharmGeo = taperedCurveGeo([
      [0.022, 0.036, 0.0],
      [-0.014, 0.022, 0.0],
      [-0.026, 0.0, 0.0],
      [-0.014, -0.022, 0.0],
      [0.022, -0.036, 0.0]
    ], 0.006, 0.006, 14, 10, true);

    // 바다거북 산호섬(coral_island) 전용 산호 가지 & 야자 잎사귀
    geos.coralBranchGeo = taperedCurveGeo([
      [0, 0, 0],
      [0.012, 0.048, 0.008],
      [-0.008, 0.095, -0.006],
      [0.006, 0.132, 0.004]
    ], 0.022, 0.012, 12, 8, true);

    geos.palmFrondGeo = taperedCurveGeo([
      [0, 0, 0],
      [0.035, 0.022, 0],
      [0.078, 0.008, 0],
      [0.115, -0.024, 0]
    ], 0.020, 0.004, 10, 8, true);

    // 1) 상어 각성 오라(abyss_storm): 아담하고 정교한 3D 지그재그 번개 칼날 & 나선 회오리 물보라 리본
    geos.lightningBoltGeo = taperedCurveGeo([
      [0.0, 0.11, 0.0],
      [0.028, 0.038, 0.010],
      [-0.024, 0.012, -0.008],
      [0.026, -0.050, 0.009],
      [-0.012, -0.11, 0.0]
    ], 0.016, 0.004, 16, 6, true);

    const stormPts = [];
    for (let s = 0; s <= 24; s++) {
      const u = s / 24;
      const ang = u * Math.PI * 3.2;
      const r = 0.26 + u * 0.20;
      stormPts.push([Math.cos(ang) * r, Math.sin(ang) * r * 0.78, 0.32 - u * 1.36]);
    }
    geos.stormVortexRibbonGeo = taperedCurveGeo(stormPts, 0.016, 0.003, 28, 8, true);

    // 2) 만타 각성 오라(aurora_wings): 양 날개 끝에서 휘날리는 슬림한 오로라 빛줄기 리본 & 십자 별결정 스핀들
    geos.auroraWingStreamerGeo = taperedCurveGeo([
      [0.0, 0.0, 0.06],
      [0.024, 0.03, -0.16],
      [-0.03, -0.024, -0.42],
      [0.03, 0.024, -0.68],
      [-0.016, -0.016, -0.94]
    ], 0.018, 0.003, 22, 8, true);

    geos.starburstSpindleGeo = new THREE.OctahedronGeometry(1, 0);

    // 3) 개복치 각성 오라(sun_prism): 아담한 육각 크리스탈 프리즘 보석
    geos.hexPrismGemGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.018, 6);

    // 5) 바다거북 각성 오라(emerald_bloom): 입체 산호 꽃잎 & 에메랄드 나뭇잎 결정
    geos.coralFlowerPetalGeo = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.068,
      width: 0.054,
      thickness: 0.022,
      camber: 0.008,
      noRootEmbed: true
    });
    geos.emeraldLeafGeo = this.createJellyFinGeo({
      mode: 'droplet',
      length: 0.11,
      width: 0.062,
      thickness: 0.020,
      sweep: -0.02,
      camber: 0.012,
      noRootEmbed: true
    });

    // ── 공용 단위 지오메트리(Unit Geometries) 1회 생성 & 캐싱 ──
    geos.unitSphere12 = new THREE.SphereGeometry(1, 14, 12);
    geos.unitSphere8 = new THREE.SphereGeometry(1, 10, 8);
    geos.unitHalfSphere12 = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
    geos.unitTorus16 = new THREE.TorusGeometry(1, 0.14, 10, 18);
    geos.unitTorusThin24 = new THREE.TorusGeometry(1, 0.018, 8, 24);
    geos.unitTorusThick16 = new THREE.TorusGeometry(1, 0.42, 10, 16);
    geos.unitTorusArch16 = new THREE.TorusGeometry(1, 0.22, 8, 14, Math.PI);
    geos.unitCyl8 = new THREE.CylinderGeometry(1, 1, 1, 10);
    geos.unitCone8 = new THREE.ConeGeometry(1, 1, 10);
    geos.unitOcta0 = new THREE.OctahedronGeometry(1, 0);
    geos.unitBox = new THREE.BoxGeometry(1, 1, 1);

    // ── 복합 오라 유닛 단일 지오메트리 병합(Bake) 헬퍼: 여러 파츠를 단 1개의 BufferGeometry로 합쳐 Draw Call 85% 절감 ──
    const _mergeSubGeos = (parts) => {
      const mergedPos = [];
      const mergedNorm = [];
      const mergedIdx = [];
      let vertexOffset = 0;
      const mat4 = new THREE.Matrix4();
      const normMat = new THREE.Matrix3();
      const tmpPos = new THREE.Vector3();
      const tmpNorm = new THREE.Vector3();
      const rotEuler = new THREE.Euler();
      const quat = new THREE.Quaternion();
      const scVec = new THREE.Vector3();
      const trVec = new THREE.Vector3();

      for (let p = 0; p < parts.length; p++) {
        const part = parts[p];
        const srcGeo = part && part.geo;
        if (!srcGeo || !srcGeo.attributes || !srcGeo.attributes.position) continue;
        const posAttr = srcGeo.attributes.position;
        const normAttr = srcGeo.attributes.normal;
        const idxAttr = srcGeo.index;

        const sx = (part.scale && part.scale[0] !== undefined) ? part.scale[0] : 1;
        const sy = (part.scale && part.scale[1] !== undefined) ? part.scale[1] : 1;
        const sz = (part.scale && part.scale[2] !== undefined) ? part.scale[2] : 1;
        const rx = (part.rot && part.rot[0]) || 0;
        const ry = (part.rot && part.rot[1]) || 0;
        const rz = (part.rot && part.rot[2]) || 0;
        const tx = (part.pos && part.pos[0]) || 0;
        const ty = (part.pos && part.pos[1]) || 0;
        const tz = (part.pos && part.pos[2]) || 0;

        trVec.set(tx, ty, tz);
        rotEuler.set(rx, ry, rz, 'XYZ');
        quat.setFromEuler(rotEuler);
        scVec.set(sx, sy, sz);
        mat4.compose(trVec, quat, scVec);
        normMat.getNormalMatrix(mat4);

        const vCount = posAttr.count;
        for (let i = 0; i < vCount; i++) {
          tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(mat4);
          mergedPos.push(tmpPos.x, tmpPos.y, tmpPos.z);
          if (normAttr) {
            tmpNorm.fromBufferAttribute(normAttr, i).applyMatrix3(normMat).normalize();
            mergedNorm.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
          } else {
            tmpNorm.copy(tmpPos).normalize();
            mergedNorm.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
          }
        }

        if (idxAttr) {
          for (let i = 0; i < idxAttr.count; i++) {
            mergedIdx.push(vertexOffset + idxAttr.getX(i));
          }
        } else {
          for (let i = 0; i < vCount; i++) {
            mergedIdx.push(vertexOffset + i);
          }
        }
        vertexOffset += vCount;
      }

      const outGeo = new THREE.BufferGeometry();
      outGeo.setIndex(mergedIdx);
      outGeo.setAttribute('position', new THREE.Float32BufferAttribute(mergedPos, 3));
      outGeo.setAttribute('normal', new THREE.Float32BufferAttribute(mergedNorm, 3));
      return outGeo;
    };

    geos.auraSpikeGeo = geos.konpeitoConeGeo || geos.unitCone8;
    geos.auraSpindleGeo = geos.starburstSpindleGeo || geos.unitOcta0;

    // 1) konpeitoUnitGeo: 구체 코어 + 6방향 뿔(unitCone8 6개)을 하나로 합친 아기자기한 단일 입체 별사탕 지오메트리
    geos.konpeitoUnitGeo = _mergeSubGeos([
      { geo: geos.unitSphere8, scale: [0.028, 0.028, 0.028] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [0.024, 0, 0], rot: [0, 0, -Math.PI * 0.5] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [-0.024, 0, 0], rot: [0, 0, Math.PI * 0.5] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [0, 0.024, 0], rot: [0, 0, 0] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [0, -0.024, 0], rot: [Math.PI, 0, 0] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [0, 0, 0.024], rot: [Math.PI * 0.5, 0, 0] },
      { geo: geos.unitCone8, scale: [0.014, 0.028, 0.014], pos: [0, 0, -0.024], rot: [-Math.PI * 0.5, 0, 0] }
    ]);

    // 2) starburstUnitGeo: X·Y·Z 3축 다이아몬드 스핀들(auraSpindleGeo 3개)을 하나로 합친 단일 6방향 입체 십자 별결정 지오메트리
    geos.starburstUnitGeo = _mergeSubGeos([
      { geo: geos.auraSpindleGeo, scale: [0.34, 1.45, 0.34] },
      { geo: geos.auraSpindleGeo, scale: [1.45, 0.34, 0.34] },
      { geo: geos.auraSpindleGeo, scale: [0.34, 0.34, 1.25] }
    ]);

    // 3) coralFlowerUnitGeo: 납작한 꽃잎 5장과 중앙 꽃술을 하나로 합친 단일 5잎 산호꽃 지오메트리
    const flowerParts = [
      { geo: geos.unitSphere8, scale: [0.028, 0.028, 0.028] }
    ];
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      flowerParts.push({
        geo: geos.coralFlowerPetalGeo || geos.unitSphere8,
        pos: [Math.cos(pa) * 0.038, Math.sin(pa) * 0.038, 0],
        rot: [0, 0, pa - Math.PI * 0.5]
      });
    }
    geos.coralFlowerUnitGeo = _mergeSubGeos(flowerParts);

    // 4) sunBurstUnitGeo: 팔면체 코어 + 8방향 햇살 광선(auraSpindleGeo 4개 양방향 = 8방향)을 하나로 합친 아담한 단일 태양 결정 지오메트리
    const sunBurstParts = [
      { geo: geos.unitOcta0, scale: [0.032, 0.032, 0.032] }
    ];
    for (let r = 0; r < 4; r++) {
      sunBurstParts.push({
        geo: geos.auraSpindleGeo,
        scale: [0.016, 0.092, 0.016],
        rot: [0, 0, (r / 4) * Math.PI]
      });
    }
    geos.sunBurstUnitGeo = _mergeSubGeos(sunBurstParts);

    // 모든 캐싱된 공용 지오메트리에 보호 플래그 설정 (disposeCustomFishMesh 호출 시 절대 파괴되지 않도록 보호)
    Object.values(geos).forEach(g => {
      if (g && g.isBufferGeometry) {
        g.userData = g.userData || {};
        g.userData.isSharedCustomFishGeo = true;
      }
    });

    if (!this._customFishMats) {
      const blushTex = this._getCustomBlushCapTexture();
      this._customFishMats = {
        blushCapMat: new THREE.MeshBasicMaterial({
          map: blushTex,
          transparent: true,
          opacity: 0.86,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        }),
        eyeDarkMat: new THREE.MeshBasicMaterial({ color: 0x2e1a12 }),
        eyeHighlightMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        hitMat: new THREE.MeshBasicMaterial({ visible: false })
      };
      Object.values(this._customFishMats).forEach(m => {
        if (m) {
          m.userData = m.userData || {};
          m.userData.isSharedCustomFishMat = true;
        }
      });
    }

    this._sharedCustomFishGeos = geos;
    this._customFishGeos = geos;
    return geos;
  }

  disposeCustomFishMesh(rootGroup) {
    if (!rootGroup || typeof rootGroup.traverse !== 'function') return;
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const sharedMats = new Set(this._customFishMats ? Object.values(this._customFishMats) : []);
    rootGroup.traverse(obj => {
      if (obj.geometry && obj.geometry.isBufferGeometry) {
        const isShared = Boolean(obj.geometry.userData && obj.geometry.userData.isSharedCustomFishGeo);
        if (!isShared && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          const isSharedMat = Boolean(m && (sharedMats.has(m) || (m.userData && m.userData.isSharedCustomFishMat)));
          if (m && !isSharedMat && typeof m.dispose === 'function' && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  _getCustomFishGeos() {
    return this._ensureCustomFishGeos();
  }

  buildCustomFishMesh(fishData, options = {}) {
    const geos = this._ensureCustomFishGeos();
    const rawSpecies = (fishData && fishData.species) || 'shark';
    const species = (rawSpecies === 'seadragon' || rawSpecies === 'turtle')
      ? 'turtle'
      : ((rawSpecies === 'sunfish' || rawSpecies === 'seal') ? 'seal' : rawSpecies);
    const rawStage = (options && options.stage !== undefined)
      ? options.stage
      : ((fishData && fishData.stage) || 'baby');
    const stageNum = (rawStage === 3 || rawStage === '3' || rawStage === 'adult')
      ? 3
      : ((rawStage === 2 || rawStage === '2' || rawStage === 'youth') ? 2 : 1);
    const stage = stageNum === 3 ? 'adult' : (stageNum === 2 ? 'youth' : 'baby');

    const bodyHex = (fishData && fishData.bodyColor) || '#38bdf8';
    const finHex = (fishData && fishData.finColor) || '#fef08a';
    const eyeStyle = (fishData && fishData.eyeStyle) || 'sparkle';
    const pattern = (stageNum >= 2) ? ((fishData && fishData.pattern) || 'none') : 'none';
    const finShape = (stageNum >= 2) ? ((fishData && fishData.finShape) || 'basic') : 'basic';
    const rawAccessory = stageNum === 3 ? ((fishData && fishData.accessory) || 'none') : 'none';
    const accessory = rawAccessory === 'sunglasses'
      ? 'duck_buddy'
      : (rawAccessory === 'crown' ? 'octopus_buddy' : rawAccessory);
    const aura = stageNum === 3 ? ((fishData && fishData.aura) || 'none') : 'none';
    const hasHeadAccessory = (
      accessory === 'sailor_hat' ||
      accessory === 'pirate_hat' ||
      accessory === 'octopus_buddy' ||
      accessory === 'duck_buddy' ||
      accessory === 'flower_crown' ||
      accessory === 'otter_buddy' ||
      (accessory === 'ribbon' && species !== 'seal') ||
      accessory === 'captain_hat' ||
      accessory === 'wing_jewel' ||
      accessory === 'moon_cap' ||
      accessory === 'angel_halo' ||
      accessory === 'coral_island'
    );

    const root = new THREE.Group();
    const animWrap = new THREE.Group();
    root.add(animWrap);

    // 성장 단계(1단계 아기 → 2단계 청년 → 3단계 성체)별 전체 스케일 및 모찌 비례 진화
    const stageScale = stageNum === 3 ? 1.14 : (stageNum === 2 ? 0.88 : 0.65);
    const finStageScale = stageNum === 3 ? 1.38 : (stageNum === 2 ? 1.22 : 0.95);
    // 1단계 아기는 더 짤막하고 통통한 모찌 체형(길이 0.90x, 너비 1.08x, 높이 1.02x)
    const sx = stageNum === 1 ? 1.08 : 1.0;
    const sy = stageNum === 1 ? 1.02 : 1.0;
    const sz = stageNum === 1 ? 0.90 : 1.0;
    root.scale.setScalar(stageScale);

    const bodyTex = this._getCustomFishTexture(bodyHex, finHex, pattern, species, eyeStyle, stage);
    const useSmoothFin = (species === 'shark' || species === 'manta' || species === 'turtle' || species === 'seal');
    const finRayTex = useSmoothFin ? this._getCustomSmoothFinTexture() : this._getCustomFinRayTexture();

    // 산리오·포켓몬 감성의 촉촉하고 화사한 모찌 젤리 재질 (emissiveMap: bodyTex로 상어 아랫배 #ffffff 카운터셰이딩이 순백색으로 유지!)
    const bodyMat = new THREE.MeshStandardMaterial({
      map: bodyTex,
      roughness: 0.28,
      metalness: 0.03,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: bodyTex,
      emissiveIntensity: 0.28
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(finHex),
      map: finRayTex,
      emissive: new THREE.Color(finHex),
      emissiveIntensity: 0.26,
      roughness: 0.26,
      metalness: 0.03,
      transparent: true,
      opacity: species === 'shark' ? 0.98 : 0.93,
      side: THREE.DoubleSide
    });
    const finSoftMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(finHex),
      map: finRayTex,
      emissive: new THREE.Color(finHex),
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.03,
      transparent: true,
      opacity: species === 'shark' ? 0.95 : 0.85,
      side: THREE.DoubleSide
    });
    const veilGlowColor = new THREE.Color(finHex).lerp(new THREE.Color('#ffffff'), 0.42);
    const veilGlowMat = new THREE.MeshStandardMaterial({
      color: veilGlowColor,
      map: finRayTex,
      emissive: veilGlowColor,
      emissiveIntensity: 0.34,
      roughness: 0.20,
      metalness: 0.04,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(bodyMat, useSmoothFin ? 'sleek' : 'scales');
      window.Game.applyMarineBioShader(finMat, 'fin');
      window.Game.applyMarineBioShader(finSoftMat, 'fin');
      window.Game.applyMarineBioShader(veilGlowMat, 'fin');
    } else if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(bodyMat, { rimColor: '#e6fcff', rimStrength: 0.28, shadowLift: 0.52 });
      window.Game.applyPastelRimShader(finMat, { rimColor: '#f0fdff', rimStrength: 0.24, shadowLift: 0.50 });
      window.Game.applyPastelRimShader(finSoftMat, { rimColor: '#f0fdff', rimStrength: 0.24, shadowLift: 0.50 });
    }
    const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x2e1a12 });
    const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 어종별 기본 오프셋 및 기본 입체 자세
    const baseYOffset = species === 'turtle' ? 0.24 : 0.0;
    const baseRotX = species === 'manta'
      ? 0.20
      : (species === 'turtle' ? 0.06 : 0.0);
    const baseRotZ = species === 'manta' ? -0.05 : 0.0;
    animWrap.position.y = baseYOffset;
    animWrap.rotation.x = baseRotX;
    animWrap.rotation.z = baseRotZ;

    let tailBasePivot = new THREE.Group();
    let tailPivot = new THREE.Group();
    let leftFinPivot = new THREE.Group();
    let rightFinPivot = new THREE.Group();
    let leftWingTipPivot = new THREE.Group();
    let rightWingTipPivot = new THREE.Group();
    const evoWingletPivots = [];
    const veilFinPivots = [];
    const streamerPivots = [];
    const headMount = new THREE.Group();
    const eyeMount = new THREE.Group();
    const neckMount = new THREE.Group();

    const normalEyeGroups = [];
    const happyEyeArcs = [];
    const blushMeshes = [];
    const snappedEyes = [];
    let mouthMesh = null;
    let primaryBodyMesh = null;
    let secondaryShellMesh = null;

    let eyeSpan = 0.22;
    let eyeScale = 1.0;
    let neckWidth = 0.24;
    let neckDrop = 0.07;
    let neckZ = 0.22;

    // 3D 도톰한 젤리 꼬리지느러미 빌더 (basic / sharp / veil / heart) + 상어 전용 비대칭 꼬리 + 3단계 성체 이중 베일 & 트윈 리본 스트리머
    const buildTailFinGeometry = (baseScale = 1.0, defaultSharp = false, isSharkTail = false) => {
      const tailGrp = new THREE.Group();
      let tGeo = geos.customTailBasic;
      let tMat = finMat;
      if (isSharkTail) {
        if (finShape === 'sharp') {
          tGeo = geos.sharkTailSharp || geos.customTailSharp;
        } else if (finShape === 'veil') {
          tGeo = geos.sharkTailVeil || geos.sharkTailSharp;
          tMat = finSoftMat;
        } else if (finShape === 'heart') {
          tGeo = geos.sharkTailHeart || geos.sharkTailBasic;
        } else {
          tGeo = geos.sharkTailBasic || geos.sharkTailSharp || geos.customTailSharp;
        }
      } else {
        if (finShape === 'sharp' || (finShape === 'basic' && defaultSharp)) {
          tGeo = geos.customTailSharp;
        } else if (finShape === 'veil') {
          tGeo = geos.customTailVeil;
          tMat = finSoftMat;
        } else if (finShape === 'heart') {
          tGeo = geos.customTailHeart;
        }
      }
      const sharkStageScale = stageNum === 3 ? 1.05 : (stageNum === 2 ? 0.98 : 0.90);
      const finalScale = isSharkTail
        ? baseScale * sharkStageScale
        : baseScale * finStageScale;
      const mesh = new THREE.Mesh(tGeo, tMat);
      mesh.scale.setScalar(finalScale);
      tailGrp.add(mesh);
      return tailGrp;
    };

    // 로컬 Raycaster로 몸통 실제 표면 좌표와 바깥 법선(Normal)을 정확히 찾아 안구·볼터치·입매·악세사리를 100% 피부에 밀착시키는 헬퍼
    // (어종·단계·지느러미 형태 및 로컬 좌표별로 캐싱하여 꾸미기 클릭 시 순간 프레임 드랍 방지)
    this._surfaceSnapCache = this._surfaceSnapCache || new Map();
    const _raycaster = new THREE.Raycaster();
    const _rayOrigin = new THREE.Vector3();
    const _rayDir = new THREE.Vector3();
    const _rayTarget = new THREE.Vector3();
    let _targetMatrixUpdated = false;
    let _lastUpdatedTargetMesh = null;

    const snapToSurface = (targetMesh, rawPos, inwardTarget, fallbackNormal, offsetDist = 0.003) => {
      const dx = Math.round(rawPos.x * 1000) * 0.001;
      const dy = Math.round(rawPos.y * 1000) * 0.001;
      const dz = Math.round(rawPos.z * 1000) * 0.001;
      _rayTarget.copy(inwardTarget);
      _rayDir.subVectors(_rayTarget, rawPos).normalize();
      const dirX = Math.round(_rayDir.x * 1000) * 0.001;
      const dirY = Math.round(_rayDir.y * 1000) * 0.001;
      const dirZ = Math.round(_rayDir.z * 1000) * 0.001;
      const meshTag = (targetMesh && targetMesh.geometry === geos.turtleCarapaceGeo) ? 'carapace' : 'body';
      const cacheKey = `v2|${species}|${stage}|${finShape}|${meshTag}|${dx}|${dy}|${dz}|${dirX}|${dirY}|${dirZ}`;

      const cached = this._surfaceSnapCache.get(cacheKey);
      if (cached) {
        const norm = cached.normal.clone();
        const pos = cached.point.clone().addScaledVector(norm, offsetDist);
        return { pos, norm };
      }

      const pos = rawPos.clone();
      const norm = fallbackNormal.clone().normalize();
      if (targetMesh && targetMesh.geometry) {
        if (!_targetMatrixUpdated || _lastUpdatedTargetMesh !== targetMesh) {
          targetMesh.updateMatrixWorld(true);
          _targetMatrixUpdated = true;
          _lastUpdatedTargetMesh = targetMesh;
        }
        _rayOrigin.copy(rawPos).addScaledVector(_rayDir, -0.55);
        _raycaster.set(_rayOrigin, _rayDir);
        const hits = _raycaster.intersectObject(targetMesh, false);
        if (hits && hits.length > 0) {
          pos.copy(hits[0].point);
          if (hits[0].face) {
            norm.copy(hits[0].face.normal).transformDirection(targetMesh.matrixWorld).normalize();
          }
        }
      }
      this._surfaceSnapCache.set(cacheKey, {
        point: pos.clone(),
        normal: norm.clone()
      });
      pos.addScaledVector(norm, offsetDist);
      return { pos, norm };
    };

    // 구슬 겹침(Z-fighting/파묻힘) 없이 단일 클리어코트 돔(eyeCapGeo) + 256×256 고해상도 보석 눈 텍스처로 구현한 눈매 & 수채화 볼터치
    const addExpressiveEyes = (parent, xOff, yOff, zOff, radius = 0.064, rotYOut = 0.28, targetMesh = null) => {
      const blushCapMat = (this._customFishMats && this._customFishMats.blushCapMat)
        ? this._customFishMats.blushCapMat
        : new THREE.MeshBasicMaterial({
            map: this._getCustomBlushCapTexture(),
            transparent: true,
            opacity: 0.86,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
          });

      [-1, 1].forEach(side => {
        const rawEyePos = new THREE.Vector3(side * xOff * sx, yOff * sy, zOff * sz);
        const inwardEye = new THREE.Vector3(0, yOff * sy * 0.88, (zOff - 0.12) * sz);
        const fallbackNorm = new THREE.Vector3(side * Math.sin(rotYOut + 0.45), 0.14, Math.cos(rotYOut + 0.45)).normalize();
        const snappedEye = snapToSurface(targetMesh, rawEyePos, inwardEye, fallbackNorm, 0.0025);

        const eyeGrp = new THREE.Group();
        eyeGrp.position.copy(snappedEye.pos);
        const lookTarget = snappedEye.pos.clone().add(snappedEye.norm);
        eyeGrp.lookAt(lookTarget);

        const normalEyeTex = this._getCustomEyeCapTexture(eyeStyle, finHex, bodyHex, side);
        const happyEyeTex = this._getCustomEyeCapTexture('smile', finHex, bodyHex, side);

        const normalCapMat = new THREE.MeshStandardMaterial({
          map: normalEyeTex,
          roughness: 0.10,
          metalness: 0.04,
          emissive: 0xffffff,
          emissiveMap: normalEyeTex,
          emissiveIntensity: 0.24,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3
        });
        const happyCapMat = new THREE.MeshBasicMaterial({
          map: happyEyeTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3
        });

        const capRadius = radius * (stageNum === 1 ? 1.18 : (stageNum === 2 ? 1.10 : 1.05));
        const normalCap = new THREE.Mesh(geos.eyeCapGeo, normalCapMat);
        normalCap.scale.setScalar(capRadius);
        normalCap.visible = (eyeStyle !== 'smile');
        eyeGrp.add(normalCap);
        normalEyeGroups.push(normalCap);

        const happyCap = new THREE.Mesh(geos.eyeCapGeo, happyCapMat);
        happyCap.scale.setScalar(capRadius);
        happyCap.visible = (eyeStyle === 'smile');
        eyeGrp.add(happyCap);
        happyEyeArcs.push(happyCap);

        parent.add(eyeGrp);
        snappedEyes.push({
          side,
          pos: snappedEye.pos.clone(),
          norm: snappedEye.norm.clone(),
          capRadius,
          parent
        });

        // 눈 바로 아래쪽 볼 곡면에 밀착되는 핑크빛 수채화 볼터치 데칼
        const rawBlushPos = new THREE.Vector3(side * (xOff * 1.02) * sx, (yOff - radius * 0.85) * sy, (zOff - radius * 0.15) * sz);
        const inwardBlush = new THREE.Vector3(0, (yOff - radius * 0.85) * sy, (zOff - 0.12) * sz);
        const snappedBlush = snapToSurface(targetMesh, rawBlushPos, inwardBlush, fallbackNorm, 0.002);
        const blushMesh = new THREE.Mesh(geos.faceDecalGeo, blushCapMat);
        blushMesh.position.copy(snappedBlush.pos);
        blushMesh.lookAt(snappedBlush.pos.clone().add(snappedBlush.norm));
        const bR = capRadius * 0.92;
        blushMesh.userData = { baseRadius: bR };
        blushMesh.scale.set(bR * 1.15, bR * 0.78, bR * 0.65);
        parent.add(blushMesh);
        blushMeshes.push(blushMesh);
      });
    };

    // 주둥이 앞/아래턱 곡면에 100% 밀착되는 미소 입매 데칼 (상어는 아래턱 단차면에 귀여운 상어 이빨 입매 장착!)
    const addFlushSmileMouth = (parent, yOff, zOff, mouthWidth = 0.085, targetMesh = null) => {
      const rawMouthPos = new THREE.Vector3(0, yOff * sy, zOff * sz);
      const inwardMouth = species === 'shark'
        ? new THREE.Vector3(0, yOff * sy + 0.08, 0.42 * sz)
        : new THREE.Vector3(0, yOff * sy + 0.02, (zOff - 0.22) * sz);
      const fallbackNorm = species === 'shark'
        ? new THREE.Vector3(0, -0.45, 0.89).normalize()
        : new THREE.Vector3(0, -0.18, 0.98).normalize();
      const snappedMouth = snapToSurface(targetMesh, rawMouthPos, inwardMouth, fallbackNorm, 0.003);

      const smileTex = this._getCustomFaceMouthTexture(species === 'shark' ? 'shark_smile' : 'w_smile');
      const happyOTex = this._getCustomFaceMouthTexture('o_happy');
      const mMat = new THREE.MeshBasicMaterial({
        map: smileTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      });
      const mMesh = new THREE.Mesh(geos.faceDecalGeo, mMat);
      mMesh.position.copy(snappedMouth.pos);
      mMesh.lookAt(snappedMouth.pos.clone().add(snappedMouth.norm));
      mMesh.scale.set(mouthWidth, mouthWidth * 0.68, mouthWidth * 0.5);
      mMesh.userData = {
        baseScale: mouthWidth,
        isFlushDecalMouth: true,
        smileTex,
        happyOTex
      };
      parent.add(mMesh);
      mouthMesh = mMesh;
    };

    // 2단계 청년 이상 진화 시 추가되는 보조 날개 지느러미(Secondary Winglets) 장착 헬퍼 (몸통 안쪽 80% 깊숙이 매립!)
    const addYouthWinglets = (parent, xOff, yOff, zOff, sc = 0.55, rotZ = 0.35) => {
      if (stageNum < 2 || !geos.youthWingletFinGeo) return;
      [-1, 1].forEach(side => {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * xOff * sx, yOff * sy, zOff * sz);
        const wMesh = new THREE.Mesh(geos.youthWingletFinGeo, finSoftMat);
        const wScale = sc * (stageNum === 3 ? 1.24 : 1.0);
        wMesh.scale.set(side * wScale, wScale, wScale);
        wMesh.rotation.set(0.16, -side * 0.28, -side * rotZ);
        wPivot.add(wMesh);
        parent.add(wPivot);
        evoWingletPivots.push({ pivot: wPivot, side });
      });
    };

    // 3단계 성체 진화 시 정수리/등 위에 피어나는 로열 크라운 볏(Royal Crown Crest) — 머리 장식 착용 시 자동 숨김으로 충돌 방지!
    const addAdultRoyalCrest = (parent, yOff, zOff, sc = 0.72) => {
      if (stageNum < 3 || !geos.royalCrownCrestGeo || hasHeadAccessory) return;
      const crestMesh = new THREE.Mesh(geos.royalCrownCrestGeo, veilGlowMat);
      crestMesh.position.set(0, yOff * sy, zOff * sz);
      crestMesh.scale.setScalar(sc);
      parent.add(crestMesh);
    };

    if (species === 'shark') {
      // 1) 🦈 상어 (shark): 앞으로 돌출된 쐐기형 콧등 + 아래턱 단차 + 삼각-낫 제1·제2등지느러미 + 수평 델타 가슴지느러미 + 비대칭 상어 꼬리지느러미
      const body = new THREE.Mesh(geos.sharkBody, bodyMat);
      body.scale.set(sx, sy, sz);
      animWrap.add(body);
      primaryBodyMesh = body;

      const sharkDorsalScale = stageNum === 3 ? 1.06 : (stageNum === 2 ? 1.0 : 0.92);
      const dorsalGeo = (finShape === 'sharp' ? geos.sharkDorsalSharp : geos.sharkDorsalFin) || geos.sharkDorsalFin;
      const dorsal1 = new THREE.Mesh(dorsalGeo, finMat);
      dorsal1.scale.set(sharkDorsalScale, sharkDorsalScale, sharkDorsalScale);
      dorsal1.position.set(0, 0.15 * sy, -0.02 * sz);
      animWrap.add(dorsal1);

      // 상어 보조 제2등지느러미 & 뒷지느러미(Anal Fin) 장착
      if (geos.sharkSecondDorsal) {
        const dorsal2 = new THREE.Mesh(geos.sharkSecondDorsal, finMat);
        dorsal2.scale.setScalar(sharkDorsalScale);
        dorsal2.position.set(0, 0.095 * sy, -0.48 * sz);
        animWrap.add(dorsal2);
      }
      if (geos.sharkAnalFin) {
        const analFin = new THREE.Mesh(geos.sharkAnalFin, finMat);
        analFin.scale.set(sharkDorsalScale, -sharkDorsalScale, sharkDorsalScale);
        analFin.position.set(0, -0.085 * sy, -0.50 * sz);
        animWrap.add(analFin);
      }

      // 수평 델타 가슴지느러미 (옆으로 시원하게 뻗고 살짝 아래로 기울어진 상어 날개)
      leftFinPivot.position.set(-0.17 * sx, -0.085 * sy, 0.16 * sz);
      rightFinPivot.position.set(0.17 * sx, -0.085 * sy, 0.16 * sz);
      const pecSpan = (finShape === 'sharp' ? 1.06 : 0.98) * (stageNum === 3 ? 1.06 : (stageNum === 2 ? 0.98 : 0.90));
      const pecGeo = geos.sharkPectoralFin || geos.sweptPectoral;
      const lPec = new THREE.Mesh(pecGeo, finMat);
      lPec.scale.set(-pecSpan, 1.0, pecSpan);
      lPec.rotation.set(0.04, 0.08, 0.16);
      leftFinPivot.add(lPec);

      const rPec = new THREE.Mesh(pecGeo, finMat);
      rPec.scale.set(pecSpan, 1.0, pecSpan);
      rPec.rotation.set(0.04, -0.08, -0.16);
      rightFinPivot.add(rPec);
      animWrap.add(leftFinPivot, rightFinPivot);

      // 비대칭 상어 꼬리지느러미 피벗 (날렵한 꼬리자루 끝단 z = -0.76)
      tailBasePivot.position.set(0, 0.015 * sy, -0.76 * sz);
      tailPivot.position.set(0, 0, -0.02 * sz);
      tailPivot.add(buildTailFinGeometry(1.0, true, true));
      tailBasePivot.add(tailPivot);
      animWrap.add(tailBasePivot);

      addExpressiveEyes(animWrap, 0.185, 0.055, 0.46, 0.064, 0.36, body);
      addFlushSmileMouth(animWrap, -0.072, 0.56, 0.135, body);

      const snappedHead = snapToSurface(
        body,
        new THREE.Vector3(0, 0.36 * sy, 0.24 * sz),
        new THREE.Vector3(0, 0, 0.22 * sz),
        new THREE.Vector3(0, 1, 0.12),
        -0.008
      );
      headMount.position.copy(snappedHead.pos);
      eyeMount.position.set(0, 0.055 * sy, 0.46 * sz);
      eyeSpan = 0.180 * sx;
      eyeScale = 1.02;
      neckMount.position.set(0, -0.125 * sy, 0.26 * sz);
      neckWidth = 0.205 * sx;
      neckDrop = 0.055;
      neckZ = 0.22 * sz;

    } else if (species === 'manta') {
      // 2) 🛸 만타가오리 (manta): 포켓몬 '타만타(Mantyke)' 감성의 아기 천사 가오리 (몸통 내부 지느러미 완전 밀착 + finShape별 꼬리/날개 변화)
      const wingGeo = geos.mantaWingBodyGeo;
      const ud = (wingGeo && wingGeo.userData) || { w1X: 0.26, w2StepX: 0.36 };
      let headAnchor = animWrap;
      let surfaceMesh = null;

      if (THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton && wingGeo && wingGeo.attributes && wingGeo.attributes.skinWeight) {
        const bCenter = new THREE.Bone(); bCenter.position.set(0, 0, 0);
        const bWL1 = new THREE.Bone(); bWL1.position.set(-ud.w1X, 0, 0);
        const bWL2 = new THREE.Bone(); bWL2.position.set(-ud.w2StepX, 0, 0);
        const bWR1 = new THREE.Bone(); bWR1.position.set(ud.w1X, 0, 0);
        const bWR2 = new THREE.Bone(); bWR2.position.set(ud.w2StepX, 0, 0);
        bCenter.add(bWL1); bWL1.add(bWL2);
        bCenter.add(bWR1); bWR1.add(bWR2);

        const skinnedDisc = new THREE.SkinnedMesh(wingGeo, bodyMat);
        skinnedDisc.scale.set(sx, sy, sz);
        skinnedDisc.frustumCulled = false;
        skinnedDisc.add(bCenter);
        skinnedDisc.updateMatrixWorld(true);
        const skeleton = new THREE.Skeleton([bCenter, bWL1, bWL2, bWR1, bWR2]);
        skinnedDisc.bind(skeleton);
        animWrap.add(skinnedDisc);

        leftFinPivot = bWL1;
        rightFinPivot = bWR1;
        leftWingTipPivot = bWL2;
        rightWingTipPivot = bWR2;
        headAnchor = bCenter;
        surfaceMesh = skinnedDisc;
      } else {
        surfaceMesh = new THREE.Mesh(wingGeo, bodyMat);
        surfaceMesh.scale.set(sx, sy, sz);
        animWrap.add(surfaceMesh);
      }
      primaryBodyMesh = surfaceMesh;

      const hornL = new THREE.Mesh(geos.mantaHornGeoL, bodyMat);
      const hornR = new THREE.Mesh(geos.mantaHornGeoR, bodyMat);
      const hornScale = stageNum === 3 ? 1.18 : (stageNum === 2 ? 1.08 : 0.96);
      hornL.scale.setScalar(hornScale);
      hornR.scale.setScalar(hornScale);
      hornL.position.set(0, -0.02 * sy, -0.03 * sz);
      hornR.position.set(0, -0.02 * sy, -0.03 * sz);
      headAnchor.add(hornL, hornR);

      const dFin = new THREE.Mesh(geos.falcateDorsal, finMat);
      dFin.scale.set(0.36 * finStageScale, 0.34 * finStageScale, 0.38 * finStageScale);
      // 만타 등판 안쪽(y=0.035, z=-0.34)에 매립해 들뜸 완벽 차단!
      dFin.position.set(0, 0.035 * sy, -0.34 * sz);
      headAnchor.add(dFin);

      // 2단계 청년 이상: 날개 뒷전 안쪽(x=±0.26, y=0.01, z=-0.26)에 요정 보조 날개 매립
      addYouthWinglets(headAnchor, 0.26, 0.01, -0.26, 0.62, 0.18);
      // 3단계 성체: 머리 중앙(y=0.11, z=0.12)에 영롱한 로열 크라운 볏 매립
      addAdultRoyalCrest(headAnchor, 0.11, 0.12, 0.58);

      tailBasePivot.position.set(0, 0.01 * sy, 0.06 * sz);
      const whipMesh = new THREE.Mesh(geos.mantaWhipTailGeo, finMat);
      tailBasePivot.add(whipMesh);
      tailPivot.position.set(0, 0.01, -0.88);
      if (finShape === 'basic') {
        tailPivot.add(buildTailFinGeometry(0.46, false, false));
      } else {
        tailPivot.add(buildTailFinGeometry(0.58, false, false));
      }
      tailBasePivot.add(tailPivot);
      headAnchor.add(tailBasePivot);

      addExpressiveEyes(headAnchor, 0.20, 0.065, 0.36, 0.054, 0.24, surfaceMesh);
      addFlushSmileMouth(headAnchor, -0.015, 0.46, 0.082, surfaceMesh);

      const snappedHead = snapToSurface(
        surfaceMesh,
        new THREE.Vector3(0, 0.28 * sy, 0.18 * sz),
        new THREE.Vector3(0, 0, 0.18 * sz),
        new THREE.Vector3(0, 1, 0.1),
        -0.006
      );
      headMount.position.copy(snappedHead.pos);
      eyeMount.position.set(0, 0.065 * sy, 0.37 * sz);
      eyeSpan = 0.20 * sx;
      eyeScale = 0.92;
      neckMount.position.set(0, -0.065 * sy, 0.22 * sz);
      neckWidth = 0.22 * sx;
      neckDrop = 0.042;
      neckZ = 0.18 * sz;

    } else if (species === 'seal' || species === 'sunfish') {
      // 3) 🦭 아기 하프물범 (seal): 메인 해변 물범(creatures.js) 3-Bone GPU 스키닝 조형 차용 + 더 통통한 '찹쌀떡 모찌 아기 하프물범'!
      // 뽀얀 모찌 몸통 + 반질반질 까만 코콩 + 하얀 수염 3가닥 + 어깨 슬리브 일체형 앞물갈퀴 + 3발가락 뒷물갈퀴!
      const sealGeo = geos.sealBody;
      let surfaceMesh = null;

      if (THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton && sealGeo && sealGeo.attributes && sealGeo.attributes.skinWeight) {
        const headChestBone = new THREE.Bone();
        headChestBone.position.set(0, 0, 0);
        const peduncleBone = new THREE.Bone();
        peduncleBone.position.set(0, 0, -0.14 * sz);
        headChestBone.add(peduncleBone);
        const tailTipBone = new THREE.Bone();
        tailTipBone.position.set(0, 0, -0.42 * sz);
        peduncleBone.add(tailTipBone);

        const skinnedSeal = new THREE.SkinnedMesh(sealGeo, bodyMat);
        skinnedSeal.scale.set(sx, sy, sz);
        skinnedSeal.frustumCulled = false;
        animWrap.add(headChestBone);
        animWrap.updateMatrixWorld(true);
        skinnedSeal.bind(new THREE.Skeleton([headChestBone, peduncleBone, tailTipBone]));
        animWrap.add(skinnedSeal);

        tailBasePivot = peduncleBone;
        tailPivot = tailTipBone;
        surfaceMesh = skinnedSeal;
      } else {
        surfaceMesh = new THREE.Mesh(sealGeo, bodyMat);
        surfaceMesh.scale.set(sx, sy, sz);
        animWrap.add(surfaceMesh);
      }
      primaryBodyMesh = surfaceMesh;

      // 둥글고 도톰한 주둥이 끝에 박힌 반질반질한 다크초코/까만 물범 코콩 & 양옆 하얀 감각 수염 3가닥씩!
      const noseMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        emissive: 0x09090b,
        emissiveIntensity: 0.15,
        roughness: 0.16,
        metalness: 0.08
      });
      const whiskerMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.25,
        roughness: 0.30
      });
      const noseMesh = new THREE.Mesh(geos.unitSphere12, noseMat);
      noseMesh.scale.set(0.062 * sx, 0.046 * sy, 0.044 * sz);
      noseMesh.position.set(0, 0.142 * sy, 0.595 * sz);
      animWrap.add(noseMesh);

      [-1, 1].forEach(side => {
        const wGeo = side < 0 ? (geos.sealWhiskerL || geos.sealWhiskerR) : geos.sealWhiskerR;
        for (let w = 0; w < 3; w++) {
          const wh = new THREE.Mesh(wGeo, whiskerMat);
          const wSc = 0.56 - w * 0.05;
          wh.scale.set(wSc * sx, wSc * sy, wSc * sz);
          wh.position.set(
            side * (0.098 - w * 0.004) * sx,
            (0.112 - w * 0.011) * sy,
            (0.535 - w * 0.018) * sz
          );
          wh.rotation.y = side * (0.04 + w * 0.10);
          animWrap.add(wh);
        }
      });

      // 앞물갈퀴(Fore Flippers): 몸통 내부 어깨 관절에서 근육 슬리브(bodyMat)와 물갈퀴(finMat)가 한 몸처럼 이어짐!
      leftFinPivot.position.set(-0.168 * sx, -0.048 * sy, 0.175 * sz);
      rightFinPivot.position.set(0.168 * sx, -0.048 * sy, 0.175 * sz);
      const foreFlipMat = finShape === 'veil' ? finSoftMat : finMat;

      [-1, 1].forEach(side => {
        const fp = side < 0 ? leftFinPivot : rightFinPivot;
        const shGeo = side < 0 ? geos.sealShoulderL : geos.sealShoulderR;
        if (shGeo) {
          const shoulder = new THREE.Mesh(shGeo, bodyMat);
          shoulder.scale.set(0.96 * sx, 1.04 * sy, 0.96 * sz);
          fp.add(shoulder);
        }
        const fGeo = side < 0 ? geos.sealForeFlipperL : geos.sealForeFlipperR;
        if (fGeo) {
          const fMesh = new THREE.Mesh(fGeo, foreFlipMat);
          if (finShape === 'sharp') {
            fMesh.scale.set(0.98 * finStageScale, 1.02, 1.08 * finStageScale);
          } else if (finShape === 'veil') {
            fMesh.scale.set(0.92 * finStageScale, 1.05, 1.02 * finStageScale);
          } else if (finShape === 'heart') {
            fMesh.scale.set(0.88 * finStageScale, 1.08, 0.98 * finStageScale);
          } else {
            fMesh.scale.set(0.84 * finStageScale, 1.08, 0.94 * finStageScale);
          }
          fp.add(fMesh);
        }
      });
      animWrap.add(leftFinPivot, rightFinPivot);

      // 3단계 성체: 정수리 뒤쪽에 영롱한 로열 크라운 볏 매립 (머리 장식 착용 시 자동 숨김)
      addAdultRoyalCrest(animWrap, 0.275, 0.22, 0.58);

      // 뒷물갈퀴(Hind Flippers): buildTailFinGeometry 단일 입체 꼬리 4종을 수평 방향(rotation.z = Math.PI * 0.5)으로 장착!
      const hindPivot = new THREE.Group();
      if (tailPivot === animWrap || !tailPivot.isBone) {
        tailBasePivot.position.set(0, 0, -0.14 * sz);
        tailPivot.position.set(0, 0, -0.42 * sz);
        tailBasePivot.add(tailPivot);
        animWrap.add(tailBasePivot);
      }
      hindPivot.position.set(0, -0.012 * sy, -0.02 * sz);
      const sealTailFin = buildTailFinGeometry(0.86, false, false);
      sealTailFin.rotation.z = Math.PI * 0.5;
      hindPivot.add(sealTailFin);
      tailPivot.add(hindPivot);

      // 아기 물범의 동그란 이마 아래 볼·관자놀이 표면에 초롱초롱한 큰 눈 & 핑크 볼터치 & 'ω' 미소 입매 밀착!
      addExpressiveEyes(animWrap, 0.165, 0.185, 0.44, 0.062, 0.28, surfaceMesh);
      addFlushSmileMouth(animWrap, 0.068, 0.575, 0.082, surfaceMesh);

      const snappedHead = snapToSurface(
        surfaceMesh,
        new THREE.Vector3(0, 0.38 * sy, 0.33 * sz),
        new THREE.Vector3(0, 0.10 * sy, 0.31 * sz),
        new THREE.Vector3(0, 1, 0.12),
        -0.006
      );
      headMount.position.copy(snappedHead.pos);
      eyeMount.position.set(0, 0.185 * sy, 0.45 * sz);
      eyeSpan = 0.165 * sx;
      eyeScale = 0.96;
      neckMount.position.set(0, -0.15 * sy, 0.26 * sz);
      neckWidth = 0.22 * sx;
      neckDrop = 0.055;
      neckZ = 0.19 * sz;

    } else if (species === 'puffer') {
      // 4) 🐡 가시 복어 (puffer): 별사탕 모찌 풍선 복어 (구형 몸통 안쪽 지느러미 완전 매립 + 모자 착용 시 상단 별사탕 뿔 자동 간섭 회피!)
      const body = new THREE.Mesh(geos.pufferBody, bodyMat);
      body.scale.set(sx, sy, sz);
      animWrap.add(body);
      primaryBodyMesh = body;

      const konpeitoCoords = [
        [0.0, 0.42, 0.06],
        [-0.22, 0.37, 0.08], [0.22, 0.37, 0.08],
        [-0.34, 0.24, -0.04], [0.34, 0.24, -0.04],
        [0.0, 0.39, -0.18],
        [-0.24, 0.31, -0.22], [0.24, 0.31, -0.22],
        [-0.36, 0.12, -0.22], [0.36, 0.12, -0.22],
        [0.0, 0.26, -0.36]
      ];
      const coneScale = stageNum === 3 ? 1.24 : (stageNum === 2 ? 1.10 : 0.92);
      const coneGeo = geos.konpeitoConeGeo || geos.unitSphere8;
      for (let k = 0; k < konpeitoCoords.length; k++) {
        const [kx, ky, kz] = konpeitoCoords[k];
        // 머리 위 악세사리(모자/왕관/화관/해달/리본) 착용 시 정수리 중앙 별사탕 뿔이 모자를 뚫고 나오지 않도록 자동 숨김!
        if (hasHeadAccessory && ky > 0.34 && kz > -0.10 && Math.abs(kx) < 0.25) continue;
        const rawP = new THREE.Vector3(kx * sx, ky * sy, kz * sz);
        const normP = rawP.clone().normalize();
        const snappedP = snapToSurface(body, rawP, new THREE.Vector3(0, 0, 0), normP, -0.010);
        const bud = new THREE.Mesh(coneGeo, finMat);
        bud.scale.setScalar(coneScale);
        bud.position.copy(snappedP.pos);
        bud.lookAt(snappedP.pos.clone().add(snappedP.norm));
        bud.rotateX(Math.PI * 0.5);
        animWrap.add(bud);
      }

      const miniDorsal = new THREE.Mesh(geos.roundEarFinGeo || geos.falcateDorsal, finSoftMat);
      miniDorsal.scale.set(0.68 * finStageScale, 0.68 * finStageScale, 0.68 * finStageScale);
      miniDorsal.position.set(0, 0.29 * sy, -0.22 * sz);
      animWrap.add(miniDorsal);

      // 복어 옆구리 반폭(0.45) 안쪽인 x = ±0.34에 양 옆 지느러미를 깊숙이 매립!
      leftFinPivot.position.set(-0.34 * sx, -0.03 * sy, 0.06 * sz);
      rightFinPivot.position.set(0.34 * sx, -0.03 * sy, 0.06 * sz);
      const pecSc = 0.85 * finStageScale;
      const earGeo = (finShape === 'sharp')
        ? geos.sweptPectoral
        : (geos.roundEarFinGeo || geos.fanTailFin);
      const lPec = new THREE.Mesh(earGeo, finSoftMat);
      lPec.scale.set(-pecSc, pecSc, pecSc);
      lPec.rotation.y = -0.38;
      leftFinPivot.add(lPec);

      const rPec = new THREE.Mesh(earGeo, finSoftMat);
      rPec.scale.set(pecSc, pecSc, pecSc);
      rPec.rotation.y = 0.38;
      rightFinPivot.add(rPec);
      animWrap.add(leftFinPivot, rightFinPivot);

      // 2단계 청년 이상: 볼 뒤쪽 아래(몸통 안쪽 x=±0.28)에 보조 날개 매립
      addYouthWinglets(animWrap, 0.28, -0.15, -0.16, 0.52, 0.36);
      // 3단계 성체: 정수리 위에 영롱한 로열 크라운 볏 매립
      addAdultRoyalCrest(animWrap, 0.35, 0.14, 0.62);

      // 꼬리지느러미 피벗도 구형 몸통 뒷면 안쪽(z = -0.40)에 매립!
      // 4가지 finShape(basic / sharp / veil / heart) 모두 buildTailFinGeometry를 통해 고유한 단일 꼬리 장착
      tailBasePivot.position.set(0, 0.0, -0.40 * sz);
      tailPivot.position.set(0, 0, -0.02 * sz);
      tailPivot.add(buildTailFinGeometry(0.88, false, false));
      tailBasePivot.add(tailPivot);
      animWrap.add(tailBasePivot);

      addExpressiveEyes(animWrap, 0.27, 0.085, 0.35, 0.072, 0.34, body);
      addFlushSmileMouth(animWrap, -0.03, 0.48, 0.092, body);

      const snappedHead = snapToSurface(
        body,
        new THREE.Vector3(0, 0.52 * sy, 0.12 * sz),
        new THREE.Vector3(0, 0, 0.10 * sz),
        new THREE.Vector3(0, 1, 0.1),
        -0.008
      );
      headMount.position.copy(snappedHead.pos);
      eyeMount.position.set(0, 0.085 * sy, 0.36 * sz);
      eyeSpan = 0.26 * sx;
      eyeScale = 1.04;
      neckMount.position.set(0, -0.25 * sy, 0.22 * sz);
      neckWidth = 0.26 * sx;
      neckDrop = 0.065;
      neckZ = 0.20 * sz;

    } else {
      // 5) 🐢 바다거북 (turtle): '니모를 찾아서'의 아기 거북 스쿼트(Squirt) 스타일!
      // 반짝이는 육각 갑판 돔 등껍질 + 크림 배딱지 + 2등신 아기 거북 머리 + 수평으로 뻗은 두툼한 3D 패들 앞발·뒷발 + 짤막하고 통통한 거북 꼬리!
      const turtleLimbTex = this._getTurtleLimbTexture(bodyHex, finHex);
      const turtleLimbColor = new THREE.Color(bodyHex).lerp(new THREE.Color(finHex), 0.22);
      const turtleLimbMat = new THREE.MeshStandardMaterial({
        map: turtleLimbTex,
        roughness: 0.28,
        metalness: 0.02,
        emissive: turtleLimbColor,
        emissiveIntensity: 0.26
      });
      const turtleAccentMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(finHex),
        emissive: new THREE.Color(finHex),
        emissiveIntensity: 0.34,
        roughness: 0.22,
        metalness: 0.06
      });

      const carapace = new THREE.Mesh(geos.turtleCarapaceGeo, bodyMat);
      carapace.scale.set(sx, sy, sz);
      animWrap.add(carapace);
      secondaryShellMesh = carapace;

      const plastron = new THREE.Mesh(geos.turtlePlastronGeo, bodyMat);
      plastron.scale.set(sx, sy, sz);
      animWrap.add(plastron);

      // 아기 때는 머리가 더 큼직하고 귀여운 2등신 비율(headBoost), 육각 등껍질 무늬 없는 깨끗한 거북 피부 재질(turtleLimbMat) 적용!
      const headBoost = stageNum === 1 ? 1.12 : (stageNum === 2 ? 1.05 : 1.0);
      const headMesh = new THREE.Mesh(geos.turtleHeadGeo, turtleLimbMat);
      headMesh.scale.set(sx * headBoost, sy * headBoost, sz);
      animWrap.add(headMesh);
      primaryBodyMesh = headMesh;

      // 앞지느러미 발(Front Paddle Flippers):
      // 등껍질과 배딱지 사이 앞어깨(x=±0.32, y=-0.05, z=0.10)에서 좌우 수평 방향으로 날개처럼 뻗어 나가는 불투명 3D 패들 발!
      leftFinPivot.position.set(-0.32 * sx, -0.05 * sy, 0.10 * sz);
      rightFinPivot.position.set(0.32 * sx, -0.05 * sy, 0.10 * sz);

      let frontFlipperGeo = geos.turtleFlipperBasic;
      if (finShape === 'sharp' && geos.turtleFlipperSharp) {
        frontFlipperGeo = geos.turtleFlipperSharp;
      } else if (finShape === 'veil' && geos.turtleFlipperVeil) {
        frontFlipperGeo = geos.turtleFlipperVeil;
      } else if (finShape === 'heart' && geos.turtleFlipperHeart) {
        frontFlipperGeo = geos.turtleFlipperHeart;
      }

      const flipSpan = 1.04 * finStageScale;
      const lFlipper = new THREE.Mesh(frontFlipperGeo, turtleLimbMat);
      lFlipper.scale.set(-flipSpan, 1.06, flipSpan);
      lFlipper.rotation.set(0.05, 0.14, 0.08);
      leftFinPivot.add(lFlipper);

      const rFlipper = new THREE.Mesh(frontFlipperGeo, turtleLimbMat);
      rFlipper.scale.set(flipSpan, 1.06, flipSpan);
      rFlipper.rotation.set(0.05, -0.14, -0.08);
      rightFinPivot.add(rFlipper);
      animWrap.add(leftFinPivot, rightFinPivot);

      // 뒷지느러미 발 한 쌍(x=±0.22, y=-0.06, z=-0.34) & 짤막하고 통통한 진짜 거북 꼬리 1개!
      // (기존 물고기 꼬리지느러미 buildTailFinGeometry는 완전 삭제!)
      tailBasePivot.position.set(0, -0.02 * sy, -0.02 * sz);
      if (geos.turtleTailGeo) {
        const tTail = new THREE.Mesh(geos.turtleTailGeo, turtleLimbMat);
        tTail.scale.set(sx, sy, sz);
        tailBasePivot.add(tTail);
      }

      const hindGeo = geos.turtleHindFlipperGeo || geos.turtleFlipperBasic;
      const hindSpan = 0.96 * finStageScale;
      [-1, 1].forEach(side => {
        const hPivot = new THREE.Group();
        hPivot.position.set(side * 0.22 * sx, -0.06 * sy, -0.34 * sz);
        const hMesh = new THREE.Mesh(hindGeo, turtleLimbMat);
        hMesh.scale.set(side * hindSpan, 1.0, hindSpan);
        hMesh.rotation.set(0.04, -side * 0.46, -side * 0.10);
        hPivot.add(hMesh);
        tailBasePivot.add(hPivot);
        evoWingletPivots.push({ pivot: hPivot, side });
      });

      tailPivot.position.set(0, 0.028 * sy, -0.74 * sz);
      let tailTipGeo = geos.miniBasicTailGeo;
      if (finShape === 'sharp' && geos.miniSharpTailGeo) {
        tailTipGeo = geos.miniSharpTailGeo;
      } else if (finShape === 'veil' && geos.miniVeilTailGeo) {
        tailTipGeo = geos.miniVeilTailGeo;
      } else if (finShape === 'heart' && geos.miniHeartGeo) {
        tailTipGeo = geos.miniHeartGeo;
      }
      if (tailTipGeo) {
        const tailCharm = new THREE.Mesh(tailTipGeo, turtleAccentMat);
        tailCharm.scale.setScalar(2.85);
        tailCharm.rotation.x = Math.PI * 0.5;
        tailPivot.add(tailCharm);
      }
      tailBasePivot.add(tailPivot);
      animWrap.add(tailBasePivot);

      // 2단계 청년 이상: 등껍질 가장자리 골드/포인트 보석 장식
      if (stageNum >= 2) {
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          if (Math.cos(ang) > 0.72) continue; // 앞목 부분 제외
          const rimGem = new THREE.Mesh(geos.unitSphere8, turtleAccentMat);
          rimGem.scale.set(0.032, 0.018, 0.032);
          rimGem.position.set(
            Math.sin(ang) * 0.39 * sx,
            0.025 * sy,
            (Math.cos(ang) * 0.42 - 0.06) * sz
          );
          animWrap.add(rimGem);
        }
      }

      // 3단계 성체: 등껍질 정상에 영롱한 산호 크리스탈 엠블럼 볏 (인형 친구 3종·산호섬 착용 시 등껍질 위에 올라타므로 자동 숨김!)
      const isTurtleShellBuddy = (
        accessory === 'otter_buddy' ||
        accessory === 'coral_island' ||
        accessory === 'duck_buddy' ||
        accessory === 'sunglasses' ||
        accessory === 'octopus_buddy' ||
        accessory === 'crown'
      );
      if (stageNum === 3 && !isTurtleShellBuddy && geos.royalCrownCrestGeo) {
        const shellCrest = new THREE.Mesh(geos.royalCrownCrestGeo, veilGlowMat);
        shellCrest.position.set(0, 0.22 * sy, -0.06 * sz);
        shellCrest.scale.setScalar(0.62);
        animWrap.add(shellCrest);
      }

      // 아기 바다거북 얼굴의 초롱초롱한 큰 눈과 귀여운 미소 입매!
      addExpressiveEyes(animWrap, 0.142 * headBoost, 0.080 * headBoost, 0.46, 0.066 * headBoost, 0.30, headMesh);
      addFlushSmileMouth(animWrap, 0.006 * headBoost, 0.61, 0.084 * headBoost, headMesh);

      // 바다거북은 인형 친구 3종(노란 오리·꼬마문어·아기 해달) 또는 등 위의 산호섬 착용 시 넓은 돔 등껍질 꼭대기 위에 안착되고,
      // 모자·화관·리본은 거북이 머리 정수리 위에 딱 맞게 안착!
      if (isTurtleShellBuddy) {
        const snappedShellTop = snapToSurface(
          carapace,
          new THREE.Vector3(0, 0.45 * sy, -0.05 * sz),
          new THREE.Vector3(0, 0, -0.05 * sz),
          new THREE.Vector3(0, 1, 0),
          -0.006
        );
        headMount.position.copy(snappedShellTop.pos);
      } else {
        const snappedTurtleHead = snapToSurface(
          headMesh,
          new THREE.Vector3(0, 0.36 * sy, 0.42 * sz),
          new THREE.Vector3(0, 0.04 * sy, 0.40 * sz),
          new THREE.Vector3(0, 1, 0.12),
          -0.006
        );
        headMount.position.copy(snappedTurtleHead.pos);
      }
      eyeMount.position.set(0, 0.080 * sy * headBoost, 0.47 * sz);
      eyeSpan = 0.142 * sx * headBoost;
      eyeScale = 0.88 * headBoost;
      neckMount.position.set(0, -0.045 * sy, 0.36 * sz);
      neckWidth = 0.148 * sx * headBoost;
      neckDrop = 0.042;
      neckZ = 0.14 * sz;
    }

    animWrap.add(headMount, eyeMount, neckMount);

    // ── 성체 특별 장식 (accessory) 고퀄리티 3D 조형 & 어종별 표면 밀착 피팅 ──
    const isShellMountedTurtleBuddy = (
      species === 'turtle' && (
        accessory === 'otter_buddy' ||
        accessory === 'coral_island' ||
        accessory === 'duck_buddy' ||
        accessory === 'sunglasses' ||
        accessory === 'octopus_buddy' ||
        accessory === 'crown'
      )
    );
    const accScale = isShellMountedTurtleBuddy
      ? 1.02
      : ((species === 'turtle' && accessory !== 'otter_buddy')
          ? 0.78
          : (species === 'manta' ? 0.88 : 1.0));

    if (accessory === 'duck_buddy' || accessory === 'sunglasses') {
      // 노란 오리 친구 (duck_buddy): 물고기 정수리 위에 하늘색 튜브를 끼고 통통하게 올라탄 3D 아기 고무오리 친구!
      const duckGrp = new THREE.Group();
      const duckYellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.26,
        roughness: 0.28
      });
      const beakOrangeMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.24,
        roughness: 0.30
      });
      const tubeBlueMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.25,
        roughness: 0.24
      });
      const cheekPinkMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });

      // 하늘색 미니 튜브
      const swimTube = new THREE.Mesh(geos.unitTorusThick16, tubeBlueMat);
      swimTube.scale.set(0.088, 0.088, 0.068);
      swimTube.rotation.x = Math.PI * 0.5;
      swimTube.position.set(0, 0.018, 0);
      duckGrp.add(swimTube);

      // 오리 통통한 몸통 & 위로 쫑긋 들린 꽁지
      const dBody = new THREE.Mesh(geos.unitSphere12, duckYellowMat);
      dBody.scale.set(0.068, 0.052, 0.078);
      dBody.position.set(0, 0.042, -0.008);
      duckGrp.add(dBody);

      const dTail = new THREE.Mesh(geos.unitCone8, duckYellowMat);
      dTail.scale.set(0.026, 0.042, 0.026);
      dTail.position.set(0, 0.062, -0.072);
      dTail.rotation.x = -0.68;
      duckGrp.add(dTail);

      // 동글동글 오리 머리 & 정수리 귀여운 바보털 한 가닥
      const dHead = new THREE.Mesh(geos.unitSphere12, duckYellowMat);
      dHead.scale.set(0.058, 0.056, 0.058);
      dHead.position.set(0, 0.102, 0.024);
      duckGrp.add(dHead);

      const tuft = new THREE.Mesh(geos.unitSphere8, duckYellowMat);
      tuft.scale.set(0.014, 0.028, 0.014);
      tuft.position.set(0, 0.158, 0.020);
      tuft.rotation.x = -0.25;
      duckGrp.add(tuft);

      // 납작하고 귀여운 오렌지 부리
      const dBeak = new THREE.Mesh(geos.unitSphere8, beakOrangeMat);
      dBeak.scale.set(0.034, 0.015, 0.032);
      dBeak.position.set(0, 0.095, 0.078);
      duckGrp.add(dBeak);

      // 양옆 미니 날개, 초롱초롱 눈동자 & 핑크 볼터치
      [-1, 1].forEach(side => {
        const wing = new THREE.Mesh(geos.unitSphere8, duckYellowMat);
        wing.scale.set(0.018, 0.032, 0.048);
        wing.position.set(side * 0.066, 0.050, -0.006);
        wing.rotation.z = -side * 0.22;

        const dEye = new THREE.Mesh(geos.unitSphere8, eyeDarkMat);
        dEye.scale.setScalar(0.012);
        dEye.position.set(side * 0.034, 0.110, 0.068);

        const dShine = new THREE.Mesh(geos.unitSphere8, eyeHighlightMat);
        dShine.scale.setScalar(0.005);
        dShine.position.set(side * 0.032, 0.114, 0.076);

        const dCheek = new THREE.Mesh(geos.unitSphere8, cheekPinkMat);
        dCheek.scale.set(0.014, 0.009, 0.008);
        dCheek.position.set(side * 0.042, 0.096, 0.065);

        duckGrp.add(wing, dEye, dShine, dCheek);
      });

      duckGrp.scale.setScalar(isShellMountedTurtleBuddy ? 1.02 : accScale * 1.05);
      headMount.add(duckGrp);

    } else if (accessory === 'sailor_hat' || accessory === 'pirate_hat') {
      // 마린 세일러 베레모: 정수리 곡면에 밀착되는 네이비 밴드 & 화이트 베레 돔 + 입체 황금 닻(Anchor) 엠블럼 + 하늘색 폼폼 & V컷 세일러 테일
      const hatGrp = new THREE.Group();
      const whiteWoolMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.16, roughness: 0.38, metalness: 0.02 });
      const navyBandMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x172554, emissiveIntensity: 0.18, roughness: 0.34, metalness: 0.08 });
      const skyPomMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.28, roughness: 0.30 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.36, roughness: 0.18, metalness: 0.80 });

      const band = new THREE.Mesh(geos.unitCyl8, navyBandMat);
      band.scale.set(0.152, 0.052, 0.152);
      band.position.y = 0.014;
      hatGrp.add(band);

      const goldRim = new THREE.Mesh(geos.unitTorus16, goldMat);
      goldRim.scale.setScalar(0.154);
      goldRim.rotation.x = Math.PI * 0.5;
      goldRim.position.y = 0.036;
      hatGrp.add(goldRim);

      const beretDome = new THREE.Mesh(geos.unitSphere12, whiteWoolMat);
      beretDome.scale.set(0.195 * 1.08, 0.195 * 0.50, 0.195 * 1.05);
      beretDome.position.set(0.014, 0.064, -0.008);
      beretDome.rotation.z = -0.09;
      hatGrp.add(beretDome);

      const pompom = new THREE.Mesh(geos.unitSphere8, skyPomMat);
      pompom.scale.setScalar(0.034);
      pompom.position.set(0.020, 0.158, -0.008);
      hatGrp.add(pompom);

      // 정면 입체 황금 마린 닻(Anchor) 엠블럼 (고리 + 기둥 + 가로바 + 닻갈고리)
      const anchorRing = new THREE.Mesh(geos.unitTorus16, goldMat);
      anchorRing.scale.setScalar(0.016);
      anchorRing.position.set(0, 0.042, 0.156);
      const anchorShaft = new THREE.Mesh(geos.unitCyl8, goldMat);
      anchorShaft.scale.set(0.006, 0.042, 0.006);
      anchorShaft.position.set(0, 0.018, 0.157);
      const anchorCross = new THREE.Mesh(geos.unitCyl8, goldMat);
      anchorCross.scale.set(0.005, 0.032, 0.005);
      anchorCross.rotation.z = Math.PI * 0.5;
      anchorCross.position.set(0, 0.028, 0.158);
      const anchorFluke = new THREE.Mesh(geos.unitTorusArch16, goldMat);
      anchorFluke.scale.set(0.022, 0.016, 0.020);
      anchorFluke.rotation.z = Math.PI;
      anchorFluke.position.set(0, 0.008, 0.157);
      hatGrp.add(anchorRing, anchorShaft, anchorCross, anchorFluke);

      [-1, 1].forEach(side => {
        const tail = new THREE.Mesh(geos.unitBox, navyBandMat);
        tail.scale.set(0.030, 0.096, 0.008);
        tail.position.set(side * 0.026, -0.024, -0.154);
        tail.rotation.z = side * 0.24;
        tail.rotation.x = 0.26;
        hatGrp.add(tail);

        const tailStripe = new THREE.Mesh(geos.unitBox, goldMat);
        tailStripe.scale.set(0.031, 0.012, 0.009);
        tailStripe.position.set(side * 0.035, -0.056, -0.164);
        tailStripe.rotation.z = side * 0.24;
        tailStripe.rotation.x = 0.26;
        hatGrp.add(tailStripe);
      });
      hatGrp.rotation.z = -0.08;
      hatGrp.scale.setScalar(accScale);
      headMount.add(hatGrp);

    } else if (accessory === 'octopus_buddy' || accessory === 'crown') {
      // 복숭아 꼬마문어 (octopus_buddy): 정수리(바다거북은 등껍질!) 위에 말랑하게 앉아 있는 복숭아빛 아기 문어 친구 (동글동글 8개 다리 & 뽀뽀 입모양)
      const octoGrp = new THREE.Group();
      const octoPinkMat = new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.26,
        roughness: 0.28
      });
      const octoLightMat = new THREE.MeshStandardMaterial({
        color: 0xfecdd3,
        emissive: 0xfda4af,
        emissiveIntensity: 0.24,
        roughness: 0.30
      });
      const yellowStarMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.35,
        roughness: 0.20
      });

      // 말랑하고 둥근 문어 머리 돔
      const oDome = new THREE.Mesh(geos.unitSphere12, octoPinkMat);
      oDome.scale.set(0.088, 0.078, 0.086);
      oDome.position.set(0, 0.072, 0);
      octoGrp.add(oDome);

      // 머리 옆에 앙증맞게 붙은 미니 노란 별핀
      const miniStarPin = new THREE.Mesh(geos.unitOcta0, yellowStarMat);
      miniStarPin.scale.setScalar(0.022);
      miniStarPin.position.set(0.068, 0.112, 0.036);
      octoGrp.add(miniStarPin);

      // 8개의 올망졸망한 복숭아 문어 다리 링
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const leg = new THREE.Mesh(geos.unitSphere8, i % 2 === 0 ? octoPinkMat : octoLightMat);
        leg.scale.set(0.032, 0.022, 0.038);
        leg.position.set(Math.cos(a) * 0.078, 0.018, Math.sin(a) * 0.078);
        leg.rotation.y = -a;
        octoGrp.add(leg);
      }

      // 동그란 뽀뽀 입('3') 노즐
      const poutNozzle = new THREE.Mesh(geos.unitTorusThick16, octoLightMat);
      poutNozzle.scale.setScalar(0.016);
      poutNozzle.position.set(0, 0.056, 0.084);
      octoGrp.add(poutNozzle);

      // 초롱초롱 눈동자 & 하이라이트
      [-1, 1].forEach(side => {
        const oEye = new THREE.Mesh(geos.unitSphere8, eyeDarkMat);
        oEye.scale.setScalar(0.013);
        oEye.position.set(side * 0.036, 0.072, 0.078);

        const oShine = new THREE.Mesh(geos.unitSphere8, eyeHighlightMat);
        oShine.scale.setScalar(0.005);
        oShine.position.set(side * 0.033, 0.076, 0.087);
        octoGrp.add(oEye, oShine);
      });

      octoGrp.scale.setScalar(isShellMountedTurtleBuddy ? 1.02 : accScale * 1.05);
      headMount.add(octoGrp);

    } else if (accessory === 'flower_crown') {
      // 산호 꽃화관: 5송이의 입체 파스텔 꽃잎과 진주 이슬이 정수리를 포근하게 감쌈
      const fcGrp = new THREE.Group();
      const vineMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.45 });
      const pearlDewMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 0.30, roughness: 0.15 });
      const petalColors = [0xfda4af, 0xfef08a, 0x99f6e4, 0xd8b4fe, 0xfb7185];

      const vineRing = new THREE.Mesh(geos.unitTorus16, vineMat);
      vineRing.scale.set(0.148, 0.148, 0.09);
      vineRing.rotation.x = Math.PI * 0.5;
      vineRing.position.y = 0.010;
      fcGrp.add(vineRing);

      for (let f = 0; f < 5; f++) {
        const ang = (f / 5) * Math.PI * 2 + Math.PI * 0.5;
        const flw = new THREE.Group();
        flw.position.set(Math.cos(ang) * 0.148, 0.022, Math.sin(ang) * 0.148);
        flw.lookAt(Math.cos(ang) * 0.35, 0.11, Math.sin(ang) * 0.35);

        const pMat = new THREE.MeshStandardMaterial({
          color: petalColors[f % petalColors.length],
          emissive: petalColors[f % petalColors.length],
          emissiveIntensity: 0.18,
          roughness: 0.32
        });
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(geos.unitSphere8, pMat);
          petal.scale.set(0.024, 0.024 * 0.85, 0.024 * 0.45);
          petal.position.set(Math.cos(pa) * 0.026, Math.sin(pa) * 0.026, 0);
          flw.add(petal);
        }
        const pistil = new THREE.Mesh(geos.unitSphere8, pearlDewMat);
        pistil.scale.setScalar(0.016);
        pistil.position.z = 0.008;
        flw.add(pistil);
        fcGrp.add(flw);

        const midAng = ang + Math.PI / 5;
        const dew = new THREE.Mesh(geos.unitSphere8, pearlDewMat);
        dew.scale.setScalar(0.016);
        dew.position.set(Math.cos(midAng) * 0.150, 0.018, Math.sin(midAng) * 0.150);
        fcGrp.add(dew);
      }
      fcGrp.scale.setScalar(accScale);
      headMount.add(fcGrp);

    } else if (accessory === 'otter_buddy') {
      // 아기 해달 친구: 물고기 머리(바다거북은 넓은 등껍질!) 위에 포근히 엎드려 분홍 조개를 안고 있는 3D 아기 해달 인형!
      const otterGrp = new THREE.Group();
      const furMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.48 });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42 });
      const clamPinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xfb7185, emissiveIntensity: 0.22, roughness: 0.30 });

      const oBody = new THREE.Mesh(geos.unitSphere12, furMat);
      oBody.scale.set(0.075 * 0.98, 0.075 * 0.68, 0.075 * 1.38);
      oBody.position.set(0, 0.036, -0.02);
      otterGrp.add(oBody);

      const oHead = new THREE.Mesh(geos.unitSphere12, furMat);
      oHead.scale.set(0.068 * 1.08, 0.068 * 0.94, 0.068 * 0.98);
      oHead.position.set(0, 0.076, 0.075);
      otterGrp.add(oHead);

      const muzzle = new THREE.Mesh(geos.unitSphere8, creamMat);
      muzzle.scale.set(0.036 * 1.15, 0.036 * 0.82, 0.036 * 0.75);
      muzzle.position.set(0, 0.064, 0.132);
      otterGrp.add(muzzle);

      const nose = new THREE.Mesh(geos.unitSphere8, eyeDarkMat);
      nose.scale.setScalar(0.013);
      nose.position.set(0, 0.074, 0.155);
      otterGrp.add(nose);

      [-1, 1].forEach(side => {
        const ear = new THREE.Mesh(geos.unitSphere8, furMat);
        ear.scale.setScalar(0.020);
        ear.position.set(side * 0.058, 0.116, 0.065);
        const oEye = new THREE.Mesh(geos.unitSphere8, eyeDarkMat);
        oEye.scale.setScalar(0.012);
        oEye.position.set(side * 0.032, 0.086, 0.132);
        const paw = new THREE.Mesh(geos.unitSphere8, creamMat);
        paw.scale.setScalar(0.022);
        paw.position.set(side * 0.034, 0.028, 0.105);
        otterGrp.add(ear, oEye, paw);
      });

      const miniClam = new THREE.Mesh(geos.unitSphere8, clamPinkMat);
      miniClam.scale.set(0.025 * 1.2, 0.025 * 0.85, 0.025 * 0.55);
      miniClam.position.set(0, 0.032, 0.122);
      otterGrp.add(miniClam);

      otterGrp.scale.setScalar(species === 'turtle' ? 1.08 : accScale);
      headMount.add(otterGrp);

    } else if (accessory === 'pearl_necklace') {
      // 영롱 진주 조개 목걸이: 어종별 앞목/가슴 곡면(만타 앞가슴 V넥, 바다거북 앞목 카라, 물범·상어·복어 앞가슴)에 13개 진주 알을 100% 밀착 투영!
      const neckGrp = new THREE.Group();
      const pMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 0.34,
        roughness: 0.10,
        metalness: 0.25
      });
      const clamPendMat = new THREE.MeshStandardMaterial({
        color: 0xfda4af,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.28,
        roughness: 0.20,
        metalness: 0.18
      });
      const goldStarMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xca8a04,
        emissiveIntensity: 0.32,
        roughness: 0.18,
        metalness: 0.80
      });

      const baseNeckPos = neckMount.position.clone();
      if (species === 'manta') {
        baseNeckPos.set(0, -0.048 * sy, 0.24 * sz);
      } else if (species === 'turtle') {
        baseNeckPos.set(0, -0.028 * sy, 0.37 * sz);
      }
      neckMount.position.set(0, 0, 0);
      const beadCount = 13;
      let centerBeadPos = new THREE.Vector3(0, baseNeckPos.y - neckDrop, baseNeckPos.z + neckZ);
      let centerBeadNorm = new THREE.Vector3(0, -0.4, 0.92).normalize();

      for (let i = 0; i < beadCount; i++) {
        const u = (i / (beadCount - 1)) * 2 - 1; // -1(좌측 목선) ~ +1(우측 목선)
        const ang = u * Math.PI * (species === 'turtle' ? 0.44 : (species === 'manta' ? 0.46 : 0.52));
        const widthSpan = species === 'turtle' ? neckWidth * 0.96 : (species === 'manta' ? neckWidth * 0.98 : neckWidth * 1.15);
        const rawBx = Math.sin(ang) * widthSpan;
        const rawBy = baseNeckPos.y - (1 - u * u) * (species === 'manta' ? neckDrop * 0.68 : neckDrop);
        const rawBz = baseNeckPos.z + Math.cos(ang) * (species === 'turtle' ? neckZ * 0.92 : neckZ);
        const rawBead = new THREE.Vector3(rawBx, rawBy, rawBz);
        const inwardTarget = species === 'manta'
          ? new THREE.Vector3(rawBx * 0.65, 0.02 * sy, baseNeckPos.z - 0.04)
          : (species === 'turtle'
              ? new THREE.Vector3(0, 0.04 * sy, 0.38 * sz)
              : new THREE.Vector3(0, baseNeckPos.y + 0.04, baseNeckPos.z - 0.06));
        const fallbackN = new THREE.Vector3(Math.sin(ang) * 0.6, -0.35, Math.cos(ang) * 0.7).normalize();
        const snappedBead = snapToSurface(primaryBodyMesh, rawBead, inwardTarget, fallbackN, 0.015);

        const isCenter = Math.abs(u) < 0.08;
        if (isCenter) {
          centerBeadPos.copy(snappedBead.pos);
          centerBeadNorm.copy(snappedBead.norm);
        }
        const bead = new THREE.Mesh(geos.unitSphere8, pMat);
        bead.scale.setScalar(isCenter ? 0.029 : 0.022);
        bead.position.copy(snappedBead.pos);
        neckGrp.add(bead);

        // 중앙 양옆에 반짝이는 미니 골드 스타 참 장식
        if (i === 4 || i === 8) {
          const starCharm = new THREE.Mesh(geos.unitOcta0, goldStarMat);
          starCharm.scale.setScalar(0.022);
          starCharm.position.copy(snappedBead.pos).addScaledVector(snappedBead.norm, 0.008);
          starCharm.position.y -= 0.018;
          neckGrp.add(starCharm);
        }
      }
      // 중앙 입체 분홍 조개 + 진주 코어 펜던트
      const pendantShell = new THREE.Mesh(geos.unitSphere8, clamPendMat);
      pendantShell.scale.set(0.042, 0.034, 0.020);
      pendantShell.position.copy(centerBeadPos).addScaledVector(centerBeadNorm, 0.010);
      pendantShell.position.y -= 0.026;
      pendantShell.lookAt(pendantShell.position.clone().add(centerBeadNorm));
      neckGrp.add(pendantShell);

      const pendantCore = new THREE.Mesh(geos.unitSphere8, pMat);
      pendantCore.scale.setScalar(0.018);
      pendantCore.position.copy(pendantShell.position).addScaledVector(centerBeadNorm, 0.012);
      neckGrp.add(pendantCore);

      neckMount.add(neckGrp);

    } else if (accessory === 'ribbon') {
      // 실크 나비 리본: 통통한 이중 레이어 입체 나비 날개 + 진주 하트 코어 매듭 + 두 갈래 실크 테일!
      // 어종별 가장 사랑스러운 위치에 맞춤 장착 (하프물범: 앞가슴 나비 보타이 / 만타: 토끼귀 옆 리본핀 / 상어·복어·거북: 살짝 기울인 왕리본 머리핀!)
      const ribGrp = new THREE.Group();
      const ribMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.28,
        roughness: 0.24
      });
      const ribInnerMat = new THREE.MeshStandardMaterial({
        color: 0xfecdd3,
        emissive: 0xfb7185,
        emissiveIntensity: 0.24,
        roughness: 0.26
      });
      const centerPearlMat = new THREE.MeshStandardMaterial({
        color: 0xfff1f2,
        emissive: 0xfef08a,
        emissiveIntensity: 0.34,
        roughness: 0.12,
        metalness: 0.18
      });

      const centerKnot = new THREE.Mesh(geos.unitSphere12, centerPearlMat);
      centerKnot.scale.set(0.038, 0.036, 0.032);
      ribGrp.add(centerKnot);

      [-1, 1].forEach(side => {
        // 상단 통통한 메인 리본 날개
        const upperWing = new THREE.Mesh(geos.unitSphere12, ribMat);
        upperWing.scale.set(0.072, 0.048, 0.028);
        upperWing.position.set(side * 0.064, 0.016, 0.0);
        upperWing.rotation.z = side * 0.22;
        upperWing.rotation.y = -side * 0.14;
        ribGrp.add(upperWing);

        // 하단 겹주름 서브 리본 날개
        const lowerWing = new THREE.Mesh(geos.unitSphere12, ribMat);
        lowerWing.scale.set(0.056, 0.036, 0.024);
        lowerWing.position.set(side * 0.052, -0.010, -0.004);
        lowerWing.rotation.z = -side * 0.18;
        ribGrp.add(lowerWing);

        // 리본 안쪽 파스텔 핑크 입체 주름 하이라이트
        const innerPleat = new THREE.Mesh(geos.unitSphere8, ribInnerMat);
        innerPleat.scale.set(0.042, 0.022, 0.030);
        innerPleat.position.set(side * 0.048, 0.008, 0.006);
        innerPleat.rotation.z = side * 0.12;
        ribGrp.add(innerPleat);

        // 아래로 살랑이는 실크 리본 테일
        const tail = new THREE.Mesh(geos.unitCone8, ribMat);
        tail.scale.set(0.028, 0.095, 0.014);
        tail.position.set(side * 0.042, -0.054, 0.006);
        tail.rotation.z = side * 0.38;
        ribGrp.add(tail);
      });

      if (species === 'seal') {
        // 하프물범(seal): 뽀얀 앞목·가슴 중앙에 나비 보타이(Bowtie Choker)로 착 밀착!
        neckMount.position.set(0, 0, 0);
        const snappedBow = snapToSurface(
          primaryBodyMesh,
          new THREE.Vector3(0, -0.045 * sy, 0.48 * sz),
          new THREE.Vector3(0, 0.04 * sy, 0.26 * sz),
          new THREE.Vector3(0, -0.28, 0.96).normalize(),
          0.016
        );
        ribGrp.position.copy(snappedBow.pos);
        ribGrp.lookAt(snappedBow.pos.clone().add(snappedBow.norm));
        ribGrp.scale.setScalar(0.94);
        neckMount.add(ribGrp);
      } else if (species === 'manta') {
        // 만타가오리(manta): 오른쪽 토끼귀 안테나 뿌리 바로 옆에 귀엽게 꽂은 귀 리본 핀!
        ribGrp.position.set(0.105 * sx, 0.032 * sy, 0.125 * sz);
        ribGrp.rotation.set(-0.22, 0.24, -0.28);
        ribGrp.scale.setScalar(0.86);
        headMount.add(ribGrp);
      } else {
        // 상어·복어·바다거북: 정수리 옆쪽에 살짝 기울여 꽂은 왕리본 머리핀!
        ribGrp.position.set(0.046, 0.024, 0.018);
        ribGrp.rotation.set(-0.10, 0.12, -0.22);
        ribGrp.scale.setScalar(accScale * 1.02);
        headMount.add(ribGrp);
      }

    } else if (accessory === 'captain_hat') {
      // 1) 상어 전용 스페셜 해금 장식 — 해적선장 모자 & 크림슨 선장 반다나 세트(captain_hat):
      // 상어 이마 곡면에 빈틈없이 밀착되는 블랙&골드 바이콘 해적선장 모자 + 목/앞가슴을 감싸는 크림슨 선장 스카프 & 황금 닻 메달리온!
      const capGrp = new THREE.Group();
      const blackVelvetMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x1e293b,
        emissiveIntensity: 0.25,
        roughness: 0.36,
        metalness: 0.12
      });
      const royalGoldMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.42,
        roughness: 0.16,
        metalness: 0.85
      });
      const crimsonBandMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0xbe123c,
        emissiveIntensity: 0.28,
        roughness: 0.30
      });
      const cyanGemMat = new THREE.MeshBasicMaterial({ color: 0x00f2fe });

      // 머리에 밀착되는 크림슨&골드 선장 헤드밴드
      const baseBand = new THREE.Mesh(geos.unitCyl8, crimsonBandMat);
      baseBand.scale.set(0.162, 0.048, 0.162);
      baseBand.position.y = 0.008;
      capGrp.add(baseBand);

      const goldTrimRing = new THREE.Mesh(geos.unitTorus16, royalGoldMat);
      goldTrimRing.scale.setScalar(0.164);
      goldTrimRing.rotation.x = Math.PI * 0.5;
      goldTrimRing.position.y = 0.028;
      capGrp.add(goldTrimRing);

      // 선장 모자 중앙 크라운 돔 & 좌우로 웅장하게 솟은 바이콘/트라이콘 날개 브림
      const crownDome = new THREE.Mesh(geos.unitSphere12, blackVelvetMat);
      crownDome.scale.set(0.175, 0.105, 0.165);
      crownDome.position.set(0, 0.054, 0);
      capGrp.add(crownDome);

      [-1, 1].forEach(side => {
        const wingBrim = new THREE.Mesh(geos.unitSphere12, blackVelvetMat);
        wingBrim.scale.set(0.24, 0.085, 0.068);
        wingBrim.position.set(side * 0.065, 0.072, 0.015);
        wingBrim.rotation.z = side * 0.38;
        wingBrim.rotation.y = -side * 0.18;
        capGrp.add(wingBrim);

        const goldArch = new THREE.Mesh(geos.unitTorusArch16, royalGoldMat);
        goldArch.scale.set(0.19, 0.11, 0.08);
        goldArch.position.set(side * 0.055, 0.061, 0.032);
        goldArch.rotation.z = -side * 0.28;
        capGrp.add(goldArch);
      });

      // 정면 황금 닻(Anchor) 엠블럼 & 사파이어 코어
      const anchorRing = new THREE.Mesh(geos.unitTorus16, royalGoldMat);
      anchorRing.scale.setScalar(0.022);
      anchorRing.position.set(0, 0.104, 0.168);
      const anchorShaft = new THREE.Mesh(geos.unitCyl8, royalGoldMat);
      anchorShaft.scale.set(0.009, 0.068, 0.009);
      anchorShaft.position.set(0, 0.064, 0.170);
      const anchorCross = new THREE.Mesh(geos.unitCyl8, royalGoldMat);
      anchorCross.scale.set(0.007, 0.048, 0.007);
      anchorCross.rotation.z = Math.PI * 0.5;
      anchorCross.position.set(0, 0.080, 0.172);
      const anchorFluke = new THREE.Mesh(geos.unitTorusArch16, royalGoldMat);
      anchorFluke.scale.set(0.034, 0.026, 0.032);
      anchorFluke.rotation.z = Math.PI;
      anchorFluke.position.set(0, 0.050, 0.170);
      const anchorCore = new THREE.Mesh(geos.unitOcta0, cyanGemMat);
      anchorCore.scale.setScalar(0.018);
      anchorCore.position.set(0, 0.068, 0.180);
      capGrp.add(anchorRing, anchorShaft, anchorCross, anchorFluke, anchorCore);

      // 선장 모자 옆에 꽂힌 시안·화이트 깃털 장식
      if (geos.palmFrondGeo) {
        const plume = new THREE.Mesh(geos.palmFrondGeo, veilGlowMat);
        plume.scale.setScalar(1.35);
        plume.position.set(0.12, 0.076, 0.02);
        plume.rotation.set(0.25, -0.35, 0.65);
        capGrp.add(plume);
      }
      capGrp.rotation.x = 0.10;
      capGrp.scale.setScalar(accScale);
      headMount.add(capGrp);

      // 상어 전용: 지느러미 모양에 상관없이 앞가슴/목선에 100% 밀착되는 크림슨 해적선장 스카프 & 황금 사파이어 메달리온!
      if (species === 'shark') {
        const bandanaGrp = new THREE.Group();
        const baseNeckPos = neckMount.position.clone();
        neckMount.position.set(0, 0, 0);
        const scarfCount = 11;
        let centerScarfPos = new THREE.Vector3(0, baseNeckPos.y - neckDrop, baseNeckPos.z + neckZ);
        let centerScarfNorm = new THREE.Vector3(0, -0.42, 0.91).normalize();

        for (let i = 0; i < scarfCount; i++) {
          const u = (i / (scarfCount - 1)) * 2 - 1;
          const ang = u * Math.PI * 0.50;
          const rawBx = Math.sin(ang) * neckWidth * 1.12;
          const rawBy = baseNeckPos.y - (1 - u * u) * neckDrop;
          const rawBz = baseNeckPos.z + Math.cos(ang) * neckZ;
          const snappedNode = snapToSurface(
            primaryBodyMesh,
            new THREE.Vector3(rawBx, rawBy, rawBz),
            new THREE.Vector3(0, baseNeckPos.y + 0.05, baseNeckPos.z - 0.06),
            new THREE.Vector3(Math.sin(ang) * 0.6, -0.35, Math.cos(ang) * 0.7).normalize(),
            0.015
          );
          if (Math.abs(u) < 0.08) {
            centerScarfPos.copy(snappedNode.pos);
            centerScarfNorm.copy(snappedNode.norm);
          }
          const fold = new THREE.Mesh(geos.unitSphere8, crimsonBandMat);
          fold.scale.set(0.034, 0.024, 0.028);
          fold.position.copy(snappedNode.pos);
          fold.lookAt(snappedNode.pos.clone().add(snappedNode.norm));
          bandanaGrp.add(fold);
        }

        // 앞가슴 삼각 크림슨 반다나 케이프 & 황금 선장 메달리온
        const bib = new THREE.Mesh(geos.unitCone8, crimsonBandMat);
        bib.scale.set(0.068, 0.085, 0.024);
        bib.position.copy(centerScarfPos).addScaledVector(centerScarfNorm, 0.008);
        bib.position.y -= 0.028;
        bib.rotation.x = Math.PI;
        bandanaGrp.add(bib);

        const medalRing = new THREE.Mesh(geos.unitTorusThick16, royalGoldMat);
        medalRing.scale.setScalar(0.026);
        medalRing.position.copy(centerScarfPos).addScaledVector(centerScarfNorm, 0.020);
        medalRing.position.y -= 0.018;
        medalRing.lookAt(medalRing.position.clone().add(centerScarfNorm));
        bandanaGrp.add(medalRing);

        const medalGem = new THREE.Mesh(geos.unitOcta0, cyanGemMat);
        medalGem.scale.setScalar(0.018);
        medalGem.position.copy(medalRing.position).addScaledVector(centerScarfNorm, 0.008);
        bandanaGrp.add(medalGem);

        neckMount.add(bandanaGrp);
      }

    } else if (accessory === 'wing_jewel') {
      // 2) 만타가오리 전용 스페셜 해금 장식 — 날개 보석 체인(wing_jewel):
      // 만타의 넓은 양쪽 날개 앞전과 이마를 따라 우아하게 드리워지는 황금 체인 + 중앙 아쿠아 사파이어 보석과 양 날개 끝 골드 참!
      const jewelGrp = new THREE.Group();
      const goldChainMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xca8a04,
        emissiveIntensity: 0.44,
        roughness: 0.14,
        metalness: 0.85
      });
      const sapphireMat = new THREE.MeshStandardMaterial({
        color: 0x00f2fe,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.08,
        metalness: 0.30
      });
      const amethystMat = new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xa21caf,
        emissiveIntensity: 0.45,
        roughness: 0.12
      });

      // 이마 중앙 황금 베젤 & 대형 아쿠아 사파이어 보석
      const centerBezel = new THREE.Mesh(geos.unitTorusThick16, goldChainMat);
      centerBezel.scale.set(0.058, 0.058, 0.032);
      centerBezel.rotation.x = Math.PI * 0.5;
      centerBezel.position.set(0, 0.018, 0.06);
      const centerSapphire = new THREE.Mesh(geos.unitOcta0, sapphireMat);
      centerSapphire.scale.set(0.052, 0.036, 0.064);
      centerSapphire.position.set(0, 0.028, 0.06);
      headMount.add(centerBezel, centerSapphire);

      // 양쪽 날개 앞전을 따라 표면에 착 밀착되어 흐르는 황금 진주 & 사파이어 체인
      [-1, 1].forEach(side => {
        for (let b = 1; b <= 9; b++) {
          const u = b / 9;
          const rawX = side * (0.08 + u * 0.56) * sx;
          const rawZ = (0.24 - Math.pow(u, 1.15) * 0.34 - Math.sin(u * Math.PI) * 0.04) * sz;
          const rawPos = new THREE.Vector3(rawX, 0.22 * sy, rawZ);
          const snapped = snapToSurface(
            primaryBodyMesh,
            rawPos,
            new THREE.Vector3(rawX * 0.85, -0.05 * sy, rawZ),
            new THREE.Vector3(0, 1, 0.15),
            0.012
          );
          const isGemNode = (b % 3 === 0);
          const chainNode = new THREE.Mesh(
            isGemNode ? geos.unitOcta0 : geos.unitSphere8,
            isGemNode ? (b === 6 ? amethystMat : sapphireMat) : goldChainMat
          );
          chainNode.scale.setScalar(isGemNode ? 0.030 : 0.021);
          chainNode.position.copy(snapped.pos);
          jewelGrp.add(chainNode);
        }
      });
      animWrap.add(jewelGrp);

      // 양 날개 끝(leftWingTipPivot / rightWingTipPivot)에서 날갯짓과 함께 흔들리는 골드 링 & 사파이어 참!
      [
        { piv: leftWingTipPivot, side: -1 },
        { piv: rightWingTipPivot, side: 1 }
      ].forEach(({ piv, side }) => {
        if (!piv) return;
        const tipCharm = new THREE.Group();
        tipCharm.position.set(side * 0.22 * sx, 0.01 * sy, -0.04 * sz);
        const ring = new THREE.Mesh(geos.unitTorusThick16, goldChainMat);
        ring.scale.setScalar(0.036);
        ring.rotation.x = Math.PI * 0.5;
        const dropGem = new THREE.Mesh(geos.unitOcta0, sapphireMat);
        dropGem.scale.set(0.032, 0.052, 0.032);
        dropGem.position.set(0, -0.042, 0);
        const subStar = new THREE.Mesh(geos.unitOcta0, goldChainMat);
        subStar.scale.setScalar(0.022);
        subStar.position.set(side * 0.035, 0.012, 0);
        tipCharm.add(ring, dropGem, subStar);
        piv.add(tipCharm);
      });

    } else if (accessory === 'moon_cap') {
      // 3) 하프물범 전용 스페셜 해금 장식 — 달님 잠옷모자 & 양털 구름 귀마개·머플러 세트(moon_cap):
      // 아기 물범의 동그란 머리를 포근히 감싸는 구름 퍼프 밴드 + 양볼 위쪽 폭신한 양털 귀마개 + 뒤로 예쁘게 젖혀진 달님 나이트캡 + 목을 감싸는 구름 초승달 머플러!
      const moonCapGrp = new THREE.Group();
      const nightBlueMat = new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x2563eb,
        emissiveIntensity: 0.32,
        roughness: 0.34,
        metalness: 0.06
      });
      const fluffyCloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe0f2fe,
        emissiveIntensity: 0.30,
        roughness: 0.40
      });
      const pastelPinkEarMat = new THREE.MeshStandardMaterial({
        color: 0xfda4af,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.22,
        roughness: 0.36
      });
      const moonGoldMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.52,
        roughness: 0.16,
        metalness: 0.78
      });

      // 포근한 구름 퍼프 모자 테두리 (이마 곡면에 들뜸 없이 밀착)
      const baseCuff = new THREE.Mesh(geos.unitTorusThick16, fluffyCloudMat);
      baseCuff.scale.set(0.138, 0.138, 0.095);
      baseCuff.rotation.x = Math.PI * 0.5;
      baseCuff.position.y = 0.008;
      moonCapGrp.add(baseCuff);

      for (let c = 0; c < 10; c++) {
        const ca = (c / 10) * Math.PI * 2;
        const puff = new THREE.Mesh(geos.unitSphere8, fluffyCloudMat);
        puff.scale.set(0.038, 0.030, 0.038);
        puff.position.set(Math.cos(ca) * 0.135, 0.010, Math.sin(ca) * 0.135);
        moonCapGrp.add(puff);
      }

      // 양옆 관자놀이/볼 위쪽을 포근하게 감싸는 양털 구름 귀마개(Fluffy Cloud Earmuffs) & 파스텔 블루 헤드밴드 아치
      const earmuffArch = new THREE.Mesh(geos.unitTorusArch16, nightBlueMat);
      earmuffArch.scale.set(0.158, 0.088, 0.125);
      earmuffArch.position.set(0, 0.004, 0.008);
      moonCapGrp.add(earmuffArch);

      [-1, 1].forEach(side => {
        const muffPad = new THREE.Mesh(geos.unitSphere12, fluffyCloudMat);
        muffPad.scale.set(0.036, 0.052, 0.048);
        muffPad.position.set(side * 0.158, -0.022, 0.012);
        muffPad.rotation.z = side * 0.18;
        moonCapGrp.add(muffPad);

        const muffAccent = new THREE.Mesh(geos.unitSphere8, pastelPinkEarMat);
        muffAccent.scale.set(0.020, 0.032, 0.030);
        muffAccent.position.set(side * 0.176, -0.022, 0.012);
        muffAccent.rotation.z = side * 0.18;
        moonCapGrp.add(muffAccent);
      });

      // 부드럽게 뒤로 젖혀진 파스텔 블루 나이트캡 고깔 & 황금 별 장식
      if (geos.moonNightcapConeGeo) {
        const capCone = new THREE.Mesh(geos.moonNightcapConeGeo, nightBlueMat);
        moonCapGrp.add(capCone);
      }
      const starCoords = [
        [0.0, 0.062, 0.108],
        [-0.072, 0.052, 0.078],
        [0.068, 0.082, 0.058],
        [0.024, 0.118, -0.025]
      ];
      starCoords.forEach(([sx0, sy0, sz0]) => {
        const st = new THREE.Mesh(geos.unitOcta0, moonGoldMat);
        st.scale.setScalar(0.018);
        st.position.set(sx0, sy0, sz0);
        moonCapGrp.add(st);
      });

      // 모자 끝(0.128, 0.098, -0.145)에서 살랑거리는 구름 방울 & 입체 황금 초승달 참!
      const tipPom = new THREE.Mesh(geos.unitSphere8, fluffyCloudMat);
      tipPom.scale.setScalar(0.026);
      tipPom.position.set(0.128, 0.098, -0.145);
      moonCapGrp.add(tipPom);

      const tasselPivot = new THREE.Group();
      tasselPivot.position.set(0.128, 0.098, -0.145);
      const cord = new THREE.Mesh(geos.unitCyl8, moonGoldMat);
      cord.scale.set(0.005, 0.034, 0.005);
      cord.position.y = -0.018;
      tasselPivot.add(cord);

      if (geos.crescentMoonCharmGeo) {
        const crescent = new THREE.Mesh(geos.crescentMoonCharmGeo, moonGoldMat);
        crescent.scale.setScalar(1.32);
        crescent.position.set(0, -0.050, 0);
        tasselPivot.add(crescent);
      }
      const miniStar = new THREE.Mesh(geos.unitOcta0, fluffyCloudMat);
      miniStar.scale.setScalar(0.015);
      miniStar.position.set(0.012, -0.050, 0);
      tasselPivot.add(miniStar);

      moonCapGrp.add(tasselPivot);
      streamerPivots.push(tasselPivot);

      moonCapGrp.rotation.set(-0.08, 0.06, -0.14);
      moonCapGrp.scale.setScalar(accScale * 1.04);
      headMount.add(moonCapGrp);

      // 하프물범(seal) 전용: 목을 포근히 감싸는 하늘색 양털 구름 머플러 & 미니 초승달 방울 펜던트 세트!
      if (species === 'seal') {
        const mufflerGrp = new THREE.Group();
        const baseNeckPos = neckMount.position.clone();
        neckMount.position.set(0, 0, 0);
        const puffCount = 11;
        let centerMuffPos = new THREE.Vector3(0, baseNeckPos.y - neckDrop, baseNeckPos.z + neckZ);
        let centerMuffNorm = new THREE.Vector3(0, -0.35, 0.94).normalize();

        for (let i = 0; i < puffCount; i++) {
          const u = (i / (puffCount - 1)) * 2 - 1;
          const ang = u * Math.PI * 0.48;
          const rawBx = Math.sin(ang) * neckWidth * 1.10;
          const rawBy = baseNeckPos.y - (1 - u * u) * (neckDrop * 0.85);
          const rawBz = baseNeckPos.z + Math.cos(ang) * neckZ;
          const snappedPuff = snapToSurface(
            primaryBodyMesh,
            new THREE.Vector3(rawBx, rawBy, rawBz),
            new THREE.Vector3(0, baseNeckPos.y + 0.05, baseNeckPos.z - 0.05),
            new THREE.Vector3(Math.sin(ang) * 0.6, -0.32, Math.cos(ang) * 0.72).normalize(),
            0.018
          );
          if (Math.abs(u) < 0.08) {
            centerMuffPos.copy(snappedPuff.pos);
            centerMuffNorm.copy(snappedPuff.norm);
          }
          const mPuff = new THREE.Mesh(geos.unitSphere8, i % 2 === 0 ? fluffyCloudMat : nightBlueMat);
          mPuff.scale.set(0.036, 0.028, 0.032);
          mPuff.position.copy(snappedPuff.pos);
          mufflerGrp.add(mPuff);
        }

        const bellBall = new THREE.Mesh(geos.unitSphere8, moonGoldMat);
        bellBall.scale.setScalar(0.022);
        bellBall.position.copy(centerMuffPos).addScaledVector(centerMuffNorm, 0.014);
        bellBall.position.y -= 0.022;
        mufflerGrp.add(bellBall);

        neckMount.add(mufflerGrp);
      }

    } else if (accessory === 'angel_halo') {
      // 4) 가시 복어 전용 스페셜 해금 장식 — 천사 헤일로(angel_halo):
      // 동글동글한 복어 머리 위에서 황금빛으로 빛나는 입체 천사 링(Halo) + 복어 양옆 볼 뒤에 달린 앙증맞은 순백의 미니 천사 날개 한 쌍!
      const haloGrp = new THREE.Group();
      const haloGoldMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.72,
        roughness: 0.10,
        metalness: 0.65
      });
      const haloGlowMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const angelWingMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfce7f3,
        emissiveIntensity: 0.36,
        roughness: 0.22,
        metalness: 0.04
      });

      const haloRing = new THREE.Mesh(geos.unitTorus16, haloGoldMat);
      haloRing.scale.set(0.165, 0.165, 0.18);
      haloRing.rotation.x = Math.PI * 0.5 - 0.12;
      haloRing.position.set(0, 0.105, 0.02);
      haloGrp.add(haloRing);

      const haloOuterGlow = new THREE.Mesh(geos.unitTorusThick16, haloGlowMat);
      haloOuterGlow.scale.set(0.172, 0.172, 0.14);
      haloOuterGlow.rotation.x = Math.PI * 0.5 - 0.12;
      haloOuterGlow.position.set(0, 0.105, 0.02);
      haloGrp.add(haloOuterGlow);

      for (let s = 0; s < 4; s++) {
        const sa = (s / 4) * Math.PI * 2 + Math.PI * 0.25;
        const spark = new THREE.Mesh(geos.unitOcta0, haloGoldMat);
        spark.scale.setScalar(0.024);
        spark.position.set(Math.cos(sa) * 0.168, 0.105 + Math.sin(sa) * 0.02, 0.02 + Math.sin(sa) * 0.168);
        haloGrp.add(spark);
      }
      haloGrp.scale.setScalar(accScale);
      headMount.add(haloGrp);

      // 양옆 볼 뒤쪽 등판에 달린 순백의 3단 깃털 미니 천사 날개 한 쌍!
      [-1, 1].forEach(side => {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.34 * sx, 0.16 * sy, -0.06 * sz);
        for (let f = 0; f < 3; f++) {
          const feather = new THREE.Mesh(geos.coralFlowerPetalGeo || geos.unitSphere12, angelWingMat);
          const fScale = (1.35 - f * 0.22) * finStageScale;
          feather.scale.set(side * fScale * 1.4, fScale * 1.1, fScale * 1.8);
          feather.position.set(side * (0.02 + f * 0.015), 0.04 - f * 0.038, -f * 0.022);
          feather.rotation.set(0.22 + f * 0.12, -side * (0.35 + f * 0.08), side * (0.45 - f * 0.18));
          wingPivot.add(feather);
        }
        animWrap.add(wingPivot);
        evoWingletPivots.push({ pivot: wingPivot, side });
      });

    } else if (accessory === 'coral_island') {
      // 5) 바다거북 전용 스페셜 해금 장식 — 등 위의 산호섬(coral_island):
      // 바다거북의 넓은 등껍질 꼭대기 위에 찰떡같이 안착된 판타지 미니 산호섬 (분홍·민트 입체 산호초 + 미니 야자 새싹 + 빛나는 황금 진주 조개)!
      const islandGrp = new THREE.Group();
      const sandMat = new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.18,
        roughness: 0.52
      });
      const mossMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.24,
        roughness: 0.38
      });
      const pinkCoralMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xe11d48,
        emissiveIntensity: 0.32,
        roughness: 0.28
      });
      const mintCoralMat = new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x0d9488,
        emissiveIntensity: 0.32,
        roughness: 0.26
      });
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x92400e,
        roughness: 0.55
      });
      const pearlGlowMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 0.65,
        roughness: 0.08,
        metalness: 0.25
      });

      // 등껍질 꼭대기 곡면에 폭신하게 안착되는 모래섬 & 에메랄드 잔디 베이스
      const sandBase = new THREE.Mesh(geos.unitSphere12, sandMat);
      sandBase.scale.set(0.21, 0.052, 0.21);
      sandBase.position.set(0, 0.015, 0);
      islandGrp.add(sandBase);

      const mossTop = new THREE.Mesh(geos.unitSphere12, mossMat);
      mossTop.scale.set(0.175, 0.042, 0.175);
      mossTop.position.set(0, 0.032, -0.01);
      islandGrp.add(mossTop);

      // 미니 야자수 줄기 + 4장 야자 잎사귀 + 황금 코코넛 열매
      const palmTrunk = new THREE.Mesh(geos.coralBranchGeo || geos.unitCyl8, trunkMat);
      palmTrunk.scale.set(0.95, 1.25, 0.95);
      palmTrunk.position.set(-0.02, 0.035, -0.02);
      islandGrp.add(palmTrunk);

      for (let f = 0; f < 4; f++) {
        const fa = (f / 4) * Math.PI * 2 + 0.4;
        const frond = new THREE.Mesh(geos.palmFrondGeo || geos.unitBox, mossMat);
        frond.position.set(-0.012, 0.195, -0.015);
        frond.rotation.y = fa;
        frond.rotation.z = -0.18;
        islandGrp.add(frond);
      }

      // 분홍 사슴뿔 산호초 & 민트 방울 산호초
      if (geos.coralBranchGeo) {
        const c1 = new THREE.Mesh(geos.coralBranchGeo, pinkCoralMat);
        c1.scale.setScalar(0.92);
        c1.position.set(-0.095, 0.032, 0.035);
        c1.rotation.z = 0.28;
        const c2 = new THREE.Mesh(geos.coralBranchGeo, pinkCoralMat);
        c2.scale.setScalar(0.68);
        c2.position.set(-0.075, 0.055, 0.045);
        c2.rotation.z = -0.35;
        islandGrp.add(c1, c2);
      }
      for (let m = 0; m < 3; m++) {
        const mOrb = new THREE.Mesh(geos.unitSphere8, mintCoralMat);
        mOrb.scale.setScalar(0.026 - m * 0.004);
        mOrb.position.set(0.095 - m * 0.022, 0.048 + m * 0.018, -0.045 + m * 0.018);
        islandGrp.add(mOrb);
      }

      // 산호섬 앞쪽에 반짝이는 황금 진주 조개!
      const clamBot = new THREE.Mesh(geos.unitSphere8, pinkCoralMat);
      clamBot.scale.set(0.045, 0.016, 0.038);
      clamBot.position.set(0.045, 0.042, 0.075);
      const clamTop = new THREE.Mesh(geos.unitSphere8, pinkCoralMat);
      clamTop.scale.set(0.045, 0.016, 0.038);
      clamTop.position.set(0.045, 0.062, 0.055);
      clamTop.rotation.x = -0.75;
      const islandPearl = new THREE.Mesh(geos.unitSphere8, pearlGlowMat);
      islandPearl.scale.setScalar(0.024);
      islandPearl.position.set(0.045, 0.052, 0.072);
      islandGrp.add(clamBot, clamTop, islandPearl);

      islandGrp.scale.setScalar(species === 'turtle' ? 1.12 : accScale);
      headMount.add(islandGrp);
    }

    // ── 성체 헤엄 오라 이펙트 (aura): 기본 4종 + 5종 개체별 보물 해금 각성 오라 5종! ──
    const auraGroup = new THREE.Group();
    const auraNodes = [];
    const specialAuraIds = new Set(['abyss_storm', 'aurora_wings', 'sun_prism', 'candy_pop', 'emerald_bloom']);

    if (aura !== 'none' && specialAuraIds.has(aura)) {
      const makeVividAuraMat = (hex, opacity = 0.94, emissiveBoost = 1.15) => new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: emissiveBoost,
        roughness: 0.14,
        metalness: 0.05,
        transparent: true,
        opacity,
        toneMapped: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide
      });
      const makeSilkRibbonMat = (hex, opacity = 0.32) => new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      if (!this._softAuraRadialGlowTex) {
        const bakeFn = typeof this.createBakedTexture === 'function'
          ? this.createBakedTexture.bind(this)
          : window.Game.createBakedTexture;
        this._softAuraRadialGlowTex = bakeFn(64, 64, (ctx, w, h) => {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const r = w * 0.5;
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
          grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
          grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.24)');
          grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.05)');
          grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        });
      }

      const attachSoftColorGlow = (targetMesh, hexColor, haloRadius = 0.095, haloOpacity = 0.42) => {
        if (!targetMesh) return null;
        if (!this._auraHaloMatCache) this._auraHaloMatCache = new Map();
        const key = `radial_${hexColor}_${haloOpacity}`;
        let hMat = this._auraHaloMatCache.get(key);
        if (!hMat) {
          hMat = new THREE.SpriteMaterial({
            map: this._softAuraRadialGlowTex,
            color: hexColor,
            transparent: true,
            opacity: haloOpacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          this._auraHaloMatCache.set(key, hMat);
        }
        const halo = new THREE.Sprite(hMat);
        const spriteSize = haloRadius * 3.1;
        halo.scale.set(spriteSize, spriteSize, 1);
        targetMesh.add(halo);
        return halo;
      };

      if (aura === 'abyss_storm') {
        // 1) 🦈 상어 전용 보물 해금 각성 오라 — '제왕의 번개폭풍'(abyss_storm):
        // 백화(White-out) 없는 선명한 고유 색감(NormalBlending + MeshStandardMaterial) + 슬림한 나선 스트리머 리본 2가닥 + 28개 아담한 3D 지그재그 번개 칼날!
        const aquaBoltMat = makeVividAuraMat(0x0284c7, 0.94);
        const cyanBoltMat = makeVividAuraMat(0x06b6d4, 0.94);
        const goldBoltMat = makeVividAuraMat(0xf59e0b, 0.95);
        const ribbonMatA = makeSilkRibbonMat(0x0284c7, 0.32);
        const ribbonMatB = makeSilkRibbonMat(0xd97706, 0.32);

        // 물보라 이중 나선 스트리머 리본 2가닥
        if (geos.stormVortexRibbonGeo) {
          [1, -1].forEach((strand, rIdx) => {
            const ribMesh = new THREE.Mesh(geos.stormVortexRibbonGeo, rIdx === 0 ? ribbonMatA : ribbonMatB);
            if (strand < 0) ribMesh.scale.x = -1;
            auraGroup.add(ribMesh);
            auraNodes.push({
              mesh: ribMesh,
              auraType: 'abyss_storm',
              isVortexRibbon: true,
              strand,
              baseScale: 0.92,
              phase: rIdx * Math.PI
            });
          });
        }

        // 28개의 아담한 3D 지그재그 번개 칼날
        const boltCount = 28;
        for (let i = 0; i < boltCount; i++) {
          const mat = (i % 3 === 0) ? goldBoltMat : ((i % 3 === 1) ? cyanBoltMat : aquaBoltMat);
          const boltMesh = new THREE.Mesh(geos.lightningBoltGeo || geos.unitOcta0, mat);
          const baseScale = (i % 3 === 0) ? 0.66 : 0.52;
          boltMesh.scale.setScalar(baseScale);
          if (i % 2 === 0) {
            attachSoftColorGlow(boltMesh, (i % 3 === 0) ? 0xf59e0b : 0x0ea5e9, 0.11, 0.42);
          }
          auraGroup.add(boltMesh);
          auraNodes.push({
            mesh: boltMesh,
            mat,
            auraType: 'abyss_storm',
            isVortexRibbon: false,
            strand: (i % 2 === 0) ? 1 : -1,
            baseScale,
            phase: (i / boltCount) * Math.PI * 2,
            speed: 3.1 + (i % 4) * 0.38,
            radius: 0.34 + (i % 4) * 0.08
          });
        }

      } else if (aura === 'aurora_wings') {
        // 2) 🛸 만타가오리 전용 보물 해금 각성 오라 — '오로라 은하날개'(aurora_wings):
        // 양쪽 날개 끝과 꼬리에서 휘날리는 4가닥 반투명 비단 오로라 리본 + 양 날개 가로폭을 따라 펼쳐진 30개 아기자기한 십자 별결정(starburstUnitGeo)!
        const emeraldMat = makeVividAuraMat(0x10b981, 0.94);
        const purpleMat = makeVividAuraMat(0xd946ef, 0.94);
        const goldStarMat = makeVividAuraMat(0xf59e0b, 0.95);
        const auroraRibbonMatL = makeSilkRibbonMat(0x059669, 0.32);
        const auroraRibbonMatR = makeSilkRibbonMat(0xc026d3, 0.32);

        // 양 날개 끝 & 꼬리 양옆에서 휘날리는 4가닥 오로라 빛줄기 리본
        if (geos.auroraWingStreamerGeo) {
          const ribbonAnchors = [
            { x: -0.68, y: 0.02, z: -0.05, scale: 0.72, mat: auroraRibbonMatL, side: -1 },
            { x: 0.68, y: 0.02, z: -0.05, scale: 0.72, mat: auroraRibbonMatR, side: 1 },
            { x: -0.32, y: 0.01, z: -0.24, scale: 0.58, mat: auroraRibbonMatR, side: -1 },
            { x: 0.32, y: 0.01, z: -0.24, scale: 0.58, mat: auroraRibbonMatL, side: 1 }
          ];
          ribbonAnchors.forEach((ra, idx) => {
            const rMesh = new THREE.Mesh(geos.auroraWingStreamerGeo, ra.mat);
            rMesh.scale.set(ra.side * ra.scale, ra.scale, ra.scale);
            rMesh.position.set(ra.x, ra.y, ra.z);
            auraGroup.add(rMesh);
            auraNodes.push({
              mesh: rMesh,
              auraType: 'aurora_wings',
              isAuroraRibbon: true,
              anchorX: ra.x,
              anchorY: ra.y,
              anchorZ: ra.z,
              side: ra.side,
              baseScale: ra.scale,
              phase: idx * 1.2
            });
          });
        }

        // 30개의 아담한 단일 병합 십자 별결정(starburstUnitGeo)
        const starCount = 30;
        const starGeo = geos.starburstUnitGeo || geos.unitOcta0;
        for (let i = 0; i < starCount; i++) {
          const side = (i % 2 === 0) ? -1 : 1;
          const pairIdx = Math.floor(i / 2);
          const spanFrac = (pairIdx + 0.5) / (starCount / 2);
          const spanX = side * (0.20 + spanFrac * 0.76);
          const mat = (i % 3 === 0) ? goldStarMat : ((i % 3 === 1) ? emeraldMat : purpleMat);

          const starMesh = new THREE.Mesh(starGeo, mat);
          const baseScale = 0.068 * (1.12 - spanFrac * 0.22);
          starMesh.scale.setScalar(baseScale);
          attachSoftColorGlow(starMesh, (i % 3 === 0) ? 0xf59e0b : ((i % 3 === 1) ? 0x10b981 : 0xd946ef), 0.95, 0.44);
          auraGroup.add(starMesh);
          auraNodes.push({
            mesh: starMesh,
            mat,
            auraType: 'aurora_wings',
            isAuroraRibbon: false,
            spanX,
            spanFrac,
            side,
            baseScale,
            phase: (i / starCount) * Math.PI * 2,
            speed: 0.78 + (i % 4) * 0.14
          });
        }

      } else if (aura === 'sun_prism') {
        // 3) 🌞 개복치 전용 보물 해금 각성 오라 — '햇살 프리즘'(sun_prism):
        // 30개의 아담하고 선명한 황금 태양 결정(sunBurstUnitGeo)과 육각 크리스탈 프리즘 보석(hexPrismGemGeo)!
        const prismColors = [0xf59e0b, 0xf43f5e, 0x0ea5e9, 0x10b981, 0xa855f7];
        const prismMats = prismColors.map(hex => makeVividAuraMat(hex, 0.94));

        const prismCount = 30;
        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        const sunBurstGeo = geos.sunBurstUnitGeo || geos.unitOcta0;
        const hexGemGeo = geos.hexPrismGemGeo || geos.unitCyl8;
        for (let i = 0; i < prismCount; i++) {
          const yDir = 1 - (i / (prismCount - 1)) * 2;
          const radiusAtY = Math.sqrt(Math.max(0, 1 - yDir * yDir));
          const theta = goldenAngle * i;
          const dirX = Math.cos(theta) * radiusAtY * 0.88;
          const dirY = yDir * 0.98;
          const dirZ = Math.sin(theta) * radiusAtY * 0.98 - 0.12;

          const pMat = prismMats[i % prismMats.length];
          const isSunBurst = (i % 3 === 0);
          const pMesh = new THREE.Mesh(isSunBurst ? sunBurstGeo : hexGemGeo, pMat);
          const baseScale = isSunBurst ? 0.78 : 0.72;
          pMesh.scale.setScalar(baseScale);
          attachSoftColorGlow(pMesh, prismColors[i % prismColors.length], 0.095, 0.42);
          auraGroup.add(pMesh);
          auraNodes.push({
            mesh: pMesh,
            mat: pMat,
            auraType: 'sun_prism',
            dirX,
            dirY,
            dirZ,
            baseScale,
            phase: (i / prismCount),
            speed: 0.52 + (i % 4) * 0.08
          });
        }

      } else if (aura === 'candy_pop') {
        // 4) 🐡 가시 복어 전용 보물 해금 각성 오라 — '별사탕 캔디팝'(candy_pop):
        // 30개의 아기자기한 3D 미니 별사탕 결정(konpeitoUnitGeo) + 3D 미니 하트(miniHeartGeo)가 복어 사방에서 통통 튀어 오르는 연출!
        const candyHexes = [0xec4899, 0x14b8a6, 0xf59e0b, 0xa855f7];
        const candyMats = candyHexes.map(hex => makeVividAuraMat(hex, 0.94));
        const heartPopMat = makeVividAuraMat(0xf43f5e, 0.94);

        const popCount = 30;
        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        const konpeitoGeo = geos.konpeitoUnitGeo || geos.unitSphere8;
        for (let i = 0; i < popCount; i++) {
          const ny = 1 - (i / (popCount - 1)) * 1.85;
          const rAtY = Math.sqrt(Math.max(0.05, 1 - ny * ny));
          const th = goldenAngle * i;
          const nx = Math.cos(th) * rAtY;
          const nz = Math.sin(th) * rAtY - 0.08;

          const isCandyHeart = (i % 3 === 2);
          let popNode;
          let popMat;
          let baseScale = 1.0;

          if (isCandyHeart && geos.miniHeartGeo) {
            popMat = heartPopMat;
            popNode = new THREE.Mesh(geos.miniHeartGeo, popMat);
            baseScale = 1.28;
          } else {
            popMat = candyMats[i % candyMats.length];
            popNode = new THREE.Mesh(konpeitoGeo, popMat);
            baseScale = 1.0;
          }

          popNode.scale.setScalar(baseScale);
          attachSoftColorGlow(popNode, isCandyHeart ? 0xf43f5e : candyHexes[i % candyHexes.length], 0.08, 0.40);
          auraGroup.add(popNode);
          auraNodes.push({
            mesh: popNode,
            mat: popMat,
            auraType: 'candy_pop',
            isCandyHeart,
            nx,
            ny,
            nz,
            baseScale,
            phase: (i / popCount) * Math.PI * 2,
            speed: 3.5 + (i % 4) * 0.36
          });
        }

      } else if (aura === 'emerald_bloom') {
        // 5) 🐢 바다거북 전용 보물 해금 각성 오라 — '산호 꽃바람'(emerald_bloom):
        // 2가닥 에메랄드 바람 리본 + 32개 아기자기한 단일 병합 노드(5잎 산호꽃 16송이 + 에메랄드 나뭇잎 10개 + 황금 반딧불이 6개)!
        const pinkPetalMat = makeVividAuraMat(0xec4899, 0.94);
        const coralPetalMat = makeVividAuraMat(0xf43f5e, 0.94);
        const emeraldLeafMat = makeVividAuraMat(0x10b981, 0.94);
        const fireflyMat = makeVividAuraMat(0xf59e0b, 0.96);
        const breezeRibbonMat = makeSilkRibbonMat(0x059669, 0.32);

        // 양옆 앞발 뒤로 흐르는 에메랄드 꽃바람 리본 2가닥
        if (geos.auroraWingStreamerGeo) {
          [-1, 1].forEach((side, rIdx) => {
            const bRib = new THREE.Mesh(geos.auroraWingStreamerGeo, breezeRibbonMat);
            bRib.scale.set(side * 0.68, 0.68, 0.68);
            bRib.position.set(side * 0.42, 0.0, 0.05);
            auraGroup.add(bRib);
            auraNodes.push({
              mesh: bRib,
              auraType: 'emerald_bloom',
              nodeKind: 'ribbon',
              side,
              baseScale: 0.68,
              phase: rIdx * 0.5,
              speed: 0.45,
              yOffset: 0
            });
          });
        }

        const totalBloomNodes = 32;
        const flowerGeo = geos.coralFlowerUnitGeo || geos.unitSphere8;
        const leafGeo = geos.emeraldLeafGeo || geos.unitOcta0;
        for (let i = 0; i < totalBloomNodes; i++) {
          const side = (i % 2 === 0) ? -1 : 1;
          let nodeMesh;
          let nodeMat;
          let baseScale = 0.78;
          let nodeKind = 'flower';

          if (i < 16) {
            nodeKind = 'flower';
            nodeMat = (i % 2 === 0) ? pinkPetalMat : coralPetalMat;
            nodeMesh = new THREE.Mesh(flowerGeo, nodeMat);
            baseScale = 0.78;
            attachSoftColorGlow(nodeMesh, 0xec4899, 0.095, 0.40);
          } else if (i < 26) {
            nodeKind = 'leaf';
            nodeMat = emeraldLeafMat;
            nodeMesh = new THREE.Mesh(leafGeo, nodeMat);
            baseScale = 0.75;
            attachSoftColorGlow(nodeMesh, 0x10b981, 0.095, 0.40);
          } else {
            nodeKind = 'firefly';
            nodeMat = fireflyMat;
            nodeMesh = new THREE.Mesh(geos.unitSphere8, nodeMat);
            baseScale = 0.056;
            attachSoftColorGlow(nodeMesh, 0xf59e0b, 1.15, 0.48);
          }

          nodeMesh.scale.setScalar(baseScale);
          auraGroup.add(nodeMesh);
          auraNodes.push({
            mesh: nodeMesh,
            mat: nodeMat,
            auraType: 'emerald_bloom',
            nodeKind,
            side,
            baseScale,
            phase: (i / totalBloomNodes),
            speed: 0.44 + (i % 5) * 0.06,
            yOffset: ((i % 5) - 2) * 0.08
          });
        }
      }
      animWrap.add(auraGroup);

    } else if (aura !== 'none') {
      // ── 기본 무료 오라 4종 (electric / bubble / stardust / heart):
      // 눈부신 발광 없는 은은한 반투명 파스텔 톤(NormalBlending, opacity 0.56~0.68)으로 22개의 아기자기한 입자가 몸통과 꼬리 주변을 풍성하게 감도는 기본 효과! ──
      const auraPalettes = {
        electric: { pri: 0x38bdf8, sec: 0xbae6fd, ter: 0x7dd3fc },
        bubble:   { pri: 0xbae6fd, sec: 0xfbcfe8, ter: 0xe0f2fe },
        stardust: { pri: 0xfef08a, sec: 0xddd6fe, ter: 0x99f6e4 },
        heart:    { pri: 0xfb7185, sec: 0xfda4af, ter: 0xfecdd3 }
      };
      const pal = auraPalettes[aura] || auraPalettes.electric;

      const primaryAuraMat = new THREE.MeshBasicMaterial({
        color: pal.pri,
        transparent: true,
        opacity: aura === 'bubble' ? 0.58 : 0.68,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const secondaryAuraMat = new THREE.MeshBasicMaterial({
        color: pal.sec,
        transparent: true,
        opacity: aura === 'bubble' ? 0.56 : 0.64,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const tertiaryAuraMat = new THREE.MeshBasicMaterial({
        color: pal.ter,
        transparent: true,
        opacity: aura === 'bubble' ? 0.54 : 0.60,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      let pGeo;
      let basePartScale = 0.038;
      if (aura === 'heart' && geos.miniHeartGeo) {
        pGeo = geos.miniHeartGeo;
        basePartScale = 0.95;
      } else if (aura === 'electric' || aura === 'stardust') {
        pGeo = geos.unitOcta0;
        basePartScale = 0.038;
      } else {
        pGeo = geos.unitSphere8;
        basePartScale = 0.038;
      }

      const auraCount = 22;
      for (let i = 0; i < auraCount; i++) {
        const pMat = (i % 3 === 0) ? primaryAuraMat : ((i % 3 === 1) ? secondaryAuraMat : tertiaryAuraMat);
        const sizeTier = (i % 3 === 0) ? 1.05 : ((i % 3 === 1) ? 0.88 : 0.74);
        const pMesh = new THREE.Mesh(pGeo, pMat);
        const nodeScale = basePartScale * sizeTier;
        pMesh.scale.setScalar(nodeScale);

        auraGroup.add(pMesh);
        auraNodes.push({
          mesh: pMesh,
          mat: pMat,
          auraType: aura,
          baseScale: nodeScale,
          isHeart: aura === 'heart',
          isBubble: aura === 'bubble',
          isElectric: aura === 'electric',
          isStardust: aura === 'stardust',
          phase: (i / auraCount) * Math.PI * 2,
          speed: 1.12 + (i % 4) * 0.08,
          radius: 0.34 + (i % 5) * 0.055,
          zSpan: 0.64,
          zBias: -0.06 - (i % 5) * 0.05,
          yAmp: 0.12 + (i % 4) * 0.035
        });
      }
      animWrap.add(auraGroup);
    }

    // 클릭 및 직접 문지르기(쓰다듬기) 판정용 투명 구체 (공용 unitSphere8 재사용)
    const hitMesh = new THREE.Mesh(
      geos.unitSphere8,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.scale.setScalar(0.95);
    hitMesh.userData = {
      isSanctuaryCustomFish: true,
      fishId: fishData && fishData.id ? fishData.id : ''
    };
    root.add(hitMesh);

    root.userData = {
      species,
      stage,
      stageNum,
      eyeStyle,
      stageScale,
      baseYOffset,
      baseRotX,
      baseRotZ,
      animWrap,
      tailBasePivot,
      tailPivot,
      leftFinPivot,
      rightFinPivot,
      leftWingTipPivot,
      rightWingTipPivot,
      evoWingletPivots,
      veilFinPivots,
      streamerPivots,
      normalEyeGroups,
      happyEyeArcs,
      blushMeshes,
      mouthMesh,
      auraGroup,
      auraNodes,
      hitMesh
    };
    return root;
  }

  updateMySanctuaryFish(meshRoot, elapsed, speedRatio = 1.0, instState = null) {
    return this.animateCustomFishMesh(meshRoot, elapsed, speedRatio, instState);
  }

  animateCustomFishMesh(meshRoot, elapsed, speedRatio = 1.0, instState = null) {
    if (!meshRoot || !meshRoot.userData) return;
    const ud = meshRoot.userData;
    const sp = (ud.species === 'seadragon' || ud.species === 'turtle')
      ? 'turtle'
      : ((ud.species === 'sunfish' || ud.species === 'seal') ? 'seal' : ud.species);
    const baseY = ud.baseYOffset || 0;
    const baseRx = ud.baseRotX || 0;
    const baseRz = ud.baseRotZ || 0;
    const isPetting = !!(instState && instState.pettingAnimTimer > 0);
    const isEating = !!(instState && instState.eatingAnimTimer > 0);
    const isBarrelRoll = !!(instState && instState.barrelRollTimer > 0);
    const isEvolving = !!(instState && instState.evolvingAnimTimer > 0);
    const isFarewell = !!(instState && instState.farewellAnimTimer > 0);
    const isObservedIdle = !!(instState && instState.isObservedIdle && !isPetting && !isEating && !isBarrelRoll && !isEvolving);
    const wishType = (instState && instState.wishType) || '';

    const freqBoost = (isPetting || isEating || isBarrelRoll || isEvolving || isFarewell)
      ? 1.75
      : (isObservedIdle && wishType === 'swim' ? 1.45 : 1.0);
    const freq = (2.6 + Math.min(1.1, speedRatio * 0.75)) * freqBoost;
    const t = elapsed * freq;

    // 1) 눈웃음(^ ^) 반달눈 전환 및 발그레한 수채화 볼터치·입매 데칼 애니메이션
    const showHappyArc = (ud.eyeStyle === 'smile') || isPetting || isEvolving || isBarrelRoll || isFarewell || (isEating && instState.eatingAnimTimer < 1.5);
    if (Array.isArray(ud.normalEyeGroups)) {
      for (let i = 0; i < ud.normalEyeGroups.length; i++) {
        ud.normalEyeGroups[i].visible = !showHappyArc;
      }
    }
    if (Array.isArray(ud.happyEyeArcs)) {
      for (let i = 0; i < ud.happyEyeArcs.length; i++) {
        ud.happyEyeArcs[i].visible = showHappyArc;
      }
    }
    if (Array.isArray(ud.blushMeshes)) {
      const blushScale = (isPetting || isEating || isEvolving) ? (1.28 + Math.sin(elapsed * 8.0) * 0.12) : 1.0;
      for (let i = 0; i < ud.blushMeshes.length; i++) {
        const bm = ud.blushMeshes[i];
        const bR = (bm.userData && bm.userData.baseRadius) ? bm.userData.baseRadius : 0.05;
        bm.scale.set(bR * 1.15 * blushScale, bR * 0.78 * blushScale, bR * 0.65 * blushScale);
        if (bm.material) {
          bm.material.opacity = (isPetting || isEating || isEvolving) ? 0.94 : 0.84;
        }
      }
    }
    if (ud.mouthMesh) {
      const mUd = ud.mouthMesh.userData || {};
      const mBase = mUd.baseScale || 1.0;
      if (mUd.isFlushDecalMouth) {
        const wantOpenMouth = (isEating && (1.0 - Math.min(1, instState.eatingAnimTimer / 2.2)) < 0.42)
          || (isObservedIdle && wishType === 'feed' && Math.sin(elapsed * 5.6) > 0.15);
        if (ud.mouthMesh.material) {
          const nextTex = wantOpenMouth ? mUd.happyOTex : mUd.smileTex;
          if (nextTex && ud.mouthMesh.material.map !== nextTex) {
            ud.mouthMesh.material.map = nextTex;
            ud.mouthMesh.material.needsUpdate = true;
          }
        }
        const mPulse = isEating
          ? (1.0 + Math.sin(elapsed * 12.0) * 0.18)
          : ((isObservedIdle && wishType === 'feed') ? (1.0 + Math.abs(Math.sin(elapsed * 5.6)) * 0.22) : 1.0);
        ud.mouthMesh.scale.set(mBase * mPulse, mBase * 0.68 * mPulse, mBase * 0.5);
      } else {
        if (isEating) {
          const eatProg = 1.0 - Math.min(1, instState.eatingAnimTimer / 2.2);
          const gulp = eatProg < 0.36 ? (1.0 + Math.sin((eatProg / 0.36) * Math.PI) * 0.85) : 1.0;
          ud.mouthMesh.scale.setScalar(mBase * gulp);
        } else if (isObservedIdle && wishType === 'feed') {
          const munch = 1.0 + Math.abs(Math.sin(elapsed * 5.6)) * 0.42;
          ud.mouthMesh.scale.setScalar(mBase * munch);
        } else {
          ud.mouthMesh.scale.setScalar(mBase);
        }
      }
    }

    // 2) 몸통(animWrap) 교감 모션 (쓰다듬기 부비부비 / 먹이주기 '앙!' & 1.18배 볼·배 부풀림 탄성 바운스 & 360° 백플립 / 물방울 고리 배럴롤 / 진화 축하 회전 / 소원 대기 몸짓)
    if (ud.animWrap) {
      ud.animWrap.scale.set(1, 1, 1);
      ud.animWrap.position.x = 0;
      ud.animWrap.position.z = 0;
      ud.animWrap.rotation.y = 0;

      if (isPetting) {
        const prog = 1.0 - Math.min(1, instState.pettingAnimTimer / 2.2);
        const env = Math.sin(prog * Math.PI);
        ud.animWrap.position.y = baseY + 0.08 * env + Math.sin(prog * Math.PI * 4.0) * 0.06;
        ud.animWrap.position.z = 0.14 * env;
        ud.animWrap.rotation.z = baseRz + Math.sin(prog * Math.PI * 3.0) * 0.30;
        ud.animWrap.rotation.x = baseRx - 0.14 * env + Math.sin(prog * Math.PI * 4.0) * 0.08;
      } else if (isEating) {
        const prog = 1.0 - Math.min(1, instState.eatingAnimTimer / 2.2);
        if (prog < 0.32) {
          const p1 = prog / 0.32;
          ud.animWrap.position.z = Math.sin(p1 * Math.PI) * 0.18;
          ud.animWrap.position.y = baseY + Math.sin(p1 * Math.PI) * 0.08;
          ud.animWrap.rotation.x = baseRx - Math.sin(p1 * Math.PI) * 0.22;
          ud.animWrap.rotation.z = baseRz;
        } else if (prog < 0.58) {
          const p2 = (prog - 0.32) / 0.26;
          const puff = 1.0 + 0.18 * Math.sin(p2 * Math.PI);
          const bounce = Math.sin(p2 * Math.PI * 3.0) * 0.06;
          ud.animWrap.scale.set(puff, puff, 1.0 + 0.10 * Math.sin(p2 * Math.PI));
          ud.animWrap.position.y = baseY + 0.06 + bounce;
          ud.animWrap.rotation.x = baseRx + bounce * 1.2;
          ud.animWrap.rotation.z = baseRz + Math.sin(p2 * Math.PI * 2.0) * 0.14;
        } else {
          const p3 = (prog - 0.58) / 0.42;
          const easeFlip = p3 < 0.5 ? 2 * p3 * p3 : 1 - Math.pow(-2 * p3 + 2, 2) / 2;
          ud.animWrap.position.y = baseY + Math.sin(p3 * Math.PI) * 0.26;
          ud.animWrap.rotation.x = baseRx - easeFlip * Math.PI * 2;
          ud.animWrap.rotation.z = baseRz;
        }
      } else if (isBarrelRoll) {
        const prog = 1.0 - Math.min(1, instState.barrelRollTimer / 0.95);
        const easeRoll = prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
        ud.animWrap.position.y = baseY + Math.sin(prog * Math.PI) * 0.14;
        ud.animWrap.rotation.x = baseRx;
        ud.animWrap.rotation.z = baseRz + easeRoll * Math.PI * 2;
      } else if (isEvolving) {
        const prog = 1.0 - Math.min(1, instState.evolvingAnimTimer / 2.4);
        ud.animWrap.position.y = baseY + Math.sin(prog * Math.PI) * 0.32;
        ud.animWrap.rotation.y = prog * Math.PI * 4.0;
        ud.animWrap.rotation.x = baseRx - Math.sin(prog * Math.PI) * 0.18;
        ud.animWrap.rotation.z = baseRz;
      } else if (isObservedIdle) {
        if (wishType === 'pet') {
          const nudge = Math.max(0, Math.sin(elapsed * 2.8));
          ud.animWrap.position.z = nudge * 0.08;
          ud.animWrap.position.y = baseY + Math.sin(elapsed * 1.8) * 0.03 + nudge * 0.04;
          ud.animWrap.rotation.x = baseRx - nudge * 0.12;
          ud.animWrap.rotation.z = baseRz + Math.sin(elapsed * 1.8) * 0.08;
        } else if (wishType === 'feed') {
          ud.animWrap.position.y = baseY + Math.abs(Math.sin(elapsed * 2.6)) * 0.05;
          ud.animWrap.rotation.x = baseRx - 0.08 + Math.sin(elapsed * 2.6) * 0.08;
          ud.animWrap.rotation.z = baseRz;
        } else {
          ud.animWrap.position.y = baseY + Math.sin(elapsed * 2.4) * 0.05;
          ud.animWrap.rotation.x = baseRx + Math.sin(elapsed * 2.4) * 0.06;
          ud.animWrap.rotation.z = baseRz + Math.cos(elapsed * 2.4) * 0.10;
        }
      } else {
        ud.animWrap.position.y = baseY + Math.sin(elapsed * 1.25) * 0.024;
        if (sp === 'manta') {
          ud.animWrap.rotation.x = baseRx + Math.sin(elapsed * 1.1) * 0.03;
          ud.animWrap.rotation.z = baseRz + Math.cos(elapsed * 0.9) * 0.03;
        } else if (sp === 'turtle') {
          ud.animWrap.rotation.x = baseRx + Math.sin(elapsed * 1.2) * 0.04;
          ud.animWrap.rotation.z = baseRz + Math.cos(elapsed * 0.95) * 0.03;
        } else {
          ud.animWrap.rotation.x = baseRx;
          ud.animWrap.rotation.z = baseRz;
        }
      }
    }

    if (sp === 'manta') {
      const wingAng = Math.sin(elapsed * 1.65 * freqBoost) * 0.15;
      const tipAng = Math.sin(elapsed * 1.65 * freqBoost - 0.75) * 0.12;
      if (ud.leftFinPivot) ud.leftFinPivot.rotation.z = wingAng;
      if (ud.rightFinPivot) ud.rightFinPivot.rotation.z = -wingAng;
      if (ud.leftWingTipPivot) ud.leftWingTipPivot.rotation.z = tipAng;
      if (ud.rightWingTipPivot) ud.rightWingTipPivot.rotation.z = -tipAng;
      if (ud.tailBasePivot) ud.tailBasePivot.rotation.y = Math.sin(t * 0.65) * 0.09;
      if (ud.tailPivot) ud.tailPivot.rotation.y = Math.sin(t * 0.65 - 0.6) * 0.12;
    } else if (sp === 'seal' || sp === 'sunfish') {
      // 🦭 아기 하프물범(seal): 3-Bone 척추(tailBasePivot, tailPivot)의 유연한 상하·좌우 유영 파동 + 앞물갈퀴 노젓기 플랩!
      const flap = Math.sin(t * 0.92) * 0.24;
      const pitch = Math.cos(t * 0.92) * 0.12;
      if (ud.leftFinPivot) {
        ud.leftFinPivot.rotation.z = flap;
        ud.leftFinPivot.rotation.x = pitch;
      }
      if (ud.rightFinPivot) {
        ud.rightFinPivot.rotation.z = -flap;
        ud.rightFinPivot.rotation.x = pitch;
      }
      if (ud.tailBasePivot) {
        ud.tailBasePivot.rotation.y = Math.sin(t * 0.85) * 0.11;
        ud.tailBasePivot.rotation.x = Math.cos(t * 0.85) * 0.06;
      }
      if (ud.tailPivot) {
        ud.tailPivot.rotation.y = Math.sin(t * 0.85 - 0.55) * 0.16;
        ud.tailPivot.rotation.x = Math.cos(t * 0.85 - 0.55) * 0.09;
      }
    } else if (sp === 'turtle') {
      // 🐢 바다거북(turtle): 수평으로 뻗은 3D 패들 앞발의 우아한 날개짓(상하 플랩 + 전후 스트로크 + 피치 회전)!
      const stroke = t * 0.78;
      const flapZ = Math.sin(stroke) * 0.30;
      const sweepY = Math.cos(stroke) * 0.20;
      const pitchX = Math.sin(stroke - 0.45) * 0.15;
      if (ud.leftFinPivot) {
        ud.leftFinPivot.rotation.set(pitchX, sweepY, flapZ);
      }
      if (ud.rightFinPivot) {
        ud.rightFinPivot.rotation.set(pitchX, -sweepY, -flapZ);
      }
      if (ud.tailBasePivot) ud.tailBasePivot.rotation.y = Math.sin(stroke) * 0.07;
      if (ud.tailPivot) ud.tailPivot.rotation.y = Math.sin(stroke - 0.5) * 0.12;
    } else {
      if (ud.tailBasePivot) ud.tailBasePivot.rotation.y = Math.sin(t) * 0.14;
      if (ud.tailPivot) ud.tailPivot.rotation.y = Math.sin(t - 0.65) * 0.22;
      if (ud.leftFinPivot) ud.leftFinPivot.rotation.z = Math.sin(t * 0.85) * 0.12;
      if (ud.rightFinPivot) ud.rightFinPivot.rotation.z = -Math.sin(t * 0.85) * 0.12;
    }

    // 2.5) 2단계 청년 이상 보조 날개/뒷지느러미 발(evoWingletPivots) & 3단계 성체 이중 레이스 베일(veilFinPivots) / 트윈 스트리머(streamerPivots) 위상차 살랑거림
    if (Array.isArray(ud.evoWingletPivots)) {
      for (let i = 0; i < ud.evoWingletPivots.length; i++) {
        const ew = ud.evoWingletPivots[i];
        if (ew && ew.pivot) {
          ew.pivot.rotation.z = ew.side * Math.sin(t * 1.15 - 0.45) * 0.16;
          ew.pivot.rotation.y = ew.side * Math.cos(t * 0.95) * 0.12;
        }
      }
    }
    if (Array.isArray(ud.veilFinPivots)) {
      for (let i = 0; i < ud.veilFinPivots.length; i++) {
        const vp = ud.veilFinPivots[i];
        if (vp) {
          vp.rotation.y = Math.sin(t - 1.05) * 0.26;
        }
      }
    }
    if (Array.isArray(ud.streamerPivots)) {
      for (let i = 0; i < ud.streamerPivots.length; i++) {
        const spv = ud.streamerPivots[i];
        if (spv) {
          spv.rotation.y = Math.sin(t * 1.15 - 1.25 - i * 0.4) * 0.32;
          spv.rotation.z = Math.cos(t * 0.85 - i * 0.6) * 0.12;
        }
      }
    }

    // 3) 성체 헤엄 오라 애니메이션 (기본 4종 + 5종 개체별 보물 해금 각성 오라 전용 모션!)
    if (Array.isArray(ud.auraNodes) && ud.auraNodes.length > 0) {
      for (let i = 0; i < ud.auraNodes.length; i++) {
        const an = ud.auraNodes[i];
        const aType = an.auraType || '';
        if (an.mat && an.mat.emissiveIntensity !== undefined) {
          an.mat.emissiveIntensity = 0.95 + 0.35 * Math.sin(elapsed * 3.2 + (an.phase || 0));
        }

        if (aType === 'abyss_storm') {
          // 🦈 상어 각성 오라(abyss_storm): 시계/반시계 이중 나선 회오리(Double Helix Vortex) & 순간 방전 번쩍임
          if (an.isVortexRibbon) {
            an.mesh.rotation.z = an.strand * elapsed * 3.8 + an.phase;
            const ribPulse = 0.92 + 0.14 * Math.sin(elapsed * 5.0 + an.phase);
            an.mesh.scale.set(an.strand * ribPulse, ribPulse, 1.0);
          } else {
            const flow = ((elapsed * 0.85 + an.phase / (Math.PI * 2)) % 1.0); // 0(머리 앞) -> 1(꼬리 뒤)
            const zPos = 0.52 - flow * 1.68;
            const helixAng = an.strand * (flow * Math.PI * 4.5 - elapsed * an.speed) + an.phase;
            const envR = an.radius * (0.65 + 0.55 * Math.sin(flow * Math.PI));
            const flash = Math.pow(Math.max(0, Math.sin(elapsed * 11.5 + i * 2.3)), 6);
            an.mesh.position.set(
              Math.cos(helixAng) * envR,
              Math.sin(helixAng) * envR * 0.82,
              zPos
            );
            an.mesh.rotation.set(
              Math.sin(helixAng) * 0.6,
              Math.cos(helixAng) * 0.6,
              helixAng + Math.PI * 0.5
            );
            an.mesh.scale.setScalar(an.baseScale * (0.75 + 0.35 * flash));
          }
          continue;
        }

        if (aType === 'aurora_wings') {
          // 🛸 만타 각성 오라(aurora_wings): 양 날개 가로폭(x=±0.2~±0.92)을 따라 펼쳐진 채 날갯짓 리듬에 맞춰 뒤로 흘러내리는 은하수 폭포!
          if (an.isAuroraRibbon) {
            const wingFlap = Math.sin(elapsed * 1.65 * freqBoost - Math.abs(an.anchorX) * 1.4) * 0.16;
            an.mesh.position.set(an.anchorX, an.anchorY + wingFlap, an.anchorZ);
            an.mesh.rotation.y = Math.sin(elapsed * 2.4 + an.phase) * 0.18;
            an.mesh.rotation.x = Math.cos(elapsed * 2.1 + an.phase) * 0.12;
          } else {
            const cascade = ((elapsed * an.speed * 0.55 + an.phase / (Math.PI * 2)) % 1.0);
            const wingLeadZ = 0.20 - an.spanFrac * 0.28;
            const zPos = wingLeadZ - cascade * 1.18;
            const wingWaveY = Math.sin(elapsed * 1.65 * freqBoost - an.spanFrac * 1.8 - cascade * 2.2) * (0.12 + an.spanFrac * 0.14);
            const swayX = an.spanX + Math.sin(cascade * Math.PI * 2.0 + an.phase) * 0.045;
            an.mesh.position.set(swayX, wingWaveY, zPos);
            an.mesh.rotation.z = elapsed * 2.2 * an.side + i;
            an.mesh.rotation.y = Math.sin(elapsed * 1.8 + i) * 0.45;
            const fadeEnvelope = Math.sin(cascade * Math.PI);
            an.mesh.scale.setScalar(an.baseScale * (0.45 + 0.60 * fadeEnvelope));
          }
          continue;
        }

        if (aType === 'sun_prism') {
          // 🌞 개복치 각성 오라(sun_prism): 중심에서 사방으로 햇살처럼 퍼져 나가며 커졌다가 반짝이는 선버스트 방사 파동(Radial Sunburst Bloom)!
          const bloom = ((elapsed * an.speed + an.phase) % 1.0);
          const dist = 0.22 + bloom * 0.78;
          an.mesh.position.set(
            an.dirX * dist,
            an.dirY * dist,
            an.dirZ * dist
          );
          const swell = Math.sin(bloom * Math.PI);
          const shimmer = 1.0 + 0.22 * Math.sin(elapsed * 8.0 + i * 1.7);
          an.mesh.scale.setScalar(an.baseScale * Math.max(0.25, swell * shimmer * 0.85));
          an.mesh.rotation.z = elapsed * 1.8 + i;
          an.mesh.rotation.y = elapsed * 2.4 + i * 0.7;
          continue;
        }

        if (aType === 'candy_pop') {
          // 🐡 가시 복어 각성 오라(candy_pop): 둥근 복어 몸통 표면 사방에서 별사탕과 하트가 통! 통! 튀어 오르는 팝콘 탄성 바운스!
          const bounceArg = elapsed * an.speed + an.phase;
          const hop = Math.abs(Math.sin(bounceArg));
          const dist = 0.42 + hop * 0.36;
          an.mesh.position.set(
            an.nx * dist,
            an.ny * dist + hop * 0.05,
            an.nz * dist
          );
          const popScale = an.baseScale * (0.72 + 0.32 * Math.sin(hop * Math.PI));
          an.mesh.scale.setScalar(popScale);
          if (an.isCandyHeart) {
            an.mesh.rotation.y = elapsed * 3.0 + i;
            an.mesh.rotation.z = Math.sin(bounceArg * 2.0) * 0.32;
          } else {
            an.mesh.rotation.x = elapsed * 2.8 + i;
            an.mesh.rotation.y = elapsed * 3.4 + i * 1.3;
          }
          continue;
        }

        if (aType === 'emerald_bloom') {
          // 🐢 바다거북 각성 오라(emerald_bloom): 양옆 앞발과 등껍질 주변에서 꽃송이와 잎사귀가 자전하며 S자 물결 곡선으로 흩날리는 꽃바람 항적!
          if (an.nodeKind === 'ribbon') {
            an.mesh.rotation.y = Math.sin(elapsed * 2.2 + an.phase * 3.0) * 0.18;
            an.mesh.rotation.z = Math.cos(elapsed * 1.9 + an.phase * 3.0) * 0.14;
            continue;
          }
          const drift = ((elapsed * an.speed + an.phase) % 1.0); // 0(앞발 근처) -> 1(등껍질 뒤쪽 꽃바람 항적)
          const zPos = 0.34 - drift * 1.54;
          const sCurveX = an.side * (0.34 + drift * 0.16) + Math.sin(drift * Math.PI * 2.4 + an.phase * Math.PI * 2) * 0.22;
          const waveY = an.yOffset + Math.cos(drift * Math.PI * 2.0 + an.phase * 2) * 0.16;
          an.mesh.position.set(sCurveX, waveY, zPos);

          const breezeScale = Math.sin(drift * Math.PI);
          an.mesh.scale.setScalar(an.baseScale * (0.45 + 0.55 * breezeScale));
          if (an.nodeKind === 'flower') {
            an.mesh.rotation.z = elapsed * 2.6 * an.side + i;
            an.mesh.rotation.x = Math.sin(elapsed * 2.2 + i) * 0.55;
            an.mesh.rotation.y = Math.cos(elapsed * 1.9 + i) * 0.55;
          } else if (an.nodeKind === 'leaf') {
            an.mesh.rotation.set(
              Math.sin(elapsed * 2.5 + i) * 0.8,
              elapsed * 2.2 + i,
              Math.cos(elapsed * 2.0 + i) * 0.6
            );
          }
          continue;
        }

        // 기본 무료 오라 4종 (electric / bubble / stardust / heart): 22개 아기자기한 입자들의 풍성하고 은은한 모션
        const a = elapsed * an.speed + an.phase;
        const spiralZ = (an.zBias || 0) + Math.sin(elapsed * 1.05 + an.phase) * an.zSpan;
        const rPulse = an.radius * (0.90 + 0.14 * Math.cos(elapsed * 1.5 + i));

        let floatY;
        if (an.isBubble) {
          const riseCycle = ((elapsed * 0.45 + an.phase * 0.35) % 1.0);
          floatY = -0.16 + riseCycle * 0.36 + Math.sin(a * 1.1) * (an.yAmp * 0.45);
        } else if (an.isHeart) {
          floatY = Math.sin(a * 1.1) * an.yAmp + Math.abs(Math.sin(elapsed * 2.4 + i)) * 0.04;
        } else {
          floatY = Math.sin(a * 1.1) * an.yAmp;
        }

        an.mesh.position.set(
          Math.cos(a) * rPulse,
          floatY,
          spiralZ
        );

        const pulse = 0.86 + 0.18 * Math.sin(elapsed * 2.4 + an.phase * 2.0);
        const baseS = an.baseScale || (an.isHeart ? 0.95 : 0.038);
        an.mesh.scale.setScalar(baseS * pulse);

        if (an.isHeart) {
          an.mesh.rotation.y = elapsed * 1.6 + i;
          an.mesh.rotation.z = Math.sin(elapsed * 2.0 + i) * 0.15;
        } else if (!an.isBubble) {
          const rotSpd = 1.6;
          an.mesh.rotation.x = elapsed * rotSpd + i;
          an.mesh.rotation.y = elapsed * (rotSpd * 1.15) + i;
        }
      }
    }
  }
}

window.Game.IslandOceanWorld = IslandOceanWorld;
