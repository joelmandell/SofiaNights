#!/usr/bin/env python3
"""Capture a production-rendered tram while legacy source fade input changes."""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'tram-alpha-controlled'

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
          const tram=Trams.list().find(t=>t.source==='sim'&&Number.isFinite(t.x)&&Number.isFinite(t.y));
          if(!tram)throw Error('no simulated tram pose');
          const bus=Drivers.visibleBuses.find(b=>b.source!=='live'&&b.source!=='stale');
          if(!bus)throw Error('no simulated bus pose');
          window.__fixtureNum=String(tram.num);
          window.__fixtureBus={kind:bus.kind||'bus',num:String(bus.num)};
          // Hold actor poses fixed; the renderer and Trams.list remain production implementations.
          Trams.update=()=>{};Drivers.update=()=>{};
          const original=Trams.list,originalOpacity=SofiaLive.simOpacity;
          window.__tramAlpha=(a)=>{Trams.list=()=>original.call(Trams).map(t=>String(t.num)===String(tram.num)?{...t,handoffOpacity:a}:t);};
          window.__busAlpha=(a)=>{SofiaLive.simOpacity=(kind,num)=>kind===window.__fixtureBus.kind&&String(num)===window.__fixtureBus.num?a:originalOpacity.call(SofiaLive,kind,num);};
          window.__tramAlphaRestore=()=>{Trams.list=original;SofiaLive.simOpacity=originalOpacity;};
          Object.assign(Sofia3D.cam,{tx:tram.x,ty:.25,tz:tram.y,dist:5.2,pitch:.42,yaw:.55,persp:true});
          return {x:tram.x,y:tram.y,dx:tram.dx,dy:tram.dy,num:tram.num,source:tram.source,
            projected:Sofia3D.project(tram.x,.24,tram.y)};
        }""")
        await pg.wait_for_function("SofiaActorAssets.registry.vehicle('tram','city-tram') !== null",timeout=30000)
        # Model availability precedes the renderer's next import/upload pass.
        # Wait for the tram to be drawn by that path before comparing alpha.
        await pg.wait_for_function("Sofia3D.diag?.traffic?.importedByKind?.tram>0",timeout=30000)
        report['fixture']=fixture
        report['modelTriangles']=await pg.evaluate("SofiaActorAssets.registry.vehicle('tram','city-tram').triangles")
        for name,alpha in [('opaque',1),('partial',.42)]:
          await pg.evaluate('a=>__tramAlpha(a)',alpha)
          await pg.evaluate('a=>__busAlpha(a)',alpha)
          await pg.wait_for_timeout(450)
          state=await pg.evaluate("""() => ({
            tram:Sofia3D.tramway,
            diag:{fault:Sofia3D.diag?.fault,traffic:Sofia3D.diag?.traffic},
            target:(()=>{const t=Trams.list().find(t=>t.source==='sim'&&String(t.num)===window.__fixtureNum);return t&&{x:t.x,y:t.y,num:t.num,alpha:t.handoffOpacity};})(),
            bus:(()=>{const b=Drivers.visibleBuses.find(b=>b.kind===window.__fixtureBus.kind&&String(b.num)===window.__fixtureBus.num);return b&&{source:b.source||'sim',handoffAlpha:b.handoffOpacity??1,presentationAlpha:Drivers.busOpacity(b)};})(),
            assets:SofiaActorAssets.registry.stats()
          })""")
          state['expectedAlpha']=alpha
          report[name]=state
          await pg.locator('#gl3d').screenshot(path=str(OUT/f'{name}.png'))
        (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print(json.dumps({k:report[k] for k in ('fixture','modelTriangles','opaque','partial','errors')},indent=2))
        assert report['modelTriangles']>0
        assert report['opaque']['diag']['traffic']['importedByKind'].get('tram',0)>0,'opaque baseline did not import the tram model'
        assert report['partial']['diag']['traffic']['importedByKind'].get('tram',0)>0,'partial alpha dropped the imported tram model'
        assert report['opaque']['target']['alpha']==1,'simulated tram did not start opaque'
        assert report['partial']['target']['alpha']==.42,'partial-alpha fixture was not active'
        assert report['partial']['bus']['handoffAlpha']==.42,'bus handoff fixture was not active'
        assert report['partial']['bus']['presentationAlpha']==1,'bus presentation inherited source alpha'
        assert report['partial']['tram']['fadeDecals']==0,'tram decals entered a translucent draw pass'
        assert report['partial']['diag']['traffic']['fadeVertices']==0,'tram mesh entered a translucent draw pass'
        assert all(not report[k]['diag']['fault'] for k in ('opaque','partial')),'WebGL fault reported during comparison'
        assert not report['errors'],f'browser/shader errors: {report["errors"]}'
        await pg.evaluate('()=>__tramAlphaRestore()')
        report['errors']=report['errors']
        (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print(json.dumps(report,indent=2))
        print('Captures:',OUT)
        await browser.close();browser=None
    finally:
      if browser: await browser.close()
      server.shutdown()

if __name__=='__main__': asyncio.run(main())
