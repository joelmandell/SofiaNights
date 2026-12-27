#!/usr/bin/env python3
"""Exercise the actual boot policy and citywide raw-report selector without live network calls."""
import asyncio
import functools
import http.server
import pathlib
import threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def run():
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    try:
        async with async_playwright() as pw:
            browser=await pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,locale='en-US')
            async def local_only(route):
                if route.request.url.startswith(url): await route.continue_()
                else: await route.abort()
            await ctx.route('**/*',local_only)
            page=await ctx.new_page()
            errors=[]
            page.on('pageerror',lambda error: errors.append(str(error)))
            await page.goto(url,wait_until='domcontentloaded')
            await page.wait_for_function('!!window.__sn',timeout=90000)
            await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
            await page.evaluate("""()=>{SofiaLive.stop();SofiaWeather.refresh=()=>{};document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();}""")
            assert await page.evaluate("SofiaLive.officialOnly()"),'fresh boot silently chose simulated transit'
            await page.wait_for_function("!Drivers.visibleBuses.some(a=>a.source!=='live'&&a.source!=='stale')&&!Trams.list().some(a=>a.source==='sim')",timeout=15000)
            await page.evaluate("""async()=>{const data=await CityMap.loadWorld();OuterTransit.prepare(data);const now=Date.now();
                const rows=[],lines=new Set();
                for(const route of data.routes){
                  const [type,num]=route,kind=type==='0'?'tram':type==='3'?'bus':type==='11'?'trolleybus':null;
                  const key=kind+':'+num;if(!kind||lines.has(key)||rows.filter(r=>r.kind===kind).length>=2)continue;
                  for(let i=2;i<route.length;i+=2){const x=48+route[i]/25,y=48+route[i+1]/25;
                    if(!OuterStreets.central(x,y)){lines.add(key);rows.push({id:'test:'+key,kind,num,lineKnown:true,routeId:key,tripId:key,
                      x,y,bearing:null,observedAt:now,stopped:false,source:'live'});break;}
                  }
                }
                if(rows.length!==6)throw Error('Missing six representative citywide line fixtures');
                SofiaLive.apply({rows,coverage:new Set(['tram','bus','trolleybus']),publicationKind:'positions',feedAt:now},now);
                __sn.UI.openTrams();}""")
            await page.locator('.city-open').last.click()
            status=page.locator('.city-live-status')
            await page.wait_for_function("document.querySelector('.city-live-status')?.dataset.reportedCount==='6'",timeout=30000)
            line=page.locator('.city-line')
            values=await line.locator('option').evaluate_all("(options)=>options.map(o=>o.value).filter(Boolean)")
            assert len(values)==6 and len(set(values))==6,values
            await line.select_option(values[-1])
            await page.wait_for_function("document.querySelector('.city-live-status')?.dataset.reportedCount==='1'")
            await line.select_option('')
            await page.wait_for_function("document.querySelector('.city-live-status')?.dataset.reportedCount==='6'")
            # Static map display is independent of 3D geometry/bearing admission.
            assert await page.evaluate("SofiaLive.reportedMapRows().length===6 && !OuterTransit.fleet.some(a=>a.source==='sim')")
            # Publication age and position age must remain distinct. The
            # citywide selected-line count includes an offscreen report.
            await page.evaluate("""()=>{const prior=SofiaLive.reportedMapRows()[0],stamp=Date.now()+10000;
              window.__officialRealClock=Date.now;Date.now=()=>stamp;
              const rows=[{...prior,id:'age-visible',x:88,y:48,observedAt:stamp-5000},
                          {...prior,id:'age-offscreen',x:1008,y:48,observedAt:stamp-65000}];
              SofiaLive.apply({rows,coverage:new Set([prior.kind]),publicationKind:'positions',feedAt:stamp-2000},stamp);}""")
            await page.wait_for_function("document.querySelector('.city-live-status')?.dataset.reportedCount==='2'")
            assert await status.get_attribute('data-visible-count')=='1'
            assert await status.get_attribute('data-feed-age-seconds')=='2'
            assert await status.get_attribute('data-newest-fix-seconds')=='5'
            assert await status.get_attribute('data-oldest-fix-seconds')=='65'
            await page.evaluate("Date.now=window.__officialRealClock;delete window.__officialRealClock")
            await page.evaluate("SofiaLive.chooseFleetPolicy('offline')")
            await page.wait_for_function("document.querySelector('.city-live-status')?.dataset.feedState==='unavailable'")
            assert await status.get_attribute('data-reported-count')=='0'
            assert await line.is_disabled()
            await page.reload(wait_until='domcontentloaded')
            await page.wait_for_function('!!window.__sn',timeout=90000)
            assert await page.evaluate("SofiaLive.fleetPolicy==='offline' && !SofiaLive.timer")
            assert not errors,errors
            print('Official citywide raw map, all-line choices, absent bearings and explicit offline preference passed')
            await browser.close()
    finally:
        server.shutdown()
        server.server_close()
if __name__=='__main__': asyncio.run(run())
