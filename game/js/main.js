'use strict';
/* ============================================================
   SofiaNights · bootstrap
   ============================================================ */
(function () {
  const fill = document.getElementById('load-fill');
  const text = document.getElementById('load-text');
  const loading = document.getElementById('loading');
  let loadP = 0;
  const setLoad = p => {
    loadP = Math.max(loadP, p);
    if (fill) fill.style.width = Math.round(loadP * 100) + '%';
    if (text) {
      const msgs = ['Waking up the city…', 'Painting the yellow paving…', 'Baking the first banitsa…', 'Warming the mineral springs…', 'Lighting the golden domes…'];
      text.textContent = msgs[Math.min(msgs.length - 1, Math.floor(loadP * msgs.length))];
    }
  };

  async function boot() {
    try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1800))]); } catch (e) { }
    setLoad(.08);

    const game = new Game();
    setLoad(.18);

    let offline = false;
    try { offline = game.load(); } catch (e) { console.warn(e); }
    setLoad(.28);

    const canvas = document.getElementById('game');
    const renderer = new Renderer(canvas, game);
    renderer.z = clamp(renderer.w / 440, .8, 1.05);
    setLoad(.36);

    try {
      await preloadSprites(p => setLoad(.36 + p * .58));
    } catch (e) {
      console.warn('preload', e);
    }
    setLoad(.96);

    UI.init(game, renderer);
    if (typeof offline === 'number' && offline > 90) {
      setTimeout(() => {
        UI.modal({
          title: T('welcome_back'),
          sub: T('offline_earnings') + ': ' + fmtTime(offline),
          body: LANG === 'bg'
            ? 'Домовете ти са събрали данъци, докато те нямаше. Градът те чакаше.'
            : 'Your homes collected taxes while you were away. The city waited for you.',
          actions: [{ label: T('ok'), cls: 'primary' }]
        });
      }, 900);
    }

    setLoad(1);
    if (loading) {
      loading.classList.add('out');
      setTimeout(() => loading.remove(), 700);
    }

    // audio needs a gesture
    const unlockAudio = () => {
      SFX.resume();
      SFX.startAmbient();
      SFX.setEnabled(game.soundOn);
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('pointerdown', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);

    // main loop
    let last = performance.now(), hud = 0;
    function frame(now) {
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        game.tick(dt);
        renderer.update(dt);
        renderer.draw();
        if (now - hud > 260) { hud = now; UI.refreshHUD(); }
      } catch (e) {
        console.error(e);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    window.__sn = { game, renderer, UI, SFX };

    // android back button bridge
    window.SofiaNights = {
      handleBack() {
        const backs = document.querySelectorAll('.modal-back');
        if (backs.length) { backs[backs.length - 1].remove(); UI.modals = Math.max(0, UI.modals - 1); return true; }
        if (UI.buildType) { UI.cancelBuild(); return true; }
        if (UI.sheetB) { UI.closeSheet(); return true; }
        return false;
      },
      save() { game.save(); },
      version: '1.0.0'
    };

    window.addEventListener('pagehide', () => game.save());
    window.addEventListener('beforeunload', () => game.save());
    document.addEventListener('resize', () => { renderer.resize(); });
  }

  window.addEventListener('error', e => {
    console.error('SofiaNights error', e.message);
  });

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(boot, 30);
  } else {
    document.addEventListener('DOMContentLoaded', boot);
  }
})();
