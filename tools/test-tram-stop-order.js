'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tram=fleet[0];
fleet.splice(1);
const stops=[0,.01,.02,3.98,3.99,4].map(s=>({s,x:40+s,y:40,n:'stop '+s}));
const path={pts:[[40,40],[44,40]],cum:[0,4],len:4,stops};
const events=[];
Trams.onStop((actor,stop)=>events.push([actor.dir,stop.s]));
for(const dir of [-1,1]){
 const start=dir===1?3.97:.03;
 Object.assign(tram,{path,s:start,dir,travelDistance:0,dwell:0,at:null,speed:.5});
 events.length=0;
 const order=dir===1?[3.98,3.99,4]:[.02,.01,0];
 for(const s of order){
  Trams.update(.1);
  assert.equal(tram.s,s,'nearest stop in travel direction');
  assert(tram.dwell>0);
  assert.equal(tram.at.s,s);
  assert(Math.abs(tram.travelDistance-Math.abs(start-s))<1e-8);
  while(tram.dwell>0)Trams.update(.1);
 }
 assert.deepEqual(events,order.map(s=>[dir,s]));
 const before=tram.travelDistance;
 tram.clearanceBlocked=true;
 for(let i=0;i<3;i++){
  Trams.update(0);
  assert.equal(tram.dir,dir,'feed refresh reversed stationary tram');
  assert.equal(tram.clearanceBlocked,true,'feed refresh released the brake');
  assert.equal(tram.travelDistance,before);
 }
 Trams.update(.1);
 assert.equal(tram.dir,-dir);
 assert.equal(events.filter(e=>e[1]===order[2]).length,1,'terminal event repeated');
}
`)(assert);
console.log('Forward and reverse tram stop order, dwell and endpoint events passed');

// Exercise both cabs on the bundled terminal geometries with the real
// simulation and startup forecast. Leave clipped runs and platforms intact.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tr=fleet[0];
for(const actor of fleet)assert(actor.s>=actor.path.startS&&actor.s<=actor.path.endS);
fleet.splice(1);
let checked=0;
for(const route of Trams.routes)for(const path of route.paths){
 for(const st of path.stops)assert(st.s>=path.startS&&st.s<=path.endS);
 for(const dir of [-1,1]){
  const end=dir>0?path.len:0,s=dir>0?path.endS:path.startS;
  const [x,y]=path.pts.at(dir>0?-1:0);
  if([x,y].some(v=>v<1e-6||v>GRID-1e-6))assert.equal(s,end);
  if(route.id==='TM56'&&x>80&&x<82&&y===32)assert.notEqual(s,end);
  if(s===end)continue;
  const a=Trams.__pointAt(path,s,dir),b=Trams.__pointAt(path,s,-dir);
  assert(Math.hypot(a.x-b.x,a.y-b.y,a.dx-b.dx,a.dy-b.dy)<1e-8);
  assert(dir*((x-a.x)*a.dx+(y-a.y)*a.dy)>=VehicleGeometry.size('tram').l-1e-6);
  Object.assign(tr,{route,path,s:s-dir*.01,dir,travelDistance:0,dwell:0,at:null,speed:.4});
  const sweep=Trams.departureSweep(Trams.list()[0],1);
  assert.equal(sweep.length,1);
  assert(Math.hypot(sweep[0].x-a.x,sweep[0].y-a.y)<1e-8);
  assert(dir*(Math.cos(sweep[0].ang)*a.dx+Math.sin(sweep[0].ang)*a.dy)>.999999,
    'forecast must use the active cab heading');
  Trams.update(.05);
  assert.equal(tr.dir,-dir);
  assert.equal(tr.s,s);
  assert(Math.abs(tr.travelDistance-.01)<1e-8);
  Trams.update(.05);
  assert(Math.abs(tr.s-s+dir*.02)<1e-8);
  checked++;
 }
}
assert(checked>0);
console.log('Interior tram turnbacks checked',checked);
`)(assert);

