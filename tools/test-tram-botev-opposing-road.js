'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
  Drivers.build();
  const graph=Drivers.__roundTest();
  const edge=graph.edges.find(e=>e.sourceWayId==='672924372'&&e.direction==='forward');
  assert(edge,'shared Botev road edge missing');
  const next=edge.b.out.find(e=>e.sourceWayId==='672925848'&&e.direction==='forward');
  assert(next,'recorded car exit missing');
  const lane=graph.laneOffset(edge,0,'hatch');
  const car={id:'botev-hatch',kind:'hatch',e:edge,next,s:1.6537580347323724,
    off:lane.off,lane:lane.idx,v:.5088212526915594,speed:0,distance:0,stuck:1.1,
    waitReason:'tram',junctions:new Set()};
  Drivers.fleet.splice(0,Drivers.fleet.length,car);
  const roadPose=Drivers.place(car);
  assert(Math.hypot(roadPose.x-8.4656637167,roadPose.y-17.4649102555)<.05,'recorded road pose changed');
  const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM28:0:0');
  assert(tram,'recorded tram missing');
  fleet.splice(0,fleet.length,tram);
  const pose=s=>{
    const p=Trams.__pointAt(tram.path,s,1);
    return {x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)};
  };
  const collision=(s,pad=0)=>VehicleGeometry.vehicleFootprintsOverlap('tram',pose(s),'hatch',roadPose,pad);
  let nearest={s:0,d:Infinity};
  for(let s=0;s<tram.path.len;s+=.005){
    const p=pose(s),d=Math.hypot(p.x-8.7237672661,p.y-17.7618858854);
    if(d<nearest.d)nearest={s,d};
  }
  assert(nearest.d<.015&&collision(nearest.s),'recorded tram collision no longer reproduced');
  const start=nearest.s-.9;
  assert(!collision(start,.075),'initial separation is unsafe');
  Object.assign(tram,{s:start,dir:1,dwell:0,at:null,parked:false,finishing:false,
    speed:.378,travelDistance:0,clearanceBlocked:false});
  let held=false,maxS=start;
  for(let i=0;i<320;i++){
    Trams.update(.05);
    assert(!collision(tram.s),'opposing tram entered stationary hatchback at frame '+i);
    if(tram.clearanceBlocked&&tram.yieldingTo===car.id)held=true;
    maxS=Math.max(maxS,tram.s);
  }
  assert(held&&maxS>start+.15&&maxS<nearest.s,'did not approach and yield before contact');
  assert.equal(car.s,1.6537580347323724,'rail logic moved the road actor');
  Drivers.fleet.length=0;
  let released=false;
  for(let i=0;i<400;i++){
    Trams.update(.05);
    if(tram.s>nearest.s+.25){released=true;break;}
  }
  assert(released,'tram failed to resume after road actor cleared');
  console.log('Opposing Botev road/rail clearance passed',{start,holdS:maxS,collisionS:nearest.s,released});
`)(assert);
