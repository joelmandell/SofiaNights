#!/usr/bin/env python3
"""Repeatable offline mobile-sized browser captures and visual smoke checks.
Use --baseline DIR for an approved same-platform screenshot comparison.
Software WebGL results are NOT physical Android GPU measurements."""
import argparse
import asyncio
import functools
import http.server
import json
import pathlib
import threading
from PIL import Image, ImageChops, ImageStat
from playwright.async_api import async_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
SEED="""() => {
 let s=4271;
 Math.random=()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
}"""
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

async def run(out, baseline):
    out.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'game')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/'
    report={'environment':'Chromium software WebGL; not Android device FPS','scenes':{},'errors':[]}
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
            ctx=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,locale='en-US')
            await ctx.add_init_script('('+SEED+')()')
            async def offline(route):
                if route.request.url.startswith(url): await route.continue_()
                else: await route.abort()
            await ctx.route('**/*',offline)
            pg=await ctx.new_page()
            pg.on('pageerror',lambda e: report['errors'].append(str(e)))
            pg.on('console',lambda msg: report['errors'].append(msg.text) if msg.type=='error' and ('SofiaNights error' in msg.text or '3D shader link failed' in msg.text or '3D frame' in msg.text) else None)
            await pg.add_init_script("localStorage.setItem('sofianights.transit.policy.v1','offline')")
            await pg.goto(url,wait_until='domcontentloaded')
            await pg.wait_for_function('!!window.__sn',timeout=60000)
            await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
            await pg.evaluate("""() => {
              document.querySelectorAll('.modal-back').forEach(e=>e.remove());
              __sn.UI.modals=0; __sn.UI.closeSheet(); __sn.UI.cancelBuild();
              if(Sofia3D.running)__sn.UI.close3D();
              __sn.game.t=0; __sn.game.weather='clear';
              __sn.renderer.centerOn(48,48);
            }""")
            async def capture(name,canvas,require3d=False):
                await pg.wait_for_timeout(1800)
                if require3d:
                    # The procedural fallback is valid while a cold GLB loads.
                    # Capture the actual imported frame and still assert its
                    # kind, triangle budget and cache limits below.
                    expected={'phase2-bus-close':'bus','phase3-bus-fade':'bus',
                              'phase2-trolleybus-close':'trolleybus','phase2-tram-close':'tram',
                              'phase2-car-close':'sedan'}.get(name)
                    if expected:
                        await pg.wait_for_function(
                            'kind => Sofia3D.diag.traffic.importedByKind?.[kind] > 0',
                            arg=expected,timeout=20000)
                    assert await pg.evaluate('Sofia3D.running && Sofia3D.ok'),f'{name}: WebGL fallback'
                    diag=await pg.evaluate('Sofia3D.diag')
                    assert not diag['fault'],f'{name}: renderer fault {diag["fault"]}'
                    assert diag['chunks']>0 and diag['verts']>0,f'{name}: empty meshes'
                    traffic=diag['traffic']
                    assert traffic.get('imported',0)<=8,f'{name}: imported vehicle count exceeded budget'
                    assert traffic.get('importedTriangles',0)<=24000,f'{name}: imported vehicle triangle budget exceeded'
                    rig=diag['crowd']['rig']
                    assert rig.get('importedActors',0)<=8,f'{name}: imported crowd count exceeded budget'
                    detailed=rig['detailedActors']
                    detail_tris=rig['detailedTriangles']
                    total=rig['importedTriangles']
                    assert 0<=detailed<=min(2,rig['closePeople'],rig['importedActors']),name
                    assert 13000*detailed<=detail_tris<=(16500+204)*detailed,name
                    assert 0<=total-detail_tris<=24000,f'{name}: standard crowd triangles exceeded budget'
                    assert total<=54000,f'{name}: combined crowd triangles exceeded budget'
                    close=diag['closePeople']
                    assert close['bytes']<=close['budget'] and close['pending']<=2,name
                    imported=diag['importedAssets']
                    assert imported['bytes']<=imported['budget'] and imported['pending']<=2,f'{name}: actor residency exceeded budget'
                else:
                    diag=None
                    sprite_stats=await pg.evaluate('SofiaActorSprites.stats()')
                    assert sprite_stats['pixels']<=sprite_stats['budget'],f'{name}: actor sprite cache budget exceeded'
                await pg.screenshot(path=str(out/(name+'.png')))
                file=out/(name+'-canvas.png')
                await pg.locator(canvas).screenshot(path=str(file))
                original=Image.open(file).convert('RGB')
                size=original.size
                im=original.copy()
                im.thumbnail((240,240))
                # Nonblank detection on the actual canvas, not UI overlays.
                colors=len(im.quantize(colors=32).getcolors())
                spread=max(ImageStat.Stat(im).stddev)
                assert colors>=8 and spread>=6,f'{name}: canvas nearly blank ({colors}, {spread})'
                scene={'colors':colors,'spread':round(spread,2),'canvasSize':list(size),'diag':diag,'perf':await pg.evaluate('__sn.perf.report()')}
                if baseline:
                    prev=baseline/file.name
                    assert prev.is_file(),f'missing approved baseline {prev}'
                    old=Image.open(prev).convert('RGB')
                    assert old.size==size,f'{name}: baseline canvas dimensions changed ({old.size} vs {size})'
                    old=old.resize(im.size)
                    diff=ImageChops.difference(im,old)
                    mae=sum(ImageStat.Stat(diff).mean)/3
                    scene['baselineMAE']=round(mae,2)
                    assert mae<=18,f'{name}: screenshot drift {mae:.1f} (review before approving a new baseline)'
                report['scenes'][name]=scene
            await capture('01-starter-2d','#game')
            await pg.evaluate('__sn.UI.openTrams()')
            await pg.wait_for_timeout(300)
            platforms=pg.locator('.modal-back .transit-platform')
            assert await platforms.count()==3,'missing tram, bus or trolleybus platform'
            assert await platforms.evaluate_all('(items)=>items.every(e=>e.scrollWidth<=e.clientWidth+1)'), 'transit estimates overflow'
            transit_rows=pg.locator('.modal-back .tram-stop')
            assert await transit_rows.count()>0,'transit panel has no arrival estimates'
            assert await transit_rows.first.get_attribute('aria-label'),'transit estimate lacks accessible source label'
            await pg.screenshot(path=str(out/'phase3-transit-estimates.png'))
            await pg.locator('.modal-back .m-close').click()
            assert await pg.evaluate('__sn.UI.open3D(true)'), 'WebGL unavailable'
            await capture('02-starter-3d','#gl3d',True)
            rival_mesh=await pg.evaluate("""() => {
              const g=__sn.game,records=g.rival&&g.rival.buildings||[];
              if(!records.length)throw Error('visual fixture has no seeded rival buildings');
              const q=records[0],key=((q.y/24)|0)*16+((q.x/24)|0),
                snapshot=()=>Sofia3D.chunkInfo.map(c=>({k:c.k,n:c.n,sig:c.sig})),
                before=snapshot(),idx=records.indexOf(q);
              const beforeChunk=before.find(c=>c.k===key);
              if(!beforeChunk)throw Error('rival building chunk was not built');
              records.splice(idx,1);Sofia3D.rebuild();
              const hidden=snapshot(),hiddenChunk=hidden.find(c=>c.k===key);
              records.splice(idx,0,q);Sofia3D.rebuild();
              const restored=snapshot(),restoredChunk=restored.find(c=>c.k===key);
              const changed=(a,b)=>a.filter(c=>c.sig!==b.find(d=>d.k===c.k).sig).map(c=>c.k);
              return {type:q.type,x:q.x,y:q.y,chunk:key,before:beforeChunk,hidden:hiddenChunk,
                restored:restoredChunk,changedOnRemove:changed(hidden,before),
                changedOnRestore:changed(restored,hidden)};
            }""")
            assert rival_mesh['hidden']['n'] < rival_mesh['before']['n'], 'rival mesh was absent from its WebGL chunk'
            assert rival_mesh['restored']['n'] == rival_mesh['before']['n'], 'rival mesh vertex count did not restore'
            assert rival_mesh['restored']['sig'] == rival_mesh['before']['sig'], 'rival cache signature did not restore'
            assert rival_mesh['changedOnRemove'] == [rival_mesh['chunk']], 'rival removal rebuilt unrelated city chunks'
            assert rival_mesh['changedOnRestore'] == [rival_mesh['chunk']], 'rival reinsertion rebuilt unrelated city chunks'
            report['rivalMeshCache']=rival_mesh
            state=await pg.evaluate("""() => ({
              camera:{...Sofia3D.cam},
              buildings:JSON.stringify(__sn.game.buildings.map(b=>[b.id,b.type,b.x,b.y,b.w,b.h])),
              turn:__sn.game.turn, resources:JSON.stringify(__sn.game.res)
            })""")
            await pg.evaluate('__sn.UI.enterFirstPerson()')
            assert await pg.evaluate('Sofia3D.firstPerson'), 'cannot enter walking'
            await pg.evaluate("""() => {
              window.__safeReviewPedPoint=(x,y,radius=.75)=>{
                const R=__sn.renderer;
                const safe=(a,b)=>R.walkableDisc(a,b,.35)&&!R.onCarriageway(a,b)&&!R.onTrack(a,b)&&
                  !R.vehicleAt(a,b,.20)&&!R.vehicleNear(a,b,.65);
                if(safe(x,y))return {x,y};
                for(let r=.12;r<=radius;r+=.12)for(let i=0;i<24;i++){
                  const a=i*Math.PI/12,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
                  if(safe(px,py))return {x:px,y:py};
                }
                return null;
              };
            }""")
            await pg.evaluate("""() => {
              SofiaWalk.heading(90,'native',performance.now());
              SofiaWalk.steps(1);
            }""")
            await capture('03-walking-east','#gl3d',True)
            # Force an isolated nearby walker for a GPU pose shader smoke check.
            await pg.evaluate("""() => {
              const q=SofiaWalk.pose,r=__sn.renderer;
              const spot=window.__safeReviewPedPoint(q.x+Math.sin(q.heading)*.9,q.y-Math.cos(q.heading)*.9);
              if(!spot)throw Error('no safe sidewalk point for close imported walker');
              const p=r.makePed(spot.x,spot.y);
              p.sp=0;p.tx=p.x;p.ty=p.y;p.gait=0;r.peds.push(p);
            }""")
            await capture('phase2-walker-close','#gl3d',True)
            gpu=await pg.evaluate('Sofia3D.diag.gpuPose')
            assert gpu['ready'],'GPU pose shader failed to initialize in Chromium'
            assert gpu['bytes']<=12*1024*1024,'GPU pose cache exceeded budget'
            crowd=await pg.evaluate('Sofia3D.diag.crowd')
            assert crowd['rig'].get('importedActors',0)>0,'near walker did not use a reviewed GLB'
            assert gpu['skinReady'],'GPU skeletal shader failed to initialize in Chromium'
            assert crowd['rig'].get('gpuSkinnedActors',0)>0,'weighted asset did not use GPU bone deformation'
            report['gpuPose']=gpu
            report['crowdImportedActors']=crowd['rig']['importedActors']
            # A second, moving walker: the idle close-up above cannot show the
            # revised knee/foot phase that fixes the old kicking gait.
            await pg.evaluate("""() => {
              const q=SofiaWalk.pose,r=__sn.renderer,h=q.heading;
              const spot=window.__safeReviewPedPoint(q.x+Math.sin(h)*1.25,q.y-Math.cos(h)*1.25,1.1);
              if(!spot)throw Error('no safe sidewalk point for moving imported walker');
              const p=r.makePed(spot.x,spot.y),goal=window.__safeReviewPedPoint(p.x+Math.sin(h)*1.1,p.y-Math.cos(h)*1.1,1.1);
              if(!goal)throw Error('no safe route target for moving imported walker');
              p.sp=1;p.gait=1;p.tx=goal.x;p.ty=goal.y;
              p.idle=false;r.peds.push(p);
            }""")
            await capture('phase2-walker-walk','#gl3d',True)
            # Controlled close action actor, not a random tourist encounter.
            await pg.evaluate("""() => {
              const q=SofiaWalk.pose,r=__sn.renderer,h=q.heading;
              const spot=window.__safeReviewPedPoint(q.x+Math.sin(h)*.9,q.y-Math.cos(h)*.9);
              if(!spot)throw Error('no safe sidewalk point for photo actor');
              const p=r.makePed(spot.x,spot.y);
              p.seed=.12;p.state='photo';p.timer=20;p.photo=20;p.photoBlend=1;p.sp=0;p.gait=0;
              r.peds.push(p);window.__phase2ActionPed=p;
            }""")
            await pg.wait_for_function("Sofia3D.diag.crowd.rig.actionSkinnedActors>0",timeout=30000)
            await capture('phase2-weighted-photo','#gl3d',True)
            assert (await pg.evaluate('Sofia3D.diag.crowd.rig')).get('actionSkinnedActors',0)>0,'photo did not preserve weighted actor'
            await pg.evaluate("""() => {
              const p=window.__phase2ActionPed;p.photo=0;p.photoBlend=0;p.state='walk';p.timer=0;
              p.tx=p.x;p.ty=p.y;p.umbrellaBlend=1;__sn.game.weather='rain';
            }""")
            await pg.wait_for_function("Sofia3D.diag.crowd.rig.actionSkinnedActors>0",timeout=30000)
            await capture('phase2-weighted-umbrella','#gl3d',True)
            assert (await pg.evaluate('Sofia3D.diag.crowd.rig')).get('actionSkinnedActors',0)>0,'umbrella did not preserve weighted actor'
            await pg.evaluate("() => {__sn.game.weather='clear';window.__phase2ActionPed.gone=true;delete window.__phase2ActionPed;}")
            await pg.evaluate('__sn.UI.exitFirstPerson()')
            after=await pg.evaluate("""() => ({
              camera:{...Sofia3D.cam},
              buildings:JSON.stringify(__sn.game.buildings.map(b=>[b.id,b.type,b.x,b.y,b.w,b.h])),
              turn:__sn.game.turn,resources:JSON.stringify(__sn.game.res)
            })""")
            assert state==after, 'camera switch mutated world or failed to restore overview'
            assert not await pg.evaluate('Sofia3D.firstPerson'), 'walking failed to exit'
            await pg.evaluate("""() => {
              __sn.game.t=130; __sn.game.weather='rain';
            }""")
            await capture('04-rain-night','#gl3d',True)
            await pg.evaluate('__sn.UI.close3D()')
            await capture('05-return-2d','#game')
            join=await pg.evaluate("""() => {
              const {game,renderer,UI}=__sn;
              if (!game.paint('road',56,42,true).ok) return null;
              const link=StreetGeometry.paintedConnections(game).links.find(p=>p.x===56&&p.y===42);
              if (!link) return null;
              game.t=12*3600;game.weather='clear';
              window.__paintedReviewZoom=renderer.z;
              renderer.z=2.1;
              UI.afterChange();renderer.centerOn(56,42.3,true);
              return {a:link.a,b:link.b};
            }""")
            assert join and join['b']==[55.53,42.1],'painted road did not reach its mapped junction'
            await capture('phase3-painted-join-2d','#game')
            assert await pg.evaluate('__sn.UI.open3D(true)')
            await pg.evaluate("""() => Object.assign(Sofia3D.cam,{tx:56,tz:42.3,ty:.2,dist:7.5,pitch:Math.PI/4,yaw:Math.PI/6})""")
            await capture('phase3-painted-join-3d','#gl3d',True)
            await pg.evaluate('() => {__sn.UI.close3D();__sn.renderer.z=window.__paintedReviewZoom;}')
            fixture=(ROOT/'tools'/'phase1-fixtures.js').read_text(encoding='utf-8')
            install_fixture="() => {"+fixture+"; window.densePhase1City=densePhase1City; window.phase1WorldSnapshot=phase1WorldSnapshot;}"
            await pg.evaluate(install_fixture)
            dense=await pg.evaluate("""() => {
              const g=__sn.game, stats=densePhase1City(g);
              __sn.UI.afterChange();__sn.renderer.centerOn(48,48);
              g.t=0;g.weather='clear';g.save();return stats;
            }""")
            report['dense']=dense
            await capture('06-dense-2d','#game')
            assert await pg.evaluate('__sn.UI.open3D(true)')
            frames=await pg.evaluate("__sn.perf.report().modes['2d'].frames")
            await capture('07-dense-3d','#gl3d',True)
            # Put the camera beside a simulated bus and a tram so the reviewed
            # transit GLBs, their route decals and the trolley poles are visible.
            bus=await pg.evaluate("""() => {
              // Freeze the production poses for the four model portraits.
              // Mutating a snapshot's speed cannot stop a retirement or a
              // moving tram. A tunnel pose is intentionally culled in WebGL.
              window.__portraitUpdates={drivers:Drivers.update,trams:Trams.update};
              Drivers.update=()=>{};Trams.update=()=>{};
              window.__surfaceCoach=kind=>Drivers.visibleBuses.find(b=>{
                if(b.kind!==kind||b.retired||b.finishing||b.layover||b.source)return false;
                const p=Drivers.placeBus(b);
                return !p.underground&&p.portalDepth==null&&Math.min(p.x,p.y,GRID-p.x,GRID-p.y)>2;
              });
              const b=__surfaceCoach('bus');
              if(!b)return null;
              const p=Drivers.placeBus(b);
              Object.assign(Sofia3D.cam,{tx:p.x,tz:p.y,ty:.62,dist:4.4,pitch:Math.PI/8,yaw:p.ang+Math.PI/2});
              return {x:p.x,y:p.y,kind:b.kind};
            }""")
            assert bus,'dense fixture has no visible bus'
            await capture('phase2-bus-close','#gl3d',True)
            await pg.evaluate("() => {window.__savedBusOpacity=Drivers.busOpacity;Drivers.busOpacity=()=>.5;}")
            await capture('phase3-bus-fade','#gl3d',True)
            await pg.evaluate("() => {Drivers.busOpacity=window.__savedBusOpacity;delete window.__savedBusOpacity;}")
            for scene in ('phase2-bus-close','phase3-bus-fade'):
                traffic=report['scenes'][scene]['diag']['traffic']
                assert traffic.get('importedByKind',{}).get('bus',0)>0,f'{scene}: bus did not use a reviewed GLB'
            report['transitClose']={'bus':bus,'traffic':traffic}
            trolley=await pg.evaluate("""() => {
              const b=__surfaceCoach('trolleybus');
              if(!b)return null;
              const p=Drivers.placeBus(b);
              Object.assign(Sofia3D.cam,{tx:p.x,tz:p.y,ty:.68,dist:4.4,pitch:Math.PI/8,yaw:p.ang+Math.PI/2});
              return {x:p.x,y:p.y,num:b.num};
            }""")
            assert trolley,'dense fixture has no visible trolleybus'
            await capture('phase2-trolleybus-close','#gl3d',True)
            traffic=report['scenes']['phase2-trolleybus-close']['diag']['traffic']
            assert traffic.get('importedByKind',{}).get('trolleybus',0)>0,'trolleybus did not use a reviewed GLB'
            report['transitClose']['trolley']=trolley
            tram=await pg.evaluate("""() => {
              const t=(Trams.list()||[])[0];
              if(!t)return null;
              const a=Math.atan2(t.dy,t.dx);
              Object.assign(Sofia3D.cam,{tx:t.x,tz:t.y,ty:.62,dist:5.2,pitch:Math.PI/8,yaw:a+Math.PI/2});
              return {x:t.x,y:t.y,num:t.num};
            }""")
            assert tram,'dense fixture has no visible tram'
            await capture('phase2-tram-close','#gl3d',True)
            traffic=report['scenes']['phase2-tram-close']['diag']['traffic']
            assert traffic.get('importedByKind',{}).get('tram',0)>0,'tram did not use a reviewed GLB'
            report['transitClose']['tram']=tram
            car=await pg.evaluate("""() => {
              const c=Drivers.fleet.find(x=>{
                if(x.kind!=='sedan'||x.retiring||Drivers.carOpacity(x)<1)return false;
                const p=Drivers.place(x);
                return !p.underground&&Math.min(p.x,p.y,GRID-p.x,GRID-p.y)>2;
              });
              if(!c)return null;
              const p=Drivers.place(c);
              Object.assign(Sofia3D.cam,{tx:p.x,tz:p.y,ty:.2,dist:7,pitch:1.35,yaw:p.ang});
              return {x:p.x,y:p.y,kind:c.kind};
            }""")
            assert car,'dense fixture has no car'
            report['transitClose']['car']=car
            await capture('phase2-car-close','#gl3d',True)
            await pg.evaluate('''() => {
              Drivers.update=__portraitUpdates.drivers;Trams.update=__portraitUpdates.trams;
              delete window.__portraitUpdates;delete window.__surfaceCoach;
            }''')
            traffic=report['scenes']['phase2-car-close']['diag']['traffic']
            roadKinds=('sedan','hatch','taxi','police','van','semi')
            loadedRoadKinds={k:v for k,v in traffic.get('importedByKind',{}).items() if k in roadKinds and v>0}
            assert car['kind'] in loadedRoadKinds,'close-car frame did not use the selected road-vehicle GLB'
            report['transitClose']['loadedRoadKinds']=loadedRoadKinds
            # Capture each storefront from a close overview, then restore the camera.
            shops=await pg.evaluate("""() => __sn.game.buildings.filter(b=>b.type==='bakery').map(b=>({x:b.x+.5,y:b.y+.5,variant:SofiaAssets.shop('bakery',b.variant).id}))""")
            variants={q['variant']:q for q in shops}
            assert set(variants)=={'traditional','urban','pavilion'}, 'bakery variants missing from dense fixture'
            report['bakeryVariants']=list(sorted(variants))
            bakery_art=await pg.evaluate("""() => ({
              sprites:new Set([0,1,2].map(variant=>getSprite('bakery',1,1,2,false,null,{variant,angle:0,pitch:1}).cv.toDataURL())).size,
              previews:new Set([0,1,2].map(variant=>thumb('bakery',96,variant,2))).size
            })""")
            assert bakery_art['sprites']==3 and bakery_art['previews']==3,'bakery board or menu variants missing'
            report['sharedBakeryArt']=bakery_art
            saved_cam=await pg.evaluate('({...Sofia3D.cam})')
            for name,q in sorted(variants.items()):
                await pg.evaluate("q=>Object.assign(Sofia3D.cam,{tx:q.x,tz:q.y,ty:.55,dist:4.5,pitch:Math.PI/7,yaw:Math.PI/4})",q)
                await capture('phase2-bakery-'+name,'#gl3d',True)
            await pg.evaluate('q=>Object.assign(Sofia3D.cam,q)',saved_cam)
            home=await pg.evaluate("""() => {
              const b=__sn.game.buildings.find(b=>b.type==='townhouse');
              const urls=Array.from({length:6},(_,i)=>thumb('townhouse',96,i,2));
              return {x:b.x+b.w/2,y:b.y+b.h/2,thumbs:new Set(urls).size,scale:Sofia3D.diag.scale};
            }""")
            assert home['thumbs']==6,'residential thumbnails not distinct'
            shared=await pg.evaluate("""() => {
              const sprites=Array.from({length:6},(_,variant)=>getSprite('townhouse',1,1,2,false,null,{variant,angle:0,pitch:1}));
              const base=sprites[2],night=getSprite('townhouse',1,1,2,true,null,{variant:2,angle:0,pitch:1});
              const snow=getSnowSprite('townhouse',1,1,2,{variant:2,angle:0,pitch:1});
              const turned=getSprite('townhouse',1,1,2,false,null,{variant:2,angle:Math.PI,pitch:1});
              return {variants:new Set(sprites.map(s=>s.cv.toDataURL())).size,mesh:sprites.every(s=>s.mesh),
                nightAligned:base.ax===night.ax&&base.ay===night.ay&&base.w===night.w&&base.h===night.h,
                snowAligned:base.ax===snow.ax&&base.ay===snow.ay&&base.w===snow.w&&base.h===snow.h,
                rotated:turned.key!==base.key&&turned.cv.toDataURL()!==base.cv.toDataURL()};
            }""")
            assert shared['variants']==6 and shared['mesh'],'2D board did not use shared residential variants'
            assert shared['nightAligned'] and shared['snowAligned'] and shared['rotated'],'shared residential layers are misaligned'
            report['sharedResidentialSprites']=shared
            assert home['scale']['profile']=='street-actor-v2','actor scale profile missing'
            await pg.evaluate("q=>Object.assign(Sofia3D.cam,{tx:q.x,tz:q.y,ty:.55,dist:4.5,pitch:Math.PI/7,yaw:Math.PI/4})",home)
            await capture('phase2-residential-close','#gl3d',True)
            parked=await pg.evaluate("""() => {
              const bay=Drivers.parkingBays.find(b=>b.e.name==='Георги С. Раковски'&&!b.driver);
              const car=Drivers.fleet.find(c=>c.kind==='sedan'&&!c.parking);
              if (!bay||!car) return null;
              window.__parkingReview={car,saved:{...car},bay,camera:{...Sofia3D.cam}};
              bay.driver=car;
              Object.assign(car,{e:bay.e,s:bay.center,off:.065,speed:0,braking:false,blink:0,
                parking:{phase:'parked',until:Infinity,bay}});
              Object.assign(Sofia3D.cam,{tx:bay.x,tz:bay.y,ty:.2,dist:5.8,pitch:Math.PI/5,yaw:Math.PI/6});
              return {road:bay.e.name,x:bay.x,y:bay.y};
            }""")
            assert parked,'mapped parking bay did not have a review vehicle'
            await capture('phase3-curb-bay','#gl3d',True)
            await pg.evaluate("""() => {
              const car=window.__parkingReview.car;
              window.__indicatorReview={turn:Object.getOwnPropertyDescriptor(car,'turn'),blink:Object.getOwnPropertyDescriptor(car,'blink')};
              Object.defineProperty(car,'turn',{configurable:true,get:()=>1,set:()=>{}});
              Object.defineProperty(car,'blink',{configurable:true,get:()=>1,set:()=>{}});
              Object.assign(Sofia3D.cam,{dist:3.2});
            }""")
            await capture('phase3-right-indicator','#gl3d',True)
            await pg.evaluate("""() => {
              const car=window.__parkingReview.car,props=window.__indicatorReview;
              if(props.turn)Object.defineProperty(car,'turn',props.turn);else delete car.turn;
              if(props.blink)Object.defineProperty(car,'blink',props.blink);else delete car.blink;
              delete window.__indicatorReview;
              Object.assign(Sofia3D.cam,{dist:5.8});
            }""")
            await pg.evaluate("() => {window.__savedCarOpacity=Drivers.carOpacity; window.__savedVisibleBuses=Object.getOwnPropertyDescriptor(Drivers,'visibleBuses'); Drivers.carOpacity=()=>.5; Object.defineProperty(Drivers,'visibleBuses',{configurable:true,get:()=>[]});}")
            await capture('phase3-car-fade','#gl3d',True)
            await pg.evaluate("() => {Drivers.carOpacity=window.__savedCarOpacity; Object.defineProperty(Drivers,'visibleBuses',window.__savedVisibleBuses); delete window.__savedCarOpacity; delete window.__savedVisibleBuses;}")
            await pg.evaluate("""() => {
              const {car,saved,bay,camera}=window.__parkingReview;
              car.parking=null;bay.driver=null;
              Object.assign(car,saved);Object.assign(Sofia3D.cam,camera);
              delete window.__parkingReview;
            }""")
            await pg.evaluate('q=>Object.assign(Sofia3D.cam,q)',saved_cam)
            assert await pg.evaluate("__sn.perf.report().modes['2d'].frames")==frames,'hidden 2D continued painting'
            await pg.set_viewport_size({'width':844,'height':390})
            await capture('08-dense-landscape','#gl3d',True)
            await pg.evaluate('__sn.UI.enterFirstPerson()')
            assert await pg.evaluate('Sofia3D.firstPerson'),'dense walking spawn failed'
            await capture('09-dense-walking-landscape','#gl3d',True)
            await pg.evaluate('__sn.UI.exitFirstPerson();__sn.UI.close3D()')
            await pg.set_viewport_size({'width':390,'height':844})
            snapshot=await pg.evaluate("() => {const g=__sn.game;g.save();return phase1WorldSnapshot(g);}")
            await pg.reload(wait_until='domcontentloaded')
            await pg.wait_for_function('!!window.__sn',timeout=60000)
            await pg.wait_for_function("!document.getElementById('loading')",timeout=30000)
            await pg.evaluate(install_fixture)
            assert snapshot==await pg.evaluate('phase1WorldSnapshot(__sn.game)'),'dense saved city changed after reload'
            await pg.evaluate("""() => {
              document.querySelectorAll('.modal-back').forEach(e=>e.remove());
              __sn.UI.modals=0;__sn.UI.closeSheet();
              if(Sofia3D.running)__sn.UI.close3D();
              __sn.renderer.centerOn(48,48);
            }""")
            await capture('10-dense-reloaded','#game')
            # Run after the save comparison so diagnostics never affect the fixture.
            await pg.set_viewport_size({'width':360,'height':760})
            for language in ('en','bg'):
                info=await pg.evaluate("""lang=>{
                  LANG=lang;
                  __sn.UI.openDiag();
                  const modal=document.querySelector('.modal-back:last-child .modal');
                  const row=key=>[...modal.querySelectorAll('b')].find(e=>e.textContent===T(key)).parentNode;
                  const sources=row('diag_transit_sources');
                  sources.scrollIntoView({block:'start'});
                  return {sources:sources.querySelector('span').textContent,
                    cycle:row('diag_cycle').querySelector('span').textContent,
                    overflow:modal.scrollWidth-modal.clientWidth};
                }""",language)
                assert info['overflow']<=1 and info['cycle']=='16', info
                counts=[int(n) for n in info['sources'].split('/')]
                assert counts[:2]==[0,0] and counts[2]>0, info
                await pg.screenshot(path=str(out/f'phase3-diagnostics-{language}.png'))
                totals=await pg.evaluate("""()=>{
                  const modal=document.querySelector('.modal-back:last-child .modal');
                  modal.querySelector('.diag-lines summary').click();
                  modal.scrollTop=0;
                  if(modal.scrollWidth>modal.clientWidth+1)throw Error('route table overflow');
                  const totals=[0,0,0];
                  for(const tr of modal.querySelectorAll('.diag-lines tbody tr'))
                    [...tr.querySelectorAll('td')].forEach((td,i)=>totals[i]+=Number(td.textContent));
                  return totals;
                }""")
                assert totals==counts, (totals,counts)
                await pg.screenshot(path=str(out/f'phase3-lines-{language}.png'))
                await pg.evaluate("document.querySelector('.modal-back:last-child .m-close').click()")
            assert not report['errors'],report['errors']
            await browser.close()
    finally:
        server.shutdown();server.server_close()
        (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
    print('Visual smoke passed:',', '.join(report['scenes']))

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--out',type=pathlib.Path,default=ROOT/'dist'/'visual')
    ap.add_argument('--baseline',type=pathlib.Path)
    args=ap.parse_args()
    asyncio.run(run(args.out,args.baseline))
