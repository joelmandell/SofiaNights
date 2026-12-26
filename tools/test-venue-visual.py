#!/usr/bin/env python3
"""Enter venues through walking HUD, use service and return to the street."""
import sys
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/venues'
OUT.mkdir(exist_ok=True, parents=True)

# Release Chromium's GPU allocations between complete walking sessions.
if len(sys.argv)==1:
    for venue in ['theatre','ndk','theater','hospital','library']:
        subprocess.run([sys.executable,__file__,venue],check=True)
    sys.exit(0)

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
    page.on("console",lambda msg: print(msg.text[:240],flush=True) if msg.type=="error" else None)
    page.set_default_timeout(90000)
    for name in sys.argv[1:]:
        style='nationallibrary' if name=='library' else name
        page.evaluate("document.querySelectorAll('.m-close').forEach(b=>b.click())")
        result = page.evaluate("""type=>{
          if(SofiaWalk.active)UI.exitFirstPerson();
          const {game:g,renderer:r}=__sn;
          for(let i=12;i<82;i++)for(let j=12;j<82;j++){
            if(g.canPlace(type,i,j,true)!==true)continue;
            const b=g.place(type,i,j,true,true).b;b.state='idle';
            const e=r.entranceOf(b);
            if(!e)throw new Error('No entrance for '+type);
            Object.assign(Sofia3D.cam,{tx:e.ax,tz:e.ay});
            UI.enterFirstPerson();
            if(SofiaWalk.entrance?.b===b)return e.style;
            UI.exitFirstPerson();
          }
        }""", name)
        assert result == style, (name,result)
        print(style,'found',flush=True)
        page.click('#walk-door')
        page.wait_for_function('SofiaWalk.room?.venue && SofiaWalk.room.age>.65')
        page.wait_for_function("""Venues.roster(SofiaWalk.room.entry.style).every(p=>
          SofiaActorAssets.person(p.seed,'summer',true)?.skinned)""")
        page.screenshot(path=OUT/f'{name}-entry.png')
        page.evaluate('SofiaWalk.manual(1)')
        page.wait_for_function('SofiaWalk.room.y<.22')
        page.evaluate('SofiaWalk.manual(0)')

        action=page.locator('#shop-visit button')
        action.click()
        page.wait_for_function('SofiaWalk.room.order && SofiaWalk.room.age-SofiaWalk.room.order.start>2.7')
        if name not in ('hospital','library'):
            assert page.evaluate('ApartmentMusic.mode')==('jazz' if name=='ndk' else 'guitar')
        page.screenshot(path=OUT/f'{name}-active.png')
        action.click()
        page.wait_for_function('!SofiaWalk.room.order&&!ApartmentMusic.mode')
        page.click('#walk-door')
        page.wait_for_function('SofiaWalk.active&&!SofiaWalk.room&&!SofiaWalk.pose.recoveryFailed')
        assert not page.evaluate('Sofia3D.diag.fault')
        assert not errors,errors[:3]
        print(style,'visited',flush=True)
    browser.close()
