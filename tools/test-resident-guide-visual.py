#!/usr/bin/env python3
"""Check resident-guide snapshots and keyboard control in the actual game."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / 'dist' / 'visual' / 'resident-guide'
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=['--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-GB')
    page.route('https://**/*', lambda route: route.abort())
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto((root / 'game' / 'index.html').as_uri())
    page.wait_for_function('window.__sn && Sofia3D.running && __sn.renderer.peds.length')
    page.evaluate("""() => {
      document.querySelectorAll('#modal-root .modal-back').forEach(back=>back.click());
      const {game,renderer}=__sn;
      const bakery=game.buildings.find(b=>b.type==='bakery');
      window.snapshotEconomy=()=>JSON.stringify([game.turn,game.t,game.pop,game.res,game.xp,game.questIndex]);
      window.economyBefore=snapshotEconomy();
      window.door=renderer.doorOf(bakery);
    }""")
    chip = page.locator('#city-chip')
    guide = page.locator('.resident-guide')
    summary = guide.locator('summary')
    bakery = guide.locator('[data-observe="1"]')
    for locale, name in [('en', 'Banitsa Bakery'), ('bg', 'Баничарница')]:
        page.evaluate('lang=>{LANG=lang;UI.setLang()}', locale)
        chip.focus()
        page.keyboard.press('Enter')
        summary.focus()
        page.keyboard.press('Space')
        bakery.wait_for(state='visible')
        assert name in bakery.inner_text()
        assert guide.locator('.stat').count() == 3
        assert page.evaluate("""() => {
          const panel=document.querySelector('.resident-guide');
          const modal=panel.closest('.modal');
          panel.scrollIntoView({block:'center'});
          return modal.scrollWidth<=modal.clientWidth+1&&panel.scrollWidth<=panel.clientWidth+1;
        }""")
        page.screenshot(path=str(out / f'{locale}.png'))
        if locale == 'en':
            bakery.focus()
            page.keyboard.press('Enter')
            assert page.evaluate("""() =>
              Sofia3D.cam.tx===door.x&&Sofia3D.cam.tz===door.y&&Sofia3D.cam.dist<=14.001
            """)
        else:
            page.keyboard.press('Escape')
        assert guide.count() == 0
        assert page.evaluate("document.activeElement===document.querySelector('#city-chip')")
        assert page.evaluate('snapshotEconomy()===economyBefore')
    assert not errors, errors
    browser.close()
