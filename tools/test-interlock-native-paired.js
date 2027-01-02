'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(body){
 let code=fixture.code;
 for(const flag of ['ROAD_STAGE_INTENT_ENABLED','INTERLOCK_FRAME_CAPTURE_ENABLED','INTERLOCK_NATIVE_OFFERS_ENABLED','INTERLOCK_PAIRED_ROAD_ENABLED','INTERLOCK_PAIRED_RAIL_ENABLED','INTERLOCK_PAIRED_COMPOSITE_ENABLED','INTERLOCK_PAIRED_COMPOSITE_RAIL_ENABLED','INTERLOCK_PAIRED_PLATFORM_ENABLED','INTERLOCK_PAIRED_TURNBACK_ENABLED','INTERLOCK_PAIRED_REGION_ROAD_ENABLED','INTERLOCK_PAIRED_REGION_ENABLED','INTERLOCK_FAN_MODE_ENABLED','INTERLOCK_FAN_GEOMETRY_ENABLED','INTERLOCK_FAN_LOCK_ENABLED','INTERLOCK_FAN_TRAVEL_ENABLED','INTERLOCK_FAN_RAIL_TRAVEL_ENABLED','INTERLOCK_PAIRED_ROLLING_ENABLED','INTERLOCK_PAIRED_DISCHARGE_ENABLED','INTERLOCK_LOCAL_RESOURCE_ENABLED','INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED'])
 code=once(code,'const '+flag+'=false;','const '+flag+'=true;');
 code=once(code,anchor,anchor+' __roadCorridor:captureInterlockRoadCorridor,__fanMode:pairedFanMode,__fanModeCurrent:pairedFanModeCurrent,__fanMember:pairedFanChoiceMember,__fanGeometry:pairedFanGeometry,__fanGeometryCurrent:pairedFanGeometryCurrent,__fanFit:pairedFanCommonFit,__pathGeometry:pairedPathGeometry,__localPath:localResourcePath,__localRoad:localResourceRoadObservation,__localClaim:localResourceClaimFits,__fanLockOffer:pairedFanLockOffer,__fanLockPreflight:pairedFanLockPreflight,__fanLockObservation:pairedFanLockObservation,__fanLockLifecycle:pairedFanLockLifecycle,__pairedMoveMatch:pairedMovementMatches,__pairedReceiverCurrent:c=>pairedReceiverCurrent(pairedRoad,c),__pairedEndpoint:pairedCompositeEndpointContains,__pairedBodyBounds:interlockRoadBodyBounds,__pairedClaimFits:pairedRoadClaimFits,__movementBounds:movementBounds,__stageRequest:requestStageIntention,__stageOwner:stageOwnerProgress,__stageCurrent:stageIntention,');
 code=once(code,railAnchor,railAnchor+' __paired:pairedRailObservation,__localRail:localRailObservation,__localRailPath:localRailPath,__dischargeSource:(road)=>pairedDischargeSource(pairedRail,road,pairedRail.epoch),__entryExit:railCapEntryExit,__pathGeneration:tramPathIdentity,__requestAt:pairedDetectorIntervals,');
 return new Function('assert',fixture.prefix+code+'\n'+body)(assert);
}
const setup=`
const game=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
game.vt=0;Drivers.update(.001,R);Drivers.__pauseAdmission();
const api=Drivers.__roundTest(),find=id=>api.edges.find(e=>e.stableId==='osm:'+id+':segment:0:forward');
const upPrev=find('936872662'),up=find('749217714'),route='936872668 442347182 630209977 904431778 287247457 630209981 1054414078 22878513'.split(' ').map(find);
assert(upPrev&&up&&route.every(Boolean));for(let i=1;i<route.length;i++)assert.equal(route[i-1].b,route[i].a);
const cars=Drivers.fleet,buses=Drivers.buses;assert(cars.length&&Array.isArray(buses));
const [c,donorRoad]=cars;assert(donorRoad);cars.splice(1);buses.splice(0);assert.equal(Drivers.__activePedestrianClaims(),0);
const goal=route.at(-1).b,stageS=2.072213749463703;
function placeInitial(a,e,prev,next,s,v,remaining){
const lane=api.laneOffset(e,0,'taxi'),prevLane=api.laneOffset(prev,0,'taxi');
Object.assign(a,{kind:'taxi',e,prev,next,s,v,chosen:true,routeEdges:remaining.slice(),goal,nextParkingAt:Infinity,
lane:lane.idx,off:lane.off,prevOff:prevLane.off,distance:0,speed:v,progressSpeed:v,stuck:0,parking:null,change:null,
retiring:false,mapHold:false,junctions:new Set(),turn:0,roundExit:null,reviewedExit:false,admittedAt:null});
}
function assertBodies(){const p=Drivers.place(c);assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang));}
`;
const actual=run(setup+`
SofiaLive.simulationRows=[];
const rails=Trams.__fleet(),incoming=rails.find(t=>t.route.id==='TM30'&&t.route.paths.indexOf(t.path)===1),
old=rails.find(t=>t.route.id==='TM25'&&t.route.paths.indexOf(t.path)===0);
assert(incoming&&old&&old.path.terminal);
const donorRails=rails.slice();rails.splice(0);
placeInitial(c,up,upPrev,route[0],1.5,.59,route);
Drivers.__indexVehicles();
let token=null,request=null,drain=null,staged=null,held=0;
for(let tick=0;tick<2000;tick++){
game.vt+=.05;Drivers.update(.05,R);assert.equal(cars.length,1);assert.equal(buses.length,0);assertBodies();
if(!token&&c.e===route[0]&&c.chosen&&c.next===route[1]){
const own=Drivers.__stageOwner(c);assert(own?.count>0);token=Drivers.__stageRequest(c,R);assert(token);
request={tick,s:c.s,distance:c.distance,remaining:own.remaining};
}
if(!token)continue;
assert.equal(Drivers.__stageCurrent(c,R),token);
const own=Drivers.__stageOwner(c);
if(!own.count&&!drain)drain={tick,s:c.s,distance:c.distance};
if(Math.abs(c.s-stageS)<1e-8&&c.speed<=.02&&c.progressSpeed<=.02){
assert.equal(own.count,0);if(!staged)staged={tick,s:c.s,distance:c.distance};
if(++held===20)break;
}
}
assert(request&&drain&&staged&&held===20&&drain.distance-request.distance>=request.remaining-1e-8);

const proof=Drivers.__roadCorridor(c);assert(proof.complete);
const m=proof.moves[0],shape=m.movement,valid={...shape,bounds:Drivers.__movementBounds({...shape,bounds:null})};
assert(Drivers.__pairedMoveMatch(m,valid),'exact native derived bounds');
assert(!Drivers.__pairedMoveMatch(m,{...valid,bounds:{...valid.bounds,x0:valid.bounds.x0+.01}}),'altered bounds');
assert(!Drivers.__pairedMoveMatch(m,{...valid,bounds:{...valid.bounds,extra:0}}),'extra bounds field');
assert(!Drivers.__pairedMoveMatch(m,{...valid,bounds:null}),'malformed bounds');
assert(!Drivers.__pairedMoveMatch(m,{...valid,simOnlySweep:!valid.simOnlySweep}),'changed native sweep semantics');
assert(!Drivers.__pairedMoveMatch(m,{...valid,turnExit:!valid.turnExit}),'changed exit semantics');
assert(!Drivers.__pairedMoveMatch(m,{...valid,extra:0}),'unknown movement field');
console.log('NATIVE PAIRED exact cache match and 6 negative shape checks');

const body=VehicleGeometry.size('tram'),radius=Math.hypot(body.l+.03,body.w+.03)+1e-8;
const init=(t,s,dir)=>Object.assign(t,{s,dir,parked:false,finishing:false,dwell:0,at:null,boarders:null,travelDistance:0,retryAt:0,sweepFrom:null});
old.dir=old.path.terminal;init(old,old.dir>0?4.3689:old.path.len-4.3689,old.dir);
incoming.dir=1;const ie=Trams.__entryExit(incoming);assert(ie);
const source=ie.entry-(.3+2*radius)-8;
assert(!Trams.__requestAt(incoming,source).length);init(incoming,source,1);rails.push(incoming,old);
const pose=t=>{const p=Trams.__pointAt(t.path,t.s,t.dir);return {x:p.x,y:p.y,ang:Math.atan2(p.dy*t.dir,p.dx*t.dir)};};
const initial=[incoming.s,old.s],events=[];let last=null,entered=false,firstReceiver=null,railRestage=null,reason=null,retarget=null,secondReceiver=null,compositeEntry=null,platformArrival=null,returnArrival=null,regionArrival=null,regionRoad=null,regionNegatives=false,previousRailRows=null,fanFamily=null,fanArrival=null,fanEntered=false,rollingArrival=null,dischargeArrival=null,dischargeNegatives=false,mixedOffer=null,mixedArrival=null,mixedDonor=null;
for(let n=0;n<7000;n++){
 previousRailRows=R.networkTrams;
 game.vt+=.05;Trams.update(.05,R);R.networkTrams=Trams.list();
 Drivers.update(.05,R);
 assert.equal(cars.length,mixedOffer?2:1);assert.equal(buses.length,0);assert.equal(rails.length,mixedOffer?3:2);
 const p=Drivers.place(c);assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang));
 for(const t of rails)assert(!VehicleGeometry.vehicleFootprintsOverlap('taxi',p,'tram',pose(t),.06),'actual padded road/rail contact');
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(incoming),'tram',pose(old),.03),'actual padded rail contact');
 const q=Trams.__paired(),road=Drivers.pairedRoadState();
 if(mixedOffer){
   assert(Drivers.__roadClear(donorRoad.kind,Drivers.place(donorRoad).x,Drivers.place(donorRoad).y,Drivers.place(donorRoad).ang));
   for(const a of cars)for(const tr of rails)assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),'tram',pose(tr),.06));
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),donorRoad.kind,Drivers.place(donorRoad),.06));
   for(let j=0;j<rails.length;j++)for(let k=j+1;k<rails.length;k++)assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(rails[j]),'tram',pose(rails[k]),.03));
   const rr=Drivers.__localRoad(),lr=Trams.__localRail();assert(rr&&lr&&Trams.localResourcePermission(mixedOffer,R.networkTrams));
   assert(!Trams.localResourcePermission({...mixedOffer},R.networkTrams)&&!Trams.localResourcePermission(mixedOffer,R.networkTrams.map(v=>({...v}))));
   assert(!Drivers.__localClaim({...donorRoad},'unknown',0,null));
   assert(!Drivers.__localClaim(donorRoad,'unknown',0,null));
   if(rr.plans.every(r=>r.arrival)&&lr.plans.every(r=>r.firstMotion?.moved>0)){
     assert(rr.plans.every(r=>r.claims.some(v=>v.releasedAt>=v.clearAt-1e-8)&&r.distance>r.sourceDistance));
     assert(rr.plans[0].id===c.id&&rr.plans[1].id===donorRoad.id&&lr.plans.some(r=>r.id===mixedDonor.id));
     mixedArrival={n,road:rr,rail:lr};break;
   }
   continue;
 }
 if(q?.status==='region'&&road?.status==='composite'&&!regionNegatives){
  const offer=road.composite;assert(offer?.repeat&&Trams.pairedCompositePermission(offer,R.networkTrams));
  const p=offer.proof,[lo,hi]=p.receiverStation;
  assert.equal(hi,p.stop);assert(lo<hi&&hi-lo<=1.0000001e-8);
  assert(Drivers.__pairedEndpoint(p,lo)&&Drivers.__pairedEndpoint(p,hi));
  assert(!Drivers.__pairedEndpoint(p,lo-1e-9)&&!Drivers.__pairedEndpoint(p,hi+1e-9)&&!Drivers.__pairedEndpoint(p,NaN));
  assert(!Trams.pairedCompositePermission({...offer},R.networkTrams));
  assert(!Trams.pairedCompositePermission(offer,R.networkTrams.map(v=>({...v}))));
  assert(!Trams.pairedCompositePermission(offer,previousRailRows));
  assert(!Drivers.pairedRegionRoadRefused(offer)&&!Drivers.pairedRegionRoadOffer());regionNegatives=true;
 }
 if(q&&q.status!==last){events.push({n,status:q.status,reason:q.reason,road:road?.status,edge:c.e.stableId,s:c.s,distance:c.distance,rail:[incoming.s,old.s]});last=q.status;}
 if(q?.status==='refused'||q?.status==='fault'||road?.status==='fault'){reason=q?.reason??'native-fault';break;}
 if(road?.status==='road'){
  assert(q.caps.every(k=>k.ack)&&q.oldDrained);
  if(c.distance>staged.distance+1e-8)entered=true;
 }
 if(road?.receiverAck&&!firstReceiver){
  firstReceiver={n,distance:road.receiverAck.distance,s:road.receiverAck.s,edge:road.receiverAck.edge,pose:road.receiverAck.pose,next:road.receiverAck.next,rail:incoming.s,claims:road.ownerCount};
  assert(road.ownerCount===0&&entered&&road.receiverOnly&&road.valid&&Drivers.__pairedReceiverCurrent(c));
  assert(!Drivers.__pairedReceiverCurrent({...c}),'detached actor');
  const goal=c.goal,s=c.s;
  try{c.goal={...goal};assert(!Drivers.__pairedReceiverCurrent(c),'stale goal');}finally{c.goal=goal;}
  try{c.s=s+.0001;assert(!Drivers.__pairedReceiverCurrent(c),'stale pose');}finally{c.s=s;}
  assert(Drivers.__pairedReceiverCurrent(c),'original identity restored');
  assert(!Drivers.__pairedClaimFits(c,'61200,425000',0,proof.moves[0].movement),'stationary lease cannot claim');
 }
 if(firstReceiver&&road?.receiverOnly&&road.next!==firstReceiver.next&&!retarget){
  assert(road.valid&&road.ownerCount===0&&road.distance===firstReceiver.distance&&road.s===firstReceiver.s);
  retarget={n,next:road.next,routeKnown:road.routeKnown,s:road.s,distance:road.distance};
 }
 if(road?.status==='composite'&&!compositeEntry){compositeEntry={n,edge:road.edge,s:road.s,distance:road.distance};assert(retarget&&road.composite);
  assert(!Drivers.__pairedClaimFits({...c},'65900,356600',0,proof.moves[0].movement),'foreign composite claim');
  assert(!Drivers.__pairedClaimFits(c,'unregistered-node',0,proof.moves[0].movement),'unknown composite claim');
 }
 if(road?.receiverAck?.composite&&!secondReceiver){secondReceiver={n,edge:road.edge,s:road.s,distance:road.distance,claims:road.compositeClaims,claimProof:road.compositeClaimProof,transitions:road.compositeTransitions,selectedSecond:road.compositeSelectedSecond};
  assert(compositeEntry&&road.valid&&road.ownerCount===0&&road.compositeSelectedSecond);
  assert.deepEqual(road.compositeClaims,['65900,356600']);
  assert.deepEqual(road.composite.proof.moves.map(m=>[m.node,m.required]),[['65900,356600',true],['65800,351100',false]]);
  assert(road.compositeClaimProof.every(q=>q.releasedAt>=q.clearAt-1e-8));
  assert.deepEqual(road.compositeTransitions.map(q=>q.to),['osm:936872670:segment:0:forward','osm:936872672:segment:0:forward']);}
 if(q?.status==='paired-restaged'){
  assert(firstReceiver&&incoming.s>firstReceiver.rail&&q.caps.every(k=>k.ack&&k.heldEpoch===q.epoch));
  if(!railRestage)railRestage={n,target:q.secondTarget,actual:incoming.s,firstTarget:q.firstTarget,caps:q.caps};
  else assert(incoming.s===railRestage.actual,'stationary acknowledged rail restage drift');
  // Continue only to actual native old-tram platform arrival.
 }
 if(q?.status==='old-platform-arrived'){
  assert(railRestage&&secondReceiver&&retarget&&q.platform.firstMotion.moved>0&&q.platform.arrival.measuredTravel>0&&q.platform.arrival.dwell>0);
  assert(q.platform.arrival.s===old.s&&old.at?.s===old.s&&old.dwell===q.platform.arrival.dwell&&incoming.s===railRestage.actual);
  assert(road.valid&&road.ownerCount===0&&road.distance===secondReceiver.distance&&road.s===secondReceiver.s&&q.caps[0].heldEpoch===q.epoch);
  platformArrival={n,...q.platform};
 }
 if(q?.status==='old-return-arrived'&&!returnArrival){
  assert(platformArrival&&q.returnPlan.reversal&&q.returnPlan.firstReverse.moved>0&&q.returnPlan.arrival.dwell===9);
  assert(q.returnPlan.reversal.dirBefore===1&&q.returnPlan.reversal.dirAfter===-1&&old.dir===-1&&old.s===platformArrival.arrival.s&&old.at?.s===old.s);
  assert(q.returnPlan.arrival.platformVisit===platformArrival.arrival.platformVisit+1&&incoming.s===railRestage.actual&&q.caps[0].heldEpoch===q.epoch);
  assert(road.valid&&road.ownerCount===0&&road.distance===secondReceiver.distance&&road.s===secondReceiver.s);
  returnArrival={n,...q.returnPlan};
 }
 if(q?.region?.roadArrival&&!regionRoad){
  regionRoad=q.region.roadArrival;assert(returnArrival&&road.ownerCount===0&&road.valid&&road.receiverOnly);
  assert.deepEqual(regionRoad.transitions.map(v=>v.to),['osm:904431770:segment:0:forward','osm:658247780:segment:0:forward']);
  const p=road.composite.proof,b=Drivers.__pairedBodyBounds(c,c.s,c.s)?.box;
  assert(Drivers.__pairedEndpoint(p,c.s)&&b&&b[0]>=p.receiver[0]&&b[1]>=p.receiver[1]&&b[2]<=p.receiver[2]&&b[3]<=p.receiver[3]);
  assert.equal(c.next?.stableId,'osm:1198097540:segment:0:forward');
  assert.deepEqual(regionRoad.claims,['65400,315400']);assert(regionRoad.claimProof.every(v=>v.releasedAt>=v.clearAt-1e-8));assert(!Drivers.__pairedClaimFits(c,'65400,315400',0,proof.moves[0].movement));
 }
 if(q?.status==='region-arrived'&&!regionArrival){
  assert(regionRoad&&regionNegatives&&q.region.firstMotion.moved>0&&q.region.sectionExit.margin>0&&q.region.arrival.measuredTravel>0);
  assert(q.region.arrival.s===old.s&&old.at?.s===old.s&&old.dwell>0&&old.dwell<=9&&old.dir===-1);
  assert(q.region.arrival.stop==='ПЛ. МАКЕДОНИЯ'&&old.platformVisit===returnArrival.arrival.platformVisit+1);
  assert(incoming.s===railRestage.actual&&q.caps[0].heldEpoch===q.epoch&&road.ownerCount===0&&road.valid&&road.receiverOnly);
  assert(road.edge==='osm:658247780:segment:0:forward'&&road.distance===regionRoad.receiver.distance);
  regionArrival={n,...q.region};
  const source=Drivers.__fanMode(c);assert(source&&!source.admissionSupported&&Drivers.__fanModeCurrent(c,source));
  const short=c.next,legal=short.b.out.filter(e=>source.choices.includes(e.stableId)),before={goal:c.goal,trip:c.trip,route:c.routeEdges,choice:c.choice};
  assert.deepEqual(source.choices.slice().sort(),['osm:1198097539:segment:0:forward','osm:317182842:segment:0:forward']);
  assert(legal.every(e=>Drivers.__fanMember(c,source,short,e)));
  assert(!Drivers.__fanMember(c,source,short,short.twin));
  assert(!Drivers.__fanMember(c,{...source},short,legal[0])&&!Drivers.__fanModeCurrent({...c},source));
  const north=legal.find(e=>e.sourceWayId==='317182842'),seg1=north.b.out.find(e=>e.stableId==='osm:317182842:segment:1:forward');
  assert(seg1&&Drivers.__fanMember(c,source,north,seg1));
  assert(source.nextModes.find(m=>m.edge===north.stableId).choices.length===1);
  try{c.goal={...before.goal};assert(!Drivers.__fanModeCurrent(c,source));}finally{c.goal=before.goal;}
  try{c.choice=(before.choice||0)+1;assert(!Drivers.__fanModeCurrent(c,source));}finally{c.choice=before.choice;}
  assert(Drivers.__fanModeCurrent(c,source)&&c.trip===before.trip&&c.routeEdges===before.route);
  console.log('FAN MODE SOURCE '+JSON.stringify(source));
  const family=Drivers.__fanGeometry(c,source);
  assert(family&&!family.admissionSupported&&Drivers.__fanGeometryCurrent(c,family));
  assert.equal(family.paths.length,2);
  const a=family.paths.find(p=>p.route[2]===north),w=family.paths.find(p=>p.route[2].sourceWayId==='1198097539');
  assert(a&&w&&Object.isFrozen(family)&&Object.isFrozen(family.paths)&&Object.isFrozen(a.moves)&&Object.isFrozen(w.receiver));
  assert.deepEqual(a.route.map(e=>e.stableId),['osm:658247780:segment:0:forward','osm:1198097540:segment:0:forward','osm:317182842:segment:0:forward','osm:317182842:segment:1:forward']);
  assert.deepEqual(w.route.map(e=>e.stableId),['osm:658247780:segment:0:forward','osm:1198097540:segment:0:forward','osm:1198097539:segment:0:forward']);
  assert.deepEqual(a.moves.map(m=>[m.occurrence,m.node,m.required]),[[0,'66900,272100',true],[1,'62200,271100',true],[2,'60300,280900',false]]);
  assert.deepEqual(w.moves.map(m=>[m.occurrence,m.node,m.required]),[[0,'66900,272100',true],[1,'62200,271100',true]]);
  assert.equal(a.stop,.9399999999999998);assert.equal(w.stop,1.1848261318392956);
  assert.equal(family.commonTarget,w.total);assert.equal(family.shared.length,1);assert(family.shared[0].threshold<family.commonTarget-.025);
  for(const p of family.paths){
    assert(p.receiverStation[0]===p.stop-1e-8&&p.receiverStation[1]===p.stop&&p.total>p.threshold+.025);
    assert.deepEqual(p.choices.map(e=>e?.stableId??null).sort(),(p===a?[null,'osm:408154961:segment:0:forward']:[null,'osm:1198097538:segment:0:forward','osm:1198097539:segment:0:reverse']).sort());
    for(let k=0;k<p.route.length;k++){
      const rows=p.intervals.filter(q=>q.occurrence===k);
      assert(rows.length&&rows[0].lo===(k===0?c.s:0)&&rows.at(-1).hi===(k===p.route.length-1?p.stop:p.route[k].len));
      assert(rows.every((q,i)=>q.lo>=0&&q.hi<=p.route[k].len&&q.hi>=q.lo&&(!i||q.lo===rows[i-1].hi)));
    }
    console.log('FAN GEOMETRY PATH '+JSON.stringify({route:p.route.map(e=>e.stableId),stop:p.stop,total:p.total,threshold:p.threshold,receiverStation:p.receiverStation,intervals:p.intervals.length,claims:p.moves.map(m=>({node:m.node,required:m.required,threshold:m.threshold,occurrence:m.occurrence})),terminal:p.choices.map(e=>e?.stableId??null)}));
  }
  assert(!Drivers.__fanGeometry(c,{...source})&&!Drivers.__fanGeometryCurrent({...c},family)&&!Drivers.__fanGeometryCurrent(c,{...family}));
  assert(!Drivers.__fanFit([a,{...w,total:family.shared[0].threshold}]));
  assert(!Drivers.__fanFit([a,{...w,complete:false}]));
  assert(!Drivers.__fanFit([a,{...w,moves:[{...w.moves[0],occurrence:1},w.moves[1]]}]));
  assert(!Drivers.__fanFit([a,{...w,moves:[null,w.moves[1]]}]));
  assert(!Drivers.__fanFit([a,{...w,moves:[{...w.moves[0],movement:{...w.moves[0].movement,bounds:{x0:0,y0:0,x1:0,y1:0}}},w.moves[1]]}]));
  assert(!Drivers.__pathGeometry(c,[c.e,short,short]).complete&&!Drivers.__pathGeometry(c,[c.e,short,null]).complete);
  try{c.choice=(before.choice||0)+1;assert(!Drivers.__fanGeometryCurrent(c,family));}finally{c.choice=before.choice;}
  assert(Drivers.__fanGeometryCurrent(c,family)&&c.goal===before.goal&&c.trip===before.trip&&c.routeEdges===before.route);
  console.log('FAN GEOMETRY FAMILY '+JSON.stringify({commonTarget:family.commonTarget,shared:family.shared.map(m=>m.node),negative:true,admissionSupported:false}));
  assert(Drivers.__fanLockLifecycle(c,family));
  assert(!Drivers.__fanLockOffer(c,{...family})&&!Drivers.__fanLockOffer({...c},family));
  try{c.nextParkingAt=0;assert(!Drivers.__fanLockOffer(c,family));}finally{c.nextParkingAt=Infinity;}
  try{c.routeMisses=2;assert(!Drivers.__fanLockOffer(c,family));}finally{c.routeMisses=0;}
  try{c.routeEdges=[short.twin];assert(!Drivers.__fanLockOffer(c,family));}finally{c.routeEdges=null;}
  fanFamily=family;
  // Do not request or choose a route here. The next actual native rail
  // prepass offers the current source, then the actual road substep
  // accepts and the real native planner chooses at the short edge.
 }
 if(q?.status==='fan-road'&&road.status==='fan'&&!fanEntered){
   assert(regionArrival&&fanFamily&&road.fanTravel?.offer.source===regionArrival.roadArrival.receiver);
   const offer=road.fanTravel.offer;
   assert(offer.family.paths.length===2&&offer.family.commonTarget===fanFamily.commonTarget);
   assert(Trams.pairedFanTravelPermission(offer,R.networkTrams));
   assert(!Trams.pairedFanTravelPermission({...offer},R.networkTrams)&&!Trams.pairedFanTravelPermission(offer,R.networkTrams.map(v=>({...v}))));
   assert(!Drivers.__pairedClaimFits({...c},'66900,272100',0,offer.family.shared[0].movement));
   fanEntered=true;
 }
 if(q?.status==='fan-arrived'){
   const f=road.fanTravel,p=f?.path;
   assert(fanEntered&&regionArrival&&q.fan.firstMotion.moved>0&&q.fan.arrival.measuredTravel>0&&q.fan.roadArrival);
   assert(road.valid&&road.receiverOnly&&road.ownerCount===0&&p&&f.offer.family.paths.includes(p)&&road.receiverAck.box===p.receiver);
   assert(p.route[2].sourceWayId==='317182842'||p.route[2].sourceWayId==='1198097539');
   assert.equal(f.transitions.length,p.route.length-1);
   assert(f.transitions.every((v,k)=>v.occurrence===k&&v.from===p.route[k].stableId&&v.to===p.route[k+1].stableId&&(!k||v.distance>f.transitions[k-1].distance)));
   assert(f.choices.some(v=>v.edge===p.route[1].stableId&&v.next===p.route[2].stableId));
   assert(p.moves.every((m,k)=>!m.required||f.claims.some(v=>v.occurrence===k&&v.id===m.node)));
   assert(f.claims.every(v=>Number.isFinite(v.releasedAt)&&v.releasedAt>=v.clearAt-1e-8));
   assert(Drivers.__pairedEndpoint(p,c.s)&&old.at?.s===old.s&&old.dwell>0&&old.dwell<=9&&old.dir===-1&&incoming.s===railRestage.actual&&q.caps[0].heldEpoch===q.epoch);
   assert(road.receiverAck.fan&&!road.receiverAck.composite&&Trams.pairedFanTravelPermission(f.offer,R.networkTrams));
   assert(!Trams.pairedFanTravelPermission({...f.offer},R.networkTrams)&&!Trams.pairedFanTravelPermission(f.offer,previousRailRows));
   assert(!Drivers.__pairedClaimFits(c,'66900,272100',0,proof.moves[0].movement));
   fanArrival={n,receiver:road.receiverAck,route:p.route.map(e=>e.stableId),claims:f.claims,transitions:f.transitions,choices:f.choices,oldRail:q.fan.arrival,incoming:incoming.s};
 }
 if(q?.status==='rolling'||q?.status==='rolling-arrived'){
   assert(fanArrival&&road.valid&&road.receiverOnly&&road.ownerCount===0&&road.receiverAck===fanArrival.receiver);
   assert(c.e.stableId===fanArrival.receiver.edge&&c.s===fanArrival.receiver.s&&c.distance===fanArrival.receiver.distance);
   assert(q.rolling.target>fanArrival.incoming&&q.rolling.incomingStart===fanArrival.incoming);
   assert(q.rolling.rows>0&&incoming.s<=q.rolling.target+1e-10);
   assert(!Trams.pairedFanTravelPermission(road.fanTravel.offer,R.networkTrams));
   if(q.status==='rolling-arrived'){
     const z=q.rolling,a=q.caps[0];
     assert(z.firstMotion.moved>0&&z.incomingFirstMotion.moved>0&&z.firstReverse.moved>0&&z.reversal.dirBefore===-1&&z.reversal.dirAfter===1);
     assert(z.arrival.measuredTravel>0&&old.at?.s===old.s&&old.dwell>0&&old.dir===1);
     assert(z.incomingAck.actual>=0&&z.incomingAck.issued<z.incomingAck.offered&&a.ack===z.incomingAck&&a.heldEpoch===q.epoch);
     assert(incoming.s===a.target&&incoming.s>fanArrival.incoming&&Trams.__requestAt(incoming,incoming.s-z.radius,incoming.s+z.radius).length===0);
     assert(Trams.__dischargeSource(road));
     assert(!Trams.__dischargeSource({...road,receiverAck:{...road.receiverAck}}));
     assert(!Trams.__dischargeSource({...road,ownerCount:1})&&!Trams.__dischargeSource({...road,valid:false}));
     dischargeNegatives=true;
     rollingArrival={n,...z,incoming:incoming.s,receiver:road.receiverAck};
   }
 }
 if(q?.status==='discharge'||q?.status==='discharge-arrived'){
   assert(rollingArrival&&dischargeNegatives&&road.valid&&road.receiverOnly&&road.ownerCount===0&&road.receiverAck===rollingArrival.receiver);
   assert(c.e.stableId===rollingArrival.receiver.edge&&c.s===rollingArrival.receiver.s&&c.distance===rollingArrival.receiver.distance);
   assert(q.caps.every(k=>!k.ack&&!k.latest&&k.heldEpoch===null)&&q.discharge.plans.every(r=>r.separation.minGap>0&&r.separation.rows>0));
   assert(!Trams.pairedFanTravelPermission(road.fanTravel.offer,R.networkTrams));
   if(q.status==='discharge-arrived'){
     const [a,b]=q.discharge.plans;
     assert(a.id===incoming.id&&b.id===old.id);
     assert(a.firstMotion.moved>0&&b.firstMotion.moved>0&&!a.firstMotion.capApplied&&!b.firstMotion.capApplied);
     assert(a.arrival.measuredTravel>0&&b.arrival.measuredTravel>0&&incoming.at?.s===incoming.s&&old.at?.s===old.s&&incoming.dwell>0&&old.dwell>0);
     assert(incoming.s===a.target&&old.s===b.target&&incoming.s>rollingArrival.incoming);
     dischargeArrival={n,...q.discharge,receiver:road.receiverAck};
     mixedOffer=Drivers.localResourceHandoff();assert(mixedOffer&&mixedOffer.proof.complete);
     const oldPlans=rails.map(Trams.__localRailPath);assert(oldPlans.every(Boolean));
     const railBoxes=oldPlans.flatMap(r=>r.rows.map(x=>x.box)),roadBoxes=mixedOffer.proof.rows.concat([mixedOffer.proof.receiver]);
     const disjoint=(a,b)=>a.every(x=>b.every(y=>x[2]<y[0]||y[2]<x[0]||x[3]<y[1]||y[3]<x[1]));
     // Controlled setup only: restore an actual registered native donor,
     // source-scan its own path; no fake rail path or ownership insertion.
     for(const tr of donorRails){
       if(rails.includes(tr)||tr.parked||tr.finishing||tr.gone||tr.source!=='sim')continue;
       rails.push(tr);const r=Trams.__localRailPath(tr);
       if(r&&r.travel/tr.speed+tr.dwell+9>40&&disjoint(r.rows.map(x=>x.box),railBoxes.concat(roadBoxes))){mixedDonor=tr;railBoxes.push(...r.rows.map(x=>x.box));break;}
       rails.pop();
     }
     assert(mixedDonor,'no actual disjoint donor rail horizon');
     // Actual native road donor uses source legal connected route at
     // controlled placement. The runtime later calls normal nextEdge.
     cars.push(donorRoad);let donorProof=null,attempts=0;
     outer:for(const e of api.edges){
       if(attempts>=1000)break;
       if(e.closed||e.round||e.custom||e.len<1||!e.b.junction||e.b.signal||e.lanes!==1||
          e.a.y<60||e.b.y<60)continue;
       const prev=e.a.incoming.find(v=>v!==e.twin&&!v.closed&&!v.round&&!v.custom);if(!prev)continue;
       for(const next of e.b.out)for(const last of next.b.out){
         if(++attempts>1000)break outer;
         if(next===e.twin||last===next.twin||new Set([e,next,last]).size!==3||last.len<1.6||last.b.out.length===0||
            [next,last].some(v=>v.closed||v.round||v.custom||v.lanes!==1||v.b.y<60))continue;
         const onward=last.b.out.find(v=>v!==last.twin&&!v.closed&&!v.round&&!v.custom&&![e.a,e.b,next.b,last.b].includes(v.b));
         if(!onward)continue;
         placeInitial(donorRoad,e,prev,next,Math.max(0,e.len-.8),.44,[next,last,onward]);
         donorRoad.goal=onward.b;donorRoad.routeMisses=0;donorRoad.retryRouteAt=0;
         const p=Drivers.__localPath(donorRoad);
         if(p&&disjoint(p.rows.concat([p.receiver]),railBoxes.concat(roadBoxes))){donorProof=p;break outer;}
       }
     }
     assert(donorProof,'no actual unrelated donor road route');
     Drivers.__indexVehicles();
     console.log('LOCAL MIXED setup '+JSON.stringify({road:donorRoad.id,route:donorProof.route.map(e=>e.stableId),rail:mixedDonor.id,attempts}));
   }
 }
}
const end=Trams.__paired(),road=Drivers.pairedRoadState();
return {request,drain,staged,initial,events,entered,firstReceiver,retarget,compositeEntry,secondReceiver,railRestage,platformArrival,returnArrival,regionRoad,regionArrival,regionNegatives,fanEntered,fanArrival,rollingArrival,dischargeNegatives,dischargeArrival,mixedArrival,reason,end,road:road&&{status:road.status,ownerCount:road.ownerCount,edge:road.edge,s:road.s,distance:road.distance},controlledPairComplete:!!railRestage&&!!retarget&&!!secondReceiver&&!!platformArrival&&!!returnArrival&&!!regionRoad&&!!regionArrival&&fanEntered&&!!fanArrival&&!!rollingArrival&&dischargeNegatives&&!!dischargeArrival&&!!mixedArrival,productionAdmission:false};
`);
for(const [key,value] of Object.entries(actual))if(key!=='end')console.log('NATIVE PAIRED '+key+' '+JSON.stringify(value));
if(!actual.controlledPairComplete){console.log('NATIVE PAIRED REFUSAL '+JSON.stringify({reason:actual.reason??actual.end?.reason??'bounded-progress-incomplete',positive:false}));process.exitCode=1;}
else console.log('NATIVE PAIRED POSITIVE '+JSON.stringify({actualReceiver:actual.secondReceiver.s,actualSecond:actual.railRestage.actual,actualPlatform:actual.platformArrival.arrival.s,actualReturn:actual.returnArrival.arrival.s,regionReceiver:actual.regionRoad.receiver.s,regionRail:actual.regionArrival.arrival.s,positive:true}));
