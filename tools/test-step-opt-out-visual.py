#!/usr/bin/env python3
"""Exercise the walk-panel step opt-out and a late native callback in Chromium."""
import asyncio
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = (ROOT / "game" / "index.html").as_uri()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = await browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
        await page.add_init_script("""(() => {
          try { localStorage.clear(); } catch (_) {}
          window.__stepBridge = {starts: 0, stops: 0};
          window.AndroidSteps = {
            available: () => true,
            status: () => 'granted',
            start: () => { window.__stepBridge.starts++; },
            stop: () => { window.__stepBridge.stops++; }
          };
        })()""")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(URL, wait_until="domcontentloaded")
        await page.wait_for_function("!!window.__sn && !!window.SofiaSteps", timeout=60000)
        await page.wait_for_function("!document.getElementById('loading')", timeout=30000)

        await page.evaluate("UI.openWalk()")
        await page.locator("[data-steps]").click()
        await page.wait_for_function("Steps.on === true && document.querySelector('[data-steps]')", timeout=5000)
        await page.evaluate("SofiaSteps.update(7)")
        paid = await page.evaluate("""() => ({
          on: Steps.on, coins: __sn.game.res.coins, mats: __sn.game.res.mats,
          total: Steps.steps, today: Steps.today, carry: Steps.carry,
          stats: __sn.game.stats.steps, saved: JSON.stringify(__sn.game.steps),
          bridge: {...window.__stepBridge}
        })""")

        await page.locator("[data-steps]").click()
        await page.wait_for_function("Steps.on === false && document.querySelector('[data-steps]')", timeout=5000)
        disabled = await page.evaluate("""() => ({
          coins: __sn.game.res.coins, mats: __sn.game.res.mats,
          total: Steps.steps, today: Steps.today, carry: Steps.carry,
          stats: __sn.game.stats.steps, saved: JSON.stringify(__sn.game.steps),
          bridge: {...window.__stepBridge}
        })""")
        await page.evaluate("SofiaSteps.update(3)")
        after_late_callback = await page.evaluate("""() => ({
          on: Steps.on, coins: __sn.game.res.coins, mats: __sn.game.res.mats,
          total: Steps.steps, today: Steps.today, carry: Steps.carry,
          stats: __sn.game.stats.steps, saved: JSON.stringify(__sn.game.steps),
          bridge: {...window.__stepBridge}
        })""")

        await browser.close()
        assert not errors, f"browser errors: {errors}"
        assert paid["on"] and paid["total"] == 7 and paid["coins"] >= 7, paid
        assert paid["bridge"] == {"starts": 1, "stops": 0}, paid
        assert disabled["bridge"] == {"starts": 1, "stops": 1}, disabled
        assert after_late_callback == {**disabled, "on": False}, after_late_callback
        print("Walk-panel step opt-out blocks a delayed native reward:", {
            "paid": {k: paid[k] for k in ("coins", "mats", "total", "today", "carry")},
            "disabled": {k: disabled[k] for k in ("coins", "mats", "total", "today", "carry")},
            "lateCallbackUnchanged": after_late_callback == {**disabled, "on": False},
            "pageErrors": errors,
        })


asyncio.run(main())
