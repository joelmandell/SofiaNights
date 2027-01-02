'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
 let code=fixture.code;
 if(enabled)code=once(code,'const ROAD_STAGE_INTENT_ENABLED=false;','const ROAD_STAGE_INTENT_ENABLED=true;');
 code=once(code,'const INTERLOCK_FRAME_CAPTURE_ENABLED=false;','const INTERLOCK_FRAME_CAPTURE_ENABLED=true;');
 code=once(code,anchor,anchor+' __roadCorridor:captureInterlockRoadCorridor,__roadBound:interlockRoadBodyBounds,__nativeBaseMovement:vehicleMovement,__augmentBotevEntry:augmentBotevEntryMovement,__augmentBotevExit:augmentBotevExitMovement,__stageRequest:requestStageIntention,__stageOwner:stageOwnerProgress,__stageCurrent:stageIntention,__stageRev:()=>{junctionRevision++;},');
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

const state=()=>JSON.stringify([c.id,c.s,c.distance,c.next?.stableId,c.routeEdges?.map(e=>e.stableId),c.goal?.x,c.goal?.y,c.trip,c.lane,c.off,c.speed,c.progressSpeed]);
const before=state(),claims=Drivers.__stageOwner(c),proof=Drivers.__roadCorridor(c);
assert(proof.complete,JSON.stringify(proof));assert(!proof.admissionSupported&&!proof.clearanceProven&&!proof.pavementContinuousProven);
assert.equal(state(),before);assert.deepEqual(Drivers.__stageOwner(c),claims);
assert.equal(proof.moves.length,6);assert(proof.rows.length>100&&proof.rows.length<=256);
assert.equal(proof.receiver.edge,route[6].stableId);assert.equal(proof.receiver.s,2.9);
assert(proof.receiver.station>=proof.maximumNominalClaimThreshold+.025);
assert(proof.moves[0].movement.railSweep&&proof.moves[0].movement.railTurn);
assert(proof.moves[3].movement.railSweep&&proof.moves[3].maximumRailExtension>=1.15);
const contains=(b,x,y)=>x>=b[0]&&y>=b[1]&&x<=b[2]&&y<=b[3];
const d=VehicleGeometry.size('taxi'),branches=new Set();let nativePoses=0,corners=0,checkedMovements=0,car={...c};
for(let n=0;n<7;n++){
 const e=route[n],next=route[n+1];car.next=next;car.chosen=true;
 const rows=proof.rows.filter(q=>q.edge===e.stableId);assert(rows.length);
 assert.equal(rows[0].lo,car.s);assert.equal(rows.at(-1).hi,n===6?2.9:e.len);
 for(let j=0;j<rows.length;j++){
  const q=rows[j];if(j)assert(Math.abs(q.lo-rows[j-1].hi)<1e-10);
  for(const name of n?['chosen','unchosen']:['chosen']){
   for(const b of q[name].branches)branches.add(b);
   for(let k=0;k<=20;k++){
    const s=q.lo+(q.hi-q.lo)*k/20,p=Drivers.place({...car,s,...(name==='unchosen'?{next:null,chosen:false}:{})});
    assert(contains(q[name].center,p.x,p.y),'native center outside continuous enclosure '+e.stableId);
    for(const a of [-d.l-.03,d.l+.03])for(const b of [-d.w-.03,d.w+.03]){
     const x=p.x+Math.cos(p.ang)*a-Math.sin(p.ang)*b,y=p.y+Math.sin(p.ang)*a+Math.cos(p.ang)*b;
     assert(contains(q.box,x,y),'native body outside continuous enclosure '+e.stableId);corners++;
    }
    nativePoses++;
   }
  }
 }
 if(n<6){
  const m=proof.moves[n],base=Drivers.__nativeBaseMovement(car,e.b,null);
  assert.deepEqual(m.movement,Drivers.__augmentBotevEntry(car,e.b,base));
  assert(m.extensionIsOwnershipDistance);
  const noTram=Drivers.__augmentBotevExit(car,e.b,m.movement,{networkTrams:[]});assert.deepEqual(noTram,m.movement);
  // Controlled fixture condition uses the actual native criterion, with
  // no motion or admission. A southbound held simulated cab near node.
  const held=Drivers.__augmentBotevExit(car,e.b,m.movement,{networkTrams:[{source:'sim',clearanceBlocked:true,dy:1,x:e.b.x,y:e.b.y-.5}]});
  if(e.sourceWayId==='904431778'&&next.sourceWayId==='287247457'){assert.equal(held.railExtension,1.15);assert(m.maximumRailExtension>=held.railExtension);}
  else assert.deepEqual(held,m.movement);
  assert.equal(m.edge,e.stableId);assert.equal(m.next,next.stableId);
  for(let j=0;j<2;j++){
   const strip=m.movement.strips[j],box=m.boxes[j];
   if(strip){const l=strip.halfLength+strip.pad,w=strip.halfWidth+strip.pad;
    for(const a of [-l,l])for(const b of [-w,w])assert(contains(box,strip.x+Math.cos(strip.ang)*a-Math.sin(strip.ang)*b,strip.y+Math.sin(strip.ang)*a+Math.cos(strip.ang)*b));}
   else for(const q of m.movement.segments[j])for(const a of [-m.movement.radius,m.movement.radius])for(const b of [-m.movement.radius,m.movement.radius])assert(contains(box,q.x+a,q.y+b));
  }
  if(m.movement.railSweep){const r=m.movement.railSweep,b=m.boxes.at(-1);for(const x of [-r.halfLength-r.pad,r.halfLength+r.pad])for(const y of [-r.halfWidth-r.pad,r.halfWidth+r.pad])assert(contains(b,r.x+Math.cos(r.ang)*x-Math.sin(r.ang)*y,r.y+Math.sin(r.ang)*x+Math.cos(r.ang)*y));}
  checkedMovements++;
 }
 const l=api.laneOffset(next,car.lane,car.kind);car={...car,e:next,prev:e,prevOff:car.off,s:0,lane:l.idx,off:l.off,next:null,chosen:false};
}
assert(branches.has('lane-and-fallback-hull'));assert.equal(checkedMovements,6);
assert.equal(Drivers.__roadBound({...c,parking:{}},c.s,c.s),null);
assert.equal(Drivers.__roadBound({...c,kind:'semi'},c.s,c.s),null);
assert.equal(Drivers.__roadBound({...c,e:{...c.e,custom:true}},c.s,c.s),null);
assert.equal(Drivers.__roadCorridor({...c}).complete,false);
const old=c.routeEdges;c.routeEdges=old.slice(1);assert.equal(Drivers.__roadCorridor(c).complete,false);c.routeEdges=old;
return {request,drain,staged,rows:proof.rows.length,movements:checkedMovements,nativePoses,corners,branches:[...branches],receiver:proof.receiver,maximumNominalClaimThreshold:proof.maximumNominalClaimThreshold,productionAdmission:false};
`);
console.log('INTERLOCK ROAD CORRIDOR '+JSON.stringify(actual));
