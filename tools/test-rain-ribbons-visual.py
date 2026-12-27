#!/usr/bin/env python3
"""Exercise the depth-tested WebGL rain pass in graded/direct and fallback views."""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'visual'/'rain-ribbons'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

HOOK=r'''(()=>{
  const P=WebGLRenderingContext.prototype, shaderText=new WeakMap(), rainShader=new WeakSet(), programShaders=new WeakMap(), rainProgram=new WeakSet(), rainColor=new WeakSet();
  const shaderSource=P.shaderSource,attach=P.attachShader,uniform=P.getUniformLocation,u4=P.uniform4f,draw=P.drawArrays,upload=P.bufferData,read=P.readPixels;
  P.shaderSource=function(s,src){shaderText.set(s,src);return shaderSource.call(this,s,src);};
  P.attachShader=function(p,s){const r=attach.call(this,p,s),src=shaderText.get(s)||'';if(src.includes('attribute vec3 p')||src.includes('uniform vec4 c')){rainShader.add(s);let set=programShaders.get(p);if(!set)programShaders.set(p,set=new Set());set.add(src.includes('uniform vec4 c')?'fragment':'vertex');if(set.has('fragment')&&set.has('vertex'))rainProgram.add(p);}return r;};
  P.getUniformLocation=function(p,n){const q=uniform.call(this,p,n);if(q&&n==='c'&&rainProgram.has(p))rainColor.add(q);return q;};
  P.uniform4f=function(q,r,g,b,a){if(rainColor.has(q))window.__rainAlpha=a;return u4.call(this,q,r,g,b,a);};
  P.bufferData=function(target,data,usage){const p=this.getParameter(this.CURRENT_PROGRAM);if(target===this.ARRAY_BUFFER&&rainProgram.has(p)&&data instanceof Float32Array&&data.length>=18){window.__rainWind={dx:(data[0]+data[3]-data[6]-data[15])*.5,dz:(data[2]+data[5]-data[8]-data[17])*.5};}if(window.__rainDepthProbeOnce&&target===this.ARRAY_BUFFER&&rainProgram.has(p)&&data instanceof Float32Array){const q=window.__rainDepthQuad,forced=new Float32Array(data.length);for(let i=0;i<forced.length;i++)forced[i]=q[i%18];window.__rainDepthBefore=new Uint8Array(this.drawingBufferWidth*this.drawingBufferHeight*4);window.__rainPreReadError=this.getError();read.call(this,0,0,this.drawingBufferWidth,this.drawingBufferHeight,this.RGBA,this.UNSIGNED_BYTE,window.__rainDepthBefore);window.__rainDepthBeforeError=this.getError();window.__rainDepthProbeOnce=false;window.__rainDepthPending=true;return upload.call(this,target,forced,usage);}return upload.call(this,target,data,usage);};
  P.drawArrays=function(mode,first,count){const p=this.getParameter(this.CURRENT_PROGRAM),isRain=rainProgram.has(p),priorError=isRain?this.getError():0;if(isRain){window.__rainCalls=(window.__rainCalls||0)+1;window.__rainLast={mode,count,alpha:window.__rainAlpha,blend:this.isEnabled(this.BLEND),depth:this.isEnabled(this.DEPTH_TEST),depthMask:this.getParameter(this.DEPTH_WRITEMASK),priorError};}const result=draw.call(this,mode,first,count);if(isRain){window.__rainLast.drawError=this.getError();}if(isRain&&window.__rainDepthPending){const after=new Uint8Array(this.drawingBufferWidth*this.drawingBufferHeight*4);read.call(this,0,0,this.drawingBufferWidth,this.drawingBufferHeight,this.RGBA,this.UNSIGNED_BYTE,after);let sum=0;for(let i=0;i<after.length;i++)sum+=Math.abs(after[i]-window.__rainDepthBefore[i]);window.__rainDepthDiff={sum,beforeError:window.__rainDepthBeforeError,afterError:this.getError()};window.__rainDepthPending=false;}return result;};
})()'''

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    report={'cases':{},'errors':[]}
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}/'
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            try:
                for capability in ('instanced','no-instancing'):
                    errors=[]
                    ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
                    await ctx.add_init_script(HOOK)
                    if capability=='no-instancing':
                        await ctx.add_init_script("(()=>{const g=WebGLRenderingContext.prototype.getExtension;WebGLRenderingContext.prototype.getExtension=function(n){return n==='ANGLE_instanced_arrays'?null:g.call(this,n)}})()")
                    async def offline(route):
                        if route.request.url.startswith(base):await route.continue_()
                        else:await route.abort()
                    await ctx.route('**/*',offline)
                    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                    page.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
                    await page.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
                    await page.goto(base,wait_until='domcontentloaded')
                    await page.wait_for_function('!!window.__sn',timeout=60000)
                    await page.wait_for_function("!document.getElementById('loading')",timeout=30000)
                    await page.evaluate('''()=>{SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');document.querySelectorAll('.modal-back').forEach(e=>e.remove());__sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.game.weather='clear';Object.assign(Sofia3D.cam,{tx:48,tz:48,ty:.2,dist:12,pitch:.52,yaw:.55,persp:false});window.__world=JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,buildings:__sn.game.buildings.map(b=>[b.id,b.type,b.x,b.y])});}''')
                    await page.wait_for_function('Sofia3D.diag&&Sofia3D.diag.ok',timeout=30000)
                    await page.wait_for_timeout(350)
                    clear=await page.evaluate('window.__rainCalls||0')
                    assert clear==0,{'capability':capability,'clearRainDraws':clear}
                    await page.evaluate("()=>{window.__rainCalls=0;window.__rainLast=null;__sn.game.weather='storm';for(let i=0;i<200;i++)__sn.game.advanceEnvironment(.1);}")
                    await page.wait_for_function('window.__rainCalls>0',timeout=10000)
                    await page.wait_for_timeout(250)
                    storm=await page.evaluate('''()=>({calls:window.__rainCalls,last:window.__rainLast,atmosphere:__sn.game.environment.atmosphere,diag:{fault:Sofia3D.diag.fault,instanced:Sofia3D.diag.instanced,gl:Sofia3D.diag.glver},unchanged:window.__world===JSON.stringify({turn:__sn.game.turn,res:__sn.game.res,buildings:__sn.game.buildings.map(b=>[b.id,b.type,b.x,b.y])})})''')
                    assert storm['diag']['fault'] is None and storm['last'],(capability,storm)
                    expected=min(1100,round(620*storm['atmosphere']['rain']+800*storm['atmosphere']['storm']))*6
                    assert storm['last']['mode']==4 and storm['last']['count']==expected, (capability,storm)
                    assert abs(storm['last']['alpha']-(.27*storm['atmosphere']['rain']+.34*storm['atmosphere']['storm']))<1e-6 and storm['last']['blend'] and storm['last']['depth'] and not storm['last']['depthMask'],(capability,storm)
                    assert storm['unchanged'],(capability,storm)
                    if capability=='no-instancing':assert storm['diag']['instanced'] is False,storm
                    await page.screenshot(path=str(OUT/f'{capability}-overview-storm.png'))
                    report['cases'][capability]={'clearDraws':clear,**storm,'errors':errors}
                    if capability=='instanced':
                        await page.evaluate('''()=>{window.__rainCalls=0;window.__rainLast=null;Sofia3D.post=false;__sn.game.weather='rain';for(let i=0;i<200;i++)__sn.game.advanceEnvironment(.1);}''')
                        await page.wait_for_function('window.__rainCalls>0',timeout=10000);await page.wait_for_timeout(200)
                        direct=await page.evaluate('''()=>({calls:window.__rainCalls,last:window.__rainLast,fault:Sofia3D.diag.fault})''')
                        assert direct['last']['mode']==4 and direct['last']['count']==620*6 and abs(direct['last']['alpha']-.27)<1e-3 and direct['fault'] is None,direct
                        await page.screenshot(path=str(OUT/'instanced-overview-direct-rain.png'))
                        await page.evaluate('''()=>{Sofia3D.post=true;__sn.UI.close3D();if(!__sn.UI.open3D(true))throw Error('WebGL reopen failed');__sn.UI.closeSheet();__sn.UI.cancelBuild();__sn.UI.enterFirstPerson();if(!Sofia3D.firstPerson)throw Error('first-person entry failed');__sn.game.weather='storm';for(let i=0;i<200;i++)__sn.game.advanceEnvironment(.1);window.__rainCalls=0;window.__rainLast=null;}''')
                        await page.wait_for_function('Sofia3D.diag&&Sofia3D.diag.ok&&window.__rainCalls>0',timeout=30000)
                        fp=await page.evaluate('''()=>({calls:window.__rainCalls,last:window.__rainLast,fault:Sofia3D.diag.fault,walking:Sofia3D.firstPerson})''')
                        assert fp['walking'] and fp['fault'] is None and fp['last']['count']==800*6 and fp['last']['depth'] and fp['last']['blend'],fp
                        wind=await page.evaluate('''async()=>{const g=__sn.game,advance=g.advanceEnvironment;g.advanceEnvironment=()=>{};g.environment.windMps=0;window.__rainWind=null;await new Promise(r=>setTimeout(r,120));const calm=window.__rainWind;g.environment.windMps=18;window.__rainWind=null;await new Promise(r=>setTimeout(r,120));const strong=window.__rainWind;g.advanceEnvironment=advance;return {calm,strong};}''')
                        assert wind['calm'] and wind['strong'] and abs(wind['strong']['dx'])>abs(wind['calm']['dx'])*5,wind
                        report['windEffect']=wind

                        # Walking can open facing an empty street. Face a solid starter
                        # home with enough distance for the near quad to clear its facade.
                        target=await page.evaluate('''()=>{
                          const eye=SofiaWalk.pose;
                          const targets=__sn.game.buildings
                            .filter(b=>b.type==='townhouse'||b.type==='oldhouse')
                            .map(b=>{
                              const x=b.x+b.w/2,z=b.y+b.h/2,dx=x-eye.x,dz=z-eye.y;
                              return {type:b.type,x,z,distance:Math.hypot(dx,dz),heading:Math.atan2(dx,-dz)};
                            }).filter(t=>t.distance>1.8).sort((a,b)=>a.distance-b.distance);
                          if(!targets.length)throw Error('no solid depth-control building');
                          const t=targets[0];
                          SofiaWalk.look((t.heading-eye.heading)/(.004*eye.sensitivity),0);
                          return t;
                        }''')
                        await page.wait_for_function('t=>Math.cos(SofiaWalk.pose.heading-t.heading)>.99999',arg=target,timeout=10000)
                        await page.screenshot(path=str(OUT/'instanced-first-person-storm.png'))
                        fixture=await page.evaluate('''t=>{
                          const projected=Sofia3D.project(t.x,.12,t.z);
                          if(!(projected&&projected.x>5&&projected.x<425&&projected.y>5&&projected.y<895))
                            throw Error('no visible depth-control building');
                          const target=[t.x,.12,t.z],eye=[SofiaWalk.pose.x,SofiaWalk.pose.height,SofiaWalk.pose.y];
                          const d=eye.map((v,i)=>v-target[i]),m=Math.hypot(...d),unit=d.map(v=>v/m);
                          const front=target.map((v,i)=>v+unit[i]*Math.min(2,m*.5));
                          const cam=Sofia3D.cam,vx=cam.tx-eye[0],vz=cam.tz-eye[2],vl=Math.hypot(vx,vz)||1,rx=-vz/vl,rz=vx/vl;
                          const quad=p=>{
                            const y=p[1]+.12,lo=p[1]-.14,h=.008,lx=p[0]-rx*h,lz=p[2]-rz*h,rrx=p[0]+rx*h,rrz=p[2]+rz*h;
                            return [lx,y,lz,rrx,y,rrz,rrx,lo,rrz,lx,y,lz,rrx,lo,rrz,lx,lo,lz];
                          };
                          return {target:quad(target),front:quad(front),projected};
                        }''',target)
                        report['depthTarget']={**target,'projected':fixture['projected']}
                        async def depth_probe(which):
                            await page.evaluate("q=>{window.__rainDepthQuad=q;window.__rainDepthDiff=null;window.__rainDepthProbeOnce=true}",fixture[which])
                            await page.wait_for_function('window.__rainDepthDiff!==null',timeout=10000)
                            return await page.evaluate('({...window.__rainDepthDiff,preReadError:window.__rainPreReadError})')
                        behind=await depth_probe('target');front=await depth_probe('front')
                        assert behind['sum']==0 and behind['beforeError']==0 and behind['afterError']==0,behind
                        assert front['sum']>100 and front['beforeError']==0 and front['afterError']==0,front
                        report['depthControl']={'behind':behind,'inFront':front}
                        report['cases']['directRain']=direct;report['cases']['firstPerson']=fp
                        # Three repeated stop/reopen cycles must dispose and recreate the pass.
                        cycles=[]
                        for _ in range(3):
                            deletion=await page.evaluate('''()=>{const gl=document.querySelector('#gl3d').getContext('webgl'),dp=gl.deleteProgram,db=gl.deleteBuffer;let programs=0,buffers=0;gl.deleteProgram=function(...a){programs++;return dp.apply(this,a)};gl.deleteBuffer=function(...a){buffers++;return db.apply(this,a)};const before=JSON.stringify({turn:__sn.game.turn,res:__sn.game.res});__sn.UI.close3D();const stopped=!Sofia3D.running&&!Sofia3D.firstPerson;const reopened=__sn.UI.open3D(true);return {programs,buffers,stopped,reopened,before};}''')
                            await page.wait_for_function('Sofia3D.diag&&Sofia3D.diag.ok',timeout=30000);await page.wait_for_timeout(250)
                            settled=await page.evaluate('''before=>({fault:Sofia3D.diag.fault,weather:__sn.game.weather,unchanged:before===JSON.stringify({turn:__sn.game.turn,res:__sn.game.res})})''',deletion['before'])
                            assert deletion['programs']>=1 and deletion['buffers']>=1 and deletion['stopped'] and deletion['reopened'] and settled['fault'] is None and settled['weather']=='storm' and settled['unchanged'],(deletion,settled)
                            cycles.append({'programsDeleted':deletion['programs'],'buffersDeleted':deletion['buffers'],**settled})
                        report['resourceCycles']=cycles
                    assert not errors,errors
                    await ctx.close()
            finally:await browser.close()
    finally:
        server.shutdown();(OUT/'report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))

asyncio.run(main())
