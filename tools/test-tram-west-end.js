'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),paths=Trams.routes.flatMap(r=>r.paths.filter(p=>p.westEnd));
assert.equal(paths.length,5);
const pose=(path,s,dir)=>{
 const p=Trams.__pointAt(path,s,dir);
 return {...p,ang:Math.atan2(p.dy*dir,p.dx*dir)};
};
for(const path of paths){
 const line=path.len+path.westEnd.low;
 const held=pose(path,line,1);
 for(const other of paths)for(let i=0;i<650;i++){
  const out=pose(other,other.len-i*.01,-1);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',held,'tram',out,.01),'turnback too close at '+i);
 }
}
const pair=['TM27','TM23'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0:0'));
for(const reverse of [false,true]){
 const [first,second]=pair;
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 for(const t of pair)Object.assign(t,{s:t.path.len-(t===first?1.5:4.85),dir:1,bodySign:1,
   speed:.378,dwell:0,at:null,parked:false,finishing:false,westEndArrival:null,travelDistance:0});
 let held=false;
 for(let i=0;i<1200;i++){
  Trams.update(.05);
  const a=pose(first.path,first.s,first.dir),b=pose(second.path,second.s,second.dir);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'contact at '+i);
  if(second.clearanceBlocked&&second.railSection==='westEnd')held=true;
 }
 assert(held&&pair.every(t=>t.dir===-1&&t.path.len-t.s>4.65),'both must clear '+pair.map(t=>[t.dir,t.s,t.path.len]));
}
`)(require('node:assert/strict'));
