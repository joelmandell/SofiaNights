#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const checks="\nconst assert=(ok,msg)=>{if(!ok)throw new Error(msg);};\nconst g=new Game();\nassert(g.startPlot&&g.spotFree(g.startPlot.x,g.startPlot.y,1,1,false),'starter plot must be buildable');\nconst gameTime=(day,hour)=>({t:(day+hour/24-.665)*420});assert(Drivers.demandFor(gameTime(1,8))===114&&Drivers.demandFor(gameTime(1,12))===96&&Drivers.demandFor(gameTime(1,2))===78&&Drivers.demandFor(gameTime(5,12))===84&&Drivers.demandFor(gameTime(5,8))===96&&Drivers.demandFor(gameTime(6,17))===96&&Drivers.demandFor(gameTime(1,7))===114&&Drivers.demandFor(gameTime(1,10))===96&&Drivers.demandFor(gameTime(1,16))===114&&Drivers.demandFor(gameTime(1,19))===96,'traffic demand does not follow the shared 420-second Sofia calendar and rush boundaries');\nassert(Drivers.pedestrianClearanceDistance(0,0,1,0,.03,[{x:.2,y:.02,state:'walk'}])===0,'bus clearance did not stop for a pedestrian in its path');assert(Drivers.pedestrianClearanceDistance(0,0,1,0,.03,[{x:.2,y:.3,state:'walk'}])===.03,'bus clearance stopped for a pedestrian outside the swept path');\nassert(g.buildings.length>=6,'starter neighbourhood is empty');\nassert(g.buildings.every(b=>!StreetGeometry.overlaps(b.x,b.y,b.w,b.h)),'a starter building intersects a street');\nconst legacyMask=g.legacyRoadMask();\nlet painted=null;\nfor(let y=38;y<58&&!painted;y++)for(let x=38;x<58;x++){\n if(g.spotFree(x,y,1,1,false)&&!legacyMask[g.idx(x,y)]&&g.paint('road',x,y,true).ok){painted={x,y};break;}\n}\nassert(painted&&StreetGeometry.custom(g,painted.x,painted.y)===1,'custom road lost');\ng.save();const saved=JSON.parse(localStorage.getItem(SAVE_KEY));\nassert(saved.roadsVersion===5,'wrong save version');\nconst roundTrip=new Game();assert(roundTrip.load(),'v5 save failed');\nassert(roundTrip.buildings.length===g.buildings.length,'v5 buildings lost');\nassert(roundTrip.road[roundTrip.idx(painted.x,painted.y)]===1,'v5 painted road lost');\nconst legacy=JSON.parse(JSON.stringify(saved));\nlegacy.roadsVersion=3;legacy.road=Array.from(legacyMask);legacy.road[g.idx(painted.x,painted.y)]=1;\nlet conflict=null;\nfor(let y=38;y<58&&!conflict;y++)for(let x=38;x<58;x++){\n const i=g.idx(x,y);if(g.realRoad[i]&&!legacy.road[i]&&!g.track[i]&&!g.occ[i]){conflict={x,y};break;}\n}\nassert(conflict,'no migration fixture');\nlegacy.buildings.push({type:'oldhouse',x:conflict.x,y:conflict.y,level:1,state:'idle',taxAcc:7});\nlocalStorage.setItem(SAVE_KEY,JSON.stringify(legacy));\nconst migrated=new Game();assert(migrated.load(),'legacy v3 save failed');\nassert(migrated.buildings.length===legacy.buildings.length,'migration deleted a building');\nassert(migrated.res.coins===legacy.res.coins,'migration altered resources');\nassert(migrated.road[migrated.idx(painted.x,painted.y)]===1,'migration lost painted road');\nassert(!migrated.buildings.some(b=>b.x===conflict.x&&b.y===conflict.y),'road conflict was not migrated');\nconst R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});\nDrivers.build();Drivers.seed(96);\nconst initial=Drivers.fleet.map(c=>({id:c.id,...Drivers.place(c)})),destinations=Drivers.fleet.map(c=>c.goal&&[c.goal.x,c.goal.y]);assert(destinations.every(p=>p&&p.every(Number.isFinite),'cars do not receive in-board destination intent'));\nDrivers.seed(96);\nassert(Drivers.fleet.every((c,i)=>Math.hypot(Drivers.place(c).x-initial[i].x,Drivers.place(c).y-initial[i].y)<1e-9),'car spawn is not deterministic');assert(JSON.stringify(Drivers.fleet.map(c=>[c.goal.x,c.goal.y]))===JSON.stringify(destinations),'car destinations are not deterministic');let customRun=null;for(let y=35;y<60&&!customRun;y++)for(let x=35;x<60;x++){const cells=[0,1,2].map(dx=>[x+dx,y]);if(!cells.every(([cx,cy])=>g.unlocked(cx,cy)&&!g.realRoad[g.idx(cx,cy)]&&!g.road[g.idx(cx,cy)]&&!g.track[g.idx(cx,cy)]&&!g.blocked[g.idx(cx,cy)]&&!g.occ[g.idx(cx,cy)]&&!(g.rival&&g.rival.has(cx,cy))))continue;if(cells.every(([cx,cy])=>g.paint('road',cx,cy,true).ok)){customRun=cells;break;}}assert(customRun,'no custom road route fixture');Drivers.update(0,R);const customEdges=Drivers.__roundTest().edges.filter(e=>e.custom&&!e.closed);assert(customEdges.length>=4,'custom painted run did not enter the directed traffic graph');assert(Drivers.__roadClear('sedan',customRun[1][0]+.5,customRun[1][1]+.5,0),'vehicle footprint cannot use its custom-road cell');const [removedX,removedY]=customRun[1],removedIndex=g.idx(removedX,removedY);g.road[removedIndex]=0;g.roadRevision++;Drivers.update(0,R);assert(customEdges.filter(e=>[e.a,e.b].some(n=>n.x===removedX+.5&&n.y===removedY+.5)).every(e=>e.closed),'road refresh reopened removed painted edges');assert(g.paint('road',removedX,removedY,true).ok,'could not restore custom-road fixture');Drivers.update(0,R);\nlet maxStuck=0,carSamples=0,offRoadCars=0,busSamples=0,offRoadBuses=0,maxBay=0,maxOnRing=0,maxWithExit=0;\nTrams.setLive(null);assert(Trams.list().length>15,'too few trams');\nconst unlocked=g.unlockedSize();\nassert(Trams.list().some(t=>!g.unlocked(Math.floor(t.x),Math.floor(t.y))),'tram network clipped to expansion');\nfor(let i=0;i<1200;i++){\n g.vt=i*.05;Trams.update(.05);Drivers.update(.05,R);\n if(i%20===0){\n assert(Drivers.fleet.every(c=>Number.isFinite(c.s)&&c.s>=0&&c.s<=c.e.len+1e-6),'car position invalid');\n assert(Drivers.buses.every(b=>Number.isFinite(b.s)&&b.s>=0&&b.s<=b.r.len),'bus position invalid');\n for(const c of Drivers.fleet){const p=Drivers.place(c);carSamples++;if(!VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang))offRoadCars++;}\n for(const b of Drivers.buses){assert(b.dir===1,'bus reversed into oncoming traffic');if(b.layover>0)continue;const p=Drivers.placeBus(b);busSamples++;if(!VehicleGeometry.roadClear('bus',p.x,p.y,p.ang))offRoadBuses++;}\n maxStuck=Math.max(maxStuck,...Drivers.fleet.map(c=>c.stuck||0));\n maxBay=Math.max(maxBay,...Drivers.buses.map(b=>b.bay||0));\n const rr=Drivers.rounds;assert(rr.onRing===rr.withExit,'circulating car lost its planned exit');maxOnRing=Math.max(maxOnRing,rr.onRing);maxWithExit=Math.max(maxWithExit,rr.withExit);\n  }\n}\nassert(g.unlockedSize()===unlocked,'traffic should not expand the game');\nassert(Drivers.rounds.edges>0&&Drivers.rounds.edges===Drivers.rounds.oneWay&&Drivers.rounds.deadEnd===0,'roundabout direction/connectivity');\nassert(Drivers.rounds.onRing===Drivers.rounds.withExit,'a circulating car has no planned exit');\n// Exercise the real directed graph deliberately, independently of chance encounters.\nconst signalClaim={x:-10,y:-10},claimA={},claimB={};assert(Drivers.__claimJunction(claimA,signalClaim),'first junction approach could not reserve');assert(!Drivers.__claimJunction(claimB,signalClaim),'conflicting approach occupied a reserved junction');Drivers.__releaseJunction(claimA);assert(Drivers.__claimJunction(claimB,signalClaim),'released junction stayed blocked');Drivers.__releaseJunction(claimB);const crossingPed={x:signalClaim.x+.1,y:signalClaim.y,state:'crossing'};assert(Drivers.__junctionPedestrian(signalClaim,[crossingPed],null),'active pedestrian crossing failed to block junction entry');assert(!Drivers.__junctionPedestrian(signalClaim,[{...crossingPed,state:'queue'}],null),'off-crosswalk queue blocked junction traffic');const roundTest=Drivers.__roundTest();let destinationChoice=false;for(const incoming of roundTest.edges){if(incoming.round||incoming.closed)continue;for(const desired of incoming.b.out.filter(e=>e!==incoming.twin&&roundTest.legalTurn(incoming,e,'sedan'))){const here=incoming.b,distance=Math.hypot(here.x-desired.b.x,here.y-desired.b.y);if(distance<.6)continue;const actor={e:incoming,kind:'sedan',goal:{x:desired.b.x,y:desired.b.y},seed:71,choice:0};const routeEdges=Drivers.__planCarRoute(actor);if(routeEdges.length&&routeEdges[0]===desired&&routeEdges.at(-1).b===desired.b&&roundTest.nextEdge(actor)===desired){destinationChoice=true;break;}}if(destinationChoice)break;}assert(destinationChoice,'destination intent did not favor a legal edge that reaches its goal');let route=null;\nfor(const incoming of roundTest.edges){if(incoming.round||incoming.closed)continue;for(const entry of incoming.b.out){if(!entry.round||entry.closed)continue;const car={e:incoming,kind:'sedan'};const exits=roundTest.roundExits(entry,car);if(!exits.length)continue;const planned=exits[exits.length-1];car.e=entry;car.roundExit=planned;const seen=new Set();let traversed=0;while(car.e.round&&!seen.has(car.e)){seen.add(car.e);const n=roundTest.nextEdge(car);assert(car.roundExit===planned,'planned exit changed during circulation');assert(n&&n.a===car.e.b,'roundabout disconnected turn');car.e=n;traversed++;}if(car.e===planned){route={traversed,exit:planned.name};break;}}if(route)break;}\nassert(route&&route.traversed>0,'no legal directed roundabout exit in real graph');const roundYield=roundTest.edges.find(e=>!e.round&&e.b.out.some(n=>n.round)&&Drivers.__roundClear({e}));assert(roundYield,'no free roundabout yield fixture');const yieldBus={};Drivers.__moveIndexedVehicle(yieldBus,'bus',{x:roundYield.b.x,y:roundYield.b.y});assert(!Drivers.__roundClear({e:roundYield}),'car failed to yield to a bus occupying the roundabout entry');Drivers.__indexVehicles();\nassert(maxBay>.5,'buses never pulled into a bay');\nconst pausedCars=Drivers.fleet.splice(0);const boardBus=Drivers.buses.find(b=>b.r.stops.some(st=>st.s>.1));assert(boardBus,'no bus stop fixture');\nconst boardStop=boardBus.r.stops.find(st=>st.s>.1);for(const q of Drivers.buses)if(q!==boardBus)q.layover=5;boardBus.layover=0;boardBus.wait=0;boardBus.bay=0;boardBus.s=boardStop.s-.02;boardBus.dir=1;const at=Drivers.placeBus({...boardBus,bay:1});const waiting=R.makePed(at.x+.2,at.y+.2);R.peds=[waiting];Drivers.__indexVehicles();Drivers.__updateBuses(.05,R);assert(boardBus.wait>0&&(boardBus.boarders||[]).length>0,'bus did not hold the doors for a boarder');waiting.gone=true;Drivers.__updateBuses(.05,R);assert(boardBus.wait===0,'bus stayed stopped after the boarder left');R.peds=[];for(const q of Drivers.buses)q.layover=0;Drivers.fleet.push(...pausedCars);Drivers.__indexVehicles();\nconst terminalBus=Drivers.buses[0],terminalPath=terminalBus.r,terminalState={r:terminalBus.r,servicePath:terminalBus.servicePath,s:terminalBus.s,retired:terminalBus.retired,layover:terminalBus.layover,wait:terminalBus.wait,bay:terminalBus.bay},terminalReturn=terminalPath.returnPath;terminalPath.returnPath=null;terminalBus.r=terminalPath;terminalBus.servicePath=terminalPath;terminalBus.s=terminalPath.len;terminalBus.layover=0;terminalBus.retired=false;terminalBus.fadeRemaining=0;terminalBus.pendingReturn=null;terminalBus.terminalHold=false;const terminalEnd=terminalPath.pts.at(-1),terminalAtEdge=Math.min(terminalEnd[0],terminalEnd[1],GRID-terminalEnd[0],GRID-terminalEnd[1])<.02;Drivers.update(.05,R);if(terminalAtEdge){assert(terminalBus.retired&&terminalBus.fadeRemaining>0&&Drivers.visibleBuses.includes(terminalBus),'boundary departure did not remain visible during fade');const fp=Drivers.placeBus(terminalBus);assert(Drivers.nearbyVehicles(fp.x,fp.y,.1).some(q=>q.actor===terminalBus),'boundary departure lost occupancy while fading');Drivers.update(1,R);assert(!Drivers.visibleBuses.includes(terminalBus)&&!Drivers.nearbyVehicles(fp.x,fp.y,.1).some(q=>q.actor===terminalBus),'finished fade retained visibility or occupancy');}else{assert(terminalBus.layover>0,'unmatched in-board bus skipped terminal dwell');terminalBus.layover=.01;Drivers.update(.05,R);assert(terminalBus.retired&&terminalBus.s===terminalPath.len&&Drivers.visibleBuses.includes(terminalBus)&&Drivers.busOpacity(terminalBus)>0,'unmatched in-board bus did not remain visible during terminal fade');Drivers.update(1,R);assert(!Drivers.visibleBuses.some(b=>b.id===terminalBus.id),'fully faded in-board terminal remained visible');}const slotFleet=Drivers.buses.splice(1),dispatchPos=Drivers.placeBus({...terminalBus,r:terminalBus.servicePath,s:0,bay:0});terminalBus.dispatchWait=.01;Drivers.__indexVehicles();Drivers.__updateBuses(.05,{nearPeds:()=>[{x:dispatchPos.x,y:dispatchPos.y,state:'walk'}]});assert(Drivers.buses[0]===terminalBus&&terminalBus.dispatchWait===1,'new bus entered an occupied departure');terminalBus.dispatchWait=.01;Drivers.__updateBuses(.05,{});const newBus=Drivers.buses[0];assert(newBus!==terminalBus&&newBus.id!==terminalBus.id&&newBus.s===0&&terminalBus.s===terminalPath.len,'renewed service must dispatch a distinct trip at the mapped entry');Drivers.buses.splice(0,1,terminalBus,...slotFleet);\nterminalPath.returnPath=terminalReturn;Object.assign(terminalBus,terminalState);Drivers.__indexVehicles();\nconst pairedRoute=Drivers.__busRoutes().find(r=>r.returnPath&&!r.throughReturn);assert(pairedRoute,'no matched in-board return route');const pairedBus=Drivers.buses.find(b=>b.kind===pairedRoute.kind&&String(b.num)===String(pairedRoute.num));assert(pairedBus,'no vehicle for paired line');/* Stage a fresh arrival on the paired route. A stop dwell on the previous trip belongs to its own route and stop index. */pairedBus.r=pairedRoute;pairedBus.wait=0;pairedBus.stop=-1;pairedBus.bay=0;pairedBus.retired=false;const outbound=pairedBus.r,terminalGap=Math.hypot(outbound.pts.at(-1)[0]-outbound.returnPath.pts[0][0],outbound.pts.at(-1)[1]-outbound.returnPath.pts[0][1]);assert(terminalGap<.18,'matched bus return has a visible terminal gap: '+terminalGap);pairedBus.s=outbound.len;pairedBus.layover=0;pairedBus.retired=false;pairedBus.pendingReturn=null;pairedBus.fadeRemaining=0;pairedBus.fadeInRemaining=0;Drivers.update(.05,R);assert(pairedBus.layover>0&&pairedBus.terminalHold&&pairedBus.r===outbound,'bus did not remain present through its terminal dwell');pairedBus.layover=.01;Drivers.update(.05,R);assert(pairedBus.retired&&pairedBus.r===outbound&&Drivers.visibleBuses.includes(pairedBus),'matched bus skipped its visible transition fade');Drivers.update(1,R);\nif(pairedBus.transitionBlocked){\n const start=Drivers.placeBus({...pairedBus,r:outbound.returnPath,s:0,bay:0});\n const occupied=()=>Drivers.nearbyVehicles(start.x,start.y,1,false).some(q=>q.actor!==pairedBus&&Drivers.__vehicleFootprintsOverlap(pairedBus.kind,start,q.kind,q.p));\n assert(occupied(),'connected return blocked without an overlapping vehicle');\n for(let i=0;i<40&&pairedBus.transitionBlocked;i++){\n  assert(pairedBus.retired&&pairedBus.pendingReturn===outbound.returnPath&&Drivers.visibleBuses.includes(pairedBus)&&Drivers.busOpacity(pairedBus)===1,'blocked trolleybus disappeared or lost its trip');\n  const wasOccupied=occupied();\n  Drivers.update(.05,R);\n  if(pairedBus.transitionBlocked)assert(wasOccupied,'return did not resume when departure cleared');\n }\n}\nassert(pairedBus.r===outbound.returnPath&&pairedBus.s<.1&&!pairedBus.retired&&pairedBus.fadeInRemaining>0,'matched bus did not resume on connected return: '+JSON.stringify({id:pairedBus.id,r:pairedBus.r.id,expected:outbound.returnPath?.id,s:pairedBus.s,retired:pairedBus.retired,fade:pairedBus.fadeRemaining,fadeIn:pairedBus.fadeInRemaining,pending:pairedBus.pendingReturn?.id,service:pairedBus.servicePath?.id}));pairedBus.r=outbound;pairedBus.s=.5;pairedBus.layover=0;pairedBus.retired=false;pairedBus.terminalHold=false;pairedBus.pendingReturn=null;pairedBus.fadeInRemaining=0;\nassert(offRoadCars===0,'car footprint left road: '+offRoadCars+'/'+carSamples);\nassert(offRoadBuses===0,'bus footprint left road: '+offRoadBuses+'/'+busSamples);\nconst indexedCar=Drivers.fleet[0],indexedPose=Drivers.place(indexedCar),localVehicles=Drivers.nearbyVehicles(indexedPose.x,indexedPose.y,0);assert(localVehicles.some(q=>q.actor===indexedCar),'nearby index omitted a car at its own pose');assert(localVehicles.length<Drivers.fleet.length+Drivers.visibleBuses.length,'nearby index returned the whole traffic fleet');\nconst trafficDiag=Drivers.diagnostics();assert(trafficDiag.cars===Drivers.fleet.length&&trafficDiag.buses===Drivers.visibleBuses.length&&trafficDiag.signals.red+trafficDiag.signals.amber+trafficDiag.signals.green===Drivers.signals.length,'traffic diagnostics snapshot incomplete');\nconst moved=Drivers.fleet.filter(c=>(c.distance||0)>.5).length;\nassert(moved>=Drivers.fleet.length*.75,'too many immobile cars: '+moved+'/'+Drivers.fleet.length);\nassert(maxStuck<45,'car recovery did not bound deadlock');\nassert(Drivers.buses.length>30&&Drivers.routes>20,'bus lines still restricted to centre');\nconst replacedRoute=Drivers.buses[0],representedPose=Drivers.placeBus(replacedRoute),replacementId=Drivers.busReplacement({...representedPose,kind:replacedRoute.kind,num:replacedRoute.num,lineKnown:true,bearing:(representedPose.ang*180/Math.PI+450)%360});assert(replacementId===replacedRoute.id,'departure binding failed');\nSofiaLive={covered:k=>k===replacedRoute.kind,list:k=>k===replacedRoute.kind?[{kind:k,num:replacedRoute.num,lineKnown:true,replacementId,id:'live:test',source:'live'}]:[]};\nconst mixedFleet=Drivers.visibleBuses;\nassert(mixedFleet.some(b=>b.source==='live'),'live bus was not presented');\nassert(!mixedFleet.some(b=>b.id===replacedRoute.id),'represented simulated route duplicated');\nassert(mixedFleet.some(b=>b.source!=='live'&&String(b.num)!==String(replacedRoute.num)),'unrepresented simulated routes disappeared');\nSofiaLive={covered:()=>false,list:()=>[]};\nconst outsideBuses=Drivers.buses.filter(b=>{const p=Drivers.placeBus(b);return !g.unlocked(Math.floor(p.x),Math.floor(p.y));}).length;\nassert(outsideBuses>0,'buses clipped to expansion');\nassert(Drivers.signals.length>0,'no junction lights');\nif(SOFIA_SIGNAL_SNAPSHOT){assert(Drivers.signalSource.kind==='osm','mapped signal data ignored');assert(Drivers.signals.every(s=>s.source==='osm'),'invented signals mixed into mapped network');}else assert(Drivers.signalSource.kind==='inferred'&&Drivers.signals.length>15,'inferred signal fallback missing');\nfor(const s of Drivers.signals){for(let t=0;t<16;t+=.1)assert(!(Drivers.phase(s,s.dx,s.dy,t).green&&Drivers.phase(s,-s.dy,s.dx,t).green),'conflicting green signals');const amberAt=((.43*16-s.offset)%16+16)%16,clearAt=((.48*16-s.offset)%16+16)%16;const a=Drivers.phase(s,s.dx,s.dy,amberAt),cross=Drivers.phase(s,-s.dy,s.dx,amberAt),allA=Drivers.phase(s,s.dx,s.dy,clearAt),allB=Drivers.phase(s,-s.dy,s.dx,clearAt);assert(a.amber&&cross.red,'amber must clear against a red crossing approach');assert(allA.red&&allB.red,'junction must retain an all-red clearance interval');const close=.01,far=.4;assert(!Drivers.mustStopSignal(s,s.dx,s.dy,amberAt,.5,close),'amber must allow a vehicle too close to stop to clear');assert(Drivers.mustStopSignal(s,s.dx,s.dy,amberAt,.2,far),'amber must stop a vehicle with safe braking distance');assert(Drivers.mustStopSignal(s,s.dx,s.dy,clearAt,.5,close),'red must always stop even close to the line');}\nconst oldTrams=Trams.list();Trams.setLive([oldTrams[0]]);assert(Trams.list().length>1,'partial live feed erased other simulated lines');Trams.setLive(null);const oneLive={...oldTrams[0],source:'live'};SofiaLive={covered:k=>k==='tram',list:k=>k==='tram'?[oneLive]:[]};const partialTrams=Trams.list();assert(partialTrams.some(t=>t.source==='live')&&partialTrams.some(t=>t.source!=='live'),'partial SofiaLive tram feed hid unrepresented simulated routes');SofiaLive={covered:()=>false,list:()=>[]};\nconst from=g.findSpot(48,48,1,1,false),to=g.findSpot(from.x+3,from.y+2,1,1,false);\nassert(from&&to,'pedestrian fixture missing');\nconst p=R.makePed(from.x+.5,from.y+.5);p.tx=to.x+.5;p.ty=to.y+.5;R.peds=[p];\nlet maxStep=0;R.vehicleAt=()=>false;R.vehicleNear=()=>false;\nfor(let i=0;i<900;i++){\n R.buildPedGrid();const x=p.x,y=p.y;R.moveTo(p,p.tx,p.ty,.016,.1);\n maxStep=Math.max(maxStep,Math.hypot(p.x-x,p.y-y));assert(R.walkable(p.x,p.y),'pedestrian entered a building');\n}\nassert(maxStep<.045,'pedestrian movement jumped');\nassert(Math.hypot(p.x-p.tx,p.y-p.ty)<.2,'pedestrian failed to reach its destination');\nconst networkReturns=Drivers.__busRoutes().filter(r=>r.returnPath&&r.returnPath.networkReturn);assert(networkReturns.length>0,'no legal road-network bus return routes were constructed');const zeroJoinPath=networkReturns.find(r=>Drivers.__legalBusConnector(r.pts.at(-1),r.pts.at(-1)));assert(zeroJoinPath,'identical endpoints on a validated road lost their zero-length connector');assert(Drivers.__legalBusConnector(zeroJoinPath.pts.at(-1),zeroJoinPath.pts.at(-1)).length===1,'zero-length connector added artificial travel distance');for(const r of networkReturns){assert(Math.hypot(r.returnPath.pts[0][0]-r.pts.at(-1)[0],r.returnPath.pts[0][1]-r.pts.at(-1)[1])<.01&&Math.hypot(r.returnPath.pts.at(-1)[0]-r.pts[0][0],r.returnPath.pts.at(-1)[1]-r.pts[0][1])<.01,'network return endpoints do not meet the scheduled run');}const boundaryRun=Drivers.__busRoutes().find(r=>!r.returnPath&&Math.min(r.pts.at(-1)[0],r.pts.at(-1)[1],GRID-r.pts.at(-1)[0],GRID-r.pts.at(-1)[1])<.02);assert(boundaryRun,'no unmatched bus run ending at the board edge');const boundaryBus=Drivers.buses.find(b=>b.r===boundaryRun)||Drivers.buses[0];assert(boundaryBus,'missing simulated bus for boundary run');const heldNode={x:2,y:3};Object.assign(boundaryBus,{r:boundaryRun,servicePath:boundaryRun,s:boundaryRun.len-.01,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,bay:1,junctions:new Set()});assert(Drivers.__claimJunction(boundaryBus,heldNode,100),'could not add held-crossing fade fixture');R.peds=[];Drivers.__tickOfflineBus(.05,R);const boundaryPose=Drivers.placeBus(boundaryBus);assert(boundaryBus.retired&&boundaryBus.fadeRemaining>0,'unmatched boundary bus did not enter fade-out');assert(Math.abs(boundaryBus.bay-.87)<1e-6,'boundary fade reset the smoothed curb offset and shifted the bus laterally');assert(Drivers.__junctionHeld(boundaryBus,heldNode),'visible fading bus released its junction claim before clearing');assert(Drivers.visibleBuses.includes(boundaryBus),'fading boundary bus left the visible fleet');assert(Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'visible fading bus lost collision occupancy');assert(Drivers.busOpacity(boundaryBus)===1,'boundary bus was not fully visible at retirement');Drivers.__tickOfflineBus(.3,R);assert(Drivers.busOpacity(boundaryBus)===1,'boundary bus became translucent during route retirement');assert(Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'fading bus stopped occupying its collision bucket before disappearing');Drivers.__tickOfflineBus(1,R);assert(!Drivers.__junctionHeld(boundaryBus,heldNode),'fully faded bus retained its junction claim');assert(Drivers.busOpacity(boundaryBus)===1&&!Drivers.visibleBuses.includes(boundaryBus),'fully faded boundary bus remained visible');assert(!Drivers.nearbyVehicles(boundaryPose.x,boundaryPose.y,.1).some(q=>q.actor===boundaryBus),'fully faded bus retained collision occupancy');const reciprocal=Drivers.__busRoutes().find(r=>r.returnPath&&!r.throughReturn);assert(reciprocal,'no reciprocal route fixture');const reciprocalBus=Drivers.buses.find(b=>b.r===reciprocal)||Drivers.buses[1];Object.assign(reciprocalBus,{r:reciprocal,servicePath:reciprocal,s:reciprocal.len,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,fadeInRemaining:0,bay:.5,junctions:new Set()});const oldEnd=reciprocal.pts.at(-1),returnPath=reciprocal.returnPath;assert(Math.hypot(oldEnd[0]-returnPath.pts[0][0],oldEnd[1]-returnPath.pts[0][1])<1e-4,'return geometry does not start at the old terminal');Drivers.__tickOfflineBus(.05,R);assert(reciprocalBus.layover>0&&reciprocalBus.terminalHold&&!reciprocalBus.retired&&Drivers.busOpacity(reciprocalBus)===1,'reciprocal terminal did not remain visible during dwell');let rp=Drivers.placeBus(reciprocalBus);assert(Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'reciprocal terminal lost collision occupancy');reciprocalBus.layover=.01;Drivers.__tickOfflineBus(.05,R);assert(reciprocalBus.retired&&Drivers.visibleBuses.includes(reciprocalBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'matched bus did not retain occupancy during transition fade');const returnCandidate=Drivers.placeBus({...reciprocalBus,r:returnPath,s:0,bay:0}),returnSize=VehicleGeometry.size(reciprocalBus.kind),returnUx=Math.cos(returnCandidate.ang),returnUy=Math.sin(returnCandidate.ang),cornerPed={x:returnCandidate.x+returnUx*(returnSize.l-.01)-returnUy*(returnSize.w-.005),y:returnCandidate.y+returnUy*(returnSize.l-.01)+returnUx*(returnSize.w-.005),state:'crossing'},cornerDistance=Math.hypot(cornerPed.x-returnCandidate.x,cornerPed.y-returnCandidate.y);assert(cornerDistance>Math.hypot(returnSize.l,returnSize.w)/2+.12&&cornerDistance<=Math.hypot(returnSize.l,returnSize.w)+.12,'front-corner fixture does not distinguish the under-sized pedestrian query');R.nearPeds=(x,y,r)=>Math.hypot(cornerPed.x-x,cornerPed.y-y)<=r?[cornerPed]:[];const returnBlocker={id:'return-footprint-blocker'},blockerPose={x:returnCandidate.x,y:returnCandidate.y,ang:returnCandidate.ang};const terminalClaim={x:-20,y:-20};assert(Drivers.__claimJunction(reciprocalBus,terminalClaim,100),'could not add retained terminal claim');Drivers.__tickOfflineBus(1,R);assert(reciprocalBus.retired&&reciprocalBus.transitionBlocked&&Drivers.visibleBuses.includes(reciprocalBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'blocked return pose did not remain faintly visible and indexed');assert(Drivers.__junctionHeld(reciprocalBus,terminalClaim),'blocked return released its occupied terminal crossing');R.nearPeds=()=>[];R.networkTrams=[{x:returnCandidate.x,y:returnCandidate.y,dx:returnUx,dy:returnUy,source:'sim'}];Drivers.__tickOfflineBus(.05,R);assert(reciprocalBus.transitionBlocked,'overlapping tram snapshot did not block return entry');R.networkTrams=[];Drivers.__tickOfflineBus(.05,R,{actor:returnBlocker,kind:'sedan',p:blockerPose});assert(reciprocalBus.transitionBlocked,'overlapping vehicle footprint did not block return entry');Drivers.__tickOfflineBus(.05,R);assert(reciprocalBus.r===returnPath&&reciprocalBus.s===0&&!reciprocalBus.retired,'matched bus failed to switch onto its connected return');assert(!Drivers.__junctionHeld(reciprocalBus,terminalClaim),'successful return retained stale terminal junction claim');assert(Drivers.busOpacity(reciprocalBus)===1&&Drivers.visibleBuses.includes(reciprocalBus),'returning bus became translucent during its route switch');for(let i=0;i<8;i++){Drivers.__tickOfflineBus(.05,R);rp=Drivers.placeBus(reciprocalBus);assert(VehicleGeometry.roadClear('bus',rp.x,rp.y,rp.ang),'return transition left its validated road geometry');}assert(Drivers.busOpacity(reciprocalBus)===1&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===reciprocalBus),'returning bus became translucent or lost collision occupancy');const interiorPath=Drivers.__busRoutes().find(r=>!r.returnPath&&Math.min(r.pts.at(-1)[0],r.pts.at(-1)[1],GRID-r.pts.at(-1)[0],GRID-r.pts.at(-1)[1])>=.02);assert(interiorPath,'no unmatched interior endpoint fixture');const interiorHasTerminalStop=interiorPath.stops.some(st=>interiorPath.len-st.s<=.32);const interiorBus=Drivers.buses.find(b=>b.r===interiorPath)||Drivers.buses[1];Drivers.buses.splice(0,Drivers.buses.length,interiorBus);Object.assign(interiorBus,{r:interiorPath,servicePath:interiorPath,s:interiorPath.len,v:1,dir:1,wait:0,layover:0,retired:false,fadeRemaining:0,fadeInRemaining:0,bay:0,terminalHold:false,junctions:new Set()});Drivers.__tickOfflineBus(.05,R);if(interiorHasTerminalStop)assert(interiorBus.layover>0&&interiorBus.terminalHold&&Drivers.visibleBuses.includes(interiorBus),'mapped-stop interior layover vanished during dwell');else assert(interiorBus.retired&&interiorBus.layover===0&&!interiorBus.terminalHold&&Drivers.visibleBuses.includes(interiorBus),'unmatched interior endpoint claimed an unsupported terminal dwell');rp=Drivers.placeBus(interiorBus);assert(Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus),'unmatched interior terminal lost collision occupancy');if(interiorHasTerminalStop){interiorBus.layover=.01;Drivers.__tickOfflineBus(.05,R);}assert(interiorBus.retired&&Drivers.visibleBuses.includes(interiorBus)&&Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus),'interior bus did not fade while remaining collision-visible');Drivers.__tickOfflineBus(1,R);assert(!Drivers.visibleBuses.includes(interiorBus)&&!Drivers.nearbyVehicles(rp.x,rp.y,.1).some(q=>q.actor===interiorBus)&&interiorBus.dispatchWait>0,'interior bus vanished without clearing collision or dispatch hold');\nreturn {buildings:g.buildings.length,legacyBuildings:migrated.buildings.length,cars:Drivers.fleet.length,moved,buses:Drivers.buses.length,outsideBuses,busRuns:Drivers.routes,trams:Trams.list().length,signals:Drivers.signals.length,signalSource:Drivers.signalSource,carSamples,offRoadCars,busSamples,offRoadBuses,rounds:{...Drivers.rounds,peakOnRing:maxOnRing,peakWithExit:maxWithExit,fixture:route},pairedBusRuns:Drivers.diagnostics().pairedBusRuns,linkedBusRuns:Drivers.diagnostics().linkedBusRuns,validatedReverseRuns:Drivers.__busRoutes().filter(r=>r.returnPath&&r.returnPath.reverseOf===r).length,networkReturnRuns:networkReturns.length,unmatchedRuns:Drivers.__busRoutes().filter(r=>!r.returnPath).length,maxBay:+maxBay.toFixed(2),maxStuck:+maxStuck.toFixed(2),maxPedStep:+maxStep.toFixed(4),routing:Drivers.diagnostics().routing,busEndpointAudit:(()=>{const routes=Drivers.__busRoutes(),edge=p=>Math.min(p[0],p[1],GRID-p[0],GRID-p[1])<.02,unmatched=routes.filter(r=>!r.returnPath),returns=routes.filter(r=>r.returnPath),types={direct:0,reverse:0,network:0,linked:0,other:0};for(const r of returns){if(r.returnPath===routes.find(q=>q.id===r.returnPath.id))types.direct++;else if(r.returnPath.reverseOf===r)types.reverse++;else if(r.returnPath.networkReturn)types.network++;else if(r.returnPath.linkedRoute)types.linked++;else types.other++;}return {total:routes.length,unmatched:unmatched.length,unmatchedAtBoundary:unmatched.filter(r=>edge(r.pts.at(-1))).length,unmatchedInterior:unmatched.filter(r=>!edge(r.pts.at(-1))).length,returnRoutes:returns.length,returnTypes:types,returnEndpointGaps:returns.map(r=>Math.hypot(r.pts.at(-1)[0]-r.returnPath.pts[0][0],r.pts.at(-1)[1]-r.returnPath.pts[0][1])).sort((a,b)=>a-b).slice(-3),unmatchedSamples:unmatched.slice(0,8).map(r=>({id:r.id,start:r.pts[0],end:r.pts.at(-1),endEdge:edge(r.pts.at(-1))}))};})()};\n\n";
const paintedJoinChecks = `
const joinWorld=new Game();
const renderer=Object.create(Renderer.prototype);
Object.assign(renderer,{g:joinWorld,peds:[],_pg:null});
const expect=(ok,message)=>{if(!ok)throw new Error(message);};
expect(joinWorld.paint('road',56,42,true).ok,'mapped join fixture could not be painted');
Drivers.update(0,renderer);
const links=StreetGeometry.paintedConnections(joinWorld);
const link=links.links.find(q=>q.x===56&&q.y===42);
expect(link&&link.b[0]===55.53&&link.b[1]===42.1,'apron did not meet the mapped road node');
expect(link.parts.every(q=>joinWorld.realRoad[joinWorld.idx(q.x,q.y)]&&!joinWorld.track[joinWorld.idx(q.x,q.y)]),'apron left reserved street land');
const graph=Drivers.__roundTest();
const edge=graph.edges.find(e=>e.connector&&!e.closed&&e.a.x===56.5&&e.a.y===42.5);
expect(edge&&edge.twin.b===edge.a,'painted approach did not add directed edges');
const mapped=edge.b.out.find(e=>!e.custom&&graph.legalTurn(edge,e,'sedan')&&graph.legalTurn(e.twin,edge.twin,'sedan'));
expect(mapped&&mapped.name==='6-ти септември','apron was not navigable to and from the mapped street');
for(const [a,b] of [[edge,mapped],[mapped.twin,edge.twin]]){
  const lane=graph.laneOffset(a,0,'sedan');
  const next=graph.laneOffset(b,lane.idx,'sedan');
  for(let i=0;i<=20;i++){
    const t=i/20;
    const enter={e:a,s:a.len-Math.min(a.len,.45)*t,off:lane.off,lane:lane.idx,kind:'sedan',next:b};
    const leave={e:b,s:Math.min(b.len,.45)*t,off:next.off,lane:next.idx,kind:'sedan',prev:a,prevOff:lane.off};
    for(const car of [enter,leave]){
      const p=Drivers.place(car);
      expect(Drivers.__roadClear(car.kind,p.x,p.y,p.ang),'car footprint left the road during a painted connection turn');
    }
  }
}
expect(renderer.onCarriageway(56.10,42.33),'pedestrian checks did not see the new paved approach');
const {x,y}=link.parts[0], railCell=joinWorld.idx(x,y);
joinWorld.track[railCell]=1;
joinWorld.roadRevision++;
Drivers.update(0,renderer);
expect(edge.closed&&edge.twin.closed,'painted approach remained active after rail reservation');
expect(!StreetGeometry.paintedConnections(joinWorld).links.some(q=>q.x===56&&q.y===42),'painted apron crossed rail');
const junction=Drivers.signals[0],car={distance:3},bus={distance:12};
const walker={x:junction.x,y:junction.y,state:'walk'};
expect(Drivers.reservePedestrianCrossing(walker,walker.x,walker.y),'pedestrian could not reserve an open mapped crossing');
expect(!Drivers.__reserveVehicleCrossing(car,junction,.23,.175,renderer),'car entered a pedestrian reservation');
expect(!Drivers.__reserveVehicleCrossing(bus,junction,.385,.34,renderer),'bus entered a pedestrian reservation');
Drivers.updatePedestrianCrossing(walker,false);
expect(Drivers.__reserveVehicleCrossing(car,junction,.23,.175,renderer),'junction stayed locked after pedestrian exit');
car.distance+=.54;
expect(!Drivers.__reserveVehicleCrossing(bus,junction,.385,.34,renderer),'bus entered before the car cleared the box');
expect(!Drivers.reservePedestrianCrossing(walker,walker.x,walker.y),'pedestrian entered before the car cleared the box');
car.distance+=.10;
expect(Drivers.__reserveVehicleCrossing(bus,junction,.385,.34,renderer),'bus could not reserve the cleared junction');
bus.distance+=.90;
expect(!Drivers.__reserveVehicleCrossing(car,junction,.23,.175,renderer),'a car entered before the full bus cleared');
bus.distance+=.06;
expect(Drivers.reservePedestrianCrossing(walker,walker.x,walker.y),'crossing did not reopen after the bus cleared');
Drivers.updatePedestrianCrossing(walker,false);

Drivers.fleet.splice(0);
Drivers.__updateBuses(0,renderer);
const fullFleet=Drivers.buses.slice();
const directional=fullFleet.find(b=>b.r.id==='3:shape:1swk27t');
expect(directional,'missing trolleybus route 3 signal fixture');
const nearbySignals=directional.r.lights.filter(q=>Math.abs(q.s-57.922981866370705)<.001);
expect(nearbySignals.length>=2,'nearby opposing signal fixture changed');
const routeSignals=Drivers.__busJunctionEvents(directional.r).filter(q=>q.sig&&Math.abs(q.s-57.922981866370705)<.001);
expect(routeSignals.length===1&&routeSignals[0].sig.heads.some(h=>h.dx*routeSignals[0].dx+h.dy*routeSignals[0].dy>.8),
  'bus route was assigned an opposing carriageway signal');
const signalEvent=routeSignals[0],testSignal=signalEvent.sig;
const redTime=((.48*16-testSignal.offset)%16+16)%16;
const facing=Drivers.phase(testSignal,signalEvent.dx,signalEvent.dy,redTime);
// The .48 sample is red for the signal's reference axis. Select a red
// time for this route's actual approach if it is the perpendicular group.
const stopTime=facing.red?redTime:redTime+8;
const signalBus={...directional,s:signalEvent.s-VehicleGeometry.size(directional.kind).l-.05,wait:0,layover:0,bay:0};
Drivers.buses.splice(0,Drivers.buses.length,signalBus);
joinWorld.vt=stopTime;
Drivers.__indexVehicles();
Drivers.__updateBuses(.05,renderer);
const signalLine=signalEvent.s-VehicleGeometry.size(signalBus.kind).l-.045;
expect(signalBus.s<=signalLine+1e-6,'trolleybus crossed the applicable red signal');
Drivers.buses.splice(0,Drivers.buses.length,...fullFleet);
const junctionBus=fullFleet.find(b=>{
  const events=Drivers.__busJunctionEvents(b.r);
  return events.some(q=>!q.sig&&events.every(other=>other===q||Math.abs(other.s-q.s)>.6)&&
    b.r.stops.every(stop=>Math.abs(stop.s-q.s+.385)>.12));
});
expect(junctionBus,'no unsignalized bus crossing fixture on the shipped network');
const busEvents=Drivers.__busJunctionEvents(junctionBus.r);
const event=busEvents.find(q=>!q.sig&&busEvents.every(other=>other===q||Math.abs(other.s-q.s)>.6)&&
  junctionBus.r.stops.every(stop=>Math.abs(stop.s-q.s+.385)>.12));
const line=event.s-VehicleGeometry.size(junctionBus.kind).l-.045;
const busAtLine={...junctionBus,s:line-.005,wait:0,bay:0,junctions:new Set()};
Drivers.buses.splice(0,Drivers.buses.length,busAtLine);
const crossingWalker={x:event.node.x,y:event.node.y,state:'walk'};
expect(Drivers.reservePedestrianCrossing(crossingWalker,crossingWalker.x,crossingWalker.y),'walker could not claim unsignalized junction');
Drivers.__tickOfflineBus(.05,renderer);
expect(Math.abs(busAtLine.s-line)<1e-6,'bus did not yield at the unsignalized stop line');
Drivers.updatePedestrianCrossing(crossingWalker,false);
Drivers.__tickOfflineBus(.05,renderer);
expect(busAtLine.s>line,'bus did not continue after the pedestrian cleared');
Drivers.__releaseJunction(busAtLine);

const lines=new Set();
const departureFixtures=fullFleet.filter(b=>!b.r.returnPath&&b.kind==='bus').sort((a,b)=>a.r.len-b.r.len).filter(b=>{
  if(lines.has(b.num))return false;
  lines.add(b.num);
  return true;
}).slice(0,3);
expect(departureFixtures.length===3,'not enough unpaired bus lines for the offline service fixture');
for(const initial of departureFixtures){
  Drivers.buses.splice(0,Drivers.buses.length,initial);
  initial.s=0;
  const seen=new Set([initial.id]);
  let prior=initial,retired=0;
  for(let i=0;i<6000&&seen.size<4;i++){
    joinWorld.vt=i*.05;
    Drivers.__tickOfflineBus(.05,renderer);
    const active=Drivers.buses[0];
    if(active!==prior){
      expect(prior.retired&&prior.s===prior.r.len,'bus identity changed before its trip ended');
      expect(!seen.has(active.id)&&active.s===0&&active.r===initial.r,'offline dispatch reused an identity or changed run: '+JSON.stringify({initial:initial.r.id,service:initial.servicePath?.id,active:active.r.id,activeService:active.servicePath?.id,trip:active.trip}));
      seen.add(active.id);retired++;
    }
    if(!active.retired&&!(active.layover>0)){
      const p=Drivers.placeBus(active);
      expect(VehicleGeometry.roadClear(active.kind,p.x,p.y,p.ang),'offline trip left the mapped road');
    }
    prior=active;
  }
  expect(retired>=3,'offline route did not sustain three departures: '+JSON.stringify({
    route:initial.r.id, departures:retired, s:prior.s, len:prior.r.len, wait:prior.wait,
    retired:prior.retired, dispatchWait:prior.dispatchWait
  }));
}
`;
const parkingChecks = `
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const g=new Game();
Drivers.update(0,{g});
const bay=Drivers.parkingBays.find(q=>q.e.name==='Георги С. Раковски');
assert(bay&&bay.marks.length===3,'no designated curb parking on the mapped street');
const graph=Drivers.__roundTest();
const residential=graph.edges.find(e=>e.sourceWayId==='1315708657');
for(const e of [residential,bay.e]){
  for(const kind of ['sedan','van']){
    const pose=(edge,k)=>Drivers.place({e:edge,s:edge.len/2,kind:k,lane:0,off:graph.laneOffset(edge,0,k).off});
    const p=pose(e,kind),q=pose(e.twin,'sedan');
    assert(!Drivers.__vehicleFootprintsOverlap(kind,p,'sedan',q),'oncoming traffic overlaps on '+e.id);
    assert(Drivers.__roadClear(kind,p.x,p.y,p.ang),'through lane left the road');
  }
}
const lane=graph.laneOffset(bay.e,0,'sedan');
const car={id:'parking-test',kind:'sedan',e:bay.e,s:bay.entry,off:lane.off,lane:lane.idx,v:.60,speed:.28,seed:27};
Drivers.fleet.splice(0,Drivers.fleet.length,car);
Drivers.__pauseAdmission();
Drivers.__indexVehicles();
assert(Drivers.__startParking(car,bay,{}),'a car could not claim a clear test bay');
let parkedAt=null,parkedFrames=0,last=Drivers.place(car),largestStep=0,blocker=null;
for(let i=0;i<460;i++){
  if(i===270){
    assert(blocker&&car.parking?.phase==='parked','car pulled out into an occupied through lane');
    Drivers.fleet.splice(Drivers.fleet.indexOf(blocker),1);
    Drivers.__indexVehicles();
  }
  g.vt=i*.05;
  Drivers.update(.05,{g});
  const p=Drivers.place(car);
  largestStep=Math.max(largestStep,Math.hypot(p.x-last.x,p.y-last.y));
  assert(Drivers.__roadClear(car.kind,p.x,p.y,p.ang),'parking maneuver drove off the road');
  assert(car.id==='parking-test','vehicle identity changed while parking');
  if(car.parking?.phase==='parked'){
    parkedAt??=p;parkedFrames++;
    if(!blocker){
      blocker={...car,id:'merge-blocker',parking:null,s:bay.center-.6,v:.001,speed:0,seed:53};
      Drivers.fleet.push(blocker);
      Drivers.__indexVehicles();
    }
    assert(Math.hypot(p.x-parkedAt.x,p.y-parkedAt.y)<1e-7,'car drifted while parked');
    assert(Drivers.nearbyVehicles(p.x,p.y,.1).some(q=>q.actor===car),'parked car disappeared from collision queries');
  }
  if(parkedAt&&!car.parking)break;
  last=p;
}
assert(parkedFrames>=80&&car.s>=bay.exit&&!bay.driver&&!car.parking,'car failed to dwell and merge out of its bay');
assert(largestStep<.045,'car jumped while pulling into or out of a bay');
const parking=Drivers.diagnostics().parking;
assert(parking.arrivals===1&&parking.departures===1,'parking diagnostics lost a completed stop');
g.t=(1+8/24-.665)*420;
Drivers.seed(114);
assert(Drivers.fleet.length===114,'weekday rush failed to seed its full fleet');
const rushKinds=new Set(Drivers.fleet.map(c=>c.kind));
assert(['sedan','hatch','taxi','police','van','semi'].every(kind=>rushKinds.has(kind)),'rush did not exercise every road vehicle category');
let rushPoses=0;
for(let i=0;i<400;i++){
  g.vt=30+i*.05;
  Drivers.update(.05,{g});
  if(i%20!==0)continue;
  for(const c of Drivers.fleet){
    const p=Drivers.place(c);rushPoses++;
    assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang),'rush-hour vehicle left the road: '+c.kind);
  }
  assert(new Set(Drivers.fleet.map(c=>c.id)).size===Drivers.fleet.length,'rush-hour car identity was duplicated');
}
const rush=Drivers.diagnostics();
assert(rush.targetCars===114&&rush.cars===114&&rushPoses===2280,'rush-hour demand or sample size changed unexpectedly');
assert(rush.throughput.travelTiles>0&&rush.throughput.delaySeconds>0&&rush.throughput.junctionsCleared>0,'rush-hour telemetry did not record movement, delay and throughput');
return {parking,parkedFrames,largestStep,rushCars:rush.cars,rushPoses,throughput:rush.throughput};

`;
const boardingChecks = `
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const g=new Game(),r=Object.create(Renderer.prototype);
Object.assign(r,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.update(0,r);
Drivers.__updateBuses(0,r);
const bus=Drivers.buses.find(b=>b.r.stops.some(s=>s.s>.1&&s.s<b.r.stops.at(-1).s));
const stop=bus.r.stops.find(s=>s.s>.1);
Drivers.buses.splice(0,Drivers.buses.length,bus);
Drivers.fleet.splice(0);
bus.s=stop.s-.02;bus.wait=0;bus.layover=0;
const door=Drivers.placeBus({...bus,bay:1});
const p=r.makePed(door.x-door.uy*.26,door.y+door.ux*.26);
const original={x:p.tx,y:p.ty},passer=r.makePed(p.x,p.y);r.peds=[passer,p];
p.transitLeg='waiting';
p.transitPlan={vehicleId:bus.id,runId:bus.r.id,kind:bus.kind,routeNum:String(bus.num),
  dir:bus.dir,boardStop:stop,destinationStop:bus.r.stops.at(-1),errandTarget:original};
Drivers.__indexVehicles();Drivers.__updateBuses(.05,r);
assert(!p.boarding&&bus.pendingDoors===stop&&bus.doorOpen===0,'boarding began before the coach opened');
for(let i=0;i<10&&!p.boarding;i++)Drivers.__updateBuses(.05,r);
assert(!passer.boarding&&!passer.gone,'bus picked up a passing pedestrian');
assert(p.boarding&&bus.boarders?.includes(p),'bus did not assign a boarding pedestrian');
assert(p.boardingTarget.tx===original.x&&p.boardingTarget.ty===original.y,'boarding lost the original errand');
let target=null;
const move=r.moveTo;r.moveTo=(ped,x,y)=>{target={x,y};return 1;};
r.updatePed(p,.05);r.moveTo=move;
assert(target&&target.x===p.tx&&target.y===p.ty,'boarding pedestrian did not walk toward the vehicle');
bus.wait=.01;Drivers.__updateBuses(.05,r);
assert(!p.boarding&&!p.gone&&p.tx===original.x&&p.ty===original.y,'boarding timeout did not restore the pedestrian errand');
assert(!bus.boarders,'departure retained a timed-out boarder');
`;
const recoveryChecks = `
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const g=new Game();
Drivers.update(0,{g});
assert(g.paint('road',56,42,true).ok,'could not create the recovery approach');
Drivers.update(0,{g});
const graph=Drivers.__roundTest();
const edge=graph.edges.find(e=>e.connector&&!e.closed&&e.a.x===56.5&&e.a.y===42.5);
assert(edge,'the recovery approach did not connect');
const lane=graph.laneOffset(edge,0,'sedan');
const car={id:'closure-test',kind:'sedan',e:edge,s:.06,off:lane.off,lane:lane.idx,v:.60,speed:.28,seed:27};
Drivers.fleet.splice(0,Drivers.fleet.length,car);
const last=Drivers.place(car);
g.road[g.idx(56,42)]=0;
g.roadRevision++;
Drivers.update(0,{g});
assert(car.retiring?.reason==='mapClosed'&&car.speed===0,'car did not stop when its paved road closed');
let partial=false,replacements=0;
const seen=new Set([car.id]);
for(let i=0;i<120;i++){
  Drivers.update(.05,{g});
  if(Drivers.fleet.includes(car)){
    const p=Drivers.place(car);
    assert(Math.hypot(p.x-last.x,p.y-last.y)<1e-8,'closed-road recovery moved the same car');
    if(Drivers.carOpacity(car)<1)partial=true;
    assert(Drivers.nearbyVehicles(last.x,last.y,.1).some(q=>q.actor===car),'vehicle disappeared from collision checks before the fade ended');
  }
  for(const entry of Drivers.fleet){
    if(seen.has(entry.id))continue;
    seen.add(entry.id);replacements++;
    const a=entry.e.a;
    assert(Math.min(a.x,a.y,GRID-a.x,GRID-a.y)<.015,'a new car entered away from the mapped board boundary');
    const p=Drivers.place(entry);
    assert(Drivers.__roadClear(entry.kind,p.x,p.y,p.ang),'replacement entered outside a legal road');
  }
}
assert(partial&&!Drivers.fleet.includes(car)&&replacements>0,'retirement and boundary admission did not complete');
assert(Drivers.diagnostics().recovery.mapClosed===1,'closed-road retirement was not counted');
let rerouted=false;
for(const approach of graph.edges){
  if(approach.closed||approach.round||approach.len<.85)continue;
  const options=approach.b.out.filter(e=>e!==approach.twin&&!e.round&&graph.legalTurn(approach,e,'sedan'));
  if(options.length<2)continue;
  const lane=graph.laneOffset(approach,0,'sedan');
  const driver={kind:'sedan',e:approach,next:options[0],s:approach.len-.65,off:lane.off,lane:lane.idx};
  const old=Drivers.place(driver);
  const ahead=new Map([[options[0],[{kind:'sedan',s:.08,lane:0}]]]);
  if(!Drivers.__tryDetour(driver,ahead))continue;
  const p=Drivers.place(driver);
  assert(driver.next!==options[0]&&driver.e===approach&&Math.hypot(p.x-old.x,p.y-old.y)<1e-8,'detour moved the car before the junction');
  rerouted=true;break;
}
assert(rerouted,'no cleared alternate turn found before a queued intersection');
`;
const result=new Function(prefix+code+'\n'+checks)();
new Function(prefix+code+'\n'+paintedJoinChecks)();
const parkingResult=new Function(prefix+code+'\n'+parkingChecks)();
new Function(prefix+code+'\n'+boardingChecks)();
new Function(prefix+code+'\n'+recoveryChecks)();
console.log('Traffic regression checks passed:',result);
console.log('Parking and rush-hour checks passed:',parkingResult);

