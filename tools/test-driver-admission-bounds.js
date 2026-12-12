'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const kinds=new Set(),sides=new Set();
for(const entering of [true,false]){
 for(let i=0;i<2048;i++){
  const c=Drivers.__spawn(i,entering,{networkTrams:[]});
  assert(c,'no spawn candidate '+i);
  const p=Drivers.place(c);
  assert(p.x>=0&&p.x<=GRID&&p.y>=0&&p.y<=GRID,c.id+' started off board '+JSON.stringify(p));
  assert(Drivers.__roadClear(c.kind,p.x,p.y,p.ang),'off road '+c.id);
  if(!entering)continue;
  if(i===1){
   assert.equal(c.e.id,"osm:695094195:segment:0:forward","lost the original north approach");
   assert(Math.abs(p.x-(c.e.a.x+c.e.dx*c.s-c.e.dy*c.off))<1e-8);
   assert(Math.abs(p.y-(c.e.a.y+c.e.dy*c.s+c.e.dx*c.off))<1e-8);
  }
  const a=c.e.a;
  sides.add(a.x<.015?'west':a.y<.015?'north':a.x>GRID-.015?'east':'south');
  kinds.add(c.kind);
  assert(c.s>=VehicleGeometry.size(c.kind).l+.025);
 }
}
assert.equal(sides.size,4);
assert(kinds.size>=6);
`)(assert);
console.log('4096 initial and incoming poses inside the board on legal roads');
