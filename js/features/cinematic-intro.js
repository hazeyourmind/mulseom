// [v597] 물섬 로딩 완료 즉시 해변 직행 (Pass-through) 모듈
(function () {
  window.Game = window.Game || {};

  let boundApp = null;
  let phase = 'idle'; // 'idle' | 'waiting_loader' | 'done'
  let pendingCallbacks = [];
  let audioGestureArmed = false;

  function ensureGateHidden() {
    try {
      if (document && document.body) {
        document.body.classList.remove('cinematic-title-mode', 'cinematic-hud-reveal');
      }
      const gate = document && document.getElementById ? document.getElementById('cinematic-title-gate') : null;
      if (gate) {
        gate.classList.add('hidden');
        gate.classList.remove('leaving');
        gate.setAttribute('hidden', 'hidden');
        gate.style.setProperty('display', 'none', 'important');
      }
    } catch (e) {}
  }

  function flushPendingCallbacks() {
    const list = pendingCallbacks.slice();
    pendingCallbacks = [];
    list.forEach(fn => {
      try {
        if (typeof fn === 'function') fn();
      } catch (e) {}
    });
  }

  function armAudioUnlockOnFirstGesture() {
    if (audioGestureArmed) return;
    audioGestureArmed = true;

    const triggerGameAudio = () => {
      try {
        if (!boundApp || !boundApp.sound || boundApp.sound.enabled === false) return;
        if (typeof boundApp.sound.ensureReady === 'function') {
          boundApp.sound.ensureReady();
        }
        if (typeof boundApp.sound.transitionFromLoadingToGame === 'function') {
          boundApp.sound.transitionFromLoadingToGame(boundApp.waterState || 'land', 0);
        }
        if (typeof boundApp._syncSoundButton === 'function') {
          boundApp._syncSoundButton();
        }
      } catch (e) {}
    };

    const onFirstGesture = () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      triggerGameAudio();
    };

    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { once: true, passive: true });
  }

  function finishImmediately() {
    if (phase === 'done') {
      ensureGateHidden();
      flushPendingCallbacks();
      return;
    }
    phase = 'done';
    ensureGateHidden();

    if (boundApp && boundApp.sound && boundApp.sound.enabled !== false) {
      try {
        if (typeof boundApp.sound.transitionFromLoadingToGame === 'function') {
          boundApp.sound.transitionFromLoadingToGame(boundApp.waterState || 'land', 0);
        }
      } catch (e) {}
      armAudioUnlockOnFirstGesture();
    }

    flushPendingCallbacks();
  }

  window.Game.CinematicIntro = {
    arm(app) {
      boundApp = app;
      ensureGateHidden();

      if (Boolean(window.__mulseomLoaderDismissed)) {
        finishImmediately();
      } else {
        phase = 'waiting_loader';
      }
    },
    onLoaderDismissed() {
      window.__mulseomLoaderDismissed = true;
      finishImmediately();
    },
    refreshBaseView() {},
    isBlockingHud() {
      return false;
    },
    isActive() {
      return false;
    },
    runAfterEnter(fn) {
      if (typeof fn !== 'function') return;
      if (phase === 'done') {
        try {
          fn();
        } catch (e) {}
      } else {
        pendingCallbacks.push(fn);
      }
    },
    update() {}
  };
})();
