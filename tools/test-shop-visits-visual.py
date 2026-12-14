#!/usr/bin/env python3
"""Serve local samples in each shop and verify staff variation."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/shop-visits'
OUT.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width': 880, 'height': 530})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda route: route.abort())
    page.goto((ROOT / 'game/index.html').as_uri())
    page.wait_for_function('!!window.__sn?.game', timeout=90000)
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      if(!Sofia3D.running)UI.open3D(true);
    }""")
    page.wait_for_function('Sofia3D.running')
    seeds = []
    page.set_default_timeout(90000)
    for i, name in enumerate(sys.argv[1:] or ['bakery','bakery','cafe','grocery','kiosk']):
        style=name
        page.evaluate("document.querySelectorAll('.m-close').forEach(b=>b.click())")
        result = page.evaluate("""type=>{
          if(SofiaWalk.active)UI.exitFirstPerson();
          const {game:g,renderer:r}=__sn;
          for(let i=12;i<82;i++)for(let j=12;j<82;j++){
            if(g.canPlace(type,i,j,true)!==true)continue;
            const b=g.place(type,i,j,true,true).b;b.state='idle';
            const e=r.entranceOf(b);
            Object.assign(Sofia3D.cam,{tx:e.ax,tz:e.ay});
            UI.enterFirstPerson();
            if(SofiaWalk.entrance?.b===b)return e.style;
            UI.exitFirstPerson();
          }
        }""", name)
        assert result == style, (name, result)
        page.locator('#walk-door').click(timeout=30000)
        page.wait_for_function('SofiaWalk.room?.age>.6')
        page.wait_for_function("!!SofiaActorAssets.person(SofiaWalk.room.workerSeed,'summer',true)?.skinned")
        seed = page.evaluate("SofiaWalk.room.workerSeed")
        if name == 'bakery':
            assert seed not in seeds
            seeds.append(seed)
        page.evaluate('SofiaWalk.manual(1)')
        page.wait_for_function('SofiaWalk.room.y<.14')
        page.evaluate('SofiaWalk.manual(0);SofiaWalk.look(0,-29)')
        buttons = page.locator('#shop-visit button')
        buttons.nth(1 if i % 2 and name != 'kiosk' else 0).click()
        page.wait_for_function('ShopVisits.stage(SofiaWalk.room)==="take"')
        page.screenshot(path=OUT / f'{i}-{style}.png')
        buttons.first.click()
        page.wait_for_function('SofiaWalk.room.order.taken')
        buttons.first.click()
        page.wait_for_function('!SofiaWalk.room.order')
        page.locator('#walk-door').click(timeout=30000)
        assert page.evaluate('SofiaWalk.active&&!SofiaWalk.room&&!SofiaWalk.pose.recoveryFailed&&!Sofia3D.diag?.fault')
        print(style, 'entered, moved, returned', flush=True)
    assert not errors, errors
    browser.close()
