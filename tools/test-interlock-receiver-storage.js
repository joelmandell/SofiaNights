'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
 let code=fixture.code;
 if(enabled)code=once(code,'const ROAD_STAGE_INTENT_ENABLED=false;','const ROAD_STAGE_INTENT_ENABLED=true;');
 code=once(code,'const INTERLOCK_FRAME_CAPTURE_ENABLED=false;','const INTERLOCK_FRAME_CAPTURE_ENABLED=true;');
 code=once(code,anchor,anchor+' __stageRequest:requestStageIntention,__stageOwner:stageOwnerProgress,__stageCurrent:stageIntention,__stageRev:()=>{junctionRevision++;},');
 code=once(code,railAnchor,railAnchor+' __interlockLastFrame:()=>lastInterlockFrame,');
 return new Function('assert',fixture.prefix+code+'\n'+body)(assert);
}
const setup=`
const game=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
game.vt=0;Drivers.update(.001,R);Drivers.__pauseAdmission();
const api=Drivers.__roundTest(),find=id=>api.edges.find(e=>e.stableId==='osm:'+id+':segment:0:forward');
const upPrev=find('936872662'),up=find('749217714'),route=['936872668','442347182','630209977','904431778','287247457','630209981','1054414078','22878513'].map(find);
assert(upPrev&&up&&route.every(Boolean));for(let i=1;i<route.length;i++)assert.equal(route[i-1].b,route[i].a);
assert.equal(up.b,route[0].a);assert.equal(upPrev.b,up.a);
const cars=Drivers.fleet,buses=Drivers.buses;assert(cars.length>=3&&Array.isArray(buses));
const [c,lead,follower]=cars,busDonors=buses.slice();cars.splice(3);buses.splice(0);assert.equal(Drivers.__activePedestrianClaims(),0);
const goal=route.at(-1).b,stageS=2.072213749463703;
function placeInitial(a,e,prev,next,s,v,remaining){
 const lane=api.laneOffset(e,0,'taxi'),prevLane=api.laneOffset(prev,0,'taxi');
 Object.assign(a,{kind:'taxi',e,prev,next,s,v,chosen:true,routeEdges:remaining.slice(),goal,nextParkingAt:Infinity,
  lane:lane.idx,off:lane.off,prevOff:prevLane.off,distance:0,speed:v,progressSpeed:v,stuck:0,parking:null,change:null,
  retiring:false,mapHold:false,junctions:new Set(),turn:0,roundExit:null,reviewedExit:false,admittedAt:null});
}
function assertBodies(){
 for(let i=0;i<cars.length;i++){
  const a=cars[i],p=Drivers.place(a);assert(Drivers.__roadClear(a.kind,p.x,p.y,p.ang),'off road');
  for(let j=0;j<i;j++){const b=cars[j];assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,Drivers.place(b),0),'physical overlap');}
 }
}
function update(){game.vt+=.05;Drivers.update(.05,R);assert.equal(cars.length,3);assert.equal(buses.length,0);assertBodies();}
`;

