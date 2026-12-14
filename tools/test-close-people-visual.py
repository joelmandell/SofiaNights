"""Capture one nearby pedestrian using the production first-person shader."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
output = root / 'dist/visual/people'
output.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 880, 'height': 530})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda route: route.abort())
    page.goto((root / 'game/index.html').as_uri(), timeout=90000)
    page.wait_for_function('!!window.__sn?.game', timeout=90000)
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      if(!Sofia3D.running)UI.open3D(true);
    }""")
    page.wait_for_function('Sofia3D.running')
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      UI.enterFirstPerson();
      const r=__sn.renderer,eye=SofiaWalk.pose;
      const dx=Math.sin(eye.heading),dy=-Math.cos(eye.heading);
      const guest=r.makePed(eye.x+dx*.49,eye.y+dy*.49);
      Object.assign(guest,{state:'routineWait',timer:900,ph:0,seed:0,tourist:false,dest:null,fx:-dx,fy:-dy,photo:0,hgt:1});
      r.peds=[guest];r._nextBakery=null;r._bakeryCheck=0;
    }""")
    page.wait_for_function('Sofia3D.diag.crowd.rig.importedTriangles>13000', timeout=60000)
    assert page.evaluate('!Sofia3D.diag.fault && Sofia3D.diag.closePeople.ready===1')
    page.screenshot(path=output / 'street.png')
    assert not errors, errors
    browser.close()
