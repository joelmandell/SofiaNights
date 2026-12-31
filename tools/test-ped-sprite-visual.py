#!/usr/bin/env python3
"""Verify actual sprite texture identity across seasons and view changes."""
import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path(__file__).resolve().parents[1];out=root/'dist/visual/ped-sprite-rng';out.mkdir(parents=True,exist_ok=True);report={'cases':{},'errors':[]}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    await ctx.add_init_script('''(()=>{const P=WebGLRenderingContext.prototype,tex=P.texImage2D,draw=P.drawArrays,ids=new WeakMap();let next=0;P.texImage2D=function(...a){const src=a.at(-1),t=this.getParameter(this.TEXTURE_BINDING_2D);if(t&&src&&src.width===1024&&src.height===2048&&!ids.has(t))ids.set(t,++next);return tex.apply(this,a)};P.drawArrays=function(...a){if(window.__capturePed){const t=this.getParameter(this.TEXTURE_BINDING_2D),id=t&&ids.get(t);if(id)window.__pedTextures.push(id);}return draw.apply(this,a)};})()''')
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate('''() => {SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();Sofia3D.cam.dist=50;__sn.renderer.update=()=>{};window.__ped=__sn.renderer.peds[0];__sn.renderer.peds=[__ped];__ped.state='walk';__ped.gone=false;__ped.boarding=false;}''')
    await pg.wait_for_function('Sofia3D.diag?.crowd?.sheets===6 && Sofia3D.diag?.crowd?.sprites===1',timeout=60000)
    for name in ('assigned','seeded','missing','nan','infinity','negative-infinity'):
     await pg.evaluate('''name=>{delete __ped.spr;delete __ped.seed;if(name==='assigned'){__ped.spr=3;__ped.seed=.8;}else if(name==='seeded')__ped.seed=.61;else if(name==='nan')__ped.seed=NaN;else if(name==='infinity')__ped.seed=Infinity;else if(name==='negative-infinity')__ped.seed=-Infinity;__ped.ph=0;}''',name);case={};report['cases'][name]=case
     for season in ('clear','snow'):
      await pg.evaluate('''s=>{__sn.game.liveWeather=null;__sn.game.weather=s;__sn.renderer.setQuality(2);window.__capturePed=true;window.__pedTextures=[];window.__calls=0;Math.random=()=>{__calls++;return .23;};}''',season)
      await pg.wait_for_function('__pedTextures.length>1',timeout=30000);first=await pg.evaluate('__pedTextures.at(-1)')
      await pg.evaluate('''()=>{window.__capturePed=false;__sn.UI.close3D();__sn.renderer.setQuality(0);if(!__sn.UI.open3D(true))throw Error('reopen');Sofia3D.cam.dist=50;__ped.ph=3;window.__calls=0;window.__pedTextures=[];window.__capturePed=true;}''')
      await pg.wait_for_function('__pedTextures.length>1',timeout=30000);state=await pg.evaluate('''() => ({texture:__pedTextures.at(-1),calls:__calls,spr:__ped.spr??null,seed:Number.isFinite(__ped.seed)?__ped.seed:null,sprites:Sofia3D.diag.crowd.sprites})''');state['firstTexture']=first;case[season]=state
      assert state['texture']==first and state['calls']==0 and state['sprites']==1,state
      assert state['spr']==(3 if name=='assigned' else None),state
      await pg.evaluate('window.__capturePed=false')
    assert not report['errors'];await pg.screenshot(path=str(out/'overview.png'));await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print('Sprite texture identity and render RNG checks passed:',json.dumps(report,indent=2))
asyncio.run(main())
