"""Measure retained browser memory with an isolated city and synthetic observations."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/traffic-profile/lifecycle.json'
OUT.parent.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                       '--enable-unsafe-swiftshader', '--enable-precise-memory-info'])
    page = browser.new_page(viewport={'width': 640, 'height': 460})
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda r: r.abort())
    page.add_init_script("""let trafficSeed=0x5f3759df;
        Math.random=()=>(trafficSeed=(Math.imul(trafficSeed,1664525)+1013904223)>>>0)/4294967296;""")
    page.goto((ROOT / 'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn && !document.getElementById("loading") && __sn.renderer.networkTrams?.length')
    cdp = page.context.new_cdp_session(page)
    page.evaluate("""()=>{
        const {UI}=__sn;
        SofiaLive.stop();
        document.querySelectorAll('.modal-back').forEach(e=>e.remove());
        UI.modals=0; UI.closeSheet(); UI.cancelBuild();
        if (!Sofia3D.running) UI.open3D(true);
        // Keep the real frame loop and visibility listeners. Only visibility
        // and the external feed are controlled by this offline fixture.
        window._hide=hidden=>{
            Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
        };
        window._sample=()=>{
            const d=Drivers.trafficDiagnostics(Trams.list()),L=SofiaLive;
            return {cars:d.cars.active,queued:d.laneQueues.reduce((s,q)=>s+q.count,0),
                claims:d.reservations,tracks:L.tracks.size,handoffs:L.handoffs.size,
                coverage:L.coverage.size,road:Drivers.visibleBuses.length,rail:Trams.list().length};
        };
        window._inject=i=>{
            const t=Date.now();
            const rows=['bus','trolleybus','tram'].map((kind,j)=>({
                kind,id:kind+':lifecycle:'+i,num:'test',routeId:'fixture'+j,lineKnown:true,
                bearing:90,speed:5,x:1,y:2+3*j,stopped:false,observedAt:t
            }));
            if(!SofiaLive.stage({rows,coverage:new Set(rows.map(v=>v.kind)),feedAt:t},t))
                throw Error('rejected observation fixture');
        };
    }""")
    cycles = []
    for i in range(10):
        page.evaluate("i=>{__sn.UI.enterFirstPerson();_inject(i)}", i)
        page.wait_for_function("Sofia3D.firstPerson && SofiaLive.tracks.size===3")
        live = page.evaluate("()=>{_hide(true);return {vt:__sn.game.vt,..._sample()}}")
        page.wait_for_timeout(175)
        assert page.evaluate('()=>__sn.game.vt') == live['vt'], 'hidden game advanced'
        page.evaluate("()=>{_hide(false);__sn.UI.exitFirstPerson();__sn.UI.toggleView();SofiaLive.stop()}")
        page.wait_for_function('vt=>!Sofia3D.running && __sn.game.vt>vt', arg=live['vt'])
        page.evaluate('()=>__sn.UI.toggleView()')
        page.wait_for_function('vt=>Sofia3D.running && !Sofia3D.firstPerson && __sn.game.vt>vt',
                               arg=page.evaluate('()=>__sn.game.vt'))
        offline = page.evaluate('()=>_sample()')
        assert not any(offline[k] for k in ('tracks','handoffs','coverage'))
        for row in (offline,live):
            assert row['queued'] <= row['cars'] and row['rail'] and row['road']
        cdp.send('HeapProfiler.collectGarbage')
        memory = cdp.send('Runtime.getHeapUsage')
        sample = dict(live=live, offline=offline, retained=memory, dom=cdp.send('Memory.getDOMCounters'))
        print(i, sample, flush=True)
        cycles.append(sample)
    OUT.write_text(json.dumps(dict(browser=browser.version,cycles=cycles,errors=errors),indent=2)+'\n')
    assert not errors, errors
    browser.close()
