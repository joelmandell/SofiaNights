'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__curveRoom:railCurveRoom,__busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),link=g.edges.find(e=>e.sourceWayId==='292558505');
const e=link.a.incoming[0],lane=g.laneOffset(e,0,'semi');
const c={e,next:link,kind:'semi',v:.73,lane:0,off:lane.off,s:e.len-.55};
const tram={id:'test',source:'sim',speed:.42,x:6.14887,y:25.06072,dx:.981,dy:-.192};
const gap=Drivers.__curveRoom(c,{networkTrams:[tram]},1);
assert(gap>0&&gap<.1,'entering occupied bend');
assert.equal(Drivers.__curveRoom(c,{networkTrams:[]},1),1);
const staged=Drivers.place({...c,s:c.s+gap});
for(const p of [{x:7.11878,y:23.42879,ang:1.78803},{x:7.15713,y:24.36357,ang:-1.01344}])
 assert(!Drivers.__vehicleFootprintsOverlap('semi',staged,'tram',p,.015),'tram strikes waiting trailer');
`)(assert);

// A southbound TM28 must queue behind the trailer approaching the bend.
// The opposite track follows a different curve and retains priority.
new Function('assert',prefix+code.replace('__busRoutes:', '__curveRoom:railCurveRoom,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='671908752');
const c={id:'truck',e,next:e.b.out[0],kind:'semi',v:.64,lane:0,off:g.laneOffset(e,0,'semi').off,s:e.len-.485};
Drivers.fleet.splice(0,Drivers.fleet.length,c);Drivers.buses.length=0;Drivers.__indexVehicles();
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM28:0:0');
const pose=s=>{
 const p=Trams.__pointAt(tram.path,s,-1);
 return {x:p.x,y:p.y,ang:Math.atan2(-p.dy,-p.dx)};
};
let nearest=Infinity,at;
for(let s=0;s<tram.path.cum.at(-1);s+=.01){
 const p=pose(s),d=Math.hypot(p.x-6.8491,p.y-23.7642);
 if(d<nearest){nearest=d;at=s;}
}
assert(nearest<.01);
const truck=Drivers.place(c);
assert(VehicleGeometry.vehicleFootprintsOverlap('semi',truck,'tram',pose(at),0));
let held;
for(let s=at+1.6;s>at;s-=.01){
 if(!Drivers.tramCrossingRoom(pose(s),.01,d=>pose(s-d),tram)){held=s;break;}
}
assert(held>at);
assert.equal(tram.yieldingTo,c.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',truck,'tram',pose(held),.06));
Object.assign(tram,{s:held,dir:-1,dwell:0});
const follower=Trams.list().find(q=>q.id===tram.id);
assert(Drivers.__curveRoom(c,{networkTrams:[{...follower,yieldingTo:"another"}]},1)<.001);
assert.equal(Drivers.__curveRoom(c,{networkTrams:[follower]},1),1);
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(held),.01,d=>pose(held-d),tram),.01);
`)(assert);