const boundaryResult=new Function(prefix+code+'\n'+"\nconst assert=(ok,msg)=>{if(!ok)throw new Error(msg);};\nconst g=new Game();Drivers.build();Drivers.seed(114);const R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});\nconst initial=new Set(Drivers.fleet.map(c=>c.id)),seen=new Map();let boundaryFrames=0,admitted=false,maxJump=0,previous=new Map();\nfor(let i=0;i<1200;i++){g.vt=i*.05;Drivers.update(.05,R);const fleet=Drivers.fleet;if(fleet.some(c=>!initial.has(c.id)))admitted=true;for(const c of fleet){const p=Drivers.place(c);assert(p.x>=0&&p.y>=0&&p.x<=GRID&&p.y<=GRID,'active pose crossed board boundary: '+c.id);if(c.retiring?.reason==='boundaryExit'){boundaryFrames++;const old=previous.get(c.id);if(old){const jump=Math.hypot(p.x-old.x,p.y-old.y);maxJump=Math.max(maxJump,jump);assert(jump<1e-8,'boundary fade pose moved/clamped: '+jump);}previous.set(c.id,{x:p.x,y:p.y});seen.set(c.id,Drivers.carOpacity(c));}}}\nassert(boundaryFrames>0,'fixture did not exercise a boundary retirement');assert(admitted,'normal admission did not continue after retirement');return {boundaryFrames,retiredActors:seen.size,maxJump,admitted};\n")();
console.log('Boundary retirement regression passed:',boundaryResult);
const crossingWiringChecks = `
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const g=new Game();Drivers.update(0,{g});
const referenceCarriageway=(x,y,t)=>[...StreetGeometry.nearby(x-.05,y-.05,x+.05,y+.05)].some(seg=>StreetGeometry.motorRoad(seg.r)&&StreetGeometry.distance(seg,x,y)<seg.w/2+t);
let roadPredicateSeed=0x9e3779b9;for(let i=0;i<1800;i++){
 roadPredicateSeed=(Math.imul(roadPredicateSeed,1664525)+1013904223)>>>0;const x=(roadPredicateSeed/4294967296)*GRID;
 roadPredicateSeed=(Math.imul(roadPredicateSeed,1664525)+1013904223)>>>0;const y=(roadPredicateSeed/4294967296)*GRID;
 for(const t of [-.5,-.05,0,.008,.025,.2])assert(StreetGeometry.carriageway(x,y,t)===referenceCarriageway(x,y,t),'indexed carriageway predicate changed');
}
for(const sig of Drivers.signals.slice(0,40))for(let ix=-5;ix<=5;ix++)for(let iy=-5;iy<=5;iy++){
 const x=sig.x+ix*.07,y=sig.y+iy*.07;for(const t of [-.05,0,.008,.025,.2])assert(StreetGeometry.carriageway(x,y,t)===referenceCarriageway(x,y,t),'junction carriageway predicate changed');
}
const R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
R.walkable=()=>true;R.onTrack=()=>false;R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.nearPeds=()=>[];
R.pedRoute=(p,x,y)=>[{x,y}];
let fixture=null;
for(const signal of Drivers.signals){
  for(const s of StreetGeometry.nearby(signal.x-.55,signal.y-.55,signal.x+.55,signal.y+.55)){
    if(!StreetGeometry.motorRoad(s.r))continue;
    const cx=(s.a[0]+s.b[0])/2,cy=(s.a[1]+s.b[1])/2;
    for(const f of [.15,.3,.45,.6,.75,.9]){
      const x=s.a[0]+(s.b[0]-s.a[0])*f,y=s.a[1]+(s.b[1]-s.a[1])*f;
      if(Math.hypot(x-signal.x,y-signal.y)>.38)continue;
      for(const d of [.45,.6,.8,1,1.3]){
        const a={x:x-s.dy*d,y:y+s.dx*d},b={x:x+s.dy*d,y:y-s.dx*d};
        if(!R.onCarriageway(a.x,a.y)&&!R.onCarriageway(b.x,b.y)&&R.onCarriageway(x,y)){
          const mv=R.crossingMovement({...a,path:[b]},b.x,b.y);
          if(mv&&mv.segments.length){fixture={a,b,signal,mv};break;}
        }
      }if(fixture)break;
    }if(fixture)break;
  }if(fixture)break;
}
assert(fixture,'no real-road route near a mapped junction');
const {a,b}=fixture,p={x:a.x,y:a.y,tx:b.x,ty:b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};
let sampled=0;const actualRoad=R.onCarriageway.bind(R);R.onCarriageway=(x,y)=>{sampled++;return actualRoad(x,y);};
const cachePed={...a,path:[{...b}]},cached=R.crossingMovement(cachePed,b.x,b.y),firstSamples=sampled;
assert(cached&&R.crossingMovement(cachePed,b.x,b.y)===cached&&sampled===firstSamples,'crossing geometry recalculated for an unchanged waiting route');
g.roadRevision++;const revised=R.crossingMovement(cachePed,b.x,b.y);assert(revised&&revised!==cached&&sampled>firstSamples,'geometry revision did not invalidate crossing cache');
cachePed.path[0]={x:b.x+.01,y:b.y};assert(R.crossingMovement(cachePed,b.x+.01,b.y)!==revised,'changed route reused stale crossing movement');
R.onCarriageway=actualRoad;
for(let i=0;i<2000&&!p.crossingMovement;i++)R.moveTo(p,b.x,b.y,.02,.01);
assert(p.crossingMovement&&p.crossingJunction&&R.onCarriageway(p.x,p.y),'actual moveTo failed to reserve crossing with movement');
const held=p.crossingMovement,active=p.crossingJunction;
const rival={e:{a:{x:active.x-1,y:active.y},dx:1,dy:0},next:{b:{x:active.x+1,y:active.y},dx:1,dy:0},kind:'sedan',distance:0};
assert(!Drivers.__reserveVehicleCrossing(rival,active,.1,.175,R),'vehicle entered active pedestrian junction');
const [v0,v1]=held.segments[0],vx=v1.x-v0.x,vy=v1.y-v0.y,vl=Math.hypot(vx,vy)||1;
const center={x:(v0.x+v1.x)/2,y:(v0.y+v1.y)/2},nx=-vy/vl,ny=vx/vl;
const busPath={pts:[[center.x-nx*.55,center.y-ny*.55],[center.x+nx*.55,center.y+ny*.55]],cum:[0,1.1],len:1.1};
const bus={r:busPath,kind:'bus',distance:0},neighbor={x:active.x+.12,y:active.y+.12};
assert(!Drivers.__reserveVehicleCrossing(bus,neighbor,.2,.34,R,{s:.55}),'bus route across active crossing acquired a nearby conflicting reservation');
const signalWindow={dx:1,dy:0,offset:0};
const closeEvents=[{s:0},{s:.39,sig:signalWindow,dx:1,dy:0}],closeBus={kind:'bus',v:.48,dir:1};
assert(Drivers.__closeSignalWindowClear(closeEvents,0,closeBus,0),'clear downstream signal window did not allow upstream entry');
assert(!Drivers.__closeSignalWindowClear(closeEvents,0,closeBus,5),'short green window allowed a bus to enter overlapping junctions');
assert(!Drivers.__closeSignalWindowClear(closeEvents,0,closeBus,8),'red downstream signal allowed upstream entry');
const atomicPath={pts:[[-11,-10],[-9,-10]],cum:[0,2],len:2},atomicBus={id:'atomic-bus',kind:'bus',r:atomicPath,s:.3,v:.48,dir:1,distance:0};
const group=[{s:.8,node:{x:-10.2,y:-10},dx:1,dy:0},{s:1.2,node:{x:-9.8,y:-10},sig:signalWindow,dx:1,dy:0}];
const blockActor={},priorNode={x:-20,y:-20};
assert(Drivers.__claimJunction(atomicBus,priorNode,.2),'could not create pre-existing bus reservation');
assert(Drivers.__claimJunction(blockActor,group[1].node),'could not obstruct next junction');
assert(!Drivers.__reserveBusApproach(atomicBus,group,0,.34,R,0),'bus entered without a clear downstream reservation');
assert(Drivers.__junctionHeld(atomicBus,priorNode)&&!Drivers.__junctionHeld(atomicBus,group[0].node),'failed atomic claim damaged a prior claim or left a partial claim');
Drivers.__releaseJunction(blockActor);
assert(Drivers.__reserveBusApproach(atomicBus,group,0,.34,R,0),'clear coupled junctions did not allow bus reservation');
assert(Drivers.__junctionHeld(atomicBus,group[0].node)&&Drivers.__junctionHeld(atomicBus,group[1].node),'coupled bus failed to hold both junctions');
Drivers.__releaseJunction(atomicBus);
const poseBus={kind:'bus',r:atomicPath,s:.3,bay:0},pose0=Drivers.placeBus(poseBus);
assert(Drivers.placeBus(poseBus)===pose0,'unchanged bus pose was not cached');
poseBus.s=.4;assert(Drivers.placeBus(poseBus)!==pose0,'bus pose cache ignored movement');
const pose1=Drivers.placeBus(poseBus);poseBus.bay=.5;assert(Drivers.placeBus(poseBus)!==pose1,'bus pose cache ignored bay movement');
const pose2=Drivers.placeBus(poseBus);g.roadRevision++;assert(Drivers.placeBus(poseBus)!==pose2,'bus pose cache ignored road revision');
R.moveTo(p,b.x+.18,b.y,.001,.01);
assert(p.crossingMovement===held,'in-road replan replaced the active crossing movement');
const deviation=(p,m)=>Math.min(...m.segments.map(([a,b])=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);}));
R.nearPeds=()=>[{x:p.x+.05,y:p.y+.05,state:'walk'}];
for(let i=0;i<8&&p.crossingJunction;i++){R.moveTo(p,b.x+.4,b.y+.4,.02,.01);assert(deviation(p,held)<=.040001,'crowd steering escaped reserved crossing envelope');}
R.nearPeds=()=>[];
// Deliberately reject diagonal candidates to exercise the axis-slide fallback.
R.walkable=(x,y)=>Math.abs(x-p.x)<1e-8||Math.abs(y-p.y)<1e-8;
for(let i=0;i<4&&p.crossingJunction;i++){R.moveTo(p,b.x+.4,b.y+.4,.02,.01);assert(deviation(p,held)<=.040001,'axis fallback escaped reserved crossing envelope');}
R.walkable=()=>true;
for(let i=0;i<2000&&p.crossingJunction;i++)R.moveTo(p,b.x,b.y,.02,.01);
assert(!p.crossingJunction&&!p.crossingMovement,'movement was not released after leaving the road');
const unknown={},unknownNode={x:active.x+.2,y:active.y};
assert(Drivers.__claimJunction(unknown,unknownNode),'failed to create nearby unknown reservation');
const probe={x:a.x,y:a.y,state:'walk'};
assert(!Drivers.reservePedestrianCrossing(probe,active.x,active.y,held),'pedestrian entered near a reservation with unknown path');
Drivers.__releaseJunction(unknown);
const nullPed={x:a.x,y:a.y,state:'walk'};
assert(Drivers.reservePedestrianCrossing(nullPed,active.x,active.y),'unknown legacy crossing could not reserve conservatively');
const unknownOther={};assert(!Drivers.__claimJunction(unknownOther,unknownNode),'unknown neighboring movement was allowed to overlap');
Drivers.updatePedestrianCrossing(nullPed,false);
const originalCrossingMovement=R.crossingMovement;
R.crossingMovement=()=>null;
const uncertain={x:a.x,y:a.y,tx:b.x,ty:b.y,state:'walk',sp:1,ph:0,fx:1,fy:0};
for(let i=0;i<1200;i++)R.moveTo(uncertain,b.x,b.y,.02,.01);
assert(!R.onCarriageway(uncertain.x,uncertain.y)&&uncertain.waitFor==='traffic','null crossing descriptor allowed pedestrian entry');
R.crossingMovement=originalCrossingMovement;
let roadTarget=null;
for(let i=1;i<100;i++){const t=i/100,q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};if(R.onCarriageway(q.x,q.y)){roadTarget=q;break;}}
assert(roadTarget,'fixture lacks an interior target');
const errand={id:'preserved'},curbWalker={x:a.x,y:a.y,tx:roadTarget.x,ty:roadTarget.y,dest:errand,state:'walk',sp:1,ph:0,fx:1,fy:0};
for(let i=0;i<2000&&!curbWalker.accessGoal;i++)R.moveTo(curbWalker,roadTarget.x,roadTarget.y,.02,.01);
assert(curbWalker.accessGoal,'unverifiable interior destination did not replan to a safe curb');
assert(curbWalker.dest===errand&&curbWalker.tx===roadTarget.x&&curbWalker.ty===roadTarget.y,'curb replan changed the original errand');
let d=Infinity;for(let i=0;i<2000&&d>.08;i++)d=R.moveTo(curbWalker,roadTarget.x,roadTarget.y,.02,.01);
assert(d<=.08&&!R.onCarriageway(curbWalker.x,curbWalker.y),'curb replan failed to reach safe point');
assert(Math.hypot(curbWalker.x-roadTarget.x,curbWalker.y-roadTarget.y)<.28,'curb proxy exceeded existing arrival tolerance');
const actualCarriageway=R.onCarriageway;R.onCarriageway=()=>false;
for(const spec of [{state:'walk',offset:.25,tolerance:.1,arrival:.28},{state:'queue',offset:.10,tolerance:.12,arrival:.14}]){
 const tx=20,ty=20,w={x:19.4,y:20,state:spec.state,sp:1,ph:0,fx:1,fy:0,accessGoal:{x:tx-spec.offset,y:ty,tx,ty,rev:g.roadRevision}};
 let d=Infinity;for(let i=0;i<2000&&d>=spec.arrival;i++)d=R.moveTo(w,tx,ty,.02,spec.tolerance);
 assert(d<spec.arrival&&Math.hypot(w.x-tx,w.y-ty)<spec.arrival,spec.state+' furthest curb proxy stalled outside original arrival tolerance');
}
R.onCarriageway=actualCarriageway;
let served=0;const queueTarget={...roadTarget},queueDest={queue:[]};
const queueWalker={x:a.x,y:a.y,tx:queueTarget.x,ty:queueTarget.y,dest:queueDest,state:'queue',qSlot:0,timer:.01,sp:1,ph:0,fx:1,fy:0,prog:Infinity,qStuck:0};queueDest.queue=[queueWalker];
const oldQueuePoint=R.queuePoint,oldPedServed=R.pedServed,oldPedNewWalk=R.pedNewWalk;
R.queuePoint=()=>queueTarget;R.pedServed=q=>{assert(Math.hypot(q.x-queueTarget.x,q.y-queueTarget.y)<.14,'queue served outside original physical tolerance');served++;q.state='inside';};R.pedNewWalk=()=>{throw Error('queue errand abandoned');};
for(let i=0;i<2000&&!served;i++)R.updatePed(queueWalker,.02);
assert(served===1,'queue walker did not reach original slot tolerance');
R.queuePoint=oldQueuePoint;R.pedServed=oldPedServed;R.pedNewWalk=oldPedNewWalk;
const boarder={x:a.x,y:a.y,tx:a.x,ty:a.y,state:'walk',sp:1,ph:0,fx:1,fy:0,accessGoal:{x:a.x,y:a.y,tx:roadTarget.x,ty:roadTarget.y,rev:g.roadRevision}};
assert(!R.beginBoarding(boarder,roadTarget.x,roadTarget.y),'unassigned pedestrian accepted without a bus');
R.setBoardingTarget(boarder,roadTarget.x,roadTarget.y);
assert(!boarder.accessGoal,'boarding reused a previous errand curb proxy');
for(let i=0;i<15;i++){
 const old={x:boarder.x,y:boarder.y},real=Math.hypot(boarder.x-roadTarget.x,boarder.y-roadTarget.y);
 const returned=R.moveTo(boarder,roadTarget.x,roadTarget.y,.02,.1);
 assert(Math.abs(returned-real)<1e-8,'boarding distance stopped reflecting the actual door');
 assert(Math.hypot(boarder.x-old.x,boarder.y-old.y)<.05&&!boarder.gone,'boarding moved discontinuously or removed an unreached person');
}
let painted=null;
for(let y=38;y<58&&!painted;y++)for(let x=38;x<58;x++){
 if(!g.spotFree(x,y,1,1,false)||!g.paint('road',x,y,true).ok)continue;
 for(const a of [{x:x-.12,y:y+.5},{x:x+.5,y:y-.12}]){
  const b={x:2*(x+.5)-a.x,y:2*(y+.5)-a.y};
  if(!R.onCarriageway(a.x,a.y)&&!R.onCarriageway(b.x,b.y)){
    const mv=R.crossingMovement({...a,path:[b]},b.x,b.y);if(mv){painted={x,y,mv,a,b};break;}
  }
 }if(painted)break;
}
assert(painted&&painted.mv.segments.length,'painted carriageway was omitted from actual renderer crossing geometry');
const paintWalker={...painted.a,state:'walk',sp:1,ph:0,fx:1,fy:0};
for(let i=0;i<2000&&!paintWalker.crossingMovement;i++)R.moveTo(paintWalker,painted.b.x,painted.b.y,.02,.01);
assert(paintWalker.crossingMovement&&paintWalker.crossingJunction,'actual painted-road moveTo did not reserve crossing');
for(let i=0;i<2000&&paintWalker.crossingJunction;i++)R.moveTo(paintWalker,painted.b.x,painted.b.y,.02,.01);
assert(!paintWalker.crossingJunction,'painted crossing did not release its reservation');
const walkers=Array.from({length:32},()=>({x:a.x,y:a.y,state:'walk',sp:1,ph:0,fx:1,fy:0}));
let calls=0;const roadQuery=R.onCarriageway.bind(R);R.onCarriageway=(x,y)=>{calls++;return roadQuery(x,y);};
const perfStart=performance.now();
for(let i=0;i<400;i++)for(const w of walkers)R.moveTo(w,b.x,b.y,.02,.01);
const elapsedMs=performance.now()-perfStart;
const completedByWindow=[walkers.filter(w=>Math.hypot(w.x-b.x,w.y-b.y)<.2).length];
for(let window=1;window<4;window++){
 for(let i=0;i<400;i++)for(const w of walkers)R.moveTo(w,b.x,b.y,.02,.01);
 completedByWindow.push(walkers.filter(w=>Math.hypot(w.x-b.x,w.y-b.y)<.2).length);
}
assert(completedByWindow.every((n,i)=>!i||n>completedByWindow[i-1])&&completedByWindow.at(-1)===walkers.length,'same-start crossing failed bounded fairness: '+completedByWindow);
// Real offset-lane movement: a crossing next to the actual car body lies
// outside the old node-center/half-width envelope but must still conflict.
const network=Drivers.__roundTest(),candidates=network.edges.filter(e=>!e.closed&&!e.round&&e.len>1&&e.b.junction);
let laneFixture=null;
for(const e of candidates){const next=e.b.out.find(n=>!n.closed&&!n.round&&n!==e.twin&&e.dx*n.dx+e.dy*n.dy>.995&&n.len>.55);if(!next)continue;
 const lane=network.laneOffset(e,0,'sedan');if(Math.abs(lane.off)<.02)continue;
 const car={id:'offset-fixture',kind:'sedan',e,next,lane:lane.idx,off:lane.off,s:e.len-.4,distance:0};
 const pose=Drivers.place(car),side=Math.sign(lane.off),ox=-e.dy*side*.08,oy=e.dx*side*.08;
 const start={x:pose.x+ox-e.dx*.04,y:pose.y+oy-e.dy*.04},end={x:pose.x+ox+e.dx*.04,y:pose.y+oy+e.dy*.04};
 const oldDistance=Math.abs((start.x-e.b.x)*-e.dy+(start.y-e.b.y)*e.dx);
 if(oldDistance<=.09)continue;
 laneFixture={e,next,car,pose,start,end,oldDistance};break;
}
assert(laneFixture,'no offset-lane straight-through fixture found');
const offsetLaneMotion=Drivers.__vehicleMovement(laneFixture.car,laneFixture.e.b,null);
assert(offsetLaneMotion&&offsetLaneMotion.segments.length,'offset vehicle did not supply sampled lane movement');
const containsSweep=(m,x,y)=>m.segments.some(([a,b])=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l)):0;return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)<=m.radius;});
// Compare the actual continuously sampled pose against the saved box envelope,
// including lane-offset/road-clearance fallback, across real incoming edges.
let densePoses=0,uncovered=0,abrupt=0,edgesChecked=0;
for(const e of candidates.slice(0,120)){
 const next=e.b.out.find(n=>!n.closed&&n!==e.twin&&n.len>.55);if(!next)continue;
 const lane=network.laneOffset(e,0,'sedan');
 const car={id:'dense',kind:'sedan',e,next,lane:lane.idx,off:lane.off,s:0,distance:0};
 const m=Drivers.__vehicleMovement(car,e.b,null);if(!m)continue;edgesChecked++;
 const size=VehicleGeometry.size('sedan');let last=null;
 for(let i=0;i<=275;i++){
  const p=Drivers.place({...car,s:e.len-.55+.55*i/275});densePoses++;
  if(last&&Math.hypot(p.x-last.x,p.y-last.y)>.012)abrupt++;last=p;
  const c=Math.cos(p.ang),si=Math.sin(p.ang);
  for(const a of [-size.l,size.l])for(const b of [-size.w,size.w]){
   const x=p.x+a*c-b*si,y=p.y+a*si+b*c;
   if(!containsSweep(m,x,y))uncovered++;
  }
 }
}
assert(edgesChecked>20,'insufficient real edges for dense sweep test');
assert(uncovered===0,'sampled vehicle sweep misses actual pose corners: '+uncovered);
console.log('Dense actual lane sweep:',{edgesChecked,densePoses,abrupt,uncovered});

const jumpEdge=network.edges.find(e=>e.uid===251),jumpNext=network.edges.find(e=>e.uid===2225);
assert(jumpEdge&&jumpNext,'real abrupt fallback fixture no longer exists');
const jumpLane=network.laneOffset(jumpEdge,1,'semi'),jumpCar={id:'real-jump',kind:'semi',e:jumpEdge,next:jumpNext,lane:jumpLane.idx,off:jumpLane.off,s:0,distance:0};
const jm=Drivers.__vehicleMovement(jumpCar,jumpEdge.b,null),js=VehicleGeometry.size('semi');let oldPose=null,realAbrupt=0,realMisses=0;
for(let i=0;i<=550;i++){
 const p=Drivers.place({...jumpCar,s:jumpEdge.len-.55+.55*i/550}),c=Math.cos(p.ang),si=Math.sin(p.ang);
 if(oldPose&&Math.hypot(p.x-oldPose.x,p.y-oldPose.y)>.03)realAbrupt++;oldPose=p;
 for(const a of [-js.l,js.l])for(const b of [-js.w,js.w]){
  const x=p.x+a*c-b*si,y=p.y+a*si+b*c;
  if(!containsSweep(jm,x,y))realMisses++;
 }
}
assert(realAbrupt>0,'real lane fallback fixture no longer switches abruptly');
assert(realMisses===0,'sweep does not contain actual abrupt fallback: '+realMisses);
console.log('Real lane fallback:',{realAbrupt,realMisses});
const forced=laneFixture.e,fc={...laneFixture.car,off:laneFixture.car.off+.001};
const originalClear=VehicleGeometry.roadClear,cut=forced.len-.55+.2473;
VehicleGeometry.roadClear=(kind,x,y,ang,painted)=>{
 const dx=x-forced.a.x,dy=y-forced.a.y,along=dx*forced.dx+dy*forced.dy,across=-dx*forced.dy+dy*forced.dx;
 return along<cut||Math.abs(across)<1e-6;
};
try{
 const fm=Drivers.__vehicleMovement(fc,forced.b,null),sz=VehicleGeometry.size(fc.kind);let prev=null,jumps=0,misses=0;
 for(let i=0;i<=550;i++){
  const p=Drivers.place({...fc,s:forced.len-.55+.55*i/550}),c=Math.cos(p.ang),si=Math.sin(p.ang);
  if(prev&&Math.hypot(p.x-prev.x,p.y-prev.y)>.005)jumps++;prev=p;
  for(const a of [-sz.l,sz.l])for(const b of [-sz.w,sz.w]){
   const x=p.x+a*c-b*si,y=p.y+a*si+b*c;
   if(!containsSweep(fm,x,y))misses++;
  }
 }
 assert(jumps>0,'forced lane fallback did not produce an abrupt pose switch');
 assert(misses===0,'sweep does not contain abrupt lane fallback: '+misses);
 console.log('Forced lane fallback:',{jumps,misses});
}finally{VehicleGeometry.roadClear=originalClear;}


assert(Drivers.__vehicleMovement(laneFixture.car,laneFixture.e.b,null)===offsetLaneMotion,'unchanged vehicle sweep was recomputed');
const cachedBusEvent={s:.55},bm1=Drivers.__vehicleMovement(bus,neighbor,cachedBusEvent),bm2=Drivers.__vehicleMovement(bus,neighbor,cachedBusEvent);
assert(bm1&&bm1===bm2,'unchanged bus route sweep was recomputed');
const variants=[];
for(const e of candidates){
 const next=e.b.out.find(n=>!n.closed&&n!==e.twin&&n.len>.55);
 if(!next)continue;
 for(let i=0;i<5;i++){
  const lane=network.laneOffset(e,0,'sedan');
  const car={id:'cache-'+variants.length,kind:'sedan',e,next,lane:lane.idx,off:lane.off+i*.00001,s:e.len-.2,distance:0};
  variants.push(car);Drivers.__vehicleMovement(car,e.b,null);
  if(variants.length>=1100)break;
 }
 if(variants.length>=1100)break;
}
assert(variants.length>=1100,'not enough distinct edges and variants for global cache test');
assert(Drivers.__sweepCacheSize()<=1024,'global sweep cache budget exceeded');
assert(Drivers.__vehicleMovement(laneFixture.car,laneFixture.e.b,null)!==offsetLaneMotion,'least recently used sweep was not evicted');

g.roadRevision++;
assert(Drivers.__vehicleMovement(laneFixture.car,laneFixture.e.b,null)!==offsetLaneMotion,'road revision did not invalidate lane sweep');
assert(Drivers.__vehicleMovement(bus,neighbor,cachedBusEvent)!==bm1,'road revision did not invalidate bus sweep');
const offsetPed={},otherNode={x:laneFixture.e.b.x+.21,y:laneFixture.e.b.y+.21};
const offsetWalk={radius:.02,segments:[[laneFixture.start,laneFixture.end]]};
assert(Drivers.__claimJunction(offsetPed,otherNode,null,offsetWalk),'could not create offset pedestrian reservation');
assert(!Drivers.__reserveVehicleCrossing(laneFixture.car,laneFixture.e.b,.3,.175,R),'offset lane swept body missed a conflicting pedestrian');
Drivers.__releaseJunction(offsetPed);
return {roadSegments:fixture.mv.segments.length,paintedSegments:painted.mv.segments.length,painted:[painted.x,painted.y],retainedAcrossReplan:true,microfixture:{walkers:walkers.length,steps:51200,completedByWindow,roadQueries:calls,firstWindowElapsedMs:+elapsedMs.toFixed(2)}};
`;
console.log('Real moveTo crossing reservation checks passed:',new Function(prefix+code+'\n'+crossingWiringChecks)());
const adversarialTramChecks = `
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false};
Drivers.update(0,R);Drivers.__updateBuses(0,R);
const source=Drivers.buses.find(b=>b.r.id==='N982:shape:fvepa6');assert(source,'missing mapped closely spaced bus route');
const bus={...source,id:'tram-adversary',distance:0,bay:0,wait:0,layover:0,retired:false,dir:1,v:.48,boarders:null,junctions:new Set()};
const events=Drivers.__busJunctionEvents(bus.r),firstIndex=events.findIndex((e,i)=>Math.abs(e.node.x-70.12)<.001&&Math.abs(e.node.y-22.86)<.001&&events[i+1]?.sig);
assert(firstIndex>=0,'mapped upstream and downstream signal pair changed');
const first=events[firstIndex],next=events[firstIndex+1],body=VehicleGeometry.size('bus').l;
let time=0;while(time<16&&(!Drivers.__closeSignalWindowClear(events,firstIndex,bus,time)||(first.sig&&!Drivers.phase(first.sig,first.dx,first.dy,time).green)))time+=.1;
assert(time<16,'no safe green interval for coupled junction fixture');
bus.s=first.s-body-.045-.01;Drivers.buses.splice(0,Drivers.buses.length,bus);Drivers.fleet.splice(0,Drivers.fleet.length);
for(let i=0;i<20&&!Drivers.__junctionHeld(bus,first.node);i++){g.vt=time;Drivers.__tickOfflineBus(.05,R);time+=.05;}
assert(Drivers.__junctionHeld(bus,first.node)&&Drivers.__junctionHeld(bus,next.node),'bus did not atomically enter both junction reservations');
const before=Drivers.placeBus(bus),tramHalf=VehicleGeometry.size('tram').l,busHalf=VehicleGeometry.size('bus').l,spacing=tramHalf+busHalf+.04;
const tram={x:before.x+Math.cos(before.ang)*spacing,y:before.y+Math.sin(before.ang)*spacing,dx:Math.cos(before.ang),dy:Math.sin(before.ang)};
R.networkTrams=[tram];let blocked=false,claimPreserved=false,lastS=bus.s;
for(let i=0;i<80;i++){
 g.vt=time;Drivers.__tickOfflineBus(.05,R);time+=.05;
 const pose=Drivers.placeBus(bus),overlap=Drivers.__vehicleFootprintsOverlap('bus',pose,'tram',{x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)});
 assert(!overlap,'bus moved into an unexpected stationary tram');
 if(Math.abs(bus.s-lastS)<1e-8)blocked=true;
 assert(Drivers.__junctionHeld(bus,first.node),'bus released its occupied junction while the obstruction remained');
 assert(Drivers.buses[0]===bus,'obstructed bus was silently replaced');
 claimPreserved=true;lastS=bus.s;
}
assert(blocked&&claimPreserved,'bus failed to stop while retaining its occupied reservation');
assert(!bus.retired&&Drivers.diagnostics().transitRecovery.tramBlocked===0,'ordinary short tram wait triggered recovery');
R.networkTrams=[];const heldS=bus.s;let cleared=false;
for(let i=0;i<1200;i++){
 const previous=bus.s;g.vt=time;Drivers.__tickOfflineBus(.05,R);time+=.05;
 const line=next.s-body-.045;
 if(previous<=line+1e-6&&bus.s>line+1e-6)assert(!Drivers.phase(next.sig,next.dx,next.dy,g.vt).red,'bus crossed next stop line on red');
 if(bus.s>heldS+.75&&!Drivers.__junctionHeld(bus,first.node)){cleared=true;break;}
}
assert(cleared,'bus did not resume and clear the first junction after tram departure');
// Re-enter the actual closely spaced pair, then keep the tram in place.
// A bus must not teleport or release its occupied claims during the fade.
Drivers.__releaseJunction(bus);R.networkTrams=[];
Object.assign(bus,{r:source.r,s:first.s-body-.045-.01,bay:0,distance:0,wait:0,layover:0,retired:false,pendingReturn:null,transitionBlocked:false,fadeRemaining:0,fadeInRemaining:0,tramBlocked:0,recoveryReason:null});
while(time<200&&(!Drivers.__closeSignalWindowClear(events,firstIndex,bus,time)||(first.sig&&!Drivers.phase(first.sig,first.dx,first.dy,time).green)))time+=.1;
assert(time<200,'could not find another safe downstream signal window');
for(let i=0;i<20&&!Drivers.__junctionHeld(bus,first.node);i++){g.vt=time;Drivers.__tickOfflineBus(.05,R);time+=.05;}
assert(Drivers.__junctionHeld(bus,first.node)&&Drivers.__junctionHeld(bus,next.node),'permanent-obstruction fixture did not enter the pair');
const p2=Drivers.placeBus(bus),tram2={x:p2.x+Math.cos(p2.ang)*spacing,y:p2.y+Math.sin(p2.ang)*spacing,dx:Math.cos(p2.ang),dy:Math.sin(p2.ang)};
R.networkTrams=[tram2];let faded=false,fadeFrames=0,lastPose=Drivers.placeBus(bus),rerouted=false;
for(let i=0;i<2400;i++){
 const previous=bus.s;g.vt=time;Drivers.__tickOfflineBus(.05,R);time+=.05;
 const pose=Drivers.placeBus(bus);
 assert(Math.hypot(pose.x-lastPose.x,pose.y-lastPose.y)<.05,'permanently obstructed bus jumped position');
 assert(!Drivers.__vehicleFootprintsOverlap('bus',pose,'tram',{x:tram2.x,y:tram2.y,ang:Math.atan2(tram2.dy,tram2.dx)}),'bus passed through a permanent tram');
 if(bus.r===source.r){const line=next.s-body-.045;if(previous<=line+1e-6&&bus.s>line+1e-6)assert(!Drivers.phase(next.sig,next.dx,next.dy,g.vt).red,'recovery crossed the next stop line on red');}
 if(bus.lastRecoveryReason==='rerouted'){assert(bus===Drivers.buses[0],'reroute replaced bus identity');rerouted=true;break;}
 if(bus.retired&&Drivers.visibleBuses.includes(bus)){
  fadeFrames++;assert(Drivers.__junctionHeld(bus,first.node),'recovery released an occupied junction before fade ended');
  assert(Drivers.visibleBuses.includes(bus)&&Drivers.nearbyVehicles(pose.x,pose.y,.1).some(q=>q.actor===bus),'visible recovery bus lost collision occupancy');
 }
 if(bus.retired&&!Drivers.visibleBuses.includes(bus)){faded=true;assert(!Drivers.__junctionHeld(bus,first.node),'retired recovery bus retained the original claim');break;}
 lastPose=pose;
}
assert(rerouted||faded,'permanent obstruction caused an indefinite occupied-junction blockade');
if(faded){
 assert(fadeFrames>0&&bus.recoveryReason==='tramBlocked'&&Drivers.diagnostics().transitRecovery.tramBlocked===1,'tram recovery was not recorded');
 assert(!Drivers.__dispatchBus(bus,R),'recovery fabricated a departure from an unmapped interior start');
 const enterable=Drivers.__busRoutes().find(r=>{const q=r.pts[0];return Math.min(q[0],q[1],GRID-q[0],GRID-q[1])<.02;});
 assert(enterable,'no mapped board-edge departure fixture');
 const endState={servicePath:enterable,slot:0,trip:0,recoveryReason:'tramBlocked'};
 R.networkTrams=[];const departure=Drivers.__dispatchBus(endState,R);assert(departure,'clear board-edge start failed validation');
 assert(departure.id!==bus.id&&departure.fadeInRemaining>0,'recovery did not create a distinct departure with a tracked transition');
 const dp=Drivers.placeBus(departure);R.networkTrams=[{x:dp.x,y:dp.y,dx:Math.cos(dp.ang),dy:Math.sin(dp.ang)}];
 assert(!Drivers.__dispatchBus(endState,R),'departure ignored an occupying tram');
}
return {upstream:[first.node.x,first.node.y],downstream:[next.node.x,next.node.y],blocked,claimPreserved,cleared,permanent:{faded,fadeFrames,rerouted}};
`;
console.log('Adversarial tram-in-junction checks passed:',new Function(prefix+code+'\n'+adversarialTramChecks)());
const redWaitChecks = `
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false};
Drivers.update(0,R);Drivers.__updateBuses(0,R);
const source=Drivers.buses.find(b=>b.r.id==='3:shape:1swk27t');assert(source,'missing directional red bus fixture');
const event=Drivers.__busJunctionEvents(source.r).find(q=>q.sig&&Math.abs(q.s-57.922981866370705)<.001);assert(event,'missing directional red signal');
let red=0;while(red<16&&!Drivers.phase(event.sig,event.dx,event.dy,red).red)red+=.1;assert(red<16,'red phase unavailable');
const body=VehicleGeometry.size(source.kind).l,bus={...source,id:'long-red-bus',s:event.s-body-.045-.01,v:.48,dir:1,wait:0,layover:0,bay:0,distance:0,retired:false,junctions:new Set()};
Drivers.buses.splice(0,Drivers.buses.length,bus);Drivers.fleet.splice(0,Drivers.fleet.length);
for(let i=0;i<800;i++){g.vt=red;Drivers.__tickOfflineBus(.05,R);assert(!bus.retired&&bus.s<=event.s-body-.045+1e-6,'legitimate red wait triggered recovery or crossed red');}
assert(Drivers.diagnostics().transitRecovery.tramBlocked===0,'red wait was counted as tram recovery');
return {seconds:40,retired:false};
`;
console.log('Long red waiting checks passed:',new Function(prefix+code+'\n'+redWaitChecks)());


