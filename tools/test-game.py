#!/usr/bin/env python3
"""Headless functional tests for SofiaNights.

Usage:  python3 tools/test-game.py
Requires: pip install playwright && playwright install chromium
"""
import asyncio
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "game" / "index.html").as_uri()

JS = r"""
() => {
  const R = [];
  const ok = (name, cond, extra) => R.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  const g = __sn.game;
  try { localStorage.clear(); } catch(e) {}
  g.reset(); g.pop = 0; g.tutorial = 99;
  __sn.UI.afterChange();

  const c0 = g.res.coins, m0 = g.res.mats;
  const p = g.place('oldhouse', 45, 43);
  ok('place home', p.ok === true, p.reason);
  const cost = g.costOf(BUILDINGS.oldhouse);
  ok('cost deducted', g.res.coins === c0 - cost.coins && g.res.mats === m0 - cost.mats, [g.res.coins, c0, cost]);
  ok('occupancy set', g.buildingAt(45, 43) === p.b);
  ok('cannot overlap', g.place('oldhouse', 45, 43).ok === false);

  const b = p.b;
  b.buildEnd = Date.now() - 1; g.tick(0.1);
  ok('construction completes', b.state === 'idle', b.state);

  b.taxAcc = 0; for (let i=0;i<80;i++) g.tick(0.1);
  ok('tax accrues', b.taxAcc > 0, b.taxAcc);
  const coinsBefore = g.res.coins;
  const col = g.collect(b);
  ok('collect coins', col && col.res === 'coins' && g.res.coins > coinsBefore, col);
  ok('collect clears bubble', b.taxAcc < 1);

  const bk = g.place('bakery', 46, 43);
  ok('place bakery', bk.ok === true, bk.reason);
  const bak = bk.b;
  bak.buildEnd = Date.now() - 1; g.tick(0.1);
  ok('bakery idle', bak.state === 'idle', bak.state);
  ok('start production', g.startProd(bak) === true && bak.state === 'prod', bak.state);
  ok('cannot double-start', g.startProd(bak) === false);
  bak.prodEnd = Date.now() - 1; g.tick(0.1);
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

  const rr = g.paint('road', 44, 43);
  ok('paint road', rr.ok === true && g.road[g.idx(44, 43)] === 1, rr);
  ok('road under building blocked', g.paint('road', 45, 43).ok === false);
  ok('road tax bonus', g.roadBonus(b) > 0, g.roadBonus(b));

  const mv = g.moveBuilding(b, 43, 43);
  ok('move building', mv.ok === true && b.x === 43 && g.buildingAt(43, 43) === b && !g.buildingAt(45, 43), mv);
  ok('move onto occupied fails', g.moveBuilding(b, 46, 43).ok === false);

  g.res.coins = 9e9; g.res.mats = 9e9; g.level = 12;
  const lm = g.place('nevsky', 42, 46);
  ok('place landmark', lm.ok === true, lm.reason);
  ok('landmark unique', g.place('nevsky', 44, 44).ok === false);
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
  ok('demolish', g.buildings.length === nBefore - 1 && !g.buildingAt(43, 43), refund);
  ok('refund', refund > 0, refund);

  g.save();
  const snap = { coins: g.res.coins, n: g.buildings.length, dist: g.districtIndex, lvl: g.level, q: g.questIndex };
  const off = g.load();
  ok('load returns offline seconds', typeof off === 'number', off);
  ok('load state', g.buildings.length === snap.n && g.districtIndex === snap.dist && g.level === snap.lvl && g.questIndex === snap.q,
    [g.buildings.length, snap.n, g.districtIndex, snap.dist]);
  ok('load keeps landmark', g.countBuilt('id', 'nevsky') === 1, g.countBuilt('id', 'nevsky'));

  __sn.UI.cancelBuild();
  // tap-to-place through the UI
  g.res.coins = 5000; g.res.mats = 500;
  __sn.UI.startBuild('oldhouse');
  const sp = __sn.renderer.worldToScreen(50, 44);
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
  __sn.UI.setGhost(g.unlockedSize() ? (GRID - g.unlockedSize()) / 2 + 2 : 44, 44);
  const gx = __sn.UI.ghost.x, gy = __sn.UI.ghost.y;
  __sn.UI.placeGhost();
  const bar = document.querySelector('.bi-cost').textContent;
  ok('ghost advances after placing', __sn.UI.ghost.valid === true && !(gx === __sn.UI.ghost.x && gy === __sn.UI.ghost.y),
     [__sn.UI.ghost.x, __sn.UI.ghost.y, __sn.UI.ghost.reason, bar]);
  __sn.UI.cancelBuild();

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

  return R;
}
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--allow-file-access-from-files"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844},
                                  device_scale_factor=1, has_touch=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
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

        fails = [r for r in res if r.startswith("FAIL")]
        print("\n".join(res))
        print("\nSUMMARY", len(res) - len(fails), "passed,", len(fails), "failed")
        print("PAGE ERRORS:", errs[:5])
        await b.close()

asyncio.run(main())
