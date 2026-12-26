"""Measure the live first-person output in Web Audio after a real unlock gesture."""
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    p=browser.new_page(viewport={'width':880,'height':530})
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' and 'Error:' in msg.text else None)
    p.route('https://**/*',lambda route:route.abort())
    p.goto((Path(__file__).resolve().parents[1]/'game/index.html').as_uri())
    p.wait_for_function('!!window.__sn?.game')
    p.mouse.click(10,10)
    p.evaluate("""()=>{
      document.querySelectorAll('.m-close').forEach(b=>b.click());
      if(!Sofia3D.running)UI.open3D(true);
      SFX.setEnabled(true);
      UI.enterFirstPerson();
      window.meter=SFX.ctx.createAnalyser();
      SFX.master.connect(meter);
    }""")
    p.wait_for_function('StreetAudio.stats().voices>0')
    p.wait_for_timeout(1200)
    print(p.evaluate('StreetAudio.stats()'))
    assert p.evaluate("""()=>{
      const a=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(a);
      return a.some(v=>Math.abs(v)>.00001)&&a.every(Number.isFinite);
    }""")
    p.evaluate('UI.exitFirstPerson()')
    p.wait_for_function('!StreetAudio.stats().voices&&!StreetAudio.stats().events')
    assert not errors,errors[:3]
    browser.close()
