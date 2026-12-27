#!/usr/bin/env python3
"""Force real WebGL context loss in overview and walking, then inspect 2D fallback."""
import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'dist'/'visual'/'context-loss'
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
async def main():
 OUT.mkdir(parents=True,exist_ok=True)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/';report={}
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    for mode in ('overview','walking'):
     errors=[];ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
     async def offline(route):
      if route.request.url.startswith(url):await route.continue_()
      else:await route.abort()
     await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:errors.append(str(e)))
     await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
     await pg.goto(url,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
     await pg.evaluate('''mode=>{SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();if(mode==='walking'){__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('walking unavailable');}const ui=__sn.UI,old=ui.close3D;window.__closeCount=0;ui.close3D=function(...a){__closeCount++;return old.apply(this,a)};window.__snapshot=()=>JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,buildings:__sn.game.buildings.map(b=>[b.id,b.type,b.x,b.y])});window.__before=__snapshot();const c=document.querySelector('#gl3d'),gl=c.getContext('webgl');window.__contextEvents=[];c.addEventListener('webglcontextlost',e=>__contextEvents.push({type:e.type,prevented:e.defaultPrevented}));c.addEventListener('webglcontextrestored',e=>__contextEvents.push({type:e.type}));window.__ext=gl.getExtension('WEBGL_lose_context');if(!__ext)throw Error('WEBGL_lose_context unavailable');}''',mode)
     await pg.screenshot(path=str(OUT/(mode+'-before.png')));await pg.evaluate('__ext.loseContext()');await pg.wait_for_function("__contextEvents.some(e=>e.type==='webglcontextlost')&&!Sofia3D.running",timeout=20000);await pg.wait_for_timeout(500)
     result=await pg.evaluate('''() => ({events:__contextEvents,lost:document.querySelector('#gl3d').getContext('webgl').isContextLost(),webglHidden:document.querySelector('#gl3d').hidden,boardHidden:document.querySelector('#game').hidden,running:Sofia3D.running,firstPerson:Sofia3D.firstPerson,view3d:__sn.game.view3d,closes:__closeCount,worldUnchanged:__before===__snapshot()})''')
     assert result['lost'] and result['webglHidden'] and not result['boardHidden'] and not result['running'] and not result['firstPerson'] and not result['view3d'] and result['closes']==1 and result['worldUnchanged'],result
     await pg.screenshot(path=str(OUT/(mode+'-fallback.png')))
     result['reopen']=await pg.evaluate('__sn.UI.open3D(true)');assert result['reopen'] is False
     await pg.wait_for_timeout(300);assert await pg.evaluate('!Sofia3D.running && document.querySelector("#gl3d").hidden')
     assert not errors,errors;result['errors']=errors;report[mode]=result;await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(OUT/'report.json').write_text(json.dumps(report,indent=2))
 print('Forced WebGL loss fallback:',json.dumps(report,indent=2))
asyncio.run(main())
