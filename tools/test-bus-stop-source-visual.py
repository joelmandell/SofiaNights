import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/bus-stop-source-visual';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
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
    await pg.evaluate("""()=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();}""")
    # Substitute one real dwelling departure at its measured pose. Other
    # vehicles sharing the public line are independent departures.
    await pg.evaluate("""()=>{
      window.dwellCandidate=()=>{
        for(const b of Drivers.visibleBuses){
          if(b.source||b.wait<=0||Drivers.busOpacity(b)<=0)continue;
          const p=Drivers.placeBus(b);
          const row={id:'bus:fixture',kind:b.kind,num:b.num,
            routeId:(b.kind==='trolleybus'?'TB':'A')+b.num,lineKnown:true,
            x:p.x,y:p.y,underground:!!p.underground,bearing:(p.ang*180/Math.PI+450)%360,
            observedAt:Date.now(),speed:0,stopped:true,source:'live'};
          if(Drivers.busReplacement(row)===b.id&&SofiaLive.canPresent(row,null))return {b,row};
        }
      };
    }""")
    report['stop']=await (await pg.wait_for_function("""()=>{
      const candidate=dwellCandidate();
      if(!candidate)return false;
      const {b,row}=candidate,now=row.observedAt;
      const actual=Drivers.buses.find(q=>q.id===b.id);
      if(!actual||actual.wait<=0)throw Error('dwell not live');
      const peers=Drivers.visibleBuses.filter(q=>q.id!==b.id&&q.kind===b.kind&&q.num===b.num);
      SofiaLive.HANDOFF_MS=0;
      SofiaLive.apply({rows:[row],coverage:new Set([row.kind]),feedAt:now},now);
      const shown=Drivers.visibleBuses;
      if(!shown.some(q=>q.source==='live'&&q.id===row.id&&q.replacementId===b.id)||
         shown.some(q=>q.id===b.id))throw Error('live service not substituted');
      if(!peers.every(peer=>shown.some(q=>q.id===peer.id)))throw Error('unrelated departure removed');
      const expected=shown.filter(q=>q.source!=='live'&&q.source!=='stale'&&q.wait>0&&Drivers.busOpacity(q)>0).length;
      const actualCount=Drivers.diagnostics().busDwell;
      if(expected!==actualCount)throw Error('incorrect dwell count');
      return {route:b.num,kind:row.kind,hiddenStillDwelling:actual.wait>0,expected,actual:actualCount,
        peers:peers.length,fixture:{x:row.x,y:row.y}};
    }""",timeout=60000)).json_value()
    for lang in ['en','bg']:
     report[lang]=await pg.evaluate("""(lang)=>{LANG=lang;__sn.UI.openDiag();let want=lang==='bg'?'Симулирани автобуси на спирка':'Simulated buses dwelling at stops';let label=[...document.querySelectorAll('.modal b')].find(x=>x.textContent===want);if(!label)throw Error('source label absent');label.scrollIntoView({block:'center'});return {label:label.textContent,value:label.nextElementSibling?.textContent};}""",lang)
     report[lang]['timing']=await pg.evaluate("""()=>{
       const labels=Array.from(document.querySelectorAll('.modal b'));
       const value=name=>labels.find(el=>el.textContent===name)?.nextElementSibling?.textContent;
       const timing=value(T('diag_traffic_step'));
       if(!timing||timing==='—')throw Error('missing road timing');
       for(const kind of ['tram','bus','trolleybus']){
         const row=value(T('diag_eta',{mode:T('transit_'+kind)}));
         if(!row||row==='—'||row.split(' / ').length!==3)throw Error('missing nearby estimates '+kind);
       }
       labels.find(el=>el.textContent===T('diag_traffic_step')).scrollIntoView({block:'center'});
       return timing;
     }""")
     await pg.screenshot(path=str(out/('timing-'+lang+'.png')))
     await pg.evaluate("""()=>{const want=LANG==='bg'?'Симулирани автобуси на спирка':'Simulated buses dwelling at stops';
       Array.from(document.querySelectorAll('.modal b')).find(el=>el.textContent===want).scrollIntoView({block:'center'});}""")
     await pg.wait_for_timeout(300);await pg.screenshot(path=str(out/('diag-'+lang+'.png')));await pg.evaluate("()=>{document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;}")
    report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
