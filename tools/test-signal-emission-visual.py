#!/usr/bin/env python3
"""Visual contract for the colored traffic-signal lens emission marker.

The city shader is compiled twice in one WebGL context and rendered over the
same frozen scene: once with the marker branch removed, and once as shipped.
This catches both lens color regressions and accidental changes to other
materials without comparing frames from different simulations/contexts.
"""
import argparse
import asyncio
import functools
import http.server
import json
import pathlib
import re
import shutil
import tempfile
import threading
from PIL import Image
from playwright.async_api import async_playwright

ROOT = next(parent for parent in pathlib.Path(__file__).resolve().parents if (parent / 'game' / 'index.html').exists())
BRANCH = re.compile(
    r"\s*/\* Only the unique active traffic-signal marker replaces the warm glow\. \*/\s*"
    r"if \(uActor > 0\.5 && emission >= 3\.4 && emission < 3\.6\) \{\s*"
    r"vec3 signalColor = vCol / max\(max\(vCol\.r, vCol\.g\), max\(vCol\.b, 0\.001\)\);\s*"
    r"c = vCol \* sh \+ signalColor \* \(uNight \* 0\.65\);\s*\}"
)

# Test-only program replacement hook, injected into a temporary copy of the
# game. It uses renderer-owned shader/GL objects, never changes shipped code.
HOOK = r'''      /* test-only same-context city fragment replacement */
      window.__snSwapCityFragment = fs => {
        const next=link(VERT,fs), attrs={pos:'aPos',nrm:'aNrm',col:'aCol',em:'aEm'};
        for(const [key,name] of Object.entries(attrs)){
          if(gl.getAttribLocation(next,name)!==loc[key]){gl.deleteProgram(next);throw Error('attribute layout mismatch '+name);}
        }
        const nextLoc={
          mvp:gl.getUniformLocation(next,'uMVP'),sun:gl.getUniformLocation(next,'uSun'),sunCol:gl.getUniformLocation(next,'uSunCol'),sky:gl.getUniformLocation(next,'uSky'),
          ground:gl.getUniformLocation(next,'uGround'),eye:gl.getUniformLocation(next,'uEye'),flat:gl.getUniformLocation(next,'uFlat'),fogCol:gl.getUniformLocation(next,'uFogCol'),
          night:gl.getUniformLocation(next,'uNight'),lightVP:gl.getUniformLocation(next,'uLightVP'),shadow:gl.getUniformLocation(next,'uShadow'),shadowOn:gl.getUniformLocation(next,'uShadowOn'),
          shadowTexel:gl.getUniformLocation(next,'uShadowTexel'),fogK:gl.getUniformLocation(next,'uFogK'),snow:gl.getUniformLocation(next,'uSnow'),wet:gl.getUniformLocation(next,'uWet'),
          brick:gl.getUniformLocation(next,'uBrick'),stone:gl.getUniformLocation(next,'uStone'),tile:gl.getUniformLocation(next,'uTile'),bump:gl.getUniformLocation(next,'uBump'),
          actor:gl.getUniformLocation(next,'uActor'),alpha:gl.getUniformLocation(next,'uAlpha'),pos:gl.getAttribLocation(next,'aPos'),nrm:gl.getAttribLocation(next,'aNrm'),
          col:gl.getAttribLocation(next,'aCol'),em:gl.getAttribLocation(next,'aEm')
        };
        const old=prog;prog=next;loc=nextLoc;if(old)gl.deleteProgram(old);
      };
'''

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

def parse_frag(source):
    match = re.search(r"const FRAG = `([\s\S]*?)`;", source)
    if not match:
        raise AssertionError('city FRAG source not found')
    return match.group(1)

def prepare_copy(game_dir, temp_dir):
    site = temp_dir / 'game'
    shutil.copytree(game_dir, site)
    path = site / 'js/render3d.js'
    source = path.read_text()
    branch_matches = list(BRANCH.finditer(source))
    if len(branch_matches) != 1:
        raise AssertionError(f'expected exactly one guarded signal branch; found {len(branch_matches)}')
    if source.count('lit[i]?3.5:0') != 1:
        raise AssertionError('expected 3.5 emission only on active signal lenses')
    if source.count('uActor > 0.5 && emission >= 3.4 && emission < 3.6') != 1:
        raise AssertionError('signal sentinel guard is missing or duplicated')
    original_frag = parse_frag(source)
    control_frag, count = BRANCH.subn('', original_frag, count=1)
    if count != 1:
        raise AssertionError('could not derive legacy warm-emission control shader')
    # Freeze only the render copy's sky phase, so shader-only A/B pixels match.
    source, n = re.subn(r'const tsec = performance\.now\(\) \* \.001;', 'const tsec = 17.0;', source, count=1)
    if n != 1 and 'const tsec = 17.0;' not in source:
        raise AssertionError('sky-time fixture anchor changed')
    if '__snSwapCityFragment' not in source:
        anchor = '      try {\n        depthProg = link(DEPTH_VERT, DEPTH_FRAG);'
        if source.count(anchor) != 1:
            raise AssertionError('renderer initialization hook anchor changed')
        source = source.replace(anchor, HOOK + anchor, 1)
    path.write_text(source)
    return site, control_frag, parse_frag(source)

