'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// TM22 on the far carriageway approaches a left turn from Dondukov.
// At the stop line the tram is still outside the immediate car footprint.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.build();
const g=Drivers.__roundTest();
const e=g.edges.find(e=>e.sourceWayId==='951270563');
const next=e.b.out.find(e=>e.sourceWayId==='15362166');
const dx=.9907867419641966,dy=-.13543128127568113;
const at=s=>({x:60.532728518282774+s*dx,y:24.168588078656885+s*dy,ang:Math.atan2(dy,dx)});
const tram={...at(0),source:'sim',speed:.378,dx,dy};
const R={networkTrams:[tram]};
Trams.departureSweep=(t,seconds)=>Array.from({length:41},(_,i)=>at((t.x-tram.x)/dx+t.speed*seconds*i/40));
for(const kind of ['hatch','van','semi']){
 const lane=g.laneOffset(e,0,kind),body=VehicleGeometry.size(kind).l;
 const line=e.len-g.entryStopLine(e,next,body);
 const car={kind,e,next,s:line,lane:0,off:lane.off,v:.5};
 const p=Drivers.place(car);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',tram,.06));
 assert(g.railCurveRoom(car,R,.025)<1e-8,kind+' entered before TM22 cleared');
 assert(Math.abs(g.railCurveRoom({...car,s:line-.012},R,.025)-.012)<1e-8);
 assert.equal(g.railCurveRoom({...car,s:line+.1},R,.025),.025,'froze a committed turn');
 assert.equal(g.railCurveRoom(car,{networkTrams:[]},.025),.025);
 const past={...tram,...at(3)};
 assert.equal(g.railCurveRoom(car,{networkTrams:[past]},.025),.025);
}
`)(assert);
