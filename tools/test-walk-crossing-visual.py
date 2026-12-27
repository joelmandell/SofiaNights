#!/usr/bin/env python3
"""Exercise and capture a real first-person street crossing in Chromium."""
import asyncio, functools, http.server, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def main():
    out=ROOT/'dist'/'visual'/'walk-crossing'
    out.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    async with async_playwright() as p:
        browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=await browser.new_context(viewport={'width':960,'height':720},device_scale_factor=1)
        await ctx.route('**/*',lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
        page=await ctx.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        await page.goto(url,wait_until='domcontentloaded');await page.wait_for_function('!!window.__sn',timeout=60000)
        await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
        await page.evaluate("document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.game.t=0;__sn.game.weather='clear';__sn.UI.open3D(true)")
        await page.wait_for_function('Sofia3D.running&&Sofia3D.ok',timeout=30000)
        # Isolate the admission path for visual review. Separate real-module
        # tests verify a car and tram deny this exact shared reservation API.
        await page.evaluate('Drivers.update=()=>{};Drivers.fleet.length=0;Drivers.nearbyVehicles=()=>[];Trams.update=()=>{};Trams.list=()=>[];__sn.renderer.networkTrams=[]')
        fixture=await page.evaluate("""() => {
          const R=__sn.renderer,WS=WorldScale;
          if(typeof Citizens!=='undefined')Citizens.reconcile=()=>{};
          R.peds.length=0;R.cars.length=0;R.legacyTram=false;
          // nearPeds can retain a bucket snapshot for one render after the
          // actor list is cleared; make this isolated route explicitly empty.
          R.nearPeds=()=>[];
          R.vehicleAt=()=>false;
          const clear=(x,y,r)=>R.walkableDisc(x,y,r)&&R.walkPropDisc(x,y,r)&&!R.vehicleAt(x,y,r)&&
            !( __sn.game.rival?.buildings||[] ).some(q=>WalkCamera.discHitsRect(x,y,r,q));
          for(const s of StreetGeometry.nearby(0,0,96,96)){
            if(!StreetGeometry.motorRoad(s.r))continue;
            const x=(s.a[0]+s.b[0])/2,y=(s.a[1]+s.b[1])/2;
            if(Math.hypot(x-48,y-48)>18)continue;
            for(const side of [1,-1]){
              const nx=-s.dy*side,ny=s.dx*side;
              const sx=x+nx*(s.w/2+WS.walkingRadius+.02),sy=y+ny*(s.w/2+WS.walkingRadius+.02),dx=-nx,dy=-ny;
              if(!R.walkableDisc(sx,sy,WS.walkingRadius)||R.onCarriageway(sx,sy)||R.onTrack(sx,sy))continue;
              const plan=R.walkCrossingPlan(sx,sy,dx,dy,WS.walkingRadius,3.2,(px,py)=>clear(px,py,WS.walkingRadius));
              if(!plan)continue;
              const probe={junctions:new Set(),walkCamera:true,state:'walk'};
              if(!Drivers.reservePedestrianCrossing(probe,sx,sy,plan.movement,R))continue;
              Drivers.updatePedestrianCrossing(probe,false);
              const heading=Math.atan2(dx,-dy);Sofia3D.cam.tx=sx;Sofia3D.cam.tz=sy;Sofia3D.cam.yaw=-heading;
              // Enter in this same evaluation so no game frame can move the camera between selection and entry.
              __sn.UI.enterFirstPerson();
              return {entered:Sofia3D.firstPerson,street:s.r.n||s.r.c,start:{x:sx,y:sy},direction:{x:dx,y:dy},heading,distance:plan.distance};
            }
          }
          return null;
        }""")
        assert fixture,'no bounded real street crossing found in production geometry'
        assert fixture['entered'],f'first-person entry rejected at the selected crossing: {fixture}'
        await page.wait_for_function('Sofia3D.firstPerson',timeout=5000)
        actual=await page.evaluate("""() => {
          const q=SofiaWalk.pose,R=__sn.renderer;
          const clear=(x,y,r)=>R.walkableDisc(x,y,r)&&R.walkPropDisc(x,y,r)&&
            !(__sn.game.rival?.buildings||[]).some(b=>WalkCamera.discHitsRect(x,y,r,b));
          const routes=[];
          for(const s of StreetGeometry.nearby(q.x-4,q.y-4,q.x+4,q.y+4)){
            if(!StreetGeometry.motorRoad(s.r))continue;
            for(const sign of [1,-1]){
              const dx=-s.dy*sign,dy=s.dx*sign;
              const plan=R.walkCrossingPlan(q.x,q.y,dx,dy,WorldScale.walkingRadius,3.2);
              if(plan)routes.push({dx,dy,plan,street:s.r.n||s.r.c});
            }
          }
          const route=routes.sort((a,b)=>a.plan.distance-b.plan.distance)[0]||null;
          return route?{x:q.x,y:q.y,heading:Math.atan2(route.dx,-route.dy),direction:{x:route.dx,y:route.dy},plan:route.plan,street:route.street}:null;
        }""")
        assert actual and actual['plan'],f'camera spawn had no clear bounded street crossing: fixture={fixture}'
        await page.evaluate("""(h)=>{SofiaWalk.heading((h*180/Math.PI+360)%360,'native',performance.now());SofiaWalk.manual(1)}""",actual['heading'])
        # Capture the actual street-level view after crossing movement begins.
        await page.wait_for_timeout(700)
        await page.screenshot(path=str(out/'crossing-approach.png'))
        before=await page.evaluate('SofiaWalk.pose')
        # Leave headroom for bounded acceleration and the slowest SwiftShader
        # host; the admitted route still stops at its legal exit.
        await page.wait_for_timeout(10000)
        after=await page.evaluate('SofiaWalk.pose')
        await page.screenshot(path=str(out/'crossing-moving.png'))
        progress_before=((before['x']-actual['x'])**2+(before['y']-actual['y'])**2)**.5
        travelled=((after['x']-actual['x'])**2+(after['y']-actual['y'])**2)**.5
        assert travelled>progress_before+1e-4 or travelled>=actual['plan']['distance']-.03,f'first-person camera neither advanced nor completed the crossing before the safety stop: fixture={fixture}, actual={actual}, before={before}, after={after}'
        assert travelled>=actual['plan']['distance']-.03,f'camera did not finish its admitted bounded crossing: travelled={travelled:.3f}, expected={actual["plan"]["distance"]:.3f}'
        await page.evaluate('SofiaWalk.manual(0);Sofia3D.exitFirstPerson()')
        await page.screenshot(path=str(out/'crossing-exit.png'))
        await browser.close()
        assert not errors,errors
        print({'browser':'Chromium SwiftShader','fixture':fixture,'cameraSpawn':{k:actual[k] for k in ('x','y','heading')},'movedFrom':{k:before[k] for k in ('x','y')},'movedTo':{k:after[k] for k in ('x','y')},'screenshots':str(out),'pageErrors':errors})

asyncio.run(main())