def rgb_sample(image, point, radius=3):
    x, y = round(point['x']), round(point['y'])
    if radius > x or x >= image.width-radius or radius > y or y >= image.height-radius:
        raise AssertionError(f'lens sample outside image: {point}, size={image.size}')
    pixels = list(image.crop((x-radius,y-radius,x+radius+1,y+radius+1)).getdata())
    return tuple(round(sum(c[i] for c in pixels)/len(pixels)) for i in range(3))

def is_signal_hue(state, color):
    r,g,b = color
    if state == 'red': return r > 1.8*g and r > 1.8*b
    if state == 'amber': return r > 1.1*g and g > 1.3*b
    return g > 1.4*r and g > 1.3*b

def verify_pair(original_path, candidate_path, points, active_index, state, signal_points, target_bounds, compare_non_signal):
    original = Image.open(original_path).convert('RGB')
    candidate = Image.open(candidate_path).convert('RGB')
    if original.size != candidate.size:
        raise AssertionError('A/B frame dimensions differ')
    samples = [rgb_sample(candidate,p) for p in points]
    active = samples[active_index]
    off = [samples[i] for i in range(3) if i != active_index]
    if not is_signal_hue(state,active):
        raise AssertionError(f'{state} active lens hue incorrect: samples={samples}')
    if sum(active)/3 <= max(sum(c)/3 for c in off)*2.2:
        raise AssertionError(f'{state} active lens is not bright over inactive lenses: {samples}')
    if not compare_non_signal:
        return {'candidateLensRGB':samples,'active':active}
    # Mask the near target assembly and 5px around every other currently lit
    # lens. Compare every remaining direct-mode pixel exactly.
    l,t,r,b = target_bounds
    pa,pb=original.load(),candidate.load();changed=[]
    for y in range(original.height):
        for x in range(original.width):
            target = l<=x<=r and t<=y<=b
            other_lens = any((x-round(p['x']))**2+(y-round(p['y']))**2<=25 for p in signal_points)
            if not target and not other_lens and pa[x,y]!=pb[x,y]:
                changed.append((x,y,pa[x,y],pb[x,y]))
                if len(changed)>=5: break
        if len(changed)>=5: break
    if changed:
        raise AssertionError(f'non-signal direct pixels changed: {changed}')
    return {'candidateLensRGB':samples,'active':active,'nonSignalPixels':'exact match'}

