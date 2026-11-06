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

// 거대한 집이나 개발이 아닌, 내가 좋아하는 파라솔·의자·해먹·조개 몇 개로 애착을 갖는 소박한 나만의 해변 아지트 소품 7종
const SANCTUARY_DECOR_CATALOG = [
  { id: 'parasol', icon: '🏖️', label: '해변 파라솔', primary: '#e89384', secondary: '#faf4ea', footprintRadius: 1.48, labelHeight: 2.68 },
  { id: 'beach_chair', icon: '🪑', label: '해변 캔버스의자', primary: '#78c9d8', secondary: '#dfc298', isChair: true, footprintRadius: 0.96, labelHeight: 1.18 },
  { id: 'hammock', icon: '🏝️', label: '해변 해먹', primary: '#f3d8b6', secondary: '#7fd6cb', isChair: true, footprintRadius: 1.38, labelHeight: 1.24 },
  { id: 'shell_set', icon: '🐚', label: '아기자기 조개들', primary: '#f6a6be', secondary: '#ffe8d6', footprintRadius: 0.62, labelHeight: 0.62 },
  { id: 'linen_towel', icon: '🧺', label: '린넨 비치타올', primary: '#8ad4c8', secondary: '#fffaf2', isChair: true, footprintRadius: 1.16, labelHeight: 0.56 },
  { id: 'wood_table', icon: '🪵', label: '작은 유목탁자', primary: '#cfb08a', secondary: '#64dfdf', footprintRadius: 0.68, labelHeight: 0.88 },
  { id: 'glass_lantern', icon: '🕯️', label: '바다유리 작은등', primary: '#80e5de', secondary: '#fff5d6', footprintRadius: 0.56, labelHeight: 0.78 }
];
const SANCTUARY_LEGACY_DECOR_MAP = {
  clam_bed: 'beach_chair',
  rainbow_coral: 'shell_set',
  pearl_lamp: 'glass_lantern',
  fan_arch: 'parasol',
  star_fountain: 'linen_towel',
  crystal_table: 'wood_table'
};
window.Game.SANCTUARY_DECOR_CATALOG = SANCTUARY_DECOR_CATALOG;

class IslandOceanWorld {
  constructor(scene) {
    this.scene = scene;
    this.WATER_LEVEL = 0.0;
    this.PUBLIC_MAX_RADIUS = 94.0;
    this.REALM_MAX_RADIUS = 23.5;
    this.SANCTUARY_MAX_RADIUS = 10.8;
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
    this._buildIslandProps();
    this._buildIcebergRest(-42.0, -38.0);
    this._buildHotSpringShelter();
    try { this._buildCoralSanctuary(); } catch (e) { console.warn('Sanctuary build warning:', e); }
    try { this._buildSecretUnderwaterSpots(); } catch (e) { console.warn('Secret spots warning:', e); }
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

    // 넓어진 해변(19.26m) 바깥(31.5, 32.5)에 24석이 단 1cm도 묻히지 않고 100% 온전히 드러나도록 완전 평탄화!
    const dSpring = Math.hypot(x - 31.5, z - 32.5);
    if (dSpring < 19.8) {
      const springFlatY = -5.85;
      if (dSpring <= 13.4) {
        return springFlatY;
      }
      const u = (dSpring - 13.4) / (19.8 - 13.4);
      const w = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return springFlatY * (1 - w) + baseH * w;
    }

    return baseH;
  }

  _getRealmGroundHeight(spaceId, x, z) {
    const r = Math.hypot(x, z);
    if (spaceId === 'my_sanctuary') {
      // 나만의 작은 해변 모래톱 아지트: 맑은 하늘과 잔잔한 파도가 감싸는 아담한 개인 모래섬(해안선 반경 약 11.36m)
      const angle = Math.atan2(z, x);
      const coveWave = Math.sin(angle * 3 + 0.5) * 0.34 + Math.cos(angle * 4 - 0.4) * 0.20;
      const rCove = Math.max(0, r + coveWave * Math.min(1, r / 5));
      if (rCove <= 8.6) {
        const t = rCove / 8.6;
        return 0.86 - t * t * 0.22;
      }
      if (rCove <= 16.4) {
        const t = (rCove - 8.6) / (16.4 - 8.6);
        const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
        return 0.64 * (1 - s) + (-1.65) * s;
      }
      const tOut = Math.min(1, (rCove - 16.4) / 16.0);
      return -1.65 - tOut * 1.15;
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
      if (this.hotSpring.warmLight && !isPublic) this.hotSpring.warmLight.visible = false;
    }
    if (this.iceberg && this.iceberg.group) {
      this.iceberg.group.visible = isPublic;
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
    const key = `MP82|${isCoralMat ? 1 : 0}|${softHex}|${mapId}|${emHex}|${extra.emissiveIntensity || 0}|${extra.roughness || 0.56}|${extra.side || 0}|${extra.transparent ? 1 : 0}|${extra.opacity !== undefined ? extra.opacity : 1}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const cleanExtra = Object.assign({}, extra);
    delete cleanExtra.velvet;
    delete cleanExtra.soften;
    const c = new THREE.Color(softHex);
    if (isCoralMat) {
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

  // 살아 숨 쉬는 하늘(구름·태양·노을해·보름달·별빛·은하수)과 바닷속 수직 빛창 그라데이션 환경 돔!
  _buildEnvironmentDome() {
    const THREE = window.THREE;
    const backSide = THREE.BackSide !== undefined ? THREE.BackSide : THREE.DoubleSide;

    this.skyDomeMapByMood = {
      day: window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, '#3688df');
        g.addColorStop(0.16, '#5eb3ef');
        g.addColorStop(0.32, '#92dcf7');
        g.addColorStop(0.44, '#ccf3fc');
        g.addColorStop(0.50, '#fffef7');
        g.addColorStop(0.53, '#bef2f5');
        g.addColorStop(0.60, '#58c8d8');
        g.addColorStop(1.00, '#2694b5');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // 수평선 위를 감싸는 맑고 청량한 에메랄드·크림빛 대기 산란 빛띠
        const hz = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.55);
        hz.addColorStop(0.0, 'rgba(255, 254, 246, 0.0)');
        hz.addColorStop(0.45, 'rgba(255, 253, 240, 0.44)');
        hz.addColorStop(0.75, 'rgba(208, 252, 250, 0.28)');
        hz.addColorStop(1.0, 'rgba(190, 248, 246, 0.0)');
        ctx.fillStyle = hz;
        ctx.fillRect(0, h * 0.40, w, h * 0.15);

        // 높은 하늘에 실크처럼 결이 살아있는 상층 새털구름(권운) 베일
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
            cg.addColorStop(0.0, 'rgba(255, 255, 255, 0.22)');
            cg.addColorStop(0.52, 'rgba(246, 253, 255, 0.09)');
            cg.addColorStop(1.0, 'rgba(246, 253, 255, 0.0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(0, 0, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }),
      sunset: window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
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

        // 수평선을 물들이는 따스한 코랄·피치·골드 매직아워 노을 후광
        const sg = ctx.createLinearGradient(0, h * 0.35, 0, h * 0.54);
        sg.addColorStop(0.0, 'rgba(255, 168, 140, 0.0)');
        sg.addColorStop(0.5, 'rgba(255, 212, 158, 0.38)');
        sg.addColorStop(1.0, 'rgba(255, 236, 190, 0.0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, h * 0.35, w, h * 0.19);

        // 노을빛 수평선 살구·금빛 번짐과 코랄 핑크 상층 구름결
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
      }),
      moonlight: window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.00, '#071329');
        g.addColorStop(0.16, '#0f2547');
        g.addColorStop(0.32, '#1b3f6b');
        g.addColorStop(0.44, '#2d6291');
        g.addColorStop(0.50, '#5497be');
        g.addColorStop(0.54, '#34769e');
        g.addColorStop(0.64, '#1b537c');
        g.addColorStop(1.00, '#103c61');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // 수평선 위로 은은하게 피어오르는 달빛 바다 안개 후광
        const mHz = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.53);
        mHz.addColorStop(0.0, 'rgba(130, 205, 245, 0.0)');
        mHz.addColorStop(0.55, 'rgba(148, 222, 252, 0.22)');
        mHz.addColorStop(1.0, 'rgba(120, 196, 232, 0.0)');
        ctx.fillStyle = mHz;
        ctx.fillRect(0, h * 0.38, w, h * 0.15);

        // 밤하늘을 우아한 아치 곡선으로 가로지르는 부드러운 민트·라벤더 은하수 성운 (경계선 없이 자연스러운 그라데이션)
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
      })
    };

    // 수중 돔(512x512): 각진 사각 줄무늬 없이 위쪽 수면 빛창(스넬의 창)에서 비단결처럼 부드럽게 번져 내리는 맑은 에메랄드 수중 대기 그라데이션!
    const paintUnderwaterDome = (ctx, w, h, stops, zenithRgba, curtainRgb) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      stops.forEach(([p, col]) => g.addColorStop(p, col));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 머리 위 해수면 중앙에서 둥글게 퍼지는 부드러운 스넬의 빛창 후광 (수평선 아래로 침범하지 않도록 상반구 한정)
      const zg = ctx.createRadialGradient(w * 0.5, 0, w * 0.02, w * 0.5, 0, h * 0.46);
      zg.addColorStop(0.0, zenithRgba);
      zg.addColorStop(0.48, `rgba(${curtainRgb}, 0.085)`);
      zg.addColorStop(1.0, `rgba(${curtainRgb}, 0.0)`);
      ctx.fillStyle = zg;
      ctx.fillRect(0, 0, w, h * 0.48);

      // 원주 전체가 2π 주기로 매끄럽게 이어지는 실크 윤슬 커튼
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
    };

    this.underDomeMapByMood = {
      day: window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        paintUnderwaterDome(ctx, w, h, [
          [0.00, '#c0fcf8'],
          [0.16, '#5cd6e2'],
          [0.36, '#2daec6'],
          [0.48, '#239ab8'],
          [1.00, '#239ab8']
        ], 'rgba(222, 255, 252, 0.24)', '200, 252, 248');
      }),
      sunset: window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        paintUnderwaterDome(ctx, w, h, [
          [0.00, '#f5d9c4'],
          [0.17, '#58b4cc'],
          [0.36, '#2b90b4'],
          [0.48, '#2482a8'],
          [1.00, '#2482a8']
        ], 'rgba(255, 236, 212, 0.18)', '246, 228, 206');
      }),
      moonlight: window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        paintUnderwaterDome(ctx, w, h, [
          [0.00, '#78d2ec'],
          [0.18, '#2f8ab2'],
          [0.36, '#1c6692'],
          [0.48, '#175882'],
          [1.00, '#175882']
        ], 'rgba(176, 236, 252, 0.16)', '164, 228, 248');
      })
    };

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
      color: new THREE.Color('#e6f6ff'),
      transparent: true,
      opacity: 0.52,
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
    const segs = 144;
    const geo = new THREE.PlaneGeometry(diskRadius * 2, diskRadius * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // 따스한 크림 베이지 해변 모래결에서 얕은 물가 젖은 모래 → 맑고 청량한 에메랄드 바닷물로 자연스럽게 이어지는 해저 그라데이션
    const colCrownSand = new THREE.Color('#fcf5e6');
    const colDrySand = new THREE.Color('#f6e8cf');
    const colMidSand = new THREE.Color('#ebd3b0');
    const colWetShore = new THREE.Color('#d6b892');
    const colShoalSand = new THREE.Color('#8ee0de');
    const colShallowBed = new THREE.Color('#42bfcf');
    const colMidBed = new THREE.Color('#279bb8');
    const colAbyssBed = new THREE.Color('#1b779b');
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
      shader.vertexShader = 'varying vec2 vTerrainXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vTerrainXZ = position.xz;'
      );
      shader.fragmentShader = 'uniform float uIsUnderwater;\nvarying vec2 vTerrainXZ;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          float tAng = atan(vTerrainXZ.y, vTerrainXZ.x);
          float tWave = sin(tAng * 3.0) * 1.8 + cos(tAng * 5.0 - 0.8) * 1.1;
          float tRad = length(vTerrainXZ) + tWave;
          float bInner = mix(154.0, 80.0, uIsUnderwater);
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
    const causticGeo = new THREE.RingGeometry(causticInR, causticOutR, 112, 48);
    causticGeo.rotateX(-Math.PI / 2);
    const cPos = causticGeo.attributes.position;
    const cUv = causticGeo.attributes.uv;
    const cColors = new Float32Array(cPos.count * 3);
    for (let i = 0; i < cPos.count; i++) {
      const cx = cPos.getX(i);
      const cz = cPos.getZ(i);
      const gy = this.getGroundHeight(cx, cz);
      cPos.setY(i, gy + 0.048);
      if (cUv) {
        cUv.setXY(i, cx * 0.088, cz * 0.088);
      }
      const r = Math.hypot(cx, cz);
      // 원형 링 절단선 없이 실제 해안 수심(-gy)을 따라 물가 여울 뒤쪽부터 부드럽게 피어오르도록 마스킹!
      const depthBelow = Math.max(0, -gy);
      const shoreT = Math.max(0, Math.min(1, (depthBelow - 0.42) / 2.25));
      const shoreFade = shoreT * shoreT * (3 - 2 * shoreT);
      const outerT = Math.max(0, Math.min(1, (causticOutR - r) / 20.0));
      const outerFade = outerT * outerT * (3 - 2 * outerT);
      const depthFade = Math.max(0.06, Math.min(1, 1.0 - Math.max(0, depthBelow - 1.8) / 26.0));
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
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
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
      opacity: 0.19,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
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
    // 물 안팎 어디서 보아도 찰랑찰랑 일렁이는 물결 마루·골과 수중 굴절 윤슬이 선명하고 신비롭게 살아나는 해수면 텍스처
    this.waterTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const tv = (py / h) * twoPi;
        for (let px = 0; px < w; px++) {
          const tu = (px / w) * twoPi;
          const warp = Math.sin(tu + tv * 0.5) * 0.72 + Math.cos(tu * 2 - tv) * 0.34;
          const swellA = Math.sin(tv * 2 + warp + 0.4) * 0.52;
          const swellB = Math.cos(tu * 2 + tv * 2 - warp * 0.6) * 0.48;
          const swellC = Math.sin(tu * 3 - tv * 2 + warp * 0.8) * 0.32;
          const t = Math.max(0, Math.min(1, 0.5 + 0.42 * (swellA + swellB + swellC * 0.5)));
          const crest = Math.pow(Math.max(0, t), 2.6);
          const ridge = Math.pow(Math.max(0, 1.0 - Math.abs(swellA - swellB) * 1.4), 3.0);

          const o = (py * w + px) * 4;
          data[o] = Math.min(255, Math.round(108 + t * 88 + crest * 42 + ridge * 28));
          data[o + 1] = Math.min(255, Math.round(212 + t * 28 + crest * 12 + ridge * 10));
          data[o + 2] = Math.min(255, Math.round(232 + t * 16 + crest * 7));
          data[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: true });
    this.waterTex.repeat.set(7, 7);

    // 2차 보조 물결: 수면 위와 물속에서 올려다볼 때 일렁이는 커스틱(Caustic) 물결 리본이 생동감 있게 교차하도록 베이크
    this.waterTex2 = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const twoPi = Math.PI * 2;
      for (let py = 0; py < h; py++) {
        const tv = (py / h) * twoPi;
        for (let px = 0; px < w; px++) {
          const tu = (px / w) * twoPi;
          const ribbon1 = 0.5 + 0.5 * Math.sin(tv * 3 + Math.sin(tu * 2) * 0.95);
          const ribbon2 = 0.5 + 0.5 * Math.cos(tu * 3 - Math.cos(tv * 2) * 0.90);
          const causticCell = Math.pow(Math.max(0, 1.0 - Math.abs(ribbon1 - ribbon2) * 1.65), 2.8);
          const combined = 0.45 * Math.pow(ribbon1, 2.2) + 0.35 * Math.pow(ribbon2, 2.4) + 0.55 * causticCell;

          const o = (py * w + px) * 4;
          data[o] = 210;
          data[o + 1] = 253;
          data[o + 2] = 255;
          data[o + 3] = Math.round(Math.min(1, combined * 1.45) * 204);
        }
      }
      ctx.putImageData(img, 0, 0);
    }, { repeat: true });
    this.waterTex2.repeat.set(9, 9);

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
      const dampSanc = Math.min(1, Math.abs(rDist - 11.4) / 3.2);
      const shoalSanc = Math.exp(-Math.max(0, rDist - 12.9) * 0.042) * 0.135;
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
      emissiveIntensity: 0.24,
      specular: new THREE.Color('#ffffff'),
      shininess: 110,
      map: this.waterTex,
      transparent: true,
      opacity: 0.52,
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
          `// 실시간 다중 파동 간섭 & 수중 스넬의 창(Snell's Window) 빛 굴절 셰이딩
          vec2 uvA = vWaterXZ * 0.28 + vec2(uTime * 0.44, uTime * 0.29);
          vec2 uvB = vWaterXZ * 0.36 + vec2(-uTime * 0.38, uTime * 0.33);
          float wA = sin(uvA.x * 2.8 + sin(uvA.y * 2.3 + uTime * 0.75)) * cos(uvA.y * 2.6 - cos(uvA.x * 2.1 - uTime * 0.65));
          float wB = sin(uvB.x * 3.3 - sin(uvB.y * 2.7 - uTime * 0.70)) * cos(uvB.y * 3.1 + cos(uvB.x * 2.5 + uTime * 0.82));
          float wC = sin((vWaterXZ.x * 0.52 - vWaterXZ.y * 0.44) + uTime * 1.95 + wA * 1.35);
          float waveMix = (wA + wB) * 0.5;

          // 파도 마루·골 렌즈 효과로 모이는 신비로운 수면 커스틱 빛망울(Caustic Shimmer Network)
          float caustic1 = pow(max(0.0, 1.0 - abs(wA - wB) * 1.28), 2.8);
          float caustic2 = pow(max(0.0, 0.5 + 0.5 * wC), 3.4);
          float causticNet = clamp(caustic1 * 0.78 + caustic2 * 0.58, 0.0, 1.4);

          vec2 rippleGrad = vec2(
            cos(uvA.x * 2.8 + uvA.y) * 0.24 - sin(uvB.x * 3.3 - uvB.y) * 0.20,
            sin(uvA.y * 2.6 - uvA.x) * 0.24 + cos(uvB.y * 3.1 + uvB.x) * 0.20
          );
          float crestFactor = smoothstep(-0.14, 0.24, vWaveH + waveMix * 0.09);
          float slopeEnergy = clamp(length(vWaveSlope * 2.2 + rippleGrad * 0.85), 0.0, 1.0);

          if (uIsUnderwater > 0.5) {
            // 물속에서 수면을 올려다볼 때: 스넬의 창(Snell's Window) 하늘빛 굴절 + 전반사(TIR) 은빛 에메랄드 물결 능선
            vec3 toSurf = normalize(vWaterWorldPos - cameraPosition);
            vec3 surfN = normalize(vec3(vWaveSlope.x * 2.4 + rippleGrad.x, 1.0, vWaveSlope.y * 2.4 + rippleGrad.y));
            vec3 rayUp = normalize(vec3(toSurf.x * 0.66, max(0.06, abs(toSurf.y)), toSurf.z * 0.66));
            float upAlign = max(0.0, dot(rayUp, surfN));

            float snellWin = smoothstep(0.34, 0.76, upAlign + crestFactor * 0.14 + causticNet * 0.08);
            float snellCore = pow(max(0.0, upAlign), 3.2);
            float tirRim = smoothstep(0.22, 0.62, upAlign) * (1.0 - smoothstep(0.66, 0.92, upAlign));

            vec3 deepMirrorCol = uMood > 1.5
              ? vec3(0.06, 0.28, 0.46)
              : (uMood > 0.5 ? vec3(0.11, 0.44, 0.58) : vec3(0.08, 0.54, 0.68));
            vec3 waveAquaCol = uMood > 1.5
              ? vec3(0.24, 0.68, 0.88)
              : (uMood > 0.5 ? vec3(0.38, 0.84, 0.90) : vec3(0.28, 0.92, 0.95));
            vec3 skyRefractCol = uMood > 1.5
              ? vec3(0.72, 0.92, 1.00)
              : (uMood > 0.5 ? vec3(1.00, 0.89, 0.76) : vec3(0.90, 1.00, 0.99));

            vec3 underCol = mix(deepMirrorCol, waveAquaCol, clamp(crestFactor * 0.72 + slopeEnergy * 0.45 + tirRim * 0.50, 0.0, 1.0));
            underCol = mix(underCol, skyRefractCol, clamp(snellWin * 0.58 + snellCore * 0.34, 0.0, 0.92));
            underCol += skyRefractCol * (causticNet * (0.28 + snellWin * 0.34) + pow(crestFactor, 2.2) * 0.24 + tirRim * 0.18);

            gl_FragColor.rgb = mix(gl_FragColor.rgb, underCol, 0.88);
            gl_FragColor.a = clamp(0.44 + crestFactor * 0.18 + causticNet * 0.18 + snellWin * 0.12 + slopeEnergy * 0.08, 0.42, 0.84);
          } else {
            // 물 밖(해변·수면)에서 바라볼 때: 찰랑이는 에메랄드 물결 능선과 프레넬 윤슬 하이라이트
            vec3 viewDir = normalize(cameraPosition - vWaterWorldPos);
            vec3 surfNTop = normalize(vec3(vWaveSlope.x * 2.0 + rippleGrad.x * 0.7, 1.0, vWaveSlope.y * 2.0 + rippleGrad.y * 0.7));
            float fresnel = pow(1.0 - max(0.0, dot(viewDir, surfNTop)), 2.5);

            vec3 troughCol = uMood > 1.5
              ? vec3(0.09, 0.38, 0.54)
              : (uMood > 0.5 ? vec3(0.16, 0.58, 0.68) : vec3(0.14, 0.72, 0.78));
            vec3 crestCol = uMood > 1.5
              ? vec3(0.48, 0.82, 0.96)
              : (uMood > 0.5 ? vec3(0.76, 0.94, 0.96) : vec3(0.68, 0.98, 0.97));
            vec3 glintCol = uMood > 1.5
              ? vec3(0.82, 0.95, 1.00)
              : (uMood > 0.5 ? vec3(1.00, 0.91, 0.78) : vec3(0.95, 1.00, 0.99));

            vec3 topCol = mix(troughCol, crestCol, clamp(crestFactor * 0.68 + slopeEnergy * 0.36, 0.0, 1.0));
            topCol += glintCol * (causticNet * 0.22 + pow(crestFactor, 2.4) * 0.20 + fresnel * 0.24);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, topCol, 0.68);
            gl_FragColor.a = clamp(gl_FragColor.a + crestFactor * 0.14 + causticNet * 0.12 + fresnel * 0.08, 0.42, 0.76);
          }
          #include <fog_fragment>
          float wR = length(vWaterXZ);
          float wAng = atan(vWaterXZ.y, vWaterXZ.x);
          float shoreAlpha = 1.0;
          if (uSpaceMode < 1.5) {
            if (uSpaceMode < 0.5) {
              float cWave = sin(wAng * 3.0) * 0.85 + cos(wAng * 5.0 - 0.8) * 0.42;
              float rEffW = wR + cWave;
              shoreAlpha = smoothstep(19.12, 23.10, rEffW);
            } else {
              float cvWave = sin(wAng * 3.0 + 0.5) * 0.34 + cos(wAng * 4.0 - 0.4) * 0.20;
              float rCoveW = wR + cvWave;
              shoreAlpha = smoothstep(11.18, 13.70, rCoveW);
            }
          }
          float rimInner = mix(154.0, 78.0, uIsUnderwater);
          float rimOuter = mix(213.0, 136.0, uIsUnderwater);
          float outerAlpha = 1.0 - smoothstep(rimInner, rimOuter, wR);
          float camNearFade = smoothstep(0.32, 1.45, vWaterCamDist);
          gl_FragColor.a *= shoreAlpha * outerAlpha * camNearFade;`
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
            swShore = smoothstep(11.4, 14.2, swR + sin(swAng * 3.0 + 0.5) * 0.34 + cos(swAng * 4.0 - 0.4) * 0.20);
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

    // 바닷속에서 위쪽 해수면을 올려다볼 때 물결 파도 렌즈 사이로 햇살·달빛이 신비롭게 일렁이며 쏟아지는 실시간 '스넬의 창(Snell's Window)'!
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
            0.20 * Math.sin(nx * 8.5 + ny * 6.2 + 0.5) +
            0.18 * Math.cos(nx * 6.4 - ny * 9.8 - 0.8) +
            0.16 * Math.sin(-nx * 10.6 + ny * 4.8 + 1.7);
          const radialMask = Math.pow(Math.max(0, 1 - r / 0.98), 1.85);
          const coreGlow = Math.exp(-r * r * 4.2);
          const snellRim = Math.exp(-Math.pow((r - 0.56) / 0.18, 2.0)) * 0.38;
          const dapple = Math.pow(Math.max(0, ripple), 2.1) * 0.36;
          const alpha = Math.min(1, radialMask * (0.48 + coreGlow * 0.48 + snellRim + dapple));

          data[o] = Math.min(255, Math.round(148 + coreGlow * 104 + dapple * 76 + snellRim * 60));
          data[o + 1] = Math.min(255, Math.round(238 + coreGlow * 17));
          data[o + 2] = 255;
          data[o + 3] = Math.round(alpha * 228);
        }
      }
      ctx.putImageData(img, 0, 0);
    });
    const sunWinGeo = new THREE.CircleGeometry(68, 64);
    sunWinGeo.rotateX(Math.PI / 2);
    const sunWinMat = new THREE.MeshBasicMaterial({
      map: sunWinTex,
      transparent: true,
      opacity: 0.56,
      side: THREE.FrontSide,
      depthWrite: false
    });
    sunWinMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterBoundaryUniforms.uTime;
      shader.uniforms.uMood = waterBoundaryUniforms.uMood;
      shader.vertexShader = 'varying vec2 vWinUV;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vWinUV = uv * 2.0 - 1.0;'
      );
      shader.fragmentShader = 'uniform float uTime;\nuniform float uMood;\nvarying vec2 vWinUV;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `float rWin = length(vWinUV);
        float angWin = atan(vWinUV.y, vWinUV.x);
        float waveWarp1 = sin(vWinUV.x * 7.5 + vWinUV.y * 5.2 + uTime * 1.85) * cos(vWinUV.y * 6.8 - vWinUV.x * 4.6 - uTime * 1.45);
        float waveWarp2 = sin(vWinUV.x * 11.2 - vWinUV.y * 8.4 - uTime * 2.15 + waveWarp1 * 1.4);
        float causticWeb = pow(max(0.0, 1.0 - abs(waveWarp1 - waveWarp2 * 0.65) * 1.35), 2.8);
        float rayPulse = 0.5 + 0.5 * sin(angWin * 7.0 + rWin * 4.5 - uTime * 1.2 + waveWarp1 * 2.2);
        float refractRing = smoothstep(0.78, 0.42, abs(rWin + waveWarp1 * 0.06 - 0.52) * 3.2);
        vec3 winTint = uMood > 1.5
          ? vec3(0.68, 0.90, 1.00)
          : (uMood > 0.5 ? vec3(1.00, 0.88, 0.72) : vec3(0.84, 1.00, 0.98));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, winTint, 0.45) + winTint * (causticWeb * 0.42 + refractRing * 0.25 + rayPulse * 0.14);
        gl_FragColor.a *= clamp(0.78 + causticWeb * 0.42 + refractRing * 0.24, 0.0, 1.35);
        #include <fog_fragment>`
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
    // 1) 양쪽 해변 코브에 코랄·민트 린넨 파라솔 & 선베드 라운지 배치
    this._createParasolAndBed(6.8, -4.6, -0.45, '#e39284', '#6bd9c9');
    this._createParasolAndBed(-5.8, 8.8, 2.38, '#72c9cc', '#ffc8d6');

    // 2) 해안 바위 군락 & 바람에 살랑이는 바닷가 갯그령 풀포기·해변 꽃송이
    this._createCoastalRockCluster(-10.8, -7.2, 1.08);
    this._createCoastalRockCluster(11.6, -8.4, 0.90);
    this._createCoastalRockCluster(-13.4, 6.2, 0.85);
    this._createCoastalRockCluster(13.2, 5.4, 0.80);
    this._createCoastalRockCluster(0.8, -13.6, 0.78);

    this._createCoastalDuneFlora(-9.6, -6.5, 1.0, '#ffadc2');
    this._createCoastalDuneFlora(10.6, -7.6, 0.92, '#fff5cc');
    this._createCoastalDuneFlora(-12.2, 5.5, 0.95, '#ffc6ff');
    this._createCoastalDuneFlora(12.1, 4.7, 0.90, '#ffdf9e');
    this._createCoastalDuneFlora(1.8, -12.8, 0.86, '#b8f2e6');
    this._createCoastalDuneFlora(-8.4, 10.6, 0.88, '#ffd6e0');

    // 3) 유목 이정표 & 바다유리 등불 · 파스텔 서핑보드 거치대 · 감성 피크닉 매트 · 유목 통나무 쉼터 · 아기자기 모래성 2곳
    this._createDriftwoodSignpost(-6.2, -3.2, 0.56);
    this._createSurfboardRack(-8.8, -5.0, 0.65);
    this._createBeachPicnicSpot(4.9, 7.2, -0.52);
    this._createDriftwoodCampSpot(9.3, 2.1, -1.12);
    this._createCuteSandcastle(2.5, 11.6, 0.25, '#ff9ebb');
    this._createCuteSandcastle(-2.8, -10.2, 2.65, '#72efdd');

    // 4) 모래 물가 곳곳의 별불가사리와 파스텔 조개껍데기 포인트
    this._createStarfish(4.4, 12.6, '#f294a8');
    this._createStarfish(-8.8, 5.6, '#f5be58');
    this._createStarfish(-3.6, 14.2, '#ff8fab');
    this._createStarfish(11.2, -2.6, '#ffd166');
    this._createStarfish(-11.4, -1.8, '#80ed99');
    this._createBeachShell(-4.8, 13.4, '#f7e6dc', 0.4);
    this._createBeachShell(8.2, 10.6, '#f5d5df', -0.7);
    this._createBeachShell(-10.2, 9.2, '#dff6f5', 1.1);
    this._createBeachShell(6.4, -11.4, '#ffe8d6', -1.3);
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

  _createDriftwoodSignpost(x, z, rotY = 0) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const y = this.getGroundHeight(x, z);
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const shadow = this._createContactShadowDisc(0.58, 0.58, 0.64);
    shadow.position.y = 0.012;
    g.add(shadow);

