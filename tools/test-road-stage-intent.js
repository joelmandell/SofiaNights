'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const toggle='const ROAD_STAGE_INTENT_ENABLED=false;';
const anchor='    build, update, seed, phase,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
  let code=fixture.code;
  assert.equal(code.split(toggle).length,2);
  if(enabled)code=once(code,toggle,'const ROAD_STAGE_INTENT_ENABLED=true;');
  if(enabled)code=once(code,"function requestStageIntention(c,R){\n    if(!ROAD_STAGE_INTENT_ENABLED||!c||roadStageIntents.has(c)||!stageRouteSource(c))return null;\n    const t=BOTEV_ROAD_STAGE,remaining=t.station-c.s,owner=stageOwnerProgress(c);\n    const v=Math.max(c.speed??0,c.progressSpeed??0);\n    if(!owner||remaining<0||owner.count&&owner.remaining>=remaining-1e-8||\n       remaining<v*v/(2*FOLLOW_BRAKE)+FOLLOW_REACTION*v)return null;\n    if(!Array.isArray(R?.peds)||R.peds.length||activePedestrianClaims||\n       !Array.isArray(R?.networkTrams)||R.networkTrams.some(q=>q.source!=='sim'||![q.x,q.y,q.ang].every(Number.isFinite)))return null;\n    const p=place({...c,s:t.station}),current=place(c);\n    if(!roadClear(c.kind,p.x,p.y,p.ang)||Math.hypot(p.x-t.x,p.y-t.y)>1e-10||Math.abs(p.ang-t.ang)>1e-10)return null;\n    if(R.networkTrams.some(q=>q.yieldingTo===c.id||vehicleFootprintsOverlap(c.kind,p,'tram',q,.085)||vehicleFootprintsOverlap(c.kind,current,'tram',q,.06)))return null;\n    if(fleet.length+buses.length>512)return null;\n    const rows=[];\n    for(const a of fleet)if(a!==c)rows.push({kind:a.kind,p:place(a)});\n    for(const a of buses){\n      if(a.source==='live'||a.source==='stale')return null;\n      rows.push({kind:a.kind,p:placeBus(a)});\n    }\n    if(rows.some(q=>!q.p||![q.p.x,q.p.y,q.p.ang].every(Number.isFinite)))return null;\n    if([p,current].some(v=>rows.some(q=>vehicleFootprintsOverlap(c.kind,v,q.kind,q.p,.06))))return null;\n    const i={world,fleet,roadRevision:worldRoadRevision,junctionRevision,edge:c.e,prev:c.prev,next:c.next,\n      lane:c.lane,off:c.off,prevOff:c.prevOff,goal:c.goal,goalX:c.goal?.x,goalY:c.goal?.y,trip:c.trip,\n      route:c.routeEdges.slice(),station:t.station,createdAt:clock,draining:owner.count>0,geometryKnown:true,status:owner.count?'draining':'approaching'};\n    roadStageIntents.set(c,i);\n    return i;\n  }\n  ","let qaStageReject=null;\n  function qaStageDiagnostic(c,R){\n    const t=BOTEV_ROAD_STAGE,p=place({...c,s:t.station}),current=place(c);\n    const v=Math.max(c.speed??0,c.progressSpeed??0),own=stageOwnerProgress(c);\n    const recent=fleet.filter(a=>a!==c).slice(0,8).map(a=>{const q=place(a);return {id:a.id,kind:a.kind,e:a.e?.stableId??null,s:a.s,lane:a.lane,off:a.off,p:q,currentHit:vehicleFootprintsOverlap(c.kind,current,a.kind,q,.06),stageHit:vehicleFootprintsOverlap(c.kind,p,a.kind,q,.06)};});\n    return {reason:qaStageReject,clock,id:c.id,kind:c.kind,e:c.e?.stableId??null,prev:c.prev?.stableId??null,next:c.next?.stableId??null,\n      s:c.s,lane:c.lane,off:c.off,prevOff:c.prevOff,goal:c.goal?{x:c.goal.x,y:c.goal.y}:null,trip:c.trip,chosen:c.chosen,route:c.routeEdges?.map(e=>e.stableId).slice(0,16)??null,\n      identity:stageRouteSource(c),registered:fleet.includes(c),valid:routeIntentActorValid(c),remaining:t.station-c.s,braking:v*v/(2*FOLLOW_BRAKE)+FOLLOW_REACTION*v,\n      owner:own?{count:own.count,remaining:own.remaining}:null,stage:p,current,stagePainted:roadClear(c.kind,p.x,p.y,p.ang),stageDelta:[p.x-t.x,p.y-t.y,p.ang-t.ang],\n      roster:{cars:fleet.length,buses:buses.length,peds:R?.peds?.length??null,rails:R?.networkTrams?.length??null},nearRoad:recent};\n  }\n  function requestStageIntention(c,R){\n    qaStageReject=null;\n    if(!ROAD_STAGE_INTENT_ENABLED||!c||roadStageIntents.has(c)||!stageRouteSource(c)){qaStageReject=\"identity\";return null;}\n    const t=BOTEV_ROAD_STAGE,remaining=t.station-c.s,owner=stageOwnerProgress(c);\n    const v=Math.max(c.speed??0,c.progressSpeed??0);\n    if(!owner||remaining<0||owner.count&&owner.remaining>=remaining-1e-8||\n       remaining<v*v/(2*FOLLOW_BRAKE)+FOLLOW_REACTION*v){qaStageReject=\"owner-braking\";return null;}\n    if(!Array.isArray(R?.peds)||R.peds.length||activePedestrianClaims||\n       !Array.isArray(R?.networkTrams)||R.networkTrams.some(q=>q.source!=='sim'||![q.x,q.y,q.ang].every(Number.isFinite))){qaStageReject=\"roster-unknown\";return null;}\n    const p=place({...c,s:t.station}),current=place(c);\n    if(!roadClear(c.kind,p.x,p.y,p.ang)||Math.hypot(p.x-t.x,p.y-t.y)>1e-10||Math.abs(p.ang-t.ang)>1e-10){qaStageReject=\"stage-pose\";return null;}\n    if(R.networkTrams.some(q=>q.yieldingTo===c.id||vehicleFootprintsOverlap(c.kind,p,'tram',q,.085)||vehicleFootprintsOverlap(c.kind,current,'tram',q,.06))){qaStageReject=\"rail-contact\";return null;}\n    if(fleet.length+buses.length>512){qaStageReject=\"roster-bound\";return null;}\n    const rows=[];\n    for(const a of fleet)if(a!==c)rows.push({kind:a.kind,p:place(a)});\n    for(const a of buses){\n      if(a.source==='live'||a.source==='stale'){qaStageReject=\"bus-source\";return null;}\n      rows.push({kind:a.kind,p:placeBus(a)});\n    }\n    if(rows.some(q=>!q.p||![q.p.x,q.p.y,q.p.ang].every(Number.isFinite))){qaStageReject=\"body-pose\";return null;}\n    if([p,current].some(v=>rows.some(q=>vehicleFootprintsOverlap(c.kind,v,q.kind,q.p,.06)))){qaStageReject=\"road-body-contact\";return null;}\n    const i={world,fleet,roadRevision:worldRoadRevision,junctionRevision,edge:c.e,prev:c.prev,next:c.next,\n      lane:c.lane,off:c.off,prevOff:c.prevOff,goal:c.goal,goalX:c.goal?.x,goalY:c.goal?.y,trip:c.trip,\n      route:c.routeEdges.slice(),station:t.station,createdAt:clock,draining:owner.count>0,geometryKnown:true,status:owner.count?'draining':'approaching'};\n    roadStageIntents.set(c,i);\n    return i;\n  }\n  ");
  code=once(code,anchor,anchor+' __stageRequest:requestStageIntention,__stageCurrent:(c,R)=>stageIntention(c,R),__stageRev:()=>{junctionRevision++;},__stageCancel:cancelStageIntention,__stageRoom:stageRoom,__stageOwner:stageOwnerProgress,__stageClock:()=>clock,__stageDiagnostic:typeof qaStageDiagnostic===\'function\'?qaStageDiagnostic:()=>null,');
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
const [c,lead,follower]=cars;cars.splice(3);buses.splice(0);assert.equal(Drivers.__activePedestrianClaims(),0);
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
const disabled=run(false,setup+`
placeInitial(c,route[0],up,route[1],.2,.5,route.slice(1));
placeInitial(lead,route[0],up,route[1],1.1,.4,route.slice(1));
placeInitial(follower,up,upPrev,route[0],.5,.4,route);
Drivers.__indexVehicles();assertBodies();
const before={...c,routeEdges:c.routeEdges.slice()},stats=Drivers.diagnostics();
assert.equal(Drivers.__stageRequest(c,R),null);assert.equal(Drivers.__stageCurrent(c,R),null);assert.equal(Drivers.__stageRoom(c,null),Infinity);
assert.deepEqual(c,before);assert.deepEqual(Drivers.diagnostics(),stats);
return {disabled:true};
`);
assert(disabled.disabled);
const unit=run(true,setup+`
placeInitial(c,route[0],up,route[1],.2,.5,route.slice(1));
placeInitial(lead,route[0],up,route[1],1.1,.4,route.slice(1));
placeInitial(follower,up,upPrev,route[0],.5,.4,route);
Drivers.__indexVehicles();assertBodies();
const cases=[],check=(name,fn)=>{fn();cases.push(name);};
check('foreign actor',()=>assert.equal(Drivers.__stageRequest({...c},R),null));
check('unknown route',()=>{const r=c.routeEdges;c.routeEdges=null;assert.equal(Drivers.__stageRequest(c,R),null);c.routeEdges=r;});
check('live observation',()=>{R.networkTrams=[{source:'live',x:0,y:0,ang:0}];assert.equal(Drivers.__stageRequest(c,R),null);R.networkTrams=[];});
check('occupied certified stationary stage refuses',()=>{
 const old=lead.s;
 try{
  lead.s=1.8375;Drivers.__indexVehicles();assertBodies();
  assert.equal(Drivers.__stageRequest(c,R),null);
  const witness=Drivers.__stageDiagnostic(c,R);assert.equal(witness.reason,'road-body-contact');
  assert(witness.nearRoad.some(q=>q.id===lead.id&&q.stageHit&&!q.currentHit));
 }finally{lead.s=old;Drivers.__indexVehicles();}
});
check('measured existing owner',()=>{
 assert(Drivers.__claimJunction(c,up.b,.35,null));const own=Drivers.__stageOwner(c);assert.equal(own.count,1);assert(Math.abs(own.remaining-.35)<1e-8);
 const i=Drivers.__stageRequest(c,R);assert(i);assert.equal(Drivers.__stageRoom(c,i),Infinity);assert(!Drivers.__stageCancel(c,i));
 const rawBefore=Drivers.__storedOwnerId(up.b);assert.equal(rawBefore,c.id);assert.equal(Drivers.__stageCurrent(c,R),i);
 // Observation-only unit: native claim record remains, no release forced.
 assert.equal(Drivers.__stageOwner(c).count,1);
 assert(Drivers.__claimJunction(c,up.b,.35,null),'same native owner renewal');
 assert.equal(Drivers.__stageOwner(c).count,1);
});
check('owner remains after route invalidation',()=>{
 const old=c.routeEdges;c.routeEdges=old.slice(1);
 assert.equal(Drivers.__stageCurrent(c,R),null);assert.equal(Drivers.__stageOwner(c).count,1);
 c.routeEdges=old;
});
check('same-id clone is not registered',()=>{
 const q={...c};assert.equal(Drivers.__stageRequest(q,R),null);
});
return {cases};
`);
assert.equal(unit.cases.length,7);
const extra=run(true,setup+`
placeInitial(c,route[0],up,route[1],.2,.5,route.slice(1));
placeInitial(lead,route[0],up,route[1],1.1,.4,route.slice(1));
placeInitial(follower,up,upPrev,route[0],.5,.4,route);
Drivers.__indexVehicles();assertBodies();
const i=Drivers.__stageRequest(c,R);assert(i);assert(Drivers.__stageRoom(c,i)<Infinity);
assert(!Drivers.__claimJunction(c,c.e.b,.3,null),'new native claim while stage bound');
assert.equal(Drivers.__stageOwner(c).count,0);
R.networkTrams=[{source:'live',x:0,y:0,ang:0}];assert.equal(Drivers.__stageCurrent(c,R),i);assert.equal(i.status,'unknown-stage');assert(!Drivers.__stageCancel(c,i));assert(Number.isFinite(Drivers.__stageRoom(c,i)));
R.networkTrams=[];assert.equal(Drivers.__stageCurrent(c,R),i);
c.goal={x:goal.x,y:goal.y};assert.equal(Drivers.__stageCurrent(c,R),null);assert.equal(Drivers.__stageOwner(c).count,0);
const k=Drivers.__stageRequest(c,R);assert(k);Drivers.__stageRev();assert.equal(Drivers.__stageCurrent(c,R),null);
const l=Drivers.__stageRequest(c,R);assert(l);Drivers.seed(12,R);assert(!Drivers.fleet.includes(c));assert.equal(Drivers.__stageCurrent(c,R),null);assert(!Drivers.__stageCancel(c,l));
return {newClaimRejected:true,unknownStageRetained:true,goalRevisionFleetInvalidated:true};
`);
assert(extra.newClaimRejected&&extra.unknownStageRetained&&extra.goalRevisionFleetInvalidated);
const actual=run(true,setup+`
placeInitial(c,up,upPrev,route[0],1.5,.59,route);
placeInitial(lead,route[0],up,route[1],.43,.35,route.slice(1));
placeInitial(follower,up,upPrev,route[0],.45,.52,route);
Drivers.__indexVehicles();assertBodies();
let token=null,request=null,drain=null,staged=null,queueSamples=0,leadProgress=0,followerProgress=0,lastD=c.distance,held=0;
for(let tick=0;tick<2000;tick++){
 update();assert(c.distance>=lastD);lastD=c.distance;
 if(!token&&c.e===route[0]&&c.chosen&&c.next===route[1]){
  const own=Drivers.__stageOwner(c);assert(own?.count>0,'expected actual upstream native claim');
  assert.equal(lead.e,route[0],'controlled lead remains on stage approach');assert(lead.s>c.s&&lead.distance>0,'actual moving lead ahead');
  token=Drivers.__stageRequest(c,R);if(!token){const q=Drivers.__stageDiagnostic(c,R);console.log('STAGE REFUSAL '+JSON.stringify({...q,nearRoad:undefined}));for(const row of q.nearRoad)console.log('STAGE BODY '+JSON.stringify(row));}assert(token,'actual eligible stage intention refused');
  request={tick,s:c.s,distance:c.distance,remaining:own.remaining,claims:own.count,leadS:lead.s};
 }
 if(!token)continue;
 assert.equal(Drivers.__stageCurrent(c,R),token,'persistent stage lost while native queue changes');
 const own=Drivers.__stageOwner(c),room=Drivers.__stageRoom(c,token);
 assert(own&&c.e===route[0]&&c.next===route[1]);
 if(own.count){assert.equal(room,Infinity);assert(!Drivers.__stageCancel(c,token));}
 else {
  if(!drain)drain={tick,s:c.s,distance:c.distance,claims:0};
  assert(room>=0&&Math.abs(room-(stageS-c.s))<1e-8);
  assert(c.s<=stageS+1e-8);
  if(c.waitReason==='queue')queueSamples++;
 }
 leadProgress=lead.distance;followerProgress=follower.distance;
 if(Math.abs(c.s-stageS)<1e-8&&c.speed<=.02&&c.progressSpeed<=.02){
  if(!staged)staged={tick,s:c.s,distance:c.distance,claims:own.count};
  assert.equal(own.count,0);assert.equal(room,0);
  assert.equal(Drivers.__stageCurrent(c,R),token);
  if(++held===20)break;
 }
}
assert(request&&drain&&staged&&held===20&&leadProgress>0&&followerProgress>0,'native stage not reached '+JSON.stringify({request,drain,staged,held,leadProgress,followerProgress,queueSamples,c:{s:c.s,wait:c.waitReason}}));
assert(drain.distance-request.distance>=request.remaining-1e-8);
assert(staged.distance>drain.distance&&staged.claims===0);
assert(!Drivers.__stageCancel(c,{}));assert(Drivers.__stageCancel(c,token));assert.equal(Drivers.__stageCurrent(c,R),null);
const stoppedD=c.distance;
for(let k=0;k<200&&c.distance===stoppedD;k++)update();
assert(c.distance>stoppedD,'native movement did not resume after explicit unoccupied controlled cancellation');
return {request,drain,staged,held,queueSamples,leadProgress,followerProgress,releasedProgress:c.distance-stoppedD,roster:{cars:3,buses:0,peds:0,rail:0}};
`);
console.log('ROAD STAGE INTENT '+JSON.stringify({disabled,unit,extra,actual,productionAdmission:false}));
