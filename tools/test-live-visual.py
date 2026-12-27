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
    report={'engine':'Chromium SwiftShader WebGL 1','scenes':{},'stages':{},'errors':[],'issues':[]}
    browser=None
    try:
      async with async_playwright() as p:
        browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=await browser.new_context(viewport={'width':430,'height':900},device_scale_factor=1,is_mobile=True,has_touch=True)
        await ctx.add_init_script('('+SEED+')()')
        # Screenshot encoding can take seconds under SwiftShader. Feed the
        # real RAF loops a shared 60 Hz clock so rendering time cannot turn
        # ten captures into minutes of movement under a frozen feed clock.
        await ctx.add_init_script("""(()=>{
          const raf=requestAnimationFrame.bind(window);
          let tick,last;
          window.requestAnimationFrame=fn=>raf(stamp=>{
            if(stamp!==last){
              tick=last===undefined?stamp:tick+1000/60;
              last=stamp;
            }
            fn(tick);
          });
        })()""")
        async def offline(route):
          if route.request.url.startswith(url): await route.continue_()
          else: await route.abort()
        await ctx.route('**/*',offline)
        pg=await ctx.new_page()
        pg.on('pageerror',lambda e:report['errors'].append(str(e)))
        pg.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to fetch' not in m.text else None)
        await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
        await pg.goto(url,wait_until='domcontentloaded')
        await pg.wait_for_function('!!window.__sn',timeout=60000)
        await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
        await pg.wait_for_timeout(300)
        setup=await pg.evaluate("""() => {
          SofiaLive.fleetPolicy='hybrid';SofiaLive.stop();
          if(Sofia3D.running)__sn.UI.close3D();
          if(!__sn.UI.open3D(true))throw Error('WebGL unavailable');
          document.querySelectorAll('.modal-back').forEach(e=>e.remove());
          __sn.UI.modals=0;__sn.UI.closeSheet();__sn.UI.cancelBuild();
          const buses=Drivers.visibleBuses.filter(b=>b.source!=='live'&&b.source!=='stale'&&b.kind==='bus');
          const trams=Trams.list().filter(t=>t.source==='sim');
          // Route 5 (TM25) has the longest isolated mapped run in the bundled
          // GTFS geometry; selecting it avoids the route-1/27 conflict found
          // in the dynamic fixture without moving or pausing any fleet actor.
          const route=TRAM_ROUTES.find(r=>r.id==='TM25'),tram=route&&trams.find(t=>String(t.num)===String(route.num));
          if(!buses.length||!tram)throw Error('fixture selection failed: road buses='+buses.length+', simulated trams='+trams.length+', route='+String(route?.id)+', matching tram='+String(!!tram));
          const now=Date.now();window.__liveVisualNow=now;
          const priorClearance=SofiaLive.clearance;window.__clearanceAudit=[];window.__occTrace=[];
          SofiaLive.setClearance((pose,previous)=>{if(window.__occTrace)window.__occTrace.length=0;const ok=priorClearance?priorClearance(pose,previous):true;if(!ok&&window.__clearanceAudit.length<60)window.__clearanceAudit.push({id:pose.id,kind:pose.kind,num:pose.num,pose:{x:pose.x,y:pose.y},sweepFrom:pose.sweepFrom||null,previous:previous||null,block:window.__liveOccupancyLastBlock||null,probes:window.__occTrace.slice(-12)});return ok;});
          const commitPending=SofiaLive.commitPending.bind(SofiaLive);window.__liveVisualCommitStats={commits:0};
          SofiaLive.commitPending=(now)=>{const committed=commitPending(now);if(committed)window.__liveVisualCommitStats.commits++;return committed;};
          const realNow=Date.now.bind(Date);window.__liveVisualRealNow=realNow;
          Date.now=()=>window.__liveVisualNow;
          
          SofiaLive.HANDOFF_MS=5000;
          const bearing=(dx,dy)=>(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
          let bus=null,busPose=null,busNum=null,busRow=null,busTarget=null,busGap=-Infinity;
          for(const candidate of buses){
            const pose=Drivers.placeBus(candidate),num=String(candidate.num);
            for(let d=4.5;d<=10;d+=.3){
              const s=Math.max(0,Math.min(candidate.r.len,candidate.s+d*(candidate.dir||1))),p=Drivers.placeBus({...candidate,s});
              const row={id:'bus:visual-'+num,kind:'bus',num,routeId:'A'+num,lineKnown:true,
                x:p.x,y:p.y,bearing:bearing(p.ux??Math.cos(p.ang),p.uy??Math.sin(p.ang)),speed:0,stopped:true,observedAt:now,source:'live',color:'#2f7a4f'};
              const swept={...row,sweepFrom:{x:pose.x,y:pose.y,ang:pose.ang}};
              if(!SofiaLive.canPresent(swept,pose))continue;
              const roads=Drivers.nearbyVehicles(p.x,p.y,4).filter(q=>!(q.actor?.source!=='live'&&q.kind==='bus'&&String(q.actor?.num)===num));
              const pedestrians=__sn.renderer.nearPeds(p.x,p.y,4).filter(q=>!q.gone&&q.state!=='inside');
              const rail=Trams.list().filter(t=>Number.isFinite(t.x)&&Math.hypot(t.x-p.x,t.y-p.y)<4);
              const gaps=[...roads.map(q=>Math.hypot(q.p.x-p.x,q.p.y-p.y)-Math.hypot(VehicleGeometry.size(q.kind).l,VehicleGeometry.size(q.kind).w)*.5),
                ...pedestrians.map(q=>Math.hypot(q.x-p.x,q.y-p.y)-.19),
                ...rail.map(q=>Math.hypot(q.x-p.x,q.y-p.y)-Math.hypot(VehicleGeometry.size('tram').l,VehicleGeometry.size('tram').w)*.5)];
              const gap=gaps.length?Math.min(...gaps):99;
              if(gap>busGap){bus=candidate;busPose=pose;busNum=num;busRow=row;busTarget={x:p.x,y:p.y};busGap=gap;}
            }
          }
          if(!busRow)throw Error('no clear live bus pose along any simulated service');
          let tramRow=null,tramTarget=null,tramGap=-Infinity;
          const routeDist=(x,y,routes)=>{let best=Infinity;for(const rr of routes)for(const path of rr.paths)for(let k=1;k<path.length;k++){
            const a=path[k-1],b=path[k],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l2));
            best=Math.min(best,Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t));}return best;};
          const otherRoutes=TRAM_ROUTES.filter(r=>r.id!==route.id);
          for(const path of route.paths)for(let k=1;k<path.length;k++){
            const a=path[k-1],b=path[k],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<.2)continue;
            const steps=Math.max(2,Math.ceil(len/.4));for(let j=1;j<steps;j++){
              const t=j/steps,x=a[0]+dx*t,y=a[1]+dy*t;if(x<1||x>95||y<1||y>95)continue;
              if(routeDist(x,y,otherRoutes)<1.1)continue;
              const br=bearing(dx,dy),rad=br*Math.PI/180,row={id:'tram:visual-'+tram.num,kind:'tram',num:String(tram.num),routeId:route.id,lineKnown:true,
                x,y,bearing:br,speed:0,stopped:true,observedAt:now,source:'live',color:tram.color};
              const fixed={...row,sweepFrom:{x,y,ang:Math.atan2(-Math.cos(rad),Math.sin(rad))}};
              // Same-line simulated departures remain active under partial coverage.
              // Choose the most isolated legal sample, including those siblings.
              const gap=Math.min(...trams.map(t=>Math.hypot(t.x-x,t.y-y)),
                ...Drivers.nearbyVehicles(x,y,5).map(q=>Math.hypot(q.p.x-x,q.p.y-y)));
              if(gap>tramGap&&SofiaLive.canPresent(fixed,fixed)){
                tramGap=gap;tramRow=row;tramTarget={x,y};
              }
            }
          }
          if(!tramRow)throw Error('no fully clear mapped rail pose for controlled live tram');
          // Read-only diagnostics: identify which real occupancy query rejects
          // a later swept pose; wrappers preserve every production return.
          window.__occFocus=busRow;
          const trace=x=>{if(window.__occTrace.length<300)window.__occTrace.push(x);};
          const nearRoad=Drivers.nearbyVehicles.bind(Drivers);
          Drivers.nearbyVehicles=(x,y,r)=>{const rows=nearRoad(x,y,r);if(Math.hypot(x-window.__occFocus.x,y-window.__occFocus.y)<1.8)trace({q:'road',x,y,r,rows:rows.map(v=>({kind:v.kind,actorKind:v.actor?.kind,num:v.actor?.num,source:v.actor?.source,x:v.p?.x,y:v.p?.y,ang:v.p?.ang}))});return rows;};
          const claim=Drivers.pedestrianClaimBlocksVehicle.bind(Drivers);
          Drivers.pedestrianClaimBlocksVehicle=(...args)=>{const blocked=claim(...args),pose=args[2];if(pose&&Math.hypot(pose.x-window.__occFocus.x,pose.y-window.__occFocus.y)<1.8)trace({q:'claim',blocked,x:pose.x,y:pose.y});return blocked;};
          const R=__sn.renderer,nearPeds=R.nearPeds.bind(R);
          R.nearPeds=(x,y,r,skip)=>{const rows=nearPeds(x,y,r,skip);if(Math.hypot(x-window.__occFocus.x,y-window.__occFocus.y)<1.8)trace({q:'ped',x,y,r,rows:rows.map(v=>({id:v.id,x:v.x,y:v.y,state:v.state,gone:v.gone}))});return rows;};
          const focus=(x,y)=>Object.assign(Sofia3D.cam,{tx:x,tz:y,ty:.2,dist:8,pitch:Math.PI/4,yaw:Math.PI/6});
          window.__liveVisual={busRow,tramRow,busNum,tramNum:String(tram.num),focus,
            initial:{bus:{x:busPose.x,y:busPose.y},tram:{x:tram.x,y:tram.y}},targets:{bus:busTarget,tram:tramTarget},
            apply(rows,coverage,at){if(!SofiaLive.stage({rows,coverage:new Set(coverage),feedAt:at},at))throw Error('feed rejected as old');},
            advance(ms){window.__liveVisualNow+=ms;}};
          return {busNum,tramNum:String(tram.num),busPose:{x:busPose.x,y:busPose.y},busTarget,busGap,tramPose:{x:tram.x,y:tram.y},tramTarget,tramGap,tramRoute:route.id,fixture:'stopped synthetic rows sampled from real service shapes; live fleet unchanged; bus target maximizes current unrelated-actor clearance'};
        }""")
        print('Fixtures:',json.dumps(setup))
        await pg.evaluate("""() => __liveVisual.apply([__liveVisual.busRow,__liveVisual.tramRow],['bus','tram'],__liveVisualNow)""")
        async def frame(name,focus,phase):
          # The simulated fallback keeps moving during earlier captures.
          # Centre on the same actor selected by the telemetry below.
          await pg.evaluate("""([phase,x,y])=>{
            const v=__liveVisual;
            cancelAnimationFrame(v.follow);
            function track(){
              if(['to-live','blocked-sim','retry-start'].includes(phase)){
                const b=Drivers.visibleBuses.find(q=>q.kind==='bus'&&String(q.num)===v.busNum);
                if(b)({x,y}=Drivers.placeBus(b));
              }else if(phase==='to-live-tram'){
                const tram=Trams.list().find(q=>String(q.num)===v.tramNum);
                if(tram)({x,y}=tram);
              }
              v.focus(x,y);
              v.follow=requestAnimationFrame(track);
            }
            track();
          }""",[phase,*focus])
          await pg.wait_for_timeout(250)
          state=await pg.evaluate("""(phase)=>{
            __sn.UI.refreshLiveTrams();
            const coaches=Drivers.visibleBuses;
            const bus=coaches.find(b=>b.id===__liveVisual.busRow.id)||
              coaches.find(b=>String(b.num)===__liveVisual.busNum&&b.kind==='bus');
            const rails=Trams.list();
            const tram=rails.find(t=>t.id===__liveVisual.tramRow.id)||
              rails.find(t=>String(t.num)===__liveVisual.tramNum);
            return {phase,bus:bus&&{source:bus.source,opacity:Drivers.busOpacity(bus),x:Drivers.placeBus(bus).x,y:Drivers.placeBus(bus).y},
              tram:tram&&{source:tram.source,opacity:tram.handoffOpacity??1,x:tram.x,y:tram.y},
              status:SofiaLive.status(),chip:document.querySelector('#tram-chip')?.getAttribute('aria-label'),trackPending:SofiaLive.tracks.get(__liveVisual.busRow.id)?.pending||false,
              clearanceRejects:window.__clearanceAudit.slice(-20),diag:Sofia3D.diag,gl:Sofia3D.diag?.fault||null};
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
        tramMid=await frame('02-tram-incoming-mid',[setup['tramPose']['x'],setup['tramPose']['y']],'to-live-tram')
        assert busMid['bus'] and busMid['bus']['opacity']==1,'road fallback became translucent during its live handoff'
        assert tramMid['tram'] and tramMid['tram']['source']=='sim' and tramMid['tram']['opacity']==1,'tram fallback became translucent during its live handoff'
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)&&SofiaLive.canPresent(__liveVisual.tramRow,null)',timeout=45000)
        await pg.evaluate('()=>__liveVisual.advance(6000)')
        liveTarget=await pg.evaluate('()=>__liveVisual.targets.bus')
        state=await frame('03-live-sources',[liveTarget['x'],liveTarget['y']],'live')
        assert state['status']['source'] in ('live','mixed'),'accepted live labels did not report live/mixed'
        assert state['bus'] and state['bus']['source']=='live','road source label did not reach live'
        assert state['tram'] and state['tram']['source']=='live','tram source label did not reach live'

        # A renderer-owned pedestrian blocks the bus pose. Keep its identity
        # and crossing claim until the explicit lifecycle cleanup below.
        blocked=await pg.evaluate("""() => {
          const R=__sn.renderer,row=__liveVisual.busRow;
          const ped=R.makePed(row.x,row.y);
          delete ped.citizenSlot;delete ped.citizenId;delete ped.citizenLifecycle;
          Object.assign(ped,{state:'routineWait',dest:null,tx:row.x,ty:row.y,vx:0,vy:0,idle:true,gait:0});
          R.peds.push(ped);R.buildPedGrid();window.__liveVisual.blockingPed=ped;
          __liveVisual.advance(1);const at=__liveVisualNow,row2={...row,observedAt:at};
          __liveVisual.apply([row2,{...__liveVisual.tramRow,observedAt:at}],['bus','tram'],at);
          return {id:ped.id||null,pose:[ped.x,ped.y],livePose:[row.x,row.y],clearance:SofiaLive.canPresent(row2,null)};
        }""")
        assert blocked['clearance'] is False,'renderer-owned pedestrian did not block the observed bus pose'
        await pg.evaluate('()=>__liveVisual.advance(SofiaLive.HANDOFF_MS*3)')
        blockedScene=await frame('04-blocked-live-fallback',[setup['busPose']['x'],setup['busPose']['y']],'blocked-sim')
        assert blockedScene['bus'] and blockedScene['bus']['source'] not in ('live','stale'),'blocked observation hid the simulated service'
        assert blockedScene['bus']['opacity']==1,'blocked observation faded out the simulated service'
        assert blockedScene['status']['source'] in ('sim','mixed'),'blocked observation reported live-only coverage'
        await pg.evaluate("""() => {
          const R=__sn.renderer,p=__liveVisual.blockingPed;
          p.gone=true;Drivers.updatePedestrianCrossing(p,false);
          R.peds=R.peds.filter(q=>q!==p);R.buildPedGrid();
          __liveVisual.advance(1);SofiaLive.revision++;
        }""")
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)',timeout=45000)
        retryState=await pg.evaluate("""() => ({pendingSnapshot:!!SofiaLive.pendingSnapshot,
          trackPending:!!SofiaLive.tracks.get(__liveVisual.busRow.id)?.pending,
          staticClear:SofiaLive.canPresent(__liveVisual.busRow,null),status:SofiaLive.status().source})""")
        report['stages']['afterBlockerRelease']=retryState
        # The next GTFS observation is staged here. The real game RAF calls
        # Trams.update(dt), which commits it through SofiaLive.commitPending.
        await pg.evaluate("""() => {__liveVisual.advance(1);const at=__liveVisualNow;
          __liveVisual.apply([{...__liveVisual.busRow,observedAt:at},{...__liveVisual.tramRow,observedAt:at}],['bus','tram'],at)}""")
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)',timeout=45000)
        retryScene=await frame('05-clearance-retry-start',[setup['busPose']['x'],setup['busPose']['y']],'retry-start')
        assert retryScene['bus'] and retryScene['bus']['source'] not in ('live','stale'),'sim fallback was not retained while retry fade restarted'
        await pg.evaluate('()=>__liveVisual.advance(SofiaLive.HANDOFF_MS)')
        resumed=await frame('06-clearance-retry-complete',[setup['busTarget']['x'],setup['busTarget']['y']],'retry-live')
        assert resumed['bus'] and resumed['bus']['source']=='live','live source did not resume after real renderer clearance'
        report['stages']['mainLoopCommits']=await pg.evaluate('()=>window.__liveVisualCommitStats.commits')
        assert report['stages']['mainLoopCommits']>=3,'staged live feeds were not committed through the game update loop'

        # Expire the source through its actual freshness path, inspect the
        # truthful stale pose/fade, then interrupt it with a fresh report.
        # The retry already aged the fix by HANDOFF_MS. Cross expiry by
        # one millisecond measured from the observation, then sample mid-window.
        await pg.evaluate("""() => {
          const fix=SofiaLive.tracks.get(__liveVisual.tramRow.id).row.observedAt;
          const untilExpiry=fix+SofiaLive.MAX_AGE+1-__liveVisualNow;
          if(untilExpiry<=0)throw Error('fixture already expired');
          __liveVisual.advance(untilExpiry);SofiaLive.status();
        }""")
        await pg.evaluate("""() => __liveVisual.advance(2100)""")
        staleTarget=await pg.evaluate('()=>__liveVisual.targets.tram')
        stale=await frame('07-stale-exit-mid',[staleTarget['x'],staleTarget['y']],'to-sim')
        assert stale['status']['source']=='stale','expired feed was not labeled stale in adapter status'
        assert stale['tram'] and stale['tram']['source']=='stale' and stale['tram']['opacity']==1,'stale tram became translucent before simulation resumed'
        nextAt=await pg.evaluate('()=>__liveVisualNow+1')
        await pg.evaluate("""at=>{const b={...__liveVisual.busRow,observedAt:at},t={...__liveVisual.tramRow,observedAt:at};__liveVisual.apply([b,t],['bus','tram'],at)}""",nextAt)
        await pg.evaluate('()=>__liveVisual.advance(2500)')
        comeback=await frame('08-reappearance-interrupt',[liveTarget['x'],liveTarget['y']],'to-live-again')
        assert comeback['status']['source'] in ('sim','mixed','live'),'invalid reappearance source label'
        assert comeback['bus'] and comeback['bus']['source']!='stale','reappearing road actor retained stale label'
        # Actors keep moving during screenshots; never force an occupied fix.
        await pg.wait_for_function('()=>SofiaLive.canPresent(__liveVisual.busRow,null)&&SofiaLive.canPresent(__liveVisual.tramRow,null)',timeout=45000)
        await pg.evaluate('()=>__liveVisual.advance(6000)')
        final=await frame('09-reappearance-complete',[staleTarget['x'],staleTarget['y']],'live-again')
        assert final['bus'] and final['bus']['source']=='live' and final['tram'] and final['tram']['source']=='live','reappearance did not restore live sources'


        # A second coach on the same line becomes obstructed. The original
        # coach must survive repeated render and occupancy reads.
        await pg.evaluate("""() => {
          const v=__liveVisual,b=v.busRow,at=__liveVisualNow+1;
          const source=Drivers.buses.find(q=>q.kind==='bus'&&String(q.num)===v.busNum);
          for(let s=.5;s<source.r.len;s+=.5){
            const p=Drivers.placeBus({...source,s,bay:0});
            if(Math.hypot(p.x-b.x,p.y-b.y)<3)continue;
            const other={...b,id:b.id+'-second',x:p.x,y:p.y,bearing:(p.ang*180/Math.PI+450)%360,observedAt:at};
            if(!SofiaLive.canPresent(other,null))continue;
            v.other=other;
            v.apply([{...b,observedAt:at},other,{...v.tramRow,observedAt:at}],['bus','tram'],at);
            v.advance(1);return;
          }
          throw Error('no clear second coach position');
        }""")
        await pg.wait_for_function("()=>SofiaLive.list('bus').some(p=>p.id===__liveVisual.other.id)",timeout=15000)
        report['sibling']=await pg.evaluate("""async()=>{
          const R=__sn.renderer,v=__liveVisual,q=v.other,p=R.makePed(q.x,q.y);
          delete p.citizenSlot;delete p.citizenId;delete p.citizenLifecycle;
          Object.assign(p,{state:'routineWait',dest:null,tx:q.x,ty:q.y,vx:0,vy:0,idle:true,gait:0});
          R.peds.push(p);R.buildPedGrid();
          const frames=[];
          for(let i=0;i<8;i++){
            await new Promise(requestAnimationFrame);
            const rows=Drivers.visibleBuses.filter(b=>b.kind==='bus'&&String(b.num)===v.busNum);
            const observed=rows.filter(b=>b.source==='live'||b.source==='stale');
            // Only the matched simulated departure may disappear. Require
            // every other active coach on the line exactly once.
            const expected=new Set(Drivers.buses.filter(b=>b.kind==='bus'&&String(b.num)===v.busNum&&
              (!b.retired||b.fadeRemaining>0||b.fadeInRemaining>0||b.transitionBlocked)&&
              (!(b.layover>0)||b.terminalHold)).map(b=>b.id));
            expected.delete(observed[0]?.replacementId);
            expected.add(v.busRow.id);
            frames.push(observed.length===1&&observed[0].source==='live'&&observed[0].id===v.busRow.id&&
              Drivers.busOpacity(observed[0])===1&&!rows.some(b=>b.id===q.id)&&
              rows.length===expected.size&&rows.every(b=>expected.delete(b.id))&&expected.size===0);
          }
          return frames;
        }""")
        assert all(report['sibling']),report['sibling']
        await frame('10-sibling-blocked',[liveTarget['x'],liveTarget['y']],'one-clear-coach')
        # A wall-clock correction must not leave the old live owner
        # hiding its simulated departure until the old timestamp recurs.
        await pg.evaluate('()=>__liveVisual.advance(-3600000)')
        await pg.wait_for_function('()=>SofiaLive.tracks.size===0&&SofiaLive.frameAt===__liveVisualNow')
        fallback=await frame('11-clock-rollback',[liveTarget['x'],liveTarget['y']],'blocked-sim')
        assert fallback['status']['source']=='sim' and fallback['status']['count']==0
        assert fallback['bus'] and fallback['bus']['opacity']==1
        assert fallback['tram'] and fallback['tram']['opacity']==1
        assert not report['errors'],f'browser or shader errors: {report["errors"]}'
        (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print('Controlled live handoff captures:',OUT)
        print(json.dumps({k:v for k,v in report.items() if k!='scenes'},indent=2))
        await browser.close();browser=None
    finally:
      if browser: await browser.close()
      server.shutdown()

if __name__=='__main__': asyncio.run(main())
