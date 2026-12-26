#!/usr/bin/env python3
"""Acceptance check for the 3D look and its cost.

Builds a fixed city, renders it from a fixed camera at three times of day and
measures the frames themselves: how much colour, how much edge, how much tone.
Then it measures what the scene costs and how fast it draws. Every number has
a floor; the script exits non-zero when one of them is missed.

Usage:  python3 tools/quality-check.py [--keep]
Requires: pip install playwright pillow && playwright install chromium
"""
import argparse
import asyncio
import pathlib
import sys

from playwright.async_api import async_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "game" / "index.html").as_uri()
OUT = ROOT / "docs" / "quality"

SCENE = r"""() => {
  const g = __sn.game;
  try { localStorage.clear(); } catch (e) {}
  g.reset();
  g.res.coins = 48000; g.res.mats = 2600; g.res.food = 320; g.res.rose = 24;
  g.level = 9; g.xp = 640; g.districtIndex = 1; g.tutorial = 99; g.pop = 0;
  g.buildings = []; g.occ.fill(0); g.props = []; g.road.fill(0);
  for (let x = 40; x < 64; x++) { g.road[g.idx(x, 47)] = 1; g.road[g.idx(x, 48)] = 1; }
  for (let y = 40; y < 64; y++) { g.road[g.idx(47, y)] = 1; g.road[g.idx(48, y)] = 1; }
  const plan = [
    ['nevsky', 41, 43], ['ndk', 50, 43], ['theatre', 44, 41], ['svetasofia', 45, 50],
    ['panel', 52, 45], ['panel', 41, 50], ['modern', 52, 51], ['townhouse', 45, 44],
    ['villa', 44, 46], ['oldhouse', 43, 44], ['oldhouse', 46, 45], ['cafe', 49, 45],
    ['bakery', 42, 46], ['kiosk', 50, 46], ['metro', 46, 49], ['park', 50, 52],
    ['rosegarden', 41, 53], ['womensmarket', 45, 52], ['mineralbath', 52, 54],
    ['sawmill', 55, 44], ['winery', 55, 52], ['pharmacy', 43, 49], ['grocery', 51, 49],
    ['lamp', 45, 47], ['lamp', 50, 47], ['lamp', 44, 48], ['lamp', 51, 48],
    ['bench', 51, 50], ['tree', 52, 41], ['tree', 51, 41], ['tree', 42, 51], ['tree', 55, 50]
  ];
  for (const [t, x, y] of plan) { try { g.place(t, x, y, true); } catch (e) {} }
  g.buildings.forEach(b => { b.state = 'idle'; b.buildEnd = 0; b.taxAcc = 0; });
  g.recomputeCoverage(); g.updateHappiness();
  __sn.UI.afterChange();
  __sn.UI.open3D();
  if (!Sofia3D.running) Sofia3D.start(g, __sn.renderer);
  Sofia3D.post = true;
  Sofia3D.ssao = true;
  Sofia3D.rebuild();
  Sofia3D.setTarget(48.2, 47.4);
  Sofia3D.cam.dist = 26; Sofia3D.cam.pitch = .42;
  return { ok: Sofia3D.ok, ssao: Sofia3D.ssaoSupported, post: Sofia3D.post };
}"""

# time of day, in the game's own clock
HOURS = {"day": 12 * 60, "dusk": 19 * 60 + 10, "night": 22 * 60 + 30}


