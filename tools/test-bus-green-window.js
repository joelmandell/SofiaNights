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
console.log({close,passed});
`)(assert);
