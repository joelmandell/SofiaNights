"""Play the packaged stereo originals and exercise room to street handoff in Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width':480, 'height':380})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**/*', lambda route: route.abort())
    page.goto((root/'game/index.html').as_uri(), timeout=90000)
    page.wait_for_function('!!window.__sn',timeout=90000)
    page.evaluate('''() => {
      __sn.game.soundOn = true;
      window.recordings = new Map();
      for(const mode of ['desk','jazz','guitar',null]){
        const button=document.createElement('button');
        button.id='stereo-'+(mode||'off');
        button.style='position:fixed;top:10px;left:'+(20+100*recordings.size)+'px;z-index:9999999';
        button.innerText=mode||'Off';
        button.onclick=()=>{
          ApartmentMusic.play(mode);
          recordings.set(mode,Music.foreground);
        };
        recordings.set(mode,null);
        document.body.appendChild(button);
      }
    }''')
    page.click('#stereo-off')
    city = 'Music.slots[Music.active].el'
    page.wait_for_function(f'!{city}.paused && {city}.readyState>=3')
    for mode in ('jazz','desk','jazz','guitar'):
        page.click('#stereo-'+mode)
        page.wait_for_function('''mode=>{
          const el=Music.foreground;
          return el && el.src.endsWith('apartment-'+mode+'.ogg') && el.readyState>=3 &&
            el.duration>120 && el.loop && el.volume===Music.volume && !el.paused &&
            el.currentTime>.25 && Object.values(Music.beds).every(b=>b.paused) && Music.slots.every(s=>s.el.paused) &&
            [...recordings.values()].every(r=>!r || r===el || r.paused);
        }''',arg=mode)
        print(mode,page.evaluate('Music.foreground.duration'))
        if mode=='desk':
            page.evaluate('Music.setEnabled(false)')
            assert page.evaluate('Music.foreground.paused')
            page.evaluate('Music.setEnabled(true)')
            page.wait_for_function('!Music.foreground.paused')
            page.evaluate('''() => {
              Object.defineProperty(document,'hidden',{value:true,configurable:true});
              document.dispatchEvent(new Event('visibilitychange'));
            }''')
            assert page.evaluate('Music.foreground.paused')
            page.evaluate('''() => {
              delete document.hidden;
              document.dispatchEvent(new Event('visibilitychange'));
            }''')
            page.wait_for_function('!Music.foreground.paused')
    page.click('#stereo-off')
    page.wait_for_function(f'!Music.foreground && !{city}.paused && {city}.volume===Music.volume')
    assert page.evaluate('[...recordings.values()].every(r=>!r || r.paused)')
    assert not errors,errors
    browser.close()
