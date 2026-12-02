window.Game = window.Game || {};

const ABYSS_NATIVE_SPECIES = new Set([
  'phantom_queen_jelly',
  'combjelly',
  'coelacanth',
  'vampiresquid',
  'dumbooctopus',
  'barreleye',
  'angler',
  'clione'
]);
window.Game.ABYSS_NATIVE_SPECIES = ABYSS_NATIVE_SPECIES;
window.Game.isAbyssNativeSpecies = function (speciesId) {
  if (!speciesId || typeof speciesId !== 'string') return false;
  const resolved = typeof window.Game.resolveSpeciesId === 'function'
    ? window.Game.resolveSpeciesId(speciesId)
    : speciesId;
  return ABYSS_NATIVE_SPECIES.has(resolved);
};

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
  const isPow2 = (width & (width - 1)) === 0 && (height & (height - 1)) === 0;
  const useMipmaps = isPow2 && (opts.repeat === true || opts.mipmaps === true) && opts.mipmaps !== false;
  let tex = null;
  if (T.DataTexture && ctx.getImageData) {
    try {
      const img = ctx.getImageData(0, 0, width, height);
      const bytes = new Uint8Array(img.data.length);
      bytes.set(img.data);
      tex = new T.DataTexture(bytes, width, height);
      tex.flipY = true;
    } catch (e) { tex = null; }
  }
  if (!tex) tex = new T.CanvasTexture(c);
  if (useMipmaps) {
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter || T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.anisotropy = 4;
  } else {
    tex.generateMipmaps = false;
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
  }
  if (opts.repeat && T.RepeatWrapping) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  if (opts.isSRGB !== false) window.Game.setSRGB(tex);
  tex.needsUpdate = true;
  return tex;
};

const AFFINITY_RULES = {
  petGain: 1,
  petCooldownMs: 500,
  swimTogetherGain: 10,
  swimTogetherDurationSec: 5.5,
  giftGain: 30,
  giftCost: 30,
  giftResource: 'starsand'
};
window.Game.AFFINITY_RULES = AFFINITY_RULES;

window.Game._bioSwimTimeUniform = window.Game._bioSwimTimeUniform || { value: 0.0 };

window.Game.applyMarineBioShader = function (mat, mode = 'scales') {
  if (!mat) return mat;
  const allowedModes = new Set(['scales', 'scales_swim', 'sleek', 'sleek_swim', 'fin', 'jelly']);
  const validMode = allowedModes.has(mode) ? mode : 'scales';
  const baseMode = validMode === 'scales_swim' ? 'scales' : (validMode === 'sleek_swim' ? 'sleek' : validMode);
  const isFantasyBio = Boolean(window.Game && window.Game.FEATURES && window.Game.FEATURES.oceanRideAndFantasyBiome);
  const cacheKey = isFantasyBio ? `marine_${validMode}_v2_bio` : `marine_${baseMode}_v1`;
  mat.customProgramCacheKey = function () { return cacheKey; };
  mat.onBeforeCompile = function (shader) {
    if (!shader || !shader.fragmentShader) return;
    if (isFantasyBio && shader.vertexShader) {
      shader.uniforms.uBioSwimTime = window.Game._bioSwimTimeUniform;
      const swimCurveGlsl = '';
      shader.vertexShader = 'uniform float uBioSwimTime;\nvarying vec3 vBioWorldPos;\nvarying vec3 vBioLocalPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBioLocalPos = position;
          ${swimCurveGlsl}
          vBioWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = 'uniform float uBioSwimTime;\nvarying vec3 vBioWorldPos;\nvarying vec3 vBioLocalPos;\n' + shader.fragmentShader;
    }

    let bodyCode = '';
    if (baseMode === 'scales') {
      bodyCode = `
      vec3 _mViewDir = normalize(vViewPosition);
      float _mNdotV = clamp(dot(normal, _mViewDir), 0.0, 1.0);
      float _mFres = 1.0 - _mNdotV;
      float _mFres2 = _mFres * _mFres;
      vec3 _mSunDir = normalize(vec3(0.24, 0.92, 0.31));
      vec3 _mHalf = normalize(_mSunDir + _mViewDir);
      float _mSpec = clamp(dot(normal, _mHalf), 0.0, 1.0);
      float _mSpec2 = _mSpec * _mSpec;
      float _mSpec4 = _mSpec2 * _mSpec2;
      float _mSpec16 = _mSpec4 * _mSpec4;
      float _mIridescencePhase = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 _mPearlTint = mix(vec3(0.80, 0.96, 1.0), vec3(1.0, 0.92, 0.98), _mIridescencePhase);
      outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.44);
      outgoingLight += _mPearlTint * (_mFres2 * 0.24) + vec3(0.94, 0.99, 1.0) * (_mSpec16 * 0.20 + _mSpec4 * 0.06);
      `;
    } else if (baseMode === 'fin') {
      bodyCode = `
      vec3 _mViewDir = normalize(vViewPosition);
      float _mNdotV = clamp(abs(dot(normal, _mViewDir)), 0.0, 1.0);
      float _mFres = 1.0 - _mNdotV;
      float _mFres2 = _mFres * _mFres;
      vec3 _mSunDir = normalize(vec3(0.24, 0.92, 0.31));
      float _mBackLit = clamp(-dot(normal, _mSunDir) * 0.55 + _mFres * 0.65, 0.0, 1.0);
      outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.52);
      outgoingLight += diffuseColor.rgb * (_mBackLit * 0.32) + vec3(0.90, 0.98, 1.0) * (_mFres2 * _mFres * 0.28);
      `;
    } else if (baseMode === 'sleek') {
      bodyCode = `
      vec3 _mViewDir = normalize(vViewPosition);
      float _mNdotV = clamp(dot(normal, _mViewDir), 0.0, 1.0);
      float _mFres = 1.0 - _mNdotV;
      float _mFres2 = _mFres * _mFres;
      vec3 _mSunDir = normalize(vec3(0.24, 0.92, 0.31));
      vec3 _mHalf = normalize(_mSunDir + _mViewDir);
      float _mSpec = clamp(dot(normal, _mHalf), 0.0, 1.0);
      float _mSpec2 = _mSpec * _mSpec;
      float _mSpec4 = _mSpec2 * _mSpec2;
      float _mSpec16 = _mSpec4 * _mSpec4;
      outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.45);
      outgoingLight += vec3(0.82, 0.97, 1.0) * (_mFres2 * _mFres * 0.28) + vec3(0.95, 0.99, 1.0) * (_mSpec16 * _mSpec4 * 0.26 + _mSpec4 * 0.08);
      `;
    } else {
      bodyCode = `
      vec3 _mViewDir = normalize(vViewPosition);
      float _mNdotV = clamp(abs(dot(normal, _mViewDir)), 0.0, 1.0);
      float _mFres = 1.0 - _mNdotV;
      float _mFres2 = _mFres * _mFres;
      float _mBioPhase = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 _mBioTint = mix(vec3(0.84, 0.98, 1.0), vec3(1.0, 0.88, 0.98), _mBioPhase);
      outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.56);
      outgoingLight += _mBioTint * (_mFres2 * 0.38);
      `;
    }

    if (isFantasyBio) {
      bodyCode += `
      float _dorsalUp = smoothstep(-0.15, 0.65, normal.y);
      float _c1 = sin(vBioWorldPos.x * 2.7 + vBioWorldPos.z * 1.9 + uBioSwimTime * 2.2);
      float _c2 = cos(vBioWorldPos.z * 3.1 - vBioWorldPos.x * 2.1 - uBioSwimTime * 1.8);
      float _caustic = pow(clamp((_c1 * _c2) * 0.5 + 0.5, 0.0, 1.0), 3.0) * _dorsalUp;
      outgoingLight += vec3(0.45, 0.90, 1.0) * (_caustic * 0.22);
      `;
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      bodyCode + '\n#include <dithering_fragment>'
    );
  };
  return mat;
};

class SeaCreaturesManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.activeSpace = 'public';
    this.publicCreaturesGroup = new window.THREE.Group();
    this.scene.add(this.publicCreaturesGroup);
    this.realmCreatureGroups = {};
    this.realmCreatures = {};

    this.creatures = [];
    this.hitMeshes = []; // 호환용 빈 배열 (초고속 수학적 구체 판정 pickCreature 사용)
    this.discoveredCounts = {};
    this.affinityMap = {};
    this.metMap = {};
    this.schools = [];
    this.onPassiveAffinityDiscovery = null;
    this.heartParticles = [];
    this.bubbleRings = [];
    this.angelBubbleRings = [];
    this.giantWhaleBubbles = [];
    this.emoteEffects = [];
    this.sparklerParticles = [];
    this._sparklerMeshPool = [];
    this._sparklerEmitAccum = 0;
    this.buddyCreature = null;

    this._matCache = new Map();
    this._skinMatCache = new Map();
    this._thumbUrlCache = new Map();
    this._thumbStudio = null;
    this._failedStaticThumbs = new Set();
    const isMobileGPU = typeof window !== 'undefined' && (window.innerWidth <= 900 || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1));
    this.isMobileGPU = isMobileGPU;
    this._initSharedGeos();
    this._buildParticleMaterials();
    this._spawnAll100Species();
    this._spawnSecretRealmAmbientCreatures();
  }

  // 구체 격자를 매끄러운 유선형 생물 해부학 곡면으로 조각하고 왜곡 없는 측면/상면 UV를 부여하는 정밀 빌더
  _sculptBodyGeo(wSeg, hSeg, sculptFn, uvMode = 'side') {
    const THREE = window.THREE;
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
        } else if (uvMode === 'top') {
          u = (outX[i] - minX) / spanX; // 좌 -> 우
          v = (outZ[i] - minZ) / spanZ; // 뒤 -> 앞
        } else if (uvMode === 'penguin') {
          // 정면 배(+Z, u=0) -> 옆구리(±X, u=0.5) -> 등 뒤(-Z, u=1) 연속 각도 투영 (옆구리 톱니 경계선 원천 제거!)
          const rHoriz = Math.hypot(outX[i], outZ[i]);
          u = rHoriz > 0.0005 ? (Math.acos(Math.max(-1, Math.min(1, outZ[i] / rHoriz))) / Math.PI) : 0.5;
          v = (outY[i] - minY) / spanY;
        }
        uvs[i * 2] = Math.max(0.01, Math.min(0.99, u));
        uvs[i * 2 + 1] = Math.max(0.01, Math.min(0.99, v));
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }

    pos.needsUpdate = true;
    if (geo.computeVertexNormals) geo.computeVertexNormals();
    // SphereGeometry 경도 봉합선(phi=0 / 2π) 중복 정점과 상하 극점 노멀을 일치시키고 인접 정점 법선 스무딩으로 다각형 각짐까지 매끄럽게 정돈!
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
      const smX = new Float32Array(nAttr.count);
      const smY = new Float32Array(nAttr.count);
      const smZ = new Float32Array(nAttr.count);
      for (let i = 0; i < nAttr.count; i++) {
        smX[i] = nAttr.getX(i);
        smY[i] = nAttr.getY(i);
        smZ[i] = nAttr.getZ(i);
      }
      for (let iy = 1; iy < hSeg; iy++) {
        for (let ix = 0; ix < wSeg; ix++) {
          const idx = iy * stride + ix;
          const ixL = (ix - 1 + wSeg) % wSeg;
          const ixR = (ix + 1) % wSeg;
          const iL = iy * stride + ixL;
          const iR = iy * stride + ixR;
          const iU = (iy - 1) * stride + ix;
          const iD = (iy + 1) * stride + ix;
          const nx = smX[idx] * 0.56 + (smX[iL] + smX[iR] + smX[iU] + smX[iD]) * 0.11;
          const ny = smY[idx] * 0.56 + (smY[iL] + smY[iR] + smY[iU] + smY[iD]) * 0.11;
          const nz = smZ[idx] * 0.56 + (smZ[iL] + smZ[iR] + smZ[iU] + smZ[iD]) * 0.11;
          const len = Math.hypot(nx, ny, nz) || 1;
          nAttr.setXYZ(idx, nx / len, ny / len, nz / len);
          if (ix === 0) {
            nAttr.setXYZ(iy * stride + wSeg, nx / len, ny / len, nz / len);
          }
        }
      }
      nAttr.needsUpdate = true;
    }
    return geo;
  }

  // 고래·돌고래 14종 전용: 잘록한 관절 허리 없이 코끝~꼬리자루까지 단일 유체역학 단면으로 빚어내고 3-본 GPU 스키닝 가중치를 부여하는 정밀 로프트 빌더!
  _loftCetaceanGeo(zSegs, rSegs, profileFn) {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._sculptBodyGeo(32, 22, (x, y, z) => [x * 0.45, y * 0.48, z * 2.3], 'side');
    }

    const smooth01 = (a, b, v) => {
      const x = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };

    const ringCount = zSegs + 1;
    const vertCount = ringCount * rSegs;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const customRingU = new Float32Array(ringCount);
    customRingU.fill(-1);
    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);

    let minZ = Infinity;
    let maxZ = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let iz = 0; iz <= zSegs; iz++) {
      // 코사인 분포 샘플링으로 주둥이 끝(u->1)과 꼬리자루 끝(u->0)의 곡률 해상도를 촘촘하게 확보!
      const u = 0.5 - 0.5 * Math.cos((iz / zSegs) * Math.PI);
      const prof = profileFn(u, smooth01);
      const z = prof.z;
      if (typeof prof.texU === 'number') customRingU[iz] = prof.texU;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;

      // 양끝 타원형 라운드 캡: 뾰족한 종이비행기 코나 각진 꼬리 단면 없이 매끄럽게 닫힘
      const tailCap = u < 0.035 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.035 - u) / 0.035, 2))) : 1.0;
      const noseSpan = prof.noseCapSpan || 0.055;
      const noseCap = u > (1 - noseSpan) ? Math.sqrt(Math.max(0, 1 - Math.pow((u - (1 - noseSpan)) / noseSpan, 2))) : 1.0;
      const endCap = tailCap * noseCap;

      const midY = 0.5 * (prof.topY + prof.botY);
      const halfH = Math.max(0.0004, 0.5 * (prof.topY - prof.botY) * endCap);
      const halfW = Math.max(0.0004, prof.halfW * endCap);
      const crossExp = prof.crossExp || 1.0;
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

        // 측면 UV: u=0(꼬리)~1(주둥이), v=0(배)~1(등) — 부리·꼬리자루에서도 등/배 경계가 정밀 유지됨!
        uvs[idx * 2] = Math.max(0.008, Math.min(0.992, u));
        uvs[idx * 2 + 1] = Math.max(0.012, Math.min(0.988, 0.5 + 0.488 * cy));
      }
    }

    // 3-본 척추 스키닝 가중치 부여 (Bone 0: 머리·가슴 z=0 / Bone 1: 뒷몸통 z=-0.16 / Bone 2: 꼬리자루 z=-0.64)
    const spanZ = Math.max(0.001, maxZ - minZ);
    for (let i = 0; i < vertCount; i++) {
      const vz = positions[i * 3 + 2];
      const izRing = (i / rSegs) | 0;
      // 정규화 u 재보정 (톱상어 등 특수 주둥이가 있을 때는 아가미 슬릿 위치를 어긋나지 않게 지정된 texU 유지)
      const linU = customRingU[izRing] >= 0 ? customRingU[izRing] : ((vz - minZ) / spanZ);
      uvs[i * 2] = Math.max(0.008, Math.min(0.992, linU));

      let w0 = 1.0, w1 = 0.0, w2 = 0.0;
      if (vz < -0.06 && vz >= -0.62) {
        const s = smooth01(-0.06, -0.62, vz);
        w0 = 1.0 - s;
        w1 = s;
      } else if (vz < -0.62) {
        const s = smooth01(-0.62, minZ + 0.02, vz);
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

    // 코끝과 꼬리끝 극점 노멀을 축 방향으로 매끄럽게 정렬해 하이라이트 깨짐 원천 차단!
    const norm = geo.attributes.normal;
    if (norm) {
      for (let ir = 0; ir < rSegs; ir++) {
        norm.setXYZ(ir, 0, 0, -1);
        norm.setXYZ(zSegs * rSegs + ir, 0, 0, 1);
      }
      norm.needsUpdate = true;
    }
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    geo.userData = { minZ, maxZ, minY, maxY };
    return geo;
  }

  // 얇고 우아한 베지어 곡선 지느러미·꼬리 조형 빌더 (레고 같은 원뿔·상자 완전 대체 + 유체역학 에어포일 테이퍼 & 정규화 UV!)
  _extrudeFinGeo(drawShapeFn, depth = 0.028, plane = 'yz') {
    const THREE = window.THREE;
    if (!THREE.Shape || !THREE.ExtrudeGeometry) {
      return new THREE.SphereGeometry(0.35, 16, 12);
    }
    try {
      const sh = new THREE.Shape();
      drawShapeFn(sh);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: false,
        steps: 1,
        curveSegments: 24
      });
      if (geo.translate) {
        geo.translate(0, 0, -depth * 0.5);
        const pos = geo.attributes && geo.attributes.position;
        if (pos && pos.count > 0) {
          let minX = Infinity, maxX = -Infinity;
          let minY = Infinity, maxY = -Infinity;
          let maxDist = 0.001;
          for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i);
            const vy = pos.getY(i);
            if (vx < minX) minX = vx;
            if (vx > maxX) maxX = vx;
            if (vy < minY) minY = vy;
            if (vy > maxY) maxY = vy;
            const d = Math.hypot(vx, vy);
            if (d > maxDist) maxDist = d;
          }
          const spanX = Math.max(0.001, maxX - minX);
          const spanY = Math.max(0.001, maxY - minY);
          const uvs = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i);
            const vy = pos.getY(i);
            const vz = pos.getZ(i);
            const u = 0.02 + 0.96 * ((vx - minX) / spanX);
            const v = 0.02 + 0.96 * ((vy - minY) / spanY);
            uvs[i * 2] = u;
            uvs[i * 2 + 1] = v;
            // 유체역학 에어포일 테이퍼: 기저부(0,0 부근)는 도톰하게 1.05x, 끝단·가장자리로 갈수록 0.15x까지 매끄럽게 얇아지며 중심 능선은 볼록 아치 성형
            const dist01 = Math.min(1, Math.hypot(vx, vy) / maxDist);
            const sm = dist01 * dist01 * (3 - 2 * dist01);
            const archBoost = Math.sin(Math.min(1, dist01 * 1.35) * Math.PI) * 0.18;
            const taper = Math.max(0.15, (1.05 - sm * 0.90) + archBoost);
            pos.setZ(i, vz * taper);
          }
          pos.needsUpdate = true;
          if (THREE.BufferAttribute && geo.setAttribute) {
            geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
          }
        }
        if (plane === 'yz') {
          // 기본 XY 평면 도형을 YZ 수직 지느러미 평면으로 회전 (+X가 두께, +Y가 위, -Z가 뒤쪽)
          geo.rotateY(-Math.PI / 2);
        } else if (plane === 'xz') {
          // 수평 고래 꼬리·가슴지느러미 평면 (+Y가 두께, +X가 옆, -Z가 뒤쪽)
          geo.rotateX(Math.PI / 2);
        }
      }
      if (geo.computeVertexNormals) geo.computeVertexNormals();
      return geo;
    } catch (e) {
      return new THREE.SphereGeometry(0.35, 16, 12);
    }
  }

  _tubeCurveGeo(pts, radius = 0.045, tubularSegs = 16, radialSegs = 8) {
    const THREE = window.THREE;
    if (!THREE.CatmullRomCurve3 || !THREE.TubeGeometry) {
      return new THREE.CapsuleGeometry(radius, 0.45, 6, 8);
    }
    try {
      const vecs = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);
      return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
    } catch (e) {
      return new THREE.CapsuleGeometry(radius, 0.45, 6, 8);
    }
  }

  // 끝단으로 갈수록 바늘·채찍처럼 매끈하게 가늘어지는 정밀 테이퍼 곡선 튜브 빌더 (만타가오리 채찍 꼬리 · 산갈치 왕관 벼슬/배지느러미용)
  _taperedCurveGeo(pts, rStart = 0.028, rEnd = 0.0025, tubularSegs = 20, radialSegs = 8) {
    const THREE = window.THREE;
    if (!THREE.CatmullRomCurve3 || !THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._tubeCurveGeo(pts, (rStart + rEnd) * 0.5, tubularSegs, radialSegs);
    }
    try {
      const vecs = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const ringCnt = tubularSegs + 1;
      const vCnt = ringCnt * radialSegs;
      const posArr = new Float32Array(vCnt * 3);
      const uvArr = new Float32Array(vCnt * 2);
      const pt = new THREE.Vector3();
      for (let it = 0; it <= tubularSegs; it++) {
        const u = it / tubularSegs;
        curve.getPointAt(u, pt);
        const rad = rStart * Math.pow(1 - u, 1.15) + rEnd * u;
        const N = frames.normals[it];
        const B = frames.binormals[it];
        for (let ir = 0; ir < radialSegs; ir++) {
          const th = (ir / radialSegs) * Math.PI * 2;
          const c = Math.cos(th);
          const s = Math.sin(th);
          const idx = it * radialSegs + ir;
          posArr[idx * 3] = pt.x + (c * N.x + s * B.x) * rad;
          posArr[idx * 3 + 1] = pt.y + (c * N.y + s * B.y) * rad;
          posArr[idx * 3 + 2] = pt.z + (c * N.z + s * B.z) * rad;
          uvArr[idx * 2] = u;
          uvArr[idx * 2 + 1] = ir / radialSegs;
        }
      }
      const indices = [];
      for (let it = 0; it < tubularSegs; it++) {
        for (let ir = 0; ir < radialSegs; ir++) {
          const irN = (ir + 1) % radialSegs;
          const a = it * radialSegs + ir;
          const b = (it + 1) * radialSegs + ir;
          const c = (it + 1) * radialSegs + irN;
          const d = it * radialSegs + irN;
          indices.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      geo.computeVertexNormals();
      return geo;
    } catch (e) {
      return this._tubeCurveGeo(pts, (rStart + rEnd) * 0.5, tubularSegs, radialSegs);
    }
  }

  // 만타가오리·매가오리·노랑가오리 전용: 어깨 단차/틈새 없이 몸통과 양날개가 하나로 이어진 무이음새 5-본 GPU 스키닝 수중익 디스크!
  // (상면 UV v=0.52..0.98 / 배면 UV v=0.02..0.48 분리 매핑으로 등 어깨 흰 V무늬와 새하얀 배·5쌍 아가미 슬릿을 동시에 정밀 표현!)
  _buildSkinnedRayWingGeo(mode = 'manta') {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._sculptBodyGeo(26, 16, (x, y, z) => [x * 1.45, y * 0.25, z * 1.2], 'top');
    }
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const isManta = mode === 'manta';
    const isEagle = mode === 'eagle';
    const halfSpan = isManta ? 1.40 : (isEagle ? 1.20 : 0.94);
    const w1X = isManta ? 0.32 : (isEagle ? 0.27 : 0.21);
    const w2StepX = isManta ? 0.46 : (isEagle ? 0.40 : 0.31);
    const xSegs = isManta ? 64 : 46;
    const cSegs = isManta ? 28 : 22;
    const ringCnt = xSegs + 1;
    const vCnt = ringCnt * cSegs;
    const positions = new Float32Array(vCnt * 3);
    const uvs = new Float32Array(vCnt * 2);
    const skinIndices = new Uint16Array(vCnt * 4);
    const skinWeights = new Float32Array(vCnt * 4);

    const zMinTex = isManta ? -0.66 : (isEagle ? -0.66 : -0.60);
    const zMaxTex = isManta ? 0.50 : (isEagle ? 0.72 : 0.64);

    for (let ix = 0; ix <= xSegs; ix++) {
      // 코사인 보강 분포로 날개 끝단과 입 중앙의 곡률 정밀도 확보
      const lin = (ix / xSegs) * 2 - 1;
      const s = 0.78 * lin + 0.22 * Math.sin(lin * Math.PI * 0.5);
      const a = Math.abs(s);
      const x = s * halfSpan;

      let zFront, zBack;
      if (isManta) {
        // 우아한 유선형 연(Kite) 형태 만타가오리 실루엣:
        // 어깨에서 매끄럽게 뻗어나가 날개 끝으로 유려하게 휘어지는 앞전 + 안쪽으로 부드럽게 호를 그리는 활 모양 뒷전
        zFront = (0.48 - 0.68 * Math.pow(a, 1.28)) - 0.05 * Math.exp(-Math.pow(a / 0.13, 2));
        zBack = -0.64 + 0.38 * Math.pow(a, 1.35);
      } else if (isEagle) {
        // 매가오리 고유 평면형: 앞으로 돌출된 둥근 오리주둥이 코 + 유려한 후퇴 삼각익!
        const snoutPeak = 0.19 * Math.exp(-Math.pow(a / 0.14, 2));
        zFront = (0.53 - 0.74 * Math.pow(a, 1.28)) + snoutPeak;
        zBack = -0.65 + 0.42 * Math.pow(a, 0.78);
      } else {
        // 노랑가오리·참홍어 마름모-원반 평면형
        const rostrum = 0.09 * Math.exp(-Math.pow(a / 0.18, 2));
        zFront = (0.54 - 0.58 * Math.pow(a, 1.36)) + rostrum;
        zBack = -0.58 + 0.50 * Math.pow(a, 1.32);
      }

      const tipRound = a > 0.94 ? Math.sqrt(Math.max(0.015, 1 - Math.pow((a - 0.94) / 0.06, 2))) : 1.0;
      const midZ = 0.5 * (zFront + zBack);
      const halfChord = Math.max(0.014, 0.5 * (zFront - zBack) * (0.45 + 0.55 * tipRound));

      const baseThick = isManta ? 0.108 : (isEagle ? 0.106 : 0.094);
      const spanThick = baseThick * Math.pow(Math.max(0.05, 1 - a * 0.93), 1.48) * tipRound;
      const spineRidge = (isManta || isEagle ? 0.020 : 0.015) * Math.exp(-a * a * 26.0);
      const mouthCup = (isManta && a < 0.15) ? (1 - Math.pow(a / 0.15, 2)) : 0;
      const dihedral = isManta ? (Math.pow(a, 1.85) * 0.055) : 0;

      // 5-본 가중치 (0: 중앙 척추, 1: 좌측 안쪽 날개, 2: 좌측 날개끝, 3: 우측 안쪽 날개, 4: 우측 날개끝)
      let bi0 = 0, bi1 = 0, bw0 = 1.0, bw1 = 0.0;
      const w1Norm = w1X / halfSpan;
      const w2Norm = (w1X + w2StepX) / halfSpan;
      if (a > 0.13 && a <= w2Norm) {
        const blend = smooth01(0.13, w2Norm, a);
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
        const sz = Math.cos(th); // +1 앞전, -1 뒷전
        const sy = Math.sin(th); // +1 등면, -1 배면
        const chordFrac = 0.5 * (1 - sz); // 0(앞전) -> 1(뒷전)
        const foilEnv = Math.pow(Math.max(0.04, 1 - chordFrac * 0.82), 0.72);
        const dorsalLift = sy > 0 ? (spineRidge * Math.sin(chordFrac * Math.PI)) : 0;
        const flatBelly = sy < 0 ? 0.68 : 1.0;
        const camberY = (isManta || isEagle) ? (0.012 * Math.sin(chordFrac * Math.PI) * (1 - a * 0.5)) : 0.008;

        let vz = midZ + sz * halfChord;
        if (mouthCup > 0 && sz > 0.55) {
          vz -= mouthCup * (sz - 0.55) * 0.055;
        }
        // 윗면(sy >= 0)과 아랫면(sy < 0) 모두 동일한 dihedral + camberY 중심 곡선 위에서 두께만 대칭 형성되어 날개 끝이 칼날처럼 매끈하게 닫힘!
        const vy = dihedral + camberY + sy * spanThick * foilEnv * flatBelly + dorsalLift;

        const idx = ix * cSegs + ic;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = vy;
        positions[idx * 3 + 2] = vz;

        const uTex = Math.max(0.02, Math.min(0.98, 0.5 + 0.46 * s));
        const zTex = Math.max(0.0, Math.min(1.0, (vz - zMinTex) / (zMaxTex - zMinTex)));
        const vTex = sy >= -0.02
          ? (0.525 + 0.450 * zTex)
          : (0.025 + 0.450 * zTex);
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
    if (THREE.Uint16BufferAttribute && THREE.Float32BufferAttribute) {
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    }
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    geo.userData = { halfSpan, w1X, w2StepX };
    return geo;
  }

  // 만타가오리 전용: 머리 양옆에서 앞으로 우아하게 마주 보며 뻗는 매끈한 유선형 세팔릭 로브(두각)
  _buildMantaHornGeo(side = 1) {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return new THREE.CapsuleGeometry(0.035, 0.32, 6, 8);
    }
    const zSegs = 20;
    const rSegs = 16;
    const vCnt = (zSegs + 1) * rSegs;
    const posArr = new Float32Array(vCnt * 3);
    const uvArr = new Float32Array(vCnt * 2);

    for (let iz = 0; iz <= zSegs; iz++) {
      const v = iz / zSegs;
      const z = 0.40 + v * 0.22;
      const cx = side * (0.172 + 0.028 * Math.sin(v * Math.PI) - 0.068 * Math.pow(v, 1.35));
      const cy = -0.002 - Math.sin(v * Math.PI * 0.85) * 0.012;
      const tipCap = v > 0.82 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((v - 0.82) / 0.18, 2))) : 1.0;
      const halfH = (0.044 * (1 - v * 0.42)) * tipCap;
      const halfW = (0.015 * (1 - v * 0.35)) * tipCap;
      const rollAngle = side * (0.25 + v * 0.15);
      const cosR = Math.cos(rollAngle);
      const sinR = Math.sin(rollAngle);

      for (let ir = 0; ir < rSegs; ir++) {
        const th = (ir / rSegs) * Math.PI * 2;
        const lx = Math.sin(th) * halfW;
        const ly = Math.cos(th) * halfH;
        const scoop = (side * lx < 0) ? -side * 0.005 * (1 - Math.abs(Math.cos(th))) * tipCap : 0;
        const rx = (lx + scoop) * cosR - ly * sinR;
        const ry = (lx + scoop) * sinR + ly * cosR;
        const idx = iz * rSegs + ir;
        posArr[idx * 3] = cx + rx;
        posArr[idx * 3 + 1] = cy + ry;
        posArr[idx * 3 + 2] = z;

        const isOuter = (side * Math.sin(th)) >= 0 || Math.cos(th) > 0.25;
        uvArr[idx * 2] = 0.5 + side * 0.12;
        uvArr[idx * 2 + 1] = isOuter ? (0.86 + v * 0.10) : (0.36 + v * 0.10);
      }
    }

    const indices = [];
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const irN = (ir + 1) % rSegs;
        const a = iz * rSegs + ir;
        const b = (iz + 1) * rSegs + ir;
        const c = (iz + 1) * rSegs + irN;
        const d = iz * rSegs + irN;
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geo.computeVertexNormals();
    return geo;
  }

  // 은갈치·산갈치·바다뱀장어 전용: 구슬 마디(벌레 느낌) 제로! 머리부터 칼끝 꼬리까지 단절 없이 매끈하게 흐르는 5-본 GPU 스키닝 도검/리본 몸통!
  _ribbonProfileAt(mode, u, smooth01) {
    if (mode === 'hairtail') {
      // 은갈치(Trichiurus lepturus): 날카로운 주걱턱 두상 + 거울처럼 납작한 은빛 도검(刀魚) 단면 + 실처럼 뾰족하게 수렴하는 채찍 꼬리!
      const z = -1.36 + 2.50 * u; // z=-1.36(칼끝 꼬리) .. +1.14(뾰족한 아랫턱 끝)
      let topY, botY, halfW, crossExp = 0.78;
      if (u <= 0.79) {
        const s = u / 0.79; // 0(꼬리끝) -> 1(아가미 뒤 몸통 z=+0.615)
        // 앞몸통은 곧고 팽팽한 칼날 폭을 유지하다가 뒤쪽으로 갈수록 실처럼 뾰족하게 수렴
        const bladeH = Math.pow(s, 0.76) * (0.86 + 0.14 * Math.sin(s * Math.PI * 0.5));
        topY = 0.122 * bladeH;
        botY = -0.118 * bladeH;
        halfW = 0.002 + 0.033 * Math.pow(s, 0.85);
      } else {
        const ht = (u - 0.79) / 0.21; // 0(아가미 z=+0.615) -> 1(턱끝 z=+1.14)
        // 곧게 뻗은 매끈한 포식자 이마 라인 + 살짝 앞으로 돌출된 아랫턱(Protruding lower jaw)
        topY = 0.122 * Math.pow(Math.max(0.02, 1 - ht * 0.96), 0.92);
        const chinLift = smooth01(0.15, 0.98, ht);
        botY = -0.118 * (1 - chinLift * 0.90) + (ht > 0.88 ? (ht - 0.88) * 0.04 : 0);
        halfW = 0.035 * Math.pow(Math.max(0.08, 1 - ht * 0.86), 0.88);
        crossExp = 0.82;
      }
      return { z, topY, botY, halfW, crossExp, noseCapSpan: 0.018, tailCapSpan: 0.012 };
    }

    if (mode === 'oarfish') {
      // 산갈치(Regalecus glesne): 위엄 있는 가파른 왕관 이마 + 길고 납작한 은빛 비단 리본 단면!
      const z = -1.46 + 2.54 * u; // z=-1.46 .. +1.08
      let topY, botY, halfW, crossExp = 0.80;
      if (u <= 0.84) {
        const s = u / 0.84; // 0(꼬리끝) -> 1(목·가슴 z=+0.67)
        const ribH = 0.06 + 0.94 * Math.pow(s, 0.68);
        topY = 0.128 * ribH;
        botY = -0.114 * ribH;
        halfW = 0.004 + 0.038 * Math.pow(s, 0.82);
      } else {
        const ht = (u - 0.84) / 0.16; // 0(목) -> 1(주둥이 z=+1.08)
        // 산갈치 특유의 높게 솟은 정수리에서 주둥이로 가파르게 떨어지는 두상 윤곽
        const crownArch = Math.cos(Math.pow(ht, 1.65) * Math.PI * 0.48);
        topY = 0.132 * Math.max(0.06, crownArch);
        botY = -0.114 * Math.pow(Math.max(0.08, 1 - ht * 0.88), 0.95);
        halfW = 0.042 * Math.pow(Math.max(0.12, 1 - ht * 0.80), 0.85);
        crossExp = 0.84;
      }
      return { z, topY, botY, halfW, crossExp, noseCapSpan: 0.032, tailCapSpan: 0.016 };
    }

    // 바다뱀장어(붕장어·곰치·먹장어): 매끈한 원통-타원 앞몸통에서 납작한 꼬리 지느러미 주름으로 자연 수렴!
    const z = -1.08 + 2.04 * u; // z=-1.08 .. +0.96
    let topY, botY, halfW;
    if (u <= 0.78) {
      const s = u / 0.78;
      const hEnv = 0.18 + 0.82 * Math.pow(s, 0.58);
      const wEnv = 0.08 + 0.92 * Math.pow(s, 0.88);
      topY = 0.095 * hEnv;
      botY = -0.092 * hEnv;
      halfW = 0.086 * wEnv;
    } else {
      const ht = (u - 0.78) / 0.22;
      topY = 0.095 * Math.pow(Math.cos(ht * Math.PI * 0.47), 0.84);
      botY = -0.092 * Math.pow(Math.cos(ht * Math.PI * 0.47), 0.88);
      halfW = 0.086 * Math.pow(Math.cos(ht * Math.PI * 0.46), 0.82);
    }
    return { z, topY, botY, halfW, crossExp: 0.96, noseCapSpan: 0.045, tailCapSpan: 0.025 };
  }

  _computeRibbonSpineWeight(vz) {
    // 5-본 척추 체인 바인드 위치: b0=+0.56, b1=+0.14, b2=-0.30, b3=-0.74, b4=-1.16
    const knots = [0.56, 0.14, -0.30, -0.74, -1.16];
    if (vz >= knots[0]) return [0, 0, 1.0, 0.0];
    if (vz <= knots[4]) return [4, 4, 1.0, 0.0];
    for (let k = 0; k < 4; k++) {
      if (vz <= knots[k] && vz >= knots[k + 1]) {
        const t = Math.max(0, Math.min(1, (knots[k] - vz) / (knots[k] - knots[k + 1])));
        const s = t * t * (3 - 2 * t);
        return [k, k + 1, 1.0 - s, s];
      }
    }
    return [0, 0, 1.0, 0.0];
  }

  // 산갈치 전용 12-본(b0~b11, z = +0.72 .. -1.42) 등간격 큐빅 스무스 척추 가중치
  _computeOarfish12SpineWeight(vz) {
    const zStart = 0.72;
    const zEnd = -1.42;
    const nBones = 12;
    if (vz >= zStart) return [0, 0, 1.0, 0.0];
    if (vz <= zEnd) return [nBones - 1, nBones - 1, 1.0, 0.0];
    const span = zStart - zEnd;
    const f = ((zStart - vz) / span) * (nBones - 1);
    const k = Math.max(0, Math.min(nBones - 2, Math.floor(f)));
    const t = Math.max(0, Math.min(1, f - k));
    const s = t * t * (3 - 2 * t);
    return [k, k + 1, 1.0 - s, s];
  }

  // 산갈치 전용 12-본 고밀도 실크 리본 몸통 (zSegs = 96, rSegs = 24, 마디 꺾임 0%!)
  _buildOarfishSilkBodyGeo(zSegs = 96, rSegs = 24) {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._buildRibbonEelBodyGeo('oarfish');
    }
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const ringCnt = zSegs + 1;
    const vCnt = ringCnt * rSegs;
    const positions = new Float32Array(vCnt * 3);
    const uvs = new Float32Array(vCnt * 2);
    const skinIndices = new Uint16Array(vCnt * 4);
    const skinWeights = new Float32Array(vCnt * 4);

    let minZ = Infinity, maxZ = -Infinity;
    for (let iz = 0; iz <= zSegs; iz++) {
      const u = 0.5 - 0.5 * Math.cos((iz / zSegs) * Math.PI);
      const prof = this._ribbonProfileAt('oarfish', u, smooth01);
      const z = prof.z;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;

      const tailSpan = prof.tailCapSpan || 0.016;
      const noseSpan = prof.noseCapSpan || 0.032;
      const tailCap = u < tailSpan ? Math.sqrt(Math.max(0, 1 - Math.pow((tailSpan - u) / tailSpan, 2))) : 1.0;
      const noseCap = u > (1 - noseSpan) ? Math.sqrt(Math.max(0, 1 - Math.pow((u - (1 - noseSpan)) / noseSpan, 2))) : 1.0;
      const endCap = tailCap * noseCap;

      const midY = 0.5 * (prof.topY + prof.botY);
      const halfH = Math.max(0.0005, 0.5 * (prof.topY - prof.botY) * endCap);
      const halfW = Math.max(0.0004, prof.halfW * endCap);
      const crossExp = prof.crossExp || 0.80;
      const [bi0, bi1, bw0, bw1] = this._computeOarfish12SpineWeight(z);

      for (let ir = 0; ir < rSegs; ir++) {
        const th = (ir / rSegs) * Math.PI * 2;
        const cy = Math.cos(th);
        const sx = Math.sin(th);
        const shapedY = Math.sign(cy) * Math.pow(Math.abs(cy), crossExp);
        const shapedX = Math.sign(sx) * Math.pow(Math.abs(sx), crossExp);
        const idx = iz * rSegs + ir;
        positions[idx * 3] = shapedX * halfW;
        positions[idx * 3 + 1] = midY + shapedY * halfH;
        positions[idx * 3 + 2] = z;

        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = Math.max(0.012, Math.min(0.988, 0.5 + 0.488 * cy));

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

    const spanZ = Math.max(0.001, maxZ - minZ);
    for (let i = 0; i < vCnt; i++) {
      uvs[i * 2] = Math.max(0.008, Math.min(0.992, (positions[i * 3 + 2] - minZ) / spanZ));
    }

    const indices = [];
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const irN = (ir + 1) % rSegs;
        const a = iz * rSegs + ir;
        const b = (iz + 1) * rSegs + ir;
        const c = (iz + 1) * rSegs + irN;
        const d = iz * rSegs + irN;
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
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 산갈치 전용 12-본 고밀도 실크 연속 등지느러미 (zSegs = 96, 3.5파장 비단 잔물결 셰이더 대응!)
  _buildOarfishSilkDorsalGeo(zSegs = 96) {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._buildRibbonContinuousFinGeo('oarfish');
    }
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const uStart = 0.02;
    const uEnd = 0.93;
    const baseFinH = 0.118;
    const rSegs = 10;
    const vCnt = (zSegs + 1) * rSegs;
    const positions = new Float32Array(vCnt * 3);
    const uvs = new Float32Array(vCnt * 2);
    const skinIndices = new Uint16Array(vCnt * 4);
    const skinWeights = new Float32Array(vCnt * 4);

    for (let iz = 0; iz <= zSegs; iz++) {
      const frac = iz / zSegs;
      const u = uStart + frac * (uEnd - uStart);
      const prof = this._ribbonProfileAt('oarfish', u, smooth01);
      const z = prof.z;
      const edgeFade = Math.sin(Math.min(1, frac / 0.10) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - frac) / 0.07) * Math.PI * 0.5);
      const finH = baseFinH * (0.28 + 0.72 * Math.pow(frac, 0.45)) * edgeFade;
      const rootY = prof.topY - 0.010;
      const topFinY = prof.topY + finH;
      const midY = 0.5 * (rootY + topFinY);
      const halfH = Math.max(0.0005, 0.5 * (topFinY - rootY));
      const halfW = 0.0032;
      const [bi0, bi1, bw0, bw1] = this._computeOarfish12SpineWeight(z);

      for (let ir = 0; ir < rSegs; ir++) {
        const th = (ir / rSegs) * Math.PI * 2;
        const cy = Math.cos(th);
        const sx = Math.sin(th);
        const idx = iz * rSegs + ir;
        positions[idx * 3] = sx * halfW * (cy > 0 ? 0.35 : 1.0);
        positions[idx * 3 + 1] = midY + cy * halfH;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = frac;
        uvs[idx * 2 + 1] = 0.5 + 0.48 * cy;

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
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const irN = (ir + 1) % rSegs;
        const a = iz * rSegs + ir;
        const b = (iz + 1) * rSegs + ir;
        const c = (iz + 1) * rSegs + irN;
        const d = iz * rSegs + irN;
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
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  _buildRibbonEelBodyGeo(mode = 'hairtail') {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._sculptBodyGeo(28, 16, (x, y, z) => [x * 0.12, y * 0.32, z * 2.4], 'side');
    }
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const zSegs = 54;
    const rSegs = 20;
    const ringCnt = zSegs + 1;
    const vCnt = ringCnt * rSegs;
    const positions = new Float32Array(vCnt * 3);
    const uvs = new Float32Array(vCnt * 2);
    const skinIndices = new Uint16Array(vCnt * 4);
    const skinWeights = new Float32Array(vCnt * 4);

    let minZ = Infinity, maxZ = -Infinity;
    for (let iz = 0; iz <= zSegs; iz++) {
      const u = 0.5 - 0.5 * Math.cos((iz / zSegs) * Math.PI);
      const prof = this._ribbonProfileAt(mode, u, smooth01);
      const z = prof.z;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;

      const tailSpan = prof.tailCapSpan || 0.02;
      const noseSpan = prof.noseCapSpan || 0.03;
      const tailCap = u < tailSpan ? Math.sqrt(Math.max(0, 1 - Math.pow((tailSpan - u) / tailSpan, 2))) : 1.0;
      const noseCap = u > (1 - noseSpan) ? Math.sqrt(Math.max(0, 1 - Math.pow((u - (1 - noseSpan)) / noseSpan, 2))) : 1.0;
      const endCap = tailCap * noseCap;

      const midY = 0.5 * (prof.topY + prof.botY);
      const halfH = Math.max(0.0005, 0.5 * (prof.topY - prof.botY) * endCap);
      const halfW = Math.max(0.0004, prof.halfW * endCap);
      const crossExp = prof.crossExp || 0.85;
      const [bi0, bi1, bw0, bw1] = this._computeRibbonSpineWeight(z);

      for (let ir = 0; ir < rSegs; ir++) {
        const th = (ir / rSegs) * Math.PI * 2;
        const cy = Math.cos(th); // +1 등마루, -1 배
        const sx = Math.sin(th); // +1 우측, -1 좌측
        const shapedY = Math.sign(cy) * Math.pow(Math.abs(cy), crossExp);
        const shapedX = Math.sign(sx) * Math.pow(Math.abs(sx), crossExp);
        const idx = iz * rSegs + ir;
        positions[idx * 3] = shapedX * halfW;
        positions[idx * 3 + 1] = midY + shapedY * halfH;
        positions[idx * 3 + 2] = z;

        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = Math.max(0.012, Math.min(0.988, 0.5 + 0.488 * cy));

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

    const spanZ = Math.max(0.001, maxZ - minZ);
    for (let i = 0; i < vCnt; i++) {
      uvs[i * 2] = Math.max(0.008, Math.min(0.992, (positions[i * 3 + 2] - minZ) / spanZ));
    }

    const indices = [];
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const irN = (ir + 1) % rSegs;
        const a = iz * rSegs + ir;
        const b = (iz + 1) * rSegs + ir;
        const c = (iz + 1) * rSegs + irN;
        const d = iz * rSegs + irN;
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
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 은갈치·산갈치·장어 전용: 머리 뒤부터 꼬리 끝까지 단 한 번의 끊김도 없이 하나로 이어져 척추 파동과 동기화되는 연속 등지느러미 리본!
  _buildRibbonContinuousFinGeo(mode = 'hairtail') {
    const THREE = window.THREE;
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._extrudeFinGeo(sh => { sh.moveTo(0.4, 0); sh.lineTo(-0.4, 0.1); sh.lineTo(-0.4, 0); sh.closePath(); }, 0.008, 'yz');
    }
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const uStart = mode === 'oarfish' ? 0.02 : (mode === 'hairtail' ? 0.05 : 0.02);
    const uEnd = mode === 'oarfish' ? 0.93 : (mode === 'hairtail' ? 0.84 : 0.72);
    const baseFinH = mode === 'oarfish' ? 0.094 : (mode === 'hairtail' ? 0.062 : 0.042);
    const zSegs = 46;
    const rSegs = 8;
    const vCnt = (zSegs + 1) * rSegs;
    const positions = new Float32Array(vCnt * 3);
    const uvs = new Float32Array(vCnt * 2);
    const skinIndices = new Uint16Array(vCnt * 4);
    const skinWeights = new Float32Array(vCnt * 4);

    for (let iz = 0; iz <= zSegs; iz++) {
      const frac = iz / zSegs; // 0(꼬리쪽) -> 1(머리쪽)
      const u = uStart + frac * (uEnd - uStart);
      const prof = this._ribbonProfileAt(mode, u, smooth01);
      const z = prof.z;
      const edgeFade = Math.sin(Math.min(1, frac / 0.12) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - frac) / 0.09) * Math.PI * 0.5);
      const finH = baseFinH * (0.28 + 0.72 * Math.pow(frac, 0.52)) * edgeFade;
      const rootY = prof.topY - 0.010;
      const topFinY = prof.topY + finH;
      const midY = 0.5 * (rootY + topFinY);
      const halfH = Math.max(0.0005, 0.5 * (topFinY - rootY));
      const halfW = mode === 'eel' ? 0.006 : 0.0035;
      const [bi0, bi1, bw0, bw1] = this._computeRibbonSpineWeight(z);

      for (let ir = 0; ir < rSegs; ir++) {
        const th = (ir / rSegs) * Math.PI * 2;
        const cy = Math.cos(th);
        const sx = Math.sin(th);
        const idx = iz * rSegs + ir;
        positions[idx * 3] = sx * halfW * (cy > 0 ? 0.45 : 1.0);
        positions[idx * 3 + 1] = midY + cy * halfH;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = frac;
        uvs[idx * 2 + 1] = 0.5 + 0.48 * cy;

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
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const irN = (ir + 1) % rSegs;
        const a = iz * rSegs + ir;
        const b = (iz + 1) * rSegs + ir;
        const c = (iz + 1) * rSegs + irN;
        const d = iz * rSegs + irN;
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
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 해파리 3종(커튼원양해파리·보름달물해파리·심해 유령 여왕해파리) 전용: 16연엽 스캘럽 주름 테두리를 가진 반투명 우산 갓 지오메트리
  _buildJellyBellGeo(mode = 'nettle') {
    const THREE = window.THREE;
    const isMoon = mode === 'moon';
    const isQueen = mode === 'queen';
    const aSegs = 48;
    const rSegs = 18;
    const cols = aSegs + 1;

    const maxR = isMoon ? 0.58 : (isQueen ? 0.53 : 0.50);
    const topY = isMoon ? 0.26 : (isQueen ? 0.45 : 0.40);
    const rimY = isMoon ? -0.015 : -0.045;
    const lappetAmp = isMoon ? 0.008 : (isQueen ? 0.022 : 0.018);

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let ir = 0; ir <= rSegs; ir++) {
      const s = ir / rSegs; // 0(정수리) -> 1(갓 테두리)
      for (let ia = 0; ia <= aSegs; ia++) {
        const uWrap = ia / aSegs;
        const theta = uWrap * Math.PI * 2;
        const lappet = Math.sin(theta * 16);

        let r, py;
        if (isMoon) {
          // 보름달물해파리: 넓고 완만한 투명 접시형 돔
          r = Math.sin(Math.pow(s, 0.86) * Math.PI * 0.5) * maxR * (1 + Math.pow(s, 3.0) * lappet * 0.014);
          py = topY * Math.cos(Math.pow(s, 1.08) * Math.PI * 0.5) + rimY * Math.pow(s, 2.2) + Math.pow(s, 3.5) * lappet * lappetAmp;
        } else {
          // 커튼원양해파리·여왕해파리: 봉긋한 우산 돔 + 아랫단 살짝 오므라드는 스캘럽 꽃잎 테두리
          const domeAngle = Math.pow(s, 0.88) * Math.PI * 0.56;
          r = Math.sin(domeAngle) * maxR * (1 + Math.pow(s, 2.8) * lappet * 0.026);
          const baseDomeY = topY * Math.cos(Math.pow(s, 1.05) * Math.PI * 0.52);
          py = baseDomeY + rimY * Math.pow(s, 2.4) + Math.pow(s, 3.2) * lappet * lappetAmp;
        }
        if (ir === 0) r = 0.0001;

        positions.push(Math.cos(theta) * r, py, Math.sin(theta) * r);
        uvs.push(uWrap, 1 - s);
      }
    }

    for (let ir = 0; ir < rSegs; ir++) {
      for (let ia = 0; ia < aSegs; ia++) {
        const a = ir * cols + ia;
        const b = (ir + 1) * cols + ia;
        const c = (ir + 1) * cols + (ia + 1);
        const d = ir * cols + (ia + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 해파리 전용 4-본 수직 파동 GPU 스키닝 부속지 빌더:
  // 1) 중앙 프릴 레이스 커튼 구완(oralGeo: 하늘하늘한 쉬폰 주름 리본 4갈래)
  // 2) 갓 둘레 미세 테이퍼 실촉수(filGeo: 끝으로 갈수록 바늘처럼 가늘어지는 유려한 실촉수)
  _buildSkinnedJellyAppendagesGeo(mode = 'nettle') {
    const THREE = window.THREE;
    const isMoon = mode === 'moon';
    const isQueen = mode === 'queen';

    const refLen = isMoon ? 0.42 : (isQueen ? 1.48 : 1.18);
    const boneY = [0.0, -0.28 * refLen, -0.60 * refLen, -0.88 * refLen];

    const calcWeights = (py) => {
      const d = Math.max(0, Math.min(1, (-py) / refLen));
      const pos = d * 3.0; // 0..3 across 4 bones
      const idx0 = Math.min(2, Math.floor(pos));
      const idx1 = idx0 + 1;
      const frac = pos - idx0;
      const w1 = frac * frac * (3 - 2 * frac);
      const w0 = 1 - w1;
      return [idx0, w0, idx1, w1];
    };

    // --- 1) 중앙 프릴 레이스 구완(Oral Veil Ribbon Arms) ---
    const oralPos = [];
    const oralUv = [];
    const oralSkinI = [];
    const oralSkinW = [];
    const oralIdx = [];

    const armCount = 4;
    const uSegs = isMoon ? 18 : 28;
    const wSegs = 8;
    const colsW = wSegs + 1;
    const oralLen = isMoon ? 0.38 : (isQueen ? 1.42 : 1.14);
    const maxRibbonW = isMoon ? 0.056 : (isQueen ? 0.126 : 0.110);
    const ruffleCycles = isMoon ? 3.5 : (isQueen ? 7.5 : 6.5);
    const ruffleAmp = isMoon ? 0.014 : (isQueen ? 0.036 : 0.032);

    for (let k = 0; k < armCount; k++) {
      const baseVert = oralPos.length / 3;
      const baseTheta = (k / armCount) * Math.PI * 2 + Math.PI * 0.25;
      const lenVar = 1.0 - (k % 2) * 0.06;

      for (let iu = 0; iu <= uSegs; iu++) {
        const s = iu / uSegs; // 0(갓 아래 중심) -> 1(레이스 끝단)
        const py = 0.05 - s * oralLen * lenVar;
        // 위쪽에서는 살짝 퍼졌다가 아래로 갈수록 우아하게 모이며 흐르는 실루엣
        const centerR = (isMoon ? 0.055 : 0.068)
          + (isMoon ? 0.032 : 0.068) * Math.sin(Math.pow(s, 0.75) * Math.PI * 0.88)
          + 0.016 * Math.sin(s * Math.PI * 2.2 + k * 1.4);
        const twist = baseTheta + s * (isMoon ? 0.45 : 0.95) * (k % 2 === 0 ? 1 : -1);
        const cosT = Math.cos(twist);
        const sinT = Math.sin(twist);
        const cx = cosT * centerR;
        const cz = sinT * centerR;

        // 리본 폭 프로파일: 시작부는 좁고 중앙부에서 풍성한 커튼처럼 펼쳐진 뒤 끝단에서 뾰족하게 소멸
        const bloom = Math.sin(Math.pow(s, 0.62) * Math.PI);
        const halfW = (0.018 * (1 - s) + maxRibbonW * bloom) * (1 - Math.pow(s, 3.2) * 0.92);
        const [b0, bw0, b1, bw1] = calcWeights(py);

        for (let iw = 0; iw <= wSegs; iw++) {
          const wn = (iw / wSegs) * 2 - 1; // -1..+1
          const absW = Math.abs(wn);
          // V자 주름 골 + 바깥 가장자리 하늘하늘한 쉬폰 프릴 물결
          const vFold = (1 - wn * wn) * (isMoon ? 0.012 : 0.024);
          const frillWave = Math.pow(absW, 1.35)
            * Math.sin(s * Math.PI * ruffleCycles + k * 1.5 + (wn >= 0 ? 0.0 : 1.1))
            * ruffleAmp * Math.sin(s * Math.PI);

          const radOff = vFold + frillWave;
          const tangOff = wn * halfW;

          const px = cx + cosT * radOff - sinT * tangOff;
          const pz = cz + sinT * radOff + cosT * tangOff;

          oralPos.push(px, py, pz);
          oralUv.push((wn + 1) * 0.5, 1 - s);
          oralSkinI.push(b0, b1, 0, 0);
          oralSkinW.push(bw0, bw1, 0, 0);
        }
      }

      for (let iu = 0; iu < uSegs; iu++) {
        for (let iw = 0; iw < wSegs; iw++) {
          const a = baseVert + iu * colsW + iw;
          const b = baseVert + (iu + 1) * colsW + iw;
          const c = baseVert + (iu + 1) * colsW + (iw + 1);
          const d = baseVert + iu * colsW + (iw + 1);
          oralIdx.push(a, b, d, b, c, d);
        }
      }
    }

    const oralGeo = new THREE.BufferGeometry();
    oralGeo.setIndex(oralIdx);
    oralGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(oralPos), 3));
    oralGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(oralUv), 2));
    if (THREE.Uint16BufferAttribute && THREE.Float32BufferAttribute) {
      oralGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(oralSkinI, 4));
      oralGeo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(oralSkinW), 4));
    }
    oralGeo.computeVertexNormals();
    if (oralGeo.computeBoundingBox) oralGeo.computeBoundingBox();
    if (oralGeo.computeBoundingSphere) oralGeo.computeBoundingSphere();

    // --- 2) 갓 테두리 미세 테이퍼 실촉수(Marginal Silk Filaments) ---
    const filPos = [];
    const filUv = [];
    const filSkinI = [];
    const filSkinW = [];
    const filIdx = [];

    const filCount = isMoon ? 24 : 16;
    const fSegs = isMoon ? 10 : 18;
    const fSides = 5;
    const colsF = fSides + 1;
    const rimR = isMoon ? 0.535 : (isQueen ? 0.475 : 0.448);
    const baseFilLen = isMoon ? 0.24 : (isQueen ? 1.38 : 1.06);
    const rStart = isMoon ? 0.0052 : (isQueen ? 0.0082 : 0.0074);
    const rEnd = 0.0007;

    for (let i = 0; i < filCount; i++) {
      const baseVert = filPos.length / 3;
      const ang = (i / filCount) * Math.PI * 2 + (isMoon ? 0.06 : 0.19);
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // 자연스러운 비대칭 촉수 길이 리듬 (기계적인 일자 절단 느낌 해소)
      const lenMult = 0.76 + 0.26 * (0.5 + 0.5 * Math.sin(i * 2.3 + 0.7));
      const fLen = baseFilLen * lenMult;

      for (let iu = 0; iu <= fSegs; iu++) {
        const s = iu / fSegs;
        const py = (isMoon ? -0.01 : -0.03) - s * fLen;
        const swayR = rimR + Math.sin(s * Math.PI * 1.65 + i * 1.1) * (isMoon ? 0.012 : 0.028) - Math.pow(s, 1.8) * (isMoon ? 0.008 : 0.035);
        const tangSway = Math.cos(s * Math.PI * 1.4 + i * 1.7) * (isMoon ? 0.008 : 0.022) * s;

        const cx = cosA * swayR - sinA * tangSway;
        const cz = sinA * swayR + cosA * tangSway;
        const rad = iu === fSegs ? 0.0002 : (rStart * Math.pow(1 - s, 1.25) + rEnd * s);
        const [b0, bw0, b1, bw1] = calcWeights(py);

        for (let is = 0; is <= fSides; is++) {
          const th = (is / fSides) * Math.PI * 2;
          const c = Math.cos(th);
          const sn = Math.sin(th);
          const nx = cosA * c - sinA * sn;
          const nz = sinA * c + cosA * sn;
          filPos.push(cx + nx * rad, py, cz + nz * rad);
          filUv.push(is / fSides, 1 - s);
          filSkinI.push(b0, b1, 0, 0);
          filSkinW.push(bw0, bw1, 0, 0);
        }
      }

      for (let iu = 0; iu < fSegs; iu++) {
        for (let is = 0; is < fSides; is++) {
          const a = baseVert + iu * colsF + is;
          const b = baseVert + (iu + 1) * colsF + is;
          const c = baseVert + (iu + 1) * colsF + (is + 1);
          const d = baseVert + iu * colsF + (is + 1);
          filIdx.push(a, b, d, b, c, d);
        }
      }
    }

    const filGeo = new THREE.BufferGeometry();
    filGeo.setIndex(filIdx);
    filGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(filPos), 3));
    filGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(filUv), 2));
    if (THREE.Uint16BufferAttribute && THREE.Float32BufferAttribute) {
      filGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(filSkinI, 4));
      filGeo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(filSkinW), 4));
    }
    filGeo.computeVertexNormals();
    if (filGeo.computeBoundingBox) filGeo.computeBoundingBox();
    if (filGeo.computeBoundingSphere) filGeo.computeBoundingSphere();

    return { oralGeo, filGeo, boneY };
  }

  // 심해 덤보문어(Grimpoteuthis) 및 흡혈오징어(Vampyroteuthis) 전용 25-Bone 무봉제 종(Bell) + 물결 우산 망토 지오메트리
  _buildDumboJellyBellGeo(mode = 'dumbo') {
    const THREE = window.THREE;
    const isVamp = mode === 'vampiresquid';
    if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
      return this._buildSkinnedOctopusGeo('dumbo');
    }
    const aSegs = 64;
    const sSegs = 34;
    const innerRows = 6;
    const totalRows = sSegs + 1 + innerRows;
    const cols = aSegs + 1;

    const positions = [];
    const uvs = [];
    const skinIdx = [];
    const skinWgt = [];
    const indices = [];

    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / Math.max(1e-5, b - a)));
      return t * t * (3 - 2 * t);
    };

    const pushVert = (px, py, pz, u, v, i0, w0, i1, w1, i2 = 0, w2 = 0, i3 = 0, w3 = 0) => {
      positions.push(px, py, pz);
      uvs.push(u, v);
      const sum = (w0 + w1 + w2 + w3) || 1;
      skinIdx.push(i0, i1, i2, i3);
      skinWgt.push(w0 / sum, w1 / sum, w2 / sum, w3 / sum);
    };

    for (let ir = 0; ir < totalRows; ir++) {
      const isInner = ir > sSegs;
      const s = isInner ? 1.0 : (ir / sSegs);
      const innerT = isInner ? (ir - sSegs) / innerRows : 0;

      for (let ia = 0; ia <= aSegs; ia++) {
        const uWrap = ia / aSegs;
        const theta = (uWrap - 0.5) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // 8개 다리 방위(k=0..7, thetaK = -PI + (k + 0.5) * PI/4)에 맞춘 별꽃·박쥐날개 우산 능선과 스캘럽 아치
        const starAlign = 0.5 + 0.5 * Math.cos(8 * (theta - Math.PI / 8));
        const armRib = Math.pow(starAlign, isVamp ? 2.5 : 1.85);
        const valley = 1.0 - starAlign;

        const computeOuterRim = (sVal) => {
          if (isVamp) {
            if (sVal <= 0.48) {
              const uBell = sVal / 0.48;
              const dome = Math.sin(Math.pow(uBell, 0.72) * Math.PI * 0.60);
              const neckPinch = 1.0 - 0.082 * Math.exp(-Math.pow((sVal - 0.455) / 0.072, 2.0));
              const rr = sVal <= 1e-4 ? 0.0001 : (0.014 + 0.215 * dome * neckPinch);
              const yy = 0.64 - 0.54 * Math.pow(uBell, 1.28);
              return [rr, yy];
            }
            const uSkirt = (sVal - 0.48) / 0.52;
            const easeS = uSkirt * uSkirt * (3 - 2 * uSkirt);
            const neckPinchEdge = 1.0 - 0.082 * Math.exp(-Math.pow((0.48 - 0.455) / 0.072, 2.0));
            const bellEdgeR = 0.014 + 0.215 * Math.sin(Math.PI * 0.60) * neckPinchEdge;
            const skirtFlare = 0.138 * Math.sin(Math.min(1, uSkirt * 1.08) * Math.PI * 0.52);
            // 우아하게 아래로 드리워진 벨벳 다리 능선과 부드러운 초승달 스캘럽 막 (과도한 옆퍼짐 억제)
            const ridgeProm = (0.036 + 0.058 * Math.pow(uSkirt, 1.45)) * armRib * smooth01(0.06, 0.92, uSkirt);
            const webScallopIn = 0.032 * Math.pow(valley, 1.35) * Math.pow(uSkirt, 1.5);
            const tipOut = uSkirt > 0.74 ? Math.sin(((uSkirt - 0.74) / 0.26) * Math.PI * 0.65) * 0.032 * armRib : 0;
            const rr = bellEdgeR + skirtFlare + ridgeProm - webScallopIn + tipOut;
            const batArchUp = Math.pow(valley, 1.35) * 0.148 * Math.pow(uSkirt, 1.35);
            const armDrop = 0.062 * armRib * easeS;
            const yy = 0.10 - 0.40 * Math.pow(uSkirt, 0.94) - armDrop + batArchUp;
            return [rr, yy];
          }
          // 덤보문어: 세로로 도톰하고 귀여운 아기 문어 돔 머리 + 포근하게 이어지는 아담한 종 모양 치마 + 끝단 컬
          if (sVal <= 0.54) {
            const uBell = sVal / 0.54;
            const dome = Math.sin(Math.pow(uBell, 0.70) * Math.PI * 0.60);
            const rr = sVal <= 1e-4 ? 0.0001 : (0.014 + 0.220 * dome);
            const yy = 0.58 - 0.48 * Math.pow(uBell, 1.26);
            return [rr, yy];
          }
          const uSkirt = (sVal - 0.54) / 0.46;
          const easeS = uSkirt * uSkirt * (3 - 2 * uSkirt);
          const bellEdgeR = 0.014 + 0.220 * Math.sin(Math.PI * 0.60);
          const skirtFlare = 0.088 * Math.sin(Math.min(1, uSkirt * 1.08) * Math.PI * 0.52);
          const lobeR = (0.030 + 0.052 * Math.pow(uSkirt, 1.50)) * armRib * smooth01(0.10, 0.94, uSkirt);
          const scallopIn = 0.026 * Math.pow(valley, 1.3) * Math.pow(uSkirt, 1.4);
          const curlOut = uSkirt > 0.72 ? Math.sin(((uSkirt - 0.72) / 0.28) * Math.PI * 0.88) * (0.016 + 0.052 * armRib) : 0;
          const rr = bellEdgeR + skirtFlare + lobeR - scallopIn + curlOut;
          const scallopUp = Math.pow(valley, 1.3) * 0.095 * Math.pow(uSkirt, 1.3);
          const curlUp = uSkirt > 0.72 ? Math.pow((uSkirt - 0.72) / 0.28, 1.65) * (0.018 + 0.068 * armRib) : 0;
          const yy = 0.10 - 0.31 * Math.pow(uSkirt, 0.92) - 0.048 * armRib * easeS + scallopUp + curlUp;
          return [rr, yy];
        };

        let r = 0.0001;
        let py = 0.58;

        if (!isInner) {
          const [rr, yy] = computeOuterRim(ir === 0 ? 0 : s);
          r = rr;
          py = yy;
        } else {
          const [edgeR, rimY] = computeOuterRim(1.0);
          r = Math.max(0.0001, edgeR * (1 - Math.pow(innerT, 0.85)));
          py = rimY + (isVamp ? 0.28 : 0.24) * Math.sin(innerT * Math.PI * 0.5);
        }

        const px = sinT * r * 1.03;
        const pz = cosT * r;

        // 25-Bone(0: mantleRoot, 각 다리 k: base=1+k*3, mid=2+k*3, tip=3+k*3) 부드러운 3단 연속 커브 스키닝!
        const rawSector = ((theta + Math.PI) / (Math.PI * 2)) * 8 - 0.5;
        const k0 = ((Math.floor(rawSector) % 8) + 8) % 8;
        const k1 = (k0 + 1) % 8;
        const frac = rawSector - Math.floor(rawSector);
        const wK0 = 1 - frac;
        const wK1 = frac;

        const base0 = 1 + k0 * 3, mid0 = 2 + k0 * 3, tip0 = 3 + k0 * 3;
        const base1 = 1 + k1 * 3, mid1 = 2 + k1 * 3, tip1 = 3 + k1 * 3;

        let i0 = 0, w0 = 1, i1 = 0, w1 = 0, i2 = 0, w2 = 0, i3 = 0, w3 = 0;
        if (!isInner) {
          if (s <= 0.34) {
            i0 = 0; w0 = 1;
          } else if (s <= 0.64) {
            const blend = smooth01(0.34, 0.64, s);
            i0 = 0; w0 = 1 - blend;
            i1 = base0; w1 = blend * wK0;
            i2 = base1; w2 = blend * wK1;
          } else if (s <= 0.85) {
            const blend = smooth01(0.64, 0.85, s);
            i0 = base0; w0 = (1 - blend) * wK0;
            i1 = base1; w1 = (1 - blend) * wK1;
            i2 = mid0; w2 = blend * wK0;
            i3 = mid1; w3 = blend * wK1;
          } else {
            const blend = smooth01(0.85, 1.0, s);
            i0 = mid0; w0 = (1 - blend) * wK0;
            i1 = mid1; w1 = (1 - blend) * wK1;
            i2 = tip0; w2 = blend * wK0;
            i3 = tip1; w3 = blend * wK1;
          }
        } else {
          // 안쪽 밑면: 가장자리(tip/mid)에서 중심(mantleRoot)으로 매끄럽게 복귀
          const ret = smooth01(0.0, 0.85, innerT);
          i0 = 0; w0 = ret;
          i1 = tip0; w1 = (1 - ret) * 0.65 * wK0;
          i2 = mid0; w2 = (1 - ret) * 0.35 * wK0;
          i3 = tip1; w3 = (1 - ret) * wK1;
        }

        const vTex = isInner ? Math.max(0.04, 0.36 * (1 - innerT)) : (0.98 - s * 0.60);
        pushVert(px, py, pz, uWrap, vTex, i0, w0, i1, w1, i2, w2, i3, w3);
      }
    }

    for (let ir = 0; ir < totalRows - 1; ir++) {
      for (let ia = 0; ia < aSegs; ia++) {
        const a = ir * cols + ia;
        const b = (ir + 1) * cols + ia;
        const c = (ir + 1) * cols + (ia + 1);
        const d = ir * cols + (ia + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWgt, 4));
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 심해 덤보문어 전용 도톰하고 매끄러운 3D 복숭아·주걱 유선형 귀 날개 지오메트리 (SphereGeometry 반경 0.5 정규화 보정)
  _buildDumboEarPartGeo(isTip = false) {
    return this._sculptBodyGeo(22, 16, (x, y, z) => {
      // _sculptBodyGeo 내부 기본 구체가 반지름 0.5(-0.5..+0.5)이므로 0..1 및 -1..+1로 정확히 정규화
      const u = Math.max(0.0, Math.min(1.0, x + 0.5));
      const zn = z * 2.0;
      const yn = y * 2.0;
      if (!isTip) {
        const w = 0.095 + 0.058 * Math.sin(u * Math.PI * 0.85);
        const thick = (0.044 - 0.018 * u) * (0.68 + 0.32 * Math.cos(zn * Math.PI * 0.45));
        const px = -0.055 + u * 0.24;
        const py = yn * thick + 0.014 * Math.sin(u * Math.PI);
        const pz = zn * w - 0.016 * u;
        return [px, py, pz];
      } else {
        const spoon = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.96);
        const w = 0.145 * (0.38 + 0.62 * spoon);
        const thick = 0.030 * (1.0 - u * 0.55);
        const px = -0.045 + u * 0.21;
        const py = yn * thick + 0.018 * Math.sin(u * Math.PI * 0.8);
        const pz = zn * w - 0.022 * u * u;
        return [px, py, pz];
      }
    }, 'side');
  }

  // [신규 1 · v655 하이엔드 리디자인] 통안어(Barreleye): 몸통과 투명 수정 두개골 돔이 하나의 유려한 물방울 유선형으로 이어지는 파라메트릭 로프팅 구조
  _buildBarreleyeBodyGeo() {
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3.0 - 2.0 * t);
    };
    return this._sculptBodyGeo(36, 24, (x, y, z) => {
      const zn = Math.max(-1.0, Math.min(1.0, z * 2.0));
      const u = (zn + 1.0) * 0.5; // 0(꼬리끝) .. 1(입끝)
      const pz = -0.58 + u * 1.12; // -0.58 .. +0.54
      const theta = Math.atan2(y, x);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const tailCap = u < 0.03 ? Math.sqrt(Math.max(0, u / 0.03)) : 1.0;
      const noseCap = u > 0.965 ? Math.sqrt(Math.max(0, (1.0 - u) / 0.035)) : 1.0;
      const cap = tailCap * noseCap;

      const fullW = (0.022 + 0.178 * Math.sin(Math.pow(u, 0.72) * Math.PI)) * cap;
      const fullH = (0.028 + 0.225 * Math.sin(Math.pow(u, 0.70) * Math.PI)) * cap;

      let px = cosT * fullW;
      let py = sinT * fullH;

      // 머리 상단 투명 두개골 창 영역(u > 0.50 && sinT > -0.05): 불투명 근육 몸통이 보트형 안와 바닥으로 단차 없이 내려가 내부 경통 눈이 훤히 비치게 성형
      if (u > 0.50 && u < 0.965 && sinT > -0.05) {
        const foreW = smooth01(0.50, 0.64, u);
        const snoutClose = 1.0 - smooth01(0.89, 0.96, u);
        const rimW = smooth01(-0.05, 0.22, sinT);
        const wCradle = foreW * snoutClose * rimW;
        const cradleY = (-0.015 + 0.035 * cosT * cosT) * cap;
        py = py * (1.0 - wCradle) + cradleY * wCradle;
      }

      // 주둥이 끝(u > 0.88) 통안어 특유의 작고 얌전한 입매 윤곽
      if (u > 0.88) {
        const mFrac = (u - 0.88) / 0.12;
        py += 0.014 * Math.sin(mFrac * Math.PI) * (sinT < 0 ? 0.6 : -0.25) * cap;
      }

      return [px, py, pz];
    }, 'side');
  }

  // [v665 전면 리디자인] 심해 초롱아귀(Footballfish): 동글동글 복주머니 공 체형 + 위로 들린 도톰한 주걱턱 & 반갑게 "아~" 벌린 귀여운 동그란 입 오목 홈
  _buildAnglerBodyGeo() {
    const THREE = window.THREE;
    const zSegs = 44;
    const rSegs = 32;
    const positions = [];
    const uvs = [];
    const indices = [];

    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / Math.max(1e-5, b - a)));
      return t * t * (3.0 - 2.0 * t);
    };

    const minZ = -0.46;
    const maxZ = 0.47;
    const spanZ = maxZ - minZ;

    for (let iz = 0; iz <= zSegs; iz++) {
      const u = iz / zSegs; // 0(짧은 꼬리자루 z=-0.46) .. 1(주걱턱 선단 z=+0.47)
      for (let ir = 0; ir <= rSegs; ir++) {
        const theta = (ir / rSegs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let pz = minZ + u * spanZ;
        const tailCap = iz === 0 ? 0.0002 : (u < 0.045 ? Math.pow(Math.max(0, u / 0.045), 0.48) : 1.0);
        const frontCap = iz === zSegs ? 0.0002 : (u > 0.945 ? Math.pow(Math.max(0, (1.0 - u) / 0.055), 0.45) : 1.0);
        const cap = tailCap * frontCap;

        // 통통한 밤톨·복주머니 공 볼륨 (가로 반폭 최대 0.30, 세로 반높이 최대 0.34)
        const roundCurve = Math.sin(Math.pow(u, 0.72) * Math.PI);
        const peduncleBlend = 0.24 + 0.76 * smooth01(0.04, 0.34, u);
        const chubbyCheek = 1.0 + 0.08 * smooth01(0.52, 0.82, u) * (1.0 - smooth01(0.88, 1.0, u)) * cosT * cosT;

        const halfW = (0.028 + 0.276 * Math.pow(roundCurve, 0.82)) * peduncleBlend * chubbyCheek * cap;
        const halfH = (0.032 + 0.312 * Math.pow(roundCurve, 0.80)) * (0.28 + 0.72 * smooth01(0.04, 0.32, u)) * cap;

        let px = cosT * halfW;
        let py = sinT * halfH;

        // 포동포동한 둥근 배와 부드러운 이마 곡선
        if (sinT < 0) {
          py -= 0.028 * smooth01(0.28, 0.72, u) * (1.0 - smooth01(0.84, 0.98, u)) * (-sinT) * cap;
        } else {
          py += 0.018 * Math.sin(u * Math.PI) * sinT * cap;
        }

        // 전방(u > 0.72): 위로 비스듬히 들린 도톰한 주걱턱(Upturned Chubby Chin) + 동그랗게 살짝 벌린 귀여운 입 오목 홈
        if (u > 0.72) {
          const jawT = smooth01(0.72, 0.95, u);
          if (sinT < 0.12) {
            const chinMask = smooth01(0.12, -0.52, sinT) * (1.0 - 0.35 * cosT * cosT);
            py += 0.062 * jawT * chinMask * cap;
            pz += 0.044 * jawT * chinMask * cap;
            px *= (1.0 + 0.06 * jawT * chinMask);
          }

          // "아~" 하고 반갑게 벌린 동그란 아기 입 오목부(mouth hollow) & 통통한 입술 쿠션
          const mOpenT = smooth01(0.80, 0.98, u);
          const mEllip = Math.hypot(cosT / 0.46, (sinT - 0.03) / 0.28);
          if (mEllip < 1.0) {
            const hollow = Math.cos(mEllip * Math.PI * 0.5);
            pz -= 0.105 * mOpenT * hollow * hollow;
          }
          const lipRing = Math.exp(-Math.pow((mEllip - 1.02) / 0.22, 2.0));
          pz += 0.018 * jawT * lipRing * cap;
          py += (sinT >= 0.03 ? 0.010 : -0.010) * jawT * lipRing * cap;
        }

        positions.push(px, py, pz);
        const uTex = Math.max(0.0, Math.min(1.0, (pz - minZ) / spanZ));
        const vTex = Math.max(0.02, Math.min(0.98, 0.5 + py / 0.72));
        uvs.push(uTex, vTex);
      }
    }

    const rowStride = rSegs + 1;
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const a = iz * rowStride + ir;
        const b = (iz + 1) * rowStride + ir;
        const c = (iz + 1) * rowStride + (ir + 1);
        const d = iz * rowStride + (ir + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 초롱아귀 전용 동글동글 통통한 우유빛 조개 손부채 & 둥근 부채 꼬리 지오메트리 (방사형 부채살 주름 포함)
  _buildAnglerFanGeo(mode = 'hand') {
    const isTail = mode === 'tail';
    const isSmall = mode === 'small';
    const geo = this._sculptBodyGeo(24, 18, (x, y, z) => {
      const zn = Math.max(-1.0, Math.min(1.0, z * 2.0));
      const u = (1.0 - zn) * 0.5; // 0(뿌리) .. 1(둥근 부채 끝)
      const theta = Math.atan2(y, x);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const rootCap = u < 0.05 ? Math.sqrt(Math.max(0, u / 0.05)) : 1.0;
      const tipCap = u > 0.92 ? Math.sqrt(Math.max(0, (1.0 - u) / 0.08)) : 1.0;
      const fanCurve = Math.sin(Math.pow(u, 0.58) * Math.PI * 0.88);
      const scallopRim = 1.0 + 0.055 * Math.cos(sinT * (isTail ? 20.0 : 14.0)) * Math.pow(u, 1.4);
      const pleatRipple = 1.0 + 0.28 * Math.cos(sinT * (isTail ? 20.0 : 14.0)) * u;

      if (isTail) {
        // 갈라짐 없는 크고 동그란 우유빛 부채꼴 꼬리 (-Z 방향 전개)
        const spanH = (0.058 + 0.205 * fanCurve) * scallopRim * tipCap * rootCap;
        const thickX = (0.022 * (1.0 - u * 0.68)) * pleatRipple * tipCap * rootCap;
        return [cosT * thickX, sinT * spanH, -u * 0.30];
      }
      if (isSmall) {
        // 꼬리 바로 앞 등·배에 앙증맞게 달리는 작은 둥근 우유빛 부채 지느러미
        const spanH = (0.036 + 0.095 * fanCurve) * scallopRim * tipCap * rootCap;
        const thickX = (0.016 * (1.0 - u * 0.65)) * pleatRipple * tipCap * rootCap;
        return [cosT * thickX, sinT * spanH, -u * 0.18];
      }
      // 동글동글하고 통통한 아기 손부채 가슴지느러미 (+X 바깥·뒤쪽으로 둥글게 펼쳐짐)
      const spanY = (0.042 + 0.118 * fanCurve) * scallopRim * tipCap * rootCap;
      const thickZ = (0.022 * (1.0 - u * 0.62)) * pleatRipple * tipCap * rootCap;
      return [u * 0.215, sinT * spanY, cosT * thickZ - u * 0.045];
    }, 'side');

    const uvAttr = geo.attributes && geo.attributes.uv;
    const posAttr = geo.attributes && geo.attributes.position;
    if (uvAttr && posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const distOut = mode === 'hand' ? Math.max(0, Math.min(1, vx / 0.215)) : Math.max(0, Math.min(1, -vz / (isTail ? 0.30 : 0.18)));
        const maxSpan = isTail ? 0.26 : (isSmall ? 0.13 : 0.16);
        const uFan = Math.max(0.02, Math.min(0.98, 0.5 + vy / (maxSpan * 2.05)));
        uvAttr.setXY(i, uFan, distOut);
      }
      uvAttr.needsUpdate = true;
    }
    return geo;
  }

  _buildBarreleyeDomeGeo() {
    const smooth01 = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3.0 - 2.0 * t);
    };
    return this._sculptBodyGeo(32, 22, (x, y, z) => {
      const zn = Math.max(-1.0, Math.min(1.0, z * 2.0));
      const tZ = (zn + 1.0) * 0.5;
      const u = 0.48 + tZ * 0.50; // 몸통 외곽선 u = 0.48 ~ 0.98 구간과 100% 연속 일치
      const pz = -0.58 + u * 1.12;
      const theta = Math.atan2(y, x);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const backCap = tZ < 0.04 ? Math.sqrt(Math.max(0, tZ / 0.04)) : 1.0;
      const noseCap = u > 0.965 ? Math.sqrt(Math.max(0, (0.982 - u) / 0.017)) : 1.0;
      const shellScale = 1.008 * noseCap;

      const fullW = (0.022 + 0.178 * Math.sin(Math.pow(u, 0.72) * Math.PI)) * shellScale;
      const fullH = (0.028 + 0.225 * Math.sin(Math.pow(u, 0.70) * Math.PI)) * shellScale;

      if (sinT >= -0.06) {
        const seamBlend = smooth01(0.48, 0.56, u);
        const topY = sinT * fullH;
        const backSpineY = sinT * fullH * 0.985;
        return [cosT * fullW * (0.98 + 0.02 * backCap), backSpineY * (1.0 - seamBlend) + topY * seamBlend, pz];
      }

      // 하부(-0.06 미만)는 불투명 아가미·안와 바닥선 안쪽으로 얇게 말아 넣어 들뜸 현상 0% 달성
      const tuck = Math.max(0, (-0.06 - sinT) / 0.94);
      const px = cosT * fullW * (1.0 - 0.35 * tuck);
      const floorY = (-0.06 * fullH) * (1.0 - tuck) + (-0.012) * tuck;
      return [px, floorY, pz];
    }, 'side');
  }

  // [신규 2 · v655 하이엔드 리디자인] 무지개 빗해파리(Comb Jelly): 구형 상단 돔과 꽃잎형 양갈래 구엽(Oral lobes), 8줄 섬모 능선을 지닌 투구빗해파리 곡면
  _buildCombJellyBodyGeo() {
    return this._sculptBodyGeo(40, 30, (x, y, z) => {
      const yn = Math.max(-1.0, Math.min(1.0, y * 2.0));
      const v = (yn + 1.0) * 0.5; // v = 1 둥근 상단 정점, v = 0 하단 구엽 끝
      const ang = Math.atan2(x, z);
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);

      const bellEnv = Math.pow(Math.sin(Math.pow(v, 0.68) * Math.PI), 0.62);
      const rib8 = Math.pow(0.5 + 0.5 * Math.cos(ang * 8.0), 6.0) * 0.016 * bellEnv;

      const lobeFactor = v < 0.35 ? ((0.35 - v) / 0.35) : 0.0;
      const absDx = Math.abs(dirX);
      const baseRx = (0.258 * bellEnv + rib8) * (1.0 + 0.28 * lobeFactor * absDx) + 0.016 * lobeFactor * absDx;
      const baseRz = (0.218 * bellEnv + rib8) * (1.0 - 0.18 * lobeFactor);

      const px = dirX * baseRx;
      const pz = dirZ * baseRz;
      const lobeDrop = lobeFactor * lobeFactor * 0.115 * (dirX * dirX - 0.34 * dirZ * dirZ);
      const py = -0.41 + v * 0.85 - lobeDrop;
      return [px, py, pz];
    }, 'top');
  }

  // [v673 전면 재조각] 실러캔스(Coelacanth): 고생대 경사 갑주 두상·입매 홈·아가미 덮개판(z=+0.74) ~ 당당한 등마루 몸통 ~ 선명한 3엽 꼬리·돌출 보조엽(z=-1.08) 일체형 5-Bone 지오메트리
  _buildCoelacanthBodyGeo() {
    const THREE = window.THREE;
    const zSegs = 56;
    const rSegs = 30;
    const positions = [];
    const uvs = [];
    const indices = [];

    const smooth01 = (a, b, val) => {
      const t = Math.max(0, Math.min(1, (val - a) / Math.max(1e-5, b - a)));
      return t * t * (3 - 2 * t);
    };

    const minZ = -1.08;
    const maxZ = 0.74;
    const spanZ = maxZ - minZ;

    for (let iz = 0; iz <= zSegs; iz++) {
      const u = iz / zSegs; // 0(3엽 꼬리 맨 끝) .. 1(갑주 주둥이 코끝)
      for (let ir = 0; ir <= rSegs; ir++) {
        const theta = (ir / rSegs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let px = 0;
        let py = 0;
        let pz = 0;

        if (u >= 0.30) {
          // 1) 두꺼운 근육질 꼬리자루(z=-0.52) -> 우람한 등마루 몸통 -> 경사 이마 & 묵직한 하악의 고생대 두상(z=+0.74)
          const tBody = (u - 0.30) / 0.70; // 0 .. 1
          pz = -0.52 + tBody * 1.26;

          const snoutTaper = iz === zSegs
            ? 0.0002
            : (tBody > 0.76 ? Math.pow(Math.max(0, (1.0 - tBody) / 0.24), 0.54) : 1.0);

          const foreheadSlope = (sinT > 0)
            ? (1.0 - 0.34 * smooth01(0.54, 0.98, tBody))
            : (1.0 + 0.14 * smooth01(0.60, 0.88, tBody) * (1.0 - smooth01(0.90, 1.0, tBody)));

          const bodyArch = Math.sin(Math.pow(tBody, 0.78) * Math.PI);
          const rawH = 0.142 + 0.128 * bodyArch;
          const halfH = rawH * snoutTaper;
          const centerY = -0.028 * smooth01(0.58, 0.96, tBody) * snoutTaper;

          // 단단한 아가미 덮개판(tBody≈0.63) 융기와 아가미 뒷틈(tBody≈0.705) 단차
          const operculumRidge = 1.0
            + 0.18 * Math.exp(-Math.pow((tBody - 0.63) / 0.075, 2.0)) * (0.4 + 0.6 * cosT * cosT)
            - 0.05 * Math.exp(-Math.pow((tBody - 0.705) / 0.028, 2.0));

          // 다물어진 큰 고대어 입매 홈(Jaw Cleft Groove: tBody 0.77~0.995, sinT≈-0.08)
          const jawSpan = smooth01(0.76, 0.81, tBody) * (1.0 - smooth01(0.985, 1.0, tBody));
          const jawGroove = 1.0 - 0.13 * jawSpan * Math.exp(-Math.pow((sinT + 0.08) / 0.068, 2.0));

          const halfW = (0.072 + 0.070 * Math.sin(Math.pow(tBody, 0.80) * Math.PI) + 0.016 * smooth01(0.58, 0.92, tBody))
            * operculumRidge * jawGroove * snoutTaper;

          px = cosT * halfW;
          py = centerY + sinT * halfH * foreheadSlope;
        } else {
          // 2) 일체형 3엽 꼬리지느러미: 당당한 상·하 부채엽 + 깊은 V자 갈라짐(0.135) + 정중앙 돌출 보조 꼬리엽(Epicaudal lobe, +0.17 돌출)
          const tTail = (0.30 - u) / 0.30; // 0(z=-0.52) .. 1(꼬리 끝단)
          const centerLobe = Math.exp(-Math.pow(sinT / 0.155, 2.0));
          const cleftNotch = Math.exp(-Math.pow((Math.abs(sinT) - 0.28) / 0.092, 2.0));

          const reach = 0.39 + 0.17 * centerLobe * Math.pow(tTail, 0.35) - 0.135 * cleftNotch * Math.pow(tTail, 0.55);
          pz = -0.52 - tTail * reach;

          const tipClose = iz === 0
            ? 0.0002
            : (tTail > 0.82 ? Math.pow(Math.max(0, (1.0 - tTail) / 0.18), 0.46) : 1.0);

          const fanFlare = Math.sin(Math.min(1.0, Math.pow(tTail, 0.66) * 0.96) * Math.PI);
          const rawTailH = (0.142 + 0.114 * fanFlare) * (1.0 - 0.56 * centerLobe * smooth01(0.48, 0.96, tTail));
          const halfH = rawTailH * tipClose;

          const spineCore = Math.exp(-Math.pow(sinT / 0.22, 2.0));
          const blendThin = 1.0 - Math.pow(1.0 - tTail, 1.35);
          const baseThin = 0.072 * (1.0 - blendThin) + (0.012 + 0.016 * spineCore) * blendThin;
          const rayRipple = 1.0 + 0.24 * Math.cos(sinT * 28.0) * smooth01(0.14, 0.85, tTail) * (1.0 - 0.45 * spineCore);
          const halfW = baseThin * rayRipple * tipClose;

          px = cosT * halfW;
          py = sinT * halfH;
        }

        positions.push(px, py, pz);
        const uTex = Math.max(0.0, Math.min(1.0, (pz - minZ) / spanZ));
        const vTex = Math.max(0.02, Math.min(0.98, 0.5 + py / 0.56));
        uvs.push(uTex, vTex);
      }
    }

    const rowStride = rSegs + 1;
    for (let iz = 0; iz < zSegs; iz++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const a = iz * rowStride + ir;
        const b = (iz + 1) * rowStride + ir;
        const c = (iz + 1) * rowStride + (ir + 1);
        const d = iz * rowStride + (ir + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();

    // 5-Bone 연속 스키닝 가중치 부여 (b0: z=0.32 -> b1: z=0.04 -> b2: z=-0.26 -> b3: z=-0.56 -> b4: z=-0.82)
    const pos = geo.attributes.position;
    const vCount = pos.count;
    const sIdx = new Uint16Array(vCount * 4);
    const sWgt = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      const vz = pos.getZ(i);
      let idx0 = 0, idx1 = 1, w0 = 1, w1 = 0;
      if (vz >= 0.32) {
        idx0 = 0; idx1 = 1; w0 = 1; w1 = 0;
      } else if (vz >= 0.04) {
        const sm = smooth01(0.32, 0.04, vz);
        const t = (0.32 - vz) / 0.28;
        const w = t * t * (3 - 2 * t);
        idx0 = 0; idx1 = 1; w0 = 1 - w; w1 = w;
        void sm;
      } else if (vz >= -0.26) {
        const t = (0.04 - vz) / 0.30;
        const w = t * t * (3 - 2 * t);
        idx0 = 1; idx1 = 2; w0 = 1 - w; w1 = w;
      } else if (vz >= -0.56) {
        const t = (-0.26 - vz) / 0.30;
        const w = t * t * (3 - 2 * t);
        idx0 = 2; idx1 = 3; w0 = 1 - w; w1 = w;
      } else {
        const t = Math.min(1, (-0.56 - vz) / 0.36);
        const w = t * t * (3 - 2 * t);
        idx0 = 3; idx1 = 4; w0 = 1 - w; w1 = w;
      }
      sIdx[i * 4] = idx0;
      sIdx[i * 4 + 1] = idx1;
      sIdx[i * 4 + 2] = 0;
      sIdx[i * 4 + 3] = 0;
      sWgt[i * 4] = w0;
      sWgt[i * 4 + 1] = w1;
      sWgt[i * 4 + 2] = 0;
      sWgt[i * 4 + 3] = 0;
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sWgt, 4));
    return geo;
  }

  _buildCoelacanthTailGeo() {
    return null;
  }

  // 실러캔스 제1등지느러미 전용 (1.5배 확대): 육질 자루 없이 등마루에서 당당하게 펼쳐지는 8줄 방사형 가시 기조 부채 지느러미
  _buildCoelacanthFirstDorsalGeo() {
    const geo = this._sculptBodyGeo(28, 18, (x, y, z) => {
      const zn = Math.max(-1.0, Math.min(1.0, z * 2.0));
      const uSpan = (zn + 1.0) * 0.5; // 0(뒤쪽 기조) .. 1(앞쪽 첫 가시 기조)
      const yn = Math.max(-1.0, Math.min(1.0, y * 2.0));
      const vHeight = (yn + 1.0) * 0.5; // 0(등마루 뿌리) .. 1(부채 테두리 끝)
      const xn = Math.max(-1.0, Math.min(1.0, x * 2.0));

      const rootZ = -0.14 + uSpan * 0.28;
      const tipZ = -0.22 + uSpan * 0.30;
      const archH = 0.055 + 0.250 * Math.sin(Math.pow(uSpan, 0.62) * Math.PI * 0.92);
      const rayCos = Math.cos(uSpan * Math.PI * 14.0);
      const raySpine = Math.pow(0.5 + 0.5 * rayCos, 1.8);
      const notchRim = 1.0 - 0.085 * (1.0 - raySpine) * Math.pow(vHeight, 2.0);
      const curH = vHeight * archH * notchRim;
      const pz = rootZ + (tipZ - rootZ) * Math.pow(vHeight, 0.92);
      const py = curH;
      const rayThick = (0.008 + 0.014 * raySpine) * (1.0 - vHeight * 0.65) * Math.sin(Math.min(1, uSpan * 6.0) * Math.PI * 0.5);
      const px = xn * rayThick;
      return [px, py, pz];
    }, 'side');
    const uvAttr = geo.attributes && geo.attributes.uv;
    const posAttr = geo.attributes && geo.attributes.position;
    if (uvAttr && posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        uvAttr.setXY(i, 0.52 + Math.max(0, Math.min(0.46, (py / 0.31) * 0.46)), Math.max(0.04, Math.min(0.96, (pz + 0.24) / 0.42)));
      }
      uvAttr.needsUpdate = true;
    }
    return geo;
  }

  // 실러캔스 육질 다리형 엽상 지느러미 (1.5배 확대: 자루 반경 0.052 · 길이 0.36 · 끝단 패들 반폭 0.145)
  _buildCoelacanthLobeFinGeo() {
    const geo = this._sculptBodyGeo(28, 18, (x, y, z) => {
      const zn = Math.max(-1.0, Math.min(1.0, z * 2.0));
      const u = (zn + 1.0) * 0.5; // 0(몸통 뿌리) .. 1(지느러미 끝단)
      const theta = Math.atan2(y, x);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const rootCap = u < 0.04 ? Math.sqrt(Math.max(0, u / 0.04)) : 1.0;
      const tipCap = u > 0.95 ? Math.sqrt(Math.max(0, (1.0 - u) / 0.05)) : 1.0;
      let bladeH;
      let thick;
      if (u < 0.46) {
        const t = u / 0.46;
        bladeH = (0.052 + 0.011 * Math.sin(t * Math.PI)) * rootCap;
        thick = (0.044 - 0.008 * t) * rootCap;
      } else {
        const t = (u - 0.46) / 0.54;
        const fan = Math.sin(Math.pow(t, 0.68) * Math.PI * 0.96);
        const ray = 1.0 + 0.22 * Math.cos(sinT * 22.0) * t;
        bladeH = (0.060 + 0.085 * fan) * tipCap;
        thick = (0.030 * (1.0 - t * 0.84)) * ray * tipCap;
      }
      return [cosT * thick, sinT * bladeH - u * 0.068, -u * 0.36];
    }, 'side');
    const uvAttr = geo.attributes && geo.attributes.uv;
    const posAttr = geo.attributes && geo.attributes.position;
    if (uvAttr && posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const vz = posAttr.getZ(i);
        const vy = posAttr.getY(i);
        const uLen = Math.max(0, Math.min(1, -vz / 0.36));
        const vSpan = Math.max(0.04, Math.min(0.96, 0.5 + (vy + uLen * 0.068) * 2.9));
        uvAttr.setXY(i, uLen, vSpan);
      }
      uvAttr.needsUpdate = true;
    }
    return geo;
  }

  // 바다천사 클리오네(Clione limacina) 전용 조형: 뾰족 물방울 꼬리 -> 도톰한 어깨 -> 잘록한 목 허리선 -> 하트 머리 + 두 뿔 촉각
  _buildClioneBodyGeo() {
    const THREE = window.THREE;
    const vSegs = 40;
    const rSegs = 28;
    const positions = [];
    const uvs = [];
    const indices = [];

    const smooth01 = (a, b, val) => {
      const t = Math.max(0, Math.min(1, (val - a) / Math.max(1e-5, b - a)));
      return t * t * (3 - 2 * t);
    };

    // 1) 일체형 몸통 + 잘록한 목 + 포동포동한 사과·하트 머리
    for (let iv = 0; iv <= vSegs; iv++) {
      const s = iv / vSegs; // 0(꼬리 끝 y=-0.50) .. 1(머리 정수리 y=+0.455)
      const pyBase = -0.50 + s * 0.955;
      let rx = 0.0001;
      let rz = 0.0001;
      let py = pyBase;

      if (iv > 0 && iv < vSegs) {
        if (pyBase <= 0.14) {
          // 매끈한 방추 물방울 꼬리(y=-0.50) -> 도톰한 가슴·어깨(y=+0.10, 반경 ~0.155)
          const tTail = (pyBase + 0.50) / 0.64;
          const tailCurve = Math.pow(Math.sin(Math.pow(tTail, 0.76) * Math.PI * 0.56), 1.08);
          rx = 0.158 * tailCurve;
          rz = 0.132 * tailCurve;
        } else if (pyBase <= 0.255) {
          // 도톰한 어깨(y=0.14) -> 잘록하고 귀여운 목 허리선(y=0.23, 반경 ~0.092)
          const pinch = Math.sin(((pyBase - 0.14) / 0.115) * Math.PI * 0.86);
          const waist = 1.0 - 0.41 * pinch;
          rx = 0.156 * waist;
          rz = 0.130 * waist;
        } else {
          // 잘록한 목 -> 양볼이 포동포동하게 부푼 하트·사과형 머리(y=0.35, 반경 ~0.135)
          const tHead = (pyBase - 0.255) / 0.200; // 0..1
          const headArch = Math.sin(Math.pow(tHead, 0.62) * Math.PI);
          rx = (0.096 + 0.044 * headArch) * (tHead > 0.86 ? Math.sqrt(Math.max(0, (1 - tHead) / 0.14)) : 1.0);
          rz = (0.084 + 0.036 * headArch) * (tHead > 0.86 ? Math.sqrt(Math.max(0, (1 - tHead) / 0.14)) : 1.0);
        }
      }

      for (let ir = 0; ir <= rSegs; ir++) {
        const u = ir / rSegs;
        const theta = u * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        // 머리 상단 중앙에 얕고 사랑스러운 하트 골 디테일
        const headMask = smooth01(0.32, 0.44, pyBase);
        const centerDip = Math.exp(-Math.pow(sinT / 0.26, 2.0)) * headMask;
        const cheekPuff = (1.0 + 0.08 * sinT * sinT * smooth01(0.28, 0.39, pyBase));
        const vx = sinT * rx * cheekPuff;
        const vz = cosT * rz * (1.0 - 0.08 * centerDip);
        const vy = py - 0.018 * centerDip;
        positions.push(vx, vy, vz);
        const vUv = Math.max(0, Math.min(1, (vy + 0.50) / 1.04));
        uvs.push(u, vUv);
      }
    }

    const rowStride = rSegs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
      for (let ir = 0; ir < rSegs; ir++) {
        const a = iv * rowStride + ir;
        const b = (iv + 1) * rowStride + ir;
        const c = (iv + 1) * rowStride + (ir + 1);
        const d = iv * rowStride + (ir + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    // 2) 머리 정수리 양옆(x = ±0.068, y = +0.43..+0.535)에 살짝 바깥으로 벌어진 귀여운 요정 뿔 촉각 1쌍 일체형 결합
    const hSegs = 10;
    const hRadSegs = 10;
    for (const side of [-1, 1]) {
      const baseVertOffset = positions.length / 3;
      for (let ih = 0; ih <= hSegs; ih++) {
        const th = ih / hSegs;
        const rCone = ih === hSegs ? 0.0002 : (0.032 * Math.pow(1.0 - th, 0.82));
        const cx = side * (0.058 + 0.026 * Math.pow(th, 1.25));
        const cy = 0.422 + 0.112 * th;
        const cz = 0.006 * Math.sin(th * Math.PI);
        const tilt = -side * 0.22;
        const cosTilt = Math.cos(tilt);
        const sinTilt = Math.sin(tilt);
        for (let ir = 0; ir <= hRadSegs; ir++) {
          const u = ir / hRadSegs;
          const ang = u * Math.PI * 2;
          const lx = Math.cos(ang) * rCone;
          const lz = Math.sin(ang) * rCone * 0.88;
          const wx = cx + lx * cosTilt;
          const wy = cy + lx * sinTilt;
          const wz = cz + lz;
          positions.push(wx, wy, wz);
          uvs.push(u, Math.min(1, (wy + 0.50) / 1.04));
        }
      }
      const hStride = hRadSegs + 1;
      for (let ih = 0; ih < hSegs; ih++) {
        for (let ir = 0; ir < hRadSegs; ir++) {
          const a = baseVertOffset + ih * hStride + ir;
          const b = baseVertOffset + (ih + 1) * hStride + ir;
          const c = baseVertOffset + (ih + 1) * hStride + (ir + 1);
          const d = baseVertOffset + ih * hStride + (ir + 1);
          indices.push(a, b, d, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  // 바다천사 클리오네 전용 뾰족하고 우아한 삼각 천사 날개(익족, Pteropodia) 지오메트리 (+X 방향 우측 날개 기준)
  _buildClioneWingGeo() {
    const geo = this._sculptBodyGeo(24, 18, (x, y, z) => {
      const u = Math.max(0.0, Math.min(1.0, x + 0.5)); // 0(어깨 뿌리) .. 1(뾰족한 날개 끝)
      const yn = y * 2.0; // -1..+1 (위아래 폭)
      const zn = z * 2.0; // -1..+1 (앞뒤 두께)

      // 어깨 뿌리(u=0)에서 중간(u≈0.36, halfChordY≈0.135)까지 넓어졌다가 끝단(u=1)으로 매끈하고 뾰족하게 수렴하는 삼각 테이퍼
      const wingEnv = (0.30 + 0.98 * Math.pow(u, 0.52)) * Math.max(0.004, 1.0 - Math.pow(u, 1.15));
      const halfChordY = 0.222 * wingEnv;
      const thickZ = 0.018 * Math.max(0.004, 1.0 - Math.pow(u, 1.08)) * Math.sqrt(Math.max(0, 1.0 - yn * yn * 0.92));

      const px = u * 0.295;
      // 날개 끝이 위·바깥 대각선(+Y)으로 우아하게 치켜올라간 삼각 천사 날개 실루엣
      const liftY = 0.068 * Math.pow(u, 1.25);
      const chordAsym = yn >= 0 ? (yn * halfChordY * 0.78) : (yn * halfChordY * 1.18);
      const sweepY = liftY + chordAsym;
      const camberZ = zn * thickZ + 0.012 * Math.sin(u * Math.PI) * (1.0 - u * 0.45);
      return [px, sweepY, camberZ];
    }, 'side');
    const uvAttr = geo.attributes && geo.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setY(i, 0.58 + uvAttr.getY(i) * 0.38);
      }
      uvAttr.needsUpdate = true;
    }
    return geo;
  }

  // 문어·주꾸미·뻘낙지·수정문어·덤보문어 전용: 몸통(맨틀)+눈썹 융기+방사형 물갈퀴 스커트+끝이 우아하게 말린 8개 빨판 다리를 단 하나의 무봉제 SkinnedMesh(17-Bone)로 생성!
  _buildSkinnedOctopusGeo(mode = 'octopus') {
    const THREE = window.THREE;
    const isWebfoot = mode === 'webfoot';
    const isLong = mode === 'longarm';
    const isDumbo = mode === 'dumbo';

    const aSegs = 64; // 8개 다리 × 다리당 8분할 정밀 대칭
    const sSegs = 26;
    const cuffRows = 2;
    const totalRows = sSegs + 1 + cuffRows;

    const topY = isWebfoot ? 0.50 : (isLong ? 0.54 : (isDumbo ? 0.52 : 0.58));
    const apexZ = isWebfoot ? -0.11 : (isLong ? -0.22 : (isDumbo ? -0.02 : -0.19));
    const peakR = isWebfoot ? 0.275 : (isLong ? 0.215 : (isDumbo ? 0.295 : 0.295));
    const neckR = isWebfoot ? 0.175 : (isLong ? 0.150 : (isDumbo ? 0.235 : 0.178));

    const rArmWeb = isWebfoot ? 0.32 : (isLong ? 0.29 : (isDumbo ? 0.35 : 0.33));
    const yArmWeb = isDumbo ? -0.05 : -0.015;
    const rMidWeb = isWebfoot ? 0.255 : (isLong ? 0.195 : (isDumbo ? 0.315 : 0.232));
    const yMidWeb = isWebfoot ? 0.005 : (isLong ? 0.030 : (isDumbo ? -0.035 : 0.020));

    const reach = isWebfoot ? 0.46 : (isLong ? 0.92 : (isDumbo ? 0.35 : 0.66));
    const armBaseR = isWebfoot ? 0.054 : (isLong ? 0.044 : (isDumbo ? 0.044 : 0.058));

    const positions = [];
    const uvs = [];
    const skinIdx = [];
    const skinWgt = [];
    const indices = [];

    const angDiff = (a, b) => {
      let d = a - b;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };

    const pushVert = (px, py, pz, u, v, i0, w0, i1, w1, i2 = 0, w2 = 0) => {
      positions.push(px, py, pz);
      uvs.push(u, v);
      const sum = (w0 + w1 + w2) || 1;
      skinIdx.push(i0, i1, i2, 0);
      skinWgt.push(w0 / sum, w1 / sum, w2 / sum, 0);
    };

    // Part A: 맨틀 + 안구 눈썹 칼라 + 8각 물갈퀴 스커트 (seam-free UV wrap: aSegs+1 열)
    const colsA = aSegs + 1;
    for (let ir = 0; ir < totalRows; ir++) {
      const isCuff = ir > sSegs;
      const s = isCuff ? 1.0 : (ir / sSegs);
      const cuffStep = isCuff ? (ir - sSegs) / cuffRows : 0;

      for (let ia = 0; ia <= aSegs; ia++) {
        const uWrap = ia / aSegs;
        const theta = (uWrap - 0.5) * Math.PI * 2; // theta=0 이 정면(+Z)
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        let r = 0;
        let py = 0;
        let zCenter = 0;
        let xScale = 1.0;

        if (s <= 0.48) {
          const uM = s / 0.48;
          const dome = Math.sin(Math.pow(uM, 0.68) * Math.PI * 0.85);
          const neckBlend = Math.pow(uM, 3.2);
          r = dome * peakR * (1 - neckBlend * 0.36) + neckR * neckBlend * 0.38;
          if (ir === 0) r = 0.0001;
          const easeM = 1 - Math.pow(1 - uM, 1.65);
          py = topY + (0.245 - topY) * easeM;
          zCenter = apexZ * (1 - Math.pow(uM, 1.45)) + 0.018 * uM;
          xScale = isDumbo ? 1.02 : 1.06;
        } else if (s <= 0.68) {
          const uH = (s - 0.48) / 0.20;
          const rStart = Math.sin(Math.PI * 0.85) * peakR * 0.64 + neckR * 0.38;
          r = rStart + (neckR * 1.04 - rStart) * (0.5 - 0.5 * Math.cos(uH * Math.PI));
          py = 0.245 - uH * 0.115;
          zCenter = 0.018 + uH * 0.012;
          // 양쪽 눈 위 자연스러운 두족류 눈꺼풀 융기
          const dL = Math.hypot(angDiff(theta, -0.68), (uH - 0.46) * 1.45);
          const dR = Math.hypot(angDiff(theta, 0.68), (uH - 0.46) * 1.45);
          const brow = (isDumbo ? 0.022 : 0.038) * (Math.exp(-dL * dL * 9.5) + Math.exp(-dR * dR * 9.5));
          r += brow;
          py += brow * 0.32;
        } else {
          const uW = (s - 0.68) / 0.32;
          const easeW = uW * uW * (3 - 2 * uW);
          const rNeckEnd = neckR * 1.04;
          const armAlign = 0.5 + 0.5 * Math.cos(8 * (theta - Math.PI / 8));
          const targetR = rMidWeb + (rArmWeb - rMidWeb) * Math.pow(armAlign, 0.85);
          const targetY = yMidWeb + (yArmWeb - yMidWeb) * armAlign;
          r = rNeckEnd + (targetR - rNeckEnd) * easeW;
          py = 0.13 + (targetY - 0.13) * Math.pow(uW, 0.88);
          zCenter = 0.030 * (1 - easeW * 0.75);
        }

        if (isCuff) {
          r *= (1 - cuffStep * 0.22);
          py -= cuffStep * 0.018;
        }

        const px = sinT * r * xScale;
        const pz = zCenter + cosT * r;

        // 스커트 가장자리로 갈수록 인접 다리 본(baseBone)과 부드럽게 연동
        let b0 = 0, w0 = 1, b1 = 0, w1 = 0, b2 = 0, w2 = 0;
        if (s > 0.60) {
          const webW = Math.min(0.68, Math.pow((s - 0.60) / 0.40, 1.35) * 0.66);
          const rawSector = ((theta + Math.PI) / (Math.PI * 2)) * 8 - 0.5;
          const k0 = ((Math.floor(rawSector) % 8) + 8) % 8;
          const k1 = (k0 + 1) % 8;
          const frac = rawSector - Math.floor(rawSector);
          b0 = 0;
          w0 = 1 - webW;
          b1 = 1 + k0 * 2;
          w1 = webW * (1 - frac);
          b2 = 1 + k1 * 2;
          w2 = webW * frac;
        }

        const vTex = isCuff ? 0.36 : (0.97 - s * 0.53);
        pushVert(px, py, pz, uWrap, vTex, b0, w0, b1, w1, b2, w2);
      }
    }

    for (let ir = 0; ir < totalRows - 1; ir++) {
      for (let ia = 0; ia < aSegs; ia++) {
        const a = ir * colsA + ia;
        const b = (ir + 1) * colsA + ia;
        const c = (ir + 1) * colsA + (ia + 1);
        const d = ir * colsA + (ia + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    // Part B: 스커트 안쪽에서 자연스럽게 뻗어나와 끝이 우아하게 말리는 8개의 근육질 빨판 다리
    const uSegs = 22;
    const vSegs = 10;
    const colsB = vSegs + 1;

    const evalArmCurve = (k, t) => {
      const swaySign = (k % 2 === 0 ? 1 : -1);
      if (isDumbo) {
        const lz = 0.145 + reach * (0.86 * Math.sin(t * 1.35) + 0.14 * t);
        const ly = 0.105 - 0.18 * Math.sin(t * 1.42) + 0.045 * Math.pow(Math.max(0, t - 0.65) / 0.35, 2);
        const lx = swaySign * 0.018 * Math.sin(t * Math.PI);
        return [lx, ly, lz];
      }
      const curlStart = 0.70;
      const baseT = Math.min(1, t / curlStart);
      let lz = 0.140 + reach * 0.88 * (0.58 * baseT + 0.42 * Math.sin(baseT * Math.PI * 0.5));
      let ly = 0.112 - (isLong ? 0.22 : 0.20) * Math.sin(baseT * Math.PI * 0.56) + 0.022 * Math.sin(baseT * Math.PI * 1.6);
      if (t > curlStart) {
        const uc = (t - curlStart) / (1 - curlStart);
        const phi = uc * (isLong ? 2.15 : 2.35);
        const cRad = reach * (isWebfoot ? 0.125 : 0.105);
        lz += cRad * Math.sin(phi);
        ly += cRad * (1 - Math.cos(phi));
      }
      const lx = swaySign * (isLong ? 0.048 : 0.028) * Math.sin(t * Math.PI * 1.12);
      return [lx, ly, lz];
    };

    for (let k = 0; k < 8; k++) {
      const thetaK = -Math.PI + (k + 0.5) * (Math.PI / 4);
      const sinK = Math.sin(thetaK);
      const cosK = Math.cos(thetaK);
      const baseBoneIdx = 1 + k * 2;
      const tipBoneIdx = 2 + k * 2;
      const armStartVert = positions.length / 3;

      for (let iu = 0; iu <= uSegs; iu++) {
        const t = iu / uSegs;
        const pCur = evalArmCurve(k, t);
        const dt = 0.02;
        const pPrev = evalArmCurve(k, Math.max(0, t - dt));
        const pNext = evalArmCurve(k, Math.min(1, t + dt));
        let tx = pNext[0] - pPrev[0];
        let ty = pNext[1] - pPrev[1];
        let tz = pNext[2] - pPrev[2];
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen; ty /= tLen; tz /= tLen;

        // 로컬 측면 축(+X)과 상하 법선 축(dorsal +up / ventral -down)
        let nx = 1, ny = 0, nz = 0;
        // Gram-Schmidt orthogonalize side vector against tangent
        const dotTN = tx * nx + ty * ny + tz * nz;
        nx -= dotTN * tx; ny -= dotTN * ty; nz -= dotTN * tz;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;
        // bx, by, bz = tangent × side -> dorsal/ventral axis (by > 0 is dorsal up when tz > 0: wait: z × x = +y!)
        const bx = tz * ny - ty * nz;
        const by = tx * nz - tz * nx;
        const bz = ty * nx - tx * ny;

        const rTube = iu === uSegs
          ? 0.0005
          : armBaseR * Math.pow(1 - t * 0.94, 0.86);

        // 본 가중치: 뿌리(0) -> 다리기저(baseBoneIdx) -> 다리끝(tipBoneIdx)
        let bi0 = baseBoneIdx, bw0 = 1, bi1 = tipBoneIdx, bw1 = 0;
        if (t < 0.18) {
          const s0 = t / 0.18;
          const h0 = s0 * s0 * (3 - 2 * s0);
          bi0 = 0; bw0 = 1 - h0;
          bi1 = baseBoneIdx; bw1 = h0;
        } else if (t < 0.36) {
          bi0 = baseBoneIdx; bw0 = 1;
          bi1 = tipBoneIdx; bw1 = 0;
        } else if (t < 0.60) {
          const s1 = (t - 0.36) / 0.24;
          const h1 = s1 * s1 * (3 - 2 * s1);
          bi0 = baseBoneIdx; bw0 = 1 - h1;
          bi1 = tipBoneIdx; bw1 = h1;
        } else {
          bi0 = tipBoneIdx; bw0 = 1;
          bi1 = baseBoneIdx; bw1 = 0;
        }

        for (let iv = 0; iv <= vSegs; iv++) {
          const ang = (iv / vSegs) * Math.PI * 2; // ang=0 dorsal(+b), ang=PI ventral(-b)
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);

          let radW = rTube * 1.06;
          let radH = rTube * (cosA < 0 ? 0.86 : 0.98);
          // 배면(cosA < -0.35)을 따라 2열 교차 빨판 돌기 조형
          if (cosA < -0.35 && t > 0.06 && t < 0.88 && iu < uSegs) {
            const rowPhase = sinA >= 0 ? 0.0 : Math.PI;
            const cupPulse = Math.max(0, Math.sin(t * 14 * Math.PI * 2 + rowPhase));
            const ventralMask = Math.min(1, (-cosA - 0.35) / 0.55);
            radH += rTube * 0.20 * cupPulse * ventralMask;
          }

          const lx = pCur[0] + nx * (sinA * radW) + bx * (cosA * radH);
          const ly = pCur[1] + ny * (sinA * radW) + by * (cosA * radH);
          const lz = pCur[2] + nz * (sinA * radW) + bz * (cosA * radH);

          // arm-local (lx, ly, lz) -> root world (x, y, z) rotated by thetaK around Y
          const wx = lx * cosK + lz * sinK;
          const wy = ly;
          const wz = -lx * sinK + lz * cosK;

          // 등면(cosA >= -0.2)은 색소 피부 영역(v=0.44..0.80), 배면 빨판(cosA < -0.2)은 아이보리 빨판 영역(v=0.06..0.32)
          const uArm = 0.05 + t * 0.90;
          const vArm = cosA >= -0.18
            ? (0.44 + ((cosA + 0.18) / 1.18) * 0.34 * (1 - t * 0.25))
            : (0.06 + ((cosA + 1.0) / 0.82) * 0.25);

          pushVert(wx, wy, wz, uArm, vArm, bi0, bw0, bi1, bw1);
        }
      }

      for (let iu = 0; iu < uSegs; iu++) {
        for (let iv = 0; iv < vSegs; iv++) {
          const a = armStartVert + iu * colsB + iv;
          const b = armStartVert + (iu + 1) * colsB + iv;
          const c = armStartVert + (iu + 1) * colsB + (iv + 1);
          const d = armStartVert + iu * colsB + (iv + 1);
          indices.push(a, b, d, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    if (THREE.Uint16BufferAttribute && THREE.Float32BufferAttribute) {
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWgt, 4));
    }
    geo.computeVertexNormals();
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
    return geo;
  }

  _initSharedGeos() {
    const THREE = window.THREE;
    const sm01 = (a, b, v) => {
      const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return k * k * (3 - 2 * k);
    };
    // 음수 스케일(scale.x = -1)로 인한 삼각형 법선 반전·백페이스 컬링 아티팩트를 원천 제거하는 정방향 X축 미러 헬퍼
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
      } else if (g.attributes && g.attributes.position) {
        const attrs = Object.values(g.attributes);
        const count = g.attributes.position.count;
        for (let i = 0; i + 2 < count; i += 3) {
          for (const attr of attrs) {
            const isz = attr.itemSize;
            const arr = attr.array;
            for (let k = 0; k < isz; k++) {
              const a = (i + 1) * isz + k;
              const b = (i + 2) * isz + k;
              const tmp = arr[a];
              arr[a] = arr[b];
              arr[b] = tmp;
            }
            attr.needsUpdate = true;
          }
        }
      }
      if (g.computeVertexNormals) g.computeVertexNormals();
      return g;
    };

    // 1) 날렵한 방추형 어류 몸통 (고등어·연어·쉬리·은어·참다랑어·방어·청어·날치)
    const fusiformBody = this._sculptBodyGeo(42, 30, (x, y, z) => {
      const t = z * 2; // -1(꼬리) ~ +1(주둥이)
      const pedFactor = sm01(-0.22, -1.0, t);
      const peduncle = Math.max(0.20, 1 - Math.pow(pedFactor, 1.30) * 0.80);
      const snoutFactor = sm01(0.30, 1.0, t);
      const snout = Math.max(0.24, 1 - Math.pow(snoutFactor, 1.38) * 0.76);
      const headWidthTaper = 1 - sm01(0.18, 1.0, t) * 0.26;
      const midBellySwell = 1 + Math.exp(-Math.pow((t - 0.05) / 0.48, 2)) * 0.06;
      const widthEnv = 0.58 * peduncle * headWidthTaper * midBellySwell;
      const heightEnv = 0.76 * peduncle * snout * midBellySwell;
      const yArch = Math.exp(-Math.pow((t - 0.14) / 0.55, 2)) * 0.024;
      return [x * widthEnv, y * heightEnv + yArch, z * 1.62];
    }, 'side');

    // 2) 산호초·돔류 납작 타원형 어류 몸통 (흰동가리·파랑비늘돔·나비고기·참돔·돌돔·각시붕어)
    const reefBody = this._sculptBodyGeo(42, 30, (x, y, z) => {
      const t = z * 2;
      const pedFactor = sm01(-0.28, -1.0, t);
      const peduncle = Math.max(0.24, 1 - Math.pow(pedFactor, 1.25) * 0.76);
      const snoutPout = 1 + sm01(0.45, 1.0, t) * 0.085;
      const foreheadCurve = 1 - Math.pow(sm01(0.38, 1.0, t), 1.35) * 0.62;
      const bodyCrown = 1 + Math.exp(-Math.pow((t - 0.04) / 0.52, 2)) * 0.05;
      const widthEnv = 0.46 * peduncle * bodyCrown;
      const heightEnv = 1.04 * peduncle * Math.max(0.32, foreheadCurve) * bodyCrown;
      return [x * widthEnv, y * heightEnv, z * 1.28 * snoutPout];
    }, 'side');

    // 3) 듬직한 암초 바리·우럭형 몸통 (황쏘가리·우럭·쥐노래미·다금바리·붉바리)
    const grouperBody = this._sculptBodyGeo(38, 28, (x, y, z) => {
      const t = z * 2;
      const pedFactor = sm01(-0.26, -1.0, t);
      const peduncle = Math.max(0.30, 1 - Math.pow(pedFactor, 1.2) * 0.70);
      const yPosWeight = sm01(-0.15, 0.35, y * 2);
      const hump = Math.exp(-Math.pow((t - 0.22) / 0.32, 2)) * 0.045 * yPosWeight;
      return [x * 0.68 * peduncle, y * 0.88 * peduncle + hump, z * 1.48];
    }, 'side');

    // 4) 볼록하고 귀여운 복어형 몸통 (황복·복섬·자주복·가시복) — 단차 없는 연속 모찌 곡면
    const pufferBody = this._sculptBodyGeo(40, 30, (x, y, z) => {
      const t = z * 2;
      const pedFactor = sm01(-0.36, -1.0, t);
      const peduncle = Math.max(0.26, 1 - Math.pow(pedFactor, 1.35) * 0.74);
      const cheek = 1 + Math.exp(-Math.pow((t - 0.38) / 0.34, 2)) * 0.095;
      const bellyWeight = sm01(0.10, -0.55, y * 2);
      const bellyDrop = -Math.exp(-Math.pow((t - 0.14) / 0.46, 2)) * 0.045 * bellyWeight;
      return [x * 0.94 * peduncle * cheek, y * 0.92 * peduncle + bellyDrop, z * 1.24];
    }, 'side');

    // 5) 개복치(Mola mola) 전용 물결 클라부스 원반형 몸통 — 절단선 없는 매끄러운 전이
    const sunfishBody = this._sculptBodyGeo(42, 30, (x, y, z) => {
      const t = z * 2;
      const clavusBlend = sm01(-0.28, -0.52, t);
      const waveBack = Math.sin(y * 16.0) * 0.045 * clavusBlend;
      const snout = 1 - sm01(0.45, 0.95, t) * 0.08;
      const rearTaper = 1 - sm01(-0.48, -0.95, t) * 0.14;
      return [x * 0.42, y * 1.38 * rearTaper, (z * 1.16 + waveBack) * snout];
    }, 'side');

    // 6) 무이음새 유체역학 로프트 상어 몸통 (백상아리·청상아리·까치상어·환도상어·철갑상어)
    const sharkBody = this._loftCetaceanGeo(42, 26, (u, smooth01) => {
      const z = -0.94 + 1.88 * u;
      let topY, botY, halfW;
      if (u <= 0.56) {
        const s = u / 0.56;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.14 + 0.86 * Math.pow(sinS, 0.92);
        const kw = 0.12 + 0.88 * Math.pow(sinS, 1.15);
        topY = 0.255 * kv;
        botY = -0.188 * kv;
        halfW = 0.235 * kw;
      } else {
        const ft = (u - 0.56) / 0.44;
        const arch = Math.cos(ft * Math.PI * 0.48);
        topY = 0.255 * Math.pow(Math.max(0.06, arch), 0.92) - ft * 0.018;
        const jawTuck = smooth01(0.28, 0.92, ft) * 0.032;
        botY = -0.188 * Math.pow(Math.max(0.08, 1 - ft * 0.92), 1.08) + jawTuck;
        halfW = 0.235 * Math.pow(Math.max(0.09, Math.cos(ft * Math.PI * 0.47)), 0.96);
      }
      return { z, topY, botY, halfW, lowerWScale: 1.06, crossExp: 0.96, noseCapSpan: 0.042 };
    });

    // 6-b) 톱상어(Pristiophorus japonicus) 전용: 꼬리부터 납작한 머리·길쭉한 일체형 톱날 주둥이(Rostrum)까지 단절 없이 이어지는 정밀 조형!
    const sawsharkBody = this._loftCetaceanGeo(56, 26, (u, smooth01) => {
      // u=0..0.60: 꼬리~머리(z=-0.92..+0.56), u=0.60..1.0: 납작하고 긴 톱주둥이 블레이드(z=+0.56..+1.66)
      const z = u <= 0.60
        ? (-0.92 + (u / 0.60) * 1.48)
        : (0.56 + ((u - 0.60) / 0.40) * 1.10);
      let topY, botY, halfW, crossExp = 0.94;
      if (u <= 0.36) {
        const s = u / 0.36;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.13 + 0.87 * sinS;
        const kw = 0.12 + 0.88 * Math.pow(sinS, 1.1);
        topY = 0.215 * kv;
        botY = -0.142 * kv;
        halfW = 0.248 * kw;
      } else if (u <= 0.60) {
        const ht = (u - 0.36) / 0.24; // 두개골 안와부까지는 완만히 유지하다가 톱주둥이 시작점(1)에서 날렵한 납작 블레이드로 수렴
        const blend = Math.pow(smooth01(0.0, 1.0, ht), 1.45);
        topY = 0.215 * (1 - blend) + 0.036 * blend;
        botY = -0.142 * (1 - blend) + (-0.024) * blend;
        halfW = 0.248 * (1 - blend * 0.49); // z=0.56에서 halfW ≈ 0.126
        crossExp = 0.94 - blend * 0.14;
      } else {
        const rt = (u - 0.60) / 0.40; // 톱주둥이 기저부(0) -> 톱 끝(1)
        topY = 0.036 * (1 - rt * 0.62);
        botY = -0.024 * (1 - rt * 0.58);
        halfW = 0.126 * (1 - Math.pow(rt, 0.92) * 0.68); // 끝단 halfW ≈ 0.040
        crossExp = 0.78;
      }
      // 아가미 슬릿(u=0.68..0.73)이 톱날이 아닌 가슴지느러미 앞쪽 뺨(z=0.14..0.28)에 정확히 위치하도록 UV 보정!
      const texU = z <= 0.58
        ? (0.01 + ((z + 0.92) / 1.50) * 0.91)
        : (0.92 + ((z - 0.58) / 1.08) * 0.07);
      return { z, topY, botY, halfW, lowerWScale: 1.08, crossExp, noseCapSpan: 0.018, texU };
    });

    // 톱상어 주둥이 중앙 양옆에서 부드럽게 아래·바깥으로 휘어 내려오는 한 쌍의 감각 수염(Rostral Barbels)
    const sawsharkBarbelGeo = this._tubeCurveGeo([
      [0, 0, 0],
      [0.055, -0.022, 0.006],
      [0.125, -0.078, -0.018],
      [0.185, -0.145, -0.052]
    ], 0.013, 12, 7);
    const sawsharkBarbelGeoL = this._tubeCurveGeo([
      [0, 0, 0],
      [-0.055, -0.022, 0.006],
      [-0.125, -0.078, -0.018],
      [-0.185, -0.145, -0.052]
    ], 0.013, 12, 7);

    // 6-c) 귀상어(망치상어, Sphyrna lewini) 전용: 뾰족 코 돌출 없이 세팔로포일(망치 머리)로 매끄럽게 이어지는 전용 몸통 + 입체 망치 머리!
    const hammerheadBody = this._loftCetaceanGeo(42, 26, (u, smooth01) => {
      const z = -0.94 + 1.72 * u; // z=-0.94 .. +0.78 (망치 머리 중앙부와 빈틈없이 결합)
      let topY, botY, halfW;
      if (u <= 0.56) {
        const s = u / 0.56;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.14 + 0.86 * sinS;
        const kw = 0.12 + 0.88 * Math.pow(sinS, 1.12);
        topY = 0.262 * kv;
        botY = -0.188 * kv;
        halfW = 0.238 * kw;
      } else {
        const ft = (u - 0.56) / 0.44;
        const neck = smooth01(0.0, 1.0, ft);
        topY = 0.262 * (1 - neck * 0.72);
        botY = -0.188 * (1 - neck * 0.72);
        halfW = 0.238 * (1 - neck * 0.18) + neck * 0.08;
      }
      return { z, topY, botY, halfW, lowerWScale: 1.05, crossExp: 0.94, noseCapSpan: 0.05 };
    });

    // 귀상어 전용 좌우 일체형 곡면 세팔로포일(망치 날개 머리 — 음수 스케일 노멀 뒤집힘 제로, 등/배 카운터셰이딩 완벽 호환!)
    const hammerCephalofoil = (() => {
      const xSegs = 36, rSegs = 18;
      const ringCnt = xSegs + 1;
      const vCnt = ringCnt * rSegs;
      const posArr = new Float32Array(vCnt * 3);
      const uvArr = new Float32Array(vCnt * 2);
      for (let ix = 0; ix <= xSegs; ix++) {
        const sNorm = (ix / xSegs) * 2 - 1; // -1(좌측 눈 끝) ~ +1(우측 눈 끝)
        const absS = Math.abs(sNorm);
        const x = sNorm * 0.74;
        const tipCap = absS > 0.92 ? Math.sqrt(Math.max(0.04, 1 - Math.pow((absS - 0.92) / 0.08, 2))) : 1.0;
        // 귀상어 특유의 물결형 앞전(Scalloped anterior margin) + 후퇴익 뒷전
        const scallop = Math.cos(absS * Math.PI * 2.5) * 0.018 * (1 - absS * 0.4);
        const zFront = 0.85 - Math.pow(absS, 1.65) * 0.13 + scallop;
        const zBack = 0.48 - Math.pow(absS, 1.4) * 0.05 + (absS > 0.75 ? (absS - 0.75) * 0.22 : 0);
        const midZ = 0.5 * (zFront + zBack);
        const halfChord = Math.max(0.02, 0.5 * (zFront - zBack) * (0.65 + 0.35 * tipCap));
        const halfThick = (0.068 * (1 - absS * 0.36) + (absS > 0.72 ? 0.012 : 0)) * tipCap;
        const archY = 0.015 * (1 - absS * absS);

        for (let ir = 0; ir < rSegs; ir++) {
          const th = (ir / rSegs) * Math.PI * 2;
          const cy = Math.cos(th); // +1 등, -1 배
          const sz = Math.sin(th); // +1 앞전, -1 뒷전
          const vy = archY + cy * halfThick * (sz > 0 ? 0.92 : 1.0);
          const vz = midZ + sz * halfChord;
          const idx = ix * rSegs + ir;
          posArr[idx * 3] = x;
          posArr[idx * 3 + 1] = vy;
          posArr[idx * 3 + 2] = vz;
          uvArr[idx * 2] = 0.93; // 아가미 슬릿 없는 깨끗한 머리 피부 영역
          uvArr[idx * 2 + 1] = Math.max(0.015, Math.min(0.985, 0.5 + 0.485 * cy));
        }
      }
      const idxArr = [];
      for (let ix = 0; ix < xSegs; ix++) {
        for (let ir = 0; ir < rSegs; ir++) {
          const irN = (ir + 1) % rSegs;
          const a = ix * rSegs + ir;
          const b = (ix + 1) * rSegs + ir;
          const c = (ix + 1) * rSegs + irN;
          const d = ix * rSegs + irN;
          idxArr.push(a, d, b, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(idxArr);
      g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      g.computeVertexNormals();
      return g;
    })();

    // 7) 고래상어(Rhincodon typus) 전용: 뾰족한 레몬 코 없이 넓고 납작한 여과섭식 사각 라운드 앞머리와 등마루 융기선이 살아있는 유체역학 로프트 몸통!
    const whaleSharkBody = this._loftCetaceanGeo(44, 28, (u, smooth01) => {
      const z = -0.94 + 1.84 * u; // z = -0.94(꼬리자루 끝) ~ +0.90(넓고 납작한 정면 여과섭식 주둥이)
      let topY, botY, halfW, crossExp = 0.88, ridgeLift = 0.0;
      if (u <= 0.56) {
        const s = u / 0.56;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.15 + 0.85 * Math.pow(sinS, 0.90);
        const kw = 0.13 + 0.87 * Math.pow(sinS, 1.05);
        topY = 0.295 * kv;
        botY = -0.205 * kv;
        halfW = 0.365 * kw;
        ridgeLift = 0.022 * sinS;
      } else {
        const ft = (u - 0.56) / 0.44; // 가슴(0) -> 넓고 납작한 주둥이 선단(1)
        const flatFlatten = smooth01(0.0, 0.95, ft);
        topY = 0.295 * (1.0 - flatFlatten * 0.58);
        botY = -0.205 * (1.0 - flatFlatten * 0.62);
        // 고래상어의 상징: 머리 앞쪽(ft = 0.0 ~ 0.78)까지 넓은 폭(halfW ≈ 0.38~0.34)을 유지하다가 주둥이 앞전에서만 완만한 광폭 호형으로 마감!
        const broadArch = 1.0 + Math.sin(Math.min(1, ft * 1.15) * Math.PI) * 0.08 - Math.pow(ft, 3.2) * 0.22;
        halfW = 0.365 * broadArch;
        crossExp = 0.88 - flatFlatten * 0.14;
        ridgeLift = 0.022 * (1.0 - flatFlatten);
      }
      return { z, topY, botY, halfW, upperWScale: 1.04, lowerWScale: 1.08, crossExp, ridgeLift, noseCapSpan: 0.028 };
    });

    // 8) 돌고래 4종(남방큰·참·벚꽃·은하수돌고래) 전용: 60x36 고밀도 병코 두상(멜론 이마 · 선명한 오목 단차 · 도톰한 부리) + 3D 미소 입매 홈 & 눈두덩이 아치!
    const dolphinForeBody = (() => {
      const geo = this._loftCetaceanGeo(60, 36, (u, smooth01) => {
        const z = -1.28 + 2.52 * u; // z = -1.28 ~ +1.24 (span = 2.52)
        const ridgeLift = 0.024 * Math.exp(-Math.pow((u - 0.50) / 0.09, 2.0));
        let topY, botY, halfW, lowerWScale = 1.0, crossExp = 0.94;
        if (u <= 0.52) {
          const s = u / 0.52;
          const sinS = Math.sin(s * Math.PI * 0.5);
          const kv = 0.105 + 0.895 * Math.pow(sinS, 0.84);
          const kw = 0.058 + 0.942 * Math.pow(sinS, 1.48);
          topY = 0.226 * kv;
          botY = -0.198 * kv;
          halfW = 0.194 * kw;
        } else {
          const ft = (u - 0.52) / 0.48; // 0(등·가슴 중심) -> 1(도톰한 병코 부리 끝)
          const apexBlend = smooth01(0.58, 0.73, ft); // 볼록 멜론 이마와 병코 부리가 만나는 매끄러운 오목 단차(Apex Crease)
          const melonTop = 0.226 * Math.pow(Math.max(0.02, Math.cos(Math.min(1, ft / 0.68) * Math.PI * 0.47)), 0.78);
          const rostrumTop = -0.004 - Math.max(0, ft - 0.68) * 0.042;
          topY = melonTop * (1 - apexBlend) + rostrumTop * apexBlend;

          const throatCurve = -0.198 * Math.pow(Math.max(0.10, Math.cos(Math.min(1, ft / 0.72) * Math.PI * 0.44)), 0.88);
          const rostrumBot = -0.086 + Math.max(0, ft - 0.68) * 0.036;
          botY = throatCurve * (1 - apexBlend * 0.86) + rostrumBot * (apexBlend * 0.86);

          const skullW = 0.194 * Math.pow(Math.max(0.10, Math.cos(Math.min(1, ft / 0.76) * Math.PI * 0.44)), 0.86);
          const rostrumW = 0.072 - Math.max(0, ft - 0.66) * 0.064;
          halfW = skullW * (1 - apexBlend * 0.82) + Math.max(0.050, rostrumW) * (apexBlend * 0.82);
          lowerWScale = 1.0 + 0.08 * apexBlend;
        }
        return { z, topY, botY, halfW, lowerWScale, crossExp, ridgeLift, noseCapSpan: 0.046 };
      });
      if (geo && geo.attributes && geo.attributes.position) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let vx = pos.getX(i);
          const vy = pos.getY(i);
          let vz = pos.getZ(i);
          const ax = Math.abs(vx);
          // (a) 부리 끝(z=+1.23) ~ 입꼬리(z=+0.74) 완만한 S자 미소 입매 홈(Mouth Cleft) 3D 오목 조각
          if (vz >= 0.73 && vz <= 1.238) {
            const tBack = sm01(1.23, 0.74, vz);
            const tFwd = sm01(0.74, 1.23, vz);
            const mouthY = -0.046 + 0.014 * tBack - 0.008 * Math.sin(tFwd * Math.PI);
            const dyM = vy - mouthY;
            const zEnv = sm01(0.73, 0.755, vz) * sm01(1.242, 1.205, vz);
            if (Math.abs(dyM) < 0.020 && ax > 0.012) {
              const cWave = Math.cos((dyM / 0.020) * Math.PI * 0.5);
              const indent = 0.010 * cWave * cWave * zEnv;
              vx -= Math.sign(vx) * Math.min(ax * 0.45, indent);
            } else if (Math.abs(dyM) < 0.018 && vz > 1.19) {
              const tipCleft = Math.cos((dyM / 0.018) * Math.PI * 0.5);
              vz -= 0.006 * tipCleft * tipCleft;
            }
          }
          // (b) 눈 위치(z≈0.68, y≈-0.014) 바로 위 생동감 있는 눈두덩이 아치(Supraorbital Arch) 볼륨
          if (vz >= 0.62 && vz <= 0.77 && vy >= 0.004 && vy <= 0.056 && ax > 0.02) {
            const browEnv = Math.exp(-Math.pow((vz - 0.69) / 0.048, 2.0) - Math.pow((vy - 0.025) / 0.018, 2.0));
            vx += Math.sign(vx) * 0.009 * browEnv;
          }
          pos.setXYZ(i, vx, vy, vz);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      }
      return geo;
    })();

    // 8-b) 범고래(Orca) 전용: 당당하고 둥근 포탄형 두상 + 강인한 무이음새 어뢰형 근육질 전신!
    const orcaForeBody = this._loftCetaceanGeo(42, 28, (u) => {
      const z = -1.20 + 2.40 * u;
      let topY, botY, halfW;
      if (u <= 0.55) {
        const s = u / 0.55;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.16 + 0.84 * sinS;
        const kw = 0.10 + 0.90 * Math.pow(sinS, 1.40);
        topY = 0.262 * kv;
        botY = -0.232 * kv;
        halfW = 0.232 * kw;
      } else {
        const ft = (u - 0.55) / 0.45;
        topY = 0.262 * Math.pow(Math.cos(ft * Math.PI * 0.47), 0.86) - ft * 0.012;
        botY = -0.232 * Math.pow(Math.cos(ft * Math.PI * 0.46), 0.90) - ft * 0.008;
        halfW = 0.232 * Math.pow(Math.cos(ft * Math.PI * 0.46), 0.84);
      }
      return { z, topY, botY, halfW, noseCapSpan: 0.072 };
    });

    // 9) 벨루가·일각고래 전용: 등지느러미 없는 매끄러운 등마루 + 품위 있고 둥근 멜론 이마 일체형 조형!
    const belugaForeBody = this._loftCetaceanGeo(42, 28, (u) => {
      const z = -1.16 + 2.32 * u;
      let topY, botY, halfW;
      if (u <= 0.54) {
        const s = u / 0.54;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.15 + 0.85 * sinS;
        const kw = 0.10 + 0.90 * Math.pow(sinS, 1.42);
        topY = 0.242 * kv;
        botY = -0.222 * kv;
        halfW = 0.222 * kw;
      } else {
        const ft = (u - 0.54) / 0.46;
        const neckContour = 1 - 0.036 * Math.exp(-Math.pow((ft - 0.42) / 0.16, 2));
        const melonLift = 0.024 * Math.exp(-Math.pow((ft - 0.72) / 0.19, 2));
        topY = 0.242 * Math.pow(Math.cos(ft * Math.PI * 0.46), 0.76) * neckContour + melonLift;
        botY = -0.222 * Math.pow(Math.cos(ft * Math.PI * 0.47), 0.90) * neckContour;
        halfW = 0.222 * Math.pow(Math.cos(ft * Math.PI * 0.46), 0.82) * neckContour;
      }
      return { z, topY, botY, halfW, noseCapSpan: 0.082 };
    });

    // 9-b) 상괭이(Neophocaena asiaeorientalis) 전용: 부리 돌출 0% 동글동글 구형 아기 이마 멜론 + 낮고 매끈한 등마루 융기선 + 3D 웃는 입꼬리 보조개 & 통통한 볼살!
    const finlessPorpoiseBodyGeo = (() => {
      const geo = this._loftCetaceanGeo(56, 34, (u, smooth01) => {
        const z = -1.18 + 2.24 * u; // z = -1.18 ~ +1.06 (span = 2.24)
        let topY, botY, halfW, ridgeLift = 0.0;
        if (u <= 0.56) {
          const s = u / 0.56;
          const sinS = Math.sin(s * Math.PI * 0.5);
          topY = 0.224 * (0.095 + 0.905 * Math.pow(sinS, 0.90));
          botY = -0.204 * (0.095 + 0.905 * Math.pow(sinS, 0.94));
          halfW = 0.208 * (0.055 + 0.945 * Math.pow(sinS, 1.46));
          if (u >= 0.16) {
            ridgeLift = 0.019 * Math.sin(((u - 0.16) / 0.40) * Math.PI);
          }
        } else {
          const ft = (u - 0.56) / 0.44;
          const melonDome = 0.032 * Math.exp(-Math.pow((ft - 0.74) / 0.22, 2.0));
          const snoutDrop = smooth01(0.55, 0.98, ft);
          topY = 0.224 * Math.pow(Math.max(0.05, Math.cos(ft * Math.PI * 0.462)), 0.68) + melonDome - snoutDrop * 0.022;
          botY = -0.204 * Math.pow(Math.max(0.20, Math.cos(ft * Math.PI * 0.448)), 0.78) - snoutDrop * 0.026;
          halfW = 0.208 * Math.pow(Math.max(0.07, Math.cos(ft * Math.PI * 0.458)), 0.74);
        }
        return { z, topY, botY, halfW, crossExp: 0.95, ridgeLift, noseCapSpan: 0.108 };
      });
      if (geo && geo.attributes && geo.attributes.position) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let vx = pos.getX(i);
          let vy = pos.getY(i);
          let vz = pos.getZ(i);
          const ax = Math.abs(vx);
          if (vz >= 0.775 && vz <= 1.055) {
            const smileU = sm01(1.035, 0.79, vz);
            const smileY = -0.058 + 0.066 * Math.pow(smileU, 1.25);
            const dyS = vy - smileY;
            const zSmileEnv = sm01(0.775, 0.802, vz) * sm01(1.058, 1.012, vz);
            // (a) 위로 활짝 휘어 올라가는 초승달 미소 홈(Upcurved Smile Groove)
            if (Math.abs(dyS) < 0.022) {
              const gWave = Math.cos((dyS / 0.022) * Math.PI * 0.5);
              const depth = 0.012 * gWave * gWave * zSmileEnv;
              if (ax > 0.012) {
                vx -= Math.sign(vx) * Math.min(ax * 0.42, depth);
              }
              if (vz > 0.94) {
                vz -= depth * 0.75 * sm01(0.94, 1.03, vz);
              }
            }
            // (b) 미소 바로 위 포동포동하게 올라붙은 통통한 아기 볼살(Cheek Cushion)
            if (dyS >= 0.015 && dyS <= 0.085 && vz >= 0.78 && vz <= 0.985 && ax > 0.018) {
              const cBell = Math.sin(((dyS - 0.015) / 0.070) * Math.PI);
              const cZ = Math.sin(sm01(0.78, 0.985, vz) * Math.PI);
              const puff = 0.011 * cBell * cZ;
              vx += Math.sign(vx) * puff;
              vy += puff * 0.25;
            }
          }
          pos.setXYZ(i, vx, vy, vz);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      }
      return geo;
    })();

    // 10) 수염고래 5종(혹등·대왕·밍크·귀신·무지개수호고래) 전용: 날렵한 유선형 전신 + 납작한 U자 아치 윗턱(Rostrum) + 볼록한 여과주머니 배!
    const baleenForeBody = this._loftCetaceanGeo(44, 28, (u) => {
      const z = -1.24 + 2.48 * u;
      let topY, botY, halfW;
      let upperWScale = 1.0, lowerWScale = 1.0, ridgeLift = 0.0;
      if (u <= 0.55) {
        const s = u / 0.55;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.15 + 0.85 * sinS;
        const kw = 0.095 + 0.905 * Math.pow(sinS, 1.42);
        topY = 0.228 * kv;
        botY = -0.248 * kv;
        halfW = 0.238 * kw;
      } else {
        const ft = (u - 0.55) / 0.45;
        // 윗턱(Rostrum)은 수면과 나란히 유려하게 낮아지며 중앙 능선과 분기공 언덕 유지
        const blowholeGuard = 0.014 * Math.exp(-Math.pow((ft - 0.28) / 0.14, 2));
        topY = 0.228 * Math.pow(1 - Math.pow(ft, 1.32) * 0.80, 0.95) + blowholeGuard;
        // 아랫턱과 목구멍 주름 배(Ventral pouch)는 넉넉한 활 모양 곡선으로 감싸임
        const pouch = 1 + 0.09 * Math.sin(ft * Math.PI);
        botY = -0.248 * pouch * Math.pow(Math.cos(ft * Math.PI * 0.465), 0.78);
        // 위에서 본 U자형 고딕 아치 주둥이 폭 (뾰족한 마름모 현상 완전 제거!)
        halfW = 0.238 * Math.pow(Math.cos(ft * Math.PI * 0.455), 0.68);
        upperWScale = 1 - ft * 0.10;
        lowerWScale = 1 + ft * 0.06;
        ridgeLift = 0.016 * Math.sin(ft * Math.PI);
      }
      return { z, topY, botY, halfW, upperWScale, lowerWScale, ridgeLift, noseCapSpan: 0.075 };
    });

    // 11) 향유고래(Sperm Whale) 전용: 전체 몸길이의 38%를 차지하는 장엄하고 묵직한 사각 블록형 스퍼마세티 두상 + 배 아래 매끄럽게 밀착된 슬림 하악!
    const spermForeBody = this._loftCetaceanGeo(50, 30, (u, smooth01) => {
      const z = -1.22 + 2.44 * u;
      let topY, botY, halfW;
      let crossExp = 1.0, upperWScale = 1.0, lowerWScale = 1.0;
      if (u <= 0.46) {
        const s = u / 0.46;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const kv = 0.14 + 0.86 * sinS;
        const kw = 0.10 + 0.90 * Math.pow(sinS, 1.35);
        topY = 0.286 * kv;
        botY = -0.210 * kv;
        halfW = 0.214 * kw;
      } else {
        const ft = (u - 0.46) / 0.54;
        const prowDrop = smooth01(0.89, 1.0, ft);
        // 이마가 코끝 직전까지 높고 반듯한 사각 상자 형태로 뻗은 뒤 뭉툭하게 마감되는 진짜 향유고래 두상!
        topY = (0.286 - ft * 0.020) * (1 - prowDrop * 0.30);
        // 가슴에서 스퍼마세티 앞턱 단차까지 자연스럽게 올라가 슬림 하악이 품어지는 실제 복부·입천장 라인
        botY = -0.210 + smooth01(0.05, 0.48, ft) * 0.172 + smooth01(0.78, 1.0, ft) * 0.016;
        halfW = 0.214 * (1 - smooth01(0.08, 0.82, ft) * 0.13) * (1 - smooth01(0.89, 1.0, ft) * 0.32);
        crossExp = 1.0 - smooth01(0.05, 0.40, ft) * 0.36;
        upperWScale = 1 + smooth01(0.12, 0.86, ft) * 0.09;
        lowerWScale = 1 - smooth01(0.14, 0.82, ft) * 0.30;
      }
      return { z, topY, botY, halfW, crossExp, upperWScale, lowerWScale, noseCapSpan: 0.044 };
    });

    // 뿔이나 어색한 틈 없이 스퍼마세티 머리 아랫면에 단정히 다물려 밀착되는 실제 향유고래 슬림 하악!
    const spermLowerJaw = this._loftCetaceanGeo(26, 18, (u, smooth01) => {
      const z = 0.22 + 0.74 * u; // 코끝(+1.22)보다 0.26m 뒤쪽(+0.96)에서 단정히 마감되는 좁고 긴 아래턱
      const tap = smooth01(0.0, 0.92, u);
      const topY = -0.026;
      const botY = -0.134 + tap * 0.042;
      const halfW = 0.072 * (1 - tap * 0.54);
      return { z, topY, botY, halfW, crossExp: 0.84, noseCapSpan: 0.10 };
    });

    const spermDorsalHumpGeo = this._extrudeFinGeo(sh => {
      sh.moveTo(0.16, -0.01);
      sh.bezierCurveTo(0.09, 0.042, 0.01, 0.084, -0.05, 0.082);
      sh.quadraticCurveTo(-0.13, 0.072, -0.20, -0.01);
      sh.closePath();
    }, 0.044, 'yz');

    // 하위 호환용 꼬리자루·기본 고래 바디 지오메트리 참조 유지
    const cetaceanPeduncle = baleenForeBody;
    const dolphinBody = dolphinForeBody;
    const porpoiseBody = belugaForeBody;
    const whaleBody = baleenForeBody;
    const spermWhaleBody = spermForeBody;

    // 12-a) 독도 강치·북방물개(물개과 Otariidae) 전용: 유연한 목선 + 뾰족하지 않고 도톰·온화한 실제 강치 두상·주둥이 일체형 조형!
    const sealionBodyGeo = this._loftCetaceanGeo(44, 28, (u, smooth01) => {
      const z = -0.90 + 1.66 * u; // -0.90(뒷발목) ~ +0.76(도톰한 코끝)
      let topY, botY, halfW;
      if (u <= 0.56) {
        const s = u / 0.56;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const bodyEnv = 0.22 + 0.78 * Math.pow(sinS, 0.88);
        topY = 0.232 * bodyEnv - (1 - s) * 0.028;
        botY = -0.218 * bodyEnv - (1 - s) * 0.018;
        halfW = 0.238 * (0.26 + 0.74 * Math.pow(sinS, 1.0));
      } else {
        const ft = (u - 0.56) / 0.44; // 0(가슴) -> 1(코끝)
        const neckLift = smooth01(0.04, 0.54, ft) * 0.145;
        const skullCrown = Math.exp(-Math.pow((ft - 0.46) / 0.24, 2)) * 0.056;
        const snoutBlend = smooth01(0.62, 0.86, ft);

        // noseCapSpan이 반구형으로 매끄럽게 마감하므로, 그 직전 주둥이 두께·너비를 도톰하게 유지해 원뿔형 뾰족 코 방지!
        const headTop = 0.232 * (1 - ft * 0.20) + neckLift + skullCrown;
        const snoutTop = 0.274 - Math.max(0, ft - 0.66) * 0.044;
        topY = headTop * (1 - snoutBlend) + snoutTop * snoutBlend;

        const chestBot = -0.218 * (1 - smooth01(0.0, 0.54, ft) * 0.78) + neckLift * 0.66;
        const snoutBot = 0.104 + Math.max(0, ft - 0.66) * 0.026;
        botY = chestBot * (1 - snoutBlend) + snoutBot * snoutBlend;

        const neckW = 0.238 * (1 - smooth01(0.0, 0.46, ft) * 0.28);
        const cheekW = neckW + Math.exp(-Math.pow((ft - 0.48) / 0.24, 2)) * 0.018;
        const snoutW = 0.124 - Math.max(0, ft - 0.66) * 0.032;
        halfW = cheekW * (1 - snoutBlend) + snoutW * snoutBlend;
      }
      return { z, topY, botY, halfW, noseCapSpan: 0.14 };
    });

    // 12-b) 점박이물범·해달 전용: 포동포동 매끈한 원통형 몸통 + 동그란 두상과 짧고 도톰한 주둥이가 자연스럽게 이어진 일체형 조형!
    const pinnipedBody = this._loftCetaceanGeo(40, 26, (u, smooth01) => {
      const z = -0.84 + 1.52 * u; // -0.84 ~ +0.68
      let topY, botY, halfW;
      if (u <= 0.58) {
        const s = u / 0.58;
        const sinS = Math.sin(s * Math.PI * 0.5);
        const env = 0.24 + 0.76 * Math.pow(sinS, 0.84);
        topY = 0.256 * env - (1 - s) * 0.02;
        botY = -0.242 * env - (1 - s) * 0.02;
        halfW = 0.270 * (0.28 + 0.72 * Math.pow(sinS, 0.92));
      } else {
        const ft = (u - 0.58) / 0.42;
        const lift = smooth01(0.06, 0.56, ft) * 0.064;
        const crown = Math.exp(-Math.pow((ft - 0.46) / 0.27, 2)) * 0.056;
        const snoutB = smooth01(0.64, 0.88, ft);
        topY = (0.256 * (1 - ft * 0.22) + lift + crown) * (1 - snoutB) + (0.220 - Math.max(0, ft - 0.68) * 0.036) * snoutB;
        botY = (-0.242 * (1 - smooth01(0.0, 0.58, ft) * 0.78) + lift * 0.56) * (1 - snoutB) + (0.040 + Math.max(0, ft - 0.68) * 0.024) * snoutB;
        const headW = 0.270 * (1 - smooth01(0.0, 0.50, ft) * 0.24);
        const muzzleW = 0.136 - Math.max(0, ft - 0.66) * 0.028;
        halfW = headW * (1 - snoutB) + muzzleW * snoutB;
      }
      return { z, topY, botY, halfW, noseCapSpan: 0.16 };
    });

    // 13) 황제펭귄·바위뛰기펭귄 전용: 기본 구면(sqrt(1-h^2))을 해치지 않는 연속 곡률 설계로 뾰족 머리·발목 꺾임 없는 매끈한 실제 펭귄 조형!
    const penguinBody = this._sculptBodyGeo(40, 32, (x, y, z) => {
      const h = y * 2; // -1(발밑) ~ +1(정수리) — 기본 구 좌표계 자체가 이미 완벽한 sqrt(1-h^2) 돔을 형성!
      const neckDip = Math.exp(-Math.pow((h - 0.34) / 0.19, 2)) * 0.052;
      const bellySwell = Math.exp(-Math.pow((h + 0.16) / 0.46, 2)) * 0.205;
      const headRound = h > 0.36 ? Math.min(1, (h - 0.36) / 0.42) * 0.035 : 0;

      const rx = 0.65 + bellySwell - neckDip - headRound * 0.4;
      const rz = 0.65 + bellySwell * 0.94 - neckDip * 0.75 + headRound * 0.3;

      let shiftZ = Math.exp(-Math.pow((h - 0.56) / 0.34, 2)) * 0.026;
      if (z > 0) {
        shiftZ += Math.exp(-Math.pow((h + 0.08) / 0.44, 2)) * 0.048;
      } else if (h < -0.44) {
        const tailU = Math.min(1, (-0.44 - h) / 0.56);
        shiftZ -= Math.sin(tailU * Math.PI * 0.85) * 0.135 * Math.pow(Math.abs(z * 2), 0.85);
      }
      return [x * rx, y * 1.24, z * rz + shiftZ];
    }, 'penguin');

    // 14-a) 각질 바다거북(푸른·붉은·알비노 바다거북) 전용 유선형 수중익 등갑: 넉넉한 어깨 + 물방울 후방 아치 + 목 오목 홈 + 연갑판 테두리 림!
    const seaTurtleCarapaceGeo = this._sculptBodyGeo(48, 34, (x, y, z) => {
      const nx = x * 2;
      const ny = y * 2;
      const nz = z * 2;
      const uZ = (nz + 1) * 0.5; // 0(꼬리 끝) -> 1(앞 목 홈)

      const shoulderEnv = Math.sin(Math.pow(uZ, 0.72) * Math.PI * 0.94);
      const rearTaper = uZ < 0.56 ? Math.pow(uZ / 0.56, 0.60) : 1.0;
      const halfW = 0.54 * (0.18 + 0.82 * shoulderEnv * (0.34 + 0.66 * rearTaper));
      const rimLip = 1.0 + Math.exp(-(ny * ny) / 0.032) * 0.078;

      const nuchalArch = sm01(0.78, 1.0, uZ) * Math.exp(-nx * nx * 8.5) * 0.052;
      const wz = -0.72 + uZ * 1.28 - nuchalArch;

      const archZ = Math.sin(Math.pow(uZ, 0.76) * Math.PI) * (0.38 + 0.62 * Math.pow(uZ, 0.42));
      const wy = ny >= 0
        ? (Math.pow(ny, 0.78) * (0.255 * archZ + 0.022) - Math.exp(-(ny * ny) / 0.04) * 0.010)
        : (ny * 0.046 * archZ - 0.006);
      return [nx * halfW * rimLip, wy, wz];
    }, 'top');
    const turtleCarapace = seaTurtleCarapaceGeo;

    // 14-b) 바다거북 전용 유선형 방패 배갑(Plastron): 등갑 아랫면에 빈틈없이 맞물리는 매끈한 수중 복부 방패!
    const seaTurtlePlastronGeo = this._sculptBodyGeo(40, 28, (x, y, z) => {
      const nx = x * 2;
      const ny = y * 2;
      const nz = z * 2;
      const uZ = (nz + 1) * 0.5;
      const halfW = 0.44 * (0.18 + 0.82 * Math.sin(Math.pow(uZ, 0.74) * Math.PI * 0.95));
      const wz = -0.63 + uZ * 1.12;
      const wy = ny >= 0
        ? (0.016 * ny)
        : (-0.010 - Math.pow(-ny, 0.58) * 0.086 * Math.sin(Math.pow(uZ, 0.80) * Math.PI));
      return [nx * halfW, wy, wz];
    }, 'top');

    // 14-c) 장수거북(Leatherback) 전용 7-능선 일체형 눈물방울 가죽 등갑 (고밀도 56x40 · 중앙 1 + 좌우 각 3줄 종주 산맥 능선 일체 조각!)
    const leatherbackCarapaceGeo = (() => {
      const ridgePosArr = [0, -0.31, 0.31, -0.62, 0.62, -0.90, 0.90];
      const ridgeHArr = [0.052, 0.045, 0.045, 0.038, 0.038, 0.030, 0.030];
      const geo = this._sculptBodyGeo(56, 40, (x, y, z) => {
        const ny = y * 2;
        const nz = z * 2;
        const uZ = (nz + 1) * 0.5; // 0(뾰족한 꼬리 끝) -> 1(넓은 앞어깨·목)
        const maxSphereX = Math.sqrt(Math.max(0.0004, 0.25 - z * z));
        const relX = Math.max(-1, Math.min(1, x / maxSphereX)); // 등갑 폭 대비 정규화 가로 위치 [-1, +1]

        // 어깨(z≈+0.32)는 넓고 당당하며 뒤쪽 꼬리 끝(z=-0.86)으로 길고 뾰족한 눈물방울 방패형 수렴!
        const tearW = Math.pow(uZ, 0.66) * Math.sin(Math.pow(uZ, 0.85) * Math.PI * 0.91 + 0.08);
        const halfW = 0.56 * Math.max(0.042, tearW * 1.08);
        const nuchalIndent = sm01(0.80, 1.0, uZ) * Math.exp(-relX * relX * 8.0) * 0.050;
        const wz = -0.86 + uZ * 1.44 - nuchalIndent;

        const archZ = Math.sin(Math.pow(uZ, 0.72) * Math.PI) * (0.32 + 0.68 * Math.pow(uZ, 0.45));
        let wy;
        let wx;
        if (ny >= 0) {
          wx = relX * halfW;
          const baseDome = Math.pow(ny, 0.76) * (0.245 * archZ + 0.018);
          const longEnv = Math.sin(Math.pow(uZ, 0.72) * Math.PI) * (0.30 + 0.70 * Math.min(1, ny * 3.4));
          let ridgeLift = 0;
          for (let rIdx = 0; rIdx < 7; rIdx++) {
            const dR = Math.abs(relX - ridgePosArr[rIdx]);
            if (dR < 0.13) {
              ridgeLift += Math.pow(1 - dR / 0.13, 1.6) * ridgeHArr[rIdx] * longEnv;
            }
          }
          wy = baseDome + ridgeLift;
        } else {
          const underIn = 1.0 - Math.pow(-ny, 1.2) * 0.22;
          wx = relX * halfW * underIn;
          wy = ny * 0.068 * archZ - 0.008;
        }
        return [wx, wy, wz];
      }, 'top');

      // 7줄 능선 마루와 텍스처 크레스트 하이라이트가 앞단~꼬리끝까지 100% 일치하도록 정규화 폭(relX) 기반 UV 부여
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vz = p.getZ(i);
          const uZ = Math.max(0, Math.min(1, (vz + 0.86) / 1.44));
          const tearW = Math.pow(uZ, 0.66) * Math.sin(Math.pow(uZ, 0.85) * Math.PI * 0.91 + 0.08);
          const halfW = 0.56 * Math.max(0.042, tearW * 1.08);
          const relX = Math.max(-1, Math.min(1, vx / Math.max(0.02, halfW)));
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, 0.5 + 0.48 * relX));
          uvs[i * 2 + 1] = Math.max(0.01, Math.min(0.99, uZ));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();

    // 15) 가오리·만타 전용 매끄러운 마름모 곡면 몸통 디스크
    const rayDisc = this._sculptBodyGeo(36, 24, (x, y, z) => {
      const ax = Math.abs(x * 2);
      const wingZScale = Math.max(0.22, 1 - Math.pow(ax, 1.15) * 0.78);
      const sweepBack = -Math.pow(ax, 1.6) * 0.18;
      const thinEdge = Math.max(0.18, 1 - ax * 0.78);
      return [x * 1.45, y * 0.30 * thinEdge, z * 1.24 * wingZScale + sweepBack];
    }, 'top');

    // 16) 광어(넙치) 전용 프릴 지느러미 일체형 납작 타원 몸통 — 절벽 단차 없는 연속 돔 곡면
    const flatfishDisc = this._sculptBodyGeo(42, 28, (x, y, z) => {
      const edgeR = Math.min(1, Math.hypot(x * 2, z * 2));
      const frillBlend = sm01(0.68, 0.88, edgeR);
      const frillWave = Math.sin(Math.atan2(z, x) * 22) * 0.025 * frillBlend;
      const thickness = 0.24 - sm01(0.56, 0.86, edgeR) * 0.14;
      return [x * 1.18, y * thickness + frillWave, z * 1.48];
    }, 'top');

    // 17) 서해 꽃게·대게 전용: 양옆 끝이 날카롭게 뻗은 측가시(Lateral Spines)와 앞옆 톱니가 살아있는 와이드 부채형 등딱지!
    const crabCarapace = this._sculptBodyGeo(38, 24, (x, y, z) => {
      const nx = x * 2; // -1 ~ +1
      const nz = z * 2; // -1(뒷가장자리) ~ +1(앞이마)
      const ax = Math.abs(nx);
      // 꽃게 특유의 양옆 끝 뾰족한 큰 가시(nz ≈ 0.08 부근에서 바깥으로 예리하게 돌출)
      const spineBell = Math.exp(-Math.pow((nz - 0.08) / 0.24, 2));
      const lateralFlare = 1.0 + Math.pow(ax, 1.65) * 0.48 * spineBell;
      // 앞옆가장자리(Anterolateral) 톱니 굴곡 디테일
      const sawTeeth = (nz > 0.06 && ax > 0.24)
        ? Math.sin(ax * Math.PI * 7.5) * 0.022 * Math.min(1, (1 - ax) * 3.0)
        : 0;
      // 뒷가장자리는 사다리꼴로 단정하게 좁아짐
      const rearNarrow = nz < 0.04 ? (1.0 - Math.pow(Math.min(1, (0.04 - nz) / 1.04), 1.25) * 0.44) : 1.0;
      const zProfile = 1.0 - Math.pow(ax, 1.35) * 0.34;
      // 등딱지 위쪽 위구역·심장구역의 자연스러운 볼록 입체감
      const gastricBump = y > 0 ? Math.exp(-(nx * nx * 3.2 + (nz - 0.06) * (nz - 0.06) * 3.8)) * 0.055 : 0;
      const domeY = (y > 0 ? Math.pow(y * 2, 0.84) * 0.23 : y * 0.26) * (1 - Math.pow(ax, 1.8) * 0.52) + gastricBump;
      return [
        nx * 0.56 * lateralFlare * rearNarrow,
        domeY,
        nz * 0.44 * zProfile + sawTeeth
      ];
    }, 'top');

    // 18) 오징어·갑오징어 전용 유선형 외투막(맨틀)
    const squidMantle = this._sculptBodyGeo(22, 16, (x, y, z) => {
      const t = z * 2; // +1(다리쪽 입구) ~ -1(뾰족한 뒤끝)
      const tip = t < 0 ? Math.max(0.12, 1 - Math.pow(-t, 1.35) * 0.88) : (0.88 + t * 0.08);
      return [x * 0.68 * tip, y * 0.58 * tip, z * 1.45];
    }, 'top');

    // 19) 해파리 전용 12꽃잎 주름 우산 갓(벨) 조형
    const jellyDome = new THREE.SphereGeometry(0.5, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
    if (jellyDome.attributes && jellyDome.attributes.position) {
      const jp = jellyDome.attributes.position;
      for (let i = 0; i < jp.count; i++) {
        const x = jp.getX(i);
        const y = jp.getY(i);
        const z = jp.getZ(i);
        const ang = Math.atan2(z, x);
        const rimFactor = Math.max(0, 1 - Math.max(0, y) * 2.2);
        const scallop = 1 + Math.cos(ang * 12) * 0.065 * rimFactor;
        jp.setXYZ(i, x * scallop, y + Math.cos(ang * 12) * 0.022 * rimFactor, z * scallop);
      }
      jp.needsUpdate = true;
      if (jellyDome.computeVertexNormals) jellyDome.computeVertexNormals();
    }

    // =========================================================================
    // 정교한 곡선 지느러미 · 꼬리 · 집게발 · 별불가사리 · 해마 S자 곡선 조형
    // =========================================================================
    // 갈라진 V자 초승달 어류 꼬리지느러미 (YZ 평면, 원점 0,0에서 -Z 방향으로 뻗음)
    const forkedTailFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.05);
      sh.quadraticCurveTo(-0.22, 0.24, -0.46, 0.36);
      sh.quadraticCurveTo(-0.36, 0.14, -0.22, 0.0);
      sh.quadraticCurveTo(-0.36, -0.14, -0.46, -0.36);
      sh.quadraticCurveTo(-0.22, -0.24, 0, -0.05);
      sh.closePath();
    }, 0.024, 'yz');

    // 산호초·복어·바리과 둥근 부채형 꼬리지느러미
    const fanTailFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.05);
      sh.quadraticCurveTo(-0.18, 0.22, -0.38, 0.24);
      sh.bezierCurveTo(-0.46, 0.10, -0.46, -0.10, -0.38, -0.24);
      sh.quadraticCurveTo(-0.18, -0.22, 0, -0.05);
      sh.closePath();
    }, 0.022, 'yz');

    // 참다랑어·고등어·방어 고속 회유어 전용 날렵한 초승달 꼬리지느러미 (YZ 평면)
    const lunateTailFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.045);
      sh.bezierCurveTo(-0.14, 0.28, -0.30, 0.44, -0.44, 0.50);
      sh.quadraticCurveTo(-0.32, 0.24, -0.19, 0.0);
      sh.quadraticCurveTo(-0.32, -0.24, -0.44, -0.50);
      sh.bezierCurveTo(-0.30, -0.44, -0.14, -0.28, 0, -0.045);
      sh.closePath();
    }, 0.022, 'yz');

    // 흰동가리 전용 둥근 부채형 가슴지느러미 (+X 방향으로 뻗음, XZ 평면)
    const roundPectoral = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.08);
      sh.bezierCurveTo(0.18, 0.18, 0.40, 0.14, 0.42, -0.01);
      sh.bezierCurveTo(0.40, -0.16, 0.18, -0.18, 0, -0.08);
      sh.closePath();
    }, 0.020, 'xz');

    // 갑오징어 몸통 둘레 전체를 감싸는 물결 스커트 지느러미 (XZ 평면)
    const cuttleSkirtGeo = this._extrudeFinGeo(sh => {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wave = 1.0 + 0.065 * Math.sin(a * 10);
        const px = Math.sin(a) * 0.60 * wave;
        const py = Math.cos(a) * 0.72 * (1.0 + 0.045 * Math.cos(a * 8));
        if (i === 0) sh.moveTo(px, py);
        else sh.lineTo(px, py);
      }
      sh.closePath();
    }, 0.018, 'xz');

    // 나비고기 등지느러미 뒤쪽 끝에서 우아하게 길게 뻗어 나오는 3D 실깃(Threadfin)
    const butterflyFilamentGeo = this._taperedCurveGeo([
      [0, 0.34, -0.14],
      [0, 0.48, -0.38],
      [0, 0.56, -0.66],
      [0, 0.52, -0.92]
    ], 0.022, 0.0025, 16, 6);

    // 철갑상어 등·옆구리 방패 굳비늘(Scutes) 입체 다이아몬드 파츠
    const scuteDiamondGeo = new THREE.OctahedronGeometry(0.068, 0);

    // 장수거북(Leatherback) 등딱지 위 5줄 세로 능선(Longitudinal Keels) 전용 아치 리지
    const buildKeelCurve = (kx, archScale) => this._tubeCurveGeo([
      [kx, 0.02 * archScale, 0.46],
      [kx * 1.04, 0.24 * archScale, 0.22],
      [kx * 1.06, 0.30 * archScale, 0.0],
      [kx * 0.98, 0.22 * archScale, -0.26],
      [kx * 0.78, 0.05 * archScale, -0.52]
    ], 0.024, 16, 6);
    const leatherbackKeels = [
      buildKeelCurve(0, 1.04),
      buildKeelCurve(-0.20, 0.94),
      buildKeelCurve(0.20, 0.94),
      buildKeelCurve(-0.37, 0.72),
      buildKeelCurve(0.37, 0.72)
    ];

    // 상어 전용 비대칭 초승달 꼬리지느러미 (윗엽이 길고 날렵함!)
    const sharkTailFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.06);
      sh.quadraticCurveTo(-0.26, 0.32, -0.58, 0.48);
      sh.quadraticCurveTo(-0.42, 0.18, -0.24, 0.02);
      sh.quadraticCurveTo(-0.34, -0.14, -0.40, -0.28);
      sh.quadraticCurveTo(-0.18, -0.18, 0, -0.05);
      sh.closePath();
    }, 0.028, 'yz');

    // 고래·돌고래 전용 유체역학 S-커브 리딩엣지 & 중앙 노치(홈) 수평 꼬리지느러미 (XZ 평면)
    const whaleFlukes = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.08);
      sh.bezierCurveTo(0.18, 0.07, 0.46, -0.06, 0.72, -0.28);
      sh.quadraticCurveTo(0.66, -0.36, 0.48, -0.34);
      sh.bezierCurveTo(0.28, -0.30, 0.12, -0.22, 0.03, -0.20);
      sh.lineTo(0, -0.27);
      sh.lineTo(-0.03, -0.20);
      sh.bezierCurveTo(-0.12, -0.22, -0.28, -0.30, -0.48, -0.34);
      sh.quadraticCurveTo(-0.66, -0.36, -0.72, -0.28);
      sh.bezierCurveTo(-0.46, -0.06, -0.18, 0.07, 0, 0.08);
      sh.closePath();
    }, 0.024, 'xz');

    // 혹등고래·무지개수호고래 전용: 팔처럼 어색하게 길어 보이지 않고 유체역학적으로 단정하게 후퇴한 물결 돌기(Tubercles) 가슴지느러미 (+X 방향, XZ 평면)
    const humpbackWingFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.10);
      sh.quadraticCurveTo(0.11, 0.11, 0.21, 0.06);
      sh.quadraticCurveTo(0.31, 0.07, 0.42, 0.00);
      sh.quadraticCurveTo(0.52, 0.01, 0.62, -0.10);
      sh.quadraticCurveTo(0.67, -0.16, 0.61, -0.21);
      sh.bezierCurveTo(0.44, -0.22, 0.20, -0.15, 0, -0.09);
      sh.closePath();
    }, 0.022, 'xz');

    // 범고래 전용 단정하고 둥근 타원 패들형 가슴지느러미 (+X 방향, XZ 평면)
    const orcaPaddleFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.11);
      sh.bezierCurveTo(0.19, 0.14, 0.43, 0.07, 0.47, -0.06);
      sh.bezierCurveTo(0.45, -0.19, 0.21, -0.20, 0, -0.10);
      sh.closePath();
    }, 0.024, 'xz');

    // 범고래 전용 당당하게 솟은 돛 모양 등지느러미 (YZ 평면)
    const orcaDorsalFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0.20, -0.03);
      sh.bezierCurveTo(0.12, 0.26, -0.02, 0.56, -0.10, 0.66);
      sh.quadraticCurveTo(-0.16, 0.64, -0.14, 0.48);
      sh.quadraticCurveTo(-0.10, 0.22, -0.18, -0.03);
      sh.closePath();
    }, 0.024, 'yz');

    // 혹등고래 전용 완만한 등 언덕(Hump) + 작은 갈고리 등지느러미 일체형 (YZ 평면)
    const humpbackDorsalFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0.26, -0.03);
      sh.quadraticCurveTo(0.12, 0.09, -0.02, 0.16);
      sh.quadraticCurveTo(-0.12, 0.22, -0.18, 0.18);
      sh.quadraticCurveTo(-0.14, 0.08, -0.22, -0.03);
      sh.closePath();
    }, 0.024, 'yz');

    // 일각고래(Narwhal) 전용 실제 나선 꼬임 홈이 새겨진 일체형 진주 외뿔(Tusk) 조형 (도넛 링 0개!)
    const narwhalSpiralTusk = (() => {
      const length = 1.28;
      const radialSegs = 16;
      const heightSegs = 28;
      const geo = new THREE.CylinderGeometry(0.006, 0.044, length, radialSegs, heightSegs, false);
      geo.rotateX(Math.PI / 2); // +Z 방향으로 뻗음
      geo.translate(0, 0, length * 0.5);
      if (geo.attributes && geo.attributes.position) {
        const tp = geo.attributes.position;
        for (let i = 0; i < tp.count; i++) {
          const vx = tp.getX(i);
          const vy = tp.getY(i);
          const vz = tp.getZ(i);
          const r = Math.hypot(vx, vy);
          if (r > 0.0005) {
            const ang = Math.atan2(vy, vx);
            const u = vz / length;
            // 실제 일각고래 왼나사선(Left-handed helix) 2중 골 무늬
            const groove = 1 + Math.sin(ang * 2 + u * 26.0) * 0.14 * (1 - u * 0.65);
            tp.setXY(i, vx * groove, vy * groove);
          }
        }
        tp.needsUpdate = true;
        if (geo.computeVertexNormals) geo.computeVertexNormals();
      }
      return geo;
    })();

    // 상어·고등어용 뒤로 날렵하게 휜 낫 모양(팔케이트) 등지느러미
    const falcateDorsal = this._extrudeFinGeo(sh => {
      sh.moveTo(0.18, -0.02);
      sh.quadraticCurveTo(0.06, 0.28, -0.16, 0.42);
      sh.quadraticCurveTo(-0.08, 0.16, -0.18, -0.02);
      sh.closePath();
    }, 0.026, 'yz');

    // 돌고래·상괭이 전용 무이음새 3D 유체역학 초승달 등지느러미(뿌리 스커트 페어링 일체형) · 에어포일 가슴지느러미 · 수평 꼬리지느러미
    const dolphinDorsalFin = (() => {
      if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
        return this._extrudeFinGeo(sh => {
          sh.moveTo(0.24, -0.03);
          sh.bezierCurveTo(0.14, 0.18, 0.02, 0.36, -0.15, 0.41);
          sh.bezierCurveTo(-0.08, 0.22, -0.09, 0.08, -0.21, -0.03);
          sh.closePath();
        }, 0.024, 'yz');
      }
      const vSegs = 24;
      const rSegs = 20;
      const posArr = new Float32Array((vSegs + 1) * rSegs * 3);
      const uvArr = new Float32Array((vSegs + 1) * rSegs * 2);
      const idxArr = [];
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const tipCap = v > 0.92 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.92) / 0.08, 2.0))) : 1.0;
        const cy = -0.035 + 0.445 * Math.pow(v, 0.92);
        const zLead = 0.25 * Math.pow(1 - v, 1.35) - 0.15 * Math.pow(v, 1.15) + 0.045 * Math.sin(v * Math.PI);
        const baseFlare = Math.pow(Math.max(0, 1 - v / 0.28), 2.0) * (-0.075);
        const falcateNotch = Math.sin(Math.pow(v, 0.85) * Math.PI) * 0.042;
        const zTrail = -0.135 * (1 - v) - 0.158 * v + baseFlare + falcateNotch;
        const zMid = 0.5 * (zLead + zTrail);
        const halfChord = Math.max(0.0005, 0.5 * (zLead - zTrail) * tipCap);
        const rootFillet = Math.pow(Math.max(0, 1 - v / 0.22), 2.2) * 0.034;
        const bladeThick = 0.014 * (1 - v * 0.72) + 0.004 * (1 - v);
        const halfThickBase = Math.max(0.0004, (rootFillet + bladeThick) * tipCap);
        for (let ir = 0; ir < rSegs; ir++) {
          const theta = (ir / rSegs) * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const foilEnv = v < 0.22
            ? ((0.82 + 0.18 * cosT) * (1 - v / 0.22) + (0.64 + 0.36 * cosT) * (v / 0.22))
            : (0.64 + 0.36 * cosT);
          const pIdx = iv * rSegs + ir;
          posArr[pIdx * 3] = sinT * halfThickBase * foilEnv;
          posArr[pIdx * 3 + 1] = cy;
          posArr[pIdx * 3 + 2] = zMid + cosT * halfChord;
          uvArr[pIdx * 2] = Math.max(0.02, Math.min(0.98, v));
          uvArr[pIdx * 2 + 1] = Math.max(0.04, Math.min(0.96, 0.5 + 0.45 * cosT));
        }
      }
      for (let iv = 0; iv < vSegs; iv++) {
        for (let ir = 0; ir < rSegs; ir++) {
          const irN = (ir + 1) % rSegs;
          const a = iv * rSegs + ir;
          const b = (iv + 1) * rSegs + ir;
          const c = (iv + 1) * rSegs + irN;
          const d = iv * rSegs + irN;
          idxArr.push(a, d, b, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(idxArr);
      g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      g.computeVertexNormals();
      return g;
    })();

    const buildHydrofoilFlipperGeo = (spanStart, spanLen, zLeadFn, zTrailFn, baseThick) => {
      if (!THREE.BufferGeometry || !THREE.BufferAttribute) {
        return this._extrudeFinGeo(sh => {
          sh.moveTo(0, 0.09);
          sh.bezierCurveTo(0.18, 0.09, 0.38, 0.01, spanStart + spanLen, -0.15);
          sh.bezierCurveTo(0.30, -0.16, 0.14, -0.09, 0, -0.08);
          sh.closePath();
        }, 0.018, 'xz');
      }
      const uSegs = 24;
      const rSegs = 18;
      const posArr = new Float32Array((uSegs + 1) * rSegs * 3);
      const uvArr = new Float32Array((uSegs + 1) * rSegs * 2);
      const idxArr = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const rootCap = u < 0.025 ? Math.sqrt(Math.max(0, u / 0.025)) : 1.0;
        const tipCap = u > 0.93 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.93) / 0.07, 2.0))) : 1.0;
        const cap = rootCap * tipCap;
        const cx = spanStart + u * spanLen;
        const cy = -Math.pow(u, 1.25) * 0.022;
        const zLead = zLeadFn(u);
        const zTrail = zTrailFn(u);
        const zMid = 0.5 * (zLead + zTrail);
        const halfChord = Math.max(0.0005, 0.5 * (zLead - zTrail) * cap);
        const halfThick = Math.max(0.0004, (baseThick * Math.pow(1 - u, 1.30) + 0.0038 * (1 - u)) * cap);
        for (let ir = 0; ir < rSegs; ir++) {
          const theta = (ir / rSegs) * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const foilEnv = 0.65 + 0.35 * cosT;
          const pIdx = iu * rSegs + ir;
          posArr[pIdx * 3] = cx;
          posArr[pIdx * 3 + 1] = cy + sinT * halfThick * foilEnv;
          posArr[pIdx * 3 + 2] = zMid + cosT * halfChord;
          uvArr[pIdx * 2] = Math.max(0.02, Math.min(0.98, u));
          uvArr[pIdx * 2 + 1] = Math.max(0.04, Math.min(0.96, 0.5 + 0.45 * cosT));
        }
      }
      for (let iu = 0; iu < uSegs; iu++) {
        for (let ir = 0; ir < rSegs; ir++) {
          const irN = (ir + 1) % rSegs;
          const a = iu * rSegs + ir;
          const b = (iu + 1) * rSegs + ir;
          const c = (iu + 1) * rSegs + irN;
          const d = iu * rSegs + irN;
          idxArr.push(a, b, d, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(idxArr);
      g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      g.computeVertexNormals();
      return g;
    };

    const dolphinFlipperGeo = buildHydrofoilFlipperGeo(
      -0.05,
      0.59,
      u => 0.098 * (1 - Math.pow(u, 1.28)) - 0.165 * Math.pow(u, 1.55) + 0.032 * Math.sin(u * Math.PI),
      u => -0.078 * (1 - u) - 0.175 * u - 0.022 * Math.pow(1 - u, 2.2) + 0.026 * Math.sin(Math.pow(u, 0.85) * Math.PI),
      0.026
    );
    const dolphinFlipperGeoL = mirrorGeoX(dolphinFlipperGeo);

    const porpoiseFlipperGeo = buildHydrofoilFlipperGeo(
      -0.05,
      0.49,
      u => 0.092 * (1 - Math.pow(u, 1.18)) - 0.105 * Math.pow(u, 1.62) + 0.038 * Math.sin(u * Math.PI),
      u => -0.076 * (1 - u) - 0.115 * u - 0.018 * Math.pow(1 - u, 2.0) + 0.014 * Math.sin(u * Math.PI),
      0.025
    );
    const porpoiseFlipperGeoL = mirrorGeoX(porpoiseFlipperGeo);

    const dolphinFlukesGeo = (() => {
      if (!THREE.BufferGeometry || !THREE.BufferAttribute) return whaleFlukes;
      const xSegs = 36;
      const rSegs = 18;
      const posArr = new Float32Array((xSegs + 1) * rSegs * 3);
      const uvArr = new Float32Array((xSegs + 1) * rSegs * 2);
      const idxArr = [];
      for (let ix = 0; ix <= xSegs; ix++) {
        const s = (ix / xSegs) * 2 - 1;
        const absS = Math.abs(s);
        const tipCap = absS > 0.92 ? Math.sqrt(Math.max(0, 1 - Math.pow((absS - 0.92) / 0.08, 2.0))) : 1.0;
        const cx = s * 0.68;
        const zLead = 0.078 - 0.332 * Math.pow(absS, 1.48) + 0.024 * Math.sin(absS * Math.PI);
        const medianNotch = 0.052 * Math.exp(-Math.pow(absS / 0.075, 1.6));
        const zTrail = -0.235 * (1 - absS) - 0.268 * absS + medianNotch - 0.018 * Math.sin(absS * Math.PI);
        const zMid = 0.5 * (zLead + zTrail);
        const halfChord = Math.max(0.0005, 0.5 * (zLead - zTrail) * tipCap);
        const rootKeel = 0.020 * Math.exp(-Math.pow(absS / 0.16, 2.0));
        const halfThick = Math.max(0.0004, (rootKeel + 0.015 * (1 - absS * 0.78) + 0.0028) * tipCap);
        for (let ir = 0; ir < rSegs; ir++) {
          const theta = (ir / rSegs) * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const foilEnv = 0.64 + 0.36 * cosT;
          const pIdx = ix * rSegs + ir;
          posArr[pIdx * 3] = cx;
          posArr[pIdx * 3 + 1] = sinT * halfThick * foilEnv;
          posArr[pIdx * 3 + 2] = zMid + cosT * halfChord;
          uvArr[pIdx * 2] = Math.max(0.02, Math.min(0.98, absS));
          uvArr[pIdx * 2 + 1] = Math.max(0.04, Math.min(0.96, 0.5 + 0.45 * cosT));
        }
      }
      for (let ix = 0; ix < xSegs; ix++) {
        for (let ir = 0; ir < rSegs; ir++) {
          const irN = (ir + 1) % rSegs;
          const a = ix * rSegs + ir;
          const b = (ix + 1) * rSegs + ir;
          const c = (ix + 1) * rSegs + irN;
          const d = ix * rSegs + irN;
          idxArr.push(a, b, d, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(idxArr);
      g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      g.computeVertexNormals();
      return g;
    })();

    // 산호초어·돔·바리용 물결 리본 등지느러미
    const ribbonDorsal = this._extrudeFinGeo(sh => {
      sh.moveTo(0.26, -0.02);
      sh.quadraticCurveTo(0.18, 0.20, -0.04, 0.24);
      sh.quadraticCurveTo(-0.24, 0.26, -0.32, 0.08);
      sh.lineTo(-0.28, -0.02);
      sh.closePath();
    }, 0.020, 'yz');

    // 우아한 유선형 날개 가슴지느러미 / 물거북·고래 앞지느러미 (+X 방향으로 뻗음, XZ 평면)
    const sweptPectoral = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.09);
      sh.bezierCurveTo(0.24, 0.10, 0.52, 0.02, 0.62, -0.14);
      sh.quadraticCurveTo(0.34, -0.20, 0, -0.08);
      sh.closePath();
    }, 0.022, 'xz');

    // 가오리·만타 바깥 날개 블레이드 (+X 방향으로 펼쳐지는 유선형 삼각 날개)
    const rayWingBlade = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.42);
      sh.bezierCurveTo(0.36, 0.30, 0.72, 0.06, 0.88, -0.16);
      sh.quadraticCurveTo(0.45, -0.34, 0, -0.42);
      sh.closePath();
    }, 0.032, 'xz');

    // 쏠배감팽·날치용 부채살 깃털 지느러미
    const featherFin = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.06);
      sh.quadraticCurveTo(0.22, 0.24, 0.54, 0.22);
      sh.lineTo(0.42, 0.08);
      sh.lineTo(0.62, 0.02);
      sh.lineTo(0.42, -0.06);
      sh.lineTo(0.56, -0.18);
      sh.quadraticCurveTo(0.24, -0.22, 0, -0.08);
      sh.closePath();
    }, 0.018, 'xz');

    // 별불가사리 일체형 통통 오각 별 조형
    const starfishGeo = this._extrudeFinGeo(sh => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 0.52 : 0.22;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) sh.moveTo(px, py);
        else sh.lineTo(px, py);
      }
      sh.closePath();
    }, 0.09, 'xz');

    // 가리비·전복 부채형 조개껍데기 조형
    const scallopShellGeo = this._extrudeFinGeo(sh => {
      sh.moveTo(-0.14, -0.36);
      sh.lineTo(0.14, -0.36);
      sh.bezierCurveTo(0.48, -0.14, 0.52, 0.26, 0, 0.42);
      sh.bezierCurveTo(-0.52, 0.26, -0.48, -0.14, -0.14, -0.36);
      sh.closePath();
    }, 0.07, 'xz');

    // 소라게·앵무조개용 나선 고동 껍데기 조형 (LatheGeometry)
    let spiralShellGeo;
    if (THREE.LatheGeometry && THREE.Vector2) {
      const pts = [
        new THREE.Vector2(0.01, 0.48),
        new THREE.Vector2(0.10, 0.34),
        new THREE.Vector2(0.20, 0.18),
        new THREE.Vector2(0.32, 0.0),
        new THREE.Vector2(0.36, -0.16),
        new THREE.Vector2(0.24, -0.30),
        new THREE.Vector2(0.02, -0.34)
      ];
      spiralShellGeo = new THREE.LatheGeometry(pts, 18);
    } else {
      spiralShellGeo = new THREE.ConeGeometry(0.34, 0.72, 14);
    }

    // 오징어·앵무조개용 끝이 매끄럽게 가늘어지는 유선형 촉수
    const sinuousTentacle = this._taperedCurveGeo([
      [0, 0, 0],
      [0.10, -0.13, 0.02],
      [0.24, -0.25, -0.02],
      [0.36, -0.31, 0.03],
      [0.45, -0.26, 0.0]
    ], 0.044, 0.005, 16, 8);

    // 문어·주꾸미·뻘낙지 일체형 17-Bone SkinnedMesh & 덤보문어 전용 25-Bone 푸딩-우산 SkinnedMesh + 3D 볼륨 2단 귀 날개
    const octopusBodyGeo = this._buildSkinnedOctopusGeo('octopus');
    const webfootOctopusGeo = this._buildSkinnedOctopusGeo('webfoot');
    const longarmOctopusGeo = this._buildSkinnedOctopusGeo('longarm');
    const dumboOctopusGeo = this._buildDumboJellyBellGeo();
    const dumboEarBaseGeo = this._buildDumboEarPartGeo(false);
    const dumboEarTipGeo = this._buildDumboEarPartGeo(true);
    const dumboEarGeo = dumboEarBaseGeo;

    const jellyRibbonTentacle = this._taperedCurveGeo([
      [0, 0, 0],
      [0.03, -0.22, 0.02],
      [-0.03, -0.46, -0.02],
      [0.03, -0.70, 0.015],
      [-0.01, -0.92, 0]
    ], 0.014, 0.0012, 16, 6);

    const moonJellyBellGeo = this._buildJellyBellGeo('moon');
    const nettleJellyBellGeo = this._buildJellyBellGeo('nettle');
    const queenJellyBellGeo = this._buildJellyBellGeo('queen');
    const moonJellyPack = this._buildSkinnedJellyAppendagesGeo('moon');
    const nettleJellyPack = this._buildSkinnedJellyAppendagesGeo('nettle');
    const queenJellyPack = this._buildSkinnedJellyAppendagesGeo('queen');

    const seahorseSpiralTail = this._tubeCurveGeo([
      [0, 0.06, -0.02],
      [0, -0.14, -0.05],
      [0, -0.32, 0.04],
      [0, -0.44, 0.18],
      [0, -0.36, 0.28],
      [0, -0.26, 0.20]
    ], 0.055, 18, 8);

    const curvedAntenna = this._tubeCurveGeo([
      [0, 0, 0],
      [0.05, 0.14, 0.22],
      [0.14, 0.22, 0.48],
      [0.24, 0.16, 0.76]
    ], 0.016, 12, 6);

    // 채팅 감정표현 4종 전용 입체 3D 하트·별·음표·링 지오메트리 (추가 2D 캔버스 0개!)
    let emoteHeart3D;
    let emoteStar3D;
    if (THREE.Shape && THREE.ExtrudeGeometry) {
      const hs = new THREE.Shape();
      hs.moveTo(0, -0.18);
      hs.bezierCurveTo(-0.22, -0.02, -0.26, 0.18, -0.11, 0.22);
      hs.bezierCurveTo(-0.03, 0.24, 0, 0.16, 0, 0.13);
      hs.bezierCurveTo(0, 0.16, 0.03, 0.24, 0.11, 0.22);
      hs.bezierCurveTo(0.26, 0.18, 0.22, -0.02, 0, -0.18);
      hs.closePath();
      emoteHeart3D = new THREE.ExtrudeGeometry(hs, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.028,
        bevelSegments: 2
      });
      emoteHeart3D.translate(0, 0, -0.03);

      const ss = new THREE.Shape();
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 + Math.PI / 2;
        const r = k % 2 === 0 ? 0.22 : 0.095;
        const sx = Math.cos(ang) * r;
        const sy = Math.sin(ang) * r;
        if (k === 0) ss.moveTo(sx, sy);
        else ss.lineTo(sx, sy);
      }
      ss.closePath();
      emoteStar3D = new THREE.ExtrudeGeometry(ss, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.026,
        bevelSize: 0.022,
        bevelSegments: 2
      });
      emoteStar3D.translate(0, 0, -0.028);
    } else {
      emoteHeart3D = new THREE.SphereGeometry(0.16, 10, 8);
      emoteStar3D = new THREE.OctahedronGeometry(0.18, 0);
    }
    const emoteNoteStem = new THREE.CylinderGeometry(0.016, 0.016, 0.24, 6);
    const emoteRingGeo = new THREE.RingGeometry(0.42, 0.58, 32);
    emoteRingGeo.rotateX(-Math.PI / 2);

    // 만타가오리·매가오리·가오리 전용 일체형 5-본 스키닝 날개 디스크 + 세팔릭 혼(두각) + 바늘 테이퍼 채찍 꼬리
    const mantaWingBodyGeo = this._buildSkinnedRayWingGeo('manta');
    const eagleRayBodyGeo = this._buildSkinnedRayWingGeo('eagle');
    const stingrayBodyGeo = this._buildSkinnedRayWingGeo('ray');
    const mantaHornGeoL = this._buildMantaHornGeo(-1);
    const mantaHornGeoR = this._buildMantaHornGeo(1);
    const mantaWhipTailGeo = this._taperedCurveGeo([
      [0, 0.008, -0.58],
      [0, -0.004, -0.96],
      [0, -0.018, -1.36],
      [0, -0.028, -1.78]
    ], 0.026, 0.0022, 20, 8);
    const rayWhipTailGeo = this._taperedCurveGeo([
      [0, 0.006, -0.52],
      [0, -0.006, -0.86],
      [0, -0.016, -1.24]
    ], 0.023, 0.0024, 16, 8);

    // 은갈치(ribbon)·뱀장어류(eel) 5-본 스키닝 공유 지오메트리
    const hairtailBodyGeo = this._buildRibbonEelBodyGeo('hairtail');
    const hairtailDorsalGeo = this._buildRibbonContinuousFinGeo('hairtail');
    const eelBodyGeo = this._buildRibbonEelBodyGeo('eel');
    const eelDorsalGeo = this._buildRibbonContinuousFinGeo('eel');
    const oarfishBodyGeo = null;
    const oarfishDorsalGeo = null;
    const oarfishCrownRays = null;
    const oarfishPelvicUpperGeo = null;
    const oarfishPelvicLowerGeo = null;
    const oarfishPelvicPaddleGeo = null;
    const oarfishPelvicRayL = null;
    const oarfishPelvicRayR = null;

    // 신규 심해어 4종(통안어·무지개빗해파리·흡혈오징어·실러캔스), 클리오네 및 초롱아귀 전용 공유 지오메트리
    const barreleyeBodyGeo = this._buildBarreleyeBodyGeo();
    const barreleyeDomeGeo = this._buildBarreleyeDomeGeo();
    const combJellyBodyGeo = this._buildCombJellyBodyGeo();
    const vampireSquidGeo = this._buildDumboJellyBellGeo('vampiresquid');
    const vampireArmTipGeo = this._taperedCurveGeo(
      [[0, 0.015, -0.01], [0, -0.055, 0.045], [0, -0.135, 0.095], [0, -0.215, 0.135]],
      0.024,
      0.0022,
      14,
      7
    );
    const coelacanthBodyGeo = this._buildCoelacanthBodyGeo();
    const coelacanthTailGeo = this._buildCoelacanthTailGeo();
    const coelacanthFirstDorsalGeo = this._buildCoelacanthFirstDorsalGeo();
    const coelacanthLobeFinGeo = this._buildCoelacanthLobeFinGeo();
    const clioneBodyGeo = this._buildClioneBodyGeo();
    const clioneWingGeo = this._buildClioneWingGeo();
    const anglerBodyGeo = this._buildAnglerBodyGeo();
    const anglerHandFanGeo = this._buildAnglerFanGeo('hand');
    const anglerSmallFanGeo = this._buildAnglerFanGeo('small');
    const anglerTailFanGeo = this._buildAnglerFanGeo('tail');

    // 강치·물개·물범 전용: 몸통 안쪽 깊숙한 어깨 근육(-0.14)에서 두툼한 원통 상완으로 출발해
    // 아래·바깥·뒤쪽으로 유려한 3D 초승달 아치를 그리며 물갈퀴 패들로 펴지는 일체형 3D 앞지느러미!
    const sealionForeFlipper = (() => {
      const geo = this._sculptBodyGeo(34, 20, (x, y, z) => {
        const u = Math.max(0, Math.min(1, x + 0.5)); // 0(몸통 안쪽 어깨 뿌리) -> 1(물갈퀴 끝단)
        const theta = Math.atan2(y, z);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // 스팬 경로: 몸통 내부 위쪽 어깨 관절(-0.055)에서 아담하게 출발해 아래·바깥·뒤쪽으로 휘어지는 유선형 아치 (가슴 중앙 돌출 제로!)
        const cx = -0.055 + u * 0.455; // -0.055 ~ +0.40
        const cy = 0.042 - Math.pow(u, 1.15) * 0.182; // 몸통 내부 위쪽에서 옆구리 아래(-0.140)로 매끄럽게 하강
        const cz = 0.018 - Math.pow(u, 1.48) * 0.205; // 뒤쪽으로 우아하게 휘어지는 후퇴익 곡선

        // 단면 변화: 어깨 뿌리(u=0)는 아랫배 밖으로 절대 삐져나오지 않는 단정한 타원, 옆구리 밖에서 매끈한 패들로 전개
        const rootBlend = Math.pow(1 - u, 1.6);
        const tipTaper = 1 - Math.pow(Math.max(0, (u - 0.72) / 0.28), 1.65) * 0.72;
        const chordHalf = (0.068 * rootBlend + 0.115 * (1 - rootBlend * 0.40)) * tipTaper;
        const thickHalf = (0.044 * rootBlend + 0.017) * (1 - u * 0.50);

        // 뒷전 물결 주름(Trailing-edge digit scallops) 디테일
        const trailingScallop = (cosT < -0.25 && u > 0.35 && u < 0.95)
          ? Math.sin(u * Math.PI * 5.0) * 0.010 * (-cosT)
          : 0;

        // 날개 단면을 유영 각도(약 28도 하향 경사)에 맞춰 회전 결합
        const localZ = cosT * chordHalf + trailingScallop;
        const localY = sinT * thickHalf;
        const bank = -0.46 * Math.min(1, u * 1.25);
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
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, (vx + 0.055) / 0.455)); // u=0(어깨 뿌리 몸통색) -> u=1(지느러미 끝)
          uvs[i * 2 + 1] = Math.max(0.02, Math.min(0.98, 0.5 + vz * 1.8));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    const sealionForeFlipperL = mirrorGeoX(sealionForeFlipper);

    const sealionShoulderGeo = this._taperedCurveGeo([
      [-0.045, 0.042, 0.010],
      [0.015, 0.008, 0.014],
      [0.082, -0.032, -0.006]
    ], 0.058, 0.044, 10, 10);
    const sealionShoulderGeoL = mirrorGeoX(sealionShoulderGeo);

    const pinnipedHindFlipper = (() => {
      const geo = this._extrudeFinGeo(sh => {
        sh.moveTo(-0.035, 0.12);
        sh.lineTo(0.035, 0.12);
        sh.bezierCurveTo(0.10, -0.02, 0.21, -0.20, 0.25, -0.37);
        sh.quadraticCurveTo(0.20, -0.42, 0.16, -0.36);
        sh.quadraticCurveTo(0.12, -0.43, 0.08, -0.37);
        sh.quadraticCurveTo(0.04, -0.43, 0.00, -0.36);
        sh.quadraticCurveTo(-0.04, -0.40, -0.055, -0.33);
        sh.quadraticCurveTo(-0.045, -0.12, -0.035, 0.12);
        sh.closePath();
      }, 0.024, 'xz');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, (0.12 - vz) / 0.55));
          uvs[i * 2 + 1] = 0.5;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    const pinnipedHindFlipperL = mirrorGeoX(pinnipedHindFlipper);

    // 바다거북 전용 일체형 원통 목 + 매끈한 다부진 이마 & 매부리 곡선 주둥이 두상 (z = -0.22 ~ +0.34)
    const seaTurtleHeadGeo = (() => {
      const geo = this._loftCetaceanGeo(34, 24, (u, smooth01) => {
        const z = -0.22 + 0.56 * u;
        let topY, botY, halfW, crossExp = 0.86;
        if (u <= 0.42) {
          const s = u / 0.42;
          topY = 0.082 + s * 0.016;
          botY = -0.074 - s * 0.008;
          halfW = 0.084 + s * 0.014;
        } else {
          const ft = (u - 0.42) / 0.58; // 0(뒷머리) -> 1(매부리 코끝)
          const beakBlend = smooth01(0.58, 0.92, ft);
          const browTop = 0.106 - Math.pow(ft, 1.6) * 0.026;
          const beakHookTop = 0.068 - Math.pow(Math.max(0, (ft - 0.55) / 0.45), 1.45) * 0.064;
          topY = browTop * (1 - beakBlend) + beakHookTop * beakBlend;

          const jawBot = -0.084 + Math.pow(ft, 1.4) * 0.024;
          const beakBot = -0.056 + Math.max(0, ft - 0.55) * 0.068;
          botY = jawBot * (1 - beakBlend) + beakBot * beakBlend;

          const cheekW = 0.102 * Math.pow(Math.max(0.12, Math.cos(ft * Math.PI * 0.44)), 0.72);
          const beakW = 0.032;
          halfW = cheekW * (1 - beakBlend * 0.68) + beakW * (beakBlend * 0.68);
          crossExp = 0.84;
        }
        return { z, topY, botY, halfW, crossExp, noseCapSpan: 0.065 };
      });
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vy = p.getY(i);
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.02, Math.min(0.98, 0.08 + ((vz + 0.22) / 0.56) * 0.88));
          uvs[i * 2 + 1] = Math.max(0.02, Math.min(0.98, (vy + 0.09) / 0.20));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();

    // 바다거북 전용 긴 수중 비행 날개형 앞지느러미 (어깨 뿌리 -0.20 몸통 깊숙이 매립 -> 날개 끝단 +0.92, mirrorGeoX 좌우 대칭!)
    const seaTurtleFrontFlipperGeo = (() => {
      const geo = this._sculptBodyGeo(38, 22, (x, y, z) => {
        const u = Math.max(0, Math.min(1, x + 0.5)); // 0(몸통 내부 뿌리 -0.20) -> 1(날개 끝단 +0.92)
        const theta = Math.atan2(y, z);
        const cosT = Math.cos(theta); // +1 앞전(Leading edge), -1 뒷전(Trailing edge)
        const sinT = Math.sin(theta);

        const cx = -0.20 + u * 1.12; // -0.20 ~ +0.92
        const cy = 0.012 - Math.pow(u, 1.15) * 0.066;
        const cz = 0.020 + Math.sin(u * Math.PI * 0.82) * 0.068 - Math.pow(u, 1.62) * 0.31;

        const rootBulk = Math.exp(-Math.pow(u / 0.18, 2.0));
        const rootCap = u < 0.02 ? Math.sqrt(Math.max(0, u / 0.02)) : 1.0;
        const wristSwell = Math.sin(Math.pow(u, 0.68) * Math.PI);
        const tipTaper = 1 - Math.pow(Math.max(0, (u - 0.68) / 0.32), 1.45) * 0.78;
        const chordHalf = ((0.082 * (1 - u * 0.45) + 0.092 * wristSwell) * tipTaper + 0.042 * rootBulk) * rootCap;
        const foilThick = ((cosT > 0 ? 1.18 : 0.62) * (0.036 * Math.pow(1 - u, 1.2) + 0.012) * (1 - u * 0.48) + 0.024 * rootBulk) * rootCap;
        const clawScallop = (cosT < -0.25 && u > 0.32 && u < 0.88)
          ? Math.sin(u * Math.PI * 4.0) * 0.008 * (-cosT)
          : 0;

        return [cx, cy + sinT * foilThick, cz + cosT * chordHalf + clawScallop];
      }, 'top');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vy = p.getY(i);
          const vz = p.getZ(i);
          const uSpan = Math.max(0.04, Math.min(0.98, 0.04 + (vx + 0.20) * 0.84));
          const vBase = vy < -0.025 ? 0.14 : (0.58 + vz * 0.88);
          uvs[i * 2] = uSpan;
          uvs[i * 2 + 1] = Math.max(0.04, Math.min(0.96, vBase));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    const seaTurtleFrontFlipperGeoL = mirrorGeoX(seaTurtleFrontFlipperGeo);

    // 바다거북 전용 납작하고 넓은 부채꼴 패들형 뒷지느러미 (엉덩이 뿌리 +0.14 몸통 내부 매립 -> 패들 뒷끝 -0.42, mirrorGeoX 좌우 대칭!)
    const seaTurtleRearFlipperGeo = (() => {
      const geo = this._sculptBodyGeo(28, 18, (x, y, z) => {
        const u = Math.max(0, Math.min(1, 0.5 - z)); // 0(엉덩이 내부 뿌리 +0.14) -> 1(패들 뒷끝 -0.42)
        const theta = Math.atan2(y, x);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const cz = 0.14 - u * 0.56;
        const cx = -0.06 + Math.pow(u, 0.85) * 0.22;
        const cy = -Math.pow(u, 1.1) * 0.030;

        const rootCap = u < 0.025 ? Math.sqrt(Math.max(0, u / 0.025)) : 1.0;
        const paddleHalfW = (0.056 + 0.072 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92)) * rootCap;
        const paddleThick = (0.026 * (1 - u * 0.56) + 0.007) * rootCap;
        return [cx + cosT * paddleHalfW, cy + sinT * paddleThick, cz];
      }, 'top');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vy = p.getY(i);
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.10, Math.min(0.96, 0.12 + (0.14 - vz) * 1.48));
          uvs[i * 2 + 1] = vy < -0.02 ? 0.14 : Math.max(0.24, Math.min(0.94, 0.42 + (vx + 0.06) * 1.25));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    const seaTurtleRearFlipperGeoL = mirrorGeoX(seaTurtleRearFlipperGeo);

    const sealionEarGeo = this._extrudeFinGeo(sh => {
      sh.moveTo(0.022, 0.015);
      sh.quadraticCurveTo(-0.035, 0.028, -0.095, -0.018);
      sh.quadraticCurveTo(-0.045, -0.034, 0.016, -0.012);
      sh.closePath();
    }, 0.016, 'yz');

    const sealionWhiskerGeo = this._taperedCurveGeo([
      [0, 0, 0],
      [0.052, -0.008, -0.012],
      [0.105, -0.024, -0.038],
      [0.148, -0.046, -0.072]
    ], 0.0036, 0.0009, 8, 5);
    const sealionWhiskerGeoL = mirrorGeoX(sealionWhiskerGeo);

    const otterTailGeo = this._taperedCurveGeo([
      [0, 0.012, 0.12],
      [0, -0.006, -0.10],
      [0, -0.020, -0.30],
      [0, -0.026, -0.48]
    ], 0.096, 0.038, 12, 10);

    // 해달 앞팔: 가슴 안쪽 어깨 뿌리(-0.095)에서 두툼하게 시작해 팔꿈치를 돌아 가슴 위 조개를 포근히 감싸 안는 일체형 곡선 팔
    const otterForePawGeo = this._taperedCurveGeo([
      [-0.095, 0.048, -0.055],
      [0.032, 0.006, 0.020],
      [0.064, -0.040, 0.092],
      [-0.018, -0.072, 0.156]
    ], 0.084, 0.050, 14, 10);
    const otterForePawGeoL = mirrorGeoX(otterForePawGeo);

    // 펭귄 전용: 유려하게 휘어진 부리 + 탄탄한 플리퍼 날개 + 3발가락 물갈퀴 발 + 바위뛰기펭귄 금빛 장식 깃털
    const penguinBeakGeo = this._taperedCurveGeo([
      [0, 0.008, -0.03],
      [0, 0.004, 0.06],
      [0, -0.005, 0.14],
      [0, -0.018, 0.21]
    ], 0.052, 0.0075, 12, 10);

    const rockhopperBeakGeo = this._taperedCurveGeo([
      [0, 0.008, -0.03],
      [0, 0.003, 0.05],
      [0, -0.006, 0.11],
      [0, -0.016, 0.16]
    ], 0.058, 0.010, 12, 10);

    const penguinFlipperGeo = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.078);
      sh.bezierCurveTo(0.18, 0.088, 0.40, 0.035, 0.54, -0.055);
      sh.quadraticCurveTo(0.56, -0.105, 0.48, -0.118);
      sh.bezierCurveTo(0.32, -0.108, 0.15, -0.085, 0, -0.068);
      sh.closePath();
    }, 0.024, 'xz');

    const penguinFootGeo = this._extrudeFinGeo(sh => {
      sh.moveTo(-0.048, -0.05);
      sh.lineTo(-0.105, 0.17);
      sh.quadraticCurveTo(-0.065, 0.205, -0.038, 0.155);
      sh.quadraticCurveTo(0.0, 0.235, 0.038, 0.155);
      sh.quadraticCurveTo(0.065, 0.205, 0.105, 0.17);
      sh.lineTo(0.048, -0.05);
      sh.closePath();
    }, 0.024, 'xz');

    const rockhopperCrestGeo = this._taperedCurveGeo([
      [0, 0, 0],
      [0.045, 0.048, -0.05],
      [0.105, 0.078, -0.14],
      [0.155, 0.052, -0.24]
    ], 0.016, 0.0025, 10, 6);

    // 꽃게·대게 전용: 안쪽으로 매섭게 휘어진 집게발 위·아래 가위날 + 타원형 유영지(헤엄 노)
    const crabPincerUpper = this._extrudeFinGeo(sh => {
      sh.moveTo(-0.04, -0.02);
      sh.bezierCurveTo(0.06, 0.04, 0.09, 0.20, -0.05, 0.36);
      sh.quadraticCurveTo(-0.09, 0.35, -0.06, 0.25);
      sh.quadraticCurveTo(-0.02, 0.14, -0.05, 0.04);
      sh.closePath();
    }, 0.038, 'xz');

    const crabPincerLower = this._extrudeFinGeo(sh => {
      sh.moveTo(-0.05, -0.03);
      sh.bezierCurveTo(-0.12, 0.08, -0.12, 0.22, -0.04, 0.35);
      sh.quadraticCurveTo(-0.01, 0.33, -0.03, 0.22);
      sh.quadraticCurveTo(-0.05, 0.11, -0.02, 0.01);
      sh.closePath();
    }, 0.036, 'xz');

    const crabSwimPaddle = this._extrudeFinGeo(sh => {
      sh.moveTo(0, 0.042);
      sh.bezierCurveTo(0.10, 0.088, 0.23, 0.068, 0.27, 0.0);
      sh.bezierCurveTo(0.23, -0.068, 0.10, -0.088, 0, -0.042);
      sh.closePath();
    }, 0.016, 'xz');

    // 독도 괭이갈매기(Black-tailed Gull): 부력감 있는 보트형 물새 동체 + 매끄러운 S자 목·동그란 갈매기 두상 + 등 곡면을 감싸 안는 3D 입체 접은 날개!
    const seabirdBodyGeo = this._loftCetaceanGeo(38, 26, (u) => {
      const z = -0.55 + 0.86 * u; // -0.55(꼬리 기저) ~ +0.31(볼록한 앞가슴)
      let topY, botY, halfW;
      if (u <= 0.62) {
        const s = Math.max(0, u / 0.62);
        const sinS = Math.sin(s * Math.PI * 0.5);
        const env = Math.pow(Math.max(0, sinS), 0.78);
        topY = 0.082 + 0.116 * env;
        botY = 0.028 - 0.205 * Math.pow(Math.max(0, sinS), 0.88);
        halfW = 0.046 + 0.158 * Math.pow(Math.max(0, sinS), 0.82);
      } else {
        const ft = (u - 0.62) / 0.38;
        topY = 0.198 - ft * ft * 0.042;
        botY = -0.177 + ft * ft * 0.112;
        halfW = 0.204 * (1 - ft * ft * 0.22);
      }
      return { z, topY, botY, halfW, noseCapSpan: 0.18 };
    });

    const seabirdHeadNeckGeo = this._sculptBodyGeo(32, 26, (x, y, z) => {
      const h = y * 2; // -1(가슴 안쪽 목 뿌리) ~ +1(정수리 돔)
      const t = (h + 1) * 0.5;
      const sm = (a, b, v) => {
        const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
        return k * k * (3 - 2 * k);
      };
      const baseCollar = 1 - sm(0.0, 0.36, t);
      const headBulge = Math.exp(-Math.pow((t - 0.74) / 0.24, 2));
      const neckWaist = Math.sin(sm(0.10, 0.68, t) * Math.PI) * 0.055;

      const radX = 0.255 + baseCollar * 0.095 + headBulge * 0.022 - neckWaist;
      const radZ = 0.268 + baseCollar * 0.105 + headBulge * 0.046 - neckWaist * 0.8;

      const cy = 0.045 + t * 0.405;
      const cz = 0.145 + Math.sin(t * Math.PI * 0.82) * 0.038 + sm(0.42, 0.86, t) * 0.055;
      const faceFront = (z > 0 ? 1 : -0.35) * headBulge * 0.024;
      return [x * radX, cy, z * radZ + cz + faceFront];
    }, 'side');

    const seabirdWingGeo = (() => {
      // 오른쪽(+X) 기준(원점 배치): 등 중앙선(x ≈ 0) 어깨·등판부터 옆구리 곡면을 포근히 감싸 안고,
      // 몸통 등선 경사를 따라 낮게 내려앉아 꼬리 바로 위(y ≈ 0.095)에서 검은 첫째날개깃이 단정히 모이는 3D 안장형 접은 날개!
      const geo = this._sculptBodyGeo(36, 22, (x, y, z) => {
        const u = Math.max(0, Math.min(1, z + 0.5)); // 0(날개끝 -Z) ~ 1(앞어깨 +Z)
        const theta = Math.atan2(y, x);
        const sSpan = 0.5 + 0.5 * Math.sin(theta); // 0(날개 아랫테두리) ~ 1(등판 중앙 능선)
        const cThick = Math.cos(theta); // -1(안쪽 몸통 밀착면) ~ +1(바깥 깃털 볼록면)

        const wz = -0.66 + u * 0.82; // -0.66(꼬리 끝 살짝 위) ~ +0.16(앞어깨)
        const spanEnv = Math.sin(Math.pow(u, 0.72) * Math.PI);

        // 등쪽 상단선(dorsalY)은 몸통 등 능선(0.204 -> 0.092)을 따라 낮고 매끄럽게 하강(절대 위로 삐죽 솟지 않음!)
        const dorsalY = 0.092 + Math.pow(u, 0.85) * 0.112 + spanEnv * 0.010;
        const ventralY = dorsalY - (0.018 + 0.148 * spanEnv);
        const wy = ventralY + sSpan * (dorsalY - ventralY);

        // 가로 폭(wx): 등판 상단(sSpan=1)은 등 중앙(x=0.0)까지 덮고, 옆구리(sSpan=0)는 몸통 볼록면을 감싸며 꼬리 뒤에서 중앙으로 수렴
        const bodyFlankX = (0.022 + 0.196 * Math.pow(spanEnv, 0.78)) * (1 - Math.pow(sSpan, 1.55) * 0.96);
        const featherLoft = (cThick > 0 ? cThick * 0.022 : cThick * 0.008) * (0.35 + 0.65 * spanEnv);
        const wx = Math.max(-0.006, bodyFlankX + featherLoft);
        return [wx, wy, wz];
      }, 'side');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vy = p.getY(i);
          const vz = p.getZ(i);
          const uTex = Math.max(0.01, Math.min(0.99, (vz + 0.66) / 0.82));
          const uNorm = (vz + 0.66) / 0.82;
          const spanEnv = Math.sin(Math.pow(Math.max(0, Math.min(1, uNorm)), 0.72) * Math.PI);
          const dorsalY = 0.092 + Math.pow(Math.max(0, Math.min(1, uNorm)), 0.85) * 0.112 + spanEnv * 0.010;
          const hSpan = Math.max(0.02, 0.018 + 0.148 * spanEnv);
          // flipY=true 캔버스 기준: vTex=1이 등쪽(위), vTex=0이 날개 아랫가장자리 흰 테두리(h*0.86..h)
          const vTex = Math.max(0.02, Math.min(0.98, 1.0 - Math.max(0, Math.min(1, (dorsalY - vy) / hSpan))));
          uvs[i * 2] = uTex;
          uvs[i * 2 + 1] = vTex;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();
    const seabirdWingGeoL = mirrorGeoX(seabirdWingGeo);

    const seabirdTailGeo = (() => {
      const geo = this._extrudeFinGeo(sh => {
        sh.moveTo(-0.072, 0.04);
        sh.lineTo(-0.185, -0.36);
        sh.quadraticCurveTo(0, -0.42, 0.185, -0.36);
        sh.lineTo(0.072, 0.04);
        sh.closePath();
      }, 0.018, 'xz');
      if (geo.attributes && geo.attributes.position && THREE.BufferAttribute) {
        const p = geo.attributes.position;
        const uvs = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vz = p.getZ(i);
          uvs[i * 2] = Math.max(0.01, Math.min(0.99, (vx + 0.19) / 0.38));
          uvs[i * 2 + 1] = Math.max(0.01, Math.min(0.99, (0.04 - vz) / 0.46));
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      return geo;
    })();

    const seabirdBillGeo = (() => {
      const geo = this._taperedCurveGeo([
        [0, 0.006, -0.035],
        [0, 0.005, 0.045],
        [0, -0.001, 0.118],
        [0, -0.019, 0.168]
      ], 0.032, 0.0052, 14, 10);
      return geo;
    })();

    // 자연 산호초 생태계 조형 지오메트리: 풍화 석회암 기반암·뇌산호 미로 주름·물결 테이블 산호판·사슴뿔 가지·주름 튜브·유기적 연산호 엽상체
    const coralRockBaseGeo = this._sculptBodyGeo(18, 12, (x, y, z) => {
      const ang = Math.atan2(z, x);
      const lobe = 1.0 + 0.16 * Math.sin(ang * 3.0 + 0.5) + 0.10 * Math.cos(ang * 5.0 - 0.8);
      const terrace = 1.0 + 0.08 * Math.sin(y * 7.5 + ang * 2.0);
      const squashY = y < 0 ? y * 0.72 : y * 0.46;
      return [x * 0.68 * lobe * terrace, squashY, z * 0.64 * lobe * terrace];
    }, 'top');

    const coralBrainDomeGeo = this._sculptBodyGeo(28, 20, (x, y, z) => {
      const ny = y < -0.15 ? -0.15 + (y + 0.15) * 0.25 : y;
      const meander = Math.sin(x * 13.5 + Math.sin(z * 8.5) * 2.1) * Math.cos(z * 12.5 - Math.cos(x * 8.0) * 1.9);
      const groove = 1.0 + Math.max(0, ny + 0.15) * 0.085 * meander;
      const asym = 1.0 + 0.08 * Math.sin(Math.atan2(z, x) * 3.0 + 0.7);
      return [x * 0.58 * groove * asym, (ny + 0.15) * 0.54 * groove, z * 0.55 * groove * asym];
    }, 'top');

    const coralScrollPlateGeo = this._sculptBodyGeo(24, 12, (x, y, z) => {
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const scallop = 1.0 + 0.14 * Math.sin(ang * 7.0 + r * 2.2) + 0.06 * Math.cos(ang * 13.0);
      const cup = r * r * 0.11 + Math.sin(ang * 4.0) * r * 0.045;
      return [x * 0.64 * scallop, y * 0.036 + cup, z * 0.60 * scallop];
    }, 'top');

    const coralAntlerGeo = this._taperedCurveGeo([
      [0, 0, 0],
      [0.03, 0.16, 0.02],
      [0.09, 0.34, -0.02],
      [0.16, 0.52, 0.04]
    ], 0.056, 0.018, 12, 8);

    const coralFlutedTubeGeo = (() => {
      const geo = new THREE.CylinderGeometry(0.115, 0.078, 0.58, 14, 6, true);
      if (geo.attributes && geo.attributes.position) {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i);
          const vy = p.getY(i);
          const vz = p.getZ(i);
          const t = (vy + 0.29) / 0.58;
          const ang = Math.atan2(vz, vx);
          const flute = 1.0 + (0.09 + t * 0.08) * Math.sin(ang * 7.0 + t * 1.4);
          const flare = 0.86 + Math.pow(t, 1.5) * 0.36;
          p.setXYZ(i, vx * flute * flare, vy + 0.29, vz * flute * flare);
        }
        p.needsUpdate = true;
        geo.computeVertexNormals();
      }
      return geo;
    })();

    const coralFingerLobeGeo = this._sculptBodyGeo(16, 14, (x, y, z) => {
      const t = (y + 1) * 0.5;
      const swell = 0.62 + 0.46 * Math.sin(t * Math.PI * 0.86);
      const bend = Math.pow(t, 1.4) * 0.11;
      return [x * 0.16 * swell + bend, t * 0.52, z * 0.15 * swell];
    }, 'side');

    const coralFanRibGeo = this._taperedCurveGeo([
      [0, 0, 0],
      [0.05, 0.22, 0.01],
      [0.14, 0.46, -0.015],
      [0.24, 0.68, 0.01]
    ], 0.022, 0.005, 12, 7);

    // 장미꽃잎·소라처럼 나선으로 말려 올라가는 스크롤 엽상 산호 지오메트리
    const coralRoseScrollGeo = this._sculptBodyGeo(40, 16, (x, y, z) => {
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const petal = 1.0 + 0.15 * Math.sin(ang * 6.0 + r * 2.0) + 0.06 * Math.cos(ang * 12.0);
      const curlY = Math.pow(Math.max(0, r), 1.45) * 0.22 + Math.sin(ang * 3.0) * r * 0.055;
      return [x * 0.56 * petal, y * 0.032 + curlY, z * 0.50 * petal];
    }, 'top');

    // 튜브산호·연산호·꽃밭 위에 피어나는 8갈래 별꽃 산호충 촉수 화관 지오메트리
    const coralPolypStarGeo = this._sculptBodyGeo(32, 12, (x, y, z) => {
      const r = Math.min(1.0, Math.hypot(x, z));
      const ang = Math.atan2(z, x);
      const tentacle = 0.54 + 0.68 * Math.pow(Math.max(0, 0.5 + 0.5 * Math.cos(ang * 8.0)), 1.35) * r;
      const archY = Math.sin(r * Math.PI * 0.85) * 0.055 - Math.pow(Math.max(0, r), 2.2) * 0.030;
      return [x * 0.22 * tentacle, y * 0.028 + archY, z * 0.22 * tentacle];
    }, 'top');

    // 복어·가시복 전용: 뿌리(밑면)가 정확히 (0,0,0)이고 뾰족한 끝이 (0,+1.0,0)인 가시 원뿔 지오메트리
    const pufferSpineConeGeo = new THREE.ConeGeometry(0.15, 1.0, 7);
    pufferSpineConeGeo.translate(0, 0.5, 0);

    this._geos = {
      sphere: new THREE.SphereGeometry(0.5, 24, 18),
      sphereLow: new THREE.SphereGeometry(0.5, 16, 12),
      dome: jellyDome,
      capsule: new THREE.CapsuleGeometry(0.20, 0.50, 8, 12),
      cone: new THREE.ConeGeometry(0.30, 0.68, 12),
      unitCone: new THREE.ConeGeometry(1, 1, 12),
      octa: new THREE.OctahedronGeometry(1, 0),
      cyl: new THREE.CylinderGeometry(0.22, 0.22, 0.56, 12),
      torus: new THREE.TorusGeometry(0.35, 0.08, 10, 20),
      bubbleRingTorus: new THREE.TorusGeometry(0.38, 0.028, 18, 64),

      // 정밀 조각 생물 몸통 18종
      fusiformBody,
      reefBody,
      grouperBody,
      pufferBody,
      sunfishBody,
      sharkBody,
      sawsharkBody,
      sawsharkBarbelGeo,
      sawsharkBarbelGeoL,
      hammerheadBody,
      hammerCephalofoil,
      whaleSharkBody,
      dolphinBody,
      porpoiseBody,
      whaleBody,
      spermWhaleBody,
      dolphinForeBody,
      orcaForeBody,
      belugaForeBody,
      finlessPorpoiseBodyGeo,
      baleenForeBody,
      spermForeBody,
      spermLowerJaw,
      spermDorsalHumpGeo,
      cetaceanPeduncle,
      sealionBodyGeo,
      pinnipedBody,
      sealionForeFlipper,
      sealionForeFlipperL,
      sealionShoulderGeo,
      sealionShoulderGeoL,
      pinnipedHindFlipper,
      pinnipedHindFlipperL,
      sealionEarGeo,
      sealionWhiskerGeo,
      sealionWhiskerGeoL,
      otterTailGeo,
      otterForePawGeo,
      otterForePawGeoL,
      penguinBody,
      penguinBeakGeo,
      rockhopperBeakGeo,
      penguinFlipperGeo,
      penguinFootGeo,
      rockhopperCrestGeo,
      turtleCarapace,
      seaTurtleCarapaceGeo,
      seaTurtlePlastronGeo,
      leatherbackCarapaceGeo,
      seaTurtleHeadGeo,
      seaTurtleFrontFlipperGeo,
      seaTurtleFrontFlipperGeoL,
      seaTurtleRearFlipperGeo,
      seaTurtleRearFlipperGeoL,
      rayDisc,
      mantaWingBodyGeo,
      eagleRayBodyGeo,
      stingrayBodyGeo,
      mantaHornGeoL,
      mantaHornGeoR,
      mantaWhipTailGeo,
      rayWhipTailGeo,
      hairtailBodyGeo,
      hairtailDorsalGeo,
      oarfishBodyGeo,
      oarfishDorsalGeo,
      eelBodyGeo,
      eelDorsalGeo,
      oarfishCrownRays,
      oarfishPelvicRayL,
      oarfishPelvicRayR,
      oarfishPelvicUpperGeo,
      oarfishPelvicLowerGeo,
      oarfishPelvicPaddleGeo,
      flatfishDisc,
      crabCarapace,
      crabPincerUpper,
      crabPincerLower,
      crabSwimPaddle,
      seabirdBodyGeo,
      seabirdHeadNeckGeo,
      seabirdWingGeo,
      seabirdWingGeoL,
      seabirdTailGeo,
      seabirdBillGeo,
      squidMantle,
      octopusBodyGeo,
      webfootOctopusGeo,
      longarmOctopusGeo,
      dumboOctopusGeo,
      dumboEarGeo,
      dumboEarBaseGeo,
      dumboEarTipGeo,
      barreleyeBodyGeo,
      barreleyeDomeGeo,
      combJellyBodyGeo,
      vampireSquidGeo,
      vampireArmTipGeo,
      coelacanthBodyGeo,
      coelacanthTailGeo,
      coelacanthFirstDorsalGeo,
      coelacanthLobeFinGeo,
      clioneBodyGeo,
      clioneWingGeo,
      clioneWingGeoL: mirrorGeoX(clioneWingGeo),
      anglerBodyGeo,
      anglerHandFanGeo,
      anglerHandFanGeoL: mirrorGeoX(anglerHandFanGeo),
      anglerSmallFanGeo,
      anglerTailFanGeo,

      // 정교한 곡선 지느러미 & 부속지
      forkedTailFin,
      fanTailFin,
      lunateTailFin,
      roundPectoral,
      cuttleSkirtGeo,
      butterflyFilamentGeo,
      scuteDiamondGeo,
      leatherbackKeels,
      sharkTailFin,
      whaleFlukes,
      humpbackWingFin,
      orcaPaddleFin,
      orcaDorsalFin,
      humpbackDorsalFin,
      narwhalSpiralTusk,
      falcateDorsal,
      dolphinDorsalFin,
      dolphinFlipperGeo,
      dolphinFlipperGeoL,
      porpoiseFlipperGeo,
      porpoiseFlipperGeoL,
      dolphinFlukesGeo,
      ribbonDorsal,
      sweptPectoral,
      rayWingBlade,
      featherFin,
      starfishGeo,
      scallopShellGeo,
      spiralShellGeo,
      sinuousTentacle,
      jellyRibbonTentacle,
      moonJellyBellGeo,
      nettleJellyBellGeo,
      queenJellyBellGeo,
      moonJellyPack,
      nettleJellyPack,
      queenJellyPack,
      seahorseSpiralTail,
      curvedAntenna,
      coralRockBaseGeo,
      coralBrainDomeGeo,
      coralScrollPlateGeo,
      coralAntlerGeo,
      coralFlutedTubeGeo,
      coralFingerLobeGeo,
      coralFanRibGeo,
      coralRoseScrollGeo,
      coralPolypStarGeo,
      emoteHeart3D,
      emoteStar3D,
      emoteNoteStem,
      emoteRingGeo,
      pufferSpineConeGeo
    };
  }

  _getMat(hex, opts = {}) {
    const softHex = window.Game.softenHex ? window.Game.softenHex(hex, 0.64) : hex;
    const key = `${softHex}|${opts.transparent ? 1 : 0}|${opts.opacity || 1}|${opts.glow ? 1 : 0}|${opts.doubleSide ? 1 : 0}|${opts.shininess || 0}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const col = new THREE.Color(softHex);
    let mat;
    if (opts.shininess) {
      mat = new THREE.MeshPhongMaterial({
        color: col,
        emissive: col.clone().multiplyScalar(opts.glow ? 0.24 : 0.03),
        specular: new THREE.Color(0xeaf6fc),
        shininess: Math.min(80, opts.shininess),
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col.clone().multiplyScalar(opts.glow ? 0.26 : 0.03),
        roughness: opts.glow ? 0.30 : 0.46,
        metalness: 0.02,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide
      });
    }
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#e8fbff', rimStrength: 0.23, shadowLift: 0.44 });
    }
    this._matCache.set(key, mat);
    return mat;
  }

  _getScaleBumpTex() {
    if (!this._scaleBumpTex) {
      const isMobileGPU = Boolean(this.isMobileGPU);
      const texDim = isMobileGPU ? 128 : 256;
      this._scaleBumpTex = window.Game.createBakedTexture(texDim, texDim, (ctx) => {
        const w = 256, h = 256;
        if (isMobileGPU) ctx.scale(0.5, 0.5);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
        for (let gy = 8; gy < h; gy += 16) {
          const shift = ((gy / 16) | 0) % 2 === 0 ? 8 : 0;
          for (let gx = shift; gx < w + 16; gx += 16) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(gx, gy, 7.5, -Math.PI * 0.42, Math.PI * 0.42);
            ctx.stroke();
          }
        }
      }, { repeat: true, isSRGB: false });
    }
    return this._scaleBumpTex;
  }

  // 반투명 부채살 지느러미 연조(Fin Rays) 결이 섬세하게 비치는 실제 어류 지느러미 전용 재질!
  _getFinMat(hex, opts = {}) {
    if (!this._finRayTex) {
      const isMobileGPU = Boolean(this.isMobileGPU);
      const texDim = isMobileGPU ? 128 : 256;
      this._finRayTex = window.Game.createBakedTexture(texDim, texDim, (ctx) => {
        const w = 256, h = 256;
        if (isMobileGPU) ctx.scale(0.5, 0.5);
        const bg = ctx.createLinearGradient(0, h, w * 0.85, 0);
        bg.addColorStop(0.00, '#ffffff');
        bg.addColorStop(0.54, '#f0f7fc');
        bg.addColorStop(0.86, '#dcebf7');
        bg.addColorStop(1.00, '#c8dff0');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 연조 사이 막(Webbing)의 은은한 진주빛 빗살 윤기
        const webGlow = ctx.createRadialGradient(w * 0.18, h * 0.88, w * 0.05, w * 0.42, h * 0.52, w * 0.82);
        webGlow.addColorStop(0.00, 'rgba(255,255,255,0.45)');
        webGlow.addColorStop(0.55, 'rgba(224,242,254,0.18)');
        webGlow.addColorStop(1.00, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = webGlow;
        ctx.fillRect(0, 0, w, h);

        // 지느러미 기저부에서 끝단으로 부채꼴처럼 뻗어 나가는 28가닥 듀얼 레이어 연조(Fin Ray) 결
        ctx.lineCap = 'round';
        for (let r = 0; r < 28; r++) {
          const t = r / 27;
          const ex = w * (0.06 + t * 0.90);
          const ey = h * (0.03 + Math.pow(1 - t, 1.32) * 0.24);
          const cx = w * (0.16 + t * 0.44);
          const cy = h * 0.46;

          // 1) 은은한 청회색 입체 음영 결
          ctx.strokeStyle = 'rgba(51, 85, 120, 0.20)';
          ctx.lineWidth = (r <= 1) ? 3.2 : 1.6;
          ctx.beginPath();
          ctx.moveTo(w * 0.13 + 1.2, h * 0.93 + 1.0);
          ctx.quadraticCurveTo(cx + 1.2, cy + 1.0, ex + 1.0, ey + 0.8);
          ctx.stroke();

          // 2) 밝은 진주 하이라이트 결
          ctx.strokeStyle = (r % 2 === 0) ? 'rgba(255, 255, 255, 0.78)' : 'rgba(240, 249, 255, 0.52)';
          ctx.lineWidth = (r <= 1) ? 2.6 : 1.35;
          ctx.beginPath();
          ctx.moveTo(w * 0.13, h * 0.93);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();
        }

        // 바깥 가장자리 은은한 진주 림 가이드
        const rimGrad = ctx.createLinearGradient(0, 0, w, h * 0.35);
        rimGrad.addColorStop(0.0, 'rgba(255,255,255,0.34)');
        rimGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = rimGrad;
        ctx.fillRect(0, 0, w, h * 0.22);
      });
    }
    const softHex = window.Game.softenHex ? window.Game.softenHex(hex, 0.66) : hex;
    const op = opts.opacity !== undefined ? opts.opacity : 0.88;
    const key = `FIN|${softHex}|${op}|${opts.glow ? 1 : 0}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const col = new THREE.Color(softHex);
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      map: this._finRayTex,
      emissive: col.clone().multiplyScalar(opts.glow ? 0.28 : 0.06),
      roughness: 0.26,
      metalness: 0.02,
      transparent: true,
      opacity: op,
      side: THREE.DoubleSide
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'fin');
    }
    this._matCache.set(key, mat);
    return mat;
  }

  // 도감·정착 산호 종 전용 산호충 폴립·접시 생장결·미로 뇌산호·산호모래암 재질 (칙칙함 없이 맑고 화사한 파스텔 톤)
  _getCoralTexMat(hex, mode = 'polyp', glow = false, opts = {}) {
    const rawHex = hex || '#98ebdc';
    const keepTone = Boolean(opts && opts.keepTone);
    const transparent = Boolean(opts && opts.transparent);
    const opacity = (opts && typeof opts.opacity === 'number') ? opts.opacity : 1.0;
    const emissiveScale = (opts && typeof opts.emissiveScale === 'number') ? opts.emissiveScale : (glow ? 0.25 : 0.20);
    const depthWrite = (opts && typeof opts.depthWrite === 'boolean') ? opts.depthWrite : !transparent;
    const key = `CTEX83|${rawHex}|${mode}|${glow ? 1 : 0}|${keepTone ? 1 : 0}|${transparent ? 1 : 0}|${opacity}|${emissiveScale}|${depthWrite ? 1 : 0}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const col = new THREE.Color(rawHex);
    if (mode !== 'rock' && !keepTone) {
      const hsl = { h: 0, s: 0, l: 0 };
      col.getHSL(hsl);
      hsl.s = Math.max(0.42, Math.min(0.68, hsl.s));
      hsl.l = Math.max(0.68, Math.min(0.83, hsl.l));
      col.setHSL(hsl.h, hsl.s, hsl.l);
    }
    let mapTex = null;
    if (this.world) {
      if (mode === 'plate') mapTex = this.world._coralPlateTex;
      else if (mode === 'rock') mapTex = this.world._liveRockTex;
      else if (mode === 'brain') mapTex = this.world._coralBrainTex || this.world._coralPolypTex;
      else mapTex = this.world._coralPolypTex;
    }
    const emCol = mode === 'rock'
      ? new THREE.Color(0x000000)
      : col.clone().multiplyScalar(emissiveScale);
    const matCfg = {
      color: col,
      map: mapTex,
      emissive: emCol,
      roughness: mode === 'rock' ? 0.80 : (mode === 'glossy' ? 0.24 : (mode === 'plate' ? 0.42 : 0.44)),
      metalness: 0.0,
      side: (mode === 'plate' || mode === 'tube') ? THREE.DoubleSide : THREE.FrontSide
    };
    if (transparent) {
      matCfg.transparent = true;
      matCfg.opacity = opacity;
      matCfg.depthWrite = depthWrite;
    }
    const mat = new THREE.MeshStandardMaterial(matCfg);
    this._matCache.set(key, mat);
    return mat;
  }

  // 종별 색상(primary/secondary)·무늬(pattern)·해부학 특징(다단 카운터셰이딩·비늘 진주광·측선·아가미·입매·등딱지)을 정교하게 그려 넣은 고해상도 텍스처 재질!
  _getSkinMat(spec, uvMode = 'side') {
    const key = `${spec.id}|${uvMode}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const rawPri = spec.primary || '#5bc0eb';
    const rawSec = spec.secondary || '#ffffff';
    const pri = window.Game.softenHex ? window.Game.softenHex(rawPri, 0.66) : rawPri;
    const sec = window.Game.softenHex ? window.Game.softenHex(rawSec, 0.66) : rawSec;
    const pat = spec.pattern || 'belly';
    const sh = spec.shape || 'fusiform';
    const isGlow = pat === 'glow' || (spec.depthZone === 'deep' && spec.category === 'jelly');

    const isMobileGPU = Boolean(this.isMobileGPU);
    const texW = isMobileGPU ? 256 : 512;
    const texH = isMobileGPU ? 128 : 256;
    const tex = window.Game.createBakedTexture(texW, texH, (ctx) => {
      const w = 512, h = 256;
      if (isMobileGPU) ctx.scale(0.5, 0.5);
      if (uvMode === 'penguin') {
        // 연속 각도 UV: x=0(배 정면 중앙 +Z) -> x=w*0.5(옆구리 ±X) -> x=w(등 뒤 중앙 -Z), y=0(정수리) -> y=h(발끝)
        const isEmperor = spec.id === 'emperorpenguin';
        const backGrad = ctx.createLinearGradient(0, 0, w, h);
        backGrad.addColorStop(0.00, '#0f172a');
        backGrad.addColorStop(0.38, isEmperor ? '#1e293b' : '#182232');
        backGrad.addColorStop(0.76, isEmperor ? '#334155' : '#263244');
        backGrad.addColorStop(1.00, '#1e293b');
        ctx.fillStyle = backGrad;
        ctx.fillRect(0, 0, w, h);

        // 1) 눈부시게 깨끗한 눈꽃 흰 배 & 가슴 (정면 u = 0 ~ 0.38 구간)
        const chestTopY = isEmperor ? h * 0.25 : h * 0.31;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, chestTopY);
        ctx.bezierCurveTo(w * 0.20, chestTopY - h * 0.015, w * 0.35, chestTopY + h * 0.05, w * 0.39, h * 0.48);
        ctx.bezierCurveTo(w * 0.41, h * 0.72, w * 0.36, h * 0.92, w * 0.25, h * 0.97);
        ctx.lineTo(0, h * 0.97);
        ctx.closePath();
        ctx.fill();

        if (isEmperor) {
          // 황제펭귄의 상징: 검은 머리 두건 아래로 선명하게 피어나는 황금빛·호박빛 귀·목 물방울 패치 & 레몬빛 윗가슴!
          const neckGlow = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.44);
          neckGlow.addColorStop(0.00, '#ff8800');
          neckGlow.addColorStop(0.35, '#ffb703');
          neckGlow.addColorStop(0.68, '#fef08a');
          neckGlow.addColorStop(1.00, 'rgba(255,255,255,0)');
          ctx.fillStyle = neckGlow;
          ctx.beginPath();
          ctx.moveTo(0, h * 0.25);
          ctx.bezierCurveTo(w * 0.16, h * 0.24, w * 0.25, h * 0.14, w * 0.34, h * 0.16);
          ctx.bezierCurveTo(w * 0.43, h * 0.18, w * 0.42, h * 0.32, w * 0.37, h * 0.44);
          ctx.lineTo(0, h * 0.44);
          ctx.closePath();
          ctx.fill();

          // 검은 턱받이와 뺨 사이를 가르는 황제펭귄 특유의 검은 카라 테두리선
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 8.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(w * 0.41, h * 0.19);
          ctx.quadraticCurveTo(w * 0.39, h * 0.34, w * 0.395, h * 0.56);
          ctx.stroke();
        } else {
          // 바위뛰기펭귄: 깔끔한 검은 턱·목 스카프 라인과 순백색 가슴의 또렷한 대비
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 7.0;
          ctx.beginPath();
          ctx.moveTo(0, chestTopY);
          ctx.bezierCurveTo(w * 0.20, chestTopY - h * 0.01, w * 0.36, chestTopY + h * 0.05, w * 0.395, h * 0.56);
          ctx.stroke();
        }

        // 어색한 가로 줄무늬 없이 실제 펭귄 등깃의 은청색 윤기 그라데이션만 은은하게 표현
        const dorsalSheen = ctx.createLinearGradient(w * 0.55, 0, w, 0);
        dorsalSheen.addColorStop(0, 'rgba(148, 163, 184, 0)');
        dorsalSheen.addColorStop(0.65, isEmperor ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.12)');
        dorsalSheen.addColorStop(1, 'rgba(148, 163, 184, 0.22)');
        ctx.fillStyle = dorsalSheen;
        ctx.fillRect(w * 0.52, h * 0.22, w * 0.48, h * 0.72);
        return;
      }

      if (uvMode === 'top') {
        // 거북 등딱지·가오리·광어·꽃게·불가사리 상면 정교한 자연 무늬
        if (sh === 'crab' || sh === 'hermit') {
          const isBlueCrab = spec.id === 'bluecrab';
          const crabGrad = ctx.createRadialGradient(w * 0.5, h * 0.46, 12, w * 0.5, h * 0.5, w * 0.54);
          if (isBlueCrab) {
            crabGrad.addColorStop(0.00, '#2b5f8f');
            crabGrad.addColorStop(0.55, '#1e4b7a');
            crabGrad.addColorStop(0.86, '#38bdf8');
            crabGrad.addColorStop(1.00, '#e0f2fe');
          } else {
            crabGrad.addColorStop(0.00, pri);
            crabGrad.addColorStop(0.72, pri);
            crabGrad.addColorStop(1.00, sec);
          }
          ctx.fillStyle = crabGrad;
          ctx.fillRect(0, 0, w, h);

          // 갑각류 등딱지 고유의 위구역·심장구역 H자 경계 홈(Cervical Groove) 입체 음영
          ctx.strokeStyle = isBlueCrab ? 'rgba(12, 28, 52, 0.38)' : 'rgba(60, 20, 12, 0.30)';
          ctx.lineWidth = 5.0;
          ctx.lineCap = 'round';
          for (const sgn of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(w * (0.5 + sgn * 0.16), h * 0.24);
            ctx.quadraticCurveTo(w * (0.5 + sgn * 0.08), h * 0.48, w * (0.5 + sgn * 0.14), h * 0.74);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(w * 0.40, h * 0.50);
          ctx.lineTo(w * 0.60, h * 0.50);
          ctx.stroke();

          if (isBlueCrab) {
            // 서해 수꽃게의 상징: 푸른 등딱지 위에 별자리처럼 흩뿌려진 진주빛 흰 잔점과 양끝 뾰족 가시 하이라이트!
            for (let i = 0; i < 46; i++) {
              const sx = w * 0.12 + ((i * 67) % Math.floor(w * 0.76));
              const sy = h * 0.16 + ((i * 43) % Math.floor(h * 0.68));
              const sr = (i % 4 === 0) ? 4.2 : ((i % 2 === 0) ? 2.8 : 1.9);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
              ctx.beginPath();
              ctx.arc(sx, sy, sr, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            // 대게·왕게 등딱지 칼슘 돌기 질감
            for (let i = 0; i < 34; i++) {
              const sx = w * 0.18 + ((i * 61) % Math.floor(w * 0.64));
              const sy = h * 0.18 + ((i * 41) % Math.floor(h * 0.64));
              ctx.fillStyle = 'rgba(255, 237, 213, 0.45)';
              ctx.beginPath();
              ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          return;
        }

        const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, w * 0.56);
        rg.addColorStop(0, pri);
        rg.addColorStop(0.76, pri);
        rg.addColorStop(1, sec);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);

        if (sh === 'turtle') {
          if (spec.id === 'leatherback') {
            ctx.strokeStyle = sec;
            ctx.lineWidth = 4.2;
            [0.22, 0.36, 0.50, 0.64, 0.78].forEach(rx => {
              ctx.beginPath();
              ctx.moveTo(w * rx, 10);
              ctx.lineTo(w * rx, h - 10);
              ctx.stroke();
            });
          } else {
            // 푸른바다거북·붉은바다거북 방사형 갈색/호박색 귀갑 결 + 육각형 판 테두리!
            const hexCenters = [
              [0.5, 0.24], [0.5, 0.50], [0.5, 0.76],
              [0.28, 0.34], [0.28, 0.64], [0.72, 0.34], [0.72, 0.64]
            ];
            hexCenters.forEach(([cx, cy]) => {
              const px = w * cx;
              const py = h * cy;
              const scGrad = ctx.createRadialGradient(px, py, 2, px, py, 28);
              scGrad.addColorStop(0, 'rgba(255, 245, 215, 0.34)');
              scGrad.addColorStop(1, 'rgba(30, 45, 35, 0.16)');
              ctx.fillStyle = scGrad;
              ctx.beginPath();
              for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2;
                const hx = px + Math.cos(a) * 26;
                const hy = py + Math.sin(a) * 18;
                if (k === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
              }
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = sec;
              ctx.lineWidth = 3.2;
              ctx.globalAlpha = 0.76;
              ctx.stroke();
              ctx.globalAlpha = 1.0;
            });
          }
        } else if (pat === 'spots') {
          for (let i = 0; i < 36; i++) {
            const sx = 24 + ((i * 73) % (w - 48));
            const sy = 18 + ((i * 47) % (h - 36));
            const r = (i % 3) * 2.2 + 3.4;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
            ctx.beginPath();
            ctx.arc(sx, sy, r + 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = sec;
            ctx.globalAlpha = 0.86;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
          }
        } else if (pat === 'stripes') {
          ctx.strokeStyle = sec;
          ctx.lineWidth = 4.2;
          ctx.globalAlpha = 0.72;
          for (let y = 18; y < h - 16; y += 16) {
            ctx.beginPath();
            ctx.moveTo(18, y);
            ctx.quadraticCurveTo(w * 0.5, y + (y % 32 === 0 ? 8 : -8), w - 18, y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1.0;
        }
        return;
      }

      // 기본 측면(side) 해부학 카운터셰이딩(깊이감 있는 등 색소 -> 옆구리 무지개 윤기 -> 진주빛 은백색 배!)
      if (pat === 'tuxedo') {
        ctx.fillStyle = pri;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(w * 0.98, h * 0.56);
        ctx.quadraticCurveTo(w * 0.65, h * 0.58, w * 0.42, h * 0.66);
        ctx.quadraticCurveTo(w * 0.30, h * 0.44, w * 0.18, h * 0.68);
        ctx.lineTo(w * 0.12, h);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(w * 0.78, h * 0.38, 18, 9, -0.18, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (pat === 'gradient') {
        bgGrad.addColorStop(0.00, pri);
        bgGrad.addColorStop(0.46, sec);
        bgGrad.addColorStop(0.82, '#f8f5fa');
        bgGrad.addColorStop(1.00, '#ffffff');
      } else {
        bgGrad.addColorStop(0.00, pri);
        bgGrad.addColorStop(0.38, pri);
        bgGrad.addColorStop(0.68, sec);
        bgGrad.addColorStop(0.90, '#f4f9fc');
        bgGrad.addColorStop(1.00, '#ffffff');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 등마루 입체 음영 + 등마루 하이라이트 + 옆구리 생체 진주광(Iridescent Lateral Band) 그라데이션
      const dorsalShade = ctx.createLinearGradient(0, 0, 0, h * 0.26);
      dorsalShade.addColorStop(0.0, 'rgba(12, 24, 48, 0.22)');
      dorsalShade.addColorStop(0.32, 'rgba(255, 255, 255, 0.14)');
      dorsalShade.addColorStop(1.0, 'rgba(12, 24, 48, 0.0)');
      ctx.fillStyle = dorsalShade;
      ctx.fillRect(0, 0, w, h * 0.26);

      const sheenBand = ctx.createLinearGradient(0, h * 0.28, 0, h * 0.66);
      sheenBand.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      sheenBand.addColorStop(0.38, 'rgba(224, 248, 255, 0.22)');
      sheenBand.addColorStop(0.52, 'rgba(255, 245, 252, 0.28)');
      sheenBand.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = sheenBand;
      ctx.fillRect(0, h * 0.28, w, h * 0.38);

      // 어류 정교한 듀얼 레이어 둥근 비늘(음영 아크 + 진주 하이라이트 아크) 격자와 은은한 측선(Lateral Line) 묘사!
      if (spec.category === 'fish' || spec.category === 'korea') {
        for (let gy = 14; gy < h - 24; gy += 13) {
          const rowShift = ((gy / 13) | 0) % 2 === 0 ? 7 : 0;
          const isUpper = gy < h * 0.65;
          const shadowAlpha = isUpper ? 0.14 : 0.07;
          const pearlAlpha = isUpper ? 0.28 : 0.16;
          for (let gx = 22 + rowShift; gx < w - 58; gx += 14) {
            ctx.strokeStyle = `rgba(15, 28, 52, ${shadowAlpha})`;
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.arc(gx - 0.9, gy + 0.6, 6.8, -Math.PI * 0.44, Math.PI * 0.44);
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 255, 255, ${pearlAlpha})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(gx, gy, 6.8, -Math.PI * 0.44, Math.PI * 0.44);
            ctx.stroke();
          }
        }
        // 어류 옆구리 감각 측선(Lateral Line) 듀얼 곡선 (음영 + 진주 윤기)
        ctx.strokeStyle = 'rgba(15, 28, 52, 0.16)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(w * 0.70, h * 0.40 + 1.2);
        ctx.quadraticCurveTo(w * 0.42, h * 0.35 + 1.2, w * 0.06, h * 0.48 + 1.2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(w * 0.70, h * 0.40);
        ctx.quadraticCurveTo(w * 0.42, h * 0.35, w * 0.06, h * 0.48);
        ctx.stroke();
      }

      // 종별 자연 생태 무늬 디테일 오버레이
      if (spec.id === 'bluetang') {
        // 블루탱(파랑쥐치) 특유의 검푸른 팔레트 고리 무늬!
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.78, h * 0.36);
        ctx.bezierCurveTo(w * 0.56, h * 0.16, w * 0.26, h * 0.20, w * 0.10, h * 0.48);
        ctx.bezierCurveTo(w * 0.28, h * 0.62, w * 0.48, h * 0.56, w * 0.58, h * 0.42);
        ctx.stroke();
      } else if (spec.id === 'moon_glass_butterfly') {
        // 달빛 유리나비고기: 영롱한 은청빛 세로 줄무늬 + 포식자 교란용 진주 눈점(Eyespot)
        for (let b = 0; b < 5; b++) {
          const bx = w * (0.20 + b * 0.145);
          const bGrad = ctx.createLinearGradient(bx - 11, 0, bx + 11, 0);
          bGrad.addColorStop(0, 'rgba(125, 211, 252, 0)');
          bGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.46)');
          bGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.75)');
          bGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
          ctx.fillStyle = bGrad;
          ctx.fillRect(bx - 11, h * 0.06, 22, h * 0.84);
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w * 0.24, h * 0.28, 13.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.arc(w * 0.24, h * 0.28, 8.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (spec.id === 'hwangssogari') {
        // 황쏘가리(천연기념물): 순금빛 그라데이션 바탕 위 호박·황갈색 표범 무늬 반점!
        const goldGrad = ctx.createLinearGradient(0, 0, 0, h);
        goldGrad.addColorStop(0.00, '#f59e0b');
        goldGrad.addColorStop(0.42, '#fde047');
        goldGrad.addColorStop(0.78, '#fef08a');
        goldGrad.addColorStop(1.00, '#fffbeb');
        ctx.fillStyle = goldGrad;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          const sx = 24 + ((i * 53) % (w - 68));
          const sy = 14 + ((i * 37) % Math.floor(h * 0.64));
          const sr = (i % 3) * 2.2 + 4.0;
          ctx.fillStyle = 'rgba(180, 83, 9, 0.62)';
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
          ctx.beginPath();
          ctx.arc(sx - 1, sy - 1, sr * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1.0;
      } else if (spec.id === 'koreansalmon') {
        // 연어: 은빛 체측 위로 은은하게 번지는 산란기 회귀 홍조 + 등쪽 잔반점
        const blush = ctx.createLinearGradient(w * 0.12, h * 0.36, w * 0.78, h * 0.56);
        blush.addColorStop(0, 'rgba(255, 117, 143, 0.0)');
        blush.addColorStop(0.5, 'rgba(255, 117, 143, 0.42)');
        blush.addColorStop(1, 'rgba(255, 117, 143, 0.14)');
        ctx.fillStyle = blush;
        ctx.fillRect(w * 0.10, h * 0.32, w * 0.70, h * 0.28);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
        for (let i = 0; i < 20; i++) {
          const sx = 32 + ((i * 47) % (w - 86));
          const sy = 10 + ((i * 23) % Math.floor(h * 0.28));
          ctx.beginPath();
          ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pat === 'bands') {
        if (spec.id === 'clownfish' || spec.id === 'pearl_clownfish') {
          // 흰동가리 특유의 검은 테두리가 감싸는 굴곡진 순백색 안장 밴드 3줄 + 입체 진주 볼륨!
          [0.72, 0.46, 0.18].forEach((bxFrac, idx) => {
            const bx = w * bxFrac;
            const bw = idx === 1 ? 26 : 20;
            const bend = idx === 1 ? 12 : -8;
            ctx.strokeStyle = spec.id === 'pearl_clownfish' ? '#be185d' : '#141824';
            ctx.lineWidth = bw + 8;
            ctx.beginPath();
            ctx.moveTo(bx, -4);
            ctx.quadraticCurveTo(bx + bend, h * 0.48, bx, h + 4);
            ctx.stroke();

            ctx.strokeStyle = spec.id === 'pearl_clownfish' ? '#ffe4e6' : '#e2eef8';
            ctx.lineWidth = bw;
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = bw * 0.64;
            ctx.stroke();
          });
        } else if (spec.id === 'butterfly') {
          // 나비고기 빗살 줄무늬 + 등 뒤쪽 포식자 교란용 가짜 눈점(Eyespot)!
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
          ctx.lineWidth = 3.2;
          for (let bx = w * 0.20; bx <= w * 0.68; bx += 22) {
            ctx.beginPath();
            ctx.moveTo(bx, h * 0.08);
            ctx.quadraticCurveTo(bx + 10, h * 0.46, bx - 4, h * 0.86);
            ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(w * 0.24, h * 0.28, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(w * 0.24, h * 0.28, 8.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (spec.id === 'stripedbeakfish') {
          // 돌돔: 선명한 먹색(#0f172a)과 순백색(#f8fafc)이 번갈아 교차하는 7줄 고대비 수직 줄무늬!
          ctx.fillStyle = '#f8fafc';
          ctx.globalAlpha = 0.82;
          ctx.fillRect(0, 0, w, h * 0.86);
          ctx.globalAlpha = 0.92;
          for (let b = 0; b < 7; b++) {
            const bx = w * (0.08 + b * 0.13);
            const bw = b >= 5 ? 24 : 20;
            const bGrad = ctx.createLinearGradient(bx - bw * 0.55, 0, bx + bw * 0.55, 0);
            bGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
            bGrad.addColorStop(0.18, '#0f172a');
            bGrad.addColorStop(0.82, '#0f172a');
            bGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = bGrad;
            ctx.fillRect(bx - bw * 0.55, 0, bw * 1.1, h * 0.88);
          }
          ctx.globalAlpha = 1.0;
        } else {
          const bandCount = 5;
          for (let b = 0; b < bandCount; b++) {
            const bx = w * (0.20 + (b / (bandCount - 1)) * 0.54);
            const bGrad = ctx.createLinearGradient(bx - 12, 0, bx + 12, 0);
            bGrad.addColorStop(0, 'rgba(0,0,0,0)');
            bGrad.addColorStop(0.5, sec);
            bGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = bGrad;
            ctx.globalAlpha = 0.80;
            ctx.fillRect(bx - 12, 0, 24, h * 0.86);
            ctx.globalAlpha = 1.0;
          }
        }
      } else if (pat === 'stripes') {
        if (spec.id === 'mackerel') {
          // 고등어 등푸른 물결 호랑이 줄무늬(Vermiculation)!
          ctx.strokeStyle = '#0b192e';
          ctx.lineWidth = 4.6;
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.68;
          for (let mx = 24; mx < w - 52; mx += 13) {
            ctx.beginPath();
            ctx.moveTo(mx, 3);
            ctx.bezierCurveTo(mx - 8, h * 0.16, mx + 9, h * 0.30, mx - 3, h * 0.46);
            ctx.stroke();
          }
          ctx.globalAlpha = 1.0;
        } else if (spec.id === 'swiri') {
          // 쉬리(한국 고유종): 선명한 코발트 블루 + 황금빛 이중 무지개 측선 띠 + 등쪽 잔점
          const cGrad = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.49);
          cGrad.addColorStop(0, 'rgba(37, 99, 235, 0)');
          cGrad.addColorStop(0.5, '#2563eb');
          cGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
          ctx.fillStyle = cGrad;
          ctx.fillRect(14, h * 0.34, w - 38, h * 0.15);

          ctx.fillStyle = '#facc15';
          ctx.fillRect(14, h * 0.47, w - 38, 12);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillRect(14, h * 0.49, w - 38, 4);

          ctx.fillStyle = 'rgba(120, 80, 15, 0.45)';
          for (let i = 0; i < 16; i++) {
            const sx = 28 + ((i * 57) % (w - 72));
            const sy = 10 + ((i * 19) % Math.floor(h * 0.24));
            ctx.beginPath();
            ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (spec.id === 'koreanbullhead') {
          // 동자개(빠가사리): 선명한 호박 노란빛 체측 황금 띠 + 흑갈색 안장 얼룩
          ctx.fillStyle = 'rgba(120, 65, 10, 0.55)';
          for (const bx of [w * 0.26, w * 0.56]) {
            ctx.beginPath();
            ctx.ellipse(bx, h * 0.24, 34, 24, 0.15, 0, Math.PI * 2);
            ctx.fill();
          }
          const kbGrad = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.58);
          kbGrad.addColorStop(0, 'rgba(255, 183, 3, 0)');
          kbGrad.addColorStop(0.5, '#ffb703');
          kbGrad.addColorStop(1, 'rgba(255, 183, 3, 0)');
          ctx.fillStyle = kbGrad;
          ctx.fillRect(10, h * 0.38, w - 26, h * 0.20);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(14, h * 0.45, w - 34, 8);
        } else if (spec.id === 'sturgeon') {
          // 철갑상어: 묵직한 슬레이트 등빛 + 선명한 은백색 체측 띠
          ctx.fillStyle = 'rgba(51, 65, 85, 0.42)';
          ctx.fillRect(0, 0, w, h * 0.36);
          const sGrad = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.54);
          sGrad.addColorStop(0, 'rgba(226, 232, 240, 0)');
          sGrad.addColorStop(0.5, '#e2e8f0');
          sGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
          ctx.fillStyle = sGrad;
          ctx.fillRect(14, h * 0.38, w - 34, h * 0.16);
        } else if (spec.id === 'kumgangminnow') {
          // 금강모치(한국 고유종): 황금빛 등 아래 옆구리 중앙을 가로지르는 선명한 코발트 파란색 + 주홍빛 금색 이중 줄무늬
          const kmBlue = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.50);
          kmBlue.addColorStop(0, 'rgba(37, 99, 235, 0)');
          kmBlue.addColorStop(0.5, '#2563eb');
          kmBlue.addColorStop(1, 'rgba(37, 99, 235, 0)');
          ctx.fillStyle = kmBlue;
          ctx.fillRect(14, h * 0.36, w - 36, h * 0.14);

          const kmGold = ctx.createLinearGradient(0, h * 0.46, 0, h * 0.58);
          kmGold.addColorStop(0, 'rgba(245, 158, 11, 0)');
          kmGold.addColorStop(0.5, '#f59e0b');
          kmGold.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = kmGold;
          ctx.fillRect(14, h * 0.46, w - 36, h * 0.12);

          ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.fillRect(16, h * 0.48, w - 40, 4);
        } else {
          const stGrad = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.54);
          stGrad.addColorStop(0, 'rgba(255,255,255,0)');
          stGrad.addColorStop(0.5, sec);
          stGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = stGrad;
          ctx.globalAlpha = 0.90;
          ctx.fillRect(14, h * 0.40, w - 38, h * 0.14);
          ctx.globalAlpha = 1.0;
        }
      } else if (pat === 'spots') {
        ctx.fillStyle = sec;
        ctx.globalAlpha = 0.88;
        if (spec.id === 'whaleshark') {
          for (let gx = 28; gx < w - 42; gx += 22) {
            ctx.strokeStyle = 'rgba(255,255,255,0.30)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(gx, 6);
            ctx.lineTo(gx, h * 0.68);
            ctx.stroke();
            for (let gy = 14; gy < h * 0.66; gy += 18) {
              ctx.beginPath();
              ctx.arc(gx + 9, gy, 3.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (spec.id === 'congereel') {
          for (let gx = 18; gx < w - 36; gx += 13) {
            ctx.beginPath();
            ctx.arc(gx, h * 0.50, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (spec.id === 'redseabream') {
          // 참돔: 산호빛 붉은 비늘 광택 + 반짝이는 코발트 블루 보석 점무늬!
          const goldSheen = ctx.createLinearGradient(0, h * 0.20, 0, h * 0.68);
          goldSheen.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
          goldSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
          goldSheen.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = goldSheen;
          ctx.fillRect(0, h * 0.20, w, h * 0.48);

          for (let i = 0; i < 24; i++) {
            const sx = 32 + ((i * 53) % (w - 86));
            const sy = 16 + ((i * 29) % Math.floor(h * 0.48));
            ctx.fillStyle = 'rgba(14, 165, 233, 0.38)';
            ctx.beginPath();
            ctx.arc(sx, sy, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e0f2fe';
            ctx.beginPath();
            ctx.arc(sx - 1, sy - 1, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (spec.id === 'cherry_salmon') {
          // 산천어: 체측을 수놓는 7개의 진한 타원 파마크(Parr Marks) + 선홍빛 볼 홍조 띠 & 점무늬!
          ctx.fillStyle = 'rgba(30, 58, 42, 0.55)';
          for (let p = 0; p < 7; p++) {
            const px = w * (0.14 + p * 0.095);
            ctx.beginPath();
            ctx.ellipse(px, h * 0.42, 11, 26, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          const chGrad = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.58);
          chGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
          chGrad.addColorStop(0.5, 'rgba(244, 63, 94, 0.46)');
          chGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = chGrad;
          ctx.fillRect(16, h * 0.36, w - 42, h * 0.22);
          for (let i = 0; i < 26; i++) {
            const sx = 24 + ((i * 49) % (w - 68));
            const sy = 12 + ((i * 31) % Math.floor(h * 0.52));
            ctx.fillStyle = i % 3 === 0 ? '#f43f5e' : 'rgba(15, 23, 42, 0.70)';
            ctx.beginPath();
            ctx.arc(sx, sy, i % 3 === 0 ? 3.5 : 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (spec.id === 'sweetfish') {
          // 은어: 맑은 민트은빛 체색 + 아가미 뒤 선명한 황금빛 샛노란 반점(Pectoral Gold Spot)!
          ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
          ctx.fillRect(0, h * 0.46, w, h * 0.44);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.38)';
          ctx.beginPath();
          ctx.ellipse(w * 0.66, h * 0.43, 24, 15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.ellipse(w * 0.66, h * 0.43, 15, 9.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (spec.id === 'porcupinefish') {
          // 가시복(사진 10): 따뜻한 황토·모래 올리브 등빛 + 새하얀 배 + 눈 아래 귀여운 다크 브라운 세로 눈물 패치 + 초콜릿 얼룩 반점 + 배 쪽 미세 하얀 가시 뿌리 점결!
          const backGrad = ctx.createLinearGradient(0, 0, 0, h);
          backGrad.addColorStop(0.00, 'rgba(180, 142, 74, 0.56)');
          backGrad.addColorStop(0.46, 'rgba(214, 179, 108, 0.36)');
          backGrad.addColorStop(0.62, 'rgba(255, 253, 247, 0.82)');
          backGrad.addColorStop(1.00, 'rgba(255, 255, 255, 0.96)');
          ctx.fillStyle = backGrad;
          ctx.fillRect(0, 0, w, h);

          // 눈 아래 볼의 귀여운 다크 브라운 세로 눈물 패치 & 등 안장 음영
          ctx.fillStyle = 'rgba(62, 38, 20, 0.62)';
          ctx.beginPath();
          ctx.ellipse(w * 0.77, h * 0.49, 12, 23, 0.08, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(74, 46, 24, 0.34)';
          ctx.beginPath();
          ctx.ellipse(w * 0.50, h * 0.16, 44, 18, 0, 0, Math.PI * 2);
          ctx.fill();

          // 등·옆구리의 크고 작은 초콜릿 얼룩 반점
          for (let i = 0; i < 48; i++) {
            const sx = 16 + ((i * 53 + 11) % (w - 38));
            const sy = 8 + ((i * 29 + 7) % Math.floor(h * 0.58));
            const sr = (i % 4 === 0) ? 5.2 : ((i % 2 === 0) ? 3.8 : 2.6);
            ctx.fillStyle = i % 3 === 0 ? 'rgba(54, 32, 16, 0.72)' : 'rgba(78, 49, 26, 0.58)';
            ctx.beginPath();
            ctx.ellipse(sx, sy, sr * 1.15, sr * 0.86, (i * 0.6) % Math.PI, 0, Math.PI * 2);
            ctx.fill();
          }

          // 배·옆구리 하단의 미세한 하얀 가시 뿌리 점결
          for (let p = 0; p < 36; p++) {
            const px = 20 + ((p * 61 + 17) % (w - 44));
            const py = Math.floor(h * 0.58) + ((p * 23) % Math.floor(h * 0.36));
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.beginPath();
            ctx.arc(px, py, 1.9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(168, 146, 114, 0.28)';
            ctx.beginPath();
            ctx.arc(px + 1.2, py + 0.4, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (spec.id === 'eoreumchi') {
          // 어름치(천연기념물 제259호): 은백색·담황색 비늘 위에 옆구리와 등 쪽을 따라 4열로 정교하게 배열된 흑갈색 별점 반점
          const goldTint = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.62);
          goldTint.addColorStop(0, 'rgba(234, 179, 8, 0.18)');
          goldTint.addColorStop(0.5, 'rgba(255, 255, 255, 0.25)');
          goldTint.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = goldTint;
          ctx.fillRect(0, h * 0.18, w, h * 0.44);
          for (let row = 0; row < 4; row++) {
            const syBase = h * (0.16 + row * 0.11);
            for (let gx = 24 + (row % 2) * 11; gx < w - 54; gx += 22) {
              const sy = syBase + Math.sin(gx * 0.08 + row) * 2.5;
              const sr = row < 2 ? 4.2 : 3.4;
              ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
              ctx.beginPath();
              ctx.arc(gx, sy, sr, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else {
          for (let i = 0; i < 28; i++) {
            const sx = 22 + ((i * 59) % (w - 64));
            const sy = 12 + ((i * 37) % Math.floor(h * 0.62));
            const sr = (i % 3) * 1.8 + 3.4;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
            ctx.beginPath();
            ctx.arc(sx, sy, sr + 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
            ctx.beginPath();
            ctx.arc(sx, sy, sr + 0.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = sec;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1.0;
      } else if (pat === 'glow') {
        ctx.fillStyle = sec;
        for (let gx = 28; gx < w - 44; gx += 20) {
          ctx.beginPath();
          ctx.arc(gx, h * 0.54, 4.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 해부학 디테일: 입체 아가미 뚜껑(Operculum) 음영·하이라이트 + 입꼬리 주름 / 상어 5줄 아가미 슬릿 / 수염고래 배 주름!
      if (spec.category === 'shark' && sh !== 'manta' && sh !== 'ray') {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.46)';
        ctx.lineWidth = 2.6;
        for (let g = 0; g < 5; g++) {
          const gx = w * 0.68 + g * 5.8;
          ctx.beginPath();
          ctx.moveTo(gx, h * 0.36);
          ctx.quadraticCurveTo(gx - 3.0, h * 0.50, gx, h * 0.64);
          ctx.stroke();
        }
      } else if (sh === 'whale' || sh === 'humpback') {
        ctx.strokeStyle = 'rgba(30, 58, 95, 0.28)';
        ctx.lineWidth = 2.0;
        for (let py = h * 0.68; py < h - 4; py += 6.5) {
          ctx.beginPath();
          ctx.moveTo(w * 0.52, py);
          ctx.lineTo(w * 0.94, py);
          ctx.stroke();
        }
      } else if (spec.category === 'fish' || spec.category === 'korea') {
        // 입체 아가미 뚜껑(Operculum) 부드러운 뒤쪽 그림자 + 밝은 앞쪽 진주 하이라이트 림 + 입매 라인
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(w * 0.742, h * 0.48, h * 0.24, -Math.PI * 0.36, Math.PI * 0.38);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(w * 0.734, h * 0.48, h * 0.24, -Math.PI * 0.34, Math.PI * 0.34);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.98, h * 0.54);
        ctx.quadraticCurveTo(w * 0.92, h * 0.57, w * 0.87, h * 0.55);
        ctx.stroke();
      }
    });

    const baseCol = new THREE.Color('#f8fbfe');
    const glowCol = new THREE.Color(pri);
    const isSilveryFish = (spec.category === 'fish' || spec.category === 'korea');
    const isSleekShark = (sh === 'shark' || sh === 'sawshark' || sh === 'hammerhead' || sh === 'whaleshark');
    const mat = new THREE.MeshStandardMaterial({
      color: baseCol,
      map: tex,
      emissive: glowCol.multiplyScalar(isGlow ? 0.24 : (spec.id === 'hwangssogari' ? 0.14 : 0.03)),
      roughness: isGlow ? 0.24 : (spec.id === 'hwangssogari' ? 0.22 : (isSilveryFish ? 0.28 : 0.34)),
      metalness: (spec.id === 'hwangssogari') ? 0.24 : ((spec.id === 'mackerel' || spec.id === 'bluefintuna' || spec.id === 'sweetfish') ? 0.18 : (isSilveryFish ? 0.08 : 0.02))
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      const isSwimmingBody = (uvMode === 'side') &&
        (spec.category === 'fish' || spec.category === 'korea' || spec.category === 'shark') &&
        sh !== 'seahorse' && sh !== 'star' && sh !== 'crab' && sh !== 'turtle';
      window.Game.applyMarineBioShader(
        mat,
        isSleekShark
          ? (isSwimmingBody ? 'sleek_swim' : 'sleek')
          : (isSwimmingBody ? 'scales_swim' : 'scales')
      );
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 강치·물개·점박이물범·해달 전용: 비늘 없이 윤기 흐르는 벨벳 모피(Fur) 그라데이션 & 자연 반점 재질!
  _getPinnipedSkinMat(spec) {
    const key = `PINNIPED_SKIN|${spec.id}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;

    const isMobileGPU = Boolean(this.isMobileGPU);
    const texW = isMobileGPU ? 256 : 512;
    const texH = isMobileGPU ? 128 : 256;
    const tex = window.Game.createBakedTexture(texW, texH, (ctx) => {
      const w = 512, h = 256;
      if (isMobileGPU) ctx.scale(0.5, 0.5);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (id === 'dokdosealion') {
        // 독도 강치: 햇살 머금은 깊은 밤갈색 등마루 -> 황토빛 호박 갈색 옆구리 -> 따뜻한 황갈색 가슴·배
        grad.addColorStop(0.00, '#4a2c1d');
        grad.addColorStop(0.36, '#6f452c');
        grad.addColorStop(0.70, '#9c6b46');
        grad.addColorStop(1.00, '#cfa57e');
      } else if (id === 'furseal') {
        // 북방물개: 젖은 흑갈색 등 -> 짙은 회갈색 옆구리 -> 적갈색·크림빛 목·가슴
        grad.addColorStop(0.00, '#292524');
        grad.addColorStop(0.42, '#44403c');
        grad.addColorStop(0.75, '#785a46');
        grad.addColorStop(1.00, '#b89b82');
      } else if (id === 'seaotter') {
        // 해달: 짙은 초콜릿 몸통 + 포근한 크림빛 얼굴·목·가슴 털
        grad.addColorStop(0.00, '#432818');
        grad.addColorStop(0.52, '#583522');
        grad.addColorStop(0.84, '#996b4d');
        grad.addColorStop(1.00, '#e6ccb2');
      } else if (id === 'koreanotter') {
        // 한국 수달(천연기념물 제330호): 윤기 나는 밤갈색 등 -> 부드러운 갈색 옆구리 -> 포근한 크림빛 턱·목·배
        grad.addColorStop(0.00, '#4a2c18');
        grad.addColorStop(0.46, '#6f4528');
        grad.addColorStop(0.78, '#a6744f');
        grad.addColorStop(1.00, '#f5ebe0');
      } else {
        // 점박이물범: 은회색 등 -> 밝은 진주 회백색 배
        grad.addColorStop(0.00, '#64748b');
        grad.addColorStop(0.45, '#94a3b8');
        grad.addColorStop(0.80, '#cbd5e1');
        grad.addColorStop(1.00, '#f1f5f9');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 해달·한국 수달·강치·물개·물범 주둥이·뺨 주변의 포근하고 자연스러운 모색 그라데이션 & 온화한 입매 음영
      const faceR = id === 'seaotter' ? w * 0.34 : (id === 'koreanotter' ? w * 0.25 : w * 0.20);
      const faceGlow = ctx.createRadialGradient(w * 0.93, h * 0.54, 6, w * 0.86, h * 0.54, faceR);
      faceGlow.addColorStop(0.0, id === 'seaotter'
        ? 'rgba(255, 248, 235, 0.94)'
        : (id === 'koreanotter'
          ? 'rgba(245, 235, 224, 0.86)'
          : (id === 'spottedseal' ? 'rgba(248, 250, 252, 0.65)' : 'rgba(242, 220, 194, 0.62)')));
      faceGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = faceGlow;
      ctx.fillRect(w * 0.52, 0, w * 0.48, h);

      // 인위적으로 덧댄 공 없이 텍스처로 자연스럽게 이어지는 수염 패드 음영과 온화하게 다문 입매 라인
      ctx.strokeStyle = 'rgba(30, 22, 18, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.89, h * 0.72);
      ctx.quadraticCurveTo(w * 0.95, h * 0.68, w * 0.995, h * 0.64);
      ctx.stroke();

      // 점박이물범 고유의 불규칙 흑회색·은빛 테두리 반점 (얼굴·코 주변은 깨끗하게 비워 인상이 어수선해지지 않도록 배치)
      if (id === 'spottedseal') {
        for (let i = 0; i < 44; i++) {
          const sx = 18 + ((i * 53) % Math.floor(w * 0.66));
          const sy = 10 + ((i * 41) % Math.floor(h * 0.78));
          const rx = 4.0 + (i % 4) * 2.1;
          const ry = 3.0 + ((i + 1) % 3) * 1.6;
          ctx.fillStyle = 'rgba(248, 250, 252, 0.42)';
          ctx.beginPath();
          ctx.ellipse(sx, sy, rx + 1.8, ry + 1.4, (i % 5) * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
          ctx.beginPath();
          ctx.ellipse(sx, sy, rx, ry, (i % 5) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 촘촘하고 매끄러운 물개·강치 단모(Short Sleek Fur) 결 터치
      for (let i = 0; i < 160; i++) {
        const fx = (i * 53) % w;
        const fy = (i * 29) % h;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.08)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx - 11, fy + 1.5);
        ctx.stroke();
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      roughness: 0.34,
      metalness: 0.03
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _getPinnipedFlipperMat(spec) {
    const key = `PINNIPED_FLIP_V69|${spec.id}`;
    if (this._matCache.has(key)) return this._matCache.get(key);
    const THREE = window.THREE;
    const rootHex = spec.primary || (spec.id === 'dokdosealion' ? '#8d5b4c' : '#94a3b8');
    const tipHex = spec.id === 'dokdosealion'
      ? '#4a2e1f'
      : (spec.id === 'furseal'
        ? '#292320'
        : (spec.id === 'seaotter'
          ? '#4a2f1d'
          : (spec.id === 'koreanotter' ? '#3d2514' : '#64748b')));

    const tex = window.Game.createBakedTexture(256, 128, (ctx, w, h) => {
      // u=0(어깨 뿌리 몸통 털가죽 색) -> u=1(진한 물갈퀴 가죽 끝단) 매끄러운 일체형 그라데이션!
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0.00, rootHex);
      g.addColorStop(0.26, rootHex);
      g.addColorStop(0.62, tipHex);
      g.addColorStop(1.00, tipHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 점박이물범 앞·뒷지느러미에는 몸통과 이어지는 은은한 반점 무늬 추가
      if (spec.id === 'spottedseal') {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.34)';
        for (let sx = 24; sx < w * 0.72; sx += 34) {
          for (let sy = 22; sy < h - 18; sy += 32) {
            ctx.beginPath();
            ctx.ellipse(sx + (sy % 17), sy, 5.5, 4.0, 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.36,
      metalness: 0.03
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._matCache.set(key, mat);
    return mat;
  }

  // 독도 괭이갈매기 전용: 순백색 머리·목·가슴 + 청회색 등(Mantle) / 검은 날개끝(Primary Tips) / 검은 꼬리띠(Black-tailed Band) / 붉은 끝점 노란 부리!
  _getSeabirdPartMat(part = 'body') {
    const key = `SEABIRD_PART|${part}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;

    const tex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      if (part === 'body') {
        // 측면 UV: x=0(꼬리)~w(머리), y=0(등 위)~h(배 아래)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        // 등 중앙부(꼬리 앞~어깨 뒤, u = 0.08 ~ 0.56, 위쪽 등 y = 0 ~ h*0.44)에만 독도 괭이갈매기의 단정한 청회색 등깃(Slate Mantle) 적용!
        const mantleGrad = ctx.createLinearGradient(0, 0, 0, h * 0.46);
        mantleGrad.addColorStop(0.00, '#5b6b7f');
        mantleGrad.addColorStop(0.72, '#6c7d93');
        mantleGrad.addColorStop(1.00, 'rgba(255,255,255,0)');
        ctx.fillStyle = mantleGrad;
        ctx.beginPath();
        ctx.moveTo(w * 0.04, 0);
        ctx.lineTo(w * 0.58, 0);
        ctx.quadraticCurveTo(w * 0.54, h * 0.42, w * 0.32, h * 0.44);
        ctx.quadraticCurveTo(w * 0.10, h * 0.42, w * 0.04, 0);
        ctx.closePath();
        ctx.fill();

        // 아랫배 수면 반사 은은한 음영
        const bellyShade = ctx.createLinearGradient(0, h * 0.78, 0, h);
        bellyShade.addColorStop(0, 'rgba(226, 232, 240, 0)');
        bellyShade.addColorStop(1, 'rgba(203, 213, 225, 0.45)');
        ctx.fillStyle = bellyShade;
        ctx.fillRect(0, h * 0.78, w, h * 0.22);
      } else if (part === 'wing') {
        // u=0(날개끝 -Z) -> u=1(어깨 +Z): 청회색 날개 덮깃 + 칠흑색 첫째날개깃 끝단 + 흰색 거울 반점 + 흰 테두리(Tertial crescent)!
        const wg = ctx.createLinearGradient(0, 0, w, 0);
        wg.addColorStop(0.00, '#0f172a');
        wg.addColorStop(0.24, '#1e293b');
        wg.addColorStop(0.32, '#5c6c80');
        wg.addColorStop(1.00, '#6e8096');
        ctx.fillStyle = wg;
        ctx.fillRect(0, 0, w, h);

        // 날개 아랫가장자리 순백색 테두리와 날개끝 흰 점(White mirror spots)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(w * 0.26, h * 0.86, w * 0.74, h * 0.14);
        [0.06, 0.13, 0.20].forEach((ux, idx) => {
          ctx.beginPath();
          ctx.ellipse(w * ux, h * (0.36 + idx * 0.14), 5.5, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        // 날개깃 결 라인
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.8;
        for (let r = 1; r <= 5; r++) {
          ctx.beginPath();
          ctx.moveTo(w * 0.92, h * (0.16 * r));
          ctx.lineTo(w * 0.08, h * (0.12 + 0.14 * r));
          ctx.stroke();
        }
      } else if (part === 'tail') {
        // flipY=true: y=0이 v=1(꼬리 끝단), y=h가 v=0(꼬리 뿌리)!
        // 괭이갈매기(Black-tailed Gull)의 결정적 상징: 순백색 꼬리 + 선명한 검은 끝띠(Subterminal Black Band) + 하얀 끝테!
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, Math.floor(h * 0.09), w, Math.floor(h * 0.28));
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
        ctx.lineWidth = 1.5;
        for (let tx = 32; tx < w; tx += 32) {
          ctx.beginPath();
          ctx.moveTo(w * 0.5 + (tx - w * 0.5) * 0.45, h);
          ctx.lineTo(tx, 0);
          ctx.stroke();
        }
      } else if (part === 'bill') {
        // Tube UV: x=0(부리 뿌리) -> x=w(부리 끝단)!
        // 괭이갈매기 부리의 상징: 선명한 노란 부리 + 끝부분 검은 띠 + 붉은 점(Gonys red-and-black tip)!
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, Math.floor(h * 0.48), w, Math.floor(h * 0.52));
        // 검은 부리 띠 (u = 0.66 ~ 0.83)
        ctx.fillStyle = '#111827';
        ctx.fillRect(Math.floor(w * 0.66), 0, Math.floor(w * 0.17), h);
        // 부리 끝 진홍빛 붉은 점 (u = 0.81 ~ 1.00)
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(Math.floor(w * 0.81), 0, Math.ceil(w * 0.19), h);
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      roughness: part === 'bill' ? 0.30 : 0.44,
      metalness: 0.02,
      side: (part === 'wing' || part === 'tail') ? THREE.DoubleSide : THREE.FrontSide
    });
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _buildParticleMaterials() {
    const traceHeartPath = (ctx, cx, cy, size = 1.0) => {
      const s = size;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 84 * s);
      ctx.bezierCurveTo(cx - 94 * s, cy + 16 * s, cx - 102 * s, cy - 62 * s, cx - 48 * s, cy - 78 * s);
      ctx.bezierCurveTo(cx - 16 * s, cy - 86 * s, cx, cy - 54 * s, cx, cy - 38 * s);
      ctx.bezierCurveTo(cx, cy - 54 * s, cx + 16 * s, cy - 86 * s, cx + 48 * s, cy - 78 * s);
      ctx.bezierCurveTo(cx + 102 * s, cy - 62 * s, cx + 94 * s, cy + 16 * s, cx, cy + 84 * s);
      ctx.closePath();
    };

    this.heartTex = window.Game.createBakedTexture(256, 256, (hCtx) => {
      const cx = 128, cy = 128;
      hCtx.clearRect(0, 0, 256, 256);

      // 1) 외곽 픽셀 계단 현상(앨리어싱) 방지를 위한 로즈핑크 소프트 페더링 오라
      const auraGrad = hCtx.createRadialGradient(cx, cy - 4, 24, cx, cy, 118);
      auraGrad.addColorStop(0.00, 'rgba(255, 115, 165, 0.18)');
      auraGrad.addColorStop(0.68, 'rgba(255, 115, 165, 0.08)');
      auraGrad.addColorStop(1.00, 'rgba(255, 115, 165, 0.0)');
      hCtx.fillStyle = auraGrad;
      hCtx.beginPath();
      hCtx.arc(cx, cy, 118, 0, Math.PI * 2);
      hCtx.fill();

      hCtx.save();
      hCtx.lineJoin = 'round';
      hCtx.lineCap = 'round';
      for (const [lw, alpha] of [[14, 0.06], [9, 0.11], [4.5, 0.18]]) {
        traceHeartPath(hCtx, cx, cy, 1.0);
        hCtx.strokeStyle = `rgba(255, 115, 165, ${alpha})`;
        hCtx.lineWidth = lw;
        hCtx.stroke();
      }
      hCtx.restore();

      // 2) 하트 내부 클리핑 & 3D 말랑 젤리 볼륨 그라데이션
      hCtx.save();
      traceHeartPath(hCtx, cx, cy, 1.0);
      hCtx.clip();

      const baseLinear = hCtx.createLinearGradient(cx - 72, cy - 82, cx + 68, cy + 88);
      baseLinear.addColorStop(0.00, '#ff9ebb');
      baseLinear.addColorStop(0.46, '#ff5c93');
      baseLinear.addColorStop(1.00, '#e63976');
      hCtx.fillStyle = baseLinear;
      hCtx.fillRect(0, 0, 256, 256);

      const volumeRadial = hCtx.createRadialGradient(cx - 26, cy - 28, 10, cx, cy + 6, 108);
      volumeRadial.addColorStop(0.00, 'rgba(255, 198, 218, 0.56)');
      volumeRadial.addColorStop(0.45, 'rgba(255, 92, 147, 0.18)');
      volumeRadial.addColorStop(0.82, 'rgba(230, 57, 118, 0.34)');
      volumeRadial.addColorStop(1.00, 'rgba(198, 34, 94, 0.52)');
      hCtx.fillStyle = volumeRadial;
      hCtx.fillRect(0, 0, 256, 256);

      // 3) 하트 안쪽 가장자리 은은한 3D 이너 림 라이트
      traceHeartPath(hCtx, cx, cy, 0.96);
      hCtx.strokeStyle = 'rgba(255, 210, 228, 0.45)';
      hCtx.lineWidth = 7.5;
      hCtx.lineJoin = 'round';
      hCtx.stroke();

      // 4) 좌상단 캡슐형 메인 화이트 젤리 하이라이트 + 서브 물방울 광점 + 우상단 보조 윤기
      hCtx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      hCtx.beginPath();
      hCtx.ellipse(cx - 42, cy - 42, 22, 11.5, -Math.PI * 0.24, 0, Math.PI * 2);
      hCtx.fill();

      hCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      hCtx.beginPath();
      hCtx.arc(cx - 60, cy - 19, 5.8, 0, Math.PI * 2);
      hCtx.fill();

      hCtx.fillStyle = 'rgba(255, 235, 242, 0.48)';
      hCtx.beginPath();
      hCtx.ellipse(cx + 40, cy - 44, 16, 8.5, Math.PI * 0.22, 0, Math.PI * 2);
      hCtx.fill();

      hCtx.restore();
    });

    this.popTex = window.Game.createBakedTexture(128, 128, (bCtx) => {
      bCtx.save();
      bCtx.scale(2, 2);
      const cx = 32, cy = 32, r = 25;
      // 맑고 투명한 속살 + 영롱한 아쿠아 테두리를 가진 입체 공기방울 (128x128 고해상도)
      const bodyGrad = bCtx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, r);
      bodyGrad.addColorStop(0.00, 'rgba(255, 255, 255, 0.22)');
      bodyGrad.addColorStop(0.55, 'rgba(186, 246, 255, 0.30)');
      bodyGrad.addColorStop(0.84, 'rgba(130, 234, 255, 0.78)');
      bodyGrad.addColorStop(0.96, 'rgba(235, 253, 255, 0.92)');
      bodyGrad.addColorStop(1.00, 'rgba(174, 244, 255, 0.0)');
      bCtx.fillStyle = bodyGrad;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.fill();

      // 좌상단 반짝이는 물방울 하이라이트
      bCtx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      bCtx.beginPath();
      bCtx.ellipse(cx - 8.5, cy - 8.5, 6.2, 3.6, -Math.PI * 0.25, 0, Math.PI * 2);
      bCtx.fill();

      // 우하단 은은한 반사광
      bCtx.fillStyle = 'rgba(220, 252, 255, 0.58)';
      bCtx.beginPath();
      bCtx.ellipse(cx + 8.0, cy + 9.0, 4.0, 2.0, -Math.PI * 0.25, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });

    if (typeof window !== 'undefined' && window.THREE) {
      this._sharedCryTearMat = new window.THREE.MeshPhongMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.38,
        specular: 0xffffff,
        shininess: 95,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
    }
  }

  // 고래·돌고래 14종 전용: 사진·해양도감 기반 고해상도(512x256) 자연 피부 패턴 & 일체형 연속 UV 매핑 재질!
  // (참고: u=0 꼬리끝 -> u=1 주둥이끝 / y=0 등마루 -> y=h 배 아래쪽)
  _getCetaceanSkinMat(spec) {
    const key = `cet_skin_v675|${spec.id}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;
    const isGlow = id === 'galaxy_dolphin' || id === 'legend_rainbow_whale' || id === 'starlight_narwhal';
    const isDolphinSkin = id === 'commondolphin' || id === 'indo_dolphin' || id === 'pink_sakura_dolphin' || id === 'galaxy_dolphin';
    const isPorpoisePearl = id === 'finlessporpoise' || id === 'beluga';

    const isMobileGPU = Boolean(this.isMobileGPU) && !isDolphinSkin && !isPorpoisePearl;
    const texW = isMobileGPU ? 256 : 512;
    const texH = isMobileGPU ? 128 : 256;
    const tex = window.Game.createBakedTexture(texW, texH, (ctx) => {
      const w = 512, h = 256;
      if (isMobileGPU) ctx.scale(0.5, 0.5);
      const drawVentralPleats = (xStartFrac, xEndFrac, yTopFrac, count, strokeCol, lineW = 1.35) => {
        ctx.save();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lineW;
        for (let i = 0; i < count; i++) {
          const frac = i / Math.max(1, count - 1);
          const y0 = h * (yTopFrac + frac * (0.985 - yTopFrac));
          const x0 = w * (xStartFrac + Math.pow(1 - frac, 1.3) * 0.07);
          const x1 = w * (xEndFrac - Math.pow(frac, 1.6) * 0.03);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo(w * ((xStartFrac + xEndFrac) * 0.52), y0 + (1 - frac) * 5.0, x1, y0 - frac * 2.0);
          ctx.stroke();
        }
        ctx.restore();
      };

      const drawBaleenMouthline = (strokeCol = 'rgba(15, 23, 42, 0.44)') => {
        ctx.save();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.995, h * 0.50);
        ctx.bezierCurveTo(w * 0.90, h * 0.43, w * 0.78, h * 0.45, w * 0.69, h * 0.55);
        ctx.stroke();
        ctx.restore();
      };

      if (id === 'orca') {
        // 1) 범고래(Orca): 깊은 흑요석 등 + 날렵한 순백 턱·배·옆구리 사선 패치 + 눈 뒤 흰 아이패치 + 은회색 안장무늬(Saddle patch)!
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0f1622');
        bg.addColorStop(0.55, '#161f2e');
        bg.addColorStop(1, '#1e293b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 은회색 등 안장 패치(Saddle patch: 등지느러미 바로 뒤쪽 u≈0.41)
        const sadGrad = ctx.createRadialGradient(w * 0.41, h * 0.20, 4, w * 0.41, h * 0.22, w * 0.085);
        sadGrad.addColorStop(0, 'rgba(203, 213, 225, 0.58)');
        sadGrad.addColorStop(0.65, 'rgba(148, 163, 184, 0.28)');
        sadGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = sadGrad;
        ctx.beginPath();
        ctx.ellipse(w * 0.41, h * 0.21, w * 0.085, h * 0.16, -0.22, 0, Math.PI * 2);
        ctx.fill();

        // 순백색 아랫턱·가슴·배 + 뒤쪽 옆구리로 치솟는 유선형 플랭크 패치!
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath();
        ctx.moveTo(w * 0.99, h * 0.56);
        ctx.bezierCurveTo(w * 0.86, h * 0.55, w * 0.68, h * 0.60, w * 0.52, h * 0.68);
        ctx.bezierCurveTo(w * 0.44, h * 0.42, w * 0.30, h * 0.40, w * 0.24, h * 0.66);
        ctx.quadraticCurveTo(w * 0.18, h * 0.84, w * 0.14, h);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // 눈(u≈0.808) 바로 뒤쪽에 선명하게 자리한 타원형 흰색 아이패치(Post-ocular patch)!
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath();
        ctx.ellipse(w * 0.708, h * 0.39, w * 0.058, h * 0.088, -0.14, 0, Math.PI * 2);
        ctx.fill();

        // 차분한 입매 라인
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(w * 0.995, h * 0.55);
        ctx.quadraticCurveTo(w * 0.89, h * 0.57, w * 0.79, h * 0.53);
        ctx.stroke();

      } else if (id === 'humpback') {
        // 2) 혹등고래: 짙은 남슬레이트 등 + 자연스러운 대리석 반점 + 순백색 배와 목구멍 주름(Ventral pleats)
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1b2e46');
        g.addColorStop(0.46, '#274261');
        g.addColorStop(0.60, '#5a7896');
        g.addColorStop(0.70, '#dce8f2');
        g.addColorStop(1, '#f7fbff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 42; i++) {
          const mx = w * (0.12 + ((i * 37) % 84) * 0.01);
          const my = h * (0.48 + ((i * 19) % 30) * 0.01);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(241, 248, 255, 0.32)' : 'rgba(30, 52, 78, 0.28)';
          ctx.beginPath();
          ctx.ellipse(mx, my, 8 + (i % 7) * 2.4, 3.5 + (i % 4) * 1.5, ((i % 5) - 2) * 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        drawVentralPleats(0.54, 0.97, 0.58, 13, 'rgba(30, 58, 90, 0.34)', 1.45);
        drawBaleenMouthline('rgba(15, 28, 46, 0.50)');

      } else if (id === 'bluewhale') {
        // 3) 대왕고래(Blue Whale): 전신을 감싸는 청회색·벽청색 수채화 얼룩무늬(Mottled slate-azure) + 긴 배 주름!
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#274e72');
        g.addColorStop(0.45, '#3b6d96');
        g.addColorStop(0.66, '#6f9ec2');
        g.addColorStop(0.82, '#bfd9ec');
        g.addColorStop(1, '#e6f2fa');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 88; i++) {
          const mx = w * (0.04 + ((i * 43) % 92) * 0.01);
          const my = h * (0.06 + ((i * 29) % 68) * 0.01);
          ctx.fillStyle = i % 3 === 0
            ? 'rgba(186, 220, 245, 0.24)'
            : (i % 3 === 1 ? 'rgba(125, 178, 214, 0.22)' : 'rgba(32, 68, 102, 0.18)');
          ctx.beginPath();
          ctx.ellipse(mx, my, 9 + (i % 6) * 2.5, 4 + (i % 4) * 1.4, ((i % 7) - 3) * 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        drawVentralPleats(0.50, 0.97, 0.58, 15, 'rgba(28, 62, 96, 0.30)', 1.25);
        drawBaleenMouthline('rgba(20, 45, 74, 0.45)');

      } else if (id === 'minkewhale') {
        // 4) 밍크고래: 날렵한 다크 슬레이트 등 + 어깨 위 은회색 쉐브론(Chevron) 물결 블레이즈 + 순백색 배!
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#22354b');
        g.addColorStop(0.46, '#334d69');
        g.addColorStop(0.60, '#8aa3ba');
        g.addColorStop(0.72, '#eef5fa');
        g.addColorStop(1, '#ffffff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const chev = ctx.createRadialGradient(w * 0.62, h * 0.48, 4, w * 0.62, h * 0.48, w * 0.12);
        chev.addColorStop(0, 'rgba(226, 238, 248, 0.54)');
        chev.addColorStop(1, 'rgba(226, 238, 248, 0)');
        ctx.fillStyle = chev;
        ctx.beginPath();
        ctx.ellipse(w * 0.62, h * 0.46, w * 0.11, h * 0.22, -0.35, 0, Math.PI * 2);
        ctx.fill();

        drawVentralPleats(0.55, 0.96, 0.60, 12, 'rgba(34, 56, 82, 0.28)', 1.15);
        drawBaleenMouthline('rgba(18, 34, 54, 0.46)');

      } else if (id === 'graywhale') {
        // 5) 한국 귀신고래(Gray Whale): 암회색 자연 피부 + 바다 따개비·세월의 흰 반점 클러스터 + 짧은 목 주름!
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#3b4756');
        g.addColorStop(0.52, '#526173');
        g.addColorStop(0.76, '#7b8b9e');
        g.addColorStop(1, '#aebcc9');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 72; i++) {
          const bx = w * (0.08 + ((i * 47) % 89) * 0.01);
          const by = h * (0.08 + ((i * 31) % 78) * 0.01);
          const isHeadCluster = bx > w * 0.68;
          ctx.fillStyle = (i % 3 === 0 || isHeadCluster)
            ? 'rgba(226, 232, 240, 0.42)'
            : 'rgba(51, 65, 85, 0.30)';
          ctx.beginPath();
          ctx.arc(bx, by, (isHeadCluster ? 3.2 : 2.2) + (i % 3) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        drawVentralPleats(0.70, 0.92, 0.68, 4, 'rgba(30, 41, 59, 0.38)', 1.8);
        drawBaleenMouthline('rgba(30, 41, 59, 0.50)');

      } else if (id === 'legend_rainbow_whale') {
        // 6) 전설의 무지개 수호고래: 영롱한 자개빛(Mother-of-pearl) 오로라 그라데이션!
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#5bb8e8');
        g.addColorStop(0.32, '#7fd8e8');
        g.addColorStop(0.62, '#c8b6f6');
        g.addColorStop(0.84, '#f7c6da');
        g.addColorStop(1, '#fff6dc');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const belly = ctx.createLinearGradient(0, h * 0.42, 0, h);
        belly.addColorStop(0, 'rgba(255, 253, 248, 0)');
        belly.addColorStop(0.45, 'rgba(255, 252, 245, 0.62)');
        belly.addColorStop(1, '#fffdf9');
        ctx.fillStyle = belly;
        ctx.fillRect(0, h * 0.42, w, h * 0.58);

        drawVentralPleats(0.54, 0.96, 0.60, 12, 'rgba(104, 152, 196, 0.26)', 1.25);
        drawBaleenMouthline('rgba(71, 112, 150, 0.34)');

      } else if (id === 'spermwhale') {
        // 7) 향유고래(Sperm Whale): 심해 암갈회색 피부 + 몸통 뒤쪽 특유의 물결 주름 결 + 입가 흰 테두리!
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#25303f');
        g.addColorStop(0.58, '#334254');
        g.addColorStop(0.84, '#4c5e73');
        g.addColorStop(1, '#7c8ea3');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(15, 23, 36, 0.26)';
        ctx.lineWidth = 1.6;
        for (let r = 0; r < 11; r++) {
          const ry = h * (0.18 + r * 0.055);
          ctx.beginPath();
          ctx.moveTo(w * 0.14, ry);
          ctx.bezierCurveTo(w * 0.28, ry + ((r % 2) ? 3 : -3), w * 0.44, ry - ((r % 2) ? 3 : -3), w * 0.58, ry);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
        ctx.lineWidth = 1.1;
        for (let s = 0; s < 6; s++) {
          ctx.beginPath();
          ctx.arc(w * (0.80 + (s % 3) * 0.05), h * (0.28 + Math.floor(s / 3) * 0.18), 6 + s * 1.2, 0.2, Math.PI * 1.3);
          ctx.stroke();
        }
        // 다물린 좁은 아래턱 입술선을 따라 은은한 연회백색 테두리만 자연스럽게 표현 (주둥이 끝 흰 얼룩 제거!)
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.54)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(w * 0.56, h * 0.94);
        ctx.quadraticCurveTo(w * 0.69, h * 0.91, w * 0.81, h * 0.93);
        ctx.stroke();

      } else if (id === 'commondolphin') {
        // 8) 참돌고래(Common Dolphin): 매끄러운 에어브러시 V자 남색 등 안장 망토 + 황금 오커 모래시계 옆구리 + 순백 복부 (인위적인 굵은 매직펜 선 제거)
        ctx.fillStyle = '#f9fcff';
        ctx.fillRect(0, 0, w, h);

        const tailGrey = ctx.createLinearGradient(0, h * 0.18, w * 0.56, h * 0.88);
        tailGrey.addColorStop(0.0, '#4f6278');
        tailGrey.addColorStop(0.55, '#7c90a6');
        tailGrey.addColorStop(1.0, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = tailGrey;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.18);
        ctx.lineTo(w * 0.55, h * 0.44);
        ctx.bezierCurveTo(w * 0.44, h * 0.68, w * 0.26, h * 0.88, 0, h * 0.96);
        ctx.closePath();
        ctx.fill();

        const goldGrad = ctx.createLinearGradient(w * 0.44, h * 0.24, w * 0.88, h * 0.72);
        goldGrad.addColorStop(0.0, '#d8b262');
        goldGrad.addColorStop(0.52, '#ebd08d');
        goldGrad.addColorStop(1.0, 'rgba(250, 244, 224, 0.10)');
        ctx.fillStyle = goldGrad;
        ctx.beginPath();
        ctx.moveTo(w * 0.90, h * 0.40);
        ctx.bezierCurveTo(w * 0.76, h * 0.24, w * 0.56, h * 0.28, w * 0.47, h * 0.50);
        ctx.bezierCurveTo(w * 0.57, h * 0.70, w * 0.77, h * 0.68, w * 0.90, h * 0.54);
        ctx.closePath();
        ctx.fill();

        const bellyWhite = ctx.createLinearGradient(0, h * 0.56, 0, h);
        bellyWhite.addColorStop(0.0, 'rgba(250, 253, 255, 0.0)');
        bellyWhite.addColorStop(0.30, '#f8fcff');
        bellyWhite.addColorStop(1.0, '#ffffff');
        ctx.fillStyle = bellyWhite;
        ctx.fillRect(0, h * 0.56, w, h * 0.44);

        const cape = ctx.createLinearGradient(0, 0, 0, h * 0.54);
        cape.addColorStop(0.0, '#14263e');
        cape.addColorStop(0.65, '#213a5a');
        cape.addColorStop(1.0, 'rgba(41, 71, 107, 0.88)');
        ctx.fillStyle = cape;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, h * 0.49);
        ctx.bezierCurveTo(w * 0.92, h * 0.47, w * 0.85, h * 0.41, w * 0.825, h * 0.38);
        ctx.bezierCurveTo(w * 0.72, h * 0.30, w * 0.60, h * 0.36, w * 0.512, h * 0.51);
        ctx.bezierCurveTo(w * 0.42, h * 0.35, w * 0.24, h * 0.28, 0, h * 0.36);
        ctx.closePath();
        ctx.fill();

        // 페더링된 은은한 입매 그늘만 부여 (인위적인 굵은 선 제거)
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(20, 37, 60, 0.12)';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(w * 0.996, h * 0.515);
        ctx.bezierCurveTo(w * 0.92, h * 0.545, w * 0.85, h * 0.535, w * 0.80, h * 0.505);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(20, 37, 60, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

      } else if (id === 'beluga' || id === 'finlessporpoise') {
        const isBeluga = id === 'beluga';
        const g = ctx.createLinearGradient(0, 0, 0, h);
        if (isBeluga) {
          g.addColorStop(0, '#f4f9fd');
          g.addColorStop(0.52, '#edf5fc');
          g.addColorStop(0.80, '#e6f0f9');
          g.addColorStop(1, '#fbfdff');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(100, 130, 160, 0.14)';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(w * 0.995, h * 0.55);
          ctx.quadraticCurveTo(w * 0.91, h * 0.575, w * 0.83, h * 0.51);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(100, 130, 160, 0.26)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          // 사진 4·5 상괭이(finlessporpoise) 완벽 고증: 맑고 뽀얀 진주 밀키 실버-화이트(Pearly Pale Silver-White)
          g.addColorStop(0.00, '#c8d4df');
          g.addColorStop(0.32, '#dde6ee');
          g.addColorStop(0.62, '#edf3f7');
          g.addColorStop(1.00, '#f7fafc');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          // 등지느러미 없는 매끈한 등마루 융기선(u=0.16..0.56)을 은은하게 살려주는 실버 미스트 음영
          const ridgeMist = ctx.createRadialGradient(w * 0.38, 0, 4, w * 0.38, 0, w * 0.24);
          ridgeMist.addColorStop(0.0, 'rgba(176, 191, 206, 0.32)');
          ridgeMist.addColorStop(1.0, 'rgba(176, 191, 206, 0.0)');
          ctx.fillStyle = ridgeMist;
          ctx.fillRect(w * 0.12, 0, w * 0.52, h * 0.22);

          // 3D 통통 볼살(Cheek Cushion) 부위의 뽀얀 진주 하이라이트
          const cheekGlow = ctx.createRadialGradient(w * 0.91, h * 0.45, 2, w * 0.91, h * 0.45, w * 0.075);
          cheekGlow.addColorStop(0.0, 'rgba(255, 252, 254, 0.52)');
          cheekGlow.addColorStop(1.0, 'rgba(255, 252, 254, 0.0)');
          ctx.fillStyle = cheekGlow;
          ctx.beginPath();
          ctx.ellipse(w * 0.91, h * 0.45, w * 0.075, h * 0.12, -0.15, 0, Math.PI * 2);
          ctx.fill();

          // 3D 초승달 미소 홈(w*0.995, h*0.56 -> w*0.88, h*0.495)과 정확히 겹치는 다정한 페더링 미소 곡선
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(w * 0.995, h * 0.562);
          ctx.quadraticCurveTo(w * 0.935, h * 0.548, w * 0.880, h * 0.495);
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.10)';
          ctx.lineWidth = 6.2;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.18)';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.36)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

      } else if (id === 'starlight_narwhal') {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#334c69');
        g.addColorStop(0.42, '#527191');
        g.addColorStop(0.68, '#b8d4e8');
        g.addColorStop(1, '#f4faff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 68; i++) {
          const mx = w * (0.05 + ((i * 41) % 90) * 0.01);
          const my = h * (0.05 + ((i * 23) % 58) * 0.01);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 242, 254, 0.34)' : 'rgba(30, 48, 72, 0.28)';
          ctx.beginPath();
          ctx.ellipse(mx, my, 5 + (i % 5) * 1.8, 3 + (i % 3) * 1.2, ((i % 4) - 1.5) * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(30, 48, 72, 0.32)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(w * 0.995, h * 0.54);
        ctx.quadraticCurveTo(w * 0.91, h * 0.57, w * 0.82, h * 0.51);
        ctx.stroke();

      } else if (id === 'galaxy_dolphin') {
        // 은하수 별빛 돌고래: 부드러운 코스믹 인디고~시안 에어브러시 그라데이션 + 별빛 가루 (굵은 매직펜 선 제거)
        const flank = ctx.createLinearGradient(0, 0, 0, h);
        flank.addColorStop(0.0, '#14284e');
        flank.addColorStop(0.36, '#234e84');
        flank.addColorStop(0.64, '#5cc8ee');
        flank.addColorStop(0.84, '#dff6ff');
        flank.addColorStop(1.0, '#f7fcff');
        ctx.fillStyle = flank;
        ctx.fillRect(0, 0, w, h);

        const cape = ctx.createRadialGradient(w * 0.52, 0, w * 0.04, w * 0.52, h * 0.06, w * 0.46);
        cape.addColorStop(0.0, 'rgba(12, 24, 51, 0.65)');
        cape.addColorStop(0.65, 'rgba(25, 50, 98, 0.28)');
        cape.addColorStop(1.0, 'rgba(25, 50, 98, 0.0)');
        ctx.fillStyle = cape;
        ctx.fillRect(0, 0, w, h * 0.54);

        for (let i = 0; i < 48; i++) {
          const sx = w * (0.06 + ((i * 53) % 86) * 0.01);
          const sy = h * (0.08 + ((i * 29) % 56) * 0.01);
          ctx.fillStyle = (i % 3 === 0) ? 'rgba(224, 247, 255, 0.82)' : 'rgba(125, 211, 252, 0.54)';
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 4 === 0) ? 1.8 : 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.996, h * 0.515);
        ctx.bezierCurveTo(w * 0.92, h * 0.545, w * 0.85, h * 0.535, w * 0.80, h * 0.505);
        ctx.strokeStyle = 'rgba(12, 24, 51, 0.14)';
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(12, 24, 51, 0.26)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

      } else if (id === 'pink_sakura_dolphin') {
        // 분홍 벚꽃 돌고래: 촉촉한 벚꽃 로즈~밀키 핑크 에어브러시 그라데이션 (인위적인 실선 제거)
        const pinkGrad = ctx.createLinearGradient(0, 0, 0, h);
        pinkGrad.addColorStop(0.00, '#cf6f92');
        pinkGrad.addColorStop(0.28, '#e38fad');
        pinkGrad.addColorStop(0.54, '#f3bed2');
        pinkGrad.addColorStop(0.76, '#fce6ef');
        pinkGrad.addColorStop(1.00, '#fffafc');
        ctx.fillStyle = pinkGrad;
        ctx.fillRect(0, 0, w, h);

        const softSaddle = ctx.createRadialGradient(w * 0.52, 0, w * 0.04, w * 0.52, h * 0.05, w * 0.42);
        softSaddle.addColorStop(0.0, 'rgba(186, 84, 122, 0.42)');
        softSaddle.addColorStop(0.62, 'rgba(208, 106, 144, 0.16)');
        softSaddle.addColorStop(1.0, 'rgba(208, 106, 144, 0.0)');
        ctx.fillStyle = softSaddle;
        ctx.fillRect(0, 0, w, h * 0.52);

        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.996, h * 0.515);
        ctx.bezierCurveTo(w * 0.92, h * 0.545, w * 0.85, h * 0.535, w * 0.80, h * 0.505);
        ctx.strokeStyle = 'rgba(148, 56, 88, 0.10)';
        ctx.lineWidth = 4.8;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(148, 56, 88, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

      } else {
        // 사진 1·2·3 제주 남방큰돌고래(indo_dolphin / 병코돌고래) 완벽 고증:
        // 촉촉하고 매끄러운 뉴트럴 쿨 슬레이트 그레이 쓰리톤 에어브러시 그라데이션 (검은 실선·점박이 0%)
        const slateGrad = ctx.createLinearGradient(0, 0, 0, h);
        slateGrad.addColorStop(0.00, '#586472'); // 등마루 차분한 슬레이트 그레이
        slateGrad.addColorStop(0.24, '#6b7887'); // 상단 슬레이트
        slateGrad.addColorStop(0.48, '#93a0ae'); // 옆구리 부드러운 실버 슬레이트
        slateGrad.addColorStop(0.68, '#cbd3dc'); // 하단 옆구리 안개 전이
        slateGrad.addColorStop(0.84, '#eef2f6'); // 아래턱·목 소프트 화이트
        slateGrad.addColorStop(1.00, '#f8fafc'); // 배 아랫면 깨끗한 펄 아이보리 화이트
        ctx.fillStyle = slateGrad;
        ctx.fillRect(0, 0, w, h);

        // 등지느러미(u≈0.51) 아래로 칼선 없이 안개처럼 내려오는 은은한 새들 케이프(Saddle Mist)
        const saddleMist = ctx.createRadialGradient(w * 0.52, 0, w * 0.03, w * 0.52, h * 0.06, w * 0.40);
        saddleMist.addColorStop(0.0, 'rgba(74, 86, 100, 0.42)');
        saddleMist.addColorStop(0.58, 'rgba(92, 105, 120, 0.18)');
        saddleMist.addColorStop(1.0, 'rgba(92, 105, 120, 0.0)');
        ctx.fillStyle = saddleMist;
        ctx.fillRect(0, 0, w, h * 0.54);

        // 위턱 부리 윗면(u=0.82..1.0, y=0..0.48h)에 자연스럽게 이어지는 슬레이트 톤온톤 셰이드
        const rostrumTopShade = ctx.createLinearGradient(w * 0.80, 0, w, h * 0.52);
        rostrumTopShade.addColorStop(0.0, 'rgba(96, 109, 124, 0.0)');
        rostrumTopShade.addColorStop(0.45, 'rgba(92, 104, 118, 0.24)');
        rostrumTopShade.addColorStop(1.0, 'rgba(86, 98, 112, 0.32)');
        ctx.fillStyle = rostrumTopShade;
        ctx.fillRect(w * 0.78, 0, w * 0.22, h * 0.52);

        // 사진 2·3처럼 턱 밑·목·가슴 아랫면에 아주 은은하게 도는 따뜻한 진주빛 혈색(Warm Pearl Undertone)
        const warmBelly = ctx.createLinearGradient(w * 0.35, h * 0.62, w * 0.95, h);
        warmBelly.addColorStop(0.0, 'rgba(253, 246, 244, 0.0)');
        warmBelly.addColorStop(0.55, 'rgba(253, 245, 243, 0.28)');
        warmBelly.addColorStop(1.0, 'rgba(250, 247, 246, 0.36)');
        ctx.fillStyle = warmBelly;
        ctx.fillRect(w * 0.25, h * 0.60, w * 0.75, h * 0.40);

        // 눈 앞쪽과 3D 미소 입매 홈을 따라 들어가는 극도로 부드러운 페더링 자연 음영 (alpha 0.18~0.22)
        const eyeSoft = ctx.createRadialGradient(w * 0.785, h * 0.485, 1, w * 0.785, h * 0.485, w * 0.042);
        eyeSoft.addColorStop(0.0, 'rgba(62, 74, 88, 0.18)');
        eyeSoft.addColorStop(1.0, 'rgba(62, 74, 88, 0.0)');
        ctx.fillStyle = eyeSoft;
        ctx.beginPath();
        ctx.ellipse(w * 0.795, h * 0.475, w * 0.045, h * 0.055, -0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.996, h * 0.515);
        ctx.bezierCurveTo(w * 0.92, h * 0.542, w * 0.85, h * 0.535, w * 0.802, h * 0.505);
        ctx.strokeStyle = 'rgba(64, 76, 90, 0.09)';
        ctx.lineWidth = 5.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 68, 82, 0.21)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });

    const glowHex = id === 'galaxy_dolphin' ? '#38bdf8' : (id === 'legend_rainbow_whale' ? '#7dd3fc' : '#bae6fd');
    const skinRoughness = isDolphinSkin
      ? 0.15
      : (id === 'finlessporpoise' ? 0.20 : (id === 'beluga' ? 0.22 : (id === 'orca' ? 0.24 : (isGlow ? 0.26 : 0.30))));
    const skinMetalness = isDolphinSkin ? 0.05 : (id === 'finlessporpoise' ? 0.03 : 0.04);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f9fbfd'),
      map: tex,
      emissive: new THREE.Color(glowHex).multiplyScalar(isGlow ? 0.14 : 0.02),
      roughness: skinRoughness,
      metalness: skinMetalness
    });
    if ('skinning' in mat) mat.skinning = true;
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 고래·돌고래 지느러미(가슴·등·꼬리) 전용 자연스러운 투톤 그라데이션 & 흰띠 재질!
  _getCetaceanAppendageMat(spec, part = 'fin') {
    const key = `cet_app_v675|${spec.id}|${part}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;
    const isGlow = id === 'galaxy_dolphin' || id === 'legend_rainbow_whale';
    const isDolphinSkin = id === 'indo_dolphin' || id === 'commondolphin' || id === 'pink_sakura_dolphin' || id === 'galaxy_dolphin';
    const isSoftGradAppendage = isDolphinSkin || id === 'finlessporpoise' || id === 'beluga';

    if (isSoftGradAppendage) {
      const gradPalettes = {
        indo_dolphin: part === 'flipper' ? ['#7c8998', '#5e6b7a', '#4e5a68'] : ['#657282', '#566372', '#495564'],
        commondolphin: ['#2c4463', '#20344e', '#17273c'],
        pink_sakura_dolphin: part === 'flipper' ? ['#eaa0ba', '#df85a5', '#d17395'] : ['#e28fae', '#d77b9d', '#c96c8e'],
        galaxy_dolphin: ['#24497e', '#193564', '#102245'],
        finlessporpoise: ['#edf3f8', '#e3ebf2', '#d7e2ec'],
        beluga: ['#f5faff', '#ebf4fc', '#e1eef9']
      };
      const stops = gradPalettes[id] || ['#657282', '#566372', '#495564'];
      const tex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h * 0.35);
        g.addColorStop(0.0, stops[0]);
        g.addColorStop(0.55, stops[1]);
        g.addColorStop(1.0, stops[2]);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f9fbfd'),
        map: tex,
        emissive: new THREE.Color(isGlow ? '#38bdf8' : stops[1]).multiplyScalar(isGlow ? 0.14 : 0.02),
        roughness: isDolphinSkin ? 0.16 : 0.20,
        metalness: isDolphinSkin ? 0.05 : 0.03,
        side: THREE.DoubleSide
      });
      if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
        window.Game.applyMarineBioShader(mat, 'sleek');
      }
      this._skinMatCache.set(key, mat);
      return mat;
    }

    if (part === 'flipper' && (id === 'humpback' || id === 'minkewhale' || id === 'legend_rainbow_whale')) {
      const tex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
        if (id === 'minkewhale') {
          // 밍크고래의 상징: 가슴지느러미 중앙의 선명한 순백색 가로 밴드!
          ctx.fillStyle = '#24384f';
          ctx.fillRect(0, 0, w, h);
          const band = ctx.createLinearGradient(w * 0.20, 0, w * 0.72, 0);
          band.addColorStop(0, 'rgba(255,255,255,0)');
          band.addColorStop(0.22, '#f8fbff');
          band.addColorStop(0.78, '#f8fbff');
          band.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = band;
          ctx.fillRect(w * 0.18, 0, w * 0.58, h);
        } else if (id === 'legend_rainbow_whale') {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#7dd3fc');
          g.addColorStop(0.55, '#f5d0fe');
          g.addColorStop(1, '#fffdf7');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        } else {
          // 혹등고래의 상징: 앞전 돌기(Tubercles)와 날개 끝을 감싸는 우아한 순백색 가슴지느러미!
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#233b57');
          g.addColorStop(0.28, '#4a6b8c');
          g.addColorStop(0.48, '#e8f2fa');
          g.addColorStop(1, '#ffffff');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      });
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f9fbfd'),
        map: tex,
        emissive: new THREE.Color('#7dd3fc').multiplyScalar(isGlow ? 0.14 : 0.02),
        roughness: 0.28,
        metalness: 0.03,
        side: THREE.DoubleSide
      });
      if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
        window.Game.applyMarineBioShader(mat, 'sleek');
      }
      this._skinMatCache.set(key, mat);
      return mat;
    }

    const hexMap = {
      orca: '#121926',
      humpback: part === 'fluke' ? '#1f354f' : '#1d324b',
      bluewhale: '#315d85',
      minkewhale: '#24384f',
      graywhale: '#455364',
      legend_rainbow_whale: '#7ec8e8',
      spermwhale: '#283444',
      beluga: '#eef6fc',
      finlessporpoise: '#e3ebf2',
      starlight_narwhal: '#39526f',
      indo_dolphin: '#5b6878',
      commondolphin: '#1b2e47',
      pink_sakura_dolphin: '#d87b9c',
      galaxy_dolphin: '#182c54'
    };
    const col = new THREE.Color(hexMap[id] || spec.primary || '#335c81');
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone().multiplyScalar(isGlow ? 0.16 : 0.02),
      roughness: id === 'orca' ? 0.24 : 0.30,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 만타가오리·매가오리·노랑가오리·홍어 전용: 상면(v=0.52..0.98)과 배면(v=0.02..0.48)을 완벽 분리한 512x512 정밀 해부학 스키닝 재질!
  _getRaySkinMat(spec) {
    const key = `ray_v62|${spec.id}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;
    const isAurora = id === 'aurora_emperor_manta';
    const isEagle = id === 'spottedeagle';
    const isManta = id === 'manta' || isAurora;

    const isMobileGPU = Boolean(this.isMobileGPU);
    const texDim = isMobileGPU ? 256 : 512;
    const tex = window.Game.createBakedTexture(texDim, texDim, (ctx) => {
      const w = 512, h = 512;
      if (isMobileGPU) ctx.scale(0.5, 0.5);
      // 참고: flipY=true 이므로 캔버스 상단 절반(y=0..256)이 등면(v=1.0..0.5, y=0이 입/코 앞쪽),
      // 캔버스 하단 절반(y=256..512)이 배면(v=0.5..0.0, y=256이 입/코 앞쪽)!
      const halfH = h * 0.5;

      // 1) 등면(Dorsal: y = 0 .. halfH)
      if (isManta) {
        // 물속 대왕쥐가오리(manta)와 기적 만타가오리(aurora_emperor_manta) 100% 통일:
        // 중후하고 어두운 심해 슬레이트-흑남색 등(#0d1b2a -> #132238 -> #1e334e) + 선명한 순백색 어깨 V자(Chevron) 대칭 패치
        const dg = ctx.createRadialGradient(w * 0.5, halfH * 0.40, 18, w * 0.5, halfH * 0.48, w * 0.52);
        dg.addColorStop(0.0, '#0d1b2a');
        dg.addColorStop(0.62, '#132238');
        dg.addColorStop(1.0, '#1e334e');
        ctx.fillStyle = dg;
        ctx.fillRect(0, 0, w, halfH);

        // 실제 대왕쥐가오리의 트레이드마크인 좌우 대칭 순백색 어깨 V자(Chevron) 패치
        for (const side of [-1, 1]) {
          const pg = ctx.createLinearGradient(w * (0.5 + side * 0.045), halfH * 0.18, w * (0.5 + side * 0.34), halfH * 0.52);
          pg.addColorStop(0.0, 'rgba(248, 250, 252, 0.95)');
          pg.addColorStop(0.58, 'rgba(226, 241, 255, 0.76)');
          pg.addColorStop(1.0, 'rgba(148, 163, 184, 0.0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(w * (0.5 + side * 0.042), halfH * 0.18);
          ctx.bezierCurveTo(w * (0.5 + side * 0.16), halfH * 0.17, w * (0.5 + side * 0.28), halfH * 0.29, w * (0.5 + side * 0.34), halfH * 0.48);
          ctx.bezierCurveTo(w * (0.5 + side * 0.22), halfH * 0.43, w * (0.5 + side * 0.11), halfH * 0.35, w * (0.5 + side * 0.032), halfH * 0.33);
          ctx.closePath();
          ctx.fill();
        }
        // 등 중앙 척추의 은은한 실크 하이라이트
        const spineGlow = ctx.createLinearGradient(w * 0.46, 0, w * 0.54, 0);
        spineGlow.addColorStop(0, 'rgba(255,255,255,0)');
        spineGlow.addColorStop(0.5, 'rgba(148, 184, 218, 0.18)');
        spineGlow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = spineGlow;
        ctx.fillRect(w * 0.46, halfH * 0.14, w * 0.08, halfH * 0.78);
      } else if (isEagle) {
        // 매가오리(Spotted Eagle Ray): 짙은 사파이어 남색 등 + 날개 전역의 선명한 하얀 고리 물방울 무늬!
        ctx.fillStyle = '#152c4f';
        ctx.fillRect(0, 0, w, halfH);
        for (let row = 0; row < 7; row++) {
          const py = halfH * (0.24 + row * 0.095);
          const spanCols = 9 - Math.abs(row - 3);
          for (let col = 0; col < spanCols; col++) {
            const frac = spanCols > 1 ? (col / (spanCols - 1)) - 0.5 : 0;
            const px = w * (0.5 + frac * (0.68 - Math.abs(row - 3) * 0.07));
            const r = 4.2 + ((row + col) % 2) * 1.4;
            ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
            ctx.beginPath();
            ctx.arc(px, py, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // 노랑가오리·참홍어 자연 저서성 상면 그라데이션
        const pri = spec.id === 'stingray' ? '#d48c2e' : '#734b32';
        const sec = spec.id === 'stingray' ? '#fde68a' : '#cfa67e';
        const rg = ctx.createRadialGradient(w * 0.5, halfH * 0.48, 12, w * 0.5, halfH * 0.48, w * 0.46);
        rg.addColorStop(0.0, pri);
        rg.addColorStop(0.74, pri);
        rg.addColorStop(1.0, sec);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, halfH);
        if (spec.id === 'skate') {
          for (let i = 0; i < 26; i++) {
            const sx = w * (0.18 + ((i * 41) % 64) * 0.01);
            const sy = halfH * (0.18 + ((i * 29) % 64) * 0.01);
            ctx.fillStyle = i % 3 === 0 ? 'rgba(250, 237, 205, 0.45)' : 'rgba(45, 26, 16, 0.28)';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.5 + (i % 3) * 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2) 배면(Ventral: y = halfH .. h) — 깨끗한 순백색 진주빛 배면(#f8fafc) & 다크 차콜 날개 뒷전 그라데이션(#182232) & 5쌍 아가미 슬릿!
      const bellyBg = ctx.createRadialGradient(w * 0.5, halfH + halfH * 0.42, 20, w * 0.5, halfH + halfH * 0.48, w * 0.50);
      if (isManta) {
        bellyBg.addColorStop(0.0, '#f8fafc');
        bellyBg.addColorStop(0.68, '#e2f1ff');
        bellyBg.addColorStop(1.0, '#182232');
      } else if (spec.id === 'stingray') {
        bellyBg.addColorStop(0.0, '#fffbeb');
        bellyBg.addColorStop(0.76, '#fef3c7');
        bellyBg.addColorStop(1.0, '#eab308');
      } else {
        bellyBg.addColorStop(0.0, '#ffffff');
        bellyBg.addColorStop(0.72, '#f1f5f9');
        bellyBg.addColorStop(1.0, '#94a3b8');
      }
      ctx.fillStyle = bellyBg;
      ctx.fillRect(0, halfH, w, halfH);

      // 배면 5쌍의 유선형 아가미 슬릿(Ventral Gill Slits)
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.44)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let g = 0; g < 5; g++) {
        const gy = halfH + halfH * (0.24 + g * 0.052);
        const spanW = 0.048 - g * 0.004;
        const innerX = 0.042 - g * 0.003;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(w * (0.5 + side * innerX), gy + 2.5);
          ctx.quadraticCurveTo(w * (0.5 + side * (innerX + spanW * 0.5)), gy - 1.5, w * (0.5 + side * (innerX + spanW)), gy + 1.5);
          ctx.stroke();
        }
      }

      // 가오리류(노랑가오리·참홍어·매가오리) 배면의 앙증맞은 입매
      if (!isManta) {
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.46)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.465, halfH + halfH * 0.18);
        ctx.quadraticCurveTo(w * 0.50, halfH + halfH * 0.205, w * 0.535, halfH + halfH * 0.18);
        ctx.stroke();
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      emissive: new THREE.Color(isManta ? '#102038' : '#1e3a5f'),
      emissiveIntensity: isManta ? 0.08 : 0.04,
      roughness: isManta ? 0.28 : 0.26,
      metalness: 0.06
    });
    if ('skinning' in mat) mat.skinning = true;
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 은갈치·산갈치·장어류 전용: 둥근 잉어 비늘이나 만화 물방울 없이 실제 구아닌 은분 거울 광택(은갈치)과 은빛 비단 호피(산갈치)를 살린 스키닝 재질!
  _getRibbonFishSkinMat(spec) {
    const key = `ribbon_skin_v649|${spec.id}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;

    const isMobileGPU = Boolean(this.isMobileGPU);
    const texW = isMobileGPU ? 256 : 512;
    const texH = isMobileGPU ? 128 : 256;
    const tex = window.Game.createBakedTexture(texW, texH, (ctx) => {
      const w = 512, h = 256;
      if (isMobileGPU) ctx.scale(0.5, 0.5);
      if (id === 'hairtail') {
        // 은갈치(Trichiurus lepturus): 실제 구아닌(Guanine) 은분 코팅 거울 광택! (등마루 청은빛 -> 옆구리 순은 거울광 -> 순백 칼날 배)
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0.00, '#7c93ad');
        bg.addColorStop(0.14, '#bfd0e0');
        bg.addColorStop(0.34, '#f8fbff');
        bg.addColorStop(0.56, '#e2edf7');
        bg.addColorStop(0.78, '#f8fcff');
        bg.addColorStop(1.00, '#cbd9e8');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 은갈치 몸통 세로 근육절(Myomere) 미세 진주빛 결 (구슬/비늘 격자 제로!)
        ctx.strokeStyle = 'rgba(148, 176, 204, 0.20)';
        ctx.lineWidth = 1.2;
        for (let mx = 24; mx < w * 0.78; mx += 9) {
          ctx.beginPath();
          ctx.moveTo(mx, h * 0.12);
          ctx.lineTo(mx - 6, h * 0.50);
          ctx.lineTo(mx, h * 0.88);
          ctx.stroke();
        }

        // 선명하게 가로지르는 은빛 측선(Lateral Line)
        ctx.strokeStyle = 'rgba(100, 130, 162, 0.42)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(w * 0.79, h * 0.44);
        ctx.quadraticCurveTo(w * 0.56, h * 0.56, w * 0.04, h * 0.54);
        ctx.stroke();

        // 칼날처럼 예리한 금속성 아가미 뚜껑(Operculum) & 날렵한 사선 입매!
        ctx.strokeStyle = 'rgba(51, 75, 104, 0.48)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(w * 0.79, h * 0.20);
        ctx.quadraticCurveTo(w * 0.825, h * 0.50, w * 0.78, h * 0.80);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(30, 48, 72, 0.58)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.992, h * 0.54);
        ctx.lineTo(w * 0.865, h * 0.62);
        ctx.stroke();
      } else if (id === 'oarfish') {
        // 산갈치(Regalecus glesne): 거울 진주 은박·청록 홀로그램 피부 + 실제 산갈치 특유의 은청색 안개 결 사선 무늬!
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0.00, '#9fb7d0');
        bg.addColorStop(0.16, '#e2eef9');
        bg.addColorStop(0.42, '#ffffff');
        bg.addColorStop(0.68, '#dff2fb');
        bg.addColorStop(0.86, '#eef6ff');
        bg.addColorStop(1.00, '#f8fafc');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 은은한 진주·청록 홀로그램 광택 밴드
        const holo = ctx.createLinearGradient(0, 0, w, h * 0.6);
        holo.addColorStop(0.0, 'rgba(186, 230, 253, 0.16)');
        holo.addColorStop(0.35, 'rgba(240, 249, 255, 0.24)');
        holo.addColorStop(0.7, 'rgba(165, 243, 252, 0.20)');
        holo.addColorStop(1.0, 'rgba(255, 255, 255, 0.14)');
        ctx.fillStyle = holo;
        ctx.fillRect(0, 0, w, h);

        // 실제 산갈치 옆구리의 섬세한 은청색 안개 결 사선 무늬(Oblique misty waves)
        ctx.lineCap = 'round';
        for (let bx = 26; bx < w * 0.83; bx += 16) {
          const phase = Math.sin(bx * 0.11);
          const yStart = h * (0.14 + (phase * 0.5 + 0.5) * 0.16);
          const gradBar = ctx.createLinearGradient(bx, yStart, bx - 12, yStart + h * 0.34);
          gradBar.addColorStop(0, 'rgba(71, 98, 132, 0.22)');
          gradBar.addColorStop(0.5, 'rgba(100, 134, 170, 0.14)');
          gradBar.addColorStop(1, 'rgba(148, 163, 184, 0.0)');
          ctx.strokeStyle = gradBar;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(bx, yStart);
          ctx.quadraticCurveTo(bx - 4, yStart + h * 0.16, bx - 12, yStart + h * 0.34);
          ctx.stroke();
        }
        // 미세 진주 비늘 결 하이라이트
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1.0;
        for (let lx = 18; lx < w * 0.84; lx += 9) {
          ctx.beginPath();
          ctx.moveTo(lx, h * 0.22);
          ctx.lineTo(lx - 5, h * 0.78);
          ctx.stroke();
        }

        // 섬세한 은빛 아가미 뚜껑과 단정한 턱선
        ctx.strokeStyle = 'rgba(71, 98, 132, 0.42)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(w * 0.845, h * 0.48, h * 0.23, -Math.PI * 0.36, Math.PI * 0.36);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(w * 0.848, h * 0.48, h * 0.215, -Math.PI * 0.32, Math.PI * 0.32);
        ctx.stroke();
      } else {
        // 붕장어·곰치·먹장어 매끈한 자연 표피
        const rawPri = spec.primary || '#7f5539';
        const rawSec = spec.secondary || '#f8fafc';
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0.0, rawPri);
        bg.addColorStop(0.65, rawPri);
        bg.addColorStop(1.0, rawSec);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        if (id === 'congereel') {
          // 붕장어(아나고) 상징: 옆줄을 따라 일렬로 나란히 박힌 하얀 감각공 점무늬!
          ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
          for (let gx = 20; gx < w * 0.82; gx += 12) {
            ctx.beginPath();
            ctx.arc(gx, h * 0.50, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (id === 'morayeel') {
          for (let i = 0; i < 48; i++) {
            const sx = 16 + ((i * 39) % (w - 32));
            const sy = 12 + ((i * 31) % Math.floor(h * 0.82));
            ctx.fillStyle = i % 2 === 0 ? 'rgba(62, 34, 14, 0.42)' : 'rgba(254, 243, 199, 0.45)';
            ctx.beginPath();
            ctx.arc(sx, sy, 3.2 + (i % 3) * 2.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    });

    const isSilverRibbon = id === 'hairtail' || id === 'oarfish';
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      emissive: new THREE.Color(id === 'hairtail' ? '#bae6fd' : (id === 'oarfish' ? '#bae6fd' : '#334155')).multiplyScalar(id === 'oarfish' ? 0.24 : (isSilverRibbon ? 0.08 : 0.02)),
      roughness: id === 'oarfish' ? 0.20 : (id === 'hairtail' ? 0.16 : 0.32),
      metalness: id === 'oarfish' ? 0.15 : (id === 'hairtail' ? 0.50 : 0.05)
    });
    if ('skinning' in mat) mat.skinning = true;
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 은갈치·산갈치·장어 연속 등지느러미 전용 반투명 기조(Fin-ray) 스키닝 재질!
  _getRibbonFinMat(spec) {
    const key = `ribbon_fin_v62|${spec.id}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const id = spec.id;
    const isOar = id === 'oarfish';
    const isHairtail = id === 'hairtail';

    const tex = window.Game.createBakedTexture(256, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      if (isOar) {
        g.addColorStop(0.0, 'rgba(255, 117, 143, 0.78)');
        g.addColorStop(0.45, 'rgba(230, 57, 70, 0.90)');
        g.addColorStop(0.85, 'rgba(185, 28, 60, 0.94)');
        g.addColorStop(1.0, 'rgba(255, 180, 196, 0.85)');
      } else if (isHairtail) {
        g.addColorStop(0.0, 'rgba(241, 248, 255, 0.72)');
        g.addColorStop(0.6, 'rgba(203, 225, 245, 0.88)');
        g.addColorStop(1.0, 'rgba(186, 214, 238, 0.95)');
      } else {
        const baseHex = spec.secondary || spec.primary || '#94a3b8';
        g.addColorStop(0.0, baseHex);
        g.addColorStop(1.0, spec.primary || '#64748b');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 촘촘하고 섬세한 지느러미 기조(Fin rays) 결
      ctx.strokeStyle = isOar ? 'rgba(255, 228, 234, 0.42)' : 'rgba(255, 255, 255, 0.50)';
      ctx.lineWidth = 1.1;
      for (let rx = 3; rx < w - 3; rx += 4) {
        ctx.beginPath();
        ctx.moveTo(rx, 2);
        ctx.lineTo(rx + 2, h - 2);
        ctx.stroke();
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      emissive: new THREE.Color(isOar ? '#e63946' : '#e0f2fe').multiplyScalar(isOar ? 0.18 : 0.06),
      roughness: isOar ? 0.20 : 0.24,
      metalness: isHairtail ? 0.20 : 0.06,
      transparent: true,
      opacity: isOar ? 0.90 : 0.82,
      side: THREE.DoubleSide
    });
    if ('skinning' in mat) mat.skinning = true;
    if (isOar && window.Game && window.Game._bioSwimTimeUniform) {
      // 산갈치 등지느러미 상단 막 3.5파장 비단 진행파 셰이더!
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uOarWaveTime = window.Game._bioSwimTimeUniform;
        shader.vertexShader = 'uniform float uOarWaveTime;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float crestMask = smoothstep(0.46, 0.98, uv.y);
          float silkWave = sin(uv.x * 21.991 - uOarWaveTime * 6.2) * 0.036 * crestMask;
          transformed.x += silkWave;
          transformed.y += cos(uv.x * 21.991 - uOarWaveTime * 6.2) * 0.008 * crestMask;`
        );
      };
      mat.customProgramCacheKey = () => 'oarfish_silk_dorsal_v646';
    } else if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'fin');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 은갈치·산갈치·장어 전용: 툭 튀어나온 곤충 눈 느낌을 원천 제거하고 납작한 뺨 표면에 정확히 밀착시키는 어류 해부학 눈매!
  _addFlushFlatEyes(parent, bodyGeo, targetY, targetZ, scale = 0.65, irisHex = '#e2e8f0') {
    const THREE = window.THREE;
    let surfX = 0.030;
    if (bodyGeo && bodyGeo.attributes && bodyGeo.attributes.position) {
      const pos = bodyGeo.attributes.position;
      let bestDist = Infinity;
      let foundX = 0;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        if (vx <= 0.002) continue;
        const dy = pos.getY(i) - targetY;
        const dz = pos.getZ(i) - targetZ;
        const dSq = dy * dy + dz * dz;
        if (dSq < bestDist) {
          bestDist = dSq;
          foundX = vx;
        }
      }
      if (foundX > 0.004) surfX = foundX;
    }

    const rimMat = this._getMat('#1e293b');
    const irisMat = this._getMat(irisHex, { shininess: 95 });
    const pupilMat = this._getMat('#060c17', { shininess: 145 });
    const glintMat = this._getMat('#ffffff', { glow: true });

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(side * (surfX - 0.001), targetY, targetZ);
      eg.rotation.y = side * 0.08;

      const rim = new THREE.Mesh(this._geos.sphereLow, rimMat);
      rim.scale.set(0.012 * scale, 0.092 * scale, 0.094 * scale);
      eg.add(rim);

      const iris = new THREE.Mesh(this._geos.sphereLow, irisMat);
      iris.scale.set(0.014 * scale, 0.078 * scale, 0.080 * scale);
      iris.position.set(side * 0.0025 * scale, 0, 0.001 * scale);
      eg.add(iris);

      const pupil = new THREE.Mesh(this._geos.sphereLow, pupilMat);
      pupil.scale.set(0.015 * scale, 0.052 * scale, 0.054 * scale);
      pupil.position.set(side * 0.005 * scale, 0, 0.002 * scale);
      eg.add(pupil);

      const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
      glint.scale.set(0.008 * scale, 0.018 * scale, 0.018 * scale);
      glint.position.set(side * 0.009 * scale, 0.016 * scale, 0.014 * scale);
      eg.add(glint);

      parent.add(eg);
    }
  }

  _hexToRgb01(hex) {
    const c = new window.THREE.Color(hex || '#ffffff');
    return [c.r, c.g, c.b];
  }

  // 해파리 우산 갓(Bell) 전용 방사형 꽃잎 결·생체발광 반투명 실크 재질
  _getJellyBellMat(spec) {
    const THREE = window.THREE;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    const key = `jellybell_v671|${spec.id}|${spec.primary}|${spec.secondary}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);

    const isMoon = spec.id === 'moonjelly';
    const isQueen = spec.id === 'phantom_queen_jelly';
    const pCol = this._hexToRgb01(spec.primary || '#ff9ebb');
    const sCol = this._hexToRgb01(spec.secondary || '#fde2e4');

    const W = 256;
    const H = 128;
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      const v = y / (H - 1); // 0(갓 테두리) -> 1(갓 정수리)
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const theta = u * Math.PI * 2;
        const rib = 0.5 + 0.5 * Math.cos(theta * 16);

        let r, g, b, a;
        if (isMoon) {
          // 보름달물해파리: 맑은 유리빛 반투명 우산 + 섬세한 방사형 수관 결
          const rimGlow = Math.pow(1 - v, 2.2) * 0.28 + rib * 0.08 * (1 - v);
          r = Math.min(1, pCol[0] * 0.85 + 0.15 + sCol[0] * rimGlow * 0.35);
          g = Math.min(1, pCol[1] * 0.88 + 0.12 + sCol[1] * rimGlow * 0.25);
          b = Math.min(1, pCol[2] * 0.90 + 0.10 + sCol[2] * rimGlow * 0.35);
          a = 0.46 + Math.pow(1 - v, 1.5) * 0.26 + rib * 0.05;
        } else if (isQueen) {
          // 심해 유령 여왕해파리: 투명감 있는 딥 시안(#0891b2) 정수리에서 눈부신 네온 아쿠아 시안(#67e8f9 ~ #a5f3fc) 연엽 테두리로 흐르는 순수 시안 그라데이션
          const rimFactor = Math.pow(1 - v, 1.20);
          const ribGlow = Math.pow(rib, 2.4) * 0.30;
          const mixCyan = Math.min(1, rimFactor * 0.72 + ribGlow);
          r = 0.031 * (1 - mixCyan) + 0.580 * mixCyan;
          g = 0.569 * (1 - mixCyan) + 0.945 * mixCyan;
          b = 0.698 * (1 - mixCyan) + 0.988 * mixCyan;
          a = 0.62 + Math.pow(rib, 2.0) * 0.20 + Math.pow(1 - v, 1.5) * 0.14;
        } else {
          // 커튼원양해파리: 장미빛 16꽃잎 방사형 무늬 + 진주빛 반투명 돔
          const petal = Math.pow(rib, 1.8) * (0.35 + 0.65 * (1 - v));
          r = pCol[0] * (0.72 + petal * 0.28) + sCol[0] * (1 - petal) * 0.26;
          g = pCol[1] * (0.66 + petal * 0.20) + sCol[1] * (1 - petal) * 0.32;
          b = pCol[2] * (0.72 + petal * 0.24) + sCol[2] * (1 - petal) * 0.26;
          a = 0.62 + petal * 0.20 + Math.pow(v, 1.8) * 0.10;
        }

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      transparent: true,
      opacity: 0.94,
      roughness: 0.16,
      metalness: 0.02,
      emissive: new THREE.Color(isQueen ? '#06b6d4' : spec.primary),
      emissiveIntensity: isQueen ? 0.44 : (isMoon ? 0.20 : 0.28),
      side: THREE.DoubleSide,
      depthWrite: false
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'jelly');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 해파리 프릴 레이스 구완 & 미세 실촉수 전용 쉬폰 베일 재질 (가장자리 레이스 하이라이트 + 끝단 부드러운 페더 페이드)
  _getJellyVeilMat(spec, isFilament = false) {
    const THREE = window.THREE;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    const key = `jellyveil_v671|${spec.id}|${isFilament ? 'fil' : 'oral'}|${spec.primary}|${spec.secondary}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);

    const isMoon = spec.id === 'moonjelly';
    const isQueen = spec.id === 'phantom_queen_jelly';
    const pCol = this._hexToRgb01(spec.primary || '#ff9ebb');
    const sCol = this._hexToRgb01(spec.secondary || '#fde2e4');

    const W = 128;
    const H = 256;
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      const v = y / (H - 1); // 0(아래 끝단) -> 1(갓 아래 시작단)
      const tipFade = Math.pow(Math.min(1, v / 0.16), 0.85);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const edge = Math.abs(u - 0.5) * 2.0; // 0(중심축) -> 1(프릴 가장자리)
        const laceGlow = isFilament ? 0.35 : Math.pow(edge, 1.5);

        let r, g, b, a;
        if (isMoon) {
          r = sCol[0] * 0.42 + pCol[0] * 0.40 + 0.18 * laceGlow;
          g = sCol[1] * 0.42 + pCol[1] * 0.42 + 0.16 * laceGlow;
          b = sCol[2] * 0.48 + pCol[2] * 0.38 + 0.14 * laceGlow;
          a = (isFilament ? 0.52 : (0.38 + laceGlow * 0.34)) * tipFade;
        } else if (isQueen) {
          const lace = Math.min(1, (1 - v) * 0.38 + laceGlow * 0.62);
          r = 0.035 * (1 - lace) + 0.647 * lace;
          g = 0.620 * (1 - lace) + 0.953 * lace;
          b = 0.780 * (1 - lace) + 0.988 * lace;
          a = (isFilament ? 0.76 : (0.50 + laceGlow * 0.38)) * tipFade;
        } else {
          // 커튼원양해파리: 진주빛 쉬폰 중심 + 연분홍 레이스 테두리
          r = sCol[0] * (1 - laceGlow * 0.55) + pCol[0] * (laceGlow * 0.55);
          g = sCol[1] * (1 - laceGlow * 0.62) + pCol[1] * (laceGlow * 0.62);
          b = sCol[2] * (1 - laceGlow * 0.55) + pCol[2] * (laceGlow * 0.55);
          a = (isFilament ? 0.72 : (0.48 + laceGlow * 0.40)) * tipFade;
        }

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      transparent: true,
      opacity: 0.95,
      roughness: 0.18,
      metalness: 0.02,
      emissive: new THREE.Color(isQueen ? '#06b6d4' : (isMoon ? spec.secondary : spec.primary)),
      emissiveIntensity: isQueen ? 0.48 : (isMoon ? 0.22 : 0.26),
      side: THREE.DoubleSide,
      depthWrite: false
    });
    if ('skinning' in mat) mat.skinning = true;
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'jelly');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 통안어 전용 심해 남청색 등 ~ 진주 청회색 옆구리 ~ 은백색 카운터셰이딩 비늘 & 청록 측선 발광점 스킨 재질
  _getBarreleyeSkinMat() {
    const key = 'barreleye_skin_v659';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const tex = window.Game.createBakedTexture(256, 128, (ctx, w, h) => {
      // Canvas Y=0(상단=V=1 등쪽) -> Y=h(하단=V=0 배쪽)
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#0c192c');
      g.addColorStop(0.36, '#1e3557');
      g.addColorStop(0.68, '#4a6fa5');
      g.addColorStop(0.90, '#cbd5e1');
      g.addColorStop(1.00, '#f1f5f9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.14)';
      ctx.lineWidth = 0.85;
      for (let x = 12; x < w - 12; x += 12) {
        for (let y = 16; y < h - 10; y += 11) {
          ctx.beginPath();
          ctx.arc(x + ((y / 11) % 2) * 6, y, 5.2, -Math.PI * 0.38, Math.PI * 0.38);
          ctx.stroke();
        }
      }

      // 옆구리 청록 측선 생체발광 감각점
      for (let p = 0; p < 18; p++) {
        const px = 14 + p * 13.2;
        const py = h * 0.56 + Math.sin(p * 0.45) * 3.5;
        const rg = ctx.createRadialGradient(px, py, 0.2, px, py, 3.2);
        rg.addColorStop(0.0, 'rgba(224, 242, 254, 0.92)');
        rg.addColorStop(0.5, 'rgba(56, 189, 248, 0.52)');
        rg.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 0.18,
      roughness: 0.22,
      metalness: 0.22
    });
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#38bdf8', rimStrength: 0.58, shadowLift: 0.06 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _getBarreleyeRayFinMat() {
    const key = 'barreleye_finray_v655';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const tex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, h, w, 0);
      g.addColorStop(0.0, 'rgba(186, 230, 253, 0.72)');
      g.addColorStop(0.65, 'rgba(224, 242, 254, 0.42)');
      g.addColorStop(1.0, 'rgba(240, 249, 255, 0.14)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
      ctx.lineWidth = 1.1;
      for (let r = 0; r < 15; r++) {
        const ang = (r / 14) * (Math.PI * 0.48);
        ctx.beginPath();
        ctx.moveTo(6, h - 6);
        ctx.lineTo(6 + Math.cos(ang) * 118, h - 6 - Math.sin(ang) * 118);
        ctx.stroke();
      }
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#7dd3fc'),
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.64,
      roughness: 0.14,
      metalness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false
    });
      this._skinMatCache.set(key, mat);
      return mat;
    }

  // =========================================================================
  // 바다거북 4종(푸른·붉은·알비노·장수거북) 차분하고 고급스러운 톤온톤 귀갑·대린·7능선 별점 가죽 재질
  // =========================================================================
  _getSeaTurtleCarapaceMat(spec) {
    const id = (spec && spec.id) || 'greenturtle';
    const key = `seaturtle_carapace_v674|${id}`;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const isLogger = id === 'loggerhead';
    const isAlbino = id === 'albino_sea_turtle';

    // 정돈된 귀갑 시드: 중앙 척추판 5매 + 좌우 늑갑판 8매 + 가장자리 연갑판(좌우 각 6매 + 앞뒤) = 27매
    const seeds = [];
    const vertV = [0.82, 0.66, 0.50, 0.34, 0.18];
    for (let i = 0; i < 5; i++) {
      seeds.push({ u: 0.50, v: vertV[i], wx: 0.86, wy: 1.04, type: 0, phase: i * 1.5 + 0.4 });
    }
    const costV = [0.75, 0.58, 0.41, 0.25];
    const costUOff = [0.21, 0.24, 0.22, 0.17];
    for (let i = 0; i < 4; i++) {
      seeds.push({ u: 0.50 - costUOff[i], v: costV[i], wx: 0.94, wy: 0.96, type: 1, phase: i * 1.9 + 1.1 });
      seeds.push({ u: 0.50 + costUOff[i], v: costV[i], wx: 0.94, wy: 0.96, type: 1, phase: i * 1.9 + 2.3 });
    }
    seeds.push({ u: 0.50, v: 0.955, wx: 1.0, wy: 1.15, type: 2, phase: 0.8 });
    for (let m = 0; m < 6; m++) {
      const frac = m / 5;
      const mv = 0.88 - frac * 0.78;
      const rimSpan = 0.45 * Math.sin(Math.pow(Math.max(0.06, mv), 0.70) * Math.PI * 0.94) + 0.04;
      seeds.push({ u: 0.50 - rimSpan, v: mv, wx: 1.08, wy: 1.08, type: 2, phase: m * 1.1 + 0.5 });
      seeds.push({ u: 0.50 + rimSpan, v: mv, wx: 1.08, wy: 1.08, type: 2, phase: m * 1.1 + 1.7 });
    }
    seeds.push({ u: 0.50, v: 0.045, wx: 1.05, wy: 1.12, type: 2, phase: 3.2 });

    const W = 512;
    const H = 512;
    const data = new Uint8Array(W * H * 4);
    const nSeeds = seeds.length;

    for (let py = 0; py < H; py++) {
      const v = py / (H - 1);
      for (let px = 0; px < W; px++) {
        const u = px / (W - 1);

        const warpU = u + Math.sin(v * 14.0 + u * 6.0) * 0.0032;
        const warpV = v + Math.cos(u * 13.0 - v * 7.0) * 0.0032;

        let d1 = 1e9;
        let d2 = 1e9;
        let bestIdx = 0;
        for (let s = 0; s < nSeeds; s++) {
          const sd = seeds[s];
          const dx = (warpU - sd.u) * sd.wx;
          const dy = (warpV - sd.v) * sd.wy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestIdx = s;
          } else if (dist < d2) {
            d2 = dist;
          }
        }

        const win = seeds[bestIdx];
        const seamGap = d2 - d1;
        // 하얗게 튀지 않는 은은한 톤온톤 갑판 이음선 및 부드러운 음영 홈
        const seamLine = seamGap < 0.011 ? Math.max(0, 1 - seamGap / 0.011) : 0;
        const seamGroove = (seamGap >= 0.009 && seamGap < 0.028) ? Math.sin(((seamGap - 0.009) / 0.019) * Math.PI) * 0.22 : 0;

        // 고주파 방사형 선·촘촘한 나이테 없이 갑판 중심에서 부드럽게 번지는 골든 앰버/밤색 붓터치 그라데이션
        const originU = win.u + (win.u < 0.49 ? 0.018 : (win.u > 0.51 ? -0.018 : 0.0));
        const originV = win.v - 0.020;
        const rdu = u - originU;
        const rdv = v - originV;
        const rad = Math.hypot(rdu, rdv);
        const ang = Math.atan2(rdv, rdu);

        const centerWarmth = Math.exp(-rad * rad * 28.0);
        const softWash = (0.5 + 0.5 * Math.sin(ang * 2.0 + win.phase)) * Math.exp(-rad * 5.2);
        const domeGlow = Math.max(0, 1 - d1 * 3.2);
        const scuteBlend = centerWarmth * 0.68 + softWash * 0.22 + domeGlow * 0.18;

        let r, g, b;
        if (isAlbino) {
          r = 0.985 - scuteBlend * 0.016 + centerWarmth * 0.010;
          g = 0.948 - scuteBlend * 0.042 + centerWarmth * 0.014;
          b = 0.938 - scuteBlend * 0.032 + centerWarmth * 0.012;
          if (seamLine > 0) {
            const sMix = Math.pow(seamLine, 0.85) * 0.28;
            r = r * (1 - sMix) + 0.996 * sMix;
            g = g * (1 - sMix) + 0.972 * sMix;
            b = b * (1 - sMix) + 0.965 * sMix;
          }
        } else if (isLogger) {
          r = 0.285 + scuteBlend * 0.265 - seamGroove * 0.08;
          g = 0.132 + scuteBlend * 0.158 - seamGroove * 0.05;
          b = 0.068 + scuteBlend * 0.068 - seamGroove * 0.03;
          if (seamLine > 0) {
            const sMix = Math.pow(seamLine, 0.85) * 0.26;
            r = r * (1 - sMix) + 0.545 * sMix;
            g = g * (1 - sMix) + 0.355 * sMix;
            b = b * (1 - sMix) + 0.215 * sMix;
          }
        } else {
          // 푸른바다거북: 짙은 올리브 에스프레소 바탕 + 갑판 중앙 소프트 골든 앰버 광택 + 차분한 웜 브라운 경계
          const oliveTint = win.type === 1 ? 0.022 : 0.0;
          r = 0.185 + scuteBlend * 0.275 - seamGroove * 0.07;
          g = 0.158 + scuteBlend * 0.215 + oliveTint - seamGroove * 0.06;
          b = 0.088 + scuteBlend * 0.085 - seamGroove * 0.03;
          if (seamLine > 0) {
            const sMix = Math.pow(seamLine, 0.85) * 0.26;
            r = r * (1 - sMix) + 0.465 * sMix;
            g = g * (1 - sMix) + 0.395 * sMix;
            b = b * (1 - sMix) + 0.255 * sMix;
          }
        }

        const idx = (py * W + px) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color(isAlbino ? '#ffe4ec' : '#1e293b'),
      emissiveIntensity: isAlbino ? 0.18 : 0.03,
      roughness: 0.26,
      metalness: 0.06
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _getSeaTurtleScaleSkinMat(spec) {
    const id = (spec && spec.id) || 'greenturtle';
    const key = `seaturtle_scales_v674|${id}`;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const isLogger = id === 'loggerhead';
    const isAlbino = id === 'albino_sea_turtle';

    // 7x7 큼직한 대린(Large Scutes) 격자 + 어깨·아랫면 매끈한 톤온톤 피부 그라데이션 (자잘한 조약돌 모자이크 제거)
    const G = 7;
    const cellX = new Float32Array(G * G);
    const cellY = new Float32Array(G * G);
    const cellTone = new Float32Array(G * G);
    for (let gy = 0; gy < G; gy++) {
      for (let gx = 0; gx < G; gx++) {
        const idx = gy * G + gx;
        const h1 = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
        const h2 = Math.sin(gx * 269.5 + gy * 183.3) * 43758.5453;
        const h3 = Math.sin(gx * 419.2 + gy * 71.9) * 43758.5453;
        const jx = h1 - Math.floor(h1);
        const jy = h2 - Math.floor(h2);
        cellX[idx] = gx + 0.22 + jx * 0.56;
        cellY[idx] = gy + 0.22 + jy * 0.56;
        cellTone[idx] = h3 - Math.floor(h3);
      }
    }

    const W = 512;
    const H = 512;
    const data = new Uint8Array(W * H * 4);

    for (let py = 0; py < H; py++) {
      const v = py / (H - 1);
      const gyF = v * G;
      const gy0 = Math.floor(gyF);
      const svRaw = Math.max(0, Math.min(1, (v - 0.28) / 0.34));
      const svSmooth = svRaw * svRaw * (3 - 2 * svRaw);
      for (let px = 0; px < W; px++) {
        const u = px / (W - 1);
        const gxF = u * G;
        const gx0 = Math.floor(gxF);
        const suRaw = Math.max(0, Math.min(1, (u - 0.18) / 0.24));
        const scaleMask = (suRaw * suRaw * (3 - 2 * suRaw)) * svSmooth;

        let d1 = 1e9;
        let d2 = 1e9;
        let winTone = 0.5;
        for (let dy = -1; dy <= 1; dy++) {
          const cy = Math.max(0, Math.min(G - 1, gy0 + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const cx = Math.max(0, Math.min(G - 1, gx0 + dx));
            const cIdx = cy * G + cx;
            const ddx = gxF - cellX[cIdx];
            const ddy = gyF - cellY[cIdx];
            const dist = Math.sqrt(ddx * ddx + ddy * ddy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
              winTone = cellTone[cIdx];
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }

        const edgeGap = d2 - d1;
        const grout = edgeGap < 0.11 ? Math.pow(1 - edgeGap / 0.11, 0.90) : 0;
        const dome = Math.max(0, 1 - d1 * 1.05) * scaleMask;
        const softSkin = Math.max(
          v < 0.28 ? Math.pow((0.28 - v) / 0.28, 1.15) * 0.42 : 0,
          u < 0.20 ? Math.pow((0.20 - u) / 0.20, 1.20) * 0.32 : 0
        );
        const creamMix = Math.min(0.48, grout * 0.26 * scaleMask + softSkin);

        let sr, sg, sb, cr, cg, cb;
        if (isAlbino) {
          sr = 0.990 - winTone * 0.016 * scaleMask + dome * 0.008;
          sg = 0.952 - winTone * 0.028 * scaleMask + dome * 0.010;
          sb = 0.960 - winTone * 0.022 * scaleMask + dome * 0.008;
          cr = 0.995; cg = 0.915; cb = 0.932;
        } else if (isLogger) {
          sr = 0.365 + (winTone - 0.5) * 0.065 * scaleMask + dome * 0.038;
          sg = 0.195 + (winTone - 0.5) * 0.038 * scaleMask + dome * 0.024;
          sb = 0.115 + (winTone - 0.5) * 0.022 * scaleMask + dome * 0.014;
          cr = 0.645; cg = 0.475; cb = 0.335;
        } else {
          // 푸른바다거북: 차분한 올리브 에스프레소 대린 + 은은한 웜 베이지-브라운 피부 결
          sr = 0.235 + (winTone - 0.5) * 0.058 * scaleMask + dome * 0.036;
          sg = 0.198 + (winTone - 0.5) * 0.048 * scaleMask + dome * 0.030;
          sb = 0.132 + (winTone - 0.5) * 0.030 * scaleMask + dome * 0.018;
          cr = 0.585; cg = 0.515; cb = 0.385;
        }

        const r = sr * (1 - creamMix) + cr * creamMix;
        const g = sg * (1 - creamMix) + cg * creamMix;
        const b = sb * (1 - creamMix) + cb * creamMix;

        const pIdx = (py * W + px) * 4;
        data[pIdx] = Math.max(0, Math.min(255, Math.round(r * 255)));
        data[pIdx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        data[pIdx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        data[pIdx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color(isAlbino ? '#ffe4ec' : '#1c1917'),
      emissiveIntensity: isAlbino ? 0.16 : 0.02,
      roughness: 0.34,
      metalness: 0.05
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _getSeaTurtlePlastronMat(spec) {
    const id = (spec && spec.id) || 'greenturtle';
    const key = `seaturtle_plastron_v671|${id}`;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const isAlbino = id === 'albino_sea_turtle';

    const tex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.06, w * 0.5, h * 0.5, w * 0.54);
      if (isAlbino) {
        g.addColorStop(0.0, '#fffdf9');
        g.addColorStop(0.75, '#fdf2f6');
        g.addColorStop(1.0, '#f8dce6');
      } else {
        g.addColorStop(0.0, '#f5ebd0');
        g.addColorStop(0.72, '#eadab3');
        g.addColorStop(1.0, '#d2bc8e');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 좌우 대칭 배갑판 중앙선 및 가로 이음선
      ctx.strokeStyle = isAlbino ? 'rgba(226, 168, 188, 0.30)' : 'rgba(138, 108, 68, 0.28)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.06);
      ctx.lineTo(w * 0.5, h * 0.94);
      ctx.stroke();

      [0.22, 0.42, 0.62, 0.80].forEach((vf) => {
        ctx.beginPath();
        ctx.moveTo(w * 0.14, h * vf);
        ctx.quadraticCurveTo(w * 0.5, h * (vf + 0.03), w * 0.86, h * vf);
        ctx.stroke();
      });
    });

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color(isAlbino ? '#ffe4ec' : '#292524'),
      emissiveIntensity: isAlbino ? 0.14 : 0.02,
      roughness: 0.38,
      metalness: 0.04
    });
    this._skinMatCache.set(key, mat);
    return mat;
  }

  _getLeatherbackSkinMat(part = 'carapace') {
    const key = `leatherback_skin_v671|${part}`;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;

    // 사진 2 장수거북 완벽 고증: 차콜 슬레이트 흑청회색 매트 가죽 + 7줄 은백색 종주 능선 크레스트 + 수백 개의 유백색·연회분홍 별가루 반점!
    const tex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (part === 'plastron') {
        bg.addColorStop(0.0, '#36414d');
        bg.addColorStop(0.5, '#475566');
        bg.addColorStop(1.0, '#2c3642');
      } else {
        bg.addColorStop(0.0, '#1b232c');
        bg.addColorStop(0.45, '#232e3a');
        bg.addColorStop(1.0, '#182028');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 미세한 매트 가죽 구름 질감
      for (let c = 0; c < 18; c++) {
        const cx = ((c * 137 + 29) % w);
        const cy = ((c * 97 + 53) % h);
        const cr = 36 + (c % 4) * 18;
        const cg = ctx.createRadialGradient(cx, cy, 3, cx, cy, cr);
        cg.addColorStop(0.0, 'rgba(58, 74, 90, 0.18)');
        cg.addColorStop(1.0, 'rgba(24, 32, 40, 0.0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, w, h);
      }

      if (part === 'carapace') {
        // 7줄 종주 산맥 능선 마루(relX = 0, ±0.31, ±0.62, ±0.90 -> u = 0.5 + 0.48 * relX) 은백색·회청색 가죽 하이라이트!
        const ridgeRelX = [0, -0.31, 0.31, -0.62, 0.62, -0.90, 0.90];
        ridgeRelX.forEach((rx, rIdx) => {
          const ux = w * (0.5 + 0.48 * rx);
          const halfSpan = rIdx === 0 ? 11.5 : 9.5;
          const rg = ctx.createLinearGradient(ux - halfSpan, 0, ux + halfSpan, 0);
          rg.addColorStop(0.0, 'rgba(148, 163, 184, 0.0)');
          rg.addColorStop(0.32, 'rgba(176, 190, 206, 0.36)');
          rg.addColorStop(0.50, 'rgba(226, 234, 242, 0.78)');
          rg.addColorStop(0.68, 'rgba(176, 190, 206, 0.36)');
          rg.addColorStop(1.0, 'rgba(148, 163, 184, 0.0)');
          ctx.fillStyle = rg;
          ctx.fillRect(ux - halfSpan, 0, halfSpan * 2, h);

          // 능선 마루 결절(Tubercles) 질감
          for (let k = 0; k < 42; k++) {
            const ky = ((k + 0.5) / 42) * h;
            const jitX = Math.sin(k * 1.9 + rIdx) * 1.6;
            ctx.fillStyle = (k % 2 === 0) ? 'rgba(238, 244, 250, 0.52)' : 'rgba(30, 40, 50, 0.30)';
            ctx.beginPath();
            ctx.ellipse(ux + jitX, ky, 3.2, 4.8, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      // 사진 2 특유의 수백 개 유백색·연회분홍색 불규칙 별가루 반점(Soft White-Pinkish Speckles)
      const speckleCount = part === 'plastron' ? 280 : 420;
      for (let s = 0; s < speckleCount; s++) {
        const h1 = Math.sin(s * 91.7 + 13.1) * 43758.5453;
        const h2 = Math.sin(s * 157.3 + 47.9) * 43758.5453;
        const h3 = Math.sin(s * 233.1 + 7.7) * 43758.5453;
        const sx = (h1 - Math.floor(h1)) * w;
        const sy = (h2 - Math.floor(h2)) * h;
        const szRand = h3 - Math.floor(h3);
        const rad = szRand > 0.84 ? (3.6 + (s % 4) * 1.1) : (1.3 + szRand * 2.1);
        const isPinkish = (s % 5 === 0);
        const alpha = szRand > 0.80 ? 0.68 : (0.36 + szRand * 0.34);

        const sg = ctx.createRadialGradient(sx, sy, rad * 0.15, sx, sy, rad);
        if (isPinkish) {
          sg.addColorStop(0.0, `rgba(244, 224, 232, ${alpha.toFixed(2)})`);
          sg.addColorStop(0.6, `rgba(218, 198, 208, ${(alpha * 0.48).toFixed(2)})`);
          sg.addColorStop(1.0, 'rgba(180, 165, 175, 0.0)');
        } else {
          sg.addColorStop(0.0, `rgba(230, 238, 246, ${alpha.toFixed(2)})`);
          sg.addColorStop(0.6, `rgba(186, 200, 214, ${(alpha * 0.48).toFixed(2)})`);
          sg.addColorStop(1.0, 'rgba(148, 163, 184, 0.0)');
        }
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((s * 0.73) % Math.PI);
        ctx.scale(1.22, 0.82);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#1e293b'),
      emissiveIntensity: 0.03,
      roughness: 0.42,
      metalness: 0.07
    });
    if (window.Game && typeof window.Game.applyMarineBioShader === 'function') {
      window.Game.applyMarineBioShader(mat, 'sleek');
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 실러캔스 전용 1024x512 프러시안 스틸 인디고 코스모이드 갑주 비늘 & 코모로 실러캔스 불규칙 산호/지의류 은청백 반점 + 밝은 전용 발광 맵(emissiveTex) 빌더
  _drawCoelacanthArmorAndBlotches(ctx, x0, wSpan, h, rosetteCount = 68, includeTailRays = true, isEmissivePass = false) {
    const scaleFactor = h / 256;
    if (isEmissivePass) {
      // 전용 발광 보조 맵: 어두운 검정이 아닌 중간 밝기 아쿠아 슬레이트(#6b93b8) 바탕으로 유영·화답 시 전신이 영롱하게 발광!
      const eg = ctx.createLinearGradient(0, 0, 0, h);
      eg.addColorStop(0.00, '#5d84aa');
      eg.addColorStop(0.45, '#6b93b8');
      eg.addColorStop(0.75, '#749dc2');
      eg.addColorStop(1.00, '#5f87ad');
      ctx.fillStyle = eg;
      ctx.fillRect(x0, 0, wSpan, h);
    } else {
      // 알베도 바탕: 깊은 프러시안 스틸 인디고 -> 코발트 슬레이트 -> 스틸 블루
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#162c48');
      g.addColorStop(0.30, '#1f3c62');
      g.addColorStop(0.62, '#274973');
      g.addColorStop(1.00, '#1d3654');
      ctx.fillStyle = g;
      ctx.fillRect(x0, 0, wSpan, h);

      // 심해 암반 구름 명암
      for (let cIdx = 0; cIdx < 8; cIdx++) {
        const cx = x0 + ((cIdx * 139 + 53) % Math.max(32, wSpan));
        const cy = 20 * scaleFactor + ((cIdx * 83 + 29) % Math.max(32, h - 40 * scaleFactor));
        const cr = (56 + (cIdx % 3) * 26) * scaleFactor;
        const cg = ctx.createRadialGradient(cx, cy, 4 * scaleFactor, cx, cy, cr);
        cg.addColorStop(0.0, 'rgba(64, 112, 162, 0.20)');
        cg.addColorStop(0.55, 'rgba(42, 78, 118, 0.09)');
        cg.addColorStop(1.0, 'rgba(22, 44, 72, 0.0)');
        ctx.fillStyle = cg;
        ctx.fillRect(x0, 0, wSpan, h);
      }
    }

    // 1) 엇갈린 기와 배열의 입체 다이아몬드-부채 코스모이드 갑주 비늘(Cosmoid Scales)
    const stepX = 14.5 * scaleFactor;
    const stepY = 11.2 * scaleFactor;
    const rows = Math.ceil(h / stepY) + 1;
    const headStartX = x0 + wSpan * (includeTailRays ? 0.73 : 0.92);
    const tailFadeX = includeTailRays ? (x0 + wSpan * 0.20) : x0;

    for (let row = 0; row < rows; row++) {
      const py = 4 * scaleFactor + row * stepY;
      const xOff = (row % 2) * (stepX * 0.5);
      const cols = Math.ceil(wSpan / stepX) + 1;
      for (let col = 0; col <= cols; col++) {
        const px = x0 + xOff + col * stepX;
        if (px < tailFadeX * 0.65 || px > headStartX) continue;
        const scR = 6.8 * scaleFactor;

        if (!isEmissivePass) {
          // 비늘 안쪽 미세 입체 음영
          const sg = ctx.createLinearGradient(px + scR * 0.5, py, px - scR * 0.9, py);
          sg.addColorStop(0.0, 'rgba(12, 25, 44, 0.18)');
          sg.addColorStop(0.65, 'rgba(48, 86, 128, 0.08)');
          sg.addColorStop(1.0, 'rgba(148, 196, 238, 0.10)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(px, py, scR, Math.PI * 0.58, Math.PI * 1.42);
          ctx.quadraticCurveTo(px + scR * 0.45, py, px + Math.cos(Math.PI * 0.58) * scR, py + Math.sin(Math.PI * 0.58) * scR);
          ctx.fill();

          // 비늘 경계 깊은 남색 그림자
          ctx.strokeStyle = 'rgba(7, 15, 28, 0.28)';
          ctx.lineWidth = 1.15 * scaleFactor;
          ctx.beginPath();
          ctx.arc(px, py, scR, Math.PI * 0.60, Math.PI * 1.40);
          ctx.stroke();
        }

        // 뒷모서리 은청색 미세 광택 림
        ctx.strokeStyle = isEmissivePass ? 'rgba(186, 230, 253, 0.26)' : 'rgba(165, 208, 245, 0.15)';
        ctx.lineWidth = 0.85 * scaleFactor;
        ctx.beginPath();
        ctx.arc(px - 0.7 * scaleFactor, py, scR * 0.92, Math.PI * 0.66, Math.PI * 1.34);
        ctx.stroke();
      }
    }

    // 2) 머리·아가미 구간(우측 u > 0.72): 거친 고생대 두개골 골판 질감 & 아가미 덮개판(Operculum) 윤곽선 및 입매 음영
    if (includeTailRays) {
      const opX = x0 + wSpan * 0.765;
      ctx.strokeStyle = isEmissivePass ? 'rgba(210, 242, 255, 0.42)' : 'rgba(9, 19, 35, 0.52)';
      ctx.lineWidth = 2.4 * scaleFactor;
      ctx.beginPath();
      ctx.moveTo(opX, h * 0.20);
      ctx.bezierCurveTo(opX - 18 * scaleFactor, h * 0.46, opX - 14 * scaleFactor, h * 0.68, opX + 8 * scaleFactor, h * 0.84);
      ctx.stroke();

      ctx.strokeStyle = isEmissivePass ? 'rgba(232, 248, 255, 0.55)' : 'rgba(165, 208, 245, 0.24)';
      ctx.lineWidth = 1.2 * scaleFactor;
      ctx.beginPath();
      ctx.moveTo(opX - 2.2 * scaleFactor, h * 0.21);
      ctx.bezierCurveTo(opX - 20 * scaleFactor, h * 0.46, opX - 16 * scaleFactor, h * 0.68, opX + 6 * scaleFactor, h * 0.83);
      ctx.stroke();

      // 다물어진 고대어 입매 라인 음영(u = 0.84 ~ 0.995, y ≈ 0.54h)
      if (!isEmissivePass) {
        ctx.strokeStyle = 'rgba(6, 14, 26, 0.62)';
        ctx.lineWidth = 2.2 * scaleFactor;
        ctx.beginPath();
        ctx.moveTo(x0 + wSpan * 0.995, h * 0.545);
        ctx.quadraticCurveTo(x0 + wSpan * 0.91, h * 0.565, x0 + wSpan * 0.835, h * 0.535);
        ctx.stroke();

        // 두개골 골판 미세 거친 결
        for (let b = 0; b < 28; b++) {
          const bx = headStartX + ((b * 43 + 11) % Math.max(16, Math.floor(wSpan - (headStartX - x0) - 8)));
          const by = 14 * scaleFactor + ((b * 61 + 17) % Math.floor(h - 28 * scaleFactor));
          ctx.strokeStyle = (b % 2 === 0) ? 'rgba(12, 24, 42, 0.24)' : 'rgba(148, 192, 232, 0.10)';
          ctx.lineWidth = 0.9 * scaleFactor;
          ctx.beginPath();
          ctx.moveTo(bx - 5 * scaleFactor, by);
          ctx.quadraticCurveTo(bx, by - 3 * scaleFactor, bx + 6 * scaleFactor, by + 1.5 * scaleFactor);
          ctx.stroke();
        }
      }
    }

    // 3) 실제 코모로 실러캔스 특유의 불규칙 산호/지의류 은청백 로제트 반점(68개) + 바탕 침식 홈
    const minBlotchX = includeTailRays ? Math.floor(wSpan * 0.14) : Math.floor(4 * scaleFactor);
    const maxBlotchSpan = Math.max(20, wSpan - minBlotchX - Math.floor(12 * scaleFactor));
    for (let s = 0; s < rosetteCount; s++) {
      const h1 = Math.sin(s * 127.1 + 19.7) * 43758.5453;
      const h2 = Math.sin(s * 269.5 + 41.3) * 43758.5453;
      const rx01 = h1 - Math.floor(h1);
      const ry01 = h2 - Math.floor(h2);
      const cx = x0 + minBlotchX + rx01 * maxBlotchSpan;
      const cy = 12 * scaleFactor + ry01 * (h - 24 * scaleFactor);

      const isLarge = (s % 3 !== 2);
      const lobeCnt = 4 + (s % 4); // 4~7개 비대칭 다각형·타원 로브 군집
      const baseSc = (isLarge ? (1.02 + (s % 4) * 0.16) : (0.68 + (s % 3) * 0.12)) * scaleFactor;

      for (let m = 0; m < lobeCnt; m++) {
        const ang = s * 1.73 + m * (Math.PI * 2 / lobeCnt) + Math.sin(s + m * 2.1) * 0.42;
        const dist = (m === 0 ? 0 : (2.6 + ((s + m * 3) % 4) * 1.45)) * baseSc;
        const ox = cx + Math.cos(ang) * dist * 1.28;
        const oy = cy + Math.sin(ang) * dist * 0.86;
        const rx = (3.4 + ((s * 3 + m * 5) % 5) * 1.15) * baseSc;
        const ry = (2.1 + ((s * 2 + m * 7) % 4) * 0.92) * baseSc;
        const rot = (s * 0.61 + m * 1.13) % Math.PI;

        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(rot);
        ctx.scale(1.0, ry / Math.max(0.5, rx));
        const rg = ctx.createRadialGradient(0, 0, rx * 0.22, 0, 0, rx);
        if (isEmissivePass) {
          rg.addColorStop(0.00, 'rgba(240, 252, 255, 0.98)');
          rg.addColorStop(0.62, 'rgba(224, 246, 255, 0.92)');
          rg.addColorStop(0.86, 'rgba(165, 216, 248, 0.45)');
          rg.addColorStop(1.00, 'rgba(107, 147, 184, 0.0)');
        } else {
          const coreA = isLarge ? 0.85 : 0.78;
          rg.addColorStop(0.00, `rgba(220, 238, 252, ${coreA})`);
          rg.addColorStop(0.58, `rgba(192, 220, 245, ${(coreA * 0.88).toFixed(2)})`);
          rg.addColorStop(0.84, 'rgba(130, 175, 218, 0.32)');
          rg.addColorStop(1.00, 'rgba(72, 114, 158, 0.0)');
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 큰 반점 내부에 바탕 남청색 작은 침식 홈 조각 1~2개를 덧칠해 찢어진 자연 지의류 얼룩 질감 완성!
      if (isLarge) {
        const notchCnt = 1 + (s % 2);
        for (let n = 0; n < notchCnt; n++) {
          const nAng = s * 2.3 + n * 2.8;
          const nx = cx + Math.cos(nAng) * 1.8 * baseSc;
          const ny = cy + Math.sin(nAng) * 1.3 * baseSc;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate((s + n) * 0.9);
          ctx.fillStyle = isEmissivePass ? '#6b93b8' : '#1e395d';
          ctx.beginPath();
          ctx.ellipse(0, 0, 1.9 * baseSc, 1.15 * baseSc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 4) 작은 은백색 암석 파편 점(95개) 산포
    const shardCount = includeTailRays ? 95 : 32;
    for (let p = 0; p < shardCount; p++) {
      const h1 = Math.sin(p * 311.7 + 73.1) * 43758.5453;
      const h2 = Math.sin(p * 183.3 + 29.9) * 43758.5453;
      const sx = x0 + (minBlotchX * 0.65) + (h1 - Math.floor(h1)) * (wSpan - minBlotchX * 0.72);
      const sy = 8 * scaleFactor + (h2 - Math.floor(h2)) * (h - 16 * scaleFactor);
      const sr = (1.3 + (p % 3) * 0.75) * scaleFactor;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((p * 1.17) % Math.PI);
      ctx.fillStyle = isEmissivePass
        ? 'rgba(232, 248, 255, 0.94)'
        : `rgba(212, 234, 250, ${(0.68 + (p % 3) * 0.08).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, sr * 1.35, sr * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5) 일체형 3엽 꼬리지느러미 후단(좌측 u < 0.24): 28가닥 입체 방사형 부채살 기조 & 은청색 미세 림
    if (includeTailRays) {
      const tailEndX = x0 + Math.floor(wSpan * 0.24);
      if (!isEmissivePass) {
        const tg = ctx.createLinearGradient(tailEndX, 0, x0, 0);
        tg.addColorStop(0.00, 'rgba(25, 48, 76, 0.0)');
        tg.addColorStop(0.55, 'rgba(20, 42, 68, 0.44)');
        tg.addColorStop(0.92, 'rgba(38, 74, 114, 0.62)');
        tg.addColorStop(1.00, 'rgba(148, 198, 238, 0.52)');
        ctx.fillStyle = tg;
        ctx.fillRect(x0, 0, tailEndX - x0, h);
      }

      for (let r = 0; r < 28; r++) {
        const ty = (r + 0.5) / 28;
        const yRoot = h * 0.5 + (ty - 0.5) * h * 0.54;
        const yTip = ty * h;
        if (isEmissivePass) {
          ctx.strokeStyle = 'rgba(232, 248, 255, 0.88)';
          ctx.lineWidth = 1.5 * scaleFactor;
        } else {
          ctx.strokeStyle = r % 2 === 0 ? 'rgba(156, 204, 242, 0.36)' : 'rgba(10, 22, 38, 0.34)';
          ctx.lineWidth = (r % 2 === 0 ? 1.45 : 1.15) * scaleFactor;
        }
        ctx.beginPath();
        ctx.moveTo(tailEndX, yRoot);
        ctx.quadraticCurveTo((x0 + tailEndX) * 0.46, (yRoot + yTip) * 0.5, x0 + 2 * scaleFactor, yTip);
        ctx.stroke();
      }
    }
  }

  _getCoelacanthSkinMat() {
    const key = 'coelacanth_skin_v673';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const tex = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
      this._drawCoelacanthArmorAndBlotches(ctx, 0, w, h, 68, true, false);
    });
    const emissiveTex = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
      this._drawCoelacanthArmorAndBlotches(ctx, 0, w, h, 68, true, true);
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color('#25507a'),
      emissiveIntensity: 0.16,
      roughness: 0.40,
      metalness: 0.16
    });
    mat.skinning = true;
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#7dd3fc', rimStrength: 0.42, shadowLift: 0.14 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 실러캔스 육질 엽상 지느러미 & 제1등지느러미 전용 고해상도 재질 (비늘·은청백 반점 자루 + 26가닥 방사형 부채살 기조 + 전용 발광 보조 맵!)
  _getCoelacanthLobeMat() {
    const key = 'coelacanth_lobe_v673';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;

    const drawLobePass = (ctx, w, h, isEmissivePass) => {
      if (isEmissivePass) {
        const eg = ctx.createLinearGradient(0, 0, w, 0);
        eg.addColorStop(0.00, '#648cb2');
        eg.addColorStop(0.55, '#729bc0');
        eg.addColorStop(1.00, '#8ec2e6');
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, w, h);
      } else {
        const bg = ctx.createLinearGradient(0, 0, w, 0);
        bg.addColorStop(0.00, '#1c3556');
        bg.addColorStop(0.42, '#234268');
        bg.addColorStop(0.78, '#284d78');
        bg.addColorStop(1.00, '#366494');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      // 좌측 육질 자루(0 ~ 0.46w) 비늘 결 & 불규칙 은청백 반점
      const stalkW = Math.floor(w * 0.46);
      this._drawCoelacanthArmorAndBlotches(ctx, 0, stalkW, h, 22, false, isEmissivePass);

      // 자루에서 부채꼴 지느러미 막으로 이어지는 심리스 그라데이션 & 26가닥 입체 방사형 기조 결
      const rayStartX = Math.floor(w * 0.36);
      if (!isEmissivePass) {
        const fg = ctx.createLinearGradient(rayStartX, 0, w, 0);
        fg.addColorStop(0.00, 'rgba(30, 56, 88, 0.0)');
        fg.addColorStop(0.38, 'rgba(34, 64, 98, 0.72)');
        fg.addColorStop(0.88, 'rgba(46, 84, 126, 0.86)');
        fg.addColorStop(1.00, 'rgba(156, 206, 245, 0.72)');
        ctx.fillStyle = fg;
        ctx.fillRect(rayStartX, 0, w - rayStartX, h);
      } else {
        const fgE = ctx.createLinearGradient(rayStartX, 0, w, 0);
        fgE.addColorStop(0.00, 'rgba(107, 147, 184, 0.0)');
        fgE.addColorStop(0.45, 'rgba(107, 147, 184, 0.78)');
        fgE.addColorStop(1.00, 'rgba(186, 230, 253, 0.86)');
        ctx.fillStyle = fgE;
        ctx.fillRect(rayStartX, 0, w - rayStartX, h);
      }

      for (let r = 0; r < 26; r++) {
        const ty = (r + 0.5) / 26;
        const y0 = h * 0.5 + (ty - 0.5) * h * 0.54;
        const y1 = ty * h;
        if (isEmissivePass) {
          ctx.strokeStyle = 'rgba(232, 248, 255, 0.90)';
          ctx.lineWidth = 1.4;
        } else {
          ctx.strokeStyle = r % 2 === 0 ? 'rgba(156, 204, 242, 0.36)' : 'rgba(12, 24, 42, 0.32)';
          ctx.lineWidth = r % 2 === 0 ? 1.4 : 1.1;
        }
        ctx.beginPath();
        ctx.moveTo(rayStartX + 4, y0);
        ctx.quadraticCurveTo((rayStartX + w) * 0.54, (y0 + y1) * 0.5, w - 2, y1);
        ctx.stroke();
      }
    };

    const tex = window.Game.createBakedTexture(512, 256, (ctx, w, h) => {
      drawLobePass(ctx, w, h, false);
    });
    const emissiveTex = window.Game.createBakedTexture(512, 256, (ctx, w, h) => {
      drawLobePass(ctx, w, h, true);
    });

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color('#25507a'),
      emissiveIntensity: 0.16,
      roughness: 0.40,
      metalness: 0.15,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#7dd3fc', rimStrength: 0.42, shadowLift: 0.14 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 바다천사 클리오네 전용 맑고 영롱한 반투명 아이스-젤리 외피·날개 재질 (순수 DataTexture · 뒷면 중첩 탁함 없는 FrontSide · 하위 16% 주홍·다홍 꼬리)
  _getClioneSkinMat(isWing = false) {
    const key = isWing ? 'clione_wing_v664' : 'clione_body_v664';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;

    const w = 128;
    const h = 256;
    const data = new Uint8Array(w * h * 4);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let iy = 0; iy < h; iy++) {
      // DataTexture iy=0 -> UV v=0(꼬리 끝단), iy=h-1 -> UV v=1(머리 정수리)
      const v = iy / (h - 1);
      let r = 216, g = 238, b = 255, a = 255;

      if (isWing) {
        // 날개: 맑은 아이스 블루(#bae6fd) -> 아이스 화이트(#e0f2fe)
        const tw = smooth(0.0, 1.0, v);
        r = Math.round(lerp(186, 224, tw));
        g = Math.round(lerp(230, 242, tw));
        b = Math.round(lerp(253, 254, tw));
        a = 255;
      } else if (v >= 0.18) {
        // 상위 82~84%: 깨끗하고 맑은 아이스 시안-크림 블루(#c4e2ff ~ #d8eeff)
        const tb = smooth(0.18, 1.0, v);
        r = Math.round(lerp(196, 216, tb));
        g = Math.round(lerp(226, 238, tb));
        b = 255;
        a = 238;
      } else if (v >= 0.11) {
        // 꼬리 진입부(0.11..0.18): 아이스 시안(#c4e2ff) <- 따뜻한 살구 주홍(#fb923c)
        const tt = smooth(0.11, 0.18, v);
        r = Math.round(lerp(251, 196, tt));
        g = Math.round(lerp(146, 226, tt));
        b = Math.round(lerp(60, 255, tt));
        a = Math.round(lerp(255, 238, tt));
      } else if (v >= 0.05) {
        // 꼬리 하단(0.05..0.11): 선명한 주홍(#f97316 -> #fb923c)
        const tt = smooth(0.05, 0.11, v);
        r = Math.round(lerp(249, 251, tt));
        g = Math.round(lerp(115, 146, tt));
        b = Math.round(lerp(22, 60, tt));
        a = 255;
      } else {
        // 꼬리 맨 끝단(0.00..0.05): 고채도 다홍(#ef4444 -> #f97316)
        const tt = smooth(0.0, 0.05, v);
        r = Math.round(lerp(239, 249, tt));
        g = Math.round(lerp(68, 115, tt));
        b = Math.round(lerp(68, 22, tt));
        a = 255;
      }

      for (let ix = 0; ix < w; ix++) {
        const idx = (iy * w + ix) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }

    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (window.Game && typeof window.Game.setSRGB === 'function') window.Game.setSRGB(tex);
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#bae6fd'),
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.02,
      transparent: true,
      opacity: isWing ? 0.46 : 0.40,
      depthWrite: false,
      side: THREE.FrontSide
    });
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#f0f9ff', rimStrength: 0.95, shadowLift: 0.10 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 초롱아귀 전용 따뜻한 벨벳 코코아·모카 플럼 바탕 + 유백색·민트화이트 별점 주근깨 85개 & 은은한 복숭아 볼 홍조 스킨 재질
  _getAnglerSkinMat() {
    const key = 'angler_skin_v665';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const tex = window.Game.createBakedTexture(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#3d2838');
      g.addColorStop(0.48, '#523648');
      g.addColorStop(1.00, '#462e3f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 포근한 벨벳 모카 성운 음영 패치
      for (let p = 0; p < 22; p++) {
        const px = 20 + ((p * 89 + 31) % (w - 40));
        const py = 16 + ((p * 53 + 19) % (h - 32));
        const pr = 24 + (p % 4) * 12;
        const rg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        rg.addColorStop(0.0, p % 2 === 0 ? 'rgba(110, 74, 96, 0.24)' : 'rgba(42, 26, 38, 0.25)');
        rg.addColorStop(1.0, 'rgba(70, 46, 63, 0.0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 전방 볼살 부위(우측 u ≈ 0.72~0.88, 중앙 v ≈ 0.45~0.58) 은은한 복숭아 로즈 홍조 기운
      const blushG = ctx.createRadialGradient(w * 0.78, h * 0.48, 4, w * 0.78, h * 0.48, 62);
      blushG.addColorStop(0.0, 'rgba(244, 143, 177, 0.28)');
      blushG.addColorStop(0.55, 'rgba(251, 168, 184, 0.12)');
      blushG.addColorStop(1.0, 'rgba(244, 143, 177, 0.0)');
      ctx.fillStyle = blushG;
      ctx.fillRect(w * 0.58, h * 0.18, w * 0.38, h * 0.62);

      // 실제 초롱아귀 상징 포인트: 뺨·턱선·몸통 옆줄을 따라 총총히 박힌 유백색·민트화이트 진주 별점 주근깨 85개
      for (let s = 0; s < 85; s++) {
        const sx = 24 + ((s * 67 + 29) % (w - 44));
        const sy = 18 + ((s * 43 + 17) % (h - 36));
        const r = 1.8 + ((s * 7) % 5) * 0.35; // 1.8 ~ 3.2px 또렷한 진주 점
        const haloG = ctx.createRadialGradient(sx, sy, 0.2, sx, sy, r * 1.85);
        haloG.addColorStop(0.0, s % 3 === 0 ? 'rgba(224, 242, 254, 0.98)' : 'rgba(248, 250, 252, 0.96)');
        haloG.addColorStop(0.52, s % 3 === 0 ? 'rgba(186, 230, 253, 0.58)' : 'rgba(241, 245, 249, 0.52)');
        haloG.addColorStop(1.0, 'rgba(224, 242, 254, 0.0)');
        ctx.fillStyle = haloG;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 1.85, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = s % 3 === 0 ? '#e0f2fe' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#3b2336'),
      emissiveIntensity: 0.28,
      roughness: 0.44,
      metalness: 0.05
    });
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#a5f3fc', rimStrength: 0.54, shadowLift: 0.12 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 초롱아귀 전용 뽀얗고 반투명한 우유빛 진주-크림 베일 & 방사형 부채살 기조 주름 지느러미 재질
  _getAnglerVeilFinMat() {
    const key = 'angler_veil_fin_v665';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const tex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      // Canvas Y=h(UV v=0 뿌리: 은은한 살구 로즈) -> Y=0(UV v=1 끝단: 뽀얀 우유빛 진주 베일)
      const g = ctx.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0.00, 'rgba(225, 185, 190, 0.85)');
      g.addColorStop(0.32, 'rgba(243, 232, 235, 0.88)');
      g.addColorStop(0.76, 'rgba(248, 250, 252, 0.88)');
      g.addColorStop(1.00, 'rgba(255, 253, 250, 0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 촘촘하고 선명한 우유빛 방사형 부채살 기조 주름(20가닥)
      for (let r = 0; r < 20; r++) {
        const tx = (r + 0.5) / 20;
        const x0 = w * 0.5 + (tx - 0.5) * w * 0.36;
        const x1 = tx * w;
        ctx.strokeStyle = r % 2 === 0 ? 'rgba(255, 255, 255, 0.94)' : 'rgba(214, 188, 194, 0.62)';
        ctx.lineWidth = r % 2 === 0 ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.moveTo(x0, h);
        ctx.quadraticCurveTo((x0 + x1) * 0.5, h * 0.44, x1, 4);
        ctx.stroke();
      }
    });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissive: new THREE.Color('#fdf2f8'),
      emissiveIntensity: 0.30,
      roughness: 0.24,
      metalness: 0.03,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(mat, { rimColor: '#ffffff', rimStrength: 0.62, shadowLift: 0.14 });
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 무지개 빗해파리 전용 맑은 빙하 유리막 & 8줄 마이크로 프리즘 섬모 파동 셰이더 재질
  _getCombJellyShaderMat() {
    const key = 'combjelly_rainbow_v659';
    if (!this._skinMatCache) this._skinMatCache = new Map();
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);
    const THREE = window.THREE;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e0f7ff'),
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.22,
      roughness: 0.05,
      metalness: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    mat.userData = mat.userData || {};
    mat.userData.skipBioGlowClone = true;
    if (window.Game && window.Game._bioSwimTimeUniform) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCombTime = window.Game._bioSwimTimeUniform;
        shader.vertexShader = 'varying vec3 vCombLocalPos;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vCombLocalPos = position;'
        );
        shader.fragmentShader = 'uniform float uCombTime;\nvarying vec3 vCombLocalPos;\n' + shader.fragmentShader.replace(
          '#include <tonemapping_fragment>',
          `{
            float ang = atan(vCombLocalPos.x, vCombLocalPos.z);
            float vH = clamp((vCombLocalPos.y + 0.44) / 0.88, 0.0, 1.0);
            float radMask = smoothstep(0.025, 0.12, length(vCombLocalPos.xz)) * smoothstep(0.02, 0.14, vH) * smoothstep(0.99, 0.86, vH);
            float combRow = pow(max(0.0, cos(ang * 8.0)), 26.0) * radMask;
            float ciliaTick = smoothstep(0.18, 0.95, 0.5 + 0.5 * sin(vH * 54.0 - uCombTime * 8.5));
            float wavePhase = vH * 2.35 - uCombTime * 1.95;
            vec3 pastelRainbow = mix(
              vec3(0.68, 0.93, 0.98),
              0.62 + 0.38 * cos(6.28318 * (wavePhase + vec3(0.02, 0.35, 0.68))),
              0.86
            );
            float ndv = abs(dot(normalize(vViewPosition), normalize(normal)));
            float fres = pow(1.0 - ndv, 2.25);
            vec3 glassRim = fres * vec3(0.56, 0.88, 1.0) * 0.65;
            vec3 prismGlow = combRow * (0.35 + 0.65 * ciliaTick) * pastelRainbow * 1.75;
            gl_FragColor.rgb += glassRim + prismGlow;
            gl_FragColor.a = clamp(gl_FragColor.a + fres * 0.28 + combRow * (0.32 + 0.42 * ciliaTick), 0.14, 0.92);
          }
          #include <tonemapping_fragment>`
        );
      };
      mat.customProgramCacheKey = () => key;
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }

  // 문어·주꾸미·뻘낙지·수정문어·덤보문어·흡혈오징어 전용 고해상도 두족류 피부·빨판·벨벳 재질
  _getOctopusSkinMat(spec) {
    const THREE = window.THREE;
    if (!this._skinMatCache) this._skinMatCache = new Map();
    const key = `octoskin_v661|${spec.id}|${spec.primary}|${spec.secondary}`;
    if (this._skinMatCache.has(key)) return this._skinMatCache.get(key);

    const isMobileGPU = Boolean(this.isMobileGPU);
    const W = isMobileGPU ? 256 : 512;
    const H = isMobileGPU ? 128 : 256;
    const data = new Uint8Array(W * H * 4);
    const pCol = this._hexToRgb01(spec.primary || '#e05757');
    const sCol = this._hexToRgb01(spec.secondary || '#ffd6d6');
    const isWebfoot = spec.id === 'webfootoctopus';
    const isCrystal = spec.id === 'crystal_cave_octopus';
    const isDumbo = spec.shape === 'dumbo';
    const isVampire = spec.shape === 'vampiresquid';

    const bellyBase = isVampire
      ? [0.22, 0.055, 0.095] // 흡혈오징어 망토 안쪽 깊은 적갈색 와인 벨벳
      : (isDumbo
          ? [0.976, 0.902, 0.894] // 덤보문어 안쪽 배면 포근한 크림 복숭아 (#f9e6e4)
          : [
              Math.min(1, pCol[0] * 0.22 + 0.78),
              Math.min(1, pCol[1] * 0.18 + 0.78),
              Math.min(1, pCol[2] * 0.18 + 0.77)
            ]);

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const thetaTex = (u - 0.5) * Math.PI * 2;
        const starAlignTex = 0.5 + 0.5 * Math.cos(8 * (thetaTex - Math.PI / 8));
        let r, g, b;

        if (v < 0.35) {
          // 다리 안쪽 배면: 부드러운 크림·복숭아 피부 + 빨판 무늬
          const edgeBlend = Math.max(0, Math.min(1, (v - 0.27) / 0.08));
          if (isDumbo) {
            const stemWarm = [0.910, 0.625, 0.605];
            const valleyCream = [0.968, 0.890, 0.902];
            const outerArmR = valleyCream[0] + (stemWarm[0] - valleyCream[0]) * Math.pow(starAlignTex, 1.7);
            const outerArmG = valleyCream[1] + (stemWarm[1] - valleyCream[1]) * Math.pow(starAlignTex, 1.7);
            const outerArmB = valleyCream[2] + (stemWarm[2] - valleyCream[2]) * Math.pow(starAlignTex, 1.7);
            r = bellyBase[0] * (1 - edgeBlend) + outerArmR * edgeBlend;
            g = bellyBase[1] * (1 - edgeBlend) + outerArmG * edgeBlend;
            b = bellyBase[2] * (1 - edgeBlend) + outerArmB * edgeBlend;

            // 덤보문어 고유: 8개 다리 안쪽 중심선을 따라 또렷하고 동글동글한 진주 백색 1열 빨판 알갱이 무늬!
            if (starAlignTex > 0.78 && v > 0.045 && v < 0.31) {
              const radDist = Math.sqrt(Math.max(0, 1.0 - starAlignTex)) * 2.15;
              const rowScaled = (v - 0.045) / 0.265 * 6.0;
              const rowFrac = rowScaled - Math.floor(rowScaled) - 0.5;
              const dPearl = Math.hypot(radDist, rowFrac * 1.05);
              if (dPearl < 0.36) {
                const pMix = dPearl < 0.24 ? 0.92 : (0.36 - dPearl) / 0.12 * 0.72;
                r = r * (1 - pMix) + 0.996 * pMix;
                g = g * (1 - pMix) + 0.982 * pMix;
                b = b * (1 - pMix) + 0.980 * pMix;
              }
            }
          } else {
            r = bellyBase[0] * (1 - edgeBlend) + pCol[0] * edgeBlend;
            g = bellyBase[1] * (1 - edgeBlend) + pCol[1] * edgeBlend;
            b = bellyBase[2] * (1 - edgeBlend) + pCol[2] * edgeBlend;

            if (!isVampire && u > 0.06 && u < 0.90 && v > 0.05 && v < 0.29) {
              const cupCols = 14;
              const cellX = (u - 0.06) / 0.84 * cupCols;
              const colIdx = Math.floor(cellX);
              const fx = cellX - colIdx - 0.5;
              const rowTop = (colIdx % 2 === 0) ? 0.125 : 0.205;
              const fy = (v - rowTop) / 0.052;
              const d = Math.hypot(fx * 1.15, fy);
              if (d < 0.46) {
                if (d > 0.27) {
                  r = Math.min(1, r * 1.05 + 0.04);
                  g = Math.min(1, g * 1.03 + 0.03);
                  b = Math.min(1, b * 1.02 + 0.03);
                } else {
                  r *= 0.87;
                  g *= 0.84;
                  b *= 0.85;
                }
              }
            }
          }
        } else {
          // 등면·맨틀·물갈퀴: 종별 자연스러운 피부 색소포 질감
          const crownGrad = Math.max(0, Math.min(1, (v - 0.35) / 0.65));
          const shade = 0.86 + 0.18 * Math.sin(crownGrad * Math.PI * 0.85);
          r = pCol[0] * shade;
          g = pCol[1] * shade;
          b = pCol[2] * shade;

          if (isDumbo) {
            // 심해 덤보문어: 불투명하고 포근한 복숭아 우유빛 크림 머리 + 살구 코랄 8줄 다리 능선 & 연분홍 진주 물갈퀴
            const topCream = [0.965, 0.863, 0.871]; // #f6dcde
            const midCream = [0.949, 0.776, 0.784]; // #f2c6c8
            const armCoralTop = [0.906, 0.624, 0.604]; // #e79f9a
            const armCoralTip = [0.863, 0.545, 0.525]; // #dc8b86
            const webPearl = [0.969, 0.890, 0.902]; // #f7e3e6

            if (crownGrad > 0.46) {
              const tTop = (crownGrad - 0.46) / 0.54;
              r = midCream[0] * (1 - tTop) + topCream[0] * tTop;
              g = midCream[1] * (1 - tTop) + topCream[1] * tTop;
              b = midCream[2] * (1 - tTop) + topCream[2] * tTop;
            } else {
              const tSkirt = crownGrad / 0.46; // 0(끝단) .. 1(맨틀 경계)
              const armW = Math.pow(starAlignTex, 1.75);
              const armR = armCoralTip[0] * (1 - tSkirt) + armCoralTop[0] * tSkirt;
              const armG = armCoralTip[1] * (1 - tSkirt) + armCoralTop[1] * tSkirt;
              const armB = armCoralTip[2] * (1 - tSkirt) + armCoralTop[2] * tSkirt;
              const lowR = webPearl[0] * (1 - armW) + armR * armW;
              const lowG = webPearl[1] * (1 - armW) + armG * armW;
              const lowB = webPearl[2] * (1 - armW) + armB * armW;
              const seam = Math.pow(tSkirt, 2.2);
              r = lowR * (1 - seam) + midCream[0] * seam;
              g = lowG * (1 - seam) + midCream[1] * seam;
              b = lowB * (1 - seam) + midCream[2] * seam;
            }
          } else if (isVampire) {
            // 흡혈오징어: 적갈색·버건디 벨벳 + 수백 개 미세 연분홍·은백 별점(Dermal Papillae) + 황금 호박 프리즘 무지개 우산막
            const velvetLight = [0.541, 0.165, 0.227]; // #8a2a3a
            const velvetDeep = [0.408, 0.106, 0.165];  // #681b2a
            const vMix = 0.35 + 0.65 * crownGrad;
            const baseVR = velvetDeep[0] * (1 - vMix) + velvetLight[0] * vMix;
            const baseVG = velvetDeep[1] * (1 - vMix) + velvetLight[1] * vMix;
            const baseVB = velvetDeep[2] * (1 - vMix) + velvetLight[2] * vMix;

            if (crownGrad > 0.50 || starAlignTex > 0.55) {
              r = baseVR;
              g = baseVG;
              b = baseVB;
              // 해시 의사난수 기반 수백 개의 미세 연분홍·은백 피부 별점
              const cellX = Math.floor(u * 192);
              const cellY = Math.floor(v * 96);
              const hVal = Math.sin(cellX * 127.1 + cellY * 311.7) * 43758.5453;
              const hFrac = hVal - Math.floor(hVal);
              if (hFrac > 0.945) {
                const spInt = (hFrac - 0.945) / 0.055;
                const isSilver = ((cellX + cellY) & 1) === 0;
                const spR = isSilver ? 0.96 : 0.98;
                const spG = isSilver ? 0.93 : 0.80;
                const spB = isSilver ? 0.95 : 0.84;
                const blendSp = 0.38 + 0.50 * spInt;
                r = r * (1 - blendSp) + spR * blendSp;
                g = g * (1 - blendSp) + spG * blendSp;
                b = b * (1 - blendSp) + spB * blendSp;
              }
            } else {
              // 다리 사이 우산 물갈퀴 막: 능선에서 막 중앙으로 갈수록 황금 살구·호박 베이지(#c89268 ~ #dcb286) + 연녹·청록·금빛 프리즘 광택
              const webCenter = 1.0 - (starAlignTex / 0.55);
              const mantleFade = 1.0 - Math.pow(crownGrad / 0.50, 2.0);
              const webAmt = Math.min(1, Math.pow(webCenter, 0.82) * mantleFade * 0.96);
              const ambOuter = [0.784, 0.573, 0.408]; // #c89268
              const ambInner = [0.863, 0.698, 0.525]; // #dcb286
              let wR = ambOuter[0] * (1 - webCenter) + ambInner[0] * webCenter;
              let wG = ambOuter[1] * (1 - webCenter) + ambInner[1] * webCenter;
              let wB = ambOuter[2] * (1 - webCenter) + ambInner[2] * webCenter;
              // 프리즘 무지개 광택(연녹·청록·금빛)
              const iridPhase = webCenter * 3.8 + crownGrad * 4.6 + Math.sin(thetaTex * 8.0) * 0.4;
              wR = Math.min(1, wR + 0.055 * Math.cos(iridPhase));
              wG = Math.min(1, wG + 0.085 * (0.5 + 0.5 * Math.sin(iridPhase + 1.1)));
              wB = Math.min(1, wB + 0.075 * (0.5 + 0.5 * Math.sin(iridPhase + 2.3)));

              r = baseVR * (1 - webAmt) + wR * webAmt;
              g = baseVG * (1 - webAmt) + wG * webAmt;
              b = baseVB * (1 - webAmt) + wB * webAmt;
            }
          } else {
            // 자연스러운 피부 얼룩·유두돌기 미세 명암
            const mottle = Math.sin(u * 44.0 + Math.cos(v * 26.0) * 1.4) * Math.cos(v * 34.0 - u * 18.0);
            if (mottle > 0.35) {
              const mAmt = (mottle - 0.35) * (isCrystal ? 0.55 : 0.26);
              r = r * (1 - mAmt) + sCol[0] * mAmt;
              g = g * (1 - mAmt) + sCol[1] * mAmt;
              b = b * (1 - mAmt) + sCol[2] * mAmt;
            } else if (mottle < -0.45) {
              const dAmt = (-mottle - 0.45) * 0.16;
              r *= (1 - dAmt);
              g *= (1 - dAmt);
              b *= (1 - dAmt);
            }
          }

          // 서해 주꾸미 핵심 특징: 돌출 링 대신 눈 아래 양쪽 뺨 피부에 자연스럽게 새겨진 황금 고리 반지 무늬(안점)!
          if (isWebfoot) {
            for (const sideSign of [-1, 1]) {
              const ocU = 0.5 + sideSign * 0.105;
              const ocV = 0.585;
              const du = (u - ocU) * 2.1;
              const dv = (v - ocV) * 1.35;
              const od = Math.hypot(du, dv);
              if (od < 0.068) {
                if (od < 0.026) {
                  // 짙은 코코아 중심점
                  r = 0.32; g = 0.21; b = 0.15;
                } else if (od < 0.050) {
                  // 은은하게 빛나는 황금 고리 반지 무늬
                  r = 0.99; g = 0.83; b = 0.34;
                } else {
                  // 바깥 테두리 다크 브라운 윤곽
                  const f = (0.068 - od) / 0.018;
                  r = r * (1 - f * 0.45) + 0.26 * (f * 0.45);
                  g = g * (1 - f * 0.45) + 0.17 * (f * 0.45);
                  b = b * (1 - f * 0.45) + 0.12 * (f * 0.45);
                }
              }
            }
          }

          if (isCrystal) {
            const star = Math.sin(u * 78.0) * Math.sin(v * 52.0);
            if (star > 0.78) {
              const gAmt = (star - 0.78) / 0.22;
              r = Math.min(1, r + 0.35 * gAmt);
              g = Math.min(1, g + 0.52 * gAmt);
              b = Math.min(1, b + 0.55 * gAmt);
            }
          }
        }

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    const MatClass = THREE.MeshStandardMaterial || THREE.MeshPhongMaterial;
    const mat = MatClass === THREE.MeshStandardMaterial
      ? new MatClass({
          color: 0xffffff,
          map: tex,
          roughness: isDumbo ? 0.30 : (isCrystal ? 0.28 : (isVampire ? 0.34 : 0.42)),
          metalness: isCrystal ? 0.14 : (isDumbo ? 0.02 : (isVampire ? 0.05 : 0.04)),
          emissive: new THREE.Color(isCrystal ? '#48cae4' : (isDumbo ? '#f4c2c2' : (isVampire ? '#591626' : '#1a0a0a'))),
          emissiveIntensity: isCrystal ? 0.26 : (isDumbo ? 0.13 : (isVampire ? 0.18 : 0.03)),
          transparent: false,
          opacity: 1.0,
          depthWrite: true
        })
      : new MatClass({
          color: 0xffffff,
          map: tex,
          shininess: 62
        });
    mat.skinning = true;
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      if (isDumbo) {
        window.Game.applyPastelRimShader(mat, { rimColor: '#67e8f9', rimStrength: 0.72, shadowLift: 0.06 });
      } else if (isVampire) {
        window.Game.applyPastelRimShader(mat, { rimColor: '#38bdf8', rimStrength: 0.76, shadowLift: 0.05 });
      } else {
        window.Game.applyPastelRimShader(mat, { rimColor: '#e8fbff', rimStrength: 0.25, shadowLift: 0.46 });
      }
    }
    this._skinMatCache.set(key, mat);
    return mat;
  }


  // 두족류 전용: 눈꺼풀 융기 안쪽에 자연스럽게 자리 잡은 가로 타원 동공 눈매 (얼굴 밖으로 어색하게 튀어나오지 않음!)
  _addCephalopodEyes(parent, xAbs, yPos, zPos, scale = 1.0, irisHex = '#fef3c7') {
    const THREE = window.THREE;
    const irisMat = this._getMat(irisHex, { shininess: 90 });
    const pupilMat = this._getMat('#090d16', { shininess: 120 });
    const glintMat = this._getMat('#ffffff', { glow: true });

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(side * xAbs, yPos, zPos);
      eg.rotation.y = side * 0.58;
      eg.rotation.x = -0.10;

      const eyeball = new THREE.Mesh(this._geos.sphereLow, irisMat);
      eyeball.scale.set(0.056 * scale, 0.052 * scale, 0.036 * scale);
      eg.add(eyeball);

      // 두족류 특유의 가로형 타원 동공 (안구 표면에 정확히 밀착!)
      const pupil = new THREE.Mesh(this._geos.sphereLow, pupilMat);
      pupil.scale.set(0.042 * scale, 0.020 * scale, 0.018 * scale);
      pupil.position.set(0, 0, 0.013 * scale);
      eg.add(pupil);

      const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
      glint.scale.set(0.012 * scale, 0.012 * scale, 0.008 * scale);
      glint.position.set(-side * 0.012 * scale, 0.012 * scale, 0.019 * scale);
      eg.add(glint);

      parent.add(eg);
    }
  }

  // 고래·돌고래 전용: 튀어나온 노란 만화 눈알 대신, 실제 두상 표면에 매끄럽게 밀착된 깊고 총명한 흑요석 아몬드 눈매!
  _addCetaceanEyes(parent, bodyGeo, targetY, targetZ, scale = 1.0, bodyScaleX = 1.0, bodyScaleY = 1.0, bodyScaleZ = 1.0, animTarget = null, opts = null) {
    const THREE = window.THREE;
    const isRoundBead = Boolean(opts && opts.roundBead);
    let surfX = 0.27;
    if (bodyGeo && bodyGeo.attributes && bodyGeo.attributes.position) {
      const pos = bodyGeo.attributes.position;
      let bestDist = Infinity;
      let foundX = 0;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        if (vx <= 0.02) continue;
        const dy = pos.getY(i) - targetY;
        const dz = pos.getZ(i) - targetZ;
        const dSq = dy * dy + dz * dz;
        if (dSq < bestDist) {
          bestDist = dSq;
          foundX = vx;
        }
      }
      if (foundX > 0.04) surfX = foundX;
    }

    const lidMat = this._getMat(isRoundBead ? '#273445' : '#172130');
    const corneaMat = new THREE.MeshPhongMaterial({
      color: new THREE.Color('#070b14'),
      emissive: new THREE.Color('#0f172a').multiplyScalar(0.14),
      specular: new THREE.Color('#e0f2fe'),
      shininess: 150
    });
    const glintMat = this._getMat('#ffffff', { glow: true });

    const px = (surfX * bodyScaleX) - (isRoundBead ? 0.003 : 0.004) * scale;
    const py = targetY * bodyScaleY;
    const pz = targetZ * bodyScaleZ;

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.userData.keepEyeRig = true;
      eg.userData.noAutoCompact = true;
      eg.position.set(side * px, py, pz);
      eg.rotation.y = side * (isRoundBead ? 0.22 : 0.14);

      // 피부와 자연스럽게 이어지는 눈꺼풀 테두리 (상괭이는 동그란 콩알 눈망울)
      const lid = new THREE.Mesh(this._geos.sphereLow, lidMat);
      lid.scale.set(0.020 * scale, (isRoundBead ? 0.050 : 0.048) * scale, (isRoundBead ? 0.052 : 0.070) * scale);
      eg.add(lid);

      // 깊고 초롱초롱한 흑진주·흑요석 각막
      const cornea = new THREE.Mesh(this._geos.sphereLow, corneaMat);
      cornea.scale.set(0.025 * scale, (isRoundBead ? 0.043 : 0.038) * scale, (isRoundBead ? 0.045 : 0.054) * scale);
      cornea.position.set(side * 0.007 * scale, 0, (isRoundBead ? 0.002 : 0.003) * scale);
      eg.add(cornea);

      // 맑은 수중 광점 하이라이트
      const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
      glint.scale.setScalar((isRoundBead ? 0.012 : 0.011) * scale);
      glint.position.set(side * 0.017 * scale, 0.012 * scale, (isRoundBead ? 0.012 : 0.016) * scale);
      eg.add(glint);

      parent.add(eg);
      if (animTarget) {
        if (!animTarget.eyeGroups) animTarget.eyeGroups = [];
        animTarget.eyeGroups.push(eg);
      }
    }
  }

  // 장난감 구슬처럼 툭 튀어나오지 않고 피부 안와에 매끄럽게 밀착된 실제 해양 어류·생물 해부학 눈동자(금빛/은빛 홍채 링 + 깊은 수정체 동공 + 투명 유리 각막 캡 + 듀얼 수중 광점)!
  _addCuteEyes(parent, x, y, z, scale = 1.0, irisHex = '#fde68a') {
    const THREE = window.THREE;
    const socketMat = this._getMat('#17253b');
    const irisMat = this._getMat(irisHex, { shininess: 75 });
    const pupilMat = this._getMat('#060c17', { shininess: 150 });
    const corneaMat = this._getMat('#e0f2fe', { transparent: true, opacity: 0.34, shininess: 160 });
    const shineMat = this._getMat('#ffffff', { glow: true });

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(side * x, y, z);

      const socket = new THREE.Mesh(this._geos.sphereLow, socketMat);
      socket.scale.set(0.038 * scale, 0.122 * scale, 0.126 * scale);
      eg.add(socket);

      const iris = new THREE.Mesh(this._geos.sphereLow, irisMat);
      iris.scale.set(0.042 * scale, 0.106 * scale, 0.108 * scale);
      iris.position.set(side * 0.005 * scale, 0, 0.002 * scale);
      eg.add(iris);

      const pupil = new THREE.Mesh(this._geos.sphereLow, pupilMat);
      pupil.scale.set(0.044 * scale, 0.078 * scale, 0.080 * scale);
      pupil.position.set(side * 0.011 * scale, 0, 0.006 * scale);
      eg.add(pupil);

      const cornea = new THREE.Mesh(this._geos.sphereLow, corneaMat);
      cornea.scale.set(0.048 * scale, 0.108 * scale, 0.110 * scale);
      cornea.position.set(side * 0.008 * scale, 0, 0.004 * scale);
      eg.add(cornea);

      const shine = new THREE.Mesh(this._geos.sphereLow, shineMat);
      shine.scale.set(0.020 * scale, 0.026 * scale, 0.026 * scale);
      shine.position.set(side * 0.021 * scale, 0.024 * scale, 0.020 * scale);
      eg.add(shine);

      const subShine = new THREE.Mesh(this._geos.sphereLow, shineMat);
      subShine.scale.set(0.012 * scale, 0.014 * scale, 0.014 * scale);
      subShine.position.set(side * 0.020 * scale, -0.016 * scale, -0.014 * scale);
      eg.add(subShine);

      parent.add(eg);
    }
  }

  // 물범·강치·해달·펭귄·갈매기 전용: 조형된 두상 메쉬의 실제 측면 표면 좌표와 법선을 정밀 샘플링해 들뜸·기형 없이 밀착시키는 자연 동물 눈동자!
  _addNaturalAnimalEyes(parent, bodyGeo, targetY, targetZ, opts = {}) {
    const THREE = window.THREE;
    let surfX = opts.fallbackX || 0.14;
    let nrm = new THREE.Vector3(0.86, 0.14, 0.48).normalize();

    if (bodyGeo && bodyGeo.attributes && bodyGeo.attributes.position) {
      const pos = bodyGeo.attributes.position;
      const nor = bodyGeo.attributes.normal;
      let bestScore = Infinity;
      let bestIdx = -1;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        if (vx <= 0.035) continue;
        const dy = pos.getY(i) - targetY;
        const dz = pos.getZ(i) - targetZ;
        const score = dy * dy * 1.15 + dz * dz;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        surfX = pos.getX(bestIdx);
        if (nor) {
          const nx = Math.max(0.35, Math.abs(nor.getX(bestIdx)));
          const ny = nor.getY(bestIdx) * 0.55;
          const nz = nor.getZ(bestIdx) * 0.75;
          nrm.set(nx, ny, nz).normalize();
        }
      }
    }

    const r = opts.radius || 0.036;
    const lidHex = opts.lidHex || '#1e1b18';
    const irisHex = opts.irisHex || '#120f0e';
    const pupilHex = opts.pupilHex || '#06080d';

    const lidMat = this._getMat(lidHex);
    const irisMat = new THREE.MeshPhongMaterial({
      color: new THREE.Color(irisHex),
      emissive: new THREE.Color(irisHex).multiplyScalar(opts.irisGlow || 0.08),
      specular: new THREE.Color('#e0f2fe'),
      shininess: 120
    });
    const pupilMat = new THREE.MeshPhongMaterial({
      color: new THREE.Color(pupilHex),
      specular: new THREE.Color('#ffffff'),
      shininess: 145
    });
    const glintMat = this._getMat('#f8fafc', { glow: true });

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.userData.keepEyeRig = true;
      eg.userData.noAutoCompact = true;
      const sideN = new THREE.Vector3(side * nrm.x, nrm.y, nrm.z).normalize();
      eg.position.set(
        side * surfX - sideN.x * (r * 0.16),
        targetY,
        targetZ
      );
      eg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sideN);

      const openEyeGrp = new THREE.Group();
      openEyeGrp.userData.keepEyeRig = true;
      openEyeGrp.userData.noAutoCompact = true;
      openEyeGrp.visible = true;

      const lid = new THREE.Mesh(this._geos.sphereLow, lidMat);
      lid.scale.set(r * 2.15, r * 1.95, r * 0.85);
      openEyeGrp.add(lid);

      const iris = new THREE.Mesh(this._geos.sphere, irisMat);
      iris.scale.set(r * 1.88, r * 1.76, r * 0.96);
      iris.position.z = r * 0.14;
      openEyeGrp.add(iris);

      const pupil = new THREE.Mesh(this._geos.sphereLow, pupilMat);
      pupil.scale.set(r * 1.24, r * 1.22, r * 0.92);
      pupil.position.z = r * 0.24;
      openEyeGrp.add(pupil);

      const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
      glint.scale.setScalar(r * 0.42);
      glint.position.set(side * r * 0.24, r * 0.28, r * 0.62);
      openEyeGrp.add(glint);

      eg.add(openEyeGrp);

      let closedEyeArc = null;
      if (opts.withSleepLids && opts.animTarget) {
        if (!this._closedEyeArcMat) {
          this._closedEyeArcMat = new THREE.MeshLambertMaterial({ color: new THREE.Color('#1a110b') });
        }
        if (!this._closedEyeArcGeoCache) this._closedEyeArcGeoCache = new Map();
        const arcKey = r.toFixed(4);
        let arcGeo = this._closedEyeArcGeoCache.get(arcKey);
        if (!arcGeo) {
          // 귀여운 '︶' 모양 초승달 감은 눈매 아치 튜브 (반경 r * 1.55 폭, 두께 r * 0.24)
          arcGeo = this._taperedCurveGeo([
            [-r * 1.55, r * 0.30, -r * 0.08],
            [-r * 0.82, -r * 0.22, r * 0.08],
            [0, -r * 0.42, r * 0.14],
            [r * 0.82, -r * 0.22, r * 0.08],
            [r * 1.55, r * 0.30, -r * 0.08]
          ], r * 0.24, r * 0.20, 14, 8);
          this._closedEyeArcGeoCache.set(arcKey, arcGeo);
        }
        closedEyeArc = new THREE.Mesh(arcGeo, this._closedEyeArcMat);
        closedEyeArc.position.set(0, 0, r * 0.34);
        closedEyeArc.visible = false;
        closedEyeArc.userData.keepEyeRig = true;
        closedEyeArc.userData.noAutoCompact = true;
        eg.add(closedEyeArc);

        const pairObj = { open: openEyeGrp, closed: closedEyeArc };
        if (side < 0) opts.animTarget.eyePairL = pairObj;
        else opts.animTarget.eyePairR = pairObj;
      }

      parent.add(eg);
      if (opts.animTarget) {
        if (!opts.animTarget.eyeGroups) opts.animTarget.eyeGroups = [];
        opts.animTarget.eyeGroups.push(eg);
      }
    }
  }

  // 실러캔스 전용: 골격 안와 링 + 심해 반사판(Tapetum Lucidum) 홍채 + 샴페인 시안-골드 내측 링 + 깊은 수정체 동공 + 예리한 수중 각막 반사광!
  _addCoelacanthAncientEyes(parent, bodyGeo) {
    const THREE = window.THREE;
    if (!parent) return;
    const targetY = 0.036;
    const targetZ = 0.51;
    let surfX = 0.098;
    const nrm = new THREE.Vector3(0.86, 0.16, 0.48).normalize();

    if (bodyGeo && bodyGeo.attributes && bodyGeo.attributes.position) {
      const pos = bodyGeo.attributes.position;
      const nor = bodyGeo.attributes.normal;
      let bestScore = Infinity;
      let bestIdx = -1;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        if (vx <= 0.03) continue;
        const dy = pos.getY(i) - targetY;
        const dz = pos.getZ(i) - targetZ;
        const score = dy * dy * 1.15 + dz * dz;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        surfX = pos.getX(bestIdx);
        if (nor) {
          const nx = Math.max(0.42, Math.abs(nor.getX(bestIdx)));
          const ny = nor.getY(bestIdx) * 0.55;
          const nz = nor.getZ(bestIdx) * 0.72;
          nrm.set(nx, ny, nz).normalize();
        }
      }
    }

    if (!this._coelacanthEyeMats) {
      const orbitalMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#10233b'),
        roughness: 0.42,
        metalness: 0.25
      });
      orbitalMat.userData = { skipBioGlowClone: true };

      const tapetumIrisMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a5f3fc'),
        emissive: new THREE.Color('#38bdf8'),
        emissiveIntensity: 0.58,
        roughness: 0.16,
        metalness: 0.35
      });
      tapetumIrisMat.userData = { skipBioGlowClone: true };

      const innerGoldRingMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fef08a'),
        emissive: new THREE.Color('#bae6fd'),
        emissiveIntensity: 0.42,
        roughness: 0.18,
        metalness: 0.28
      });
      innerGoldRingMat.userData = { skipBioGlowClone: true };

      const pupilMat = new THREE.MeshPhongMaterial({
        color: new THREE.Color('#040b16'),
        specular: new THREE.Color('#ffffff'),
        shininess: 160
      });

      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this._coelacanthEyeMats = { orbitalMat, tapetumIrisMat, innerGoldRingMat, pupilMat, glintMat };
    }

    const mats = this._coelacanthEyeMats;
    const unitZ = new THREE.Vector3(0, 0, 1);

    for (const side of [-1, 1]) {
      const eg = new THREE.Group();
      eg.userData.keepEyeRig = true;
      eg.userData.noAutoCompact = true;
      const sideN = new THREE.Vector3(side * nrm.x, nrm.y, nrm.z).normalize();
      eg.position.set(
        side * surfX - sideN.x * 0.005,
        targetY,
        targetZ
      );
      eg.quaternion.setFromUnitVectors(unitZ, sideN);

      const orbitalRim = new THREE.Mesh(this._geos.sphereLow, mats.orbitalMat);
      orbitalRim.scale.set(0.092, 0.078, 0.026);
      eg.add(orbitalRim);

      const iris = new THREE.Mesh(this._geos.sphere, mats.tapetumIrisMat);
      iris.scale.set(0.074, 0.064, 0.030);
      iris.position.z = 0.002;
      eg.add(iris);

      const innerRing = new THREE.Mesh(this._geos.sphereLow, mats.innerGoldRingMat);
      innerRing.scale.set(0.056, 0.049, 0.032);
      innerRing.position.z = 0.003;
      eg.add(innerRing);

      const pupil = new THREE.Mesh(this._geos.sphereLow, mats.pupilMat);
      pupil.scale.set(0.044, 0.040, 0.034);
      pupil.position.z = 0.004;
      eg.add(pupil);

      const glint = new THREE.Mesh(this._geos.sphereLow, mats.glintMat);
      glint.scale.set(0.015, 0.011, 0.036);
      glint.position.set(-side * 0.013, 0.011, 0.005);
      eg.add(glint);

      parent.add(eg);
    }
  }

  // 가시복·복섬·황복 전용: 실제 pufferBody 정점 배열에서 외피 표면 좌표를 정밀 샘플링해 뿌리 원점 가시 식재!
  _attachPufferSurfaceSpines(parent, anim, opts = {}) {
    const THREE = window.THREE;
    const bodyGeo = this._geos && this._geos.pufferBody;
    const coneGeo = (this._geos && this._geos.pufferSpineConeGeo) || (this._geos && this._geos.cone);
    if (!parent || !anim || !bodyGeo || !coneGeo) return;

    const posAttr = bodyGeo.attributes && bodyGeo.attributes.position;
    if (!posAttr) return;

    const targetCount = opts.count || 34;
    const bellySideOnly = Boolean(opts.bellySideOnly);
    const bs = opts.bodyScale || [1, 1, 1];
    const flatScale = opts.flatScale || [0.20, 0.24, 0.20];
    const erectScale = opts.erectScale || [0.24, 0.34, 0.24];
    const hex = opts.hex || '#fdf8ee';
    const shininess = opts.shininess || 48;

    if (!this._pufferSpineMatCache) this._pufferSpineMatCache = new Map();
    const matKey = `${hex}|${shininess}`;
    let spineMat = this._pufferSpineMatCache.get(matKey);
    if (!spineMat) {
      spineMat = new THREE.MeshPhongMaterial({
        color: new THREE.Color(hex),
        specular: new THREE.Color('#ffffff'),
        shininess
      });
      this._pufferSpineMatCache.set(matKey, spineMat);
    }

    const upAxis = new THREE.Vector3(0, 1, 0);
    if (!anim.spinePivots) anim.spinePivots = [];

    // 후보 구면 방향 생성 후 눈·입·지느러미 간섭 부위를 제외하고 목표 개수만큼 균일 선택
    const dirs = [];
    const poolSize = bellySideOnly ? targetCount * 3 : Math.ceil(targetCount * 1.65);
    for (let k = 0; k < poolSize && dirs.length < targetCount; k++) {
      const u = -0.68 + (k + 0.5) * (1.28 / poolSize);
      const rRing = Math.sqrt(Math.max(0.04, 1 - u * u));
      const theta = k * 2.39996;
      const nx = Math.cos(theta) * rRing;
      const ny = Math.sin(theta) * rRing;
      const nz = u;

      // 눈·이마 정면 및 입술 정중앙 회피
      if (nz > 0.38 && ny > -0.18) continue;
      if (nz > 0.46 && Math.abs(nx) < 0.32 && Math.abs(ny + 0.06) < 0.24) continue;
      // 등지느러미·뒷지느러미 중앙선 회피
      if (Math.abs(nx) < 0.14 && ny > 0.68 && nz > -0.36 && nz < 0.28) continue;
      if (Math.abs(nx) < 0.14 && ny < -0.78 && nz > -0.45 && nz < -0.05) continue;
      // 복섬·황복 잔가시는 배와 옆구리 표면 위주 분포
      if (bellySideOnly && ny > 0.26) continue;

      dirs.push([nx, ny, nz]);
    }

    const vCnt = posAttr.count;
    for (let i = 0; i < dirs.length; i++) {
      const [nx, ny, nz] = dirs[i];
      let bestDot = -Infinity;
      let bestVx = nx * 0.48;
      let bestVy = ny * 0.45;
      let bestVz = nz * 0.60;

      for (let vi = 0; vi < vCnt; vi++) {
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        const vz = posAttr.getZ(vi);
        const len = Math.hypot(vx, vy, vz);
        if (len < 1e-4) continue;
        const dot = (vx * nx + vy * ny + vz * nz) / len;
        if (dot > bestDot) {
          bestDot = dot;
          bestVx = vx;
          bestVy = vy;
          bestVz = vz;
        }
      }

      // 실제 외피 표면 좌표에서 안쪽으로 0.01만 밀착 매립하여 뿌리 들뜸·파묻힘 동시 방지!
      const sx = bestVx * bs[0] - nx * 0.01;
      const sy = bestVy * bs[1] - ny * 0.01;
      const sz = bestVz * bs[2] - nz * 0.01;

      const spPivot = new THREE.Group();
      spPivot.position.set(sx, sy, sz);

      const outDir = new THREE.Vector3(nx, ny, nz).normalize();
      // 평상시에는 몸통 표면을 따라 꼬리 뒤쪽((0, 0, -1)) 접선 방향으로 완전히 납작하게 밀착 수납!
      const backVec = new THREE.Vector3(0, 0, -1);
      const tangent = backVec.sub(outDir.clone().multiplyScalar(backVec.dot(outDir)));
      if (tangent.lengthSq() < 1e-4) tangent.set(0, -1, 0);
      else tangent.normalize();
      const flatDir = tangent.multiplyScalar(0.96).addScaledVector(outDir, 0.08).normalize();
      const qFlat = new THREE.Quaternion().setFromUnitVectors(upAxis, flatDir);
      const qErect = new THREE.Quaternion().setFromUnitVectors(upAxis, outDir);

      spPivot.quaternion.copy(qFlat);
      spPivot.scale.set(flatScale[0], flatScale[1], flatScale[2]);
      spPivot.userData.flatQ = [qFlat.x, qFlat.y, qFlat.z, qFlat.w];
      spPivot.userData.erectQ = [qErect.x, qErect.y, qErect.z, qErect.w];
      spPivot.userData.flatScale = [flatScale[0], flatScale[1], flatScale[2]];
      spPivot.userData.erectScale = [erectScale[0], erectScale[1], erectScale[2]];

      const sp = new THREE.Mesh(coneGeo, spineMat);
      spPivot.add(sp);
      parent.add(spPivot);
      anim.spinePivots.push(spPivot);
    }
  }

  _findNodePath(root, target) {
    if (!root || !target) return null;
    if (target === root) return [];
    const rev = [];
    let cur = target;
    while (cur && cur !== root) {
      const p = cur.parent;
      if (!p || !p.children) return null;
      const idx = p.children.indexOf(cur);
      if (idx < 0) return null;
      rev.push(idx);
      cur = p;
    }
    if (cur !== root) return null;
    rev.reverse();
    return rev;
  }

  _resolveNodePath(root, path) {
    if (!root || !Array.isArray(path)) return null;
    let cur = root;
    for (let i = 0; i < path.length; i++) {
      if (!cur || !cur.children || path[i] < 0 || path[i] >= cur.children.length) return null;
      cur = cur.children[path[i]];
    }
    return cur;
  }

  _compactCreatureRig(root, anim) {
    const BU = window.Game && window.Game.BatchUtils;
    if (!BU || !root) return;
    const skipSet = new Set();
    if (anim) {
      if (anim.tailPivot) skipSet.add(anim.tailPivot);
      if (anim.pedunclePivot) skipSet.add(anim.pedunclePivot);
      if (anim.tailTipBone) skipSet.add(anim.tailTipBone);
      if (anim.headPivot) skipSet.add(anim.headPivot);
      if (anim.supineGroup) skipSet.add(anim.supineGroup);
      if (anim.clamPivot) skipSet.add(anim.clamPivot);
      if (anim.finL) skipSet.add(anim.finL);
      if (anim.finR) skipSet.add(anim.finR);
      if (anim.wristL) skipSet.add(anim.wristL);
      if (anim.wristR) skipSet.add(anim.wristR);
      if (anim.hindLegL) skipSet.add(anim.hindLegL);
      if (anim.hindLegR) skipSet.add(anim.hindLegR);
      if (anim.eyePairL) {
        if (anim.eyePairL.open) skipSet.add(anim.eyePairL.open);
        if (anim.eyePairL.closed) skipSet.add(anim.eyePairL.closed);
      }
      if (anim.eyePairR) {
        if (anim.eyePairR.open) skipSet.add(anim.eyePairR.open);
        if (anim.eyePairR.closed) skipSet.add(anim.eyePairR.closed);
      }
      if (Array.isArray(anim.eyeGroups)) {
        for (let i = 0; i < anim.eyeGroups.length; i++) {
          if (anim.eyeGroups[i]) skipSet.add(anim.eyeGroups[i]);
        }
      }
      if (anim.puffGroup) skipSet.add(anim.puffGroup);
      if (anim.swimTiltGroup) skipSet.add(anim.swimTiltGroup);
      if (anim.earTipL) skipSet.add(anim.earTipL);
      if (anim.earTipR) skipSet.add(anim.earTipR);
      if (anim.lurePivot) skipSet.add(anim.lurePivot);
      if (anim.mantleRoot) skipSet.add(anim.mantleRoot);
      if (anim.pelvicOarL) skipSet.add(anim.pelvicOarL);
      if (anim.pelvicOarR) skipSet.add(anim.pelvicOarR);
      if (anim.pelvicOarTipL) skipSet.add(anim.pelvicOarTipL);
      if (anim.pelvicOarTipR) skipSet.add(anim.pelvicOarTipR);
      if (anim.wingTipL) skipSet.add(anim.wingTipL);
      if (anim.wingTipR) skipSet.add(anim.wingTipR);
      if (anim.footL) skipSet.add(anim.footL);
      if (anim.footR) skipSet.add(anim.footR);
      if (anim.pelvicL) skipSet.add(anim.pelvicL);
      if (anim.pelvicR) skipSet.add(anim.pelvicR);
      if (anim.d2Pivot) skipSet.add(anim.d2Pivot);
      if (anim.analPivot) skipSet.add(anim.analPivot);
      if (anim.barrelEyePivot) skipSet.add(anim.barrelEyePivot);
      if (anim.bell) skipSet.add(anim.bell);
      if (Array.isArray(anim.crownPivots)) {
        for (let i = 0; i < anim.crownPivots.length; i++) {
          if (anim.crownPivots[i]) skipSet.add(anim.crownPivots[i]);
        }
      }
      if (Array.isArray(anim.spinePivots)) {
        for (let i = 0; i < anim.spinePivots.length; i++) {
          if (anim.spinePivots[i]) skipSet.add(anim.spinePivots[i]);
        }
      }
      if (Array.isArray(anim.spineBones)) {
        for (let i = 0; i < anim.spineBones.length; i++) {
          if (anim.spineBones[i]) skipSet.add(anim.spineBones[i]);
        }
      }
      if (Array.isArray(anim.segments)) {
        for (let i = 0; i < anim.segments.length; i++) {
          if (anim.segments[i]) skipSet.add(anim.segments[i]);
        }
      }
      if (Array.isArray(anim.tentacles)) {
        for (let i = 0; i < anim.tentacles.length; i++) {
          if (anim.tentacles[i]) skipSet.add(anim.tentacles[i]);
        }
      }
    }
    root.traverse(obj => {
      if (obj && (obj.isSkinnedMesh || obj.isBone || (obj.userData && (obj.userData.keepEyeRig || obj.userData.glowRole)))) {
        skipSet.add(obj);
      }
    });

    BU.compactStaticGroup(root, {
      skipSubtreeSet: skipSet,
      minBatchSize: 2,
      freezeStatic: true
    });

    skipSet.forEach(piv => {
      if (!piv || piv.isSkinnedMesh || (piv.userData && piv.userData.noAutoCompact) || !piv.children || piv.children.length === 0) return;
      BU.compactStaticGroup(piv, {
        skipSubtreeSet: skipSet,
        minBatchSize: 2,
        freezeStatic: true
      });
    });
  }

  _cloneCachedCreatureProto(entry, sizeScale) {
    const root = entry.protoRoot.clone(true);
    const ap = entry.animPaths;
    const anim = {
      pedunclePivot: this._resolveNodePath(root, ap.pedunclePivot),
      tailTipBone: this._resolveNodePath(root, ap.tailTipBone),
      tailPivot: this._resolveNodePath(root, ap.tailPivot),
      headPivot: this._resolveNodePath(root, ap.headPivot),
      supineGroup: this._resolveNodePath(root, ap.supineGroup),
      clamPivot: this._resolveNodePath(root, ap.clamPivot),
      finL: this._resolveNodePath(root, ap.finL),
      finR: this._resolveNodePath(root, ap.finR),
      wristL: this._resolveNodePath(root, ap.wristL),
      wristR: this._resolveNodePath(root, ap.wristR),
      hindLegL: this._resolveNodePath(root, ap.hindLegL),
      hindLegR: this._resolveNodePath(root, ap.hindLegR),
      eyePairL: (ap.eyeOpenL || ap.eyeClosedL)
        ? { open: this._resolveNodePath(root, ap.eyeOpenL), closed: this._resolveNodePath(root, ap.eyeClosedL) }
        : null,
      eyePairR: (ap.eyeOpenR || ap.eyeClosedR)
        ? { open: this._resolveNodePath(root, ap.eyeOpenR), closed: this._resolveNodePath(root, ap.eyeClosedR) }
        : null,
      puffGroup: this._resolveNodePath(root, ap.puffGroup),
      swimTiltGroup: this._resolveNodePath(root, ap.swimTiltGroup),
      earTipL: this._resolveNodePath(root, ap.earTipL),
      earTipR: this._resolveNodePath(root, ap.earTipR),
      lurePivot: this._resolveNodePath(root, ap.lurePivot),
      mantleRoot: this._resolveNodePath(root, ap.mantleRoot),
      pelvicOarL: this._resolveNodePath(root, ap.pelvicOarL),
      pelvicOarR: this._resolveNodePath(root, ap.pelvicOarR),
      pelvicOarTipL: this._resolveNodePath(root, ap.pelvicOarTipL),
      pelvicOarTipR: this._resolveNodePath(root, ap.pelvicOarTipR),
      wingTipL: this._resolveNodePath(root, ap.wingTipL),
      wingTipR: this._resolveNodePath(root, ap.wingTipR),
      footL: this._resolveNodePath(root, ap.footL),
      footR: this._resolveNodePath(root, ap.footR),
      pelvicL: this._resolveNodePath(root, ap.pelvicL),
      pelvicR: this._resolveNodePath(root, ap.pelvicR),
      barrelEyePivot: this._resolveNodePath(root, ap.barrelEyePivot),
      bell: this._resolveNodePath(root, ap.bell),
      bellBaseScale: ap.bellBaseScale ? ap.bellBaseScale.slice() : null,
      crownPivots: ap.crownPivots ? ap.crownPivots.map(p => this._resolveNodePath(root, p)).filter(Boolean) : null,
      spinePivots: ap.spinePivots ? ap.spinePivots.map(p => this._resolveNodePath(root, p)).filter(Boolean) : null,
      spineBones: ap.spineBones ? ap.spineBones.map(p => this._resolveNodePath(root, p)).filter(Boolean) : null,
      segments: ap.segments ? ap.segments.map(p => this._resolveNodePath(root, p)).filter(Boolean) : null,
      tentacles: ap.tentacles ? ap.tentacles.map(p => this._resolveNodePath(root, p)).filter(Boolean) : null
    };
    root.scale.setScalar(sizeScale || 1.0);
    return { root, anim };
  }

  // 100종 모든 해양·수생 생물을 레고 느낌 없이 매끈한 유선형 조각·곡선 지느러미·피부 무늬로 생성!
  _buildCreatureModel(spec) {
    if (!this._creatureProtoCache) {
      this._creatureProtoCache = new Map();
    }
    const cacheId = spec && spec.id ? String(spec.id) : '';
    if (cacheId && this._creatureProtoCache.has(cacheId)) {
      return this._cloneCachedCreatureProto(this._creatureProtoCache.get(cacheId), spec.sizeScale || 1.0);
    }

    const built = this._buildCreatureModelRaw(spec);
    this._compactCreatureRig(built.root, built.anim);

    let hasSkinned = false;
    built.root.traverse(obj => {
      if (obj && obj.isSkinnedMesh) hasSkinned = true;
    });

    if (cacheId && !hasSkinned) {
      const protoRoot = built.root;
      const a = built.anim || {};
      const entry = {
        protoRoot,
        animPaths: {
          pedunclePivot: this._findNodePath(protoRoot, a.pedunclePivot),
          tailTipBone: this._findNodePath(protoRoot, a.tailTipBone),
          tailPivot: this._findNodePath(protoRoot, a.tailPivot),
          headPivot: this._findNodePath(protoRoot, a.headPivot),
          supineGroup: this._findNodePath(protoRoot, a.supineGroup),
          clamPivot: this._findNodePath(protoRoot, a.clamPivot),
          finL: this._findNodePath(protoRoot, a.finL),
          finR: this._findNodePath(protoRoot, a.finR),
          wristL: this._findNodePath(protoRoot, a.wristL),
          wristR: this._findNodePath(protoRoot, a.wristR),
          hindLegL: this._findNodePath(protoRoot, a.hindLegL),
          hindLegR: this._findNodePath(protoRoot, a.hindLegR),
          eyeOpenL: a.eyePairL ? this._findNodePath(protoRoot, a.eyePairL.open) : null,
          eyeClosedL: a.eyePairL ? this._findNodePath(protoRoot, a.eyePairL.closed) : null,
          eyeOpenR: a.eyePairR ? this._findNodePath(protoRoot, a.eyePairR.open) : null,
          eyeClosedR: a.eyePairR ? this._findNodePath(protoRoot, a.eyePairR.closed) : null,
          puffGroup: this._findNodePath(protoRoot, a.puffGroup),
          swimTiltGroup: this._findNodePath(protoRoot, a.swimTiltGroup),
          earTipL: this._findNodePath(protoRoot, a.earTipL),
          earTipR: this._findNodePath(protoRoot, a.earTipR),
          lurePivot: this._findNodePath(protoRoot, a.lurePivot),
          mantleRoot: this._findNodePath(protoRoot, a.mantleRoot),
          pelvicOarL: this._findNodePath(protoRoot, a.pelvicOarL),
          pelvicOarR: this._findNodePath(protoRoot, a.pelvicOarR),
          pelvicOarTipL: this._findNodePath(protoRoot, a.pelvicOarTipL),
          pelvicOarTipR: this._findNodePath(protoRoot, a.pelvicOarTipR),
          wingTipL: this._findNodePath(protoRoot, a.wingTipL),
          wingTipR: this._findNodePath(protoRoot, a.wingTipR),
          footL: this._findNodePath(protoRoot, a.footL),
          footR: this._findNodePath(protoRoot, a.footR),
          pelvicL: this._findNodePath(protoRoot, a.pelvicL),
          pelvicR: this._findNodePath(protoRoot, a.pelvicR),
          barrelEyePivot: this._findNodePath(protoRoot, a.barrelEyePivot),
          bell: this._findNodePath(protoRoot, a.bell),
          bellBaseScale: Array.isArray(a.bellBaseScale) ? a.bellBaseScale.slice() : null,
          crownPivots: Array.isArray(a.crownPivots) ? a.crownPivots.map(n => this._findNodePath(protoRoot, n)) : null,
          spinePivots: Array.isArray(a.spinePivots) ? a.spinePivots.map(n => this._findNodePath(protoRoot, n)) : null,
          spineBones: Array.isArray(a.spineBones) ? a.spineBones.map(n => this._findNodePath(protoRoot, n)) : null,
          segments: Array.isArray(a.segments) ? a.segments.map(n => this._findNodePath(protoRoot, n)) : null,
          tentacles: Array.isArray(a.tentacles) ? a.tentacles.map(n => this._findNodePath(protoRoot, n)) : null
        }
      };
      this._creatureProtoCache.set(cacheId, entry);
      return this._cloneCachedCreatureProto(entry, spec.sizeScale || 1.0);
    }

    built.root.scale.setScalar(spec.sizeScale || 1.0);
    return built;
  }

  // 메쉬 꺾임 없는 4번째 경추 본(neckBone) 스키닝 가중치 분배 빌더
  _getNeckFlexSkinnedGeo(baseGeo, cacheKey, zStart = 0.08, zFull = 0.36) {
    if (!baseGeo) return baseGeo;
    if (!this._neckGeoCache) this._neckGeoCache = new Map();
    if (cacheKey && this._neckGeoCache.has(cacheKey)) {
      return this._neckGeoCache.get(cacheKey);
    }
    const geo = baseGeo.clone();
    if (baseGeo.userData) {
      geo.userData = Object.assign({}, baseGeo.userData);
    }
    const pos = geo.attributes && geo.attributes.position;
    const sIdx = geo.attributes && geo.attributes.skinIndex;
    const sWgt = geo.attributes && geo.attributes.skinWeight;
    if (pos && sIdx && sWgt) {
      const span = Math.max(0.05, zFull - zStart);
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i);
        if (z > zStart) {
          const u = Math.min(1, (z - zStart) / span);
          const neckShare = u * u * (3 - 2 * u);
          const w0 = sWgt.getX(i);
          const w3 = sWgt.getW(i);
          const moveW = w0 * neckShare;
          sIdx.setW(i, 3);
          sWgt.setX(i, Math.max(0, w0 - moveW));
          sWgt.setW(i, w3 + moveW);
        }
      }
      sIdx.needsUpdate = true;
      sWgt.needsUpdate = true;
    }
    if (cacheKey) this._neckGeoCache.set(cacheKey, geo);
    return geo;
  }

  _buildCreatureModelRaw(spec) {
    const THREE = window.THREE;
    const root = new THREE.Group();
    const sh = spec.shape;
    const isGlow = spec.pattern === 'glow' || (spec.depthZone === 'deep' && spec.category === 'jelly');
    const useRayedFin = !spec.isStaticCoral && !['crab', 'hermit', 'lobster', 'shrimp', 'starfish', 'turtle', 'penguin', 'seabird'].includes(sh);

    const matP = this._getMat(spec.primary, { glow: isGlow });
    const matS = this._getMat(spec.secondary, { glow: spec.pattern === 'glow' });
    const finMat = useRayedFin
      ? this._getFinMat(spec.secondary, { opacity: 0.88, glow: isGlow })
      : this._getMat(spec.secondary, { transparent: true, opacity: 0.88, doubleSide: true, glow: isGlow });
    const finPrimaryMat = useRayedFin
      ? this._getFinMat(spec.primary, { opacity: 0.92, glow: isGlow })
      : this._getMat(spec.primary, { transparent: true, opacity: 0.92, doubleSide: true, glow: isGlow });

    const anim = {
      pedunclePivot: null,
      tailPivot: null,
      finL: null,
      finR: null,
      wingTipL: null,
      wingTipR: null,
      footL: null,
      footR: null,
      bell: null,
      spineBones: null,
      segments: null,
      tentacles: null
    };

    if (sh === 'crab' || sh === 'hermit') {
      const topSkin = this._getSkinMat(spec, 'top');
      const isBlueCrab = spec.id === 'bluecrab';
      const clawJointMat = isBlueCrab ? this._getMat('#38bdf8') : matP;
      const clawTipMat = isBlueCrab ? this._getMat('#e11d48') : matS;
      const underBellyMat = this._getMat('#f8fafc');
      if (sh === 'hermit') {
        const shell = new THREE.Mesh(this._geos.spiralShellGeo, matS);
        shell.scale.set(1.08, 1.18, 1.08);
        shell.rotation.x = -0.82;
        shell.rotation.z = 0.18;
        shell.position.set(0, 0.28, -0.22);
        root.add(shell);
      }
      const carapace = new THREE.Mesh(this._geos.crabCarapace, topSkin);
      carapace.scale.set(isBlueCrab ? 1.08 : 0.96, 1.0, isBlueCrab ? 0.94 : 1.02);
      carapace.position.y = 0.16;
      root.add(carapace);

      const sternum = new THREE.Mesh(this._geos.sphereLow, underBellyMat);
      sternum.scale.set(0.68, 0.16, 0.56);
      sternum.position.set(0, 0.09, -0.02);
      root.add(sternum);

      for (const side of [-1, 1]) {
        // 관절이 살아있는 3단 갑각류 집게다리 (장절 Merus + 완절 Carpus + 매서운 곡선 가위 집게발 Chela)
        const clawPivot = new THREE.Group();
        clawPivot.position.set(side * 0.40, 0.14, 0.22);

        const merus = new THREE.Mesh(this._geos.capsule, matP);
        merus.scale.set(0.36, 0.52, 0.34);
        merus.rotation.z = -side * 0.88;
        merus.rotation.x = 0.48;
        merus.position.set(side * 0.11, 0.01, 0.08);
        clawPivot.add(merus);

        const carpus = new THREE.Mesh(this._geos.sphereLow, clawJointMat);
        carpus.scale.set(0.16, 0.13, 0.18);
        carpus.position.set(side * 0.22, 0.02, 0.19);
        clawPivot.add(carpus);

        const chelaPalm = new THREE.Mesh(this._geos.capsule, clawJointMat);
        chelaPalm.scale.set(0.34, 0.36, 0.28);
        chelaPalm.rotation.x = Math.PI * 0.5;
        chelaPalm.rotation.z = side * 0.22;
        chelaPalm.position.set(side * 0.24, 0.02, 0.29);
        clawPivot.add(chelaPalm);

        const pincerUpper = new THREE.Mesh(this._geos.crabPincerUpper, clawJointMat);
        pincerUpper.scale.set(side * 0.92, 0.90, 0.88);
        pincerUpper.position.set(side * 0.25, 0.03, 0.34);
        clawPivot.add(pincerUpper);

        const pincerLower = new THREE.Mesh(this._geos.crabPincerLower, clawTipMat);
        pincerLower.scale.set(side * 0.88, 0.86, 0.84);
        pincerLower.position.set(side * 0.22, 0.01, 0.34);
        clawPivot.add(pincerLower);

        root.add(clawPivot);
        if (side < 0) anim.finL = clawPivot; else anim.finR = clawPivot;

        // 마디가 꺾인 자연스러운 보행각 3쌍 + 꽃게 특유의 넓적한 타원 유영지(헤엄 노) 뒷다리!
        const legCount = sh === 'hermit' ? 2 : 4;
        for (let l = 0; l < legCount; l++) {
          const lg = new THREE.Group();
          lg.position.set(side * (0.44 - l * 0.03), 0.12, 0.12 - l * 0.135);
          lg.rotation.y = -side * (l - 1.1) * 0.24;

          const thigh = new THREE.Mesh(this._geos.capsule, matP);
          thigh.scale.set(0.24, 0.52, 0.22);
          thigh.rotation.z = -side * 1.18;
          thigh.position.set(side * 0.14, 0.04, 0);
          lg.add(thigh);

          if (l === 3 && isBlueCrab) {
            const carpusPad = new THREE.Mesh(this._geos.capsule, clawJointMat);
            carpusPad.scale.set(0.20, 0.30, 0.18);
            carpusPad.rotation.z = -side * 1.45;
            carpusPad.position.set(side * 0.27, 0.01, -0.02);
            lg.add(carpusPad);

            const paddle = new THREE.Mesh(this._geos.crabSwimPaddle, clawJointMat);
            paddle.scale.set(side * 1.05, 1.0, 1.02);
            paddle.position.set(side * 0.34, -0.02, -0.04);
            paddle.rotation.z = -side * 0.18;
            lg.add(paddle);
          } else {
            const dactyl = new THREE.Mesh(this._geos.cone, clawTipMat);
            dactyl.scale.set(0.15, 0.48, 0.14);
            dactyl.rotation.z = side * 2.52;
            dactyl.position.set(side * 0.30, -0.06, 0);
            lg.add(dactyl);
          }
          root.add(lg);
        }

        // 등딱지 앞홈에서 자연스럽게 솟아오른 갑각류 복안 눈자루
        const stalk = new THREE.Mesh(this._geos.capsule, matP);
        stalk.scale.set(0.14, 0.20, 0.14);
        stalk.position.set(side * 0.15, 0.23, 0.33);
        stalk.rotation.x = 0.38;
        stalk.rotation.z = -side * 0.16;
        root.add(stalk);
      }
      this._addCuteEyes(root, 0.165, 0.295, 0.385, 0.66, '#f8fafc');

    } else if (sh === 'lobster' || sh === 'shrimp') {
      const sideSkin = this._getSkinMat(spec, 'side');
      const headSeg = new THREE.Mesh(this._geos.fusiformBody, sideSkin);
      headSeg.scale.set(0.72, 0.62, 0.56);
      headSeg.position.set(0, 0.15, 0.22);
      root.add(headSeg);

      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(this._geos.sphere, i % 2 === 0 ? sideSkin : matS);
        const sc = 1 - i * 0.15;
        seg.scale.set(0.46 * sc, 0.42 * sc, 0.40 * sc);
        seg.position.set(0, 0.13 - i * 0.02, -0.06 - i * 0.15);
        root.add(seg);
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.06, -0.62);
      const fan = new THREE.Mesh(this._geos.fanTailFin, finMat);
      fan.rotation.z = Math.PI / 2;
      fan.scale.set(1.0, 0.85, 0.85);
      tailPivot.add(fan);
      root.add(tailPivot);
      anim.tailPivot = tailPivot;

      for (const side of [-1, 1]) {
        const ant = new THREE.Mesh(this._geos.curvedAntenna, matS);
        ant.scale.set(side, 1.0, 1.15);
        ant.position.set(side * 0.08, 0.20, 0.48);
        root.add(ant);

        for (let l = 0; l < 4; l++) {
          const leg = new THREE.Mesh(this._geos.cyl, matP);
          leg.scale.set(0.12, 0.42, 0.12);
          leg.rotation.z = side * 0.75;
          leg.position.set(side * 0.20, 0.0, 0.22 - l * 0.14);
          root.add(leg);
        }
      }
      this._addCuteEyes(root, 0.14, 0.24, 0.48, 0.80, '#bae6fd');

    } else if (sh === 'barreleye') {
      // =======================================================================
      // [신규 1] 통안어(Macropinna microstoma): 오목한 안와 크래들 + 투명 수정 두개골 돔 + 상향·전방 회전 에메랄드 원통 눈 + 하늘빛 패들 지느러미
      // =======================================================================
      const bSkin = this._getBarreleyeSkinMat();
      const body = new THREE.Mesh(this._geos.barreleyeBodyGeo, bSkin);
      root.add(body);

      // 오목한 두개골 내부 어두운 안와 바닥판
      const socketFloor = new THREE.Mesh(this._geos.sphereLow, this._getMat('#081426'));
      socketFloor.scale.set(0.24, 0.032, 0.30);
      socketFloor.position.set(0, -0.008, 0.25);
      root.add(socketFloor);

      // 투명 두개골 내부 좌우 1쌍 회전 경통 안구컵 & 반구형 에메랄드 크리스탈 수정체 렌즈
      const eyeRig = new THREE.Group();
      eyeRig.position.set(0, 0.015, 0.25);
      eyeRig.rotation.x = -0.68;
      eyeRig.userData.keepEyeRig = true;
      eyeRig.userData.noAutoCompact = true;

      const cupMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x334155,
        emissiveIntensity: 0.16,
        roughness: 0.36,
        metalness: 0.42
      });
      const cupRimMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.26,
        metalness: 0.58
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#34d399'),
        emissive: new THREE.Color('#10b981'),
        emissiveIntensity: 0.95,
        roughness: 0.06,
        metalness: 0.08
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xf0fdf4 });
      const cupGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.082, 16);
      const cupRimGeo = new THREE.TorusGeometry(0.048, 0.006, 8, 16);
      const lensGeo = new THREE.SphereGeometry(0.050, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);

      for (const side of [-1, 1]) {
        const unit = new THREE.Group();
        unit.position.set(side * 0.064, 0, 0);
        unit.rotation.x = Math.PI * 0.5; // +Y 경통을 로컬 +Z 시선 축으로 정렬

        const cup = new THREE.Mesh(cupGeo, cupMat);
        unit.add(cup);

        const rim = new THREE.Mesh(cupRimGeo, cupRimMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.y = 0.040;
        unit.add(rim);

        const lens = new THREE.Mesh(lensGeo, lensMat);
        lens.position.y = 0.038;
        unit.add(lens);

        const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
        glint.scale.setScalar(0.018);
        glint.position.set(side * 0.014, 0.082, 0.014);
        unit.add(glint);

        const halo = new THREE.Mesh(this._geos.sphereLow, haloMat);
        halo.scale.setScalar(0.092);
        halo.position.y = 0.058;
        halo.userData = { glowRole: 'barreleye_halo', noAutoCompact: true, baseScale: 0.092, baseOpacity: 0.32 };
        unit.add(halo);

        eyeRig.add(unit);
      }
      root.add(eyeRig);
      anim.barrelEyePivot = eyeRig;

      // 주둥이 앞쪽 통안어 고유의 작은 후각 콧구멍(Nares) 한 쌍
      const nareMat = this._getMat('#091526');
      for (const side of [-1, 1]) {
        const nare = new THREE.Mesh(this._geos.sphereLow, nareMat);
        nare.scale.set(0.020, 0.017, 0.016);
        nare.position.set(side * 0.035, 0.012, 0.495);
        root.add(nare);
      }

      // 몸통 외곽선과 오차 없이 하나로 이어지는 맑은 수정 유리 캐노피 돔
      const DomeMatCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const domeMat = new DomeMatCtor({
        color: new THREE.Color('#dff6ff'),
        emissive: new THREE.Color('#0ea5e9'),
        emissiveIntensity: 0.08,
        roughness: 0.04,
        metalness: 0.10,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      });
      const domeMesh = new THREE.Mesh(this._geos.barreleyeDomeGeo, domeMat);
      domeMesh.renderOrder = 2;
      root.add(domeMesh);

      // 방사형 기조(Fin Rays) 텍스처를 입힌 반투명 은하늘빛 패들 지느러미
      const clearFinMat = this._getBarreleyeRayFinMat();
      for (const side of [-1, 1]) {
        const fp = new THREE.Group();
        fp.position.set(side * 0.155, -0.025, 0.06);
        const fMesh = new THREE.Mesh(this._geos.roundPectoral || this._geos.sweptPectoral, clearFinMat);
        fMesh.scale.set(side * 0.72, 1.08, 0.94);
        fMesh.rotation.x = 0.22;
        fMesh.rotation.z = -side * 0.18;
        fp.add(fMesh);
        root.add(fp);
        if (side < 0) anim.finL = fp; else anim.finR = fp;
      }

      const dFin = new THREE.Mesh(this._geos.falcateDorsal, clearFinMat);
      dFin.scale.set(0.55, 0.62, 0.65);
      dFin.position.set(0, 0.165, -0.18);
      root.add(dFin);

      const aFin = new THREE.Mesh(this._geos.falcateDorsal, clearFinMat);
      aFin.scale.set(0.45, -0.50, 0.55);
      aFin.position.set(0, -0.145, -0.24);
      root.add(aFin);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, -0.54);
      const tailMesh = new THREE.Mesh(this._geos.forkedTailFin, clearFinMat);
      tailMesh.scale.set(0.75, 0.78, 0.78);
      tailPivot.add(tailMesh);
      root.add(tailPivot);
      anim.tailPivot = tailPivot;

    } else if (sh === 'coelacanth') {
      // =======================================================================
      // [v664 전면 교정] 실러캔스(Latimeria): 머리~3엽 꼬리 완전 일체형 5-Bone SkinnedMesh + 1.5배 당당한 육질 지느러미 6개 + 코발트 스틸 갑옷 & 백색 반점
      // =======================================================================
      const coeSkin = this._getCoelacanthSkinMat();
      const coeBodyGeo = this._geos.coelacanthBodyGeo;
      const lobeMat = this._getCoelacanthLobeMat();

      // 5-Bone 계층 척추 체인 (합산 바인드 위치 z = +0.32, +0.04, -0.26, -0.56, -0.82)
      const b0 = new THREE.Bone(); b0.position.set(0, 0, 0.32);
      const b1 = new THREE.Bone(); b1.position.set(0, 0, -0.28);
      const b2 = new THREE.Bone(); b2.position.set(0, 0, -0.30);
      const b3 = new THREE.Bone(); b3.position.set(0, 0, -0.30);
      const b4 = new THREE.Bone(); b4.position.set(0, 0, -0.26);
      b0.add(b1);
      b1.add(b2);
      b2.add(b3);
      b3.add(b4);

      const skinnedCoe = new THREE.SkinnedMesh(coeBodyGeo, coeSkin);
      skinnedCoe.frustumCulled = false;
      skinnedCoe.add(b0);
      skinnedCoe.updateMatrixWorld(true);
      skinnedCoe.bind(new THREE.Skeleton([b0, b1, b2, b3, b4]));
      root.add(skinnedCoe);

      anim.spineBones = [b0, b1, b2, b3, b4];
      anim.pedunclePivot = b2;
      anim.tailTipBone = b3;
      anim.tailPivot = b4;

      // ① 제1등지느러미 (등 앞쪽 중앙 월드 z ≈ +0.11, 단일 1개 — 방사형 가시 기조 부채 지느러미)
      const dorsal1 = new THREE.Mesh(this._geos.coelacanthFirstDorsalGeo || this._geos.falcateDorsal, lobeMat);
      dorsal1.position.set(0, 0.232, 0.07); // b1(z=0.04) + 0.07 = 월드 z +0.11
      b1.add(dorsal1);

      // ② 제2등지느러미 (등 뒤쪽 월드 z ≈ -0.24, 단일 1개 — 두툼한 비늘 자루 + 부채 패들막)
      const d2Pivot = new THREE.Group();
      d2Pivot.position.set(0, 0.174, 0.02); // b2(z=-0.26) + 0.02 = 월드 z -0.24
      const d2Stalk = new THREE.Mesh(this._geos.coelacanthLobeFinGeo, lobeMat);
      d2Stalk.scale.set(0.95, 0.95, 0.98);
      d2Stalk.rotation.x = 0.54;
      d2Pivot.add(d2Stalk);
      b2.add(d2Pivot);
      anim.d2Pivot = d2Pivot;

      // ⑤ 뒷지느러미 / 항문지느러미 (배 뒤쪽 정중앙 월드 z ≈ -0.27, 단일 1개)
      const analPivot = new THREE.Group();
      analPivot.position.set(0, -0.168, -0.01); // b2(z=-0.26) + (-0.01) = 월드 z -0.27
      const analStalk = new THREE.Mesh(this._geos.coelacanthLobeFinGeo, lobeMat);
      analStalk.scale.set(0.92, 0.92, 0.95);
      analStalk.rotation.x = -0.52;
      analPivot.add(analStalk);
      b2.add(analPivot);
      anim.analPivot = analPivot;

      // ③ 가슴지느러미 1쌍 (아가미판 바로 뒤 아래 월드 z ≈ +0.23) & ④ 배지느러미 1쌍 (배 중앙 월드 z ≈ -0.05)
      for (const side of [-1, 1]) {
        const pecPiv = new THREE.Group();
        pecPiv.position.set(side * 0.128, -0.118, -0.09); // b0(0.32) + (-0.09) = 월드 z +0.23
        const pecMesh = new THREE.Mesh(this._geos.coelacanthLobeFinGeo, lobeMat);
        pecMesh.scale.set(1.0, 1.0, 1.05);
        pecMesh.rotation.y = side * 0.42;
        pecMesh.rotation.z = -side * 0.34;
        pecPiv.add(pecMesh);
        b0.add(pecPiv);
        if (side < 0) anim.finL = pecPiv; else anim.finR = pecPiv;

        const pelPiv = new THREE.Group();
        pelPiv.position.set(side * 0.106, -0.174, -0.09); // b1(0.04) + (-0.09) = 월드 z -0.05
        const pelMesh = new THREE.Mesh(this._geos.coelacanthLobeFinGeo, lobeMat);
        pelMesh.scale.setScalar(0.95);
        pelMesh.rotation.y = side * 0.34;
        pelMesh.rotation.z = -side * 0.28;
        pelMesh.rotation.x = -0.22;
        pelPiv.add(pelMesh);
        b1.add(pelPiv);
        if (side < 0) anim.pelvicL = pelPiv; else anim.pelvicR = pelPiv;
      }

      // 주둥이 경사면 측면에 빈틈없이 밀착되는 고생대 심해 반사광 눈매(_addCoelacanthAncientEyes)
      const headEyeAnchor = new THREE.Group();
      headEyeAnchor.position.set(0, 0, -0.32);
      b0.add(headEyeAnchor);
      this._addCoelacanthAncientEyes(headEyeAnchor, coeBodyGeo);

    } else if (sh === 'eel' || sh === 'eel_short' || sh === 'ribbon') {
      if (sh === 'eel_short') {
        // 순천만 짱뚱어
        const mudSkin = this._getSkinMat(spec, 'side');
        const body = new THREE.Mesh(this._geos.fusiformBody, mudSkin);
        body.scale.set(0.68, 0.56, 0.86);
        root.add(body);

        const sail = new THREE.Mesh(this._geos.ribbonDorsal, finMat);
        sail.scale.set(1.0, 0.92, 1.05);
        sail.position.set(0, 0.24, -0.04);
        root.add(sail);

        const tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0, -0.62);
        const tailFan = new THREE.Mesh(this._geos.fanTailFin, finMat);
        tailFan.scale.setScalar(0.76);
        tailPivot.add(tailFan);
        root.add(tailPivot);
        anim.tailPivot = tailPivot;

        for (const side of [-1, 1]) {
          const fp = new THREE.Group();
          fp.position.set(side * 0.16, -0.09, 0.24);
          const f = new THREE.Mesh(this._geos.sweptPectoral, finPrimaryMat);
          f.scale.set(side * 0.44, 1.05, 0.85);
          f.rotation.z = -side * 0.28;
          fp.add(f);
          root.add(fp);
          if (side < 0) anim.finL = fp; else anim.finR = fp;
        }
        this._addCuteEyes(root, 0.08, 0.22, 0.44, 0.88, '#bae6fd');
      } else {
        // 은갈치(ribbon) 등 5-본 GPU 스키닝 리본 어류
        const ribSkin = this._getRibbonFishSkinMat(spec);
        const ribFinSkin = this._getRibbonFinMat(spec);
        const bodyGeo = sh === 'ribbon' ? this._geos.hairtailBodyGeo : this._geos.eelBodyGeo;
        const dorsalGeo = sh === 'ribbon' ? this._geos.hairtailDorsalGeo : this._geos.eelDorsalGeo;

        if (THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton && bodyGeo && bodyGeo.attributes && bodyGeo.attributes.skinWeight) {
          const b0 = new THREE.Bone(); b0.position.set(0, 0, 0.0);
          const b1 = new THREE.Bone(); b1.position.set(0, 0, 0.14);
          const b2 = new THREE.Bone(); b2.position.set(0, 0, -0.44);
          const b3 = new THREE.Bone(); b3.position.set(0, 0, -0.44);
          const b4 = new THREE.Bone(); b4.position.set(0, 0, -0.42);
          b0.add(b1); b1.add(b2); b2.add(b3); b3.add(b4);
          const bones = [b0, b1, b2, b3, b4];

          const skinnedBody = new THREE.SkinnedMesh(bodyGeo, ribSkin);
          skinnedBody.frustumCulled = false;
          skinnedBody.add(b0);
          skinnedBody.updateMatrixWorld(true);
          const skeleton = new THREE.Skeleton(bones);
          skinnedBody.bind(skeleton);
          root.add(skinnedBody);

          if (dorsalGeo && dorsalGeo.attributes && dorsalGeo.attributes.skinWeight) {
            const skinnedDorsal = new THREE.SkinnedMesh(dorsalGeo, ribFinSkin);
            skinnedDorsal.frustumCulled = false;
            skinnedDorsal.bind(skeleton, skinnedBody.bindMatrix);
            root.add(skinnedDorsal);
          }

          const pecZ = sh === 'ribbon' ? 0.56 : 0.48;
          const pecY = sh === 'ribbon' ? -0.048 : -0.038;
          const pecX = sh === 'ribbon' ? 0.032 : 0.072;
          const pecScale = sh === 'ribbon' ? 0.24 : 0.28;
          for (const side of [-1, 1]) {
            const fp = new THREE.Group();
            fp.position.set(side * pecX, pecY, pecZ);
            const pm = new THREE.Mesh(this._geos.sweptPectoral, ribFinSkin);
            pm.scale.set(side * pecScale, 0.85, pecScale * 0.95);
            pm.rotation.y = side * 0.24;
            pm.rotation.z = -side * 0.22;
            fp.add(pm);
            b0.add(fp);
            if (side < 0) anim.finL = fp; else anim.finR = fp;
          }
          this._addFlushFlatEyes(b0, bodyGeo, 0.026, sh === 'ribbon' ? 0.83 : 0.76, 0.58, '#e2e8f0');
          anim.spineBones = bones;
        } else {
          root.add(new THREE.Mesh(bodyGeo || this._geos.fusiformBody, ribSkin));
        }
      }

    } else if (sh === 'penguin') {
      // =======================================================================
      // 황제펭귄·바위뛰기펭귄 전용 리얼 조형: 매끈하고 포동포동한 일체형 펭귄 몸통 + 자연 깃털 배색 + 유선형 날개·물갈퀴 발!
      // =======================================================================
      const isRockhopper = spec.pattern === 'crest' || spec.id === 'rockhopperpenguin';
      const penguinSkin = this._getSkinMat(spec, 'penguin');
      const wingMat = this._getMat(isRockhopper ? '#161e2e' : '#1e293b');
      const wingUnderMat = this._getMat('#f8fafc');
      const beakMat = this._getMat(isRockhopper ? '#dc5336' : '#1e293b', { shininess: 48 });
      const beakStripeMat = this._getMat('#fb923c', { shininess: 52 });
      const footMat = this._getMat(isRockhopper ? '#f48c72' : '#334155');

      root.rotation.order = 'YXZ';
      const bodyMesh = new THREE.Mesh(this._geos.penguinBody, penguinSkin);
      if (isRockhopper) {
        bodyMesh.scale.set(1.03, 0.94, 1.03);
      }
      root.add(bodyMesh);

      // 1) 종별 실제 형태를 살린 매끈한 부리 (황제펭귄: 날렵한 흑청색 부리 + 주황 아랫부리 줄무늬 / 바위뛰기펭귄: 다부진 산호홍색 부리)
      const beakGeo = isRockhopper
        ? (this._geos.rockhopperBeakGeo || this._geos.penguinBeakGeo)
        : this._geos.penguinBeakGeo;
      const beak = new THREE.Mesh(beakGeo, beakMat);
      beak.position.set(0, isRockhopper ? 0.388 : 0.418, 0.242);
      root.add(beak);

      if (!isRockhopper) {
        const lowerPlate = new THREE.Mesh(beakGeo, beakStripeMat);
        lowerPlate.scale.set(0.86, 0.56, 0.94);
        lowerPlate.position.set(0, 0.407, 0.246);
        root.add(lowerPlate);
      }

      // 2) 머리 표면에 매끄럽게 밀착된 자연스러운 눈매 (바위뛰기펭귄은 고유의 루비빛 홍채와 황금빛 눈썹 장식깃!)
      this._addNaturalAnimalEyes(root, this._geos.penguinBody, isRockhopper ? 0.418 : 0.440, 0.185, {
        radius: isRockhopper ? 0.030 : 0.029,
        lidHex: isRockhopper ? '#0f172a' : '#263449',
        irisHex: isRockhopper ? '#b91c1c' : '#111827',
        irisGlow: isRockhopper ? 0.16 : 0.06,
        fallbackX: 0.21
      });

      if (isRockhopper && this._geos.rockhopperCrestGeo) {
        const crestMat = this._getMat('#fde047');
        for (const side of [-1, 1]) {
          for (let f = 0; f < 2; f++) {
            const plume = new THREE.Mesh(this._geos.rockhopperCrestGeo, crestMat);
            plume.scale.set(side * (1.0 - f * 0.12), 0.95 - f * 0.10, 0.95 - f * 0.08);
            plume.position.set(side * 0.145, 0.448 + f * 0.015, 0.195 - f * 0.025);
            plume.rotation.y = side * (0.06 + f * 0.08);
            plume.rotation.z = -side * (0.08 + f * 0.12);
            root.add(plume);
          }
        }
      }

      if (typeof window !== 'undefined' && window.Game && window.Game.FEATURES && window.Game.FEATURES.mochiQuizAndCampfire) {
        if (!this._penguinSantaHatShared) {
          const curvedConeGeo = new THREE.CylinderGeometry(0.012, 0.178, 0.28, 24, 16);
          const cPos = curvedConeGeo.attributes && curvedConeGeo.attributes.position;
          if (cPos && typeof cPos.getX === 'function') {
            for (let vi = 0; vi < cPos.count; vi++) {
              const vx0 = cPos.getX(vi);
              const vy0 = cPos.getY(vi) + 0.14; // 바닥 y=0 ~ 꼭대기 y=0.28
              const vz0 = cPos.getZ(vi);
              const u = Math.max(0, Math.min(1, vy0 / 0.28));
              const nextX = vx0 + 0.095 * Math.pow(u, 1.8);
              const nextY = vy0 - 0.032 * Math.pow(u, 2.2);
              const nextZ = vz0 - 0.045 * Math.pow(u, 1.6);
              cPos.setXYZ(vi, nextX, nextY, nextZ);
            }
            curvedConeGeo.computeVertexNormals();
          }
          this._penguinSantaHatShared = {
            brimGeo: new THREE.TorusGeometry(0.182, 0.048, 14, 28),
            curvedConeGeo,
            pomGeo: new THREE.SphereGeometry(0.058, 14, 12),
            whiteMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 }),
            redMat: new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#9f1239', emissiveIntensity: 0.12, roughness: 0.52 })
          };
        }
        const shHat = this._penguinSantaHatShared;
        const santaHatGroup = new THREE.Group();
        santaHatGroup.position.set(0, isRockhopper ? 0.485 : 0.505, isRockhopper ? 0.012 : 0.015);
        santaHatGroup.rotation.set(-0.10, 0, -0.06);

        const brimMesh = new THREE.Mesh(shHat.brimGeo, shHat.whiteMat);
        brimMesh.rotation.x = Math.PI / 2;
        brimMesh.scale.set(1.02, 1.15, 0.92);
        santaHatGroup.add(brimMesh);

        const hatCone = new THREE.Mesh(shHat.curvedConeGeo, shHat.redMat);
        santaHatGroup.add(hatCone);

        const pomMesh = new THREE.Mesh(shHat.pomGeo, shHat.whiteMat);
        pomMesh.position.set(0.098, 0.245, -0.048);
        santaHatGroup.add(pomMesh);

        santaHatGroup.userData.isSantaHat = true;
        root.add(santaHatGroup);
      }

      // 3) 물속에서는 수평 수중익으로 활짝 펼쳐 날갯짓하고, 얼음 위에서는 단정히 내리는 플리퍼 날개 & 3발가락 물갈퀴 발
      for (const side of [-1, 1]) {
        const wingPiv = new THREE.Group();
        wingPiv.rotation.order = 'YXZ';
        wingPiv.position.set(side * 0.34, 0.06, 0.02);
        const flipper = new THREE.Mesh(this._geos.penguinFlipperGeo, wingMat);
        flipper.scale.set(side * 0.98, 1.0, 0.98);
        wingPiv.add(flipper);

        const underTrim = new THREE.Mesh(this._geos.penguinFlipperGeo, wingUnderMat);
        underTrim.scale.set(side * 0.86, 0.65, 0.84);
        underTrim.position.set(-side * 0.006, -0.006, 0.004);
        wingPiv.add(underTrim);

        // 기본 초기 자세(직립 스탠딩)
        wingPiv.rotation.set(0, 0, -side * 1.16);

        root.add(wingPiv);
        if (side < 0) anim.finL = wingPiv; else anim.finR = wingPiv;

        const footPiv = new THREE.Group();
        footPiv.position.set(side * 0.145, -0.555, 0.05);
        const foot = new THREE.Mesh(this._geos.penguinFootGeo, footMat);
        foot.scale.set(side * 0.95, 1.0, 0.95);
        footPiv.add(foot);
        root.add(footPiv);
        if (side < 0) anim.footL = footPiv; else anim.footR = footPiv;
      }

    } else if (sh === 'dumbo') {
      // =======================================================================
      // 심해 덤보문어(Grimpoteuthis) v661: 불투명 복숭아 우유빛 돔 머리 + 8개 다리 입체 진주 빨판 + 쫑긋한 크림 살구 귀 + 개폐 유영!
      // =======================================================================
      root.rotation.order = 'YXZ';
      const swimTiltGroup = new THREE.Group();
      swimTiltGroup.userData.noAutoCompact = true;
      root.add(swimTiltGroup);
      anim.swimTiltGroup = swimTiltGroup;

      const dumboGeo = this._geos.dumboOctopusGeo;
      const dumboSkin = this._getOctopusSkinMat(spec);
      const suckerPearlMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff7f7'),
        emissive: new THREE.Color('#fde8e8'),
        emissiveIntensity: 0.12,
        roughness: 0.24,
        metalness: 0.02
      });

      const mantleRoot = new THREE.Bone();
      mantleRoot.position.set(0, 0.22, 0);
      const bones = [mantleRoot];
      const octoArms = [];

      for (let k = 0; k < 8; k++) {
        const thetaK = -Math.PI + (k + 0.5) * (Math.PI / 4);
        const sinK = Math.sin(thetaK);
        const cosK = Math.cos(thetaK);

        const baseBone = new THREE.Bone();
        baseBone.rotation.order = 'YXZ';
        baseBone.position.set(sinK * 0.20, -0.13, cosK * 0.20);
        baseBone.rotation.set(0, thetaK, 0);
        baseBone.userData.baseRotY = thetaK;
        mantleRoot.add(baseBone);

        const midBone = new THREE.Bone();
        midBone.rotation.order = 'YXZ';
        midBone.position.set(0, -0.142, 0.094);
        baseBone.add(midBone);

        const tipBone = new THREE.Bone();
        tipBone.rotation.order = 'YXZ';
        tipBone.position.set(0, -0.095, 0.088);
        midBone.add(tipBone);

        // 각 다리 안쪽·아랫면 곡선을 따라 앙증맞게 줄지어 달린 입체 백진주 빨판 구슬 4개
        const midSuckers = [
          [0, -0.032, 0.024, 0.017],
          [0, -0.086, 0.060, 0.016]
        ];
        for (let si = 0; si < midSuckers.length; si++) {
          const [sx, sy, sz, sr] = midSuckers[si];
          const suckerPearl = new THREE.Mesh(this._geos.sphereLow, suckerPearlMat);
          suckerPearl.scale.set(sr, sr * 0.78, sr);
          suckerPearl.position.set(sx, sy, sz);
          midBone.add(suckerPearl);
        }
        const tipSuckers = [
          [0, -0.022, 0.026, 0.015],
          [0, -0.052, 0.062, 0.013]
        ];
        for (let si = 0; si < tipSuckers.length; si++) {
          const [sx, sy, sz, sr] = tipSuckers[si];
          const suckerPearl = new THREE.Mesh(this._geos.sphereLow, suckerPearlMat);
          suckerPearl.scale.set(sr, sr * 0.78, sr);
          suckerPearl.position.set(sx, sy, sz);
          tipBone.add(suckerPearl);
        }

        bones.push(baseBone, midBone, tipBone);
        octoArms.push({ base: baseBone, mid: midBone, tip: tipBone, baseRotY: thetaK });
      }

      const dumboMesh = new THREE.SkinnedMesh(dumboGeo, dumboSkin);
      dumboMesh.frustumCulled = false;
      dumboMesh.add(mantleRoot);
      dumboMesh.updateMatrixWorld(true);
      dumboMesh.bind(new THREE.Skeleton(bones));
      swimTiltGroup.add(dumboMesh);
      anim.mantleRoot = mantleRoot;
      anim.octoArms = octoArms;

      // 벨 호흡과 함께 움직이는 얼굴·귀 부착 앵커 (내부 투명 코어 완전 제거!)
      const bellDecor = new THREE.Group();
      bellDecor.position.set(0, -0.22, 0);
      mantleRoot.add(bellDecor);

      // 불투명하고 포근한 살구-크림 벨벳 2단 관절 귀 지느러미 (머리 양옆 상단에 귀엽게 쫑긋 솟은 각도)
      const earMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f2c2c4'),
        emissive: new THREE.Color('#e8a5a8'),
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.02,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
        side: THREE.DoubleSide
      });
      const earTipMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fae2e2'),
        emissive: new THREE.Color('#e8a5a8'),
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.02,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
        side: THREE.DoubleSide
      });
      for (const side of [-1, 1]) {
        const earBase = new THREE.Group();
        earBase.position.set(side * 0.168, 0.365, 0.015);
        const baseMesh = new THREE.Mesh(this._geos.dumboEarBaseGeo || this._geos.dumboEarGeo, earMat);
        if (side < 0) baseMesh.scale.x = -1;
        baseMesh.rotation.z = side * 0.20;
        earBase.add(baseMesh);

        const earTip = new THREE.Group();
        earTip.position.set(side * 0.162, 0.028, -0.008);
        const tipMesh = new THREE.Mesh(this._geos.dumboEarTipGeo || this._geos.dumboEarGeo, earTipMat);
        if (side < 0) tipMesh.scale.x = -1;
        tipMesh.rotation.z = side * 0.14;
        earTip.add(tipMesh);

        earBase.add(earTip);
        bellDecor.add(earBase);
        if (side < 0) {
          anim.finL = earBase;
          anim.earTipL = earTip;
        } else {
          anim.finR = earBase;
          anim.earTipR = earTip;
        }
      }

      // 초롱초롱하고 맑은 아기 문어 왕방울 흑진주 눈 & 도톰한 살구 눈꺼풀
      this._addNaturalAnimalEyes(bellDecor, dumboGeo, 0.185, 0.215, {
        radius: 0.046,
        lidHex: '#e2aeb0',
        irisHex: '#0f172a',
        pupilHex: '#020617',
        irisGlow: 0.08,
        fallbackX: 0.152
      });

      const blushMat = new THREE.MeshBasicMaterial({
        color: 0xf09ca2,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
      });
      for (const side of [-1, 1]) {
        const blush = new THREE.Mesh(this._geos.sphereLow, blushMat);
        blush.scale.set(0.052, 0.030, 0.020);
        blush.position.set(side * 0.172, 0.132, 0.195);
        blush.rotation.y = side * 0.60;
        bellDecor.add(blush);
      }

    } else if (sh === 'vampiresquid') {
      // =======================================================================
      // [신규 3 · v661] 흡혈오징어(Vampyroteuthis infernalis): 별점 벨벳 망토 + 8줄 다리 능선 & 황금 무지개 우산막 + 끝단 실촉수(Cirri) + 사파이어 눈 + 개폐 유영
      // =======================================================================
      root.rotation.order = 'YXZ';
      const swimTiltGroup = new THREE.Group();
      swimTiltGroup.userData.noAutoCompact = true;
      root.add(swimTiltGroup);
      anim.swimTiltGroup = swimTiltGroup;

      const vampGeo = this._geos.vampireSquidGeo || this._geos.dumboOctopusGeo;
      const vampSkin = this._getOctopusSkinMat(spec);
      const cirrusMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a64642'),
        emissive: new THREE.Color('#591626'),
        emissiveIntensity: 0.18,
        roughness: 0.32,
        metalness: 0.04
      });

      const mantleRoot = new THREE.Bone();
      mantleRoot.position.set(0, 0.22, 0);
      const bones = [mantleRoot];
      const octoArms = [];

      const tipGlowMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffe4e6'),
        emissive: new THREE.Color('#ff2e4c'),
        emissiveIntensity: 1.25,
        roughness: 0.14,
        metalness: 0.05
      });
      const tipHaloMat = new THREE.MeshBasicMaterial({
        color: 0xff2e4c,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      for (let k = 0; k < 8; k++) {
        const thetaK = -Math.PI + (k + 0.5) * (Math.PI / 4);
        const sinK = Math.sin(thetaK);
        const cosK = Math.cos(thetaK);

        const baseBone = new THREE.Bone();
        baseBone.rotation.order = 'YXZ';
        baseBone.position.set(sinK * 0.202, -0.128, cosK * 0.202);
        baseBone.rotation.set(0, thetaK, 0);
        baseBone.userData.baseRotY = thetaK;
        mantleRoot.add(baseBone);

        const midBone = new THREE.Bone();
        midBone.rotation.order = 'YXZ';
        midBone.position.set(0, -0.215, 0.128);
        baseBone.add(midBone);

        const tipBone = new THREE.Bone();
        tipBone.rotation.order = 'YXZ';
        tipBone.position.set(0, -0.190, 0.104);
        midBone.add(tipBone);

        // 우산 꼭짓점 너머로 가늘고 유려하게 뻗어 나오는 실제 흡혈오징어 끝단 채찍 실촉수(Cirri)
        if (this._geos.vampireArmTipGeo) {
          const cirrus = new THREE.Mesh(this._geos.vampireArmTipGeo, cirrusMat);
          cirrus.position.set(0, -0.022, 0.020);
          tipBone.add(cirrus);
        }

        // 실촉수 끝단에 세련되고 섬세한 별빛처럼 맺히는 생체발광 광점(Photophores)
        const orb = new THREE.Mesh(this._geos.sphereLow, tipGlowMat);
        orb.scale.setScalar(0.018);
        orb.position.set(0, -0.232, 0.153);
        orb.userData = { glowRole: 'vamp_orb', glowIdx: k, noAutoCompact: true, baseScale: 0.018 };
        tipBone.add(orb);

        const orbHalo = new THREE.Mesh(this._geos.sphereLow, tipHaloMat);
        orbHalo.scale.setScalar(0.052);
        orbHalo.position.copy(orb.position);
        orbHalo.userData = { glowRole: 'vamp_halo', glowIdx: k, noAutoCompact: true, baseScale: 0.052 };
        tipBone.add(orbHalo);

        bones.push(baseBone, midBone, tipBone);
        octoArms.push({ base: baseBone, mid: midBone, tip: tipBone, baseRotY: thetaK });
      }

      const vampMesh = new THREE.SkinnedMesh(vampGeo, vampSkin);
      vampMesh.frustumCulled = false;
      vampMesh.add(mantleRoot);
      vampMesh.updateMatrixWorld(true);
      vampMesh.bind(new THREE.Skeleton(bones));
      swimTiltGroup.add(vampMesh);
      anim.mantleRoot = mantleRoot;
      anim.octoArms = octoArms;

      const bellDecor = new THREE.Group();
      bellDecor.position.set(0, -0.22, 0);
      mantleRoot.add(bellDecor);

      const vampEarMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8f2937'),
        emissive: new THREE.Color('#4a0e1c'),
        emissiveIntensity: 0.20,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
        roughness: 0.32,
        metalness: 0.05,
        side: THREE.DoubleSide
      });
      for (const side of [-1, 1]) {
        const earBase = new THREE.Group();
        earBase.position.set(side * 0.162, 0.42, -0.01);
        const baseMesh = new THREE.Mesh(this._geos.dumboEarBaseGeo || this._geos.dumboEarGeo, vampEarMat);
        if (side < 0) baseMesh.scale.x = -1;
        earBase.add(baseMesh);

        const earTip = new THREE.Group();
        earTip.position.set(side * 0.165, 0.006, -0.010);
        const tipMesh = new THREE.Mesh(this._geos.dumboEarTipGeo || this._geos.dumboEarGeo, vampEarMat);
        if (side < 0) tipMesh.scale.x = -1;
        earTip.add(tipMesh);

        earBase.add(earTip);
        bellDecor.add(earBase);
        if (side < 0) {
          anim.finL = earBase;
          anim.earTipL = earTip;
        } else {
          anim.finR = earBase;
          anim.earTipR = earTip;
        }
      }

      // 맨틀·다리 경계 옆구리에 빛나는 선명한 코발트·사파이어 블루 원형 보석 눈
      this._addNaturalAnimalEyes(bellDecor, vampGeo, 0.168, 0.195, {
        radius: 0.048,
        lidHex: '#5c1928',
        irisHex: '#3b82f6',
        pupilHex: '#dbeafe',
        irisGlow: 0.78,
        fallbackX: 0.148
      });
      const vampEyeAuraMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      for (const side of [-1, 1]) {
        const eyeAura = new THREE.Mesh(this._geos.sphereLow, vampEyeAuraMat);
        eyeAura.scale.setScalar(0.082);
        eyeAura.position.set(side * 0.150, 0.168, 0.202);
        bellDecor.add(eyeAura);
      }

    } else if (sh === 'octopus') {
      const isWebfoot = spec.id === 'webfootoctopus';
      const isDumbo = false;
      const octoGeo = isWebfoot ? this._geos.webfootOctopusGeo : this._geos.octopusBodyGeo;
      const octoSkin = this._getOctopusSkinMat(spec);

      // 17-Bone 일체형 스켈레톤 (0: 맨틀 루트 + 8개 다리 × [baseBone, tipBone])
      const reach = isWebfoot ? 0.46 : (isDumbo ? 0.35 : 0.66);
      const rootBone = new THREE.Bone();
      rootBone.position.set(0, 0.22, 0);
      const bones = [rootBone];
      const octoArms = [];

      for (let k = 0; k < 8; k++) {
        const thetaK = -Math.PI + (k + 0.5) * (Math.PI / 4);
        const rBase = 0.175;
        const baseBone = new THREE.Bone();
        baseBone.rotation.order = 'YXZ';
        baseBone.position.set(Math.sin(thetaK) * rBase, -0.135, Math.cos(thetaK) * rBase);
        baseBone.rotation.set(0, thetaK, 0);
        baseBone.userData.baseRotY = thetaK;
        rootBone.add(baseBone);

        const tipBone = new THREE.Bone();
        tipBone.rotation.order = 'YXZ';
        tipBone.position.set(0, -0.10, reach * 0.42);
        baseBone.add(tipBone);

        bones.push(baseBone, tipBone);
        octoArms.push({ base: baseBone, tip: tipBone, baseRotY: thetaK });
      }

      root.add(rootBone);
      root.updateMatrixWorld(true);

      const octoMesh = new THREE.SkinnedMesh(octoGeo, octoSkin);
      octoMesh.frustumCulled = false;
      octoMesh.bind(new THREE.Skeleton(bones));
      root.add(octoMesh);
      anim.octoArms = octoArms;

      // 목 뒤쪽 옆선에 작고 자연스럽게 자리 잡은 누두(사이펀)
      const siphon = new THREE.Mesh(this._geos.cone, matP);
      siphon.scale.set(0.065, 0.12, 0.065);
      siphon.rotation.z = -0.62;
      siphon.rotation.x = 0.35;
      siphon.position.set(0.155, 0.165, -0.02);
      root.add(siphon);

      if (isDumbo) {
        // 심해 덤보문어: 아기 코끼리 귀처럼 둥글고 큼직하게 파닥이는 반투명 날개 지느러미!
        const earMat = this._getMat(spec.secondary || '#ffe5ec', { transparent: true, opacity: 0.92, glow: true, doubleSide: true });
        for (const side of [-1, 1]) {
          const ear = new THREE.Group();
          ear.position.set(side * 0.24, 0.39, 0.01);
          const em = new THREE.Mesh(this._geos.dumboEarGeo || this._geos.sweptPectoral, earMat);
          if (side < 0) em.rotation.z = Math.PI;
          em.scale.set(1.12, 1.18, 1.08);
          ear.add(em);
          root.add(ear);
          if (side < 0) anim.finL = ear; else anim.finR = ear;
        }
      }

      const eyeX = isWebfoot ? 0.118 : (isDumbo ? 0.152 : 0.122);
      const eyeY = isDumbo ? 0.195 : 0.192;
      const eyeZ = isDumbo ? 0.188 : 0.158;
      const irisHex = spec.id === 'crystal_cave_octopus' ? '#a5f3fc' : (isDumbo ? '#fff1f2' : '#fef3c7');
      this._addCephalopodEyes(root, eyeX, eyeY, eyeZ, isDumbo ? 0.86 : 0.92, irisHex);

    } else if (sh === 'combjelly') {
      // =======================================================================
      // [신규 2] 무지개 빗해파리(Ctenophore): 8줄 실시간 일곱 빛깔 네온 섬모 파동 셰이더 + 반투명 수정 타원체 + 2가닥 깃털 촉수
      // =======================================================================
      const combMat = this._getCombJellyShaderMat();
      const bellGrp = new THREE.Group();
      const bodyMesh = new THREE.Mesh(this._geos.combJellyBodyGeo, combMat);
      bodyMesh.renderOrder = 2;
      bellGrp.add(bodyMesh);

      // 투명 수정 몸통 한가운데 은은하게 빛나는 생체 코어 필라멘트 & 보랏빛·민트 소프트 발광 오라
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const innerCore = new THREE.Mesh(this._geos.sphereLow, coreMat);
      innerCore.scale.set(0.14, 0.42, 0.12);
      innerCore.position.set(0, 0.04, 0);
      innerCore.userData = {
        glowRole: 'comb_core',
        baseScale: [0.14, 0.42, 0.12],
        baseOpacity: 0.36,
        baseColorHex: 0xa5f3fc
      };
      bellGrp.add(innerCore);

      const combAura = new THREE.Mesh(
        this._geos.sphereLow,
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      combAura.scale.set(0.28, 0.56, 0.24);
      combAura.position.set(0, 0.02, 0);
      combAura.userData = {
        glowRole: 'comb_aurora',
        baseScale: [0.28, 0.56, 0.24],
        baseOpacity: 0.24,
        baseColorHex: 0xc084fc
      };
      bellGrp.add(combAura);

      root.add(bellGrp);
      anim.bell = bellGrp;
      anim.bellBaseScale = [1.0, 1.0, 1.0];

      // 아래로 길고 우아하게 나부끼는 반투명 네온 깃털 촉수 2가닥
      const tentMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#bae6fd'),
        emissive: new THREE.Color('#f472b6'),
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.56,
        roughness: 0.15,
        depthWrite: false
      });
      const tents = [];
      for (const side of [-1, 1]) {
        const tp = new THREE.Group();
        tp.position.set(side * 0.11, -0.34, 0);
        const tm = new THREE.Mesh(this._geos.sinuousTentacle, tentMat);
        tm.scale.set(0.45, 0.92, 0.45);
        tm.rotation.x = Math.PI * 0.5;
        tm.rotation.z = side * 0.18;
        tp.add(tm);
        root.add(tp);
        tents.push(tp);
      }
      anim.tentacles = tents;

    } else if (sh === 'squid') {
      if (false) {
        // 갑오징어·한치·무늬오징어 전용 유선형 맨틀 + 화살촉/치마 지느러미 + 촉수!
        const isCuttle = spec.id === 'cuttlefish';
        const isBigfin = spec.id === 'bigfinsquid';
        const mantleSkin = isBigfin
          ? this._getMat(spec.primary, { transparent: true, opacity: 0.82, glow: true, shininess: 95 })
          : this._getSkinMat(spec, 'top');
        const mantle = new THREE.Mesh(this._geos.squidMantle, mantleSkin);
        if (isCuttle) {
          mantle.scale.set(1.34, 0.72, 0.88);
        }
        root.add(mantle);

        if (isCuttle) {
          // 갑오징어 고유: 몸통 둘레 전체를 감싸 너울거리는 물결 치마 지느러미(Undulating Skirt)
          const skirt = new THREE.Mesh(this._geos.cuttleSkirtGeo, finMat);
          skirt.scale.set(1.06, 1.0, 0.96);
          skirt.position.set(0, 0, -0.02);
          root.add(skirt);
        }

        for (const side of [-1, 1]) {
          const fp = new THREE.Group();
          fp.position.set(side * (isCuttle ? 0.28 : 0.18), 0.02, isCuttle ? -0.10 : -0.22);
          const fin = new THREE.Mesh(this._geos.rayWingBlade, finMat);
          const zSpan = isCuttle ? 1.05 : (isBigfin ? 1.06 : 0.95);
          fin.scale.set(side * (isBigfin ? 0.56 : 0.46), isBigfin ? 0.85 : 0.8, zSpan);
          fp.add(fin);
          root.add(fp);
          if (side < 0) anim.finL = fp; else anim.finR = fp;
        }

        const head = new THREE.Mesh(this._geos.sphereLow, matP);
        head.scale.set(0.46, 0.40, 0.42);
        head.position.set(0, 0, isCuttle ? 0.58 : 0.66);
        root.add(head);

        const eyeIris = isBigfin ? '#34d399' : '#fef08a';
        this._addCuteEyes(head, 0.42, 0.08, 0.16, 1.65, eyeIris);

        if (isBigfin) {
          const ringMat = this._getMat('#34d399', { glow: true });
          for (const side of [-1, 1]) {
            const eyeRing = new THREE.Mesh(this._geos.torus, ringMat);
            eyeRing.scale.setScalar(0.36);
            eyeRing.rotation.y = Math.PI / 2;
            eyeRing.position.set(side * 0.44, 0.08, 0.16);
            head.add(eyeRing);
          }
        }

        const tents = [];
        for (let t = 0; t < 6; t++) {
          const tp = new THREE.Group();
          const a = (t / 6) * Math.PI * 2;
          tp.position.set(Math.cos(a) * (isCuttle ? 0.10 : 0.12), Math.sin(a) * (isCuttle ? 0.08 : 0.10), isCuttle ? 0.74 : 0.82);
          const arm = new THREE.Mesh(this._geos.sinuousTentacle, matS);
          arm.scale.setScalar(isCuttle ? 0.45 : 0.68);
          arm.rotation.y = -Math.PI / 2;
          arm.rotation.x = 0.55;
          tp.add(arm);
          root.add(tp);
          tents.push(tp);
        }
        anim.tentacles = tents;
      }

    } else if (sh === 'jellyfish' || sh === 'clione') {
      const transMat = this._getMat(spec.primary, { transparent: true, opacity: 0.74, glow: true, doubleSide: true, shininess: 95 });
      if (sh === 'clione') {
        // 바다천사 클리오네(v664): 맑은 얼음 반투명 외피(우유빛 아이스 림) + 자체발광 루비·주황 소프트 코어 + 뾰족 삼각 천사 날개!
        const bodySkin = this._getClioneSkinMat(false);
        const wingSkin = this._getClioneSkinMat(true);
        const body = new THREE.Mesh(this._geos.clioneBodyGeo || this._geos.squidMantle, bodySkin);
        body.renderOrder = 2;
        root.add(body);

        // ① 머리 속 자체발광 루비 구강 코어 & 소프트 헤일로 (어둠 속 회색 탁함 0%)
        const headCore = new THREE.Mesh(
          this._geos.sphereLow,
          new THREE.MeshBasicMaterial({
            color: 0xff3b5c,
            transparent: true,
            opacity: 0.86,
            depthWrite: false
          })
        );
        headCore.scale.set(0.058, 0.055, 0.052);
        headCore.position.set(0, 0.345, 0);
        headCore.renderOrder = 1;
        root.add(headCore);

        const headHalo = new THREE.Mesh(
          this._geos.sphereLow,
          new THREE.MeshBasicMaterial({
            color: 0xff758f,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        headHalo.scale.set(0.105, 0.095, 0.095);
        headHalo.position.set(0, 0.345, 0);
        headHalo.renderOrder = 1;
        root.add(headHalo);

        // ② 목 아래 상부 가슴(y = +0.065) 자체발광 오렌지-코랄 하트 코어 + 밝은 귤빛 중심핵 + 소프트 글로우
        const chestCore = new THREE.Mesh(
          this._geos.sphereLow,
          new THREE.MeshBasicMaterial({
            color: 0xff6b2b,
            transparent: true,
            opacity: 0.90,
            depthWrite: false
          })
        );
        chestCore.scale.set(0.088, 0.122, 0.080);
        chestCore.position.set(0, 0.065, 0);
        chestCore.renderOrder = 1;
        chestCore.userData = { glowRole: 'clione_core', noAutoCompact: true, baseScale: [0.088, 0.122, 0.080] };

        const chestInnerNucleus = new THREE.Mesh(
          this._geos.sphereLow,
          new THREE.MeshBasicMaterial({
            color: 0xffb347,
            transparent: true,
            opacity: 0.85,
            depthWrite: false
          })
        );
        chestInnerNucleus.scale.set(0.052 / 0.088, 0.075 / 0.122, 0.048 / 0.080);
        chestInnerNucleus.renderOrder = 1;
        chestCore.add(chestInnerNucleus);
        root.add(chestCore);

        const clioneHalo = new THREE.Mesh(
          this._geos.sphereLow,
          new THREE.MeshBasicMaterial({
            color: 0xff7b39,
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        clioneHalo.scale.setScalar(0.185);
        clioneHalo.position.set(0, 0.065, 0);
        clioneHalo.renderOrder = 1;
        clioneHalo.userData = { glowRole: 'clione_halo', noAutoCompact: true, baseScale: 0.185 };
        root.add(clioneHalo);

        // 잘록한 목 바로 아래 양 어깨(y = +0.12)에서 8자 노젓기로 파닥이는 뾰족 삼각 천사 날개(익족)
        for (const side of [-1, 1]) {
          const wp = new THREE.Group();
          wp.position.set(side * 0.112, 0.12, 0.008);
          const wingGeo = side > 0
            ? (this._geos.clioneWingGeo || this._geos.sweptPectoral)
            : (this._geos.clioneWingGeoL || this._geos.sweptPectoral);
          const w = new THREE.Mesh(wingGeo, wingSkin);
          w.renderOrder = 2;
          wp.add(w);
          root.add(wp);
          if (side < 0) anim.finL = wp; else anim.finR = wp;
        }
      } else {
        // 해파리 3종(커튼원양해파리·보름달물해파리·심해 유령 여왕해파리):
        // 16연엽 스캘럽 반투명 우산 갓 + 내부 발광 기관 + 4-본 수직 S-파동 GPU 스키닝 쉬폰 레이스 구완 & 미세 실촉수!
        const isMoon = spec.id === 'moonjelly';
        const isQueen = spec.id === 'phantom_queen_jelly';
        const bellGeo = isMoon
          ? this._geos.moonJellyBellGeo
          : (isQueen ? this._geos.queenJellyBellGeo : this._geos.nettleJellyBellGeo);
        const pack = isMoon
          ? this._geos.moonJellyPack
          : (isQueen ? this._geos.queenJellyPack : this._geos.nettleJellyPack);

        const bellMat = this._getJellyBellMat(spec);
        const bell = new THREE.Mesh(bellGeo || this._geos.dome, bellMat);
        const bellBase = isMoon ? [1.14, 1.0, 1.14] : (isQueen ? [1.18, 1.12, 1.18] : [1.14, 1.06, 1.14]);
        bell.scale.set(bellBase[0], bellBase[1], bellBase[2]);
        bell.renderOrder = 2;
        root.add(bell);
        anim.bell = bell;
        anim.bellBaseScale = bellBase;

        const cloverMat = this._getMat(isQueen ? '#22d3ee' : spec.secondary, { glow: true, transparent: true, opacity: isMoon ? 0.88 : (isQueen ? 0.82 : 0.72) });
        if (isMoon) {
          // 보름달물해파리의 상징: 투명 우산 한가운데 선명하게 비치는 보랏빛 네잎클로버(말굽형 생식선) 4개!
          for (let c = 0; c < 4; c++) {
            const ca = (c / 4) * Math.PI * 2 + Math.PI / 4;
            const ring = new THREE.Mesh(this._geos.torus, cloverMat);
            ring.scale.set(0.20, 0.20, 0.16);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(Math.cos(ca) * 0.135, 0.145, Math.sin(ca) * 0.135);
            bell.add(ring);
          }
        } else {
          // 커튼원양해파리·여왕해파리: 우산 안쪽 은은하게 빛나는 중심 구병(Manubrium) 코어
          const core = new THREE.Mesh(this._geos.sphereLow, cloverMat);
          core.scale.set(0.18, 0.14, 0.18);
          core.position.set(0, 0.14, 0);
          bell.add(core);

          if (isQueen) {
            const queenAurora = new THREE.Mesh(
              this._geos.sphereLow,
              new THREE.MeshBasicMaterial({
                color: 0x22d3ee,
                transparent: true,
                opacity: 0.34,
                depthWrite: false,
                blending: THREE.AdditiveBlending
              })
            );
            queenAurora.scale.setScalar(0.48);
            queenAurora.position.set(0, 0.12, 0);
            queenAurora.userData = { glowRole: 'queen_aurora', noAutoCompact: true, baseScale: 0.48 };
            bell.add(queenAurora);
          }
        }

        const oralMat = this._getJellyVeilMat(spec, false);
        const filMat = this._getJellyVeilMat(spec, true);
        if (pack && THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton) {
          const by = pack.boneY;
          const b0 = new THREE.Bone(); b0.position.set(0, by[0], 0);
          const b1 = new THREE.Bone(); b1.position.set(0, by[1] - by[0], 0);
          const b2 = new THREE.Bone(); b2.position.set(0, by[2] - by[1], 0);
          const b3 = new THREE.Bone(); b3.position.set(0, by[3] - by[2], 0);
          b0.add(b1); b1.add(b2); b2.add(b3);

          const bones = [b0, b1, b2, b3];
          const oralMesh = new THREE.SkinnedMesh(pack.oralGeo, oralMat);
          oralMesh.frustumCulled = false;
          oralMesh.renderOrder = 1;
          oralMesh.add(b0);
          oralMesh.updateMatrixWorld(true);
          const skeleton = new THREE.Skeleton(bones);
          oralMesh.bind(skeleton);
          root.add(oralMesh);

          const filMesh = new THREE.SkinnedMesh(pack.filGeo, filMat);
          filMesh.frustumCulled = false;
          filMesh.renderOrder = 1;
          filMesh.bind(skeleton, oralMesh.bindMatrix);
          root.add(filMesh);

          anim.jellyWaveBones = bones;
        } else if (pack) {
          root.add(new THREE.Mesh(pack.oralGeo, oralMat));
          root.add(new THREE.Mesh(pack.filGeo, filMat));
        }
      }

    } else if (sh === 'manta' || sh === 'ray') {
      // 만타가오리·오로라황제만타·매가오리·노랑가오리·참홍어:
      // 어깨 절단선 없는 일체형 5-본 GPU 스키닝 마름모 수중익 + 정밀 세팔릭 혼(두각) + 상하 분리 아가미·어깨무늬 UV + 바늘 테이퍼 채찍 꼬리!
      const isEagle = spec.id === 'spottedeagle';
      const isTrueManta = sh === 'manta' && !isEagle;
      const isAurora = spec.id === 'aurora_emperor_manta';
      const raySkin = this._getRaySkinMat(spec);
      const wingGeo = isTrueManta
        ? this._geos.mantaWingBodyGeo
        : (isEagle ? this._geos.eagleRayBodyGeo : this._geos.stingrayBodyGeo);

      const ud = (wingGeo && wingGeo.userData) || { w1X: 0.28, w2StepX: 0.40 };
      let headAnchor = root;

      if (THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton && wingGeo && wingGeo.attributes && wingGeo.attributes.skinWeight) {
        const bCenter = new THREE.Bone(); bCenter.position.set(0, 0, 0);
        const bWL1 = new THREE.Bone(); bWL1.position.set(-ud.w1X, 0, 0);
        const bWL2 = new THREE.Bone(); bWL2.position.set(-ud.w2StepX, 0, 0);
        const bWR1 = new THREE.Bone(); bWR1.position.set(ud.w1X, 0, 0);
        const bWR2 = new THREE.Bone(); bWR2.position.set(ud.w2StepX, 0, 0);
        bCenter.add(bWL1); bWL1.add(bWL2);
        bCenter.add(bWR1); bWR1.add(bWR2);

        const skinnedDisc = new THREE.SkinnedMesh(wingGeo, raySkin);
        skinnedDisc.frustumCulled = false;
        skinnedDisc.add(bCenter);
        skinnedDisc.updateMatrixWorld(true);
        const skeleton = new THREE.Skeleton([bCenter, bWL1, bWL2, bWR1, bWR2]);
        skinnedDisc.bind(skeleton);
        root.add(skinnedDisc);

        anim.finL = bWL1;
        anim.finR = bWR1;
        anim.wingTipL = bWL2;
        anim.wingTipR = bWR2;
        headAnchor = bCenter;
      } else {
        root.add(new THREE.Mesh(wingGeo || this._geos.rayDisc, raySkin));
      }

      if (isTrueManta) {
        // 1) 입 양옆을 우아하게 감싸며 앞으로 말려 뻗은 실제 만타 세팔릭 로브(머리지느러미 두각) 한 쌍
        if (this._geos.mantaHornGeoL && this._geos.mantaHornGeoR) {
          headAnchor.add(new THREE.Mesh(this._geos.mantaHornGeoL, raySkin));
          headAnchor.add(new THREE.Mesh(this._geos.mantaHornGeoR, raySkin));
        }
        // 2) 두각 사이에 넓게 열린 만타가오리 고유의 정면 여과섭식 구강(Terminal Mouth) — 날개 몸통 안쪽으로 깊숙이 배치해 매끈한 외형 유지
        const mouthInsideMat = this._getMat('#0b111b');
        const mouthCav = new THREE.Mesh(this._geos.sphereLow, mouthInsideMat);
        mouthCav.scale.set(0.22, 0.022, 0.035);
        mouthCav.position.set(0, -0.005, 0.39);
        headAnchor.add(mouthCav);

        // 3) 세팔릭 혼 기저부 바깥 옆면에 자연스럽게 자리한 실제 만타 측면 흑진주 눈매 (단 한 쌍)
        this._addCetaceanEyes(headAnchor, wingGeo, 0.008, 0.415, 0.68, 1.0, 1.0, 1.0);
      } else if (isEagle) {
        // 매가오리 두상 측면 눈매
        this._addCetaceanEyes(headAnchor, wingGeo, 0.022, 0.48, 0.68, 1.0, 1.0, 1.0);
      } else {
        // 노랑가오리·참홍어 저서성 상면 안와 눈매
        this._addCuteEyes(headAnchor, 0.105, 0.066, 0.26, 0.50, '#fef3c7');
      }

      // 꼬리 기저부의 단정한 소형 등지느러미 + 한 쌍의 배지느러미(Pelvic lobes) + 바늘처럼 매끈하게 가늘어지는 채찍 꼬리!
      const tailDarkMat = this._getMat(sh === 'manta' ? '#162742' : spec.primary);
      if (sh === 'manta') {
        const dFin = new THREE.Mesh(this._geos.falcateDorsal, tailDarkMat);
        dFin.scale.set(0.28, 0.24, 0.30);
        dFin.position.set(0, 0.042, -0.56);
        headAnchor.add(dFin);

        for (const side of [-1, 1]) {
          const pelv = new THREE.Mesh(this._geos.sweptPectoral, tailDarkMat);
          pelv.scale.set(side * 0.18, 0.75, 0.24);
          pelv.position.set(side * 0.075, -0.012, -0.60);
          pelv.rotation.y = side * 0.42;
          headAnchor.add(pelv);
        }
      }
      const whipTailGeo = sh === 'manta' ? this._geos.mantaWhipTailGeo : this._geos.rayWhipTailGeo;
      if (whipTailGeo) {
        headAnchor.add(new THREE.Mesh(whipTailGeo, tailDarkMat));
      }

    } else if (sh === 'turtle') {
      // =======================================================================
      // 바다거북 4종(장수거북·푸른바다거북·붉은바다거북·알비노 바다거북) 실사급 조형:
      // 7-능선 일체형 눈물방울 가죽 등갑(장수거북) / 33매 귀갑 갑판 유선형 등갑 + 다각형 비늘 모자이크 날개 & 매부리 두상!
      // =======================================================================
      const isLeatherback = spec.id === 'leatherback';
      const isAlbino = spec.id === 'albino_sea_turtle';

      const carapaceGeo = isLeatherback
        ? (this._geos.leatherbackCarapaceGeo || this._geos.turtleCarapace)
        : (this._geos.seaTurtleCarapaceGeo || this._geos.turtleCarapace);
      const carapaceMat = isLeatherback
        ? this._getLeatherbackSkinMat('carapace')
        : this._getSeaTurtleCarapaceMat(spec);
      const limbSkinMat = isLeatherback
        ? this._getLeatherbackSkinMat('flipper')
        : this._getSeaTurtleScaleSkinMat(spec);
      const plastronMat = isLeatherback
        ? this._getLeatherbackSkinMat('plastron')
        : this._getSeaTurtlePlastronMat(spec);

      const shell = new THREE.Mesh(carapaceGeo, carapaceMat);
      root.add(shell);

      if (isAlbino) {
        const pearlHalo = new THREE.Mesh(
          carapaceGeo,
          this._getMat('#ffe5ec', { glow: true, transparent: true, opacity: 0.20 })
        );
        pearlHalo.scale.setScalar(1.022);
        root.add(pearlHalo);
      }

      // 등갑 아랫면에 빈틈없이 맞물리는 유선형 방패 배갑(Plastron)
      const plastron = new THREE.Mesh(this._geos.seaTurtlePlastronGeo || this._geos.sphereLow, plastronMat);
      if (!this._geos.seaTurtlePlastronGeo) {
        plastron.scale.set(0.88, 0.14, 1.08);
        plastron.position.y = -0.06;
      }
      root.add(plastron);

      // 등갑 앞 오목 홈에서 자연스럽게 이어지는 원통형 목 + 매부리 주둥이 두상 + 안와 밀착 눈매
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.012, isLeatherback ? 0.54 : 0.51);
      const headMesh = new THREE.Mesh(this._geos.seaTurtleHeadGeo || this._geos.pufferBody, limbSkinMat);
      if (isLeatherback) {
        headMesh.scale.set(1.08, 1.06, 1.04);
      }
      headPivot.add(headMesh);

      this._addNaturalAnimalEyes(headPivot, this._geos.seaTurtleHeadGeo, 0.032, 0.195, {
        radius: isLeatherback ? 0.029 : 0.027,
        lidHex: isLeatherback ? '#1b232c' : (isAlbino ? '#f4b8c8' : '#33261a'),
        irisHex: isAlbino ? '#e11d48' : '#1a130d',
        pupilHex: '#05070b',
        irisGlow: isAlbino ? 0.24 : 0.06,
        fallbackX: 0.088
      });
      root.add(headPivot);
      anim.headPivot = headPivot;

      // 몸통 어깨·엉덩이 안쪽 깊숙이 빈틈없이 밀착 연결된 수중 비행 앞지느러미 & 방향타 패들형 뒷지느러미
      const frontWingScale = isLeatherback ? 1.24 : 1.04;
      const shoulderX = isLeatherback ? 0.34 : 0.31;
      const shoulderZ = isLeatherback ? 0.29 : 0.26;
      const hipX = isLeatherback ? 0.15 : 0.16;
      const hipZ = isLeatherback ? -0.54 : -0.46;

      for (const side of [-1, 1]) {
        const fp = new THREE.Group();
        fp.position.set(side * shoulderX, -0.016, shoulderZ);
        const fGeo = side > 0
          ? (this._geos.seaTurtleFrontFlipperGeo || this._geos.sweptPectoral)
          : (this._geos.seaTurtleFrontFlipperGeoL || this._geos.sweptPectoral);
        const fl = new THREE.Mesh(fGeo, limbSkinMat);
        fl.scale.setScalar(frontWingScale);
        fp.add(fl);
        fp.userData.baseX = fp.position.x;
        root.add(fp);
        if (side < 0) anim.finL = fp; else anim.finR = fp;

        const rp = new THREE.Group();
        rp.position.set(side * hipX, -0.022, hipZ);
        rp.rotation.y = -side * 0.22;
        const rGeo = side > 0
          ? (this._geos.seaTurtleRearFlipperGeo || this._geos.sweptPectoral)
          : (this._geos.seaTurtleRearFlipperGeoL || this._geos.sweptPectoral);
        const rear = new THREE.Mesh(rGeo, limbSkinMat);
        rear.scale.setScalar(isLeatherback ? 1.06 : 1.0);
        rp.add(rear);
        root.add(rp);
        if (side < 0) anim.pelvicL = rp; else anim.pelvicR = rp;
      }

      // 뒷갑판 아래 단정히 뻗은 짧은 바다거북 꼬리
      const shortTail = new THREE.Mesh(this._geos.cone, limbSkinMat);
      shortTail.scale.set(0.11, 0.20, 0.11);
      shortTail.rotation.x = -Math.PI * 0.52;
      shortTail.position.set(0, -0.028, isLeatherback ? -0.84 : -0.70);
      root.add(shortTail);

    } else if (sh === 'starfish' || sh === 'urchin' || sh === 'shell' || sh === 'cucumber' || sh === 'nudibranch') {
      const topSkin = this._getSkinMat(spec, 'top');
      if (sh === 'starfish') {
        const star = new THREE.Mesh(this._geos.starfishGeo, topSkin);
        star.scale.set(1.15, 1.35, 1.15);
        star.position.y = 0.08;
        root.add(star);
      } else if (sh === 'urchin') {
        const core = new THREE.Mesh(this._geos.sphere, matP);
        core.scale.set(0.68, 0.54, 0.68);
        core.position.y = 0.20;
        root.add(core);
        for (let i = 0; i < 24; i++) {
          const phi = Math.acos(1 - (i + 0.5) / 24);
          const theta = i * 2.39996;
          const sp = new THREE.Mesh(this._geos.cone, matS);
          sp.scale.set(0.09, 0.62, 0.09);
          const dx = Math.sin(phi) * Math.cos(theta);
          const dy = Math.abs(Math.cos(phi)) * 0.85 + 0.15;
          const dz = Math.sin(phi) * Math.sin(theta);
          sp.position.set(dx * 0.26, 0.20 + dy * 0.22, dz * 0.26);
          sp.lookAt(dx * 2, 0.20 + dy * 2, dz * 2);
          sp.rotateX(Math.PI / 2);
          root.add(sp);
        }
      } else if (sh === 'nudibranch') {
        const b = new THREE.Mesh(this._geos.pufferBody, topSkin);
        b.scale.set(0.76, 0.54, 0.96);
        b.position.y = 0.18;
        root.add(b);

        for (const side of [-1, 1]) {
          // 귀여운 토끼 귀 감각돌기(촉각)
          const ear = new THREE.Mesh(this._geos.capsule, matS);
          ear.scale.set(0.28, 0.42, 0.28);
          ear.rotation.z = -side * 0.22;
          ear.rotation.x = 0.20;
          ear.position.set(side * 0.15, 0.44, 0.30);
          root.add(ear);

          if (spec.id === 'bluedragon') {
            // 파란갯민숭달팽이(글라우쿠스) 푸른 천사 날개 돌기!
            const wp = new THREE.Group();
            wp.position.set(side * 0.28, 0.18, 0.06);
            const wf = new THREE.Mesh(this._geos.featherFin, finMat);
            wf.scale.set(side * 0.95, 1.0, 1.05);
            wp.add(wf);
            root.add(wp);
            if (side < 0) anim.finL = wp; else anim.finR = wp;
          }
        }
        // 등 뒤 아가미 꽃송이
        const flower = new THREE.Mesh(this._geos.starfishGeo, matS);
        flower.scale.setScalar(0.36);
        flower.position.set(0, 0.38, -0.28);
        root.add(flower);
      } else if (sh === 'cucumber') {
        const body = new THREE.Mesh(this._geos.fusiformBody, topSkin);
        body.scale.set(0.85, 0.56, 0.88);
        body.position.y = 0.16;
        root.add(body);
        for (let k = 0; k < 8; k++) {
          const bump = new THREE.Mesh(this._geos.cone, matS);
          bump.scale.set(0.18, 0.22, 0.18);
          bump.position.set(((k % 2) - 0.5) * 0.26, 0.34, 0.36 - k * 0.10);
          root.add(bump);
        }
      } else {
        // 전복·가리비 정밀 조개껍데기
        const bottomValve = new THREE.Mesh(this._geos.scallopShellGeo, topSkin);
        bottomValve.position.y = 0.08;
        root.add(bottomValve);
        if (spec.id === 'scallop') {
          const topPivot = new THREE.Group();
          topPivot.position.set(0, 0.12, -0.32);
          const topValve = new THREE.Mesh(this._geos.scallopShellGeo, topSkin);
          topValve.position.z = 0.32;
          topPivot.add(topValve);
          topPivot.rotation.x = -0.22;
          root.add(topPivot);
          anim.tailPivot = topPivot;
        } else {
          // 참전복 숨구멍 줄 디테일
          for (let h = 0; h < 5; h++) {
            const pore = new THREE.Mesh(this._geos.torus, matS);
            pore.scale.setScalar(0.09);
            pore.rotation.x = Math.PI / 2;
            pore.position.set(-0.18 + h * 0.06, 0.14, -0.10 + h * 0.09);
            root.add(pore);
          }
        }
      }

    } else if (sh && sh.startsWith('coral_')) {
      // 도감 수집용 바닷속 정착 산호 16종: 종별 고유 3D 실루엣과 투톤 생장점·반투명 질감 구현
      const isDeepCoral = spec.depthZone === 'deep';
      const rockMat = this._getCoralTexMat(isDeepCoral ? '#9fc5dc' : '#c2dff0', 'rock', false);
      const isPlateType = (sh === 'coral_table' || sh === 'coral_lotus' || sh === 'coral_flowerbed');
      const modeP = isPlateType ? 'plate' : (sh === 'coral_tube' ? 'tube' : (sh === 'coral_brain' ? 'brain' : (sh === 'coral_bubble' ? 'glossy' : 'polyp')));
      const modeS = isPlateType ? 'plate' : (sh === 'coral_brain' ? 'brain' : (sh === 'coral_bubble' ? 'glossy' : 'polyp'));
      const coralMatP = this._getCoralTexMat(spec.primary, modeP, isGlow);
      const coralMatS = this._getCoralTexMat(spec.secondary, modeS, isGlow || (spec.pattern === 'glow' && isDeepCoral));
      const shiftFn = (this.world && typeof this.world._shiftCoralHex === 'function')
        ? this.world._shiftCoralHex.bind(this.world)
        : ((hx) => hx);
      const tipPearlMat = this._getCoralTexMat(shiftFn(spec.secondary, 1.08), isPlateType ? 'plate' : 'polyp', true, {
        emissiveScale: 0.36
      });
      const starGeo = this._geos.coralPolypStarGeo || this._geos.sphereLow;
      const roseGeo = this._geos.coralRoseScrollGeo || this._geos.coralScrollPlateGeo;

      const baseRock = new THREE.Mesh(this._geos.coralRockBaseGeo || this._geos.sphereLow, rockMat);
      baseRock.scale.set(0.84, 0.68, 0.80);
      baseRock.position.y = -0.14;
      root.add(baseRock);

      const swayGroup = new THREE.Group();
      swayGroup.position.y = 0.06;
      root.add(swayGroup);
      anim.tailPivot = swayGroup;

      if (spec.id === 'jejublackcoral') {
        // 제주 해송산호(Sea Pine): 짙은 흑갈색 분재 줄기·가지 + 뽀얀 살구빛 솔잎 클러스터 구름(5~6단)
        baseRock.scale.set(0.76, 0.54, 0.72);
        const barkMat = this._getCoralTexMat('#4a2520', 'polyp', false, {
          keepTone: true,
          emissiveScale: 0.08
        });
        const pineCreamMat = this._getCoralTexMat('#fff1e6', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.34
        });

        const stem = new THREE.Mesh(this._geos.coralFingerLobeGeo, barkMat);
        stem.scale.set(0.95, 0.56, 0.90);
        stem.position.y = -0.02;
        stem.rotation.z = 0.14;
        swayGroup.add(stem);

        const limbs = [
          { pos: [0.00, 0.14, 0.00], rot: [0.06, 0.2, 0.08], sx: 1.0, sc: 1.05, cloudY: 0.62, cloudX: 0.14, cloudZ: 0.02, cr: 1.15 },
          { pos: [-0.04, 0.16, 0.03], rot: [0.16, 0.9, 0.56], sx: -1.0, sc: 0.88, cloudY: 0.44, cloudX: -0.26, cloudZ: 0.18, cr: 0.96 },
          { pos: [0.05, 0.18, -0.02], rot: [-0.14, 2.5, -0.52], sx: 1.0, sc: 0.92, cloudY: 0.48, cloudX: 0.28, cloudZ: -0.14, cr: 1.00 },
          { pos: [-0.03, 0.12, -0.04], rot: [-0.26, 3.8, 0.44], sx: -1.0, sc: 0.76, cloudY: 0.34, cloudX: -0.22, cloudZ: -0.22, cr: 0.84 },
          { pos: [0.04, 0.13, 0.05], rot: [0.28, 5.2, -0.46], sx: 1.0, sc: 0.78, cloudY: 0.36, cloudX: 0.22, cloudZ: 0.20, cr: 0.86 },
          { pos: [0.00, 0.24, 0.00], rot: [0.02, 1.4, -0.18], sx: -1.0, sc: 0.74, cloudY: 0.70, cloudX: -0.04, cloudZ: -0.04, cr: 0.92 }
        ];
        limbs.forEach((lb, lIdx) => {
          const arm = new THREE.Mesh(this._geos.coralAntlerGeo, barkMat);
          arm.scale.set(lb.sx * lb.sc * 0.92, lb.sc, lb.sc * 0.92);
          arm.position.set(lb.pos[0], lb.pos[1], lb.pos[2]);
          arm.rotation.set(lb.rot[0], lb.rot[1], lb.rot[2]);
          swayGroup.add(arm);

          // 각 가지 끝단 솔잎 클러스터 구름(Flattened Pine-Needle Tuft Clouds)
          const tuftOffsets = [
            [0.00, 0.00, 0.00, 1.00],
            [-0.075, -0.015, 0.045, 0.76],
            [0.075, -0.012, -0.040, 0.74],
            [0.01, 0.038, 0.02, 0.68]
          ];
          tuftOffsets.forEach(([ox, oy, oz, tSc], tIdx) => {
            const mat = tIdx === 3 ? pineCreamMat : ((lIdx + tIdx) % 2 === 0 ? coralMatP : coralMatS);
            const puff = new THREE.Mesh(this._geos.sphereLow, mat);
            puff.scale.set(0.145 * lb.cr * tSc, 0.068 * lb.cr * tSc, 0.125 * lb.cr * tSc);
            puff.position.set(lb.cloudX + ox * lb.cr, lb.cloudY + oy * lb.cr, lb.cloudZ + oz * lb.cr);
            puff.rotation.y = lIdx * 0.9 + tIdx * 0.7;
            swayGroup.add(puff);
          });
          const crownPad = new THREE.Mesh(starGeo, coralMatS);
          crownPad.scale.set(0.68 * lb.cr, 0.42 * lb.cr, 0.68 * lb.cr);
          crownPad.position.set(lb.cloudX, lb.cloudY + 0.025, lb.cloudZ);
          crownPad.rotation.y = lIdx * 1.1;
          swayGroup.add(crownPad);
        });

      } else if (sh === 'coral_soft') {
        // 연산호 3종 (분홍바다맨드라미 · 제주 자색수지맨드라미 · 남해 밤수지맨드라미):
        // 반투명 파스텔 수지 기둥 -> 중간 가지 -> 끝단 황금/진주 별꽃 폴립 왕관(3단 색감 대비)
        const isPlum = spec.id === 'jeju_plum_coral';
        const isBam = spec.id === 'bamsuji_coral';
        baseRock.scale.set(isPlum ? 0.86 : 0.72, 0.30, isPlum ? 0.82 : 0.68);
        const stalkTranslucentMat = this._getCoralTexMat(shiftFn(spec.primary, 0.95), 'polyp', false, {
          transparent: true,
          opacity: 0.78,
          depthWrite: true
        });
        const floretMat = this._getCoralTexMat(
          isPlum ? '#faf5ff' : (isBam ? '#fef08a' : '#fff0f6'),
          'polyp',
          true,
          { keepTone: true, emissiveScale: 0.42 }
        );
        const trunks = isPlum
          ? [
              [0.00, -0.02, 0.00, 1.18, 0.02, 0.02],
              [-0.22, -0.03, 0.14, 0.92, 0.24, -0.10],
              [0.23, -0.03, -0.12, 0.90, -0.22, 0.12],
              [-0.08, -0.03, -0.22, 0.82, 0.14, 0.22]
            ]
          : (isBam
            ? [
                [0.00, -0.02, 0.00, 1.06, 0.04, 0.02],
                [-0.24, -0.03, 0.08, 0.88, 0.32, -0.08],
                [0.24, -0.03, -0.08, 0.88, -0.32, 0.08],
                [0.04, -0.03, 0.21, 0.80, -0.12, -0.24],
                [-0.06, -0.03, -0.21, 0.78, 0.14, 0.24]
              ]
            : [
                [0.00, -0.02, 0.00, 1.12, 0.03, 0.02],
                [-0.20, -0.03, 0.12, 0.86, 0.24, -0.10],
                [0.20, -0.03, -0.11, 0.85, -0.22, 0.12]
              ]);
        trunks.forEach(([tx, ty, tz, tSc, rz, rx], tIdx) => {
          const branchWrap = new THREE.Group();
          branchWrap.position.set(tx, ty, tz);
          branchWrap.rotation.set(rx, tIdx * 1.15, rz);

          const stalk = new THREE.Mesh(this._geos.coralFingerLobeGeo, stalkTranslucentMat);
          stalk.scale.set(1.32 * tSc, 0.82 * tSc, 1.26 * tSc);
          branchWrap.add(stalk);

          const lobes = [
            [0.00, 0.25, 0.00, 1.05, 0.06, 0.0],
            [-0.14, 0.21, 0.09, 0.88, 0.36, 0.6],
            [0.15, 0.22, -0.08, 0.90, -0.34, 2.2],
            [-0.10, 0.17, -0.13, 0.78, 0.28, 3.8],
            [0.11, 0.17, 0.13, 0.80, -0.30, 5.1]
          ];
          lobes.forEach(([lx, ly, lz, sc, tilt, yaw], idx) => {
            const lobeWrap = new THREE.Group();
            lobeWrap.position.set(lx * tSc, ly * tSc, lz * tSc);
            lobeWrap.rotation.set(Math.sin(yaw) * Math.abs(tilt) * 0.48, yaw, tilt);

            const lb = new THREE.Mesh(this._geos.coralFingerLobeGeo, (tIdx + idx) % 2 === 0 ? coralMatP : coralMatS);
            lb.scale.set(sc * tSc * 0.94, sc * tSc * 1.04, sc * tSc * 0.90);
            lobeWrap.add(lb);

            // 정확한 가지 끝단((0.11, 0.52, 0) * scale)에 별꽃 폴립 왕관 2단 꽃송이 + 중심 보석 구슬 배치
            const tipX = 0.105 * sc * tSc * 0.94;
            const tipY = 0.505 * sc * tSc * 1.04;
            const crown = new THREE.Mesh(starGeo, floretMat);
            crown.scale.setScalar(0.56 * sc * tSc);
            crown.position.set(tipX, tipY, 0);
            crown.rotation.y = yaw;
            lobeWrap.add(crown);

            const secCrown = new THREE.Mesh(starGeo, idx % 2 === 0 ? coralMatS : tipPearlMat);
            secCrown.scale.setScalar(0.42 * sc * tSc);
            secCrown.position.set(tipX, tipY + 0.018, 0);
            secCrown.rotation.y = yaw + 0.4;
            lobeWrap.add(secCrown);

            const pearlBead = new THREE.Mesh(this._geos.sphereLow, tipPearlMat);
            pearlBead.scale.setScalar(0.036 * sc * tSc);
            pearlBead.position.set(tipX, tipY + 0.03, 0);
            lobeWrap.add(pearlBead);

            branchWrap.add(lobeWrap);
          });
          swayGroup.add(branchWrap);
        });

      } else if (sh === 'coral_fan') {
        // 홍산호 부채산호(Gorgonian Sea Fan): 9갈래 S자 주맥 + 이중 교차 레이스 망 + 진주빛 꽃망울 폴립
        const holdfast = new THREE.Mesh(this._geos.coralFingerLobeGeo, coralMatP);
        holdfast.scale.set(0.68, 0.38, 0.54);
        holdfast.position.y = -0.02;
        swayGroup.add(holdfast);

        const fanAngles = [-1.02, -0.76, -0.50, -0.25, 0.0, 0.25, 0.50, 0.76, 1.02];
        fanAngles.forEach((ang, idx) => {
          const rib = new THREE.Mesh(this._geos.coralFanRibGeo, idx % 3 === 1 ? coralMatS : coralMatP);
          const hScale = 1.08 - Math.abs(ang) * 0.20;
          rib.scale.set(idx % 2 === 0 ? 1.0 : -1.0, hScale, 0.85);
          rib.position.set(Math.sin(ang) * 0.05, 0.05, (idx % 2 === 0 ? 1 : -1) * 0.012);
          rib.rotation.z = -ang;
          rib.rotation.x = (idx % 3 - 1) * 0.05;
          swayGroup.add(rib);

          if (Math.abs(ang) < 0.9) {
            const crossA = new THREE.Mesh(this._geos.coralFanRibGeo, idx % 2 === 0 ? coralMatS : coralMatP);
            crossA.scale.set(idx % 2 === 0 ? -0.62 : 0.62, hScale * 0.56, 0.72);
            crossA.position.set(Math.sin(ang) * 0.24, 0.24 + Math.cos(ang) * 0.07, 0.008);
            crossA.rotation.z = -ang * 1.25 + 0.32;
            swayGroup.add(crossA);

            const crossB = new THREE.Mesh(this._geos.coralFanRibGeo, coralMatS);
            crossB.scale.set(idx % 2 === 0 ? 0.52 : -0.52, hScale * 0.44, 0.68);
            crossB.position.set(Math.sin(ang) * 0.34, 0.36 + Math.cos(ang) * 0.09, -0.008);
            crossB.rotation.z = -ang * 1.28 - 0.30;
            swayGroup.add(crossB);
          }

          // 진주빛 미세 폴립 꽃봉오리 점찍기 + 가장자리 별꽃
          const budR = 0.56 * hScale;
          const tipBud = new THREE.Mesh(this._geos.sphereLow, tipPearlMat);
          tipBud.scale.setScalar(0.028);
          tipBud.position.set(Math.sin(ang) * budR, 0.08 + Math.cos(ang) * budR, (idx % 2 === 0 ? 1 : -1) * 0.016);
          swayGroup.add(tipBud);

          if (idx % 2 === 0) {
            const blossom = new THREE.Mesh(starGeo, tipPearlMat);
            blossom.scale.setScalar(0.38);
            const bR = 0.38 + (idx % 3) * 0.09;
            blossom.position.set(Math.sin(ang) * bR, 0.12 + Math.cos(ang) * bR, 0.02);
            blossom.rotation.x = Math.PI * 0.5;
            swayGroup.add(blossom);
          }
        });

      } else if (sh === 'coral_stag') {
        // 에메랄드 사슴뿔산호(Acropora): 9갈래 곡선 주가지 + 끝단 크림·아이스 민트 빛나는 축 생장점 팁(#ecfdf5)!
        const axialTipMat = this._getCoralTexMat('#ecfdf5', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.46
        });
        const antlers = [
          [0.00, 0.00, 0.00, 0.05, 0.0, 1.22],
          [-0.14, 0.02, 0.09, 0.36, 0.6, 1.06],
          [0.14, 0.02, -0.08, -0.34, 2.2, 1.08],
          [-0.10, 0.01, -0.14, 0.32, 3.6, 0.96],
          [0.12, 0.01, 0.14, -0.34, 4.9, 0.98],
          [-0.24, 0.00, -0.02, 0.50, 1.7, 0.84],
          [0.24, 0.00, 0.04, -0.48, 4.1, 0.86],
          [-0.04, 0.01, 0.22, 0.44, 0.2, 0.82],
          [0.05, 0.01, -0.22, -0.44, 3.1, 0.80]
        ];
        antlers.forEach(([ax, ay, az, tilt, yaw, sc], idx) => {
          const sxSign = idx % 2 === 0 ? 1 : -1;
          const mainWrap = new THREE.Group();
          mainWrap.position.set(ax, ay, az);
          mainWrap.rotation.set(Math.sin(yaw) * 0.20, yaw, tilt);

          const mainBr = new THREE.Mesh(this._geos.coralAntlerGeo, coralMatP);
          mainBr.scale.set(sxSign * sc, sc, sc);
          mainWrap.add(mainBr);

          const mainTip = new THREE.Mesh(this._geos.sphereLow, axialTipMat);
          mainTip.scale.set(0.032 * sc, 0.042 * sc, 0.032 * sc);
          mainTip.position.set(0.16 * sxSign * sc, 0.515 * sc, 0.04 * sc);
          mainWrap.add(mainTip);
          swayGroup.add(mainWrap);

          const tineWrap = new THREE.Group();
          const tineSign = idx % 2 === 0 ? -1 : 1;
          tineWrap.position.set(ax - Math.sin(tilt) * 0.21 * sc, ay + 0.24 * sc, az + Math.cos(yaw) * 0.08 * sc);
          tineWrap.rotation.set(0.24, yaw + 0.85, tilt * 1.42);
          const upperTine = new THREE.Mesh(this._geos.coralAntlerGeo, idx % 2 === 0 ? coralMatS : coralMatP);
          upperTine.scale.set(tineSign * 0.64 * sc, 0.58 * sc, 0.64 * sc);
          tineWrap.add(upperTine);

          const tineTip = new THREE.Mesh(this._geos.sphereLow, axialTipMat);
          tineTip.scale.set(0.025 * sc, 0.034 * sc, 0.025 * sc);
          tineTip.position.set(0.16 * tineSign * 0.64 * sc, 0.515 * 0.58 * sc, 0.04 * 0.64 * sc);
          tineWrap.add(tineTip);
          swayGroup.add(tineWrap);

          if (idx < 6) {
            const sproutWrap = new THREE.Group();
            sproutWrap.position.set(ax - Math.sin(tilt) * 0.12 * sc, ay + 0.14 * sc, az - Math.sin(yaw) * 0.06 * sc);
            sproutWrap.rotation.set(-0.22, yaw - 0.9, -tilt * 0.85);
            const sideSprout = new THREE.Mesh(this._geos.coralAntlerGeo, coralMatS);
            sideSprout.scale.set(0.46 * sc, 0.42 * sc, 0.46 * sc);
            sproutWrap.add(sideSprout);

            const sproutTip = new THREE.Mesh(this._geos.sphereLow, axialTipMat);
            sproutTip.scale.set(0.022 * sc, 0.028 * sc, 0.022 * sc);
            sproutTip.position.set(0.16 * 0.46 * sc, 0.515 * 0.42 * sc, 0.04 * 0.46 * sc);
            sproutWrap.add(sproutTip);
            swayGroup.add(sproutWrap);
          }
        });

      } else if (sh === 'coral_table') {
        // 비취 층층테이블산호(Acropora hyacinthus): 4단 나선 테라스 + 밝은 레이스 성장 테두리 + 표면에 솟은 작은 생장 뿔
        const rimGlowMat = this._getCoralTexMat('#ecfeff', 'plate', true, {
          keepTone: true,
          emissiveScale: 0.40
        });
        const ped = new THREE.Mesh(this._geos.coralFingerLobeGeo, rockMat);
        ped.scale.set(1.02, 0.92, 0.98);
        ped.position.y = -0.02;
        swayGroup.add(ped);

        const tiers = [
          [-0.15, 0.10, 0.09, 0.82, 0.2, false],
          [0.08, 0.24, -0.06, 1.10, 2.1, false],
          [-0.05, 0.39, 0.04, 1.30, 4.0, false],
          [0.06, 0.51, -0.04, 0.84, 5.4, true]
        ];
        tiers.forEach(([tx, ty, tz, sc, yaw, useRose], lv) => {
          const plate = new THREE.Mesh(useRose ? roseGeo : this._geos.coralScrollPlateGeo, lv >= 2 ? coralMatS : coralMatP);
          plate.scale.set(sc * 1.06, useRose ? 1.05 : 0.94, sc * 0.95);
          plate.position.set(tx, ty, tz);
          plate.rotation.set((lv - 1.5) * 0.05, yaw, (lv % 2 === 0 ? 1 : -1) * 0.06);
          swayGroup.add(plate);

          if (!useRose && lv >= 1) {
            const laceRim = new THREE.Mesh(this._geos.coralScrollPlateGeo, rimGlowMat);
            laceRim.scale.set(sc * 1.11, 0.52, sc * 0.99);
            laceRim.position.set(tx, ty - 0.012, tz);
            laceRim.rotation.copy(plate.rotation);
            swayGroup.add(laceRim);
          }
        });

        for (let b = 0; b < 7; b++) {
          const ba = b * 0.90 + 0.4;
          const br = 0.12 + (b % 3) * 0.13;
          const twigWrap = new THREE.Group();
          twigWrap.position.set(-0.04 + Math.cos(ba) * br, 0.41 + (b % 2) * 0.05, 0.03 + Math.sin(ba) * br);
          twigWrap.rotation.y = ba;
          const sprout = new THREE.Mesh(this._geos.coralAntlerGeo, coralMatS);
          sprout.scale.setScalar(0.32);
          twigWrap.add(sprout);

          const twigTip = new THREE.Mesh(this._geos.sphereLow, rimGlowMat);
          twigTip.scale.setScalar(0.018);
          twigTip.position.set(0.16 * 0.32, 0.515 * 0.32, 0.04 * 0.32);
          twigWrap.add(twigTip);
          swayGroup.add(twigWrap);
        }

      } else if (sh === 'coral_bubble') {
        // 자수정 거품산호(Plerogyra sinuosa): 반투명 포도알 거품 막 + 내부 짙은 자수정 석회 코어 구슬 겹층!
        const darkCoreMat = this._getCoralTexMat('#7c3aed', 'brain', false, {
          keepTone: true,
          emissiveScale: 0.16
        });
        const outerVesicleMatP = this._getCoralTexMat(spec.primary, 'glossy', true, {
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          emissiveScale: 0.24
        });
        const outerVesicleMatS = this._getCoralTexMat(spec.secondary, 'glossy', true, {
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
          emissiveScale: 0.28
        });

        const coreDome = new THREE.Mesh(this._geos.coralBrainDomeGeo, darkCoreMat);
        coreDome.scale.set(0.76, 0.56, 0.74);
        coreDome.position.y = 0.03;
        swayGroup.add(coreDome);

        for (let i = 0; i < 15; i++) {
          const phi = Math.acos(1 - (i + 0.5) / 15);
          const theta = i * 2.39996;
          const rx = 0.15 + (i % 3) * 0.042;
          const px = Math.sin(phi) * Math.cos(theta) * 0.31;
          const py = 0.14 + Math.abs(Math.cos(phi)) * 0.26;
          const pz = Math.sin(phi) * Math.sin(theta) * 0.29;
          const rotX = (i % 3 - 1) * 0.15;

          // 내부 불투명 짙은 보라 핵(Nucleus) 먼저 추가
          const innerNucleus = new THREE.Mesh(this._geos.sphereLow, darkCoreMat);
          innerNucleus.scale.set(rx * 0.98, rx * 0.70, rx * 0.80);
          innerNucleus.position.set(px, py - 0.01, pz);
          innerNucleus.rotation.set(rotX, -theta, 0.10);
          swayGroup.add(innerNucleus);

          // 바깥 반투명 영롱한 물방울 껍질
          const vesicle = new THREE.Mesh(this._geos.sphere, i % 3 === 0 ? outerVesicleMatS : outerVesicleMatP);
          vesicle.scale.set(rx * 2.15, rx * 1.48, rx * 1.72);
          vesicle.position.set(px, py, pz);
          vesicle.rotation.set(rotX, -theta, 0.10);
          swayGroup.add(vesicle);
        }

        // 틈새 작은 위성 버블 8알
        for (let m = 0; m < 8; m++) {
          const ma = (m / 8) * Math.PI * 2 + 0.38;
          const mb = new THREE.Mesh(this._geos.sphereLow, outerVesicleMatS);
          const mr = 0.07 + (m % 2) * 0.025;
          mb.scale.set(mr * 1.2, mr * 0.95, mr * 1.1);
          mb.position.set(Math.cos(ma) * 0.38, 0.10 + (m % 3) * 0.05, Math.sin(ma) * 0.35);
          swayGroup.add(mb);
        }

        const innerCrown = new THREE.Mesh(starGeo, tipPearlMat);
        innerCrown.scale.setScalar(0.68);
        innerCrown.position.y = 0.37;
        swayGroup.add(innerCrown);

      } else if (sh === 'coral_tube') {
        // 황금 태양산호(Tubastraea): 주름 나팔관 8송이 + 입구마다 2단 겹별꽃 촉수 왕관 & 중심 진주 구슬!
        const mouthPearlMat = this._getCoralTexMat('#fffbeb', 'glossy', true, {
          keepTone: true,
          emissiveScale: 0.44
        });
        const tubes = [
          [0.00, 0.00, 1.12, 0.03, 0.02],
          [-0.22, 0.12, 0.90, 0.16, -0.10],
          [0.21, -0.08, 0.95, -0.14, 0.08],
          [-0.12, -0.22, 0.76, 0.10, 0.18],
          [0.16, 0.20, 0.80, -0.12, -0.15],
          [0.31, 0.06, 0.62, -0.22, -0.04],
          [-0.29, -0.08, 0.64, 0.20, 0.08],
          [0.02, 0.28, 0.60, -0.04, -0.20]
        ];
        tubes.forEach(([tx, tz, sc, rz, rx], idx) => {
          const pipeWrap = new THREE.Group();
          pipeWrap.position.set(tx, -0.01, tz);
          pipeWrap.rotation.set(rx, idx * 0.95, rz);

          const wSc = 0.86 * sc + 0.14;
          const tube = new THREE.Mesh(this._geos.coralFlutedTubeGeo, idx % 3 === 1 ? coralMatS : coralMatP);
          tube.scale.set(wSc, sc, wSc);
          pipeWrap.add(tube);

          const crown = new THREE.Mesh(starGeo, idx % 2 === 0 ? tipPearlMat : coralMatS);
          crown.scale.setScalar(wSc * 0.84);
          crown.position.y = 0.56 * sc;
          pipeWrap.add(crown);

          const upperCrown = new THREE.Mesh(starGeo, coralMatS);
          upperCrown.scale.setScalar(wSc * 0.62);
          upperCrown.position.y = 0.58 * sc;
          upperCrown.rotation.y = Math.PI * 0.125;
          pipeWrap.add(upperCrown);

          const pearl = new THREE.Mesh(this._geos.sphereLow, mouthPearlMat);
          pearl.scale.setScalar(0.048 * wSc);
          pearl.position.y = 0.575 * sc;
          pipeWrap.add(pearl);

          swayGroup.add(pipeWrap);
        });

      } else if (spec.id === 'pearl_anemone_bed') {
        // 홍옥 말미잘 꽃밭(Entacmaea quadricolor): 주름 기둥 + 구강 링 + 22개 촉수 끝마다 진주·네온핑크 버블팁 구슬!
        baseRock.scale.set(1.18, 0.92, 1.12);
        const oralRingMat = this._getCoralTexMat('#fb7185', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.34
        });
        const pearlBubbleMat = this._getCoralTexMat('#ffe4f2', 'glossy', true, {
          keepTone: true,
          emissiveScale: 0.45
        });
        const neonBubbleMat = this._getCoralTexMat('#ff85b3', 'glossy', true, {
          keepTone: true,
          emissiveScale: 0.40
        });

        const column = new THREE.Mesh(this._geos.coralBrainDomeGeo, coralMatP);
        column.scale.set(0.94, 0.56, 0.90);
        column.position.y = 0.02;
        swayGroup.add(column);

        const coreStar = new THREE.Mesh(starGeo, oralRingMat);
        coreStar.scale.setScalar(0.86);
        coreStar.position.y = 0.23;
        swayGroup.add(coreStar);

        for (let i = 0; i < 22; i++) {
          const isInner = i < 8;
          const subIdx = isInner ? i : (i - 8);
          const ringR = isInner ? 0.125 : 0.285;
          const ang = (subIdx / (isInner ? 8 : 14)) * Math.PI * 2 + (isInner ? 0.22 : 0);
          const tx = Math.cos(ang) * ringR;
          const tz = Math.sin(ang) * ringR;
          const sc = isInner ? 0.84 : 0.68;

          const tentWrap = new THREE.Group();
          tentWrap.position.set(tx, isInner ? 0.16 : 0.13, tz);
          tentWrap.rotation.set(tz * (isInner ? 0.62 : 1.02), -ang, -tx * (isInner ? 0.62 : 1.02));

          const tent = new THREE.Mesh(this._geos.coralFingerLobeGeo, (i % 2 === 0 || isInner) ? coralMatS : coralMatP);
          tent.scale.set(0.54 * sc, sc, 0.54 * sc);
          tentWrap.add(tent);

          // 촉수 정확한 끝점((0.11 * 0.54 * sc, 0.52 * sc, 0))에 통통한 버블팁 구슬 배치!
          const tipBubble = new THREE.Mesh(this._geos.sphereLow, (i % 2 === 0) ? pearlBubbleMat : neonBubbleMat);
          tipBubble.scale.setScalar((isInner ? 0.056 : 0.048) * sc);
          tipBubble.position.set(0.11 * 0.54 * sc, 0.505 * sc, 0);
          tentWrap.add(tipBubble);

          swayGroup.add(tentWrap);
        }

      } else if (spec.id === 'star_cushion_coral') {
        // 은하수 별쿠션산호 꽃밭(Clavularia / Star-polyp Cushion): 포근한 쿠션 덩어리 + 작은 8각 별꽃 폴립 16송이 & 별빛 핵!
        baseRock.scale.set(1.22, 0.90, 1.16);
        const starGoldMat = this._getCoralTexMat('#fef08a', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.44
        });
        const cushions = [
          [0.00, 0.04, 0.00, 0.96, 0.66, 0.90, coralMatP],
          [-0.28, 0.03, 0.14, 0.72, 0.52, 0.68, coralMatS],
          [0.27, 0.03, -0.11, 0.74, 0.54, 0.68, coralMatP],
          [0.06, 0.02, 0.25, 0.58, 0.44, 0.56, coralMatS]
        ];
        cushions.forEach(([cx, cy, cz, sx, sy, sz, mat]) => {
          const mound = new THREE.Mesh(this._geos.coralBrainDomeGeo, mat);
          mound.scale.set(sx, sy, sz);
          mound.position.set(cx, cy, cz);
          swayGroup.add(mound);
        });

        for (let k = 0; k < 16; k++) {
          const ring = k < 6 ? 0.14 : (k < 12 ? 0.28 : 0.39);
          const ang = k * 2.39996;
          const px = Math.cos(ang) * ring;
          const pz = Math.sin(ang) * ring * 0.92;
          const py = k < 6 ? 0.30 : (k < 12 ? 0.22 : 0.14);

          const floretWrap = new THREE.Group();
          floretWrap.position.set(px, py, pz);
          floretWrap.rotation.set(pz * 0.9, ang, -px * 0.9);

          const polyp = new THREE.Mesh(starGeo, k % 2 === 0 ? tipPearlMat : coralMatS);
          polyp.scale.setScalar(k < 6 ? 0.42 : 0.34);
          floretWrap.add(polyp);

          const starGem = new THREE.Mesh(this._geos.sphereLow, starGoldMat);
          starGem.scale.setScalar(0.025);
          starGem.position.y = 0.026;
          floretWrap.add(starGem);

          swayGroup.add(floretWrap);
        }

      } else if (spec.id === 'pastel_carnation_coral') {
        // 다홍 카네이션산호 꽃밭(Capnella / Sinularia): 반투명 줄기 위 프릴 꽃잎 부케 다발 5송이!
        baseRock.scale.set(1.18, 0.90, 1.12);
        const carnationStalkMat = this._getCoralTexMat(shiftFn(spec.primary, 0.93), 'polyp', false, {
          transparent: true,
          opacity: 0.80,
          depthWrite: true
        });
        const bouquets = [
          [0.00, 0.00, 0.00, 1.00, 0.02, 0.04],
          [-0.25, -0.01, 0.14, 0.80, 0.22, -0.10],
          [0.25, -0.01, -0.12, 0.82, -0.20, 0.10],
          [-0.12, -0.02, -0.23, 0.72, 0.14, 0.18],
          [0.14, -0.02, 0.22, 0.74, -0.14, -0.16]
        ];
        bouquets.forEach(([bx, by, bz, sc, rz, rx], bIdx) => {
          const bWrap = new THREE.Group();
          bWrap.position.set(bx, by, bz);
          bWrap.rotation.set(rx, bIdx * 1.1, rz);

          const stem = new THREE.Mesh(this._geos.coralFingerLobeGeo, carnationStalkMat);
          stem.scale.set(1.15 * sc, 0.64 * sc, 1.10 * sc);
          bWrap.add(stem);

          // 겹겹이 모인 프릴 카네이션 꽃잎 컵 2단 + 끝단 화사한 꽃술
          const ruffleA = new THREE.Mesh(roseGeo, bIdx % 2 === 0 ? coralMatP : coralMatS);
          ruffleA.scale.set(0.46 * sc, 1.35 * sc, 0.44 * sc);
          ruffleA.position.set(0.05 * sc, 0.25 * sc, 0);
          bWrap.add(ruffleA);

          const ruffleB = new THREE.Mesh(roseGeo, tipPearlMat);
          ruffleB.scale.set(0.32 * sc, 1.45 * sc, 0.30 * sc);
          ruffleB.position.set(0.06 * sc, 0.31 * sc, 0);
          ruffleB.rotation.set(0.18, bIdx * 0.9 + 0.7, -0.12);
          bWrap.add(ruffleB);

          const starHead = new THREE.Mesh(starGeo, coralMatS);
          starHead.scale.setScalar(0.55 * sc);
          starHead.position.set(0.06 * sc, 0.35 * sc, 0);
          bWrap.add(starHead);

          swayGroup.add(bWrap);
        });

      } else if (sh === 'coral_flowerbed') {
        // 별꽃 데이지산호 꽃밭(Daisy Star-Polyp Bed): 짧고 산뜻한 꽃받침 줄기 + 16갈래 이중 데이지 꽃잎 & 노란 꽃술!
        baseRock.scale.set(1.26, 0.92, 1.18);
        const daisyGoldMat = this._getCoralTexMat('#fde047', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.45
        });
        const stolonMat = this._getCoralTexMat('#99d5e8', 'polyp', false);
        const polyps = [
          [0.00, 0.19, 0.00, 0.48],
          [-0.27, 0.15, 0.15, 0.39],
          [0.28, 0.16, -0.12, 0.41],
          [-0.18, 0.14, -0.24, 0.35],
          [0.20, 0.13, 0.23, 0.36],
          [-0.41, 0.10, -0.07, 0.31],
          [0.39, 0.11, 0.12, 0.32],
          [0.02, 0.12, -0.34, 0.30],
          [-0.04, 0.12, 0.35, 0.29],
          [-0.31, 0.11, -0.22, 0.27],
          [0.30, 0.11, 0.24, 0.27]
        ];
        polyps.forEach(([px, py, pz, sc], idx) => {
          const daisyWrap = new THREE.Group();
          daisyWrap.position.set(px, py - 0.07, pz);
          daisyWrap.rotation.set(pz * 0.38, idx * 0.95, -px * 0.38);

          const calyx = new THREE.Mesh(this._geos.coralFlutedTubeGeo, stolonMat);
          calyx.scale.set(sc * 0.56, 0.16, sc * 0.56);
          daisyWrap.add(calyx);

          const starLayerA = new THREE.Mesh(starGeo, idx % 2 === 0 ? coralMatP : coralMatS);
          starLayerA.scale.set(sc * 1.48, 1.12, sc * 1.48);
          starLayerA.position.y = 0.09;
          daisyWrap.add(starLayerA);

          const starLayerB = new THREE.Mesh(starGeo, idx % 3 === 0 ? tipPearlMat : coralMatS);
          starLayerB.scale.set(sc * 1.24, 1.08, sc * 1.24);
          starLayerB.position.y = 0.105;
          starLayerB.rotation.y = Math.PI * 0.125;
          daisyWrap.add(starLayerB);

          const pollen = new THREE.Mesh(this._geos.sphereLow, daisyGoldMat);
          pollen.scale.set(sc * 0.13, sc * 0.08, sc * 0.13);
          pollen.position.y = 0.12;
          daisyWrap.add(pollen);

          swayGroup.add(daisyWrap);
        });

      } else if (spec.id === 'lavender_plate_coral') {
        // 자수정 장미꽃잎산호(Montipora foliosa / Rose Coral): 바깥에서 안으로 겹겹이 말려든 동심 겹장미 소용돌이 + 중심 진주알!
        baseRock.scale.set(1.22, 0.90, 1.16);
        const rosePearlMat = this._getCoralTexMat('#f5f3ff', 'glossy', true, {
          keepTone: true,
          emissiveScale: 0.45
        });
        const outerShelf = new THREE.Mesh(this._geos.coralScrollPlateGeo, coralMatP);
        outerShelf.scale.set(1.16, 0.92, 1.08);
        outerShelf.position.y = 0.08;
        swayGroup.add(outerShelf);

        const whorls = [
          { cnt: 7, r: 0.25, y: 0.11, tilt: 0.30, sc: 0.62, mat: coralMatS },
          { cnt: 6, r: 0.15, y: 0.20, tilt: 0.46, sc: 0.56, mat: coralMatP },
          { cnt: 5, r: 0.075, y: 0.29, tilt: 0.64, sc: 0.44, mat: coralMatS },
          { cnt: 3, r: 0.03, y: 0.36, tilt: 0.82, sc: 0.32, mat: tipPearlMat }
        ];
        whorls.forEach((wh, wIdx) => {
          for (let k = 0; k < wh.cnt; k++) {
            const a = (k / wh.cnt) * Math.PI * 2 + wIdx * 0.78;
            const petal = new THREE.Mesh(roseGeo, wh.mat);
            petal.scale.set(wh.sc, 1.08, wh.sc * 0.88);
            petal.position.set(Math.cos(a) * wh.r, wh.y + (k % 2) * 0.012, Math.sin(a) * wh.r);
            petal.rotation.set(Math.sin(a) * wh.tilt, -a + 0.55, -Math.cos(a) * wh.tilt);
            swayGroup.add(petal);
          }
        });

        const centerGem = new THREE.Mesh(this._geos.sphereLow, rosePearlMat);
        centerGem.scale.setScalar(0.068);
        centerGem.position.y = 0.38;
        swayGroup.add(centerGem);

      } else if (sh === 'coral_lotus') {
        // 비취 연꽃산호 꽃밭(Mint Lotus Coral): 활짝 핀 2단 타원 연꽃잎 왕관 + 중앙 황금 연밥 돔 & 맑은 이슬 구슬!
        baseRock.scale.set(1.22, 0.90, 1.16);
        const lotusGoldMat = this._getCoralTexMat('#fde047', 'polyp', true, {
          keepTone: true,
          emissiveScale: 0.42
        });
        const dewPearlMat = this._getCoralTexMat('#ecfeff', 'glossy', true, {
          keepTone: true,
          emissiveScale: 0.46
        });

        const rings = [
          { cnt: 8, r: 0.29, y: 0.09, pitch: 0.22, sc: 0.64, mat: coralMatP },
          { cnt: 6, r: 0.17, y: 0.21, pitch: 0.52, sc: 0.52, mat: coralMatS }
        ];
        rings.forEach((rg, rIdx) => {
          for (let k = 0; k < rg.cnt; k++) {
            const a = (k / rg.cnt) * Math.PI * 2 + rIdx * 0.52;
            const petalWrap = new THREE.Group();
            petalWrap.position.set(Math.cos(a) * rg.r, rg.y, Math.sin(a) * rg.r);
            petalWrap.rotation.y = -a;
            const petal = new THREE.Mesh(this._geos.coralScrollPlateGeo, rg.mat);
            petal.scale.set(rg.sc * 0.92, 1.12, rg.sc * 0.56);
            petal.rotation.z = rg.pitch;
            petalWrap.add(petal);
            swayGroup.add(petalWrap);
          }
        });

        // 중앙 황금빛 연밥 암술 돔 + 물방울 이슬 포인트
        const seedPod = new THREE.Mesh(this._geos.coralBrainDomeGeo, lotusGoldMat);
        seedPod.scale.set(0.32, 0.28, 0.32);
        seedPod.position.y = 0.18;
        swayGroup.add(seedPod);

        for (let d = 0; d < 5; d++) {
          const da = (d / 5) * Math.PI * 2;
          const dr = d === 0 ? 0 : 0.085;
          const dew = new THREE.Mesh(this._geos.sphereLow, dewPearlMat);
          dew.scale.setScalar(d === 0 ? 0.036 : 0.025);
          dew.position.set(Math.cos(da) * dr, d === 0 ? 0.31 : 0.27, Math.sin(da) * dr);
          swayGroup.add(dew);
        }

      } else {
        // 청옥 뇌산호(Diploria): 선명한 미로 골짜기 2중 비대칭 돔 + 가장자리 푸른 파도 판상 테두리 선반!
        const skirtShelf = new THREE.Mesh(this._geos.coralScrollPlateGeo, coralMatS);
        skirtShelf.scale.set(1.22, 0.85, 1.16);
        skirtShelf.position.set(0.02, 0.04, 0.02);
        skirtShelf.rotation.y = 0.7;
        swayGroup.add(skirtShelf);

        const mainDome = new THREE.Mesh(this._geos.coralBrainDomeGeo, coralMatP);
        mainDome.scale.set(1.22, 1.12, 1.16);
        mainDome.position.y = 0.03;
        swayGroup.add(mainDome);

        const sideLobe = new THREE.Mesh(this._geos.coralBrainDomeGeo, coralMatS);
        sideLobe.scale.set(0.72, 0.68, 0.70);
        sideLobe.position.set(-0.29, 0.02, 0.22);
        sideLobe.rotation.y = 1.8;
        swayGroup.add(sideLobe);

        const babyLobe = new THREE.Mesh(this._geos.coralBrainDomeGeo, coralMatP);
        babyLobe.scale.set(0.50, 0.48, 0.48);
        babyLobe.position.set(0.26, 0.01, 0.24);
        babyLobe.rotation.y = -1.1;
        swayGroup.add(babyLobe);
      }

    } else if (sh === 'school') {
      // 반짝이는 유선형 멸치·정어리 은빛 군무 (9마리 입체 편대!)
      const fishSkin = this._getSkinMat(spec, 'side');
      const offsets = [
        [0, 0, 0], [-0.46, 0.18, -0.32], [0.46, -0.14, -0.28],
        [-0.32, -0.22, 0.34], [0.34, 0.22, 0.28], [0, 0.28, -0.64],
        [0.12, -0.26, -0.66], [-0.52, -0.04, -0.72], [0.50, 0.12, -0.70]
      ];
      offsets.forEach(([ox, oy, oz]) => {
        const fg = new THREE.Group();
        fg.position.set(ox, oy, oz);
        const b = new THREE.Mesh(this._geos.fusiformBody, fishSkin);
        b.scale.set(0.36, 0.34, 0.38);
        fg.add(b);
        const t = new THREE.Mesh(this._geos.forkedTailFin, finMat);
        t.scale.setScalar(0.36);
        t.position.z = -0.28;
        fg.add(t);
        root.add(fg);
      });

    } else if (sh === 'seahorse') {
      const horseSkin = this._getSkinMat(spec, 'side');
      // 볼록한 해마 배와 가슴 마디
      const trunk = new THREE.Mesh(this._geos.reefBody, horseSkin);
      trunk.rotation.x = Math.PI / 2;
      trunk.scale.set(0.68, 0.56, 0.62);
      trunk.position.set(0, 0.08, 0.02);
      root.add(trunk);

      // 우아하게 굽은 해마 목 + 왕관 머리 + 대롱 주둥이
      const head = new THREE.Mesh(this._geos.sphere, horseSkin);
      head.scale.set(0.42, 0.44, 0.48);
      head.position.set(0, 0.48, 0.06);
      root.add(head);

      const crown = new THREE.Mesh(this._geos.cone, matS);
      crown.scale.set(0.28, 0.28, 0.28);
      crown.position.set(0, 0.70, 0.02);
      root.add(crown);

      const snout = new THREE.Mesh(this._geos.cyl, matP);
      snout.scale.set(0.18, 0.42, 0.18);
      snout.rotation.x = Math.PI / 2 + 0.18;
      snout.position.set(0, 0.44, 0.28);
      root.add(snout);

      // 돌돌 말린 진짜 해마 나선 꼬리!
      const tail = new THREE.Mesh(this._geos.seahorseSpiralTail, horseSkin);
      tail.position.set(0, -0.14, -0.02);
      root.add(tail);

      // 등 뒤 파르르 떨리는 부채 지느러미
      const dorsalPiv = new THREE.Group();
      dorsalPiv.position.set(0, 0.08, -0.16);
      const dorsal = new THREE.Mesh(this._geos.fanTailFin, finMat);
      dorsal.scale.setScalar(0.55);
      dorsalPiv.add(dorsal);
      root.add(dorsalPiv);
      anim.tailPivot = dorsalPiv;

      if (spec.id === 'emerald_leafy_dragon') {
        // 에메랄드 잎사귀 해룡 전용: 목·몸통·꼬리 마디마다 하늘거리는 감태 잎사귀 장식 6장!
        const leafMat = this._getMat(spec.secondary, { glow: true, doubleSide: true, transparent: true, opacity: 0.92 });
        const leafSpots = [
          [-0.16, 0.36, 0.02, -1],
          [0.16, 0.36, 0.02, 1],
          [-0.20, 0.08, 0.06, -1],
          [0.20, 0.08, 0.06, 1],
          [-0.12, -0.22, -0.04, -1],
          [0.12, -0.22, -0.04, 1]
        ];
        leafSpots.forEach(([lx, ly, lz, side], idx) => {
          const lp = new THREE.Group();
          lp.position.set(lx, ly, lz);
          const lf = new THREE.Mesh(this._geos.featherFin, leafMat);
          lf.scale.set(side * 0.62, 0.85, 0.72);
          lf.rotation.z = side * 0.25;
          lp.add(lf);
          root.add(lp);
          if (idx === 2) anim.finL = lp;
          if (idx === 3) anim.finR = lp;
        });
      } else if (spec.id === 'thornyseahorse') {
        // 가시해마 시그니처: 정수리·이마·등마루·옆구리·꼬리 마디를 따라 돋아난 분홍빛 진주 가시 16개!
        const thornyMat = this._getMat('#fbcfe8', { glow: true });
        const thornSpecs = [
          [0, 0.72, 0.14, 0.55, 0, 0.12],
          [0, 0.66, -0.10, -0.75, 0, 0.13],
          [0, 0.34, -0.16, -1.20, 0, 0.14],
          [0, 0.18, -0.19, -1.45, 0, 0.15],
          [0, 0.00, -0.18, -1.60, 0, 0.14],
          [0, -0.14, -0.15, -1.75, 0, 0.12],
          [-0.19, 0.24, 0.04, 0, 1.35, 0.13],
          [0.19, 0.24, 0.04, 0, -1.35, 0.13],
          [-0.21, 0.08, 0.08, 0, 1.50, 0.14],
          [0.21, 0.08, 0.08, 0, -1.50, 0.14],
          [-0.17, -0.06, 0.04, 0, 1.65, 0.13],
          [0.17, -0.06, 0.04, 0, -1.65, 0.13],
          [0, 0.10, 0.22, 1.35, 0, 0.11],
          [-0.11, -0.24, -0.04, -0.30, 1.30, 0.11],
          [0.11, -0.24, -0.04, -0.30, -1.30, 0.11],
          [0, -0.36, -0.10, -2.20, 0, 0.10]
        ];
        thornSpecs.forEach(([sx, sy, sz, rx, rz, sc]) => {
          const sp = new THREE.Mesh(this._geos.cone, thornyMat);
          sp.scale.set(sc, sc * 1.75, sc);
          sp.rotation.set(rx, 0, rz);
          sp.position.set(sx, sy, sz);
          root.add(sp);
        });
      }

      this._addCuteEyes(head, 0.42, 0.08, 0.18, 1.35, spec.id === 'emerald_leafy_dragon' ? '#a7f3d0' : '#fef3c7');

    } else if (sh === 'seabird') {
      // =======================================================================
      // 독도 괭이갈매기(Black-tailed Gull): 보트형 물새 동체 + 순백색 S자 목·둥근 두상 + 몸통 곡면을 감싸며 꼬리 위로 모이는 3D 입체 날개!
      // =======================================================================
      const bodyMat = this._getSeabirdPartMat('body');
      const wingMat = this._getSeabirdPartMat('wing');
      const tailMat = this._getSeabirdPartMat('tail');
      const billMat = this._getSeabirdPartMat('bill');
      const pureWhiteFeatherMat = this._getMat('#f8fafc', { roughness: 0.46 });
      const legMat = this._getMat('#eab308');

      const gullBody = new THREE.Mesh(this._geos.seabirdBodyGeo, bodyMat);
      root.add(gullBody);

      const gullHeadNeck = new THREE.Mesh(this._geos.seabirdHeadNeckGeo, pureWhiteFeatherMat);
      root.add(gullHeadNeck);

      // 동그란 이마·얼굴 앞면에 매끄럽게 이어지는 노란 갈매기 부리 (검은 띠 + 진홍 끝점)
      const bill = new THREE.Mesh(this._geos.seabirdBillGeo, billMat);
      bill.position.set(0, 0.334, 0.352);
      root.add(bill);

      // 괭이갈매기 특유의 금빛 눈테와 또렷한 눈매 (seabirdHeadNeckGeo 표면에 정확히 밀착)
      this._addNaturalAnimalEyes(root, this._geos.seabirdHeadNeckGeo, 0.352, 0.258, {
        radius: 0.024,
        lidHex: '#eab308',
        irisHex: '#1e293b',
        pupilHex: '#090d16',
        fallbackX: 0.098
      });

      // 등 중앙선부터 몸통 양옆 곡면을 포근히 감싸며 꼬리 위에서 첫째날개깃이 단정히 모이는 3D 입체 접은 날개(정방향 법선)
      for (const side of [-1, 1]) {
        const wingPiv = new THREE.Group();
        const wGeo = side < 0 ? (this._geos.seabirdWingGeoL || this._geos.seabirdWingGeo) : this._geos.seabirdWingGeo;
        const wing = new THREE.Mesh(wGeo, wingMat);
        wingPiv.add(wing);
        root.add(wingPiv);
        if (side < 0) anim.finL = wingPiv; else anim.finR = wingPiv;

        // 수면 아래 단정히 접어 넣은 노란 물갈퀴 발
        const foot = new THREE.Mesh(this._geos.penguinFootGeo, legMat);
        foot.scale.set(0.46, 0.56, 0.48);
        foot.position.set(side * 0.074, -0.162, -0.06);
        foot.rotation.x = 0.34;
        root.add(foot);
      }

      // 괭이갈매기의 상징인 검은 끝띠(Black-tailed Band)가 선명한 부채 꼬리깃
      const tailPiv = new THREE.Group();
      tailPiv.position.set(0, 0.088, -0.47);
      const tail = new THREE.Mesh(this._geos.seabirdTailGeo, tailMat);
      tail.rotation.x = 0.08;
      tailPiv.add(tail);
      root.add(tailPiv);
      anim.tailPivot = tailPiv;

    } else if (['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale'].includes(sh)) {
      // =======================================================================
      // 수중 고래·돌고래 14종 전용 리얼 해양포유류 조형 (무이음새 일체형 3-본 스키닝·연속 UV 피부·밀착 흑요석 눈매!)
      // =======================================================================
      const id = spec.id;
      const cetSkin = this._getCetaceanSkinMat(spec);
      const dorsalFinMat = this._getCetaceanAppendageMat(spec, 'dorsal');
      const flipperMat = this._getCetaceanAppendageMat(spec, 'flipper');
      const flukeMat = this._getCetaceanAppendageMat(spec, 'fluke');

      let foreGeo = this._geos.dolphinForeBody;
      let bx = 0.96, by = 0.96, bz = 1.02;
      let flukeW = 0.94, flukeL = 0.94;
      let eyeTargetY = -0.014, eyeTargetZ = 0.68, eyeSc = 0.62;
      let eyeOpts = null;

      if (sh === 'porpoise') {
        if (id === 'finlessporpoise') {
          foreGeo = this._geos.finlessPorpoiseBodyGeo || this._geos.belugaForeBody;
          bx = 0.96; by = 0.96; bz = 0.98;
          flukeW = 0.88; flukeL = 0.90;
          eyeTargetY = 0.022; eyeTargetZ = 0.77; eyeSc = 0.58;
          eyeOpts = { roundBead: true };
        } else if (id === 'beluga') {
          foreGeo = this._geos.belugaForeBody;
          bx = 1.02; by = 1.00; bz = 1.02;
          flukeW = 0.96; flukeL = 0.94;
          eyeTargetY = -0.01; eyeTargetZ = 0.68; eyeSc = 0.74;
        } else {
          foreGeo = this._geos.belugaForeBody;
          bx = 0.96; by = 0.96; bz = 1.04;
          flukeW = 0.94; flukeL = 0.94;
          eyeTargetY = -0.01; eyeTargetZ = 0.68; eyeSc = 0.74;
        }
      } else if (sh === 'orca') {
        foreGeo = this._geos.orcaForeBody;
        bx = 1.02; by = 1.04; bz = 1.04;
        flukeW = 1.12; flukeL = 1.04;
        eyeTargetY = 0.02; eyeTargetZ = 0.74; eyeSc = 0.74;
      } else if (sh === 'spermwhale') {
        foreGeo = this._geos.spermForeBody;
        bx = 1.04; by = 1.04; bz = 1.05;
        flukeW = 1.14; flukeL = 1.06;
        eyeTargetY = -0.048; eyeTargetZ = 0.30; eyeSc = 0.62;
      } else if (sh === 'whale' || sh === 'humpback') {
        foreGeo = this._geos.baleenForeBody;
        if (id === 'bluewhale') {
          bx = 0.92; by = 0.86; bz = 1.18;
          flukeW = 1.12; flukeL = 1.04;
        } else if (id === 'minkewhale') {
          bx = 0.92; by = 0.90; bz = 1.06;
          flukeW = 0.96; flukeL = 0.94;
        } else if (id === 'graywhale') {
          bx = 1.00; by = 0.98; bz = 1.04;
          flukeW = 1.06; flukeL = 1.02;
        } else {
          // 혹등고래 & 전설의 무지개 수호고래
          bx = 1.04; by = 1.02; bz = 1.02;
          flukeW = 1.22; flukeL = 1.10;
        }
        eyeTargetY = -0.03; eyeTargetZ = 0.46; eyeSc = 0.68;
      }

      const isNeckCetacean = (sh === 'dolphin' || sh === 'porpoise');
      if (isNeckCetacean && foreGeo) {
        foreGeo = this._getNeckFlexSkinnedGeo(foreGeo, `cet_neck_v675|${sh}|${id}`, 0.06, 0.36);
      }

      const minZ = (foreGeo && foreGeo.userData && foreGeo.userData.minZ) ? foreGeo.userData.minZ : -1.20;
      const bodyScaleGroup = new THREE.Group();
      bodyScaleGroup.scale.set(bx, by, bz);
      root.add(bodyScaleGroup);

      // 1) 잘록한 눈사람 허리 없이 매끄럽게 휘어지는 일체형 3-본(또는 4-본 경추 포함) GPU 스키닝 척추 + 유체역학 수평 꼬리지느러미(Flukes)!
      let bone0, bone1, bone2, neckBone = null;
      if (THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton && foreGeo.attributes && foreGeo.attributes.skinWeight) {
        bone0 = new THREE.Bone();
        bone0.position.set(0, 0, 0);
        bone1 = new THREE.Bone();
        bone1.position.set(0, 0, -0.15);
        bone2 = new THREE.Bone();
        bone2.position.set(0, 0, -0.50); // 바인드 z = -0.65
        bone0.add(bone1);
        bone1.add(bone2);
        const bonesArr = [bone0, bone1, bone2];
        if (isNeckCetacean) {
          neckBone = new THREE.Bone();
          neckBone.position.set(0, 0, 0.24);
          bone0.add(neckBone);
          bonesArr.push(neckBone);
        }

        const skinnedBody = new THREE.SkinnedMesh(foreGeo, cetSkin);
        skinnedBody.frustumCulled = false;
        bodyScaleGroup.add(skinnedBody);
        skinnedBody.add(bone0);
        root.updateMatrixWorld(true);
        const skeleton = new THREE.Skeleton(bonesArr);
        skinnedBody.bind(skeleton);
      } else {
        const fallbackBody = new THREE.Mesh(foreGeo, cetSkin);
        bodyScaleGroup.add(fallbackBody);
        bone0 = new THREE.Group();
        bone1 = new THREE.Group();
        bone1.position.set(0, 0, -0.15);
        bone2 = new THREE.Group();
        bone2.position.set(0, 0, -0.50);
        bone0.add(bone1);
        bone1.add(bone2);
        if (isNeckCetacean) {
          neckBone = new THREE.Group();
          neckBone.position.set(0, 0, 0.24);
          bone0.add(neckBone);
        }
        bodyScaleGroup.add(bone0);
      }

      let neckEyeCarrier = null;
      let eyeScaleComp = null;
      if (isNeckCetacean && neckBone) {
        neckEyeCarrier = new THREE.Group();
        neckEyeCarrier.position.set(0, 0, -0.24);
        neckEyeCarrier.userData.keepEyeRig = true;
        neckEyeCarrier.userData.noAutoCompact = true;
        neckBone.add(neckEyeCarrier);
        eyeScaleComp = new THREE.Group();
        eyeScaleComp.scale.set(1 / bx, 1 / by, 1 / bz);
        eyeScaleComp.userData.keepEyeRig = true;
        eyeScaleComp.userData.noAutoCompact = true;
        neckEyeCarrier.add(eyeScaleComp);
        anim.headPivot = neckBone;
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, minZ + 0.70); // 바인드 z = minZ + 0.05 (꼬리자루 끝단 내부 밀착!)
      const flukeGeo = ((sh === 'dolphin' || sh === 'porpoise') && this._geos.dolphinFlukesGeo)
        ? this._geos.dolphinFlukesGeo
        : this._geos.whaleFlukes;
      const flukes = new THREE.Mesh(flukeGeo, flukeMat);
      flukes.scale.set(flukeW / bx, 1.0 / by, flukeL / bz);
      tailPivot.add(flukes);
      bone2.add(tailPivot);

      anim.pedunclePivot = bone1;
      anim.tailTipBone = bone2;
      anim.tailPivot = tailPivot;

      // 2) 종별 고유 해부학 특징 조형 (향유고래 밀착 슬림 하악 & 완만한 등마루 융기 / 일각고래 나선 엄니 / 귀신고래 등마루 돌기!)
      if (sh === 'spermwhale') {
        if (this._geos.spermLowerJaw) {
          const lowerJaw = new THREE.Mesh(this._geos.spermLowerJaw, cetSkin);
          bodyScaleGroup.add(lowerJaw);
        }
        const humpGeo = this._geos.spermDorsalHumpGeo || this._geos.humpbackDorsalFin;
        const hump = new THREE.Mesh(humpGeo, dorsalFinMat);
        hump.scale.set(1.0 / bx, 1.0 / by, 1.0 / bz);
        hump.position.set(0, 0.195, -0.06);
        bone1.add(hump);

        for (let k = 0; k < 4; k++) {
          const kn = new THREE.Mesh(this._geos.sphereLow, dorsalFinMat);
          const s = 0.044 - k * 0.006;
          kn.scale.set((s * 0.68) / bx, (s * 0.78) / by, (s * 1.40) / bz);
          if (k < 2) {
            kn.position.set(0, 0.192 - k * 0.022, -0.28 - k * 0.14);
            bone1.add(kn);
          } else {
            kn.position.set(0, 0.140 - (k - 2) * 0.026, -0.06 - (k - 2) * 0.14);
            bone2.add(kn);
          }
        }
      } else if (id === 'starlight_narwhal') {
        const tuskMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#f8fafc'),
          emissive: new THREE.Color('#e0f2fe').multiplyScalar(0.14),
          roughness: 0.28,
          metalness: 0.06
        });
        const tusk = new THREE.Mesh(this._geos.narwhalSpiralTusk, tuskMat);
        tusk.position.set(-0.012 * bx, 0.015 * by, 1.05 * bz);
        tusk.rotation.x = -0.02;
        (eyeScaleComp || root).add(tusk);
      } else if (id === 'graywhale') {
        const boss = new THREE.Mesh(this._geos.humpbackDorsalFin, dorsalFinMat);
        boss.scale.set(0.84 / bx, 0.50 / by, 0.90 / bz);
        boss.position.set(0, 0.16, -0.14);
        bone1.add(boss);
        for (let k = 0; k < 5; k++) {
          const kn = new THREE.Mesh(this._geos.sphereLow, dorsalFinMat);
          const s = 0.044 - k * 0.005;
          kn.scale.set((s * 0.70) / bx, (s * 0.82) / by, (s * 1.35) / bz);
          if (k < 2) {
            kn.position.set(0, 0.175 - k * 0.020, -0.30 - k * 0.13);
            bone1.add(kn);
          } else {
            kn.position.set(0, 0.128 - (k - 2) * 0.022, -0.06 - (k - 2) * 0.12);
            bone2.add(kn);
          }
        }
      } else if (sh === 'orca') {
        const dorsal = new THREE.Mesh(this._geos.orcaDorsalFin, dorsalFinMat);
        dorsal.scale.set(1.02 / bx, 1.10 / by, 1.04 / bz);
        dorsal.position.set(0, 0.21, 0.04);
        bodyScaleGroup.add(dorsal);
      } else if (sh === 'humpback') {
        const dorsal = new THREE.Mesh(this._geos.humpbackDorsalFin, dorsalFinMat);
        dorsal.scale.set(1.02 / bx, 1.00 / by, 1.04 / bz);
        dorsal.position.set(0, 0.16, -0.18);
        bone1.add(dorsal);
      } else if (id === 'bluewhale') {
        // 대왕고래의 상징: 몸 뒤쪽 3/4 지점에 자리한 작고 단정한 등지느러미!
        const dorsal = new THREE.Mesh(this._geos.falcateDorsal, dorsalFinMat);
        dorsal.scale.set(0.50 / bx, 0.34 / by, 0.54 / bz);
        dorsal.position.set(0, 0.12, -0.42);
        bone1.add(dorsal);
      } else if (id === 'minkewhale') {
        const dorsal = new THREE.Mesh(this._geos.falcateDorsal, dorsalFinMat);
        dorsal.scale.set(0.78 / bx, 0.58 / by, 0.78 / bz);
        dorsal.position.set(0, 0.15, -0.22);
        bone1.add(dorsal);
      } else if (sh === 'dolphin') {
        const dorsal = new THREE.Mesh(this._geos.dolphinDorsalFin || this._geos.falcateDorsal, dorsalFinMat);
        dorsal.scale.set(1.0 / bx, 1.0 / by, 1.0 / bz);
        dorsal.position.set(0, 0.182, 0.01);
        bone0.add(dorsal);
      }

      // 3) 종별 실제 형태와 균형 잡힌 비례를 반영한 단정한 후퇴익 가슴지느러미 (몸통 어깨에 빈틈없이 밀착!)
      for (const side of [-1, 1]) {
        const fp = new THREE.Group();
        let fMesh;
        if (sh === 'humpback') {
          fp.position.set(side * 0.172 * bx, -0.135 * by, 0.25 * bz);
          fMesh = new THREE.Mesh(this._geos.humpbackWingFin, flipperMat);
          fMesh.scale.set(side * 0.78, 0.96, 0.92);
          fMesh.rotation.z = -side * 0.16;
          fMesh.rotation.y = side * 0.24;
        } else if (sh === 'orca') {
          fp.position.set(side * 0.165 * bx, -0.135 * by, 0.26 * bz);
          fMesh = new THREE.Mesh(this._geos.orcaPaddleFin, flipperMat);
          fMesh.scale.set(side * 0.76, 0.96, 0.86);
          fMesh.rotation.z = -side * 0.18;
          fMesh.rotation.y = side * 0.18;
        } else if (sh === 'spermwhale') {
          fp.position.set(side * 0.168 * bx, -0.128 * by, 0.14 * bz);
          fMesh = new THREE.Mesh(this._geos.orcaPaddleFin, flipperMat);
          fMesh.scale.set(side * 0.40, 0.88, 0.41);
          fMesh.rotation.z = -side * 0.18;
          fMesh.rotation.y = side * 0.18;
        } else if (sh === 'porpoise') {
          fp.position.set(side * 0.152 * bx, -0.118 * by, 0.28 * bz);
          const pFlipGeo = side > 0
            ? (this._geos.porpoiseFlipperGeo || this._geos.orcaPaddleFin)
            : (this._geos.porpoiseFlipperGeoL || this._geos.orcaPaddleFin);
          fMesh = new THREE.Mesh(pFlipGeo, flipperMat);
          const pSpan = id === 'finlessporpoise' ? 0.76 : 0.82;
          fMesh.scale.set(pSpan, 0.94, pSpan * 1.06);
          fMesh.rotation.z = -side * 0.18;
          fMesh.rotation.y = side * 0.16;
        } else if (sh === 'whale') {
          fp.position.set(side * 0.168 * bx, -0.132 * by, 0.24 * bz);
          fMesh = new THREE.Mesh(this._geos.sweptPectoral, flipperMat);
          const wSpan = id === 'bluewhale' ? 0.62 : (id === 'minkewhale' ? 0.56 : 0.60);
          fMesh.scale.set(side * wSpan, 0.95, wSpan * 0.92);
          fMesh.rotation.z = -side * 0.16;
          fMesh.rotation.y = side * 0.22;
        } else {
          fp.position.set(side * 0.135 * bx, -0.125 * by, 0.29 * bz);
          const dFlipGeo = side > 0
            ? (this._geos.dolphinFlipperGeo || this._geos.sweptPectoral)
            : (this._geos.dolphinFlipperGeoL || this._geos.sweptPectoral);
          fMesh = new THREE.Mesh(dFlipGeo, flipperMat);
          fMesh.scale.set(0.74, 0.95, 0.82);
          fMesh.rotation.z = -side * 0.18;
          fMesh.rotation.y = side * 0.16;
        }
        fp.add(fMesh);
        fp.userData.baseX = fp.position.x;
        root.add(fp);
        if (side < 0) anim.finL = fp; else anim.finR = fp;
      }

      // 4) 실제 두상 표면에 밀착된 자연스러운 눈 배치 (입꼬리 바로 뒤·옆면)
      this._addCetaceanEyes(eyeScaleComp || root, foreGeo, eyeTargetY, eyeTargetZ, eyeSc, bx, by, bz, anim, eyeOpts);

    } else if (['seal', 'sealion', 'otter'].includes(sh)) {
      // =======================================================================
      // 강치·북방물개·점박이물범·해달 전용 리얼 해양포유류 조형: 볼록 덧댄 공·돌출 눈알 없이 매끈한 일체형 두상 + 촉촉한 눈매 + 섬세한 수염!
      // =======================================================================
      const isOtter = sh === 'otter';
      const isEaredSeal = sh === 'sealion' || spec.id === 'furseal';
      const pinGeo = isEaredSeal ? this._geos.sealionBodyGeo : this._geos.pinnipedBody;
      const pinGeoWithNeck = this._getNeckFlexSkinnedGeo(pinGeo, `pin_neck|${isEaredSeal ? 'eared' : 'true'}`, 0.08, 0.36);
      const pinSkin = this._getPinnipedSkinMat(spec);
      const flipperMat = this._getPinnipedFlipperMat(spec);

      const rigRoot = (spec.id === 'seaotter' || spec.id === 'koreanotter') ? new THREE.Group() : root;
      if (rigRoot !== root) {
        rigRoot.rotation.set(0, 0, 0);
        root.add(rigRoot);
        if (spec.id === 'seaotter') {
          anim.supineGroup = rigRoot;
        }
      }

      const headChestBone = new THREE.Bone();
      headChestBone.position.set(0, 0, 0);
      const peduncleBone = new THREE.Bone();
      peduncleBone.position.set(0, 0, -0.16);
      headChestBone.add(peduncleBone);
      const tailTipBone = new THREE.Bone();
      tailTipBone.position.set(0, 0, -0.48);
      peduncleBone.add(tailTipBone);
      const headNeckBone = new THREE.Bone();
      headNeckBone.position.set(0, 0, 0.24);
      headChestBone.add(headNeckBone);

      const pinMesh = new THREE.SkinnedMesh(pinGeoWithNeck, pinSkin);
      pinMesh.frustumCulled = false;
      rigRoot.add(headChestBone);
      rigRoot.add(pinMesh);
      root.updateMatrixWorld(true);
      pinMesh.bind(new THREE.Skeleton([headChestBone, peduncleBone, tailTipBone, headNeckBone]));
      anim.pedunclePivot = peduncleBone;
      anim.tailTipBone = tailTipBone;
      anim.headPivot = headNeckBone;

      const headDecor = new THREE.Group();
      headDecor.position.set(0, 0, -0.24);
      headDecor.userData.keepEyeRig = true;
      headDecor.userData.noAutoCompact = true;
      headNeckBone.add(headDecor);

      // 둥글고 도톰한 주둥이 끝에 단정하게 박힌 촉촉한 코 & 옆뒤로 자연스럽게 뻗은 감각 수염(Vibrissae)
      const noseY = isEaredSeal ? 0.204 : (isOtter ? 0.148 : 0.146);
      const noseZ = isEaredSeal ? 0.748 : 0.668;
      const whiskerBaseY = isEaredSeal ? 0.178 : 0.116;
      const whiskerBaseZ = isEaredSeal ? 0.67 : 0.59;
      const whiskerBaseX = isEaredSeal ? 0.088 : 0.098;

      for (const side of [-1, 1]) {
        for (let w = 0; w < 3; w++) {
          const wh = new THREE.Mesh(this._geos.sealionWhiskerGeo, this._getMat('#f8fafc'));
          const wSc = (isOtter ? 0.56 : 0.52) - w * 0.05;
          wh.scale.set(side * wSc, wSc, wSc);
          wh.position.set(side * (whiskerBaseX - w * 0.004), whiskerBaseY - w * 0.012, whiskerBaseZ - w * 0.020);
          wh.rotation.y = side * (0.04 + w * 0.10);
          headDecor.add(wh);
        }

        if (isEaredSeal || isOtter) {
          // 강치·물개·해달의 작고 단정한 귓바퀴(Pinna)
          const ear = new THREE.Mesh(this._geos.sealionEarGeo, flipperMat);
          ear.scale.set(side * (isOtter ? 0.72 : 0.88), isOtter ? 0.78 : 0.88, isOtter ? 0.72 : 0.86);
          ear.position.set(
            side * (isEaredSeal ? 0.162 : 0.180),
            isEaredSeal ? 0.276 : 0.202,
            isEaredSeal ? 0.44 : 0.40
          );
          ear.rotation.z = -side * 0.22;
          headDecor.add(ear);
        }
      }

      const nose = new THREE.Mesh(this._geos.sphereLow, this._getMat(isOtter ? '#231915' : '#18181b', { shininess: 68 }));
      if (isOtter) {
        // 해달 특유의 앙증맞은 다이아몬드형 코콩
        nose.scale.set(0.078, 0.062, 0.048);
      } else {
        nose.scale.set(0.064, 0.048, 0.044);
      }
      nose.position.set(0, noseY, noseZ);
      headDecor.add(nose);

      if (isOtter) {
        if (spec.id === 'koreanotter') {
          // 한국 수달(천연기념물 제330호): 앞다리 2개 + 뒷다리 2개(총 4개의 다리와 5발가락 물갈퀴 발)!
          const buildOtterWebbedLeg = (side, isHind) => {
            const legPiv = new THREE.Group();
            legPiv.position.set(
              side * (isHind ? 0.132 : 0.124),
              isHind ? -0.088 : -0.092,
              isHind ? -0.22 : 0.24
            );
            // 허벅지/상완 근육 마디
            const upperLeg = new THREE.Mesh(this._geos.sphereLow, pinSkin);
            upperLeg.scale.set(isHind ? 0.068 : 0.058, isHind ? 0.105 : 0.095, isHind ? 0.076 : 0.064);
            upperLeg.position.set(side * 0.012, -0.055, isHind ? -0.015 : 0.010);
            upperLeg.rotation.x = isHind ? 0.22 : -0.18;
            upperLeg.rotation.z = -side * 0.15;
            legPiv.add(upperLeg);

            // 종아리/전완 다리 기둥
            const lowerLeg = new THREE.Mesh(this._geos.sphereLow, flipperMat);
            lowerLeg.scale.set(0.048, isHind ? 0.095 : 0.086, 0.052);
            lowerLeg.position.set(side * 0.022, -0.135, isHind ? -0.005 : 0.028);
            lowerLeg.rotation.x = isHind ? -0.16 : 0.24;
            legPiv.add(lowerLeg);

            // 넓적한 물갈퀴 발바닥(Webbed Paw)과 5발가락 마디
            const pawFoot = new THREE.Mesh(this._geos.sphereLow, flipperMat);
            pawFoot.scale.set(isHind ? 0.072 : 0.064, 0.028, isHind ? 0.092 : 0.082);
            pawFoot.position.set(side * 0.026, -0.195, isHind ? 0.032 : 0.064);
            legPiv.add(pawFoot);

            for (let tIdx = -2; tIdx <= 2; tIdx++) {
              const toe = new THREE.Mesh(this._geos.sphereLow, flipperMat);
              toe.scale.set(0.014, 0.016, isHind ? 0.036 : 0.032);
              toe.position.set(
                side * 0.026 + tIdx * 0.014,
                -0.198,
                (isHind ? 0.072 : 0.102) - Math.abs(tIdx) * 0.006
              );
              legPiv.add(toe);
            }
            return legPiv;
          };

          for (const side of [-1, 1]) {
            const foreLeg = buildOtterWebbedLeg(side, false);
            rigRoot.add(foreLeg);
            if (side < 0) anim.finL = foreLeg; else anim.finR = foreLeg;

            const hindLeg = buildOtterWebbedLeg(side, true);
            peduncleBone.add(hindLeg);
            if (side < 0) anim.hindLegL = hindLeg; else anim.hindLegR = hindLeg;
          }
        } else {
          // 해달(seaotter): 가슴 위 조개 관절(clamPivot)과 조개를 감싸 안은 2단 손목 앞팔
          const clamPivot = new THREE.Group();
          clamPivot.position.set(0, -0.155, 0.372);
          const clam = new THREE.Mesh(this._geos.scallopShellGeo, this._getMat('#e07a9a', { glow: false }));
          clam.scale.setScalar(0.32);
          clam.rotation.x = Math.PI * 0.5;
          clam.position.set(0, 0, 0);
          clamPivot.add(clam);
          rigRoot.add(clamPivot);
          anim.clamPivot = clamPivot;

          for (const side of [-1, 1]) {
            const pawPiv = new THREE.Group();
            pawPiv.position.set(side * 0.115, -0.078, 0.215);
            const pGeo = side < 0 ? (this._geos.otterForePawGeoL || this._geos.otterForePawGeo) : this._geos.otterForePawGeo;
            const paw = new THREE.Mesh(pGeo || this._geos.sphere, flipperMat);
            pawPiv.add(paw);

            const wristPiv = new THREE.Group();
            wristPiv.position.set(-side * 0.015, -0.058, 0.125);
            const pawMitten = new THREE.Mesh(this._geos.sphereLow, flipperMat);
            pawMitten.scale.set(0.056, 0.046, 0.062);
            pawMitten.position.set(-side * 0.005, -0.016, 0.035);
            wristPiv.add(pawMitten);
            pawPiv.add(wristPiv);

            rigRoot.add(pawPiv);
            if (side < 0) {
              anim.finL = pawPiv;
              anim.wristL = wristPiv;
            } else {
              anim.finR = pawPiv;
              anim.wristR = wristPiv;
            }
          }
        }
      } else {
        // 강치·물개·점박이물범: 몸통 내부 어깨 관절에서 근육 슬리브 및 털가죽 그라데이션으로 한 몸처럼 이어지는 3D 입체 앞지느러미!
        for (const side of [-1, 1]) {
          const fp = new THREE.Group();
          fp.position.set(
            side * (isEaredSeal ? 0.148 : 0.156),
            isEaredSeal ? -0.046 : -0.044,
            isEaredSeal ? 0.205 : 0.188
          );
          const shGeo = side < 0 ? this._geos.sealionShoulderGeoL : this._geos.sealionShoulderGeo;
          if (shGeo) {
            const shoulder = new THREE.Mesh(shGeo, pinSkin);
            shoulder.scale.set(isEaredSeal ? 1.06 : 0.94, 1.04, isEaredSeal ? 1.06 : 0.96);
            fp.add(shoulder);
          }
          const fGeo = side < 0 ? (this._geos.sealionForeFlipperL || this._geos.sealionForeFlipper) : this._geos.sealionForeFlipper;
          const fMesh = new THREE.Mesh(fGeo, flipperMat);
          const fSpan = isEaredSeal ? 0.98 : 0.72;
          fMesh.scale.set(fSpan, 1.0, isEaredSeal ? 1.0 : 0.84);
          fp.add(fMesh);
          rigRoot.add(fp);
          if (side < 0) anim.finL = fp; else anim.finR = fp;
        }
      }

      // 뒷지느러미 물갈퀴 & 해달/수달의 방향타 꼬리 (몸통 골반 끝단에 정방향 법선으로 빈틈없이 밀착)
      const hindPivot = new THREE.Group();
      hindPivot.position.set(0, isEaredSeal ? -0.022 : -0.015, -0.105);
      if (spec.id !== 'koreanotter') {
        for (const side of [-1, 1]) {
          const hfGeo = side < 0 ? (this._geos.pinnipedHindFlipperL || this._geos.pinnipedHindFlipper) : this._geos.pinnipedHindFlipper;
          const hFlip = new THREE.Mesh(hfGeo, flipperMat);
          const hSc = isEaredSeal ? 1.00 : (isOtter ? 0.80 : 0.90);
          hFlip.scale.set(hSc, 1.0, hSc);
          hFlip.position.set(side * (isOtter ? 0.056 : 0.048), isOtter ? -0.015 : 0, 0);
          hFlip.rotation.y = side * (isOtter ? 0.20 : 0.14);
          hindPivot.add(hFlip);
        }
      }
      if (isOtter && this._geos.otterTailGeo) {
        const otterTail = new THREE.Mesh(this._geos.otterTailGeo, spec.id === 'koreanotter' ? pinSkin : flipperMat);
        otterTail.position.set(0, spec.id === 'koreanotter' ? 0.018 : 0.008, spec.id === 'koreanotter' ? 0.08 : 0.04);
        if (spec.id === 'koreanotter') {
          otterTail.scale.set(1.18, 1.12, 1.52);
        }
        hindPivot.add(otterTail);
      }
      tailTipBone.add(hindPivot);
      anim.tailPivot = hindPivot;

      // 이마 아래 볼·관자놀이 표면에 정확히 밀착된 깊고 총명한 해양포유류 눈동자!
      this._addNaturalAnimalEyes(
        headDecor,
        pinGeo,
        isEaredSeal ? 0.252 : (isOtter ? 0.184 : 0.188),
        isEaredSeal ? 0.54 : (isOtter ? 0.48 : 0.49),
        {
          radius: isEaredSeal ? 0.040 : (isOtter ? 0.038 : 0.043),
          lidHex: isOtter ? '#2b1b12' : (spec.id === 'spottedseal' ? '#334155' : '#241811'),
          irisHex: '#140e0b',
          pupilHex: '#05070b',
          irisGlow: 0.09,
          fallbackX: isEaredSeal ? 0.148 : 0.165,
          withSleepLids: (spec.id === 'seaotter' || spec.id === 'spottedseal'),
          animTarget: anim
        }
      );

      // 모든 스키닝 바인딩 및 파츠 부착 완료 후 맨 마지막에 스케일·배영 회전 적용!
      if (spec.id === 'koreanotter') {
        rigRoot.scale.set(0.84, 0.86, 1.06);
      }
      if (spec.id === 'seaotter') {
        rigRoot.rotation.z = Math.PI;
      }

    } else if (sh === 'angler') {
      // =======================================================================
      // [v665 전면 리디자인] 심해 초롱아귀(Footballfish): 동글동글 복주머니 공 체형 + 귀여운 주걱턱 & 진주 아기 덧니 4개 + 모카 별점 피부 + 우유빛 조개 손부채 5개 + 새순 등불 초롱대
      // =======================================================================
      const anglerSkin = this._getAnglerSkinMat();
      const anglerVeilMat = this._getAnglerVeilFinMat();
      const body = new THREE.Mesh(this._geos.anglerBodyGeo || this._geos.pufferBody, anglerSkin);
      root.add(body);

      // 1) 반갑게 "아~" 벌린 동그란 입 오목부 속 포근한 코랄 로즈 구강 & 아기 혀 (#b56576)
      const mouthCavityMat = new THREE.MeshStandardMaterial({
        color: 0x7c3a4c,
        emissive: 0x3b1824,
        emissiveIntensity: 0.20,
        roughness: 0.55
      });
      const mouthTongueMat = new THREE.MeshStandardMaterial({
        color: 0xb56576,
        emissive: 0x6d2e3f,
        emissiveIntensity: 0.24,
        roughness: 0.38
      });
      const mouthCavity = new THREE.Mesh(this._geos.sphereLow, mouthCavityMat);
      mouthCavity.scale.set(0.088, 0.056, 0.048);
      mouthCavity.position.set(0, 0.012, 0.362);
      root.add(mouthCavity);

      const cuteTongue = new THREE.Mesh(this._geos.sphereLow, mouthTongueMat);
      cuteTongue.scale.set(0.068, 0.032, 0.052);
      cuteTongue.position.set(0, -0.010, 0.385);
      cuteTongue.rotation.x = -0.18;
      root.add(cuteTongue);

      // 2) 날카로운 바늘 송곳니 대신 아랫입술 양쪽에 콕콕 박힌 쌀알 같은 동글동글 진주빛 아기 덧니 4개!
      const babyToothMat = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xfef3c7,
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.04
      });
      const babyToothOffsets = [
        [-0.078, -0.022, 0.422, -0.22],
        [-0.032, -0.028, 0.440, -0.08],
        [0.032, -0.028, 0.440, 0.08],
        [0.078, -0.022, 0.422, 0.22]
      ];
      for (let ti = 0; ti < babyToothOffsets.length; ti++) {
        const [tx, ty, tz, rz] = babyToothOffsets[ti];
        const babyTooth = new THREE.Mesh(this._geos.sphereLow, babyToothMat);
        babyTooth.scale.set(0.011, 0.022, 0.010);
        babyTooth.position.set(tx, ty, tz);
        babyTooth.rotation.set(-0.14, 0, rz);
        root.add(babyTooth);
      }

      // 3) 등마루 상단(z ≈ +0.02, -0.14) 실제 초롱아귀 특징인 작고 둥근 귀여운 등 돌기(Caruncles) 2개
      const caruncleMat = new THREE.MeshStandardMaterial({
        color: 0x5c3c50,
        emissive: 0x3b2336,
        emissiveIntensity: 0.24,
        roughness: 0.40
      });
      const caruncleSpecs = [
        [0, 0.332, 0.02, 0.032, 0.038],
        [0, 0.292, -0.14, 0.026, 0.032]
      ];
      for (let ci = 0; ci < caruncleSpecs.length; ci++) {
        const [cx, cy, cz, cr, ch] = caruncleSpecs[ci];
        const bump = new THREE.Mesh(this._geos.sphereLow, caruncleMat);
        bump.scale.set(cr, ch, cr * 1.1);
        bump.position.set(cx, cy, cz);
        root.add(bump);
        const bumpTip = new THREE.Mesh(this._geos.sphereLow, babyToothMat);
        bumpTip.scale.setScalar(cr * 0.45);
        bumpTip.position.set(cx, cy + ch * 0.72, cz);
        root.add(bumpTip);
      }

      // 4) 앞·위 대각선으로 경쾌하게 뻗은 귀여운 새순 등불 초롱대 (징그러운 파란 실촉수 완전 삭제!)
      const lurePivot = new THREE.Group();
      lurePivot.position.set(0, 0.25, 0.24);

      const stalkPts = [
        [0, -0.01, -0.01],
        [0, 0.14, 0.08],
        [0, 0.26, 0.21],
        [0, 0.30, 0.33]
      ];
      const stalkGeo = this._taperedCurveGeo(stalkPts, 0.022, 0.009, 14, 7);
      const sPos = stalkGeo.attributes && stalkGeo.attributes.position;
      if (sPos) {
        const sCols = new Float32Array(sPos.count * 3);
        const cRoot = new THREE.Color('#4a3040');
        const cTip = new THREE.Color('#fef3c7');
        const cTmp = new THREE.Color();
        for (let i = 0; i < sPos.count; i++) {
          const tCol = Math.max(0, Math.min(1, (sPos.getZ(i) + 0.01) / 0.34));
          cTmp.copy(cRoot).lerp(cTip, Math.pow(tCol, 1.15));
          sCols[i * 3] = cTmp.r;
          sCols[i * 3 + 1] = cTmp.g;
          sCols[i * 3 + 2] = cTmp.b;
        }
        stalkGeo.setAttribute('color', new THREE.BufferAttribute(sCols, 3));
      }
      const stalkMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        emissive: 0x3b2336,
        emissiveIntensity: 0.24,
        roughness: 0.32
      });
      lurePivot.add(new THREE.Mesh(stalkGeo, stalkMat));

      const escaPos = new THREE.Vector3(0, 0.295, 0.345);
      const lureCore = new THREE.Mesh(
        this._geos.sphereLow,
        new THREE.MeshBasicMaterial({ color: 0xfde68a })
      );
      lureCore.scale.setScalar(0.084);
      lureCore.position.copy(escaPos);
      lureCore.userData = { glowRole: 'angler_core', noAutoCompact: true, baseScale: 0.084 };
      lurePivot.add(lureCore);

      const lureHalo = new THREE.Mesh(
        this._geos.sphereLow,
        new THREE.MeshBasicMaterial({
          color: 0x99f6e4,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      lureHalo.scale.setScalar(0.174);
      lureHalo.position.copy(escaPos);
      lureHalo.userData = { glowRole: 'angler_halo', noAutoCompact: true, baseScale: 0.174 };
      lurePivot.add(lureHalo);

      const lureOuterMist = new THREE.Mesh(
        this._geos.sphereLow,
        new THREE.MeshBasicMaterial({
          color: 0xfed7aa,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      lureOuterMist.scale.setScalar(0.258);
      lureOuterMist.position.copy(escaPos);
      lureOuterMist.userData = { glowRole: 'angler_mist', noAutoCompact: true, baseScale: 0.258 };
      lurePivot.add(lureOuterMist);

      // 등불 꼭대기에 달린 작고 귀여운 우유빛 붓꽃 새순 팁(짧고 통통한 꽃봉오리 깃 3장)
      const budLeafMat = new THREE.MeshBasicMaterial({
        color: 0xfff7ed,
        transparent: true,
        opacity: 0.90
      });
      const budOffsets = [
        [0, 0.068, 0.015, 0.20, 0],
        [-0.026, 0.056, 0.008, 0.16, 0.42],
        [0.026, 0.056, 0.008, 0.16, -0.42]
      ];
      for (let bi = 0; bi < budOffsets.length; bi++) {
        const [bx, by, bz, rx, rz] = budOffsets[bi];
        const budLeaf = new THREE.Mesh(this._geos.sphereLow, budLeafMat);
        budLeaf.scale.set(0.018, 0.042, 0.014);
        budLeaf.position.set(escaPos.x + bx, escaPos.y + by, escaPos.z + bz);
        budLeaf.rotation.set(rx, 0, rz);
        lurePivot.add(budLeaf);
      }

      root.add(lurePivot);
      anim.lurePivot = lurePivot;

      // 5) 우유빛 반투명 조개부채 지느러미 5개 정밀 배치 (가슴 2 · 뒤쪽 작은 등 1 · 뒤쪽 작은 뒷 1 · 둥근 부채 꼬리 1)
      const rearDorsal = new THREE.Mesh(this._geos.anglerSmallFanGeo || this._geos.fanTailFin, anglerVeilMat);
      rearDorsal.position.set(0, 0.16, -0.34);
      rearDorsal.rotation.x = 0.56;
      root.add(rearDorsal);

      const rearAnal = new THREE.Mesh(this._geos.anglerSmallFanGeo || this._geos.fanTailFin, anglerVeilMat);
      rearAnal.position.set(0, -0.15, -0.34);
      rearAnal.rotation.x = -0.54;
      root.add(rearAnal);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0, -0.45);
      const tailFan = new THREE.Mesh(this._geos.anglerTailFanGeo || this._geos.fanTailFin, anglerVeilMat);
      tailPivot.add(tailFan);
      root.add(tailPivot);
      anim.tailPivot = tailPivot;

      for (const side of [-1, 1]) {
        const fp = new THREE.Group();
        fp.position.set(side * 0.25, -0.04, -0.10);
        const handGeo = side > 0
          ? (this._geos.anglerHandFanGeo || this._geos.roundPectoral)
          : (this._geos.anglerHandFanGeoL || this._geos.roundPectoral);
        const fMesh = new THREE.Mesh(handGeo, anglerVeilMat);
        fMesh.rotation.y = -side * 0.28;
        fMesh.rotation.z = -side * 0.14;
        fp.add(fMesh);
        fp.userData.baseX = fp.position.x;
        root.add(fp);
        if (side < 0) anim.finL = fp; else anim.finR = fp;
      }

      // 6) 양 볼 위쪽(x = ±0.21, y = 0.13, z = 0.30)에 크고 초롱초롱하며 순한 흑갈색 왕방울 눈망울 + 반짝이는 흰 하이라이트!
      const lidMat = new THREE.MeshStandardMaterial({ color: 0x4a2f40, roughness: 0.42 });
      const irisMat = new THREE.MeshStandardMaterial({ color: 0x4a2c24, emissive: 0x241310, emissiveIntensity: 0.18, roughness: 0.16 });
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x140a0e, roughness: 0.08, metalness: 0.08 });
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const cheekBlushMat = new THREE.MeshBasicMaterial({ color: 0xf48fb1, transparent: true, opacity: 0.18, depthWrite: false });

      for (const side of [-1, 1]) {
        const eyeGrp = new THREE.Group();
        eyeGrp.position.set(side * 0.21, 0.13, 0.30);
        eyeGrp.rotation.y = side * 0.68;
        eyeGrp.rotation.x = -0.12;

        const lid = new THREE.Mesh(this._geos.sphereLow, lidMat);
        lid.scale.set(0.068, 0.068, 0.045);
        lid.position.set(0, 0, -0.008);
        eyeGrp.add(lid);

        const iris = new THREE.Mesh(this._geos.sphereLow, irisMat);
        iris.scale.set(0.060, 0.062, 0.048);
        iris.position.set(0, 0, 0.006);
        eyeGrp.add(iris);

        const pupil = new THREE.Mesh(this._geos.sphereLow, pupilMat);
        pupil.scale.set(0.048, 0.050, 0.042);
        pupil.position.set(0, 0.002, 0.016);
        eyeGrp.add(pupil);

        const glintMain = new THREE.Mesh(this._geos.sphereLow, shineMat);
        glintMain.scale.setScalar(0.018);
        glintMain.position.set(-side * 0.016, 0.020, 0.048);
        eyeGrp.add(glintMain);

        const glintSub = new THREE.Mesh(this._geos.sphereLow, shineMat);
        glintSub.scale.setScalar(0.009);
        glintSub.position.set(side * 0.018, -0.016, 0.046);
        eyeGrp.add(glintSub);

        root.add(eyeGrp);

        const blush = new THREE.Mesh(this._geos.sphereLow, cheekBlushMat);
        blush.scale.set(0.056, 0.032, 0.024);
        blush.position.set(side * 0.228, 0.048, 0.285);
        blush.rotation.y = side * 0.68;
        root.add(blush);
      }

    } else {
      // =======================================================================
      // 물범·해달·상어·광어·복어·초롱아귀·개복치·산호어·일반 어류 정밀 조형!
      // =======================================================================
      const isCetacean = false;
      const isPinniped = ['seal', 'sealion', 'otter'].includes(sh);
      const isHorizontalFluke = isPinniped;
      const isShark = ['shark', 'whaleshark', 'hammerhead', 'thresher', 'sawshark'].includes(sh);
      const isFlat = sh === 'flatfish';

      const bodySkin = sh === 'angler'
        ? this._getAnglerSkinMat()
        : this._getSkinMat(spec, isFlat ? 'top' : 'side');
      const anglerVeilMat = sh === 'angler' ? this._getAnglerVeilFinMat() : null;

      let bodyGeo = this._geos.fusiformBody;
      if (isPinniped) bodyGeo = this._geos.pinnipedBody;
      else if (sh === 'whaleshark') bodyGeo = this._geos.whaleSharkBody;
      else if (sh === 'sawshark') bodyGeo = this._geos.sawsharkBody;
      else if (sh === 'hammerhead') bodyGeo = this._geos.hammerheadBody;
      else if (isShark) bodyGeo = this._geos.sharkBody;
      else if (isFlat) bodyGeo = this._geos.flatfishDisc;
      else if (sh === 'sunfish') bodyGeo = this._geos.sunfishBody;
      else if (sh === 'angler') bodyGeo = this._geos.anglerBodyGeo;
      else if (sh === 'puffer') bodyGeo = this._geos.pufferBody;
      else if (sh === 'reeffish' || sh === 'lionfish') bodyGeo = this._geos.reefBody;
      else if (sh === 'grouper') bodyGeo = this._geos.grouperBody;

      const puffGroup = sh === 'puffer' ? new THREE.Group() : null;
      if (puffGroup) {
        root.add(puffGroup);
        anim.puffGroup = puffGroup;
      }

      const body = new THREE.Mesh(bodyGeo, bodySkin);
      if (spec.id === 'clownfish' || spec.id === 'pearl_clownfish') {
        body.scale.set(1.16, 1.06, 0.94);
      } else if (spec.id === 'butterfly' || spec.id === 'moon_glass_butterfly') {
        body.scale.set(0.84, 1.28, 0.96);
      } else if (spec.id === 'bluetang') {
        body.scale.set(0.86, 1.18, 1.02);
      } else if (spec.id === 'redseabream' || spec.id === 'stripedbeakfish') {
        body.scale.set(0.92, 1.16, 0.98);
      } else if (spec.id === 'bluefintuna') {
        body.scale.set(1.12, 1.08, 1.04);
      } else if (spec.id === 'koreanbullhead') {
        body.scale.set(0.95, 0.88, 1.18);
      } else if (spec.id === 'jejudamselfish') {
        body.scale.set(0.88, 1.16, 0.96);
      }
      (puffGroup || root).add(body);

      if (spec.id === 'eoreumchi' && this._geos.cone) {
        const barbelMat = this._getMat('#64748b');
        for (const side of [-1, 1]) {
          const bb = new THREE.Mesh(this._geos.cone, barbelMat);
          bb.scale.set(0.012, 0.055, 0.012);
          bb.position.set(side * 0.055, -0.045, 0.62);
          bb.rotation.x = Math.PI * 0.82;
          bb.rotation.z = side * 0.25;
          root.add(bb);
        }
      }

      const isYellowFinSpecies = spec.id === 'koreanbullhead' || spec.id === 'hwangssogari' || spec.id === 'jejudamselfish';
      const yellowFinMat = (isYellowFinSpecies || spec.id === 'bluetang') ? this._getFinMat('#facc15', { opacity: 0.94 }) : null;

      // 종별 시그니처 입체 디테일 추가
      if (isPinniped) {
        // 물범·강치·해달 귀여운 강아지 코 주둥이 + 까만 코콩!
        const muzzle = new THREE.Mesh(this._geos.sphereLow, matS);
        muzzle.scale.set(0.32, 0.24, 0.26);
        muzzle.position.set(0, 0.14, 0.78);
        root.add(muzzle);
        const nose = new THREE.Mesh(this._geos.sphereLow, this._getMat('#1f2937'));
        nose.scale.setScalar(0.11);
        nose.position.set(0, 0.18, 0.89);
        root.add(nose);

        if (spec.id === 'seaotter') {
          // 해달은 배영하듯 누워서 가슴 위에 귀여운 분홍 조개를 얹고 유영!
          body.rotation.z = Math.PI;
          const clam = new THREE.Mesh(this._geos.scallopShellGeo, this._getMat('#ffafcc', { glow: true }));
          clam.scale.setScalar(0.45);
          clam.position.set(0, 0.28, 0.12);
          root.add(clam);
        }
      } else if (sh === 'whaleshark') {
        // 고래상어 특유의 넓고 납작한 주둥이 정면에 자리한 가로형 여과섭식 입매와 밝은 크림빛 입술 테두리
        const mouthInMat = this._getMat('#0f172a');
        const mouthRimMat = this._getMat('#e2e8f0');
        const filterMouth = new THREE.Mesh(this._geos.sphereLow, mouthInMat);
        filterMouth.scale.set(0.46, 0.045, 0.08);
        filterMouth.position.set(0, -0.018, 0.845);
        root.add(filterMouth);
        const upperLipRim = new THREE.Mesh(this._geos.sphereLow, mouthRimMat);
        upperLipRim.scale.set(0.49, 0.028, 0.07);
        upperLipRim.position.set(0, 0.008, 0.842);
        root.add(upperLipRim);
      } else if (sh === 'hammerhead') {
        // 귀상어 특유의 일체형 물결 앞전 세팔로포일(망치 날개 머리, 노멀 반전·코 돌출 없이 매끄럽게 결합!)
        const cephalofoil = new THREE.Mesh(this._geos.hammerCephalofoil, bodySkin);
        root.add(cephalofoil);
      } else if (sh === 'sawshark') {
        // 톱상어 일체형 납작 톱주둥이 양옆에 교차 배열된 선명한 상아빛 톱니(Rostral Teeth) + 중앙 한 쌍의 긴 감각 수염(Barbels)!
        const toothMat = this._getMat('#fefae0', { shininess: 45 });
        const barbelMat = this._getMat('#e9c89b');
        const numPairs = 11;
        for (let k = 0; k < numPairs; k++) {
          const frac = k / (numPairs - 1); // 0(기저부 z=0.63) ~ 1(선단 z=1.58)
          const tz = 0.63 + frac * 0.95;
          const rt = (tz - 0.56) / 1.10;
          const edgeHalfW = 0.126 * (1 - Math.pow(Math.max(0, Math.min(1, rt)), 0.92) * 0.68);
          const isMajor = (k % 2 === 0);
          const toothLen = (isMajor ? 0.155 : 0.096) * (1 - frac * 0.22);
          const toothRad = isMajor ? 0.048 : 0.034;
          for (const side of [-1, 1]) {
            const tooth = new THREE.Mesh(this._geos.cone, toothMat);
            tooth.scale.set(toothRad, toothLen / 0.68, toothRad * 0.52);
            // 원뿔 꼭짓점이 바깥(±X) 수평으로 뻗고 뿌리는 톱날 가장자리 안쪽에 단단히 매립!
            tooth.rotation.z = -side * Math.PI * 0.5;
            tooth.rotation.y = side * 0.06;
            tooth.position.set(side * (edgeHalfW + toothLen * 0.36 - 0.014), 0.003 * (1 - rt), tz);
            root.add(tooth);
          }
        }
        // 톱주둥이 중간(z=1.08) 양옆 가장자리에서 자연스럽게 뻗어 나오는 톱상어 특유의 감각 수염 두 가닥!
        const barbelZ = 1.08;
        const brt = (barbelZ - 0.56) / 1.10;
        const barbelBaseX = 0.126 * (1 - Math.pow(brt, 0.92) * 0.68) - 0.012;
        for (const side of [-1, 1]) {
          const barbel = new THREE.Mesh(side > 0 ? this._geos.sawsharkBarbelGeo : this._geos.sawsharkBarbelGeoL, barbelMat);
          barbel.position.set(side * barbelBaseX, -0.008, barbelZ);
          root.add(barbel);
        }
      } else if (sh === 'angler') {
        // 1) 우아한 아치형 유인낚싯대(Illicium, anim.lurePivot) + 황금 코어 & 청록 외곽 이중 글로우 에스카 + 발광 촉수 필라멘트 2가닥
        const lurePivot = new THREE.Group();
        lurePivot.position.set(0, 0.24, 0.27);

        const rodCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.02, 0.0),
          new THREE.Vector3(0, 0.24, 0.12),
          new THREE.Vector3(0, 0.32, 0.30),
          new THREE.Vector3(0, 0.19, 0.44)
        ]);
        const rodMat = this._getMat('#312e81', { shininess: 55 });
        const rodMesh = new THREE.Mesh(new THREE.TubeGeometry(rodCurve, 14, 0.015, 7, false), rodMat);
        lurePivot.add(rodMesh);

        const escaPos = new THREE.Vector3(0, 0.175, 0.45);
        // 안쪽 따스한 황금 코어 (1.25배 선명 강화)
        const lureCore = new THREE.Mesh(this._geos.sphereLow, this._getMat('#fef08a', { glow: true }));
        lureCore.scale.setScalar(0.084);
        lureCore.position.copy(escaPos);
        lureCore.userData = { glowRole: 'angler_core', noAutoCompact: true, baseScale: 0.084 };
        lurePivot.add(lureCore);

        // 바깥쪽 청록·아쿠아 이중 발광 글로우 구체
        const lureHalo = new THREE.Mesh(this._geos.sphereLow, this._getMat('#67e8f9', { transparent: true, opacity: 0.50, glow: true }));
        lureHalo.scale.setScalar(0.174);
        lureHalo.position.copy(escaPos);
        lureHalo.userData = { glowRole: 'angler_halo', noAutoCompact: true, baseScale: 0.174 };
        lurePivot.add(lureHalo);

        const lureOuterMist = new THREE.Mesh(this._geos.sphereLow, this._getMat('#22d3ee', { transparent: true, opacity: 0.24, glow: true }));
        lureOuterMist.scale.setScalar(0.258);
        lureOuterMist.position.copy(escaPos);
        lureOuterMist.userData = { glowRole: 'angler_mist', noAutoCompact: true, baseScale: 0.258 };
        lurePivot.add(lureOuterMist);

        // 에스카 아래로 우아하게 하늘거리는 발광 촉수 필라멘트 2가닥
        const filMat = this._getMat('#a5f3fc', { transparent: true, opacity: 0.82, glow: true });
        for (const fSide of [-1, 1]) {
          const fCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(escaPos.x, escaPos.y - 0.02, escaPos.z),
            new THREE.Vector3(fSide * 0.042, escaPos.y - 0.085, escaPos.z + 0.035),
            new THREE.Vector3(fSide * 0.028, escaPos.y - 0.155, escaPos.z + 0.065)
          );
          lurePivot.add(new THREE.Mesh(new THREE.TubeGeometry(fCurve, 7, 0.0065, 5, false), filMat));
        }

        root.add(lurePivot);
        anim.lurePivot = lurePivot;

        // 2) 치켜올라간 아랫턱 라인을 따라 보석처럼 꽂힌 영롱한 반투명 수정 치아 6개
        if (this._geos.cone) {
          const crystalToothMat = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x67e8f9,
            emissiveIntensity: 0.34,
            roughness: 0.12,
            metalness: 0.10,
            transparent: true,
            opacity: 0.86
          });
          const toothAngles = [-0.62, -0.37, -0.13, 0.13, 0.37, 0.62];
          for (let ti = 0; ti < toothAngles.length; ti++) {
            const ta = toothAngles[ti];
            const isOuter = Math.abs(ta) > 0.30;
            const tH = isOuter ? 0.062 : 0.076;
            const tooth = new THREE.Mesh(this._geos.cone, crystalToothMat);
            tooth.scale.set(0.015, tH / 0.68, 0.013);
            const tx = Math.sin(ta) * 0.145;
            const tz = 0.455 + Math.cos(ta) * 0.072;
            const ty = -0.018 + (1.0 - Math.abs(ta)) * 0.016;
            tooth.position.set(tx, ty, tz);
            tooth.rotation.set(-0.22, ta * 0.5, -ta * 0.28);
            root.add(tooth);
          }
        }
      } else if (spec.id === 'filefish') {
        // 말쥐치 머리 위 귀여운 안테나 뿔 가시!
        const horn = new THREE.Mesh(this._geos.falcateDorsal, matS);
        horn.scale.set(0.6, 0.65, 0.35);
        horn.position.set(0, 0.48, 0.26);
        root.add(horn);
      } else if (spec.id === 'porcupinefish') {
        // 가시복(v661): 평상시 표면에 완전 납작 밀착 수납(flatScale 0.048) <-> 팽창 시 46개 방사형 밤송이 가시 직립(erectScale 0.340)!
        this._attachPufferSurfaceSpines(puffGroup || root, anim, {
          count: 46,
          hex: '#fdf8ee',
          shininess: 48,
          bodyScale: [1, 1, 1],
          bellySideOnly: false,
          flatScale: [0.048, 0.055, 0.048],
          erectScale: [0.165, 0.340, 0.165]
        });
      } else if (spec.id === 'pearl_clownfish') {
        // 진주흰동가리 전용: 이마를 장식하는 영롱한 3개의 진주 왕관 구슬!
        const pearlMat = this._getMat('#fff1f2', { glow: true, shininess: 95 });
        for (const [px, py, pz, sc] of [[0, 0.36, 0.34, 0.068], [-0.09, 0.33, 0.29, 0.052], [0.09, 0.33, 0.29, 0.052]]) {
          const orb = new THREE.Mesh(this._geos.sphereLow, pearlMat);
          orb.scale.setScalar(sc);
          orb.position.set(px, py, pz);
          root.add(orb);
        }
      } else if (spec.id === 'butterfly' || spec.id === 'moon_glass_butterfly') {
        // 나비고기·달빛 유리나비고기 시그니처: 길쭉한 뾰족 주둥이 + 등지느러미 뒤쪽 실깃 필라멘트!
        const snoutCone = new THREE.Mesh(this._geos.cone, matP);
        snoutCone.rotation.x = Math.PI / 2;
        snoutCone.scale.set(0.11, 0.24, 0.11);
        snoutCone.position.set(0, -0.02, 0.58);
        root.add(snoutCone);

        const filament = new THREE.Mesh(this._geos.butterflyFilamentGeo, finMat);
        root.add(filament);
      } else if (spec.id === 'bluetang') {
        // 블루탱 시그니처: 꼬리자루 양쪽 샛노란 방어용 가시(Caudal Spine) 한 쌍
        const tangSpineMat = this._getMat('#facc15', { glow: true });
        for (const side of [-1, 1]) {
          const cSpine = new THREE.Mesh(this._geos.cone, tangSpineMat);
          cSpine.scale.set(0.045, 0.12, 0.045);
          cSpine.rotation.set(-0.35, 0, -side * 1.15);
          cSpine.position.set(side * 0.095, 0, -0.44);
          root.add(cSpine);
        }
      } else if (spec.id === 'redseabream') {
        // 참돔 시그니처: 볼록한 이마 코브 + 앞등 가시 5개 + 양쪽 체측 코발트 블루 보석 구슬 각 6개!
        const hump = new THREE.Mesh(this._geos.sphereLow, matP);
        hump.scale.set(0.26, 0.20, 0.26);
        hump.position.set(0, 0.24, 0.34);
        root.add(hump);

        const spineMat = this._getMat('#fda4af', { shininess: 48 });
        for (let s = 0; s < 5; s++) {
          const sp = new THREE.Mesh(this._geos.cone, spineMat);
          sp.scale.set(0.036, 0.16 - s * 0.012, 0.048);
          sp.rotation.x = -0.30;
          sp.position.set(0, 0.43 - s * 0.012, 0.22 - s * 0.075);
          root.add(sp);
        }

        const gemMat = this._getMat('#38bdf8', { glow: true, shininess: 92 });
        const gemCoords = [
          [0.19, 0.15, 0.16], [0.21, 0.10, 0.04], [0.20, 0.17, -0.06],
          [0.18, 0.06, -0.14], [0.16, 0.14, -0.24], [0.13, 0.04, -0.32]
        ];
        for (const side of [-1, 1]) {
          gemCoords.forEach(([gx, gy, gz]) => {
            const gem = new THREE.Mesh(this._geos.sphereLow, gemMat);
            gem.scale.setScalar(0.038);
            gem.position.set(side * gx, gy, gz);
            root.add(gem);
          });
        }
      } else if (spec.id === 'stripedbeakfish') {
        // 돌돔 시그니처: 순백색 3D 앵무부리 상·하 입술 + 등 앞쪽 4개 흑백 가시 극조!
        const beakMat = this._getMat('#f8fafc', { shininess: 60 });
        const upperBeak = new THREE.Mesh(this._geos.cone, beakMat);
        upperBeak.rotation.x = Math.PI / 2 + 0.18;
        upperBeak.scale.set(0.11, 0.14, 0.08);
        upperBeak.position.set(0, 0.005, 0.56);
        root.add(upperBeak);
        const lowerBeak = new THREE.Mesh(this._geos.cone, beakMat);
        lowerBeak.rotation.x = Math.PI / 2 - 0.18;
        lowerBeak.scale.set(0.095, 0.12, 0.075);
        lowerBeak.position.set(0, -0.048, 0.54);
        root.add(lowerBeak);

        const dSpineMat = this._getMat('#0f172a', { shininess: 40 });
        for (let s = 0; s < 4; s++) {
          const sp = new THREE.Mesh(this._geos.cone, dSpineMat);
          sp.scale.set(0.036, 0.15 - s * 0.012, 0.048);
          sp.rotation.x = -0.28;
          sp.position.set(0, 0.43 - s * 0.01, 0.18 - s * 0.075);
          root.add(sp);
        }
      } else if (spec.id === 'sturgeon') {
        // 주둥이 밑면 곡선에 완전히 밀착된 4가닥의 은백색 감각 수염(Barbels)
        const barbelMat = this._getMat('#e2e8f0', { shininess: 35 });
        const barbelDefs = [
          { x: -0.056, y: -0.036, z: 0.56, len: 0.088, rotZ: -0.14 },
          { x: -0.020, y: -0.032, z: 0.61, len: 0.082, rotZ: -0.05 },
          { x:  0.020, y: -0.032, z: 0.61, len: 0.082, rotZ:  0.05 },
          { x:  0.056, y: -0.036, z: 0.56, len: 0.088, rotZ:  0.14 }
        ];
        for (const bd of barbelDefs) {
          const bMesh = new THREE.Mesh(this._geos.unitCone || this._geos.cone, barbelMat);
          bMesh.scale.set(0.014, bd.len, 0.014);
          bMesh.rotation.x = Math.PI * 0.96;
          bMesh.rotation.z = bd.rotZ;
          bMesh.position.set(bd.x, bd.y - bd.len * 0.38, bd.z);
          root.add(bMesh);
        }
        // 철갑상어 고유의 다이아몬드형 등마루 골판(Dorsal Scutes 6개) & 양옆 측선 골판(Lateral Scutes 7쌍)
        const scuteMat = this._getMat('#dbe4ee', { shininess: 68 });
        const dorsalScutes = [
          { z:  0.42, y: 0.148, sx: 0.038, sy: 0.034, sz: 0.056, rx: -0.22 },
          { z:  0.27, y: 0.172, sx: 0.044, sy: 0.040, sz: 0.064, rx: -0.08 },
          { z:  0.11, y: 0.178, sx: 0.046, sy: 0.042, sz: 0.066, rx:  0.00 },
          { z: -0.05, y: 0.170, sx: 0.044, sy: 0.040, sz: 0.064, rx:  0.06 },
          { z: -0.20, y: 0.156, sx: 0.040, sy: 0.036, sz: 0.058, rx:  0.10 },
          { z: -0.54, y: 0.098, sx: 0.030, sy: 0.026, sz: 0.044, rx:  0.14 }
        ];
        for (const ds of dorsalScutes) {
          const topScute = new THREE.Mesh(this._geos.octa || this._geos.scuteDiamondGeo, scuteMat);
          topScute.scale.set(ds.sx, ds.sy, ds.sz);
          topScute.position.set(0, ds.y, ds.z);
          topScute.rotation.x = ds.rx;
          root.add(topScute);
        }
        const latScutes = [
          { z:  0.34, x: 0.158, y: 0.018, s: 1.00 },
          { z:  0.20, x: 0.176, y: 0.016, s: 1.06 },
          { z:  0.06, x: 0.180, y: 0.014, s: 1.06 },
          { z: -0.08, x: 0.168, y: 0.012, s: 1.00 },
          { z: -0.22, x: 0.148, y: 0.010, s: 0.92 },
          { z: -0.36, x: 0.124, y: 0.008, s: 0.84 },
          { z: -0.50, x: 0.096, y: 0.006, s: 0.74 }
        ];
        for (const ls of latScutes) {
          for (const side of [-1, 1]) {
            const sideScute = new THREE.Mesh(this._geos.octa || this._geos.scuteDiamondGeo, scuteMat);
            sideScute.scale.set(0.026 * ls.s, 0.032 * ls.s, 0.048 * ls.s);
            sideScute.position.set(side * ls.x, ls.y, ls.z);
            sideScute.rotation.z = -side * 0.18;
            root.add(sideScute);
          }
        }
      } else if (sh === 'grouper') {
        // 바리과·황쏘가리 시그니처: 묵직하게 돌출된 아랫턱 + 5가시 등 왕관! (+ 황쏘가리는 황금 오라 후광)
        const lowerJaw = new THREE.Mesh(this._geos.sphereLow, matP);
        lowerJaw.scale.set(0.24, 0.13, 0.22);
        lowerJaw.rotation.x = -0.22;
        lowerJaw.position.set(0, -0.11, 0.56);
        root.add(lowerJaw);

        const gSpineMat = spec.id === 'hwangssogari'
          ? this._getMat('#facc15', { glow: true, shininess: 65 })
          : matS;
        for (let s = 0; s < 5; s++) {
          const sp = new THREE.Mesh(this._geos.cone, gSpineMat);
          sp.scale.set(0.036, 0.16 - s * 0.012, 0.048);
          sp.rotation.x = -0.30;
          sp.position.set(0, 0.36 - s * 0.01, 0.22 - s * 0.075);
          root.add(sp);
        }

        if (spec.id === 'hwangssogari') {
          const goldAura = new THREE.Mesh(
            bodyGeo,
            this._getMat('#fde047', { glow: true, transparent: true, opacity: 0.24 })
          );
          goldAura.scale.setScalar(1.06);
          root.add(goldAura);
        }
      } else if (spec.id === 'puffer') {
        // 복어 시그니처: 통통한 3D 볼살 + 분홍 볼터치 패드 + 앙증맞은 도넛 입술!
        const blushMat = this._getMat('#fda4af', { glow: true });
        for (const side of [-1, 1]) {
          const cheek = new THREE.Mesh(this._geos.sphereLow, matS);
          cheek.scale.set(0.18, 0.16, 0.16);
          cheek.position.set(side * 0.34, -0.04, 0.34);
          root.add(cheek);

          const blush = new THREE.Mesh(this._geos.sphereLow, blushMat);
          blush.scale.set(0.11, 0.08, 0.06);
          blush.position.set(side * 0.40, -0.03, 0.42);
          root.add(blush);
        }
        const lips = new THREE.Mesh(this._geos.torus, this._getMat('#fda4af', { shininess: 48 }));
        lips.scale.set(0.18, 0.18, 0.24);
        lips.position.set(0, -0.04, 0.49);
        root.add(lips);
        // 복섬(puffer): 배와 옆구리 표면에 돋아난 앙증맞은 크림빛 복어 잔가시(소극) 22개
        this._attachPufferSurfaceSpines(puffGroup || root, anim, {
          count: 22,
          hex: '#fffaf0',
          shininess: 42,
          bodyScale: [1, 1, 1],
          bellySideOnly: true,
          flatScale: [0.11, 0.08, 0.11],
          erectScale: [0.15, 0.19, 0.15]
        });
      } else if (spec.id === 'koreanbullhead') {
        // 황복 시그니처: 양 옆구리 입체 황금 띠 + 귀여운 입가 수염 한 쌍 + 배·옆구리 복어 잔가시 22개!
        const kbGoldMat = this._getMat('#ffb703', { glow: true, shininess: 55 });
        for (const side of [-1, 1]) {
          const bar = new THREE.Mesh(this._geos.cyl, kbGoldMat);
          bar.rotation.x = Math.PI / 2;
          bar.scale.set(0.065, 0.56, 0.045);
          bar.position.set(side * 0.38, -0.01, 0.02);
          root.add(bar);

          const barb = new THREE.Mesh(this._geos.cyl, kbGoldMat);
          barb.scale.set(0.024, 0.22, 0.024);
          barb.rotation.set(0.25, 0, side * 0.92);
          barb.position.set(side * 0.25, -0.06, 0.48);
          root.add(barb);
        }
        this._attachPufferSurfaceSpines(puffGroup || root, anim, {
          count: 22,
          hex: '#fffbeb',
          shininess: 42,
          bodyScale: [0.95, 0.88, 1.18],
          bellySideOnly: true,
          flatScale: [0.11, 0.08, 0.11],
          erectScale: [0.15, 0.19, 0.15]
        });
      }

      if (['bluefintuna', 'mackerel', 'yellowtail'].includes(spec.id)) {
        // 참다랑어·고등어·방어 시그니처: 꼬리자루 위아래 샛노란 3D 토막지느러미(Finlets) 위 5개 + 아래 5개!
        const finletMat = this._getMat('#facc15', { glow: true });
        for (let k = 0; k < 5; k++) {
          const fz = -0.34 - k * 0.072;
          const fyTop = 0.175 - k * 0.022;
          const fyBot = -0.175 + k * 0.022;
          const topFl = new THREE.Mesh(this._geos.cone, finletMat);
          topFl.scale.set(0.024, 0.088 - k * 0.008, 0.040);
          topFl.rotation.x = -0.36;
          topFl.position.set(0, fyTop, fz);
          root.add(topFl);

          const botFl = new THREE.Mesh(this._geos.cone, finletMat);
          botFl.scale.set(0.024, 0.088 - k * 0.008, 0.040);
          botFl.rotation.x = Math.PI + 0.36;
          botFl.position.set(0, fyBot, fz);
          root.add(botFl);
        }
      } else if (['koreansalmon', 'cherry_salmon', 'sweetfish'].includes(spec.id)) {
        // 연어·산천어·은어 시그니처: 등지느러미와 꼬리 사이 귀여운 3D 기름지느러미(Adipose fin)!
        const adipose = new THREE.Mesh(this._geos.falcateDorsal, finMat);
        adipose.scale.set(0.45, 0.38, 0.42);
        adipose.position.set(0, 0.21, -0.34);
        root.add(adipose);
      }

      // 1) 등지느러미 & 배(뒷)지느러미 (물범·광어 제외)
      if (!['seal', 'sealion', 'otter', 'flatfish'].includes(sh)) {
        const useRibbon = ['reeffish', 'grouper', 'puffer', 'angler'].includes(sh);
        const dorsalGeo = sh === 'lionfish'
          ? this._geos.featherFin
          : useRibbon
          ? this._geos.ribbonDorsal
          : this._geos.falcateDorsal;
        const dorsalMat = sh === 'angler'
          ? anglerVeilMat
          : ((isShark && spec.id !== 'sturgeon') ? finPrimaryMat : (isYellowFinSpecies ? yellowFinMat : finMat));
        const dorsal = new THREE.Mesh(dorsalGeo, dorsalMat);

        if (sh === 'lionfish') {
          dorsal.rotation.z = Math.PI / 2;
          dorsal.rotation.y = Math.PI / 2;
          dorsal.scale.set(1.25, 1.0, 1.35);
          dorsal.position.set(0, 0.46, 0.04);
        } else if (sh === 'sunfish') {
          // 개복치 특유의 위·아래 대칭 높이 솟은 지느러미!
          dorsal.scale.set(1.2, 1.85, 1.15);
          dorsal.position.set(0, 0.58, -0.18);
          const ventral = new THREE.Mesh(this._geos.falcateDorsal, finMat);
          ventral.scale.set(1.2, -1.85, 1.15);
          ventral.position.set(0, -0.58, -0.18);
          root.add(ventral);
        } else if (spec.id === 'sturgeon') {
          // 철갑상어: 등 중앙 골판 뒤쪽(후방 1/3 지점)에 단정하게 자리 잡은 단일 등지느러미 (제2등지느러미 생략)
          dorsal.scale.set(0.68, 0.56, 0.76);
          dorsal.position.set(0, 0.132, -0.37);
        } else if (sh === 'sawshark') {
          // 톱상어 특유의 간격 넓은 제1·제2 등지느러미 한 쌍!
          dorsal.scale.set(0.88, 0.78, 0.88);
          dorsal.position.set(0, 0.19, -0.06);
          const dorsal2 = new THREE.Mesh(this._geos.falcateDorsal, dorsalMat);
          dorsal2.scale.set(0.72, 0.64, 0.72);
          dorsal2.position.set(0, 0.13, -0.50);
          root.add(dorsal2);
        } else if (sh === 'hammerhead') {
          // 귀상어의 상징인 높고 우아하게 솟은 낫형 제1등지느러미 + 제2등지느러미!
          dorsal.scale.set(1.05, 1.26, 1.02);
          dorsal.position.set(0, 0.23, 0.02);
          const dorsal2 = new THREE.Mesh(this._geos.falcateDorsal, dorsalMat);
          dorsal2.scale.set(0.46, 0.42, 0.48);
          dorsal2.position.set(0, 0.11, -0.56);
          root.add(dorsal2);
        } else if (isShark) {
          dorsal.scale.set(0.98, 0.96, 0.96);
          dorsal.position.set(0, sh === 'whaleshark' ? 0.31 : 0.23, -0.02);
          const dorsal2 = new THREE.Mesh(this._geos.falcateDorsal, dorsalMat);
          dorsal2.scale.set(0.44, 0.38, 0.46);
          dorsal2.position.set(0, sh === 'whaleshark' ? 0.15 : 0.11, -0.56);
          root.add(dorsal2);
        } else if (sh === 'angler') {
          dorsal.scale.set(0.88, 0.92, 0.86);
          dorsal.position.set(0, 0.245, -0.16);
        } else {
          dorsal.scale.set(1.0, useRibbon ? 1.05 : 0.92, 1.0);
          dorsal.position.set(0, useRibbon ? 0.42 : 0.32, useRibbon ? -0.02 : -0.04);
        }
        root.add(dorsal);

        if (spec.id === 'clownfish' || spec.id === 'pearl_clownfish') {
          const trimMat = this._getMat(spec.id === 'pearl_clownfish' ? '#fb7185' : '#111827', { shininess: 40 });
          const dorsalTrim = new THREE.Mesh(dorsalGeo, trimMat);
          dorsalTrim.scale.set(0.65, 1.12, 1.06);
          dorsalTrim.position.set(0, 0.43, -0.055);
          root.add(dorsalTrim);
        }

        // 상어류도 해부학적 배지느러미(Pelvic fins)와 뒷지느러미(Anal fin, 톱상어는 무뒷지느러미목 특성 반영!) 추가
        if (isShark) {
          if (spec.id === 'sturgeon') {
            // 철갑상어: 몸통 아래쪽에 빈틈없이 밀착된 한 쌍의 배지느러미(Pelvic)와 뒷지느러미(Anal)
            for (const pSide of [-1, 1]) {
              const pelvic = new THREE.Mesh(this._geos.sweptPectoral, finMat);
              pelvic.scale.set(pSide * 0.30, 0.48, 0.34);
              pelvic.position.set(pSide * 0.068, -0.108, -0.25);
              pelvic.rotation.set(0.34, 0, -pSide * 0.38);
              root.add(pelvic);
            }
            const anal = new THREE.Mesh(this._geos.falcateDorsal, finMat);
            anal.scale.set(0.42, -0.34, 0.44);
            anal.position.set(0, -0.086, -0.49);
            root.add(anal);
          } else {
            for (const pSide of [-1, 1]) {
              const pelvic = new THREE.Mesh(this._geos.sweptPectoral, dorsalMat);
              pelvic.scale.set(pSide * 0.38, 0.75, 0.42);
              pelvic.position.set(pSide * 0.09, sh === 'sawshark' ? -0.11 : -0.15, -0.28);
              pelvic.rotation.set(0.18, 0, -pSide * 0.38);
              root.add(pelvic);
            }
            if (sh !== 'sawshark') {
              const anal = new THREE.Mesh(this._geos.falcateDorsal, dorsalMat);
              anal.scale.set(0.42, -0.34, 0.44);
              anal.position.set(0, -0.11, -0.58);
              root.add(anal);
            }
          }
        }

        // 산호어·어류는 아래쪽 뒷지느러미(Anal fin) + 한 쌍의 배지느러미(Pelvic fins)까지 해부학적으로 갖춰 진짜 물고기 실루엣 완성! (!isShark 조건으로 철갑상어 중복 지느러미 완전 차단)
        if (!isShark && sh !== 'sunfish' && (spec.category === 'fish' || spec.category === 'korea' || sh === 'angler')) {
          const analMat = sh === 'angler' ? anglerVeilMat : (isYellowFinSpecies ? yellowFinMat : finMat);
          const anal = new THREE.Mesh(this._geos.falcateDorsal, analMat);
          if (sh === 'angler') {
            anal.scale.set(0.76, -0.52, 0.72);
            anal.position.set(0, -0.195, -0.22);
          } else {
            anal.scale.set(0.82, -0.54, 0.74);
            anal.position.set(0, -0.27, -0.24);
          }
          root.add(anal);

          if (!isFlat && sh !== 'puffer' && sh !== 'angler') {
            for (const pSide of [-1, 1]) {
              const pelvic = new THREE.Mesh(this._geos.sweptPectoral, analMat);
              pelvic.scale.set(pSide * 0.32, 0.68, 0.38);
              pelvic.position.set(pSide * 0.08, -0.26, 0.08);
              pelvic.rotation.set(0.28, 0, -pSide * 0.55);
              root.add(pelvic);
            }
          }
        }
      }

      // 2) 꼬리지느러미 (개복치는 클라부스 일체형이므로 제외)
      if (sh !== 'sunfish') {
        const tailPivot = new THREE.Group();
        const tailZ = isShark ? -0.84 : sh === 'angler' ? -0.49 : (sh === 'reeffish' || sh === 'puffer') ? -0.58 : -0.74;
        tailPivot.position.set(0, 0, tailZ);

        let tGeo = this._geos.forkedTailFin;
        let tMat = finMat;
        if (isHorizontalFluke) {
          tGeo = this._geos.whaleFlukes;
          tMat = finPrimaryMat;
        } else if (isShark) {
          tGeo = this._geos.sharkTailFin;
          tMat = finPrimaryMat;
        } else if (['bluefintuna', 'mackerel', 'yellowtail'].includes(spec.id)) {
          tGeo = this._geos.lunateTailFin;
        } else if (['reeffish', 'grouper', 'puffer', 'angler', 'lionfish', 'flatfish'].includes(sh)) {
          tGeo = this._geos.fanTailFin;
          tMat = sh === 'angler' ? anglerVeilMat : ((spec.id === 'bluetang' || isYellowFinSpecies) ? yellowFinMat : finMat);
        }

        const tailMesh = new THREE.Mesh(tGeo, tMat);
        if (sh === 'thresher') {
          tailMesh.scale.set(1.0, 1.85, 1.95);
        } else if (sh === 'angler') {
          tailMesh.scale.set(1.06, 1.18, 1.14);
        } else if (isPinniped) {
          tailMesh.scale.set(0.75, 1.0, 0.85);
        } else if (isFlat) {
          tailMesh.rotation.z = Math.PI / 2;
          tailMesh.scale.setScalar(0.78);
        }
        if (spec.id === 'clownfish' || spec.id === 'pearl_clownfish') {
          const trimMat = this._getMat(spec.id === 'pearl_clownfish' ? '#fb7185' : '#111827', { shininess: 40 });
          const tailTrim = new THREE.Mesh(tGeo, trimMat);
          tailTrim.scale.set(0.65, 1.10, 1.08);
          tailTrim.position.set(0, 0, -0.015);
          tailPivot.add(tailTrim);
        }
        tailPivot.add(tailMesh);
        root.add(tailPivot);
        anim.tailPivot = tailPivot;
      }

      // 3) 양쪽 유선형 가슴지느러미 (날치·쏠배감팽은 화려한 날개형, 흰동가리는 둥근 부채형, 철갑상어는 배 아래 옆선 수평 날개형!)
      const isSturgeon = (spec.id === 'sturgeon');
      const useFeatherWing = sh === 'lionfish' || sh === 'flyingfish';
      const useRoundPec = spec.id === 'clownfish' || spec.id === 'pearl_clownfish' || sh === 'angler';
      const pecGeo = useFeatherWing
        ? this._geos.featherFin
        : (useRoundPec ? this._geos.roundPectoral : this._geos.sweptPectoral);
      const pecSpan = isSturgeon ? 0.72 : (spec.id === 'bluerobinfish' ? 1.58 : (sh === 'flyingfish' ? 1.65 : sh === 'lionfish' ? 1.35 : sh === 'sawshark' ? 0.98 : (isShark || isPinniped) ? 0.92 : sh === 'angler' ? 0.74 : (useRoundPec ? 0.68 : 0.56)));
      const pecX = isSturgeon ? 0.165
        : isFlat ? 0.34
        : sh === 'angler' ? 0.245
        : (sh === 'reeffish' || sh === 'lionfish' || sh === 'sunfish') ? 0.20
        : sh === 'whaleshark' ? 0.36
        : isShark ? 0.21
        : 0.30;
      const pecMat = sh === 'angler'
        ? anglerVeilMat
        : (isSturgeon
            ? finMat
            : ((spec.id === 'bluetang' || (isYellowFinSpecies && spec.id !== 'jejudamselfish'))
                ? yellowFinMat
                : ((sh === 'flyingfish' || sh === 'lionfish') ? finMat : finPrimaryMat)));

      for (const side of [-1, 1]) {
        const fp = new THREE.Group();
        fp.position.set(
          side * pecX,
          isSturgeon ? -0.096 : (isFlat ? 0.04 : sh === 'angler' ? -0.045 : (sh === 'sawshark' ? -0.09 : isShark ? -0.11 : -0.08)),
          isSturgeon ? 0.22 : (sh === 'angler' ? 0.13 : (sh === 'sawshark' ? 0.14 : 0.22))
        );
        const fMesh = new THREE.Mesh(pecGeo, pecMat);
        fMesh.scale.set(side * pecSpan, isSturgeon ? 1.08 : 1.15, pecSpan * (isSturgeon ? 0.90 : 0.92));
        fMesh.rotation.z = -side * (isSturgeon ? 0.12 : 0.18);
        if (isSturgeon) {
          fMesh.rotation.y = side * 0.18;
          fMesh.rotation.x = 0.24;
        }
        fp.add(fMesh);
        if (spec.id === 'bluerobinfish') {
          const innerWingMat = this._getFinMat('#1d4ed8', { opacity: 0.88 });
          const innerWing = new THREE.Mesh(this._geos.roundPectoral || pecGeo, innerWingMat);
          innerWing.scale.set(side * 1.38, 1.12, 1.25);
          innerWing.position.set(side * 0.02, 0.008, -0.015);
          innerWing.rotation.z = -side * 0.16;
          fp.add(innerWing);

          if (this._geos.cone) {
            const legMat = this._getMat('#fb923c', { shininess: 40 });
            for (let l = 0; l < 3; l++) {
              const leg = new THREE.Mesh(this._geos.cone, legMat);
              leg.scale.set(0.012, 0.11 - l * 0.012, 0.012);
              leg.position.set(side * (0.04 + l * 0.018), -0.06 - l * 0.01, 0.09 - l * 0.035);
              leg.rotation.x = Math.PI * 0.78;
              leg.rotation.z = -side * (0.28 + l * 0.08);
              fp.add(leg);
            }
          }
        }
        if (useRoundPec && sh !== 'angler') {
          const trimMat = this._getMat(spec.id === 'pearl_clownfish' ? '#fb7185' : '#111827', { shininess: 40 });
          const fTrim = new THREE.Mesh(pecGeo, trimMat);
          fTrim.scale.set(side * pecSpan * 1.09, 0.72, pecSpan * 0.92 * 1.09);
          fTrim.position.set(side * 0.015, 0, -0.01);
          fTrim.rotation.z = -side * 0.18;
          fp.add(fTrim);
        }
        fp.userData.baseX = fp.position.x;
        root.add(fp);
        if (side < 0) anim.finL = fp; else anim.finR = fp;
      }

      // 4) 생동감 있는 눈동자 배치 (광어는 등 위쪽에 금빛 홍채 링 + 초롱초롱한 윤슬 하이라이트가 살아있는 두 눈이 나란히!)
      if (isFlat) {
        const irisMat = this._getMat('#fde68a', { shininess: 80 });
        const eyeMat = this._getMat('#0b1320', { shininess: 140 });
        const glintMat = this._getMat('#ffffff', { glow: true });
        for (const offX of [-0.14, 0.04]) {
          const iris = new THREE.Mesh(this._geos.sphereLow, irisMat);
          iris.scale.set(0.115, 0.085, 0.115);
          iris.position.set(offX, 0.122, 0.44);
          root.add(iris);

          const e = new THREE.Mesh(this._geos.sphereLow, eyeMat);
          e.scale.set(0.088, 0.092, 0.088);
          e.position.set(offX, 0.132, 0.444);
          root.add(e);

          const glint = new THREE.Mesh(this._geos.sphereLow, glintMat);
          glint.scale.setScalar(0.026);
          glint.position.set(offX + 0.018, 0.168, 0.462);
          root.add(glint);
        }
      } else {
        const eyeX = sh === 'hammerhead' ? 0.725
          : sh === 'whaleshark' ? 0.355
          : sh === 'sawshark' ? 0.172
          : isShark ? 0.186
          : isPinniped ? 0.165
          : sh === 'angler' ? 0.205
          : (sh === 'reeffish' || sh === 'lionfish' || sh === 'sunfish') ? 0.20
          : sh === 'puffer' ? 0.36
          : 0.28;
        const eyeY = sh === 'hammerhead' ? 0.010
          : sh === 'whaleshark' ? 0.022
          : sh === 'sawshark' ? 0.032
          : isShark ? 0.045
          : isPinniped ? 0.20
          : sh === 'angler' ? 0.105
          : 0.08;
        const eyeZ = sh === 'hammerhead' ? 0.65
          : sh === 'whaleshark' ? 0.62
          : sh === 'sawshark' ? 0.36
          : isPinniped ? 0.62
          : isShark ? 0.52
          : sh === 'angler' ? 0.355
          : (sh === 'reeffish' || sh === 'puffer' || sh === 'sunfish') ? 0.38
          : 0.52;
        const eyeScale = sh === 'puffer' ? 1.12
          : sh === 'angler' ? 0.88
          : sh === 'hammerhead' ? 0.86
          : sh === 'whaleshark' ? 0.82
          : sh === 'sawshark' ? 0.68
          : isShark ? 0.88
          : (isPinniped ? 0.96 : 0.95);
        this._addCuteEyes(puffGroup || root, eyeX, eyeY, eyeZ, eyeScale);
      }
    }

    return { root, anim };
  }

  // 120종 모든 해양·수생 생물과 희귀·전설 생물을 얕은 여울·중층 산호초·외양·심해 전 수심대에 입체적으로 배치!
  _spawnAll100Species() {
    const catalog = window.Game.FISH_CATALOG || [];
    const zoneIndexMap = {};
    this.schools = [];

    const schoolOffsets = [
      { right: 0, up: 0, back: 0 },
      { right: -0.96, up: 0.28, back: -1.06 },
      { right: 1.02, up: -0.22, back: -1.14 },
      { right: -0.54, up: -0.32, back: -1.98 },
      { right: 0.58, up: 0.34, back: -2.08 },
      { right: 0.04, up: 0.20, back: -2.84 },
      { right: -1.48, up: -0.14, back: -1.92 },
      { right: 1.50, up: 0.18, back: -2.02 },
      { right: -0.82, up: 0.38, back: -3.36 },
      { right: 0.84, up: -0.30, back: -3.46 },
      { right: -1.82, up: 0.26, back: -3.02 },
      { right: 1.86, up: -0.24, back: -3.12 },
      { right: -0.40, up: -0.38, back: -4.18 },
      { right: 0.46, up: 0.32, back: -4.30 },
      { right: -1.22, up: 0.24, back: -4.92 },
      { right: 1.26, up: -0.26, back: -5.04 }
    ];

    const hideoutDwellerSet = new Set([
      'octopus', 'webfootoctopus',
      'bluecrab', 'snowcrab', 'redkingcrab', 'hermitcrab',
      'spinylobster', 'mantisshrimp', 'kurumaprawn',
      'oliveflounder', 'stingray', 'skate'
    ]);

    const livelyReefOrKelpSet = new Set([
      'clownfish', 'bluetang', 'butterfly', 'filefish', 'puffer', 'porcupinefish', 'lionfish',
      'koreanseahorse', 'thornyseahorse', 'redseabream', 'stripedbeakfish',
      'redspottedgrouper',
      'swiri', 'gaksibungeo', 'sweetfish', 'cherry_salmon', 'koreanbullhead',
      'greenturtle', 'bluedragon', 'pearl_clownfish', 'seabunny',
      'damselfish', 'chromis', 'mandarinfish', 'boxfish', 'cleanerwrasse', 'gobies'
    ]);

    const dolphinPodSet = new Set(['finlessporpoise', 'indo_dolphin', 'commondolphin', 'pink_sakura_dolphin', 'galaxy_dolphin']);
    const cetaceanPairSet = new Set(['beluga', 'orca', 'minkewhale', 'humpback', 'graywhale', 'spermwhale', 'bluewhale', 'narwhal', 'starlight_narwhal', 'legend_rainbow_whale']);
    const isOceanDiet = Boolean(
      this.world &&
      typeof this.world._isOceanRideAndFantasyBiomeFeatureOn === 'function' &&
      this.world._isOceanRideAndFantasyBiomeFeatureOn()
    );

    // 심해(deep) 및 외양 대형종 생태계 개체 수 테이블: 개발계에서는 대형 고래·상어·가오리를 종당 1마리(혹등·은하수돌고래만 2마리)로 감축하여 조우 감동과 시야 확보!
    const deepAbundanceMap = isOceanDiet
      ? {
          manta: 1,
          aurora_emperor_manta: 1,
          spottedeagle: 1,
          skate: 1,
          stingray: 1,
          humpback: 2,
          bluewhale: 1,
          spermwhale: 1,
          orca: 1,
          minkewhale: 1,
          graywhale: 1,
          beluga: 2,
          narwhal: 1,
          starlight_narwhal: 1,
          legend_rainbow_whale: 1,
          galaxy_dolphin: 2,
          whaleshark: 1,
          sunfish: 1,
          hammerhead: 1,
          thresher: 1,
          greatwhite: 1,
          sawshark: 1,
          coelacanth: 1,
          barreleye: 1,
          vampiresquid: 1,
          combjelly: 1,
          sturgeon: 1,
          leatherback: 1,
          angler: 2,
          dumbooctopus: 2,
          phantom_queen_jelly: 1,
          kelpgrouper: 1,
          snowcrab: 1,
          redkingcrab: 2,
          octopus: 2
        }
      : {
          // 1) 만타가오리 & 대형 가오리 편대
          manta: 4,                  // 대왕만타가오리: 1마리 -> 4마리
          aurora_emperor_manta: 3,   // 오로라 황제만타: 2마리 -> 3마리
          spottedeagle: 3,           // 점박이매가오리: 심해 초입~외양 3마리
          skate: 4,                  // 심해 홍어: 4마리
          stingray: 3,               // 노랑가오리: 3마리

          // 2) 고래류 (심해에서 자주 마주치는 웅장한 고래 가족·무리)
          humpback: 4,               // 혹등고래: 2마리 -> 4마리 (어미+아기 2가족)
          bluewhale: 3,              // 대왕고래: 1마리 -> 3마리
          spermwhale: 3,             // 향유고래: 2마리 -> 3마리
          orca: 3,                   // 범고래: 2마리 -> 3마리
          minkewhale: 3,             // 밍크고래: 2마리 -> 3마리
          graywhale: 3,              // 귀신고래: 2마리 -> 3마리
          beluga: 3,                 // 벨루가: 2마리 -> 3마리
          narwhal: 3,                // 일각고래: 1마리 -> 3마리
          starlight_narwhal: 2,      // 별빛일각고래: 1마리 -> 2마리
          legend_rainbow_whale: 2,   // 전설 무지개고래: 1마리 -> 2마리
          galaxy_dolphin: 3,         // 은하수 돌고래: 2마리 -> 3마리

          // 3) 고래상어·대형 외양 상어·개복치·산갈치
          whaleshark: 3,             // 고래상어: 1마리 -> 3마리
          sunfish: 3,                // 개복치: 1마리 -> 3마리
          hammerhead: 3,             // 귀상어: 1마리 -> 3마리
          thresher: 2,               // 환도상어: 1마리 -> 2마리
          greatwhite: 2,             // 백상아리: 1마리 -> 2마리
          sawshark: 3,               // 톱상어: 2마리 -> 3마리
          coelacanth: 2,             // 실러캔스: 외해 심해 2마리
          sturgeon: 2,               // 철갑상어: 2마리
          leatherback: 3,            // 장수거북: 2마리 -> 3마리

          // 4) 심해 고유 생물
          angler: 4,
          dumbooctopus: 4,
          barreleye: 2,
          vampiresquid: 2,
          combjelly: 3,
          phantom_queen_jelly: 3,    // 심해 여왕해파리: 2마리 -> 3마리
          kelpgrouper: 3,
          snowcrab: 3,
          redkingcrab: 3,
          octopus: 3
        };

    const coastalShowcaseCountMap = {
      spottedseal: 2,
      koreanotter: 2,
      finlessporpoise: 2,
      greenturtle: 2,
      puffer: 2,
      koreanbullhead: 1,
      porcupinefish: 2,
      clownfish: 2,
      pearl_clownfish: 1,
      beluga: 2
    };

    const spawnSingleSpec = (spec) => {
      const zKey = spec.depthZone || 'reef';
      zoneIndexMap[zKey] = (zoneIndexMap[zKey] || 0) + 1;
      const slot = zoneIndexMap[zKey];

      // 해달(seaotter): 물가 코앞 과밀을 피해 동북쪽·서남쪽 중수심 해초숲 2곳에 부부 2쌍(총 4마리) 여유롭게 배치!
      if (spec.id === 'seaotter') {
        const otterPairSpots = [
          { ang: 0.85, r: 36.5 }, // 0번 부부: 동북쪽 해초숲
          { ang: 3.95, r: 37.5 }  // 1번 부부: 서남쪽 해초숲
        ];
        for (let pIdx = 0; pIdx < otterPairSpots.length; pIdx++) {
          const sp = otterPairSpots[pIdx];
          const ax = Math.cos(sp.ang) * sp.r;
          const az = Math.sin(sp.ang) * sp.r;
          const pairGroup = { id: `school_seaotter_${pIdx}`, speciesId: spec.id, leader: null, members: [] };
          this.schools.push(pairGroup);
          const pairCreated = [];
          for (let mIdx = 0; mIdx < 2; mIdx++) {
            const copyIndex = pIdx * 2 + mIdx;
            const created = this._spawnSingleCreature(
              spec,
              slot + pIdx * 17,
              copyIndex,
              { group: pairGroup, offset: schoolOffsets[mIdx], isLeader: mIdx === 0 }
            );
            if (created) {
              created.kelpClusterAnchor = { x: ax, z: az };
              created.centerOffset = { x: ax, z: az };
              created.orbitR = sp.r;
              created.baseAngle = sp.ang;
              created.angle = sp.ang;
              created._fixedSeaotterAnchor = true;
              const sideOff = (mIdx === 0 ? -0.28 : 0.28);
              const px0 = ax + Math.cos(sp.ang) * sideOff;
              const pz0 = az - Math.sin(sp.ang) * sideOff;
              const gY0 = this.world ? this.world.getGroundHeight(px0, pz0) : -3.0;
              created.baseDepth = Math.max(gY0 + 0.65, -1.08);
              created.root.position.set(px0, created.baseDepth, pz0);
              if (mIdx === 0) pairGroup.leader = created;
              else created.schoolLeader = pairGroup.leader;
              pairGroup.members.push(created);
              pairCreated.push(created);
            }
          }
          if (pairCreated.length === 2) {
            pairCreated[0]._otterPartner = pairCreated[1];
            pairCreated[1]._otterPartner = pairCreated[0];
          }
        }
        return;
      }

      // 해파리·클리오네류는 무리 짓지 않고 각자 바닷속 곳곳을 자유롭게 단독 유영!
      const isJellyLike = spec.category === 'jelly' || spec.shape === 'jellyfish' || spec.shape === 'clione';
      const isCoastalShowcaseGuaranteed = Object.prototype.hasOwnProperty.call(coastalShowcaseCountMap, spec.id);
      const schoolCnt = isJellyLike ? 1 : (Number(spec.schoolSize) || 1);
      const isSmallReefSchooler = !isJellyLike && !isCoastalShowcaseGuaranteed && !spec.isStaticCoral && spec.shape !== 'penguin' && (spec.sizeScale || 1) <= 0.58 && (zKey === 'reef' || zKey === 'estuary' || zKey === 'pelagic');
      const isMultiSchoolSpecies = !isJellyLike && !isCoastalShowcaseGuaranteed && (schoolCnt >= 3 || isSmallReefSchooler) && !spec.isStaticCoral && spec.shape !== 'penguin' && (spec.sizeScale || 1) <= 1.08;
      const boostedSchoolCnt = schoolCnt > 1
        ? (isOceanDiet ? Math.min(3, Math.max(2, Math.round(schoolCnt * 0.5))) : Math.min(5, Math.max(3, Math.round(schoolCnt * 0.85))))
        : 1;

      if (isMultiSchoolSpecies) {
        // 개발계(isOceanDiet)에서는 종당 1개 어군(2~3마리)으로 절반 감축하고 3개 수심대에 고르게 분산!
        const perSchoolCount = isOceanDiet
          ? Math.min(3, Math.max(2, Math.round(schoolCnt * 0.5)))
          : Math.min(4, Math.max(3, Math.round(Math.max(3, schoolCnt) * 0.72)));
        const allowLagoonShoal = (spec.sizeScale || 1) <= 0.50 && (zKey === 'reef' || zKey === 'estuary') && (slot % 4 === 1);
        const schoolGroupCount = isOceanDiet ? 1 : 2;
        for (let sIdx = 0; sIdx < schoolGroupCount; sIdx++) {
          const isLagoon = isOceanDiet
            ? (sIdx === 0 && (slot % 3 === 1))
            : (sIdx === 0 && allowLagoonShoal);
          const isOuterSlope = isOceanDiet
            ? (sIdx === 0 && (slot % 3 === 2))
            : (sIdx === 0 && !allowLagoonShoal);
          const isDeepReef = isOceanDiet
            ? (sIdx === 0 && (slot % 3 === 0))
            : (sIdx === 1);
          const curSchoolSize = isOceanDiet
            ? perSchoolCount
            : (isDeepReef ? Math.max(3, Math.round(perSchoolCount * 0.9)) : perSchoolCount);
          const schoolGroup = {
            id: `school_${spec.id}_${sIdx}`,
            speciesId: spec.id,
            lagoonSchool: isLagoon,
            outerSlopeSchool: isOuterSlope,
            deepReefSchool: isDeepReef,
            leader: null,
            members: []
          };
          this.schools.push(schoolGroup);
          for (let memberIdx = 0; memberIdx < curSchoolSize; memberIdx++) {
            const scOffset = schoolOffsets[memberIdx % schoolOffsets.length];
            const created = this._spawnSingleCreature(
              spec,
              slot + sIdx * 23,
              sIdx * perSchoolCount + memberIdx,
              {
                group: schoolGroup,
                offset: scOffset,
                isLeader: memberIdx === 0,
                lagoonSchool: isLagoon,
                outerSlopeSchool: isOuterSlope,
                deepReefSchool: isDeepReef
              }
            );
            if (created) {
              if (memberIdx === 0) schoolGroup.leader = created;
              else created.schoolLeader = schoolGroup.leader;
              schoolGroup.members.push(created);
            }
          }
        }
        return;
      }

      const count = spec.isStaticCoral
        ? (zKey === 'deep' ? 12 : 10)
        : isCoastalShowcaseGuaranteed
        ? coastalShowcaseCountMap[spec.id]
        : deepAbundanceMap[spec.id]
        ? deepAbundanceMap[spec.id]
        : spec.shape === 'penguin'
        ? (isOceanDiet ? 2 : 3)
        : dolphinPodSet.has(spec.id)
        ? (isOceanDiet ? 2 : 3)
        : cetaceanPairSet.has(spec.id)
        ? (isOceanDiet ? 1 : 2)
        : isJellyLike
        ? (isOceanDiet
            ? (spec.id === 'moonjelly' || spec.id === 'clione' ? 2 : 1)
            : (spec.id === 'moonjelly' || spec.id === 'clione' ? 4 : (spec.sizeScale <= 1.25 ? 3 : 2)))
        : boostedSchoolCnt > 1
        ? boostedSchoolCnt
        : isOceanDiet
        ? 1
        : hideoutDwellerSet.has(spec.id)
        ? 2
        : livelyReefOrKelpSet.has(spec.id)
        ? 2
        : (spec.sizeScale <= 1.25 && !spec.preferredSpot)
        ? 2
        : (spec.sizeScale <= 1.65 && (zKey === 'reef' || zKey === 'pelagic'))
        ? 2
        : 1;

      let schoolGroup = null;
      if (!isJellyLike && boostedSchoolCnt > 1 && !spec.isStaticCoral && spec.shape !== 'penguin') {
        schoolGroup = { id: `school_${spec.id}`, speciesId: spec.id, leader: null, members: [] };
        this.schools.push(schoolGroup);
      }

      for (let copy = 0; copy < count; copy++) {
        const scOffset = schoolGroup ? schoolOffsets[copy % schoolOffsets.length] : null;
        const created = this._spawnSingleCreature(
          spec,
          slot + (schoolGroup ? 0 : copy * 23),
          copy,
          schoolGroup ? { group: schoolGroup, offset: scOffset, isLeader: copy === 0 } : null
        );
        if (schoolGroup && created) {
          if (copy === 0) schoolGroup.leader = created;
          else created.schoolLeader = schoolGroup.leader;
          schoolGroup.members.push(created);
        }
      }
    };

    // 부팅 첫 프레임에는 해변(물 밖)에서 보이지 않는 바닷속 생물을 동기 생성하지 않고,
    // 매 프레임 9종씩 비동기 분할 생성(Time-Sliced Background Spawning)하여 초기 로딩을 초고속화!
    let cursor = 0;
    this._spawnComplete = false;
    this._spawnAccelerated = false;
    this._spawnStarted = false;
    this._spawnDelayTimer = null;

    const finishSpawning = () => {
      this._spawnComplete = true;
      this._kickSpawnNow = null;
      this._assignEcologicalHabitats();
      if (window.oceanApp && typeof window.oceanApp._applyRestoredProgress === 'function') {
        window.oceanApp._applyRestoredProgress();
      }
      if (window.oceanApp && typeof window.oceanApp._updateBookBadge === 'function') {
        window.oceanApp._updateBookBadge();
      }
      if (window.oceanApp && typeof window.oceanApp._syncActiveBuddyChipUI === 'function') {
        window.oceanApp._syncActiveBuddyChipUI();
      }
      if (window.oceanApp && typeof window.oceanApp._scheduleBackgroundUnderwaterPrewarm === 'function') {
        window.oceanApp._scheduleBackgroundUnderwaterPrewarm(120, true);
      }
    };

    const stepSpawnBatch = () => {
      this._spawnStarted = true;
      if (this._spawnDelayTimer) {
        clearTimeout(this._spawnDelayTimer);
        this._spawnDelayTimer = null;
      }
      const app = window.oceanApp;
      const isUnderwaterNow = Boolean(app && app.isUnderwater);
      if (this.world && !this.world._underwaterPropsBuilt) {
        if (isUnderwaterNow) {
          if (typeof this.world.ensureUnderwaterPropsBuilt === 'function') {
            this.world.ensureUnderwaterPropsBuilt();
          }
        } else if (typeof this.world.startUnderwaterPropsBuildAsync === 'function') {
          this.world.startUnderwaterPropsBuildAsync(() => {
            if (!this._spawnComplete) {
              if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(stepSpawnBatch);
              } else {
                setTimeout(stepSpawnBatch, 16);
              }
            }
          });
          return;
        } else if (typeof this.world.ensureUnderwaterPropsBuilt === 'function') {
          this.world.ensureUnderwaterPropsBuilt();
        }
      }
      // 물속 잠수 중에는 빠르게 스폰(12.0ms / 최대 8종)하고,
      // 물 밖 육지 해변에서는 3.0ms / 최대 2종으로 제한하여 해변 산책 60프레임 반응성 유지
      const budgetMs = isUnderwaterNow ? 12.0 : 3.0;
      const maxPerFrame = isUnderwaterNow ? 8 : 2;
      const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      let spawnedThisFrame = 0;

      while (cursor < catalog.length && spawnedThisFrame < maxPerFrame) {
        const spec = catalog[cursor++];
        if (spec) spawnSingleSpec(spec);
        spawnedThisFrame++;
        const elapsed = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
        if (elapsed >= budgetMs) break;
      }

      if (cursor < catalog.length) {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(stepSpawnBatch);
        } else {
          setTimeout(stepSpawnBatch, 16);
        }
      } else {
        finishSpawning();
      }
    };

    this._kickSpawnNow = () => {
      if (this._spawnComplete || this._spawnStarted) return;
      if (this._spawnDelayTimer) {
        clearTimeout(this._spawnDelayTimer);
        this._spawnDelayTimer = null;
      }
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(stepSpawnBatch);
      } else {
        stepSpawnBatch();
      }
    };

    // 첫 WebGL 프레임 이후 수중 프롭 마이크로 분할 빌드에 이어 650ms 뒤 백그라운드 점진 스폰 시작
    this._spawnDelayTimer = setTimeout(() => {
      this._spawnDelayTimer = null;
      if (!this._spawnStarted && !this._spawnComplete) {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(stepSpawnBatch);
        } else {
          stepSpawnBatch();
        }
      }
    }, 650);
  }

  _assignEcologicalHabitats() {
    if (!this.world) return;
    const hideouts = Array.isArray(this.world.seabedHideouts) ? this.world.seabedHideouts : [];
    const kelpAnchors = Array.isArray(this.world.kelpGatherAnchors) ? this.world.kelpGatherAnchors : [];
    const allPublicCorals = Array.isArray(this.world.coralRestAnchors)
      ? this.world.coralRestAnchors.filter(a => !a.spotId || a.spotId === 'public' || a.spotId === 'reef' || a.spotId === 'deep')
      : [];
    const reefCoralAnchors = allPublicCorals.filter(a => !a.isDeepAnchor && Math.hypot(a.x, a.z) < 56.0);
    const deepCoralAnchors = allPublicCorals.filter(a => a.isDeepAnchor || Math.hypot(a.x, a.z) >= 54.0);

    const potHiders = new Set(['octopus', 'webfootoctopus']);
    const creviceHiders = new Set(['spinylobster', 'kelpgrouper']);
    const sandBurrowers = new Set([
      'bluecrab', 'snowcrab', 'redkingcrab', 'hermitcrab',
      'mantisshrimp', 'kurumaprawn', 'oliveflounder', 'stingray', 'skate', 'mudskipper'
    ]);
    const kelpGatherers = new Set(['koreanseahorse', 'thornyseahorse', 'filefish', 'greenturtle', 'koreanotter', 'seaotter']);
    const coralGatherers = new Set([
      'clownfish', 'pearl_clownfish', 'bluetang', 'butterfly', 'redseabream', 'stripedbeakfish',
      'lionfish', 'porcupinefish', 'puffer', 'koreanbullhead', 'greenturtle', 'redspottedgrouper',
      'damselfish', 'chromis', 'mandarinfish', 'boxfish', 'cleanerwrasse',
      'jejudamselfish', 'bluerobinfish'
    ]);
    const deepCoralVisitors = new Set(['dumbooctopus', 'barreleye', 'angler']);

    const pickBestAnchor = (list, x, z, preferredKind, penaltyStep = 4.0) => {
      if (!list.length) return null;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const d = Math.hypot(a.x - x, a.z - z);
        const kindBonus = (preferredKind && a.kind === preferredKind) ? -28.0 : 0;
        const usedPenalty = (a._ecoAssigned || 0) * penaltyStep;
        const score = d * 0.42 + usedPenalty + kindBonus;
        if (score < bestScore) {
          bestScore = score;
          best = a;
        }
      }
      if (best) best._ecoAssigned = (best._ecoAssigned || 0) + 1;
      return best;
    };

    const deepHideouts = hideouts.filter(h => Math.hypot(h.x, h.z) >= 50.0);
    const midHideouts = hideouts.filter(h => Math.hypot(h.x, h.z) < 54.0);
    const isOceanDiet = Boolean(window.Game && window.Game.FEATURES && window.Game.FEATURES.oceanRideAndFantasyBiome);

    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      if (!c || c.isStaticCoral || c.isAmbientRealmCreature || c.schoolLeader) continue;
      const specScale = (c.spec && c.spec.sizeScale) ? c.spec.sizeScale : 1.0;
      if (isOceanDiet && this._isPelagicOrDeepSpecies(c.spec, specScale, c.effectiveScale || 1.0)) continue;
      if (specScale >= 1.55 || (c.effectiveScale || 1.0) >= 1.55) continue;
      const sid = c.speciesId;
      const pos = c.root.position;

      if (potHiders.has(sid) || creviceHiders.has(sid) || sandBurrowers.has(sid)) {
        const prefKind = potHiders.has(sid)
          ? (c.copyIdx < 3 ? 'pot' : 'crevice')
          : (creviceHiders.has(sid) ? 'crevice' : (sid === 'redkingcrab' && c.copyIdx % 2 === 1 ? 'crevice' : 'hollow'));
        // 심해 은신 생물(대왕문어·대게·왕게·먹장어·홍어·다금바리)은 심해 암초·해구 은신처(r >= 50m)에 우선 배정!
        const candidateHideouts = c.depthZone === 'deep'
          ? (deepHideouts.length ? deepHideouts : hideouts)
          : (midHideouts.length ? midHideouts : hideouts);
        const hideout = pickBestAnchor(candidateHideouts, pos.x, pos.z, prefKind, 85.0);
        if (hideout) {
          const cSize = c.effectiveScale || ((c.spec && c.spec.sizeScale) ? c.spec.sizeScale : 1.0);
          const targetHideoutScale = Math.max(
            hideout.scale || 1.0,
            hideout.kind === 'pot'
              ? (1.00 + Math.min(0.26, cSize * 0.18))
              : (1.02 + Math.min(0.30, cSize * 0.22))
          );
          hideout.scale = targetHideoutScale;
          hideout.outerSpan = (hideout.kind === 'pot' ? 3.8 : hideout.kind === 'crevice' ? 3.95 : 4.10) * targetHideoutScale;
          if (hideout.group && hideout.group.scale) {
            hideout.group.scale.setScalar(targetHideoutScale);
          }

          const slotInHideout = Math.max(0, (hideout._ecoAssigned || 1) - 1);
          const rYaw = hideout.rotY || 0;
          const frontOff = hideout.kind === 'pot'
            ? (0.56 * targetHideoutScale)
            : (hideout.kind === 'crevice' ? (0.64 * targetHideoutScale) : (0.20 * targetHideoutScale));
          c.burrowAnchor = hideout;
          // 동일 은신처를 공유하는 개체가 있더라도 은신 시간대(11.5초)가 절대 겹치지 않도록 12초씩 완전 교대!
          c.burrowCycleOffset = (slotInHideout * 12.0 + (i % 7) * 0.85) % 24.0;
          c._wasInBurrow = slotInHideout === 0;
          c.centerOffset = { x: hideout.x, z: hideout.z };
          c.orbitR = 4.2 + (c.copyIdx % 3) * 1.3;
          const gY = (typeof hideout.y === 'number') ? hideout.y : this.world.getGroundHeight(hideout.x, hideout.z);
          c.baseDepth = gY + (hideout.kind === 'hollow' ? 0.22 : (hideout.kind === 'pot' ? 0.68 * targetHideoutScale : 0.42 * targetHideoutScale));
          if (slotInHideout === 0) {
            c.root.position.set(hideout.x + Math.sin(rYaw) * frontOff, c.baseDepth, hideout.z + Math.cos(rYaw) * frontOff);
          } else {
            const outAng = rYaw + (slotInHideout % 2 === 0 ? 1.1 : -1.1);
            c.root.position.set(hideout.x + Math.sin(outAng) * 3.8, Math.min(-1.2, c.baseDepth + 0.9), hideout.z + Math.cos(outAng) * 3.8);
          }
          c.root.rotation.y = rYaw;
          continue;
        }
      }

      // 심해 발광 산호 정원 주변에 모이는 심해 자유 유영종(덤보문어·앵무조개·초롱아귀 일부 개체)
      if (c.depthZone === 'deep' && deepCoralVisitors.has(sid) && c.copyIdx % 2 === 0 && deepCoralAnchors.length) {
        const dAnc = pickBestAnchor(deepCoralAnchors, pos.x, pos.z, null, 2.2);
        if (dAnc) {
          c.coralClusterAnchor = dAnc;
          c.restAnchor = dAnc;
          c.ecoPhaseOffset = (i * 3.3) % 25.0;
          const rOff = 1.25 + (c.copyIdx % 4) * 0.65;
          const ang = c.angle;
          const rx = dAnc.x + Math.cos(ang) * rOff;
          const rz = dAnc.z + Math.sin(ang) * rOff;
          const gY = this.world.getGroundHeight(rx, rz);
          c.centerOffset = { x: dAnc.x, z: dAnc.z };
          c.orbitR = 4.6 + (c.copyIdx % 3) * 1.5;
          const ry = Math.min(-10.5, Math.max(gY + 0.85, (dAnc.y || gY + 1.0) + 0.65));
          c.baseDepth = ry;
          c.root.position.set(rx, ry, rz);
          continue;
        }
      }

      const isSmallReefFish = c.depthZone === 'reef' && (c.spec.sizeScale || 1) <= 1.02 && !c.spec.preferredSpot;
      if (!c._fixedSeaotterAnchor && (kelpGatherers.has(sid) || (isSmallReefFish && i % 9 === 1)) && kelpAnchors.length) {
        const kAnc = pickBestAnchor(kelpAnchors, pos.x, pos.z, null, 1.8);
        if (kAnc) {
          c.kelpClusterAnchor = kAnc;
          c.ecoPhaseOffset = (i * 2.9) % 25.0;
          const rOff = 0.85 + (c.copyIdx % 3) * 0.48;
          const ang = c.angle;
          const kx = kAnc.x + Math.cos(ang) * rOff;
          const kz = kAnc.z + Math.sin(ang) * rOff;
          const gY = this.world.getGroundHeight(kx, kz);
          c.centerOffset = { x: kAnc.x, z: kAnc.z };
          c.orbitR = 3.4 + (c.copyIdx % 3) * 1.2;
          c.root.position.set(kx, Math.min(-1.45, gY + 1.15 + (c.copyIdx % 3) * 0.45), kz);
          continue;
        }
      }

      if (!c._fixedSeaotterAnchor && (coralGatherers.has(sid) || isSmallReefFish || (c.spec.likesCoralRest && (c.spec.sizeScale || 1) <= 1.18)) && reefCoralAnchors.length) {
        const cAnc = pickBestAnchor(reefCoralAnchors, pos.x, pos.z, null, 1.25);
        if (cAnc) {
          c.coralClusterAnchor = cAnc;
          c.restAnchor = cAnc;
          c.ecoPhaseOffset = (i * 3.1) % 25.0;
          const rOff = 0.85 + (c.copyIdx % 4) * 0.46;
          const ang = c.angle;
          const rx = cAnc.x + Math.cos(ang) * rOff;
          const rz = cAnc.z + Math.sin(ang) * rOff;
          const gY = this.world.getGroundHeight(rx, rz);
          c.centerOffset = { x: cAnc.x, z: cAnc.z };
          c.orbitR = 3.6 + (c.copyIdx % 3) * 1.25;
          const ry = Math.min(-1.55, Math.max(gY + 0.52, (cAnc.y || gY + 0.6) + 0.28));
          c.root.position.set(rx, ry, rz);
        }
      }
    }
  }

  _findNearestCoralRestAnchor(x, z, targetSpaceId = 'public') {
    const anchors = (this.world && Array.isArray(this.world.coralRestAnchors)) ? this.world.coralRestAnchors : [];
    if (!anchors.length) return null;
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const anchorSpace = (a.spotId && ['coral_garden', 'blue_cave', 'kelp_forest', 'sea_of_light', 'my_sanctuary'].includes(a.spotId))
        ? a.spotId
        : 'public';
      if (anchorSpace !== targetSpaceId) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      const usedPenalty = (a._assignedCount || 0) * 3.5;
      const score = d + usedPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best) {
      best._assignedCount = (best._assignedCount || 0) + 1;
    }
    return best;
  }

  _spawnSingleCreature(spec, seedNum, copyIdx, schoolInfo = null, realmOpts = null) {
    let root, anim;
    try {
      const built = this._buildCreatureModel(spec);
      root = built.root;
      anim = built.anim;
    } catch (buildErr) {
      const THREE = window.THREE;
      root = new THREE.Group();
      const fbMesh = new THREE.Mesh(this._geos.fusiformBody || this._geos.sphere, this._getMat(spec.primary || '#48cae4'));
      root.add(fbMesh);
      root.scale.setScalar(spec.sizeScale || 1.0);
      anim = { pedunclePivot: null, tailTipBone: null, tailPivot: null, finL: null, finR: null, wingTipL: null, wingTipR: null, spineBones: null, bell: null, segments: null, tentacles: null };
    }

    const spaceId = (realmOpts && realmOpts.spaceId) ? realmOpts.spaceId : 'public';
    const isAmbientRealm = Boolean(realmOpts && realmOpts.isAmbientRealm);
    const isStaticCoral = Boolean(spec.isStaticCoral && !isAmbientRealm);
    const rawScale = spec.sizeScale || 1.0;
    const isCetacean = ['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale'].includes(spec.shape);

    // 개체별 치어·아성체·성체 자연 스케일 변주 (어종 간 극소형 0.36 ~ 초대형 9.20 격차 위에 개체별 다양성까지 부여!)
    let indivScaleMult = 1.0;
    if (!isAmbientRealm && !isStaticCoral) {
      if (spec.id === 'pink_sakura_dolphin') {
        indivScaleMult = copyIdx === 0 ? 1.06 : 0.94;
      } else if (spec.id === 'porcupinefish' || spec.id === 'dumbooctopus') {
        indivScaleMult = [1.04, 0.98, 1.12, 1.00][(seedNum + copyIdx) % 4];
      } else if (isCetacean) {
        if (['finlessporpoise', 'indo_dolphin', 'commondolphin'].includes(spec.id)) {
          indivScaleMult = [1.08, 0.90, 0.72][copyIdx % 3];
        } else if (copyIdx > 0) {
          // 어미 고래와 함께 유영하는 아기·아성체 고래 연출!
          indivScaleMult = 0.68;
        } else {
          indivScaleMult = 1.04;
        }
      } else if (schoolInfo) {
        indivScaleMult = schoolInfo.isLeader
          ? 1.12
          : (0.62 + ((seedNum * 7 + copyIdx * 13) % 11) * 0.052);
      } else if (spec.shape === 'lobster' || spec.shape === 'shrimp') {
        indivScaleMult = [0.76, 0.84, 0.92, 1.00][(seedNum + copyIdx) % 4];
      } else if (spec.shape !== 'penguin' && rawScale < 2.2) {
        const sizeBand = [0.60, 0.76, 0.95, 1.15, 0.68, 1.26, 0.84];
        indivScaleMult = sizeBand[(seedNum + copyIdx * 3) % sizeBand.length];
      }
    }

    const effectiveScale = isAmbientRealm
      ? (spaceId === 'my_sanctuary' ? Math.min(1.48, rawScale) : Math.min(3.5, rawScale))
      : Number((rawScale * indivScaleMult).toFixed(3));
    root.scale.setScalar(effectiveScale);
    root.visible = false;
    const parentGroup = (realmOpts && realmOpts.parentGroup) ? realmOpts.parentGroup : this.publicCreaturesGroup;
    parentGroup.add(root);

    const zKey = spec.depthZone || 'reef';
    const isOceanDiet = Boolean(window.Game && window.Game.FEATURES && window.Game.FEATURES.oceanRideAndFantasyBiome);
    const isLargeSpecies = !isStaticCoral && spec.shape !== 'penguin' && (rawScale >= 1.55 || effectiveScale >= 1.55);
    const isGiantSpecies = !isStaticCoral && spec.shape !== 'penguin' && (rawScale >= 3.0 || effectiveScale >= 2.85);
    const isLargeMarine = effectiveScale >= 2.1;
    const isJellyLike = spec.category === 'jelly' || spec.shape === 'jellyfish' || spec.shape === 'clione';
    const isPelagicOrDeepMover = isOceanDiet && !isStaticCoral && !isAmbientRealm && this._isPelagicOrDeepSpecies(spec, rawScale, effectiveScale);
    const isDeepGiantMover = isOceanDiet && !isStaticCoral && !isAmbientRealm && this._isDeepGiantSpecies(spec, rawScale, effectiveScale);
    let orbitR = 34;
    let baseAngle = ((seedNum * 2.39996) + (schoolInfo ? copyIdx * 0.14 : copyIdx * 2.199)) % (Math.PI * 2);
    if (isOceanDiet && isJellyLike && !isAmbientRealm) {
      const angDiff = Math.atan2(Math.sin(baseAngle - 1.58), Math.cos(baseAngle - 1.58));
      if (Math.abs(angDiff) < 0.52) {
        baseAngle = (baseAngle + (angDiff >= 0 ? 0.95 : -0.95) + Math.PI * 2) % (Math.PI * 2);
      }
    }
    let centerOffset = null;

    const isCoastalShowcaseDolphin = !isAmbientRealm && (
      spec.id === 'beluga' || spec.id === 'finlessporpoise' || spec.id === 'indo_dolphin' || spec.id === 'pink_sakura_dolphin'
    );
    const isCoastalShowcaseMammalOrTurtle = !isAmbientRealm && (
      spec.id === 'spottedseal' || spec.id === 'koreanotter' || spec.id === 'greenturtle'
    );
    const isCoastalShowcaseReef = !isAmbientRealm && (
      spec.id === 'clownfish' || spec.id === 'pearl_clownfish' || spec.id === 'puffer' || spec.id === 'koreanbullhead' || spec.id === 'porcupinefish'
    );

    if (isAmbientRealm) {
      centerOffset = { x: 0, z: 0 };
      if (spaceId === 'my_sanctuary') {
        orbitR = 14.8 + ((seedNum + copyIdx * 2) % 4) * 1.45;
      } else {
        const maxSpotR = spaceId === 'blue_cave' ? 12.6 : 17.2;
        orbitR = 5.6 + ((seedNum * 3 + copyIdx * 5) % 9) * ((maxSpotR - 5.6) / 8.2);
      }
    } else if (isCoastalShowcaseDolphin) {
      // 벨루가·상괭이·남방큰돌고래·분홍돌고래: 섬 360도 전역 중수심 산호초·여울(r = 38.0 ~ 50.25m) 고른 분산 회유!
      centerOffset = null;
      orbitR = 38.0 + ((seedNum * 3 + copyIdx * 5) % 8) * 1.75;
    } else if (isCoastalShowcaseMammalOrTurtle) {
      // 점박이물범·한국수달·푸른바다거북: 섬 360도 전역 중수심 모래·산호 여울(r = 35.0 ~ 47.25m) 고른 분산!
      centerOffset = null;
      orbitR = 35.0 + ((seedNum * 3 + copyIdx * 5) % 8) * 1.75;
    } else if (isCoastalShowcaseReef) {
      // 흰동가리·복섬·황복·가시복: 섬 360도 전역 중수심 산호 여울(r = 34.0 ~ 46.25m) 고른 분산!
      centerOffset = null;
      orbitR = 34.0 + ((seedNum * 3 + copyIdx * 5) % 8) * 1.75;
    } else if (isDeepGiantMover) {
      // 개발계: 대형 고래류, 고래상어, 백상아리·귀상어·환도상어, 대왕만타가오리, 장수거북, 개복치, 산갈치 등은 심해 전역(r = 58.0 ~ 84.0m) 회유
      centerOffset = null;
      orbitR = 58.0 + ((seedNum * 3 + copyIdx * 7) % 14) * 2.0;
    } else if (isPelagicOrDeepMover) {
      // 개발계: 바다거북, 물범·강치·물개, 가오리, 돌고래, 중형 상어 및 중대형 어종은 외해·심해(r = 52.0 ~ 77.35m) 전역 회유
      centerOffset = null;
      orbitR = 52.0 + ((seedNum * 5 + copyIdx * 7) % 14) * 1.95;
    } else if (spec.shape === 'manta' || spec.id === 'spottedeagle') {
      // 만타가오리·매가오리 편대는 심해 초입 경사면부터 바로 만날 수 있도록 r = 50.0 ~ 76.4m 구간에 배치!
      centerOffset = null;
      orbitR = 50.0 + ((seedNum * 3 + copyIdx * 5) % 13) * 2.2;
    } else if (isLargeSpecies) {
      // 고래류·고래상어·대형 상어·개복치류는 심해 초입~외양(r = 51.0 ~ 81.0m)에 고르게 배치!
      centerOffset = null;
      orbitR = isGiantSpecies
        ? (55.0 + ((seedNum * 3 + copyIdx * 5) % 12) * 2.2)
        : (51.0 + ((seedNum * 3 + copyIdx * 7) % 14) * 2.1);
    } else if (schoolInfo && schoolInfo.lagoonSchool) {
      orbitR = 28.2 + (seedNum % 6) * 1.35;
    } else if (schoolInfo && schoolInfo.outerSlopeSchool) {
      // 외곽 산호 경사면~심해 초입 군영 (r = 48.0 ~ 64.0m)
      orbitR = 48.0 + ((seedNum + copyIdx) % 9) * 2.0;
    } else if (schoolInfo && schoolInfo.deepReefSchool) {
      // 해저 깊은 산호 화원 주변을 유영하는 작은 물고기 떼 (r = 56.0 ~ 80.0m)
      orbitR = 56.0 + ((seedNum * 3 + copyIdx * 5) % 12) * 2.15;
    } else if (zKey === 'estuary') {
      orbitR = 26.8 + ((seedNum + copyIdx * 2) % 6) * 2.4;
    } else if (zKey === 'surface') {
      orbitR = 26.0 + ((seedNum + copyIdx * 3) % 9) * 5.0;
    } else if (zKey === 'benthic') {
      orbitR = 27.5 + ((seedNum + copyIdx * 3) % 12) * 3.8;
    } else if (zKey === 'reef') {
      orbitR = isCetacean
        ? (42.0 + ((seedNum + copyIdx * 3) % 7) * 2.6)
        : isJellyLike
        ? (31.5 + ((seedNum + copyIdx * 5) % 10) * 2.6)
        : (copyIdx === 1
            ? (46.0 + ((seedNum + copyIdx * 5) % 8) * 2.0)
            : (29.5 + ((seedNum + copyIdx * 5) % 14) * 2.35));
    } else if (zKey === 'ice') {
      // 북쪽 펭귄 유빙섬(-42, -38) 주변 차가운 바닷길! (소형 펭귄·클리오네 전용)
      centerOffset = { x: -42.0, z: -38.0 };
      orbitR = spec.shape === 'penguin' && copyIdx === 0
        ? (2.2 + (seedNum % 3) * 0.65)
        : (10.6 + ((seedNum + copyIdx * 2) % 5) * 2.2);
    } else if (zKey === 'pelagic') {
      orbitR = 46.0 + ((seedNum + copyIdx * 5) % 12) * 2.45;
    } else if (zKey === 'deep') {
      // 공개 바다 심해 구역(r = 58.0 ~ 82.0m): 외해 깊은 곳에만 소수 배치
      orbitR = 58.0 + ((seedNum * 3 + copyIdx * 7) % 13) * 2.0;
    }

    const dir = (seedNum + copyIdx) % 2 === 0 ? 1 : -1;
    const isHorizontalFluke = ['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale', 'seal', 'sealion', 'otter'].includes(spec.shape);
    const shType = spec.shape;
    const bodyRadius = isStaticCoral
      ? effectiveScale * 0.46
      : isCetacean
      ? effectiveScale * (spec.id === 'bluewhale' ? 0.25 : 0.28)
      : (shType === 'eel' || shType === 'ribbon')
      ? effectiveScale * 0.19
      : (shType === 'coelacanth' || shType === 'shark' || shType === 'whaleshark' || shType === 'hammerhead' || shType === 'thresher' || shType === 'sawshark')
      ? effectiveScale * 0.28
      : (shType === 'manta' || shType === 'ray' || shType === 'turtle' || shType === 'sunfish')
      ? effectiveScale * 0.40
      : effectiveScale * 0.33;
    const bodyHalfLen = isStaticCoral
      ? 0.04
      : isCetacean
      ? effectiveScale * 0.88
      : (shType === 'eel' || shType === 'ribbon')
      ? effectiveScale * 0.82
      : shType === 'sawshark'
      ? effectiveScale * 0.96
      : (shType === 'coelacanth' || shType === 'shark' || shType === 'whaleshark' || shType === 'hammerhead' || shType === 'thresher')
      ? effectiveScale * 0.62
      : (shType === 'barreleye' || shType === 'fusiform' || shType === 'school' || shType === 'squid' || shType === 'eel_short')
      ? effectiveScale * 0.32
      : effectiveScale * 0.12;
    const pickRadius = isStaticCoral
      ? Math.max(0.62, Math.min(1.38, bodyRadius * 1.25 + 0.16))
      : isCetacean
      ? Math.max(0.66, Math.min(1.56, bodyRadius * 1.06))
      : Math.max(0.48, Math.min(1.42, bodyRadius * 1.38 + 0.20));
    const hitRadius = bodyHalfLen + pickRadius + 0.65;

    let customCoralPatchPos = null;
    if (isStaticCoral) {
      const useDeepPatch = (zKey === 'deep' || copyIdx >= 8);
      const patches = (this.world && Array.isArray(this.world.reefPatchCenters))
        ? this.world.reefPatchCenters.filter(p => (useDeepPatch ? p.tier === 'deep' : p.tier !== 'deep'))
        : null;
      if (patches && patches.length > 0 && !isAmbientRealm) {
        const patch = patches[(seedNum * 5 + copyIdx * 7) % patches.length];
        const subAng = ((seedNum * 2.39996) + copyIdx * 1.85) % (Math.PI * 2);
        const subR = (0.28 + ((seedNum + copyIdx * 3) % 5) * 0.15) * (patch.radius || 5.2);
        customCoralPatchPos = {
          x: patch.x + Math.cos(subAng) * subR,
          z: patch.z + Math.sin(subAng) * subR
        };
        const maxCoralR = isOceanDiet ? 84.0 : 68.0;
        orbitR = Math.hypot(customCoralPatchPos.x, customCoralPatchPos.z);
        if (orbitR > maxCoralR) {
          const clampRatio = maxCoralR / orbitR;
          customCoralPatchPos.x *= clampRatio;
          customCoralPatchPos.z *= clampRatio;
          orbitR = maxCoralR;
        }
        baseAngle = Math.atan2(customCoralPatchPos.z, customCoralPatchPos.x);
      } else {
        if (zKey === 'deep' || copyIdx >= 8) {
          orbitR = 50.0 + ((seedNum * 3 + copyIdx * 5) % 9) * 2.0;
        } else if (copyIdx >= 5) {
          orbitR = 46.0 + ((seedNum + copyIdx * 3) % 9) * 2.4;
        } else {
          orbitR = 26.8 + (seedNum % 8) * 3.4 + copyIdx * 3.6;
        }
        baseAngle = ((seedNum * 1.91) + copyIdx * 2.09) % (Math.PI * 2);
        const testX = Math.cos(baseAngle) * orbitR;
        const testZ = Math.sin(baseAngle) * orbitR;
        const stX = (this.world && this.world.underwaterBubbleSpring) ? this.world.underwaterBubbleSpring.x : -52.0;
        const stZ = (this.world && this.world.underwaterBubbleSpring) ? this.world.underwaterBubbleSpring.z : 52.0;
        if (Math.hypot(testX - stX, testZ - stZ) < 9.5) {
          baseAngle = (baseAngle + 0.22) % (Math.PI * 2);
        }
        orbitR = Math.min(isOceanDiet ? 84.0 : 68.0, orbitR);
      }
    }

    let cx = customCoralPatchPos
      ? customCoralPatchPos.x
      : (centerOffset ? centerOffset.x + Math.cos(baseAngle) * orbitR : Math.cos(baseAngle) * orbitR);
    let cz = customCoralPatchPos
      ? customCoralPatchPos.z
      : (centerOffset ? centerOffset.z + Math.sin(baseAngle) * orbitR : Math.sin(baseAngle) * orbitR);
    let gY = isAmbientRealm
      ? this.world._getRealmGroundHeight(spaceId, cx, cz)
      : this.world.getGroundHeight(cx, cz);

    const sampleStaticCoralFloorY = (px, pz) => {
      if (this.world && typeof this.world._getAnchoredSeabedY === 'function') {
        return this.world._getAnchoredSeabedY(px, pz, Math.max(0.68, effectiveScale * 0.72), spaceId, 0.16);
      }
      return this.world.getGroundHeight(px, pz) - 0.18;
    };

    let baseDepth = -4.2;
    if (isStaticCoral) {
      baseDepth = Math.min(-1.6, sampleStaticCoralFloorY(cx, cz));
    } else if (isAmbientRealm) {
      if (spaceId === 'my_sanctuary') {
        baseDepth = Math.min(-0.68, Math.max(gY + 0.35, -0.95 - (seedNum % 2) * 0.22));
      } else if (spaceId === 'blue_cave') {
        baseDepth = Math.min(-3.8, gY + 2.2 + ((seedNum + copyIdx * 3) % 7) * 2.4);
      } else if (spaceId === 'sea_of_light') {
        baseDepth = Math.min(-4.2, gY + 2.6 + ((seedNum + copyIdx * 3) % 8) * 2.8);
      } else if (spaceId === 'kelp_forest') {
        baseDepth = Math.min(-3.5, gY + 2.0 + ((seedNum + copyIdx * 3) % 7) * 2.3);
      } else {
        baseDepth = Math.min(-3.2, gY + 1.8 + ((seedNum + copyIdx * 3) % 6) * 2.3);
      }
    } else if (isCoastalShowcaseDolphin) {
      // 벨루가·상괭이·남방큰돌고래·분홍돌고래: 수심 -2.3 ~ -3.8m 밝은 산호초 중층!
      const targetDepth = -2.3 - (copyIdx % 3) * 0.72;
      baseDepth = Math.min(-2.3, Math.max(gY + 1.05, targetDepth));
    } else if (isCoastalShowcaseMammalOrTurtle) {
      // 점박이물범·한국수달·푸른바다거북: 얕은 여울 밝은 중하층!
      const targetDepth = -2.05 - (copyIdx % 3) * 0.48;
      baseDepth = Math.min(-1.85, Math.max(gY + 0.72, targetDepth));
    } else if (isCoastalShowcaseReef) {
      const targetDepth = -1.95 - (copyIdx % 3) * 0.42;
      baseDepth = Math.min(-1.75, Math.max(gY + 0.62, targetDepth));
    } else if (isDeepGiantMover) {
      const minFloorPad = Math.max(2.4, effectiveScale * 0.52);
      const targetDepth = -8.5 - ((seedNum + copyIdx * 3) % 7) * 1.55;
      baseDepth = Math.min(-7.5, Math.max(gY + minFloorPad, targetDepth));
    } else if (isPelagicOrDeepMover) {
      const isBenthicRay = (spec.shape === 'ray' && spec.id !== 'spottedeagle');
      if (isBenthicRay) {
        baseDepth = Math.min(-6.5, gY + 1.15);
      } else {
        const minFloorPad = Math.max(1.5, effectiveScale * 0.45);
        const targetDepth = -6.2 - ((seedNum + copyIdx * 3) % 6) * 1.55;
        baseDepth = Math.min(-5.8, Math.max(gY + minFloorPad, targetDepth));
      }
    } else if (isLargeSpecies || spec.shape === 'manta' || spec.id === 'spottedeagle') {
      // 만타가오리·고래상어·돌고래류 및 대형 고래의 절반(copyIdx % 2 === 0)은 심해 중상층(-6.8m ~ -14.5m),
      // 나머지 절반(copyIdx % 2 === 1)은 심해 중하층(-13.5m ~ -22.5m)을 입체적으로 유영!
      const minFloorPad = isGiantSpecies ? Math.max(3.0, effectiveScale * 0.58) : Math.max(2.0, effectiveScale * 0.50);
      const isUpperPelagicTier = (copyIdx % 2 === 0);
      const maxDeepCeil = isUpperPelagicTier ? -6.8 : -13.5;
      const targetDepth = isUpperPelagicTier
        ? (-7.2 - ((seedNum + copyIdx * 3) % 6) * 1.35)
        : (-13.8 - ((seedNum + copyIdx * 3) % 6) * 1.65);
      baseDepth = Math.min(maxDeepCeil, Math.max(gY + minFloorPad, targetDepth));
    } else if (schoolInfo && schoolInfo.lagoonSchool) {
      baseDepth = Math.min(-1.75, Math.max(gY + 0.85, -2.05 - (seedNum % 3) * 0.45));
    } else if (schoolInfo && schoolInfo.outerSlopeSchool) {
      baseDepth = Math.min(-5.8, Math.max(gY + 1.4, gY + 2.4 + ((seedNum + copyIdx) % 5) * 1.5));
    } else if (schoolInfo && schoolInfo.deepReefSchool) {
      // 해저 깊은 산호 화원 바로 위(-8.2m ~ 해저 바닥 + 2.8m)를 무리 지어 유영!
      baseDepth = Math.min(-8.2, Math.max(gY + 1.15, gY + 1.95 + ((seedNum + copyIdx) % 4) * 0.85));
    } else if (zKey === 'surface') {
      baseDepth = spec.shape === 'seabird' ? 0.06 : -0.45;
    } else if (zKey === 'benthic') {
      baseDepth = gY + 0.36;
    } else if (zKey === 'estuary') {
      baseDepth = Math.min(-1.35, Math.max(gY + 0.55, -1.55 - ((seedNum + copyIdx) % 3) * 0.55));
    } else if (zKey === 'ice') {
      baseDepth = spec.shape === 'penguin' && copyIdx === 0
        ? 0.85
        : (-2.5 - ((seedNum + copyIdx) % 5) * 1.15);
    } else if (zKey === 'reef') {
      // 수면 몰림 방지: 해저 지형(gY)을 따라 중층·하층 산호초 수심(-2.3m ~ -12.5m)에 고르게 분포!
      baseDepth = isJellyLike
        ? Math.min(-2.6, Math.max(gY + 1.6, -3.2 - ((seedNum + copyIdx * 2) % 6) * 1.25))
        : Math.min(-2.1, Math.max(gY + 0.85, gY + 1.25 + ((seedNum + copyIdx * 2) % 5) * 0.92));
    } else if (zKey === 'pelagic') {
      baseDepth = Math.min(-4.2, Math.max(gY + 2.2, -5.8 - ((seedNum + copyIdx * 2) % 7) * 1.9));
    } else if (zKey === 'deep') {
      // 심해 수심(-11.8m ~ -29.8m): 심해 해저 암반 근처부터 심해 중층까지 풍성하게 배치!
      baseDepth = Math.min(-11.8, Math.max(gY + 1.35, gY + 1.85 + ((seedNum + copyIdx * 3) % 7) * 2.05));
    }

    if (isStaticCoral && !isAmbientRealm && this.world && typeof this.world.resolveUnderwaterObstacles === 'function') {
      const coralCheckPos = { x: cx, y: baseDepth + 0.35, z: cz };
      for (let p = 0; p < 3; p++) {
        this.world.resolveUnderwaterObstacles(coralCheckPos, Math.max(1.25, effectiveScale * 0.95), spaceId);
      }
      cx = coralCheckPos.x;
      cz = coralCheckPos.z;
      if (spaceId === 'public') {
        const dxAbyss = cx - 44.0;
        const dzAbyss = cz - 44.0;
        const dAbyss = Math.hypot(dxAbyss, dzAbyss);
        if (dAbyss < 7.5) {
          const pushAng = dAbyss > 0.01 ? Math.atan2(dzAbyss, dxAbyss) : ((seedNum * 1.7) % (Math.PI * 2));
          cx = 44.0 + Math.cos(pushAng) * 7.8;
          cz = 44.0 + Math.sin(pushAng) * 7.8;
        }
      }
      gY = this.world.getGroundHeight(cx, cz);
      baseDepth = Math.min(-1.6, sampleStaticCoralFloorY(cx, cz));
    }

    root.position.set(cx, baseDepth, cz);
    if (isStaticCoral) {
      root.rotation.y = (seedNum * 1.7) % (Math.PI * 2);
      if (!isAmbientRealm && this.world && typeof this.world.registerUnderwaterObstacle === 'function') {
        this.world.registerUnderwaterObstacle(
          cx,
          baseDepth,
          cz,
          Math.max(0.72, effectiveScale * 0.78),
          Math.max(0.95, effectiveScale * 1.08),
          spaceId,
          root
        );
      }
      if (this.world && Array.isArray(this.world.coralRestAnchors)) {
        this.world.coralRestAnchors.push({
          x: cx,
          y: baseDepth + 0.55,
          z: cz,
          spotId: zKey === 'deep' ? 'deep' : 'reef',
          isDeepAnchor: zKey === 'deep' || orbitR >= 54.0
        });
      }
    }

    let restAnchor = null;
    if (
      !isStaticCoral &&
      !isAmbientRealm &&
      spaceId !== 'my_sanctuary' &&
      (spec.sizeScale || 1.0) <= 1.15 &&
      spec.likesCoralRest &&
      (!schoolInfo || schoolInfo.isLeader)
    ) {
      restAnchor = this._findNearestCoralRestAnchor(cx, cz, spaceId);
    }

    // 어종별 5대 자연 유영 아키타입(darter / sprinter / drifter / glider / cruiser) 지정!
    let swimStyle = 'cruiser';
    const sh = spec.shape;
    if (isJellyLike || ['combjelly', 'seahorse', 'sunfish', 'puffer', 'nudibranch', 'dumbo', 'vampiresquid', 'shell'].includes(sh)) {
      swimStyle = 'drifter';
    } else if (['whale', 'humpback', 'spermwhale', 'manta', 'ray', 'turtle', 'coelacanth', 'whaleshark'].includes(sh) || spec.id === 'sturgeon') {
      swimStyle = 'glider';
    } else if (['dolphin', 'orca', 'shark', 'hammerhead', 'thresher', 'flyingfish', 'squid'].includes(sh) || (spec.speed || 0.3) >= 0.58) {
      swimStyle = 'sprinter';
    } else if ((spec.sizeScale || 1.0) <= 0.72 || sh === 'reeffish' || sh === 'shrimp') {
      swimStyle = 'darter';
    }

    const sizeMult = Math.max(0.75, effectiveScale * 0.92);
    const ambientR2 = Math.min(2.8, orbitR * (0.12 + ((seedNum + copyIdx) % 4) * 0.035));
    const ambientFreq2 = 2 + (seedNum % 2);
    const ambientVertAmp = isJellyLike
      ? 1.05
      : (0.48 + ((seedNum + copyIdx * 2) % 4) * 0.22);
    const ambientVertFreq = 0.42 + (seedNum % 5) * 0.11;

    const creatureObj = {
      spaceId,
      isAmbientRealmCreature: isAmbientRealm,
      effectiveScale,
      speciesId: spec.id,
      spec,
      isStaticCoral,
      isCetacean,
      swimStyle,
      copyIdx,
      root,
      anim,
      centerOffset,
      orbitR,
      ambientR2,
      ambientFreq2,
      ambientVertAmp,
      ambientVertFreq,
      wanderR1: swimStyle === 'glider' ? (2.2 + (seedNum % 4) * 0.9) : (1.6 + ((seedNum + copyIdx) % 5) * 0.75),
      wanderR2: 0.85 + ((seedNum * 3 + copyIdx) % 4) * 0.48,
      wanderY: isJellyLike ? 1.15 : (swimStyle === 'glider' ? 0.85 : 0.62 + (seedNum % 4) * 0.22),
      surgeFreq1: swimStyle === 'darter' ? (1.25 + (seedNum % 5) * 0.24) : (0.34 + (seedNum % 6) * 0.09),
      surgeFreq2: swimStyle === 'darter' ? (2.05 + (copyIdx % 4) * 0.31) : (0.57 + (copyIdx % 5) * 0.11),
      tailPhaseAcc: (seedNum * 1.37 + copyIdx * 0.73) % (Math.PI * 2),
      baseAngle,
      angle: baseAngle,
      dir,
      speed: isStaticCoral ? 0 : (spec.speed || 0.3),
      depthZone: zKey,
      baseDepth,
      phase: (seedNum * 1.37 + copyIdx * 0.73) % (Math.PI * 2),
      isHorizontalFluke,
      bodyRadius,
      bodyHalfLen,
      pickRadius,
      pickRadiusSq: pickRadius * pickRadius,
      hitRadiusSq: hitRadius * hitRadius,
      _avoidX: 0,
      _avoidY: 0,
      _avoidZ: 0,
      excitedTimer: 0,
      spinAngle: 0,
      preferredSpot: spec.preferredSpot || null,
      isSchoolLeader: Boolean(schoolInfo && schoolInfo.isLeader),
      schoolLeader: null,
      schoolOffset: schoolInfo && schoolInfo.offset
        ? {
            right: schoolInfo.offset.right * sizeMult,
            up: schoolInfo.offset.up * sizeMult,
            back: schoolInfo.offset.back * sizeMult
          }
        : null,
      restAnchor,
      restPhaseOffset: (seedNum * 3.7 + copyIdx * 5.1) % 26.0,
      aiBehavior: 'cruising',
      orbitPlayerAngle: ((seedNum * 1.618) + copyIdx * 1.57) % (Math.PI * 2),
      _wasDisplaced: false,
      _bankRoll: 0,
      _swimHeartAcc: 0,
      _lastTouchMs: 0,
      _gx: cx,
      _gz: cz,
      _cachedGY: gY,
      _lodTick: (seedNum + copyIdx) & 1
    };
    if (spaceId && spaceId !== 'public') {
      if (!this.realmCreatures[spaceId]) this.realmCreatures[spaceId] = [];
      this.realmCreatures[spaceId].push(creatureObj);
    } else {
      this.creatures.push(creatureObj);
    }
    return creatureObj;
  }

  // 시크릿존 및 개인 아지트 관상용 생물의 연속 3D 유영 궤도 위치·속도 계산 (플레이어 위치와 100% 무관!)
  _evalAmbientTrajectory(c, elapsed) {
    const angularVel = (c.speed * c.dir) / Math.max(4.8, c.orbitR * 0.34);
    const theta = c.angle;
    const f2 = c.ambientFreq2 || 2;
    const r2 = c.ambientR2 || 0;
    const harmonicArg = theta * f2 + c.phase;
    const r = c.orbitR + Math.sin(harmonicArg) * r2;
    const drdTheta = Math.cos(harmonicArg) * r2 * f2;

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const ox = c.centerOffset ? c.centerOffset.x : 0;
    const oz = c.centerOffset ? c.centerOffset.z : 0;

    const x = ox + cosT * r;
    const z = oz + sinT * r;
    const vx = (-sinT * r + cosT * drdTheta) * angularVel;
    const vz = (cosT * r + sinT * drdTheta) * angularVel;

    const gY = this.world.getGroundHeight(x, z);
    const vFreq = c.ambientVertFreq || 0.55;
    const vAmp = c.spaceId === 'my_sanctuary' ? 0.14 : (c.ambientVertAmp || 0.55);
    const rawY = c.baseDepth + Math.sin(elapsed * vFreq + c.phase) * vAmp;
    const minClear = c.spaceId === 'my_sanctuary' ? gY + 0.42 : gY + 1.15;
    const maxSurf = c.spaceId === 'my_sanctuary' ? -0.34 : -1.15;
    const y = Math.max(minClear, Math.min(maxSurf, rawY));
    const vy = (rawY > minClear && rawY < maxSurf)
      ? Math.cos(elapsed * vFreq + c.phase) * vAmp * vFreq
      : 0;

    return { x, y, z, vx, vy, vz, angularVel, gY };
  }

  // 내 해변 아지트 및 독립 심해 안식처('sea_of_light') 생물 그룹 초기화
  _spawnSecretRealmAmbientCreatures() {
    const THREE = window.THREE;
    const grp = new THREE.Group();
    grp.visible = false;
    this.scene.add(grp);
    this.realmCreatureGroups['my_sanctuary'] = grp;
    this.realmCreatures['my_sanctuary'] = [];
    this._sanctuaryVisitorKey = '';

    const abyssGrp = new THREE.Group();
    abyssGrp.visible = false;
    this.scene.add(abyssGrp);
    this.realmCreatureGroups['sea_of_light'] = abyssGrp;
    this.realmCreatures['sea_of_light'] = [];
    this._abyssCreaturesSpawned = false;
  }

  // 심해 어종별 선호 수심대 및 서북쪽 침몰선 외벽 회피를 반영한 다음 3D 자유 유영 목적지 선정 헬퍼
  _pickNextAbyssWaypoint(c) {
    if (!c || !c.root) return;
    const THREE = window.THREE;
    const sid = (c.spec && c.spec.id) || '';
    let minY = -26.2;
    let maxY = -19.5;
    if (sid === 'angler') {
      minY = -27.0;
      maxY = -24.2;
    } else if (sid === 'dumbooctopus' || sid === 'barreleye') {
      minY = -26.2;
      maxY = -22.4;
    } else if (sid === 'clione') {
      minY = -24.8;
      maxY = -20.5;
    } else if (sid === 'coelacanth') {
      minY = -25.2;
      maxY = -21.8;
    } else if (sid === 'vampiresquid' || sid === 'combjelly') {
      minY = -24.2;
      maxY = -19.2;
    } else if (sid === 'phantom_queen_jelly') {
      minY = -21.2;
      maxY = -16.8;
    }

    const cur = c.root.position;
    const tmpVec = this._abyssWpTestVec || (this._abyssWpTestVec = new THREE.Vector3());
    let chosenX = 8.0;
    let chosenY = (minY + maxY) * 0.5;
    let chosenZ = 6.0;

    for (let attempt = 0; attempt < 20; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 2.5 + Math.random() * 22.0;
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      let wy = minY + Math.random() * (maxY - minY);

      const gY = this.world ? this.world._getRealmGroundHeight('sea_of_light', wx, wz) : -29.6;
      wy = Math.min(-14.2, Math.max(gY + 1.05, wy));

      // 서북쪽 침몰선(x: -15.5, z: -10.5) 선체 내부·외벽 영역 회피 (상공 고수심은 통과 허용)
      if (Math.hypot(wx + 15.5, wz + 10.5) < 9.8 && wy < -20.2) continue;

      const distFromCur = Math.hypot(wx - cur.x, wy - cur.y, wz - cur.z);
      if (attempt < 14 && distFromCur < 6.5) continue;

      tmpVec.set(wx, wy, wz);
      if (
        this.world &&
        typeof this.world.resolveAbyssShipwreckCollision === 'function' &&
        this.world.resolveAbyssShipwreckCollision(tmpVec, 1.25)
      ) {
        continue;
      }

      chosenX = wx;
      chosenY = wy;
      chosenZ = wz;
      break;
    }

    if (!c._abyssWp) {
      c._abyssWp = { x: chosenX, y: chosenY, z: chosenZ };
    } else {
      c._abyssWp.x = chosenX;
      c._abyssWp.y = chosenY;
      c._abyssWp.z = chosenZ;
    }
    c._abyssWpTimer = 8.5 + Math.random() * 6.5;
  }

  // 독립 심해 공간('sea_of_light') 전용 심해 생태계 정식 생물 스폰 (순수 심해 신비 생물 8종 · 총 29마리 · 3D 자유 유영 AI)
  ensureAbyssRealmCreaturesSpawned() {
    if (this._abyssCreaturesSpawned) return this.realmCreatures['sea_of_light'] || [];
    const catalog = (window.Game && Array.isArray(window.Game.FISH_CATALOG)) ? window.Game.FISH_CATALOG : [];
    if (!catalog.length) return [];
    this._abyssCreaturesSpawned = true;

    if (this.world && typeof this.world.ensureAbyssRealmBuilt === 'function') {
      this.world.ensureAbyssRealmBuilt();
    }

    const THREE = window.THREE;
    let abyssGrp = this.realmCreatureGroups['sea_of_light'];
    if (!abyssGrp) {
      abyssGrp = new THREE.Group();
      abyssGrp.visible = this.activeSpace === 'sea_of_light';
      this.scene.add(abyssGrp);
      this.realmCreatureGroups['sea_of_light'] = abyssGrp;
    }
    if (!Array.isArray(this.realmCreatures['sea_of_light'])) {
      this.realmCreatures['sea_of_light'] = [];
    }

    const findSpec = (sid) => catalog.find(f => f && f.id === sid) || null;
    const spawnAbyssOne = (sid, seedNum, copyIdx, initPos, spdFloor) => {
      const spec = findSpec(sid);
      if (!spec) return null;
      const c = this._spawnSingleCreature(spec, seedNum, copyIdx, null, {
        spaceId: 'sea_of_light',
        isAmbientRealm: false,
        parentGroup: abyssGrp
      });
      if (!c) return null;
      c._inAbyssRealm = true;
      c._inBlueHole = true;
      c._simActive = true;
      c.coralClusterAnchor = null;
      c.kelpClusterAnchor = null;
      c.restAnchor = null;
      c.burrowAnchor = null;
      c.centerOffset = { x: 0, z: 0 };
      c.orbitR = Math.max(4.5, Math.hypot(initPos.x, initPos.z));
      c.baseAngle = Math.atan2(initPos.z, initPos.x);
      c.angle = c.baseAngle;

      const gY = this.world ? this.world._getRealmGroundHeight('sea_of_light', initPos.x, initPos.z) : -29.6;
      const initY = Math.min(-14.5, Math.max(gY + 1.0, initPos.y));
      c.baseDepth = initY;
      c._gx = initPos.x;
      c._gz = initPos.z;
      c._cachedGY = gY;
      c.root.position.set(initPos.x, initY, initPos.z);
      c.root.visible = true;
      c._posSyncedOnce = true;

      if (typeof spdFloor === 'number') {
        c.speed = Math.max(c.speed || spdFloor, spdFloor);
      }

      c._abyssHoverTimer = 0;
      c._abyssVel = { x: 0, y: 0, z: 0 };
      this._pickNextAbyssWaypoint(c);
      c._abyssWpTimer = 4.0 + (seedNum % 7) * 1.4;
      if (c._abyssWp) {
        const initYaw = Math.atan2(c._abyssWp.x - initPos.x, c._abyssWp.z - initPos.z);
        c.root.rotation.y = initYaw;
        c._travelYaw = initYaw;
      }
      return c;
    };

    // 서북쪽 침몰선(x: -15.5, z: -10.5) 외벽을 피하고 중앙·동쪽·남쪽 열린 심해 마당을 유영하는 8종 29마리
    // 1) 심해 유령 여왕해파리(phantom_queen_jelly) 3마리 — 상·중층(y: -17.5 ~ -20.5)
    const queenSpawns = [
      { x: 2.5, y: -18.2, z: -2.5 },
      { x: 13.5, y: -17.8, z: -9.5 },
      { x: -5.2, y: -19.8, z: 10.8 }
    ];
    for (let i = 0; i < queenSpawns.length; i++) {
      spawnAbyssOne('phantom_queen_jelly', 980 + i * 13, i, queenSpawns[i], 0.28);
    }

    // 2) 무지개 빗해파리(combjelly) 5마리 — 중상층(y: -19.5 ~ -22.8)
    const combSpawns = [
      { x: 5.5, y: -20.6, z: 8.5 },
      { x: -1.8, y: -21.4, z: 2.2 },
      { x: 14.2, y: -20.2, z: 2.8 },
      { x: 9.2, y: -22.2, z: -11.5 },
      { x: -7.5, y: -21.8, z: 13.5 }
    ];
    for (let i = 0; i < combSpawns.length; i++) {
      spawnAbyssOne('combjelly', 884 + i * 13, i, combSpawns[i], 0.30);
    }

    // 3) 실러캔스(coelacanth — 탑승 유영 가능) 2마리 — 중하층(y: -22.5 ~ -24.8) 침몰선 앞마당 & 중앙 해구
    const coelaSpawns = [
      { x: -3.2, y: -23.6, z: -2.8 },
      { x: 10.8, y: -24.2, z: 4.5 }
    ];
    for (let i = 0; i < coelaSpawns.length; i++) {
      spawnAbyssOne('coelacanth', 816 + i * 19, i, coelaSpawns[i], 0.44);
    }

    // 4) 흡혈오징어(vampiresquid) 4마리 — 중층(y: -20.8 ~ -23.8)
    const vampSpawns = [
      { x: 7.8, y: -22.0, z: 11.8 },
      { x: 1.5, y: -21.2, z: -9.8 },
      { x: 15.2, y: -23.2, z: -4.2 },
      { x: -6.2, y: -22.8, z: 5.5 }
    ];
    for (let i = 0; i < vampSpawns.length; i++) {
      spawnAbyssOne('vampiresquid', 848 + i * 17, i, vampSpawns[i], 0.36);
    }

    // 5) 심해 덤보문어(dumbooctopus) 4마리 — 중하층(y: -23.2 ~ -25.6) 발광 산호수 화원 주변
    const dumboSpawns = [
      { x: 9.8, y: -24.4, z: 13.2 },
      { x: -4.5, y: -23.8, z: 11.6 },
      { x: 13.6, y: -25.0, z: -1.8 },
      { x: 4.8, y: -24.6, z: -12.8 }
    ];
    for (let i = 0; i < dumboSpawns.length; i++) {
      spawnAbyssOne('dumbooctopus', 702 + i * 11, i, dumboSpawns[i], 0.34);
    }

    // 6) 통안어(barreleye) 4마리 — 중하층(y: -22.8 ~ -25.4)
    const barreleyeSpawns = [
      { x: 3.2, y: -24.0, z: 6.4 },
      { x: 11.8, y: -23.4, z: -8.6 },
      { x: -2.4, y: -25.0, z: -13.5 },
      { x: 14.8, y: -24.4, z: 9.2 }
    ];
    for (let i = 0; i < barreleyeSpawns.length; i++) {
      spawnAbyssOne('barreleye', 782 + i * 13, i, barreleyeSpawns[i], 0.35);
    }

    // 7) 초롱아귀(angler) 3마리 — 하층(y: -25.0 ~ -26.8) 심해 바닥 & 침몰선 앞마당 탐사
    const anglerSpawns = [
      { x: -4.8, y: -25.8, z: -4.5 },
      { x: 8.6, y: -26.2, z: 1.8 },
      { x: 1.8, y: -26.4, z: 12.2 }
    ];
    for (let i = 0; i < anglerSpawns.length; i++) {
      spawnAbyssOne('angler', 748 + i * 17, i, anglerSpawns[i], 0.38);
    }

    // 8) 바다천사 클리오네(clione) 4마리 — 발광 해파리꽃 산호수 상공(y: -22.0 ~ -24.5, 1.45배 시인성 확대)
    const clioneSpawns = [
      { x: 8.8, y: -23.2, z: 12.8 },
      { x: 14.5, y: -22.6, z: 3.4 },
      { x: 6.5, y: -23.8, z: -5.2 },
      { x: -7.8, y: -23.0, z: 9.6 }
    ];
    for (let i = 0; i < clioneSpawns.length; i++) {
      const cl = spawnAbyssOne('clione', 920 + i * 13, i, clioneSpawns[i], 0.32);
      if (cl && cl.root) {
        cl.root.scale.multiplyScalar(1.45);
      }
    }

    return this.realmCreatures['sea_of_light'];
  }

  isAbyssNativeSpecies(speciesId) {
    const id = this._resolveId(speciesId);
    return Boolean(id && ABYSS_NATIVE_SPECIES.has(id));
  }

  _cleanupTemporaryAbyssBuddy(_keepCreature = null) {
    // 타 공간 야생 단짝 교차 강제 스폰 제거 완료 (안전 정리용 호환 스텁)
  }

  setActiveSpace(spaceId = 'public', opts = null) {
    const next = spaceId || 'public';
    this.activeSpace = next;
    if (next === 'public' && !this._spawnComplete) {
      this._spawnAccelerated = true;
      const isSceneReadyNow = Boolean(window.oceanApp && window.oceanApp.isSceneReady);
      if (isSceneReadyNow && typeof this._kickSpawnNow === 'function') {
        this._kickSpawnNow();
      }
    }
    if (this.publicCreaturesGroup) {
      const deferPublicShow = Boolean(next === 'public' && opts && opts.deferShow);
      this.publicCreaturesGroup.visible = deferPublicShow ? false : (next === 'public');
    }
    Object.keys(this.realmCreatureGroups).forEach(k => {
      if (this.realmCreatureGroups[k]) {
        this.realmCreatureGroups[k].visible = (k === next);
      }
    });
    if (this.buddyCreature && next !== 'sea_of_light') {
      if (this.buddyCreature._buddyHaloSprite) this.buddyCreature._buddyHaloSprite.visible = false;
      if (this.buddyCreature._bioCoreSprite) this.buddyCreature._bioCoreSprite.visible = false;
      this._restoreCreatureBioGlowMaterials(this.buddyCreature);
      this._resetCreatureGlowNodes(this.buddyCreature);
    }
    if (this.buddyCreature) {
      const buddyId = this.buddyCreature.speciesId || (this.buddyCreature.spec && this.buddyCreature.spec.id) || '';
      const isAbyssBuddy = this.isAbyssNativeSpecies(buddyId);
      if ((next === 'sea_of_light' && !isAbyssBuddy) || (next !== 'sea_of_light' && isAbyssBuddy)) {
        this.clearBuddy();
      }
    }
  }

  // 공개 맵('public') 및 독립 심해 안식처('sea_of_light')에서 생물 교감·친밀도·도감·함께 유영 상호작용 지원
  pickCreature(raycaster, maxDist = 28, opts = null) {
    if (!raycaster || !raycaster.ray) return null;
    if (this.activeSpace !== 'public' && this.activeSpace !== 'sea_of_light') return null;
    const activeList = this.activeSpace === 'public'
      ? this.creatures
      : (this.realmCreatures[this.activeSpace] || []);
    const ray = raycaster.ray;
    const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
    const dxR = ray.direction.x, dyR = ray.direction.y, dzR = ray.direction.z;
    const pPos = opts && opts.playerPos ? opts.playerPos : null;
    const maxPlayerDistSq = (opts && typeof opts.maxPlayerDist === 'number') ? opts.maxPlayerDist * opts.maxPlayerDist : Infinity;
    const minY = (opts && typeof opts.minY === 'number') ? opts.minY : -Infinity;
    const maxY = (opts && typeof opts.maxY === 'number') ? opts.maxY : Infinity;

    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (!c.root.visible || c.isAmbientRealmCreature || c.isStaticCoral || (c.spec && c.spec.isStaticCoral)) continue;
      const pos = c.root.position;
      if (pos.y < minY || pos.y > maxY) continue;

      if (pPos && maxPlayerDistSq < Infinity) {
        const pdx = pos.x - pPos.x;
        const pdy = pos.y - pPos.y;
        const pdz = pos.z - pPos.z;
        if (pdx * pdx + pdy * pdy + pdz * pdz > maxPlayerDistSq) continue;
      }

      const vx = pos.x - ox;
      const vy = pos.y - oy;
      const vz = pos.z - oz;
      const projCenter = vx * dxR + vy * dyR + vz * dzR;
      const isStandingPenguin = Boolean(
        c.penguinOnIce ||
        (c.spec && c.spec.shape === 'penguin' && Math.abs(c.root.rotation.x || 0) < 0.5)
      );
      const halfL = isStandingPenguin
        ? Math.max(c.bodyHalfLen || 0.12, 0.52)
        : (c.bodyHalfLen || 0.12);
      const basePickR = c._inAbyssRealm ? Math.max(c.pickRadius || 0.55, 1.05) : (c.pickRadius || 0.48);
      // 거리에 비례한 화면 각도 판정 보정: 작은 물고기나 헤엄치는 생물도 답답함 없이 쾌적하게 선택되도록 지원!
      const distAssist = c.isCetacean
        ? Math.max(0, projCenter) * 0.012
        : Math.max(0, projCenter) * 0.028;
      const rawEffPickR = Math.min(c.isCetacean ? 1.85 : 1.65, basePickR + distAssist);
      const effPickR = isStandingPenguin ? Math.max(rawEffPickR, 0.88) : rawEffPickR;
      const boundR = halfL + effPickR;
      if (projCenter < -boundR || projCenter > maxDist + boundR) continue;

      const centerPerpSq = (vx * vx + vy * vy + vz * vz) - projCenter * projCenter;
      if (centerPerpSq > boundR * boundR) continue;

      // 몸통 척추 선분(캡슐) 판정 + 조준 정밀도 가중치 정렬 (직립 펭귄은 Y축 수직 척추)
      let ax, ay, az;
      if (isStandingPenguin) {
        ax = 0;
        ay = 1;
        az = 0;
      } else {
        const yaw = c.root.rotation.y || 0;
        const pitch = c.root.rotation.x || 0;
        const cosP = Math.cos(pitch);
        ax = Math.sin(yaw) * cosP;
        ay = -Math.sin(pitch);
        az = Math.cos(yaw) * cosP;
      }

      const cxMid = pos.x;
      const cyMid = pos.y;
      const czMid = pos.z;
      const p1x = cxMid - ax * halfL;
      const p1y = cyMid - ay * halfL;
      const p1z = czMid - az * halfL;
      const sx = ax * (halfL * 2);
      const sy = ay * (halfL * 2);
      const sz = az * (halfL * 2);

      // Ray(O + t*D, t>=0) vs Segment(P1 + u*S, u in [0,1])
      const wx = ox - p1x;
      const wy = oy - p1y;
      const wz = oz - p1z;
      const a = 1.0; // |D|^2
      const b = dxR * sx + dyR * sy + dzR * sz;
      const cLenSq = sx * sx + sy * sy + sz * sz;
      const d = dxR * wx + dyR * wy + dzR * wz;
      const e = sx * wx + sy * wy + sz * wz;
      const denom = a * cLenSq - b * b;

      let tRay = 0;
      let uSeg = 0;
      if (cLenSq < 1e-5) {
        tRay = Math.max(0, -d);
        uSeg = 0;
      } else {
        if (denom > 1e-6) {
          uSeg = Math.max(0, Math.min(1, (a * e - b * d) / denom));
        } else {
          uSeg = 0.5;
        }
        tRay = b * uSeg - d;
        if (tRay < 0) {
          tRay = 0;
          uSeg = Math.max(0, Math.min(1, e / cLenSq));
        }
      }

      if (tRay > maxDist) continue;
      const qx = (ox + dxR * tRay) - (p1x + sx * uSeg);
      const qy = (oy + dyR * tRay) - (p1y + sy * uSeg);
      const qz = (oz + dzR * tRay) - (p1z + sz * uSeg);
      const segDistSq = qx * qx + qy * qy + qz * qz;

      if (segDistSq <= effPickR * effPickR) {
        const segDist = Math.sqrt(segDistSq);
        const normAim = segDist / Math.max(0.15, effPickR);
        const directBodyBonus = segDist <= basePickR ? 0.0 : 0.32;
        const score = directBodyBonus + normAim * 0.52 + (tRay / Math.max(8.0, maxDist)) * 0.48;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    return best;
  }

  // 내 해변 아지트('my_sanctuary') 물가로 마실 나온 단짝 바다 친구에게 인사할 때 사용
  pickSanctuaryVisitor(raycaster, maxDist = 48) {
    if (!raycaster || !raycaster.ray || this.activeSpace !== 'my_sanctuary') return null;
    const list = this.realmCreatures && this.realmCreatures.my_sanctuary;
    if (!Array.isArray(list) || list.length === 0) return null;
    const ray = raycaster.ray;
    const origin = ray.origin;
    let best = null;
    let bestDistSq = maxDist * maxDist;

    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || !c.root || !c.root.visible) continue;
      const pos = c.root.position;
      const dx = pos.x - origin.x;
      const dy = pos.y - origin.y;
      const dz = pos.z - origin.z;
      const camDistSq = dx * dx + dy * dy + dz * dz;
      if (camDistSq > bestDistSq) continue;
      if (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z < 0) continue;
      const perpSq = ray.distanceSqToPoint(pos);
      if (perpSq <= Math.max(1.8, c.hitRadiusSq || 2.0)) {
        bestDistSq = camDistSq;
        best = c;
      }
    }
    return best;
  }

  _resolveId(speciesId) {
    if (!speciesId || typeof speciesId !== 'string') return '';
    return window.Game && typeof window.Game.resolveSpeciesId === 'function'
      ? window.Game.resolveSpeciesId(speciesId)
      : speciesId;
  }

  getSpecById(speciesId) {
    const id = this._resolveId(speciesId);
    const catalog = window.Game.FISH_CATALOG || [];
    return catalog.find(f => f.id === id) || null;
  }

  getMaxAffinity(speciesIdOrSpec) {
    const spec = typeof speciesIdOrSpec === 'string' ? this.getSpecById(speciesIdOrSpec) : speciesIdOrSpec;
    if (!spec) return 20;
    return Math.max(10, Number(spec.maxAffinity) || 20);
  }

  getAffinity(speciesId) {
    const id = this._resolveId(speciesId);
    const maxAff = this.getMaxAffinity(id);
    const raw = Number(this.affinityMap[id] || 0);
    if ((this.discoveredCounts[id] || 0) > 0 && raw < maxAff) {
      this.affinityMap[id] = maxAff;
      return maxAff;
    }
    return Math.max(0, Math.min(maxAff, raw));
  }

  isSpeciesDiscovered(speciesId) {
    const id = this._resolveId(speciesId);
    return (this.discoveredCounts[id] || 0) > 0 || this.getAffinity(id) >= this.getMaxAffinity(id);
  }

  hasMetSpecies(speciesId) {
    const id = this._resolveId(speciesId);
    return Boolean(this.metMap[id]) || this.getAffinity(id) > 0 || this.isSpeciesDiscovered(id);
  }

  addAffinity(creatureOrId, amount, opts = {}) {
    const resolvedArgId = typeof creatureOrId === 'string' ? this._resolveId(creatureOrId) : '';
    const creature = typeof creatureOrId === 'object' && creatureOrId ? creatureOrId : this.creatures.find(c => c.speciesId === resolvedArgId);
    if (creature && (creature.isAmbientRealmCreature || creature.isStaticCoral)) return null;
    const spec = creature ? creature.spec : this.getSpecById(resolvedArgId);
    if (!spec || spec.isStaticCoral || spec.category === 'coral') return null;

    const id = spec.id;
    const maxAff = this.getMaxAffinity(spec);
    const wasDiscovered = this.isSpeciesDiscovered(id);
    const prevAff = this.getAffinity(id);
    this.metMap[id] = true;

    const gain = Math.max(0, Number(amount) || 0);
    const nextAff = Math.min(maxAff, Math.round((prevAff + gain) * 10) / 10);
    this.affinityMap[id] = nextAff;

    const nowDiscovered = wasDiscovered || nextAff >= maxAff;
    const justDiscovered = !wasDiscovered && nowDiscovered;

    if (nowDiscovered) {
      if (justDiscovered || !(this.discoveredCounts[id] > 0)) {
        this.discoveredCounts[id] = Math.max(1, (this.discoveredCounts[id] || 0) + 1);
      } else if (opts.incrementInteraction) {
        this.discoveredCounts[id] = (this.discoveredCounts[id] || 1) + 1;
      }
      this.affinityMap[id] = maxAff;
    }

    let becameBuddyJustNow = false;
    const canAutoBuddyHere = (this.activeSpace === 'sea_of_light')
      ? this.isAbyssNativeSpecies(id)
      : !this.isAbyssNativeSpecies(id);
    if (justDiscovered && !spec.isStaticCoral && creature && canAutoBuddyHere && (!this.buddyCreature || opts.autoBuddy)) {
      this.buddyCreature = creature;
      becameBuddyJustNow = true;
    }

    if (justDiscovered) {
      this.syncSanctuaryVisitors();
    }

    if (creature && !opts.silentParticles) {
      creature.excitedTimer = Math.max(creature.excitedTimer || 0, spec.isStaticCoral ? 1.4 : 1.8);
      if (!opts.gentlePose) creature.spinAngle = 0;
      if (justDiscovered) {
        this.spawnBubbleRing(creature.root.position, true);
        this.spawnHeartBubbles(creature.root.position, 14, true);
      } else if (opts.hearts !== false) {
        this.spawnHeartBubbles(creature.root.position, opts.heartCount || 6, true);
      }
    }

    const isBuddy = Boolean(!spec.isStaticCoral && this.buddyCreature && this.buddyCreature.speciesId === id);
    return {
      info: spec,
      creature,
      affinity: Math.floor(this.affinityMap[id] || 0),
      maxAffinity: maxAff,
      gained: Math.max(0, Math.round(nextAff - prevAff)),
      myTouches: this.discoveredCounts[id] || 0,
      isDiscovered: nowDiscovered,
      justDiscovered,
      firstDiscovered: justDiscovered,
      canBeBuddy: nowDiscovered && !spec.isStaticCoral,
      isBuddy,
      becameBuddyJustNow,
      isStaticCoral: Boolean(spec.isStaticCoral)
    };
  }

  touchCreature(creature, customGain = null, opts = null) {
    if (!creature || creature.isStaticCoral || (creature.spec && creature.spec.isStaticCoral) || creature.isAmbientRealmCreature || (this.activeSpace !== 'public' && this.activeSpace !== 'sea_of_light')) return null;
    const nowMs = Date.now();
    // 쓰다듬기 1회 = 친밀도 +1 (함께 유영하기 +10, 영롱 바다유리 선물 +30으로 성취감 있게 친해지는 밸런스!)
    let gain = typeof customGain === 'number' ? customGain : AFFINITY_RULES.petGain;
    let tooFast = false;
    if (creature._lastTouchMs && nowMs - creature._lastTouchMs < AFFINITY_RULES.petCooldownMs) {
      gain = 0;
      tooFast = true;
    } else {
      creature._lastTouchMs = nowMs;
    }

    const wantHearts = !(opts && opts.hearts === false);
    const res = this.addAffinity(creature, gain, {
      incrementInteraction: !tooFast,
      heartCount: 8,
      hearts: wantHearts,
      silentParticles: Boolean(opts && opts.silentParticles),
      autoBuddyIfNone: true
    });
    if (res) res.tooFast = tooFast;
    return res;
  }

  setBuddyBySpecies(speciesId, forceAllow = false, preferCreature = null) {
    const id = this._resolveId(speciesId);
    if (!id || (!forceAllow && !this.isSpeciesDiscovered(id))) return null;
    const isAbyssSp = this.isAbyssNativeSpecies(id);
    if (this.activeSpace === 'sea_of_light' && !isAbyssSp) {
      return null;
    }
    if (this.activeSpace !== 'sea_of_light' && isAbyssSp) {
      return null;
    }
    if (this.buddyCreature) {
      if (this.buddyCreature._buddyHaloSprite) this.buddyCreature._buddyHaloSprite.visible = false;
      if (this.buddyCreature._bioCoreSprite) this.buddyCreature._bioCoreSprite.visible = false;
      this._restoreCreatureBioGlowMaterials(this.buddyCreature);
      this._resetCreatureGlowNodes(this.buddyCreature);
    }
    const targetSpace = this.activeSpace === 'sea_of_light' ? 'sea_of_light' : 'public';
    let found = (
      preferCreature &&
      preferCreature.speciesId === id &&
      !preferCreature.isStaticCoral &&
      !preferCreature.isAmbientRealmCreature &&
      (preferCreature.spaceId || 'public') === targetSpace
    )
      ? preferCreature
      : null;

    if (!found) {
      if (targetSpace === 'sea_of_light') {
        this.ensureAbyssRealmCreaturesSpawned();
        if (Array.isArray(this.realmCreatures['sea_of_light'])) {
          found = this.realmCreatures['sea_of_light'].find(c => c && c.speciesId === id && !c.isStaticCoral && !c.isAmbientRealmCreature) || null;
        }
      } else {
        if (!this._spawnComplete && typeof this._kickSpawnNow === 'function') {
          this._kickSpawnNow();
        }
        found = this.creatures.find(c => c && c.speciesId === id && !c.isStaticCoral && !c.isAmbientRealmCreature) || null;
      }
    }
    if (!found) return null;
    this.buddyCreature = found;
    found._buddyNeedsSnap = true;
    found.root.visible = true;
    found._simActive = true;
    this.syncSanctuaryVisitors();
    return found.spec;
  }

  // 단짝 보내기: 동행 중이던 단짝 생물을 다정하게 작별 인사와 함께 자유 유영으로 돌려보냄
  clearBuddy() {
    if (!this.buddyCreature) return null;
    const prev = this.buddyCreature;
    if (prev._buddyHaloSprite) prev._buddyHaloSprite.visible = false;
    if (prev._bioCoreSprite) prev._bioCoreSprite.visible = false;
    this._restoreCreatureBioGlowMaterials(prev);
    this._resetCreatureGlowNodes(prev);
    this.buddyCreature = null;
    prev.aiBehavior = 'cruising';
    if (prev.root && prev.root.position && !prev._isTemporaryBuddyCompanion) {
      this.spawnHeartBubbles(prev.root.position, 6, true);
    }
    this._cleanupTemporaryAbyssBuddy(null);
    this.syncSanctuaryVisitors();
    return prev.spec || null;
  }

  // 비회원 리셋 및 로그아웃 시 모든 친밀도·도감·단짝 상태를 초기 상태로 깔끔히 초기화
  resetAllProgress() {
    this.discoveredCounts = {};
    this.affinityMap = {};
    this.metMap = {};
    this.buddyCreature = null;
    this._cleanupTemporaryAbyssBuddy(null);
    this.syncSanctuaryVisitors();
  }

  getDiscoveredSummary() {
    const catalog = (window.Game.FISH_CATALOG || []).filter(f => f && !f.isStaticCoral && f.category !== 'coral');
    let found = 0;
    for (let i = 0; i < catalog.length; i++) {
      if (this.isSpeciesDiscovered(catalog[i].id)) found++;
    }
    return { found, total: catalog.length };
  }

  // 맵에서 헤엄치는 실제 3D 해양생물 모델을 그대로 오프스크린 스튜디오에서 촬영하여 도감 썸네일로 반환!
  _ensureThumbStudio(opts = null) {
    if (this._thumbStudio && !opts) return this._thumbStudio;
    const THREE = window.THREE;
    if (!THREE || !THREE.WebGLRenderTarget) return null;
    if (this._thumbStudio && opts) {
      try { if (this._thumbStudio.rtSquare) this._thumbStudio.rtSquare.dispose(); } catch (e) {}
      try { if (this._thumbStudio.rtWide) this._thumbStudio.rtWide.dispose(); } catch (e) {}
      this._thumbStudio = null;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80);
    const holder = new THREE.Group();
    scene.add(holder);

    const amb = new THREE.AmbientLight('#ffffff', 0.64);
    const hemi = new THREE.HemisphereLight('#f5fcff', '#62a8d9', 0.36);
    hemi.position.set(0, 8, 0);
    const keyLight = new THREE.DirectionalLight('#fffaf0', 0.44);
    keyLight.position.set(3.2, 4.4, 5.2);
    scene.add(amb, hemi, keyLight);

    const sqW = (opts && opts.sqW) ? opts.sqW : 160;
    const sqH = (opts && opts.sqH) ? opts.sqH : 160;
    const wdW = (opts && opts.wdW) ? opts.wdW : 512;
    const wdH = (opts && opts.wdH) ? opts.wdH : 340;
    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0
    };
    this._thumbStudio = {
      scene,
      camera,
      holder,
      sqW,
      sqH,
      wdW,
      wdH,
      rtSquare: new THREE.WebGLRenderTarget(sqW, sqH, rtOpts),
      rtWide: new THREE.WebGLRenderTarget(wdW, wdH, rtOpts),
      bufSquare: new Uint8Array(sqW * sqH * 4),
      bufWide: new Uint8Array(wdW * wdH * 4),
      tmpClearCol: new THREE.Color(),
      tmpBox: new THREE.Box3(),
      tmpCenter: new THREE.Vector3(),
      tmpSize: new THREE.Vector3()
    };
    return this._thumbStudio;
  }

  getSpeciesList() {
    return (window.Game.FISH_CATALOG || []).filter(
      f => f && !f.isStaticCoral && f.category !== 'coral'
    );
  }

  _shouldRenderColorThumbnail(fish, discovered = true) {
    if (discovered) return true;
    if (!fish) return false;
    const devOn = Boolean(
      typeof window !== 'undefined' &&
      window.Game &&
      window.Game.FEATURES &&
      (window.Game.FEATURES.bookRevealAndMilestones || window.Game.FEATURES.marshEnhanceAndFortune)
    );
    if (devOn && fish.rarity !== 'legend') {
      return true;
    }
    return false;
  }

  getThumbCacheKey(fish, discovered = true, isSquare = true) {
    const showColor = this._shouldRenderColorThumbnail(fish, discovered);
    return `v677|${fish ? fish.id : ''}|${showColor ? 1 : 0}|${isSquare ? 1 : 0}`;
  }

  getStaticBookThumbUrl(fish, showColor = true, isSquare = true) {
    if (!fish || !fish.id) return '';
    if (!showColor && fish.rarity !== 'legend') return '';
    // 정적 .webp 파일이 존재하지 않는 신규 한국 토종 5종 및 리디자인 생물종은 404/구버전 이미지 없이 즉시 3D 라이브 캐시 사용
    if (!this._liveThumbOnlySpecies) {
      this._liveThumbOnlySpecies = new Set([
        'koreanotter',
        'bluerobinfish',
        'eoreumchi',
        'jejudamselfish',
        'kumgangminnow',
        'sturgeon',
        'barreleye',
        'coelacanth',
        'vampiresquid',
        'phantom_queen_jelly',
        'combjelly',
        'dumbooctopus',
        'clione',
        'porcupinefish',
        'finlessporpoise',
        'beluga',
        'indo_dolphin',
        'commondolphin',
        'pink_sakura_dolphin',
        'galaxy_dolphin',
        'greenturtle',
        'loggerhead',
        'leatherback',
        'albino_sea_turtle'
      ]);
    }
    if (this._liveThumbOnlySpecies.has(fish.id)) return '';
    const dir = isSquare ? 'sq' : 'wide';
    const suffix = showColor ? '' : '_sil';
    const url = `assets/book_thumbs/${dir}/${fish.id}${suffix}.webp?v=543`;
    if (this._failedStaticThumbs && this._failedStaticThumbs.has(url)) return '';
    return url;
  }

  getCreatureThumbnailUrl(fish, discovered = true, isSquare = true, renderer = null, opts = null) {
    if (!fish) return '';
    const showColor = (opts && typeof opts.overrideShowColor === 'boolean')
      ? opts.overrideShowColor
      : this._shouldRenderColorThumbnail(fish, discovered);
    const forceLive = Boolean(opts && opts.forceLiveRender);
    const cacheKey = `v677|${fish.id || ''}|${showColor ? 1 : 0}|${isSquare ? 1 : 0}`;
    if (!(opts && opts.skipCache) && this._thumbUrlCache.has(cacheKey)) {
      return this._thumbUrlCache.get(cacheKey);
    }
    if (!forceLive) {
      const staticUrl = this.getStaticBookThumbUrl(fish, showColor, isSquare);
      if (staticUrl) return staticUrl;
    }

    const fallbackFn = window.Game && window.Game.getSpeciesIllustrationUrl;
    if (
      !renderer ||
      typeof renderer.readRenderTargetPixels !== 'function' ||
      typeof renderer.setRenderTarget !== 'function' ||
      !window.Game.getShared2DCanvas
    ) {
      return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
    }

    const studio = this._ensureThumbStudio();
    if (!studio) {
      return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
    }

    const THREE = window.THREE;
    const tw = isSquare ? studio.sqW : studio.wdW;
    const th = isSquare ? studio.sqH : studio.wdH;
    const rt = isSquare ? studio.rtSquare : studio.rtWide;
    const pixelBuf = isSquare ? studio.bufSquare : studio.bufWide;

    try {
      while (studio.holder.children.length > 0) {
        studio.holder.remove(studio.holder.children[0]);
      }

      const built = this._buildCreatureModel(fish);
      const root = built.root;
      const anim = built.anim || {};
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(1.0);

      const sh = fish.shape || 'fusiform';
      const isCetaceanThumb = ['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale'].includes(sh);
      const isHorizThumb = isCetaceanThumb || ['seal', 'sealion', 'otter'].includes(sh);

      // 생물이 도감 속에서 살아 헤엄치는 듯한 자연스러운 포즈 부여
      if (anim.spineBones && anim.spineBones.length >= 5) {
        const amps = sh === 'ribbon'
          ? [0.02, 0.08, 0.14, 0.20, 0.26]
          : (sh === 'eel_short' ? [0.02, 0.05, 0.08, 0.11, 0.14] : [0.03, 0.10, 0.17, 0.23, 0.28]);
        let prevTheta = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const theta = Math.sin(0.92 - b * 1.08) * amps[Math.min(b, amps.length - 1)];
          anim.spineBones[b].rotation.y = theta - prevTheta;
          prevTheta = theta;
        }
      } else if (anim.segments && anim.segments.length) {
        for (let s = 0; s < anim.segments.length; s++) {
          anim.segments[s].position.x = Math.sin(s * 0.85) * 0.10;
          anim.segments[s].rotation.y = Math.cos(s * 0.85) * 0.16;
        }
      }
      if (anim.octoArms && anim.octoArms.length) {
        const isBellThumb = sh === 'dumbo' || sh === 'vampiresquid';
        if (isBellThumb && anim.swimTiltGroup) {
          anim.swimTiltGroup.rotation.x = 0.12;
        }
        for (let k = 0; k < anim.octoArms.length; k++) {
          const oa = anim.octoArms[k];
          if (isBellThumb) {
            oa.base.rotation.set(-0.22, oa.baseRotY, 0);
            if (oa.mid) oa.mid.rotation.set(-0.14, 0, 0);
            if (oa.tip) oa.tip.rotation.set(-0.20, 0, 0);
          } else {
            oa.base.rotation.set(Math.sin(k * 0.9 + 0.4) * 0.08, oa.baseRotY + Math.cos(k * 0.8) * 0.05, 0);
            oa.tip.rotation.set(Math.cos(k * 0.9 + 0.4) * 0.14, Math.sin(k * 0.8) * 0.08, 0);
          }
        }
      }
      if (anim.jellyWaveBones && anim.jellyWaveBones.length >= 4) {
        anim.jellyWaveBones[1].rotation.set(0.06, 0.05, -0.07);
        anim.jellyWaveBones[2].rotation.set(-0.08, 0.09, 0.11);
        anim.jellyWaveBones[3].rotation.set(0.09, -0.07, -0.14);
      }
      if (anim.barrelEyePivot) {
        anim.barrelEyePivot.rotation.x = -0.36;
      }
      if (sh === 'coelacanth' && Array.isArray(anim.spineBones) && anim.spineBones.length >= 5) {
        const poseTh = [-0.02, 0.05, 0.11, 0.17, 0.23];
        let prevTh = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const th = poseTh[b] !== undefined ? poseTh[b] : 0.23;
          anim.spineBones[b].rotation.y = th - prevTh;
          prevTh = th;
        }
      } else {
        if (anim.pedunclePivot) {
          if (sh === 'coelacanth') anim.pedunclePivot.rotation.y = 0.06;
          else anim.pedunclePivot.rotation.x = -0.07;
        }
        if (anim.tailTipBone) {
          if (sh === 'coelacanth') anim.tailTipBone.rotation.y = 0.06;
          else anim.tailTipBone.rotation.x = -0.09;
        }
        if (anim.tailPivot) {
          if (fish.id === 'scallop') anim.tailPivot.rotation.x = -0.36;
          else if (isHorizThumb) anim.tailPivot.rotation.x = -0.14;
          else if (sh === 'manta' || sh === 'ray') anim.tailPivot.rotation.y = 0.08;
          else anim.tailPivot.rotation.y = 0.18;
        }
      }
      if (anim.pelvicL && anim.pelvicR) {
        if (sh === 'turtle') {
          anim.pelvicL.rotation.set(0.06, 0.18, 0.05);
          anim.pelvicR.rotation.set(0.06, -0.18, -0.05);
        } else {
          anim.pelvicL.rotation.set(-0.22, 0, 0.14);
          anim.pelvicR.rotation.set(0.22, 0, -0.14);
        }
      }
      if (anim.finL && anim.finR && !isCetaceanThumb) {
        if (sh === 'manta' || sh === 'ray') {
          anim.finL.rotation.z = -0.15;
          anim.finR.rotation.z = 0.15;
          if (anim.wingTipL && anim.wingTipR) {
            anim.wingTipL.rotation.z = -0.11;
            anim.wingTipR.rotation.z = 0.11;
          }
        } else if (sh === 'turtle') {
          anim.finL.rotation.set(0.06, -0.08, -0.12);
          anim.finR.rotation.set(0.06, 0.08, 0.12);
        } else if (sh === 'penguin') {
          anim.finL.rotation.set(0, 0, 1.12);
          anim.finR.rotation.set(0, 0, -1.12);
        } else if (sh === 'coelacanth') {
          anim.finL.rotation.set(0.22, 0, 0.16);
          anim.finR.rotation.set(-0.22, 0, -0.16);
        } else if (sh === 'clione') {
          anim.finL.rotation.set(0.14, 0, -0.34);
          anim.finR.rotation.set(0.14, 0, 0.34);
        } else if (sh === 'seabird' || sh === 'otter') {
          anim.finL.rotation.z = 0.02;
          anim.finR.rotation.z = -0.02;
        } else {
          anim.finL.rotation.z = 0.14;
          anim.finR.rotation.z = -0.14;
        }
      }

      const poseGroup = new THREE.Group();
      poseGroup.add(root);

      if (sh.startsWith('coral_')) {
        poseGroup.rotation.set(0.24, 0.46, 0);
      } else if (isCetaceanThumb) {
        poseGroup.rotation.set(0.12, 1.15, -0.04);
      } else if (sh === 'manta' || sh === 'ray') {
        poseGroup.rotation.set(0.46, 0.62, -0.05);
      } else if (['starfish', 'turtle', 'crab', 'hermit', 'shell', 'flatfish', 'nudibranch', 'cucumber'].includes(sh)) {
        poseGroup.rotation.set(0.50, 0.66, -0.05);
      } else if (fish.id === 'moonjelly') {
        poseGroup.rotation.set(0.42, 0.54, -0.04);
      } else if (['penguin', 'seahorse', 'jellyfish', 'combjelly', 'clione', 'octopus', 'dumbo', 'vampiresquid', 'urchin', 'seabird'].includes(sh)) {
        poseGroup.rotation.set(0.14, 0.54, (sh === 'jellyfish' || sh === 'combjelly') ? -0.08 : 0);
      } else if (sh === 'barreleye') {
        poseGroup.rotation.set(0.22, 0.92, -0.03);
      } else if (sh === 'ribbon') {
        poseGroup.rotation.set(0.14, 1.14, 0.06);
      } else if (['eel', 'eel_short'].includes(sh)) {
        poseGroup.rotation.set(0.18, 1.08, -0.04);
      } else {
        poseGroup.rotation.set(0.11, 1.14, -0.03);
      }

      studio.holder.add(poseGroup);
      studio.scene.updateMatrixWorld(true);
      root.traverse(obj => {
        if (obj.isSkinnedMesh && obj.skeleton && typeof obj.skeleton.update === 'function') {
          obj.skeleton.update();
        }
      });

      studio.tmpBox.setFromObject(poseGroup);
      if (studio.tmpBox.isEmpty()) {
        return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
      }
      studio.tmpBox.getCenter(studio.tmpCenter);
      studio.tmpBox.getSize(studio.tmpSize);
      poseGroup.position.sub(studio.tmpCenter);
      studio.scene.updateMatrixWorld(true);

      const aspect = tw / th;
      studio.camera.aspect = aspect;
      studio.camera.updateProjectionMatrix();

      const halfFovRad = (32 * Math.PI / 180) * 0.5;
      const tanV = Math.tan(halfFovRad);
      const tanH = tanV * aspect;
      const radH = Math.max(0.14, Math.hypot(studio.tmpSize.x, studio.tmpSize.z * 0.36) * 0.5);
      const radV = Math.max(0.14, studio.tmpSize.y * 0.5);
      const camDist = Math.max(radV / (tanV * 0.72), radH / (tanH * 0.76)) + studio.tmpSize.z * 0.62;
      const yBias = isSquare ? -radV * 0.11 : 0;

      studio.camera.position.set(0, yBias, camDist);
      studio.camera.lookAt(0, yBias, 0);

      const prevTarget = renderer.getRenderTarget();
      const prevAlpha = typeof renderer.getClearAlpha === 'function' ? renderer.getClearAlpha() : 1;
      if (typeof renderer.getClearColor === 'function') renderer.getClearColor(studio.tmpClearCol);
      const prevAutoClear = renderer.autoClear;
      const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;
      const prevShadowNeeds = renderer.shadowMap ? renderer.shadowMap.needsUpdate : false;

      if (renderer.shadowMap) {
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
      }
      renderer.autoClear = true;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(studio.scene, studio.camera);
      renderer.readRenderTargetPixels(rt, 0, 0, tw, th, pixelBuf);

      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(studio.tmpClearCol, prevAlpha);
      renderer.autoClear = prevAutoClear;
      if (renderer.shadowMap) {
        renderer.shadowMap.autoUpdate = prevShadowAuto;
        renderer.shadowMap.needsUpdate = prevShadowNeeds;
      }

      // 유효 픽셀 검증 (헤드리스 모의 렌더러 대비 안전 폴백)
      let nonZeroAlpha = 0;
      for (let i = 3; i < pixelBuf.length; i += 64) {
        if (pixelBuf[i] > 10) { nonZeroAlpha++; break; }
      }
      if (nonZeroAlpha === 0) {
        return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
      }

      const shared = window.Game.getShared2DCanvas(tw, th);
      const ctx = shared.ctx;
      if (!ctx || !ctx.getImageData || !ctx.putImageData) {
        return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
      }

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // 서식 수심별 맑고 화사한 파랑 하늘빛 수족관 도감 배경 그라데이션
      const zKey = fish.depthZone || 'reef';
      const grad = ctx.createLinearGradient(0, 0, 0, th);
      if (!showColor) {
        grad.addColorStop(0, '#244c78');
        grad.addColorStop(1, '#122a49');
      } else if (zKey === 'deep') {
        grad.addColorStop(0, '#2d629c');
        grad.addColorStop(1, '#1b4070');
      } else if (zKey === 'ice') {
        grad.addColorStop(0, '#78ccf7');
        grad.addColorStop(1, '#4498d1');
      } else if (zKey === 'surface' || zKey === 'estuary') {
        grad.addColorStop(0, '#6bc8f5');
        grad.addColorStop(1, '#3b95d4');
      } else {
        grad.addColorStop(0, '#5bbdf0');
        grad.addColorStop(1, '#2f84c4');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, tw, th);

      if (!showColor) {
        const spotGrad = ctx.createRadialGradient(tw * 0.5, th * 0.48, tw * 0.04, tw * 0.5, th * 0.48, tw * 0.48);
        spotGrad.addColorStop(0, 'rgba(110, 200, 255, 0.28)');
        spotGrad.addColorStop(1, 'rgba(110, 200, 255, 0)');
        ctx.fillStyle = spotGrad;
        ctx.fillRect(0, 0, tw, th);
      }

      // 은은한 햇살 윤슬 아치 & 물방울 장식
      ctx.fillStyle = showColor ? 'rgba(255, 255, 255, 0.12)' : 'rgba(148, 210, 255, 0.10)';
      ctx.beginPath();
      ctx.ellipse(tw * 0.5, -th * 0.08, tw * 0.65, th * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = showColor ? 'rgba(255, 255, 255, 0.24)' : 'rgba(148, 210, 255, 0.16)';
      [[0.84, 0.22, 3.2], [0.89, 0.32, 2.0], [0.16, 0.72, 2.4]].forEach(([bx, by, br]) => {
        ctx.beginPath();
        ctx.arc(tw * bx, th * by, br, 0, Math.PI * 2);
        ctx.fill();
      });

      // 3D 렌더 픽셀(상하 반전 보정)을 공용 캔버스 배경 위에 정밀 알파 합성!
      const bgImg = ctx.getImageData(0, 0, tw, th);
      const dst = bgImg.data;
      const rimOffsets = !showColor
        ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, 0], [2, 0], [0, -2], [0, 2]]
        : null;
      for (let y = 0; y < th; y++) {
        const srcRow = (th - 1 - y) * tw * 4;
        const dstRow = y * tw * 4;
        for (let x = 0; x < tw; x++) {
          const si = srcRow + x * 4;
          const a = pixelBuf[si + 3];
          const di = dstRow + x * 4;
          if (a === 0) {
            if (rimOffsets) {
              let edgeHit = false;
              for (let k = 0; k < rimOffsets.length; k++) {
                const nx = x + rimOffsets[k][0];
                const ny = y + rimOffsets[k][1];
                if (nx >= 0 && nx < tw && ny >= 0 && ny < th) {
                  if (pixelBuf[((th - 1 - ny) * tw + nx) * 4 + 3] > 20) {
                    edgeHit = true;
                    break;
                  }
                }
              }
              if (edgeHit) {
                const rimA = 0.55;
                dst[di] = Math.round(138 * rimA + dst[di] * (1 - rimA));
                dst[di + 1] = Math.round(212 * rimA + dst[di + 1] * (1 - rimA));
                dst[di + 2] = Math.round(255 * rimA + dst[di + 2] * (1 - rimA));
                dst[di + 3] = 255;
              }
            }
            continue;
          }
          const alpha = a / 255;
          const inv = 1 - alpha;
          if (showColor) {
            dst[di] = Math.min(255, Math.round(pixelBuf[si] + dst[di] * inv));
            dst[di + 1] = Math.min(255, Math.round(pixelBuf[si + 1] + dst[di + 1] * inv));
            dst[di + 2] = Math.min(255, Math.round(pixelBuf[si + 2] + dst[di + 2] * inv));
          } else {
            // 미발견 전설 생물은 고대비 미드나잇 실루엣 + 외곽 림 라이트로 윤곽 식별!
            dst[di] = Math.round(10 * alpha + dst[di] * inv);
            dst[di + 1] = Math.round(25 * alpha + dst[di + 1] * inv);
            dst[di + 2] = Math.round(46 * alpha + dst[di + 2] * inv);
          }
          dst[di + 3] = 255;
        }
      }
      ctx.putImageData(bgImg, 0, 0);

      // 좌측 상단 도감 번호 배지 (고해상도 캔버스 비율 자동 스케일)
      const uiSc = isSquare ? (tw / 200) : (th / 192);
      const noStr = '#' + String(fish.no || 1).padStart(3, '0');
      ctx.fillStyle = 'rgba(7, 25, 46, 0.56)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(7 * uiSc, 7 * uiSc, 42 * uiSc, 20 * uiSc, 10 * uiSc);
      else ctx.rect(7 * uiSc, 7 * uiSc, 42 * uiSc, 20 * uiSc);
      ctx.fill();
      ctx.fillStyle = showColor ? '#e0f2fe' : '#cbd5e1';
      ctx.font = `bold ${Math.round(11 * uiSc)}px "Jua", "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(noStr, 28 * uiSc, 17.5 * uiSc);

      if (!showColor) {
        const cx = tw * 0.5;
        const cy = th * (isSquare ? 0.46 : 0.50);
        const rad = (isSquare ? 18 : 20) * uiSc;
        ctx.fillStyle = 'rgba(8, 22, 42, 0.72)';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.52)';
        ctx.lineWidth = Math.max(1, 1.5 * uiSc);
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f0f9ff';
        ctx.font = `bold ${Math.round((isSquare ? 26 : 30) * uiSc)}px "Jua", "Apple SD Gothic Neo", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy + 1 * uiSc);
      }
      ctx.restore();

      const dataUrl = shared.canvas.toDataURL('image/webp', 0.88);
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        if (!(opts && opts.skipCache)) {
          this._thumbUrlCache.set(cacheKey, dataUrl);
        }
        return dataUrl;
      }
    } catch (thumbErr) {
      // 오프스크린 촬영 실패 시 일러스트로 안전 폴백
    }
    return fallbackFn ? fallbackFn(fish, showColor, isSquare) : '';
  }

  getCustomFishThumbnailUrl(fishData, isSquare = true, renderer = null) {
    if (!fishData || typeof fishData !== 'object') return '';
    const sig = [
      'cf_v4',
      fishData.species || 'shark',
      fishData.stage || 'adult',
      fishData.bodyColor || '',
      fishData.finColor || '',
      fishData.eyeStyle || '',
      fishData.pattern || '',
      fishData.finShape || '',
      fishData.accessory || '',
      fishData.aura || '',
      isSquare ? 1 : 0
    ].join('|');
    if (this._thumbUrlCache.has(sig)) {
      return this._thumbUrlCache.get(sig);
    }

    const studio = this._ensureThumbStudio();
    const THREE = window.THREE;
    if (
      studio &&
      THREE &&
      this.world &&
      typeof this.world.buildCustomFishMesh === 'function' &&
      renderer &&
      typeof renderer.readRenderTargetPixels === 'function' &&
      typeof renderer.setRenderTarget === 'function' &&
      window.Game.getShared2DCanvas
    ) {
      const tw = isSquare ? studio.sqW : studio.wdW;
      const th = isSquare ? studio.sqH : studio.wdH;
      const rt = isSquare ? studio.rtSquare : studio.rtWide;
      const pixelBuf = isSquare ? studio.bufSquare : studio.bufWide;
      try {
        while (studio.holder.children.length > 0) {
          studio.holder.remove(studio.holder.children[0]);
        }
        const built = this.world.buildCustomFishMesh(fishData);
        const root = (built && built.root) ? built.root : built;
        if (root && root.isObject3D) {
          root.position.set(0, 0, 0);
          root.rotation.set(0, 0, 0);
          root.scale.setScalar(1.0);
          if (typeof this.world.animateCustomFishMesh === 'function') {
            this.world.animateCustomFishMesh(root, 0.35, 0.25);
          }

          // 바운딩 박스 측정 시 거대한 투명 터치 구체(hitMesh)와 넓은 오라 그룹(auraGroup)을 제외하여 물고기 본체가 큼직하게 클로즈업되도록 처리
          const ud = root.userData || {};
          const hitMesh = ud.hitMesh;
          if (hitMesh && hitMesh.parent) {
            hitMesh.parent.remove(hitMesh);
          }
          const auraGroup = ud.auraGroup;
          const auraParent = auraGroup ? auraGroup.parent : null;
          if (auraGroup && auraParent) {
            auraParent.remove(auraGroup);
          }

          const poseGroup = new THREE.Group();
          poseGroup.add(root);
          const sp = fishData.species || 'shark';
          if (sp === 'manta') {
            poseGroup.rotation.set(0.38, -0.58, 0.04);
          } else if (sp === 'seadragon' || sp === 'turtle') {
            poseGroup.rotation.set(0.32, -0.58, 0.04);
          } else {
            poseGroup.rotation.set(0.14, -0.68, 0.03);
          }
          studio.holder.add(poseGroup);
          studio.scene.updateMatrixWorld(true);
          root.traverse(obj => {
            if (obj.isSkinnedMesh && obj.skeleton && typeof obj.skeleton.update === 'function') {
              obj.skeleton.update();
            }
          });

          studio.tmpBox.setFromObject(poseGroup);
          if (!studio.tmpBox.isEmpty()) {
            studio.tmpBox.getCenter(studio.tmpCenter);
            studio.tmpBox.getSize(studio.tmpSize);
            poseGroup.position.sub(studio.tmpCenter);
            if (auraGroup && auraParent) {
              auraParent.add(auraGroup);
            }
            studio.scene.updateMatrixWorld(true);

            const aspect = tw / th;
            studio.camera.aspect = aspect;
            studio.camera.updateProjectionMatrix();

            const halfFovRad = (32 * Math.PI / 180) * 0.5;
            const tanV = Math.tan(halfFovRad);
            const tanH = tanV * aspect;
            const radH = Math.max(0.14, Math.hypot(studio.tmpSize.x, studio.tmpSize.z * 0.34) * 0.5);
            const radV = Math.max(0.14, studio.tmpSize.y * 0.5);
            const camDist = Math.max(radV / (tanV * 0.88), radH / (tanH * 0.90)) + studio.tmpSize.z * 0.42;
            const yBias = isSquare ? -radV * 0.06 : 0;

            studio.camera.position.set(0, yBias, camDist);
            studio.camera.lookAt(0, yBias, 0);

            const prevTarget = renderer.getRenderTarget();
            const prevAlpha = typeof renderer.getClearAlpha === 'function' ? renderer.getClearAlpha() : 1;
            if (typeof renderer.getClearColor === 'function') renderer.getClearColor(studio.tmpClearCol);
            const prevAutoClear = renderer.autoClear;
            const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;
            const prevShadowNeeds = renderer.shadowMap ? renderer.shadowMap.needsUpdate : false;

            if (renderer.shadowMap) {
              renderer.shadowMap.autoUpdate = false;
              renderer.shadowMap.needsUpdate = false;
            }
            renderer.autoClear = true;
            renderer.setRenderTarget(rt);
            renderer.setClearColor(0x000000, 0);
            renderer.clear(true, true, false);
            renderer.render(studio.scene, studio.camera);
            renderer.readRenderTargetPixels(rt, 0, 0, tw, th, pixelBuf);

            renderer.setRenderTarget(prevTarget);
            renderer.setClearColor(studio.tmpClearCol, prevAlpha);
            renderer.autoClear = prevAutoClear;
            if (renderer.shadowMap) {
              renderer.shadowMap.autoUpdate = prevShadowAuto;
              renderer.shadowMap.needsUpdate = prevShadowNeeds;
            }

            studio.holder.remove(poseGroup);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(root);
            } else if (typeof this.world.disposeCustomFishRoot === 'function') {
              this.world.disposeCustomFishRoot(root);
            }

            let nonZeroAlpha = 0;
            for (let i = 3; i < pixelBuf.length; i += 64) {
              if (pixelBuf[i] > 10) { nonZeroAlpha++; break; }
            }
            if (nonZeroAlpha > 0) {
              const shared = window.Game.getShared2DCanvas(tw, th);
              const ctx = shared.ctx;
              if (ctx && ctx.getImageData && ctx.putImageData) {
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                const grad = ctx.createLinearGradient(0, 0, 0, th);
                grad.addColorStop(0, '#38bdf8');
                grad.addColorStop(0.55, '#0ea5e9');
                grad.addColorStop(1, '#1d4ed8');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, tw, th);

                ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
                ctx.beginPath();
                ctx.ellipse(tw * 0.5, -th * 0.06, tw * 0.68, th * 0.36, 0, 0, Math.PI * 2);
                ctx.fill();

                const bgImg = ctx.getImageData(0, 0, tw, th);
                const dst = bgImg.data;
                for (let y = 0; y < th; y++) {
                  const srcRow = (th - 1 - y) * tw * 4;
                  const dstRow = y * tw * 4;
                  for (let x = 0; x < tw; x++) {
                    const si = srcRow + x * 4;
                    const a = pixelBuf[si + 3];
                    if (a === 0) continue;
                    const di = dstRow + x * 4;
                    const alpha = a / 255;
                    const inv = 1 - alpha;
                    dst[di] = Math.min(255, Math.round(pixelBuf[si] + dst[di] * inv));
                    dst[di + 1] = Math.min(255, Math.round(pixelBuf[si + 1] + dst[di + 1] * inv));
                    dst[di + 2] = Math.min(255, Math.round(pixelBuf[si + 2] + dst[di + 2] * inv));
                    dst[di + 3] = 255;
                  }
                }
                ctx.putImageData(bgImg, 0, 0);
                ctx.restore();

                const dataUrl = shared.canvas.toDataURL('image/webp', 0.88);
                if (dataUrl && dataUrl.startsWith('data:image/')) {
                  this._thumbUrlCache.set(sig, dataUrl);
                  return dataUrl;
                }
              }
            }
          } else {
            studio.holder.remove(poseGroup);
            if (typeof this.world.disposeCustomFishMesh === 'function') {
              this.world.disposeCustomFishMesh(root);
            } else if (typeof this.world.disposeCustomFishRoot === 'function') {
              this.world.disposeCustomFishRoot(root);
            }
          }
        }
      } catch (e) {
        // 폴백
      }
    }

    // 2D 캔버스 폴백 썸네일
    if (window.Game && window.Game.getShared2DCanvas) {
      const tw = isSquare ? 200 : 288;
      const th = isSquare ? 200 : 192;
      const shared = window.Game.getShared2DCanvas(tw, th);
      const ctx = shared.ctx;
      if (ctx) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const grad = ctx.createLinearGradient(0, 0, 0, th);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, tw, th);
        ctx.fillStyle = fishData.bodyColor || '#74c0fc';
        ctx.beginPath();
        ctx.ellipse(tw * 0.5, th * 0.52, tw * 0.28, th * 0.20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px "Jua", sans-serif';
        ctx.textAlign = 'center';
        const defaultFishName = (window.Game && typeof window.Game.t === 'function')
          ? window.Game.t('myfish.default_name', {}, '내 물고기')
          : '내 물고기';
        ctx.fillText(fishData.name || defaultFishName, tw * 0.5, th * 0.84);
        ctx.restore();
        const url = shared.canvas.toDataURL('image/png');
        this._thumbUrlCache.set(sig, url);
        return url;
      }
    }
    return '';
  }

  spawnHeartBubbles(pos, count = 6, includeHearts = true) {
    const THREE = window.THREE;
    if (this.heartParticles.length > 340) return;
    const heartTints = [0xffffff, 0xffe5ec, 0xffcad4];
    for (let i = 0; i < count; i++) {
      const useHeart = includeHearts && (i % 4 !== 3);
      const mat = new THREE.SpriteMaterial({
        map: useHeart ? this.heartTex : this.popTex,
        color: useHeart ? heartTints[i % heartTints.length] : 0xffffff,
        transparent: true,
        depthWrite: false,
        depthTest: !useHeart
      });
      const sp = new THREE.Sprite(mat);
      if (useHeart) sp.renderOrder = 15;
      const scale = useHeart ? 0.28 + Math.random() * 0.16 : 0.14 + Math.random() * 0.14;
      sp.scale.set(scale, scale, 1);
      sp.position.set(
        pos.x + (Math.random() - 0.5) * 0.78,
        pos.y + 0.18 + Math.random() * 0.48,
        pos.z + (Math.random() - 0.5) * 0.78
      );
      this.scene.add(sp);
      this.heartParticles.push({
        sprite: sp,
        vy: 0.85 + Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.32,
        vz: (Math.random() - 0.5) * 0.32,
        wobbleAmp: 0.28 + Math.random() * 0.18,
        wobbleFreq: 3.6 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        maxLife: 1.65,
        life: 1.65
      });
    }
  }

  _getSpeciesAbyssGlowHex(specOrCreature) {
    const spec = specOrCreature && specOrCreature.spec ? specOrCreature.spec : specOrCreature;
    const sid = (spec && spec.id) || (specOrCreature && specOrCreature.speciesId) || '';
    const map = {
      vampiresquid: '#ff2e4c',
      combjelly: '#f0abfc',
      dumbooctopus: '#f9a8d4',
      angler: '#5eead4',
      barreleye: '#4ade80',
      coelacanth: '#7dd3fc',
      phantom_queen_jelly: '#22d3ee',
      clione: '#fda4af'
    };
    return map[sid] || (spec && (spec.secondary || spec.primary)) || '#7dd3fc';
  }

  _getSharedAbyssSoftHaloTex() {
    if (this._sharedAbyssSoftHaloTex) return this._sharedAbyssSoftHaloTex;
    const THREE = window.THREE;
    const sz = 128;
    const data = new Uint8Array(sz * sz * 4);
    for (let iy = 0; iy < sz; iy++) {
      const ny = ((iy + 0.5) / sz) * 2.0 - 1.0;
      for (let ix = 0; ix < sz; ix++) {
        const nx = ((ix + 0.5) / sz) * 2.0 - 1.0;
        const d = Math.hypot(nx, ny);
        const idx = (iy * sz + ix) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        if (d >= 1.0) {
          data[idx + 3] = 0;
        } else {
          const falloff = Math.pow(1.0 - d, 2.4) * Math.exp(-d * d * 2.1);
          data[idx + 3] = Math.round(Math.max(0, Math.min(1, falloff)) * 255);
        }
      }
    }
    const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (window.Game && typeof window.Game.setSRGB === 'function') window.Game.setSRGB(tex);
    tex.needsUpdate = true;
    this._sharedAbyssSoftHaloTex = tex;
    return tex;
  }

  spawnGlowBubbles(pos, creatureOrSpec = null, count = 14) {
    const THREE = window.THREE;
    if (!pos || !this.scene || this.heartParticles.length > 360) return;
    const hex = this._getSpeciesAbyssGlowHex(creatureOrSpec);
    const glowTex = this._getSharedAbyssSoftHaloTex();
    for (let i = 0; i < count; i++) {
      const isWaterBubble = Boolean(i % 4 === 3 && this.popTex);
      const mat = new THREE.SpriteMaterial({
        map: isWaterBubble ? this.popTex : glowTex,
        color: new THREE.Color(hex),
        transparent: true,
        opacity: isWaterBubble ? 0.88 : 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 16;
      const scale = 0.11 + Math.random() * 0.11;
      sp.scale.set(scale, scale, 1);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.65;
      const rad = 0.16 + Math.random() * 0.36;
      sp.position.set(
        pos.x + Math.cos(ang) * rad,
        pos.y + 0.08 + Math.random() * 0.40,
        pos.z + Math.sin(ang) * rad
      );
      this.scene.add(sp);
      this.heartParticles.push({
        sprite: sp,
        vy: 0.50 + Math.random() * 0.42,
        vx: Math.cos(ang + 1.1) * (0.10 + Math.random() * 0.10),
        vz: Math.sin(ang + 1.1) * (0.10 + Math.random() * 0.10),
        wobbleAmp: 0.18 + Math.random() * 0.14,
        wobbleFreq: 2.6 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        maxLife: 1.85 + Math.random() * 0.40,
        life: 1.85 + Math.random() * 0.40
      });
    }
  }

  _getSharedBubbleMat(opacity = 0.85) {
    if (!this._sharedBubbleMats) {
      const THREE = window.THREE;
      // 투명도 단계별(0.45, 0.65, 0.85) 공유 SpriteMaterial 3개만 영구 재사용! (런타임 생성·파기 0회)
      this._sharedBubbleMats = [0.45, 0.65, 0.85].map(op => new THREE.SpriteMaterial({
        map: this.popTex,
        transparent: true,
        opacity: op,
        depthWrite: false
      }));
    }
    if (opacity < 0.55) return this._sharedBubbleMats[0];
    if (opacity < 0.75) return this._sharedBubbleMats[1];
    return this._sharedBubbleMats[2];
  }

  spawnSwimBubbles(pos, count = 2, opts = {}) {
    const THREE = window.THREE;
    if (!pos || !this.scene || this.heartParticles.length >= 85) return;
    if (this._lastObserverPos) {
      const dx = pos.x - this._lastObserverPos.x;
      const dy = pos.y - this._lastObserverPos.y;
      const dz = pos.z - this._lastObserverPos.z;
      if (dx * dx + dy * dy + dz * dz > 28.0 * 28.0) return;
    }
    if (!this._bubbleSpritePool) this._bubbleSpritePool = [];
    if (typeof this._totalPooledBubbles !== 'number') this._totalPooledBubbles = 0;

    const minScale = opts.minScale !== undefined ? opts.minScale : 0.075;
    const maxScale = opts.maxScale !== undefined ? opts.maxScale : 0.185;
    const spread = opts.spread !== undefined ? opts.spread : 0.45;
    const spreadY = opts.spreadY !== undefined ? opts.spreadY : 0.24;
    const minVy = opts.minVy !== undefined ? opts.minVy : 0.95;
    const maxVy = opts.maxVy !== undefined ? opts.maxVy : 1.65;
    const riseToSurface = Boolean(opts.riseToSurface);
    const baseOpacity = opts.opacity !== undefined ? opts.opacity : 0.85;
    const initMat = this._getSharedBubbleMat(baseOpacity);

    const maxSpawn = Math.min(count, 85 - this.heartParticles.length);
    for (let i = 0; i < maxSpawn; i++) {
      let sp = null;
      if (this._bubbleSpritePool.length > 0) {
        sp = this._bubbleSpritePool.pop();
        sp.material = initMat;
        sp.visible = true;
      } else if (this._totalPooledBubbles < 90) {
        sp = new THREE.Sprite(initMat);
        this._totalPooledBubbles++;
        this.scene.add(sp);
      } else {
        break;
      }

      const scale = minScale + Math.random() * (maxScale - minScale);
      sp.scale.set(scale, scale, 1);
      const startY = Math.min(-0.18, pos.y + (Math.random() - 0.35) * spreadY);
      sp.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        startY,
        pos.z + (Math.random() - 0.5) * spread
      );
      const vy = minVy + Math.random() * (maxVy - minVy);
      const distToSurface = Math.max(0.4, -0.05 - startY);
      const life = riseToSurface
        ? Math.min(12.0, (distToSurface / Math.max(0.5, vy)) + 0.45)
        : (opts.life || (1.55 + Math.random() * 0.75));

      this.heartParticles.push({
        sprite: sp,
        isPooledBubble: true,
        baseScale: scale,
        vy,
        vx: (opts.vx || 0) + (Math.random() - 0.5) * 0.22,
        vz: (opts.vz || 0) + (Math.random() - 0.5) * 0.22,
        wobbleAmp: opts.wobbleAmp !== undefined ? opts.wobbleAmp : (0.24 + Math.random() * 0.18),
        wobbleFreq: 3.8 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        riseToSurface,
        baseOpacity,
        maxLife: life,
        life
      });
    }
  }

  spawnBubbleRing(pos, withHeart = false) {
    if (!pos) return;
    this.spawnSwimBubbles(
      { x: pos.x, y: pos.y + 0.22, z: pos.z },
      10,
      {
        minScale: 0.06,
        maxScale: 0.13,
        spread: 0.52,
        spreadY: 0.20,
        minVy: 0.75,
        maxVy: 1.35,
        wobbleAmp: 0.25,
        opacity: 0.62,
        riseToSurface: false,
        life: 1.45
      }
    );
    if (withHeart) this.spawnHeartBubbles(pos, 4, true);
  }

  // 벨루가·상괭이·돌고래 전용 자연스러운 3D 입체 구형 물방울 기포 분사 (원형 도넛 고리 완전 제거)
  spawnToroidAngelRing(pos, dirVec) {
    const THREE = window.THREE;
    if (!pos || !this.scene) return;
    if (this._lastObserverPos) {
      const dx = pos.x - this._lastObserverPos.x;
      const dy = pos.y - this._lastObserverPos.y;
      const dz = pos.z - this._lastObserverPos.z;
      if (dx * dx + dy * dy + dz * dz > 34.0 * 34.0) return;
    }

    const dir = (dirVec && dirVec.isVector3)
      ? dirVec.clone().normalize()
      : new THREE.Vector3(0, 0.35, 0.65).normalize();

    this.spawnSwimBubbles(
      { x: pos.x + dir.x * 0.15, y: pos.y + dir.y * 0.15, z: pos.z + dir.z * 0.15 },
      10,
      { minScale: 0.045, maxScale: 0.095, spread: 0.22, spreadY: 0.16, minVy: 0.65, maxVy: 1.18, wobbleAmp: 0.22, opacity: 0.74, riseToSurface: true, life: 1.85 }
    );
    this.spawnSwimBubbles(
      { x: pos.x + dir.x * 0.42, y: pos.y + dir.y * 0.42, z: pos.z + dir.z * 0.42 },
      8,
      { minScale: 0.060, maxScale: 0.120, spread: 0.34, spreadY: 0.22, minVy: 0.82, maxVy: 1.42, wobbleAmp: 0.28, opacity: 0.68, riseToSurface: true, life: 2.15 }
    );
    this.spawnSwimBubbles(
      { x: pos.x + dir.x * 0.68, y: pos.y + dir.y * 0.68, z: pos.z + dir.z * 0.68 },
      4,
      { minScale: 0.075, maxScale: 0.145, spread: 0.44, spreadY: 0.26, minVy: 0.95, maxVy: 1.58, wobbleAmp: 0.32, opacity: 0.60, riseToSurface: true, life: 2.45 }
    );
  }

  // 수면 시 선명한 초승달 감은 눈매 아치(eyePairL/R) 개폐 헬퍼 (평상시 blink < 0.55: 초롱초롱한 눈, 수면 blink >= 0.55: 초승달 감은 눈)
  _setCreatureSleepBlink(anim, blink) {
    if (!anim) return;
    const isSleeping = (blink || 0) >= 0.55;
    const pairs = [anim.eyePairL, anim.eyePairR];
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      if (!pair) continue;
      if (pair.open) pair.open.visible = !isSleeping;
      if (pair.closed) pair.closed.visible = isSleeping;
    }
  }

  // 6대 실제 자연 생태 행동 이동 제어 (활성 시 true 반환 -> 기존 궤도 덮어쓰기 스킵)
  _updateWildEcologyMove(c, dt, elapsed, playerState, activeList) {
    const THREE = window.THREE;
    const id = c.speciesId;
    const setMoment = () => {};

    const px = playerState && playerState.pos ? playerState.pos.x : 0;
    const py = playerState && playerState.pos ? playerState.pos.y : -1.5;
    const pz = playerState && playerState.pos ? playerState.pos.z : 0;
    const pSpeed = playerState ? (playerState.speed || 0) : 0;
    const pInWater = Boolean(playerState && playerState.waterState !== 'land');
    const curPos = c.root.position;
    const dxP = curPos.x - px;
    const dyP = curPos.y - py;
    const dzP = curPos.z - pz;
    const horizDistP = Math.hypot(dxP, dzP);
    const dist3DP = Math.hypot(dxP, dyP, dzP);

    c._snugglingCoral = false;
    c._wildRollOverride = null;
    c._wildState = null;

    // ① 해달 부부(seaotter): 잠수 눈높이 윤슬 수심에서 큼직한 조개 깨기 & 앞발 맞잡고 낮잠
    if (id === 'seaotter') {
      if (c._wildFleeUntil && elapsed < c._wildFleeUntil) {
        setMoment(false);
        return false;
      }
      if (pInWater && horizDistP < 2.6 && pSpeed > 4.2) {
        c._wildFleeUntil = elapsed + 4.5;
        if (c._otterPartner) c._otterPartner._wildFleeUntil = elapsed + 4.5;
        setMoment(false);
        return false;
      }

      // 같은 종 해달 파트너 자동 연결
      let partner = c._otterPartner;
      if (!partner || !partner.root || partner === this.buddyCreature || partner._isRiddenByLocalPlayer || partner._hasSwumWithPlayer) {
        partner = null;
        if (c.schoolLeader && c.schoolLeader !== c && c.schoolLeader.speciesId === 'seaotter' && c.schoolLeader !== this.buddyCreature && !c.schoolLeader._hasSwumWithPlayer) {
          partner = c.schoolLeader;
        } else if (Array.isArray(activeList)) {
          for (let i = 0; i < activeList.length; i++) {
            const other = activeList[i];
            if (other && other !== c && other.speciesId === 'seaotter' && other !== this.buddyCreature && !other._isRiddenByLocalPlayer && !other._hasSwumWithPlayer && (!other._otterPartner || other._otterPartner === c)) {
              partner = other;
              break;
            }
          }
        }
        c._otterPartner = partner;
        if (partner) {
          partner._otterPartner = c;
        }
      }

      const isRightSide = Boolean(partner && (c.schoolLeader === partner || (partner.schoolLeader !== c && (c.copyIdx || 0) > (partner.copyIdx || 0))));
      c._otterIsRight = isRightSide;
      const leader = isRightSide && partner ? partner : c;
      const sharedPhase = leader.phase || 0;
      const cycleT = (elapsed + sharedPhase * 3.7) % 24.0;

      // 24초 주기 중 17초는 눈을 초롱초롱 뜨고 활동(0~14.5초 조개 깨기 + 21.5~24.0초 유영), 7초(14.5~21.5초)만 낮잠!
      if (cycleT >= 21.5) {
        setMoment(false);
        return false;
      }

      const leaderOrbit = leader.orbitR || 36.5;
      const anchorX = leader.kelpClusterAnchor ? leader.kelpClusterAnchor.x : (Math.cos(leader.baseAngle || 0.85) * leaderOrbit);
      const anchorZ = leader.kelpClusterAnchor ? leader.kelpClusterAnchor.z : (Math.sin(leader.baseAngle || 0.85) * leaderOrbit);
      const driftYaw = sharedPhase + Math.sin(elapsed * 0.14 + sharedPhase) * 0.32;
      const baseCx = anchorX + Math.sin(elapsed * 0.22 + sharedPhase) * 1.05;
      const baseCz = anchorZ + Math.cos(elapsed * 0.19 + sharedPhase) * 1.05;

      const rightX = Math.cos(driftYaw);
      const rightZ = -Math.sin(driftYaw);

      let sideOffset = 0;
      let isRejoin = false;
      if (partner) {
        if (cycleT < 14.5) {
          // 조개 깨기: 편안한 간격(0.68m)
          sideOffset = isRightSide ? 0.34 : -0.34;
        } else {
          // 앞발 맞잡고 낮잠(7초): 기본 0.56m 밀착, 파도로 0.92m 이상 벌어지면 잠결에 눈 뜨고 뒷물갈퀴 파닥이며 재합류!
          const waveDrift = Math.sin(elapsed * 0.72 + sharedPhase);
          const pairGap = waveDrift > 0.58 ? (0.56 + (waveDrift - 0.58) * 0.98) : 0.56;
          isRejoin = pairGap >= 0.90;
          sideOffset = (isRightSide ? 0.5 : -0.5) * pairGap;
        }
      }
      c._otterRejoining = isRejoin;

      const tx = baseCx + rightX * sideOffset;
      const tz = baseCz + rightZ * sideOffset;
      const gY = this._getCachedGroundY(c, tx, tz);
      const ty = Math.max(gY + 0.65, -1.08 + Math.sin(elapsed * 2.0 + c.phase) * 0.06);

      const moveRate = Math.min(1, dt * (isRejoin ? 4.2 : 2.8));
      curPos.x += (tx - curPos.x) * moveRate;
      curPos.y += (ty - curPos.y) * Math.min(1, dt * 4.5);
      curPos.z += (tz - curPos.z) * moveRate;
      c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, driftYaw, Math.min(1, dt * 3.5));
      c.root.rotation.x += (0.05 * Math.sin(elapsed * 1.6 + c.phase) - c.root.rotation.x) * Math.min(1, dt * 4.0);
      c._wildSpeedMult = isRejoin ? 0.78 : 0.16;

      if (cycleT < 14.5) {
        c._wildState = 'otter_clam';
        c._wildBubbleAcc = (c._wildBubbleAcc || 0) + dt;
        if (c._wildBubbleAcc >= 2.6) {
          c._wildBubbleAcc = 0;
          this.spawnSwimBubbles(
            { x: curPos.x, y: curPos.y + 0.24, z: curPos.z },
            Math.random() < 0.45 ? 2 : 1,
            { minScale: 0.048, maxScale: 0.092, spread: 0.16, minVy: 0.85, maxVy: 1.40, opacity: 0.85, riseToSurface: true }
          );
        }
        setMoment(
          true,
          'otter_clam_tap',
          '조개 토닥이는 해달',
          '해달은 배 위에 아끼는 돌과 조개를 올려두고 두 손으로 톡톡 두드려 열어요.'
        );
      } else {
        c._wildState = 'otter_nap';
        if (isRejoin) {
          c._wildBubbleAcc = (c._wildBubbleAcc || 0) + dt;
          if (c._wildBubbleAcc >= 1.5) {
            c._wildBubbleAcc = 0;
            this.spawnSwimBubbles(
              { x: curPos.x - Math.sin(driftYaw) * 0.52, y: curPos.y, z: curPos.z - Math.cos(driftYaw) * 0.52 },
              1,
              { minScale: 0.045, maxScale: 0.085, spread: 0.16, minVy: 0.9, maxVy: 1.4, opacity: 0.85, riseToSurface: true }
            );
          }
        }
        setMoment(
          true,
          'otter_hand_nap',
          '손잡고 낮잠 자는 해달 부부',
          '야생 해달은 자는 동안 조류에 떠내려가 서로 잃어버리지 않도록 앞발을 맞잡고 잔답니다.'
        );
      }
      c.aiBehavior = c._wildState;
      return true;
    }

    // ② 벨루가·상괭이·돌고래(beluga, finlessporpoise, indo_dolphin, pink_sakura_dolphin):
    //    카메라 스토킹 제거 & 동시 최대 1마리 락! 자기 현재 유영 자리에서 속도를 늦춰 고개만 갸우뚱 눈맞춤 후 물방울 도넛 1~2개 발사!
    if (id === 'beluga' || id === 'finlessporpoise' || id === 'indo_dolphin' || id === 'pink_sakura_dolphin') {
      if (this._activeWildCetacean && this._activeWildCetacean !== c) {
        const locked = this._activeWildCetacean;
        const lockAge = elapsed - (locked._wildCetaceanStart || 0);
        if (!locked.root || !locked.root.visible || !locked._wildCetaceanStart || lockAge >= 6.6) {
          this._activeWildCetacean = null;
        }
      }

      const sessionDur = 6.4;
      const activeStart = c._wildCetaceanStart || 0;
      const inSession = activeStart > 0 && (elapsed - activeStart) < sessionDur;
      const badgeKo = id === 'beluga'
        ? '고개 갸우뚱 물방울 고리 놀이'
        : (id === 'finlessporpoise' ? '생긋 웃으며 물방울 고리 놀이' : '호기심 눈맞춤과 물방울 고리');
      const factKo = id === 'finlessporpoise'
        ? '웃는 얼굴을 닮은 토종 돌고래 상괭이는 호기심이 많아 물방울 고리를 불며 장난치기를 좋아해요.'
        : '지능이 높은 벨루가와 돌고래는 스스로 물방울 도넛 고리를 불어 만들고 코끝으로 쫓으며 놀아요.';

      if (inSession) {
        const isAuto = Boolean(c._wildCetaceanAutonomous);
        if (!isAuto && (!pInWater || pSpeed > 6.5 || dist3DP > 24.0)) {
          c._wildCetaceanStart = 0;
          c._cetaceanHeadLookYaw = 0;
          c._wildCooldownUntil = elapsed + 10.0;
          if (this._activeWildCetacean === c) this._activeWildCetacean = null;
          setMoment(false);
          return false;
        }
        this._activeWildCetacean = c;
        const st = elapsed - activeStart;
        const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;

        // 억지로 다이버 코앞으로 날아오지 않고, 원래 유영 위치에서 속도를 부드럽게 늦추며 원래 유영 방향으로 유유히 호버링·전진!
        const origYaw = typeof c._wildAutoYaw === 'number' ? c._wildAutoYaw : c.root.rotation.y;
        const fwdOrigX = Math.sin(origYaw);
        const fwdOrigZ = Math.cos(origYaw);
        const gentleSpd = st < 4.2 ? 0.34 : 0.88;
        const nx = curPos.x + fwdOrigX * gentleSpd * dt;
        const nz = curPos.z + fwdOrigZ * gentleSpd * dt;
        const gY = this._getCachedGroundY(c, nx, nz);
        const baseY = typeof c._wildAutoY === 'number' ? c._wildAutoY : curPos.y;
        const ny = Math.min(-1.15, Math.max(gY + 0.95, baseY + Math.sin(st * 1.2 + c.phase) * 0.12));

        curPos.x = nx;
        curPos.z = nz;
        curPos.y += (ny - curPos.y) * Math.min(1, dt * 2.4);

        // 몸통은 원래 유영 방향을 유지하되, 다이버가 가까우면 살짝만 기울이고 경추(headPivot)로 고개만 부드럽게 다이버를 바라봄!
        let desiredBodyYaw = origYaw;
        let headLookOffset = 0;
        if (!isAuto && dist3DP < 18.0) {
          const toPlayerYaw = Math.atan2(px - curPos.x, pz - curPos.z);
          let diff = toPlayerYaw - origYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (st < 4.2) {
            desiredBodyYaw = origYaw + Math.max(-0.42, Math.min(0.42, diff * 0.35));
            headLookOffset = Math.max(-0.40, Math.min(0.40, diff * 0.55));
          }
        }
        c._cetaceanHeadLookYaw = headLookOffset;
        c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, desiredBodyYaw, Math.min(1, dt * 2.2));

        const targetPitch = st < 2.4 ? 0.03 : (st < 4.2 ? -0.10 : 0.0);
        c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 3.2);

        const fireRing = () => {
          const fwdX = Math.sin(c.root.rotation.y + headLookOffset * 0.5);
          const fwdZ = Math.cos(c.root.rotation.y + headLookOffset * 0.5);
          const snoutDist = Math.max(0.95, sizeScale * 0.84);
          const snoutPos = new THREE.Vector3(
            curPos.x + fwdX * snoutDist,
            curPos.y + 0.08,
            curPos.z + fwdZ * snoutDist
          );
          const ringDir = new THREE.Vector3(fwdX * 0.62, 0.38, fwdZ * 0.62).normalize();
          this.spawnToroidAngelRing(snoutPos, ringDir);
        };

        if (st >= 2.4 && !c._wildCetaceanRing1Fired) {
          c._wildCetaceanRing1Fired = true;
          fireRing();
        }
        if (!isAuto && st >= 3.6 && !c._wildCetaceanRing2Fired) {
          c._wildCetaceanRing2Fired = true;
          fireRing();
        }

        if (st < 2.4) {
          const tiltWave = st < 1.2 ? Math.sin((st / 1.2) * Math.PI) : -Math.sin(((st - 1.2) / 1.2) * Math.PI);
          c._wildRollOverride = tiltWave * 0.16;
        }

        c._wildState = st < 2.4 ? 'cetacean_tilt' : (st < 4.2 ? 'cetacean_blow' : 'cetacean_glide');
        c._wildPhaseT = st;
        c._wildSpeedMult = st < 4.2 ? 0.28 : 0.62;
        c.aiBehavior = c._wildState;
        setMoment(true, 'cetacean_bubble_ring', badgeKo, factKo);
        return true;
      }

      if (activeStart > 0 && (elapsed - activeStart) >= sessionDur) {
        c._wildCetaceanStart = 0;
        c._cetaceanHeadLookYaw = 0;
        c._wildCooldownUntil = elapsed + (c._wildCetaceanAutonomous ? 15.0 : 12.5);
        if (this._activeWildCetacean === c) this._activeWildCetacean = null;
        setMoment(false);
        return false;
      }

      // 동시 최대 1마리만 교감/도넛 발동 허용!
      if (!this._activeWildCetacean && elapsed >= (c._wildCooldownUntil || 0)) {
        if (pInWater && dist3DP <= 15.0 && pSpeed < 5.6) {
          c._wildWaitAcc = (c._wildWaitAcc || 0) + dt;
          if (c._wildWaitAcc >= 0.35) {
            c._wildWaitAcc = 0;
            this._activeWildCetacean = c;
            c._wildCetaceanStart = elapsed;
            c._wildCetaceanAutonomous = false;
            c._wildCetaceanRing1Fired = false;
            c._wildCetaceanRing2Fired = false;
            c._wildAutoX = curPos.x;
            c._wildAutoY = curPos.y;
            c._wildAutoZ = curPos.z;
            c._wildAutoYaw = c.root.rotation.y;
            c._wildState = 'cetacean_tilt';
            c._wildPhaseT = 0;
            c._wildSpeedMult = 0.28;
            setMoment(true, 'cetacean_bubble_ring', badgeKo, factKo);
            return true;
          }
        } else if (dist3DP > 15.0 && dist3DP <= 34.0) {
          c._wildWaitAcc = 0;
          this._activeWildCetacean = c;
          c._wildCetaceanStart = elapsed;
          c._wildCetaceanAutonomous = true;
          c._wildCetaceanRing1Fired = false;
          c._wildCetaceanRing2Fired = true; // 자율 놀이는 도넛 1개만 잔잔하게 분사
          c._wildAutoX = curPos.x;
          c._wildAutoY = curPos.y;
          c._wildAutoZ = curPos.z;
          c._wildAutoYaw = c.root.rotation.y;
          c._wildState = 'cetacean_tilt';
          c._wildPhaseT = 0;
          c._wildSpeedMult = 0.28;
          setMoment(true, 'cetacean_bubble_ring', badgeKo, factKo);
          return true;
        } else {
          c._wildWaitAcc = Math.max(0, (c._wildWaitAcc || 0) - dt * 1.5);
        }
      } else {
        c._wildWaitAcc = Math.max(0, (c._wildWaitAcc || 0) - dt * 1.5);
      }
      c._cetaceanHeadLookYaw = 0;
      setMoment(false);
      return false;
    }

    // ③ 흰동가리(clownfish, pearl_clownfish): 산호 상단 부비부비 & 다이버 접근 시 숨기-빼꼼 교대 연출
    if (id === 'clownfish' || id === 'pearl_clownfish') {
      const anchor = c.coralClusterAnchor || c.restAnchor;
      if (!anchor) {
        setMoment(false);
        return false;
      }
      const ax = anchor.x;
      const az = anchor.z;
      const gY = this._getCachedGroundY(c, ax, az);
      const baseCoralY = Math.max(gY + 0.36, typeof anchor.y === 'number' ? anchor.y : (gY + 0.58));
      const nearPlayer = Boolean(pInWater && dist3DP < 9.5);
      const cycleT = (elapsed + c.phase * 2.3) % 20.0;

      let isHiding = false;
      let isPeeking = false;
      let isSnuggling = false;

      if (nearPlayer) {
        // 다이버가 9.5m 내에 오면 속도 무관하게 6초 주기 교대: 숨기(0~1.8) -> 빼꼼 두리번(1.8~4.2) -> 산호 비비기(4.2~6.0)
        const interCyc = (elapsed + c.phase * 1.7) % 6.0;
        if (interCyc < 1.8) isHiding = true;
        else if (interCyc < 4.2) isPeeking = true;
        else isSnuggling = true;
      } else if (cycleT < 16.5) {
        if (cycleT >= 11.0 && cycleT < 14.5) isPeeking = true;
        else isSnuggling = true;
      } else {
        setMoment(false);
        return false;
      }

      c._snugglingCoral = true;
      let tx = ax;
      let ty = baseCoralY + 0.22;
      let tz = az;
      let targetYaw = c.root.rotation.y;

      if (isHiding) {
        tx = ax + Math.cos(c.phase) * 0.14;
        tz = az + Math.sin(c.phase) * 0.14;
        ty = Math.max(gY + 0.25, baseCoralY - 0.12);
        c._wildState = 'clown_hide';
        c._wildSpeedMult = 0.78;
      } else if (isPeeking) {
        // 산호 잎 사이로 얼굴만 빼꼼 내밀고 ±0.46 rad 좌우 두리번거리기!
        const dirToPlayer = nearPlayer ? Math.atan2(px - ax, pz - az) : (c.phase % (Math.PI * 2));
        tx = ax + Math.sin(dirToPlayer) * 0.48;
        tz = az + Math.cos(dirToPlayer) * 0.48;
        ty = baseCoralY + 0.26 + Math.sin(elapsed * 3.0 + c.phase) * 0.05;
        targetYaw = dirToPlayer + Math.sin(elapsed * 3.2 + c.phase) * 0.46;
        c._wildState = 'clown_peek';
        c._wildSpeedMult = 0.30;
      } else {
        // 산호 상단 잘 보이는 위치(baseCoralY + 0.22)에서 몸통 비비기 롤 ±0.36 rad!
        const snAng = elapsed * 1.25 + c.phase;
        const snR = 0.44 + Math.sin(elapsed * 2.4 + c.phase) * 0.10;
        tx = ax + Math.cos(snAng) * snR;
        tz = az + Math.sin(snAng) * snR;
        ty = baseCoralY + 0.22 + Math.sin(elapsed * 3.4 + c.phase) * 0.07;
        targetYaw = Math.atan2(tx - curPos.x, tz - curPos.z);
        c._wildRollOverride = Math.sin(elapsed * 7.2 + c.phase) * 0.36;
        c._wildState = 'clown_snuggle';
        c._wildSpeedMult = 0.44;
      }

      const rate = Math.min(1, dt * (isHiding ? 7.2 : 4.6));
      curPos.x += (tx - curPos.x) * rate;
      curPos.y += (ty - curPos.y) * rate;
      curPos.z += (tz - curPos.z) * rate;
      c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, targetYaw, Math.min(1, dt * 5.8));
      c.root.rotation.x += ((isHiding ? 0.20 : 0.0) - c.root.rotation.x) * Math.min(1, dt * 4.5);
      c.aiBehavior = c._wildState;

      setMoment(
        true,
        'clown_coral_peek',
        '산호 품속 빼꼼 흰동가리',
        '흰동가리는 산호와 말미잘 촉수 사이에 몸을 비비며 점액을 익히고, 낯선 기척이 나면 품속에 숨어 눈치를 살펴요.'
      );
      return true;
    }

    // ④-A 점박이물범(spottedseal): 모래바닥 바나나 낮잠 (24초 주기 중 7초만 낮잠, 나머지 17초는 초롱초롱 눈을 뜨고 활동!)
    if (id === 'spottedseal') {
      if (c._wildFleeUntil && elapsed < c._wildFleeUntil) {
        setMoment(false);
        return false;
      }
      if (pInWater && dist3DP < 2.8 && pSpeed > 3.8) {
        c._wildFleeUntil = elapsed + 5.0;
        setMoment(false);
        return false;
      }
      const cycleT = (elapsed + c.phase * 3.1) % 24.0;
      if (cycleT >= 7.0) {
        setMoment(false);
        return false;
      }
      const gY = this._getCachedGroundY(c, curPos.x, curPos.z);
      if (gY > -1.05) {
        setMoment(false);
        return false;
      }
      const targetY = gY + 0.26;
      curPos.y += (targetY - curPos.y) * Math.min(1, dt * 2.8);
      c.root.rotation.x += (0 - c.root.rotation.x) * Math.min(1, dt * 3.8);
      c._wildRollOverride = 0.24; // 모래 위에서 옆으로 살짝 누운 편안한 자세
      c._wildState = 'seal_banana';
      c._wildSpeedMult = 0.08;
      c.aiBehavior = 'seal_banana';

      // 4.2초당 2방울만 잔잔하게 보글보글!
      c._wildBubbleAcc = (c._wildBubbleAcc || 0) + dt;
      if (c._wildBubbleAcc >= 4.2) {
        c._wildBubbleAcc = 0;
        const sc = c.effectiveScale || 1.0;
        const ry = c.root.rotation.y || 0;
        const nosePos = {
          x: curPos.x + Math.sin(ry) * sc * 0.68,
          y: curPos.y + sc * 0.34,
          z: curPos.z + Math.cos(ry) * sc * 0.68
        };
        this.spawnSwimBubbles(nosePos, 2, {
          minScale: 0.065,
          maxScale: 0.125,
          spread: 0.15,
          minVy: 0.95,
          maxVy: 1.50,
          opacity: 0.85,
          riseToSurface: true
        });
      }

      setMoment(
        true,
        'seal_banana_nap',
        '모래바닥 바나나 낮잠 물범',
        '점박이물범은 편안할 때 머리와 뒷물갈퀴를 바나나처럼 치켜들고 눈을 감은 채 평화롭게 낮잠을 자요.'
      );
      return true;
    }

    // ④-B 한국 수달(koreanotter): 10.5초 주기 중 5.5초간 연속 2.5바퀴 물속 나선 재주넘기!
    if (id === 'koreanotter') {
      const cycleT = (elapsed + c.phase * 2.7) % 10.5;
      if (cycleT >= 5.5) {
        setMoment(false);
        return false;
      }
      const u = cycleT / 5.5;
      const fwdSpd = 2.25;
      const turnYaw = c.root.rotation.y + dt * 0.58;
      const nx = curPos.x + Math.sin(turnYaw) * fwdSpd * dt;
      const nz = curPos.z + Math.cos(turnYaw) * fwdSpd * dt;
      const gY = this._getCachedGroundY(c, nx, nz);
      const rNow = Math.hypot(nx, nz);
      if (rNow > 24.2 && rNow < (this.world && this.world.MAX_RADIUS ? this.world.MAX_RADIUS - 3.5 : 85)) {
        curPos.x = nx;
        curPos.z = nz;
      }
      const spiralY = Math.min(-0.92, Math.max(gY + 0.72, curPos.y + Math.sin(u * Math.PI * 3.0) * 0.52 * dt));
      curPos.y += (spiralY - curPos.y) * Math.min(1, dt * 4.5);
      c.root.rotation.y = turnYaw;
      c.root.rotation.x += (-0.14 * Math.cos(u * Math.PI * 3.0) - c.root.rotation.x) * Math.min(1, dt * 4.2);
      c._wildRollOverride = u * Math.PI * 5.0; // 연속 2.5바퀴 역동적 나선 배럴롤!
      c._wildState = 'otter_barrel';
      c._wildSpeedMult = 1.38;
      c.aiBehavior = 'otter_barrel';

      c._wildBubbleAcc = (c._wildBubbleAcc || 0) + dt;
      if (c._wildBubbleAcc >= 0.55) {
        c._wildBubbleAcc = 0;
        const tailPos = {
          x: curPos.x - Math.sin(turnYaw) * 0.55,
          y: curPos.y,
          z: curPos.z - Math.cos(turnYaw) * 0.55
        };
        this.spawnSwimBubbles(tailPos, 1, {
          minScale: 0.048,
          maxScale: 0.095,
          spread: 0.16,
          minVy: 0.95,
          maxVy: 1.45,
          opacity: 0.85,
          riseToSurface: true
        });
      }

      setMoment(
        true,
        'koreanotter_barrel_roll',
        '물속 나선 재주넘기 수달',
        '수달은 물살을 타며 온몸을 빙글빙글 돌리는 재주넘기로 털 사이의 공기층을 고르게 정돈하고 놀아요.'
      );
      return true;
    }

    // ⑤ 복섬·황복·가시복(puffer, koreanbullhead, porcupinefish): 풍선 팽창 & 밤송이 가시 기립
    if (id === 'puffer' || id === 'koreanbullhead' || id === 'porcupinefish') {
      const isPorcupine = id === 'porcupinefish';
      const puffDur = isPorcupine ? 4.5 : 7.2; // 가시복: 0.35초 팽창 + 3.5초 유지 + 0.65초 수축 (대부분 시간은 매끈하게 유영!)
      const puffHoldEnd = puffDur - 0.65;
      const puffCooldown = isPorcupine ? 18.0 : 9.5;
      const puffStart = c._wildPuffStart || 0;
      const inPuff = puffStart > 0 && (elapsed - puffStart) < puffDur;

      if (!inPuff && elapsed >= (c._wildPuffCooldownUntil || 0)) {
        let triggered = false;
        if (isPorcupine) {
          // 가시복은 ① 다이버 초근접(<3.8m), ② 클릭·관찰·교감 중, ③ 26초 주기 간헐적 깜짝 반응일 때만 팽창!
          const isPlayerInteracting = Boolean(
            playerState && (playerState.observingCreature === c || playerState.followingCreature === c)
          );
          if ((pInWater && dist3DP < 3.8) || isPlayerInteracting) {
            triggered = true;
          } else if (((elapsed + c.phase * 5.7) % 26.0) < 0.22) {
            triggered = true;
          }
        } else {
          // 복섬·황복 기존 반응 유지
          if (pInWater && dist3DP < 9.5) {
            triggered = true;
          }
          if (!triggered && Array.isArray(activeList)) {
            for (let i = 0; i < activeList.length; i++) {
              const other = activeList[i];
              if (!other || other === c || !other.root || !other.root.visible || other.isStaticCoral) continue;
              if ((other.effectiveScale || 1.0) < 1.35) continue;
              const odx = other.root.position.x - curPos.x;
              const ody = other.root.position.y - curPos.y;
              const odz = other.root.position.z - curPos.z;
              if (odx * odx + ody * ody + odz * odz < 7.5 * 7.5) {
                triggered = true;
                break;
              }
            }
          }
          if (!triggered && ((elapsed + c.phase * 4.3) % 12.0) < 0.45) {
            triggered = true;
          }
        }
        if (triggered) {
          c._wildPuffStart = elapsed;
          c._wildPuffBaseY = curPos.y;
          c._wildPuffBaseYaw = c.root.rotation.y || 0;
          c._wildPuffDeflateBubbles = false;
          c._wildPuffCooldownUntil = elapsed + puffCooldown;
          // 부풀어 오르는 첫 순간 작은 물방울 3개 방출!
          this.spawnSwimBubbles(
            { x: curPos.x, y: curPos.y + 0.06, z: curPos.z },
            3,
            { minScale: 0.045, maxScale: 0.090, spread: 0.20, minVy: 0.95, maxVy: 1.50, opacity: 0.85, riseToSurface: true }
          );
        }
      }

      if (c._wildPuffStart > 0 && (elapsed - c._wildPuffStart) < puffDur) {
        const pt = elapsed - c._wildPuffStart;
        let u = 0;
        if (pt < 0.35) {
          const k = pt / 0.35;
          u = Math.min(1.08, 1 - Math.pow(1 - k, 3) * Math.cos(k * Math.PI * 1.4));
        } else if (pt < puffHoldEnd) {
          u = 1.0 + Math.sin((pt - 0.35) * 4.8) * 0.03;
        } else {
          if (!c._wildPuffDeflateBubbles) {
            c._wildPuffDeflateBubbles = true;
            const ry = c.root.rotation.y || 0;
            const sc = c.effectiveScale || 1.0;
            this.spawnSwimBubbles(
              { x: curPos.x + Math.sin(ry) * sc * 0.62, y: curPos.y + 0.04, z: curPos.z + Math.cos(ry) * sc * 0.62 },
              3,
              { minScale: 0.048, maxScale: 0.098, spread: 0.22, minVy: 1.00, maxVy: 1.60, opacity: 0.85, riseToSurface: true }
            );
          }
          const dk = Math.max(0, Math.min(1, (pt - puffHoldEnd) / 0.65));
          u = 1 - dk * dk * (3 - 2 * dk);
        }
        c._wildPuffAmount = Math.max(0, u);
        c._wildState = 'puffer_puff';
        c._wildSpeedMult = 0.24;

        // 부풀어 오른 동안 부력으로 +0.55m 둥실 떠올라 몸을 좌우로 도리도리(±0.16 rad) 흔들기
        const gY = this._getCachedGroundY(c, curPos.x, curPos.z);
        const baseY = typeof c._wildPuffBaseY === 'number' ? c._wildPuffBaseY : curPos.y;
        const targetY = Math.min(-0.68, Math.max(gY + 0.55, baseY + 0.55 * Math.min(1, c._wildPuffAmount)));
        curPos.y += (targetY - curPos.y) * Math.min(1, dt * 4.5);
        const baseYaw = typeof c._wildPuffBaseYaw === 'number' ? c._wildPuffBaseYaw : c.root.rotation.y;
        c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, baseYaw + Math.sin(pt * 5.8) * 0.16, Math.min(1, dt * 7.0));
        c.root.rotation.x += (0 - c.root.rotation.x) * Math.min(1, dt * 5.0);
        c.aiBehavior = 'puffer_puff';

        setMoment(
          true,
          'puffer_inflate',
          id === 'porcupinefish' ? '밤송이 가시 바짝 가시복' : '동글동글 풍선 복어',
          '복어와 가시복은 깜짝 놀라면 순식간에 바닷물을 삼켜 몸을 동그랗게 부풀리고 가시를 세워 몸을 지켜요.'
        );
        return true;
      }

      if (c._wildPuffStart > 0 && (elapsed - c._wildPuffStart) >= puffDur) {
        c._wildPuffStart = 0;
        c._wildPuffAmount = 0;
      }

      // 평상시: 거점 근처 제자리 프로펠러 호버링 + 간헐적 바닥 모래 향해 고개 콕 숙이기
      const hoverCyc = (elapsed + c.phase * 2.9) % 14.0;
      if (hoverCyc < 7.5) {
        const gY = this._getCachedGroundY(c, curPos.x, curPos.z);
        const hoverY = Math.min(-0.85, Math.max(gY + 0.55, curPos.y));
        curPos.y += (hoverY + Math.sin(elapsed * 1.9 + c.phase) * 0.03 - curPos.y) * Math.min(1, dt * 2.5);
        const peckDip = (hoverCyc > 3.2 && hoverCyc < 4.6) ? 0.28 : 0.0;
        c.root.rotation.x += (peckDip - c.root.rotation.x) * Math.min(1, dt * 4.2);
        c._wildState = 'puffer_hover';
        c._wildPuffAmount = Math.max(0, (c._wildPuffAmount || 0) - dt * 3.0);
        c._wildSpeedMult = 0.18;
        c.aiBehavior = 'puffer_hover';
        setMoment(false);
        return true;
      }

      c._wildPuffAmount = Math.max(0, (c._wildPuffAmount || 0) - dt * 3.0);
      setMoment(false);
      return false;
    }

    // ⑥ 푸른바다거북(greenturtle): 산호 쉼터에서 등껍질 긁적이며 꾸벅꾸벅 낮잠!
    if (id === 'greenturtle') {
      if (c._wildFleeUntil && elapsed < c._wildFleeUntil) {
        setMoment(false);
        return false;
      }
      if (pInWater && dist3DP < 2.6 && pSpeed > 4.2) {
        c._wildFleeUntil = elapsed + 5.0;
        setMoment(false);
        return false;
      }
      const cycleT = (elapsed + c.phase * 2.9) % 22.0;
      if (cycleT >= 14.0) {
        setMoment(false);
        return false;
      }
      const anchor = c.coralClusterAnchor || c.restAnchor;
      let tx = curPos.x;
      let tz = curPos.z;
      if (anchor) {
        const sideAng = (c.phase || 0) * 1.1;
        tx = anchor.x + Math.cos(sideAng) * 1.35;
        tz = anchor.z + Math.sin(sideAng) * 1.35;
      }
      const gY = this._getCachedGroundY(c, tx, tz);
      if (gY > -1.05) {
        setMoment(false);
        return false;
      }
      const ty = gY + 0.48;
      curPos.x += (tx - curPos.x) * Math.min(1, dt * 1.8);
      curPos.y += (ty - curPos.y) * Math.min(1, dt * 2.6);
      curPos.z += (tz - curPos.z) * Math.min(1, dt * 1.8);
      // 고개를 위아래로 꾸벅꾸벅 조는 리듬
      const nodPitch = 0.08 + Math.sin(elapsed * 1.45 + c.phase) * 0.14;
      c.root.rotation.x += (nodPitch - c.root.rotation.x) * Math.min(1, dt * 4.0);
      c._wildRollOverride = Math.sin(elapsed * 2.2 + c.phase) * 0.12;
      c._wildState = 'turtle_scratch';
      c._wildPhaseT = cycleT;
      c._wildSpeedMult = 0.10;
      c.aiBehavior = 'turtle_scratch';

      setMoment(
        true,
        'turtle_coral_scratch',
        '산호 쉼터에서 등 긁는 바다거북',
        '푸른바다거북은 산호 바위 틈에 몸을 기대어 쉬면서 산호와 앞지느러미로 등껍질을 시원하게 긁어 단장해요.'
      );
      return true;
    }

    // ⑦ 심해 덤보문어(dumbooctopus): 다이버 근접 시 귀 쫑긋 폭신한 물속 한 바퀴 공중제비 인사(dumbo_somersault)
    if (id === 'dumbooctopus' && (c._inAbyssRealm || c._inBlueHole || curPos.y < -16.0)) {
      const somStart = c._dumboSomersaultStart || 0;
      const somElapsed = somStart > 0 ? (elapsed - somStart) : 999;
      if (somStart > 0 && somElapsed >= 2.0) {
        c._dumboSomersaultStart = 0;
        if (c.anim && c.anim.swimTiltGroup) {
          c.anim.swimTiltGroup.rotation.x = typeof c._dumboSomersaultBaseTilt === 'number' ? c._dumboSomersaultBaseTilt : 0.52;
        }
      } else if (somStart <= 0 && dist3DP <= 5.8 && elapsed >= (c._dumboSomersaultCooldown || 0)) {
        c._dumboSomersaultStart = elapsed;
        c._dumboSomersaultCooldown = elapsed + 13.5;
        c._dumboSomersaultBubbled = false;
        c._dumboSomersaultBaseTilt = (c.anim && c.anim.swimTiltGroup) ? c.anim.swimTiltGroup.rotation.x : 0.52;
      }

      if (c._dumboSomersaultStart > 0 && (elapsed - c._dumboSomersaultStart) < 2.0) {
        const st = elapsed - c._dumboSomersaultStart;
        c._wildState = 'dumbo_somersault';
        c._wildPhaseT = st;
        c._wildSpeedMult = 0.72;
        if (st >= 1.55 && !c._dumboSomersaultBubbled) {
          c._dumboSomersaultBubbled = true;
          this.spawnSwimBubbles(
            { x: curPos.x, y: curPos.y + 0.18, z: curPos.z },
            2,
            { minScale: 0.040, maxScale: 0.075, spread: 0.18, minVy: 0.42, maxVy: 0.85, opacity: 0.85, riseToSurface: false }
          );
        }
        setMoment(
          true,
          'dumbo_somersault_hello',
          '공중제비로 인사하는 덤보문어',
          '심해 덤보문어는 찾아온 여행자가 반가우면 두 귀 날개를 파닥이며 폭신하게 물속 한 바퀴 공중제비 인사를 건네요.'
        );
        return false;
      }

      setMoment(
        true,
        'dumbo_ear_glide',
        '귀 날개 파닥이는 덤보문어',
        '심해 덤보문어는 아기 코끼리 같은 두 귀 지느러미를 8자로 파닥이며 우산 치마를 흔들어 물속을 날듯 유영해요.'
      );
      return false;
    }

    // ⑧ 초롱아귀(angler): 자기 초롱불 쳐다보며 고개 갸우뚱 & 등불 길 안내(angler_curious_tilt)
    if (id === 'angler' && (c._inAbyssRealm || c._inBlueHole || curPos.y < -18.0)) {
      const cycleT = (elapsed + c.phase * 2.7) % 8.5;
      const fwdX = Math.sin(c.root.rotation.y);
      const fwdZ = Math.cos(c.root.rotation.y);
      const isCuriousNow = dist3DP <= 6.2 || cycleT < 5.4;
      if (isCuriousNow) {
        c._wildState = 'angler_curious_tilt';
        c._wildPhaseT = cycleT;
        c._wildRollOverride = Math.sin(elapsed * 3.6 + c.phase - 0.35) * 0.20;
        c._anglerSparkAcc = (c._anglerSparkAcc || 0) + dt;
        if (c._anglerSparkAcc >= 1.8) {
          c._anglerSparkAcc = 0;
          this.spawnSwimBubbles(
            { x: curPos.x + fwdX * 0.72, y: curPos.y + 0.20, z: curPos.z + fwdZ * 0.72 },
            1,
            { minScale: 0.036, maxScale: 0.065, spread: 0.18, minVy: 0.12, maxVy: 0.28, opacity: 0.85, riseToSurface: false }
          );
        }
      } else {
        c._wildState = 'angler_lure';
        c._wildPhaseT = cycleT;
        c._wildRollOverride = Math.sin(elapsed * 2.2 + c.phase - 0.30) * 0.08;
      }
      setMoment(
        true,
        'angler_curious_tilt',
        '초롱불 따라 고개 갸우뚱하는 초롱아귀',
        '아기 초롱아귀가 이마 위에서 살랑이는 자기 초롱 등불을 신기한 듯 따라 보며 길을 안내해 줘요.'
      );
      return false;
    }

    // ⑨ 흡혈오징어(vampiresquid): 유연한 3단 실크 파동 수영 유지 + 여덟 팔 끝 별빛 피아노 건반 순차 반짝임(vampire_star_ripple)
    if (id === 'vampiresquid' && (c._inAbyssRealm || c._inBlueHole || curPos.y < -18.0)) {
      const cycleT = (elapsed + c.phase * 3.1) % 9.5;
      const ripStart = c._vampRippleStart || 0;
      const ripElapsed = ripStart > 0 ? (elapsed - ripStart) : 999;
      if (ripStart > 0 && ripElapsed >= 2.0) {
        c._vampRippleStart = 0;
      } else if (ripStart <= 0) {
        if (dist3DP <= 6.8 && elapsed >= (c._vampNearCooldown || 0)) {
          c._vampRippleStart = elapsed;
          c._vampNearCooldown = elapsed + 6.5;
          c._vampSparkAcc = 0.55;
        } else if (cycleT < 0.15 && elapsed >= (c._vampCycleCooldown || 0)) {
          c._vampRippleStart = elapsed;
          c._vampCycleCooldown = elapsed + 8.5;
          c._vampSparkAcc = 0.55;
        }
      }

      if (c._vampRippleStart > 0 && (elapsed - c._vampRippleStart) < 2.0) {
        const rt = elapsed - c._vampRippleStart;
        c._wildState = 'vampire_star_ripple';
        c._wildPhaseT = rt;
        c._vampSparkAcc = (c._vampSparkAcc || 0) + dt;
        if (c._vampSparkAcc >= 0.68) {
          c._vampSparkAcc = 0;
          this.spawnGlowBubbles(
            { x: curPos.x, y: curPos.y + 0.14, z: curPos.z },
            c,
            3
          );
        }
        setMoment(
          true,
          'vampiresquid_star_ripple',
          '별빛 건반 반짝이는 흡혈오징어',
          '순한 심해 친구 흡혈오징어가 여덟 팔 끝의 푸른 발광구를 은하수 파도처럼 차례대로 반짝이며 인사해요.'
        );
        return false;
      }
      c._vampSparkAcc = 0.55;
    }

    // ⑪ 향유고래(spermwhale): 심해 상공을 유유히 가로지를 때 심해 공명 기포 & 순간 포착 연동
    if (id === 'spermwhale' && (c._abyssPatrolWhale || c._blueHolePatrolWhale || curPos.y < -20.0) && dist3DP <= 26.0) {
      c._spermResonanceAcc = (c._spermResonanceAcc || 0) + dt;
      if (c._spermResonanceAcc >= 2.8) {
        c._spermResonanceAcc = 0;
        const fwdX = Math.sin(c.root.rotation.y);
        const fwdZ = Math.cos(c.root.rotation.y);
        this.spawnSwimBubbles(
          { x: curPos.x + fwdX * 2.1, y: curPos.y + 0.55, z: curPos.z + fwdZ * 2.1 },
          2,
          { minScale: 0.065, maxScale: 0.135, spread: 0.36, minVy: 0.65, maxVy: 1.25, opacity: 0.85, riseToSurface: false }
        );
      }
      setMoment(
        true,
        'spermwhale_abyss_dive',
        '블루홀 심연을 가르는 향유고래',
        '향유고래는 숨 한 번을 참고 수심 2,000m 암흑 심해까지 내려가 대왕오징어를 찾아 유영하는 심해 잠수의 제왕이에요.'
      );
      return false;
    }

    setMoment(false);
    return false;
  }

  // 6대 자연 생태 행동 다관절 포즈 오버라이드 및 복원
  _applyWildEcologyRigPose(c, dt, elapsed, playerState) {
    const THREE = window.THREE;
    const anim = c.anim;
    if (!anim) return;
    const state = c._wildState;
    const lerpRate = Math.min(1, dt * 6.5);

    // 1) 배럴롤 / 부비부비 / 갸우뚱 / 바나나 롤 오버라이드 적용
    if (typeof c._wildRollOverride === 'number') {
      c.root.rotation.z = c._wildRollOverride;
    }

    // 2) 경추 관절(headPivot) 포즈 제어 및 평상시 복원
    if (anim.headPivot) {
      let targetHX = 0;
      let targetHY = 0;
      let targetHZ = 0;
      if (state === 'otter_clam') {
        targetHX = 0.28 + Math.sin(elapsed * 7.8 + c.phase) * 0.07;
      } else if (state === 'otter_nap') {
        targetHX = 0.06;
        targetHZ = Math.sin(elapsed * 0.9 + c.phase) * 0.06;
      } else if (state === 'cetacean_tilt') {
        const st = c._wildPhaseT || 0;
        const tiltSin = st < 1.2
          ? Math.sin((st / 1.2) * Math.PI)
          : -Math.sin(((st - 1.2) / 1.2) * Math.PI);
        targetHZ = tiltSin * 0.40;
        targetHY = (c._cetaceanHeadLookYaw || 0) + tiltSin * 0.16;
        targetHX = 0.05;
      } else if (state === 'cetacean_blow') {
        const bt = ((c._wildPhaseT || 2.4) - 2.4) % 1.05;
        targetHX = bt < 0.35 ? 0.20 : -0.22;
        targetHY = (c._cetaceanHeadLookYaw || 0) * 0.65;
      } else if (state === 'cetacean_glide' || state === 'cetacean_chase') {
        targetHX = -0.06;
        targetHZ = Math.sin(elapsed * 1.8) * 0.06;
      } else if (state === 'seal_banana') {
        targetHX = -0.52;
      }
      anim.headPivot.rotation.x += (targetHX - anim.headPivot.rotation.x) * lerpRate;
      anim.headPivot.rotation.y += (targetHY - anim.headPivot.rotation.y) * lerpRate;
      anim.headPivot.rotation.z += (targetHZ - anim.headPivot.rotation.z) * lerpRate;
    }

    // 3) 해달 & 점박이물범 초승달 수면 눈매(eyePairL/R) 전환
    if (anim.eyePairL || anim.eyePairR) {
      let targetBlink = 0;
      if (state === 'otter_nap') {
        targetBlink = c._otterRejoining ? 0.30 : 1.0;
      } else if (state === 'seal_banana') {
        targetBlink = 1.0;
      }
      c._wildBlinkCur = (typeof c._wildBlinkCur === 'number' ? c._wildBlinkCur : 0)
        + (targetBlink - (typeof c._wildBlinkCur === 'number' ? c._wildBlinkCur : 0)) * Math.min(1, dt * 6.5);
      this._setCreatureSleepBlink(anim, c._wildBlinkCur);
    }

    // 4) 해달 큼직한 조개 깨기 & 앞발 맞잡기 (clamPivot, finL/R, wristL/R, tailPivot)
    if (c.speciesId === 'seaotter') {
      if (state === 'otter_clam') {
        const tapWave = Math.sin(elapsed * 7.8 + c.phase);
        const altWave = Math.sin(elapsed * 7.8 + c.phase + Math.PI * 0.65);
        const tap01 = (tapWave + 1) * 0.5;
        const alt01 = (altWave + 1) * 0.5;
        if (anim.finL && anim.finR) {
          anim.finL.rotation.set(-0.28 + tap01 * 0.86, 0.16, 0.10);
          anim.finR.rotation.set(-0.28 + alt01 * 0.86, -0.16, -0.10);
        }
        if (anim.wristL && anim.wristR) {
          anim.wristL.rotation.x = -0.45 + tap01 * 1.00;
          anim.wristR.rotation.x = -0.45 + alt01 * 1.00;
        }
        if (anim.clamPivot) {
          const hitBounce = Math.max(tap01, alt01);
          anim.clamPivot.position.y = -0.155 - hitBounce * 0.060;
          anim.clamPivot.rotation.z = (tap01 - alt01) * 0.22;
        }
      } else if (state === 'otter_nap') {
        const reachSide = c._otterIsRight ? 1 : -1; // rigRoot.rotZ = PI 이므로 좌우 반전 보정
        if (anim.finL && anim.finR) {
          if (c._otterPartner) {
            // 안쪽 팔을 옆으로 크게 뻗어(±0.76 rad) 두 해달의 앞발이 확실히 맞잡도록 연출
            if (reachSide > 0) {
              anim.finR.rotation.set(0.06, -0.26, -0.76);
              anim.finL.rotation.set(0.14, 0.08, 0.08);
            } else {
              anim.finL.rotation.set(0.06, 0.26, 0.76);
              anim.finR.rotation.set(0.14, -0.08, -0.08);
            }
          } else {
            anim.finL.rotation.set(0.14, 0.10, 0.04);
            anim.finR.rotation.set(0.14, -0.10, -0.04);
          }
        }
        if (anim.wristL && anim.wristR) {
          anim.wristL.rotation.x *= 0.85;
          anim.wristR.rotation.x *= 0.85;
        }
        if (anim.clamPivot) {
          anim.clamPivot.position.y = -0.155;
          anim.clamPivot.rotation.z *= 0.85;
        }
        if (anim.tailPivot && c._otterRejoining) {
          anim.tailPivot.rotation.x = Math.sin(elapsed * 16.0 + c.phase) * 0.58;
        }
      } else {
        if (anim.wristL) anim.wristL.rotation.x *= 0.85;
        if (anim.wristR) anim.wristR.rotation.x *= 0.85;
        if (anim.clamPivot) {
          anim.clamPivot.position.y = -0.155;
          anim.clamPivot.rotation.z *= 0.85;
        }
      }
    }

    // 5) 점박이물범 바나나 낮잠 뚜렷한 초승달 곡선 포즈
    if (c.speciesId === 'spottedseal' && state === 'seal_banana') {
      if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = 0.42;
      if (anim.tailTipBone) anim.tailTipBone.rotation.x = 0.38;
      if (anim.tailPivot) anim.tailPivot.rotation.x = 0.45;
      if (anim.finL && anim.finR) {
        anim.finL.rotation.z = 0.24;
        anim.finR.rotation.z = -0.24;
        anim.finL.rotation.x = 0.08;
        anim.finR.rotation.x = 0.08;
      }
    }

    // 6) 한국 수달 물속 나선 재주넘기: 네 발을 몸통 옆에 유선형으로 착 접기
    if (c.speciesId === 'koreanotter' && state === 'otter_barrel') {
      if (anim.finL && anim.finR) {
        anim.finL.rotation.set(-0.88, 0, 0.14);
        anim.finR.rotation.set(-0.88, 0, -0.14);
      }
      if (anim.hindLegL && anim.hindLegR) {
        anim.hindLegL.rotation.set(-0.82, 0, 0.10);
        anim.hindLegR.rotation.set(-0.82, 0, -0.10);
      }
    }

    // 7) 푸른바다거북 산호 쉼터 등껍질 긁기 낮잠 (양쪽 앞지느러미 교대 등긁기)
    if (c.speciesId === 'greenturtle' && state === 'turtle_scratch') {
      if (anim.finL && anim.finR) {
        const useLeft = ((c._wildPhaseT || 0) % 7.0) < 3.5;
        const scrub = Math.sin(elapsed * 6.2 + c.phase) * 0.24;
        if (useLeft) {
          anim.finL.rotation.set(-0.42 + scrub * 0.55, -0.25, 0.92 + scrub);
          anim.finR.rotation.set(0.08, 0, -0.14);
        } else {
          anim.finR.rotation.set(-0.42 + scrub * 0.55, 0.25, -0.92 - scrub);
          anim.finL.rotation.set(0.08, 0, 0.14);
        }
      }
    }

    // 8) 복섬·황복·가시복 2배 풍선 팽창, 4배속 프로펠러 가슴지느러미 & 가시 기립·수납
    if (anim.puffGroup || state === 'puffer_hover' || state === 'puffer_puff') {
      const u = Math.max(0, Math.min(1.08, Math.max(c._wildPuffAmount || 0, c._interactPuffAmount || 0)));
      this._syncPufferInflationAndSpines(c, anim, u);
      if (anim.finL && anim.finR && (state === 'puffer_puff' || state === 'puffer_hover')) {
        const flutterMult = state === 'puffer_puff' ? 4.0 : 2.8;
        const pWave = elapsed * (5.2 * flutterMult) + c.phase;
        const pFlap = Math.sin(pWave) * (state === 'puffer_puff' ? 0.44 : 0.30);
        anim.finL.rotation.z = pFlap;
        anim.finR.rotation.z = -pFlap;
        anim.finL.rotation.x = Math.cos(pWave) * 0.18;
        anim.finR.rotation.x = Math.cos(pWave) * 0.18;
      }
    }

    // 9) 심해 덤보문어: 귀 쫑긋 폭신한 물속 한 바퀴 공중제비 인사 (dumbo_somersault)
    if (c.speciesId === 'dumbooctopus' && state === 'dumbo_somersault') {
      const prog = Math.max(0, Math.min(1, (c._wildPhaseT || 0) / 2.0));
      const baseTilt = typeof c._dumboSomersaultBaseTilt === 'number' ? c._dumboSomersaultBaseTilt : 0.52;
      if (anim.swimTiltGroup) {
        anim.swimTiltGroup.rotation.x = baseTilt + (1.0 - Math.cos(prog * Math.PI)) * Math.PI;
      }
      if (anim.finL && anim.finR) {
        const joyWave = elapsed * 13.5 + c.phase;
        const flapZ = Math.sin(joyWave) * 0.54;
        const pitchX = Math.cos(joyWave) * 0.24;
        anim.finL.rotation.set(pitchX, 0.10, flapZ);
        anim.finR.rotation.set(pitchX, -0.10, -flapZ);
        if (anim.earTipL && anim.earTipR) {
          const tipFlap = Math.sin(joyWave - 0.85) * 0.46;
          anim.earTipL.rotation.set(0.10, 0, tipFlap);
          anim.earTipR.rotation.set(0.10, 0, -tipFlap);
        }
      }
    }

    // 10) 초롱아귀: 자기 초롱불 쳐다보며 고개 갸우뚱 & 등불 길 안내 (angler_curious_tilt)
    if (c.speciesId === 'angler' && anim.lurePivot) {
      if (state === 'angler_curious_tilt') {
        anim.lurePivot.rotation.z = Math.sin(elapsed * 3.6 + c.phase) * 0.34;
        anim.lurePivot.rotation.x = -0.08 + Math.cos(elapsed * 2.4 + c.phase) * 0.10;
      } else if (state === 'angler_lure') {
        anim.lurePivot.rotation.z = Math.sin(elapsed * 2.6 + c.phase) * 0.20;
        anim.lurePivot.rotation.x = -0.06 + Math.cos(elapsed * 1.9 + c.phase) * 0.08;
      }
    }

    // 11) 흡혈오징어: 유연한 3단 실크 파동 수영 유지 + 여덟 팔 끝 별빛 피아노 건반 순차 반짝임 (vampire_star_ripple)
    if (c.speciesId === 'vampiresquid') {
      if (state === 'vampire_star_ripple' && !((c._glowReplyT || 0) > 0)) {
        const cache = this._ensureCreatureGlowCache(c);
        if (cache) {
          const prog = Math.max(0, Math.min(1, (c._wildPhaseT || 0) / 2.0));
          const cursor = prog < 0.5
            ? (prog * 2.0 * 7.0)
            : ((1.0 - (prog - 0.5) * 2.0) * 7.0);
          for (let k = 0; k < 8; k++) {
            const distK = Math.abs(k - cursor);
            const kPulse = distK < 1.65
              ? Math.pow(Math.cos((distK / 1.65) * Math.PI * 0.5), 1.55)
              : 0;
            const mult = 1.0 + 1.4 * kPulse;
            const orb = cache.vampOrbs[k];
            const halo = cache.vampHalos[k];
            if (orb) orb.scale.setScalar((orb.userData.baseScale || 0.036) * mult);
            if (halo) halo.scale.setScalar((halo.userData.baseScale || 0.095) * mult);
          }
          c._vampRippleWasActive = true;
        }
      } else if (c._vampRippleWasActive && !((c._glowReplyT || 0) > 0)) {
        c._vampRippleWasActive = false;
        const cache = c._glowNodesCached;
        if (cache) {
          for (let k = 0; k < cache.vampOrbs.length; k++) {
            const n = cache.vampOrbs[k];
            if (n) n.scale.setScalar(n.userData.baseScale || 0.036);
          }
          for (let k = 0; k < cache.vampHalos.length; k++) {
            const n = cache.vampHalos[k];
            if (n) n.scale.setScalar(n.userData.baseScale || 0.095);
          }
        }
      }
    }

    // 12) 침몰선 선실 창문 대왕문어 앞다리 밀어내기 & 왕게 양 집게발 번쩍 방어!
    if (c.speciesId === 'octopus' && (state === 'ship_octo_shoo' || state === 'ship_octo_home') && Array.isArray(anim.octoArms)) {
      const isShoo = state === 'ship_octo_shoo';
      for (let k = 0; k < anim.octoArms.length; k++) {
        const oa = anim.octoArms[k];
        if (!oa || !oa.base || !oa.tip) continue;
        // 정면(+Z, 창밖 왕게 방향) 앞다리 2개(k === 3, 4)를 창밖으로 쭉 뻗어 살며시 밀어냄!
        if (isShoo && (k === 3 || k === 4)) {
          const pushWave = Math.sin(elapsed * 5.6 + (k === 3 ? 0 : 0.9));
          oa.base.rotation.set(-0.58 + pushWave * 0.15, oa.baseRotY * 0.48, 0);
          oa.tip.rotation.set(-0.34 + Math.cos(elapsed * 5.6 + k) * 0.24, Math.sin(elapsed * 4.2 + k) * 0.14, 0);
        } else {
          const cozyBreath = Math.sin(elapsed * 1.8 + k * 0.8) * 0.06;
          oa.base.rotation.set(0.32 + cozyBreath, oa.baseRotY, 0);
          oa.tip.rotation.set(0.24 + cozyBreath, 0, 0);
        }
      }
    }
    if (c.speciesId === 'redkingcrab' && anim.finL && anim.finR) {
      if (state === 'ship_crab_defend') {
        const defWave = Math.sin(elapsed * 10.5) * 0.14;
        anim.finL.rotation.set(-0.88 + defWave, 0.16, 0.36);
        anim.finR.rotation.set(-0.88 - defWave, -0.16, -0.36);
      } else if (state === 'ship_crab_approach') {
        const stepClaw = Math.sin(elapsed * 5.2) * 0.10;
        anim.finL.rotation.set(-0.22 + stepClaw, 0, 0.12);
        anim.finR.rotation.set(-0.22 - stepClaw, 0, -0.12);
      }
    }
  }

  // 여러 사람과 인사·온천 교류 시 물방울 고리가 합쳐져 하늘로 헤엄쳐 오르는 '합동 대왕 고래 물방울'!
  spawnGiantWhaleBubble(pos, headingY = 0) {
    const THREE = window.THREE;
    if (this.giantWhaleBubbles.length >= 6) return;

    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.85, pos.z);
    group.rotation.y = headingY;

    const bubbleMat = new THREE.MeshPhongMaterial({
      color: 0xa5f3fc,
      emissive: 0xffafcc,
      emissiveIntensity: 0.52,
      specular: 0xffffff,
      shininess: 130,
      transparent: true,
      opacity: 0.68,
      depthWrite: false
    });

    const body = new THREE.Mesh(this._geos.whaleBody, bubbleMat);
    body.scale.set(1.85, 1.85, 1.15);
    group.add(body);

    const innerGlow = new THREE.Mesh(this._geos.sphereLow, bubbleMat);
    innerGlow.scale.set(0.75, 0.65, 1.30);
    group.add(innerGlow);

    [-1, 1].forEach(dir => {
      const fin = new THREE.Mesh(this._geos.sweptPectoral, bubbleMat);
      fin.scale.set(dir * 1.45, 1.3, 1.25);
      fin.position.set(dir * 0.36, -0.18, 0.26);
      fin.rotation.z = -dir * 0.24;
      group.add(fin);
    });

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.0, -1.36);
    const flukes = new THREE.Mesh(this._geos.whaleFlukes, bubbleMat);
    flukes.scale.set(1.45, 1.3, 1.35);
    tailPivot.add(flukes);
    group.add(tailPivot);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const orb = new THREE.Mesh(this._geos.sphereLow, bubbleMat);
      orb.scale.setScalar(0.22 + (i % 2) * 0.12);
      orb.position.set(Math.cos(a) * 1.15, Math.sin(a * 2) * 0.35, Math.sin(a) * 1.32);
      group.add(orb);
    }

    this.scene.add(group);
    this.spawnHeartBubbles(pos, 10, true);
    this.giantWhaleBubbles.push({
      group,
      mat: bubbleMat,
      tailPivot,
      baseY: pos.y + 0.85,
      headingY,
      age: 0,
      maxLife: 5.6
    });
  }

  // 채팅 동작 5종('wave'·'heart'·'cheer'·'dance'·'cry') 전용 완전히 차별화된 3D 시각 이펙트 생성!
  spawnEmoteVFX(emoteType = 'wave', pos = { x: 0, y: 0, z: 0 }, headingY = 0, isMini = false) {
    const THREE = window.THREE;
    if (emoteType && typeof emoteType === 'object' && typeof pos === 'string') {
      const swappedPos = emoteType;
      emoteType = pos;
      pos = swappedPos;
    }
    if (!THREE || !this.scene || !pos) return null;
    if (this.emoteEffects.length >= 24) {
      const oldest = this.emoteEffects.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        oldest.mats.forEach(m => m && m.dispose && m.dispose());
      }
    }

    const kind = ['wave', 'heart', 'cheer', 'dance', 'cry'].includes(emoteType) ? emoteType : 'wave';
    const scaleMul = isMini ? 0.68 : 1.0;
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);
    group.scale.setScalar(scaleMul);
    this.scene.add(group);

    const mats = [];
    const items = [];
    const rings = [];
    const makePhongMat = (hex, emHex, op = 0.90) => {
      const m = new THREE.MeshPhongMaterial({
        color: hex,
        emissive: emHex || hex,
        emissiveIntensity: 0.42,
        specular: 0xffffff,
        shininess: 95,
        transparent: true,
        opacity: op,
        depthWrite: false
      });
      mats.push(m);
      return m;
    };
    const makeRing = (hex, yOff = 0.14, initScale = 0.6) => {
      const rm = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      mats.push(rm);
      const mesh = new THREE.Mesh(this._geos.emoteRingGeo || this._geos.torus, rm);
      mesh.position.set(0, yOff, 0);
      mesh.scale.setScalar(initScale);
      group.add(mesh);
      rings.push({ mesh, mat: rm, baseY: yOff, initScale });
    };

    let maxLife = 1.75;

    if (kind === 'wave') {
      // 1) 손인사(wave): 맑은 아쿠아·민트 2중 인사 물결 링 + 손끝 방향 청록 빛방울 부채살 상승!
      maxLife = 1.65;
      makeRing(0x64dfdf, 0.18, 0.65);
      makeRing(0xa8f9ff, 0.48, 0.42);
      const dropColors = [0x72efdd, 0x9bf6ff, 0xcaf0f8];
      for (let i = 0; i < 8; i++) {
        const dm = makePhongMat(dropColors[i % dropColors.length], 0x48cae4, 0.88);
        const drop = new THREE.Mesh(this._geos.sphereLow, dm);
        const sc = 0.13 + (i % 3) * 0.04;
        drop.scale.setScalar(sc);
        const spread = -0.65 + (i / 7) * 1.30;
        const dirA = headingY + spread;
        drop.position.set(Math.sin(dirA) * 0.42, 0.88 + (i % 2) * 0.18, Math.cos(dirA) * 0.42);
        group.add(drop);
        items.push({
          mesh: drop,
          mat: dm,
          vx: Math.sin(dirA) * (0.72 + (i % 3) * 0.18),
          vy: 0.95 + (i % 4) * 0.22,
          vz: Math.cos(dirA) * (0.72 + (i % 3) * 0.18),
          spin: 1.8,
          baseScale: sc,
          phase: i * 0.7
        });
      }
    } else if (kind === 'heart') {
      // 2) 하트(heart): 로즈핑크 오라 링 + 통통한 입체 3D 분홍·코랄 하트 9개가 전방 분수처럼 발사!
      maxLife = 1.95;
      makeRing(0xffafcc, 0.16, 0.72);
      const hColors = [0xff5d8f, 0xff8fab, 0xffb3c6];
      const count = isMini ? 5 : 9;
      for (let i = 0; i < count; i++) {
        const hm = makePhongMat(hColors[i % hColors.length], 0xff4d8d, 0.94);
        const hMesh = new THREE.Mesh(this._geos.emoteHeart3D || this._geos.sphereLow, hm);
        const sc = 0.58 + (i % 3) * 0.22;
        hMesh.scale.setScalar(sc);
        const fan = (i - (count - 1) * 0.5) * 0.24;
        const launchA = headingY + fan;
        hMesh.position.set(Math.sin(launchA) * 0.36, 0.92 + (i % 3) * 0.14, Math.cos(launchA) * 0.36);
        hMesh.rotation.y = launchA;
        group.add(hMesh);
        items.push({
          mesh: hMesh,
          mat: hm,
          vx: Math.sin(launchA) * (0.85 + (i % 3) * 0.28),
          vy: 1.05 + (i % 4) * 0.24,
          vz: Math.cos(launchA) * (0.85 + (i % 3) * 0.28),
          spin: (i % 2 === 0 ? 1 : -1) * 2.2,
          baseScale: sc,
          phase: i * 0.65
        });
      }
    } else if (kind === 'cheer') {
      // 3) 만세(cheer): 황금 빅토리 충격파 링 + 머리 위 12개 황금·파스텔 5각 입체 별 축포 폭죽!
      maxLife = 1.90;
      makeRing(0xffd166, 0.18, 0.78);
      makeRing(0xffe66d, 0.85, 0.45);
      const sColors = [0xffd166, 0xffe66d, 0x9bf6ff, 0xe0aaff];
      const count = isMini ? 7 : 12;
      for (let i = 0; i < count; i++) {
        const sm = makePhongMat(sColors[i % sColors.length], 0xffb703, 0.95);
        const sMesh = new THREE.Mesh(this._geos.emoteStar3D || this._geos.sphereLow, sm);
        const sc = 0.62 + (i % 3) * 0.20;
        sMesh.scale.setScalar(sc);
        const ang = (i / count) * Math.PI * 2;
        sMesh.position.set(Math.cos(ang) * 0.28, 1.32 + (i % 2) * 0.16, Math.sin(ang) * 0.28);
        group.add(sMesh);
        items.push({
          mesh: sMesh,
          mat: sm,
          vx: Math.cos(ang) * (1.25 + (i % 3) * 0.25),
          vy: 1.45 + (i % 3) * 0.35,
          vz: Math.sin(ang) * (1.25 + (i % 3) * 0.25),
          gravity: 2.3,
          spin: (i % 2 === 0 ? 1 : -1) * 4.5,
          baseScale: sc,
          phase: i * 0.5
        });
      }
    } else if (kind === 'dance') {
      // 4) 율동(dance): 발밑 네온파스텔 리듬 이퀄라이저 2중 링 + 캐릭터 둘레를 통통 돌며 춤추는 6개 입체 3D 음표(♪)!
      maxLife = 2.45;
      makeRing(0x72efdd, 0.12, 0.92);
      makeRing(0xc77dff, 0.24, 0.66);
      const nColors = [0x72efdd, 0xff8fab, 0xffd166, 0xc77dff];
      const count = isMini ? 4 : 6;
      for (let i = 0; i < count; i++) {
        const nm = makePhongMat(nColors[i % nColors.length], nColors[i % nColors.length], 0.94);
        const noteGrp = new THREE.Group();
        const head = new THREE.Mesh(this._geos.sphereLow, nm);
        head.scale.set(0.16, 0.12, 0.12);
        head.rotation.z = 0.35;
        noteGrp.add(head);
        const stem = new THREE.Mesh(this._geos.emoteNoteStem || this._geos.cyl, nm);
        stem.position.set(0.06, 0.12, 0);
        noteGrp.add(stem);
        const flag = new THREE.Mesh(this._geos.sphereLow, nm);
        flag.scale.set(0.11, 0.045, 0.04);
        flag.position.set(0.10, 0.21, 0);
        flag.rotation.z = -0.48;
        noteGrp.add(flag);

        const baseAng = (i / count) * Math.PI * 2;
        const rad = 0.88 + (i % 2) * 0.22;
        noteGrp.position.set(Math.cos(baseAng) * rad, 0.65 + (i % 3) * 0.22, Math.sin(baseAng) * rad);
        group.add(noteGrp);
        items.push({
          mesh: noteGrp,
          mat: nm,
          baseAng,
          rad,
          baseY: 0.65 + (i % 3) * 0.22,
          baseScale: 1.0,
          phase: i * 1.05
        });
      }
    } else if (kind === 'cry') {
      // 5) 울기(cry): 물섬의 손인사·하트·율동과 어울리는 파스텔 아쿠아·밀크블루·라벤더 눈물방울 8개가 볼 양옆에서 퐁퐁 피어올라 부드럽게 내려오는 감성 이펙트!
      maxLife = 1.85;
      const tearPalette = [0x7dd3fc, 0xbae6fd, 0xa5f3fc, 0xc4b5fd];
      const count = isMini ? 6 : 8;
      const rightX = Math.cos(headingY);
      const rightZ = -Math.sin(headingY);
      const fwdX = Math.sin(headingY);
      const fwdZ = Math.cos(headingY);
      for (let i = 0; i < count; i++) {
        const col = tearPalette[i % tearPalette.length];
        const tm = makePhongMat(col, col, 0.88);
        const drop = new THREE.Mesh(this._geos.sphereLow, tm);
        const sc = 0.085 + (i % 3) * 0.022;
        drop.scale.set(sc * 0.92, sc * 1.38, sc * 0.92);
        const sideSign = i % 2 === 0 ? 1 : -1;
        const pairIdx = Math.floor(i / 2);
        const lat = sideSign * (0.26 + pairIdx * 0.05);
        const fwd = 0.24 + (pairIdx % 2) * 0.06;
        drop.position.set(
          rightX * lat + fwdX * fwd,
          0.96 + (pairIdx % 2) * 0.08,
          rightZ * lat + fwdZ * fwd
        );
        drop.rotation.z = -sideSign * 0.28;
        group.add(drop);
        items.push({
          mesh: drop,
          mat: tm,
          vx: rightX * sideSign * (0.48 + pairIdx * 0.12) + fwdX * 0.18,
          vy: 0.82 + (pairIdx % 3) * 0.18,
          vz: rightZ * sideSign * (0.48 + pairIdx * 0.12) + fwdZ * 0.18,
          gravity: 2.1,
          spin: 0,
          baseScale: sc,
          phase: i * 0.55
        });
      }
    }

    const fxRecord = { kind, group, mats, items, rings, age: 0, maxLife };
    this.emoteEffects.push(fxRecord);
    return fxRecord;
  }

  // =========================================================================
  // [실제 스파클라 레퍼런스 기반 3단 불꽃 파티클 시스템]
  // ① 눈부신 백열 코어(#ffffff -> #fff3c4)
  // ② 바늘처럼 가늘고 긴 금빛 직선 광선(Primary Needle Streaks: 0.15m ~ 0.65m)
  // ③ 직선 광선 끝단에서 6~8갈래로 파바박 터지는 별꽃(Starburst Pop: ✦/✳ 솔잎·성게 모양 2차 파열)
  // (셰이더 재컴파일 방지를 위해 PointLight는 절대 사용하지 않고 AdditiveBlending + depthWrite: false 사용)
  // =========================================================================
  _ensureSparklerVisualShared() {
    if (this._sparklerShared) return this._sparklerShared;
    const THREE = window.THREE;

    // 1) 직선 바늘 광선(Streak) 전용 64x256 그라데이션 텍스처 (#ffffff -> #fff3c4 -> #ffd166 -> #ff9f1c)
    const stCvs = document.createElement('canvas');
    stCvs.width = 64;
    stCvs.height = 256;
    const sCtx = stCvs.getContext('2d');
    for (let y = 0; y < 256; y++) {
      const v = y / 255; // v=0: 막대 쪽 뿌리, v=1: 뻗어나가는 바늘 끝단
      const env = Math.sin(Math.pow(v, 0.65) * Math.PI);
      const halfW = Math.max(1.2, 18 * (1 - v * 0.55) * env);
      const g = sCtx.createLinearGradient(32 - halfW, y, 32 + halfW, y);
      let coreCol = 'rgba(255, 255, 255, 0.98)';
      let midCol = 'rgba(255, 243, 196, 0.85)';
      let edgeCol = 'rgba(255, 159, 28, 0.0)';
      if (v > 0.72) {
        coreCol = 'rgba(255, 243, 196, 0.95)';
        midCol = 'rgba(255, 209, 102, 0.80)';
      } else if (v < 0.18) {
        coreCol = `rgba(255, 255, 255, ${(v / 0.18).toFixed(2)})`;
        midCol = `rgba(255, 209, 102, ${(v / 0.18 * 0.75).toFixed(2)})`;
      }
      g.addColorStop(0.0, edgeCol);
      g.addColorStop(0.32, midCol);
      g.addColorStop(0.50, coreCol);
      g.addColorStop(0.68, midCol);
      g.addColorStop(1.0, edgeCol);
      sCtx.fillStyle = g;
      sCtx.fillRect(32 - halfW, y, halfW * 2, 1.5);
    }
    const streakTex = new THREE.CanvasTexture(stCvs);

    // 2) 직선 광선 끝단에서 톡 터지는 6~8갈래 별꽃(Starburst Pop: ✦/✳ 솔잎·성게 모양) 텍스처 3종
    const buildStarburstTex = (mainSpikes, seedOffset) => {
      const bCvs = document.createElement('canvas');
      bCvs.width = 256;
      bCvs.height = 256;
      const bCtx = bCvs.getContext('2d');
      const cx = 128;
      const cy = 128;

      // 은은한 앰버-골드 배경 후광
      const glow = bCtx.createRadialGradient(cx, cy, 1, cx, cy, 58);
      glow.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      glow.addColorStop(0.18, 'rgba(255, 243, 196, 0.85)');
      glow.addColorStop(0.45, 'rgba(255, 209, 102, 0.28)');
      glow.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
      bCtx.fillStyle = glow;
      bCtx.fillRect(0, 0, 256, 256);

      // 솔잎·성게처럼 뾰족하게 뻗은 12~16갈래의 보조 잔가지 침
      const subSpikes = mainSpikes * 2;
      for (let i = 0; i < subSpikes; i++) {
        const ang = (i / subSpikes) * Math.PI * 2 + seedOffset + Math.sin(i * 2.7) * 0.14;
        const len = 36 + ((i * 19) % 38);
        bCtx.save();
        bCtx.translate(cx, cy);
        bCtx.rotate(ang);
        const sg = bCtx.createLinearGradient(0, 0, len, 0);
        sg.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
        sg.addColorStop(0.35, 'rgba(255, 209, 102, 0.82)');
        sg.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
        bCtx.fillStyle = sg;
        bCtx.beginPath();
        bCtx.moveTo(0, -1.1);
        bCtx.lineTo(len, 0);
        bCtx.lineTo(0, 1.1);
        bCtx.closePath();
        bCtx.fill();
        bCtx.restore();
      }

      // 핵심 6~8갈래 길고 날카로운 별꽃 바늘 광선
      for (let i = 0; i < mainSpikes; i++) {
        const ang = (i / mainSpikes) * Math.PI * 2 + seedOffset * 0.5 + ((i % 2 === 0) ? 0.06 : -0.05);
        const len = (i % 2 === 0) ? 120 : 88 + (i % 3) * 12;
        const w = (i % 2 === 0) ? 2.6 : 1.9;
        bCtx.save();
        bCtx.translate(cx, cy);
        bCtx.rotate(ang);
        const mg = bCtx.createLinearGradient(0, 0, len, 0);
        mg.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        mg.addColorStop(0.24, 'rgba(255, 243, 196, 0.96)');
        mg.addColorStop(0.65, 'rgba(255, 209, 102, 0.82)');
        mg.addColorStop(0.90, 'rgba(255, 159, 28, 0.45)');
        mg.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
        bCtx.fillStyle = mg;
        bCtx.beginPath();
        bCtx.moveTo(0, -w);
        bCtx.lineTo(len, 0);
        bCtx.lineTo(0, w);
        bCtx.closePath();
        bCtx.fill();
        bCtx.restore();
      }

      // 중심 백열 점 (#ffffff)
      const cDot = bCtx.createRadialGradient(cx, cy, 0, cx, cy, 14);
      cDot.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      cDot.addColorStop(0.6, 'rgba(255, 248, 220, 0.95)');
      cDot.addColorStop(1.0, 'rgba(255, 209, 102, 0.0)');
      bCtx.fillStyle = cDot;
      bCtx.beginPath();
      bCtx.arc(cx, cy, 14, 0, Math.PI * 2);
      bCtx.fill();

      return new THREE.CanvasTexture(bCvs);
    };

    // 직선 광선용 2축 직교 리본 지오메트리 (y=0이 시작점, y=1이 바늘 끝단)
    const buildCrossedRibbonGeo = () => {
      const g1 = new THREE.PlaneGeometry(0.028, 1.0);
      g1.translate(0, 0.5, 0);
      const g2 = new THREE.PlaneGeometry(0.028, 1.0);
      g2.rotateY(Math.PI * 0.5);
      g2.translate(0, 0.5, 0);
      const pos1 = g1.attributes.position.array;
      const pos2 = g2.attributes.position.array;
      const uv1 = g1.attributes.uv.array;
      const uv2 = g2.attributes.uv.array;
      const idx1 = g1.index.array;
      const idx2 = g2.index.array;

      const merged = new THREE.BufferGeometry();
      const positions = new Float32Array(pos1.length + pos2.length);
      positions.set(pos1, 0);
      positions.set(pos2, pos1.length);
      const uvs = new Float32Array(uv1.length + uv2.length);
      uvs.set(uv1, 0);
      uvs.set(uv2, uv1.length);
      const vOffset = pos1.length / 3;
      const indices = new Uint16Array(idx1.length + idx2.length);
      indices.set(idx1, 0);
      for (let i = 0; i < idx2.length; i++) indices[idx1.length + i] = idx2[i] + vOffset;

      merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      merged.setIndex(new THREE.BufferAttribute(indices, 1));
      return merged;
    };

    // 끝단 별꽃(Starburst Pop)용 2축 교차 평면 지오메트리
    const buildCrossedStarGeo = () => {
      const p1 = new THREE.PlaneGeometry(1.0, 1.0);
      const p2 = new THREE.PlaneGeometry(1.0, 1.0);
      p2.rotateY(Math.PI * 0.42);
      p2.rotateX(0.32);
      const pos1 = p1.attributes.position.array;
      const pos2 = p2.attributes.position.array;
      const uv1 = p1.attributes.uv.array;
      const uv2 = p2.attributes.uv.array;
      const idx1 = p1.index.array;
      const idx2 = p2.index.array;

      const merged = new THREE.BufferGeometry();
      const positions = new Float32Array(pos1.length + pos2.length);
      positions.set(pos1, 0);
      positions.set(pos2, pos1.length);
      const uvs = new Float32Array(uv1.length + uv2.length);
      uvs.set(uv1, 0);
      uvs.set(uv2, uv1.length);
      const vOffset = pos1.length / 3;
      const indices = new Uint16Array(idx1.length + idx2.length);
      indices.set(idx1, 0);
      for (let i = 0; i < idx2.length; i++) indices[idx1.length + i] = idx2[i] + vOffset;

      merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      merged.setIndex(new THREE.BufferAttribute(indices, 1));
      return merged;
    };

    const streakTints = [0xffffff, 0xfff3c4, 0xffd166, 0xff9f1c];
    const starTexs = [
      buildStarburstTex(6, 0.12),
      buildStarburstTex(7, 0.48),
      buildStarburstTex(8, 0.85)
    ];

    this._sparklerShared = {
      upVec: new THREE.Vector3(0, 1, 0),
      tmpDir: new THREE.Vector3(),
      streakGeo: buildCrossedRibbonGeo(),
      starGeo: buildCrossedStarGeo(),
      streakMats: streakTints.map((col) => new THREE.MeshBasicMaterial({
        map: streakTex,
        color: col,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })),
      starMats: starTexs.map((tex) => new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xfff8e1,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }))
    };
    return this._sparklerShared;
  }

  _acquireSparklerMesh(kind, geo, mat) {
    const THREE = window.THREE;
    const pool = kind === 'starburst'
      ? (this._sparklerStarPool || (this._sparklerStarPool = []))
      : (this._sparklerStreakPool || (this._sparklerStreakPool = []));
    let mesh = pool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(geo, mat);
    } else {
      mesh.material = mat;
      mesh.visible = true;
    }
    return mesh;
  }

  // 광선 끝단에서 6~8갈래 별꽃(✦/✳)이 파바박! 터지는 2차 스파크 생성
  _spawnSparklerStarburstPop(x, y, z, parentDirX = 0, parentDirY = 0, parentDirZ = 0) {
    if (!this.scene || this.sparklerParticles.length >= 240) return;
    const sh = this._ensureSparklerVisualShared();
    const mat = sh.starMats[(Math.random() * sh.starMats.length) | 0];
    const mesh = this._acquireSparklerMesh('starburst', sh.starGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const maxScale = 0.16 + Math.random() * 0.18;
    mesh.scale.setScalar(maxScale * 0.35);
    this.scene.add(mesh);

    this.sparklerParticles.push({
      kind: 'starburst',
      mesh,
      vx: parentDirX * 0.25,
      vy: parentDirY * 0.25 - 0.15,
      vz: parentDirZ * 0.25,
      gravity: 1.4,
      age: 0,
      maxLife: 0.08 + Math.random() * 0.065,
      baseScale: maxScale,
      spinZ: (Math.random() - 0.5) * 8.0
    });

    // 별꽃이 터질 때 끝단에서 꺾여 튀어나가는 2~3가닥의 잔가지 마이크로 침(Micro-Needle) 연출
    const splinterCount = 1 + ((Math.random() * 2) | 0);
    for (let s = 0; s < splinterCount; s++) {
      if (this.sparklerParticles.length >= 240) break;
      const sMat = sh.streakMats[2 + ((Math.random() * 2) | 0)]; // #ffd166 또는 #ff9f1c
      const sMesh = this._acquireSparklerMesh('streak', sh.streakGeo, sMat);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const dx = Math.cos(theta) * Math.cos(phi);
      const dy = Math.sin(phi);
      const dz = Math.sin(theta) * Math.cos(phi);
      sh.tmpDir.set(dx, dy, dz).normalize();
      sMesh.position.set(x, y, z);
      sMesh.quaternion.setFromUnitVectors(sh.upVec, sh.tmpDir);
      const sLen = 0.065 + Math.random() * 0.095;
      sMesh.scale.set(0.65, sLen * 0.5, 0.65);
      this.scene.add(sMesh);

      this.sparklerParticles.push({
        kind: 'streak',
        mesh: sMesh,
        startX: x,
        startY: y,
        startZ: z,
        dirX: sh.tmpDir.x,
        dirY: sh.tmpDir.y,
        dirZ: sh.tmpDir.z,
        targetLen: sLen,
        widthScale: 0.65,
        speed: 0.55 + Math.random() * 0.45,
        gravity: 1.8,
        age: 0,
        maxLife: 0.055 + Math.random() * 0.045,
        willPopStarburst: false,
        poppedStarburst: true
      });
    }
  }

  emitSparklerSparks(worldPos, dt = 0.016, burstCount = 0) {
    if (!worldPos || !this.scene) return;
    const sh = this._ensureSparklerVisualShared();

    let spawnCount = burstCount > 0 ? burstCount : 0;
    if (dt > 0) {
      this._sparklerEmitAccum = (this._sparklerEmitAccum || 0) + dt * 52.0;
      const whole = Math.floor(this._sparklerEmitAccum);
      if (whole > 0) {
        this._sparklerEmitAccum -= whole;
        spawnCount += Math.min(7, whole);
      }
    }
    if (spawnCount <= 0) return;

    for (let i = 0; i < spawnCount; i++) {
      if (this.sparklerParticles.length >= 230) break;

      // 방사형 3D 방향 벡터 계산
      const theta = Math.random() * Math.PI * 2;
      const uRand = Math.random() * 2 - 1;
      const rHoriz = Math.sqrt(Math.max(0, 1 - uRand * uRand));
      const dx = Math.cos(theta) * rHoriz;
      const dy = uRand * 0.92 + 0.08;
      const dz = Math.sin(theta) * rHoriz;
      sh.tmpDir.set(dx, dy, dz).normalize();

      // 레퍼런스 사진처럼 짧은 침(0.15~0.28m), 중간 침(0.30~0.45m), 아주 긴 침(0.48~0.66m) 불규칙 혼합
      const lenRoll = Math.random();
      let targetLen;
      if (lenRoll < 0.44) {
        targetLen = 0.15 + Math.random() * 0.13;
      } else if (lenRoll < 0.82) {
        targetLen = 0.29 + Math.random() * 0.16;
      } else {
        targetLen = 0.46 + Math.random() * 0.20;
      }

      const matIdx = lenRoll > 0.75 ? 0 : ((Math.random() * sh.streakMats.length) | 0);
      const mat = sh.streakMats[matIdx];
      const mesh = this._acquireSparklerMesh('streak', sh.streakGeo, mat);

      const jx = worldPos.x + (Math.random() - 0.5) * 0.016;
      const jy = worldPos.y + (Math.random() - 0.5) * 0.016;
      const jz = worldPos.z + (Math.random() - 0.5) * 0.016;
      mesh.position.set(jx, jy, jz);
      mesh.quaternion.setFromUnitVectors(sh.upVec, sh.tmpDir);

      const widthScale = targetLen > 0.42 ? 1.15 : 0.88;
      mesh.scale.set(widthScale, targetLen * 0.35, widthScale);
      this.scene.add(mesh);

      this.sparklerParticles.push({
        kind: 'streak',
        mesh,
        startX: jx,
        startY: jy,
        startZ: jz,
        dirX: sh.tmpDir.x,
        dirY: sh.tmpDir.y,
        dirZ: sh.tmpDir.z,
        targetLen,
        widthScale,
        speed: 1.1 + Math.random() * 1.4,
        gravity: 1.6 + Math.random() * 0.8,
        age: 0,
        maxLife: 0.065 + Math.random() * 0.075,
        willPopStarburst: Math.random() < 0.78,
        poppedStarburst: false
      });
    }
  }

  getSanctuaryBuddySpecs() {
    return [];
  }

  // 내 해변 아지트('my_sanctuary')에는 단짝 바다 생물을 표시하지 않고 온전히 나만의 해변 꾸미기 공간으로 유지
  syncSanctuaryVisitors() {
    const grp = this.realmCreatureGroups && this.realmCreatureGroups.my_sanctuary;
    if (grp) {
      const prevList = this.realmCreatures.my_sanctuary || [];
      for (let i = 0; i < prevList.length; i++) {
        if (prevList[i] && prevList[i].root) {
          grp.remove(prevList[i].root);
        }
      }
    }
    this.realmCreatures.my_sanctuary = [];
    this._sanctuaryVisitorKey = '';
    return [];
  }

  _lerpAngleY(current, target, rate) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * rate;
  }

  _getCachedGroundY(c, x, z) {
    const dx = x - (c._gx || 0);
    const dz = z - (c._gz || 0);
    if (typeof c._cachedGY !== 'number' || dx * dx + dz * dz > 0.64) {
      c._gx = x;
      c._gz = z;
      c._cachedGY = (c && c.spaceId === 'sea_of_light' && this.world && typeof this.world._getRealmGroundHeight === 'function')
        ? this.world._getRealmGroundHeight('sea_of_light', x, z)
        : this.world.getGroundHeight(x, z);
    }
    return c._cachedGY;
  }

  applyCameraCulling(camera, isUnderwater, playerPos, swimPartner = null) {
    const THREE = window.THREE;
    if (!camera || !THREE) return;
    if (!this._cullFrustum) {
      this._cullFrustum = new THREE.Frustum();
      this._cullProjScreenMat = new THREE.Matrix4();
      this._cullSphere = new THREE.Sphere();
    }
    camera.updateMatrixWorld();
    this._cullProjScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._cullFrustum.setFromProjectionMatrix(this._cullProjScreenMat);

    const frustum = this._cullFrustum;
    const sphere = this._cullSphere;
    const camX = camera.position.x;
    const camZ = camera.position.z;
    const px = playerPos ? playerPos.x : camX;
    const pz = playerPos ? playerPos.z : camZ;
    const inPublicAboveWater = !isUnderwater && this.activeSpace === 'public';

    const activeList = this.activeSpace === 'public'
      ? this.creatures
      : (this.realmCreatures[this.activeSpace] || []);

    let newlyRevealed = 0;
    const maxRevealPerFrame = 8;

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (!c || !c.root) continue;
      const wasVisible = (typeof c._wasCulledVisible === 'boolean') ? c._wasCulledVisible : Boolean(c.root.visible);
      if (!c._simActive) {
        c.root.visible = false;
        c._wasCulledVisible = false;
        continue;
      }

      const sc = c.effectiveScale || (c.spec && c.spec.sizeScale) || 1.0;
      const pos = c.root.position;
      const isSpecial = (this.buddyCreature === c)
        || (swimPartner === c)
        || Boolean(c._hasSwumWithPlayer);

      if (this.activeSpace === 'public' && !isSpecial) {
        const dxP = pos.x - px;
        const dzP = pos.z - pz;
        const distSqP = dxP * dxP + dzP * dzP;
        const shape = c.spec && c.spec.shape;
        if (inPublicAboveWater) {
          if (shape === 'penguin' || shape === 'seabird') {
            if (distSqP > 85 * 85) {
              c.root.visible = false;
              c._wasCulledVisible = false;
              continue;
            }
          } else if (c.isCetacean || sc >= 1.75) {
            if (pos.y < -9.0 || distSqP > 82 * 82) {
              c.root.visible = false;
              c._wasCulledVisible = false;
              continue;
            }
          } else {
            if (pos.y < -4.5 || distSqP > 44 * 44) {
              c.root.visible = false;
              c._wasCulledVisible = false;
              continue;
            }
          }
        } else {
          const isDeepOrPelagic = c.depthZone === 'deep' || c.depthZone === 'pelagic';
          const maxD = c.isStaticCoral
            ? 56
            : ((c.isCetacean || sc >= 1.55 || shape === 'manta' || c.speciesId === 'spottedeagle')
                ? 92
                : (isDeepOrPelagic ? 64 : 52));
          if (distSqP > maxD * maxD) {
            c.root.visible = false;
            c._wasCulledVisible = false;
            continue;
          }
        }
      }

      sphere.center.copy(pos);
      sphere.radius = Math.max(2.6, sc * 3.2);
      let nextVis = frustum.intersectsSphere(sphere);
      if (nextVis && !wasVisible && this.buddyCreature !== c && swimPartner !== c) {
        if (newlyRevealed >= maxRevealPerFrame) {
          nextVis = false;
        } else {
          newlyRevealed++;
        }
      }
      c.root.visible = nextVis;
      c._wasCulledVisible = nextVis;
    }
  }

  _isCoastalWildShowcaseSpecies(spec) {
    if (!spec || !spec.id) return false;
    if (!this._coastalWildShowcaseSet) {
      this._coastalWildShowcaseSet = new Set([
        'seaotter', 'spottedseal', 'koreanotter',
        'beluga', 'finlessporpoise', 'indo_dolphin', 'pink_sakura_dolphin',
        'greenturtle', 'clownfish', 'pearl_clownfish',
        'puffer', 'koreanbullhead', 'porcupinefish'
      ]);
    }
    return this._coastalWildShowcaseSet.has(spec.id);
  }

  _isPelagicOrDeepSpecies(spec, rawScale = 1.0, effectiveScale = 1.0) {
    if (!spec || spec.isStaticCoral || spec.shape === 'penguin' || spec.shape === 'seabird' || this._isCoastalWildShowcaseSpecies(spec)) {
      return false;
    }
    const sh = spec.shape || '';
    const pelagicShapes = new Set([
      'turtle', 'seal', 'sealion', 'manta', 'ray',
      'shark', 'hammerhead', 'thresher', 'sawshark', 'whaleshark',
      'sunfish', 'dolphin', 'porpoise', 'orca', 'whale', 'humpback', 'spermwhale',
      'coelacanth', 'sturgeon'
    ]);
    if (pelagicShapes.has(sh)) return true;
    return (rawScale >= 1.05 || effectiveScale >= 1.15);
  }

  _isDeepGiantSpecies(spec, rawScale = 1.0, effectiveScale = 1.0) {
    if (!spec || spec.isStaticCoral || spec.shape === 'penguin' || this._isCoastalWildShowcaseSpecies(spec)) return false;
    const sh = spec.shape || '';
    const sid = spec.id || '';
    const giantShapes = new Set([
      'whale', 'humpback', 'spermwhale', 'orca', 'whaleshark',
      'sunfish', 'coelacanth', 'hammerhead', 'thresher'
    ]);
    if (giantShapes.has(sh)) return true;
    if (sid === 'leatherback' || sid === 'greatwhite' || sid === 'giantmanta' || sid === 'auroramanta') return true;
    if ((sh === 'shark' || sh === 'manta' || sh === 'turtle') && (rawScale >= 1.75 || effectiveScale >= 1.85)) return true;
    return (rawScale >= 2.1 || effectiveScale >= 2.2);
  }

  _syncDetachedSchoolMemberState(c) {
    if (!c || !c.root) return;
    c._hasSwumWithPlayer = true;
    c._wasDisplaced = false;
    c._buddyFollowYaw = c.root.rotation.y;
    c._travelYaw = c.root.rotation.y;
    c.baseDepth = c.root.position.y;
    c._swimStartDepth = c.root.position.y;
    if (c._inAbyssRealm) {
      if (typeof this._pickNextAbyssWaypoint === 'function') {
        this._pickNextAbyssWaypoint(c);
      }
      return;
    }
    if (c.spec && c.spec.shape !== 'penguin') {
      c.centerOffset = null;
      c.burrowAnchor = null;
      c.kelpClusterAnchor = null;
      c.coralClusterAnchor = null;
      c.restAnchor = null;
    }
    const ox = c.centerOffset ? c.centerOffset.x : 0;
    const oz = c.centerOffset ? c.centerOffset.z : 0;
    const rx = c.root.position.x - ox;
    const rz = c.root.position.z - oz;
    const rCur = Math.hypot(rx, rz);
    if (rCur > 0.5) {
      const curAng = Math.atan2(rz, rx);
      const fwdX = Math.sin(c.root.rotation.y);
      const fwdZ = Math.cos(c.root.rotation.y);
      const tanPosX = -Math.sin(curAng);
      const tanPosZ = Math.cos(curAng);
      c.dir = (fwdX * tanPosX + fwdZ * tanPosZ) >= 0 ? 1 : -1;
      c.angle = curAng;
      c.baseAngle = curAng;
      c.orbitR = c.centerOffset ? Math.max(4.5, rCur) : Math.max(22.5, Math.min(148.0, rCur));
      c._needsOrbitSyncFromPos = true;
      c._needsAngleOffsetSync = true;
      c._postSwimSmoothTimer = 2.5;
      c._posSyncedOnce = true;
      c._syncBaseDepthFromCurrentY = true;
    }
  }

  update(dt, elapsed, playerState) {
    this._frameStamp = ((this._frameStamp || 0) + 1) | 0;
    if (window.Game && window.Game._bioSwimTimeUniform) {
      window.Game._bioSwimTimeUniform.value = (window.Game._bioSwimTimeUniform.value + Math.min(0.1, dt)) % 10000.0;
    }
    const px = playerState && playerState.pos ? playerState.pos.x : 0;
    const py = playerState && playerState.pos ? playerState.pos.y : 0;
    const pz = playerState && playerState.pos ? playerState.pos.z : 0;
    if (playerState && playerState.camera && playerState.camera.position) {
      this._lastObserverPos = playerState.camera.position;
    } else if (playerState && playerState.pos) {
      this._lastObserverPos = playerState.pos;
    }
    const pRotY = playerState ? playerState.rotY || 0 : 0;
    const pUnderwater = Boolean(playerState && playerState.isUnderwater);
    const pSpeed = playerState && typeof playerState.speed === 'number' ? playerState.speed : 0;
    const inInteractiveOcean = this.activeSpace === 'public' || this.activeSpace === 'sea_of_light';
    const swimTogetherCreature = (inInteractiveOcean && playerState && playerState.swimTogetherCreature)
      ? playerState.swimTogetherCreature
      : null;

    const activeList = this.activeSpace === 'public'
      ? this.creatures
      : (this.realmCreatures[this.activeSpace] || []);

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (c && c.root) {
        c._wasCulledVisible = Boolean(c.root.visible);
        if (typeof c._simActive === 'boolean') {
          c.root.visible = c._simActive;
        }
      }
    }

    const avoidDecay = Math.max(0, 1 - dt * 1.55);
    this._lastCamPos = (playerState && playerState.camera && playerState.camera.position)
      ? playerState.camera.position
      : null;

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (this.activeSpace === 'my_sanctuary' && c._sanctuaryEnabled === false) {
        c.root.visible = false;
        continue;
      }

      const isBuddy = inInteractiveOcean && (c.spaceId || 'public') === this.activeSpace && !c.isStaticCoral && !c.isAmbientRealmCreature && this.buddyCreature === c;
      const isSwimmingTogether = inInteractiveOcean && !c.isStaticCoral && !c.isAmbientRealmCreature && swimTogetherCreature === c;
      const isSchoolWithSwimPartner = Boolean(
        inInteractiveOcean &&
        !c.isStaticCoral &&
        !c.isAmbientRealmCreature &&
        swimTogetherCreature &&
        (
          swimTogetherCreature === c ||
          swimTogetherCreature.schoolLeader === c ||
          (c.schoolLeader && (c.schoolLeader === swimTogetherCreature || c.schoolLeader === swimTogetherCreature.schoolLeader))
        )
      );
      const isPenguin = c.spec.shape === 'penguin';
      let curSpeedMult = 1.0;

      if (c._avoidX || c._avoidY || c._avoidZ) {
        c._avoidX *= avoidDecay;
        c._avoidY *= avoidDecay;
        c._avoidZ *= avoidDecay;
        if (Math.abs(c._avoidX) < 0.001) c._avoidX = 0;
        if (Math.abs(c._avoidY) < 0.001) c._avoidY = 0;
        if (Math.abs(c._avoidZ) < 0.001) c._avoidZ = 0;
      }

      // 0) 바닷속 정착 산호(isStaticCoral): 따라다니지 않고 제자리 해저 바위에 피어나 물결에 살랑임!
      if (c.isStaticCoral) {
        c.aiBehavior = 'coral';
        const dx = c.root.position.x - px;
        const dz = c.root.position.z - pz;
        const distSq = dx * dx + dz * dz;
        if (distSq > 56 * 56) {
          c.root.visible = false;
          continue;
        }
        c.root.visible = true;
        if (distSq > 32 * 32 && c.excitedTimer <= 0) continue;

        const swayP = c.anim.tailPivot || c.root;
        swayP.rotation.z = Math.sin(elapsed * 1.45 + c.phase) * 0.085;
        swayP.rotation.x = Math.cos(elapsed * 1.15 + c.phase) * 0.065;
        if (c.excitedTimer > 0) {
          c.excitedTimer -= dt;
          const pop = 1 + Math.sin((1.5 - c.excitedTimer) * 12.0) * 0.10 * Math.max(0, c.excitedTimer / 1.5);
          const baseS = c.effectiveScale || c.spec.sizeScale || 1.0;
          c.root.scale.set(baseS * pop, baseS / Math.sqrt(pop), baseS * pop);
        }
        continue;
      }

      if (
        this.activeSpace === 'public' &&
        c._wasCulledVisible === false &&
        !isBuddy &&
        !isSwimmingTogether &&
        !isSchoolWithSwimPartner &&
        !c._isRiddenByLocalPlayer &&
        (!playerState || (playerState.followingCreature !== c && playerState.observingCreature !== c)) &&
        !c.penguinOnIce &&
        !c._climbOntoIceRequest &&
        c.excitedTimer <= 0
      ) {
        const dxFar = c.root.position.x - px;
        const dzFar = c.root.position.z - pz;
        if (dxFar * dxFar + dzFar * dzFar > 32 * 32) {
          const isLeader = Boolean(c.isSchoolLeader);
          if (isLeader ? ((this._frameStamp + i) & 1) !== 0 : ((this._frameStamp + i) & 3) !== 0) {
            continue;
          }
        }
      }

      // 동반 유영 및 등에 타고 유영할 때 연속 하트 방출 제거

      if (isSwimmingTogether) {
        c._hasSwumWithPlayer = true;
        c._postSwimHoldElapsed = elapsed + 8.5;
        c._postSwimSeaUntil = elapsed + 28.0;
        c._buddyFollowYaw = c.root.rotation.y;
      } else if (!c._climbOntoIceRequest) {
        c._climbStarted = false;
      }

      if (isSwimmingTogether && c._isRiddenByLocalPlayer) {
        // [개발계 선적용] 로컬 다이버가 직접 탑승 조종 중일 때는 자율 궤도 위치 덮어쓰기를 건너뛰고 main.js의 위치·회전을 유지한 채 유영 애니메이션으로 직행!
        c.aiBehavior = 'swimming_together';
        c._wildState = null;
        c._wildRollOverride = null;
        c.penguinOnIce = false;
        c._penguinAirborne = false;
        c.root.visible = true;
        curSpeedMult = c._rideSpeedMult || 1.12;
        c._curSpeedMult = curSpeedMult;
        const ox = c.centerOffset ? c.centerOffset.x : 0;
        const oz = c.centerOffset ? c.centerOffset.z : 0;
        const rx = c.root.position.x - ox;
        const rz = c.root.position.z - oz;
        const rCur = Math.hypot(rx, rz);
        if (rCur > 1.0) {
          c.angle = Math.atan2(rz, rx);
          if (!c.centerOffset) {
            c.orbitR = c._inAbyssRealm
              ? Math.max(4.0, Math.min(34.0, rCur))
              : Math.max(26.8, Math.min(82.0, rCur));
          }
          c._needsOrbitSyncFromPos = true;
          c._needsAngleOffsetSync = true;
        }
      } else if (isBuddy && !isSwimmingTogether && playerState && playerState.pos) {
        c.aiBehavior = 'buddy';
        c._wildState = null;
        c._wildRollOverride = null;
        c._wasDisplaced = true;
        c._penguinAirborne = false;
        c.root.visible = true;
        const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;
        const isAbyssBuddy = this.activeSpace === 'sea_of_light';
        const buddySideDist = isAbyssBuddy
          ? Math.min(2.6, Math.max(1.8, 1.55 + sizeScale * 0.45))
          : Math.max(1.48, 1.15 + sizeScale * 0.68);
        const buddyBackOff = isAbyssBuddy ? 0.72 : 0.58;
        const minSafeR = Math.max(25.5, 22.8 + sizeScale * 1.75);
        const pWaterState = playerState.waterState || (playerState.isUnderwater ? 'underwater' : 'land');
        const playerGroundY = this.world.getGroundHeight(px, pz);
        const ice = this.world && this.world.iceberg;
        const onIceberg = Boolean(this.activeSpace === 'public' && pWaterState === 'land' && ice && this.world.isOnIceberg && this.world.isOnIceberg(px, pz));
        const canFollowInSea = Boolean(pWaterState !== 'land' && (isAbyssBuddy || playerGroundY < -0.25));

        if (canFollowInSea) {
          c.penguinOnIce = false;
          if (typeof c._buddyFollowYaw !== 'number') c._buddyFollowYaw = pRotY;
          const yawFollowRate = Math.min(1, dt * (pSpeed > 0.22 ? 4.2 : 1.05));
          c._buddyFollowYaw = this._lerpAngleY(c._buddyFollowYaw, pRotY, yawFollowRate);
          const refYaw = c._buddyFollowYaw;

          let sideX = px + Math.cos(refYaw) * buddySideDist - Math.sin(refYaw) * buddyBackOff;
          let sideZ = pz - Math.sin(refYaw) * buddySideDist - Math.cos(refYaw) * buddyBackOff;
          let gY = (isAbyssBuddy && this.world && typeof this.world._getRealmGroundHeight === 'function')
            ? this.world._getRealmGroundHeight('sea_of_light', sideX, sideZ)
            : this.world.getGroundHeight(sideX, sideZ);

          if (this.activeSpace === 'public' && (Math.hypot(sideX, sideZ) < 25.2 || gY > -1.15 - sizeScale * 0.22)) {
            const ang = Math.atan2(sideZ, sideX);
            const safeR = Math.max(minSafeR, Math.hypot(sideX, sideZ), 26.2);
            sideX = Math.cos(ang) * safeR;
            sideZ = Math.sin(ang) * safeR;
            gY = this.world.getGroundHeight(sideX, sideZ);
          } else if (isAbyssBuddy) {
            const maxAbyssBuddyR = (this.world && this.world.ABYSS_REALM_MAX_RADIUS ? this.world.ABYSS_REALM_MAX_RADIUS : 33.0) - 2.0;
            const bRad = Math.hypot(sideX, sideZ);
            if (bRad > maxAbyssBuddyR) {
              sideX *= maxAbyssBuddyR / bRad;
              sideZ *= maxAbyssBuddyR / bRad;
              gY = (this.world && typeof this.world._getRealmGroundHeight === 'function')
                ? this.world._getRealmGroundHeight('sea_of_light', sideX, sideZ)
                : this.world.getGroundHeight(sideX, sideZ);
            }
          }

          c.buddyWaitAngle = Math.atan2(sideZ, sideX);
          const isSeabird = Boolean(c.spec && c.spec.shape === 'seabird' && !isAbyssBuddy);
          const floorClearY = gY + 0.78 + (sizeScale > 1.8 ? sizeScale * 0.36 : 0);
          const surfCapY = isAbyssBuddy
            ? -12.5
            : (-0.48 - (sizeScale > 1.8 ? sizeScale * 0.28 : 0));
          const targetY = isSeabird
            ? (0.06 + Math.sin(elapsed * 2.0 + c.phase) * 0.04)
            : pWaterState === 'surface'
            ? Math.max(floorClearY, (isAbyssBuddy ? -12.5 : -0.58 - Math.min(0.55, sizeScale * 0.16)) + Math.sin(elapsed * 2.4) * 0.10)
            : Math.max(floorClearY, Math.min(surfCapY, py + (isAbyssBuddy ? 0.50 : 0.32) + Math.sin(elapsed * 2.4) * 0.14));

          if (c._buddyNeedsSnap) {
            c._buddyNeedsSnap = false;
            c.root.position.set(sideX, targetY, sideZ);
          }
          const prevBX = c.root.position.x;
          const prevBZ = c.root.position.z;
          c.root.position.x += (sideX - prevBX) * Math.min(1, dt * 4.2);
          c.root.position.y += (targetY - c.root.position.y) * Math.min(1, dt * 4.2);
          c.root.position.z += (sideZ - prevBZ) * Math.min(1, dt * 4.2);

          if (
            isAbyssBuddy &&
            this.world &&
            typeof this.world.resolveAbyssShipwreckCollision === 'function'
          ) {
            this.world.resolveAbyssShipwreckCollision(c.root.position, Math.max(0.48, sizeScale * 0.42));
            const colGY = typeof this.world._getRealmGroundHeight === 'function'
              ? this.world._getRealmGroundHeight('sea_of_light', c.root.position.x, c.root.position.z)
              : this.world.getGroundHeight(c.root.position.x, c.root.position.z);
            c.root.position.y = Math.min(-12.5, Math.max(colGY + 0.78, c.root.position.y));
          }

          const bvx = c.root.position.x - prevBX;
          const bvz = c.root.position.z - prevBZ;
          const moveSq = bvx * bvx + bvz * bvz;
          const desiredYaw = (moveSq > 0.0006 && pSpeed > 0.35) ? Math.atan2(bvx, bvz) : refYaw;
          c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, desiredYaw, Math.min(1, dt * 4.5));
          if (isPenguin) {
            c.penguinOnIce = false;
            c.root.rotation.x += ((1.50 + Math.sin(elapsed * 2.6 + c.phase) * 0.06) - c.root.rotation.x) * Math.min(1, dt * 6.0);
            c.root.rotation.z *= 0.85;
          } else {
            c.root.rotation.x *= 0.85;
          }
        } else if (onIceberg && ice) {
          if (isPenguin) {
            c.penguinOnIce = true;
            const scaleY = sizeScale * 0.61;
            const pAng = Math.atan2(pz - ice.z, px - ice.x);
            const walkAng = pAng + 0.75;
            let sideX = ice.x + Math.cos(walkAng) * 1.45;
            let sideZ = ice.z + Math.sin(walkAng) * 1.45;
            const treeWX = ice.x + (typeof ice.treeLocalX === 'number' ? ice.treeLocalX : -0.72);
            const treeWZ = ice.z + (typeof ice.treeLocalZ === 'number' ? ice.treeLocalZ : -0.82);
            const minTreeDist = (typeof ice.treeRadius === 'number' ? ice.treeRadius : 1.78) + 0.08;
            const tDist = Math.hypot(sideX - treeWX, sideZ - treeWZ);
            if (tDist < minTreeDist) {
              const pushA = tDist > 1e-4 ? Math.atan2(sideZ - treeWZ, sideX - treeWX) : 0.78;
              sideX = treeWX + Math.cos(pushA) * minTreeDist;
              sideZ = treeWZ + Math.sin(pushA) * minTreeDist;
            }
            const surfY = (this.world.getIcebergSurfaceY && this.world.getIcebergSurfaceY(sideX, sideZ)) ?? (0.85 + (ice.bobOffset || 0));
            const waddleHop = pSpeed > 0.2 ? Math.abs(Math.sin(elapsed * 7.2 + c.phase)) * 0.05 : 0;
            c.root.position.x += (sideX - c.root.position.x) * Math.min(1, dt * 4.2);
            c.root.position.y += (surfY + scaleY + waddleHop - c.root.position.y) * Math.min(1, dt * 6.5);
            c.root.position.z += (sideZ - c.root.position.z) * Math.min(1, dt * 4.2);
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, Math.atan2(px - c.root.position.x, pz - c.root.position.z), Math.min(1, dt * 4.2));
            c.root.rotation.x = 0.03;
            c.root.rotation.z = pSpeed > 0.2 ? Math.sin(elapsed * 7.2 + c.phase) * 0.11 : 0;
          } else {
            const idx = px - ice.x;
            const idz = pz - ice.z;
            const baseAng = Math.hypot(idx, idz) > 0.3 ? Math.atan2(idz, idx) : 0.74;
            if (typeof c.buddyWaitAngle !== 'number') c.buddyWaitAngle = baseAng;
            c.buddyWaitAngle = this._lerpAngleY(c.buddyWaitAngle, baseAng + Math.sin(elapsed * 0.45 + c.phase) * 0.32, Math.min(1, dt * 1.1));
            const waitR = (ice.radius || 4.15) + 2.4 + sizeScale * 1.0;
            const seaX = ice.x + Math.cos(c.buddyWaitAngle) * waitR;
            const seaZ = ice.z + Math.sin(c.buddyWaitAngle) * waitR;
            const seaGY = this.world.getGroundHeight(seaX, seaZ);
            const waitY = (c.spec && c.spec.shape === 'seabird')
              ? (0.06 + Math.sin(elapsed * 2.0 + c.phase) * 0.04)
              : Math.min(-0.65 - (sizeScale > 1.8 ? sizeScale * 0.28 : 0), Math.max(seaGY + 0.75, -1.25 - sizeScale * 0.22 + Math.sin(elapsed * 1.7 + c.phase) * 0.16));
            const prevX = c.root.position.x;
            const prevZ = c.root.position.z;
            if (c._buddyNeedsSnap || Math.hypot(seaX - prevX, seaZ - prevZ) >= 22.0) {
              c._buddyNeedsSnap = false;
              c._posSyncedOnce = true;
              c.root.position.set(seaX, waitY, seaZ);
            } else {
              c.root.position.x += (seaX - prevX) * Math.min(1, dt * 2.8);
              c.root.position.y += (waitY - c.root.position.y) * Math.min(1, dt * 3.0);
              c.root.position.z += (seaZ - prevZ) * Math.min(1, dt * 2.8);
            }
            const moveDx = c.root.position.x - prevX;
            const moveDz = c.root.position.z - prevZ;
            if (moveDx * moveDx + moveDz * moveDz > 0.00004) {
              c.root.rotation.y = Math.atan2(moveDx, moveDz);
            }
          }
        } else {
          c.penguinOnIce = false;
          const shoreAng = Math.hypot(px, pz) > 0.3 ? Math.atan2(pz, px) : (c.angle || 0);
          if (typeof c.buddyWaitAngle !== 'number') c.buddyWaitAngle = shoreAng;
          const waitDrift = Math.sin(elapsed * 0.45 + c.phase) * 0.38;
          const targetAng = shoreAng + waitDrift;
          c.buddyWaitAngle = this._lerpAngleY(c.buddyWaitAngle, targetAng, Math.min(1, dt * 0.9));

          const waitR = Math.max(26.2, 23.6 + sizeScale * 1.85) + Math.sin(elapsed * 0.7 + c.phase) * 1.2;
          const seaX = Math.cos(c.buddyWaitAngle) * waitR;
          const seaZ = Math.sin(c.buddyWaitAngle) * waitR;
          const seaGY = this.world.getGroundHeight(seaX, seaZ);
          const waitFloorY = seaGY + 0.82 + (sizeScale > 1.8 ? sizeScale * 0.38 : 0);
          const waitSurfY = -0.62 - (sizeScale > 1.8 ? sizeScale * 0.28 : 0);
          const waitY = (c.spec && c.spec.shape === 'seabird')
            ? (0.06 + Math.sin(elapsed * 2.0 + c.phase) * 0.04)
            : Math.max(waitFloorY, Math.min(waitSurfY, -1.45 - sizeScale * 0.25 + Math.sin(elapsed * 1.7 + c.phase) * 0.18));

          const prevX = c.root.position.x;
          const prevZ = c.root.position.z;
          if (c._buddyNeedsSnap || Math.hypot(seaX - prevX, seaZ - prevZ) >= 22.0) {
            c._buddyNeedsSnap = false;
            c._posSyncedOnce = true;
            c.root.position.set(seaX, waitY, seaZ);
          } else {
            c.root.position.x += (seaX - prevX) * Math.min(1, dt * 2.6);
            c.root.position.y += (waitY - c.root.position.y) * Math.min(1, dt * 3.0);
            c.root.position.z += (seaZ - prevZ) * Math.min(1, dt * 2.6);
            const curWaitR = Math.hypot(c.root.position.x, c.root.position.z);
            const minSafeWaitR = waitR - 1.5;
            if (curWaitR < minSafeWaitR) {
              const curAng = curWaitR > 0.01 ? Math.atan2(c.root.position.z, c.root.position.x) : c.buddyWaitAngle;
              c.root.position.x = Math.cos(curAng) * minSafeWaitR;
              c.root.position.z = Math.sin(curAng) * minSafeWaitR;
            }
          }

          const moveDx = c.root.position.x - prevX;
          const moveDz = c.root.position.z - prevZ;
          if (moveDx * moveDx + moveDz * moveDz > 0.00004) {
            c.root.rotation.y = Math.atan2(moveDx, moveDz);
          } else {
            c.root.rotation.y = c.buddyWaitAngle + Math.PI * 0.5;
          }
          if (isPenguin) {
            c.root.rotation.x = 1.50 + Math.sin(elapsed * 2.4 + c.phase) * 0.06;
            c.root.rotation.z = 0;
          }
        }
      } else if (isPenguin && this.activeSpace === 'public' && this.world.iceberg) {
        const ice = this.world.iceberg;
        const iceR = ice.radius || 4.65;
        const scaleY = (c.effectiveScale || c.spec.sizeScale || 1.0) * 0.61;
        const sampleIceY = (tx, tz) => {
          if (this.world && typeof this.world.getIcebergSurfaceY === 'function') {
            const sy = this.world.getIcebergSurfaceY(tx, tz);
            if (sy !== null) return sy;
          }
          return 0.85 + (ice.bobOffset || 0);
        };

        const iDx = ice.x - px;
        const iDz = ice.z - pz;
        if (!isSwimmingTogether && iDx * iDx + iDz * iDz > 156 * 156) {
          c.root.visible = false;
          continue;
        }
        c.root.visible = true;
        c.root.rotation.order = 'YXZ';

        const treeWorldX = ice.x + (typeof ice.treeLocalX === 'number' ? ice.treeLocalX : -0.72);
        const treeWorldZ = ice.z + (typeof ice.treeLocalZ === 'number' ? ice.treeLocalZ : -0.82);
        const minTreeDist = (typeof ice.treeRadius === 'number' ? ice.treeRadius : 1.78) + 0.08;
        const pushOutFromIceTree = (pxIn, pzIn) => {
          const tdx = pxIn - treeWorldX;
          const tdz = pzIn - treeWorldZ;
          const td = Math.hypot(tdx, tdz);
          if (td < minTreeDist) {
            const pa = td > 1e-4 ? Math.atan2(tdz, tdx) : 0.78;
            return {
              x: treeWorldX + Math.cos(pa) * minTreeDist,
              z: treeWorldZ + Math.sin(pa) * minTreeDist
            };
          }
          return { x: pxIn, z: pzIn };
        };

        const playerOnIceNow = Boolean(
          playerState && playerState.waterState === 'land' &&
          this.world.isOnIceberg && this.world.isOnIceberg(px, pz)
        );

        if (c._climbOntoIceRequest || (isSwimmingTogether && playerOnIceNow)) {
          // 플레이어가 빙하섬 위로 올라서면 함께 유영하던 펭귄도 즉시 포물선 점프로 섬 위로 따라 올라와 옆에서 산책!
          c.aiBehavior = 'cruising';
          if (!c._climbStarted) {
            c._climbStarted = true;
            c._climbElapsed = 0;
            c._climbStartX = c.root.position.x;
            c._climbStartY = c.root.position.y;
            c._climbStartZ = c.root.position.z;
            const pAng = Math.atan2(pz - ice.z, px - ice.x);
            const landAng = pAng + 0.65;
            const landed = pushOutFromIceTree(
              ice.x + Math.cos(landAng) * 1.45,
              ice.z + Math.sin(landAng) * 1.45
            );
            c._climbLandX = landed.x;
            c._climbLandZ = landed.z;
            this.spawnBubbleRing(c.root.position, true);
          }
          c._climbElapsed = Math.min(1.15, (c._climbElapsed || 0) + dt);
          const u = c._climbElapsed / 1.15;
          if (u < 1.0) {
            const easeU = u * u * (3 - 2 * u);
            const landY = sampleIceY(c._climbLandX, c._climbLandZ) + scaleY;
            const wx = c._climbStartX + (c._climbLandX - c._climbStartX) * easeU;
            const wz = c._climbStartZ + (c._climbLandZ - c._climbStartZ) * easeU;
            const wy = c._climbStartY * (1 - easeU) + landY * easeU + Math.sin(u * Math.PI) * 1.05;
            c._penguinAirborne = true;
            c.penguinOnIce = u > 0.68;
            c.root.position.set(wx, wy, wz);
            c.root.rotation.y = Math.atan2(c._climbLandX - c._climbStartX, c._climbLandZ - c._climbStartZ);
            c.root.rotation.x = (1 - easeU) * 1.42 - Math.sin(u * Math.PI) * 0.25;
            c.root.rotation.z = 0;
          } else {
            c._climbOntoIceRequest = false;
            c._climbStarted = false;
            c._penguinAirborne = false;
            c.penguinOnIce = true;
            c.angle = Math.atan2(c._climbLandZ - ice.z, c._climbLandX - ice.x);
          }
          c._stayOnIceElapsedUntil = elapsed + 16.0;
        } else if (isSwimmingTogether || (c._postSwimSeaUntil && elapsed < c._postSwimSeaUntil && !playerOnIceNow)) {
          // 펭귄과 '함께 유영' 중이거나 유영 직후에는 물 위·수중에서 끊기거나 빙하섬 위로 순간이동하지 않고 연속 유영!
          c.aiBehavior = isSwimmingTogether ? 'swimming_together' : 'cruising';
          c.penguinOnIce = false;
          c._penguinAirborne = false;
          c._climbStarted = false;
          c._climbElapsed = 0;
          const partnerAtSurface = Boolean(isSwimmingTogether && playerState && playerState.waterState === 'surface');
          c.angle += dt * 0.46 * c.dir;
          const swimR = iceR + 3.2 + Math.sin(elapsed * 0.72 + c.phase) * 1.25;
          const wx = ice.x + Math.cos(c.angle) * swimR;
          const wz = ice.z + Math.sin(c.angle) * swimR;
          const gY = this.world.getGroundHeight(wx, wz);
          const holdY = isSwimmingTogether ? py : (typeof c.baseDepth === 'number' ? c.baseDepth : -1.45);
          const targetSubY = Math.min(-0.85, Math.max(gY + 1.0, holdY + 0.10 + Math.sin(elapsed * 1.55 + c.phase) * 0.38));
          const wy = partnerAtSurface
            ? Math.max(gY + 0.65, -0.34 + Math.sin(elapsed * 2.1 + c.phase) * 0.10)
            : targetSubY;
          if (isSwimmingTogether) {
            c.baseDepth = wy;
          }

          const prevX = c.root.position.x;
          const prevY = c.root.position.y;
          const prevZ = c.root.position.z;
          const sRate = Math.min(1, dt * 5.2);
          c.root.position.x += (wx - prevX) * sRate;
          c.root.position.y += (wy - prevY) * sRate;
          c.root.position.z += (wz - prevZ) * sRate;
          const mdx = c.root.position.x - prevX;
          const mdy = c.root.position.y - prevY;
          const mdz = c.root.position.z - prevZ;
          const horizSpd = Math.hypot(mdx, mdz);
          const nextYaw = (horizSpd > 0.004)
            ? Math.atan2(mdx, mdz)
            : Math.atan2(-Math.sin(c.angle) * c.dir, Math.cos(c.angle) * c.dir);
          const climbAngle = horizSpd > 0.002 ? Math.max(-0.45, Math.min(0.45, Math.atan2(mdy, horizSpd))) : 0;
          c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, nextYaw, Math.min(1, dt * 5.8));
          c.root.rotation.x += ((1.52 - climbAngle) - c.root.rotation.x) * Math.min(1, dt * 6.5);
          c.root.rotation.z += ((-c.dir * 0.14) - c.root.rotation.z) * Math.min(1, dt * 4.5);
        } else if ((c._stayOnIceElapsedUntil && elapsed < c._stayOnIceElapsedUntil) || (playerOnIceNow && c.penguinOnIce)) {
          // 빙하섬 위에서 플레이어 곁을 뒤뚱뒤뚱 산책 (트리 충돌 회피 적용)
          c.aiBehavior = 'cruising';
          c.penguinOnIce = true;
          c._penguinAirborne = false;
          c.angle += dt * 0.24 * c.dir;
          const walkR = 1.15 + Math.sin(elapsed * 0.65 + c.phase) * 0.65;
          const wSafe = pushOutFromIceTree(
            ice.x + Math.cos(c.angle) * walkR,
            ice.z + Math.sin(c.angle) * walkR
          );
          const wx = wSafe.x;
          const wz = wSafe.z;
          const surfY = sampleIceY(wx, wz);
          const waddleHop = Math.abs(Math.sin(elapsed * 7.4 + c.phase)) * 0.045;
          const nextA = c.angle + c.dir * 0.08;
          const nSafe = pushOutFromIceTree(
            ice.x + Math.cos(nextA) * walkR,
            ice.z + Math.sin(nextA) * walkR
          );
          const nx = nSafe.x;
          const nz = nSafe.z;

          c.root.position.x += (wx - c.root.position.x) * Math.min(1, dt * 5.0);
          c.root.position.y += (surfY + scaleY + waddleHop - c.root.position.y) * Math.min(1, dt * 8.0);
          c.root.position.z += (wz - c.root.position.z) * Math.min(1, dt * 5.0);
          const curPush = pushOutFromIceTree(c.root.position.x, c.root.position.z);
          c.root.position.x = curPush.x;
          c.root.position.z = curPush.z;
          c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, Math.atan2(nx - wx, nz - wz), Math.min(1, dt * 5.0));
          c.root.rotation.x = 0.03;
          c.root.rotation.z = Math.sin(elapsed * 7.4 + c.phase) * 0.10;
        } else {
          c.aiBehavior = 'cruising';
          const cycleDur = 72.0;
          const cyc = (elapsed + (c.copyIdx || 0) * 36.0 + c.phase * 4.0) % cycleDur;
          const edgeR = 3.15;
          const seaSwimR = iceR + 3.1;

          if (cyc < 42.0) {
            // [0 ~ 42.0초]: 트리 반대쪽 남동쪽 앞마당을 중심으로 여유롭게 산책
            c.penguinOnIce = true;
            c._penguinAirborne = false;
            c.angle += dt * 0.20 * c.dir;
            const centerX = ice.x + 0.72;
            const centerZ = ice.z + 0.82;
            const walkR = 0.85 + (0.5 + 0.5 * Math.sin(elapsed * 0.42 + c.phase)) * 0.50;
            const wSafe = pushOutFromIceTree(
              centerX + Math.cos(c.angle) * walkR,
              centerZ + Math.sin(c.angle) * walkR
            );
            const wx = wSafe.x;
            const wz = wSafe.z;
            const surfY = sampleIceY(wx, wz);
            const waddleHop = Math.abs(Math.sin(elapsed * 7.2 + c.phase)) * 0.045;
            const nextA = c.angle + c.dir * 0.08;
            const nSafe = pushOutFromIceTree(
              centerX + Math.cos(nextA) * walkR,
              centerZ + Math.sin(nextA) * walkR
            );
            const nx = nSafe.x;
            const nz = nSafe.z;

            c.root.position.x += (wx - c.root.position.x) * Math.min(1, dt * 5.0);
            c.root.position.y += (surfY + scaleY + waddleHop - c.root.position.y) * Math.min(1, dt * 6.5);
            c.root.position.z += (wz - c.root.position.z) * Math.min(1, dt * 5.0);
            const curPush = pushOutFromIceTree(c.root.position.x, c.root.position.z);
            c.root.position.x = curPush.x;
            c.root.position.z = curPush.z;
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, Math.atan2(nx - wx, nz - wz), Math.min(1, dt * 5.0));
            c.root.rotation.x = 0.03;
            c.root.rotation.z = Math.sin(elapsed * 7.2 + c.phase) * 0.10;
          } else if (cyc < 43.8) {
            // [42.0 ~ 43.8초]: 빙하섬 가장자리에서 바다로 포물선 다이빙 입수
            c.penguinOnIce = false;
            c._penguinAirborne = true;
            const u = (cyc - 42.0) / 1.8;
            const curR = edgeR + u * (seaSwimR - edgeR);
            const wx = ice.x + Math.cos(c.angle) * curR;
            const wz = ice.z + Math.sin(c.angle) * curR;
            const shoreY = sampleIceY(ice.x + Math.cos(c.angle) * edgeR, ice.z + Math.sin(c.angle) * edgeR) + scaleY;
            const arcY = (1 - u) * shoreY + u * (-1.65) + Math.sin(u * Math.PI) * 0.95;

            c.root.position.set(wx, arcY, wz);
            c.root.rotation.y = Math.atan2(Math.cos(c.angle), Math.sin(c.angle));
            c.root.rotation.x = 0.25 + u * 1.28;
            c.root.rotation.z = 0;
          } else if (cyc < 70.2) {
            // [43.8 ~ 70.2초]: 빙하섬 둘레 바다에서 느긋하게 유영
            c.penguinOnIce = false;
            c._penguinAirborne = false;
            c.angle += dt * 0.28 * c.dir;
            const swimR = seaSwimR + Math.sin(elapsed * 0.8 + c.phase) * 1.4;
            const wx = ice.x + Math.cos(c.angle) * swimR;
            const wz = ice.z + Math.sin(c.angle) * swimR;
            const wy = -1.65 + Math.sin(elapsed * 1.7 + c.phase) * 0.48;
            const nextA = c.angle + c.dir * 0.08;
            const nx = ice.x + Math.cos(nextA) * swimR;
            const nz = ice.z + Math.sin(nextA) * swimR;
            const climbPitch = Math.cos(elapsed * 1.7 + c.phase) * 0.16;

            c.root.position.x += (wx - c.root.position.x) * Math.min(1, dt * 5.0);
            c.root.position.y += (wy - c.root.position.y) * Math.min(1, dt * 5.0);
            c.root.position.z += (wz - c.root.position.z) * Math.min(1, dt * 5.0);
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, Math.atan2(nx - wx, nz - wz), Math.min(1, dt * 5.0));
            c.root.rotation.x = 1.52 - climbPitch;
            c.root.rotation.z = -c.dir * 0.15;
          } else {
            // [70.2 ~ 72.0초]: 바다에서 빙하섬 위로 점프 착지
            const u = (cyc - 70.2) / 1.8;
            c._penguinAirborne = true;
            c.penguinOnIce = u > 0.65;
            const curR = seaSwimR * (1 - u) + edgeR * u;
            const landSafe = pushOutFromIceTree(
              ice.x + Math.cos(c.angle) * curR,
              ice.z + Math.sin(c.angle) * curR
            );
            const wx = landSafe.x;
            const wz = landSafe.z;
            const landY = sampleIceY(ice.x + Math.cos(c.angle) * edgeR, ice.z + Math.sin(c.angle) * edgeR) + scaleY;
            const arcY = (1 - u) * (-1.55) + u * landY + Math.sin(u * Math.PI) * 1.15;

            c.root.position.set(wx, arcY, wz);
            c.root.rotation.y = Math.atan2(-Math.cos(c.angle), -Math.sin(c.angle));
            c.root.rotation.x = (1 - u) * 1.45;
            c.root.rotation.z = 0;
          }
        }
      } else if (c.isSanctuaryBuddyVisitor && this.activeSpace === 'my_sanctuary') {
        // 단짝 바다 친구의 아지트 마실: 모래톱 바로 앞 얕은 에메랄드 물가(12.0~14.8m)까지 헤엄쳐 와서 수면 위로 고개를 쏙 내밀고 놀다 가는 모션!
        const curPos = c.root.position;
        c.root.visible = true;

        const playerRadial = Math.hypot(px, pz);
        let desiredAnchor = -Math.PI * 0.5;
        if (playerRadial > 7.2 || pz < -2.2) {
          desiredAnchor = Math.atan2(pz, px);
        }
        c.coveAnchorAngle = this._lerpAngleY(
          typeof c.coveAnchorAngle === 'number' ? c.coveAnchorAngle : -Math.PI * 0.5,
          desiredAnchor,
          Math.min(1, dt * 0.85)
        );

        const cycleDur = c.peekCycleDur || 11.2;
        const tTotal = elapsed + (c.peekTimeOffset || 0);
        const cycIdx = Math.floor(tTotal / cycleDur);
        const cyc = tTotal - cycIdx * cycleDur;
        const peekWindow = 5.6;
        let peekAmt = 0;
        if (cyc < peekWindow) {
          const s = Math.sin((cyc / peekWindow) * Math.PI);
          peekAmt = Math.pow(Math.max(0, s), 1.15);
        }
        if (c._sanctPeekTimer > 0) {
          c._sanctPeekTimer = Math.max(0, c._sanctPeekTimer - dt);
          peekAmt = Math.max(peekAmt, Math.min(1, c._sanctPeekTimer / 0.7));
        }
        if (c.excitedTimer > 0) {
          peekAmt = Math.max(peekAmt, Math.min(1, c.excitedTimer / 0.8));
        }

        const driftWave = Math.sin(elapsed * 0.44 + c.phase) * 0.22 * (1 - peekAmt * 0.65);
        const targetAng = c.coveAnchorAngle + (c.slotAngleOffset || 0) + driftWave;
        const rCruise = 13.15 + (c.slotIdx % 2) * 0.75 + Math.sin(elapsed * 0.68 + c.phase) * 0.42;
        const rPeek = 11.88 + (c.slotIdx % 2) * 0.24;
        const targetR = rCruise * (1 - peekAmt) + rPeek * peekAmt;

        const tx = Math.cos(targetAng) * targetR;
        const tz = Math.sin(targetAng) * targetR;
        const gY = this.world.getGroundHeight(tx, tz);
        const yCruise = Math.max(gY + 0.30, -0.18 - (c.slotIdx % 2) * 0.06 + Math.sin(elapsed * 1.45 + c.phase) * 0.05);
        const yPeek = 0.27 + Math.sin(elapsed * 4.1 + c.phase) * 0.045;
        const ty = yCruise * (1 - peekAmt) + yPeek * peekAmt;

        const prevX = curPos.x;
        const prevZ = curPos.z;
        const followRate = Math.min(1, dt * 3.8);
        curPos.x += (tx - curPos.x) * followRate;
        curPos.y += (ty - curPos.y) * Math.min(1, dt * 4.2);
        curPos.z += (tz - curPos.z) * followRate;

        const mdx = curPos.x - prevX;
        const mdz = curPos.z - prevZ;
        const moveSq = mdx * mdx + mdz * mdz;
        const swimYaw = moveSq > 0.000012
          ? Math.atan2(mdx, mdz)
          : (targetAng + (Math.cos(elapsed * 0.44 + c.phase) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5));
        const lookTargetX = playerRadial < 11.2 ? px * 0.55 : 0;
        const lookTargetZ = playerRadial < 11.2 ? pz * 0.55 : 0;
        const faceShoreYaw = Math.atan2(lookTargetX - curPos.x, lookTargetZ - curPos.z);
        const desiredYaw = this._lerpAngleY(swimYaw, faceShoreYaw, peekAmt);
        const prevYaw = c.root.rotation.y;
        c.root.rotation.y = this._lerpAngleY(prevYaw, desiredYaw, Math.min(1, dt * 5.2));

        let yawStep = c.root.rotation.y - prevYaw;
        while (yawStep > Math.PI) yawStep -= Math.PI * 2;
        while (yawStep < -Math.PI) yawStep += Math.PI * 2;
        const targetBank = c.spec.shape === 'jellyfish'
          ? 0
          : Math.max(-0.18, Math.min(0.18, -yawStep / Math.max(0.008, dt) * 0.12 * (1 - peekAmt * 0.7)));
        c._bankRoll = (c._bankRoll || 0) + (targetBank - (c._bankRoll || 0)) * Math.min(1, dt * 4.5);

        const cruisePitch = Math.sin(elapsed * 1.2 + c.phase) * 0.05;
        const peekPitch = isPenguin
          ? (0.14 + Math.sin(elapsed * 4.5 + c.phase) * 0.06)
          : (-0.36 - Math.sin(elapsed * 4.5 + c.phase) * 0.075);
        const desiredPitch = isPenguin
          ? (1.28 * (1 - peekAmt) + peekPitch * peekAmt)
          : (cruisePitch * (1 - peekAmt) + peekPitch * peekAmt);
        c.root.rotation.x += (desiredPitch - c.root.rotation.x) * Math.min(1, dt * 4.8);

        c.aiBehavior = peekAmt > 0.35 ? 'peeking_shore' : 'sanctuary_visit';

        if (peekAmt > 0.84 && c.lastPeekBubbleCycle !== cycIdx) {
          c.lastPeekBubbleCycle = cycIdx;
          this.spawnHeartBubbles(curPos, 3, true);
        }
      } else if (c.isAmbientRealmCreature || (this.activeSpace !== 'public' && this.activeSpace !== 'sea_of_light')) {
        // 시크릿존(4대 비밀 명소) 및 개인 아지트 관상용 생물 전용 순수 자율 유영 AI:
        // 플레이어에게 0% 반응(쳐다보기·주변 맴돌기·감속·순간이동 없음)하며, 매끄러운 3D 연속 곡선 궤도를 따라 유유히 유영!
        const curPos = c.root.position;
        c.root.visible = true;
        const isJelly = c.spec.shape === 'jellyfish' || c.spec.shape === 'combjelly';

        if (c.schoolLeader && c.schoolLeader.root) {
          const leader = c.schoolLeader;
          c.aiBehavior = 'schooling';
          const lPos = leader.root.position;
          const lYaw = leader.root.rotation.y;
          const sinY = Math.sin(lYaw);
          const cosY = Math.cos(lYaw);
          const off = c.schoolOffset || { right: 0.9, up: 0.2, back: -1.1 };
          const swayR = off.right + Math.sin(elapsed * 1.45 + c.phase) * 0.18;
          const swayU = off.up + Math.cos(elapsed * 1.25 + c.phase) * 0.14;
          const swayB = off.back + Math.sin(elapsed * 1.05 + c.phase) * 0.15;

          const tx = lPos.x + cosY * swayR + sinY * swayB;
          const tz = lPos.z - sinY * swayR + cosY * swayB;
          const gY = this.world.getGroundHeight(tx, tz);
          const minClear = c.spaceId === 'my_sanctuary' ? gY + 0.42 : gY + 1.05;
          const maxSurf = c.spaceId === 'my_sanctuary' ? -0.34 : -1.10;
          const ty = Math.min(maxSurf, Math.max(minClear, lPos.y + swayU));

          const prevX = curPos.x;
          const prevY = curPos.y;
          const prevZ = curPos.z;
          const followAlpha = Math.min(1, dt * 4.8);
          curPos.x += (tx - curPos.x) * followAlpha;
          curPos.y += (ty - curPos.y) * followAlpha;
          curPos.z += (tz - curPos.z) * followAlpha;

          const mdx = curPos.x - prevX;
          const mdy = curPos.y - prevY;
          const mdz = curPos.z - prevZ;
          const horizSq = mdx * mdx + mdz * mdz;
          const targetYaw = horizSq > 0.000016 ? Math.atan2(mdx, mdz) : lYaw;
          const prevYaw = c.root.rotation.y;
          c.root.rotation.y = this._lerpAngleY(prevYaw, targetYaw, Math.min(1, dt * 6.0));

          let yawStep = c.root.rotation.y - prevYaw;
          while (yawStep > Math.PI) yawStep -= Math.PI * 2;
          while (yawStep < -Math.PI) yawStep += Math.PI * 2;
          const targetBank = isJelly ? 0 : Math.max(-0.22, Math.min(0.22, -yawStep / Math.max(0.008, dt) * 0.14));
          c._bankRoll = (c._bankRoll || 0) + (targetBank - (c._bankRoll || 0)) * Math.min(1, dt * 4.5);

          const targetPitch = isJelly
            ? Math.sin(elapsed * 0.9 + c.phase) * 0.06
            : (horizSq > 0.000016
                ? Math.max(-0.28, Math.min(0.28, -Math.atan2(mdy, Math.sqrt(horizSq)) * 0.60))
                : leader.root.rotation.x * 0.85);
          c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 4.5);
        } else {
          c.aiBehavior = c.isSchoolLeader ? 'schooling' : 'cruising';
          const baseAngVel = (c.speed * c.dir) / Math.max(4.8, c.orbitR * 0.34);
          c.angle += baseAngVel * dt;

          const traj = this._evalAmbientTrajectory(c, elapsed);
          const smoothAlpha = Math.min(1, dt * 5.6);
          curPos.x += (traj.x - curPos.x) * smoothAlpha;
          curPos.y += (traj.y - curPos.y) * smoothAlpha;
          curPos.z += (traj.z - curPos.z) * smoothAlpha;

          const horizSpd = Math.hypot(traj.vx, traj.vz);
          const targetYaw = horizSpd > 0.0001 ? Math.atan2(traj.vx, traj.vz) : c.root.rotation.y;
          const prevYaw = c.root.rotation.y;
          c.root.rotation.y = this._lerpAngleY(prevYaw, targetYaw, Math.min(1, dt * 6.2));

          let yawStep = c.root.rotation.y - prevYaw;
          while (yawStep > Math.PI) yawStep -= Math.PI * 2;
          while (yawStep < -Math.PI) yawStep += Math.PI * 2;
          const targetBank = isJelly ? 0 : Math.max(-0.24, Math.min(0.24, -yawStep / Math.max(0.008, dt) * 0.15));
          c._bankRoll = (c._bankRoll || 0) + (targetBank - (c._bankRoll || 0)) * Math.min(1, dt * 4.2);

          const targetPitch = isJelly
            ? Math.sin(elapsed * 0.85 + c.phase) * 0.07
            : (horizSpd > 0.0001
                ? Math.max(-0.28, Math.min(0.28, -Math.atan2(traj.vy, horizSpd) * 0.62))
                : 0);
          c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 4.2);
        }
      } else {
        // 공개 바다('public') 순수 자연 생태계 AI:
        // 단짝이 아닌 야생 생물은 플레이어를 따라오거나 멈춰 쳐다보지 않고 자기 서식지 경로로 자연스럽게 유영!
        const curPos = c.root.position;
        const pdx = curPos.x - px;
        const pdz = curPos.z - pz;
        const horizDistSqToPlayer = pdx * pdx + pdz * pdz;
        const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;
        const avX = c._avoidX || 0;
        const avY = c._avoidY || 0;
        const avZ = c._avoidZ || 0;
        c._bankRoll = (c._bankRoll || 0) * 0.86;

        const isApproachedOrSwumByPlayer = Boolean(
          isSwimmingTogether ||
          c._isRiddenByLocalPlayer ||
          (playerState && playerState.followingCreature === c)
        );
        const blockPublicWildAnchorPull = Boolean(this.activeSpace === 'public' && c._hasSwumWithPlayer);
        let wildMoved = false;
        if (!isBuddy && !isApproachedOrSwumByPlayer && !blockPublicWildAnchorPull && !c.isAmbientRealmCreature && horizDistSqToPlayer < 45 * 45) {
          wildMoved = this._updateWildEcologyMove(c, dt, elapsed, playerState, activeList);
        } else {
          c._wildState = null;
          c._wildRollOverride = null;
          c._snugglingCoral = false;
          c._cetaceanHeadLookYaw = 0;
          if (this._activeWildCetacean === c) this._activeWildCetacean = null;
          if (isApproachedOrSwumByPlayer && Math.abs(c.root.rotation.x) > 0.28) {
            c.root.rotation.x += (0 - c.root.rotation.x) * Math.min(1, dt * 5.2);
          }
        }

        if (wildMoved) {
          c._wasWildMoved = true;
          c._wasDisplaced = true;
          c.root.visible = true;
          curSpeedMult = (typeof c._wildSpeedMult === 'number') ? c._wildSpeedMult : 0.22;
          c._curSpeedMult = curSpeedMult;
        } else {
          if (c._wasWildMoved) {
            // 생태 행동 종료 또는 다이버 접근·함께유영 시작 직후 자연스러운 유영 상태로 부드럽게 전환
            c._wasWildMoved = false;
            c._wasDisplaced = false;
            if (c._inAbyssRealm) {
              this._pickNextAbyssWaypoint(c);
            } else if (c.centerOffset) {
              const rx = curPos.x - c.centerOffset.x;
              const rz = curPos.z - c.centerOffset.z;
              const curR = Math.hypot(rx, rz);
              const curAng = curR > 0.05 ? Math.atan2(rz, rx) : (c.angle || 0);
              c.orbitR = Math.max(c._inBlueHole ? 1.8 : 2.5, curR);
              c.angle = curAng;
              c.baseAngle = curAng;
            } else {
              const rawCurR = Math.hypot(curPos.x, curPos.z);
              const curR = Math.max(28.0, rawCurR);
              const curAng = Math.atan2(curPos.z, curPos.x);
              c.orbitR = curR;
              c.angle = curAng;
              c.baseAngle = curAng;
            }
            c._needsAngleOffsetSync = true;
            c._needsOrbitSyncFromPos = true;
            c.baseDepth = curPos.y;
            c._travelYaw = c.root.rotation.y;
          }
        if (c.schoolLeader && (c._hasSwumWithPlayer || !c.schoolLeader.root || c.schoolLeader._simActive === false || this.buddyCreature === c.schoolLeader)) {
          c.schoolLeader = null;
          this._syncDetachedSchoolMemberState(c);
        }
        if (!isSwimmingTogether && c.schoolLeader && c.schoolLeader.root) {
          const leader = c.schoolLeader;
          const ldx = curPos.x - leader.root.position.x;
          const ldz = curPos.z - leader.root.position.z;
          if (!leader._isRiddenByLocalPlayer && ldx * ldx + ldz * ldz > 14.0 * 14.0) {
            c.schoolLeader = null;
            this._syncDetachedSchoolMemberState(c);
          }
        }

        if (!isSwimmingTogether && c.schoolLeader && c.schoolLeader.root && this.buddyCreature !== c.schoolLeader) {
          const leader = c.schoolLeader;
          if (leader._simActive === false) {
            c.root.visible = false;
            continue;
          }
          c.root.visible = true;
          c._wasDisplaced = true;
          if (isSchoolWithSwimPartner) {
            c._swamInPartnerSchool = true;
          }
          c.aiBehavior = isSwimmingTogether ? 'swimming_together' : 'schooling';
          curSpeedMult = (leader._curSpeedMult || 1.0) * (0.88 + Math.sin(elapsed * 1.35 + c.phase) * 0.16);
          const lPos = leader.root.position;
          const lYaw = leader.root.rotation.y;
          const sinY = Math.sin(lYaw);
          const cosY = Math.cos(lYaw);
          const off = c.schoolOffset || { right: 0.8, up: 0.1, back: -1.0 };
          const swayR = off.right + Math.sin(elapsed * 1.65 + c.phase) * 0.28 + Math.cos(elapsed * 0.72 + c.phase * 1.6) * 0.18;
          const swayU = off.up + Math.cos(elapsed * 1.35 + c.phase) * 0.20;
          const swayB = off.back + Math.sin(elapsed * 1.05 + c.phase) * 0.24;

          const tx = lPos.x + cosY * swayR + sinY * swayB + avX;
          const tz = lPos.z - sinY * swayR + cosY * swayB + avZ;
          const gY = this._getCachedGroundY(c, tx, tz);
          const partnerAtSurface = Boolean(isSchoolWithSwimPartner && playerState && playerState.waterState === 'surface');
          const surfCapY = partnerAtSurface ? (-0.52 - Math.min(0.48, sizeScale * 0.14)) : (-0.85 - sizeScale * 0.26);
          const ty = Math.min(surfCapY, Math.max(gY + 0.55, (partnerAtSurface ? -0.68 : lPos.y) + swayU + avY));

          const prevX = curPos.x;
          const prevY = curPos.y;
          const prevZ = curPos.z;
          const followRate = Math.min(1, dt * (isSchoolWithSwimPartner ? 7.4 : (3.6 + (c.copyIdx % 3) * 0.45)));
          curPos.x += (tx - curPos.x) * followRate;
          curPos.y += (ty - curPos.y) * followRate;
          curPos.z += (tz - curPos.z) * followRate;

          const mdx = curPos.x - prevX;
          const mdy = curPos.y - prevY;
          const mdz = curPos.z - prevZ;
          const mHorizSq = mdx * mdx + mdz * mdz;
          const targetYaw = mHorizSq > 0.00003 ? Math.atan2(mdx, mdz) : lYaw;
          const prevYaw = c.root.rotation.y;
          c.root.rotation.y = this._lerpAngleY(prevYaw, targetYaw, Math.min(1, dt * 5.4));
          let yawStep = c.root.rotation.y - prevYaw;
          while (yawStep > Math.PI) yawStep -= Math.PI * 2;
          while (yawStep < -Math.PI) yawStep += Math.PI * 2;
          c._bankRoll = Math.max(-0.20, Math.min(0.20, -yawStep / Math.max(0.01, dt) * 0.12));
          const targetPitch = mHorizSq > 0.00003
            ? Math.max(-0.24, Math.min(0.24, -Math.atan2(mdy, Math.sqrt(mHorizSq)) * 0.55))
            : 0;
          c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 4.0);
          if (horizDistSqToPlayer > 50 * 50 && c.excitedTimer <= 0) continue;
        } else {
          // 1) 해저 모래·바위굴·항아리 은신 생태 (은신처당 오직 1마리만 입구에서 얼굴을 빼꼼 내밀며 겹침 원천 차단!)
          // 함께 유영하기 진행 중이거나 이미 함께 유영한 생물은 먼 원래 은신처로 순간 복귀하지 않고 궤도 유영 유지!
          const burrowCyc = c.burrowAnchor ? ((elapsed + (c.burrowCycleOffset || 0)) % 24.0) : 99;
          let isBurrowWindow = Boolean(
            !isSchoolWithSwimPartner &&
            !c._hasSwumWithPlayer &&
            c.burrowAnchor &&
            burrowCyc < 11.4 &&
            ((curPos.x - c.burrowAnchor.x) * (curPos.x - c.burrowAnchor.x) + (curPos.z - c.burrowAnchor.z) * (curPos.z - c.burrowAnchor.z) < 12.0 * 12.0)
          );
          if (isBurrowWindow) {
            const bAnc = c.burrowAnchor;
            if (bAnc._occStamp === this._frameStamp && bAnc._occCreature !== c) {
              isBurrowWindow = false;
            } else {
              bAnc._occStamp = this._frameStamp;
              bAnc._occCreature = c;
            }
          }

          // 2) 해초숲 사이 군집 생태
          const kelpCyc = c.kelpClusterAnchor ? ((elapsed + (c.ecoPhaseOffset || 0)) % 25.0) : 99;
          const isKelpWindow = Boolean(
            !isSchoolWithSwimPartner &&
            !c._hasSwumWithPlayer &&
            !isBurrowWindow &&
            c.kelpClusterAnchor &&
            kelpCyc < 18.8 &&
            ((curPos.x - c.kelpClusterAnchor.x) * (curPos.x - c.kelpClusterAnchor.x) + (curPos.z - c.kelpClusterAnchor.z) * (curPos.z - c.kelpClusterAnchor.z) < 12.0 * 12.0)
          );

          // 3) 산호초·심해 발광산호 꽃밭 군집 생태
          const coralAnc = c.coralClusterAnchor || c.restAnchor;
          const coralCyc = coralAnc ? ((elapsed + (c.ecoPhaseOffset || c.restPhaseOffset || 0)) % 25.5) : 99;
          const isCoralWindow = Boolean(
            !isSchoolWithSwimPartner &&
            !c._hasSwumWithPlayer &&
            !isBurrowWindow &&
            !isKelpWindow &&
            coralAnc &&
            coralCyc < 18.5 &&
            ((curPos.x - coralAnc.x) * (curPos.x - coralAnc.x) + (curPos.z - coralAnc.z) * (curPos.z - coralAnc.z) < 12.0 * 12.0)
          );

          if (c.burrowAnchor && c._wasInBurrow !== isBurrowWindow) {
            c._wasInBurrow = isBurrowWindow;
            const ba = c.burrowAnchor;
            const bdx = ba.x - px;
            const bdz = ba.z - pz;
            if (this.world && typeof this.world.spawnSandPuff === 'function' && (bdx * bdx + bdz * bdz) < 42 * 42) {
              this.world.spawnSandPuff(ba.x, ba.y, ba.z, ba.kind === 'hollow' ? 1.05 : 0.78);
            }
          }

          if (isBurrowWindow) {
            const anc = c.burrowAnchor;
            const rdx = anc.x - px;
            const rdz = anc.z - pz;
            const bDistSq = rdx * rdx + rdz * rdz;
            if (bDistSq > 152 * 152) {
              c.root.visible = false;
              continue;
            }
            c._wasDisplaced = true;
            c.root.visible = true;
            c.aiBehavior = 'hiding_burrow';
            curSpeedMult = 0.35;

            const gY = (typeof anc.y === 'number') ? anc.y : this._getCachedGroundY(c, anc.x, anc.z);
            const hSc = anc.scale || 1.0;
            const rYaw = anc.rotY || 0;
            let hideX = anc.x;
            let hideZ = anc.z;
            let hideY = gY + 0.24;
            if (anc.kind === 'pot') {
              // 돌 틈새 안쪽에 반쯤 묻혀 숨어 있는 아담한 해저 단지 입구(+Z)에서 고개와 다리를 빼꼼 내밀며 은신!
              hideX = anc.x + Math.sin(rYaw) * (0.56 * hSc);
              hideZ = anc.z + Math.cos(rYaw) * (0.56 * hSc);
              hideY = gY + 0.38 * hSc + Math.sin(elapsed * 1.5 + c.phase) * 0.02;
            } else if (anc.kind === 'crevice') {
              const swaySide = Math.sin(elapsed * 0.85 + c.phase) * 0.12;
              hideX = anc.x + Math.sin(rYaw) * (0.64 * hSc) + Math.cos(rYaw) * swaySide;
              hideZ = anc.z + Math.cos(rYaw) * (0.64 * hSc) - Math.sin(rYaw) * swaySide;
              hideY = gY + 0.38 * hSc + Math.sin(elapsed * 1.4 + c.phase) * 0.025;
            } else {
              const isCrustacean = c.spec && (c.spec.shape === 'crab' || c.spec.shape === 'hermit' || c.spec.shape === 'lobster' || c.spec.shape === 'shrimp');
              const nestDrift = isCrustacean ? Math.sin(elapsed * 0.75 + c.phase) * 0.16 : 0.04;
              hideX = anc.x + Math.sin(rYaw) * (0.20 * hSc) + Math.cos(rYaw) * nestDrift;
              hideZ = anc.z + Math.cos(rYaw) * (0.20 * hSc) - Math.sin(rYaw) * nestDrift;
              hideY = gY + (isCrustacean ? 0.18 : 0.12) + Math.sin(elapsed * 1.8 + c.phase) * 0.015;
            }

            curPos.x += (hideX - curPos.x) * Math.min(1, dt * 2.6);
            curPos.y += (hideY - curPos.y) * Math.min(1, dt * 3.0);
            curPos.z += (hideZ - curPos.z) * Math.min(1, dt * 2.6);

            const peekYaw = rYaw + Math.sin(elapsed * 0.7 + c.phase) * 0.24;
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, peekYaw, Math.min(1, dt * 3.2));
            const targetPitch = (anc.kind === 'crevice' || anc.kind === 'pot')
              ? (-0.22 + Math.sin(elapsed * 1.4 + c.phase) * 0.04)
              : 0;
            c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 3.0);
            if (bDistSq > 46 * 46 && c.excitedTimer <= 0) continue;

          } else if (isKelpWindow) {
            const anc = c.kelpClusterAnchor;
            const rdx = anc.x - px;
            const rdz = anc.z - pz;
            const kDistSq = rdx * rdx + rdz * rdz;
            if (kDistSq > 152 * 152) {
              c.root.visible = false;
              continue;
            }
            c._wasDisplaced = true;
            c.root.visible = true;
            c.aiBehavior = isSwimmingTogether ? 'swimming_together' : 'kelp_gathering';

            const kelpBurst = 0.55 + 0.45 * Math.sin(elapsed * 0.95 + c.phase * 1.7);
            curSpeedMult = 0.45 + kelpBurst * 0.75;
            const weaveAng = c.phase * 1.7 + elapsed * (0.34 + (c.copyIdx % 3) * 0.09) * c.dir + Math.sin(elapsed * 0.62 + c.phase) * 0.48;
            // 해초 중앙 줄기에 파묻히지 않고 살랑이는 잎 둘레 바깥쪽 여백을 우아하게 누비도록 반경 확보!
            const weaveR = 1.28 + (c.copyIdx % 3) * 0.62 + Math.sin(elapsed * 0.85 + c.phase) * 0.32;
            const hoverX = anc.x + Math.cos(weaveAng) * weaveR + avX;
            const hoverZ = anc.z + Math.sin(weaveAng) * weaveR + avZ;
            const gY = this._getCachedGroundY(c, hoverX, hoverZ);
            const hoverY = Math.min(-1.25, Math.max(gY + 0.85, gY + 1.45 + (c.copyIdx % 3) * 0.58 + Math.sin(elapsed * 1.05 + c.phase) * 0.38 + avY));

            const prevX = curPos.x;
            const prevZ = curPos.z;
            const kRate = Math.min(1, dt * (1.5 + kelpBurst * 1.4));
            curPos.x += (hoverX - curPos.x) * kRate;
            curPos.y += (hoverY - curPos.y) * kRate;
            curPos.z += (hoverZ - curPos.z) * kRate;

            const mdx = curPos.x - prevX;
            const mdz = curPos.z - prevZ;
            const tangentYaw = (mdx * mdx + mdz * mdz > 0.00002)
              ? Math.atan2(mdx, mdz)
              : Math.atan2(-Math.sin(weaveAng) * c.dir, Math.cos(weaveAng) * c.dir);
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, tangentYaw, Math.min(1, dt * 3.5));
            c.root.rotation.x *= 0.88;
            if (kDistSq > 46 * 46 && c.excitedTimer <= 0) continue;

          } else if (isCoralWindow) {
            const anc = coralAnc;
            const rdx = anc.x - px;
            const rdz = anc.z - pz;
            const cDistSq = rdx * rdx + rdz * rdz;
            if (cDistSq > 156 * 156) {
              c.root.visible = false;
              continue;
            }
            c._wasDisplaced = true;
            c.root.visible = true;
            c.aiBehavior = isSwimmingTogether ? 'swimming_together' : (c.coralClusterAnchor ? 'coral_gathering' : 'resting');

            const nibblePulse = Math.sin(elapsed * 1.15 + c.phase) + 0.55 * Math.cos(elapsed * 1.85 + c.phase * 1.4);
            curSpeedMult = nibblePulse > 0.15 ? 1.15 : 0.36;
            const swirlAng = c.phase * 2.1 + elapsed * (0.42 + (c.copyIdx % 3) * 0.10) * c.dir + Math.sin(elapsed * 0.78 + c.phase) * 0.52;
            const swirlR = 1.18 + (c.copyIdx % 4) * 0.48 + Math.sin(elapsed * 1.1 + c.phase) * 0.28;
            const hoverX = anc.x + Math.cos(swirlAng) * swirlR + avX;
            const hoverZ = anc.z + Math.sin(swirlAng) * swirlR + avZ;
            const gY = this._getCachedGroundY(c, hoverX, hoverZ);
            const hoverY = Math.min(-1.25, Math.max(gY + 0.78, (anc.y || gY + 0.85) + 0.34 + (c.copyIdx % 3) * 0.26 + Math.sin(elapsed * 1.35 + c.phase) * 0.20 + avY));

            const prevX = curPos.x;
            const prevZ = curPos.z;
            const cRate = Math.min(1, dt * (1.4 + curSpeedMult * 1.1));
            curPos.x += (hoverX - curPos.x) * cRate;
            curPos.y += (hoverY - curPos.y) * cRate;
            curPos.z += (hoverZ - curPos.z) * cRate;

            const mdx = curPos.x - prevX;
            const mdz = curPos.z - prevZ;
            const swirlYaw = (mdx * mdx + mdz * mdz > 0.00002)
              ? Math.atan2(mdx, mdz)
              : Math.atan2(-Math.sin(swirlAng) * c.dir, Math.cos(swirlAng) * c.dir);
            c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, swirlYaw, Math.min(1, dt * 3.6));
            c.root.rotation.x *= 0.88;
            if (cDistSq > 46 * 46 && c.excitedTimer <= 0) continue;

          } else if (c._inAbyssRealm && !isBuddy && !c._isRiddenByLocalPlayer) {
            // [v656] 모빌 원궤도 폐기 -> 심해 전용 3D 자유 유영 & 동반 유영 통합 AI
            c.root.visible = true;
            if (!c._abyssVel) c._abyssVel = { x: 0, y: 0, z: 0 };
            if (!c._abyssWp) this._pickNextAbyssWaypoint(c);

            const vel = c._abyssVel;
            const shAbyss = (c.spec && c.spec.shape) || '';
            const sidAbyss = (c.spec && c.spec.id) || '';
            const isBeingObservedOnly = Boolean(
              !isSwimmingTogether &&
              !isSchoolWithSwimPartner &&
              playerState &&
              (playerState.followingCreature === c || playerState.observingCreature === c)
            );

            if (isBeingObservedOnly) {
              // 1) 단순 클릭 접근·관찰 중: 제자리에서 빠르게 감쇠 호버링하며 1.2m 이상 거리일 때만 다이버를 잔잔히 응시
              curSpeedMult = 0.22;
              c._curSpeedMult = 0.22;
              c.aiBehavior = 'hovering';
              const damp = Math.max(0, 1.0 - dt * 5.5);
              vel.x *= damp;
              vel.y *= damp;
              vel.z *= damp;
              curPos.x += vel.x * dt;
              curPos.y += Math.sin(elapsed * 1.45 + c.phase) * 0.10 * dt;
              curPos.z += vel.z * dt;
              const curGY = this._getCachedGroundY(c, curPos.x, curPos.z);
              curPos.y = Math.min(-13.2, Math.max(curGY + 0.85, curPos.y));

              const lookDx = px - curPos.x;
              const lookDz = pz - curPos.z;
              if (lookDx * lookDx + lookDz * lookDz >= 1.2 * 1.2) {
                const faceYaw = Math.atan2(lookDx, lookDz);
                c._travelYaw = this._lerpAngleY(typeof c._travelYaw === 'number' ? c._travelYaw : c.root.rotation.y, faceYaw, Math.min(1, dt * 2.6));
                c.root.rotation.y = c._travelYaw;
              }
              c.root.rotation.x += (0 - c.root.rotation.x) * Math.min(1, dt * 4.2);
              c._bankRoll = (c._bankRoll || 0) * 0.85;
            } else {
              if (isSwimmingTogether || isSchoolWithSwimPartner) {
                c._abyssHoverTimer = 0;
              }

              if ((c._abyssHoverTimer || 0) > 0) {
                // 목적지 도착 후 멈칫 호버링(Hover Pause: 1.8 ~ 3.6초)
                c._abyssHoverTimer -= dt;
                curSpeedMult = 0.25;
                c._curSpeedMult = 0.25;
                c.aiBehavior = 'hovering';
                const damp = Math.max(0, 1.0 - dt * 2.8);
                vel.x *= damp;
                vel.y *= damp;
                vel.z *= damp;
                curPos.x += vel.x * dt + avX * dt * 1.6;
                curPos.y += Math.sin(elapsed * 1.55 + c.phase) * 0.14 * dt + avY * dt * 1.4;
                curPos.z += vel.z * dt + avZ * dt * 1.6;

                const curGY = this._getCachedGroundY(c, curPos.x, curPos.z);
                curPos.y = Math.min(-13.2, Math.max(curGY + 0.85, curPos.y));
                c.root.rotation.x += (Math.sin(elapsed * 1.1 + c.phase) * 0.04 - c.root.rotation.x) * Math.min(1, dt * 3.0);
                c._bankRoll = (c._bankRoll || 0) * 0.88;

                if (c._abyssHoverTimer <= 0) {
                  c._abyssHoverTimer = 0;
                  this._pickNextAbyssWaypoint(c);
                }
              } else {
                // 2) 자유 유영 및 [함께 유영] 3D 곡선 조향 & 난파선 외벽 완벽 우회
                c._abyssWpTimer = (typeof c._abyssWpTimer === 'number' ? c._abyssWpTimer : 9.0) - dt;
                let wp = c._abyssWp;
                let dx = wp.x - curPos.x;
                let dy = wp.y - curPos.y;
                let dz = wp.z - curPos.z;
                let d = Math.hypot(dx, dy, dz);

                if (d < (isSwimmingTogether ? 2.8 : 1.8) || c._abyssWpTimer <= 0) {
                  const canHoverPause = !isSwimmingTogether && !isSchoolWithSwimPartner && (
                    sidAbyss === 'barreleye' ||
                    sidAbyss === 'dumbooctopus' ||
                    sidAbyss === 'combjelly' ||
                    sidAbyss === 'angler'
                  );
                  if (d < 1.8 && canHoverPause && Math.random() < 0.45) {
                    c._abyssHoverTimer = 1.8 + Math.random() * 1.8;
                  }
                  this._pickNextAbyssWaypoint(c);
                  wp = c._abyssWp;
                  dx = wp.x - curPos.x;
                  dy = wp.y - curPos.y;
                  dz = wp.z - curPos.z;
                  d = Math.hypot(dx, dy, dz) || 1.0;
                }

                const isBellCephalopod = shAbyss === 'dumbo' || shAbyss === 'vampiresquid';
                const bellBaseFreq = shAbyss === 'vampiresquid' ? 0.48 : 0.54;
                const bellPhaseT = typeof c.tailPhaseAcc === 'number' ? c.tailPhaseAcc : (elapsed * 3.0 + c.phase);
                const bellFluidThrust = isBellCephalopod
                  ? this._getCephalopodBellWave(bellPhaseT * bellBaseFreq)
                  : 0;
                const pulseMod = (isSwimmingTogether || isSchoolWithSwimPartner)
                  ? (1.55 + 0.12 * Math.sin(elapsed * 1.2 + c.phase))
                  : (isBellCephalopod
                      ? (0.86 + 0.24 * bellFluidThrust)
                      : (0.82 + 0.24 * Math.sin(elapsed * 0.72 + c.phase)));
                curSpeedMult = pulseMod;
                c._curSpeedMult = curSpeedMult;
                c.aiBehavior = isSwimmingTogether ? 'swimming_together' : (isSchoolWithSwimPartner ? 'schooling' : 'cruising');

                const invD = 1.0 / Math.max(0.05, d);
                const ux = dx * invD;
                const uy = dy * invD;
                const uz = dz * invD;

                const hLen = Math.hypot(ux, uz) || 1.0;
                const perpX = -uz / hLen;
                const perpZ = ux / hLen;
                const sWeave = Math.sin(elapsed * 0.55 + c.phase) * (isSwimmingTogether ? 0.20 : 0.28);
                const vWeave = Math.cos(elapsed * 0.44 + c.phase * 1.3) * (isSwimmingTogether ? 0.08 : 0.12);

                const cruiseSpd = isSwimmingTogether
                  ? 3.15
                  : (isSchoolWithSwimPartner ? 3.05 : Math.max(0.54, (c.speed || 0.36) * 2.25) * curSpeedMult);
                const tvx = (ux + perpX * sWeave) * cruiseSpd + avX * 1.8;
                const tvy = (uy + vWeave) * cruiseSpd * (isSwimmingTogether ? 0.55 : 0.74) + avY * 1.4;
                const tvz = (uz + perpZ * sWeave) * cruiseSpd + avZ * 1.8;

                const steerRate = Math.min(1, dt * (isSwimmingTogether ? 1.35 : 1.65));
                vel.x += (tvx - vel.x) * steerRate;
                vel.y += (tvy - vel.y) * steerRate;
                vel.z += (tvz - vel.z) * steerRate;

                curPos.x += vel.x * dt;
                curPos.y += vel.y * dt;
                curPos.z += vel.z * dt;

                // 심해 해구 외벽 반경 & 해저/천장 안전 클램프
                const radNow = Math.hypot(curPos.x, curPos.z);
                if (radNow > 31.5) {
                  const pullAng = Math.atan2(curPos.z, curPos.x);
                  curPos.x = Math.cos(pullAng) * 31.5;
                  curPos.z = Math.sin(pullAng) * 31.5;
                  this._pickNextAbyssWaypoint(c);
                }
                const curGY = this._getCachedGroundY(c, curPos.x, curPos.z);
                const minFloor = curGY + (sidAbyss === 'blobfish' && !isSwimmingTogether ? 0.52 : 0.95);
                if (curPos.y < minFloor) {
                  curPos.y = minFloor;
                  if (vel.y < 0) vel.y *= -0.35;
                } else if (curPos.y > -13.5) {
                  curPos.y = -13.5;
                  if (vel.y > 0) vel.y *= -0.35;
                }

                // 3) 난파선 외벽 완벽 우회
                if (
                  this.world &&
                  typeof this.world.resolveAbyssShipwreckCollision === 'function' &&
                  this.world.resolveAbyssShipwreckCollision(curPos, Math.max(0.55, sizeScale * 0.48))
                ) {
                  const outDx = curPos.x;
                  const outDz = curPos.z + 3.5;
                  const outLen = Math.hypot(outDx, outDz) || 1.0;
                  vel.x = (outDx / outLen) * cruiseSpd * 0.85;
                  vel.z = (outDz / outLen) * cruiseSpd * 0.85;
                  this._pickNextAbyssWaypoint(c);
                }

                const mHorizSq = vel.x * vel.x + vel.z * vel.z;
                const prevTravelYaw = typeof c._travelYaw === 'number' ? c._travelYaw : c.root.rotation.y;
                const desiredYaw = mHorizSq > 0.0004 ? Math.atan2(vel.x, vel.z) : prevTravelYaw;
                c._travelYaw = this._lerpAngleY(prevTravelYaw, desiredYaw, Math.min(1, dt * 3.4));

                let yawStep = c._travelYaw - prevTravelYaw;
                while (yawStep > Math.PI) yawStep -= Math.PI * 2;
                while (yawStep < -Math.PI) yawStep += Math.PI * 2;

                const isBodySwayAbyssFish =
                  shAbyss !== 'jellyfish' && shAbyss !== 'combjelly' &&
                  shAbyss !== 'octopus' && shAbyss !== 'dumbo' &&
                  shAbyss !== 'vampiresquid' && shAbyss !== 'squid';
                const tailPhasePreview = typeof c.tailPhaseAcc === 'number' ? c.tailPhaseAcc : c.phase;
                const headRecoil = isBodySwayAbyssFish ? (-Math.sin(tailPhasePreview) * 0.020) : 0;
                c.root.rotation.y = c._travelYaw + headRecoil;

                if (shAbyss !== 'jellyfish' && shAbyss !== 'combjelly') {
                  const targetBank = Math.max(-0.24, Math.min(0.24, -yawStep / Math.max(0.01, dt) * 0.15));
                  c._bankRoll = (c._bankRoll || 0) + (targetBank - (c._bankRoll || 0)) * Math.min(1, dt * 4.5);
                } else {
                  c._bankRoll = 0;
                }

                const targetPitch = (shAbyss === 'jellyfish' || shAbyss === 'combjelly')
                  ? Math.sin(elapsed * 0.8 + c.phase) * 0.06
                  : (mHorizSq > 0.0004
                      ? Math.max(-0.32, Math.min(0.32, -Math.atan2(vel.y, Math.sqrt(mHorizSq)) * 0.65))
                      : 0);
                c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 4.2);
              }
            }
          } else {
            if (c._wasDisplaced) {
              c._wasDisplaced = false;
              const ox = c.centerOffset ? c.centerOffset.x : 0;
              const oz = c.centerOffset ? c.centerOffset.z : 0;
              const rx = curPos.x - ox;
              const rz = curPos.z - oz;
              if (rx * rx + rz * rz > 1.0) {
                c.angle = Math.atan2(rz, rx);
                c._needsOrbitSyncFromPos = true;
                c._needsAngleOffsetSync = true;
              }
            }

            // 5대 자연 유영 아키타입별 불규칙 속도 변조
            const style = c.swimStyle || 'cruiser';
            if (style === 'darter') {
              const sWave = Math.sin(elapsed * (c.surgeFreq1 || 1.4) + c.phase) + 0.65 * Math.sin(elapsed * (c.surgeFreq2 || 2.2) + c.phase * 1.7);
              curSpeedMult = sWave > 0.22 ? (1.28 + (sWave - 0.22) * 0.62) : 0.26;
            } else if (style === 'sprinter') {
              const sWave = 0.5 * (Math.sin(elapsed * (c.surgeFreq1 || 0.45) + c.phase) + Math.cos(elapsed * (c.surgeFreq2 || 0.72) + c.phase * 1.3));
              curSpeedMult = 1.06 + sWave * 0.44;
            } else if (style === 'drifter') {
              const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.08 + c.phase);
              curSpeedMult = 0.28 + pulse * pulse * 0.74;
            } else if (style === 'glider') {
              curSpeedMult = 0.92 + Math.sin(elapsed * 0.24 + c.phase) * 0.20;
            } else {
              curSpeedMult = 0.86 + 0.34 * Math.sin(elapsed * (c.surgeFreq1 || 0.42) + c.phase) + 0.20 * Math.cos(elapsed * (c.surgeFreq2 || 0.68) + c.phase * 1.4);
            }
            if (isSchoolWithSwimPartner) {
              curSpeedMult = Math.max(1.95, curSpeedMult * 1.9);
            }
            c._curSpeedMult = curSpeedMult;

            const specBaseScale = (c.spec && c.spec.sizeScale) ? c.spec.sizeScale : sizeScale;
            const isOceanDietNow = Boolean(window.Game && window.Game.FEATURES && window.Game.FEATURES.oceanRideAndFantasyBiome);
            const isWildLargeDeep = !isSchoolWithSwimPartner && !c._hasSwumWithPlayer && !c.isBuddy && !c.isAmbientRealmCreature && !c._inAbyssRealm && !c._inBlueHole && c.spec.shape !== 'penguin' && !this._isCoastalWildShowcaseSpecies(c.spec) && (
              isOceanDietNow
                ? this._isPelagicOrDeepSpecies(c.spec, specBaseScale, sizeScale)
                : (sizeScale >= 1.55 || specBaseScale >= 1.55 || c.spec.shape === 'manta')
            );
            const isWildDeepGiant = isOceanDietNow && isWildLargeDeep && this._isDeepGiantSpecies(c.spec, specBaseScale, sizeScale);
            const curGroundAtPos = this._getCachedGroundY(c, curPos.x, curPos.z);
            const minWildOrbitR = c._inAbyssRealm
              ? 1.8
              : ((isSwimmingTogether || c._hasSwumWithPlayer)
                  ? (c.centerOffset ? 5.5 : (curGroundAtPos < -1.15 ? 22.5 : 25.5))
                  : (isWildLargeDeep
                      ? (isOceanDietNow ? (isWildDeepGiant ? 56.5 : 50.5) : (specBaseScale >= 3.0 ? 54.0 : 49.5))
                      : (c._inBlueHole ? 1.8 : (c.centerOffset ? 5.5 : 25.0))));
            const maxOrbitCap = c._inAbyssRealm ? 33.5 : (c._hasSwumWithPlayer ? 148.0 : 82.0);
            const fHarm = c.ambientFreq2 || 2;

            // [v678 핵심] 반드시 denom / syncedAngle 계산보다 먼저 현재 좌표 기준 c.orbitR을 역산하여 다음 프레임 denom*elapsed 각도 폭발을 원천 차단!
            if (c._needsOrbitSyncFromPos) {
              c._needsOrbitSyncFromPos = false;
              const ox = c.centerOffset ? c.centerOffset.x : 0;
              const oz = c.centerOffset ? c.centerOffset.z : 0;
              const curRad = Math.hypot(curPos.x - ox, curPos.z - oz);
              const preRadWave = Math.sin((c.angle || 0) * fHarm + c.phase) * (c.wanderR1 || 1.8)
                + Math.cos(elapsed * 0.29 + c.phase * 1.9) * (c.wanderR2 || 0.9);
              c.orbitR = Math.max(minWildOrbitR, Math.min(maxOrbitCap, curRad - preRadWave));
            }

            const activeCruiseRadius = Math.max(minWildOrbitR, c.orbitR);
            const angularVel = isSchoolWithSwimPartner
              ? ((3.85 * (0.94 + 0.12 * Math.sin(elapsed * 1.6 + c.phase))) * c.dir) / Math.max(4.2, activeCruiseRadius)
              : ((c.speed * curSpeedMult) * c.dir) / Math.max(4.5, c.orbitR * 0.32);
            const denom = Math.max(4.5, c.orbitR * 0.32);
            let meanMult = 0.86;
            let waveInt = 0;
            if (style === 'darter') {
              meanMult = 1.06;
              const f1 = c.surgeFreq1 || 0.45;
              const f2 = c.surgeFreq2 || 0.72;
              waveInt = 0.22 * (-Math.cos(elapsed * f1 + c.phase) / f1 + Math.sin(elapsed * f2 + c.phase * 1.3) / f2);
            } else if (style === 'drifter') {
              meanMult = 0.5575;
              waveInt = 0.185 * (-Math.cos(elapsed * 1.08 + c.phase) / 1.08);
            } else if (style === 'glider') {
              meanMult = 0.92;
              waveInt = -0.20 * Math.cos(elapsed * 0.24 + c.phase) / 0.24;
            } else {
              meanMult = 0.86;
              const f1 = c.surgeFreq1 || 0.42;
              const f2 = c.surgeFreq2 || 0.68;
              waveInt = -0.34 * Math.cos(elapsed * f1 + c.phase) / f1 + 0.20 * Math.sin(elapsed * f2 + c.phase * 1.4) / f2;
            }
            const syncedAngle = (c.baseAngle !== undefined ? c.baseAngle : c.angle) + ((c.speed * c.dir) / denom) * (meanMult * elapsed + waveInt);
            if (c._needsAngleOffsetSync) {
              c._needsAngleOffsetSync = false;
              c._swimPartnerAngleOffset = c.angle - syncedAngle;
            }
            // [v678 핵심] 유영 중이거나 한 번이라도 플레이어와 함께 유영한 생물은 서버 누적 초(elapsed) 곱셈식 대신 순수 연속 각속도 적분으로만 전진 (각도 점프 0.0000 보장!)
            if (isSchoolWithSwimPartner || c._hasSwumWithPlayer) {
              c.angle += angularVel * dt;
              c._swimPartnerAngleOffset = c.angle - syncedAngle;
            } else {
              c.angle = syncedAngle + (c._swimPartnerAngleOffset || 0);
            }

            const radWave = Math.sin(c.angle * fHarm + c.phase) * (c.wanderR1 || 1.8)
              + Math.cos(elapsed * 0.29 + c.phase * 1.9) * (c.wanderR2 || 0.9);
            const dynR = Math.min(
              c._inAbyssRealm ? 35.0 : (c._hasSwumWithPlayer ? 155.0 : 92.0),
              Math.max(
                minWildOrbitR,
                c.orbitR + radWave
              )
            );

            let cx = (c.centerOffset ? c.centerOffset.x + Math.cos(c.angle) * dynR : Math.cos(c.angle) * dynR) + avX;
            let cz = (c.centerOffset ? c.centerOffset.z + Math.sin(c.angle) * dynR : Math.sin(c.angle) * dynR) + avZ;
            if (isSchoolWithSwimPartner && this.world && this.world.iceberg) {
              const ice = this.world.iceberg;
              const minIceClear = (ice.radius || 7.8) + 3.2;
              const idx = cx - ice.x;
              const idz = cz - ice.z;
              const idist = Math.hypot(idx, idz);
              if (idist < minIceClear) {
                const iAng = idist > 0.05 ? Math.atan2(idz, idx) : 0.74;
                cx = ice.x + Math.cos(iAng) * minIceClear;
                cz = ice.z + Math.sin(iAng) * minIceClear;
              }
            }

            const dx = cx - px;
            const dz = cz - pz;
            const distSq = dx * dx + dz * dz;
            const baseCullDist = sizeScale >= 2.1 ? 182 : 162;
            const cullDist = c._hasSwumWithPlayer ? Math.max(baseCullDist, 220) : baseCullDist;
            if (!isSchoolWithSwimPartner && distSq > cullDist * cullDist) {
              c.root.visible = false;
              continue;
            }
            c.root.visible = true;

            let gY = this._getCachedGroundY(c, cx, cz);
            if (!c._inAbyssRealm && (isSwimmingTogether || c._hasSwumWithPlayer) && !c.centerOffset && gY > -1.45) {
              // 2.5초 뒤 갑자기 +11m 점프시키던 루프를 폐기하고 언제나 초당 2.2m 이하로 부드럽게 깊은 물 쪽으로 유도
              const pushAng = Math.atan2(cz, cx);
              const gentleR = Math.hypot(cx, cz) + dt * 2.2;
              cx = Math.cos(pushAng) * gentleR;
              cz = Math.sin(pushAng) * gentleR;
              gY = this._getCachedGroundY(c, cx, cz);
              c.orbitR = Math.max(c.orbitR, gentleR - radWave);
            }
            const partnerAtSurface = Boolean(!c._inAbyssRealm && isSchoolWithSwimPartner && playerState && playerState.waterState === 'surface');
            const isDolphinVertWave = Boolean(!c._inAbyssRealm && c.spec && (c.spec.shape === 'dolphin' || c.spec.shape === 'porpoise'));
            const dynYOff = isDolphinVertWave
              ? (Math.sin(elapsed * 0.92 + c.phase) * 0.78 + Math.sin(elapsed * 0.44 + c.phase * 1.7) * 0.35 + avY)
              : (Math.sin(elapsed * (c.ambientVertFreq || 0.50) + c.phase) * (c.wanderY || 0.65)
                + Math.cos(elapsed * 0.26 + c.phase * 2.1) * 0.34
                + avY);
            if (c._syncBaseDepthFromCurrentY) {
              c._syncBaseDepthFromCurrentY = false;
              c.baseDepth = curPos.y - dynYOff;
            }
            let cy = c.baseDepth;
            if (c.spec.shape === 'seabird') {
              // 괭이갈매기 등 수면 바닷새는 함께 유영 중이거나 유영 이후에도 잠수하지 않고 항상 물 위(수면)에 떠서 유영!
              cy = 0.06 + Math.sin(elapsed * 2.0 + c.phase) * 0.04;
              c.baseDepth = cy;
            } else if (isSwimmingTogether && !partnerAtSurface) {
              // 해저 바닥 여유 높이(gY + minFloorClear)가 항상 최우선 적용되도록 Math.max를 바깥쪽에 배치!
              const minFloorClear = Math.max(0.95, 0.75 + (sizeScale > 1.8 ? sizeScale * 0.34 : sizeScale * 0.15));
              const maxSurfClear = c._inAbyssRealm ? -11.8 : (-0.82 - Math.min(0.45, sizeScale * 0.24));
              const holdDepth = Number.isFinite(c._swimStartDepth) ? c._swimStartDepth : (Number.isFinite(py) ? py : c.baseDepth);
              const gentleBob = Math.sin(elapsed * 1.6 + c.phase) * 0.16;
              cy = Math.max(gY + minFloorClear, Math.min(maxSurfClear, holdDepth + gentleBob));
              c.baseDepth = cy - dynYOff;
            } else if (partnerAtSurface) {
              const minFloorClear = 0.65 + (sizeScale > 1.8 ? sizeScale * 0.34 : 0);
              const surfSwimY = -0.62 - Math.min(0.55, sizeScale * 0.16) + Math.sin(elapsed * 1.9 + c.phase) * 0.10;
              cy = Math.max(gY + minFloorClear, surfSwimY);
              if (isSwimmingTogether) c.baseDepth = cy - dynYOff;
            } else if (c.depthZone === 'benthic' && !c.isAmbientRealmCreature && !c._inAbyssRealm && !c._hasSwumWithPlayer) {
              cy = Math.min(-0.72, gY + 0.34);
            } else if (c.depthZone === 'surface' && !c.isAmbientRealmCreature && !c._inAbyssRealm && !c._hasSwumWithPlayer) {
              cy = -0.42 + Math.sin(elapsed * 1.8 + c.phase) * 0.08;
            } else {
              const minFloorClear = 0.72 + (sizeScale > 1.8 ? sizeScale * 0.48 : 0);
              const maxSurfClear = c._inAbyssRealm
                ? -11.8
                : (isWildLargeDeep
                    ? (-6.8 - sizeScale * 0.68)
                    : (-0.82 - sizeScale * 0.36));
              cy = Math.max(gY + minFloorClear, Math.min(maxSurfClear, c.baseDepth + dynYOff));
            }

            const prevX = curPos.x;
            const prevY = curPos.y;
            const prevZ = curPos.z;
            if ((c._postSwimSmoothTimer || 0) > 0) {
              c._postSwimSmoothTimer = Math.max(0, c._postSwimSmoothTimer - dt);
            }
            const snapDistSq = (cx - curPos.x) * (cx - curPos.x) + (cz - curPos.z) * (cz - curPos.z);
            if (!c._posSyncedOnce || (!c._hasSwumWithPlayer && (c._postSwimSmoothTimer || 0) <= 0 && snapDistSq > 18.0 * 18.0)) {
              c._posSyncedOnce = true;
              curPos.set(cx, cy, cz);
              const initNextA = c.angle + (c.dir > 0 ? 0.05 : -0.05);
              c.root.rotation.y = Math.atan2(
                Math.cos(initNextA) - Math.cos(c.angle),
                Math.sin(initNextA) - Math.sin(c.angle)
              );
            } else {
              const moveAlpha = Math.min(1, dt * (isSchoolWithSwimPartner ? 7.8 : (style === 'glider' ? 2.4 : (style === 'darter' ? 4.6 : 3.4))));
              curPos.x += (cx - curPos.x) * moveAlpha;
              curPos.y += (cy - curPos.y) * moveAlpha;
              curPos.z += (cz - curPos.z) * moveAlpha;
            }
            if (this.activeSpace === 'public' && !c.isAmbientRealmCreature && c.spec && c.spec.shape !== 'seabird' && !c.penguinOnIce) {
              const curR = Math.hypot(curPos.x, curPos.z);
              const curGYHere = this._getCachedGroundY(c, curPos.x, curPos.z);
              const deepEnoughHere = c._hasSwumWithPlayer && curGYHere < -1.15;
              const minSeaR = deepEnoughHere ? 22.2 : Math.max(25.0, 22.8 + sizeScale * 1.4);
              if (curR < minSeaR) {
                const pushA = curR > 0.01 ? Math.atan2(curPos.z, curPos.x) : (c.angle || 0);
                if (c._hasSwumWithPlayer && curGYHere < -0.65) {
                  const nextR = Math.min(minSeaR, curR + dt * 2.4);
                  curPos.x = Math.cos(pushA) * nextR;
                  curPos.z = Math.sin(pushA) * nextR;
                } else {
                  curPos.x = Math.cos(pushA) * minSeaR;
                  curPos.z = Math.sin(pushA) * minSeaR;
                }
              }
            }
            if (c.spec && c.spec.shape !== 'seabird') {
              const curGY = this._getCachedGroundY(c, curPos.x, curPos.z);
              const hardFloor = curGY + ((isSwimmingTogether || c._hasSwumWithPlayer) ? 0.85 : 0.34);
              if (curPos.y < hardFloor) {
                curPos.y = hardFloor;
              }
            }

            c.aiBehavior = isSwimmingTogether ? 'swimming_together' : (c.isSchoolLeader ? 'schooling' : 'cruising');
            const mdx = curPos.x - prevX;
            const mdy = curPos.y - prevY;
            const mdz = curPos.z - prevZ;
            const mHorizSq = mdx * mdx + mdz * mdz;
            const nextA = c.angle + (c.dir > 0 ? 0.05 : -0.05);
            const fallbackYaw = Math.atan2(
              Math.cos(nextA) - Math.cos(c.angle),
              Math.sin(nextA) - Math.sin(c.angle)
            );
            const cruiseYaw = mHorizSq > 0.000025 ? Math.atan2(mdx, mdz) : fallbackYaw;
            const prevTravelYaw = typeof c._travelYaw === 'number' ? c._travelYaw : c.root.rotation.y;
            const yawRate = style === 'glider' ? 3.2 : 5.4;
            c._travelYaw = this._lerpAngleY(prevTravelYaw, cruiseYaw, Math.min(1, dt * yawRate));

            let yawStep = c._travelYaw - prevTravelYaw;
            while (yawStep > Math.PI) yawStep -= Math.PI * 2;
            while (yawStep < -Math.PI) yawStep += Math.PI * 2;

            // 어류·상어류가 꼬리를 좌우로 칠 때 머리와 몸통도 위상차를 두고 반작용 S-곡선으로 유연하게 휘어지도록 구현!
            const shForSway = (c.spec && c.spec.shape) || '';
            const isBodySwayFish = !c.isCetacean && !isPenguin &&
              shForSway !== 'manta' && shForSway !== 'ray' && shForSway !== 'turtle' &&
              shForSway !== 'jellyfish' && shForSway !== 'combjelly' && shForSway !== 'clione' && shForSway !== 'seabird' &&
              shForSway !== 'crab' && shForSway !== 'hermit' && shForSway !== 'lobster' &&
              shForSway !== 'shrimp' && shForSway !== 'octopus' && shForSway !== 'dumbo' && shForSway !== 'vampiresquid' &&
              shForSway !== 'squid' && shForSway !== 'cuttlefish';
            const tailPhasePreview = typeof c.tailPhaseAcc === 'number' ? c.tailPhaseAcc : c.phase;
            const headRecoilAmp = isBodySwayFish
              ? (0.022 + Math.min(0.020, curSpeedMult * 0.012)) * (shForSway === 'whaleshark' || sizeScale >= 2.0 ? 0.55 : 1.0)
              : 0;
            const headRecoilYaw = headRecoilAmp > 0 ? -Math.sin(tailPhasePreview) * headRecoilAmp : 0;
            c.root.rotation.y = c._travelYaw + headRecoilYaw;

            if (c.spec.shape !== 'jellyfish' && c.spec.shape !== 'combjelly' && c.spec.shape !== 'clione') {
              const isDolphinBank = (shForSway === 'dolphin' || shForSway === 'porpoise');
              const maxBank = isDolphinBank ? 0.34 : 0.26;
              const bankGain = isDolphinBank ? 0.22 : 0.16;
              const turnBank = Math.max(-maxBank, Math.min(maxBank, -yawStep / Math.max(0.01, dt) * bankGain));
              c._bankRoll = turnBank;
            }

            const isDolphinPitch = (shForSway === 'dolphin' || shForSway === 'porpoise');
            let dolphinGlidePreview = 1.0;
            if (isDolphinPitch) {
              const gCycP = ((tailPhasePreview / (Math.PI * 2)) % 4.0 + 4.0) % 4.0;
              dolphinGlidePreview = gCycP < 2.8
                ? 1.0
                : (0.34 + 0.66 * Math.pow(Math.cos(((gCycP - 2.8) / 1.2) * Math.PI), 2));
            }
            const cetaceanPitchWave = c.isCetacean
              ? (isDolphinPitch
                  ? Math.sin(tailPhasePreview + 1.25) * 0.088 * dolphinGlidePreview
                  : Math.sin(tailPhasePreview + 1.18) * 0.056 * (c.effectiveScale >= 4.5 ? 0.72 : 1.0))
              : 0;
            const rayLiftPitchWave = (shForSway === 'manta' || shForSway === 'ray')
              ? Math.sin(tailPhasePreview * 0.60 - 0.35) * 0.048
              : (shForSway === 'turtle' ? Math.sin(tailPhasePreview * 0.42) * 0.048 : 0);
            const targetPitch = (c.spec.shape === 'jellyfish' || c.spec.shape === 'combjelly' || c.spec.shape === 'clione')
              ? Math.sin(elapsed * 0.8 + c.phase) * 0.06
              : (mHorizSq > 0.000025
                  ? Math.max(-0.34, Math.min(0.34, -Math.atan2(mdy, Math.sqrt(mHorizSq)) * 0.68)) + cetaceanPitchWave + rayLiftPitchWave
                  : (cetaceanPitchWave + rayLiftPitchWave));
            c.root.rotation.x += (targetPitch - c.root.rotation.x) * Math.min(1, dt * 4.8);

            // 3단 거리별 관절 애니메이션 LOD
            const animCutoff = (c._inAbyssRealm || sizeScale >= 2.1 || c.isCetacean) ? 98 : 52;
            if (distSq > animCutoff * animCutoff && c.excitedTimer <= 0) continue;
            if (!c._inAbyssRealm && !c.isCetacean && sizeScale < 2.0 && distSq > 32 * 32 && c.excitedTimer <= 0) {
              c._lodTick = ((c._lodTick || 0) + 1) & 1;
              if (c._lodTick === 1) continue;
            }
          }
        }
        }
      }

      if (c.excitedTimer > 0) {
        c.excitedTimer -= dt;
        c.spinAngle += dt * 9.0;
        const fade = Math.min(1, Math.max(0, c.excitedTimer) / 0.6);
        c.root.rotation.z = Math.sin(c.spinAngle) * 0.22 * fade;
        if (c.excitedTimer <= 0) c.root.rotation.z = 0;
      } else if (!isPenguin && !c._isRiddenByLocalPlayer && typeof c._wildRollOverride !== 'number') {
        const desiredRoll = c._bankRoll || 0;
        if (Math.abs(desiredRoll) > 0.001) {
          c.root.rotation.z += (desiredRoll - c.root.rotation.z) * Math.min(1, dt * 6.0);
        } else if (c.root.rotation.z !== 0) {
          c.root.rotation.z *= 0.85;
          if (Math.abs(c.root.rotation.z) < 0.002) c.root.rotation.z = 0;
        }
      }

      // 화면 밖(프러스텀 컬링됨) 생물은 불필요한 지느러미·척추·촉수 삼각함수 연산 생략
      if (this.activeSpace === 'public' && c._wasCulledVisible === false && !isBuddy && !isSwimmingTogether) {
        continue;
      }

      // 추진 속도와 유기적으로 맞물리는 꼬리·척추 파동·날개·해파리 갓·장어 파동·촉수 애니메이션!
      const anim = c.anim;
      const isPlayerBreachingNow = Boolean(c._isRiddenByLocalPlayer && c.root.position.y > -0.25);
      const baseSwimFreq = c.isCetacean
        ? (c.effectiveScale >= 4.0 ? 1.85 : (c.effectiveScale >= 2.4 ? 2.45 : 3.25))
        : (2.6 + c.speed * 4.6);
      // 박차고 나아갈 때(curSpeedMult 상승 또는 유저 점프 중) 꼬리 진동수가 탄력 있게 빨라지고 활강 시 부드럽게 이완
      const freqDrive = (0.38 + Math.pow(Math.max(0.2, curSpeedMult), 1.15) * 0.68) * (isPlayerBreachingNow ? 1.55 : 1.0);
      c.tailPhaseAcc = (typeof c.tailPhaseAcc === 'number' ? c.tailPhaseAcc : c.phase)
        + dt * baseSwimFreq * freqDrive;
      const t = c.tailPhaseAcc;

      if (c.isCetacean) {
        // 해양포유류 전용: 돌고래 킥-앤-글라이드(Kick & Glide) + 머리~허리~꼬리자루~꼬리날개 5단 연속 전신 종파동!
        const isDolphinLike = Boolean(c.spec && (c.spec.shape === 'dolphin' || c.spec.shape === 'porpoise'));
        const spineAmp = (c.effectiveScale >= 4.5 ? 0.86 : 1.0) * (isPlayerBreachingNow ? 1.28 : 1.0);
        let glideEnv = 1.0;
        if (isDolphinLike) {
          if (isPlayerBreachingNow || c._isRiddenByLocalPlayer) {
            glideEnv = 1.25;
          } else {
            const glideCycle = ((t / (Math.PI * 2)) % 4.0 + 4.0) % 4.0;
            glideEnv = glideCycle < 2.8
              ? 1.0
              : (0.34 + 0.66 * Math.pow(Math.cos(((glideCycle - 2.8) / 1.2) * Math.PI), 2));
          }
        }
        if (isDolphinLike && anim.headPivot) {
          anim.headPivot.rotation.x = -Math.sin(t + 0.30) * 0.075 * spineAmp * glideEnv;
        }
        if (anim.pedunclePivot) {
          anim.pedunclePivot.rotation.x = Math.sin(t - 0.55) * (isDolphinLike ? 0.245 : 0.155) * spineAmp * glideEnv;
        }
        if (anim.tailTipBone) {
          anim.tailTipBone.rotation.x = Math.sin(t - 1.15) * (isDolphinLike ? 0.325 : 0.195) * spineAmp * glideEnv;
        }
        if (anim.tailPivot) {
          anim.tailPivot.rotation.x = Math.sin(t - 1.78) * (isDolphinLike ? 0.365 : 0.280) * spineAmp * glideEnv;
        }
        if (anim.finL && anim.finR) {
          const bankSpread = isPlayerBreachingNow ? 0.14 : Math.min(0.14, Math.abs(c._bankRoll || 0) * 0.36);
          if (isDolphinLike) {
            const spreadZ = 0.18 + (1.0 - Math.min(1.0, glideEnv)) * 0.10 + bankSpread;
            const pitchFinX = -0.06 + Math.cos(t - 0.30) * 0.085 * glideEnv;
            anim.finL.rotation.z = spreadZ;
            anim.finR.rotation.z = -spreadZ;
            anim.finL.rotation.x = pitchFinX;
            anim.finR.rotation.x = pitchFinX;
          } else {
            const feather = Math.sin(t * 0.5 - 0.35) * 0.065;
            anim.finL.rotation.z = 0.15 + bankSpread + feather;
            anim.finR.rotation.z = -0.15 - bankSpread - feather;
            anim.finL.rotation.x = Math.cos(t * 0.5) * 0.05;
            anim.finR.rotation.x = Math.cos(t * 0.5) * 0.05;
          }
        }
      } else {
        if (anim.tailPivot) {
          if (c.spec.id === 'scallop') {
            anim.tailPivot.rotation.x = -0.26 - Math.abs(Math.sin(t * 0.9)) * 0.34;
          } else if (c.isHorizontalFluke) {
            if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = Math.sin(t - 0.42) * 0.15;
            if (anim.tailTipBone) anim.tailTipBone.rotation.x = Math.sin(t - 0.88) * 0.18;
            anim.tailPivot.rotation.x = Math.sin(t - 1.32) * 0.30;
          } else if (c.spec.shape === 'coelacanth') {
            // 실러캔스 5-Bone 차분 유체 S-파동: 단조 누적 위상 t(c.tailPhaseAcc)만 사용하여 버벅임·위상 점프 0% 보장!
            const coeWave = t * 0.62;
            const cAmp = isPlayerBreachingNow ? 1.18 : 1.0;
            const coeAmps = [-0.035, 0.065, 0.125, 0.195, 0.265];
            if (Array.isArray(anim.spineBones) && anim.spineBones.length >= 4) {
              let prevTheta = 0;
              for (let b = 0; b < anim.spineBones.length; b++) {
                const amp = coeAmps[b] !== undefined ? coeAmps[b] : 0.265;
                const th = Math.sin(coeWave - b * 0.85) * amp * cAmp;
                anim.spineBones[b].rotation.y = th - prevTheta;
                prevTheta = th;
              }
            }
            anim.tailPivot.rotation.z = 0;
            if (anim.d2Pivot) anim.d2Pivot.rotation.y = Math.sin(coeWave - 2.1) * 0.24;
            if (anim.analPivot) anim.analPivot.rotation.y = Math.sin(coeWave - 2.1) * 0.24;
          } else if (c.spec.shape === 'manta' || c.spec.shape === 'ray') {
            anim.tailPivot.rotation.y = Math.sin(t * 0.60 - 0.9) * 0.095;
            anim.tailPivot.rotation.x = Math.cos(t * 0.60 - 0.6) * 0.065;
          } else {
            const beatAmp = (0.18 + Math.min(0.16, curSpeedMult * 0.10)) * (isPlayerBreachingNow ? 1.22 : 1.0);
            anim.tailPivot.rotation.y = Math.sin(t) * beatAmp;
            anim.tailPivot.rotation.z = 0;
          }
        }
        if (anim.finL && anim.finR) {
          if (isPenguin) {
            if (c.penguinOnIce) {
              const waddleFlap = 1.14 - Math.sin(elapsed * 7.6 + c.phase) * 0.14;
              anim.finL.rotation.set(0, 0, waddleFlap);
              anim.finR.rotation.set(0, 0, -waddleFlap);
            } else {
              const strokePhase = t * 1.45;
              const flap = Math.sin(strokePhase) * 0.56;
              const feather = Math.cos(strokePhase) * 0.22;
              anim.finL.rotation.set(-1.50 + feather, -flap, 0.14);
              anim.finR.rotation.set(-1.50 + feather, flap, -0.14);
            }
          } else if (c.spec.shape === 'dumbo' || c.spec.shape === 'vampiresquid') {
            // 심해 덤보문어 & 흡혈오징어: 느긋하고 우아한 2단 귀 날개 유체 파동(깊은 날개 끝 위상 지연)
            const ePhase = t * 0.62;
            const flapZ = Math.sin(ePhase) * 0.38;
            const pitchX = Math.cos(ePhase) * 0.22;
            const sweepY = Math.sin(ePhase * 0.5) * 0.12;
            anim.finL.rotation.set(pitchX, sweepY, flapZ);
            anim.finR.rotation.set(pitchX, -sweepY, -flapZ);
            if (anim.earTipL && anim.earTipR) {
              const tipFlap = Math.sin(ePhase - 1.15) * 0.36;
              const tipPitch = Math.cos(ePhase - 0.95) * 0.18;
              anim.earTipL.rotation.set(tipPitch, 0, tipFlap);
              anim.earTipR.rotation.set(tipPitch, 0, -tipFlap);
            }
          } else if (c.spec.shape === 'coelacanth') {
            // 고생대 육기어류 실러캔스: 단조 위상 t 기반 좌우 가슴·배 육질 지느러미 대각선 사족보행 교차 노젓기!
            const coeFinPhase = t * 0.54;
            const row = Math.sin(coeFinPhase) * 0.36;
            const feather = Math.cos(coeFinPhase) * 0.14;
            anim.finL.rotation.set(row, 0, 0.16 + feather);
            anim.finR.rotation.set(-row, 0, -0.16 - feather);
            if (anim.pelvicL && anim.pelvicR) {
              anim.pelvicL.rotation.set(-row, 0, 0.14 - feather * 0.8);
              anim.pelvicR.rotation.set(row, 0, -0.14 + feather * 0.8);
            }
          } else if (c.spec.shape === 'clione') {
            // 바다천사 클리오네: 수중에서 천사처럼 우아한 8자 노젓기(Figure-8 Pteropodia Rowing)
            const flapZ = Math.sin(t * 1.15) * 0.52;
            const pitchX = Math.cos(t * 1.15) * 0.24;
            anim.finL.rotation.set(pitchX, 0, -flapZ);
            anim.finR.rotation.set(pitchX, 0, flapZ);
          } else if (c.spec.shape === 'angler') {
            // 초롱아귀: 동글동글 아기 손부채 가슴지느러미를 귀엽게 파닥파닥 노젓기!
            const handWave = t * 1.12;
            const paddY = Math.sin(handWave) * 0.38;
            const paddZ = Math.cos(handWave) * 0.24;
            anim.finL.rotation.set(0.08, 0.22 + paddY, 0.12 + paddZ);
            anim.finR.rotation.set(0.08, -0.22 - paddY, -0.12 - paddZ);
          } else if (c.spec.shape === 'seabird') {
            const breath = 0.015 + Math.sin(t * 0.55) * 0.015;
            anim.finL.rotation.z = breath;
            anim.finR.rotation.z = -breath;
          } else if (c.spec.shape === 'otter') {
            if (c.spec.id === 'koreanotter') {
              const foreKick = Math.sin(t * 1.35) * 0.34;
              const hindKick = Math.sin(t * 1.35 - 1.4) * 0.38;
              anim.finL.rotation.x = 0.28 + foreKick;
              anim.finR.rotation.x = 0.28 - foreKick;
              anim.finL.rotation.z = 0.08;
              anim.finR.rotation.z = -0.08;
              if (anim.hindLegL && anim.hindLegR) {
                anim.hindLegL.rotation.x = 0.32 - hindKick;
                anim.hindLegR.rotation.x = 0.32 + hindKick;
              }
            } else {
              const cuddle = Math.sin(t * 0.9) * 0.065;
              anim.finL.rotation.z = cuddle;
              anim.finR.rotation.z = -cuddle;
            }
          } else if (c.spec.shape === 'turtle') {
            // 실제 바다거북의 수중 비행(Subaqueous Flight): 위->앞아래로 큰 8자 호선을 그리는 파워 스트로크 후 수평 날개 활강 + 방향타 뒷지느러미!
            const turtleCyc = ((t * 0.42) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            let liftAngle = -0.04;
            let downPitch = 0.03;
            let fwdSweep = -0.08;
            if (turtleCyc < Math.PI * 1.28) {
              const uStroke = turtleCyc / (Math.PI * 1.28);
              const pAng = uStroke * Math.PI * 2.0;
              liftAngle = Math.sin(pAng) * 0.46 + 0.04;
              downPitch = Math.cos(pAng) * 0.24;
              fwdSweep = Math.cos(pAng - 0.35) * 0.18;
            } else {
              const uGlide = (turtleCyc - Math.PI * 1.28) / (Math.PI * 0.72);
              liftAngle = -0.04 + Math.sin(uGlide * Math.PI) * 0.045;
              downPitch = 0.03;
              fwdSweep = -0.08 + Math.sin(uGlide * Math.PI) * 0.03;
            }
            anim.finL.rotation.set(downPitch, fwdSweep, -liftAngle);
            anim.finR.rotation.set(downPitch, -fwdSweep, liftAngle);
            if (anim.headPivot) {
              anim.headPivot.rotation.x = -Math.sin(turtleCyc) * 0.045;
            }
            if (anim.pelvicL && anim.pelvicR) {
              const rudderX = 0.06 + Math.sin(turtleCyc - 1.15) * 0.12;
              const rudderZ = 0.05 + Math.cos(turtleCyc - 1.15) * 0.05;
              anim.pelvicL.rotation.set(rudderX, 0.22, rudderZ);
              anim.pelvicR.rotation.set(rudderX, -0.22, -rudderZ);
            }
          } else {
            const isRayWing = c.spec.shape === 'manta' || c.spec.shape === 'ray';
            if (isRayWing) {
              // 만타·매가오리 3차원 진행파 날갯짓: 안쪽 날개에서 날개 끝단으로 위상차를 두고 흐르는 우아한 수중 비행
              const isMantaShape = c.spec.shape === 'manta';
              const wPhase = t * 0.60;
              const innerFlap = Math.sin(wPhase) * (isMantaShape ? 0.27 : 0.20);
              const innerPitch = Math.cos(wPhase) * 0.065;
              anim.finL.rotation.z = innerFlap;
              anim.finR.rotation.z = -innerFlap;
              anim.finL.rotation.x = innerPitch;
              anim.finR.rotation.x = innerPitch;
              if (anim.wingTipL && anim.wingTipR) {
                const tipLag = Math.sin(wPhase - 0.98) * (isMantaShape ? 0.26 : 0.20);
                const wavePitch = Math.cos(wPhase - 0.65) * 0.095;
                anim.wingTipL.rotation.z = tipLag;
                anim.wingTipR.rotation.z = -tipLag;
                anim.wingTipL.rotation.x = wavePitch;
                anim.wingTipR.rotation.x = wavePitch;
              }
            } else {
              // 일반 어류 가슴지느러미: 꼬리 진동과 엇박자로 물을 지치며 브레이크·균형 제어
              const flap = Math.sin(t * 0.78 - 0.6) * 0.22;
              const feather = Math.cos(t * 0.78 - 0.6) * 0.09;
              anim.finL.rotation.z = flap;
              anim.finR.rotation.z = -flap;
              anim.finL.rotation.x = feather;
              anim.finR.rotation.x = feather;
            }
          }
        }
      }
      if (anim.footL && anim.footR) {
        if (isPenguin && c.penguinOnIce) {
          const step = Math.sin(elapsed * 7.6 + c.phase) * 0.48;
          anim.footL.rotation.x = step;
          anim.footR.rotation.x = -step;
        } else if (isPenguin) {
          // 펭귄 수중 유영 시 두 물갈퀴 발을 꼬리 뒤로 가지런히 일직선 정렬해 방향타처럼 미세 킥
          const kick = Math.sin(t * 1.45) * 0.14;
          anim.footL.rotation.x = 1.48 + kick;
          anim.footR.rotation.x = 1.48 - kick;
        } else {
          const kick = Math.sin(t * 1.4) * 0.32;
          anim.footL.rotation.x = 0.45 + kick;
          anim.footR.rotation.x = 0.45 - kick;
        }
      }
      if (anim.bell) {
        const pulseWave = Math.sin(t * 0.62);
        const bs = anim.bellBaseScale || [1.14, 1.06, 1.14];
        const rPulse = 1 + pulseWave * 0.10;
        const yPulse = 1 - pulseWave * 0.11;
        anim.bell.scale.set(bs[0] * rPulse, bs[1] * yPulse, bs[2] * rPulse);
      }
      if (anim.jellyWaveBones && anim.jellyWaveBones.length >= 4) {
        // 해파리 프릴 레이스 구완 & 미세 실촉수: 갓 수축과 연동해 위에서 아래로 흐르는 유려한 3D 수중 실크 파동!
        const wT = t * 0.62;
        const flare = 1.0 + Math.sin(wT - 0.40) * 0.08;
        anim.jellyWaveBones[0].scale.set(flare, 1.0, flare);
        anim.jellyWaveBones[1].rotation.set(
          Math.sin(wT - 0.75) * 0.10,
          Math.sin(wT * 0.52) * 0.08,
          Math.cos(wT * 0.86 - 0.75) * 0.10
        );
        anim.jellyWaveBones[2].rotation.set(
          Math.sin(wT - 1.60) * 0.15,
          Math.sin(wT * 0.52 - 0.85) * 0.11,
          Math.cos(wT * 0.86 - 1.60) * 0.15
        );
        anim.jellyWaveBones[3].rotation.set(
          Math.sin(wT - 2.45) * 0.20,
          Math.sin(wT * 0.52 - 1.70) * 0.14,
          Math.cos(wT * 0.86 - 2.45) * 0.20
        );
      }
      if (anim.spineBones && anim.spineBones.length >= 5) {
        const sh = c.spec.shape;
        const waveT = sh === 'ribbon' ? t * 0.86 : t * 0.92;
        const phaseStep = sh === 'ribbon' ? 1.05 : 1.15;
        const amps = sh === 'ribbon'
          ? [0.025, 0.085, 0.155, 0.235, 0.31]
          : (sh === 'eel_short'
              ? [0.025, 0.055, 0.095, 0.135, 0.175]
              : [0.045, 0.115, 0.195, 0.275, 0.345]);
        let prevTheta = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const theta = Math.sin(waveT - b * phaseStep) * amps[Math.min(b, amps.length - 1)];
          anim.spineBones[b].rotation.y = theta - prevTheta;
          prevTheta = theta;
        }
      } else if (anim.segments) {
        for (let s = 0; s < anim.segments.length; s++) {
          anim.segments[s].position.x = Math.sin(t - s * 0.68) * (0.04 + s * 0.022);
          anim.segments[s].rotation.y = Math.cos(t - s * 0.68) * 0.18;
        }
      }
      if (anim.barrelEyePivot) {
        // 통안어 에메랄드 보석 경통 눈: 평상시 투명 두개골 천장을 올려다보다가 다이버 13m 접근 시 정면으로 회전!
        const edx = c.root.position.x - px;
        const edy = c.root.position.y - py;
        const edz = c.root.position.z - pz;
        const lookFront = pUnderwater && (edx * edx + edy * edy + edz * edz <= 13.0 * 13.0);
        const targetEyeRotX = lookFront
          ? (-0.08 + Math.sin(elapsed * 1.6 + c.phase) * 0.05)
          : (-0.68 + Math.sin(elapsed * 1.4 + c.phase) * 0.15);
        anim.barrelEyePivot.rotation.x += (targetEyeRotX - anim.barrelEyePivot.rotation.x) * Math.min(1, dt * 4.2);
      }
      if (anim.lurePivot) {
        anim.lurePivot.rotation.z = Math.sin(elapsed * 2.8 + c.phase) * 0.14;
        anim.lurePivot.rotation.x = Math.cos(elapsed * 2.1 + c.phase) * 0.08;
      }
      if (c.spec.shape === 'dumbo' || c.spec.shape === 'vampiresquid') {
        this._animateCephalopodBellSwim(c, anim, t, curSpeedMult, dt);
      } else if (anim.octoArms && anim.octoArms.length) {
        const isCozyBurrow = c.aiBehavior === 'hiding_burrow';
        const isPotBurrow = isCozyBurrow && c.burrowAnchor && c.burrowAnchor.kind === 'pot';
        for (let k = 0; k < anim.octoArms.length; k++) {
          const oa = anim.octoArms[k];
          if (isCozyBurrow) {
            // 항아리·바위굴 속에 숨었을 때 다리를 몸 아래로 포근하게 감싸 안음!
            const tuck = isPotBurrow ? 0.56 : 0.36;
            const breath = Math.sin(t * 0.48 + k * 0.85) * 0.06;
            oa.base.rotation.set(tuck + breath, oa.baseRotY + Math.cos(t * 0.42 + k) * 0.04, 0);
            oa.tip.rotation.set(tuck * 0.72 + breath, 0, 0);
          } else {
            const waveA = t * 0.78 - k * 0.82;
            const swayA = t * 0.62 + k * 0.95;
            oa.base.rotation.set(
              Math.sin(waveA) * 0.15,
              oa.baseRotY + Math.sin(swayA) * 0.09,
              0
            );
            oa.tip.rotation.set(
              Math.sin(waveA - 0.95) * 0.24,
              Math.cos(swayA - 0.75) * 0.14,
              0
            );
          }
        }
      }
      if (anim.puffGroup || (Array.isArray(anim.spinePivots) && anim.spinePivots.length > 0)) {
        if (c._wildState !== 'puffer_puff' && (c._wildPuffAmount || 0) > 0) {
          c._wildPuffAmount = Math.max(0, (c._wildPuffAmount || 0) - dt * 2.4);
        }
        const wantInteractPuff = (c.excitedTimer || 0) > 0.25 ? 1.0 : 0.0;
        const curIntPuff = c._interactPuffAmount || 0;
        c._interactPuffAmount = curIntPuff + (wantInteractPuff - curIntPuff) * Math.min(1, dt * (wantInteractPuff > 0 ? 7.5 : 3.2));
        if (c._interactPuffAmount < 0.002) c._interactPuffAmount = 0;
        this._syncPufferInflationAndSpines(c, anim, Math.max(c._wildPuffAmount || 0, c._interactPuffAmount || 0));
      }
      if (anim.tentacles) {
        const isCozyBurrow = c.aiBehavior === 'hiding_burrow';
        const isPotBurrow = isCozyBurrow && c.burrowAnchor && c.burrowAnchor.kind === 'pot';
        for (let k = 0; k < anim.tentacles.length; k++) {
          const tent = anim.tentacles[k];
          tent.rotation.z = isCozyBurrow
            ? (-0.68 + Math.sin(t * 0.45 + k * 0.9) * 0.08)
            : (Math.sin(t * 0.72 + k * 0.9) * 0.22);
          const targetTentScale = isPotBurrow ? 0.66 : (isCozyBurrow ? 0.80 : 1.0);
          if (tent.scale) tent.scale.setScalar(targetTentScale);
        }
      }
      this._applyWildEcologyRigPose(c, dt, elapsed, playerState);
      this._updateCreatureAbyssGlow(c, dt, elapsed, {
        isBuddy,
        isSwimPartner: Boolean(isSwimmingTogether || isSchoolWithSwimPartner)
      });
    }

    // 해양 생물 간 몸통 관통 방지(3D 캡슐 비충돌 분리 및 부드러운 회피 조향)
    const colStride = this.activeSpace === 'public' ? (pUnderwater ? 2 : 3) : 1;
    if (colStride === 1 || (this._frameStamp % colStride) === 0) {
      this._resolveCreatureCollisions(activeList, Math.min(0.12, dt * colStride), playerState);
    }

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (c && c.root) {
        c._simActive = Boolean(c.root.visible);
      }
    }

    if (playerState && playerState.camera) {
      this.applyCameraCulling(playerState.camera, pUnderwater, playerState.pos, swimTogetherCreature);
    }

    // 바닷속 물고기들 주변 배경 기포: 85% 빈도 감축으로 자연스럽고 가볍게 연출
    this._fishBubbleTimer = (this._fishBubbleTimer || 0) - dt;
    if (this._fishBubbleTimer <= 0 && activeList.length > 0 && playerState && playerState.pos) {
      this._fishBubbleTimer = pUnderwater ? (0.68 + Math.random() * 0.48) : (1.20 + Math.random() * 0.65);
      const pPos = playerState.pos;
      const emitCount = 1;
      for (let e = 0; e < emitCount; e++) {
        let picked = null;
        if (e === 0 && this.buddyCreature && this.buddyCreature.root && this.buddyCreature.root.visible && this.buddyCreature.root.position.y < -0.55 && Math.random() < 0.22) {
          picked = this.buddyCreature;
        } else {
          for (let tries = 0; tries < 5; tries++) {
            const cand = activeList[(Math.random() * activeList.length) | 0];
            if (!cand || !cand.root || !cand.root.visible || cand.isStaticCoral || cand.penguinOnIce) continue;
            if (cand.spec && cand.spec.shape === 'seabird') continue;
            const cPos = cand.root.position;
            if (cPos.y >= -0.52) continue;
            const dx = cPos.x - pPos.x;
            const dz = cPos.z - pPos.z;
            if (dx * dx + dz * dz <= 625) { // 반경 ~25m 이내
              picked = cand;
              break;
            }
          }
        }
        if (picked && picked.root) {
          const cPos = picked.root.position;
          const rotY = picked.root.rotation.y || 0;
          const headDist = Math.min(0.85, Math.max(0.18, (picked.baseScale || 0.7) * 0.42));
          const bPos = {
            x: cPos.x + Math.sin(rotY) * headDist,
            y: cPos.y + 0.06,
            z: cPos.z + Math.cos(rotY) * headDist
          };
          this.spawnSwimBubbles(bPos, 1, {
            minScale: 0.055,
            maxScale: 0.115,
            spread: 0.14,
            spreadY: 0.10,
            minVy: 1.05,
            maxVy: 1.65,
            wobbleAmp: 0.22,
            opacity: 0.85,
            riseToSurface: true
          });
        }
      }
    }

    // 하트·물방울 파티클 상승 업데이트 (오브젝트 풀링 + 공유 SpriteMaterial 전환으로 GC·드로우콜 스파이크 제거)
    for (let i = this.heartParticles.length - 1; i >= 0; i--) {
      const p = this.heartParticles[i];
      p.life -= dt;
      p.age = (p.age || 0) + dt;
      if (p.life <= 0 || (p.riseToSurface && p.sprite.position.y >= -0.05)) {
        if (p.isPooledBubble) {
          p.sprite.visible = false;
          if (!this._bubbleSpritePool) this._bubbleSpritePool = [];
          if (this._bubbleSpritePool.length < 90) {
            this._bubbleSpritePool.push(p.sprite);
          }
        } else {
          this.scene.remove(p.sprite);
          p.sprite.material.dispose();
        }
        this.heartParticles.splice(i, 1);
        continue;
      }
      const wobble = p.wobbleAmp
        ? Math.sin(p.age * (p.wobbleFreq || 4.0) + (p.phase || 0)) * p.wobbleAmp
        : 0;
      p.sprite.position.x += (p.vx + wobble) * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += (p.vz + wobble * 0.7) * dt;
      const fadeIn = Math.min(1.0, p.age / 0.18);
      const fadeOut = p.maxLife ? Math.min(1.0, p.life / Math.min(0.65, p.maxLife * 0.45)) : Math.min(1.0, p.life * 1.25);
      let alpha = (p.baseOpacity || 0.85) * fadeIn * fadeOut;
      if (p.riseToSurface && p.sprite.position.y > -0.45) {
        const surfFade = Math.max(0, (-0.05 - p.sprite.position.y) / 0.40);
        alpha *= surfFade;
      }
      if (p.isPooledBubble) {
        if (alpha <= 0.12) {
          p.sprite.visible = false;
        } else {
          p.sprite.visible = true;
          p.sprite.material = this._getSharedBubbleMat(alpha);
        }
      } else {
        p.sprite.material.opacity = alpha;
      }
    }

    // 버블링 확장·상승 업데이트
    for (let i = this.bubbleRings.length - 1; i >= 0; i--) {
      const br = this.bubbleRings[i];
      br.life -= dt;
      if (br.life <= 0) {
        this.scene.remove(br.mesh);
        if (!br.sharedMat && br.mesh.material) br.mesh.material.dispose();
        this.bubbleRings.splice(i, 1);
        continue;
      }
      br.mesh.position.y += dt * 0.75;
      const s = 1 + (1.5 - br.life) * 1.4;
      br.mesh.scale.set(s, s, 1);
      if (!br.sharedMat && br.mesh.material) {
        br.mesh.material.opacity = Math.max(0, br.life / 1.5);
      }
    }

    // 벨루가·돌고래 3D 입체 물방울 도넛 고리 업데이트 (4개 메쉬 풀 반환, dispose 0회!)
    if (this.angelBubbleRings && this.angelBubbleRings.length > 0) {
      for (let i = this.angelBubbleRings.length - 1; i >= 0; i--) {
        const ar = this.angelBubbleRings[i];
        ar.age += dt;
        const p = ar.age / ar.maxLife;
        if (ar.age >= ar.maxLife || ar.mesh.position.y >= -0.12) {
          ar.mesh.visible = false;
          if (!this._angelRingPool) this._angelRingPool = [];
          this._angelRingPool.push(ar);
          this.angelBubbleRings.splice(i, 1);
          continue;
        }
        const spd = Math.max(0.18, 1.85 * Math.exp(-ar.age * 0.72));
        ar.mesh.position.x += ar.dirX * spd * dt;
        ar.mesh.position.y += (ar.dirY * spd + 0.38) * dt;
        ar.mesh.position.z += ar.dirZ * spd * dt;
        const baseSc = 0.65 + 1.20 * Math.pow(p, 0.78);
        const wobX = 1 + Math.sin(ar.age * 5.2) * 0.045;
        const wobY = 1 + Math.cos(ar.age * 4.6) * 0.045;
        ar.mesh.scale.set(baseSc * wobX, baseSc * wobY, baseSc);
        const fadeIn = Math.min(1, ar.age / 0.16);
        const fadeOut = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        ar.mat.opacity = 0.86 * fadeIn * fadeOut;
      }
    }

    // 합동 대왕 고래 물방울 하늘 유영 업데이트
    for (let i = this.giantWhaleBubbles.length - 1; i >= 0; i--) {
      const wb = this.giantWhaleBubbles[i];
      wb.age += dt;
      if (wb.age >= wb.maxLife) {
        this.scene.remove(wb.group);
        wb.mat.dispose();
        this.giantWhaleBubbles.splice(i, 1);
        continue;
      }
      const p = wb.age / wb.maxLife;
      const grow = Math.min(1.18, 0.45 + p * 1.35);
      wb.group.scale.setScalar(grow);
      wb.group.position.y += dt * 1.15;
      wb.group.position.x += Math.sin(wb.headingY) * dt * 0.65;
      wb.group.position.z += Math.cos(wb.headingY) * dt * 0.65;
      wb.group.rotation.x = -0.22 + Math.sin(wb.age * 2.2) * 0.08;
      if (wb.tailPivot) {
        wb.tailPivot.rotation.x = Math.sin(wb.age * 5.0) * 0.34;
      }
      wb.mat.color.setHSL((0.52 + wb.age * 0.08) % 1.0, 0.45, 0.82);
      wb.mat.opacity = p < 0.72 ? 0.68 : 0.68 * (1 - (p - 0.72) / 0.28);
    }

    // 채팅 감정표현 4종('wave'·'heart'·'cheer'·'dance') 전용 3D 시각 이펙트 업데이트!
    for (let i = this.emoteEffects.length - 1; i >= 0; i--) {
      const ef = this.emoteEffects[i];
      ef.age += dt;
      if (ef.age >= ef.maxLife) {
        this.scene.remove(ef.group);
        ef.mats.forEach(m => m && m.dispose && m.dispose());
        this.emoteEffects.splice(i, 1);
        continue;
      }
      const u = ef.age / ef.maxLife;
      const fade = u < 0.68 ? 1.0 : Math.max(0, 1 - (u - 0.68) / 0.32);

      for (let r = 0; r < ef.rings.length; r++) {
        const rg = ef.rings[r];
        if (ef.kind === 'dance') {
          const beat = 1.0 + Math.sin(ef.age * 11.0 + r * 1.6) * 0.24;
          rg.mesh.scale.setScalar(rg.initScale * beat);
          rg.mat.opacity = 0.82 * fade;
        } else {
          const expand = rg.initScale + u * (ef.kind === 'cheer' ? 3.2 : 2.3);
          rg.mesh.scale.setScalar(expand);
          rg.mesh.position.y = rg.baseY + u * 0.26;
          rg.mat.opacity = 0.86 * (1 - u);
        }
      }

      for (let k = 0; k < ef.items.length; k++) {
        const it = ef.items[k];
        if (ef.kind === 'dance') {
          const ang = it.baseAng + ef.age * 3.1;
          const bob = Math.sin(ef.age * 8.5 + it.phase) * 0.22;
          it.mesh.position.set(
            Math.cos(ang) * it.rad,
            it.baseY + bob + u * 0.35,
            Math.sin(ang) * it.rad
          );
          it.mesh.rotation.y = -ang + Math.PI * 0.5;
          it.mesh.rotation.z = Math.sin(ef.age * 9.0 + it.phase) * 0.24;
          it.mat.opacity = 0.94 * fade;
        } else {
          if (it.gravity) {
            it.vy -= it.gravity * dt;
          }
          it.mesh.position.x += it.vx * dt;
          it.mesh.position.y += it.vy * dt;
          it.mesh.position.z += it.vz * dt;
          if (ef.kind === 'heart') {
            it.mesh.position.x += Math.sin(ef.age * 6.0 + it.phase) * 0.25 * dt;
            it.mesh.rotation.y += it.spin * dt * 0.5;
            it.mesh.rotation.z = Math.sin(ef.age * 5.5 + it.phase) * 0.22;
          } else {
            it.mesh.rotation.y += it.spin * dt;
            it.mesh.rotation.z += it.spin * 0.6 * dt;
          }
          const popScale = it.baseScale * Math.min(1.15, 0.45 + u * 1.4) * (u > 0.78 ? Math.max(0.2, fade) : 1.0);
          if (ef.kind === 'cry') {
            it.mesh.scale.set(popScale, popScale * 1.45, popScale);
          } else {
            it.mesh.scale.setScalar(popScale);
          }
          it.mat.opacity = 0.94 * fade;
        }
      }
    }

    // 해변 스파클라 3단 불꽃 파티클 업데이트 (직선 바늘 광선 신축 + 끝단 6~8갈래 별꽃 Starburst 2차 파열)
    const camQuat = (playerState && playerState.camera && playerState.camera.quaternion) ? playerState.camera.quaternion : null;
    for (let i = this.sparklerParticles.length - 1; i >= 0; i--) {
      const sp = this.sparklerParticles[i];
      sp.age += dt;
      if (sp.age >= sp.maxLife) {
        if (sp.mesh) {
          this.scene.remove(sp.mesh);
          sp.mesh.visible = false;
          const pool = sp.kind === 'starburst'
            ? (this._sparklerStarPool || (this._sparklerStarPool = []))
            : (this._sparklerStreakPool || (this._sparklerStreakPool = []));
          if (pool.length < 200) {
            pool.push(sp.mesh);
          }
        }
        this.sparklerParticles.splice(i, 1);
        continue;
      }
      const u = sp.age / sp.maxLife;
      if (sp.kind === 'streak') {
        // 직선 광선이 날카롭게 뻗어나가며 끝단 지점에서 2차 별꽃(Starburst Pop) 파열!
        const reach = Math.min(1.0, u * 1.65);
        const tailAdvance = Math.max(0, (u - 0.25) * 0.38) * sp.targetLen;
        const curLen = Math.max(0.03, sp.targetLen * reach * (1 - Math.max(0, u - 0.65) * 1.4));
        const droopY = 0.5 * sp.gravity * sp.age * sp.age;

        const bx = sp.startX + sp.dirX * tailAdvance;
        const by = sp.startY + sp.dirY * tailAdvance - droopY;
        const bz = sp.startZ + sp.dirZ * tailAdvance;
        sp.mesh.position.set(bx, by, bz);
        sp.mesh.scale.set(sp.widthScale * (1 - u * 0.35), curLen, sp.widthScale * (1 - u * 0.35));

        if (sp.willPopStarburst && !sp.poppedStarburst && u >= 0.58) {
          sp.poppedStarburst = true;
          const tipX = bx + sp.dirX * curLen;
          const tipY = by + sp.dirY * curLen;
          const tipZ = bz + sp.dirZ * curLen;
          this._spawnSparklerStarburstPop(tipX, tipY, tipZ, sp.dirX, sp.dirY, sp.dirZ);
        }
      } else {
        // 2차 별꽃(Starburst Pop): 카메라를 바라보며 순간적으로 파바박! 팽창했다가 사라짐
        sp.vy -= sp.gravity * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (camQuat) {
          sp.mesh.quaternion.copy(camQuat);
          sp.mesh.rotateZ(sp.age * sp.spinZ);
        } else {
          sp.mesh.rotation.z += sp.spinZ * dt;
        }
        const popCurve = u < 0.32 ? (0.35 + (u / 0.32) * 0.85) : Math.max(0.05, 1.20 * (1 - (u - 0.32) / 0.68));
        sp.mesh.scale.setScalar(sp.baseScale * popCurve);
      }
    }
  }

  // 두 3D 선분 P1 + s*D1 (s in [0,1]) 과 P2 + t*D2 (t in [0,1]) 사이의 최근접 매개변수 (s, t) 계산 (무할당)
  _closestSegSegParams(p1x, p1y, p1z, d1x, d1y, d1z, p2x, p2y, p2z, d2x, d2y, d2z, out) {
    const rx = p1x - p2x;
    const ry = p1y - p2y;
    const rz = p1z - p2z;
    const a = d1x * d1x + d1y * d1y + d1z * d1z;
    const e = d2x * d2x + d2y * d2y + d2z * d2z;
    const f = d2x * rx + d2y * ry + d2z * rz;
    let s = 0;
    let t = 0;

    if (a <= 1e-6 && e <= 1e-6) {
      out.s = 0.5;
      out.t = 0.5;
      return;
    }
    if (a <= 1e-6) {
      out.s = 0.5;
      out.t = Math.max(0, Math.min(1, f / e));
      return;
    }
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-6) {
      out.t = 0.5;
      out.s = Math.max(0, Math.min(1, -c / a));
      return;
    }
    const b = d1x * d2x + d1y * d2y + d1z * d2z;
    const denom = a * e - b * b;
    if (denom > 1e-6) {
      s = Math.max(0, Math.min(1, (b * f - c * e) / denom));
    } else {
      s = 0.5;
    }
    t = (b * s + f) / e;
    if (t < 0) {
      t = 0;
      s = Math.max(0, Math.min(1, -c / a));
    } else if (t > 1) {
      t = 1;
      s = Math.max(0, Math.min(1, (b - c) / a));
    }
    out.s = s;
    out.t = t;
  }

  // 물고기·돌고래·상어·고래 등 바닷속 생물들이 서로의 몸을 뚫고 지나가지 않도록 고속 공간 해시 + 3D 캡슐 분리 수행
  _resolveCreatureCollisions(activeList, dt, playerState) {
    if (!activeList || activeList.length < 2) return;

    if (!this._colState) {
      const MAX_ENT = 600;
      const MAX_NODES = 4096;
      const BUCKETS = 1024;
      this._colState = {
        list: [],
        heads: new Int32Array(BUCKETS),
        nodeEnt: new Int32Array(MAX_NODES),
        nodeNext: new Int32Array(MAX_NODES),
        ax: new Float32Array(MAX_ENT),
        ay: new Float32Array(MAX_ENT),
        az: new Float32Array(MAX_ENT),
        rad: new Float32Array(MAX_ENT),
        halfL: new Float32Array(MAX_ENT),
        mass: new Float32Array(MAX_ENT),
        segOut: { s: 0.5, t: 0.5 },
        BUCKETS,
        MAX_NODES
      };
    }

    const st = this._colState;
    const list = st.list;
    list.length = 0;

    const pPosCol = playerState && playerState.pos ? playerState.pos : null;
    const cpx = pPosCol ? pPosCol.x : 0;
    const cpz = pPosCol ? pPosCol.z : 0;
    const checkRadiusSq = pPosCol ? (42 * 42) : Infinity;

    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (!c || !c.root || !c.root.visible) continue;
      if (c._isRiddenByLocalPlayer || (c._postSwimSmoothTimer || 0) > 1.7) continue;
      if (c.penguinOnIce || c._penguinAirborne) continue;
      if (c.spec && c.spec.shape === 'seabird') continue;
      if (pPosCol) {
        const dx = c.root.position.x - cpx;
        const dz = c.root.position.z - cpz;
        if (dx * dx + dz * dz > checkRadiusSq) continue;
      }
      list.push(c);
      if (list.length >= 160) break;
    }

    const n = list.length;
    if (n < 2) return;

    const CELL = 6.0;
    const INV_CELL = 1.0 / CELL;
    const BUCKET_MASK = st.BUCKETS - 1;
    const heads = st.heads;
    const nodeEnt = st.nodeEnt;
    const nodeNext = st.nodeNext;
    const axArr = st.ax, ayArr = st.ay, azArr = st.az;
    const radArr = st.rad, halfLArr = st.halfL, massArr = st.mass;
    const segOut = st.segOut;

    heads.fill(-1);
    let nodeCount = 0;

    for (let i = 0; i < n; i++) {
      const c = list[i];
      const sc = c.effectiveScale || (c.spec && c.spec.sizeScale) || 1.0;
      const r = c.bodyRadius || (sc * 0.34);
      const hL = c.bodyHalfLen || (sc * 0.12);
      const yaw = c.root.rotation.y || 0;
      const pitch = c.root.rotation.x || 0;
      const cosP = Math.cos(pitch);
      axArr[i] = Math.sin(yaw) * cosP;
      ayArr[i] = -Math.sin(pitch);
      azArr[i] = Math.cos(yaw) * cosP;
      radArr[i] = r;
      halfLArr[i] = hL;
      massArr[i] = (c.isStaticCoral || c.aiBehavior === 'hiding_burrow') ? 1e7 : Math.max(0.06, sc * sc * sc);

      const pos = c.root.position;
      const ext = hL + r + 0.55;
      const minCX = Math.floor((pos.x - ext) * INV_CELL);
      const maxCX = Math.floor((pos.x + ext) * INV_CELL);
      const minCZ = Math.floor((pos.z - ext) * INV_CELL);
      const maxCZ = Math.floor((pos.z + ext) * INV_CELL);

      for (let cz = minCZ; cz <= maxCZ; cz++) {
        for (let cx = minCX; cx <= maxCX; cx++) {
          if (nodeCount >= st.MAX_NODES) break;
          const h = ((cx * 73856093) ^ (cz * 19349663)) & BUCKET_MASK;
          nodeEnt[nodeCount] = i;
          nodeNext[nodeCount] = heads[h];
          heads[h] = nodeCount++;
        }
      }
    }

    // 밀집 구간 1~2회 이완으로 겹침 방지와 CPU 효율 균형 유지
    const maxPass = n > 85 ? 1 : 2;
    for (let pass = 0; pass < maxPass; pass++) {
      for (let i = 0; i < n; i++) {
        const a = list[i];
        const posA = a.root.position;
        const rA = radArr[i];
        const hLA = halfLArr[i];
        const axA = axArr[i], ayA = ayArr[i], azA = azArr[i];
        const extA = hLA + rA + (pass === 0 ? 0.65 : 0.18);

        const minCX = Math.floor((posA.x - extA) * INV_CELL);
        const maxCX = Math.floor((posA.x + extA) * INV_CELL);
        const minCZ = Math.floor((posA.z - extA) * INV_CELL);
        const maxCZ = Math.floor((posA.z + extA) * INV_CELL);

        for (let cz = minCZ; cz <= maxCZ; cz++) {
          for (let cx = minCX; cx <= maxCX; cx++) {
            const h = ((cx * 73856093) ^ (cz * 19349663)) & BUCKET_MASK;
            for (let nd = heads[h]; nd !== -1; nd = nodeNext[nd]) {
              const j = nodeEnt[nd];
              if (j <= i) continue;
              const b = list[j];
              if (a.isStaticCoral && b.isStaticCoral) continue;
              if (a._otterPartner === b || b._otterPartner === a) continue;
              if (a._shipRivalCrab === b || b._shipRivalOcto === a || b._shipRivalCrab === a || a._shipRivalOcto === b) continue;
              if ((a._snugglingCoral && b.isStaticCoral) || (b._snugglingCoral && a.isStaticCoral)) continue;

              const posB = b.root.position;
              const rB = radArr[j];
              const hLB = halfLArr[j];
              const maxReach = hLA + hLB + rA + rB + (pass === 0 ? 0.9 : 0.2);

              const cdx = posA.x - posB.x;
              if (cdx > maxReach || cdx < -maxReach) continue;
              const cdz = posA.z - posB.z;
              if (cdz > maxReach || cdz < -maxReach) continue;
              const cdy = posA.y - posB.y;
              if (cdy > maxReach || cdy < -maxReach) continue;

              // 다중 셀 중복 쌍 방지: 두 중심의 중간 셀에서만 처리
              const midCX = Math.floor((posA.x + posB.x) * 0.5 * INV_CELL);
              const midCZ = Math.floor((posA.z + posB.z) * 0.5 * INV_CELL);
              if (midCX >= minCX && midCX <= maxCX && midCZ >= minCZ && midCZ <= maxCZ) {
                if (cx !== midCX || cz !== midCZ) continue;
              } else if (cx !== minCX || cz !== minCZ) {
                continue;
              }

              const axB = axArr[j], ayB = ayArr[j], azB = azArr[j];
              const p1x = posA.x - axA * hLA, p1y = posA.y - ayA * hLA, p1z = posA.z - azA * hLA;
              const d1x = axA * (hLA * 2), d1y = ayA * (hLA * 2), d1z = azA * (hLA * 2);
              const p2x = posB.x - axB * hLB, p2y = posB.y - ayB * hLB, p2z = posB.z - azB * hLB;
              const d2x = axB * (hLB * 2), d2y = ayB * (hLB * 2), d2z = azB * (hLB * 2);

              this._closestSegSegParams(p1x, p1y, p1z, d1x, d1y, d1z, p2x, p2y, p2z, d2x, d2y, d2z, segOut);
              const q1x = p1x + d1x * segOut.s;
              const q1y = p1y + d1y * segOut.s;
              const q1z = p1z + d1z * segOut.s;
              const q2x = p2x + d2x * segOut.t;
              const q2y = p2y + d2y * segOut.t;
              const q2z = p2z + d2z * segOut.t;

              let sx = q1x - q2x;
              let sy = q1y - q2y;
              let sz = q1z - q2z;
              const distSq = sx * sx + sy * sy + sz * sz;

              const sameSchool = Boolean(
                (a.schoolLeader && (a.schoolLeader === b.schoolLeader || a.schoolLeader === b)) ||
                (b.schoolLeader && b.schoolLeader === a)
              );
              const minSep = rA + rB + (sameSchool ? 0.06 : 0.16);
              const softSep = pass === 0 ? minSep * 1.48 : minSep;
              if (distSq >= softSep * softSep) continue;

              let dist = Math.sqrt(distSq);
              let nx, ny, nz;
              if (dist > 1e-4) {
                nx = sx / dist;
                ny = sy / dist;
                nz = sz / dist;
              } else {
                const symAng = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
                nx = Math.cos(symAng);
                ny = ((i + j) & 1) ? 0.25 : -0.25;
                nz = Math.sin(symAng);
                const nLen = Math.hypot(nx, ny, nz) || 1;
                nx /= nLen; ny /= nLen; nz /= nLen;
              }

              const mA = massArr[i];
              const mB = massArr[j];
              const fixedA = a.isStaticCoral || a.aiBehavior === 'hiding_burrow';
              const fixedB = b.isStaticCoral || b.aiBehavior === 'hiding_burrow';
              if (fixedA && fixedB) continue;
              const wA = fixedA ? 0 : (fixedB ? 1.0 : mB / (mA + mB));
              const wB = fixedB ? 0 : (fixedA ? 1.0 : mA / (mA + mB));

              // 1) 부드러운 사전 비켜가기 조향(마주 오는 개체가 자연스럽게 좌우·상하로 비켜 헤엄침)
              if (pass === 0 && !sameSchool) {
                const softRatio = (softSep - dist) / Math.max(0.15, softSep);
                const sideSign = ((i + j) & 1) ? 0.35 : -0.35;
                const steerX = nx - nz * sideSign;
                const steerY = ny + (((i ^ j) & 1) ? 0.18 : -0.18);
                const steerZ = nz + nx * sideSign;
                const pushRate = softRatio * dt * 4.2;
                const maxAv = Math.max(2.0, minSep * 1.35);
                if (wA > 0) {
                  a._avoidX = Math.max(-maxAv, Math.min(maxAv, (a._avoidX || 0) + steerX * pushRate * wA));
                  a._avoidY = Math.max(-maxAv * 0.7, Math.min(maxAv * 0.7, (a._avoidY || 0) + steerY * pushRate * wA));
                  a._avoidZ = Math.max(-maxAv, Math.min(maxAv, (a._avoidZ || 0) + steerZ * pushRate * wA));
                }
                if (wB > 0) {
                  b._avoidX = Math.max(-maxAv, Math.min(maxAv, (b._avoidX || 0) - steerX * pushRate * wB));
                  b._avoidY = Math.max(-maxAv * 0.7, Math.min(maxAv * 0.7, (b._avoidY || 0) - steerY * pushRate * wB));
                  b._avoidZ = Math.max(-maxAv, Math.min(maxAv, (b._avoidZ || 0) - steerZ * pushRate * wB));
                }
              }

              // 2) 몸통 관통 즉시 차단(Hard Capsule Non-Penetration)
              if (dist < minSep) {
                const pen = minSep - dist;
                if (wA > 0) {
                  posA.x += nx * pen * wA;
                  posA.y += ny * pen * wA;
                  posA.z += nz * pen * wA;
                  a._avoidX = (a._avoidX || 0) + nx * pen * wA * 0.55;
                  a._avoidY = (a._avoidY || 0) + ny * pen * wA * 0.45;
                  a._avoidZ = (a._avoidZ || 0) + nz * pen * wA * 0.55;
                  if (pass === 0 && pen > 0.02 && (nx * nx + nz * nz) > 0.04) {
                    const deflectYawA = Math.atan2(axA + nx * 0.65, azA + nz * 0.65);
                    a.root.rotation.y = this._lerpAngleY(a.root.rotation.y, deflectYawA, Math.min(1, dt * 3.8 * wA));
                  }
                }
                if (wB > 0) {
                  posB.x -= nx * pen * wB;
                  posB.y -= ny * pen * wB;
                  posB.z -= nz * pen * wB;
                  b._avoidX = (b._avoidX || 0) - nx * pen * wB * 0.55;
                  b._avoidY = (b._avoidY || 0) - ny * pen * wB * 0.45;
                  b._avoidZ = (b._avoidZ || 0) - nz * pen * wB * 0.55;
                  if (pass === 0 && pen > 0.02 && (nx * nx + nz * nz) > 0.04) {
                    const deflectYawB = Math.atan2(axB - nx * 0.65, azB - nz * 0.65);
                    b.root.rotation.y = this._lerpAngleY(b.root.rotation.y, deflectYawB, Math.min(1, dt * 3.8 * wB));
                  }
                }
              }
            }
          }
        }
      }
    }

    // 바닷속 플레이어 몸통 관통 방지 및 해저·수면 경계 유지
    const hasUnderPlayer = Boolean(playerState && playerState.isUnderwater && playerState.pos);
    const ppx = hasUnderPlayer ? playerState.pos.x : 0;
    const ppy = hasUnderPlayer ? playerState.pos.y + 0.45 : 0;
    const ppz = hasUnderPlayer ? playerState.pos.z : 0;

    for (let i = 0; i < n; i++) {
      const c = list[i];
      if (c.isStaticCoral || c._isRiddenByLocalPlayer) continue;
      const pos = c.root.position;
      const r = radArr[i];

      const isPlayerTargetCreature = Boolean(
        c === this.buddyCreature ||
        c._isRiddenByLocalPlayer ||
        (playerState && (
          playerState.swimTogetherCreature === c ||
          playerState.followingCreature === c ||
          playerState.observingCreature === c
        ))
      );
      if (hasUnderPlayer && !isPlayerTargetCreature) {
        const dx = pos.x - ppx;
        const dy = pos.y - ppy;
        const dz = pos.z - ppz;
        const minP = r + 0.52;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < minP * minP) {
          const d = Math.sqrt(dSq) || 0.001;
          const pen = minP - d;
          pos.x += (dx / d) * pen;
          pos.y += (dy / d) * pen * 0.5;
          pos.z += (dz / d) * pen;
        }
      }

      if (this.world && !c.isSanctuaryBuddyVisitor) {
        if (c.aiBehavior !== 'hiding_burrow' && typeof this.world.resolveUnderwaterObstacles === 'function') {
          this.world.resolveUnderwaterObstacles(pos, r, this.activeSpace, null);
        }
        const gY = this._getCachedGroundY(c, pos.x, pos.z);
        const minFloor = c.aiBehavior === 'hiding_burrow'
          ? (gY + 0.11)
          : (gY + Math.max(0.26, r * 0.85));
        const maxSurf = this.activeSpace === 'sea_of_light'
          ? -13.5
          : (c.depthZone === 'surface' ? -0.28 : (-0.42 - r * 0.45));
        if (pos.y < minFloor) pos.y = minFloor;
        if (pos.y > maxSurf) pos.y = maxSurf;
      }
    }
  }

  // 다른 실시간 다이버가 데리고 다니는 단짝 물고기를 내 화면에서도 똑같이 생성·유영시킴
  createRemotePeerBuddy(speciesId, peerPos = null) {
    const resolvedId = this._resolveId(speciesId);
    if (!resolvedId) return null;
    const spec = (window.Game.FISH_CATALOG || []).find(f => f && f.id === resolvedId && !f.isStaticCoral);
    if (!spec) return null;

    let root, anim;
    try {
      const built = this._buildCreatureModel(spec);
      root = built.root;
      anim = built.anim;
    } catch (e) {
      return null;
    }

    const isCetacean = ['porpoise', 'dolphin', 'orca', 'whale', 'humpback', 'spermwhale'].includes(spec.shape);
    const isHorizontalFluke = isCetacean || ['seal', 'sealion', 'otter'].includes(spec.shape);
    const rawScale = spec.sizeScale || 1.0;
    const effectiveScale = isCetacean ? Number((rawScale * 1.04).toFixed(3)) : rawScale;
    root.scale.setScalar(effectiveScale);
    if (peerPos) {
      const initCapY = this.activeSpace === 'sea_of_light' ? -12.5 : -0.6;
      const initLift = this.activeSpace === 'sea_of_light' ? 0.5 : 0.3;
      root.position.set(peerPos.x + 1.4, Math.min(initCapY, peerPos.y + initLift), peerPos.z);
    }
    this.scene.add(root);

    return {
      speciesId: spec.id,
      spec,
      root,
      anim: anim || {},
      effectiveScale,
      isCetacean,
      isHorizontalFluke,
      speed: spec.speed || 0.45,
      phase: Math.random() * Math.PI * 2,
      tailPhaseAcc: Math.random() * Math.PI * 2,
      penguinOnIce: false,
      _buddyFollowYaw: 0,
      buddyWaitAngle: 0,
      _faceNeedsSnap: true
    };
  }

  disposeRemotePeerBuddy(buddyObj) {
    if (!buddyObj || !buddyObj.root) return;
    if (buddyObj._buddyHaloSprite && buddyObj._buddyHaloSprite.material) {
      buddyObj._buddyHaloSprite.material.dispose();
      buddyObj._buddyHaloSprite = null;
    }
    if (buddyObj._bioCoreSprite && buddyObj._bioCoreSprite.material) {
      buddyObj._bioCoreSprite.material.dispose();
      buddyObj._bioCoreSprite = null;
    }
    if (buddyObj._glowReplySprite && buddyObj._glowReplySprite.material) {
      buddyObj._glowReplySprite.material.dispose();
      buddyObj._glowReplySprite = null;
    }
    if (Array.isArray(buddyObj._bioGlowMatEntries)) {
      for (let i = 0; i < buddyObj._bioGlowMatEntries.length; i++) {
        const entry = buddyObj._bioGlowMatEntries[i];
        if (entry && entry.mat && typeof entry.mat.dispose === 'function') {
          entry.mat.dispose();
        }
      }
      buddyObj._bioGlowMatEntries = null;
    }
    if (Array.isArray(buddyObj._clonedGlowMats)) {
      for (let i = 0; i < buddyObj._clonedGlowMats.length; i++) {
        if (buddyObj._clonedGlowMats[i] && typeof buddyObj._clonedGlowMats[i].dispose === 'function') {
          buddyObj._clonedGlowMats[i].dispose();
        }
      }
      buddyObj._clonedGlowMats = null;
    }
    if (this.scene) {
      this.scene.remove(buddyObj.root);
    }
  }

  // opts.sideSign: -1이면 반대편(왼쪽)에서 나란히 헤엄 (함께 유영 파트너가 단짝과 겹치지 않게)
  // opts.face: true면 다이버 바로 앞에서 다이버를 바라보며 머무름 (쓰다듬기·선물·빛 신호 장면 공유)
  updateRemotePeerBuddy(c, peerPos, peerRotY, peerAnimState, dt, elapsed, visible, opts = null) {
    if (!c || !c.root || !peerPos) return;
    if (!visible) {
      if (c.root.visible) c.root.visible = false;
      if (c._glowReplyT > 0) {
        c._glowReplyT = Math.max(0, c._glowReplyT - dt);
      }
      return;
    }
    if (!c.root.visible) c.root.visible = true;

    const px = peerPos.x;
    const py = peerPos.y;
    const pz = peerPos.z;
    const pRotY = Number(peerRotY) || 0;
    const st = peerAnimState || {};
    const pSpeed = st.mv ? Math.max(0.4, (Number(st.sp) || 0.7) * 4.0) : 0;
    const isPenguin = c.spec.shape === 'penguin';
    const isCrab = c.spec.shape === 'crab';
    const sizeScale = c.effectiveScale || c.spec.sizeScale || 1.0;
    const inAbyss = this.activeSpace === 'sea_of_light';
    const buddySideDist = inAbyss
      ? Math.min(2.6, Math.max(1.8, 1.55 + sizeScale * 0.45))
      : Math.max(1.48, 1.15 + sizeScale * 0.68);
    const buddyBackOff = inAbyss ? 0.72 : 0.42;
    const minSafeR = Math.max(25.5, 22.8 + sizeScale * 1.75);

    const inWater = Boolean(st.uw || inAbyss);
    const atSurface = Boolean(!inAbyss && st.sf);
    const ice = this.world && this.world.iceberg;
    const onIceberg = Boolean(!inAbyss && !inWater && ice && this.world.isOnIceberg && this.world.isOnIceberg(px, pz));
    const canFollowInSea = Boolean(inWater);
    const sideSign = opts && opts.sideSign === -1 ? -1 : 1;
    const faceMode = Boolean(opts && opts.face);
    const exactFishPos = Boolean(opts && opts.exactFishPos);
    const swimTogetherHearts = Boolean(opts && opts.swimTogetherHearts);

    // 원격 다이버 동반 유영 및 탑승 시 연속 하트 방출 제거

    if (exactFishPos) {
      c.penguinOnIce = false;
      const tfx = Number(opts.fx) || px;
      const tfy = Number(opts.fy) || py;
      const tfz = Number(opts.fz) || pz;
      const tfr = Number(opts.fr) || pRotY;
      const fGY = (inAbyss && this.world && typeof this.world._getRealmGroundHeight === 'function')
        ? this.world._getRealmGroundHeight('sea_of_light', tfx, tfz)
        : (this.world ? this.world.getGroundHeight(tfx, tfz) : -4.0);
      const isAirborneBreach = !inAbyss && (this.world && typeof this.world._isOceanRideAndFantasyBiomeFeatureOn === 'function' && this.world._isOceanRideAndFantasyBiomeFeatureOn()) && (py > -0.28 || tfy > -0.28);
      const maxAllowedY = inAbyss ? -12.5 : (isAirborneBreach ? 4.2 : -0.35);
      const safeY = Math.min(maxAllowedY, Math.max(fGY + 0.42, tfy));
      const prevFishY = c.root.position.y;
      const prevRotY = c.root.rotation.y;
      const dFish = Math.hypot(tfx - c.root.position.x, safeY - prevFishY, tfz - c.root.position.z);
      if (dFish > 10.0) {
        c.root.position.set(tfx, safeY, tfz);
        c.root.rotation.y = tfr;
      } else {
        const lerpF = Math.min(1, dt * 11.5);
        c.root.position.x += (tfx - c.root.position.x) * lerpF;
        c.root.position.y += (safeY - c.root.position.y) * lerpF;
        c.root.position.z += (tfz - c.root.position.z) * lerpF;
        c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, tfr, Math.min(1, dt * 11.5));
      }
      if (isPenguin) {
        const breachPitch = isAirborneBreach ? Math.max(-0.68, Math.min(0.68, (tfy - prevFishY) * 2.4)) : 0;
        c.root.rotation.x += ((1.50 - breachPitch + Math.sin(elapsed * 2.6 + c.phase) * 0.06) - c.root.rotation.x) * Math.min(1, dt * 6.0);
        c.root.rotation.z *= 0.85;
      } else if (isAirborneBreach) {
        const targetBreachPitch = Math.max(-0.68, Math.min(0.64, -(tfy - prevFishY) * 2.8));
        c.root.rotation.x += (targetBreachPitch - c.root.rotation.x) * Math.min(1, dt * 9.5);
        c.root.rotation.z *= 0.85;
      } else {
        let yawDelta = c.root.rotation.y - prevRotY;
        while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
        while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
        const swimPitch = Math.max(-0.32, Math.min(0.32, -(c.root.position.y - prevFishY) / Math.max(0.016, dt) * 0.08));
        const swimRoll = Math.max(-0.26, Math.min(0.26, -yawDelta / Math.max(0.016, dt) * 0.11));
        c.root.rotation.x += (swimPitch - c.root.rotation.x) * Math.min(1, dt * 6.5);
        c.root.rotation.z += (swimRoll - c.root.rotation.z) * Math.min(1, dt * 6.5);
      }
    } else if (faceMode) {
      // 다이버 정면 가까이에서 다이버를 바라보며 살랑살랑 머무름 (심해 빛 신호는 정면 약 2.2m)
      c.penguinOnIce = false;
      const frontDist = (opts && typeof opts.faceDist === 'number')
        ? opts.faceDist
        : (inAbyss ? Math.max(2.15, 1.9 + sizeScale * 0.32) : Math.max(1.05, 0.8 + sizeScale * 0.45));
      const fx = px + Math.sin(pRotY) * frontDist;
      const fz = pz + Math.cos(pRotY) * frontDist;
      const fGY = (inAbyss && this.world && typeof this.world._getRealmGroundHeight === 'function')
        ? this.world._getRealmGroundHeight('sea_of_light', fx, fz)
        : (this.world ? this.world.getGroundHeight(fx, fz) : -2.0);
      const bob = Math.sin(elapsed * 2.6 + c.phase) * 0.08;
      const rawFy = inWater
        ? Math.max(fGY + 0.55, py + 0.35 + bob)
        : Math.max(fGY + 0.25, py + 0.55 + bob);
      const fy = inAbyss ? Math.min(-12.5, rawFy) : rawFy;
      const faceYaw = Math.atan2(px - fx, pz - fz);
      if (c._faceNeedsSnap || Math.hypot(fx - c.root.position.x, fz - c.root.position.z) > 10.0) {
        c._faceNeedsSnap = false;
        c.root.position.set(fx, fy, fz);
        c.root.rotation.y = faceYaw;
      } else {
        c.root.position.x += (fx - c.root.position.x) * Math.min(1, dt * 5.0);
        c.root.position.y += (fy - c.root.position.y) * Math.min(1, dt * 5.0);
        c.root.position.z += (fz - c.root.position.z) * Math.min(1, dt * 5.0);
        const curFaceYaw = Math.atan2(px - c.root.position.x, pz - c.root.position.z);
        c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, curFaceYaw, Math.min(1, dt * 6.0));
      }
      if (inAbyss && this.world && typeof this.world.resolveAbyssShipwreckCollision === 'function') {
        this.world.resolveAbyssShipwreckCollision(c.root.position, Math.max(0.48, sizeScale * 0.42));
      }
      c.root.rotation.x *= 0.85;
      c.root.rotation.z *= 0.85;
    } else if (canFollowInSea) {
      c.penguinOnIce = false;
      if (typeof c._buddyFollowYaw !== 'number') c._buddyFollowYaw = pRotY;
      const yawFollowRate = Math.min(1, dt * (pSpeed > 0.22 ? 4.2 : 1.15));
      c._buddyFollowYaw = this._lerpAngleY(c._buddyFollowYaw, pRotY, yawFollowRate);
      const refYaw = c._buddyFollowYaw;

      let sideX = px + Math.cos(refYaw) * buddySideDist * sideSign - Math.sin(refYaw) * buddyBackOff;
      let sideZ = pz - Math.sin(refYaw) * buddySideDist * sideSign - Math.cos(refYaw) * buddyBackOff;
      let gY = (inAbyss && this.world && typeof this.world._getRealmGroundHeight === 'function')
        ? this.world._getRealmGroundHeight('sea_of_light', sideX, sideZ)
        : (this.world ? this.world.getGroundHeight(sideX, sideZ) : -4.0);

      // 모래사장 위(육지 높이)로 올라가지 않도록 안전 수심 반경(>=25.5m) 및 해저 바닥 클램프 최우선 보장
      if (this.activeSpace === 'public' && (Math.hypot(sideX, sideZ) < 25.2 || gY > -1.15 - sizeScale * 0.22)) {
        const ang = Math.atan2(sideZ, sideX);
        const safeR = Math.max(minSafeR, Math.hypot(sideX, sideZ), 26.2);
        sideX = Math.cos(ang) * safeR;
        sideZ = Math.sin(ang) * safeR;
        gY = this.world ? this.world.getGroundHeight(sideX, sideZ) : -4.0;
      } else if (inAbyss) {
        const maxAbyssBuddyR = (this.world && this.world.ABYSS_REALM_MAX_RADIUS ? this.world.ABYSS_REALM_MAX_RADIUS : 33.0) - 2.0;
        const bRad = Math.hypot(sideX, sideZ);
        if (bRad > maxAbyssBuddyR) {
          sideX *= maxAbyssBuddyR / bRad;
          sideZ *= maxAbyssBuddyR / bRad;
          gY = (this.world && typeof this.world._getRealmGroundHeight === 'function')
            ? this.world._getRealmGroundHeight('sea_of_light', sideX, sideZ)
            : (this.world ? this.world.getGroundHeight(sideX, sideZ) : -32.0);
        }
      }

      const isSeabird = Boolean(c.spec && c.spec.shape === 'seabird' && !inAbyss);
      const floorClearY = gY + 0.78 + (sizeScale > 1.8 ? sizeScale * 0.36 : 0);
      const surfCapY = inAbyss
        ? -12.5
        : (-0.48 - (sizeScale > 1.8 ? sizeScale * 0.28 : 0));
      const targetY = isSeabird
        ? (0.06 + Math.sin(elapsed * 2.0 + c.phase) * 0.04)
        : atSurface
        ? Math.max(floorClearY, -0.58 - Math.min(0.55, sizeScale * 0.16) + Math.sin(elapsed * 2.4 + c.phase) * 0.10)
        : Math.max(floorClearY, Math.min(surfCapY, py + (inAbyss ? 0.50 : 0.32) + Math.sin(elapsed * 2.4 + c.phase) * 0.14));

      const prevBX = c.root.position.x;
      const prevBZ = c.root.position.z;
      if (Math.hypot(sideX - prevBX, targetY - c.root.position.y, sideZ - prevBZ) > 14.0) {
        c.root.position.set(sideX, targetY, sideZ);
      } else {
        c.root.position.x += (sideX - prevBX) * Math.min(1, dt * 4.5);
        c.root.position.y += (targetY - c.root.position.y) * Math.min(1, dt * 4.5);
        c.root.position.z += (sideZ - prevBZ) * Math.min(1, dt * 4.5);
      }

      if (inAbyss && this.world && typeof this.world.resolveAbyssShipwreckCollision === 'function') {
        this.world.resolveAbyssShipwreckCollision(c.root.position, Math.max(0.48, sizeScale * 0.42));
        const colGY = typeof this.world._getRealmGroundHeight === 'function'
          ? this.world._getRealmGroundHeight('sea_of_light', c.root.position.x, c.root.position.z)
          : (this.world ? this.world.getGroundHeight(c.root.position.x, c.root.position.z) : -32.0);
        c.root.position.y = Math.min(-12.5, Math.max(colGY + 0.78, c.root.position.y));
      }

      const bvx = c.root.position.x - prevBX;
      const bvz = c.root.position.z - prevBZ;
      const moveSq = bvx * bvx + bvz * bvz;
      const desiredYaw = (moveSq > 0.0005 && pSpeed > 0.3) ? Math.atan2(bvx, bvz) : refYaw;
      c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, desiredYaw, Math.min(1, dt * 4.8));
      if (isPenguin) {
        c.root.rotation.x += ((1.50 + Math.sin(elapsed * 2.6 + c.phase) * 0.06) - c.root.rotation.x) * Math.min(1, dt * 6.0);
        c.root.rotation.z *= 0.85;
      } else {
        c.root.rotation.x *= 0.85;
        c.root.rotation.z *= 0.85;
      }
    } else if (onIceberg && ice && isPenguin) {
      c.penguinOnIce = true;
      const scaleY = sizeScale * 0.61;
      const pAng = Math.atan2(pz - ice.z, px - ice.x);
      const walkAng = pAng + 0.72;
      let sideX = ice.x + Math.cos(walkAng) * 1.42;
      let sideZ = ice.z + Math.sin(walkAng) * 1.42;
      const treeWX = ice.x + (typeof ice.treeLocalX === 'number' ? ice.treeLocalX : -0.72);
      const treeWZ = ice.z + (typeof ice.treeLocalZ === 'number' ? ice.treeLocalZ : -0.82);
      const minTreeDist = (typeof ice.treeRadius === 'number' ? ice.treeRadius : 1.78) + 0.08;
      const tDist = Math.hypot(sideX - treeWX, sideZ - treeWZ);
      if (tDist < minTreeDist) {
        const pushA = tDist > 1e-4 ? Math.atan2(sideZ - treeWZ, sideX - treeWX) : 0.78;
        sideX = treeWX + Math.cos(pushA) * minTreeDist;
        sideZ = treeWZ + Math.sin(pushA) * minTreeDist;
      }
      const surfY = (this.world.getIcebergSurfaceY && this.world.getIcebergSurfaceY(sideX, sideZ)) ?? (0.85 + (ice.bobOffset || 0));
      const waddleHop = pSpeed > 0.2 ? Math.abs(Math.sin(elapsed * 7.2 + c.phase)) * 0.05 : 0;
      c.root.position.x += (sideX - c.root.position.x) * Math.min(1, dt * 4.2);
      c.root.position.y += (surfY + scaleY + waddleHop - c.root.position.y) * Math.min(1, dt * 6.5);
      c.root.position.z += (sideZ - c.root.position.z) * Math.min(1, dt * 4.2);
      c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, Math.atan2(px - c.root.position.x, pz - c.root.position.z), Math.min(1, dt * 4.2));
      c.root.rotation.x = 0.03;
      c.root.rotation.z = pSpeed > 0.2 ? Math.sin(elapsed * 7.2 + c.phase) * 0.11 : 0;
    } else if (!inWater && (isPenguin || isCrab)) {
      // 해변 모래사장 위에서도 펭귄·꽃게 단짝은 주인 바로 옆을 아장아장 따라다님
      c.penguinOnIce = isPenguin;
      const sideX = px + Math.cos(pRotY) * 1.25 - Math.sin(pRotY) * 0.35;
      const sideZ = pz - Math.sin(pRotY) * 1.25 - Math.cos(pRotY) * 0.35;
      const gY = this.world ? this.world.getGroundHeight(sideX, sideZ) : 0.2;
      const liftY = isPenguin ? sizeScale * 0.61 : 0.14;
      const waddleHop = pSpeed > 0.2 ? Math.abs(Math.sin(elapsed * 7.2 + c.phase)) * 0.045 : 0;
      c.root.position.x += (sideX - c.root.position.x) * Math.min(1, dt * 4.5);
      c.root.position.y += (gY + liftY + waddleHop - c.root.position.y) * Math.min(1, dt * 6.5);
      c.root.position.z += (sideZ - c.root.position.z) * Math.min(1, dt * 4.5);
      c.root.rotation.y = this._lerpAngleY(c.root.rotation.y, pRotY, Math.min(1, dt * 4.5));
      c.root.rotation.x = isPenguin ? 0.03 : 0;
      c.root.rotation.z = (isPenguin && pSpeed > 0.2) ? Math.sin(elapsed * 7.2 + c.phase) * 0.10 : 0;
    } else {
      // 주인이 해변에 있을 때 수중 단짝 친구는 주인 바로 앞 에메랄드 물가에서 살랑이며 기다림
      c.penguinOnIce = false;
      const shoreAng = Math.hypot(px, pz) > 0.3 ? Math.atan2(pz, px) : (c.buddyWaitAngle || 0);
      const waitDrift = Math.sin(elapsed * 0.55 + c.phase) * 0.28;
      c.buddyWaitAngle = this._lerpAngleY(c.buddyWaitAngle || shoreAng, shoreAng + waitDrift, Math.min(1, dt * 1.2));
      const waitR = Math.max(26.0, 23.2 + sizeScale * 1.65) + Math.sin(elapsed * 0.7 + c.phase) * 1.1;
      const seaX = Math.cos(c.buddyWaitAngle) * waitR;
      const seaZ = Math.sin(c.buddyWaitAngle) * waitR;
      const seaGY = this.world ? this.world.getGroundHeight(seaX, seaZ) : -2.5;
      const waitY = Math.max(seaGY + 0.80, Math.min(-0.58, -1.25 - sizeScale * 0.20 + Math.sin(elapsed * 1.8 + c.phase) * 0.15));
      const prevX = c.root.position.x;
      const prevZ = c.root.position.z;
      c.root.position.x += (seaX - prevX) * Math.min(1, dt * 2.8);
      c.root.position.y += (waitY - c.root.position.y) * Math.min(1, dt * 3.0);
      c.root.position.z += (seaZ - prevZ) * Math.min(1, dt * 2.8);
      const moveDx = c.root.position.x - prevX;
      const moveDz = c.root.position.z - prevZ;
      if (moveDx * moveDx + moveDz * moveDz > 0.00004) {
        c.root.rotation.y = Math.atan2(moveDx, moveDz);
      } else {
        c.root.rotation.y = c.buddyWaitAngle + Math.PI * 0.5;
      }
    }

    // 꼬리·지느러미·척추·갓 애니메이션
    const anim = c.anim || {};
    const curSpeedMult = st.mv ? 1.25 : 0.85;
    const baseSwimFreq = c.isCetacean
      ? (c.effectiveScale >= 4.0 ? 1.85 : (c.effectiveScale >= 2.4 ? 2.45 : 3.25))
      : (2.6 + c.speed * 4.6);
    c.tailPhaseAcc = (c.tailPhaseAcc || 0) + dt * baseSwimFreq * (0.42 + curSpeedMult * 0.66);
    const t = c.tailPhaseAcc;

    if (c.isCetacean) {
      const isDolphinLike = Boolean(c.spec && (c.spec.shape === 'dolphin' || c.spec.shape === 'porpoise'));
      const spineAmp = c.effectiveScale >= 4.5 ? 0.86 : 1.0;
      let glideEnv = 1.0;
      if (isDolphinLike) {
        const glideCycle = ((t / (Math.PI * 2)) % 4.0 + 4.0) % 4.0;
        glideEnv = glideCycle < 2.8
          ? 1.0
          : (0.34 + 0.66 * Math.pow(Math.cos(((glideCycle - 2.8) / 1.2) * Math.PI), 2));
      }
      if (isDolphinLike && anim.headPivot) {
        anim.headPivot.rotation.x = -Math.sin(t + 0.30) * 0.075 * spineAmp * glideEnv;
      }
      if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = Math.sin(t - 0.55) * (isDolphinLike ? 0.245 : 0.155) * spineAmp * glideEnv;
      if (anim.tailTipBone) anim.tailTipBone.rotation.x = Math.sin(t - 1.15) * (isDolphinLike ? 0.325 : 0.195) * spineAmp * glideEnv;
      if (anim.tailPivot) anim.tailPivot.rotation.x = Math.sin(t - 1.78) * (isDolphinLike ? 0.365 : 0.280) * spineAmp * glideEnv;
      if (anim.finL && anim.finR) {
        if (isDolphinLike) {
          const spreadZ = 0.18 + (1.0 - Math.min(1.0, glideEnv)) * 0.10;
          const pitchFinX = -0.06 + Math.cos(t - 0.30) * 0.085 * glideEnv;
          anim.finL.rotation.z = spreadZ;
          anim.finR.rotation.z = -spreadZ;
          anim.finL.rotation.x = pitchFinX;
          anim.finR.rotation.x = pitchFinX;
        } else {
          const feather = Math.sin(t * 0.5 - 0.35) * 0.055;
          anim.finL.rotation.z = 0.15 + feather;
          anim.finR.rotation.z = -0.15 - feather;
        }
      }
    } else {
      if (anim.tailPivot && c.spec.shape !== 'coelacanth') {
        if (c.spec.id === 'scallop') {
          anim.tailPivot.rotation.x = -0.26 - Math.abs(Math.sin(t * 0.9)) * 0.34;
        } else if (c.isHorizontalFluke) {
          if (anim.pedunclePivot) anim.pedunclePivot.rotation.x = Math.sin(t - 0.42) * 0.14;
          if (anim.tailTipBone) anim.tailTipBone.rotation.x = Math.sin(t - 0.88) * 0.17;
          anim.tailPivot.rotation.x = Math.sin(t - 1.30) * 0.28;
        } else if (c.spec.shape === 'manta' || c.spec.shape === 'ray') {
          anim.tailPivot.rotation.y = Math.sin(t * 0.62 - 0.9) * 0.09;
          anim.tailPivot.rotation.x = Math.cos(t * 0.62 - 0.6) * 0.05;
        } else {
          anim.tailPivot.rotation.y = Math.sin(t) * 0.32;
        }
      }
      if (anim.finL && anim.finR) {
        if (isPenguin) {
          if (c.penguinOnIce) {
            const waddleFlap = 1.14 - Math.sin(elapsed * 7.6 + c.phase) * 0.14;
            anim.finL.rotation.set(0, 0, waddleFlap);
            anim.finR.rotation.set(0, 0, -waddleFlap);
          } else {
            const strokePhase = t * 1.45;
            const flap = Math.sin(strokePhase) * 0.56;
            const feather = Math.cos(strokePhase) * 0.22;
            anim.finL.rotation.set(-1.50 + feather, -flap, 0.14);
            anim.finR.rotation.set(-1.50 + feather, flap, -0.14);
          }
        } else if (c.spec.shape === 'manta' || c.spec.shape === 'ray') {
          const innerFlap = Math.sin(t * 0.62) * (c.spec.shape === 'manta' ? 0.24 : 0.18);
          anim.finL.rotation.z = innerFlap;
          anim.finR.rotation.z = -innerFlap;
          if (anim.wingTipL && anim.wingTipR) {
            const tipLag = Math.sin(t * 0.62 - 0.85) * 0.20;
            anim.wingTipL.rotation.z = tipLag;
            anim.wingTipR.rotation.z = -tipLag;
          }
        } else if (c.spec.shape === 'otter') {
          if (c.spec.id === 'koreanotter') {
            const foreKick = Math.sin(t * 1.35) * 0.34;
            const hindKick = Math.sin(t * 1.35 - 1.4) * 0.38;
            anim.finL.rotation.x = 0.28 + foreKick;
            anim.finR.rotation.x = 0.28 - foreKick;
            anim.finL.rotation.z = 0.08;
            anim.finR.rotation.z = -0.08;
            if (anim.hindLegL && anim.hindLegR) {
              anim.hindLegL.rotation.x = 0.32 - hindKick;
              anim.hindLegR.rotation.x = 0.32 + hindKick;
            }
          } else {
            const cuddle = Math.sin(t * 0.9) * 0.065;
            anim.finL.rotation.z = cuddle;
            anim.finR.rotation.z = -cuddle;
          }
        } else if (c.spec.shape === 'dumbo' || c.spec.shape === 'vampiresquid') {
          const ePhase = t * 0.62;
          const flapZ = Math.sin(ePhase) * 0.38;
          const pitchX = Math.cos(ePhase) * 0.22;
          const sweepY = Math.sin(ePhase * 0.5) * 0.12;
          anim.finL.rotation.set(pitchX, sweepY, flapZ);
          anim.finR.rotation.set(pitchX, -sweepY, -flapZ);
          if (anim.earTipL && anim.earTipR) {
            const tipFlap = Math.sin(ePhase - 1.15) * 0.36;
            const tipPitch = Math.cos(ePhase - 0.95) * 0.18;
            anim.earTipL.rotation.set(tipPitch, 0, tipFlap);
            anim.earTipR.rotation.set(tipPitch, 0, -tipFlap);
          }
        } else if (c.spec.shape === 'coelacanth') {
          const coeFinPhase = t * 0.54;
          const row = Math.sin(coeFinPhase) * 0.36;
          const feather = Math.cos(coeFinPhase) * 0.14;
          anim.finL.rotation.set(row, 0, 0.16 + feather);
          anim.finR.rotation.set(-row, 0, -0.16 - feather);
          if (anim.pelvicL && anim.pelvicR) {
            anim.pelvicL.rotation.set(-row, 0, 0.14 - feather * 0.8);
            anim.pelvicR.rotation.set(row, 0, -0.14 + feather * 0.8);
          }
        } else if (c.spec.shape === 'clione') {
          const flapZ = Math.sin(t * 1.15) * 0.52;
          const pitchX = Math.cos(t * 1.15) * 0.24;
          anim.finL.rotation.set(pitchX, 0, -flapZ);
          anim.finR.rotation.set(pitchX, 0, flapZ);
        } else if (c.spec.shape === 'angler') {
          const handWave = t * 1.12;
          const paddY = Math.sin(handWave) * 0.38;
          const paddZ = Math.cos(handWave) * 0.24;
          anim.finL.rotation.set(0.08, 0.22 + paddY, 0.12 + paddZ);
          anim.finR.rotation.set(0.08, -0.22 - paddY, -0.12 - paddZ);
        } else if (c.spec.shape === 'turtle') {
          const turtleCyc = ((t * 0.42) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          let liftAngle = -0.04;
          let downPitch = 0.03;
          let fwdSweep = -0.08;
          if (turtleCyc < Math.PI * 1.28) {
            const uStroke = turtleCyc / (Math.PI * 1.28);
            const pAng = uStroke * Math.PI * 2.0;
            liftAngle = Math.sin(pAng) * 0.46 + 0.04;
            downPitch = Math.cos(pAng) * 0.24;
            fwdSweep = Math.cos(pAng - 0.35) * 0.18;
          } else {
            const uGlide = (turtleCyc - Math.PI * 1.28) / (Math.PI * 0.72);
            liftAngle = -0.04 + Math.sin(uGlide * Math.PI) * 0.045;
            downPitch = 0.03;
            fwdSweep = -0.08 + Math.sin(uGlide * Math.PI) * 0.03;
          }
          anim.finL.rotation.set(downPitch, fwdSweep, -liftAngle);
          anim.finR.rotation.set(downPitch, -fwdSweep, liftAngle);
          if (anim.headPivot) {
            anim.headPivot.rotation.x = -Math.sin(turtleCyc) * 0.045;
          }
          if (anim.pelvicL && anim.pelvicR) {
            const rudderX = 0.06 + Math.sin(turtleCyc - 1.15) * 0.12;
            const rudderZ = 0.05 + Math.cos(turtleCyc - 1.15) * 0.05;
            anim.pelvicL.rotation.set(rudderX, 0.22, rudderZ);
            anim.pelvicR.rotation.set(rudderX, -0.22, -rudderZ);
          }
        } else {
          const flap = Math.sin(t * 0.88) * 0.24;
          anim.finL.rotation.z = flap;
          anim.finR.rotation.z = -flap;
        }
      }
    }
    if (anim.bell) {
      const pulseWave = Math.sin(t * 0.62);
      const bs = anim.bellBaseScale || [1.14, 1.06, 1.14];
      anim.bell.scale.set(bs[0] * (1 + pulseWave * 0.10), bs[1] * (1 - pulseWave * 0.11), bs[2] * (1 + pulseWave * 0.10));
    }
    if (anim.spineBones && anim.spineBones.length >= 4) {
      if (c.spec && c.spec.shape === 'coelacanth') {
        const coeWave = t * 0.62;
        const coeAmps = [-0.035, 0.065, 0.125, 0.195, 0.265];
        let prevTheta = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const amp = coeAmps[b] !== undefined ? coeAmps[b] : 0.265;
          const th = Math.sin(coeWave - b * 0.85) * amp;
          anim.spineBones[b].rotation.y = th - prevTheta;
          prevTheta = th;
        }
        if (anim.d2Pivot) anim.d2Pivot.rotation.y = Math.sin(coeWave - 2.1) * 0.24;
        if (anim.analPivot) anim.analPivot.rotation.y = Math.sin(coeWave - 2.1) * 0.24;
      } else {
        let prevTheta = 0;
        for (let b = 0; b < anim.spineBones.length; b++) {
          const theta = Math.sin(t * 0.85 - b * 1.1) * (0.04 + b * 0.055);
          anim.spineBones[b].rotation.y = theta - prevTheta;
          prevTheta = theta;
        }
      }
    }
    if (c.spec && (c.spec.shape === 'dumbo' || c.spec.shape === 'vampiresquid')) {
      this._animateCephalopodBellSwim(c, anim, t, faceMode ? 0.20 : curSpeedMult, dt);
    } else if (anim.octoArms && anim.octoArms.length) {
      for (let k = 0; k < anim.octoArms.length; k++) {
        const oa = anim.octoArms[k];
        const waveA = t * 0.78 - k * 0.82;
        oa.base.rotation.set(Math.sin(waveA) * 0.15, oa.baseRotY, 0);
        if (oa.tip) oa.tip.rotation.set(Math.sin(waveA - 0.95) * 0.24, 0, 0);
      }
    }
    this._updateCreatureAbyssGlow(c, dt, elapsed, {
      isBuddy: Boolean(opts && opts.isBuddy),
      isSwimPartner: Boolean(opts && (opts.isSwimPartner || opts.exactFishPos))
    });
  }

  _syncPufferInflationAndSpines(c, anim, uRaw) {
    if (!anim) return;
    const THREE = window.THREE;
    const u = Math.max(0, Math.min(1.08, uRaw || 0));
    if (anim.puffGroup) {
      anim.puffGroup.scale.set(1 + 1.05 * u, 1 + 1.08 * u, 1 + 0.68 * u);
    }
    if (anim.finL && anim.finR) {
      if (typeof anim.finL.userData.baseX === 'number') {
        anim.finL.position.x = anim.finL.userData.baseX * (1 + 0.72 * u);
      }
      if (typeof anim.finR.userData.baseX === 'number') {
        anim.finR.position.x = anim.finR.userData.baseX * (1 + 0.72 * u);
      }
    }
    if (Array.isArray(anim.spinePivots) && anim.spinePivots.length > 0) {
      const erectT = Math.max(0, Math.min(1, u));
      if (!this._tmpSpineQFlat) this._tmpSpineQFlat = new THREE.Quaternion();
      if (!this._tmpSpineQErect) this._tmpSpineQErect = new THREE.Quaternion();
      for (let k = 0; k < anim.spinePivots.length; k++) {
        const spPiv = anim.spinePivots[k];
        const fq = spPiv && spPiv.userData && spPiv.userData.flatQ;
        const eq = spPiv && spPiv.userData && spPiv.userData.erectQ;
        if (fq && eq) {
          this._tmpSpineQFlat.set(fq[0], fq[1], fq[2], fq[3]);
          this._tmpSpineQErect.set(eq[0], eq[1], eq[2], eq[3]);
          spPiv.quaternion.copy(this._tmpSpineQFlat).slerp(this._tmpSpineQErect, erectT);
          const fs = spPiv.userData.flatScale || [0.048, 0.055, 0.048];
          const es = spPiv.userData.erectScale || [0.165, 0.340, 0.165];
          spPiv.scale.set(
            fs[0] + (es[0] - fs[0]) * erectT,
            fs[1] + (es[1] - fs[1]) * erectT,
            fs[2] + (es[2] - fs[2]) * erectT
          );
        }
      }
    }
  }

  _getCephalopodBellWave(p) {
    // 정지 구간·모서리 0% 무한 미분 가능(C∞) 비대칭 수중 실크 조화파
    return (Math.sin(p) + 0.26 * Math.sin(2.0 * p - 0.70)) * 0.82;
  }

  _animateCephalopodBellSwim(c, anim, t, curSpeedMult, dt) {
    if (!c || !anim) return;
    const isVamp = Boolean(c.spec && c.spec.shape === 'vampiresquid');
    const isHover = Boolean(c.aiBehavior === 'hovering' || (typeof curSpeedMult === 'number' && curSpeedMult < 0.32));
    const stepDt = typeof dt === 'number' && dt > 0 ? dt : 0.016;

    const baseFreq = isVamp ? 0.48 : 0.54;
    const w0 = t * baseFreq;
    const targetAmp = isHover ? 0.55 : 1.0;
    const prevAmp = typeof c._bellAmpScale === 'number' ? c._bellAmpScale : targetAmp;
    const ampScale = prevAmp + (targetAmp - prevAmp) * Math.min(1, stepDt * 3.5);
    c._bellAmpScale = ampScale;

    if (anim.octoArms && anim.octoArms.length) {
      for (let k = 0; k < anim.octoArms.length; k++) {
        const oa = anim.octoArms[k];
        if (!oa || !oa.base) continue;

        // 8개 다리 둘레 방향 자연 파동 시차 + 뿌리 -> 중간 -> 끝단 3단 물 저항 지연(Follow-Through S-Wave)
        const armOffset = Math.sin(oa.baseRotY) * 0.32 + Math.cos(oa.baseRotY * 2.0) * 0.15;
        const wBase = w0 + armOffset;
        const wMid = wBase - 0.92;
        const wTip = wBase - 1.88;

        const fBase = this._getCephalopodBellWave(wBase) * ampScale;
        const fMid = this._getCephalopodBellWave(wMid) * ampScale;
        const fTip = this._getCephalopodBellWave(wTip) * ampScale;

        if (isVamp) {
          // 흡혈오징어: 과도한 우산 뒤집힘 없이 둥근 벨벳 종 곡선(-0.16 rad 내외) <-> 유연한 튤립 물방울(+0.36 rad) S-리본 파동
          oa.base.rotation.set(
            0.10 + 0.26 * fBase,
            oa.baseRotY + Math.sin(wBase * 0.65 + k * 0.9) * 0.055,
            Math.cos(wBase * 0.65 + k) * 0.04
          );
          if (oa.mid) {
            oa.mid.rotation.set(
              0.08 + 0.22 * fMid,
              Math.sin(wMid * 0.7 + k) * 0.045,
              Math.cos(wMid - 0.5 + k * 0.8) * 0.055
            );
          }
          if (oa.tip) {
            oa.tip.rotation.set(
              -0.08 + 0.20 * fTip + Math.sin(t * 1.15 + k * 0.7) * 0.07,
              0,
              Math.sin(wTip + k * 0.8) * 0.085
            );
          }
        } else {
          // 덤보문어: 말랑말랑한 푸딩-실크 치마가 살랑살랑 숨 쉬듯 물결치며 오므렸다 풀어지는 유체 곡선
          oa.base.rotation.set(
            0.11 + 0.23 * fBase,
            oa.baseRotY + Math.sin(wBase * 0.7 + k * 0.85) * 0.05,
            Math.cos(wBase * 0.7 + k) * 0.035
          );
          if (oa.mid) {
            oa.mid.rotation.set(
              0.06 + 0.20 * fMid,
              Math.sin(wMid * 0.75 + k) * 0.04,
              Math.cos(wMid - 0.4 + k * 0.8) * 0.05
            );
          }
          if (oa.tip) {
            oa.tip.rotation.set(
              -0.14 + 0.24 * fTip,
              0,
              Math.sin(wTip + k * 0.85) * 0.07
            );
          }
        }
      }
    }

    if (anim.mantleRoot) {
      const mWave = this._getCephalopodBellWave(w0 + 0.35) * ampScale;
      anim.mantleRoot.scale.set(
        1.0 - 0.055 * mWave,
        1.0 + 0.065 * mWave,
        1.0 - 0.055 * mWave
      );
    }

    if (anim.swimTiltGroup && c._wildState !== 'dumbo_somersault') {
      const baseTilt = isHover ? 0.14 : (isVamp ? 0.62 : 0.52);
      const targetSwimTilt = baseTilt + Math.sin(w0 - 0.45) * 0.055 * ampScale;
      anim.swimTiltGroup.rotation.x += (targetSwimTilt - anim.swimTiltGroup.rotation.x) * Math.min(1, stepDt * 3.2);
    }
  }

  _ensureCreatureGlowCache(target) {
    if (!target || !target.root) return null;
    if (target._glowNodesCached) return target._glowNodesCached;
    const cache = {
      vampOrbs: [],
      vampHalos: [],
      dumboCore: null,
      dumboHalo: null,
      anglerCore: null,
      anglerHalo: null,
      anglerMist: null,
      barreleyeHalos: [],
      queenAurora: null,
      clioneCore: null,
      clioneHalo: null,
      combCore: null,
      combAurora: null
    };
    target.root.traverse(node => {
      if (!node || !node.userData || !node.userData.glowRole) return;
      const r = node.userData.glowRole;
      if (r === 'vamp_orb') cache.vampOrbs[node.userData.glowIdx || 0] = node;
      else if (r === 'vamp_halo') cache.vampHalos[node.userData.glowIdx || 0] = node;
      else if (r === 'dumbo_core') cache.dumboCore = node;
      else if (r === 'dumbo_halo') cache.dumboHalo = node;
      else if (r === 'angler_core') cache.anglerCore = node;
      else if (r === 'angler_halo') cache.anglerHalo = node;
      else if (r === 'angler_mist') cache.anglerMist = node;
      else if (r === 'barreleye_halo') cache.barreleyeHalos.push(node);
      else if (r === 'queen_aurora') cache.queenAurora = node;
      else if (r === 'clione_core') cache.clioneCore = node;
      else if (r === 'clione_halo') cache.clioneHalo = node;
      else if (r === 'comb_core') cache.combCore = node;
      else if (r === 'comb_aurora') cache.combAurora = node;
    });
    target._glowNodesCached = cache;
    return cache;
  }

  _resetCreatureGlowNodes(target) {
    if (target) target._combBioWasLit = false;
    const cache = target && target._glowNodesCached;
    if (!cache) return;
    for (let i = 0; i < cache.vampOrbs.length; i++) {
      const n = cache.vampOrbs[i];
      if (n) n.scale.setScalar(n.userData.baseScale || 0.036);
    }
    for (let i = 0; i < cache.vampHalos.length; i++) {
      const n = cache.vampHalos[i];
      if (n) n.scale.setScalar(n.userData.baseScale || 0.095);
    }
    if (cache.dumboCore) {
      const bs = cache.dumboCore.userData.baseScale || [0.125, 0.145, 0.125];
      cache.dumboCore.scale.set(bs[0], bs[1], bs[2]);
    }
    if (cache.dumboHalo) cache.dumboHalo.scale.setScalar(cache.dumboHalo.userData.baseScale || 0.26);
    if (cache.anglerCore) cache.anglerCore.scale.setScalar(cache.anglerCore.userData.baseScale || 0.084);
    if (cache.anglerHalo) cache.anglerHalo.scale.setScalar(cache.anglerHalo.userData.baseScale || 0.174);
    if (cache.anglerMist) cache.anglerMist.scale.setScalar(cache.anglerMist.userData.baseScale || 0.258);
    for (let i = 0; i < cache.barreleyeHalos.length; i++) {
      const n = cache.barreleyeHalos[i];
      if (n) {
        n.scale.setScalar(n.userData.baseScale || 0.092);
        if (n.userData._ownGlowMat && n.material) n.material.opacity = n.userData.baseOpacity || 0.32;
      }
    }
    if (cache.queenAurora) cache.queenAurora.scale.setScalar(cache.queenAurora.userData.baseScale || 0.48);
    if (cache.clioneCore) {
      const bs = cache.clioneCore.userData.baseScale || [0.088, 0.122, 0.080];
      cache.clioneCore.scale.set(bs[0], bs[1], bs[2]);
    }
    if (cache.clioneHalo) cache.clioneHalo.scale.setScalar(cache.clioneHalo.userData.baseScale || 0.185);
    if (cache.combCore) {
      const bs = cache.combCore.userData.baseScale || [0.14, 0.42, 0.12];
      cache.combCore.scale.set(bs[0], bs[1], bs[2]);
      if (cache.combCore.material) {
        cache.combCore.material.opacity = cache.combCore.userData.baseOpacity ?? 0.36;
        cache.combCore.material.color.setHex(cache.combCore.userData.baseColorHex ?? 0xa5f3fc);
      }
    }
    if (cache.combAurora) {
      const bs = cache.combAurora.userData.baseScale || [0.28, 0.56, 0.24];
      cache.combAurora.scale.set(bs[0], bs[1], bs[2]);
      if (cache.combAurora.material) {
        cache.combAurora.material.opacity = cache.combAurora.userData.baseOpacity ?? 0.24;
        cache.combAurora.material.color.setHex(cache.combAurora.userData.baseColorHex ?? 0xc084fc);
      }
    }
  }

  _ensureCreatureBioGlowMaterials(c) {
    if (!c || !c.root) return [];
    if (Array.isArray(c._bioGlowMatEntries)) return c._bioGlowMatEntries;
    const entries = [];
    const clonedMap = new Map();
    c.root.traverse(node => {
      if (!node || !node.isMesh || !node.material) return;
      if (node.userData && node.userData.glowRole) return;
      const cloneSingleMat = (mat) => {
        if (!mat || !mat.isMeshStandardMaterial || !mat.emissive) return mat;
        // 무지개 빗해파리 8줄 프리즘 섬모 등 커스텀 onBeforeCompile 핵심 외피 재질은 원형 보존
        if (mat.userData && mat.userData.skipBioGlowClone) return mat;
        // 까만 눈동자(pupil) 재질은 생체발광 대상에서 제외하여 초롱초롱한 눈망울 보존
        const lum = (mat.color ? (mat.color.r + mat.color.g + mat.color.b) : 1.0);
        const emLum = (mat.emissive.r + mat.emissive.g + mat.emissive.b);
        if (lum < 0.18 && emLum < 0.06) return mat;
        if (clonedMap.has(mat)) return clonedMap.get(mat);
        const cloned = mat.clone();
        if (typeof mat.onBeforeCompile === 'function') {
          cloned.onBeforeCompile = mat.onBeforeCompile;
        }
        if (typeof mat.customProgramCacheKey === 'function') {
          cloned.customProgramCacheKey = mat.customProgramCacheKey;
        }
        clonedMap.set(mat, cloned);
        entries.push({
          mat: cloned,
          origEmissive: cloned.emissive.clone(),
          origEmissiveInt: typeof cloned.emissiveIntensity === 'number' ? cloned.emissiveIntensity : 0
        });
        return cloned;
      };
      if (Array.isArray(node.material)) {
        node.material = node.material.map(cloneSingleMat);
      } else {
        node.material = cloneSingleMat(node.material);
      }
    });
    c._bioGlowMatEntries = entries;
    return entries;
  }

  _restoreCreatureBioGlowMaterials(c) {
    if (!c || !c._bioGlowWasLit) return;
    c._bioGlowWasLit = false;
    const entries = c._bioGlowMatEntries;
    if (!Array.isArray(entries)) return;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e && e.mat && e.mat.emissive) {
        e.mat.emissive.copy(e.origEmissive);
        e.mat.emissiveIntensity = e.origEmissiveInt;
      }
    }
  }

  playAbyssGlowReply(target) {
    if (!target || !target.root) return;
    this._ensureCreatureGlowCache(target);
    this._ensureCreatureBioGlowMaterials(target);
    target._glowReplyDur = 2.3;
    target._glowReplyT = 2.3;
    target._glowReplyActive = true;
  }

  _updateCreatureAbyssGlow(c, dt, elapsed, opts = null) {
    if (!c || !c.root) return;
    const THREE = window.THREE;
    const inAbyss = this.activeSpace === 'sea_of_light';
    const isBuddyNow = Boolean(opts && opts.isBuddy);
    const isSwimPartnerNow = Boolean((opts && opts.isSwimPartner) || c._isRiddenByLocalPlayer);
    const sid = (c.spec && c.spec.id) || c.speciesId || '';

    // 2D 빌보드 평면 스프라이트가 3D 생물 메쉬를 가로지르며 반원 절단면을 만들지 않도록 영구 비활성화
    if (c._buddyHaloSprite && c._buddyHaloSprite.visible) c._buddyHaloSprite.visible = false;
    if (c._bioCoreSprite && c._bioCoreSprite.visible) c._bioCoreSprite.visible = false;
    if (c._glowReplySprite && c._glowReplySprite.visible) c._glowReplySprite.visible = false;

    // 1) 통합 생체발광 강도(bioGlowLevel) 산출: 단짝 동행 / 함께·탑승 유영 / 빛 신호 화답 단일 파이프라인
    let replyProg = 0;
    let replyEnv = 0;
    let elapsedReply = 0;
    let replyGlow = 0;
    const hadReplyActive = Boolean(c._glowReplyActive);

    if ((c._glowReplyT || 0) > 0) {
      c._glowReplyT = Math.max(0, c._glowReplyT - dt);
      const dur = c._glowReplyDur || 2.3;
      elapsedReply = dur - c._glowReplyT;
      replyProg = Math.max(0, Math.min(1, elapsedReply / dur));
      const rawSin = Math.max(0, Math.sin(replyProg * Math.PI));
      replyEnv = Math.pow(rawSin, 0.72);
      if (c._glowReplyT > 0) {
        replyGlow = 1.20 * replyEnv;
      }
    }

    let bioGlowLevel = 0;
    if (inAbyss) {
      const breath = 0.5 + 0.5 * Math.sin((elapsed * Math.PI * 2.0) / 2.8 + (c.phase || 0));
      const isBoosting = Boolean(isSwimPartnerNow && (c._rideSpeedMult || 1) > 1.8);
      const partnerGlow = (isBoosting ? 1.00 : 0.80) + 0.14 * breath;
      const buddyGlow = 0.62 + 0.12 * breath;
      const followGlow = isSwimPartnerNow ? partnerGlow : (isBuddyNow ? buddyGlow : 0);
      bioGlowLevel = Math.max(followGlow, replyGlow);
    }

    if (bioGlowLevel > 0.005) {
      const glowCol = this._tmpBioGlowCol || (this._tmpBioGlowCol = new THREE.Color());
      const coreCol = this._tmpBioCoreCol || (this._tmpBioCoreCol = new THREE.Color());
      if (sid === 'combjelly') {
        glowCol.setHSL((elapsed * 0.32 + replyProg * 0.9) % 1.0, 0.92, 0.68);
      } else {
        glowCol.set(this._getSpeciesAbyssGlowHex(c));
      }

      // (A) 3D 생물 곡면 자체 머티리얼 발광(emissive)을 차분하고 은은하게 적용
      const matEntries = this._ensureCreatureBioGlowMaterials(c);
      const lerpFactor = Math.min(0.76, bioGlowLevel * 0.56);
      const addEmissiveInt = bioGlowLevel * 0.66;
      for (let i = 0; i < matEntries.length; i++) {
        const entry = matEntries[i];
        entry.mat.emissive.copy(entry.origEmissive).lerp(glowCol, lerpFactor);
        entry.mat.emissiveIntensity = entry.origEmissiveInt + addEmissiveInt;
      }
      c._bioGlowWasLit = true;

      // (B) 무지개 빗해파리는 외피 프리즘 셰이더를 보존한 채 내부 3D 코어·오로라 메쉬로 무지개 생체발광 연출
      if (sid === 'combjelly') {
        const combCache = this._ensureCreatureGlowCache(c);
        const clampedLv = Math.min(1.3, bioGlowLevel);
        const scaleMult = 1.0 + 0.55 * clampedLv;
        if (combCache && combCache.combCore) {
          const bs = combCache.combCore.userData.baseScale || [0.14, 0.42, 0.12];
          combCache.combCore.scale.set(bs[0] * scaleMult, bs[1] * scaleMult, bs[2] * scaleMult);
          if (combCache.combCore.material) {
            combCache.combCore.material.color.copy(glowCol);
            combCache.combCore.material.opacity = Math.min(0.92, (combCache.combCore.userData.baseOpacity ?? 0.36) + 0.48 * Math.min(1.2, bioGlowLevel));
          }
        }
        if (combCache && combCache.combAurora) {
          const bs = combCache.combAurora.userData.baseScale || [0.28, 0.56, 0.24];
          coreCol.setHSL((elapsed * 0.32 + replyProg * 0.9 + 0.35) % 1.0, 0.90, 0.66);
          combCache.combAurora.scale.set(bs[0] * scaleMult, bs[1] * scaleMult, bs[2] * scaleMult);
          if (combCache.combAurora.material) {
            combCache.combAurora.material.color.copy(coreCol);
            combCache.combAurora.material.opacity = Math.min(0.84, (combCache.combAurora.userData.baseOpacity ?? 0.24) + 0.44 * Math.min(1.2, bioGlowLevel));
          }
        }
        c._combBioWasLit = true;
      }
    } else {
      this._restoreCreatureBioGlowMaterials(c);
      if (c._combBioWasLit) {
        this._resetCreatureGlowNodes(c);
      }
    }

    // 2) 빛 신호 화답 중 종별 생체발광 기관·모션 연출 (2D 빌보드 0개, 순수 3D 유기체 발광·움직임만 구동)
    if ((c._glowReplyT || 0) <= 0) {
      if (hadReplyActive) {
        c._glowReplyActive = false;
        this._resetCreatureGlowNodes(c);
      }
      return;
    }

    const anim = c.anim || {};
    const cache = this._ensureCreatureGlowCache(c);

    if (sid === 'vampiresquid') {
      if (cache) {
        for (let k = 0; k < 8; k++) {
          const localT = elapsedReply - k * 0.14;
          let kEnv = 0;
          if (localT > 0 && localT < 0.82) {
            kEnv = Math.sin((localT / 0.82) * Math.PI);
          }
          const mult = 1.0 + 1.5 * kEnv;
          const orb = cache.vampOrbs[k];
          const halo = cache.vampHalos[k];
          if (orb) orb.scale.setScalar((orb.userData.baseScale || 0.036) * mult);
          if (halo) halo.scale.setScalar((halo.userData.baseScale || 0.095) * mult);
        }
      }
      if (anim.octoArms && anim.octoArms.length) {
        for (let k = 0; k < anim.octoArms.length; k++) {
          const oa = anim.octoArms[k];
          if (oa && oa.base) oa.base.rotation.x -= 0.12 * replyEnv;
        }
      }
    } else if (sid === 'combjelly') {
      if (anim.bell) {
        const bellWave = 1.0 + Math.sin(replyProg * Math.PI * 4.0) * 0.15 * replyEnv;
        anim.bell.scale.x *= bellWave;
        anim.bell.scale.y *= (2.0 - bellWave);
        anim.bell.scale.z *= bellWave;
      }
    } else if (sid === 'dumbooctopus') {
      if (anim.finL && anim.finR) {
        const extraFlap = Math.sin(elapsed * 10.5 + (c.phase || 0)) * 0.32 * replyEnv;
        anim.finL.rotation.z += extraFlap;
        anim.finR.rotation.z -= extraFlap;
      }
    } else if (sid === 'angler') {
      const blink3 = 0.5 - 0.5 * Math.cos(replyProg * Math.PI * 2.0 * 3.0);
      const mult = 1.0 + 0.95 * blink3;
      if (cache) {
        if (cache.anglerCore) cache.anglerCore.scale.setScalar((cache.anglerCore.userData.baseScale || 0.084) * mult);
        if (cache.anglerHalo) cache.anglerHalo.scale.setScalar((cache.anglerHalo.userData.baseScale || 0.174) * mult);
        if (cache.anglerMist) cache.anglerMist.scale.setScalar((cache.anglerMist.userData.baseScale || 0.258) * (1.0 + 0.80 * blink3));
      }
    } else if (sid === 'barreleye') {
      if (cache && cache.barreleyeHalos.length) {
        for (let i = 0; i < cache.barreleyeHalos.length; i++) {
          const hNode = cache.barreleyeHalos[i];
          if (!hNode) continue;
          if (!hNode.userData._ownGlowMat && hNode.material) {
            hNode.material = hNode.material.clone();
            hNode.userData._ownGlowMat = true;
            if (!c._clonedGlowMats) c._clonedGlowMats = [];
            c._clonedGlowMats.push(hNode.material);
          }
          if (hNode.material) {
            hNode.material.opacity = 0.32 + (0.96 - 0.32) * replyEnv;
          }
          hNode.scale.setScalar((hNode.userData.baseScale || 0.092) * (1.0 + 0.70 * replyEnv));
        }
      }
    } else if (sid === 'phantom_queen_jelly') {
      if (cache && cache.queenAurora) {
        cache.queenAurora.scale.setScalar((cache.queenAurora.userData.baseScale || 0.48) * (1.0 + 0.90 * replyEnv));
      }
      if (anim.bell) {
        const bigPulse = Math.sin(replyProg * Math.PI) * 0.22;
        anim.bell.scale.x *= (1.0 + bigPulse);
        anim.bell.scale.y *= (1.0 - bigPulse * 0.62);
        anim.bell.scale.z *= (1.0 + bigPulse);
      }
    } else if (sid === 'clione') {
      const p2 = Math.pow(Math.sin(replyProg * Math.PI * 2.0), 2) * replyEnv;
      if (cache && cache.clioneCore) {
        const bs = cache.clioneCore.userData.baseScale || [0.088, 0.122, 0.080];
        const m = 1.0 + 0.58 * p2;
        cache.clioneCore.scale.set(bs[0] * m, bs[1] * m, bs[2] * m);
      }
      if (cache && cache.clioneHalo) {
        cache.clioneHalo.scale.setScalar((cache.clioneHalo.userData.baseScale || 0.185) * (1.0 + 0.90 * p2));
      }
      if (anim.finL && anim.finR) {
        const extraWing = Math.sin(elapsed * 13.5 + (c.phase || 0)) * 0.40 * replyEnv;
        anim.finL.rotation.z += extraWing;
        anim.finR.rotation.z -= extraWing;
      }
    }
  }
}

window.Game.SeaCreaturesManager = SeaCreaturesManager;
