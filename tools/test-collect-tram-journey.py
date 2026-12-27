#!/usr/bin/env python3
"""Actual Chromium integration of the QA-only capture hook with real game modules.
The live row is synthetic; no provider request or independent arrival claimed.
"""
import argparse
import asyncio
import importlib.util
import pathlib
import tempfile
import threading
import http.server
from playwright.async_api import async_playwright

root = pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("collector",root/"tools"/"collect-tram-eta.py")
collector=importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)
fixture="(stamp)=>{\n if(SofiaLive.journey({}).qaScheduleRelationship!==0||SofiaLive.journey({4:[1]}).qaScheduleRelationship!==1)throw Error('Missing scheduled identity guard');\n SofiaLive.fleetPolicy='hybrid'; Date.now=()=>stamp;Trams.fit(0,GRID);let verified=null;\n for(const station of TRAM_STOPS){\n  if(verified)break;\n  for(const route of Trams.routes.filter(r=>station.nums.includes(r.num))){\n   if(verified)break;\n   for(const p of route.paths){\n    if(verified)break;\n    const target=p.stops.find(s=>s.n===station.n&&Math.hypot(s.x-station.x,s.y-station.y)<.06);\n    if(!target)continue;\n    for(const dir of [1,-1]){\n     const ordered=[...p.stops].sort((a,b)=>(a.s-b.s)*dir);const i=ordered.indexOf(target);\n     if(i<=0||i>=ordered.length-1)continue;\n     const s=(target.markerS??target.s)-dir*2;if(s<0||s>p.len)continue;\n     const pose=Trams.__pointAt(p,s,dir);\n     const bearing=(Math.atan2(pose.dx*dir,-pose.dy*dir)*180/Math.PI+360)%360;\n     SofiaLive.frameRows=[{kind:'tram',source:'live',lineKnown:true,id:'synthetic-fixture-vehicle',num:route.num,routeId:route.id,\n       tripId:'SYNT',qaScheduleRelationship:0,x:pose.x,y:pose.y,dx:pose.dx*dir,dy:pose.dy*dir,etaBearing:bearing,bearing,speed:5,etaSpeed:5,\n       observedAt:stamp-1000,validUntil:stamp+89000,stopped:false,matchUncertainty:0}];\n     const geo=tileToGeo(station.x,station.y),midnight=stamp-11*3600000;\n     const stops=[ordered[i-1],target,ordered[i+1]].map((q,j)=>({platformId:['PRE','P','NEXT'][j],stopSequence:[2,7,9][j],name:q.n,...tileToGeo(q.x,q.y),\n         arrivalOffsetMs:(10+j)*3600000,departureOffsetMs:(10+j)*3600000}));\n     const map={schemaVersion:2,staticSource:{sha256:'a'.repeat(64)},captureDate:'20261227',captureStartMs:midnight,captureEndMs:midnight+86400000,\n       earlyToleranceMs:1800000,lateToleranceMs:7200000,platform:{id:'P',name:station.n,...geo},\n       trips:[{routeId:route.id,tripId:'SYNT',directionId:null,stops,targetIndex:1,\n         windows:[{serviceDate:'20261227',firstMs:midnight+10*3600000,lastMs:midnight+12*3600000}]}]};\n     const result=SofiaJourneyCapture.capture(map,geoToTile,Trams.nextAt,()=>stamp);\n     const captured=result.predictions.find(x=>x.status==='estimated');\n     if(!captured)continue;\n     const ui=Trams.nextAt(station.x,station.y,.08).eta.find(x=>x.live&&Number.isFinite(x.seconds));\n     if(!ui)continue;\n     verified={result,captured,displaySeconds:ui.seconds};break;\n    }\n   }\n  }\n }\n if(!verified)throw Error('No exact ordered synthetic game ETA could be captured');\n return verified;\n}"

async def test(executable):
    import subprocess
    helper=root/"tools"/"capture-tram-eta.js"
    journey=root/"tools"/"capture-tram-journey.js"
    original=root/"game"/"js"/"trams.js"
    live_source=subprocess.run(["node",str(journey),"--instrument-live",str(root/"game"/"js"/"live.js")],check=True,stdout=subprocess.PIPE).stdout
    source=subprocess.run(["node",str(helper),"--instrument",str(original)],check=True,stdout=subprocess.PIPE).stdout
    # Test-only pose selection; the production ETA calculation is unchanged.
    marker=b"    routes,"
    assert source.count(marker)==1
    source=source.replace(marker,b"    __pointAt:pointAt, routes,")
    names=['util','data','geo','tramroutes','transit-calendar-data','transit-routes-data','roads','streets','trams','live']
    with tempfile.TemporaryDirectory() as tmp:
        temp=pathlib.Path(tmp)
        (temp/"game").mkdir()
        (temp/"game"/"js").symlink_to(root/"game"/"js", target_is_directory=True)
        (temp/"game"/"index.html").write_text("<!doctype html><meta charset=utf-8>"+''.join(f'<script src="/js/{name}.js"></script>' for name in names),encoding="utf-8")
        collector.ROOT=temp
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),collector.handler_factory(source,live_source))
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        base=f"http://127.0.0.1:{server.server_port}"
        try:
            async with async_playwright() as pw:
                args={"executable_path":str(executable)} if executable else {}
                browser=await pw.chromium.launch(**args)
                try:
                    context=await browser.new_context(service_workers="block")
                    await context.add_init_script(path=str(helper))
                    await context.add_init_script(path=str(journey))
                    async def local_only(route):
                        if route.request.url.startswith(base+"/"):await route.continue_()
                        else:await route.abort()
                    await context.route("**/*",local_only)
                    page=await context.new_page()
                    errors=[];page.on("pageerror",lambda e: errors.append(type(e).__name__))
                    await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
                    await page.goto(base+"/",wait_until="load")
                    result=await page.evaluate(fixture,1798362000000)
                    assert result["captured"]["seconds"]==result["displaySeconds"]
                    assert result["captured"]["stopSequence"]==7
                    assert result["captured"]["directionId"] is None
                    assert "synthetic-fixture-vehicle" not in repr(result["result"])
                    assert not errors
                    print("Actual Chromium operational journey capture matches game ETA without invented direction")
                finally:
                    await browser.close()
        finally:
            server.shutdown();server.server_close();worker.join(timeout=3)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium-executable",type=pathlib.Path)
    args=parser.parse_args()
    asyncio.run(test(args.chromium_executable))
