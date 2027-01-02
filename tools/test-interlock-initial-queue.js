'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(body){
 let code=fixture.code;
 for(const flag of ['INTERLOCK_INITIAL_QUEUE_ENABLED','ROAD_STAGE_INTENT_ENABLED','INTERLOCK_FRAME_CAPTURE_ENABLED','INTERLOCK_NATIVE_OFFERS_ENABLED','INTERLOCK_PAIRED_ROAD_ENABLED','INTERLOCK_PAIRED_RAIL_ENABLED','INTERLOCK_PAIRED_COMPOSITE_ENABLED','INTERLOCK_PAIRED_COMPOSITE_RAIL_ENABLED','INTERLOCK_PAIRED_PLATFORM_ENABLED','INTERLOCK_PAIRED_TURNBACK_ENABLED','INTERLOCK_PAIRED_REGION_ROAD_ENABLED','INTERLOCK_PAIRED_REGION_ENABLED','INTERLOCK_FAN_MODE_ENABLED','INTERLOCK_FAN_GEOMETRY_ENABLED','INTERLOCK_FAN_LOCK_ENABLED','INTERLOCK_FAN_TRAVEL_ENABLED','INTERLOCK_FAN_RAIL_TRAVEL_ENABLED','INTERLOCK_PAIRED_ROLLING_ENABLED','INTERLOCK_PAIRED_DISCHARGE_ENABLED','INTERLOCK_LOCAL_RESOURCE_ENABLED','INTERLOCK_LOCAL_RAIL_RESOURCE_ENABLED'])
 code=once(code,'const '+flag+'=false;','const '+flag+'=true;');
 code=once(code,anchor,anchor+' __initialQueuePrearm:initialQueuePrearm,__initialQueueObservation:initialQueueObservation,__roadCorridor:captureInterlockRoadCorridor,__fanMode:pairedFanMode,__fanModeCurrent:pairedFanModeCurrent,__fanMember:pairedFanChoiceMember,__fanGeometry:pairedFanGeometry,__fanGeometryCurrent:pairedFanGeometryCurrent,__fanFit:pairedFanCommonFit,__pathGeometry:pairedPathGeometry,__localPath:localResourcePath,__localRoad:localResourceRoadObservation,__localClaim:localResourceClaimFits,__fanLockOffer:pairedFanLockOffer,__fanLockPreflight:pairedFanLockPreflight,__fanLockObservation:pairedFanLockObservation,__fanLockLifecycle:pairedFanLockLifecycle,__pairedMoveMatch:pairedMovementMatches,__pairedReceiverCurrent:c=>pairedReceiverCurrent(pairedRoad,c),__pairedEndpoint:pairedCompositeEndpointContains,__pairedBodyBounds:interlockRoadBodyBounds,__pairedClaimFits:pairedRoadClaimFits,__movementBounds:movementBounds,__stageRequest:requestStageIntention,__stageOwner:stageOwnerProgress,__stageCurrent:stageIntention,');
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
const [follower,c,subject]=cars;assert(subject);cars.splice(3);buses.splice(0);assert.equal(Drivers.__activePedestrianClaims(),0);
const goal=route.at(-1).b,stageS=2.072213749463703;
function placeInitial(a,e,prev,next,s,v,remaining){
const lane=api.laneOffset(e,0,'taxi'),prevLane=api.laneOffset(prev,0,'taxi');
Object.assign(a,{kind:'taxi',e,prev,next,s,v,chosen:true,routeEdges:remaining.slice(),goal,nextParkingAt:Infinity,
lane:lane.idx,off:lane.off,prevOff:prevLane.off,distance:0,speed:v,progressSpeed:v,stuck:0,parking:null,change:null,
retiring:false,mapHold:false,junctions:new Set(),turn:0,roundExit:null,reviewedExit:false,admittedAt:null});
}
function assertBodies(){for(let i=0;i<cars.length;i++){const a=cars[i],p=Drivers.place(a);assert(Drivers.__roadClear(a.kind,p.x,p.y,p.ang));for(let j=0;j<i;j++)assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,cars[j].kind,Drivers.place(cars[j]),.06),'actual padded road contact');}}
`;
const actual=run(setup+`
SofiaLive.simulationRows=[];
const rails=Trams.__fleet(),incoming=rails.find(t=>t.route.id==='TM30'&&t.route.paths.indexOf(t.path)===1),
old=rails.find(t=>t.route.id==='TM25'&&t.route.paths.indexOf(t.path)===0);
assert(incoming&&old&&old.path.terminal);
rails.splice(0);
placeInitial(c,up,upPrev,route[0],2.1,.59,route);
placeInitial(subject,up,upPrev,route[0],1.3,.52,route);
placeInitial(follower,up,upPrev,route[0],.4,.52,route);
Drivers.__indexVehicles();assertBodies();
const oldSpeed=subject.speed;subject.speed=-1;assert(!Drivers.__initialQueuePrearm(R),'negative native speed refused');subject.speed=oldSpeed;
const oldId=follower.id;follower.id=subject.id;assert(!Drivers.__initialQueuePrearm(R),'duplicate native identity refused');follower.id=oldId;
assert(Drivers.__initialQueuePrearm(R),'actual ordered source queue prearm refused');
const prearm=Drivers.__initialQueueObservation();assert.equal(prearm.leader,c.id);assert.equal(prearm.waiters[0].id,subject.id);assert.equal(prearm.waiters[1].id,follower.id);
assert(prearm.waiters.every(r=>r.stop>r.sourceS&&r.reach&&r.box));
assert(!Drivers.__initialQueuePrearm(R),'cannot overwrite active queue');
let token=null,request=null,drain=null,staged=null,held=0;
for(let tick=0;tick<2000;tick++){
 game.vt+=.05;Drivers.update(.05,R);assert.equal(cars.length,3);assert.equal(buses.length,0);assertBodies();
 if(!token&&c.e===route[0]&&c.chosen&&c.next===route[1]){
  const own=Drivers.__stageOwner(c);assert(own?.count>0);token=Drivers.__stageRequest(c,R);assert(token);
  request={tick,s:c.s,distance:c.distance,remaining:own.remaining};
 }
 if(!token)continue;
 assert.equal(Drivers.__stageCurrent(c,R),token);
 const own=Drivers.__stageOwner(c);if(!own.count&&!drain)drain={tick,s:c.s,distance:c.distance};
 if(Math.abs(c.s-stageS)<1e-8&&c.speed<=.02&&c.progressSpeed<=.02&&Drivers.__initialQueueObservation().waiters.every(r=>r.arrived)){
  assert.equal(own.count,0);if(!staged)staged={tick,s:c.s,distance:c.distance};if(++held===20)break;
 }
}
assert(request&&drain&&staged&&held===20&&drain.distance-request.distance>=request.remaining-1e-8);
const proof=Drivers.__roadCorridor(c);assert(proof.complete);
const armed=Drivers.__initialQueueObservation();assert(armed.waiters.every(r=>r.arrived&&r.arrived.distance>r.sourceDistance));
console.log('INITIAL QUEUE NATIVE STAGED '+JSON.stringify({request,drain,staged,waiters:armed.waiters}));
const body=VehicleGeometry.size('tram'),radius=Math.hypot(body.l+.03,body.w+.03)+1e-8;
const init=(t,s,dir)=>Object.assign(t,{s,dir,parked:false,finishing:false,dwell:0,at:null,boarders:null,travelDistance:0,retryAt:0,sweepFrom:null});
old.dir=old.path.terminal;init(old,old.dir>0?4.3689:old.path.len-4.3689,old.dir);
incoming.dir=1;const ie=Trams.__entryExit(incoming);assert(ie);
const source=ie.entry-(.3+2*radius)-8;
assert(!Trams.__requestAt(incoming,source).length);init(incoming,source,1);rails.push(incoming,old);
const pose=t=>{const p=Trams.__pointAt(t.path,t.s,t.dir);return {x:p.x,y:p.y,ang:Math.atan2(p.dy*t.dir,p.dx*t.dir)};};

