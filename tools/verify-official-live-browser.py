#!/usr/bin/env python3
"""Opt-in real public CGM browser diagnostic; no raw positions or IDs retained or printed."""
import asyncio,base64,functools,http.server,json,pathlib,threading,time,urllib.request
from playwright.async_api import async_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
FEED='https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
def fetch():
    with urllib.request.urlopen(urllib.request.Request(FEED,headers={'User-Agent':'SofiaNights verification (public GTFS)'}),timeout=20) as r:
        data=r.read(4194305)
    if not data or len(data)>4194304: raise RuntimeError('invalid official feed size')
    return base64.b64encode(data).decode()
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
            await page.evaluate("""async()=>{SofiaLive.stop();SofiaWeather.refresh=()=>{};document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();const w=await CityMap.loadWorld();OuterTransit.prepare(w);}""")
            await page.wait_for_function("SofiaLive.tripDirectionIndex?.valid(Date.now())===true",timeout=90000)
            assert await page.evaluate("SofiaLive.officialOnly()")
            snapshot_js="""(b64)=>{const now=Date.now(),raw=Uint8Array.from(atob(b64),x=>x.charCodeAt(0)),snapshot=SofiaLive.parse(raw,now);SofiaLive.apply(snapshot,now);
              const reports=SofiaLive.reportedMapRows(now),fleet=SofiaLive.reportedFleet(now),central=[...SofiaLive.tracks.values()];
              const sums={};for(const t of central){const key=t.row.bearingSource||'unresolved';sums[key]=(sums[key]||0)+1;}
              const lineCount=new Set(reports.map(r=>r.kind+':'+r.num)).size;
              return {at:now,feedAt:fleet?.feedAt,total:fleet?.total,inside:fleet?.inBoard,outside:fleet?.outsideBoard,modes:fleet?.city,raw:reports.length,lineCount,
                tracks:central.length,centralPending:central.filter(t=>t.pending).length,directions:sums,
                allCentral:central.every(t=>SofiaLive.insideBoard(t.rawFix??t.row)),
                staticNoEta:central.every(t=>t.row.bearingSource!=='static-trip-direction'||t.row.etaBearing==null),
                rawHeadings:reports.filter(r=>Number.isFinite(r.bearing)).length,
                exterior:SofiaLive.exteriorReports(now).length,sourceSha:SofiaLive.tripDirectionIndex.sourceSha256};}"""
            first=await page.evaluate(snapshot_js,await asyncio.to_thread(fetch))
            assert first['total']>0 and first['raw']==first['total'] and first['inside']+first['outside']==first['total'],first
            assert first['allCentral'] and first['staticNoEta'] and first['exterior']==first['outside'],first
            # This checks real actual public observations and actual loaded index; it cannot establish a physical census.
            await page.wait_for_timeout(1500)
            first['centralAdmission']=await page.evaluate("SofiaLive.admissionDiagnostics()")
            first['visibleCentral']=first['centralAdmission']['admitted']
            exterior_js="""async()=>{const network=OuterTransit.prepare(await CityMap.loadWorld());const r=new Set(SofiaLive.exteriorReports().map(x=>x.id)),a=OuterTransit.fleet,s={};for(const x of a)s[x.bearingSource||'unknown']=(s[x.bearingSource||'unknown']||0)+1;let recovered=0,unsafe=0;for(const x of a){const d=VehicleGeometry.size(x.kind),radius=Math.hypot(d.l,d.w);if(network.wallVehicleAt(x.x,x.y,x.ang,d)||network.waterVehicleAt(x.x,x.y,x.ang,d))unsafe++;else if(!x.estimatedPosition&&(network.wallAt(x.x,x.y,radius)||network.waterAt(x.x,x.y,radius)))recovered++;}return {recoveredExactRawFootprints:recovered,unsafeFootprints:unsafe,admitted:a.length,allReported:a.every(x=>x.source==='live'&&r.has(x.id)),directions:s,estimated:a.filter(x=>x.estimatedPosition).length,admission:OuterTransit.admissionDiagnostics()};}"""
            first['exteriorActors']=await page.evaluate(exterior_js)
            assert first['exteriorActors']['allReported'] and first['exteriorActors']['admitted']>0 and first['exteriorActors']['unsafeFootprints']==0,first
            def check_admission(sample):
                for diagnostic,reported,admitted in [
                    (sample['centralAdmission'],sample['inside'],sample['visibleCentral']),
                    (sample['exteriorActors']['admission'],sample['outside'],sample['exteriorActors']['admitted'])]:
                    assert diagnostic['reports']==reported and diagnostic['admitted']==admitted,diagnostic
                    assert diagnostic['admitted']+sum(diagnostic['reasons'].values())==reported,diagnostic
                    assert 0<=diagnostic['held']<=diagnostic['admitted'],diagnostic
            check_admission(first)
            print('LIVE_ADMISSION_FIRST '+json.dumps(first,sort_keys=True),flush=True)
            await page.evaluate("__sn.UI.openTrams()")
            await page.locator('.city-open').last.click()
            status=page.locator('.city-live-status')
            # A position may expire while the browser opens the modal. Compare
            # the visible map to the fresh ledger in the same browser sample,
            # not to a potentially stale count from the previous observation.
            map_check="""()=>{const rows=SofiaLive.reportedMapRows(),status=document.querySelector('.city-live-status'),options=[...document.querySelectorAll('.city-line option')].map(o=>o.value).filter(Boolean).sort(),expected=[...new Set(rows.map(r=>r.kind+':'+String(r.num)))].sort();return rows.length>0&&status?.dataset.reportedCount===String(rows.length)&&JSON.stringify(options)===JSON.stringify(expected)?{count:rows.length,lines:options.length,options}:null;}"""
            try:
                await page.wait_for_function(map_check,timeout=30000)
            except Exception:
                print('MAP_DIAGNOSTIC '+json.dumps(await page.evaluate("()=>({count:document.querySelector('.city-live-status')?.dataset.reportedCount??null,raw:SofiaLive.reportedMapRows().length,options:document.querySelectorAll('.city-line option').length})")),flush=True)
                print('PAGE_ERROR_COUNT '+str(len(errors)),flush=True)
                raise
            current_map=await page.evaluate(map_check)
            if current_map is None:
                current_map=await (await page.wait_for_function(map_check,timeout=30000)).json_value()
            options=current_map.pop('options')
            first['mapVerification']=current_map
            if options:
                choice=options[-1]
                await page.locator('.city-line').select_option(choice)
                await page.wait_for_function("Number(document.querySelector('.city-live-status')?.dataset.reportedCount)>0")
                await page.locator('.city-line').select_option('')
            print('LIVE_BROWSER_FIRST '+json.dumps(first,sort_keys=True),flush=True)
            await page.wait_for_timeout(21000)
            second=await page.evaluate(snapshot_js,await asyncio.to_thread(fetch))
            assert second['total']>0 and second['total']==second['raw'] and second['allCentral'] and second['staticNoEta'] and second['exterior']==second['outside'],second
            await page.wait_for_timeout(1500)
            second['centralAdmission']=await page.evaluate("SofiaLive.admissionDiagnostics()")
            second['visibleCentral']=second['centralAdmission']['admitted']
            second['exteriorActors']=await page.evaluate(exterior_js)
            assert second['exteriorActors']['allReported'] and second['exteriorActors']['admitted']>0 and second['exteriorActors']['unsafeFootprints']==0,second
            check_admission(second)
            print('LIVE_ADMISSION_SECOND '+json.dumps(second,sort_keys=True),flush=True)
            current_map=await (await page.wait_for_function(map_check,timeout=30000)).json_value()
            current_map.pop('options')
            second['mapVerification']=current_map
            assert not errors,errors[:5]
            print('LIVE_BROWSER_SECOND '+json.dumps(second,sort_keys=True),flush=True)
            await browser.close()
    finally:
        server.shutdown();server.server_close()
asyncio.run(run())
