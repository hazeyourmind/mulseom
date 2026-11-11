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

const CHARACTER_PRESETS = {
  hairStyles: [
    { id: 'leafcut', label: '가르마 리프컷' },
    { id: 'boycut', label: '소프트 댄디컷' },
    { id: 'surfcut', label: '시스루 가일컷' },
    { id: 'fluffy', label: '몽글 쉐도우펌' },
    { id: 'wolfcut', label: '레이어드 허쉬컷' },
    { id: 'mediumlayer', label: '윈드 미디엄컷' },
    { id: 'bob', label: '태슬 보브컷' },
    { id: 'dango', label: '내추럴 하프번' },
    { id: 'ponytail', label: '산뜻 하이포니' },
    { id: 'apple', label: '새싹 포인트컷' },
    { id: 'twintail', label: '소프트 트윈번' },
    { id: 'mermaid', label: '물결 롱레이어드' }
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
    { id: 'bean', label: '까만 단추눈' },
    { id: 'cool', label: '담백 소년눈' },
    { id: 'smile', label: '따스한 밤톨눈' },
    { id: 'dreamy', label: '나른 클레이눈' },
    { id: 'starry', label: '반짝 구슬눈' }
  ],
  skinColors: [
    { id: 'milk', hex: '#fff4f2', blush: '#ff8da3', label: '뽀얀 우유빛' },
    { id: 'peach', hex: '#ffdfc4', blush: '#f77e91', label: '화사한 살구빛' },
    { id: 'rose', hex: '#ffd0d7', blush: '#f07196', label: '복숭아 쿨로즈' },
    { id: 'warm', hex: '#ebb586', blush: '#df6c72', label: '골든 허니베이지' },
    { id: 'tan', hex: '#c68352', blush: '#c9565a', label: '노을 구릿빛' },
    { id: 'bronze', hex: '#8c5332', blush: '#ad4246', label: '해변 다크브론즈' }
  ],
  outfits: [
    { id: 'marine', label: '마린 줄무늬티' },
    { id: 'rashguard', label: '서퍼 래시가드' },
    { id: 'sharkhood', label: '아기상어 판초' },
    { id: 'overalls', label: '개나리 멜빵복' },
    { id: 'diver', label: '프로 잠수슈트' },
    { id: 'aloha', label: '야자수 알로하' },
    { id: 'sailor', label: '바다 세일러복' },
    { id: 'melon', label: '멜론소다 도트' },
    { id: 'cherry', label: '체리 해변복' },
    { id: 'jellysuit', label: '해파리 파스텔복' },
    { id: 'ducksuit', label: '삐약 아기오리복' },
    { id: 'penguin', label: '아기펭귄 슈트' },
    { id: 'frogsuit', label: '🐸 청개구리 우비복', specialTreasure: true },
    { id: 'bunny', label: '🐰 토끼 딸기우유복', specialTreasure: true },
    { id: 'sealsuit', label: '🦭 하프물범 잠수복', specialTreasure: true },
    { id: 'starmermaid', label: '🧜‍♀️ 별빛 인어공주복', specialTreasure: true },
    { id: 'pearlresort', label: '🦪 자개 마린정장', specialTreasure: true },
    { id: 'auroradress', label: '✨ 오로라 물결옷', specialTreasure: true }
  ],
  headgears: [
    { id: 'none', label: '착용 안 함' },
    { id: 'goggles', label: '스노클 물안경' },
    { id: 'cap', label: '서퍼 야구모자' },
    { id: 'buckethat', label: '탐험 벙거지' },
    { id: 'sharkhat', label: '아기상어 모자' },
    { id: 'sprout', label: '초록 새싹핀' },
    { id: 'strawhat', label: '해변 밀짚모자' },
    { id: 'sailorhat', label: '마린 수병모자' },
    { id: 'ribbon', label: '포근 리본핀' },
    { id: 'crown', label: '진주 조개관' },
    { id: 'flower', label: '열대 꽃핀' },
    { id: 'duckhat', label: '삐약 오리모자' },
    { id: 'catbeanie', label: '고양이 마린비니' },
    { id: 'froghat', label: '🐸 왕눈이 개구리모자', specialTreasure: true },
    { id: 'bunnyears', label: '🐰 쫑긋 토끼귀 밴드', specialTreasure: true },
    { id: 'halo', label: '💫 바다천사 별빛링', specialTreasure: true }
  ],
  floaties: [
    { id: 'none', label: '장비 없음' },
    { id: 'duck', label: '노랑 오리튜브' },
    { id: 'orca', label: '범고래 튜브' },
    { id: 'surfboard', label: '미니 서핑보드' },
    { id: 'fins', label: '산소통과 오리발' },
    { id: 'turtleshell', label: '거북이 등껍질' },
    { id: 'watermelon', label: '시원 수박튜브' },
    { id: 'starring', label: '투명 별빛튜브' },
    { id: 'donut', label: '딸기 도넛튜브' },
    { id: 'shellbag', label: '진주 조개가방' },
    { id: 'frogring', label: '개구리 연잎튜브' },
    { id: 'flamingo', label: '핑크 홍학튜브' },
    { id: 'frogfins', label: '🐾 개구리 물갈퀴팩', specialTreasure: true },
    { id: 'axolotl', label: '🦎 우파루파 튜브', specialTreasure: true },
    { id: 'clamfloat', label: '🐚 진주조개 플로트', specialTreasure: true },
    { id: 'angelwings', label: '🪽 아기천사 날개', specialTreasure: true },
    { id: 'aurorawings', label: '🦋 바다유리 망토', specialTreasure: true }
  ]
};

const FULL_CROWN_HATS = ['cap', 'buckethat', 'strawhat', 'sailorhat', 'sharkhat', 'froghat', 'duckhat', 'catbeanie'];
const RING_FLOATIES = ['duck', 'orca', 'watermelon', 'starring', 'donut', 'frogring', 'flamingo', 'axolotl'];

// 의상별 소매·하의·신발 일체형 코디 조화 테이블 (물섬 전체 톤과 어우러지는 부드러운 소프트 파스텔·마린 색감)
const OUTFIT_COORDI_SPEC = {
  marine: { sleeve: 'short', sleeveHex: '#f4f7fb', cuffHex: '#6ebae8', bottom: 'shorts', bottomHex: '#436e9c', shoeHex: '#598ac0' },
  rashguard: { sleeve: 'long', sleeveHex: '#3c5e8a', cuffHex: '#7ad8ca', bottom: 'shorts', bottomHex: '#2f4b6e', shoeHex: '#62c7ba' },
  sharkhood: { sleeve: 'short', sleeveHex: '#87c7ed', cuffHex: '#f4f7fb', bottom: 'shorts', bottomHex: '#6cb5e3', shoeHex: '#74bae6' },
  overalls: { sleeve: 'short', sleeveHex: '#f6f8fb', cuffHex: '#f5d97e', bottom: 'shorts', bottomHex: '#f0cf6e', shoeHex: '#e3ba56' },
  diver: { sleeve: 'long', sleeveHex: '#3e5673', cuffHex: '#f5d884', bottom: 'wetsuit', bottomHex: '#3e5673', shoeHex: '#f0d27a' },
  aloha: { sleeve: 'short', sleeveHex: '#7ed1e3', cuffHex: '#f7efca', bottom: 'shorts', bottomHex: '#efe0c6', shoeHex: '#deae7c' },
  sailor: { sleeve: 'short', sleeveHex: '#f4f7fb', cuffHex: '#4a74bd', bottom: 'shorts', bottomHex: '#4a74bd', shoeHex: '#4a74bd' },
  melon: { sleeve: 'puff', sleeveHex: '#9be6be', cuffHex: '#f4f7fb', bottom: 'skirt', bottomHex: '#7dd4a8', shoeHex: '#7dd4a8' },
  cherry: { sleeve: 'puff', sleeveHex: '#fae4ec', cuffHex: '#f294a8', bottom: 'skirt', bottomHex: '#f294a8', shoeHex: '#eb869c' },
  jellysuit: { sleeve: 'puff', sleeveHex: '#e6cdfc', cuffHex: '#fae3f0', bottom: 'skirt', bottomHex: '#d4b5f7', shoeHex: '#ceb0f5' },
  ducksuit: { sleeve: 'puff', sleeveHex: '#ffe66d', cuffHex: '#ffffff', bottom: 'shorts', bottomHex: '#ffd43b', shoeHex: '#ff922b' },
  penguin: { sleeve: 'long', sleeveHex: '#3b4d6b', cuffHex: '#ffffff', bottom: 'shorts', bottomHex: '#2f3e59', shoeHex: '#ffb703' },
  frogsuit: { sleeve: 'puff', sleeveHex: '#78db89', cuffHex: '#e9fce9', bottom: 'shorts', bottomHex: '#5ec972', shoeHex: '#48b860' },
  bunny: { sleeve: 'puff', sleeveHex: '#ffc8dd', cuffHex: '#fff5f8', bottom: 'skirt', bottomHex: '#ffafcc', shoeHex: '#ff8fab' },
  sealsuit: { sleeve: 'long', sleeveHex: '#f4f8fc', cuffHex: '#90e0ef', bottom: 'wetsuit', bottomHex: '#e9f1f7', shoeHex: '#72c5de' },
  starmermaid: { sleeve: 'puff', sleeveHex: '#7ae7c7', cuffHex: '#ffd6e0', bottom: 'skirt', bottomHex: '#64dfdf', shoeHex: '#ff9ebb' },
  pearlresort: { sleeve: 'short', sleeveHex: '#f3effa', cuffHex: '#b4aaf0', bottom: 'shorts', bottomHex: '#e5dff7', shoeHex: '#a79ce8' },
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

window.Game = window.Game || {};
window.Game.applyPastelRimShader = function applyPastelRimShader(mat, opts = {}) {
  if (!mat || mat._hasPastelRimShader) return mat;
  const THREE = window.THREE;
  if (!THREE) return mat;
  mat._hasPastelRimShader = true;
  const rimCol = new THREE.Color(opts.rimColor || '#eefaff');
  const rimStrength = opts.rimStrength !== undefined ? opts.rimStrength : 0.24;
  const rimPower = opts.rimPower !== undefined ? opts.rimPower : 2.55;
  const shadowLift = opts.shadowLift !== undefined ? opts.shadowLift : 0.40;
  mat.customProgramCacheKey = () => 'mulseom_pastel_rim_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMRimColor = { value: rimCol };
    shader.uniforms.uMRimStrength = { value: rimStrength };
    shader.uniforms.uMRimPower = { value: rimPower };
    shader.uniforms.uMShadowLift = { value: shadowLift };
    shader.fragmentShader =
      'uniform vec3 uMRimColor;\nuniform float uMRimStrength;\nuniform float uMRimPower;\nuniform float uMShadowLift;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        [
          'vec3 _mWarmFloor = diffuseColor.rgb * uMShadowLift * vec3(1.03, 0.995, 1.015);',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, _mWarmFloor), 0.78);',
          'vec3 _mRimView = normalize(vViewPosition);',
          'float _mNdotV = clamp(dot(normal, _mRimView), 0.0, 1.0);',
          'float _mTopBias = 0.56 + 0.44 * clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);',
          'float _mRim = pow(1.0 - _mNdotV, uMRimPower) * _mTopBias;',
          'gl_FragColor.rgb = min(vec3(0.99), gl_FragColor.rgb + uMRimColor * (_mRim * uMRimStrength));',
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

window.Game.applyCharacterFigureShader = function applyCharacterFigureShader(mat, opts = {}) {
  if (!mat || mat._hasCharFigureShader) return mat;
  const THREE = window.THREE;
  if (!THREE) return mat;
  mat._hasCharFigureShader = true;
  const rimCol = new THREE.Color(opts.rimColor || '#f4fbff');
  const rimStrength = opts.rimStrength !== undefined ? opts.rimStrength : 0.24;
  const rimPower = opts.rimPower !== undefined ? opts.rimPower : 2.35;
  const shadowLift = opts.shadowLift !== undefined ? opts.shadowLift : 0.48;
  const subsurface = opts.subsurface !== undefined ? opts.subsurface : 0.0;
  const angelRing = opts.angelRing !== undefined ? opts.angelRing : 0.0;
  const clearcoat = opts.clearcoat !== undefined ? opts.clearcoat : 0.0;
  const fabricGrain = opts.fabricGrain !== undefined ? opts.fabricGrain : 0.0;

  mat.customProgramCacheKey = () => 'mulseom_char_figure_v280';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFRimColor = { value: rimCol };
    shader.uniforms.uFRimStrength = { value: rimStrength };
    shader.uniforms.uFRimPower = { value: rimPower };
    shader.uniforms.uFShadowLift = { value: shadowLift };
    shader.uniforms.uFSubsurface = { value: subsurface };
    shader.uniforms.uFAngelRing = { value: angelRing };
    shader.uniforms.uFClearcoat = { value: clearcoat };
    shader.uniforms.uFFabricGrain = { value: fabricGrain };

    shader.vertexShader =
      'varying vec3 vFigLocalPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vFigLocalPos = transformed;'
      );

    shader.fragmentShader =
      [
        'varying vec3 vFigLocalPos;',
        'uniform vec3 uFRimColor;',
        'uniform float uFRimStrength;',
        'uniform float uFRimPower;',
        'uniform float uFShadowLift;',
        'uniform float uFSubsurface;',
        'uniform float uFAngelRing;',
        'uniform float uFClearcoat;',
        'uniform float uFFabricGrain;'
      ].join('\n') + '\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        [
          'vec3 _fView = normalize(vViewPosition);',
          'float _fNdotV = clamp(dot(normal, _fView), 0.0, 1.0);',
          'float _fUpHemi = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);',
          // 1) 벨벳 랩 소프트 음영 & 따뜻한 바운스 하한선 (거친 플라스틱 음영 단차 제거)
          'vec3 _fSoftBounce = diffuseColor.rgb * (uFShadowLift + 0.12 * _fUpHemi) * vec3(1.028, 0.996, 1.012);',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, _fSoftBounce), 0.85);',
          // 2) 모찌 피부 복숭아빛 서브서피스 스캐터링(SSS) 혈색 투과광
          'if (uFSubsurface > 0.001) {',
          '  float _fBaseLum = max(0.08, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));',
          '  float _fLitRatio = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)) / _fBaseLum;',
          '  float _fSssBand = smoothstep(0.32, 0.74, _fLitRatio) * (1.0 - smoothstep(0.74, 1.10, _fLitRatio));',
          '  gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.55, 0.60) * (_fSssBand * uFSubsurface);',
          '}',
          // 3) 머리카락 듀얼 실크 엔젤링(Dual Angel-Ring) & 세로 스트랜드 마이크로 하이라이트
          'if (uFAngelRing > 0.001) {',
          '  float _fCrownGrad = smoothstep(-0.36, 0.44, vFigLocalPos.y);',
          '  gl_FragColor.rgb *= (0.92 + 0.12 * _fCrownGrad);',
          '  float _fRingShift = vFigLocalPos.y - normal.y * 0.065;',
          '  float _fD1 = (_fRingShift - 0.195) / 0.068;',
          '  float _fD2 = (_fRingShift + 0.045) / 0.088;',
          '  float _fBandMain = exp(-_fD1 * _fD1);',
          '  float _fBandSub = exp(-_fD2 * _fD2) * 0.46;',
          '  float _fStrandMicro = 0.78 + 0.16 * sin(vFigLocalPos.x * 36.0 + vFigLocalPos.z * 28.0) + 0.08 * cos(vFigLocalPos.x * 74.0 - vFigLocalPos.z * 58.0);',
          '  float _fNdotVSafe = sqrt(max(0.001, _fNdotV));',
          '  float _fRingSpec = (_fBandMain + _fBandSub) * _fStrandMicro * _fNdotVSafe * smoothstep(-0.18, 0.35, vFigLocalPos.y);',
          '  vec3 _fSheenCol = mix(diffuseColor.rgb, vec3(1.0, 0.985, 0.955), 0.70);',
          '  gl_FragColor.rgb = min(vec3(0.992), gl_FragColor.rgb + _fSheenCol * (_fRingSpec * uFAngelRing));',
          '}',
          // 4) 옷·니트 원단 미세 소프트 직조결
          'if (uFFabricGrain > 0.0005) {',
          '  float _fWeave = sin(vFigLocalPos.x * 210.0) * sin(vFigLocalPos.y * 210.0 + vFigLocalPos.z * 140.0);',
          '  gl_FragColor.rgb += diffuseColor.rgb * (_fWeave * uFFabricGrain);',
          '}',
          // 5) 아트토이 세라믹·비닐 클리어코트 윤기 하이라이트 (튜브·리본·신발·장식)
          'if (uFClearcoat > 0.001) {',
          '  vec3 _fKeyDir = normalize(vec3(0.26, 0.72, 0.64));',
          '  float _fKdotN = clamp(dot(normal, _fKeyDir), 0.0, 1.0);',
          '  float _fK2 = _fKdotN * _fKdotN;',
          '  float _fK4 = _fK2 * _fK2;',
          '  float _fK8 = _fK4 * _fK4;',
          '  float _fCoat = (_fK8 * _fK8 * _fK8) * uFClearcoat;',
          '  gl_FragColor.rgb = min(vec3(0.995), gl_FragColor.rgb + vec3(1.0, 0.995, 0.98) * _fCoat);',
          '}',
          // 6) 스튜디오 360도 파스텔 프레넬 림라이트 (모바일 안전 제곱/거듭제곱 근사)
          'float _fTopBias = 0.54 + 0.46 * _fUpHemi;',
          'float _fOneMinusN = max(0.0001, 1.0 - _fNdotV);',
          'float _fRim = pow(_fOneMinusN, uFRimPower) * _fTopBias;',
          'gl_FragColor.rgb = min(vec3(0.995), gl_FragColor.rgb + uFRimColor * (_fRim * uFRimStrength));',
          '#include <fog_fragment>'
        ].join('\n')
      );
  };
  return mat;
};

const _sharedWovenTexCache = new Map();
function _getSharedWovenTex(kind = 'straw') {
  if (_sharedWovenTexCache.has(kind)) return _sharedWovenTexCache.get(kind);
  if (!window.Game || typeof window.Game.createBakedTexture !== 'function') return null;
  const tex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (kind === 'straw') {
      for (let y = 0; y < h; y += 8) {
        for (let x = 0; x < w; x += 8) {
          const odd = ((x + y) / 8) % 2 === 0;
          ctx.fillStyle = odd ? 'rgba(180, 136, 78, 0.14)' : 'rgba(255, 250, 235, 0.18)';
          ctx.fillRect(x, y, odd ? 7 : 4, odd ? 4 : 7);
        }
      }
    } else if (kind === 'knit') {
      ctx.strokeStyle = 'rgba(60, 95, 125, 0.13)';
      ctx.lineWidth = 2.0;
      for (let x = 4; x < w; x += 8) {
        for (let y = 4; y < h; y += 10) {
          ctx.beginPath();
          ctx.moveTo(x - 2.5, y - 2);
          ctx.lineTo(x, y + 2.5);
          ctx.lineTo(x + 2.5, y - 2);
          ctx.stroke();
        }
      }
    } else if (kind === 'cotton') {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          const checker = ((x + y) / 4) % 2 === 0;
          ctx.fillStyle = checker ? 'rgba(255, 255, 255, 0.16)' : 'rgba(30, 35, 45, 0.14)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }, { repeat: true });
  if (tex) tex.repeat.set(kind === 'cotton' ? 6 : 4, kind === 'cotton' ? 6 : 4);
  _sharedWovenTexCache.set(kind, tex);
  return tex;
}

let _sharedHairStrandTex = null;
function _getSharedHairStrandTex() {
  if (_sharedHairStrandTex) return _sharedHairStrandTex;
  if (!window.Game || typeof window.Game.createBakedTexture !== 'function') return null;
  _sharedHairStrandTex = window.Game.createBakedTexture(256, 256, (ctx, w, h) => {
    const baseG = ctx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0.0, '#969696');
    baseG.addColorStop(0.5, '#808080');
    baseG.addColorStop(1.0, '#6e6e6e');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      const u = (x / w) * Math.PI * 2;
      const wave = Math.sin(u * 14.0) * 0.5 + Math.cos(u * 29.0) * 0.35 + Math.sin(u * 47.0) * 0.15;
      ctx.fillStyle = wave >= 0
        ? `rgba(255, 255, 255, ${(0.04 + Math.abs(wave) * 0.08).toFixed(3)})`
        : `rgba(25, 20, 35, ${(0.04 + Math.abs(wave) * 0.07).toFixed(3)})`;
      ctx.fillRect(x, 0, 2, h);
    }
  }, { repeat: true });
  if (_sharedHairStrandTex) _sharedHairStrandTex.repeat.set(3, 1);
  return _sharedHairStrandTex;
}

function _weldAndSmoothSphereNormals(geo, smoothPasses = 1) {
  if (!geo || !geo.attributes || !geo.attributes.position || !geo.attributes.normal) return geo;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const buckets = new Map();
  const vertToCanon = new Int32Array(count);
  const canonGroups = [];

  for (let i = 0; i < count; i++) {
    const kx = Math.round(pos.getX(i) * 5000);
    const ky = Math.round(pos.getY(i) * 5000);
    const kz = Math.round(pos.getZ(i) * 5000);
    const key = `${kx}|${ky}|${kz}`;
    let gid = buckets.get(key);
    if (gid === undefined) {
      gid = canonGroups.length;
      buckets.set(key, gid);
      canonGroups.push([i]);
    } else {
      canonGroups[gid].push(i);
    }
    vertToCanon[i] = gid;
  }

  const numCanon = canonGroups.length;
  const cx = new Float32Array(numCanon);
  const cy = new Float32Array(numCanon);
  const cz = new Float32Array(numCanon);

  for (let g = 0; g < numCanon; g++) {
    const grp = canonGroups[g];
    let sx = 0, sy = 0, sz = 0;
    for (let k = 0; k < grp.length; k++) {
      const idx = grp[k];
      sx += norm.getX(idx);
      sy += norm.getY(idx);
      sz += norm.getZ(idx);
    }
    const len = Math.hypot(sx, sy, sz) || 1;
    cx[g] = sx / len;
    cy[g] = sy / len;
    cz[g] = sz / len;
  }

  if (smoothPasses > 0 && geo.index) {
    const idxArr = geo.index.array;
    const adj = Array.from({ length: numCanon }, () => []);
    const pushEdge = (a, b) => {
      if (a !== b && !adj[a].includes(b)) adj[a].push(b);
    };
    for (let i = 0; i < idxArr.length; i += 3) {
      const a = vertToCanon[idxArr[i]];
      const b = vertToCanon[idxArr[i + 1]];
      const c = vertToCanon[idxArr[i + 2]];
      pushEdge(a, b); pushEdge(b, a);
      pushEdge(b, c); pushEdge(c, b);
      pushEdge(c, a); pushEdge(a, c);
    }
    const nx = new Float32Array(numCanon);
    const ny = new Float32Array(numCanon);
    const nz = new Float32Array(numCanon);
    for (let pass = 0; pass < smoothPasses; pass++) {
      for (let g = 0; g < numCanon; g++) {
        const nb = adj[g];
        if (!nb.length) {
          nx[g] = cx[g]; ny[g] = cy[g]; nz[g] = cz[g];
          continue;
        }
        let ax = 0, ay = 0, az = 0;
        for (let j = 0; j < nb.length; j++) {
          const nIdx = nb[j];
          ax += cx[nIdx]; ay += cy[nIdx]; az += cz[nIdx];
        }
        ax /= nb.length; ay /= nb.length; az /= nb.length;
        const bx = cx[g] * 0.74 + ax * 0.26;
        const by = cy[g] * 0.74 + ay * 0.26;
        const bz = cz[g] * 0.74 + az * 0.26;
        const l = Math.hypot(bx, by, bz) || 1;
        nx[g] = bx / l; ny[g] = by / l; nz[g] = bz / l;
      }
      cx.set(nx); cy.set(ny); cz.set(nz);
    }
  }

  for (let g = 0; g < numCanon; g++) {
    const grp = canonGroups[g];
    const gx = cx[g], gy = cy[g], gz = cz[g];
    for (let k = 0; k < grp.length; k++) {
      norm.setXYZ(grp[k], gx, gy, gz);
    }
  }
  norm.needsUpdate = true;
  return geo;
}

