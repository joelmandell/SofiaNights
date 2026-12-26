'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const buses=Drivers.buses.slice(),trams=Trams.__fleet().slice();
for(const [route,id,dir,rate,speeds] of [
 ['72:shape:10mx8qj','tram:sim:TM40:0:0',1,.378,[.46,.53,.60]],
 ['76:shape:g3iy6e','tram:sim:TM34:1:0',-1,.426,[.46,.53,.58,.60]]
]){
 const b=buses.find(b=>b.r.id===route);
 const tram=trams.find(q=>q.id===id);
 Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
 Trams.__fleet().splice(0,Trams.__fleet().length,tram);
 // Vary the remaining dwell from five seconds down to zero, then
 // move the starting cab up to three tiles beyond the platform.
 const platform=tram.path.stops.find(st=>st.n==='УАСГ');
 assert(platform);
 let checks=0;
 for(const speed of speeds)for(let n=-100;n<61;n++){
  const start=platform.s+dir*Math.max(n,0)*.05;
  Object.assign(b,{v:speed,stopProfileSpeed:speed,s:41.5,wait:0,bay:0,dir:1,stop:1,layover:0,retired:false});
  Object.assign(tram,{dir,dwell:0,parked:false,speed:rate,s:start});

  for(let i=0;i<320;i++){
   tram.s=start+dir*Math.max(0,i+Math.min(n,0))*.05*rate;tram.dwell=Math.max(0,-n-i)*.05;
   const t=Trams.list()[0];
   Drivers.__tickOfflineBus(.05,{nearPeds:()=>[],networkTrams:[t]});
   assert(!Drivers.__vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.01),
    id+' contact at speed '+speed+', offset '+n+', step '+i);
  }
  assert(b.s>44,route+' failed to clear the crossing');
  checks++;
 }
 assert.equal(checks,161*speeds.length);
}
`)(assert);
