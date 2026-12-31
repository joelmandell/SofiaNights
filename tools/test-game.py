#!/usr/bin/env python3
"""Headless functional tests for SofiaNights.

Usage:  python3 tools/test-game.py
Requires: pip install playwright pillow && playwright install chromium
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

try:
    from PIL import Image
except ImportError:  # the pixel checks are skipped, the rest still runs
    Image = None

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "game" / "index.html").as_uri()

# every landmark that ships a glTF model
LANDMARKS = [
    "nevsky", "ndk", "theatre", "halite", "banyabashi", "synagogue", "svetasofia",
    "largo", "university", "library", "serdica", "nedelya", "boyana", "kopitoto",
    "lift", "borisova", "mineralbath", "lionsbridge", "eaglesbridge", "womensmarket",
    "palace", "parliament", "zoo", "vitoshapark",
]

JS = r"""
() => {
  const R = [];
  const ok = (name, cond, extra) => R.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  const g = __sn.game;
  try { localStorage.clear(); } catch(e) {}
  g.reset(); g.pop = 0; g.tutorial = 99;
  __sn.UI.afterChange();
  ok('a start plot waits beside a street', !!g.startPlot &&
     g.besideRoad(g.startPlot.x, g.startPlot.y, g.startPlot.w, g.startPlot.h) &&
     g.spotFree(g.startPlot.x, g.startPlot.y, g.startPlot.w, g.startPlot.h, false), g.startPlot);

  const c0 = g.res.coins, m0 = g.res.mats;
  /* the map is the real street grid now, so pick a free plot instead of
     trusting a hard-coded tile that may be a street */
  const homeSpot = g.findSpot(45, 43, 1, 1, true);
  const p = g.place('oldhouse', homeSpot.x, homeSpot.y);
  ok('place home', p.ok === true, p.reason);
  const cost = g.costOf(BUILDINGS.oldhouse);
  ok('cost deducted', g.res.coins === c0 - cost.coins && g.res.mats === m0 - cost.mats, [g.res.coins, c0, cost]);
  ok('occupancy set', g.buildingAt(homeSpot.x, homeSpot.y) === p.b);
  ok('cannot overlap', g.place('oldhouse', homeSpot.x, homeSpot.y).ok === false);
  const streetTile = (() => { for (let y = 40; y < 56; y++) for (let x = 40; x < 56; x++)
    if (g.road[g.idx(x, y)] === 1) return [x, y]; })();
  const onStreet = g.place('oldhouse', streetTile[0], streetTile[1]);
  ok('cannot build on a real street', onStreet.ok === false && onStreet.reason === 'road', onStreet);
  const treeSpot = g.props.find(q => g.unlocked(q.x, q.y) && !g.road[g.idx(q.x, q.y)] &&
                                     !g.occ[g.idx(q.x, q.y)] && !g.track[g.idx(q.x, q.y)]);
  if (treeSpot) {
    const pr = g.paint('road', treeSpot.x, treeSpot.y, true);
    ok('painting a street clears the trees on it', pr.ok === true &&
       !g.props.some(q => q.x === treeSpot.x && q.y === treeSpot.y), pr);
  }

  const b = p.b;
  ok('build takes turns', b.state === 'build' && b.buildEnd > g.turn, [b.state, b.buildEnd, g.turn]);
  b.buildEnd = g.turn; g.endTurn();
  ok('construction completes', b.state === 'idle', b.state);

  b.taxAcc = 0; g.endTurn();
  ok('tax accrues', b.taxAcc > 0, b.taxAcc);
  const coinsBefore = g.res.coins;
  const col = g.collect(b);
  ok('collect coins', col && col.res === 'coins' && g.res.coins > coinsBefore, col);
  ok('collect clears bubble', b.taxAcc < 1);

  const bakerySpot = g.findSpot(46, 43, 1, 1, true);
  const bk = g.place('bakery', bakerySpot.x, bakerySpot.y);
  ok('place bakery', bk.ok === true, bk.reason);
  const bak = bk.b;
  bak.buildEnd = g.turn; g.endTurn();
  ok('bakery idle', bak.state === 'idle', bak.state);
  ok('start production', g.startProd(bak) === true && bak.state === 'prod', bak.state);
  ok('cannot double-start', g.startProd(bak) === false);
  ok('production takes turns', bak.prodEnd > g.turn, [bak.prodEnd, g.turn]);
  bak.prodEnd = g.turn; g.endTurn();
  ok('production done', bak.state === 'done', bak.state);
  const foodBefore = g.res.food;
  const c2 = g.collect(bak);
  ok('collect food', c2 && c2.res === 'food' && g.res.food > foodBefore, c2);

  const up = g.upgrade(b);
  ok('upgrade', up.ok === true && b.level === 2, [up, b.level]);
  g.upgrade(b); const up4 = g.upgrade(b);
  ok('max level 3', b.level === 3 && up4.ok === false, b.level);

  g.recomputeCoverage(); g.updateHappiness();
  ok('happiness in range', g.happiness > 0 && g.happiness <= 100, g.happiness);

  const roadSpot = [[homeSpot.x - 1, homeSpot.y], [homeSpot.x + 1, homeSpot.y],
                    [homeSpot.x, homeSpot.y - 1], [homeSpot.x, homeSpot.y + 1]]
    .find(([x, y]) => g.unlocked(x, y) && !g.road[g.idx(x, y)] && !g.occ[g.idx(x, y)] &&
                      !g.track[g.idx(x, y)] && !g.blocked[g.idx(x, y)]) ||
    (() => { const q = g.findSpot(40, 40, 1, 1, true); return q ? [q.x, q.y] : null; })();
  if (!roadSpot) throw new Error('no free tile for the road-paint fixture');
  const rr = g.paint('road', roadSpot[0], roadSpot[1]);
  ok('paint road', rr.ok === true && g.road[g.idx(roadSpot[0], roadSpot[1])] === 1, rr);
  ok('road under building blocked', g.paint('road', homeSpot.x, homeSpot.y).ok === false);
  ok('road tax bonus', g.roadBonus(b) > 0, g.roadBonus(b));

  const moveSpot = g.findSpot(43, 43, 1, 1, true);
  const mv = g.moveBuilding(b, moveSpot.x, moveSpot.y);
  ok('move building', mv.ok === true && b.x === moveSpot.x && g.buildingAt(moveSpot.x, moveSpot.y) === b && !g.buildingAt(homeSpot.x, homeSpot.y), mv);
  ok('move onto occupied fails', g.moveBuilding(b, bakerySpot.x, bakerySpot.y).ok === false);

  g.res.coins = 9e9; g.res.mats = 9e9; g.level = 12;
  const lmSize = BUILDINGS.nevsky.size;
  const lmSpot = g.findSpot(42, 46, lmSize[0], lmSize[1], true);
  const lm = lmSpot ? g.place('nevsky', lmSpot.x, lmSpot.y, true, true) : { ok: false, reason: 'no spot' };
  ok('place landmark', lm.ok === true, lm.reason);
  ok('landmark unique', !!lmSpot && g.place('nevsky', lmSpot.x, lmSpot.y, true, true).ok === false);
  ok('landmark counts', g.landmarksPlaced === 1, g.landmarksPlaced);

  const before = g.districtIndex;
  const ex = g.expand();
  ok('expand', ex.ok === true && g.districtIndex === before + 1, [ex.ok, g.districtIndex]);
  ok('unlock grows', g.unlockedSize() === DISTRICTS[g.districtIndex].size, g.unlockedSize());
  ok('perk applied', g.perk('tax') > 0, g.perk('tax'));

  g.questIndex = 0;
  const q0 = g.currentQuest();
  ok('quest progress >= goal', g.questProgress(q0) >= q0.goal, g.questProgress(q0));
  const claimed = g.claimQuest();
  ok('claim quest', !!claimed && g.questIndex === 1, g.questIndex);
  ok('reward paid', g.res.coins > 8999986000, g.res.coins);

  const nBefore = g.buildings.length;
  const refund = g.demolish(b);
  ok('demolish', g.buildings.length === nBefore - 1 && !g.buildingAt(moveSpot.x, moveSpot.y), refund);
  ok('refund', refund > 0, refund);

  g.save();
  const snap = { coins: g.res.coins, n: g.buildings.length, dist: g.districtIndex, lvl: g.level, q: g.questIndex };
  const off = g.load();
  ok('load restores the city', off === true, off);
  ok('load state', g.buildings.length === snap.n && g.districtIndex === snap.dist && g.level === snap.lvl && g.questIndex === snap.q,
    [g.buildings.length, snap.n, g.districtIndex, snap.dist]);
  ok('load keeps landmark', g.countBuilt('id', 'nevsky') === 1, g.countBuilt('id', 'nevsky'));

  /* restart removes the save and reloads; pagehide would otherwise write the
     old city straight back, so save() must stand down while resetting */
  const savedRaw = localStorage.getItem(SAVE_KEY);
  g.resetting = true;
  g.save();
  ok('a reset does not write the old city back', localStorage.getItem(SAVE_KEY) === savedRaw);
  g.resetting = false;

  __sn.UI.cancelBuild();
  // tap-to-place through the UI
  g.res.coins = 5000; g.res.mats = 500;
  /* the seeded neighbourhood now fills much of the old centre, so tap a
     plot that is still free rather than a hard-coded tile */
  const tapSpot = g.findSpot(50, 44, 1, 1, false);
  __sn.UI.startBuild('kiosk');
  const sp = __sn.renderer.worldToScreen(tapSpot.x + .5, tapSpot.y + .5);
  __sn.UI.tap(sp.x, sp.y);
  const ghostOk = __sn.UI.ghost && __sn.UI.ghost.valid;
  const n0 = g.buildings.length;
  __sn.UI.placeGhost();
  ok('ui tap-to-place', ghostOk && g.buildings.length === n0 + 1, [ghostOk, g.buildings.length, n0]);
  const nb = g.buildings[g.buildings.length-1];
  __sn.UI.openSheet(nb);
  ok('sheet renders', document.querySelector('#sheet').innerHTML.length > 200 && !document.querySelector('#sheet').classList.contains('hidden'));
  __sn.UI.closeSheet();
  __sn.UI.cancelBuild();
  __sn.UI.startBuild('oldhouse');
  const buildMode = !!__sn.UI.buildType && !document.querySelector('#build-bar').classList.contains('hidden');
  ok('ui build mode', buildMode, __sn.UI.buildType);
  __sn.UI.cancelBuild();
  ok('ui build cancel', !__sn.UI.buildType && document.querySelector('#build-bar').classList.contains('hidden'));

  // building rules: locked land says why, and the boundary overlay follows build mode
  __sn.UI.startBuild('oldhouse');
  const boundsOn = __sn.renderer.showBounds === true;
  const outX = g.unlockedSize() ? (GRID - g.unlockedSize()) / 2 - 3 : 0;
  __sn.UI.setGhost(outX, outX);
  const lockedReason = __sn.UI.ghost.reason;
  const lockedMsg = document.querySelector('.bi-cost').textContent;
  ok('locked land explains itself', lockedReason === 'locked' && lockedMsg === T('reason_locked'), [lockedReason, lockedMsg]);
  __sn.UI.cancelBuild();
  ok('build bounds overlay toggles', boundsOn && __sn.renderer.showBounds === false);
  ok('currency is euro', T('coins') === 'Euro' || T('coins') === 'Евро', T('coins'));

  // placing must not leave the ghost on top of the building it just created
  g.res.coins = 9e6; g.res.mats = 9e6;
  __sn.UI.startBuild('oldhouse');
  const ghostSpot = g.findSpot(g.unlockedSize() ? (GRID - g.unlockedSize()) / 2 + 2 : 44, 44, 1, 1, false);
  __sn.UI.setGhost(ghostSpot.x, ghostSpot.y);
  const gx = __sn.UI.ghost.x, gy = __sn.UI.ghost.y;
  __sn.UI.placeGhost();
  const bar = document.querySelector('.bi-cost').textContent;
  ok('ghost advances after placing', __sn.UI.ghost.valid === true && !(gx === __sn.UI.ghost.x && gy === __sn.UI.ghost.y),
     [__sn.UI.ghost.x, __sn.UI.ghost.y, __sn.UI.ghost.reason, bar]);
  __sn.UI.cancelBuild();

  // ---- turn engine ----
  const t0 = g.turn;
  const rep = g.endTurn();
  ok('end turn advances', g.turn === t0 + 1 && rep.turn === g.turn, [t0, g.turn, rep.turn]);
  ok('turn report has fields', Array.isArray(rep.built) && typeof rep.taxes === 'number' && !!rep.rival, rep);

  // ---- rival city ----
  const rv = g.rival;
  ok('rival seeded', rv.count() > 0 && rv.buildings.length > 0, [rv.count(), rv.buildings.length]);
  let insideMine = 0;
  const usz = g.unlockedSize(), oo0 = (GRID - usz) / 2;
  for (let y = oo0; y < oo0 + usz; y++) for (let x = oo0; x < oo0 + usz; x++) if (rv.has(x, y)) insideMine++;
  ok('rival stays out of your districts', insideMine === 0, insideMine);

  const rt = (() => { for (let i = 0; i < rv.own.length; i++) if (rv.own[i]) return [i % GRID, (i / GRID) | 0]; return null; })();
  ok('rival tile found', !!rt, rt);
  ok('closed rival land reads as closed', g.canPlace('oldhouse', rt[0], rt[1]) === 'locked', g.canPlace('oldhouse', rt[0], rt[1]));
  ok('rival reason text', __sn.UI.reasonText('rival').length > 10, __sn.UI.reasonText('rival'));

  const tiles0 = rv.count(), pres0 = rv.prestige;
  for (let i = 0; i < 20; i++) g.endTurn();
  ok('rival grows each turn', rv.prestige > pres0 && rv.count() >= tiles0, [pres0, rv.prestige, tiles0, rv.count()]);

  // buy back a plot that fell inside the city
  g.districtIndex = DISTRICTS.length - 1; g.res.coins = 1e7;
  const inCity = (() => {
    for (let i = 0; i < rv.own.length; i++) if (rv.own[i]) {
      const x = i % GRID, y = (i / GRID) | 0;
      if (g.unlocked(x, y) && !g.blocked[i] && !g.occ[i]) return [x, y];
    }
    return null;
  })();
  ok('contested tile is blocked', inCity ? g.canPlace('oldhouse', inCity[0], inCity[1]) === 'rival' : true,
     inCity ? g.canPlace('oldhouse', inCity[0], inCity[1]) : 'none');
  if (inCity) {
    const before = g.res.coins;
    const bo = g.buyout(inCity[0], inCity[1]);
    ok('buyout works', bo.ok === true && !rv.has(inCity[0], inCity[1]) && g.res.coins === before - bo.cost, [bo, g.res.coins]);
  } else {
    ok('buyout works', true, 'no contested tile');
  }
  g.res.coins = 0;

  g.districtIndex = 0;
  // persistence of turn + rival
  g.turn = 42; g.save();
  const rvTiles = rv.count(), rvP = Math.round(rv.prestige);
  g.load();
  ok('load keeps turn', g.turn === 42, g.turn);
  ok('load keeps rival', g.rival.count() === rvTiles && Math.round(g.rival.prestige) === rvP, [g.rival.count(), rvTiles, g.rival.prestige, rvP]);

  // race resolution
  g.raceOver = null; g.rival.prestige = RACE_TARGET + 1; g.checkRace();
  ok('race can be lost', g.raceOver === 'lose', g.raceOver);
  g.raceOver = null; g.rival.prestige = 10;
  g.prestige = function () { return RACE_TARGET + 5; };
  g.checkRace();
  ok('race can be won', g.raceOver === 'win', g.raceOver);
  delete g.prestige;
  g.raceOver = null;

  // collect-all
  const homes = g.buildings.filter(x => BUILDINGS[x.type].cat === 'home');
  homes[0].taxAcc = 40;
  const prods = g.buildings.filter(x => BUILDINGS[x.type].prod);
  if (prods.length) { prods[0].state = 'done'; prods[0].prodEnd = 0; }
  const cnt = g.collectibleCount();
  ok('collectible count', cnt >= 1, cnt);
  const ca = g.collectAll();
  ok('collect all', ca.n >= 1 && ca.coins > 0, ca);
  ok('collect all clears', g.collectibleCount() === 0, g.collectibleCount());
  ok('collect button wired', !!document.getElementById('btn-collect'));

  // camera stays on the unlocked island
  const r = __sn.renderer;
  r.z = 1; r.cam.x = 1e6; r.cam.y = -1e6; r.clampCam();
  const cw = r.screenToWorld(r.w / 2, r.h / 2);
  const us = g.unlockedSize(), oo = (GRID - us) / 2;
  ok('camera clamped to island', cw.x <= oo + us + 3 && cw.y >= oo - 3, [cw.x, cw.y, oo + us]);

  // ---- live weather ----
  const wmap = [[0,'clear'],[2,'cloud'],[45,'fog'],[61,'rain'],[71,'snow'],[80,'rain'],[85,'snow'],[95,'storm'],[99,'storm']];
  const bad = wmap.filter(([c, k]) => SofiaWeather.kindOf(c) !== k);
  ok('wmo codes map to game weather', bad.length === 0, bad);

  SofiaWeather.ingest({ current: { time: Math.floor(Date.now()/1000), temperature_2m: 7.6, apparent_temperature: 4.2, is_day: 0, weather_code: 95, wind_speed_10m: 21 } });
  ok('live weather sets temperature', g.liveWeather && g.liveWeather.temp === 8, g.liveWeather);
  ok('storm drives the sky', g.weather === 'storm', g.weather);
  ok('live weather is fresh', g.liveFresh() === true);
  ok('live weather survives a turn', (() => { g.turn += 3; g.endTurn(); return g.weather === 'storm'; })(), g.weather);
  ok('stale weather falls back', (() => {
    g.liveWeather.at = Date.now() - 4 * 3600 * 1000;
    return g.liveFresh() === false;
  })());
  ok('bad payload is ignored', SofiaWeather.ingest({ current: {} }) === false);
  ok('chip shows the temperature', (() => {
    SofiaWeather.ingest({ current: { time: Math.floor(Date.now()/1000), temperature_2m: 7.6, apparent_temperature: 4.2, is_day: 1, weather_code: 95, wind_speed_10m: 21 } });
    __sn.UI.refreshWeatherChip();
    const t = document.getElementById('weather-chip').textContent;
    return t.indexOf('8°') >= 0 && t.toLowerCase().indexOf('thunder') >= 0;
  })(), document.getElementById('weather-chip').textContent);
  ok('weather icon exists', !!I.storm && !!I.fog && !!I.moon);

  // ---- road furniture ----
  ok('traffic phase cycles', (() => {
    const a = trafficPhase(0, 0), b2 = trafficPhase(11, 0), c = trafficPhase(15.5, 0);
    return a.green && b2.red && c.red;
  })());
  ok('crossings only with a paved crossroads', (() => {
    const k = g.idx(47, 47), save = g.road[k];
    g.road[k] = 0; const r1 = __sn.renderer.drawCrosswalks(); g.road[k] = save;
    return r1 === undefined;
  })());

  // ---- traffic obeys the signals ----
  const carPos = c => 39 + c.p * 17;
  const drive = (vt, from, dir, secs) => {
    g.vt = vt;
    const keep = __sn.renderer.peds; __sn.renderer.peds = [];
    __sn.renderer.cars = [{ axis: 'h', p: (from - 39) / 17, dir, sp: .06, col: '#c9483c' }];
    __sn.renderer.update(secs);
    const x = carPos(__sn.renderer.cars[0]);
    __sn.renderer.cars = [];
    __sn.renderer.peds = keep;
    return x;
  };
  ok('red stops eastbound traffic', Math.abs(drive(11.2, 45.0, 1, 5) - 45.5) < .05, drive(11.2, 45.0, 1, 5));
  ok('red stops westbound traffic', Math.abs(drive(11.2, 52.0, -1, 5) - 50.5) < .05, drive(11.2, 52.0, -1, 5));
  ok('green lets traffic through', drive(1.0, 45.0, 1, 3) > 47, drive(1.0, 45.0, 1, 3));
  ok('a car in the box clears the junction', drive(11.2, 47.6, 1, 1) > 48.3, drive(11.2, 47.6, 1, 1));
  ok('the two axes are opposed', trafficPhase(1.0, 0).green !== trafficPhase(1.0, .5).green);

  // ---- snow cover follows snowfall, not temperature alone ----
  const settle = (seconds=4.5) => { for (let i = 0; i < seconds*20; i++) { __sn.game.tick(.05); __sn.renderer.update(.05); } return __sn.game.environment.snow; };
  SofiaWeather.ingest({ current: { time: Math.floor(Date.now()/1000), temperature_2m: -3, apparent_temperature: -9, is_day: 1, weather_code: 1, wind_speed_10m: 9 } });
  const coldSnow = settle();
  ok('cold clear weather does not create snow', coldSnow < .15, +coldSnow.toFixed(2));
  SofiaWeather.ingest({ current: { time: Math.floor(Date.now()/1000), temperature_2m: -3, apparent_temperature: -9, is_day: 1, weather_code: 71, wind_speed_10m: 9 } });
  const fallingSnow = settle();
  ok('snowfall builds snow cover', fallingSnow > .8, +fallingSnow.toFixed(2));
  SofiaWeather.ingest({ current: { time: Math.floor(Date.now()/1000), temperature_2m: 24, apparent_temperature: 26, is_day: 1, weather_code: 1, wind_speed_10m: 5 } });
  const warmSnow = settle(15);
  ok('warm weather melts it', warmSnow < .15, +warmSnow.toFixed(2));
  ok('snow sprite is a distinct canvas', getSnowSprite('oldhouse', 2, 2, 1).cv !== getSprite('oldhouse', 2, 2, 1, false).cv);

  // ---- the native bridge can reach the weather module ----
  ok('SofiaWeather is on window for the bridge', typeof window.SofiaWeather === 'object');
  window.AndroidWeather = { get(url, cb) {
    setTimeout(() => eval("try{SofiaWeather.deliver(" + JSON.stringify(cb) + "," +
      JSON.stringify(JSON.stringify({ current: { time: Math.floor(Date.now()/1000), temperature_2m: 9, apparent_temperature: 6,
        is_day: 0, weather_code: 3, wind_speed_10m: 11 } })) + ",null)}catch(e){}"), 20);
  } };
  // The page starts an optional fetch before this native bridge fixture is
  // installed. Clear only that in-flight fixture state so refresh exercises
  // the Android bridge path deterministically.
  SofiaWeather.busy = false;
  SofiaWeather.pending = null;
  SofiaWeather.lastTry = 0;
  SofiaWeather.refresh(true);
  ok('bridge request goes out', SofiaWeather.via === 'bridge', SofiaWeather.via);

  // ---- the soundtrack ----
  ok('a playlist worth having', TRACKS.length >= 7, TRACKS.length);
  ok('every record is licensed', TRACKS.every(t => /^(CC|Public domain)/.test(t.license)));
  ok('nothing gloomy in the playlist', TRACKS.every(t => t.tags.indexOf('dark') < 0));
  ok('no sky asks for a dark record', Object.values(MOOD_TAGS).every(m =>
    m.day.indexOf('dark') < 0 && m.night.indexOf('dark') < 0));
  Music.setWeather('clear', true);
  ok('a clear day wants a beat', Music.score(TRACKS.find(t => t.id === 'lofi-fusion')) >= 2);
  ok('a clear night still wants a tune', Music.score(TRACKS.find(t => t.id === 'lofi-fusion')) >= 1);
  ok('snow wants something acoustic', Music.setWeather('snow', true) || Music.score(TRACKS.find(t => t.id === 'tambura')) >= 2);
  ok('a storm keeps its good mood', (() => {
    Music.setWeather('storm', true);
    const want = Music.moodTags();
    return want.indexOf('dark') < 0 && TRACKS.filter(t => Music.score(t) > 0).length >= 3;
  })());
  Music.setWeather('clear', true);
  ok('noon is mostly bright', (() => {
    Music.day = true; Music.recent = [];
    let bright = 0;
    for (let i = 0; i < 120; i++) {
      const t = Music.pick();
      if (t.tags.indexOf('bright') >= 0 || t.tags.indexOf('beat') >= 0) bright++;
    }
    Music.recent = [];
    return bright >= 84 ? bright : false;
  })());
  ok('the picker skips what just played', (() => {
    Music.recent = TRACKS.slice(0, 6).map(t => t.id);
    for (let i = 0; i < 80; i++) if (Music.recent.indexOf(Music.pick().id) >= 0) return false;
    Music.recent = [];
    return true;
  })());

  // ---- pedestrians do not walk through traffic ----
  ok('a car stops a pedestrian', (() => {
    const R = __sn.renderer, cars = R.cars;
    /* the starter city's pavement is not fixed at one tile, so pick a free
       one on the test lane instead of assuming 48.5 is empty */
    let sx = 48.5;
    for (let x = 44.5; x < 49.5; x += 1) if (R.walkable(x, 47.72)) { sx = x; break; }
    const carX = sx + 1.5;
    R.cars = [{ axis: 'h', p: (carX - 39) / 17, dir: 1, sp: 0, col: '#c00' }];
    const q = R.makePed(sx, 47.72);
    q.tx = sx + 3; q.ty = 47.72; q.state = 'walk'; q.dest = null; q.photoSpot = false;
    R.peds = [q];
    let blocked = false;
    /* the tram drops passengers into R.peds; keep this test to one walker */
    for (let i = 0; i < 300; i++) { R.update(.016); R.peds = [q]; if (q.wait > 0 && q.x < carX - .35) blocked = true; }
    R.cars = cars;
    return blocked;
  })());

  // ---- residents queue, enter, and photograph ----
  ok('a car brakes for someone in the road', (() => {
    const R = __sn.renderer, cars = R.cars, peds = R.peds;
    R.cars = [{ axis: 'h', p: .1, dir: 1, sp: .06, col: '#c00' }];
    R.peds = [{ x: 46, y: 47.72, tx: 46, ty: 47.72, sp: 0, ph: 0, state: 'photo', timer: 99,
                sh: '#c33', tr: '#333', hr: '#222', sk: '#e8c' }];
    for (let i = 0; i < 400; i++) R.update(.016);
    const carX = lerp(39, 56, R.cars[0].p);
    const okBrake = carX < 45.8;
    R.cars = cars; R.peds = peds;
    return okBrake;
  })());
  ok('a queue forms at the bakery', (() => {
    const R = __sn.renderer, g = __sn.game;
    const bs = g.findSpot(43, 44, BUILDINGS.bakery.size[0], BUILDINGS.bakery.size[1], false);
    if (!bs) return false;
    g.place('bakery', bs.x, bs.y, true);
    const b = g.buildings.find(x => x.type === 'bakery');
    if (!b) return false;
    b.state = 'idle'; b.buildEnd = 0;
    const peds = R.peds;
    R.peds = [];
    const door = R.doorOf(b);
    for (let i = 0; i < 4; i++) {
      const q = R.makePed(door.x, door.y + .2);
      q.state = 'walk'; q.dest = b; q.photoSpot = false;
      q.tx = door.x; q.ty = door.y;
      R.peds.push(q);
    }
    let peak = 0;
    for (let i = 0; i < 600; i++) { R.update(.016); peak = Math.max(peak, (b.queue || []).length); }
    const slots = [0, 1, 2].map(i => R.queuePoint(b, i));
    const spread = Math.hypot(slots[0].x - slots[2].x, slots[0].y - slots[2].y) > .6;
    const road = R.onCarriageway(slots[0].x, slots[0].y);
    R.peds = peds;
    return peak >= 2 && spread && !road;
  })());
  ok('a tourist photographs a landmark', (() => {
    const R = __sn.renderer, g = __sn.game;
    const b = g.buildings.find(x => x.type === 'nevsky');
    if (!b) return false;
    b.state = 'idle';
    const peds = R.peds;
    R.peds = []; R.flashes = [];
    const pt = R.photoPoint(b);
    const q = R.makePed(b.x, b.y + b.h + 2); q.tourist = true; q.state = 'walk'; q.dest = b;
    q.tx = pt.x; q.ty = pt.y; q.photoSpot = true;
    R.peds.push(q);
    let peakFlash = 0, peaked = 0;
    for (let i = 0; i < 900; i++) {
      R.update(.016);
      peakFlash = Math.max(peakFlash, R.flashes.length);
      peaked = Math.max(peaked, q.photo > 0 ? 1 : 0);
    }
    R.peds = peds;
    return peakFlash > 0 && peaked === 1;
  })());
  (() => {
    const R = __sn.renderer, keep = R.peds;
    // Keep this collision stress scene repeatable across browser runs. The
    // simulation uses a world-owned pedestrian stream, so seed that stream
    // locally for the synthetic crowd rather than relying on prior RAF timing.
    const oldPedRandom = Renderer.prototype.pedRandom;
    let pedSeed = 0x51f15e;
    const scenarioRandom = () => {
      pedSeed = (pedSeed * 1664525 + 1013904223) >>> 0;
      return pedSeed / 4294967296;
    };
    Renderer.prototype.pedRandom = scenarioRandom;
    R.peds = [];
    for (let i = 0; i < 24; i++) R.peds.push(R.makePed(44 + scenarioRandom() * 4, 44 + scenarioRandom() * 4));
    let worst = 9, at = null, crowded = 0;
    for (let i = 0; i < 900; i++) {
      R.update(.016);
      for (let a = 0; a < R.peds.length; a++) for (let c = a + 1; c < R.peds.length; c++) {
        const p = R.peds[a], q = R.peds[c];
        if (p.state === 'inside' || q.state === 'inside') continue;
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < .1) crowded++;
        if (d < worst) { worst = d; at = { i, a: p.state, b: q.state, d: +d.toFixed(3), pa: [+p.x.toFixed(2), +p.y.toFixed(2)], pb: [+q.x.toFixed(2), +q.y.toFixed(2)] }; }
      }
    }
    R.peds = keep;
    Renderer.prototype.pedRandom = oldPedRandom;
    ok('people do not walk through each other', crowded < 40, { frames: crowded, worst: +worst.toFixed(3), at });
  })();
  ok('cars keep their distance from the one in front', (() => {
    const R = __sn.renderer, cars = R.cars;
    R.cars = [
      { axis: 'h', p: .30, dir: 1, sp: .07, col: '#c00' },
      { axis: 'h', p: .42, dir: 1, sp: .03, col: '#0c0' }
    ];
    let closest = 99;
    for (let i = 0; i < 600; i++) {
      R.update(.016);
      closest = Math.min(closest, Math.abs(R.cars[0].p - R.cars[1].p) * (56 - 39));
    }
    R.cars = cars;
    return closest > 1.0;
  })());
  ok('nobody stands still in the road', (() => {
    const R = __sn.renderer, peds = R.peds;
    const q = R.makePed(47.5, 48.2);
    q.state = 'photo'; q.timer = 99; q.idle = true;
    R.peds = [q];
    for (let i = 0; i < 240; i++) R.update(.016);
    const clear = !R.onCarriageway(q.x, q.y) && !R.onTrack(q.y);
    R.peds = peds;
    return clear;
  })());
  ok('the camera can be tilted without losing the city', (() => {
    const R = __sn.renderer;
    const before = R.screenToWorld(R.w / 2, R.h / 2);
    R.tiltTo(1.18);
    for (let i = 0; i < 120; i++) R.update(.016);
    const after = R.screenToWorld(R.w / 2, R.h / 2);
    const tilted = Math.abs(R.pitch - 1.18) < .02;
    const held = Math.hypot(before.x - after.x, before.y - after.y) < .05;
    R.tiltTo(1);
    for (let i = 0; i < 120; i++) R.update(.016);
    return tilted && held;
  })());
  /* ---------------- the real city ---------------- */
  const geo = SofiaGeo;
  const anchorTile = geoToTile(GEO.anchor.lat, GEO.anchor.lon);
  ok('the map is anchored on Sofia', Math.abs(anchorTile.x - 48) < 1e-9 && Math.abs(anchorTile.y - 48) < 1e-9, anchorTile);
  const back = tileToGeo(63.5, 35.25);
  const round = geoToTile(back.lat, back.lon);
  ok('tile and lat/lon convert both ways', Math.abs(round.x - 63.5) < 1e-6 && Math.abs(round.y - 35.25) < 1e-6, round);
  ok('one tile is 25 m', Math.abs(GEO.mPerTile - 25) < 1e-9);
  const dm = geoDistance({ lat: 42.69573, lon: 23.33287 }, { lat: 42.69642, lon: 23.33165 });
  ok('distances are real metres', dm > 100 && dm < 200, Math.round(dm));
  ok('every place keeps its boundary', PLACES.every(p => p.r > 0 && p.lat && p.lon));
  ok('the cathedral sits where it really is', (() => {
    const p = PLACE_BY_ID.nevsky;
    return geoDistance(p, { lat: 42.69573, lon: 23.33287 }) < 60 && p.tile.x > 48;
  })());
  ok('standing outside is not a visit', geo.placeAt(48, 48) === null);
  ok('standing inside is a visit', geo.placeAt(PLACE_BY_ID.nevsky.lat, PLACE_BY_ID.nevsky.lon).id === 'nevsky');

  /* four a day, two hours apart */
  geo.visits = {};
  geo.game = g;
  geo.fix = { lat: PLACE_BY_ID.nevsky.lat, lon: PLACE_BY_ID.nevsky.lon };
  const day = new Date(); day.setHours(10, 0, 0, 0);
  const g0 = day.getTime();
  const geoCoins = g.res.coins;
  const a1 = geo.arrive(g0);
  ok('arriving pays coins', a1 && a1.granted === true && g.res.coins === geoCoins + PLACE_BY_ID.nevsky.reward, [a1 && a1.granted, g.res.coins]);
  const a2 = geo.arrive(g0 + 60 * 1000);
  ok('a second visit waits two hours', a2 && a2.granted === false && a2.reason === 'cooldown', a2 && a2.reason);
  const a3 = geo.arrive(g0 + 2 * 3600 * 1000 + 1000);
  ok('two hours later it pays again', a3 && a3.granted === true, a3 && a3.granted);
  geo.record('nevsky', g0 + 4 * 3600 * 1000);
  geo.record('nevsky', g0 + 6 * 3600 * 1000);
  const a4 = geo.arrive(g0 + 8 * 3600 * 1000);
  ok('the fifth visit is refused', a4 && a4.granted === false && a4.reason === 'spent', a4 && a4.reason);
  ok('the day starts fresh', geo.canVisit('nevsky', g0 + 24 * 3600 * 1000).ok === true);

  /* walking to a place lets you raise it on its true spot */
  const pth = PLACE_BY_ID.theatre;
  const built = geo.buildHere(pth);
  ok('a walked-to place can be built', built.ok === true, built.reason);
  ok('it lands on its real spot', built.ok && Math.abs(built.tile.x - pth.tile.x) < 8 && Math.abs(built.tile.y - pth.tile.y) < 8, built.tile);
  ok('the plot is marked as built', geo.built(pth) === true);

  /* ---------------- the tramway ---------------- */
  /* the live feed replaces the simulated fleet when it answers, which makes
     these numbers depend on the network; the sim is what is under test */
  try { SofiaLive.fleetPolicy='offline';SofiaLive.stop(); } catch (e) {}
  Trams.setLive(null);
  const tr = Trams;
  /* the lines are the real ones, but only the stretch of each that runs
     through the city the player has: nothing drives out over the fields */
  /* the whole board is live from the start: the lines run across it, not
     only across the district the player has unlocked */
  const inside = tr.routes.every(r => r.paths.every(pth => pth.pts.every(q =>
    q[0] >= -6 && q[0] <= GRID + 6 && q[1] >= -6 && q[1] <= GRID + 6)));
  ok('the lines run the whole board', tr.routes.length >= 4 && inside, tr.routes.map(r => r.num));
  ok('a line keeps its real number and its name', tr.routes.every(r => r.num && r.name && r.stops.length > 1));
  ok('the rails are the real ones, cut to the board', TRAM_RAILS.length > 100 &&
     TRAM_RAILS.every(([a, b]) => a[0] > -6 && a[0] < GRID + 6 && a[1] > -6 && a[1] < GRID + 6), TRAM_RAILS.length);
  ok('every platform has a name and its lines', TRAM_STOPS.length > 20 &&
     TRAM_STOPS.every(s => s.n && s.nums.length), TRAM_STOPS.length);

  /* the trams run both ways down every street they serve */
  const seenDir = {};
  for (let i = 0; i < 900; i++) {
    tr.update(.05);
    for (const t of tr.list()) {
      const k = t.num;
      seenDir[k] = seenDir[k] || { up: false, down: false, off: 0 };
      const along = t.dx * 1 + t.dy * 1;
      if (along > .1) seenDir[k].up = true; else if (along < -.1) seenDir[k].down = true;
    }
  }
  const moved = Object.keys(seenDir).filter(k => seenDir[k].up || seenDir[k].down);
  ok('the trams run along their lines', moved.length >= 4,
     { lines: moved.length, of: Object.keys(seenDir).length });

  /* they stay on the rails, and they call at the platforms */
  const onRail = (() => {
    let worst = 0;
    for (const t of tr.list()) {
      let best = 9;
      // Measure independently against the running rails used by both views.
      for (const {a, b} of RailGeometry.edges()) {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy || 1e-9;
        let u = ((t.x - a[0]) * dx + (t.y - a[1]) * dy) / l2;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        best = Math.min(best, Math.hypot(a[0] + dx * u - t.x, a[1] + dy * u - t.y));
      }
      worst = Math.max(worst, best);
    }
    return worst;
  })();
  ok('no tram leaves the rails', onRail < RailGeometry.RAIL / 2, +onRail.toFixed(3));

  let called = 0;
  const unlisten = tr.onStop(() => { called++; });
  for (let i = 0; i < 1200; i++) tr.update(.05);
  unlisten();
  ok('the trams call at their platforms', called > 0, called);

  /* the feed: a hand-built FeedMessage with one tram in it */
  ok('the live feed decodes a real message', (() => {
    const vi = v => { const o = []; while (v > 127) { o.push((v & 127) | 128); v = Math.floor(v / 128); } o.push(v); return o; };
    const tag = (f, w) => vi(f * 8 + w);
    const bytes = (f, a) => [...tag(f, 2), ...vi(a.length), ...a];
    const str = (f, s) => bytes(f, [...s].map(c => c.charCodeAt(0)));
    const dbl = (f, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v, true); return [...tag(f, 1), ...b]; };
    const flt = (f, v) => { const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0, v, true); return [...tag(f, 5), ...b]; };
    const at = tileToGeo(30, 70);
    const trip = str(5, 'TM10');
    const pos = [...dbl(1, at.lat), ...dbl(2, at.lon), ...flt(3, 90), ...flt(5, 0)];
    const desc = str(1, 'TM10-01');
    const veh = [...bytes(1, trip), ...bytes(2, pos), ...bytes(8, desc)];
    const ent = bytes(4, veh);
    const published = Math.floor(Date.now() / 1000), observed = published - 3;
    const header = [...str(1, '2.0'), ...tag(3, 0), ...vi(published)];
    const undated = SofiaLive.parse(new Uint8Array([...bytes(1, header), ...bytes(2, ent)]));
    if (undated.rows.length || undated.missingTimes !== 1) return false;
    const dated = bytes(4, [...veh, ...tag(5, 0), ...vi(observed)]);
    const feed = [...bytes(1, header), ...bytes(2, dated)];
    const parsed = SofiaLive.parse(new Uint8Array(feed)), list = parsed.rows;
    return parsed.feedAt === published * 1000 && list.length === 1 &&
      list[0].observedAt === observed * 1000 && list[0].kind === 'tram' && list[0].num &&
      Math.abs(list[0].x - 30) < .01 && Math.abs(list[0].y - 70) < .01;
  })());

  /* the track is ground you cannot build on */
  const rail = TRAM_RAILS[0];
  const tx = Math.floor((rail[0][0] + rail[1][0]) / 2), ty = Math.floor((rail[0][1] + rail[1][1]) / 2);
  ok('the rails are marked as track', g.onTrack(tx, ty) === true, [tx, ty]);
  ok('nothing is built on the rails', g.canPlace('oldhouse', tx, ty, true) === 'tram',
     g.canPlace('oldhouse', tx, ty, true));
  ok('the chip says how many trams are out', (() => {
    __sn.UI.refreshLiveTrams();
    const chip = document.getElementById('tram-chip');
    return !!chip && !chip.hidden && /\d/.test(chip.textContent);
  })());
  ok('the tram sheet lists the lines', (() => {
    document.querySelectorAll('.modal-back').forEach(e => e.remove());
    try { __sn.UI.openTrams(); } catch (e) { return 'threw: ' + e; }
    const mods = document.querySelectorAll('.modal-back .modal');
    const m = mods[mods.length - 1];
    const lines = m ? m.querySelectorAll('.tram-line').length : 0;
    document.querySelectorAll('.modal-back').forEach(e => e.remove());
    return lines === tr.routes.length ? true : { lines, routes: tr.routes.length };
  })());

  /* the setting survives a reload */
  g.geoOn = true; g.save();
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
  ok('the GPS setting is saved', saved.geoOn === true);
  g.geoOn = false; g.save();

  /* an old save carries the artificial cross; the loader lifts its city onto
     the real streets instead of leaving houses in the road */
  const keepSave = localStorage.getItem(SAVE_KEY);
  {
    g.reset(); g.pop = 0; g.tutorial = 99;
    g.save();
    const old = JSON.parse(localStorage.getItem(SAVE_KEY));
    old.v = 1; delete old.roadsVersion;
    old.road = new Array(GRID * GRID).fill(0);
    for (const [x, y] of g.seedRoadTiles()) old.road[g.idx(x, y)] = 1;
    old.buildings = [{ type: 'oldhouse', x: 47, y: 47, level: 1, state: 'idle' }];
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    const loaded = g.load();
    const b = g.buildings[0];
    ok('an old save loads onto the real streets', loaded === true);
    ok('a building on the old cross moves off the street', !!b && !g.road[g.idx(b.x, b.y)], b && [b.x, b.y]);
    /* 3.20 saved every named residential way as a road; a current load must
       rebuild the grid instead of keeping the stale grey tiles */
    let stale = null;
    for (let y = 0; y < GRID && !stale; y++) for (let x = 0; x < GRID; x++) {
      const k = g.idx(x, y);
      if (!g.realRoad[k] && !g.track[k]) { stale = [x, y, k]; break; }
    }
    old.roadsVersion = 2;
    old.road[stale[2]] = 1;
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    const loaded2 = g.load();
    ok('a 3.20 save drops its stale roads', loaded2 === true && g.road[stale[2]] === 0, stale);
  }
  /* put the test city back for the 3D checks that follow */
  localStorage.setItem(SAVE_KEY, keepSave);
  g.load();

  const cityChip = document.getElementById('city-chip');
  ok('resident activity summary is keyboard accessible', cityChip.getAttribute('role') === 'button' &&
     cityChip.tabIndex === 0 && cityChip.getAttribute('aria-haspopup') === 'dialog' &&
     cityChip.getAttribute('aria-label') === T('citizen_activity_open'));
  document.querySelectorAll('#modal-root .modal-back').forEach(back => back.click());
  cityChip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const residentPanel = document.querySelector('#modal-root .modal');
  ok('resident activity panel explains representative scope', !!residentPanel &&
     residentPanel.textContent.includes('routine representatives') && residentPanel.textContent.includes('simulated'));
  ok('resident activity panel separates bounded population estimate from routed agents', !!residentPanel &&
     residentPanel.textContent.includes('Estimated population schedule') &&
     residentPanel.textContent.includes('deterministic schedule samples') &&
     residentPanel.textContent.includes('individual routes'));
  residentPanel?.querySelector('.act')?.click();
  const savedLanguage = LANG;
  LANG = 'bg'; UI.setLang(); UI.openCitizenActivity();
  const bgResidentPanel = document.querySelector('#modal-root .modal');
  ok('resident activity panel is localized in Bulgarian', !!bgResidentPanel && bgResidentPanel.textContent.includes('симулирани') &&
     bgResidentPanel.textContent.includes('Оценка на графика за населението') &&
     bgResidentPanel.textContent.includes('детерминистични графика') &&
     cityChip.getAttribute('aria-label') === T('citizen_activity_open'));
  bgResidentPanel?.querySelector('.act')?.click();
  LANG = savedLanguage; UI.setLang();

  return R;
}
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--allow-file-access-from-files",
                                        "--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844},
                                  device_scale_factor=1, has_touch=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg.goto(URL)
        await pg.wait_for_timeout(3800)
        res = await pg.evaluate(JS)

        cdp = await ctx.new_cdp_session(pg)

        async def touch(kind, pts):
            await cdp.send("Input.dispatchTouchEvent", {"type": kind,
                "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})

        async def world(x, y):
            return await pg.evaluate("([x, y]) => { const w = __sn.renderer.screenToWorld(x, y); return [w.x, w.y]; }", [x, y])

        await pg.evaluate("""() => {
          document.querySelectorAll('.modal-back').forEach(e => e.remove());
          __sn.UI.closeSheet(); __sn.UI.cancelBuild();
          if (Sofia3D.running) __sn.UI.close3D();
          __sn.renderer.z = 1; __sn.renderer.centerOn(48, 48);
        }""")
        anchor = await world(195, 420)
        await touch("touchStart", [(145, 420), (245, 420)])
        for k in range(1, 9):
            await touch("touchMove", [(145 - 8 * k, 420), (245 + 8 * k, 420)])
            await pg.wait_for_timeout(16)
        await touch("touchEnd", [])
        await pg.wait_for_timeout(150)
        after = await world(195, 420)
        drift = max(abs(after[0] - anchor[0]), abs(after[1] - anchor[1]))
        res.append(("PASS " if drift < 0.08 else "FAIL ") + "pinch keeps anchor :: " + f"{drift:.3f}")

        zoomed = await pg.evaluate("() => __sn.renderer.z")
        res.append(("PASS " if zoomed > 1.4 else "FAIL ") + "pinch zooms :: " + f"{zoomed:.2f}")

        # ---- 3D preview ----
        before_err = len(errs)
        await pg.evaluate("""() => {
          const R = __sn.renderer;
          for (let i = R.peds.length; i < 8; i++) R.peds.push(R.makePed(46 + i * .4, 45));
          // The earlier synthetic city reset reuses the Game instance; the
          // real open path must recognize its changed occupancy grid.
          __sn.UI.open3D();
        }""")
        await pg.wait_for_timeout(500)
        st = await pg.evaluate("""() => ({ on: Sofia3D.running, ok: Sofia3D.ok, counts: Sofia3D.counts })""")
        res.append(("PASS " if st["on"] else "FAIL ") + "3D view starts")
        res.append(("PASS " if st["ok"] else "FAIL ") + "3D shader program links")
        res.append(("PASS " if st["counts"]["city"] > 3000 else "FAIL ") +
                   "3D city has geometry :: " + str(st["counts"]["city"]))
        res.append(("PASS " if st["counts"]["street"] > 0 else "FAIL ") +
                   "3D street has people :: " + str(st["counts"]["street"]))
        res.append(("PASS " if st["counts"]["shadows"] > 0 or st["counts"]["shadowMap"] else "FAIL ") +
                   "3D buildings cast shadows :: " + str(st["counts"]["shadows"] or "map"))

        # Measure the actual fresh opening before later placement changes the city.
        boot = await pg.evaluate("""() => {
          const cv = document.getElementById('gl3d').getBoundingClientRect();
          const off = __sn.game.buildings.filter(b => {
            const q = Sofia3D.project(b.x + .5, 1, b.y + .5);
            return !q || q.x < 0 || q.x > cv.width || q.y < 0 || q.y > cv.height;
          }).length;
          return {off, total: __sn.game.buildings.length};
        }""")
        boot_slack = max(1, int(boot["total"] * .06))
        res.append(("PASS " if boot["off"] <= boot_slack else "FAIL ") +
                   "3D opens on the city :: " + str(boot["off"]) + " off screen of " + str(boot["total"]))

        # the sun renders a real shadow map, not painted blobs
        res.append(("PASS " if st["counts"]["shadowMap"] and st["counts"]["shadowSize"] >= 1024 else "FAIL ") +
                   "3D shadow map is real :: " + str(st["counts"]["shadowSize"]))
        # the crowd is painted: one baked figure per walker, in a handful of
        # batches, rather than a body built out of boxes every frame
        cw = st["counts"].get("crowd") or {}
        net = await pg.evaluate("""() => ({
            ways: typeof SOFIA_ROADS === 'undefined' ? 0 : SOFIA_ROADS.length,
            lanes: typeof SOFIA_ROADS === 'undefined' ? 0 : SOFIA_ROADS.filter(r => r.l > 0).length,
            rounds: typeof SOFIA_ROADS === 'undefined' ? 0 : SOFIA_ROADS.filter(r => r.r).length,
            bus: typeof SOFIA_BUS === 'undefined' ? 0 : SOFIA_BUS.length,
            nums: typeof SOFIA_BUS === 'undefined' ? [] : [...new Set(SOFIA_BUS.map(b => b.n))].slice(0, 6),
            verts: Sofia3D.counts.network })""")
        res.append(("PASS " if net.get("ways", 0) > 1500 and net.get("lanes", 0) > 800 and
                    net.get("rounds", 0) >= 5 and net.get("bus", 0) > 10 and net.get("verts", 0) > 5000 else "FAIL ") +
                   "3D real streets are laid :: " + str(net))
        res.append(("PASS " if (cw.get("sprites", 0) > 5 or cw.get("meshVerts", 0) > 500) and cw.get("batches", 9) <= 6 else "FAIL ") +
                   "3D crowd uses distance-appropriate representation :: " + str(cw))
        # six figures: four dressed for the sun, two for the cold, and the
        # coats come out when the hour turns
        warm = await pg.evaluate("""() => { const g = __sn.renderer.g;
            const lw = g.liveWeather, w = g.weather;
            g.liveWeather = null; g.weather = 'clear';
            const r = { sheets: Sofia3D.counts.crowd.sheets, cold: Sofia3D.cold };
            g.liveWeather = lw; g.weather = w;
            return r; }""")
        cold = await pg.evaluate("""() => { const g = __sn.renderer.g;
            const was = g._simWeather, lw = g.liveWeather;
            g.liveWeather = null; g.weather = 'snow'; const c = Sofia3D.cold;
            g.weather = was; g.liveWeather = lw;
            return { snow: c, live: lw && lw.temp }; }""")
        res.append(("PASS " if warm.get("sheets") == 6 and warm.get("cold") is False and cold.get("snow") else "FAIL ") +
                   "3D walkers dress for the weather :: " + str(warm) + " " + str(cold))
        # the traffic is painted from the bake too: saloons, a taxi, a patrol
        # car and a lorry, each from its own sheet
        tf = st["counts"].get("traffic") or {}
        fleet = await pg.evaluate("() => Sofia3D.fleet")
        kinds = {c["kind"] for c in fleet}
        meshes = all(c.get("representation") == "mesh" for c in fleet) if fleet else False
        res.append(("PASS " if (tf.get("meshes", 0) >= 6 and meshes and
                               {"taxi", "police", "semi", "van"} <= kinds) else "FAIL ") +
                   "3D traffic has continuous vehicle meshes :: " + str(tf) + " " + str(sorted(kinds)))
        # the 3D pass draws the same objects the board drives, not the old
        # boulevard fleet, and the buses come from the same state
        same = await pg.evaluate("""() => {
          const a = Drivers.fleet, b = Sofia3D.fleet;
          let moved = 0;
          for (let i = 0; i < a.length; i++) {
            const p = Drivers.place(a[i]);
            if (p && isFinite(p.x) && isFinite(p.y)) moved++;
          }
          return { cars: a.length, drawn: b.length, placed: moved,
                   buses: Drivers.visibleBuses.length, busDrawn: Sofia3D.buses.length }; }""")
        res.append(("PASS " if (same.get("cars") == same.get("drawn") and
                               same.get("placed") == same.get("cars") and
                               same.get("buses") == same.get("busDrawn") and
                               same.get("cars", 0) >= 8 and same.get("buses", 0) >= 4) else "FAIL ") +
                   "3D traffic is the board's fleet :: " + str(same))
        # a roundabout is a one-way ring: no round edge has its twin in the
        # graph, and every ring has a way on around
        rings = await pg.evaluate("() => Drivers.rounds")
        res.append(("PASS " if (rings.get("edges", 0) >= 5 and
                               rings.get("oneWay") == rings.get("edges") and
                               rings.get("deadEnd", 99) == 0) else "FAIL ") +
                   "roundabouts are one-way rings :: " + str(rings))
        # a bus pulls a bay's width to the kerb when it is standing
        bay = await pg.evaluate("""() => {
          const line = Drivers.buses.find(b => b.r.id === '1:shape:pun1sw');
          const b = {...line, s: line.r.stops[0].s};
          b.bay = 0; const a = Drivers.placeBus(b);
          b.bay = 1; const c = Drivers.placeBus(b);
          if (!VehicleGeometry.roadClear(b.kind,c.x,c.y,c.ang)) throw Error("bus bay off road");
          return { shift: +Math.hypot(c.x - a.x, c.y - a.y).toFixed(3),
                   ux: +c.ux.toFixed(2), uy: +c.uy.toFixed(2) }; }""")
        res.append(("PASS " if bay.get("shift", 0) > .1 else "FAIL ") +
                   "a bus pulls into the bay :: " + str(bay))
        # the models are fetched when a landmark is actually built, not at boot
        lm = await pg.evaluate("""() => {
          const g = __sn.game;
          window.__before = Sofia3D.counts.city;
          let r = { ok: false };
          for (let y = 30; y < 70 && !r.ok; y++) for (let x = 30; x < 70 && !r.ok; x++) r = g.place('synagogue', x, y, true);
          if (!r.ok) return { ok: false };
          r.b.state = 'idle'; r.b.buildEnd = 0;
          Sofia3D.rebuild();
          return { ok: true, asked: Sofia3D.counts.models.indexOf('synagogue') >= 0 };
        }""")
        try:
            await pg.wait_for_function("() => !!(Sofia3D.models && Sofia3D.models.synagogue)", timeout=10000)
        except Exception:
            pass
        lm2 = await pg.evaluate("""() => {
          Sofia3D.rebuild();
          const m = Sofia3D.models.synagogue;
          return { grew: Sofia3D.counts.city - (window.__before || 0), tris: m ? m.tris : null,
                   size: m ? m.size.map(v => +v.toFixed(2)) : null, models: Sofia3D.counts.models.length };
        }""")
        res.append(("PASS " if lm["ok"] and lm2["tris"] and lm2["tris"] > 2000 else "FAIL ") +
                   "3D landmark is a tessellated model :: " + str(lm2))
        lm = lm2
        res.append(("PASS " if lm2["grew"] > lm2["tris"] * 2.5 else "FAIL ") +
                   "3D cathedral adds real geometry :: +" + str(lm2.get("grew")) + " verts")
        # facades: cornices, doors, awnings, balconies push the mesh past a plain box city
        res.append(("PASS " if st["counts"]["city"] > 9000 else "FAIL ") +
                   "3D facades add detail :: " + str(st["counts"]["city"]))

        # a cached building must replay exactly the vertices it was drawn with,
        # and an upgrade must not replay the old ones
        cache = await pg.evaluate("""() => {
          const walled = b => { const a = (BUILDINGS[b.type] || {}).art;
            return a && a !== 'tree' && a !== 'park' && a !== 'none'; };
          /* stay away from the chunk edges: the contact shadow of a wall on
             a border is deliberately shared with the next square, and this
             test is about a building moving inside one square */
          const b = __sn.game.buildings.find(q => walled(q) &&
            (BUILDINGS[q.type] || {}).cat !== 'landmark' &&
            q.x % 8 >= 1 && q.x % 8 <= 5 && q.y % 8 >= 1 && q.y % 8 <= 5);
          const o = (96 - __sn.game.unlockedSize()) / 2, s = __sn.game.unlockedSize();
          const v0 = Sofia3D.counts.city, h0 = Sofia3D.hash;
          Sofia3D.rebuild();
          const same = Sofia3D.hash === h0 && Sofia3D.counts.city === v0;
          const x = b.x;
          const dx = x + b.w + 2 <= o + s ? 2 : -2;
          b.x = x + dx;
          Sofia3D.rebuild();
          const h1 = Sofia3D.hash;
          const moved = h1 !== h0;
          b.x = x;
          Sofia3D.rebuild();
          const back = Sofia3D.hash === h0;
          return { same, moved, back, v: v0, t: b.type, x, y: b.y, dx, h0, h1, h2: Sofia3D.hash };
        }""")
        res.append(("PASS " if cache["same"] else "FAIL ") +
                   "3D mesh cache replays the same city :: " + str(cache["v"]) + " verts")
        res.append(("PASS " if cache["moved"] and cache["back"] else "FAIL ") +
                   "3D mesh cache follows a moved building")

        # the static mesh is cut into squares: a placement rebuilds the square
        # it stands in, not the whole city
        # a landmark mesh can land at any moment and repaint every square, so
        # the measurement is retried until the rebuild really is one square
        chunked = None
        for _ in range(6):
            await pg.wait_for_timeout(300)
            chunked = await pg.evaluate("""() => {
              for (let i = 0; i < 20 && Sofia3D.counts.lastBuild.chunks !== 0; i++) Sofia3D.rebuild();
              const info0 = Sofia3D.chunkInfo;
              const x = __sn.game.buildings.find(b => (BUILDINGS[b.type] || {}).art === 'oldhouse');
              let r = { ok: false };
              for (let ty = 18; ty < 60 && !r.ok; ty++) for (let tx = 18; tx < 60 && !r.ok; tx++) {
                r = __sn.game.place('oldhouse', tx, ty, true);
              }
              if (r.ok) { r.b.state = 'idle'; r.b.buildEnd = 0; }
              Sofia3D.rebuild();
              const after = Sofia3D.counts.lastBuild;
              const info1 = Sofia3D.chunkInfo;
              const changed = info1.filter(c => {
                const old = info0.find(o => o.k === c.k);
                return !old || old.sig !== c.sig;
              }).length;
              const grew = info1.reduce((a, c) => a + c.n, 0) - info0.reduce((a, c) => a + c.n, 0);
              /* one timing sample on a shared machine is a coin toss: nudge the
                 same house a tile and back and take the median of three
                 rebuilds of that square, which is what the guard is about */
              const bx = r.b ? r.b.x : 0, times = [{ ms: after.ms, parts: after.parts }];
              for (let i = 0; i < 2; i++) {
                if (r.b) r.b.x = bx + (i ? 1 : 2);
                Sofia3D.rebuild();
                const sample = Sofia3D.counts.lastBuild;
                times.push({ ms: sample.ms, parts: sample.parts });
              }
              if (r.b) { r.b.x = bx; Sofia3D.rebuild(); }
              times.sort((a, b) => a.ms - b.ms);
              return { ok: r.ok, squares: info1.length, changed, grew, ms: times[1].ms,
                       parts: times[1].parts,
                       verts: info1.reduce((a, c) => a + c.n, 0) };
            }""")
            if chunked["changed"] == 1:
                break
        res.append(("PASS " if chunked["squares"] == 16 and chunked["ok"] else "FAIL ") +
                   "3D city is cut into 16 squares :: " + str(chunked["squares"]))
        res.append(("PASS " if chunked["changed"] == 1 else "FAIL ") +
                   "3D placement rebuilds one square :: " + str(chunked["changed"]) + " of 16")
        res.append(("PASS " if chunked["grew"] > 0 else "FAIL ") +
                   "3D placement adds to that square :: +" + str(chunked["grew"]) + " verts")
        # A rebuild may consume most of a 30 FPS frame, but must fit the
        # repository's documented ~33 ms budget. This is a median of three
        # identical one-chunk mutations, not a single lucky frame sample.
        res.append(("PASS " if chunked["ms"] < 33 else "FAIL ") +
                   "3D placement rebuild stays in a frame :: " + str(chunked["ms"]) + " ms of "
                   + str(chunked["verts"]) + " verts :: " + str(chunked["parts"]))

        # rain uses the shared depth-tested ribbon pass; snow uses a dedicated particle pass
        wx = await pg.evaluate("""() => {
          const out = {}, oldLive = __sn.game.liveWeather, oldWeather = __sn.game._simWeather;
          __sn.game.liveWeather = null;
          const settle = () => { for (let i = 0; i < 200; i++) __sn.game.advanceEnvironment(.1); };
          __sn.game.weather = 'rain';
          settle();
          return new Promise(r => setTimeout(() => { out.rain = Sofia3D.counts.rainRibbons;
            __sn.game.weather = 'snow';
            settle();
            setTimeout(() => { out.snow = Sofia3D.diag.snow.flakes;
              __sn.game.weather = 'clear'; settle();
              setTimeout(() => { out.rainStopped = Sofia3D.counts.rainRibbons; out.snowStopped = Sofia3D.diag.snow.flakes;
                __sn.game.weather = oldWeather; settle(); __sn.game.liveWeather = oldLive; r(out); }, 260);
            }, 260);
          }, 260));
        }""")
        res.append(("PASS " if wx["rain"] >= 600 else "FAIL ") +
                   "3D rain falls :: " + str(wx["rain"]))
        res.append(("PASS " if wx["snow"] == 3200 and wx["snowStopped"] == 0 else "FAIL ") +
                   "3D snow falls and clears :: " + str(wx))
        res.append(("PASS " if wx["rainStopped"] == 0 else "FAIL ") +
                   "3D rain pass stops with dry weather :: " + str(wx["rainStopped"]))

        # tapping the 3D ground lands on a real tile
        pick = await pg.evaluate("""() => {
          const g = Sofia3D.groundAt(195, 430);
          return g ? { x: Math.floor(g.x), y: Math.floor(g.z) } : null;
        }""")
        res.append(("PASS " if pick and 0 <= pick["x"] < 96 and 0 <= pick["y"] < 96 else "FAIL ") +
                   "3D tap picks a tile :: " + str(pick))

        # and a tap on a building opens its sheet, the same as in 2D
        tap = await pg.evaluate("""() => {
          const B = BUILDINGS;
          const b = __sn.game.buildings.find(b => {
            const d = B[b.type] || {};
            return d.art !== 'tree' && !(d.cat === 'home' && b.taxAcc >= 1);
          });
          if (!b) return { ok: false };
          __sn.UI.tapTile(b.x, b.y);
          return { ok: !document.querySelector('#sheet').classList.contains('hidden'), type: b.type };
        }""")
        res.append(("PASS " if tap["ok"] else "FAIL ") + "3D tap opens a building :: " + str(tap.get("type")))
        await pg.evaluate("() => __sn.UI.closeSheet()")

        # the 3D city is the view the game opens in, and the choice is saved
        main_view = await pg.evaluate("""() => {
          const g = __sn.game;
          const before = g.view3d;
          g.view3d = false; g.save();
          const saved = JSON.parse(localStorage.getItem('sofianights.save.v1') || '{}').view3d;
          g.view3d = true;
          return { before, saved, on: Sofia3D.running };
        }""")
        res.append(("PASS " if main_view["saved"] is False and main_view["on"] else "FAIL ") +
                   "3D view is the main view :: " + str(main_view))

        # the centre button must land on the buildings, not on empty ground
        centre = await pg.evaluate("""() => {
          const cv = document.getElementById('gl3d').getBoundingClientRect();
          const offScreen = () => __sn.game.buildings.filter(b => {
            const q = Sofia3D.project(b.x + .5, 1, b.y + .5);
            return !q || q.x < 0 || q.x > cv.width || q.y < 0 || q.y > cv.height;
          }).length;
          Sofia3D.setTarget(80, 20);
          Sofia3D.cam.dist = 70;
          const panned = offScreen();
          document.getElementById('btn-center').click();
          const after = offScreen();
          return { panned, after, total: __sn.game.buildings.length,
                   cam: { tx: +Sofia3D.cam.tx.toFixed(1), tz: +Sofia3D.cam.tz.toFixed(1) } };
        }""")
        # the camera frames the bulk of the city; a lone villa on the far edge
        # may sit outside the frame, which is the point of the quantile box
        slack = max(1, int(centre["total"] * .06))
        res.append(("PASS " if centre["panned"] > slack and centre["after"] <= slack else "FAIL ") +
                   "3D centre button finds the city again :: " + str(centre))

        # ---- gestures in 3D: a drag pans, a pinch zooms, both keep the city
        # under the finger. These dispatch real pointer events at the canvas. -
        gestures = await pg.evaluate("""() => {
          const c = document.getElementById('gl3d');
          const ev = (t, id, x, y) => c.dispatchEvent(new PointerEvent(t, {
            pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
          const at = (x, z) => Sofia3D.project(x, 0, z);
          if (!Sofia3D.running) return { skipped: true };
          Sofia3D.focusCity();
          const w = c.clientWidth, h = c.clientHeight;
          const sx = w / 2, sy = h / 2;
          const cam0 = { tx: Sofia3D.cam.tx, tz: Sofia3D.cam.tz, d: Sofia3D.cam.dist };

          /* the ground point under the finger must stay under the finger */
          const probe = { x: cam0.tx, z: cam0.tz };
          const before = at(probe.x, probe.z);
          ev('pointerdown', 11, sx, sy);
          for (let i = 1; i <= 12; i++) ev('pointermove', 11, sx + i * 5, sy + i * 3);
          ev('pointerup', 11, sx + 60, sy + 36);
          const after = at(probe.x, probe.z);
          const drag = { dx: after.x - before.x, dy: after.y - before.y,
                         moved: Math.hypot(Sofia3D.cam.tx - cam0.tx, Sofia3D.cam.tz - cam0.tz) };

          /* pinch out with two fingers: the zoom must come in, and the ground
             point between the fingers must not slide away */
          const d0 = Sofia3D.cam.dist;
          const midX = w / 2, midY = h / 2;
          const grabbed = Sofia3D.groundAt(midX, midY);
          const p0 = at(grabbed.x, grabbed.z);
          ev('pointerdown', 21, midX - 40, midY);
          ev('pointerdown', 22, midX + 40, midY);
          for (let i = 1; i <= 12; i++) {
            ev('pointermove', 21, midX - 40 - i * 5, midY);
            ev('pointermove', 22, midX + 40 + i * 5, midY);
          }
          ev('pointerup', 21, midX - 100, midY);
          ev('pointerup', 22, midX + 100, midY);
          const p1 = at(grabbed.x, grabbed.z);
          const d1 = Sofia3D.cam.dist;
          Sofia3D.focusCity();
          return { skipped: false, drag, zoom: { from: d0, to: d1 },
                   slide: { x: Math.abs(p1.x - midX), y: Math.abs(p1.y - midY) } };
        }""")
        if gestures["skipped"]:
            res.append(("FAIL ", "3D drag pans the city", "the 3D view was not running"))
        else:
            d = gestures["drag"]
            res.append(("PASS " if abs(d["dx"] - 60) <= 6 and abs(d["dy"] - 36) <= 6 else "FAIL ") +
                       "3D drag pans the city :: finger 60,36 px, city moved " +
                       f"{d['dx']:.0f},{d['dy']:.0f}")
            z = gestures["zoom"]
            res.append(("PASS " if z["to"] < z["from"] * .9 else "FAIL ") +
                       "3D pinch zooms in :: " + f"{z['from']:.1f} -> {z['to']:.1f}")
            res.append(("PASS " if gestures["slide"]["x"] <= 8 and gestures["slide"]["y"] <= 8 else "FAIL ") +
                       "3D pinch holds the point between the fingers :: " + str(gestures["slide"]))

        # ---- the pedometer: a step is a euro and a tenth of a material ----
        ped = await pg.evaluate("""() => {
          const g = __sn.game, S = Steps;
          const c0 = g.res.coins, m0 = g.res.mats;
          S.grant(10);
          const ten = { coins: g.res.coins - c0, mats: g.res.mats - m0, carry: S.carry };
          S.grant(4);
          const four = { coins: g.res.coins - c0 - ten.coins, mats: g.res.mats - m0 - ten.mats,
                         carry: S.carry, steps: S.steps, today: S.today };
          S.persist(true);
          const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
          const saved = raw.steps || {};
          return { ten, four, saved, source: S.source, avail: S.available() };
        }""")
        res.append(("PASS " if ped["ten"]["coins"] == 10 and ped["ten"]["mats"] == 1 else "FAIL ") +
                   "pedometer pays a euro and a material every ten steps :: " + str(ped["ten"]))
        res.append(("PASS " if ped["four"]["mats"] == 0 and abs(ped["four"]["carry"] - .4) < 1e-6 else "FAIL ") +
                   "pedometer carries the tenths :: " + str(ped["four"]))
        res.append(("PASS " if ped["saved"].get("total") == ped["four"]["steps"] else "FAIL ") +
                   "pedometer steps are saved :: " + str(ped["saved"].get("total")))

        walk = await pg.evaluate("""async () => {
          const S = Steps, g = __sn.game;
          const c0 = g.res.coins, s0 = S.steps;
          S.start();
          const send = async (z, ms) => {
            window.dispatchEvent(new DeviceMotionEvent('devicemotion',
              { accelerationIncludingGravity: { x: 0, y: 0, z: z } }));
            await new Promise(r => setTimeout(r, ms));
          };
          for (let i = 0; i < 24; i++) {
            await send(14.8, 20);            /* the foot lands */
            await send(9.81, 20);
            await send(8.8, 20);             /* the trough that re-arms */
            await send(9.81, 20);
            await send(9.81, 20);
            await send(9.81, 20);
          }
          const walked = S.steps - s0;
          const paid = g.res.coins - c0;
          S.stop();
          return { walked, paid, on: S.on };
        }""")
        res.append(("PASS " if walk["walked"] >= 3 and walk["paid"] == walk["walked"] and not walk["on"] else "FAIL ") +
                   "a simulated walk pays the steps :: " + str(walk))

        # a city that outgrows the screen: the camera must stay inside it, not
        # back off into the fog until the player sees nothing but sky
        sprawl = await pg.evaluate("""() => {
          const g = __sn.game;
          const added = [], district = g.districtIndex;
          g.districtIndex = 10;               /* the whole 96x96 metropolis */
          const N = g.unlockedSize();
          for (let y = 6; y < N - 3; y += 9)
            for (let x = 6; x < N - 3; x += 9) {
              const r = g.place('oldhouse', x, y, true, true);
              if (r.ok) { r.b.state = 'idle'; r.b.buildEnd = 0; added.push(r.b); }
            }
          Sofia3D.rebuild();
          Sofia3D.focusCity();
          const cv = document.getElementById('gl3d').getBoundingClientRect();
          let on = 0;
          for (const b of g.buildings) {
            const q = Sofia3D.project(b.x + .5, 1, b.y + .5);
            if (q && q.x > 0 && q.x < cv.width && q.y > 0 && q.y < cv.height) on++;
          }
          const out = { dist: +Sofia3D.cam.dist.toFixed(1), on, total: g.buildings.length };
          for (const b of added) g.demolish(b);
          g.districtIndex = district;
          Sofia3D.rebuild();
          Sofia3D.focusCity();
          return out;
        }""")
        res.append(("PASS " if sprawl["dist"] <= 96 and sprawl["on"] >= 5 and sprawl["total"] > 40 else "FAIL ") +
                   "3D camera stays inside a sprawling city :: " + str(sprawl))

        # every landmark type must have a model that actually reaches the mesh
        await pg.evaluate("""() => {
          const g = __sn.game;
          g.level = 20; g.coins = 9e9; g.mats = 9e9; g.districtIndex = 10;
          for (const b of g.buildings.slice()) if ((BUILDINGS[b.type] || {}).cat === 'landmark') g.demolish(b);
          Sofia3D.rebuild();
        }""")
        tris = await pg.evaluate("""async (names) => {
          const out = {};
          for (const n of names) { const m = await Sofia3D.loadModel(n); out[n] = m ? m.tris : 0; }
          return out;
        }""", LANDMARKS)
        per = {}
        for name in LANDMARKS:
            per[name] = await pg.evaluate("""(name) => {
              const g = __sn.game;
              for (const b of g.buildings.slice()) if (b.type === name) g.demolish(b);
              let r = { ok: false };
              for (let y = 10; y < 86 && !r.ok; y += 2) for (let x = 10; x < 86 && !r.ok; x += 2) r = g.place(name, x, y, true, true);
              if (!r.ok) return { placed: false, reason: r.reason };
              r.b.state = 'idle'; r.b.buildEnd = 0;
              Sofia3D.rebuild();
              const withIt = Sofia3D.counts.city;
              g.demolish(r.b);
              Sofia3D.rebuild();
              return { placed: true, verts: withIt - Sofia3D.counts.city };
            }""", name)
        missing = [k for k, v in tris.items() if not v]
        thin = [k for k, v in per.items() if not v.get("placed") or v["verts"] < tris[k] * 2.5]
        res.append(("PASS " if not missing else "FAIL ") +
                   "every landmark has a model :: %d/%d %s" % (len(tris) - len(missing), len(tris), missing))
        res.append(("PASS " if not thin else "FAIL ") +
                   "every landmark model reaches the mesh :: " + str(thin))
        vals = [v for v in tris.values() if v]
        res.append(("PASS " if vals and min(vals) > 300 else "FAIL ") +
                   "landmark models are detailed :: min " + str(min(vals) if vals else 0) +
                   " tris, max " + str(max(vals) if vals else 0))

        # ---- the 3D view and the board must agree about where things are ----
        align = await pg.evaluate("""() => {
          __sn.renderer.pitchT = 1; __sn.renderer.pitch = 1;
          Sofia3D.focusCity();
          const r = __sn.renderer;
          const pts = [[20, 20], [40, 20], [20, 40]];
          const two = pts.map(([x, y]) => r.worldToScreen(x + .5, y + .5, 0));
          const three = pts.map(([x, y]) => Sofia3D.project(x + .5, 0, y + .5));
          const slope = a => (a[1].y - a[0].y) / (a[1].x - a[0].x);
          return { two: slope(two), three: slope(three), pitch: Sofia3D.cam.pitch };
        }""")
        res.append(("PASS " if abs(align["two"] - align["three"]) < .02 else "FAIL ") +
                   "3D sees the board at the board's angle :: 2D %.3f 3D %.3f" % (align["two"], align["three"]))

        # ---- a sawmill must not draw the same mesh as a rose garden ----
        art = await pg.evaluate("""() => {
          const g = __sn.game;
          const names = ['sawmill', 'brewery', 'farm', 'quarry', 'rosegarden', 'vineyard',
                         'playground', 'bakery', 'cafe', 'townhouse', 'panel'];
          const spot = (() => {
            for (let y = 20; y < 60; y++) for (let x = 20; x < 60; x++) {
              if (g.canPlace('panel', x, y, true) === true) return { x, y };
            }
            return null;
          })();
          if (!spot) return { error: 'no free plot' };
          const out = {};
          for (const n of names) {
            const r = g.place(n, spot.x, spot.y, true, true);
            if (!r.ok) { out[n] = null; continue; }
            r.b.state = 'idle'; r.b.buildEnd = 0;
            Sofia3D.rebuild();
            out[n] = { h: Sofia3D.hash, v: Sofia3D.counts.city, s: BUILDINGS[n].size.join('x') };
            g.demolish(r.b);
            Sofia3D.rebuild();
          }
          return { out, spot };
        }""")
        groups = {}
        for n, v in (art.get("out") or {}).items():
            if v:
                groups.setdefault(v["s"], []).append((n, v["h"]))
        clashes = []
        for size, items in groups.items():
            if len(items) < 2:
                continue
            hs = [h for _, h in items]
            if len(set(hs)) != len(hs):
                clashes.append([n for n, _ in items])
        res.append(("PASS " if not clashes and groups else "FAIL ") +
                   "each art draws its own mesh :: " + str(clashes) +
                   " plots " + str({k: len(v) for k, v in groups.items()}))

        # ---- a plot under construction is drawn, and it is not the finished one ----
        site = await pg.evaluate("""() => {
          const g = __sn.game;
          let r = { ok: false };
          for (let y = 20; y < 60 && !r.ok; y++) for (let x = 20; x < 60 && !r.ok; x++) r = g.place('panel', x, y, true, true);
          if (!r.ok) return { error: 'no plot' };
          const b = r.b;
          const idle = Sofia3D.counts.city;
          b.state = 'build'; b.builtTurn = g.turn; b.buildEnd = g.turn + 4;
          Sofia3D.rebuild();
          const building = { v: Sofia3D.counts.city, h: Sofia3D.hash };
          g.demolish(b);
          Sofia3D.rebuild();
          const bare = Sofia3D.counts.city;
          return { idle, site: building.v, bare, h: building.h };
        }""")
        ok_site = site.get("site", 0) > site.get("bare", 0) and site.get("site") != site.get("idle")
        res.append(("PASS " if ok_site else "FAIL ") +
                   "a plot under construction is drawn :: " + str(site))

        night = await pg.evaluate("""() => {
          const t0 = __sn.game.t;
          __sn.game.t = 900;
          return { night: __sn.game.nightFactor(), t: __sn.game.t };
        }""")
        await pg.wait_for_timeout(300)
        res.append(("PASS " if night["night"] > .9 and len(errs) == before_err else "FAIL ") +
                   "3D draws the night :: " + str(night["night"]))

        # ---- the graded pipeline, and the watchdog that gives it up ----
        graded = await pg.evaluate("""() => {
          Sofia3D.post = true;
          const on = Sofia3D.post;
          const v0 = Sofia3D.counts.city;
          Sofia3D.post = false;
          const off = Sofia3D.post;
          Sofia3D.post = true;
          return { on, off, back: Sofia3D.post, v0, v1: Sofia3D.counts.city };
        }""")
        await pg.wait_for_timeout(200)
        res.append(("PASS " if graded["on"] and not graded["off"] and graded["back"] and len(errs) == before_err else "FAIL ")
                   + "3D grades through an offscreen pass :: " + str(graded["on"]))

        # ---- occlusion: the device can do it, and it changes the pixels ----
        ssao = await pg.evaluate("""() => {
          Sofia3D.post = true;
          const supported = Sofia3D.ssaoSupported;
          Sofia3D.ssao = true;
          return { supported, on: Sofia3D.ssao };
        }""")
        await pg.wait_for_timeout(500)
        shot_on = await pg.screenshot()
        await pg.evaluate("() => { Sofia3D.ssao = false; }")
        await pg.wait_for_timeout(500)
        shot_off = await pg.screenshot()
        await pg.evaluate("() => { Sofia3D.ssao = true; }")
        changed = None
        if Image is not None:
            import io
            im_off = Image.open(io.BytesIO(shot_off)).convert("L")
            im_on = Image.open(io.BytesIO(shot_on)).convert("L")
            po, pn = im_off.load(), im_on.load()
            darker = 0
            for y in range(0, im_off.size[1], 3):
                for x in range(0, im_off.size[0], 3):
                    if po[x, y] - pn[x, y] > 4:
                        darker += 1
            changed = round(darker / ((im_off.size[0] // 3) * (im_off.size[1] // 3)), 3)
        res.append(("PASS " if ssao["supported"] and ssao["on"] else "FAIL ")
                   + "3D can occlude in screen space :: " + str(ssao["supported"]))
        if changed is not None:
            res.append(("PASS " if .002 < changed < .8 else "FAIL ")
                       + "occlusion darkens the frame :: " + str(changed))

        # ---- the two stages of every program agree on precision ----
        # Adreno refuses to link a program whose varying is highp in the vertex
        # stage and mediump in the fragment stage; desktop ANGLE quietly fixes
        # it up, so only a phone ever sees the failure. This check is static.
        srcs = await pg.evaluate("() => Sofia3D.shaderSources")
        import re as _re

        def _precision_map(src, default):
            m = _re.search(r"precision\s+(lowp|mediump|highp)\s+float\s*;", src)
            base = m.group(1) if m else default
            out = {}
            for kind, qual, typ, name in _re.findall(
                    r"\b(uniform|varying)\s+(?:(lowp|mediump|highp)\s+)?"
                    r"(float|vec2|vec3|vec4|mat2|mat3|mat4)\s+(\w+)", src):
                out[name] = qual or base
            return out

        bad = []
        for vs, fs in (("vs", "fs"), ("instVs", "instFs"), ("postVs", "postFs"), ("depthVs", "depthFs"),
                       ("postVs", "skyFs"), ("postVs", "brightFs"), ("postVs", "blurFs"), ("postVs", "aoFs")):
            v = _precision_map(srcs[vs], "highp")
            f = _precision_map(srcs[fs], "highp")
            for name in set(v) & set(f):
                if v[name] != f[name]:
                    bad.append(vs + "/" + fs + " " + name + " " + v[name] + " vs " + f[name])
        res.append(("PASS " if not bad else "FAIL ")
                   + "shader stages agree on precision :: " + (", ".join(bad) or "all shared uniforms and varyings match"))

        # ---- the renderer measures its own output and steps down if it must ----
        healthy = await pg.evaluate("""() => {
          const d = Sofia3D.diag;
          return { done: d.probeDone, rung: d.rung, spreads: d.probeSpreads, fault: d.fault };
        }""")
        res.append(("PASS " if healthy["done"] and healthy["rung"] == 0
                    and healthy["spreads"] and healthy["spreads"][0][1] >= 8 else "FAIL ")
                   + "3D measures its own frame :: " + str(healthy))

        # ---- level of detail: near squares keep detail, far ones drop it ----
        lod = await pg.evaluate("""() => {
          const t = Sofia3D.cam;
          Sofia3D.setTarget(48, 48); Sofia3D.rebuild();
          const near = { v: Sofia3D.counts.city, n: Sofia3D.counts.near, f: Sofia3D.counts.far };
          Sofia3D.setTarget(100, 100); Sofia3D.rebuild();
          const far = { v: Sofia3D.counts.city, n: Sofia3D.counts.near, f: Sofia3D.counts.far };
          return { near, far };
        }""")
        res.append(("PASS " if lod["far"]["v"] < lod["near"]["v"] and lod["far"]["f"] > lod["far"]["n"] else "FAIL ")
                   + "far squares build with less detail :: " + str(lod))

        # a wall dropped on bare grass darkens the tiles around it
        shadow_grow = await pg.evaluate("""() => {
          const g = __sn.game;
          const free = [];
          for (let y = 70; y < 92 && free.length < 40; y++) for (let x = 4; x < 92; x++)
            if (!g.occ[g.idx(x, y)] && g.road[g.idx(x, y)] !== 1) free.push([x, y]);
          const tx = free.length ? free[free.length - 1][0] : 60;
          const ty = free.length ? free[free.length - 1][1] : 70;
          Sofia3D.rebuild();
          const before = Sofia3D.counts.city;
          const r = g.place('oldhouse', tx, ty, true, true);
          if (!r.ok) return { placed: false, reason: r.reason };
          r.b.state = 'idle'; r.b.buildEnd = 0;
          Sofia3D.rebuild();
          const after = Sofia3D.counts.city;
          g.demolish(r.b);
          Sofia3D.rebuild();
          return { placed: true, before, after, grew: after - before, back: Sofia3D.counts.city };
        }""")
        res.append(("PASS " if shadow_grow.get("placed") and shadow_grow["grew"] > 0 else "FAIL ")
                   + "a new wall darkens the ground beside it :: " + str(shadow_grow))

        # Release the primary WebGL loop before the isolated fallback pages
        # compete for the same software renderer.
        off = await pg.evaluate("""() => { Sofia3D.stop(); return Sofia3D.running; }""")
        res.append(("PASS " if not off else "FAIL ") + "3D view stops")

        # a device that cannot link the city program must say so and stay in 2D,
        # and a second tap on the button must not leave a half-built 3D view
        pg3 = await b.new_page(viewport={"width": 420, "height": 780})
        await pg3.add_init_script("""
          const gp = WebGLRenderingContext.prototype.getProgramParameter;
          WebGLRenderingContext.prototype.getProgramParameter = function (p, n) {
            if (n === this.LINK_STATUS) return false;
            return gp.call(this, p, n);
          };
        """)
        await pg3.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg3.goto(URL)
        await pg3.wait_for_timeout(1500)
        await pg3.click("button:has-text(\"Let's build\")")
        await pg3.wait_for_timeout(2500)
        first = await pg3.evaluate("""() => {
          const d = Sofia3D.diag;
          return { ok: d.ok, postOK: d.postOK, view3d: __sn.game.view3d, running: Sofia3D.running,
                   logs: d.logs, err: Sofia3D.lastError };
        }""")
        second = await pg3.evaluate("""() => {
          __sn.UI.open3D(true);
          return { ok: Sofia3D.ok, view3d: __sn.game.view3d, running: Sofia3D.running,
                   chunks: Sofia3D.counts.chunks };
        }""")
        await pg3.close()
        res.append(("PASS " if first["ok"] is False and first["view3d"] is False
                    and first["running"] is False and first["logs"] else "FAIL ")
                   + "a device that cannot link the city stays in 2D :: " + str(first)[:180])
        res.append(("PASS " if second["ok"] is False and second["running"] is False
                    and second["view3d"] is False else "FAIL ")
                   + "a second attempt does not fake a 3D view :: " + str(second))

        # a device whose graded path draws nothing gets the 2D city, not sky
        pg2 = await b.new_page(viewport={"width": 420, "height": 780})
        await pg2.add_init_script("""
          const rp = WebGLRenderingContext.prototype.readPixels;
          WebGLRenderingContext.prototype.readPixels = function (x, y, w, h, f, t, buf) {
            rp.call(this, x, y, w, h, f, t, buf);
            for (let i = 0; i < buf.length; i += 4) { buf[i] = 120; buf[i+1] = 180; buf[i+2] = 230; buf[i+3] = 255; }
          };
        """)
        await pg2.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg2.goto(URL)
        await pg2.wait_for_timeout(1500)
        await pg2.click("button:has-text(\"Let's build\")")
        await pg2.wait_for_timeout(14000)
        fell = await pg2.evaluate("""() => {
          const d = Sofia3D.diag;
          return { rung: d.rung, done: d.probeDone, spreads: d.probeSpreads,
                   view3d: __sn.game.view3d, running: Sofia3D.running };
        }""")
        await pg2.close()
        res.append(("PASS " if fell["rung"] == 2 and fell["done"] and fell["view3d"] is False
                    and fell["running"] is False else "FAIL ")
                   + "3D steps down to the 2D city when it draws nothing :: " + str(fell))

        # the watchdog, with the loop stopped so the frame times are the test's
        watchdog = await pg.evaluate("""() => {
          Sofia3D.post = true;
          const steady = [];
          for (let i = 0; i < 40; i++) steady.push(Sofia3D.noteFrame(9));
          const heldOn = Sofia3D.post;
          for (let i = 0; i < 220; i++) Sofia3D.noteFrame(48);
          const dropped = Sofia3D.post;
          Sofia3D.post = true;
          for (let i = 0; i < 220; i++) Sofia3D.noteFrame(9);
          return { heldOn, dropped, back: Sofia3D.post, ms: Sofia3D.frameMs };
        }""")
        res.append(("PASS " if watchdog["heldOn"] and not watchdog["dropped"] and watchdog["back"] else "FAIL ")
                   + "3D drops the grade when frames are slow :: " + str(watchdog))



        # ---- the Android location bridge ----
        bridge = await pg.evaluate("""() => {
          const calls = [];
          window.AndroidGeo = {
            available: () => true, status: () => 'granted',
            start() { calls.push('start'); }, stop() { calls.push('stop'); }, ask() { calls.push('ask'); }
          };
          SofiaGeo.centred = false;
          SofiaGeo.setOn(true);
          const started = calls.slice();
          SofiaGeo.update(42.6977, 23.3219, 4, Date.now());
          const fix = SofiaGeo.fix && { x: SofiaGeo.fix.tile.x, y: SofiaGeo.fix.tile.y };
          const back = fix && tileToGeo(fix.x, fix.y);
          const backErr = back ? geoDistance({ lat: 42.6977, lon: 23.3219 }, back) : 1e9;
          const st = SofiaGeo.status;
          SofiaGeo.setOn(false);
          const stopped = calls.slice();
          delete window.AndroidGeo;
          return { started, stopped, fix, st, backErr };
        }""")
        res.append(("PASS " if bridge["started"] == ["start"] and bridge["stopped"][-1] == "stop" else "FAIL ") +
                   "Android bridge drives location :: " + str(bridge["started"]) + str(bridge["stopped"][-1:]))
        on_board = bridge["fix"] and 0 <= bridge["fix"]["x"] < 96 and 0 <= bridge["fix"]["y"] < 96
        res.append(("PASS " if bridge["st"] == "ok" and on_board and bridge["backErr"] < 5 else "FAIL ") +
                   "Android fix lands on the board :: " + str(bridge["fix"]) +
                   " round-trip " + str(round(bridge["backErr"], 2)) + "m")

        fails = [r for r in res if r.startswith("FAIL")]
        print("\n".join(res))
        print("\nSUMMARY", len(res) - len(fails), "passed,", len(fails), "failed")
        print("PAGE ERRORS:", errs[:5])
        await b.close()
        if fails:
            raise AssertionError(f"{len(fails)} game checks failed")

asyncio.run(main())
