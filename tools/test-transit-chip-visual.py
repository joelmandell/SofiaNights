import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/transit-chip-visual';out.mkdir(parents=True,exist_ok=True);report={'errors':[]}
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
    await pg.evaluate("""()=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.UI.refreshLiveTrams();}""")
    async def capture(label):
     report[label]=await pg.evaluate("""()=>{__sn.UI.refreshLiveTrams();let chip=document.querySelector('#tram-chip'),status=SofiaLive.status(),total=Trams.list().length+Drivers.visibleBuses.length,shown=Number(chip.querySelector('.wx-temp').textContent);return {shown,total,source:status.source,observed:status.count,text:chip.innerText,aria:chip.getAttribute('aria-label')};}""")
     assert report[label]['shown']==report[label]['total'],report[label]
     expected={'fallback':'sim','restored':'mixed','cancelled':'sim'}.get(label,label)
     assert report[label]['source']==expected,report[label]
     await pg.screenshot(path=str(out/(label+'.png')),timeout=120000)
     # A departure can finish while SwiftShader captures the frame.
     # Require the same source and exact text for the current fleet size.
     after=await pg.evaluate("""()=>{const chip=document.querySelector('#tram-chip');
       return {text:chip.innerText,total:Trams.list().length+Drivers.visibleBuses.length,source:SofiaLive.status().source};}""")
     assert after['source']==expected,(report[label],after)
     assert after['text']==report[label]['text'].replace(str(report[label]['shown']),str(after['total']),1),(report[label],after)
     report[label]['after']=after
    await capture('sim')
    await pg.evaluate("()=>{window.linePeers=Trams.list().filter(t=>String(t.num)==='1').map(t=>t.id)}")
    report['fixture']=await pg.evaluate("""()=>{const now=Date.now();let row={id:'tram:fixture',kind:'tram',num:'1',routeId:'TM1',lineKnown:true,x:10,y:10,bearing:0,observedAt:now,speed:5,stopped:false,source:'live'};let ok=false;for(let y=5;y<92&&!ok;y+=3)for(let x=5;x<92&&!ok;x+=3){row.x=x;row.y=y;ok=!Trams.tramReplacement(row)&&SofiaLive.canPresent(row,null)}if(!ok)throw Error('no clear live fixture');SofiaLive.apply({rows:[row],coverage:new Set(['tram']),feedAt:now},now);return {x:row.x,y:row.y};}""")
    await pg.wait_for_function("SofiaLive.status().source==='mixed'",timeout=15000);await capture('mixed')
    assert await pg.evaluate("linePeers.length>1&&linePeers.every(id=>Trams.list().some(t=>t.id===id))"),'unpaired report erased departures'
    # Hold the observation clock through the short stale state. Software
    # WebGL capture can take longer than the entire 650 ms handoff.
    await pg.evaluate("""()=>{const now=Date.now();window.restoreClock=Date.now;Date.now=()=>now;
      SofiaLive.at=now-SofiaLive.MAX_AGE-1;SofiaLive.feedAt=SofiaLive.at;}""")
    await pg.wait_for_function("SofiaLive.status().source==='stale'",timeout=10000);await capture('stale')
    await pg.evaluate("()=>{Date.now=window.restoreClock;delete window.restoreClock}")
    await pg.wait_for_function("SofiaLive.status().source==='sim'",timeout=10000);await capture('fallback')
    # Exercise cancellation through the simulation boundary and actual
    # tram consumer. Keep the vehicle fixture local to the offline page.
    await pg.evaluate("""()=>{const now=Date.now(),row={...SofiaLive.tracks.get('tram:fixture').row,
      tripId:'night',directionId:0,observedAt:now};
      SofiaLive.stage({rows:[row],coverage:new Set(['tram']),feedAt:now},now)}""")
    await pg.wait_for_function("SofiaLive.status().source==='mixed'",timeout=15000);await capture('restored')
    await pg.evaluate("""()=>{const now=Date.now();
      SofiaLive.stage({rows:[],coverage:new Set(),feedAt:now,
        cancellations:new Map([['night',[{tripId:'night',directionId:0,at:now}]]])},now)}""")
    await pg.wait_for_function("!SofiaLive.tracks.has('tram:fixture')&&SofiaLive.status().source==='sim'",timeout=10000)
    await capture('cancelled')
    assert report['cancelled']['observed']==0
    assert await pg.evaluate("Trams.list().some(t=>t.source==='sim'&&String(t.num)==='1')")
    report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
