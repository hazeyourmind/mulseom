/**
 * 물섬 (MULSEOM) — 내 반려 물고기 생명력 AI · 안전 이격 거리 · 넓은 비눗방울 놀이 스테이지 · 조개 피리 부름 (v6.3, ?v=574)
 *
 * [핵심 기능]
 * 1. 성체-아기 오리 가족 군영(리더 뒤 2.6m+ 여유 간격) & 주인 안전거리(2.0~2.4m) 및 물고기 상호 이격(2.6~3.2m Separation) 상시 적용
 * 2. 주인이 물속에서 7초 이상 멈추면 2.2m 안전거리에서 다정한 안부 말풍선과 하트 방울을 띄우는 눈맞춤 AI (교감 창/장난감/피리 중에는 비활성화)
 * 3. 손끝으로 물속에 먹이 뿌리기(최대 5개 황금빛 알갱이 침강, 0개여도 무료 알갱이 지원)
 * 4. [비눗방울 놀이] 및 [조개 피리] 클릭 시 교감 창 자동 닫기(closeMyFishLiveHUD) +
 *    전방 4.2m 탁 트인 앞바다 중앙에 반경 3.2~3.6m 원형 대형 스테이지 배치 +
 *    1.05초 아치형 포물선(arcHeight 1.15m) 릴레이 패스 & 첫 2.5초 카메라 스테이지 포커싱
 * 5. 콘솔 테스트용 디버그 훅: debugCallWhistle(), debugSpawnBubbleToy(), debugUnlockMemory(zoneKey)
 */