const carTramChecks = `
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false};
Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.buses.splice(0,Drivers.buses.length);Drivers.__pauseAdmission();
const graph=Drivers.__roundTest();let edge=null,next=null;
for(const e of graph.edges){
 if(e.closed||e.round||e.len<4||Math.min(e.a.x,e.a.y,e.b.x,e.b.y)<3||Math.max(e.a.x,e.a.y,e.b.x,e.b.y)>GRID-3)continue;
 const n=e.b.out.find(q=>q!==e.twin&&!q.closed&&!q.round&&graph.legalTurn(e,q,'sedan'));if(n){edge=e;next=n;break;}
}
assert(edge,'no long in-board road for tram recovery fixture');
const lane=graph.laneOffset(edge,0,'sedan'),car={id:'tram-car',kind:'sedan',e:edge,next,s:edge.len*.25,off:lane.off,lane:lane.idx,v:.4,speed:.4,seed:4,distance:0,stuck:0,junctions:new Set()};
Drivers.fleet.splice(0,Drivers.fleet.length,car);
const first=Drivers.place(car),gap=VehicleGeometry.size('sedan').l+VehicleGeometry.size('tram').l+.04;
const tram={x:first.x+Math.cos(first.ang)*gap,y:first.y+Math.sin(first.ang)*gap,dx:Math.cos(first.ang),dy:Math.sin(first.ang)};R.networkTrams=[tram];
let fading=0,removed=false,fadePosition=null;
for(let i=0;i<1000;i++){
 g.vt=i*.05;Drivers.update(.05,R);
 if(i<80)assert(!car.retiring,'ordinary short car tram wait triggered recovery');
 if(!Drivers.fleet.includes(car)){removed=true;break;}
 const p=Drivers.place(car);assert(!Drivers.__vehicleFootprintsOverlap('sedan',p,'tram',{x:tram.x,y:tram.y,ang:Math.atan2(tram.dy,tram.dx)}),'car moved through a tram');
 if(car.retiring){assert(car.retiring.reason==='tramBlocked','wrong car recovery reason');fading++;
   if(fadePosition)assert(Math.hypot(p.x-fadePosition.x,p.y-fadePosition.y)<1e-8,'tram recovery car jumped while fading');
   fadePosition={x:p.x,y:p.y};assert(Drivers.nearbyVehicles(p.x,p.y,.1).some(q=>q.actor===car),'visible recovery car lost occupancy');
 }
}
assert(removed&&fading>0&&Drivers.diagnostics().recovery.tramBlocked===1,'permanent tram caused indefinite car blockade or was not recorded');
return {fading,removed,reason:'tramBlocked'};
`;
console.log('Permanent tram car checks passed:',new Function(prefix+code+'\n'+carTramChecks)());

