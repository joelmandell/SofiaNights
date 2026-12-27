"""Offline street postcard, exact captured pixels, local save and Back."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / 'dist/visual/postcards'
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-US', accept_downloads=True)
    page.set_default_timeout(90000)
    errors, downloads = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('download', lambda download: downloads.append(download))
    page.route('https://**/*', lambda route: route.abort())
    page.goto((root / 'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn?.game && !document.getElementById("loading")')
    page.evaluate("""() => {
      document.querySelectorAll('.modal-back').forEach(e=>e.remove());
      UI.modals=0; UI.closeSheet(); UI.cancelBuild();
      if(!Sofia3D.running)UI.open3D(true);
      UI.enterFirstPerson();
    }""")
    page.wait_for_function('Sofia3D.firstPerson && !document.getElementById("loading")')
    # Capture an independent reference at the instant the transient WebGL
    # buffer is copied. A later RAF can contain different geometry.
    page.evaluate("""() => {
      window.copies=0;
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
        if(src===document.getElementById('gl3d')){
          const cv=document.createElement('canvas');
          cv.width=this.canvas.width;cv.height=this.canvas.height;
          draw.call(cv.getContext('2d',{alpha:false}),src,...args);
          window.reference=cv.toDataURL();copies++;
        }
        return draw.call(this,src,...args);
      };
      window.ledger=()=>JSON.stringify([SofiaGeo.visits,SofiaGeo.target,__sn.game.steps]);
      window.before=ledger();
    }""")
    page.click('#walk-guide')
    page.click('#walk-postcard')
    page.wait_for_selector('.postcard a:visible')
    assert page.evaluate("copies===1 && document.querySelector('.postcard canvas').toDataURL()===reference")
    page.screenshot(path=out / 'clean.png')
    page.check('.postcard input')
    page.wait_for_selector('.postcard a:visible')
    assert page.evaluate("copies===1 && document.querySelector('.postcard canvas').toDataURL()!==reference")
    assert not downloads
    page.screenshot(path=out / 'labelled.png')
    with page.expect_download() as save:
        page.click('.postcard a')
    card = save.value
    assert card.suggested_filename.startswith('SofiaNights-') and card.suggested_filename.endswith('.png')
    card.save_as(out / 'saved.png')
    assert (out / 'saved.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    page.uncheck('.postcard input')
    assert page.evaluate("document.querySelector('.postcard canvas').toDataURL()===reference")
    page.click('.postcard button')
    page.wait_for_function('copies===2')
    page.keyboard.press('Escape')
    assert page.evaluate('Sofia3D.firstPerson && !UI.modals && ledger()===before')
    # Native WebView has no blob download handler. Back during a pending
    # draw must cancel the capture without leaving the walking session.
    page.evaluate("""() => {
      window.AndroidSteps={};
      UI.openPostcard();window.SofiaNights.handleBack();
    }""")
    page.evaluate('UI.openPostcard()')
    page.wait_for_selector('.postcard canvas:visible')
    assert not page.locator('.postcard a').is_visible()
    assert page.evaluate('copies===3 && ledger()===before')
    assert page.evaluate("window.SofiaNights.handleBack() && Sofia3D.firstPerson && !UI.modals")
    assert len(downloads)==1 and not errors, errors
    browser.close()
