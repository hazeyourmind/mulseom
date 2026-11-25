// [v483] 물섬 라이브 3D 바다 타이틀 게이트 + 원탭 오디오 개방 & 1.15초 시네마틱 카메라 하강 모듈
(function () {
  window.Game = window.Game || {};

  const GLIDE_DURATION_SEC = 1.15;
  const DRONE_ORBIT_SPEED = 0.072; // rad/sec (아주 느리고 우아한 드론 선회)

  let boundApp = null;
  let phase = 'idle'; // 'idle' | 'waiting_loader' | 'title' | 'gliding' | 'done'
  let glideElapsed = 0;
  let hudRevealed = false;
  let pendingCallbacks = [];
  let savedView = null;
  let droneState = null;
  let glideStart = null;
  let keyHandlerBound = false;

  function getLang() {
    if (window.Game && typeof window.Game.getLang === 'function') {
      const l = window.Game.getLang();
      if (l === 'en' || l === 'ja') return l;
      return 'ko';
    }
    if (window.__mulseomLang === 'en' || window.__mulseomLang === 'ja') return window.__mulseomLang;
    return 'ko';
  }

  function getInviteOwnerName() {
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const raw = sp.get('beach') || sessionStorage.getItem('mulseom_pending_beach_invite') || '';
      return String(raw).replace(/[<>"'`&]/g, '').trim().slice(0, 20);
    } catch (e) {
      return '';
    }
  }

  function shouldSkipTitleGate(app) {
    if (!app || app.isWardrobeOpen || app._skipCinematicIntroOnBoot) return true;
    try {
      const sp = new URLSearchParams(window.location.search || '');
      if (sp.has('fortune') || sp.has('pair') || sp.has('upa') || sp.has('shell') || sp.has('letter')) return true;
    } catch (e) {}
    return false;
  }

  function captureBaseView(app) {
    if (!app || !app.controls) return null;
    const c = app.controls;
    return {
      theta: Number.isFinite(c.targetTheta) ? c.targetTheta : (c.theta || 0),
      phi: Number.isFinite(c.targetPhi) ? c.targetPhi : (c.phi || 1.32),
      distance: Number.isFinite(c.targetDistance) ? c.targetDistance : (c.distance || 9.0),
      tx: c.target ? c.target.x : 0,
      ty: c.target ? c.target.y : 1.1,
      tz: c.target ? c.target.z : 0
    };
  }

  function applyDroneCamera(app) {
    if (!app || !app.controls || !savedView) return;
    const maxD = app.controls.maxDistance || 46.0;
    const droneDist = Math.min(maxD - 2.0, savedView.distance + (app.activeSpace === 'my_sanctuary' ? 7.6 : 10.8));
    const dronePhi = Math.max(1.08, Math.min(1.22, savedView.phi - 0.14));
    droneState = {
      theta: savedView.theta - 0.48,
      phi: dronePhi,
      distance: droneDist,
      tx: savedView.tx,
      ty: savedView.ty + 0.45,
      tz: savedView.tz
    };
    app.controls.target.set(droneState.tx, droneState.ty, droneState.tz);
    app.controls.setOrbitState(droneState.theta, droneState.phi, droneState.distance, true);
  }

  function updateGateCopy() {
    const lang = getLang();
    const isEn = lang === 'en';
    const isJa = lang === 'ja';
    const inviteOwner = getInviteOwnerName();
    const subEl = document.getElementById('cinematic-title-sub');
    const btnEl = document.getElementById('cinematic-enter-btn');
    const hintEl = document.getElementById('cinematic-sound-hint');

    if (inviteOwner) {
      if (subEl) {
        subEl.textContent = isJa
          ? `${inviteOwner}さんのプライベートビーチに到着しました。`
          : (isEn ? `Arrived at ${inviteOwner}'s secret beach.` : `${inviteOwner}님의 비밀 해변에 도착했어요.`);
      }
      if (btnEl) {
        btnEl.textContent = isJa ? '秘密のビーチへ入る' : (isEn ? 'Enter Secret Beach' : '비밀 해변으로 들어가기');
      }
    } else {
      if (subEl) {
        subEl.textContent = isJa
          ? '水の島 — 波音が流れる、わたしだけのちいさな海。'
          : (isEn ? 'A quiet little ocean where gentle waves flow.' : '파도 소리가 흐르는 나만의 작은 바다.');
      }
      if (btnEl) {
        btnEl.textContent = isJa ? '海へ入る' : (isEn ? 'Enter the Ocean' : '바다로 들어가기');
      }
    }
    if (hintEl) {
      hintEl.textContent = isJa
        ? '画面をタップすると穏やかな波音が流れます'
        : (isEn ? 'Tap anywhere to turn on ocean waves' : '화면을 누르면 잔잔한 파도 소리가 켜져요');
    }
  }

  function flushPendingCallbacks() {
    const list = pendingCallbacks.slice();
    pendingCallbacks = [];
    list.forEach(fn => {
      try { if (typeof fn === 'function') fn(); } catch (e) {}
    });
  }

  function showTitleOverlay() {
    if (phase !== 'waiting_loader' && phase !== 'idle') return;
    if (!boundApp) return;
    if (shouldSkipTitleGate(boundApp)) {
      finishImmediately();
      return;
    }

    // 초대 진입 등으로 공간/카메라가 방금 바뀌었을 수 있으므로 현재 기준 시점을 최신으로 재캡처
    savedView = captureBaseView(boundApp);
    applyDroneCamera(boundApp);

    phase = 'title';
    updateGateCopy();
    document.body.classList.add('cinematic-title-mode');

    const gate = document.getElementById('cinematic-title-gate');
    if (gate) {
      gate.classList.remove('hidden', 'leaving');
    }

    if (!keyHandlerBound) {
      keyHandlerBound = true;
      window.addEventListener('keydown', (e) => {
        if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          startGlideIn();
        } else if (phase === 'gliding' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) {
          completeGlide();
        }
      });
    }
  }

  function startGlideIn() {
    if (phase !== 'title' || !boundApp) return;
    phase = 'gliding';
    glideElapsed = 0;
    hudRevealed = false;

    // 1) 사용자 1탭 즉시 오디오 언락 & 파도 소리 개방!
    if (boundApp.sound) {
      if (typeof boundApp.sound.ensureReady === 'function') boundApp.sound.ensureReady();
      if (typeof boundApp.sound.transitionFromLoadingToGame === 'function') {
        boundApp.sound.transitionFromLoadingToGame(boundApp.waterState || 'land', 0);
      }
      if (typeof boundApp.sound.playShoreWaveWelcome === 'function') {
        boundApp.sound.playShoreWaveWelcome();
      }
      if (typeof boundApp.sound.playPop === 'function') {
        boundApp.sound.playPop();
      }
    }
    if (typeof boundApp._syncSoundButton === 'function') {
      boundApp._syncSoundButton();
    }

    // 2) 타이틀 오버레이 부드럽게 안개처럼 증발
    const gate = document.getElementById('cinematic-title-gate');
    if (gate) {
      gate.classList.add('leaving');
      setTimeout(() => {
        gate.classList.add('hidden');
        gate.classList.remove('leaving');
      }, 420);
    }

    // 3) 드론 현재 각도에서 목표 플레이 시점으로 최단 회전각 계산
    const startTheta = droneState ? droneState.theta : (boundApp.controls ? boundApp.controls.theta : 0);
    let diffTheta = (savedView ? savedView.theta : 0) - startTheta;
    while (diffTheta > Math.PI) diffTheta -= Math.PI * 2;
    while (diffTheta < -Math.PI) diffTheta += Math.PI * 2;

    glideStart = {
      theta: startTheta,
      endTheta: startTheta + diffTheta,
      phi: droneState ? droneState.phi : 0.94,
      distance: droneState ? droneState.distance : 18.0,
      tx: droneState ? droneState.tx : 0,
      ty: droneState ? droneState.ty : 2.0,
      tz: droneState ? droneState.tz : 0
    };
  }

  function completeGlide() {
    if (phase === 'done') return;
    phase = 'done';
    document.body.classList.remove('cinematic-title-mode');
    document.body.classList.add('cinematic-hud-reveal');
    setTimeout(() => {
      document.body.classList.remove('cinematic-hud-reveal');
    }, 650);

    const gate = document.getElementById('cinematic-title-gate');
    if (gate) gate.classList.add('hidden');

    if (boundApp && boundApp.controls && savedView) {
      boundApp.controls.target.set(savedView.tx, savedView.ty, savedView.tz);
      boundApp.controls.setOrbitState(savedView.theta, savedView.phi, savedView.distance, true);
    }
    if (boundApp && boundApp.player && !boundApp.isWardrobeOpen && typeof boundApp.player.triggerWave === 'function') {
      boundApp.player.triggerWave(2.0);
    }
    flushPendingCallbacks();
  }

  function finishImmediately() {
    phase = 'done';
    document.body.classList.remove('cinematic-title-mode');
    const gate = document.getElementById('cinematic-title-gate');
    if (gate) gate.classList.add('hidden');
    flushPendingCallbacks();
  }

  window.Game.CinematicIntro = {
    arm(app) {
      boundApp = app;
      if (shouldSkipTitleGate(app)) {
        phase = 'done';
        return;
      }

      const gate = document.getElementById('cinematic-title-gate');
      const enterBtn = document.getElementById('cinematic-enter-btn');
      if (enterBtn && !enterBtn._cinematicBound) {
        enterBtn._cinematicBound = true;
        enterBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          startGlideIn();
        });
      }
      if (gate && !gate._cinematicBound) {
        gate._cinematicBound = true;
        gate.addEventListener('click', () => {
          startGlideIn();
        });
      }

      phase = 'waiting_loader';
      document.body.classList.add('cinematic-title-mode');
      savedView = captureBaseView(app);
      applyDroneCamera(app);

      // 로더가 이미 사라진 상태라면 즉시 타이틀 게이트 오픈
      if (window.__mulseomLoaderDismissed) {
        showTitleOverlay();
      }
    },
    onLoaderDismissed() {
      window.__mulseomLoaderDismissed = true;
      if (phase === 'waiting_loader') {
        showTitleOverlay();
      }
    },
    refreshBaseView(app) {
      const targetApp = app || boundApp;
      if (!targetApp || (phase !== 'waiting_loader' && phase !== 'title')) return;
      savedView = captureBaseView(targetApp);
      if (savedView) applyDroneCamera(targetApp);
    },
    isBlockingHud() {
      return phase === 'waiting_loader' || phase === 'title' || (phase === 'gliding' && !hudRevealed);
    },
    isActive() {
      return phase === 'waiting_loader' || phase === 'title' || phase === 'gliding';
    },
    runAfterEnter(fn) {
      if (typeof fn !== 'function') return;
      if (phase === 'done' || phase === 'idle') {
        fn();
      } else {
        pendingCallbacks.push(fn);
      }
    },
    update(dt) {
      if (!boundApp || !boundApp.controls) return;
      if (phase === 'waiting_loader' || phase === 'title') {
        if (droneState) {
          droneState.theta += DRONE_ORBIT_SPEED * dt;
          boundApp.controls.target.set(droneState.tx, droneState.ty, droneState.tz);
          boundApp.controls.setOrbitState(droneState.theta, droneState.phi, droneState.distance, true);
        }
        return;
      }
      if (phase === 'gliding' && glideStart && savedView) {
        // 하강 도중 유저가 직접 터치 드래그를 시작하면 즉시 제어권 반환
        if (boundApp.controls.pointers && boundApp.controls.pointers.size > 0 && glideElapsed > 0.28) {
          completeGlide();
          return;
        }
        glideElapsed += dt;
        const u = Math.min(1, glideElapsed / GLIDE_DURATION_SEC);
        // 초반 빠르게 훅 내려오다 막판에 실크처럼 부드럽게 안착하는 easeOutQuart
        const ease = 1 - Math.pow(1 - u, 4);

        const curTheta = glideStart.theta + (glideStart.endTheta - glideStart.theta) * ease;
        const curPhi = glideStart.phi + (savedView.phi - glideStart.phi) * ease;
        const curDist = glideStart.distance + (savedView.distance - glideStart.distance) * ease;
        const curTx = glideStart.tx + (savedView.tx - glideStart.tx) * ease;
        const curTy = glideStart.ty + (savedView.ty - glideStart.ty) * ease;
        const curTz = glideStart.tz + (savedView.tz - glideStart.tz) * ease;

        boundApp.controls.target.set(curTx, curTy, curTz);
        boundApp.controls.setOrbitState(curTheta, curPhi, curDist, true);

        // 하강 62% 지점부터 HUD 부드럽게 페이드인 시작
        if (!hudRevealed && u >= 0.62) {
          hudRevealed = true;
          document.body.classList.remove('cinematic-title-mode');
          document.body.classList.add('cinematic-hud-reveal');
        }
        if (u >= 1) {
          completeGlide();
        }
      }
    }
  };
})();
