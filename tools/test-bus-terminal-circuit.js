'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const r=Drivers.__busRoutes().find(r=>r.id==='94:shape:pz6nti');
assert(r.throughReturn);
const back=r.returnPath,b=Drivers.buses.find(b=>b.r===r);
const events=Drivers.__busJunctionEvents(r);
assert.equal(events.at(-1).s,r.len);
assert.equal(Drivers.__busJunctionEvents(back).filter(e=>e.sig).length,4);
let prev;
for(let i=-300;i<5800;i++){
 const p=Drivers.placeBus({...b,r:i<0?r:back,s:i<0?r.len+i*.001:i*.001});
 assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang));
 if(prev){
   assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.002);
   assert(Math.cos(p.ang-prev.ang)>.9999);
 }
 prev=p;
}
Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.fleet.length=0;
b.s=r.len-1;
const id=b.id;
for(let i=0;i<1200&&b.r===r;i++)Drivers.__tickOfflineBus(.05,null);
assert.equal(b.r,back);
assert.equal(b.id,id);
assert(!b.retired&&!b.layover&&!b.terminalHold);
const signals=Drivers.__busJunctionEvents(back).filter(e=>e.sig);
const passed=new Set(),R={g:{vt:0},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<1600&&b.s<signals.at(-1).s+.6;i++){
 const before=b.s;
 R.g.vt=i*.05;
 Drivers.__tickOfflineBus(.05,R);
 assert.equal(b.id,id);
 assert.equal(b.r,back);
 assert(b.s>=before&&b.s-before<=b.v*.05+1e-6);
 for(const e of signals){
  const line=e.s-VehicleGeometry.size(b.kind).l-.045;
  if(before<=line+1e-6&&b.s>line+1e-6){
   assert(!Drivers.phase(e.sig,e.dx,e.dy,R.g.vt).red,'red entry on the return circuit');
   assert(Drivers.__junctionHeld(b,e.node),'missing junction claim');
   passed.add(e);
  }
 }
}
assert.equal(passed.size,4);
assert(b.s>signals.at(-1).s+.5,'coach did not leave the circuit');
`)(assert);
console.log('Line 94 continuous terminal circuit passed');
