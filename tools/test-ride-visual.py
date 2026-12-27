#!/usr/bin/env python3
"""Controlled platform events replayed through the real walking HUD and WebGL cabin."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/rides'
OUT.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 880, 'height': 530})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda route: route.abort())
    # Freeze traffic only during our replay. Use production poses and actual stops.
    for name, changes in [('main', [('Trams.update(dt);','if(!window.replay)Trams.update(dt);'),
                                  ('renderer.update(dt);','if(!window.replay)renderer.update(dt);')]),
                          ('trams',[('    routes,','    testFleet:()=>fleet,sync:()=>{frame=null;return Trams.publishPoses();}, routes,')]),
                          ('render3d',[
                              ('    const seats=[[-.138,.14-length+.38]', '    window.ridePassengerTest=[]; const seats=[[-.138,.14-length+.38]'),
                              ('      emitFace(SofiaActorAssets.faceFrame(model,pose,game.vt+i),x,y,z,scale,yaw);',
                               '      emitFace(SofiaActorAssets.faceFrame(model,pose,game.vt+i),x,y,z,scale,yaw); window.ridePassengerTest.push({i,triangles:model.triangles,gpu:!!buffers,stand,x,y,z,yaw,scale,forward});')])]:
        source=(ROOT/f'game/js/{name}.js').read_text()
        for old,new in changes:
            assert old in source
            source=source.replace(old,new)
        page.route(f"**/{name}.js*",lambda route,request,body=source:route.fulfill(body=body,content_type='application/javascript'))
    page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    page.goto((ROOT / 'game/index.html').as_uri(),timeout=90000)
    page.wait_for_function('!!window.__sn?.game', timeout=90000)
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      if(!Sofia3D.running)UI.open3D(true);
    }""")
    page.wait_for_function('Sofia3D.running')
    for kind in (sys.argv[1:] or ['bus','tram']):
        assert kind in ('bus','tram')
        page.evaluate("""kind=>{
          document.querySelectorAll('.m-close').forEach(b=>b.click());
          window.replay=true;
          const rail=kind==='tram',r=__sn.renderer;
          for(const a of rail?Trams.testFleet():Drivers.visibleBuses){
            if(a.kind && a.kind!==kind||a.parked||a.retired||a.live||a.layover)continue;
            const stops=(rail?a.path:a.r).stops,initial={...a};
            for(let i=0;i<stops.length-2;i++){
              window.station=j=>{
                const st=stops[i+j];
                Object.assign(a,rail?{s:st.s,dwell:5,at:st}:{s:st.s,stop:i+j,wait:5});if(rail)r.networkTrams=Trams.sync();
              };
              station(0);
              const car=SofiaRide.vehicle({kind,id:a.id});
              if(!car?.stop)continue;
              const q=SofiaRide.exitPoint(car,(x,y)=>r.walkableDisc(x,y,.075)&&r.walkPropDisc(x,y,.075)&&!r.onCarriageway(x,y)&&!r.onTrack(x,y)&&!r.vehicleAt(x,y,.075));
              if(!q||SofiaRide.near(q.x,q.y)?.id!==a.id)continue;
              Object.assign(Sofia3D.cam,{tx:q.x,tz:q.y});
              UI.enterFirstPerson();
              if(SofiaWalk.boardable?.id===a.id){
                window.depart=()=>{
                  if(rail){a.at=null;a.dwell=0;r.networkTrams=Trams.sync();}else a.wait=0;
                };
                window.arrive=j=>{
                  const start=a.s,end=stops[i+j].s;
                  for(let k=1,n=Math.ceil(Math.abs(end-start)/.2);k<=n;k++){
                    a.s=start+(end-start)*k/n;if(rail)r.networkTrams=Trams.sync();SofiaWalk.update(.05);
                    if(!SofiaWalk.ride)throw Error('interrupted');
                  }
                  station(j);
                };
                window.restore=()=>Object.assign(a,initial);
                UI.refreshFirstPerson();
                return;
              }
              UI.exitFirstPerson();
            }
            Object.assign(a,initial);
          }
          throw Error('no platform '+kind);
        }""",kind)
        button=page.locator('#walk-door')
        button.click(timeout=30000)
        page.wait_for_function('!!SofiaWalk.ride',timeout=30000)
        page.evaluate('depart()')
        page.wait_for_function('SofiaWalk.ride.opening===0')
        page.wait_for_function('Sofia3D.diag.rideDisplay?.title==="NEXT STOP" && !Sofia3D.diag.rideDisplay.status')
        assert page.evaluate('''() => {
          const d=Sofia3D.diag.rideDisplay,r=SofiaWalk.ride;
          return d.route===r.num && d.name===(r.nextStopEn||r.nextStop||'Unavailable');
        }''')
        # Wait for the real imported passenger meshes to reach the cabin
        # draw path. Capture the troublesome rear-facing seat in portrait.
        page.wait_for_function("window.ridePassengerTest?.some(p=>p.i===3 && p.triangles>3000) && window.ridePassengerTest.length>=3")
        passengers = page.evaluate('window.ridePassengerTest')
        assert all(.18 <= p['scale'] <= .32 for p in passengers), passengers
        assert all(p['stand'] == 0 for p in passengers), passengers
        page.screenshot(path=OUT/f'{kind}.png')
        page.set_viewport_size({'width': 591, 'height': 1280})
        page.evaluate("""() => {
          const r=SofiaWalk.ride,p=SofiaWalk.pose;
          const a=Math.atan2(-.273,.252),wanted=r.base+a;
          const d=Math.atan2(Math.sin(wanted-p.heading),Math.cos(wanted-p.heading));
          SofiaWalk.look(d/.004,(.24-p.pitch)/.004);
        }""")
        page.wait_for_function("""() => {
          const r=SofiaWalk.ride,p=SofiaWalk.pose,d=p.heading-r.base-Math.atan2(-.273,.252);
          return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.03;
        }""")
        page.screenshot(path=OUT/f'{kind}-seated-portrait.png')
        print(f'{kind}: rendered {len(passengers)} imported passengers, including close-detail rear-facing passenger; portrait capture saved',flush=True)
        page.set_viewport_size({'width':880,'height':530})
        page.evaluate("""() => {
          const p=SofiaWalk.pose,r=SofiaWalk.ride,d=r.base-.37-p.heading;
          SofiaWalk.look(Math.atan2(Math.sin(d),Math.cos(d))/.004,(.055-p.pitch)/.004);
        }""")
        page.evaluate("LANG='bg'")
        page.wait_for_function('Sofia3D.diag.rideDisplay?.title==="СЛЕДВАЩА СПИРКА"')
        assert page.evaluate("Sofia3D.diag.rideDisplay.name===(SofiaWalk.ride.nextStop||'Няма данни')")
        page.screenshot(path=OUT/f'{kind}-bg.png')
        page.evaluate("LANG='en'")
        page.evaluate('arrive(1)')
        page.wait_for_function('SofiaWalk.ride.visits===1 && SofiaWalk.ride.stationAge>.68')
        page.wait_for_function('Sofia3D.diag.rideDisplay?.status===(SofiaWalk.ride.currentStop||"At stop")')
        page.screenshot(path=OUT/f'{kind}-doors.png')
        button.click()
        assert page.evaluate('SofiaWalk.ride.requested')
        page.wait_for_function("Sofia3D.diag.rideDisplay?.status===T('ride_requested')")
        page.screenshot(path=OUT/f'{kind}-requested.png')
        page.evaluate('depart()')
        page.wait_for_function('!SofiaWalk.ride.stop')
        page.evaluate('arrive(2)')
        page.wait_for_function('!SofiaWalk.ride',timeout=30000)
        page.wait_for_function('Sofia3D.diag.rideDisplay===null')
        page.evaluate('restore();UI.exitFirstPerson()')
        assert not errors,errors
    browser.close()
