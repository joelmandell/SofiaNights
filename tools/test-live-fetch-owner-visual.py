import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/live-fetch-owner-visual';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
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
    report['race']=await pg.evaluate("""async()=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();const oldFetch=window.fetch,oldTimer=window.setTimeout,oldClear=window.clearTimeout;let requests=[],timers=new Map(),seq=100000;window.fetch=(url,opt)=>new Promise((resolve,reject)=>requests.push({resolve,reject,signal:opt.signal}));window.setTimeout=(fn,ms,...a)=>{if(ms===19000){let n=++seq;timers.set(n,fn);return n}return oldTimer(fn,ms,...a)};window.clearTimeout=id=>{if(timers.has(id))timers.delete(id);else oldClear(id)};try{SofiaLive.poll(true);const old=SofiaLive.pending,oldFn=timers.get(SofiaLive.timeout);oldFn();if(!requests[0].signal.aborted||SofiaLive.busy)throw Error('first timeout failed');SofiaLive.poll(true);const current=SofiaLive.pending,controller=SofiaLive.fetchController;requests[0].reject(Error('late abort'));await new Promise(r=>oldTimer(r,0));const retained=SofiaLive.fetchController===controller;oldFn();const staleTimerSafe=!requests[1].signal.aborted&&SofiaLive.pending===current;timers.get(SofiaLive.timeout)();const timeoutAborted=requests[1].signal.aborted&&!SofiaLive.busy&&!SofiaLive.pending;return {retained,staleTimerSafe,timeoutAborted,unique:old!==current};}finally{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();window.fetch=oldFetch;window.setTimeout=oldTimer;window.clearTimeout=oldClear}}""")
    assert all(report['race'].values()),report['race']
    report['limits']=await pg.evaluate("""async()=>{
      let cancelled=false;
      const body=new ReadableStream({
        start(c){c.enqueue(new Uint8Array(SofiaLive.MAX_BYTES));c.enqueue(new Uint8Array([0]));},
        cancel(){cancelled=true;}
      });
      const response=new Response(body,{headers:{'Content-Length':'10'}});
      let rejected=false;
      try{await SofiaLive.readFeed(response,SofiaLive.pending);}
      catch(e){rejected=e.message==='oversize feed';}
      return {rejected,cancelled,released:!body.locked};
    }""")
    assert all(report['limits'].values()),report['limits']
    report['visibility']=await pg.evaluate('''async()=>{
      const original=window.fetch,requests=[];
      let hidden=false;
      Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
      window.fetch=(url,opt)=>new Promise((resolve,reject)=>{
        requests.push(opt.signal);
        opt.signal.addEventListener('abort',()=>reject(Error('aborted')));
      });
      try{
        SofiaLive.start();
        const first=SofiaLive.pending;
        hidden=true;
        document.dispatchEvent(new Event('visibilitychange'));
        const cancelled=requests[0].aborted&&!SofiaLive.pending&&!SofiaLive.busy;
        hidden=false;
        document.dispatchEvent(new Event('visibilitychange'));
        await Promise.resolve();
        const resumed=requests.length===2&&!requests[1].aborted&&SofiaLive.pending!==first&&SofiaLive.busy;
        SofiaLive.pauseNative();
        SofiaLive.poll(true);
        const paused=requests[1].aborted&&requests.length===2;
        SofiaLive.resumeNative();
        return {cancelled,resumed,paused,restarted:requests.length===3&&SofiaLive.busy};
      }finally{
        delete document.hidden;
        SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();
        window.fetch=original;
      }
    }''')
    assert all(report['visibility'].values()),report['visibility']
    await pg.evaluate("""()=>{SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();}""");await pg.wait_for_timeout(500);await pg.screenshot(path=str(out/'game.png'));report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
