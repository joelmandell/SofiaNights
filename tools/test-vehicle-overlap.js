'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../game/js/streets.js','utf8');
const geometry=new Function(source+';return VehicleGeometry;')();
// Reference projection onto each separating axis, including grazes
// where simplifying the squared unit vector to 1 can change a tie.
function reference(A,a,B,b,pad,ap=0,bp=0){
  const axes=p=>[[Math.cos(p.ang),Math.sin(p.ang)],[-Math.sin(p.ang),Math.cos(p.ang)]];
  const dot=([x,y],[u,v])=>Math.abs(x*u+y*v);
  const reach=(shape,axes,n)=>shape.l*dot(axes[0],n)+shape.w*dot(axes[1],n);
  const left=axes(a),right=axes(b),d=[b.x-a.x,b.y-a.y];
  return [...left,...right].every(n=>dot(d,n)<=(reach(A,left,n)+ap)+(reach(B,right,n)+bp)+pad);
}
const kinds=['sedan','hatch','taxi','police','van','semi','bus','trolleybus','tram'];
let seed=42;
function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
for(const ka of kinds)for(const kb of kinds){
  const A=geometry.size(ka),B=geometry.size(kb);
  for(let i=0;i<512;i++){
    const a={x:random()*96,y:random()*96,ang:random()*2*Math.PI-Math.PI};
    const b={x:a.x+random()*2-1,y:a.y+random()*2-1,ang:random()*2*Math.PI-Math.PI};
    const pad=[0,.006,.015,.06][i%4];
    if(i%3===0){
      b.ang=a.ang;
      b.x=a.x+(A.l+B.l+pad)*Math.cos(a.ang);
      b.y=a.y+(A.l+B.l+pad)*Math.sin(a.ang);
    }
    const expected=reference(A,a,B,b,pad);
    assert.equal(geometry.boxesOverlap(A,a,B,b,pad),expected,ka+' / '+kb+' sample '+i);
    assert.equal(geometry.boxesOverlap(B,b,A,a,pad),expected);
    const left={halfLength:A.l,halfWidth:A.w,pad},right={halfLength:B.l,halfWidth:B.w,pad:.09};
    const reserved=reference(A,a,B,b,0,left.pad,right.pad);
    assert.equal(geometry.clearanceOverlap(a,left,b,right),reserved);
    assert.equal(geometry.clearanceOverlap(b,right,a,left),reserved);
  }
}
