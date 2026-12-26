#!/usr/bin/env python3
"""Record actual offline gameplay in an isolated Chromium profile."""
import asyncio
import functools
import http.server
import pathlib
import threading
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "gameplay"

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "game")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            ctx = await browser.new_context(viewport={"width": 960, "height": 540},
                device_scale_factor=1, record_video_dir=str(OUT),
                record_video_size={"width": 960, "height": 540}, locale="en-US")
            async def offline(route):
                if route.request.url.startswith(url):
                    await route.continue_()
                else:
                    await route.abort()
            await ctx.route("**/*", offline)
            pg = await ctx.new_page()
            errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await pg.goto(url, wait_until="domcontentloaded")
            await pg.wait_for_function("!!window.__sn && !document.getElementById('loading')", timeout=90000)
            await pg.evaluate("""() => {
                document.querySelectorAll('.modal-back').forEach(e=>e.remove());
                __sn.UI.modals=0; __sn.UI.closeSheet(); __sn.UI.cancelBuild();
                if(Sofia3D.running)__sn.UI.close3D();
                __sn.game.t=12*3600; __sn.game.weather='clear';
                __sn.renderer.centerOn(48,48);
            }""")
            await pg.wait_for_timeout(5000)
            assert await pg.evaluate("__sn.UI.open3D(true)")
            await pg.wait_for_function("Sofia3D.running && Sofia3D.ok && Sofia3D.diag.chunks>0", timeout=60000)
            await pg.wait_for_timeout(6000)
            await pg.screenshot(path=str(OUT / "poster.png"))
            await pg.evaluate("Object.assign(Sofia3D.cam,{tx:56,tz:42.3,ty:.2,dist:7.5,pitch:Math.PI/4,yaw:Math.PI/6})")
            await pg.wait_for_timeout(12000)
            await pg.evaluate("__sn.UI.enterFirstPerson()")
            assert await pg.evaluate("Sofia3D.firstPerson")
            await pg.evaluate("SofiaWalk.heading(90,'native',performance.now())")
            for _ in range(12):
                await pg.evaluate("SofiaWalk.steps(1)")
                await pg.wait_for_timeout(850)
            await pg.wait_for_timeout(4000)
            await pg.evaluate("__sn.UI.openTrams()")
            await pg.wait_for_timeout(6000)
            await pg.evaluate("""() => {
                document.querySelectorAll('.modal-back .m-close').forEach(e=>e.click());
                __sn.game.t=23*3600; __sn.game.weather='clear';
            }""")
            await pg.wait_for_timeout(12000)
            assert not errors, errors
            video = pg.video
            await ctx.close()
            await video.save_as(str(OUT / "gameplay.webm"))
            await browser.close()
    finally:
        server.shutdown()

if __name__ == "__main__":
    asyncio.run(main())
