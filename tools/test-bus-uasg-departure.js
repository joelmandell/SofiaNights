'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const b=Drivers.buses.find(b=>b.r.id==='72:shape:10mx8qj');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM40:0:0');
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
// Vary the remaining dwell from five seconds down to zero, then
// move the starting cab up to three tiles beyond the platform.
const platform=tram.path.stops.find(st=>st.n==='УАСГ');
assert(platform);
let checks=0;
for(const speed of [.46,.53,.60])for(let n=-100;n<61;n++){
 const start=platform.s+Math.max(n,0)*.05;
 Object.assign(b,{v:speed,stopProfileSpeed:speed,s:41.5,wait:0,bay:0,dir:1,stop:1,layover:0,retired:false});
 Object.assign(tram,{dir:1,dwell:0,parked:false,speed:.378,s:start});

 for(let i=0;i<320;i++){
  tram.s=start+Math.max(0,i+Math.min(n,0))*.05*.378;tram.dwell=Math.max(0,-n-i)*.05;
  const t=Trams.list()[0];
  Drivers.__tickOfflineBus(.05,{nearPeds:()=>[],networkTrams:[t]});
  assert(!Drivers.__vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.01),
   'TM40 contact at speed '+speed+', offset '+n+', step '+i);
 }
 assert(b.s>44,'bus 72 failed to clear the crossing');
 checks++;
}
assert.equal(checks,483);
`)(assert);
