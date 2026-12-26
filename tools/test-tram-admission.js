#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const fixture=`
const assert=(ok,msg)=>{if(!ok)throw new Error(msg)};
const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Drivers.build();Trams.fit(0,GRID);Trams.update(0);R.networkTrams=Trams.list();
const actualTrams=R.networkTrams;
Drivers.seed(96,R);
const seeded=Drivers.fleet.map(c=>({actor:c,pose:Drivers.place(c)}));
const conflicts=seeded.filter(c=>actualTrams.some(t=>Drivers.__vehicleFootprintsOverlap(c.actor.kind,c.pose,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy||0,t.dx||0)})));
assert(seeded.length===96,'real-fleet seed lost cars');assert(conflicts.length===0,'initial seed intersects a tram footprint: '+conflicts.length);
const first=seeded.map(q=>[q.actor.id,q.pose.x,q.pose.y,q.pose.ang,!!q.pose.underground]);Drivers.seed(96,R);
const second=Drivers.fleet.map(c=>{const p=Drivers.place(c);return [c.id,p.x,p.y,p.ang,!!p.underground];});
assert(JSON.stringify(first)===JSON.stringify(second),'same tram snapshot did not produce deterministic seeded poses');

// A deterministic candidate blocked by a tram must be rejected for both
// initial placement and delayed admission; existing cars are never moved.
const empty={networkTrams:[],nearPeds:()=>[]};Drivers.seed(0,empty);
const initialPreview=Drivers.__spawn(0,false,empty),initialPose=Drivers.place(initialPreview);
assert(initialPreview,'no initial candidate for fixture');
const blocker={x:initialPose.x,y:initialPose.y,dx:Math.cos(initialPose.ang),dy:Math.sin(initialPose.ang)};
const blocked={networkTrams:[blocker],nearPeds:()=>[]};Drivers.seed(0,blocked);
const initialSafe=Drivers.__spawn(0,false,blocked);assert(initialSafe,'blocked initial candidate did not find another clear edge');
assert(!Drivers.__vehicleFootprintsOverlap(initialSafe.kind,Drivers.place(initialSafe),'tram',{x:blocker.x,y:blocker.y,ang:Math.atan2(blocker.dy,blocker.dx)}),'seed candidate still overlaps blocking tram');
assert(Math.hypot(Drivers.place(initialSafe).x-initialPose.x,Drivers.place(initialSafe).y-initialPose.y)>.001,'seed kept the blocked initial pose');

Drivers.seed(0,empty);const entryPreview=Drivers.__spawn(0,true,empty),entryPose=Drivers.place(entryPreview);
assert(entryPreview,'no entry candidate for fixture');
const entryBlocker={x:entryPose.x,y:entryPose.y,dx:Math.cos(entryPose.ang),dy:Math.sin(entryPose.ang)};
const entryBlocked={networkTrams:[entryBlocker],nearPeds:()=>[]};Drivers.seed(0,entryBlocked);
const entrySafe=Drivers.__spawn(0,true,entryBlocked);assert(entrySafe,'blocked admission did not find another clear edge');
assert(!Drivers.__vehicleFootprintsOverlap(entrySafe.kind,Drivers.place(entrySafe),'tram',{x:entryBlocker.x,y:entryBlocker.y,ang:Math.atan2(entryBlocker.dy,entryBlocker.dx)}),'admission still overlaps blocking tram');
assert(Math.hypot(Drivers.place(entrySafe).x-entryPose.x,Drivers.place(entrySafe).y-entryPose.y)>.001,'admission kept the blocked entry pose');

