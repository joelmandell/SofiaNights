'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const prev=edge(292556575),e=edge(904431776),through=edge(630209975),turn=edge(460832882);
const path=Trams.__fleet().find(t=>t.id==='tram:sim:TM25:0:0').path;
const poses=[];
for(let s=0;s<path.len;s+=.005)for(const d of [1,-1]){
 const p=Trams.__pointAt(path,s,d);
 if(Math.hypot(p.x-e.b.x,p.y-e.b.y)<2)poses.push({...p,ang:Math.atan2(p.dy*d,p.dx*d)});
}
assert(poses.length>100);
const scene={g:{vt:252},nearPeds:()=>[],networkTrams:[]};
assert(Drivers.phase(e.b.signal,e.dx,e.dy,252).red);
const car=Drivers.fleet[0];
Drivers.fleet.splice(1);
// The southbound left turn can wait through several greens while
// a late TM25 reaches the diagonal. Its stop line must stay clear
// even if no tram is visible when the car first reaches the signal.
for(const next of [through,turn])for(const kind of ['hatch','sedan','police','taxi','van','semi']){
 const lane=g.laneOffset(e,0,kind);
 const dim=VehicleGeometry.size(kind);
 Object.assign(car,{kind,e,next,prev,prevOff:g.laneOffset(prev,0,kind).off,
   lane:lane.idx,off:lane.off,s:0,speed:.4,v:.6,parking:null,stuck:0,distance:0,chosen:true,
   routeEdges:[next],junctions:new Set(),queueEdge:null});
 Drivers.__indexVehicles();
 const old=Drivers.place({...car,s:e.len-dim.l-.045});
 assert(poses.some(p=>VehicleGeometry.vehicleFootprintsOverlap(kind,old,'tram',p,0)));
 scene.networkTrams=next===turn?[]:[{source:'sim',x:4.08,y:42.08,dx:.8,dy:-.6,speed:.378}];
 scene.g.vt=252;
 for(let i=0;i<60;i++){Drivers.update(.05,scene);scene.g.vt+=.05;}
 const waiting=Drivers.place(car);
 assert(car.e===e&&car.waitReason==='signal'&&car.s>0,kind+' must stop before TM25');
 for(const p of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,waiting,'tram',p,.01),kind+' inside TM25 turn');
 scene.networkTrams=[];
 for(let i=0;i<200&&car.e===e;i++){Drivers.update(.05,scene);scene.g.vt+=.05;}
 assert.equal(car.e.id,next.id,kind+' failed to leave on green');
 Drivers.__releaseJunction(car);
}
`)(require('node:assert/strict'));
