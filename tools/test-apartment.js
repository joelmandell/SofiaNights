'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const A=new Function(fs.readFileSync(__dirname+'/../game/js/apartment.js','utf8')+';return Apartment')();
for(const [date,offset] of [['2026-03-29','+02:00'],['2026-10-25','+03:00'],['2026-06-11','+03:00']]){
 const midnight=Date.parse(date+'T00:00:00'+offset),g={};
 const before=A.daily(g,midnight-1);before.ride=true;before.steps=45;
 assert.equal(A.time(midnight-1)[1],'23:59:59');
 assert.deepEqual(A.time(midnight),[date,'00:00:00']);
 assert.deepEqual(A.restore(JSON.parse(JSON.stringify(before))),before);
 assert.equal(A.daily(g,midnight).steps,0);assert(!g.homeDay.ride);
}
assert.equal(A.restore({day:'bad'}),null);
const r={home:true,x:0,y:.7,floor:2,top:4};
assert(!A.transition(r,'stairs'));r.y=-.44;
Object.assign(r,A.transition(r,'stairs'),{area:'stairs'});
assert.equal(A.landingAt(r),0);
assert(!A.transition(r,'flat'));
let previous=0;
for(let i=0;i<700;i++){
 r.y-=.01;
 const h=A.elevation(r);
 assert(h>=previous&&h-previous<.005);previous=h;
 assert(A.clear(r,0,r.y,.075));assert(!A.clear(r,.3,r.y,.075));
}
assert.equal(A.landingAt(r),4);assert(!A.transition(r,'flat'));
r.y=.86-2*1.76;
assert(A.transition(r,'flat'));
assert(!A.transition(r,null));
console.log('Sofia midnight, saved tasks, stairs, landings and room access passed');
