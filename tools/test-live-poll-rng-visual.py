import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/live-poll-rng-visual';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline);await ctx.add_init_script("window.__bridgeIds=[];window.AndroidTrams={get:(url,id)=>window.__bridgeIds.push(id)};");pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    async def boot():
     await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await boot()
    first=await pg.evaluate("""()=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();__bridgeIds.length=0;let draws=0,original=Math.random;Math.random=()=>{draws++;return original()};try{SofiaLive.poll(true);let id=SofiaLive.pending;if(!id||__bridgeIds.length!==1)throw Error('bridge dispatch missing');return {id,draws};}finally{Math.random=original}}""")
    assert first['draws']==0
    await pg.reload(wait_until='domcontentloaded');await boot()
    result=await pg.evaluate("""(old)=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();__bridgeIds.length=0;let draws=0,original=Math.random;Math.random=()=>{draws++;return original()};try{SofiaLive.poll(true);let id=SofiaLive.pending;if(!id||__bridgeIds.length!==1)throw Error('new bridge dispatch missing');SofiaLive.deliver(old,null,'late prior document');let staleRejected=SofiaLive.pending===id&&SofiaLive.busy;SofiaLive.deliver(id,null,'current fixture error');let finalized=!SofiaLive.busy&&!SofiaLive.pending&&!!SofiaLive.error;return {different:id!==old,staleRejected,finalized,draws};}finally{Math.random=original;SofiaLive.fleetPolicy='hybrid';SofiaLive.stop()}}""",first['id'])
    report['reload']=result;assert all([result['different'],result['staleRejected'],result['finalized'],result['draws']==0]),result
    await pg.evaluate("""()=>{SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();}""");await pg.wait_for_timeout(500);await pg.screenshot(path=str(out/'game.png'));report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
