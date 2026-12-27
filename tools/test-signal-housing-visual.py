"""Same-context A/B test for signal housing self-depth and transparent overdraw."""
import asyncio, functools, http.server, json, os, pathlib, threading
from PIL import Image
from playwright.async_api import async_playwright
BASE=pathlib.Path(__file__).resolve().parents[1]
GAME=pathlib.Path(os.environ.get('SOFIA_GAME_ROOT',BASE/'game'))
OUT=pathlib.Path(os.environ.get('SOFIA_SIGNAL_OUT',BASE/'dist/visual/signal-housing'))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
async def frames(page,n=4):
 for _ in range(n): await page.evaluate('''()=>new Promise(requestAnimationFrame)''')
def pixel(im,p,radius=2):
 x,y=round(p['x']),round(p['y']);c=list(im.crop((x-radius,y-radius,x+radius+1,y+radius+1)).getdata())
 return [round(sum(v[i] for v in c)/len(c)) for i in range(3)]
def green_hue(c): return c[1]>1.35*c[0] and c[1]>1.2*c[2]
def frame_diff(a,b,roi):
 aa,bb=a.convert('RGB'),b.convert('RGB');pa,pb=aa.load(),bb.load();changed=0;roi_changed=0
 l,t,r,bt=roi
 for y in range(aa.height):
  for x in range(aa.width):
   if pa[x,y]!=pb[x,y]:
    changed+=1
    if l<=x<=r and t<=y<=bt:roi_changed+=1
 return {'allPixels':changed,'housingRoiPixels':roi_changed,'totalPixels':aa.width*aa.height}
