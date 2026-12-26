'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({busQueueRoom,')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),edge=(id,i)=>g.edges.find(e=>e.id==='osm:'+id+':segment:'+i+':forward');
const arcs=[edge(679010800,0),edge(679010800,1),edge(1151004370,0),edge(676214283,0)];
const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:5rnulw');
for(const kind of ['van','semi','hatch','taxi','police','sedan'])for(const dt of [.05,.025,.01]){
 const car={id:'ring',kind,lane:0},bus={r,kind:'trolleybus',dir:1,s:104.991632-.558,bay:0};
 let waited=false;
 for(let i=0;i*dt<4;i++){
  const t=i*dt;
  let s=arcs[0].len+.570794+(t-1)*.697126,j=0;
  while(j<arcs.length&&s>=arcs[j].len)s-=arcs[j++].len;
  if(j===arcs.length){Drivers.__indexVehicles();bus.s+=dt*.558;continue;}
  const e=arcs[j],prev=arcs[j-1];
  Object.assign(car,{e,s,prev,next:arcs[j+1],off:g.laneOffset(e,0,kind).off,
    prevOff:prev?g.laneOffset(prev,0,kind).off:0});
  const p=Drivers.place(car),q=Drivers.placeBus(bus);
  Drivers.__moveIndexedVehicle(car,kind,p);
  const room=g.busQueueRoom(bus,q,q.ux,q.uy,dt*.558,null,true);
  if(room<dt*.558&&bus.queueBlockerId===car.id)waited=true;
  bus.s+=room;
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,bus.kind,Drivers.placeBus(bus),.005),
   kind+' contact at '+t+' step '+dt);
 }
 assert(waited&&bus.s>105.5,kind+' did not yield and resume');
 Drivers.__indexVehicles();
}
`)(assert);
