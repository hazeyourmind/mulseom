// [v491] 커스텀 소원 풍등 4종(전통 한지 · 해파리 · 물고기 · 고래) + 뚜렷한 4색(크림·핑크·블루·연두) + 실시간 3D 프리뷰/썸네일 + 오로라 축제
(function () {
  window.Game = window.Game || {};

  const COOP_GOAL = 5;
  const FESTIVAL_DURATION_SEC = 45.0;

  const LANTERN_SHAPES = [
    { id: 0, key: 'classic', cost: 3, ko: '전통 한지 풍등', en: 'Classic Paper Lantern', ja: '伝統の和紙ランタン', descKo: '따뜻한 속광과 금빛 술이 달린 한지 풍등', descEn: 'Classic paper sky lantern with tassel', descJa: '温かい内光と金の房が付いた伝統ランタン' },
    { id: 1, key: 'jellyfish', cost: 5, ko: '해파리 풍등', en: 'Jellyfish Lantern', ja: 'クラゲランタン', descKo: '물결 프릴 갓과 살랑이는 빛의 촉수 풍등', descEn: 'Frilled bell lantern with flowing tentacles', descJa: '波フリルの傘と揺れる光の触手ランタン' },
    { id: 2, key: 'fish', cost: 8, ko: '물고기 풍등', en: 'Fish Lantern', ja: 'お魚ランタン', descKo: '하늘거리는 베일 지느러미의 바다 물고기 풍등', descEn: 'Veil-finned sea fish lantern drifting skyward', descJa: 'ひらひら揺れるベールヒレの海魚ランタン' },
    { id: 3, key: 'whale', cost: 10, ko: '아기 고래 풍등', en: 'Baby Whale Lantern', ja: '子クジラランタン', descKo: '우아한 꼬리치기로 밤하늘을 헤엄치는 고래 풍등', descEn: 'Sculpted luminous whale gliding across the sky', descJa: '優雅に尾を振り夜空を泳ぐクジラランタン' }
  ];

  // 확실하게 대비되는 4가지 색상 팔레트 (크림 · 핑크 · 블루 · 연두)
  const LANTERN_COLORS = [
    { id: 0, ko: '크림', en: 'Cream', ja: 'クリーム', hex: '#f3d285', top: '#b88842', mid: '#e8c474', bot: '#faebc4', accent: '#dfb458', emissive: '#b57c24', glow: 0xffe094 },
    { id: 1, ko: '핑크', en: 'Pink', ja: 'ピンク', hex: '#f07ba6', top: '#b83568', mid: '#ea72a2', bot: '#fbc8dd', accent: '#e0588d', emissive: '#a82c5e', glow: 0xff9bc4 },
    { id: 2, ko: '블루', en: 'Blue', ja: 'ブルー', hex: '#4eb6f0', top: '#145894', mid: '#3da4e6', bot: '#b2e3ff', accent: '#2c93d8', emissive: '#146aa8', glow: 0x7dd3fc },
    { id: 3, ko: '연두', en: 'Lime', ja: 'ライム', hex: '#68d47c', top: '#227a44', mid: '#58c96e', bot: '#c4f5cb', accent: '#3eb858', emissive: '#1e8042', glow: 0x86efac }
  ];

  let initialized = false;
  let boundApp = null;
  let coopCount = 0;
  let festivalRemain = 0;
  let festivalSeq = 0;
  let lastTriggeredFestivalSeq = 0;
  let lastRewardedFestivalSeq = 0;
  let serverFestivalEndsAtMs = 0;
  let pendingLocalFallbackTimer = null;
  let shootingStarAcc = 0;
  let festivalWaveAcc = 0;
  let lanterns = [];
  let lanternGroup = null;

  let sharedAssetsReady = false;
  let sharedPaperGeo = null;
  let sharedRimGeo = null;
  let sharedWireGeo = null;
  let sharedFlameGeo = null;
  let sharedJellyBellGeo = null;
  let sharedFishBodyGeo = null;
  let sharedWhaleBodyGeo = null;
  let sharedPaperTexByColor = null;
  let sharedBodyTexByColor = null;
  let sharedGlowSpriteTex = null;
  let sharedRimMat = null;
  let sharedTasselMat = null;
  let sharedFlameMat = null;
  let sharedEyeMat = null;
  let sharedHighlightMat = null;
  let sharedBellyMat = null;

  let lastJuiceAt = 0;
  let tagLayerEl = null;

  // 오프스크린 3D 썸네일 & 실시간 회전 프리뷰 상태 (WebGL 컨텍스트 추가 생성 0개!)
  const thumbCache = new Map();
  let studioState = null;
  let previewSession = {
    active: false,
    canvas: null,
    shapeIdx: 0,
    colorIdx: 0,
    built: null,
    rotY: 0.42,
    userRotOffset: 0,
    age: 0,
    acc: 0
  };

  function getLang() {
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
    }
    if (typeof window.mulseomLang === 'function') {
      const l = window.mulseomLang();
      if (l === 'en' || l === 'ja') return l;
    }
    return 'ko';
  }

  function ensureTagLayer() {
    if (typeof document === 'undefined') return null;
    if (!tagLayerEl) {
      tagLayerEl = document.getElementById('wish-lantern-tags-layer');
      if (!tagLayerEl) {
        tagLayerEl = document.createElement('div');
        tagLayerEl.id = 'wish-lantern-tags-layer';
        document.body.appendChild(tagLayerEl);
      }
    }
    return tagLayerEl;
  }

  function ensureSharedAssets() {
    if (sharedAssetsReady || !window.THREE) return sharedAssetsReady;
    const THREE = window.THREE;

    // 1) 전통 한지 풍등 곡면 (Lathe)
    const paperPts = [
      new THREE.Vector2(0.145, 0.00),
      new THREE.Vector2(0.178, 0.12),
      new THREE.Vector2(0.232, 0.29),
      new THREE.Vector2(0.248, 0.45),
      new THREE.Vector2(0.214, 0.57),
      new THREE.Vector2(0.122, 0.63),
      new THREE.Vector2(0.002, 0.65)
    ];
    sharedPaperGeo = new THREE.LatheGeometry(paperPts, 20);
    sharedRimGeo = new THREE.TorusGeometry(0.146, 0.012, 8, 22);
    sharedWireGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.29, 6);
    sharedFlameGeo = new THREE.ConeGeometry(0.030, 0.092, 8);

    // 2) 해파리 물결 프릴 갓 (Lathe)
    const jellyPts = [
      new THREE.Vector2(0.265, 0.00),
      new THREE.Vector2(0.245, 0.045),
      new THREE.Vector2(0.278, 0.105),
      new THREE.Vector2(0.262, 0.195),
      new THREE.Vector2(0.212, 0.285),
      new THREE.Vector2(0.130, 0.345),
      new THREE.Vector2(0.002, 0.365)
    ];
    sharedJellyBellGeo = new THREE.LatheGeometry(jellyPts, 24);

    // 3) 유선형 물고기 한지 등불 몸통 (Z축 전방 정렬 Lathe)
    const fishPts = [
      new THREE.Vector2(0.002, -0.34),
      new THREE.Vector2(0.046, -0.27),
      new THREE.Vector2(0.108, -0.17),
      new THREE.Vector2(0.182, -0.04),
      new THREE.Vector2(0.212, 0.09),
      new THREE.Vector2(0.192, 0.21),
      new THREE.Vector2(0.128, 0.30),
      new THREE.Vector2(0.052, 0.35),
      new THREE.Vector2(0.002, 0.37)
    ];
    sharedFishBodyGeo = new THREE.LatheGeometry(fishPts, 22);
    sharedFishBodyGeo.rotateX(Math.PI * 0.5);
    sharedFishBodyGeo.scale(0.68, 1.04, 1.0);

    // 4) 조각 아기 고래 등불 몸통 (둥근 이마 → 유려한 꼬리자루)
    const whalePts = [
      new THREE.Vector2(0.002, -0.44),
      new THREE.Vector2(0.042, -0.36),
      new THREE.Vector2(0.088, -0.24),
      new THREE.Vector2(0.155, -0.09),
      new THREE.Vector2(0.216, 0.06),
      new THREE.Vector2(0.236, 0.19),
      new THREE.Vector2(0.218, 0.30),
      new THREE.Vector2(0.156, 0.38),
      new THREE.Vector2(0.072, 0.42),
      new THREE.Vector2(0.002, 0.435)
    ];
    sharedWhaleBodyGeo = new THREE.LatheGeometry(whalePts, 24);
    sharedWhaleBodyGeo.rotateX(Math.PI * 0.5);
    sharedWhaleBodyGeo.scale(0.92, 0.86, 1.0);

    // 5) 전통 한지 텍스처 & 생물 조형 등불 공용 한지 그라데이션 텍스처 (4색)
    sharedPaperTexByColor = LANTERN_COLORS.map(t => window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, t.top);
      vg.addColorStop(0.42, t.mid);
      vg.addColorStop(0.84, t.bot);
      vg.addColorStop(1.00, t.bot);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1);

      ctx.strokeStyle = 'rgba(62, 40, 26, 0.34)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const x = (i + 0.5) * (w / 4);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }));

    sharedBodyTexByColor = LANTERN_COLORS.map(t => window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0.00, t.top);
      vg.addColorStop(0.45, t.mid);
      vg.addColorStop(0.82, t.bot);
      vg.addColorStop(1.00, t.bot);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      // 은은한 한지 섬유 결 + 골드빛 미세 결
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (let y = 4; y < h; y += 10) {
        ctx.fillRect(0, y, w, 1.5);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      for (let i = 0; i < 18; i++) {
        const px = ((i * 37) % w);
        const py = ((i * 53) % h);
        ctx.beginPath();
        ctx.arc(px, py, 1.8 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }));

    // 6) 경계선 0% 방사형 소프트 글로우 스프라이트 텍스처
    sharedGlowSpriteTex = window.Game.createBakedTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.5);
      rg.addColorStop(0.00, 'rgba(255, 255, 255, 0.88)');
      rg.addColorStop(0.28, 'rgba(255, 255, 255, 0.42)');
      rg.addColorStop(0.62, 'rgba(255, 255, 255, 0.11)');
      rg.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    });

    sharedRimMat = new THREE.MeshPhongMaterial({ color: '#9c6e44', emissive: '#3a2210', shininess: 24 });
    sharedTasselMat = new THREE.MeshPhongMaterial({ color: '#f5d07a', emissive: '#b57b1c', emissiveIntensity: 0.25, shininess: 45 });
    sharedFlameMat = new THREE.MeshBasicMaterial({ color: '#fff9d6' });
    sharedEyeMat = new THREE.MeshPhongMaterial({ color: '#1b2432', specular: 0xffffff, shininess: 95 });
    sharedHighlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    sharedBellyMat = new THREE.MeshPhongMaterial({ color: '#fffaf2', emissive: '#fff4dc', emissiveIntensity: 0.28, shininess: 35, transparent: true, opacity: 0.94 });

    sharedAssetsReady = true;
    return true;
  }

  function ensure3DGroups(app) {
    if (!app || !app.world || !app.world.publicSpaceGroup || !window.THREE) return false;
    const THREE = window.THREE;
    ensureSharedAssets();

    if (!lanternGroup) {
      lanternGroup = new THREE.Group();
      app.world.publicSpaceGroup.add(lanternGroup);
    }

    return true;
  }

  function buildCustomLanternMesh(shapeIdx, colorIdx) {
    ensureSharedAssets();
    const THREE = window.THREE;
    const cDef = LANTERN_COLORS[colorIdx] || LANTERN_COLORS[0];
    const paperTex = sharedPaperTexByColor[colorIdx] || sharedPaperTexByColor[0];
    const bodyTex = sharedBodyTexByColor[colorIdx] || sharedBodyTexByColor[0];
    const grp = new THREE.Group();
    const fadeMats = [];
    const disposableGeos = [];

    const mainMat = new THREE.MeshPhongMaterial({
      map: shapeIdx === 0 ? paperTex : bodyTex,
      color: 0xffffff,
      emissive: cDef.emissive,
      emissiveIntensity: shapeIdx === 0 ? 0.16 : 0.15,
      specular: 0xcccccc,
      shininess: 38,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide
    });
    fadeMats.push(mainMat);

    const veilMat = new THREE.MeshPhongMaterial({
      color: cDef.mid,
      emissive: cDef.emissive,
      emissiveIntensity: 0.18,
      specular: 0xcccccc,
      shininess: 48,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    });
    fadeMats.push(veilMat);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffef2,
      transparent: true,
      opacity: 0.94
    });
    fadeMats.push(coreMat);

    let flame = null;
    let tailPivot = null;
    let swimAxis = 'y';
    let swayParts = [];

    if (shapeIdx === 1) {
      // 1) 해파리 풍등: 물결 프릴 갓 + 발광 핵 + 진주 도트 림 + 6가닥 웨이브 촉수 & 4가닥 레이스 구완
      const bell = new THREE.Mesh(sharedJellyBellGeo, mainMat);
      bell.position.y = 0.24;
      grp.add(bell);

      // 갓 하단 물결 프릴 스커트(12개 꽃잎형 림)
      const frillGeo = new THREE.SphereGeometry(0.056, 8, 6);
      disposableGeos.push(frillGeo);
      for (let f = 0; f < 12; f++) {
        const fa = (f / 12) * Math.PI * 2;
        const frill = new THREE.Mesh(frillGeo, veilMat);
        frill.scale.set(1.05, 0.52, 0.72);
        frill.position.set(Math.cos(fa) * 0.252, 0.245, Math.sin(fa) * 0.252);
        frill.rotation.y = -fa;
        grp.add(frill);
      }

      // 갓 상단 반짝이는 8개 발광 진주 도트
      const dotGeo = new THREE.SphereGeometry(0.020, 8, 6);
      disposableGeos.push(dotGeo);
      for (let d = 0; d < 8; d++) {
        const da = (d / 8) * Math.PI * 2;
        const dot = new THREE.Mesh(dotGeo, coreMat);
        dot.position.set(Math.cos(da) * 0.195, 0.48, Math.sin(da) * 0.195);
        grp.add(dot);
      }

      // 내부 발광 핵(코어)
      const innerCoreGeo = new THREE.SphereGeometry(0.115, 14, 10);
      disposableGeos.push(innerCoreGeo);
      flame = new THREE.Mesh(innerCoreGeo, coreMat);
      flame.scale.set(1.0, 0.82, 1.0);
      flame.position.y = 0.36;
      grp.add(flame);

      // 6가닥 S자 곡선 촉수 + 4가닥 중앙 레이스 리본
      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * Math.PI * 2;
        const r = 0.175;
        const len = 0.36 + (t % 2) * 0.09;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(Math.cos(ta) * 0.04, -len * 0.34, Math.sin(ta) * 0.04),
          new THREE.Vector3(-Math.cos(ta) * 0.035, -len * 0.68, -Math.sin(ta) * 0.035),
          new THREE.Vector3(Math.cos(ta) * 0.025, -len, Math.sin(ta) * 0.025)
        ]);
        const tGeo = new THREE.TubeGeometry(curve, 12, 0.011, 6, false);
        disposableGeos.push(tGeo);
        const piv = new THREE.Group();
        piv.position.set(Math.cos(ta) * r, 0.25, Math.sin(ta) * r);
        piv.add(new THREE.Mesh(tGeo, veilMat));
        grp.add(piv);
        swayParts.push({ piv, phase: t * 1.05, amp: 0.16 });
      }
      for (let rIdx = 0; rIdx < 4; rIdx++) {
        const ra = (rIdx / 4) * Math.PI * 2 + 0.4;
        const ribGeo = new THREE.ConeGeometry(0.034, 0.30, 5);
        ribGeo.rotateX(Math.PI);
        ribGeo.translate(0, -0.15, 0);
        disposableGeos.push(ribGeo);
        const piv = new THREE.Group();
        piv.position.set(Math.cos(ra) * 0.06, 0.27, Math.sin(ra) * 0.06);
        const rib = new THREE.Mesh(ribGeo, mainMat);
        rib.scale.set(1.15, 1.0, 0.32);
        piv.add(rib);
        grp.add(piv);
        swayParts.push({ piv, phase: rIdx * 1.55 + 0.5, amp: 0.12 });
      }
    } else if (shapeIdx === 2) {
      // 2) 물고기 풍등: 유선형 한지 금붕어 몸통 + 하늘거리는 반투명 베일 지느러미 + 구슬 눈 & 속광
      const fishRoot = new THREE.Group();
      fishRoot.position.y = 0.29;
      grp.add(fishRoot);

      const body = new THREE.Mesh(sharedFishBodyGeo, mainMat);
      fishRoot.add(body);

      // 등지느러미 (우아한 물결 베일 핀)
      const dorsalShape = new THREE.Shape();
      dorsalShape.moveTo(-0.18, 0.0);
      dorsalShape.quadraticCurveTo(-0.04, 0.20, 0.12, 0.16);
      dorsalShape.quadraticCurveTo(0.18, 0.08, 0.14, 0.0);
      dorsalShape.closePath();
      const dorsalGeo = new THREE.ShapeGeometry(dorsalShape, 12);
      dorsalGeo.rotateY(Math.PI * 0.5);
      disposableGeos.push(dorsalGeo);
      const dorsal = new THREE.Mesh(dorsalGeo, veilMat);
      dorsal.position.set(0, 0.17, -0.02);
      fishRoot.add(dorsal);

      // 배지느러미
      const ventralGeo = new THREE.ConeGeometry(0.045, 0.13, 6);
      ventralGeo.rotateX(Math.PI * 0.78);
      disposableGeos.push(ventralGeo);
      [-1, 1].forEach(side => {
        const vf = new THREE.Mesh(ventralGeo, veilMat);
        vf.scale.set(0.32, 1.0, 1.0);
        vf.position.set(side * 0.045, -0.17, -0.04);
        vf.rotation.z = side * 0.25;
        fishRoot.add(vf);
      });

      // 양쪽 부채꼴 가슴지느러미 (살랑임 연동)
      const pecShape = new THREE.Shape();
      pecShape.moveTo(0, 0);
      pecShape.quadraticCurveTo(0.13, 0.07, 0.19, -0.04);
      pecShape.quadraticCurveTo(0.12, -0.14, 0, -0.08);
      pecShape.closePath();
      const pecGeo = new THREE.ShapeGeometry(pecShape, 10);
      disposableGeos.push(pecGeo);
      [-1, 1].forEach((side, idx) => {
        const piv = new THREE.Group();
        piv.position.set(side * 0.128, -0.035, 0.08);
        const fin = new THREE.Mesh(pecGeo, veilMat);
        fin.rotation.y = side > 0 ? -0.58 : (Math.PI + 0.58);
        fin.rotation.x = 0.24;
        piv.add(fin);
        fishRoot.add(piv);
        swayParts.push({ piv, phase: idx * Math.PI, amp: 0.20, axis: 'z' });
      });

      // 2갈래 베일 꼬리지느러미 (좌우 유영)
      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.0, -0.31);
      swimAxis = 'y';
      const tailShape = new THREE.Shape();
      tailShape.moveTo(0, 0);
      tailShape.quadraticCurveTo(0.14, 0.22, 0.30, 0.20);
      tailShape.quadraticCurveTo(0.20, 0.04, 0.15, 0.0);
      tailShape.quadraticCurveTo(0.20, -0.04, 0.30, -0.20);
      tailShape.quadraticCurveTo(0.14, -0.22, 0, 0);
      const tailGeo = new THREE.ShapeGeometry(tailShape, 14);
      tailGeo.rotateY(Math.PI * 0.5);
      disposableGeos.push(tailGeo);
      const tailMeshL = new THREE.Mesh(tailGeo, veilMat);
      tailMeshL.rotation.y = 0.18;
      const tailMeshR = new THREE.Mesh(tailGeo, veilMat);
      tailMeshR.rotation.y = -0.18;
      tailPivot.add(tailMeshL, tailMeshR);
      fishRoot.add(tailPivot);

      // 양옆 구슬 눈 + 하이라이트 + 귀여운 입
      const eyeGeo = new THREE.SphereGeometry(0.032, 10, 8);
      const hiGeo = new THREE.SphereGeometry(0.011, 6, 6);
      disposableGeos.push(eyeGeo, hiGeo);
      [-1, 1].forEach(side => {
        const eye = new THREE.Mesh(eyeGeo, sharedEyeMat);
        eye.position.set(side * 0.105, 0.045, 0.245);
        fishRoot.add(eye);
        const hi = new THREE.Mesh(hiGeo, sharedHighlightMat);
        hi.position.set(side * 0.124, 0.058, 0.264);
        fishRoot.add(hi);
      });

      // 내부 발광 빛심
      const coreGeo = new THREE.SphereGeometry(0.088, 10, 8);
      disposableGeos.push(coreGeo);
      flame = new THREE.Mesh(coreGeo, coreMat);
      flame.position.set(0, 0.0, 0.04);
      fishRoot.add(flame);
    } else if (shapeIdx === 3) {
      // 3) 아기 고래 풍등: 조각 유선형 몸통 + 크림 배판 + 곡선 가슴지느러미 + V자 나비 꼬리 + 머리 위 별빛 물방울
      const whaleRoot = new THREE.Group();
      whaleRoot.position.y = 0.29;
      grp.add(whaleRoot);

      const body = new THREE.Mesh(sharedWhaleBodyGeo, mainMat);
      whaleRoot.add(body);

      // 따뜻한 크림빛 배판 (입체 대비 포인트!)
      const bellyGeo = new THREE.SphereGeometry(0.20, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
      disposableGeos.push(bellyGeo);
      const belly = new THREE.Mesh(bellyGeo, sharedBellyMat);
      belly.scale.set(0.88, 0.72, 1.56);
      belly.position.set(0, -0.048, 0.085);
      whaleRoot.add(belly);

      // 작은 등지느러미
      const dorGeo = new THREE.ConeGeometry(0.042, 0.11, 8);
      disposableGeos.push(dorGeo);
      const dor = new THREE.Mesh(dorGeo, mainMat);
      dor.scale.set(0.36, 1.0, 1.25);
      dor.position.set(0, 0.18, -0.11);
      dor.rotation.x = -0.52;
      whaleRoot.add(dor);

      // 곡선형 우아한 가슴지느러미 좌우
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.16, 0.05, 0.27, -0.05);
      wingShape.quadraticCurveTo(0.22, -0.14, 0.07, -0.10);
      wingShape.quadraticCurveTo(0.01, -0.07, 0, 0);
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
      wingGeo.rotateX(Math.PI * 0.5);
      disposableGeos.push(wingGeo);
      [-1, 1].forEach((side, idx) => {
        const piv = new THREE.Group();
        piv.position.set(side * 0.175, -0.055, 0.09);
        const wing = new THREE.Mesh(wingGeo, veilMat);
        if (side < 0) wing.scale.x = -1;
        wing.rotation.y = side * -0.22;
        wing.rotation.z = side * -0.26;
        piv.add(wing);
        whaleRoot.add(piv);
        swayParts.push({ piv, phase: idx * 0.2, amp: 0.14, axis: 'z' });
      });

      // V자 나비 꼬리지느러미 (상하 우아한 고래 꼬리치기!)
      tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.0, -0.40);
      swimAxis = 'x';
      const flukeShape = new THREE.Shape();
      flukeShape.moveTo(0, 0.04);
      flukeShape.quadraticCurveTo(0.13, 0.03, 0.25, -0.09);
      flukeShape.quadraticCurveTo(0.16, -0.16, 0.03, -0.08);
      flukeShape.lineTo(0, -0.04);
      flukeShape.lineTo(-0.03, -0.08);
      flukeShape.quadraticCurveTo(-0.16, -0.16, -0.25, -0.09);
      flukeShape.quadraticCurveTo(-0.13, 0.03, 0, 0.04);
      const flukeGeo = new THREE.ExtrudeGeometry(flukeShape, { depth: 0.020, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 2 });
      flukeGeo.rotateX(Math.PI * 0.5);
      disposableGeos.push(flukeGeo);
      const flukes = new THREE.Mesh(flukeGeo, veilMat);
      tailPivot.add(flukes);
      whaleRoot.add(tailPivot);

      // 양옆 초롱한 눈 + 하이라이트 + 볼터치
      const eyeGeo = new THREE.SphereGeometry(0.028, 10, 8);
      const hiGeo = new THREE.SphereGeometry(0.010, 6, 6);
      disposableGeos.push(eyeGeo, hiGeo);
      [-1, 1].forEach(side => {
        const eye = new THREE.Mesh(eyeGeo, sharedEyeMat);
        eye.position.set(side * 0.172, -0.008, 0.265);
        whaleRoot.add(eye);
        const hi = new THREE.Mesh(hiGeo, sharedHighlightMat);
        hi.position.set(side * 0.188, 0.004, 0.282);
        whaleRoot.add(hi);
      });

      // 숨구멍 위로 떠오르는 별빛 물방울 3개
      const dropGeo = new THREE.OctahedronGeometry(0.026, 0);
      disposableGeos.push(dropGeo);
      [
        [0, 0.26, 0.16, 1.0],
        [-0.055, 0.31, 0.14, 0.72],
        [0.055, 0.32, 0.15, 0.68]
      ].forEach(([dx, dy, dz, sc]) => {
        const dr = new THREE.Mesh(dropGeo, coreMat);
        dr.position.set(dx, dy, dz);
        dr.scale.setScalar(sc);
        whaleRoot.add(dr);
      });

      const coreGeo = new THREE.SphereGeometry(0.082, 10, 8);
      disposableGeos.push(coreGeo);
      flame = new THREE.Mesh(coreGeo, coreMat);
      flame.position.set(0, 0.02, 0.12);
      whaleRoot.add(flame);
    } else {
      // 0) 전통 한지 풍등 + 하단 대나무 링 + 십자 와이어 + 촛불 + 금빛 술(태슬)
      const paperBody = new THREE.Mesh(sharedPaperGeo, mainMat);
      grp.add(paperBody);
      const rim = new THREE.Mesh(sharedRimGeo, sharedRimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.006;
      grp.add(rim);
      const wireA = new THREE.Mesh(sharedWireGeo, sharedRimMat);
      wireA.rotation.z = Math.PI * 0.5;
      wireA.position.y = 0.01;
      grp.add(wireA);
      const wireB = new THREE.Mesh(sharedWireGeo, sharedRimMat);
      wireB.rotation.x = Math.PI * 0.5;
      wireB.position.y = 0.01;
      grp.add(wireB);

      flame = new THREE.Mesh(sharedFlameGeo, sharedFlameMat);
      flame.position.y = 0.075;
      grp.add(flame);

      // 하단 매듭과 금빛 태슬
      const tasselPiv = new THREE.Group();
      tasselPiv.position.set(0, 0.0, 0);
      const cordGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.11, 5);
      const beadGeo = new THREE.SphereGeometry(0.018, 8, 6);
      const brushGeo = new THREE.ConeGeometry(0.024, 0.11, 8);
      disposableGeos.push(cordGeo, beadGeo, brushGeo);
      const cord = new THREE.Mesh(cordGeo, sharedTasselMat);
      cord.position.y = -0.055;
      const bead = new THREE.Mesh(beadGeo, sharedTasselMat);
      bead.position.y = -0.11;
      const brush = new THREE.Mesh(brushGeo, sharedTasselMat);
      brush.position.y = -0.175;
      tasselPiv.add(cord, bead, brush);
      grp.add(tasselPiv);
      swayParts.push({ piv: tasselPiv, phase: 0.3, amp: 0.12 });
    }

    // 경계선 없는 방사형 소프트 글로우 스프라이트 (1차원 구체 폐기)
    const haloMat = new THREE.SpriteMaterial({
      map: sharedGlowSpriteTex,
      color: cDef.glow,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 0.28;
    halo.scale.set(0.95, 0.95, 1);
    grp.add(halo);

    return { grp, fadeMats, haloMat, haloSprite: halo, flame, tailPivot, swimAxis, swayParts, disposableGeos };
  }

  function disposeBuiltLantern(built) {
    if (!built) return;
    if (Array.isArray(built.fadeMats)) built.fadeMats.forEach(m => { try { m.dispose(); } catch (e) {} });
    if (built.haloMat) { try { built.haloMat.dispose(); } catch (e) {} }
    if (Array.isArray(built.disposableGeos)) built.disposableGeos.forEach(g => { try { g.dispose(); } catch (e) {} });
  }

  function removeLanternObj(item) {
    if (!item) return;
    if (item.grp && lanternGroup) lanternGroup.remove(item.grp);
    disposeBuiltLantern(item);
    if (item.tagEl && item.tagEl.parentNode) item.tagEl.parentNode.removeChild(item.tagEl);
  }

  // =========================================================================
  // 오프스크린 3D 썸네일 & 실시간 회전 프리뷰 스튜디오 (메인 renderer + RenderTarget 공유!)
  // =========================================================================
  function ensurePreviewStudio() {
    if (studioState || !window.THREE) return studioState;
    const THREE = window.THREE;
    const scene = new THREE.Scene();
    const amb = new THREE.AmbientLight(0xcfe0f5, 0.44);
    const key = new THREE.DirectionalLight(0xfff5e4, 0.68);
    key.position.set(2.2, 3.0, 3.4);
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.26);
    fill.position.set(-2.4, 1.2, 1.8);
    const rim = new THREE.DirectionalLight(0xfde68a, 0.20);
    rim.position.set(0, -1.5, -2.8);
    scene.add(amb, key, fill, rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    const holder = new THREE.Group();
    scene.add(holder);

    const thumbW = 144;
    const thumbH = 144;
    const prevW = 300;
    const prevH = 200;

    studioState = {
      scene,
      camera,
      holder,
      thumbW,
      thumbH,
      thumbRT: new THREE.WebGLRenderTarget(thumbW, thumbH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
      thumbBuf: new Uint8Array(thumbW * thumbH * 4),
      prevW,
      prevH,
      prevRT: new THREE.WebGLRenderTarget(prevW, prevH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
      prevBuf: new Uint8Array(prevW * prevH * 4),
      tmpClearCol: new THREE.Color(),
      bgCache: new Map(),
      workThumbImg: null,
      workPrevImg: null
    };
    return studioState;
  }

  function hexToRgbaStr(hex, alpha) {
    const clean = String(hex || '#f3d285').replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getCachedStudioBgBytes(st, w, h, ctx, bgType, glowHex) {
    const bgKey = `${bgType}_${w}x${h}_${glowHex || ''}`;
    if (st.bgCache.has(bgKey)) return st.bgCache.get(bgKey);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (bgType === 'thumb') {
      grad.addColorStop(0, '#102842');
      grad.addColorStop(1, '#08182a');
    } else {
      grad.addColorStop(0, '#0a1c33');
      grad.addColorStop(0.62, '#12314e');
      grad.addColorStop(1, '#0b2238');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (glowHex) {
      const gx = w * 0.5;
      const gy = h * 0.48;
      const gr = Math.min(w, h) * 0.46;
      const backGlow = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      backGlow.addColorStop(0.00, hexToRgbaStr(glowHex, 0.22));
      backGlow.addColorStop(0.55, hexToRgbaStr(glowHex, 0.08));
      backGlow.addColorStop(1.00, hexToRgbaStr(glowHex, 0.00));
      ctx.fillStyle = backGlow;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
    const stars = bgType === 'thumb'
      ? [[0.18, 0.20, 1.3], [0.82, 0.24, 1.1], [0.24, 0.78, 1.0], [0.78, 0.72, 1.2]]
      : [[0.12, 0.18, 1.4], [0.24, 0.32, 1.0], [0.84, 0.20, 1.5], [0.76, 0.38, 1.1], [0.18, 0.76, 1.1], [0.88, 0.72, 1.3], [0.52, 0.14, 1.0]];
    for (let i = 0; i < stars.length; i++) {
      ctx.beginPath();
      ctx.arc(w * stars[i][0], h * stars[i][1], stars[i][2], 0, Math.PI * 2);
      ctx.fill();
    }

    const bytes = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
    st.bgCache.set(bgKey, bytes);
    return bytes;
  }

  function renderStudioToCtx(renderer, rt, buf, w, h, ctx, bgType = 'preview', glowHex = '') {
    if (!renderer || !studioState || !ctx) return false;
    const st = studioState;
    st.camera.aspect = w / h;
    st.camera.updateProjectionMatrix();

    const prevTarget = renderer.getRenderTarget();
    const prevAlpha = typeof renderer.getClearAlpha === 'function' ? renderer.getClearAlpha() : 1;
    if (typeof renderer.getClearColor === 'function') renderer.getClearColor(st.tmpClearCol);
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
    renderer.render(st.scene, st.camera);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);

    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(st.tmpClearCol, prevAlpha);
    renderer.autoClear = prevAutoClear;
    if (renderer.shadowMap) {
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.shadowMap.needsUpdate = prevShadowNeeds;
    }

    const bgBytes = getCachedStudioBgBytes(st, w, h, ctx, bgType, glowHex);
    let workImg = bgType === 'thumb' ? st.workThumbImg : st.workPrevImg;
    if (!workImg || workImg.width !== w || workImg.height !== h) {
      workImg = ctx.createImageData(w, h);
      if (bgType === 'thumb') st.workThumbImg = workImg;
      else st.workPrevImg = workImg;
    }
    const dst = workImg.data;
    dst.set(bgBytes);

    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * w * 4;
      const dstRow = y * w * 4;
      for (let x = 0; x < w; x++) {
        const si = srcRow + x * 4;
        const a = buf[si + 3];
        if (a === 0) continue;
        const di = dstRow + x * 4;
        const alpha = a / 255;
        const inv = 1 - alpha;
        dst[di] = Math.min(255, Math.round(buf[si] + dst[di] * inv));
        dst[di + 1] = Math.min(255, Math.round(buf[si + 1] + dst[di + 1] * inv));
        dst[di + 2] = Math.min(255, Math.round(buf[si + 2] + dst[di + 2] * inv));
        dst[di + 3] = 255;
      }
    }
    ctx.putImageData(workImg, 0, 0);
    return true;
  }

  function positionCameraForShape(camera, shapeIdx, isThumb) {
    if (shapeIdx === 0) {
      camera.position.set(0, 0.36, isThumb ? 1.72 : 1.76);
      camera.lookAt(0, 0.26, 0);
    } else if (shapeIdx === 1) {
      camera.position.set(0, 0.34, isThumb ? 1.80 : 1.84);
      camera.lookAt(0, 0.22, 0);
    } else if (shapeIdx === 2) {
      camera.position.set(0, 0.40, isThumb ? 1.76 : 1.80);
      camera.lookAt(0, 0.29, 0);
    } else {
      camera.position.set(0, 0.42, isThumb ? 1.98 : 2.02);
      camera.lookAt(0, 0.29, 0);
    }
  }

  const lanternThumbQueue = [];
  let lanternThumbRaf = 0;

  function queueLanternThumb(app, shapeIdx, colorIdx, imgEl) {
    if (!imgEl) return;
    const key = `v492_${shapeIdx}_${colorIdx}`;
    if (thumbCache.has(key)) {
      const cached = thumbCache.get(key);
      if (cached && imgEl.src !== cached) imgEl.src = cached;
      return;
    }
    lanternThumbQueue.push({ app: app || boundApp, shapeIdx, colorIdx, imgEl });
    if (lanternThumbRaf) return;
    const step = () => {
      lanternThumbRaf = 0;
      let processed = 0;
      while (lanternThumbQueue.length > 0 && processed < 2) {
        const job = lanternThumbQueue.shift();
        if (!job || !job.imgEl || !job.imgEl.isConnected) continue;
        const k = `v492_${job.shapeIdx}_${job.colorIdx}`;
        const hadCache = thumbCache.has(k);
        const url = getLanternThumbUrl(job.app, job.shapeIdx, job.colorIdx);
        if (url && job.imgEl.src !== url) job.imgEl.src = url;
        if (!hadCache) processed += 1;
      }
      if (lanternThumbQueue.length > 0) {
        lanternThumbRaf = window.requestAnimationFrame(step);
      }
    };
    lanternThumbRaf = window.requestAnimationFrame(step);
  }

  function getLanternThumbUrl(app, shapeIdx, colorIdx, opts) {
    const key = `v492_${shapeIdx}_${colorIdx}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    if (opts && opts.cacheOnly === true) return '';
    const targetApp = app || boundApp;
    if (!targetApp || !targetApp.renderer || !window.THREE) return '';
    try {
      const st = ensurePreviewStudio();
      const built = buildCustomLanternMesh(shapeIdx, colorIdx);
      if (built.haloSprite) built.haloSprite.visible = false;
      built.grp.rotation.y = shapeIdx >= 2 ? 0.62 : 0.28;
      if (shapeIdx === 0) built.grp.position.y = 0.04;
      st.holder.clear();
      st.holder.add(built.grp);
      positionCameraForShape(st.camera, shapeIdx, true);

      const shared2D = window.Game && typeof window.Game.getShared2DCanvas === 'function'
        ? window.Game.getShared2DCanvas(st.thumbW, st.thumbH)
        : null;
      const canvas = shared2D ? shared2D.canvas : document.createElement('canvas');
      if (!shared2D) { canvas.width = st.thumbW; canvas.height = st.thumbH; }
      const ctx = shared2D ? shared2D.ctx : canvas.getContext('2d');
      renderStudioToCtx(targetApp.renderer, st.thumbRT, st.thumbBuf, st.thumbW, st.thumbH, ctx, 'thumb', (LANTERN_COLORS[colorIdx] || LANTERN_COLORS[0]).hex);

      st.holder.clear();
      disposeBuiltLantern(built);

      const url = canvas.toDataURL('image/webp', 0.88);
      if (url && url.startsWith('data:image/')) {
        thumbCache.set(key, url);
        return url;
      }
    } catch (e) {}
    return '';
  }

  function startPreview(app, canvasEl, shapeIdx, colorIdx) {
    boundApp = app || boundApp;
    if (!canvasEl || !boundApp || !boundApp.renderer || !window.THREE) return;
    ensurePreviewStudio();
    if (previewSession.built) {
      disposeBuiltLantern(previewSession.built);
      previewSession.built = null;
    }
    previewSession.active = true;
    previewSession.canvas = canvasEl;
    previewSession.shapeIdx = Math.max(0, Math.min(3, Number(shapeIdx) || 0));
    previewSession.colorIdx = Math.max(0, Math.min(3, Number(colorIdx) || 0));
    previewSession.built = buildCustomLanternMesh(previewSession.shapeIdx, previewSession.colorIdx);
    if (previewSession.built && previewSession.built.haloSprite) {
      previewSession.built.haloSprite.visible = false;
    }
    previewSession.rotY = previewSession.shapeIdx >= 2 ? 0.58 : 0.22;
    previewSession.acc = 1.0; // 첫 프레임 즉시 렌더
    renderPreviewFrame(0.016);
  }

  function rotatePreviewBy(deltaRad) {
    previewSession.userRotOffset += Number(deltaRad) || 0;
    if (previewSession.active) {
      previewSession.acc = 1.0;
    }
  }

  function stopPreview() {
    previewSession.active = false;
    previewSession.canvas = null;
    if (previewSession.built) {
      disposeBuiltLantern(previewSession.built);
      previewSession.built = null;
    }
  }

  function animateLanternParts(item, elapsed, phase = 0) {
    if (!item) return;
    if (item.tailPivot) {
      const wave = Math.sin(elapsed * 4.4 + phase) * 0.28;
      if (item.swimAxis === 'x') item.tailPivot.rotation.x = wave;
      else item.tailPivot.rotation.y = wave;
    }
    if (Array.isArray(item.swayParts)) {
      for (let s = 0; s < item.swayParts.length; s++) {
        const sp = item.swayParts[s];
        const w = Math.sin(elapsed * 3.2 + phase + sp.phase) * sp.amp;
        if (sp.axis === 'z') sp.piv.rotation.z = w;
        else {
          sp.piv.rotation.z = w;
          sp.piv.rotation.x = Math.cos(elapsed * 2.5 + phase + sp.phase) * sp.amp * 0.6;
        }
      }
    }
    if (item.flame) {
      item.flame.scale.setScalar(0.90 + Math.sin(elapsed * 10.5 + phase) * 0.12);
    }
  }

  function renderPreviewFrame(dt) {
    if (!previewSession.active || !previewSession.canvas || !previewSession.built || !boundApp || !boundApp.renderer) return;
    const st = ensurePreviewStudio();
    if (!st) return;

    previewSession.age += dt;
    previewSession.rotY += dt * 0.55;
    const b = previewSession.built;
    b.grp.position.set(0, (previewSession.shapeIdx === 0 ? 0.04 : 0) + Math.sin(previewSession.age * 2.2) * 0.035, 0);
    b.grp.rotation.set(Math.sin(previewSession.age * 1.4) * 0.05, previewSession.rotY + previewSession.userRotOffset, Math.cos(previewSession.age * 1.6) * 0.04);
    animateLanternParts(b, previewSession.age, 0);

    st.holder.clear();
    st.holder.add(b.grp);
    positionCameraForShape(st.camera, previewSession.shapeIdx, false);

    const canvas = previewSession.canvas;
    if (canvas.width !== st.prevW || canvas.height !== st.prevH) {
      canvas.width = st.prevW;
      canvas.height = st.prevH;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (b && b.haloSprite) b.haloSprite.visible = false;
      renderStudioToCtx(boundApp.renderer, st.prevRT, st.prevBuf, st.prevW, st.prevH, ctx, 'preview', (LANTERN_COLORS[previewSession.colorIdx] || LANTERN_COLORS[0]).hex);
    }
    st.holder.clear();
  }

  function spawnLantern3D(app, originPos, opts = {}) {
    if (!ensure3DGroups(app)) return;
    const shapeIdx = Math.max(0, Math.min(3, Number(opts.shapeIdx) || 0));
    const colorIdx = Math.max(0, Math.min(3, Number(opts.colorIdx) || 0));
    const built = buildCustomLanternMesh(shapeIdx, colorIdx);
    const isMine = Boolean(opts && opts.isMine);
    const avoidStall = Boolean(isMine || (opts && opts.avoidStall));

    let sx = originPos && Number.isFinite(originPos.x) ? originPos.x : (Math.random() - 0.5) * 14;
    let sy = originPos && Number.isFinite(originPos.y) ? originPos.y + 1.25 : 1.5;
    let sz = originPos && Number.isFinite(originPos.z) ? originPos.z : (Math.random() - 0.5) * 14;
    let driftX = (Math.random() - 0.5) * 0.34;
    let driftZ = (Math.random() - 0.5) * 0.34;

    if (avoidStall && originPos && Number.isFinite(originPos.x) && Number.isFinite(originPos.z)) {
      const st = app && app.world && app.world.lanternShopStall;
      let nearStall = false;
      let dirX = 0;
      let dirZ = 1;
      if (st && Number.isFinite(st.x) && Number.isFinite(st.z)) {
        const dxSt = originPos.x - st.x;
        const dzSt = originPos.z - st.z;
        const dSt = Math.hypot(dxSt, dzSt);
        if (dSt <= 5.2) {
          nearStall = true;
          dirX = dSt > 0.12 ? (dxSt / dSt) : Math.sin(Number.isFinite(st.rotY) ? st.rotY : 0);
          dirZ = dSt > 0.12 ? (dzSt / dSt) : Math.cos(Number.isFinite(st.rotY) ? st.rotY : 0);
        }
      }
      if (nearStall) {
        sx = originPos.x + dirX * 1.9;
        sy = (Number.isFinite(originPos.y) ? originPos.y : 0) + 1.55;
        sz = originPos.z + dirZ * 1.9;
        driftX = dirX * 0.56 + (Math.random() - 0.5) * 0.18;
        driftZ = dirZ * 0.56 + (Math.random() - 0.5) * 0.18;
      } else if (isMine) {
        const r = Number.isFinite(app && app.playerRotY) ? app.playerRotY : 0;
        dirX = Math.sin(r);
        dirZ = Math.cos(r);
        sx = originPos.x + dirX * 1.9;
        sy = (Number.isFinite(originPos.y) ? originPos.y : 0) + 1.55;
        sz = originPos.z + dirZ * 1.9;
        driftX = dirX * 0.56 + (Math.random() - 0.5) * 0.18;
        driftZ = dirZ * 0.56 + (Math.random() - 0.5) * 0.18;
      } else {
        sx = originPos.x;
        sy = (Number.isFinite(originPos.y) ? originPos.y : 0) + 1.45;
        sz = originPos.z;
      }
    }

    built.grp.position.set(sx, sy, sz);
    const baseScale = shapeIdx === 3 ? 1.18 : (shapeIdx === 2 ? 1.10 : (0.98 + Math.random() * 0.14));
    built.grp.scale.setScalar(baseScale * (Number.isFinite(opts.scaleMul) ? opts.scaleMul : 1.0));
    lanternGroup.add(built.grp);

    let tagEl = null;
    const wishText = typeof opts.wishText === 'string' ? opts.wishText.trim().slice(0, 22) : '';
    if (wishText) {
      const layer = ensureTagLayer();
      if (layer) {
        tagEl = document.createElement('div');
        tagEl.className = 'wish-lantern-float-tag title-font';
        tagEl.textContent = wishText;
        layer.appendChild(tagEl);
      }
    }

    lanterns.push({
      grp: built.grp,
      fadeMats: built.fadeMats,
      haloMat: built.haloMat,
      flame: built.flame,
      tailPivot: built.tailPivot,
      swimAxis: built.swimAxis,
      swayParts: built.swayParts,
      disposableGeos: built.disposableGeos,
      shapeIdx,
      tagEl,
      isMine,
      launchedAt: Date.now(),
      age: 0,
      life: Number.isFinite(opts.life) ? opts.life : (20.0 + Math.random() * 4.0),
      riseSpeed: Number.isFinite(opts.riseSpeed) ? opts.riseSpeed : (0.96 + Math.random() * 0.26),
      swayPhase: Math.random() * Math.PI * 2,
      driftX,
      driftZ
    });

    const isCompactViewport = typeof window !== 'undefined' && Math.min(window.innerWidth || 1024, window.innerHeight || 768) <= 820;
    const maxLanternCap = isCompactViewport ? 42 : 64;
    if (lanterns.length > maxLanternCap) {
      removeLanternObj(lanterns.shift());
    }
  }

  function syncCoopUI() {
    const pill = document.getElementById('wish-coop-pill');
    const txt = document.getElementById('wish-coop-text');
    const fill = document.getElementById('wish-coop-fill');
    const isPublic = Boolean(boundApp && boundApp.activeSpace === 'public');
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';

    if (pill) {
      const shouldShowPill = isPublic && festivalRemain > 0;
      pill.classList.toggle('hidden', !shouldShowPill);
      pill.classList.toggle('is-festival', festivalRemain > 0);
    }
    if (txt && fill && festivalRemain > 0) {
      const sec = Math.max(1, Math.ceil(festivalRemain));
      txt.textContent = isEn
        ? `Wish Lantern Festival ${sec}s`
        : (isJa ? `願いのランタン祭り ${sec}秒` : `소원 풍등 축제 ${sec}초`);
      fill.style.width = `${Math.max(4, Math.min(100, (festivalRemain / FESTIVAL_DURATION_SEC) * 100))}%`;
    }
    const hintEl = document.getElementById('mshop-coop-hint');
    if (hintEl) {
      if (festivalRemain > 0) {
        hintEl.textContent = isEn
          ? `Wish Lantern Festival active! (${Math.ceil(festivalRemain)}s left)`
          : (isJa
            ? `ただいま願いのランタン祭り開催中！（残り${Math.ceil(festivalRemain)}秒）`
            : `지금 소원 풍등 축제 진행 중! (${Math.ceil(festivalRemain)}초 남음)`);
      } else {
        hintEl.textContent = isEn
          ? `Beach lanterns ${coopCount}/${COOP_GOAL} · Reach 5 for the Lantern Festival!`
          : (isJa
            ? `現在のビーチランタン ${coopCount}/${COOP_GOAL} · 5個集まるとランタン祭り！`
            : `현재 해변 풍등 ${coopCount}/${COOP_GOAL} · 5개 모이면 풍등 축제!`);
      }
    }
  }

  function spawnFestivalWave(targetApp, count, ringMin, ringMax, yMin, yMax) {
    if (!targetApp || !count) return;
    const angleBase = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = angleBase + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
      const r = ringMin + Math.random() * Math.max(0.1, ringMax - ringMin);
      const y = yMin + Math.random() * Math.max(0.1, yMax - yMin);
      spawnLantern3D(
        targetApp,
        { x: Math.cos(a) * r, y, z: Math.sin(a) * r },
        {
          shapeIdx: (i + Math.floor(Math.random() * 4)) % 4,
          colorIdx: (i + Math.floor(Math.random() * 4)) % 4,
          scaleMul: 0.78 + Math.random() * 0.46,
          riseSpeed: 0.74 + Math.random() * 0.44,
          life: 22.0 + Math.random() * 6.0
        }
      );
    }
  }

  function triggerAuroraFestival(app, opts = null) {
    const targetApp = app || boundApp;
    if (!targetApp) return;
    const durationSec = (opts && Number.isFinite(opts.durationSec) && opts.durationSec > 0)
      ? Math.min(FESTIVAL_DURATION_SEC, opts.durationSec)
      : FESTIVAL_DURATION_SEC;
    const seq = (opts && Number.isFinite(opts.seq)) ? Math.max(0, Math.floor(opts.seq)) : 0;
    const isLateJoin = Boolean(opts && opts.isLateJoin);

    coopCount = 0;
    festivalRemain = durationSec;
    if (seq > 0) {
      festivalSeq = Math.max(festivalSeq, seq);
      lastTriggeredFestivalSeq = seq;
    }
    shootingStarAcc = 0;
    festivalWaveAcc = 0;
    ensure3DGroups(targetApp);

    if (targetApp.activeSpace === 'public') {
      // 초기 그랜드 웨이브 발사 (중도 합류 시에도 하늘에 풍등 물결 즉시 연출)
      const perRing = isLateJoin ? 4 : 6;
      spawnFestivalWave(targetApp, perRing, 7.0, 10.5, 0.8, 2.2);
      spawnFestivalWave(targetApp, perRing, 13.0, 17.5, 2.0, 4.6);
      spawnFestivalWave(targetApp, perRing, 20.0, 26.0, 3.2, 6.8);

      // 별똥별 3연발 (0ms, 550ms, 1200ms)
      if (targetApp.world && typeof targetApp.world.spawnShootingStar === 'function') {
        targetApp.world.spawnShootingStar();
        setTimeout(() => {
          if (targetApp.world && typeof targetApp.world.spawnShootingStar === 'function') {
            targetApp.world.spawnShootingStar();
          }
        }, 550);
        setTimeout(() => {
          if (targetApp.world && typeof targetApp.world.spawnShootingStar === 'function') {
            targetApp.world.spawnShootingStar();
          }
        }, 1200);
      }

      const shouldReward = (seq === 0) || (lastRewardedFestivalSeq !== seq);
      if (shouldReward) {
        if (seq > 0) lastRewardedFestivalSeq = seq;
        if (typeof targetApp.addTreasure === 'function') targetApp.addTreasure('starsand', 15, false);
        targetApp.sanctuaryFoodCount = Math.max(0, (Number(targetApp.sanctuaryFoodCount) || 0) + 2);
        if (typeof targetApp._syncMyCustomFishBadgeUI === 'function') targetApp._syncMyCustomFishBadgeUI();
        if (typeof targetApp._saveUserProfile === 'function') targetApp._saveUserProfile();
        if (targetApp.player && typeof targetApp.player.triggerEmote === 'function') {
          targetApp.player.triggerEmote('cheer', 2.8);
        }
        const lang = getLang();
        const isEn = lang === 'en';
        const isJa = lang === 'ja';
        if (typeof targetApp.showToast === 'function') {
          targetApp.showToast(
            '',
            isEn
              ? 'Wish Lantern & Meteor Festival!'
              : (isJa ? '願いのランタン＆流れ星祭りが始まりました！' : '소원 풍등 & 별똥별 축제가 열렸어요!'),
            isEn
              ? 'All divers received Starsand +15 & Fish Food +2!'
              : (isJa ? '願いのランタン5個が空に届きました！（星の砂 +15 · エサ +2）' : '소원 풍등 5개가 하늘에 닿았어요! (별모래 +15 · 먹이 +2)'),
            5000
          );
        }
      }
    }
    syncCoopUI();
  }

  function addCoopContribution(app, originPos, opts = {}) {
    const targetApp = app || boundApp;
    if (!targetApp) return;
    spawnLantern3D(targetApp, originPos, opts);
    if (festivalRemain > 0) {
      syncCoopUI();
      return;
    }
    coopCount += 1;
    if (coopCount >= COOP_GOAL) {
      triggerAuroraFestival(targetApp);
    } else {
      syncCoopUI();
    }
  }

  let lastFailReason = null;

  function launchCustomLantern(app, shapeIdx = 0, colorIdx = 0, rawWish = '', opts = null) {
    lastFailReason = null;
    const targetApp = app || boundApp;
    if (!targetApp) return false;
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const suppressToast = Boolean(opts && opts.suppressToast);
    if (targetApp.activeSpace !== 'public') {
      lastFailReason = {
        code: 'space',
        message: isEn
          ? 'Wish lanterns can only be launched on the Main Beach.'
          : (isJa ? '願いのランタンはメインビーチで飛ばせます。' : '소원 풍등은 메인 해변에서 띄울 수 있어요.')
      };
      if (!suppressToast && typeof targetApp.showToast === 'function') {
        targetApp.showToast(
          '',
          isEn
            ? 'Launch lanterns on the Main Beach!'
            : (isJa ? '願いのランタンはメインビーチで飛ばせます' : '소원 풍등은 메인 해변에서 띄울 수 있어요'),
          '',
          2400
        );
      }
      return false;
    }

    const myNick = (targetApp.player && targetApp.player.config && targetApp.player.config.name) ||
      (isEn ? 'Diver' : (isJa ? 'ダイバー' : '다이버'));
    const rawTrimmed = String(rawWish || '').replace(/[\x00-\x1F\x7F<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
    let cleanWish = rawTrimmed || myNick;

    // 1차 클라이언트 욕설·광고·연락처 필터 (별모래 차감 전에 검증!)
    if (rawTrimmed && window.Game && window.Game.ChatFilter) {
      const cf = window.Game.ChatFilter;
      let blockedReason = '';
      if (typeof cf.validateShellLetter === 'function') {
        const res = cf.validateShellLetter(rawTrimmed);
        if (res && !res.ok) blockedReason = res.reason || '';
        else if (res && typeof res.text === 'string' && res.text.trim()) cleanWish = res.text.trim().slice(0, 18);
      } else if (typeof cf.hasProfanity === 'function' && cf.hasProfanity(rawTrimmed)) {
        blockedReason = isEn
          ? 'Inappropriate words cannot be written on lanterns.'
          : (isJa ? '不適切な表現は願いのランタンに書けません' : '부적절한 표현은 소원 풍등에 적을 수 없어요');
      }
      if (blockedReason) {
        lastFailReason = {
          code: 'profanity',
          message: blockedReason || (isEn ? 'Please edit your wish text.' : (isJa ? '願いの文言をもう一度ご確認ください。' : '소원 문구를 다시 확인해 주세요.'))
        };
        if (targetApp.sound) { targetApp.sound.ensureReady(); targetApp.sound.playPop(); }
        if (!suppressToast && typeof targetApp.showToast === 'function') {
          targetApp.showToast(
            '',
            isEn ? 'Please edit your wish text' : (isJa ? '願いの文言をもう一度ご確認ください' : '소원 문구를 다시 확인해 주세요'),
            blockedReason,
            2800
          );
        }
        return false;
      }
    }

    const shape = LANTERN_SHAPES[shapeIdx] || LANTERN_SHAPES[0];
    const shapeLabel = isEn ? shape.en : (isJa ? (shape.ja || shape.ko) : shape.ko);
    const costObj = { seaglass: 0, pearl: 0, starsand: shape.cost };
    if (typeof targetApp._spendCost !== 'function' || !targetApp._spendCost(costObj)) {
      const haveSand = Math.max(0, Math.floor(Number(targetApp.treasures && targetApp.treasures.starsand) || 0));
      const shortSand = Math.max(1, shape.cost - haveSand);
      lastFailReason = {
        code: 'starsand',
        need: shape.cost,
        have: haveSand,
        shortfall: shortSand,
        message: isEn
          ? `You need ${shortSand} more Starsand · Collect from sea treasures, Mochi quiz, or Coco.`
          : (isJa
            ? `星の砂があと${shortSand}個必要です · 海の宝物・モチのクイズ・ココのお使いで集めてみましょう。`
            : `별모래가 ${shortSand}개 더 필요해요 · 바닷속 보물·모찌 퀴즈·코코 심부름으로 모아보세요.`)
      };
      if (targetApp.sound) { targetApp.sound.ensureReady(); targetApp.sound.playPop(); }
      if (!suppressToast && typeof targetApp.showToast === 'function') {
        targetApp.showToast(
          '',
          isEn ? 'Not enough Starsand yet' : (isJa ? '星の砂がもう少し必要です' : '별모래가 조금 더 필요해요'),
          '',
          2200
        );
      }
      return false;
    }

    if (typeof targetApp._syncTreasureHudUI === 'function') targetApp._syncTreasureHudUI();
    if (typeof targetApp._saveUserProfile === 'function') targetApp._saveUserProfile();
    if (targetApp.sound) {
      targetApp.sound.ensureReady();
      if (typeof targetApp.sound.playTreasureChime === 'function') targetApp.sound.playTreasureChime(targetApp.playerPos);
      else targetApp.sound.playPop();
    }
    if (targetApp.player && typeof targetApp.player.triggerWave === 'function') {
      targetApp.player.triggerWave(1.8);
    }

    const isOnlineConnected = Boolean(
      targetApp.online &&
      typeof targetApp.online.isConnected === 'function' &&
      targetApp.online.isConnected() &&
      typeof targetApp.online.sendAction === 'function'
    );

    // 내 풍등 1개는 체감 지연 0ms로 즉시 3D 스폰
    spawnLantern3D(targetApp, targetApp.playerPos, {
      shapeIdx: shape.id,
      colorIdx,
      wishText: cleanWish,
      isMine: true,
      avoidStall: true
    });

    if (targetApp && targetApp.controls && typeof targetApp.controls.setOrbitState === 'function' && !targetApp.isChillMode) {
      const nextPhi = Math.max(targetApp.controls.targetPhi || 1.35, Math.PI * 0.68);
      const nextDist = Math.max(targetApp.controls.targetDistance || 8.0, 12.5);
      targetApp.controls.setOrbitState(targetApp.controls.targetTheta, nextPhi, nextDist, false);
    }

    if (isOnlineConnected) {
      const sp = typeof targetApp._getMyNetSpaceId === 'function' ? targetApp._getMyNetSpaceId() : 'public';
      targetApp.online.sendAction('pet', `wish_lantern_${shape.id}_${colorIdx}`, sp, cleanWish, targetApp.playerPos);

      // 온라인 연결 중에는 서버 lantern_event가 전원 동시 브로드캐스트함 (1.8초 내 미응답 시 로컬 안전 폴백)
      const predictedCount = festivalRemain > 0 ? 0 : Math.min(COOP_GOAL, coopCount + 1);
      if (festivalRemain <= 0 && predictedCount < COOP_GOAL && typeof targetApp.showToast === 'function') {
        targetApp.showToast(
          '',
          isEn
            ? `Launched ${shape.en}! (${predictedCount}/${COOP_GOAL})`
            : (isJa ? `${shapeLabel}を空へ飛ばしました！ (${predictedCount}/${COOP_GOAL})` : `${shape.ko}을 하늘로 띄웠어요! (${predictedCount}/${COOP_GOAL})`),
          isEn
            ? 'Reach 5 lanterns together for the Lantern Festival!'
            : (isJa ? 'ビーチにランタンが5個集まるとランタン祭りが始まります' : '해변에 풍등 5개가 모이면 풍등 축제가 열려요'),
          3200
        );
      }
      if (pendingLocalFallbackTimer) clearTimeout(pendingLocalFallbackTimer);
      pendingLocalFallbackTimer = setTimeout(() => {
        pendingLocalFallbackTimer = null;
        if (festivalRemain > 0) return;
        coopCount += 1;
        if (coopCount >= COOP_GOAL) {
          triggerAuroraFestival(targetApp, { durationSec: FESTIVAL_DURATION_SEC, seq: 0, isLateJoin: false });
        } else {
          syncCoopUI();
        }
      }, 1800);
    } else {
      // 오프라인 단독 플레이 폴백
      if (festivalRemain <= 0) {
        coopCount += 1;
        if (coopCount >= COOP_GOAL) {
          triggerAuroraFestival(targetApp, { durationSec: FESTIVAL_DURATION_SEC, seq: 0, isLateJoin: false });
        } else {
          syncCoopUI();
          if (typeof targetApp.showToast === 'function') {
            targetApp.showToast(
              '',
              isEn
                ? `Launched ${shape.en}! (${coopCount}/${COOP_GOAL})`
                : (isJa ? `${shapeLabel}を空へ飛ばしました！ (${coopCount}/${COOP_GOAL})` : `${shape.ko}을 하늘로 띄웠어요! (${coopCount}/${COOP_GOAL})`),
              isEn
                ? 'Reach 5 lanterns together for the Lantern Festival!'
                : (isJa ? 'ビーチにランタンが5個集まるとランタン祭りが始まります' : '해변에 풍등 5개가 모이면 풍등 축제가 열려요'),
              3200
            );
          }
        }
      } else {
        syncCoopUI();
      }
    }
    return true;
  }

  function playStarsandFlyJuice(amount = 1) {
    if (typeof document === 'undefined') return;
    const now = Date.now();
    if (now - lastJuiceAt < 220) return;
    lastJuiceAt = now;

    const pill = document.getElementById('hud-pill-starsand');
    const targetRect = pill ? pill.getBoundingClientRect() : null;
    const hasValidRect = Boolean(
      targetRect && targetRect.width > 8 && targetRect.height > 8 && targetRect.left > 10 && targetRect.top > 10
    );
    const tx = hasValidRect ? (targetRect.left + targetRect.width * 0.5) : (window.innerWidth - 68);
    const ty = hasValidRect ? (targetRect.top + targetRect.height * 0.5) : 72;

    const sx = window.innerWidth * 0.5;
    const sy = window.innerHeight * 0.54;
    const count = Math.max(3, Math.min(6, Math.ceil(amount / 2) + 2));

    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'starsand-fly-particle';
      const spreadX = (Math.random() - 0.5) * 90;
      const spreadY = (Math.random() - 0.5) * 60;
      dot.style.left = `${sx + spreadX}px`;
      dot.style.top = `${sy + spreadY}px`;
      document.body.appendChild(dot);

      const dx = tx - (sx + spreadX);
      const dy = ty - (sy + spreadY);
      const delay = i * 55;
      setTimeout(() => {
        dot.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.45)`;
        dot.style.opacity = '0';
      }, 24 + delay);
      setTimeout(() => {
        if (dot.parentNode) dot.parentNode.removeChild(dot);
      }, 780 + delay);
    }

    if (pill) {
      setTimeout(() => {
        pill.classList.remove('starsand-bump');
        void pill.offsetWidth;
        pill.classList.add('starsand-bump');
      }, 540);
    }
  }

  const _projVec = new window.THREE.Vector3();

  window.Game.WishLantern = {
    SHAPES: LANTERN_SHAPES,
    COLORS: LANTERN_COLORS,
    getCoopState() {
      return { count: coopCount, goal: COOP_GOAL, festivalRemain };
    },
    getThumbUrl: getLanternThumbUrl,
    queueThumb: queueLanternThumb,
    startPreview,
    rotatePreviewBy,
    stopPreview,
    init(app) {
      boundApp = app || boundApp;
      if (!initialized) {
        initialized = true;
      }
      syncCoopUI();
    },
    launchCustom: launchCustomLantern,
    getLastFailReason: () => lastFailReason,
    getFocusLanternPos() {
      if (!boundApp || boundApp.activeSpace !== 'public' || !lanterns.length) return null;
      let fallback = null;
      for (let i = lanterns.length - 1; i >= 0; i--) {
        const l = lanterns[i];
        if (!l || !l.grp || l.age >= l.life - 1.2) continue;
        if (l.isMine) {
          return {
            x: l.grp.position.x,
            y: l.grp.position.y,
            z: l.grp.position.z,
            isMine: true
          };
        }
        if (!fallback) {
          fallback = {
            x: l.grp.position.x,
            y: l.grp.position.y,
            z: l.grp.position.z,
            isMine: false
          };
        }
      }
      return fallback;
    },
    onRemoteAction(peer, actionTag, remoteWishTxt = '') {
      if (!boundApp || boundApp.activeSpace !== 'public' || !peer) return;
      const m = /^wish_lantern(?:_([0-3])_([0-3]))?$/.exec(actionTag || '');
      if (!m) return;
      const shapeIdx = m[1] !== undefined ? Number(m[1]) : 0;
      const colorIdx = m[2] !== undefined ? Number(m[2]) : 0;
      const pos = peer.char && peer.char.group ? peer.char.group.position : null;
      const peerName = (peer.cfg && peer.cfg.name) || '';
      const cleanRemote = String(remoteWishTxt || '').replace(/[\x00-\x1F\x7F<>"'`]/g, '').trim().slice(0, 18);
      const lang = getLang();
      const wishLabel = cleanRemote || (peerName ? (lang === 'en' ? `${peerName}'s wish` : (lang === 'ja' ? `${peerName}さんの願い` : `${peerName}님의 소원`)) : '');
      addCoopContribution(boundApp, pos, { shapeIdx, colorIdx, wishText: wishLabel });
    },
    applyServerState(state, serverNow, opts = null) {
      if (!state || typeof state !== 'object') return;
      if (pendingLocalFallbackTimer) {
        clearTimeout(pendingLocalFallbackTimer);
        pendingLocalFallbackTimer = null;
      }
      const nowRef = (typeof serverNow === 'number' && Number.isFinite(serverNow)) ? serverNow : Date.now();
      const endsAt = Number(state.festivalEndsAt) || 0;
      const remainSec = endsAt > nowRef ? Math.min(FESTIVAL_DURATION_SEC, (endsAt - nowRef) / 1000) : 0;
      const nextSeq = Math.max(0, Math.floor(Number(state.festivalSeq) || 0));
      const isFreshTrigger = Boolean(opts && opts.isFreshTrigger);

      if (nextSeq > 0) festivalSeq = Math.max(festivalSeq, nextSeq);

      if (remainSec > 0) {
        coopCount = 0;
        festivalRemain = remainSec;
        serverFestivalEndsAtMs = Date.now() + remainSec * 1000;
        const isPublic = Boolean(boundApp && boundApp.activeSpace === 'public');
        if (isPublic && (isFreshTrigger || (nextSeq > 0 && lastTriggeredFestivalSeq !== nextSeq))) {
          triggerAuroraFestival(boundApp, {
            durationSec: remainSec,
            seq: nextSeq,
            isLateJoin: !isFreshTrigger
          });
          return;
        }
      } else {
        serverFestivalEndsAtMs = 0;
        festivalRemain = 0;
        coopCount = Math.max(0, Math.min(COOP_GOAL - 1, Math.floor(Number(state.count) || 0)));
      }
      syncCoopUI();
    },
    onServerLanternEvent(msg) {
      if (!boundApp || !msg) return;
      if (pendingLocalFallbackTimer) {
        clearTimeout(pendingLocalFallbackTimer);
        pendingLocalFallbackTimer = null;
      }
      const myId = boundApp.online && boundApp.online.myId;
      const isSelf = Boolean(myId && msg.fromId && msg.fromId === myId);
      const isPublic = boundApp.activeSpace === 'public';

      if (!isSelf && isPublic) {
        const shapeIdx = Math.max(0, Math.min(3, Number(msg.shapeIdx) || 0));
        const colorIdx = Math.max(0, Math.min(3, Number(msg.colorIdx) || 0));
        let originPos = null;
        if (Number.isFinite(Number(msg.x)) && Number.isFinite(Number(msg.z))) {
          originPos = {
            x: Number(msg.x),
            y: Number.isFinite(Number(msg.y)) ? Number(msg.y) : 0.5,
            z: Number(msg.z)
          };
        } else if (boundApp.remotePeers && msg.fromId) {
          const peer = boundApp.remotePeers.get(msg.fromId);
          if (peer && peer.char && peer.char.group) originPos = peer.char.group.position;
        }
        if (!originPos && boundApp.world && boundApp.world.lanternShopStall) {
          const st = boundApp.world.lanternShopStall;
          const sr = Number.isFinite(st.rotY) ? st.rotY : 0;
          originPos = { x: (Number(st.x) || 0) + Math.sin(sr) * 2.2, y: 0.5, z: (Number(st.z) || 0) + Math.cos(sr) * 2.2 };
        }
        const fromName = typeof msg.fromName === 'string' ? msg.fromName.trim() : '';
        const cleanRemote = String(msg.wishText || '').replace(/[\x00-\x1F\x7F<>"'`]/g, '').trim().slice(0, 18);
        const lang = getLang();
        const wishLabel = cleanRemote || (fromName ? (lang === 'en' ? `${fromName}'s wish` : (lang === 'ja' ? `${fromName}さんの願い` : `${fromName}님의 소원`)) : '');
        spawnLantern3D(boundApp, originPos, {
          shapeIdx,
          colorIdx,
          wishText: wishLabel,
          isMine: false,
          avoidStall: true
        });
      }

      if (msg.lanternState && typeof msg.lanternState === 'object') {
        this.applyServerState(msg.lanternState, msg.serverNow, { isFreshTrigger: Boolean(msg.festivalTriggered) });
      }
    },
    onSpaceChanged(nextSpace) {
      if (nextSpace === 'public' && serverFestivalEndsAtMs > Date.now() + 2000) {
        const remain = Math.min(FESTIVAL_DURATION_SEC, (serverFestivalEndsAtMs - Date.now()) / 1000);
        festivalRemain = remain;
        if (festivalSeq > 0 && lastTriggeredFestivalSeq !== festivalSeq) {
          triggerAuroraFestival(boundApp, { durationSec: remain, seq: festivalSeq, isLateJoin: true });
          return;
        }
      }
      syncCoopUI();
    },
    syncUI: syncCoopUI,
    playStarsandFlyJuice,
    update(dt, elapsed) {
      if (!boundApp) return;

      // 모달 3D 풍등 실시간 회전 미리보기 (열려 있고 탭이 보일 때만 ~18fps로 경량 렌더)
      if (previewSession.active && !(typeof document !== 'undefined' && document.hidden)) {
        previewSession.acc += dt;
        if (previewSession.acc >= 0.055) {
          const stepDt = Math.min(0.1, previewSession.acc);
          previewSession.acc = 0;
          renderPreviewFrame(stepDt);
        }
      }

      const isPublic = boundApp.activeSpace === 'public';
      const cam = boundApp.camera;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;

      for (let i = lanterns.length - 1; i >= 0; i--) {
        const l = lanterns[i];
        l.age += dt;
        if (l.age >= l.life) {
          removeLanternObj(l);
          lanterns.splice(i, 1);
          continue;
        }
        const u = l.age / l.life;
        l.grp.position.y += l.riseSpeed * dt;
        l.grp.position.x += (l.driftX + Math.sin(elapsed * 1.15 + l.swayPhase) * 0.24) * dt;
        l.grp.position.z += (l.driftZ + Math.cos(elapsed * 1.05 + l.swayPhase) * 0.24) * dt;
        l.grp.rotation.z = Math.sin(elapsed * 1.2 + l.swayPhase) * 0.065;
        l.grp.rotation.x = Math.cos(elapsed * 1.0 + l.swayPhase) * 0.05;
        l.grp.rotation.y += dt * (l.shapeIdx >= 2 ? 0.34 : 0.22);
        animateLanternParts(l, elapsed, l.swayPhase);

        const fade = u < 0.10 ? (u / 0.10) : (u > 0.78 ? Math.max(0, (1 - u) / 0.22) : 1.0);
        for (let mi = 0; mi < l.fadeMats.length; mi++) {
          l.fadeMats[mi].opacity = (mi === 1 ? 0.78 : 0.94) * fade;
        }
        l.haloMat.opacity = (0.30 + Math.sin(elapsed * 5.0 + l.swayPhase) * 0.06) * fade;

        if (l.tagEl) {
          if (!isPublic || !cam) {
            l.tagEl.style.opacity = '0';
          } else {
            _projVec.copy(l.grp.position);
            _projVec.y -= 0.18;
            _projVec.project(cam);
            if (_projVec.z > 1) {
              l.tagEl.style.opacity = '0';
            } else {
              const px = (_projVec.x * 0.5 + 0.5) * vw;
              const py = (-_projVec.y * 0.5 + 0.5) * vh;
              l.tagEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, 0)`;
              l.tagEl.style.opacity = String((fade * 0.92).toFixed(2));
            }
          }
        }
      }

      if (festivalRemain > 0) {
        festivalRemain = Math.max(0, festivalRemain - dt);
        // [v504] 축제 지속 연쇄 풍등 웨이브 (2초마다 5개씩 추가 상승)
        if (festivalRemain > 7.0 && isPublic) {
          festivalWaveAcc += dt;
          if (festivalWaveAcc >= 2.0) {
            festivalWaveAcc = 0;
            spawnFestivalWave(boundApp, 5, 7.5, 25.0, 0.8, 3.8);
          }
        }
        shootingStarAcc += dt;
        if (shootingStarAcc >= 1.35 && isPublic) {
          shootingStarAcc = 0;
          if (boundApp.world && typeof boundApp.world.spawnShootingStar === 'function') {
            boundApp.world.spawnShootingStar();
          }
        }
      }

      this._uiAcc = (this._uiAcc || 0) + dt;
      if (this._uiAcc >= 0.5) {
        this._uiAcc = 0;
        syncCoopUI();
      }
    }
  };
})();
