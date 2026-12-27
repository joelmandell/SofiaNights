#!/usr/bin/env python3
"""Read the actual static signs from WebGL builds and capture importing vehicles."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/transit-displays'
OUT.mkdir(parents=True, exist_ok=True)
report = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width':960,'height':520},device_scale_factor=1)
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    # Freeze actor positions by holding the two fleet updates after startup.
    # Leave the actual renderer, imports, textures and draw passes running.
    page.add_init_script("""let trafficSeed=0x5f3759df;
        Math.random=()=>(trafficSeed=(Math.imul(trafficSeed,1664525)+1013904223)>>>0)/4294967296;
        window.__atlasText=[];
        const fill=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(t,...a){
          if(this.canvas.width===2048&&this.canvas.height===2048&&this.fillStyle==='#ffcb54')
            __atlasText.push([t,...a]);
          return fill.call(this,t,...a);
        };""")
    page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    page.goto((ROOT/'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn && !!Drivers.buses?.length')
    page.evaluate("""()=>{
        SofiaLive.fleetPolicy='offline';SofiaLive.stop();
        document.querySelectorAll('.modal-back').forEach(e=>e.remove());
        UI.modals=0;UI.closeSheet();UI.cancelBuild();
        if(!Sofia3D.running)UI.open3D(true);
        Drivers.update=()=>{};Trams.update=()=>{};
    }""")
    page.wait_for_function('window.__atlasText.length>0')
    page.add_style_tag(content='#build-bar{visibility:hidden!important}')
    for kind in ['tram','bus','trolleybus']:
        fixture=page.evaluate("""kind=>{
            const rail=kind==='tram';
            const actors=rail?Trams.list():Drivers.visibleBuses.filter(b=>b.kind===kind);
            const choices=actors.map(a=>{
                const p=rail?a:Drivers.placeBus(a),label=rail?a.destination:a.r?.destination;
                const x=p.x,y=p.y,ux=rail?a.dx:p.ux,uy=rail?a.dy:p.uy;
                return {x,y,ux,uy,id:a.id,num:a.num,label};
            }).filter(q=>q.label&&q.x>2&&q.x<94&&q.y>2&&q.y<94&&
              !Drivers.nearbyVehicles(q.x,q.y,1.05).some(p=>p.actor.id!==q.id)&&
              !Trams.list().some(t=>t.id!==q.id&&Math.hypot(q.x-t.x,q.y-t.y)<1.9));
            if(!choices.length)throw Error('Missing isolated '+kind);
            const q=choices.sort((a,b)=>a.label.length-b.label.length)[0];
            const name=q.label.toUpperCase();
            const text=__atlasText.map(q=>q[0]);
            if(!text.includes(name)&&!text.some((a,i)=>a+' '+text[i+1]===name))throw Error('Missing '+name);
            Object.assign(Sofia3D.cam,{tx:q.x,tz:q.y,ty:rail?.27:kind==='trolleybus'?.217:.16,dist:rail?1.57:kind==='trolleybus'?1.23:1.04,pitch:.1,
              yaw:Math.atan2(-q.uy,q.ux)+.10});
            return q;
        }""",kind)
        page.wait_for_function("""kind=>Sofia3D.diag.traffic.importedByKind?.[kind]>0&&
                                  Sofia3D.diag.traffic.destinationSides>=2""",arg=kind)
        page.wait_for_timeout(300)
        page.locator('#gl3d').screenshot(path=str(OUT/(kind+'.png')))
        fixture['rendered']=page.evaluate('Sofia3D.diag.traffic.importedByKind')
        report[kind]=fixture
        print(kind,fixture,flush=True)
    assert not errors,errors
    browser.close()
(OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
