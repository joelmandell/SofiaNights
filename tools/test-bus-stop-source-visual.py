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
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate("""()=>{SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();}""")
    await pg.wait_for_function("Drivers.visibleBuses.some(b=>!b.source&&b.wait>0&&Drivers.busOpacity(b)>0)",timeout=60000)
    report['stop']=await pg.evaluate("""()=>{let b=Drivers.visibleBuses.find(q=>!q.source&&q.wait>0&&Drivers.busOpacity(q)>0);if(!b)throw Error('naturally dwelling bus vanished');const actual=Drivers.buses.find(q=>q.id===b.id),now=Date.now();if(!actual||actual.wait<=0)throw Error('dwell not live');let row={id:'bus:fixture',kind:b.kind||'bus',num:b.num,routeId:(b.kind==='trolleybus'?'TB':'A')+b.num,lineKnown:true,x:10,y:10,bearing:0,observedAt:now,speed:5,stopped:false,source:'live'},ok=false;for(let y=5;y<92&&!ok;y+=3)for(let x=5;x<92&&!ok;x+=3){row.x=x;row.y=y;ok=SofiaLive.canPresent(row,null)}if(!ok)throw Error('no clear feed pose');SofiaLive.HANDOFF_MS=0;SofiaLive.apply({rows:[row],coverage:new Set([row.kind]),feedAt:now},now);const shown=Drivers.visibleBuses,matched=shown.filter(q=>q.kind===row.kind&&String(q.num)===String(row.num));if(!matched.some(q=>q.source==='live')||matched.some(q=>!q.source))throw Error('live service not substituted');const expected=shown.filter(q=>q.source!=='live'&&q.source!=='stale'&&q.wait>0&&Drivers.busOpacity(q)>0).length,actualCount=Drivers.diagnostics().busDwell;if(expected!==actualCount)throw Error('incorrect dwell count');return {route:b.num,kind:row.kind,hiddenStillDwelling:actual.wait>0,expected,actual:actualCount,fixture:{x:row.x,y:row.y}};}""")
    for lang in ['en','bg']:
     report[lang]=await pg.evaluate("""(lang)=>{LANG=lang;__sn.UI.openDiag();let want=lang==='bg'?'Симулирани автобуси на спирка':'Simulated buses dwelling at stops';let label=[...document.querySelectorAll('.modal b')].find(x=>x.textContent===want);if(!label)throw Error('source label absent');label.scrollIntoView({block:'center'});return {label:label.textContent,value:label.nextElementSibling?.textContent};}""",lang)
     await pg.wait_for_timeout(300);await pg.screenshot(path=str(out/('diag-'+lang+'.png')));await pg.evaluate("()=>{document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;}")
    report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