function _getSharedSoftMat(colorHex, roughness = 0.72, emissiveIntensity = 0.035, side = null) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.68) : colorHex;
  const sideFlag = side || THREE.FrontSide;
  const key = `fig280|${softHex}|${roughness}|${emissiveIntensity}|${sideFlag}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    const isGlossy = roughness <= 0.62;
    const isFabric = roughness >= 0.68;
    const cottonTex = isFabric ? _getSharedWovenTex('cotton') : null;
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: Math.max(0.04, emissiveIntensity),
      roughness: isGlossy ? Math.max(0.22, roughness * 0.80) : roughness,
      metalness: 0.0,
      bumpMap: cottonTex || null,
      bumpScale: cottonTex ? 0.004 : 0.0,
      side: sideFlag
    });
    window.Game.applyCharacterFigureShader(mat, {
      rimColor: '#f3fbff',
      rimStrength: isGlossy ? 0.26 : 0.22,
      shadowLift: 0.46,
      clearcoat: isGlossy ? 0.20 : 0.05,
      fabricGrain: isGlossy ? 0.0 : 0.013
    });
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedSkinMat(colorHex) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.90) : colorHex;
  const key = `skin_v280|${softHex}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.068,
      roughness: 0.68,
      metalness: 0.0
    });
    window.Game.applyCharacterFigureShader(mat, {
      rimColor: '#fff5f7',
      rimStrength: 0.25,
      shadowLift: 0.52,
      subsurface: 0.16,
      clearcoat: 0.05
    });
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedClayHairMat(colorHex) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.94) : colorHex;
  const key = `hair_v280|${softHex}`;
  let mat = _sharedClayHairMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    const hairTex = _getSharedHairStrandTex();
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.05,
      roughness: 0.70,
      metalness: 0.0,
      bumpMap: hairTex || null,
      bumpScale: hairTex ? 0.007 : 0.0
    });
    window.Game.applyCharacterFigureShader(mat, {
      rimColor: '#fff9ee',
      rimStrength: 0.24,
      shadowLift: 0.46,
      angelRing: 0.24,
      clearcoat: 0.07
    });
    _sharedClayHairMatCache.set(key, mat);
  }
  return mat;
}

class CuteCharacter {
  constructor(config = {}) {
    const THREE = window.THREE;
    this.config = Object.assign({
      name: '윤슬다이버',
      hairStyle: 'bob',
      hairColor: 'brown',
      eyeStyle: 'jewel',
      skin: 'milk',
      outfit: 'marine',
      headgear: 'none',
      floatie: 'duck'
    }, config);
    if (this.config.headgear === 'bubblecrown' || this.config.headgear === 'droplet') {
      this.config.headgear = 'none';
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
    this.waveTimer = 0; // 손 흔들기 인사 타이머
    this.emoteType = null; // wave | heart | cheer | dance
    this.emoteTimer = 0;
    this.emoteDuration = 2.1;
    this.isResting = false; // 해저 온천 기포 쉼터 착석 휴식 상태
    this.swimStyle = config.swimStyle || 'breaststroke'; // breaststroke(평영) | freestyle(자유형) | backfloat(배영둥실) | dolphin(돌핀)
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

    this._buildBaseMeshes();
    this._buildOtterClamProp();
    this.applyConfig(this.config);
  }

  _ensureSharedGeos() {
    if (_sharedCharGeos) return _sharedCharGeos;
    const THREE = window.THREE;

    const upperArmGeo = new THREE.CapsuleGeometry(0.084, 0.095, 14, 22);
    upperArmGeo.translate(0, -0.055, 0);
    const sleeveGeo = new THREE.CapsuleGeometry(0.093, 0.085, 14, 22);
    sleeveGeo.translate(0, -0.042, 0);
    const forearmGeo = new THREE.CapsuleGeometry(0.078, 0.090, 14, 22);
    forearmGeo.translate(0, -0.052, 0);
    const thighGeo = new THREE.CapsuleGeometry(0.096, 0.082, 14, 22);
    thighGeo.translate(0, -0.052, 0);
    const shinGeo = new THREE.CapsuleGeometry(0.088, 0.080, 14, 22);
    shinGeo.translate(0, -0.050, 0);

    // 신발 갑피 하단을 평평하게 마감하고 발등 아치를 도톰하고 매끈하게 성형!
    const footGeo = new THREE.SphereGeometry(0.090, 28, 20);
    const fPos = footGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      let fx = fPos.getX(i);
      let fy = fPos.getY(i);
      let fz = fPos.getZ(i);
      if (fy < -0.018) {
        fy = -0.018 + (fy + 0.018) * 0.08;
      }
      if (fz > 0) fz *= 1.05;
      fPos.setXYZ(i, fx, fy, fz);
    }
    footGeo.computeVertexNormals();
    _weldAndSmoothSphereNormals(footGeo, 1);

    // 손바닥 앞뒤를 살짝 도톰납작하게 다듬고 귀여운 아기 엄지 볼륨 돌기가 융합된 포근한 모찌 벙어리장갑 손 조형
    const handGeo = new THREE.SphereGeometry(0.088, 24, 20);
    const hPos = handGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      let hx = hPos.getX(i);
      let hy = hPos.getY(i);
      let hz = hPos.getZ(i);
      const ny = hy / 0.088;
      const nz = hz / 0.088;
      hz *= 0.86;
      if (ny < 0) {
        hx *= 1.0 + (-ny) * 0.06;
      }
      const thumbBulge = Math.exp(-Math.pow((ny - 0.10) / 0.38, 2)) * Math.exp(-Math.pow((nz - 0.55) / 0.48, 2)) * Math.max(0, hx / 0.088);
      hx += thumbBulge * 0.016;
      hz += thumbBulge * 0.014;
      hPos.setXYZ(i, hx, hy, hz);
    }
    handGeo.computeVertexNormals();
    _weldAndSmoothSphereNormals(handGeo, 1);

    // 발바닥 구멍 없이 밑면이 100% 꽉 막힌 도톰한 일체형 고무 아웃솔 + 테두리 웰트!
    const soleGeo = new THREE.CylinderGeometry(0.090, 0.093, 0.026, 28, 1, false);
    const soleWeltGeo = new THREE.TorusGeometry(0.086, 0.010, 10, 28);
    soleWeltGeo.rotateX(Math.PI / 2);

