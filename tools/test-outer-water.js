'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {outer,water}=Function(['util','outer-streets','outer-water-data'].map(n=>
  fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n')+
  ';return {outer:OuterStreets,water:SofiaOuterWater}')();
const make=water=>outer.create({roads:[],routes:[],water});
const network=make(water);
const tile=m=>48+m/25;
let faces=0;
for(const [key,points] of Object.entries(water)){
  const [i,j]=key.split(',').map(Number);
  assert(!outer.central(i*24,j*24));
  assert.equal(points.length%6,0);
  for(let n=0;n<points.length;n+=6){
    const [a,b,c,d,e,f]=points.slice(n,n+6);
    assert((c-a)*(f-b)-(e-a)*(d-b)<0);
    for(const x of [a,c,e])assert(x>=(i-2)*600&&x<=(i-1)*600);
    for(const y of [b,d,f])assert(y>=(j-2)*600&&y<=(j-1)*600);
    assert(!network.clearDisc(tile((a+c+e)/3),tile((b+d+f)/3),0));
    faces++;
  }
}
assert(faces>15000);
for(const [x,y] of [[7254,10730],[6687,-3785],[19069,22901]]){
  assert(network.waterAt(tile(x),tile(y),.075));
}
// Synthetic 6 m bridge gap, shoreline on the other side of a chunk boundary.
const gap=make({'4,2':[1200,0,1200,20,1210,0,1216,0,1216,20,1226,0]});
assert(gap.clearDisc(tile(1213),tile(1),.075));
assert(!gap.clearDisc(tile(1215),tile(1),.075));
assert(!gap.clearDisc(tile(1199),tile(1),.075));
assert(gap.clearDisc(tile(1197),tile(1),.075));
console.log('Verified',faces,'water triangles and shoreline clearance');
// Mapped road spanning the river northeast of the centre.
for(let i=-10;i<=10;i++)assert(network.clearDisc(tile(3492-2*i/Math.sqrt(5)),tile(-1446+i/Math.sqrt(5)),.075));
for(const side of [-1,1])assert(network.waterAt(tile(3492+side*10/Math.sqrt(5)),tile(-1446+side*20/Math.sqrt(5)),0));
