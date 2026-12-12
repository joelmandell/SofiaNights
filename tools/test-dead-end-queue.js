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
