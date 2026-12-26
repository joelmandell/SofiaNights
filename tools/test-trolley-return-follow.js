'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.fleet.length=0;
const [two,five]=['2:shape:c9niww','5:shape:1sbki07'].map(id=>Drivers.buses.find(b=>b.r.id===id));
Drivers.buses.splice(0,Infinity,two,five);
for(const b of [two,five])Object.assign(b,{dir:1,bay:0,v:.5,stop:-1,wait:0,retired:false});
two.s=54.39512106551656;
five.r=five.r.returnPath;
five.s=.1375;
assert(five.r.networkReturn);
Drivers.__indexVehicles();
for(let i=0;i<50;i++){
 Drivers.__tickOfflineBus(.05,null);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(two.kind,Drivers.placeBus(two),five.kind,Drivers.placeBus(five),0),'overlap at '+two.s);
}
assert(two.s>55 && five.s>1,'both trolleybuses must continue');
`)(require('node:assert/strict'));
