import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path(__file__).resolve().parents[1];out=root/'dist/visual/storm-sky';out.mkdir(parents=True,exist_ok=True);report={'errors':[],'states':{}}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    await ctx.add_init_script('''(()=>{const P=WebGLRenderingContext.prototype,draw=P.drawArrays;
      P.drawArrays=function(...args){draw.apply(this,args);if(!window.__skyProbePending)return;
        const program=this.getParameter(this.CURRENT_PROGRAM),loc=program&&this.getUniformLocation(program,'uStars');if(!loc)return;
        window.__skyProbePending=false;const old=this.getUniform(program,loc),w=this.drawingBufferWidth,h=this.drawingBufferHeight;
        const before=new Uint8Array(w*h*4),after=new Uint8Array(w*h*4);this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,before);
        this.uniform1f(loc,0);draw.apply(this,args);this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,after);
        let sum=0;for(let i=0;i<before.length;i++)sum+=Math.abs(before[i]-after[i]);
        this.uniform1f(loc,old);draw.apply(this,args);window.__skyProbeResult={kind:__sn.game.weather,stars:old,sum,error:this.getError()};};})()''')
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline)
    canvas_ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    await canvas_ctx.route('**/*',offline);canvas_pg=await canvas_ctx.new_page();canvas_pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await canvas_pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await canvas_pg.goto(base,wait_until='domcontentloaded');await canvas_pg.wait_for_function('!!window.__sn',timeout=60000);await canvas_pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await canvas_pg.click('button:has-text("Let\'s build")')
    await canvas_pg.evaluate("()=>{__sn.UI.cancelBuild();__sn.UI.closeSheet();}")
    await canvas_pg.evaluate('''()=>{SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};window.__canvasStars=[];
      const proto=CanvasRenderingContext2D.prototype,fill=proto.fill;
      proto.fill=function(...args){if(this.canvas.id==='game'&&this.fillStyle==='#fff6df')window.__canvasStars.push(this.globalAlpha);return fill.apply(this,args);};
      const r=__sn.renderer;r.nf=1;r.stars=[{x:.5,y:.35,s:4,p:0}];__sn.game.dayTime=()=>.05;}''')
    for kind in ('clear','rain','storm','snow'):
     await canvas_pg.evaluate('''kind=>{window.__canvasStars=[];__sn.game.weather=kind;for(let i=0;i<80;i++)__sn.game.advanceEnvironment(.1);__sn.renderer.draw();}''',kind)
     values=await canvas_pg.evaluate('''()=>window.__canvasStars.slice()''')
     report.setdefault('canvasStates',{})[kind]={'starAlphas':values}
     assert values and ((max(values)>0) if kind in ('clear','snow') else (max(values)<.05)),(kind,values)
     if kind in ('clear','storm'):
      await canvas_pg.evaluate('__sn.renderer.drawSky()')
      await canvas_pg.locator('#game').screenshot(path=str(out/('canvas-sky-'+kind+'.png')))
      await canvas_pg.evaluate('__sn.renderer.draw()')
      await canvas_pg.screenshot(path=str(out/('canvas-'+kind+'.png')))
    await canvas_ctx.close()
    pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate("""()=>{SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('walking unavailable');window.__before=JSON.stringify({turn:__sn.game.turn,res:__sn.game.res});}""")
    for post in (True,False):
     for kind,night in [('clear',1),('rain',1),('storm',1),('snow',1),('clear',0)]:
      name=f'{kind}-{night}-'+('graded' if post else 'direct')
      await pg.evaluate('''([kind,night,post])=>{__sn.game.weather=kind;for(let i=0;i<80;i++)__sn.game.advanceEnvironment(.1);__sn.game.dayTime=()=>night?.05:.45;__sn.game.nightFactor=()=>night;Sofia3D.post=post;window.__skyProbeResult=null;window.__skyProbePending=true;}''',[kind,night,post]);await pg.wait_for_function('window.__skyProbeResult!==null',timeout=30000)
      v=await pg.evaluate('''()=>({...window.__skyProbeResult,post:Sofia3D.post,fault:Sofia3D.diag.fault})''');report['states'][name]=v
      assert v['kind']==kind and v['error']==0 and v['post']==post and not v['fault'],(name,v)
      if kind in ('rain','storm'):assert v['stars']<.05,(name,v)
      elif not night:assert v['sum']==0,(name,v)
      else:assert v['stars']>.95 and v['sum']>0,(name,v)
      if kind in ('clear','storm') and night:await pg.screenshot(path=str(out/(name+'.png')))
    assert await pg.evaluate("__before===JSON.stringify({turn:__sn.game.turn,res:__sn.game.res})");assert not report['errors'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'test-report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
