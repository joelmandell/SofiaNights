#!/usr/bin/env python3
"""Controlled full-game captures for weather-aware citizen leisure routing.
Uses one real representative and the production renderer; no save or economy data is written."""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist/visual/citizen-weather'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    report={'renderer':'Chromium software WebGL when available; not Android','errors':[],'states':{}}
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
                async def offline(route):
                    if route.request.url.startswith(base): await route.continue_()
                    else: await route.abort()
                await ctx.route('**/*',offline);page=await ctx.new_page()
                page.on('pageerror',lambda e:report['errors'].append(str(e)))
                page.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and ('SofiaNights error' in m.text or '3D shader link failed' in m.text or '3D frame' in m.text) else None)
                await page.goto(base,wait_until='domcontentloaded');await page.wait_for_function('!!window.__sn',timeout=60000);await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
                setup=await page.evaluate('''() => {
                  SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();
                  document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
                  const g=__sn.game,R=__sn.renderer;g.liveWeather=null;g.pop=1;g.weather='clear';g.t=(.88-.665)*Citizens.DAY_SECONDS;
                  const p=R.peds.find(q=>q.citizenSlot===0);if(!p)throw Error('representative slot zero missing');
                  for(const q of R.peds)if(q!==p&&q.citizenSlot!==undefined){q.citizenLifecycle='dormant';q.state='dormant';q.routineBuilding=null;q.routineBuildingKey=null;q.dest=null;}
                  g.citizenLocks=new Map();g._citizenLockSignature='';
                  p.gone=false;p.boarding=false;p.off=0;p.crossingJunction=false;p.crossingEmergencyId=null;p.state='routineWait';p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.dest=null;p.routineTime=null;p.routineWeather='clear';p.path=null;p.vx=p.vy=0;
                  Citizens.snapshotLocks(g,R.peds);const clear=R.syncCitizenRoutine(p);if(!clear||!p.dest||!['park','landmark','service'].includes(BUILDINGS[p.dest.type]?.cat))throw Error('clear-weather leisure did not choose an actual outdoor/visitor destination: '+p.dest?.type);
                  R.centerOn(p.x,p.y,true);R.z=1.5;
                  window.__weatherCitizen={p,origin:[p.x,p.y],target:p.dest,identity:p.citizenId};
                  return {identity:p.citizenId,activity:p.routineActivity,target:p.dest.type,targetCategory:BUILDINGS[p.dest.type]?.cat,weather:g.weather,position:[p.x,p.y],view3d:g.view3d};
                }''')
                report['states']['clear']=setup
                await page.wait_for_timeout(900);await page.screenshot(path=str(OUT/'clear-2d.png'));await page.locator('#game').screenshot(path=str(OUT/'clear-2d-canvas.png'))
                rain=await page.evaluate('''() => {
                  const g=__sn.game,R=__sn.renderer,p=window.__weatherCitizen.p;g.weather='rain';
                  p.state='routineWait';p.routineBuilding=null;p.routineBuildingKey=null;p.routineAtKey=null;p.dest=null;p.path=null;
                  p.routineTime=g.t;p.routineWeather='clear';Citizens.snapshotLocks(g,R.peds);
                  const changed=R.syncCitizenRoutine(p);if(!changed||BUILDINGS[p.dest?.type]?.cat!=='home')throw Error('same-turn rain did not choose an actual starter home: '+p.dest?.type);
                  window.__weatherCitizen.target=p.dest;
                  return {identity:p.citizenId,activity:p.routineActivity,target:p.dest.type,targetCategory:BUILDINGS[p.dest.type]?.cat,weather:g.weather,position:[p.x,p.y],sameTurn:g.t};
                }''')
                report['states']['rain']=rain;await page.wait_for_timeout(900);await page.screenshot(path=str(OUT/'rain-2d.png'));await page.locator('#game').screenshot(path=str(OUT/'rain-2d-canvas.png'))
                webgl=await page.evaluate("__sn.UI.open3D(true)")
                if webgl:
                    await page.wait_for_function('Sofia3D.running && Sofia3D.ok',timeout=30000)
                    await page.evaluate('''() => {const p=window.__weatherCitizen.p;Sofia3D.setTarget(p.x,p.y);Sofia3D.zoom(.3);}''')
                    await page.wait_for_timeout(1200)
                    diag=await page.evaluate('''() => ({running:Sofia3D.running,ok:Sofia3D.ok,fault:Sofia3D.diag?.fault,actors:Sofia3D.diag?.crowd?.count||null,
                      resident:{id:window.__weatherCitizen.p.citizenId,state:window.__weatherCitizen.p.state,target:window.__weatherCitizen.p.dest?.type,weather:__sn.game.weather}})''')
                    report['states']['rain-webgl']=diag
                    if not diag['running'] or not diag['ok'] or diag['fault']:raise AssertionError(f'WebGL visual failed: {diag}')
                    await page.screenshot(path=str(OUT/'rain-webgl.png'));await page.locator('#gl3d').screenshot(path=str(OUT/'rain-webgl-canvas.png'))
                else:
                    report['states']['rain-webgl']={'available':False}
                if report['errors']:raise AssertionError('uncaught page/renderer errors: '+str(report['errors']))
                await ctx.close()
            finally: await browser.close()
    finally:
        server.shutdown();(OUT/'report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
asyncio.run(main())
