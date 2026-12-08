#!/usr/bin/env python3
"""Render the docs/screenshots gallery from the real game.

Usage:  python3 tools/capture.py [--out docs/screenshots]
Requires: pip install playwright && playwright install chromium
"""
import argparse
import asyncio
import base64
import os
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "game" / "index.html").as_uri()
W, H = 390, 844

SCENE = """() => {
  const g = __sn.game;
  try { localStorage.clear(); } catch (e) {}
  g.reset();
  g.res.coins = 48000; g.res.mats = 2600; g.res.food = 320; g.res.rose = 24;
  g.level = 7; g.xp = 640; g.districtIndex = 1; g.tutorial = 99; g.pop = 0;
  g.buildings = []; g.occ.fill(0); g.props = [];
  g.road.fill(0);
  // main streets
  for (let x = 40; x < 64; x++) { g.road[g.idx(x, 47)] = 1; g.road[g.idx(x, 48)] = 1; }
  for (let y = 40; y < 64; y++) { g.road[g.idx(47, y)] = 1; g.road[g.idx(48, y)] = 1; }
  for (let y = 50; y <= 53; y++) for (let x = 50; x <= 53; x++) g.road[g.idx(x, y)] = 2;
  const plan = [
    ['nevsky', 41, 43], ['ndk', 50, 43], ['theatre', 44, 41], ['svetasofia', 45, 50],
    ['panel', 52, 45], ['panel', 41, 50], ['modern', 52, 51], ['townhouse', 45, 44],
    ['villa', 44, 46], ['oldhouse', 43, 44], ['oldhouse', 46, 45], ['cafe', 49, 45],
    ['bakery', 42, 46], ['kiosk', 50, 46], ['metro', 46, 49], ['park', 50, 52],
    ['rosegarden', 41, 53], ['womensmarket', 45, 52], ['mineralbath', 52, 54],
    ['sawmill', 55, 44], ['winery', 55, 52], ['pharmacy', 43, 49], ['grocery', 51, 49],
    ['lamp', 45, 47], ['lamp', 50, 47], ['lamp', 44, 48], ['lamp', 51, 48],
    ['lamp', 47, 44], ['lamp', 48, 51], ['bench', 51, 50], ['tree', 52, 41],
    ['tree', 51, 41], ['tree', 42, 51], ['tree', 55, 50], ['chestnut', 40, 51]
  ];
  for (const [t, x, y] of plan) { try { g.place(t, x, y, true); } catch (e) {} }
  g.buildings.forEach(b => { b.state = 'idle'; b.buildEnd = 0; b.taxAcc = 0; });
  const deco = [[43,52,'tree'],[46,52,'chestnut'],[52,49,'tree'],[49,53,'tree'],[42,49,'bush'],
                [54,49,'tree'],[43,41,'tree'],[54,41,'chestnut'],[51,55,'tree'],[40,45,'bush']];
  for (const [x,y,k] of deco) g.props.push({ x, y, kind: k, s: 0.85, seed: (x*7+y*13)%100/100 });
  g.recomputeCoverage(); g.updateHappiness();
  __sn.renderer.z = 1.0;
  __sn.renderer.centerOn(48.2, 47.4);
  __sn.UI.afterChange();
}"""