    const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
    shadowGeo.rotateX(-Math.PI / 2);
    const softShadowTex = (window.Game && typeof window.Game.createBakedTexture === 'function')
      ? window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.48);
          g.addColorStop(0.0, 'rgba(14, 42, 68, 0.28)');
          g.addColorStop(0.48, 'rgba(18, 52, 82, 0.14)');
          g.addColorStop(1.0, 'rgba(18, 52, 82, 0.0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        })
      : null;

    const earOuterGeo = new THREE.SphereGeometry(0.096, 24, 18);
    _weldAndSmoothSphereNormals(earOuterGeo, 1);
    const earBlushGeo = new THREE.SphereGeometry(0.048, 16, 12);
    const hipGeo = new THREE.SphereGeometry(0.285, 32, 22);
    _weldAndSmoothSphereNormals(hipGeo, 1);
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
      head: this._createMochiHeadGeometry(72, 54),
      headLod1: this._createMochiHeadGeometry(36, 26),
      headLod2: this._createMochiHeadGeometry(18, 14),
      torso: this._createChibiTorsoGeometry(56, 42),
      torsoLod1: this._createChibiTorsoGeometry(26, 20),
      torsoLod2: this._createChibiTorsoGeometry(14, 10),
      earOuter: earOuterGeo,
      earBlush: earBlushGeo,
      earsOuterPair,
      earsBlushPair,
      neck: new THREE.CylinderGeometry(0.09, 0.11, 0.09, 20),
      hip: hipGeo,
      upperArm: upperArmGeo,
      sleeve: sleeveGeo,
      cuff: new THREE.TorusGeometry(0.088, 0.012, 12, 24),
      forearm: forearmGeo,
      hand: handGeo,
      thigh: thighGeo,
      shin: shinGeo,
      foot: footGeo,
      sole: soleGeo,
      soleWelt: soleWeltGeo,
      soleSimple,
      soleCombined,
      shadow: shadowGeo,
      clamBottom: new THREE.SphereGeometry(0.2, 22, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      clamTop: new THREE.SphereGeometry(0.2, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      clamPearl: new THREE.SphereGeometry(0.065, 16, 14),
      shadowMat: new THREE.MeshBasicMaterial({
        map: softShadowTex,
        color: softShadowTex ? 0xffffff : 0x0b2538,
        transparent: true,
        opacity: softShadowTex ? 0.92 : 0.20,
        depthWrite: false
      })
    };
    return _sharedCharGeos;
  }

  // 물멍 집중·수면 시계: 해달처럼 배 위에 안는 진주조개 방석
  _buildOtterClamProp() {
    const THREE = window.THREE;
    const geos = this._ensureSharedGeos();
    if (!geos.clamTpl) {
      const tmp = new THREE.Group();
      const shellMat = _getSharedSoftMat('#ffc8dd', 0.72, 0.035);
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
      return _getSharedSoftMat(colorHex, 0.72, 0.035);
    }
    if (
      Object.keys(extra).every(k => k === 'roughness' || k === 'metalness' || k === 'emissiveIntensity' || k === 'side') &&
      (!extra.metalness || extra.metalness === 0)
    ) {
      return _getSharedSoftMat(
        colorHex,
        extra.roughness !== undefined ? extra.roughness : 0.72,
        extra.emissiveIntensity !== undefined ? extra.emissiveIntensity : 0.035,
        extra.side || null
      );
    }
    const THREE = window.THREE;
    const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.74) : colorHex;
    const col = new THREE.Color(softHex);
    const rVal = extra.roughness !== undefined ? extra.roughness : 0.72;
    const isGlossy = rVal <= 0.62;
    const customMat = new THREE.MeshStandardMaterial(Object.assign({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.04,
      roughness: rVal,
      metalness: 0.0
    }, extra));
    return window.Game.applyCharacterFigureShader(customMat, {
      rimColor: '#f3fbff',
      rimStrength: isGlossy ? 0.26 : 0.22,
      shadowLift: 0.46,
      clearcoat: isGlossy ? 0.20 : 0.05,
      fabricGrain: isGlossy ? 0.0 : 0.013
    });
  }

  // 반짝임(스페큘러) 없이 보송보송하고 부드러운 무광 말랑 모찌 머리카락 재질
  _makeClayHairMaterial(colorHex) {
    return _getSharedClayHairMat(colorHex);
  }

  // 맨 처음 만들었던 사람형 모찌 얼굴 원형 + 아기형 단턱(하안부 축소)·통통 아랫볼 황금 비율 조형 + 무이음새 도자기 법선 용접
  _createMochiHeadGeometry(segW = 72, segH = 54) {
    const THREE = window.THREE;
    const geo = new THREE.SphereGeometry(0.45, segW, segH);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const t = y / 0.45; // -1(턱) ~ +1(정수리): 정수리·앞머리 핏은 그대로 유지하고 아래 턱선만 동글동글 짧게 감싸 올림
      const frontMask = x > 0 ? Math.min(1.0, x / 0.32) : 0.0;
      const eyeContour = Math.exp(-Math.pow((t - 0.04) / 0.16, 2)) * 0.010 * frontMask;
      const cheekPuff = Math.exp(-Math.pow((t + 0.22) / 0.36, 2)) * 0.116;
      const chinRound = t < -0.55 ? Math.exp(-Math.pow((t + 0.85) / 0.22, 2)) * 0.014 : 0.0;
      const chinTuck = t < 0 ? (1.0 - Math.pow(-t, 1.38) * 0.145 + chinRound) : 1.0;
      x *= (1.022 + cheekPuff * 0.54 - eyeContour);
      z *= (1.06 + cheekPuff * 0.90);
      y *= 0.935 * chinTuck;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    _weldAndSmoothSphereNormals(geo, 1);
    return geo;
  }

  // 맨 처음 사람형 얼굴 감성을 그대로 복원한 1024x512 고해상도 말랑 모찌 얼굴 텍스처
  _paintFace(ctx, w, h, expression) {
    const skin = this.getSkinPreset();
    const hair = this.getHairColorPreset();
    const legacyEyeMap = { boba: 'bean', gentle: 'smile', heart: 'jewel', emerald: 'cool', wink: 'dreamy', cat: 'smile' };
    const rawEye = this.config.eyeStyle || 'jewel';
    const eyeStyle = legacyEyeMap[rawEye] || rawEye;
    const skinHex = window.Game.softenHex ? window.Game.softenHex(skin.hex, 0.90) : skin.hex;

    const hexToRgba = (hex, a) => {
      const c = (hex && hex.length === 7) ? hex : '#ff8da1';
      return `rgba(${parseInt(c.slice(1, 3), 16)}, ${parseInt(c.slice(3, 5), 16)}, ${parseInt(c.slice(5, 7), 16)}, ${a})`;
    };

    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.586; // 단턱(짧은 하안부)에 맞춰 눈·코·입이 오밀조밀 모이는 아기 얼굴 황금 비율

    // 0) 스튜디오 에어브러시 소프트 피부 광채 & 콧잔등·양볼 촉촉 젤리 하이라이트 & 앞머리·턱선 복숭아빛 입체 음영
    const faceGlow = ctx.createRadialGradient(cx, cy - 6, 12, cx, cy + 4, 215);
    faceGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.25)');
    faceGlow.addColorStop(0.62, 'rgba(255, 250, 248, 0.08)');
    faceGlow.addColorStop(1.0, hexToRgba(skin.blush, 0.09));
    ctx.fillStyle = faceGlow;
    ctx.fillRect(0, 0, w, h);

    // 콧잔등 소프트 세로 하이라이트
    const noseBridgeGlow = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy - 2, 16);
    noseBridgeGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.34)');
    noseBridgeGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = noseBridgeGlow;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 9, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    const foreheadShade = ctx.createLinearGradient(0, h * 0.24, 0, cy - 36);
    foreheadShade.addColorStop(0.0, hexToRgba(skin.blush, 0.17));
    foreheadShade.addColorStop(1.0, hexToRgba(skin.blush, 0.0));
    ctx.fillStyle = foreheadShade;
    ctx.fillRect(0, 0, w, cy - 34);

    // 1) 부드럽고 사랑스러운 복숭아빛 수채화 볼터치 + 말랑 젤리 윤기 하이라이트 (물방울 스티커 없음)
    [-90, 90].forEach((offsetX, sideIdx) => {
      const bx = cx + offsetX;
      const by = cy + 20;
      const grad = ctx.createRadialGradient(bx, by, 4, bx, by, 47);
      grad.addColorStop(0, hexToRgba(skin.blush, 0.72));
      grad.addColorStop(0.55, hexToRgba(skin.blush, 0.30));
      grad.addColorStop(1, hexToRgba(skin.blush, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, 46, 0, Math.PI * 2);
      ctx.fill();

      const dir = sideIdx === 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.beginPath();
      ctx.ellipse(bx - dir * 5, by - 6.5, 6.8, 3.6, dir * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.arc(bx + dir * 4.5, by - 3.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (eyeStyle === 'bean') {
        ctx.fillStyle = 'rgba(165, 95, 75, 0.40)';
        [[-10, 3], [0, -2], [10, 4]].forEach(([fx, fy]) => {
          ctx.beginPath();
          ctx.arc(bx + fx, by + fy, 2.7, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    });

    // 2) 머리색과 자연스럽게 어우러지는 동글동글 순한 눈썹
    ctx.strokeStyle = hexToRgba(hair.hex, 0.88);
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    [-56, 56].forEach((offsetX) => {
      const dir = offsetX < 0 ? -1 : 1;
      ctx.beginPath();
      if (expression === 'teary') {
        // 뭉클하고 애틋한 팔(八)자 눈썹
        ctx.moveTo(cx + offsetX - dir * 13, cy - 39);
        ctx.quadraticCurveTo(cx + offsetX, cy - 37, cx + offsetX + dir * 14, cy - 30);
      } else {
        ctx.arc(cx + offsetX, cy - 26, 16.5, 1.22 * Math.PI, 1.78 * Math.PI);
      }
      ctx.stroke();
    });

    // 3) 눈매 스타일별 그리기 (프리즘 홍채 12가닥 광선 & 은은한 아이홀 쌍꺼풀 음영 & 수정체 링 하이라이트)
    [-56, 56].forEach((offsetX) => {
      const ex = cx + offsetX;
      const ey = cy - 2;

      // 눈두덩이 위쪽 은은한 살구빛 아이홀 음영
      const lidGlow = ctx.createRadialGradient(ex, ey - 10, 4, ex, ey - 8, 28);
      lidGlow.addColorStop(0.0, hexToRgba(skin.blush, 0.22));
      lidGlow.addColorStop(1.0, hexToRgba(skin.blush, 0.0));
      ctx.fillStyle = lidGlow;
      ctx.beginPath();
      ctx.ellipse(ex, ey - 9, 26, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      if (expression === 'blink') {
        ctx.strokeStyle = hexToRgba(skin.blush, 0.45);
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey - 7, 19.0, 0.20 * Math.PI, 0.80 * Math.PI);
        ctx.stroke();

        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 7.2;
        ctx.beginPath();
        ctx.arc(ex, ey - 2, 18.5, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
        return;
      }

      if (expression === 'joy') {
        ctx.strokeStyle = hexToRgba(skin.blush, 0.42);
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 3, 20.0, 1.18 * Math.PI, 1.82 * Math.PI);
        ctx.stroke();

        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 8.0;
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

        ctx.fillStyle = '#30242e';
        ctx.fillRect(ex - 24, ey - 8, 48, 34);

        const dGrad = ctx.createLinearGradient(ex, ey - 2, ex, ey + 22);
        dGrad.addColorStop(0.0, '#48bfe3');
        dGrad.addColorStop(1.0, '#80ffdb');
        ctx.fillStyle = dGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 11, 15.2, 11.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 프리즘 홍채 결 (12가닥 소프트 광선)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.4;
        for (let r = 0; r < 12; r++) {
          const ang = (r / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(ex + Math.cos(ang) * 5, ey + 8 + Math.sin(ang) * 4);
          ctx.lineTo(ex + Math.cos(ang) * 14, ey + 8 + Math.sin(ang) * 10);
          ctx.stroke();
        }

        ctx.fillStyle = '#231926';
        ctx.beginPath();
        ctx.arc(ex, ey + 6, 6.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 6, ey + 2, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 5.5, ey + 9.5, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = skinHex;
        ctx.fillRect(ex - 25, ey - 25, 50, 20);
        ctx.restore();

        // 쌍꺼풀 아이홀 라인
        ctx.strokeStyle = 'rgba(120, 72, 68, 0.34)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 18.5, ey - 10);
        ctx.quadraticCurveTo(ex, ey - 14, ex + 18.5, ey - 10);
        ctx.stroke();

        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 6.8;
        ctx.beginPath();
        ctx.moveTo(ex - 20.5, ey - 4);
        ctx.quadraticCurveTo(ex, ey - 8, ex + 20.5, ey - 4);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'bean') {
        // 은은한 아이홀 쌍꺼풀 라인
        ctx.strokeStyle = 'rgba(120, 72, 68, 0.32)';
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey - 3, 17.5, 1.20 * Math.PI, 1.80 * Math.PI);
        ctx.stroke();

        ctx.fillStyle = '#2b1e1a';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 16.0, 20.0, 0, 0, Math.PI * 2);
        ctx.fill();

        // 콩알눈 하단 따뜻한 에스프레소 반사광
        ctx.fillStyle = 'rgba(138, 90, 68, 0.42)';
        ctx.beginPath();
        ctx.ellipse(ex, ey + 8.5, 10.5, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 5.2, ey - 6.5, 6.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 5.2, ey + 6.8, 3.0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      const rx = eyeStyle === 'cool' ? 20.5 : 21.5;
      const ry = eyeStyle === 'cool' ? 21.5 : 25.0;

      // 윗속눈썹 위 부드러운 쌍꺼풀 아이홀 음영선
      ctx.strokeStyle = 'rgba(118, 68, 66, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey - 3.5, rx + 1.2, 1.18 * Math.PI, 1.82 * Math.PI);
      ctx.stroke();

      ctx.fillStyle = '#2b212a';
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(ex, ey - 9, ex, ey + 22);
      if (eyeStyle === 'smile') {
        irisGrad.addColorStop(0, '#38221a');
        irisGrad.addColorStop(0.55, '#7f4f38');
        irisGrad.addColorStop(1, '#deb08a');
      } else if (eyeStyle === 'cool') {
        irisGrad.addColorStop(0, '#232c3b');
        irisGrad.addColorStop(0.55, '#436894');
        irisGrad.addColorStop(1, '#8ecae6');
      } else if (eyeStyle === 'starry') {
        irisGrad.addColorStop(0, '#382847');
        irisGrad.addColorStop(0.55, '#6858d6');
        irisGrad.addColorStop(1, '#80ffdb');
      } else {
        irisGrad.addColorStop(0, '#36293e');
        irisGrad.addColorStop(0.55, '#4568e8');
        irisGrad.addColorStop(1, '#72efdd');
      }

      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 3, rx * 0.80, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      // 방사형 프리즘 홍채 결 (12가닥 소프트 광선) & 동공 둘레 영롱한 링 하이라이트
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 12; r++) {
        const ang = (r / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(ang) * (rx * 0.36), ey + 1.5 + Math.sin(ang) * (ry * 0.36));
        ctx.lineTo(ex + Math.cos(ang) * (rx * 0.72), ey + 2.5 + Math.sin(ang) * (ry * 0.70));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1, rx * 0.46, ry * 0.47, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 홍채 하단 영롱한 반달 보석 반사광 (유리구슬 투명감)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.54)';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 4.5, rx * 0.58, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.restore();

      // 윗속눈썹 아래 부드러운 소프트 음영
      const lashShade = ctx.createLinearGradient(ex, ey - ry, ex, ey + 2);
      lashShade.addColorStop(0.0, 'rgba(28, 18, 32, 0.42)');
      lashShade.addColorStop(1.0, 'rgba(28, 18, 32, 0.0)');
      ctx.fillStyle = lashShade;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1, rx * 0.80, ry * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#211824';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1, rx * 0.42, ry * 0.43, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex - 6.8, ey - 7.8, 8.4, 7.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 6.8, ey + 7.8, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
      ctx.beginPath();
      ctx.arc(ex - 11.2, ey + 2.5, 2.3, 0, Math.PI * 2);
      ctx.fill();

      if (eyeStyle === 'starry') {
        ctx.fillStyle = '#fff9b0';
        ctx.beginPath();
        ctx.moveTo(ex + 5, ey - 10);
        ctx.lineTo(ex + 6.8, ey - 4.8);
        ctx.lineTo(ex + 12, ey - 3);
        ctx.lineTo(ex + 6.8, ey - 1.2);
        ctx.lineTo(ex + 5, ey + 4);
        ctx.lineTo(ex + 3.2, ey - 1.2);
        ctx.lineTo(ex - 2, ey - 3);
        ctx.lineTo(ex + 3.2, ey - 4.8);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = '#2b212a';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 2, rx + 0.5, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();

      if (expression === 'teary') {
        // 눈가에 그렁그렁 맺힌 영롱한 눈물방울과 촉촉한 하이라이트
        const dir = offsetX < 0 ? -1 : 1;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(ex + dir * 4.5, ey - 2.0, 3.6, 0, Math.PI * 2);
        ctx.fill();

        const tx = ex + dir * (rx * 0.72);
        const ty = ey + ry * 0.74;
        const tearGrad = ctx.createRadialGradient(tx - 2, ty - 2, 1, tx, ty, 11);
        tearGrad.addColorStop(0, 'rgba(224, 251, 255, 0.96)');
        tearGrad.addColorStop(0.55, 'rgba(114, 239, 221, 0.88)');
        tearGrad.addColorStop(1, 'rgba(72, 191, 227, 0.72)');
        ctx.fillStyle = tearGrad;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 9);
        ctx.quadraticCurveTo(tx + dir * 8.5, ty + 2, tx + dir * 2.5, ty + 9.5);
        ctx.quadraticCurveTo(tx - dir * 6.0, ty + 9.5, tx, ty - 9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.beginPath();
        ctx.arc(tx + dir * 1.5, ty + 2.2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 4) 앙증맞은 아기 코 (입체 돌출 그림자 없이 살구빛 작은 윤기 방울)
    ctx.fillStyle = hexToRgba(skin.blush, 0.64);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8.4, 4.8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.arc(cx - 1.3, cy + 7.3, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 5) 단턱 비율에 맞춰 코와 가깝고 촉촉한 살구코랄 립 틴트 그라데이션이 감도는 아기 입 모양
    const lipGlow = ctx.createRadialGradient(cx, cy + 20.5, 1, cx, cy + 20.5, 16);
    lipGlow.addColorStop(0.0, hexToRgba(skin.blush, 0.44));
    lipGlow.addColorStop(0.6, hexToRgba(skin.blush, 0.16));
    lipGlow.addColorStop(1.0, hexToRgba(skin.blush, 0.0));
    ctx.fillStyle = lipGlow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20.5, 16, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#6d3b3b';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    if (expression === 'happy' || expression === 'joy') {
      const mGrad = ctx.createLinearGradient(cx, cy + 16, cx, cy + 30);
      mGrad.addColorStop(0.0, '#ff6b8b');
      mGrad.addColorStop(1.0, '#ff8fab');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(cx, cy + 17.5, 12.6, 0.04 * Math.PI, 0.96 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffadc2';
      ctx.beginPath();
      ctx.arc(cx, cy + 24.2, 6.4, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 26.8, 3.4, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'teary') {
      // 울컥하면서도 애틋하게 미소 짓는 물결 입매
      ctx.beginPath();
      ctx.moveTo(cx - 9.5, cy + 20.5);
      ctx.quadraticCurveTo(cx - 3.5, cy + 17.2, cx, cy + 19.5);
      ctx.quadraticCurveTo(cx + 3.5, cy + 21.8, cx + 9.5, cy + 18.8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy + 14.2, 9.4, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 24.8, 3.6, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 어깨에서 허리·배로 이어지는 유려한 S라인 곡률 & 무이음새 도자기 법선 용접이 적용된 2등신 물방울 모찌 몸통
  _createChibiTorsoGeometry(segW = 56, segH = 42) {
    const THREE = window.THREE;
    const geo = new THREE.SphereGeometry(0.34, segW, segH);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const t = y / 0.34;
      const waistScale = 1.0 - 0.22 * t + 0.064 * Math.cos(t * Math.PI * 0.82);
      // torsoMesh는 rotation.y = -Math.PI/2 로 배치되므로 로컬 +x가 정면(가슴·배), -x가 등·허리
      const frontBelly = x > 0 ? Math.exp(-Math.pow((t + 0.18) / 0.42, 2)) * 0.016 : 0;
      const backLumbar = x < 0 ? Math.exp(-Math.pow((t - 0.08) / 0.38, 2)) * 0.010 : 0;
      x = x * (waistScale * 0.96) + frontBelly + backLumbar;
      z *= waistScale * 1.01;
      y *= 1.06;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    _weldAndSmoothSphereNormals(geo, 1);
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
      footMesh.scale.set(0.96, 0.62, 1.18);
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

  applyConfig(newConfig) {
    Object.assign(this.config, newConfig);
    if (this.config.headgear === 'bubblecrown' || this.config.headgear === 'droplet') {
      this.config.headgear = 'none';
    }
    const legacyEyeMap = { boba: 'bean', gentle: 'smile', heart: 'jewel', emerald: 'cool', wink: 'dreamy', cat: 'smile' };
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
    const key = `v280_mochi|${skin}|${hair}|${eye}|${expr}`;
    let tex = _sharedFaceTexCache.get(key);
    if (!tex) {
      tex = window.Game.createBakedTexture(1024, 512, (ctx, w, h) => this._paintFace(ctx, w, h, expr), { anisotropy: 8 });
      _sharedFaceTexCache.set(key, tex);
    }
    let mat = _sharedFaceMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.068,
        roughness: 0.68,
        metalness: 0.0
      });
      window.Game.applyCharacterFigureShader(mat, {
        rimColor: '#fff5f7',
        rimStrength: 0.24,
        shadowLift: 0.52,
        subsurface: 0.15,
        clearcoat: 0.04
      });
      _sharedFaceMatCache.set(key, mat);
    }
    this.faceTextures[expr] = tex;
    this.faceMaterials[expr] = mat;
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
    this.faceTextures = { normal: null, blink: null, happy: null, joy: null, teary: null };
    this.faceMaterials = { normal: null, blink: null, happy: null, joy: null, teary: null };
    this._ensureFaceExpression('normal');
    if (this.expression && this.expression !== 'normal') {
      this._ensureFaceExpression(this.expression);
    }
    this._syncExpressionTexture();
  }

  // 정수리·앞머리·관자놀이·뒤통수가 한 덩어리로 매끈하게 이어지고 360도 입체 다발 볼륨 결을 가진 완전 폐곡면 클레이 모찌 헤어 캡
  _createClayHairShellGeometry(style, isFullHat, nU = 128, nV = 38) {
    const THREE = window.THREE;
    const positions = [];
    const uvs = [];
    const indices = [];

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // 방위각 az (-PI..+PI, 0 = 정면 +Z, ±PI/2 = 양옆 귀 ±X, ±PI = 뒤통수 -Z)에 따른 자연스러운 헤어라인 각도
    const evalRimAndFlute = (az) => {
      const a = Math.abs(az);

      // 1) 기본 앞머리 -> 관자놀이 구렛나루 -> 귀 위 -> 뒷목으로 이어지는 360도 연속 곡선 (별도 삐죽 가닥 없이 일체형 애교 구렛나루!)
      const frontBase = 1.33; // 눈썹 바로 위 사랑스러운 황금 비율 앞머리 라인
      const templeDrop = smoothstep(0.58, 1.15, a) * 0.18;
      const sideburnLen = (style === 'twintail' || style === 'mermaid' || style === 'bob') ? 0.15 : 0.10;
      const sideburnDip = Math.exp(-Math.pow((a - 1.16) / 0.11, 2)) * sideburnLen;
      const earArch = Math.exp(-Math.pow((a - 1.52) / 0.19, 2)) * 0.15; // 귀여운 아기 귀 위로 동그랗게 아치 오픈
      const backSweep = smoothstep(1.64, 2.75, a) * 0.65; // 귀 뒤부터 뒷목까지 포근하게 감쌈

      let thetaRim = frontBase + templeDrop + sideburnDip - earArch + backSweep;
      // 옆머리·뒷머리(a >= 0.80)까지 이어지는 360도 입체 머리카락 다발 볼륨 결
      const backSideFlute = (Math.cos(az * 10.0) * 0.0045 + Math.sin(az * 5.0) * 0.003) * smoothstep(0.55, 1.05, a);
      let flute = backSideFlute;

      // 2) 스타일별 앞머리 디테일 (깨진 톱니 없이 매끄러운 고밀도 클레이 곡선 결!)
      if (a < 0.80) {
        const frontMask = 1 - smoothstep(0.56, 0.80, a);
        if (style === 'leafcut') {
          // 가운데가 부드러운 곡선으로 열리는 남녀공용 리프 가르마
          const centerPart = Math.exp(-Math.pow(az / 0.24, 2)) * 0.22;
          const sideSwoop = Math.exp(-Math.pow((a - 0.44) / 0.20, 2)) * 0.06;
          thetaRim += (-centerPart + sideSwoop) * frontMask;
          flute += Math.sin(a * 5.5) * 0.0055 * frontMask;
        } else if (style === 'surfcut') {
          // 한쪽 이마를 자연스럽게 열어준 시스루 가일컷
          const sidePart = Math.exp(-Math.pow((az + 0.22) / 0.24, 2)) * 0.20;
          const sweepDown = Math.exp(-Math.pow((az - 0.26) / 0.26, 2)) * 0.04;
          thetaRim += (-sidePart + sweepDown) * frontMask;
          flute += Math.cos((az - 0.15) * 5.5) * 0.0055 * frontMask;
        } else if (style === 'boycut') {
          // 담백하고 깔끔한 비대칭 소년·소녀 공용 라운드 앞머리 + 부드러운 트임
          const tilt = az * 0.045;
          const slit1 = Math.exp(-Math.pow((az + 0.20) / 0.075, 2)) * 0.095;
          const slit2 = Math.exp(-Math.pow((az - 0.24) / 0.070, 2)) * 0.075;
          thetaRim += (tilt - slit1 - slit2 - 0.02) * frontMask;
          flute += (0.0055 - (slit1 + slit2) * 0.025) * frontMask;
        } else if (style === 'fluffy') {
          // 구름 뽀글파마: 포근한 몽글 스캘럽 물결 라인
          const wave = Math.cos(az * 8.0) * 0.032;
          thetaRim += (wave - 0.02) * frontMask;
          flute += (0.007 + Math.cos(az * 8.0) * 0.0055) * frontMask;
        } else {
          // 시그니처 클레이 풀뱅 앞머리: 매끈한 일체형 돔에 부드러운 앞머리 트임 2곳!
          const slitL = Math.exp(-Math.pow((az + 0.23) / 0.078, 2)) * 0.115;
          const slitR = Math.exp(-Math.pow((az - 0.22) / 0.074, 2)) * 0.095;
          thetaRim += (-slitL - slitR) * frontMask;
          flute += (0.0065 - (slitL + slitR) * 0.028 + Math.cos(az * 9.0) * 0.0025) * frontMask;
        }
      }

      return { thetaRim, flute };
    };

    const rOut = 0.484;
    const rIn = 0.426;
    const sy = 0.96;
    const baseCy = 0.026;
    const cz = -0.012;

    for (let iv = 0; iv <= nV; iv++) {
      const v = iv / nV;
      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const az = (u - 0.5) * Math.PI * 2;
        const { thetaRim, flute } = evalRimAndFlute(az);

        let theta, rad;
        if (v <= 0.74) {
          // 바깥 클레이 헤어 표면 (정수리 극점 -> 헤어라인 직전)
          const s = v / 0.74;
          theta = s * thetaRim;
          const lockProfile = Math.sin(s * Math.PI) * smoothstep(0.16, 0.52, s);
          rad = rOut + flute * lockProfile;
        } else if (v <= 0.90) {
          // 도톰하고 동글동글하게 말아 들어가는 입체 클레이 테두리 (종이 단면 느낌 완전 제거!)
          const ur = (v - 0.74) / 0.16;
          const ang = ur * Math.PI;
          rad = 0.5 * (rOut + rIn) + 0.5 * (rOut - rIn) * Math.cos(ang);
          theta = thetaRim + 0.048 * Math.sin(ang);
        } else {
          // 두상 내부로 감싸 닫히는 안쪽 캡
          const ui = (v - 0.90) / 0.10;
          rad = rIn * (1 - ui * 0.85);
          theta = thetaRim * (1 - ui);
        }

        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rawY = cosT * rad;
        const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
        const headCheek = Math.exp(-Math.pow((tHead + 0.26) / 0.38, 2)) * 0.072;

        // 모자 착용 시에도 앞머리·이마는 원래 볼륨을 100% 유지하고 정수리 극점만 두상(0.45) 위로 살짝 낮춰 대머리 현상 원천 차단!
        const crownCompress = isFullHat ? (1 - smoothstep(0.32, 0.88, theta)) * 0.022 : 0;
        const px = Math.sin(az) * sinT * rad * (1.035 + headCheek * 0.42);
        const py = rawY * sy + baseCy - crownCompress;
        const pz = Math.cos(az) * sinT * rad * (1.065 + headCheek * 0.72) + cz;
        positions.push(px, py, pz);
        uvs.push(u, 1.0 - v);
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
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    if (typeof geo.setIndex === 'function') {
      geo.setIndex(indices);
    }
    geo.computeVertexNormals();

    // 정수리 극점(iv=0) 및 심(iu=0, iu=nU) 법선을 매끄럽게 정렬해 실금 음영 원천 차단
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

  _getCachedHairShellGeometry(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v280|${style}|${isFullHat ? 1 : 0}|${band}`;
    let geo = _sharedHairShellGeoCache.get(key);
    if (!geo) {
      const nU = band === 0 ? 160 : (band === 1 ? 64 : 28);
      const nV = band === 0 ? 48 : (band === 1 ? 22 : 12);
      geo = this._createClayHairShellGeometry(style, isFullHat, nU, nV);
      _sharedHairShellGeoCache.set(key, geo);
    }
    return geo;
  }

  // 일자 알약 모양 대신 윗부분은 포동포동하고 끝으로 갈수록 부드러운 C컬·물방울 곡선으로 말리는 피규어 헤어 파츠 조형
  _createTaperedHairLockGeometry(radius, length, curlZ = 0.035, segU = 28, segV = 22) {
    const THREE = window.THREE;
    const halfH = length * 0.5 + radius;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = halfH * (1 - 2 * v);
      let prof;
      if (v < 0.22) {
        prof = Math.sin((v / 0.22) * Math.PI * 0.5);
      } else if (v <= 0.66) {
        prof = 1.0 + 0.09 * Math.sin(((v - 0.22) / 0.44) * Math.PI);
      } else {
        prof = Math.cos(((v - 0.66) / 0.34) * Math.PI * 0.5);
      }
      const rCur = Math.max(0.0012, radius * prof);
      const zCurl = Math.pow(Math.max(0, (v - 0.40) / 0.60), 1.85) * curlZ;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const az = u * Math.PI * 2;
        const flute = 1.0 + (0.036 * Math.cos(az * 5.0) + 0.014 * Math.sin(az * 10.0)) * Math.sin(v * Math.PI);
        positions.push(
          Math.sin(az) * rCur * flute,
          y,
          Math.cos(az) * rCur * flute + zCurl
        );
        uvs.push(u, 1.0 - v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    _weldAndSmoothSphereNormals(geo, 1);
    return geo;
  }

  _ensureHairPartGeos() {
    const geos = this._ensureSharedGeos();
    if (!geos.hairParts) {
      const THREE = window.THREE;
      geos.hairParts = {
        bobSide: this._createTaperedHairLockGeometry(0.148, 0.22, 0.042),
        bobBack: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.205, 26, 20), 1),
        bobCenter: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.215, 26, 20), 1),
        twinBun: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.205, 26, 22), 1),
        twinTie: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.060, 18, 16), 1),
        twinPearl: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.048, 18, 16), 1),
        puff: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(1.0, 22, 18), 1),
        ponyBand: new THREE.TorusGeometry(0.112, 0.044, 16, 28),
        ponyTail: this._createTaperedHairLockGeometry(0.158, 0.28, -0.055),
        nape: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.36, 24, 20), 1),
        wolfSide: this._createTaperedHairLockGeometry(0.106, 0.24, 0.048),
        wolfBack: this._createTaperedHairLockGeometry(0.126, 0.26, -0.048),
        medSide: this._createTaperedHairLockGeometry(0.128, 0.28, 0.045),
        medBack: this._createTaperedHairLockGeometry(0.150, 0.30, 0.038),
        dangoBun: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.172, 26, 22), 1),
        dangoTie: new THREE.TorusGeometry(0.098, 0.032, 14, 26),
        dangoBack: this._createTaperedHairLockGeometry(0.125, 0.24, 0.036),
        appleTuft: this._createTaperedHairLockGeometry(0.078, 0.10, -0.025),
        appleBead: _weldAndSmoothSphereNormals(new THREE.SphereGeometry(0.046, 18, 16), 1),
        appleSide: this._createTaperedHairLockGeometry(0.120, 0.19, 0.038),
        mermSide: this._createTaperedHairLockGeometry(0.134, 0.42, 0.055),
        mermBack: this._createTaperedHairLockGeometry(0.166, 0.48, -0.052)
      };
    }
    return geos.hairParts;
  }

  _getCachedHairTemplate(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v280|${style}|${isFullHat ? 1 : 0}|${band}`;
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

    if (style === 'bob') {
      [-1, 1].forEach((dir) => {
        const sideBob = new THREE.Mesh(hp.bobSide, hairSentinel);
        sideBob.position.set(dir * 0.39, -0.14, -0.11);
        sideBob.rotation.z = -dir * 0.14;
        sideBob.rotation.x = 0.08;
        tmpGroup.add(sideBob);

        const backCurl = new THREE.Mesh(hp.bobBack, hairSentinel);
        backCurl.position.set(dir * 0.24, -0.20, -0.27);
        backCurl.scale.set(1.22, 0.88, 1.04);
        tmpGroup.add(backCurl);
      });
      const centerBob = new THREE.Mesh(hp.bobCenter, hairSentinel);
      centerBob.position.set(0, -0.21, -0.31);
      centerBob.scale.set(1.28, 0.86, 1.0);
      tmpGroup.add(centerBob);

    } else if (style === 'twintail') {
      const tieMat = this._makeSoftMaterial('#ff8fab', { roughness: 0.28 });
      const pearlMat = this._makeSoftMaterial('#fffdf7', { roughness: 0.18 });
      const bunY = isFullHat ? 0.02 : 0.30;
      [-1, 1].forEach((dir) => {
        const bun = new THREE.Mesh(hp.twinBun, hairSentinel);
        bun.position.set(dir * 0.46, bunY, -0.08);
        tmpGroup.add(bun);

        const b1 = new THREE.Mesh(hp.twinTie, tieMat);
        b1.position.set(dir * 0.36, bunY - 0.06, 0.05);
        const b2 = new THREE.Mesh(hp.twinPearl, pearlMat);
        b2.position.set(dir * 0.39, bunY + 0.02, 0.06);
        tmpGroup.add(b1, b2);
      });

    } else if (style === 'fluffy') {
      const puffs = [
        [-0.41, 0.12, -0.04, 0.175], [0.41, 0.12, -0.04, 0.175],
        [-0.42, -0.12, -0.09, 0.170], [0.42, -0.12, -0.09, 0.170],
        [-0.30, 0.30, -0.14, 0.185], [0.30, 0.30, -0.14, 0.185],
        [0, 0.35, -0.22, 0.195],
        [-0.24, -0.17, -0.31, 0.180], [0, -0.19, -0.35, 0.185], [0.24, -0.17, -0.31, 0.180]
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        if (isFullHat && py > 0.16) return;
        const puff = new THREE.Mesh(hp.puff, hairSentinel);
        puff.scale.setScalar(pr);
        puff.position.set(px, py, pz);
        tmpGroup.add(puff);
      });

    } else if (style === 'ponytail') {
      const py = isFullHat ? 0.04 : 0.24;
      const scrunchie = new THREE.Mesh(hp.ponyBand, this._makeSoftMaterial('#ffd166', { roughness: 0.28 }));
      scrunchie.position.set(0, py, -0.44);
      scrunchie.rotation.x = 0.45;
      tmpGroup.add(scrunchie);

      const pony = new THREE.Mesh(hp.ponyTail, hairSentinel);
      pony.position.set(0, py - 0.14, -0.58);
      pony.rotation.x = 0.65;
      tmpGroup.add(pony);

    } else if (style === 'boycut' || style === 'leafcut' || style === 'surfcut') {
      const nape = new THREE.Mesh(hp.nape, hairSentinel);
      nape.position.set(0, -0.10, -0.18);
      nape.scale.set(1.08, 0.72, 0.90);
      tmpGroup.add(nape);

    } else if (style === 'wolfcut') {
      [-1, 1].forEach((dir) => {
        const side = new THREE.Mesh(hp.wolfSide, hairSentinel);
        side.position.set(dir * 0.40, -0.17, -0.12);
        side.rotation.z = -dir * 0.20;
        tmpGroup.add(side);
      });
      [-0.22, 0, 0.22].forEach((bx) => {
        const back = new THREE.Mesh(hp.wolfBack, hairSentinel);
        back.position.set(bx, -0.23, -0.31);
        back.rotation.x = 0.22;
        back.rotation.z = -bx * 0.4;
        tmpGroup.add(back);
      });

    } else if (style === 'mediumlayer') {
      [-1, 1].forEach((dir) => {
        const side = new THREE.Mesh(hp.medSide, hairSentinel);
        side.position.set(dir * 0.40, -0.17, -0.10);
        side.rotation.z = -dir * 0.08;
        tmpGroup.add(side);
      });
      [-0.22, 0, 0.22].forEach((bx) => {
        const back = new THREE.Mesh(hp.medBack, hairSentinel);
        back.position.set(bx, -0.21, -0.29);
        back.rotation.x = 0.12;
        tmpGroup.add(back);
      });

    } else if (style === 'dango') {
      if (!isFullHat) {
        const bun = new THREE.Mesh(hp.dangoBun, hairSentinel);
        bun.position.set(0, 0.47, -0.14);
        const tie = new THREE.Mesh(hp.dangoTie, this._makeSoftMaterial('#5cb8f0', { roughness: 0.28 }));
        tie.position.set(0, 0.37, -0.12);
        tie.rotation.x = Math.PI * 0.46;
        tmpGroup.add(bun, tie);
      }
      [-1, 1].forEach((dir) => {
        const halfBack = new THREE.Mesh(hp.dangoBack, hairSentinel);
        halfBack.position.set(dir * 0.36, -0.16, -0.16);
        halfBack.rotation.z = -dir * 0.08;
        tmpGroup.add(halfBack);
      });

    } else if (style === 'apple') {
      if (!isFullHat) {
        const tuft = new THREE.Mesh(hp.appleTuft, hairSentinel);
        tuft.position.set(0.02, 0.54, 0.02);
        tuft.rotation.z = -0.22;
        const bead = new THREE.Mesh(hp.appleBead, this._makeSoftMaterial('#80ed99', { roughness: 0.24 }));
        bead.position.set(0, 0.45, 0.04);
        tmpGroup.add(tuft, bead);
      }
      [-1, 1].forEach((dir) => {
        const side = new THREE.Mesh(hp.appleSide, hairSentinel);
        side.position.set(dir * 0.39, -0.13, -0.10);
        side.rotation.z = -dir * 0.10;
        tmpGroup.add(side);
      });

    } else if (style === 'mermaid') {
      [-1, 1].forEach((dir) => {
        const sideWave = new THREE.Mesh(hp.mermSide, hairSentinel);
        sideWave.position.set(dir * 0.40, -0.23, -0.09);
        sideWave.rotation.z = -dir * 0.06;
        tmpGroup.add(sideWave);
      });
      [-0.24, 0, 0.24].forEach((bx) => {
        const backWave = new THREE.Mesh(hp.mermBack, hairSentinel);
        backWave.position.set(bx, -0.27, -0.30);
        backWave.rotation.x = 0.14;
        tmpGroup.add(backWave);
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
    tpl = { hairGeo, accents };
    _sharedHairMergedCache.set(key, tpl);
    return tpl;
  }

  // 일체형 매트 클레이 헤어 캡 + 12종 스타일별 몽글몽글 입체 볼륨 (단일 병합 지오메트리 캐시로 500인 드로우콜 극소화!)
  _buildHairStyle() {
    const THREE = window.THREE;
    this._clearGroup(this.hairGroup);

    const style = this.config.hairStyle || 'bob';
    const isFullHat = FULL_CROWN_HATS.includes(this.config.headgear);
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

  _draw3DButton(ctx, x, y, r, baseHex = '#ffffff', rimHex = '#dce4ef', threadHex = '#6c7a89') {
    ctx.save();
    // 1) 드롭 섀도우
    ctx.fillStyle = 'rgba(20, 32, 52, 0.20)';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.22, r * 1.04, 0, Math.PI * 2);
    ctx.fill();
    // 2) 도톰한 외곽 베벨 테두리
    ctx.fillStyle = rimHex;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // 3) 오목한 안쪽 디쉬 그라데이션
    const inGrad = ctx.createLinearGradient(x, y - r * 0.75, x, y + r * 0.75);
    inGrad.addColorStop(0.0, baseHex);
    inGrad.addColorStop(1.0, rimHex);
    ctx.fillStyle = inGrad;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.76, 0, Math.PI * 2);
    ctx.fill();
    // 4) 십자(+) 바느질 실밥 4구멍
    const hr = r * 0.28;
    ctx.fillStyle = 'rgba(30, 40, 55, 0.35)';
    [[-hr, -hr], [hr, -hr], [-hr, hr], [hr, hr]].forEach(([hx, hy]) => {
      ctx.beginPath();
      ctx.arc(x + hx, y + hy, Math.max(1.2, r * 0.11), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = threadHex;
    ctx.lineWidth = Math.max(1.6, r * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - hr, y - hr); ctx.lineTo(x + hr, y + hr);
    ctx.moveTo(x + hr, y - hr); ctx.lineTo(x - hr, y + hr);
    ctx.stroke();
    // 5) 상단 림 스페큘러 광점
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.28, y - r * 0.45, r * 0.28, r * 0.13, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSoftRibbon(ctx, x, y, scale = 1.0, mainHex = '#ff7a85', knotHex = '#ff5c6c') {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // 드롭 섀도우
    ctx.fillStyle = 'rgba(25, 30, 48, 0.18)';
    ctx.beginPath();
    ctx.ellipse(-18, 3, 18, 11, -0.2, 0, Math.PI * 2);
    ctx.ellipse(18, 3, 18, 11, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // 아래로 늘어지는 두 갈래 리본 테일
    ctx.fillStyle = knotHex;
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.moveTo(dir * 3, 4);
      ctx.quadraticCurveTo(dir * 16, 16, dir * 20, 28);
      ctx.lineTo(dir * 11, 25);
      ctx.lineTo(dir * 7, 30);
      ctx.quadraticCurveTo(dir * 4, 16, 0, 6);
      ctx.closePath();
      ctx.fill();
    });
    // 양옆 리본 날개
    ctx.fillStyle = mainHex;
    ctx.beginPath();
    ctx.ellipse(-19, 0, 18, 11, -0.22, 0, Math.PI * 2);
    ctx.ellipse(19, 0, 18, 11, 0.22, 0, Math.PI * 2);
    ctx.fill();
    // 날개 주름 음영 & 상단 하이라이트
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.arc(dir * 19, -2, 10, dir < 0 ? Math.PI * 1.1 : Math.PI * 1.2, dir < 0 ? Math.PI * 1.8 : Math.PI * 1.9);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(40, 20, 30, 0.18)';
    ctx.lineWidth = 2.0;
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.moveTo(dir * 7, 0);
      ctx.lineTo(dir * 16, 1);
      ctx.stroke();
    });
    // 중앙 매듭 볼륨
    ctx.fillStyle = knotHex;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-2, -3.5, 3.5, 2.0, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _applyFabricFinishToOutfitCtx(ctx, w, h) {
    // 1) 정면 가슴·쇄골 라디얼 볼륨 광채 & 양옆 겨드랑이·옆구리 실린더 음영(Side Cylinder AO)
    const chestGlow = ctx.createRadialGradient(w * 0.5, h * 0.36, 12, w * 0.5, h * 0.38, w * 0.28);
    chestGlow.addColorStop(0.0, 'rgba(255, 255, 255, 0.18)');
    chestGlow.addColorStop(0.6, 'rgba(255, 255, 255, 0.05)');
    chestGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = chestGlow;
    ctx.fillRect(0, 0, w, h);

    [w * 0.25, w * 0.75].forEach(sx => {
      const sideAO = ctx.createLinearGradient(sx - 56, 0, sx + 56, 0);
      sideAO.addColorStop(0.0, 'rgba(24, 38, 62, 0.0)');
      sideAO.addColorStop(0.5, 'rgba(24, 38, 62, 0.085)');
      sideAO.addColorStop(1.0, 'rgba(24, 38, 62, 0.0)');
      ctx.fillStyle = sideAO;
      ctx.fillRect(sx - 56, 0, 112, h);
    });

    // 2) 상단 네크라인 부드러운 바인딩 & 하단 밑단 소프트 입체 음영(Cloth AO)
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.22);
    topGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.26)');
    topGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.07)');
    topGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h * 0.22);

    const hemGrad = ctx.createLinearGradient(0, h * 0.74, 0, h);
    hemGrad.addColorStop(0.0, 'rgba(30, 48, 72, 0.0)');
    hemGrad.addColorStop(1.0, 'rgba(30, 48, 72, 0.11)');
    ctx.fillStyle = hemGrad;
    ctx.fillRect(0, h * 0.74, w, h * 0.26);

    // 3) 아랫배 인형 옷 자연스러운 드레이프 주름 곡선 2줄
    ctx.save();
    ctx.lineCap = 'round';
    [h * 0.66, h * 0.74].forEach((fy, idx) => {
      const span = idx === 0 ? 54 : 68;
      ctx.strokeStyle = 'rgba(28, 42, 66, 0.065)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - span, fy);
      ctx.quadraticCurveTo(w * 0.5, fy + 10, w * 0.5 + span, fy);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - span, fy - 2.5);
      ctx.quadraticCurveTo(w * 0.5, fy + 7.5, w * 0.5 + span, fy - 2.5);
      ctx.stroke();
    });
    ctx.restore();

    // 4) 은은한 코튼·니트 마이크로 직조 결
    ctx.fillStyle = 'rgba(255, 255, 255, 0.048)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 1.5);
    }
    ctx.fillStyle = 'rgba(40, 55, 80, 0.026)';
    for (let x = 0; x < w; x += 6) {
      ctx.fillRect(x, 0, 1.2, h);
    }

    // 5) 인형 옷 밑단 & 네크라인 섬세한 더블 스티치(박음질 점선) 디테일
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.21);
    ctx.lineTo(w, h * 0.21);
    ctx.moveTo(0, h * 0.84);
    ctx.lineTo(w, h * 0.84);
    ctx.moveTo(0, h * 0.865);
    ctx.lineTo(w, h * 0.865);
    ctx.stroke();
    ctx.restore();
  }

  _bakeOutfitTexture() {
    const THREE = window.THREE;
    const outfitKey = this.config.outfit || 'marine';
    const cacheKey = `v280|${outfitKey}`;
    let tex = _sharedOutfitTexCache.get(cacheKey);
    if (!tex) {
      tex = window.Game.createBakedTexture(1024, 1024, (ctx, w, h) => {
        ctx.save();
        ctx.scale(w / 512, h / 512);
        this._renderOutfitToCtx(ctx, 512, 512);
        this._applyFabricFinishToOutfitCtx(ctx, 512, 512);
        ctx.restore();
      }, { anisotropy: 8 });
      _sharedOutfitTexCache.set(cacheKey, tex);
    }
    let mat = _sharedTorsoMatCache.get(cacheKey);
    if (!mat) {
      const cottonTex = _getSharedWovenTex('cotton');
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.055,
        roughness: 0.68,
        metalness: 0.0,
        bumpMap: cottonTex || null,
        bumpScale: cottonTex ? 0.004 : 0.0
      });
      window.Game.applyCharacterFigureShader(mat, {
        rimColor: '#f2fbff',
        rimStrength: 0.24,
        shadowLift: 0.48,
        clearcoat: 0.06,
        fabricGrain: 0.012
      });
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
      // 스포츠 지퍼 심 & 입체 썬 엠블럼 배지
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(w * 0.5 - 2, h * 0.18, 4, h * 0.24);
      this._draw3DButton(ctx, w * 0.5, h * 0.62, 26, '#ffe07d', '#f4b942', '#ffffff');
      return true;
    }
    if (id === 'sharkhood') {
      ctx.fillStyle = '#7ec9f7';
      ctx.fillRect(0, 0, w, h);
      const bellyGrad = ctx.createRadialGradient(w * 0.5, h * 0.58, 10, w * 0.5, h * 0.62, 120);
      bellyGrad.addColorStop(0.0, '#ffffff');
      bellyGrad.addColorStop(1.0, '#e6f4fc');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.62, 72, 122, 0, 0, Math.PI * 2);
      ctx.fill();
      // 아기상어 배 주름 라인 & 입체 이빨 지그재그
      ctx.strokeStyle = 'rgba(90, 169, 230, 0.32)';
      ctx.lineWidth = 3;
      [h * 0.56, h * 0.66].forEach(ry => {
        ctx.beginPath();
        ctx.arc(w * 0.5, ry - 40, 68, 0.32 * Math.PI, 0.68 * Math.PI);
        ctx.stroke();
      });
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(30, 65, 100, 0.14)';
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - 60 + i * 24, h * 0.305);
        ctx.lineTo(w * 0.5 - 48 + i * 24, h * 0.372);
        ctx.lineTo(w * 0.5 - 36 + i * 24, h * 0.305);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(w * 0.5 - 60 + i * 24, h * 0.30);
        ctx.lineTo(w * 0.5 - 48 + i * 24, h * 0.365);
        ctx.lineTo(w * 0.5 - 36 + i * 24, h * 0.30);
        ctx.fill();
      }
      return true;
    }
    if (id === 'overalls') {
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(0, 0, w, h);
      // 이너 티셔츠 잔스트라이프
      ctx.fillStyle = 'rgba(92, 184, 240, 0.16)';
      for (let y = 0; y < h * 0.44; y += 16) ctx.fillRect(0, y, w, 6);
      ctx.fillStyle = '#ffdc6b';
      ctx.fillRect(0, h * 0.42, w, h * 0.58);
      ctx.fillRect(w * 0.5 - 70, h * 0.30, 140, h * 0.14);
      // 멜빵 가슴 포켓 & 스티치
      ctx.fillStyle = 'rgba(180, 120, 20, 0.18)';
      ctx.fillRect(w * 0.5 - 31, h * 0.50 + 3, 62, 45);
      ctx.fillStyle = '#f2be42';
      ctx.fillRect(w * 0.5 - 30, h * 0.50, 60, 44);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(w * 0.5 - 26, h * 0.50 + 4, 52, 36);
      ctx.strokeRect(w * 0.5 - 66, h * 0.31, 132, h * 0.48);
      ctx.restore();
      [w * 0.5 - 52, w * 0.5 + 52].forEach(bx => {
        this._draw3DButton(ctx, bx, h * 0.34, 10.5, '#ffffff', '#dbe4f0', '#e09f24');
      });
      return true;
    }
    if (id === 'pearlresort') {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#f7f3ff');
      g.addColorStop(0.5, '#ffe9f3');
      g.addColorStop(1, '#e3f6ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 중앙 라벤더 플리츠 탭 & 진주 단추
      ctx.fillStyle = '#9b8cff';
      ctx.fillRect(w * 0.48, h * 0.2, w * 0.04, h * 0.34);
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.29, 0.82, '#b8abff', '#8b7ae6');
      for (let x = 20; x < w; x += 40) {
        this._draw3DButton(ctx, x, h * 0.58, 8.5, '#fffdf9', '#ebd9f2', '#c8b6e2');
      }
      return true;
    }
    if (id === 'auroradress') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#a0f0ff');
      g.addColorStop(0.45, '#c6b8ff');
      g.addColorStop(1, '#ffc6e8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.80)';
      ctx.lineWidth = 6;
      for (let y = 90; y < h; y += 90) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 40) * 12);
        ctx.stroke();
      }
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.33, 0.90, '#ffe3f5', '#d6b4fc');
      return true;
    }
    if (id === 'frogsuit') {
      ctx.fillStyle = '#6ad47d';
      ctx.fillRect(0, 0, w, h);
      // 동그랗고 크림빛인 귀여운 청개구리 배
      const bellyG = ctx.createRadialGradient(w * 0.5, h * 0.55, 12, w * 0.5, h * 0.58, 125);
      bellyG.addColorStop(0.0, '#f8fff2');
      bellyG.addColorStop(1.0, '#e3f7d4');
      ctx.fillStyle = bellyG;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.58, 76, 125, 0, 0, Math.PI * 2);
      ctx.fill();
      // 멜빵 3D 단추 & 입체 개구리 발바닥 포켓
      [w * 0.5 - 48, w * 0.5 + 48].forEach(bx => {
        this._draw3DButton(ctx, bx, h * 0.34, 11, '#ffe169', '#e5b832', '#4a9e5c');
      });
      ctx.fillStyle = 'rgba(40, 105, 55, 0.18)';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.56 + 3, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#53b868';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.56, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 6, h * 0.56 - 7, 7, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();
      [-18, 0, 18].forEach((ox, idx) => {
        const ty = h * 0.48 - (idx === 1 ? 6 : 0);
        ctx.fillStyle = '#53b868';
        ctx.beginPath();
        ctx.arc(w * 0.5 + ox, ty, 7.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.arc(w * 0.5 + ox - 2, ty - 2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      return true;
    }
    if (id === 'ducksuit') {
      ctx.fillStyle = '#ffe45e';
      ctx.fillRect(0, 0, w, h);
      const bellyG = ctx.createRadialGradient(w * 0.5, h * 0.56, 10, w * 0.5, h * 0.60, 118);
      bellyG.addColorStop(0.0, '#fffdf0');
      bellyG.addColorStop(1.0, '#fff3bf');
      ctx.fillStyle = bellyG;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 72, 115, 0, 0, Math.PI * 2);
      ctx.fill();
      // 귀여운 하얀 물결 스캘럽 카라와 입체 주황 리본
      for (let x = 20; x < w; x += 36) {
        ctx.fillStyle = 'rgba(180, 130, 20, 0.14)';
        ctx.beginPath();
        ctx.arc(x, h * 0.28 + 3, 18.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, h * 0.28, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.35, 0.96, '#ff922b', '#e86f0c');
      return true;
    }
    if (id === 'penguin') {
      ctx.fillStyle = '#344966';
      ctx.fillRect(0, 0, w, h);
      const bellyG = ctx.createRadialGradient(w * 0.5, h * 0.56, 14, w * 0.5, h * 0.60, 130);
      bellyG.addColorStop(0.0, '#ffffff');
      bellyG.addColorStop(1.0, '#e8f1fa');
      ctx.fillStyle = bellyG;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 74, 130, 0, 0, Math.PI * 2);
      ctx.fill();
      // 입체 노란 나비넥타이 & 턱시도 단추 2개
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.33, 0.95, '#ffd166', '#ff9f1c');
      this._draw3DButton(ctx, w * 0.5, h * 0.49, 8.5, '#ffda66', '#e0a82e', '#344966');
      this._draw3DButton(ctx, w * 0.5, h * 0.60, 8.5, '#ffda66', '#e0a82e', '#344966');
      return true;
    }
    if (id === 'bunny') {
      ctx.fillStyle = '#ffc8dd';
      ctx.fillRect(0, 0, w, h);
      const bellyG = ctx.createRadialGradient(w * 0.5, h * 0.55, 12, w * 0.5, h * 0.58, 118);
      bellyG.addColorStop(0.0, '#fffbfc');
      bellyG.addColorStop(1.0, '#ffe8f0');
      ctx.fillStyle = bellyG;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.58, 70, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      // 귀여운 입체 당근 자수 포인트 (그라데이션 + 결 + 하이라이트)
      ctx.fillStyle = 'rgba(180, 70, 90, 0.16)';
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 15, h * 0.48 + 3);
      ctx.lineTo(w * 0.5 + 15, h * 0.48 + 3);
      ctx.lineTo(w * 0.5, h * 0.69 + 3);
      ctx.closePath();
      ctx.fill();
      const cGrad = ctx.createLinearGradient(w * 0.5 - 12, h * 0.48, w * 0.5 + 12, h * 0.68);
      cGrad.addColorStop(0.0, '#ff9f43');
      cGrad.addColorStop(1.0, '#ee6c29');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 15, h * 0.48);
      ctx.lineTo(w * 0.5 + 15, h * 0.48);
      ctx.lineTo(w * 0.5, h * 0.69);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 6, h * 0.53); ctx.lineTo(w * 0.5 + 2, h * 0.53);
      ctx.moveTo(w * 0.5 - 3, h * 0.59); ctx.lineTo(w * 0.5 + 4, h * 0.59);
      ctx.stroke();
      ctx.fillStyle = '#52b788';
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 7, h * 0.45, 9, 5.5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(w * 0.5 + 7, h * 0.45, 9, 5.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }
    if (id === 'sealsuit') {
      ctx.fillStyle = '#f2f7fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 74, 120, 0, 0, Math.PI * 2);
      ctx.fill();
      // 하늘색 물방울 스카프 & 골드 앵커 브로치 단추
      ctx.fillStyle = 'rgba(40, 90, 140, 0.14)';
      ctx.fillRect(0, h * 0.24 + 3, w, 34);
      ctx.fillStyle = '#72ddf7';
      ctx.fillRect(0, h * 0.24, w, 34);
      ctx.fillStyle = '#ffffff';
      for (let x = 24; x < w; x += 44) {
        ctx.beginPath();
        ctx.arc(x, h * 0.24 + 17, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      this._draw3DButton(ctx, w * 0.5, h * 0.24 + 28, 10, '#ffd166', '#e09f24', '#ffffff');
      return true;
    }
    if (id === 'starmermaid') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffd6e0');
      g.addColorStop(0.42, '#90f1ef');
      g.addColorStop(1, '#56cfe1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 조개 비늘 패턴 & 진주 스파클
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 4;
      for (let y = Math.floor(h * 0.44); y < h; y += 38) {
        for (let x = 20; x < w; x += 40) {
          const sx = x + ((y / 38) % 2) * 20;
          ctx.beginPath();
          ctx.arc(sx, y, 16, 0, Math.PI);
          ctx.stroke();
        }
      }
      // 입체 가슴 조개 브라 & 진주 브로치
      [-28, 28].forEach(ox => {
        const cx = w * 0.5 + ox;
        const cy = h * 0.36;
        ctx.fillStyle = 'rgba(180, 60, 100, 0.18)';
        ctx.beginPath();
        ctx.arc(cx, cy + 3, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9ebb';
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        [-0.4, 0, 0.4].forEach(ang => {
          ctx.beginPath();
          ctx.moveTo(cx, cy + 12);
          ctx.lineTo(cx + Math.sin(ang) * 18, cy - 12);
          ctx.stroke();
        });
      });
      this._draw3DButton(ctx, w * 0.5, h * 0.36, 9.5, '#fffcf2', '#f3d9fa', '#ff9ebb');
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
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.34, 1.0, '#ff7a85', '#e85363');

    } else if (id === 'cherry') {
      ctx.fillStyle = '#fce8ef';
      ctx.fillRect(0, 0, w, h);
      for (let y = 70; y < h - 60; y += 90) {
        for (let x = 50; x < w; x += 95) {
          const ox = x + ((y / 90) % 2) * 40;
          ctx.strokeStyle = '#52b788';
          ctx.lineWidth = 4.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ox - 8, y);
          ctx.lineTo(ox, y - 16);
          ctx.lineTo(ox + 9, y);
          ctx.stroke();
          // 귀여운 초록 잎사귀
          ctx.fillStyle = '#74c69d';
          ctx.beginPath();
          ctx.ellipse(ox + 5, y - 15, 6, 3.2, 0.35, 0, Math.PI * 2);
          ctx.fill();

          // 입체 체리 열매 + 광택 하이라이트
          [ox - 8, ox + 9].forEach(cx => {
            ctx.fillStyle = 'rgba(160, 30, 60, 0.18)';
            ctx.beginPath();
            ctx.arc(cx, y + 5, 9.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff5d8f';
            ctx.beginPath();
            ctx.arc(cx, y + 3, 9.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
            ctx.beginPath();
            ctx.arc(cx - 2.8, y + 0.2, 2.6, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }

    } else if (id === 'diver') {
      ctx.fillStyle = '#375070';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffda75';
      ctx.fillRect(w * 0.34, 0, w * 0.32, h);
      // 웻슈트 네오프렌 솔기 라인 & 입체 지퍼 풀러
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, 0); ctx.lineTo(w * 0.34, h);
      ctx.moveTo(w * 0.66, 0); ctx.lineTo(w * 0.66, h);
      ctx.stroke();
      ctx.fillStyle = '#4a6282';
      ctx.fillRect(w * 0.5 - 6, 36, 12, h * 0.56);
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(w * 0.5 - 3, 36, 6, h * 0.56);
      this._draw3DButton(ctx, w * 0.5, h * 0.36, 9, '#f8fafc', '#cbd5e1', '#475569');

    } else if (id === 'sailor') {
      ctx.fillStyle = '#f3f7fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3b6cc4';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h * 0.62 + 8, w, 5);
      // 세일러 V넥 라인 & 입체 스카프 매듭
      ctx.strokeStyle = '#2b59c3';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(w * 0.38, h * 0.20);
      ctx.lineTo(w * 0.50, h * 0.36);
      ctx.lineTo(w * 0.62, h * 0.20);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160, 30, 45, 0.18)';
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h * 0.27);
      ctx.lineTo(w * 0.55, h * 0.27);
      ctx.lineTo(w * 0.50, h * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff6b7a';
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h * 0.25);
      ctx.lineTo(w * 0.55, h * 0.25);
      ctx.lineTo(w * 0.50, h * 0.52);
      ctx.closePath();
      ctx.fill();
      this._draw3DButton(ctx, w * 0.5, h * 0.29, 9.5, '#ff8593', '#e04f5f', '#ffffff');

    } else if (id === 'aloha') {
      ctx.fillStyle = '#70d8ed';
      ctx.fillRect(0, 0, w, h);
      // 알로하 셔츠 나무 단추 플래킷
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(w * 0.5 - 9, 0, 18, h);
      const flowerColors = ['#fff7cf', '#ffadc4', '#ffffff'];
      for (let y = 60; y < h - 50; y += 85) {
        for (let x = 45; x < w; x += 90) {
          const c = flowerColors[(x + y) % flowerColors.length];
          ctx.fillStyle = 'rgba(25, 95, 125, 0.14)';
          for (let a = 0; a < 5; a++) {
            const ang = (a / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + Math.cos(ang) * 12, y + 2 + Math.sin(ang) * 12, 9.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = c;
          for (let a = 0; a < 5; a++) {
            const ang = (a / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + Math.cos(ang) * 12, y + Math.sin(ang) * 12, 9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ff9ebb';
          ctx.beginPath();
          ctx.arc(x, y, 6.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffd15c';
          ctx.beginPath();
          ctx.arc(x, y, 4.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      [h * 0.34, h * 0.50, h * 0.66].forEach(by => {
        this._draw3DButton(ctx, w * 0.5, by, 7.2, '#f4d5a6', '#c99b60', '#fff8eb');
      });

    } else if (id === 'melon') {
      ctx.fillStyle = '#92f0bc';
      ctx.fillRect(0, 0, w, h);
      for (let y = 55; y < h; y += 75) {
        for (let x = 40; x < w; x += 75) {
          const ox = x + ((y / 75) % 2) * 35;
          ctx.fillStyle = 'rgba(40, 140, 90, 0.12)';
          ctx.beginPath();
          ctx.arc(ox, y + 2, 13.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ox, y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(ox - 3.5, y - 3.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.32, 0.88, '#ffffff', '#dcfce7');

    } else if (id === 'jellysuit') {
      // 몽환적인 연보라·분홍 그라데이션 해파리 요정 원피스
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#e6c4ff');
      grad.addColorStop(0.5, '#ffd9f5');
      grad.addColorStop(1, '#cfc2ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let x = 30; x < w; x += 64) {
        this._draw3DButton(ctx, x, h * 0.42, 7.8, '#ffffff', '#f3d9fa', '#d0bfff');
      }
      this._drawSoftRibbon(ctx, w * 0.5, h * 0.31, 0.90, '#f3d9fa', '#d0bfff');
    }
  }

  _createPleatedSkirtGeometry(rTop = 0.325, rBot = 0.46, height = 0.175, pleats = 12) {
    const THREE = window.THREE;
    const segU = 80;
    const segV = 14;
    const geo = new THREE.CylinderGeometry(rTop, rBot, height, segU, segV, false);
    const pos = geo.attributes.position;
    const halfH = height * 0.5;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.02) {
        const v = Math.max(0, Math.min(1, (halfH - y) / height));
        const az = Math.atan2(z, x);
        const bell = Math.sin(v * Math.PI) * 0.019;
        const ripple = Math.sin(az * pleats) * 0.023 * Math.pow(v, 1.22);
        const nr = r + bell + ripple;
        x = (x / r) * nr;
        z = (z / r) * nr;
        y -= Math.cos(az * pleats) * 0.0075 * v;
        pos.setXYZ(i, x, y, z);
      }
    }
    geo.computeVertexNormals();
    _weldAndSmoothSphereNormals(geo, 1);
    return geo;
  }

  _buildOutfitExtras() {
    const THREE = window.THREE;
    this._clearGroup(this.outfitExtraGroup);

    const outfitId = this.config.outfit || 'marine';
    const cacheKey = `v280|${outfitId}`;
    let entries = _sharedOutfitExtraTemplateCache.get(cacheKey);
    if (!entries) {
      const tmp = new THREE.Group();
      if (outfitId === 'cherry' || outfitId === 'melon' || outfitId === 'jellysuit') {
        const colorMap = { cherry: '#ff8fab', melon: '#57cc99', jellysuit: '#e0aaff' };
        const frillMat = this._makeSoftMaterial(colorMap[outfitId], { side: THREE.DoubleSide });
        const frillGeo = this._createPleatedSkirtGeometry(0.325, 0.46, 0.175, 12);
        const frill = new THREE.Mesh(frillGeo, frillMat);
        frill.position.y = -0.12;
        tmp.add(frill);
      } else if (outfitId === 'sharkhood') {
        // 등 뒤 귀여운 아기상어 지느러미
        const finMat = this._makeSoftMaterial('#5aa9e6');
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), finMat);
        fin.scale.set(0.45, 1, 1);
        fin.position.set(0, 0.16, -0.33);
        fin.rotation.x = -0.45;
        tmp.add(fin);
      } else if (outfitId === 'overalls') {
        const strapMat = this._makeSoftMaterial('#ffd23f');
        [-1, 1].forEach(dir => {
          const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.2, 6, 8), strapMat);
          strap.position.set(dir * 0.13, 0.16, 0.26);
          strap.rotation.x = -0.35;
          tmp.add(strap);
        });
      } else if (outfitId === 'pearlresort' || outfitId === 'auroradress') {
        const beltMat = this._makeSoftMaterial(outfitId === 'pearlresort' ? '#fffcf2' : '#e0aaff', { roughness: 0.25 });
        const belt = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 10, 28), beltMat);
        belt.rotation.x = Math.PI / 2;
        belt.position.y = -0.04;
        tmp.add(belt);
      } else if (outfitId === 'sailor') {
        const collarMat = this._makeSoftMaterial('#2b59c3');
        const collarGeo = new THREE.TorusGeometry(0.24, 0.065, 12, 24);
        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.rotation.x = Math.PI / 2 + 0.12;
        collar.position.set(0, 0.25, -0.02);
        tmp.add(collar);
      } else if (outfitId === 'frogsuit') {
        // 청개구리 우비복: 귀여운 멜빵 끈 + 황금 단추 + 목 주변 초록 연잎 케이프 카라
        const leafMat = this._makeSoftMaterial('#53b868');
        const btnMat = this._makeSoftMaterial('#ffda66');
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 12, 24), leafMat);
        collar.rotation.x = Math.PI / 2 + 0.10;
        collar.position.set(0, 0.25, -0.01);
        tmp.add(collar);
        [-1, 1].forEach(dir => {
          const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.18, 6, 8), leafMat);
          strap.position.set(dir * 0.13, 0.16, 0.26);
          strap.rotation.x = -0.35;
          tmp.add(strap);
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), btnMat);
          btn.scale.set(1, 1, 0.55);
          btn.position.set(dir * 0.13, 0.09, 0.30);
          tmp.add(btn);
        });
      } else if (outfitId === 'ducksuit') {
        // 아기오리 롬퍼: 톡 튀어나온 귀여운 오리 궁둥이 꼬리 + 하얀 물결 카라
        const tailMat = this._makeSoftMaterial('#ffe45e');
        const collarMat = this._makeSoftMaterial('#ffffff');
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 12), tailMat);
        tail.position.set(0, -0.10, -0.34);
        tail.rotation.x = -0.95;
        tmp.add(tail);
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 22), collarMat);
        collar.rotation.x = Math.PI / 2 + 0.10;
        collar.position.set(0, 0.25, -0.01);
        tmp.add(collar);
      } else if (outfitId === 'penguin') {
        // 아기펭귄 슈트: 가슴 앞 입체 노란 나비넥타이 + 귀여운 펭귄 꼬리
        const bowMat = this._makeSoftMaterial('#ffd166');
        const knotMat = this._makeSoftMaterial('#ff9f1c');
        const tailMat = this._makeSoftMaterial('#344966');
        [-1, 1].forEach(dir => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), bowMat);
          wing.scale.set(1.25, 0.78, 0.48);
          wing.position.set(dir * 0.052, 0.19, 0.31);
          tmp.add(wing);
        });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), knotMat);
        knot.position.set(0, 0.19, 0.325);
        tmp.add(knot);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 10), tailMat);
        tail.position.set(0, -0.12, -0.33);
        tail.rotation.x = -0.85;
        tmp.add(tail);
      } else if (outfitId === 'bunny') {
        // 토끼 딸기우유복: 물결 플리츠 핑크 스커트 + 뒤쪽 복슬복슬 하얀 토끼 꼬리 방울
        const frillMat = this._makeSoftMaterial('#ffafcc', { side: THREE.DoubleSide });
        const tailMat = this._makeSoftMaterial('#ffffff');
        const frill = new THREE.Mesh(this._createPleatedSkirtGeometry(0.325, 0.46, 0.17, 12), frillMat);
        frill.position.y = -0.12;
        tmp.add(frill);
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 18), tailMat);
        pom.position.set(0, -0.08, -0.36);
        tmp.add(pom);
      } else if (outfitId === 'sealsuit') {
        // 하프물범 잠수복: 하늘색 물방울 스카프 링 + 귀여운 물범 꼬리
        const scarfMat = this._makeSoftMaterial('#72ddf7');
        const tailMat = this._makeSoftMaterial('#f2f7fc');
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 16, 32), scarfMat);
        scarf.rotation.x = Math.PI / 2 + 0.08;
        scarf.position.set(0, 0.24, 0.0);
        tmp.add(scarf);
        const tail = new THREE.Mesh(new THREE.SphereGeometry(0.10, 18, 14), tailMat);
        tail.scale.set(1.1, 0.55, 1.35);
        tail.position.set(0, -0.13, -0.34);
        tmp.add(tail);
      } else if (outfitId === 'starmermaid') {
        // 별빛 인어공주복: 진주 허리띠 + 오팔빛 반투명 에메랄드 시폰 플리츠 페플럼
        const finMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#84f2d6'),
          emissive: new THREE.Color('#5ce1e6'),
          emissiveIntensity: 0.22,
          roughness: 0.18,
          metalness: 0.04,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(finMat, null, { opalStrength: 0.36, shadowFloor: 0.68 });
        }
        const pearlMat = this._makeSoftMaterial('#fffcf2', { roughness: 0.18 });
        const frill = new THREE.Mesh(this._createPleatedSkirtGeometry(0.32, 0.49, 0.19, 10), finMat);
        frill.position.y = -0.12;
        tmp.add(frill);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 14), pearlMat);
          p.position.set(Math.cos(a) * 0.32, -0.03, Math.sin(a) * 0.32);
          tmp.add(p);
        }
      }
      entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      _sharedOutfitExtraTemplateCache.set(cacheKey, entries);
    }

    for (let i = 0; i < entries.length; i++) {
      this.outfitExtraGroup.add(new THREE.Mesh(entries[i].geo, entries[i].mat));
    }
  }

  _createSoftHatBrimGeometry(rInner = 0.38, rOuter = 0.68, thickness = 0.046, droop = 0.032) {
    const THREE = window.THREE;
    const segU = 52;
    const segV = 12;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const p = iv / segV;
      const ang = p * Math.PI * 2;
      const tRad = 0.5 - 0.5 * Math.cos(ang);
      const r = rInner + (rOuter - rInner) * tRad;
      const archY = Math.sin(tRad * Math.PI) * 0.014 - Math.pow(tRad, 1.65) * droop;
      const y = archY + Math.sin(ang) * (thickness * 0.5);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const az = u * Math.PI * 2;
        const wave = Math.sin(az * 4.0) * 0.004 * tRad;
        positions.push(Math.cos(az) * r, y + wave, Math.sin(az) * r);
        uvs.push(u * 4.0, tRad * 2.0);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _buildHeadgear() {
    const THREE = window.THREE;
    this._clearGroup(this.headgearGroup);
    this.gogglesRig = null;

    const hg = this.config.headgear;
    if (!hg || hg === 'none') return;

    const hgCacheKey = `v280|${hg}`;
    let tpl = _sharedHeadgearTemplateCache.get(hgCacheKey);
    if (!tpl) {
      const tmp = new THREE.Group();
      const isGoggles = hg === 'goggles';

      if (hg === 'cap') {
        // 챙이 아치형으로 매끈하게 구부러진 고밀도 서퍼 야구모자
        const capMat = this._makeSoftMaterial('#4ea8de');
        const brimMat = this._makeSoftMaterial('#ffffff', { roughness: 0.55 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.495, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
        dome.scale.set(1.05, 0.88, 1.08);
        dome.position.set(0, 0.12, -0.02);
        dome.rotation.x = -0.10;
        const brimGeo = new THREE.CylinderGeometry(0.31, 0.315, 0.036, 32, 1, false, -Math.PI / 2, Math.PI);
        const bPos = brimGeo.attributes.position;
        for (let i = 0; i < bPos.count; i++) {
          const bx = bPos.getX(i);
          bPos.setY(i, bPos.getY(i) - (bx * bx) * 0.22);
        }
        brimGeo.computeVertexNormals();
        const brim = new THREE.Mesh(brimGeo, brimMat);
        brim.scale.set(1.15, 1, 1.22);
        brim.position.set(0, 0.215, 0.37);
        brim.rotation.x = 0.12;
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 14), brimMat);
        btn.position.set(0, 0.55, -0.06);
        tmp.add(dome, brim, btn);

      } else if (hg === 'buckethat') {
        const strawTex = _getSharedWovenTex('straw');
        const hatMat = this._makeSoftMaterial('#d6be96', strawTex ? { map: strawTex, roughness: 0.76 } : { roughness: 0.76 });
        const bandMat = this._makeSoftMaterial('#5c8d6b');
        const crownM = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.485, 0.30, 36, 4), hatMat);
        crownM.position.set(0, 0.38, -0.02);
        crownM.rotation.x = -0.1;
        const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.39, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.32), hatMat);
        crownCap.scale.set(1, 0.32, 1);
        crownCap.position.set(0, 0.50, -0.035);
        crownCap.rotation.x = -0.1;
        const brim = new THREE.Mesh(this._createSoftHatBrimGeometry(0.45, 0.67, 0.048, 0.055), hatMat);
        brim.position.set(0, 0.255, 0);
        brim.rotation.x = -0.1;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.468, 0.482, 0.068, 36), bandMat);
        band.position.set(0, 0.30, -0.01);
        band.rotation.x = -0.1;
        tmp.add(crownM, crownCap, brim, band);

      } else if (hg === 'sharkhat') {
        // 아기상어가 머리를 앙 무는 귀여운 인형 모자 (매끈한 이빨 + 안구 하이라이트 광점 + 분홍 볼터치)
        const blueMat = this._makeSoftMaterial('#7cc4ef');
        const bellyMat = this._makeSoftMaterial('#ffffff');
        const eyeMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.22 });
        const blushMat = this._makeSoftMaterial('#ff9ebb');
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.505, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), blueMat);
        dome.scale.set(1.05, 0.92, 1.1);
        dome.position.set(0, 0.11, -0.02);
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 18), blueMat);
        fin.scale.set(0.42, 1, 1);
        fin.position.set(0, 0.63, -0.1);
        fin.rotation.x = -0.4;
        tmp.add(dome, fin);
        for (let i = 0; i < 7; i++) {
          const a = -0.9 + i * 0.3;
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.072, 14), bellyMat);
          tooth.position.set(Math.sin(a) * 0.49, 0.14, Math.cos(a) * 0.51);
          tooth.rotation.x = Math.PI;
          tmp.add(tooth);
        }
        [-1, 1].forEach(dir => {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 14), eyeMat);
          e.position.set(dir * 0.20, 0.43, 0.37);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), bellyMat);
          shine.position.set(dir * 0.192, 0.448, 0.408);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), blushMat);
          cheek.scale.set(1.25, 0.72, 0.45);
          cheek.position.set(dir * 0.28, 0.35, 0.39);
          tmp.add(e, shine, cheek);
        });

      } else if (hg === 'sprout') {
        const leafMat = this._makeSoftMaterial('#57cc99', { roughness: 0.48 });
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.16, 12), leafMat);
        stem.position.set(0, 0.56, 0.02);
        tmp.add(stem);
        [-1, 1].forEach(dir => {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), leafMat);
          leaf.scale.set(1.2, 0.45, 0.7);
          leaf.position.set(dir * 0.09, 0.65, 0.02);
          leaf.rotation.z = dir * 0.45;
          tmp.add(leaf);
        });

      } else if (hg === 'ribbon') {
        // 머리 옆머리에 착 밀착되는 포근한 파스텔 클레이 리본핀 + 아래로 귀엽게 뻗는 두 갈래 리본 테일!
        const bowGroup = new THREE.Group();
        bowGroup.position.set(-0.36, 0.28, 0.31);
        bowGroup.rotation.set(-0.18, -0.46, 0.34);

        const bowMat = this._makeSoftMaterial('#ff9eb5', { roughness: 0.36 });
        const knotMat = this._makeSoftMaterial('#ffe5ec', { roughness: 0.32 });
        [-1, 1].forEach((dir) => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.082, 20, 16), bowMat);
          wing.scale.set(1.26, 0.84, 0.46);
          wing.position.set(dir * 0.078, 0, 0);
          wing.rotation.z = -dir * 0.18;
          bowGroup.add(wing);

          const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.068, 10, 14), bowMat);
          tail.scale.set(1.0, 1.0, 0.45);
          tail.position.set(dir * 0.044, -0.068, -0.006);
          tail.rotation.z = dir * 0.34;
          bowGroup.add(tail);
        });
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 14), knotMat);
        knot.scale.set(0.95, 0.95, 0.70);
        knot.position.set(0, 0, 0.015);
        bowGroup.add(knot);
        tmp.add(bowGroup);

      } else if (hg === 'goggles') {
        const strapMat = this._makeSoftMaterial('#ffd166');
        const frameMat = this._makeSoftMaterial('#ffb703', { roughness: 0.34 });
        const glassMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#a8f0ff'),
          emissive: new THREE.Color('#38bdf8'),
          emissiveIntensity: 0.24,
          roughness: 0.12,
          metalness: 0.08,
          transparent: true,
          opacity: 0.68
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(glassMat, null, { opalStrength: 0.34, shadowFloor: 0.72 });
        }

        // 앞머리·두상 볼륨(z ≈ 0.525) 바깥을 여유 있게 감싸며 머리카락에 파묻히지 않는 입체 스트랩
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.512, 0.028, 14, 40), strapMat);
        strap.rotation.x = Math.PI / 2;
        strap.scale.set(1.04, 1.13, 1);
        tmp.add(strap);

        [-0.165, 0.165].forEach(gx => {
          const dir = gx < 0 ? -1 : 1;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.033, 14, 28), frameMat);
          ring.position.set(gx, 0, 0.562);
          ring.rotation.y = dir * 0.14;
          tmp.add(ring);

          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.116, 24), glassMat);
          lens.position.set(gx, 0, 0.576);
          lens.rotation.y = dir * 0.14;
          tmp.add(lens);
        });

        // 양쪽 알을 연결하는 앞쪽 노즈 브릿지 (렌즈 뒤로 가로질러 앞머리에 묻히지 않도록 정면 배치)
        const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.065, 8, 12), frameMat);
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, 0.01, 0.588);
        tmp.add(bridge);

        const tubeMat = this._makeSoftMaterial('#4ecdc4', { roughness: 0.36 });
        const tipMat = this._makeSoftMaterial('#ff758f', { roughness: 0.36 });
        const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.35, 10, 14), tubeMat);
        tube.position.set(0.548, 0.12, 0.09);
        tube.rotation.z = -0.12;
        tmp.add(tube);

        const tubeTop = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 14), tipMat);
        tubeTop.position.set(0.572, 0.33, 0.09);
        tmp.add(tubeTop);

      } else if (hg === 'strawhat') {
        const strawTex = _getSharedWovenTex('straw');
        const strawMat = this._makeSoftMaterial('#f6dc9c', strawTex ? { map: strawTex, roughness: 0.72 } : { roughness: 0.72 });
        const ribbonMat = this._makeSoftMaterial('#ff758f', { roughness: 0.42 });

        const brim = new THREE.Mesh(this._createSoftHatBrimGeometry(0.40, 0.69, 0.050, 0.026), strawMat);
        brim.position.set(0, 0.31, 0);
        brim.rotation.x = -0.10;
        tmp.add(brim);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.428, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat);
        dome.scale.set(1.04, 0.92, 1.06);
        dome.position.set(0, 0.31, -0.01);
        dome.rotation.x = -0.10;
        tmp.add(dome);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.432, 0.442, 0.072, 36), ribbonMat);
        band.position.set(0, 0.35, -0.01);
        band.rotation.x = -0.10;
        tmp.add(band);

      } else if (hg === 'flower') {
        const flGroup = new THREE.Group();
        flGroup.position.set(0.38, 0.22, 0.28);
        flGroup.rotation.z = -0.4;
        flGroup.rotation.y = 0.4;

        const petalMat = this._makeSoftMaterial('#ffffff', { roughness: 0.42 });
        const blushCoreMat = this._makeSoftMaterial('#ff8fab', { roughness: 0.42 });
        const centerMat = this._makeSoftMaterial('#ffd166', { roughness: 0.32 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), petalMat);
          petal.scale.set(0.86, 1.26, 0.42);
          petal.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
          petal.rotation.z = a - Math.PI / 2;
          flGroup.add(petal);
        }
        const innerRing = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), blushCoreMat);
        innerRing.scale.set(1, 1, 0.45);
        innerRing.position.z = 0.016;
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 14), centerMat);
        center.position.z = 0.028;
        flGroup.add(innerRing, center);
        tmp.add(flGroup);

      } else if (hg === 'crown') {
        const shellMat = this._makeSoftMaterial('#ffafcc', { roughness: 0.34 });
        const pearlMat = new THREE.MeshStandardMaterial({
          color: '#fffdf7',
          emissive: '#fce7f3',
          emissiveIntensity: 0.20,
          roughness: 0.14,
          metalness: 0.05
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(pearlMat, null, { opalStrength: 0.36, shadowFloor: 0.72 });
        }
        const crown = new THREE.Group();
        crown.position.set(0, 0.44, 0.16);

        [-0.14, 0, 0.14].forEach((cx, i) => {
          const sh = new THREE.Mesh(new THREE.SphereGeometry(i === 1 ? 0.122 : 0.092, 22, 16), shellMat);
          sh.scale.set(1, 1.16, 0.46);
          sh.position.set(cx, i === 1 ? 0.04 : 0, -Math.abs(cx) * 0.2);
          crown.add(sh);
        });
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 16), pearlMat);
        pearl.position.set(0, -0.02, 0.062);
        crown.add(pearl);
        [-0.11, 0.11].forEach(px => {
          const subPearl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 14), pearlMat);
          subPearl.position.set(px, -0.035, 0.035);
          crown.add(subPearl);
        });
        tmp.add(crown);

      } else if (hg === 'sailorhat') {
        // 귀여운 하얀 마린 수병 베레모
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const navyMat = this._makeSoftMaterial('#2b59c3');
        const pomMat = this._makeSoftMaterial('#ff5964');

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.095, 28), navyMat);
        band.position.set(0, 0.37, -0.02);
        band.rotation.x = -0.12;
        tmp.add(band);

        const top = new THREE.Mesh(new THREE.SphereGeometry(0.40, 28, 20), whiteMat);
        top.scale.set(1.06, 0.44, 1.06);
        top.position.set(0, 0.45, -0.03);
        top.rotation.x = -0.12;
        tmp.add(top);

        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 14), pomMat);
        pom.position.set(0, 0.61, -0.05);
        tmp.add(pom);

      } else if (hg === 'froghat') {
        // 왕눈이 개구리모자: 연두색 둥근 후드 돔 위에 초롱초롱 큰 개구리 두 눈과 발그레한 볼터치!
        const frogGreen = this._makeSoftMaterial('#6ad47d');
        const creamMat = this._makeSoftMaterial('#f7fff2');
        const pupilMat = this._makeSoftMaterial('#222831', { roughness: 0.22 });
        const blushMat = this._makeSoftMaterial('#ff9ebb');

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.502, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), frogGreen);
        dome.scale.set(1.05, 0.90, 1.08);
        dome.position.set(0, 0.11, -0.02);
        tmp.add(dome);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.042, 14, 32), frogGreen);
        rim.rotation.x = Math.PI / 2 - 0.08;
        rim.position.set(0, 0.14, 0.01);
        tmp.add(rim);

        [-1, 1].forEach(dir => {
          const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 18), frogGreen);
          eyeSocket.position.set(dir * 0.22, 0.51, 0.18);
          tmp.add(eyeSocket);

          const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 16), creamMat);
          eyeball.position.set(dir * 0.22, 0.52, 0.235);
          tmp.add(eyeball);

          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 14), pupilMat);
          pupil.position.set(dir * 0.21, 0.52, 0.33);
          tmp.add(pupil);

          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), creamMat);
          shine.position.set(dir * 0.21 - 0.025, 0.545, 0.376);
          tmp.add(shine);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), blushMat);
          cheek.scale.set(1.25, 0.72, 0.45);
          cheek.position.set(dir * 0.30, 0.31, 0.42);
          tmp.add(cheek);
        });

      } else if (hg === 'duckhat') {
        // 삐약 오리모자: 노란 아기오리 돔 모자에 매끈한 주황 부리와 초롱초롱 광점 눈, 정수리 잔털!
        const duckMat = this._makeSoftMaterial('#ffe14d');
        const beakMat = this._makeSoftMaterial('#ff922b', { roughness: 0.36 });
        const eyeMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.22 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.22 });
        const blushMat = this._makeSoftMaterial('#ff9ebb');

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.50, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), duckMat);
        dome.scale.set(1.05, 0.90, 1.08);
        dome.position.set(0, 0.11, -0.02);
        tmp.add(dome);

        const beak = new THREE.Mesh(new THREE.SphereGeometry(0.13, 22, 16), beakMat);
        beak.scale.set(1.45, 0.42, 1.05);
        beak.position.set(0, 0.23, 0.49);
        beak.rotation.x = 0.12;
        tmp.add(beak);

        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 14), duckMat);
        tuft.position.set(0, 0.59, -0.02);
        tuft.rotation.z = 0.22;
        tmp.add(tuft);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 14), eyeMat);
          eye.position.set(dir * 0.19, 0.34, 0.44);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), whiteMat);
          shine.position.set(dir * 0.182, 0.358, 0.478);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), blushMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.28, 0.28, 0.41);
          tmp.add(eye, shine, cheek);
        });

      } else if (hg === 'catbeanie') {
        // 고양이 마린비니: 포근한 골지 니트 짜임이 살아있는 고밀도 고양이 비니
        const knitTex = _getSharedWovenTex('knit');
        const knitMat = this._makeSoftMaterial('#72c5de', knitTex ? { map: knitTex, roughness: 0.78 } : { roughness: 0.78 });
        const cuffMat = this._makeSoftMaterial('#f4f8fc', knitTex ? { map: knitTex, roughness: 0.80 } : { roughness: 0.80 });
        const pinkMat = this._makeSoftMaterial('#ffafcc');
        const badgeMat = this._makeSoftMaterial('#ffd166', { roughness: 0.32 });

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.50, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), knitMat);
        dome.scale.set(1.05, 0.91, 1.07);
        dome.position.set(0, 0.12, -0.02);
        tmp.add(dome);

        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.052, 14, 32), cuffMat);
        cuff.rotation.x = Math.PI / 2 - 0.08;
        cuff.position.set(0, 0.16, 0.01);
        tmp.add(cuff);

        const badge = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 14), badgeMat);
        badge.scale.set(1.35, 0.85, 0.5);
        badge.position.set(0.18, 0.19, 0.46);
        tmp.add(badge);

        [-1, 1].forEach(dir => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 16), knitMat);
          ear.position.set(dir * 0.28, 0.53, 0.04);
          ear.rotation.z = -dir * 0.32;
          tmp.add(ear);

          const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 14), pinkMat);
          inner.position.set(dir * 0.28, 0.51, 0.10);
          inner.rotation.z = -dir * 0.32;
          tmp.add(inner);
        });

      } else if (hg === 'bunnyears') {
        // 쫑긋 토끼귀 밴드: 푹신한 하얀·분홍 토끼 귀와 귀여운 헤어밴드
        const whiteMat = this._makeSoftMaterial('#fff8fb');
        const pinkMat = this._makeSoftMaterial('#ff9ebb');
        const bandMat = this._makeSoftMaterial('#ffafcc', { roughness: 0.38 });

        const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.028, 12, 30, Math.PI), bandMat);
        band.position.set(0, 0.12, 0.02);
        band.rotation.x = -0.15;
        tmp.add(band);

        [-1, 1].forEach(dir => {
          const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 12, 16), whiteMat);
          ear.scale.set(1.0, 1.0, 0.52);
          ear.position.set(dir * 0.19, 0.66, 0.05);
          ear.rotation.z = -dir * 0.16;
          ear.rotation.x = 0.08;
          tmp.add(ear);

          const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.21, 10, 14), pinkMat);
          inner.scale.set(1.0, 1.0, 0.42);
          inner.position.set(dir * 0.19, 0.65, 0.085);
          inner.rotation.z = -dir * 0.16;
          inner.rotation.x = 0.08;
          tmp.add(inner);
        });

      } else if (hg === 'halo') {
        // 바다천사 별빛링: 머리 위에서 영롱하게 빛나는 황금·진주 오팔 천사 고리와 매끄러운 별 구슬 클러스터
        const haloMat = this._makeSoftMaterial('#ffe98a', {
          emissive: new THREE.Color('#fbbf24'),
          emissiveIntensity: 0.38,
          roughness: 0.16
        });
        const starMat = this._makeSoftMaterial('#fffef5', {
          emissive: new THREE.Color('#fef08a'),
          emissiveIntensity: 0.34,
          roughness: 0.12
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 22, 48), haloMat);
        ring.rotation.x = Math.PI / 2 - 0.12;
        ring.position.set(0, 0.66, -0.02);
        tmp.add(ring);

        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const gem = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 14), starMat);
          gem.position.set(Math.cos(a) * 0.32, 0.66 + Math.sin(a) * 0.038, -0.02 + Math.sin(a) * 0.32);
          tmp.add(gem);
        }
      }

      const entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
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

    const fl = this.config.floatie;
    if (!fl || fl === 'none') return;

    const flKey = 'v280|' + fl;
    let tpl = _sharedFloatieTemplateCache.get(flKey);
    if (!tpl) {
      const tmpBody = new THREE.Group();
      const tmpFin = new THREE.Group();

      if (fl === 'orca') {
        const blackMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.24 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.24 });
        const blushMat = this._makeSoftMaterial('#ff9ebb', { roughness: 0.28 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), blackMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        const belly = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.1, 24, 64), whiteMat);
        belly.rotation.x = Math.PI / 2;
        belly.position.y = -0.11;
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 20), blackMat);
        fin.scale.set(0.4, 1, 1);
        fin.position.set(0, 0.16, -0.42);
        fin.rotation.x = -0.35;
        [-1, 1].forEach(dir => {
          const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 16), whiteMat);
          spot.scale.set(1.3, 0.7, 0.5);
          spot.position.set(dir * 0.12, 0.02, 0.53);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), blushMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.18, -0.03, 0.52);
          tmpBody.add(spot, cheek);
        });
        tmpBody.add(ring, belly, fin);

      } else if (fl === 'surfboard') {
        const boardMat = this._makeSoftMaterial('#ffd166', { roughness: 0.28 });
        const stripeMat = this._makeSoftMaterial('#ff6b6b', { roughness: 0.28 });
        const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 16, 28), boardMat);
        board.scale.set(1, 1, 0.22);
        board.position.set(0, 0.12, -0.36);
        board.rotation.z = 0.18;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.07), stripeMat);
        stripe.position.set(0, 0.12, -0.36);
        stripe.rotation.z = 0.18;
        tmpBody.add(board, stripe);

      } else if (fl === 'turtleshell') {
        const shellMat = this._makeSoftMaterial('#57a773', { roughness: 0.38 });
        const plateMat = this._makeSoftMaterial('#a7d676', { roughness: 0.38 });
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.3, 30, 22), shellMat);
        shell.scale.set(1, 1.05, 0.5);
        shell.position.set(0, 0.06, -0.3);
        tmpBody.add(shell);
        [[0, 0.1], [-0.13, -0.04], [0.13, -0.04], [0, -0.14], [-0.12, 0.2], [0.12, 0.2]].forEach(([px, py]) => {
          const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 6), plateMat);
          plate.rotation.x = Math.PI / 2;
          plate.position.set(px, 0.06 + py, -0.44);
          tmpBody.add(plate);
        });

      } else if (fl === 'watermelon') {
        const rindMat = this._makeSoftMaterial('#3fa34d', { roughness: 0.24 });
        const whiteRindMat = this._makeSoftMaterial('#f4fce3', { roughness: 0.24 });
        const fleshMat = this._makeSoftMaterial('#ff6b81', { roughness: 0.24 });
        const seedMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.22 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), rindMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.08;
        const whiteRind = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.138, 26, 64), whiteRindMat);
        whiteRind.rotation.x = Math.PI / 2;
        whiteRind.scale.set(1, 1, 0.66);
        whiteRind.position.y = -0.032;
        const top = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.128, 26, 64), fleshMat);
        top.rotation.x = Math.PI / 2;
        top.scale.set(1, 1, 0.55);
        top.position.y = -0.006;
        tmpBody.add(ring, whiteRind, top);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const seed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), seedMat);
          seed.scale.set(0.7, 0.5, 1.2);
          seed.position.set(Math.cos(a) * 0.41, 0.064, Math.sin(a) * 0.41);
          tmpBody.add(seed);
        }

      } else if (fl === 'aurorawings') {
        const capeMat = new THREE.MeshStandardMaterial({
          color: '#a8f9f6',
          emissive: '#a78bfa',
          emissiveIntensity: 0.28,
          roughness: 0.14,
          metalness: 0.04,
          transparent: true,
          opacity: 0.74,
          side: THREE.DoubleSide
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(capeMat, null, { opalStrength: 0.42, shadowFloor: 0.72 });
        }
        [-1, 1].forEach(dir => {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.24, 26, 20), capeMat);
          wing.scale.set(1.1, 0.75, 0.14);
          wing.position.set(dir * 0.24, 0.16, -0.3);
          wing.rotation.set(0.12, -dir * 0.32, dir * 0.35);
          const low = new THREE.Mesh(new THREE.SphereGeometry(0.16, 22, 18), capeMat);
          low.scale.set(1.05, 0.7, 0.14);
          low.position.set(dir * 0.2, -0.04, -0.3);
          low.rotation.set(0.12, -dir * 0.28, -dir * 0.25);
          tmpBody.add(wing, low);
        });

      } else if (fl === 'duck') {
        const duckYellow = this._makeSoftMaterial('#ffd60a', { roughness: 0.24 });
        const beakMat = this._makeSoftMaterial('#fb8500', { roughness: 0.26 });
        const eyeMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.20 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.20 });
        const blushMat = this._makeSoftMaterial('#ff9ebb', { roughness: 0.28 });

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), duckYellow);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.175, 28, 24), duckYellow);
        dHead.position.set(0, 0.14, 0.43);
        tmpBody.add(dHead);

        const beak = new THREE.Mesh(new THREE.SphereGeometry(0.09, 22, 18), beakMat);
        beak.scale.set(1.15, 0.55, 1.1);
        beak.position.set(0, 0.12, 0.59);
        tmpBody.add(beak);

        [-1, 1].forEach(dir => {
          const ex = dir * 0.10;
          const deye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 16, 14), eyeMat);
          deye.position.set(ex, 0.18, 0.57);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 10), whiteMat);
          shine.position.set(ex - dir * 0.005, 0.19, 0.594);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), blushMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.135, 0.14, 0.56);
          tmpBody.add(deye, shine, cheek);
        });

      } else if (fl === 'donut') {
        const breadMat = this._makeSoftMaterial('#f4a261', { roughness: 0.30 });
        const icingMat = this._makeSoftMaterial('#ff70a6', { roughness: 0.22 });

        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), breadMat);
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = -0.07;
        tmpBody.add(baseRing);

        // 실제 도넛처럼 아이싱이 몽글몽글 흘러내리는 드리즐 스캘럽 조형
        const icingGeo = new THREE.TorusGeometry(0.41, 0.149, 28, 64);
        const iPos = icingGeo.attributes.position;
        for (let i = 0; i < iPos.count; i++) {
          const ix = iPos.getX(i);
          const iy = iPos.getY(i);
          let iz = iPos.getZ(i);
          const az = Math.atan2(iy, ix);
          const rXY = Math.hypot(ix, iy);
          if (iz > 0 && Math.abs(rXY - 0.41) > 0.06) {
            const drip = (Math.sin(az * 7.0) * 0.5 + 0.5) * 0.042;
            iz += drip;
          }
          iPos.setZ(i, iz);
        }
        icingGeo.computeVertexNormals();
        const topIcing = new THREE.Mesh(icingGeo, icingMat);
        topIcing.rotation.x = Math.PI / 2;
        topIcing.scale.set(1, 1, 0.56);
        topIcing.position.y = -0.01;
        tmpBody.add(topIcing);

        const spColors = ['#ffd166', '#70d6ff', '#ffffff', '#9bf6ff'];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const sp = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.018, 0.05, 8, 12),
            this._makeSoftMaterial(spColors[i % spColors.length], { roughness: 0.24 })
          );
          sp.position.set(Math.cos(a) * 0.41, 0.082, Math.sin(a) * 0.41);
          sp.rotation.set(Math.PI / 2, 0, a + 0.6);
          tmpBody.add(sp);
        }

      } else if (fl === 'starring') {
        // 반투명 하늘빛 튜브 안에 노란 별들이 콕콕 박힌 감성 별빛 튜브!
        const clearTubeMat = new THREE.MeshStandardMaterial({
          color: '#b8f7ff',
          emissive: '#38bdf8',
          emissiveIntensity: 0.22,
          roughness: 0.12,
          metalness: 0.05,
          transparent: true,
          opacity: 0.62
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(clearTubeMat, null, { opalStrength: 0.36, shadowFloor: 0.70 });
        }
        const starMat = this._makeSoftMaterial('#ffd166', { roughness: 0.24 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), clearTubeMat);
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
        const tankMat = this._makeSoftMaterial('#ffd166', { roughness: 0.30 });
        const valveMat = this._makeSoftMaterial('#adb5bd', { roughness: 0.34 });
        const finMat = this._makeSoftMaterial('#4ecdc4', { roughness: 0.28 });

        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.25, 18, 24), tankMat);
        tank.position.set(0, 0.06, -0.35);
        tmpBody.add(tank);

        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 16), valveMat);
        valve.position.set(0, 0.27, -0.35);
        tmpBody.add(valve);

        const blade = new THREE.Mesh(new THREE.SphereGeometry(0.125, 22, 16), finMat);
        blade.scale.set(0.92, 0.22, 1.65);
        blade.position.set(0, -0.01, 0.13);
        tmpFin.add(blade);
        [-1, 1].forEach(side => {
          const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.24, 8, 12), tankMat);
          rib.rotation.x = Math.PI / 2;
          rib.rotation.z = side * -0.10;
          rib.position.set(side * 0.095, 0.005, 0.12);
          tmpFin.add(rib);
        });

      } else if (fl === 'shellbag') {
        const shellMat = this._makeSoftMaterial('#ff9ebb', { roughness: 0.32 });
        const strapMat = this._makeSoftMaterial('#fff1e6');

        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.21, 28, 22), shellMat);
        shell.scale.set(1.1, 1.0, 0.55);
        shell.position.set(0, 0.05, -0.34);
        tmpBody.add(shell);

        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.024, 14, 36), strapMat);
        strap.rotation.y = Math.PI / 4;
        strap.rotation.x = 0.6;
        tmpBody.add(strap);

      } else if (fl === 'frogring') {
        // 개구리 연잎튜브: 초록 개구리 튜브 정면에 왕눈이 개구리 얼굴과 안구 광점, 분홍 볼, 뒤쪽 연꽃 장식!
        const frogGreen = this._makeSoftMaterial('#5ec972', { roughness: 0.24 });
        const bellyMat = this._makeSoftMaterial('#e9fce9', { roughness: 0.24 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.20 });
        const pupilMat = this._makeSoftMaterial('#222831', { roughness: 0.20 });
        const blushMat = this._makeSoftMaterial('#ff9ebb', { roughness: 0.28 });

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), frogGreen);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const bellyRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.11, 24, 64), bellyMat);
        bellyRing.rotation.x = Math.PI / 2;
        bellyRing.position.y = -0.10;
        tmpBody.add(bellyRing);

        const fHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 26, 22), frogGreen);
        fHead.scale.set(1.25, 0.9, 1.0);
        fHead.position.set(0, 0.10, 0.44);
        tmpBody.add(fHead);

        [-1, 1].forEach(dir => {
          const bump = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 16), frogGreen);
          bump.position.set(dir * 0.11, 0.22, 0.45);
          tmpBody.add(bump);

          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), whiteMat);
          eye.position.set(dir * 0.11, 0.225, 0.48);
          tmpBody.add(eye);

          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.030, 14, 12), pupilMat);
          pupil.position.set(dir * 0.11, 0.225, 0.525);
          tmpBody.add(pupil);

          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), whiteMat);
          shine.position.set(dir * 0.104, 0.236, 0.551);
          tmpBody.add(shine);

          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), blushMat);
          cheek.scale.set(1.2, 0.7, 0.5);
          cheek.position.set(dir * 0.15, 0.11, 0.56);
          tmpBody.add(cheek);
        });

        // 뒤쪽 연꽃 포인트
        const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 16), blushMat);
        lotus.scale.set(1.2, 0.65, 1.2);
        lotus.position.set(0, 0.08, -0.42);
        tmpBody.add(lotus);

      } else if (fl === 'flamingo') {
        // 핑크 홍학튜브: 우아하게 솟은 목과 귀여운 홍학 얼굴, 안구 광점·볼터치, 양옆 날개 깃털!
        const pinkMat = this._makeSoftMaterial('#ff8fab', { roughness: 0.24 });
        const wingMat = this._makeSoftMaterial('#ffb3c6', { roughness: 0.26 });
        const beakMat = this._makeSoftMaterial('#fff8fb', { roughness: 0.24 });
        const tipMat = this._makeSoftMaterial('#222831', { roughness: 0.20 });

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), pinkMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 16, 20), pinkMat);
        neck.position.set(0, 0.16, 0.44);
        neck.rotation.x = -0.18;
        tmpBody.add(neck);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 22, 20), pinkMat);
        head.position.set(0, 0.31, 0.47);
        tmpBody.add(head);

        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.12, 18), beakMat);
        beak.position.set(0, 0.28, 0.56);
        beak.rotation.x = Math.PI * 0.58;
        tmpBody.add(beak);

        const beakTip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.055, 16), tipMat);
        beakTip.position.set(0, 0.26, 0.60);
        beakTip.rotation.x = Math.PI * 0.65;
        tmpBody.add(beakTip);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), tipMat);
          eye.position.set(dir * 0.068, 0.32, 0.52);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), beakMat);
          shine.position.set(dir * 0.064, 0.328, 0.538);
          tmpBody.add(eye, shine);

          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), wingMat);
          wing.scale.set(0.45, 0.72, 1.45);
          wing.position.set(dir * 0.48, 0.01, -0.04);
          tmpBody.add(wing);
        });

      } else if (fl === 'axolotl') {
        // 우파루파 튜브: 파스텔 핑크 튜브에 양옆 3쌍의 분홍 아가미 뿔과 초롱초롱 광점 눈, 볼터치!
        const bodyMat = this._makeSoftMaterial('#ffc8dd', { roughness: 0.24 });
        const gillMat = this._makeSoftMaterial('#ff5d8f', { roughness: 0.28 });
        const eyeMat = this._makeSoftMaterial('#2b2d42', { roughness: 0.20 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.20 });

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 32, 64), bodyMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 26, 22), bodyMat);
        head.scale.set(1.28, 0.88, 1.02);
        head.position.set(0, 0.11, 0.44);
        tmpBody.add(head);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 14), eyeMat);
          eye.position.set(dir * 0.10, 0.15, 0.58);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 10), whiteMat);
          shine.position.set(dir * 0.095, 0.16, 0.604);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), gillMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.145, 0.11, 0.56);
          tmpBody.add(eye, shine, cheek);

          [-0.06, 0.02, 0.10].forEach((gy, gi) => {
            const gill = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.075, 10, 14), gillMat);
            gill.position.set(dir * 0.23, 0.13 + gy, 0.43 - gi * 0.02);
            gill.rotation.z = -dir * (1.1 - gi * 0.25);
            tmpBody.add(gill);
          });
        });

        const tailFin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), gillMat);
        tailFin.scale.set(0.35, 0.85, 1.45);
        tailFin.position.set(0, 0.04, -0.48);
        tmpBody.add(tailFin);

      } else if (fl === 'frogfins') {
        // 개구리 물갈퀴팩: 등에 메는 동그란 왕눈이 개구리 배낭(안구 광점+볼터치) + 양발 초록 물갈퀴 오리발!
        const frogGreen = this._makeSoftMaterial('#5ec972', { roughness: 0.30 });
        const bellyMat = this._makeSoftMaterial('#e9fce9', { roughness: 0.30 });
        const whiteMat = this._makeSoftMaterial('#ffffff', { roughness: 0.22 });
        const pupilMat = this._makeSoftMaterial('#222831', { roughness: 0.20 });
        const yellowMat = this._makeSoftMaterial('#ffd166', { roughness: 0.28 });
        const blushMat = this._makeSoftMaterial('#ff9ebb', { roughness: 0.30 });

        const pack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 22), frogGreen);
        pack.scale.set(1.08, 1.0, 0.58);
        pack.position.set(0, 0.07, -0.33);
        tmpBody.add(pack);

        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 18), bellyMat);
        belly.scale.set(1.05, 0.9, 0.35);
        belly.position.set(0, 0.03, -0.42);
        tmpBody.add(belly);

        [-1, 1].forEach(dir => {
          const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 16), frogGreen);
          eyeBump.position.set(dir * 0.11, 0.26, -0.34);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.050, 16, 14), whiteMat);
          eye.position.set(dir * 0.11, 0.265, -0.37);
          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), pupilMat);
          pupil.position.set(dir * 0.11, 0.265, -0.41);
          const shine = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), whiteMat);
          shine.position.set(dir * 0.105, 0.275, -0.432);
          const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), blushMat);
          cheek.scale.set(1.2, 0.7, 0.45);
          cheek.position.set(dir * 0.16, 0.16, -0.43);
          tmpBody.add(eyeBump, eye, pupil, shine, cheek);
        });

        // 양발 개구리 물갈퀴 오리발
        const blade = new THREE.Mesh(new THREE.SphereGeometry(0.13, 22, 16), frogGreen);
        blade.scale.set(1.05, 0.22, 1.68);
        blade.position.set(0, -0.01, 0.13);
        tmpFin.add(blade);
        [-1, 0, 1].forEach(side => {
          const toe = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), yellowMat);
          toe.position.set(side * 0.075, 0.0, 0.31 - Math.abs(side) * 0.02);
          tmpFin.add(toe);
        });

      } else if (fl === 'clamfloat') {
        // 진주조개 플로트: 등 뒤에서 영롱하게 빛나는 대형 파스텔 조개와 진주 구슬!
        const shellMat = this._makeSoftMaterial('#ffb3c6', { roughness: 0.32 });
        const innerMat = this._makeSoftMaterial('#fff0f5', { roughness: 0.26 });
        const pearlMat = new THREE.MeshStandardMaterial({
          color: '#fffdf7',
          emissive: '#fbcfe8',
          emissiveIntensity: 0.26,
          roughness: 0.12,
          metalness: 0.06
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(pearlMat, null, { opalStrength: 0.38, shadowFloor: 0.74 });
        }

        const backShell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 30, 22), shellMat);
        backShell.scale.set(1.18, 1.08, 0.38);
        backShell.position.set(0, 0.10, -0.34);
        tmpBody.add(backShell);

        const innerShell = new THREE.Mesh(new THREE.SphereGeometry(0.23, 26, 20), innerMat);
        innerShell.scale.set(1.12, 1.02, 0.32);
        innerShell.position.set(0, 0.09, -0.38);
        tmpBody.add(innerShell);

        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 22), pearlMat);
        pearl.position.set(0, 0.06, -0.44);
        tmpBody.add(pearl);

      } else if (fl === 'angelwings') {
        // 아기천사 날개: 등 뒤에서 포근하게 퍼지는 순백색 진주 오팔 3단 날개와 황금 별장식!
        const featherMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: '#f8fafc',
          emissiveIntensity: 0.16,
          roughness: 0.18,
          metalness: 0.02
        });
        if (window.Game && typeof window.Game.applyOpalIridescentShader === 'function') {
          window.Game.applyOpalIridescentShader(featherMat, null, { opalStrength: 0.28, shadowFloor: 0.78 });
        }
        const goldMat = this._makeSoftMaterial('#ffd166', { roughness: 0.18 });

        const centerStar = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 16), goldMat);
        centerStar.position.set(0, 0.14, -0.31);
        tmpBody.add(centerStar);

        [-1, 1].forEach(dir => {
          [0, 1, 2].forEach(tier => {
            const feather = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 - tier * 0.01, 0.22 - tier * 0.04, 18, 24), featherMat);
            feather.scale.set(1.0, 1.0, 0.38);
            feather.position.set(dir * (0.22 + tier * 0.04), 0.19 - tier * 0.09, -0.31);
            feather.rotation.set(0.10, -dir * 0.26, dir * (0.95 + tier * 0.25));
            tmpBody.add(feather);
          });
        });
      }

      const bodyEntries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmpBody)
        : tmpBody.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      const finEntries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmpFin)
        : tmpFin.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      tpl = { bodyEntries, finEntries };
      _sharedFloatieTemplateCache.set(flKey, tpl);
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

  // 4가지 교감 아이콘(1.손흔들기 / 2.하트발사 / 3.만세스핀점프 / 4.말랑율동) 전용 전신 액션 트리거!
  triggerEmote(type = 'wave', duration = 2.5) {
    this.emoteType = type || 'wave';
    this.emoteDuration = Math.max(0.5, duration);
    this.emoteTimer = this.emoteDuration;
    this.waveTimer = this.emoteType === 'wave' ? this.emoteDuration : 0;
    this.happyTimer = this.emoteDuration;
    this.expression = (this.emoteType === 'wave' || this.emoteType === 'dance') ? 'happy' : 'joy';
    this._syncExpressionTexture();
  }

  // 사람들과 반갑게 교류할 때 오른손을 높이 들어 흔드는 귀여운 인사 동작!
  triggerWave(duration = 2.2) {
    this.triggerEmote('wave', duration);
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
    const next = style || 'breaststroke';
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
      const isFullHat = FULL_CROWN_HATS.includes(this.config.headgear);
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
      turnRoll = 0.0,
      verticalPitch = 0.0,
      swimStyle = this.swimStyle
    } = {}
  ) {
    if (swimStyle && swimStyle !== this.swimStyle) {
      this.setSwimStyle(swimStyle, false);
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
      const sway = Math.sin(idleT * 0.75);
      const isLandChairSit = !isUnderwater;
      const targetSitY = isLandChairSit ? 0.0 : (0.05 + Math.sin(idleT * 1.1) * 0.028);
      const targetSitZ = isLandChairSit ? 0.02 : 0.0;
      const targetReclineX = isLandChairSit ? -0.18 : -0.08;
      this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, targetSitY, 10);
      this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, targetSitZ, 10);
      this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, targetReclineX, 8);
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 7);
      this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, sway * (isLandChairSit ? 0.025 : 0.045), 7);
      this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, (isLandChairSit ? 0.12 : 0) + Math.sin(idleT * 0.6) * 0.045, 7);
      this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, Math.sin(idleT * 0.45) * (isLandChairSit ? 0.06 : 0), 7);

      const legSitX = isLandChairSit ? -1.26 : -1.32;
      this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, legSitX, 8);
      this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, legSitX, 8);
      this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, -0.12, 8);
      this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, 0.12, 8);
      lKneeX = isLandChairSit ? 0.62 : 0.48;
      rKneeX = isLandChairSit ? 0.62 : 0.48;
      lFootX = 0.18; rFootX = 0.18;

      const sitArmZ = hasRingFloatie ? 0.72 : 0.20;
      const sitArmX = hasRingFloatie ? -0.34 : -0.28;
      this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, sitArmX + Math.sin(idleT * 0.9) * 0.05, 8);
      this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, sitArmX - Math.sin(idleT * 0.9) * 0.05, 8);
      this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, 0, 8);
      this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, 0, 8);
      this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -sitArmZ, 8);
      this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, sitArmZ, 8);
      lElbowX = hasRingFloatie ? -0.36 : -0.28;
      rElbowX = hasRingFloatie ? -0.36 : -0.28;
      if (hasRingFloatie) {
        lElbowZ = -0.14;
        rElbowZ = 0.14;
      }

      const breath = 1 + Math.sin(idleT * 1.0) * 0.015;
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

      const squash = lerp(1 + Math.sin(idleT * 1.1) * 0.01, 1 + Math.sin(w * 2) * 0.024, m);
      this.bodyPivot.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

      const targetBodyX = m * 0.095 + this.swimBlend * 0.45;
      const targetBodyZ = lerp(0, Math.sin(w) * 0.045, m) + this.smoothTurnRoll * 0.36;
      this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, targetBodyX, 15);
      this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, Math.sin(w) * 0.07 * m, 15);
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
      this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, baseArmX + lerp(-Math.sin(idleT * 0.9) * 0.05, armSwingX, m), 18);
      this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, hasRingFloatie ? -0.14 : 0, 14);
      this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, hasRingFloatie ? 0.14 : 0, 14);
      this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, -restArmZ - Math.sin(idleT * 0.8) * 0.02, 14);
      this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, restArmZ + Math.sin(idleT * 0.8) * 0.02, 14);
      const baseElbowBend = hasRingFloatie ? -0.32 : -0.14;
      lElbowX = baseElbowBend - Math.max(0, sinW) * (hasRingFloatie ? 0.18 : 0.28) * m;
      rElbowX = baseElbowBend - Math.max(0, -sinW) * (hasRingFloatie ? 0.18 : 0.28) * m;
      if (hasRingFloatie) {
        lElbowZ = -0.16;
        rElbowZ = 0.16;
      }
      this.blobShadow.visible = this._crowdLODTier < 2;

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

      if (this.swimStyle === 'backfloat') {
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

      } else if (this.swimStyle === 'freestyle') {
        // [3. 자유형 크롤 유영 자세]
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

      } else {
        // [4. 기본: 정통 4박자 평영(개구리 헤엄) 자세]
        // 제자리에서도 엎드려 양손으로 가슴 앞 물을 가르는 평영 부유 자세를 취하며, 이동·시연 시 4박자 개구리 헤엄!
        const u = ((s * 0.34) % 1 + 1) % 1;

        const pullBell = u < 0.34 ? Math.sin((u / 0.34) * Math.PI) : 0;
        const tuckBell = (u >= 0.22 && u < 0.56) ? Math.sin(((u - 0.22) / 0.34) * Math.PI) : 0;
        const legLoad = (u >= 0.30 && u < 0.62) ? Math.sin(((u - 0.30) / 0.32) * Math.PI) : 0;
        const kickWhip = (u >= 0.52 && u < 0.80) ? Math.sin(((u - 0.52) / 0.28) * Math.PI) : 0;
        const glidePhase = u >= 0.74 ? smoothstep(0.74, 0.86, u) * (1 - smoothstep(0.95, 1.0, u) * 0.2) : 0;

        this.currentStrokeSurge = Math.max(pullBell * 0.45, kickWhip * 1.0, glidePhase * 0.35) * m;

        const surgeZ = (kickWhip * 0.11 + glidePhase * 0.05 - legLoad * 0.04) * sm;
        const breathLiftY = (pullBell * 0.085 - kickWhip * 0.03) * sm;
        this.bodyPivot.position.y = dampRot(this.bodyPivot.position.y, 0.21 + floatBob * (1 - sm * 0.45) + breathLiftY, 9);
        this.bodyPivot.position.z = dampRot(this.bodyPivot.position.z, surgeZ, 9.5);

        const idlePitch = surfLift > 0 ? 0.50 : 0.68;
        const basePitch = surfLift > 0 ? 0.64 : 0.94;
        const dynamicPitch = basePitch - pullBell * 0.22 + kickWhip * 0.08 + glidePhase * 0.05;
        const swimTilt = lerp(idlePitch, dynamicPitch, sm) + this.smoothVertPitch * 0.45;
        this.bodyPivot.rotation.x = dampRot(this.bodyPivot.rotation.x, swimTilt, 10.5);
        this.bodyPivot.rotation.y = dampRot(this.bodyPivot.rotation.y, 0, 8);
        this.bodyPivot.rotation.z = dampRot(this.bodyPivot.rotation.z, this.smoothTurnRoll * 0.68 + Math.sin(idleT * 0.6) * 0.03, 8);

        const headBreathLift = pullBell * 0.22 * sm;
        this.headGroup.rotation.x = dampRot(this.headGroup.rotation.x, -swimTilt * (0.68 + surfLift * 0.24) + headBreathLift, 8.5);
        this.headGroup.rotation.y = dampRot(this.headGroup.rotation.y, -this.smoothTurnRoll * 0.28, 7.5);

        const activeArmX = -2.56 + pullBell * 1.48 + tuckBell * 0.68;
        const activeArmSpread = -0.16 + pullBell * 0.98 + tuckBell * 0.06;
        const activeElbowX = -0.10 - pullBell * 0.62 - tuckBell * 0.88;
        const activeHandX = pullBell * 0.42 - tuckBell * 0.18;

        const breastIdleArmX = -1.52 + Math.cos(scullPhase) * 0.22;
        const breastIdleSpread = 0.36 + Math.sin(scullPhase) * 0.22;
        this.leftArmPivot.rotation.x = dampRot(this.leftArmPivot.rotation.x, lerp(breastIdleArmX, activeArmX, sm), 12);
        this.rightArmPivot.rotation.x = dampRot(this.rightArmPivot.rotation.x, lerp(breastIdleArmX, activeArmX, sm), 12);
        this.leftArmPivot.rotation.y = dampRot(this.leftArmPivot.rotation.y, lerp(idleArmY_L, -pullBell * 0.28, sm), 10);
        this.rightArmPivot.rotation.y = dampRot(this.rightArmPivot.rotation.y, lerp(idleArmY_R, pullBell * 0.28, sm), 10);
        this.leftArmPivot.rotation.z = dampRot(this.leftArmPivot.rotation.z, lerp(-breastIdleSpread, -activeArmSpread, sm), 12);
        this.rightArmPivot.rotation.z = dampRot(this.rightArmPivot.rotation.z, lerp(breastIdleSpread, activeArmSpread, sm), 12);

        lElbowX = lerp(idleElbow, activeElbowX, sm);
        rElbowX = lerp(idleElbow, activeElbowX, sm);
        lElbowZ = -tuckBell * 0.28 * sm;
        rElbowZ = tuckBell * 0.28 * sm;
        lHandX = activeHandX * sm;
        rHandX = activeHandX * sm;
        lHandZ = lerp(idleHandZ_L, -pullBell * 0.25, sm);
        rHandZ = lerp(idleHandZ_R, pullBell * 0.25, sm);

        const activeThighX = 0.14 - legLoad * 0.68 + kickWhip * 0.16;
        const activeLegSpread = 0.03 + legLoad * 0.26 + kickWhip * 0.44;
        const activeKneeX = 0.06 + legLoad * 1.02 + kickWhip * 0.22;
        const activeFootX = 0.40 - legLoad * 0.68 + kickWhip * 0.12;

        const frogIdleWave = 0.5 + 0.5 * Math.sin(idleT * 1.5);
        this.leftLegPivot.rotation.x = dampRot(this.leftLegPivot.rotation.x, lerp(-0.18 * frogIdleWave, activeThighX, sm), 13);
        this.rightLegPivot.rotation.x = dampRot(this.rightLegPivot.rotation.x, lerp(-0.18 * frogIdleWave, activeThighX, sm), 13);
        this.leftLegPivot.rotation.z = dampRot(this.leftLegPivot.rotation.z, lerp(-0.16 - frogIdleWave * 0.12, -activeLegSpread, sm), 12);
        this.rightLegPivot.rotation.z = dampRot(this.rightLegPivot.rotation.z, lerp(0.16 + frogIdleWave * 0.12, activeLegSpread, sm), 12);

        lKneeX = lerp(0.36 + frogIdleWave * 0.28, activeKneeX, sm);
        rKneeX = lerp(0.36 + frogIdleWave * 0.28, activeKneeX, sm);
        lFootX = lerp(idleFootL, activeFootX, sm);
        rFootX = lerp(idleFootR, activeFootX, sm);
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
      this.floatieGroup.visible = !(isResting && !isUnderwater);
      const flWobbleX = this.swimBlend * Math.sin(idleT * 1.8) * 0.055;
      const flWobbleZ = this.swimBlend * Math.cos(idleT * 1.4) * 0.045;
      this.floatieGroup.rotation.x = dampRot(this.floatieGroup.rotation.x, flWobbleX, 7);
      this.floatieGroup.rotation.z = dampRot(this.floatieGroup.rotation.z, flWobbleZ, 7);
    }

    // 4가지 소셜 아이콘별 완전히 구별되는 전신 안무! (1:손인사 / 2:하트키스발사 / 3:만세별점프스핀 / 4:스텝터치율동)
    const activeEmote = this.emoteTimer > 0 ? (this.emoteType || 'wave') : (this.waveTimer > 0 ? 'wave' : null);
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
    case 'eye_bean': return `<ellipse cx="25" cy="30.5" rx="6.0" ry="2.5" fill="#523a32"/><ellipse cx="55" cy="30.5" rx="6.0" ry="2.5" fill="#523a32"/><ellipse cx="26" cy="43.5" rx="8.0" ry="9.2" fill="#211715"/><ellipse cx="54" cy="43.5" rx="8.0" ry="9.2" fill="#211715"/><circle cx="23.4" cy="40.2" r="2.8" fill="#fff"/><circle cx="51.4" cy="40.2" r="2.8" fill="#fff"/>`;
    case 'eye_cool': return `<ellipse cx="26" cy="43" rx="11.2" ry="8.2" fill="#faf5ef"/><ellipse cx="54" cy="43" rx="11.2" ry="8.2" fill="#faf5ef"/><circle cx="26" cy="43.2" r="7.8" fill="#394757"/><circle cx="54" cy="43.2" r="7.8" fill="#394757"/><circle cx="26" cy="43.2" r="3.7" fill="#1e252e"/><circle cx="54" cy="43.2" r="3.7" fill="#1e252e"/><circle cx="23.2" cy="40.6" r="2.4" fill="#fff"/><circle cx="51.2" cy="40.6" r="2.4" fill="#fff"/><path d="M15 39 Q26 33 37 39 M43 39 Q54 33 65 39" stroke="#5c4038" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case 'eye_smile': return `<ellipse cx="26" cy="43" rx="11.2" ry="9.8" fill="#fbf7f2"/><ellipse cx="54" cy="43" rx="11.2" ry="9.8" fill="#fbf7f2"/><circle cx="26" cy="43.5" r="8.6" fill="#6b4033"/><circle cx="54" cy="43.5" r="8.6" fill="#6b4033"/><circle cx="26" cy="44.4" r="6.2" fill="#8c5846"/><circle cx="54" cy="44.4" r="6.2" fill="#8c5846"/><circle cx="26" cy="43.5" r="4.0" fill="#331c15"/><circle cx="54" cy="43.5" r="4.0" fill="#331c15"/><ellipse cx="23" cy="40.2" rx="3.1" ry="2.2" fill="#fff"/><ellipse cx="51" cy="40.2" rx="3.1" ry="2.2" fill="#fff"/>`;
    case 'eye_dreamy': return `<ellipse cx="26" cy="43.5" rx="11.0" ry="8.6" fill="#faf5ef"/><ellipse cx="54" cy="43.5" rx="11.0" ry="8.6" fill="#faf5ef"/><circle cx="26" cy="44.2" r="7.6" fill="#465c69"/><circle cx="54" cy="44.2" r="7.6" fill="#465c69"/><circle cx="26" cy="44.2" r="3.6" fill="#223038"/><circle cx="54" cy="44.2" r="3.6" fill="#223038"/><circle cx="23.4" cy="41.8" r="2.3" fill="#fff"/><circle cx="51.4" cy="41.8" r="2.3" fill="#fff"/><path d="M15 39.5 Q26 37.5 37 39.5 M43 39.5 Q54 37.5 65 39.5" stroke="#5c4038" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    case 'eye_starry': return `<ellipse cx="25" cy="30.5" rx="6.0" ry="2.5" fill="#523a32"/><ellipse cx="55" cy="30.5" rx="6.0" ry="2.5" fill="#523a32"/><ellipse cx="26" cy="43.5" rx="9.0" ry="9.6" fill="#2b1d21"/><ellipse cx="54" cy="43.5" rx="9.0" ry="9.6" fill="#2b1d21"/><ellipse cx="26" cy="46.2" rx="6.2" ry="4.0" fill="#634148"/><ellipse cx="54" cy="46.2" rx="6.2" ry="4.0" fill="#634148"/><ellipse cx="23.2" cy="40.2" rx="3.0" ry="2.3" fill="#fff"/><ellipse cx="51.2" cy="40.2" rx="3.0" ry="2.3" fill="#fff"/><circle cx="29.2" cy="46.5" r="1.6" fill="#fff"/><circle cx="57.2" cy="46.5" r="1.6" fill="#fff"/>`;
    default: return '';
  }
}

