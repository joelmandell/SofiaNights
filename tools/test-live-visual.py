#!/usr/bin/env python3
"""Focused controlled Chromium capture of production live/sim handoffs.

This supplements, but does not replace, device/GPU visual review. It uses
SwiftShader, an offline feed, and the actual production owners/renderers.
"""
import asyncio, functools, http.server, json, pathlib, threading
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'/'live-handoff-visual'
SEED="""() => {let s=90421;Math.random=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};}"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def main():
    OUT.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    report={'engine':'Chromium SwiftShader WebGL 1','scenes':{},'errors':[],'issues':[]}
    browser=None
    try:
      async with async_playwright() as p:
        browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
        await ctx.add_init_script('('+SEED+')()')
        async def offline(route):
          if route.request.url.startswith(url): await route.continue_()
          else: await route.abort()
        await ctx.route('**/*',offline)
        pg=await ctx.new_page()
        pg.on('pageerror',lambda e:report['errors'].append(str(e)))
        pg.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.wait_for_function('!!window.__sn',timeout=60000)
        await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
        await pg.wait_for_timeout(300)
        setup=await pg.evaluate("""() => {
          SofiaLive.stop();
          if(Sofia3D.running)__sn.UI.close3D();
          if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');
          document.querySelectorAll('.modal-back').forEach(e=>e.remove());
          __sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
          const buses=Drivers.visibleBuses.filter(b=>b.source!=='live'&&b.source!=='stale'&&b.kind==='bus');
          const bus=buses.find(b=>Number.isFinite(b.x)&&Number.isFinite(b.y))||buses[0];
          const trams=Trams.list().filter(t=>t.source==='sim');
          const tram=trams.find(t=>Number.isFinite(t.x)&&Number.isFinite(t.y));
          if(!bus||!tram)throw Error('no simulated road and tram fallback to hand off');
          const route=TRAM_ROUTES.find(r=>String(r.num)===String(tram.num));
          if(!route)throw Error('no source route for simulated tram');
          const now=Date.now();window.__liveVisualNow=now;
          const realNow=Date.now.bind(Date);window.__liveVisualRealNow=realNow;
          Date.now=()=>window.__liveVisualNow;
          
          SofiaLive.HANDOFF_MS=5000;
          const bearing=(dx,dy)=>(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
          const busPose=Drivers.placeBus(bus),busNum=String(bus.num);let busRow=null,busTarget=null;
          for(let d=1.4;d<=8&&!busRow;d+=.3){
            const s=Math.max(0,Math.min(bus.r.len,bus.s+d*(bus.dir||1))),p=Drivers.placeBus({...bus,s});
            const row={id:'bus:visual-'+busNum,kind:'bus',num:busNum,routeId:'A'+busNum,lineKnown:true,
              x:p.x,y:p.y,bearing:bearing(p.ux??Math.cos(p.ang),p.uy??Math.sin(p.ang)),speed:4,stopped:false,observedAt:now,source:'live',color:'#2f7a4f'};
            if(SofiaLive.canPresent(row,null)){busRow=row;busTarget={x:p.x,y:p.y};}
          }
          if(!busRow)throw Error('no clear live bus pose along the simulated service');
          const tramRow={id:'tram:visual-'+tram.num,kind:'tram',num:String(tram.num),routeId:route.id,lineKnown:true,
            x:tram.x,y:tram.y,bearing:bearing(tram.dx,tram.dy),speed:3,stopped:false,observedAt:now,source:'live',color:tram.color};
          const focus=(x,y)=>Object.assign(Sofia3D.cam,{tx:x,tz:y,ty:.2,dist:8,pitch:Math.PI/4,yaw:Math.PI/6});
          window.__liveVisual={busRow,tramRow,busNum,tramNum:String(tram.num),focus,
            initial:{bus:{x:busPose.x,y:busPose.y},tram:{x:tram.x,y:tram.y}},targets:{bus:busTarget,tram:{x:tram.x,y:tram.y}},
            apply(rows,coverage,at){if(!SofiaLive.stage({rows,coverage:new Set(coverage),feedAt:at},at))throw Error('feed rejected as old');Trams.update(0);},
            advance(ms){window.__liveVisualNow+=ms;}};
          return {busNum,tramNum:String(tram.num),busPose:{x:busPose.x,y:busPose.y},busTarget,tramPose:{x:tram.x,y:tram.y},tramRoute:route.id};
        }""")
        print('Fixtures:',json.dumps(setup))
        await pg.evaluate("""() => __liveVisual.apply([__liveVisual.busRow,__liveVisual.tramRow],['bus','tram'],__liveVisualNow)""")
        async def frame(name,focus,phase):
          await pg.evaluate('([x,y])=>__liveVisual.focus(x,y)',focus)
          await pg.wait_for_timeout(250)
          state=await pg.evaluate("""(phase)=>{
            __sn.UI.refreshLiveTrams();
            const bus=Drivers.visibleBuses.find(b=>String(b.num)===__liveVisual.busNum&&b.kind==='bus');
            const tram=Trams.list().find(t=>String(t.num)===__liveVisual.tramNum);
            return {phase,bus:bus&&{source:bus.source,opacity:Drivers.busOpacity(bus),x:Drivers.placeBus(bus).x,y:Drivers.placeBus(bus).y},
              tram:tram&&{source:tram.source,opacity:tram.handoffOpacity??1,x:tram.x,y:tram.y},
              status:SofiaLive.status(),chip:document.querySelector('#tram-chip')?.getAttribute('aria-label'),trackPending:SofiaLive.tracks.get(__liveVisual.busRow.id)?.pending||false,
              diag:Sofia3D.diag,gl:Sofia3D.diag?.fault||null};
          }""",phase)
          assert state['diag'] and not state['gl'],f'{name}: WebGL fault {state["gl"]}'
          traffic=state['diag'].get('traffic') or {}
          state['fadeVertices']=traffic.get('fadeVertices',0)
          state.pop('diag',None)
          if state.get('phase')=='to-sim' and state.get('status',{}).get('source')=='stale':
            state['staleChipClaimsLive']=bool(state.get('chip') and 'live' in state['chip'].lower())
            if state['staleChipClaimsLive'] and 'stale chip is labeled live' not in report['issues']:
              report['issues'].append('stale chip is labeled live')
          await pg.screenshot(path=str(OUT/(name+'.png')))
          await pg.locator('#gl3d').screenshot(path=str(OUT/(name+'-canvas.png')))
          report['scenes'][name]=state
          (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
          return state

        # During incoming transition each simulated representation is the
        # sole visible actor and must use its production smooth-alpha path.
        await pg.evaluate('()=>__liveVisual.advance(1200)')
        busMid=await frame('01-road-incoming-mid',[setup['busPose']['x'],setup['busPose']['y']],'to-live')
        await pg.evaluate('()=>__liveVisual.advance(1200)')
        tramMid=await frame('02-tram-incoming-mid',[setup['tramPose']['x'],setup['tramPose']['y']],'to-live')
        assert busMid['bus'] and 0<busMid['bus']['opacity']<1,'road fallback did not fade through production busOpacity'
        assert tramMid['tram'] and tramMid['tram']['source']=='sim' and 0<tramMid['tram']['opacity']<1,'tram fallback did not fade through production 3D alpha path'
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)&&SofiaLive.canPresent(__liveVisual.tramRow,null)',timeout=45000)
        await pg.evaluate('()=>__liveVisual.advance(6000)')
        liveTarget=await pg.evaluate('()=>__liveVisual.targets.bus')
        state=await frame('03-live-sources',[liveTarget['x'],liveTarget['y']],'live')
        assert state['status']['source'] in ('live','mixed'),'accepted live labels did not report live/mixed'
        assert state['bus'] and state['bus']['source']=='live','road source label did not reach live'
        assert state['tram'] and state['tram']['source']=='live','tram source label did not reach live'

        # Expire the source through its actual freshness path, inspect the
        # truthful stale pose/fade, then interrupt it with a fresh report.
        await pg.evaluate("""() => {__liveVisual.advance(SofiaLive.MAX_AGE+1);SofiaLive.status();}""")
        await pg.evaluate("""() => __liveVisual.advance(2100)""")
        staleTarget=await pg.evaluate('()=>__liveVisual.targets.tram')
        stale=await frame('04-stale-exit-mid',[staleTarget['x'],staleTarget['y']],'to-sim')
        assert stale['status']['source']=='stale','expired feed was not labeled stale in adapter status'
        assert stale['tram'] and stale['tram']['source']=='stale' and 0<stale['tram']['opacity']<1,'stale tram did not fade smoothly toward simulation'
        nextAt=await pg.evaluate('()=>__liveVisualNow+1')
        await pg.evaluate("""at=>{const b={...__liveVisual.busRow,observedAt:at},t={...__liveVisual.tramRow,observedAt:at};__liveVisual.apply([b,t],['bus','tram'],at)}""",nextAt)
        await pg.evaluate('()=>__liveVisual.advance(2500)')
        comeback=await frame('05-reappearance-interrupt',[liveTarget['x'],liveTarget['y']],'to-live-again')
        assert comeback['status']['source'] in ('sim','mixed','live'),'invalid reappearance source label'
        assert comeback['bus'] and comeback['bus']['source']!='stale','reappearing road actor retained stale label'
        # Actors keep moving during screenshots; never force an occupied fix.
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)&&SofiaLive.canPresent(__liveVisual.tramRow,null)',timeout=45000)
        await pg.evaluate('()=>__liveVisual.advance(6000)')
        final=await frame('06-reappearance-complete',[staleTarget['x'],staleTarget['y']],'live-again')
        assert final['bus'] and final['bus']['source']=='live' and final['tram'] and final['tram']['source']=='live','reappearance did not restore live sources'
        assert not report['errors'],f'browser or shader errors: {report["errors"]}'
        (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print('Controlled live handoff captures:',OUT)
        print(json.dumps({k:v for k,v in report.items() if k!='scenes'},indent=2))
        await browser.close();browser=None
    finally:
      if browser: await browser.close()
      server.shutdown()

if __name__=='__main__': asyncio.run(main())
