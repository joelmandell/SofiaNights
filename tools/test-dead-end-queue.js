'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const marker='seed=(i||0)*65537+serial*8191';
assert.equal(code.split(marker).length,2);
new Function('assert',prefix+code.replace(marker,marker+'+8099')+`
const g=new Game(),R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
let pair,local;
for(let step=1;step<=800;step++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 g.vt=step*.05;
 Drivers.update(.05,R);
 if(step===1){
  assert(Drivers.fleet.length>=96,'lost an initial driver');
  pair=Drivers.fleet.filter(c=>c.id==='car:49'||c.id==='car:9');
  assert.equal(pair.length,2);
  const road=Drivers.__roundTest().edges.find(e=>e.id==='osm:255064828:segment:0:forward');
  local=new Set([road.a]);
  for(const node of local)for(const e of node.out)if(!e.closed)local.add(e.b);
  assert.equal(local.size,5);
  assert.equal(Drivers.fleet.filter(c=>local.has(c.e.a)).length,1,'multiple initial cars in the Positano dead ends');
 }
 assert(pair.every(c=>Drivers.fleet.includes(c)&&!c.retiring),'lost a driver');
 const [a,b]=pair;
 assert(!Drivers.__vehicleFootprintsOverlap(a.kind,Drivers.place(a),b.kind,Drivers.place(b)),'cars clipped at step '+step);
 if(step===200)assert(pair.every(c=>c.distance>2),'stationary dead-end queue');
}
assert(pair.every(c=>c.distance>5),'neither driver should be trapped in the initial queue');
`)(assert);
console.log('Positano Square initial driver spacing and progress passed');
// Preserve the historic Dondukov dead end as a graph fixture. The
// restored Rakovski exit must be legal, but if that outlet is lost
// the same short edge cannot store a vehicle waiting to reverse.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const link=g.edges.find(e=>e.id==='osm:22893221:segment:0:reverse');
const from=link.a.incoming.find(e=>e!==link.twin&&e.sourceWayId==='951273141');
const exit=link.b.out.find(e=>e.sourceWayId==='1234144805'&&e.direction==='reverse');
assert(exit,'missing southbound continuation');
const stub={...link,b:{...link.b,out:[link.twin]}};
assert(from&&stub.b.out.length===1&&stub.b.out[0]===stub.twin);
for(const kind of ['hatch','sedan','police','taxi','van']){
 assert(g.legalTurn(from,link,kind)&&g.legalTurn(link,exit,kind));
 assert(stub.len<2*VehicleGeometry.size(kind).l);
 assert(!g.legalTurn(from,stub,kind),kind+' entered a dead end shorter than its body');
 assert(stub.a.out.some(e=>e!==link&&e!==from.twin&&g.legalTurn(from,e,kind)));
 assert(g.legalTurn(from,{...stub,b:{...stub.b,out:[stub.twin,from]}},kind));
 assert(g.legalTurn(from,{...stub,len:1},kind));
}
`)(assert);
