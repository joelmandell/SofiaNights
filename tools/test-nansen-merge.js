'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
// Calendar seed 42. Southbound police car 13 and semi 112 stopped
// beside one another at 200.3 s, still queued at 360 s. Their two
// carriageways overlap before the graph reaches the merge node.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=Drivers.fleet.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const common=find(856362908),exit=find(422219428);
const A=[find(1301038794),find(672179230),common,exit];
const B=[find(430542136),find(882277039),find(438982623),common,exit];
const make=(id,route,d,kind,lane,v)=>{
 // Measure upstream distances from the common exit.
 let i=route.length-2;
 while(i&&d>0){i--;d-=route[i].len}
 const e=route[i],s=-d,prev=i?route[i-1]:null,next=route[i+1];
 return {id:'car:'+id,kind,e,s,next,prev,lane,off:g.laneOffset(e,lane,kind).off,
   prevOff:prev?g.laneOffset(prev,lane,kind).off:undefined,v,speed:v,chosen:true,
   seed:42,choice:0,stuck:0,distance:0,junctions:new Set(),routeEdges:route.slice(i+1),goal:route.at(-1).b};
};

let cases=0,steps=0,wait=0;
function run(left,right,lane,offset,reverse=false,tail=false){
 const va=.5294096385827288,vb=.5786994413752109;
 // Start two seconds before the observed approach positions or
 // stage both noses half a step before the common yield line.
 const reach=Math.max(A[1].len,B[2].len)+VehicleGeometry.size('semi').l+.065;
 const da=offset===null?reach+VehicleGeometry.size(left).l+va*.025:
   A[1].len-.03155392071023938+va*2+Math.max(0,offset);
 const db=offset===null?reach+VehicleGeometry.size(right).l+vb*.025:
   B[2].len+.03698900948451661+vb*2+Math.max(0,-offset);
 const a=make(13,A,da,left,lane,va),b=make(112,B,db,right,0,vb);
 const active=[a,b];
 // The observed follower was a semi. Repeat with a shorter van.
 if(tail)active.push(make(23,A,da+1,tail,lane,tail==='semi' ? .5564029080979526 : .58));
 Drivers.fleet.splice(0,Infinity,...(reverse?active.slice().reverse():active));
 Drivers.__indexVehicles();
 const R={g:{vt:198.25},nearPeds:()=>[],networkTrams:[]};
 const done=new Set(),label=[left,right,lane,offset,reverse,tail].join('/');
 for(let i=0;i<400&&done.size<active.length;i++){
  Drivers.update(.05,R);R.g.vt+=.05;steps++;
  for(const c of active){
   assert(!c.retiring&&Drivers.fleet.includes(c),label+' removed a vehicle');
   const p=Drivers.place(c);
   assert(VehicleGeometry.roadClear(c.kind,p.x,p.y,p.ang),label+' left the road');
   for(const q of active)if(q!==c)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,p,q.kind,Drivers.place(q),0),label+' overlap');
   wait=Math.max(wait,c.stuck);
   if(c.e===common&&c.s>.65)done.add(c);
  }
 }
 assert.equal(done.size,active.length,label+' held at merge');
 for(const c of active)Drivers.__releaseJunction(c);
 cases++;
 return [...done].map(c=>c.id);
}
for(const tail of [false,'van','semi'])for(const offset of [0,null]){
 const order=run('police','semi',0,offset,false,tail);
 assert.deepEqual(run('police','semi',0,offset,true,tail),order);
 if(offset===null)assert.equal(order[0],'car:112','stable tie-break');
}
for(const kind of ['hatch','sedan','police','taxi','van','semi']){
 for(const lane of [0,1])for(const offset of [-.18,.18]){
  run(kind,'semi',lane,offset);
  run('semi',kind,lane,offset);
 }
}
console.log('Nansen converging lanes',{cases,steps,wait});
`)(require('node:assert/strict'));
