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
 const light=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===58.52&&q.node.y===78.25);
 assert(light?.sig,'missing UASG signal');
 const line=light.s-VehicleGeometry.size(b.kind).l-light.setback;
 let checks=0,stopped=0,held=0;
 // The restored UASG signal shares a 16 s cycle with the old
 // deadline. Test the same three independent starts for every dwell.
 // Each speed/offset must clear within the original 320 steps in at
 // least one phase. A missed green can add only actual signal waits,
 // capped at one extra cycle. Keep checking both bodies every step.
 for(const speed of speeds)for(let n=-100;n<61;n++){
  let withinCycle=false;
  for(const phase of [0,2,10]){
   Drivers.__releaseJunction(b);
   const start=platform.s+dir*Math.max(n,0)*.05;
   Object.assign(b,{v:speed,stopProfileSpeed:speed,s:41.5,wait:0,bay:0,dir:1,stop:1,layover:0,retired:false});
   Object.assign(tram,{dir,dwell:0,parked:false,speed:rate,s:start});

   let red=0,crossed=false;
   for(let i=0;i<320+Math.min(red,320);i++){
    tram.s=start+dir*Math.max(0,i+Math.min(n,0))*.05*rate;tram.dwell=Math.max(0,-n-i)*.05;
    const t=Trams.list()[0];
    const before=b.s,vt=phase+i*.05;
    Drivers.__tickOfflineBus(.05,{g:{vt},nearPeds:()=>[],networkTrams:[t]});
    if(b.waitReason==='signal'){
     assert(Math.abs(b.s-line)<1e-6,'waiting in the bend');
     red++;stopped++;
    }
    if(b.waitReason==='tram')held++;
    if(before<=line+1e-6&&b.s>line+1e-6){
     assert(!Drivers.phase(light.sig,light.dx,light.dy,vt).red,'red light entry');
     crossed=true;
    }
    if(i===319&&b.s>44&&crossed&&!b.retired)withinCycle=true;
    assert(!Drivers.__vehicleFootprintsOverlap('bus',Drivers.placeBus(b),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.01),
     id+' contact at speed '+speed+', offset '+n+', step '+i);
   }
   assert(crossed&&b.s>44&&!b.retired,route+' failed to clear the crossing '+[phase,speed,n,b.s,b.waitReason,red]);
   checks++;
  }
  assert(withinCycle,route+' failed original deadline at '+[speed,n]);
 }
 assert.equal(checks,3*161*speeds.length);
 assert(stopped&&held);
 console.log(route,checks,stopped,held);
}
`)(assert);