const initial=[incoming.s,old.s];let final=null,permitted=false,last=null;
for(let n=0;n<2400;n++){
 game.vt+=.05;Trams.update(.05,R);R.networkTrams=Trams.list();Drivers.update(.05,R);
 assert.equal(cars.length,3);assert.equal(rails.length,2);assert.equal(buses.length,0);assertBodies();
 for(const a of cars)for(const tr of rails)assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,Drivers.place(a),'tram',pose(tr),.06),'actual padded road/rail contact');
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(incoming),'tram',pose(old),.03),'actual padded rail contact');
 const q=Trams.__paired(),road=Drivers.pairedRoadState(),queue=Drivers.__initialQueueObservation();
 if(q&&q.status!==last){console.log('INITIAL QUEUE RAIL '+JSON.stringify({n,status:q.status,reason:q.reason,oldDrained:q.oldDrained}));last=q.status;}
 assert(queue.waiters.every((r,k)=>r.arrived.distance===armed.waiters[k].arrived.distance&&r.arrived.s===armed.waiters[k].arrived.s));
 assert.equal(Drivers.__stageOwner(subject).count,0);assert.equal(Drivers.__stageOwner(follower).count,0);
 if(q?.status==='refused'||q?.status==='fault')throw Error('controlled initial queue refusal '+q.reason);
 if(road?.status==='road'){
  assert(q.oldDrained&&q.caps.every(k=>k.ack));permitted=true;
  assert(!Trams.pairedRoadPermission({...road.offer},R.networkTrams));
  assert(!Trams.pairedRoadPermission(road.offer,R.networkTrams.map(v=>({...v}))));
  assert(!Drivers.__pairedClaimFits(subject,proof.moves[0].node,.1,proof.moves[0].movement));
 }
 if(road?.receiverAck){
  assert(permitted&&road.valid&&road.receiverOnly&&road.ownerCount===0&&q.oldDrained&&q.caps.every(k=>k.ack));
  assert(road.distance>staged.distance&&queue.required.length&&queue.required.every(id=>queue.claims.some(v=>v.id===id))&&queue.claims.every(v=>v.releasedAt!==null&&v.releasedAt>=v.clearAt-1e-8));
  assert.equal(queue.transitions.length,proof.moves.length);assert.deepEqual(queue.transitions.map(t=>[t.from,t.to]),proof.moves.map(m=>[m.edge,m.next]));
  assert(Math.abs(incoming.s-initial[0])>0&&Math.abs(old.s-initial[1])>0);
  final={n,road:{edge:road.edge,s:road.s,distance:road.distance,ownerCount:road.ownerCount},required:queue.required,transitions:queue.transitions,claims:queue.claims,caps:q.caps.map(k=>({generation:k.generation,target:k.target,ack:k.ack})),waiters:queue.waiters};break;
 }
}
assert(final,'controlled initial queue did not deliver actual lead receiver');
return final;
`);
console.log('INITIAL QUEUE ACTUAL LEAD '+JSON.stringify(actual));
console.log('INITIAL QUEUE COMPLETE '+JSON.stringify({controlledLeadOnly:true,waitingRoadActors:2,railActors:2,productionAdmission:false,subsequentHandoffUnresolved:true}));