GALLERY = """() => {
  const g = __sn.game;
  g.districtIndex = 10;
  g.res.coins = 9e9; g.res.mats = 9e9; g.level = 20;
  g.buildings = []; g.occ.fill(0); g.props = []; g.road.fill(0);
  let x = 40, y = 44, col = 0;
  for (const d of Object.values(BUILDINGS)) {
    if (d.cat !== 'landmark') continue;
    if (col === 12) { x = 40; y = 54; col = 0; }
    let r = g.place(d.id, x, y, true);
    if (!r.ok) { y += 5; r = g.place(d.id, x, y, true); }
    x += d.size[0] + 1;
    col++;
  }
  g.buildings.forEach(b => { b.state = 'idle'; b.buildEnd = 0; b.taxAcc = 0; });
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const b of g.buildings) {
    minx = Math.min(minx, b.x); maxx = Math.max(maxx, b.x + b.w);
    miny = Math.min(miny, b.y); maxy = Math.max(maxy, b.y + b.h);
  }
  document.body.classList.add('clean');
  __sn.renderer.z = 0.7;
  __sn.renderer.centerOn((minx + maxx) / 2, (miny + maxy) / 2);
}"""


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs" / "screenshots"))
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--allow-file-access-from-files"])
        ctx = await browser.new_context(
            viewport={"width": W, "height": H}, device_scale_factor=2,
            is_mobile=True, has_touch=True, locale="en-US",
        )
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(URL)
        await page.wait_for_timeout(3800)

        async def shot(name):
            await page.wait_for_timeout(450)
            await page.screenshot(path=str(out / name))
            print("wrote", name)

        # welcome
        await shot("07-welcome.png")

        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")
        await page.evaluate("() => { if (Sofia3D.running) __sn.UI.close3D(); }")
        await page.evaluate(SCENE)
        await page.wait_for_timeout(900)

        # clean hero
        await page.evaluate("document.body.classList.add('clean')")
        await shot("01-hero.png")

        # with HUD + dock
        await page.evaluate("document.body.classList.remove('clean')")
        await shot("02-city.png")

        # golden hour -> night
        await page.evaluate("__sn.game.t = 118; __sn.renderer.update(0.016)")
        await shot("03-night.png")
        await page.evaluate("__sn.game.t = 4")

        # landmark sheet
        await page.evaluate("""() => {
          const b = __sn.game.buildings.find(b => b.type === 'nevsky');
          __sn.renderer.z = 1.25;
          __sn.renderer.centerOn(b.x + 1.5, b.y + 1.5);
          __sn.renderer.cam.y += 175;
          __sn.UI.openSheet(b);
        }""")
        await shot("04-landmark.png")
        await page.evaluate("__sn.UI.closeSheet()")

        # build menu
        await page.evaluate("__sn.UI.startBuild('panel')")
        await shot("05-build.png")
        await page.evaluate("__sn.UI.cancelBuild()")

        # districts
        await page.evaluate("__sn.UI.openDistricts()")
        await shot("06-districts.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # codex
        await page.evaluate("__sn.UI.openCodex()")
        await shot("08-codex.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # quests
        await page.evaluate("__sn.UI.openQuests()")
        await shot("09-quests.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # rival city and the prestige race
        await page.evaluate("""() => {
          const g = __sn.game;
          for (let i = 0; i < 45; i++) g.endTurn();
          document.querySelectorAll('#toast-root > *').forEach(e => e.remove());
          __sn.renderer.z = 1.0;
          __sn.renderer.centerOn(g.rival.core.x, g.rival.core.y);
          __sn.UI.refreshHUD();
        }""")
        await page.wait_for_timeout(1200)
        await shot("11-rival.png")
        await page.evaluate("__sn.UI.rivalPanel()")
        await shot("12-race.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # live weather: a thunderstorm over the crossroads
        await page.evaluate("""() => {
          const g = __sn.game;
          g.districtIndex = 1;
          SofiaWeather.ingest({ current: { temperature_2m: 6.4, apparent_temperature: 3.1,
            is_day: 1, weather_code: 95, wind_speed_10m: 28 } });
          document.querySelectorAll('.modal-back').forEach(e => e.remove());
          __sn.renderer.z = 1.15;
          __sn.renderer.centerOn(47.6, 48.2);
          __sn.renderer.flash = 1; __sn.renderer.bolt = __sn.renderer.makeBolt();
          __sn.UI.refreshHUD();
        }""")
        await page.wait_for_timeout(300)
        await shot("13-weather.png")

        await page.evaluate("() => __sn.UI.openWeather()")
        await shot("14-weather-panel.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # a snowy morning: cold and clear, snow lying on every roof
        await page.evaluate("""() => {
          const g = __sn.game;
          SofiaWeather.ingest({ current: { temperature_2m: -4.2, apparent_temperature: -9.5,
            is_day: 1, weather_code: 1, wind_speed_10m: 6 } });
          g.t = 300;   // late morning
          const R = __sn.renderer;
          for (let i = 0; i < 120; i++) R.update(.05);
          R.z = 1.05; R.centerOn(48.2, 47.4);
          __sn.UI.refreshHUD();
        }""")
        await page.wait_for_timeout(500)
        await shot("15-snow.png")
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")

        # ---- the 3D city, the way the game opens now ----
        await page.evaluate("""() => {
          const g = __sn.game;
          g.t = 330;
          SofiaWeather.ingest({ current: { temperature_2m: 14.5, apparent_temperature: 13,
            is_day: 1, weather_code: 1, wind_speed_10m: 7 } });
          __sn.UI.open3D(true);
          /* the same framing the player gets from the centre button */
          Sofia3D.focusCity();
          Sofia3D.zoom(1.15);
          Sofia3D.cam.pitch = .66; Sofia3D.cam.yaw = .8;
        }""")
        await shot("26-3d-day.png")

        await page.evaluate("() => { __sn.game.t = 116; }")
        await page.wait_for_timeout(700)
        await shot("27-3d-dusk.png")

        await page.evaluate("""() => {
          __sn.game.t = 900;
          SofiaWeather.ingest({ current: { temperature_2m: 11.2, apparent_temperature: 9,
            is_day: 0, weather_code: 1, wind_speed_10m: 5 } });
        }""")
        await page.wait_for_timeout(800)
        await shot("28-3d-night.png")

        await page.evaluate("""() => {
          const g = __sn.game;
          g.t = 430;
          SofiaWeather.ingest({ current: { temperature_2m: 9.4, apparent_temperature: 6.5,
            is_day: 1, weather_code: 63, wind_speed_10m: 18 } });
          Sofia3D.setTarget(47.2, 46.2);
          Sofia3D.cam.dist = 30; Sofia3D.cam.pitch = .45; Sofia3D.cam.yaw = 2.2;
        }""")
        await page.wait_for_timeout(1400)
        await shot("29-3d-rain.png")

        await page.evaluate("""() => {
          const g = __sn.game;
          g.t = 300;
          SofiaWeather.ingest({ current: { temperature_2m: -4.2, apparent_temperature: -9.5,
            is_day: 1, weather_code: 73, wind_speed_10m: 9 } });
          Sofia3D.setTarget(46.4, 44.6);
          Sofia3D.cam.dist = 40; Sofia3D.cam.pitch = .62; Sofia3D.cam.yaw = 1.75;
        }""")
        await page.wait_for_timeout(1400)
        await shot("30-3d-snow.png")

        await page.evaluate("""() => {
          const b = __sn.game.buildings.find(b => b.type === 'nevsky');
          __sn.game.t = 360;
          SofiaWeather.ingest({ current: { temperature_2m: 18.4, apparent_temperature: 18,
            is_day: 1, weather_code: 0, wind_speed_10m: 4 } });
          Sofia3D.setTarget(b.x + 1.4, b.y + 1.4);
          Sofia3D.cam.dist = 15; Sofia3D.cam.pitch = .3; Sofia3D.cam.yaw = .6;
        }""")
        await page.wait_for_timeout(1200)
        await shot("31-3d-nevsky.png")

        # the street at night: the crowd, the signals and the lit windows
        await page.evaluate("""() => {
          const g = __sn.game;
          g.t = 130;
          SofiaWeather.ingest({ current: { temperature_2m: 12.4, apparent_temperature: 10,
            is_day: 0, weather_code: 1, wind_speed_10m: 4 } });
          Sofia3D.setTarget(47.4, 47.6);
          Sofia3D.cam.dist = 16; Sofia3D.cam.pitch = .36; Sofia3D.cam.yaw = .78;
        }""")
        await page.wait_for_timeout(1400)
        await shot("25-3d-street.png")

        # the horizon: the sky pass, the ridge and the haze behind the roofs
        await page.evaluate("""() => {
          const g = __sn.game;
          g.t = 420;
          SofiaWeather.ingest({ current: { temperature_2m: 16.8, apparent_temperature: 16,
            is_day: 1, weather_code: 1, wind_speed_10m: 6 } });
          Sofia3D.setTarget(48, 46);
          Sofia3D.cam.dist = 52; Sofia3D.cam.pitch = .17; Sofia3D.cam.yaw = 2.55;
        }""")
        await page.wait_for_timeout(1200)
        await shot("32-3d-horizon.png")

        print("page errors:", errors[:5])

        # wide landmark gallery
        wide = await browser.new_context(
            viewport={"width": 1200, "height": 640}, device_scale_factor=2,
            is_mobile=False, has_touch=False, locale="en-US",
        )
        wp = await wide.new_page()
        await wp.goto(URL)
        await wp.wait_for_timeout(3800)
        await wp.evaluate("document.querySelectorAll('.modal-back').forEach(e => e.remove())")
        await wp.evaluate(GALLERY)
        await wp.wait_for_timeout(1200)
        await wp.screenshot(path=str(out / "10-landmarks.png"))
        print("wrote 10-landmarks.png")

        # the modelled landmarks, in 3D: six rows of four on the big board
        await wp.evaluate("""async () => {
          const g = __sn.game;
          g.districtIndex = 10;
          g.res.coins = 9e9; g.res.mats = 9e9; g.level = 20;
          g.buildings = []; g.occ.fill(0); g.props = []; g.road.fill(0);
          const types = Object.keys(BUILDINGS).filter(t => BUILDINGS[t].cat === 'landmark');
          types.forEach((t, i) => {
            const r = g.place(t, 16 + (i % 6) * 8, 16 + Math.floor(i / 6) * 8, true, true);
            if (r.ok) { r.b.state = 'idle'; r.b.buildEnd = 0; }
          });
          __sn.UI.open3D(true);
          await Promise.all(types.map(t => Sofia3D.loadModel(t)));
          Sofia3D.rebuild();
        }""")
        await wp.evaluate("""() => {
          const g = __sn.game;
          g.t = 400;
          SofiaWeather.ingest({ current: { temperature_2m: 17.2, apparent_temperature: 16,
            is_day: 1, weather_code: 0, wind_speed_10m: 5 } });
          Sofia3D.focusCity();
          Sofia3D.cam.dist = 74; Sofia3D.cam.pitch = .6; Sofia3D.cam.yaw = .78;
          Sofia3D.setTarget(36, 28);
        }""")
        await wp.wait_for_timeout(2500)
        await wp.screenshot(path=str(out / "22-3d-landmarks.png"))
        print("wrote 22-3d-landmarks.png")

        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