function _thumbHair(style, hair, skin) {
  const cap = `<path d="M15 45 Q13 14 40 13 Q67 14 65 45 Q61 24 40 23 Q19 24 15 45 Z" fill="${hair}"/>`;
  const softBangs = `<path d="M19 27 Q22 17 40 16 Q58 17 61 27 L58 34 L53 26 L48 34 L42 33 L40 26 L36 34 L29 33 L26 26 L21 34 Z" fill="${hair}"/>`;
  const partedBangs = `<path d="M17 35 Q20 16 40 15 Q60 16 63 35 Q55 24 41 21 Q27 24 17 35 Z" fill="${hair}"/>`;
  const back = {
    leafcut: `<path d="M15 40 Q13 52 21 56 L22 40 Z M65 40 Q67 52 59 56 L58 40 Z" fill="${hair}"/>`,
    boycut: `<path d="M16 40 Q15 49 21 52 L22 40 Z M64 40 Q65 49 59 52 L58 40 Z" fill="${hair}"/>`,
    surfcut: `<path d="M19 26 Q38 12 61 23 Q50 26 34 29 Z" fill="${hair}"/>`,
    fluffy: `<circle cx="16" cy="38" r="8" fill="${hair}"/><circle cx="64" cy="38" r="8" fill="${hair}"/><circle cx="24" cy="20" r="8.8" fill="${hair}"/><circle cx="56" cy="20" r="8.8" fill="${hair}"/><circle cx="40" cy="14" r="9" fill="${hair}"/>`,
    wolfcut: `<path d="M14 38 L10 58 L20 55 L18 65 L26 56 L24 38 Z M66 38 L70 58 L60 55 L62 65 L54 56 L56 38 Z" fill="${hair}"/>`,
    mediumlayer: `<path d="M15 36 Q11 54 22 63 L25 40 Z M65 36 Q69 54 58 63 L55 40 Z" fill="${hair}"/>`,
    apple: `<ellipse cx="40" cy="10" rx="5.2" ry="6.8" fill="${hair}"/><circle cx="40" cy="16" r="2.8" fill="#80ed99"/>`,
    bob: `<path d="M14 35 Q12 56 23 60 L24 36 Z M66 35 Q68 56 57 60 L56 36 Z" fill="${hair}"/>`,
    dango: `<circle cx="40" cy="11" r="9" fill="${hair}"/><rect x="34" y="17" width="12" height="3.8" rx="1.9" fill="#4ea8de"/>`,
    ponytail: `<path d="M58 24 Q76 30 70 56 Q63 45 58 34 Z" fill="${hair}"/><circle cx="60" cy="25" r="4" fill="#ffd166"/>`,
    twintail: `<path d="M16 26 Q5 36 11 58 Q19 48 20 33 Z M64 26 Q75 36 69 58 Q61 48 60 33 Z" fill="${hair}"/><circle cx="19" cy="29" r="3.2" fill="#ff8fab"/><circle cx="61" cy="29" r="3.2" fill="#ff8fab"/>`,
    mermaid: `<path d="M14 35 Q8 60 20 73 L26 40 Z M66 35 Q72 60 60 73 L54 40 Z" fill="${hair}"/>`
  }[style] || '';
  const frontLayer = style === 'surfcut' ? '' : (style === 'leafcut' ? partedBangs : softBangs);
  return back + _thumbFace(skin) + cap + frontLayer;
}

