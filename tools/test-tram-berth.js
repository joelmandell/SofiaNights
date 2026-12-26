'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__pointAt:pointAt','__project:project,__pointAt:pointAt')+`
const tram=VehicleGeometry.size('tram');
let count=0,shifted=0,levski=0;
for(const r of Trams.routes)for(const path of r.paths){
 let last=-1;
 for(const st of path.stops){
  count++;
  const marker=Trams.__project(path,st.x,st.y);
  assert(marker.s>=last,'platform order changed');last=marker.s;
  const delta=Math.abs(st.s-marker.s);
  assert(delta<=tram.l-.05,'platform beyond body');
  if(st.n==='БУЛ. ВАСИЛ ЛЕВСКИ'&&Math.hypot(st.x-51.62,st.y-70.3)<.03){
   assert(delta>.5,'tram still centred over crossing');levski++;
  }
  if(delta<1e-8)continue;
  shifted++;
  for(const dir of [0,1,-1]){
   const q=Trams.__pointAt(path,st.s,dir),p=Trams.__pointAt(path,marker.s);
   const a={x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)};
   for(const e of StreetGeometry.nearby(p.x-2,p.y-2,p.x+2,p.y+2)){
    if(!StreetGeometry.motorRoad(e.r)||Math.abs(e.dx*p.dx+e.dy*p.dy)>=.5)continue;
    const b={x:(e.a[0]+e.b[0])/2,y:(e.a[1]+e.b[1])/2,ang:Math.atan2(e.dy,e.dx)};
    assert(!VehicleGeometry.boxesOverlap(tram,a,{l:e.len/2,w:e.w/2},b),'coach blocks transverse road');
   }
  }
 }
}
const eastern=[];
for(const route of Trams.routes.filter(r=>['20','21','22'].includes(r.num))){
 for(const path of route.paths){
  const stops=path.stops.filter(st=>st.n.toUpperCase()==='УЛ. САН СТЕФАНО');
  assert.equal(stops.length,1);
  const st=stops[0],sign=path.pts[0][0]===GRID?-1:1;
  assert.equal(path.pts[sign===1?path.pts.length-1:0][0],GRID);
  eastern.push({path,st,sign});
 }
}
assert.equal(eastern.length,6);
const northern=Trams.routes.filter(r=>["TM30","TM32","TM33"].includes(r.id)).flatMap(r=>r.paths).flatMap(p=>p.stops.filter(st=>st.n==="УЛ. ПИРОТСКА"&&st.x===8.93));
assert.equal(northern.length,5);
assert.equal(count-eastern.length-northern.length,160);
for(const a of eastern)for(const b of eastern){
 for(let x=85;x<92;x+=.05){
  function pose({path,st,sign},dir){
   const q=Trams.__pointAt(path,st.s+(x-st.x)*sign,dir*sign);
   return {x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)};
  }
  assert(!VehicleGeometry.boxesOverlap(tram,pose(a,1),tram,pose(b,-1)),'opposing San Stefano trams overlap');
 }
}
assert.equal(levski,10);
console.log({count,shifted,levski});
`)(assert);

// Simultaneous arrivals at the shared bend must clear in both fleet orders.
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
const fleet=Trams.__fleet();
const pair=['TM20:0','TM22:1'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
for(const t of pair){
 const {origin,sign,low,high}=t.path.eastern;
 Object.assign(t,{s:origin+sign*(sign===1?low-.12:high+.12),dir:1,bodySign:1,
   speed:.42,dwell:0,at:null,parked:false,finishing:false});
}
fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
for(let i=0;i<1000;i++){
 Trams.update(.05);
 const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'eastern bend overlap at '+i);
}
for(const t of pair){
 const {origin,sign,low,high}=t.path.eastern;
 const at=(t.s-origin)*sign;
 assert(sign===1?at>high:at<low,'eastern bend blocked');
}
`)(assert,reverse);

// Both directions at Pirotska must serve the platform and clear the
// opposing body, including the cab overhang beyond the platform marker.
new Function('assert',prefix+code+`
const calls=[];
for(const route of Trams.routes.filter(r=>['TM30','TM32','TM33'].includes(r.id))){
 for(const path of route.paths){
  const stops=path.stops.filter(st=>st.n==='УЛ. ПИРОТСКА');
  if(!stops.length)continue;
  assert.equal(stops.length,1);
  const sign=path.pts[0][1]===0?1:-1;
  assert.equal(path.pts[sign===1?0:path.pts.length-1][1],0);
  calls.push({path,sign,s:stops[0].s});
 }
}
assert.equal(calls.length,5);
const pose=(call,d,offset)=>{
 const p=Trams.__pointAt(call.path,call.s+offset*call.sign,call.sign*d);
 assert(RailGeometry.nearest(p.x,p.y).d<.002);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
};
for(const a of calls)for(const b of calls)for(let i=-40;i<=40;i++){
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(a,1,i*.05),'tram',pose(b,-1,-i*.05),.01));
}
`)(assert);

// Replay the crossing conflict between line 6 and line 20. Both fleet
// orders must protect the boarding tram until its tail clears the diamond.
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
const fleet=Trams.__fleet();
const north=fleet.find(t=>t.id==='tram:sim:TM32:0:0');
const east=fleet.find(t=>t.id==='tram:sim:TM20:1:0');
const stop=north.path.stops.find(s=>s.n==='УЛ. ПИРОТСКА');
const {origin,sign,low}=east.path.botev;
Object.assign(north,{s:stop.s,at:stop,dwell:3,dir:1,speed:.42});
Object.assign(east,{s:origin+sign*(low-.2),at:null,dwell:0,dir:sign,speed:.42});
fleet.splice(0,fleet.length,...(reverse?[east,north]:[north,east]));
let held=false;
for(let i=0;i<1000;i++){
 Trams.update(.05);
 const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.01));
 held ||= north.dwell>0&&east.clearanceBlocked;
}
assert(held&&north.s>stop.s+3&&(east.s-origin)*sign>low+6);
`)(assert,reverse);

// A southbound coach must hold clear of the line 4 cab change.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const through=fleet.find(t=>t.id==='tram:sim:TM32:0:0');
const turning=fleet.find(t=>t.id==='tram:sim:TM51:0:0');
const {origin,sign,low}=through.path.botev;
const start=turning.path.serviceStart;
Object.assign(through,{s:origin+sign*(low-.4),dir:sign,speed:.42,dwell:0});
Object.assign(turning,{s:start+.3,dir:-1,speed:.42,dwell:0});
fleet.splice(0,fleet.length,through,turning);
let held=false;
for(let i=0;i<1000;i++){
 Trams.update(.05);
 const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.01),'Pirotska cab change contact');
 held ||= turning.dwell>0&&through.clearanceBlocked;
}
assert(held&&turning.s>start+3&&(through.s-origin)*sign>low+.5);
`)(assert);