const carriagewayEquivalenceChecks = `
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const g=new Game();Drivers.update(0,{g});
const referenceCarriageway=(x,y,t)=>[...StreetGeometry.nearby(x-.05,y-.05,x+.05,y+.05)].some(seg=>StreetGeometry.motorRoad(seg.r)&&StreetGeometry.distance(seg,x,y)<seg.w/2+t);
let roadPredicateSeed=0x9e3779b9;for(let i=0;i<1800;i++){
 roadPredicateSeed=(Math.imul(roadPredicateSeed,1664525)+1013904223)>>>0;const x=(roadPredicateSeed/4294967296)*GRID;
 roadPredicateSeed=(Math.imul(roadPredicateSeed,1664525)+1013904223)>>>0;const y=(roadPredicateSeed/4294967296)*GRID;
 for(const t of [-.5,-.05,0,.008,.025,.2])assert(StreetGeometry.carriageway(x,y,t)===referenceCarriageway(x,y,t),'indexed carriageway predicate changed');
}
for(const sig of Drivers.signals.slice(0,40))for(let ix=-5;ix<=5;ix++)for(let iy=-5;iy<=5;iy++){
 const x=sig.x+ix*.07,y=sig.y+iy*.07;for(const t of [-.05,0,.008,.025,.2])assert(StreetGeometry.carriageway(x,y,t)===referenceCarriageway(x,y,t),'junction carriageway predicate changed');
}
`;
new Function(prefix+code+"\n"+carriagewayEquivalenceChecks)();
console.log("Carriageway spatial query equivalence passed");

// Regression for opposing rail traffic entering the road footprint.
require('./test-tram-botev-opposing-road');
