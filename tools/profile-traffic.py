"""Measure the starter and dense traffic fixtures in isolated offline Chromium pages."""
import json
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'traffic-profile'


def profile(browser, city):
    page = browser.new_page(viewport={'width': 850, 'height': 520})
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda r: r.abort())
    page.add_init_script("""let trafficSeed=0x5f3759df;
        Math.random=()=>(trafficSeed=(Math.imul(trafficSeed,1664525)+1013904223)>>>0)/4294967296;""")
    page.goto((ROOT / 'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn')
    page.add_script_tag(path=str(ROOT / 'tools/phase1-fixtures.js'))
    buildings = page.evaluate("""city=>{
        SofiaLive.stop();
        document.querySelectorAll('.m-close').forEach(e=>e.click());
        const g=__sn.game;
        if(city==='dense')densePhase1City(g);
        g.t=0;g.weather='clear';
        UI.afterChange();
        if(!Sofia3D.running)UI.open3D(true);
        Object.assign(Sofia3D.cam,{tx:48,ty:0,tz:48,dist:12,pitch:.65,yaw:Math.PI/4});
        __sn.perf.reset();
        return g.buildings.length;
    }""", city)
    page.wait_for_function('__sn.perf.report().modes.overview?.frames>=12')
    page.evaluate("""()=>{
        window.drawSamples=[];
        const perf=__sn.perf,record=perf.record;
        perf.reset();
        perf.record=(mode,t,cpu,details)=>{
            record(mode,t,cpu,details);
            if(mode==='overview'&&drawSamples.length<30)drawSamples.push(details.drawCalls);
        };
    }""")
    page.wait_for_function('drawSamples.length===30')
    stats = page.evaluate("""()=>({draws:drawSamples,report:__sn.perf.report(),
        running:Sofia3D.running,firstPerson:Sofia3D.firstPerson})""")
    page.screenshot(path=str(OUT / (city+'.png')))
    page.close()
    assert not errors, errors
    assert stats['running'] and not stats['firstPerson'] and min(stats['draws'])>0
    assert stats['report']['heapBytes'] and stats['report']['modes']['simulation']['frames']
    return {'buildings': buildings, **stats}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    results = {}
    for city in ('starter', 'dense'):
        cmd = ['node', 'tools/replay-traffic.js', '60', '0', '--calendar', '--sample-steps=1']
        if city == 'dense':
            cmd.append('--dense-city')
        results[city] = {'traffic': json.loads(subprocess.check_output(cmd, cwd=ROOT))}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader',
            '--allow-file-access-from-files', '--enable-precise-memory-info'])
        results['chromium'] = browser.version
        for city in ('starter', 'dense'):
            view = profile(browser, city)
            assert view['buildings'] == results[city]['traffic']['city']['buildings']
            results[city]['overview'] = view
        browser.close()
    (OUT / 'profile.json').write_text(json.dumps(results, indent=2))
    print(OUT)


if __name__ == '__main__':
    main()
