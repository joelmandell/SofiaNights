'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),paths=Trams.routes.flatMap(r=>r.paths.filter(p=>p.westEnd));
// The original five end-at-tip variants and the three start-at-tip variants
// share the measured western exclusive turnback envelope.
assert.equal(paths.length,8);
assert.equal(paths.filter(p=>p.westEnd.sign===1).length,5);
assert.equal(paths.filter(p=>p.westEnd.sign===-1).length,3);
assert.ok(paths.every(p=>p.westEnd.low===-4.65),'all western tip variants use the measured envelope');
const pose=(path,s,dir)=>{
 const p=Trams.__pointAt(path,s,dir);
 return {...p,ang:Math.atan2(p.dy*dir,p.dx*dir)};
};
for(const path of paths){
 const {origin,sign,low}=path.westEnd;
 const line=origin+sign*low;
 const held=pose(path,line,sign);
 for(const other of paths)for(let i=0;i<650;i++){
  const approach=other.westEnd;
  const out=pose(other,approach.origin-approach.sign*i*.01,-approach.sign);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',held,'tram',out,.01),'turnback too close at '+i);
 }
}
const pair=['TM27','TM23'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0:0'));
assert.ok(pair.every(t=>t?.path.westEnd.sign===1),'original end-at-tip controller pair');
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