async def run(game_dir, output):
    output.mkdir(parents=True,exist_ok=True)
    errors=[];results={}
    with tempfile.TemporaryDirectory(prefix='sofia-signal-') as td:
        site,control_frag,candidate_frag=prepare_copy(game_dir,pathlib.Path(td))
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(site)))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            async with async_playwright() as p:
                browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
                try:
                    context=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
                    await context.add_init_script("(()=>{let s=4271;Math.random=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296}})()")
                    page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                    base=f'http://127.0.0.1:{server.server_port}/'
                    await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
                    await page.goto(base,wait_until='domcontentloaded')
                    await page.wait_for_function('!!window.__sn',timeout=60000)
                    await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
                    await page.evaluate("""()=>{__sn.game.tick=()=>{};__sn.Trams.update=()=>{};__sn.renderer.update=()=>{};if(Drivers.update)Drivers.update=()=>{};document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();if(Sofia3D.firstPerson)__sn.UI.exitFirstPerson();if(Sofia3D.running)__sn.UI.close3D();}""")
                    target=await page.evaluate("""()=>{const hs=Drivers.signals.flatMap(s=>(s.heads||[]).map(h=>({x:h.x,y:h.y,dx:h.dx,dy:h.dy})));hs.sort((a,b)=>Math.hypot(a.x-24,a.y-32)-Math.hypot(b.x-24,b.y-32));const h=hs[0];if(!h)throw Error('no mapped signal head');return {...h,sx:h.x-h.dx*.35,sy:h.y-h.dy*.35};}""")
                    # This is a shader-only A/B test. The automatic graphics watchdog
                    # may alter the post pass, bump detail or render scale between
                    # captures on slow hosts. Fix the graphics tier for both variants;
                    # the graded/direct modes and exact pixel comparison remain explicit.
                    await page.evaluate("""q=>{Sofia3D.quality='high';if(!__sn.UI.open3D())throw Error('WebGL scene failed');Sofia3D.setTarget(q.sx,q.sy);}""",target)
                    await page.wait_for_timeout(350)
                    await page.evaluate("""()=>{__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('first-person camera unavailable');}""")
                    await page.wait_for_timeout(350)
                    await page.evaluate("""q=>{const w=Sofia3D.walkPose,d=Math.atan2(q.x-w.x,-(q.y-w.y))-w.heading,turn=Math.atan2(Math.sin(d),Math.cos(d));SofiaWalk.look(turn/.004,-37.5);const update=Sofia3D.updateFirstPerson;for(let i=0;i<160;i++)update(.05);Sofia3D.updateFirstPerson=()=>{};}""",target)
                    await page.evaluate("""async()=>{let prev='',same=0,n=0;while(same<3&&n++<120){await new Promise(requestAnimationFrame);const c=Sofia3D.counts,v=JSON.stringify([c.street,c.city,c.instanced,c.traffic,c.crowd,Sofia3D.walkPose]);same=v===prev?same+1:0;prev=v;}if(same<3)throw Error('renderer did not stabilize');}""")
                    stable=await page.evaluate("""()=>({diag:Sofia3D.diag,counts:Sofia3D.counts})""")
                    if not stable['diag']['ok'] or stable['diag']['fault'] or stable['diag']['logs'] or not stable['diag']['glver'].startswith('WebGL 1.0'):
                        raise AssertionError(stable['diag'])
                    world_before=await page.evaluate("""()=>JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,pop:__sn.game.pop,cars:Drivers.fleet.map(c=>[c.id,c.s,c.v]),trams:Trams.list().map(t=>[t.id,t.x,t.y])})""")
                    for mode,post in [('graded',True),('direct',False)]:
                        await page.evaluate('v=>{Sofia3D.post=v;Sofia3D.ssao=v;}',post)
                        for period,turn in [('day',350),('night',150)]:
                            for state,target_p in [('green',.20),('amber',.43),('red',.72)]:
                                setup=await page.evaluate("""q=>{const g=__sn.game,s=Drivers.signals.find(s=>(s.heads||[]).some(h=>Math.abs(h.x-q.x)<1e-8&&Math.abs(h.y-q.y)<1e-8)),h=s.heads.find(h=>Math.abs(h.x-q.x)<1e-8&&Math.abs(h.y-q.y)<1e-8),off=Math.abs(h.dx*s.dx+h.dy*s.dy)>.707?0:.5;g.t=q.turn;g.vt=((q.targetP-off)*16-s.offset+160)%16;const phase=Drivers.phase(s,h.dx,h.dy,g.vt),points=[.357,.315,.273].map(y=>Sofia3D.project(q.x-h.dx*.039,y,q.y-h.dy*.039)),signalPoints=[];for(const sig of Drivers.signals)for(const head of sig.heads||[]){const ph=Drivers.phase(sig,head.dx,head.dy,g.vt),nx=-head.dx,nz=-head.dy;for(let i=0;i<3;i++)if(ph[['red','amber','green'][i]]){const pt=Sofia3D.project(head.x+nx*.039,.245+.136-.024-i*.042,head.y+nz*.039);if(pt&&pt.x>=0&&pt.y>=0&&pt.x<innerWidth&&pt.y<innerHeight)signalPoints.push(pt);}}return{phase,points,signalPoints};}""",{'x':target['x'],'y':target['y'],'turn':turn,'targetP':target_p})
                                if not setup['phase'][state]: raise AssertionError((mode,period,state,setup['phase']))
                                pair={}
                                for name,fragment in [('control',control_frag),('candidate',candidate_frag)]:
                                    await page.evaluate('f=>window.__snSwapCityFragment(f)',fragment)
                                    await page.wait_for_timeout(100)
                                    await page.evaluate('''async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)}''')
                                    diag=await page.evaluate('''()=>({diag:Sofia3D.diag,counts:Sofia3D.counts})''')
                                    if not diag['diag']['ok'] or diag['diag']['fault'] or diag['diag']['logs']:
                                        raise AssertionError((mode,period,state,name,diag['diag']))
                                    image=output/f'{mode}-{period}-{state}-{name}.png'
                                    await page.locator('#gl3d').screenshot(path=str(image))
                                    pair[name]=image
                                # target assembly rectangle, derived from the three actual projected lens centers.
                                pts=setup['points'];target_bounds=(round(min(p['x'] for p in pts)-100),round(min(p['y'] for p in pts)-70),round(max(p['x'] for p in pts)+100),round(max(p['y'] for p in pts)+70))
                                index={'red':0,'amber':1,'green':2}[state]
                                key=f'{mode}/{period}/{state}'
                                results[key]=verify_pair(pair['control'],pair['candidate'],setup['points'],index,state,setup['signalPoints'],target_bounds,mode=='direct')
                    world_after=await page.evaluate("""()=>JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,pop:__sn.game.pop,cars:Drivers.fleet.map(c=>[c.id,c.s,c.v]),trams:Trams.list().map(t=>[t.id,t.x,t.y])})""")
                    if world_before!=world_after:raise AssertionError('shader-only comparison changed world or actor state')
                    if errors:raise AssertionError(errors)
                    (output/'report.json').write_text(json.dumps({'diag':stable['diag'],'results':results,'errors':errors},indent=2))
                    await context.close()
                finally:
                    await browser.close()
        finally:
            server.shutdown();server.server_close()
    print(json.dumps(results,indent=2))

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--game-dir',type=pathlib.Path,default=ROOT/'game',help='optional isolated game tree for local candidate testing')
    parser.add_argument('--output',type=pathlib.Path,default=ROOT/'dist/visual/signal-emission')
    args=parser.parse_args()
    asyncio.run(run(args.game_dir.resolve(),args.output.resolve()))

if __name__=='__main__':main()
