#!/usr/bin/env python3
import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/visual/weather-audio';out.mkdir(parents=True,exist_ok=True);report={'errors':[],'states':{}}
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
    await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate('''() => {SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};Music.start=()=>{};Music.setWeather=()=>{};document.addEventListener('pointerdown',()=>{SFX.init();SFX.setEnabled(true);SFX.ctx?.resume();window.__gestureDone=true},{once:true});}''');await pg.mouse.click(220,560);await pg.wait_for_function("__gestureDone && SFX.ctx && SFX.ctx.state==='running'",timeout=10000)
    await pg.evaluate('''() => {if(Sofia3D.running)__sn.UI.close3D();document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.game.liveWeather=null;__sn.game.weather='storm';for(let i=0;i<60;i++)__sn.game.advanceEnvironment(.1);__sn.renderer.peds=[];window.__actualUpdate=__sn.renderer.update;__sn.renderer.update=()=>{};window.__calls=0;window.__origRandom=Math.random;Math.random=()=>{__calls++;return .5};window.__noise=[];const original=SFX.noise;SFX.noise=function(...args){const before=__calls,result=original.apply(this,args);__noise.push({delta:__calls-before,providedRng:typeof args[2]==='function',state:SFX.ctx.state,sampleRate:SFX.ctx.sampleRate});return result};window.__state=()=>({turn:__sn.game.turn,res:__sn.game.res});window.__before=JSON.stringify(__state());window.__trigger=()=>{__sn.renderer.strikeIn=.001;__actualUpdate.call(__sn.renderer,.05);};}''')
    for mode in ('2d','3d','2d-again'):
     if mode=='3d':await pg.evaluate("if(!__sn.UI.open3D(true))throw Error('WebGL unavailable')")
     if mode=='2d-again':await pg.evaluate('__sn.UI.close3D()')
     await pg.evaluate('__calls=0;__trigger()');row=await pg.evaluate('''() => ({calls:__calls,noise:__noise.at(-1),flash:__sn.renderer.flash,storm:__sn.game.weather,view3d:__sn.game.view3d,worldUnchanged:__before===JSON.stringify(__state())})''');report['states'][mode]=row
     assert row['noise']['state']=='running' and row['noise']['providedRng'] and row['noise']['delta']==0 and row['calls']==0 and row['flash']>0 and row['worldUnchanged'],row
    await pg.screenshot(path=str(out/'2d.png'));assert not report['errors'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print('Real audio/view-switch weather RNG:',json.dumps(report,indent=2))
asyncio.run(main())
