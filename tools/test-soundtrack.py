"""Decode the packaged recordings through the game's two playback slots."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page()
    page.goto((root/'game/index.html').as_uri())
    page.evaluate('''() => {
      if(Music.started)Music.stop();
      Music.started=true;
      Music.on=true;
      Music.slots=[Music.makeSlot(),Music.makeSlot()];
      Music.active=0;
    }''')
    for track,weather,day in [('market-horo','clear',True),('garden-steps','rain',True),('last-tram','clear',False)]:
        result = page.evaluate('''([id,weather,day])=>{
          Music.mood=weather; Music.day=day;
          const track=TRACKS.find(t=>t.id===id);
          const score=Music.score(track);
          Music.recent=TRACKS.filter(t=>t!==track).map(t=>t.id);
          Music.playNext(800);
          return [Music.playing.id,score];
        }''',[track,weather,day])
        assert result==[track,3],result
        page.wait_for_function('''()=>{const a=Music.slots[Music.active].el;
          return !Music.fadeTimer && a.duration>120 && !a.paused && a.readyState>=3 &&
            a.volume===Music.volume && Music.slots[1-Music.active].el.paused}''',timeout=12000)
        before=page.evaluate('Music.slots[Music.active].el.currentTime')
        page.wait_for_timeout(500)
        after=page.evaluate('Music.slots[Music.active].el.currentTime')
        assert after>before,(track,before,after)
        print(track,after-before)
    browser.close()