function _thumbOutfit(id) {
  const shirt = (fill, extra) => `<path d="M22 22 L32 16 Q40 22 48 16 L58 22 L66 34 L58 38 L58 66 L22 66 L22 38 L14 34 Z" fill="${fill}" stroke="rgba(0,0,0,0.12)" stroke-width="1.5"/>` + (extra || '');
  switch (id) {
    case 'marine': return shirt('#ffffff', `<rect x="22" y="30" width="36" height="5" fill="#4ea8de"/><rect x="22" y="41" width="36" height="5" fill="#4ea8de"/><rect x="22" y="52" width="36" height="5" fill="#4ea8de"/>`);
    case 'rashguard': return shirt('#2b4c7e', `<rect x="14" y="32" width="52" height="8" fill="#5ce1c6"/><circle cx="40" cy="52" r="5" fill="#ffd166"/>`);
    case 'sharkhood': return `<path d="M40 8 L46 22 L34 22 Z" fill="#5aa9e6"/>` + shirt('#7cc4ef', `<ellipse cx="40" cy="48" rx="11" ry="16" fill="#f4fbff"/>`);
    case 'overalls': return shirt('#ffffff', `<path d="M24 40 L56 40 L58 66 L22 66 Z" fill="#ffd23f"/><rect x="28" y="22" width="5" height="20" fill="#ffd23f"/><rect x="47" y="22" width="5" height="20" fill="#ffd23f"/><rect x="34" y="46" width="12" height="8" rx="2" fill="#f4a300"/>`);
    case 'diver': return shirt('#355070', `<rect x="34" y="18" width="12" height="48" fill="#ffd166"/><rect x="39" y="22" width="2" height="30" fill="#fff"/>`);
    case 'aloha': return shirt('#56cfe1', `<circle cx="30" cy="34" r="5" fill="#fff3b0"/><circle cx="50" cy="48" r="5" fill="#ff9ebb"/><circle cx="32" cy="56" r="4" fill="#fff"/><path d="M48 26 Q52 32 56 28" stroke="#2d6a4f" stroke-width="3" fill="none"/>`);
    case 'sailor': return shirt('#ffffff', `<path d="M30 17 L40 32 L50 17 L58 22 L50 34 L30 34 L22 22 Z" fill="#2b59c3"/><path d="M36 34 L44 34 L40 42 Z" fill="#ff5964"/>`);
    case 'melon': return shirt('#80ed99', `<circle cx="30" cy="32" r="3.5" fill="#fff"/><circle cx="48" cy="38" r="3.5" fill="#fff"/><circle cx="34" cy="50" r="3.5" fill="#fff"/><circle cx="50" cy="58" r="3.5" fill="#fff"/>`);
    case 'cherry': return shirt('#ffe5ec', `<circle cx="34" cy="42" r="4" fill="#ff4d6d"/><circle cx="42" cy="44" r="4" fill="#ff4d6d"/><path d="M34 38 L38 30 L42 40" stroke="#52b788" stroke-width="2" fill="none"/>`);
    case 'jellysuit': return shirt('#e0aaff', `<path d="M22 60 Q28 66 34 60 Q40 66 46 60 Q52 66 58 60 L58 66 L22 66 Z" fill="#ffc6ff"/><circle cx="32" cy="40" r="3" fill="#fff"/><circle cx="48" cy="40" r="3" fill="#fff"/>`);
    case 'pearlresort': return shirt('#f7f3ff', `<rect x="38" y="20" width="4" height="26" fill="#9b8cff"/><circle cx="28" cy="50" r="3" fill="#fff" stroke="#e0d4ff"/><circle cx="36" cy="50" r="3" fill="#fff" stroke="#e0d4ff"/><circle cx="44" cy="50" r="3" fill="#fff" stroke="#e0d4ff"/><circle cx="52" cy="50" r="3" fill="#fff" stroke="#e0d4ff"/>`);
    case 'auroradress': return shirt('#c6b8ff', `<path d="M22 34 Q32 28 40 34 Q48 40 58 34" stroke="#a0f0ff" stroke-width="4" fill="none"/><path d="M22 50 Q32 44 40 50 Q48 56 58 50" stroke="#ffc6e8" stroke-width="4" fill="none"/>`);
    case 'frogsuit': return shirt('#6ad47d', `<ellipse cx="40" cy="48" rx="12" ry="15" fill="#f2fce8"/><circle cx="31" cy="28" r="2.8" fill="#ffda66"/><circle cx="49" cy="28" r="2.8" fill="#ffda66"/><circle cx="40" cy="49" r="5" fill="#53b868"/><circle cx="35" cy="42" r="2.2" fill="#53b868"/><circle cx="40" cy="40" r="2.2" fill="#53b868"/><circle cx="45" cy="42" r="2.2" fill="#53b868"/>`);
    case 'ducksuit': return shirt('#ffe45e', `<ellipse cx="40" cy="49" rx="12" ry="14" fill="#fff9db"/><circle cx="28" cy="24" r="4" fill="#fff"/><circle cx="36" cy="24" r="4" fill="#fff"/><circle cx="44" cy="24" r="4" fill="#fff"/><circle cx="52" cy="24" r="4" fill="#fff"/><ellipse cx="36" cy="31" rx="4" ry="2.5" fill="#ff922b"/><ellipse cx="44" cy="31" rx="4" ry="2.5" fill="#ff922b"/>`);
    case 'penguin': return shirt('#344966', `<ellipse cx="40" cy="49" rx="11" ry="16" fill="#f8fbff"/><polygon points="33,27 40,31 33,35" fill="#ffd166"/><polygon points="47,27 40,31 47,35" fill="#ffd166"/><circle cx="40" cy="31" r="2.2" fill="#ff9f1c"/>`);
    case 'bunny': return shirt('#ffc8dd', `<ellipse cx="40" cy="48" rx="11" ry="15" fill="#fff5f8"/><polygon points="36,44 44,44 40,56" fill="#ff922b"/><ellipse cx="38" cy="42" rx="3" ry="1.8" fill="#52b788"/><ellipse cx="42" cy="42" rx="3" ry="1.8" fill="#52b788"/>`);
    case 'sealsuit': return shirt('#f2f7fc', `<rect x="22" y="23" width="36" height="8" rx="4" fill="#72ddf7"/><circle cx="30" cy="27" r="1.8" fill="#fff"/><circle cx="40" cy="27" r="1.8" fill="#fff"/><circle cx="50" cy="27" r="1.8" fill="#fff"/><ellipse cx="40" cy="50" rx="12" ry="13" fill="#ffffff"/>`);
    case 'starmermaid': return shirt('#7ae7c7', `<circle cx="34" cy="34" r="5.5" fill="#ff9ebb"/><circle cx="46" cy="34" r="5.5" fill="#ff9ebb"/><circle cx="40" cy="34" r="2.5" fill="#fffcf2"/><path d="M22 58 Q31 66 40 58 Q49 66 58 58 L58 66 L22 66 Z" fill="#ffd6e0"/>`);
    default: return shirt('#eeeeee');
  }
}

