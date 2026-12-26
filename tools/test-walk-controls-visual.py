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
  crossingProbe=await page.evaluate("""() => {
    const p=SofiaWalk.pose,r=WorldScale.walkingRadius,renderer=__sn.renderer,dx=Math.sin(p.heading),dy=-Math.cos(p.heading);
    const occupy=(x,y)=>renderer.walkableDisc(x,y,r)&&renderer.walkPropDisc(x,y,r)&&!(__sn.game.rival?.buildings||[]).some(q=>WalkCamera.discHitsRect(x,y,r,q));
    const plan=renderer.walkCrossingPlan(p.x,p.y,dx,dy,r,3.2,occupy);
    return {startRoad:renderer.onCarriageway(p.x,p.y),startRail:renderer.onTrack(p.x,p.y),plan:plan?{distance:plan.distance,target:plan.target}:null};
  }""")
  report['crossingProbe']=crossingProbe
  if not crossingProbe["plan"]: raise AssertionError(f'first-person spawn has no safe crossing route in its forward direction: {crossingProbe}')
  (OUT/'walk-controls-mobile.json').write_text(json.dumps(report,indent=2))
  liveStart=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y})');liveButton=page.locator('#walk-view-forward');liveBox=await liveButton.bounding_box();await page.mouse.move(liveBox['x']+liveBox['width']/2,liveBox['y']+liveBox['height']/2);await page.mouse.down();await page.wait_for_timeout(1200);liveMove=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,blocked:SofiaWalk.pose.blocked,reason:SofiaWalk.pose.blockedReason,status:document.querySelector("#walk-view-status").textContent})');await page.mouse.up();report['productionArrow']={'start':liveStart,'pose':liveMove,'distanceTiles':((liveMove['x']-liveStart['x'])**2+(liveMove['y']-liveStart['y'])**2)**.5}
  if liveMove['blocked'] and not liveMove['reason']: raise AssertionError(f'blocked live arrow did not expose its cause: {liveMove}')
  if report['productionArrow']['distanceTiles']<.2: raise AssertionError(f'production first-person spawn arrow remained sluggish: {report["productionArrow"]}')
  await page.evaluate("""() => {window.__routePlanCalls=0;window.__pedRoute=__sn.renderer.pedRoute;__sn.renderer.pedRoute=function(...args){window.__routePlanCalls++;return __pedRoute.apply(this,args);};}""")
  for prefix in ['building:', 'platform:']:
   choices=await page.locator('#walk-view-destination option').evaluate_all("(options,prefix)=>options.map(o=>o.value).filter(v=>v.startsWith(prefix))",prefix)
   assert choices, f'No walking destinations for {prefix}'
   for choice in choices[:6]:
    await page.select_option('#walk-view-destination',value=choice)
    nav=await page.evaluate('SofiaWalk.pose.navigation')
    assert nav and nav['id']==choice, f'Wrong walking destination for {choice}'
    if nav['reachable']: break
   assert nav['reachable'], f'No reachable local destination for {prefix}'
   report[prefix]=nav
   await page.screenshot(path=str(OUT/('walk-local-'+prefix[:-1]+'.png')))
   await page.locator('#walk-view-clear-route').click()
   assert await page.evaluate('SofiaWalk.pose.navigation===null')
  await page.select_option('#walk-view-destination',value='nevsky')
  await page.wait_for_timeout(250)
  route=await page.evaluate("({nav:SofiaWalk.pose.navigation,status:document.querySelector('#walk-view-route').textContent,visible:!document.querySelector('#walk-view-route').hidden})")
  report['wayfinding']=route
  if not route['visible'] or not route['nav'] or not route['nav']['reachable']:
   raise AssertionError(f'Nevsky Cathedral did not produce visible safe route guidance: {route}')
  await page.evaluate("() => {window.__routePlansBeforeMutation=window.__routePlanCalls;__sn.game.citizenRevision++;SofiaWalk.update(.016);}")
  routePlans=await page.evaluate('({before:window.__routePlansBeforeMutation,after:window.__routePlanCalls,reachable:SofiaWalk.pose.navigation.reachable})')
  report['buildingRevisionReplan']=routePlans
  if routePlans['after']<=routePlans['before'] or not routePlans['reachable']:
   raise AssertionError(f'first-person route did not replan after a building-world revision: {routePlans}')
  await page.screenshot(path=str(OUT/'walk-wayfinding-mobile.png'))
  await page.evaluate("() => {LANG='bg';__sn.UI.refreshFirstPerson();}")
  localized=await page.locator('#walk-view-destination option').first.text_content()
  localizedRoute=await page.locator('#walk-view-route').text_content()
  localizedHint=await page.locator('#walk-view-hint').text_content()
  report.update({'localizedDestinationPrompt':localized,'localizedRoute':localizedRoute,'localizedHint':localizedHint})
  if 'Изберете' not in localized or 'Храм' not in localizedRoute or 'Завийте' not in localizedRoute or 'Завъртете' not in localizedHint:
   raise AssertionError(f'Bulgarian route controls did not localize: {report}')
  await page.screenshot(path=str(OUT/'walk-wayfinding-bg-mobile.png'))
  # Short landscape screens keep the centre available for drag-look.
  for lang,w,h in [('bg',568,320),('en',844,390),('bg',480,320)]:
   await page.set_viewport_size({'width':w,'height':h})
   await page.evaluate("lang=>{LANG=lang;__sn.UI.refreshFirstPerson()}",lang)
   options=page.locator('#walk-view-options')
   assert await options.is_visible()
   for expanded in [False,True]:
    if expanded: await options.tap()
    assert await options.get_attribute('aria-expanded')==str(expanded).lower()
    assert await page.locator('#walk-view-destination').is_visible()==expanded
    assert await page.locator('#walk-view-route').is_visible()
    layout=await page.evaluate("""()=>{
      const panel=document.querySelector('#walk-view'),box=panel.getBoundingClientRect();
      const controls=[...panel.querySelectorAll('button,select')].filter(e=>e.offsetWidth);
      return {height:box.height,width:box.width,overflow:panel.scrollWidth-panel.clientWidth,
        hit:controls.every(e=>{const r=e.getBoundingClientRect();
          return r.width>=44&&r.height>=44&&(e.tagName==="SELECT"||e.scrollWidth<=e.clientWidth+1)&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e}),
        clear:!panel.contains(document.elementFromPoint(innerWidth/2,innerHeight/2))};
    }""")
    report[f'landscape-{lang}-{w}-{expanded}']=layout
    await page.screenshot(path=str(OUT/f'walk-landscape-{lang}-{w}-{expanded}.png'))
    assert layout['overflow']<=1 and layout['hit'],layout
    if expanded:
     assert (await page.locator('#walk-view-destination').bounding_box())['width']>=150
     await page.locator('#walk-view-destination').focus()
     await page.keyboard.press('ArrowDown')
     assert await page.evaluate("document.activeElement.id==='walk-view-destination'")
     await page.select_option('#walk-view-destination',value='nevsky')
    if not expanded: assert layout['height']<=h*.34 and layout['clear'],layout
   await options.tap()
  await page.set_viewport_size({'width':390,'height':844})
  assert not await page.locator('#walk-view-options').is_visible()
  assert await page.locator('#walk-view-destination').is_visible()
  await page.evaluate("() => {LANG='en';__sn.UI.refreshFirstPerson();__sn.UI.setWalkDestination('');}")
  # Keep the camera, GL renderer and real touch events active, but use an open
  # walkability fixture so the speed check cannot be dominated by a live car,
  # pedestrian or crossing while it turns from the production spawn heading.
  await page.evaluate("""() => {
    window.__arrowTestWorld={walkable:(x,y)=>x>0&&x<95&&y>0&&y<95,
      walkableDisc:(x,y,r)=>x-r>0&&x+r<95&&y-r>0&&y+r<95,
      frontage:()=>null,onCarriageway:()=>false,onTrack:()=>false};
    if(!SofiaWalk.start(window.__arrowTestWorld,48,48,0))throw Error('open arrow fixture did not start');
  }""")
  await page.wait_for_timeout(200)
  before=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,heading:SofiaWalk.pose.heading,blocked:SofiaWalk.pose.blocked})')
  button=page.locator('#walk-view-forward'); await button.wait_for(state='visible'); box=await button.bounding_box(); await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2); await page.mouse.down(); await page.wait_for_timeout(1500); mid=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,speed:SofiaWalk.pose.speed,blocked:SofiaWalk.pose.blocked})'); await page.mouse.up(); await page.wait_for_timeout(300)
  held=((mid['x']-before['x'])**2+(mid['y']-before['y'])**2)**.5
  report.update({'before':before,'afterHold':mid,'heldSeconds':1.5,'distanceTiles':held})
  await page.screenshot(path=str(OUT/'walk-held-arrow-mobile.png'))
  # The clear-lane check measures pointer control and requested camera speed.
  # SwiftShader can render fewer frames than real time, so don't treat that
  # software-renderer frame rate as a physical-device movement benchmark.
  if held<.12 or abs(mid['speed'])<.247 or mid['blocked']: raise AssertionError(f'held arrow failed to move briskly or reached an obstacle: {held:.3f} tiles in 1.5 seconds: before={before} after={mid}')
  # Reset the same controller and check the real mobile touch event path.
  await page.evaluate("""() => {if(!SofiaWalk.start(window.__arrowTestWorld,48,48,0))throw Error('arrow tap fixture did not restart');}""")
  await page.wait_for_timeout(200)
  await page.evaluate("""() => {window.__manualTapCount=0;const original=SofiaWalk.manualStep;SofiaWalk.manualStep=function(d){window.__manualTapCount++;return original.call(SofiaWalk,d);};}""")
  backButton=page.locator('#walk-view-back'); box=await backButton.bounding_box(); tapBefore=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y})'); await page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
  tapCount=await page.evaluate('window.__manualTapCount'); await page.wait_for_timeout(1500)
  tapAfter=await page.evaluate('({x:SofiaWalk.pose.x,y:SofiaWalk.pose.y,blocked:SofiaWalk.pose.blocked,pending:SofiaWalk.pose.pending,speed:SofiaWalk.pose.speed})')
  backwards=((tapAfter['x']-tapBefore['x'])**2+(tapAfter['y']-tapBefore['y'])**2)**.5
  report.update({'backTapSeconds':1.5,'backTapCount':tapCount,'backTapDistanceTiles':backwards,'afterBackTap':tapAfter})
  await page.screenshot(path=str(OUT/'walk-back-tap-mobile.png'))
  if tapCount<1: raise AssertionError('short back-arrow touch tap did not queue its bounded step')
  if backwards<.08: raise AssertionError(f'back arrow touch tap moved only {backwards:.3f} tiles: before={tapBefore}, after={tapAfter}')
  recovery=await page.evaluate("""() => {
    let revision=0,blocked=false;
    const world={walkable:(x,y)=>x>0&&x<95&&y>0&&y<95,
      walkableDisc:(x,y,r)=>x-r>0&&x+r<95&&y-r>0&&y+r<95&&(!blocked||Math.hypot(x-48,y-48)>.26+r),
      walkPropDisc:()=>true,walkRouteRevision:()=>revision,onCarriageway:()=>false,onTrack:()=>false,frontage:()=>null};
    if(!SofiaWalk.start(world,48,48,0))throw Error('recovery fixture did not start');
    const before={x:SofiaWalk.pose.x,y:SofiaWalk.pose.y};blocked=true;revision++;SofiaWalk.update(1/60);
    const after=SofiaWalk.pose;
    return {before,after:{x:after.x,y:after.y,blocked:after.blocked,recoveryFailed:after.recoveryFailed},distance:Math.hypot(after.x-before.x,after.y-before.y)};
  }""")
  report['mutationRecovery']=recovery
  await page.screenshot(path=str(OUT/'walk-mutation-recovery-mobile.png'))
  if recovery['after']['recoveryFailed'] or not (.25<recovery['distance']<.5): raise AssertionError(f'camera did not move to a nearby safe point after a world mutation: {recovery}')
  trapped=await page.evaluate("""() => {
    let revision=0,blocked=false;
    const world={walkable:(x,y)=>x>0&&x<95&&y>0&&y<95,
      walkableDisc:(x,y,r)=>x-r>0&&x+r<95&&y-r>0&&y+r<95&&(!blocked||Math.hypot(x-48,y-48)>1+r),
      walkPropDisc:()=>true,walkRouteRevision:()=>revision,onCarriageway:()=>false,onTrack:()=>false,frontage:()=>null};
    if(!SofiaWalk.start(world,48,48,0))throw Error('trapped recovery fixture did not start');blocked=true;revision++;
    return true;
  }""")
  if not trapped: raise AssertionError('trapped fixture did not start')
  await page.wait_for_function('!Sofia3D.firstPerson',timeout=3000)
  report['unrecoverableMutationExitedWalking']=True
  await page.screenshot(path=str(OUT/'walk-mutation-safe-exit-mobile.png'))
  if report['errors']: raise AssertionError(f'browser errors: {report["errors"]}')
  print(json.dumps(report,indent=2))
  (OUT/'walk-controls-mobile.json').write_text(json.dumps(report,indent=2))
  await browser.close()
 server.shutdown(); print(json.dumps(report,indent=2))
asyncio.run(main())