def metrics(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    seen = set()
    lum = []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            seen.add((r >> 3, g >> 3, b >> 3))
            lum.append((r * 299 + g * 587 + b * 114) // 1000)
    n = len(lum)
    mean = sum(lum) / n
    var = sum((v - mean) ** 2 for v in lum) / n
    edges = 0
    for y in range(0, h, 2):
        for x in range(0, w - 2, 2):
            a = sum(px[x, y]) / 3
            b = sum(px[x + 2, y]) / 3
            if abs(a - b) > 12:
                edges += 1
    blocks = []
    for by in range(0, h - 8, 16):
        for bx in range(0, w - 8, 16):
            s = 0
            for y in range(by, by + 8, 2):
                for x in range(bx, bx + 8, 2):
                    s += sum(px[x, y])
            blocks.append(s / 48)
    bm = sum(blocks) / len(blocks)
    bvar = (sum((v - bm) ** 2 for v in blocks) / len(blocks)) ** .5
    return {
        "colors": len(seen), "mean": mean, "contrast": var ** .5,
        "edges": edges / n, "local": bvar,
        "clipped": sum(1 for v in lum if v >= 250) / n,
        "crushed": sum(1 for v in lum if v <= 3) / n,
    }


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep", action="store_true", help="keep the frames after the run")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []

    def check(name, ok, detail):
        rows.append((bool(ok), name, detail))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        page = await browser.new_page(viewport={"width": 900, "height": 620}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(URL)
        await page.wait_for_timeout(2000)
        await page.click("button:has-text(\"Let's build\")")
        await page.wait_for_timeout(1200)
        start = await page.evaluate(SCENE)
        await page.wait_for_timeout(1500)

        check("the 3D view starts", start["ok"], start)
        check("this device has a depth target for occlusion", start["ssao"], start["ssao"])
        check("the graded pipeline is on", start["post"], start["post"])

        shots = {}
        for name, minutes in HOURS.items():
            await page.evaluate(
                "(m) => { __sn.game.t = m; Sofia3D.post = true; Sofia3D.ssao = true; }", minutes)
            await page.wait_for_timeout(900)
            p = OUT / f"quality-{name}.png"
            await page.screenshot(path=str(p))
            shots[name] = metrics(p)

        for name, m in shots.items():
            floor = 1000 if name == "night" else 1600
            check(f"{name} frame is rich in colour", m["colors"] >= floor, m["colors"])
            check(f"{name} frame has drawn detail", m["edges"] >= .035, round(m["edges"], 3))
            check(f"{name} frame has tone", m["contrast"] >= 26, round(m["contrast"], 1))
            check(f"{name} frame is not blown out", m["clipped"] <= .06, round(m["clipped"], 3))
            check(f"{name} frame is not crushed", m["crushed"] <= .12, round(m["crushed"], 3))

        # ---- snow lies on the city, and the roads keep their colour ----
        await page.evaluate("() => { __sn.game.t = 12 * 60; __sn.game.weather = 'clear'; __sn.game.environment.snow = 0; }")
        await page.wait_for_timeout(900)
        dry = OUT / "quality-snow-off.png"
        await page.screenshot(path=str(dry))
        await page.evaluate("() => { __sn.game.environment.snow = 1; }")
        await page.wait_for_timeout(900)
        snowy = OUT / "quality-snow-on.png"
        await page.screenshot(path=str(snowy))
        m_dry, m_snow = metrics(dry), metrics(snowy)
        check("snow whitens the city", m_snow["mean"] >= m_dry["mean"] + 12,
              f"{m_dry['mean']:.0f} -> {m_snow['mean']:.0f}")
        check("a snowy city keeps its detail", m_snow["edges"] >= m_dry["edges"] * .55,
              f"{m_dry['edges']:.3f} -> {m_snow['edges']:.3f}")
        # the road is drawn with a snow-shedding marker, so it stays dark while
        # the grass beside it goes white: sample both pixels and compare
        spots = await page.evaluate("""() => {
          const g = __sn.game;
          const pick = want => {
            for (let y = 6; y < 90; y++) for (let x = 6; x < 90; x++) {
              const r = g.road[g.idx(x, y)] === 1;
              if (r !== want) continue;
              const p = Sofia3D.project(x + .5, .03, y + .5);
              if (p && p.x > 60 && p.x < 840 && p.y > 60 && p.y < 560) return { x: p.x, y: p.y };
            }
            return null;
          };
          return { road: pick(true), grass: pick(false) };
        }""")
        def lum_at(path, pt, scale=1.5):
            im = Image.open(path).convert("RGB")
            px = im.load()
            x, y = int(pt["x"] * scale), int(pt["y"] * scale)
            x = max(0, min(im.size[0] - 1, x))
            y = max(0, min(im.size[1] - 1, y))
            return sum(px[x, y]) / 3
        if spots["road"] and spots["grass"]:
            dry_road = lum_at(dry, spots["road"])
            snow_road = lum_at(snowy, spots["road"])
            snow_grass = lum_at(snowy, spots["grass"])
            check("roads shed snow", snow_road <= snow_grass - 18 and snow_road >= dry_road - 22,
                  f"road {dry_road:.0f}->{snow_road:.0f}, grass {snow_grass:.0f}")
        else:
            check("roads shed snow", False, "no road tile on screen")
        await page.evaluate("() => { __sn.game.environment.snow = 0; }")
        await page.wait_for_timeout(500)

        # ---- rain wets the streets: darker than dry, brighter than night ----
        await page.evaluate("() => { __sn.game.weather = 'rain'; }")
        await page.wait_for_timeout(2600)
        wet = OUT / "quality-rain.png"
        await page.screenshot(path=str(wet))
        m_wet = metrics(wet)
        check("rain darkens the streets", m_wet["mean"] <= m_dry["mean"] - 2,
              f"{m_dry['mean']:.0f} -> {m_wet['mean']:.0f}")
        check("rain still draws a city", m_wet["edges"] >= .035, round(m_wet["edges"], 3))
        await page.evaluate("() => { __sn.game.weather = 'clear'; }")
        await page.wait_for_timeout(800)

        # occlusion: the same frame with and without, measured on the pixels
        await page.evaluate("() => { __sn.game.t = 12 * 60; Sofia3D.ssao = false; }")
        await page.wait_for_timeout(700)
        off = OUT / "quality-ao-off.png"
        await page.screenshot(path=str(off))
        await page.evaluate("() => { Sofia3D.ssao = true; }")
        await page.wait_for_timeout(700)
        on = OUT / "quality-ao-on.png"
        await page.screenshot(path=str(on))
        a, b = Image.open(off).convert("L"), Image.open(on).convert("L")
        pa, pb = a.load(), b.load()
        diff = darker = total = 0
        for y in range(0, a.size[1], 2):
            for x in range(0, a.size[0], 2):
                d = pa[x, y] - pb[x, y]
                total += 1
                if d > 3:
                    diff += 1
                    darker += d
        check("occlusion darkens the contact areas", .01 <= diff / total <= .75, round(diff / total, 3))
        check("occlusion stays subtle", (darker / max(1, diff)) <= 40, round(darker / max(1, diff), 1))

        # level of detail: the same city, near and far
        lod = await page.evaluate("""() => {
          Sofia3D.setTarget(48.2, 47.4); Sofia3D.rebuild();
          const near = Sofia3D.counts.city, n = Sofia3D.counts.near, f = Sofia3D.counts.far;
          Sofia3D.setTarget(96, 96); Sofia3D.rebuild();
          return { near, far: Sofia3D.counts.city, n, f, n2: Sofia3D.counts.near, f2: Sofia3D.counts.far };
        }""")
        check("squares keep full detail when near", lod["n"] >= lod["f"], [lod["n"], lod["f"]])
        check("squares drop detail when far", lod["far"] < lod["near"], [lod["near"], lod["far"]])
        check("far squares are the ones rebuilt", lod["f2"] > lod["f"] and lod["n2"] < lod["n"],
              [lod["n2"], lod["f2"]])

        # the cost of a frame, measured rather than assumed
        bench = await page.evaluate("""async () => {
          Sofia3D.setTarget(48.2, 47.4); Sofia3D.rebuild();
          const t = [];
          let last = performance.now();
          await new Promise(res => {
            let n = 0;
            const tick = () => {
              const now = performance.now();
              t.push(now - last); last = now;
              if (++n < 120) requestAnimationFrame(tick); else res();
            };
            requestAnimationFrame(tick);
          });
          t.sort((a, b) => a - b);
          return { median: t[t.length >> 1], p90: t[Math.floor(t.length * .9)], frames: t.length,
                   tris: Sofia3D.counts.city + Sofia3D.counts.street };
        }""")
        # swiftshader is a software rasteriser: a phone GPU is a different order
        # of magnitude, so this is a regression floor, not a frame budget.
        # 3.8 measured 442 ms here; the tramway added the rails, the platforms
        # and the catenary across the board and with them about 80 ms, so the
        # floor moved with it rather than the tramway leaving the city.
        check("frames still arrive (software renderer)", bench["median"] <= 600,
              f"{bench['median']:.0f} ms median, {bench['p90']:.0f} ms p90")
        check("no page errors", not errors, errors[:2])

        await browser.close()

    print()
    print(f"{'result':8} {'check':52} detail")
    print("-" * 104)
    for ok, name, detail in rows:
        print(f"{'PASS' if ok else 'FAIL':8} {name:52} {detail}")
    bad = [r for r in rows if not r[0]]
    print()
    print(f"{len(rows) - len(bad)} passed, {len(bad)} failed")
    if not args.keep:
        for p in OUT.glob("quality-*.png"):
            p.unlink()
        try:
            OUT.rmdir()
        except OSError:
            pass
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
