"""Offline recovery, raw input safety and a backup followed by a failed write."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / 'dist/visual/save-status'
out.mkdir(parents=True, exist_ok=True)
original = 'broken </textarea><img src=x onerror="window.executed=1"> София'
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-US', accept_downloads=True)
    page.set_default_timeout(90000)
    page.route('https://**/*', lambda route: route.abort())
    # Only a fresh, disposable browser context ever receives this fixture.
    page.add_init_script("localStorage.setItem('sofianights.save.v1'," + json.dumps(original) + ')')
    page.goto((root / 'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn && !document.getElementById("loading")')
    assert page.locator('#save-heading').inner_text() == 'Temporary city'
    assert not page.locator('#save-recovery [data-retry]').is_visible()
    assert page.evaluate('!__sn.game.save() && !window.executed')
    page.click('#save-recovery summary')
    page.screenshot(path=out / 'protected.png')
    with page.expect_download() as save:
        page.click('#save-recovery [data-download]')
    assert save.value.path().read_bytes() == original.encode()
    page.keyboard.press('Escape')
    page.evaluate("""() => {
      LANG='bg';
      window.AndroidHeading={};
      Object.defineProperty(navigator,'clipboard',{value:undefined});
    }""")
    page.click('#save-status')
    page.click('#save-recovery summary')
    assert not page.locator('#save-recovery [data-download]').is_visible()
    page.click('#save-recovery [data-copy]')
    assert page.locator('#save-recovery textarea').input_value() == original
    assert page.evaluate('!window.executed && SofiaNights.handleBack() && UI.modals===0')
    assert page.evaluate('localStorage.getItem(SAVE_KEY)') == original
    # Stage a real migration in the same disposable context.
    page.evaluate("""() => {
      const fixture=new Game();
      if(!fixture.save())throw Error('fixture save');
      const data=JSON.parse(localStorage.getItem(SAVE_KEY));
      delete data.buildingIdsVersion;
      window.input=JSON.stringify(data);
      localStorage.setItem(SAVE_KEY,input);
      const put=Storage.prototype.setItem;
      window.reject='backup';
      Storage.prototype.setItem=function(key,value){
        if(reject==='backup'&&key===CITIZEN_BACKUP_KEY||reject==='write'&&key===SAVE_KEY)
          throw new DOMException('fixture','QuotaExceededError');
        return put.call(this,key,value);
      };
      if(!__sn.game.load())throw Error('legacy fixture');
      SaveStatus.open(__sn.game);
    }""")
    page.screenshot(path=out / 'backup-bg.png')
    page.click('#save-recovery [data-retry]')
    assert page.evaluate('__sn.game._pendingBackups.length===1 && localStorage.getItem(SAVE_KEY)===input')
    page.evaluate("window.reject='write'")
    page.click('#save-recovery [data-retry]')
    assert page.evaluate("""__sn.game.lastSaveFailed && !__sn.game._pendingBackups.length &&
      localStorage.getItem(CITIZEN_BACKUP_KEY)===input && localStorage.getItem(SAVE_KEY)===input""")
    assert page.locator('#save-status').is_visible()
    page.evaluate('window.reject=null')
    page.click('#save-recovery [data-retry]')
    assert not page.locator('#save-status').is_visible()
    assert page.evaluate("""!__sn.game.lastSaveFailed && localStorage.getItem(CITIZEN_BACKUP_KEY)===input &&
      JSON.parse(localStorage.getItem(SAVE_KEY)).buildingIdsVersion===1""")
    browser.close()
