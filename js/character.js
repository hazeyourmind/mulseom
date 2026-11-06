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
    { id: 'boycut', label: '삐죽 스파이키숏' },
    { id: 'surfcut', label: '시원 포마드컷' },
    { id: 'leafcut', label: '훈남 가르마컷' },
    { id: 'apple', label: '깔끔 밤톨크롭' },
    { id: 'fluffy', label: '복슬 쉐도우펌' },
    { id: 'wolfcut', label: '와일드 울프컷' },
    { id: 'bob', label: '일자뱅 단발보브' },
    { id: 'twintail', label: '양갈래 롱트윈' },
    { id: 'dango', label: '쌍경단 만두머리' },
    { id: 'ponytail', label: '발랄 하이포니' },
    { id: 'mermaid', label: '여신 웨이브장발' },
    { id: 'mediumlayer', label: '소녀 땋은머리' }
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
    { id: 'jewel', label: '초롱 아쿠아' },
    { id: 'bean', label: '까만 콩알·주근깨' },
    { id: 'smile', label: '해맑은 반달눈웃음' },
    { id: 'cat', label: '도도 금빛냥이' },
    { id: 'dreamy', label: '잠꾸러기 졸린눈' },
    { id: 'wink', label: '상큼 윙크·메롱' },
    { id: 'starry', label: '반짝 왕별눈' },
    { id: 'heart', label: '러블리 하트눈' },
    { id: 'cool', label: '시크 삼백안·오드아이' },
    { id: 'boba', label: '초롱 왕방울' },
    { id: 'gentle', label: '순둥 처진강아지눈' },
    { id: 'emerald', label: '개구쟁이 송곳니' }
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

