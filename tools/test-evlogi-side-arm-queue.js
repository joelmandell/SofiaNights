'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===id&&e.direction==='forward');
const a=find('157756032'),b=find('693090946'),out=find('693090945');
const kinds=['hatch','sedan','police','taxi','van','semi'];
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
let trials=0,ticks=0;
function play(k,l,lane,clock,delay,swap){
 const label=[k,l,lane,clock,delay,swap].join('/');
 const car=(id,kind,e,gap,lane,v)=>({id,e,kind,next:out,v,speed:v,lane,s:e.len-gap,off:g.laneOffset(e,lane,kind).off,
   chosen:true,seed:42,distance:0,stuck:0,junctions:new Set(),routeEdges:[out],goal:out.b});
 const q=car('first',k,a,.73+delay,0,.72),p=car('second',l,b,.73,lane,.65);
 const order=swap?[p,q]:[q,p];Drivers.fleet.push(...order);Drivers.__indexVehicles();
 const R={g:{vt:clock},nearPeds:()=>[],networkTrams:[]},done=new Set();
 for(let i=0;i<650;i++){
   Drivers.update(.05,R);R.g.vt+=.05;ticks++;
   const x=Drivers.place(q),y=Drivers.place(p);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(k,x,l,y,.015),label+' contact '+[i,q.e.id,q.s,p.e.id,p.s]);
   for(const c of order){assert(!c.retiring);if(c.e===out)done.add(c);}
   if(done.size===2)break;
 }
 assert.equal(done.size,2,label+' jam '+[q.e.id,q.s,q.waitReason,p.e.id,p.s,p.waitReason]);
 for(const c of order)Drivers.__releaseJunction(c);Drivers.fleet.length=0;Drivers.__indexVehicles();trials++;
}
for(const k of kinds)for(const l of kinds)for(let lane=0;lane<b.lanes;lane++)for(const delay of [-.08,0,.12])for(const swap of [true,false])
 if(g.legalTurn(a,out,k)&&g.legalTurn(b,out,l))play(k,l,lane,246.15,delay,swap);
assert(trials>=100);
console.log('Evlogi late side-arm merge',{trials,ticks});
`)(assert)