function _thumbHeadgear(id) {
  const head = `<circle cx="40" cy="50" r="20" fill="#f3e3d3" opacity="0.55"/>`;
  switch (id) {
    case 'none': return `<circle cx="40" cy="40" r="18" fill="none" stroke="#c9bba8" stroke-width="4"/><line x1="28" y1="52" x2="52" y2="28" stroke="#c9bba8" stroke-width="4" stroke-linecap="round"/>`;
    case 'goggles': return head + `<rect x="14" y="36" width="52" height="6" rx="3" fill="#ffd166"/><circle cx="31" cy="39" r="9" fill="#90e0ef" stroke="#ffb703" stroke-width="3.5"/><circle cx="49" cy="39" r="9" fill="#90e0ef" stroke="#ffb703" stroke-width="3.5"/><rect x="64" y="20" width="4" height="22" rx="2" fill="#4ecdc4"/>`;
    case 'cap': return head + `<path d="M18 42 Q18 18 40 18 Q62 18 62 42 Z" fill="#4ea8de"/><path d="M40 40 L70 42 Q66 48 40 46 Z" fill="#ffffff"/><circle cx="40" cy="18" r="3" fill="#fff"/>`;
    case 'buckethat': return head + `<path d="M24 38 L28 18 L52 18 L56 38 Z" fill="#c9b28a"/><ellipse cx="40" cy="40" rx="28" ry="6" fill="#c9b28a"/><rect x="25" y="31" width="30" height="5" fill="#5c8d6b"/>`;
    case 'sharkhat': return head + `<path d="M16 44 Q16 16 40 16 Q64 16 64 44 Z" fill="#7cc4ef"/><path d="M40 4 L48 18 L34 18 Z" fill="#5aa9e6"/><path d="M18 44 L22 38 L26 44 L30 38 L34 44 L38 38 L42 44 L46 38 L50 44 L54 38 L58 44 L62 38 L62 44 Z" fill="#fff"/><circle cx="30" cy="28" r="2.5" fill="#2b2d42"/><circle cx="50" cy="28" r="2.5" fill="#2b2d42"/>`;
    case 'sprout': return head + `<rect x="38.5" y="20" width="3" height="16" fill="#57cc99"/><ellipse cx="31" cy="20" rx="10" ry="5" fill="#57cc99" transform="rotate(-20 31 20)"/><ellipse cx="49" cy="20" rx="10" ry="5" fill="#57cc99" transform="rotate(20 49 20)"/>`;
    case 'strawhat': return head + `<ellipse cx="40" cy="38" rx="32" ry="8" fill="#f4d58d"/><path d="M24 38 Q24 16 40 16 Q56 16 56 38 Z" fill="#f4d58d"/><rect x="24" y="30" width="32" height="6" fill="#ff758f"/>`;
    case 'sailorhat': return head + `<ellipse cx="40" cy="26" rx="24" ry="10" fill="#ffffff" stroke="#dde" stroke-width="1.5"/><rect x="22" y="32" width="36" height="7" rx="3" fill="#2b59c3"/><circle cx="40" cy="15" r="4" fill="#ff5964"/>`;
    case 'ribbon': return head + `<g transform="translate(27 29) rotate(-18)"><ellipse cx="-7" cy="0" rx="8" ry="5.5" fill="#ff9eb5"/><ellipse cx="7" cy="0" rx="8" ry="5.5" fill="#ff9eb5"/><circle cx="0" cy="0" r="3.8" fill="#ffe5ec"/></g>`;
    case 'crown': return head + `<ellipse cx="28" cy="28" rx="8" ry="10" fill="#ffafcc"/><ellipse cx="52" cy="28" rx="8" ry="10" fill="#ffafcc"/><ellipse cx="40" cy="24" rx="10" ry="12" fill="#ffafcc"/><circle cx="40" cy="32" r="5" fill="#fffcf2"/>`;
    case 'flower': return head + `<g transform="translate(52 28)"><circle cx="0" cy="-8" r="6" fill="#fff"/><circle cx="7.6" cy="-2.5" r="6" fill="#fff"/><circle cx="4.7" cy="6.5" r="6" fill="#fff"/><circle cx="-4.7" cy="6.5" r="6" fill="#fff"/><circle cx="-7.6" cy="-2.5" r="6" fill="#fff"/><circle r="4.5" fill="#ffd166"/></g>`;
    case 'froghat': return head + `<path d="M16 42 Q16 18 40 18 Q64 18 64 42 Z" fill="#6ad47d"/><circle cx="27" cy="18" r="8.5" fill="#6ad47d"/><circle cx="53" cy="18" r="8.5" fill="#6ad47d"/><circle cx="27" cy="18" r="6" fill="#fff"/><circle cx="53" cy="18" r="6" fill="#fff"/><circle cx="27" cy="18" r="3.2" fill="#222831"/><circle cx="53" cy="18" r="3.2" fill="#222831"/><ellipse cx="23" cy="34" rx="4" ry="2.2" fill="#ff9ebb"/><ellipse cx="57" cy="34" rx="4" ry="2.2" fill="#ff9ebb"/>`;
    case 'duckhat': return head + `<path d="M17 42 Q17 16 40 16 Q63 16 63 42 Z" fill="#ffe14d"/><ellipse cx="40" cy="35" rx="11" ry="4.5" fill="#ff922b"/><circle cx="29" cy="28" r="2.6" fill="#2b2d42"/><circle cx="51" cy="28" r="2.6" fill="#2b2d42"/><path d="M38 16 L42 8 L44 16 Z" fill="#ffe14d"/>`;
    case 'catbeanie': return head + `<polygon points="18,32 23,12 34,24" fill="#72c5de"/><polygon points="62,32 57,12 46,24" fill="#72c5de"/><polygon points="21,29 24,16 31,24" fill="#ffafcc"/><polygon points="59,29 56,16 49,24" fill="#ffafcc"/><path d="M17 42 Q17 20 40 20 Q63 20 63 42 Z" fill="#72c5de"/><rect x="16" y="36" width="48" height="7" rx="3.5" fill="#f4f8fc"/>`;
    case 'bunnyears': return head + `<ellipse cx="29" cy="19" rx="5.5" ry="14" fill="#fff8fb" stroke="#ffd6e0" stroke-width="1.2" transform="rotate(-10 29 19)"/><ellipse cx="51" cy="19" rx="5.5" ry="14" fill="#fff8fb" stroke="#ffd6e0" stroke-width="1.2" transform="rotate(10 51 19)"/><ellipse cx="29" cy="20" rx="3" ry="9.5" fill="#ff9ebb" transform="rotate(-10 29 20)"/><ellipse cx="51" cy="20" rx="3" ry="9.5" fill="#ff9ebb" transform="rotate(10 51 20)"/><path d="M20 38 Q40 26 60 38" stroke="#ffafcc" stroke-width="3.5" fill="none"/>`;
    case 'halo': return head + `<ellipse cx="40" cy="18" rx="22" ry="7" fill="none" stroke="#ffd166" stroke-width="5"/><circle cx="20" cy="18" r="2.8" fill="#fffcf2"/><circle cx="40" cy="11" r="3.2" fill="#fffcf2"/><circle cx="60" cy="18" r="2.8" fill="#fffcf2"/><circle cx="40" cy="25" r="2.8" fill="#fffcf2"/>`;
    default: return head;
  }
}

