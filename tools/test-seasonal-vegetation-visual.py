#!/usr/bin/env python3
"""Capture the same deterministic tree fixture in all four seasons and views."""
import asyncio, functools, http.server, json, pathlib, threading
from PIL import Image, ImageChops
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'seasonal-vegetation'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*_args):pass

async def main():
    report={'errors':[],'views':{},'seasonChunkRebuilds':[]}
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                context=await browser.new_context(viewport={'width':480,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
                async def offline(route):
                    if route.request.url.startswith(base):await route.continue_()
                    else:await route.abort()
                await context.route('**/*',offline)
                page=await context.new_page();page.on('pageerror',lambda e:report['errors'].append(str(e)))
                await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
                await page.goto(base,wait_until='domcontentloaded');await page.wait_for_function('!!window.__sn',timeout=60000)
                await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
                await page.click('button:has-text("Let\'s build")')
                await page.evaluate("()=>{__sn.UI.cancelBuild();__sn.UI.closeSheet();SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};}")
                setup=await page.evaluate('''()=>{
                  const g=__sn.game,r=__sn.renderer;g.buildings=[];g.occ.fill(0);
                  g.props=[{x:34,y:30,kind:'tree',s:1},{x:35,y:30,kind:'chestnut',s:1},{x:36,y:32,kind:'pine',s:1},{x:33,y:32,kind:'bush',s:1}];
                  g.weather='clear';g.dayTime=()=>.45;g.nightFactor=()=>0;
                  const before=JSON.stringify({turn:g.turn,res:g.res,buildings:g.buildings,props:g.props.map(p=>[p.x,p.y,p.kind,p.s])});
                  return {before,turn:g.turn,res:{...g.res},props:g.props.map(p=>[p.x,p.y,p.kind,p.s])};
                }''')
                for view in ('canvas','webgl'):
                    if view=='webgl':
                        ok=await page.evaluate('''()=>{if(!__sn.UI.open3D(true))return false;Sofia3D.setTarget(35,31);Sofia3D.cam.dist=8;Sofia3D.cam.pitch=.35;Sofia3D.cam.yaw=.55;return true;}''')
                        assert ok,'WebGL renderer unavailable'
                        await page.wait_for_function('Sofia3D.diag&&Sofia3D.diag.ok',timeout=30000)
                        await page.wait_for_timeout(800)
                    else:
                        await page.evaluate('''()=>{const r=__sn.renderer;r.z=1.2;r.centerOn(35,31,true);}''')
                    snapshots=[]
                    for season in range(4):
                        sample=await page.evaluate('''([season,view])=>{
                          const g=__sn.game,r=__sn.renderer;g.t=season*1200;
                          if(view==='canvas'){
                            if(Sofia3D.running)__sn.UI.close3D();r.draw();
                          }else{
                            if(!Sofia3D.running)__sn.UI.open3D(true);
                            Sofia3D.rebuild();
                          }
                          const p=view==='canvas'?r.worldToScreen(34.5,30.5,0):Sofia3D.project(34.5,.1,30.5);
                          return {season:g.season(),point:p,canvasSize:[document.querySelector(view==='canvas'?'#game':'#gl3d').width,document.querySelector(view==='canvas'?'#game':'#gl3d').height],build:view==='webgl'?Sofia3D.counts.lastBuild:null};
                        }''',[season,view])
                        await page.wait_for_timeout(120)
                        selector='#game' if view=='canvas' else '#gl3d'
                        path=OUT/f'{view}-season-{season}.png';await page.locator(selector).screenshot(path=str(path))
                        sample['file']=path.name;snapshots.append(sample)
                        if view=='webgl' and season>0:report['seasonChunkRebuilds'].append(sample['build']['chunks'])
                    report['views'][view]=snapshots
                state=await page.evaluate('''()=>({turn:__sn.game.turn,res:__sn.game.res,before:JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,buildings:__sn.game.buildings,props:__sn.game.props.map(p=>[p.x,p.y,p.kind,p.s])}),fault:Sofia3D.diag.fault})''')
                assert state['turn']==setup['turn'] and state['res']==setup['res'],'seasonal rendering changed economy state'
                assert state['before']==setup['before'],'seasonal rendering changed placed geometry or props'
                assert not state['fault'],state
                assert report['seasonChunkRebuilds']==[1,1,1],report['seasonChunkRebuilds']
                await page.screenshot(path=str(OUT/'webgl-winter-city.png'))
                assert not report['errors'],report['errors']
                await context.close()
            finally:await browser.close()
    finally:
        server.shutdown();(OUT/'report.json').write_text(json.dumps(report,indent=2))
    # Pixel checks are limited to the captured tree neighborhood, excluding
    # most HUD and city content from the image-difference evidence.
    pixel_diffs={}
    for view,rows in report['views'].items():
        images=[]
        for row in rows:
            im=Image.open(OUT/row['file']).convert('RGB');px,py=row['point']['x'],row['point']['y']
            left=max(0,int(px)-70);top=max(0,int(py)-90);images.append(im.crop((left,top,min(im.width,left+140),min(im.height,top+180))))
        diffs=[]
        for i in range(3):
            if images[i].size!=images[i+1].size:diffs.append(None);continue
            histogram=ImageChops.difference(images[i],images[i+1]).convert('L').histogram()
            diffs.append(sum(level*count for level,count in enumerate(histogram)))
        assert all(v is None or v>3000 for v in diffs),(view,diffs)
        pixel_diffs[view]=diffs
    report['pixelDiffs']=pixel_diffs;(OUT/'report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))

asyncio.run(main())
