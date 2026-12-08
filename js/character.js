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
      const bytes = new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength);
      tex = new T.DataTexture(bytes, width, height);
      tex.flipY = true;
      tex.magFilter = T.LinearFilter;
      tex.minFilter = T.LinearFilter;
      tex.generateMipmaps = false;
      c.width = 0;
      c.height = 0;
    } catch (e) { tex = null; }
  }
  if (!tex) tex = new T.CanvasTexture(c);
  if (opts.anisotropy && opts.anisotropy > 0) {
    tex.anisotropy = opts.anisotropy;
  }
  if (opts.repeat && T.RepeatWrapping) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
  }
  if (opts.isSRGB !== false) window.Game.setSRGB(tex);
  tex.needsUpdate = true;
  return tex;
};

// ============================================================================
// 정적 다중 메쉬 병합 및 섹터 배칭 유틸리티 (음수 스케일 미러링 법선·와인딩 완벽 보존)
// ============================================================================
window.Game.BatchUtils = window.Game.BatchUtils || (function () {
  let _tmpVec3 = null;
  let _tmpNorm3 = null;
  let _tmpNormMat = null;
  let _idMat4 = null;

  function _ensureTmp() {
    const T = window.THREE;
    if (!_tmpVec3 && T) {
      _tmpVec3 = new T.Vector3();
      _tmpNorm3 = new T.Vector3();
      _tmpNormMat = new T.Matrix3();
      _idMat4 = new T.Matrix4();
    }
  }

  function bakeGeometry(geo, matrix4) {
    const T = window.THREE;
    if (!T || !geo || !geo.attributes || !geo.attributes.position) return null;
    _ensureTmp();
    const m4 = matrix4 || _idMat4;
    const det = m4.determinant();
    if (Math.abs(det) < 1e-11) return null;

    if (!geo.attributes.normal && typeof geo.computeVertexNormals === 'function') {
      geo.computeVertexNormals();
    }

    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    const uvAttr = geo.attributes.uv;
    const colAttr = geo.attributes.color;
    const vCount = posAttr.count;
    if (vCount === 0) return null;

    _tmpNormMat.getNormalMatrix(m4);

    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const colors = colAttr ? new Float32Array(vCount * 3) : null;

    for (let i = 0; i < vCount; i++) {
      _tmpVec3.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(m4);
      positions[i * 3] = _tmpVec3.x;
      positions[i * 3 + 1] = _tmpVec3.y;
      positions[i * 3 + 2] = _tmpVec3.z;

      if (normAttr) {
        _tmpNorm3.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(_tmpNormMat);
        const nLen = _tmpNorm3.length();
        if (nLen > 1e-8) {
          normals[i * 3] = _tmpNorm3.x / nLen;
          normals[i * 3 + 1] = _tmpNorm3.y / nLen;
          normals[i * 3 + 2] = _tmpNorm3.z / nLen;
        } else {
          normals[i * 3 + 1] = 1;
        }
      } else {
        normals[i * 3 + 1] = 1;
      }

      if (uvAttr) {
        uvs[i * 2] = uvAttr.getX(i);
        uvs[i * 2 + 1] = uvAttr.getY(i);
      }

      if (colors && colAttr) {
        colors[i * 3] = colAttr.getX(i);
        colors[i * 3 + 1] = colAttr.getY(i);
        colors[i * 3 + 2] = colAttr.getZ(i);
      }
    }

    const flipWinding = det < 0;
    const srcIdx = geo.index;
    let indices;
    if (srcIdx && srcIdx.count > 0) {
      const iCount = srcIdx.count;
      indices = new Uint32Array(iCount);
      if (flipWinding) {
        for (let i = 0; i < iCount; i += 3) {
          indices[i] = srcIdx.getX(i);
          indices[i + 1] = i + 2 < iCount ? srcIdx.getX(i + 2) : srcIdx.getX(i + 1);
          indices[i + 2] = srcIdx.getX(i + 1);
        }
      } else {
        for (let i = 0; i < iCount; i++) {
          indices[i] = srcIdx.getX(i);
        }
      }
    } else {
      indices = new Uint32Array(vCount);
      if (flipWinding) {
        for (let i = 0; i < vCount; i += 3) {
          indices[i] = i;
          indices[i + 1] = i + 2 < vCount ? i + 2 : i + 1;
          indices[i + 2] = i + 1;
        }
      } else {
        for (let i = 0; i < vCount; i++) {
          indices[i] = i;
        }
      }
    }

    return { vCount, positions, normals, uvs, colors, indices };
  }

  function mergeBakedParts(parts) {
    const T = window.THREE;
    if (!T || !parts || parts.length === 0) return null;

    let totalVerts = 0;
    let totalIndices = 0;
    let hasColor = false;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      totalVerts += p.vCount;
      totalIndices += p.indices.length;
      if (p.colors) hasColor = true;
    }
    if (totalVerts === 0 || totalIndices === 0) return null;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
    const IndexArrayCtor = totalVerts <= 65535 ? Uint16Array : Uint32Array;
    const indices = new IndexArrayCtor(totalIndices);

    let vOff = 0;
    let iOff = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      positions.set(p.positions, vOff * 3);
      normals.set(p.normals, vOff * 3);
      uvs.set(p.uvs, vOff * 2);
      if (colors) {
        if (p.colors) {
          colors.set(p.colors, vOff * 3);
        } else {
          colors.fill(1.0, vOff * 3, (vOff + p.vCount) * 3);
        }
      }
      const src = p.indices;
      for (let k = 0; k < src.length; k++) {
        indices[iOff + k] = src[k] + vOff;
      }
      vOff += p.vCount;
      iOff += src.length;
    }

    const outGeo = new T.BufferGeometry();
    outGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
    outGeo.setAttribute('normal', new T.BufferAttribute(normals, 3));
    outGeo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    if (colors) {
      outGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    }
    outGeo.setIndex(new T.BufferAttribute(indices, 1));
    outGeo.computeBoundingBox();
    outGeo.computeBoundingSphere();
    return outGeo;
  }

  function compactStaticGroup(rootGroup, opts = {}) {
    const T = window.THREE;
    if (!T || !rootGroup || !rootGroup.children || rootGroup.children.length === 0) return [];
    _ensureTmp();

    const skipSubtreeSet = opts.skipSubtreeSet || null;
    const keepStandaloneSet = opts.keepStandaloneSet || null;
    const sectorSize = opts.sectorSize > 0 ? opts.sectorSize : 0;
    const minBatchSize = opts.minBatchSize || 2;
    const flattenSingle = Boolean(opts.flattenSingle);
    const freezeStatic = Boolean(opts.freezeStatic);
    const allowUserData = Boolean(opts.allowUserData);

    const collected = [];

    function walk(node, parentRelMat) {
      const chList = node.children;
      if (!chList || chList.length === 0) return;
      for (let i = 0; i < chList.length; i++) {
        const ch = chList[i];
        if (!ch || !ch.visible) continue;
        if (skipSubtreeSet && skipSubtreeSet.has(ch)) continue;

        ch.updateMatrix();
        const relMat = new T.Matrix4().multiplyMatrices(parentRelMat, ch.matrix);

        if (
          ch.isMesh &&
          !ch.isSkinnedMesh &&
          !ch.isInstancedMesh &&
          !(keepStandaloneSet && keepStandaloneSet.has(ch)) &&
          ch.geometry &&
          ch.geometry.attributes &&
          ch.geometry.attributes.position &&
          ch.material &&
          !Array.isArray(ch.material) &&
          ch.material.visible !== false &&
          (allowUserData || !ch.userData || Object.keys(ch.userData).length === 0)
        ) {
          collected.push({ mesh: ch, relMat });
        }

        if (ch.children && ch.children.length > 0) {
          walk(ch, relMat);
        }
      }
    }

    walk(rootGroup, _idMat4);
    if (collected.length === 0) return [];

    const buckets = new Map();
    for (let i = 0; i < collected.length; i++) {
      const item = collected[i];
      const m = item.mesh;
      const sx = sectorSize > 0 ? Math.floor(item.relMat.elements[12] / sectorSize) : 0;
      const sz = sectorSize > 0 ? Math.floor(item.relMat.elements[14] / sectorSize) : 0;
      const key = `${sx}|${sz}|${m.material.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${m.renderOrder || 0}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(item);
    }

    const createdMeshes = [];
    buckets.forEach(list => {
      if (list.length < minBatchSize && !flattenSingle) {
        if (freezeStatic && list.length === 1) {
          const single = list[0].mesh;
          single.updateMatrix();
          single.matrixAutoUpdate = false;
        }
        return;
      }

      const baked = [];
      for (let i = 0; i < list.length; i++) {
        const bp = bakeGeometry(list[i].mesh.geometry, list[i].relMat);
        if (bp) baked.push(bp);
      }
      if (baked.length === 0) return;

      const mergedGeo = mergeBakedParts(baked);
      if (!mergedGeo) return;

      const refMesh = list[0].mesh;
      const batchMesh = new T.Mesh(mergedGeo, refMesh.material);
      batchMesh.castShadow = Boolean(refMesh.castShadow);
      batchMesh.receiveShadow = Boolean(refMesh.receiveShadow);
      if (refMesh.renderOrder) batchMesh.renderOrder = refMesh.renderOrder;
      if (freezeStatic) {
        batchMesh.updateMatrix();
        batchMesh.matrixAutoUpdate = false;
      }

      for (let i = 0; i < list.length; i++) {
        const oldMesh = list[i].mesh;
        if (oldMesh.parent) oldMesh.parent.remove(oldMesh);
      }
      rootGroup.add(batchMesh);
      createdMeshes.push(batchMesh);
    });

    function pruneEmptyGroups(node) {
      if (!node.children || node.children.length === 0) return;
      for (let i = node.children.length - 1; i >= 0; i--) {
        const ch = node.children[i];
        if (!ch || (skipSubtreeSet && skipSubtreeSet.has(ch)) || (keepStandaloneSet && keepStandaloneSet.has(ch))) {
          continue;
        }
        if (ch.children && ch.children.length > 0) {
          pruneEmptyGroups(ch);
        }
        if (
          !ch.isMesh &&
          !ch.isLight &&
          !ch.isPoints &&
          !ch.isSprite &&
          !ch.isLine &&
          !ch.isBone &&
          ch.children.length === 0 &&
          (!ch.userData || Object.keys(ch.userData).length === 0)
        ) {
          node.remove(ch);
        }
      }
    }
    pruneEmptyGroups(rootGroup);

    return createdMeshes;
  }

  function extractGroupTemplate(tempGroup) {
    compactStaticGroup(tempGroup, { minBatchSize: 1, flattenSingle: true });
    const entries = [];
    for (let i = 0; i < tempGroup.children.length; i++) {
      const ch = tempGroup.children[i];
      if (ch && ch.isMesh && ch.geometry && ch.material) {
        entries.push({ geo: ch.geometry, mat: ch.material });
      }
    }
    return entries;
  }

  return {
    bakeGeometry,
    mergeBakedParts,
    compactStaticGroup,
    extractGroupTemplate
  };
})();

window.Game = window.Game || {};

const CHARACTER_PRESETS = {
  hairStyles: [
    { id: 'leafcut', label: '가르마 리프컷' },
    { id: 'boycut', label: '소프트 댄디컷' },
    { id: 'surfcut', label: '시스루 가일컷' },
    { id: 'fluffy', label: '몽글 쉐도우펌' },
    { id: 'wolfcut', label: '레이어드 허쉬컷' },
    { id: 'mediumlayer', label: '구름 롱웨이브펌' },
    { id: 'bob', label: '태슬 보브컷' },
    { id: 'dango', label: '복슬 푸들펌' },
    { id: 'ponytail', label: '별똥별 삐침숏컷' },
    { id: 'apple', label: '새싹 포인트컷' },
    { id: 'twintail', label: '소프트 트윈번' },
    { id: 'mermaid', label: '양갈래 땋은머리' }
  ],
  hairColors: [
    { id: 'black', hex: '#23242d', label: '먹구름 블랙' },
    { id: 'brown', hex: '#6e422c', label: '밤톨 브라운' },
    { id: 'blonde', hex: '#f4d068', label: '버터 금발' },
    { id: 'ash', hex: '#c8d2dc', label: '문라이트 실버' },
    { id: 'coral', hex: '#ff7898', label: '코랄 핑크' },
    { id: 'mint', hex: '#48cfa8', label: '에메랄드 민트' },
    { id: 'soda', hex: '#4db8f0', label: '소다 블루' },
    { id: 'lavender', hex: '#a57cf2', label: '오로라 라벤더' }
  ],
  eyeStyles: [
    { id: 'jewel', label: '맑은 도토리눈' },
    { id: 'bean', label: '새초롬 고양이눈' },
    { id: 'cool', label: '달콤 하트눈' },
    { id: 'dreamy', label: '나른 클레이눈' },
    { id: 'starry', label: '초롱 울망눈' }
  ],
  skinColors: [
    { id: 'milk', hex: '#ffe6d4', blush: '#ff8598', label: '뽀얀 크림빛' },
    { id: 'peach', hex: '#ffd8b8', blush: '#f7798b', label: '화사한 살구빛' },
    { id: 'rose', hex: '#ffccb6', blush: '#f06e8e', label: '생기 복숭아빛' },
    { id: 'warm', hex: '#edb788', blush: '#df6c72', label: '골든 허니베이지' },
    { id: 'tan', hex: '#cc8856', blush: '#c9565a', label: '노을 구릿빛' },
    { id: 'bronze', hex: '#945937', blush: '#ad4246', label: '해변 다크브론즈' }
  ],
  outfits: [
    { id: 'marine', label: '마린 줄무늬티' },
    { id: 'rashguard', label: '서퍼 래시가드' },
    { id: 'sharkhood', label: '아기상어 판초' },
    { id: 'overalls', label: '개나리 멜빵복' },
    { id: 'diver', label: '프로 잠수슈트' },
    { id: 'aloha', label: '🧸 밀크티 곰돌이 가디건' },
    { id: 'sailor', label: '바다 세일러복' },
    { id: 'melon', label: '🧥 스카이 데님 셔츠자켓' },
    { id: 'cherry', label: '체리 해변복' },
    { id: 'jellysuit', label: '구름소다 프릴복' },
    { id: 'ducksuit', label: '삐약 아기오리복' },
    { id: 'penguin', label: '🦌 루돌프 털실내복' },
    { id: 'frogsuit', label: '🐸 청개구리 우비복', specialTreasure: true },
    { id: 'sealsuit', label: '🌙 밤하늘 별빛 마법사 로브', specialTreasure: true },
    { id: 'auroradress', label: '✨ 오로라 물결옷', specialTreasure: true },
    { id: 'starmermaid', label: '👑 로열 진주 백조 드레스', specialTreasure: true }
  ],
  headgears: [
    { id: 'none', label: '착용 안 함' },
    { id: 'goggles', label: '스노클 물안경' },
    { id: 'cap', label: '🕶️ 시크 블랙 선글라스' },
    { id: 'buckethat', label: '탐험 벙거지' },
    { id: 'sharkhat', label: '아기상어 모자' },
    { id: 'sprout', label: '초록 새싹핀' },
    { id: 'strawhat', label: '바닐라 곰돌이 베레모' },
    { id: 'sailorhat', label: '마린 수병모자' },
    { id: 'ribbon', label: '포근 리본핀' },
    { id: 'crown', label: '진주 조개관' },
    { id: 'flower', label: '🦌 루돌프 뿔모자' },
    { id: 'duckhat', label: '삐약 오리모자' },
    { id: 'catbeanie', label: '고양이 마린비니' },
    { id: 'froghat', label: '🐸 왕눈이 개구리모자', specialTreasure: true },
    { id: 'bunnyears', label: '🦦 머리 위 아기해달', specialTreasure: true },
    { id: 'halo', label: '💫 바다천사 별빛링', specialTreasure: true }
  ],
  floaties: [
    { id: 'none', label: '장비 없음' },
    { id: 'duck', label: '노랑 오리튜브' },
    { id: 'orca', label: '아기 하프물범 튜브' },
    { id: 'surfboard', label: '🧸 곰돌이 인형 백팩' },
    { id: 'fins', label: '산소통과 오리발' },
    { id: 'turtleshell', label: '거북이 등껍질' },
    { id: 'watermelon', label: '시원 수박튜브' },
    { id: 'starring', label: '투명 별빛튜브' },
    { id: 'donut', label: '상큼 감귤 튜브' },
    { id: 'shellbag', label: '🦌 루돌프 선물가방' },
    { id: 'frogring', label: '개구리 연잎튜브' },
    { id: 'frogfins', label: '🐾 개구리 물갈퀴팩', specialTreasure: true },
    { id: 'axolotl', label: '🐙 보랏빛 아기문어 튜브', specialTreasure: true },
    { id: 'clamfloat', label: '🏮 별지기 여행배낭과 등불', specialTreasure: true },
    { id: 'aurorawings', label: '🦋 바다유리 망토', specialTreasure: true },
    { id: 'angelwings', label: '🪽 아기천사 날개', specialTreasure: true }
  ]
};

const FULL_CROWN_HATS = ['buckethat', 'strawhat', 'sailorhat', 'sharkhat', 'froghat', 'duckhat', 'catbeanie', 'flower'];
const RING_FLOATIES = ['duck', 'orca', 'watermelon', 'starring', 'donut', 'frogring', 'axolotl'];
const BACK_MOUNT_FLOATIES = ['surfboard', 'fins', 'turtleshell', 'shellbag', 'frogfins', 'clamfloat', 'aurorawings', 'angelwings'];

// 의상별 소매·하의·신발 일체형 코디 조화 테이블 (물섬 전체 톤과 어우러지는 부드러운 소프트 파스텔·마린 색감)
const OUTFIT_COORDI_SPEC = {
  marine: { sleeve: 'short', sleeveHex: '#f4f7fb', cuffHex: '#6ebae8', bottom: 'shorts', bottomHex: '#436e9c', shoeHex: '#598ac0' },
  rashguard: { sleeve: 'long', sleeveHex: '#3c5e8a', cuffHex: '#7ad8ca', bottom: 'shorts', bottomHex: '#2f4b6e', shoeHex: '#62c7ba' },
  sharkhood: { sleeve: 'short', sleeveHex: '#87c7ed', cuffHex: '#f4f7fb', bottom: 'shorts', bottomHex: '#6cb5e3', shoeHex: '#74bae6' },
  overalls: { sleeve: 'short', sleeveHex: '#f6f8fb', cuffHex: '#f5d97e', bottom: 'shorts', bottomHex: '#f0cf6e', shoeHex: '#e3ba56' },
  diver: { sleeve: 'long', sleeveHex: '#3e5673', cuffHex: '#f5d884', bottom: 'wetsuit', bottomHex: '#3e5673', shoeHex: '#f0d27a' },
  aloha: { sleeve: 'long', sleeveHex: '#c88d55', cuffHex: '#fff5e4', bottom: 'shorts', bottomHex: '#e6d3b8', shoeHex: '#9c6644' },
  sailor: { sleeve: 'short', sleeveHex: '#f4f7fb', cuffHex: '#4a74bd', bottom: 'shorts', bottomHex: '#4a74bd', shoeHex: '#4a74bd' },
  melon: { sleeve: 'short', sleeveHex: '#6fa8dc', cuffHex: '#f8fbff', bottom: 'shorts', bottomHex: '#2f4562', shoeHex: '#f4f7fb' },
  cherry: { sleeve: 'puff', sleeveHex: '#fae4ec', cuffHex: '#f294a8', bottom: 'skirt', bottomHex: '#f294a8', shoeHex: '#eb869c' },
  jellysuit: { sleeve: 'puff', sleeveHex: '#a8e6ff', cuffHex: '#ffffff', bottom: 'skirt', bottomHex: '#72ddf7', shoeHex: '#ffd166' },
  ducksuit: { sleeve: 'puff', sleeveHex: '#ffe66d', cuffHex: '#ffffff', bottom: 'shorts', bottomHex: '#ffd43b', shoeHex: '#ff922b' },
  penguin: { sleeve: 'long', sleeveHex: '#b86b35', cuffHex: '#4a2810', bottom: 'wetsuit', bottomHex: '#b86b35', shoeHex: '#4a2810' },
  frogsuit: { sleeve: 'puff', sleeveHex: '#78db89', cuffHex: '#e9fce9', bottom: 'shorts', bottomHex: '#5ec972', shoeHex: '#48b860' },
  sealsuit: { sleeve: 'long', sleeveHex: '#1d2b5c', cuffHex: '#ffd875', bottom: 'skirt', bottomHex: '#152047', shoeHex: '#283873' },
  starmermaid: { sleeve: 'puff', sleeveHex: '#fff9f3', cuffHex: '#ffdce8', bottom: 'skirt', bottomHex: '#fff6ee', shoeHex: '#f5b8cd' },
  auroradress: { sleeve: 'puff', sleeveHex: '#b2ede2', cuffHex: '#fae3f5', bottom: 'skirt', bottomHex: '#d7c8f7', shoeHex: '#c4b0f2' }
};

const _sharedFaceTexCache = new Map();
const _sharedFaceMatCache = new Map();
const _sharedOutfitTexCache = new Map();
const _sharedTorsoMatCache = new Map();
const _sharedSoftMatCache = new Map();
const _sharedClayHairMatCache = new Map();
const _sharedHairShellGeoCache = new Map();
const _sharedHairMergedCache = new Map();
const _sharedOutfitExtraTemplateCache = new Map();
const _sharedHeadgearTemplateCache = new Map();
const _sharedFloatieTemplateCache = new Map();
let _sharedCharGeos = null;
const MAX_SHARED_FACE_CACHE_ENTRIES = 72;

function markShared(res) {
  if (res && typeof res === 'object') {
    res.userData = Object.assign({}, res.userData, { sharedResource: true });
  }
  return res;
}

function _markSharedEntries(entries) {
  if (!Array.isArray(entries)) return entries;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e) continue;
    if (e.geo) markShared(e.geo);
    if (e.mat) markShared(e.mat);
  }
  return entries;
}

function _collectActiveFaceMatsAndTexs(extraChar) {
  const inUseMats = new Set();
  const inUseTexs = new Set();
  const scanChar = ch => {
    if (!ch) return;
    if (ch.headMesh && ch.headMesh.material) {
      inUseMats.add(ch.headMesh.material);
      if (ch.headMesh.material.map) inUseTexs.add(ch.headMesh.material.map);
    }
    if (ch.faceMaterials && typeof ch.faceMaterials === 'object') {
      const vals = Object.values(ch.faceMaterials);
      for (let i = 0; i < vals.length; i++) {
        if (vals[i]) inUseMats.add(vals[i]);
      }
    }
    if (ch.faceTextures && typeof ch.faceTextures === 'object') {
      const vals = Object.values(ch.faceTextures);
      for (let i = 0; i < vals.length; i++) {
        if (vals[i]) inUseTexs.add(vals[i]);
      }
    }
  };
  scanChar(extraChar);
  const app = (typeof window !== 'undefined') ? window.oceanApp : null;
  if (app) {
    scanChar(app.player);
    if (Array.isArray(app.npcs)) {
      for (let i = 0; i < app.npcs.length; i++) {
        const n = app.npcs[i];
        scanChar(n && (n.char || n.character || n));
      }
    }
    if (app.remotePeers && typeof app.remotePeers.forEach === 'function') {
      app.remotePeers.forEach(p => {
        scanChar(p && (p.char || p.character || p));
      });
    }
  }
  return { inUseMats, inUseTexs };
}

function _pruneSharedFaceCacheIfNeeded(extraChar) {
  if (_sharedFaceTexCache.size <= MAX_SHARED_FACE_CACHE_ENTRIES) return;
  const { inUseMats, inUseTexs } = _collectActiveFaceMatsAndTexs(extraChar);
  const keys = Array.from(_sharedFaceTexCache.keys());
  for (let i = 0; i < keys.length && _sharedFaceTexCache.size > MAX_SHARED_FACE_CACHE_ENTRIES; i++) {
    const k = keys[i];
    const tex = _sharedFaceTexCache.get(k);
    const mat = _sharedFaceMatCache.get(k);
    if ((tex && inUseTexs.has(tex)) || (mat && inUseMats.has(mat))) continue;
    _sharedFaceTexCache.delete(k);
    _sharedFaceMatCache.delete(k);
    if (mat && typeof mat.dispose === 'function') {
      try { mat.dispose(); } catch (e) {}
    }
    if (tex && typeof tex.dispose === 'function') {
      try { tex.dispose(); } catch (e) {}
    }
  }
}

window.Game = window.Game || {};
window.Game.applyPastelRimShader = function applyPastelRimShader(mat, opts = {}) {
  if (!mat || mat._hasPastelRimShader) return mat;
  const THREE = window.THREE;
  if (!THREE) return mat;
  mat._hasPastelRimShader = true;
  const isWarmSkin = Boolean(opts.warmSkin);
  const rimCol = new THREE.Color(opts.rimColor || (isWarmSkin ? '#fff3e6' : '#eefaff'));
  const rimStrength = opts.rimStrength !== undefined ? opts.rimStrength : (isWarmSkin ? 0.16 : 0.24);
  const rimPower = opts.rimPower !== undefined ? opts.rimPower : 2.55;
  const shadowLift = opts.shadowLift !== undefined ? opts.shadowLift : (isWarmSkin ? 0.54 : 0.48);
  const warmTint = isWarmSkin ? new THREE.Vector3(1.06, 0.99, 0.94) : new THREE.Vector3(1.03, 0.995, 1.015);
  mat.customProgramCacheKey = () => 'mulseom_pastel_rim_v288';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMRimColor = { value: rimCol };
    shader.uniforms.uMRimStrength = { value: rimStrength };
    shader.uniforms.uMRimPower = { value: rimPower };
    shader.uniforms.uMShadowLift = { value: shadowLift };
    shader.uniforms.uMWarmTint = { value: warmTint };
    shader.fragmentShader =
      'uniform vec3 uMRimColor;\nuniform float uMRimStrength;\nuniform float uMRimPower;\nuniform float uMShadowLift;\nuniform vec3 uMWarmTint;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        [
          'vec3 _mWarmFloor = diffuseColor.rgb * uMShadowLift * uMWarmTint;',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, _mWarmFloor), 0.78);',
          'vec3 _mRimView = normalize(vViewPosition);',
          'float _mNdotV = clamp(dot(normal, _mRimView), 0.0, 1.0);',
          'float _mTopBias = 0.56 + 0.44 * clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);',
          'float _mRim = pow(max(0.0001, 1.0 - _mNdotV), uMRimPower) * _mTopBias;',
          'vec3 _mLightDir = normalize(vec3(0.22, 0.78, 0.58));',
          'vec3 _mHalf = normalize(_mRimView + _mLightDir);',
          'float _mNdotH = clamp(dot(normal, _mHalf), 0.0, 1.0);',
          'float _mMochiSpec = pow(max(0.0001, _mNdotH), 28.0) * 0.16;',
          'gl_FragColor.rgb = min(vec3(0.99), gl_FragColor.rgb + uMRimColor * (_mRim * uMRimStrength) + vec3(1.0, 0.99, 0.995) * _mMochiSpec);',
          '#include <fog_fragment>'
        ].join('\n')
      );
  };
  return mat;
};

window.Game.applyOpalIridescentShader = function applyOpalIridescentShader(mat, timeUniform, opts = {}) {
  if (!mat || mat._hasOpalShader) return mat;
  const THREE = window.THREE;
  if (!THREE) return mat;
  mat._hasOpalShader = true;
  const opalStrength = opts.opalStrength !== undefined ? opts.opalStrength : 0.34;
  const shadowFloor = opts.shadowFloor !== undefined ? opts.shadowFloor : 0.62;
  const uTimeRef = timeUniform || { value: 0.0 };
  mat.customProgramCacheKey = () => 'mulseom_opal_pearl_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMOpalTime = uTimeRef;
    shader.uniforms.uMOpalStrength = { value: opalStrength };
    shader.uniforms.uMOpalFloor = { value: shadowFloor };
    shader.fragmentShader =
      'uniform float uMOpalTime;\nuniform float uMOpalStrength;\nuniform float uMOpalFloor;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        [
          'vec3 _mOpalFloorCol = diffuseColor.rgb * uMOpalFloor * vec3(1.03, 0.99, 1.02);',
          'gl_FragColor.rgb = max(gl_FragColor.rgb, _mOpalFloorCol);',
          'vec3 _mOpalView = normalize(vViewPosition);',
          'float _mOpalNdotV = clamp(dot(normal, _mOpalView), 0.0, 1.0);',
          'float _mOpalFresnel = pow(1.0 - _mOpalNdotV, 1.75);',
          'float _mOpalPhase = (1.0 - _mOpalNdotV) * 3.8 + normal.x * 1.15 + normal.y * 0.85 + uMOpalTime * 0.42;',
          'vec3 _mOpalTint = vec3(0.86, 0.93, 0.99) + 0.14 * cos(6.28318 * (_mOpalPhase * 0.32 + vec3(0.0, 0.33, 0.67)));',
          'float _mPearlSpec = pow(clamp(normal.y * 0.45 + _mOpalNdotV * 0.55, 0.0, 1.0), 10.0) * 0.16;',
          'gl_FragColor.rgb = min(vec3(0.995), gl_FragColor.rgb + _mOpalTint * (_mOpalFresnel * uMOpalStrength) + vec3(_mPearlSpec));',
          '#include <fog_fragment>'
        ].join('\n')
      );
  };
  return mat;
};
window.Game._opalTimeUniform = window.Game._opalTimeUniform || { value: 0.0 };

function _weldSphereSeamNormals(geo, segW, segH) {
  if (!geo || !geo.attributes || !geo.attributes.normal) return geo;
  const nAttr = geo.attributes.normal;
  const stride = segW + 1;
  if (nAttr.count !== stride * (segH + 1)) return geo;
  for (let iy = 1; iy < segH; iy++) {
    const i0 = iy * stride;
    const i1 = i0 + segW;
    const nx = nAttr.getX(i0) + nAttr.getX(i1);
    const ny = nAttr.getY(i0) + nAttr.getY(i1);
    const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  for (const poleRow of [0, segH]) {
    let px = 0, py = 0, pz = 0;
    const base = poleRow * stride;
    for (let ix = 0; ix <= segW; ix++) {
      px += nAttr.getX(base + ix);
      py += nAttr.getY(base + ix);
      pz += nAttr.getZ(base + ix);
    }
    const plen = Math.hypot(px, py, pz) || 1;
    for (let ix = 0; ix <= segW; ix++) {
      nAttr.setXYZ(base + ix, px / plen, py / plen, pz / plen);
    }
  }
  nAttr.needsUpdate = true;
  return geo;
}

function _getSharedSoftMat(colorHex, roughness = 0.50, emissiveIntensity = 0.035, side = null) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.65) : colorHex;
  const sideFlag = side || THREE.FrontSide;
  const mochiRough = roughness > 0.52 ? 0.50 : roughness;
  const key = `pr282|${softHex}|${mochiRough}|${emissiveIntensity}|${sideFlag}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity,
      roughness: mochiRough,
      metalness: 0.0,
      side: sideFlag
    });
    window.Game.applyPastelRimShader(mat, { rimColor: '#f2fbff', rimStrength: 0.24, shadowLift: 0.48 });
    markShared(mat);
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedSkinMat(colorHex) {
  const THREE = window.THREE;
  const softHex = colorHex;
  const key = `skin_v288|${softHex}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.065,
      roughness: 0.46,
      metalness: 0.0
    });
    window.Game.applyPastelRimShader(mat, { warmSkin: true, rimColor: '#fff3e6', rimStrength: 0.16, shadowLift: 0.54 });
    markShared(mat);
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedClayHairMat(colorHex) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.94) : colorHex;
  const key = `hair_v282|${softHex}`;
  let mat = _sharedClayHairMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.045,
      roughness: 0.48,
      metalness: 0.0
    });
    window.Game.applyPastelRimShader(mat, { rimColor: '#fff8eb', rimStrength: 0.22, shadowLift: 0.48 });
    markShared(mat);
    _sharedClayHairMatCache.set(key, mat);
  }
  return mat;
}

class CuteCharacter {
  constructor(config = {}) {
    const THREE = window.THREE;
    const defaultDiverName = (window.Game && typeof window.Game.t === 'function')
      ? window.Game.t('character.default_name', {}, '윤슬다이버')
      : '윤슬다이버';
    this.config = Object.assign({
      name: defaultDiverName,
      hairStyle: 'bob',
      hairColor: 'brown',
      eyeStyle: 'jewel',
      skin: 'milk',
      outfit: 'marine',
      headgear: 'none',
      floatie: 'duck',
      crownPref: 'auto'
    }, config);
    delete this.config.hairAcc;
    delete this.config.tube;
    if (!OUTFIT_COORDI_SPEC[this.config.outfit]) {
      this.config.outfit = 'marine';
    }
    if (!CHARACTER_PRESETS.headgears.some(h => h.id === this.config.headgear)) {
      this.config.headgear = 'none';
    }
    if (!CHARACTER_PRESETS.floaties.some(f => f.id === this.config.floatie)) {
      this.config.floatie = 'duck';
    }
    if (!['auto', 'off', 'gold', 'marsh', 'jelly', 'skip'].includes(this.config.crownPref)) {
      this.config.crownPref = 'auto';
    }

    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);

    // 사파리·모바일 캔버스 메모리 초과(검정 텍스처 현상) 및 500명 동시 접속 드로우 부하 방지를 위해 사전 베이킹된 공유 재질 맵 사용
    this.faceTextures = { normal: null, blink: null, happy: null, joy: null };
    this.faceMaterials = { normal: null, blink: null, happy: null, joy: null };
    this.outfitTexture = null;
    this._crowdLODTier = 0;
    this._shadowCastAllowed = true;
    this._shadowCasters = [];
    this._earBlushMeshes = [];
    this._soleWeltMeshes = [];

    this.expression = 'normal'; // normal | blink | happy
    this.blinkTimer = 2.2 + Math.random() * 3;
    this.happyTimer = 0;
    this.marshSuccessTimer = 0;
    this.waveTimer = 0; // 손 흔들기 인사 타이머
    this.emoteType = null; // wave | heart | cheer | dance
    this.emoteTimer = 0;
    this.emoteDuration = 2.1;
    this.jumpTimer = 0;
    this.jumpDuration = 0.66;
    this.skyJumpStage = 0;
    this._externalSkyJumpArc = false;
    this.isResting = false; // 해저 온천 기포 쉼터 착석 휴식 상태
    this.swimStyle = (!config.swimStyle || config.swimStyle === 'breaststroke') ? 'freestyle' : config.swimStyle; // freestyle(자유형) | backfloat(배영둥실) | dolphin(돌핀)
    this.stylePreviewTimer = 0; // 영법 탭 클릭 즉시 정지 상태에서도 스트로크 전환을 생생히 시연하는 타이머
    this.animTime = Math.random() * 10;
    this.idlePhase = Math.random() * 10;
    this.swimCycle = Math.random() * 10;
    this.walkCycle = 0;
    this.swimBlend = 0;
    this.moveBlend = 0;
    this.smoothTurnRoll = 0;
    this.smoothVertPitch = 0;
    this.isOtterFloating = false;
    this.isTowelLying = false;
    this.isHoldingSparkler = false;
    this.sparklerTimer = 0;
    this.sparklerDuration = 999999;
    this.crownType = 'none';
    this.godCrownActive = false;
    this._godCrownPausedForWardrobe = false;
    this.legendCrownRig = null;

    this._buildBaseMeshes();
    this._buildOtterClamProp();
    this.applyConfig(this.config);
  }

  _ensureSharedGeos() {
    if (_sharedCharGeos) return _sharedCharGeos;
    const THREE = window.THREE;

    const upperArmGeo = new THREE.CapsuleGeometry(0.084, 0.095, 14, 22);
    upperArmGeo.translate(0, -0.055, 0);
    const sleeveGeo = new THREE.CapsuleGeometry(0.092, 0.085, 14, 22);
    sleeveGeo.translate(0, -0.042, 0);
    const forearmGeo = new THREE.CapsuleGeometry(0.078, 0.090, 14, 22);
    forearmGeo.translate(0, -0.052, 0);
    // 골반~무릎 길이에 맞춘 테이퍼드 허벅지 및 발목 끝이 신발 밑창/뒤꿈치를 절대 관통하지 않는 정밀 성형 종아리!
    const thighGeo = new THREE.CapsuleGeometry(0.094, 0.072, 14, 22);
    {
      const tPos = thighGeo.attributes.position;
      for (let i = 0; i < tPos.count; i++) {
        const vx = tPos.getX(i);
        const vy = tPos.getY(i);
        const vz = tPos.getZ(i);
        const u = Math.max(0, Math.min(1, (vy + 0.130) / 0.260));
        const taper = 0.85 + 0.15 * u;
        tPos.setXYZ(i, vx * taper, -0.136 + u * 0.191, vz * taper);
      }
      thighGeo.computeVertexNormals();
    }
    const shinGeo = new THREE.CapsuleGeometry(0.080, 0.068, 14, 22);
    {
      const sPos = shinGeo.attributes.position;
      for (let i = 0; i < sPos.count; i++) {
        const vx = sPos.getX(i);
        const vy = sPos.getY(i);
        const vz = sPos.getZ(i);
        const u = Math.max(0, Math.min(1, (vy + 0.114) / 0.228));
        const taper = 0.46 + 0.54 * Math.pow(u, 0.88);
        const zShift = Math.pow(1.0 - u, 0.85) * 0.022;
        sPos.setXYZ(i, vx * taper, -0.092 + u * 0.136, vz * taper + zShift);
      }
      shinGeo.computeVertexNormals();
    }

    // 신발 갑피 하단을 평평하게 마감하여 밑창(아웃솔) 아래로 절대 뚫고 나오지 않도록 정밀 성형!
    const footGeo = new THREE.SphereGeometry(0.090, 24, 18);
    const fPos = footGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      let fx = fPos.getX(i);
      let fy = fPos.getY(i);
      let fz = fPos.getZ(i);
      if (fy < -0.018) {
        fy = -0.018 + (fy + 0.018) * 0.08;
      }
      if (fz > 0) fz *= 1.04;
      fPos.setXYZ(i, fx, fy, fz);
    }
    footGeo.computeVertexNormals();
    _weldSphereSeamNormals(footGeo, 24, 18);

    // 발바닥 구멍 없이 밑면이 100% 꽉 막힌 도톰한 일체형 고무 아웃솔 + 테두리 웰트!
    const soleGeo = new THREE.CylinderGeometry(0.090, 0.093, 0.026, 20, 1, false);
    const soleWeltGeo = new THREE.TorusGeometry(0.086, 0.010, 8, 20);
    soleWeltGeo.rotateX(Math.PI / 2);

    const shadowGeo = new THREE.CircleGeometry(0.42, 20);
    shadowGeo.rotateX(-Math.PI / 2);

    const earOuterGeo = _weldSphereSeamNormals(new THREE.SphereGeometry(0.096, 20, 16), 20, 16);
    const earBlushGeo = _weldSphereSeamNormals(new THREE.SphereGeometry(0.048, 16, 12), 16, 12);
    const BU = window.Game.BatchUtils;
    let earsOuterPair = null;
    let earsBlushPair = null;
    let soleSimple = null;
    let soleCombined = null;
    if (BU) {
      const mL = new THREE.Matrix4();
      const mR = new THREE.Matrix4();
      const qId = new THREE.Quaternion();
      mL.compose(new THREE.Vector3(-0.450, -0.045, 0.012), qId, new THREE.Vector3(0.76, 0.96, 0.68));
      mR.compose(new THREE.Vector3(0.450, -0.045, 0.012), qId, new THREE.Vector3(0.76, 0.96, 0.68));
      earsOuterPair = BU.mergeBakedParts([BU.bakeGeometry(earOuterGeo, mL), BU.bakeGeometry(earOuterGeo, mR)]);

      const bL = new THREE.Matrix4();
      const bR = new THREE.Matrix4();
      bL.compose(new THREE.Vector3(-0.466, -0.049, 0.062), qId, new THREE.Vector3(0.68, 0.78, 0.44));
      bR.compose(new THREE.Vector3(0.466, -0.049, 0.062), qId, new THREE.Vector3(0.68, 0.78, 0.44));
      earsBlushPair = BU.mergeBakedParts([BU.bakeGeometry(earBlushGeo, bL), BU.bakeGeometry(earBlushGeo, bR)]);

      const sM = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -0.034, 0.024),
        qId,
        new THREE.Vector3(1.02, 1.0, 1.24)
      );
      const wM = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -0.023, 0.024),
        qId,
        new THREE.Vector3(1.01, 0.85, 1.24)
      );
      const soleBaked = BU.bakeGeometry(soleGeo, sM);
      const weltBaked = BU.bakeGeometry(soleWeltGeo, wM);
      soleSimple = BU.mergeBakedParts([soleBaked]);
      soleCombined = BU.mergeBakedParts([soleBaked, weltBaked]);
    }

    _sharedCharGeos = {
      head: this._createMochiHeadGeometry(64, 48),
      headLod1: this._createMochiHeadGeometry(28, 22),
      headLod2: this._createMochiHeadGeometry(18, 14),
      torso: this._createChibiTorsoGeometry(48, 36),
      torsoLod1: this._createChibiTorsoGeometry(20, 16),
      torsoLod2: this._createChibiTorsoGeometry(14, 10),
      earOuter: earOuterGeo,
      earBlush: earBlushGeo,
      earsOuterPair,
      earsBlushPair,
      neck: new THREE.CylinderGeometry(0.09, 0.11, 0.09, 18),
      hip: _weldSphereSeamNormals(new THREE.SphereGeometry(0.285, 28, 20), 28, 20),
      upperArm: upperArmGeo,
      sleeve: sleeveGeo,
      cuff: new THREE.TorusGeometry(0.088, 0.011, 10, 20),
      forearm: forearmGeo,
      hand: _weldSphereSeamNormals(new THREE.SphereGeometry(0.088, 22, 18), 22, 18),
      thigh: thighGeo,
      shin: shinGeo,
      foot: footGeo,
      sole: soleGeo,
      soleWelt: soleWeltGeo,
      soleSimple,
      soleCombined,
      shadow: shadowGeo,
      clamBottom: new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      clamTop: new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      clamPearl: new THREE.SphereGeometry(0.065, 12, 10),
      shadowMat: new THREE.MeshBasicMaterial({
        color: 0x0b2538,
        transparent: true,
        opacity: 0.20,
        depthWrite: false
      })
    };
    Object.values(_sharedCharGeos).forEach(v => {
      if (v) markShared(v);
    });
    return _sharedCharGeos;
  }

  // 물멍 집중·수면 시계: 해달처럼 배 위에 안는 진주조개 방석
  _buildOtterClamProp() {
    const THREE = window.THREE;
    const geos = this._ensureSharedGeos();
    if (!geos.clamTpl) {
      const tmp = new THREE.Group();
      const shellMat = _getSharedSoftMat('#ffc8dd', 0.48, 0.035);
      const pearlMat = _getSharedSoftMat('#fffcf2', 0.2, 0.035);
      const bottom = new THREE.Mesh(geos.clamBottom, shellMat);
      bottom.scale.set(1, 0.55, 0.9);
      const top = new THREE.Mesh(geos.clamTop, shellMat);
      top.scale.set(1, 0.5, 0.9);
      top.position.set(0, 0.03, -0.06);
      top.rotation.x = -0.6;
      const pearl = new THREE.Mesh(geos.clamPearl, pearlMat);
      pearl.position.set(0, 0.04, 0.02);
      tmp.add(bottom, top, pearl);
      geos.clamTpl = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : [{ geo: geos.clamBottom, mat: shellMat }, { geo: geos.clamPearl, mat: pearlMat }];
      _markSharedEntries(geos.clamTpl);
    }
    this.otterClamGroup = new THREE.Group();
    this.otterClamGroup.position.set(0, 0.62, 0.36);
    for (let i = 0; i < geos.clamTpl.length; i++) {
      this.otterClamGroup.add(new THREE.Mesh(geos.clamTpl[i].geo, geos.clamTpl[i].mat));
    }
    this.otterClamGroup.visible = false;
    this.bodyPivot.add(this.otterClamGroup);
  }

  _makeSoftMaterial(colorHex, extra = {}) {
    if (!extra || Object.keys(extra).length === 0) {
      return _getSharedSoftMat(colorHex, 0.50, 0.035);
    }
    if (
      Object.keys(extra).every(k => k === 'roughness' || k === 'metalness' || k === 'emissiveIntensity' || k === 'side') &&
      (!extra.metalness || extra.metalness === 0)
    ) {
      return _getSharedSoftMat(
        colorHex,
        extra.roughness !== undefined ? extra.roughness : 0.50,
        extra.emissiveIntensity !== undefined ? extra.emissiveIntensity : 0.035,
        extra.side || null
      );
    }
    const THREE = window.THREE;
    const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.74) : colorHex;
    const col = new THREE.Color(softHex);
    const customMat = new THREE.MeshStandardMaterial(Object.assign({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.035,
      roughness: 0.50,
      metalness: 0.0
    }, extra));
    return window.Game.applyPastelRimShader(customMat, { rimColor: '#f2fbff', rimStrength: 0.22, shadowLift: 0.48 });
  }

  // 반짝임(스페큘러) 없이 보송보송하고 부드러운 무광 말랑 모찌 머리카락 재질
  _makeClayHairMaterial(colorHex) {
    return _getSharedClayHairMat(colorHex);
  }

  // 맨 처음 만들었던 사람형 모찌 얼굴 원형 + 아기형 단턱(하안부 축소)·통통 아랫볼 황금 비율 조형
  _createMochiHeadGeometry(segW = 64, segH = 48) {
    const THREE = window.THREE;
    const geo = new THREE.SphereGeometry(0.45, segW, segH);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const t = y / 0.45; // -1(턱) ~ +1(정수리): 정수리·앞머리 핏은 그대로 유지하고 아래 턱선만 동글동글 짧게 감싸 올림
      const cheekPuff = Math.exp(-Math.pow((t + 0.22) / 0.36, 2)) * 0.114;
      const chinTuck = t < 0 ? (1.0 - Math.pow(-t, 1.38) * 0.145) : 1.0;
      x *= (1.022 + cheekPuff * 0.54);
      z *= (1.06 + cheekPuff * 0.90);
      y *= 0.935 * chinTuck;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    _weldSphereSeamNormals(geo, segW, segH);
    return geo;
  }

  // 맨 처음 사람형 얼굴 감성을 그대로 복원한 1024x512 고해상도 말랑 모찌 얼굴 텍스처
  _paintFace(ctx, w, h, expression) {
    const skin = this.getSkinPreset();
    const hair = this.getHairColorPreset();
    const legacyEyeMap = { boba: 'bean', gentle: 'jewel', heart: 'cool', emerald: 'cool', wink: 'dreamy', cat: 'bean', smile: 'jewel' };
    const rawEye = this.config.eyeStyle || 'jewel';
    const eyeStyle = legacyEyeMap[rawEye] || rawEye;
    const skinHex = skin.hex;

    const hexToRgba = (hex, a) => {
      const c = (hex && hex.length === 7) ? hex : '#ff8da1';
      return `rgba(${parseInt(c.slice(1, 3), 16)}, ${parseInt(c.slice(3, 5), 16)}, ${parseInt(c.slice(5, 7), 16)}, ${a})`;
    };
    const mixHex = (hexA, hexB, t = 0.5) => {
      const parseRgb = (hex) => {
        const c = (typeof hex === 'string' && hex.length === 7 && hex[0] === '#') ? hex : '#6e422c';
        return [
          parseInt(c.slice(1, 3), 16) || 0,
          parseInt(c.slice(3, 5), 16) || 0,
          parseInt(c.slice(5, 7), 16) || 0
        ];
      };
      const [r1, g1, b1] = parseRgb(hexA);
      const [r2, g2, b2] = parseRgb(hexB);
      const k = Math.max(0, Math.min(1, Number(t) || 0));
      const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
      return `#${toHex(r1 + (r2 - r1) * k)}${toHex(g1 + (g2 - g1) * k)}${toHex(b1 + (b2 - b1) * k)}`;
    };

    const hairHex = (hair && hair.hex) ? hair.hex : '#6e422c';
    const irisMain = (hair && hair.id === 'black') ? '#43485c' : hairHex;
    const eyeOutlineCol = mixHex(hairHex, '#1f1621', 0.74);
    const irisDarkCol = mixHex(irisMain, '#1b1422', 0.56);
    const irisMidCol = irisMain;
    const irisLightCol = mixHex(irisMain, '#ffffff', 0.44);
    const pupilCol = mixHex(hairHex, '#140f1a', 0.80);

    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.586; // 단턱(짧은 하안부)에 맞춰 눈·코·입이 오밀조밀 모이는 아기 얼굴 황금 비율

    // 1) 부드럽고 사랑스러운 복숭아빛 수채화 볼터치 + 말랑 윤기 하이라이트
    [-90, 90].forEach((offsetX, sideIdx) => {
      const bx = cx + offsetX;
      const by = cy + 20;
      const grad = ctx.createRadialGradient(bx, by, 4, bx, by, 46);
      grad.addColorStop(0, hexToRgba(skin.blush, 0.70));
      grad.addColorStop(0.55, hexToRgba(skin.blush, 0.28));
      grad.addColorStop(1, hexToRgba(skin.blush, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, 45, 0, Math.PI * 2);
      ctx.fill();

      const dir = sideIdx === 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.beginPath();
      ctx.ellipse(bx - dir * 5, by - 6, 6.2, 3.4, dir * 0.32, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2) 머리색과 자연스럽게 어우러지는 동글동글 순한 눈썹 (teary는 부드럽고 아련한 팔자 눈썹)
    ctx.strokeStyle = hexToRgba(hairHex, 0.90);
    ctx.lineWidth = expression === 'teary' ? 5.8 : 5.4;
    ctx.lineCap = 'round';
    [-56, 56].forEach((offsetX) => {
      const dir = offsetX < 0 ? -1 : 1;
      ctx.beginPath();
      if (expression === 'teary') {
        ctx.moveTo(cx + offsetX - dir * 14, cy - 33);
        ctx.quadraticCurveTo(cx + offsetX, cy - 30, cx + offsetX + dir * 16, cy - 22);
      } else {
        ctx.arc(cx + offsetX, cy - 26, 16.5, 1.22 * Math.PI, 1.78 * Math.PI);
      }
      ctx.stroke();
    });

    // 3) 눈매 스타일별 그리기 (홍채 색상을 헤어 컬러와 자연스럽게 동기화)
    const paintTearyOverlay = (ex, ey, dir) => {
      if (expression !== 'teary') return;
      // 1) 눈동자 아랫부분에 그렁그렁 차오른 반투명 파스텔 아쿠아 눈물막
      const poolGrad = ctx.createLinearGradient(ex, ey + 4, ex, ey + 24);
      poolGrad.addColorStop(0.0, 'rgba(186, 230, 253, 0.25)');
      poolGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.72)');
      poolGrad.addColorStop(1.0, 'rgba(224, 242, 254, 0.92)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 14.5, 17.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2) 눈물막 위에서 보석처럼 반짝이는 순백색 그렁그렁 하이라이트 방울 2개
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.ellipse(ex - dir * 6.5, ey + 13.5, 4.8, 3.2, -dir * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + dir * 7.2, ey + 14.2, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // 3) 눈꼬리 바로 아래 볼에 톡 맺힌 작고 맑은 이슬 눈물 한 방울
      const dropX = ex + dir * 18.5;
      const dropY = ey + 21.5;
      const dGrad = ctx.createRadialGradient(dropX - 1, dropY - 1, 1, dropX, dropY, 7.5);
      dGrad.addColorStop(0.0, '#ffffff');
      dGrad.addColorStop(0.45, '#bae6fd');
      dGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.85)');
      ctx.fillStyle = dGrad;
      ctx.beginPath();
      ctx.moveTo(dropX, dropY - 7.5);
      ctx.quadraticCurveTo(dropX + 6.5, dropY + 1, dropX, dropY + 6.5);
      ctx.quadraticCurveTo(dropX - 6.5, dropY + 1, dropX, dropY - 7.5);
      ctx.closePath();
      ctx.fill();
    };

    [-56, 56].forEach((offsetX) => {
      const ex = cx + offsetX;
      const ey = cy - 2;
      const sideDir = offsetX < 0 ? -1 : 1;

      if (expression === 'blink') {
        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 7.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey - 2, 18.5, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
        return;
      }

      if (expression === 'joy') {
        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 8.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 9, 19.5, 1.16 * Math.PI, 1.84 * Math.PI);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'dreamy') {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, ey + 2, 20.5, 21.5, 0, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = irisDarkCol;
        ctx.fillRect(ex - 24, ey - 8, 48, 34);

        ctx.fillStyle = mixHex(irisMain, '#ffffff', 0.22);
        ctx.beginPath();
        ctx.ellipse(ex, ey + 12, 14.5, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 6, ey + 2, 6.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = skinHex;
        ctx.fillRect(ex - 25, ey - 25, 50, 20);
        ctx.restore();

        ctx.strokeStyle = eyeOutlineCol;
        ctx.lineWidth = 6.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 20.5, ey - 4);
        ctx.quadraticCurveTo(ex, ey - 8, ex + 20.5, ey - 4);
        ctx.stroke();
        paintTearyOverlay(ex, ey, sideDir);
        return;
      }

      if (eyeStyle === 'bean') {
        // 새초롬 고양이눈: 바깥 눈꼬리가 올라간 캣아이 아몬드 눈매 + 세로 보석 동공 + 캣츠 윙 속눈썹
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(-sideDir * 0.14);

        ctx.fillStyle = eyeOutlineCol;
        ctx.beginPath();
        ctx.ellipse(0, 0, 21.5, 20.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const catGrad = ctx.createLinearGradient(0, -15, 0, 17);
        catGrad.addColorStop(0, irisDarkCol);
        catGrad.addColorStop(0.52, irisMidCol);
        catGrad.addColorStop(1, mixHex(irisLightCol, '#fff5c8', 0.34));
        ctx.fillStyle = catGrad;
        ctx.beginPath();
        ctx.ellipse(0, 1.2, 16.8, 16.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hexToRgba(irisLightCol, 0.44);
        ctx.beginPath();
        ctx.ellipse(0, 8.2, 11.4, 5.0, 0, 0, Math.PI * 2);
        ctx.fill();

        // 고양이 세로 보석 동공
        ctx.fillStyle = pupilCol;
        ctx.beginPath();
        ctx.ellipse(0, 1.0, 5.6, 11.8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 좌상단 순백 하이라이트 + 우하단 물방울 하이라이트
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-6.2, -5.8, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(5.8, 6.2, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 상단 아이라인 + 바깥쪽 위로 톡 치켜올라간 새초롬 캣츠 윙 속눈썹 곡선
        ctx.strokeStyle = eyeOutlineCol;
        ctx.lineWidth = 6.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - sideDir * 18.5, ey - 5.0);
        ctx.quadraticCurveTo(ex, ey - 22.8, ex + sideDir * 19.0, ey - 8.0);
        ctx.quadraticCurveTo(ex + sideDir * 22.8, ey - 10.2, ex + sideDir * 26.5, ey - 15.5);
        ctx.stroke();

        // 캣츠 윙 삼각 꼬리 채움으로 날렵한 아이라인 강조
        ctx.fillStyle = eyeOutlineCol;
        ctx.beginPath();
        ctx.moveTo(ex + sideDir * 16.5, ey - 10.5);
        ctx.quadraticCurveTo(ex + sideDir * 22.2, ey - 12.2, ex + sideDir * 27.2, ey - 16.2);
        ctx.quadraticCurveTo(ex + sideDir * 23.0, ey - 6.8, ex + sideDir * 18.2, ey - 4.2);
        ctx.closePath();
        ctx.fill();

        paintTearyOverlay(ex, ey, sideDir);
        return;
      }

      if (eyeStyle === 'cool') {
        // 달콤 하트눈: 다크 베리-브라운 눈동자 + 로즈 하단 그라데이션 + 큼직한 파스텔 핑크 통통 하트 동공
        const rx = 22.0;
        const ry = 24.5;
        const berryOutline = mixHex(eyeOutlineCol, '#3b1929', 0.55);

        ctx.fillStyle = berryOutline;
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        const berryGrad = ctx.createLinearGradient(ex, ey - 14, ex, ey + 22);
        berryGrad.addColorStop(0, mixHex(irisDarkCol, '#381526', 0.52));
        berryGrad.addColorStop(0.54, mixHex(irisMidCol, '#7a3552', 0.42));
        berryGrad.addColorStop(1, mixHex(irisLightCol, '#ff8fb1', 0.45));
        ctx.fillStyle = berryGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 2.6, rx * 0.80, ry * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = mixHex(pupilCol, '#290f1d', 0.60);
        ctx.beginPath();
        ctx.ellipse(ex, ey + 0.5, 9.5, 10.0, 0, 0, Math.PI * 2);
        ctx.fill();

        // 중앙 통통한 파스텔 핑크 하트 (폭 약 20px, 높이 약 18px)
        const hx = ex;
        const hy = ey + 1.0;
        ctx.fillStyle = 'rgba(255, 77, 136, 0.44)';
        ctx.beginPath();
        ctx.moveTo(hx, hy + 10.4);
        ctx.bezierCurveTo(hx - 13.0, hy + 3.2, hx - 12.2, hy - 9.4, hx - 5.4, hy - 9.4);
        ctx.bezierCurveTo(hx - 1.8, hy - 9.4, hx, hy - 5.8, hx, hy - 4.0);
        ctx.bezierCurveTo(hx, hy - 5.8, hx + 1.8, hy - 9.4, hx + 5.4, hy - 9.4);
        ctx.bezierCurveTo(hx + 12.2, hy - 9.4, hx + 13.0, hy + 3.2, hx, hy + 10.4);
        ctx.closePath();
        ctx.fill();

        const heartGrad = ctx.createLinearGradient(hx, hy - 8.5, hx, hy + 9.2);
        heartGrad.addColorStop(0, '#ffa8c5');
        heartGrad.addColorStop(0.55, '#ff85a9');
        heartGrad.addColorStop(1, '#ff6996');
        ctx.fillStyle = heartGrad;
        ctx.beginPath();
        ctx.moveTo(hx, hy + 9.2);
        ctx.bezierCurveTo(hx - 11.5, hy + 2.6, hx - 10.8, hy - 8.4, hx - 4.8, hy - 8.4);
        ctx.bezierCurveTo(hx - 1.6, hy - 8.4, hx, hy - 5.2, hx, hy - 3.4);
        ctx.bezierCurveTo(hx, hy - 5.2, hx + 1.6, hy - 8.4, hx + 4.8, hy - 8.4);
        ctx.bezierCurveTo(hx + 10.8, hy - 8.4, hx + 11.5, hy + 2.6, hx, hy + 9.2);
        ctx.closePath();
        ctx.fill();

        // 하트 안쪽 좌상단 크림화이트 광택 점 + 눈 좌상단 보조 하이라이트
        ctx.fillStyle = '#fff9fc';
        ctx.beginPath();
        ctx.ellipse(hx - 4.3, hy - 4.3, 2.8, 1.9, -0.42, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 8.5, ey - 9.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 8.0, ey + 9.8, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = berryOutline;
        ctx.lineWidth = 6.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 2, rx + 0.5, 1.14 * Math.PI, 1.86 * Math.PI);
        ctx.stroke();
        paintTearyOverlay(ex, ey, sideDir);
        return;
      }

      if (eyeStyle === 'starry') {
        // 초롱 울망눈: 아기 물범처럼 크고 맑은 밤하늘·아쿠아 윤슬 눈동자 + 특대 구름 하이라이트 + 물방울 빛망울 2개
        const rx = 22.5;
        const ry = 25.5;
        const starryOutline = mixHex(eyeOutlineCol, '#17233b', 0.48);

        ctx.fillStyle = starryOutline;
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, ey + 1.4, rx * 0.81, ry * 0.82, 0, 0, Math.PI * 2);
        ctx.clip();

        const aquaIrisGrad = ctx.createLinearGradient(ex, ey - 18, ex, ey + 22);
        aquaIrisGrad.addColorStop(0, mixHex(irisDarkCol, '#1a2c56', 0.56));
        aquaIrisGrad.addColorStop(0.52, mixHex(irisMidCol, '#2e5994', 0.44));
        aquaIrisGrad.addColorStop(1, mixHex(irisLightCol, '#7dd3fc', 0.52));
        ctx.fillStyle = aquaIrisGrad;
        ctx.fillRect(ex - 24, ey - 24, 48, 50);

        ctx.fillStyle = mixHex(pupilCol, '#111b33', 0.58);
        ctx.beginPath();
        ctx.ellipse(ex, ey - 0.8, 9.2, 10.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 눈동자 아랫부분(ey + 6 ~ ey + 25)에 그렁그렁 고인 반투명 아쿠아·밀크화이트 물결 윤슬 반달층
        const rippleGrad = ctx.createLinearGradient(ex, ey + 6, ex, ey + 25);
        rippleGrad.addColorStop(0, 'rgba(165, 243, 252, 0.58)');
        rippleGrad.addColorStop(0.55, 'rgba(186, 247, 255, 0.74)');
        rippleGrad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
        ctx.fillStyle = rippleGrad;
        ctx.beginPath();
        ctx.moveTo(ex - 20, ey + 9.5);
        ctx.quadraticCurveTo(ex - 10, ey + 5.8, ex, ey + 8.5);
        ctx.quadraticCurveTo(ex + 10, ey + 11.2, ex + 20, ey + 7.2);
        ctx.lineTo(ex + 20, ey + 26);
        ctx.lineTo(ex - 20, ey + 26);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 좌상단 특대형 순백 구름 하이라이트
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex - 6.8, ey - 7.5, 9.2, 7.6, -0.25, 0, Math.PI * 2);
        ctx.fill();

        // 우상단 작은 별점 1개
        const sxStar = ex + 8.6;
        const syStar = ey - 8.2;
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.moveTo(sxStar, syStar - 5.2);
        ctx.lineTo(sxStar + 1.5, syStar - 1.5);
        ctx.lineTo(sxStar + 5.2, syStar);
        ctx.lineTo(sxStar + 1.5, syStar + 1.5);
        ctx.lineTo(sxStar, syStar + 5.2);
        ctx.lineTo(sxStar - 1.5, syStar + 1.5);
        ctx.lineTo(sxStar - 5.2, syStar);
        ctx.lineTo(sxStar - 1.5, syStar - 1.5);
        ctx.closePath();
        ctx.fill();

        // 아래쪽 윤슬 물결 위 동글동글 순백 물방울 빛망울 2개
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 5.5, ey + 13.5, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 6.8, ey + 12.2, 4.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = starryOutline;
        ctx.lineWidth = 6.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 2, rx + 0.5, 1.14 * Math.PI, 1.86 * Math.PI);
        ctx.stroke();
        paintTearyOverlay(ex, ey, sideDir);
        return;
      }

      const rx = 21.5;
      const ry = 25.0;

      ctx.fillStyle = eyeOutlineCol;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(ex, ey - 9, ex, ey + 22);
      irisGrad.addColorStop(0, irisDarkCol);
      irisGrad.addColorStop(0.55, irisMidCol);
      irisGrad.addColorStop(1, irisLightCol);

      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 3, rx * 0.78, ry * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pupilCol;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1, rx * 0.43, ry * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 7.0, ey - 7.8, 8.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 6.8, ey + 7.8, 4.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = eyeOutlineCol;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 2, rx + 0.5, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
      paintTearyOverlay(ex, ey, sideDir);
    });

    // 4) 앙증맞은 아기 코 (입체 돌출 그림자 없이 살구빛 작은 윤기 방울)
    ctx.fillStyle = hexToRgba(skin.blush, 0.62);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8.4, 4.8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.beginPath();
    ctx.arc(cx - 1.3, cy + 7.3, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 5) 단턱 비율에 맞춰 코와 가깝고 앙증맞게 올라붙은 아기 입 모양
    ctx.strokeStyle = '#6d3b3b';
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    if (expression === 'eat_open') {
      // [마시멜로 먹기 1단계: 물섬의 산호빛 분홍 톤을 유지한 작고 동그란 "아~" 아기 입]
      const my = cy + 18.2;
      ctx.fillStyle = '#ff758f';
      ctx.beginPath();
      ctx.ellipse(cx, my, 9.8, 10.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, my, 9.4, 10.4, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#ffadc2';
      ctx.beginPath();
      ctx.arc(cx, my + 7.2, 7.2, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#6d3b3b';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.ellipse(cx, my, 9.8, 10.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expression === 'eat_chew_a') {
      // [마시멜로 먹기 2단계 A ("냠"): 입가 주름 없이 작고 동그란 분홍 콩알 입]
      const my = cy + 17.5;
      ctx.fillStyle = '#ff758f';
      ctx.beginPath();
      ctx.ellipse(cx, my, 6.8, 5.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffadc2';
      ctx.beginPath();
      ctx.ellipse(cx, my + 1.8, 4.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#6d3b3b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(cx, my, 6.8, 5.0, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expression === 'eat_chew_b') {
      // [마시멜로 먹기 2단계 B ("오물"): 작고 앙증맞게 오므린 아기 ω 미소 입]
      const my = cy + 15.8;
      ctx.strokeStyle = '#6d3b3b';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 8.8, my - 0.5);
      ctx.quadraticCurveTo(cx - 4.4, my + 4.2, cx, my - 1.2);
      ctx.quadraticCurveTo(cx + 4.4, my + 4.2, cx + 8.8, my - 0.5);
      ctx.stroke();
    } else if (expression === 'happy' || expression === 'joy') {
      ctx.fillStyle = '#ff758f';
      ctx.beginPath();
      ctx.arc(cx, cy + 17.5, 12.6, 0.04 * Math.PI, 0.96 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffadc2';
      ctx.beginPath();
      ctx.arc(cx, cy + 24.2, 6.4, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'teary') {
      // 물섬의 2등신 아기 얼굴 비율에 어울리는 작고 뽀짝한 울먹/삐죽 입 (︵ 물결 산 모양)
      const my = cy + 18.5;
      ctx.fillStyle = '#f28482';
      ctx.beginPath();
      ctx.moveTo(cx - 9.5, my + 2.5);
      ctx.quadraticCurveTo(cx, my - 6.5, cx + 9.5, my + 2.5);
      ctx.quadraticCurveTo(cx, my + 5.0, cx - 9.5, my + 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#6d3b3b';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 10.5, my + 3.0);
      ctx.quadraticCurveTo(cx - 5.0, my - 4.5, cx, my - 2.2);
      ctx.quadraticCurveTo(cx + 5.0, my - 4.5, cx + 10.5, my + 3.0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy + 14.2, 9.4, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
  }

  // 맨 처음 캐릭터의 포동포동하고 아담한 2등신 물방울 모찌 몸통
  _createChibiTorsoGeometry(segW = 48, segH = 36) {
    const THREE = window.THREE;
    const geo = new THREE.SphereGeometry(0.34, segW, segH);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const t = y / 0.34;
      const waistScale = 1.0 - 0.22 * t + 0.06 * Math.cos(t * Math.PI * 0.8);
      x *= waistScale;
      z *= waistScale * 0.95;
      y *= 1.06;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    _weldSphereSeamNormals(geo, segW, segH);
    return geo;
  }

  _buildBaseMeshes() {
    const THREE = window.THREE;
    const geos = this._ensureSharedGeos();

    // 과노출·번들거림 없는 보송보송 매트 말랑 공유 재질 풀
    this.skinMat = _getSharedSoftMat('#fceee3', 0.78, 0.045);
    this.earHollowMat = _getSharedSoftMat('#ebbda9', 0.80, 0.04);
    this.blushEarMat = _getSharedSoftMat('#ffb5c2', 0.76, 0.045);
    this.hairMat = _getSharedClayHairMat('#7a5240');
    this.sleeveMat = _getSharedSoftMat('#ffffff', 0.74, 0.04);
    this.cuffMat = _getSharedSoftMat('#4ea8de', 0.72, 0.04);
    this.forearmClothMat = _getSharedSoftMat('#ffffff', 0.74, 0.04);
    this.bottomMat = _getSharedSoftMat('#2b59c3', 0.74, 0.04);
    this.thighMat = _getSharedSoftMat('#fceee3', 0.78, 0.045);
    this.lowerLegMat = _getSharedSoftMat('#fceee3', 0.78, 0.045);
    this.shoeMat = _getSharedSoftMat('#3b6fd8', 0.68, 0.04);
    this.shoeSoleMat = _getSharedSoftMat('#ffffff', 0.62, 0.04);

    this._skinRefMeshes = [];
    this._thighRefMeshes = [];
    this._shinRefMeshes = [];
    this._shoeRefMeshes = [];
    this._soleRefMeshes = [];
    this._shadowCasters = [];
    this._earBlushMeshes = [];
    this._soleWeltMeshes = [];

    // 1. 머리 그룹 (단턱·통통볼 비율의 2등신 모찌 헤드 — 공유 버퍼 지오메트리)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.062, 0);
    this.bodyPivot.add(this.headGroup);

    this.headMesh = new THREE.Mesh(geos.head, this.skinMat);
    this.headMesh.rotation.y = -Math.PI / 2;
    this.headMesh.castShadow = true;
    this._shadowCasters.push(this.headMesh);
    this.headGroup.add(this.headMesh);

    // 양옆 동글동글 귀여운 모찌 아기 귀 (양쪽 귀 한 벌 통합 지오메트리로 드로우콜·노드 수 절반 단축!)
    if (geos.earsOuterPair && geos.earsBlushPair) {
      const earsOuter = new THREE.Mesh(geos.earsOuterPair, this.skinMat);
      const earsBlush = new THREE.Mesh(geos.earsBlushPair, this.blushEarMat);
      this._skinRefMeshes.push(earsOuter);
      this._earBlushMeshes.push(earsBlush);
      this.headGroup.add(earsOuter, earsBlush);
    } else {
      [-1, 1].forEach(dir => {
        const earWrap = new THREE.Group();
        earWrap.position.set(dir * 0.450, -0.045, 0.012);
        const earOuter = new THREE.Mesh(geos.earOuter, this.skinMat);
        earOuter.scale.set(0.76, 0.96, 0.68);
        const earBlush = new THREE.Mesh(geos.earBlush, this.blushEarMat);
        earBlush.position.set(dir * 0.016, -0.004, 0.050);
        earBlush.scale.set(0.68, 0.78, 0.44);
        this._skinRefMeshes.push(earOuter);
        this._earBlushMeshes.push(earBlush);
        earWrap.add(earOuter, earBlush);
        this.headGroup.add(earWrap);
      });
    }

    // 사람 헤어스타일 그룹 (머리 위 물방울 완전 삭제!)
    this.hairGroup = new THREE.Group();
    this.headGroup.add(this.hairGroup);

    // 머리 장식(물안경, 모자 등) 그룹
    this.headgearGroup = new THREE.Group();
    this.headgearGroup.scale.setScalar(0.98);
    this.headGroup.add(this.headgearGroup);

    this.cryTearGroup = new THREE.Group();
    this.cryTearGroup.visible = false;
    this.cryTearDrops = [];
    this.cryTearStreams = [];
    this.headGroup.add(this.cryTearGroup);

    // 2. 턱 아래 감춰진 짧은 연결 목 + 통통한 물방울 모찌 몸통
    this.neckMesh = new THREE.Mesh(geos.neck, this.skinMat);
    this.neckMesh.position.set(0, 0.798, 0);
    this._skinRefMeshes.push(this.neckMesh);
    this.bodyPivot.add(this.neckMesh);

    this.torsoMat = this.sleeveMat;
    this.torsoMesh = new THREE.Mesh(geos.torso, this.torsoMat);
    this.torsoMesh.position.set(0, 0.53, 0);
    this.torsoMesh.rotation.y = -Math.PI / 2;
    this.torsoMesh.castShadow = true;
    this._shadowCasters.push(this.torsoMesh);
    this.bodyPivot.add(this.torsoMesh);

    this.hipMesh = new THREE.Mesh(geos.hip, this.bottomMat);
    this.hipMesh.scale.set(1.0, 0.48, 0.94);
    this.hipMesh.position.set(0, 0.34, 0);
    this.bodyPivot.add(this.hipMesh);

    this.outfitExtraGroup = new THREE.Group();
    this.outfitExtraGroup.position.set(0, 0.53, 0);
    this.bodyPivot.add(this.outfitExtraGroup);

    this.floatieGroup = new THREE.Group();
    this.floatieGroup.position.set(0, 0.49, 0);
    this.floatieGroup.scale.setScalar(0.94);
    this.bodyPivot.add(this.floatieGroup);

    // 3. 몽글몽글 통통한 모찌 팔 & 둥근 찹쌀떡 손 (어깨 구체 노출 없는 일체형 소매)
    this.sleeveMeshes = [];
    this.cuffMeshes = [];
    this.forearmMeshes = [];

    const buildArticulatedArm = (dir) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(dir * 0.255, 0.68, 0);

      const upperMesh = new THREE.Mesh(geos.upperArm, this.skinMat);
      upperMesh.castShadow = true;
      this._skinRefMeshes.push(upperMesh);
      this._shadowCasters.push(upperMesh);

      const sleeveMesh = new THREE.Mesh(geos.sleeve, this.sleeveMat);
      const cuffMesh = new THREE.Mesh(geos.cuff, this.cuffMat);
      cuffMesh.rotation.x = Math.PI / 2;
      cuffMesh.position.y = -0.086;
      upperMesh.add(sleeveMesh, cuffMesh);
      this.sleeveMeshes.push(sleeveMesh);
      this.cuffMeshes.push(cuffMesh);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.set(0, -0.115, 0);
      const forearmMesh = new THREE.Mesh(geos.forearm, this.skinMat);
      forearmMesh.castShadow = true;
      this._shadowCasters.push(forearmMesh);
      forearmPivot.add(forearmMesh);
      this.forearmMeshes.push(forearmMesh);

      const handPivot = new THREE.Group();
      handPivot.position.set(0, -0.105, 0);
      const handMesh = new THREE.Mesh(geos.hand, this.skinMat);
      this._skinRefMeshes.push(handMesh);
      handPivot.add(handMesh);
      forearmPivot.add(handPivot);

      upperMesh.add(forearmPivot);
      armPivot.add(upperMesh);
      this.bodyPivot.add(armPivot);
      return { armPivot, upperMesh, forearmPivot, handPivot };
    };

    const leftArmRig = buildArticulatedArm(-1);
    this.leftArmPivot = leftArmRig.armPivot;
    this.leftArmMesh = leftArmRig.upperMesh;
    this.leftForearmPivot = leftArmRig.forearmPivot;
    this.leftHandPivot = leftArmRig.handPivot;

    const rightArmRig = buildArticulatedArm(1);
    this.rightArmPivot = rightArmRig.armPivot;
    this.rightArmMesh = rightArmRig.upperMesh;
    this.rightForearmPivot = rightArmRig.forearmPivot;
    this.rightHandPivot = rightArmRig.handPivot;

    // 3-B. 오른손 해변 스파클라(불꽃놀이 막대) 프롭 & 모닥불 마시멜로 꼬치 프롭
    this._buildSparklerProp();
    this._buildMarshmallowProp();

    // 4. 포동포동 아담한 모찌 양다리와 밑바닥이 꽉 막힌 일체형 아쿠아 슈즈
    const buildArticulatedLeg = (dir) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(dir * 0.142, 0.27, 0);

      const thighMesh = new THREE.Mesh(geos.thigh, this.thighMat);
      thighMesh.castShadow = true;
      this._thighRefMeshes.push(thighMesh);
      this._shadowCasters.push(thighMesh);
      legPivot.add(thighMesh);

      const shinPivot = new THREE.Group();
      shinPivot.position.set(0, -0.105, 0);
      const shinMesh = new THREE.Mesh(geos.shin, this.lowerLegMat);
      shinMesh.castShadow = true;
      this._shinRefMeshes.push(shinMesh);
      this._shadowCasters.push(shinMesh);
      shinPivot.add(shinMesh);

      const footPivot = new THREE.Group();
      footPivot.position.set(0, -0.105, 0.012);
      const footMesh = new THREE.Mesh(geos.foot, this.shoeMat);
      footMesh.scale.set(0.98, 0.68, 1.18);
      footMesh.position.set(0, -0.010, 0.022);

      // 밑창+웰트 일체형 병합 지오메트리로 발바닥 뚫림 현상 원천 차단 + 발당 드로우콜 1회 단축!
      if (geos.soleCombined && geos.soleSimple) {
        const soleMesh = new THREE.Mesh(
          this._crowdLODTier < 2 ? geos.soleCombined : geos.soleSimple,
          this.shoeSoleMat
        );
        this._shoeRefMeshes.push(footMesh);
        this._soleRefMeshes.push(soleMesh);
        this._soleWeltMeshes.push(soleMesh);
        footPivot.add(footMesh, soleMesh);
      } else {
        const soleMesh = new THREE.Mesh(geos.sole, this.shoeSoleMat);
        soleMesh.scale.set(1.02, 1.0, 1.24);
        soleMesh.position.set(0, -0.034, 0.024);

        const soleWeltMesh = new THREE.Mesh(geos.soleWelt, this.shoeSoleMat);
        soleWeltMesh.scale.set(1.01, 0.85, 1.24);
        soleWeltMesh.position.set(0, -0.023, 0.024);

        this._shoeRefMeshes.push(footMesh);
        this._soleRefMeshes.push(soleMesh, soleWeltMesh);
        this._soleWeltMeshes.push(soleWeltMesh);
        footPivot.add(footMesh, soleMesh, soleWeltMesh);
      }

      const finGroup = new THREE.Group();
      finGroup.position.set(0, -0.018, 0.065);
      footPivot.add(finGroup);

      shinPivot.add(footPivot);
      legPivot.add(shinPivot);
      this.bodyPivot.add(legPivot);
      return { legPivot, thighMesh, shinPivot, footPivot, finGroup };
    };

    const leftLegRig = buildArticulatedLeg(-1);
    this.leftLegPivot = leftLegRig.legPivot;
    this.leftLegMesh = leftLegRig.thighMesh;
    this.leftShinPivot = leftLegRig.shinPivot;
    this.leftFootPivot = leftLegRig.footPivot;
    this.leftFinGroup = leftLegRig.finGroup;

    const rightLegRig = buildArticulatedLeg(1);
    this.rightLegPivot = rightLegRig.legPivot;
    this.rightLegMesh = rightLegRig.thighMesh;
    this.rightShinPivot = rightLegRig.shinPivot;
    this.rightFootPivot = rightLegRig.footPivot;
    this.rightFinGroup = rightLegRig.finGroup;

    // 발밑 부드러운 그림자 (공유 지오메트리·재질)
    this.blobShadow = new THREE.Mesh(geos.shadow, geos.shadowMat);
    this.blobShadow.position.y = 0.015;
    this.group.add(this.blobShadow);
  }

  _clearGroup(grp) {
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
  }

  getSkinPreset() {
    return CHARACTER_PRESETS.skinColors.find(s => s.id === this.config.skin) || CHARACTER_PRESETS.skinColors[0];
  }

  getHairColorPreset() {
    const legacyMap = { espresso: 'brown', caramel: 'brown', cherry: 'coral', navy: 'soda' };
    const cid = legacyMap[this.config.hairColor] || this.config.hairColor;
    return CHARACTER_PRESETS.hairColors.find(c => c.id === cid) || CHARACTER_PRESETS.hairColors[1] || CHARACTER_PRESETS.hairColors[0];
  }

  _getEffectiveHeadgear() {
    if (this.crownType && this.crownType !== 'none') {
      if (this.crownType === 'legend_marsh') return '__legend_crown_marsh';
      if (this.crownType === 'legend_jelly') return '__legend_crown_jelly';
      if (this.crownType === 'legend_skip') return '__legend_crown_skip';
      return '__god_crown';
    }
    if (this.godCrownActive) {
      return '__god_crown';
    }
    return this.config.headgear || 'none';
  }

  setCrownType(crownType = 'none') {
    const valid = (
      crownType === 'weekly_gold' ||
      crownType === 'legend_marsh' ||
      crownType === 'legend_jelly' ||
      crownType === 'legend_skip'
    ) ? crownType : 'none';
    const nextBool = valid !== 'none';
    if (this.crownType === valid && this.godCrownActive === nextBool) return;
    const prevFullHat = FULL_CROWN_HATS.includes(this._getEffectiveHeadgear());
    this.crownType = valid;
    this.godCrownActive = nextBool;
    const nextFullHat = FULL_CROWN_HATS.includes(this._getEffectiveHeadgear());
    if (prevFullHat !== nextFullHat) {
      this._buildHairStyle();
    }
    this._buildHeadgear();
    this._applyShadowFlagToMeshes();
  }

  setGodCrownActive(active) {
    this.setCrownType(active ? 'weekly_gold' : 'none');
  }

  setGodCrownWardrobePause() {
    // v771: 꾸미기 창 미리보기에서도 왕관을 그대로 쓰고 벗어 볼 수 있도록 옷장 일시 숨김 규칙 제거
    this._godCrownPausedForWardrobe = false;
  }

  getActiveCrownExtraHeight() {
    const hg = this._getEffectiveHeadgear();
    if (!hg || hg === 'none') return 0;
    const hs = (this.config && this.config.hairStyle) || 'bob';
    const topBunBoost = (hs === 'dango' || hs === 'apple') ? 0.08 : (hs === 'fluffy' ? 0.03 : 0);
    if (hg === '__legend_crown_marsh') return 0.50 + topBunBoost;
    if (hg === '__legend_crown_skip') return 0.36 + topBunBoost;
    if (hg === '__legend_crown_jelly') return 0.25 + topBunBoost;
    if (hg === '__god_crown') return 0.12 + (topBunBoost * 0.5);
    return 0;
  }

  applyConfig(newConfig) {
    if (newConfig && typeof newConfig === 'object') {
      const keys = Object.keys(newConfig);
      if (keys.length === 1 && keys[0] === 'crownPref') {
        const nextPref = ['auto', 'off', 'gold', 'marsh', 'jelly', 'skip'].includes(newConfig.crownPref)
          ? newConfig.crownPref
          : 'auto';
        this.config.crownPref = nextPref;
        return;
      }
    }
    Object.assign(this.config, newConfig);
    delete this.config.hairAcc;
    delete this.config.tube;
    if (!OUTFIT_COORDI_SPEC[this.config.outfit]) {
      this.config.outfit = 'marine';
    }
    if (!CHARACTER_PRESETS.headgears.some(h => h.id === this.config.headgear)) {
      this.config.headgear = 'none';
    }
    if (!CHARACTER_PRESETS.floaties.some(f => f.id === this.config.floatie)) {
      this.config.floatie = 'duck';
    }
    if (!['auto', 'off', 'gold', 'marsh', 'jelly', 'skip'].includes(this.config.crownPref)) {
      this.config.crownPref = 'auto';
    }
    if (newConfig && newConfig.crownPref === 'off') {
      this.crownType = 'none';
      this.godCrownActive = false;
    }
    const legacyEyeMap = { boba: 'bean', gentle: 'jewel', heart: 'cool', emerald: 'cool', wink: 'dreamy', cat: 'bean', smile: 'jewel' };
    if (this.config.eyeStyle && legacyEyeMap[this.config.eyeStyle]) {
      this.config.eyeStyle = legacyEyeMap[this.config.eyeStyle];
    }
    const skinPreset = this.getSkinPreset();
    const hairPreset = this.getHairColorPreset();

    this.skinMat = _getSharedSkinMat(skinPreset.hex);
    this.blushEarMat = _getSharedSoftMat(skinPreset.blush, 0.76, 0.045);
    this.hairMat = _getSharedClayHairMat(hairPreset.hex);

    const coordi = OUTFIT_COORDI_SPEC[this.config.outfit] || OUTFIT_COORDI_SPEC.marine;
    this.sleeveMat = _getSharedSoftMat(coordi.sleeveHex, 0.74, 0.04);
    this.cuffMat = _getSharedSoftMat(coordi.cuffHex, 0.72, 0.04);
    this.forearmClothMat = _getSharedSoftMat(coordi.sleeveHex, 0.74, 0.04);
    this.bottomMat = _getSharedSoftMat(coordi.bottomHex, 0.74, 0.04);
    this.shoeMat = _getSharedSoftMat(coordi.shoeHex, 0.68, 0.04);
    this.shoeSoleMat = _getSharedSoftMat('#ffffff', 0.62, 0.04);

    if (coordi.bottom === 'wetsuit') {
      this.thighMat = _getSharedSoftMat(coordi.bottomHex, 0.78, 0.045);
      this.lowerLegMat = this.thighMat;
    } else {
      this.thighMat = this.skinMat;
      this.lowerLegMat = this.skinMat;
    }

    if (this._skinRefMeshes) {
      for (let i = 0; i < this._skinRefMeshes.length; i++) this._skinRefMeshes[i].material = this.skinMat;
    }
    if (this._earBlushMeshes) {
      for (let i = 0; i < this._earBlushMeshes.length; i++) this._earBlushMeshes[i].material = this.blushEarMat;
    }
    if (this.hipMesh) this.hipMesh.material = this.bottomMat;
    if (this._thighRefMeshes) {
      for (let i = 0; i < this._thighRefMeshes.length; i++) this._thighRefMeshes[i].material = this.thighMat;
    }
    if (this._shinRefMeshes) {
      for (let i = 0; i < this._shinRefMeshes.length; i++) this._shinRefMeshes[i].material = this.lowerLegMat;
    }
    if (this._shoeRefMeshes) {
      for (let i = 0; i < this._shoeRefMeshes.length; i++) this._shoeRefMeshes[i].material = this.shoeMat;
    }
    if (this._soleRefMeshes) {
      for (let i = 0; i < this._soleRefMeshes.length; i++) this._soleRefMeshes[i].material = this.shoeSoleMat;
    }

    const isLongSleeve = coordi.sleeve === 'long';
    const isPuffSleeve = coordi.sleeve === 'puff';
    if (this.sleeveMeshes) {
      this.sleeveMeshes.forEach((sm) => {
        sm.material = this.sleeveMat;
        if (isPuffSleeve) {
          sm.scale.set(1.16, 0.96, 1.16);
        } else if (isLongSleeve) {
          sm.scale.set(1.02, 1.24, 1.02);
        } else {
          sm.scale.set(1.03, 1.0, 1.03);
        }
      });
    }
    if (this.cuffMeshes) {
      this.cuffMeshes.forEach((cm) => {
        cm.material = this.cuffMat;
        cm.visible = !isLongSleeve && this._crowdLODTier < 2;
        cm.position.y = isPuffSleeve ? -0.080 : -0.086;
      });
    }
    if (this.forearmMeshes) {
      this.forearmMeshes.forEach((fm) => {
        fm.material = isLongSleeve ? this.forearmClothMat : this.skinMat;
      });
    }

    this._bakeFaceTextures();
    this._bakeOutfitTexture();
    this._buildHairStyle();
    this._buildOutfitExtras();
    this._buildHeadgear();
    this._buildFloatieAndFins();
    this._applyShadowFlagToMeshes();
  }

  _ensureFaceExpression(expr = 'normal') {
    if (this.faceMaterials && this.faceMaterials[expr]) return this.faceMaterials[expr];
    const THREE = window.THREE;
    const skin = this.config.skin || 'milk';
    const hair = this.config.hairColor || 'brown';
    const eye = this.config.eyeStyle || 'jewel';
    const key = `v753_face|${skin}|${hair}|${eye}|${expr}`;
    let tex = _sharedFaceTexCache.get(key);
    if (!tex) {
      tex = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => this._paintFace(ctx, w, h, expr), { anisotropy: 8 });
      markShared(tex);
      _sharedFaceTexCache.set(key, tex);
    } else {
      // LRU 갱신: 최근 사용된 얼굴 텍스처를 Map 뒤쪽으로 이동
      _sharedFaceTexCache.delete(key);
      _sharedFaceTexCache.set(key, tex);
    }
    let mat = _sharedFaceMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.07,
        roughness: 0.46,
        metalness: 0.0
      });
      window.Game.applyPastelRimShader(mat, { warmSkin: true, rimColor: '#fff3e6', rimStrength: 0.16, shadowLift: 0.54 });
      markShared(mat);
      _sharedFaceMatCache.set(key, mat);
    } else {
      _sharedFaceMatCache.delete(key);
      _sharedFaceMatCache.set(key, mat);
    }
    this.faceTextures[expr] = tex;
    this.faceMaterials[expr] = mat;
    if (_sharedFaceTexCache.size > MAX_SHARED_FACE_CACHE_ENTRIES) {
      _pruneSharedFaceCacheIfNeeded(this);
    }
    return mat;
  }

  _syncExpressionTexture() {
    if (!this.headMesh || !this.faceMaterials) return;
    const expr = this.expression || 'normal';
    const mat = this._ensureFaceExpression(expr) || this._ensureFaceExpression('normal');
    if (mat && this.headMesh.material !== mat) {
      this.headMesh.material = mat;
    }
  }

  _bakeFaceTextures() {
    const exprList = ['normal', 'blink', 'happy', 'joy', 'teary', 'eat_open', 'eat_chew_a', 'eat_chew_b'];
    this.faceTextures = {};
    this.faceMaterials = {};
    exprList.forEach((expr) => {
      this._ensureFaceExpression(expr);
    });
    if (this.expression && !this.faceMaterials[this.expression]) {
      this._ensureFaceExpression(this.expression);
    }
    this._syncExpressionTexture();
  }

  // 매끈한 달걀형 모찌 클레이 베이스 두상 캡 (주름/꺾임 0%, 살 비침 0%, 모자 뚫림 0%)
  _createClayHairShellGeometry(style, isFullHat, nU = 144, nV = 40) {
    const THREE = window.THREE;
    const positions = [];
    const indices = [];

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const isBobFamily = (style === 'bob' || style === 'apple');
    const isSculptedDrape = isBobFamily || style === 'wolfcut' || style === 'ponytail';
    const isLongFamily = (style === 'wolfcut' || style === 'mediumlayer');
    const isDraped = isBobFamily || isLongFamily;

    const evalRimAndFlute = (az) => {
      const a = Math.abs(az);
      const frontBase = 1.32;
      let thetaRim;
      let flute = 0;

      if (isSculptedDrape) {
        if (isBobFamily) {
          // 태슬 보브컷 / 새싹 포인트컷: 볼 옆에서 턱선 끝(py≈-0.29~-0.31)까지 매끈하게 내려오는 C컬 단발 라인
          const sideDrop = smoothstep(0.64, 1.36, a) * 0.90;
          const backCradle = smoothstep(1.32, 2.95, a) * 0.08;
          thetaRim = frontBase + sideDrop + backCradle;
        } else if (style === 'wolfcut') {
          // 레이어드 허쉬컷: (1) 볼 옆 턱선 샤기 레이어(a=1.15~1.46, py≈-0.27) + (2) 귀 뒤 어깨선 허쉬 레이어(a=1.48~PI, py≈-0.37) + U자 페더 팁
          const cheekLayer = smoothstep(0.64, 1.30, a) * 0.85;
          const hushLayer = smoothstep(1.40, 1.85, a) * 0.22 + smoothstep(1.75, 3.05, a) * 0.08;
          const featherTips = Math.cos(a * 5.0) * 0.022 * smoothstep(1.55, 2.05, a);
          thetaRim = frontBase + cheekLayer + hushLayer + featherTips;
        } else if (style === 'ponytail') {
          // 별똥별 삐침숏컷 1단(상부 크라운 + 앞머리 + 관자놀이 애교머리 쉘):
          // 별핀 아래 관자놀이(a≈0.86)는 부드러운 애교머리로 감싸 빈틈을 없애고, 그 뒤쪽(a>0.96)부터 6개의 통통한 상부 모찌 삐침 끝단으로 산뜻하게 뻗침!
          if (isFullHat) {
            const cheekHug = smoothstep(0.62, 1.22, a) * 0.50;
            const napeDrop = smoothstep(1.48, 2.35, a) * 0.10;
            thetaRim = frontBase + cheekHug + napeDrop;
          } else {
            const templeLock = Math.exp(-Math.pow((a - 0.86) / 0.14, 2)) * 0.12;
            const rimMask = smoothstep(0.96, 1.26, a);
            const lobe1 = Math.pow(0.5 + 0.5 * Math.cos(6.0 * az + 0.16), 1.32);
            thetaRim = frontBase + templeLock + (-0.14 + 0.21 * lobe1) * rimMask;
            flute = (lobe1 - 0.35) * 0.011 * rimMask;
          }
        } else {
          // 물결 롱레이어드(mermaid): 볼 옆(py≈-0.29)에서 어깨(py≈-0.35)·등 뒤(py≈-0.41)로 깊은 U자형(\___/)을 그리며 내려오는 롱 레이어드
          const sideCascade = smoothstep(0.64, 1.38, a) * 0.92;
          const backUCurve = smoothstep(1.35, 3.02, a) * 0.28;
          const waveTips = Math.cos(a * 5.0) * 0.015 * smoothstep(1.60, 2.15, a);
          thetaRim = frontBase + sideCascade + backUCurve + waveTips;
        }
      } else if (isDraped) {
        // 구름 롱웨이브펌(mediumlayer): 구름 컬 구체들이 감싸는 매끈한 베이스 캡
        const sideToBack = smoothstep(0.55, 2.10, a) * 0.64;
        thetaRim = frontBase + sideToBack;
      } else {
        // 숏컷(leafcut, surfcut, boycut) 및 업스타일(twintail, fluffy):
        // 은은한 구레나룻 포인트와 완만한 귀 아치로 뒤통수 목덜미까지 매끈하게 연결
        const sideToBack = smoothstep(0.55, 2.25, a) * 0.62;
        const sideburn = Math.exp(-Math.pow((a - 1.08) / 0.14, 2)) * 0.065;
        const gentleEar = Math.exp(-Math.pow((a - 1.48) / 0.18, 2)) * 0.055;
        thetaRim = frontBase + sideToBack + sideburn - gentleEar;
      }

      // 스타일별 개성 있는 앞머리 디테일 (a < 0.82)
      if (a < 0.82) {
        const frontMask = 1 - smoothstep(0.56, 0.82, a);
        if (style === 'leafcut') {
          const centerPart = Math.exp(-Math.pow(az / 0.24, 2)) * 0.22;
          const sideSwoop = Math.exp(-Math.pow((a - 0.44) / 0.20, 2)) * 0.06;
          thetaRim += (-centerPart + sideSwoop) * frontMask;
          flute = Math.sin(a * 5.5) * 0.005 * frontMask;
        } else if (style === 'surfcut') {
          const sidePart = Math.exp(-Math.pow((az + 0.22) / 0.24, 2)) * 0.20;
          const sweepDown = Math.exp(-Math.pow((az - 0.26) / 0.26, 2)) * 0.04;
          thetaRim += (-sidePart + sweepDown) * frontMask;
          flute = Math.cos((az - 0.15) * 5.5) * 0.005 * frontMask;
        } else if (style === 'boycut') {
          const tilt = az * 0.045;
          const slit1 = Math.exp(-Math.pow((az + 0.20) / 0.075, 2)) * 0.095;
          const slit2 = Math.exp(-Math.pow((az - 0.24) / 0.070, 2)) * 0.075;
          thetaRim += (tilt - slit1 - slit2 - 0.02) * frontMask;
          flute = (0.005 - (slit1 + slit2) * 0.025) * frontMask;
        } else if (style === 'dango') {
          const wave = Math.cos(az * 9.5) * 0.036;
          thetaRim += (wave - 0.01) * frontMask;
          flute = (0.008 + Math.cos(az * 9.5) * 0.006) * frontMask;
        } else if (style === 'ponytail') {
          // 기본 모찌 클레이 앞머리 결 + 산뜻하고 경쾌한 비대칭 4슬릿 삐침 앞머리 (이마 들뜸·칼날 주름 0%)
          const tilt = -az * 0.032;
          const s1 = Math.exp(-Math.pow((az + 0.34) / 0.068, 2)) * 0.108;
          const s2 = Math.exp(-Math.pow((az + 0.10) / 0.070, 2)) * 0.122;
          const s3 = Math.exp(-Math.pow((az - 0.15) / 0.070, 2)) * 0.116;
          const s4 = Math.exp(-Math.pow((az - 0.37) / 0.066, 2)) * 0.095;
          const sSum = s1 + s2 + s3 + s4;
          thetaRim += (0.030 + tilt - sSum) * frontMask;
          flute += (0.008 - sSum * 0.025) * frontMask;
        } else if (style === 'fluffy' || style === 'mediumlayer') {
          const wave = Math.cos(az * 7.5) * 0.030;
          thetaRim += (wave - 0.015) * frontMask;
          flute = (0.006 + Math.cos(az * 7.5) * 0.005) * frontMask;
        } else if (style === 'wolfcut') {
          const s0 = Math.exp(-Math.pow(az / 0.075, 2)) * 0.115;
          const sL = Math.exp(-Math.pow((az + 0.27) / 0.075, 2)) * 0.105;
          const sR = Math.exp(-Math.pow((az - 0.27) / 0.075, 2)) * 0.105;
          thetaRim += (0.015 - s0 - sL - sR) * frontMask;
          flute = (0.005 - (s0 + sL + sR) * 0.022) * frontMask;
        } else {
          const slitL = Math.exp(-Math.pow((az + 0.23) / 0.078, 2)) * 0.115;
          const slitR = Math.exp(-Math.pow((az - 0.22) / 0.074, 2)) * 0.095;
          thetaRim += (-slitL - slitR) * frontMask;
          flute = (0.006 - (slitL + slitR) * 0.028) * frontMask;
        }
      }

      return { thetaRim, flute };
    };

    const rOut = 0.486;
    const rIn = 0.436;
    const sy = 0.96;
    const baseCy = 0.012;
    const cz = -0.010;
    const thetaPivot = 1.65; // 모찌 두상 캡의 수평 폭·깊이가 정확히 최대(기울기 0)가 되는 적도 변곡점(py ≈ -0.025)
    const sinP = Math.sin(thetaPivot);
    const cosP = Math.cos(thetaPivot);

    const evalSculptedOuterPoint = (az, s, thetaRim, flute) => {
      const a = Math.abs(az);
      const theta = s * thetaRim;
      const hatFluteMask = isFullHat ? smoothstep(1.42, 1.58, theta) : 1.0;
      const lockProfile = Math.sin(s * Math.PI) * smoothstep(0.18, 0.55, s) * hatFluteMask;
      let rad = rOut + flute * lockProfile;
      if (isFullHat) {
        const hatShrink = (1.0 - smoothstep(1.38, 1.70, theta)) * 0.048;
        rad *= (1.0 - hatShrink);
      }

      // 별똥별 삐침숏컷 1단 상부 쉘: 중간 혹(blister) 0% — 정수리에서 매끈하게 내려오다 상부 림 끝단(s -> 1)에서만 바깥으로 톡 뻗침!
      let ponyTier1Flare = 0.0;
      let ponyTier1LiftY = 0.0;
      if (style === 'ponytail' && !isFullHat) {
        const rimMask = smoothstep(0.96, 1.26, a);
        const lobe1 = Math.pow(0.5 + 0.5 * Math.cos(6.0 * az + 0.16), 1.32);
        const endFlare = Math.pow(Math.max(0, (s - 0.36) / 0.64), 1.80);
        ponyTier1Flare = (0.016 + 0.052 * lobe1) * endFlare * rimMask;
        ponyTier1LiftY = (0.006 + 0.020 * lobe1) * endFlare * rimMask;
      }

      if (theta <= thetaPivot) {
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const effRad = rad + ponyTier1Flare;
        const rawY = cosT * rad + ponyTier1LiftY;
        const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
        const headCheek = Math.exp(-Math.pow((tHead + 0.22) / 0.38, 2)) * 0.114;
        const cheekScale = isFullHat ? (0.78 + 0.22 * smoothstep(1.42, 1.72, theta)) : 1.0;
        const rhoX = sinT * effRad * (1.068 + headCheek * 0.92 * cheekScale);
        const rhoZ = sinT * effRad * (1.032 + headCheek * 0.56 * cheekScale);
        return { rhoX, rhoZ, rawY, theta };
      }

      // theta > thetaPivot (py < -0.025): 적도 최대폭 지점(기울기 0)에서 단차·귀마개 돌출 0%로 매끄럽게 이어지는 일체형 드레이프!
      const rawYP = cosP * rad;
      const tHeadP = Math.max(-1, Math.min(1, rawYP / 0.45));
      const headCheekP = Math.exp(-Math.pow((tHeadP + 0.22) / 0.38, 2)) * 0.114;
      const cheekScaleP = isFullHat ? (0.78 + 0.22 * smoothstep(1.42, 1.72, thetaPivot)) : 1.0;
      const rhoXP = sinP * rad * (1.068 + headCheekP * 0.92 * cheekScaleP);
      const rhoZP = sinP * rad * (1.032 + headCheekP * 0.56 * cheekScaleP);

      const d = theta - thetaPivot;
      const dMax = Math.max(0.14, thetaRim - thetaPivot);
      const t = Math.min(1.0, d / dMax);

      const rawY = rawYP - d * (sinP * rad * 0.92);
      const sideMask = smoothstep(1.10, 1.44, a) * (1.0 - smoothstep(1.92, 2.42, a));
      const backMask = smoothstep(1.85, 2.45, a);

      let scaleX = 1.0;
      let scaleZ = 1.0;

      if (isBobFamily) {
        // 태슬 보브컷 / 하프번 / 새싹컷: 상단 돌출 없이 턱선 옆을 포근히 감싸다 끝단이 안쪽으로 동그랗게 말리는 C컬 단발
        const cCurlX = 0.012 * Math.pow(t, 2) + 0.095 * Math.pow(Math.max(0, (t - 0.32) / 0.68), 2.0);
        const backTaperX = 0.025 * Math.pow(t, 1.8) * backMask;
        const tasselFlute = Math.cos(a * 8.0) * 0.004 * Math.pow(t, 1.6) * smoothstep(1.25, 1.65, a);
        scaleX = 1.0 - cCurlX - backTaperX + tasselFlute;
        scaleZ = 1.0 - 0.135 * Math.pow(t, 1.85) + tasselFlute * 0.6;
      } else if (style === 'wolfcut') {
        // 레이어드 허쉬컷: 뒤통수는 단차/통나무 없이 슬림하게 빠지고, 정면·후면 좌우 윤곽선에서만 가벼운 샤기 레이어드 핏 연출
        const baseTaperX = 0.112 * Math.pow(t, 1.85);
        const hushSideFlip = (0.048 * Math.pow(Math.max(0, (t - 0.45) / 0.55), 1.7) - 0.018 * Math.pow(t, 2)) * sideMask;
        const featherFlute = Math.cos(a * 5.0) * 0.0055 * Math.pow(t, 1.5) * smoothstep(1.45, 1.85, a);
        scaleX = 1.0 - baseTaperX + hushSideFlip + featherFlute;
        scaleZ = 1.0 - 0.155 * Math.pow(t, 1.80) + featherFlute * 0.5;
      } else if (style === 'ponytail') {
        // 모자 착용 시 하부 림(isFullHat)
        const flickMask = smoothstep(0.84, 1.18, a);
        const lobe = Math.pow(0.5 + 0.5 * Math.cos(8.0 * az + 0.25), 1.35);
        const outwardFlick = (0.020 + 0.052 * lobe) * Math.pow(Math.max(0, (t - 0.18) / 0.82), 1.55) * flickMask;
        scaleX = 1.0 - 0.040 * Math.pow(t, 1.50) + outwardFlick * (1.0 - 0.18 * backMask);
        scaleZ = 1.0 - 0.068 * Math.pow(t, 1.55) + outwardFlick * (0.55 + 0.45 * backMask);
      } else {
        // 물결 롱레이어드(mermaid): 어깨선을 따라 유려한 S웨이브로 흐르다 U자형 끝단에서 부드럽게 안쪽으로 감기는 여신 롱헤어
        const uTaperX = 0.118 * Math.pow(t, 1.85) * (0.65 + 0.35 * backMask);
        const sideWave = 0.024 * Math.sin(t * Math.PI * 0.88) * Math.pow(t, 0.8) * sideMask;
        const waveFlute = Math.cos(a * 6.0) * 0.0045 * Math.pow(t, 1.5) * smoothstep(1.35, 1.80, a);
        scaleX = 1.0 - uTaperX + sideWave + waveFlute;
        scaleZ = 1.0 - 0.152 * Math.pow(t, 1.80) + waveFlute * 0.5;
      }

      return {
        rhoX: rhoXP * scaleX,
        rhoZ: rhoZP * scaleZ,
        rawY,
        theta
      };
    };

    for (let iv = 0; iv <= nV; iv++) {
      const v = iv / nV;
      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const az = (u - 0.5) * Math.PI * 2;
        const { thetaRim, flute } = evalRimAndFlute(az);

        if (isSculptedDrape) {
          let rhoX, rhoZ, rawY, theta;
          if (v <= 0.78) {
            const s = v / 0.78;
            const pt = evalSculptedOuterPoint(az, s, thetaRim, flute);
            rhoX = pt.rhoX;
            rhoZ = pt.rhoZ;
            rawY = pt.rawY;
            theta = pt.theta;
          } else {
            // s=1 끝단의 실제 접선 벡터(tx, ty)를 따라 180도 둥글게 말려 들어가는 C1-연속 프레네(Frenet) 립 마감 (목깁스 가로줄 0%!)
            const p1 = evalSculptedOuterPoint(az, 1.0, thetaRim, flute);
            const p0 = evalSculptedOuterPoint(az, 0.96, thetaRim, flute);
            const dRho = 0.5 * ((p1.rhoX - p0.rhoX) + (p1.rhoZ - p0.rhoZ));
            const dY = p1.rawY - p0.rawY;
            const tLen = Math.hypot(dRho, dY) || 1;
            const tx = dRho / tLen;
            const ty = dY / tLen;
            const nx = ty;  // ty < 0 이므로 nx < 0 (두상 안쪽 방향 법선)
            const ny = -tx;
            const rLip = 0.014;
            theta = p1.theta;

            if (v <= 0.91) {
              const ur = (v - 0.78) / 0.13;
              const along = Math.sin(ur * Math.PI) * rLip;
              const inward = (1.0 - Math.cos(ur * Math.PI)) * rLip;
              const dr = tx * along + nx * inward;
              const dy = ty * along + ny * inward;
              rhoX = p1.rhoX + dr;
              rhoZ = p1.rhoZ + dr;
              rawY = p1.rawY + dy;
            } else {
              const ui = (v - 0.91) / 0.09;
              const baseRx = p1.rhoX + 2.0 * nx * rLip;
              const baseRz = p1.rhoZ + 2.0 * nx * rLip;
              const baseRy = p1.rawY + 2.0 * ny * rLip;
              rhoX = baseRx * (1.0 - ui * 0.78);
              rhoZ = baseRz * (1.0 - ui * 0.78);
              rawY = baseRy * (1.0 - ui * 0.65) + 0.04 * ui;
            }
          }

          const crownCompress = isFullHat ? (1.0 - smoothstep(0.35, 1.35, theta)) * 0.012 : 0;
          const px = Math.sin(az) * rhoX;
          const py = rawY * sy + baseCy - crownCompress;
          const pz = Math.cos(az) * rhoZ + cz;
          positions.push(px, py, pz);
          continue;
        }

        let theta, rad;
        if (v <= 0.76) {
          const s = v / 0.76;
          theta = s * thetaRim;
          const hatFluteMask = isFullHat ? smoothstep(1.42, 1.58, theta) : 1.0;
          const lockProfile = Math.sin(s * Math.PI) * smoothstep(0.18, 0.55, s) * hatFluteMask;
          rad = rOut + flute * lockProfile;
        } else if (v <= 0.90) {
          const ur = (v - 0.76) / 0.14;
          rad = rOut - (rOut - rIn) * Math.pow(ur, 2.2);
          theta = thetaRim + 0.020 * Math.sin(ur * Math.PI);
        } else {
          const ui = (v - 0.90) / 0.10;
          rad = rIn * (1 - ui * 0.85);
          theta = thetaRim * (1 - ui);
        }

        if (isFullHat) {
          const hatShrink = (1.0 - smoothstep(1.38, 1.70, theta)) * 0.048;
          rad *= (1.0 - hatShrink);
        }

        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rawY = cosT * rad;
        const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
        const headCheek = Math.exp(-Math.pow((tHead + 0.22) / 0.38, 2)) * 0.114;
        const cheekScale = isFullHat ? (0.78 + 0.22 * smoothstep(1.42, 1.72, theta)) : 1.0;
        const crownCompress = isFullHat ? (1.0 - smoothstep(0.35, 1.35, theta)) * 0.012 : 0;

        // headMesh(rotation.y = -PI/2)의 월드 좌우(X: 1.06 + 0.90*cheek) 및 앞뒤(Z: 1.022 + 0.54*cheek) 비율과 완벽 매칭!
        const px = Math.sin(az) * sinT * rad * (1.068 + headCheek * 0.92 * cheekScale);
        const py = rawY * sy + baseCy - crownCompress;
        const pz = Math.cos(az) * sinT * rad * (1.032 + headCheek * 0.56 * cheekScale) + cz;
        positions.push(px, py, pz);
      }
    }

    const stride = nU + 1;
    for (let iv = 0; iv < nV; iv++) {
      for (let iu = 0; iu < nU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    if (typeof geo.setIndex === 'function') {
      geo.setIndex(indices);
    }
    geo.computeVertexNormals();

    const norm = geo.attributes.normal;
    if (norm && norm.count >= (nV + 1) * stride) {
      for (let iu = 0; iu <= nU; iu++) {
        norm.setXYZ(iu, 0, 1, 0);
      }
      for (let iv = 1; iv < nV; iv++) {
        const i0 = iv * stride;
        const i1 = iv * stride + nU;
        const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
        const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
        const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
      }
      norm.needsUpdate = true;
    }
    return geo;
  }

  // 원기둥(소시지/통나무) 느낌 없이 두상 캡 안쪽에서부터 시작해 도톰한 아치형 단면으로 흘러내리는 3D 클레이 머리카락 가닥(Lock/Petal) 빌더
  _createSculptedHairLockGeo(opts = {}) {
    const THREE = window.THREE;
    const {
      topY = 0.11,
      botY = -0.27,
      azCenter = 1.6,
      azHalfSpan = 0.30,
      baseRadius = 0.455,
      thickness = 0.088,
      tipWidthRatio = 0.52,
      taperPow = 1.45,
      cCurlInward = 0.0,
      sWaveAmp = 0.0,
      sWaveFreq = 1.8,
      sWavePhase = 0.0,
      outFlip = 0.0,
      azSweep = 0.0,
      ridgeAmp = 0.014,
      isFullHat = false,
      nU = 18,
      nV = 20
    } = opts;

    const positions = [];
    const indices = [];
    const cz = -0.010;

    for (let iv = 0; iv <= nV; iv++) {
      const t = iv / nV; // 0 = 상단(두상 캡 내부 매립), 1 = 하단 끝단
      // 상단(t=0)과 하단 끝단(t=1)을 매끄러운 구면 캡으로 닫아 법선이 둥글게 이어지도록 처리
      const capEnv = Math.sin(Math.min(1, t / 0.12) * (Math.PI * 0.5)) *
        Math.pow(Math.max(0, 1 - Math.pow(t, taperPow)), 0.48);

      const widthScale = (1.0 - (1.0 - tipWidthRatio) * Math.pow(t, taperPow)) *
        Math.sin(Math.min(1, t / 0.08) * (Math.PI * 0.5)) *
        Math.sin(Math.min(1, (1 - t) / 0.08) * (Math.PI * 0.5) + 0.08);

      const py = topY + (botY - topY) * t;
      const tHead = Math.max(-1, Math.min(1, py / 0.45));
      const headCheek = Math.exp(-Math.pow((tHead + 0.22) / 0.38, 2)) * 0.114;
      const sx = 1.068 + headCheek * 0.86;
      const sz = 1.032 + headCheek * 0.54;

      // 상단에서 두상 곡면을 따라 자연스럽게 부풀었다가 아래로 흐르는 중심 반지름
      const headArch = Math.sin(Math.min(1, t * 1.35) * Math.PI) * 0.022;
      const cCurl = -cCurlInward * Math.pow(Math.max(0, (t - 0.45) / 0.55), 1.65);
      const sWave = sWaveAmp * Math.sin(t * Math.PI * sWaveFreq + sWavePhase) * Math.min(1, t * 2.2);
      const flip = outFlip * Math.pow(Math.max(0, (t - 0.52) / 0.48), 1.85);
      const hatPullIn = (isFullHat && py > -0.04) ? ((py + 0.04) / 0.22) * 0.042 : 0;

      const centerR = baseRadius + headArch + cCurl + sWave + flip - hatPullIn;
      const curAzCenter = azCenter + azSweep * Math.pow(t, 1.3);
      const curHalfSpan = azHalfSpan * widthScale;
      const curThick = thickness * capEnv;

      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const phi = u * Math.PI * 2; // 0..PI = 바깥쪽 둥근 볼록면, PI..2PI = 안쪽 매끈한 뒷면
        const across = Math.cos(phi); // -1..+1 (가닥 좌우 폭 방향)
        const dome = Math.sin(phi);   // +1(바깥 정점) .. -1(안쪽 면)

        const az = curAzCenter + across * curHalfSpan;
        const ridge = dome > 0 ? ridgeAmp * Math.pow(dome, 2) * capEnv : 0;
        const r = centerR + (dome >= 0 ? dome * curThick * 0.62 + ridge : dome * curThick * 0.38);

        const px = Math.sin(az) * r * sx;
        const pz = Math.cos(az) * r * sz + cz;
        positions.push(px, py, pz);
      }
    }

    const stride = nU + 1;
    for (let iv = 0; iv < nV; iv++) {
      for (let iu = 0; iu < nU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    if (typeof geo.setIndex === 'function') {
      geo.setIndex(indices);
    }
    geo.computeVertexNormals();

    const norm = geo.attributes.normal;
    if (norm && norm.count >= (nV + 1) * stride) {
      for (let iv = 1; iv < nV; iv++) {
        const i0 = iv * stride;
        const i1 = iv * stride + nU;
        const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
        const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
        const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
      }
      norm.needsUpdate = true;
    }
    return geo;
  }

  _getCachedHairShellGeometry(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v713_shingle_tiers|${style}|${isFullHat ? 1 : 0}|${band}`;
    let geo = _sharedHairShellGeoCache.get(key);
    if (!geo) {
      const isPony = style === 'ponytail';
      const nU = band === 0 ? (isPony ? 192 : 160) : (band === 1 ? 64 : 32);
      const nV = band === 0 ? (isPony ? 52 : 48) : (band === 1 ? 22 : 12);
      geo = this._createClayHairShellGeometry(style, isFullHat, nU, nV);
      markShared(geo);
      _sharedHairShellGeoCache.set(key, geo);
    }
    return geo;
  }

  // 별똥별 삐침숏컷 전용 기와식 오버행 레이어 밴드(2단·3단):
  // 윗단 롤드 립(Rolled Lip) 그늘 안쪽에서 시작해 매끈하게 흘러내리다 바깥 C컬 삐침 끝단과 180도 C1 롤드 립으로 마감되어,
  // 외부 돌기 접합선·혹(blister)이 전혀 없고 태슬 보브컷·레이어드 허쉬컷과 100% 동일한 모찌 클레이 마감을 구현!
  _createClayHairTierBandGeo(opts = {}) {
    const THREE = window.THREE;
    const {
      thetaStart = 0.94,
      thetaVal = 1.48,
      thetaPeak = 1.68,
      waveCount = 7.0,
      wavePhase = -1.05,
      rStart = 0.456,
      rBase = 0.486,
      flareVal = 0.020,
      flarePeak = 0.076,
      liftPeakY = 0.012,
      fadeInStart = 0.72,
      fadeInEnd = 0.96,
      tuckBottomIn = false,
      nU = 192,
      nV = 28
    } = opts;

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const sy = 0.96;
    const baseCy = 0.012;
    const cz = -0.010;
    const thetaPivot = 1.65;
    const sinP = Math.sin(thetaPivot);
    const cosP = Math.cos(thetaPivot);

    const evalBandOuter = (az, s) => {
      const a = Math.abs(az);
      // 정면 이마 구간에서는 1단 앞머리 캡 내부로 완전히 숨겨지고, 1단 림이 들리기 시작하기 전(fadeInEnd)에 이미 100% 볼륨으로 이어져 관자놀이 틈새 0%!
      const activeMask = smoothstep(fadeInStart, fadeInEnd, a);
      const lobe = Math.pow(0.5 + 0.5 * Math.cos(waveCount * az + wavePhase), 1.32);

      const tStart = 0.84 * (1.0 - activeMask) + thetaStart * activeMask;
      const tRimSide = thetaVal + (thetaPeak - thetaVal) * lobe;
      const tRim = 1.06 * (1.0 - activeMask) + tRimSide * activeMask;
      const theta = tStart + (tRim - tStart) * s;

      const emerge = smoothstep(0.0, 0.42, s);
      const baseRad = (rStart + (rBase - rStart) * emerge) * activeMask + 0.450 * (1.0 - activeMask);
      const endFlare = Math.pow(Math.max(0, (s - 0.28) / 0.72), 1.65) * activeMask;
      const outFlare = (flareVal + (flarePeak - flareVal) * lobe) * endFlare;
      const liftY = liftPeakY * lobe * endFlare;
      const flute = (lobe - 0.35) * 0.008 * Math.sin(s * Math.PI) * activeMask;

      if (theta <= thetaPivot) {
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const effRad = baseRad + flute + outFlare;
        const rawY = cosT * (baseRad + flute) + liftY;
        const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
        const headCheek = Math.exp(-Math.pow((tHead + 0.22) / 0.38, 2)) * 0.114;
        const rhoX = sinT * effRad * (1.068 + headCheek * 0.92);
        const rhoZ = sinT * effRad * (1.032 + headCheek * 0.56);
        return { rhoX, rhoZ, rawY };
      }

      const radAtP = baseRad + flute;
      const rawYP = cosP * radAtP;
      const tHeadP = Math.max(-1, Math.min(1, rawYP / 0.45));
      const headCheekP = Math.exp(-Math.pow((tHeadP + 0.22) / 0.38, 2)) * 0.114;
      const rhoXP = sinP * radAtP * (1.068 + headCheekP * 0.92);
      const rhoZP = sinP * radAtP * (1.032 + headCheekP * 0.56);

      const d = theta - thetaPivot;
      const dMax = Math.max(0.14, tRim - thetaPivot);
      const td = Math.min(1.0, d / dMax);
      const rawY = rawYP - d * (sinP * radAtP * 0.90) + liftY;
      const backMask = smoothstep(1.85, 2.45, a);

      const flareScale = outFlare / Math.max(0.36, sinP * radAtP);
      const valleyTuck = 0.042 * Math.pow(td, 1.45) * (1.0 - lobe * 0.75) * activeMask;
      const scaleX = 1.0 - valleyTuck + flareScale * (1.0 - 0.16 * backMask);
      const scaleZ = 1.0 - 0.055 * Math.pow(td, 1.50) * activeMask + flareScale * (0.62 + 0.38 * backMask);

      return {
        rhoX: rhoXP * scaleX,
        rhoZ: rhoZP * scaleZ,
        rawY
      };
    };

    const positions = [];
    const indices = [];
    const rLip = 0.013;

    for (let iv = 0; iv <= nV; iv++) {
      const v = iv / nV;
      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const az = (u - 0.5) * Math.PI * 2;
        let rhoX, rhoZ, rawY;

        if (v <= 0.76) {
          const pt = evalBandOuter(az, v / 0.76);
          rhoX = pt.rhoX;
          rhoZ = pt.rhoZ;
          rawY = pt.rawY;
        } else {
          const p1 = evalBandOuter(az, 1.0);
          const p0 = evalBandOuter(az, 0.95);
          const dRho = 0.5 * ((p1.rhoX - p0.rhoX) + (p1.rhoZ - p0.rhoZ));
          const dY = p1.rawY - p0.rawY;
          const tLen = Math.hypot(dRho, dY) || 1;
          const tx = dRho / tLen;
          const ty = dY / tLen;
          const nx = ty;
          const ny = -tx;

          if (v <= 0.90) {
            const ur = (v - 0.76) / 0.14;
            const along = Math.sin(ur * Math.PI) * rLip;
            const inward = (1.0 - Math.cos(ur * Math.PI)) * rLip;
            const dr = tx * along + nx * inward;
            const dy = ty * along + ny * inward;
            rhoX = p1.rhoX + dr;
            rhoZ = p1.rhoZ + dr;
            rawY = p1.rawY + dy;
          } else {
            const ui = (v - 0.90) / 0.10;
            const baseRx = p1.rhoX + 2.0 * nx * rLip;
            const baseRz = p1.rhoZ + 2.0 * nx * rLip;
            const baseRy = p1.rawY + 2.0 * ny * rLip;
            const pull = tuckBottomIn ? 0.72 : 0.18;
            rhoX = baseRx * (1.0 - ui * pull);
            rhoZ = baseRz * (1.0 - ui * pull);
            rawY = baseRy + (tuckBottomIn ? 0.035 : 0.022) * ui;
          }
        }

        positions.push(
          Math.sin(az) * rhoX,
          rawY * sy + baseCy,
          Math.cos(az) * rhoZ + cz
        );
      }
    }

    const stride = nU + 1;
    for (let iv = 0; iv < nV; iv++) {
      for (let iu = 0; iu < nU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const norm = geo.attributes.normal;
    if (norm && norm.count >= (nV + 1) * stride) {
      for (let iv = 0; iv <= nV; iv++) {
        const i0 = iv * stride;
        const i1 = i0 + nU;
        const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
        const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
        const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / nl, ny / nl, nz / nl);
        norm.setXYZ(i1, nx / nl, ny / nl, nz / nl);
      }
      norm.needsUpdate = true;
    }
    return geo;
  }

  _ensureHairPartGeos() {
    const geos = this._ensureSharedGeos();
    if (!geos.hairParts) {
      const THREE = window.THREE;
      // 별똥별 삐침숏컷 전용: 뿌리는 두상 캡 안쪽에 매끄럽게 숨고 끝단만 두상 윤곽 바깥·아래로 산뜻하게 뻗치는 납작·슬림 테이퍼드 잔머리 다발 (밑동 반경 ~0.055, z두께 비율 0.52, 바깥 돌출 ~0.085~0.102)
      const flickSegs = 16;
      const flickProfile = [
        new THREE.Vector2(0.000, -0.038),
        new THREE.Vector2(0.053, -0.022),
        new THREE.Vector2(0.055, 0.000),
        new THREE.Vector2(0.049, 0.036),
        new THREE.Vector2(0.036, 0.072),
        new THREE.Vector2(0.020, 0.102),
        new THREE.Vector2(0.007, 0.122),
        new THREE.Vector2(0.000, 0.130)
      ];
      const spGeo = new THREE.LatheGeometry(flickProfile, flickSegs);
      {
        const posAttr = spGeo.attributes.position;
        for (let pi = 0; pi < posAttr.count; pi++) {
          const vx = posAttr.getX(pi);
          const vy = posAttr.getY(pi);
          const vz = posAttr.getZ(pi);
          const tOut = Math.max(0, Math.min(1, vy / 0.130));
          // 납작한 두께 비율(z스케일 0.52) 및 끝단이 살짝 아래쪽으로 휘는 자연스러운 샤기 커브
          posAttr.setXYZ(pi, vx, vy, vz * 0.52 - 0.016 * tOut * tOut);
        }
        posAttr.needsUpdate = true;
        spGeo.computeVertexNormals();
        const nAttr = spGeo.attributes.normal;
        const ringStride = flickSegs + 1;
        const rows = flickProfile.length;
        if (nAttr && nAttr.count >= rows * ringStride) {
          for (let r = 0; r < rows; r++) {
            const i0 = r * ringStride;
            const i1 = i0 + flickSegs;
            const nx = (nAttr.getX(i0) + nAttr.getX(i1)) * 0.5;
            const ny = (nAttr.getY(i0) + nAttr.getY(i1)) * 0.5;
            const nz = (nAttr.getZ(i0) + nAttr.getZ(i1)) * 0.5;
            const nl = Math.hypot(nx, ny, nz) || 1;
            nAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
            nAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
          }
          nAttr.needsUpdate = true;
        }
      }

      const starShape = new THREE.Shape();
      for (let si = 0; si < 10; si++) {
        const sr = (si % 2 === 0) ? 0.078 : 0.036;
        const sa = (si / 10) * Math.PI * 2 + Math.PI * 0.5;
        const sxPt = Math.cos(sa) * sr;
        const syPt = Math.sin(sa) * sr;
        if (si === 0) starShape.moveTo(sxPt, syPt);
        else starShape.lineTo(sxPt, syPt);
      }
      starShape.closePath();
      const fivePointStarGeo = new THREE.ExtrudeGeometry(starShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.011,
        bevelSize: 0.009,
        bevelSegments: 3
      });
      fivePointStarGeo.center();

      geos.hairParts = {
        twinBun: new THREE.SphereGeometry(0.205, 24, 18),
        twinTie: new THREE.SphereGeometry(0.060, 16, 14),
        twinPearl: new THREE.SphereGeometry(0.048, 16, 14),
        puff: new THREE.SphereGeometry(1.0, 20, 16),
        ponyBand: new THREE.TorusGeometry(0.112, 0.044, 14, 24),
        ponyTail: new THREE.CapsuleGeometry(0.155, 0.28, 16, 22),
        dangoBun: new THREE.SphereGeometry(0.17, 22, 18),
        dangoTie: new THREE.TorusGeometry(0.098, 0.030, 12, 22),
        appleOrb: new THREE.SphereGeometry(0.085, 16, 14),
        appleBead: new THREE.SphereGeometry(0.042, 14, 14),
        braidNode: new THREE.SphereGeometry(0.105, 18, 14),
        braidBowWing: new THREE.SphereGeometry(0.052, 12, 10),
        braidBowKnot: new THREE.SphereGeometry(0.030, 10, 10),
        braidTip: new THREE.ConeGeometry(0.075, 0.15, 14),
        starSpike: new THREE.ConeGeometry(0.118, 0.30, 14),
        starSpikeRoot: spGeo,
        miniPetal: new THREE.SphereGeometry(0.036, 12, 10),
        starPin: new THREE.OctahedronGeometry(0.042, 0),
        fivePointStarPin: fivePointStarGeo
      };
    }
    return geos.hairParts;
  }

  _getCachedHairTemplate(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v713_shingle_tiers|${style}|${isFullHat ? 1 : 0}|${band}`;
    let tpl = _sharedHairMergedCache.get(key);
    if (tpl) return tpl;

    const THREE = window.THREE;
    const hp = this._ensureHairPartGeos();
    const tmpGroup = new THREE.Group();
    const hairSentinel = { isMaterial: true, uuid: '__hair_sentinel__' };

    const baseShell = new THREE.Mesh(
      this._getCachedHairShellGeometry(style, isFullHat, band),
      hairSentinel
    );
    tmpGroup.add(baseShell);

    if (style === 'twintail') {
      const tieMat = this._makeSoftMaterial('#ff8fab');
      const pearlMat = this._makeSoftMaterial('#ffffff');
      const bunY = isFullHat ? -0.02 : 0.34;
      [-1, 1].forEach((dir) => {
        const bun = new THREE.Mesh(hp.twinBun, hairSentinel);
        bun.position.set(dir * 0.46, bunY, -0.04);
        if (isFullHat) bun.scale.setScalar(0.85);
        tmpGroup.add(bun);

        const b1 = new THREE.Mesh(hp.twinTie, tieMat);
        b1.position.set(dir * 0.38, bunY - 0.05, 0.11);
        const b2 = new THREE.Mesh(hp.twinPearl, pearlMat);
        b2.position.set(dir * 0.41, bunY + 0.02, 0.12);
        tmpGroup.add(b1, b2);
      });

    } else if (style === 'fluffy') {
      const puffs = [
        [-0.41, 0.12, -0.04, 0.175], [0.41, 0.12, -0.04, 0.175],
        [-0.40, -0.13, -0.09, 0.155], [0.40, -0.13, -0.09, 0.155],
        [-0.30, 0.30, -0.14, 0.185], [0.30, 0.30, -0.14, 0.185],
        [0, 0.35, -0.22, 0.195],
        [-0.23, -0.17, -0.30, 0.160], [0, -0.19, -0.33, 0.165], [0.23, -0.17, -0.30, 0.160]
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        if (isFullHat && py > -0.05) return;
        const puff = new THREE.Mesh(hp.puff, hairSentinel);
        puff.scale.setScalar(isFullHat ? pr * 0.88 : pr);
        puff.position.set(px, isFullHat ? py - 0.03 : py, pz);
        tmpGroup.add(puff);
      });

    } else if (style === 'mediumlayer') {
      // 구름 롱웨이브펌: 양볼 옆(z = +0.02)부터 귀 뒤·목덜미·어깨 아래(y = -0.36)까지 3단으로 겹쳐 흐르는 몽글몽글 구름 컬!
      const cloudCurls = [
        // 1단 (볼 옆 ~ 귀 뒤 ~ 뒤통수 상단)
        [-0.43, 0.00, 0.02, 0.135, 0.165, 0.155],
        [0.43, 0.00, 0.02, 0.135, 0.165, 0.155],
        [-0.39, -0.01, -0.14, 0.150, 0.170, 0.160],
        [0.39, -0.01, -0.14, 0.150, 0.170, 0.160],
        [-0.22, -0.02, -0.28, 0.155, 0.170, 0.155],
        [0.22, -0.02, -0.28, 0.155, 0.170, 0.155],
        [0.00, -0.02, -0.32, 0.160, 0.170, 0.155],
        // 2단 (턱선 옆 ~ 목선 중단 볼륨)
        [-0.44, -0.16, -0.02, 0.140, 0.160, 0.150],
        [0.44, -0.16, -0.02, 0.140, 0.160, 0.150],
        [-0.37, -0.17, -0.18, 0.150, 0.165, 0.155],
        [0.37, -0.17, -0.18, 0.150, 0.165, 0.155],
        [-0.20, -0.18, -0.30, 0.155, 0.165, 0.155],
        [0.20, -0.18, -0.30, 0.155, 0.165, 0.155],
        [0.00, -0.19, -0.34, 0.160, 0.165, 0.155],
        // 3단 (어깨선 하단 구름 라운드 컬)
        [-0.41, -0.30, -0.06, 0.130, 0.145, 0.140],
        [0.41, -0.30, -0.06, 0.130, 0.145, 0.140],
        [-0.33, -0.33, -0.20, 0.140, 0.150, 0.145],
        [0.33, -0.33, -0.20, 0.140, 0.150, 0.145],
        [-0.17, -0.35, -0.31, 0.145, 0.150, 0.145],
        [0.17, -0.35, -0.31, 0.145, 0.150, 0.145],
        [0.00, -0.36, -0.34, 0.150, 0.155, 0.145]
      ];
      cloudCurls.forEach(([px, py, pz, sx, sy, sz]) => {
        const isUpper = py > -0.03;
        const hatScale = (isFullHat && isUpper) ? 0.84 : 1.0;
        const adjY = (isFullHat && isUpper) ? py - 0.04 : py;
        const adjX = (isFullHat && isUpper) ? px * 0.94 : px;
        const adjZ = (isFullHat && isUpper) ? pz * 0.94 : pz;
        const puff = new THREE.Mesh(hp.puff, hairSentinel);
        puff.scale.set(sx * hatScale, sy * hatScale, sz * hatScale);
        puff.position.set(adjX, adjY, adjZ);
        tmpGroup.add(puff);
      });

    } else if (style === 'ponytail') {
      // 별똥별 삐침숏컷 (v712 — 3단 기와식 오버행 롤드-립 모찌 클레이 레이어드 삐침숏컷!):
      // 1단 상부 쉘의 롤드 립 그늘 아래에서 2단(중부 귀 위·뒤통수)·3단(하부 볼·네이프) 연속 클레이 쉘이 차례로 겹쳐 내려오며 바깥 C컬로 톡톡 뻗쳐,
      // 인위적인 혹·아가미 돌기·칼날 주름이 0%이고 기존 물섬 기본 헤어들과 100% 동일한 모찌 클레이 결을 유지!
      const tierNU = band === 0 ? 192 : (band === 1 ? 64 : 32);
      const tierNV = band === 0 ? 28 : (band === 1 ? 14 : 10);

      if (!isFullHat) {
        // 2단 중부 레이어 (1단 림 안쪽 theta=0.92에서 시작 -> theta=1.48~1.68에서 7개 엇갈림 삐침!)
        const tier2Geo = this._createClayHairTierBandGeo({
          thetaStart: 0.92,
          thetaVal: 1.48,
          thetaPeak: 1.68,
          waveCount: 7.0,
          wavePhase: -1.05,
          rStart: 0.456,
          rBase: 0.486,
          flareVal: 0.018,
          flarePeak: 0.070,
          liftPeakY: 0.014,
          fadeInStart: 0.72,
          fadeInEnd: 0.95,
          tuckBottomIn: false,
          nU: tierNU,
          nV: tierNV
        });
        tmpGroup.add(new THREE.Mesh(tier2Geo, hairSentinel));

        // 3단 하부 볼·목덜미 레이어 (2단 림 안쪽 theta=1.26에서 시작 -> theta=1.78~1.98에서 8개 경쾌한 바깥 C컬 삐침!)
        const tier3Geo = this._createClayHairTierBandGeo({
          thetaStart: 1.26,
          thetaVal: 1.78,
          thetaPeak: 1.98,
          waveCount: 8.0,
          wavePhase: 0.28,
          rStart: 0.460,
          rBase: 0.486,
          flareVal: 0.020,
          flarePeak: 0.080,
          liftPeakY: 0.010,
          fadeInStart: 0.70,
          fadeInEnd: 0.93,
          tuckBottomIn: true,
          nU: tierNU,
          nV: tierNV
        });
        tmpGroup.add(new THREE.Mesh(tier3Geo, hairSentinel));

        const evalShellPt = (theta, az, rad = 0.488) => {
          const sinT = Math.sin(theta);
          const cosT = Math.cos(theta);
          const rawY = cosT * rad;
          const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
          const headCheek = Math.exp(-Math.pow((tHead + 0.22) / 0.38, 2)) * 0.114;
          return [
            Math.sin(az) * sinT * rad * (1.068 + headCheek * 0.92),
            rawY * 0.96 + 0.012,
            Math.cos(az) * sinT * rad * (1.032 + headCheek * 0.56) - 0.010
          ];
        };

        const goldPinMat = this._makeSoftMaterial('#ffd166', { roughness: 0.24 });
        const mintPinMat = this._makeSoftMaterial('#5ce1e6', { roughness: 0.24 });
        const tmpDir = new THREE.Vector3();

        const placeSurfaceStarPin = (theta, az, mat, scXY, scZ, rotZ) => {
          const pt = evalShellPt(theta, az, 0.488);
          tmpDir.set(Math.sin(theta) * Math.sin(az), Math.cos(theta), Math.sin(theta) * Math.cos(az)).normalize();
          const pin = new THREE.Mesh(hp.fivePointStarPin, mat);
          pin.position.set(
            pt[0] + tmpDir.x * 0.014,
            pt[1] + tmpDir.y * 0.014,
            pt[2] + tmpDir.z * 0.014
          );
          pin.lookAt(
            pin.position.x + tmpDir.x,
            pin.position.y + tmpDir.y,
            pin.position.z + tmpDir.z
          );
          pin.rotateZ(rotZ);
          pin.scale.set(scXY, scXY, scZ);
          tmpGroup.add(pin);
        };

        placeSurfaceStarPin(0.95, 0.56, goldPinMat, 0.88, 0.86, -0.16);
        placeSurfaceStarPin(1.10, 0.70, mintPinMat, 0.62, 0.82, 0.34);
      }

    } else if (style === 'dango') {
      // 복슬 푸들펌: 두상 전체를 동글동글 풍성하게 감싸는 양털/푸들 구름 컬 26개 + 좌측 관자놀이 미니 데이지 꽃핀
      const poodleCurls = [
        // 1) 상단·관자놀이 크라운 링 (9개)
        [0.00, 0.43, 0.16, 0.172],
        [-0.22, 0.39, 0.21, 0.164],
        [0.22, 0.39, 0.21, 0.164],
        [-0.39, 0.30, 0.06, 0.170],
        [0.39, 0.30, 0.06, 0.170],
        [0.00, 0.44, -0.10, 0.184],
        [-0.27, 0.36, -0.20, 0.174],
        [0.27, 0.36, -0.20, 0.174],
        [0.00, 0.33, -0.31, 0.178],
        // 2) 중간 양옆·뒤통수 볼륨 링 (9개)
        [-0.44, 0.13, 0.11, 0.158],
        [0.44, 0.13, 0.11, 0.158],
        [-0.47, 0.08, -0.05, 0.178],
        [0.47, 0.08, -0.05, 0.178],
        [-0.42, 0.06, -0.22, 0.172],
        [0.42, 0.06, -0.22, 0.172],
        [-0.24, 0.09, -0.35, 0.174],
        [0.24, 0.09, -0.35, 0.174],
        [0.00, 0.11, -0.38, 0.180],
        // 3) 하단 양볼 옆·목덜미 컬 링 (8개)
        [-0.43, -0.15, 0.05, 0.148],
        [0.43, -0.15, 0.05, 0.148],
        [-0.44, -0.18, -0.12, 0.158],
        [0.44, -0.18, -0.12, 0.158],
        [-0.34, -0.21, -0.26, 0.156],
        [0.34, -0.21, -0.26, 0.156],
        [-0.16, -0.23, -0.34, 0.158],
        [0.16, -0.23, -0.34, 0.158]
      ];
      poodleCurls.forEach(([px, py, pz, pr]) => {
        if (isFullHat && py > 0.20) return;
        const isMidUpper = isFullHat && py > 0.05;
        const curl = new THREE.Mesh(hp.puff, hairSentinel);
        const s = isMidUpper ? pr * 0.84 : pr;
        curl.scale.set(s, s * 0.96, s);
        curl.position.set(
          isMidUpper ? px * 0.93 : px,
          isMidUpper ? py - 0.05 : py,
          isMidUpper ? pz * 0.94 : pz
        );
        tmpGroup.add(curl);
      });

      if (!isFullHat) {
        const coreMat = this._makeSoftMaterial('#ffd166', { roughness: 0.30 });
        const petalMat = this._makeSoftMaterial('#fffdf7', { roughness: 0.28 });
        const daisyGrp = new THREE.Group();
        daisyGrp.position.set(-0.30, 0.22, 0.36);
        daisyGrp.lookAt(-0.60, 0.44, 0.72);
        const core = new THREE.Mesh(hp.miniPetal, coreMat);
        core.scale.set(1.05, 1.05, 0.72);
        core.position.set(0, 0, 0.022);
        daisyGrp.add(core);
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
          const petal = new THREE.Mesh(hp.miniPetal, petalMat);
          petal.scale.set(1.04, 1.26, 0.56);
          petal.position.set(Math.cos(ang) * 0.045, Math.sin(ang) * 0.045, 0.014);
          petal.rotation.z = ang - Math.PI * 0.5;
          daisyGrp.add(petal);
        }
        tmpGroup.add(daisyGrp);
      }

    } else if (style === 'apple' && !isFullHat) {
      const applePuff = new THREE.Mesh(hp.appleOrb, hairSentinel);
      applePuff.position.set(0, 0.56, 0.02);
      applePuff.scale.set(1.06, 1.20, 0.96);
      const beadPink = new THREE.Mesh(hp.appleBead, this._makeSoftMaterial('#ff6b8b'));
      beadPink.position.set(-0.034, 0.49, 0.065);
      const beadMint = new THREE.Mesh(hp.appleBead, this._makeSoftMaterial('#80ed99'));
      beadMint.position.set(0.034, 0.49, 0.065);
      tmpGroup.add(applePuff, beadMint, beadPink);

    } else if (style === 'mermaid') {
      // 양갈래 땋은머리: 양쪽 귀 뒤·볼 옆에서 시작해 어깨 앞쪽으로 내려오는 좌우 대칭 5단 교차(지그재그 하트/V자 결) 땋은머리 + 버터옐로우 미니 리본 + 붓끝 태슬
      const bowWingMat = this._makeSoftMaterial('#ffd166');
      const bowKnotMat = this._makeSoftMaterial('#ffffff');
      [-1, 1].forEach((dir) => {
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          const bx = dir * (0.41 + t * 0.04);
          const by = -0.05 - t * 0.31;
          const bz = -0.04 + t * 0.08;
          const scaleFactor = 1.0 - t * 0.14;

          [-1, 1].forEach((side) => {
            const node = new THREE.Mesh(hp.braidNode, hairSentinel);
            node.position.set(
              bx + side * 0.024 * scaleFactor,
              by - (side === 1 ? 0.014 : 0),
              bz + side * 0.012
            );
            node.scale.set(1.05 * scaleFactor, 0.78 * scaleFactor, 0.88 * scaleFactor);
            node.rotation.set(0.12, -dir * side * 0.18, dir * side * 0.38);
            tmpGroup.add(node);
          });
        }

        const endX = dir * 0.45;
        const endY = -0.36;
        const endZ = 0.04;

        [-1, 1].forEach((wDir) => {
          const wing = new THREE.Mesh(hp.braidBowWing, bowWingMat);
          wing.scale.set(1.15, 0.76, 0.55);
          wing.position.set(endX + wDir * 0.046, endY, endZ + 0.055);
          wing.rotation.z = -wDir * 0.18;
          tmpGroup.add(wing);
        });

        const knot = new THREE.Mesh(hp.braidBowKnot, bowKnotMat);
        knot.position.set(endX, endY, endZ + 0.072);
        tmpGroup.add(knot);

        const tip = new THREE.Mesh(hp.braidTip, hairSentinel);
        tip.position.set(endX + dir * 0.01, endY - 0.075, endZ);
        tip.rotation.set(Math.PI, 0, -dir * 0.12);
        tmpGroup.add(tip);
      });
    }

    const entries = window.Game.BatchUtils
      ? window.Game.BatchUtils.extractGroupTemplate(tmpGroup)
      : [{ geo: baseShell.geometry, mat: hairSentinel }];

    let hairGeo = baseShell.geometry;
    const accents = [];
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].mat === hairSentinel) {
        hairGeo = entries[i].geo;
      } else {
        accents.push(entries[i]);
      }
    }
    if (hairGeo) markShared(hairGeo);
    _markSharedEntries(accents);
    tpl = { hairGeo, accents };
    _sharedHairMergedCache.set(key, tpl);
    return tpl;
  }

  // 일체형 매트 클레이 헤어 캡 + 12종 스타일별 몽글몽글 입체 볼륨 (단일 병합 지오메트리 캐시로 500인 드로우콜 극소화!)
  _buildHairStyle() {
    const THREE = window.THREE;
    this._clearGroup(this.hairGroup);

    const style = this.config.hairStyle || 'bob';
    const isFullHat = FULL_CROWN_HATS.includes(this._getEffectiveHeadgear());
    const lodBand = this._crowdLODTier === 0 ? 0 : (this._crowdLODTier === 1 ? 1 : 2);
    const tpl = this._getCachedHairTemplate(style, isFullHat, lodBand);

    const baseShell = new THREE.Mesh(tpl.hairGeo, this.hairMat);
    baseShell.castShadow = Boolean(this._shadowCastAllowed && this._crowdLODTier === 0);
    this._hairBaseShell = baseShell;
    this.hairGroup.add(baseShell);

    for (let i = 0; i < tpl.accents.length; i++) {
      this.hairGroup.add(new THREE.Mesh(tpl.accents[i].geo, tpl.accents[i].mat));
    }
  }

  _bakeOutfitTexture() {
    const THREE = window.THREE;
    const outfitKey = this.config.outfit || 'marine';
    const cacheKey = `v753_outfit|${outfitKey}`;
    let tex = _sharedOutfitTexCache.get(cacheKey);
    if (!tex) {
      tex = window.Game.createBakedTexture(1024, 1024, (ctx) => {
        ctx.save();
        ctx.scale(2, 2);
        this._renderOutfitToCtx(ctx, 512, 512);
        ctx.restore();
      }, { anisotropy: 8 });
      markShared(tex);
      _sharedOutfitTexCache.set(cacheKey, tex);
    }
    let mat = _sharedTorsoMatCache.get(cacheKey);
    if (!mat) {
      const isOpalOutfit = outfitKey === 'auroradress' || outfitKey === 'starmermaid';
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: isOpalOutfit ? 0.08 : 0.055,
        roughness: isOpalOutfit ? 0.34 : 0.48,
        metalness: isOpalOutfit ? 0.06 : 0.0
      });
      if (isOpalOutfit && typeof window.Game.applyOpalIridescentShader === 'function') {
        window.Game.applyOpalIridescentShader(mat, window.Game._opalTimeUniform, {
          opalStrength: outfitKey === 'auroradress' ? 0.40 : 0.34,
          shadowFloor: 0.65
        });
      } else {
        window.Game.applyPastelRimShader(mat, { rimColor: '#f0fbff', rimStrength: 0.23, shadowLift: 0.48 });
      }
      markShared(mat);
      _sharedTorsoMatCache.set(cacheKey, mat);
    }
    this.outfitTexture = tex;
    this.torsoMat = mat;
    if (this.torsoMesh && this.torsoMesh.material !== mat) {
      this.torsoMesh.material = mat;
    }
  }

  _renderExtraOutfit(ctx, w, h, id) {
    if (id === 'rashguard') {
      ctx.fillStyle = '#33598a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#6ce3d1';
      ctx.fillRect(0, h * 0.30, w, 46);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h * 0.30 + 46, w, 12);
      ctx.fillStyle = '#ffda75';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.62, 26, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }
    if (id === 'sharkhood') {
      ctx.fillStyle = '#7ec9f7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f7fcff';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.62, 70, 120, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - 60 + i * 24, h * 0.30);
        ctx.lineTo(w * 0.5 - 48 + i * 24, h * 0.36);
        ctx.lineTo(w * 0.5 - 36 + i * 24, h * 0.30);
        ctx.fill();
      }
      return true;
    }
    if (id === 'overalls') {
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffdc6b';
      ctx.fillRect(0, h * 0.42, w, h * 0.58);
      ctx.fillRect(w * 0.5 - 70, h * 0.30, 140, h * 0.14);
      ctx.fillStyle = '#f2be42';
      ctx.fillRect(w * 0.5 - 30, h * 0.50, 60, 44);
      ctx.fillStyle = '#f7fafd';
      [w * 0.5 - 52, w * 0.5 + 52].forEach(bx => {
        ctx.beginPath();
        ctx.arc(bx, h * 0.34, 9, 0, Math.PI * 2);
        ctx.fill();
      });
      return true;
    }
    if (id === 'auroradress') {
      // 밤바다 오로라(민트-바이올렛-핑크) 3색 물결 그라데이션 + 별가루 & 골드 웨이스트 라인
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#72efdd');
      g.addColorStop(0.28, '#90e0ef');
      g.addColorStop(0.58, '#b8a2ff');
      g.addColorStop(0.84, '#ffafcc');
      g.addColorStop(1, '#ffe5f1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 부드러운 오로라 리본 커튼
      const ribbonCols = ['rgba(255,255,255,0.45)', 'rgba(180,252,255,0.42)', 'rgba(255,214,238,0.45)'];
      for (let r = 0; r < 3; r++) {
        ctx.strokeStyle = ribbonCols[r];
        ctx.lineWidth = 10;
        ctx.beginPath();
        const baseY = h * (0.28 + r * 0.16);
        for (let x = 0; x <= w; x += 18) {
          const yy = baseY + Math.sin(x / 36 + r * 1.3) * 16;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // 은하수 별가루 도트 & 십자 별빛 패턴
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 89 + 37) % (w - 40)) + 20;
        const sy = ((i * 67 + 43) % (h - 60)) + 30;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 253, 240, 0.92)' : 'rgba(255, 224, 248, 0.88)';
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - 9);
          ctx.lineTo(sx + 3, sy - 3);
          ctx.lineTo(sx + 9, sy);
          ctx.lineTo(sx + 3, sy + 3);
          ctx.lineTo(sx, sy + 9);
          ctx.lineTo(sx - 3, sy + 3);
          ctx.lineTo(sx - 9, sy);
          ctx.lineTo(sx - 3, sy - 3);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 골드 별빛 허리선
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(0, h * 0.66, w, 10);
      return true;
    }
    if (id === 'frogsuit') {
      // 산뜻한 민트그린 우비 광택 베이스 + 골드 파이핑 + 연잎 물결 스캘럽 단 + 금빛 개구리 발바닥 포인트
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#7ae582');
      g.addColorStop(0.55, '#5cd673');
      g.addColorStop(1, '#43b85f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 동그란 연잎 크림 배 + 골드 테두리
      ctx.fillStyle = '#f3fde9';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.57, 78, 122, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 5;
      ctx.stroke();
      // 우비 앞 여밈 골드 파이핑 & 물방울 포인트
      ctx.strokeStyle = '#ffe169';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.22);
      ctx.lineTo(w * 0.5, h * 0.78);
      ctx.stroke();
      // 금빛 개구리 발바닥/왕관 브로치 디테일
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.55, 21, 0, Math.PI * 2);
      ctx.fill();
      [-17, 0, 17].forEach((ox, idx) => {
        ctx.beginPath();
        ctx.arc(w * 0.5 + ox, h * 0.47 - (idx === 1 ? 6 : 0), 7.5, 0, Math.PI * 2);
        ctx.fill();
      });
      // 반짝이는 빗방울 하이라이트 & 하단 연잎 물결 스캘럽 단
      ctx.fillStyle = '#d8f9ff';
      [[w * 0.24, h * 0.42], [w * 0.76, h * 0.42], [w * 0.28, h * 0.65], [w * 0.72, h * 0.65]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#9ef0a2';
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.arc(x, h * 0.80, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    if (id === 'ducksuit') {
      ctx.fillStyle = '#ffe45e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 72, 115, 0, 0, Math.PI * 2);
      ctx.fill();
      // 귀여운 하얀 물결 카라와 주황 리본
      ctx.fillStyle = '#ffffff';
      for (let x = 20; x < w; x += 36) {
        ctx.beginPath();
        ctx.arc(x, h * 0.28, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 18, h * 0.35, 16, 10, -0.2, 0, Math.PI * 2);
      ctx.ellipse(w * 0.5 + 18, h * 0.35, 16, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }
    if (id === 'penguin') {
      // 🦌 루돌프 털실내복: 따뜻한 시나몬 카라멜 브라운 바탕 + 포근한 우유 크림빛 둥근 배 패치 + 정중앙 세로 봉제선 디테일
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, '#c47740');
      g.addColorStop(0.5, '#b86b35');
      g.addColorStop(1.0, '#9e5624');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 앞가슴~배 중앙 큼직하고 둥근 크림 화이트 배 패치 (레퍼런스 1·2번 스타일)
      ctx.fillStyle = '#fff9ef';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 82, 128, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(184, 107, 53, 0.28)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // 레퍼런스 1번처럼 배 정중앙의 은은한 세로 봉제선 디테일
      ctx.strokeStyle = 'rgba(210, 190, 165, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.32);
      ctx.lineTo(w * 0.5, h * 0.86);
      ctx.stroke();

      // 목 아래 빨간 루돌프 목걸이 라인
      ctx.fillStyle = '#d62828';
      ctx.fillRect(w * 0.5 - 70, h * 0.24, 140, 16);
      return true;
    }
    if (id === 'sealsuit') {
      // [v512] 밤하늘 별빛 마법사 로브: 딥 미드나잇 네이비 → 로열 인디고 → 신비 보라 그라데이션 + 황금 금실 트리밍 + 별자리 문양
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, '#11193b');
      g.addColorStop(0.55, '#1f2f6b');
      g.addColorStop(1.0, '#2c2668');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 중앙 앞여밈 황금 금실 세로 트리밍 2줄
      ctx.fillStyle = '#ffd875';
      ctx.fillRect(w * 0.5 - 16, h * 0.14, 5, h * 0.72);
      ctx.fillRect(w * 0.5 + 11, h * 0.14, 5, h * 0.72);

      // 다이아몬드 별자리 문양
      ctx.strokeStyle = 'rgba(255, 216, 117, 0.78)';
      ctx.lineWidth = 2.5;
      for (let y = h * 0.28; y < h * 0.76; y += 54) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y - 10);
        ctx.lineTo(w * 0.5 + 7, y);
        ctx.lineTo(w * 0.5, y + 10);
        ctx.lineTo(w * 0.5 - 7, y);
        ctx.closePath();
        ctx.stroke();
      }

      // 하단 황금 아치 자수 보더
      ctx.strokeStyle = '#ffd875';
      ctx.lineWidth = 4;
      for (let x = 20; x < w; x += 40) {
        ctx.beginPath();
        ctx.arc(x, h * 0.84, 16, Math.PI, 0);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd875';
      ctx.fillRect(0, h * 0.86, w, 6);

      // 미세한 금빛 별 점들
      ctx.fillStyle = 'rgba(255, 232, 160, 0.85)';
      for (let i = 0; i < 28; i++) {
        const sx = (i * 73 + 29) % w;
        const sy = h * 0.14 + ((i * 47 + 13) % Math.floor(h * 0.68));
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3 === 0) ? 3.2 : 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    if (id === 'starmermaid') {
      // [v512] 로열 진주 백조 드레스: 진주 아이보리 → 블러시 로즈 크림 → 소프트 라벤더 진주 그라데이션 + 황금 코르셋 V라인 & 깃털 금실 자수
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, '#fffdf9');
      g.addColorStop(0.54, '#fff0f5');
      g.addColorStop(1.0, '#f4ecff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 황금 코르셋 V라인 레이싱
      ctx.strokeStyle = '#e8bf6a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 46, h * 0.24);
      ctx.lineTo(w * 0.5, h * 0.58);
      ctx.lineTo(w * 0.5 + 46, h * 0.24);
      ctx.stroke();
      ctx.lineWidth = 2.2;
      for (let r = 0; r < 4; r++) {
        const ry = h * (0.30 + r * 0.065);
        const hw = 26 - r * 5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - hw, ry);
        ctx.lineTo(w * 0.5 + hw, ry + 12);
        ctx.moveTo(w * 0.5 + hw, ry);
        ctx.lineTo(w * 0.5 - hw, ry + 12);
        ctx.stroke();
      }

      // 진주 도트 목선
      ctx.fillStyle = '#fffdf9';
      ctx.strokeStyle = 'rgba(232, 191, 106, 0.55)';
      ctx.lineWidth = 1.5;
      for (let i = -4; i <= 4; i++) {
        const px = w * 0.5 + i * 16;
        const py = h * 0.22 + (4 - Math.abs(i)) * 3;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 백조 깃털 곡선 금실 자수
      ctx.strokeStyle = 'rgba(236, 198, 120, 0.65)';
      ctx.lineWidth = 2.5;
      for (let x = 26; x < w; x += 52) {
        ctx.beginPath();
        ctx.arc(x, h * 0.72, 22, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 26, h * 0.82, 22, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
      return true;
    }
    return false;
  }

  _renderOutfitToCtx(ctx, w, h) {
    const id = this.config.outfit;

    ctx.clearRect(0, 0, w, h);
    if (this._renderExtraOutfit(ctx, w, h, id)) return;

    if (id === 'marine') {
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#5cb8f0';
      for (let y = 0; y < h; y += 44) {
        ctx.fillRect(0, y, w, 22);
      }
      ctx.fillStyle = '#ff7a85';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.34, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 20, h * 0.34, 18, 11, -0.2, 0, Math.PI * 2);
      ctx.ellipse(w * 0.5 + 20, h * 0.34, 18, 11, 0.2, 0, Math.PI * 2);
      ctx.fill();

    } else if (id === 'cherry') {
      ctx.fillStyle = '#fce8ef';
      ctx.fillRect(0, 0, w, h);
      for (let y = 70; y < h - 60; y += 90) {
        for (let x = 50; x < w; x += 95) {
          const ox = x + ((y / 90) % 2) * 40;
          ctx.strokeStyle = '#68c493';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ox - 8, y);
          ctx.lineTo(ox, y - 16);
          ctx.lineTo(ox + 9, y);
          ctx.stroke();

          ctx.fillStyle = '#ff6b8b';
          ctx.beginPath();
          ctx.arc(ox - 8, y + 3, 9, 0, Math.PI * 2);
          ctx.arc(ox + 9, y + 3, 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    } else if (id === 'diver') {
      ctx.fillStyle = '#375070';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffda75';
      ctx.fillRect(w * 0.34, 0, w * 0.32, h);
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(w * 0.49, 40, w * 0.02, h * 0.55);

    } else if (id === 'sailor') {
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3b6cc4';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = '#ff707a';
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h * 0.25);
      ctx.lineTo(w * 0.55, h * 0.25);
      ctx.lineTo(w * 0.50, h * 0.52);
      ctx.closePath();
      ctx.fill();

    } else if (id === 'aloha') {
      // [v512] 밀크티 곰돌이 가디건: 크림 니트 이너 + 카라멜 브라운 오픈 가디건 + V넥 리브 + 나무 단추 3개 + 왼쪽 가슴 곰돌이 패치
      ctx.fillStyle = '#c88d55';
      ctx.fillRect(0, 0, w, h);
      // 중앙 크림 니트 이너
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 56, 0);
      ctx.lineTo(w * 0.5 + 56, 0);
      ctx.lineTo(w * 0.5 + 22, h * 0.56);
      ctx.lineTo(w * 0.5 + 22, h);
      ctx.lineTo(w * 0.5 - 22, h);
      ctx.lineTo(w * 0.5 - 22, h * 0.56);
      ctx.closePath();
      ctx.fill();
      // V넥 리브 테두리
      ctx.strokeStyle = '#ad733c';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 56, 0);
      ctx.lineTo(w * 0.5 - 22, h * 0.56);
      ctx.lineTo(w * 0.5 - 22, h);
      ctx.moveTo(w * 0.5 + 56, 0);
      ctx.lineTo(w * 0.5 + 22, h * 0.56);
      ctx.lineTo(w * 0.5 + 22, h);
      ctx.stroke();
      // 나무 단추 3개
      ctx.fillStyle = '#6f4518';
      [0.52, 0.65, 0.78].forEach(ry => {
        ctx.beginPath();
        ctx.arc(w * 0.5 - 12, h * ry, 7, 0, Math.PI * 2);
        ctx.fill();
      });
      // 왼쪽 가슴 작은 곰돌이 얼굴 자수 패치
      const bx = w * 0.5 + 52, by = h * 0.42;
      ctx.fillStyle = '#8b572a';
      ctx.beginPath();
      ctx.arc(bx - 12, by - 12, 7, 0, Math.PI * 2);
      ctx.arc(bx + 12, by - 12, 7, 0, Math.PI * 2);
      ctx.arc(bx, by, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5e4';
      ctx.beginPath();
      ctx.ellipse(bx, by + 4, 8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2412';
      ctx.beginPath();
      ctx.arc(bx - 5, by - 3, 2.2, 0, Math.PI * 2);
      ctx.arc(bx + 5, by - 3, 2.2, 0, Math.PI * 2);
      ctx.arc(bx, by + 2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // 하단 니트 골지 시보리 라인
      ctx.fillStyle = '#ad733c';
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.strokeStyle = 'rgba(255, 245, 228, 0.35)';
      ctx.lineWidth = 3;
      for (let x = 12; x < w; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.86);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

    } else if (id === 'melon') {
      // [v512] 스카이 데님 셔츠자켓: 중앙 화이트 크루넥 티 + 좌우 워싱 스카이 데님 자켓 패널 + 스티치 + 플랩 포켓 + 딥네이비 벨트
      const dg = ctx.createLinearGradient(0, 0, 0, h);
      dg.addColorStop(0.0, '#6fa8dc');
      dg.addColorStop(0.65, '#5f99cf');
      dg.addColorStop(1.0, '#558fc4');
      ctx.fillStyle = dg;
      ctx.fillRect(0, 0, w, h);
      // 중앙 화이트 크루넥 티셔츠
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w * 0.5 - 38, 0, 76, h * 0.86);
      // 밝은 데님 스티치 점선
      ctx.save();
      ctx.strokeStyle = 'rgba(225, 242, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 44, 0);
      ctx.lineTo(w * 0.5 - 44, h * 0.85);
      ctx.moveTo(w * 0.5 + 44, 0);
      ctx.lineTo(w * 0.5 + 44, h * 0.85);
      ctx.stroke();
      ctx.restore();
      // 좌우 가슴 플랩 포켓 + 은색 메탈 단추
      [-1, 1].forEach(dir => {
        const px = w * 0.5 + dir * 74;
        const py = h * 0.34;
        ctx.fillStyle = '#5b95cc';
        ctx.fillRect(px - 22, py, 44, 38);
        ctx.strokeStyle = 'rgba(225, 242, 255, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px - 22, py, 44, 38);
        ctx.beginPath();
        ctx.moveTo(px - 22, py + 14);
        ctx.lineTo(px, py + 22);
        ctx.lineTo(px + 22, py + 14);
        ctx.stroke();
        ctx.fillStyle = '#e2ecf5';
        ctx.beginPath();
        ctx.arc(px, py + 14, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      // 하단 딥네이비 벨트 라인
      ctx.fillStyle = '#2f4562';
      ctx.fillRect(0, h * 0.84, w, h * 0.16);
      ctx.fillStyle = '#dce7f2';
      ctx.fillRect(w * 0.5 - 16, h * 0.86, 32, h * 0.10);

    } else if (id === 'jellysuit') {
      // 구름소다 프릴복: 청량한 밀크소다 하늘색 그라데이션 바탕 + 몽글몽글 흰 뭉게구름 일러스트 + 버터옐로우 별사탕/보석 포인트 + 화이트 레이스
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#e0f7ff');
      grad.addColorStop(0.52, '#a8e6ff');
      grad.addColorStop(1, '#72ddf7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 가슴·배 중앙 포근한 하얀 뭉게구름 일러스트
      ctx.fillStyle = '#ffffff';
      const drawCloud = (cx, cy, s) => {
        ctx.beginPath();
        ctx.arc(cx, cy - 10 * s, 22 * s, 0, Math.PI * 2);
        ctx.arc(cx - 22 * s, cy + 2 * s, 17 * s, 0, Math.PI * 2);
        ctx.arc(cx + 22 * s, cy + 2 * s, 17 * s, 0, Math.PI * 2);
        ctx.arc(cx, cy + 6 * s, 20 * s, 0, Math.PI * 2);
        ctx.fill();
      };
      drawCloud(w * 0.5, h * 0.50, 1.25);
      drawCloud(w * 0.22, h * 0.42, 0.72);
      drawCloud(w * 0.78, h * 0.42, 0.72);

      // 반짝이는 버터옐로우 별사탕/보석 포인트
      ctx.fillStyle = '#ffe066';
      [[w * 0.36, h * 0.36, 6.5], [w * 0.64, h * 0.36, 6.5], [w * 0.50, h * 0.66, 7.5], [w * 0.30, h * 0.62, 5.5], [w * 0.70, h * 0.62, 5.5]].forEach(([sx, sy, sr]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      });

      // 하단 화이트 물결 레이스 라인
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.arc(x, h * 0.82, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _buildOutfitExtras() {
    const THREE = window.THREE;
    this._clearGroup(this.outfitExtraGroup);
    this.outfitSparkleRig = null;

    const outfitId = this.config.outfit || 'marine';
    const hasBackMount = BACK_MOUNT_FLOATIES.includes(this.config.floatie);
    const cacheKey = `${outfitId}|${hasBackMount ? 1 : 0}`;
    let entries = _sharedOutfitExtraTemplateCache.get(cacheKey);
    if (!entries) {
      const tmp = new THREE.Group();
      const makeOpalMat = (colorHex, opts = {}) => {
        const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.78) : colorHex;
        const col = new THREE.Color(softHex);
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col.clone(),
          emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0.08,
          roughness: opts.roughness !== undefined ? opts.roughness : 0.24,
          metalness: opts.metalness !== undefined ? opts.metalness : 0.08,
          transparent: Boolean(opts.transparent),
          opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
          side: opts.side || (opts.transparent ? THREE.DoubleSide : THREE.FrontSide),
          depthWrite: !opts.transparent
        });
        if (typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(mat, window.Game._opalTimeUniform, {
            opalStrength: opts.opalStrength !== undefined ? opts.opalStrength : 0.36,
            shadowFloor: opts.shadowFloor !== undefined ? opts.shadowFloor : 0.68
          });
        }
        return mat;
      };
      if (outfitId === 'cherry') {
        const frillMat = this._makeSoftMaterial('#ff8fab');
        const frillGeo = new THREE.CylinderGeometry(0.33, 0.45, 0.17, 24);
        const frill = new THREE.Mesh(frillGeo, frillMat);
        frill.position.y = -0.12;
        tmp.add(frill);
      } else if (outfitId === 'aloha') {
        // [v512] 밀크티 곰돌이 가디건: 크림 라운드 넥 + 카라멜 오픈 라펠 2개 + 나무 단추 3개 + 입체 미니 곰돌이 브로치 + 시보리 벨트 & 주머니
        const creamMat = this._makeSoftMaterial('#fff5e4');
        const caramelMat = this._makeSoftMaterial('#c88d55');
        const ribMat = this._makeSoftMaterial('#ad733c');
        const woodBtnMat = this._makeSoftMaterial('#6f4518', { roughness: 0.35 });
        const bearMat = this._makeSoftMaterial('#8b572a');
        const darkMat = this._makeSoftMaterial('#3b2412');

        const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.036, 10, 22), creamMat);
        neckRing.rotation.x = Math.PI / 2 + 0.08;
        neckRing.position.set(0, 0.25, 0.01);
        tmp.add(neckRing);

        [-1, 1].forEach(dir => {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.032), ribMat);
          lapel.position.set(dir * 0.085, 0.11, 0.295);
          lapel.rotation.set(0.06, dir * 0.28, dir * 0.24);
          tmp.add(lapel);

          const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.085, 0.028), caramelMat);
          pocket.position.set(dir * 0.165, -0.04, 0.285);
          pocket.rotation.y = dir * 0.48;
          tmp.add(pocket);
        });

        [0.06, -0.02, -0.10].forEach(by => {
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 12), woodBtnMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(-0.042, by, 0.322);
          tmp.add(btn);
        });

        // 왼쪽 가슴 입체 미니 곰돌이 브로치 패치
        const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), bearMat);
        bHead.scale.set(1.05, 0.96, 0.65);
        bHead.position.set(0.135, 0.115, 0.302);
        tmp.add(bHead);
        [-1, 1].forEach(ed => {
          const bEar = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), bearMat);
          bEar.position.set(0.135 + ed * 0.034, 0.152, 0.302);
          tmp.add(bEar);
        });
        const bMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), creamMat);
        bMuzzle.scale.set(1.15, 0.85, 0.65);
        bMuzzle.position.set(0.135, 0.104, 0.326);
        tmp.add(bMuzzle);
        const bNose = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), darkMat);
        bNose.position.set(0.135, 0.109, 0.338);
        tmp.add(bNose);

        const hemBelt = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.028, 10, 24), ribMat);
        hemBelt.rotation.x = Math.PI / 2;
        hemBelt.position.set(0, -0.11, 0);
        tmp.add(hemBelt);
      } else if (outfitId === 'melon') {
        // [v512] 스카이 데님 셔츠자켓: 화이트 크루넥 + 입체 데님 셔츠 카라 + 좌우 플랩 포켓 + 은색 리벳 단추 4개 + 딥네이비 벨트 & 실버 버클
        const whiteMat = this._makeSoftMaterial('#f8fbff');
        const denimMat = this._makeSoftMaterial('#6fa8dc');
        const denimDarkMat = this._makeSoftMaterial('#558fc4');
        const silverMat = new THREE.MeshStandardMaterial({ color: '#e2ecf5', roughness: 0.25, metalness: 0.45 });
        const beltMat = this._makeSoftMaterial('#2b3f5c');

        const crewNeck = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.032, 10, 22), whiteMat);
        crewNeck.rotation.x = Math.PI / 2 + 0.08;
        crewNeck.position.set(0, 0.252, 0.01);
        tmp.add(crewNeck);

        [-1, 1].forEach(dir => {
          const collarFlap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.028), denimMat);
          collarFlap.position.set(dir * 0.135, 0.232, 0.195);
          collarFlap.rotation.set(0.45, dir * 0.52, dir * -0.22);
          tmp.add(collarFlap);

          const pocketBox = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.092, 0.028), denimDarkMat);
          pocketBox.position.set(dir * 0.15, 0.10, 0.292);
          pocketBox.rotation.y = dir * 0.42;
          tmp.add(pocketBox);

          const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.030, 0.034), denimMat);
          pocketFlap.position.set(dir * 0.15, 0.138, 0.296);
          pocketFlap.rotation.y = dir * 0.42;
          tmp.add(pocketFlap);

          const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 10), silverMat);
          rivet.rotation.x = Math.PI / 2;
          rivet.position.set(dir * 0.155, 0.134, 0.314);
          tmp.add(rivet);
        });

        [0.06, -0.04].forEach(by => {
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.014, 10), silverMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(-0.075, by, 0.316);
          tmp.add(btn);
        });

        const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.326, 0.028, 10, 24), beltMat);
        waistBelt.rotation.x = Math.PI / 2;
        waistBelt.position.set(0, -0.105, 0);
        tmp.add(waistBelt);
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.058, 0.036), silverMat);
        buckle.position.set(0, -0.105, 0.342);
        tmp.add(buckle);
      } else if (outfitId === 'jellysuit') {
        // 구름소다 프릴복: 화이트 구름 카라 + 2단 구름소다 프릴 스커트 + 가슴 앞 입체 버터옐로우 리본 + 등 뒤 화이트 구름 백리본
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const sodaMat = this._makeSoftMaterial('#72ddf7');
        const yellowMat = this._makeSoftMaterial('#ffd166');
        const creamMat = this._makeSoftMaterial('#fffcf2');

        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.055, 12, 24), whiteMat);
        collar.rotation.x = Math.PI / 2 + 0.10;
        collar.position.set(0, 0.25, -0.01);
        tmp.add(collar);

        const upperFrill = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.44, 0.13, 24), sodaMat);
        upperFrill.position.y = -0.09;
        tmp.add(upperFrill);

        const lowerFrill = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.48, 0.09, 24), whiteMat);
        lowerFrill.position.y = -0.16;
        tmp.add(lowerFrill);

        // 가슴 정면 입체 버터옐로우 리본
        [-1, 1].forEach((dir) => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), yellowMat);
          wing.scale.set(1.22, 0.78, 0.48);
          wing.position.set(dir * 0.056, 0.17, 0.31);
          wing.rotation.z = -dir * 0.18;
          tmp.add(wing);
        });
        const frontKnot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), creamMat);
        frontKnot.position.set(0, 0.17, 0.325);
        tmp.add(frontKnot);

        // 등 뒤 허리 입체 화이트 구름 백리본
        if (!hasBackMount) {
          [-1, 1].forEach((dir) => {
            const bWing = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), whiteMat);
            bWing.scale.set(1.28, 0.85, 0.52);
            bWing.position.set(dir * 0.068, -0.06, -0.34);
            bWing.rotation.z = -dir * 0.16;
            tmp.add(bWing);
          });
          const backKnot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), yellowMat);
          backKnot.position.set(0, -0.06, -0.36);
          tmp.add(backKnot);
        }
      } else if (outfitId === 'sharkhood') {
        // 등 뒤 귀여운 아기상어 지느러미
        if (!hasBackMount) {
          const finMat = this._makeSoftMaterial('#5aa9e6');
          const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), finMat);
          fin.scale.set(0.45, 1, 1);
          fin.position.set(0, 0.16, -0.33);
          fin.rotation.x = -0.45;
          tmp.add(fin);
        }
      } else if (outfitId === 'overalls') {
        const strapMat = this._makeSoftMaterial('#ffd23f');
        [-1, 1].forEach(dir => {
          const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.2, 6, 8), strapMat);
          strap.position.set(dir * 0.13, 0.16, 0.26);
          strap.rotation.x = -0.35;
          tmp.add(strap);
        });
      } else if (outfitId === 'auroradress') {
        // 오로라 물결옷(23): 반투명 오로라 3단 쉬폰 스커트 + 어깨 날개 숄 + 별빛 크리스탈 벨트 + 등 뒤 오로라 리본 스트리머
        const mintShawlMat = makeOpalMat('#8ff7e8', { transparent: true, opacity: 0.86, roughness: 0.18, opalStrength: 0.45 });
        const lavSkirtMat = makeOpalMat('#c8b6ff', { transparent: true, opacity: 0.88, roughness: 0.20, opalStrength: 0.45 });
        const pinkSkirtMat = makeOpalMat('#ffb8de', { transparent: true, opacity: 0.86, roughness: 0.20, opalStrength: 0.44 });
        const goldMat = makeOpalMat('#ffe082', { roughness: 0.18, metalness: 0.30, opalStrength: 0.25 });
        const crystalMat = makeOpalMat('#f8fbff', { transparent: true, opacity: 0.92, roughness: 0.12, opalStrength: 0.50 });

        // 어깨 반투명 오로라 날개 숄(케이프)
        const shawlRing = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.048, 12, 28), mintShawlMat);
        shawlRing.rotation.x = Math.PI / 2 + 0.12;
        shawlRing.position.set(0, 0.235, -0.01);
        tmp.add(shawlRing);
        [-1, 1].forEach(side => {
          const wingShawl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mintShawlMat);
          wingShawl.scale.set(1.15, 0.24, 1.35);
          wingShawl.position.set(side * 0.23, 0.16, -0.14);
          wingShawl.rotation.set(0.45, side * -0.30, side * -0.45);
          tmp.add(wingShawl);
        });

        // 허리 황금 별빛 크리스탈 벨트
        const starBelt = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.025, 10, 28), goldMat);
        starBelt.rotation.x = Math.PI / 2;
        starBelt.position.y = -0.015;
        tmp.add(starBelt);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const gem = new THREE.Mesh(new THREE.SphereGeometry(i % 3 === 1 ? 0.036 : 0.026, 4, 2), crystalMat);
          gem.position.set(Math.cos(a) * 0.33, -0.015, Math.sin(a) * 0.33);
          tmp.add(gem);
        }

        // 3단 물결 쉬폰 프릴 드레스 스커트 (민트 → 라벤더 → 핑크)
        const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.42, 0.10, 26), mintShawlMat);
        tier1.position.y = -0.065;
        tmp.add(tier1);
        const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.48, 0.10, 26), lavSkirtMat);
        tier2.position.y = -0.13;
        tmp.add(tier2);
        const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.54, 0.10, 26), pinkSkirtMat);
        tier3.position.y = -0.195;
        tmp.add(tier3);

        // 등 뒤 오로라 리본 매듭 & 흐르는 스트리머 2가닥
        if (!hasBackMount) {
          const backKnot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), goldMat);
          backKnot.position.set(0, 0.01, -0.32);
          tmp.add(backKnot);
          [-1, 1].forEach(side => {
            const streamer = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.28, 0.018), lavSkirtMat);
            streamer.position.set(side * 0.10, -0.12, -0.35);
            streamer.rotation.set(-0.24, side * 0.22, side * 0.24);
            tmp.add(streamer);
          });
        }
      } else if (outfitId === 'sailor') {
        const collarMat = this._makeSoftMaterial('#2b59c3');
        const collarGeo = new THREE.TorusGeometry(0.24, 0.065, 12, 24);
        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.rotation.x = Math.PI / 2 + 0.12;
        collar.position.set(0, 0.25, -0.02);
        tmp.add(collar);
      } else if (outfitId === 'frogsuit') {
        // 청개구리 우비복(15): 연잎 스캘럽 우비 케이프 칼라 + 황금 왕관 개구리 보석 브로치 + 플레어 우비 프릴 + 등 뒤 3D 왕눈이 개구리 리본 백팩
        const leafMat = this._makeSoftMaterial('#58c96e');
        const limeMat = this._makeSoftMaterial('#9ef0a2');
        const goldMat = this._makeSoftMaterial('#ffd166', { roughness: 0.22 });
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const pupilMat = this._makeSoftMaterial('#222831');

        // 목/어깨 연잎 스캘럽 케이프 칼라
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.052, 12, 24), leafMat);
        collar.rotation.x = Math.PI / 2 + 0.10;
        collar.position.set(0, 0.245, -0.01);
        tmp.add(collar);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), limeMat);
          petal.scale.set(1.1, 0.38, 1.15);
          petal.position.set(Math.cos(a) * 0.27, 0.215, Math.sin(a) * 0.27);
          tmp.add(petal);
        }

        // 가슴 중앙 왕관 쓴 황금 개구리 보석 브로치
        const broochFace = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), leafMat);
        broochFace.scale.set(1.2, 0.9, 0.55);
        broochFace.position.set(0, 0.145, 0.305);
        tmp.add(broochFace);
        [-1, 1].forEach(side => {
          const bEye = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), whiteMat);
          bEye.position.set(side * 0.028, 0.18, 0.315);
          tmp.add(bEye);
          const bPupil = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), pupilMat);
          bPupil.position.set(side * 0.028, 0.18, 0.332);
          tmp.add(bPupil);
        });
        const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.022, 8), goldMat);
        crownBase.position.set(0, 0.205, 0.312);
        tmp.add(crownBase);

        // 허리 아래 플레어 우비 밑단 프릴
        const rainSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 0.15, 24), leafMat);
        rainSkirt.position.y = -0.125;
        tmp.add(rainSkirt);
        const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 8, 24), limeMat);
        hemTrim.rotation.x = Math.PI / 2;
        hemTrim.position.y = -0.195;
        tmp.add(hemTrim);

        // 등 뒤 3D 왕눈이 개구리 리본 백팩 장식
        if (!hasBackMount) {
          const packBody = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), leafMat);
          packBody.scale.set(1.15, 0.92, 0.72);
          packBody.position.set(0, 0.03, -0.32);
          tmp.add(packBody);
          [-1, 1].forEach(side => {
            const pEye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), whiteMat);
            pEye.position.set(side * 0.056, 0.115, -0.335);
            tmp.add(pEye);
            const pPupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), pupilMat);
            pPupil.position.set(side * 0.056, 0.118, -0.372);
            tmp.add(pPupil);
            const bowWing = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), goldMat);
            bowWing.scale.set(1.25, 0.75, 0.45);
            bowWing.position.set(side * 0.065, -0.065, -0.35);
            bowWing.rotation.z = side * -0.22;
            tmp.add(bowWing);
          });
        }
      } else if (outfitId === 'ducksuit') {
        // 아기오리 롬퍼: 톡 튀어나온 귀여운 오리 궁둥이 꼬리 + 하얀 물결 카라
        const tailMat = this._makeSoftMaterial('#ffe45e');
        const collarMat = this._makeSoftMaterial('#ffffff');
        if (!hasBackMount) {
          const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 12), tailMat);
          tail.position.set(0, -0.10, -0.34);
          tail.rotation.x = -0.95;
          tmp.add(tail);
        }
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 22), collarMat);
        collar.rotation.x = Math.PI / 2 + 0.10;
        collar.position.set(0, 0.25, -0.01);
        tmp.add(collar);
      } else if (outfitId === 'penguin') {
        // 🦌 루돌프 털실내복: 빨강·초록 크리스마스 스트라이프 머플러 + 하얀 프린지 술 + 쌍둥이 황금 방울 + 루돌프 사슴 꼬리
        const redMat = this._makeSoftMaterial('#d62828');
        const greenMat = this._makeSoftMaterial('#2b9348');
        const goldBellMat = this._makeSoftMaterial('#ffd166', { roughness: 0.24, metalness: 0.28 });
        const bellSlitMat = this._makeSoftMaterial('#5c3a12');
        const fringeMat = this._makeSoftMaterial('#fffdf9');
        const brownTailMat = this._makeSoftMaterial('#b86b35');
        const creamTailMat = this._makeSoftMaterial('#fff8eb');

        // 1) 목 둘레 포근한 빨강·초록 블록 스트라이프 니트 머플러 링
        const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.054, 12, 24), redMat);
        scarfRing.rotation.x = Math.PI / 2 + 0.08;
        scarfRing.position.set(0, 0.245, 0.01);
        tmp.add(scarfRing);

        for (let s = 0; s < 6; s++) {
          const sa = (s / 6) * Math.PI * 2;
          const stripeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.065, 10), greenMat);
          stripeBand.position.set(Math.cos(sa) * 0.242, 0.245 - Math.sin(sa) * 0.018, 0.01 + Math.sin(sa) * 0.242);
          stripeBand.rotation.z = Math.PI / 2;
          stripeBand.rotation.y = -sa;
          tmp.add(stripeBand);
        }

        // 2) 왼쪽 가슴 앞으로 폭신하게 내려오는 빨강·초록 줄무늬 머플러 자락 & 하얀 프린지 술 (레퍼런스 1번 포인트)
        const tailGroup = new THREE.Group();
        tailGroup.position.set(0.11, 0.19, 0.295);
        tailGroup.rotation.set(-0.18, 0.16, -0.06);
        for (let st = 0; st < 5; st++) {
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry(0.105, 0.044, 0.036),
            st % 2 === 0 ? greenMat : redMat
          );
          seg.position.set(0, -st * 0.042, 0);
          tailGroup.add(seg);
        }
        for (let f = -2; f <= 2; f++) {
          const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.036, 6), fringeMat);
          tassel.position.set(f * 0.020, -0.205, 0);
          tailGroup.add(tassel);
        }
        tmp.add(tailGroup);

        // 3) 목 정중앙 귀여운 쌍둥이 황금 방울 (레퍼런스 2번 포인트)
        [-0.034, 0.034].forEach((bx, bIdx) => {
          const bell = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), goldBellMat);
          bell.position.set(bx, 0.195, 0.325);
          bell.rotation.z = (bIdx === 0 ? 1 : -1) * 0.18;
          tmp.add(bell);

          const slit = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), bellSlitMat);
          slit.scale.set(1.2, 0.45, 0.6);
          slit.position.set(bx, 0.182, 0.358);
          tmp.add(slit);
        });

        // 4) 엉덩이 뒤 앙증맞게 솟은 시나몬·크림 투톤 루돌프 사슴 꼬리
        if (!hasBackMount) {
          const deerTail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 12), brownTailMat);
          deerTail.position.set(0, -0.08, -0.34);
          deerTail.rotation.x = -2.25;
          tmp.add(deerTail);

          const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), creamTailMat);
          tailTip.position.set(0, -0.04, -0.38);
          tmp.add(tailTip);
        }
      } else if (outfitId === 'sealsuit') {
        // [v512] 밤하늘 별빛 마법사 로브(19★): 2단 벨벳 숄 케이프 + 황금 초승달 & 진주 별 브로치 + 2겹 로브 코트 밑단 + 등 뒤 밤하늘 리본
        const midnightMat = this._makeSoftMaterial('#141e46', { roughness: 0.38 });
        const indigoMat = this._makeSoftMaterial('#223370', { roughness: 0.34 });
        const opalIndigoMat = makeOpalMat('#334494', { roughness: 0.24, opalStrength: 0.40 });
        const goldMat = new THREE.MeshStandardMaterial({ color: '#ffd875', emissive: '#a87c24', emissiveIntensity: 0.18, roughness: 0.22, metalness: 0.35 });
        const pearlMat = makeOpalMat('#fffdf6', { roughness: 0.16, opalStrength: 0.38 });

        // 2단 벨벳 숄 케이프 + 황금 금실 파이핑
        const capeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.39, 0.14, 24), midnightMat);
        capeTop.position.set(0, 0.20, 0);
        tmp.add(capeTop);
        const capeSub = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.43, 0.12, 24), indigoMat);
        capeSub.position.set(0, 0.14, 0);
        tmp.add(capeSub);
        const capeTrim1 = new THREE.Mesh(new THREE.TorusGeometry(0.388, 0.013, 10, 26), goldMat);
        capeTrim1.rotation.x = Math.PI / 2;
        capeTrim1.position.set(0, 0.132, 0);
        tmp.add(capeTrim1);
        const capeTrim2 = new THREE.Mesh(new THREE.TorusGeometry(0.428, 0.014, 10, 26), goldMat);
        capeTrim2.rotation.x = Math.PI / 2;
        capeTrim2.position.set(0, 0.082, 0);
        tmp.add(capeTrim2);

        // 가슴 정중앙 황금 초승달 & 진주 별 브로치 + 좌우 금빛 체인 포인트
        const crescentBrooch = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 10, 18, Math.PI * 1.35), goldMat);
        crescentBrooch.position.set(0, 0.13, 0.325);
        crescentBrooch.rotation.z = 0.65;
        tmp.add(crescentBrooch);
        const broochStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), pearlMat);
        broochStar.position.set(0.008, 0.134, 0.335);
        tmp.add(broochStar);
        [-1, 1].forEach(side => {
          const chainDot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), goldMat);
          chainDot.position.set(side * 0.085, 0.155, 0.312);
          tmp.add(chainDot);
        });

        // 허리 황금 벨트 + 2겹 로브 코트 밑단 + 하단 금실 테두리
        const waistGold = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.022, 10, 26), goldMat);
        waistGold.rotation.x = Math.PI / 2;
        waistGold.position.set(0, -0.025, 0);
        tmp.add(waistGold);
        const outerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.465, 0.16, 26), midnightMat);
        outerRobe.position.y = -0.115;
        tmp.add(outerRobe);
        const innerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.50, 0.12, 26), opalIndigoMat);
        innerRobe.position.y = -0.165;
        tmp.add(innerRobe);
        const robeHemGold = new THREE.Mesh(new THREE.TorusGeometry(0.464, 0.014, 10, 26), goldMat);
        robeHemGold.rotation.x = Math.PI / 2;
        robeHemGold.position.y = -0.192;
        tmp.add(robeHemGold);

        // 등 뒤 밤하늘 리본 + 황금 중앙 보석 + 길게 늘어지는 리본 테일 2줄
        if (!hasBackMount) {
          const backGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), goldMat);
          backGem.position.set(0, -0.02, -0.34);
          tmp.add(backGem);
          [-1, 1].forEach(side => {
            const bowWing = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), indigoMat);
            bowWing.scale.set(1.35, 0.72, 0.35);
            bowWing.position.set(side * 0.085, -0.015, -0.355);
            bowWing.rotation.z = side * -0.24;
            tmp.add(bowWing);

            const ribbonTail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.24, 0.018), indigoMat);
            ribbonTail.position.set(side * 0.048, -0.14, -0.365);
            ribbonTail.rotation.set(0.24, 0, side * 0.16);
            tmp.add(ribbonTail);
          });
        }
      } else if (outfitId === 'starmermaid') {
        // [v512] 로열 진주 백조 드레스(25★ 최고가 시그니처): 오팔 진주 목걸이 + 핑크 크리스탈 브로치 + 튤 오프숄더 프릴 + 12매×2단 백조 깃털 페탈 튜튜 + 대형 왕리본
        const pearlMat = makeOpalMat('#fffdf9', { roughness: 0.16, opalStrength: 0.38 });
        const tulleMat = makeOpalMat('#fff7fb', { transparent: true, opacity: 0.78, roughness: 0.18, opalStrength: 0.48 });
        const blushPetalMat = makeOpalMat('#ffeef5', { transparent: true, opacity: 0.88, roughness: 0.18, opalStrength: 0.45 });
        const goldMat = makeOpalMat('#ffd875', { roughness: 0.18, metalness: 0.32, opalStrength: 0.26 });
        const pinkGemMat = new THREE.MeshStandardMaterial({ color: '#ff7aa8', emissive: '#ff4d8d', emissiveIntensity: 0.25, roughness: 0.14, metalness: 0.18 });

        // 목 둘레 진주 12알 + 쇄골 황금 V자 레이스
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), pearlMat);
          p.position.set(Math.cos(a) * 0.238, 0.246 + Math.sin(a) * -0.012, Math.sin(a) * 0.238);
          tmp.add(p);
        }
        [-1, 1].forEach(side => {
          const vLace = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.12, 4, 6), goldMat);
          vLace.position.set(side * 0.056, 0.175, 0.305);
          vLace.rotation.z = side * 0.48;
          tmp.add(vLace);

          // 어깨 반투명 진주 튤 오프숄더 프릴 날개 소매
          const shoulderFrill = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), tulleMat);
          shoulderFrill.scale.set(1.25, 0.46, 0.82);
          shoulderFrill.position.set(side * 0.30, 0.20, 0.0);
          shoulderFrill.rotation.z = side * -0.32;
          tmp.add(shoulderFrill);
        });

        // 가슴 중앙 입체 핑크 크리스탈 다이아몬드 브로치 + 황금 베젤
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.010, 10, 20), goldMat);
        bezel.position.set(0, 0.12, 0.324);
        tmp.add(bezel);
        const pinkGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), pinkGemMat);
        pinkGem.scale.set(0.95, 1.18, 0.55);
        pinkGem.position.set(0, 0.12, 0.332);
        tmp.add(pinkGem);

        // 허리 진주 12알 + 황금 라인 벨트
        const goldBelt = new THREE.Mesh(new THREE.TorusGeometry(0.322, 0.014, 10, 26), goldMat);
        goldBelt.rotation.x = Math.PI / 2;
        goldBelt.position.set(0, -0.015, 0);
        tmp.add(goldBelt);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), pearlMat);
          p.position.set(Math.cos(a) * 0.33, -0.018, Math.sin(a) * 0.33);
          tmp.add(p);
        }

        // 12매×2단 백조 깃털 입체 페탈 튜튜 스커트 (상층 12매 아이보리 + 하층 12매 15° 엇갈린 블러시 핑크)
        const petalGeo = new THREE.SphereGeometry(0.115, 12, 10);
        for (let i = 0; i < 12; i++) {
          const a1 = (i / 12) * Math.PI * 2;
          const p1 = new THREE.Mesh(petalGeo, pearlMat);
          p1.scale.set(0.85, 1.35, 0.28);
          p1.position.set(Math.sin(a1) * 0.39, -0.10, Math.cos(a1) * 0.39);
          p1.rotation.set(0, a1, 0);
          p1.rotateX(-0.56);
          tmp.add(p1);

          const a2 = a1 + (Math.PI / 12);
          const p2 = new THREE.Mesh(petalGeo, blushPetalMat);
          p2.scale.set(0.96, 1.48, 0.26);
          p2.position.set(Math.sin(a2) * 0.45, -0.15, Math.cos(a2) * 0.45);
          p2.rotation.set(0, a2, 0);
          p2.rotateX(-0.72);
          tmp.add(p2);
        }

        // 등 뒤 대형 새틴 백조 왕리본 & 반투명 쉬폰 테일
        if (!hasBackMount) {
          const backGem = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), pinkGemMat);
          backGem.position.set(0, -0.02, -0.35);
          tmp.add(backGem);
          [-1, 1].forEach(side => {
            const bigBow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), pearlMat);
            bigBow.scale.set(1.25, 0.72, 0.26);
            bigBow.position.set(side * 0.135, -0.015, -0.38);
            bigBow.rotation.set(0.18, side * -0.28, side * -0.28);
            tmp.add(bigBow);

            const chiffonTail = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), tulleMat);
            chiffonTail.scale.set(0.52, 2.2, 0.16);
            chiffonTail.position.set(side * 0.085, -0.18, -0.42);
            chiffonTail.rotation.set(0.32, side * -0.15, side * 0.18);
            tmp.add(chiffonTail);
          });
        }
      }
      entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      _markSharedEntries(entries);
      _sharedOutfitExtraTemplateCache.set(cacheKey, entries);
    }

    for (let i = 0; i < entries.length; i++) {
      this.outfitExtraGroup.add(new THREE.Mesh(entries[i].geo, entries[i].mat));
    }

    // [v512] 특별 의상 전용 동적 별빛/별가루 오라 (정적 병합 캐시 밖에서 직접 회전·반짝임)
    if (outfitId === 'sealsuit' || outfitId === 'starmermaid') {
      const isSwan = outfitId === 'starmermaid';
      const sparkleGroup = new THREE.Group();
      const stars = [];
      const count = isSwan ? 6 : 4;
      const starGeo = new THREE.OctahedronGeometry(0.028, 0);
      const matA = new THREE.MeshStandardMaterial({
        color: isSwan ? '#fffdf8' : '#ffd875',
        emissive: isSwan ? '#ffd4e5' : '#ffcf56',
        emissiveIntensity: 0.55,
        roughness: 0.15,
        metalness: 0.25
      });
      const matB = new THREE.MeshStandardMaterial({
        color: isSwan ? '#ffd6e8' : '#e6f0ff',
        emissive: isSwan ? '#ffb8d6' : '#a8c8ff',
        emissiveIntensity: 0.50,
        roughness: 0.15,
        metalness: 0.2
      });
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const rad = isSwan ? (0.50 + (i % 2) * 0.09) : (0.48 + (i % 2) * 0.07);
        const baseY = isSwan ? (-0.08 + (i % 3) * 0.15) : (-0.02 + (i % 2) * 0.20);
        const m = new THREE.Mesh(starGeo, i % 2 === 0 ? matA : matB);
        m.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
        const baseScale = isSwan ? (0.78 + (i % 3) * 0.16) : (0.85 + (i % 2) * 0.20);
        m.scale.setScalar(baseScale);
        sparkleGroup.add(m);
        stars.push({ mesh: m, baseY, baseScale, phase: i * 1.15 });
      }
      this.outfitExtraGroup.add(sparkleGroup);
      this.outfitSparkleRig = { group: sparkleGroup, stars, orbitSpeed: isSwan ? 0.62 : 0.48 };
    }
  }

  _ensureSharedLegendCrownResources() {
    if (CuteCharacter._sharedLegendCrownResources) {
      return CuteCharacter._sharedLegendCrownResources;
    }
    const THREE = window.THREE;
    const makeCanvasTex = (w, h, drawFn, repeatX = false) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      drawFn(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      if (repeatX && THREE.RepeatWrapping) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      }
      window.Game.setSRGB(tex);
      tex.needsUpdate = true;
      markShared(tex);
      return tex;
    };

    const weldLatheSeam = (geo, radialSegs, numProfilePts) => {
      const nAttr = geo && geo.attributes && geo.attributes.normal;
      if (!nAttr || !numProfilePts) return geo;
      // Three.js LatheGeometry 정점 순서: 바깥 루프 iu(0..radialSegs) × 안쪽 루프 iv(0..numProfilePts-1)
      if (nAttr.count < (radialSegs + 1) * numProfilePts) return geo;
      const lastColOffset = radialSegs * numProfilePts;
      for (let iv = 0; iv < numProfilePts; iv++) {
        const i0 = iv;
        const i1 = lastColOffset + iv;
        const nx = (nAttr.getX(i0) + nAttr.getX(i1)) * 0.5;
        const ny = (nAttr.getY(i0) + nAttr.getY(i1)) * 0.5;
        const nz = (nAttr.getZ(i0) + nAttr.getZ(i1)) * 0.5;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nAttr.setXYZ(i0, nx / nl, ny / nl, nz / nl);
        nAttr.setXYZ(i1, nx / nl, ny / nl, nz / nl);
      }
      nAttr.needsUpdate = true;
      return geo;
    };

    // 공통 128x128 4각 별빛 반짝이 텍스처 (황금 / 아쿠아 2종, 가장자리 완전 투명)
    const makeStarTex = (midRgba, outerRgba) => makeCanvasTex(128, 128, (x) => {
      const g = x.createRadialGradient(64, 64, 2, 64, 64, 56);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.26, midRgba);
      g.addColorStop(0.92, outerRgba);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.moveTo(64, 6);
      x.quadraticCurveTo(65.8, 62.2, 122, 64);
      x.quadraticCurveTo(65.8, 65.8, 64, 122);
      x.quadraticCurveTo(62.2, 65.8, 6, 64);
      x.quadraticCurveTo(62.2, 62.2, 64, 6);
      x.fill();
    });

    const goldStarTex = makeStarTex('rgba(255,244,170,0.85)', 'rgba(255,210,80,0)');
    const aquaStarTex = makeStarTex('rgba(186,238,255,0.85)', 'rgba(56,189,248,0)');

    // ═════════════════════════════════════════════════════════════════════
    // 1) 전설의 마시멜로 왕관 공유 리소스 (시안 B 확정: 웃는 크림빛 구운 마시멜로 + 꼬마 금왕관 + 은은한 후광·반짝이)
    // ═════════════════════════════════════════════════════════════════════
    const marshAuraTex = makeCanvasTex(256, 256, (actx) => {
      const ag = actx.createRadialGradient(128, 128, 8, 128, 128, 106);
      ag.addColorStop(0.0, 'rgba(255, 248, 195, 0.85)');
      ag.addColorStop(0.38, 'rgba(255, 216, 98, 0.48)');
      ag.addColorStop(0.70, 'rgba(255, 190, 60, 0.12)');
      ag.addColorStop(0.92, 'rgba(255, 190, 60, 0.0)');
      ag.addColorStop(1.0, 'rgba(255, 190, 60, 0.0)');
      actx.fillStyle = ag;
      actx.fillRect(0, 0, 256, 256);

      // 햇살 줄기는 마시멜로 윤곽을 지우지 않도록 아주 옅은 기운만 남김
      actx.save();
      actx.translate(128, 128);
      for (let i = 0; i < 12; i++) {
        actx.rotate(Math.PI / 6);
        const rg = actx.createLinearGradient(0, 0, 0, -102);
        rg.addColorStop(0, 'rgba(255, 252, 212, 0.16)');
        rg.addColorStop(0.65, 'rgba(255, 220, 110, 0.05)');
        rg.addColorStop(1, 'rgba(255, 220, 110, 0)');
        actx.fillStyle = rg;
        actx.beginPath();
        actx.moveTo(-5, 0);
        actx.lineTo(-13, -102);
        actx.lineTo(13, -102);
        actx.lineTo(5, 0);
        actx.closePath();
        actx.fill();
      }
      actx.restore();
    });

    const marshAuraMat = markShared(new THREE.SpriteMaterial({
      map: marshAuraTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.20
    }));
    const goldStarMat = markShared(new THREE.SpriteMaterial({
      map: goldStarTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.66
    }));

    const marshToastTex = makeCanvasTex(1024, 512, (mctx, w, h) => {
      // [v773] 구운 대왕 마시멜로: 도톰한 바닐라 크림 + 먹음직스러운 3단계 골든·캐러멜 윗면 구움 + 나무결 세로선 0% + 시안 v5 귀여운 표정
      let seed = 17;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      mctx.fillStyle = '#fff5e4';
      mctx.fillRect(0, 0, w, h);

      // 윗면·어깨는 먹음직스럽게 노릇노릇, 몸통 중앙은 보송한 바닐라 크림, 아랫모서리는 따뜻한 구움 음영으로 3D 볼륨 강조
      const base = mctx.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0.00, 'rgba(210, 120, 32, 0.78)');
      base.addColorStop(0.13, 'rgba(238, 158, 58, 0.56)');
      base.addColorStop(0.26, 'rgba(252, 204, 118, 0.24)');
      base.addColorStop(0.38, 'rgba(255, 245, 228, 0.0)');
      base.addColorStop(0.78, 'rgba(255, 245, 228, 0.0)');
      base.addColorStop(0.92, 'rgba(242, 186, 114, 0.26)');
      base.addColorStop(1.00, 'rgba(224, 152, 74, 0.46)');
      mctx.fillStyle = base;
      mctx.fillRect(0, 0, w, h);

      const blob = (cx, cy, r, rgbaPrefix, alpha) => {
        const g = mctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        g.addColorStop(0, `${rgbaPrefix}${alpha})`);
        g.addColorStop(0.52, `${rgbaPrefix}${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, `${rgbaPrefix}0)`);
        mctx.fillStyle = g;
        mctx.beginPath();
        mctx.arc(cx, cy, r, 0, Math.PI * 2);
        mctx.fill();
      };
      // 윗면·어깨 둘레의 유기적 골든·캐러멜 구움 얼룩 (좌우 래핑해 이음매 없이 자연스럽게)
      const wrapBlob = (cx, cy, r, rgbaPrefix, alpha) => {
        blob(cx, cy, r, rgbaPrefix, alpha);
        if (cx - r < 0) blob(cx + w, cy, r, rgbaPrefix, alpha);
        if (cx + r > w) blob(cx - w, cy, r, rgbaPrefix, alpha);
      };
      for (let i = 0; i < 56; i++) {
        wrapBlob(rnd() * w, rnd() * 145, 34 + rnd() * 56, 'rgba(226,138,42,', Number((0.20 + rnd() * 0.18).toFixed(3)));
      }
      for (let i = 0; i < 24; i++) {
        wrapBlob(rnd() * w, rnd() * 105, 18 + rnd() * 34, 'rgba(168,86,26,', Number((0.20 + rnd() * 0.16).toFixed(3)));
      }
      // 정면 좌우 위어깨에 시안 v5처럼 맛있게 노릇한 포인트 하이라이트 배치 (u=0.5 정면 기준 좌우)
      wrapBlob(388, 72, 68, 'rgba(214,122,34,', 0.34);
      wrapBlob(632, 66, 74, 'rgba(198,108,28,', 0.38);
      wrapBlob(512, 48, 86, 'rgba(232,148,48,', 0.28);

      // 아랫부분 살짝 노릇한 모서리 구움
      for (let i = 0; i < 24; i++) {
        wrapBlob(rnd() * w, 435 + rnd() * 72, 24 + rnd() * 40, 'rgba(218,146,68,', Number((0.10 + rnd() * 0.08).toFixed(3)));
      }
      // 보송한 슈가파우더 질감의 미세 흰빛 점 (세로 나무결 선은 0개!)
      mctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
      for (let i = 0; i < 110; i++) {
        mctx.fillRect(rnd() * w, 105 + rnd() * 320, 2, 2);
      }

      // 시안 v5 표정: 도톰한 마시멜로 아랫쪽(y~316)에 아기자기하게 모인 순둥 콩눈 + 살짝 졸린 눈 + 느긋한 미소 + 복숭아 볼터치
      mctx.save();
      mctx.strokeStyle = '#5e361e';
      mctx.fillStyle = '#5e361e';
      mctx.lineWidth = 8.6;
      mctx.lineCap = 'round';
      mctx.beginPath();
      mctx.ellipse(440, 316, 13.5, 12.2, 0, 0, Math.PI * 2);
      mctx.fill();
      mctx.beginPath();
      mctx.ellipse(584, 317, 15.0, 9.2, -0.04, 0, Math.PI * 2);
      mctx.fill();

      mctx.beginPath();
      mctx.arc(512, 333, 23.5, Math.PI * 0.14, Math.PI * 0.86);
      mctx.stroke();

      const drawCheek = (cx) => {
        const g = mctx.createRadialGradient(cx, 340, 2, cx, 340, 37);
        g.addColorStop(0, 'rgba(255, 118, 134, 0.66)');
        g.addColorStop(0.52, 'rgba(255, 140, 154, 0.28)');
        g.addColorStop(1, 'rgba(255, 140, 154, 0)');
        mctx.fillStyle = g;
        mctx.beginPath();
        mctx.arc(cx, 340, 37, 0, Math.PI * 2);
        mctx.fill();
      };
      drawCheek(390);
      drawCheek(634);
      mctx.restore();
    });

    // 납작한 만두 비율을 벗어나 시안 v5처럼 도톰하고 폭신한 정통 구운 마시멜로 쿠션 실루엣(R=0.302, H=0.475, 지름:높이≈1.32:1)
    const lathePts = [];
    const mR = 0.302;
    const mH = 0.475;
    const mSteps = 48;
    for (let i = 0; i <= mSteps; i++) {
      const t = i / mSteps;
      const k = Math.abs(2 * t - 1);
      const baseR = mR * Math.pow(Math.max(0, 1 - Math.pow(k, 3.35)), 1 / 3.35);
      // 중력으로 아랫배가 아주 살짝 쫀득하게 볼록 퍼지는 모찌 쿠션 곡선
      const squishyBelly = 1.0 + 0.042 * Math.sin(Math.pow(1 - t, 0.85) * Math.PI);
      const rr = baseR * squishyBelly;
      // 꼭대기 중앙에 꼬마 금왕관 무게로 말랑하게 쏙 눌린 폭신 홈
      const topDimple = t > 0.88 ? -0.016 * Math.pow((t - 0.88) / 0.12, 2) * Math.max(0, 1 - baseR / (mR * 0.78)) : 0;
      lathePts.push(new THREE.Vector2(Math.max(0.0008, rr), t * mH + topDimple));
    }

    const marshRadialSegs = 60;
    const rawMarshGeo = new THREE.LatheGeometry(lathePts, marshRadialSegs);
    rawMarshGeo.computeVertexNormals();
    weldLatheSeam(rawMarshGeo, marshRadialSegs, lathePts.length);
    // u=0.5(웃는 얼굴)가 +Z 정면을 향하고 이음매(u=0/1)가 -Z 뒤쪽으로 가도록 지오메트리 회전 고정
    rawMarshGeo.rotateY(Math.PI);

    const marshBodyGeo = markShared(rawMarshGeo);
    // 백지처럼 날아가지 않고 3D 둥근 말랑 볼륨 음영 + 선명한 노릇 구움 + 회색 그림자 0%를 동시 유지하는 스윗 스팟!
    const marshBodyMat = markShared(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: marshToastTex,
      emissive: 0xffe8cc,
      emissiveMap: marshToastTex,
      emissiveIntensity: 0.14,
      roughness: 0.86,
      metalness: 0.0
    }));
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(marshBodyMat, {
        warmSkin: true,
        rimColor: '#fff6e4',
        rimStrength: 0.18,
        shadowLift: 0.64
      });
    }

    // envMap 없는 해변 씬에서도 어두운 구리색으로 죽지 않는 맑고 화사한 샴페인·허니 골드 (metalness 0.05)
    const miniGoldMat = markShared(new THREE.MeshStandardMaterial({
      color: 0xffdf6b,
      emissive: 0xe59a16,
      emissiveIntensity: 0.26,
      roughness: 0.26,
      metalness: 0.05,
      side: THREE.DoubleSide
    }));
    if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
      window.Game.applyPastelRimShader(miniGoldMat, {
        warmSkin: true,
        rimColor: '#fffbe0',
        rimStrength: 0.28,
        shadowLift: 0.68
      });
    }
    const miniRubyMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xff4d7a,
      emissive: 0xc81d4e,
      emissiveIntensity: 0.30,
      specular: 0xffffff,
      shininess: 170
    }));
    const miniPearlMat = markShared(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4d6,
      emissiveIntensity: 0.28,
      roughness: 0.20,
      metalness: 0.0
    }));

    const marshStaticRoot = new THREE.Group();
    const giantMarshMesh = new THREE.Mesh(marshBodyGeo, marshBodyMat);
    giantMarshMesh.position.set(0, 0.008, 0);
    marshStaticRoot.add(giantMarshMesh);

    const tinyCrown = new THREE.Group();
    tinyCrown.position.set(0.038, mH * 0.942, 0.028);
    tinyCrown.rotation.set(0.06, -0.14, -0.15); // 약 9도 삐딱하게 꼭대기 홈에 쏙 얹힌 각도!
    tinyCrown.scale.setScalar(0.44);

    const miniProfile = (th, v) => {
      const wave = Math.pow(0.5 + 0.5 * Math.cos(5 * th), 1.4);
      const topY = 0.13 + 0.14 * wave;
      const y = 0.015 + v * (topY - 0.015);
      const r = 0.18 + 0.05 * (y / 0.27);
      return { r, y };
    };
    const mPos = [], mIdx = [];
    const mU = 60, mV = 10;
    for (let iv = 0; iv <= mV; iv++) {
      for (let iu = 0; iu <= mU; iu++) {
        const th = (iu / mU) * Math.PI * 2;
        const p = miniProfile(th, iv / mV);
        mPos.push(Math.sin(th) * p.r, p.y, Math.cos(th) * p.r);
      }
    }
    for (let iv = 0; iv < mV; iv++) {
      for (let iu = 0; iu < mU; iu++) {
        const a = iv * (mU + 1) + iu, b = a + 1, c = a + (mU + 1), d = c + 1;
        mIdx.push(a, d, b, a, c, d);
      }
    }
    const miniWallGeo = new THREE.BufferGeometry();
    miniWallGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    miniWallGeo.setIndex(mIdx);
    miniWallGeo.computeVertexNormals();
    tinyCrown.add(new THREE.Mesh(miniWallGeo, miniGoldMat));

    const miniRim = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.024, 10, 32), miniGoldMat);
    miniRim.rotation.x = Math.PI / 2;
    miniRim.position.y = 0.018;
    tinyCrown.add(miniRim);

    const miniDome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), miniRubyMat);
    miniDome.position.y = 0.04;
    tinyCrown.add(miniDome);

    const miniSphereGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 5; i++) {
      const th = (i / 5) * Math.PI * 2;
      const tip = miniProfile(th, 1.0);
      const ball = new THREE.Mesh(miniSphereGeo, miniPearlMat);
      ball.scale.setScalar(0.030);
      ball.position.set(Math.sin(th) * tip.r, tip.y + 0.022, Math.cos(th) * tip.r);
      tinyCrown.add(ball);
    }
    const frontRuby = new THREE.Mesh(miniSphereGeo, miniRubyMat);
    frontRuby.scale.set(0.036, 0.042, 0.024);
    frontRuby.position.set(0, 0.088, 0.205);
    tinyCrown.add(frontRuby);
    marshStaticRoot.add(tinyCrown);

    const marshEntries = window.Game.BatchUtils
      ? window.Game.BatchUtils.extractGroupTemplate(marshStaticRoot)
      : marshStaticRoot.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
    _markSharedEntries(marshEntries);

    // ═════════════════════════════════════════════════════════════════════
    // 2) 전설의 해파리 점프 왕관 공유 리소스 (반투명 정원형 도트 젤리 밴드 + 6개 몽글 입체 해파리 갓 + 연보라 진주 + 별 보석 + 6가닥 말린 리본 촉수)
    // ═════════════════════════════════════════════════════════════════════
    // 원통 둘레:높이 비율(약 12:1)에 맞춰 512x64 텍스처(8:1) + repeatX 1.5배(=12:1)로 물방울이 찌그러짐 없는 완벽한 정원으로 맺히도록 설계!
    const jellyBandTex = makeCanvasTex(512, 64, (jctx, w, h) => {
      const jg = jctx.createLinearGradient(0, 0, 0, h);
      jg.addColorStop(0.0, '#ff9ed0');
      jg.addColorStop(0.50, '#da9eff');
      jg.addColorStop(1.0, '#be95ff');
      jctx.fillStyle = jg;
      jctx.fillRect(0, 0, w, h);

      jctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const x1 = ((c + 0.25) / cols) * w;
        const x2 = ((c + 0.75) / cols) * w;
        jctx.beginPath();
        jctx.arc(x1, h * 0.33, 5.4, 0, Math.PI * 2);
        jctx.fill();
        jctx.beginPath();
        jctx.arc(x2, h * 0.69, 5.2, 0, Math.PI * 2);
        jctx.fill();
      }
    }, true);
    jellyBandTex.repeat.set(1.5, 1);

    const jellyBandMat = markShared(new THREE.MeshPhongMaterial({
      map: jellyBandTex,
      color: 0xffffff,
      emissive: 0xd946ef,
      emissiveIntensity: 0.09,
      specular: 0xffffff,
      shininess: 145,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    }));
    const jellyBellMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xff9ed2,
      emissive: 0xec4899,
      emissiveIntensity: 0.10,
      specular: 0xffffff,
      shininess: 155,
      transparent: true,
      opacity: 0.84
    }));
    const jellyDomeMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xd29eff,
      emissive: 0x9333ea,
      emissiveIntensity: 0.10,
      specular: 0xffffff,
      shininess: 150,
      transparent: true,
      opacity: 0.88
    }));
    const jellyRimMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xffb8ea,
      emissive: 0xd946ef,
      emissiveIntensity: 0.10,
      specular: 0xffffff,
      shininess: 155,
      transparent: true,
      opacity: 0.90
    }));
    const jellyPearlMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xead8ff,
      emissive: 0xa855f7,
      emissiveIntensity: 0.12,
      specular: 0xffffff,
      shininess: 180
    }));
    const jellyStarGemMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xdbeafe,
      emissive: 0xa78bfa,
      emissiveIntensity: 0.13,
      specular: 0xffffff,
      shininess: 190
    }));
    const jellyStarRimMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xf3e8ff,
      emissive: 0x93c5fd,
      emissiveIntensity: 0.10,
      specular: 0xffffff,
      shininess: 170
    }));
    const jellyTentPinkMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xff9fd0,
      emissive: 0xec4899,
      emissiveIntensity: 0.11,
      specular: 0xffffff,
      shininess: 145,
      transparent: true,
      opacity: 0.88
    }));
    const jellyTentLavMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xc09eff,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.11,
      specular: 0xffffff,
      shininess: 145,
      transparent: true,
      opacity: 0.88
    }));

    const jellyStaticRoot = new THREE.Group();
    const jBand = new THREE.Mesh(new THREE.CylinderGeometry(0.200, 0.194, 0.106, 40, 1, true), jellyBandMat);
    jBand.position.y = 0.067;
    jellyStaticRoot.add(jBand);

    const jBotRim = new THREE.Mesh(new THREE.TorusGeometry(0.197, 0.017, 12, 40), jellyRimMat);
    jBotRim.rotation.x = Math.PI / 2;
    jBotRim.position.y = 0.015;
    jellyStaticRoot.add(jBotRim);

    const jTopRim = new THREE.Mesh(new THREE.TorusGeometry(0.203, 0.015, 12, 40), jellyRimMat);
    jTopRim.rotation.x = Math.PI / 2;
    jTopRim.position.y = 0.120;
    jellyStaticRoot.add(jTopRim);

    // 중앙 연보라 몽글 해파리 돔
    const jCenterDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.186, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      jellyDomeMat
    );
    jCenterDome.scale.set(1.0, 0.82, 1.0);
    jCenterDome.position.y = 0.118;
    jellyStaticRoot.add(jCenterDome);

    // 둘레 6개 통통한 입체 반구형 해파리 갓 봉우리 + 봉우리 끝마다 연보라 진주 구슬 (시안과 100% 동일한 몽글 볼륨!)
    const jLobeSphereGeo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const jPearlGeo = new THREE.SphereGeometry(0.027, 14, 12);
    for (let i = 0; i < 6; i++) {
      const th = ((i + 0.5) / 6) * Math.PI * 2;
      const sinT = Math.sin(th), cosT = Math.cos(th);
      const lobe = new THREE.Mesh(jLobeSphereGeo, jellyBellMat);
      lobe.scale.set(0.102, 0.108, 0.068);
      lobe.position.set(sinT * 0.164, 0.124, cosT * 0.164);
      lobe.rotation.order = 'YXZ';
      lobe.rotation.y = th;
      lobe.rotation.x = 0.14;
      jellyStaticRoot.add(lobe);

      const pearl = new THREE.Mesh(jPearlGeo, jellyPearlMat);
      pearl.position.set(sinT * 0.180, 0.242, cosT * 0.180);
      jellyStaticRoot.add(pearl);
    }

    // 정면 5각 별 보석 + 은은한 테두리
    const starShape = new THREE.Shape();
    for (let si = 0; si < 10; si++) {
      const sr = (si % 2 === 0) ? 0.044 : 0.021;
      const sa = (si / 10) * Math.PI * 2 + Math.PI * 0.5;
      const sx = Math.cos(sa) * sr;
      const sy = Math.sin(sa) * sr;
      if (si === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGemGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2
    });
    starGemGeo.center();
    const frontStarBezel = new THREE.Mesh(starGemGeo, jellyStarRimMat);
    frontStarBezel.scale.set(1.16, 1.16, 0.85);
    frontStarBezel.position.set(0, 0.067, 0.203);
    jellyStaticRoot.add(frontStarBezel);

    const frontStarGem = new THREE.Mesh(starGemGeo, jellyStarGemMat);
    frontStarGem.position.set(0, 0.067, 0.209);
    jellyStaticRoot.add(frontStarGem);

    const jellyEntries = window.Game.BatchUtils
      ? window.Game.BatchUtils.extractGroupTemplate(jellyStaticRoot)
      : jellyStaticRoot.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
    _markSharedEntries(jellyEntries);

    // 짧고 바깥으로 귀엽게 말린 리본 촉수 공유 지오메트리 (눈·얼굴 절대 안 가리도록 하강 깊이 ~0.062, 바깥 J컬 플레어!)
    const tentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.004, 0.000),
      new THREE.Vector3(0, -0.026, 0.020),
      new THREE.Vector3(0, -0.052, 0.058),
      new THREE.Vector3(0, -0.058, 0.102),
      new THREE.Vector3(0, -0.046, 0.132)
    ]);
    const rawTentGeo = new THREE.TubeGeometry(tentCurve, 14, 0.020, 8, false);
    {
      // 통통하고 납작한 젤리 리본 단면 + 둥근 끝단 테이퍼링
      const tp = rawTentGeo.attributes.position;
      for (let pi = 0; pi < tp.count; pi++) {
        const vx = tp.getX(pi);
        const vy = tp.getY(pi);
        const vz = tp.getZ(pi);
        const along = Math.max(0, Math.min(1, vz / 0.135));
        const widthScale = 1.38 * (1 - along * 0.22);
        tp.setXYZ(pi, vx * widthScale, vy, vz);
      }
      tp.needsUpdate = true;
      rawTentGeo.computeVertexNormals();
    }
    const jellyTentacleGeo = markShared(rawTentGeo);
    const jellyTentTipGeo = markShared(new THREE.SphereGeometry(0.017, 10, 8));

    // ═════════════════════════════════════════════════════════════════════
    // 3) 전설의 물수제비 왕관 공유 리소스 (7갈래 2겹 투명 물줄기 + 표면장력 물테두리 + 공중 물방울 7개 + 3겹 파문 + 물빛 광채)
    // ═════════════════════════════════════════════════════════════════════
    const waterAuraTex = makeCanvasTex(256, 256, (wactx) => {
      const wag = wactx.createRadialGradient(128, 128, 8, 128, 128, 108);
      wag.addColorStop(0.0, 'rgba(215, 250, 255, 0.74)');
      wag.addColorStop(0.45, 'rgba(100, 220, 255, 0.34)');
      wag.addColorStop(0.90, 'rgba(56, 189, 248, 0.0)');
      wag.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
      wactx.fillStyle = wag;
      wactx.fillRect(0, 0, 256, 256);
    });
    const waterAuraMat = markShared(new THREE.SpriteMaterial({
      map: waterAuraTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.24
    }));
    const aquaStarMat = markShared(new THREE.SpriteMaterial({
      map: aquaStarTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.66
    }));

    const waterEnvTex = makeCanvasTex(256, 128, (ectx, w, h) => {
      const eg = ectx.createLinearGradient(0, 0, 0, h);
      eg.addColorStop(0.00, '#ffffff');
      eg.addColorStop(0.18, '#bfeaff');
      eg.addColorStop(0.46, '#38bdf8');
      eg.addColorStop(0.54, '#0284c7');
      eg.addColorStop(0.78, '#7dd3fc');
      eg.addColorStop(1.00, '#e0f7fa');
      ectx.fillStyle = eg;
      ectx.fillRect(0, 0, w, h);
      ectx.fillStyle = '#ffffff';
      [[55, 24, 28, 11], [130, 19, 38, 13], [205, 27, 24, 10], [90, 78, 32, 8], [175, 83, 28, 8]].forEach(b => {
        ectx.beginPath();
        ectx.ellipse(b[0], b[1], b[2], b[3], 0, 0, Math.PI * 2);
        ectx.fill();
      });
    });
    if (THREE.EquirectangularReflectionMapping) {
      waterEnvTex.mapping = THREE.EquirectangularReflectionMapping;
    }

    const waterBackMat = markShared(new THREE.MeshPhongMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.12,
      specular: 0xe0f7fa,
      shininess: 140,
      envMap: waterEnvTex,
      reflectivity: 0.58,
      transparent: true,
      opacity: 0.32,
      side: THREE.BackSide,
      depthWrite: false
    }));
    const waterFrontMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xdff7ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.10,
      specular: 0xffffff,
      shininess: 190,
      envMap: waterEnvTex,
      reflectivity: 0.80,
      transparent: true,
      opacity: 0.50,
      side: THREE.FrontSide,
      depthWrite: false
    }));
    const waterDropMat = markShared(new THREE.MeshPhongMaterial({
      color: 0xe8fbff,
      emissive: 0x29b6f6,
      emissiveIntensity: 0.12,
      specular: 0xffffff,
      shininess: 210,
      envMap: waterEnvTex,
      reflectivity: 0.86,
      transparent: true,
      opacity: 0.66,
      depthWrite: false
    }));
    const waterGlintMat = markShared(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.76,
      depthWrite: false
    }));

    const JETS = 7;
    const splashProfile = (th, v) => {
      const raw = 0.5 + 0.5 * Math.cos(JETS * th);
      const spire = Math.pow(raw, 2.35);
      const frontBoost = 1.0 + 0.14 * Math.pow(0.5 + 0.5 * Math.cos(th), 2.5);
      const topY = (0.088 + 0.155 * spire) * frontBoost;
      const y = 0.010 + v * (topY - 0.010);
      const flare = Math.pow(v, 1.45) * (0.042 + 0.045 * spire);
      const r = 0.172 + flare;
      return { r, y, spire };
    };

    // 모바일 최적화 분할 수 (둘레 84 = 7봉우리×12, 세로 14) + 안팎 얇은 두께 굴절 쉘
    const sU = 84, sV = 14;
    const wPos = [], wIdx = [];
    for (let side = 0; side < 2; side++) {
      const dr = side === 0 ? 0.008 : -0.008;
      for (let iv = 0; iv <= sV; iv++) {
        const v = iv / sV;
        const thickScale = Math.sin((1 - v * 0.75) * Math.PI * 0.5);
        for (let iu = 0; iu <= sU; iu++) {
          const th = (iu / sU) * Math.PI * 2;
          const p = splashProfile(th, v);
          const rr = p.r + dr * thickScale;
          wPos.push(Math.sin(th) * rr, p.y, Math.cos(th) * rr);
        }
      }
    }
    const wStride = (sV + 1) * (sU + 1);
    for (let iv = 0; iv < sV; iv++) {
      for (let iu = 0; iu < sU; iu++) {
        const a = iv * (sU + 1) + iu, b = a + 1, c = a + (sU + 1), d = c + 1;
        wIdx.push(a, d, b, a, c, d);
        const a2 = wStride + a, b2 = wStride + b, c2 = wStride + c, d2 = wStride + d;
        wIdx.push(a2, b2, d2, a2, d2, c2);
      }
    }
    const waterSplashGeo = new THREE.BufferGeometry();
    waterSplashGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    waterSplashGeo.setIndex(wIdx);
    waterSplashGeo.computeVertexNormals();
    markShared(waterSplashGeo);

    const waterAccentsRoot = new THREE.Group();
    const edgePts = [];
    for (let iu = 0; iu < 84; iu++) {
      const th = (iu / 84) * Math.PI * 2;
      const p = splashProfile(th, 1.0);
      edgePts.push(new THREE.Vector3(Math.sin(th) * p.r, p.y, Math.cos(th) * p.r));
    }
    const edgeCurve = new THREE.CatmullRomCurve3(edgePts, true);
    waterAccentsRoot.add(new THREE.Mesh(new THREE.TubeGeometry(edgeCurve, 98, 0.011, 8, true), waterDropMat));

    const baseRipple1 = new THREE.Mesh(new THREE.TorusGeometry(0.180, 0.017, 12, 48), waterDropMat);
    baseRipple1.rotation.x = Math.PI / 2;
    baseRipple1.position.y = 0.014;
    waterAccentsRoot.add(baseRipple1);

    const baseRipple2 = new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.0085, 10, 48), waterDropMat);
    baseRipple2.rotation.x = Math.PI / 2;
    baseRipple2.position.y = 0.022;
    waterAccentsRoot.add(baseRipple2);

    const baseRipple3 = new THREE.Mesh(new THREE.TorusGeometry(0.278, 0.005, 8, 48), waterFrontMat);
    baseRipple3.rotation.x = Math.PI / 2;
    baseRipple3.position.y = 0.028;
    waterAccentsRoot.add(baseRipple3);

    const dropGeo = new THREE.SphereGeometry(1, 16, 12);
    for (let i = 0; i < JETS; i++) {
      const th = (i / JETS) * Math.PI * 2;
      const tip = splashProfile(th, 1.0);
      const sinA = Math.sin(th), cosA = Math.cos(th);
      const isFront = i === 0;

      const neck = new THREE.Mesh(dropGeo, waterDropMat);
      const nr = isFront ? 0.022 : 0.018;
      neck.scale.set(nr * 0.85, nr * 1.35, nr * 0.85);
      neck.position.set(sinA * (tip.r + 0.006), tip.y + 0.022, cosA * (tip.r + 0.006));
      waterAccentsRoot.add(neck);

      const pearlDrop = new THREE.Mesh(dropGeo, waterDropMat);
      const dr = isFront ? 0.029 : 0.023;
      pearlDrop.scale.set(dr, dr * 1.12, dr);
      pearlDrop.position.set(sinA * (tip.r + 0.018), tip.y + 0.068, cosA * (tip.r + 0.018));
      waterAccentsRoot.add(pearlDrop);

      const glint = new THREE.Mesh(dropGeo, waterGlintMat);
      glint.scale.setScalar(dr * 0.30);
      glint.position.set(sinA * (tip.r + 0.018) - 0.008, tip.y + 0.075, cosA * (tip.r + 0.018) + dr * 0.65);
      waterAccentsRoot.add(glint);
    }

    [-1.1, -0.55, 0.48, 1.05, 2.1, 3.5, 4.8].forEach((ang, idx) => {
      const b = new THREE.Mesh(dropGeo, waterDropMat);
      const bs = 0.011 + (idx % 3) * 0.004;
      b.scale.setScalar(bs);
      const rr = 0.235 + (idx % 2) * 0.038;
      b.position.set(Math.sin(ang) * rr, 0.045 + (idx % 3) * 0.028, Math.cos(ang) * rr);
      waterAccentsRoot.add(b);
    });

    const waterAccentEntries = window.Game.BatchUtils
      ? window.Game.BatchUtils.extractGroupTemplate(waterAccentsRoot)
      : waterAccentsRoot.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
    _markSharedEntries(waterAccentEntries);

    CuteCharacter._sharedLegendCrownResources = {
      marshEntries,
      marshAuraMat,
      goldStarMat,
      jellyEntries,
      jellyTentacleGeo,
      jellyTentTipGeo,
      jellyTentPinkMat,
      jellyTentLavMat,
      waterSplashGeo,
      waterBackMat,
      waterFrontMat,
      waterDropMat,
      waterGlintMat,
      waterAccentEntries,
      waterAuraMat,
      aquaStarMat
    };
    return CuteCharacter._sharedLegendCrownResources;
  }

  _buildHeadgear() {
    const THREE = window.THREE;
    this._clearGroup(this.headgearGroup);
    this.gogglesRig = null;
    this.haloRig = null;
    this.legendCrownRig = null;

    const hg = this._getEffectiveHeadgear();
    if (!hg || hg === 'none') return;

    if (hg === '__legend_crown_marsh' || hg === '__legend_crown_jelly' || hg === '__legend_crown_skip') {
      const res = this._ensureSharedLegendCrownResources();
      const hs = this.config.hairStyle || 'bob';
      const rig = new THREE.Group();
      const sparkles = [];
      const tentacles = [];
      let squishPivot = null;

      if (hg === '__legend_crown_marsh') {
        const aura = new THREE.Sprite(res.marshAuraMat);
        markShared(aura);
        if (aura.geometry) markShared(aura.geometry);
        aura.scale.set(1.16, 1.16, 1);
        aura.position.set(0, 0.27, -0.09);
        aura.renderOrder = 8;
        rig.add(aura);

        // 말랑말랑 모찌 탄성 흔들림용 피벗(바닥 고정, 부피 보존 스쿼시&스트레치!)
        squishPivot = new THREE.Group();
        for (let i = 0; i < res.marshEntries.length; i++) {
          const m = new THREE.Mesh(res.marshEntries[i].geo, res.marshEntries[i].mat);
          squishPivot.add(m);
        }
        rig.add(squishPivot);

        // 십자 별빛 반짝이 5개: 기존 크기의 약 6할(0.60배), 마시멜로 얼굴을 가리지 않는 바깥쪽·상단 배치
        const starSpecs = [
          [-0.42, 0.38, 0.16, 0.17 * 0.60],
          [0.43, 0.48, 0.15, 0.20 * 0.60],
          [0.14, 0.63, 0.14, 0.15 * 0.60],
          [-0.38, 0.15, 0.18, 0.12 * 0.60],
          [0.40, 0.18, 0.17, 0.13 * 0.60]
        ];
        for (let i = 0; i < starSpecs.length; i++) {
          const st = starSpecs[i];
          const sp = new THREE.Sprite(res.goldStarMat);
          markShared(sp);
          if (sp.geometry) markShared(sp.geometry);
          sp.position.set(st[0], st[1], st[2]);
          sp.scale.setScalar(st[3]);
          sp.renderOrder = 15;
          rig.add(sp);
          sparkles.push({ sprite: sp, baseY: st[1], baseScale: st[3], phase: i * 1.35 });
        }

        if (hs === 'dango') {
          rig.position.set(0, 0.506, 0.035);
          rig.rotation.set(0.06, 0, 0);
          rig.scale.setScalar(0.95);
        } else if (hs === 'apple') {
          rig.position.set(0, 0.466, 0.045);
          rig.rotation.set(0.08, 0, 0);
          rig.scale.setScalar(0.95);
        } else if (hs === 'fluffy') {
          rig.position.set(0, 0.418, 0.04);
          rig.rotation.set(0.07, 0, 0);
          rig.scale.setScalar(0.97);
        } else if (hs === 'twintail') {
          rig.position.set(0, 0.410, 0.04);
          rig.rotation.set(0.06, 0, 0);
          rig.scale.setScalar(0.95);
        } else {
          rig.position.set(0, 0.402, 0.04);
          rig.rotation.set(0.06, 0, 0);
          rig.scale.setScalar(0.97);
        }
      } else if (hg === '__legend_crown_jelly') {
        for (let i = 0; i < res.jellyEntries.length; i++) {
          const m = new THREE.Mesh(res.jellyEntries[i].geo, res.jellyEntries[i].mat);
          m.renderOrder = 6;
          rig.add(m);
        }

        // 밴드 아랫단 둘레 짧고 바깥으로 말린 분홍·연보라 리본 촉수 6가닥 (번갈아 배치 + 살랑임 피벗)
        for (let i = 0; i < 6; i++) {
          const th = ((i + 0.5) / 6) * Math.PI * 2;
          const mat = (i % 2 === 0) ? res.jellyTentPinkMat : res.jellyTentLavMat;
          const pivot = new THREE.Group();
          pivot.position.set(Math.sin(th) * 0.188, 0.012, Math.cos(th) * 0.188);
          pivot.rotation.y = th;
          const tentMesh = new THREE.Mesh(res.jellyTentacleGeo, mat);
          tentMesh.renderOrder = 6;
          const tipCap = new THREE.Mesh(res.jellyTentTipGeo, mat);
          tipCap.scale.set(1.12, 0.85, 1.0);
          tipCap.position.set(0, -0.046, 0.132);
          tipCap.renderOrder = 6;
          pivot.add(tentMesh, tipCap);
          rig.add(pivot);
          tentacles.push({ pivot, phase: i * 1.05 });
        }

        if (hs === 'dango') {
          rig.position.set(0, 0.576, 0.038);
          rig.rotation.set(0.07, 0, 0);
          rig.scale.setScalar(1.18);
        } else if (hs === 'apple') {
          rig.position.set(0, 0.512, 0.05);
          rig.rotation.set(0.10, 0, 0);
          rig.scale.setScalar(1.16);
        } else if (hs === 'fluffy') {
          rig.position.set(0, 0.468, 0.04);
          rig.rotation.set(0.08, 0, 0);
          rig.scale.setScalar(1.20);
        } else {
          rig.position.set(0, 0.456, 0.038);
          rig.rotation.set(0.07, 0, 0);
          rig.scale.setScalar(1.20);
        }
      } else {
        // __legend_crown_skip (머리카락 -> 물빛 광채 -> 물왕관 뒷면 -> 물왕관 앞면/파문 -> 물방울 -> 하이라이트/별빛 순서 고정!)
        const wAura = new THREE.Sprite(res.waterAuraMat);
        markShared(wAura);
        if (wAura.geometry) markShared(wAura.geometry);
        wAura.scale.set(0.96, 0.76, 1);
        wAura.position.set(0, 0.14, -0.05);
        wAura.renderOrder = 10;
        rig.add(wAura);

        const splashBack = new THREE.Mesh(res.waterSplashGeo, res.waterBackMat);
        splashBack.renderOrder = 11;
        const splashFront = new THREE.Mesh(res.waterSplashGeo, res.waterFrontMat);
        splashFront.renderOrder = 12;
        rig.add(splashBack, splashFront);

        for (let i = 0; i < res.waterAccentEntries.length; i++) {
          const entry = res.waterAccentEntries[i];
          const m = new THREE.Mesh(entry.geo, entry.mat);
          m.renderOrder = entry.mat === res.waterGlintMat ? 14 : (entry.mat === res.waterDropMat ? 13 : 12);
          rig.add(m);
        }

        const wStarSpecs = [
          [-0.27, 0.22, 0.16, 0.11 * 0.72],
          [0.28, 0.27, 0.15, 0.13 * 0.72],
          [0.04, 0.37, 0.18, 0.10 * 0.72],
          [-0.24, 0.11, 0.18, 0.09 * 0.72]
        ];
        for (let i = 0; i < wStarSpecs.length; i++) {
          const st = wStarSpecs[i];
          const sp = new THREE.Sprite(res.aquaStarMat);
          markShared(sp);
          if (sp.geometry) markShared(sp.geometry);
          sp.position.set(st[0], st[1], st[2]);
          sp.scale.setScalar(st[3]);
          sp.renderOrder = 15;
          rig.add(sp);
          sparkles.push({ sprite: sp, baseY: st[1], baseScale: st[3], phase: i * 1.55 });
        }

        if (hs === 'dango') {
          rig.position.set(0, 0.554, 0.045);
          rig.rotation.set(0.10, 0, 0);
          rig.scale.setScalar(1.24);
        } else if (hs === 'apple') {
          rig.position.set(0, 0.516, 0.06);
          rig.rotation.set(0.12, 0, 0);
          rig.scale.setScalar(1.22);
        } else if (hs === 'fluffy') {
          rig.position.set(0, 0.476, 0.055);
          rig.rotation.set(0.10, 0, 0);
          rig.scale.setScalar(1.26);
        } else {
          rig.position.set(0, 0.460, 0.05);
          rig.rotation.set(0.10, 0, 0);
          rig.scale.setScalar(1.26);
        }
      }

      this.legendCrownRig = { kind: hg, root: rig, sparkles, tentacles, squishPivot };
      this.headgearGroup.add(rig);
      return;
    }

    if (hg === 'halo') {
      // [v516] 바다천사 별빛링: 끊김 없는 64분할 슬림 샴페인 골드 단일 링 + 정면 4각 별빛 보석 + 바깥쪽 미세 별가루 공전 & 부유 모션
      const haloRoot = new THREE.Group();
      haloRoot.position.set(0, 0.68, -0.02);
      haloRoot.rotation.x = -0.10;

      const haloMat = new THREE.MeshPhongMaterial({
        color: '#ffeb99',
        emissive: '#f5b82e',
        emissiveIntensity: 0.44,
        specular: 0xffffff,
        shininess: 150
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.020, 20, 64), haloMat);
      ring.rotation.x = Math.PI / 2;
      haloRoot.add(ring);

      // 정면 중앙 4각 별빛 보석 + 진주 코어 (링 선을 끊지 않도록 앞쪽 외곽 세팅)
      const starGemMat = new THREE.MeshPhongMaterial({
        color: '#fffcf5',
        emissive: '#ffe082',
        emissiveIntensity: 0.55,
        specular: 0xffffff,
        shininess: 140
      });
      const gemGroup = new THREE.Group();
      gemGroup.position.set(0, 0.014, 0.312);
      const vDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), starGemMat);
      vDiamond.scale.set(0.45, 1.35, 0.45);
      const hDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), starGemMat);
      hDiamond.scale.set(1.25, 0.45, 0.45);
      const pearlCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 12, 12),
        new THREE.MeshPhongMaterial({ color: '#ffffff', emissive: '#fff9e6', emissiveIntensity: 0.35, specular: 0xffffff, shininess: 160 })
      );
      gemGroup.add(vDiamond, hDiamond, pearlCore);
      haloRoot.add(gemGroup);

      // 링 바깥쪽 미세 별가루 3개 공전 그룹 (반경 0.37 — 링과 절대 겹치지 않음)
      const sparkleOrbit = new THREE.Group();
      const dustMat = new THREE.MeshPhongMaterial({
        color: '#fff9d6',
        emissive: '#ffd166',
        emissiveIntensity: 0.50,
        specular: 0xffffff,
        shininess: 130
      });
      const starYs = [0.02, -0.015, 0.025];
      const stars = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const stMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.020, 0), dustMat);
        stMesh.position.set(Math.cos(a) * 0.37, starYs[i], Math.sin(a) * 0.37);
        sparkleOrbit.add(stMesh);
        stars.push({ mesh: stMesh, phase: i * 2.1 });
      }
      haloRoot.add(sparkleOrbit);

      this.haloRig = { root: haloRoot, baseY: 0.68, sparkleOrbit, stars };
      this.headgearGroup.add(haloRoot);
      return;
    }

    const hgCacheKey = hg === '__god_crown' ? `v772_royal_gold|${hg}` : `v708_coco|${hg}`;
    let tpl = _sharedHeadgearTemplateCache.get(hgCacheKey);
    if (!tpl) {
      const tmp = new THREE.Group();
      const isGoggles = hg === 'goggles';

      if (hg === 'cap') {
        // [v514] 시크 블랙 선글라스: 두상+헤어 표면(R≈0.525)에 1cm 간격으로 딱 밀착(hypot(0.335,0.418)=0.536) — 붕뜸·파묻힘 0%
        const sunglassWrap = new THREE.Group();
        sunglassWrap.position.set(0, 0.335, 0.418);
        sunglassWrap.rotation.x = -0.66;

        const frameMat = new THREE.MeshStandardMaterial({ color: '#16181f', roughness: 0.52, metalness: 0.04 });
        const silverMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.35 });
        const lensMat = new THREE.MeshStandardMaterial({
          color: '#0b0e14',
          roughness: 0.88,
          metalness: 0.0,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide
        });

        // 프레임 상단 일체형 블랙 브로우 바 & 중앙 노즈 브릿지
        const browBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.30, 8, 10), frameMat);
        browBar.rotation.z = Math.PI / 2;
        browBar.position.set(0, 0.095, 0.008);
        sunglassWrap.add(browBar);

        const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.075, 8), frameMat);
        noseBridge.rotation.z = Math.PI / 2;
        noseBridge.position.set(0, 0.022, 0.014);
        sunglassWrap.add(noseBridge);

        [-1, 1].forEach(dir => {
          const lensGroup = new THREE.Group();
          lensGroup.position.set(dir * 0.156, 0, 0);
          lensGroup.rotation.y = dir * 0.22;

          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.024, 12, 26), frameMat);
          rim.scale.set(1.12, 0.88, 1.05);
          lensGroup.add(rim);

          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.108, 22), lensMat);
          lens.scale.set(1.10, 0.86, 1.0);
          lens.position.z = 0.004;
          lensGroup.add(lens);

          // 바깥 상단 모서리 미니 실버 힌지 리벳
          const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.014, 0.022), silverMat);
          hinge.position.set(dir * 0.128, 0.044, -0.004);
          lensGroup.add(hinge);

          sunglassWrap.add(lensGroup);

          // 머리 옆 헤어라인에 밀착해 뒤로 감겨 들어가는 안경다리(템플)
          const temple = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.30, 6, 10), frameMat);
          temple.position.set(dir * 0.310, 0.024, -0.155);
          temple.rotation.set(Math.PI / 2 - 0.04, dir * 0.24, 0);
          sunglassWrap.add(temple);
        });

        tmp.add(sunglassWrap);

      } else if (hg === 'buckethat') {
        const hatMat = this._makeSoftMaterial('#c9b28a');
        const bandMat = this._makeSoftMaterial('#5c8d6b');
        const crownM = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.485, 0.32, 26), hatMat);
        crownM.position.set(0, 0.39, -0.02);
        crownM.rotation.x = -0.1;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.67, 0.05, 28), hatMat);
        brim.position.set(0, 0.25, 0);
        brim.rotation.x = -0.1;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.465, 0.48, 0.065, 26), bandMat);
        band.position.set(0, 0.30, -0.01);
        band.rotation.x = -0.1;
        tmp.add(crownM, brim, band);

      } else if (hg === 'sharkhat') {
        // 아기상어가 머리를 앙 무는 귀여운 인형 모자
        const blueMat = this._makeSoftMaterial('#7cc4ef');
        const bellyMat = this._makeSoftMaterial('#ffffff');
        const eyeMat = this._makeSoftMaterial('#2b2d42');
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.505, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), blueMat);
        dome.scale.set(1.05, 0.92, 1.1);
        dome.position.set(0, 0.11, -0.02);
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 14), blueMat);
        fin.scale.set(0.42, 1, 1);
        fin.position.set(0, 0.63, -0.1);
        fin.rotation.x = -0.4;
        tmp.add(dome, fin);
        for (let i = 0; i < 7; i++) {
          const a = -0.9 + i * 0.3;
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 6), bellyMat);
          tooth.position.set(Math.sin(a) * 0.49, 0.14, Math.cos(a) * 0.51);
          tooth.rotation.x = Math.PI;
          tmp.add(tooth);
        }
        [-1, 1].forEach(dir => {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), eyeMat);
          e.position.set(dir * 0.2, 0.43, 0.37);
          tmp.add(e);
        });

      } else if (hg === 'sprout') {
        const leafMat = this._makeSoftMaterial('#57cc99');
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.16, 8), leafMat);
        stem.position.set(0, 0.56, 0.02);
        tmp.add(stem);
        [-1, 1].forEach(dir => {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), leafMat);
          leaf.scale.set(1.2, 0.45, 0.7);
          leaf.position.set(dir * 0.09, 0.65, 0.02);
          leaf.rotation.z = dir * 0.45;
          tmp.add(leaf);
        });

      } else if (hg === 'ribbon') {
        // 머리 옆머리에 착 밀착되는 포근한 파스텔 클레이 리본핀 (공중에 떠 있는 물방울 구체 0개!)
        const bowGroup = new THREE.Group();
        bowGroup.position.set(-0.36, 0.28, 0.31);
        bowGroup.rotation.set(-0.18, -0.46, 0.34);

        const bowMat = this._makeSoftMaterial('#ff9eb5');
        const knotMat = this._makeSoftMaterial('#ffe5ec');
        [-1, 1].forEach((dir) => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), bowMat);
          wing.scale.set(1.25, 0.82, 0.46);
          wing.position.set(dir * 0.078, 0, 0);
          wing.rotation.z = -dir * 0.18;
          bowGroup.add(wing);
        });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), knotMat);
        knot.scale.set(0.95, 0.95, 0.68);
        knot.position.set(0, 0, 0.015);
        bowGroup.add(knot);
        tmp.add(bowGroup);

      } else if (hg === 'goggles') {
        const strapMat = this._makeSoftMaterial('#ffd166');
        const frameMat = this._makeSoftMaterial('#ffb703');
        const glassMat = new THREE.MeshPhongMaterial({
          color: '#90e0ef',
          emissive: '#144552',
          specular: 0xffffff,
          shininess: 100,
          transparent: true,
          opacity: 0.62
        });

        // 양옆 관자놀이와 뒤통수만 돌아 물안경 프레임 바깥 테두리(x=±0.285)에 연결되는 열린 곡선 스트랩 (수중 착용 시 눈 가림 0%!)
        const strapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.285, 0.0, 0.548),
          new THREE.Vector3(-0.465, 0.0, 0.365),
          new THREE.Vector3(-0.548, 0.0, 0.020),
          new THREE.Vector3(-0.435, 0.0, -0.435),
          new THREE.Vector3(0.0, 0.0, -0.585),
          new THREE.Vector3(0.435, 0.0, -0.435),
          new THREE.Vector3(0.548, 0.0, 0.020),
          new THREE.Vector3(0.465, 0.0, 0.365),
          new THREE.Vector3(0.285, 0.0, 0.548)
        ]);
        const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 32, 0.025, 10, false), strapMat);
        tmp.add(strap);

        [-0.165, 0.165].forEach(gx => {
          const dir = gx < 0 ? -1 : 1;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.033, 12, 24), frameMat);
          ring.position.set(gx, 0, 0.562);
          ring.rotation.y = dir * 0.14;
          tmp.add(ring);

          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.116, 20), glassMat);
          lens.position.set(gx, 0, 0.576);
          lens.rotation.y = dir * 0.14;
          tmp.add(lens);
        });

        // 양쪽 알을 연결하는 앞쪽 노즈 브릿지 (렌즈 뒤로 가로질러 앞머리에 묻히지 않도록 정면 배치)
        const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.065, 8, 10), frameMat);
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, 0.01, 0.588);
        tmp.add(bridge);

        const tubeMat = this._makeSoftMaterial('#4ecdc4');
        const tipMat = this._makeSoftMaterial('#ff758f');
        const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.35, 10, 14), tubeMat);
        tube.position.set(0.548, 0.12, 0.09);
        tube.rotation.z = -0.12;
        tmp.add(tube);

        const tubeTop = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), tipMat);
        tubeTop.position.set(0.572, 0.33, 0.09);
        tmp.add(tubeTop);

      } else if (hg === 'strawhat') {
        // 바닐라 곰돌이 베레모: 두상에 낮고 폭신하게 착 감기는 아틀리에풍 베레모 + 발그레 속귀 + 코코아 미니 리본 & 진주 단추
        const creamMat = this._makeSoftMaterial('#fff5e4');
        const caramelMat = this._makeSoftMaterial('#d4a373');
        const blushPinkMat = this._makeSoftMaterial('#ffc8d6');
        const cocoaMat = this._makeSoftMaterial('#7f4f24');
        const pearlMat = this._makeSoftMaterial('#fffdf9', { roughness: 0.22 });

        const beretWrap = new THREE.Group();
        beretWrap.position.set(0, 0, 0);
        beretWrap.rotation.set(-0.10, 0, -0.055);
        tmp.add(beretWrap);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.478, 0.068, 28), caramelMat);
        band.position.set(0, 0.205, -0.01);
        beretWrap.add(band);

        const beretDome = new THREE.Mesh(new THREE.SphereGeometry(0.485, 28, 20), creamMat);
        beretDome.scale.set(1.06, 0.38, 1.05);
        beretDome.position.set(-0.015, 0.275, -0.015);
        beretWrap.add(beretDome);

        const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.038, 8, 10), cocoaMat);
        stem.position.set(-0.02, 0.455, -0.02);
        stem.rotation.z = 0.32;
        beretWrap.add(stem);

        [-1, 1].forEach((dir) => {
          const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), caramelMat);
          outerEar.scale.set(1.06, 0.92, 0.52);
          outerEar.position.set(dir * 0.335, 0.395, 0.04);
          outerEar.rotation.z = -dir * 0.42;
          beretWrap.add(outerEar);

          const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), blushPinkMat);
          innerEar.scale.set(1.0, 0.88, 0.42);
          innerEar.position.set(dir * 0.335, 0.390, 0.078);
          innerEar.rotation.z = -dir * 0.42;
          beretWrap.add(innerEar);
        });

        // 앞쪽 시보리 밴드 옆 코코아 미니 리본 & 진주 브로치 포인트
        [-1, 1].forEach((dir) => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 10), cocoaMat);
          wing.scale.set(1.22, 0.76, 0.46);
          wing.position.set(0.21 + dir * 0.036, 0.22, 0.435);
          wing.rotation.y = 0.38;
          wing.rotation.z = -dir * 0.16;
          beretWrap.add(wing);
        });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), pearlMat);
        knot.position.set(0.21, 0.22, 0.452);
        beretWrap.add(knot);

      } else if (hg === 'flower') {
        // 🦌 루돌프 뿔모자: 포근한 시나몬 브라운 후드 돔 + 이마 정면 빨간 코 루돌프 얼굴 + 양옆 쫑긋 아기사슴 귀 + 입체 다크브라운 가지뿔
        const deerHoodMat = this._makeSoftMaterial('#b86b35');
        const muzzleCreamMat = this._makeSoftMaterial('#f7e4c8');
        const antlerMat = this._makeSoftMaterial('#4a2c18');
        const eyeMat = this._makeSoftMaterial('#261710');
        const shineMat = this._makeSoftMaterial('#ffffff', { roughness: 0.15 });
        const redNoseMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ef233c'),
          emissive: new THREE.Color('#d90429'),
          emissiveIntensity: 0.36,
          roughness: 0.22
        });

        // 1) 머리를 포근하게 감싸는 시나몬 브라운 루돌프 후드 돔 & 테두리 림
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.502, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), deerHoodMat);
        dome.scale.set(1.05, 0.91, 1.08);
        dome.position.set(0, 0.11, -0.02);
        tmp.add(dome);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.044, 12, 28), deerHoodMat);
        rim.rotation.x = Math.PI / 2 - 0.08;
        rim.position.set(0, 0.15, 0.01);
        tmp.add(rim);

        // 2) 후드 정면(이마) 위 귀여운 루돌프 얼굴: 크림빛 주둥이 + 반짝이는 빨간 코 + 초롱초롱 두 눈 (레퍼런스 2번 포인트)
        const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), muzzleCreamMat);
        muzzle.scale.set(1.38, 0.72, 0.52);
        muzzle.position.set(0, 0.25, 0.455);
        muzzle.rotation.x = -0.15;
        tmp.add(muzzle);

        const redNose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), redNoseMat);
        redNose.scale.set(1.12, 0.95, 0.95);
        redNose.position.set(0, 0.295, 0.505);
        tmp.add(redNose);

        const noseShine = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), shineMat);
        noseShine.position.set(-0.022, 0.318, 0.558);
        tmp.add(noseShine);

        [-1, 1].forEach(dir => {
          // 루돌프 후드 눈동자 & 하이라이트
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), eyeMat);
          eye.position.set(dir * 0.165, 0.325, 0.455);
          tmp.add(eye);

          const eyeShine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), shineMat);
          eyeShine.position.set(dir * 0.165 - 0.012, 0.338, 0.486);
          tmp.add(eyeShine);

          // 3) 양옆으로 쫑긋 뻗은 아기사슴 귀 (겉면 시나몬 브라운 + 안감 크림 베이지)
          const earGroup = new THREE.Group();
          earGroup.position.set(dir * 0.39, 0.38, 0.04);
          earGroup.rotation.z = -dir * 1.05;
          earGroup.rotation.y = dir * 0.18;

          const outerEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 8, 12), deerHoodMat);
          outerEar.scale.set(1.0, 1.0, 0.46);
          earGroup.add(outerEar);

          const innerEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.10, 6, 10), muzzleCreamMat);
          innerEar.scale.set(1.0, 1.0, 0.38);
          innerEar.position.set(0, 0, 0.022);
          earGroup.add(innerEar);
          tmp.add(earGroup);

          // 4) 머리 위로 늠름하고 귀엽게 뻗은 입체 다크브라운 가지뿔 (Main Antler + 가지 2개)
          const antlerGroup = new THREE.Group();
          antlerGroup.position.set(dir * 0.19, 0.51, 0.06);
          antlerGroup.rotation.z = -dir * 0.26;
          antlerGroup.rotation.x = 0.08;

          // 메인 기둥 뿔 (아래 기둥 + 위쪽 살짝 안으로 휜 끝단)
          const lowerStem = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.18, 8, 12), antlerMat);
          lowerStem.position.set(0, 0.08, 0);
          antlerGroup.add(lowerStem);

          const upperTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 8, 12), antlerMat);
          upperTip.position.set(dir * 0.035, 0.21, 0);
          upperTip.rotation.z = dir * 0.24;
          antlerGroup.add(upperTip);

          // 안쪽 작은 가지뿔 1
          const innerBranch = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.085, 8, 10), antlerMat);
          innerBranch.position.set(-dir * 0.052, 0.10, 0.01);
          innerBranch.rotation.z = dir * 0.72;
          antlerGroup.add(innerBranch);

          // 바깥·중간 가지뿔 2
          const midBranch = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 0.095, 8, 10), antlerMat);
          midBranch.position.set(-dir * 0.038, 0.185, 0.01);
          midBranch.rotation.z = dir * 0.65;
          antlerGroup.add(midBranch);

          tmp.add(antlerGroup);
        });

      } else if (hg === 'crown') {
        const shellMat = this._makeSoftMaterial('#ffafcc');
        const pearlMat = this._makeSoftMaterial('#fffcf2', { roughness: 0.2 });
        const crown = new THREE.Group();
        crown.position.set(0, 0.44, 0.16);

        [-0.14, 0, 0.14].forEach((cx, i) => {
          const sh = new THREE.Mesh(new THREE.SphereGeometry(i === 1 ? 0.12 : 0.09, 16, 12), shellMat);
          sh.scale.set(1, 1.15, 0.45);
          sh.position.set(cx, i === 1 ? 0.04 : 0, -Math.abs(cx) * 0.2);
          crown.add(sh);
        });
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 14), pearlMat);
        pearl.position.set(0, -0.02, 0.06);
        crown.add(pearl);
        tmp.add(crown);

      } else if (hg === 'sailorhat') {
        // 귀여운 하얀 마린 수병 베레모
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const navyMat = this._makeSoftMaterial('#2b59c3');
        const pomMat = this._makeSoftMaterial('#ff5964');

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.095, 24), navyMat);
        band.position.set(0, 0.37, -0.02);
        band.rotation.x = -0.12;
        tmp.add(band);

        const top = new THREE.Mesh(new THREE.SphereGeometry(0.40, 22, 16), whiteMat);
        top.scale.set(1.06, 0.44, 1.06);
        top.position.set(0, 0.45, -0.03);
        top.rotation.x = -0.12;
        tmp.add(top);

        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), pomMat);
        pom.position.set(0, 0.61, -0.05);
        tmp.add(pom);

      } else if (hg === 'froghat') {
        // 왕눈이 개구리모자: 연두색 둥근 후드 돔 위에 초롱초롱 큰 개구리 두 눈과 발그레한 볼터치!
        const frogGreen = this._makeSoftMaterial('#6ad47d');
        const creamMat = this._makeSoftMaterial('#f7fff2');
        const pupilMat = this._makeSoftMaterial('#222831');
        const blushMat = this._makeSoftMaterial('#ff9ebb');

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.502, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), frogGreen);
        dome.scale.set(1.05, 0.90, 1.08);
        dome.position.set(0, 0.11, -0.02);
        tmp.add(dome);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.042, 12, 28), frogGreen);
        rim.rotation.x = Math.PI / 2 - 0.08;
        rim.position.set(0, 0.14, 0.01);
        tmp.add(rim);

        [-1, 1].forEach(dir => {
          const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), frogGreen);
          eyeSocket.position.set(dir * 0.22, 0.51, 0.18);
          tmp.add(eyeSocket);

          const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), creamMat);
          eyeball.position.set(dir * 0.22, 0.52, 0.235);
          tmp.add(eyeball);

          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), pupilMat);
          pupil.position.set(dir * 0.21, 0.52, 0.33);
          tmp.add(pupil);

          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), creamMat);
          shine.position.set(dir * 0.21 - 0.025, 0.545, 0.375);
          tmp.add(shine);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), blushMat);
          cheek.scale.set(1.25, 0.72, 0.45);
          cheek.position.set(dir * 0.30, 0.31, 0.42);
          tmp.add(cheek);
        });

      } else if (hg === 'duckhat') {
        // 삐약 오리모자: 노란 아기오리 돔 모자에 주황 부리와 동그란 눈, 정수리 잔털!
        const duckMat = this._makeSoftMaterial('#ffe14d');
        const beakMat = this._makeSoftMaterial('#ff922b');
        const eyeMat = this._makeSoftMaterial('#2b2d42');
        const blushMat = this._makeSoftMaterial('#ff9ebb');

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.50, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), duckMat);
        dome.scale.set(1.05, 0.90, 1.08);
        dome.position.set(0, 0.11, -0.02);
        tmp.add(dome);

        const beak = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), beakMat);
        beak.scale.set(1.45, 0.42, 1.05);
        beak.position.set(0, 0.23, 0.49);
        beak.rotation.x = 0.12;
        tmp.add(beak);

        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 10), duckMat);
        tuft.position.set(0, 0.59, -0.02);
        tuft.rotation.z = 0.22;
        tmp.add(tuft);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), eyeMat);
          eye.position.set(dir * 0.19, 0.34, 0.44);
          tmp.add(eye);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), blushMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.28, 0.28, 0.41);
          tmp.add(cheek);
        });

      } else if (hg === 'catbeanie') {
        // 고양이 마린비니: 쫑긋 고양이 귀와 핑크 안감, 물고기 배지가 달린 니트 비니
        const knitMat = this._makeSoftMaterial('#72c5de');
        const cuffMat = this._makeSoftMaterial('#f4f8fc');
        const pinkMat = this._makeSoftMaterial('#ffafcc');
        const badgeMat = this._makeSoftMaterial('#ffd166');

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.50, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), knitMat);
        dome.scale.set(1.05, 0.91, 1.07);
        dome.position.set(0, 0.12, -0.02);
        tmp.add(dome);

        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.052, 12, 28), cuffMat);
        cuff.rotation.x = Math.PI / 2 - 0.08;
        cuff.position.set(0, 0.16, 0.01);
        tmp.add(cuff);

        const badge = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), badgeMat);
        badge.scale.set(1.35, 0.85, 0.5);
        badge.position.set(0.18, 0.19, 0.46);
        tmp.add(badge);

        [-1, 1].forEach(dir => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 14), knitMat);
          ear.position.set(dir * 0.28, 0.53, 0.04);
          ear.rotation.z = -dir * 0.32;
          tmp.add(ear);

          const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 12), pinkMat);
          inner.position.set(dir * 0.28, 0.51, 0.10);
          inner.rotation.z = -dir * 0.32;
          tmp.add(inner);
        });

      } else if (hg === 'bunnyears') {
        // 🦦 머리 위 아기해달 (v708 — 해변 수달 '코코' 정품 조형 직계 미니 버전!):
        // 캐릭터 정수리 위에 배를 깔고 찹쌀떡처럼 말랑포근하게 엎드려서(가랑이 꼬리 노출 0%!),
        // 턱 아래 모은 두 앞발로 진짜 부채꼴 살구코랄 가리비 조개를 꼭 쥐고 초롱초롱 올려다보는 아기해달 인형!
        const weldSphereNormals = (geo, segW, segH) => {
          const nAttr = geo && geo.attributes && geo.attributes.normal;
          const stride = segW + 1;
          if (!nAttr || nAttr.count !== stride * (segH + 1)) return geo;
          for (let iy = 1; iy < segH; iy++) {
            const i0 = iy * stride;
            const i1 = i0 + segW;
            const nx = nAttr.getX(i0) + nAttr.getX(i1);
            const ny = nAttr.getY(i0) + nAttr.getY(i1);
            const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
            const len = Math.hypot(nx, ny, nz) || 1;
            nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
            nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
          }
          for (const poleRow of [0, segH]) {
            let px = 0, py = 0, pz = 0;
            const base = poleRow * stride;
            for (let ix = 0; ix <= segW; ix++) {
              px += nAttr.getX(base + ix);
              py += nAttr.getY(base + ix);
              pz += nAttr.getZ(base + ix);
            }
            const plen = Math.hypot(px, py, pz) || 1;
            for (let ix = 0; ix <= segW; ix++) {
              nAttr.setXYZ(base + ix, px / plen, py / plen, pz / plen);
            }
          }
          nAttr.needsUpdate = true;
          return geo;
        };

        // 1) 코코와 동일한 1024x512 무왜곡 구면 베이크드 얼굴 텍스처 (톱니 경계선·Z-fighting 0%!)
        if (!_sharedHeadgearTemplateCache.has('__otter_head_mat_v708')) {
          const headTex = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => {
            const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
            bgGrad.addColorStop(0.00, '#be8764');
            bgGrad.addColorStop(0.46, '#b07856');
            bgGrad.addColorStop(1.00, '#9e6848');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, w, h);

            const cxp = w * 0.5;
            // 양 볼에서 턱 아래로 포근하게 이어지는 따뜻한 크림 바닐라 하관 마스크
            ctx.save();
            ctx.translate(cxp, 332);
            ctx.scale(1.56, 0.98);
            const maskGrad = ctx.createRadialGradient(0, -10, 18, 0, 0, 122);
            maskGrad.addColorStop(0.00, '#fffbf4');
            maskGrad.addColorStop(0.62, '#fdf1e3');
            maskGrad.addColorStop(0.85, 'rgba(250, 235, 218, 0.92)');
            maskGrad.addColorStop(0.95, 'rgba(212, 172, 142, 0.36)');
            maskGrad.addColorStop(1.00, 'rgba(176, 120, 86, 0.0)');
            ctx.fillStyle = maskGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 122, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 볼록 땅콩 주둥이(ω) 크림 하이라이트 쿠션 2개
            [-26, 26].forEach(ox => {
              const mzGrad = ctx.createRadialGradient(cxp + ox, 278, 3, cxp + ox, 278, 32);
              mzGrad.addColorStop(0.0, '#ffffff');
              mzGrad.addColorStop(0.68, 'rgba(255, 252, 246, 0.94)');
              mzGrad.addColorStop(1.0, 'rgba(255, 252, 246, 0.0)');
              ctx.fillStyle = mzGrad;
              ctx.beginPath();
              ctx.arc(cxp + ox, 278, 32, 0, Math.PI * 2);
              ctx.fill();
            });

            // 복숭아 수채화 볼터치 + 윤기 하이라이트
            [-94, 94].forEach((bx, idx) => {
              const dir = idx === 0 ? -1 : 1;
              const blGrad = ctx.createRadialGradient(cxp + bx, 268, 3, cxp + bx, 268, 38);
              blGrad.addColorStop(0.0, 'rgba(255, 130, 152, 0.66)');
              blGrad.addColorStop(0.58, 'rgba(255, 146, 164, 0.28)');
              blGrad.addColorStop(1.0, 'rgba(255, 146, 164, 0.0)');
              ctx.fillStyle = blGrad;
              ctx.beginPath();
              ctx.arc(cxp + bx, 268, 38, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
              ctx.beginPath();
              ctx.ellipse(cxp + bx - dir * 5, 262, 5.4, 2.9, dir * 0.3, 0, Math.PI * 2);
              ctx.fill();
            });

            // 뺨 곡면 밀착 섬세한 크림 수염 좌우 3가닥씩
            ctx.strokeStyle = 'rgba(255, 252, 246, 0.90)';
            ctx.lineWidth = 3.0;
            ctx.lineCap = 'round';
            [-1, 1].forEach(dir => {
              [-1, 0, 1].forEach(wi => {
                const sx = cxp + dir * 64;
                const sy = 278 + wi * 9;
                const ex = cxp + dir * 106;
                const ey = sy + wi * 5 + 3;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.quadraticCurveTo((sx + ex) * 0.5, sy - 2, ex, ey);
                ctx.stroke();
              });
            });

            // 순한 반달 눈썹 & 초롱초롱 에스프레소 보석 눈망울
            [-58, 58].forEach(ox => {
              const ex = cxp + ox;
              const ey = 236;
              ctx.strokeStyle = 'rgba(108, 66, 44, 0.75)';
              ctx.lineWidth = 4.6;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(ex, ey - 23, 13, 1.22 * Math.PI, 1.78 * Math.PI);
              ctx.stroke();

              ctx.fillStyle = '#241510';
              ctx.beginPath();
              ctx.ellipse(ex, ey, 19.5, 22.0, 0, 0, Math.PI * 2);
              ctx.fill();

              const irisG = ctx.createLinearGradient(ex, ey - 8, ex, ey + 18);
              irisG.addColorStop(0.0, '#2b1912');
              irisG.addColorStop(0.6, '#4d2e20');
              irisG.addColorStop(1.0, '#9c6244');
              ctx.fillStyle = irisG;
              ctx.beginPath();
              ctx.ellipse(ex, ey + 2.5, 14.8, 16.2, 0, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#1a0f0b';
              ctx.beginPath();
              ctx.ellipse(ex, ey + 0.5, 8.8, 9.8, 0, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(ex - 6.2, ey - 7.2, 7.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.beginPath();
              ctx.arc(ex + 6.0, ey + 6.8, 3.5, 0, Math.PI * 2);
              ctx.fill();
            });

            // 앙증맞은 'ω' 아기 해달 미소 입매 + 분홍 아랫입술 포인트
            const my = 282;
            ctx.fillStyle = '#f4978e';
            ctx.beginPath();
            ctx.ellipse(cxp, my + 3.4, 6.6, 4.4, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#4a2c1d';
            ctx.lineWidth = 4.8;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(cxp, 270);
            ctx.lineTo(cxp, my - 2);
            ctx.moveTo(cxp, my - 2);
            ctx.quadraticCurveTo(cxp - 12, my + 9.0, cxp - 26, my - 1.5);
            ctx.moveTo(cxp, my - 2);
            ctx.quadraticCurveTo(cxp + 12, my + 9.0, cxp + 26, my - 1.5);
            ctx.stroke();
          }, { anisotropy: 4 });

          const hMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: headTex,
            emissive: 0xffffff,
            emissiveMap: headTex,
            emissiveIntensity: 0.08,
            roughness: 0.48,
            metalness: 0.0
          });
          if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
            window.Game.applyPastelRimShader(hMat, { warmSkin: true, rimColor: '#fff5e8', rimStrength: 0.18, shadowLift: 0.52 });
          }

          const scTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0.00, '#fffaf4');
            g.addColorStop(0.35, '#ffd0dc');
            g.addColorStop(0.76, '#ff8fab');
            g.addColorStop(1.00, '#f48498');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
            for (let x = 0; x < w; x += 2) {
              const wave = Math.cos(((x / w) * 2 - 1) * 6 * Math.PI);
              ctx.fillStyle = wave >= 0
                ? `rgba(255, 255, 255, ${(wave * 0.48).toFixed(2)})`
                : `rgba(196, 82, 112, ${(-wave * 0.22).toFixed(2)})`;
              ctx.fillRect(x, 0, 2, h);
            }
          });
          const sMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: scTex,
            emissive: 0xffe5ec,
            emissiveIntensity: 0.14,
            roughness: 0.34,
            metalness: 0.04,
            side: THREE.DoubleSide
          });
          if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
            window.Game.applyPastelRimShader(sMat, { rimColor: '#ffffff', rimStrength: 0.22, shadowLift: 0.55 });
          }

          markShared(hMat);
          markShared(sMat);
          if (hMat.map) markShared(hMat.map);
          if (sMat.map) markShared(sMat.map);
          _sharedHeadgearTemplateCache.set('__otter_head_mat_v708', { hMat, sMat });
        }

        const { hMat: otterHeadMat, sMat: otterScallopMat } = _sharedHeadgearTemplateCache.get('__otter_head_mat_v708');
        const furMat = this._makeSoftMaterial('#a8704e', { roughness: 0.50 });
        const darkFootMat = this._makeSoftMaterial('#935e40', { roughness: 0.50 });
        const creamBellyMat = this._makeSoftMaterial('#fdf1e3', { roughness: 0.52 });
        const innerEarMat = this._makeSoftMaterial('#e5ad98', { roughness: 0.52 });
        const noseMat = this._makeSoftMaterial('#2e1a12', { roughness: 0.24 });
        const padPinkMat = this._makeSoftMaterial('#ffa6c1', { roughness: 0.40 });

        const otterRoot = new THREE.Group();

        // 2) 정수리 곡면 위에 배를 깔고 찹쌀떡처럼 말랑포동하게 엎드린 몸통 (꼬리는 뒤통수 쪽에 있어 앞쪽 노출 0%!)
        const loafBodyGeo = weldSphereNormals(new THREE.SphereGeometry(0.148, 28, 20), 28, 20);
        const loafBody = new THREE.Mesh(loafBodyGeo, furMat);
        loafBody.scale.set(1.22, 0.72, 1.38);
        loafBody.position.set(0, 0.068, -0.065);
        loafBody.rotation.x = 0.10;
        otterRoot.add(loafBody);

        // 앞가슴 아래쪽 포근한 우유 크림 패치
        const chestCream = new THREE.Mesh(weldSphereNormals(new THREE.SphereGeometry(0.112, 20, 14), 20, 14), creamBellyMat);
        chestCream.scale.set(1.10, 0.62, 0.96);
        chestCream.position.set(0, 0.056, 0.045);
        otterRoot.add(chestCream);

        // 뒤통수 쪽으로 포근히 감겨 내려가는 납작 통통 해달 꼬리 (z = -0.26 뒤쪽!)
        const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.10, 8, 12), furMat);
        tailMesh.scale.set(1.18, 1.0, 0.62);
        tailMesh.position.set(0, 0.036, -0.265);
        tailMesh.rotation.x = Math.PI * 0.36;
        otterRoot.add(tailMesh);

        // 몸통 뒤쪽 양옆으로 빼꼼 나온 아담하고 통통한 뒷발 2개
        const hindGeo = weldSphereNormals(new THREE.SphereGeometry(0.046, 14, 12), 14, 12);
        [-1, 1].forEach(side => {
          const hFoot = new THREE.Mesh(hindGeo, darkFootMat);
          hFoot.scale.set(1.10, 0.62, 1.25);
          hFoot.position.set(side * 0.148, 0.038, -0.145);
          hFoot.rotation.y = side * 0.38;
          otterRoot.add(hFoot);
        });

        // 3) 2등신 통통 모찌 아기 수달 머리 (코코와 동일한 땅콩 주둥이 볼륨 스컬프팅 + 고개를 살짝 들어 인게임 하이앵글 카메라와 아이컨택!)
        const headGrp = new THREE.Group();
        headGrp.position.set(0, 0.146, 0.072);
        headGrp.rotation.x = -0.16; // 인게임 하이앵글(위에서 내려다보는 시점)과 정면 모두에서 얼굴이 초롱초롱 마주 보이는 각도!
        otterRoot.add(headGrp);

        const rHead = 0.152;
        const headGeo = new THREE.SphereGeometry(rHead, 40, 30, -Math.PI * 0.5, Math.PI * 2);
        {
          const pos = headGeo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            let vx = pos.getX(i);
            let vy = pos.getY(i);
            let vz = pos.getZ(i);
            const nx = vx / rHead;
            const ny = vy / rHead;
            const nz = vz / rHead;

            const cheek = Math.exp(-Math.pow((ny + 0.22) / 0.38, 2)) * Math.max(0, nz + 0.30);
            const chinTuck = ny < 0 ? (1.0 - Math.pow(-ny, 1.45) * 0.10) : 1.0;
            vx *= (1.12 + cheek * 0.14);
            vy *= 0.91 * chinTuck;
            vz *= (0.97 + cheek * 0.05);

            if (nz > 0.20) {
              const uNz = (nz - 0.20) / 0.80;
              const peanut = (Math.exp(-Math.pow((nx - 0.13) / 0.19, 2)) + Math.exp(-Math.pow((nx + 0.13) / 0.19, 2))) * 0.72;
              const snoutEnv = peanut * Math.exp(-Math.pow((ny + 0.17) / 0.22, 2)) * Math.pow(uNz, 1.2);
              vz += snoutEnv * 0.016;
            }
            pos.setXYZ(i, vx, vy, vz);
          }
          headGeo.computeVertexNormals();
          weldSphereNormals(headGeo, 40, 30);
        }
        const headMesh = new THREE.Mesh(headGeo, otterHeadMat);
        headGrp.add(headMesh);

        // 앙증맞은 다크초코 단추 코
        const noseMesh = new THREE.Mesh(weldSphereNormals(new THREE.SphereGeometry(0.017, 16, 12), 16, 12), noseMat);
        noseMesh.scale.set(1.24, 0.82, 0.58);
        noseMesh.position.set(0, -0.008, 0.163);
        noseMesh.rotation.x = 0.08;
        headGrp.add(noseMesh);

        // 머리 양옆에 아담하고 동글동글하게 붙은 수달 귀
        [-1, 1].forEach(side => {
          const earGroup = new THREE.Group();
          earGroup.position.set(side * 0.158, 0.042, -0.010);
          earGroup.rotation.z = side * -0.30;
          earGroup.rotation.y = side * 0.24;
          headGrp.add(earGroup);

          const earOuter = new THREE.Mesh(weldSphereNormals(new THREE.SphereGeometry(0.032, 14, 10), 14, 10), furMat);
          earOuter.scale.set(0.90, 0.96, 0.56);
          earGroup.add(earOuter);

          const earInner = new THREE.Mesh(weldSphereNormals(new THREE.SphereGeometry(0.020, 12, 10), 12, 10), innerEarMat);
          earInner.scale.set(0.84, 0.88, 0.42);
          earInner.position.set(0, -0.002, 0.011);
          earGroup.add(earInner);
        });

        // 4) 턱 바로 아래 두 찹쌀떡 앞발 사이에 소중히 모아 쥔 진짜 3D 부채꼴 가리비 조개 (코코 buildCocoScallopGeo 축소판!)
        const buildMiniScallopGeo = () => {
          const nRad = 14;
          const nAng = 28;
          const stride = nAng + 1;
          const layerVerts = (nRad + 1) * stride;
          const positions = new Float32Array(layerVerts * 2 * 3);
          const uvs = new Float32Array(layerVerts * 2 * 2);
          const indices = [];
          const sc = 0.48;

          for (let iu = 0; iu <= nRad; iu++) {
            const u = iu / nRad;
            for (let iv = 0; iv <= nAng; iv++) {
              const v = (iv / nAng) * 2 - 1;
              const az = v * 1.12;
              const ear = (u < 0.24 && Math.abs(v) > 0.72) ? 0.14 * Math.sin((u / 0.24) * Math.PI) : 0;
              const scallopWave = 1.0 + 0.052 * Math.pow(u, 1.4) * Math.cos(v * 6 * Math.PI);
              const fanR = (0.028 + 0.162 * u) * (0.76 + 0.24 * Math.cos(v * Math.PI * 0.5) + ear) * scallopWave * sc;
              const px = Math.sin(az) * fanR * 1.08;
              const py = Math.cos(az) * fanR - 0.088 * sc;
              const domeZ = Math.sin(u * Math.PI * 0.85) * (1 - 0.22 * v * v) * 0.034 * sc;
              const fluteZ = Math.sin(u * Math.PI * 0.90) * (0.006 + 0.010 * u) * Math.cos(v * 6 * Math.PI) * sc;
              const thick = 0.020 * (1 - 0.30 * u) * sc;

              const iF = iu * stride + iv;
              const iB = layerVerts + iF;
              positions[iF * 3] = px;
              positions[iF * 3 + 1] = py;
              positions[iF * 3 + 2] = domeZ + fluteZ + thick * 0.5;
              positions[iB * 3] = px;
              positions[iB * 3 + 1] = py;
              positions[iB * 3 + 2] = domeZ * 0.3 - thick * 0.7;

              const uTex = (v + 1) * 0.5;
              uvs[iF * 2] = uTex;
              uvs[iF * 2 + 1] = u;
              uvs[iB * 2] = uTex;
              uvs[iB * 2 + 1] = u;
            }
          }
          for (let iu = 0; iu < nRad; iu++) {
            for (let iv = 0; iv < nAng; iv++) {
              const a = iu * stride + iv;
              const b = a + 1;
              const c = a + stride;
              const d = c + 1;
              indices.push(a, b, c, b, d, c);
              const ba = layerVerts + a;
              const bb = layerVerts + b;
              const bc = layerVerts + c;
              const bd = layerVerts + d;
              indices.push(ba, bc, bb, bb, bc, bd);
            }
          }
          for (let iv = 0; iv < nAng; iv++) {
            const ft0 = nRad * stride + iv;
            const ft1 = ft0 + 1;
            const fb0 = layerVerts + ft0;
            const fb1 = fb0 + 1;
            indices.push(ft0, fb0, ft1, ft1, fb0, fb1);
            const ht0 = iv;
            const ht1 = iv + 1;
            const hb0 = layerVerts + ht0;
            const hb1 = hb0 + 1;
            indices.push(ht0, ht1, hb0, ht1, hb1, hb0);
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
          geo.setIndex(indices);
          geo.computeVertexNormals();
          return geo;
        };

        const clamMesh = new THREE.Mesh(buildMiniScallopGeo(), otterScallopMat);
        clamMesh.position.set(0, 0.055, 0.196);
        clamMesh.rotation.x = -0.32;
        otterRoot.add(clamMesh);

        // 조개 양옆을 포근히 모아 쥔 찹쌀떡 앞발 2개
        const frontArmGeo = new THREE.CapsuleGeometry(0.028, 0.055, 8, 12);
        const frontPawGeo = weldSphereNormals(new THREE.SphereGeometry(0.034, 14, 12), 14, 12);
        [-1, 1].forEach(side => {
          const arm = new THREE.Mesh(frontArmGeo, furMat);
          arm.position.set(side * 0.098, 0.058, 0.132);
          arm.rotation.set(Math.PI * 0.40, -side * 0.45, side * 0.42);
          otterRoot.add(arm);

          const paw = new THREE.Mesh(frontPawGeo, furMat);
          paw.scale.set(1.06, 0.84, 1.12);
          paw.position.set(side * 0.068, 0.052, 0.184);
          otterRoot.add(paw);
        });

        tmp.add(otterRoot);

      } else if (hg === '__god_crown') {
        // [v772] 부드러운 5아치 곡선 로열 샴페인골드 치비 왕관 (envMap 없는 해변 씬에서도 화사한 허니·샴페인골드, 저폴리 원뿔 폐기 + 둥근 곡선 골드 림 + 벨벳 쿠션 + 카보숑 보석)
        const goldMat = new THREE.MeshStandardMaterial({
          color: '#ffd65c',
          emissive: '#d68a14',
          emissiveIntensity: 0.22,
          roughness: 0.30,
          metalness: 0.05,
          side: THREE.DoubleSide
        });
        const goldTrimMat = new THREE.MeshStandardMaterial({
          color: '#ffe580',
          emissive: '#e09618',
          emissiveIntensity: 0.26,
          roughness: 0.24,
          metalness: 0.06
        });
        if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
          window.Game.applyPastelRimShader(goldMat, { warmSkin: true, rimColor: '#fffbe2', rimStrength: 0.28, shadowLift: 0.66 });
          window.Game.applyPastelRimShader(goldTrimMat, { warmSkin: true, rimColor: '#ffffff', rimStrength: 0.32, shadowLift: 0.70 });
        }
        const velvetMat = this._makeSoftMaterial('#d93860', {
          roughness: 0.72,
          metalness: 0.0,
          emissiveIntensity: 0.16
        });
        const pearlMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: '#fff4d6',
          emissiveIntensity: 0.26,
          roughness: 0.20,
          metalness: 0.0
        });
        if (window.Game && typeof window.Game.applyPastelRimShader === 'function') {
          window.Game.applyPastelRimShader(pearlMat, { warmSkin: true, rimColor: '#ffffff', rimStrength: 0.24, shadowLift: 0.72 });
        }
        const rubyMat = new THREE.MeshPhongMaterial({
          color: '#ff4d7a',
          emissive: '#c81d4e',
          emissiveIntensity: 0.28,
          specular: 0xffffff,
          shininess: 180
        });
        const aquaGemMat = new THREE.MeshPhongMaterial({
          color: '#56ccf2',
          emissive: '#0284c7',
          emissiveIntensity: 0.26,
          specular: 0xffffff,
          shininess: 180
        });

        const crownRoot = new THREE.Group();

        // 부드럽게 꽃봉오리처럼 벌어지는 연속 5아치 로열 곡선 벽면
        const crownProfile = (th, v) => {
          const wave = Math.pow(0.5 + 0.5 * Math.cos(5 * th), 1.55);
          const frontBoost = 1.0 + 0.12 * Math.pow(0.5 + 0.5 * Math.cos(th), 3.0);
          const topY = (0.095 + 0.118 * wave) * frontBoost;
          const y = 0.018 + v * (topY - 0.018);
          const flare = 0.048 * Math.pow(v, 1.35);
          const r = 0.168 + flare;
          return { r, y };
        };
        const cU = 75, cV = 12;
        const cPos = [], cIdx = [];
        for (let iv = 0; iv <= cV; iv++) {
          const v = iv / cV;
          for (let iu = 0; iu <= cU; iu++) {
            const th = (iu / cU) * Math.PI * 2;
            const p = crownProfile(th, v);
            cPos.push(Math.sin(th) * p.r, p.y, Math.cos(th) * p.r);
          }
        }
        for (let iv = 0; iv < cV; iv++) {
          for (let iu = 0; iu < cU; iu++) {
            const a = iv * (cU + 1) + iu, b = a + 1, c = a + (cU + 1), d = c + 1;
            cIdx.push(a, d, b, a, c, d);
          }
        }
        const wallGeo = new THREE.BufferGeometry();
        wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
        wallGeo.setIndex(cIdx);
        wallGeo.computeVertexNormals();
        crownRoot.add(new THREE.Mesh(wallGeo, goldMat));

        // 5아치 물결 꼭대기를 부드럽고 도톰하게 감싸는 연속 골드 튜브 림 (종이처럼 얇은 테두리 제거)
        const crestPts = [];
        for (let iu = 0; iu < 60; iu++) {
          const th = (iu / 60) * Math.PI * 2;
          const p = crownProfile(th, 1.0);
          crestPts.push(new THREE.Vector3(Math.sin(th) * p.r, p.y, Math.cos(th) * p.r));
        }
        const crestCurve = new THREE.CatmullRomCurve3(crestPts, true);
        crownRoot.add(new THREE.Mesh(new THREE.TubeGeometry(crestCurve, 75, 0.0125, 8, true), goldTrimMat));

        // 하단 도톰한 샴페인 골드 림 + 중간 장식 테두리
        const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(0.171, 0.020, 12, 36), goldTrimMat);
        bottomRim.rotation.x = Math.PI / 2;
        bottomRim.position.set(0, 0.019, 0);
        crownRoot.add(bottomRim);

        const midTrim = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.0085, 10, 36), goldTrimMat);
        midTrim.rotation.x = Math.PI / 2;
        midTrim.position.set(0, 0.072, 0);
        crownRoot.add(midTrim);

        // 내부 포근한 베리 로즈 벨벳 쿠션 돔
        const cushion = new THREE.Mesh(
          new THREE.SphereGeometry(0.164, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
          velvetMat
        );
        cushion.scale.set(1.0, 0.86, 1.0);
        cushion.position.set(0, 0.032, 0);
        crownRoot.add(cushion);

        // 5개 곡선 아치 꼭대기 받침 컵 + 둥근 크림 진주 + 하단 밴드 카보숑 보석 세팅 (i=0 정면 z+)
        const cupGeo = new THREE.TorusGeometry(0.016, 0.0055, 8, 16);
        const beadGeo = new THREE.SphereGeometry(1, 14, 10);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const isFront = i === 0;
          const sinA = Math.sin(a);
          const cosA = Math.cos(a);
          const tip = crownProfile(a, 1.0);

          const cup = new THREE.Mesh(cupGeo, goldTrimMat);
          cup.rotation.x = Math.PI / 2;
          cup.position.set(sinA * tip.r, tip.y + 0.008, cosA * tip.r);
          crownRoot.add(cup);

          const pearl = new THREE.Mesh(beadGeo, pearlMat);
          pearl.scale.setScalar(isFront ? 0.029 : 0.024);
          pearl.position.set(sinA * tip.r, tip.y + (isFront ? 0.024 : 0.021), cosA * tip.r);
          crownRoot.add(pearl);

          const gemR = 0.181;
          const bezel = new THREE.Mesh(new THREE.TorusGeometry(isFront ? 0.026 : 0.020, 0.0065, 8, 16), goldTrimMat);
          bezel.scale.set(0.92, 1.12, 1.0);
          bezel.position.set(sinA * gemR, 0.048, cosA * gemR);
          bezel.rotation.y = a;
          crownRoot.add(bezel);

          const gemMat = isFront ? rubyMat : (i % 2 === 1 ? aquaGemMat : pearlMat);
          const gem = new THREE.Mesh(beadGeo, gemMat);
          gem.scale.set(isFront ? 0.023 : 0.017, isFront ? 0.028 : 0.021, 0.014);
          gem.position.set(sinA * (gemR + 0.005), 0.048, cosA * (gemR + 0.005));
          gem.rotation.y = a;
          crownRoot.add(gem);
        }

        // 하단 밴드 둘레 섬세한 골드 구슬 포인트 15개
        for (let bi = 0; bi < 15; bi++) {
          if (bi % 3 === 0) continue;
          const ba = (bi / 15) * Math.PI * 2;
          const stud = new THREE.Mesh(beadGeo, goldTrimMat);
          stud.scale.setScalar(0.0085);
          stud.position.set(Math.sin(ba) * 0.184, 0.048, Math.cos(ba) * 0.184);
          crownRoot.add(stud);
        }

        tmp.add(crownRoot);
      }

      const entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      _markSharedEntries(entries);
      tpl = { isGoggles, entries };
      _sharedHeadgearTemplateCache.set(hgCacheKey, tpl);
    }

    if (tpl.isGoggles) {
      const rig = new THREE.Group();
      for (let i = 0; i < tpl.entries.length; i++) {
        rig.add(new THREE.Mesh(tpl.entries[i].geo, tpl.entries[i].mat));
      }
      rig.position.set(0, -0.02, 0.046);
      rig.rotation.x = -0.38;
      this.gogglesRig = rig;
      this.headgearGroup.add(rig);
    } else if (hg === '__god_crown') {
      const crownRig = new THREE.Group();
      for (let i = 0; i < tpl.entries.length; i++) {
        crownRig.add(new THREE.Mesh(tpl.entries[i].geo, tpl.entries[i].mat));
      }
      const hs = this.config.hairStyle || 'bob';
      if (hs === 'dango') {
        crownRig.position.set(0, 0.515, 0.055);
        crownRig.rotation.set(0.11, 0, 0);
        crownRig.scale.setScalar(1.04);
      } else if (hs === 'apple') {
        crownRig.position.set(0, 0.486, 0.085);
        crownRig.rotation.set(0.16, 0, 0);
        crownRig.scale.setScalar(1.02);
      } else if (hs === 'fluffy') {
        crownRig.position.set(0, 0.464, 0.032);
        crownRig.rotation.set(0.08, 0, 0);
        crownRig.scale.setScalar(1.06);
      } else {
        crownRig.position.set(0, 0.452, 0.025);
        crownRig.rotation.set(0.07, 0, 0);
        crownRig.scale.setScalar(1.06);
      }
      this.headgearGroup.add(crownRig);
    } else if (hg === 'bunnyears') {
      const otterRig = new THREE.Group();
      for (let i = 0; i < tpl.entries.length; i++) {
        otterRig.add(new THREE.Mesh(tpl.entries[i].geo, tpl.entries[i].mat));
      }
      const hs = this.config.hairStyle || 'bob';
      if (hs === 'dango') {
        otterRig.position.set(0, 0.592, 0.05);
        otterRig.rotation.set(0.08, 0, 0);
      } else if (hs === 'apple') {
        otterRig.position.set(0, 0.455, 0.17);
        otterRig.rotation.set(0.22, 0, 0);
      } else if (hs === 'fluffy') {
        otterRig.position.set(0, 0.482, 0.06);
        otterRig.rotation.set(0.08, 0, 0);
      } else {
        otterRig.position.set(0, 0.460, 0.04);
        otterRig.rotation.set(0.06, 0, 0);
      }
      otterRig.scale.setScalar(1.08);
      this.headgearGroup.add(otterRig);
    } else {
      for (let i = 0; i < tpl.entries.length; i++) {
        this.headgearGroup.add(new THREE.Mesh(tpl.entries[i].geo, tpl.entries[i].mat));
      }
    }
  }

  _buildFloatieAndFins() {
    const THREE = window.THREE;
    this._clearGroup(this.floatieGroup);
    this._clearGroup(this.leftFinGroup);
    this._clearGroup(this.rightFinGroup);
    this.angelWingRig = null;
    this.balloonBunchRig = null;

    const fl = this.config.floatie;
    if (!fl || fl === 'none') return;

    // [v695] 동적 피벗 애니메이션 전용 등 장비 2종 (clamfloat 별지기 여행배낭과 등불 · angelwings 실시간 날갯짓 아기천사 날개)
    if (fl === 'clamfloat') {
      const packRoot = new THREE.Group();
      packRoot.position.set(0, 0.14, -0.36);
      packRoot.rotation.x = -0.10;

      const indigoBodyMat = this._makeSoftMaterial('#3b2667', { roughness: 0.48 });
      const indigoFlapMat = this._makeSoftMaterial('#4c3282', { roughness: 0.44 });
      const indigoPocketMat = this._makeSoftMaterial('#2d1b52', { roughness: 0.52 });
      const leatherStrapMat = this._makeSoftMaterial('#8d5b38', { roughness: 0.52 });
      const bedrollMat = this._makeSoftMaterial('#f3e5ab', { roughness: 0.62 });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#e9c46a',
        emissive: '#b07d2b',
        emissiveIntensity: 0.16,
        roughness: 0.28,
        metalness: 0.46
      });
      const amberGlassMat = new THREE.MeshPhongMaterial({
        color: '#ffe8a3',
        emissive: '#ff9e00',
        emissiveIntensity: 0.42,
        specular: 0xffffff,
        shininess: 130,
        transparent: true,
        opacity: 0.76,
        depthWrite: false
      });
      const starGlowCoreMat = new THREE.MeshStandardMaterial({
        color: '#fff8d6',
        emissive: '#ffb703',
        emissiveIntensity: 0.85,
        roughness: 0.16,
        metalness: 0.05
      });

      // 1) 진한 밤보라-인디고 여행자 미니 배낭 본체 (폭 0.34, 높이 0.36, 두께 0.20)
      if (!window.Game._v695TravelPackBodyGeo) {
        const wHalf = 0.142;
        const hHalf = 0.152;
        const rCorner = 0.055;
        const ps = new THREE.Shape();
        ps.moveTo(-wHalf + rCorner, -hHalf);
        ps.lineTo(wHalf - rCorner, -hHalf);
        ps.quadraticCurveTo(wHalf, -hHalf, wHalf, -hHalf + rCorner);
        ps.lineTo(wHalf, hHalf - rCorner);
        ps.quadraticCurveTo(wHalf, hHalf, wHalf - rCorner, hHalf);
        ps.lineTo(-wHalf + rCorner, hHalf);
        ps.quadraticCurveTo(-wHalf, hHalf, -wHalf, hHalf - rCorner);
        ps.lineTo(-wHalf, -hHalf + rCorner);
        ps.quadraticCurveTo(-wHalf, -hHalf, -wHalf + rCorner, -hHalf);
        const pg = new THREE.ExtrudeGeometry(ps, {
          depth: 0.145,
          bevelEnabled: true,
          bevelThickness: 0.028,
          bevelSize: 0.028,
          bevelSegments: 3
        });
        pg.center();
        window.Game._v695TravelPackBodyGeo = pg;
      }

      const packBody = new THREE.Mesh(window.Game._v695TravelPackBodyGeo, indigoBodyMat);
      packBody.position.set(0, -0.015, -0.02);
      packRoot.add(packBody);

      // 상단 라운드 덮개 플랩 + 중앙 황동 별 엠블럼
      const topFlap = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 12), indigoFlapMat);
      topFlap.scale.set(1.02, 0.54, 0.66);
      topFlap.position.set(0, 0.105, -0.03);
      packRoot.add(topFlap);

      const flapEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), brassMat);
      flapEmblem.scale.set(1.0, 1.0, 0.45);
      flapEmblem.position.set(0, 0.085, -0.142);
      packRoot.add(flapEmblem);

      // 하단 보조 포켓
      const subPocket = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), indigoPocketMat);
      subPocket.scale.set(1.16, 0.68, 0.44);
      subPocket.position.set(0, -0.085, -0.115);
      packRoot.add(subPocket);

      // 좌·우 세로 가죽 스트랩 2줄 & 샴페인 황동 버클 2개 & 캐릭터 어깨끈
      const vStrapGeo = new THREE.CapsuleGeometry(0.015, 0.22, 6, 10);
      const buckleGeo = new THREE.TorusGeometry(0.023, 0.0065, 8, 16);
      const shoulderStrapGeo = new THREE.TorusGeometry(0.205, 0.020, 8, 20);
      [-1, 1].forEach((dir) => {
        const vStrap = new THREE.Mesh(vStrapGeo, leatherStrapMat);
        vStrap.scale.set(1.0, 1.0, 0.55);
        vStrap.position.set(dir * 0.086, 0.005, -0.132);
        packRoot.add(vStrap);

        const buckle = new THREE.Mesh(buckleGeo, brassMat);
        buckle.position.set(dir * 0.086, -0.032, -0.145);
        packRoot.add(buckle);

        const shStrap = new THREE.Mesh(shoulderStrapGeo, leatherStrapMat);
        shStrap.position.set(dir * 0.15, 0.01, 0.20);
        shStrap.rotation.y = Math.PI * 0.5;
        shStrap.scale.set(0.95, 1.12, 1.0);
        packRoot.add(shStrap);
      });

      // 배낭 꼭대기 크림베이지 여행 담요 / 성좌 지도 롤
      const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.30, 14), bedrollMat);
      bedroll.rotation.z = Math.PI * 0.5;
      bedroll.position.set(0, 0.205, -0.015);
      packRoot.add(bedroll);

      const rollCapGeo = new THREE.CylinderGeometry(0.040, 0.040, 0.306, 12);
      const rollSpiral = new THREE.Mesh(rollCapGeo, indigoPocketMat);
      rollSpiral.rotation.z = Math.PI * 0.5;
      rollSpiral.position.set(0, 0.205, -0.015);
      packRoot.add(rollSpiral);

      const rollBeltGeo = new THREE.TorusGeometry(0.060, 0.011, 8, 18);
      [-0.088, 0.088].forEach((rx) => {
        const rBelt = new THREE.Mesh(rollBeltGeo, leatherStrapMat);
        rBelt.rotation.y = Math.PI * 0.5;
        rBelt.position.set(rx, 0.205, -0.015);
        packRoot.add(rBelt);
      });

      // 2) 황동 등불 걸이대 아치 (배낭 우측 상단 -> 바깥·뒤쪽 (0.27, 0.26, -0.08))
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.12, 0.13, -0.03),
        new THREE.Vector3(0.19, 0.27, -0.06),
        new THREE.Vector3(0.26, 0.30, -0.08),
        new THREE.Vector3(0.27, 0.26, -0.08)
      ]);
      const lanternArm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 16, 0.0125, 8, false), brassMat);
      packRoot.add(lanternArm);

      const armTipRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0055, 8, 14), brassMat);
      armTipRing.position.set(0.27, 0.258, -0.08);
      packRoot.add(armTipRing);

      // 3) 살랑살랑 흔들리는 호박빛 육각 별 유리 등불 (balloonBunchRig 진자 연동)
      const lanternPivot = new THREE.Group();
      lanternPivot.position.set(0.27, 0.26, -0.08);

      const topChainRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 14), brassMat);
      topChainRing.rotation.y = Math.PI * 0.5;
      topChainRing.position.set(0, -0.016, 0);
      lanternPivot.add(topChainRing);

      const roofCone = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.065, 6), indigoBodyMat);
      roofCone.position.set(0, -0.062, 0);
      lanternPivot.add(roofCone);

      const roofRim = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.098, 0.013, 6), brassMat);
      roofRim.position.set(0, -0.094, 0);
      lanternPivot.add(roofRim);

      // 유리통 한가운데 환하게 빛나는 호박빛 입체 별 코어
      const starCoreA = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), starGlowCoreMat);
      starCoreA.position.set(0, -0.160, 0);
      starCoreA.renderOrder = 1;
      const starCoreB = new THREE.Mesh(new THREE.OctahedronGeometry(0.040, 0), starGlowCoreMat);
      starCoreB.position.set(0, -0.160, 0);
      starCoreB.rotation.set(Math.PI * 0.25, Math.PI * 0.25, 0);
      starCoreB.renderOrder = 1;
      lanternPivot.add(starCoreA, starCoreB);

      // 반투명 따뜻한 앰버 육각 유리통
      const glassCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.13, 6), amberGlassMat);
      glassCylinder.position.set(0, -0.160, 0);
      glassCylinder.renderOrder = 2;
      lanternPivot.add(glassCylinder);

      // 하단 육각 황동 받침 & 끝방울
      const baseHex = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.032, 6), brassMat);
      baseHex.position.set(0, -0.236, 0);
      const bottomFinial = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), brassMat);
      bottomFinial.position.set(0, -0.256, 0);
      lanternPivot.add(baseHex, bottomFinial);

      packRoot.add(lanternPivot);

      this.balloonBunchRig = {
        stems: [
          { pivot: lanternPivot, phase: 0.0, freq: 2.15, baseY: 0.26, bobAmp: 0.004 }
        ]
      };
      this.floatieGroup.add(packRoot);
      return;
    }

    if (fl === 'angelwings') {
      const wingRoot = new THREE.Group();
      wingRoot.position.set(0, 0.22, -0.37);
      wingRoot.rotation.x = -0.10;

      // 공용 조각 깃털 Shape ExtrudeGeometry (1회 생성 재사용)
      if (!window.Game._v512FeatherGeo) {
        const fShape = new THREE.Shape();
        fShape.moveTo(0, 0);
        fShape.bezierCurveTo(-0.042, 0.04, -0.052, 0.16, -0.030, 0.25);
        fShape.quadraticCurveTo(0, 0.30, 0.030, 0.25);
        fShape.bezierCurveTo(0.052, 0.16, 0.042, 0.04, 0, 0);
        const fg = new THREE.ExtrudeGeometry(fShape, {
          depth: 0.016,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.007,
          bevelSegments: 2
        });
        fg.translate(0, 0, -0.008);
        window.Game._v512FeatherGeo = fg;
      }
      if (!window.Game._v512HeartGeo) {
        const hShape = new THREE.Shape();
        hShape.moveTo(0, -0.045);
        hShape.bezierCurveTo(-0.055, -0.005, -0.058, 0.048, -0.024, 0.052);
        hShape.bezierCurveTo(-0.006, 0.054, 0, 0.036, 0, 0.028);
        hShape.bezierCurveTo(0, 0.036, 0.006, 0.054, 0.024, 0.052);
        hShape.bezierCurveTo(0.058, 0.048, 0.055, -0.005, 0, -0.045);
        const hg = new THREE.ExtrudeGeometry(hShape, {
          depth: 0.018,
          bevelEnabled: true,
          bevelThickness: 0.007,
          bevelSize: 0.006,
          bevelSegments: 2
        });
        hg.translate(0, 0, -0.009);
        window.Game._v512HeartGeo = hg;
      }

      const featherMainMat = new THREE.MeshStandardMaterial({
        color: '#fffdf9',
        emissive: '#f2ebff',
        emissiveIntensity: 0.16,
        roughness: 0.26,
        metalness: 0.04
      });
      const featherUnderMat = new THREE.MeshStandardMaterial({
        color: '#fff6fa',
        emissive: '#ffeef5',
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.04
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#ffd166',
        emissive: '#f2b840',
        emissiveIntensity: 0.24,
        roughness: 0.20,
        metalness: 0.32
      });
      const pearlMat = this._makeSoftMaterial('#fffdf9', { roughness: 0.16 });
      const ribbonMat = this._makeSoftMaterial('#fff5eb');

      // 중앙 황금 하트 진주 브로치 & 미니 리본
      const heartMesh = new THREE.Mesh(window.Game._v512HeartGeo, goldMat);
      heartMesh.position.set(0, 0.02, -0.018);
      wingRoot.add(heartMesh);
      const centerPearl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), pearlMat);
      centerPearl.position.set(0, 0.018, -0.034);
      wingRoot.add(centerPearl);
      [-1, 1].forEach(dir => {
        const miniBow = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), ribbonMat);
        miniBow.scale.set(1.25, 0.62, 0.35);
        miniBow.position.set(dir * 0.056, 0.015, -0.022);
        miniBow.rotation.z = dir * -0.18;
        wingRoot.add(miniBow);
      });

      const buildWingSide = (dir) => {
        const pivot = new THREE.Group();
        pivot.position.set(dir * 0.055, 0.02, -0.02);

        // 1층 상단 아치형 어깨 덮개 (4매)
        const topArcSpecs = [
          { x: 0.05, y: 0.04, z: 0.010, rz: -0.78, sx: 0.88, sy: 0.78 },
          { x: 0.12, y: 0.09, z: 0.008, rz: -1.04, sx: 0.94, sy: 0.88 },
          { x: 0.20, y: 0.11, z: 0.006, rz: -1.28, sx: 0.96, sy: 0.92 },
          { x: 0.28, y: 0.09, z: 0.004, rz: -1.52, sx: 0.90, sy: 0.86 }
        ];
        topArcSpecs.forEach(s => {
          const f = new THREE.Mesh(window.Game._v512FeatherGeo, featherMainMat);
          f.position.set(dir * s.x, s.y, s.z);
          f.rotation.set(0.05, dir * 0.08, dir * s.rz);
          f.scale.set(s.sx, s.sy, 1.0);
          pivot.add(f);
        });

        // 2층 주익 대형 깃털 (6매)
        const primarySpecs = [
          { x: 0.20, y: 0.09, z: -0.004, rz: -1.16, sx: 1.05, sy: 1.32 },
          { x: 0.24, y: 0.04, z: -0.009, rz: -1.38, sx: 1.08, sy: 1.40 },
          { x: 0.24, y: -0.02, z: -0.014, rz: -1.62, sx: 1.04, sy: 1.30 },
          { x: 0.21, y: -0.07, z: -0.019, rz: -1.86, sx: 0.98, sy: 1.16 },
          { x: 0.17, y: -0.11, z: -0.024, rz: -2.12, sx: 0.92, sy: 1.02 },
          { x: 0.12, y: -0.14, z: -0.029, rz: -2.38, sx: 0.84, sy: 0.88 }
        ];
        primarySpecs.forEach(s => {
          const f = new THREE.Mesh(window.Game._v512FeatherGeo, featherMainMat);
          f.position.set(dir * s.x, s.y, s.z);
          f.rotation.set(0.04, dir * 0.10, dir * s.rz);
          f.scale.set(s.sx, s.sy, 1.0);
          pivot.add(f);
        });

        // 3층 하단 속깃털 (4매)
        const underSpecs = [
          { x: 0.14, y: 0.00, z: -0.036, rz: -1.48, sx: 0.94, sy: 1.02 },
          { x: 0.13, y: -0.05, z: -0.040, rz: -1.78, sx: 0.90, sy: 0.96 },
          { x: 0.10, y: -0.09, z: -0.044, rz: -2.08, sx: 0.86, sy: 0.88 },
          { x: 0.06, y: -0.12, z: -0.048, rz: -2.42, sx: 0.80, sy: 0.76 }
        ];
        underSpecs.forEach(s => {
          const f = new THREE.Mesh(window.Game._v512FeatherGeo, featherUnderMat);
          f.position.set(dir * s.x, s.y, s.z);
          f.rotation.set(0.06, dir * 0.06, dir * s.rz);
          f.scale.set(s.sx, s.sy, 1.0);
          pivot.add(f);
        });

        // 날개 끝 황금 작은 별빛 포인트 2개
        const tipStar1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), goldMat);
        tipStar1.position.set(dir * 0.49, 0.21, 0.005);
        const tipStar2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), goldMat);
        tipStar2.position.set(dir * 0.55, 0.07, -0.010);
        pivot.add(tipStar1, tipStar2);

        return pivot;
      };

      const leftPivot = buildWingSide(-1);
      const rightPivot = buildWingSide(1);
      leftPivot.rotation.y = -0.24;
      rightPivot.rotation.y = 0.24;
      wingRoot.add(leftPivot, rightPivot);

      this.angelWingRig = { leftPivot, rightPivot, baseSpreadY: 0.24 };
      this.floatieGroup.add(wingRoot);
      return;
    }

    const flCacheKey = `v695|${fl}`;
    let tpl = _sharedFloatieTemplateCache.get(flCacheKey);
    if (!tpl) {
      const tmpBody = new THREE.Group();
      const tmpFin = new THREE.Group();

      if (fl === 'orca') {
        // 아기 하프물범 튜브: 밀크화이트·파스텔 민트스카이 투톤 링 + 정면 모찌 아기 하프물범 얼굴 + 노란 별장식 미니 마린모자 + 양옆 지느러미 + 뒤쪽 물범 꼬리
        const milkMat = this._makeSoftMaterial('#f8fbff');
        const pureWhiteMat = this._makeSoftMaterial('#ffffff');
        const skyMat = this._makeSoftMaterial('#a8e6ff');
        const marineMat = this._makeSoftMaterial('#5cb8f0');
        const starMat = this._makeSoftMaterial('#ffd166');
        const eyeMat = this._makeSoftMaterial('#222831');
        const blushMat = this._makeSoftMaterial('#ffb5a7');

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), milkMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.05;
        const bottomRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.115, 14, 32), skyMat);
        bottomRing.rotation.x = Math.PI / 2;
        bottomRing.position.y = -0.10;
        tmpBody.add(ring, bottomRing);

        // 정면 동글동글 모찌 아기 하프물범 머리
        const sealHead = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), pureWhiteMat);
        sealHead.scale.set(1.12, 0.98, 1.05);
        sealHead.position.set(0, 0.12, 0.44);
        tmpBody.add(sealHead);

        // 통통한 입 주변 주둥이(머즐) & 까만 코
        [-1, 1].forEach((dir) => {
          const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), milkMat);
          muzzle.scale.set(1.15, 0.88, 0.85);
          muzzle.position.set(dir * 0.032, 0.095, 0.585);
          tmpBody.add(muzzle);
        });
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeMat);
        nose.scale.set(1.2, 0.85, 0.9);
        nose.position.set(0, 0.122, 0.61);
        tmpBody.add(nose);

        // 초롱초롱한 까만 눈 + 하이라이트 + 발그레한 살구빛 볼터치
        [-1, 1].forEach((dir) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 12), eyeMat);
          eye.position.set(dir * 0.072, 0.155, 0.575);
          tmpBody.add(eye);

          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), pureWhiteMat);
          shine.position.set(dir * 0.072 - 0.010, 0.166, 0.598);
          tmpBody.add(shine);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), blushMat);
          cheek.scale.set(1.25, 0.72, 0.5);
          cheek.position.set(dir * 0.115, 0.115, 0.56);
          tmpBody.add(cheek);
        });

        // 물범 머리 위 노란 별장식 미니 마린모자
        const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.090, 0.032, 18), marineMat);
        capBand.position.set(0, 0.265, 0.43);
        capBand.rotation.x = -0.12;
        const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 12), pureWhiteMat);
        capTop.scale.set(1.08, 0.48, 1.08);
        capTop.position.set(0, 0.29, 0.425);
        capTop.rotation.x = -0.12;
        const capStar = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), starMat);
        capStar.position.set(0, 0.338, 0.42);
        tmpBody.add(capBand, capTop, capStar);

        // 양옆 파닥거리는 귀여운 앞지느러미 2개
        [-1, 1].forEach((dir) => {
          const flipper = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), pureWhiteMat);
          flipper.scale.set(1.35, 0.38, 0.75);
          flipper.position.set(dir * 0.47, -0.01, 0.08);
          flipper.rotation.set(0.15, dir * 0.35, -dir * 0.28);
          tmpBody.add(flipper);
        });

        // 뒤쪽 두 갈래로 갈라진 앙증맞은 물범 꼬리지느러미
        [-1, 1].forEach((dir) => {
          const tailFlipper = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), pureWhiteMat);
          tailFlipper.scale.set(0.72, 0.38, 1.35);
          tailFlipper.position.set(dir * 0.068, 0.02, -0.48);
          tailFlipper.rotation.set(0.22, dir * 0.42, 0);
          tmpBody.add(tailFlipper);
        });

      } else if (fl === 'surfboard') {
        // [v512] 곰돌이 인형 백팩: 허니 카라멜 아기 곰돌이 + 코랄 리본 + 크림 캔버스 어깨끈
        const bearMat = this._makeSoftMaterial('#c6864c');
        const creamMat = this._makeSoftMaterial('#fff1db');
        const muzzleMat = this._makeSoftMaterial('#fff5e4');
        const strapMat = this._makeSoftMaterial('#fff4e0');
        const ribbonMat = this._makeSoftMaterial('#ff758f');
        const blushMat = this._makeSoftMaterial('#ff9ebb');
        const eyeMat = this._makeSoftMaterial('#222831');

        const bearWrap = new THREE.Group();
        bearWrap.position.set(0, 0.14, -0.41);
        bearWrap.rotation.x = -0.15;

        // 곰돌이 머리 & 동글 귀
        const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), bearMat);
        bHead.scale.set(1.06, 0.96, 0.92);
        bHead.position.set(0, 0.11, 0);
        bearWrap.add(bHead);
        [-1, 1].forEach(dir => {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), bearMat);
          ear.position.set(dir * 0.118, 0.225, -0.01);
          bearWrap.add(ear);
          const inEar = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), creamMat);
          inEar.position.set(dir * 0.118, 0.225, -0.038);
          bearWrap.add(inEar);

          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), eyeMat);
          eye.position.set(dir * 0.052, 0.125, -0.122);
          bearWrap.add(eye);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), blushMat);
          cheek.scale.set(1.2, 0.72, 0.45);
          cheek.position.set(dir * 0.088, 0.092, -0.115);
          bearWrap.add(cheek);
        });
        const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.050, 12, 10), muzzleMat);
        muzzle.scale.set(1.18, 0.86, 0.72);
        muzzle.position.set(0, 0.086, -0.125);
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), eyeMat);
        nose.scale.set(1.2, 0.85, 0.85);
        nose.position.set(0, 0.098, -0.158);
        bearWrap.add(muzzle, nose);

        // 통통한 곰돌이 몸통 & 크림 배 패치 & 팔다리 4개
        const bBody = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 14), bearMat);
        bBody.scale.set(0.96, 1.05, 0.82);
        bBody.position.set(0, -0.09, 0.01);
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), creamMat);
        belly.scale.set(0.95, 1.04, 0.45);
        belly.position.set(0, -0.095, -0.095);
        bearWrap.add(bBody, belly);

        [-1, 1].forEach(dir => {
          const arm = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), bearMat);
          arm.scale.set(0.85, 1.35, 0.85);
          arm.position.set(dir * 0.155, -0.04, -0.02);
          arm.rotation.z = dir * -0.45;
          const leg = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), bearMat);
          leg.scale.set(0.92, 1.15, 0.92);
          leg.position.set(dir * 0.092, -0.22, -0.04);
          const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), creamMat);
          paw.position.set(dir * 0.092, -0.228, -0.088);
          bearWrap.add(arm, leg, paw);
        });

        // 목에 맨 코랄 리본
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), ribbonMat);
        knot.position.set(0, 0.005, -0.125);
        bearWrap.add(knot);
        [-1, 1].forEach(dir => {
          const bow = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), ribbonMat);
          bow.scale.set(1.25, 0.72, 0.42);
          bow.position.set(dir * 0.048, 0.005, -0.128);
          bow.rotation.z = dir * -0.20;
          bearWrap.add(bow);
        });

        // 캐릭터 양 어깨를 감싸는 크림 캔버스 백팩 어깨끈 2개
        [-1, 1].forEach(dir => {
          const strap = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 8, 20), strapMat);
          strap.position.set(dir * 0.165, 0.01, 0.24);
          strap.rotation.y = Math.PI / 2;
          strap.scale.set(0.95, 1.12, 1.0);
          bearWrap.add(strap);
        });

        tmpBody.add(bearWrap);

      } else if (fl === 'turtleshell') {
        const shellMat = this._makeSoftMaterial('#57a773');
        const plateMat = this._makeSoftMaterial('#a7d676');
        const shellWrap = new THREE.Group();
        shellWrap.position.set(0, 0.15, -0.41);
        shellWrap.rotation.x = -0.22;
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), shellMat);
        shell.scale.set(1.0, 1.04, 0.46);
        shell.position.set(0, 0, 0);
        shellWrap.add(shell);
        [[0, 0.09], [-0.12, -0.04], [0.12, -0.04], [0, -0.13], [-0.11, 0.18], [0.11, 0.18]].forEach(([px, py]) => {
          const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.060, 0.03, 6), plateMat);
          plate.rotation.x = Math.PI / 2;
          plate.position.set(px, py, -0.13);
          shellWrap.add(plate);
        });
        tmpBody.add(shellWrap);

      } else if (fl === 'watermelon') {
        const rindMat = this._makeSoftMaterial('#3fa34d');
        const fleshMat = this._makeSoftMaterial('#ff6b81');
        const seedMat = this._makeSoftMaterial('#2b2d42');
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), rindMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.08;
        const top = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.13, 14, 32), fleshMat);
        top.rotation.x = Math.PI / 2;
        top.scale.set(1, 1, 0.55);
        top.position.y = -0.01;
        tmpBody.add(ring, top);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const seed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), seedMat);
          seed.scale.set(0.7, 0.5, 1.2);
          seed.position.set(Math.cos(a) * 0.41, 0.06, Math.sin(a) * 0.41);
          tmpBody.add(seed);
        }

      } else if (fl === 'aurorawings') {
        const capeMat = new THREE.MeshPhongMaterial({
          color: '#90f1ef',
          emissive: '#7b5cc4',
          specular: 0xffffff,
          shininess: 110,
          transparent: true,
          opacity: 0.66,
          side: THREE.DoubleSide
        });
        [-1, 1].forEach(dir => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), capeMat);
          wing.scale.set(1.1, 0.75, 0.14);
          wing.position.set(dir * 0.26, 0.22, -0.41);
          wing.rotation.set(-0.14, dir * 0.22, dir * 0.32);
          const low = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), capeMat);
          low.scale.set(1.05, 0.7, 0.14);
          low.position.set(dir * 0.22, 0.02, -0.43);
          low.rotation.set(-0.18, dir * 0.20, -dir * 0.22);
          tmpBody.add(wing, low);
        });

      } else if (fl === 'duck') {
        const duckYellow = this._makeSoftMaterial('#ffd60a');
        const beakMat = this._makeSoftMaterial('#fb8500');
        const eyeMat = this._makeSoftMaterial('#2b2d42');

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), duckYellow);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 18), duckYellow);
        dHead.position.set(0, 0.14, 0.43);
        tmpBody.add(dHead);

        const beak = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), beakMat);
        beak.scale.set(1.15, 0.55, 1.1);
        beak.position.set(0, 0.12, 0.59);
        tmpBody.add(beak);

        [-0.10, 0.10].forEach(ex => {
          const deye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
          deye.position.set(ex, 0.18, 0.57);
          tmpBody.add(deye);
        });

      } else if (fl === 'donut') {
        // 🍊 상큼 감귤 튜브 (v695): 비타민 오렌지 외피 + 하얀 속껍질 테두리 & 8조각 과육 단면 + 밤색 꼭지 & 초록 감귤잎 2장
        const peelOrangeMat = this._makeSoftMaterial('#ff8524', { roughness: 0.28 });
        const fleshOrangeMat = this._makeSoftMaterial('#ff9f1c', { roughness: 0.26 });
        const pithCreamMat = this._makeSoftMaterial('#fff8eb', { roughness: 0.32 });
        const lineWhiteMat = this._makeSoftMaterial('#fffdf7', { roughness: 0.28 });
        const stemBrownMat = this._makeSoftMaterial('#6f4518', { roughness: 0.55 });
        const leafGreenMat = this._makeSoftMaterial('#38b000', { roughness: 0.34 });
        const budYellowMat = this._makeSoftMaterial('#ffd166', { roughness: 0.30 });

        // 1) 비타민 오렌지 외피 메인 링
        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), peelOrangeMat);
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = -0.05;
        tmpBody.add(baseRing);

        // 2) 윗면 크림화이트 속껍질 테두리 & 밝은 오렌지 과육 링 & 내경 심지 링
        const pithRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.126, 14, 32), pithCreamMat);
        pithRing.rotation.x = Math.PI / 2;
        pithRing.scale.set(1, 1, 0.42);
        pithRing.position.y = 0.052;
        tmpBody.add(pithRing);

        const fleshRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.100, 14, 32), fleshOrangeMat);
        fleshRing.rotation.x = Math.PI / 2;
        fleshRing.scale.set(1, 1, 0.45);
        fleshRing.position.y = 0.066;
        tmpBody.add(fleshRing);

        const innerPithRing = new THREE.Mesh(new THREE.TorusGeometry(0.312, 0.014, 8, 28), lineWhiteMat);
        innerPithRing.rotation.x = Math.PI / 2;
        innerPithRing.position.y = 0.098;
        tmpBody.add(innerPithRing);

        // 8조각 방사형 하얀 속껍질 과육 구분선 (내경 0.30 ~ 외경 0.52)
        const segLineGeo = new THREE.CapsuleGeometry(0.014, 0.185, 6, 8);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const segHolder = new THREE.Group();
          segHolder.rotation.y = ang;
          const segLine = new THREE.Mesh(segLineGeo, lineWhiteMat);
          segLine.rotation.x = Math.PI * 0.5;
          segLine.scale.set(1.0, 1.0, 0.52);
          segLine.position.set(0, 0.108, 0.41);
          segHolder.add(segLine);
          tmpBody.add(segHolder);
        }

        // 3) 감귤 꼭지 & 싱그러운 초록 감귤잎 2장 & 하얀 감귤꽃 봉오리
        const stemAng = 0.42;
        const stemGrp = new THREE.Group();
        stemGrp.position.set(Math.sin(stemAng) * 0.42, 0.105, Math.cos(stemAng) * 0.42);
        stemGrp.rotation.y = stemAng;

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.058, 10), stemBrownMat);
        stem.position.set(0, 0.026, 0);
        stem.rotation.z = -0.18;
        stemGrp.add(stem);

        const leafGeo = new THREE.SphereGeometry(0.075, 12, 10);
        [-1, 1].forEach((dir) => {
          const leaf = new THREE.Mesh(leafGeo, leafGreenMat);
          leaf.scale.set(1.45, 0.32, 0.72);
          leaf.position.set(dir * 0.088, 0.032, 0.010);
          leaf.rotation.set(0.16, dir * 0.24, dir * 0.28);
          stemGrp.add(leaf);
        });

        // 미니 감귤꽃 봉오리 포인트
        const flowerCenter = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), budYellowMat);
        flowerCenter.position.set(-0.026, 0.044, 0.042);
        stemGrp.add(flowerCenter);
        const budPetalGeo = new THREE.SphereGeometry(0.019, 8, 8);
        for (let bi = 0; bi < 4; bi++) {
          const ba = (bi / 4) * Math.PI * 2;
          const bp = new THREE.Mesh(budPetalGeo, lineWhiteMat);
          bp.scale.set(1.0, 0.65, 1.0);
          bp.position.set(-0.026 + Math.cos(ba) * 0.022, 0.040, 0.042 + Math.sin(ba) * 0.022);
          stemGrp.add(bp);
        }
        tmpBody.add(stemGrp);

      } else if (fl === 'starring') {
        // 반투명 하늘빛 튜브 안에 노란 별들이 콕콕 박힌 감성 별빛 튜브!
        const clearTubeMat = new THREE.MeshPhongMaterial({
          color: '#a8f5ff',
          emissive: '#184e59',
          specular: 0xffffff,
          shininess: 95,
          transparent: true,
          opacity: 0.56
        });
        const starMat = this._makeSoftMaterial('#ffd166');
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), clearTubeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.05;
        tmpBody.add(ring);

        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), starMat);
          star.position.set(Math.cos(a) * 0.41, -0.05, Math.sin(a) * 0.41);
          tmpBody.add(star);
        }

      } else if (fl === 'fins') {
        const tankMat = this._makeSoftMaterial('#ffd166');
        const valveMat = this._makeSoftMaterial('#adb5bd');
        const finMat = this._makeSoftMaterial('#4ecdc4');

        const tankWrap = new THREE.Group();
        tankWrap.position.set(0, 0.15, -0.41);
        tankWrap.rotation.x = -0.18;

        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.25, 14, 18), tankMat);
        tank.position.set(0, 0, 0);
        tankWrap.add(tank);

        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 12), valveMat);
        valve.position.set(0, 0.21, 0);
        tankWrap.add(valve);
        tmpBody.add(tankWrap);

        const blade = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), finMat);
        blade.scale.set(0.92, 0.22, 1.65);
        blade.position.set(0, -0.01, 0.13);
        tmpFin.add(blade);
        [-1, 1].forEach(side => {
          const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.24, 6, 8), tankMat);
          rib.rotation.x = Math.PI / 2;
          rib.rotation.z = side * -0.10;
          rib.position.set(side * 0.095, 0.005, 0.12);
          tmpFin.add(rib);
        });

      } else if (fl === 'shellbag') {
        // 🦌 루돌프 선물가방: 빨간 산타 보따리 배낭 + 폭신한 하얀 양털 입구 프릴 + 미니 루돌프 빨간 코·뿔 엠블럼 + 지팡이 사탕 & 선물상자
        const bagRedMat = this._makeSoftMaterial('#d62828');
        const fleeceWhiteMat = this._makeSoftMaterial('#fffdf9');
        const deerPatchMat = this._makeSoftMaterial('#c47740');
        const goldBellMat = this._makeSoftMaterial('#ffd166', { roughness: 0.22, metalness: 0.25 });
        const greenGiftMat = this._makeSoftMaterial('#2b9348');
        const redNoseMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#ef233c'),
          emissive: new THREE.Color('#d90429'),
          emissiveIntensity: 0.35,
          roughness: 0.22
        });

        const bagWrap = new THREE.Group();
        bagWrap.position.set(0, 0.14, -0.41);
        bagWrap.rotation.x = -0.16;

        // 1) 통통한 빨간 산타 벨벳 보따리 몸체
        const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 16), bagRedMat);
        sackBody.scale.set(1.08, 1.02, 0.64);
        bagWrap.add(sackBody);

        // 2) 보따리 상단 입구의 몽글몽글 하얀 양털 트리밍 & 황금 방울 리본
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), fleeceWhiteMat);
          puff.position.set(Math.cos(a) * 0.13, 0.175, Math.sin(a) * 0.075);
          bagWrap.add(puff);
        }
        const topBell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), goldBellMat);
        topBell.position.set(0, 0.15, -0.115);
        bagWrap.add(topBell);

        // 3) 배낭 뒷면 정중앙 미니 루돌프 얼굴 패치 (시나몬 원형 패치 + 황금 뿔 + 반짝이는 빨간 코)
        const deerPatch = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), deerPatchMat);
        deerPatch.scale.set(1.05, 0.92, 0.38);
        deerPatch.position.set(0, -0.01, -0.122);
        bagWrap.add(deerPatch);

        const patchNose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), redNoseMat);
        patchNose.position.set(0, -0.01, -0.155);
        bagWrap.add(patchNose);

        [-1, 1].forEach(dir => {
          const miniAntler = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.06, 6, 8), goldBellMat);
          miniAntler.position.set(dir * 0.055, 0.075, -0.13);
          miniAntler.rotation.z = dir * 0.38;
          bagWrap.add(miniAntler);
        });

        // 4) 보따리 위로 쏙 솟아오른 초록 선물상자 & 빨강·하양 지팡이 사탕(Candy Cane)
        const giftBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.09), greenGiftMat);
        giftBox.position.set(-0.055, 0.23, 0.0);
        giftBox.rotation.set(0.12, 0.25, 0.18);
        const giftRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.025, 0.096), goldBellMat);
        giftBox.add(giftRibbon);
        bagWrap.add(giftBox);

        const caneGroup = new THREE.Group();
        caneGroup.position.set(0.065, 0.23, 0.01);
        caneGroup.rotation.z = -0.26;
        const caneStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10), fleeceWhiteMat);
        caneGroup.add(caneStem);
        const caneStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 10), bagRedMat);
        caneStripe.position.y = 0.02;
        caneGroup.add(caneStripe);
        const caneHook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.021, 8, 14, Math.PI), bagRedMat);
        caneHook.position.set(0.036, 0.07, 0);
        caneGroup.add(caneHook);
        bagWrap.add(caneGroup);

        tmpBody.add(bagWrap);

        // 양쪽 포근한 크림 양털 어깨 끈
        [-1, 1].forEach(side => {
          const strap = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.024, 10, 24), fleeceWhiteMat);
          strap.rotation.y = Math.PI / 2 + side * 0.22;
          strap.rotation.x = 0.25;
          strap.position.set(side * 0.14, 0.12, -0.12);
          tmpBody.add(strap);
        });

      } else if (fl === 'frogring') {
        // 개구리 연잎튜브: 초록 개구리 튜브 정면에 왕눈이 개구리 얼굴과 분홍 볼, 뒤쪽 연꽃 장식!
        const frogGreen = this._makeSoftMaterial('#5ec972');
        const bellyMat = this._makeSoftMaterial('#e9fce9');
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const pupilMat = this._makeSoftMaterial('#222831');
        const blushMat = this._makeSoftMaterial('#ff9ebb');

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), frogGreen);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const bellyRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.11, 12, 32), bellyMat);
        bellyRing.rotation.x = Math.PI / 2;
        bellyRing.position.y = -0.10;
        tmpBody.add(bellyRing);

        const fHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), frogGreen);
        fHead.scale.set(1.25, 0.9, 1.0);
        fHead.position.set(0, 0.10, 0.44);
        tmpBody.add(fHead);

        [-1, 1].forEach(dir => {
          const bump = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), frogGreen);
          bump.position.set(dir * 0.11, 0.22, 0.45);
          tmpBody.add(bump);

          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), whiteMat);
          eye.position.set(dir * 0.11, 0.225, 0.48);
          tmpBody.add(eye);

          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 10), pupilMat);
          pupil.position.set(dir * 0.11, 0.225, 0.525);
          tmpBody.add(pupil);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), blushMat);
          cheek.scale.set(1.2, 0.7, 0.5);
          cheek.position.set(dir * 0.15, 0.11, 0.56);
          tmpBody.add(cheek);
        });

        // 뒤쪽 연꽃 포인트
        const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), blushMat);
        lotus.scale.set(1.2, 0.65, 1.2);
        lotus.position.set(0, 0.08, -0.42);
        tmpBody.add(lotus);

      } else if (fl === 'axolotl') {
        // 🐙 보랏빛 아기문어 튜브 (v695): 포도 진보라 메인 튜브 + 탱글 아기문어 얼굴(노란 불가사리 핀) + 6개 말린 다리와 파스텔 빨판
        const grapeRingMat = this._makeSoftMaterial('#7c3aed', { roughness: 0.30 });
        const octoBodyMat = this._makeSoftMaterial('#8b5cf6', { roughness: 0.28 });
        const snoutMat = this._makeSoftMaterial('#9333ea', { roughness: 0.30 });
        const suckerMat = this._makeSoftMaterial('#f5d0fe', { roughness: 0.28 });
        const eyeMat = this._makeSoftMaterial('#1e1b2e', { roughness: 0.22 });
        const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        const cheekMat = this._makeSoftMaterial('#f472b6', { roughness: 0.34 });
        const starPinMat = this._makeSoftMaterial('#ffd166', { roughness: 0.26 });

        // 1) 포도 진보라색 메인 튜브 링
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.142, 18, 32), grapeRingMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.05;
        tmpBody.add(ring);

        // 2) 정면 탱글탱글 아기 문어 머리 + 눈동자·하이라이트·볼터치 + 동그라미 주둥이 + 노란 불가사리 핀
        const octoHead = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 16), octoBodyMat);
        octoHead.scale.set(1.12, 1.04, 1.02);
        octoHead.position.set(0, 0.14, 0.43);
        tmpBody.add(octoHead);

        [-1, 1].forEach((dir) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), eyeMat);
          eye.position.set(dir * 0.088, 0.156, 0.586);
          tmpBody.add(eye);

          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), shineMat);
          shine.position.set(dir * 0.088 - 0.010, 0.168, 0.608);
          tmpBody.add(shine);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), cheekMat);
          cheek.scale.set(1.25, 0.72, 0.45);
          cheek.position.set(dir * 0.128, 0.122, 0.568);
          tmpBody.add(cheek);
        });

        const snout = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.014, 10, 16), snoutMat);
        snout.position.set(0, 0.118, 0.598);
        snout.rotation.x = -0.08;
        tmpBody.add(snout);

        // 문어 정수리 위 작은 노란 5각 별불가사리 핀
        const starGrp = new THREE.Group();
        starGrp.position.set(0.096, 0.286, 0.468);
        starGrp.rotation.set(-0.42, 0.24, -0.32);
        const starCore = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), starPinMat);
        starCore.scale.set(1.0, 0.56, 1.0);
        starGrp.add(starCore);
        const starArmGeo = new THREE.ConeGeometry(0.020, 0.056, 8);
        const upAxis = new THREE.Vector3(0, 1, 0);
        const armDir = new THREE.Vector3();
        for (let k = 0; k < 5; k++) {
          const ka = (k / 5) * Math.PI * 2;
          const arm = new THREE.Mesh(starArmGeo, starPinMat);
          arm.scale.set(1.0, 1.0, 0.56);
          armDir.set(Math.sin(ka), -0.08, Math.cos(ka)).normalize();
          arm.quaternion.setFromUnitVectors(upAxis, armDir);
          arm.position.set(Math.sin(ka) * 0.028, -0.002, Math.cos(ka) * 0.028);
          starGrp.add(arm);
        }
        tmpBody.add(starGrp);

        // 3) 튜브를 감싸 안은 6개의 말린 아기문어 다리 & 파스텔 라일락-핑크 빨판 구슬 2알씩
        const legCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.09, 0.45),
          new THREE.Vector3(0, -0.03, 0.545),
          new THREE.Vector3(0, 0.08, 0.565),
          new THREE.Vector3(0, 0.155, 0.505),
          new THREE.Vector3(0, 0.125, 0.455)
        ]);
        const legTubeGeo = new THREE.TubeGeometry(legCurve, 16, 0.038, 10, false);
        const legTipGeo = new THREE.SphereGeometry(0.036, 10, 10);
        const suckerGeo = new THREE.SphereGeometry(0.022, 10, 8);
        const legAngles = [-0.92, -1.72, -2.52, 0.92, 1.72, 2.52];

        legAngles.forEach((ang, idx) => {
          const legHolder = new THREE.Group();
          legHolder.rotation.y = ang;
          const tiltZ = (idx < 3 ? -1 : 1) * 0.14;
          const legMesh = new THREE.Mesh(legTubeGeo, octoBodyMat);
          legMesh.rotation.z = tiltZ;
          legHolder.add(legMesh);

          const tipMesh = new THREE.Mesh(legTipGeo, octoBodyMat);
          tipMesh.position.set(-Math.sin(tiltZ) * 0.125, 0.125, 0.455);
          legHolder.add(tipMesh);

          // 각 다리 안쪽/옆면에 붙은 파스텔 빨판 2알씩
          const sSide = idx < 3 ? -1 : 1;
          const sk1 = new THREE.Mesh(suckerGeo, suckerMat);
          sk1.scale.set(0.65, 1.0, 1.0);
          sk1.position.set(sSide * 0.036, 0.045, 0.548);
          const sk2 = new THREE.Mesh(suckerGeo, suckerMat);
          sk2.scale.set(0.65, 0.92, 0.92);
          sk2.position.set(sSide * 0.034, 0.122, 0.522);
          legHolder.add(sk1, sk2);

          tmpBody.add(legHolder);
        });

      } else if (fl === 'frogfins') {
        // 개구리 물갈퀴팩: 등에 메는 동그란 왕눈이 개구리 배낭 + 양발 초록 물갈퀴 오리발!
        const frogGreen = this._makeSoftMaterial('#5ec972');
        const bellyMat = this._makeSoftMaterial('#e9fce9');
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const pupilMat = this._makeSoftMaterial('#222831');
        const yellowMat = this._makeSoftMaterial('#ffd166');

        const packWrap = new THREE.Group();
        packWrap.position.set(0, 0.15, -0.40);
        packWrap.rotation.x = -0.20;

        const pack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), frogGreen);
        pack.scale.set(1.08, 1.0, 0.58);
        pack.position.set(0, 0, 0);
        packWrap.add(pack);

        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bellyMat);
        belly.scale.set(1.05, 0.9, 0.35);
        belly.position.set(0, -0.04, -0.09);
        packWrap.add(belly);

        [-1, 1].forEach(dir => {
          const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), frogGreen);
          eyeBump.position.set(dir * 0.11, 0.19, -0.01);
          packWrap.add(eyeBump);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 10), whiteMat);
          eye.position.set(dir * 0.11, 0.195, -0.04);
          packWrap.add(eye);
          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), pupilMat);
          pupil.position.set(dir * 0.11, 0.195, -0.08);
          packWrap.add(pupil);
        });
        tmpBody.add(packWrap);

        // 양발 개구리 물갈퀴 오리발
        const blade = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), frogGreen);
        blade.scale.set(1.05, 0.22, 1.68);
        blade.position.set(0, -0.01, 0.13);
        tmpFin.add(blade);
        [-1, 0, 1].forEach(side => {
          const toe = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), yellowMat);
          toe.position.set(side * 0.075, 0.0, 0.31 - Math.abs(side) * 0.02);
          tmpFin.add(toe);
        });
      }

      const bodyEntries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmpBody)
        : tmpBody.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      const finEntries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmpFin)
        : tmpFin.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      _markSharedEntries(bodyEntries);
      _markSharedEntries(finEntries);
      tpl = { bodyEntries, finEntries };
      _sharedFloatieTemplateCache.set(flCacheKey, tpl);
    }

    for (let i = 0; i < tpl.bodyEntries.length; i++) {
      this.floatieGroup.add(new THREE.Mesh(tpl.bodyEntries[i].geo, tpl.bodyEntries[i].mat));
    }
    if (tpl.finEntries.length > 0) {
      [this.leftFinGroup, this.rightFinGroup].forEach(fg => {
        for (let i = 0; i < tpl.finEntries.length; i++) {
          fg.add(new THREE.Mesh(tpl.finEntries[i].geo, tpl.finEntries[i].mat));
        }
      });
    }
  }

  triggerHappy(duration = 1.9) {
    // 이미 감정표현(반달 눈웃음) 중이면 그대로 유지
    if (this.expression === 'joy' && this.happyTimer > 0) {
      this.happyTimer = Math.max(this.happyTimer, duration);
      return;
    }
    this.happyTimer = duration;
    if (this.expression !== 'happy') {
      this.expression = 'happy';
      this._syncExpressionTexture();
    }
  }

  // 5가지 교감 아이콘(1.손흔들기 / 2.하트발사 / 3.만세스핀점프 / 4.말랑율동 / 5.훌쩍울기) 전용 전신 액션 트리거!
  triggerEmote(type = 'wave', duration = 2.5) {
    this.emoteType = type || 'wave';
    this.emoteDuration = Math.max(0.5, duration);
    this.emoteTimer = this.emoteDuration;
    this.waveTimer = this.emoteType === 'wave' ? this.emoteDuration : 0;
    this.happyTimer = this.emoteDuration;
    this.expression = this.emoteType === 'cry'
      ? 'teary'
      : (this.emoteType === 'wave' || this.emoteType === 'dance')
      ? 'happy'
      : 'joy';
    this._syncExpressionTexture();
  }

  // 사람들과 반갑게 교류할 때 오른손을 높이 들어 흔드는 귀여운 인사 동작!
  triggerWave(duration = 2.2) {
    this.triggerEmote('wave', duration);
  }

  triggerJump(duration = 0.66, stage = 0, externalArc = false) {
    const isSkyChain = Boolean(externalArc || stage > 0);
    if (!isSkyChain && (this.jumpTimer || 0) > 0.16) return false;
    this.jumpDuration = Math.max(0.45, Number(duration) || 0.66);
    this.jumpTimer = this.jumpDuration;
    this.skyJumpStage = Math.max(0, Math.min(10, Math.floor(Number(stage) || 0)));
    this._externalSkyJumpArc = Boolean(externalArc);
    if (this.skyJumpStage >= 3 && typeof this.triggerHappy === 'function') {
      this.triggerHappy(Math.min(2.8, this.jumpDuration));
    }
    return true;
  }

  _buildSparklerProp() {
    if (!this.rightHandPivot) return;
    if (!CuteCharacter._sparklerShared) {
      // 절차적 256x256 스파클라 중심 화구(Core) 바늘형 광선 텍스처 생성
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      const cx = 128;
      const cy = 128;

      // 1) 중심부 부드러운 웜골드-화이트 코어 후광
      const bgGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 96);
      bgGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      bgGrad.addColorStop(0.14, 'rgba(255, 243, 196, 0.92)');
      bgGrad.addColorStop(0.32, 'rgba(255, 209, 102, 0.42)');
      bgGrad.addColorStop(0.65, 'rgba(255, 159, 28, 0.08)');
      bgGrad.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 256, 256);

      // 2) 다각도로 뻗은 바늘처럼 날카로운 32갈래 직선 빛살
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2 + (i % 3) * 0.05;
        const len = (i % 4 === 0) ? 122 : (i % 2 === 0 ? 94 : 62);
        const w = (i % 4 === 0) ? 2.4 : 1.4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        const rayGrad = ctx.createLinearGradient(0, 0, len, 0);
        rayGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        rayGrad.addColorStop(0.28, 'rgba(255, 243, 196, 0.95)');
        rayGrad.addColorStop(0.68, 'rgba(255, 209, 102, 0.75)');
        rayGrad.addColorStop(1.0, 'rgba(255, 159, 28, 0.0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, -w);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 3) 눈부신 백열 중심 핵 (#ffffff)
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22);
      coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      coreGrad.addColorStop(0.55, 'rgba(255, 250, 225, 0.95)');
      coreGrad.addColorStop(1.0, 'rgba(255, 209, 102, 0.0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();

      let coreTex = null;
      if (THREE.DataTexture && ctx.getImageData) {
        try {
          const img = ctx.getImageData(0, 0, 256, 256);
          const bytes = new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength);
          coreTex = new THREE.DataTexture(bytes, 256, 256);
          coreTex.flipY = true;
          coreTex.magFilter = THREE.LinearFilter;
          coreTex.minFilter = THREE.LinearFilter;
          coreTex.generateMipmaps = false;
          window.Game.setSRGB(coreTex);
          coreTex.needsUpdate = true;
          cvs.width = 0;
          cvs.height = 0;
        } catch (e) { coreTex = null; }
      }
      if (!coreTex) coreTex = new THREE.CanvasTexture(cvs);
      markShared(coreTex);
      const needleGeo = new THREE.ConeGeometry(0.0042, 1.0, 4);
      needleGeo.translate(0, 0.5, 0);

      CuteCharacter._sparklerShared = {
        wireGeo: markShared(new THREE.CylinderGeometry(0.004, 0.0045, 0.55, 6)),
        coatGeo: markShared(new THREE.CylinderGeometry(0.0078, 0.0085, 0.32, 8)),
        emberGeo: markShared(new THREE.CylinderGeometry(0.0098, 0.009, 0.042, 8)),
        corePlaneGeo: markShared(new THREE.PlaneGeometry(0.38, 0.38)),
        needleGeo: markShared(needleGeo),
        wireMat: markShared(new THREE.MeshStandardMaterial({
          color: 0xc5ced8,
          roughness: 0.34,
          metalness: 0.65,
          emissive: 0x64748b,
          emissiveIntensity: 0.25
        })),
        coatMat: markShared(new THREE.MeshStandardMaterial({
          color: 0x8d99ae,
          roughness: 0.72,
          metalness: 0.12,
          emissive: 0x64748b,
          emissiveIntensity: 0.22
        })),
        emberMat: markShared(new THREE.MeshBasicMaterial({ color: 0xff9f1c })),
        corePlaneMat: markShared(new THREE.MeshBasicMaterial({
          map: coreTex,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        })),
        needleMats: [
          markShared(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })),
          markShared(new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })),
          markShared(new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, depthWrite: false })),
          markShared(new THREE.MeshBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }))
        ]
      };
    }
    const sh = CuteCharacter._sparklerShared;
    const spkGroup = new THREE.Group();
    // 오른팔을 몸통 오른쪽 바깥으로 활짝 벌렸을 때 슬림하고 긴 막대(0.56m)가 머리 옆 바깥 허공으로 시원하게 뻗도록 설정
    spkGroup.position.set(0.01, -0.025, 0.02);
    spkGroup.rotation.set(2.75, 0.0, -0.35);

    const wireMesh = new THREE.Mesh(sh.wireGeo, sh.wireMat);
    wireMesh.position.y = 0.275;
    spkGroup.add(wireMesh);

    const coatMesh = new THREE.Mesh(sh.coatGeo, sh.coatMat);
    coatMesh.position.y = 0.38;
    spkGroup.add(coatMesh);

    const emberMesh = new THREE.Mesh(sh.emberGeo, sh.emberMat);
    emberMesh.position.y = 0.53;
    spkGroup.add(emberMesh);

    const tipNode = new THREE.Object3D();
    tipNode.position.set(0, 0.545, 0);
    spkGroup.add(tipNode);

    const coreBurstGroup = new THREE.Group();
    tipNode.add(coreBurstGroup);

    // 3축 교차 스타버스트 평면으로 어느 카메라 각도에서나 눈부신 백열 코어 연출
    const p1 = new THREE.Mesh(sh.corePlaneGeo, sh.corePlaneMat);
    const p2 = new THREE.Mesh(sh.corePlaneGeo, sh.corePlaneMat);
    p2.rotation.y = Math.PI * 0.5;
    const p3 = new THREE.Mesh(sh.corePlaneGeo, sh.corePlaneMat);
    p3.rotation.x = Math.PI * 0.5;
    coreBurstGroup.add(p1, p2, p3);

    // 다각도로 뻗은 16개의 3D 바늘형 침 광선 (매 프레임 파르르 떨리며 길이 변조)
    const coreNeedles = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 16; i++) {
      const y = 1 - (i / 15) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
      const nMat = sh.needleMats[i % sh.needleMats.length];
      const nMesh = new THREE.Mesh(sh.needleGeo, nMat);
      nMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const baseLen = 0.14 + (i % 4) * 0.055;
      nMesh.scale.set(1.0, baseLen, 1.0);
      coreBurstGroup.add(nMesh);
      coreNeedles.push({ mesh: nMesh, baseLen, phase: i * 1.37 });
    }

    spkGroup.visible = false;
    this.rightHandPivot.add(spkGroup);
    this.sparklerGroup = spkGroup;
    this.sparklerTipNode = tipNode;
    this.sparklerCoreMesh = p1;
    this.sparklerHaloMesh = coreBurstGroup;
    this._sparklerCoreNeedles = coreNeedles;
  }

  _ensureSharedMarshmallowResources() {
    if (CuteCharacter._sharedMarshResources) return CuteCharacter._sharedMarshResources;
    const THREE = window.THREE;

    // 1~3단계: 뽀얀 우유 크림 마시멜로에 은은한 버터 살구빛이 감도는 텍스처
    const lightToastedTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#fffefb');
      g.addColorStop(0.22, '#fff8ec');
      g.addColorStop(0.40, '#fde2b4');
      g.addColorStop(0.50, '#f8ce8c');
      g.addColorStop(0.60, '#fde2b4');
      g.addColorStop(0.78, '#fff8ec');
      g.addColorStop(1.00, '#fffefb');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    // 4~7단계: 따뜻하고 먹음직스러운 노릇노릇 허니 골드 텍스처
    const toastedTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#fffdf9');
      g.addColorStop(0.20, '#fff3dc');
      g.addColorStop(0.38, '#f9c678');
      g.addColorStop(0.50, '#f0a84b');
      g.addColorStop(0.62, '#f9c678');
      g.addColorStop(0.80, '#fff3dc');
      g.addColorStop(1.00, '#fffdf9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    // 8단계 이상: 시커먼 고동색 없이 화사하고 달콤한 메이플 허니 골드 텍스처
    const caramelTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.00, '#fffaf2');
      g.addColorStop(0.18, '#ffecd0');
      g.addColorStop(0.36, '#f5b461');
      g.addColorStop(0.50, '#e68d35');
      g.addColorStop(0.64, '#f5b461');
      g.addColorStop(0.82, '#ffecd0');
      g.addColorStop(1.00, '#fffaf2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255, 250, 238, 0.55)';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      [64, 144, 206].forEach((cx, idx) => {
        ctx.beginPath();
        ctx.moveTo(cx, h * 0.30);
        ctx.quadraticCurveTo(cx + (idx % 2 === 0 ? 5 : -5), h * 0.50, cx, h * 0.70);
        ctx.stroke();
      });
    });

    const burntTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#0c0a09' : '#292524';
        ctx.beginPath();
        ctx.arc(((i * 37) % 230) + 12, ((i * 53) % 220) + 16, 10 + (i % 5) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.75)';
      ctx.lineWidth = 2.2;
      for (let c = 0; c < 8; c++) {
        const x = 24 + c * 28;
        ctx.beginPath();
        ctx.moveTo(x, h * 0.25);
        ctx.lineTo(x + (c % 2 === 0 ? 8 : -8), h * 0.75);
        ctx.stroke();
      }
    });

    const marshPts = [];
    const halfH = 0.056;
    const baseR = 0.052;
    const cornerR = 0.022;
    const innerR = baseR - cornerR;
    const innerH = halfH - cornerR;
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      let r = 0;
      let y = -halfH + t * (halfH * 2);
      if (t <= 0.14) {
        r = innerR * (t / 0.14);
        y = -halfH;
      } else if (t <= 0.32) {
        const ang = -Math.PI * 0.5 + ((t - 0.14) / 0.18) * (Math.PI * 0.5);
        r = innerR + Math.cos(ang) * cornerR;
        y = -innerH + Math.sin(ang) * cornerR;
      } else if (t <= 0.68) {
        const midU = (t - 0.32) / 0.36;
        r = baseR + Math.sin(midU * Math.PI) * 0.0045;
        y = -innerH + midU * (innerH * 2);
      } else if (t <= 0.86) {
        const ang = ((t - 0.68) / 0.18) * (Math.PI * 0.5);
        r = innerR + Math.cos(ang) * cornerR;
        y = innerH + Math.sin(ang) * cornerR;
      } else {
        r = Math.max(0, innerR * (1 - (t - 0.86) / 0.14));
        y = halfH;
      }
      marshPts.push(new THREE.Vector2(Math.max(0, r), y));
    }
    const segs = 28;
    const pillowyBodyGeo = new THREE.LatheGeometry(marshPts, segs);
    const posAttr = pillowyBodyGeo.attributes.position;
    const uvAttr = pillowyBodyGeo.attributes.uv;
    if (posAttr && uvAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        uvAttr.setY(i, Math.max(0, Math.min(1, (py + halfH) / (halfH * 2))));
      }
      uvAttr.needsUpdate = true;
    }
    pillowyBodyGeo.computeVertexNormals();
    const normAttr = pillowyBodyGeo.attributes.normal;
    if (posAttr && normAttr) {
      const nPts = marshPts.length;
      const weldPair = (a, b) => {
        if (a < 0 || b < 0 || a >= posAttr.count || b >= posAttr.count) return;
        const dx = posAttr.getX(a) - posAttr.getX(b);
        const dy = posAttr.getY(a) - posAttr.getY(b);
        const dz = posAttr.getZ(a) - posAttr.getZ(b);
        if (dx * dx + dy * dy + dz * dz > 1e-6) return;
        let nx = normAttr.getX(a) + normAttr.getX(b);
        let ny = normAttr.getY(a) + normAttr.getY(b);
        let nz = normAttr.getZ(a) + normAttr.getZ(b);
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        normAttr.setXYZ(a, nx, ny, nz);
        normAttr.setXYZ(b, nx, ny, nz);
      };
      for (let j = 0; j < nPts; j++) {
        weldPair(j, segs * nPts + j);
        weldPair(j * (segs + 1), j * (segs + 1) + segs);
      }
      normAttr.needsUpdate = true;
    }

    CuteCharacter._sharedMarshResources = {
      stickGeo: new THREE.CylinderGeometry(0.010, 0.013, 0.44, 8),
      bodyGeo: pillowyBodyGeo,
      capGeo: new THREE.SphereGeometry(0.052, 16, 8),
      stickMat: new THREE.MeshStandardMaterial({
        color: '#cfa06b',
        emissive: '#3d2510',
        emissiveIntensity: 0.08,
        roughness: 0.72
      }),
      rawBodyMat: new THREE.MeshStandardMaterial({
        color: '#fffefb',
        emissive: '#fff3de',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      rawCapMat: new THREE.MeshStandardMaterial({
        color: '#fffefb',
        emissive: '#fff3de',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      lightToastBodyMat: new THREE.MeshStandardMaterial({
        map: lightToastedTex,
        color: '#ffffff',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      lightToastCapMat: new THREE.MeshStandardMaterial({
        color: '#fff8ec',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      goldenBodyMat: new THREE.MeshStandardMaterial({
        map: toastedTex,
        color: '#ffffff',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      goldenCapMat: new THREE.MeshStandardMaterial({
        color: '#fff3dc',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      caramelBodyMat: new THREE.MeshStandardMaterial({
        map: caramelTex,
        color: '#ffffff',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      caramelCapMat: new THREE.MeshStandardMaterial({
        color: '#ffecd0',
        emissive: '#ffdca8',
        emissiveIntensity: 0.18,
        roughness: 0.48,
        metalness: 0.0
      }),
      burntBodyMat: new THREE.MeshStandardMaterial({
        map: burntTex,
        color: '#ffffff',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.22,
        roughness: 0.88
      }),
      burntCapMat: new THREE.MeshStandardMaterial({
        color: '#1c1917',
        emissive: '#450a0a',
        emissiveIntensity: 0.12,
        roughness: 0.88
      })
    };
      markShared(lightToastedTex);
      markShared(toastedTex);
      markShared(caramelTex);
      markShared(burntTex);
      Object.values(CuteCharacter._sharedMarshResources).forEach(v => {
        if (v) markShared(v);
      });
      return CuteCharacter._sharedMarshResources;
  }

  _buildMarshmallowProp() {
    if (!this.rightHandPivot) return;
    const res = this._ensureSharedMarshmallowResources();
    const marshGroup = new THREE.Group();
    marshGroup.rotation.set(2.42, 0.0, -0.10);

    const stickMesh = new THREE.Mesh(res.stickGeo, res.stickMat);
    stickMesh.position.set(0, 0.32, 0);
    stickMesh.castShadow = true;
    marshGroup.add(stickMesh);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.61, 0);

    const bodyMesh = new THREE.Mesh(res.bodyGeo, res.rawBodyMat);
    bodyMesh.castShadow = true;
    headGroup.add(bodyMesh);

    const topCap = new THREE.Mesh(res.capGeo, res.rawCapMat);
    topCap.scale.set(1, 0.16, 1);
    topCap.position.set(0, 0.055, 0);
    topCap.visible = false;
    headGroup.add(topCap);

    const botCap = new THREE.Mesh(res.capGeo, res.rawCapMat);
    botCap.scale.set(1, 0.16, 1);
    botCap.position.set(0, -0.055, 0);
    botCap.visible = false;
    headGroup.add(botCap);

    marshGroup.add(headGroup);

    const tipNode = new THREE.Object3D();
    tipNode.position.set(0, 0.65, 0);
    marshGroup.add(tipNode);

    marshGroup.visible = false;
    this.rightHandPivot.add(marshGroup);

    this.marshmallowGroup = marshGroup;
    this.marshmallowStickMesh = stickMesh;
    this.marshmallowHeadGroup = headGroup;
    this.marshmallowBodyMesh = bodyMesh;
    this.marshmallowTopCap = topCap;
    this.marshmallowBotCap = botCap;
    this.marshmallowMat = res.rawBodyMat;
    this.marshmallowCapMat = res.rawCapMat;
    this.marshmallowTipNode = tipNode;
    this.marshmallowState = 'off';
    this.isCarryingMarshmallow = false;
    this.marshmallowLevel = 1;
    this.marshmallowEatTimer = 0;
    this.marshmallowEatDuration = 2.45;
    this.marshPopTimer = 0;
    this._marshPopFromScale = 0.95;
    this._marshCurrentVisualScale = 0.95;
    this._applyMarshmallowStickLayoutForScale(0.95);
  }

  _getMarshmallowScaleForLevel(level = 1) {
    const LEVEL_SCALES = [0.95, 1.35, 1.85, 2.45, 3.15, 3.95, 4.80, 5.70, 6.65, 7.65, 8.70];
    const lv = Math.max(1, Math.min(999, Math.floor(Number(level) || 1)));
    if (lv <= 10) return LEVEL_SCALES[lv] || 1.35;
    return Math.min(16.0, 8.70 + (lv - 10) * 0.55);
  }

  _applyMarshmallowStickLayoutForScale(effScale = 1.0) {
    const s = Math.max(0.5, Number(effScale) || 1.0);
    const visibleHandle = 0.34;
    const headCenterY = visibleHandle + 0.055 * s;
    const stickTotalLen = visibleHandle + 0.030 * s;
    if (this.marshmallowStickMesh) {
      this.marshmallowStickMesh.scale.set(1, stickTotalLen / 0.44, 1);
      this.marshmallowStickMesh.position.set(0, stickTotalLen * 0.5, 0);
    }
    if (this.marshmallowHeadGroup) {
      this.marshmallowHeadGroup.position.set(0, headCenterY, 0);
    }
    if (this.marshmallowTipNode) {
      this.marshmallowTipNode.position.set(0, visibleHandle + 0.104 * s, 0);
    }
  }

  setMarshmallowRoastState(state = 'off', level = null, isCarried = false) {
    const next = (state === 'raw' || state === 'golden' || state === 'burnt' || state === 'eating') ? state : 'off';
    const prev = this.marshmallowState;
    this.marshmallowState = next;
    this.isCarryingMarshmallow = (next !== 'off' && next !== 'eating') ? Boolean(isCarried) : false;
    if (level !== null && level !== undefined && Number.isFinite(Number(level))) {
      this.marshmallowLevel = Math.max(1, Math.min(999, Math.floor(Number(level))));
    } else if (next === 'off') {
      this.marshmallowLevel = 1;
    }
    const lv = Math.max(1, Math.min(999, Math.floor(Number(this.marshmallowLevel) || 1)));
    const lvScale = this._getMarshmallowScaleForLevel(lv);

    if (next !== 'eating') {
      this.marshmallowEatTimer = 0;
      if (this.headMesh) {
        this.headMesh.scale.set(1, 1, 1);
      }
      if (prev === 'eating' && (this.expression === 'eat_open' || this.expression === 'eat_chew_a' || this.expression === 'eat_chew_b')) {
        this.expression = 'happy';
        this.happyTimer = 1.2;
        this._syncExpressionTexture();
      }
    }
    if (!this.marshmallowGroup || !this.marshmallowHeadGroup) return;
    if (next === 'off') {
      this.marshPopTimer = 0;
      this._marshPopFromScale = 0.95;
      this._marshCurrentVisualScale = 0.95;
      this.marshmallowGroup.visible = false;
      this.marshmallowGroup.rotation.set(2.04, 0.0, -0.08);
      this.marshmallowHeadGroup.scale.set(0.95, 0.95, 0.95);
      this._applyMarshmallowStickLayoutForScale(0.95);
      return;
    }
    this.marshmallowGroup.visible = true;
    if (next !== 'eating') {
      this.marshmallowGroup.rotation.set(2.04, 0.0, -0.08);
    }
    const res = this._ensureSharedMarshmallowResources();
    if (next === 'raw' && lv <= 1) {
      this.marshPopTimer = 0;
      this._marshPopFromScale = 0.95;
      this._marshCurrentVisualScale = 0.95;
      if (this.marshmallowBodyMesh) this.marshmallowBodyMesh.material = res.rawBodyMat;
      if (this.marshmallowTopCap) this.marshmallowTopCap.material = res.rawCapMat;
      if (this.marshmallowBotCap) this.marshmallowBotCap.material = res.rawCapMat;
      this.marshmallowHeadGroup.scale.set(0.95, 0.95 * 0.97, 0.95);
      this._applyMarshmallowStickLayoutForScale(0.95);
    } else if (next === 'golden' || next === 'eating' || (next === 'raw' && lv >= 2)) {
      const prevVisScale = (Number.isFinite(this._marshCurrentVisualScale) && this._marshCurrentVisualScale > 0)
        ? this._marshCurrentVisualScale
        : 0.95;
      if (next === 'golden' && !isCarried && (prev === 'raw' || lvScale > prevVisScale + 0.01)) {
        this._marshPopFromScale = prevVisScale;
      }
      this._marshCurrentVisualScale = lvScale;
      const bodyMat = lv >= 8 ? res.caramelBodyMat : (lv >= 4 ? res.goldenBodyMat : res.lightToastBodyMat);
      const capMat = lv >= 8 ? res.caramelCapMat : (lv >= 4 ? res.goldenCapMat : res.lightToastCapMat);
      if (this.marshmallowBodyMesh) this.marshmallowBodyMesh.material = bodyMat;
      if (this.marshmallowTopCap) this.marshmallowTopCap.material = capMat;
      if (this.marshmallowBotCap) this.marshmallowBotCap.material = capMat;
      this.marshmallowHeadGroup.scale.set(lvScale, lvScale * 0.97, lvScale);
      this._applyMarshmallowStickLayoutForScale(lvScale);
    } else if (next === 'burnt') {
      this.marshPopTimer = 0;
      const burntScale = Math.min(11.5, Math.max(0.88, lvScale * 0.72));
      this._marshCurrentVisualScale = burntScale;
      if (this.marshmallowBodyMesh) this.marshmallowBodyMesh.material = res.burntBodyMat;
      if (this.marshmallowTopCap) this.marshmallowTopCap.material = res.burntCapMat;
      if (this.marshmallowBotCap) this.marshmallowBotCap.material = res.burntCapMat;
      this.marshmallowHeadGroup.scale.set(burntScale, burntScale * 0.94, burntScale);
      this._applyMarshmallowStickLayoutForScale(burntScale);
    }
  }

  triggerMarshSuccessReaction(level = 1, isPerfect = false) {
    const dur = (isPerfect || Number(level) >= 5) ? 2.4 : 1.9;
    this.happyTimer = Math.max(this.happyTimer || 0, dur);
    this.marshSuccessTimer = 0.88;
    this.marshPopTimer = 0.36;
    if (this.expression !== 'joy') {
      this.expression = 'joy';
      this._syncExpressionTexture();
    }
  }

  triggerEatMarshmallow(duration = 2.45, level = null) {
    this.marshSuccessTimer = 0;
    this.marshmallowEatDuration = Math.max(1.8, Number(duration) || 2.45);
    this.marshmallowEatTimer = this.marshmallowEatDuration;
    this.setMarshmallowRoastState('eating', level !== null && level !== undefined ? level : this.marshmallowLevel);
    this.expression = 'eat_open';
    this.happyTimer = this.marshmallowEatDuration + 0.8;
    this._syncExpressionTexture();
  }

  getMarshmallowTipWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    if (this.marshmallowTipNode && this.marshmallowGroup && this.marshmallowGroup.visible) {
      this.marshmallowTipNode.updateWorldMatrix(true, false);
      this.marshmallowTipNode.getWorldPosition(target);
      return target;
    }
    this.group.getWorldPosition(target);
    target.y += 0.95;
    return target;
  }

  triggerSparkler() {
    this.isHoldingSparkler = true;
    this.sparklerDuration = 999999;
    this.sparklerTimer = 999999;
    if (this.sparklerGroup) {
      this.sparklerGroup.visible = true;
    }
    if (this.expression === 'joy' && !this.fishObserveMode && !(this.emoteTimer > 0)) {
      this.expression = 'normal';
      this._syncExpressionTexture();
    }
  }

  stopSparkler() {
    const wasActive = Boolean(this.isHoldingSparkler || this.sparklerTimer > 0);
    this.isHoldingSparkler = false;
    this.sparklerTimer = 0;
    if (this.sparklerGroup) {
      this.sparklerGroup.visible = false;
    }
    if (wasActive && this.expression === 'joy' && !this.fishObserveMode && !(this.emoteTimer > 0)) {
      this.expression = 'normal';
      this._syncExpressionTexture();
    }
  }

  getSparklerTipWorldPos(outVec) {
    const target = outVec || new THREE.Vector3();
    if (this.sparklerTipNode && this.sparklerGroup && this.sparklerGroup.visible) {
      this.sparklerTipNode.updateWorldMatrix(true, false);
      this.sparklerTipNode.getWorldPosition(target);
      return target;
    }
    this.group.getWorldPosition(target);
    target.y += 1.05;
    return target;
  }

  // 나만의 물고기 투샷 교감 대기 모드 설정 (물고기와 눈을 맞추며 다정한 미소 & 인사 자세 유지)
  setFishObserveMode(active, targetPitch = 0.08) {
    const next = Boolean(active);
    const wasActive = Boolean(this.fishObserveMode);
    this.fishObserveMode = next;
    this.fishObserveTargetPitch = typeof targetPitch === 'number' ? targetPitch : 0.08;
    if (next) {
      if (!this.fishInteractTimer || this.fishInteractTimer <= 0) {
        if (this.expression !== 'happy' && this.expression !== 'joy') {
          this.expression = 'happy';
          this._syncExpressionTexture();
        }
        this.happyTimer = Math.max(this.happyTimer || 0, 0.5);
      }
    } else if (wasActive && (!this.fishInteractTimer || this.fishInteractTimer <= 0)) {
      this.expression = 'normal';
      this._syncExpressionTexture();
    }
  }

  // 물고기 입체 교감 전용 다관절 모션 트리거 ('pet': 쓰다듬기 / 'feed': 양손 빛방울 건네기 / 'swim': 물방울 고리 불기 & 돌핀 유영 / 'evolve': 진화 만세 축하 / 'farewell': 눈물 맺힌 작별 손인사)
  triggerFishInteract(type = 'pet', duration = 2.2) {
    this.fishInteractType = type || 'pet';
    this.fishInteractDuration = Math.max(0.5, duration);
    this.fishInteractTimer = this.fishInteractDuration;
    this.happyTimer = this.fishInteractDuration + 0.4;
    this.expression = type === 'farewell'
      ? 'teary'
      : (type === 'pet' || type === 'feed' || type === 'evolve')
      ? 'joy'
      : 'happy';
    this._syncExpressionTexture();
  }

  // 먼 대양으로 물고기를 독립시킬 때 눈가에 눈물이 맺힌 채 천천히 손을 흔드는 6초 감동 작별 인사!
  triggerFarewellCry(duration = 6.0) {
    this.triggerFishInteract('farewell', duration);
  }

  setResting(resting) {
    this.isResting = resting;
  }

  setSwimStyle(style, triggerPreview = false) {
    const next = (!style || style === 'breaststroke') ? 'freestyle' : style;
    const changed = this.swimStyle !== next;
    this.swimStyle = next;
    if (next !== 'backfloat' && this.isOtterFloating) {
      this.isOtterFloating = false;
      if (this.otterClamGroup) this.otterClamGroup.visible = false;
    }
    if (triggerPreview || (changed && this.swimBlend > 0.2)) {
      this.stylePreviewTimer = 2.4;
    }
  }

  setOtterFloat(active) {
    this.isOtterFloating = Boolean(active);
    if (this.otterClamGroup) this.otterClamGroup.visible = this.isOtterFloating;
  }

  _applyShadowFlagToMeshes() {
    const cast = Boolean(this._shadowCastAllowed && this._crowdLODTier === 0);
    if (this._shadowCasters) {
      for (let i = 0; i < this._shadowCasters.length; i++) {
        this._shadowCasters[i].castShadow = cast;
      }
    }
    if (this._hairBaseShell) {
      this._hairBaseShell.castShadow = cast;
    }
  }

  // 100~500명 대규모 동시 접속 시 거리·시야 단계별(0:초근접 ~ 3:원거리) 디테일·폴리곤·그림자 예산 자동 조절!
  setCrowdLOD(tier = 0, allowShadow = false) {
    const nextTier = Math.max(0, Math.min(3, tier | 0));
    const nextShadow = Boolean(allowShadow && nextTier === 0);
    if (this._crowdLODTier === nextTier && this._shadowCastAllowed === nextShadow) return;

    this._crowdLODTier = nextTier;
    this._shadowCastAllowed = nextShadow;
    this._applyShadowFlagToMeshes();

    const geos = this._ensureSharedGeos();
    if (this.headMesh) {
      this.headMesh.geometry = nextTier === 0 ? geos.head : (nextTier === 1 ? geos.headLod1 : geos.headLod2);
    }
    if (this.torsoMesh) {
      this.torsoMesh.geometry = nextTier === 0 ? geos.torso : (nextTier === 1 ? geos.torsoLod1 : geos.torsoLod2);
    }
    if (this._hairBaseShell) {
      const style = this.config.hairStyle || 'bob';
      const isFullHat = FULL_CROWN_HATS.includes(this._getEffectiveHeadgear());
      const lodBand = nextTier === 0 ? 0 : (nextTier === 1 ? 1 : 2);
      const tpl = this._getCachedHairTemplate(style, isFullHat, lodBand);
      if (tpl && tpl.hairGeo && this._hairBaseShell.geometry !== tpl.hairGeo) {
        this._hairBaseShell.geometry = tpl.hairGeo;
      }
    }

    const showMicro = nextTier < 2;
    if (this._earBlushMeshes) {
      for (let i = 0; i < this._earBlushMeshes.length; i++) {
        this._earBlushMeshes[i].visible = showMicro;
      }
    }
    if (this._soleWeltMeshes) {
      if (geos.soleCombined && geos.soleSimple) {
        const targetSoleGeo = showMicro ? geos.soleCombined : geos.soleSimple;
        for (let i = 0; i < this._soleWeltMeshes.length; i++) {
          this._soleWeltMeshes[i].geometry = targetSoleGeo;
        }
      } else {
        for (let i = 0; i < this._soleWeltMeshes.length; i++) {
          this._soleWeltMeshes[i].visible = showMicro;
        }
      }
    }
    const coordi = OUTFIT_COORDI_SPEC[this.config.outfit] || OUTFIT_COORDI_SPEC.marine;
    const isLongSleeve = coordi.sleeve === 'long';
    if (this.cuffMeshes) {
      for (let i = 0; i < this.cuffMeshes.length; i++) {
        this.cuffMeshes[i].visible = !isLongSleeve && showMicro;
      }
    }
    if (nextTier >= 2 && this.expression === 'blink') {
      this.expression = 'normal';
      this._syncExpressionTexture();
    }
  }

  setTowelLying(active) {
    this.isTowelLying = Boolean(active);
    if (this.isTowelLying && this.bodyPivot) {
      this.bodyPivot.position.y = 0.23;
      this.bodyPivot.position.z = 0.62;
    } else if (!this.isTowelLying && this.bodyPivot) {
      this.bodyPivot.position.z = 0;
    }
  }

  update(
    dt,
    {
      isMoving = false,
      isUnderwater = false,
      isSurface = false,
      isSurfaceSwimming = false,
      speedRatio = 0.0,
      isResting = this.isResting,
      isOtterFloating = this.isOtterFloating,
      isTowelLying = this.isTowelLying,
      isSwingSeated = false,
      swingAngle = 0,
      turnRoll = 0.0,
      verticalPitch = 0.0,
      swimStyle = this.swimStyle,
      isRidingCreature = false,
      rideArchetype = 'dorsal_grip',
      rideBoostRatio = 0.0
    } = {}
  ) {
    if (window.Game && window.Game._opalTimeUniform) {
      window.Game._opalTimeUniform.value = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    }
    const normSwimStyle = (!swimStyle || swimStyle === 'breaststroke') ? 'freestyle' : swimStyle;
    if (normSwimStyle !== this.swimStyle) {
      this.setSwimStyle(normSwimStyle, false);
    }
    this.currentStrokeSurge = 0;
    if (this.stylePreviewTimer > 0) {
      this.stylePreviewTimer = Math.max(0, this.stylePreviewTimer - dt);
    }

    const onSurface = Boolean(isSurface || isSurfaceSwimming);
    const inWater = Boolean(isUnderwater || onSurface || isOtterFloating);

    // 육지 산책 시에는 즉각적이고 경쾌하게 반응(14.5 / 10.5)하고, 물속에서는 유영 글라이드 감각(7.4 / 4.5) 유지!
    const targetMove = isMoving ? Math.max(0.22, Math.min(1.0, speedRatio)) : 0.0;
    const blendRate = inWater
      ? (isMoving ? 7.4 : 4.5)
      : (isMoving ? 14.5 : 10.5);
    this.moveBlend += (targetMove - this.moveBlend) * Math.min(1, dt * blendRate);

    const previewBlend = this.stylePreviewTimer > 0
      ? Math.min(1.0, this.stylePreviewTimer / 0.30) * 0.92
      : 0.0;
    const swimStrokeBlend = Math.max(this.moveBlend, previewBlend);

    this.idlePhase += dt * 1.72;
    this.walkCycle += dt * (2.8 + this.moveBlend * 8.8);
    this.swimCycle += dt * (1.65 + swimStrokeBlend * 3.70);
    this.animTime = this.idlePhase;

    this.smoothTurnRoll += (turnRoll - this.smoothTurnRoll) * Math.min(1, dt * (inWater ? 6.5 : 11.5));
    this.smoothVertPitch += (verticalPitch - this.smoothVertPitch) * Math.min(1, dt * 5.5);

    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
    }
    if (this.jumpTimer > 0) {
      if (inWater || isResting || isTowelLying) {
        this.jumpTimer = 0;
        this.skyJumpStage = 0;
        this._externalSkyJumpArc = false;
      } else {
        this.jumpTimer = Math.max(0, this.jumpTimer - dt);
        if (this.jumpTimer <= 0) {
          this.skyJumpStage = 0;
          this._externalSkyJumpArc = false;
        }
      }
    } else if (this.skyJumpStage || this._externalSkyJumpArc) {
      this.skyJumpStage = 0;
      this._externalSkyJumpArc = false;
    }
    if (this.isHoldingSparkler || this.sparklerTimer > 0) {
      if (isUnderwater || isSurface || isOtterFloating) {
        this.stopSparkler();
      } else {
        this.isHoldingSparkler = true;
        this.sparklerTimer = 999999;
        if (this.sparklerGroup && !this.sparklerGroup.visible) {
          this.sparklerGroup.visible = true;
        }
        if (this.sparklerHaloMesh) {
          const sPulse = 0.88 + 0.34 * Math.abs(Math.sin(this.animTime * 34.0));
          this.sparklerHaloMesh.scale.setScalar(sPulse);
          this.sparklerHaloMesh.rotation.x += dt * 18.5;
          this.sparklerHaloMesh.rotation.y += dt * 23.0;
          this.sparklerHaloMesh.rotation.z += dt * 15.2;
        }
        if (this._sparklerCoreNeedles) {
          for (let i = 0; i < this._sparklerCoreNeedles.length; i++) {
            const cn = this._sparklerCoreNeedles[i];
            const jitter = 0.45 + 0.95 * Math.abs(Math.sin(this.animTime * 42.0 + cn.phase));
            cn.mesh.scale.set(0.85 + 0.3 * jitter, cn.baseLen * jitter, 0.85 + 0.3 * jitter);
          }
        }
      }
    }

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      if (this.emoteTimer <= 0) {
        this.emoteType = null;
      }
    }
    if (this.fishInteractTimer > 0) {
      this.fishInteractTimer = Math.max(0, this.fishInteractTimer - dt);
      if (this.fishInteractTimer <= 0) {
        this.fishInteractType = null;
        if (this.fishObserveMode) {
          if (this.expression !== 'happy') {
            this.expression = 'happy';
            this._syncExpressionTexture();
          }
        }
      }
    } else if (this.fishObserveMode) {
      if (this.expression !== 'happy' && this.expression !== 'joy') {
        this.expression = 'happy';
        this._syncExpressionTexture();
      }
    } else if (this.marshmallowState === 'eating' && this.marshmallowEatTimer > 0) {
      // 마시멜로를 먹는 동안에는 eat_open / eat_chew_a / eat_chew_b 표정을 최우선 유지
    } else if (this.happyTimer > 0) {
      this.happyTimer -= dt;
      if (this.happyTimer <= 0) {
        if (this.expression !== 'normal') {
          this.expression = 'normal';
          this._syncExpressionTexture();
        }
      }
    } else if (this._crowdLODTier < 2) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        if (this.expression === 'normal') {
          this.expression = 'blink';
          this._syncExpressionTexture();
          this.blinkTimer = 0.11;
        } else {
          if (this.expression !== 'normal') {
            this.expression = 'normal';
            this._syncExpressionTexture();
          }
          this.blinkTimer = 3.0 + Math.random() * 3.8;
        }
      }
    }

    const targetSwim = inWater ? 1 : 0;
    this.swimBlend += (targetSwim - this.swimBlend) * Math.min(1, dt * 6.2);

    // 육지 산책 중에는 발 오리발 블레이드를 숨겨 단정한 신발로 걷고, 물속·옷장 미리보기에서만 오리발 착용!
    const showFins = (this.config.floatie === 'fins') && (this.swimBlend > 0.15 || this.isWardrobePreview);
    if (this.leftFinGroup && this.rightFinGroup) {
      this.leftFinGroup.visible = showFins;
      this.rightFinGroup.visible = showFins;
    }

    // 스노클 물안경: 평상시엔 앞머리 바깥 이마 위에 선명하게 얹혀 있고, 잠수 시 눈 위로 착 내려오기!
    if (this.gogglesRig) {
      this.gogglesRig.position.y = -0.02 * (1 - this.swimBlend) - 0.045 * this.swimBlend;
      this.gogglesRig.position.z = 0.046 * (1 - this.swimBlend) + 0.022 * this.swimBlend;
      this.gogglesRig.rotation.x = -0.38 * (1 - this.swimBlend) + 0.02 * this.swimBlend;
    }

    const idleT = this.idlePhase;
    const m = this.moveBlend;
    const lerp = (a, b, w) => a + (b - a) * w;
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const dampRot = (cur, dst, rate = 10) => cur + (dst - cur) * Math.min(1, dt * rate);

    // 세부 관절(팔꿈치·손목·무릎·발목) 목표 각도 기본값
    let lElbowX = 0, rElbowX = 0, lElbowZ = 0, rElbowZ = 0;
    let lHandX = 0, rHandX = 0, lHandZ = 0, rHandZ = 0;
    let lKneeX = 0, rKneeX = 0;
    let lFootX = 0, rFootX = 0;
    let headRollZ = 0;

    let marshCheerProgress = -1;
    if (this.marshSuccessTimer > 0) {
      if (inWater || !this.marshmallowState || this.marshmallowState === 'off' || this.marshmallowState === 'eating') {
        this.marshSuccessTimer = 0;
      } else {
        this.marshSuccessTimer = Math.max(0, this.marshSuccessTimer - dt);
        marshCheerProgress = 1 - (this.marshSuccessTimer / 0.88);
      }
    }
    const activeEmote = this.emoteTimer > 0 ? (this.emoteType || 'wave') : (this.waveTimer > 0 ? 'wave' : null);
    const isHoldingMarshProp = Boolean(
      !isUnderwater &&
      !isSurface &&
      !isTowelLying &&
      !activeEmote &&
      this.marshmallowState &&
      this.marshmallowState !== 'off' &&
      this.marshmallowState !== 'eating'
    );
    const activeOtterPose = Boolean(isOtterFloating && this.moveBlend < 0.14 && this.stylePreviewTimer <= 0);
    if (this.otterClamGroup) this.otterClamGroup.visible = activeOtterPose;
    const hasRingFloatie = RING_FLOATIES.includes(this.config.floatie);

    if (activeOtterPose) {
      // 해달처럼 배 위에 진주조개를 꼭 안고 둥실둥실 떠다니는 힐링 포즈
      const bob = Math.sin(idleT * 0.85) * 0.06;
      this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.26 + bob, 7);
      this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0, 7);
      this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, -1.28 + Math.sin(idleT * 0.7) * 0.035, 6);
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 6);
      this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, Math.sin(idleT * 0.65) * 0.05, 6);
      this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, 0.22, 6);
      this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, Math.sin(idleT * 0.5) * 0.05, 6);
      this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.78, 8);
      this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.78, 8);
      this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0, 8);
      this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, 0, 8);
      this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.32, 8);
      this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.32, 8);
      lElbowX = -0.55; rElbowX = -0.55;
      lElbowZ = -0.25; rElbowZ = 0.25;

      const footWave = Math.sin(idleT * 1.4) * 0.16;
      this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, 0.06 + footWave, 8);
      this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, 0.06 - footWave, 8);
      this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.06, 8);
      this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.06, 8);
      lKneeX = 0.28 + Math.max(0, -footWave) * 0.35;
      rKneeX = 0.28 + Math.max(0, footWave) * 0.35;
      lFootX = 0.25 + Math.sin(idleT * 1.4 - 0.8) * 0.18;
      rFootX = 0.25 - Math.sin(idleT * 1.4 - 0.8) * 0.18;

      this.bodyPivot.scale.set(1, 1, 1);
      this.blobShadow.visible = false;

    } else if (isTowelLying) {
      // 섬 해변에 파스텔 타올 자리를 펴고 타올 정중앙(머리=베개 중앙 -0.56, 몸통=0.0, 발=+0.62)에 편안히 눕는 포즈!
      const breath = 1 + Math.sin(idleT * 0.95) * 0.014;
      this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.23, 10);
      this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0.62, 10);
      this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, -1.48, 8);
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 8);
      this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, Math.sin(idleT * 0.5) * 0.02, 7);

      // 베개 위에서 턱을 살짝 당겨 편안하게 하늘과 해변을 감상
      this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, 0.34, 7);
      this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, Math.sin(idleT * 0.45) * 0.09, 6);

      // 양팔을 몸 옆·배 위에 포근히 내려놓고 발끝만 바닷바람에 살랑살랑 까딱임
      this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.35, 8);
      this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.35, 8);
      this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0, 8);
      this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, 0, 8);
      this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.26, 8);
      this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.26, 8);
      lElbowX = -0.38; rElbowX = -0.38;
      lElbowZ = -0.18; rElbowZ = 0.18;

      const toeSwing = Math.sin(idleT * 1.35) * 0.10;
      this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, -0.06 + toeSwing, 8);
      this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, -0.06 - toeSwing, 8);
      this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.09, 8);
      this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.09, 8);
      lKneeX = 0.14; rKneeX = 0.14;
      lFootX = 0.16 + toeSwing * 1.2;
      rFootX = 0.16 - toeSwing * 1.2;

      this.bodyPivot.scale.set(breath, 1 / breath, breath);
      this.blobShadow.visible = false;

    } else if (isResting) {
      // 해저 온천 기포 쉼터 방석 또는 해변 아지트 캔버스 의자 위에서 편안히 앉아 쉬는 휴식 포즈!
      const isRoastingMarsh = Boolean(
        !isUnderwater &&
        !this.isCarryingMarshmallow &&
        this.marshmallowState &&
        this.marshmallowState !== 'off' &&
        this.marshmallowState !== 'eating'
      );
      const sway = isRoastingMarsh ? 0 : Math.sin(idleT * 0.75);
      const isLandChairSit = !isUnderwater;
      const isSwingSit = Boolean(isLandChairSit && isSwingSeated && !isRoastingMarsh);
      const baseSitY = isLandChairSit ? 0.0 : (0.05 + Math.sin(idleT * 1.1) * 0.028);
      if (isRoastingMarsh && marshCheerProgress >= 0) {
        const u = marshCheerProgress;
        const cheerBounce = Math.sin(u * Math.PI * 2) * 0.032 * (1 - u * 0.35);
        this.bodyPivot.position.y = baseSitY + cheerBounce;
      } else {
        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, baseSitY, 10);
      }
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 7);
      this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, sway * (isLandChairSit ? 0.025 : 0.045), 7);
      if (!isRoastingMarsh) {
        const targetSitZ = isLandChairSit ? 0.02 : 0.0;
        const targetReclineX = isSwingSit ? (-0.14 + swingAngle * 0.62) : (isLandChairSit ? -0.18 : -0.08);
        this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, targetSitZ, 10);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, targetReclineX, isSwingSit ? 10 : 8);
        this.headGroup.rotation.x = dampRot(
          this.headGroup.rotation.x,
          (isLandChairSit ? 0.12 : 0) + Math.sin(idleT * 0.6) * 0.045,
          10
        );
        this.headGroup.rotation.y = dampRot(
          this.headGroup.rotation.y,
          Math.sin(idleT * 0.45) * (isLandChairSit ? 0.06 : 0),
          7
        );
      }

      if (isSwingSit) {
        const fwd = Math.max(-0.6, Math.min(0.6, -swingAngle));
        const swingLegX = -1.24 - fwd * 0.34;
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, swingLegX, 10);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, swingLegX, 10);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.10, 8);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.10, 8);
        lKneeX = Math.max(0.06, 0.56 - fwd * 0.92);
        rKneeX = Math.max(0.06, 0.56 - fwd * 0.92);
        lFootX = 0.18; rFootX = 0.18;
      } else {
        const legSitX = isLandChairSit ? -1.26 : -1.32;
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, legSitX, 8);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, legSitX, 8);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.12, 8);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.12, 8);
        lKneeX = isLandChairSit ? 0.62 : 0.48;
        rKneeX = isLandChairSit ? 0.62 : 0.48;
        lFootX = 0.18; rFootX = 0.18;
      }

      if (isSwingSit) {
        const gripBounce = swingAngle * 0.14;
        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.86 + gripBounce, 10);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.24, 10);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.84, 10);
        lElbowX = -0.48;
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.86 + gripBounce, 10);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.24, 10);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.84, 10);
        rElbowX = -0.48;
      } else {
        const sitArmZ = hasRingFloatie ? 0.72 : 0.20;
        const sitArmX = hasRingFloatie ? -0.34 : -0.28;
        if (isRoastingMarsh && marshCheerProgress >= 0) {
          const cheerLift = Math.sin(marshCheerProgress * Math.PI);
          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(sitArmX, -0.58, cheerLift), 16);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0, 14);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-sitArmZ, -0.36, cheerLift), 16);
          lElbowX = lerp(hasRingFloatie ? -0.36 : -0.28, -0.52, cheerLift);
        } else {
          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, sitArmX + (isRoastingMarsh ? 0 : Math.sin(idleT * 0.9) * 0.05), 8);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0, 8);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -sitArmZ, 8);
          lElbowX = hasRingFloatie ? -0.36 : -0.28;
        }
        if (!isRoastingMarsh) {
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, sitArmX - Math.sin(idleT * 0.9) * 0.05, 8);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, 0, 8);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, sitArmZ, 8);
          rElbowX = hasRingFloatie ? -0.36 : -0.28;
        }
        if (hasRingFloatie) {
          lElbowZ = -0.14;
          if (!isRoastingMarsh) rElbowZ = 0.14;
        }
      }

      const breath = isRoastingMarsh ? 1.0 : (1 + Math.sin(idleT * 1.0) * 0.015);
      this.bodyPivot.scale.set(breath, 1 / breath, breath);
      this.blobShadow.visible = false;

    } else if (this.swimBlend < 0.5) {
      // =========================================================================
      // 해변 모래사장 산책 (즉각적인 반응성 & 몸통 바깥으로 시원하게 뻗은 경쾌한 걸음)
      // =========================================================================
      const w = this.walkCycle;
      const walkBob = Math.abs(Math.sin(w)) * 0.088;
      const idleBob = (Math.sin(idleT * 1.1) + 1) * 0.012;

      this.bodyPivot.position.y = lerp(idleBob, walkBob, m);
      this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0, 15);

      if (isHoldingMarshProp) {
        this.bodyPivot.scale.set(1, 1, 1);
      } else {
        const squash = lerp(1 + Math.sin(idleT * 1.1) * 0.01, 1 + Math.sin(w * 2) * 0.024, m);
        this.bodyPivot.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      }

      const marshSwayScale = isHoldingMarshProp ? 0.18 : 1.0;
      const targetBodyX = m * 0.095 + this.swimBlend * 0.45;
      const targetBodyZ = (lerp(0, Math.sin(w) * 0.045, m) + this.smoothTurnRoll * 0.36) * marshSwayScale;
      this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, targetBodyX, 15);
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, Math.sin(w) * 0.07 * m * marshSwayScale, 15);
      this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, targetBodyZ, 15);

      this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -targetBodyX * 0.65, 14);
      this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.25, 14);

      const sinW = Math.sin(w);
      const legSwing = sinW * 0.58 * m;
      this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, legSwing, 20);
      this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, -legSwing, 20);
      this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, 0, 14);
      this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0, 14);
      lKneeX = Math.max(0, -sinW) * 0.46 * m;
      rKneeX = Math.max(0, sinW) * 0.46 * m;
      lFootX = sinW * 0.17 * m;
      rFootX = -sinW * 0.17 * m;

      // 왼팔(x<0)은 음수 Z 회전 시 바깥(-X), 오른팔(x>0)은 양수 Z 회전 시 바깥(+X)으로 뻗음!
      // 튜브 착용 시에는 양팔이 튜브 위로 포근하게 얹혀 튜브 바깥쪽으로 귀엽게 나오도록 설정!
      const restArmZ = hasRingFloatie ? 0.76 : 0.32;
      const baseArmX = hasRingFloatie ? -0.24 : 0;
      const armSwingX = sinW * (hasRingFloatie ? 0.28 : 0.52);
      this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, baseArmX + lerp(Math.sin(idleT * 0.9) * 0.05, -armSwingX, m), 18);
      this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, hasRingFloatie ? -0.14 : 0, 14);
      this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -restArmZ - Math.sin(idleT * 0.8) * 0.02, 14);
      const baseElbowBend = hasRingFloatie ? -0.32 : -0.14;
      lElbowX = baseElbowBend - Math.max(0, sinW) * (hasRingFloatie ? 0.18 : 0.28) * m;
      if (hasRingFloatie) {
        lElbowZ = -0.16;
      }
      if (!isHoldingMarshProp) {
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, baseArmX + lerp(-Math.sin(idleT * 0.9) * 0.05, armSwingX, m), 18);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, hasRingFloatie ? 0.14 : 0, 14);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, restArmZ + Math.sin(idleT * 0.8) * 0.02, 14);
        rElbowX = baseElbowBend - Math.max(0, -sinW) * (hasRingFloatie ? 0.18 : 0.28) * m;
        if (hasRingFloatie) {
          rElbowZ = 0.16;
        }
      }
      if (this.jumpTimer > 0) {
        const jDur = Math.max(0.45, this.jumpDuration || 0.66);
        const jProg = Math.max(0, Math.min(1, 1 - this.jumpTimer / jDur));
        const extSky = Boolean(this._externalSkyJumpArc);
        const skyStg = this.skyJumpStage || 0;
        if (jProg < 0.14) {
          const crouch = Math.sin((jProg / 0.14) * Math.PI);
          if (!extSky) this.bodyPivot.position.y -= crouch * 0.055;
          if (!isHoldingMarshProp) {
            this.bodyPivot.scale.set(1 + crouch * 0.06, 1 - crouch * 0.09, 1 + crouch * 0.06);
          }
          lKneeX += crouch * 0.36;
          rKneeX += crouch * 0.36;
          if (this.blobShadow && this.blobShadow.scale) this.blobShadow.scale.set(1, 1, 1);
        } else if (jProg < 0.82) {
          const airU = (jProg - 0.14) / 0.68;
          const arc = Math.sin(airU * Math.PI);
          const stretch = Math.sin(airU * Math.PI * 2.0) * 0.045;
          if (!extSky) this.bodyPivot.position.y += arc * 0.60;
          if (!isHoldingMarshProp) {
            this.bodyPivot.scale.set(1 - stretch * 0.40, 1 + stretch, 1 - stretch * 0.40);
          }

          if (skyStg >= 4) {
            const spinTurns = skyStg >= 10 ? 3 : (skyStg >= 7 ? 2 : 1);
            const spinU = smoothstep(0.06, 0.92, airU);
            this.bodyPivot.rotation.y = spinU * Math.PI * 2 * spinTurns;
          }

          if (skyStg >= 3) {
            // 3단·5단 스카이 점프 공중 양손 만세 환호 포즈
            const cheerMix = Math.min(1, arc * 1.35);
            const cheerWave = Math.sin(idleT * 10.5) * 0.12 * cheerMix;
            this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(baseArmX, -0.34, cheerMix), 20);
            this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-restArmZ, -2.42 - cheerWave, cheerMix), 20);
            lElbowX = lerp(lElbowX, -0.22, cheerMix);
            if (!isHoldingMarshProp) {
              this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, lerp(baseArmX, -0.34, cheerMix), 20);
              this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, lerp(restArmZ, 2.42 + cheerWave, cheerMix), 20);
              rElbowX = lerp(rElbowX, -0.22, cheerMix);
            }
          } else {
            // 양팔은 위로 들지 않고 몸통·튜브 옆 아래쪽에 자연스럽게 유지 (걸을 때는 보행 팔 스윙 유지)
            this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, baseArmX + lerp(0.10 * arc, -armSwingX * 0.65, m), 18);
            this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -(restArmZ + 0.06 * arc), 18);
            if (!isHoldingMarshProp) {
              this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, baseArmX + lerp(0.10 * arc, armSwingX * 0.65, m), 18);
              this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, (restArmZ + 0.06 * arc), 18);
            }
          }

          // 다리는 공중에서 무릎을 귀엽게 살짝 접어 폴짝 뛰는 포즈 (이동 중일 때는 달리기 보폭과 자연스럽게 블렌딩)
          const walkLegL = legSwing * 0.85;
          const walkLegR = -legSwing * 0.85;
          this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, lerp(-0.28 * arc, walkLegL - 0.18 * arc, m), 22);
          this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, lerp(0.18 * arc, walkLegR + 0.18 * arc, m), 22);
          this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.08 * arc, 20);
          this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.08 * arc, 20);
          lKneeX = lerp(lKneeX, 0.58, arc);
          rKneeX = lerp(rKneeX, 0.68, arc);
          lFootX = lerp(lFootX, 0.24, arc);
          rFootX = lerp(rFootX, 0.28, arc);

          const shScale = extSky ? Math.max(0.28, 1 - arc * 0.65) : Math.max(0.54, 1 - arc * 0.40);
          if (this.blobShadow && this.blobShadow.scale) this.blobShadow.scale.set(shScale, shScale, 1);
        } else {
          const landU = (jProg - 0.82) / 0.18;
          const landBump = Math.sin(landU * Math.PI);
          if (!extSky) this.bodyPivot.position.y -= landBump * 0.04;
          if (!isHoldingMarshProp) {
            this.bodyPivot.scale.set(1 + landBump * 0.06, 1 - landBump * 0.08, 1 + landBump * 0.06);
          }
          lKneeX += landBump * 0.28;
          rKneeX += landBump * 0.28;
          if (this.blobShadow && this.blobShadow.scale) this.blobShadow.scale.set(1, 1, 1);
        }
      } else if (this.blobShadow && this.blobShadow.scale) {
        this.blobShadow.scale.set(1, 1, 1);
      }
      const hasRealCastShadow = Boolean(this._shadowCastAllowed && this._crowdLODTier === 0);
      this.blobShadow.visible = hasRealCastShadow ? false : (this._crowdLODTier < 2);

    } else {
      // =========================================================================
      // 정밀 다관절 수중·수면 수영 모션 (8자 입영 ↔ 평영 · 자유형 · 배영둥실 · 돌핀잠영)
      // =========================================================================
      const s = this.swimCycle;
      const sm = swimStrokeBlend;
      const floatBob = Math.sin(idleT * 0.85) * 0.08;
      const surfLift = onSurface ? 1.0 : 0.0;

      // [제자리 물타기 기본 파형]: 각 영법 고유의 수평·반수평 부유 자세와 자연스럽게 섞이는 부드러운 8자 물타기
      const scullPhase = idleT * 1.35;
      const idleArmX_L = -1.18 + Math.sin(scullPhase) * 0.18;
      const idleArmX_R = -1.18 + Math.sin(scullPhase + 0.9) * 0.18;
      const idleArmZ_L = -0.34 - Math.cos(scullPhase) * 0.20;
      const idleArmZ_R = 0.34 + Math.cos(scullPhase + 0.9) * 0.20;
      const idleArmY_L = Math.sin(scullPhase * 2) * 0.20;
      const idleArmY_R = -Math.sin(scullPhase * 2) * 0.20;
      const idleElbow = -0.48 + Math.cos(scullPhase) * 0.14;
      const idleHandZ_L = Math.cos(scullPhase) * 0.32;
      const idleHandZ_R = -Math.cos(scullPhase + 0.9) * 0.32;

      const treadWave = Math.sin(idleT * 1.65);
      const idleThighL = -0.06 + treadWave * 0.20;
      const idleThighR = -0.06 - treadWave * 0.20;
      const idleKneeL = 0.30 + Math.max(0, -treadWave) * 0.32;
      const idleKneeR = 0.30 + Math.max(0, treadWave) * 0.32;
      const idleFootL = 0.26 + Math.sin(idleT * 1.65 - 0.9) * 0.20;
      const idleFootR = 0.26 - Math.sin(idleT * 1.65 - 0.9) * 0.20;

      if (isRidingCreature) {
        // [0. 바다 생물 직접 조종 라이딩 체급별 3종 등판 밀착 탑승 포즈]
        const boostFactor = Math.max(0, Math.min(1, Number(rideBoostRatio) || 0));
        const wP = s * (1.55 + boostFactor * 0.55);
        const wave0 = Math.sin(wP);
        const wave1 = Math.sin(wP - 0.72);
        const wave2 = Math.sin(wP - 1.42);
        this.currentStrokeSurge = (0.35 + boostFactor * 0.55) * m;

        if (rideArchetype === 'custom_saddle') {
          // ['custom_saddle' — 성체 개인물고기 전용: 물고기 얼굴을 가리지 않고 등 위에 오도카니 걸터앉는 안장 포즈]
          const saddlePitch = 0.18 + boostFactor * 0.08 + this.smoothVertPitch * 0.28;
          this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, -0.22 + wave0 * 0.014, 12);
          this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, -0.04 + boostFactor * 0.02, 12);
          this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, saddlePitch, 12);
          this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 10);
          this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.42, 10);

          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.12 - boostFactor * 0.06, 10);
          this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.20, 8);

          // 두 팔을 앞으로 귀엽게 모아 물고기 등 앞부분(또는 등지느러미 뒤편)을 사뿐히 짚는 손 모양
          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.66 - boostFactor * 0.08, 12);
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.66 - boostFactor * 0.08, 12);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.22, 10);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.22, 10);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.16, 12);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.16, 12);
          lElbowX = -0.34;
          rElbowX = -0.34;

          // 양다리를 물고기 볼록한 옆구리 좌우로 벌려 안정감 있게 걸터앉고 발끝을 살랑이는 자세
          const sThigh = -0.96 + wave1 * 0.08;
          const sKnee = 0.58 + Math.max(0, wave2) * 0.12;
          this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, sThigh, 12);
          this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, sThigh, 12);
          this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.46, 10);
          this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.46, 10);
          lKneeX = sKnee;
          rKneeX = sKnee;
          lFootX = 0.24;
          rFootX = 0.24;
        } else if (rideArchetype === 'wing_glide') {
          // ['wing_glide' — 만타가오리·매가오리·바다거북 등 넓은 등판 위 양손 홀드 밀착 활강형]
          const glidePitch = 1.12 + this.smoothVertPitch * 0.42;
          this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.01 + wave0 * 0.018, 12);
          this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, -0.36 + boostFactor * 0.03, 12);
          this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, glidePitch, 12);
          this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 10);
          this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.46, 10);

          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.72, 10);
          this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.22, 8);

          // 양팔을 옆으로 벌리지 않고 앞으로 나란히 뻗어 가오리 어깨/거북 등딱지 앞부분을 두 손으로 안정감 있게 잡는 자세
          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.82, 13);
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.82, 13);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.14, 10);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.14, 10);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.22, 12);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.22, 12);
          lElbowX = -0.34;
          rElbowX = -0.34;

          const gThigh = -0.02 + wave1 * 0.14;
          const gKnee = 0.10 + Math.max(0, wave2) * 0.24;
          this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, gThigh, 13);
          this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, gThigh, 13);
          this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.05, 10);
          this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.05, 10);
          lKneeX = gKnee;
          rKneeX = gKnee;
          lFootX = 0.32;
          rFootX = 0.32;
        } else if (rideArchetype === 'leviathan_cruise') {
          // ['leviathan_cruise' — 귀신고래·혹등고래·대왕고래·고래상어 등 거대한 등 위 밀착 탑승형]
          const cruisePitch = 0.96 + this.smoothVertPitch * 0.36;
          this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.02 + wave0 * 0.020, 12);
          this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, -0.34, 12);
          this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, cruisePitch, 12);
          this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 10);
          this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.52, 10);

          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.66, 10);
          this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.22, 8);

          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.76, 12);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.16, 10);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.18, 12);
          lElbowX = -0.36;

          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.76, 12);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.16, 10);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.18, 12);
          rElbowX = -0.36;

          this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, -0.05 + wave1 * 0.12, 13);
          this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, -0.05 - wave1 * 0.12, 13);
          this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.08, 10);
          this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.08, 10);
          lKneeX = 0.22;
          rKneeX = 0.22;
          lFootX = 0.30;
          rFootX = 0.30;
        } else {
          // ['dorsal_grip' — 돌고래·범고래·상어·물범 등 등지느러미 홀드 밀착 질주형]
          const dorsalPitch = 1.08 + this.smoothVertPitch * 0.48;
          this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.015 + wave0 * 0.022, 12);
          this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, -0.35 + boostFactor * 0.04, 12);
          this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, dorsalPitch, 12);
          this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 10);
          this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.72, 11);

          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.70, 10);
          this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.28, 8);

          this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.84, 13);
          this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.18, 10);
          this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.12, 13);
          lElbowX = -0.34;

          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -0.84, 13);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.18, 10);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.12, 13);
          rElbowX = -0.34;

          const dThigh = -0.03 + wave1 * 0.20;
          const dKnee = 0.10 + Math.max(0, wave2) * 0.34;
          this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, dThigh, 14);
          this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, dThigh, 14);
          this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.04, 10);
          this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.04, 10);
          lKneeX = dKnee;
          rKneeX = dKnee;
          lFootX = 0.34;
          rFootX = 0.34;
        }
      } else if (this.swimStyle === 'backfloat') {
        // [1. 배영·둥실 물멍 자세]
        // 머리 방향(+Z)으로 전진하며 하늘(+Y)을 바라보는 해부학적 배영:
        // Three.js 'XYZ' 오일러(Rx * Ry * Rz)에서 Ry(π)로 몸을 뒤집어 하늘을 향하게 한 뒤 Rx(+1.34)로 정수리를 진행 방향(+Z)에 정렬!
        const bPhase = s * 1.18;
        const backBob = Math.sin(idleT * 0.9) * 0.058;
        const backRoll = Math.cos(bPhase) * 0.20 * sm;
        this.currentStrokeSurge = (0.5 + 0.5 * Math.abs(Math.sin(bPhase))) * 0.52 * m;

        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.23 + backBob + Math.sin(bPhase * 2) * 0.024 * sm, 9.5);
        this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, Math.sin(bPhase * 2) * 0.032 * sm, 9.5);

        const idleBackPitch = surfLift > 0 ? 1.38 : 1.32;
        const moveBackPitch = surfLift > 0 ? 1.40 : 1.35;
        const targetTilt = lerp(idleBackPitch, moveBackPitch, sm) - Math.sin(idleT * 0.8) * 0.028 + this.smoothVertPitch * 0.36;
        const targetSpineYaw = Math.PI + backRoll + this.smoothTurnRoll * 0.45 + Math.sin(idleT * 0.7) * 0.03 * (1 - sm);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, targetTilt, 10.5);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, targetSpineYaw, 10.5);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, Math.sin(bPhase) * 0.05 * sm, 8.5);

        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, 0.22 - this.smoothVertPitch * 0.20, 8.5);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -backRoll * 0.35, 8.5);

        // 배영 다관절 6비트 물장구 (뒤쪽 -Z에서 허벅지 -> 무릎 -> 발끝 순차 채찍 물결)
        const kP = bPhase * 2.8;
        const kSin = Math.sin(kP);
        const thL = lerp(0.05 + treadWave * 0.14, 0.04 + kSin * 0.38, sm);
        const thR = lerp(0.05 - treadWave * 0.14, 0.04 - kSin * 0.38, sm);
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, thL, 14);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, thR, 14);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.06, 8);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.06, 8);

        lKneeX = lerp(0.22, 0.14 + Math.max(0, -Math.sin(kP - 0.82)) * 0.50, sm);
        rKneeX = lerp(0.22, 0.14 + Math.max(0, Math.sin(kP - 0.82)) * 0.50, sm);
        lFootX = lerp(0.26, 0.36 + Math.sin(kP - 1.45) * 0.28, sm);
        rFootX = lerp(0.26, 0.36 - Math.sin(kP - 1.45) * 0.28, sm);

        // 배영 양팔: 수면 위 수직 리커버리(허벅지 -> 하늘 -> 머리 앞 입수) + 수중 측면 하이엘보 물잡기(머리 앞 -> 옆구리 -> 허벅지 밀어내기)
        const computeBackstrokeArm = (sinP, cosP, dir) => {
          const pull = Math.max(0, sinP);
          const recover = Math.max(0, -sinP);
          const armX = -1.48 - cosP * 1.20;
          const armZ = dir * (0.16 + recover * 0.10 + pull * 0.92);
          const armY = dir * (-pull * 0.38 + recover * 0.14);
          const elbowX = -(pull * 0.56 + recover * 0.10);
          const handX = pull * 0.32 - recover * 0.10;
          return { armX, armY, armZ, elbowX, handX };
        };
        const bArmL = computeBackstrokeArm(Math.sin(bPhase), Math.cos(bPhase), -1);
        const bArmR = computeBackstrokeArm(Math.sin(bPhase + Math.PI), Math.cos(bPhase + Math.PI), 1);

        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(-0.30 + Math.sin(idleT * 1.1) * 0.14, bArmL.armX, sm), 12);
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, lerp(-0.30 - Math.sin(idleT * 1.1) * 0.14, bArmR.armX, sm), 12);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, lerp(0, bArmL.armY, sm), 10);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, lerp(0, bArmR.armY, sm), 10);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-0.52 - Math.cos(idleT * 1.1) * 0.14, bArmL.armZ, sm), 12);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, lerp(0.52 + Math.cos(idleT * 1.1) * 0.14, bArmR.armZ, sm), 12);

        lElbowX = lerp(-0.32, bArmL.elbowX, sm);
        rElbowX = lerp(-0.32, bArmR.elbowX, sm);
        lHandX = bArmL.handX * sm;
        rHandX = bArmR.handX * sm;

      } else if (this.swimStyle === 'dolphin') {
        // [2. 돌핀·인어 웨이브 잠영 자세]
        // 제자리에서도 유선형으로 엎드려 잔잔한 S자 파동을 타며, 이동·시연 시에는 역동적인 돌핀 킥!
        const wP = s * 1.88;
        const wave0 = Math.sin(wP);
        const wave1 = Math.sin(wP - 0.75);
        const wave2 = Math.sin(wP - 1.45);
        const wave3 = Math.sin(wP - 2.10);
        const effWave = Math.max(0.32, sm);

        const kickPower = Math.max(0, -wave2);
        this.currentStrokeSurge = kickPower * 0.85 * m;

        const dolphinY = wave0 * 0.105 * effWave;
        const surgeZ = Math.sin(wP - 1.1) * 0.06 * sm;
        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.22 + floatBob * (1 - sm * 0.5) + dolphinY, 9.5);
        this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, surgeZ, 9.5);

        const idlePitch = surfLift > 0 ? 0.64 : 0.82;
        const basePitch = surfLift > 0 ? 0.72 : 1.00;
        const swimTilt = lerp(idlePitch + Math.cos(wP) * 0.10, basePitch + Math.cos(wP) * 0.22, sm) + this.smoothVertPitch * 0.45;
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, swimTilt, 10.5);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 8);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.72 + Math.sin(idleT * 0.6) * 0.03, 8);

        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -swimTilt * (0.62 + surfLift * 0.22) - Math.cos(wP + 0.55) * 0.14 * effWave, 9);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.28, 7);

        // 2등신 두상·튜브에 팔이 절대 가려지지 않도록 어깨 앞·바깥(+Z, ±X)으로 유려하게 뻗어 물결을 타는 돌핀·인어 양팔 자세!
        const dArmPitch = lerp(-1.22 + Math.cos(wP) * 0.12, -1.36 + Math.cos(wP - 0.35) * 0.26, sm);
        const dArmSpread = lerp(0.56, 0.68, sm) + Math.sin(wP - 0.25) * 0.10 * effWave;
        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, dArmPitch, 11);
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, dArmPitch, 11);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, -0.18, 9);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, 0.18, 9);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -dArmSpread, 10);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, dArmSpread, 10);
        lElbowX = lerp(-0.30, -0.24, sm);
        rElbowX = lerp(-0.30, -0.24, sm);
        lElbowZ = lerp(0.22, 0.32, sm);
        rElbowZ = lerp(-0.22, -0.32, sm);

        // 두 다리를 가지런히 모아 인어 꼬리처럼 유려하게 휘어지는 돌핀 킥!
        const dThigh = -0.05 + wave1 * 0.48 * effWave;
        const dKnee = Math.max(0, wave2) * 0.86 * effWave + 0.08;
        const dFoot = 0.36 + wave3 * 0.34 * effWave;
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, dThigh, 14);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, dThigh, 14);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, 0.03, 10);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, -0.03, 10);
        lKneeX = dKnee;
        rKneeX = dKnee;
        lFootX = dFoot;
        rFootX = dFoot;

      } else {
        // [3. 기본: 자유형 크롤 유영 자세]
        // 제자리에서도 엎드려 한 팔을 앞으로 뻗은 자유형 글라이드 부유를 유지하고, 이동·시연 시 하이엘보 팔젓기 + 6비트 물장구!
        const pL = s * 1.32;
        const pR = pL + Math.PI;
        const sinL = Math.sin(pL), cosL = Math.cos(pL);
        const sinR = Math.sin(pR), cosR = Math.cos(pR);

        this.currentStrokeSurge = (0.4 + 0.6 * Math.max(Math.max(0, sinL), Math.max(0, sinR))) * 0.55 * m;

        const bodyRoll = cosL * 0.23 * sm;
        const undulate = Math.sin(pL * 2) * 0.038 * sm;
        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.21 + floatBob * (1 - sm * 0.45) + undulate, 9);
        this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, Math.sin(pL * 2) * 0.03 * sm, 9);

        const idlePitch = surfLift > 0 ? 0.58 : 0.78;
        const basePitch = surfLift > 0 ? 0.68 : 0.96;
        const swimTilt = lerp(idlePitch, basePitch, sm) + this.smoothVertPitch * 0.45;
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, swimTilt, 10.5);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, sinL * 0.09 * sm, 8);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.65 + bodyRoll, 8);

        // 2스트로크마다 오른팔 리커버리 타이밍에 고개를 옆으로 살짝 돌려 파푸 호흡하는 디테일!
        const breathPulse = Math.pow(Math.max(0, Math.sin(pL * 0.5 - 0.35)), 3) * sm;
        headRollZ = -breathPulse * 0.46;
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -swimTilt * (0.66 + surfLift * 0.24) + breathPulse * 0.08, 8.5);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.3 - breathPulse * 0.42, 8.5);

        const computeCrawlArm = (sinP, cosP, dir) => {
          const pull = Math.max(0, sinP);
          const recover = Math.max(0, -sinP);
          const armX = -1.44 - cosP * 1.18;
          const armZ = dir * (0.14 + pull * 0.16 + recover * 0.56);
          const armY = dir * (recover * 0.28 - pull * 0.15);
          const elbowX = -(pull * 0.54 + recover * 0.92);
          const handX = pull * 0.38 - recover * 0.16;
          return { armX, armY, armZ, elbowX, handX };
        };
        const cL = computeCrawlArm(sinL, cosL, -1);
        const cR = computeCrawlArm(sinR, cosR, 1);

        // 정지 부유 시에도 자유형 특유의 앞팔 리드 글라이드(-2.12) & 반대팔 물타기(-0.92) 실루엣 유지!
        const freeIdleArmL = -2.12 + Math.sin(scullPhase) * 0.14;
        const freeIdleArmR = -0.92 + Math.cos(scullPhase) * 0.18;
        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(freeIdleArmL, cL.armX, sm), 12);
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, lerp(freeIdleArmR, cR.armX, sm), 12);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, lerp(idleArmY_L * 0.5, cL.armY, sm), 10);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, lerp(idleArmY_R * 0.5, cR.armY, sm), 10);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-0.18, cL.armZ, sm), 11);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, lerp(0.32, cR.armZ, sm), 11);

        lElbowX = lerp(-0.22, cL.elbowX, sm);
        rElbowX = lerp(-0.46, cR.elbowX, sm);
        lHandX = cL.handX * sm;
        rHandX = cR.handX * sm;
        lHandZ = lerp(idleHandZ_L * 0.5, 0, sm);
        rHandZ = lerp(idleHandZ_R * 0.5, 0, sm);

        // 6비트 채찍 물장구 (정지 시에도 잔잔한 교차 발장구 유지)
        const kP = pL * 3.0;
        const flSin = Math.sin(kP);
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, lerp(0.06 + treadWave * 0.24, 0.08 + flSin * 0.44, sm), 15);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, lerp(0.06 - treadWave * 0.24, 0.08 - flSin * 0.44, sm), 15);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.05, 8);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.05, 8);

        lKneeX = lerp(0.22 + Math.max(0, -treadWave) * 0.26, 0.14 + Math.max(0, Math.sin(kP - 0.85)) * 0.64, sm);
        rKneeX = lerp(0.22 + Math.max(0, treadWave) * 0.26, 0.14 + Math.max(0, -Math.sin(kP - 0.85)) * 0.64, sm);
        lFootX = lerp(0.30 + treadWave * 0.16, 0.36 + Math.sin(kP - 1.5) * 0.30, sm);
        rFootX = lerp(0.30 - treadWave * 0.16, 0.36 - Math.sin(kP - 1.5) * 0.30, sm);
      }

      const jelly = 1 + Math.sin(idleT * 1.2) * 0.016;
      this.bodyPivot.scale.set(jelly, 1 / jelly, jelly);
      this.blobShadow.visible = false;
    }

    // 머리 기울기(자유형 호흡 롤 등) 및 머리카락·튜브·날개의 잔잔한 수류 흔들림(2차 물리 모션) 적용
    this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, headRollZ, 8);
    if (this.hairGroup) {
      const hairDragX = this.swimBlend * (0.06 + m * 0.12 + Math.sin(this.swimCycle * 1.7) * 0.045);
      const hairSwayZ = this.swimBlend * Math.sin(idleT * 1.5) * 0.035;
      this.hairGroup.rotation.x = dampRot(this.hairGroup.rotation.x, hairDragX, 7);
      this.hairGroup.rotation.z = dampRot(this.hairGroup.rotation.z, hairSwayZ, 7);
    }
    if (this.floatieGroup) {
      this.floatieGroup.visible = !(isResting && !isUnderwater) && !(isRidingCreature && hasRingFloatie);
      const flWobbleX = this.swimBlend * Math.sin(idleT * 1.8) * 0.055;
      const flWobbleZ = this.swimBlend * Math.cos(idleT * 1.4) * 0.045;
      this.floatieGroup.rotation.x = dampRot(this.floatieGroup.rotation.x, flWobbleX, 7);
      this.floatieGroup.rotation.z = dampRot(this.floatieGroup.rotation.z, flWobbleZ, 7);
    }

    // [v512] 디밸롭 아기천사 날개 실시간 날갯짓 + 부유 초승달 모빌 + 특별 의상 별빛 스파클 애니메이션
    if (this._crowdLODTier < 2) {
      if (this.angelWingRig && this.angelWingRig.leftPivot && this.angelWingRig.rightPivot) {
        const isAirOrSwim = Boolean((this.jumpTimer || 0) > 0 || this.swimBlend > 0.25);
        const flapSpeed = isAirOrSwim ? 8.2 : (isMoving ? 4.8 : 2.3);
        const flapAmp = isAirOrSwim ? 0.30 : (isMoving ? 0.16 : 0.09);
        const flapWave = Math.sin(idleT * flapSpeed);
        const baseY = this.angelWingRig.baseSpreadY || 0.24;
        this.angelWingRig.leftPivot.rotation.y = -(baseY + flapWave * flapAmp);
        this.angelWingRig.rightPivot.rotation.y = (baseY + flapWave * flapAmp);
        this.angelWingRig.leftPivot.rotation.z = flapWave * (flapAmp * 0.22);
        this.angelWingRig.rightPivot.rotation.z = -flapWave * (flapAmp * 0.22);
      }
      if (this.balloonBunchRig && Array.isArray(this.balloonBunchRig.stems)) {
        const moveTilt = isMoving ? 0.16 : 0.0;
        const jumpLift = (this.jumpTimer || 0) > 0 ? 0.12 : 0.0;
        for (let bi = 0; bi < this.balloonBunchRig.stems.length; bi++) {
          const st = this.balloonBunchRig.stems[bi];
          if (!st || !st.pivot) continue;
          const w1 = Math.sin(idleT * st.freq + st.phase);
          const w2 = Math.cos(idleT * (st.freq * 0.82) + st.phase);
          st.pivot.rotation.z = w1 * 0.068;
          st.pivot.rotation.x = -(moveTilt + jumpLift) + w2 * 0.052;
          st.pivot.position.y = (st.baseY || 0) + Math.sin(idleT * (st.freq * 1.15) + st.phase) * (st.bobAmp !== undefined ? st.bobAmp : 0.022);
        }
      }
      if (this.outfitSparkleRig && Array.isArray(this.outfitSparkleRig.stars)) {
        const rig = this.outfitSparkleRig;
        if (rig.group) rig.group.rotation.y = idleT * (rig.orbitSpeed || 0.55);
        for (let si = 0; si < rig.stars.length; si++) {
          const st = rig.stars[si];
          const tw = 0.72 + 0.38 * Math.sin(idleT * 3.6 + st.phase);
          st.mesh.position.y = st.baseY + Math.sin(idleT * 2.1 + st.phase) * 0.04;
          st.mesh.scale.setScalar(st.baseScale * tw);
          st.mesh.rotation.y = idleT * 1.8 + st.phase;
        }
      }
      if (this.haloRig && this.haloRig.root) {
        this.haloRig.root.position.y = (this.haloRig.baseY || 0.68) + Math.sin(idleT * 2.1) * 0.024;
        if (this.haloRig.sparkleOrbit) {
          this.haloRig.sparkleOrbit.rotation.y = idleT * 0.72;
        }
        if (Array.isArray(this.haloRig.stars)) {
          for (let hi = 0; hi < this.haloRig.stars.length; hi++) {
            const hs = this.haloRig.stars[hi];
            const tw = 0.78 + 0.34 * Math.sin(idleT * 4.0 + hs.phase);
            hs.mesh.scale.setScalar(tw);
          }
        }
      }
      if (this.legendCrownRig && this._crowdLODTier < 2) {
        if (this.legendCrownRig.squishPivot) {
          const sqAmp = isMoving ? 0.068 : 0.036;
          const sqFreq = isMoving ? 7.6 : 2.8;
          const sy = 1.0 + Math.sin(idleT * sqFreq) * sqAmp;
          const sxz = 1.0 / Math.sqrt(sy);
          this.legendCrownRig.squishPivot.scale.set(sxz, sy, sxz);
          this.legendCrownRig.squishPivot.rotation.z = Math.sin(idleT * (isMoving ? 3.8 : 1.5)) * (isMoving ? 0.052 : 0.022);
          this.legendCrownRig.squishPivot.rotation.x = Math.cos(idleT * (isMoving ? 7.6 : 2.8)) * (isMoving ? 0.032 : 0.012);
        }
        const lStars = this.legendCrownRig.sparkles;
        if (Array.isArray(lStars) && lStars.length > 0) {
          for (let si = 0; si < lStars.length; si++) {
            const ls = lStars[si];
            const pulse = 0.76 + 0.30 * Math.sin(idleT * 5.2 + ls.phase);
            ls.sprite.scale.setScalar(ls.baseScale * pulse);
            ls.sprite.position.y = ls.baseY + Math.sin(idleT * 3.1 + ls.phase) * 0.014;
          }
        }
        const lTents = this.legendCrownRig.tentacles;
        if (Array.isArray(lTents) && lTents.length > 0) {
          for (let ti = 0; ti < lTents.length; ti++) {
            const lt = lTents[ti];
            lt.pivot.rotation.x = Math.sin(idleT * 2.8 + lt.phase) * 0.075;
          }
        }
      }
    }

    // 4가지 소셜 아이콘별 완전히 구별되는 전신 안무! (1:손인사 / 2:하트키스발사 / 3:만세별점프스핀 / 4:스텝터치율동)
    if (this.cryTearGroup) this.cryTearGroup.visible = false;
    const tubeArmOut = Boolean(hasRingFloatie && !isTowelLying && !isOtterFloating);
    if (this.leftArmPivot) {
      const targetLeftX = tubeArmOut ? -0.295 : -0.255;
      const targetLeftY = tubeArmOut ? 0.695 : 0.68;
      this.leftArmPivot.position.x = lerp(this.leftArmPivot.position.x, targetLeftX, Math.min(1, dt * 12));
      this.leftArmPivot.position.y = lerp(this.leftArmPivot.position.y, targetLeftY, Math.min(1, dt * 12));
    }
    if (this.rightArmPivot) {
      const targetRightX = (activeEmote === 'wave' && !isTowelLying && !isOtterFloating) ? 0.308 : (tubeArmOut ? 0.295 : 0.255);
      const targetRightY = tubeArmOut ? 0.695 : 0.68;
      this.rightArmPivot.position.x = lerp(this.rightArmPivot.position.x, targetRightX, Math.min(1, dt * 12));
      this.rightArmPivot.position.y = lerp(this.rightArmPivot.position.y, targetRightY, Math.min(1, dt * 12));
    }
    if (this.bodyPivot && activeEmote !== 'dance') {
      this.bodyPivot.position.x = lerp(this.bodyPivot.position.x || 0, 0, Math.min(1, dt * 12));
    }
    if (activeEmote && !isTowelLying && !isOtterFloating) {
      const totalDur = Math.max(0.5, this.emoteDuration || 2.1);
      const prog = Math.max(0, Math.min(1, 1 - (this.emoteTimer > 0 ? this.emoteTimer : this.waveTimer) / totalDur));
      const envFade = Math.sin(Math.min(1, prog / 0.08) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - prog) / 0.14) * Math.PI * 0.5);

      if (activeEmote === 'wave') {
        // [1. 손인사 👋]: 왼손은 허리춤에 귀엽게 얹고 상체를 살짝 기울인 채, 오른팔을 얼굴 바깥쪽으로 활짝 들어 반갑게 인사!
        const waveOsc = Math.sin(idleT * 7.4);
        this.leftArmPivot.rotation.set(0.22 * envFade, 0.18 * envFade, -0.56 * envFade);
        lElbowX = -0.82 * envFade;
        lElbowZ = -0.34 * envFade;
        this.rightArmPivot.rotation.x = -2.90;
        this.rightArmPivot.rotation.y = 0.08;
        this.rightArmPivot.rotation.z = 1.06 + waveOsc * 0.14;
        rElbowX = -0.10;
        rElbowZ = 0.36 + waveOsc * 0.25;
        rHandZ = 0.12 + Math.sin(idleT * 7.4 + 0.45) * 0.24;
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, (-0.11 + Math.sin(idleT * 3.7) * 0.08) * envFade, 10);
        if (!isResting && this.swimBlend < 0.5) {
          this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, -0.07 * envFade, 9);
          this.bodyPivot.position.y += Math.abs(Math.sin(idleT * 5.0)) * 0.035 * envFade;
        }
      } else if (activeEmote === 'heart') {
        // [2. 하트 💕]: 전반부 머리 위 둥근 큰 하트 아치 -> 후반부 상체를 숙이고 한쪽 다리를 뒤로 콕 들며 양손 하트 키스 발사!
        if (prog < 0.44) {
          const hp = Math.min(1, prog / 0.20);
          this.leftArmPivot.rotation.set(-2.62 * hp, 0.12 * hp, 0.56 * hp);
          this.rightArmPivot.rotation.set(-2.62 * hp, -0.12 * hp, -0.56 * hp);
          lElbowX = -0.64 * hp; rElbowX = -0.64 * hp;
          lElbowZ = 0.50 * hp; rElbowZ = -0.50 * hp;
          lHandZ = 0.36 * hp; rHandZ = -0.36 * hp;
          this.headGroup.rotation.z = Math.sin(prog * Math.PI * 4.5) * 0.12;
          if (!isResting) {
            const pulse = 1 + Math.sin(prog / 0.44 * Math.PI) * 0.04;
            this.bodyPivot.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
            this.bodyPivot.position.y += Math.sin(prog / 0.44 * Math.PI) * 0.05;
          }
        } else {
          const sp = Math.min(1, (prog - 0.44) / 0.20);
          const popOut = Math.sin(Math.min(1, (prog - 0.44) / 0.56) * Math.PI);
          this.leftArmPivot.rotation.set(-1.46, -0.22 * sp, -0.24 - 0.30 * popOut);
          this.rightArmPivot.rotation.set(-1.46, 0.22 * sp, 0.24 + 0.30 * popOut);
          lElbowX = -0.20 * (1 - sp); rElbowX = -0.20 * (1 - sp);
          lHandX = -0.42 * sp; rHandX = -0.42 * sp;
          this.headGroup.rotation.z = 0.10 * popOut;
          if (!isResting) {
            this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.18 * popOut, 12);
            this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0.09 * popOut, 12);
            if (this.swimBlend < 0.5) {
              // 한쪽 다리를 뒤로 귀엽게 콕 차올리는 시그니처 하트 포즈!
              this.rightLegPivot.rotation.x = 0.46 * popOut;
              rKneeX = 0.68 * popOut;
              rFootX = 0.28 * popOut;
            }
          }
        }
      } else if (activeEmote === 'cheer') {
        // [3. 만세 ✨]: 살짝 무릎을 굽혔다가 하늘 높이 별점프(V자 만세 + 양다리 벌림)하며 360도 공중 스핀!
        if (prog < 0.14 && !isResting && this.swimBlend < 0.5) {
          const crouch = Math.sin((prog / 0.14) * Math.PI);
          this.bodyPivot.position.y -= crouch * 0.08;
          lKneeX = crouch * 0.45;
          rKneeX = crouch * 0.45;
          this.leftArmPivot.rotation.set(-0.65 * crouch, 0, -0.35);
          this.rightArmPivot.rotation.set(-0.65 * crouch, 0, 0.35);
        } else {
          const airProg = Math.max(0, Math.min(1, (prog - 0.14) / 0.86));
          const jumpArc = Math.sin(airProg * Math.PI);
          const spinAngle = airProg < 0.84 ? (1 - Math.pow(1 - airProg / 0.84, 1.85)) * Math.PI * 2 : 0;
          const cheerFlutter = Math.sin(idleT * 11.0) * 0.14;
          this.leftArmPivot.rotation.set(-2.74, 0, -0.48 - cheerFlutter);
          this.rightArmPivot.rotation.set(-2.74, 0, 0.48 + cheerFlutter);
          lElbowX = -0.10; rElbowX = -0.10;
          if (!isResting) {
            this.bodyPivot.position.y += jumpArc * 0.48;
            this.bodyPivot.rotation.y = spinAngle;
            lKneeX = (1 - jumpArc) * 0.20 + jumpArc * 0.34;
            rKneeX = (1 - jumpArc) * 0.20 + jumpArc * 0.22;
            this.leftLegPivot.rotation.z = -0.26 * jumpArc;
            this.rightLegPivot.rotation.z = 0.26 * jumpArc;
          }
          this.headGroup.rotation.x = -0.22 * jumpArc;
        }
      } else if (activeEmote === 'dance') {
        // [4. 율동 🎵]: 좌우 스텝터치 이동 + 골반·무릎 리듬 바운스 + 양팔 교차 트로피컬 웨이브 댄스!
        const beat = prog * Math.PI * 8.0;
        const sway = Math.sin(beat);
        const halfSway = Math.sin(beat * 0.5);
        const bounce = Math.abs(Math.cos(beat));
        // 양팔이 박자에 맞춰 위·아래 비대칭 풍차 웨이브로 신나게 춤춤!
        this.leftArmPivot.rotation.set(-1.65 - sway * 0.68, 0.18 * sway, -0.58 - Math.max(0, sway) * 0.35);
        this.rightArmPivot.rotation.set(-1.65 + sway * 0.68, 0.18 * sway, 0.58 + Math.max(0, -sway) * 0.35);
        lElbowX = -0.56 + sway * 0.24;
        rElbowX = -0.56 - sway * 0.24;
        lElbowZ = 0.24 + sway * 0.18;
        rElbowZ = -0.24 + sway * 0.18;
        lHandZ = Math.cos(beat) * 0.34;
        rHandZ = -Math.cos(beat) * 0.34;
        this.headGroup.rotation.z = -sway * 0.18 * envFade;
        this.headGroup.rotation.y = halfSway * 0.24 * envFade;
        if (!isResting) {
          this.bodyPivot.position.x = sway * 0.17 * envFade;
          this.bodyPivot.position.y += bounce * 0.105 * envFade;
          this.bodyPivot.rotation.z = sway * 0.16 * envFade;
          this.bodyPivot.rotation.y = -sway * 0.28 * envFade;
          if (this.swimBlend < 0.5) {
            this.leftLegPivot.rotation.x = -Math.max(0, sway) * 0.42 * envFade;
            this.rightLegPivot.rotation.x = -Math.max(0, -sway) * 0.42 * envFade;
            this.leftLegPivot.rotation.z = -0.14 * Math.max(0, -sway) * envFade;
            this.rightLegPivot.rotation.z = 0.14 * Math.max(0, sway) * envFade;
            lKneeX = Math.max(0, sway) * 0.62 * envFade;
            rKneeX = Math.max(0, -sway) * 0.62 * envFade;
          }
        }
      } else if (activeEmote === 'cry') {
        // [5. 훌쩍울기 😭]: 물섬의 부드러운 힐링 템포에 맞춰 고개를 살짝 숙여 갸웃거리며 양손으로 눈가를 톡톡 훔치는 귀여운 모션!
        const wipeWave = Math.sin(idleT * 5.2);
        const gentleSob = Math.abs(Math.sin(idleT * 4.4)) * envFade;
        const slowSway = Math.sin(idleT * 2.8) * envFade;

        // 양손을 눈가 바깥쪽 볼 옆으로 살포시 올려 번갈아 톡톡 눈물을 훔침 (얼굴 중앙의 예쁜 눈·입은 가리지 않음!)
        this.leftArmPivot.rotation.set(
          dampRot(this.leftArmPivot.rotation.x, (-1.82 + wipeWave * 0.16) * envFade, 12),
          dampRot(this.leftArmPivot.rotation.y, 0.34 * envFade, 12),
          dampRot(this.leftArmPivot.rotation.z, (-0.42 - gentleSob * 0.08) * envFade, 12)
        );
        this.rightArmPivot.rotation.set(
          dampRot(this.rightArmPivot.rotation.x, (-1.82 - wipeWave * 0.16) * envFade, 12),
          dampRot(this.rightArmPivot.rotation.y, -0.34 * envFade, 12),
          dampRot(this.rightArmPivot.rotation.z, (0.42 + gentleSob * 0.08) * envFade, 12)
        );
        lElbowX = (-0.88 + wipeWave * 0.14) * envFade;
        rElbowX = (-0.88 - wipeWave * 0.14) * envFade;
        lElbowZ = 0.32 * envFade;
        rElbowZ = -0.32 * envFade;
        lHandX = (-0.22 + wipeWave * 0.16) * envFade;
        rHandX = (-0.22 - wipeWave * 0.16) * envFade;

        // 고개를 살짝 숙이고 좌우로 아련하게 갸웃거리며 어깨가 포근하게 들썩임
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, (0.18 + gentleSob * 0.07) * envFade, 11);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, slowSway * 0.14, 11);
        headRollZ += slowSway * 0.10;
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, headRollZ, 11);

        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, (isResting ? 0.16 : 0.10) + gentleSob * 0.05, 10);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, -slowSway * 0.06, 10);

        if (!isResting) {
          const softSquash = 1 + gentleSob * 0.032;
          this.bodyPivot.scale.set(softSquash, 1 / Math.sqrt(softSquash), softSquash);
          this.bodyPivot.position.y -= gentleSob * 0.028;
          if (this.swimBlend < 0.5) {
            // 발끝을 안쪽으로 살짝 모아 꼼지락거리는 수줍고 귀여운 자세
            this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, Math.max(0, wipeWave) * 0.18 * envFade, 12);
            this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, Math.max(0, -wipeWave) * 0.18 * envFade, 12);
            lKneeX = Math.max(0, wipeWave) * 0.26 * envFade;
            rKneeX = Math.max(0, -wipeWave) * 0.26 * envFade;
          }
        }
      }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // [나만의 물고기 양방향 입체 교감 전용 다관절 모션]
    // 1) 투샷 아이컨택 대기 자세 (fishObserveMode)
    // 2) 쓰다듬기('pet') / 먹이주기('feed') / 같이 수영 물방울 고리('swim') / 진화 축하('evolve')
    // ═══════════════════════════════════════════════════════════════════════════
    const activeFishInteract = (this.fishInteractTimer > 0 && this.fishInteractType) ? this.fishInteractType : null;
    if ((this.fishObserveMode || activeFishInteract) && !isTowelLying && !isOtterFloating) {
      const fDur = Math.max(0.5, this.fishInteractDuration || 2.2);
      const fProg = activeFishInteract ? Math.max(0, Math.min(1, 1 - this.fishInteractTimer / fDur)) : 0;

      if (activeFishInteract === 'pet') {
        // [교감 ① 쓰다듬기]: 오른팔(rightArmPivot + 팔꿈치 rElbowX)을 앞으로 다정하게 뻗어 물고기 머리 높이에 맞추고,
        // 손바닥(rHandX/Z)을 부드럽게 위아래·좌우로 흔들며 물고기 이마와 등을 토닥토닥 쓰다듬음 (반달눈 'joy' + 고개 갸웃)
        const patWave = Math.sin(idleT * 9.5);
        const sideStroke = Math.cos(idleT * 6.4);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.20, 12);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, -0.16, 12);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, 0.05 * sideStroke, 10);

        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, 0.10 + patWave * 0.03, 12);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, 0.12, 12);
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.14 + sideStroke * 0.06, 12);

        // 왼팔은 가슴 옆에서 부드럽게 균형 물타기
        this.leftArmPivot.rotation.set(-0.62 + Math.sin(idleT * 2.4) * 0.10, 0.15, -0.44);
        lElbowX = -0.52;
        lElbowZ = -0.18;

        // 오른팔을 물고기 이마 앞으로 뻗어 다정하게 토닥토닥
        this.rightArmPivot.rotation.x = -1.52 + patWave * 0.15;
        this.rightArmPivot.rotation.y = -0.22 + sideStroke * 0.14;
        this.rightArmPivot.rotation.z = 0.22 + sideStroke * 0.08;
        rElbowX = -0.26 + patWave * 0.12;
        rElbowZ = 0.12;
        rHandX = 0.28 + patWave * 0.30;
        rHandZ = sideStroke * 0.26;

      } else if (activeFishInteract === 'feed') {
        // [교감 ② 먹이주기]: 전반부 양손을 가슴 앞에 모아 빛방울 먹이를 소중히 감싸 쥐었다가 물고기 앞으로 두 손을 부드럽게 펼쳐 띄워줌 ->
        // 후반부 물고기가 먹이를 삼키는 순간 기쁘게 손뼉을 치듯 두 손을 모으며 환하게 웃음('joy')
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.22, 12);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, -0.12, 12);
        if (fProg < 0.48) {
          const offerP = Math.min(1, fProg / 0.42);
          const spread = Math.max(0, (fProg - 0.18) / 0.30);
          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, 0.14 - spread * 0.08, 12);
          this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.06, 10);

          this.leftArmPivot.rotation.set(-1.28 - offerP * 0.34, 0.36 * (1 - spread * 0.65), -0.08 - spread * 0.32);
          this.rightArmPivot.rotation.set(-1.28 - offerP * 0.34, -0.36 * (1 - spread * 0.65), 0.08 + spread * 0.32);
          lElbowX = -0.58 + spread * 0.32;
          rElbowX = -0.58 + spread * 0.32;
          lElbowZ = 0.22 * (1 - spread);
          rElbowZ = -0.22 * (1 - spread);
          lHandX = -0.38;
          rHandX = -0.38;
        } else {
          const clapPhase = (fProg - 0.48) / 0.52;
          const clapOsc = Math.abs(Math.sin(clapPhase * Math.PI * 3.5));
          this.bodyPivot.position.y += clapOsc * 0.045;
          this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.06, 12);
          this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, Math.sin(clapPhase * Math.PI * 2) * 0.12, 12);

          this.leftArmPivot.rotation.set(-1.38, 0.28, -0.10 - clapOsc * 0.18);
          this.rightArmPivot.rotation.set(-1.38, -0.28, 0.10 + clapOsc * 0.18);
          lElbowX = -0.48;
          rElbowX = -0.48;
          lHandX = 0.16;
          rHandX = 0.16;
        }

      } else if (activeFishInteract === 'swim' && fProg < 0.18) {
        // [교감 ③ 같이 수영 시작]: 전방에 커다란 물방울 고리(Bubble Ring)를 후~ 불어 만들어 띄워주는 모션!
        const blowP = Math.sin((fProg / 0.18) * Math.PI);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.32 * blowP, 12);
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.12 * blowP, 12);
        this.leftArmPivot.rotation.set(-1.85 * blowP, 0.32 * blowP, -0.22);
        this.rightArmPivot.rotation.set(-1.85 * blowP, -0.32 * blowP, 0.22);
        lElbowX = -0.75 * blowP;
        rElbowX = -0.75 * blowP;

      } else if (activeFishInteract === 'evolve') {
        // [진화 축하]: 양팔을 높이 들어 반짝이는 진주빛 진화를 축하해주며 기쁘게 환호!
        const cheerWave = Math.sin(idleT * 10.0) * 0.15;
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.08, 12);
        this.bodyPivot.position.y += Math.abs(Math.sin(fProg * Math.PI * 3)) * 0.065;
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.14, 12);
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, Math.sin(fProg * Math.PI * 4) * 0.10, 12);
        this.leftArmPivot.rotation.set(-2.62, 0.12, -0.46 - cheerWave);
        this.rightArmPivot.rotation.set(-2.62, -0.12, 0.46 + cheerWave);
        lElbowX = -0.14;
        rElbowX = -0.14;

      } else if (activeFishInteract === 'farewell') {
        // [먼 대양 작별 인사]: 왼손은 가슴 위에 애틋하게 얹고, 오른팔을 높이 들어 떠나는 물고기에게 천천히 손 흔들기 ('teary' 눈물 표정)
        const slowWave = Math.sin(idleT * 3.8);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.10, 10);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, -0.08, 10);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, -0.04 + slowWave * 0.025, 10);

        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -0.06, 10);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, 0.06, 10);
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.10 + slowWave * 0.05, 10);

        // 왼손은 가슴(마음) 위에 소중히 얹음
        this.leftArmPivot.rotation.set(-1.18, 0.42, -0.16);
        lElbowX = -0.88;
        lElbowZ = 0.24;
        lHandX = -0.22;

        // 오른팔을 들어 천천히 애틋하게 손 흔들기
        this.rightArmPivot.rotation.x = -2.82;
        this.rightArmPivot.rotation.y = 0.08;
        this.rightArmPivot.rotation.z = 0.96 + slowWave * 0.16;
        rElbowX = -0.12;
        rElbowZ = 0.30 + slowWave * 0.22;
        rHandZ = 0.10 + Math.sin(idleT * 3.8 + 0.4) * 0.20;

      } else if (this.fishObserveMode && (!activeFishInteract || activeFishInteract !== 'swim')) {
        // [교감 대기 자세]: 물속에서 엎드리지 않고 상체를 세워 물고기와 다정하게 아이컨택하며 한 손으로 반갑게 인사!
        const bobWave = Math.sin(idleT * 1.9);
        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.16 + bobWave * 0.035, 9);
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.15, 10);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, -0.12, 10);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, Math.sin(idleT * 1.2) * 0.03, 9);

        const lookPitch = typeof this.fishObserveTargetPitch === 'number' ? this.fishObserveTargetPitch : 0.08;
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, lookPitch, 10);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, 0.12, 10);
        this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.07 + Math.sin(idleT * 1.6) * 0.04, 10);

        // 왼손은 부드럽게 제자리 입영 물타기, 오른손은 물고기 쪽으로 살짝 내밀어 다정하게 손짓
        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, -0.58 + Math.sin(idleT * 2.1) * 0.12, 10);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0.12, 10);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -0.46 - Math.cos(idleT * 2.1) * 0.10, 10);
        lElbowX = -0.48;
        lElbowZ = -0.16;

        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -1.16 + Math.sin(idleT * 2.6) * 0.09, 11);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.16, 11);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.30 + Math.cos(idleT * 2.6) * 0.08, 11);
        rElbowX = -0.42;
        rElbowZ = 0.16;
        rHandX = 0.18 + Math.sin(idleT * 3.4) * 0.14;
        rHandZ = Math.cos(idleT * 3.4) * 0.15;

        const tread = Math.sin(idleT * 2.0);
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, -0.08 + tread * 0.22, 11);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, -0.08 - tread * 0.22, 11);
        lKneeX = 0.32 + Math.max(0, -tread) * 0.30;
        rKneeX = 0.32 + Math.max(0, tread) * 0.30;
      }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // [해변 스파클라(불꽃놀이) 오른팔 오버레이 모션]
    // 얼굴을 절대 가리지 않도록 오른팔을 몸통 오른쪽 바깥(화면 왼쪽 여백 방향)으로 활짝 벌려
    // 서 있거나 걸을 때·모닥불/의자 착석 시·타올/선베드 눕기 시 모두 허공에서 시원하게 흔드는 오버레이 애니메이션!
    // ═══════════════════════════════════════════════════════════════════════════
    if ((this.isHoldingSparkler || this.sparklerTimer > 0) && !activeEmote && !activeFishInteract && !isOtterFloating && !isUnderwater && !isSurface) {
      const spkWave1 = Math.sin(idleT * 4.8);
      const spkWave2 = Math.sin(idleT * 9.6);
      if (isTowelLying) {
        // 타올·선베드에 누워 있을 때(bodyPivot.rotation.x ≈ -1.48): 얼굴을 가리지 않고 오른팔을 몸 바깥쪽 하늘 방향 대각선으로 들어 살랑살랑 흔듦
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -1.16 + spkWave2 * 0.08, 15);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.18 + spkWave1 * 0.08, 15);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.86 + spkWave1 * 0.16, 15);
        rElbowX = -0.32 + spkWave2 * 0.08;
        rElbowZ = 0.20 + spkWave1 * 0.14;
        rHandX = spkWave2 * 0.10;
        rHandZ = 0.08 + spkWave1 * 0.18;
      } else {
        const baseLiftX = isResting ? -0.46 : -0.42;
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, baseLiftX + spkWave2 * 0.10, 15);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.22 + spkWave1 * 0.10, 15);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 1.38 + spkWave1 * 0.22, 15);
        rElbowX = -0.26 + spkWave2 * 0.10;
        rElbowZ = 0.30 + spkWave1 * 0.18;
        rHandX = spkWave2 * 0.12;
        rHandZ = 0.10 + spkWave1 * 0.22;
        if (!isMoving) {
          this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.05 + spkWave1 * 0.05, 10);
        }
      }
    }

    // [모닥불 마시멜로 굽기(손 흔들림 없이 안정 고정) & 입 벌려('아~') 넣고 '오물오물' 씹어 먹기 모션]
    let needEatMouthAim = false;
    let eatFeedProgress = 0;
    if (this.marshmallowState && this.marshmallowState !== 'off' && !isUnderwater && !isSurface && activeEmote !== 'cry') {
      if (this.marshmallowState === 'eating' && this.marshmallowEatTimer > 0) {
        this.marshmallowEatTimer = Math.max(0, this.marshmallowEatTimer - dt);
        const dur = this.marshmallowEatDuration || 2.45;
        const elapsed = dur - this.marshmallowEatTimer;

        if (elapsed < 0.98) {
          // [1단계 (0.0~0.98초): 정면으로 돌아앉은 상태에서 동그랗게 "아~" 입을 벌리고 마시멜로를 입에 쏙 넣기!]
          if (this.expression !== 'eat_open') {
            this.expression = 'eat_open';
            this._syncExpressionTexture();
          }
          // 첫 0.22초 동안 정면으로 돌아앉은 뒤 0.22~0.82초 동안 입속으로 스르륵 이동
          eatFeedProgress = Math.max(0, Math.min(1.0, (elapsed - 0.20) / 0.62));
          needEatMouthAim = true;

          if (isResting) {
            this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.04, 14);
            this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0.03, 14);
          }
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -1.48 - eatFeedProgress * 0.14, 16);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.22 - eatFeedProgress * 0.12, 16);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.20 - eatFeedProgress * 0.08, 16);
          rElbowX = -0.58 - eatFeedProgress * 0.18;
          rElbowZ = 0.26;
          rHandX = -0.14;
          rHandZ = 0.06;

          if (this.headGroup) {
            const baseEatHeadX = isTowelLying ? 0.30 : 0.0;
            this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x || 0, baseEatHeadX, 14);
            this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, -0.03, 14);
          }
          if (this.headMesh) {
            this.headMesh.scale.set(1.0, 1.0, 1.0);
          }
          if (this.marshmallowHeadGroup) {
            const baseMarshScale = this._getMarshmallowScaleForLevel(this.marshmallowLevel || 1);
            if (elapsed < 0.82) {
              const approachScale = baseMarshScale * (1 - eatFeedProgress * 0.55);
              this.marshmallowHeadGroup.scale.set(approachScale, approachScale * 0.97, approachScale);
            } else {
              // 0.82~0.98초: "앙!" 입속으로 마시멜로가 쏙 들어감
              const swallowT = (elapsed - 0.82) / 0.16;
              const s = Math.max(0.001, baseMarshScale * 0.45 * (1 - swallowT));
              this.marshmallowHeadGroup.scale.set(s, s, s);
            }
          }
        } else {
          // [2단계 (0.98~2.45초): 양손은 편안하게 무릎 옆으로 내린 채, 초롱초롱한 눈과 작은 아기 입으로 '냠… 오물…' 귀엽게 씹기!]
          const chewElapsed = elapsed - 0.98;
          const chewPhase = Math.floor(chewElapsed / 0.22) % 2;
          const targetChewExpr = chewPhase === 0 ? 'eat_chew_a' : 'eat_chew_b';
          if (this.expression !== targetChewExpr) {
            this.expression = targetChewExpr;
            this._syncExpressionTexture();
          }

          if (this.marshmallowGroup) {
            this.marshmallowGroup.visible = false;
          }

          const chewGentle = Math.sin(chewElapsed * 14.0);
          const headSway = Math.sin(chewElapsed * 6.5);

          if (isResting) {
            this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, -0.06, 10);
            this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0.02, 10);
          }
          if (this.headGroup) {
            const baseChewHeadX = isTowelLying ? 0.32 : 0.0;
            this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x || 0, baseChewHeadX + Math.max(0, chewGentle) * 0.02, 14);
            this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, headSway * 0.055, 12);
          }
          if (this.headMesh) {
            // 과장되지 않고 아기 볼만 살짝 말랑거리는 부드러운 텐션
            const softCheek = 1.0 + Math.max(0, chewGentle) * 0.024;
            const softChin = 1.0 - Math.max(0, chewGentle) * 0.018;
            this.headMesh.scale.set(softCheek, softChin, 1.0);
          }
        }

        if (this.marshmallowEatTimer <= 0) {
          this.setMarshmallowRoastState('off');
        }
      } else {
        if (this.headMesh) {
          this.headMesh.scale.set(1, 1, 1);
        }
        const targetMarshScale = (this.marshmallowState === 'raw' && (this.marshmallowLevel || 1) <= 1)
          ? 0.95
          : (this.marshmallowState === 'burnt'
              ? Math.min(11.5, Math.max(0.88, this._getMarshmallowScaleForLevel(this.marshmallowLevel || 1) * 0.72))
              : this._getMarshmallowScaleForLevel(this.marshmallowLevel || 1));
        let curMarshScale = targetMarshScale;
        if (this.marshPopTimer > 0) {
          this.marshPopTimer = Math.max(0, this.marshPopTimer - dt);
          const p = 1 - (this.marshPopTimer / 0.36);
          const fromS = this._marshPopFromScale || Math.max(0.95, targetMarshScale * 0.72);
          if (p < 0.55) {
            const u = p / 0.55;
            const easeOut = 1 - Math.pow(1 - u, 2);
            curMarshScale = fromS + (targetMarshScale * 1.20 - fromS) * easeOut;
          } else {
            const u = (p - 0.55) / 0.45;
            curMarshScale = targetMarshScale * (1.20 - 0.20 * u);
          }
        }
        this._marshCurrentVisualScale = curMarshScale;
        if (this.marshmallowHeadGroup) {
          const yRatio = this.marshmallowState === 'burnt' ? 0.94 : 0.97;
          this.marshmallowHeadGroup.scale.set(curMarshScale, curMarshScale * yRatio, curMarshScale);
        }
        const extraGrow = Math.max(0, curMarshScale - 1.0);
        if (activeEmote) {
          if (this.marshmallowGroup) {
            this.marshmallowGroup.visible = true;
          }
        } else if (isTowelLying) {
          // 해변 타올·선베드 눕기 중 마시멜로 휴대: 누운 상체(bodyPivot.rotation.x = -1.48) 기준으로 전완과 꼬치를 하늘 위쪽 사선(+Y_world, +X_body)으로 들어 1단~10단 이상 대왕 마시멜로도 모래·타올·모자·얼굴 침범 없이 한눈에 노출!
          if (this.marshmallowGroup) {
            this.marshmallowGroup.visible = true;
            const lieStickPitch = Math.min(2.96, 2.80 + extraGrow * 0.016);
            const lieStickRoll = -0.28 - Math.min(0.24, extraGrow * 0.022);
            this.marshmallowGroup.rotation.set(lieStickPitch, 0.0, lieStickRoll);
          }
          this._applyMarshmallowStickLayoutForScale(curMarshScale);
          const lieOutArmZ = (hasRingFloatie ? 0.62 : 0.44) + Math.min(0.26, extraGrow * 0.026);
          const lieLiftArmX = -0.86 - Math.min(0.18, extraGrow * 0.018);
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, lieLiftArmX, 14);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.10, 14);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, lieOutArmZ, 14);
          rElbowX = -0.52;
          rElbowZ = 0.16;
          rHandX = 0.0;
          rHandZ = 0.06;
        } else if (isResting && !this.isCarryingMarshmallow) {
          // 모닥불 착석 구이 중: 마시멜로를 든 어깨 너머 기본 카메라에서 생마시멜로·1단부터 10단 이상 대왕 마시멜로까지 불꽃 위에 시원하게 보이고 바닥·얼굴 침범이 없도록 전방 상향 거상!
          if (this.marshmallowGroup) {
            this.marshmallowGroup.visible = true;
            const roastPitch = Math.max(1.88, 2.34 - extraGrow * 0.045);
            const roastRoll = -0.24 - Math.min(0.26, extraGrow * 0.025);
            this.marshmallowGroup.rotation.set(roastPitch, 0.0, roastRoll);
          }
          this._applyMarshmallowStickLayoutForScale(curMarshScale);
          this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, 0.04, 10);
          this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, 0.04, 10);
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, -1.16 - Math.min(0.24, extraGrow * 0.025), 14);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.12, 14);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, 0.38 + Math.min(0.36, extraGrow * 0.035), 14);
          rElbowX = -0.20;
          rElbowZ = 0.14;
          rHandX = 0.04;
          rHandZ = 0.04;
          if (this.headGroup) {
            const hasCheer = marshCheerProgress >= 0;
            const counterHeadX = -0.04 + (hasCheer ? -0.08 * Math.sin(marshCheerProgress * Math.PI) : 0);
            const targetHeadZ = hasCheer ? Math.sin(marshCheerProgress * Math.PI * 2) * 0.12 : 0;
            this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x || 0, counterHeadX, hasCheer ? 16 : 12);
            this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y || 0, 0, 10);
            this.headGroup.rotation.z = dampRot(this.headGroup.rotation.z || 0, targetHeadZ, hasCheer ? 16 : 10);
          }
        } else {
          // 해변 산책·대기 및 휴대 중 의자·모닥불 착석: 초대형(16x) 마시멜로일수록 구름 풍선처럼 바깥 상단 허공으로 당당히 들어 얼굴·바닥 침범 0%!
          if (isResting) {
            this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, -0.04, 10);
          }
          if (this.marshmallowGroup) {
            this.marshmallowGroup.visible = true;
            const carryStickPitch = Math.min(2.94, 2.74 + extraGrow * 0.018);
            const carryStickRoll = -0.76 - Math.min(0.36, extraGrow * 0.032);
            this.marshmallowGroup.rotation.set(carryStickPitch, 0.0, carryStickRoll);
          }
          this._applyMarshmallowStickLayoutForScale(curMarshScale);
          const outArmZ = (hasRingFloatie ? 1.18 : 1.06) + Math.min(0.36, extraGrow * 0.035);
          const liftArmX = -0.36 - Math.min(0.22, extraGrow * 0.022);
          this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, liftArmX, 16);
          this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, -0.18, 16);
          this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, outArmZ, 16);
          rElbowX = -0.26;
          rElbowZ = 0.24;
          rHandX = 0.0;
          rHandZ = 0.08;
          if (marshCheerProgress >= 0) {
            const u = marshCheerProgress;
            this.bodyPivot.position.y += Math.sin(u * Math.PI * 2) * 0.028 * (1 - u * 0.35);
            const cheerLift = Math.sin(u * Math.PI);
            this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(0, -0.58, cheerLift), 16);
            this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-0.32, -0.36, cheerLift), 16);
            lElbowX = lerp(lElbowX, -0.50, cheerLift);
          }
        }
      }
    } else if (this.marshmallowGroup && this.marshmallowGroup.visible) {
      this.marshmallowGroup.visible = false;
    }

    // 모든 세부 관절(팔꿈치·손목·무릎·발목) 반응형 보간 적용 (원거리 LOD >= 2 일 때는 손목·발목 미세 회전 생략으로 500인 연산 최적화!)
    const jRate = this.swimBlend < 0.5 ? 18 : 13;
    if (this.leftForearmPivot && this.rightForearmPivot) {
      this.leftForearmPivot.rotation.x = dampRot(this.leftForearmPivot.rotation.x, lElbowX, jRate);
      this.rightForearmPivot.rotation.x = dampRot(this.rightForearmPivot.rotation.x, rElbowX, jRate);
      if (this._crowdLODTier < 2) {
        this.leftForearmPivot.rotation.z = dampRot(this.leftForearmPivot.rotation.z, lElbowZ, jRate - 2);
        this.rightForearmPivot.rotation.z = dampRot(this.rightForearmPivot.rotation.z, rElbowZ, jRate - 2);
      }
    }
    if (this._crowdLODTier < 2 && this.leftHandPivot && this.rightHandPivot) {
      this.leftHandPivot.rotation.x = dampRot(this.leftHandPivot.rotation.x, lHandX, jRate);
      this.rightHandPivot.rotation.x = dampRot(this.rightHandPivot.rotation.x, rHandX, jRate);
      this.leftHandPivot.rotation.z = dampRot(this.leftHandPivot.rotation.z, lHandZ, jRate - 2);
      this.rightHandPivot.rotation.z = dampRot(this.rightHandPivot.rotation.z, rHandZ, jRate - 2);
    }
    if (this.leftShinPivot && this.rightShinPivot) {
      this.leftShinPivot.rotation.x = dampRot(this.leftShinPivot.rotation.x, lKneeX, jRate + 1);
      this.rightShinPivot.rotation.x = dampRot(this.rightShinPivot.rotation.x, rKneeX, jRate + 1);
    }
    if (this._crowdLODTier < 2 && this.leftFootPivot && this.rightFootPivot) {
      this.leftFootPivot.rotation.x = dampRot(this.leftFootPivot.rotation.x, lFootX, jRate + 1);
      this.rightFootPivot.rotation.x = dampRot(this.rightFootPivot.rotation.x, rFootX, jRate + 1);
    }

    // [마시멜로 입속 조준]: 팔·손목 회전이 적용된 직후, 오른손(rightHandPivot)에서 벌린 입(headGroup 로컬 0, -0.165, z)까지 정확히 꼬치와 마시멜로를 정렬!
    if (needEatMouthAim && this.marshmallowGroup && this.marshmallowHeadGroup && this.headGroup && this.rightHandPivot) {
      const THREE = window.THREE;
      this.bodyPivot.updateMatrixWorld(true);
      const targetMouth = this._eatMouthVec || (this._eatMouthVec = new THREE.Vector3());
      const upAxis = this._eatUpAxis || (this._eatUpAxis = new THREE.Vector3(0, 1, 0));
      // 입 바로 앞(z=0.50)에서 시작해 벌린 입 한가운데(z=0.33)로 마시멜로가 직진하며 쏙 들어감
      const zInHead = 0.50 - eatFeedProgress * 0.17;
      targetMouth.set(0.03 * (1 - eatFeedProgress), -0.165, zInHead);
      this.headGroup.localToWorld(targetMouth);
      this.rightHandPivot.worldToLocal(targetMouth);

      const distToMouth = Math.max(0.16, Math.min(0.48, targetMouth.length()));
      if (distToMouth > 0.001) {
        targetMouth.normalize();
        this.marshmallowGroup.quaternion.setFromUnitVectors(upAxis, targetMouth);
        this.marshmallowHeadGroup.position.set(0, distToMouth, 0);
        if (this.marshmallowStickMesh) {
          this.marshmallowStickMesh.scale.set(1, distToMouth / 0.44, 1);
          this.marshmallowStickMesh.position.set(0, distToMouth * 0.5, 0);
        }
      }
    }
  }
}

// ============================================================================
// 옷장용 아이템 미리보기 그림(80x80 벡터) 생성기 — 메모리 캐시
// ============================================================================
// 얼굴 텍스처 평면 투영 범위 및 이목구비 높이 (두상 로컬 좌표, 미터)
CuteCharacter.FACE_HALF_EXTENT = 0.42;
CuteCharacter.FACE_TEX_SIZE = 512;
CuteCharacter.FACE_EYE_Y = -0.030;
CuteCharacter.FACE_NOSE_Y = -0.104;
CuteCharacter.FACE_MOUTH_Y = -0.160;

const _wardrobeThumbCache = new Map();

function _thumbFace(skin, extra) {
  return `<circle cx="16.5" cy="49" r="5.2" fill="${skin}"/><circle cx="63.5" cy="49" r="5.2" fill="${skin}"/>` +
    `<rect x="16" y="23" width="48" height="42" rx="21" fill="${skin}"/>` +
    `<ellipse cx="29" cy="46.5" rx="6.8" ry="6.2" fill="#fbf7f2"/><ellipse cx="51" cy="46.5" rx="6.8" ry="6.2" fill="#fbf7f2"/>` +
    `<circle cx="29.4" cy="46.8" r="5.3" fill="#4f3630"/><circle cx="50.6" cy="46.8" r="5.3" fill="#4f3630"/>` +
    `<circle cx="29.4" cy="46.8" r="2.5" fill="#1f1412"/><circle cx="50.6" cy="46.8" r="2.5" fill="#1f1412"/>` +
    `<circle cx="27.4" cy="44.8" r="1.8" fill="#fff"/><circle cx="48.6" cy="44.8" r="1.8" fill="#fff"/>` +
    `<ellipse cx="40" cy="51.2" rx="1.9" ry="1.2" fill="#eabaa8"/>` +
    `<ellipse cx="22.5" cy="53" rx="4.6" ry="2.5" fill="#ff96a8" opacity="0.24"/><ellipse cx="57.5" cy="53" rx="4.6" ry="2.5" fill="#ff96a8" opacity="0.24"/>` +
    `<line x1="37.6" y1="56.2" x2="42.4" y2="56.2" stroke="#c49486" stroke-width="1.6" stroke-linecap="round"/>` + (extra || '');
}

function _thumbBody(id) {
  switch (id) {
    case 'eye_jewel': return `<ellipse cx="26" cy="43" rx="11.2" ry="9.8" fill="#fbf7f2"/><ellipse cx="54" cy="43" rx="11.2" ry="9.8" fill="#fbf7f2"/><circle cx="26" cy="43.5" r="8.6" fill="#3b5369"/><circle cx="54" cy="43.5" r="8.6" fill="#3b5369"/><circle cx="26" cy="44.4" r="6.2" fill="#5b82a6"/><circle cx="54" cy="44.4" r="6.2" fill="#5b82a6"/><circle cx="26" cy="43.5" r="3.9" fill="#1e2a38"/><circle cx="54" cy="43.5" r="3.9" fill="#1e2a38"/><ellipse cx="23" cy="40.2" rx="3.1" ry="2.2" fill="#fff"/><ellipse cx="51" cy="40.2" rx="3.1" ry="2.2" fill="#fff"/>`;
    case 'eye_bean': return `<g transform="translate(26 43) rotate(8)"><ellipse cx="0" cy="0" rx="9.8" ry="9.0" fill="#2c201e"/><ellipse cx="0" cy="0.6" rx="7.6" ry="7.2" fill="#4f7c78"/><ellipse cx="0" cy="3.6" rx="5.2" ry="2.4" fill="#9ee6d8" opacity="0.6"/><ellipse cx="0" cy="0.4" rx="2.5" ry="5.4" fill="#181216"/><circle cx="-2.8" cy="-2.6" r="2.7" fill="#fff"/><circle cx="2.6" cy="2.8" r="1.3" fill="#fff"/></g><path d="M34 40.5 Q26 32.5 17.5 39.2 Q15.5 38.0 13.2 35.2" stroke="#2c201e" stroke-width="2.6" fill="none" stroke-linecap="round"/><g transform="translate(54 43) rotate(-8)"><ellipse cx="0" cy="0" rx="9.8" ry="9.0" fill="#2c201e"/><ellipse cx="0" cy="0.6" rx="7.6" ry="7.2" fill="#4f7c78"/><ellipse cx="0" cy="3.6" rx="5.2" ry="2.4" fill="#9ee6d8" opacity="0.6"/><ellipse cx="0" cy="0.4" rx="2.5" ry="5.4" fill="#181216"/><circle cx="-2.8" cy="-2.6" r="2.7" fill="#fff"/><circle cx="2.6" cy="2.8" r="1.3" fill="#fff"/></g><path d="M46 40.5 Q54 32.5 62.5 39.2 Q64.5 38.0 66.8 35.2" stroke="#2c201e" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    case 'eye_cool': return `<ellipse cx="26" cy="43.5" rx="9.8" ry="10.8" fill="#3b1929"/><ellipse cx="54" cy="43.5" rx="9.8" ry="10.8" fill="#3b1929"/><ellipse cx="26" cy="44.6" rx="7.8" ry="8.4" fill="#7a3552"/><ellipse cx="54" cy="44.6" rx="7.8" ry="8.4" fill="#7a3552"/><ellipse cx="26" cy="48.2" rx="6.0" ry="3.4" fill="#ff8fb1" opacity="0.55"/><ellipse cx="54" cy="48.2" rx="6.0" ry="3.4" fill="#ff8fb1" opacity="0.55"/><path d="M26 48.2 C20.5 45.2 20.8 39.6 23.8 39.6 C25.2 39.6 26 41.2 26 42.0 C26 41.2 26.8 39.6 28.2 39.6 C31.2 39.6 31.5 45.2 26 48.2 Z" fill="#ff85a9"/><path d="M54 48.2 C48.5 45.2 48.8 39.6 51.8 39.6 C53.2 39.6 54 41.2 54 42.0 C54 41.2 54.8 39.6 56.2 39.6 C59.2 39.6 59.5 45.2 54 48.2 Z" fill="#ff85a9"/><circle cx="22.2" cy="39.2" r="2.2" fill="#fff"/><circle cx="50.2" cy="39.2" r="2.2" fill="#fff"/>`;
    case 'eye_dreamy': return `<ellipse cx="26" cy="43.5" rx="11.0" ry="8.6" fill="#faf5ef"/><ellipse cx="54" cy="43.5" rx="11.0" ry="8.6" fill="#faf5ef"/><circle cx="26" cy="44.2" r="7.6" fill="#465c69"/><circle cx="54" cy="44.2" r="7.6" fill="#465c69"/><circle cx="26" cy="44.2" r="3.6" fill="#223038"/><circle cx="54" cy="44.2" r="3.6" fill="#223038"/><circle cx="23.4" cy="41.8" r="2.3" fill="#fff"/><circle cx="51.4" cy="41.8" r="2.3" fill="#fff"/><path d="M15 39.5 Q26 37.5 37 39.5 M43 39.5 Q54 37.5 65 39.5" stroke="#5c4038" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    case 'eye_starry': return `<ellipse cx="26" cy="43.5" rx="10.0" ry="11.2" fill="#17233b"/><ellipse cx="54" cy="43.5" rx="10.0" ry="11.2" fill="#17233b"/><ellipse cx="26" cy="44.2" rx="8.1" ry="9.2" fill="#2e5994"/><ellipse cx="54" cy="44.2" rx="8.1" ry="9.2" fill="#2e5994"/><circle cx="26" cy="43.2" r="4.2" fill="#111b33"/><circle cx="54" cy="43.2" r="4.2" fill="#111b33"/><path d="M18.2 47.2 Q26 45.2 33.8 47.2 A8.1 7.2 0 0 1 18.2 47.2 Z" fill="#a5f3fc" opacity="0.82"/><path d="M46.2 47.2 Q54 45.2 61.8 47.2 A8.1 7.2 0 0 1 46.2 47.2 Z" fill="#a5f3fc" opacity="0.82"/><ellipse cx="23.0" cy="40.0" rx="4.0" ry="3.3" fill="#fff" transform="rotate(-14 23 40)"/><ellipse cx="51.0" cy="40.0" rx="4.0" ry="3.3" fill="#fff" transform="rotate(-14 51 40)"/><circle cx="23.6" cy="49.4" r="1.7" fill="#fff"/><circle cx="29.0" cy="48.8" r="2.0" fill="#fff"/><circle cx="51.6" cy="49.4" r="1.7" fill="#fff"/><circle cx="57.0" cy="48.8" r="2.0" fill="#fff"/>`;
    default: return '';
  }
}

function _thumbHair(style, hair, skin) {
  const cap = `<path d="M15 45 Q13 14 40 13 Q67 14 65 45 Q61 24 40 23 Q19 24 15 45 Z" fill="${hair}"/>`;
  const softBangs = `<path d="M19 27 Q22 17 40 16 Q58 17 61 27 L58 34 L53 26 L48 34 L42 33 L40 26 L36 34 L29 33 L26 26 L21 34 Z" fill="${hair}"/>`;
  const partedBangs = `<path d="M17 35 Q20 16 40 15 Q60 16 63 35 Q55 24 40 20 Q25 24 17 35 Z" fill="${hair}"/>`;
  const hushBangs = `<path d="M18 28 Q22 16 40 15 Q58 16 62 28 L59 35 L52 25 L46 35 L40 24 L34 35 L28 25 L21 35 Z" fill="${hair}"/>`;
  const permBangs = `<path d="M18 28 Q22 16 40 15 Q58 16 62 28 Q56 35 50 29 Q45 35 40 26 Q35 35 30 29 Q24 35 18 28 Z" fill="${hair}"/>`;
  const spikyBangs = `<path d="M18 29 Q22 15 40 14 Q58 15 62 29 L58 35 L51 24 L45 36 L39 24 L32 36 L26 25 L20 35 Z" fill="${hair}"/>`;
  const goddessBangs = `<path d="M16 36 Q20 16 40 15 Q60 16 64 36 Q54 27 45 21 Q32 28 16 36 Z" fill="${hair}"/>`;
  const back = {
    leafcut: `<path d="M15 39 Q14 48 19 51 L21 39 Z M65 39 Q66 48 61 51 L59 39 Z" fill="${hair}"/>`,
    boycut: `<path d="M16 40 Q15 48 20 50 L21 40 Z M64 40 Q65 48 60 50 L59 40 Z" fill="${hair}"/>`,
    surfcut: `<path d="M18 27 Q38 12 62 24 Q49 27 32 30 Z" fill="${hair}"/>`,
    fluffy: `<circle cx="15" cy="38" r="8" fill="${hair}"/><circle cx="65" cy="38" r="8" fill="${hair}"/><circle cx="24" cy="20" r="8.8" fill="${hair}"/><circle cx="56" cy="20" r="8.8" fill="${hair}"/><circle cx="40" cy="14" r="9" fill="${hair}"/>`,
    wolfcut: `<path d="M15 36 Q9 47 11 53 L17 51 Q13 61 15 67 L24 58 L24 38 Z M65 36 Q71 47 69 53 L63 51 Q67 61 65 67 L56 58 L56 38 Z" fill="${hair}"/>`,
    mediumlayer: `<path d="M15 34 Q7 41 13 49 Q6 57 13 65 Q9 71 19 74 L26 60 L24 38 Z M65 34 Q73 41 67 49 Q74 57 67 65 Q71 71 61 74 L54 60 L56 38 Z" fill="${hair}"/>`,
    bob: `<path d="M15 35 Q11 53 13 59 L24 58 L24 36 Z M65 35 Q69 53 67 59 L56 58 L56 36 Z" fill="${hair}"/>`,
    dango: `<circle cx="40" cy="12" r="9.5" fill="${hair}"/><circle cx="27" cy="15" r="8.8" fill="${hair}"/><circle cx="53" cy="15" r="8.8" fill="${hair}"/><circle cx="17" cy="25" r="8.8" fill="${hair}"/><circle cx="63" cy="25" r="8.8" fill="${hair}"/><circle cx="13" cy="37" r="9.2" fill="${hair}"/><circle cx="67" cy="37" r="9.2" fill="${hair}"/><circle cx="15" cy="49" r="8.4" fill="${hair}"/><circle cx="65" cy="49" r="8.4" fill="${hair}"/><circle cx="21" cy="57" r="7.4" fill="${hair}"/><circle cx="59" cy="57" r="7.4" fill="${hair}"/>`,
    ponytail: `<path d="M16 32 Q10 34 8 38 L16 39 Q10 44 8 49 L17 48 Q12 53 11 58 L23 54 L23 34 Z M64 32 Q70 34 72 38 L64 39 Q70 44 72 49 L63 48 Q68 53 69 58 L57 54 L57 34 Z" fill="${hair}"/>`,
    apple: `<path d="M15 35 Q11 53 13 59 L24 58 L24 36 Z M65 35 Q69 53 67 59 L56 58 L56 36 Z" fill="${hair}"/><ellipse cx="40" cy="9.5" rx="5.6" ry="7.2" fill="${hair}"/><circle cx="38" cy="16" r="2.6" fill="#ff6b8b"/><circle cx="42" cy="16" r="2.6" fill="#80ed99"/>`,
    twintail: `<circle cx="13" cy="27" r="9.5" fill="${hair}"/><circle cx="67" cy="27" r="9.5" fill="${hair}"/><circle cx="18" cy="31" r="3.2" fill="#ff8fab"/><circle cx="62" cy="31" r="3.2" fill="#ff8fab"/><circle cx="16" cy="28" r="2.2" fill="#fff"/><circle cx="64" cy="28" r="2.2" fill="#fff"/>`,
    mermaid: `<ellipse cx="14" cy="40" rx="6.2" ry="5.0" fill="${hair}"/><ellipse cx="16" cy="46" rx="6.0" ry="4.8" fill="${hair}"/><ellipse cx="13" cy="52" rx="5.6" ry="4.5" fill="${hair}"/><ellipse cx="15" cy="58" rx="5.2" ry="4.2" fill="${hair}"/><path d="M11 63 L18 63 L14.5 72 Z" fill="${hair}"/><ellipse cx="11.5" cy="62" rx="3.8" ry="2.5" fill="#ffd166"/><ellipse cx="17.5" cy="62" rx="3.8" ry="2.5" fill="#ffd166"/><circle cx="14.5" cy="62" r="2.0" fill="#fff"/><ellipse cx="66" cy="40" rx="6.2" ry="5.0" fill="${hair}"/><ellipse cx="64" cy="46" rx="6.0" ry="4.8" fill="${hair}"/><ellipse cx="67" cy="52" rx="5.6" ry="4.5" fill="${hair}"/><ellipse cx="65" cy="58" rx="5.2" ry="4.2" fill="${hair}"/><path d="M62 63 L69 63 L65.5 72 Z" fill="${hair}"/><ellipse cx="62.5" cy="62" rx="3.8" ry="2.5" fill="#ffd166"/><ellipse cx="68.5" cy="62" rx="3.8" ry="2.5" fill="#ffd166"/><circle cx="65.5" cy="62" r="2.0" fill="#fff"/>`
  }[style] || '';
  const frontLayer = style === 'surfcut'
    ? ''
    : style === 'leafcut'
    ? partedBangs
    : style === 'wolfcut'
    ? hushBangs
    : (style === 'mediumlayer' || style === 'dango')
    ? permBangs
    : style === 'ponytail'
    ? spikyBangs
    : softBangs;
  const frontAccent = style === 'dango'
    ? `<g transform="translate(24 25)"><circle cx="0" cy="-3.6" r="2.4" fill="#fffdf7"/><circle cx="3.4" cy="-1.1" r="2.4" fill="#fffdf7"/><circle cx="2.1" cy="2.9" r="2.4" fill="#fffdf7"/><circle cx="-2.1" cy="2.9" r="2.4" fill="#fffdf7"/><circle cx="-3.4" cy="-1.1" r="2.4" fill="#fffdf7"/><circle cx="0" cy="0" r="2.2" fill="#ffd166"/></g>`
    : style === 'ponytail'
    ? `<polygon points="54.5,20 56.3,23.6 60.2,24.2 57.3,26.9 58.0,30.8 54.5,28.9 51.0,30.8 51.7,26.9 48.8,24.2 52.7,23.6" fill="#ffd166" stroke="#e09f1f" stroke-width="0.7"/><polygon points="61.5,27.5 62.7,29.8 65.2,30.2 63.3,31.9 63.8,34.4 61.5,33.2 59.2,34.4 59.7,31.9 57.8,30.2 60.3,29.8" fill="#5ce1e6" stroke="#1d8db0" stroke-width="0.6"/>`
    : '';
  return back + _thumbFace(skin) + cap + frontLayer + frontAccent;
}

function _thumbOutfit(id) {
  const shirt = (fill, extra) => `<path d="M22 22 L32 16 Q40 22 48 16 L58 22 L66 34 L58 38 L58 66 L22 66 L22 38 L14 34 Z" fill="${fill}" stroke="rgba(0,0,0,0.12)" stroke-width="1.5"/>` + (extra || '');
  switch (id) {
    case 'marine': return shirt('#ffffff', `<rect x="22" y="30" width="36" height="5" fill="#4ea8de"/><rect x="22" y="41" width="36" height="5" fill="#4ea8de"/><rect x="22" y="52" width="36" height="5" fill="#4ea8de"/>`);
    case 'rashguard': return shirt('#2b4c7e', `<rect x="14" y="32" width="52" height="8" fill="#5ce1c6"/><circle cx="40" cy="52" r="5" fill="#ffd166"/>`);
    case 'sharkhood': return `<path d="M40 8 L46 22 L34 22 Z" fill="#5aa9e6"/>` + shirt('#7cc4ef', `<ellipse cx="40" cy="48" rx="11" ry="16" fill="#f4fbff"/>`);
    case 'overalls': return shirt('#ffffff', `<path d="M24 40 L56 40 L58 66 L22 66 Z" fill="#ffd23f"/><rect x="28" y="22" width="5" height="20" fill="#ffd23f"/><rect x="47" y="22" width="5" height="20" fill="#ffd23f"/><rect x="34" y="46" width="12" height="8" rx="2" fill="#f4a300"/>`);
    case 'diver': return shirt('#355070', `<rect x="34" y="18" width="12" height="48" fill="#ffd166"/><rect x="39" y="22" width="2" height="30" fill="#fff"/>`);
    case 'aloha': return shirt('#c88d55', `<path d="M32 17 L40 38 L48 17 L48 66 L32 66 Z" fill="#fffaf0"/><path d="M32 17 L37 38 L37 66 M48 17 L43 38 L43 66" stroke="#ad733c" stroke-width="2.4" fill="none"/><circle cx="38" cy="44" r="2.2" fill="#6f4518"/><circle cx="38" cy="52" r="2.2" fill="#6f4518"/><circle cx="38" cy="60" r="2.2" fill="#6f4518"/><circle cx="51" cy="34" r="4.8" fill="#8b572a"/><circle cx="47.5" cy="30" r="2.1" fill="#8b572a"/><circle cx="54.5" cy="30" r="2.1" fill="#8b572a"/><ellipse cx="51" cy="35.2" rx="2.6" ry="2" fill="#fff5e4"/><circle cx="51" cy="34.5" r="1" fill="#3b2412"/>`);
    case 'sailor': return shirt('#ffffff', `<path d="M30 17 L40 32 L50 17 L58 22 L50 34 L30 34 L22 22 Z" fill="#2b59c3"/><path d="M36 34 L44 34 L40 42 Z" fill="#ff5964"/>`);
    case 'melon': return shirt('#6fa8dc', `<rect x="33" y="18" width="14" height="44" fill="#ffffff"/><path d="M31 18 L31 60 M49 18 L49 60" stroke="#dff0ff" stroke-width="1.5" stroke-dasharray="3 2"/><rect x="24" y="33" width="8" height="9" rx="1.5" fill="#558fc4" stroke="#dff0ff" stroke-width="1"/><rect x="48" y="33" width="8" height="9" rx="1.5" fill="#558fc4" stroke="#dff0ff" stroke-width="1"/><circle cx="28" cy="36" r="1.4" fill="#e2ecf5"/><circle cx="52" cy="36" r="1.4" fill="#e2ecf5"/><rect x="22" y="59" width="36" height="7" fill="#2f4562"/><rect x="36" y="60" width="8" height="5" rx="1" fill="#dce7f2"/>`);
    case 'cherry': return shirt('#ffe5ec', `<circle cx="34" cy="42" r="4" fill="#ff4d6d"/><circle cx="42" cy="44" r="4" fill="#ff4d6d"/><path d="M34 38 L38 30 L42 40" stroke="#52b788" stroke-width="2" fill="none"/>`);
    case 'jellysuit': return shirt('#8ce0ff', `<path d="M28 21 Q34 26 40 21 Q46 26 52 21" stroke="#ffffff" stroke-width="4.5" fill="none" stroke-linecap="round"/><circle cx="40" cy="44" r="7.5" fill="#ffffff"/><circle cx="33" cy="46" r="5.5" fill="#ffffff"/><circle cx="47" cy="46" r="5.5" fill="#ffffff"/><ellipse cx="35.5" cy="28" rx="4.5" ry="2.8" fill="#ffd166"/><ellipse cx="44.5" cy="28" rx="4.5" ry="2.8" fill="#ffd166"/><circle cx="40" cy="28" r="2.2" fill="#fffcf2"/><path d="M22 58 Q28 64 34 58 Q40 64 46 58 Q52 64 58 58 L58 66 L22 66 Z" fill="#ffffff"/>`);
    case 'auroradress': return `<path d="M16 25 Q40 16 64 25 L68 38 Q56 36 53 31 L65 65 Q40 71 15 65 L27 31 Q24 36 12 38 Z" fill="#b8f3eb" opacity="0.88" stroke="rgba(130,180,220,0.32)" stroke-width="1.4"/><path d="M27 21 L34 16 Q40 21 46 16 L53 21 L56 42 L24 42 Z" fill="#90e0ef"/><path d="M24 42 L56 42 L61 52 Q40 57 19 52 Z" fill="#c8b6ff"/><path d="M19 52 Q40 57 61 52 L66 64 Q40 70 14 64 Z" fill="#ffafcc"/><line x1="25" y1="42" x2="55" y2="42" stroke="#ffe082" stroke-width="2.6"/><circle cx="40" cy="42" r="2.8" fill="#fffcf8"/><path d="M64 11 L66 15 L70 17 L66 19 L64 23 L62 19 L58 17 L62 15 Z" fill="#ffe082"/><circle cx="15" cy="18" r="2" fill="#fffcf8"/>`;
    case 'frogsuit': return `<path d="M16 26 Q40 15 64 26 L68 38 L58 41 L64 64 Q56 68 48 64 Q40 68 32 64 Q24 68 16 64 L22 41 L12 38 Z" fill="#6ad47d" stroke="rgba(40,120,60,0.22)" stroke-width="1.4"/><path d="M20 26 Q30 33 40 27 Q50 33 60 26 Q50 18 40 21 Q30 18 20 26 Z" fill="#9ef0a2"/><ellipse cx="40" cy="50" rx="11" ry="12" fill="#f3fde9"/><circle cx="40" cy="34" r="4.5" fill="#53b868"/><circle cx="37.5" cy="31" r="2.1" fill="#fff"/><circle cx="42.5" cy="31" r="2.1" fill="#fff"/><circle cx="37.5" cy="31" r="1" fill="#222831"/><circle cx="42.5" cy="31" r="1" fill="#222831"/><polygon points="37,28 40,24 43,28" fill="#ffd166"/><circle cx="64" cy="16" r="2.3" fill="#ffd166"/>`;
    case 'ducksuit': return shirt('#ffe45e', `<ellipse cx="40" cy="49" rx="12" ry="14" fill="#fff9db"/><circle cx="28" cy="24" r="4" fill="#fff"/><circle cx="36" cy="24" r="4" fill="#fff"/><circle cx="44" cy="24" r="4" fill="#fff"/><circle cx="52" cy="24" r="4" fill="#fff"/><ellipse cx="36" cy="31" rx="4" ry="2.5" fill="#ff922b"/><ellipse cx="44" cy="31" rx="4" ry="2.5" fill="#ff922b"/>`);
    case 'penguin': return shirt('#b86b35', `<ellipse cx="40" cy="50" rx="13" ry="15" fill="#fff9ef"/><line x1="40" y1="36" x2="40" y2="64" stroke="#e2ceb5" stroke-width="1.5"/><rect x="26" y="21" width="28" height="7" rx="3.5" fill="#d62828"/><rect x="31" y="21" width="6" height="7" fill="#2b9348"/><rect x="43" y="21" width="6" height="7" fill="#2b9348"/><rect x="43" y="25" width="9" height="19" rx="2" fill="#2b9348"/><rect x="43" y="29" width="9" height="4" fill="#d62828"/><rect x="43" y="37" width="9" height="4" fill="#d62828"/><rect x="43" y="43" width="9" height="2.5" fill="#ffffff"/><circle cx="37" cy="29" r="3.2" fill="#ffd166"/><circle cx="42" cy="29" r="3.2" fill="#ffd166"/>`);
    case 'sealsuit': return `<path d="M16 24 Q40 15 64 24 L68 37 L57 40 L63 65 Q40 70 17 65 L23 40 L12 37 Z" fill="#182552" stroke="#ffd875" stroke-width="1.3"/><path d="M17 24 Q40 34 63 24 L66 33 Q40 42 14 33 Z" fill="#25397a" stroke="#ffd875" stroke-width="1.2"/><line x1="38" y1="36" x2="38" y2="66" stroke="#ffd875" stroke-width="1.6"/><line x1="42" y1="36" x2="42" y2="66" stroke="#ffd875" stroke-width="1.6"/><path d="M43 26 A5.5 5.5 0 1 0 43 35 A4.2 4.2 0 1 1 43 26 Z" fill="#ffd875"/><circle cx="43.5" cy="30.5" r="1.8" fill="#fffdf6"/><path d="M64 12 L66 16 L70 18 L66 20 L64 24 L62 20 L58 18 L62 16 Z" fill="#ffd875"/><circle cx="15" cy="17" r="2.2" fill="#e6f0ff"/>`;
    case 'starmermaid': return `<path d="M23 22 L32 17 Q40 22 48 17 L57 22 L66 32 L56 36 L55 43 L66 63 Q40 71 14 63 L25 43 L24 36 L14 32 Z" fill="#fffdf9" stroke="rgba(220,175,195,0.45)" stroke-width="1.4"/><circle cx="32" cy="21" r="1.8" fill="#fffdf9" stroke="#e8bf6a" stroke-width="0.9"/><circle cx="36" cy="23" r="1.8" fill="#fffdf9" stroke="#e8bf6a" stroke-width="0.9"/><circle cx="40" cy="24" r="1.8" fill="#fffdf9" stroke="#e8bf6a" stroke-width="0.9"/><circle cx="44" cy="23" r="1.8" fill="#fffdf9" stroke="#e8bf6a" stroke-width="0.9"/><circle cx="48" cy="21" r="1.8" fill="#fffdf9" stroke="#e8bf6a" stroke-width="0.9"/><polygon points="40,28 43.5,33 40,38 36.5,33" fill="#ff7aa8" stroke="#ffd875" stroke-width="1.2"/><ellipse cx="22" cy="56" rx="7" ry="10" fill="#ffeef5" stroke="#f5d4e2" stroke-width="1" transform="rotate(14 22 56)"/><ellipse cx="31" cy="58" rx="7" ry="11" fill="#fffdf9" stroke="#f0d9e4" stroke-width="1"/><ellipse cx="40" cy="59" rx="7.5" ry="11.5" fill="#ffeef5" stroke="#f5d4e2" stroke-width="1"/><ellipse cx="49" cy="58" rx="7" ry="11" fill="#fffdf9" stroke="#f0d9e4" stroke-width="1"/><ellipse cx="58" cy="56" rx="7" ry="10" fill="#ffeef5" stroke="#f5d4e2" stroke-width="1" transform="rotate(-14 58 56)"/><line x1="25" y1="44" x2="55" y2="44" stroke="#ffd875" stroke-width="2.2"/><path d="M64 11 L66 15 L70 17 L66 19 L64 23 L62 19 L58 17 L62 15 Z" fill="#ffd875"/>`;
    default: return shirt('#eeeeee');
  }
}

function _thumbHeadgear(id) {
  const head = `<circle cx="40" cy="50" r="20" fill="#f3e3d3" opacity="0.55"/>`;
  switch (id) {
    case 'none': return `<circle cx="40" cy="40" r="18" fill="none" stroke="#c9bba8" stroke-width="4"/><line x1="28" y1="52" x2="52" y2="28" stroke="#c9bba8" stroke-width="4" stroke-linecap="round"/>`;
    case 'goggles': return head + `<rect x="14" y="36" width="52" height="6" rx="3" fill="#ffd166"/><circle cx="31" cy="39" r="9" fill="#90e0ef" stroke="#ffb703" stroke-width="3.5"/><circle cx="49" cy="39" r="9" fill="#90e0ef" stroke="#ffb703" stroke-width="3.5"/><rect x="64" y="20" width="4" height="22" rx="2" fill="#4ecdc4"/>`;
    case 'cap': return head + `<rect x="18" y="21" width="44" height="4" rx="2" fill="#16181f"/><line x1="36" y1="27" x2="44" y2="27" stroke="#16181f" stroke-width="2.6"/><ellipse cx="27" cy="29" rx="11.5" ry="9" fill="#0b0e14" fill-opacity="0.94" stroke="#16181f" stroke-width="3.4"/><ellipse cx="53" cy="29" rx="11.5" ry="9" fill="#0b0e14" fill-opacity="0.94" stroke="#16181f" stroke-width="3.4"/><rect x="14.5" y="24" width="3.5" height="2" rx="0.8" fill="#cbd5e1"/><rect x="62" y="24" width="3.5" height="2" rx="0.8" fill="#cbd5e1"/>`;
    case 'buckethat': return head + `<path d="M24 38 L28 18 L52 18 L56 38 Z" fill="#c9b28a"/><ellipse cx="40" cy="40" rx="28" ry="6" fill="#c9b28a"/><rect x="25" y="31" width="30" height="5" fill="#5c8d6b"/>`;
    case 'sharkhat': return head + `<path d="M16 44 Q16 16 40 16 Q64 16 64 44 Z" fill="#7cc4ef"/><path d="M40 4 L48 18 L34 18 Z" fill="#5aa9e6"/><path d="M18 44 L22 38 L26 44 L30 38 L34 44 L38 38 L42 44 L46 38 L50 44 L54 38 L58 44 L62 38 L62 44 Z" fill="#fff"/><circle cx="30" cy="28" r="2.5" fill="#2b2d42"/><circle cx="50" cy="28" r="2.5" fill="#2b2d42"/>`;
    case 'sprout': return head + `<rect x="38.5" y="20" width="3" height="16" fill="#57cc99"/><ellipse cx="31" cy="20" rx="10" ry="5" fill="#57cc99" transform="rotate(-20 31 20)"/><ellipse cx="49" cy="20" rx="10" ry="5" fill="#57cc99" transform="rotate(20 49 20)"/>`;
    case 'strawhat': return head + `<circle cx="20" cy="28" r="6.5" fill="#d4a373"/><circle cx="20" cy="28.5" r="3.8" fill="#ffc8d6"/><circle cx="60" cy="28" r="6.5" fill="#d4a373"/><circle cx="60" cy="28.5" r="3.8" fill="#ffc8d6"/><ellipse cx="40" cy="33" rx="25" ry="9.5" fill="#fff5e4" stroke="#e6d5b8" stroke-width="1.2"/><rect x="17" y="37" width="46" height="5.5" rx="2.8" fill="#d4a373"/><rect x="38.5" y="19.5" width="3" height="6" rx="1.5" fill="#7f4f24" transform="rotate(16 40 22)"/><ellipse cx="49" cy="39.5" rx="3.4" ry="2.1" fill="#7f4f24"/><ellipse cx="55" cy="39.5" rx="3.4" ry="2.1" fill="#7f4f24"/><circle cx="52" cy="39.5" r="1.7" fill="#fffdf9"/>`;
    case 'sailorhat': return head + `<ellipse cx="40" cy="26" rx="24" ry="10" fill="#ffffff" stroke="#dde" stroke-width="1.5"/><rect x="22" y="32" width="36" height="7" rx="3" fill="#2b59c3"/><circle cx="40" cy="15" r="4" fill="#ff5964"/>`;
    case 'ribbon': return head + `<g transform="translate(27 29) rotate(-18)"><ellipse cx="-7" cy="0" rx="8" ry="5.5" fill="#ff9eb5"/><ellipse cx="7" cy="0" rx="8" ry="5.5" fill="#ff9eb5"/><circle cx="0" cy="0" r="3.8" fill="#ffe5ec"/></g>`;
    case 'crown': return head + `<ellipse cx="28" cy="28" rx="8" ry="10" fill="#ffafcc"/><ellipse cx="52" cy="28" rx="8" ry="10" fill="#ffafcc"/><ellipse cx="40" cy="24" rx="10" ry="12" fill="#ffafcc"/><circle cx="40" cy="32" r="5" fill="#fffcf2"/>`;
    case 'flower': return head + `<path d="M26 22 L21 7 M23 15 L15 13 M24 11 L29 10 M54 22 L59 7 M57 15 L65 13 M56 11 L51 10" stroke="#4a2c18" stroke-width="4.2" stroke-linecap="round"/><ellipse cx="14" cy="26" rx="7" ry="3.5" fill="#b86b35" transform="rotate(-18 14 26)"/><ellipse cx="14" cy="26" rx="4.2" ry="1.8" fill="#f7e4c8" transform="rotate(-18 14 26)"/><ellipse cx="66" cy="26" rx="7" ry="3.5" fill="#b86b35" transform="rotate(18 66 26)"/><ellipse cx="66" cy="26" rx="4.2" ry="1.8" fill="#f7e4c8" transform="rotate(18 66 26)"/><path d="M16 43 Q16 18 40 18 Q64 18 64 43 Z" fill="#b86b35"/><ellipse cx="40" cy="33" rx="11" ry="6.5" fill="#f7e4c8"/><circle cx="30" cy="29" r="2.6" fill="#261710"/><circle cx="50" cy="29" r="2.6" fill="#261710"/><circle cx="40" cy="31" r="4.8" fill="#ef233c"/><circle cx="38.5" cy="29.5" r="1.5" fill="#ffffff"/>`;
    case 'froghat': return head + `<path d="M16 42 Q16 18 40 18 Q64 18 64 42 Z" fill="#6ad47d"/><circle cx="27" cy="18" r="8.5" fill="#6ad47d"/><circle cx="53" cy="18" r="8.5" fill="#6ad47d"/><circle cx="27" cy="18" r="6" fill="#fff"/><circle cx="53" cy="18" r="6" fill="#fff"/><circle cx="27" cy="18" r="3.2" fill="#222831"/><circle cx="53" cy="18" r="3.2" fill="#222831"/><ellipse cx="23" cy="34" rx="4" ry="2.2" fill="#ff9ebb"/><ellipse cx="57" cy="34" rx="4" ry="2.2" fill="#ff9ebb"/>`;
    case 'duckhat': return head + `<path d="M17 42 Q17 16 40 16 Q63 16 63 42 Z" fill="#ffe14d"/><ellipse cx="40" cy="35" rx="11" ry="4.5" fill="#ff922b"/><circle cx="29" cy="28" r="2.6" fill="#2b2d42"/><circle cx="51" cy="28" r="2.6" fill="#2b2d42"/><path d="M38 16 L42 8 L44 16 Z" fill="#ffe14d"/>`;
    case 'catbeanie': return head + `<polygon points="18,32 23,12 34,24" fill="#72c5de"/><polygon points="62,32 57,12 46,24" fill="#72c5de"/><polygon points="21,29 24,16 31,24" fill="#ffafcc"/><polygon points="59,29 56,16 49,24" fill="#ffafcc"/><path d="M17 42 Q17 20 40 20 Q63 20 63 42 Z" fill="#72c5de"/><rect x="16" y="36" width="48" height="7" rx="3.5" fill="#f4f8fc"/>`;
    case 'bunnyears': return head + `<ellipse cx="40" cy="30" rx="18" ry="8" fill="#a8704e"/><circle cx="24.5" cy="18.5" r="4.2" fill="#a8704e"/><circle cx="24.5" cy="18.8" r="2.3" fill="#e5ad98"/><circle cx="55.5" cy="18.5" r="4.2" fill="#a8704e"/><circle cx="55.5" cy="18.8" r="2.3" fill="#e5ad98"/><ellipse cx="40" cy="21.5" rx="16.2" ry="12.6" fill="#b47a57"/><ellipse cx="40" cy="25.2" rx="13.8" ry="8.4" fill="#fffbf4"/><circle cx="33.2" cy="21.5" r="2.6" fill="#241510"/><circle cx="46.8" cy="21.5" r="2.6" fill="#241510"/><circle cx="32.3" cy="20.5" r="1.0" fill="#ffffff"/><circle cx="45.9" cy="20.5" r="1.0" fill="#ffffff"/><ellipse cx="29.0" cy="25.0" rx="3.0" ry="1.7" fill="#ff8fab" opacity="0.78"/><ellipse cx="51.0" cy="25.0" rx="3.0" ry="1.7" fill="#ff8fab" opacity="0.78"/><ellipse cx="40" cy="24.2" rx="2.4" ry="1.6" fill="#2e1a12"/><path d="M36.5 26.5 Q38.2 28.2 40 26.5 Q41.8 28.2 43.5 26.5" stroke="#4a2c1d" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M33 34 L40 37.5 L47 34 Q46 28.5 40 28.5 Q34 28.5 33 34 Z" fill="#ffb3c6" stroke="#f48498" stroke-width="0.8"/><line x1="36.5" y1="29.2" x2="38.5" y2="36.8" stroke="#fffaf4" stroke-width="1.1"/><line x1="40" y1="28.8" x2="40" y2="37.2" stroke="#fffaf4" stroke-width="1.1"/><line x1="43.5" y1="29.2" x2="41.5" y2="36.8" stroke="#fffaf4" stroke-width="1.1"/><ellipse cx="31.5" cy="33.8" rx="4.4" ry="3.2" fill="#a8704e"/><ellipse cx="48.5" cy="33.8" rx="4.4" ry="3.2" fill="#a8704e"/>`;
    case 'halo': return head + `<ellipse cx="40" cy="19" rx="22" ry="6.2" fill="none" stroke="#f7cb5c" stroke-width="3.2"/><ellipse cx="40" cy="19" rx="22" ry="6.2" fill="none" stroke="#fff4c2" stroke-width="1.2" opacity="0.85"/><path d="M40 19.5 L41.8 23.2 L45.5 25 L41.8 26.8 L40 30.5 L38.2 26.8 L34.5 25 L38.2 23.2 Z" fill="#fffcf5" stroke="#f5b82e" stroke-width="0.9"/><circle cx="40" cy="25" r="1.6" fill="#ffffff"/><path d="M12 14 L13 16 L15 17 L13 18 L12 20 L11 18 L9 17 L11 16 Z" fill="#fff3b0"/><path d="M67 12 L68 14 L70 15 L68 16 L67 18 L66 16 L64 15 L66 14 Z" fill="#fff3b0"/><path d="M64 25 L64.8 26.6 L66.4 27.4 L64.8 28.2 L64 29.8 L63.2 28.2 L61.6 27.4 L63.2 26.6 Z" fill="#ffe680"/>`;
    default: return head;
  }
}

function _thumbFloatie(id) {
  const ring = (c, extra) => `<ellipse cx="40" cy="46" rx="28" ry="16" fill="none" stroke="${c}" stroke-width="12"/>` + (extra || '');
  switch (id) {
    case 'none': return `<circle cx="40" cy="40" r="18" fill="none" stroke="#c9bba8" stroke-width="4"/><line x1="28" y1="52" x2="52" y2="28" stroke="#c9bba8" stroke-width="4" stroke-linecap="round"/>`;
    case 'duck': return ring('#ffd60a', `<circle cx="40" cy="26" r="10" fill="#ffd60a"/><ellipse cx="40" cy="30" rx="6" ry="3" fill="#fb8500"/><circle cx="36" cy="24" r="1.8" fill="#2b2d42"/><circle cx="44" cy="24" r="1.8" fill="#2b2d42"/>`);
    case 'orca': return `<ellipse cx="40" cy="48" rx="28" ry="15" fill="none" stroke="#a8e6ff" stroke-width="11"/><ellipse cx="40" cy="45" rx="28" ry="15" fill="none" stroke="#f8fbff" stroke-width="9"/><ellipse cx="12" cy="46" rx="6" ry="3.2" fill="#ffffff" transform="rotate(-20 12 46)"/><ellipse cx="68" cy="46" rx="6" ry="3.2" fill="#ffffff" transform="rotate(20 68 46)"/><ellipse cx="40" cy="26" rx="12" ry="10.5" fill="#ffffff" stroke="#d8eef8" stroke-width="1.2"/><circle cx="35.5" cy="25" r="2.1" fill="#222831"/><circle cx="44.5" cy="25" r="2.1" fill="#222831"/><circle cx="34.8" cy="24.2" r="0.8" fill="#fff"/><circle cx="43.8" cy="24.2" r="0.8" fill="#fff"/><ellipse cx="32" cy="28" rx="2.6" ry="1.6" fill="#ffb5a7"/><ellipse cx="48" cy="28" rx="2.6" ry="1.6" fill="#ffb5a7"/><circle cx="40" cy="27.5" r="1.6" fill="#222831"/><ellipse cx="40" cy="15.5" rx="7.5" ry="3.2" fill="#ffffff" stroke="#5cb8f0" stroke-width="2"/><circle cx="40" cy="12" r="2.2" fill="#ffd166"/>`;
    case 'surfboard': return `<path d="M21 28 Q16 42 22 60 M59 28 Q64 42 58 60" stroke="#fff4e0" stroke-width="4.5" fill="none" stroke-linecap="round"/><circle cx="28" cy="18" r="6" fill="#c6864c"/><circle cx="52" cy="18" r="6" fill="#c6864c"/><circle cx="28" cy="18" r="3.4" fill="#fff1db"/><circle cx="52" cy="18" r="3.4" fill="#fff1db"/><ellipse cx="40" cy="52" rx="16" ry="17" fill="#c6864c"/><ellipse cx="40" cy="53" rx="10" ry="11" fill="#fff1db"/><circle cx="40" cy="28" r="14" fill="#c6864c"/><ellipse cx="40" cy="31" rx="6.2" ry="4.6" fill="#fff5e4"/><circle cx="34.5" cy="26" r="2" fill="#222831"/><circle cx="45.5" cy="26" r="2" fill="#222831"/><circle cx="40" cy="29.5" r="2" fill="#222831"/><ellipse cx="31" cy="30" rx="2.4" ry="1.4" fill="#ff9ebb"/><ellipse cx="49" cy="30" rx="2.4" ry="1.4" fill="#ff9ebb"/><ellipse cx="35" cy="40" rx="4.5" ry="2.8" fill="#ff758f"/><ellipse cx="45" cy="40" rx="4.5" ry="2.8" fill="#ff758f"/><circle cx="40" cy="40" r="2.2" fill="#ff4d6d"/>`;
    case 'fins': return `<rect x="30" y="10" width="20" height="36" rx="10" fill="#ffd166"/><rect x="36" y="6" width="8" height="6" fill="#adb5bd"/><path d="M14 56 L32 52 L34 72 L12 72 Z M48 52 L66 56 L68 72 L46 72 Z" fill="#4ecdc4"/>`;
    case 'turtleshell': return `<ellipse cx="40" cy="42" rx="26" ry="28" fill="#57a773"/><polygon points="40,28 48,33 48,43 40,48 32,43 32,33" fill="#a7d676"/><polygon points="26,46 32,49 32,56 26,59 20,56 20,49" fill="#a7d676"/><polygon points="54,46 60,49 60,56 54,59 48,56 48,49" fill="#a7d676"/>`;
    case 'watermelon': return `<ellipse cx="40" cy="46" rx="28" ry="16" fill="none" stroke="#3fa34d" stroke-width="13"/><ellipse cx="40" cy="44" rx="28" ry="15" fill="none" stroke="#ff6b81" stroke-width="7"/><circle cx="20" cy="40" r="1.8" fill="#2b2d42"/><circle cx="40" cy="30" r="1.8" fill="#2b2d42"/><circle cx="60" cy="40" r="1.8" fill="#2b2d42"/><circle cx="40" cy="58" r="1.8" fill="#2b2d42"/>`;
    case 'starring': return ring('rgba(140,230,255,0.7)', `<text x="17" y="50" font-size="11">⭐</text><text x="52" y="50" font-size="11">⭐</text><text x="35" y="36" font-size="11">⭐</text>`);
    case 'donut': return `<g><ellipse cx="40" cy="48" rx="28" ry="16" fill="none" stroke="#ff8524" stroke-width="13"/><ellipse cx="40" cy="45.5" rx="26.5" ry="14.2" fill="none" stroke="#fff8eb" stroke-width="8.5"/><ellipse cx="40" cy="45.5" rx="24.5" ry="12.6" fill="none" stroke="#ff9f1c" stroke-width="5.8"/><g stroke="#fffdf7" stroke-width="1.8" stroke-linecap="round"><line x1="40" y1="29" x2="40" y2="36"/><line x1="40" y1="55" x2="40" y2="62"/><line x1="12" y1="45.5" x2="21" y2="45.5"/><line x1="59" y1="45.5" x2="68" y2="45.5"/><line x1="20" y1="35" x2="27" y2="39"/><line x1="60" y1="35" x2="53" y2="39"/><line x1="20" y1="56" x2="27" y2="52"/><line x1="60" y1="56" x2="53" y2="52"/></g><rect x="49" y="24" width="3.2" height="7" rx="1.5" fill="#6f4518" transform="rotate(14 50 27)"/><ellipse cx="43.5" cy="26.5" rx="6.8" ry="3.4" fill="#38b000" transform="rotate(-22 43.5 26.5)"/><ellipse cx="57.5" cy="27.5" rx="6.8" ry="3.4" fill="#38b000" transform="rotate(24 57.5 27.5)"/><circle cx="48" cy="30.5" r="2.4" fill="#fffdf9"/><circle cx="48" cy="30.5" r="1.2" fill="#ffd166"/></g>`;
    case 'shellbag': return `<rect x="26" y="14" width="12" height="12" rx="2" fill="#2b9348"/><rect x="31" y="14" width="2.5" height="12" fill="#ffd166"/><path d="M48 26 L48 14 Q48 9 53 9 Q57 9 57 14" stroke="#ef233c" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="40" cy="47" rx="22" ry="20" fill="#d62828"/><rect x="21" y="25" width="38" height="8" rx="4" fill="#fffdf9"/><circle cx="40" cy="48" r="10" fill="#c47740"/><path d="M33 38 L29 31 M47 38 L51 31" stroke="#ffd166" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="49" r="4" fill="#ef233c"/><circle cx="40" cy="29" r="3.5" fill="#ffd166"/>`;
    case 'frogring': return ring('#5ec972', `<ellipse cx="40" cy="27" rx="12" ry="9" fill="#5ec972"/><circle cx="33" cy="20" r="5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="47" cy="20" r="5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="33" cy="20" r="2.2" fill="#222831"/><circle cx="47" cy="20" r="2.2" fill="#222831"/><ellipse cx="30" cy="28" rx="3" ry="1.8" fill="#ff9ebb"/><ellipse cx="50" cy="28" rx="3" ry="1.8" fill="#ff9ebb"/>`);
    case 'axolotl': return `<g><ellipse cx="40" cy="49" rx="27" ry="15" fill="none" stroke="#7c3aed" stroke-width="12"/><path d="M14 48 Q6 42 11 35 Q15 32 16 37" stroke="#8b5cf6" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M18 58 Q10 58 12 50 Q15 47 18 51" stroke="#8b5cf6" stroke-width="5.2" fill="none" stroke-linecap="round"/><path d="M66 48 Q74 42 69 35 Q65 32 64 37" stroke="#8b5cf6" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M62 58 Q70 58 68 50 Q65 47 62 51" stroke="#8b5cf6" stroke-width="5.2" fill="none" stroke-linecap="round"/><circle cx="14" cy="39" r="1.8" fill="#f5d0fe"/><circle cx="15" cy="53" r="1.8" fill="#f5d0fe"/><circle cx="66" cy="39" r="1.8" fill="#f5d0fe"/><circle cx="65" cy="53" r="1.8" fill="#f5d0fe"/><ellipse cx="40" cy="27" rx="14.5" ry="12.5" fill="#8b5cf6"/><circle cx="34.5" cy="27" r="2.3" fill="#1e1b2e"/><circle cx="45.5" cy="27" r="2.3" fill="#1e1b2e"/><circle cx="33.7" cy="26.1" r="0.9" fill="#fff"/><circle cx="44.7" cy="26.1" r="0.9" fill="#fff"/><ellipse cx="30.5" cy="30" rx="2.6" ry="1.6" fill="#f472b6"/><ellipse cx="49.5" cy="30" rx="2.6" ry="1.6" fill="#f472b6"/><circle cx="40" cy="30.5" r="2.4" fill="none" stroke="#581c87" stroke-width="1.8"/><polygon points="48,14 49.6,17.2 53,17.7 50.5,20.1 51.1,23.5 48,21.8 44.9,23.5 45.5,20.1 43,17.7 46.4,17.2" fill="#ffd166"/></g>`;
    case 'frogfins': return `<circle cx="40" cy="26" r="14" fill="#5ec972"/><circle cx="33" cy="14" r="4.5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="47" cy="14" r="4.5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="33" cy="14" r="2" fill="#222831"/><circle cx="47" cy="14" r="2" fill="#222831"/><path d="M14 56 L32 52 L35 72 L11 72 Z M48 52 L66 56 L69 72 L45 72 Z" fill="#5ec972"/><circle cx="15" cy="71" r="2.5" fill="#ffd166"/><circle cx="23" cy="72" r="2.5" fill="#ffd166"/><circle cx="31" cy="71" r="2.5" fill="#ffd166"/><circle cx="49" cy="71" r="2.5" fill="#ffd166"/><circle cx="57" cy="72" r="2.5" fill="#ffd166"/><circle cx="65" cy="71" r="2.5" fill="#ffd166"/>`;
    case 'clamfloat': return `<g><path d="M44 26 Q56 14 63 23 L63 28" stroke="#e9c46a" stroke-width="3.2" fill="none" stroke-linecap="round"/><rect x="16" y="25" width="32" height="36" rx="10" fill="#3b2667"/><path d="M17 29 Q32 22 47 29 L46 39 Q32 43 18 39 Z" fill="#4c3282"/><rect x="20" y="45" width="24" height="12" rx="5" fill="#2d1b52"/><rect x="18" y="16" width="28" height="10" rx="5" fill="#f3e5ab"/><rect x="23" y="16" width="3.5" height="10" fill="#8d5b38"/><rect x="37.5" y="16" width="3.5" height="10" fill="#8d5b38"/><rect x="22.5" y="28" width="3.8" height="24" rx="1.8" fill="#8d5b38"/><rect x="37.7" y="28" width="3.8" height="24" rx="1.8" fill="#8d5b38"/><rect x="21.5" y="39" width="5.8" height="4.8" rx="1.2" fill="none" stroke="#e9c46a" stroke-width="1.8"/><rect x="36.7" y="39" width="5.8" height="4.8" rx="1.2" fill="none" stroke="#e9c46a" stroke-width="1.8"/><circle cx="63" cy="43" r="11" fill="#ffb703" opacity="0.26"/><polygon points="63,28 71,34 55,34" fill="#3b2667" stroke="#e9c46a" stroke-width="1.2"/><rect x="56.5" y="34" width="13" height="16" rx="2" fill="#ffe8a3" fill-opacity="0.88" stroke="#e9c46a" stroke-width="1.4"/><polygon points="63,36.5 64.5,40.2 68.5,40.6 65.4,43.2 66.3,47.1 63,45.0 59.7,47.1 60.6,43.2 57.5,40.6 61.5,40.2" fill="#ffb703"/><rect x="57.5" y="50" width="11" height="3.5" rx="1.2" fill="#e9c46a"/></g>`;
    case 'angelwings': return `<path d="M36 38 Q18 14 8 24 Q14 34 22 36 Q10 38 12 46 Q20 48 26 45 Q16 51 20 57 Q28 57 36 47 Z" fill="#fffdf9" stroke="#dce6f2" stroke-width="1.4"/><path d="M44 38 Q62 14 72 24 Q66 34 58 36 Q70 38 68 46 Q60 48 54 45 Q64 51 60 57 Q52 57 44 47 Z" fill="#fffdf9" stroke="#dce6f2" stroke-width="1.4"/><path d="M40 48 C34 43 32 37 36 35 C38 34 39.5 35.5 40 37 C40.5 35.5 42 34 44 35 C48 37 46 43 40 48 Z" fill="#ffd166" stroke="#e6a82e" stroke-width="1"/><circle cx="40" cy="40.5" r="2.6" fill="#fffdf9"/><path d="M12 16 L13.5 19 L16.5 20.5 L13.5 22 L12 25 L10.5 22 L7.5 20.5 L10.5 19 Z" fill="#ffd166"/><path d="M68 16 L69.5 19 L72.5 20.5 L69.5 22 L68 25 L66.5 22 L63.5 20.5 L66.5 19 Z" fill="#ffd166"/>`;
    case 'aurorawings': return `<ellipse cx="24" cy="32" rx="16" ry="12" fill="#90f1ef" opacity="0.8" transform="rotate(-25 24 32)"/><ellipse cx="56" cy="32" rx="16" ry="12" fill="#e0aaff" opacity="0.8" transform="rotate(25 56 32)"/><ellipse cx="26" cy="54" rx="11" ry="8" fill="#e0aaff" opacity="0.8"/><ellipse cx="54" cy="54" rx="11" ry="8" fill="#90f1ef" opacity="0.8"/><rect x="38" y="28" width="4" height="30" rx="2" fill="#b892ff"/>`;
    default: return ring('#dddddd');
  }
}

function _thumbCrown(id) {
  switch (id) {
    case 'off':
    case 'none':
      return `<circle cx="40" cy="40" r="18" fill="none" stroke="#c9bba8" stroke-width="4"/><line x1="28" y1="52" x2="52" y2="28" stroke="#c9bba8" stroke-width="4" stroke-linecap="round"/>`;
    case 'gold':
      return `<g>` +
        `<ellipse cx="40" cy="40" rx="18" ry="12.5" fill="#c9385b"/>` +
        `<ellipse cx="35.5" cy="36" rx="8.5" ry="4.5" fill="#e86284" opacity="0.52"/>` +
        `<path d="M18 53 L15 31 Q21.5 40 27.5 29 Q33.5 39 40 22 Q46.5 39 52.5 29 Q58.5 40 65 31 L62 53 Z" fill="#f6c84c" stroke="#cf8e16" stroke-width="1.6" stroke-linejoin="round"/>` +
        `<path d="M18.5 52 L16.2 33.5 Q22 41.5 27.5 31.5 Q33.5 40.5 40 25 Q46.5 40.5 52.5 31.5 Q58 41.5 63.8 33.5 L61.5 52 Z" fill="none" stroke="#fff3b8" stroke-width="1.2" opacity="0.72" stroke-linejoin="round"/>` +
        `<rect x="16.5" y="50" width="47" height="9.5" rx="4.6" fill="#ffdc73" stroke="#cf8e16" stroke-width="1.5"/>` +
        `<circle cx="15" cy="29.5" r="3.4" fill="#fffbf0" stroke="#cf8e16" stroke-width="0.9"/>` +
        `<circle cx="27.5" cy="27.5" r="3.5" fill="#fffbf0" stroke="#cf8e16" stroke-width="0.9"/>` +
        `<circle cx="40" cy="20.2" r="4.3" fill="#fffbf0" stroke="#cf8e16" stroke-width="1.0"/>` +
        `<circle cx="52.5" cy="27.5" r="3.5" fill="#fffbf0" stroke="#cf8e16" stroke-width="0.9"/>` +
        `<circle cx="65" cy="29.5" r="3.4" fill="#fffbf0" stroke="#cf8e16" stroke-width="0.9"/>` +
        `<ellipse cx="40" cy="54.6" rx="4.4" ry="5.4" fill="#ff4778" stroke="#c88512" stroke-width="1.2"/>` +
        `<circle cx="38.7" cy="52.8" r="1.3" fill="#fff" opacity="0.88"/>` +
        `<ellipse cx="26.5" cy="54.8" rx="3.1" ry="3.8" fill="#56ccf2" stroke="#c88512" stroke-width="1.0"/>` +
        `<ellipse cx="53.5" cy="54.8" rx="3.1" ry="3.8" fill="#56ccf2" stroke="#c88512" stroke-width="1.0"/>` +
        `<path d="M12 16 L13.2 18.6 L15.8 19.8 L13.2 21 L12 23.6 L10.8 21 L8.2 19.8 L10.8 18.6 Z" fill="#fbbf24"/>` +
        `<path d="M68 14 L69 16.2 L71.2 17.2 L69 18.2 L68 20.4 L67 18.2 L64.8 17.2 L67 16.2 Z" fill="#fbbf24"/>` +
        `</g>`;
    case 'marsh':
      return `<g>` +
        `<circle cx="40" cy="44" r="26" fill="#fef3c7" opacity="0.68"/>` +
        `<path d="M19.5 39 Q19.5 25 40 25 Q60.5 25 60.5 39 L61.5 52 Q61.5 66 40 66 Q18.5 66 18.5 52 Z" fill="#fff5e4" stroke="#d9aa73" stroke-width="1.6"/>` +
        `<path d="M22.5 29 Q40 24 57.5 29 Q60.5 34 58.8 40 Q49 34.5 40 35.5 Q31 34.5 21.2 40 Q19.5 34 22.5 29 Z" fill="#ee9d40" opacity="0.82"/>` +
        `<ellipse cx="29.5" cy="31.5" rx="7.8" ry="3.4" fill="#d17722" opacity="0.58"/>` +
        `<ellipse cx="50.5" cy="32" rx="8.4" ry="3.6" fill="#c46a1c" opacity="0.56"/>` +
        `<path d="M22 60 Q40 65.5 58 60" stroke="#e4a964" stroke-width="3.2" fill="none" opacity="0.45" stroke-linecap="round"/>` +
        `<ellipse cx="31" cy="49.5" rx="2.6" ry="2.4" fill="#5e361e"/>` +
        `<ellipse cx="49" cy="49.8" rx="3.0" ry="1.8" fill="#5e361e"/>` +
        `<path d="M36.2 53 Q40 56.8 43.8 53" stroke="#5e361e" stroke-width="2.1" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="25" cy="53" rx="4.2" ry="2.4" fill="#ff8f9e" opacity="0.64"/>` +
        `<ellipse cx="55" cy="53" rx="4.2" ry="2.4" fill="#ff8f9e" opacity="0.64"/>` +
        `<g transform="translate(42.5 21.5) rotate(10)">` +
          `<ellipse cx="0" cy="-1.5" rx="6.2" ry="4.5" fill="#ff4d7a"/>` +
          `<path d="M-9 3.5 L-10.5 -5.5 L-4.5 -1.5 L0 -8.5 L4.5 -1.5 L10.5 -5.5 L9 3.5 Z" fill="#ffdf6b" stroke="#cf8e16" stroke-width="1.1" stroke-linejoin="round"/>` +
          `<circle cx="-10.5" cy="-6.2" r="1.7" fill="#ffffff"/>` +
          `<circle cx="0" cy="-9.2" r="2.0" fill="#ffffff"/>` +
          `<circle cx="10.5" cy="-6.2" r="1.7" fill="#ffffff"/>` +
          `<circle cx="0" cy="0.6" r="2.0" fill="#ff4d7a"/>` +
        `</g>` +
        `<path d="M12.5 28 L13.6 30.4 L16 31.5 L13.6 32.6 L12.5 35 L11.4 32.6 L9 31.5 L11.4 30.4 Z" fill="#fbbf24"/>` +
        `<path d="M67.5 24 L68.7 26.6 L71.3 27.8 L68.7 29 L67.5 31.6 L66.3 29 L63.7 27.8 L66.3 26.6 Z" fill="#fbbf24"/>` +
        `</g>`;
    case 'jelly':
      return `<g>` +
        `<path d="M22 48 Q16 56 11 55" stroke="#c084fc" stroke-width="4.4" fill="none" stroke-linecap="round"/>` +
        `<path d="M31 49 Q27 60 22 61" stroke="#f9a8d4" stroke-width="4.4" fill="none" stroke-linecap="round"/>` +
        `<path d="M40 50 Q40 61 40 64" stroke="#c084fc" stroke-width="4.5" fill="none" stroke-linecap="round"/>` +
        `<path d="M49 49 Q53 60 58 61" stroke="#f9a8d4" stroke-width="4.4" fill="none" stroke-linecap="round"/>` +
        `<path d="M58 48 Q64 56 69 55" stroke="#c084fc" stroke-width="4.4" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="40" cy="31" rx="18" ry="12.5" fill="#d5a6ff" stroke="#b67df7" stroke-width="1.2"/>` +
        `<circle cx="24.5" cy="32" r="7.5" fill="#ffaad6" stroke="#f472b6" stroke-width="1.0"/>` +
        `<circle cx="34" cy="29.5" r="8.2" fill="#ffb8df" stroke="#f472b6" stroke-width="1.0"/>` +
        `<circle cx="46" cy="29.5" r="8.2" fill="#ffb8df" stroke="#f472b6" stroke-width="1.0"/>` +
        `<circle cx="55.5" cy="32" r="7.5" fill="#ffaad6" stroke="#f472b6" stroke-width="1.0"/>` +
        `<circle cx="21" cy="23.5" r="3.2" fill="#efe2ff" stroke="#a855f7" stroke-width="0.9"/>` +
        `<circle cx="32.5" cy="19.8" r="3.4" fill="#efe2ff" stroke="#a855f7" stroke-width="0.9"/>` +
        `<circle cx="47.5" cy="19.8" r="3.4" fill="#efe2ff" stroke="#a855f7" stroke-width="0.9"/>` +
        `<circle cx="59" cy="23.5" r="3.2" fill="#efe2ff" stroke="#a855f7" stroke-width="0.9"/>` +
        `<rect x="17" y="34.5" width="46" height="14.5" rx="5.5" fill="#e6a6f7" stroke="#c084fc" stroke-width="1.3"/>` +
        `<line x1="18" y1="35.5" x2="62" y2="35.5" stroke="#ffe4f5" stroke-width="2.2" stroke-linecap="round"/>` +
        `<line x1="18" y1="48.5" x2="62" y2="48.5" stroke="#ffe4f5" stroke-width="2.2" stroke-linecap="round"/>` +
        `<circle cx="24" cy="40.2" r="1.8" fill="#ffffff"/>` +
        `<circle cx="29" cy="44.8" r="1.7" fill="#ffffff"/>` +
        `<circle cx="51" cy="44.8" r="1.7" fill="#ffffff"/>` +
        `<circle cx="56" cy="40.2" r="1.8" fill="#ffffff"/>` +
        `<polygon points="40,36.2 41.8,40.0 46,40.5 42.9,43.3 43.7,47.3 40,45.2 36.3,47.3 37.1,43.3 34,40.5 38.2,40.0" fill="#dbeafe" stroke="#8b5cf6" stroke-width="1.1" stroke-linejoin="round"/>` +
        `</g>`;
    case 'skip':
      return `<g>` +
        `<ellipse cx="40" cy="58" rx="28" ry="6.2" fill="none" stroke="#7dd3fc" stroke-width="1.8" opacity="0.78"/>` +
        `<ellipse cx="40" cy="56.5" rx="22" ry="4.8" fill="#e0f7ff" fill-opacity="0.72" stroke="#38bdf8" stroke-width="1.6"/>` +
        `<path d="M19 55 Q15 41 15 31 Q21 43 27 42 Q32 41 40 24 Q48 41 53 42 Q59 43 65 31 Q65 41 61 55 Q40 59 19 55 Z" fill="#bae6fd" fill-opacity="0.76" stroke="#38bdf8" stroke-width="1.9" stroke-linejoin="round"/>` +
        `<path d="M24 53 Q27 44 31 35 Q35 45 40 31 Q45 45 49 35 Q53 44 56 53" fill="none" stroke="#ffffff" stroke-width="2.1" opacity="0.82" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<circle cx="15" cy="24.5" r="3.6" fill="#7dd3fc" stroke="#38bdf8" stroke-width="1.1"/>` +
        `<circle cx="14" cy="23.4" r="1.1" fill="#ffffff"/>` +
        `<circle cx="28" cy="29.5" r="3.2" fill="#93e3fe" stroke="#38bdf8" stroke-width="1.0"/>` +
        `<circle cx="40" cy="16.5" r="4.8" fill="#7dd3fc" stroke="#38bdf8" stroke-width="1.2"/>` +
        `<circle cx="38.5" cy="15.0" r="1.6" fill="#ffffff"/>` +
        `<circle cx="52" cy="29.5" r="3.2" fill="#93e3fe" stroke="#38bdf8" stroke-width="1.0"/>` +
        `<circle cx="65" cy="24.5" r="3.6" fill="#7dd3fc" stroke="#38bdf8" stroke-width="1.1"/>` +
        `<circle cx="64" cy="23.4" r="1.1" fill="#ffffff"/>` +
        `<circle cx="10.5" cy="40" r="2.1" fill="#bae6fd" stroke="#38bdf8" stroke-width="0.9"/>` +
        `<circle cx="69.5" cy="40" r="2.1" fill="#bae6fd" stroke="#38bdf8" stroke-width="0.9"/>` +
        `<path d="M62 12 L63 14.2 L65.2 15.2 L63 16.2 L62 18.4 L61 16.2 L58.8 15.2 L61 14.2 Z" fill="#38bdf8"/>` +
        `<path d="M18 14 L18.9 15.9 L20.8 16.8 L18.9 17.7 L18 19.6 L17.1 17.7 L15.2 16.8 L17.1 15.9 Z" fill="#38bdf8"/>` +
        `</g>`;
    default:
      return '';
  }
}

window.Game.getWardrobeItemThumbUrl = function (category, itemId, opts) {
  opts = opts || {};
  const hair = opts.hairHex || '#6d4838';
  const skin = opts.skinHex || '#fff2e6';
  const key = `v773_wardrobe|${category}|${itemId}|${hair}|${skin}`;
  if (_wardrobeThumbCache.has(key)) return _wardrobeThumbCache.get(key);
  // 눈·이목구비 썸네일은 실제 캐릭터 얼굴 그리기 함수로 그대로 렌더링해 미리보기와 실제 모습이 100% 일치
  if (category === 'eyeStyle' && typeof document !== 'undefined') {
    try {
      const P = CHARACTER_PRESETS;
      const skinP = P.skinColors.find(s => s.hex.toLowerCase() === String(skin).toLowerCase()) || P.skinColors[0];
      const hairP = P.hairColors.find(c => c.hex.toLowerCase() === String(hair).toLowerCase()) || P.hairColors[0];
      if (!window.Game._faceThumbFullCanvas) {
        window.Game._faceThumbFullCanvas = document.createElement('canvas');
        window.Game._faceThumbFullCanvas.width = 1024;
        window.Game._faceThumbFullCanvas.height = 512;
      }
      const full = window.Game._faceThumbFullCanvas;
      const fake = {
        config: { eyeStyle: itemId, skin: skinP.id, hairColor: hairP.id },
        getSkinPreset() { return skinP; },
        getHairColorPreset() { return hairP; }
      };
      CuteCharacter.prototype._paintFace.call(fake, full.getContext('2d'), 1024, 512, 'normal');
      const out = document.createElement('canvas');
      out.width = 160;
      out.height = 160;
      const octx = out.getContext('2d');
      octx.fillStyle = '#f2fbfa';
      octx.fillRect(0, 0, 160, 160);
      octx.save();
      octx.beginPath();
      if (octx.roundRect) octx.roundRect(8, 8, 144, 144, 36);
      else octx.rect(8, 8, 144, 144);
      octx.clip();
      const cyFace = 512 * 0.586;
      octx.drawImage(full, 512 - 92, cyFace - 88, 184, 184, 8, 8, 144, 144);
      octx.restore();
      const url = out.toDataURL('image/png');
      _wardrobeThumbCache.set(key, url);
      return url;
    } catch (e) {
      // 실패 시 아래 SVG 썸네일로 폴백
    }
  }
  let inner = '';
  try {
    if (category === 'eyeStyle') inner = `<rect x="6" y="18" width="68" height="46" rx="20" fill="${skin}"/>` + _thumbBody('eye_' + itemId);
    else if (category === 'hairStyle') inner = _thumbHair(itemId, hair, skin);
    else if (category === 'outfit') inner = _thumbOutfit(itemId);
    else if (category === 'headgear') inner = _thumbHeadgear(itemId);
    else if (category === 'crown') inner = _thumbCrown(itemId);
    else if (category === 'floatie') inner = _thumbFloatie(itemId);
  } catch (e) {
    inner = '';
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="18" fill="#f2fbfa"/>${inner}</svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  _wardrobeThumbCache.set(key, url);
  return url;
};

window.Game._localeCatalogs = window.Game._localeCatalogs || { en: {}, ja: {} };

function syncCharacterPresetsLocale(lang) {
  const activeLang = (lang === 'en' || lang === 'ja') ? lang : 'ko';
  const charCatalog = (activeLang !== 'ko' && window.Game._localeCatalogs && window.Game._localeCatalogs[activeLang] && window.Game._localeCatalogs[activeLang].character) || null;
  Object.keys(CHARACTER_PRESETS).forEach(cat => {
    const list = CHARACTER_PRESETS[cat];
    if (!Array.isArray(list)) return;
    const langMap = (charCatalog && charCatalog[cat]) || null;
    list.forEach(item => {
      if (!item) return;
      if (typeof item._koLabel !== 'string') {
        item._koLabel = item.label;
      }
      if (langMap && langMap[item.id]) {
        item.label = langMap[item.id];
      } else {
        item.label = item._koLabel;
      }
    });
  });
}

window.Game.CHARACTER_PRESETS = CHARACTER_PRESETS;
window.Game.syncCharacterPresetsLocale = syncCharacterPresetsLocale;
if (window.Game && window.Game.i18n && typeof window.Game.i18n.getLang === 'function') {
  syncCharacterPresetsLocale(window.Game.i18n.getLang());
} else {
  syncCharacterPresetsLocale('ko');
}
window.Game.CuteCharacter = CuteCharacter;