const actual=run(true,setup+`
SofiaLive.simulationRows=[];
const rails=Trams.__fleet();rails.splice(0); // Closed controlled roster before any test movement.
placeInitial(c,up,upPrev,route[0],1.5,.59,route);
placeInitial(lead,route[0],up,route[1],.43,.35,route.slice(1));
placeInitial(follower,up,upPrev,route[0],.45,.52,route);
Drivers.__indexVehicles();assertBodies();
let token=null,request=null,drain=null,staged=null,held=0;
for(let tick=0;tick<2000;tick++){
 update();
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
const photograph=()=>{
 const state=JSON.stringify(cars.map(q=>[q.id,q.s,q.distance,q.e?.stableId,q.next?.stableId,q.routeEdges?.map(e=>e.stableId)]));
 Trams.update(.05,R);const f=Trams.__interlockLastFrame();assert(f?.road&&f.rail);
 assert.equal(JSON.stringify(cars.map(q=>[q.id,q.s,q.distance,q.e?.stableId,q.next?.stableId,q.routeEdges?.map(e=>e.stableId)])),state);
 assert.equal(f.road.receiverSlots.length,1);const q=f.road.receiverSlots[0];
 assert(Object.isFrozen(q)&&Object.isFrozen(q.blockers)&&!q.admissionSupported&&!q.rearClearProven&&!q.railClearProven&&!q.futureCapacityGuaranteed);
 return {f,q};
};
const clear=photograph(),slot=clear.q.receiver;
assert.equal(clear.q.storageCurrent,true,JSON.stringify(clear.q));assert.equal(clear.q.status,'current-clear');
assert(slot&&slot.stationarySlotOnly&&slot.nativeRoadPoseAccepted&&slot.edge===route[6].stableId&&slot.s===2.688);
assert.equal(slot.halfLength,VehicleGeometry.size('taxi').l+.065);
const lane=api.laneOffset(route[6],0,'taxi'),prevLane=api.laneOffset(route[5],0,'taxi');
const receiverActor={...c,e:route[6],prev:route[5],next:route[7],chosen:true,lane:lane.idx,off:lane.off,prevOff:prevLane.off,s:slot.s};
const pose=Drivers.place(receiverActor);assert(Math.hypot(pose.x-slot.pose.x,pose.y-slot.pose.y)<1e-10&&Math.abs(pose.ang-slot.pose.ang)<1e-10);
const before=JSON.stringify(clear.f),cases=[];
const check=(n,fn)=>{fn();cases.push(n);};
check('actual indexed road body blocks',()=>{
 // Controlled new independent scene, no intervening simulation update or invented coordinate.
 const old={...lead};
 try{placeInitial(lead,route[6],route[5],route[7],slot.s,0,route.slice(7));
  const q=photograph().q;assert.equal(q.storageCurrent,false);assert(q.blockers.includes('road:'+lead.id));}
 finally{Object.assign(lead,old);Drivers.__indexVehicles();}
});
check('live frame unavailable',()=>{
 SofiaLive.simulationRows=undefined;const q=photograph().q;assert.equal(q.storageCurrent,null);assert.equal(q.reason,'road-observation-incomplete');SofiaLive.simulationRows=[];
});
check('identified pedestrian unresolved',()=>{
 R.peds.push({citizenId:'representative:9999',x:slot.pose.x,y:slot.pose.y,state:'walk'});
 try{const q=photograph().q;assert.equal(q.storageCurrent,null);assert(q.unresolved.includes('ped:representative:9999'));}
 finally{R.peds.pop();}
});
check('raw other owner retained',()=>{
 assert(Drivers.__claimJunction(lead,lead.e.b,1,null));const f=photograph(),q=f.q;
 assert(f.f.road.claims.some(x=>x.actor==='road:'+lead.id));assert(q.nativeClaims.length>0);
 assert(f.f.road.claims.some(x=>q.nativeClaims.includes(x.key)));assert(!q.rearClearProven);
});
check('source-native bus indexed without source field',()=>{
 // Reintroduce one actual registered native donor as a new independent no-motion observation.
 const b=busDonors.find(b=>b.source==null&&!b.retired&&!b.layover&&!b.turning&&b.r===b.servicePath);
 assert(b,'no ordinary native bus donor');buses.push(b);
 try{
  const {f}=photograph(),row=f.road.rows.find(q=>q.key==='bus:'+b.id);
  assert(row?.nativeService&&row.source==='sim'&&row.rawSource===null&&row.visible&&row.expectedVisible&&row.indexedBodyKind==='bus');
  assert(!f.road.unknown.includes('bus-source-or-index:'+row.key));
 }finally{buses.pop();Drivers.__indexVehicles();}
});
check('actual native indexed bus occupies receiver',()=>{
 // Find a genuine mapped service path through this receiving space.
 // This search is only controlled fixture setup; no actor moves after placement.
 let witness=null,probes=0;
 for(const b of busDonors){
  if(b.source!=null||b.retired||b.layover||b.turning||b.r!==b.servicePath||!Array.isArray(b.r.pts))continue;
  const r=b.r;
  for(let j=1;j<r.pts.length;j++){
   const a=r.pts[j-1],z=r.pts[j],sx=Math.min(a[0],z[0]),sy=Math.min(a[1],z[1]),ex=Math.max(a[0],z[0]),ey=Math.max(a[1],z[1]);
   if(slot.pose.x<sx-2||slot.pose.x>ex+2||slot.pose.y<sy-2||slot.pose.y>ey+2)continue;
   const lo=r.cum[j-1],hi=r.cum[j],n=Math.max(1,Math.ceil((hi-lo)/.02));
   assert(Number.isFinite(lo)&&Number.isFinite(hi)&&n<=10000);
   for(let k=0;k<=n;k++){
    assert(++probes<=50000,'mapped bus receiver setup bound');
    const station=lo+(hi-lo)*k/n,p=Drivers.placeBus({...b,s:station});
    if(VehicleGeometry.vehicleFootprintsOverlap('taxi',slot.pose,'bus',p,.006)){
     witness={b,station,p};break;
    }
   }
   if(witness)break;
  }
  if(witness)break;
 }
 assert(witness,'no genuine mapped bus path occupies receiver');
 const {b,station,p}=witness,oldS=b.s; b.s=station;buses.push(b);
 try{
  const {f,q}=photograph(),row=f.road.rows.find(q=>q.key==='bus:'+b.id);
  assert(row?.nativeService&&row.visible&&row.indexedBodyKind==='bus');
  assert(Math.hypot(row.pose.x-p.x,row.pose.y-p.y)<1e-10);
  assert.equal(q.storageCurrent,false);assert(q.blockers.includes('bus:'+b.id));
 }finally{buses.pop();b.s=oldS;Drivers.__indexVehicles();}
});
check('stale route cannot produce storage',()=>{
 const old=c.routeEdges;c.routeEdges=old.slice(1);const q=photograph().q;assert.equal(q.storageCurrent,null);assert.equal(q.reason,'stage-not-stationary-and-claim-free');c.routeEdges=old;
});
assert.equal(JSON.stringify(clear.f),before);
return {request,drain,staged,held,slot,storageCurrent:clear.q.storageCurrent,roster:clear.f.road.counts,cases,productionAdmission:false};
`);
assert.equal(actual.cases.length,7);
console.log('INTERLOCK RECEIVER STORAGE '+JSON.stringify(actual));
