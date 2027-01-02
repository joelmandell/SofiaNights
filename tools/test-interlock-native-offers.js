'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
 let code=fixture.code;
 if(enabled)code=once(code,'const ROAD_STAGE_INTENT_ENABLED=false;','const ROAD_STAGE_INTENT_ENABLED=true;');
 code=once(code,'const INTERLOCK_NATIVE_OFFERS_ENABLED=false;','const INTERLOCK_NATIVE_OFFERS_ENABLED=true;');
 code=once(code,'const INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED=false;','const INTERLOCK_NATIVE_RAIL_OFFERS_ENABLED=true;');
 code=once(code,'const INTERLOCK_FRAME_CAPTURE_ENABLED=false;','const INTERLOCK_FRAME_CAPTURE_ENABLED=true;');
 code=once(code,anchor,anchor+' __roadOffer:requestNativeRoadOffers,__roadAck:nativeRoadOfferObservation,__cancelStage:cancelStageIntention,__roadCorridor:captureInterlockRoadCorridor,__roadBound:interlockRoadBodyBounds,__nativeBaseMovement:vehicleMovement,__augmentBotevEntry:augmentBotevEntryMovement,__augmentBotevExit:augmentBotevExitMovement,__stageRequest:requestStageIntention,__stageOwner:stageOwnerProgress,__stageCurrent:stageIntention,__stageRev:()=>{junctionRevision++;},');
 code=once(code,railAnchor,railAnchor+' __interlockLastFrame:()=>lastInterlockFrame,__railOffer:requestNativeRailOffers,__railAck:nativeRailOfferObservation,');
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
const rails=Trams.__fleet(),donor=rails.find(t=>t.route.id==='TM30'&&t.route.paths.indexOf(t.path)===1);assert(donor);rails.splice(0); // Closed controlled roster before any test movement.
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


assert(!Drivers.__roadOffer({...c}));assert(Drivers.__roadOffer(c));assert(!Drivers.__roadOffer(c));
const proof=Drivers.__roadCorridor(c);assert(proof.complete);
const firstDistance=c.distance,stopDistance=firstDistance+proof.receiver.station;
let heldAck=null,moving=0,claimFit=0,renewed=0,positive=null,edgeChanges=0;
for(let n=0;n<10;n++){
 update();const q=Drivers.__roadAck();assert(q&&q.complete&&q.sourceValid&&q.afterValid&&!q.capApplied&&!q.admissionSupported&&!q.commonPreadvanceFrame&&!q.temporalCoherenceProven);
 assert.equal(q.offered,0);assert.equal(q.actual,0);heldAck=q;
}
assert(Drivers.__cancelStage(c,token)); // Existing native controlled cancellation; no new rail or road authority.
for(let n=0;n<1800;n++){
 update();const q=Drivers.__roadAck();
 assert(q&&!q.capApplied&&!q.admissionSupported);
 if(q.complete){
  assert(Math.abs(q.afterDistance-q.sourceDistance-q.actual)<1e-10);
  assert(q.actual>=0&&q.actual<=q.offered+1e-10);
  assert.equal(q.stopRemaining,stopDistance-q.sourceDistance);
  if(q.afterEdge!==q.sourceEdge)edgeChanges++;
  if(q.actual>1e-8){moving++;if(!positive)positive=q;}
  for(const a of q.claims){
   if(a.renewal){renewed++;continue;}
   assert.equal(a.fitsNewClaim,a.requestedClearance!==null&&a.requestedClearance<=a.remainingToStop-1e-8);
   assert.equal(a.actualMeasuredClearAt,a.requestedAtDistance+a.requestedClearance);
   if(a.fitsNewClaim)claimFit++;
  }
 }
 if(moving>20&&claimFit>0&&edgeChanges>0)break;
}
assert(heldAck&&positive&&moving>20&&claimFit>0&&edgeChanges>0);
const beforeRoad=c.distance,railBefore=donor.s;
Object.assign(donor,{parked:false,finishing:false,dwell:0,at:null,boarders:null,travelDistance:0,retryAt:0,sweepFrom:null});
rails.push(donor);assert(!Trams.__railOffer({...donor})&&Trams.__railOffer(donor));
let railAck=null;for(let n=0;n<100;n++){Trams.update(.05,R);const q=Trams.__railAck();
 assert(q&&!q.capApplied&&!q.admissionSupported&&!q.commonPreadvanceFrame&&!q.temporalCoherenceProven);
 if(q.complete&&q.actual>0){assert(q.actual<=q.offered+1e-10);railAck=q;break;}}
assert(railAck&&c.distance===beforeRoad&&donor.s!==railBefore);
const saved=donor.dir;donor.dir=-saved;Trams.update(.05,R);assert.equal(Trams.__railAck(),null);donor.dir=saved;
c.routeEdges=null;update();assert.equal(Drivers.__roadAck(),null);
return {request,drain,staged,heldAck,moving,claimFit,renewed,edgeChanges,positive,railAck,admissionSupported:false};
`);
for(const [key,value] of Object.entries(actual))console.log('NATIVE OFFER '+key+' '+JSON.stringify(value));
