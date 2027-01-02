'use strict';
const assert=require('node:assert/strict'),fixture=require('./traffic-fixture-harness');
const anchor='    build, update, seed, phase,',railAnchor='    __fleet:()=>fleet, __pointAt:pointAt, routes,';
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
function run(enabled,body){
 let code=fixture.code;
 if(enabled)code=once(code,'const INTERLOCK_FRAME_CAPTURE_ENABLED=false;','const INTERLOCK_FRAME_CAPTURE_ENABLED=true;');
 code=once(code,anchor,anchor+' __interlockRawClaims:()=>[...junctionOwners].map(([key,q])=>({key,actor:q.actor,clearAt:q.clearAt})),__interlockRoadClock:()=>clock,');
 code=once(code,railAnchor,railAnchor+' __interlockLastFrame:()=>lastInterlockFrame,__interlockSquare:squareRequest,');
 return new Function('assert',fixture.prefix+code+'\n'+body)(assert);
}
const setup=`
const game=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g:game,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
SofiaLive.simulationRows=[];
Drivers.update(.001,R);Drivers.__pauseAdmission();
const cars=Drivers.fleet,buses=Drivers.buses,rails=Trams.__fleet();
assert(cars.length>=2&&buses.length>=1&&rails.length>=1);
function freeze(o){if(!o||typeof o!=='object')return;assert(Object.isFrozen(o));for(const q of Object.values(o))freeze(q);}
function state(c){return JSON.stringify([c.id,c.s,c.distance,c.trip,c.lane,c.kind,c.next?.stableId]);}
const before=cars.map(state);
// Controlled placement of one actual existing actor at a native turnout request, before either class advances.
const tr=rails.find(t=>!t.parked&&t.path&&[1,-1].includes(t.dir)&&Number.isFinite(t.s)&&Trams.__interlockSquare(t)&&!(t.dwell>0));
let selected=tr;
if(!selected){
 for(const t of rails){
  if(t.parked||!t.path||![1,-1].includes(t.dir))continue;
  const a=t.path.serviceStart??t.path.startS??0,b=t.path.endS??t.path.len;
  if(![a,b].every(Number.isFinite)||b<=a||b-a>512)continue;
  for(let n=0;n<=Math.ceil((b-a)/.1);n++){
   const s=Math.min(b,a+n*.1),q=Trams.__interlockSquare(t,s);
   if(q&&q.room>=0&&q.room<=.3){const p=Trams.__pointAt(t.path,s,t.dir),pose={x:p.x,y:p.y,ang:Math.atan2(p.dy*t.dir,p.dx*t.dir)};
    if(rails.some(other=>other!==t&&!other.parked&&(()=>{const o=Trams.__pointAt(other.path,other.s,other.dir);return VehicleGeometry.vehicleFootprintsOverlap('tram',pose,'tram',{x:o.x,y:o.y,ang:Math.atan2(o.dy*other.dir,o.dx*other.dir)},.06);})()))continue;
    t.s=s;t.dwell=0;t.at=null;selected=t;break;}
  }
  if(selected)break;
 }
}
assert(selected,'no actual native turnout request placement');
const owner=cars[0],node=owner.e.b;
assert(Drivers.__claimJunction(owner,node,1,null),'controlled native owner claim failed');
assert(Drivers.__interlockRawClaims().some(q=>q.actor===owner));
const railState=()=>rails.map(t=>[t.id,t.s,t.dir,t.dwell,t.clearanceReason??null,t.travelDistance??null]);
`;
const disabled=run(false,setup+`
Trams.update(.05,R);assert.equal(Trams.__interlockLastFrame(),null);
return {disabled:true,roadUnchanged:JSON.stringify(cars.map(state))===JSON.stringify(before),railState:railState(),ownerCount:Drivers.__interlockRawClaims().length};
`);
assert(disabled.disabled&&disabled.roadUnchanged);
const actual=run(true,setup+`
const railBefore=new Map(rails.map(t=>[t.id,{s:t.s,dir:t.dir}]));
Trams.update(.05,R);const snap=Trams.__interlockLastFrame();assert(snap);
assert.deepEqual(cars.map(state),before);assert.equal(snap.road.roadClock,Drivers.__interlockRoadClock());
assert.equal(snap.rail.railClock,Trams.clock);assert(snap.priorRoadPose&&snap.railPreAdvance&&!snap.admissionSupported);freeze(snap);
assert.equal(snap.road.counts.cars,cars.length);assert.equal(snap.road.counts.buses,buses.length);
assert.equal(snap.road.rows.filter(q=>q.key.startsWith('road:')).length,cars.length);
assert.equal(snap.road.rows.filter(q=>q.key.startsWith('bus:')).length,buses.length);
assert.equal(snap.rail.counts.raw,rails.length);assert.equal(snap.rail.rows.length,rails.length);
// Schedule may activate parked actors at a different station; active stable actors can only advance after capture.
let preadvanceWitness=0;
for(const t of rails){const q=snap.rail.rows.find(q=>q.key==='rail:'+t.id);assert(q);
 const old=railBefore.get(t.id);
 if(!q.parked&&old&&q.s===old.s&&q.dir===old.dir&&t.dir===q.dir&&t.s!==q.s)preadvanceWitness++;
}
assert(preadvanceWitness>0,'no independently observed preadvance rail pose');
assert.deepEqual(snap.rail.sections.map(q=>q.section),['northBend','turnout','botev']);
for(const section of snap.rail.sections){assert(!section.nativeOwnerClosure&&!section.rearClearProven);for(const q of section.requests)assert(snap.rail.rows.some(t=>t.key===q.key&&t.generation===q.generation&&t.dir===q.dir));}
assert(snap.road.claims.length>0&&snap.road.claims.length===Drivers.__interlockRawClaims().length);
assert(snap.rail.sections.some(q=>q.requests.length>0),'no native section request captured');
for(const c of Drivers.__interlockRawClaims()){const row=snap.road.claims.find(q=>q.key===c.key);assert(row&&row.clearAt===c.clearAt);}
const afterFirstRail=railState(),first=JSON.stringify(snap);Trams.update(.05,R);const second=Trams.__interlockLastFrame();
assert(second.epoch===snap.epoch+1&&JSON.stringify(snap)===first);
const map=new Map(snap.road.rows.map(q=>[q.key,q.generation]));for(const q of second.road.rows)if(map.has(q.key))assert.equal(q.generation,map.get(q.key));
const ped={x:1,y:1,state:'walk'};R.peds.push(ped);Trams.update(.05,R);const third=Trams.__interlockLastFrame();
assert(third.road.unknown.includes('pedestrian-identity-unknown'));assert.equal(third.road.observationComplete,false);
assert(third.road.rows.some(q=>q.kind==='pedestrian'&&!q.stableIdentity));
R.peds.pop();SofiaLive.simulationRows=undefined;Trams.update(.05,R);const fourth=Trams.__interlockLastFrame();
assert(!fourth.road.observationComplete&&!fourth.rail.observationComplete);
assert(fourth.road.unknown.includes('live-frame-unavailable')&&fourth.rail.unknown.includes('live-frame-unavailable'));
Trams.update(.05);const absent=Trams.__interlockLastFrame();
assert(!absent.road.observationComplete&&absent.road.unknown.includes('road-world-or-renderer-unavailable'));
assert.equal(absent.admissionSupported,false);
return {first:{epoch:snap.epoch,road:snap.road.counts,rail:snap.rail.counts,roadUnknown:snap.road.unknown.length,railUnknown:snap.rail.unknown.length,roadUnsupported:snap.road.unsupported.length,railUnsupported:snap.rail.unsupported.length,sections:snap.rail.sections.map(q=>({section:q.section,requests:q.requests.length,selected:q.selected}))},
 preadvanceWitness,afterFirstRail,ownerCount:snap.road.claims.length,immutable:true,epochMonotonic:true,anonymousPedUnknown:true,liveFrameUnknown:true,rendererUnavailable:true,productionAdmission:false};
`);
assert.deepEqual(actual.afterFirstRail,disabled.railState);assert.equal(actual.ownerCount,disabled.ownerCount);delete actual.afterFirstRail;delete disabled.railState;
console.log('INTERLOCK NATIVE FRAME '+JSON.stringify({disabled,actual,enabledDisabledNativeMovementEqual:true}));
