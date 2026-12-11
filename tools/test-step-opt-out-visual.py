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
          window.__stepBridge = {starts: 0, stops: 0, sessions: [], stoppedSessions: []};
          window.AndroidSteps = {
            available: () => true,
            status: () => 'granted',
            start: session => { window.__stepBridge.starts++; window.__stepBridge.sessions.push(session); },
            stop: session => { window.__stepBridge.stops++; window.__stepBridge.stoppedSessions.push(session); }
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
        await page.evaluate("SofiaSteps.update(7, window.__stepBridge.sessions.at(-1))")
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

        assert not errors, f"browser errors: {errors}"
        assert paid["on"] and paid["total"] == 7 and paid["coins"] >= 7, paid
        assert paid["bridge"]["starts"] == 1 and paid["bridge"]["stops"] == 0, paid
        assert disabled["bridge"]["starts"] == 1 and disabled["bridge"]["stops"] == 1, disabled
        assert disabled["bridge"]["stoppedSessions"][0] > paid["bridge"]["sessions"][0], disabled
        assert after_late_callback == {**disabled, "on": False}, after_late_callback

        await page.locator("[data-steps]").click()
        await page.wait_for_function("Steps.on === true")
        prior_session = await page.evaluate("window.__stepBridge.sessions.at(-1)")
        await page.locator("[data-steps]").click()
        await page.wait_for_function("Steps.on === false")
        await page.locator("[data-steps]").click()
        await page.wait_for_function("Steps.on === true")
        current_session = await page.evaluate("window.__stepBridge.sessions.at(-1)")
        before_stale = await page.evaluate("""() => ({coins: __sn.game.res.coins, mats: __sn.game.res.mats,
          total: Steps.steps, today: Steps.today, carry: Steps.carry,
          stats: __sn.game.stats.steps, saved: JSON.stringify(__sn.game.steps)})""")
        await page.evaluate("session => SofiaSteps.update(3, session)", prior_session)
        after_stale = await page.evaluate("""() => ({coins: __sn.game.res.coins, mats: __sn.game.res.mats,
          total: Steps.steps, today: Steps.today, carry: Steps.carry,
          stats: __sn.game.stats.steps, saved: JSON.stringify(__sn.game.steps)})""")
        assert after_stale == before_stale, {"before": before_stale, "after": after_stale}
        assert current_session > prior_session, {"prior": prior_session, "current": current_session}
        await page.evaluate("session => SofiaSteps.update(1, session)", current_session)
        after_current = await page.evaluate("Steps.steps")
        assert after_current == before_stale["total"] + 1, after_current
        await browser.close()
        print("Walk-panel step opt-out blocks a delayed native reward:", {
            "paid": {k: paid[k] for k in ("coins", "mats", "total", "today", "carry")},
            "disabled": {k: disabled[k] for k in ("coins", "mats", "total", "today", "carry")},
            "lateCallbackUnchanged": after_late_callback == {**disabled, "on": False},
            "staleReenabledSessionRejected": after_stale == before_stale,
            "currentSessionAccepted": after_current == before_stale["total"] + 1,
            "pageErrors": errors,
        })


asyncio.run(main())
