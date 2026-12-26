"""Inspect traffic-specific liveries from walking and overview cameras."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'dist/visual/service-cars'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    page=browser.new_page(viewport={'width':960,'height':590})
    page.set_default_timeout(90000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('https://**/*',lambda route:route.abort())
    # Only the vehicle placements are controlled. Use the actual LOD
    # selection, lighting, models, world, shadows and camera projection.
    src=(root/'game/js/render3d.js').read_text().replace('    const ridden=firstPerson()', '''    if(window.reviewFleet){
      road.splice(0,road.length,...window.reviewFleet);
      rail.length=0;
    }
    const ridden=firstPerson()''')
    page.route('**/render3d.js*',lambda route:route.fulfill(body=src,content_type='application/javascript'))
    page.goto((root/'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn?.game')
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      if(!Sofia3D.running)UI.open3D(true);
    }""")
    page.wait_for_function('Sofia3D.running')
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      UI.enterFirstPerson();
      document.head.insertAdjacentHTML('beforeend','<style>body>*:not(#gl3d){visibility:hidden!important}#gl3d{visibility:visible!important}</style>');
      SofiaWalk.look(0,40);
      window.arrange=(kind,variant,distance,ang)=>{
        const eye=SofiaWalk.pose,dx=Math.sin(eye.heading),dy=-Math.cos(eye.heading);
        let id=kind+variant;
        if(kind==='taxi'||kind==='police'){
          const style=variant?'w':'d';
          for(let i=0;i<200;i++){
            const candidate='car:'+i;
            if(StreetCars.choose(kind,candidate).style===style){id=candidate;break;}
          }
          if(StreetCars.choose(kind,id).style!==style)throw Error('Missing '+kind+' '+style);
        }
        const actor={id,variant,col:'#60778e',kind,distance:.64};
        window.reviewFleet=[{actor,kind,distance,opacity:1,
          p:{x:eye.x+dx*(kind==='semi'?.51:.385),y:eye.y+dy*(kind==='semi'?.51:.385),ang:Math.atan2(-dy,-dx)+ang}}];
      };
    }""")
    for kind,variant,ang in [('taxi',0,.86),('taxi',1,-1.34),('police',0,1.29),('police',1,-.72),('van',0,.7),('semi',0,.82)]:
        page.evaluate('args=>arrange(...args)',[kind,variant,.36,ang])
        if kind in ('van','semi'):
            page.wait_for_function('k=>Sofia3D.diag.traffic.importedByKind?.[k]>0',arg=kind)
        else:
            page.wait_for_function('Sofia3D.diag.traffic.streetCars===1')
        page.wait_for_timeout(1200)
        page.screenshot(path=out/(kind+str(variant)+'.png'))
        assert page.evaluate('!Sofia3D.diag.fault')
    page.evaluate("""()=>{
      const {x,y}=reviewFleet[0].p;
      UI.exitFirstPerson();
      Object.assign(Sofia3D.cam,{tx:x,tz:y,ty:.093,dist:1.04,pitch:.6,yaw:1.3,persp:false});
      window.reviewFleet=['taxi','police','taxi','police'].map((kind,i)=>({
        actor:{id:kind+(i%2),variant:i%2,col:'#60778e',kind,distance:.64},kind,distance:i<2?.4:8,opacity:1,
        p:{x:x+(i<2?.188:-.188),y:y+(i%2?.28:-.28),ang:Math.PI*.5}
      }));
    }""")
    page.wait_for_function('Sofia3D.diag.traffic.streetCars===2&&Sofia3D.diag.traffic.distantCars===2')
    page.wait_for_timeout(1800)
    page.screenshot(path=out/'overview.png')
    assert page.evaluate('!Sofia3D.diag.fault && !SofiaWalk.active')
    page.evaluate('''()=>{
      for(const [i,q] of reviewFleet.entries()){
        q.distance=8;
        q.actor.kind=q.kind=i%2?'semi':'van';
        q.actor.variant=i===2?1:0;
        q.p.ang=1.22;
      }
    }''')
    page.wait_for_function('Sofia3D.diag.traffic.meshes===4 && Sofia3D.diag.traffic.importCandidates===0')
    page.screenshot(path=out/'freight.png')
    assert page.evaluate('!Sofia3D.diag.fault')
    assert not errors,errors[:3]
    browser.close()
