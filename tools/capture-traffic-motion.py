"""Stepped motion review of the production WebGL renderer in an isolated offline page.

One recorded frame per 100 ms of game time. The main RAF is parked for
deterministic capture, with ordinary 50 ms traffic ticks between frames.
This measures appearance and progression, never presentation frame rate.
"""
from pathlib import Path
import ast
import base64
import json
import subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/traffic-profile/motion'
OUT.mkdir(exist_ok=True, parents=True)
# Use the same real departure and passenger reservation as the journey gate.
journey = ast.parse((ROOT / 'tools/test-citizen-bus-journey-visual.py').read_text())
setup = next(ast.literal_eval(s.value) for s in journey.body if isinstance(s, ast.Assign)
             and s.targets[0].id == 'SETUP')
boarding = setup[:setup.index('  Drivers.update(.05,R);\n  if(!bus.pendingDoors')] + """
  window.boardingShot={rider,bus,board,start};
  return {id:bus.id,start,board};
}"""
# Park the main loop, and grab the WebGL framebuffer immediately after
# presentation without enabling preserveDrawingBuffer or a second scene.
init = """
let trafficSeed=0x5f3759df;
Math.random=()=>(trafficSeed=(Math.imul(trafficSeed,1664525)+1013904223)>>>0)/4294967296;
const raf=window.requestAnimationFrame.bind(window);
window.requestAnimationFrame=fn=>{
    if(fn.name!=='frame')return raf(fn);
    const main=fn.toString().includes('TransitCalendar.sync');
    return raf(now=>{
        if(main && window.parked)return;
        fn(now);
        if(!main && window.grab){
            const save=window.grab;
            window.grab=null;
            save(document.getElementById('gl3d').toDataURL('image/jpeg',.965));
        }
    });
};
"""
scene = """name=>{
  const {UI,renderer:r,game:g}=__sn;
  window.parked=true;
  SofiaLive.stop();
  document.querySelectorAll('.modal-back').forEach(e=>e.remove());
  UI.modals=0; UI.closeSheet(); UI.cancelBuild();
  if(!Sofia3D.running)UI.open3D(true);
  if(!Sofia3D.running)throw Error('WebGL unavailable');
  const rail=name==='tram',boarding=name==='boarding',crossing=name==='crossing';
  const rank=c=>c.ang;
  const traffic=()=>{g.vt+=.05;Trams.update(.05);r.update(.05)};
  let target,kind,yaw;
  if(boarding){
    target=boardingShot.bus;
    kind=target.kind;
  }else if(rail){
    const choices=Trams.list().map(t=>{
        const arc=Trams.departureSweep(t,4.6);
        if(arc.length<8 || t.clearanceBlocked)return null;
        const a=arc.at(-1),d=a.ang-t.ang;
        return {id:t.id,ang:Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))};
    }).filter(Boolean).sort((a,b)=>rank(b)-rank(a));
    target=choices[0];
    kind='tram';
  }else if(name==='trolley'){
    target=Drivers.visibleBuses.find(b=>b.kind==='trolleybus'&&b.r?.num==='9'&&b.r?.id==='9:shape:1ar9uic'&&!b.wait)||
      Drivers.visibleBuses.find(b=>b.kind==='trolleybus'&&b.r?.destination&&!b.wait);
    kind='trolleybus';
  }else if(crossing){
    for(let i=0;i<500;i++){
      traffic();
      target=r.peds.find(p=>p.crossingJunction&&!p.boarding&&!p.gone&&!p.inTransit&&!p.crossingEmergencyId);
      if(target)break;
    }
  }else if(name==='roundabout'){
    for(let i=0;i<350;i++){
      traffic();
      target=Drivers.fleet.find(c=>c.id==='car:13'&&c.next?.round&&!c.e.round&&c.e.len-c.s<.7);
      if(target)break;
    }
    kind=target?.kind;
  }else{
    g.t=0;
    Drivers.seed(114,r);
    for(let i=0;i<400;i++){
      traffic();
      target=Drivers.fleet.find(c=>c.next&&['hatch','sedan','van'].includes(c.kind)&&!c.parking&&!c.retiring&&!StreetGeometry.underground(c.e.road)&&
        !c.e.round&&c.e.b.signal&&c.waitReason==='signal'&&c.next!==c.e.twin&&
        Math.abs(c.e.dx*c.next.dy-c.e.dy*c.next.dx)>.3&&
        Drivers.phase(c.e.b.signal,c.e.dx,c.e.dy,g.vt+1.6).green);
      if(target)break;
    }
    kind=target?.kind;
  }
  if(!target)throw Error('No actor for '+name);
  const car=!!target.e;
  const pose=()=>crossing?{x:target.x,y:target.y,ang:Math.atan2(target.fy,target.fx)}:rail?Trams.list().find(t=>t.id===target.id):car?Drivers.place(target):Drivers.placeBus(target);
  const p=pose(),ux=Math.cos(p.ang),uy=Math.sin(p.ang);
  yaw=Math.atan2(-uy,ux)+(car?-.6:.05);
  const night=name==='night';
  if(night){g.weather='rain';g.t=130;g.environment.wet=1;g.environment.atmosphere={...g.environment.atmosphere,rain:1};}
  else if(!boarding){g.weather='clear';g.t=340;}
  if(boarding){
      const {start}=boardingShot;
      yaw=Math.atan2(start.x-p.x,start.y-p.y);
  }
  const position=()=>{
     const q=pose();
     if(!q)throw Error('Lost vehicle '+target.id);
     const {x,y}=q;
     Object.assign(Sofia3D.cam,{tx:x,tz:y,ty:boarding?.16:rail?.28:car?.12:.235,
        yaw,pitch:boarding?.4:car?.43:.22,dist:boarding?1.54:rail?1.93:car?(name==='roundabout'?2.08:2.22):1.41,persp:false});
     const a=rail?q:target;
     const b=window.boardingShot;
     return {id:a.id,kind,x,y,ang:q.ang,wheels:a.wheelDistance??a.distance,brake:!!a.braking,
        turn:a.turn,blink:a.blink,doors:a.doorOpen,source:a.source,wait:a.waitReason,
        crossing:crossing?!!a.crossingJunction:undefined,round:a.e?.round,road:a.e?.id,night:g.nightFactor(),weather:g.weather,
        rider:b&&[b.rider.x,b.rider.y,!!b.rider.boarding,!!b.rider.inTransit]};
  };
  window.shoot=advance=>{
     if(advance)for(let k=0;k<2;k++){
        if(!boarding)traffic();
        else{
          const {bus,rider}=boardingShot;
          g.vt+=.05;Drivers.update(.05,r);
          if(rider.boarding){
             if(bus.doorOpen<1)throw Error('boarding through closed door');
             r.updatePed(rider,.05);
             if(Math.hypot(rider.tx-rider.x,rider.ty-rider.y)<.024&&!r.completeBoarding(rider))
                 throw Error('boarding not completed');
          }
        }
     }
     return position();
  };
  return position();
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    for name in sys.argv[1:] or ['boarding','tram','trolley','roundabout','night','crossing']:
        page = browser.new_page(viewport={'width': 768,'height':432})
        page.set_default_timeout(120000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://**/*',lambda r:r.abort())
        if name=='roundabout':
            # Use the same deterministic traffic seed as test-roundabout-entry.js.
            # Only the seed is changed. All updates, lights, models and draws
            # run through the production scripts in the original page.
            js=(ROOT/'game/js/drivers.js').read_text()
            seed='seed=(i||0)*65537+serial*8191'
            assert js.count(seed)==1
            page.route('**/js/drivers.js', lambda r:r.fulfill(content_type='application/javascript',body=js.replace(seed,seed+'+1')))
        page.add_init_script(init)
        page.goto((ROOT/'game/index.html').as_uri())
        page.wait_for_function('!!window.__sn && !document.getElementById("loading") && !!Drivers.buses?.length')
        if name == 'boarding':
            page.evaluate(boarding)
        info = page.evaluate(scene,name)
        print(name,info,flush=True)
        if name not in ('crossing','roundabout'):
            page.wait_for_function("k=>Sofia3D.diag.traffic.importedByKind?.[k]>0",arg=info['kind'])
        shot=OUT/name
        shot.mkdir(exist_ok=True)
        frames=[]
        for i in range(50):
            row=page.evaluate("""advance=>new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(Error('WebGL frame timed out')),30000);
              const row=shoot(advance);
              window.grab=data=>{clearTimeout(timeout);resolve({row,data,rain:Sofia3D.counts.rainRibbons,imports:Sofia3D.diag.traffic.importedByKind})};
            })""",i>0)
            data=row['data']
            row={**row['row'],'imports':row['imports'],'rain':row['rain']}
            (shot/f'{i:03}.jpg').write_bytes(base64.b64decode(data.split(',')[1]))
            frames.append(row)
            if i%10==0:
                print(i,row,flush=True)
        (OUT/(name+'.json')).write_text(json.dumps(dict(frames=frames,errors=errors),indent=2)+'\n')
        page.close()
        assert not errors,errors
        if name=='crossing':
            assert frames[0]['crossing'] and not frames[-1]['crossing']
        elif name!='roundabout':
            assert all(f['imports'].get(info['kind']) for f in frames)
        if name=='boarding':
            assert any(f['rider'][2] and f['doors']==1 for f in frames)
            assert frames[-1]['rider'][3] and frames[-1]['doors']==0
        if name=='night':
            assert all(f['rain'] and f['night']>.9 for f in frames)
            assert frames[-1]['wheels']-frames[0]['wheels']>.3
        if name=='roundabout':
            # Police use StreetCars geometry in both camera modes.
            assert info['kind']=='police'
            assert any(f['round'] for f in frames) and not frames[-1]['round']
        subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate','10','-i',str(shot/'%03d.jpg'),
                        '-frames:v','50','-c:v','libx264','-threads','2','-crf','16','-pix_fmt','yuv420p',
                        '-movflags','+faststart',str(OUT/(name+'.mp4'))],check=True)
    browser.close()