function _thumbFloatie(id) {
  const ring = (c, extra) => `<ellipse cx="40" cy="46" rx="28" ry="16" fill="none" stroke="${c}" stroke-width="12"/>` + (extra || '');
  switch (id) {
    case 'none': return `<circle cx="40" cy="40" r="18" fill="none" stroke="#c9bba8" stroke-width="4"/><line x1="28" y1="52" x2="52" y2="28" stroke="#c9bba8" stroke-width="4" stroke-linecap="round"/>`;
    case 'duck': return ring('#ffd60a', `<circle cx="40" cy="26" r="10" fill="#ffd60a"/><ellipse cx="40" cy="30" rx="6" ry="3" fill="#fb8500"/><circle cx="36" cy="24" r="1.8" fill="#2b2d42"/><circle cx="44" cy="24" r="1.8" fill="#2b2d42"/>`);
    case 'orca': return ring('#2b2d42', `<ellipse cx="40" cy="54" rx="20" ry="5" fill="#fff"/><path d="M40 16 L46 32 L34 32 Z" fill="#2b2d42"/>`);
    case 'surfboard': return `<ellipse cx="40" cy="40" rx="12" ry="32" fill="#ffd166" transform="rotate(20 40 40)"/><rect x="38" y="10" width="4" height="60" fill="#ff6b6b" transform="rotate(20 40 40)"/>`;
    case 'fins': return `<rect x="30" y="10" width="20" height="36" rx="10" fill="#ffd166"/><rect x="36" y="6" width="8" height="6" fill="#adb5bd"/><path d="M14 56 L32 52 L34 72 L12 72 Z M48 52 L66 56 L68 72 L46 72 Z" fill="#4ecdc4"/>`;
    case 'turtleshell': return `<ellipse cx="40" cy="42" rx="26" ry="28" fill="#57a773"/><polygon points="40,28 48,33 48,43 40,48 32,43 32,33" fill="#a7d676"/><polygon points="26,46 32,49 32,56 26,59 20,56 20,49" fill="#a7d676"/><polygon points="54,46 60,49 60,56 54,59 48,56 48,49" fill="#a7d676"/>`;
    case 'watermelon': return `<ellipse cx="40" cy="46" rx="28" ry="16" fill="none" stroke="#3fa34d" stroke-width="13"/><ellipse cx="40" cy="44" rx="28" ry="15" fill="none" stroke="#ff6b81" stroke-width="7"/><circle cx="20" cy="40" r="1.8" fill="#2b2d42"/><circle cx="40" cy="30" r="1.8" fill="#2b2d42"/><circle cx="60" cy="40" r="1.8" fill="#2b2d42"/><circle cx="40" cy="58" r="1.8" fill="#2b2d42"/>`;
    case 'starring': return ring('rgba(140,230,255,0.7)', `<text x="17" y="50" font-size="11">⭐</text><text x="52" y="50" font-size="11">⭐</text><text x="35" y="36" font-size="11">⭐</text>`);
    case 'donut': return ring('#f4a261', `<ellipse cx="40" cy="44" rx="28" ry="15" fill="none" stroke="#ff70a6" stroke-width="7"/><rect x="22" y="33" width="5" height="2" fill="#ffd166"/><rect x="50" y="31" width="5" height="2" fill="#70d6ff"/><rect x="36" y="56" width="5" height="2" fill="#fff"/>`);
    case 'shellbag': return `<path d="M20 30 Q40 6 60 30" stroke="#fff1e6" stroke-width="4" fill="none"/><path d="M16 60 Q16 30 40 28 Q64 30 64 60 Z" fill="#ff9ebb"/><path d="M40 30 L40 60 M28 34 L24 60 M52 34 L56 60" stroke="#ffc2d4" stroke-width="2.5"/>`;
    case 'frogring': return ring('#5ec972', `<ellipse cx="40" cy="27" rx="12" ry="9" fill="#5ec972"/><circle cx="33" cy="20" r="5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="47" cy="20" r="5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="33" cy="20" r="2.2" fill="#222831"/><circle cx="47" cy="20" r="2.2" fill="#222831"/><ellipse cx="30" cy="28" rx="3" ry="1.8" fill="#ff9ebb"/><ellipse cx="50" cy="28" rx="3" ry="1.8" fill="#ff9ebb"/>`);
    case 'flamingo': return ring('#ff8fab', `<path d="M40 34 Q40 16 33 16" stroke="#ff8fab" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="32" cy="16" r="5.5" fill="#ff8fab"/><polygon points="27,16 21,19 27,21" fill="#222831"/><circle cx="31" cy="15" r="1.4" fill="#222831"/>`);
    case 'axolotl': return ring('#ffc8dd', `<ellipse cx="40" cy="26" rx="12" ry="9" fill="#ffc8dd"/><path d="M24 21 L29 24 M23 26 L28 27 M25 31 L29 30 M56 21 L51 24 M57 26 L52 27 M55 31 L51 30" stroke="#ff5d8f" stroke-width="3" stroke-linecap="round"/><circle cx="35" cy="25" r="1.8" fill="#2b2d42"/><circle cx="45" cy="25" r="1.8" fill="#2b2d42"/>`);
    case 'frogfins': return `<circle cx="40" cy="26" r="14" fill="#5ec972"/><circle cx="33" cy="14" r="4.5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="47" cy="14" r="4.5" fill="#fff" stroke="#5ec972" stroke-width="2"/><circle cx="33" cy="14" r="2" fill="#222831"/><circle cx="47" cy="14" r="2" fill="#222831"/><path d="M14 56 L32 52 L35 72 L11 72 Z M48 52 L66 56 L69 72 L45 72 Z" fill="#5ec972"/><circle cx="15" cy="71" r="2.5" fill="#ffd166"/><circle cx="23" cy="72" r="2.5" fill="#ffd166"/><circle cx="31" cy="71" r="2.5" fill="#ffd166"/><circle cx="49" cy="71" r="2.5" fill="#ffd166"/><circle cx="57" cy="72" r="2.5" fill="#ffd166"/><circle cx="65" cy="71" r="2.5" fill="#ffd166"/>`;
    case 'clamfloat': return `<path d="M14 58 Q14 20 40 18 Q66 20 66 58 Q40 66 14 58 Z" fill="#ffb3c6"/><path d="M20 54 Q20 26 40 24 Q60 26 60 54 Z" fill="#fff0f5"/><circle cx="40" cy="46" r="9" fill="#fffcf2" stroke="#ffd6e0" stroke-width="2"/>`;
    case 'angelwings': return `<ellipse cx="22" cy="30" rx="16" ry="9" fill="#ffffff" stroke="#dce8f2" transform="rotate(-25 22 30)"/><ellipse cx="58" cy="30" rx="16" ry="9" fill="#ffffff" stroke="#dce8f2" transform="rotate(25 58 30)"/><ellipse cx="25" cy="44" rx="13" ry="7.5" fill="#ffffff" stroke="#dce8f2" transform="rotate(-12 25 44)"/><ellipse cx="55" cy="44" rx="13" ry="7.5" fill="#ffffff" stroke="#dce8f2" transform="rotate(12 55 44)"/><polygon points="40,26 43,34 51,34 45,39 47,47 40,42 33,47 35,39 29,34 37,34" fill="#ffd166"/>`;
    case 'aurorawings': return `<ellipse cx="24" cy="32" rx="16" ry="12" fill="#90f1ef" opacity="0.8" transform="rotate(-25 24 32)"/><ellipse cx="56" cy="32" rx="16" ry="12" fill="#e0aaff" opacity="0.8" transform="rotate(25 56 32)"/><ellipse cx="26" cy="54" rx="11" ry="8" fill="#e0aaff" opacity="0.8"/><ellipse cx="54" cy="54" rx="11" ry="8" fill="#90f1ef" opacity="0.8"/><rect x="38" y="28" width="4" height="30" rx="2" fill="#b892ff"/>`;
    default: return ring('#dddddd');
  }
}

window.Game.getWardrobeItemThumbUrl = function (category, itemId, opts) {
  opts = opts || {};
  const hair = opts.hairHex || '#6d4838';
  const skin = opts.skinHex || '#fff2e6';
  const key = `v44|${category}|${itemId}|${hair}|${skin}`;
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
    else if (category === 'floatie') inner = _thumbFloatie(itemId);
  } catch (e) {
    inner = '';
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="18" fill="#f2fbfa"/>${inner}</svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  _wardrobeThumbCache.set(key, url);
  return url;
};

window.Game.CHARACTER_PRESETS = CHARACTER_PRESETS;
window.Game.CuteCharacter = CuteCharacter;