(function () {
  'use strict';

  window.Game = window.Game || {};

  const STORAGE_KEY = 'mulseom_fish_bond_v1';
  const MAX_FOOD_PELLETS = 5;
  const BUBBLE_TOY_RADIUS = 0.38;
  const BUBBLE_TOY_DURATION = 25.0;
  const NUZZLE_IDLE_SEC = 7.0;

  // 안전거리 상수 (주인 들러붙기 방지 & 물고기 간 겹침 방지)
  const PLAYER_SAFE_DIST = 2.05;
  const NUZZLE_SAFE_DIST = 2.25;
  const FISH_SEPARATION_DIST = 2.65;

  // ---------------------------------------------------------------------------
  // 다국어 헬퍼 & 날짜 키
  // ---------------------------------------------------------------------------
  function getLang() {
    try {
      if (typeof window.mulseomLang === 'function') {
        const l = window.mulseomLang();
        if (l === 'en' || l === 'ja') return l;
      }
      if (window.Game && window.Game.I18n && typeof window.Game.I18n.getLang === 'function') {
        const l = window.Game.I18n.getLang();
        if (l === 'en' || l === 'ja') return l;
      }
    } catch (e) {}
    return 'ko';
  }

  function isEn() {
    return getLang() === 'en';
  }

  function isJa() {
    return getLang() === 'ja';
  }

  const FISH_BOND_JA_MAP = {
    '바다 위를 톡톡 탭하면 황금 먹이가 떨어지고 물고기들이 몰려와요!': '水面をトントンとタップすると黄金のエサが落ちてお魚たちが集まってきます！',
    '완료': '完了',
    '물속/수면을 톡톡 탭해 먹이를 뿌려보세요 (최대 5개)': '水中や水面をタップしてエサをまいてみましょう（最大5個）',
    '톡톡 먹이주기': 'トントンエサやり',
    '앙! 반짝이는 먹이 정말 맛있어요!': 'パクッ！きらめくエサ、とってもおいしいです！',
    '왕비눗방울 공을 불어주었어요! 물고기들이 넓게 대형을 이뤄 공을 주고받으며 놀아요': 'ジャンボシャボン玉を吹いてあげました！お魚たちが大きな輪になってパスし合って遊びます',
    '톡! 비눗방울 공이다! 받아라~': 'ポン！シャボン玉ボールだよ！受け取って〜',
    '우와! 이 바다의 빛깔이 내 지느러미에 스며들었어요!': 'わあ！この海の色がヒレに染み込みました！',
    '내 물고기': '私のお魚',
    '비눗방울': 'シャボン玉'
  };

  function T(ko, en, ja) {
    const lang = getLang();
    if (lang === 'en') return en;
    if (lang === 'ja') {
      if (ja !== undefined) return ja;
      if (FISH_BOND_JA_MAP[ko]) return FISH_BOND_JA_MAP[ko];
      return en;
    }
    return ko;
  }

  function kstDayKey(ts) {
    const d = new Date((typeof ts === 'number' ? ts : Date.now()) + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  // ---------------------------------------------------------------------------
  // 다정하고 편안하게 다가가는 눈맞춤 대사 (텍스트 이모티콘 없음)
  // ---------------------------------------------------------------------------
  const NUZZLE_LINES = {
    shy: {
      ko: [
        '오늘 하루도 애썼어요. 잠깐 아무 생각 말고 물결만 봐요.',
        '말하지 않아도 괜찮아요. 그냥 이렇게 곁에 머물러 있을게요.',
        '다이버님 근처가 참 따뜻해요. 조금만 더 이렇게 있어도 될까요?'
      ],
      en: [
        'You worked hard today. Let your thoughts drift and just watch the ripples.',
        'No need for words. I will just stay softly by your side.',
        'It feels so warm near you... may I stay like this a little longer?'
      ],
      ja: [
        '今日一日もお疲れさまでした。少し何も考えずに波だけを見ていましょう。',
        '言葉にしなくても大丈夫です。ただこうしてそばに寄り添っていますね。',
        'ダイバーさんの近くは本当に温かいです。もう少しだけこのままいてもいいですか？'
      ]
    },
    playful: {
      ko: [
        '다이버님 옆이 제일 따뜻하고 평온해요! 내가 곁을 지켜줄게요.',
        '바쁜 하루였죠? 여기선 나랑 아무 걱정 없이 물결만 타요!',
        '가만히 계시길래 반가워서 인사하러 왔어요.'
      ],
      en: [
        'Right beside you is the warmest, calmest place! I will keep you company.',
        'Busy day, right? Out here, let us just ride the gentle waves together!',
        'You stayed still, so I swam over to say hello!'
      ],
      ja: [
        'ダイバーさんの隣が一番温かくて穏やかです！ずっとそばにいますね。',
        '忙しい一日でしたよね？ここでは心配事を忘れて一緒に波に乗りましょう！',
        'じっとされていたので、嬉しくなってご挨拶に泳いできました。'
      ]
    },
    chill: {
      ko: [
        '오늘 하루도 애썼어요. 잠깐 아무 생각 말고 물결만 봐요~',
        '서두를 것 하나 없어요. 지금 이 물결처럼 천천히 숨을 골라봐요.',
        '다이버님 옆에 가만히 떠 있으니까 세상에서 제일 평온하네요~'
      ],
      en: [
        'You did plenty today. Take a slow breath and just watch the water~',
        'Nothing to rush here. Breathe easy with the rhythm of the tide.',
        'Floating quietly beside you feels like the most peaceful place in the world~'
      ],
      ja: [
        '今日も一日よく頑張りましたね。少し何も考えずに波を眺めましょう〜',
        '急ぐことは何もありません。この波のようにゆっくり深呼吸してみましょう。',
        'ダイバーさんの隣でぷかぷか浮かんでいると、世界で一番穏やかな気持ちになります〜'
      ]
    },
    curious: {
      ko: [
        '다이버님 옆이 제일 따뜻하고 평온해요. 오늘 마음은 어떤 빛깔이에요?',
        '가만히 귀 기울여 봐요. 파도가 다이버님에게 수고했다고 속삭이고 있어요.',
        '오늘 하루도 정말 고생 많았어요. 제 온기가 전해지나요?'
      ],
      en: [
        'Beside you is so warm and calm. What color is your heart today?',
        'Listen closely—the waves are whispering that you did well today.',
        'You worked so hard today. Can you feel my warmth nearby?'
      ],
      ja: [
        'ダイバーさんの隣はとても温かくて穏やかです。今日の心はどんな色ですか？',
        'そっと耳を澄ませてみてください。波がダイバーさんにお疲れさまと囁いていますよ。',
        '今日一日も本当にお疲れさまでした。私のぬくもりが伝わっていますか？'
      ]
    }
  };

  // ---------------------------------------------------------------------------
  // 5대 기억의 빛깔 (Memory Traits) 내부 데이터 (교감 창 키워드 줄은 렌더링하지 않음)
  // ---------------------------------------------------------------------------
  const MEMORY_TRAITS = {
    coral_garden: {
      id: 'coral_garden',
      icon: '',
      needSec: 8.0,
      space: 'public',
      titleKo: '산호 꽃물결 기억',
      titleEn: 'Coral Blossom Memory',
      titleJa: 'サンゴの花波の記憶',
      tagKo: '산호정원',
      tagEn: 'Coral Garden',
      tagJa: 'サンゴ庭園',
      descKo: '산호초 정원 바다를 함께 여행하며 코랄 핑크 꽃잎 빛깔이 스며들었어요',
      descEn: 'Traveled the Coral Garden together—imbued with coral pink blossom light',
      descJa: 'サンゴ礁の庭園を一緒に旅して、コーラルピンクの花びら色が染み込みました',
      colorHex: 0xf472b6,
      subHex: 0xfbcfe8
    },
    bubble_spring: {
      id: 'bubble_spring',
      icon: '',
      needSec: 8.0,
      space: 'public',
      titleKo: '따스한 온천 거품 기억',
      titleEn: 'Warm Bubble Spring Memory',
      titleJa: '温かい温泉泡の記憶',
      tagKo: '버블샘',
      tagEn: 'Bubble Spring',
      tagJa: 'バブルの泉',
      descKo: '자연 해저 버블 샘에서 뽀글거리는 진주 물방울 오라가 피어났어요',
      descEn: 'Rested at the Underwater Bubble Spring—blessed with a pearl bubble aura',
      descJa: '海底のバブルの泉でぷくぷく輝く真珠の泡オーラが咲きました',
      colorHex: 0xe0f2fe,
      subHex: 0x7dd3fc
    },
    north_ice: {
      id: 'north_ice',
      icon: '',
      needSec: 8.0,
      space: 'public',
      titleKo: '투명한 유빙의 기억',
      titleEn: 'Crystal Iceberg Memory',
      titleJa: '透明な流氷の記憶',
      tagKo: '빙하바다',
      tagEn: 'Ice Sea',
      tagJa: '氷河の海',
      descKo: '북쪽 빙하섬 아래 바다를 누비며 크리스탈 아이스 광택이 맺혔어요',
      descEn: 'Swam beneath the Northern Iceberg—shimmering with crystal ice luster',
      descJa: '北の氷河島の下を泳ぎ、クリスタルアイスの輝きが宿りました',
      colorHex: 0x7dd3fc,
      subHex: 0xe0f2fe
    },
    deep_trench: {
      id: 'deep_trench',
      icon: '',
      needSec: 8.0,
      space: 'public',
      titleKo: '심해 은하수 기억',
      titleEn: 'Deep Trench Galaxy Memory',
      titleJa: '深海天の川の記憶',
      tagKo: '심해해구',
      tagEn: 'Deep Trench',
      tagJa: '深海海溝',
      descKo: '신비의 심해 해구 깊은 어둠 속에서 네온 시안 은하수 야광을 품었어요',
      descEn: 'Explored the Deep Trench together—glowing with neon cyan bioluminescence',
      descJa: '神秘の深海海溝の暗闇の中で、ネオンシアンの天の川の光を宿しました',
      colorHex: 0x22d3ee,
      subHex: 0xa5f3fc
    },
    music_lullaby: {
      id: 'music_lullaby',
      icon: '',
      needSec: 10.0,
      space: 'my_sanctuary',
      titleKo: '달빛 자장가 기억',
      titleEn: 'Moonlight Lullaby Memory',
      titleJa: '月明かりの子守唄の記憶',
      tagKo: '달빛오르골',
      tagEn: 'Music Box',
      tagJa: '月光オルゴール',
      descKo: '내 해변에서 조개 오르골 선율을 함께 들으며 샴페인 골드 빛깔이 머물렀어요',
      descEn: 'Listened to the shell music box together—wrapped in champagne gold notes',
      descJa: 'プライベートビーチで貝殻オルゴールの音色を一緒に聴き、シャンパンゴールドの光が宿りました',
      colorHex: 0xfde047,
      subHex: 0xfef08a
    }
  };

  // ---------------------------------------------------------------------------
  // 내부 상태
  // ---------------------------------------------------------------------------
  let app = null;
  let initialized = false;
  let state = null;
  let elapsedAcc = 0;

  // 1) 군영(Flocking) & 눈맞춤(Nuzzle)
  let playerStillSec = 0;
  let lastPlayerX = null;
  let lastPlayerY = null;
  let lastPlayerZ = null;
  let nuzzleState = null;

  // 2) 터치 먹이 뿌리기 & 넓은 스테이지 왕비눗방울 놀이
  let touchFeedMode = false;
  const foodPellets = [];
  let bubbleToy = null;
  let userRotatedCameraDuringBubble = false;

  // 3) 기억의 빛깔 누적 타이머
  const zoneDwellSec = {
    coral_garden: 0,
    bubble_spring: 0,
    north_ice: 0,
    deep_trench: 0,
    music_lullaby: 0
  };
  const lightPillars = [];

  function loadState() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch (e) {}
    const base = (parsed && typeof parsed === 'object') ? parsed : {};
    if (typeof base.whistleDay !== 'string') base.whistleDay = '';
    if (typeof base.whistleGiftCount !== 'number') base.whistleGiftCount = 0;
    if (!base.fishMemories || typeof base.fishMemories !== 'object') base.fishMemories = {};
    return base;
  }

  function saveState() {
    if (!state) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function getFishMemoryEntry(fish) {
    if (!fish || !fish.id) return { unlocked: [], active: '' };
    if (!state) state = loadState();
    const fid = String(fish.id);
    if (!state.fishMemories[fid]) {
      state.fishMemories[fid] = {
        unlocked: Array.isArray(fish.memories) ? fish.memories.slice() : [],
        active: typeof fish.activeMemory === 'string' ? fish.activeMemory : ''
      };
    }
    const entry = state.fishMemories[fid];
    if (Array.isArray(fish.memories)) {
      fish.memories.forEach(m => {
        if (MEMORY_TRAITS[m] && !entry.unlocked.includes(m)) entry.unlocked.push(m);
      });
    }
    fish.memories = entry.unlocked.slice();
    if (typeof fish.activeMemory === 'string' && fish.activeMemory && entry.unlocked.includes(fish.activeMemory)) {
      entry.active = fish.activeMemory;
    } else if (entry.active && !entry.unlocked.includes(entry.active)) {
      entry.active = entry.unlocked[entry.unlocked.length - 1] || '';
    }
    fish.activeMemory = entry.active || '';
    return entry;
  }

  function unlockFishMemory(fish, zoneKey) {
    const trait = MEMORY_TRAITS[zoneKey];
    if (!fish || !trait) return false;
    const entry = getFishMemoryEntry(fish);
    const already = entry.unlocked.includes(zoneKey);
    if (!already) {
      entry.unlocked.push(zoneKey);
    }
    entry.active = zoneKey;
    fish.memories = entry.unlocked.slice();
    fish.activeMemory = entry.active;
    saveState();
    try {
      if (app && typeof app._saveUserProfile === 'function') app._saveUserProfile();
    } catch (e) {}
    return !already;
  }

  // ---------------------------------------------------------------------------
  // 스타일 주입 (<style id="ms-fish-bond-styles">) — 중간 도구 줄(#ms-fb-toolbar) 및 기억 키워드 줄 제거 + 성체 1줄 4열 배치
  // ---------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('ms-fish-bond-styles')) return;
    const st = document.createElement('style');
    st.id = 'ms-fish-bond-styles';
    st.textContent = `
      #ms-fb-memory-row,
      #ms-fb-persona-row,
      #ms-fb-toolbar,
      #ms-fb-tool-whistle,
      #ms-fb-dock-whistle-btn {
        display: none !important;
      }
      .obs-action-row.sanct-live-care-row.is-adult-three-cols.has-bubble-col:not(.hidden) {
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
      }
      .ms-fb-feed-hint {
        position: fixed;
        left: 50%;
        top: calc(max(12px, env(safe-area-inset-top, 0px)) + 56px);
        transform: translateX(-50%);
        z-index: 82;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 14px;
        border-radius: 999px;
        background: rgba(10, 28, 46, 0.88);
        border: 1px solid rgba(253, 224, 71, 0.65);
        color: #fef08a;
        font-size: 12px;
        font-weight: 800;
        box-shadow: 0 8px 22px rgba(2, 12, 24, 0.38);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        pointer-events: auto;
      }
      .ms-fb-feed-hint.hidden {
        display: none !important;
      }
      .ms-fb-feed-hint-close {
        border: 0;
        background: rgba(255, 255, 255, 0.14);
        color: #fff;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }
    `;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------------------
  // 내 물고기 인스턴스 조회 헬퍼
  // ---------------------------------------------------------------------------
  function getActiveSanctuaryFishInstances() {
    if (!app || app.activeSpace !== 'my_sanctuary' || app.visitingNeighborSanctuary) return [];
    if (!app._sanctFishInstances || typeof app._sanctFishInstances.values !== 'function') return [];
    const riddenInst = (app.swimTogetherSession && app.swimTogetherSession.isRidingControl && app.swimTogetherSession.creature)
      ? app.swimTogetherSession.creature.instanceRef
      : null;
    const nowSec = performance.now() * 0.001;
    const list = [];
    for (const inst of app._sanctFishInstances.values()) {
      if (!inst || !inst.root || !inst.fishRef) continue;
      if (!inst.root.visible) continue;
      if (inst.fishRef.stage === 'egg' || inst.fishRef.justHatchedOnCradle) continue;
      if (inst.fishRef.habitat === 'public') continue;
      if (riddenInst && inst === riddenInst) continue;
      if (inst._greetApproachUntil && nowSec < inst._greetApproachUntil) continue;
      list.push(inst);
    }
    return list;
  }

  function getActiveSpaceMyFishInstances() {
    if (!app) return [];
    if (app.activeSpace === 'my_sanctuary' && !app.visitingNeighborSanctuary) {
      return getActiveSanctuaryFishInstances();
    }
    if (app.activeSpace === 'public' && app._publicOutingFishInstance && app._publicOutingFishInstance.root && app._publicOutingFishInstance.root.visible) {
      return [app._publicOutingFishInstance];
    }
    return [];
  }

  function pickSanctuaryLeaderInstance(instances) {
    if (!instances || instances.length === 0) return null;
    const sorted = instances.slice().sort((a, b) => {
      const aAdult = a.fishRef && a.fishRef.stage === 'adult' ? 1 : 0;
      const bAdult = b.fishRef && b.fishRef.stage === 'adult' ? 1 : 0;
      if (aAdult !== bAdult) return bAdult - aAdult;
      const aCreated = Number(a.fishRef && a.fishRef.createdAt) || 0;
      const bCreated = Number(b.fishRef && b.fishRef.createdAt) || 0;
      return aCreated - bCreated;
    });
    return sorted[0];
  }

  function clampSafePosForSpace(x, y, z, space) {
    if (!app) return { x, y, z, gY: -3.0 };
    if (space === 'my_sanctuary' && typeof app._ensureSanctuaryFishDeepWaterPos === 'function') {
      const safe = app._ensureSanctuaryFishDeepWaterPos(x, z, 12.2, 16.8);
      const cy = typeof app._clampFishSafeWaterY === 'function'
        ? app._clampFishSafeWaterY(y, safe.gY, 0.78, -0.75)
        : Math.min(-0.75, y);
      return { x: safe.x, y: cy, z: safe.z, gY: safe.gY };
    }
    if (space === 'public' && typeof app._ensurePublicFishDeepWaterPos === 'function') {
      const safe = app._ensurePublicFishDeepWaterPos(x, z, 25.4);
      const cy = typeof app._clampFishSafeWaterY === 'function'
        ? app._clampFishSafeWaterY(y, safe.gY, 0.82, -0.55)
        : Math.min(-0.55, y);
      return { x: safe.x, y: cy, z: safe.z, gY: safe.gY };
    }
    return { x, y, z, gY: -3.0 };
  }

  // ---------------------------------------------------------------------------
  // [과제 3.1] 주인 들러붙기 방지(최소 안전거리 2.0~2.4m) & 교감 투샷 구도 보호 & 물고기 상호 이격(2.6~3.2m Separation) 상시 적용
  // ---------------------------------------------------------------------------
  function applyPlayerAndFishSeparation(dt) {
    if (!app || app.isFishCustomizingOpen || app.activeSpace !== 'my_sanctuary' || app.visitingNeighborSanctuary) return;
    const myFishes = getActiveSpaceMyFishInstances();
    if (!myFishes.length) return;
    const space = app.activeSpace || 'my_sanctuary';

    const isObserveOpen = Boolean(app.isSanctuaryFishObserveOpen);
    const selFish = isObserveOpen && Array.isArray(app.myCustomFishes)
      ? app.myCustomFishes[app.selectedMyFishIndex]
      : null;
    const selInst = selFish ? myFishes.find(it => it && it.fishRef === selFish) : null;

    // 1. 주인(플레이어)과의 최소 안전거리 유지 & 교감 투샷 구도 보호
    if (app.playerPos && app.waterState !== 'land') {
      const px = Number(app.playerPos.x) || 0;
      const pz = Number(app.playerPos.z) || 0;
      const midX = (selInst && selInst.root) ? (px + selInst.root.position.x) * 0.5 : px;
      const midZ = (selInst && selInst.root) ? (pz + selInst.root.position.z) * 0.5 : pz;

      for (const inst of myFishes) {
        if (!inst || !inst.root) continue;
        // 교감 창에서 현재 선택된 투샷 대상 물고기 1마리는 1.32m 투샷 구도(observeAnchor)를 유지하도록 밀어내기에서 제외
        if (isObserveOpen && selFish && inst.fishRef === selFish) {
          continue;
        }
        // 쓰다듬기/먹이주기 직접 연출 중인 대상 물고기 1마리도 예외
        if ((inst.pettingAnimTimer && inst.pettingAnimTimer > 0) || (inst.eatingAnimTimer && inst.eatingAnimTimer > 0)) {
          continue;
        }

        // 교감 창이 열려 있을 때 선택되지 않은 다른 물고기들은 투샷 중심점(midX, midZ)으로부터 최소 3.45m 바깥으로 이격
        if (isObserveOpen) {
          const mdx = inst.root.position.x - midX;
          const mdz = inst.root.position.z - midZ;
          const mdist = Math.hypot(mdx, mdz);
          const minObserveClearDist = 3.45;
          if (mdist < minObserveClearDist) {
            const outDirX = mdist > 0.001 ? (mdx / mdist) : Math.sin(inst.root.rotation.y || 0.8);
            const outDirZ = mdist > 0.001 ? (mdz / mdist) : Math.cos(inst.root.rotation.y || 0.8);
            const pushOut = (minObserveClearDist - mdist) * Math.min(1, dt * 8.5);
            const safeOut = clampSafePosForSpace(
              inst.root.position.x + outDirX * pushOut,
              inst.root.position.y,
              inst.root.position.z + outDirZ * pushOut,
              space
            );
            inst.root.position.x = safeOut.x;
            inst.root.position.z = safeOut.z;
            inst.observeAnchorX = safeOut.x;
            inst.observeAnchorZ = safeOut.z;
            inst.wpX = safeOut.x;
            inst.wpZ = safeOut.z;
            continue;
          }
        }

        const dx = inst.root.position.x - px;
        const dz = inst.root.position.z - pz;
        const dist = Math.hypot(dx, dz);
        if (dist < PLAYER_SAFE_DIST) {
          const pushDirX = dist > 0.001 ? (dx / dist) : Math.sin(inst.root.rotation.y || 0.5);
          const pushDirZ = dist > 0.001 ? (dz / dist) : Math.cos(inst.root.rotation.y || 0.5);
          const pushStrength = (PLAYER_SAFE_DIST - dist) * Math.min(1, dt * 7.5);
          const nextX = inst.root.position.x + pushDirX * pushStrength;
          const nextZ = inst.root.position.z + pushDirZ * pushStrength;
          const safe = clampSafePosForSpace(nextX, inst.root.position.y, nextZ, space);
          inst.root.position.x = safe.x;
          inst.root.position.z = safe.z;
          inst.observeAnchorX = safe.x;
          inst.observeAnchorZ = safe.z;
        }
      }
    }

    // 2. 물고기 상호 간 최소 이격 거리(2.65m Separation) 상시 적용 — 단, 교감 투샷 대상 물고기는 자리 고정 보호
    if (myFishes.length >= 2) {
      for (let i = 0; i < myFishes.length; i++) {
        const fishA = myFishes[i];
        if (!fishA || !fishA.root) continue;
        for (let j = i + 1; j < myFishes.length; j++) {
          const fishB = myFishes[j];
          if (!fishB || !fishB.root) continue;
          const dx = fishA.root.position.x - fishB.root.position.x;
          const dz = fishA.root.position.z - fishB.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < FISH_SEPARATION_DIST) {
            const fallbackAng = (i * 1.7 + j * 2.3) + elapsedAcc * 0.5;
            const nx = dist > 0.001 ? (dx / dist) : Math.cos(fallbackAng);
            const nz = dist > 0.001 ? (dz / dist) : Math.sin(fallbackAng);
            const overlap = (FISH_SEPARATION_DIST - dist);
            const aIsLocked = Boolean(isObserveOpen && selFish && fishA.fishRef === selFish);
            const bIsLocked = Boolean(isObserveOpen && selFish && fishB.fishRef === selFish);

            if (aIsLocked && !bIsLocked) {
              const pushB = overlap * Math.min(1, dt * 8.5);
              const safeB = clampSafePosForSpace(
                fishB.root.position.x - nx * pushB,
                fishB.root.position.y,
                fishB.root.position.z - nz * pushB,
                space
              );
              fishB.root.position.x = safeB.x;
              fishB.root.position.z = safeB.z;
            } else if (bIsLocked && !aIsLocked) {
              const pushA = overlap * Math.min(1, dt * 8.5);
              const safeA = clampSafePosForSpace(
                fishA.root.position.x + nx * pushA,
                fishA.root.position.y,
                fishA.root.position.z + nz * pushA,
                space
              );
              fishA.root.position.x = safeA.x;
              fishA.root.position.z = safeA.z;
            } else {
              const push = (overlap * 0.5) * Math.min(1, dt * 8.0);
              const safeA = clampSafePosForSpace(
                fishA.root.position.x + nx * push,
                fishA.root.position.y,
                fishA.root.position.z + nz * push,
                space
              );
              const safeB = clampSafePosForSpace(
                fishB.root.position.x - nx * push,
                fishB.root.position.y,
                fishB.root.position.z - nz * push,
                space
              );
              fishA.root.position.x = safeA.x;
              fishA.root.position.z = safeA.z;
              fishB.root.position.x = safeB.x;
              fishB.root.position.z = safeB.z;
            }
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 성체-아기 오리 가족 군영(Flocking, 넓은 간격 2.6m+) & 눈맞춤(Nuzzle, 2.25m 안전거리) AI
  // ---------------------------------------------------------------------------
  function updatePlayerStillTimer(dt) {
    if (!app || !app.playerPos || app.waterState === 'land' || app.isWardrobeOpen) {
      playerStillSec = 0;
      lastPlayerX = null;
      lastPlayerY = null;
      lastPlayerZ = null;
      if (nuzzleState) nuzzleState = null;
      return;
    }
    const px = Number(app.playerPos.x) || 0;
    const py = Number(app.playerPos.y) || 0;
    const pz = Number(app.playerPos.z) || 0;
    if (lastPlayerX === null) {
      lastPlayerX = px;
      lastPlayerY = py;
      lastPlayerZ = pz;
      playerStillSec = 0;
      return;
    }
    const dist = Math.hypot(px - lastPlayerX, py - lastPlayerY, pz - lastPlayerZ);
    lastPlayerX = px;
    lastPlayerY = py;
    lastPlayerZ = pz;

    if (dist < 0.09 && !(app.playerCurrentSpeed > 0.18)) {
      playerStillSec += dt;
    } else {
      playerStillSec = 0;
      if (nuzzleState) {
        nuzzleState = null;
      }
    }
  }

  function pickNuzzleLine(fish) {
    let personaId = 'chill';
    try {
      if (app && typeof app._getCustomFishPersonality === 'function') {
        const p = app._getCustomFishPersonality(fish);
        if (p && p.id && NUZZLE_LINES[p.id]) personaId = p.id;
      }
    } catch (e) {}
    const lang = getLang();
    const arr = (NUZZLE_LINES[personaId] && NUZZLE_LINES[personaId][lang]) || NUZZLE_LINES.chill[lang] || NUZZLE_LINES.chill.ko;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function updateNuzzleAndFlocking(dt) {
    if (!app) return;
    updatePlayerStillTimer(dt);

    // 교감 창이나 꾸미기 모드가 열려 있거나 비눗방울 놀이 중이거나 먹이 알갱이가 있을 때는 Nuzzle & Flocking 즉시 비활성화
    if (app.isSanctuaryFishObserveOpen || app.isFishCustomizingOpen) {
      nuzzleState = null;
      return;
    }
    if (bubbleToy && bubbleToy.remain > 0) {
      nuzzleState = null;
      return;
    }
    if (foodPellets.some(p => !p.eaten && p.space === app.activeSpace)) {
      nuzzleState = null;
      return;
    }

    const myFishes = getActiveSpaceMyFishInstances();
    if (!myFishes.length) return;

    // 1. 주인이 물속에서 7초 이상 가만히 멈춰 있으면 가장 가까운 1마리가 2.25m 안전거리 앞으로 다가와 눈맞춤 인사
    if (playerStillSec >= NUZZLE_IDLE_SEC && app.playerPos && app.waterState !== 'land') {
      let targetInst = null;
      if (nuzzleState && nuzzleState.fishId) {
        targetInst = myFishes.find(it => String(it.id) === String(nuzzleState.fishId)) || null;
      }
      if (!targetInst) {
        let bestD = Infinity;
        for (const inst of myFishes) {
          const d = Math.hypot(inst.root.position.x - app.playerPos.x, inst.root.position.z - app.playerPos.z);
          if (d < bestD) {
            bestD = d;
            targetInst = inst;
          }
        }
        if (targetInst) {
          nuzzleState = {
            fishId: targetInst.id,
            age: 0,
            heartTick: 1.4,
            speechShown: false
          };
        }
      }

      if (targetInst && nuzzleState) {
        nuzzleState.age += dt;
        const pYaw = app.playerRotY || 0;
        // 플레이어 정면 2.25m 안전거리 앞 (절대 0.65m까지 파고들어 몸통과 겹치지 않음)
        const fwdX = Math.sin(pYaw);
        const fwdZ = Math.cos(pYaw);
        const rightX = Math.cos(pYaw);
        const rightZ = -Math.sin(pYaw);
        const rawTx = app.playerPos.x + fwdX * NUZZLE_SAFE_DIST + rightX * 0.45;
        const rawTz = app.playerPos.z + fwdZ * NUZZLE_SAFE_DIST + rightZ * 0.45;
        const rawTy = app.playerPos.y + 0.08 + Math.sin(elapsedAcc * 1.8) * 0.04;
        const safe = clampSafePosForSpace(rawTx, rawTy, rawTz, app.activeSpace);

        const lerp = Math.min(1, dt * 2.8);
        targetInst.root.position.x += (safe.x - targetInst.root.position.x) * lerp;
        targetInst.root.position.y += (safe.y - targetInst.root.position.y) * lerp;
        targetInst.root.position.z += (safe.z - targetInst.root.position.z) * lerp;

        const dToTarget = Math.hypot(safe.x - targetInst.root.position.x, safe.z - targetInst.root.position.z);
        const faceYaw = Math.atan2(app.playerPos.x - targetInst.root.position.x, app.playerPos.z - targetInst.root.position.z);
        let diff = faceYaw - targetInst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        targetInst.root.rotation.y += diff * Math.min(1, dt * 4.5);

        if (dToTarget < 0.75) {
          targetInst.root.rotation.z = Math.sin(elapsedAcc * 2.1) * 0.11;
          nuzzleState.heartTick += dt;
          if (nuzzleState.heartTick >= 3.4) {
            nuzzleState.heartTick = 0;
            if (app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
              app.creaturesMgr.spawnHeartBubbles(targetInst.root.position, 1, true);
            }
          }
          if (!nuzzleState.speechShown) {
            nuzzleState.speechShown = true;
            const line = pickNuzzleLine(targetInst.fishRef);
            if (typeof app.showCustomFishSpeechBubble === 'function') {
              app.showCustomFishSpeechBubble(targetInst, line, 4.2);
            }
          }
        }
      }
    }

    // 2. 내 해변(my_sanctuary) 오리 가족 군영(Flocking, 리더 뒤 2.6m+ 여유 간격 유지)
    if (app.activeSpace !== 'my_sanctuary' || app.visitingNeighborSanctuary) return;
    if (myFishes.length < 2) return;

    const cyclePos = elapsedAcc % 20.0;
    if (cyclePos > 13.0) return;

    const leader = pickSanctuaryLeaderInstance(myFishes);
    if (!leader || !leader.root) return;

    const isCircleDance = cyclePos >= 9.8 && cyclePos <= 13.0;
    const leaderYaw = leader.root.rotation.y || 0;
    const backX = -Math.sin(leaderYaw);
    const backZ = -Math.cos(leaderYaw);
    const sideX = Math.cos(leaderYaw);
    const sideZ = -Math.sin(leaderYaw);

    let followOrder = 0;
    for (const inst of myFishes) {
      if (inst === leader) continue;
      if (nuzzleState && String(nuzzleState.fishId) === String(inst.id)) continue;
      if (app.sanctuarySwimWithFishSession && app.sanctuarySwimWithFishSession.fishId === inst.id) continue;

      followOrder += 1;
      let rawTx;
      let rawTz;
      let rawTy;

      if (isCircleDance) {
        // 넓은 원형 반경(2.8m + idx * 1.1m)으로 서로 겹치지 않게 회전 유영
        const ang = elapsedAcc * 1.15 + (followOrder * (Math.PI * 2) / Math.max(2, myFishes.length));
        const rad = 2.8 + (followOrder - 1) * 1.1;
        rawTx = leader.root.position.x + Math.cos(ang) * rad;
        rawTz = leader.root.position.z + Math.sin(ang) * rad;
        rawTy = leader.root.position.y + Math.sin(elapsedAcc * 2.0 + followOrder) * 0.08;
      } else {
        // 리더 뒤쪽 최소 2.6m 이상 간격으로 여유롭게 따라 헤엄침
        const trailDist = 2.6 + (followOrder - 1) * 1.15;
        const lateralOffset = ((followOrder % 2 === 0) ? 1 : -1) * (1.25 + (followOrder - 1) * 0.45);
        rawTx = leader.root.position.x + backX * trailDist + sideX * lateralOffset;
        rawTz = leader.root.position.z + backZ * trailDist + sideZ * lateralOffset;
        rawTy = leader.root.position.y - 0.05 * followOrder + Math.sin(elapsedAcc * 2.0 + followOrder) * 0.05;
      }

      const safe = clampSafePosForSpace(rawTx, rawTy, rawTz, 'my_sanctuary');
      inst.wpX = safe.x;
      inst.wpZ = safe.z;
      inst.aiState = 'glide';
      inst.aiTimer = Math.max(inst.aiTimer || 1.5, 1.5);

      const dx = safe.x - inst.root.position.x;
      const dz = safe.z - inst.root.position.z;
      const dist = Math.hypot(dx, dz);
      const pullLerp = Math.min(1, dt * 2.4);
      inst.root.position.x += dx * pullLerp;
      inst.root.position.y += (safe.y - inst.root.position.y) * Math.min(1, dt * 2.6);
      inst.root.position.z += dz * pullLerp;

      if (!(inst.happySpinTimer > 0)) {
        const desiredYaw = isCircleDance
          ? Math.atan2(leader.root.position.x - inst.root.position.x, leader.root.position.z - inst.root.position.z)
          : (dist > 0.35 ? Math.atan2(dx, dz) : leaderYaw);
        let diff = desiredYaw - inst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inst.root.rotation.y += diff * Math.min(1, dt * 4.8);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 손끝으로 톡톡 먹이 뿌리기
  // ---------------------------------------------------------------------------
  let feedHintEl = null;

  function ensureFeedHintBanner() {
    injectStyles();
    if (feedHintEl) return feedHintEl;
    feedHintEl = document.createElement('div');
    feedHintEl.id = 'ms-fb-feed-hint';
    feedHintEl.className = 'ms-fb-feed-hint hidden';
    feedHintEl.innerHTML = `
      <span id="ms-fb-feed-hint-txt">${T('바다 위를 톡톡 탭하면 황금 먹이가 떨어지고 물고기들이 몰려와요!', 'Tap the water to sprinkle golden food pellets for your fish!')}</span>
      <button type="button" class="ms-fb-feed-hint-close">${T('완료', 'Done')}</button>
    `;
    feedHintEl.querySelector('.ms-fb-feed-hint-close').addEventListener('click', (e) => {
      e.stopPropagation();
      setTouchFeedMode(false);
    });
    document.body.appendChild(feedHintEl);
    return feedHintEl;
  }

  function setTouchFeedMode(enabled) {
    touchFeedMode = Boolean(enabled);
    const hint = ensureFeedHintBanner();
    const txt = document.getElementById('ms-fb-feed-hint-txt');
    if (txt) {
      txt.textContent = T(
        '물속/수면을 톡톡 탭해 먹이를 뿌려보세요 (최대 5개)',
        'Tap the water to sprinkle food pellets (up to 5)'
      );
    }
    hint.classList.toggle('hidden', !touchFeedMode);
    syncToolbarActiveStates();
    if (touchFeedMode && app && app.playerPos) {
      const pYaw = app.playerRotY || 0;
      const fx = app.playerPos.x + Math.sin(pYaw) * 2.4;
      const fz = app.playerPos.z + Math.cos(pYaw) * 2.4;
      const fy = (app.waterState === 'land') ? -0.55 : (app.playerPos.y + 0.35);
      spawnFoodPelletAt(fx, fy, fz);
    }
  }

  function spawnFoodPelletAt(rawX, rawY, rawZ) {
    if (!app || !app.scene || !window.THREE) return null;
    const THREE = window.THREE;
    const space = app.activeSpace || 'my_sanctuary';
    const safe = clampSafePosForSpace(rawX, Math.min(-0.35, rawY), rawZ, space);

    const activeInSpace = foodPellets.filter(p => !p.eaten);
    if (activeInSpace.length >= MAX_FOOD_PELLETS) {
      const oldest = activeInSpace[0];
      removeFoodPellet(oldest);
    }

    const grp = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        roughness: 0.2
      })
    );
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.24, 18),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    grp.add(core, glow, ring);
    grp.position.set(safe.x, safe.y, safe.z);
    app.scene.add(grp);

    let isBonusFood = false;
    if ((app.sanctuaryFoodCount || 0) > 0) {
      app.sanctuaryFoodCount = Math.max(0, app.sanctuaryFoodCount - 1);
      isBonusFood = true;
      renderObservePanelEnhancements();
    }

    const pellet = {
      id: 'fp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      mesh: grp,
      ringMesh: ring,
      x: safe.x,
      y: safe.y,
      z: safe.z,
      minY: Math.max((safe.gY || -3.0) + 0.55, -3.5),
      space,
      age: 0,
      isBonusFood,
      eaten: false
    };
    foodPellets.push(pellet);

    try {
      if (app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playSoftBubble === 'function') app.sound.playSoftBubble(0.15);
        else if (typeof app.sound.playPop === 'function') app.sound.playPop();
      }
    } catch (e) {}

    return pellet;
  }

  function removeFoodPellet(pellet) {
    if (!pellet) return;
    pellet.eaten = true;
    if (pellet.mesh && app && app.scene) {
      app.scene.remove(pellet.mesh);
    }
    const idx = foodPellets.indexOf(pellet);
    if (idx >= 0) foodPellets.splice(idx, 1);
  }

  function updateFoodPelletsAndSwarm(dt) {
    if (!foodPellets.length || !app) return;
    const myFishes = getActiveSpaceMyFishInstances();

    for (let i = foodPellets.length - 1; i >= 0; i--) {
      const p = foodPellets[i];
      if (!p || p.eaten || p.space !== app.activeSpace) {
        removeFoodPellet(p);
        continue;
      }
      p.age += dt;
      if (p.age > 14.0) {
        removeFoodPellet(p);
        continue;
      }
      if (p.y > p.minY) {
        p.y = Math.max(p.minY, p.y - dt * 0.24);
      }
      if (p.mesh) {
        p.mesh.position.set(p.x + Math.sin(p.age * 2.6) * 0.03, p.y, p.z + Math.cos(p.age * 2.3) * 0.03);
        p.mesh.rotation.y += dt * 1.8;
      }
      if (p.ringMesh) {
        const s = 1 + (p.age % 1.0) * 0.85;
        p.ringMesh.scale.setScalar(s);
      }
    }

    const activePellets = foodPellets.filter(p => !p.eaten && p.space === app.activeSpace);
    if (!activePellets.length || !myFishes.length) return;

    for (const inst of myFishes) {
      let nearest = null;
      let bestDist = Infinity;
      for (const p of activePellets) {
        const d = Math.hypot(p.x - inst.root.position.x, p.y - inst.root.position.y, p.z - inst.root.position.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = p;
        }
      }
      if (!nearest) continue;

      const dx = nearest.x - inst.root.position.x;
      const dy = nearest.y - inst.root.position.y;
      const dz = nearest.z - inst.root.position.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist <= 0.48 && !nearest.eaten) {
        const wasBonus = nearest.isBonusFood;
        removeFoodPellet(nearest);
        inst.happySpinTimer = 1.25;
        inst.eatingAnimTimer = 1.5;
        inst.excitedTimer = 2.2;

        if (app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
          app.creaturesMgr.spawnHeartBubbles(inst.root.position, 10, true);
        }
        try {
          if (app.sound) {
            app.sound.ensureReady();
            if (typeof app.sound.playFishTouch === 'function') app.sound.playFishTouch(inst.root.position);
            else if (typeof app.sound.playPop === 'function') app.sound.playPop();
          }
        } catch (e) {}

        if (inst.fishRef && inst.fishRef.stage !== 'adult' && typeof app._applyCustomFishGrowthGain === 'function') {
          app._applyCustomFishGrowthGain(inst.fishRef, wasBonus ? 12 : 4, 'feed', T('톡톡 먹이주기', 'Sprinkle Feed'));
        }
        if (typeof app.showCustomFishSpeechBubble === 'function') {
          const line = typeof app._pickCustomFishLine === 'function'
            ? app._pickCustomFishLine(inst.fishRef, 'feed')
            : T('앙! 반짝이는 먹이 정말 맛있어요!', 'Nom! That sparkly snack is delicious!');
          app.showCustomFishSpeechBubble(inst, line, 3.6);
        }
      } else if (dist > 0.001) {
        const rushSpeed = 3.1;
        const step = Math.min(dist, rushSpeed * dt);
        inst.root.position.x += (dx / dist) * step;
        inst.root.position.y += (dy / dist) * step;
        inst.root.position.z += (dz / dist) * step;
        inst.wpX = nearest.x;
        inst.wpZ = nearest.z;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - inst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inst.root.rotation.y += diff * Math.min(1, dt * 8.5);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // [과제 3.2] '비눗방울 놀이' — 교감 창 자동 닫기 + 전방 4.2m 넓은 원형 스테이지(반경 3.4m) + 아치형 포물선 패스 + 카메라 포커싱
  // ---------------------------------------------------------------------------
  function clearBubbleToy() {
    if (!bubbleToy) return;
    if (bubbleToy.mesh && app && app.scene) {
      app.scene.remove(bubbleToy.mesh);
    }
    bubbleToy = null;
    syncToolbarActiveStates();
  }

  function computeForwardStageCenter(space) {
    let px = 0;
    let py = -1.35;
    let pz = 10.5;
    if (app && app.playerPos) {
      px = Number(app.playerPos.x) || 0;
      py = Number(app.playerPos.y) || -1.35;
      pz = Number(app.playerPos.z) || 10.5;
    }

    let dirX = 0;
    let dirZ = 1;
    if (app && app.camera && app.controls && app.controls.target) {
      const cx = app.controls.target.x - app.camera.position.x;
      const cz = app.controls.target.z - app.camera.position.z;
      const cLen = Math.hypot(cx, cz);
      if (cLen > 0.01) {
        dirX = cx / cLen;
        dirZ = cz / cLen;
      }
    } else if (app) {
      const pYaw = app.playerRotY || 0;
      dirX = Math.sin(pYaw);
      dirZ = Math.cos(pYaw);
    }

    const baseWaterY = (app && app.waterState === 'land') ? -1.25 : Math.min(-1.05, Math.max(-2.4, py + 0.1));

    // 내 섬(my_sanctuary)에서는 플레이어가 모래사장 쪽을 바라보고 있어도 스테이지가 얕은 모래톱에 걸려 발밑으로 밀리지 않도록
    // 플레이어 각도에서 옆·바다 방향(약 4.3m 거리, 반경 14.6m 깊은 수중)을 스테이지 중심으로 고정
    if (space === 'my_sanctuary') {
      const pAng = Math.hypot(px, pz) > 0.5 ? Math.atan2(pz, px) : 0.785;
      const lookAng = Math.atan2(dirZ, dirX);
      let angDiff = lookAng - pAng;
      while (angDiff > Math.PI) angDiff -= Math.PI * 2;
      while (angDiff < -Math.PI) angDiff += Math.PI * 2;
      const sideSign = angDiff >= 0 ? 1 : -1;
      const stageAng = pAng + sideSign * 0.30;
      const stageR = 14.6;
      return clampSafePosForSpace(Math.cos(stageAng) * stageR, baseWaterY, Math.sin(stageAng) * stageR, space);
    }

    const rawCenterX = px + dirX * 4.2;
    const rawCenterZ = pz + dirZ * 4.2;
    return clampSafePosForSpace(rawCenterX, baseWaterY, rawCenterZ, space);
  }

  function computeFishStageSlot(stageCenter, idx, totalCount, radius, space) {
    const count = Math.max(1, totalCount);
    const angle = (idx / count) * Math.PI * 2;
    const rawX = stageCenter.x + Math.cos(angle) * radius;
    const rawZ = stageCenter.z + Math.sin(angle) * radius;
    const rawY = stageCenter.y + Math.sin(angle * 2) * 0.08;
    return clampSafePosForSpace(rawX, rawY, rawZ, space);
  }

  function spawnBubbleToy() {
    if (!app || !app.scene || !window.THREE) return null;
    const isMyPrivateBeach = Boolean(app.activeSpace === 'my_sanctuary' && !app.visitingNeighborSanctuary);
    if (!isMyPrivateBeach) return null;
    const THREE = window.THREE;

    // 1. 교감 창이 열려 있다면 즉시 닫아 화면 하단 가림 및 1:1 투샷 고정 해제
    if (typeof app.closeMyFishLiveHUD === 'function') {
      try { app.closeMyFishLiveHUD(false); } catch (e) {}
    }

    clearBubbleToy();
    userRotatedCameraDuringBubble = false;

    const space = app.activeSpace || 'my_sanctuary';
    const stageCenter = computeForwardStageCenter(space);
    const myFishes = getActiveSpaceMyFishInstances();

    // 2. 반경 0.38m 무지갯빛 반투명 3D 왕비눗방울 메쉬 조형
    const root = new THREE.Group();
    root.name = 'fishBondBubbleToy';

    const outerMat = new THREE.MeshPhysicalMaterial
      ? new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.46,
          roughness: 0.04,
          metalness: 0.12,
          clearcoat: 1.0,
          depthWrite: false
        })
      : new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.3,
          transparent: true,
          opacity: 0.48,
          roughness: 0.1,
          depthWrite: false
        });
    const outerSphere = new THREE.Mesh(new THREE.SphereGeometry(BUBBLE_TOY_RADIUS, 24, 20), outerMat);
    root.add(outerSphere);

    const pinkRim = new THREE.Mesh(
      new THREE.TorusGeometry(BUBBLE_TOY_RADIUS * 0.86, 0.022, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.55, depthWrite: false })
    );
    pinkRim.rotation.x = Math.PI / 3;
    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(BUBBLE_TOY_RADIUS * 0.78, 0.018, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.52, depthWrite: false })
    );
    goldRim.rotation.y = Math.PI / 4;
    const specDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false })
    );
    specDot.position.set(-0.14, 0.18, 0.22);
    root.add(pinkRim, goldRim, specDot);

    root.position.set(stageCenter.x, stageCenter.y, stageCenter.z);
    app.scene.add(root);

    // 3. 시작 즉시 물고기들에게 반경 3.2m의 넓은 원형 대기 슬롯 배정 (2마리일 때 180도 반대편 약 6.4m 간격)
    const stageRadius = 3.2;
    myFishes.forEach((inst, idx) => {
      const slot = computeFishStageSlot(stageCenter, idx, myFishes.length, stageRadius, space);
      inst.wpX = slot.x;
      inst.wpZ = slot.z;
      inst.observeAnchorX = slot.x;
      inst.observeAnchorY = slot.y;
      inst.observeAnchorZ = slot.z;
    });

    bubbleToy = {
      mesh: root,
      stageCenter: { x: stageCenter.x, y: stageCenter.y, z: stageCenter.z },
      stageRadius,
      x: stageCenter.x,
      y: stageCenter.y,
      z: stageCenter.z,
      space,
      remain: BUBBLE_TOY_DURATION,
      elapsed: 0,
      cameraFocusRemain: 2.5,
      jellyTimer: 0.4,
      activeHitterIdx: 0,
      arcFlight: null, // { fromX, fromY, fromZ, toX, toY, toZ, elapsed, duration, arcHeight, nextHitterIdx }
      passCount: 0
    };

    try {
      if (app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playBubbleRing === 'function') app.sound.playBubbleRing(app.playerPos);
        else if (typeof app.sound.playPop === 'function') app.sound.playPop();
      }
      if (typeof app.showToast === 'function') {
        app.showToast(
          '',
          T('왕비눗방울 공을 불어주었어요! 물고기들이 넓게 대형을 이뤄 공을 주고받으며 놀아요', 'Blew a Giant Bubble Ball! Your fish spread out in a wide circle to pass it back and forth'),
          '',
          4200
        );
      }
    } catch (e) {}

    syncToolbarActiveStates();
    return bubbleToy;
  }

  function updateBubbleToyPass(dt) {
    if (!bubbleToy || !app) return;
    if (app.activeSpace !== 'my_sanctuary' || app.visitingNeighborSanctuary || bubbleToy.space !== app.activeSpace) {
      clearBubbleToy();
      return;
    }

    bubbleToy.remain -= dt;
    bubbleToy.elapsed += dt;
    if (bubbleToy.remain <= 0) {
      if (app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function' && bubbleToy.mesh) {
        app.creaturesMgr.spawnHeartBubbles(bubbleToy.mesh.position, 6, true);
      }
      clearBubbleToy();
      return;
    }

    const sc = bubbleToy.stageCenter;
    const myFishes = getActiveSpaceMyFishInstances();

    // 1. 첫 2.5초 동안 카메라 시선 중심을 플레이어와 비눗방울 스테이지 중심(75% 지점)으로 부드럽게 포커싱
    if (bubbleToy.cameraFocusRemain > 0 && !userRotatedCameraDuringBubble) {
      bubbleToy.cameraFocusRemain = Math.max(0, bubbleToy.cameraFocusRemain - dt);
      if (app.controls && app.controls.target && app.playerPos) {
        const focusX = app.playerPos.x * 0.25 + sc.x * 0.75;
        const focusY = (app.playerPos.y || -1.0) * 0.35 + sc.y * 0.65;
        const focusZ = app.playerPos.z * 0.25 + sc.z * 0.75;
        const camLerp = Math.min(1, dt * 3.8);
        app.controls.target.x += (focusX - app.controls.target.x) * camLerp;
        app.controls.target.y += (focusY - app.controls.target.y) * camLerp;
        app.controls.target.z += (focusZ - app.controls.target.z) * camLerp;

        // 카메라를 스테이지 전체가 사선 위에서 시원하게 내려다보이도록 살짝 뒤·위로 보정
        if (app.camera && app.camera.position) {
          const camDx = app.camera.position.x - focusX;
          const camDz = app.camera.position.z - focusZ;
          const camDistXZ = Math.hypot(camDx, camDz) || 1;
          const desiredDistXZ = 8.4;
          if (camDistXZ < desiredDistXZ) {
            const targetCamX = focusX + (camDx / camDistXZ) * desiredDistXZ;
            const targetCamZ = focusZ + (camDz / camDistXZ) * desiredDistXZ;
            const targetCamY = Math.max(app.camera.position.y, focusY + 3.4);
            app.camera.position.x += (targetCamX - app.camera.position.x) * Math.min(1, dt * 2.6);
            app.camera.position.y += (targetCamY - app.camera.position.y) * Math.min(1, dt * 2.6);
            app.camera.position.z += (targetCamZ - app.camera.position.z) * Math.min(1, dt * 2.6);
          }
        }
      }
    }

    // 2. 공의 아치형 포물선 비행(arcFlight) 업데이트
    if (bubbleToy.arcFlight) {
      const af = bubbleToy.arcFlight;
      af.elapsed += dt;
      const u = Math.min(1, af.elapsed / Math.max(0.1, af.duration));
      // 부드러운 수평 보간 + 시원한 아치형 포물선(arcHeight 1.15m)
      bubbleToy.x = af.fromX + (af.toX - af.fromX) * u;
      bubbleToy.z = af.fromZ + (af.toZ - af.fromZ) * u;
      bubbleToy.y = af.fromY + (af.toY - af.fromY) * u + Math.sin(u * Math.PI) * af.arcHeight;

      if (u >= 1) {
        bubbleToy.activeHitterIdx = af.nextHitterIdx;
        bubbleToy.arcFlight = null;
      }
    } else {
      // 대기 중일 때는 수중 부력으로 살랑살랑 부유
      bubbleToy.y += Math.sin(elapsedAcc * 2.6) * 0.005;
    }

    if (bubbleToy.mesh) {
      bubbleToy.mesh.position.set(bubbleToy.x, bubbleToy.y, bubbleToy.z);
      bubbleToy.mesh.rotation.y += dt * 1.4;
      bubbleToy.mesh.rotation.z += dt * 0.9;
      if (bubbleToy.jellyTimer > 0) {
        bubbleToy.jellyTimer = Math.max(0, bubbleToy.jellyTimer - dt);
        const w = Math.sin(bubbleToy.jellyTimer * 28) * 0.18;
        bubbleToy.mesh.scale.set(1 + w, 1 - w * 0.8, 1 + w);
      } else {
        bubbleToy.mesh.scale.setScalar(1);
      }
    }

    if (!myFishes.length) return;
    const count = myFishes.length;
    const activeIdx = bubbleToy.activeHitterIdx % count;

    // 3. 각 물고기 이동: 대기 중인 물고기는 바깥쪽 원형 대형 슬롯(반경 3.4m)에서 공을 바라보고,
    //    차례가 된 1마리(hitter)만 공을 향해 돌진하여 코끝으로 톡 친 뒤 즉시 자기 슬롯으로 복귀!
    myFishes.forEach((inst, idx) => {
      const slot = computeFishStageSlot(sc, idx, count, bubbleToy.stageRadius, bubbleToy.space);
      const isHitterNow = (idx === activeIdx && !bubbleToy.arcFlight);

      if (isHitterNow) {
        const dx = bubbleToy.x - inst.root.position.x;
        const dy = bubbleToy.y - inst.root.position.y;
        const dz = bubbleToy.z - inst.root.position.z;
        const dist = Math.hypot(dx, dy, dz);

        if (dist <= BUBBLE_TOY_RADIUS + 0.36) {
          // 코끝으로 톡! 헤딩 — 반대편/다음 순번 물고기 앞쪽(반경 2.0m 지점)으로 1.05초 아치형 포물선 패스 발사
          const nextIdx = (idx + 1) % count;
          const nextFishTarget = count > 1
            ? computeFishStageSlot(sc, nextIdx, count, 2.05, bubbleToy.space)
            : computeFishStageSlot(sc, 0, 1, 2.05, bubbleToy.space);

          // 1마리뿐일 때는 스테이지 반대편으로 톡톡 드리블
          let toX = nextFishTarget.x;
          let toY = nextFishTarget.y;
          let toZ = nextFishTarget.z;
          if (count === 1) {
            const bounceAng = (bubbleToy.passCount + 1) * 2.2;
            const bTarget = clampSafePosForSpace(
              sc.x + Math.cos(bounceAng) * 2.2,
              sc.y,
              sc.z + Math.sin(bounceAng) * 2.2,
              bubbleToy.space
            );
            toX = bTarget.x;
            toY = bTarget.y;
            toZ = bTarget.z;
          }

          bubbleToy.arcFlight = {
            fromX: bubbleToy.x,
            fromY: bubbleToy.y,
            fromZ: bubbleToy.z,
            toX,
            toY,
            toZ,
            elapsed: 0,
            duration: 1.05,
            arcHeight: 1.18,
            nextHitterIdx: nextIdx
          };
          bubbleToy.jellyTimer = 0.45;
          bubbleToy.passCount += 1;

          inst.excitedTimer = 1.6;
          if (bubbleToy.passCount % 2 === 1) {
            inst.happySpinTimer = 0.85;
          }
          if (app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
            app.creaturesMgr.spawnHeartBubbles(bubbleToy.mesh.position, 4, true);
          }
          try {
            if (app.sound) {
              app.sound.ensureReady();
              if (typeof app.sound.playSoftBubble === 'function') app.sound.playSoftBubble(0.22);
              else if (typeof app.sound.playPop === 'function') app.sound.playPop();
            }
          } catch (e) {}

          if (bubbleToy.passCount === 1 && typeof app.showCustomFishSpeechBubble === 'function') {
            app.showCustomFishSpeechBubble(
              inst,
              T('톡! 비눗방울 공이다! 받아라~', 'Boop! Bubble ball pass~'),
              3.2
            );
          }
        } else if (dist > 0.01) {
          // 공을 칠 차례인 1마리만 공을 향해 경쾌하게 돌진
          const chaseSpeed = 3.25;
          const step = Math.min(dist, chaseSpeed * dt);
          inst.root.position.x += (dx / dist) * step;
          inst.root.position.y += (dy / dist) * step;
          inst.root.position.z += (dz / dist) * step;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - inst.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          inst.root.rotation.y += diff * Math.min(1, dt * 8.5);
        }
      } else {
        // 대기 중이거나 방금 공을 친 물고기는 즉시 바깥쪽 원형 대형 슬롯(반경 3.4m)으로 물러나 공을 바라봄
        const swayX = slot.x + Math.cos(elapsedAcc * 1.3 + idx * 1.7) * 0.22;
        const swayZ = slot.z + Math.sin(elapsedAcc * 1.3 + idx * 1.7) * 0.22;
        const swayY = slot.y + Math.sin(elapsedAcc * 2.0 + idx) * 0.07;

        const lerp = Math.min(1, dt * 3.2);
        inst.root.position.x += (swayX - inst.root.position.x) * lerp;
        inst.root.position.y += (swayY - inst.root.position.y) * lerp;
        inst.root.position.z += (swayZ - inst.root.position.z) * lerp;

        const faceBallYaw = Math.atan2(bubbleToy.x - inst.root.position.x, bubbleToy.z - inst.root.position.z);
        let diff = faceBallYaw - inst.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        inst.root.rotation.y += diff * Math.min(1, dt * 5.4);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 메인 해변 4대 수중 명소 & 내 해변 오르골 '기억의 빛깔' 감지 및 3D 오라
  // ---------------------------------------------------------------------------
  function detectCurrentMemoryZone() {
    if (!app || !app.playerPos || !app.world) return null;

    if (app.activeSpace === 'my_sanctuary' && !app.visitingNeighborSanctuary) {
      if (typeof app._getNearestMusicBoxState === 'function') {
        const mb = app._getNearestMusicBoxState();
        if (mb && mb.dist <= 11.5) return 'music_lullaby';
      }
      return null;
    }

    if (app.activeSpace !== 'public' || app.waterState === 'land') return null;
    const outingFish = typeof app._getPublicOutingCustomFish === 'function'
      ? app._getPublicOutingCustomFish()
      : (app._publicOutingFishInstance && app._publicOutingFishInstance.fishRef);
    if (!outingFish || outingFish.habitat !== 'public') return null;

    const px = app.playerPos.x;
    const pz = app.playerPos.z;
    const ubs = app.world.underwaterBubbleSpring;
    if (ubs && Math.hypot(px - ubs.x, pz - ubs.z) < 7.5) {
      return 'bubble_spring';
    }
    const ice = app.world.iceberg;
    if (ice && Math.hypot(px - ice.x, pz - ice.z) < 11.0 && app.waterState === 'underwater') {
      return 'north_ice';
    }
    const groundY = typeof app.world.getGroundHeight === 'function'
      ? app.world.getGroundHeight(px, pz, 'public')
      : -10.0;
    const depthM = Math.abs(app.playerPos.y) * 1.4;
    if (groundY <= -22.0 || depthM >= 22.0) {
      return 'deep_trench';
    }
    if (groundY <= -6.0 && groundY > -15.0) {
      return 'coral_garden';
    }
    return null;
  }

  function spawnMemoryLightPillar(pos, colorHex) {
    if (!app || !app.scene || !window.THREE || !pos) return;
    const THREE = window.THREE;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.72, 3.6, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex || 0x7dd3fc,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    pillar.position.set(pos.x, pos.y + 0.9, pos.z);
    app.scene.add(pillar);
    lightPillars.push({ mesh: pillar, age: 0, maxAge: 2.2 });
  }

  function updateLightPillars(dt) {
    if (!lightPillars.length || !app || !app.scene) return;
    for (let i = lightPillars.length - 1; i >= 0; i--) {
      const lp = lightPillars[i];
      lp.age += dt;
      if (lp.age >= lp.maxAge) {
        app.scene.remove(lp.mesh);
        lightPillars.splice(i, 1);
        continue;
      }
      const p = lp.age / lp.maxAge;
      lp.mesh.rotation.y += dt * 3.2;
      lp.mesh.scale.set(1 + p * 0.5, 1 + p * 0.35, 1 + p * 0.5);
      if (lp.mesh.material) {
        lp.mesh.material.opacity = Math.max(0, (1 - p) * 0.55);
      }
    }
  }

  function buildMemoryAura3D(THREE, zoneKey) {
    const trait = MEMORY_TRAITS[zoneKey];
    if (!THREE || !trait) return null;
    const grp = new THREE.Group();
    grp.name = 'fishMemoryTraitAura';
    grp.userData = { memoryZoneKey: zoneKey };

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.018, 10, 28),
      new THREE.MeshBasicMaterial({
        color: trait.colorHex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false
      })
    );
    ring.rotation.x = Math.PI / 2;
    grp.add(ring);

    const orbs = [];
    for (let i = 0; i < 4; i++) {
      const geo = zoneKey === 'north_ice'
        ? new THREE.OctahedronGeometry(0.055, 0)
        : new THREE.SphereGeometry(0.05, 10, 8);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? trait.colorHex : trait.subHex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      );
      const ang = (i / 4) * Math.PI * 2;
      m.position.set(Math.cos(ang) * 0.44, (i % 2 === 0 ? 0.08 : -0.06), Math.sin(ang) * 0.44);
      grp.add(m);
      orbs.push(m);
    }
    grp.userData.orbs = orbs;
    return grp;
  }

  function syncFishMemoryAuras3D(dt) {
    if (!window.THREE) return;
    const THREE = window.THREE;
    const instances = getActiveSpaceMyFishInstances();
    for (const inst of instances) {
      if (!inst || !inst.root || !inst.fishRef) continue;
      const entry = getFishMemoryEntry(inst.fishRef);
      const activeKey = entry.active;
      let existing = inst.root.getObjectByName('fishMemoryTraitAura');

      if (!activeKey || !MEMORY_TRAITS[activeKey]) {
        if (existing) inst.root.remove(existing);
        continue;
      }
      if (!existing || (existing.userData && existing.userData.memoryZoneKey !== activeKey)) {
        if (existing) inst.root.remove(existing);
        existing = buildMemoryAura3D(THREE, activeKey);
        if (existing) inst.root.add(existing);
      }
      if (existing) {
        existing.rotation.y += dt * 1.65;
        existing.position.y = Math.sin(elapsedAcc * 2.2) * 0.04;
      }
    }
  }

  function triggerMemoryImprint(fish, inst, zoneKey) {
    const trait = MEMORY_TRAITS[zoneKey];
    if (!fish || !trait) return false;
    unlockFishMemory(fish, zoneKey);

    if (inst && inst.root) {
      inst.happySpinTimer = 1.65;
      inst.excitedTimer = 2.5;
      spawnMemoryLightPillar(inst.root.position, trait.colorHex);
      if (app && app.creaturesMgr && typeof app.creaturesMgr.spawnHeartBubbles === 'function') {
        app.creaturesMgr.spawnHeartBubbles(inst.root.position, 12, true);
      }
      if (app && typeof app.showCustomFishSpeechBubble === 'function') {
        app.showCustomFishSpeechBubble(
          inst,
          T('우와! 이 바다의 빛깔이 내 지느러미에 스며들었어요!', 'Whoa! The colors of this sea soaked into my fins!'),
          5.0
        );
      }
    }

    try {
      if (app && app.sound) {
        app.sound.ensureReady();
        if (typeof app.sound.playTreasureChime === 'function') app.sound.playTreasureChime(app.playerPos);
      }
      if (app && typeof app.showToast === 'function') {
        const fishName = fish.name || T('내 물고기', 'My Fish', '私のお魚');
        const traitTitle = isEn() ? trait.titleEn : (isJa() ? (trait.titleJa || trait.titleKo) : trait.titleKo);
        const traitDesc = isEn() ? trait.descEn : (isJa() ? (trait.descJa || trait.descKo) : trait.descKo);
        app.showToast(
          '',
          T(
            `${fishName}에게 「${traitTitle}」이 영구 각인되었어요!`,
            `「${traitTitle}」 is permanently imprinted on ${fishName}!`,
            `${fishName}に「${traitTitle}」が永久に刻まれました！`
          ),
          traitDesc,
          5200
        );
      }
    } catch (e) {}

    renderObservePanelEnhancements();
    return true;
  }

  function updateMemoryZoneDwell(dt) {
    if (!app) return;
    const zoneKey = detectCurrentMemoryZone();
    if (!zoneKey || !MEMORY_TRAITS[zoneKey]) return;

    const trait = MEMORY_TRAITS[zoneKey];
    let targetFish = null;
    let targetInst = null;

    if (zoneKey === 'music_lullaby') {
      const sanctInsts = getActiveSanctuaryFishInstances();
      targetInst = (app.myCustomFishes && app.myCustomFishes[app.selectedMyFishIndex]
        ? sanctInsts.find(it => it.fishRef === app.myCustomFishes[app.selectedMyFishIndex])
        : null) || pickSanctuaryLeaderInstance(sanctInsts);
      targetFish = targetInst ? targetInst.fishRef : ((app.myCustomFishes || []).find(f => f && f.stage !== 'egg'));
    } else {
      targetInst = app._publicOutingFishInstance;
      targetFish = (targetInst && targetInst.fishRef) || (typeof app._getPublicOutingCustomFish === 'function' ? app._getPublicOutingCustomFish() : null);
    }

    if (!targetFish || targetFish.stage === 'egg') return;
    const entry = getFishMemoryEntry(targetFish);
    if (entry.unlocked.includes(zoneKey)) return;

    zoneDwellSec[zoneKey] = (Number(zoneDwellSec[zoneKey]) || 0) + dt;
    if (zoneDwellSec[zoneKey] >= trait.needSec) {
      zoneDwellSec[zoneKey] = 0;
      triggerMemoryImprint(targetFish, targetInst, zoneKey);
    }
  }

  // ---------------------------------------------------------------------------
  // [과제 1~2] UI 연결: '조개 피리' 및 중간 줄(#ms-fb-toolbar) 완전 삭제 + [비눗방울] 버튼을 기존 2줄 구조로 통합
  // ---------------------------------------------------------------------------
  function syncToolbarActiveStates() {
    const bubbleBtn = document.getElementById('ms-fb-tool-bubble');
    if (bubbleBtn) {
      bubbleBtn.classList.toggle('active', Boolean(bubbleToy && bubbleToy.remain > 0));
    }
  }

  function renderObservePanelEnhancements() {
    if (!app) return;
    injectStyles();

    // 조개 피리 버튼, 중간 툴바(#ms-fb-toolbar), 바다 기억 키워드 줄(#ms-fb-memory-row, #ms-fb-persona-row)이 남아 있다면 즉시 제거
    ['ms-fb-dock-whistle-btn', 'ms-fb-memory-row', 'ms-fb-persona-row', 'ms-fb-toolbar', 'ms-fb-tool-whistle'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });

    const manageView = document.getElementById('my-fish-manage-view');
    if (!manageView) return;

    // 성체 배지(#my-fish-stage-badge) 상시 숨김 보장
    const stageBadge = document.getElementById('my-fish-stage-badge');
    if (stageBadge) {
      stageBadge.classList.add('hidden');
      stageBadge.style.display = 'none';
    }

    const list = Array.isArray(app.myCustomFishes) ? app.myCustomFishes : [];
    const fish = list[app.selectedMyFishIndex] || list[0];
    const growthPanel = document.getElementById('my-fish-growth-care-panel');
    if (!fish || fish.stage === 'egg' || (fish.stage === 'baby' && fish.justHatchedOnCradle)) {
      const oldBubbleBtn = document.getElementById('ms-fb-tool-bubble');
      if (oldBubbleBtn) {
        oldBubbleBtn.classList.add('hidden');
        oldBubbleBtn.style.display = 'none';
      }
      if (growthPanel) growthPanel.classList.remove('has-bubble-col');
      return;
    }

    // 1. 버튼 글자 잘림 방지: 쿨타임/수영 남은 초가 아닐 때는 서브 텍스트를 비우고 숨김
    const petSub = document.getElementById('my-fish-pet-sub');
    if (petSub) {
      const pTxt = (petSub.textContent || '').trim();
      if (!pTxt || /^\+\d+%$/.test(pTxt) || pTxt === '온기 나누기' || pTxt === 'Gentle Pat' || pTxt === 'ぬくもり分け') {
        petSub.textContent = '';
        petSub.style.display = 'none';
      } else {
        petSub.style.display = '';
      }
    }
    const swimSub = document.getElementById('my-fish-swim-sub');
    if (swimSub) {
      const sTxt = (swimSub.textContent || '').trim();
      if (!sTxt || /^\+\d+%$/.test(sTxt) || sTxt === '물결 산책' || sTxt === 'Wave Walk' || sTxt === '波のお散歩') {
        swimSub.textContent = '';
        swimSub.style.display = 'none';
      } else {
        swimSub.style.display = '';
      }
    }

    // 2. [비눗방울] 버튼(#ms-fb-tool-bubble)을 내 프라이빗 해변 전용으로 기존 2줄 구조에 단계별 통합
    let bubbleBtn = document.getElementById('ms-fb-tool-bubble');
    if (!bubbleBtn) {
      bubbleBtn = document.createElement('button');
      bubbleBtn.type = 'button';
      bubbleBtn.id = 'ms-fb-tool-bubble';
      bubbleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (app && typeof app.closeMyFishLiveHUD === 'function') {
          try { app.closeMyFishLiveHUD(false); } catch (err) {}
        }
        spawnBubbleToy();
      });
    }
    bubbleBtn.textContent = T('비눗방울', 'Bubbles');

    const isMyPrivateBeach = Boolean(app.activeSpace === 'my_sanctuary' && !app.visitingNeighborSanctuary);
    const canUseBubbleHere = Boolean(isMyPrivateBeach && fish.habitat !== 'public');
    const isJustHatched = Boolean(fish.stage === 'baby' && fish.justHatchedOnCradle);
    const readyYouth = fish.stage === 'baby' && !isJustHatched && (Number(fish.growth) || 0) >= 100;
    const readyAdult = fish.stage === 'youth' && (Number(fish.growth) || 0) >= 100;
    const isReadyToEvolve = Boolean(readyYouth || readyAdult);

    const openCustomBtn = document.getElementById('my-fish-open-custom-btn');
    const publicModeBtn = document.getElementById('my-fish-public-mode-btn');
    const outingBtn = document.getElementById('my-fish-outing-btn');
    const guestSaveBtn = document.getElementById('my-fish-guest-save-btn');
    const releaseBtn = document.getElementById('my-fish-release-btn');
    const btnGroup = (outingBtn && outingBtn.parentElement) ||
      (typeof document.querySelector === 'function' ? document.querySelector('#my-fish-adult-panel .sanct-adult-btn-group') : null);

    if (!canUseBubbleHere) {
      // 메인 해변이거나 외출 중인 물고기일 때는 [비눗방울] 버튼을 완전히 숨기고 성체 1번째 줄을 빈칸 없는 3열로 유지
      bubbleBtn.classList.add('hidden');
      bubbleBtn.style.display = 'none';
      if (growthPanel) growthPanel.classList.remove('has-bubble-col');
    } else if (fish.stage === 'adult') {
      // 내 프라이빗 해변 성체: 1번째 줄(#my-fish-growth-care-panel)의 [꾸미기] 바로 앞에 배치 -> 4열 1줄
      bubbleBtn.className = 'obs-action-btn swim title-font';
      bubbleBtn.style.display = '';
      if (growthPanel) {
        growthPanel.classList.add('has-bubble-col');
        if (openCustomBtn && openCustomBtn.parentNode === growthPanel) {
          growthPanel.insertBefore(bubbleBtn, openCustomBtn);
        } else if (bubbleBtn.parentNode !== growthPanel) {
          growthPanel.appendChild(bubbleBtn);
        }
      }
    } else {
      // 내 프라이빗 해변 치어·청년: 진화 대기(100%) 중이면 숨기고, 평상시에는 2번째 줄(.sanct-adult-btn-group) 맨 앞 배치
      if (growthPanel) growthPanel.classList.remove('has-bubble-col');
      if (isReadyToEvolve) {
        bubbleBtn.className = 'sanct-adult-mini-btn outing title-font hidden';
        bubbleBtn.style.display = 'none';
      } else {
        bubbleBtn.className = 'sanct-adult-mini-btn outing title-font';
        bubbleBtn.style.display = '';
        if (btnGroup) {
          if (outingBtn && outingBtn.parentNode === btnGroup) {
            btnGroup.insertBefore(bubbleBtn, outingBtn);
          } else if (bubbleBtn.parentNode !== btnGroup) {
            btnGroup.insertBefore(bubbleBtn, btnGroup.firstChild || null);
          }
        }
      }
    }

    // 2번째 줄(.sanct-adult-btn-group)의 실제 노출 버튼 개수에 맞춰 cols-1 / cols-2 / cols-3 및 gridTemplateColumns 동기화
    if (btnGroup) {
      const candidateBtns = [
        (bubbleBtn && bubbleBtn.parentNode === btnGroup) ? bubbleBtn : null,
        publicModeBtn,
        outingBtn,
        guestSaveBtn,
        releaseBtn
      ];
      const visibleBtns = candidateBtns.filter(
        b => b && !b.classList.contains('hidden') && (!b.style || b.style.display !== 'none')
      );
      btnGroup.classList.toggle('cols-1', visibleBtns.length === 1);
      btnGroup.classList.toggle('cols-2', visibleBtns.length === 2);
      btnGroup.classList.toggle('cols-3', visibleBtns.length >= 3);
      if (visibleBtns.length <= 1) {
        if (outingBtn) outingBtn.style.gridColumn = '1 / -1';
        if (btnGroup.style) btnGroup.style.gridTemplateColumns = '';
      } else {
        if (outingBtn) outingBtn.style.gridColumn = '';
        if (btnGroup.style) {
          btnGroup.style.gridTemplateColumns = visibleBtns.length >= 3
            ? 'repeat(3, minmax(0, 1fr))'
            : 'repeat(2, minmax(0, 1fr))';
        }
      }
    }

    syncToolbarActiveStates();
  }

  // ---------------------------------------------------------------------------
  // 캔버스 탭(클릭) 시 물속 위치로 먹이 알갱이 뿌리기 및 카메라 드래그 감지
  // ---------------------------------------------------------------------------
  function bindCanvasTouchFeeding() {
    if (!app || !app.renderer || !app.renderer.domElement || !window.THREE) return;
    const dom = app.renderer.domElement;
    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let isPointerDown = false;

    dom.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      downAt = Date.now();
      isPointerDown = true;
    }, true);

    dom.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      if (bubbleToy && bubbleToy.cameraFocusRemain > 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > 16) {
        userRotatedCameraDuringBubble = true;
      }
    }, true);

    dom.addEventListener('pointerup', (e) => {
      isPointerDown = false;
      if (!touchFeedMode || !app || !app.camera) return;
      if (Date.now() - downAt > 500 || Math.hypot(e.clientX - downX, e.clientY - downY) > 14) return;
      if (app.activeSpace !== 'my_sanctuary' && app.activeSpace !== 'public') return;

      const THREE = window.THREE;
      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, app.camera);

      const planeY = (app.waterState === 'underwater' && app.playerPos)
        ? Math.min(-0.55, app.playerPos.y + 0.25)
        : -0.65;
      const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
      const hitPt = new THREE.Vector3();
      const hit = raycaster.ray.intersectPlane(waterPlane, hitPt);
      if (hit) {
        spawnFoodPelletAt(hitPt.x, planeY, hitPt.z);
      } else if (app.playerPos) {
        const pYaw = app.playerRotY || 0;
        spawnFoodPelletAt(
          app.playerPos.x + Math.sin(pYaw) * 2.2,
          planeY,
          app.playerPos.z + Math.cos(pYaw) * 2.2
        );
      }
    }, true);
  }

  // ---------------------------------------------------------------------------
  // 메인 업데이트 & 공개 인터페이스
  // ---------------------------------------------------------------------------
  function update(dt) {
    if (!initialized || !app) return;
    const safeDt = Math.min(0.1, Math.max(0.001, Number(dt) || 0.016));
    elapsedAcc += safeDt;

    if (app.isFishCustomizingOpen) {
      nuzzleState = null;
      syncFishMemoryAuras3D(safeDt);
      updateLightPillars(safeDt);
      return;
    }

    updateFoodPelletsAndSwarm(safeDt);
    updateBubbleToyPass(safeDt);
    updateNuzzleAndFlocking(safeDt);
    applyPlayerAndFishSeparation(safeDt);
    updateMemoryZoneDwell(safeDt);
    syncFishMemoryAuras3D(safeDt);
    updateLightPillars(safeDt);
  }

  window.Game.FishBond = {
    MEMORY_TRAITS,
    init(boundApp) {
      if (initialized) return;
      initialized = true;
      app = boundApp;
      state = loadState();

      injectStyles();
      bindCanvasTouchFeeding();
      renderObservePanelEnhancements();
    },
    update(dt) {
      update(dt);
    },
    onRenderMyFishModal() {
      renderObservePanelEnhancements();
    },
    isControllingFish(_inst) {
      if (!initialized || !app || app.isFishCustomizingOpen) return false;
      if (bubbleToy && bubbleToy.remain > 0 && bubbleToy.space === app.activeSpace) return true;
      if (foodPellets.some(p => !p.eaten && p.space === app.activeSpace)) return true;
      return false;
    },
    spawnBubbleToy() {
      return spawnBubbleToy();
    },
    setTouchFeedMode(on) {
      setTouchFeedMode(on);
    },
    debugSpawnBubbleToy() {
      return spawnBubbleToy();
    },
    debugUnlockMemory(zoneKey) {
      const key = (zoneKey && MEMORY_TRAITS[zoneKey]) ? zoneKey : 'coral_garden';
      const list = (app && Array.isArray(app.myCustomFishes)) ? app.myCustomFishes : [];
      const fish = list[app ? app.selectedMyFishIndex : 0] || list.find(f => f && f.stage !== 'egg') || list[0];
      if (!fish) return null;
      const insts = getActiveSpaceMyFishInstances();
      const inst = insts.find(it => it.fishRef === fish) || insts[0] || null;
      triggerMemoryImprint(fish, inst, key);
      return { fishId: fish.id, zoneKey: key, memories: fish.memories, activeMemory: fish.activeMemory };
    }
  };
})();
