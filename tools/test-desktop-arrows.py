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
  ctx=await browser.new_context(viewport={'width':960,'height':540},device_scale_factor=1,has_touch=False,is_mobile=False,locale='en-US')
  async def offline(route):
   if route.request.url.startswith(url): await route.continue_()
   else: await route.abort()
  await ctx.route('**/*',offline); page=await ctx.new_page(); page.on('pageerror',lambda e:report['errors'].append(str(e)))
  await page.goto(url,wait_until='domcontentloaded'); await page.wait_for_function('!!window.__sn',timeout=60000); await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
  await page.evaluate("""() => {document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();if(Sofia3D.running)__sn.UI.close3D();__sn.game.t=0;__sn.game.weather='clear';__sn.UI.open3D(true);}""")
  await page.wait_for_function('Sofia3D.running&&Sofia3D.ok',timeout=30000)
  await page.evaluate('__sn.UI.enterFirstPerson()'); await page.wait_for_function('Sofia3D.firstPerson',timeout=5000)
  pose='() => {const {x,y,heading,speed}=SofiaWalk.pose;return {x,y,heading,speed}}'
  start=await page.evaluate(pose)
  await page.keyboard.down('ArrowUp')
  await page.wait_for_function('p=>Math.hypot(SofiaWalk.pose.x-p.x,SofiaWalk.pose.y-p.y)>.05',arg=start)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowDown')
  before=await page.evaluate(pose)
  await page.wait_for_function('p=>(SofiaWalk.pose.x-p.x)*Math.sin(p.heading)-(SofiaWalk.pose.y-p.y)*Math.cos(p.heading)<-.01',arg=before)
  await page.keyboard.up('ArrowDown')
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('ArrowRight')
  await page.wait_for_function('p=>Math.sin(SofiaWalk.pose.heading-p.heading)>.15',arg=start)
  await page.evaluate("window.dispatchEvent(new Event('blur'))")
  await page.wait_for_function('SofiaWalk.pose.speed===0&&__sn.UI._walkManualInputs.size===0')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.up('ArrowRight')
  await page.screenshot(path=str(OUT/'desktop-arrows.png'))
  before=await page.evaluate(pose)
  await page.keyboard.down('ArrowLeft')
  await page.wait_for_function('p=>Math.sin(SofiaWalk.pose.heading-p.heading)<-.15',arg=before)
  await page.keyboard.up('ArrowLeft')
  assert await page.evaluate('__sn.UI._walkManualInputs.size===0')
  # Resolve a browser motion prompt after leaving and reentering.
  result=await page.evaluate('''async () => {
    const saved={source:Steps.source,start:Steps.start,motion:window.DeviceMotionEvent};
    let resolve,starts=0;
    try {
      Steps.source='motion';
      Steps.start=()=>{starts++};
      window.DeviceMotionEvent={requestPermission:()=>new Promise(r=>resolve=r)};
      const request=()=>document.getElementById('walk-view-steps').onclick();
      const old=request();
      __sn.UI.exitFirstPerson();
      __sn.UI.enterFirstPerson();
      resolve('granted');
      await old;
      const stale=starts;
      const fresh=request();
      resolve('granted');
      await fresh;
      return {stale,starts};
    } finally {
      Steps.source=saved.source;
      Steps.start=saved.start;
      window.DeviceMotionEvent=saved.motion;
    }
  }''')
  assert result==dict(stale=0,starts=1),result
  # Exercise the actual UI subscription and callback boundary with a
  # deterministic native clock. A callback from the previous walk is stale.
  result=await page.evaluate('''() => {
    __sn.UI.exitFirstPerson();
    const starts=[];
    let stops=0;
    window.AndroidHeading={available:()=>true,start:id=>{starts.push(id);return 7000},stop:()=>stops++};
    __sn.UI.enterFirstPerson();
    const packet={v:1,source:'rotation',session:starts[0],sample:7000,degrees:90,accuracy:3,rotation:90};
    const first=window.SofiaWalk.heading(packet);
    __sn.UI.exitFirstPerson();
    __sn.UI.enterFirstPerson();
    const stale=window.SofiaWalk.heading(packet);
    const fresh=window.SofiaWalk.heading({...packet,session:starts[1]});
    const source=SofiaWalk.pose.source;
    __sn.UI.exitFirstPerson();
    return {first,stale,fresh,source,stops};
  }''')
  assert result==dict(first=True,stale=False,fresh=True,source='native',stops=2),result
  assert not report['errors'],report
  print(start,await page.evaluate(pose))
  await browser.close()
 server.shutdown()
asyncio.run(main())