    const woodMat = this._makeSoftMat('#cfb292', { roughness: 0.76 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 1.56, 10), woodMat);
    post.position.y = 0.76;
    post.rotation.z = 0.035;
    post.castShadow = true;
    g.add(post);

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), this._makeSoftMat('#f7e8d4', { roughness: 0.65 }));
    topCap.position.set(-0.025, 1.56, 0);
    g.add(topCap);

    // 파스텔 나무 방향 화살표 판 3단
    const signs = [
      { y: 1.34, rot: 0.28, hex: '#88d9e6', tipDir: 1 },
      { y: 1.12, rot: -0.42, hex: '#ffb5c2', tipDir: -1 },
      { y: 0.90, rot: 0.14, hex: '#fce397', tipDir: 1 }
    ];
    signs.forEach(s => {
      const sg = new THREE.Group();
      sg.position.y = s.y;
      sg.rotation.y = s.rot;
      const bMat = this._makeSoftMat(s.hex, { roughness: 0.58 });
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.042), bMat);
      plank.position.x = s.tipDir * 0.08;
      plank.castShadow = true;
      sg.add(plank);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.14, 4), bMat);
      arrow.rotation.z = -s.tipDir * (Math.PI / 2);
      arrow.rotation.x = Math.PI / 4;
      arrow.position.x = s.tipDir * 0.42;
      sg.add(arrow);
      g.add(sg);
    });

    // 걸이형 청록 바다유리 미니 등불
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), woodMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-0.18, 1.42, 0);
    g.add(arm);
    const lantern = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.095, 1),
      new THREE.MeshPhongMaterial({
        color: '#80f5e8',
        emissive: '#2ec4b6',
        emissiveIntensity: 0.42,
        specular: 0xffffff,
        shininess: 100,
        transparent: true,
        opacity: 0.90
      })
    );
    lantern.position.set(-0.32, 1.28, 0);
    g.add(lantern);

    this.publicSpaceGroup.add(g);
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

    const miniShell = new THREE.Mesh(
      this._geos.coralDome,
      this._makeSoftMat('#f7cad8', { roughness: 0.52 })
    );
    miniShell.scale.set(0.28, 0.14, 0.25);
    miniShell.position.set(0.72, 0.10, -0.18);
    miniShell.rotation.y = 0.8;
    g.add(miniShell);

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

    // 3) 북서쪽 가장자리에 산책 시야를 가리지 않게 솟은 만년설 빙하 결정 3개 (실제 상판 높이에 밀착)
    const spires = [
      [-2.15, -1.85, 0.74, 1.32, 0.68, 0.10, -0.08],
      [-1.20, -2.50, 0.58, 1.06, 0.54, -0.06, 0.11],
      [-2.70, -0.85, 0.52, 0.88, 0.48, 0.12, 0.05]
    ];
    spires.forEach(([sx, sz, wx, hy, wz, rx, rz], idx) => {
      const sy = this._getIcebergLocalDeckY(sx, sz) ?? 0.82;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.0, 6), crystalSpireMat);
      spire.scale.set(wx, hy, wz);
      spire.position.set(sx, sy + hy * 0.36, sz);
      spire.rotation.set(rx, idx * 0.9, rz);
      g.add(spire);

      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.44, 6), snowMat);
      snowCap.scale.set(wx * 0.90, hy * 0.34, wz * 0.90);
      snowCap.position.set(sx, sy + hy * 0.70, sz);
      snowCap.rotation.set(rx, idx * 0.9, rz);
      g.add(snowCap);
    });

    this.publicSpaceGroup.add(g);
    this.iceberg = { x: ix, z: iz, radius: 4.65, bobOffset: 0, group: g, deckMesh, hullMesh };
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

    this.publicSpaceGroup.add(g);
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
    const r = Math.hypot(x, z);
    if (r > 19.2) return false;
    const y = this.getGroundHeight(x, z);
    return y >= 0.04 && y <= 1.40;
  }

  _buildSingleShellOrnamentMesh(kindDef) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const matP = this._makeSoftMat(kindDef.primary, { roughness: 0.44 });
    const matS = this._makeSoftMat(kindDef.secondary, { roughness: 0.36 });

    if (kindDef.id === 'pinkscallop') {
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

    // 손가락이나 마우스로 조개 근처만 톡 눌러도 100% 잘 집히도록 투명 터치 히트 구체 부착!
    if (!this._shellHitGeo) {
      this._shellHitGeo = new THREE.SphereGeometry(0.46, 8, 8);
      this._shellHitMat = new THREE.MeshBasicMaterial({ visible: false });
    }
    const hitSphere = new THREE.Mesh(this._shellHitGeo, this._shellHitMat);
    hitSphere.position.y = 0.12;
    g.add(hitSphere);

    return g;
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

    // 같은 공간에 여러 개 중복해서 놓을 때 완전히 겹쳐 깜빡이지 않고 오밀조밀 자연스럽게 모이도록 미세 오프셋 부여!
    let overlapCount = 0;
    for (let i = 0; i < this.droppedShells.length; i++) {
      const other = this.droppedShells[i];
      if (Math.hypot(other.x - sx, other.z - sz) < 0.26) {
        overlapCount++;
      }
    }
    if (overlapCount > 0 && fixedRotY === null) {
      const spiralA = overlapCount * 2.39996;
      const spiralR = Math.min(0.32, 0.09 + overlapCount * 0.035);
      const candX = sx + Math.cos(spiralA) * spiralR;
      const candZ = sz + Math.sin(spiralA) * spiralR;
      if (this.getGroundHeight(candX, candZ) >= 0.02) {
        sx = candX;
        sz = candZ;
      }
    }

    const groundY = Math.max(0.02, this.getGroundHeight(sx, sz));

    if (this.droppedShells.length >= 160) {
      // 읽지 않은 메시지 조개는 지우지 않고 일반 조개부터 정리
      let removeIdx = this.droppedShells.findIndex(s => !s.message || s.isRead);
      if (removeIdx < 0) removeIdx = 0;
      const [oldest] = this.droppedShells.splice(removeIdx, 1);
      if (oldest && oldest.mesh) this.droppedShellGroup.remove(oldest.mesh);
    }

    const mesh = this._buildSingleShellOrnamentMesh(kindDef);
    const stackLift = Math.min(0.06, overlapCount * 0.008);
    const rotY = fixedRotY !== null ? fixedRotY : Math.random() * Math.PI * 2;
    const baseY = groundY + 0.014 + stackLift;
    mesh.position.set(sx, baseY, sz);
    mesh.rotation.y = rotY;

    // 메시지가 담긴 조개에는 은은한 진주빛 테두리와 작은 빛구슬 표시를 더해 누구나 알아보고 주워 읽을 수 있도록 연출!
    let msgAura = null;
    let washRing = null;
    if (msgText) {
      msgAura = new THREE.Group();
      const ringGeo = this._msgShellRingGeo || (this._msgShellRingGeo = new THREE.RingGeometry(0.22, 0.30, 24));
      const ringMat = new THREE.MeshBasicMaterial({
        color: opts.isRead ? 0x72efdd : 0xffe6a7,
        transparent: true,
        opacity: opts.isRead ? 0.45 : 0.72,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.015;
      msgAura.add(ringMesh);

      const noteOrb = new THREE.Mesh(
        this._msgShellOrbGeo || (this._msgShellOrbGeo = new THREE.OctahedronGeometry(0.055, 0)),
        new THREE.MeshBasicMaterial({
          color: opts.isRead ? 0x90f1ef : 0xfff3b0,
          transparent: true,
          opacity: 0.90
        })
      );
      noteOrb.position.y = 0.26;
      msgAura.add(noteOrb);
      msgAura.userData.noteOrb = noteOrb;
      msgAura.userData.ringMat = ringMat;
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
      washRing.visible = Boolean(opts.isRead);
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
      rotY,
      mesh,
      message: msgText,
      author: opts.author ? String(opts.author).slice(0, 20) : '',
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

  // 메시지 조개를 읽음 표시 (조개편지는 읽어도 바로 사라지지 않고 작성 후 24시간 뒤 자동 삭제됨)
  markShellMessageRead(item) {
    if (!item || !item.message) return false;
    if (!item.isRead) {
      item.isRead = true;
      if (item.msgAura && item.msgAura.userData) {
        if (item.msgAura.userData.ringMat) {
          item.msgAura.userData.ringMat.color.setHex(0x72efdd);
          item.msgAura.userData.ringMat.opacity = 0.45;
        }
        if (item.msgAura.userData.noteOrb) {
          item.msgAura.userData.noteOrb.material.color.setHex(0x90f1ef);
        }
      }
      this._saveBeachShells();
      return true;
    }
    return false;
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
          if (obj.userData && obj.userData.droppedShell) {
            return obj.userData.droppedShell;
          }
          obj = obj.parent;
        }
      }
    }

    // 2순위: 광선 근접 반경(0.64m) 여유 판정으로 모바일 터치 편의성 극대화
    const ray = raycaster.ray;
    let best = null;
    let bestPerpSq = 0.64 * 0.64;

    for (let i = this.droppedShells.length - 1; i >= 0; i--) {
      const item = this.droppedShells[i];
      if (!item || !item.mesh) continue;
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
    const nowMs = Date.now();
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || (24 * 60 * 60 * 1000);
    return (this.droppedShells || [])
      .filter(s => !s.isNatural && !s.isSeedVisitor && !s.isRemote && (nowMs - (s.createdAt || nowMs) < ttlMs))
      .slice(-120)
      .map(s => {
        if (s.message) {
          return [
            s.kindIndex,
            Number(s.x.toFixed(2)),
            Number(s.z.toFixed(2)),
            Number(s.rotY.toFixed(2)),
            s.message,
            s.author || '',
            s.isRead ? 1 : 0,
            s.createdAt || nowMs,
            s.id || ''
          ];
        }
        return [
          s.kindIndex,
          Number(s.x.toFixed(2)),
          Number(s.z.toFixed(2)),
          Number(s.rotY.toFixed(2))
        ];
      });
  }

  importBeachShells(list) {
    this.clearBeachShells();
    if (!Array.isArray(list)) return;
    const nowMs = Date.now();
    const ttlMs = (window.Game && window.Game.SHELL_TTL_MS) || (24 * 60 * 60 * 1000);
    list.slice(0, 120).forEach(row => {
      if (Array.isArray(row) && row.length >= 3) {
        let meta = null;
        if (row.length >= 5 && row[4]) {
          const rawTs = Number(row[7]);
          const createdAt = rawTs > 1000000000000 ? rawTs : nowMs;
          if (nowMs - createdAt >= ttlMs) return;
          meta = {
            message: String(row[4]),
            author: row[5] ? String(row[5]) : '',
            isRead: Boolean(row[6]),
            createdAt,
            id: row[8] ? String(row[8]) : undefined
          };
        }
        this.dropBeachShell(Number(row[1]) || 0, Number(row[2]) || 0, Number(row[0]) || 0, true, Number(row[3]) || 0, meta);
      }
    });
  }

  placeBeachTowel(x, z, rotY = 0) {
    if (!this.beachTowel) return null;
    let tx = Number.isFinite(x) ? x : 0;
    let tz = Number.isFinite(z) ? z : 11.2;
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
    const ty = Math.max(0.08, this.getGroundHeight(tx, tz));

    // 해변 모래 경사면에 자연스럽게 밀착되도록 미세 기울기 계산
    const hF = this.getGroundHeight(tx + Math.sin(rotY) * 0.5, tz + Math.cos(rotY) * 0.5);
    const hB = this.getGroundHeight(tx - Math.sin(rotY) * 0.5, tz - Math.cos(rotY) * 0.5);
    const slopeX = Math.atan2(hB - hF, 1.0) * 0.65;

    const tg = this.beachTowel.group;
    tg.position.set(tx, ty + 0.015, tz);
    tg.rotation.set(slopeX, rotY, 0);
    tg.visible = true;

    this.beachTowel.active = true;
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
    const ty = Math.max(0.08, this.getGroundHeight(tx, tz));
    const hF = this.getGroundHeight(tx + Math.sin(rotY) * 0.5, tz + Math.cos(rotY) * 0.5);
    const hB = this.getGroundHeight(tx - Math.sin(rotY) * 0.5, tz - Math.cos(rotY) * 0.5);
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
  // 24명이 여유롭게 둘러앉아 쉬어가는 하이엔드 내추럴 스파 '해저 히노키 & 트래버틴 노천 온천' (지름 24m)
  // =====================================================================
  _buildHotSpringShelter() {
    const THREE = window.THREE;
    const hx = 31.5;
    const hz = 32.5;
    const hy = this.getGroundHeight(hx, hz);

    const group = new THREE.Group();
    group.position.set(hx, hy, hz);

    // 0. 수중 푸른 조명 아래서도 시멘트 회색으로 죽지 않고 따스한 자연석·편백나무 질감이 살아나는 전용 베이크드 텍스처
    const travertineTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rg = ctx.createRadialGradient(cx, cy, 18, cx, cy, w * 0.5);
      rg.addColorStop(0.00, '#fbf6ec');
      rg.addColorStop(0.45, '#f5ecde');
      rg.addColorStop(0.82, '#ebe0ce');
      rg.addColorStop(1.00, '#dfd2bd');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // 천연 트래버틴 석회암의 부드러운 결 무늬
      for (let i = 0; i < 42; i++) {
        const y0 = (i / 42) * h;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 252, 246, 0.36)' : 'rgba(206, 190, 168, 0.22)';
        ctx.lineWidth = 2.0 + (i % 3) * 1.4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const wy = y0 + Math.sin(x * 0.024 + i * 0.9) * 5.5 + Math.cos(x * 0.05 - i) * 2.5;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      // 리조트 석조 데크 특유의 은은한 동심원·방사형 석판 줄눈 디테일
      ctx.strokeStyle = 'rgba(188, 172, 150, 0.26)';
      ctx.lineWidth = 1.4;
      [96, 146, 196, 238].forEach(rad => {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      });
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
        ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
        ctx.stroke();
      }
    });

    const hinokiTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#e7caa4';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const pw = w / planks;
      for (let p = 0; p < planks; p++) {
        ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 244, 226, 0.22)' : 'rgba(196, 154, 108, 0.16)';
        ctx.fillRect(p * pw, 0, pw, h);
        ctx.strokeStyle = 'rgba(148, 108, 68, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p * pw, 0, pw, h);
        for (let g = 0; g < 6; g++) {
          ctx.strokeStyle = 'rgba(176, 132, 88, 0.18)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          const gx = p * pw + (g + 0.5) * (pw / 6);
          ctx.moveTo(gx, 0);
          ctx.bezierCurveTo(gx + 2, h * 0.33, gx - 2, h * 0.66, gx, h);
          ctx.stroke();
        }
      }
    }, { repeat: true });
    hinokiTex.repeat.set(6, 6);

    const spaWaterTex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.49);
      g.addColorStop(0.00, 'rgba(232, 255, 252, 0.96)');
      g.addColorStop(0.32, 'rgba(150, 242, 236, 0.90)');
      g.addColorStop(0.72, 'rgba(94, 214, 218, 0.85)');
      g.addColorStop(1.00, 'rgba(64, 184, 198, 0.82)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 밀키 온천수 위로 어른거리는 부드러운 수중 윤슬 셀
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const r = 36 + (i % 4) * 44;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        const rx = 28 + (i % 3) * 14;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, rx * 0.72, a, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    const spaRippleTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      [0.24, 0.36, 0.46].forEach((ratio, idx) => {
        ctx.strokeStyle = `rgba(244, 255, 254, ${(0.52 - idx * 0.14).toFixed(2)})`;
        ctx.lineWidth = 3.0 - idx * 0.6;
        ctx.beginPath();
        ctx.arc(cx, cy, w * ratio, 0, Math.PI * 2);
        ctx.stroke();
      });
    });

    const travertineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f6efe3'),
      map: travertineTex,
      emissive: new THREE.Color('#3d3326'),
      emissiveIntensity: 0.06,
      roughness: 0.68,
      metalness: 0.01
    });

    const travertineStepMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ece2d2'),
      map: travertineTex,
      emissive: new THREE.Color('#382e22'),
      emissiveIntensity: 0.05,
      roughness: 0.72,
      metalness: 0.01
    });

    const hinokiMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#edd3b2'),
      map: hinokiTex,
      emissive: new THREE.Color('#473019'),
      emissiveIntensity: 0.07,
      roughness: 0.58,
      metalness: 0.02
    });

    // 1. 해저 지형과 이질감 없이 녹아드는 대형 접지 그림자 & 자연 모래·석회암 베이스 스커트
    const baseShadow = this._createContactShadowDisc(12.8, 12.8, 0.56);
    baseShadow.position.y = 0.02;
    group.add(baseShadow);

    // LatheGeometry 법선이 위(+Y)·바깥(+R)을 향하도록 외곽(큰 반지름) -> 내측(작은 반지름) 순서로 프로파일 구성
    const skirtPts = [
      new THREE.Vector2(12.85, 0.01),
      new THREE.Vector2(11.75, 0.12),
      new THREE.Vector2(10.58, 0.24),
      new THREE.Vector2(9.80, 0.18)
    ];
    const outerSkirt = new THREE.Mesh(
      new THREE.LatheGeometry(skirtPts, 64),
      this._makeSoftMat('#dfd3c0', {
        emissive: new THREE.Color('#3a3023'),
        emissiveIntensity: 0.04,
        roughness: 0.82
      })
    );
    outerSkirt.receiveShadow = true;
    group.add(outerSkirt);

    // 모서리가 매끄럽게 라운딩 처리된 2단 트래버틴 인피니티 스파 테라스 (안쪽 1단 y=0.44, 바깥 2단 y=0.68)
    const lowerDeckPts = [
      new THREE.Vector2(3.34, 0.02),
      new THREE.Vector2(6.80, 0.02),
      new THREE.Vector2(6.75, 0.39),
      new THREE.Vector2(6.62, 0.44),
      new THREE.Vector2(3.50, 0.44),
      new THREE.Vector2(3.37, 0.39),
      new THREE.Vector2(3.32, 0.02)
    ];
    const lowerTerrace = new THREE.Mesh(new THREE.LatheGeometry(lowerDeckPts, 64), travertineMat);
    lowerTerrace.receiveShadow = true;
    group.add(lowerTerrace);

    // 평면 방사형 석판 줄눈과 천연 석회암 결이 선명하게 살아나는 1단 상판 캡 (지파이팅 방지 단차 분리)
    const lowerStoneCapMat = travertineMat.clone();
    lowerStoneCapMat.polygonOffset = true;
    lowerStoneCapMat.polygonOffsetFactor = -1;
    lowerStoneCapMat.polygonOffsetUnits = -2;
    const lowerStoneCapGeo = new THREE.RingGeometry(3.50, 6.62, 64);
    lowerStoneCapGeo.rotateX(-Math.PI / 2);
    const lowerStoneCap = new THREE.Mesh(lowerStoneCapGeo, lowerStoneCapMat);
    lowerStoneCap.position.y = 0.454;
    lowerStoneCap.receiveShadow = true;
    group.add(lowerStoneCap);

    const upperDeckPts = [
      new THREE.Vector2(6.56, 0.40),
      new THREE.Vector2(10.82, 0.04),
      new THREE.Vector2(10.70, 0.36),
      new THREE.Vector2(10.46, 0.62),
      new THREE.Vector2(10.22, 0.68),
      new THREE.Vector2(6.76, 0.68),
      new THREE.Vector2(6.63, 0.63),
      new THREE.Vector2(6.56, 0.42)
    ];
    const upperTerrace = new THREE.Mesh(new THREE.LatheGeometry(upperDeckPts, 64), travertineStepMat);
    upperTerrace.receiveShadow = true;
    group.add(upperTerrace);

    // 평면 석판 줄눈이 선명하게 살아나는 2단 상판 캡 (지파이팅 방지 단차 분리)
    const upperStoneCapMat = travertineStepMat.clone();
    upperStoneCapMat.polygonOffset = true;
    upperStoneCapMat.polygonOffsetFactor = -1;
    upperStoneCapMat.polygonOffsetUnits = -2;
    const upperStoneCapGeo = new THREE.RingGeometry(6.76, 10.22, 64);
    upperStoneCapGeo.rotateX(-Math.PI / 2);
    const upperStoneCap = new THREE.Mesh(upperStoneCapGeo, upperStoneCapMat);
    upperStoneCap.position.y = 0.694;
    upperStoneCap.receiveShadow = true;
    group.add(upperStoneCap);

    // 테라스 바닥 위 따뜻한 히노키 원목 보드워크 인레이 링 (1단 & 2단 동심원 산책로)
    const woodInlayMat = hinokiMat.clone();
    woodInlayMat.polygonOffset = true;
    woodInlayMat.polygonOffsetFactor = -2;
    woodInlayMat.polygonOffsetUnits = -3;
    const innerWoodInlayGeo = new THREE.RingGeometry(4.55, 5.95, 64);
    innerWoodInlayGeo.rotateX(-Math.PI / 2);
    const innerWoodInlay = new THREE.Mesh(innerWoodInlayGeo, woodInlayMat);
    innerWoodInlay.position.y = 0.468;
    innerWoodInlay.receiveShadow = true;
    group.add(innerWoodInlay);

    const outerWoodInlayGeo = new THREE.RingGeometry(7.48, 8.92, 64);
    outerWoodInlayGeo.rotateX(-Math.PI / 2);
    const outerWoodInlay = new THREE.Mesh(outerWoodInlayGeo, woodInlayMat);
    outerWoodInlay.position.y = 0.708;
    outerWoodInlay.receiveShadow = true;
    group.add(outerWoodInlay);

    // 1단·2단 계단 단차 아래를 은은하게 비추는 웜 샴페인 간접 라인 조명
    const stepGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffebc2,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -3
    });
    const innerCoveLightGeo = new THREE.RingGeometry(6.46, 6.70, 64);
    innerCoveLightGeo.rotateX(-Math.PI / 2);
    const innerCoveLight = new THREE.Mesh(innerCoveLightGeo, stepGlowMat);
    innerCoveLight.position.y = 0.472;
    group.add(innerCoveLight);

    const outerCoveLightGeo = new THREE.RingGeometry(10.42, 10.72, 64);
    outerCoveLightGeo.rotateX(-Math.PI / 2);
    const outerCoveLight = new THREE.Mesh(outerCoveLightGeo, stepGlowMat);
    outerCoveLight.position.y = 0.38;
    group.add(outerCoveLight);

    // 섬 해변 쪽(남서 방향)에서 자연스럽게 걸어 올라오는 와이드 3단 트래버틴 진입 계단
    const entryAngle = Math.PI * 1.25;
    const entryGroup = new THREE.Group();
    entryGroup.rotation.y = -entryAngle + Math.PI * 0.5;
    [
      { dist: 11.45, y: 0.12, w: 3.6, d: 0.95, h: 0.22 },
      { dist: 10.90, y: 0.28, w: 3.3, d: 0.90, h: 0.32 },
      { dist: 10.35, y: 0.46, w: 3.0, d: 0.85, h: 0.44 }
    ].forEach(st => {
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(st.w, st.h, st.d), travertineMat);
      stepMesh.position.set(0, st.y, st.dist);
      stepMesh.receiveShadow = true;
      entryGroup.add(stepMesh);
    });
    group.add(entryGroup);

    // 2. 중앙 온천탕: 오목한 백옥 모자이크 수조 + 도톰한 히노키 원목 욕조 코핑 + 반투명 밀키 비취 온천수
    const basinFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.48, 3.32, 0.24, 56),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e2f7f4'),
        emissive: new THREE.Color('#2d8a8e'),
        emissiveIntensity: 0.12,
        roughness: 0.42
      })
    );
    basinFloor.position.y = 0.16;
    group.add(basinFloor);

    // 온천탕 둘레를 따뜻하게 감싸는 히노키(편백나무) 곡선 욕조 테두리 림 (외측->상판->내벽 법선 정렬)
    const copingPts = [
      new THREE.Vector2(4.04, 0.44),
      new THREE.Vector2(3.98, 0.52),
      new THREE.Vector2(3.84, 0.575),
      new THREE.Vector2(3.50, 0.575),
      new THREE.Vector2(3.37, 0.51),
      new THREE.Vector2(3.34, 0.24)
    ];
    const hinokiCoping = new THREE.Mesh(new THREE.LatheGeometry(copingPts, 64), hinokiMat);
    hinokiCoping.receiveShadow = true;
    group.add(hinokiCoping);

    // 욕조 상판 원목 결을 더욱 선명하게 살리는 평면 히노키 림 캡
    const copingTopCapGeo = new THREE.RingGeometry(3.50, 3.84, 64);
    copingTopCapGeo.rotateX(-Math.PI / 2);
    const copingTopCap = new THREE.Mesh(copingTopCapGeo, woodInlayMat);
    copingTopCap.position.y = 0.588;
    copingTopCap.receiveShadow = true;
    group.add(copingTopCap);

    const poolGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7ae8e2'),
      map: spaWaterTex,
      emissive: new THREE.Color('#247a86'),
      emissiveIntensity: 0.16,
      roughness: 0.22,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    const poolDiskGeo = new THREE.CircleGeometry(3.44, 56);
    poolDiskGeo.rotateX(-Math.PI / 2);
    const poolDisk = new THREE.Mesh(poolDiskGeo, poolGlowMat);
    poolDisk.position.y = 0.49;
    group.add(poolDisk);

    // 온천수 위로 잔잔히 퍼져 나가는 2겹 진주빛 수면 파문 링
    const rpGeo = new THREE.PlaneGeometry(6.4, 6.4);
    rpGeo.rotateX(-Math.PI / 2);
    const spaRipples = [];
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const rpMat = new THREE.MeshBasicMaterial({
        map: spaRippleTex,
        color: 0xf2fffe,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      });
      const rpMesh = new THREE.Mesh(rpGeo, rpMat);
      rpMesh.position.y = 0.502 + rIdx * 0.005;
      group.add(rpMesh);
      spaRipples.push({ mesh: rpMesh, mat: rpMat, phase: rIdx * 0.5 });
    }

    // 중앙 조각 백옥 수반(2단 연꽃 워터 보울)과 맑게 숨 쉬는 아쿠아 쿼츠 오브제
    const fountainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f9f5ed'),
      map: travertineTex,
      emissive: new THREE.Color('#3b352c'),
      emissiveIntensity: 0.06,
      roughness: 0.46,
      side: THREE.DoubleSide
    });
    const bowlPts = [
      new THREE.Vector2(0.01, 0.20),
      new THREE.Vector2(0.68, 0.20),
      new THREE.Vector2(0.52, 0.48),
      new THREE.Vector2(0.42, 0.62),
      new THREE.Vector2(0.96, 0.74),
      new THREE.Vector2(1.06, 0.86),
      new THREE.Vector2(0.92, 0.88),
      new THREE.Vector2(0.32, 0.72),
      new THREE.Vector2(0.28, 0.96),
      new THREE.Vector2(0.58, 1.06),
      new THREE.Vector2(0.50, 1.12),
      new THREE.Vector2(0.01, 1.02)
    ];
    const fountainBowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 40), fountainMat);
    fountainBowl.receiveShadow = true;
    group.add(fountainBowl);

    // 수반 상단에 고인 맑은 옥빛 온천수 원반
    const upperBowlWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 32),
      new THREE.MeshBasicMaterial({ color: 0xbefaf5, transparent: true, opacity: 0.76, depthWrite: false })
    );
    upperBowlWater.rotation.x = -Math.PI / 2;
    upperBowlWater.position.y = 0.84;
    group.add(upperBowlWater);

    // 촌스러운 다면체 대신 매끄러운 물방울 백옥·아쿠아 쿼츠 오브제 (coreGem 참조 호환)
    const dropPts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const rad = Math.sin(t * Math.PI) * (1 - t * 0.36) * 0.30;
      dropPts.push(new THREE.Vector2(Math.max(0.004, rad), (t - 0.5) * 0.62));
    }
    const coreGem = new THREE.Mesh(
      new THREE.LatheGeometry(dropPts, 28),
      new THREE.MeshStandardMaterial({
        color: '#e6fffb',
        emissive: '#56cfe1',
        emissiveIntensity: 0.20,
        roughness: 0.22,
        metalness: 0.04
      })
    );
    coreGem.position.y = 1.28;
    group.add(coreGem);

    // 온천탕 위로 은은하게 피어오르는 수중 온기 빛안개 베일
    const mistTex = window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, 'rgba(220, 255, 250, 0.00)');
      g.addColorStop(0.55, 'rgba(210, 252, 248, 0.26)');
      g.addColorStop(1.00, 'rgba(235, 255, 252, 0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const spaMistVeil = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 3.25, 2.2, 36, 1, true),
      new THREE.MeshBasicMaterial({
        map: mistTex,
        color: 0xe6fffc,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    spaMistVeil.position.y = 1.52;
    group.add(spaMistVeil);

    const warmLight = new THREE.PointLight('#fff0d6', 0.18, 14);
    warmLight.position.set(0, 2.9, 0);
    warmLight.visible = false;
    group.add(warmLight);

    // 3. 욕조 테두리 양측 히노키 온천수 수구(Spout) & 수면 위 백련 플로팅 티라이트 캔들 5송이
    const spoutWaterMat = new THREE.MeshBasicMaterial({
      color: 0xc8fff9,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    [Math.PI * 0.25, Math.PI * 1.25 + 0.58].forEach(spAngle => {
      const spGroup = new THREE.Group();
      spGroup.position.set(Math.cos(spAngle) * 3.74, 0.575, Math.sin(spAngle) * 3.74);
      spGroup.rotation.y = -spAngle + Math.PI * 0.5;

      const spPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.44), travertineMat);
      spPedestal.position.set(0, 0.06, 0.14);
      spGroup.add(spPedestal);

      const spTrough = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.74), hinokiMat);
      spTrough.position.set(0, 0.17, -0.08);
      spTrough.rotation.x = 0.08;
      spGroup.add(spTrough);

      const spStream = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.68), spoutWaterMat);
      spStream.position.set(0, 0.21, -0.09);
      spStream.rotation.x = 0.08;
      spGroup.add(spStream);

      const spFall = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.24, 12), spoutWaterMat);
      spFall.position.set(0, 0.04, -0.44);
      spFall.rotation.x = -0.22;
      spGroup.add(spFall);

      group.add(spGroup);
    });

    // 밀키 옥빛 온천수 위를 고요히 떠다니는 백련(White Lotus) 플로팅 티라이트 5송이
    const lotusPadMat = this._makeSoftMat('#88cbb9', { roughness: 0.52 });
    const lotusPetalMat = this._makeSoftMat('#fffaf2', {
      emissive: new THREE.Color('#ffe8cc'),
      emissiveIntensity: 0.08,
      roughness: 0.38
    });
    const lotusFlameMat = new THREE.MeshStandardMaterial({
      color: '#fff8de',
      emissive: '#f4bc58',
      emissiveIntensity: 0.42,
      roughness: 0.20
    });
    const lotusPetalGeo = new THREE.SphereGeometry(0.075, 10, 8);
    lotusPetalGeo.scale(0.68, 0.34, 1.35);
    const lotusPadGeo = new THREE.CylinderGeometry(0.19, 0.17, 0.018, 16);
    const floatingLotuses = [];
    [
      { r: 1.58, a: 0.55, s: 1.02 },
      { r: 2.34, a: 1.78, s: 0.92 },
      { r: 1.86, a: 3.05, s: 1.06 },
      { r: 2.52, a: 4.32, s: 0.90 },
      { r: 1.66, a: 5.48, s: 0.96 }
    ].forEach((cfg, lIdx) => {
      const lWrap = new THREE.Group();
      lWrap.scale.setScalar(cfg.s);
      const pad = new THREE.Mesh(lotusPadGeo, lotusPadMat);
      lWrap.add(pad);

      for (let p = 0; p < 8; p++) {
        const pa = (p / 8) * Math.PI * 2;
        const pet = new THREE.Mesh(lotusPetalGeo, lotusPetalMat);
        pet.position.set(Math.cos(pa) * 0.095, 0.028, Math.sin(pa) * 0.095);
        pet.rotation.y = -pa + Math.PI * 0.5;
        pet.rotation.x = -0.34;
        lWrap.add(pet);
      }
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + 0.3;
        const petIn = new THREE.Mesh(lotusPetalGeo, lotusPetalMat);
        petIn.scale.setScalar(0.76);
        petIn.position.set(Math.cos(pa) * 0.055, 0.048, Math.sin(pa) * 0.055);
        petIn.rotation.y = -pa + Math.PI * 0.5;
        petIn.rotation.x = -0.62;
        lWrap.add(petIn);
      }
      const candleCore = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), lotusFlameMat);
      candleCore.position.y = 0.058;
      lWrap.add(candleCore);

      if (window.Game.BatchUtils) {
        window.Game.BatchUtils.compactStaticGroup(lWrap, { minBatchSize: 2 });
      }
      lWrap.position.set(Math.cos(cfg.a) * cfg.r, 0.502, Math.sin(cfg.a) * cfg.r);
      group.add(lWrap);
      floatingLotuses.push({ mesh: lWrap, radius: cfg.r, angle: cfg.a, phase: lIdx * 1.3 });
    });

    // 4. 24석(안쪽 10석 + 바깥쪽 14석): 알록달록 원색 대신 고급 스파 라운지 톤온톤 '히노키 & 리넨 페블 스툴'!
    const stoolCushionPts = [
      new THREE.Vector2(0.01, -0.08),
      new THREE.Vector2(0.50, -0.08),
      new THREE.Vector2(0.57, -0.02),
      new THREE.Vector2(0.58, 0.06),
      new THREE.Vector2(0.51, 0.125),
      new THREE.Vector2(0.34, 0.135),
      new THREE.Vector2(0.01, 0.132)
    ];
    const stoolCushionGeo = new THREE.LatheGeometry(stoolCushionPts, 28);
    const stoolWoodBaseGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.14, 24);
    const stoolTrimGeo = new THREE.TorusGeometry(0.49, 0.018, 8, 28);
    stoolTrimGeo.rotateX(Math.PI / 2);

    const innerLinenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f8f2e7'),
      emissive: new THREE.Color('#42382c'),
      emissiveIntensity: 0.05,
      roughness: 0.64,
      metalness: 0.01
    });
    const outerLinenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#efe4d2'),
      emissive: new THREE.Color('#3d3326'),
      emissiveIntensity: 0.05,
      roughness: 0.66,
      metalness: 0.01
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2c799'),
      emissive: new THREE.Color('#4a381d'),
      emissiveIntensity: 0.08,
      roughness: 0.38,
      metalness: 0.12
    });

    const seatHitGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.90, 12);
    const seatHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const seats = [];
    const seatHitMeshes = [];

    const addSeatRing = (count, radius, seatBaseY, angleOffset, tierName) => {
      const deckSurfaceY = tierName === 'inner' ? 0.448 : 0.688;
      const cushionMat = tierName === 'inner' ? innerLinenMat : outerLinenMat;
      for (let i = 0; i < count; i++) {
        const idx = seats.length;
        const sa = (i / count) * Math.PI * 2 + angleOffset;
        const sx = Math.cos(sa) * radius;
        const sz = Math.sin(sa) * radius;

        const stoolShadow = this._createContactShadowDisc(0.68, 0.68, 0.44);
        stoolShadow.position.set(sx, deckSurfaceY + 0.004, sz);
        group.add(stoolShadow);

        const woodBase = new THREE.Mesh(stoolWoodBaseGeo, hinokiMat);
        woodBase.position.set(sx, seatBaseY - 0.06, sz);
        woodBase.receiveShadow = true;
        group.add(woodBase);

        const trimRing = new THREE.Mesh(stoolTrimGeo, brassTrimMat);
        trimRing.position.set(sx, seatBaseY - 0.01, sz);
        group.add(trimRing);

        const cushion = new THREE.Mesh(stoolCushionGeo, cushionMat);
        cushion.position.set(sx, seatBaseY, sz);
        cushion.receiveShadow = true;
        group.add(cushion);

        const seatObj = {
          index: idx,
          tier: tierName,
          localX: sx,
          localY: seatBaseY,
          localZ: sz,
          worldX: hx + sx,
          worldY: hy + seatBaseY + 0.14,
          worldZ: hz + sz,
          faceAngle: Math.atan2(-sx, -sz),
          cushion
        };

        const seatHit = new THREE.Mesh(seatHitGeo, seatHitMat);
        seatHit.position.set(sx, seatBaseY + 0.24, sz);
        seatHit.userData.hotSpringSeat = seatObj;
        group.add(seatHit);
        seatHitMeshes.push(seatHit);
        seats.push(seatObj);
      }
    };

    // 안쪽 워터사이드 라운지 10석 + 바깥쪽 파노라마 테라스 14석 = 총 24석
    addSeatRing(10, 5.26, 0.56, 0.15, 'inner');
    addSeatRing(14, 8.20, 0.80, 0.38, 'outer');

    // 선택한 좌석을 은은한 샴페인 민트 빛무리로 감싸는 자리 옮기기 포커스 링
    const selRingTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.30, w * 0.5, h * 0.5, w * 0.49);
      g.addColorStop(0.00, 'rgba(180, 255, 245, 0.00)');
      g.addColorStop(0.52, 'rgba(162, 248, 236, 0.88)');
      g.addColorStop(0.80, 'rgba(255, 242, 206, 0.52)');
      g.addColorStop(1.00, 'rgba(255, 242, 206, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const selRingGeo = new THREE.PlaneGeometry(1.78, 1.78);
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

    // 5. 료칸·제주 노천 스파 감성의 건축형 수중 호롱 석등(Stone Spa Lanterns) 6기
    const lanternGlowTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.48);
      g.addColorStop(0.00, 'rgba(255, 244, 208, 0.72)');
      g.addColorStop(0.45, 'rgba(255, 226, 168, 0.28)');
      g.addColorStop(1.00, 'rgba(255, 220, 160, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const lanternChamberMat = new THREE.MeshStandardMaterial({
      color: '#fff6dc',
      emissive: '#f2b857',
      emissiveIntensity: 0.36,
      roughness: 0.22,
      transparent: true,
      opacity: 0.92
    });
    // 석등 지붕 상단 경사면 법선이 위(+Y)를 향하도록 하단->처마->상단 꼭짓점 순서로 구성
    const lanternRoofPts = [
      new THREE.Vector2(0.01, -0.02),
      new THREE.Vector2(0.42, -0.02),
      new THREE.Vector2(0.50, 0.01),
      new THREE.Vector2(0.44, 0.07),
      new THREE.Vector2(0.14, 0.21),
      new THREE.Vector2(0.01, 0.26)
    ];
    const lanternRoofGeo = new THREE.LatheGeometry(lanternRoofPts, 8);
    const spaLanternOrbs = [];

    for (let p = 0; p < 6; p++) {
      const pa = (p / 6) * Math.PI * 2 + 0.26;
      const lr = 9.72;
      const lx = Math.cos(pa) * lr;
      const lz = Math.sin(pa) * lr;

      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 0.684, lz);
      lGroup.rotation.y = -pa;

      const lFloorGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.3, 2.3),
        new THREE.MeshBasicMaterial({
          map: lanternGlowTex,
          transparent: true,
          opacity: 0.48,
          depthWrite: false
        })
      );
      lFloorGlow.rotation.x = -Math.PI / 2;
      lFloorGlow.position.y = 0.012;
      lGroup.add(lFloorGlow);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.22, 8), travertineMat);
      plinth.position.y = 0.11;
      lGroup.add(plinth);

      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.56, 12), hinokiMat);
      column.position.y = 0.50;
      lGroup.add(column);

      const deckPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.08, 8), travertineMat);
      deckPlate.position.y = 0.82;
      lGroup.add(deckPlate);

      const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.32, 12), lanternChamberMat);
      chamber.position.y = 1.02;
      lGroup.add(chamber);
      spaLanternOrbs.push(chamber);

      const roof = new THREE.Mesh(lanternRoofGeo, travertineMat);
      roof.position.y = 1.20;
      lGroup.add(roof);

      group.add(lGroup);
    }

    // 6. 테라스와 자연스럽게 어우러지는 크림·샌드스톤 자연 암석 정원 & 백산호·옥빛 해초 조경
    const warmLimestoneMat = this._makeSoftMat('#e8dfd0', {
      emissive: new THREE.Color('#3b3226'),
      emissiveIntensity: 0.04,
      roughness: 0.74
    });
    const sandBoulderMat = this._makeSoftMat('#d9ccb8', {
      emissive: new THREE.Color('#352c20'),
      emissiveIntensity: 0.04,
      roughness: 0.76
    });
    const ivoryCoralMat = this._makeSoftMat('#faf2e6', {
      emissive: new THREE.Color('#ffe5cf'),
      emissiveIntensity: 0.07,
      roughness: 0.44
    });
    const sageCoralMat = this._makeSoftMat('#9ae0cd', {
      emissive: new THREE.Color('#48b5a0'),
      emissiveIntensity: 0.06,
      roughness: 0.46
    });

    // 진입 계단(남서쪽 ~3.93 rad)과 파빌리온 정면(북동쪽 ~0.78 rad)을 비워 둔 외곽 자연석 가든
    const gardenAngles = [0.14, 1.38, 1.92, 2.48, 3.06, 4.66, 5.22, 5.76];
    gardenAngles.forEach((ga, gIdx) => {
      const gr = 11.15 + (gIdx % 2) * 0.38;
      const gx = Math.cos(ga) * gr;
      const gz = Math.sin(ga) * gr;
      const gWrap = new THREE.Group();
      gWrap.position.set(gx, 0.06, gz);
      gWrap.rotation.y = -ga + 0.35;

      const isBackSide = ga >= 1.2 && ga <= 3.1;
      const mainH = isBackSide ? (0.95 + (gIdx % 2) * 0.28) : (0.68 + (gIdx % 2) * 0.20);
      const rMain = new THREE.Mesh(
        this._geos.pebbleSphere,
        gIdx % 2 === 0 ? warmLimestoneMat : sandBoulderMat
      );
      rMain.scale.set(1.52, mainH * 0.72, 1.18);
      rMain.position.y = mainH * 0.28;
      rMain.receiveShadow = true;
      gWrap.add(rMain);

      const rSub = new THREE.Mesh(
        this._geos.pebbleSphere,
        gIdx % 2 === 0 ? sandBoulderMat : warmLimestoneMat
      );
      rSub.scale.set(1.02, mainH * 0.48, 0.86);
      rSub.position.set(0.82, mainH * 0.18, 0.24);
      gWrap.add(rSub);

      // 어색한 원반 대신 유려한 백산호·옥빛 수중 식물 봉오리 포인트
      const fanMat = gIdx % 2 === 0 ? ivoryCoralMat : sageCoralMat;
      for (let b = 0; b < 3; b++) {
        const stalk = new THREE.Mesh(this._geos.coralBranch, fanMat);
        stalk.scale.set(0.75, 0.85 + b * 0.18, 0.75);
        stalk.position.set(-0.26 + b * 0.18, mainH * 0.42 + 0.16, -0.10 + (b % 2) * 0.12);
        stalk.rotation.z = (b - 1) * 0.24;
        gWrap.add(stalk);
      }

      group.add(gWrap);
    });

    // 뒤편 중앙(북동 방향)의 구슬 아치를 대체하는 하이엔드 '편백 · 트래버틴 수중 스파 파빌리온 퍼걸러'
    const backPavilionAngle = Math.PI * 0.25;
    const pavGroup = new THREE.Group();
    pavGroup.position.set(Math.cos(backPavilionAngle) * 10.02, 0.684, Math.sin(backPavilionAngle) * 10.02);
    pavGroup.rotation.y = -backPavilionAngle + Math.PI * 0.5;

    [-2.25, 2.25].forEach(pxOff => {
      const colPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.68), travertineMat);
      colPlinth.position.set(pxOff, 0.13, 0);
      colPlinth.receiveShadow = true;
      pavGroup.add(colPlinth);

      const colSub = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.50), travertineStepMat);
      colSub.position.set(pxOff, 0.30, 0);
      pavGroup.add(colSub);

      const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 2.38, 16), hinokiMat);
      colShaft.position.set(pxOff, 1.52, 0);
      pavGroup.add(colShaft);

      const collarLow = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 16), brassTrimMat);
      collarLow.position.set(pxOff, 0.40, 0);
      pavGroup.add(collarLow);

      const collarHigh = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.06, 16), brassTrimMat);
      collarHigh.position.set(pxOff, 2.32, 0);
      pavGroup.add(collarHigh);
    });

    // 절제된 비례감의 2단 편백나무 가로보(Tie Beam & Lintel) + 루버 서까래 + 트래버틴 처마 캡
    const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.15, 0.22), hinokiMat);
    tieBeam.position.set(0, 2.24, 0);
    pavGroup.add(tieBeam);

    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(6.15, 0.20, 0.48), hinokiMat);
    mainBeam.position.set(0, 2.66, 0);
    pavGroup.add(mainBeam);

    for (let s = -4; s <= 4; s++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 1.16), hinokiMat);
      louver.position.set(s * 0.64, 2.80, 0);
      pavGroup.add(louver);
    }

    const roofStoneCap = new THREE.Mesh(new THREE.BoxGeometry(6.42, 0.09, 0.64), travertineMat);
    roofStoneCap.position.set(0, 2.88, 0);
    pavGroup.add(roofStoneCap);

    // 퍼걸러 가로보 아래에 고요하게 매달린 웜 앰버 펜던트 등불 한 쌍
    [-1.32, 1.32].forEach(lxOff => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), brassTrimMat);
      cord.position.set(lxOff, 2.04, 0);
      pavGroup.add(cord);

      const pCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.05, 12), hinokiMat);
      pCap.position.set(lxOff, 1.86, 0);
      pavGroup.add(pCap);

      const pGlobe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.24, 12), lanternChamberMat);
      pGlobe.position.set(lxOff, 1.72, 0);
      pavGroup.add(pGlobe);
      spaLanternOrbs.push(pGlobe);
    });

    group.add(pavGroup);

    // 7. 터치 착석용 투명 히트 디스크 (탕 중앙 등 좌석 외 영역 클릭용)
    const hitDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(10.6, 10.6, 2.6, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitDisk.position.y = 1.2;
    group.add(hitDisk);

    // 8. 섬세하고 맑게 피어오르는 진주빛 미세 온천 기포
    const bCount = 120;
    const bGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = i < 36 ? (Math.random() * 0.95) : (1.1 + Math.random() * 2.15);
      bPos[i * 3] = hx + Math.cos(a) * r;
      bPos[i * 3 + 1] = hy + 0.58 + Math.random() * Math.max(2.2, Math.abs(hy) - 0.5);
      bPos[i * 3 + 2] = hz + Math.sin(a) * r;
    }
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));

    const hbTex = window.Game.createBakedTexture(64, 64, (hbCtx) => {
      const hbGrad = hbCtx.createRadialGradient(25, 23, 2, 32, 32, 28);
      hbGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
      hbGrad.addColorStop(0.48, 'rgba(212, 250, 248, 0.56)');
      hbGrad.addColorStop(1.0, 'rgba(212, 250, 248, 0.0)');
      hbCtx.fillStyle = hbGrad;
      hbCtx.beginPath();
      hbCtx.arc(32, 32, 28, 0, Math.PI * 2);
      hbCtx.fill();
    });

    const bMat = new THREE.PointsMaterial({
      size: 0.21,
      map: hbTex,
      color: 0xf4fffe,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    const hotBubbles = new THREE.Points(bGeo, bMat);
    this.scene.add(hotBubbles);

    // 9. 여러 다이버가 모였을 때 은은한 자개 진주빛으로 감도는 소프트 오로라 물결 후광 링 (원색 변색 없이 품격 유지!)
    const auroraRingTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.24, w * 0.5, h * 0.5, w * 0.49);
      g.addColorStop(0.00, 'rgba(180, 252, 245, 0.00)');
      g.addColorStop(0.45, 'rgba(195, 250, 246, 0.65)');
      g.addColorStop(0.75, 'rgba(235, 224, 255, 0.42)');
      g.addColorStop(1.00, 'rgba(255, 230, 240, 0.00)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    const auroraHaloMat = new THREE.MeshBasicMaterial({
      map: auroraRingTex,
      color: 0xb8f7ef,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const auroraGeo = new THREE.PlaneGeometry(8.8, 8.8);
    auroraGeo.rotateX(-Math.PI / 2);
    const auroraHalo = new THREE.Mesh(auroraGeo, auroraHaloMat);
    auroraHalo.position.y = 0.515;
    auroraHalo.visible = false;
    group.add(auroraHalo);

    this.scene.add(group);
    this.hotSpring = {
      x: hx,
      y: hy,
      z: hz,
      radius: 11.4,
      proximityRadius: 15.2,
      group,
      hitMesh: hitDisk,
      seats,
      seatHitMeshes,
      selectedSeatRing,
      bubbles: hotBubbles,
      poolDisk,
      poolGlowMat,
      spaRipples,
      spaMistVeil,
      floatingLotuses,
      spaLanternOrbs,
      auroraHalo,
      auroraHaloMat,
      rainbowActive: false,
      coreGem,
      warmLight
    };
    hitDisk.userData.hotSpring = this.hotSpring;
  }

  pickHotSpringSeat(raycaster, maxDist = 48) {
    if (!this.hotSpring || this.activeSpace !== 'public' || !raycaster || !raycaster.ray) return null;
    const hs = this.hotSpring;

    if (hs.seatHitMeshes && hs.seatHitMeshes.length > 0 && typeof raycaster.intersectObjects === 'function') {
      const hits = raycaster.intersectObjects(hs.seatHitMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        if (hits[i].distance <= maxDist && hits[i].object && hits[i].object.userData.hotSpringSeat) {
          return hits[i].object.userData.hotSpringSeat;
        }
      }
    }

    // 모바일 터치 보정을 위한 광선 근접 좌석 판정 (반경 0.90m)
    const ray = raycaster.ray;
    let best = null;
    let bestSq = 0.90 * 0.90;
    for (let i = 0; i < hs.seats.length; i++) {
      const s = hs.seats[i];
      const pt = { x: s.worldX, y: s.worldY, z: s.worldZ };
      const dx = pt.x - ray.origin.x;
      const dy = pt.y - ray.origin.y;
      const dz = pt.z - ray.origin.z;
      if (dx * dx + dy * dy + dz * dz > maxDist * maxDist) continue;
      if (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z < 0) continue;
      const dSq = ray.distanceSqToPoint(pt);
      if (dSq <= bestSq) {
        bestSq = dSq;
        best = s;
      }
    }
    return best;
  }

  setHighlightedHotSpringSeat(seat) {
    if (!this.hotSpring || !this.hotSpring.selectedSeatRing) return;
    const ring = this.hotSpring.selectedSeatRing;
    if (!seat) {
      ring.visible = false;
      return;
    }
    ring.position.set(seat.localX, seat.localY + 0.16, seat.localZ);
    ring.visible = true;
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
      if (this.hotSpring && Math.hypot(px - this.hotSpring.x, pz - this.hotSpring.z) < 15.2 + pad) return true;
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

      // 외곽 깊은 바다 부채산호·연산호·산호초 화원 대폭 확충 (r = 54.5 ~ 84.5m, 20곳)
      [0.24, 55.5, 7.2, 'deep', 0],
      [0.62, 62.5, 7.6, 'deep', 1],
      [0.98, 70.2, 8.0, 'deep', 2],
      [1.32, 78.5, 8.2, 'deep', 0],
      [1.68, 56.8, 7.4, 'deep', 1],
      [2.04, 65.0, 7.8, 'deep', 2],
      [2.38, 73.5, 8.1, 'deep', 0],
      [2.72, 82.0, 8.4, 'deep', 1],
      [3.06, 57.5, 7.3, 'deep', 2],
      [3.42, 66.2, 7.7, 'deep', 0],
      [3.76, 74.8, 8.0, 'deep', 1],
      [4.12, 83.2, 8.4, 'deep', 2],
      [4.46, 56.0, 7.3, 'deep', 0],
      [4.80, 64.2, 7.7, 'deep', 1],
      [5.14, 72.8, 8.0, 'deep', 2],
      [5.48, 81.5, 8.3, 'deep', 0],
      [5.82, 58.5, 7.5, 'deep', 1],
      [6.12, 68.4, 7.9, 'deep', 2],
      [0.44, 84.2, 8.5, 'deep', 0],
      [3.24, 80.5, 8.3, 'deep', 2]
    ];

    patchDefs.forEach(([ang, dist, patchR, tier, famIdx], pIdx) => {
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      if (isExcluded(cx, cz, patchR * 0.42)) return;
      const cy = this.getGroundHeight(cx, cz);
      if (cy > -1.42) return;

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
      const coreScale = tier === 'lagoon' ? 0.96 : (tier === 'slope' ? 1.12 : 1.24);
      this._createNaturalReefColony(cx, cy, cz, fam.main, fam.sub, fam.accent, coreScale, fam.rock, pIdx);

      if (tier !== 'deep') {
        this.coralRestAnchors.push({ spotId: 'public', isNaturalReef: true, x: cx, y: Math.min(-0.85, cy + 1.05), z: cz });
      } else {
        this.coralRestAnchors.push({ spotId: 'public', isDeepAnchor: true, x: cx, y: Math.min(-8.5, cy + 1.20), z: cz });
      }

      // (B) 모래 바닥에서 돌판 없이 바로 피어나는 다채로운 파스텔 산호들 (깊은 해저도 풍성하게 5개 배치)
      const midCount = tier === 'deep' ? 5 : (tier === 'slope' ? 4 : 3);
      for (let m = 0; m < midCount; m++) {
        const t = (m / midCount) * Math.PI * 2 + hash01(pIdx * 17 + m) * 0.55;
        const along = Math.cos(t) * patchR * (0.48 + hash01(pIdx * 11 + m * 3) * 0.42);
        const across = Math.sin(t) * patchR * (0.34 + hash01(pIdx * 19 + m * 5) * 0.32);
        const mx = cx + Math.cos(ridgeYaw) * along - Math.sin(ridgeYaw) * across;
        const mz = cz + Math.sin(ridgeYaw) * along + Math.cos(ridgeYaw) * across;
        if (isExcluded(mx, mz, 0.5)) continue;
        const my = this.getGroundHeight(mx, mz);
        if (my > -1.35) continue;

        const distRatio = Math.hypot(mx - cx, mz - cz) / patchR;
        const sc = (1.14 - distRatio * 0.24) * (my > -2.1 ? 0.86 : (tier === 'deep' ? 1.14 : 1.0));
        const cPrimary = m % 3 === 0 ? fam.main : (m % 3 === 1 ? fam.sub : fam.accent);
        const cSecondary = m % 2 === 0 ? fam.accent : fam.sub;

        if (tier === 'deep') {
          const dKind = (pIdx + m) % 7;
          if (dKind === 0) {
            this._createSeaFan(mx, my, mz, cPrimary, sc * 1.24, ridgeYaw + 0.3, this.publicUnderwaterFloraGroup, 'public', 'none');
          } else if (dKind === 1) {
            this._createTubeCoral(mx, my, mz, cPrimary, sc * 1.16, this.publicUnderwaterCoralGroup, 'none');
          } else if (dKind === 2) {
            this._createJejuSoftCoralBouquet(mx, my, mz, cPrimary, cSecondary, sc * 1.16, this.publicUnderwaterFloraGroup, 'public', 'none');
          } else if (dKind === 3) {
            this._createBubbleCoralCluster(mx, my, mz, cPrimary, cSecondary, sc * 1.10, this.publicUnderwaterCoralGroup, 'none');
          } else if (dKind === 4) {
            this._createDreamCrystalLotusGarden(mx, my, mz, cPrimary, cSecondary, fam.accent, sc * 1.08, this.publicUnderwaterCoralGroup, 'none');
          } else if (dKind === 5) {
            this._createTableCoral(mx, my, mz, cPrimary, sc * 1.14, this.publicUnderwaterCoralGroup, 'none');
          } else {
            this._createStaghornThicket(mx, my, mz, cPrimary, cSecondary, sc * 1.14, this.publicUnderwaterCoralGroup, 'none');
          }
        } else {
          const rKind = (pIdx * 3 + m * 2) % 8;
          if (rKind === 0) {
            this._createTableCoral(mx, my, mz, cPrimary, sc * 1.08, this.publicUnderwaterCoralGroup, 'none');
          } else if (rKind === 1) {
            this._createStaghornThicket(mx, my, mz, cPrimary, cSecondary, sc * 1.08, this.publicUnderwaterCoralGroup, 'none');
          } else if (rKind === 2) {
            this._createJejuSoftCoralBouquet(mx, my, mz, cPrimary, cSecondary, sc * 1.08, this.publicUnderwaterFloraGroup, 'public', 'none');
          } else if (rKind === 3) {
            this._createSeaFan(mx, my, mz, cPrimary, sc * 1.12, ridgeYaw + m * 0.6, this.publicUnderwaterFloraGroup, 'public', 'none');
          } else if (rKind === 4) {
            this._createTubeCoral(mx, my, mz, cPrimary, sc * 1.02, this.publicUnderwaterCoralGroup, 'none');
          } else if (rKind === 5) {
            this._createBubbleCoralCluster(mx, my, mz, cPrimary, cSecondary, sc * 1.00, this.publicUnderwaterCoralGroup, 'none');
          } else if (rKind === 6) {
            this._createDreamCrystalLotusGarden(mx, my, mz, cPrimary, cSecondary, fam.accent, sc * 0.98, this.publicUnderwaterCoralGroup, 'none');
          } else {
            this._createBrainCoralAndRock(mx, my, mz, cPrimary, sc * 0.96, this.publicUnderwaterCoralGroup, 'none');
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

      // (C) 군락 가장자리: 돌판 없이 모래 위에 피어난 말미잘과 파스텔 꽃송이 포인트
      const edgeCount = tier === 'deep' ? 3 : 2;
      for (let f = 0; f < edgeCount; f++) {
        const fa = ridgeYaw + (f / edgeCount) * Math.PI * 2 + 0.42;
        const fr = patchR * (0.74 + hash01(pIdx * 23 + f * 7) * 0.24);
        const fx = cx + Math.cos(fa) * fr;
        const fz = cz + Math.sin(fa) * fr;
        if (isExcluded(fx, fz, 0.4)) continue;
        const fy = this.getGroundHeight(fx, fz);
        if (fy > -1.32) continue;

        if ((pIdx + f) % 2 === 0) {
          this._createSoftAnemoneCluster(fx, fy, fz, fam.main, fam.accent, tier === 'deep' ? 1.02 : 0.90, this.publicUnderwaterFloraGroup, 'public', 'none');
        } else {
          this._createCoralFlowerbedPatch(fx, fy, fz, fam.sub, fam.accent, tier === 'deep' ? 1.04 : 0.92, this.publicUnderwaterCoralGroup, 'none');
        }
      }
    });

    // 1-b. 넓은 모래 물길과 깊은 해저 바닥 사이사이에 피어난 단독 파스텔 산호 꽃송이 34곳 (해저 깊은 곳 20곳 추가!)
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
      const sy = this.getGroundHeight(sx, sz);
      if (sy > -1.38) continue;
      const fam = isDeepScatter && sIdx % 2 === 0
        ? deepFamilies[sIdx % deepFamilies.length]
        : reefFamilies[sIdx % reefFamilies.length];
      const sc = isDeepScatter ? 1.12 : 0.92;
      if (sIdx % 4 === 0) {
        this._createJejuSoftCoralBouquet(sx, sy, sz, fam.main, fam.sub, sc, this.publicUnderwaterFloraGroup, 'public', 'none');
      } else if (sIdx % 4 === 1) {
        this._createStaghornThicket(sx, sy, sz, fam.sub, fam.accent, sc * 0.98, this.publicUnderwaterCoralGroup, 'none');
      } else if (sIdx % 4 === 2) {
        this._createDreamCrystalLotusGarden(sx, sy, sz, fam.main, fam.sub, fam.accent, sc * 0.96, this.publicUnderwaterCoralGroup, 'none');
      } else {
        this._createSeaFan(sx, sy, sz, fam.main, sc * 1.15, sAng + 0.8, this.publicUnderwaterFloraGroup, 'public', 'none');
      }
    }

    // 2. 싱그러운 초록 미역·다시마·감태 숲 40곳 & 초록 잘피 풀밭 26곳 & 하늘거리는 리본 해초 26곳 대폭 확충!
    // (기존 y > -2.85 제한을 풀어 얕은 여울부터 산호초 주변까지 초록 해초와 미역이 시원하고 풍성하게 어우러짐!)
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
      const y = this.getGroundHeight(x, z);
      if (y > -1.38) continue;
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
      const sy = this.getGroundHeight(sx, sz);
      if (sy > -1.22) continue;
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
      const y = this.getGroundHeight(x, z);
      if (y > -1.32) continue;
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

    // 4. 대왕 진주조개 9개 & 바닷속 황금 보석모둠상자 10곳 (얕은 산호초·중수심·심해 골고루 배치)
    const clamAngles = [0.35, 1.05, 1.75, 2.45, 3.18, 3.88, 4.58, 5.22, 5.88];
    clamAngles.forEach((ang, idx) => {
      const dist = 26.8 + (idx % 3) * 13.0;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      if (isExcluded(cx, cz, 0.2)) return;
      this._createInteractiveClam(cx, cz);
    });

    const chestSpots = [
      [0.28, 27.5],
      [1.18, 31.0],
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
      if (isExcluded(cx, cz, 0.15)) return;
      this._createTreasureChest(cx, cz, idx * 1.15);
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
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.96 * scale, 0.88 * scale, 'public');
    }
    return g;
  }

  // 군락마다 서로 다른 테마로 다채롭게 피어나는 여백 있는 파스텔 산호초 포인트 군락! (과밀 돌판 제거)
  _createNaturalReefColony(x, y, z, colA, colB, colC, scale = 1.0, rockHex = '#a8d6ea', themeSeed = 0) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    g.position.set(x, y - 0.10, z);
    g.scale.setScalar(scale);

    // 중심부에는 바다 모래와 자연스럽게 이어지는 밝은 산호모래 석회암 2개만 낮고 아담하게 배치
    const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
    const liveRockMain = this._makeSoftMat(rockHex, {
      soften: 1.0,
      velvet: false,
      map: this._liveRockTex,
      roughness: 0.86
    });
    const rocks = [
      [0, 0.14, 0, 1.38, 0.44, 1.24, 0.3 + themeSeed * 0.5],
      [-0.78, 0.09, 0.38, 0.92, 0.34, 0.84, 1.4 + themeSeed * 0.3]
    ];
    rocks.forEach(([rx, ry, rz, sx, sy, sz, rot]) => {
      const m = new THREE.Mesh(reefGeo, liveRockMain);
      m.scale.set(sx, sy, sz);
      m.position.set(rx, ry, rz);
      m.rotation.y = rot;
      g.add(m);
    });

    this.publicUnderwaterCoralGroup.add(g);
    this.registerUnderwaterObstacle(x, y, z, 1.32 * scale, 1.12 * scale, 'public');

    // 모든 군락이 똑같아 보이지 않도록 themeSeed에 따라 4가지 개성 있는 산호 조합 + 초록 해초 포인트로 분화!
    const variant = Math.abs(themeSeed) % 4;
    if (variant === 0) {
      // 테마 1: 우아한 파스텔 테이블산호 & 살랑이는 부채산호 & 별꽃 튜브산호
      this._createTableCoral(x - 0.28 * scale, y + 0.18 * scale, z + 0.16 * scale, colA, 1.12 * scale, this.publicUnderwaterCoralGroup, 'none');
      this._createSeaFan(x + 0.72 * scale, y + 0.12 * scale, z - 0.28 * scale, colB, 1.18 * scale, x * 0.4, this.publicUnderwaterFloraGroup, 'public', 'none');
      this._createTubeCoral(x - 0.56 * scale, y + 0.06 * scale, z - 0.54 * scale, colC, 0.96 * scale, this.publicUnderwaterCoralGroup, 'none');
    } else if (variant === 1) {
      // 테마 2: 화사한 투톤 사슴뿔 산호수 & 연산호 꽃다발 & 말미잘
      this._createStaghornThicket(x + 0.12 * scale, y + 0.16 * scale, z + 0.08 * scale, colA, colC, 1.18 * scale, this.publicUnderwaterCoralGroup, 'none');
      this._createJejuSoftCoralBouquet(x - 0.72 * scale, y + 0.10 * scale, z + 0.32 * scale, colB, colC, 1.12 * scale, this.publicUnderwaterFloraGroup, 'public', 'none');
      this._createSoftAnemoneCluster(x + 0.62 * scale, y + 0.04 * scale, z + 0.64 * scale, colC, colA, 0.94 * scale, this.publicUnderwaterFloraGroup, 'public', 'none');
    } else if (variant === 2) {
      // 테마 3: 나선 장미산호 화관 & 몽글몽글 버블산호 & 부채산호
      this._createDreamCrystalLotusGarden(x - 0.10 * scale, y + 0.18 * scale, z + 0.10 * scale, colA, colB, colC, 1.14 * scale, this.publicUnderwaterCoralGroup, 'none');
      this._createBubbleCoralCluster(x + 0.74 * scale, y + 0.06 * scale, z - 0.22 * scale, colB, colC, 1.02 * scale, this.publicUnderwaterCoralGroup, 'none');
      this._createSeaFan(x - 0.78 * scale, y + 0.08 * scale, z - 0.36 * scale, colC, 1.14 * scale, z * 0.5, this.publicUnderwaterFloraGroup, 'public', 'none');
    } else {
      // 테마 4: 둥근 뇌산호 & 풍성한 연산호 부케 & 파스텔 폴립 꽃밭
      this._createBrainCoralAndRock(x - 0.16 * scale, y + 0.16 * scale, z - 0.08 * scale, colA, 1.04 * scale, this.publicUnderwaterCoralGroup, 'none');
      this._createJejuSoftCoralBouquet(x + 0.68 * scale, y + 0.10 * scale, z + 0.26 * scale, colB, colA, 1.14 * scale, this.publicUnderwaterFloraGroup, 'public', 'none');
      this._createCoralFlowerbedPatch(x - 0.58 * scale, y + 0.04 * scale, z + 0.68 * scale, colC, colB, 0.98 * scale, this.publicUnderwaterCoralGroup, 'none');
    }
    // 암초 옆에 싱그러운 초록 리본 해초 한 포기를 함께 피워 다채로운 색감 조화 완성
    this._createSeaweed(x + 0.88 * scale, y, z - 0.68 * scale, this.publicUnderwaterFloraGroup, 'public');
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
    const tipGemHex = '#fff5cf';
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
      map: this._coralPolypTex,
      emissive: new THREE.Color(tipGemHex),
      emissiveIntensity: 0.24,
      roughness: 0.40
    });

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

      // 1차 주가지
      const mainBr = new THREE.Mesh(brGeo, branchMat);
      mainBr.scale.set(0.96, lenSc, 0.96);
      limb.add(mainBr);

      // 2차 상단 Y자 분지
      const upperFork = new THREE.Mesh(brGeo, i % 2 === 0 ? axialTipMat : subBranchMat);
      upperFork.scale.set(0.68, lenSc * 0.64, 0.68);
      upperFork.position.set(0.06, 0.31 * lenSc, 0.01);
      upperFork.rotation.z = -0.50;
      upperFork.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.34;
      limb.add(upperFork);

      // 3차 반대편 비대칭 곁가지
      if (i % 3 !== 2) {
        const sideTwig = new THREE.Mesh(brGeo, axialTipMat);
        sideTwig.scale.set(0.54, lenSc * 0.46, 0.54);
        sideTwig.position.set(0.03, 0.19 * lenSc, -0.01);
        sideTwig.rotation.z = 0.44;
        sideTwig.rotation.x = (i % 2 === 0 ? -1 : 1) * 0.38;
        limb.add(sideTwig);
      }

      g.add(limb);
    }

    targetGrp.add(g);
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.64 * scale, 0.84 * scale, 'public');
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
    const colShallowBed = new THREE.Color('#42bfcf');
    const colMidBed = new THREE.Color('#279bb8');
    const colAbyssBed = new THREE.Color('#1b779b');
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
    });

    for (let b = 0; b < 4; b++) {
      const ba = b * 1.57 + 0.3;
      const br = 0.16 + (b % 2) * 0.18;
      const twig = new THREE.Mesh(brGeo, b % 2 === 0 ? subPlateMat : plateMat);
      twig.scale.set(0.44, 0.36 + (b % 2) * 0.08, 0.44);
      twig.position.set(-0.06 + Math.cos(ba) * br, 0.72 + (b % 2) * 0.06, 0.04 + Math.sin(ba) * br);
      twig.rotation.set(Math.sin(ba) * 0.18, ba, -Math.cos(ba) * 0.18);
      g.add(twig);
    }

    targetTableGrp.add(g);
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.84 * scale, 0.90 * scale, 'public');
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

    const swayWrap = new THREE.Group();
    const stem = new THREE.Mesh(this._geos.coralStem, stemHoldMat);
    stem.scale.set(0.46, 0.56, 0.42);
    stem.position.y = 0.16;
    swayWrap.add(stem);

    for (let r = -4; r <= 4; r++) {
      const ang = r * 0.22;
      const hLen = 1.24 - Math.abs(r) * 0.08;
      const rib = new THREE.Mesh(ribGeo, Math.abs(r) % 2 === 1 ? subMat : mat);
      rib.scale.set(0.98, hLen, 0.84);
      rib.position.set(Math.sin(ang) * 0.14, 0.22 + Math.cos(ang) * 0.06, (r % 2) * 0.014);
      rib.rotation.z = -ang;
      rib.rotation.y = (r % 2 === 0 ? 1 : -1) * 0.08;
      swayWrap.add(rib);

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
        const blossom = new THREE.Mesh(crownGeo, subMat);
        blossom.scale.setScalar(0.34);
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
      crown.scale.setScalar(scXZ * 0.76);
      crown.position.set(0.022 * scXZ, 0.60 * scY, 0);
      crown.rotation.y = a;
      pipeWrap.add(crown);

      g.add(pipeWrap);
    }
    targetTubeGrp.add(g);
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.64 * scale, 0.82 * scale, 'public');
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
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.76 * scale, 0.76 * scale, 'public');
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
      const tent = new THREE.Mesh(lobeGeo, (i % 2 === 0 || isInner) ? tentMat : bodyMat);
      tent.scale.set(0.58, tLen, 0.58);
      tent.position.set(Math.cos(a) * r, isInner ? 0.06 : 0.03, Math.sin(a) * r);
      tent.rotation.set(Math.sin(a) * spread, -a, -Math.cos(a) * spread);
      swayHead.add(tent);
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
    const matA = this._makeSoftMat(colorHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.21,
      roughness: 0.34
    });
    const matB = this._makeSoftMat(altOrbHex, {
      soften: 1.0,
      velvet: false,
      map: this._coralPolypTex,
      emissive: new THREE.Color(altOrbHex),
      emissiveIntensity: 0.23,
      roughness: 0.32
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
      const m = new THREE.Mesh(this._geos.coralDome, idx % 2 === 0 ? matB : matA);
      m.scale.set(os * 1.26, os * 0.88, os * 1.04);
      m.position.set(ox, oy, oz);
      m.rotation.set((idx % 3 - 1) * 0.14, idx * 1.15, 0.10);
      g.add(m);
    });

    const innerPolyp = new THREE.Mesh(crownGeo, matB);
    innerPolyp.scale.setScalar(0.68);
    innerPolyp.position.set(0.0, 0.48, 0.0);
    g.add(innerPolyp);

    targetBubGrp.add(g);
    if (isPublicCoral) {
      this.registerUnderwaterObstacle(x, y, z, 0.72 * scale, 0.74 * scale, 'public');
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
      title: '반짝이는 대왕 진주조개!',
      desc: '조개가 살짝 열리며 영롱한 분홍빛 진주가 인사를 건네네요!'
    };
    root.traverse(c => { c.userData.interactiveProp = propObj; });
    this.interactiveProps.push(propObj);
  }

  _createTreasureChest(x, z, rotY) {
    const THREE = window.THREE;
    const y = this.getGroundHeight(x, z);
    const root = new THREE.Group();
    root.position.set(x, y + 0.24, z);
    root.rotation.y = rotY;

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

    // 상자 속에 가득 담긴 루비·사파이어·에메랄드 보석 결정과 은은한 황금 후광 링!
    const gemPalette = ['#ff5d8f', '#4cc9f0', '#72efdd', '#c77dff'];
    gemPalette.forEach((gCol, gIdx) => {
      const gem = new THREE.Mesh(
        this._geos.abyssCrystal,
        new THREE.MeshPhongMaterial({ color: gCol, emissive: gCol, emissiveIntensity: 0.45, specular: 0xffffff, shininess: 120 })
      );
      gem.scale.setScalar(0.32);
      gem.position.set(-0.24 + gIdx * 0.16, 0.36 + (gIdx % 2) * 0.05, (gIdx % 2 === 0 ? 1 : -1) * 0.08);
      gem.rotation.set(0.3 * gIdx, 0.6 * gIdx, 0.2);
      root.add(gem);
    });

    const haloGeo = new THREE.RingGeometry(0.62, 0.92, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const chestHalo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffe169,
        transparent: true,
        opacity: 0.42,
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
      title: '황금 보석상자 발견 대박 보상!',
      desc: '상자 안에서 영롱한 바다유리·무지개자개·별모래 보따리가 쏟아져 나왔어요!'
    };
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
      const mapTable = isOpenSkySpace ? this.skyDomeMapByMood : this.underDomeMapByMood;
      const desiredMap = (mapTable && mapTable[moodKey]) || (mapTable && mapTable.day);
      if (desiredMap && this.envDomeMat.map !== desiredMap) {
        this.envDomeMat.map = desiredMap;
        this.envDomeMat.needsUpdate = true;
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
              this.cloudUniforms.uCloudTop.value.set('#cce6ff');
              this.cloudUniforms.uCloudMid.value.set('#6d95c7');
              this.cloudUniforms.uCloudBot.value.set('#315282');
            }
            if (this.cloudMistMat) {
              this.cloudMistMat.color.set('#446b9e');
              this.cloudMistMat.opacity = 0.38;
            }
            if (this.celestialOrbMat) {
              this.celestialOrbMat.map = this.moonOrbTex;
              this.celestialOrbMat.color.set('#ffffff');
              this.celestialOrbMat.needsUpdate = true;
            }
            this.celestialHaloMat.color.set('#b4d8ff');
            if (this.celestialOuterGlowMat) {
              this.celestialOuterGlowMat.color.set('#6ca8f8');
              this.celestialOuterGlowMat.opacity = 0.36;
            }
            this.celestialGroup.position.set(36, 35, -136);
          } else {
            if (this.cloudUniforms) {
              this.cloudUniforms.uCloudTop.value.set('#ffffff');
              this.cloudUniforms.uCloudMid.value.set('#f2fbff');
              this.cloudUniforms.uCloudBot.value.set('#cdebfb');
            }
            if (this.cloudMistMat) {
              this.cloudMistMat.color.set('#e4f6ff');
              this.cloudMistMat.opacity = 0.52;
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
        this.waterTex.offset.x = Math.sin(this.time * 0.34) * 0.085 + this.time * 0.026;
        this.waterTex.offset.y = Math.cos(this.time * 0.27) * 0.085 + this.time * 0.021;
      }
      if (this.waterTex2) {
        this.waterTex2.offset.x = -this.time * 0.028 + Math.cos(this.time * 0.38) * 0.075;
        this.waterTex2.offset.y = this.time * 0.034 + Math.sin(this.time * 0.31) * 0.075;
      }
      if (this.waterMesh) {
        this.waterMesh.material.opacity = isUnderwater ? 0.56 : 0.50;
        if (isPublic && this.activeMiracle === 'bluetears') {
          this.waterMesh.material.color.set('#46e6dc');
        } else if (moodKey === 'sunset') {
          this.waterMesh.material.color.set('#38a8c4');
        } else if (moodKey === 'moonlight') {
          this.waterMesh.material.color.set('#2282a6');
        } else {
          this.waterMesh.material.color.set('#28bed0');
        }

        // 16,641개 수면 정점 파동 연산을 ~45Hz 간격으로 스로틀링하여 찰랑이는 시각 품질은 그대로 유지하면서 프레임 속도를 대폭 향상!
        this._waterWaveStepAcc = (this._waterWaveStepAcc || 0) + dt;
        const shouldStepWaterVerts = !this._waterWaveInitialized || this._waterWaveStepAcc >= 0.022;
        const wPos = this.waterMesh.geometry.attributes.position;
        const wNorm = this.waterMesh.geometry.attributes.normal;
        if (shouldStepWaterVerts && wPos && wNorm && this._waterVertMeta && this._waterVertMeta.length >= wPos.count * 9) {
          this._waterWaveStepAcc = 0;
          this._waterWaveInitialized = true;
          const t1 = this.time * 2.05;
          const t2 = this.time * 1.65;
          const t3 = this.time * 2.85;
          const t4 = this.time * 2.40;
          const tShoal = this.time * 2.55;
          const posArr = wPos.array;
          const normArr = wNorm.array;
          const meta = this._waterVertMeta;
          const shoalOff = isSanctuary ? 5 : 3;
          const blendOff = isSanctuary ? 6 : 4;
          for (let i = 0, m = 0, p = 1; i < wPos.count; i++, m += 9, p += 3) {
            const wx = meta[m];
            const wz = meta[m + 1];
            const blend = meta[m + blendOff];
            const shoalAmp = meta[m + shoalOff];

            const a1 = wx * 0.21 + wz * 0.11 + t1;
            const a2 = wz * 0.25 - wx * 0.13 - t2;
            const a3 = wx * 0.46 - wz * 0.36 + t3;
            const a4 = wz * 0.52 + wx * 0.34 - t4;
            const aShoal = meta[m + 2] + tShoal;

            const h =
              Math.sin(a1) * 0.215 +
              Math.cos(a2) * 0.175 +
              Math.sin(a3) * 0.095 +
              Math.cos(a4) * 0.078 +
              Math.sin(aShoal) * shoalAmp;
            posArr[p] = h * blend;

            const c1 = Math.cos(a1) * 0.215;
            const s2 = -Math.sin(a2) * 0.175;
            const c3 = Math.cos(a3) * 0.095;
            const s4 = -Math.sin(a4) * 0.078;
            const cShoal = Math.cos(aShoal) * shoalAmp;
            const slopeGain = blend * 3.15;
            const dhx = (c1 * 0.21 - s2 * 0.13 + c3 * 0.46 + s4 * 0.34 + cShoal * meta[m + 7]) * slopeGain;
            const dhz = (c1 * 0.11 + s2 * 0.25 - c3 * 0.36 + s4 * 0.52 + cShoal * meta[m + 8]) * slopeGain;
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
          this.surfaceDepthVeilMat.color.set('#387a9e');
          this.surfaceDepthVeilMat.opacity = 0.78;
        } else {
          this.surfaceDepthVeilMat.color.set('#c4f8f5');
          this.surfaceDepthVeilMat.opacity = 0.70;
        }
      }
    }
    if (this.waterSubMesh) {
      this.waterSubMesh.position.y = this.WATER_LEVEL - 0.02 + Math.sin(this.time * 1.85) * 0.045;
      this.waterSubMesh.material.opacity = (isUnderwater ? 0.34 : 0.24) + Math.sin(this.time * 2.1) * 0.04;
    }
    if (this.sunWindowMesh) {
      this.sunWindowMesh.visible = Boolean(isUnderwater);
      if (isUnderwater) {
        this.sunWindowMesh.position.set(
          px + Math.sin(this.time * 1.4) * 0.75,
          this.WATER_LEVEL - 0.035 + Math.cos(this.time * 1.8) * 0.03,
          pz + Math.cos(this.time * 1.2) * 0.75
        );
        this.sunWindowMesh.rotation.z = this.time * 0.065 + Math.sin(this.time * 0.95) * 0.09;
        const winScaleX = 1.0 + Math.sin(this.time * 1.45) * 0.075;
        const winScaleY = 1.0 + Math.cos(this.time * 1.65) * 0.075;
        this.sunWindowMesh.scale.set(winScaleX, winScaleY, 1);
        const baseWinOp = moodKey === 'moonlight' ? 0.42 : moodKey === 'sunset' ? 0.50 : 0.58;
        this.sunWindowMesh.material.opacity = baseWinOp + Math.sin(this.time * 1.75) * 0.055;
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

      if (ds.msgAura && ds.msgAura.userData && ds.msgAura.userData.noteOrb) {
        ds.msgAura.userData.noteOrb.position.y = 0.25 + Math.sin(this.time * 2.4 + i) * 0.035;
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
    if (this.placedSanctuaryDecors && this.placedSanctuaryDecors.length > 0) {
      const glideRate = Math.min(1, dt * 16.5);
      const rotRate = Math.min(1, dt * 14.0);
      for (let i = 0; i < this.placedSanctuaryDecors.length; i++) {
        const pd = this.placedSanctuaryDecors[i];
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
        if (dx * dx + dz * dz > 0.000004 || pd._isDragging || Math.abs(pd.mesh.position.y - (pd.y + hoverLift)) > 0.001) {
          pd.x += dx * glideRate;
          pd.z += dz * glideRate;
          const gy = Math.max(0.03, this._getRealmGroundHeight('my_sanctuary', pd.x, pd.z));
          pd.y = gy + 0.015;
          const desiredY = pd.y + hoverLift;
          pd.mesh.position.set(
            pd.x,
            pd.mesh.position.y + (desiredY - pd.mesh.position.y) * glideRate,
            pd.z
          );
        }
        if (Number.isFinite(pd.targetRotY)) {
          const curR = pd.mesh.rotation.y;
          let diffR = pd.targetRotY - curR;
          if (Math.abs(diffR) > 0.0004) {
            pd.mesh.rotation.y = curR + diffR * rotRate;
          } else {
            pd.mesh.rotation.y = pd.targetRotY;
          }
        }
      }
    }

    if (this.sanctuaryPlacementRing && this.sanctuaryPlacementRingMat && this._sanctRingState) {
      const rs = this._sanctRingState;
      const inSanct = this.activeSpace === 'my_sanctuary';
      const targetOp = (inSanct && rs.active)
        ? (rs.dragging ? 0.86 : 0.56 + Math.sin(this.time * 3.0) * 0.08)
        : 0.0;
      rs.opacity += (targetOp - rs.opacity) * Math.min(1, dt * 13.0);
      if (rs.opacity > 0.015) {
        this.sanctuaryPlacementRing.visible = true;
        const moveAlpha = Math.min(1, dt * 18.0);
        this.sanctuaryPlacementRing.position.x += (rs.x - this.sanctuaryPlacementRing.position.x) * moveAlpha;
        this.sanctuaryPlacementRing.position.y = rs.y;
        this.sanctuaryPlacementRing.position.z += (rs.z - this.sanctuaryPlacementRing.position.z) * moveAlpha;
        const pulse = rs.dragging ? (1.04 + Math.sin(this.time * 4.2) * 0.03) : (0.96 + Math.sin(this.time * 2.8) * 0.025);
        const targetScale = (rs.radius || 1.0) * pulse;
        const curScale = this.sanctuaryPlacementRing.scale.x || 1.0;
        const nextScale = curScale + (targetScale - curScale) * Math.min(1, dt * 14.0);
        this.sanctuaryPlacementRing.scale.set(nextScale, 1, nextScale);
        this.sanctuaryPlacementRingMat.opacity = rs.opacity;
      } else {
        this.sanctuaryPlacementRing.visible = false;
        this.sanctuaryPlacementRingMat.opacity = 0;
      }
    }

    if (this.iceberg && this.iceberg.group && isPublic) {
      const bob = Math.sin(this.time * 1.15) * 0.08;
      this.iceberg.bobOffset = bob;
      this.iceberg.group.position.y = bob;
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
      const visDistSq = hasSubmergedFocus ? (148 * 148) : (64 * 64);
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

    if (this.hotSpring && isPublic) {
      const hs = this.hotSpring;
      if (hs.selectedSeatRing && hs.selectedSeatRing.visible) {
        const pulse = 1.0 + Math.sin(this.time * 3.4) * 0.06;
        hs.selectedSeatRing.scale.set(pulse, 1, pulse);
      }
      const hDx = hs.x - px;
      const hDz = hs.z - pz;
      const hDistSq = hDx * hDx + hDz * hDz;
      if (hs.warmLight) {
        hs.warmLight.visible = Boolean(hasSubmergedFocus && hDistSq <= 38 * 38);
      }
      if (hDistSq <= 64 * 64) {
        const hPos = hs.bubbles.geometry.attributes.position;
        for (let i = 0; i < hPos.count; i++) {
          let py = hPos.getY(i) + dt * (0.72 + (i % 3) * 0.20);
          let bx = hPos.getX(i) + Math.sin(this.time * 2.0 + i) * 0.004;
          if (py > -0.18) {
            const a = Math.random() * Math.PI * 2;
            const r = i < 36 ? (Math.random() * 0.95) : (1.1 + Math.random() * 2.15);
            bx = hs.x + Math.cos(a) * r;
            py = hs.y + 0.58;
            hPos.setZ(i, hs.z + Math.sin(a) * r);
          }
          hPos.setX(i, bx);
          hPos.setY(i, py);
        }
        hPos.needsUpdate = true;

        if (hs.poolDisk) {
          hs.poolDisk.rotation.y = this.time * 0.032;
        }
        if (hs.spaRipples) {
          for (let i = 0; i < hs.spaRipples.length; i++) {
            const rp = hs.spaRipples[i];
            const u = (this.time * 0.18 + rp.phase) % 1.0;
            const sc = 0.36 + u * 0.68;
            rp.mesh.scale.set(sc, 1, sc);
            rp.mat.opacity = Math.sin(u * Math.PI) * 0.36;
          }
        }
        if (hs.spaMistVeil) {
          hs.spaMistVeil.material.opacity = 0.09 + Math.sin(this.time * 1.3) * 0.025;
        }
        if (hs.floatingLotuses) {
          for (let i = 0; i < hs.floatingLotuses.length; i++) {
            const lt = hs.floatingLotuses[i];
            lt.angle += dt * 0.028;
            lt.mesh.position.x = Math.cos(lt.angle) * lt.radius;
            lt.mesh.position.z = Math.sin(lt.angle) * lt.radius;
            lt.mesh.position.y = 0.502 + Math.sin(this.time * 1.6 + lt.phase) * 0.008;
            lt.mesh.rotation.y += dt * 0.14;
          }
        }
        hs.coreGem.rotation.y += dt * 0.35;
        hs.coreGem.position.y = 1.28 + Math.sin(this.time * 1.4) * 0.035;
      }

      if (hs.rainbowActive) {
        // 원색 변색 대신 맑은 옥빛 온천수를 품격 있게 유지하며 진주 자개빛(민트·셀레스테·샴페인 로즈) 윤기만 은은히 물결침!
        const pearlWave = 0.5 + 0.5 * Math.sin(this.time * 0.65);
        const softHue = 0.47 + Math.sin(this.time * 0.42) * 0.07; // 맑은 비취~아쿠아 파스텔 대역 유지
        hs.poolGlowMat.color.setHSL(softHue, 0.58, 0.72);
        hs.poolGlowMat.emissive.setHSL(softHue, 0.42, 0.18);
        const auroraHue = (0.46 + this.time * 0.055) % 1.0;
        hs.coreGem.material.emissive.setHSL(auroraHue, 0.48, 0.32);
        hs.warmLight.color.setHSL(0.10 + pearlWave * 0.04, 0.55, 0.84);
        hs.bubbles.material.color.setHSL(auroraHue, 0.36, 0.86);
        if (hs.auroraHalo) {
          hs.auroraHalo.visible = true;
          hs.auroraHalo.rotation.y = -this.time * 0.08;
          hs.auroraHaloMat.color.setHSL(auroraHue, 0.52, 0.78);
          hs.auroraHaloMat.opacity = 0.24 + Math.sin(this.time * 1.8) * 0.05;
          const hsScale = 0.96 + Math.sin(this.time * 1.35) * 0.05;
          hs.auroraHalo.scale.set(hsScale, 1, hsScale);
        }
      }
    }

    // 나만의 작은 해변 아지트(독립 개인 공간) 잔파도 애니메이션
    if (this.sanctuary && this.activeSpace === 'my_sanctuary') {
      const sc = this.sanctuary;
      if (this.shoreWaveTex) {
        this.shoreWaveTex.offset.x = Math.sin(this.time * 0.24) * 0.05 + this.time * 0.010;
      }
      if (sc.coveFoamRing) {
        const fs = 0.985 + Math.sin(this.time * 1.25) * 0.022;
        sc.coveFoamRing.scale.set(fs, 1, fs);
        sc.coveFoamRing.material.opacity = 0.60 + Math.sin(this.time * 1.25) * 0.12;
      }
      if (sc.coveWaveRing) {
        const u = (this.time % 6.2) / 6.2;
        const rScale = u < 0.56 ? (1.10 - (u / 0.56) * 0.16) : (0.94 + ((u - 0.56) / 0.44) * 0.10);
        sc.coveWaveRing.scale.set(rScale, 1, rScale);
        sc.coveWaveRing.material.opacity = Math.sin(u * Math.PI) * 0.62;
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
      }

      if (isPublic) for (const prop of this.interactiveProps) {
        if (prop.rewardCooldown > 0) {
          prop.rewardCooldown = Math.max(0, prop.rewardCooldown - dt);
        }
        if (prop.chestHalo) {
          const ready = prop.rewardCooldown <= 0;
          prop.chestHalo.visible = ready;
          if (ready) {
            const hs = 1.0 + Math.sin(this.time * 2.5) * 0.09;
            prop.chestHalo.scale.set(hs, hs, 1);
            prop.chestHalo.material.opacity = 0.36 + Math.sin(this.time * 2.5) * 0.12;
          }
        }
        if (prop.openTimer > 0) {
          prop.openTimer -= dt;
          const targetRot = prop.type === 'clam' ? -1.05 : -1.15;
          prop.topPivot.rotation.x += (targetRot - prop.topPivot.rotation.x) * Math.min(1, dt * 6);
          if (prop.pearl) {
            prop.pearl.position.y = 0.30 + Math.sin(this.time * 5) * 0.05;
          }
        } else if (Math.abs(prop.topPivot.rotation.x - (prop.type === 'clam' ? -0.25 : 0)) > 0.005) {
          const closedRot = prop.type === 'clam' ? -0.25 : 0;
          prop.topPivot.rotation.x += (closedRot - prop.topPivot.rotation.x) * Math.min(1, dt * 3);
        }
      }
    }

    // 분리된 4대 비밀 명소 각각의 실시간 조명·윤슬·발광 분위기 연출
    this._updateSecretSpots(dt, hasSubmergedFocus || !isPublic, px, pz);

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
    const minWaterR = this.activeSpace === 'my_sanctuary' ? 11.45 : 19.65;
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
    const minWaterR = isSanctuary ? 11.6 : 19.8;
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
        : (moodKey === 'moonlight' ? 0.92 : (moodKey === 'sunset' ? 0.24 : 0));
      this.nightSkyStarsMat.opacity += (targetStarOp - this.nightSkyStarsMat.opacity) * Math.min(1, dt * 2.4);
      this.nightSkyStars.visible = this.nightSkyStarsMat.opacity > 0.01;
    }
    if (this.nightCrossStars && this.nightCrossStarsMat) {
      const shimmer = 0.88 + Math.sin(this.time * 2.1) * 0.12;
      const targetCrossOp = (!hasOpenWater || isUnderwater)
        ? 0
        : (moodKey === 'moonlight' ? 0.86 * shimmer : (moodKey === 'sunset' ? 0.26 * shimmer : 0));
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
      hs.poolGlowMat.color.set('#7ae8e2');
      hs.poolGlowMat.emissive.set('#247a86');
      hs.coreGem.material.emissive.set('#56cfe1');
      hs.warmLight.color.set('#fff0d6');
      hs.bubbles.material.color.setHex(0xf4fffe);
      if (hs.auroraHalo) hs.auroraHalo.visible = false;
    }
  }

  // =====================================================================
  // 해변·바닷속 영롱 바다유리·자개·별모래 수집 시스템 & 분리된 개인 가상 공간 '내 산호 아지트'
  // =====================================================================
  _buildTreasureNodes() {
    const THREE = window.THREE;
    const kindDefs = {
      seaglass: { kind: 'seaglass', label: '영롱한 바다유리', icon: '💎', color: '#38d9a9', emissive: '#0ca678' },
      deep_emerald: { kind: 'seaglass', label: '심해 에메랄드 바다유리', icon: '💎', color: '#20c997', emissive: '#099268' },
      pearl: { kind: 'pearl', label: '무지개 자개', icon: '🦪', color: '#ffafcc', emissive: '#fb6f92' },
      starsand: { kind: 'starsand', label: '별모양 모래결정', icon: '⭐', color: '#ffd166', emissive: '#f4a261' }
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

    // 공개 바다·해변 전용 보물 노드 (비밀명소에는 바다유리 생성 안 함)
    // 분포 비율: 바다유리 최다(96개, 60%) > 무지개 자개(32개, 20%) = 별모래(32개, 20%) (총 160개)
    // - 0~11: 해변·물가 (바다유리 6 + 무지개 자개 3 + 별모래 3)
    // - 12~95: 얕은 바닷속 산호초·여울 해저 (바다유리 48 + 무지개 자개 18 + 별모래 18 = 84개)
    // - 96~159: 깊은 바닷속·심해 해저 (심해 바다유리 42 + 무지개 자개 11 + 별모래 11 = 64개)
    const publicTotal = 160;
    const realmExtra = 0;
    const totalNodes = publicTotal + realmExtra;

    for (let i = 0; i < totalNodes; i++) {
      const inSeaOfLight = false;
      const isBeachNode = i < 12;
      const isReefNode = i >= 12 && i < 96;
      const isDeepNode = i >= 96;

      let defKey = 'seaglass';
      if (isBeachNode) {
        defKey = i < 6 ? 'seaglass' : (i < 9 ? 'pearl' : 'starsand');
      } else if (isReefNode) {
        defKey = i < 60 ? 'seaglass' : (i < 78 ? 'pearl' : 'starsand');
      } else {
        defKey = i < 138 ? 'deep_emerald' : (i < 149 ? 'pearl' : 'starsand');
      }
      const isDeepEmerald = defKey === 'deep_emerald';
      const def = kindDefs[defKey];
      const gemMat = sharedGemMats[defKey];
      const group = new THREE.Group();

      let mesh;
      if (def.kind === 'pearl') {
        mesh = new THREE.Group();
        const shell = new THREE.Mesh(sharedShellGeo, gemMat);
        shell.scale.set(1.2, 0.45, 1.0);
        mesh.add(shell);
        const p = new THREE.Mesh(sharedPearlCoreGeo, sharedPearlCoreMat);
        p.position.y = 0.08;
        mesh.add(p);
      } else if (def.kind === 'starsand') {
        mesh = new THREE.Group();
        const starBody = new THREE.Mesh(this._starSandCrystalGeo, gemMat);
        mesh.add(starBody);
        const starCore = new THREE.Mesh(sharedStarCoreGeo, sharedStarCoreMat);
        mesh.add(starCore);
      } else if (isDeepEmerald) {
        // 💎 심해 에메랄드 바다유리: 어두운 심해 속에서도 멀리서 영롱하게 반짝이는 에메랄드 원석 결정!
        mesh = new THREE.Group();
        const prism = new THREE.Mesh(sharedEmeraldGeo, gemMat);
        prism.scale.set(0.95, 1.38, 0.90);
        mesh.add(prism);
        const innerGlow = new THREE.Mesh(sharedStarCoreGeo, sharedCoreGlowMat);
        innerGlow.scale.setScalar(1.35);
        mesh.add(innerGlow);
      } else {
        mesh = new THREE.Mesh(sharedGemGeo, gemMat);
        mesh.scale.set(0.98, 1.22, 0.78);
      }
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
      // 얕은 바닷속 산호초·암초 지대: 실제 수심 1.5m 이상 바닷속 지점에만 배치 (바다유리·무지개자개·별모래 모두 바닷속 해저에 분포)
      let best = null;
      const reefLocalIdx = seedIdx >= 12 ? (seedIdx - 12) : Math.floor(Math.random() * 84);
      for (let attempt = 0; attempt < 24; attempt++) {
        const a = (seedIdx >= 0 && attempt === 0)
          ? (reefLocalIdx / 84) * Math.PI * 2 + 0.11 * (reefLocalIdx % 5)
          : Math.random() * Math.PI * 2;
        const dist = attempt < 16 ? (20.5 + Math.random() * 26.5) : (29.0 + Math.random() * 18.0);
        const cx = Math.cos(a) * dist;
        const cz = Math.sin(a) * dist;
        if (this.hotSpring && Math.hypot(cx - this.hotSpring.x, cz - this.hotSpring.z) <= 14.2) continue;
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
          ? ((seedIdx - 96) / 64) * Math.PI * 2 + 0.19
          : (seedIdx / 12) * Math.PI * 2 + 0.32;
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
      const clearHotSpring = !this.hotSpring || Math.hypot(x - this.hotSpring.x, z - this.hotSpring.z) > 14.2;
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
    const horizLimSq = isUnder ? (2.85 * 2.85) : (2.25 * 2.25);
    const vertLim = isUnder ? 3.35 : 2.75;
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
      const hitRad = tn.preferDeepSea ? 1.35 : 1.15;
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
    const propGroups = this.interactiveProps.map(p => p.group).filter(Boolean);
    const hits = raycaster.intersectObjects(propGroups, true);
    if (hits.length > 0 && hits[0].distance <= maxDist) {
      const hitProp = hits[0].object && hits[0].object.userData && hits[0].object.userData.interactiveProp;
      if (hitProp) return hitProp;
    }
    const ray = raycaster.ray;
    let bestProp = null;
    let bestOriginDistSq = Infinity;
    for (let i = 0; i < this.interactiveProps.length; i++) {
      const p = this.interactiveProps[i];
      if (!p || !p.group) continue;
      const pos = p.group.position;
      const originDistSq = ray.origin.distanceToSquared(pos);
      if (originDistSq > maxDist * maxDist) continue;
      const hitRad = p.type === 'chest' ? 1.45 : 1.35;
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
          const b = Math.min(1, (-0.34 - y) / 2.2);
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
      diskR: 54.0,
      segs: 72,
      centerColor: '#f7ead4',
      midColor: '#56cce8',
      rimColor: '#2584c4',
      useBeachShoreShading: true,
      causticOpacity: 0.0,
      skipRimRocks: true
    });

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

    // 작은 모래톱 둘레(반경 약 11.36m)로 잔잔히 밀려오는 하얀 파도 거품 띠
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
          const coveMatch = -(Math.sin(ang * 3 + 0.5) * 0.34 + Math.cos(ang * 4 - 0.4) * 0.20);
          const scallop = Math.sin(ang * 7 + seed) * 0.10;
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
      makeCoveWaveGeo(11.08, 12.05, 0.2),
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
      makeCoveWaveGeo(10.95, 12.40, 1.7),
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
    [[-6.8, -5.6, 0.78], [7.2, -5.0, 0.68]].forEach(([rx, rz, sc]) => {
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
      entryPos: { x: 0.0, y: 0.85, z: 5.8, lookX: 0.0, lookZ: -1.5 },
      seat: {
        seatKindId: 'beach_chair',
        seatLabel: '해변 의자에 앉아 쉬기',
        worldX: 0.35,
        worldY: sy + 0.08,
        worldZ: -0.45,
        faceAngle: 0.12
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
    const tx = Number.isFinite(item.targetX) ? item.targetX : item.x;
    const tz = Number.isFinite(item.targetZ) ? item.targetZ : item.z;
    const gy = Math.max(0.03, this._getRealmGroundHeight('my_sanctuary', tx, tz));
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

  getSanctuaryRestDescriptor(item) {
    if (!item || !item.kindId) return null;
    const ix = Number.isFinite(item.targetX) ? item.targetX : item.x;
    const iz = Number.isFinite(item.targetZ) ? item.targetZ : item.z;
    const irot = Number.isFinite(item.targetRotY) ? item.targetRotY : item.rotY;

    if (item.kindId === 'beach_chair') {
      return {
        seatKindId: 'beach_chair',
        mode: 'sit',
        buttonLabel: '🪑 앉기',
        seatLabel: '🪑 앉기',
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix + Math.sin(irot) * 0.05,
        worldY: item.y + 0.08,
        worldZ: iz + Math.cos(irot) * 0.05,
        faceAngle: irot
      };
    }
    if (item.kindId === 'linen_towel') {
      return {
        seatKindId: 'linen_towel',
        mode: 'lie',
        buttonLabel: '🧺 눕기',
        seatLabel: '🧺 눕기',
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
      return {
        seatKindId: 'hammock',
        mode: 'lie',
        buttonLabel: '🏝️ 눕기',
        seatLabel: '🏝️ 눕기',
        itemRef: item,
        propX: ix,
        propZ: iz,
        worldX: ix,
        worldY: item.y + 0.20,
        worldZ: iz,
        faceAngle: irot + Math.PI * 0.5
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
      const desc = this.getSanctuaryRestDescriptor(it);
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
    if (preferredItem && (preferredItem.kindId === 'beach_chair' || preferredItem.kindId === 'hammock' || preferredItem.kindId === 'linen_towel')) {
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
        if (it && it.kindId === 'linen_towel') {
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
      this.sanctuary.seat = {
        seatKindId: 'sand',
        mode: 'sit',
        buttonLabel: '🏖️ 앉기',
        seatLabel: '🏖️ 앉기',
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
    this.clearSanctuaryDecors(true);
    // 산책하며 의자(앉기)와 해변타올(눕기)을 모두 바로 체험할 수 있는 아늑한 기본 5종 배치
    this.placeSanctuaryDecor('parasol', -0.95, -0.85, 0.25, true);
    this.placeSanctuaryDecor('beach_chair', 0.45, -0.45, -0.12, true);
    this.placeSanctuaryDecor('linen_towel', -3.25, 1.45, 0.22, true);
    this.placeSanctuaryDecor('shell_set', 1.58, 0.72, 0.55, true);
    this.placeSanctuaryDecor('shell_set', 0.72, 1.72, 1.35, true);
    this.refreshSanctuarySeat();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
  }

  _buildSanctuaryDecorMesh(kindDef) {
    const THREE = window.THREE;
    const g = new THREE.Group();
    const matP = this._makeSoftMat(kindDef.primary, { roughness: 0.58 });
    const matS = this._makeSoftMat(kindDef.secondary, { roughness: 0.62 });
    const woodMat = this._makeSoftMat('#cfa97e', { roughness: 0.72 });
    const lightWoodMat = this._makeSoftMat('#e6cca8', { roughness: 0.68 });

    if (kindDef.id === 'parasol') {
      // 🏖️ 해변 파라솔: 따뜻한 원목 기둥과 크림·코랄 스트라이프 린넨 그늘막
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
    } else if (kindDef.id === 'beach_chair') {
      // 🪑 해변 캔버스의자: 바다를 바라보며 앉아 멍때리기 좋은 원목 접이식 캔버스 라운지 체어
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
    } else if (kindDef.id === 'hammock') {
      // 🏝️ 해변 해먹: 바다·노을 쪽으로 방향을 맞춰 흔들거리며 쉴 수 있는 원목 스탠드 린넨 해먹
      const hShade = this._createContactShadowDisc(1.22, 0.78, 0.66);
      hShade.position.set(0, 0.010, 0);
      g.add(hShade);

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

      // 바닥 받침 원목 빔 2개 + 양옆 사선 기둥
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

      // 부드럽게 휘어진 해먹 린넨 천 곡면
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
      // 🧺 린넨 비치타올: 모래사장에 깔아둔 파스텔 스트라이프 타올과 폭신 베개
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
    } else if (kindDef.id === 'wood_table') {
      // 🪵 작은 유목탁자: 의자 옆에 두는 소박한 원목 미니 협탁과 시원한 바다유리 컵
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.06, 20), lightWoodMat);
      top.position.y = 0.44;
      top.castShadow = true;
      g.add(top);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.44, 8), woodMat);
        leg.position.set(Math.cos(a) * 0.24, 0.22, Math.sin(a) * 0.24);
        leg.rotation.z = -Math.cos(a) * 0.12;
        leg.rotation.x = Math.sin(a) * 0.12;
        g.add(leg);
      }

      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.06, 0.16, 12),
        new THREE.MeshPhongMaterial({ color: '#72efdd', emissive: '#1ca3b8', emissiveIntensity: 0.18, transparent: true, opacity: 0.86 })
      );
      cup.position.set(-0.10, 0.54, 0.04);
      g.add(cup);

      const miniShell = this._buildSingleShellOrnamentMesh(BEACH_SHELL_KINDS[3]);
      miniShell.scale.setScalar(0.55);
      miniShell.position.set(0.14, 0.47, -0.06);
      g.add(miniShell);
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
      this._sanctTowelHitGeo = new THREE.BoxGeometry(1.42, 0.72, 2.18);
      this._sanctHammockHitGeo = new THREE.BoxGeometry(2.24, 1.05, 1.24);
      this._sanctChairHitGeo = new THREE.BoxGeometry(1.26, 1.28, 1.36);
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
      hitGeo = this._sanctChairHitGeo;
      hitY = 0.62;
    }
    const hitMesh = new THREE.Mesh(hitGeo, this._sanctDecorHitMat);
    hitMesh.position.y = hitY;
    g.add(hitMesh);

    return g;
  }

  _clampSanctuarySandPos(rawX, rawZ) {
    let dx = Number.isFinite(rawX) ? rawX : 0;
    let dz = Number.isFinite(rawZ) ? rawZ : 1.5;
    let r = Math.hypot(dx, dz);
    const ang = r > 0.01 ? Math.atan2(dz, dx) : Math.PI * 0.5;
    if (r > 9.6) {
      r = 9.4;
      dx = Math.cos(ang) * r;
      dz = Math.sin(ang) * r;
    }
    let guard = 0;
    while (this._getRealmGroundHeight('my_sanctuary', dx, dz) < 0.045 && r > 0.8 && guard < 22) {
      r = Math.max(0.8, r - 0.34);
      dx = Math.cos(ang) * r;
      dz = Math.sin(ang) * r;
      guard++;
    }
    const gy = Math.max(0.03, this._getRealmGroundHeight('my_sanctuary', dx, dz));
    return { x: dx, y: gy + 0.015, z: dz };
  }

  placeSanctuaryDecor(kindId, x, z, fixedRotY = null, skipSave = false) {
    if (!this.sanctuaryCustomGroup) return null;
    const mappedId = SANCTUARY_LEGACY_DECOR_MAP[kindId] || kindId;
    const def = SANCTUARY_DECOR_CATALOG.find(d => d.id === mappedId) || SANCTUARY_DECOR_CATALOG[0];
    const clamped = this._clampSanctuarySandPos(x, z);

    if (this.placedSanctuaryDecors.length >= 60) {
      const oldest = this.placedSanctuaryDecors.shift();
      if (oldest && oldest.mesh) this.sanctuaryCustomGroup.remove(oldest.mesh);
    }

    const mesh = this._buildSanctuaryDecorMesh(def);
    const rotY = fixedRotY !== null ? Number(fixedRotY) : Math.random() * Math.PI * 2;
    mesh.position.set(clamped.x, clamped.y, clamped.z);
    mesh.rotation.y = rotY;
    this.sanctuaryCustomGroup.add(mesh);

    const item = {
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
    this.placedSanctuaryDecors.push(item);
    this.refreshSanctuarySeat(item);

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
    const clamped = this._clampSanctuarySandPos(rawX, rawZ);
    item.targetX = clamped.x;
    item.targetY = clamped.y;
    item.targetZ = clamped.z;
    if (immediate) {
      item.x = clamped.x;
      item.y = clamped.y;
      item.z = clamped.z;
      item.mesh.position.set(clamped.x, clamped.y, clamped.z);
    }
    this.refreshSanctuarySeat(item);
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  rotateSanctuaryDecor(item, deltaAngle = Math.PI * 0.25, skipSave = false) {
    if (!item || !item.mesh) return null;
    const baseRot = Number.isFinite(item.targetRotY) ? item.targetRotY : (item.rotY || 0);
    const nextRot = baseRot + deltaAngle;
    item.targetRotY = nextRot;
    item.rotY = nextRot;
    this.refreshSanctuarySeat(item);
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  pickPlacedSanctuaryDecor(raycaster, maxDist = 44, onlyRestable = false) {
    if (this.activeSpace !== 'my_sanctuary' || !raycaster || !raycaster.ray || !this.placedSanctuaryDecors.length) {
      return null;
    }
    if (this.sanctuaryCustomGroup && this.sanctuaryCustomGroup.children.length > 0 && typeof raycaster.intersectObjects === 'function') {
      if (typeof this.sanctuaryCustomGroup.updateMatrixWorld === 'function') {
        this.sanctuaryCustomGroup.updateMatrixWorld(true);
      }
      const hits = raycaster.intersectObjects(this.sanctuaryCustomGroup.children, true);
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
    const ray = raycaster.ray;
    let best = null;
    let bestSq = onlyRestable ? (1.28 * 1.28) : (1.05 * 1.05);
    for (let i = this.placedSanctuaryDecors.length - 1; i >= 0; i--) {
      const it = this.placedSanctuaryDecors[i];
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
      if (dSq <= bestSq) {
        bestSq = dSq;
        best = it;
      }
    }
    return best;
  }

  removeSanctuaryDecor(item, skipSave = false) {
    if (!item) return null;
    const idx = this.placedSanctuaryDecors.indexOf(item);
    if (idx >= 0) this.placedSanctuaryDecors.splice(idx, 1);
    if (this._preferredSanctSeatItem === item) {
      this._preferredSanctSeatItem = null;
    }
    if (item.mesh && this.sanctuaryCustomGroup) {
      this.sanctuaryCustomGroup.remove(item.mesh);
    }
    this.clearSanctuaryPlacementRing();
    this.refreshSanctuarySeat();
    if (!skipSave && window.oceanApp && typeof window.oceanApp.onSanctuaryDecorsChanged === 'function') {
      window.oceanApp.onSanctuaryDecorsChanged();
    }
    return item;
  }

  clearSanctuaryDecors(skipSave = true) {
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

  exportSanctuaryDecors() {
    return (this.placedSanctuaryDecors || []).slice(-60).map(d => [
      d.kindId,
      Number((Number.isFinite(d.targetX) ? d.targetX : d.x).toFixed(2)),
      Number((Number.isFinite(d.targetZ) ? d.targetZ : d.z).toFixed(2)),
      Number((Number.isFinite(d.targetRotY) ? d.targetRotY : d.rotY).toFixed(2))
    ]);
  }

  importSanctuaryDecors(list) {
    this.clearSanctuaryDecors(true);
    if (!Array.isArray(list)) return;
    list.slice(0, 60).forEach(row => {
      if (Array.isArray(row) && row.length >= 3) {
        this.placeSanctuaryDecor(String(row[0]), Number(row[1]) || 0, Number(row[2]) || 0, Number(row[3]) || 0, true);
      }
    });
  }

  pickRealmFloorPoint(raycaster) {
    if (!raycaster || !raycaster.ray || this.activeSpace === 'public') return null;
    const floorMesh = this.realmFloorMeshes[this.activeSpace];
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

  // =====================================================================
  // 공개 바다와 완전히 분리된 4개의 독립 3D 신비 명소!
  // 각 공간에 입장한 다이버들끼리 오손도손 대화를 나누고 자유롭게 유영하는 생물을 감상하는 전용 3D 공간
  // 1) 산호 정원 (coral_garden) : 파스텔 3D 산호 아치·말미잘 꽃밭과 따스한 윤슬
  // 2) 달빛 수정 신전 (blue_cave): 백옥 원기둥 회랑과 공중 초승달 천구의가 빛나는 수중 신전
  // 3) 해초 숲   (kelp_forest)  : 빛 투과 3D 감태 거목 숲길과 이끼 바위 쉼터
  // 4) 빛의 바다 (sea_of_light) : 달빛 밤에만 생체발광 은하수로 활짝 피어나는 심해
  // =====================================================================
  _buildSecretUnderwaterSpots() {
    const THREE = window.THREE;

    const softDotTex = window.Game.createBakedTexture(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
      g.addColorStop(0.45, 'rgba(210, 248, 255, 0.55)');
      g.addColorStop(1.0, 'rgba(210, 248, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });

    const shaftTex = this._realmShaftTex || window.Game.createBakedTexture(64, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let x = 0; x < w; x += 2) {
        const u = (x + 1) / w;
        const hm = Math.sin(u * Math.PI);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0.0, 'rgba(220, 252, 255, 0.0)');
        g.addColorStop(0.18, `rgba(220, 252, 255, ${(0.72 * hm).toFixed(3)})`);
        g.addColorStop(0.75, `rgba(110, 218, 250, ${(0.22 * hm).toFixed(3)})`);
        g.addColorStop(1.0, 'rgba(72, 185, 240, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 2, h);
      }
    });

    // -------------------------------------------------------------------
    // 1. 🌸 산호 정원 (Coral Garden) — 독립 3D 신비 공간 ('coral_garden', 수심 -19.5m)
    //    「윤슬 파스텔 산호 화원 & 진주 조개 정원 (Pastel Coral & Pearl Sanctuary)」:
    //    메인 바다와 자연스럽게 이어지는 맑은 아쿠아 산호모래 바닥과 진주모래 테라스 위로
    //    벚꽃 핑크·살구 피치·라벤더·민트·레몬 크림 꽃잎이 만개한 파스텔 산호 꽃나무,
    //    연분홍 진주 대왕조개 성소, 초록 해초 리본이 드리워진 5개의 파스텔 공중 화원 섬과 싱그러운 미역·잘피 정원!
    // -------------------------------------------------------------------
    const cgRealm = this._createRealmBase('coral_garden', {
      centerColor: '#7be0f2',
      midColor: '#3ea4d6',
      rimColor: '#1970b8',
      causticColor: 0xcffaff,
      causticOpacity: 0.34,
      skipRimRocks: true
    });
    const cgY = this._getRealmGroundHeight('coral_garden', 0, 0);
    const cgRippleRings = [];
    const cgPearlOrb = new THREE.Group();
    const cgDewStrands = [];
    const cgHaloGroup = new THREE.Group();
    const haloRings = [];
    const cgFloatingIsles = [];
    const cgFountainBubbles = [];
    const cgShafts = [];
    let cgPollen = null;
    {
      const cgGroup = new THREE.Group();
      cgGroup.position.set(0, cgY, 0);

      const reefGeo = this._geos.naturalReefRock || this._geos.rockDodec;
      const plateGeo = this._geos.wavyPlateCoral || this._geos.tableDisc;
      const scrollGeo = this._geos.roseScrollFolia || plateGeo;
      const brGeo = this._geos.staghornBranch || this._geos.coralBranch;
      const crownGeo = this._geos.polypStarCrown || this._geos.coralTipBulb;
      const frondGeo = this._geos.wakameFrond || this._geos.seaweedBlade;

      // 시커먼 현무암 대신 메인 공간과 조화로운 밝은 아쿠아 산호모래·진주 석회암 톤!
      const sandStoneOuterMat = this._makeSoftMat('#b4dff2', {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.82
      });
      const sandStoneMidMat = this._makeSoftMat('#c8eaf8', {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.78
      });
      const sandStoneInnerMat = this._makeSoftMat('#dcf3fc', {
        soften: 1.0,
        velvet: false,
        map: this._liveRockTex,
        roughness: 0.74
      });
      const pearlRimMat = this._makeSoftMat('#ffc2da', {
        soften: 1.0,
        velvet: false,
        emissive: new THREE.Color('#ffb3d0'),
        emissiveIntensity: 0.22,
        roughness: 0.34
      });
      const aquaPoolMat = this._makeSoftMat('#78ebe0', {
        soften: 1.0,
        velvet: false,
        emissive: new THREE.Color('#6ee7d8'),
        emissiveIntensity: 0.20,
        roughness: 0.18
      });

      // 1) 깔끔하고 화사한 3단 진주모래·산호석회암 원형 정원 테라스 + 아쿠아 윤슬 연못 (어지러운 돌무더기 제거!)
      const terraceDefs = [
        { rTop: 11.2, rBot: 12.4, h: 0.28, y: 0.05, segs: 32, mat: sandStoneOuterMat, rimR: 11.16 },
        { rTop: 7.2, rBot: 8.1, h: 0.32, y: 0.25, segs: 28, mat: sandStoneMidMat, rimR: 7.16 },
        { rTop: 4.1, rBot: 4.8, h: 0.34, y: 0.48, segs: 24, mat: sandStoneInnerMat, rimR: 4.06 }
      ];
      terraceDefs.forEach((td, tIdx) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(td.rTop, td.rBot, td.h, td.segs), td.mat);
        cyl.position.y = td.y;
        cyl.rotation.y = tIdx * 0.42;
        cgGroup.add(cyl);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(td.rimR, 0.042, 8, 56), pearlRimMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.y = td.y + td.h * 0.48;
        cgGroup.add(rim);
      });

      const cgMirrorPool = new THREE.Mesh(new THREE.CircleGeometry(3.82, 48), aquaPoolMat);
      cgMirrorPool.rotation.x = -Math.PI * 0.5;
      cgMirrorPool.position.y = 0.67;
      cgGroup.add(cgMirrorPool);

      // 아쿠아 윤슬 연못 위로 동심원으로 번지는 핑크·민트 파스텔 물결 고리
      const cgRippleGeo = new THREE.RingGeometry(1.10, 1.22, 48);
      for (let r = 0; r < 4; r++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: r % 2 === 0 ? 0x9ef5e8 : 0xffc8df,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const rMesh = new THREE.Mesh(cgRippleGeo, rMat);
        rMesh.rotation.x = -Math.PI * 0.5;
        rMesh.position.set(0, cgY + 0.69, 0);
        cgRealm.add(rMesh);
        cgRippleRings.push({ mesh: rMesh, mat: rMat, phase: r * 0.25 });
      }

      // 2) 전면 단상 중앙(z = +1.36): 「벚꽃 파스텔 진주 대왕조개 성소」
      const clamShrine = new THREE.Group();
      clamShrine.position.set(0, 0.68, 1.36);

      const clamShellOuterMat = this._makeSoftMat('#ffb0cc', {
        soften: 1.0,
        velvet: false,
        map: this._coralPlateTex,
        emissive: new THREE.Color('#ffb0cc'),
        emissiveIntensity: 0.22,
        roughness: 0.42
      });
      const clamMantleInnerMat = this._makeSoftMat('#8eeddc', {
        soften: 1.0,
        velvet: false,
        map: this._coralBrainTex || this._coralPlateTex,
        emissive: new THREE.Color('#8eeddc'),
        emissiveIntensity: 0.22,
        roughness: 0.34
      });

      const lowerValve = new THREE.Mesh(plateGeo, clamShellOuterMat);
      lowerValve.scale.set(2.12, 1.62, 1.80);
      lowerValve.position.set(0, 0.14, 0);
      clamShrine.add(lowerValve);

      const upperValve = new THREE.Mesh(plateGeo, clamShellOuterMat);
      upperValve.scale.set(2.04, 1.52, 1.70);
      upperValve.position.set(0, 0.92, -0.66);
      upperValve.rotation.x = 1.08;
      clamShrine.add(upperValve);

      for (let r = -3; r <= 3; r++) {
        const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 1.12, 4, 8), clamMantleInnerMat);
        rib.rotation.x = Math.PI * 0.5;
        rib.rotation.z = r * 0.18;
        rib.position.set(r * 0.24, 0.23, 0.12);
        clamShrine.add(rib);
      }
      cgGroup.add(clamShrine);

      // 대왕조개 품에서 영롱하게 빛나는 핑크빛 진주 보주
      cgPearlOrb.position.set(0, 1.34, 1.40);
      const pearlCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 24, 20),
        this._makeSoftMat('#fff4fa', {
          soften: 1.0,
          velvet: false,
          emissive: new THREE.Color('#ffd1e6'),
          emissiveIntensity: 0.36,
          roughness: 0.14,
          metalness: 0.05
        })
      );
      cgPearlOrb.add(pearlCore);
      const pearlAura = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 20, 16),
        new THREE.MeshBasicMaterial({
          color: 0xffcce2,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      cgPearlOrb.add(pearlAura);
      cgGroup.add(cgPearlOrb);

      // 3) 중앙 랜드마크(z = -1.28): 화사한 파스텔 산호 꽃잎이 층층이 만개한 「윤슬 파스텔 산호 꽃나무」!
      const worldTree = new THREE.Group();
      worldTree.position.set(0, 0.64, -1.28);

      const treeTrunkMat = this._makeSoftMat('#ffc2d6', {
        soften: 1.0,
        velvet: false,
        map: this._coralPolypTex,
        emissive: new THREE.Color('#ffc2d6'),
        emissiveIntensity: 0.20,
        roughness: 0.46
      });
      const canopyPalette = ['#ffa3c2', '#85ebd8', '#c8a6ff', '#ffe294', '#ffb899', '#9acbff', '#ffb3d1'];
      const canopyMats = canopyPalette.map(hex => this._makeSoftMat(hex, {
        soften: 1.0,
        velvet: false,
        map: this._coralPlateTex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.22,
        roughness: 0.40,
        side: THREE.DoubleSide
      }));
      const creamBlossomMat = this._makeSoftMat('#fff3bf', {
        soften: 1.0,
        velvet: false,
        map: this._coralPolypTex,
        emissive: new THREE.Color('#fff3bf'),
        emissiveIntensity: 0.25,
        roughness: 0.34
      });

      // 우아한 파스텔 산호 뿌리 가지 5갈래
      for (let rt = 0; rt < 5; rt++) {
        const ra = (rt / 5) * Math.PI * 2 + 0.26;
        const rootLimb = new THREE.Mesh(brGeo, treeTrunkMat);
        rootLimb.scale.set(3.0, 2.35, 2.9);
        rootLimb.position.set(Math.cos(ra) * 1.08, 0.02, Math.sin(ra) * 1.08);
        rootLimb.rotation.y = ra + Math.PI;
        rootLimb.rotation.z = -0.60;
        worldTree.add(rootLimb);
      }

      // 4가닥의 부드러운 핑크 코랄 줄기가 서로 유려하게 감싸며 피어오름
      for (let strand = 0; strand < 4; strand++) {
        const baseAng = (strand / 4) * Math.PI * 2;
        for (let seg = 0; seg < 8; seg++) {
          const u0 = seg / 8;
          const u1 = (seg + 1) / 8;
          const a0 = baseAng + u0 * Math.PI * 1.35;
          const a1 = baseAng + u1 * Math.PI * 1.35;
          const r0 = (1.0 - u0 * 0.58) * 0.66;
          const r1 = (1.0 - u1 * 0.58) * 0.66;
          const x0 = Math.cos(a0) * r0;
          const z0 = Math.sin(a0) * r0;
          const y0 = u0 * 5.6;
          const x1 = Math.cos(a1) * r1;
          const z1 = Math.sin(a1) * r1;
          const y1 = u1 * 5.6;

          const segMesh = new THREE.Mesh(this._geos.coralStem, treeTrunkMat);
          const thick = 1.56 * (1.0 - u0 * 0.48);
          segMesh.scale.set(thick, 1.38, thick);
          segMesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
          segMesh.rotation.set((z1 - z0) * 0.52, 0, -(x1 - x0) * 0.52);
          worldTree.add(segMesh);
        }
      }

      // 꽃나무 상단 6대 파스텔 꽃가지 + 살랑이는 연초록 해초 리본 & 파스텔 꽃봉오리 등불!
      const filamentGeo = new THREE.CylinderGeometry(0.012, 0.005, 1.65, 6);
      const ribbonLeafMatA = this._makeSoftMat('#4ae09c', {
        velvet: false,
        map: this._kelpFrondTex,
        emissive: new THREE.Color('#4ae09c'),
        emissiveIntensity: 0.14,
        roughness: 0.42,
        transparent: true,
        opacity: 0.90,
        side: THREE.DoubleSide
      });
      const ribbonLeafMatB = this._makeSoftMat('#74ebb8', {
        velvet: false,
        map: this._kelpFrondTex,
        emissive: new THREE.Color('#74ebb8'),
        emissiveIntensity: 0.14,
        roughness: 0.42,
        transparent: true,
        opacity: 0.90,
        side: THREE.DoubleSide
      });

      const boughSpecs = [
        { ang: 0.30, reach: 3.45, h: 4.85, sc: 2.45, colIdx: 0 },
        { ang: 1.35, reach: 3.25, h: 5.30, sc: 2.28, colIdx: 1 },
        { ang: 2.40, reach: 3.55, h: 4.80, sc: 2.50, colIdx: 2 },
        { ang: 3.45, reach: 3.35, h: 5.45, sc: 2.32, colIdx: 3 },
        { ang: 4.50, reach: 3.50, h: 4.95, sc: 2.46, colIdx: 4 },
        { ang: 5.55, reach: 3.25, h: 5.35, sc: 2.28, colIdx: 5 }
      ];
      boughSpecs.forEach((bs, bIdx) => {
        const bx = Math.cos(bs.ang) * bs.reach;
        const bz = Math.sin(bs.ang) * bs.reach;

        const limb = new THREE.Mesh(brGeo, treeTrunkMat);
        limb.scale.set(3.2, bs.reach * 1.44, 3.2);
        limb.position.set(Math.cos(bs.ang) * 0.34, bs.h - 1.55, Math.sin(bs.ang) * 0.34);
        limb.rotation.y = -bs.ang;
        limb.rotation.z = -0.78;
        worldTree.add(limb);

        const mainCanopy = new THREE.Mesh(plateGeo, canopyMats[bs.colIdx]);
        mainCanopy.scale.set(bs.sc, 1.36, bs.sc * 0.94);
        mainCanopy.position.set(bx, bs.h, bz);
        mainCanopy.rotation.set(Math.sin(bs.ang) * 0.08, bs.ang, -Math.cos(bs.ang) * 0.08);
        worldTree.add(mainCanopy);

        const subCanopy = new THREE.Mesh(scrollGeo, canopyMats[(bs.colIdx + 2) % canopyMats.length]);
        subCanopy.scale.set(bs.sc * 0.72, 1.45, bs.sc * 0.68);
        subCanopy.position.set(bx * 0.84, bs.h + 0.42, bz * 0.84);
        subCanopy.rotation.y = bs.ang + 0.85;
        worldTree.add(subCanopy);

        for (let sp = 0; sp < 2; sp++) {
          const sa = bs.ang + (sp === 0 ? -0.55 : 0.55);
          const sprout = new THREE.Mesh(brGeo, canopyMats[(bs.colIdx + sp + 1) % canopyMats.length]);
          sprout.scale.set(1.15, 1.28, 1.15);
          sprout.position.set(bx + Math.cos(sa) * 0.46, bs.h + 0.18, bz + Math.sin(sa) * 0.46);
          sprout.rotation.set(0.18, -sa, -0.34);
          worldTree.add(sprout);
        }

        // 꽃가지 아래로 싱그러운 연초록 해초 리본과 파스텔 별꽃 등불 드리우기
        const dewPivot = new THREE.Group();
        dewPivot.position.set(bx * 0.90, cgY + 0.64 + bs.h - 0.10, -1.28 + bz * 0.90);
        const leafMat = bIdx % 2 === 0 ? ribbonLeafMatA : ribbonLeafMatB;

        const strandLine = new THREE.Mesh(filamentGeo, leafMat);
        strandLine.position.y = -0.82;
        dewPivot.add(strandLine);

        const silkRibbon = new THREE.Mesh(frondGeo, leafMat);
        silkRibbon.scale.set(0.46, 0.96, 0.46);
        silkRibbon.position.y = -0.88;
        silkRibbon.rotation.y = bIdx * 0.9;
        dewPivot.add(silkRibbon);

        const lanternBell = new THREE.Mesh(crownGeo, bIdx % 2 === 0 ? creamBlossomMat : canopyMats[bs.colIdx]);
        lanternBell.scale.setScalar(0.96);
        lanternBell.position.y = -1.68;
        lanternBell.rotation.x = Math.PI;
        dewPivot.add(lanternBell);

        cgRealm.add(dewPivot);
        cgDewStrands.push({ pivot: dewPivot, phase: bIdx * 0.85 });
      });

      // 꽃나무 최정상 3단 파스텔 로즈 화관 캐노피
      const crownTiers = [
        { y: 5.85, sc: 2.95, col: 0, scroll: false },
        { y: 6.42, sc: 2.20, col: 1, scroll: true },
        { y: 6.95, sc: 1.50, col: 2, scroll: true }
      ];
      crownTiers.forEach((ct, idx) => {
        const cMesh = new THREE.Mesh(ct.scroll ? scrollGeo : plateGeo, canopyMats[ct.col]);
        cMesh.scale.set(ct.sc, 1.45, ct.sc * 0.95);
        cMesh.position.y = ct.y;
        cMesh.rotation.y = idx * 1.1;
        worldTree.add(cMesh);
      });
      const topStar = new THREE.Mesh(crownGeo, creamBlossomMat);
      topStar.scale.setScalar(1.82);
      topStar.position.y = 7.42;
      worldTree.add(topStar);

      cgGroup.add(worldTree);
      cgRealm.add(cgGroup);

      // 4) 산호 꽃나무 주변을 부드럽게 감싸 도는 파스텔 윤슬 오로라 링 (cgHaloGroup)
      cgHaloGroup.position.set(0, cgY + 3.65, -0.45);
      [
        { r: 3.85, tube: 0.032, col: 0xffb8d4, tiltX: 0.20, tiltZ: -0.14 },
        { r: 5.15, tube: 0.028, col: 0x92f0df, tiltX: -0.16, tiltZ: 0.18 },
        { r: 6.35, tube: 0.024, col: 0xd4b8ff, tiltX: 0.10, tiltZ: 0.12 }
      ].forEach((hc, hIdx) => {
        const subWrap = new THREE.Group();
        const hRing = new THREE.Mesh(
          new THREE.TorusGeometry(hc.r, hc.tube, 10, 60),
          new THREE.MeshBasicMaterial({
            color: hc.col,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        hRing.rotation.set(Math.PI * 0.5 + hc.tiltX, 0, hc.tiltZ);
        subWrap.add(hRing);

        const gemCnt = 5 + hIdx * 2;
        for (let p = 0; p < gemCnt; p++) {
          const pa = (p / gemCnt) * Math.PI * 2 + hIdx * 0.5;
          const orb = new THREE.Mesh(
            crownGeo,
            new THREE.MeshBasicMaterial({
              color: p % 2 === 0 ? 0xfff3c4 : 0xffcce0,
              transparent: true,
              opacity: 0.78
            })
          );
          orb.scale.setScalar(0.54);
          const lx = Math.cos(pa) * hc.r;
          const lz = Math.sin(pa) * hc.r;
          orb.position.set(lx, -lz * Math.sin(hc.tiltX) + lx * Math.sin(hc.tiltZ) * 0.4, lz);
          subWrap.add(orb);
        }
        cgHaloGroup.add(subWrap);
        haloRings.push(subWrap);
      });
      cgRealm.add(cgHaloGroup);

      // 5) 수중 중상층을 둥실 떠다니는 「5대 파스텔 산호 공중 화원 섬」! (시커먼 현무암·보라 종유석 대신 밝은 산호모래암 + 초록 해초 리본!)
      const isleSpecs = [
        { ang: 0.45, rad: 8.8, h: 5.05, sc: 1.16, cA: '#ffa3c2', cB: '#ffe294' },
        { ang: 1.55, rad: 9.6, h: 6.05, sc: 1.22, cA: '#85ebd8', cB: '#9eceff' },
        { ang: 2.85, rad: 9.6, h: 5.95, sc: 1.22, cA: '#c8a6ff', cB: '#ffb3ce' },
        { ang: 4.15, rad: 9.2, h: 6.25, sc: 1.26, cA: '#ffb899', cB: '#ffe49e' },
        { ang: 5.45, rad: 9.4, h: 5.65, sc: 1.20, cA: '#9acbff', cB: '#88ebd8' }
      ];
      isleSpecs.forEach((isp, idx) => {
        const ix = Math.cos(isp.ang) * isp.rad;
        const iz = Math.sin(isp.ang) * isp.rad;
        const baseY = cgY + isp.h;

        const isleGrp = new THREE.Group();
        isleGrp.position.set(ix, baseY, iz);
        isleGrp.scale.setScalar(isp.sc);

        // 밝고 부드러운 진주모래·산호석회암 구름 섬 기단
        const mainRock = new THREE.Mesh(reefGeo, sandStoneMidMat);
        mainRock.scale.set(2.15, 0.62, 1.98);
        mainRock.position.y = -0.06;
        mainRock.rotation.y = idx * 1.1;
        isleGrp.add(mainRock);

        const keelRock = new THREE.Mesh(reefGeo, sandStoneOuterMat);
        keelRock.scale.set(1.28, 0.92, 1.18);
        keelRock.position.set(0.04, -0.48, -0.04);
        keelRock.rotation.set(0.14, idx * 0.7, -0.10);
        isleGrp.add(keelRock);

        // 섬 아래쪽으로 부드럽게 드리워진 연초록 해초 리본 3가닥
        for (let k = 0; k < 3; k++) {
          const ka = (k / 3) * Math.PI * 2 + idx;
          const vine = new THREE.Mesh(frondGeo, k % 2 === 0 ? ribbonLeafMatA : ribbonLeafMatB);
          vine.scale.set(0.72, 1.05 + (k % 2) * 0.25, 0.72);
          vine.position.set(Math.cos(ka) * 0.62, -0.92 - k * 0.10, Math.sin(ka) * 0.62);
          vine.rotation.set(Math.PI + 0.12, ka, 0.08);
          isleGrp.add(vine);
        }

        // 섬 테두리를 감싸는 파스텔 프릴 산호 치마
        const frillSkirt = new THREE.Mesh(plateGeo, this._makeSoftMat(isp.cA, {
          soften: 1.0,
          velvet: false,
          map: this._coralPlateTex,
          emissive: new THREE.Color(isp.cA),
          emissiveIntensity: 0.21,
          roughness: 0.40,
          side: THREE.DoubleSide
        }));
        frillSkirt.scale.set(1.88, 1.06, 1.80);
        frillSkirt.position.y = 0.08;
        isleGrp.add(frillSkirt);

        // 부유 화원 섬 상판에 돌판 없이 화사하게 피어난 파스텔 산호들
        this._createTableCoral(-0.28, 0.24, 0.12, isp.cA, 0.84, isleGrp, 'none');
        this._createStaghornThicket(0.34, 0.22, -0.16, isp.cB, isp.cA, 0.88, isleGrp, 'none');
        this._createTubeCoral(0.04, 0.20, 0.36, isp.cB, 0.74, isleGrp, 'none');

        if (window.Game.BatchUtils) {
          window.Game.BatchUtils.compactStaticGroup(isleGrp, { minBatchSize: 2, freezeStatic: false });
        }
        cgRealm.add(isleGrp);
        cgFloatingIsles.push({ group: isleGrp, baseY, phase: idx * 1.15 });

        this.coralRestAnchors.push({
          spotId: 'coral_garden',
          x: ix,
          y: baseY + 1.08,
          z: iz
        });
      });

      // 6) 남쪽 환영 꽃아치문(z = +7.5) & 동·서·북 4대 파스텔 산호 아치!
      const archConfigs = [
        { x: 0.0, z: 7.5, rot: 0.0, sc: 1.38, col: '#ffa6c4' },
        { x: -8.6, z: 1.4, rot: 1.38, sc: 1.24, col: '#85ebd8' },
        { x: 8.6, z: 1.4, rot: -1.38, sc: 1.24, col: '#c8a6ff' },
        { x: 0.0, z: -9.2, rot: 0.0, sc: 1.30, col: '#ffb899' }
      ];
      archConfigs.forEach(ac => {
        const ay = this._getRealmGroundHeight('coral_garden', ac.x, ac.z) + (Math.hypot(ac.x, ac.z) < 8.0 ? 0.32 : 0.14);
        this._createCoralArch(ac.x, ac.z, ac.rot, ac.sc, ac.col, cgRealm, ay);
      });

      // 7) 대각선 4방위 「파스텔 장미산호 물방울 샘」 & 보글보글 피어오르는 진주 기포(cgFountainBubbles)
      const ftnBubbleGeo = new THREE.SphereGeometry(0.10, 10, 8);
      const ftnBubbleMat = new THREE.MeshBasicMaterial({ color: 0xe6fcff, transparent: true, opacity: 0.72 });
      [
        [-4.5, 4.5, '#ffa6c4'],
        [4.5, 4.5, '#85ebd8'],
        [-4.6, -4.5, '#ffe294'],
        [4.6, -4.5, '#c8a6ff']
      ].forEach(([fx, fz, fHex], fIdx) => {
        const fy = cgY + 0.36;
        const ftn = new THREE.Group();
        ftn.position.set(fx, fy, fz);

        const sandPedestal = new THREE.Mesh(reefGeo, sandStoneMidMat);
        sandPedestal.scale.set(1.18, 0.56, 1.10);
        sandPedestal.position.y = 0.18;
        ftn.add(sandPedestal);

        const basin = new THREE.Mesh(scrollGeo, this._makeSoftMat(fHex, {
          soften: 1.0,
          velvet: false,
          map: this._coralPlateTex,
          emissive: new THREE.Color(fHex),
          emissiveIntensity: 0.22,
          roughness: 0.38,
          side: THREE.DoubleSide
        }));
        basin.scale.set(1.52, 1.34, 1.46);
        basin.position.y = 0.50;
        ftn.add(basin);

        const nozzleGem = new THREE.Mesh(crownGeo, creamBlossomMat);
        nozzleGem.scale.setScalar(0.84);
        nozzleGem.position.y = 0.66;
        ftn.add(nozzleGem);

        cgRealm.add(ftn);

        for (let b = 0; b < 5; b++) {
          const bMesh = new THREE.Mesh(ftnBubbleGeo, ftnBubbleMat);
          bMesh.position.set(fx, fy + 0.80, fz);
          cgRealm.add(bMesh);
          cgFountainBubbles.push({
            mesh: bMesh,
            baseX: fx,
            baseY: fy + 0.80,
            baseZ: fz,
            phase: (fIdx * 0.25 + b / 5) % 1.0
          });
        }
      });

      // 8) 여백미 있게 피어난 18곳 파스텔 산호 화단(돌판 없음!) + 싱그러운 초록 미역·다시마 12곳 & 잘피 풀밭 10곳!
      const cgColors = ['#ffa3c2', '#85ebd8', '#c8a6ff', '#ffe08c', '#ffb599', '#9acbff'];
      const cgSubs = ['#ffc8dc', '#b6f6ea', '#e2ccff', '#fff2bf', '#ffd6c4', '#c4e2ff'];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.18;
        const rad = i % 3 === 0 ? 5.6 : (i % 3 === 1 ? 9.2 : 12.6);
        let sx = Math.cos(a) * rad;
        let sz = Math.sin(a) * rad;
        if (sz > 5.0 && Math.abs(sx) < 2.6) {
          sx += (sx >= 0 ? 2.6 : -2.6);
        }
        const dist = Math.hypot(sx, sz);
        const sy = this._getRealmGroundHeight('coral_garden', sx, sz) + (dist < 7.2 ? 0.38 : (dist < 11.2 ? 0.18 : 0.04));
        const cA = cgColors[i % cgColors.length];
        const cB = cgSubs[i % cgSubs.length];

        const kind = i % 6;
        if (kind === 0) {
          this._createDreamCrystalLotusGarden(sx, sy, sz, cA, cB, cB, 1.24, cgRealm, 'none');
        } else if (kind === 1) {
          this._createJejuSoftCoralBouquet(sx, sy, sz, cA, cB, 1.34, cgRealm, 'coral_garden', 'none');
        } else if (kind === 2) {
          this._createTableCoral(sx, sy, sz, cA, 1.28, cgRealm, 'none');
        } else if (kind === 3) {
          this._createSeaFan(sx, sy, sz, cA, 1.40, a + Math.PI * 0.5, cgRealm, 'coral_garden', 'none');
        } else if (kind === 4) {
          this._createStaghornThicket(sx, sy, sz, cA, cB, 1.28, cgRealm, 'none');
        } else {
          this._createSoftAnemoneCluster(sx, sy, sz, cA, cB, 1.30, cgRealm, 'coral_garden', 'none');
        }

        if (i % 2 === 0) {
          this.coralRestAnchors.push({
            spotId: 'coral_garden',
            x: sx,
            y: sy + 1.05,
            z: sz
          });
        }
      }

      // 산호 정원 둘레와 화단 사이를 싱그럽게 채워 주는 초록 미역·다시마 12곳 & 초록 잘피 풀밭 10곳!
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * Math.PI * 2 + 0.34;
        const kr = k % 2 === 0 ? 10.6 : 14.2;
        let kx = Math.cos(ka) * kr;
        const kz = Math.sin(ka) * kr;
        if (kz > 5.5 && Math.abs(kx) < 2.5) kx += (kx >= 0 ? 2.5 : -2.5);
        const ky = this._getRealmGroundHeight('coral_garden', kx, kz) + (kr < 11.2 ? 0.16 : 0.02);
        this._createWavyKelpCluster(kx, ky, kz, cgRealm, 'coral_garden', 1.18 + (k % 3) * 0.14);
      }

      for (let sg = 0; sg < 10; sg++) {
        const sa = (sg / 10) * Math.PI * 2 + 0.12;
        const sr = sg % 2 === 0 ? 8.2 : 12.2;
        let gx = Math.cos(sa) * sr;
        const gz = Math.sin(sa) * sr;
        if (gz > 5.0 && Math.abs(gx) < 2.4) gx += (gx >= 0 ? 2.4 : -2.4);
        const gy = this._getRealmGroundHeight('coral_garden', gx, gz) + (sr < 11.2 ? 0.18 : 0.02);
        this._createSeagrassMeadowPatch(gx, gy, gz, 1.14, cgRealm, 'coral_garden');
      }

      // 9) 수면 위에서 따스하게 쏟아져 내리는 윤슬 햇살 빛줄기 6줄기 & 파스텔 꽃가루 플랑크톤 220개!
      const cgRayGeo = new THREE.ConeGeometry(4.5, 22.0, 20, 1, true);
      [
        [0.0, -0.8, 0xdcfaff, 0.20],
        [-4.5, -2.2, 0xb8f7ec, 0.15],
        [4.5, -2.0, 0xffe4ef, 0.15],
        [-3.4, 3.6, 0xfff3d1, 0.14],
        [3.4, 3.5, 0xcff8ff, 0.14],
        [0.0, 4.8, 0xe8dcff, 0.13]
      ].forEach(([ox, oz, col, op], idx) => {
        const rMat = new THREE.MeshBasicMaterial({
          map: shaftTex,
          color: col,
          transparent: true,
          opacity: op,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const rMesh = new THREE.Mesh(cgRayGeo, rMat);
        rMesh.position.set(ox, cgY + 10.6, oz);
        rMesh.rotation.z = 0.042 * ((idx % 5) - 2);
        cgRealm.add(rMesh);
        cgShafts.push(rMesh);
      });

      const cgParticleCount = 220;
      const cgParticleGeo = new THREE.BufferGeometry();
      const cgPosArr = new Float32Array(cgParticleCount * 3);
      const cgColArr = new Float32Array(cgParticleCount * 3);
      const pollenPalette = [
        new THREE.Color('#ffc4dc'),
        new THREE.Color('#a8f5e8'),
        new THREE.Color('#fff2bf'),
        new THREE.Color('#e0ccff'),
        new THREE.Color('#c4e6ff')
      ];
      for (let i = 0; i < cgParticleCount; i++) {
        const a = i * 2.39996;
        const r = 1.2 + (i % 18) * 0.82;
        cgPosArr[i * 3] = Math.cos(a) * r;
        cgPosArr[i * 3 + 1] = cgY + 0.90 + (i % 20) * 0.56;
        cgPosArr[i * 3 + 2] = Math.sin(a) * r;
        const pc = pollenPalette[i % pollenPalette.length];
        cgColArr[i * 3] = pc.r;
        cgColArr[i * 3 + 1] = pc.g;
        cgColArr[i * 3 + 2] = pc.b;
      }
      cgParticleGeo.setAttribute('position', new THREE.BufferAttribute(cgPosArr, 3));
      cgParticleGeo.setAttribute('color', new THREE.BufferAttribute(cgColArr, 3));
      cgPollen = new THREE.Points(
        cgParticleGeo,
        new THREE.PointsMaterial({
          size: 0.25,
          map: softDotTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      cgRealm.add(cgPollen);
    }

    // -------------------------------------------------------------------
    // 2. 🏛️ 달빛 수정 신전 (Moonlight Crystal Temple) — 독립 3D 신비 공간 ('blue_cave', 수심 -23.5m)
    //    투박한 바위·돌담 제로! 나선 빛덩굴이 감싸는 12기 백옥 열주, 12갈래 크리스탈 궁륭 돔과
    //    달의 위상 샹들리에, 남쪽 달빛 환영 아치문, 사방 수정 분수 정자, 초승달 삼중 천구의 성소!
    // -------------------------------------------------------------------
    const bcRealm = this._createRealmBase('blue_cave', {
      centerColor: '#eef8fc',
      midColor: '#4a96c9',
      rimColor: '#1b4573',
      causticColor: 0xdcf4fc,
      causticOpacity: 0.28,
      skipRimRocks: true
    });
    const bcY = this._getRealmGroundHeight('blue_cave', 0, 0);
    const bcGroup = new THREE.Group();
    bcGroup.position.set(0, bcY, 0);

    const marbleWhiteMat = this._makeSoftMat('#f8fcfe', {
      emissive: new THREE.Color('#cce6fa'),
      emissiveIntensity: 0.16,
      roughness: 0.30
    });
    const marblePearlMat = this._makeSoftMat('#e6f3fc', {
      emissive: new THREE.Color('#9cdbed'),
      emissiveIntensity: 0.15,
      roughness: 0.34
    });
    const mirrorPoolMat = this._makeSoftMat('#aee6f5', {
      emissive: new THREE.Color('#64c5de'),
      emissiveIntensity: 0.25,
      roughness: 0.15
    });
    const templeGoldMat = this._makeSoftMat('#faeba2', {
      emissive: new THREE.Color('#e6b65c'),
      emissiveIntensity: 0.34,
      roughness: 0.22
    });
    const crystalCyanMat = this._makeSoftMat('#a8f0f7', {
      emissive: new THREE.Color('#66c8e0'),
      emissiveIntensity: 0.38,
      roughness: 0.16
    });
    const crystalSapphireMat = this._makeSoftMat('#a8e4fa', {
      emissive: new THREE.Color('#4eb5d6'),
      emissiveIntensity: 0.32,
      roughness: 0.18,
      transparent: true,
      opacity: 0.85
    });
    const moonLotusMat = this._makeSoftMat('#f0f8fc', {
      emissive: new THREE.Color('#bfe3f7'),
      emissiveIntensity: 0.28,
      roughness: 0.22
    });

    // 1) 외곽 별빛 모자이크 광장 링 + 3단 백옥 대리석 단상 + 8송이 수정 수련 + 중앙 달빛 연꽃 물거울
    const outerMosaicMat = this._makeSoftMat('#d2e9fa', {
      emissive: new THREE.Color('#68c4dc'),
      emissiveIntensity: 0.14,
      roughness: 0.32,
      side: THREE.DoubleSide
    });
    const outerMosaicRing = new THREE.Mesh(new THREE.RingGeometry(14.55, 17.85, 64), outerMosaicMat);
    outerMosaicRing.rotation.x = -Math.PI * 0.5;
    outerMosaicRing.position.y = 0.04;
    bcGroup.add(outerMosaicRing);

    const outerMosaicBorder = new THREE.Mesh(
      new THREE.TorusGeometry(17.85, 0.055, 10, 84),
      templeGoldMat
    );
    outerMosaicBorder.rotation.x = Math.PI * 0.5;
    outerMosaicBorder.position.y = 0.06;
    bcGroup.add(outerMosaicBorder);

    const stepSpecs = [
      { rTop: 14.5, rBot: 15.3, h: 0.26, y: 0.08, mat: marblePearlMat, ringR: 14.45 },
      { rTop: 11.3, rBot: 11.9, h: 0.28, y: 0.28, mat: marbleWhiteMat, ringR: 11.25 },
      { rTop: 6.5,  rBot: 7.0,  h: 0.26, y: 0.48, mat: marblePearlMat, ringR: 6.46 }
    ];
    stepSpecs.forEach((stSpec, idx) => {
      const stepDisk = new THREE.Mesh(
        new THREE.CylinderGeometry(stSpec.rTop, stSpec.rBot, stSpec.h, 60),
        stSpec.mat
      );
      stepDisk.position.y = stSpec.y;
      bcGroup.add(stepDisk);

      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(stSpec.ringR, idx === 2 ? 0.060 : 0.048, 10, 76),
        idx === 1 ? crystalCyanMat : templeGoldMat
      );
      trimRing.rotation.x = Math.PI * 0.5;
      trimRing.position.y = stSpec.y + stSpec.h * 0.5 + 0.015;
      bcGroup.add(trimRing);
    });

    // 단상 중단에 피어난 8송이 발광 크리스탈 수련(Water-Lily) 조형
    for (let wl = 0; wl < 8; wl++) {
      const wa = (wl / 8) * Math.PI * 2 + Math.PI / 8;
      if (Math.abs(Math.sin(wa) - 1.0) < 0.14) continue;
      const lilyWrap = new THREE.Group();
      lilyWrap.position.set(Math.cos(wa) * 12.85, 0.24, Math.sin(wa) * 12.85);
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2;
        const pet = new THREE.Mesh(this._geos.coralDome, p % 2 === 0 ? moonLotusMat : crystalCyanMat);
        pet.scale.set(0.42, 0.13, 0.22);
        pet.position.set(Math.cos(pa) * 0.36, 0.06, Math.sin(pa) * 0.36);
        pet.rotation.set(0.26, -pa, 0);
        lilyWrap.add(pet);
      }
      const lHeart = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), templeGoldMat);
      lHeart.position.y = 0.14;
      lilyWrap.add(lHeart);
      bcGroup.add(lilyWrap);
    }

    const mirrorPool = new THREE.Mesh(new THREE.CylinderGeometry(5.75, 5.75, 0.08, 56), mirrorPoolMat);
    mirrorPool.position.y = 0.62;
    bcGroup.add(mirrorPool);

    // 물거울 위 12방위 황금 별자리 나침반 바늘 + 별 보석 노드 + 중앙 12잎 문스톤 연꽃 인레이
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const rayBar = new THREE.Mesh(
        new THREE.BoxGeometry(isMajor ? 0.085 : 0.05, 0.03, isMajor ? 5.45 : 4.65),
        isMajor ? templeGoldMat : crystalCyanMat
      );
      const rMid = isMajor ? 2.75 : 2.45;
      rayBar.position.set(Math.cos(a) * rMid, 0.665, Math.sin(a) * rMid);
      rayBar.rotation.y = -a + Math.PI * 0.5;
      bcGroup.add(rayBar);

      const starNode = new THREE.Mesh(
        new THREE.OctahedronGeometry(isMajor ? 0.16 : 0.11, 0),
        isMajor ? crystalCyanMat : templeGoldMat
      );
      starNode.position.set(Math.cos(a) * 5.25, 0.70, Math.sin(a) * 5.25);
      bcGroup.add(starNode);

      const inlayPetal = new THREE.Mesh(this._geos.coralDome, moonLotusMat);
      inlayPetal.scale.set(0.62, 0.08, 0.26);
      inlayPetal.position.set(Math.cos(a) * 1.15, 0.67, Math.sin(a) * 1.15);
      inlayPetal.rotation.set(0.08, -a, 0);
      bcGroup.add(inlayPetal);
    }

    // 2) 남쪽 입구 '달빛 환영 개선 아치문(Moonlight Welcome Gate)' & 부유 수정 징검돌 4단
    const gateZ = 14.0;
    const gateHalfW = 2.45;
    const gateH = 5.55;
    [-1, 1].forEach(dir => {
      const gx = dir * gateHalfW;
      const gBase = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.64, 0.38, 16), marblePearlMat);
      gBase.position.set(gx, 0.36, gateZ);
      bcGroup.add(gBase);

      const gShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, gateH, 16), marbleWhiteMat);
      gShaft.position.set(gx, 0.55 + gateH * 0.5, gateZ);
      bcGroup.add(gShaft);

      const gRing = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.045, 8, 24), templeGoldMat);
      gRing.rotation.x = Math.PI * 0.5;
      gRing.position.set(gx, 0.55 + gateH, gateZ);
      bcGroup.add(gRing);
    });
    const gateArchPts = [];
    const gateArchTrimPts = [];
    for (let gi = 0; gi <= 16; gi++) {
      const gt = (gi / 16) * Math.PI;
      gateArchPts.push(new THREE.Vector3(
        -Math.cos(gt) * gateHalfW,
        0.55 + gateH + Math.sin(gt) * 2.05,
        gateZ
      ));
      gateArchTrimPts.push(new THREE.Vector3(
        -Math.cos(gt) * (gateHalfW + 0.14),
        0.55 + gateH + Math.sin(gt) * 2.22,
        gateZ
      ));
    }
    const gateArchCurve = new THREE.CatmullRomCurve3(gateArchPts);
    const gateArchMain = new THREE.Mesh(new THREE.TubeGeometry(gateArchCurve, 28, 0.17, 10, false), marbleWhiteMat);
    bcGroup.add(gateArchMain);
    const gateArchTrim = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gateArchTrimPts), 28, 0.058, 8, false),
      templeGoldMat
    );
    bcGroup.add(gateArchTrim);

    // 환영 아치문 꼭대기 초승달 문장 & 매달린 별빛 수정 추
    const gateCrestPts = [];
    for (let ck = 0; ck <= 10; ck++) {
      const ct = -Math.PI * 0.65 + (ck / 10) * (Math.PI * 1.30);
      gateCrestPts.push(new THREE.Vector3(Math.cos(ct) * 0.58, Math.sin(ct) * 0.58, 0));
    }
    const gateCrest = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gateCrestPts), 18, 0.085, 8, false),
      templeGoldMat
    );
    gateCrest.position.set(0, 0.55 + gateH + 2.58, gateZ);
    gateCrest.rotation.z = Math.PI * 0.5;
    bcGroup.add(gateCrest);

    const gateDropGem = new THREE.Mesh(this._geos.abyssCrystal, crystalCyanMat);
    gateDropGem.scale.set(0.24, 0.52, 0.24);
    gateDropGem.position.set(0, 0.55 + gateH + 1.52, gateZ);
    bcGroup.add(gateDropGem);

    for (let stp = 0; stp < 4; stp++) {
      const padZ = 15.35 + stp * 1.18;
      const padR = 1.15 - stp * 0.08;
      const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(padR, padR * 1.08, 0.14, 24), marbleWhiteMat);
      padMesh.position.set(0, 0.14 + stp * 0.04, padZ);
      bcGroup.add(padMesh);
      const padRim = new THREE.Mesh(new THREE.TorusGeometry(padR, 0.032, 8, 28), crystalCyanMat);
      padRim.rotation.x = Math.PI * 0.5;
      padRim.position.set(0, 0.21 + stp * 0.04, padZ);
      bcGroup.add(padRim);
    }

    // 3) 나선 빛덩굴이 감싸는 12기 백옥 열주 + 12갈래 크리스탈 궁륭 리브 + 12 황금 화환 갈란드 & 2단 별빛 크라운 돔
    const colCount = 12;
    const colRadius = 10.4;
    const colHeight = 7.6;
    const colBaseY = 0.42;
    const skyCrownY = colBaseY + colHeight + 3.55;

    for (let i = 0; i < colCount; i++) {
      const a = ((i + 0.5) / colCount) * Math.PI * 2;
      const nextA = ((i + 1.5) / colCount) * Math.PI * 2;
      const cx = Math.cos(a) * colRadius;
      const cz = Math.sin(a) * colRadius;
      const colWrap = new THREE.Group();
      colWrap.position.set(cx, colBaseY, cz);

      // 팔각 연꽃 주초(기단)
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.70, 0.38, 16), marblePearlMat);
      plinth.position.y = 0.19;
      colWrap.add(plinth);

      const baseGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.048, 8, 24), templeGoldMat);
      baseGoldRing.rotation.x = Math.PI * 0.5;
      baseGoldRing.position.y = 0.40;
      colWrap.add(baseGoldRing);

      // 슬림하고 눈부신 순백옥 기둥 본체
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.37, colHeight, 18), marbleWhiteMat);
      shaft.position.y = 0.38 + colHeight * 0.5;
      colWrap.add(shaft);

      // 기둥을 우아하게 감아 올라가는 나선형 황금·아쿠아 발광 빛덩굴!
      const spiralPts = [];
      for (let sp = 0; sp <= 18; sp++) {
        const u = sp / 18;
        const sa = u * Math.PI * 3.5 + i * 0.52;
        const sr = 0.375 - u * 0.045;
        spiralPts.push(new THREE.Vector3(Math.cos(sa) * sr, 0.55 + u * (colHeight - 0.35), Math.sin(sa) * sr));
      }
      const spiralTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 24, 0.028, 6, false),
        i % 2 === 0 ? templeGoldMat : crystalCyanMat
      );
      colWrap.add(spiralTube);

      // 기둥 중간 수정 빛띠
      const midBand = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.038, 8, 24), crystalCyanMat);
      midBand.rotation.x = Math.PI * 0.5;
      midBand.position.y = 0.38 + colHeight * 0.52;
      colWrap.add(midBand);

      // 연꽃잎 조각 주두(기둥머리)
      const capNeck = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.050, 8, 24), templeGoldMat);
      capNeck.rotation.x = Math.PI * 0.5;
      capNeck.position.y = 0.38 + colHeight;
      colWrap.add(capNeck);

      const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.36, 0.36, 16), marblePearlMat);
      capital.position.y = 0.38 + colHeight + 0.18;
      colWrap.add(capital);

      for (let cp = 0; cp < 6; cp++) {
        const cpa = (cp / 6) * Math.PI * 2;
        const capPetal = new THREE.Mesh(this._geos.coralDome, moonLotusMat);
        capPetal.scale.set(0.28, 0.12, 0.16);
        capPetal.position.set(Math.cos(cpa) * 0.44, 0.38 + colHeight + 0.12, Math.sin(cpa) * 0.44);
        capPetal.rotation.set(0.35, -cpa, 0);
        colWrap.add(capPetal);
      }

      // 12기 모든 기둥에서 천장 별빛 왕관 돔으로 뻗어 오르는 아틀란티스 크리스탈 궁륭 리브!
      const ribPts = [
        new THREE.Vector3(cx, colBaseY + colHeight + 0.56, cz),
        new THREE.Vector3(cx * 0.72, colBaseY + colHeight + 2.55, cz * 0.72),
        new THREE.Vector3(Math.cos(a) * 4.2, skyCrownY, Math.sin(a) * 4.2)
      ];
      const ribCurve = new THREE.CatmullRomCurve3(ribPts);
      const ribMesh = new THREE.Mesh(
        new THREE.TubeGeometry(ribCurve, 20, i % 2 === 0 ? 0.115 : 0.075, 8, false),
        i % 2 === 0 ? crystalSapphireMat : crystalCyanMat
      );
      bcGroup.add(ribMesh);

      // 인접한 기둥과 기둥 사이 상부를 수놓는 우아한 반달 황금 갈란드 & 드롭 크리스탈 펜던트
      const nx = Math.cos(nextA) * colRadius;
      const nz = Math.sin(nextA) * colRadius;
      const midA = (a + nextA) * 0.5;
      const mx = Math.cos(midA) * (colRadius - 0.12);
      const mz = Math.sin(midA) * (colRadius - 0.12);
      const festoonTopY = colBaseY + colHeight + 0.42;
      const festoonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, festoonTopY, cz),
        new THREE.Vector3((cx + mx) * 0.5, festoonTopY - 0.52, (cz + mz) * 0.5),
        new THREE.Vector3(mx, festoonTopY - 0.74, mz),
        new THREE.Vector3((nx + mx) * 0.5, festoonTopY - 0.52, (nz + mz) * 0.5),
        new THREE.Vector3(nx, festoonTopY, nz)
      ]);
      const festoonMesh = new THREE.Mesh(
        new THREE.TubeGeometry(festoonCurve, 16, 0.032, 6, false),
        templeGoldMat
      );
      bcGroup.add(festoonMesh);

      const dropGem = new THREE.Mesh(this._geos.abyssCrystal, crystalCyanMat);
      dropGem.scale.set(0.16, 0.38, 0.16);
      dropGem.position.set(mx, festoonTopY - 1.02, mz);
      bcGroup.add(dropGem);

      bcGroup.add(colWrap);
    }

    // 회랑 상부 백옥·황금 엔타블러처 원형 링 & 2단 천장 별빛 왕관 돔 + 첨탑 피니얼
    const topArchitraveY = colBaseY + colHeight + 0.64;
    const architraveRing = new THREE.Mesh(
      new THREE.TorusGeometry(colRadius, 0.24, 14, 88),
      marbleWhiteMat
    );
    architraveRing.rotation.x = Math.PI * 0.5;
    architraveRing.position.y = topArchitraveY;
    bcGroup.add(architraveRing);

    const architraveGold = new THREE.Mesh(
      new THREE.TorusGeometry(colRadius, 0.065, 10, 88),
      templeGoldMat
    );
    architraveGold.rotation.x = Math.PI * 0.5;
    architraveGold.position.y = topArchitraveY + 0.22;
    bcGroup.add(architraveGold);

    const skyCrownRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.15, 12, 68),
      crystalCyanMat
    );
    skyCrownRing.rotation.x = Math.PI * 0.5;
    skyCrownRing.position.y = skyCrownY;
    bcGroup.add(skyCrownRing);

    const skyUpperY = skyCrownY + 1.55;
    const skyUpperFinialRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.09, 10, 52),
      templeGoldMat
    );
    skyUpperFinialRing.rotation.x = Math.PI * 0.5;
    skyUpperFinialRing.position.y = skyUpperY;
    bcGroup.add(skyUpperFinialRing);

    for (let ur = 0; ur < 6; ur++) {
      const ua = (ur / 6) * Math.PI * 2;
      const uCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ua) * 4.2, skyCrownY, Math.sin(ua) * 4.2),
        new THREE.Vector3(Math.cos(ua) * 2.9, skyCrownY + 1.05, Math.sin(ua) * 2.9),
        new THREE.Vector3(Math.cos(ua) * 1.85, skyUpperY, Math.sin(ua) * 1.85)
      ]);
      bcGroup.add(new THREE.Mesh(new THREE.TubeGeometry(uCurve, 14, 0.065, 6, false), templeGoldMat));
    }

    const crownFinialSpire = new THREE.Mesh(this._geos.abyssCrystal, crystalCyanMat);
    crownFinialSpire.scale.set(0.42, 1.35, 0.42);
    crownFinialSpire.position.set(0, skyUpperY + 0.85, 0);
    bcGroup.add(crownFinialSpire);

    // 천장 왕관 아래에서 유유히 회전하는 '달의 위상(Moon-Phase) 크리스탈 샹들리에 헤일로'
    const bcCrownHalo = new THREE.Group();
    bcCrownHalo.position.set(0, skyCrownY - 0.62, 0);
    const chandelierRing = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.042, 10, 64), templeGoldMat);
    chandelierRing.rotation.x = Math.PI * 0.5;
    bcCrownHalo.add(chandelierRing);
    for (let ch = 0; ch < 12; ch++) {
      const cha = (ch / 12) * Math.PI * 2;
      const chX = Math.cos(cha) * 3.35;
      const chZ = Math.sin(cha) * 3.35;
      const drop = new THREE.Mesh(
        ch % 2 === 0 ? new THREE.SphereGeometry(0.16, 12, 10) : this._geos.abyssCrystal,
        ch % 2 === 0 ? templeGoldMat : crystalCyanMat
      );
      if (ch % 2 !== 0) drop.scale.set(0.16, 0.42, 0.16);
      drop.position.set(chX, -0.28 - (ch % 2) * 0.16, chZ);
      bcCrownHalo.add(drop);
    }
    bcGroup.add(bcCrownHalo);

    // 4) 신전 중앙 공중에 떠서 자전하는 '초승달 조각 & 별구슬 삼중 천구의(아스트롤라베)' 성소!
    const bcAstrolabeGroup = new THREE.Group();
    bcAstrolabeGroup.position.set(0, 4.45, 0);

    const astroRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.052, 12, 68), templeGoldMat);
    for (let sb = 0; sb < 8; sb++) {
      const sba = (sb / 8) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), crystalCyanMat);
      bead.position.set(Math.cos(sba) * 2.28, Math.sin(sba) * 2.28, 0);
      astroRing1.add(bead);
    }
    const astroRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.80, 0.044, 12, 60), crystalCyanMat);
    astroRing2.rotation.x = Math.PI * 0.32;
    const astroRing3 = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.038, 10, 52), templeGoldMat);
    astroRing3.rotation.y = Math.PI * 0.28;
    bcAstrolabeGroup.add(astroRing1, astroRing2, astroRing3);

    // 입체 초승달 곡선 조형 + 중심 달빛 보주 + 보주 광륜
    const crescentPts = [];
    for (let k = 0; k <= 14; k++) {
      const t = -Math.PI * 0.70 + (k / 14) * (Math.PI * 1.40);
      crescentPts.push(new THREE.Vector3(Math.cos(t) * 0.94 - 0.12, Math.sin(t) * 0.94, 0));
    }
    const crescentCurve = new THREE.CatmullRomCurve3(crescentPts);
    const crescentGeo = new THREE.TubeGeometry(crescentCurve, 28, 0.15, 12, false);
    const crescentMoon = new THREE.Mesh(
      crescentGeo,
      this._makeSoftMat('#fffbeb', {
        emissive: new THREE.Color('#fde68a'),
        emissiveIntensity: 0.54,
        roughness: 0.14
      })
    );
    bcAstrolabeGroup.add(crescentMoon);

    const moonCoreOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 22, 18),
      this._makeSoftMat('#e0fbfc', {
        emissive: new THREE.Color('#72efdd'),
        emissiveIntensity: 0.60,
        roughness: 0.10
      })
    );
    moonCoreOrb.position.set(0.26, 0.06, 0);
    bcAstrolabeGroup.add(moonCoreOrb);

    const coreHalo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 8, 36), templeGoldMat);
    coreHalo.position.set(0.26, 0.06, 0);
    coreHalo.rotation.y = Math.PI * 0.25;
    bcAstrolabeGroup.add(coreHalo);
    bcGroup.add(bcAstrolabeGroup);

    // 5) 대각선 네 방위(NE·NW·SE·SW)에 놓인 '백옥 달빛 수정 분수대(Moonlight Fountains)' & 은빛 물방울 기둥!
    const bcFountainBubbles = [];
    const fountainBubbleMat = new THREE.MeshBasicMaterial({
      color: 0xe0fbfc,
      transparent: true,
      opacity: 0.82
    });
    for (let fi = 0; fi < 4; fi++) {
      const fa = (fi / 4) * Math.PI * 2 + Math.PI * 0.25;
      const fx = Math.cos(fa) * 12.75;
      const fz = Math.sin(fa) * 12.75;
      const fWrap = new THREE.Group();
      fWrap.position.set(fx, 0.21, fz);

      const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 0.72, 16), marblePearlMat);
      fStem.position.y = 0.36;
      fWrap.add(fStem);

      const fBasin1 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.52, 0.30, 20), marbleWhiteMat);
      fBasin1.position.y = 0.82;
      fWrap.add(fBasin1);

      const fWater1 = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.06, 20), mirrorPoolMat);
      fWater1.position.y = 0.96;
      fWrap.add(fWater1);

      const fUpperStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.62, 12), marbleWhiteMat);
      fUpperStem.position.y = 1.24;
      fWrap.add(fUpperStem);

      const fBasin2 = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.26, 0.22, 16), marblePearlMat);
      fBasin2.position.y = 1.60;
      fWrap.add(fBasin2);

      const fSpire = new THREE.Mesh(this._geos.abyssCrystal, crystalCyanMat);
      fSpire.scale.set(0.22, 0.55, 0.22);
      fSpire.position.y = 1.95;
      fWrap.add(fSpire);

      bcGroup.add(fWrap);

      for (let bi = 0; bi < 5; bi++) {
        const bOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085 + (bi % 2) * 0.03, 10, 8), fountainBubbleMat);
        const angOff = (bi / 5) * Math.PI * 2;
        const bx = fx + Math.cos(angOff) * 0.26;
        const bz = fz + Math.sin(angOff) * 0.26;
        bOrb.position.set(bx, 2.0 + bi * 0.45, bz);
        bcGroup.add(bOrb);
        bcFountainBubbles.push({
          mesh: bOrb,
          baseX: bx,
          baseY: 1.88,
          baseZ: bz,
          phase: (fi * 0.25 + bi / 5) % 1.0
        });
      }
    }

    // 6) 외곽 모자이크 광장을 둘러싼 다중 사파이어·아쿠아 크리스탈 첨탑 군락 12기 (돌담 느낌 제로!)
    const obeliskCols = ['#48cae4', '#72efdd', '#90e0ef', '#bde0fe'];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (Math.PI / 12);
      if (Math.sin(a) > 0.92) continue; // 남쪽 달빛 환영 아치문 정면 시야 개방!
      const r = 16.4 + (i % 2) * 1.15;
      const cHex = obeliskCols[i % obeliskCols.length];
      const obMat = this._makeSoftMat(cHex, {
        emissive: new THREE.Color(cHex),
        emissiveIntensity: 0.38,
        roughness: 0.16,
        transparent: true,
        opacity: 0.84
      });
      const ox = Math.cos(a) * r;
      const oz = Math.sin(a) * r;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.80, 0.34, 12), marblePearlMat);
      ped.position.set(ox, 0.17, oz);
      bcGroup.add(ped);

      const pedGold = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 8, 20), templeGoldMat);
      pedGold.rotation.x = Math.PI * 0.5;
      pedGold.position.set(ox, 0.34, oz);
      bcGroup.add(pedGold);

      const hScale = 2.6 + (i % 3) * 0.82;
      const spire = new THREE.Mesh(this._geos.abyssCrystal, obMat);
      spire.scale.set(0.66, hScale, 0.66);
      spire.position.set(ox, 0.34 + hScale * 0.42, oz);
      spire.rotation.y = a;
      bcGroup.add(spire);

      // 주 첨탑 곁에서 비스듬히 피어나는 보조 크리스탈 쌍정
      [-1, 1].forEach(side => {
        const subSpire = new THREE.Mesh(this._geos.abyssCrystal, crystalCyanMat);
        const subH = hScale * 0.52;
        subSpire.scale.set(0.34, subH, 0.34);
        subSpire.position.set(
          ox + Math.cos(a + side * 1.2) * 0.38,
          0.34 + subH * 0.38,
          oz + Math.sin(a + side * 1.2) * 0.38
        );
        subSpire.rotation.set(side * 0.22, a, -side * 0.18);
        bcGroup.add(subSpire);
      });
    }

    // 7) 하늘 왕관 돔에서 중앙 물거울로 부드럽게 쏟아지는 은청색 달빛 기둥
    const caveBeamOuterMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      color: 0x72efdd,
      transparent: true,
      opacity: 0.21,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const caveBeamOuter = new THREE.Mesh(new THREE.ConeGeometry(4.9, 22.0, 28, 1, true), caveBeamOuterMat);
    caveBeamOuter.position.set(0, 11.2, 0);
    bcGroup.add(caveBeamOuter);

    const caveBeamCoreMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      color: 0xe0fbfc,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const caveBeamCore = new THREE.Mesh(new THREE.ConeGeometry(2.35, 21.5, 24, 1, true), caveBeamCoreMat);
    caveBeamCore.position.set(0, 11.2, 0);
    bcGroup.add(caveBeamCore);

    const caveFloorGlowMat = new THREE.MeshBasicMaterial({
      map: softDotTex,
      color: 0x90e0ef,
      transparent: true,
      opacity: 0.40,
      depthWrite: false
    });
    const caveFloorGlow = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.8), caveFloorGlowMat);
    caveFloorGlow.rotation.x = -Math.PI / 2;
    caveFloorGlow.position.y = 0.67;
    bcGroup.add(caveFloorGlow);

    // 물거울 위에서 잔잔히 퍼져 나가는 동심원 사파이어 달빛 파문 고리 & 부유 수정 등불 & 은빛 별안개 입자!
    const bcRippleRings = [];
    for (let rr = 0; rr < 3; rr++) {
      const ripMat = new THREE.MeshBasicMaterial({
        color: rr % 2 === 0 ? 0xcaf0f8 : 0x80ffdb,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      const ripMesh = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.044, 8, 56), ripMat);
      ripMesh.rotation.x = Math.PI * 0.5;
      ripMesh.position.y = 0.69;
      bcGroup.add(ripMesh);
      bcRippleRings.push({ mesh: ripMesh, mat: ripMat, phase: rr / 3 });
    }

    const bcLanternGroup = new THREE.Group();
    const lanternMat = this._makeSoftMat('#e0fbfc', {
      emissive: new THREE.Color('#72efdd'),
      emissiveIntensity: 0.52,
      roughness: 0.12
    });
    for (let li = 0; li < 8; li++) {
      const la = (li / 8) * Math.PI * 2 + 0.28;
      const lr = 7.5;
      const lanternWrap = new THREE.Group();
      lanternWrap.position.set(Math.cos(la) * lr, 3.25 + (li % 2) * 1.15, Math.sin(la) * lr);

      const prism = new THREE.Mesh(this._geos.abyssCrystal, lanternMat);
      prism.scale.set(0.32, 0.72, 0.32);
      lanternWrap.add(prism);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.026, 8, 28), templeGoldMat);
      halo.rotation.x = Math.PI * 0.5;
      lanternWrap.add(halo);

      const topStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), templeGoldMat);
      topStar.position.y = 0.50;
      lanternWrap.add(topStar);

      bcLanternGroup.add(lanternWrap);
    }
    bcGroup.add(bcLanternGroup);

    bcRealm.add(bcGroup);

    const bcMistGeo = new THREE.BufferGeometry();
    const bcMistArr = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * Math.PI * 2 * 6;
      const r = 1.2 + (i % 16) * 0.98;
      bcMistArr[i * 3] = Math.cos(a) * r;
      bcMistArr[i * 3 + 1] = bcY + 1.0 + (i % 17) * 0.85;
      bcMistArr[i * 3 + 2] = Math.sin(a) * r;
    }
    bcMistGeo.setAttribute('position', new THREE.BufferAttribute(bcMistArr, 3));
    const bcMistPoints = new THREE.Points(
      bcMistGeo,
      new THREE.PointsMaterial({
        size: 0.26,
        map: softDotTex,
        color: 0xdaf6ff,
        transparent: true,
        opacity: 0.68,
        depthWrite: false
      })
    );
    bcRealm.add(bcMistPoints);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      this.coralRestAnchors.push({
        spotId: 'blue_cave',
        x: Math.cos(a) * 6.2,
        y: bcY + 2.6,
        z: Math.sin(a) * 6.2
      });
    }

    // -------------------------------------------------------------------
    // 3. 🌿 해초 숲 (Kelp Forest) — 독립 3D 신비 공간 ('kelp_forest', 수심 -22.5m)
    //    투박한 회색 바위 제로! 햇살 스미는 민트·비취 이끼 공터, 중앙 '천년 수중 세계수(World-Tree)'와
    //    발광 등나무 꽃줄기, 20잎 자개·비취 수련 성소, 덩굴 이슬종 아치문, 다층 3D 감태 거목 숲!
    // -------------------------------------------------------------------
    const kfRealm = this._createRealmBase('kelp_forest', {
      centerColor: '#d0f2d6',
      midColor: '#4e9678',
      rimColor: '#224d3d',
      causticColor: 0xdcf2e0,
      causticOpacity: 0.25,
      causticLift: 0.295,
      skipRimRocks: true
    });
    const kfY = this._getRealmGroundHeight('kelp_forest', 0, 0);
    const kfGroup = new THREE.Group();
    kfGroup.position.set(0, kfY, 0);

    const kfMossOuterMat = this._makeSoftMat('#4d9678', {
      emissive: new THREE.Color('#356e57'),
      emissiveIntensity: 0.08,
      roughness: 0.70
    });
    const kfMossInnerMat = this._makeSoftMat('#7ec4a2', {
      emissive: new THREE.Color('#5cb38b'),
      emissiveIntensity: 0.11,
      roughness: 0.62
    });
    const kfWoodAncientMat = this._makeSoftMat('#638764', {
      emissive: new THREE.Color('#426148'),
      emissiveIntensity: 0.09,
      roughness: 0.58
    });
    const kfGlowGoldMat = this._makeSoftMat('#faeca0', {
      emissive: new THREE.Color('#e6b65c'),
      emissiveIntensity: 0.36,
      roughness: 0.22
    });
    const kfGlowMintMat = this._makeSoftMat('#bfefd8', {
      emissive: new THREE.Color('#66bd95'),
      emissiveIntensity: 0.35,
      roughness: 0.22
    });
    const kfPearlPetalMat = this._makeSoftMat('#eefae2', {
      emissive: new THREE.Color('#9ed4b6'),
      emissiveIntensity: 0.26,
      roughness: 0.26
    });

    // 1) 2단 벨벳 에메랄드·비취 이끼 공터 & 입구에서 수련 성소로 이어지는 원형 강돌 징검다리
    //    (지파이팅·우글거림 제로! 각 단상 상판 높이와 각 원형 디딤돌 간격·높이를 완전히 분리!)
    const mossBedOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(14.8, 16.0, 0.20, 52),
      kfMossOuterMat
    );
    mossBedOuter.position.y = 0.05; // 상판 y = 0.15 (바닥 y = 0.00과 15cm 분리)
    kfGroup.add(mossBedOuter);

    const mossBedInner = new THREE.Mesh(
      new THREE.CylinderGeometry(9.6, 10.6, 0.22, 48),
      kfMossInnerMat
    );
    mossBedInner.position.y = 0.16; // 상판 y = 0.27 (외곽 이끼 상판 0.15와 12cm 분리)
    kfGroup.add(mossBedInner);

    const pebbleMatA = this._makeSoftMat('#e9f5db', {
      emissive: new THREE.Color('#b7e4c7'),
      emissiveIntensity: 0.14,
      roughness: 0.44
    });
    const pebbleMatB = this._makeSoftMat('#cfe1b9', {
      emissive: new THREE.Color('#95d5b2'),
      emissiveIntensity: 0.12,
      roughness: 0.48
    });
    const kfSteppingStones = [];
    for (let stp = 0; stp < 7; stp++) {
      const pz = 10.10 - stp * 0.96; // z = 10.10 ~ 4.34 (수련 성소 z=3.68 앞까지 서로 절대 겹치지 않는 96cm 간격!)
      const px = Math.sin(stp * 0.72) * 0.40;
      const pr = 0.37 - (stp % 2) * 0.03; // 최대 지름 약 0.78m < 간격 0.96m -> 돌끼리 겹침 0%!
      const stoneGroup = new THREE.Group();
      const baseY = 0.325 + stp * 0.006; // 상판 y ≈ 0.38 ~ 0.42 (이끼 상판 0.27 및 윤슬 0.295보다 확실히 높음)
      stoneGroup.position.set(px, baseY, pz);
      stoneGroup.rotation.y = (stp - 3) * 0.14;

      const pebBase = new THREE.Mesh(
        new THREE.CylinderGeometry(pr, pr * 1.10, 0.10, 24),
        stp % 2 === 0 ? pebbleMatA : pebbleMatB
      );
      pebBase.scale.set(1.06, 1.0, 0.92);
      stoneGroup.add(pebBase);

      // 매끄럽게 깎인 상단 옥빛 자갈 테두리 캡 (본체 상판 0.05 위에 0.025m 띄워 입체 라운딩 처리)
      const pebCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(pr * 0.78, pr * 0.94, 0.026, 24),
        stp % 2 === 0 ? pebbleMatB : pebbleMatA
      );
      pebCrown.scale.set(1.04, 1.0, 0.90);
      pebCrown.position.y = 0.063;
      stoneGroup.add(pebCrown);

      kfGroup.add(stoneGroup);
      kfSteppingStones.push(stoneGroup);
    }
    this._kfSteppingStones = kfSteppingStones;

    // 2) 해초 숲의 웅장한 중심 랜드마크: '천년 수중 세계수(Ancient Underwater World-Tree)'!
    const kfWorldTreeGroup = new THREE.Group();
    kfWorldTreeGroup.position.set(0, 0.22, -4.4);

    // 세계수 중심 줄기 (아래는 든든하고 위로 갈수록 우아하게 뻗는 고목)
    const trunkLower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 1.48, 3.8, 18),
      kfWoodAncientMat
    );
    trunkLower.position.y = 1.85;
    kfWorldTreeGroup.add(trunkLower);

    const trunkUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.94, 3.6, 16),
      kfWoodAncientMat
    );
    trunkUpper.position.y = 5.25;
    kfWorldTreeGroup.add(trunkUpper);

    // 고목 줄기를 감싸며 하늘로 피어오르는 2줄기 생체발광 황금·민트 빛덩굴
    for (let tv = 0; tv < 2; tv++) {
      const vPts = [];
      for (let vp = 0; vp <= 20; vp++) {
        const u = vp / 20;
        const va = u * Math.PI * 3.2 + tv * Math.PI;
        const vr = (1.38 - u * 0.72);
        vPts.push(new THREE.Vector3(Math.cos(va) * vr, 0.35 + u * 6.4, Math.sin(va) * vr));
      }
      const vMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vPts), 28, 0.045, 7, false),
        tv === 0 ? kfGlowGoldMat : kfGlowMintMat
      );
      kfWorldTreeGroup.add(vMesh);
    }

    // 대지로 유려하게 뻗어 내린 6갈래 곡선 뿌리 & 뿌리 품에 피어난 파스텔 발광 숲버섯 군락
    const mushAmberMat = this._makeSoftMat('#fae69b', {
      emissive: new THREE.Color('#ebb854'),
      emissiveIntensity: 0.32,
      roughness: 0.26
    });
    const mushMintMat = this._makeSoftMat('#b0edd4', {
      emissive: new THREE.Color('#5ec79d'),
      emissiveIntensity: 0.30,
      roughness: 0.26
    });
    for (let rt = 0; rt < 6; rt++) {
      const ra = (rt / 6) * Math.PI * 2 + 0.26;
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ra) * 0.85, 2.05, Math.sin(ra) * 0.85),
        new THREE.Vector3(Math.cos(ra) * 1.95, 0.78, Math.sin(ra) * 1.95),
        new THREE.Vector3(Math.cos(ra + 0.14) * 3.35, 0.08, Math.sin(ra + 0.14) * 3.35)
      ]);
      const rootTube = new THREE.Mesh(
        new THREE.TubeGeometry(rCurve, 16, 0.22, 8, false),
        kfWoodAncientMat
      );
      kfWorldTreeGroup.add(rootTube);

      // 뿌리 곁 발광 요정 버섯 2송이씩
      for (let m = 0; m < 2; m++) {
        const mr = 2.15 + m * 0.65;
        const ma = ra + 0.26 + m * 0.16;
        const mScale = m === 0 ? 0.42 : 0.28;
        const mStem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055 * mScale * 2.2, 0.08 * mScale * 2.2, 0.36 * mScale * 2.2, 8),
          kfPearlPetalMat
        );
        mStem.position.set(Math.cos(ma) * mr, 0.18, Math.sin(ma) * mr);
        kfWorldTreeGroup.add(mStem);

        const mCap = new THREE.Mesh(
          this._geos.coralDome,
          (rt + m) % 2 === 0 ? mushAmberMat : mushMintMat
        );
        mCap.scale.set(mScale, mScale * 0.56, mScale);
        mCap.position.set(Math.cos(ma) * mr, 0.34 * mScale * 2.1, Math.sin(ma) * mr);
        kfWorldTreeGroup.add(mCap);
      }
    }

    // 하늘로 활짝 펼쳐진 6갈래 큰 가지 + 구름처럼 풍성한 다층 에메랄드·비취 수관(Canopy) + 12줄기 발광 바다등나무 꽃줄기!
    const canopyPalette = ['#5ec79d', '#62b890', '#7ddbb6', '#9cd4b5', '#c2f0d5'];
    const canopyMats = canopyPalette.map(hex => this._makeSoftMat(hex, {
      emissive: new THREE.Color(hex),
      emissiveIntensity: 0.24,
      roughness: 0.34,
      transparent: true,
      opacity: 0.92
    }));

    const kfHangingVines = [];
    for (let br = 0; br < 6; br++) {
      const ba = (br / 6) * Math.PI * 2 + 0.18;
      const tipR = 4.05 + (br % 2) * 0.45;
      const tipY = 7.35 + (br % 2) * 0.45;
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ba) * 0.42, 5.95, Math.sin(ba) * 0.42),
        new THREE.Vector3(Math.cos(ba) * 2.15, 6.95, Math.sin(ba) * 2.15),
        new THREE.Vector3(Math.cos(ba) * tipR, tipY, Math.sin(ba) * tipR)
      ]);
      const bMesh = new THREE.Mesh(
        new THREE.TubeGeometry(bCurve, 16, 0.20, 8, false),
        kfWoodAncientMat
      );
      kfWorldTreeGroup.add(bMesh);

      // 가지 끝과 중단을 구름처럼 풍성하게 감싸는 3중 에메랄드 수관 돔 + 수관 위 발광 바다꽃!
      const domeMain = new THREE.Mesh(this._geos.coralDome, canopyMats[br % canopyMats.length]);
      domeMain.scale.set(3.25, 1.52, 3.05);
      domeMain.position.set(Math.cos(ba) * tipR, tipY + 0.05, Math.sin(ba) * tipR);
      kfWorldTreeGroup.add(domeMain);

      const midR = tipR * 0.56;
      const domeInner = new THREE.Mesh(this._geos.coralDome, canopyMats[(br + 1) % canopyMats.length]);
      domeInner.scale.set(2.95, 1.48, 2.85);
      domeInner.position.set(Math.cos(ba + 0.30) * midR, tipY + 0.72, Math.sin(ba + 0.30) * midR);
      kfWorldTreeGroup.add(domeInner);

      const domeBridge = new THREE.Mesh(this._geos.coralDome, canopyMats[(br + 2) % canopyMats.length]);
      domeBridge.scale.set(2.45, 1.26, 2.45);
      domeBridge.position.set(Math.cos(ba + 0.52) * (tipR * 0.82), tipY + 0.34, Math.sin(ba + 0.52) * (tipR * 0.82));
      kfWorldTreeGroup.add(domeBridge);

      const canopyBlossom = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        br % 2 === 0 ? kfGlowGoldMat : kfPearlPetalMat
      );
      canopyBlossom.position.set(Math.cos(ba) * (tipR * 0.86), tipY + 0.88, Math.sin(ba) * (tipR * 0.86));
      kfWorldTreeGroup.add(canopyBlossom);

      // 가지 아래로 주렁주렁 드리워져 물결에 살랑이는 '생체발광 바다등나무 진주 꽃줄기' 2줄기씩 (총 12줄기)
      for (let hv = 0; hv < 2; hv++) {
        const vr = hv === 0 ? tipR * 0.88 : tipR * 0.55;
        const va = ba + (hv === 0 ? -0.12 : 0.22);
        const vinePivot = new THREE.Group();
        vinePivot.position.set(Math.cos(va) * vr, tipY - 0.08, Math.sin(va) * vr);

        const vineLen = hv === 0 ? 3.05 : 2.35;
        const stemGeo = new THREE.CylinderGeometry(0.020, 0.014, vineLen, 6);
        const stemMesh = new THREE.Mesh(stemGeo, kfGlowMintMat);
        stemMesh.position.y = -vineLen * 0.5;
        vinePivot.add(stemMesh);

        for (let bl = 0; bl < 6; bl++) {
          const by = -0.35 - (bl / 5) * (vineLen - 0.42);
          const bSize = 0.155 - bl * 0.016;
          const pearl = new THREE.Mesh(
            new THREE.SphereGeometry(bSize, 10, 8),
            (br + bl + hv) % 2 === 0 ? kfGlowMintMat : kfGlowGoldMat
          );
          pearl.position.set((bl % 2 === 0 ? 0.055 : -0.055), by, 0);
          vinePivot.add(pearl);
        }
        kfWorldTreeGroup.add(vinePivot);
        kfHangingVines.push({ pivot: vinePivot, phase: br * 0.9 + hv * 1.7 });
      }
    }

    // 세계수 정상 중앙을 포근히 덮는 2단 대수관 왕관 구름 돔
    const crownCanopyLower = new THREE.Mesh(this._geos.coralDome, canopyMats[2]);
    crownCanopyLower.scale.set(4.35, 1.78, 4.35);
    crownCanopyLower.position.set(0, 8.25, 0);
    kfWorldTreeGroup.add(crownCanopyLower);

    const crownCanopy = new THREE.Mesh(this._geos.coralDome, canopyMats[4]);
    crownCanopy.scale.set(3.15, 1.48, 3.15);
    crownCanopy.position.set(0, 9.15, 0);
    kfWorldTreeGroup.add(crownCanopy);

    kfGroup.add(kfWorldTreeGroup);

    // 3) 투박한 다면체 바위 대신 부드러운 '벨벳 이끼 언덕 & 에메랄드 바다고사리·발광 버섯 화단' 6곳
    const seaFernMat = this._makeSoftMat('#74e3b8', {
      emissive: new THREE.Color('#2ec4b6'),
      emissiveIntensity: 0.22,
      roughness: 0.42
    });
    const knollMat = this._makeSoftMat('#52b788', {
      emissive: new THREE.Color('#2d6a4f'),
      emissiveIntensity: 0.12,
      roughness: 0.58
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const r = 6.6;
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;

      const knoll = new THREE.Mesh(this._geos.coralDome, knollMat);
      knoll.scale.set(1.75, 0.48, 1.48);
      knoll.position.set(rx, 0.20, rz);
      kfGroup.add(knoll);

      for (let f = 0; f < 6; f++) {
        const fa = (f / 6) * Math.PI * 2 + i * 0.4;
        const frond = new THREE.Mesh(this._geos.coralDome, seaFernMat);
        frond.scale.set(0.76, 0.20, 0.36);
        frond.position.set(rx + Math.cos(fa) * 1.28, 0.30, rz + Math.sin(fa) * 1.18);
        frond.rotation.set(0.28, -fa, 0.16);
        kfGroup.add(frond);
      }

      const miniCap = new THREE.Mesh(this._geos.coralDome, i % 2 === 0 ? mushAmberMat : mushMintMat);
      miniCap.scale.set(0.34, 0.20, 0.34);
      miniCap.position.set(rx, 0.56, rz);
      kfGroup.add(miniCap);

      this.coralRestAnchors.push({
        spotId: 'kelp_forest',
        x: rx,
        y: kfY + 1.8,
        z: rz
      });
    }

    // 4) 공터를 감싸는 4기 '생명의 덩굴 아치문(Living-Vine Archways)' & 흔들리는 이슬방울 종 등불!
    const kfLanternBells = [];
    const archAngles = [Math.PI * 0.5, -0.32, Math.PI + 0.32, -Math.PI * 0.5];
    archAngles.forEach((aa, idx) => {
      const ar = idx === 0 ? 10.2 : 9.4;
      const ax = Math.cos(aa) * ar;
      const az = Math.sin(aa) * ar;
      const archWrap = new THREE.Group();
      archWrap.position.set(ax, 0.16, az);
      archWrap.rotation.y = -aa + Math.PI * 0.5;

      const spanW = idx === 0 ? 2.35 : 1.95;
      const archH = idx === 0 ? 4.45 : 3.85;
      const archPts = [];
      for (let ai = 0; ai <= 16; ai++) {
        const u = ai / 16;
        const ang = u * Math.PI;
        archPts.push(new THREE.Vector3(
          -Math.cos(ang) * spanW,
          Math.sin(ang) * archH,
          Math.sin(u * Math.PI * 2) * 0.14
        ));
      }
      const vineArch = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 24, 0.14, 8, false),
        kfWoodAncientMat
      );
      archWrap.add(vineArch);

      const glowStrand = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 24, 0.042, 6, false),
        idx % 2 === 0 ? kfGlowMintMat : kfGlowGoldMat
      );
      glowStrand.position.y = 0.08;
      archWrap.add(glowStrand);

      // 아치 정수리에 매달린 투명 이슬방울 종(Dewdrop Bell) 등불
      const bellWrap = new THREE.Group();
      bellWrap.position.set(0, archH - 0.42, 0);
      const bellCap = new THREE.Mesh(this._geos.coralDome, kfGlowMintMat);
      bellCap.scale.set(0.34, 0.24, 0.34);
      bellWrap.add(bellCap);
      const bellOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), kfGlowGoldMat);
      bellOrb.position.y = -0.14;
      bellWrap.add(bellOrb);
      archWrap.add(bellWrap);
      kfLanternBells.push({ mesh: bellWrap, baseY: archH - 0.42, phase: idx * 1.4 });

      kfGroup.add(archWrap);
    });

    kfRealm.add(kfGroup);

    // 5) 세계수와 감태 거목 사이로 따스하게 쏟아져 내리는 에메랄드·샴페인골드 햇살 기둥 6줄기!
    const kfShafts = [];
    const kfRayGeo = new THREE.ConeGeometry(4.0, 22.0, 20, 1, true);
    [
      [0.0, -3.8],
      [0.0, 1.2],
      [-4.4, -1.8],
      [4.4, -1.6],
      [-3.2, 4.2],
      [3.4, 3.8]
    ].forEach(([ox, oz], idx) => {
      const rMat = new THREE.MeshBasicMaterial({
        map: shaftTex,
        color: idx < 2 ? 0xfef9c3 : (idx % 2 === 0 ? 0xd8fce8 : 0xe9ffdb),
        transparent: true,
        opacity: idx < 2 ? 0.17 : 0.14,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const rMesh = new THREE.Mesh(kfRayGeo, rMat);
      rMesh.position.set(ox, kfY + 10.8, oz);
      rMesh.rotation.z = idx < 2 ? 0.03 : (0.08 * (idx % 2 === 0 ? 1 : -1));
      kfRealm.add(rMesh);
      kfShafts.push(rMesh);
    });

    // 6) 남쪽 입구 시야 통로를 시원하게 열어 두고 공터를 풍성하게 감싸는 다층 3D 감태 거목 48군락!
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + (i % 3) * 0.09;
      const ringIdx = i % 4;
      const rad = 7.8 + ringIdx * 2.45;
      const kx = Math.cos(a) * rad;
      const kz = Math.sin(a) * rad;
      // 남쪽 정면 입장 시야 회랑(z > 2.2, |x| < 3.1)은 감태가 카메라를 가리지 않도록 비워 둠
      if (kz > 2.2 && Math.abs(kx) < 3.1) continue;
      const ky = this._getRealmGroundHeight('kelp_forest', kx, kz);
      const tallScale = 1.95 + ringIdx * 0.36 + (i % 2) * 0.16;
      this._createWavyKelpCluster(kx, ky, kz, kfRealm, 'kelp_forest', tallScale);
    }

    const kfSporesGeo = new THREE.BufferGeometry();
    const kfPosArr = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * Math.PI * 2 * 6;
      const r = 1.2 + (i % 15) * 1.08;
      kfPosArr[i * 3] = Math.cos(a) * r;
      kfPosArr[i * 3 + 1] = kfY + 0.8 + (i % 16) * 0.96;
      kfPosArr[i * 3 + 2] = Math.sin(a) * r;
    }
    kfSporesGeo.setAttribute('position', new THREE.BufferAttribute(kfPosArr, 3));
    const kfSpores = new THREE.Points(
      kfSporesGeo,
      new THREE.PointsMaterial({
        size: 0.25,
        map: softDotTex,
        color: 0xd8f3dc,
        transparent: true,
        opacity: 0.70,
        depthWrite: false
      })
    );
    kfRealm.add(kfSpores);

    // 7) 공터 전경 중심의 '20잎 자개·비취 대수련(Water-Lily) 치유 성소' & 퍼져 나가는 에메랄드 파문 3중 링!
    const kfSanctuaryLotus = new THREE.Group();
    kfSanctuaryLotus.position.set(0, kfY + 0.44, 1.2);

    const lilyPad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.48, 0.08, 40),
      this._makeSoftMat('#40916c', {
        emissive: new THREE.Color('#2d6a4f'),
        emissiveIntensity: 0.18,
        roughness: 0.36
      })
    );
    kfSanctuaryLotus.add(lilyPad);

    const lilyPadGoldRim = new THREE.Mesh(
      new THREE.TorusGeometry(2.36, 0.032, 8, 56),
      kfGlowGoldMat
    );
    lilyPadGoldRim.rotation.x = Math.PI * 0.5;
    lilyPadGoldRim.position.y = 0.045;
    kfSanctuaryLotus.add(lilyPadGoldRim);

    const kfOuterPetalMat = this._makeSoftMat('#80dec0', {
      emissive: new THREE.Color('#52b788'),
      emissiveIntensity: 0.22,
      roughness: 0.32
    });
    for (let lp = 0; lp < 12; lp++) {
      const lpa = (lp / 12) * Math.PI * 2;
      const lMesh = new THREE.Mesh(this._geos.coralDome, kfOuterPetalMat);
      lMesh.scale.set(1.05, 0.22, 0.46);
      lMesh.position.set(Math.cos(lpa) * 1.18, 0.14, Math.sin(lpa) * 1.18);
      lMesh.rotation.set(0.24, -lpa, 0);
      kfSanctuaryLotus.add(lMesh);
    }
    for (let ip = 0; ip < 8; ip++) {
      const ipa = (ip / 8) * Math.PI * 2 + Math.PI / 8;
      const iMesh = new THREE.Mesh(this._geos.coralDome, kfPearlPetalMat);
      iMesh.scale.set(0.78, 0.26, 0.38);
      iMesh.position.set(Math.cos(ipa) * 0.72, 0.26, Math.sin(ipa) * 0.72);
      iMesh.rotation.set(0.42, -ipa, 0);
      kfSanctuaryLotus.add(iMesh);
    }

    const kfCoreOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 20, 16),
      this._makeSoftMat('#fcf8cf', {
        emissive: new THREE.Color('#f5d96c'),
        emissiveIntensity: 0.44,
        roughness: 0.16
      })
    );
    kfCoreOrb.position.y = 0.48;
    kfSanctuaryLotus.add(kfCoreOrb);

    const kfCoreHalo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.024, 8, 36), kfGlowMintMat);
    kfCoreHalo.rotation.x = Math.PI * 0.5;
    kfCoreHalo.position.y = 0.48;
    kfSanctuaryLotus.add(kfCoreHalo);
    kfRealm.add(kfSanctuaryLotus);

    const kfRippleRings = [];
    for (let kr = 0; kr < 3; kr++) {
      const kRipMat = new THREE.MeshBasicMaterial({
        color: kr % 2 === 0 ? 0xb7f4d8 : 0xfaeca0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -3
      });
      const kRipMesh = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.032, 8, 52), kRipMat);
      kRipMesh.rotation.x = Math.PI * 0.5;
      kRipMesh.position.set(0, kfY + 0.43 + kr * 0.012, 1.2);
      kfRealm.add(kRipMesh);
      kfRippleRings.push({ mesh: kRipMesh, mat: kRipMat, phase: kr / 3 });
    }

    // 8) 숲 공터와 세계수 주위를 유영하는 황금·민트 광륜 숲 정령 보주 16기!
    const kfSpiritOrbs = new THREE.Group();
    for (let si = 0; si < 16; si++) {
      const sa = (si / 16) * Math.PI * 2 + 0.22;
      const sr = 3.4 + (si % 4) * 2.35;
      const sWrap = new THREE.Group();
      sWrap.position.set(Math.cos(sa) * sr, kfY + 2.0 + (si % 5) * 1.45, Math.sin(sa) * sr - 1.2);

      const sOrb = new THREE.Mesh(
        this._geos.coralTipBulb,
        new THREE.MeshBasicMaterial({
          color: si % 2 === 0 ? 0xd8f3dc : 0xfaeca0,
          transparent: true,
          opacity: 0.80
        })
      );
      sOrb.scale.setScalar(1.28);
      sWrap.add(sOrb);

      const sRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.016, 6, 20),
        si % 2 === 0 ? kfGlowMintMat : kfGlowGoldMat
      );
      sRing.rotation.x = Math.PI * 0.35;
      sWrap.add(sRing);

      kfSpiritOrbs.add(sWrap);
    }
    kfRealm.add(kfSpiritOrbs);

    // -------------------------------------------------------------------
    // 4. 🌌 빛의 바다 (Sea of Light) — 「심해 성운 칼데라 & 생체발광 해파리 은하 대성소」 (수심 -29.5m)
    // -------------------------------------------------------------------
    const slRealm = this._createRealmBase('sea_of_light', {
      centerColor: '#132b52',
      midColor: '#0d1e3d',
      rimColor: '#071126',
      causticColor: 0x6ec2f0,
      causticOpacity: 0.18,
      skipRimRocks: true
    });
    const slY = this._getRealmGroundHeight('sea_of_light', 0, 0);
    const slGroup = new THREE.Group();
    slGroup.position.set(0, slY, 0);

    const slObsidianMat = this._makeSoftMat('#13243f', {
      soften: 1.0,
      map: this._liveRockTex,
      roughness: 0.72
    });
    const slSapphireStoneMat = this._makeSoftMat('#1b3760', {
      soften: 1.0,
      map: this._liveRockTex,
      roughness: 0.62
    });
    const slRuneCyanMat = new THREE.MeshBasicMaterial({
      color: 0x7ae8dc,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const slRuneVioletMat = new THREE.MeshBasicMaterial({
      color: 0xc9a3fc,
      transparent: true,
      opacity: 0.68,
      depthWrite: false
    });

    // 1) 3단 심해 흑요석·사파이어 별자리 칼데라 단상 + 발광 성좌 링
    [
      { rTop: 16.2, rBot: 18.0, h: 0.34, y: 0.04, mat: slObsidianMat, ringCol: slRuneVioletMat },
      { rTop: 8.2, rBot: 9.4, h: 0.40, y: 0.26, mat: slSapphireStoneMat, ringCol: slRuneCyanMat },
      { rTop: 3.6, rBot: 4.3, h: 0.46, y: 0.52, mat: slObsidianMat, ringCol: slRuneCyanMat }
    ].forEach((tier, ti) => {
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(tier.rTop, tier.rBot, tier.h, 48),
        tier.mat
      );
      basin.position.y = tier.y;
      slGroup.add(basin);

      const runeRing = new THREE.Mesh(
        new THREE.TorusGeometry(tier.rTop - 0.14, 0.045, 8, 72),
        tier.ringCol
      );
      runeRing.rotation.x = Math.PI * 0.5;
      runeRing.position.y = tier.y + tier.h * 0.5 + 0.015;
      slGroup.add(runeRing);

      if (ti === 1) {
        for (let k = 0; k < 12; k++) {
          const ka = (k / 12) * Math.PI * 2;
          const node = new THREE.Mesh(this._geos.coralTipBulb, k % 2 === 0 ? slRuneCyanMat : slRuneVioletMat);
          node.scale.setScalar(1.35);
          node.position.set(Math.cos(ka) * (tier.rTop - 0.14), tier.y + tier.h * 0.5 + 0.06, Math.sin(ka) * (tier.rTop - 0.14));
          slGroup.add(node);
        }
      }
    });

    // 바닥 성소에서 동심원으로 퍼져 나가는 심해 네뷸라 파문 3겹
    const slRippleRings = [];
    for (let sr = 0; sr < 3; sr++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: sr % 2 === 0 ? 0x7ae8dc : 0x9c7ae8,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.045, 8, 64), rMat);
      rMesh.rotation.x = Math.PI * 0.5;
      rMesh.position.set(0, 0.78 + sr * 0.015, 0);
      slGroup.add(rMesh);
      slRippleRings.push({ mesh: rMesh, mat: rMat, phase: sr / 3 });
    }

    const bioColors = [
      { base: '#49a8d6', em: '#7ae8dc', core: 0xe6fcf9 },
      { base: '#4a7ec9', em: '#7cc2f5', core: 0xe6f4fc },
      { base: '#7d5cc2', em: '#c9a3fc', core: 0xf4edfc },
      { base: '#b55b88', em: '#f294b6', core: 0xfcebf2 }
    ];
    const bioMats = bioColors.map(bc => new THREE.MeshStandardMaterial({
      color: new THREE.Color(bc.base),
      emissive: new THREE.Color(bc.em),
      emissiveIntensity: 0.36,
      roughness: 0.28,
      metalness: 0.06
    }));
    const bioVeilMats = bioColors.map(bc => new THREE.MeshStandardMaterial({
      color: new THREE.Color(bc.base),
      emissive: new THREE.Color(bc.em),
      emissiveIntensity: 0.46,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide
    }));
    const stemDarkMat = this._makeSoftMat('#1a3152', { soften: 1.0, roughness: 0.58 });

    // 2) 다단 레이스 베일 생체발광 버섯산호 군락 24기 (주름 갓 + 상단 크라운 + 발광 아가미 링 + 밑동 자실체)
    const bioMushrooms = [];
    for (let i = 0; i < 24; i++) {
      const ringIdx = i < 8 ? 0 : 1;
      const a = ringIdx === 0
        ? (i / 8) * Math.PI * 2 + 0.18
        : ((i - 8) / 16) * Math.PI * 2 + (i % 2) * 0.14;
      const rad = ringIdx === 0
        ? (5.2 + (i % 2) * 1.45)
        : (10.4 + (i % 3) * 2.15);
      const mx = Math.cos(a) * rad;
      const mz = Math.sin(a) * rad;
      const baseFloorY = rad < 8.6 ? 0.46 : 0.20;
      const mWrap = new THREE.Group();
      mWrap.position.set(mx, baseFloorY, mz);
      const hScale = 1.18 + (i % 4) * 0.38;
      const cIdx = i % bioMats.length;

      const stalk = new THREE.Mesh(this._geos.coralStem, stemDarkMat);
      stalk.scale.set(0.88, hScale * 1.65, 0.88);
      stalk.position.y = 0.38 * hScale;
      mWrap.add(stalk);

      const capGroup = new THREE.Group();
      capGroup.position.y = 0.82 * hScale;
      const capS = 1.15 + (i % 3) * 0.32;

      const mainBell = new THREE.Mesh(this._geos.jellyDome || this._geos.coralDome, bioVeilMats[cIdx]);
      mainBell.scale.set(capS, capS * 0.62, capS);
      capGroup.add(mainBell);

      const upperCrown = new THREE.Mesh(this._geos.coralDome, bioMats[(cIdx + 1) % bioMats.length]);
      upperCrown.scale.set(capS * 0.62, capS * 0.36, capS * 0.62);
      upperCrown.position.y = capS * 0.24;
      capGroup.add(upperCrown);

      const gillGlow = new THREE.Mesh(
        new THREE.TorusGeometry(capS * 0.42, 0.028, 6, 24),
        cIdx % 2 === 0 ? slRuneCyanMat : slRuneVioletMat
      );
      gillGlow.rotation.x = Math.PI * 0.5;
      gillGlow.position.y = -0.04;
      capGroup.add(gillGlow);

      mWrap.add(capGroup);

      // 밑동 미니 발광 버섯 2송이
      for (let sub = 0; sub < 2; sub++) {
        const sa = a + (sub === 0 ? 1.1 : -1.2);
        const miniStalk = new THREE.Mesh(this._geos.coralStem, stemDarkMat);
        miniStalk.scale.set(0.42, 0.55, 0.42);
        miniStalk.position.set(Math.cos(sa) * 0.42, 0.14, Math.sin(sa) * 0.42);
        mWrap.add(miniStalk);
        const miniCap = new THREE.Mesh(this._geos.jellyDome || this._geos.coralDome, bioMats[(cIdx + sub + 1) % bioMats.length]);
        miniCap.scale.set(0.46, 0.32, 0.46);
        miniCap.position.set(Math.cos(sa) * 0.42, 0.32, Math.sin(sa) * 0.42);
        mWrap.add(miniCap);
      }

      slGroup.add(mWrap);
      bioMushrooms.push({ wrap: mWrap, cap: capGroup, baseScale: 1.0, phase: i * 0.55 });
    }

    // 3) 외곽을 병풍처럼 감싸는 18기 대형 심해 성운 프리즘 크리스탈 기둥 회랑 (투박한 바위 대체)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.16;
      const r = 15.6 + (i % 2) * 2.2;
      const cluster = new THREE.Group();
      cluster.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
      cluster.rotation.y = -a;

      const baseRock = new THREE.Mesh(this._geos.rockDodec, slObsidianMat);
      baseRock.scale.set(1.85, 0.85, 1.55);
      cluster.add(baseRock);

      const mainH = 3.4 + (i % 3) * 1.15;
      const mainCry = new THREE.Mesh(this._geos.abyssCrystal, bioMats[i % bioMats.length]);
      mainCry.scale.set(1.12, mainH, 1.12);
      mainCry.position.y = mainH * 0.42;
      mainCry.rotation.set(0.14, 0.3, -0.08);
      cluster.add(mainCry);

      const subCry = new THREE.Mesh(this._geos.abyssCrystal, bioMats[(i + 2) % bioMats.length]);
      subCry.scale.set(0.76, mainH * 0.64, 0.76);
      subCry.position.set(0.55, mainH * 0.26, 0.28);
      subCry.rotation.set(-0.18, 0.8, 0.22);
      cluster.add(subCry);

      slGroup.add(cluster);
    }

    // 4) 심해 성운 오로라 빛장막 커튼 4겹 (부드러운 파스텔 성운 광휘 연출)
    const curtainMats = [0x7ae8dc, 0x7cc2f5, 0xb695f8, 0xf294b6].map((col, idx) => new THREE.MeshBasicMaterial({
      map: shaftTex,
      color: col,
      transparent: true,
      opacity: idx < 2 ? 0.12 : 0.10,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    const curtains = [];
    for (let i = 0; i < 4; i++) {
      const cGeo = new THREE.CylinderGeometry(4.8 + i * 3.2, 6.4 + i * 3.6, 18.0, 36, 1, true);
      const cMesh = new THREE.Mesh(cGeo, curtainMats[i]);
      cMesh.position.y = 9.0;
      slGroup.add(cMesh);
      curtains.push(cMesh);
    }

    // 5) 중앙 「성운 크리스탈 대첨탑 & 12꽃잎 발광 바다나리 대성소」
    const slLotusGroup = new THREE.Group();
    slLotusGroup.position.set(0, 0.76, 0);

    // 12장 이중 발광 바다나리 엽상 꽃잎
    for (let p = 0; p < 12; p++) {
      const pa = (p / 12) * Math.PI * 2;
      const petal = new THREE.Mesh(this._geos.wavyPlateCoral || this._geos.coralDome, bioVeilMats[p % bioVeilMats.length]);
      petal.scale.set(1.55, 1.15, 1.35);
      petal.position.set(Math.cos(pa) * 1.85, 0.24 + (p % 2) * 0.14, Math.sin(pa) * 1.85);
      petal.rotation.set(0.28, -pa, 0);
      slLotusGroup.add(petal);

      if (p % 2 === 0 && this._geos.roseScrollFolia) {
        const innerFolia = new THREE.Mesh(this._geos.roseScrollFolia, bioMats[(p + 1) % bioMats.length]);
        innerFolia.scale.set(1.18, 1.25, 1.18);
        innerFolia.position.set(Math.cos(pa + 0.26) * 1.05, 0.42, Math.sin(pa + 0.26) * 1.05);
        innerFolia.rotation.y = -pa;
        slLotusGroup.add(innerFolia);
      }
    }

    // 중앙 비대칭 7기 성운 수정 첨탑 크라운
    const spireSpecs = [
      [0, 0, 1.18, 3.85, 0, 0, 0],
      [0.62, 0.36, 0.78, 2.55, 0.18, -0.14, 1],
      [-0.58, 0.42, 0.74, 2.35, -0.16, 0.18, 2],
      [0.48, -0.56, 0.72, 2.20, -0.20, -0.12, 3],
      [-0.52, -0.48, 0.68, 2.05, 0.15, 0.20, 0],
      [0.92, -0.08, 0.54, 1.55, 0.26, -0.24, 2],
      [-0.88, 0.05, 0.52, 1.48, -0.24, 0.26, 1]
    ];
    spireSpecs.forEach(([sx, sz, sr, sh, rx, rz, ci]) => {
      const sp = new THREE.Mesh(this._geos.abyssCrystal, bioVeilMats[ci]);
      sp.scale.set(sr, sh, sr);
      sp.position.set(sx, sh * 0.44, sz);
      sp.rotation.set(rx, ci * 0.8, rz);
      slLotusGroup.add(sp);
    });

    const slLotusCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 2),
      new THREE.MeshBasicMaterial({ color: 0xe6fcf9, transparent: true, opacity: 0.92 })
    );
    slLotusCore.position.y = 4.35;
    slLotusGroup.add(slLotusCore);

    const slCoreHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.036, 8, 48),
      slRuneCyanMat
    );
    slCoreHalo.rotation.set(Math.PI * 0.36, 0.4, 0);
    slCoreHalo.position.y = 4.35;
    slLotusGroup.add(slCoreHalo);

    slGroup.add(slLotusGroup);

    // 6) 입장 시야 정면 높이(y = 4.6 ~ 8.2m)에서 유려하게 교차 회전하는 삼중 오로라 성운 링
    const slAuroraRings = [];
    [
      { r: 7.4, tube: 0.09, col: 0x7ae8dc, tiltX: 0.28, tiltZ: -0.18, y: 4.8 },
      { r: 10.8, tube: 0.11, col: 0x7cc2f5, tiltX: -0.22, tiltZ: 0.24, y: 6.4 },
      { r: 13.8, tube: 0.09, col: 0xc9a3fc, tiltX: 0.16, tiltZ: 0.19, y: 8.1 }
    ].forEach(rc => {
      const rMat = new THREE.MeshBasicMaterial({
        color: rc.col,
        transparent: true,
        opacity: 0.40,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(rc.r, rc.tube, 12, 84), rMat);
      rMesh.rotation.set(Math.PI * 0.5 + rc.tiltX, 0, rc.tiltZ);
      rMesh.position.y = rc.y;
      slGroup.add(rMesh);
      slAuroraRings.push({ mesh: rMesh, mat: rMat, baseTiltZ: rc.tiltZ });
    });

    slRealm.add(slGroup);

    // 7) 480개 5색 버텍스 컬러 생체발광 은하 플랑크톤 (부드러운 파스텔 오로라 별빛)
    const slFireflyCount = 480;
    const slFireflyGeo = new THREE.BufferGeometry();
    const slFireflyPos = new Float32Array(slFireflyCount * 3);
    const slFireflyCol = new Float32Array(slFireflyCount * 3);
    const ffPalette = [
      new THREE.Color('#80ede0'),
      new THREE.Color('#84c8f7'),
      new THREE.Color('#cca8fc'),
      new THREE.Color('#f7a1bd'),
      new THREE.Color('#fae896')
    ];
    for (let i = 0; i < slFireflyCount; i++) {
      const a = (i / slFireflyCount) * Math.PI * 2 * 9 + (i % 7) * 0.4;
      const r = 1.4 + ((i * 37) % 165) * 0.105;
      slFireflyPos[i * 3] = Math.cos(a) * r;
      slFireflyPos[i * 3 + 1] = slY + 0.7 + ((i * 29) % 120) * 0.095;
      slFireflyPos[i * 3 + 2] = Math.sin(a) * r;
      const fc = ffPalette[i % ffPalette.length];
      slFireflyCol[i * 3] = fc.r;
      slFireflyCol[i * 3 + 1] = fc.g;
      slFireflyCol[i * 3 + 2] = fc.b;
    }
    slFireflyGeo.setAttribute('position', new THREE.BufferAttribute(slFireflyPos, 3));
    slFireflyGeo.setAttribute('color', new THREE.BufferAttribute(slFireflyCol, 3));
    const slFireflyMat = new THREE.PointsMaterial({
      size: 0.44,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const slFireflies = new THREE.Points(slFireflyGeo, slFireflyMat);
    slRealm.add(slFireflies);

    // 8) 중층을 유영하는 「8대 대형 생체발광 여왕 해파리 등불」 (12꽃잎 갓 + 발광 성운 핵 + 6가닥 레이스 구완 & 진주 실촉수)
    const slStarLanterns = new THREE.Group();
    const slJellyBells = [];
    const tentacleCordMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    });
    for (let li = 0; li < 8; li++) {
      const la = (li / 8) * Math.PI * 2 + 0.24;
      const lr = 5.4 + (li % 3) * 3.1;
      const baseY = slY + 3.2 + (li % 4) * 1.15;
      const cIdx = li % bioColors.length;
      const bellScale = 1.24 + (li % 3) * 0.22;

      const jellyWrap = new THREE.Group();
      jellyWrap.position.set(Math.cos(la) * lr, baseY, Math.sin(la) * lr);

      const bellPivot = new THREE.Group();
      const outerBell = new THREE.Mesh(this._geos.jellyDome || this._geos.coralDome, bioVeilMats[cIdx]);
      outerBell.scale.set(bellScale, bellScale * 0.78, bellScale);
      bellPivot.add(outerBell);

      const innerCore = new THREE.Mesh(
        this._geos.coralTipBulb,
        new THREE.MeshBasicMaterial({ color: bioColors[cIdx].core, transparent: true, opacity: 0.92 })
      );
      innerCore.scale.setScalar(bellScale * 1.35);
      innerCore.position.y = 0.08 * bellScale;
      bellPivot.add(innerCore);

      const rimHalo = new THREE.Mesh(
        new THREE.TorusGeometry(bellScale * 0.56, 0.022, 6, 28),
        cIdx % 2 === 0 ? slRuneCyanMat : slRuneVioletMat
      );
      rimHalo.rotation.x = Math.PI * 0.5;
      rimHalo.position.y = -0.04 * bellScale;
      bellPivot.add(rimHalo);
      jellyWrap.add(bellPivot);

      // 하늘거리는 6가닥 레이스 구완 + 발광 실촉수
      const tentGroup = new THREE.Group();
      for (let ti = 0; ti < 6; ti++) {
        const ta = (ti / 6) * Math.PI * 2;
        const tr = bellScale * 0.30;
        if (this._geos.wakameFrond) {
          const armScaleY = (0.88 + (ti % 2) * 0.24) * bellScale;
          const oralArm = new THREE.Mesh(this._geos.wakameFrond, bioVeilMats[(cIdx + (ti % 2)) % bioVeilMats.length]);
          oralArm.scale.set(0.38 * bellScale, armScaleY, 0.38 * bellScale);
          oralArm.position.set(Math.cos(ta) * tr * 0.62, -0.58 * armScaleY, Math.sin(ta) * tr * 0.62);
          oralArm.rotation.set(Math.PI, ta, 0.08);
          tentGroup.add(oralArm);
        }
        const cordLen = (1.35 + (ti % 3) * 0.38) * bellScale;
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, cordLen, 5), tentacleCordMat);
        cord.position.set(Math.cos(ta + 0.25) * tr * 1.25, -cordLen * 0.5, Math.sin(ta + 0.25) * tr * 1.25);
        tentGroup.add(cord);

        const tipGem = new THREE.Mesh(
          this._geos.coralTipBulb,
          new THREE.MeshBasicMaterial({ color: bioColors[cIdx].core, transparent: true, opacity: 0.90 })
        );
        tipGem.scale.setScalar(0.52);
        tipGem.position.set(Math.cos(ta + 0.25) * tr * 1.25, -cordLen, Math.sin(ta + 0.25) * tr * 1.25);
        tentGroup.add(tipGem);
      }
      jellyWrap.add(tentGroup);

      slStarLanterns.add(jellyWrap);
      slJellyBells.push({ wrap: jellyWrap, bellPivot, tentGroup, baseY, phase: li * 0.85 });
    }
    slRealm.add(slStarLanterns);

    // 9) 280개 이중 나선 은하 성운 입자 띠
    const slSpiralCount = 280;
    const slSpiralGeo = new THREE.BufferGeometry();
    const slSpiralPos = new Float32Array(slSpiralCount * 3);
    const slSpiralCol = new Float32Array(slSpiralCount * 3);
    for (let i = 0; i < slSpiralCount; i++) {
      const arm = i % 2;
      const t = i / slSpiralCount;
      const ang = t * Math.PI * 5.6 + arm * Math.PI;
      const rad = 1.8 + t * 14.8;
      slSpiralPos[i * 3] = Math.cos(ang) * rad;
      slSpiralPos[i * 3 + 1] = slY + 3.6 + Math.sin(t * Math.PI * 3.0) * 1.9;
      slSpiralPos[i * 3 + 2] = Math.sin(ang) * rad;
      const sc = ffPalette[(i + 1) % ffPalette.length];
      slSpiralCol[i * 3] = sc.r;
      slSpiralCol[i * 3 + 1] = sc.g;
      slSpiralCol[i * 3 + 2] = sc.b;
    }
    slSpiralGeo.setAttribute('position', new THREE.BufferAttribute(slSpiralPos, 3));
    slSpiralGeo.setAttribute('color', new THREE.BufferAttribute(slSpiralCol, 3));
    const slSpiralGalaxy = new THREE.Points(
      slSpiralGeo,
      new THREE.PointsMaterial({
        size: 0.36,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    slRealm.add(slSpiralGalaxy);

    this.seaOfLightState = {
      x: 0,
      y: slY,
      z: 0,
      glowFactor: 0.78,
      bioMats,
      bioMushrooms,
      curtains,
      curtainMats,
      fireflies: slFireflies,
      fireflyMat: slFireflyMat,
      cgPollen,
      cgShafts,
      cgPearlOrb,
      cgHaloGroup,
      cgHaloRings: haloRings,
      cgRippleRings,
      cgDewStrands,
      cgFloatingIsles,
      cgFountainBubbles,
      caveBeamOuterMat,
      caveBeamCoreMat,
      caveFloorGlowMat,
      bcRippleRings,
      bcLanternGroup,
      bcMistPoints,
      bcAstrolabeGroup,
      bcCrownHalo,
      bcFountainBubbles,
      astroRing1,
      astroRing2,
      astroRing3,
      kfSpores,
      kfShafts,
      kfSanctuaryLotus,
      kfSpiritOrbs,
      kfWorldTreeGroup,
      kfHangingVines,
      kfLanternBells,
      kfRippleRings,
      slLotusGroup,
      slLotusCore,
      slAuroraRings,
      slStarLanterns,
      slJellyBells,
      slRippleRings,
      slSpiralGalaxy
    };

    this.secretSpots = [
      {
        id: 'coral_garden',
        spaceId: 'coral_garden',
        isSeparateSpace: true,
        icon: '🌸',
        title: '산호 정원',
        shortDesc: '윤슬이 내리는 파스텔 산호 꽃나무와 진주 대왕조개, 초록 해초 리본이 어우러진 화원 (수심 20m)',
        desc: '맑은 에메랄드 모래와 진주 테라스 위로 화사한 파스텔 산호 꽃나무와 연분홍 진주 대왕조개가 반짝이고, 초록 해초 리본을 드리운 파스텔 산호 공중 화원이 떠다니는 수심 20m 바닷속 꽃정원이에요.',
        featuredSpecies: '진주빛 백설 흰동가리 · 분홍 벚꽃 돌고래 · 황금 태양 개복치',
        x: 0,
        y: cgY,
        z: 0,
        radius: 23.0,
        entryPos: { x: 0.0, y: cgY + 4.4, z: 10.2, lookX: 0.0, lookZ: -2.0 }
      },
      {
        id: 'blue_cave',
        spaceId: 'blue_cave',
        isSeparateSpace: true,
        icon: '🏛️',
        title: '달빛 수정 신전',
        shortDesc: '나선 빛기둥 열주와 크리스탈 궁륭, 초승달 천구의가 빛나는 수중 신전 (수심 24m)',
        desc: '나선 빛덩굴이 감싸는 열두 백옥 열주와 크리스탈 궁륭 돔 아래, 초승달 삼중 천구의와 사방 달빛 수정 분수가 반짝이는 수심 24m 수중 신전이에요. 달빛 환영 아치문을 지나 방문자들과 담소를 나누어 보세요.',
        featuredSpecies: '달빛 신전 수정 문어 · 달빛 유리 나비고기 · 별모래 무지개 일각고래',
        x: 0,
        y: bcY,
        z: 0,
        radius: 23.0,
        entryPos: { x: 0.0, y: bcY + 4.2, z: 9.8, lookX: 0.0, lookZ: 0.0 }
      },
      {
        id: 'kelp_forest',
        spaceId: 'kelp_forest',
        isSeparateSpace: true,
        icon: '🌿',
        title: '해초 숲',
        shortDesc: '천년 수중 세계수와 비취 수련 성소, 감태 거목이 숨 쉬는 숲 (수심 23m)',
        desc: '햇살 스미는 비취 이끼 공터 위로 천년 수중 세계수와 자개 수련 성소가 빛나고, 다층 입체 감태 거목이 하늘로 뻗어 오른 수심 23m 치유의 숲이에요. 잔잔한 셀틱 하프 선율 속에서 거북이·해룡과 함께 쉬어가 보세요.',
        featuredSpecies: '전설의 알비노 바다거북 · 에메랄드 잎사귀 해룡 · 푸른바다거북',
        x: 0,
        y: kfY,
        z: 0,
        radius: 23.0,
        entryPos: { x: 0.0, y: kfY + 4.6, z: 9.8, lookX: 0.0, lookZ: -2.5 }
      },
      {
        id: 'sea_of_light',
        spaceId: 'sea_of_light',
        isSeparateSpace: true,
        icon: '🌌',
        title: '빛의 바다',
        shortDesc: '성운 수정 대첨탑과 발광 여왕 해파리 등불, 삼중 오로라가 수놓는 심해 성운 (수심 30m)',
        desc: '수심 30m 흑요석 칼데라 위로 성운 수정 대첨탑과 삼중 오로라 고리가 교차하고, 레이스 촉수를 드리운 대형 발광 해파리 등불과 은하 플랑크톤이 깨어나는 심해 성운 대성소예요.',
        featuredSpecies: '전설의 무지개 수호고래 · 심해 유령 여왕해파리 · 은하수 별빛 돌고래 · 오로라 황제 만타',
        x: 0,
        y: slY,
        z: 0,
        radius: 23.5,
        nightOnlyGlow: true,
        entryPos: { x: 0.0, y: slY + 5.6, z: 10.6, lookX: 0.0, lookZ: -1.5 }
      }
    ];
  }

  getSecretSpotAt(x, z) {
    if (!this.secretSpots || this.secretSpots.length === 0) return null;
    if (!this.activeSpace || this.activeSpace === 'public' || this.activeSpace === 'my_sanctuary') {
      return null;
    }
    for (let i = 0; i < this.secretSpots.length; i++) {
      if (this.secretSpots[i].id === this.activeSpace) {
        return this.secretSpots[i];
      }
    }
    return null;
  }

  _updateSecretSpots(dt) {
    const st = this.seaOfLightState;
    if (!st) return;

    if (this.activeSpace === 'coral_garden') {
      if (st.cgPollen) {
        st.cgPollen.visible = true;
        st.cgPollen.rotation.y = this.time * 0.065;
        st.cgPollen.position.y = Math.sin(this.time * 0.9) * 0.28;
      }
      if (st.cgPearlOrb) {
        st.cgPearlOrb.position.y = 1.34 + Math.sin(this.time * 1.65) * 0.10;
        st.cgPearlOrb.rotation.y = this.time * 0.45;
      }
      if (st.cgHaloGroup) {
        st.cgHaloGroup.position.y = this.secretSpots[0].y + 3.65 + Math.sin(this.time * 1.05) * 0.16;
        if (st.cgHaloRings) {
          for (let i = 0; i < st.cgHaloRings.length; i++) {
            const dir = i % 2 === 0 ? 1 : -1;
            st.cgHaloRings[i].rotation.y = this.time * (0.18 + i * 0.05) * dir;
          }
        }
      }
      if (st.cgRippleRings) {
        for (let i = 0; i < st.cgRippleRings.length; i++) {
          const rr = st.cgRippleRings[i];
          const cyc = (this.time * 0.26 + rr.phase) % 1.0;
          const sc = 0.85 + cyc * 3.15;
          rr.mesh.scale.set(sc, sc, 1);
          rr.mat.opacity = (1.0 - cyc) * 0.40;
        }
      }
      if (st.cgDewStrands) {
        for (let i = 0; i < st.cgDewStrands.length; i++) {
          const ds = st.cgDewStrands[i];
          ds.pivot.rotation.z = Math.sin(this.time * 1.25 + ds.phase) * 0.085;
          ds.pivot.rotation.x = Math.cos(this.time * 0.95 + ds.phase) * 0.060;
        }
      }
      if (st.cgFloatingIsles) {
        for (let i = 0; i < st.cgFloatingIsles.length; i++) {
          const fi = st.cgFloatingIsles[i];
          fi.group.position.y = fi.baseY + Math.sin(this.time * 0.95 + fi.phase) * 0.28;
          fi.group.rotation.y = Math.sin(this.time * 0.35 + fi.phase) * 0.08;
        }
      }
      if (st.cgFountainBubbles) {
        for (let i = 0; i < st.cgFountainBubbles.length; i++) {
          const fb = st.cgFountainBubbles[i];
          const cyc = (this.time * 0.36 + fb.phase) % 1.0;
          fb.mesh.position.y = fb.baseY + cyc * 2.55;
          fb.mesh.position.x = fb.baseX + Math.sin(this.time * 2.1 + i) * 0.09;
          fb.mesh.position.z = fb.baseZ + Math.cos(this.time * 1.9 + i) * 0.09;
          fb.mesh.scale.setScalar(1.05 - cyc * 0.48);
        }
      }
      if (st.cgShafts) {
        for (let i = 0; i < st.cgShafts.length; i++) {
          st.cgShafts[i].visible = true;
          st.cgShafts[i].material.opacity = (i === 0 ? 0.20 : 0.14) + Math.sin(this.time * 1.2 + i) * 0.025;
        }
      }
    } else if (this.activeSpace === 'blue_cave') {
      if (st.caveBeamOuterMat && st.caveBeamCoreMat && st.caveFloorGlowMat) {
        const pulse = Math.sin(this.time * 1.4) * 0.03;
        const nightFactor = this.currentMoodId === 'moonlight' ? 0.88 : 1.0;
        st.caveBeamOuterMat.opacity = (0.21 + pulse) * nightFactor;
        st.caveBeamCoreMat.opacity = (0.25 + pulse) * nightFactor;
        st.caveFloorGlowMat.opacity = (0.38 + pulse * 1.4) * nightFactor;
      }
      if (st.bcRippleRings) {
        for (let i = 0; i < st.bcRippleRings.length; i++) {
          const rr = st.bcRippleRings[i];
          const cyc = (this.time * 0.28 + rr.phase) % 1.0;
          const sc = 0.55 + cyc * 3.2;
          rr.mesh.scale.set(sc, sc, 1);
          rr.mat.opacity = (1.0 - cyc) * 0.42;
        }
      }
      if (st.bcLanternGroup) {
        st.bcLanternGroup.rotation.y = this.time * 0.10;
        st.bcLanternGroup.position.y = Math.sin(this.time * 1.15) * 0.22;
      }
      if (st.bcCrownHalo) {
        st.bcCrownHalo.rotation.y = -this.time * 0.14;
      }
      if (st.bcFountainBubbles) {
        for (let i = 0; i < st.bcFountainBubbles.length; i++) {
          const fb = st.bcFountainBubbles[i];
          const cyc = (this.time * 0.34 + fb.phase) % 1.0;
          fb.mesh.position.y = fb.baseY + cyc * 2.45;
          fb.mesh.position.x = fb.baseX + Math.sin(this.time * 2.0 + i) * 0.08;
          fb.mesh.position.z = fb.baseZ + Math.cos(this.time * 1.8 + i) * 0.08;
          fb.mesh.scale.setScalar(1.0 - cyc * 0.45);
        }
      }
      if (st.bcAstrolabeGroup) {
        st.bcAstrolabeGroup.position.y = 4.45 + Math.sin(this.time * 1.1) * 0.18;
        st.bcAstrolabeGroup.rotation.y = this.time * 0.24;
        if (st.astroRing1) st.astroRing1.rotation.x = this.time * 0.35;
        if (st.astroRing2) st.astroRing2.rotation.y = -this.time * 0.42;
        if (st.astroRing3) st.astroRing3.rotation.z = this.time * 0.30;
      }
      if (st.bcMistPoints) {
        st.bcMistPoints.rotation.y = this.time * 0.06;
        st.bcMistPoints.position.y = Math.sin(this.time * 0.85) * 0.24;
      }
    } else if (this.activeSpace === 'kelp_forest') {
      if (st.kfSpores) {
        st.kfSpores.visible = true;
        st.kfSpores.position.y = Math.cos(this.time * 0.8) * 0.28;
      }
      if (st.kfSanctuaryLotus) {
        st.kfSanctuaryLotus.rotation.y = this.time * 0.14;
      }
      if (st.kfHangingVines) {
        for (let i = 0; i < st.kfHangingVines.length; i++) {
          const hv = st.kfHangingVines[i];
          hv.pivot.rotation.z = Math.sin(this.time * 1.25 + hv.phase) * 0.085;
          hv.pivot.rotation.x = Math.cos(this.time * 0.95 + hv.phase) * 0.055;
        }
      }
      if (st.kfLanternBells) {
        for (let i = 0; i < st.kfLanternBells.length; i++) {
          const lb = st.kfLanternBells[i];
          lb.mesh.position.y = lb.baseY + Math.sin(this.time * 1.5 + lb.phase) * 0.10;
        }
      }
      if (st.kfRippleRings) {
        for (let i = 0; i < st.kfRippleRings.length; i++) {
          const kr = st.kfRippleRings[i];
          const cyc = (this.time * 0.25 + kr.phase) % 1.0;
          const sc = 0.72 + cyc * 2.8;
          kr.mesh.scale.set(sc, sc, 1);
          kr.mat.opacity = (1.0 - cyc) * 0.38;
        }
      }
      if (st.kfSpiritOrbs) {
        st.kfSpiritOrbs.rotation.y = -this.time * 0.09;
        st.kfSpiritOrbs.position.y = Math.sin(this.time * 1.05) * 0.30;
      }
      if (st.kfShafts) {
        for (let i = 0; i < st.kfShafts.length; i++) {
          st.kfShafts[i].visible = true;
          st.kfShafts[i].material.opacity = (i < 2 ? 0.16 : 0.13) + Math.sin(this.time * 1.1 + i * 1.3) * 0.025;
        }
      }
    } else if (this.activeSpace === 'sea_of_light') {
      const isNight = this.currentMoodId === 'moonlight';
      const targetGlow = isNight ? 1.0 : (this.currentMoodId === 'sunset' ? 0.88 : 0.76);
      st.glowFactor += (targetGlow - st.glowFactor) * Math.min(1, dt * 2.5);
      const gf = st.glowFactor;

      for (let i = 0; i < st.bioMats.length; i++) {
        st.bioMats[i].emissiveIntensity = 0.28 + gf * (0.52 + Math.sin(this.time * 2.0 + i) * 0.08);
      }
      for (let i = 0; i < st.bioMushrooms.length; i++) {
        const bm = st.bioMushrooms[i];
        const breathe = 1.0 + Math.sin(this.time * 2.1 + bm.phase) * (0.04 + gf * 0.05);
        bm.cap.scale.set(bm.baseScale * breathe, bm.baseScale / Math.sqrt(breathe), bm.baseScale * breathe);
      }
      if (st.fireflies && st.fireflyMat) {
        st.fireflies.visible = true;
        st.fireflyMat.opacity = 0.45 + gf * 0.50;
        st.fireflyMat.size = 0.34 + gf * 0.16;
        st.fireflies.rotation.y = this.time * 0.045;
        st.fireflies.position.y = Math.sin(this.time * 0.85) * 0.40;
      }
      for (let i = 0; i < st.curtains.length; i++) {
        const cMesh = st.curtains[i];
        cMesh.visible = true;
        cMesh.rotation.y = this.time * (0.055 + i * 0.025) * (i % 2 === 0 ? 1 : -1);
        st.curtainMats[i].opacity = 0.08 + gf * 0.14 + Math.sin(this.time * 1.4 + i) * 0.02;
      }
      if (st.slLotusGroup) {
        st.slLotusGroup.rotation.y = this.time * 0.10;
        if (st.slLotusCore) {
          st.slLotusCore.position.y = 4.35 + Math.sin(this.time * 1.8) * 0.14;
          st.slLotusCore.rotation.y = -this.time * 0.6;
        }
      }
      if (st.slRippleRings) {
        for (let i = 0; i < st.slRippleRings.length; i++) {
          const rr = st.slRippleRings[i];
          const cyc = (this.time * 0.24 + rr.phase) % 1.0;
          const sc = 0.8 + cyc * 4.2;
          rr.mesh.scale.set(sc, sc, 1);
          rr.mat.opacity = (1.0 - cyc) * (0.28 + gf * 0.22);
        }
      }
      if (st.slStarLanterns) {
        st.slStarLanterns.rotation.y = -this.time * 0.055;
      }
      if (st.slJellyBells) {
        for (let i = 0; i < st.slJellyBells.length; i++) {
          const jb = st.slJellyBells[i];
          const pulse = Math.sin(this.time * 2.2 + jb.phase);
          jb.wrap.position.y = jb.baseY + Math.sin(this.time * 1.1 + jb.phase) * 0.34;
          jb.bellPivot.scale.set(1.0 + pulse * 0.08, 1.0 - pulse * 0.10, 1.0 + pulse * 0.08);
          jb.tentGroup.rotation.z = Math.sin(this.time * 1.6 + jb.phase) * 0.09;
        }
      }
      if (st.slSpiralGalaxy) {
        st.slSpiralGalaxy.rotation.y = this.time * 0.075;
      }
      if (st.slAuroraRings) {
        for (let i = 0; i < st.slAuroraRings.length; i++) {
          const ar = st.slAuroraRings[i];
          const dir = i % 2 === 0 ? 1 : -1;
          ar.mesh.rotation.y = this.time * (0.14 + i * 0.04) * dir;
          ar.mesh.rotation.z = (ar.baseTiltZ || 0) + Math.sin(this.time * 0.45 + i) * 0.08;
          ar.mat.opacity = 0.24 + gf * 0.32 + Math.sin(this.time * 1.3 + i) * 0.05;
        }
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
      BU.compactStaticGroup(this.iceberg.group, {
        minBatchSize: 2,
        freezeStatic: true,
        skipSubtreeSet: iceSkip
      });
    }

    // 4. 수중 온천 스파 정적 건축물(24석 스툴·석등·퍼걸러·암석 정원) 병합 + 동결
    if (this.hotSpring && this.hotSpring.group) {
      const hs = this.hotSpring;
      const hsSkip = new Set();
      if (hs.hitMesh) hsSkip.add(hs.hitMesh);
      if (hs.selectedSeatRing) hsSkip.add(hs.selectedSeatRing);
      if (hs.poolDisk) hsSkip.add(hs.poolDisk);
      if (hs.spaMistVeil) hsSkip.add(hs.spaMistVeil);
      if (hs.auroraHalo) hsSkip.add(hs.auroraHalo);
      if (hs.coreGem) hsSkip.add(hs.coreGem);
      if (hs.warmLight) hsSkip.add(hs.warmLight);
      if (hs.seatHitMeshes) hs.seatHitMeshes.forEach(m => hsSkip.add(m));
      if (hs.spaRipples) hs.spaRipples.forEach(r => { if (r && r.mesh) hsSkip.add(r.mesh); });
      if (hs.floatingLotuses) hs.floatingLotuses.forEach(l => { if (l && l.mesh) hsSkip.add(l.mesh); });
      BU.compactStaticGroup(hs.group, {
        minBatchSize: 2,
        freezeStatic: true,
        skipSubtreeSet: hsSkip
      });
    }

    // 5. 나만의 해변 아지트(기본 지형·식생 + 단계별 확장 그룹) 정적 병합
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

    // 6. 4대 수중 비밀 명소(산호 정원 · 달빛 수정 신전 · 해초 숲 · 빛의 바다) 정적 건축·산호·암반 병합!
    if (this.realmGroups && this.seaOfLightState) {
      const st = this.seaOfLightState;
      const realmSkip = new Set();
      [
        st.cgPollen, st.cgPearlOrb, st.cgHaloGroup,
        st.bcLanternGroup, st.bcMistPoints, st.bcAstrolabeGroup, st.bcCrownHalo,
        st.astroRing1, st.astroRing2, st.astroRing3,
        st.kfSpores, st.kfSanctuaryLotus, st.kfSpiritOrbs,
        st.fireflies, st.slLotusGroup, st.slStarLanterns, st.slSpiralGalaxy
      ].forEach(n => { if (n) realmSkip.add(n); });
      if (st.cgShafts) st.cgShafts.forEach(m => realmSkip.add(m));
      if (st.cgRippleRings) st.cgRippleRings.forEach(r => { if (r && r.mesh) realmSkip.add(r.mesh); });
      if (st.cgDewStrands) st.cgDewStrands.forEach(d => { if (d && d.pivot) realmSkip.add(d.pivot); });
      if (st.cgFloatingIsles) st.cgFloatingIsles.forEach(fi => { if (fi && fi.group) realmSkip.add(fi.group); });
      if (st.cgFountainBubbles) st.cgFountainBubbles.forEach(b => { if (b && b.mesh) realmSkip.add(b.mesh); });
      if (st.kfShafts) st.kfShafts.forEach(m => realmSkip.add(m));
      if (st.curtains) st.curtains.forEach(m => realmSkip.add(m));
      if (st.bcRippleRings) st.bcRippleRings.forEach(r => { if (r && r.mesh) realmSkip.add(r.mesh); });
      if (st.bcFountainBubbles) st.bcFountainBubbles.forEach(b => { if (b && b.mesh) realmSkip.add(b.mesh); });
      if (st.kfHangingVines) st.kfHangingVines.forEach(v => { if (v && v.pivot) realmSkip.add(v.pivot); });
      if (st.kfLanternBells) st.kfLanternBells.forEach(b => { if (b && b.mesh) realmSkip.add(b.mesh); });
      if (st.kfRippleRings) st.kfRippleRings.forEach(r => { if (r && r.mesh) realmSkip.add(r.mesh); });
      if (st.slAuroraRings) st.slAuroraRings.forEach(r => { if (r && r.mesh) realmSkip.add(r.mesh); });
      if (st.slRippleRings) st.slRippleRings.forEach(r => { if (r && r.mesh) realmSkip.add(r.mesh); });
      if (st.bioMushrooms) st.bioMushrooms.forEach(bm => { if (bm && bm.cap) realmSkip.add(bm.cap); });
      if (this.seaweeds) {
        for (let i = 0; i < this.seaweeds.length; i++) {
          const sw = this.seaweeds[i];
          if (sw && sw.root) realmSkip.add(sw.root);
          if (sw && sw.group) realmSkip.add(sw.group);
        }
      }
      if (this.kelpRibbons) {
        for (let i = 0; i < this.kelpRibbons.length; i++) {
          const kp = this.kelpRibbons[i];
          if (kp && kp.root) realmSkip.add(kp.root);
          if (kp && kp.stalks) {
            kp.stalks.forEach(stk => { if (stk && stk.seg1) realmSkip.add(stk.seg1); });
          }
        }
      }
      if (this.treasureNodes) {
        for (let i = 0; i < this.treasureNodes.length; i++) {
          const tn = this.treasureNodes[i];
          if (tn && tn.group) realmSkip.add(tn.group);
        }
      }
      ['coral_garden', 'blue_cave', 'kelp_forest', 'sea_of_light'].forEach(realmId => {
        const rg = this.realmGroups[realmId];
        if (rg) {
          BU.compactStaticGroup(rg, {
            minBatchSize: 2,
            freezeStatic: false,
            skipSubtreeSet: realmSkip
          });
        }
      });
    }
  }
}

window.Game.IslandOceanWorld = IslandOceanWorld;