async def main():
 OUT.mkdir(parents=True,exist_ok=True)
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(GAME)))
 threading.Thread(target=srv.serve_forever,daemon=True).start();result={'modes':{},'errors':[]}
 async with async_playwright() as p:
  browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
  await ctx.add_init_script("(()=>{let s=4271;Math.random=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296}})()")
  await ctx.add_init_script("""(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){const gl=original.call(this,type,...args);if(gl&&type==='webgl'&&!gl.__signalTestWrapped){window.__signalTestGl=gl;window.__signalDraws=[];window.__signalCleanupStates=[];window.__signalTrace=false;window.__signalFrozenTimes=[];const state=()=>({depthFunc:gl.getParameter(gl.DEPTH_FUNC),depthWrite:gl.getParameter(gl.DEPTH_WRITEMASK),colorMask:Array.from(gl.getParameter(gl.COLOR_WRITEMASK)),blend:gl.isEnabled(gl.BLEND)});const draw=gl.drawArrays.bind(gl);gl.drawArrays=function(mode,first,count){if(window.__signalTrace)window.__signalDraws.push({mode,first,count,...state()});return draw(mode,first,count)};const disable=gl.disable.bind(gl);gl.disable=function(cap){disable(cap);if(window.__signalTrace&&cap===gl.BLEND)window.__signalCleanupStates.push(state())};const names=new WeakMap(),getLocation=gl.getUniformLocation.bind(gl),set1f=gl.uniform1f.bind(gl);gl.getUniformLocation=function(program,name){const location=getLocation(program,name);if(location)names.set(location,name);return location};gl.uniform1f=function(location,value){if(names.get(location)==='uTime'){window.__signalFrozenTimes.push(1.234567);value=1.234567}return set1f(location,value)};gl.__signalTimeFrozen=true;gl.__signalTestWrapped=true}return gl}})()""")
  # External observations can expire between the two render passes even
  # when simulation updates are frozen. Use only bundled city data here.
  await ctx.route('**/*',lambda route: route.continue_() if route.request.url.startswith(f'http://127.0.0.1:{srv.server_port}/') else route.abort())
  page=await ctx.new_page();page.on('pageerror',lambda e:result['errors'].append(str(e)))
  await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
  await page.goto(f'http://127.0.0.1:{srv.server_port}/',wait_until='domcontentloaded');await page.wait_for_function('!!window.__sn',timeout=60000);await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
  assert await page.evaluate('Sofia3D.signalSelfDepthPrepass===true'), 'production signal housing self-depth must default on'
  await page.evaluate("""()=>{document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};__sn.game.tick=()=>{};TransitCalendar.sync=()=>{};OuterTransit.tick=()=>{};Trams.update=()=>{};__sn.renderer.update=()=>{};if(Drivers.update)Drivers.update=()=>{};}""")
  site=await page.evaluate("""()=>{const r=__sn.renderer,rad=WorldScale.walkingRadius,h=Drivers.signals.flatMap(s=>s.heads||[]).find(q=>Math.abs(q.x-23.935318701466493)<1e-8&&Math.abs(q.y-31.30752506395269)<1e-8);if(!h)throw Error('fixed signal missing');const x=h.x-h.dx*.26,y=h.y-h.dy*.26;if(!r.walkableDisc(x,y,rad)||!r.walkPropDisc(x,y,rad)||r.onCarriageway(x,y)||r.onTrack(x,y)||r.vehicleAt(x,y,rad))throw Error('signal approach is unsafe');return{h,x,y,rad};}""")
  if not await page.evaluate("""q=>{if(!__sn.UI.open3D())return false;Sofia3D.setTarget(q.x,q.y);return true;}""",site):raise AssertionError('WebGL scene failed')
  await page.wait_for_timeout(350)
  await page.evaluate("""()=>{__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('first-person unavailable');}""")
  await page.wait_for_timeout(350)
  await page.evaluate("""q=>{const w=Sofia3D.walkPose,d=Math.atan2(q.h.x-w.x,-(q.h.y-w.y))-w.heading,turn=Math.atan2(Math.sin(d),Math.cos(d));SofiaWalk.look(turn/.004,0)}""",site)
  # Heading advances on bounded simulation ticks. A slow software renderer
  # can spend the entire wall-clock delay drawing just one frame.
  await page.wait_for_function("""q=>{
    const w=Sofia3D.walkPose;
    if(!w)return false;
    const d=Math.atan2(q.h.x-w.x,-(q.h.y-w.y))-w.heading;
    return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.001;
  }""",arg=site,timeout=30000)
  aim=await page.evaluate("""q=>{const rect=document.querySelector('#gl3d').getBoundingClientRect(),pts=[];for(let pitch=-.55;pitch<=.6501;pitch+=.05){SofiaWalk.recenter();SofiaWalk.look(0,(pitch-.05)/.004);Sofia3D.updateFirstPerson(0);const pt=Sofia3D.project(q.h.x-q.h.dx*.039,.273,q.h.y-q.h.dy*.039);if(pt)pts.push({pitch,pt});}const valid=pts.filter(q=>q.pt.y>2&&q.pt.y<rect.height-2);if(!valid.length)throw Error('signal lens did not project vertically into canvas: '+JSON.stringify({rect:rect.toJSON(),pts}));valid.sort((a,b)=>Math.abs(a.pt.y-rect.height*.52)-Math.abs(b.pt.y-rect.height*.52));const best=valid[0];SofiaWalk.recenter();SofiaWalk.look(0,(best.pitch-.05)/.004);Sofia3D.updateFirstPerson(0);return{pitch:best.pitch,pt:best.pt,score:Math.abs(best.pt.y-rect.height*.52)};}""",site)
  await page.wait_for_timeout(100)
  points=await page.evaluate("""q=>{const h=q.h,nx=-h.dx,nz=-h.dy;return{lens:Sofia3D.project(h.x+nx*.039,.273,h.y+nz*.039),body:Sofia3D.project(h.x+nx*.034-nz*.023,.313,h.y+nz*.034+nx*.023)};}""",site)
  result.update({'site':site,'aim':aim,'points':points,'renderer':await page.evaluate('''()=>Sofia3D.diag''')})
  world_before=await page.evaluate("""()=>JSON.stringify({turn:__sn.game.turn,resources:__sn.game.res,pop:__sn.game.pop,cars:Drivers.fleet.map(c=>[c.id,c.s,c.v]),trams:Trams.list().map(t=>[t.id,t.x,t.y])})""")
  for period,turn in [('day',350),('night',150)]:
   clock=await page.evaluate("""q=>{const g=__sn.game,s=Drivers.signals.find(s=>(s.heads||[]).some(a=>Math.abs(a.x-q.x)<1e-8&&Math.abs(a.y-q.y)<1e-8)),a=s.heads.find(a=>Math.abs(a.x-q.x)<1e-8&&Math.abs(a.y-q.y)<1e-8);g.t=q.turn;for(let t=0;t<16;t+=.05){g.vt=t;if(Drivers.phase(s,a.dx,a.dy,g.vt).green)return {vt:t};}throw Error('green phase not found');}""",{'x':site['h']['x'],'y':site['h']['y'],'turn':turn})
   for mode,post in [('graded',True),('direct',False)]:
    await page.evaluate('v=>{Sofia3D.post=v;Sofia3D.ssao=v;}',post);await frames(page)
    captures={}
    for prepass,label in [(False,'no-prepass'),(True,'self-prepass')]:
     await page.evaluate('v=>{Sofia3D.signalSelfDepthPrepass=v;window.__signalDraws=[];window.__signalFrozenTimes=[];window.__signalTrace=true;}',prepass);await frames(page,5);await page.evaluate('window.__signalTrace=false')
     stats=await page.evaluate('''()=>({diag:Sofia3D.diag,tramway:Sofia3D.tramway,pose:Sofia3D.walkPose,environment:{weather:__sn.game.weather,dayTime:__sn.game.dayTime(),night:__sn.game.nightFactor()},cleanup:__signalCleanupStates.slice(),draws:__signalDraws.slice(),frozenTimes:__signalFrozenTimes.slice()})''')
     if stats['diag']['fault'] or stats['diag']['logs'] or stats['diag']['rung']!=0 or not stats['diag']['glver'].startswith('WebGL 1.0'):raise AssertionError((period,mode,label,stats['diag']))
     fade=stats['tramway']['signalFade'];assert fade and len(fade)==1 and abs(fade[0]['opacity']-.4691648)<1e-8,(period,mode,label,fade)
     lensStats=stats['tramway']['signalLensStats'];assert lensStats['lit']>0 and lensStats['markers']==lensStats['lit'],(period,mode,label,lensStats)
     shadow=fade[0]['shadowCoverage'];assert 0<=shadow<=1 and abs(shadow-int(fade[0]['opacity']*32)/32)<1e-9,(period,mode,label,shadow,fade)
     if prepass:
      pairs=[(a,b) for a,b in zip(stats['draws'],stats['draws'][1:]) if a['count']==fade[0]['vertices'] and a['depthFunc']==513 and a['depthWrite'] and a['colorMask']==[False]*4 and b['count']==fade[0]['vertices'] and b['depthFunc']==515 and not b['depthWrite'] and b['colorMask']==[True]*4]
      assert pairs,(period,mode,label,'signal self-depth prepass/color draw missing',stats['draws'])
     else:
      assert any(d['count']==fade[0]['vertices'] and d['depthFunc']==515 and not d['depthWrite'] for d in stats['draws']),(period,mode,label,'non-prepass transparent color draw missing',stats['draws'])
     assert any(s['depthWrite'] is True and s['depthFunc']==513 and s['blend'] is False and s['colorMask']==[True]*4 for s in stats['cleanup']),(period,mode,label,'GL state not restored after fade',stats['cleanup'])
     # The camera smooths its pose on RAF. Reproject only after the settling
     # frames above, immediately before capture, so the lens sample uses the
     # same camera matrix as the image on hosted SwiftShader runs.
     sample_points=await page.evaluate("""q=>{const h=q.h,nx=-h.dx,nz=-h.dy;return{lens:Sofia3D.project(h.x+nx*.039,.273,h.y+nz*.039),body:Sofia3D.project(h.x+nx*.034-nz*.023,.313,h.y+nz*.034+nx*.023)};}""",site)
     path=OUT/f'self-depth-{period}-{mode}-{label}.png';await page.locator('#gl3d').screenshot(path=str(path));im=Image.open(path).convert('RGB')
     lens=pixel(im,sample_points['lens']);body=pixel(im,sample_points['body']);assert green_hue(lens),(period,mode,label,lens,sample_points,aim)
     captures[label]={'path':str(path),'lens':lens,'lensPoint':sample_points['lens'],'body':body,'fade':fade,'shadow':shadow,'environment':stats['environment'],'diag':stats['diag'],'cleanup':stats['cleanup'],'frozenTimes':stats['frozenTimes']}
    assert all(captures[label]['frozenTimes'] and all(abs(t-1.234567)<1e-12 for t in captures[label]['frozenTimes']) for label in ('no-prepass','self-prepass')),(period,mode,'presentation time was not frozen',captures)
    assert captures['no-prepass']['lens']==captures['self-prepass']['lens'],(period,mode,'prepass changed lens pixel',captures)
    assert captures['no-prepass']['shadow']==captures['self-prepass']['shadow'],(period,mode,'prepass changed shadow coverage',captures)
    assert captures['no-prepass']['environment']==captures['self-prepass']['environment'],(period,mode,'environment drifted during paired capture',captures)
    box=(round(points['body']['x']-110),round(points['body']['y']-160),round(points['body']['x']+110),round(points['body']['y']+160))
    captures['difference']=frame_diff(Image.open(captures['no-prepass']['path']),Image.open(captures['self-prepass']['path']),box)
    result['modes'][mode+'/'+period]=captures
  world_after=await page.evaluate("""()=>JSON.stringify({turn:__sn.game.turn,resources:__sn.game.res,pop:__sn.game.pop,cars:Drivers.fleet.map(c=>[c.id,c.s,c.v]),trams:Trams.list().map(t=>[t.id,t.x,t.y])})""")
  before,after=map(json.loads,(world_before,world_after))
  changed=[key for key in before if before[key]!=after.get(key)]
  assert world_before==world_after,f'view/shader toggle changed simulation or actor identities: {changed}'
  assert not result['errors'],result['errors']
  await ctx.close();await browser.close()
 srv.shutdown();srv.server_close()
 compact={k:{'difference':v['difference'],'lens':{n:v[n]['lens'] for n in ('no-prepass','self-prepass')},'body':{n:v[n]['body'] for n in ('no-prepass','self-prepass')},'alpha':v['self-prepass']['fade'][0]['opacity'],'cleanup':v['self-prepass']['cleanup']} for k,v in result['modes'].items()}
 (OUT/'self-depth-report.json').write_text(json.dumps(result,indent=2));print(json.dumps({'diag':result['renderer'],'site':site,'aim':aim,'points':points,'modes':compact,'errors':result['errors']},indent=2))
asyncio.run(main())
