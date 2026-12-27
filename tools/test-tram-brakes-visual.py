#!/usr/bin/env python3
"""Compare a controlled tram rear lamp state on a production mesh."""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'tram-brakes'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    report={'engine':'Chromium SwiftShader WebGL 1','errors':[]}
    browser=None
    try:
      async with async_playwright() as p:
        browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=await browser.new_context(viewport={'width':1000,'height':760},device_scale_factor=1)
        async def offline(route):
          if route.request.url.startswith(url): await route.continue_()
          else: await route.abort()
        await ctx.route('**/*',offline)
        pg=await ctx.new_page()
        pg.on('pageerror',lambda e:report['errors'].append(str(e)))
        pg.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
        await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.wait_for_function('!!window.__sn',timeout=60000)
        await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
        await pg.wait_for_timeout(250)
        fixture=await pg.evaluate("""() => {
          SofiaLive.fleetPolicy='offline';SofiaLive.stop();
          if(Sofia3D.running)__sn.UI.close3D();
          if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');
          document.querySelectorAll('.modal-back').forEach(e=>e.remove());
          __sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
          const list=Trams.list(),t=list.find(a=>a.x>4&&a.x<92&&a.y>4&&a.y<92&&
            !list.some(b=>a!==b&&Math.hypot(a.x-b.x,a.y-b.y)<3)&&
            !Drivers.nearbyVehicles(a.x,a.y,1.5).length);
          if(!t)throw Error('Missing isolated tram');
          const original=Trams.list.bind(Trams);
          window.__brake=false;
          Trams.list=(...args)=>original(...args).map(q=>q.id===t.id?{...t,braking:__brake}:q);
          Object.assign(Sofia3D.cam,{tx:t.x,tz:t.y,ty:.24,dist:2.9,pitch:.23,yaw:Math.atan2(-t.dx,-t.dy)+.45});
          return {id:t.id,num:t.num};
        }""")
        await pg.wait_for_function("Sofia3D.diag?.traffic?.importedByKind?.tram>0",timeout=30000)
        for label in ['moving','braking']:
          await pg.evaluate("b=>window.__brake=b",label=='braking')
          await pg.wait_for_timeout(550)
          await pg.locator('#gl3d').screenshot(path=str(OUT/f'{label}.png'))
        assert not report['errors'],report
        print(fixture)
    finally:
      if browser: await browser.close()
      server.shutdown()

if __name__=='__main__': asyncio.run(main())