// A simulated tram is just beyond the entry footprint, travelling
// towards the vehicle. Only a sweep that reaches the entry blocks it.
const {dx,dy}=entryPreview.e,ang=Math.atan2(-dy,-dx);
const reach=VehicleGeometry.size(entryPreview.kind).l+VehicleGeometry.size('tram').l;
const sweep=Trams.departureSweep;
for(const gap of [.15,.85]){
 const incoming={source:'sim',speed:.4,x:entryPose.x+dx*(reach+gap),y:entryPose.y+dy*(reach+gap),dx:-dx,dy:-dy};
 const arrival={...empty,networkTrams:[incoming]};
 for(const reaches of [false,true]){
  Trams.departureSweep=(tr,seconds)=>reaches?Array.from({length:Math.ceil(seconds/.1)},(_,i)=>{
   const d=Math.min(seconds,(i+1)*.1)*tr.speed;
   return {x:tr.x+tr.dx*d,y:tr.y+tr.dy*d,ang};
  }):[];
  Drivers.seed(0,arrival);
  const car=Drivers.__spawn(0,true,arrival),p=Drivers.place(car);
  const reused=Math.hypot(p.x-entryPose.x,p.y-entryPose.y)<1e-8;
  assert(reused!==reaches,'entry admission ignored the opposing tram path');
 }
}
Trams.departureSweep=sweep;

// Nonfinite tram poses must not leak NaN into the SAT test. Unknown headings
// at a finite position use conservative circumradius clearance.
Drivers.seed(0,empty);const reference=Drivers.__spawn(0,false,empty),refPose=Drivers.place(reference);
const malformed={networkTrams:[{x:NaN,y:refPose.y,dx:1,dy:0}],nearPeds:()=>[]};Drivers.seed(0,malformed);
const unchanged=Drivers.__spawn(0,false,malformed);assert(unchanged,'invalid tram position poisoned candidate search');
assert(Math.hypot(Drivers.place(unchanged).x-refPose.x,Drivers.place(unchanged).y-refPose.y)<1e-8,'invalid tram position rejected a clear deterministic pose');
const unknown={networkTrams:[{x:refPose.x,y:refPose.y,dx:NaN,dy:Infinity}],nearPeds:()=>[]};Drivers.seed(0,unknown);
const conservative=Drivers.__spawn(0,false,unknown);assert(conservative,'unknown tram heading prevented all safe candidates');
const carSize=VehicleGeometry.size(conservative.kind),tramSize=VehicleGeometry.size('tram');
assert(Math.hypot(Drivers.place(conservative).x-refPose.x,Drivers.place(conservative).y-refPose.y)>Math.hypot(carSize.l,carSize.w)+Math.hypot(tramSize.l,tramSize.w),'unknown heading did not use conservative tram radius');

// A tram arriving after an actor is already present stops it in place; no
// candidate-placement fix may relocate an existing actor.
Drivers.seed(1,empty);const actor=Drivers.fleet[0],before=Drivers.place(actor);
R.networkTrams=[{x:before.x,y:before.y,dx:Math.cos(before.ang),dy:Math.sin(before.ang)}];Drivers.update(.05,R);
const after=Drivers.place(actor),existingActorMove=Math.hypot(after.x-before.x,after.y-before.y);
assert(existingActorMove<.08,'new tram occupancy teleported an existing actor');
return {actualTrams:actualTrams.length,seeded:seeded.length,seededConflicts:conflicts.length,deterministic:true,initialCandidateShift:+Math.hypot(Drivers.place(initialSafe).x-initialPose.x,Drivers.place(initialSafe).y-initialPose.y).toFixed(4),admissionCandidateShift:+Math.hypot(Drivers.place(entrySafe).x-entryPose.x,Drivers.place(entrySafe).y-entryPose.y).toFixed(4),existingActorMove:+existingActorMove.toFixed(4)};`;
console.log('Tram-aware car admission checks passed:',JSON.stringify(new Function(prefix+code+fixture)()));

// The first simulation tick must respect the coordinator's current snapshot,
// even when the global feed has not yet published that tram.
new Function('assert',prefix+code+`
Drivers.build();
const snapshot={networkTrams:Trams.list()};
const first=Drivers.__spawn(0,false,snapshot);
const p=Drivers.place(first);
snapshot.networkTrams.push({x:p.x,y:p.y,ang:p.ang});
Drivers.update(.001,snapshot);
assert.equal(Drivers.fleet.length,96);
for(const c of Drivers.fleet){
  assert(!Drivers.__vehicleFootprintsOverlap(c.kind,Drivers.place(c),'tram',p),
    c.id+' ignored the initial tram snapshot');
}
`)(require('node:assert/strict'));
