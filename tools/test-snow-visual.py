"""Render winter scenes on both WebGL paths and verify the snow draw state."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist/visual/snow'
OUT.mkdir(parents=True, exist_ok=True)

# Record depth and blending at the actual point draw, including GPU errors.
HOOK = """() => {
  const p=WebGLRenderingContext.prototype, draw=p.drawArrays;
  p.drawArrays=function(type,first,count){
    if(type!==this.POINTS)return draw.call(this,type,first,count);
    const pr=this.getParameter(this.CURRENT_PROGRAM),light=this.getUniformLocation(pr,'snowLight');
    if(!light)return draw.call(this,type,first,count);
    window.snowState={depth:this.isEnabled(this.DEPTH_TEST),blend:this.isEnabled(this.BLEND),
      write:this.getParameter(this.DEPTH_WRITEMASK),count,
      drift:[...this.getUniform(pr,this.getUniformLocation(pr,'snowDrift'))],
      weather:[...this.getUniform(pr,this.getUniformLocation(pr,'weather'))]};
    draw.call(this,type,first,count);
    snowState.error=this.getError();
  };
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    for fallback in [False, True]:
        p = browser.new_page(viewport={'width':960, 'height':590})
        p.set_default_timeout(90000)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.route('https://**/*',lambda route:route.abort())
        p.add_init_script('('+HOOK+')()')
        if fallback:
            p.add_init_script("""(()=>{
              const p=WebGLRenderingContext.prototype, ext=p.getExtension;
              p.getExtension=function(n){return n==='ANGLE_instanced_arrays'?null:ext.call(this,n)};
            })()""")
        p.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        p.goto((ROOT/'game/index.html').as_uri())
        p.wait_for_function('!!window.__sn?.game')
        p.evaluate("""()=>{
          SofiaLive.fleetPolicy='offline';SofiaLive.stop();SofiaWeather.refresh=()=>{};
          const g=__sn.game;g.liveWeather=null;g.t=3700;g.nightFactor=()=>0;g.weather='clear';
          for(let i=0;i<200;i++)g.advanceEnvironment(.1);
          if(!Sofia3D.running)UI.open3D(true);
          Object.assign(Sofia3D.cam,{tx:48,tz:47,ty:.2,dist:10,pitch:.52,yaw:.55,persp:false});
          window.prior=JSON.stringify([g.turn,g.res,g.buildings.map(b=>b.id)]);
        }""")
        p.wait_for_function('Sofia3D.diag?.ok && !document.getElementById("loading")')
        p.evaluate("document.querySelectorAll('.m-close').forEach(b=>b.click())")

        def capture(name):
            p.wait_for_timeout(650)
            img = OUT/(name+'.png')
            p.screenshot(path=img)
            assert not errors,errors[:3]
            assert p.evaluate("""()=>{const g=__sn.game;return !Sofia3D.diag.fault &&
                prior===JSON.stringify([g.turn,g.res,g.buildings.map(b=>b.id)])}""")
            print(name,p.evaluate('Sofia3D.diag.snow'),flush=True)
            return Image.open(img).convert('RGB')

        if fallback:
            assert not p.evaluate('Sofia3D.diag.instanced')
            p.evaluate('Sofia3D.post=false')
        else:
            clear=capture('clear')
            p.evaluate('''()=>{
              const g=__sn.game;
              SofiaWeather.ingest({current:{time:Math.floor(Date.now()/1000),temperature_2m:-1,
                weather_code:45,is_day:1,wind_speed_10m:5,snow_depth:.05}});
              for(let i=0;i<200;i++)g.advanceEnvironment(.1);
            }''')
            settled=capture('settled')
            assert p.evaluate("__sn.game.weather==='fog' && __sn.game.environment.snow>.9 && !Sofia3D.diag.snow.flakes")
            region=(50,100,900,360)
            assert ImageStat.Stat(settled.crop(region)).mean[2]>ImageStat.Stat(clear.crop(region)).mean[2]+20
            p.evaluate('__sn.game.liveWeather=null')
        assert p.evaluate('Sofia3D.diag.snow.flakes===0')
        p.evaluate("""()=>{
          const g=__sn.game;g.weather='snow';
          for(let i=0;i<200;i++)g.advanceEnvironment(.1);
        }""")
        p.wait_for_function('window.snowState && Sofia3D.diag.snow.flakes===3200')
        state = p.evaluate('snowState')
        assert state['depth'] and state['blend'] and not state['write'] and not state['error'],state
        assert state['count']==3200 and state['weather'][2]==1,state
        if fallback:
            capture('direct-no-instancing')
        else:
            snow=capture('overview')
            # Snow must turn the lawns and roofs paler over a substantial area.
            box=(50,100,900,360)
            delta=ImageChops.difference(clear.crop(box),snow.crop(box))
            assert ImageStat.Stat(delta).mean[2]>25
            assert ImageStat.Stat(snow.crop(box)).mean[2]>ImageStat.Stat(clear.crop(box)).mean[2]+20
            p.evaluate("UI.enterFirstPerson()")
            p.wait_for_function('Sofia3D.firstPerson')
            p.evaluate("document.querySelector('#walk-view').style.visibility='hidden'")
            capture('walking')
            # The shared wind clock now publishes a signed displacement vector.
            # weather.y is the motion scale, not elapsed horizontal travel.
            later=p.evaluate('snowState')
            assert later['weather'][0]>state['weather'][0]
            assert state['weather'][1]==later['weather'][1]==1
            dx,dz=(new-old for new,old in zip(later['drift'],state['drift']))
            assert dx>0 and dz<0, (state,later)  # wind from 252 degrees
            assert abs(dz/dx+0.32492)<.005, (dx,dz)
            p.evaluate("__sn.game.nightFactor=()=>1;SofiaWalk.setReducedMotion(true)")
            p.wait_for_function('window.snowState.weather[3]===1')
            capture('night')
            assert 0<p.evaluate('snowState.count')<1600
            assert abs(p.evaluate('snowState.weather[1]')-.24)<.001
        p.evaluate("""()=>{
          const g=__sn.game;g.weather='clear';
          for(let i=0;i<200;i++)g.advanceEnvironment(.1);
        }""")
        p.wait_for_function('Sofia3D.diag.snow.flakes===0')
        p.evaluate('UI.close3D()')
        assert not p.evaluate('Sofia3D.diag.snow.ready || Sofia3D.diag.snow.failed')
        assert not errors,errors
        p.close()
    browser.close()
