import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright
REPO=pathlib.Path(__file__).resolve().parents[1]
GAME=REPO/'game'
OUT=REPO/'dist'/'visual'
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
async def main():
 OUT.mkdir(parents=True,exist_ok=True)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(GAME)))
 threading.Thread(target=server.serve_forever,daemon=True).start(); url=f'http://127.0.0.1:{server.server_port}/'
 report={'errors':[]}
 async with async_playwright() as p:
  browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,locale='en-US')
  async def offline(route):
   if route.request.url.startswith(url): await route.continue_()
   else: await route.abort()
  await ctx.route('**/*',offline); page=await ctx.new_page(); page.on('pageerror',lambda e:report['errors'].append(str(e)))
  await page.goto(url,wait_until='domcontentloaded'); await page.wait_for_function('!!window.__sn',timeout=60000); await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
  await page.evaluate("""() => {document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();if(Sofia3D.running)__sn.UI.close3D();__sn.game.t=0;__sn.game.weather='clear';__sn.UI.open3D(true);}""")
  await page.wait_for_function('Sofia3D.running&&Sofia3D.ok',timeout=30000)
  await page.evaluate('__sn.UI.enterFirstPerson()'); await page.wait_for_function('Sofia3D.firstPerson',timeout=5000)
  spawn=await page.evaluate("""() => {
    const p=SofiaWalk.pose,structures=[...(__sn.game.buildings||[]),...((__sn.game.rival&&__sn.game.rival.buildings)||[])].filter(b=>{const d=BUILDINGS[b.type]||{};return b.cat!=='park'&&b.cat!=='deco'&&d.art!=='tree';});
    const nearest=Math.min(Infinity,...structures.map(b=>{const x=Math.max(b.x,Math.min(p.x,b.x+(b.w||1))),y=Math.max(b.y,Math.min(p.y,b.y+(b.h||1)));return Math.hypot(p.x-x,p.y-y);}));
    return {x:p.x,y:p.y,heading:p.heading,nearestBuilding:nearest};
  }""")
  report['spawn']=spawn;await page.screenshot(path=str(OUT/'walk-spawn-mobile.png'))
  if spawn['nearestBuilding']<.35: raise AssertionError(f'first-person spawn hugs a building facade: {spawn}')
  fixture=await page.evaluate("""() => {
    const R=__sn.renderer;Drivers.update=()=>{};Drivers.fleet.length=0;Trams.update=()=>{};R.networkTrams=[];R.peds.length=0;
    const q=SofiaWalk.pose,r=WorldScale.walkingRadius;
    const clear=(x,y)=>R.walkableDisc(x,y,r)&&R.walkPropDisc(x,y,r)&&!R.onCarriageway(x,y)&&!R.onTrack(x,y)&&!R.vehicleAt(x,y,r)&&!R.vehicleNear(x,y,.5);
    for(let i=0;i<32;i++){
      const h=i*Math.PI/16,dx=Math.sin(h),dy=-Math.cos(h);let reach=0;
      for(let d=.05;d<=.55;d+=.025){if(!clear(q.x+dx*d,q.y+dy*d)||R.walkCrossingIntersects(q.x,q.y,q.x+dx*d,q.y+dy*d,r))break;reach=d;}
      if(reach>=.30){const turn=Math.atan2(Math.sin(h-q.heading),Math.cos(h-q.heading));SofiaWalk.look(turn/.004,0);return {x:q.x,y:q.y,heading:h,clearTiles:reach};}
    }
    return null;
  }""")
  if not fixture: raise AssertionError('no clear safe path for held arrow visual')
  await page.wait_for_timeout(400)
  before=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,heading:SofiaWalk.pose.heading,blocked:SofiaWalk.pose.blocked})')
  button=page.locator('#walk-view-forward'); await button.wait_for(state='visible'); box=await button.bounding_box(); await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2); await page.mouse.down(); await page.wait_for_timeout(1500); mid=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,blocked:SofiaWalk.pose.blocked})'); await page.mouse.up(); await page.wait_for_timeout(300)
  held=((mid['x']-before['x'])**2+(mid['y']-before['y'])**2)**.5
  report.update({'before':before,'afterHold':mid,'heldSeconds':1.5,'distanceTiles':held})
  await page.screenshot(path=str(OUT/'walk-held-arrow-mobile.png'))
  # A legal route can end early at a junction/collision boundary even when
  # the selected initial path was clear; require over 8 m of progress during
  # this 1.5 s sample to keep held-arrow movement brisk and measurable.
  if held<.34: raise AssertionError(f'held arrow moved only {held:.3f} tiles in 1.5 seconds: before={before} after={mid}')
  # Reset on the same safe point, turn around and test a quick backward tap.
  await page.evaluate("""({x,y,h})=>{__sn.UI.exitFirstPerson();Sofia3D.cam.tx=x;Sofia3D.cam.tz=y;Sofia3D.cam.yaw=-(h+Math.PI);__sn.UI.enterFirstPerson();}""",{'x':fixture['x'],'y':fixture['y'],'h':fixture['heading']})
  await page.wait_for_function('Sofia3D.firstPerson',timeout=5000)
  await page.evaluate("h=>SofiaWalk.heading(((h+Math.PI)*180/Math.PI+360)%360,'native',performance.now())",fixture['heading'])
  await page.wait_for_timeout(300)
  await page.evaluate("""() => {window.__manualTapCount=0;const original=SofiaWalk.manualStep;SofiaWalk.manualStep=function(d){window.__manualTapCount++;return original.call(SofiaWalk,d);};}""")
  backButton=page.locator('#walk-view-back'); box=await backButton.bounding_box(); await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2); await page.mouse.down(); await page.wait_for_timeout(350); await page.mouse.up()
  tapCount=await page.evaluate('window.__manualTapCount'); tapBefore=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y})'); await page.wait_for_timeout(1500)
  tapAfter=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,blocked:SofiaWalk.pose.blocked,pending:SofiaWalk.pose.pending,speed:SofiaWalk.pose.speed})')
  backwards=((tapAfter['x']-tapBefore['x'])**2+(tapAfter['y']-tapBefore['y'])**2)**.5
  report.update({'backTapSeconds':1.5,'backTapCount':tapCount,'backTapDistanceTiles':backwards,'afterBackTap':tapAfter})
  print(json.dumps(report,indent=2))
  await page.screenshot(path=str(OUT/'walk-back-tap-mobile.png'))
  if tapCount<1: raise AssertionError('short back-arrow pointer tap did not queue its bounded step')
  if backwards<.08: raise AssertionError(f'back arrow tap moved only {backwards:.3f} tiles: fixture={fixture}, before={tapBefore}, after={tapAfter}')
  if report['errors']: raise AssertionError(f'browser errors: {report["errors"]}')
  (OUT/'walk-controls-mobile.json').write_text(json.dumps(report,indent=2))
  await browser.close()
 server.shutdown(); print(json.dumps(report,indent=2))
asyncio.run(main())