// Both Pirotska shapes start A-B-A. The scheduled cab change is at
// B. Preserve the source shape without driving B-A-B after arrival.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),events=[];
Trams.onStop((actor,stop)=>events.push(stop.n));
for(const id of ['TM51','TM28']){
 const route=Trams.routes.find(r=>r.id===id);
 const path=route.paths.find(p=>p.pts[0][0]===8.75);
 const tip=path.cum[1],tr=fleet[0];
 fleet.splice(1);
 events.length=0;
 Object.assign(tr,{route,path,s:tip+.1,dir:-1,speed:.4,dwell:0,at:null,travelDistance:0});
 let changes=0,previous=Trams.list()[0];
 for(let i=0;i<320;i++){
  const dir=tr.dir;
  Trams.update(.05);
  const p=Trams.list()[0];
  assert(tr.s>=tip-1e-8,'tram retraced terminal spur '+id);
  if(dir!==tr.dir){changes++;assert(Math.abs(tr.s-tip)<1e-8);}
  assert(Math.hypot(p.x-previous.x,p.y-previous.y)<.025);
  previous=p;
 }
 assert.equal(changes,1);
 assert(tr.s>tip+.5);
 assert.equal(events.filter(n=>n==='УЛ. ПИРОТСКА').length,1);
}
`)(assert);

// A crossing reservation may span departure from the current stop and
// later platforms. Forecast both directions without firing stop events.
new Function('assert',prefix+code+`
const tr=Trams.__fleet()[0],path={pts:[[40,40],[44,40]],cum:[0,4],len:4,
 stops:[1,2,3].map(s=>({s,x:40+s,y:40,n:String(s)}))};
let events=0;
Trams.onStop(()=>events++);
for(const dir of [1,-1]){
 const start=dir===1?1:3;
 Object.assign(tr,{dir,path,s:start,at:path.stops[start-1],speed:.5,dwell:1,parked:false});
 const snapshot=Trams.list().find(t=>t.id===tr.id);
 const forecast=seconds=>Trams.departureSweep(snapshot,seconds,true);
 assert.deepEqual(Trams.departureSweep(snapshot,25),[]);
 assert.deepEqual(forecast(1),[]);
 assert.deepEqual(Trams.departureSweep({...snapshot,source:'live'},25,true),[]);
 for(const [seconds,distance] of [[2,.5],[3,1],[11,1],[13,1.5],[15,2],[24,2.5],[60,3]]){
  const end=forecast(seconds).at(-1);
  assert(Math.abs(end.x-40-start-distance*dir)<1e-6);
 }
 assert.equal(tr.s,start);assert.equal(tr.dwell,1);assert.equal(events,0);
}
`)(assert);

// A hold is distinct from station dwell. Report its active constraint
// until a positive simulation step actually releases it.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tram=fleet[0];
fleet.splice(1);
const path={pts:[[40,40],[44,40]],cum:[0,4],len:4,stops:[]};
Object.assign(tram,{path,s:1,dir:1,dwell:0,at:null,speed:.5,parked:false});
const snapshot=()=>Trams.list().find(t=>t.id===tram.id);
for(const [method,reason,limit] of [
 ['pedestrianClaimBlocksTram','pedestrian',true],
 ['tramCrossingRoom','road-crossing',0],
 ['liveRoadClearance','live-traffic',0]
]){
 const saved=Drivers[method],start=tram.s;
 Drivers[method]=()=>limit;
 Trams.update(.05);
 assert.equal(tram.s,start);
 assert.equal(snapshot().clearanceReason,reason);
 assert(snapshot().clearanceBlocked);
 Drivers[method]=saved;
 Trams.update(0);
 assert.equal(snapshot().clearanceReason,reason);
 Trams.update(.05);
 assert(tram.s>start);
 assert.equal(snapshot().clearanceReason,null);
}
tram.dwell=2;
Trams.update(.05);
assert(snapshot().stopped&&!snapshot().clearanceBlocked);
assert.equal(snapshot().clearanceReason,null);
`)(assert);
