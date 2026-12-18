'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),scene={g:{vt:110},nearPeds:()=>[],networkTrams:[]};
function setup(id,to,lane){
 const e=g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
 const next=e.b.out.find(q=>q.sourceWayId===String(to));
 const c={id:'car:10',kind:'sedan',e,next,chosen:true,routeEdges:[next],lane,
   off:g.laneOffset(e,lane,'sedan').off,s:2,v:.6,speed:.6,distance:0,seed:10,junctions:new Set()};
 Drivers.fleet.splice(0,Infinity,c);
 Drivers.__indexVehicles();
 return c;
}
function tick(){scene.g.vt+=.05;Drivers.update(.05,scene);}
for(const [id,to,lane] of [[20277457,292558504,0],[20310063,20310203,1]]){
 const c=setup(id,to,lane),n=c.next;
 let last=Drivers.place(c);
 tick();
 assert(c.change,'no change on '+id);
 assert.equal(c.turn,lane?-1:1);
 assert.equal(c.lane,lane);
 const end=c.change.end;
 for(let i=0;i<80&&c.change;i++){
  const p=Drivers.place(c);
  assert(Math.hypot(p.x-last.x,p.y-last.y)<.04);
  assert(Math.abs(p.ang-last.ang)<.03);
  assert.equal(c.next,n);
  assert.equal(c.lane,lane);
  last=p;tick();
 }
 assert(c.s>=end&&!c.change);
 assert.equal(c.lane,1-lane);
 assert.equal(c.off,g.laneOffset(c.e,c.lane,c.kind).off);
 assert(Math.hypot(Drivers.place(c).x-last.x,Drivers.place(c).y-last.y)<.04);
}
assert.equal(Drivers.diagnostics().throughput.laneChanges,2);
for(const hazard of ['pedestrian','tram','late','correct lane','roundabout']){
 const c=setup(20277457,292558504,hazard==='correct lane'?1:0);
 const round=c.e.round;
 if(hazard==='late')c.s=c.e.len-2;
 if(hazard==='roundabout')c.e.round=true;
 if(hazard==='pedestrian')scene.nearPeds=()=>[{state:'walk'}];
 if(hazard==='tram')scene.networkTrams=[{...Drivers.place(c),dx:c.e.dx,dy:c.e.dy}];
 tick();
 assert(!c.change,hazard);
 c.e.round=round;scene.nearPeds=()=>[];scene.networkTrams=[];
}
// A bus crossing uses this fork, even when no bus is currently visible.
const shared=setup(53562669,247710305,0);
tick();
assert(!shared.change);
for(const ds of [-1,1.3]){
 const c=setup(20277457,292558504,0);
 const q={...c,id:'car:11',s:c.s+ds,lane:1,off:g.laneOffset(c.e,1,c.kind).off,
   speed:.72,v:.72,junctions:new Set()};
 Drivers.fleet.push(q);Drivers.__indexVehicles();tick();
 assert(!c.change,'unsafe merge '+ds);
}
`)(require('node:assert/strict'));
