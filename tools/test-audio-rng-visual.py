import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/visual/audio-rng';out.mkdir(parents=True,exist_ok=True);report={'variants':{}}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    for variant in ('production',):
     errors=[];ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
     async def offline(route):
      if route.request.url.startswith(base):await route.continue_()
      else:await route.abort()
     await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:errors.append(str(e)))
     await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
     await pg.goto(base+'game/',wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
     await pg.evaluate('''() => {SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};Music.start=()=>{};Music.setWeather=()=>{};document.addEventListener('pointerdown',()=>{SFX.init();SFX.ctx?.resume();window.__gestureDone=true},{once:true});}''');await pg.mouse.click(220,560);await pg.wait_for_function("__gestureDone && SFX.ctx && SFX.ctx.state==='running'",timeout=10000)
     result=await pg.evaluate('''() => {__sn.renderer.update=()=>{};let calls=0;Math.random=()=>{calls++;return .5};const take=f=>{const before=calls;const v=f();return {calls:calls-before,value:v};};const world=JSON.stringify({turn:__sn.game.turn,res:__sn.game.res});SFX.enabled=false;const off=take(()=>SFX.build());SFX.enabled=true;const on=take(()=>SFX.build());const bed=take(()=>Music.weatherBeds());const pick=take(()=>Music.pick().id);Music.started=true;const el=()=>({duration:180,readyState:1,currentTime:0,volume:0,play:()=>Promise.resolve(),pause(){},addEventListener(){}});Music.slots=[{el:el(),gain:0},{el:el(),gain:0}];const play=take(()=>{Music.playNext(0);return {id:Music.playing.id,offset:Music.slots[Music.active].el.currentTime};});Music.started=false;return {off,on,bed,pick,play,state:SFX.ctx.state,sampleRate:SFX.ctx.sampleRate,worldUnchanged:world===JSON.stringify({turn:__sn.game.turn,res:__sn.game.res})};}''');result['errors']=errors;report['variants'][variant]=result
     assert result['state']=='running' and result['worldUnchanged'] and not errors,result
     assert result['off']['calls']==0
     assert all(result[k]['calls']==0 for k in ('on','bed','pick','play')) and result['play']['value']['offset']>0,result
     await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'browser-report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
