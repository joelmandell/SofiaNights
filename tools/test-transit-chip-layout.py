import asyncio,functools,http.server,json,pathlib,threading
from playwright.async_api import async_playwright
root=pathlib.Path.cwd();out=root/'dist/transit-chip-visual';out.mkdir(parents=True,exist_ok=True);report={'errors':[],'layouts':[]}
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
async def main():
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'game')));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 try:
  async with async_playwright() as p:
   browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
   try:
    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
    async def offline(route):
     if route.request.url.startswith(base):await route.continue_()
     else:await route.abort()
    await ctx.route('**/*',offline);pg=await ctx.new_page();pg.on('pageerror',lambda e:report['errors'].append(str(e)))
    await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
    await pg.goto(base,wait_until='domcontentloaded');await pg.wait_for_function('!!window.__sn',timeout=60000);await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
    await pg.evaluate("""()=>{SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(Sofia3D.running)__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();SofiaGeo.on=true;Steps.on=true;__sn.UI.refreshWalk();__sn.UI.refreshSteps();}""")
    for w,h in [(320,700),(430,900),(900,430)]:
     await pg.set_viewport_size({'width':w,'height':h})
     for lang in ['en','bg']:
      for safe in [0,24]:
       await pg.evaluate("""({lang,safe})=>{LANG=lang;document.documentElement.style.setProperty('--safe-t',safe+'px');__sn.UI.refreshLiveTrams();__sn.UI.refreshWalk();__sn.UI.refreshSteps();}""",{'lang':lang,'safe':safe})
       await pg.wait_for_timeout(120)
       state=await pg.evaluate("""()=>{const ids=['weather-chip','tram-chip','walk-chip','steps-chip'];let els=ids.map(id=>document.getElementById(id));let buttons=[...document.querySelectorAll('#side-buttons button')].filter(e=>e.offsetWidth&&e.offsetHeight);let rect=e=>{let r=e.getBoundingClientRect();return {id:e.id,l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,text:e.innerText,hit:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')?.id}};let boxes=els.map(rect),nav=buttons.map(rect),dock=rect(document.getElementById('dock'));let overlap=(a,b)=>a.l<b.r-.1&&a.r>b.l+.1&&a.t<b.b-.1&&a.b>b.t+.1;let conflicts=[];for(let i=0;i<boxes.length;i++){for(let j=i+1;j<boxes.length;j++)if(overlap(boxes[i],boxes[j]))conflicts.push([boxes[i].id,boxes[j].id]);for(let q of nav)if(overlap(boxes[i],q))conflicts.push([boxes[i].id,q.id]);if(overlap(boxes[i],dock))conflicts.push([boxes[i].id,'dock']);}const getTarget=SofiaGeo.targetPlace;for(const place of PLACES){SofiaGeo.targetPlace=()=>place;__sn.UI.refreshWalk();if(overlap(rect(els[2]),rect(els[3])))conflicts.push(['walk-chip',place.id,'steps-chip']);}SofiaGeo.targetPlace=getTarget;__sn.UI.refreshWalk();return {boxes,conflicts,viewport:{w:innerWidth,h:innerHeight}};}""")
       state.update({'lang':lang,'safeTop':safe});report['layouts'].append(state)
       if w==320 and lang=='bg' and safe==24:await pg.screenshot(path=str(out/'layout-320-bg.png'))
       if w==900 and lang=='bg' and safe==24:await pg.screenshot(path=str(out/'layout-900-bg.png'))
       assert not state['conflicts'],state
       assert all(x['l']>=0 and x['r']<=w and x['hit']==x['id'] for x in state['boxes']),state
      # The chip uses the same localized arrival labels as the touch panel.
      hint=await pg.evaluate("""()=>{
        const chip=document.getElementById('tram-chip');
        chip.focus();
        UI.refreshLiveTrams();
        const title=chip.title,aria=chip.getAttribute('aria-label');
        UI.openTrams();
        const labels=[...document.querySelectorAll('.transit-platform .tram-stop:first-of-type')].map(e=>e.getAttribute('aria-label'));
        return {title,aria,labels};
      }""")
      assert hint['labels'] and all(label in hint['title'] and label in hint['aria'] for label in hint['labels']),hint
      toggle=pg.locator('.traffic-toggle')
      assert await toggle.get_attribute('aria-pressed')=='false'
      await toggle.click()
      assert await toggle.get_attribute('aria-pressed')=='true'
      assert await pg.locator('#traffic-overlay').evaluate("e=>!e.hidden&&getComputedStyle(e).pointerEvents==='none'")
      await pg.locator('.stop-inspector summary').first.click()
      await pg.wait_for_timeout(200)
      assert await pg.locator('.stop-inspector[open]').count()==1
      assert await pg.evaluate("""()=>[...document.querySelectorAll('.modal,.tram-stop,.stop-inspector')].every(e=>e.scrollWidth<=e.clientWidth+1)&&
       [...document.querySelectorAll('.stop-inspector summary,.traffic-toggle')].every(e=>e.getBoundingClientRect().height>=44)""")
      await pg.screenshot(path=str(out/f'stops-{w}-{lang}.png'))
      # Feed age and estimates must update without losing the open stop.
      await pg.evaluate("""()=>{
       const ui=__sn.UI, original=SofiaLive.status;
       SofiaLive.status=()=>({...original.call(SofiaLive),source:'mixed',feedAt:Date.now()-37000});
       const summary=document.querySelector('.stop-inspector[open] summary');
       const at=Trams.nextAt;
       Trams.nextAt=(...args)=>{const r=at.apply(Trams,args);return r?{...r,eta:[{num:'TEST',seconds:45,live:false}]}:r;};
       summary.focus();
       ui.transitPanel.due=0;
       ui.refreshLiveTrams();
       SofiaLive.status=original;
       Trams.nextAt=at;
       if(!document.querySelector(".transit-arrivals").textContent.includes("TEST"))throw Error("arrival did not refresh");
       if(!document.querySelector('.transit-status').textContent.includes(T('transit_age',{n:37})))throw Error('age did not refresh');
       if(document.activeElement!==summary)throw Error('replaced active stop inspector');
       if(!document.activeElement.matches('.stop-inspector[open] summary'))throw Error('lost stop focus');
      }""")
      await pg.locator('.modal .row-actions [data-i="0"]').click()
      assert await pg.locator('.stop-inspector[open]').count()==1
      assert await toggle.get_attribute('aria-pressed')=='true'
      await toggle.click()
      assert await pg.locator('#traffic-overlay').evaluate('e=>e.hidden')
      await pg.locator('.m-close').click()
      assert await pg.evaluate('()=>{__sn.UI.refreshLiveTrams();return !__sn.UI.transitPanel}')
    report['diag']=await pg.evaluate('({fault:Sofia3D.diag.fault,running:Sofia3D.running})');assert not report['errors'] and not report['diag']['fault'];await ctx.close()
   finally:await browser.close()
 finally:server.shutdown();(out/'layout-report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps(report,indent=2))
asyncio.run(main())
