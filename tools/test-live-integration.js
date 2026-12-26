'use strict';
const fs=require('node:fs');
const path=require('node:path');
const files=['util','data','geo','tramroutes','transit-routes-data','roads','signals-data','streets','live','rival','world','trams','drivers','render','occupancy'];
const code=files.map(n=>{let src=fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8');if(n==='trams')src=src.replace('    routes,','    __simulationFleet:()=>fleet, routes,');return src;}).join('\n');
const html=fs.readFileSync(path.join(__dirname,'../game/index.html'),'utf8'),main=fs.readFileSync(path.join(__dirname,'../game/js/main.js'),'utf8');
const liveTag=html.indexOf('src=\"js/live.js\"'),occupancyTag=html.indexOf('src=\"js/occupancy.js\"'),mainTag=html.indexOf('src=\"js/main.js\"');
if(!(liveTag>=0&&liveTag<occupancyTag&&occupancyTag<mainTag&&main.includes('SofiaLiveOccupancy.create(')&&main.includes('SofiaLive.setClearance(')))throw Error('live occupancy adapter is not wired after live owners and before bootstrap');
const prefix="let randomSeed=0x5f3759df;Math.random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};const window={},document={};const storage=new Map();const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};\n";
const check=`return (()=>{
const assert=(x,m)=>{if(!x)throw Error(m);};
const g=new Game();
const R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Drivers.build();Drivers.seed(4);Trams.fit(0,GRID);Drivers.update(0,R);Trams.update(0);
const occupancy=SofiaLiveOccupancy.create({SofiaLive,Drivers,Renderer:R,Trams,VehicleGeometry});
// Keep this suite focused on full-module occupancy/reentrancy. Staged alpha
// timing has a separate deterministic timeline suite.
SofiaLive.HANDOFF_MS=0;
let depth=0,maxDepth=0;SofiaLive.setClearance((pose,prev)=>{depth++;maxDepth=Math.max(maxDepth,depth);try{return occupancy(pose,prev);}finally{depth--;}});
const now=Date.now();
const make=(id,kind,num,x,y,routeId)=>({id,kind,num,routeId,lineKnown:true,x,y,bearing:90,observedAt:now,speed:5,stopped:false,source:'live'});
// Load multiple live modes in one snapshot at an empty board location. A
// road vehicle and a tram cannot occupy the same position; the staging index
// should admit only the first one even though Drivers' bucket is not rebuilt.
const pos={x:15,y:15};
const tram=make('tram:batch-full','tram','1',pos.x,pos.y,'TM27');
const bus=make('bus:batch-full','bus','84',pos.x+.04,pos.y,'A99');
SofiaLive.apply({rows:[tram,bus],coverage:new Set(['tram','bus']),feedAt:now},now);
const live=SofiaLive.list(undefined,now);
assert(live.length===1,'same-snapshot live road and rail actors overlapped');
assert(maxDepth===1,'full consumer modules re-entered clearance recursively');
assert(SofiaLive.displayCache===null,'full-module nested Tram query leaked an unchecked live cache');
const callbackBefore=SofiaLive.clearance,cacheSentinel={bucket:-999,all:[]};SofiaLive.displayCache=cacheSentinel;
SofiaLive.withClearancePaused(()=>Trams.list());
assert(SofiaLive.clearance===callbackBefore,'full tram query did not restore the clearance callback');
assert(SofiaLive.displayCache===cacheSentinel,'full tram query failed to restore the previous display cache');
SofiaLive.displayCache=null;
const accepted=live[0];
assert(accepted.id===tram.id||accepted.id===bus.id,'stable first live identity missing');
// Add a pedestrian in the same frame and rebuild the actual Renderer spatial
// grid. The next consumer read must immediately hide the live pose and leave
// simulated service available, without waiting for a 16 ms cache bucket.
R.peds.push({id:'ped-entered',x:accepted.x,y:accepted.y,state:'walk',gone:false});R.buildPedGrid();
assert(!SofiaLive.list(accepted.kind,now).some(p=>p.id===accepted.id),'accepted live pose remained after a pedestrian entered');
assert(SofiaLive.displayCache===null,'occupancy-enabled list kept the per-frame pose cache');
// Real consumer reads may query back through SofiaLive.list safely.
const tramRows=Trams.list(),roadRows=Drivers.visibleBuses;
assert(Array.isArray(tramRows)&&Array.isArray(roadRows),'full consumers failed after live-list filtering');
assert(maxDepth===1,'Trams.list recursively re-entered occupancy');
// Now exercise a real Driver car moving into an already accepted live bus
// pose. Move it along its actual directed edge and rebuild the real spatial
// index in the same update; the next list call must suppress live immediately.
SofiaLive.apply({rows:[],coverage:new Set(),feedAt:now},now);
Drivers.seed(1);Drivers.update(.05,R);
const car=Drivers.fleet[0];assert(car&&car.e,'full Driver fixture did not create a car');
const posesAt=[];
for(let s=.15;s<car.e.len-.1;s+=.1){car.s=s;const p=Drivers.place(car);posesAt.push({s,x:p.x,y:p.y,ang:p.ang});}
let pair=null;
for(const target of posesAt)for(const away of posesAt){
  if(target.s<=away.s)continue;
  if(Math.hypot(target.x-away.x,target.y-away.y)<.42)continue;
  car.s=away.s;Drivers.update(0,R);
  const bearing=(Math.atan2(Math.cos(target.ang),Math.sin(target.ang))*180/Math.PI+360)%360;
  const candidate=make('bus:car-entry','bus','84',target.x,target.y,'A99');candidate.bearing=bearing;candidate.observedAt=Date.now();
  if(occupancy(candidate,null)){pair={target,away,candidate};break;}
}
if(!pair)console.log('car fixture',car.e.len,posesAt.length,posesAt.slice(0,2));assert(pair,'no clear separated same-edge Driver car fixture found');
car.s=pair.away.s;Drivers.update(0,R);
const acceptedAt=Date.now();pair.candidate.observedAt=acceptedAt;
SofiaLive.apply({rows:[pair.candidate],coverage:new Set(['bus']),feedAt:acceptedAt},acceptedAt);
assert(SofiaLive.list('bus').some(b=>b.id===pair.candidate.id),'live bus did not enter at the measured clear pose');
Drivers.refreshVehicleIndex();
const beforeSweep=Drivers.place(car),sweepDistance=pair.target.s-pair.away.s;
const safeSweep=Drivers.liveRoadClearance(car.kind,beforeSweep,sweepDistance,d=>Drivers.place({...car,s:pair.away.s+d}),car);
assert(safeSweep<sweepDistance-.01,'real Driver car sweep crossed an accepted live bus footprint');
assert(SofiaLive.list('bus').some(b=>b.id===pair.candidate.id),'safe swept stop wrongly suppressed the live bus');
let closest=Infinity;
for(let i=0;i<80;i++){
  Drivers.update(.05,R);
  const p=Drivers.place(car),livePose=SofiaLive.list('bus').find(b=>b.id===pair.candidate.id);
  if(!livePose)break;
  closest=Math.min(closest,Math.hypot(p.x-livePose.x,p.y-livePose.y));
}
const stoppedAt=Drivers.place(car),stillLive=SofiaLive.list('bus').find(b=>b.id===pair.candidate.id);
assert(stillLive&&closest<.6,'real moving Driver car did not approach the live bus fixture');
assert(!VehicleGeometry.intersectsDisc('bus',stoppedAt.x,stoppedAt.y,Math.hypot(VehicleGeometry.size(car.kind).l,VehicleGeometry.size(car.kind).w)*.5,stillLive.x,stillLive.y,stillLive.ang),'real Driver update swept a car into accepted live road occupancy');
car.s=pair.target.s;Drivers.update(0,R); // refreshes actual vehicleBuckets
assert(!SofiaLive.list('bus').some(b=>b.id===pair.candidate.id),'live bus remained rendered after a real car entered its footprint in the same frame');
const fallback=Drivers.visibleBuses.filter(b=>b.kind==='bus'&&String(b.num)==='84');
if(!fallback.some(b=>b.source!=='live'))console.log('fallback debug',fallback.map(b=>[b.source,b.kind,b.num]),Drivers.visibleBuses.map(b=>[b.source,b.kind,b.num]).slice(0,20));assert(fallback.some(b=>b.source!=='live'),'collision suppression dropped the represented bus service instead of falling back');
const fallbackActor=fallback.find(b=>b.source!=='live'),fallbackPose=Drivers.placeBus(fallbackActor),carPose=Drivers.place(car),carSize=VehicleGeometry.size(car.kind);
assert(!VehicleGeometry.intersectsDisc('bus',carPose.x,carPose.y,Math.hypot(carSize.l,carSize.w)*.5,fallbackPose.x,fallbackPose.y,fallbackPose.ang),'simulated bus fallback overlapped the car that blocked live pose');
assert(maxDepth===1,'car/live-bus query re-entered clearance recursively');
// Exercise the real crossing claim owner. Move the road fleet out of this
// fixture and remove simulated trams so an active pedestrian claim is the
// only reason a live tram/bus candidate must be withheld.
SofiaLive.apply({rows:[],coverage:new Set(),feedAt:Date.now()},Date.now());
Drivers.buses.splice(0);Drivers.seed(0);Trams.fit(1,1);R.networkTrams=[];R.peds=[];R.buildPedGrid();
R.walkable=()=>true;R.onTrack=()=>false;R.vehicleNear=()=>false;R.vehicleAt=()=>false;R.nearPeds=()=>[];R.pedRoute=(p,x,y)=>[{x,y}];
let crossing=null;
for(const signal of Drivers.signals){
  for(const seg of StreetGeometry.nearby(signal.x-.55,signal.y-.55,signal.x+.55,signal.y+.55)){
    if(!StreetGeometry.motorRoad(seg.r))continue;
    for(const f of [.15,.3,.45,.6,.75,.9]){
      const x=seg.a[0]+(seg.b[0]-seg.a[0])*f,y=seg.a[1]+(seg.b[1]-seg.a[1])*f;
      if(Math.hypot(x-signal.x,y-signal.y)>.38)continue;
      for(const d of [.45,.6,.8,1,1.3]){
        const a={x:x-seg.dy*d,y:y+seg.dx*d},b={x:x+seg.dy*d,y:y-seg.dx*d};
        if(R.onCarriageway(a.x,a.y)||R.onCarriageway(b.x,b.y)||!R.onCarriageway(x,y))continue;
        const movement=R.crossingMovement({...a,path:[b]},b.x,b.y);
        if(movement?.segments?.length){crossing={a,b,movement};break;}
      }
      if(crossing)break;
    }
    if(crossing)break;
  }
  if(crossing)break;
}
assert(crossing,'full modules did not produce an active-claim crossing fixture');
const walker={...crossing.a,state:'walk',path:[crossing.b]};
assert(Drivers.reservePedestrianCrossing(walker,crossing.a.x,crossing.a.y,crossing.movement,R),'real pedestrian crossing claim could not be established');
const firstSeg=crossing.movement.segments[Math.floor(crossing.movement.segments.length/2)],crossPose={x:(firstSeg[0].x+firstSeg[1].x)/2,y:(firstSeg[0].y+firstSeg[1].y)/2};
const claimRow=make('tram:active-crossing','tram','1',crossPose.x,crossPose.y,'TM27');claimRow.observedAt=Date.now();
assert(Drivers.pedestrianClaimBlocksVehicle({r:true},'tram',{...crossPose,ang:0},0),'real active crossing claim did not block a tram footprint');
SofiaLive.apply({rows:[claimRow],coverage:new Set(['tram']),feedAt:claimRow.observedAt},claimRow.observedAt);
assert(!SofiaLive.list('tram').some(t=>t.id===claimRow.id),'live tram was admitted into an active pedestrian crossing claim');
const busClaim={...claimRow,id:'bus:active-crossing',kind:'bus',num:'84',routeId:'A99',observedAt:claimRow.observedAt+1};
SofiaLive.apply({rows:[busClaim],coverage:new Set(['tram','bus']),feedAt:busClaim.observedAt},busClaim.observedAt);
assert(!SofiaLive.list('bus').some(b=>b.id===busClaim.id),'live bus was admitted into an active pedestrian crossing claim');
Drivers.updatePedestrianCrossing(walker,false);
assert(!Drivers.pedestrianClaimBlocksVehicle({r:true},'tram',{...crossPose,ang:0},0),'released crossing claim remained active');
SofiaLive.apply({rows:[{...claimRow,observedAt:Date.now()+2}],coverage:new Set(['tram']),feedAt:Date.now()+2},Date.now()+2);
assert(SofiaLive.list('tram',Date.now()+2).some(t=>t.id===claimRow.id),'tram did not retry after crossing claim release');
const sweepAt=Date.now()+10;
SofiaLive.framePrevious=new Map([
  ['bus:sweep-a',{x:19,y:20,ang:Math.PI/2}],['bus:sweep-b',{x:20,y:19,ang:0}]
]);
const sweepRows=[
  make('bus:sweep-a','bus','84',21,20,'A99'),
  make('bus:sweep-b','bus','84',20,21,'A99')
].map(r=>({...r,observedAt:sweepAt}));
sweepRows[1].bearing=0;
SofiaLive.apply({rows:sweepRows,coverage:new Set(['bus']),feedAt:sweepAt},sweepAt);
assert(!SofiaLive.list('bus',sweepAt).some(r=>r.id==='bus:sweep-a'||r.id==='bus:sweep-b'),'live actors crossed through each other between non-overlapping endpoint poses');
SofiaLive.framePrevious.clear();
const boundaryAt=Date.now();
SofiaLive.apply({rows:[],coverage:new Set(),feedAt:boundaryAt},boundaryAt);
const stagedBus=make('bus:boundary-commit','bus','84',15,15,'A99');stagedBus.observedAt=boundaryAt+1;
assert(SofiaLive.stage({rows:[stagedBus],coverage:new Set(['bus']),feedAt:boundaryAt+1},boundaryAt),'fresh feed snapshot was not staged');
assert(SofiaLive.pendingSnapshot&& !SofiaLive.list('bus',boundaryAt+1).some(b=>b.id===stagedBus.id),'staged feed mutated live ownership before the simulation boundary');
Trams.update(0);
assert(!SofiaLive.pendingSnapshot&&SofiaLive.list('bus').some(b=>b.id===stagedBus.id),'Trams.update did not commit the staged feed at the shared boundary');
Trams.fit(0,GRID);
const simTram=Trams.__simulationFleet()[0],liveBusPose=SofiaLive.list('bus').find(b=>b.id===stagedBus.id);
assert(simTram&&liveBusPose,'full tram/road fixtures missing after boundary commit');
simTram.path={pts:[[14,15],[16,15]],cum:[0,2],len:2,stops:[]};simTram.s=0;simTram.dir=1;simTram.dwell=0;simTram.speed=1;
Trams.update(1);
const tramPose=Trams.list().find(t=>t.source==='sim'&&String(t.num)===String(simTram.route.num));
assert(tramPose&&simTram.s<.7,'real simulated tram advanced through an accepted live bus swept footprint');
assert(!VehicleGeometry.intersectsDisc('bus',tramPose.x,tramPose.y,Math.hypot(VehicleGeometry.size('tram').l,VehicleGeometry.size('tram').w)*.5,liveBusPose.x,liveBusPose.y,liveBusPose.ang),'simulated tram overlaps live bus after swept clearance');
return {accepted:accepted.id,liveActors:live.length,pedestrianBlocked:true,realCarEntry:true,sweptCarClearance:true,realDriverMovementBlocked:true,realTramMovementBlocked:true,liveLiveSweptConflict:true,immediateCacheRefresh:true,serviceFallback:true,activeCrossingBlocksLiveTram:true,activeCrossingBlocksLiveBus:true,claimReleaseRetry:true,simulationBoundaryCommit:true,maxClearanceDepth:maxDepth,realTrams:tramRows.length,roadServices:roadRows.length};
})();`;
console.log('Full-module live handoff passed:',new Function(prefix+code+'\n'+check)());
