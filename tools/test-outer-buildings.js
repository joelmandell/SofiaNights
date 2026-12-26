'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../game/js/render3d.js','utf8');
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const emit=Function('let out;'+section('  const rgb =','  const shade =')+
 section('  const shade =','\n')+section('  function tri(a,','  function box(')+
 section('  const GLASS =','\n')+section('  function outerBuilding(','  function drawOuter(')+
 ';return (row,near=true,trim=false)=>{out=[];outerBuilding(row,near,trim);return out}')();
const house=[2,0,0,15,0,15,10,0,10],block=[6,0,0,40,0,40,12,0,12];
const court=[2,0,0,15,0,15,5,5,5,5,15,0,15];
function check(row){
 const near=emit(row),far=emit(row,false),trim=emit(row,true,true);
 assert(near.length>far.length&&trim.length>0);
 assert.deepEqual(emit(row),near);
 for(const a of [near,far,trim]){
  assert.equal(a.length%30,0);
  assert(a.every(Number.isFinite));
  for(let i=0;i<a.length;i+=10)assert(Math.abs(Math.hypot(...a.slice(i+3,i+6))-1)<1e-6);
 }
 const top=a=>Math.max(...a.filter((_,i)=>i%10===1));
 assert.equal(top(near),top(far));
 return top(near);
}
const ridge=check(house);assert(ridge>.25);
assert.equal(check(block),.75);
assert.equal(check(court),.25);
assert(emit(block,true,true).length/30<1500);
const stack=emit(house,true,true);
assert(stack.some((y,i)=>i%10===1&&y>ridge));
assert(!emit(court,true,true).some((y,i)=>i%10===1&&y>.25));
// The entrance handle belongs to close trim, never to the district mesh.
function brassVertices(mesh){
 let count=0;
 for(let i=0;i<mesh.length;i+=10){
  if(mesh[i+6]===213/255&&mesh[i+7]===178/255&&mesh[i+8]===117/255)count++;
 }
 return count;
}
assert.equal(brassVertices(stack),6);
assert.equal(brassVertices(emit(house)),0);
assert.equal(brassVertices(emit(house,false)),0);
console.log('Exterior roof, courtyard, facade LOD and trim contracts passed');

// Near-only meadow geometry must be stable across redraws and absent
// from roads, walls and water. No runtime random stream is consumed.
const grass=Function('OuterStreets','let out;'+section('  const rgb =','  const shade =')+
 section('  function tri(a,','  function box(')+section('  function outerMeadow(','  function outerBuilding(')+
 ';return network=>{out=[];outerMeadow(-2,-2,network);return out}')({width:()=>.3});
const ground={nearby:(x,z,r,visit)=>visit(null,0,0,[1,-4,-2,0,-2]),clearDisc:(x,z,r)=>x+r< -1};
const blades=grass(ground);
assert(blades.length>0&&blades.length<=96*14*30);
assert.deepEqual(blades,grass(ground));
assert.deepEqual(grass({...ground,clearDisc:()=>false}),[]);
for(let i=0;i<blades.length;i+=10){
 assert(blades[i]< -1&&Math.abs(blades[i+2]+2)>.365);
 assert(blades[i+1]>=0&&blades[i+1]<=.034);
}
const clay=rgbHex=>[1,3,5].map(i=>parseInt(rgbHex.slice(i,i+2),16)/255);
const containsColor=(mesh,color)=>mesh.some((v,i)=>i%10===6&&color.every((c,j)=>mesh[i+j]===c));
assert(containsColor(stack,clay('#a45637')));
assert(!containsColor(emit(house),clay('#a45637')));
assert(stack.some((v,i)=>i%10===9&&v>1));
