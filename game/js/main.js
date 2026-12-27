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

    // Default to the official feed; offline timetable simulation is an
    // explicit persisted choice and not an invisible data fallback.
    SofiaLive.loadFleetPreference();
    const game = new Game();
    setLoad(.18);

    try { game.load(); } catch (e) { console.warn(e); }
    TransitCalendar.sync(game);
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

    SofiaGeo.init(game);
    SofiaGeo.onArrive = res => { try { UI.geoArrived(res); } catch (e) { console.warn(e); } };
    SofiaGeo.onChange = () => { try { UI.refreshWalk(); } catch (e) { } };
    if (SofiaGeo.on) UI.pendingWalkHint = true;

    UI.init(game, renderer);
    SaveStatus.init(game);

    // Live transport is admitted against the current simulation owners. This
    // query is read-only and is installed only after those owners exist.
    SofiaLive.setClearance(SofiaLiveOccupancy.create({
      SofiaLive, Drivers, Renderer:renderer, Trams, VehicleGeometry
    }));

    /* the pedometer: it pays into the same purse the city does */
    Steps.init(game);
    Steps.onChange = p => { try { UI.onSteps(p); } catch (e) { console.warn(e); } };
    UI.refreshSteps();

    // live weather for Sofia: once at boot, then every three hours
    SofiaWeather.init(game);
    SofiaWeather.onChange = () => UI.refreshWeatherChip();
    setTimeout(() => SofiaWeather.refresh(), 900);
    setInterval(() => { if (SofiaWeather.due()) SofiaWeather.refresh(); }, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => SofiaWeather.visibilityChanged());

    /* Official surface transit runs from the CGM feed. If the feed is
       unavailable, no synthetic vehicles silently replace its reports. */
    document.addEventListener('visibilitychange', () => SofiaLive.visibilityChanged());
    setTimeout(() => SofiaLive.start(), 1400);
    SofiaLive.onChange = () => { try { UI.refreshLiveTrams(); } catch (e) { } };

    setLoad(1);
    if (loading) {
      loading.classList.add('out');
      setTimeout(() => loading.remove(), 700);
    }

    // Load the bundled timetable and roads independently of the camera.
    // Yield to the first paint. Hidden tabs wait, just like the city clock.
    function prepareTraffic(){
      if(document.hidden)return;
      document.removeEventListener('visibilitychange',prepareTraffic);
      CityMap.loadWorld().then(data=>OuterTransit.prepare(data)).catch(error=>{
        console.warn('Exterior traffic unavailable',error);
        // Keep the central city usable. The map can retry the same files.
      });
    }
    requestAnimationFrame(()=>setTimeout(()=>{
      if(document.hidden)document.addEventListener('visibilitychange',prepareTraffic);
      else prepareTraffic();
    },0));

    // audio needs a gesture
    const unlockAudio = () => {
      SFX.resume();
      SFX.setEnabled(game.soundOn);
      Music.setEnabled(game.soundOn);
      Music.setWeather(game.weather, game.nightFactor() < .5);
      Music.start();
      document.removeEventListener('pointerdown', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('pointerdown', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);

    // main loop
    let last = performance.now(), hud = 0, lastMode=null;
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)StreetAudio.stop();
      last=performance.now();
      for(const mode of ['simulation','2d','overview','walking'])SofiaPerf.pause(mode);
    });
    function frame(now) {
      const elapsed = Math.max(0, (now - last) / 1000);
      const dt = Math.min(.1, elapsed);
      last = now;
      if(document.hidden){requestAnimationFrame(frame);return;}
      const started=performance.now(),mode=Sofia3D.running?(Sofia3D.firstPerson?'walking':'overview'):'2d';
      if(lastMode!==mode){if(lastMode)SofiaPerf.pause(lastMode);lastMode=mode;}
      try {
        if (Music.started && (game.weather !== Music.mood || (game.nightFactor() < .5) !== Music.day)) {
          Music.setWeather(game.weather, game.nightFactor() < .5);
        }
        game.tick(dt);
        // Public transport runs over the entire map, regardless of expansion.
        TransitCalendar.sync(game,dt);
        const officialFleet=SofiaLive.officialOnly();
        if(!officialFleet)OuterTransit.tick(TransitCalendar.stamp,dt,game.vt,TransitCalendar.second);
        Trams.fit(0, GRID);
        Trams.update(dt);
        // Official position publication is committed by Trams.update.
        // Both central and exterior consumers use that same identity set.
        if(officialFleet)OuterTransit.tick(TransitCalendar.stamp,dt,game.vt,TransitCalendar.second);
        renderer.update(dt);
        if(Sofia3D.firstPerson){
          // Keep economy/traffic on the bounded game tick, but let walking
          // recover a small amount of real frame delay. WalkCamera subdivides
          // this interval and checks collision at each movement sample.
          Sofia3D.updateFirstPerson(Math.min(.25,elapsed));
          if(SofiaWalk.pose.recoveryFailed){UI.exitFirstPerson();UI.toast(T('walk_recovery_exit'),'info','x');}
        }
        SofiaPerf.record('simulation',now,performance.now()-started,{cars:Drivers.fleet.length,pedestrians:renderer.peds.length,buses:Drivers.visibleBuses.length,trams:Trams.list().length});
        // WebGL and Canvas read the same simulation; only paint the active view.
        if(!Sofia3D.running){const t=performance.now();renderer.draw();SofiaPerf.record('2d',now,performance.now()-t);}
        UI.updateStartPin();
        ApartmentUI.update(game,renderer,now);
        ShopVisits.update(SofiaWalk.room,game);
        if(UI.showTraffic)UI.positionTrafficOverlay();
        if (now - hud > 260) { hud = now; UI.refreshHUD(); SaveStatus.refresh(game); UI.refreshLiveTrams(); if(Sofia3D.firstPerson)UI.refreshFirstPerson(); }
        StreetAudio.update(game);
      } catch (e) {
        console.error(e);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    window.__sn = { game, renderer, UI, SFX, SofiaGeo, Steps, Trams, SofiaLive, perf:SofiaPerf };

    // android back button bridge
    window.SofiaNights = {
      handleBack() {
        if(ApartmentUI.close())return true;
        const backs = document.querySelectorAll('.modal-back');
        if (backs.length) { backs[backs.length - 1].remove(); UI.modals = Math.max(0, UI.modals - 1); return true; }
        if(Sofia3D.firstPerson){UI.backFirstPerson();return true;}
        if (UI.buildType) { UI.cancelBuild(); return true; }
        if (UI.sheetB) { UI.closeSheet(); return true; }
        return false;
      },
      save() { game.save(); },
      version: '3.30.0'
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
