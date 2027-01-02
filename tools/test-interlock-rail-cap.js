'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
 let code=fixture.code;
 if(enabled)code=once(code,'const INTERLOCK_RAIL_CAP_ENABLED=false;','const INTERLOCK_RAIL_CAP_ENABLED=true;');
 code=once(code,'const INTERLOCK_FRAME_CAPTURE_ENABLED=false;','const INTERLOCK_FRAME_CAPTURE_ENABLED=true;');
 const anchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
 code=once(code,anchor,anchor+' __capRequest:requestRailCapIntent,__capWithdraw:requestRailCapWithdrawal,__capObserve:railCapObservation,__capEntryExit:railCapEntryExit,__capSquare:squareRequest,__capGeneration:tramPathIdentity,__capFrame:()=>lastInterlockFrame,');
 return new Function('assert',fixture.prefix+code+'\n'+body)(assert);
}
const setup=`
const game=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
SofiaLive.simulationRows=[];
Drivers.update(.001,R);Drivers.__pauseAdmission();
Drivers.fleet.splice(0);Drivers.buses.splice(0);
const all=Trams.__fleet(),incoming=all.find(t=>t.route.id==='TM30'&&t.route.paths.indexOf(t.path)===1),
 old=all.find(t=>t.route.id==='TM25'&&t.route.paths.indexOf(t.path)===0);
assert(incoming&&old&&old.path.terminal);
all.splice(0,all.length,incoming,old);
const init=(t,s,dir)=>Object.assign(t,{s,dir,parked:false,finishing:false,dwell:0,at:null,boarders:null,travelDistance:0,retryAt:0,sweepFrom:null});
old.dir=old.path.terminal;init(old,old.dir>0?4.3689:old.path.len-4.3689,old.dir);
incoming.dir=1;
const e=Trams.__capEntryExit(incoming);assert(e&&e.entry<e.exit);
const d=VehicleGeometry.size('tram'),radius=Math.hypot(d.l+.03,d.w+.03)+1e-8;
const target=e.entry-(.3+2*radius);
init(incoming,target-.05,1);
assert(Trams.__capSquare(old)?.room<0&&!Trams.__capSquare(incoming)&&!Trams.__capSquare(incoming,target));
const initialOldS=old.s,generation=Trams.__capGeneration(incoming),ownerGeneration=Trams.__capGeneration(old);
const pose=(t,s=t.s)=>{const p=Trams.__pointAt(t.path,s,t.dir);return {x:p.x,y:p.y,ang:Math.atan2(p.dy*t.dir,p.dx*t.dir)};};
const check=()=>assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(incoming),'tram',pose(old),.03),'sampled rail body contact');
check();
function tick(){const a=incoming.s,b=old.s;Trams.update(.05,R);check();assert.equal(Trams.__capGeneration(incoming),generation);assert.equal(Trams.__capGeneration(old),ownerGeneration);assert.equal(incoming.dir,1);assert.equal(old.dir,old.path.terminal);return {a,b};}
`;
const disabled=run(false,setup+`
assert(!Trams.__capRequest(incoming));tick();assert.equal(Trams.__capObserve(),null);
return {incoming:incoming.s,owner:old.s,productionCap:false};
`);
const actual=run(true,setup+`
assert(!Trams.__capRequest({...incoming}));assert(Trams.__capRequest(incoming));assert(!Trams.__capWithdraw(incoming));
let firstOwner=null,ack=null,drain=null,held=0,steps=0;
for(let n=0;n<2000;n++){
 tick();steps++;const q=Trams.__capObserve(),frame=Trams.__capFrame();
 assert(q&&!q.roadAdmissionSupported&&q.status!=='invalid',JSON.stringify(q));assert(q.geometry?.candidateRequests===0);
 assert(frame.road.observationComplete&&frame.road.counts.cars===0&&frame.road.counts.buses===0&&frame.road.counts.peds===0&&frame.road.rows.length===0&&frame.road.claims.length===0);
 assert.equal(q.generation,generation);assert.equal(q.dir,1);assert.equal(q.target,target);
 if(n===0){firstOwner=old.s;assert(frame.rail.sections.find(s=>s.section==='turnout').requests.some(r=>r.key==='rail:'+old.id&&r.room<0&&r.eligible));}
 if(q.applied&&!ack){ack=q.applied;assert(ack.nativeTravel>ack.issuedTravel&&Math.abs(ack.actualTravel-ack.issuedTravel)<1e-10);assert.equal(incoming.s,target);}
 if(q.applied){held++;assert(Math.abs(incoming.s-target)<1e-10);assert.deepEqual(q.applied,ack,'first applied ACK must be immutable');}
 if(q.ownerDrained){drain={s:old.s,distance:old.travelDistance,ownerExit:q.ownerExit,clock:q.geometry.clock};break;}
}
assert(ack&&drain&&held>0&&firstOwner>initialOldS&&drain.distance>0,'missing native cap, owner progress or measured exit');
assert(!Trams.__capSquare(old)&&drain.s>=drain.ownerExit);
assert(Trams.__capWithdraw(incoming));const before=incoming.s;tick();const end=Trams.__capObserve();
assert(end.withdrawAck&&end.withdrawAck.capApplied===false&&end.resumed&&incoming.s>before);
return {firstOwner,initialOldS,ack,drain,held,steps,target,before,after:incoming.s,withdrawAck:end.withdrawAck,roster:{rail:2,cars:0,buses:0,peds:0,live:0},productionAdmission:false};
`);
assert.equal(actual.firstOwner,disabled.owner);
const incompleteRoad=run(true,setup+`
assert(Trams.__capRequest(incoming));Trams.update(.05);const q=Trams.__capObserve();assert.equal(q.status,'invalid');assert.equal(q.reason,'road-roster-not-closed-empty');assert.equal(q.applied,null);return {refused:true};
`);
assert(incompleteRoad.refused);
console.log('INTERLOCK NATIVE RAIL CAP '+JSON.stringify({disabled,actual,incompleteRoad}));
