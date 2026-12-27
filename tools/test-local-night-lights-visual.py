#!/usr/bin/env python3
"""Verify bounded player-built street-lamp lighting in the production WebGL scene."""
import asyncio, functools, http.server, json, pathlib, threading
from PIL import Image
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'local-night-lights'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    browser=None
    errors=[]
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            context=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
            await context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
            page=await context.new_page()
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
            await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
            await page.goto(url,wait_until='domcontentloaded')
            await page.wait_for_function('!!window.__sn',timeout=60000)
            await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
            setup=await page.evaluate("""() => {
              SofiaWeather.refresh=()=>{};SofiaLive.fleetPolicy='offline';SofiaLive.stop();
              const g=__sn.game;localStorage.clear();g.reset();g._simWeather='clear';g.liveWeather=null;g.t=420*.435;
              __sn.UI.afterChange();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');
              document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
              Object.assign(Sofia3D.cam,{tx:48,ty:.55,tz:48,dist:19,pitch:.50,yaw:Math.PI/4,persp:false});
              const lamps=[],samples=[];
              const bases=[[43,43],[53,43],[43,53],[53,53]];
              for(const [cx,cy] of bases){
                let placed=null;
                for(let r=0;r<=7&&!placed;r++)for(let dy=-r;dy<=r&&!placed;dy++)for(let dx=-r;dx<=r&&!placed;dx++){
                  if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
                  const x=cx+dx,y=cy+dy;if(g.canPlace('lamp',x,y,false)!==true)continue;
                  const result=g.place('lamp',x,y,true,false);if(result.ok)placed=result.b;
                }
                if(!placed)throw Error('could not place four legal lamp fixtures');
                lamps.push({x:placed.x,y:placed.y});
              }
              for(const lamp of lamps){
                let candidate=null;
                for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2],[1,1],[-1,1],[1,-1],[-1,-1]]){
                  const x=lamp.x+.5+dx,y=lamp.y+.5+dy,ix=Math.floor(x),iy=Math.floor(y);
                  if(Math.hypot(dx,dy)<1.4||Math.hypot(dx,dy)>2.6||ix<0||iy<0||ix>=GRID||iy>=GRID)continue;
                  const k=g.idx(ix,iy);if(g.occ[k]||g.blocked[k])continue;
                  candidate={x,y};break;
                }
                if(candidate)samples.push(candidate);
              }
              Sofia3D.rebuild();return {lamps,samples,night:g.nightFactor(),camera:{x:Sofia3D.cam.tx,y:Sofia3D.cam.tz,dist:Sofia3D.cam.dist}};
            }""")
            await page.wait_for_function('Sofia3D.diag.localNightLighting?.available===true && Sofia3D.diag.localNightLighting.active===4',timeout=30000)
            await page.wait_for_timeout(800)
            await page.locator('#gl3d').screenshot(path=str(OUT/'street-lamps-night.png'))
            projected=await page.evaluate("ps=>ps.map(p=>Sofia3D.project(p.x,.035,p.y))",setup['samples'])
            await page.evaluate('''() => {window.__lampLightDiag=Sofia3D.diag.localNightLighting;window.__lampLightFault=Sofia3D.diag.fault;}''')
            after=Image.open(OUT/'street-lamps-night.png').convert('RGB')
            samples=[]
            for i,(p,q) in enumerate(zip(setup['samples'],projected)):
                if not q:continue
                x,y=round(q['x']),round(q['y']);vals=[]
                for yy in range(max(0,y-3),min(after.height,y+4)):
                    for xx in range(max(0,x-3),min(after.width,x+4)):
                        r,g,b=after.getpixel((xx,yy));vals.append(.2126*r+.7152*g+.0722*b)
                if vals:samples.append({'world':p,'screen':q,'luma':round(sum(vals)/len(vals),2)})
            report={'engine':'Chromium SwiftShader WebGL1','fixture':setup,'lighting':await page.evaluate('window.__lampLightDiag'),
              'fault':await page.evaluate('window.__lampLightFault'),'groundSamples':samples,'pageErrors':errors,'screenshots':str(OUT)}
            (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
            print(json.dumps(report,indent=2))
            assert report['lighting']['available'] and report['lighting']['active']==4, 'four nearby built lamps were not submitted to the city shader'
            assert report['fault'] is None and not errors, 'night scene reported a WebGL or browser error'
            assert len(samples)>=2,'could not inspect nearby ground around the legal lamp placements'
            await browser.close();browser=None
    finally:
        if browser: await browser.close()
        server.shutdown()

if __name__=='__main__': asyncio.run(main())
