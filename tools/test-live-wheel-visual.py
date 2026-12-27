#!/usr/bin/env python3
"""Check wheel transforms on a controlled live route in the WebGL renderer."""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'live-wheels'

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
        async def observe(route):
          response=await route.fetch()
          source=await response.text()
          marker='SofiaActorAssets.wheelPose(model,distance,height,length,slot.poses);'
          assert source.count(marker)==1
          await route.fulfill(response=response,body=source.replace(marker,marker+"if(actorId==='bus:wheel-test')window.__wheel=[distance,slot.poses[0].si,slot.poses[0].co];"))
        await pg.route('**/render3d.js*',observe)
        pg.on('pageerror',lambda e:report['errors'].append(str(e)))
        pg.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
        await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.wait_for_function('!!window.__sn',timeout=60000)
        await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
        await pg.wait_for_timeout(250)
        fixture=await pg.evaluate("""() => {
          SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();
          if(Sofia3D.running)__sn.UI.close3D();
          if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');
          document.querySelectorAll('.modal-back').forEach(e=>e.remove());
          __sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
          const now=Date.now(),id='bus:wheel-test';
          const bus=Drivers.visibleBuses.find(b=>{
            if(b.kind!=='bus')return false;
            const p=Drivers.placeBus(b);
            return p.x>3&&p.x<93&&p.y>3&&p.y<93&&
              !Drivers.nearbyVehicles(p.x,p.y,2).some(q=>q.actor.id!==b.id)&&
              !Trams.list().some(t=>Math.hypot(p.x-t.x,p.y-t.y)<2);
          });
          if(!bus)throw Error('No isolated bus for wheel inspection');
          const p=Drivers.placeBus(bus),bearing=(Math.atan2(p.ux,-p.uy)*180/Math.PI+360)%360;
          const path={pts:[[p.x,p.y],[p.x+p.ux,p.y+p.uy]],cum:[0,1],len:1};
          SofiaLive.HANDOFF_MS=0;SofiaLive.setClearance(null);
          SofiaLive.routePaths=()=>[path];
          for(let i=0;i<2;i++){
            const observedAt=now-10000*(1-i);
            const row={kind:'bus',id,num:bus.num,lineKnown:true,routeId:'wheel-test',bearing,
              x:path.pts[i][0],y:path.pts[i][1],observedAt,speed:5,stopped:false};
            SofiaLive.apply({rows:[row],coverage:new Set(['bus']),feedAt:observedAt},observedAt);
          }
          const track=SofiaLive.tracks.get(id);
          window.__stepWheel=u=>{
            const b=SofiaLive.sample(track,track.start+u*track.duration);
            SofiaLive.list=kind=>kind&&kind!=='bus'?[]:[{...b,source:'live'}];
            Object.assign(Sofia3D.cam,{tx:b.x,tz:b.y,ty:.2,dist:2.6,pitch:.25,yaw:b.ang+Math.PI/2});
            window.__wheel=null;
          };
          return {id,num:bus.num};
        }""")
        report['fixture']=fixture
        for label,u in [('start',0),('moving',.037)]:
          await pg.evaluate('u=>__stepWheel(u)',u)
          await pg.wait_for_function('window.__wheel!=null',timeout=30000)
          report[label]=await pg.evaluate('window.__wheel')
          await pg.locator('#gl3d').screenshot(path=str(OUT/f'{label}.png'))
        assert abs(report['moving'][0]-.037)<1e-6 and report['start'][0]==0
        assert report['moving'][1:]!=report['start'][1:]
        assert not report['errors']
        print(report)
    finally:
      if browser: await browser.close()
      server.shutdown()

if __name__=='__main__': asyncio.run(main())
