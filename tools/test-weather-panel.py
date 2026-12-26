"""Check source timestamps and opt-out across an offline browser reload."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / 'dist/visual/weather-panel'
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    page = browser.new_page(viewport={'width':390,'height':844},locale='en-US')
    page.route('https://**/*',lambda route:route.abort())
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    def ready():
        page.wait_for_function('!!window.__sn?.game&&!document.querySelector("#loading")',timeout=90000)
        page.evaluate("""() => {
          document.querySelectorAll('.modal-back').forEach(e=>e.remove());UI.modals=0;
          if(Sofia3D.running)UI.close3D();
        }""")
    page.goto((root/'game/index.html').as_uri())
    ready()
    page.evaluate("""() => {
      __sn.game.weather='rain';
      SofiaWeather.ingest({timezone:'Europe/Sofia',utc_offset_seconds:7200,current:{time:Math.floor(Date.now()/1000)-900,temperature_2m:4,
        is_day:0,wind_speed_10m:14,weather_code:71}});
      UI.openWeather()
    }""")
    panel=page.locator('.modal-back').last
    assert panel.inner_text().count('UTC')==2
    local=page.evaluate("new Date(__sn.game.liveWeather.at+7200000).toISOString().slice(0,16).replace('T',' ')")
    assert 'EUROPE/SOFIA '+local in panel.inner_text()
    assert '14 km/h' in panel.inner_text()
    page.screenshot(animations='disabled',path=out/'source.png')
    panel.locator('.wx-follow input').uncheck()
    assert page.evaluate("!SofiaWeather.due()&&__sn.game.weather==='rain'")
    assert 'UTC' not in panel.inner_text()
    page.reload()
    ready()
    assert page.evaluate("!__sn.game.followSofiaWeather&&__sn.game.weather==='rain'")
    page.evaluate('UI.openWeather()')
    page.screenshot(animations='disabled',path=out/'simulated.png')
    panel.locator('.wx-follow input').check()
    assert page.evaluate("__sn.game.weather==='snow'")
    page.evaluate("""() => {
      document.querySelector('.m-close').click();
      __sn.game.liveWeather.at-=4*3600000;
      UI.openWeather()
    }""")
    assert page.evaluate("__sn.game.weather==='rain'")
    assert '4°C' in panel.locator('.wx-status').first.inner_text()
    page.screenshot(animations='disabled',path=out/'stale.png')
    assert not errors,errors
    browser.close()
