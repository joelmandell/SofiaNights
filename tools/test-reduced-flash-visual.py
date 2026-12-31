#!/usr/bin/env python3
"""Observe real WebGL sky flash uniform with the existing motion preference."""
import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path(__file__).resolve().parents[1];out=root/'dist/visual/reduced-flash';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    await ctx.add_init_script('''(() => {const P=WebGLRenderingContext.prototype,oldLoc=P.getUniformLocation,old1=P.uniform1f,names=new WeakMap();P.getUniformLocation=function(p,n){const v=oldLoc.call(this,p,n);if(v)names.set(v,n);return v;};P.uniform1f=function(l,v){if(names.get(l)==='uFlash'&&window.__sn){const a=window.__lightReadings||(window.__lightReadings=[]);a.push({value:v,shared:window.__sn.renderer.flash});if(a.length>50)a.shift();}return old1.call(this,l,v);};})()''')
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate('''() => {SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.game.weather='storm';__sn.renderer.update=()=>{};__sn.renderer.flash=.8;window.__before=JSON.stringify({turn:__sn.game.turn,res:__sn.game.res});SofiaWalk.setReducedMotion(false);window.__lightReadings=[];}''')
    await pg.wait_for_function('__lightReadings.length>=2',timeout=30000);report['normal']=await pg.evaluate('__lightReadings.slice()');assert all(abs(x['value']-.68)<1e-5 for x in report['normal'])
    await pg.evaluate('SofiaWalk.setReducedMotion(true);window.__lightReadings=[]');await pg.wait_for_function('__lightReadings.length>=2',timeout=30000);report['reduced']=await pg.evaluate('__lightReadings.slice()');assert all(x['value']==0 and x['shared']==.8 for x in report['reduced'])
    await pg.evaluate('''() => {__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('walking unavailable');window.__lightReadings=[];}''');await pg.wait_for_function('__lightReadings.length>=2',timeout=30000);report['walking']=await pg.evaluate('__lightReadings.slice()');assert all(x['value']==0 and x['shared']==.8 for x in report['walking']);assert await pg.evaluate("__before===JSON.stringify({turn:__sn.game.turn,res:__sn.game.res})");await pg.screenshot(path=str(out/'walking-reduced.png'));assert not report['errors'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print('Reduced-flash WebGL uniform checks passed:',json.dumps(report))
asyncio.run(main())
