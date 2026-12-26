#!/usr/bin/env python3
"""Exercise the actual starter bakery queue and the walking HUD in an isolated browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/building-visits'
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
    page.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      const {game:g,renderer:r}=__sn,b=g.buildings.find(b=>b.type==='bakery'),e=r.entranceOf(b);
      Object.assign(Sofia3D.cam,{tx:e.x-.22,tz:e.y,ty:.15,dist:1.04,pitch:.16,yaw:-1.18});
      // One local pedestrian, no scripted destination or arrival.
      window.guest=r.makePed(e.ax+e.ux*.26,e.ay+e.uy*.26);
      guest.tourist=false;guest.dest=null;
      r.peds=[guest];r._nextBakery=null;r._bakeryCheck=0;
    }""")
    for state in ['queue', 'inside']:
        page.wait_for_function('s=>guest.state===s&&guest.dest?.type==="bakery"', arg=state, timeout=60000)
        if state == 'inside':
            page.wait_for_function('guest.doorTrip && __sn.game.vt-guest.doorTrip.start>guest.doorTrip.duration-.64')
            assert page.evaluate('guest.dest.queue.length===0')
        page.screenshot(path=OUT / f'customer-{state}.png')
    for name, style in [('panel', 'security'), ('bakery', 'bakery'), ('oldhouse', 'notice')]:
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
        if style == 'security':
            page.wait_for_function("!!SofiaActorAssets.registry.pedestrian(0,'summer')")
        page.wait_for_timeout(800)
        page.screenshot(path=OUT / f'{style}.png')
        page.evaluate('SofiaWalk.manual(1)')
        page.wait_for_function('SofiaWalk.room.y<.34')
        page.evaluate('SofiaWalk.manual(0);SofiaWalk.look(-65,6)')
        page.wait_for_timeout(800)
        page.screenshot(path=OUT / f'{style}-near.png')
        page.locator('#walk-door').click(timeout=30000)
        assert page.evaluate('SofiaWalk.active&&!SofiaWalk.room&&!SofiaWalk.pose.recoveryFailed&&!Sofia3D.diag?.fault')
        print(style, 'entered, moved, returned', flush=True)
    assert not errors, errors
    browser.close()
