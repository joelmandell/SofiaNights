'use strict';
// The northbound police car in calendar seed 42 stopped on the .25 tile
// link. Both TM22 cabs then yielded to it through every following green.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const arm=find(671934347),first=find(1234144805),second=find(22893221),exit=find(670304475),node=second.b;
assert(arm.b===first.a&&first.b===second.a&&second.b===exit.a&&node.signal);
const scene={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
const red=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(node.signal,second.dx,second.dy,i).red);
assert(Number.isFinite(red));
let poses=0,steps=0,cleared=0;
for(const kind of ['hatch','sedan','police','taxi','van','semi'])for(let lane=0;lane<arm.lanes;lane++){
  const dim=VehicleGeometry.size(kind),line=g.entryStopLine(arm,first,dim.l);
  const c={id:'north:'+kind+lane,kind,e:arm,next:first,lane,off:g.laneOffset(arm,lane,kind).off,
    s:arm.len-1.10,v:.63,speed:.63,stuck:0,distance:0,seed:1,junctions:new Set(),
    chosen:true,routeEdges:[first,second,exit],goal:exit.b};
  Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
  scene.g.vt=red;
  for(let i=0;i<60;i++)Drivers.update(.05,scene);
  const p=Drivers.place(c);
  assert(c.e===arm&&Math.abs(c.s+line-arm.len)<1e-6&&c.speed<.001,kind+' did not stage at red');
  assert(!Drivers.__junctionHeld(c,arm.b)&&!Drivers.__junctionHeld(c,node));
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const tram of Trams.__fleet().filter(t=>t.id.startsWith('tram:sim:TM22:')&&t.id.endsWith(':0'))){
    for(let s=0;s<tram.path.len;s+=.02){
      const q=Trams.__pointAt(tram.path,s,tram.dir);
      if(Math.hypot(q.x-p.x,q.y-p.y)>1.5)continue;
      poses++;
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.025),'TM22 at red '+kind+lane);
    }
  }
  const blocker={id:'occupied',junctions:new Set()};
  assert(Drivers.__claimJunction(blocker,node,1));
  for(let i=0;i<330;i++){
    scene.g.vt+=.05;Drivers.update(.05,scene);
    assert.deepEqual(Drivers.place(c),p);
    assert(!Drivers.__junctionHeld(c,arm.b));
  }
  Drivers.__releaseJunction(blocker);
  let paired=false;
  for(let i=0;i<500&&(c.e!==exit||c.s<.8);i++){
    scene.g.vt+=.05;Drivers.update(.05,scene);steps++;
    assert(!c.retiring&&Drivers.fleet.includes(c));
    if(c.e===first||c.e===second){
      assert(Drivers.__junctionHeld(c,node),'lost north exit on tracks');
      if(c.e===first)assert(Drivers.__junctionHeld(c,arm.b));
      paired=true;
    }
  }
  assert(paired&&c.e===exit&&c.s>=.8&&!Drivers.__junctionHeld(c,node),kind+lane+' did not clear both signals');
  Drivers.__releaseJunction(c);cleared++;
}
assert(poses>1000&&cleared===12);
console.log('Dondukov northbound holds and TM22 sweeps',{cleared,poses,steps});
`)(require('node:assert/strict'));
