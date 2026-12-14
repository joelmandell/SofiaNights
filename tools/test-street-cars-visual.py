"""Inspect generated car bodies in the production street renderer."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'dist/visual/street-cars'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    page=browser.new_page(viewport={'width':960,'height':620})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('https://**/*',lambda route:route.abort())
    # Inject a parked demonstration car using a stable ID for each chosen model.
    src=(root/'game/js/render3d.js').read_text().replace('    const ridden=firstPerson()', '''    if(window.demoCar)road.unshift(window.demoCar);
    const ridden=firstPerson()''')
    page.route('**/render3d.js*',lambda route:route.fulfill(body=src,content_type='application/javascript'))
    page.goto((root/'game/index.html').as_uri(),timeout=90000)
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
      SofiaWalk.look(0,43);
    }""")
    for name,color in [('911','#ae211e'),('Jimny','#788657'),('Model 3','#2c536f'),('Qashqai','#a6b0bd'),
                       ('Yaris','#b51327'),('G-Class','#394b46'),('3 Series','#34579f'),
                       ('Ioniq 5','#9baab3'),('Golf','#efcb43'),('208','#0f6e8d'),
                       ('Mustang','#df5328'),('Duster','#a39579')]:
        page.evaluate("""([name,col])=>{
          const eye=SofiaWalk.pose,dx=Math.sin(eye.heading),dy=-Math.cos(eye.heading);
          const car=StreetCars.cars.find(c=>c.name===name),kind='bhcmj'.includes(car.style)?'hatch':'sedan';
          let id=null;
          for(let i=0;i<20000;i++)if(StreetCars.choose(kind,'demo'+i)===car){id='demo'+i;break;}
          if(!id)throw Error('missing '+name);
          window.demoCar={actor:{id,col,kind,distance:.64},kind,distance:.31,opacity:1,
            p:{x:eye.x+dx*.38,y:eye.y+dy*.38,ang:Math.atan2(-dy,-dx)+.64}};
        }""",[name,color])
        page.wait_for_function('Sofia3D.diag.traffic.streetCars>0')
        page.wait_for_timeout(900)
        page.screenshot(path=out/(name+'.png'))
        assert page.evaluate('!Sofia3D.diag.fault')
    assert not errors,errors[:3]
    browser.close()
