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
