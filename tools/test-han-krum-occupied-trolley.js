'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Reproduce a line 2 trolleybus already past its protecting line after
// a downstream hold at Han Krum. A fresh crossing claim must not trap
// both queues. Include ordinary and compatible-turn controls.
const run=new Function('assert','dir','kind','route','back','gap',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='690327060'),next=e.b.out.find(q=>q.sourceWayId===dir);
const [c,f]=Drivers.fleet;Drivers.fleet.splice(2);Drivers.buses.length=0;
const r=Drivers.__busRoutes().find(r=>r.id===route),path=back?r.returnPath:r,event=Drivers.__busJunctionEvents(path).find(q=>q.node===e.b);
const b={r:path,kind:path.kind,id:'synthetic:trolley',s:event.s-gap,dir:1,v:.56,bay:0,distance:0,stop:-1,wait:0,dwell:0,junctions:new Set()};
Drivers.buses.push(b);
const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
const start=e.len-line;
function place(c,kind,s){Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next],s,lane:0,off:g.laneOffset(e,0,kind).off,v:.60,speed:0,stuck:5,distance:0,junctions:new Set()});}
place(c,kind,start);place(f,'hatch',start-.65);
Drivers.__indexVehicles();
assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),b.kind,Drivers.placeBus(b),0),'invalid initial fixture');
const R={g:{vt:227.35},nearPeds:()=>[],networkTrams:[]};
let physical=0,trace=[];
for(let i=0;i<200;i++){
 Drivers.update(.05,R);R.g.vt+=.05;
 for(const x of [c,f])if(Drivers.fleet.includes(x)&&VehicleGeometry.vehicleFootprintsOverlap(x.kind,Drivers.place(x),b.kind,Drivers.placeBus(b),0))physical++;
 if(Drivers.fleet.includes(c)&&Drivers.fleet.includes(f))
  assert.ok(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,Drivers.place(c),f.kind,Drivers.place(f),0),'road queue overlap '+i);
 if(i===0&&gap===.385&&dir==='111639651'){
  assert.ok(!Drivers.__junctionHeld(c,e.b),'conflicting road actor must not acquire claim ahead of trolley already inside line');
  assert.ok(Drivers.__junctionHeld(b,e.b),'trolley must take existing protected crossing');
 }
 if(i%20===0)trace.push({i,c:c.distance,b:b.distance,carWait:c.waitReason,busWait:b.waitReason,claims:[...c.junctions],bClaims:[...b.junctions]});
}
assert.equal(physical,0,'physical contact over the crossing');
assert.ok(c.distance>3&&f.distance>2&&b.distance>2,'reciprocal queue did not clear: '+[c.distance,f.distance,b.distance]);
console.log(dir,kind,route,back,gap,{car:c.distance,follower:f.distance,bus:b.distance});
`);
for(const row of [
 ['111639651','sedan','2:shape:c9niww',false,.385],
 ['111639651','van','2:shape:c9niww',false,.385],
 ['111639651','police','2:shape:c9niww',false,.385],
 ['111639651','sedan','2:shape:1b6pae2',true,.385],
 ['111639651','sedan','2:shape:c9niww',false,.84],
 ['1125888513','sedan','2:shape:c9niww',false,.385]
]) run(assert,...row);