function _getSharedSoftMat(colorHex, roughness = 0.76, emissiveIntensity = 0.03, side = null) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.65) : colorHex;
  const sideFlag = side || THREE.FrontSide;
  const key = `${softHex}|${roughness}|${emissiveIntensity}|${sideFlag}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity,
      roughness,
      metalness: 0.0,
      side: sideFlag
    });
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedSkinMat(colorHex) {
  const THREE = window.THREE;
  const key = `skin|${colorHex}`;
  let mat = _sharedSoftMatCache.get(key);
  if (!mat) {
    const col = new THREE.Color(colorHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.055,
      roughness: 0.76,
      metalness: 0.0
    });
    _sharedSoftMatCache.set(key, mat);
  }
  return mat;
}

function _getSharedClayHairMat(colorHex) {
  const THREE = window.THREE;
  const softHex = window.Game.softenHex ? window.Game.softenHex(colorHex, 0.94) : colorHex;
  let mat = _sharedClayHairMatCache.get(softHex);
  if (!mat) {
    const col = new THREE.Color(softHex);
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.04,
      roughness: 0.82,
      metalness: 0.0
    });
    _sharedClayHairMatCache.set(softHex, mat);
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

    const upperArmGeo = new THREE.CapsuleGeometry(0.084, 0.095, 10, 14);
    upperArmGeo.translate(0, -0.055, 0);
    const sleeveGeo = new THREE.CapsuleGeometry(0.092, 0.085, 10, 14);
    sleeveGeo.translate(0, -0.042, 0);
    const forearmGeo = new THREE.CapsuleGeometry(0.078, 0.090, 10, 14);
    forearmGeo.translate(0, -0.052, 0);
    const thighGeo = new THREE.CapsuleGeometry(0.096, 0.082, 10, 14);
    thighGeo.translate(0, -0.052, 0);
    const shinGeo = new THREE.CapsuleGeometry(0.088, 0.080, 10, 14);
    shinGeo.translate(0, -0.050, 0);

    // 신발 갑피 하단을 평평하게 마감하여 밑창(아웃솔) 아래로 절대 뚫고 나오지 않도록 정밀 성형!
    const footGeo = new THREE.SphereGeometry(0.090, 16, 14);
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

    // 발바닥 구멍 없이 밑면이 100% 꽉 막힌 도톰한 일체형 고무 아웃솔 + 테두리 웰트!
    const soleGeo = new THREE.CylinderGeometry(0.090, 0.093, 0.026, 20, 1, false);
    const soleWeltGeo = new THREE.TorusGeometry(0.086, 0.010, 8, 20);
    soleWeltGeo.rotateX(Math.PI / 2);

    const shadowGeo = new THREE.CircleGeometry(0.42, 20);
    shadowGeo.rotateX(-Math.PI / 2);

    const earOuterGeo = new THREE.SphereGeometry(0.096, 16, 12);
    const earBlushGeo = new THREE.SphereGeometry(0.048, 12, 10);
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
      head: this._createMochiHeadGeometry(52, 40),
      headLod1: this._createMochiHeadGeometry(28, 22),
      headLod2: this._createMochiHeadGeometry(18, 14),
      torso: this._createChibiTorsoGeometry(34, 26),
      torsoLod1: this._createChibiTorsoGeometry(20, 16),
      torsoLod2: this._createChibiTorsoGeometry(14, 10),
      earOuter: earOuterGeo,
      earBlush: earBlushGeo,
      earsOuterPair,
      earsBlushPair,
      neck: new THREE.CylinderGeometry(0.09, 0.11, 0.09, 14),
      hip: new THREE.SphereGeometry(0.285, 20, 14),
      upperArm: upperArmGeo,
      sleeve: sleeveGeo,
      cuff: new THREE.TorusGeometry(0.088, 0.011, 8, 16),
      forearm: forearmGeo,
      hand: new THREE.SphereGeometry(0.088, 12, 12),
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
    return new THREE.MeshStandardMaterial(Object.assign({
      color: col,
      emissive: col.clone(),
      emissiveIntensity: 0.035,
      roughness: 0.72,
      metalness: 0.0
    }, extra));
  }

  // 반짝임(스페큘러) 없이 보송보송하고 부드러운 무광 말랑 모찌 머리카락 재질
  _makeClayHairMaterial(colorHex) {
    return _getSharedClayHairMat(colorHex);
  }

  // 맨 처음 만들었던 사람형 모찌 얼굴 원형 + 아기형 단턱(하안부 축소)·통통 아랫볼 황금 비율 조형
  _createMochiHeadGeometry(segW = 52, segH = 40) {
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
    return geo;
  }

  // 맨 처음 사람형 얼굴 감성을 그대로 복원한 1024x512 고해상도 말랑 모찌 얼굴 텍스처 (12종 눈동자·이목구비 & 선명한 6종 피부톤)
  _paintFace(ctx, w, h, expression) {
    const skin = this.getSkinPreset();
    const hair = this.getHairColorPreset();
    const eyeStyle = this.config.eyeStyle || 'jewel';
    const skinHex = skin.hex;

    const hexToRgba = (hex, a) => {
      const c = (hex && hex.length === 7) ? hex : '#ff8da1';
      return `rgba(${parseInt(c.slice(1, 3), 16)}, ${parseInt(c.slice(3, 5), 16)}, ${parseInt(c.slice(5, 7), 16)}, ${a})`;
    };

    const drawHeart = (hx, hy, size, fill) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.35);
      ctx.bezierCurveTo(-size * 0.9, -size * 0.35, -size * 0.45, -size * 1.05, 0, -size * 0.42);
      ctx.bezierCurveTo(size * 0.45, -size * 1.05, size * 0.9, -size * 0.35, 0, size * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawStar4 = (sx, sy, rOut, rIn, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 - Math.PI / 2;
        const r = i % 2 === 0 ? rOut : rIn;
        const px = sx + Math.cos(ang) * r;
        const py = sy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };

    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.586; // 단턱(짧은 하안부)에 맞춰 눈·코·입이 오밀조밀 모이는 아기 얼굴 황금 비율

    // 1) 부드럽고 사랑스러운 복숭아빛 수채화 볼터치 + 이목구비 스타일별 볼 포인트
    [-90, 90].forEach((offsetX, sideIdx) => {
      const bx = cx + offsetX;
      const by = cy + 20;
      const grad = ctx.createRadialGradient(bx, by, 4, bx, by, 47);
      grad.addColorStop(0, hexToRgba(skin.blush, 0.74));
      grad.addColorStop(0.55, hexToRgba(skin.blush, 0.30));
      grad.addColorStop(1, hexToRgba(skin.blush, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, 46, 0, Math.PI * 2);
      ctx.fill();

      const dir = sideIdx === 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.beginPath();
      ctx.ellipse(bx - dir * 5, by - 6, 6.2, 3.4, dir * 0.32, 0, Math.PI * 2);
      ctx.fill();

      if (eyeStyle === 'bean') {
        // 말괄량이 주근깨 콕콕
        ctx.fillStyle = 'rgba(145, 70, 50, 0.62)';
        [[-13, 3], [-1, -3], [11, 4], [-6, 9], [6, -2]].forEach(([fx, fy]) => {
          ctx.beginPath();
          ctx.arc(bx + fx, by + fy, 3.3, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (eyeStyle === 'heart') {
        // 볼 위 선명한 핑크 하트 스탬프
        drawHeart(bx + dir * 8, by + 4, 10.5, 'rgba(255, 77, 136, 0.82)');
      } else if (eyeStyle === 'starry') {
        // 볼 위 골드 별 스탬프
        drawStar4(bx + dir * 7, by + 3, 8.2, 3.0, '#ffd166');
      } else if (eyeStyle === 'smile' || eyeStyle === 'wink') {
        // 상큼 홍조 빗금 포인트
        ctx.strokeStyle = 'rgba(255, 95, 130, 0.68)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        [-7, 2, 11].forEach((sx) => {
          ctx.beginPath();
          ctx.moveTo(bx + sx - 3, by + 5);
          ctx.lineTo(bx + sx + 3, by - 5);
          ctx.stroke();
        });
      } else if (eyeStyle === 'emerald') {
        // 개구쟁이 볼 밴드(반창고) 포인트 (오른쪽 볼)
        if (sideIdx === 1) {
          ctx.save();
          ctx.translate(bx + 4, by - 2);
          ctx.rotate(-0.22);
          ctx.fillStyle = '#fff5eb';
          ctx.strokeStyle = '#d4a373';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.roundRect(-13, -5.5, 26, 11, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f4d5b8';
          ctx.fillRect(-5, -5.5, 10, 11);
          ctx.restore();
        }
      } else if (eyeStyle === 'gentle' && sideIdx === 1) {
        // 눈 아래 매력 눈물점 콕
        ctx.fillStyle = '#3d261c';
        ctx.beginPath();
        ctx.arc(bx - 16, by - 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 2) 이목구비 스타일별 확연히 다른 눈썹 (둥근형 · 시바 콩알 · 날렵 아치 · 굵은 일자 · 팔자 순둥눈썹 · 개구쟁이 V눈썹)
    ctx.strokeStyle = hexToRgba(hair.hex, 0.94);
    ctx.fillStyle = hexToRgba(hair.hex, 0.94);
    ctx.lineCap = 'round';
    [-56, 56].forEach((offsetX, sideIdx) => {
      const dir = sideIdx === 0 ? -1 : 1;
      const bx = cx + offsetX;
      const by = cy - 26;
      if (eyeStyle === 'bean' || eyeStyle === 'boba') {
        // 귀여운 시바견 스타일 도톰 콩알 눈썹
        ctx.beginPath();
        ctx.ellipse(bx - dir * 4, by - 14, 10.5, 6.0, -dir * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeStyle === 'cat') {
        // 새침하게 솟은 고양이 아치 눈썹
        ctx.lineWidth = 5.6;
        ctx.beginPath();
        ctx.moveTo(bx - dir * 15, by - 7);
        ctx.quadraticCurveTo(bx + dir * 2, by - 22, bx + dir * 18, by - 15);
        ctx.stroke();
      } else if (eyeStyle === 'cool') {
        // 시크하고 도톰한 일자 눈썹
        ctx.lineWidth = 6.8;
        ctx.beginPath();
        ctx.moveTo(bx - dir * 17, by - 12);
        ctx.lineTo(bx + dir * 17, by - 13);
        ctx.stroke();
      } else if (eyeStyle === 'emerald') {
        // 장난꾸러기 자신만만 대각선 눈썹
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(bx - dir * 15, by - 8);
        ctx.lineTo(bx + dir * 17, by - 18);
        ctx.stroke();
      } else if (eyeStyle === 'gentle' || eyeStyle === 'dreamy') {
        // 포근하고 순둥순둥하게 확 처진 팔(八)자 강아지 눈썹
        ctx.lineWidth = 5.8;
        ctx.beginPath();
        ctx.moveTo(bx - dir * 14, by - 18);
        ctx.quadraticCurveTo(bx, by - 15, bx + dir * 16, by - 5);
        ctx.stroke();
      } else {
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.arc(bx, by, 16.5, 1.22 * Math.PI, 1.78 * Math.PI);
        ctx.stroke();
      }
    });

    // 3) 눈동자 스타일별 그리기 (12종이 멀리서도 1초 만에 구별되는 완전히 다른 눈 실루엣·흰자위·동공!)
    [-56, 56].forEach((offsetX, sideIdx) => {
      const dir = sideIdx === 0 ? -1 : 1;
      const ex = cx + offsetX;
      const ey = cy - 2;

      if (expression === 'blink') {
        ctx.strokeStyle = '#3b2822';
        ctx.lineWidth = 7.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey - 2, 18.5, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
        return;
      }

      if (expression === 'joy' || eyeStyle === 'smile') {
        // 1. smile (해맑은 반달눈웃음): 양쪽 눈이 모두 활짝 웃는 굵은 반달 아치 (^ ^) + 속눈썹!
        ctx.strokeStyle = '#35221e';
        ctx.lineWidth = 8.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 9, 19.5, 1.14 * Math.PI, 1.86 * Math.PI);
        ctx.stroke();
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.moveTo(ex + dir * 16, ey - 2);
        ctx.lineTo(ex + dir * 23, ey - 7);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'wink' && sideIdx === 1) {
        // 2-R. wink 오른쪽 눈: 큼직하고 발랄한 '>' 모양 윙크!
        ctx.strokeStyle = '#35221e';
        ctx.lineWidth = 8.0;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ex + 16, ey - 13);
        ctx.lineTo(ex - 14, ey + 1);
        ctx.lineTo(ex + 17, ey + 13);
        ctx.stroke();
        drawStar4(ex + 22, ey - 12, 6.5, 2.2, '#ffd166');
        return;
      }

      if (eyeStyle === 'bean') {
        // 3. bean (까만 콩알·주근깨): 작고 또렷한 세로형 까만 콩알 단추눈 (기존 큰 눈의 절반 크기로 한눈에 확 구별!)
        ctx.fillStyle = '#1d1412';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 11.8, 16.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 3.6, ey - 5.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 3.5, ey + 5.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (eyeStyle === 'boba') {
        // 4. boba (초롱 왕방울): 흰자위 테두리 위에 꽉 차는 초대형 왕방울 다크초코 눈 + 3단 왕버블 광택
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 25.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#201310';
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 22.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#6e422c';
        ctx.beginPath();
        ctx.ellipse(ex, ey + 11.5, 15.0, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 8.0, ey - 7.8, 9.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 8.0, ey + 6.8, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 7.0, ey - 8.5, 3.0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (eyeStyle === 'dreamy') {
        // 5. dreamy (잠꾸러기 졸린눈): 윗눈꺼풀이 눈의 절반을 분홍빛으로 덮은 확실한 반달 졸린눈!
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, ey + 2, 22.0, 21.0, 0, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 25, ey - 22, 50, 46);

        const dGrad = ctx.createLinearGradient(ex, ey, ex, ey + 22);
        dGrad.addColorStop(0, '#5a3ec8');
        dGrad.addColorStop(0.55, '#a57cf2');
        dGrad.addColorStop(1, '#72efdd');
        ctx.fillStyle = dGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 7, 16.5, 14.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1f1529';
        ctx.beginPath();
        ctx.arc(ex, ey + 6, 7.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 6.0, ey + 3.5, 5.2, 0, Math.PI * 2);
        ctx.fill();

        // 졸린 윗눈꺼풀 (눈 상단 52%를 덮음)
        ctx.fillStyle = skinHex;
        ctx.fillRect(ex - 26, ey - 24, 52, 24);
        ctx.fillStyle = hexToRgba(skin.blush, 0.35);
        ctx.fillRect(ex - 26, ey - 7, 52, 7);
        ctx.restore();

        // 일자로 툭 내려온 졸린 눈매 아이라인 + 아래 속눈썹
        ctx.strokeStyle = '#35221e';
        ctx.lineWidth = 7.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 22.5, ey);
        ctx.lineTo(ex + 22.5, ey);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'cool') {
        // 6. cool (시크 삼백안·오드아이): 아래쪽 흰자위가 선명히 보이는 삼백안 + 일자 반눈꺼풀 + 블루/골드 오드아이!
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, ey + 1, 22.5, 17.5, -dir * 0.06, 0, Math.PI * 2);
        ctx.clip();

        // 선명한 흰자위 (삼백안 효과)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 26, ey - 22, 52, 46);

        // 홍채가 위쪽에 살짝 걸치고 아래 흰자위가 드러남
        const cGrad = ctx.createLinearGradient(ex, ey - 14, ex, ey + 10);
        if (sideIdx === 0) {
          cGrad.addColorStop(0, '#102542');
          cGrad.addColorStop(0.55, '#0077b6');
          cGrad.addColorStop(1, '#00f5d4');
        } else {
          cGrad.addColorStop(0, '#4a2511');
          cGrad.addColorStop(0.55, '#f77f00');
          cGrad.addColorStop(1, '#ffee32');
        }
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(ex, ey - 1.5, 13.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#14121d';
        ctx.beginPath();
        ctx.arc(ex, ey - 1.5, 6.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 5.2, ey - 5.2, 4.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = skinHex;
        ctx.fillRect(ex - 26, ey - 24, 52, 14.5);
        ctx.restore();

        // 시크한 일자 상단 아이라인 + 언더라인
        ctx.strokeStyle = '#221824';
        ctx.lineWidth = 7.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 22.5, ey - 8 + dir * 1.5);
        ctx.lineTo(ex + 22.5, ey - 8 - dir * 1.5);
        ctx.stroke();

        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(ex, ey + 1, 21.0, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'cat') {
        // 7. cat (도도 금빛냥이): 눈꼬리가 날카롭게 치켜올라간 아몬드형 황금 고양이눈 + 세로 칼동공 + 윙 아이라인!
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(-dir * 0.20);

        ctx.fillStyle = '#241814';
        ctx.beginPath();
        ctx.moveTo(-23, 2);
        ctx.quadraticCurveTo(0, -21, 23, -3);
        ctx.quadraticCurveTo(0, 21, -23, 2);
        ctx.closePath();
        ctx.fill();

        const catGrad = ctx.createLinearGradient(0, -14, 0, 15);
        catGrad.addColorStop(0, '#9c5214');
        catGrad.addColorStop(0.5, '#ffbe0b');
        catGrad.addColorStop(1, '#fff3b0');
        ctx.fillStyle = catGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16.5, 13.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 날카로운 세로 슬릿 고양이 동공
        ctx.fillStyle = '#1a110e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.6, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-6.0, -4.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 도도하게 뻗은 고양이 윙 아이라인
        ctx.strokeStyle = '#241814';
        ctx.lineWidth = 6.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - dir * 20, ey + 3);
        ctx.quadraticCurveTo(ex, ey - 18, ex + dir * 25, ey - 13);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'gentle') {
        // 8. gentle (순둥 처진강아지눈): 바깥 눈꼬리가 확 처진 순둥 강아지 눈매 + 따뜻한 앰버 브라운 + 눈물 글썽 하이라이트!
        ctx.save();
        ctx.translate(ex, ey + 2);
        ctx.rotate(dir * 0.22);

        ctx.fillStyle = '#2d1c16';
        ctx.beginPath();
        ctx.ellipse(0, 0, 21.5, 19.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const gGrad = ctx.createLinearGradient(0, -14, 0, 18);
        gGrad.addColorStop(0, '#4a2c1d');
        gGrad.addColorStop(0.55, '#b06d4a');
        gGrad.addColorStop(1, '#ffddba');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.ellipse(0, 2, 17.5, 15.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#231410';
        ctx.beginPath();
        ctx.arc(0, 1, 8.2, 0, Math.PI * 2);
        ctx.fill();

        // 촉촉하게 글썽이는 큰 물방울 광택 + 하단 물기
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-6.5, -5.5, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(3.5, 9.5, 7.5, 3.2, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 바깥쪽으로 푹 처진 강아지 속눈썹 라인
        ctx.strokeStyle = '#2d1c16';
        ctx.lineWidth = 6.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - dir * 19, ey - 12);
        ctx.quadraticCurveTo(ex + dir * 4, ey - 16, ex + dir * 23, ey + 6);
        ctx.stroke();
        return;
      }

      if (eyeStyle === 'heart') {
        // 9. heart (러블리 하트눈): 핑크빛 눈동자 한가운데에 큼직한 왕하트 동공이 콕 박힌 사랑스러운 눈!
        ctx.fillStyle = '#4a1532';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 22.0, 24.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const hGrad = ctx.createLinearGradient(ex, ey - 16, ex, ey + 22);
        hGrad.addColorStop(0, '#ad1457');
        hGrad.addColorStop(0.5, '#ff4d88');
        hGrad.addColorStop(1, '#ffc2d4');
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 2, 18.2, 19.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 중앙 초대형 핑크·화이트 이중 왕하트!
        drawHeart(ex, ey + 5, 19.5, '#ff0a54');
        drawHeart(ex, ey + 4, 13.5, '#ffffff');
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 9.0, ey - 9.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (eyeStyle === 'starry') {
        // 10. starry (반짝 왕별눈): 밤하늘 보라색 눈동자 한가운데에 황금빛 왕별이 가득 빛나는 눈!
        ctx.fillStyle = '#1f1138';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 22.2, 24.8, 0, 0, Math.PI * 2);
        ctx.fill();

        const sGrad = ctx.createLinearGradient(ex, ey - 16, ex, ey + 22);
        sGrad.addColorStop(0, '#3c096c');
        sGrad.addColorStop(0.55, '#7b2cbf');
        sGrad.addColorStop(1, '#f72585');
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 2, 18.2, 19.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 눈 한가운데를 꽉 채우는 골드 & 화이트 왕별!
        drawStar4(ex, ey + 1, 16.5, 6.2, '#ffd166');
        drawStar4(ex, ey + 1, 10.0, 3.6, '#ffffff');
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 9.5, ey - 9.5, 4.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      if (eyeStyle === 'emerald') {
        // 11. emerald (개구쟁이 송곳니): 흰자위가 시원하게 보이는 장난꾸러기 소년·소녀 에메랄드 눈!
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, ey + 1, 22.8, 21.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0b2e26';
        ctx.beginPath();
        ctx.arc(ex + dir * 1.5, ey + 1, 16.8, 0, Math.PI * 2);
        ctx.fill();

        const eGrad = ctx.createLinearGradient(ex, ey - 12, ex, ey + 16);
        eGrad.addColorStop(0, '#047857');
        eGrad.addColorStop(0.55, '#10b981');
        eGrad.addColorStop(1, '#a7f3d0');
        ctx.fillStyle = eGrad;
        ctx.beginPath();
        ctx.arc(ex + dir * 1.5, ey + 2, 13.8, 0, Math.PI * 2);
        ctx.fill();

        drawStar4(ex + dir * 1.5, ey + 1.5, 9.5, 3.8, '#0b2e26');
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 4.5, ey - 5.5, 5.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#1b2422';
        ctx.lineWidth = 6.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 2, 22.0, 1.12 * Math.PI, 1.88 * Math.PI);
        ctx.stroke();
        return;
      }

      // 12. jewel (초롱 아쿠아) & wink 왼쪽 눈: 왕방울 사파이어·민트 보석 눈
      const rx = 21.8;
      const ry = 25.0;
      ctx.fillStyle = '#261c28';
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(ex, ey - 12, ex, ey + 22);
      if (eyeStyle === 'wink') {
        irisGrad.addColorStop(0, '#1b4332');
        irisGrad.addColorStop(0.52, '#2ec4b6');
        irisGrad.addColorStop(1, '#cbf3f0');
      } else {
        irisGrad.addColorStop(0, '#2b2548');
        irisGrad.addColorStop(0.55, '#3b72f2');
        irisGrad.addColorStop(1, '#64dfdf');
      }

      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 3, rx * 0.80, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1d1422';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 1, rx * 0.42, ry * 0.43, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 7.0, ey - 7.6, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 6.8, ey + 7.6, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#261c28';
      ctx.lineWidth = 6.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 2, rx + 0.5, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    });

    // 4) 앙증맞은 아기 코 (입체 돌출 그림자 없이 살구빛 작은 윤기 방울)
    ctx.fillStyle = hexToRgba(skin.blush, 0.58);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8.4, 4.8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.beginPath();
    ctx.arc(cx - 1.3, cy + 7.3, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 5) 이목구비 스타일별 다채로운 입 모양 (활짝 웃음 · 고양이 ω · 메롱 · 뽀뽀 츄 · 개구쟁이 송곳니 · 젤리 'o' · 시크 미소)
    ctx.strokeStyle = '#5c2c2c';
    ctx.lineWidth = 5.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (expression === 'happy' || expression === 'joy' || eyeStyle === 'smile') {
      // 활짝 벌려 웃는 반달 입
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath();
      ctx.arc(cx, cy + 16.5, 13.5, 0.04 * Math.PI, 0.96 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffacc5';
      ctx.beginPath();
      ctx.arc(cx, cy + 23.5, 6.8, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (eyeStyle === 'cat') {
      // 도도 고양이 'ω' 입매 + 귀여운 하얀 송곳니 톡!
      ctx.beginPath();
      ctx.moveTo(cx - 13.5, cy + 17.5);
      ctx.quadraticCurveTo(cx - 6.8, cy + 25.5, cx, cy + 18.0);
      ctx.quadraticCurveTo(cx + 6.8, cy + 25.5, cx + 13.5, cy + 17.5);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx + 5.5, cy + 21.0);
      ctx.lineTo(cx + 8.5, cy + 27.5);
      ctx.lineTo(cx + 11.5, cy + 20.0);
      ctx.closePath();
      ctx.fill();
    } else if (eyeStyle === 'emerald') {
      // 개구쟁이 씨익 웃는 입 + 하얀 송곳니!
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath();
      ctx.moveTo(cx - 14.0, cy + 17.0);
      ctx.quadraticCurveTo(cx, cy + 31.0, cx + 14.0, cy + 16.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - 9.5, cy + 17.5);
      ctx.lineTo(cx - 6.0, cy + 24.0);
      ctx.lineTo(cx - 3.0, cy + 17.5);
      ctx.closePath();
      ctx.fill();
    } else if (eyeStyle === 'wink') {
      // 상큼 발랄 혀 내민 메롱 입매
      ctx.beginPath();
      ctx.arc(cx, cy + 14.5, 10.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#ff6b8b';
      ctx.beginPath();
      ctx.ellipse(cx + 3.5, cy + 24.0, 6.2, 6.8, 0.18, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
    } else if (eyeStyle === 'heart') {
      // 러블리 뽀뽀 '3' / 츄 입매
      ctx.beginPath();
      ctx.moveTo(cx - 6.5, cy + 16.5);
      ctx.quadraticCurveTo(cx + 2.0, cy + 18.5, cx - 1.5, cy + 21.0);
      ctx.quadraticCurveTo(cx + 3.5, cy + 23.5, cx - 5.5, cy + 25.5);
      ctx.stroke();
    } else if (eyeStyle === 'boba' || eyeStyle === 'dreamy') {
      // 멍뭉미 동그란 'o' 젤리 입매
      ctx.fillStyle = '#ff7597';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 21.0, 6.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (eyeStyle === 'cool') {
      // 시크한 한쪽 입꼬리 씨익 미소
      ctx.beginPath();
      ctx.moveTo(cx - 10.5, cy + 21.5);
      ctx.quadraticCurveTo(cx + 2.0, cy + 22.5, cx + 12.0, cy + 16.5);
      ctx.stroke();
    } else if (eyeStyle === 'bean') {
      // 귀엽고 앙증맞은 'ㅅ' 입매
      ctx.beginPath();
      ctx.moveTo(cx - 8.5, cy + 22.5);
      ctx.lineTo(cx, cy + 17.5);
      ctx.lineTo(cx + 8.5, cy + 22.5);
      ctx.stroke();
    } else if (eyeStyle === 'starry') {
      // 신나서 반짝이는 다이아몬드 오픈 입매
      ctx.fillStyle = '#ff6b8b';
      ctx.beginPath();
      ctx.moveTo(cx - 11.0, cy + 18.5);
      ctx.quadraticCurveTo(cx, cy + 15.0, cx + 11.0, cy + 18.5);
      ctx.quadraticCurveTo(cx, cy + 29.5, cx - 11.0, cy + 18.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy + 14.2, 9.8, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
  }

  // 맨 처음 캐릭터의 포동포동하고 아담한 2등신 물방울 모찌 몸통
  _createChibiTorsoGeometry(segW = 34, segH = 26) {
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
    const key = `v31_mochi|${skin}|${hair}|${eye}|${expr}`;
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
        emissiveIntensity: 0.06,
        roughness: 0.76,
        metalness: 0.0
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
    this.faceTextures = { normal: null, blink: null, happy: null, joy: null };
    this.faceMaterials = { normal: null, blink: null, happy: null, joy: null };
    this._ensureFaceExpression('normal');
    if (this.expression && this.expression !== 'normal') {
      this._ensureFaceExpression(this.expression);
    }
    this._syncExpressionTexture();
  }

  // 정수리·앞머리·관자놀이·뒤통수가 한 덩어리로 매끈하게 이어지고 12종 스타일별 전혀 다른 실루엣을 가진 입체 클레이 헤어 캡
  _createClayHairShellGeometry(style, isFullHat, nU = 128, nV = 38) {
    const THREE = window.THREE;
    const positions = [];
    const indices = [];

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const isShortMale = (style === 'boycut' || style === 'surfcut' || style === 'leafcut' || style === 'apple' || style === 'fluffy');

    // 방위각 az (-PI..+PI, 0 = 정면 +Z, ±PI/2 = 양옆 귀 ±X, ±PI = 뒤통수 -Z)에 따른 스타일별 확연히 다른 헤어라인 각도
    const evalRimAndFlute = (az) => {
      const a = Math.abs(az);

      // 1) 스타일별 기본 앞머리 높이·옆머리 투블럭 라인·뒷목 길이 차별화!
      let frontBase = 1.33;
      if (style === 'surfcut') frontBase = 0.86;        // 시원 포마드컷: 이마가 시원하게 확 열림!
      else if (style === 'apple') frontBase = 1.00;     // 깔끔 밤톨크롭: 눈썹 위 깔끔한 반삭 일자 크롭컷!
      else if (style === 'boycut') frontBase = 1.15;    // 삐죽 스파이키숏: 스포티한 톱니 소년 앞머리
      else if (style === 'dango') frontBase = 1.16;     // 쌍경단 만두머리: 귀여운 눈썹 위 처피뱅
      else if (style === 'wolfcut') frontBase = 1.24;   // 와일드 울프컷: 샤프한 레이어드 앞머리
      else if (style === 'bob') frontBase = 1.37;       // 일자뱅 단발보브: 도톰한 풀뱅

      const templeDrop = smoothstep(0.58, 1.15, a) * (isShortMale ? 0.11 : 0.18);
      const sideburnLen = isShortMale ? 0.05 : ((style === 'twintail' || style === 'mermaid' || style === 'bob' || style === 'wolfcut') ? 0.18 : 0.12);
      const sideburnDip = Math.exp(-Math.pow((a - 1.14) / 0.11, 2)) * sideburnLen;
      const earArch = Math.exp(-Math.pow((a - 1.52) / 0.21, 2)) * (isShortMale ? 0.23 : 0.15); // 남자 숏컷은 귀 위가 훨씬 시원하게 파인 투블럭 라인!
      const backSweep = smoothstep(1.64, 2.75, a) * (style === 'apple' ? 0.42 : (isShortMale ? 0.50 : 0.65));

      let thetaRim = frontBase + templeDrop + sideburnDip - earArch + backSweep;
      let flute = 0;

      // 2) 12종 스타일별 한눈에 구분되는 정면 앞머리 실루엣!
      if (a < 0.90) {
        const frontMask = 1 - smoothstep(0.60, 0.90, a);
        if (style === 'leafcut') {
          // 훈남 가르마컷: 이마 한가운데가 깊고 시원한 하트·M자 가르마로 확 열리고 양옆으로 볼륨감 있게 흐르는 리프컷!
          const centerPart = Math.exp(-Math.pow(az / 0.28, 2)) * 0.42;
          const sideSwoop = Math.exp(-Math.pow((a - 0.50) / 0.18, 2)) * 0.14;
          thetaRim += (-centerPart + sideSwoop) * frontMask;
          flute = Math.sin(a * 5.0) * 0.012 * frontMask;
        } else if (style === 'surfcut') {
          // 시원 포마드컷: 이마 전체가 훤히 드러나는 젠틀 리젠트 슬릭백 라인
          const foreheadOpen = 0.08 * (1 - smoothstep(0.42, 0.82, a));
          thetaRim += (-foreheadOpen) * frontMask;
          flute = Math.cos(az * 4.0) * 0.006 * frontMask;
        } else if (style === 'apple') {
          // 깔끔 밤톨크롭: 군밤·스왓컷처럼 이마 위가 또렷한 일자 아치로 짧게 떨어지는 남성 크롭컷!
          const cropArch = -0.04 * Math.cos(az * 1.8) + Math.exp(-Math.pow(az / 0.18, 2)) * 0.05;
          thetaRim += cropArch * frontMask;
          flute = 0.004 * frontMask;
        } else if (style === 'boycut') {
          // 삐죽 스파이키숏: 굵직하고 역동적인 지그재그 만화 주인공 스파이키 앞머리!
          const zig = Math.cos((az + 0.10) * 9.5) * 0.115;
          const asym = az * 0.06;
          thetaRim += (zig + asym) * frontMask;
          flute = (0.010 + Math.cos((az + 0.10) * 9.5) * 0.012) * frontMask;
        } else if (style === 'fluffy') {
          // 복슬 쉐도우펌: 굵고 탱글탱글한 남성 쉐도우 베이비펌 컬이 이마 위에 볼륨감 있게 뭉친 라인!
          const wave = Math.cos(az * 7.5) * 0.075 - 0.04;
          thetaRim += wave * frontMask;
          flute = (0.014 + Math.cos(az * 7.5) * 0.010) * frontMask;
        } else if (style === 'wolfcut') {
          // 와일드 울프컷: 날렵하고 거친 V자 레이어드 샤기 앞머리
          const shag = Math.cos(az * 11.5) * 0.095 - Math.exp(-Math.pow((az - 0.18) / 0.12, 2)) * 0.14;
          thetaRim += shag * frontMask;
          flute = (0.009 + Math.cos(az * 11.5) * 0.009) * frontMask;
        } else if (style === 'dango') {
          // 쌍경단 만두머리: 눈썹 위로 동그랗고 귀엽게 올라간 아기 처피뱅!
          const microSlit = Math.exp(-Math.pow((az - 0.16) / 0.06, 2)) * 0.09;
          thetaRim += (-microSlit) * frontMask;
          flute = 0.008 * frontMask;
        } else if (style === 'ponytail') {
          // 발랄 하이포니: 왼쪽 이마가 시원하게 열리며 오른쪽으로 사선으로 넘어가는 깻잎·사이드 스윕뱅!
          const sidePart = Math.exp(-Math.pow((az + 0.28) / 0.24, 2)) * 0.34;
          const sweepCurve = az * 0.14;
          thetaRim += (-sidePart + sweepCurve) * frontMask;
          flute = 0.008 * frontMask;
        } else if (style === 'mermaid') {
          // 여신 웨이브장발: 우아하게 이마 중앙을 여는 여신 S컬 센터 가르마!
          const curtainOpen = Math.exp(-Math.pow(az / 0.30, 2)) * 0.38;
          const cheekWave = Math.exp(-Math.pow((a - 0.54) / 0.18, 2)) * 0.12;
          thetaRim += (-curtainOpen + cheekWave) * frontMask;
          flute = 0.010 * frontMask;
        } else if (style === 'mediumlayer') {
          // 소녀 땋은머리: 단정한 5:5 센터 가르마 + 양옆 둥근 소녀 앞머리
          const centerSlit = Math.exp(-Math.pow(az / 0.15, 2)) * 0.28;
          const roundPuff = Math.exp(-Math.pow((a - 0.36) / 0.18, 2)) * 0.06;
          thetaRim += (-centerSlit + roundPuff) * frontMask;
          flute = 0.007 * frontMask;
        } else if (style === 'twintail') {
          // 양갈래 롱트윈: 가운데 도톰한 M자 아이돌 하트뱅 + 양옆 시스루 트임
          const sideGapL = Math.exp(-Math.pow((az + 0.26) / 0.095, 2)) * 0.20;
          const sideGapR = Math.exp(-Math.pow((az - 0.26) / 0.095, 2)) * 0.20;
          const centerHeart = Math.exp(-Math.pow(az / 0.14, 2)) * 0.05;
          thetaRim += (-sideGapL - sideGapR + centerHeart) * frontMask;
          flute = 0.009 * frontMask;
        } else {
          // bob (일자뱅 단발보브): 눈썹을 살짝 덮는 도톰하고 가지런한 시그니처 일자 풀뱅!
          const slitR = Math.exp(-Math.pow((az - 0.22) / 0.06, 2)) * 0.10;
          thetaRim += (0.02 - slitR) * frontMask;
          flute = 0.010 * frontMask;
        }
      }

      return { thetaRim, flute };
    };

    // 밤톨크롭(apple)·남자숏컷은 옆두상이 슬림하고 타이트하게 밀착!
    const rOut = style === 'apple' ? 0.474 : (isShortMale ? 0.480 : 0.486);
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
          const s = v / 0.74;
          theta = s * thetaRim;
          const lockProfile = Math.sin(s * Math.PI) * smoothstep(0.18, 0.55, s);
          rad = rOut + flute * lockProfile;
        } else if (v <= 0.90) {
          const ur = (v - 0.74) / 0.16;
          const ang = ur * Math.PI;
          rad = 0.5 * (rOut + rIn) + 0.5 * (rOut - rIn) * Math.cos(ang);
          theta = thetaRim + 0.048 * Math.sin(ang);
        } else {
          const ui = (v - 0.90) / 0.10;
          rad = rIn * (1 - ui * 0.85);
          theta = thetaRim * (1 - ui);
        }

        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const rawY = cosT * rad;
        const tHead = Math.max(-1, Math.min(1, rawY / 0.45));
        const headCheek = Math.exp(-Math.pow((tHead + 0.26) / 0.38, 2)) * (isShortMale ? 0.038 : 0.074);

        const crownCompress = isFullHat ? (1 - smoothstep(0.32, 0.88, theta)) * 0.022 : 0;
        const sideSlim = isShortMale ? 0.995 : 1.038;
        const px = Math.sin(az) * sinT * rad * (sideSlim + headCheek * 0.42);
        const py = rawY * sy + baseCy - crownCompress;
        const pz = Math.cos(az) * sinT * rad * (1.065 + headCheek * 0.72) + cz;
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

  _getCachedHairShellGeometry(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v31|${style}|${isFullHat ? 1 : 0}|${band}`;
    let geo = _sharedHairShellGeoCache.get(key);
    if (!geo) {
      const nU = band === 0 ? 128 : (band === 1 ? 56 : 28);
      const nV = band === 0 ? 38 : (band === 1 ? 20 : 12);
      geo = this._createClayHairShellGeometry(style, isFullHat, nU, nV);
      _sharedHairShellGeoCache.set(key, geo);
    }
    return geo;
  }

  _ensureHairPartGeos() {
    const geos = this._ensureSharedGeos();
    if (!geos.hairParts) {
      const THREE = window.THREE;
      geos.hairParts = {
        bobSide: new THREE.CapsuleGeometry(0.165, 0.24, 12, 16),
        bobCheekCurl: new THREE.SphereGeometry(0.155, 14, 12),
        bobBack: new THREE.SphereGeometry(0.215, 18, 14),
        bobCenter: new THREE.SphereGeometry(0.225, 18, 14),
        twinTopPuff: new THREE.SphereGeometry(0.165, 16, 14),
        twinLongTail: new THREE.CapsuleGeometry(0.138, 0.48, 12, 16),
        twinBottomCurl: new THREE.SphereGeometry(0.155, 14, 12),
        twinTie: new THREE.SphereGeometry(0.072, 12, 10),
        twinPearl: new THREE.SphereGeometry(0.054, 12, 10),
        puff: new THREE.SphereGeometry(1.0, 14, 12),
        ponyBand: new THREE.TorusGeometry(0.135, 0.052, 10, 18),
        ponyTopVolume: new THREE.SphereGeometry(0.215, 16, 14),
        ponyTail: new THREE.CapsuleGeometry(0.172, 0.36, 12, 16),
        ponyTip: new THREE.SphereGeometry(0.155, 14, 12),
        nape: new THREE.SphereGeometry(0.35, 16, 14),
        spikeTuft: new THREE.ConeGeometry(0.115, 0.29, 12),
        spikeFront: new THREE.ConeGeometry(0.095, 0.22, 12),
        pompRoll: new THREE.CapsuleGeometry(0.135, 0.38, 12, 16),
        pompWave: new THREE.SphereGeometry(0.145, 14, 12),
        leafWing: new THREE.CapsuleGeometry(0.140, 0.26, 12, 14),
        cropRidge: new THREE.CapsuleGeometry(0.075, 0.36, 10, 14),
        wolfSide: new THREE.CapsuleGeometry(0.105, 0.26, 10, 14),
        wolfFlare: new THREE.ConeGeometry(0.125, 0.30, 12),
        wolfBack: new THREE.CapsuleGeometry(0.125, 0.32, 10, 14),
        braidBead: new THREE.SphereGeometry(0.124, 14, 12),
        braidTip: new THREE.ConeGeometry(0.10, 0.19, 12),
        dangoBun: new THREE.SphereGeometry(0.225, 18, 14),
        dangoTie: new THREE.TorusGeometry(0.138, 0.040, 10, 18),
        mermSide: new THREE.CapsuleGeometry(0.155, 0.54, 12, 16),
        mermWaveNode: new THREE.SphereGeometry(0.168, 14, 12),
        mermBack: new THREE.CapsuleGeometry(0.180, 0.56, 12, 16)
      };
    }
    return geos.hairParts;
  }

  _getCachedHairTemplate(style, isFullHat, lodBand = 0) {
    const band = Math.max(0, Math.min(2, lodBand | 0));
    const key = `v31|${style}|${isFullHat ? 1 : 0}|${band}`;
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

    if (style === 'boycut') {
      // [남자 1] 삐죽 스파이키숏: 정수리·앞머리·옆머리에 만화 주인공처럼 큼직하고 역동적인 3D 스파이크 다발이 솟은 소년 숏컷!
      if (!isFullHat) {
        const spikes = [
          [-0.12, 0.54, 0.08, 0.42, 0.25],
          [0.06, 0.56, 0.02, -0.22, 0.15],
          [0.22, 0.50, -0.04, -0.58, 0.10],
          [-0.24, 0.46, 0.04, 0.68, 0.18]
        ];
        spikes.forEach(([sx, sy, sz, rz, rx]) => {
          const sp = new THREE.Mesh(hp.spikeTuft, hairSentinel);
          sp.position.set(sx, sy, sz);
          sp.rotation.z = rz;
          sp.rotation.x = rx;
          tmpGroup.add(sp);
        });
      }
      // 이마 앞으로 톡 튀어나오는 앞머리 스파이크 & 양옆 샤프 스파이크
      [-0.16, 0.02, 0.18].forEach((fx, idx) => {
        const fSpike = new THREE.Mesh(hp.spikeFront, hairSentinel);
        fSpike.position.set(fx, 0.22, 0.45);
        fSpike.rotation.x = 2.35;
        fSpike.rotation.z = (idx - 1) * 0.25;
        tmpGroup.add(fSpike);
      });
      [-1, 1].forEach((dir) => {
        const sideSpike1 = new THREE.Mesh(hp.spikeFront, hairSentinel);
        sideSpike1.position.set(dir * 0.47, 0.18, 0.08);
        sideSpike1.rotation.z = -dir * 1.15;
        const sideSpike2 = new THREE.Mesh(hp.spikeFront, hairSentinel);
        sideSpike2.position.set(dir * 0.45, 0.02, -0.04);
        sideSpike2.rotation.z = -dir * 1.35;
        tmpGroup.add(sideSpike1, sideSpike2);
      });

    } else if (style === 'surfcut') {
      // [남자 2] 시원 포마드컷: 이마를 완전히 드러내고 앞머리를 굵고 높게 말아 올린 남성 리젠트 포마드!
      if (!isFullHat) {
        const pomp = new THREE.Mesh(hp.pompRoll, hairSentinel);
        pomp.position.set(0.02, 0.43, 0.25);
        pomp.rotation.z = Math.PI * 0.46;
        pomp.rotation.x = -0.28;
        tmpGroup.add(pomp);

        const pompHigh = new THREE.Mesh(hp.pompWave, hairSentinel);
        pompHigh.position.set(-0.12, 0.47, 0.27);
        pompHigh.scale.set(1.25, 0.95, 1.15);
        tmpGroup.add(pompHigh);
      }

    } else if (style === 'leafcut') {
      // [남자 3] 훈남 가르마컷: 이마 중앙이 시원하게 열리고 양옆으로 볼륨감 있는 S컬 날개가 감싸는 아이돌 가르마 리프컷!
      [-1, 1].forEach((dir) => {
        const wing = new THREE.Mesh(hp.leafWing, hairSentinel);
        wing.position.set(dir * 0.34, 0.20, 0.31);
        wing.rotation.z = dir * 0.58;
        wing.rotation.y = dir * 0.38;
        tmpGroup.add(wing);

        const templeVol = new THREE.Mesh(hp.pompWave, hairSentinel);
        templeVol.position.set(dir * 0.41, 0.14, 0.15);
        templeVol.scale.set(0.88, 0.95, 1.12);
        tmpGroup.add(templeVol);
      });

    } else if (style === 'apple') {
      // [남자 4] 깔끔 밤톨크롭: 옆·뒷머리가 아주 타이트하게 밀착되고 이마 위 일자 크롭 라인이 선명한 상남자 밤톨 크롭컷!
      const ridge = new THREE.Mesh(hp.cropRidge, hairSentinel);
      ridge.position.set(0, 0.27, 0.39);
      ridge.rotation.z = Math.PI * 0.5;
      tmpGroup.add(ridge);

    } else if (style === 'fluffy') {
      // [남자 5] 복슬 쉐도우펌: 옆머리는 깔끔한 투블럭으로 비워두고, 이마 위와 정수리에만 굵고 탱글한 볼륨 파마 컬이 뭉친 남성 쉐도우펌!
      const topCurls = [
        [-0.22, 0.28, 0.37, 0.145], [0, 0.30, 0.40, 0.155], [0.22, 0.28, 0.37, 0.145],
        [-0.14, 0.38, 0.28, 0.155], [0.14, 0.38, 0.28, 0.155],
        [-0.28, 0.36, 0.10, 0.165], [0, 0.45, 0.08, 0.175], [0.28, 0.36, 0.10, 0.165],
        [-0.20, 0.40, -0.14, 0.165], [0.20, 0.40, -0.14, 0.165]
      ];
      topCurls.forEach(([px, py, pz, pr]) => {
        if (isFullHat && py > 0.30) return;
        const puff = new THREE.Mesh(hp.puff, hairSentinel);
        puff.scale.setScalar(pr);
        puff.position.set(px, py, pz);
        tmpGroup.add(puff);
      });

    } else if (style === 'wolfcut') {
      // [남자 6] 와일드 울프컷: 상단 거친 스파이크 + 목덜미 옆·뒤로 날렵하게 뻗치는 남성 샤기 울프컷!
      if (!isFullHat) {
        const crownSpike1 = new THREE.Mesh(hp.spikeFront, hairSentinel);
        crownSpike1.position.set(-0.10, 0.50, 0.02);
        crownSpike1.rotation.z = 0.35;
        const crownSpike2 = new THREE.Mesh(hp.spikeFront, hairSentinel);
        crownSpike2.position.set(0.12, 0.49, -0.06);
        crownSpike2.rotation.z = -0.42;
        tmpGroup.add(crownSpike1, crownSpike2);
      }
      [-1, 1].forEach((dir) => {
        const side = new THREE.Mesh(hp.wolfSide, hairSentinel);
        side.position.set(dir * 0.40, -0.14, 0.04);
        side.rotation.z = -dir * 0.10;
        tmpGroup.add(side);

        // 양옆 목선 바깥으로 날카롭게 뻗치는 울프 플레어 꽁지 2단
        const flareUpper = new THREE.Mesh(hp.wolfFlare, hairSentinel);
        flareUpper.position.set(dir * 0.50, -0.10, -0.05);
        flareUpper.rotation.z = dir * 1.18;
        const flareLower = new THREE.Mesh(hp.wolfFlare, hairSentinel);
        flareLower.position.set(dir * 0.49, -0.32, -0.08);
        flareLower.rotation.z = dir * 0.86;
        tmpGroup.add(flareUpper, flareLower);
      });
      [-0.22, 0, 0.22].forEach((bx) => {
        const back = new THREE.Mesh(hp.wolfBack, hairSentinel);
        back.position.set(bx, -0.26, -0.31);
        back.rotation.x = 0.30;
        back.rotation.z = -bx * 0.48;
        tmpGroup.add(back);
      });

    } else if (style === 'bob') {
      // [여자 1] 일자뱅 단발보브: 볼 옆을 포근하게 감싸며 안쪽으로 쏙 말리는 통통한 C컬 똑단발
      [-1, 1].forEach((dir) => {
        const sideBob = new THREE.Mesh(hp.bobSide, hairSentinel);
        sideBob.position.set(dir * 0.42, -0.15, 0.02);
        sideBob.rotation.z = -dir * 0.16;
        sideBob.rotation.x = 0.12;
        tmpGroup.add(sideBob);

        const cheekCurl = new THREE.Mesh(hp.bobCheekCurl, hairSentinel);
        cheekCurl.position.set(dir * 0.37, -0.28, 0.11);
        cheekCurl.scale.set(0.95, 0.78, 1.05);
        tmpGroup.add(cheekCurl);

        const backCurl = new THREE.Mesh(hp.bobBack, hairSentinel);
        backCurl.position.set(dir * 0.24, -0.21, -0.27);
        backCurl.scale.set(1.22, 0.88, 1.04);
        tmpGroup.add(backCurl);
      });
      const centerBob = new THREE.Mesh(hp.bobCenter, hairSentinel);
      centerBob.position.set(0, -0.22, -0.31);
      centerBob.scale.set(1.28, 0.86, 1.0);
      tmpGroup.add(centerBob);

    } else if (style === 'twintail') {
      // [여자 2] 양갈래 롱트윈: 양옆 높은 곳에서 핑크 리본과 함께 시원하게 뻗어 내려오는 롱 트윈테일!
      const tieMat = this._makeSoftMaterial('#ff7aa2');
      const pearlMat = this._makeSoftMaterial('#fff5f8');
      const rootY = isFullHat ? 0.06 : 0.24;
      [-1, 1].forEach((dir) => {
        const topPuff = new THREE.Mesh(hp.twinTopPuff, hairSentinel);
        topPuff.position.set(dir * 0.48, rootY, -0.02);
        tmpGroup.add(topPuff);

        const longTail = new THREE.Mesh(hp.twinLongTail, hairSentinel);
        longTail.position.set(dir * 0.55, rootY - 0.31, 0.02);
        longTail.rotation.z = dir * 0.25;
        longTail.rotation.x = 0.10;
        tmpGroup.add(longTail);

        const bottomCurl = new THREE.Mesh(hp.twinBottomCurl, hairSentinel);
        bottomCurl.position.set(dir * 0.61, rootY - 0.59, 0.08);
        bottomCurl.scale.set(1.08, 0.90, 1.08);
        tmpGroup.add(bottomCurl);

        const b1 = new THREE.Mesh(hp.twinTie, tieMat);
        b1.position.set(dir * 0.44, rootY + 0.06, 0.10);
        const b2 = new THREE.Mesh(hp.twinPearl, pearlMat);
        b2.position.set(dir * 0.47, rootY + 0.12, 0.08);
        tmpGroup.add(b1, b2);
      });

    } else if (style === 'dango') {
      // [여자 3] 쌍경단 만두머리: 머리 위 양쪽에 큼직한 왕만두 번 2개가 우뚝 솟은 중화풍 뿌까 머리!
      const tieMat = this._makeSoftMaterial('#5cb8f0');
      const pearlMat = this._makeSoftMaterial('#ffd166');
      const bunY = isFullHat ? 0.16 : 0.44;
      [-1, 1].forEach((dir) => {
        const bun = new THREE.Mesh(hp.dangoBun, hairSentinel);
        bun.position.set(dir * 0.37, bunY, -0.01);
        tmpGroup.add(bun);

        const tie = new THREE.Mesh(hp.dangoTie, tieMat);
        tie.position.set(dir * 0.32, bunY - 0.09, 0.02);
        tie.rotation.x = Math.PI * 0.42;
        tie.rotation.y = dir * 0.55;
        tmpGroup.add(tie);

        const bead = new THREE.Mesh(hp.twinPearl, pearlMat);
        bead.position.set(dir * 0.33, bunY - 0.05, 0.14);
        tmpGroup.add(bead);
      });

    } else if (style === 'ponytail') {
      // [여자 4] 발랄 하이포니: 정면에서도 정수리 위로 높게 솟아오른 노란 왕슈슈와 통통한 분수형 하이 포니테일!
      const py = isFullHat ? 0.18 : 0.46;
      const scrunchie = new THREE.Mesh(hp.ponyBand, this._makeSoftMaterial('#ffd166'));
      scrunchie.position.set(0.06, py - 0.03, -0.10);
      scrunchie.rotation.x = 0.88;
      scrunchie.rotation.y = 0.22;
      tmpGroup.add(scrunchie);

      const topVol = new THREE.Mesh(hp.ponyTopVolume, hairSentinel);
      topVol.position.set(0.10, py + 0.10, -0.16);
      topVol.scale.set(1.18, 1.02, 1.15);
      tmpGroup.add(topVol);

      const pony = new THREE.Mesh(hp.ponyTail, hairSentinel);
      pony.position.set(0.16, py - 0.06, -0.38);
      pony.rotation.x = 0.72;
      pony.rotation.z = -0.28;
      tmpGroup.add(pony);

      const tip = new THREE.Mesh(hp.ponyTip, hairSentinel);
      tip.position.set(0.22, py - 0.26, -0.54);
      tmpGroup.add(tip);

    } else if (style === 'mermaid') {
      // [여자 5] 여신 웨이브장발: 여신 가르마 + 양쪽 어깨 앞과 등 뒤로 굵은 S컬 물결이 풍성하게 쏟아지는 긴 머리!
      [-1, 1].forEach((dir) => {
        const sideWave = new THREE.Mesh(hp.mermSide, hairSentinel);
        sideWave.position.set(dir * 0.44, -0.27, -0.01);
        sideWave.rotation.z = -dir * 0.09;
        tmpGroup.add(sideWave);

        const wave1 = new THREE.Mesh(hp.mermWaveNode, hairSentinel);
        wave1.position.set(dir * 0.42, -0.22, 0.15);
        wave1.scale.set(0.95, 0.88, 0.95);
        const wave2 = new THREE.Mesh(hp.mermWaveNode, hairSentinel);
        wave2.position.set(dir * 0.40, -0.45, 0.17);
        wave2.scale.set(1.02, 0.90, 0.98);
        tmpGroup.add(wave1, wave2);
      });
      [-0.25, 0, 0.25].forEach((bx) => {
        const backWave = new THREE.Mesh(hp.mermBack, hairSentinel);
        backWave.position.set(bx, -0.31, -0.30);
        backWave.rotation.x = 0.16;
        tmpGroup.add(backWave);
      });

    } else if (style === 'mediumlayer') {
      // [여자 6] 소녀 땋은머리: 양쪽 귀 아래로 동글동글 마디마디 땋아 어깨 앞으로 내려오는 소녀 브레이드 + 민트 리본!
      const bowMat = this._makeSoftMaterial('#64dfdf');
      [-1, 1].forEach((dir) => {
        const knots = [
          [dir * 0.42, -0.10, 0.06, 1.08],
          [dir * 0.43, -0.24, 0.12, 1.00],
          [dir * 0.42, -0.37, 0.16, 0.92],
          [dir * 0.40, -0.49, 0.19, 0.84]
        ];
        knots.forEach(([kx, ky, kz, ks]) => {
          const bNode = new THREE.Mesh(hp.braidBead, hairSentinel);
          bNode.position.set(kx, ky, kz);
          bNode.scale.set(ks, ks * 0.86, ks);
          tmpGroup.add(bNode);
        });
        const ribbon = new THREE.Mesh(hp.twinTie, bowMat);
        ribbon.position.set(dir * 0.40, -0.57, 0.21);
        ribbon.scale.set(0.98, 0.75, 0.98);
        const tip = new THREE.Mesh(hp.braidTip, hairSentinel);
        tip.position.set(dir * 0.40, -0.65, 0.22);
        tip.rotation.x = Math.PI;
        tmpGroup.add(ribbon, tip);
      });
      const nape = new THREE.Mesh(hp.nape, hairSentinel);
      nape.position.set(0, -0.11, -0.18);
      nape.scale.set(1.06, 0.72, 0.88);
      tmpGroup.add(nape);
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

  _bakeOutfitTexture() {
    const THREE = window.THREE;
    const outfitKey = this.config.outfit || 'marine';
    let tex = _sharedOutfitTexCache.get(outfitKey);
    if (!tex) {
      tex = window.Game.createBakedTexture(512, 512, (ctx, w, h) => {
        this._renderOutfitToCtx(ctx, w, h);
      });
      _sharedOutfitTexCache.set(outfitKey, tex);
    }
    let mat = _sharedTorsoMatCache.get(outfitKey);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.045,
        roughness: 0.72,
        metalness: 0.0
      });
      _sharedTorsoMatCache.set(outfitKey, mat);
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
    if (id === 'pearlresort') {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#f7f3ff');
      g.addColorStop(0.5, '#ffe9f3');
      g.addColorStop(1, '#e3f6ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (let x = 20; x < w; x += 40) {
        ctx.beginPath();
        ctx.arc(x, h * 0.58, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#9b8cff';
      ctx.fillRect(w * 0.48, h * 0.2, w * 0.04, h * 0.32);
      return true;
    }
    if (id === 'auroradress') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#a0f0ff');
      g.addColorStop(0.45, '#c6b8ff');
      g.addColorStop(1, '#ffc6e8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 6;
      for (let y = 90; y < h; y += 90) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 40) * 12);
        ctx.stroke();
      }
      return true;
    }
    if (id === 'frogsuit') {
      ctx.fillStyle = '#6ad47d';
      ctx.fillRect(0, 0, w, h);
      // 동그랗고 크림빛인 귀여운 청개구리 배
      ctx.fillStyle = '#f2fce8';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.58, 76, 125, 0, 0, Math.PI * 2);
      ctx.fill();
      // 멜빵 단추 & 귀여운 개구리 발바닥 포켓
      ctx.fillStyle = '#ffda66';
      [w * 0.5 - 48, w * 0.5 + 48].forEach(bx => {
        ctx.beginPath();
        ctx.arc(bx, h * 0.34, 10, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#53b868';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.56, 22, 0, Math.PI * 2);
      ctx.fill();
      [-18, 0, 18].forEach((ox, idx) => {
        ctx.beginPath();
        ctx.arc(w * 0.5 + ox, h * 0.48 - (idx === 1 ? 6 : 0), 7.5, 0, Math.PI * 2);
        ctx.fill();
      });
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
      ctx.fillStyle = '#344966';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f8fbff';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.60, 74, 130, 0, 0, Math.PI * 2);
      ctx.fill();
      // 노란 나비넥타이 & 단추
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 18, h * 0.33, 17, 10, -0.2, 0, Math.PI * 2);
      ctx.ellipse(w * 0.5 + 18, h * 0.33, 17, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.33, 8, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }
    if (id === 'bunny') {
      ctx.fillStyle = '#ffc8dd';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff5f8';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.58, 70, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      // 귀여운 당근 자수 포인트
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 14, h * 0.48);
      ctx.lineTo(w * 0.5 + 14, h * 0.48);
      ctx.lineTo(w * 0.5, h * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#52b788';
      ctx.beginPath();
      ctx.ellipse(w * 0.5 - 7, h * 0.45, 8, 5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(w * 0.5 + 7, h * 0.45, 8, 5, 0.4, 0, Math.PI * 2);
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
      // 하늘색 물방울 스카프
      ctx.fillStyle = '#72ddf7';
      ctx.fillRect(0, h * 0.24, w, 34);
      ctx.fillStyle = '#ffffff';
      for (let x = 24; x < w; x += 44) {
        ctx.beginPath();
        ctx.arc(x, h * 0.24 + 17, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    if (id === 'starmermaid') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffd6e0');
      g.addColorStop(0.42, '#90f1ef');
      g.addColorStop(1, '#56cfe1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 조개 비늘 패턴
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 4;
      for (let y = Math.floor(h * 0.44); y < h; y += 38) {
        for (let x = 20; x < w; x += 40) {
          ctx.beginPath();
          ctx.arc(x + ((y / 38) % 2) * 20, y, 16, 0, Math.PI);
          ctx.stroke();
        }
      }
      // 가슴 조개 장식
      ctx.fillStyle = '#ff9ebb';
      [-28, 28].forEach(ox => {
        ctx.beginPath();
        ctx.arc(w * 0.5 + ox, h * 0.36, 20, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#fffcf2';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.36, 8, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = '#70d8ed';
      ctx.fillRect(0, 0, w, h);
      const flowerColors = ['#fff7cf', '#ffadc4', '#ffffff'];
      for (let y = 60; y < h - 50; y += 85) {
        for (let x = 45; x < w; x += 90) {
          const c = flowerColors[(x + y) % flowerColors.length];
          ctx.fillStyle = c;
          for (let a = 0; a < 5; a++) {
            const ang = (a / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + Math.cos(ang) * 12, y + Math.sin(ang) * 12, 9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffd15c';
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    } else if (id === 'melon') {
      ctx.fillStyle = '#92f0bc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (let y = 55; y < h; y += 75) {
        for (let x = 40; x < w; x += 75) {
          const ox = x + ((y / 75) % 2) * 35;
          ctx.beginPath();
          ctx.arc(ox, y, 13, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    } else if (id === 'jellysuit') {
      // 몽환적인 연보라·분홍 그라데이션 해파리 요정 원피스
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#e6c4ff');
      grad.addColorStop(0.5, '#ffd9f5');
      grad.addColorStop(1, '#cfc2ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let x = 30; x < w; x += 64) {
        ctx.beginPath();
        ctx.arc(x, h * 0.42, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _buildOutfitExtras() {
    const THREE = window.THREE;
    this._clearGroup(this.outfitExtraGroup);

    const outfitId = this.config.outfit || 'marine';
    let entries = _sharedOutfitExtraTemplateCache.get(outfitId);
    if (!entries) {
      const tmp = new THREE.Group();
      if (outfitId === 'cherry' || outfitId === 'melon' || outfitId === 'jellysuit') {
        const colorMap = { cherry: '#ff8fab', melon: '#57cc99', jellysuit: '#e0aaff' };
        const frillMat = this._makeSoftMaterial(colorMap[outfitId]);
        const frillGeo = new THREE.CylinderGeometry(0.33, 0.45, 0.17, 24);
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
        // 토끼 딸기우유복: 핑크 프릴 스커트 + 뒤쪽 복슬복슬 하얀 토끼 꼬리 방울
        const frillMat = this._makeSoftMaterial('#ffafcc');
        const tailMat = this._makeSoftMaterial('#ffffff');
        const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.45, 0.16, 24), frillMat);
        frill.position.y = -0.12;
        tmp.add(frill);
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), tailMat);
        pom.position.set(0, -0.08, -0.36);
        tmp.add(pom);
      } else if (outfitId === 'sealsuit') {
        // 하프물범 잠수복: 하늘색 물방울 스카프 링 + 귀여운 물범 꼬리
        const scarfMat = this._makeSoftMaterial('#72ddf7');
        const tailMat = this._makeSoftMaterial('#f2f7fc');
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 12, 24), scarfMat);
        scarf.rotation.x = Math.PI / 2 + 0.08;
        scarf.position.set(0, 0.24, 0.0);
        tmp.add(scarf);
        const tail = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), tailMat);
        tail.scale.set(1.1, 0.55, 1.35);
        tail.position.set(0, -0.13, -0.34);
        tmp.add(tail);
      } else if (outfitId === 'starmermaid') {
        // 별빛 인어공주복: 진주 허리띠 + 반투명 에메랄드·코랄 인어 지느러미 페플럼
        const finMat = new THREE.MeshPhongMaterial({
          color: '#7ae7c7',
          emissive: '#226b68',
          specular: 0xffffff,
          shininess: 95,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide
        });
        const pearlMat = this._makeSoftMaterial('#fffcf2', { roughness: 0.2 });
        const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.19, 24), finMat);
        frill.position.y = -0.12;
        tmp.add(frill);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), pearlMat);
          p.position.set(Math.cos(a) * 0.32, -0.03, Math.sin(a) * 0.32);
          tmp.add(p);
        }
      }
      entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      _sharedOutfitExtraTemplateCache.set(outfitId, entries);
    }

    for (let i = 0; i < entries.length; i++) {
      this.outfitExtraGroup.add(new THREE.Mesh(entries[i].geo, entries[i].mat));
    }
  }

  _buildHeadgear() {
    const THREE = window.THREE;
    this._clearGroup(this.headgearGroup);
    this.gogglesRig = null;

    const hg = this.config.headgear;
    if (!hg || hg === 'none') return;

    let tpl = _sharedHeadgearTemplateCache.get(hg);
    if (!tpl) {
      const tmp = new THREE.Group();
      const isGoggles = hg === 'goggles';

      if (hg === 'cap') {
        // 챙이 앞으로 나온 서퍼 야구모자
        const capMat = this._makeSoftMaterial('#4ea8de');
        const brimMat = this._makeSoftMaterial('#ffffff');
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.495, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
        dome.scale.set(1.05, 0.88, 1.08);
        dome.position.set(0, 0.12, -0.02);
        dome.rotation.x = -0.10;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.035, 22, 1, false, -Math.PI / 2, Math.PI), brimMat);
        brim.scale.set(1.15, 1, 1.2);
        brim.position.set(0, 0.21, 0.37);
        brim.rotation.x = 0.12;
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), brimMat);
        btn.position.set(0, 0.55, -0.06);
        tmp.add(dome, brim, btn);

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

        // 앞머리·두상 볼륨(z ≈ 0.525) 바깥을 여유 있게 감싸며 머리카락에 파묻히지 않는 입체 스트랩
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.512, 0.028, 12, 36), strapMat);
        strap.rotation.x = Math.PI / 2;
        strap.scale.set(1.04, 1.13, 1);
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
        const strawMat = this._makeSoftMaterial('#f4d58d');
        const ribbonMat = this._makeSoftMaterial('#ff758f');

        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.69, 0.05, 32), strawMat);
        brim.position.set(0, 0.31, 0);
        brim.rotation.x = -0.10;
        tmp.add(brim);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.425, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat);
        dome.scale.set(1.04, 0.92, 1.06);
        dome.position.set(0, 0.31, -0.01);
        dome.rotation.x = -0.10;
        tmp.add(dome);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.44, 0.07, 28), ribbonMat);
        band.position.set(0, 0.35, -0.01);
        band.rotation.x = -0.10;
        tmp.add(band);

      } else if (hg === 'flower') {
        const flGroup = new THREE.Group();
        flGroup.position.set(0.38, 0.22, 0.28);
        flGroup.rotation.z = -0.4;
        flGroup.rotation.y = 0.4;

        const petalMat = this._makeSoftMaterial('#ffffff');
        const centerMat = this._makeSoftMaterial('#ffd166');
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), petalMat);
          petal.scale.set(0.85, 1.25, 0.4);
          petal.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
          petal.rotation.z = a - Math.PI / 2;
          flGroup.add(petal);
        }
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), centerMat);
        center.position.z = 0.025;
        flGroup.add(center);
        tmp.add(flGroup);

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
        // 쫑긋 토끼귀 밴드: 푹신한 하얀·분홍 토끼 귀와 귀여운 당근 장식 헤어밴드
        const whiteMat = this._makeSoftMaterial('#fff8fb');
        const pinkMat = this._makeSoftMaterial('#ff9ebb');
        const bandMat = this._makeSoftMaterial('#ffafcc');

        const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.028, 10, 26, Math.PI), bandMat);
        band.position.set(0, 0.12, 0.02);
        band.rotation.x = -0.15;
        tmp.add(band);

        [-1, 1].forEach(dir => {
          const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 10, 14), whiteMat);
          ear.scale.set(1.0, 1.0, 0.52);
          ear.position.set(dir * 0.19, 0.66, 0.05);
          ear.rotation.z = -dir * 0.16;
          ear.rotation.x = 0.08;
          tmp.add(ear);

          const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.21, 8, 12), pinkMat);
          inner.scale.set(1.0, 1.0, 0.42);
          inner.position.set(dir * 0.19, 0.65, 0.085);
          inner.rotation.z = -dir * 0.16;
          inner.rotation.x = 0.08;
          tmp.add(inner);
        });

      } else if (hg === 'halo') {
        // 바다천사 별빛링: 머리 위에서 영롱하게 빛나는 황금·진주 별빛 천사 고리
        const haloMat = new THREE.MeshPhongMaterial({
          color: '#ffe885',
          emissive: '#f5b700',
          specular: 0xffffff,
          shininess: 120
        });
        const starMat = this._makeSoftMaterial('#fffcf2', { roughness: 0.15 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 14, 32), haloMat);
        ring.rotation.x = Math.PI / 2 - 0.12;
        ring.position.set(0, 0.66, -0.02);
        tmp.add(ring);

        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), starMat);
          gem.position.set(Math.cos(a) * 0.32, 0.66 + Math.sin(a) * 0.038, -0.02 + Math.sin(a) * 0.32);
          tmp.add(gem);
        }
      }

      const entries = window.Game.BatchUtils
        ? window.Game.BatchUtils.extractGroupTemplate(tmp)
        : tmp.children.filter(c => c.isMesh).map(c => ({ geo: c.geometry, mat: c.material }));
      tpl = { isGoggles, entries };
      _sharedHeadgearTemplateCache.set(hg, tpl);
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

    let tpl = _sharedFloatieTemplateCache.get(fl);
    if (!tpl) {
      const tmpBody = new THREE.Group();
      const tmpFin = new THREE.Group();

      if (fl === 'orca') {
        const blackMat = this._makeSoftMaterial('#2b2d42');
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), blackMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        const belly = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.1, 12, 32), whiteMat);
        belly.rotation.x = Math.PI / 2;
        belly.position.y = -0.11;
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 12), blackMat);
        fin.scale.set(0.4, 1, 1);
        fin.position.set(0, 0.16, -0.42);
        fin.rotation.x = -0.35;
        [-1, 1].forEach(dir => {
          const spot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), whiteMat);
          spot.scale.set(1.3, 0.7, 0.5);
          spot.position.set(dir * 0.12, 0.02, 0.53);
          tmpBody.add(spot);
        });
        tmpBody.add(ring, belly, fin);

      } else if (fl === 'surfboard') {
        const boardMat = this._makeSoftMaterial('#ffd166');
        const stripeMat = this._makeSoftMaterial('#ff6b6b');
        const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 10, 16), boardMat);
        board.scale.set(1, 1, 0.22);
        board.position.set(0, 0.12, -0.36);
        board.rotation.z = 0.18;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.07), stripeMat);
        stripe.position.set(0, 0.12, -0.36);
        stripe.rotation.z = 0.18;
        tmpBody.add(board, stripe);

      } else if (fl === 'turtleshell') {
        const shellMat = this._makeSoftMaterial('#57a773');
        const plateMat = this._makeSoftMaterial('#a7d676');
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), shellMat);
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
          wing.position.set(dir * 0.24, 0.16, -0.3);
          wing.rotation.set(0.12, -dir * 0.32, dir * 0.35);
          const low = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), capeMat);
          low.scale.set(1.05, 0.7, 0.14);
          low.position.set(dir * 0.2, -0.04, -0.3);
          low.rotation.set(0.12, -dir * 0.28, -dir * 0.25);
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
        const breadMat = this._makeSoftMaterial('#f4a261');
        const icingMat = this._makeSoftMaterial('#ff70a6');

        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), breadMat);
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = -0.07;
        tmpBody.add(baseRing);

        const topIcing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.148, 16, 32, Math.PI * 2), icingMat);
        topIcing.rotation.x = Math.PI / 2;
        topIcing.scale.set(1, 1, 0.55);
        topIcing.position.y = -0.01;
        tmpBody.add(topIcing);

        const spColors = ['#ffd166', '#70d6ff', '#ffffff', '#9bf6ff'];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const sp = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.018, 0.05, 6, 8),
            this._makeSoftMaterial(spColors[i % spColors.length])
          );
          sp.position.set(Math.cos(a) * 0.41, 0.08, Math.sin(a) * 0.41);
          sp.rotation.set(Math.PI / 2, 0, a + 0.6);
          tmpBody.add(sp);
        }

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

        const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.25, 14, 18), tankMat);
        tank.position.set(0, 0.06, -0.35);
        tmpBody.add(tank);

        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 12), valveMat);
        valve.position.set(0, 0.27, -0.35);
        tmpBody.add(valve);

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
        const shellMat = this._makeSoftMaterial('#ff9ebb');
        const strapMat = this._makeSoftMaterial('#fff1e6');

        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 16), shellMat);
        shell.scale.set(1.1, 1.0, 0.55);
        shell.position.set(0, 0.05, -0.34);
        tmpBody.add(shell);

        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.024, 10, 28), strapMat);
        strap.rotation.y = Math.PI / 4;
        strap.rotation.x = 0.6;
        tmpBody.add(strap);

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

      } else if (fl === 'flamingo') {
        // 핑크 홍학튜브: 우아하게 솟은 목과 귀여운 홍학 얼굴, 양옆 날개 깃털!
        const pinkMat = this._makeSoftMaterial('#ff8fab');
        const wingMat = this._makeSoftMaterial('#ffb3c6');
        const beakMat = this._makeSoftMaterial('#fff8fb');
        const tipMat = this._makeSoftMaterial('#222831');

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), pinkMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 10, 14), pinkMat);
        neck.position.set(0, 0.16, 0.44);
        neck.rotation.x = -0.18;
        tmpBody.add(neck);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), pinkMat);
        head.position.set(0, 0.31, 0.47);
        tmpBody.add(head);

        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.12, 12), beakMat);
        beak.position.set(0, 0.28, 0.56);
        beak.rotation.x = Math.PI * 0.58;
        tmpBody.add(beak);

        const beakTip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.055, 10), tipMat);
        beakTip.position.set(0, 0.26, 0.60);
        beakTip.rotation.x = Math.PI * 0.65;
        tmpBody.add(beakTip);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), tipMat);
          eye.position.set(dir * 0.068, 0.32, 0.52);
          tmpBody.add(eye);

          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), wingMat);
          wing.scale.set(0.45, 0.72, 1.45);
          wing.position.set(dir * 0.48, 0.01, -0.04);
          tmpBody.add(wing);
        });

      } else if (fl === 'axolotl') {
        // 우파루파 튜브: 파스텔 핑크 튜브에 양옆 3쌍의 분홍 아가미 뿔이 달린 귀여운 우파루파!
        const bodyMat = this._makeSoftMaterial('#ffc8dd');
        const gillMat = this._makeSoftMaterial('#ff5d8f');
        const eyeMat = this._makeSoftMaterial('#2b2d42');

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.145, 18, 32), bodyMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.06;
        tmpBody.add(ring);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 16), bodyMat);
        head.scale.set(1.28, 0.88, 1.02);
        head.position.set(0, 0.11, 0.44);
        tmpBody.add(head);

        [-1, 1].forEach(dir => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), eyeMat);
          eye.position.set(dir * 0.10, 0.15, 0.58);
          tmpBody.add(eye);

          [-0.06, 0.02, 0.10].forEach((gy, gi) => {
            const gill = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.075, 6, 8), gillMat);
            gill.position.set(dir * 0.23, 0.13 + gy, 0.43 - gi * 0.02);
            gill.rotation.z = -dir * (1.1 - gi * 0.25);
            tmpBody.add(gill);
          });
        });

        const tailFin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), gillMat);
        tailFin.scale.set(0.35, 0.85, 1.45);
        tailFin.position.set(0, 0.04, -0.48);
        tmpBody.add(tailFin);

      } else if (fl === 'frogfins') {
        // 개구리 물갈퀴팩: 등에 메는 동그란 왕눈이 개구리 배낭 + 양발 초록 물갈퀴 오리발!
        const frogGreen = this._makeSoftMaterial('#5ec972');
        const bellyMat = this._makeSoftMaterial('#e9fce9');
        const whiteMat = this._makeSoftMaterial('#ffffff');
        const pupilMat = this._makeSoftMaterial('#222831');
        const yellowMat = this._makeSoftMaterial('#ffd166');

        const pack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), frogGreen);
        pack.scale.set(1.08, 1.0, 0.58);
        pack.position.set(0, 0.07, -0.33);
        tmpBody.add(pack);

        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bellyMat);
        belly.scale.set(1.05, 0.9, 0.35);
        belly.position.set(0, 0.03, -0.42);
        tmpBody.add(belly);

        [-1, 1].forEach(dir => {
          const eyeBump = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), frogGreen);
          eyeBump.position.set(dir * 0.11, 0.26, -0.34);
          tmpBody.add(eyeBump);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.050, 10, 10), whiteMat);
          eye.position.set(dir * 0.11, 0.265, -0.37);
          tmpBody.add(eye);
          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), pupilMat);
          pupil.position.set(dir * 0.11, 0.265, -0.41);
          tmpBody.add(pupil);
        });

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

      } else if (fl === 'clamfloat') {
        // 진주조개 플로트: 등 뒤에서 영롱하게 빛나는 대형 파스텔 조개와 진주 구슬!
        const shellMat = this._makeSoftMaterial('#ffb3c6');
        const innerMat = this._makeSoftMaterial('#fff0f5');
        const pearlMat = new THREE.MeshPhongMaterial({
          color: '#fffcf2',
          emissive: '#ffe5ec',
          specular: 0xffffff,
          shininess: 120
        });

        const backShell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 16), shellMat);
        backShell.scale.set(1.18, 1.08, 0.38);
        backShell.position.set(0, 0.10, -0.34);
        tmpBody.add(backShell);

        const innerShell = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 14), innerMat);
        innerShell.scale.set(1.12, 1.02, 0.32);
        innerShell.position.set(0, 0.09, -0.38);
        tmpBody.add(innerShell);

        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), pearlMat);
        pearl.position.set(0, 0.06, -0.44);
        tmpBody.add(pearl);

      } else if (fl === 'angelwings') {
        // 아기천사 날개: 등 뒤에서 포근하게 퍼지는 순백색 3단 날개와 황금 별장식!
        const featherMat = this._makeSoftMaterial('#ffffff', { roughness: 0.22 });
        const goldMat = this._makeSoftMaterial('#ffd166', { roughness: 0.2 });

        const centerStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
        centerStar.position.set(0, 0.14, -0.31);
        tmpBody.add(centerStar);

        [-1, 1].forEach(dir => {
          [0, 1, 2].forEach(tier => {
            const feather = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 - tier * 0.01, 0.22 - tier * 0.04, 10, 12), featherMat);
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
      _sharedFloatieTemplateCache.set(fl, tpl);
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

    if (this.happyTimer > 0) {
      this.happyTimer -= dt;
      if (this.happyTimer <= 0) {
        this.expression = 'normal';
        this._syncExpressionTexture();
      }
    } else if (this._crowdLODTier < 2) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        if (this.expression === 'normal') {
          this.expression = 'blink';
          this._syncExpressionTexture();
          this.blinkTimer = 0.11;
        } else {
          this.expression = 'normal';
          this._syncExpressionTexture();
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
    case 'eye_jewel': return `<ellipse cx="26" cy="41" rx="9.5" ry="11" fill="#261c28"/><ellipse cx="54" cy="41" rx="9.5" ry="11" fill="#261c28"/><ellipse cx="26" cy="42.5" rx="7.6" ry="8.4" fill="#3b72f2"/><ellipse cx="54" cy="42.5" rx="7.6" ry="8.4" fill="#3b72f2"/><ellipse cx="26" cy="45" rx="6" ry="5" fill="#64dfdf"/><ellipse cx="54" cy="45" rx="6" ry="5" fill="#64dfdf"/><circle cx="26" cy="41.5" r="4" fill="#1d1422"/><circle cx="54" cy="41.5" r="4" fill="#1d1422"/><circle cx="23" cy="38" r="3.2" fill="#fff"/><circle cx="51" cy="38" r="3.2" fill="#fff"/><path d="M36 53 Q40 57 44 53" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'eye_bean': return `<ellipse cx="25" cy="28.5" rx="5.5" ry="2.8" fill="#523a32"/><ellipse cx="55" cy="28.5" rx="5.5" ry="2.8" fill="#523a32"/><ellipse cx="26" cy="41.5" rx="5.5" ry="7.8" fill="#1f1514"/><ellipse cx="54" cy="41.5" rx="5.5" ry="7.8" fill="#1f1514"/><circle cx="24" cy="38.5" r="2.2" fill="#fff"/><circle cx="52" cy="38.5" r="2.2" fill="#fff"/><circle cx="15" cy="48" r="1.6" fill="#964e3a"/><circle cx="19" cy="50" r="1.6" fill="#964e3a"/><circle cx="61" cy="50" r="1.6" fill="#964e3a"/><circle cx="65" cy="48" r="1.6" fill="#964e3a"/><path d="M36 55 L40 52 L44 55" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'eye_smile': return `<path d="M17 42 Q26 31 35 42 M45 42 Q54 31 63 42" stroke="#35221e" stroke-width="3.8" fill="none" stroke-linecap="round"/><path d="M34 52 Q40 61 46 52 Z" fill="#ff5c8a" stroke="#633232" stroke-width="2"/>`;
    case 'eye_cat': return `<path d="M15 42 Q26 30 35 39 Q26 50 15 42 Z M45 39 Q54 30 65 42 Q54 50 45 39 Z" fill="#241814"/><ellipse cx="26" cy="41" rx="7" ry="6" fill="#ffbe0b"/><ellipse cx="54" cy="41" rx="7" ry="6" fill="#ffbe0b"/><ellipse cx="26" cy="41" rx="1.8" ry="5.5" fill="#1a110e"/><ellipse cx="54" cy="41" rx="1.8" ry="5.5" fill="#1a110e"/><path d="M15 39 L11 33 M65 39 L69 33" stroke="#241814" stroke-width="2.8" stroke-linecap="round"/><path d="M34 53 Q37 57 40 53 Q43 57 46 53" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'eye_dreamy': return `<ellipse cx="26" cy="43.5" rx="9" ry="6.5" fill="#7b5de8"/><ellipse cx="54" cy="43.5" rx="9" ry="6.5" fill="#7b5de8"/><ellipse cx="26" cy="45.5" rx="6.5" ry="4" fill="#72efdd"/><ellipse cx="54" cy="45.5" rx="6.5" ry="4" fill="#72efdd"/><line x1="16" y1="39" x2="36" y2="39" stroke="#35221e" stroke-width="3.8" stroke-linecap="round"/><line x1="44" y1="39" x2="64" y2="39" stroke="#35221e" stroke-width="3.8" stroke-linecap="round"/><circle cx="40" cy="54" r="3.2" fill="#ff7597" stroke="#633232" stroke-width="1.8"/>`;
    case 'eye_wink': return `<ellipse cx="26" cy="41" rx="9.5" ry="11" fill="#1b4332"/><ellipse cx="26" cy="43" rx="7.6" ry="8.4" fill="#2ec4b6"/><circle cx="26" cy="41.5" r="4" fill="#1d1422"/><circle cx="23" cy="38" r="3" fill="#fff"/><path d="M62 34 L46 41 L62 48" stroke="#35221e" stroke-width="3.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M35 52 Q40 56 45 52" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="42" cy="56" rx="3" ry="3.4" fill="#ff6b8b" stroke="#633232" stroke-width="1.6"/>`;
    case 'eye_starry': return `<ellipse cx="26" cy="41" rx="9.5" ry="11" fill="#2d1b4e"/><ellipse cx="54" cy="41" rx="9.5" ry="11" fill="#2d1b4e"/><ellipse cx="26" cy="42.5" rx="7.8" ry="8.6" fill="#7b2cbf"/><ellipse cx="54" cy="42.5" rx="7.8" ry="8.6" fill="#7b2cbf"/><polygon points="26,32 28.5,38.5 35,41 28.5,43.5 26,50 23.5,43.5 17,41 23.5,38.5" fill="#ffd166"/><polygon points="54,32 56.5,38.5 63,41 56.5,43.5 54,50 51.5,43.5 45,41 51.5,38.5" fill="#ffd166"/><path d="M35 53 Q40 51 45 53 Q40 59 35 53 Z" fill="#ff6b8b" stroke="#633232" stroke-width="1.8"/>`;
    case 'eye_heart': return `<ellipse cx="26" cy="41" rx="9.5" ry="11" fill="#4a1532"/><ellipse cx="54" cy="41" rx="9.5" ry="11" fill="#4a1532"/><ellipse cx="26" cy="42.5" rx="7.8" ry="8.6" fill="#ff4d88"/><ellipse cx="54" cy="42.5" rx="7.8" ry="8.6" fill="#ff4d88"/><path d="M26 48 C19 43 20 35 26 39 C32 35 33 43 26 48 Z" fill="#fff"/><path d="M54 48 C47 43 48 35 54 39 C60 35 61 43 54 48 Z" fill="#fff"/><path d="M38 51 Q42 52.5 39 54 Q42 55.5 38 57" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'eye_cool': return `<line x1="17" y1="29" x2="35" y2="29" stroke="#3b2822" stroke-width="3.2" stroke-linecap="round"/><line x1="45" y1="29" x2="63" y2="29" stroke="#3b2822" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="26" cy="42" rx="9.5" ry="7.2" fill="#fff" stroke="#221824" stroke-width="2"/><ellipse cx="54" cy="42" rx="9.5" ry="7.2" fill="#fff" stroke="#221824" stroke-width="2"/><circle cx="26" cy="40.5" r="5.5" fill="#0077b6"/><circle cx="54" cy="40.5" r="5.5" fill="#f77f00"/><circle cx="26" cy="40.5" r="2.6" fill="#14121d"/><circle cx="54" cy="40.5" r="2.6" fill="#14121d"/><line x1="16" y1="37" x2="36" y2="37" stroke="#221824" stroke-width="3.4" stroke-linecap="round"/><line x1="44" y1="37" x2="64" y2="37" stroke="#221824" stroke-width="3.4" stroke-linecap="round"/><path d="M35 54 Q41 55 45 51.5" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'eye_boba': return `<ellipse cx="25" cy="28" rx="5.5" ry="2.8" fill="#523a32"/><ellipse cx="55" cy="28" rx="5.5" ry="2.8" fill="#523a32"/><circle cx="26" cy="42" r="11" fill="#201310"/><circle cx="54" cy="42" r="11" fill="#201310"/><circle cx="22.5" cy="38.5" r="4" fill="#fff"/><circle cx="50.5" cy="38.5" r="4" fill="#fff"/><circle cx="29" cy="45" r="2.2" fill="#fff"/><circle cx="57" cy="45" r="2.2" fill="#fff"/><circle cx="40" cy="54" r="3.2" fill="#ff7597" stroke="#633232" stroke-width="1.8"/>`;
    case 'eye_gentle': return `<path d="M17 32 Q25 27 33 27 M63 32 Q55 27 47 27" stroke="#523a32" stroke-width="2.8" fill="none" stroke-linecap="round"/><ellipse cx="26" cy="42" rx="9.2" ry="8.5" transform="rotate(-12 26 42)" fill="#4a2c1d"/><ellipse cx="54" cy="42" rx="9.2" ry="8.5" transform="rotate(12 54 42)" fill="#4a2c1d"/><ellipse cx="26" cy="43" rx="7.2" ry="6.5" fill="#b06d4a"/><ellipse cx="54" cy="43" rx="7.2" ry="6.5" fill="#b06d4a"/><circle cx="23.5" cy="39.5" r="3.2" fill="#fff"/><circle cx="51.5" cy="39.5" r="3.2" fill="#fff"/><path d="M36 53 Q40 57 44 53" stroke="#633232" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case 'eye_emerald': return `<line x1="17" y1="27" x2="34" y2="31" stroke="#3b2822" stroke-width="3" stroke-linecap="round"/><line x1="63" y1="27" x2="46" y2="31" stroke="#3b2822" stroke-width="3" stroke-linecap="round"/><ellipse cx="26" cy="41.5" rx="9.5" ry="9" fill="#fff" stroke="#1b2422" stroke-width="2"/><ellipse cx="54" cy="41.5" rx="9.5" ry="9" fill="#fff" stroke="#1b2422" stroke-width="2"/><circle cx="26.5" cy="41.5" r="6.5" fill="#10b981"/><circle cx="53.5" cy="41.5" r="6.5" fill="#10b981"/><polygon points="26.5,37 28.5,41.5 26.5,46 24.5,41.5" fill="#0b2e26"/><polygon points="53.5,37 55.5,41.5 53.5,46 51.5,41.5" fill="#0b2e26"/><path d="M34 52 Q40 59 46 52 Z" fill="#ff5c8a" stroke="#633232" stroke-width="1.8"/><polygon points="36,52.5 37.5,56 39,52.5" fill="#fff"/>`;
    default: return '';
  }
}

function _thumbHair(style, hair, skin) {
  const isShortMale = (style === 'boycut' || style === 'surfcut' || style === 'leafcut' || style === 'apple' || style === 'fluffy');
  const cap = isShortMale
    ? `<path d="M17 40 Q15 15 40 14 Q65 15 63 40 Q59 23 40 22 Q21 23 17 40 Z" fill="${hair}"/>`
    : `<path d="M15 45 Q13 14 40 13 Q67 14 65 45 Q61 24 40 23 Q19 24 15 45 Z" fill="${hair}"/>`;
  const fullBangs = `<path d="M18 28 Q22 16 40 15 Q58 16 62 28 L60 36 L47 36 L45 29 L42 36 L20 36 Z" fill="${hair}"/>`;
  const choppyBangs = `<path d="M19 26 Q23 16 40 15 Q57 16 61 26 L59 31 L21 31 Z" fill="${hair}"/>`;
  const cropBangs = `<path d="M19 26 Q24 16 40 15 Q56 16 61 26 L59 29 Q40 27 21 29 Z" fill="${hair}"/>`;
  const partedBangs = `<path d="M16 36 Q20 15 40 15 Q60 15 64 36 Q52 20 40 18 Q28 20 16 36 Z" fill="${hair}"/>`;
  const sideSweepBangs = `<path d="M17 34 Q22 15 42 15 Q60 17 63 35 Q46 29 29 22 Q23 28 17 34 Z" fill="${hair}"/>`;
  const spikyBangs = `<path d="M17 28 L23 36 L29 25 L36 37 L43 25 L50 36 L56 25 L63 34 Q60 16 40 15 Q20 16 17 28 Z" fill="${hair}"/>`;
  const curlyBangs = `<circle cx="24" cy="26" r="7" fill="${hair}"/><circle cx="34" cy="24" r="7.5" fill="${hair}"/><circle cx="46" cy="24" r="7.5" fill="${hair}"/><circle cx="56" cy="26" r="7" fill="${hair}"/><circle cx="30" cy="18" r="7" fill="${hair}"/><circle cx="40" cy="16" r="7.5" fill="${hair}"/><circle cx="50" cy="18" r="7" fill="${hair}"/>`;
  const pompadour = `<ellipse cx="41" cy="17" rx="19" ry="8.5" fill="${hair}" transform="rotate(-8 41 17)"/>`;

  const back = {
    bob: `<path d="M13 34 Q10 58 26 62 L25 36 Z M67 34 Q70 58 54 62 L55 36 Z" fill="${hair}"/>`,
    twintail: `<path d="M14 27 Q3 42 9 68 Q19 64 19 36 Z M66 27 Q77 42 71 68 Q61 64 61 36 Z" fill="${hair}"/><circle cx="17" cy="28" r="4" fill="#ff7aa2"/><circle cx="63" cy="28" r="4" fill="#ff7aa2"/>`,
    dango: `<circle cx="22" cy="15" r="10" fill="${hair}"/><circle cx="58" cy="15" r="10" fill="${hair}"/><circle cx="24" cy="21" r="3.2" fill="#ffd166"/><circle cx="56" cy="21" r="3.2" fill="#ffd166"/>`,
    ponytail: `<path d="M40 7 Q66 5 68 38 Q56 32 48 18 Z" fill="${hair}"/><rect x="34" y="13" width="13" height="5" rx="2.5" fill="#ffd166"/>`,
    apple: ``,
    fluffy: ``,
    mermaid: `<path d="M13 34 Q6 50 14 74 Q24 72 25 40 Z M67 34 Q74 50 66 74 Q56 72 55 40 Z" fill="${hair}"/><circle cx="16" cy="54" r="6" fill="${hair}"/><circle cx="64" cy="54" r="6" fill="${hair}"/><circle cx="18" cy="66" r="6.2" fill="${hair}"/><circle cx="62" cy="66" r="6.2" fill="${hair}"/>`,
    mediumlayer: `<circle cx="17" cy="44" r="5.5" fill="${hair}"/><circle cx="18" cy="53" r="5" fill="${hair}"/><circle cx="19" cy="61" r="4.5" fill="${hair}"/><circle cx="19" cy="67" r="3.2" fill="#64dfdf"/><circle cx="63" cy="44" r="5.5" fill="${hair}"/><circle cx="62" cy="53" r="5" fill="${hair}"/><circle cx="61" cy="61" r="4.5" fill="${hair}"/><circle cx="61" cy="67" r="3.2" fill="#64dfdf"/>`,
    wolfcut: `<path d="M14 35 L6 48 L15 49 L8 64 L22 57 L24 38 Z M66 35 L74 48 L65 49 L72 64 L58 57 L56 38 Z" fill="${hair}"/>`,
    leafcut: `<path d="M14 30 Q9 22 18 18 L22 35 Z M66 30 Q71 22 62 18 L58 35 Z" fill="${hair}"/>`,
    surfcut: ``,
    boycut: `<polygon points="33,15 28,3 40,13" fill="${hair}"/><polygon points="41,14 48,3 48,15" fill="${hair}"/><polygon points="15,34 6,27 16,25" fill="${hair}"/><polygon points="65,34 74,27 64,25" fill="${hair}"/>`
  }[style] || '';

  const frontMap = {
    bob: fullBangs,
    twintail: fullBangs,
    dango: choppyBangs,
    ponytail: sideSweepBangs,
    apple: cropBangs,
    fluffy: curlyBangs,
    mermaid: partedBangs,
    mediumlayer: partedBangs,
    wolfcut: spikyBangs,
    leafcut: partedBangs,
    surfcut: pompadour,
    boycut: spikyBangs
  };
  const frontLayer = frontMap[style] || fullBangs;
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
  const key = `v31|${category}|${itemId}|${hair}|${skin}`;
  if (_wardrobeThumbCache.has(key)) return _wardrobeThumbCache.get(key);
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
