'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(Boolean));
const vehicles=Drivers.buses.slice();
Drivers.fleet.length=0;
let close=0,passed=0;
for(const r of paths){
 const events=Drivers.__busJunctionEvents(r);
 const original=vehicles.find(b=>b.servicePath===r||b.servicePath.returnPath===r);
 const body=VehicleGeometry.size(r.kind).l;
 for(let i=0;i<events.length-1;i++){
  const e=events[i],next=events[i+1];
  if(next.s-e.s>2*body+.22||!next.sig)continue;
  const b={...original,r,s:e.s-body-.045,wait:0,bay:0,junctions:new Set()};
  close++;
  let start=null;
  for(let j=0;j<320;j++){
   const t=j*.05;
   if(e.sig&&!Drivers.phase(e.sig,e.dx,e.dy,t).green)continue;
   if(Drivers.__closeSignalWindowClear(events,i,b,t)){start=t;break;}
  }
  assert.notEqual(start,null,r.id+' lacks a common green near '+e.s);
  if(!['72:shape:1m2g6f7','200:shape:kdahgn','N3:shape:1lj7qm','N3:shape:xf4imf'].includes(r.id)||!e.sig)continue;
  Drivers.buses.splice(0,Drivers.buses.length,b);
  const stopLine=b.s;
  let red=start;
  for(let j=0;j<320&&!Drivers.phase(e.sig,e.dx,e.dy,red).red;j++)red-=.05;
  assert(Drivers.phase(e.sig,e.dx,e.dy,red).red);
  Drivers.__tickOfflineBus(.05,{g:{vt:red},networkTrams:[],nearPeds:()=>[]});
  assert.equal(b.s,stopLine,r.id+' moved on red');
  assert.equal(b.waitReason,"signal");
  const target=next.s+body;
  for(let j=0;j<640&&b.s<target;j++){
   Drivers.__tickOfflineBus(.05,{g:{vt:start+j*.05},networkTrams:[],nearPeds:()=>[]});
   assert(!b.retired&&b.r===r,'unexpected recovery during crossing');
  }
  assert(b.s>=target,r.id+' stopped before clearing '+next.s);
  Drivers.__releaseJunction(b);
  passed++;
 }
}
assert(close>=46&&passed>=4);
// N2 turns through an uncontrolled approach and two staggered lights.
// At t=0 the far light is red but turns green before the bus reaches it.
const n2=vehicles.find(b=>b.r.id==='N2:shape:kspxwl');
const chain=Drivers.__busJunctionEvents(n2.r);
const entry=chain.findIndex(e=>Math.abs(e.s-27.476495)<1e-5);
assert(entry>=0&&!chain[entry].sig);
const line=e=>e.s-VehicleGeometry.size(n2.kind).l-.045;
const approach=line(chain[entry]),lights=chain.slice(entry+1,entry+3);
const green=(e,t)=>Drivers.phase(e.sig,e.dx,e.dy,t).green;
Drivers.buses.splice(0,Drivers.buses.length,n2);
Object.assign(n2,{s:approach,wait:0,bay:0,stopProfileSpeed:n2.v});
assert(!green(lights[1],0));
assert(Drivers.__closeSignalWindowClear(chain,entry,n2,0));
assert(!Drivers.__closeSignalWindowClear(chain,entry,n2,-1));
assert(!Drivers.__closeSignalWindowClear(chain,entry,n2,4));
assert(!Drivers.__closeSignalWindowClear(chain,entry,{...n2,stopProfileSpeed:0},0));
let crossed=0;
for(let step=0;step<80;step++){
 const t=step*.05,before=n2.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},networkTrams:[],nearPeds:()=>[]});
 assert(n2.s>before,'N2 blocked inside the staggered crossing');
 for(const e of lights)if(before<=line(e)&&n2.s>line(e)){
  assert(green(e,t),'N2 crossed before green');
  assert(Drivers.__junctionHeld(n2,e.node));
  crossed++;
 }
}
assert.equal(crossed,2);
assert(n2.s>lights[1].s+VehicleGeometry.size(n2.kind).l+.22);
console.log({close,passed});
`)(assert);
