#!/usr/bin/env python3
import asyncio,functools,http.server,json,pathlib,threading,sys
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/visual/lightning';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    await ctx.add_init_script('''(() => {const P=WebGLRenderingContext.prototype,oldLoc=P.getUniformLocation,old1=P.uniform1f,names=new WeakMap();P.getUniformLocation=function(p,n){const v=oldLoc.call(this,p,n);if(v)names.set(v,n);return v;};P.uniform1f=function(l,v){if(names.get(l)==='uFlash'&&window.__sn&&window.__sn.renderer){const a=window.__lightReadings||(window.__lightReadings=[]);a.push({value:v,shared:window.__sn.renderer.flash});if(a.length>100)a.shift();}return old1.call(this,l,v);};})()''')
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate('''() => {SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.game.weather='storm';__sn.renderer.peds=[];window.__originalUpdate=__sn.renderer.update;__sn.renderer.update=()=>{};__sn.renderer.flash=.37;window.__originalRandom=Math.random;window.__randomCalls=0;Math.random=()=>{__randomCalls++;return 0;};window.__lightReadings=[];}''')
    await pg.wait_for_function('__lightReadings.length>=3',timeout=30000)
    report['held']=await pg.evaluate('''() => ({readings:__lightReadings.slice(),randomCalls:__randomCalls,quality:__sn.renderer.quality,fault:Sofia3D.diag?.fault})''')
    assert all(abs(q['value']-.85*.37)<1e-5 for q in report['held']['readings']),report['held'];assert report['held']['randomCalls']==0,report['held'];assert not report['held']['fault']
    await pg.evaluate('''() => {__sn.UI.close3D();__sn.renderer.setQuality(0);if(!__sn.UI.open3D(true))throw Error('reopen failed');window.__lightReadings=[];}''');await pg.wait_for_function('__lightReadings.length>=2',timeout=30000)
    report['switched']=await pg.evaluate('''() => ({readings:__lightReadings.slice(),quality:__sn.renderer.quality})''');assert report['switched']['quality']==0;assert all(abs(q['value']-.85*.37)<1e-5 for q in report['switched']['readings'])
    await pg.evaluate('''() => {Math.random=__originalRandom;__sn.renderer.update=__originalUpdate;__sn.renderer.strikeIn=.01;__sn.renderer.flash=0;window.__lightReadings=[];}''');await pg.wait_for_function('__lightReadings.some(x=>x.shared>.1)',timeout=30000)
    report['normalStorm']=await pg.evaluate('''() => ({readings:__lightReadings.slice(),flash:__sn.renderer.flash})''');assert all(abs(q['value']-.85*q['shared'])<1e-5 for q in report['normalStorm']['readings']);assert not report['errors'];await pg.screenshot(path=str(out/'storm.png'));await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
