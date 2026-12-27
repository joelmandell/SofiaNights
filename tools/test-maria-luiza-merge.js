'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
// Calendar seed 1. Hatchback 25 turning south off Kiril i Metodiy
// and semi 112 approaching along Maria Luiza held 209.4–360 s.
// Start upstream of both nodes so the controller reserves the turn.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const east=find(329206813),northbound=find(362916614),median=find(504603248);
const north=find(311177024),south=find(1189405695),west=find(1189405696);
const make=(id,e,path,d,kind,lane,v)=>{
 for(const [i,out] of path.entries())assert(g.legalTurn(i?path[i-1]:e,out,kind),'illegal test route');
 return {id:'car:'+id,kind,e,s:e.len-d,next:path[0],prev:null,lane,off:g.laneOffset(e,lane,kind).off,
   v,speed:v,chosen:true,seed:1,choice:0,stuck:0,distance:0,junctions:new Set(),routeEdges:path,goal:path.at(-1).b};
};
let cases=0,steps=0,wait=0;
function run(left,right,la,lb,offset=0,reverse=false,start=east,exitA=south,exitB=south){
 const va=.6148374954378233,vb=.6209958477271721;
 const a=make(25,start,[median,exitA],va*3+.09-median.len,left,la,va);
 const b=make(112,north,[exitB],vb*3+.15+offset,right,lb,vb);
 const active=[a,b];
 Drivers.fleet.splice(0,Infinity,...(reverse?[b,a]:active));
 Drivers.__indexVehicles();
 const R={g:{vt:206.4},nearPeds:()=>[],networkTrams:[]};
 const done=new Set(),label=[left,right,la,lb,offset,reverse,start.id,exitA.id,exitB.id].join('/');
 for(let i=0;i<320&&done.size<2;i++){
  Drivers.update(.05,R);R.g.vt+=.05;steps++;
  const p=Drivers.place(a),q=Drivers.place(b);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,p,b.kind,q,0),label+' overlap');
  for(const c of active){
   assert(!c.retiring&&Drivers.fleet.includes(c),label+' removed a vehicle');
   const pos=Drivers.place(c);
   assert(VehicleGeometry.roadClear(c.kind,pos.x,pos.y,pos.ang),label+' left the road');
   wait=Math.max(wait,c.stuck);
   if(c.e===(c===a?exitA:exitB)&&c.s>.65)done.add(c);
  }
 }
 assert.equal(done.size,2,label+' held at merge');
 for(const c of active)Drivers.__releaseJunction(c);
 cases++;
 return [...done].map(c=>c.id);
}
const order=run('hatch','semi',0,0);
assert.deepEqual(run('hatch','semi',0,0,0,true),order);
for(const la of [0,1])for(const lb of [0,1])for(const dt of [-.6,0,.4]){
 for(const k of ['hatch','van','police','taxi','sedan'])run(k,'semi',la,lb,dt);
 run('van','van',la,lb,dt,false,east,south,west);
 run('van','van',la,lb,dt,false,east,west,south);
 run('van','van',la,lb,dt,false,northbound,south,south);
}
console.log('Kiril i Metodiy at Maria Luiza',{cases,steps,wait});
`)(require('node:assert/strict'));
