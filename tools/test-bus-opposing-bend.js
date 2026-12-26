'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const pose=(r,s)=>{
 const p=Drivers.placeBus({r,s,kind:'bus'});
 assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),r.id+' off road at '+s);
 return p;
};
for(const line of ['84','183']){
 const back=routes.find(r=>r.id===line+':shape:1wmedec').returnPath;
 const sweep=Array.from({length:351},(_,i)=>pose(back,i*.01));
 let tested=0;
 for(const path of routes){
  const e=Drivers.__busJunctionEvents(path).find(e=>e.node.x===67.63&&e.node.y===51.19&&e.dy<0);
  if(!e)continue;
  tested++;
  for(let i=0;i<=80;i++){
   const a=pose(path,e.s-VehicleGeometry.size('bus').l-.045-i*.01);
   for(const p of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',a,'bus',p,.015),
     path.id+' conflicts with '+back.id);
  }
 }
 assert.equal(tested,10);
}
`)(assert);
console.log('Opposing coach sweeps clear all ten waiting approaches');

// Sweep the turning trolley and each rail direction independently of
// the simulated schedule, including the rear of the stopped coach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes(),turn=routes.find(r=>r.id==='9:shape:e9pyb8');
const coach=(r,s)=>Drivers.placeBus({r,s,kind:r.kind});
const turnPoses=Array.from({length:241},(_,i)=>coach(turn,37.41+i*.01));
const rails=[];
for(const route of Trams.routes)for(const path of route.paths)for(let s=0;s<path.len;s+=.02){
 const p=Trams.__pointAt(path,s);
 if(Math.hypot(p.x-56.87,p.y-76.4)>2)continue;
 for(const d of [1,-1]){
  const q=Trams.__pointAt(path,s,d);
  rails.push({...q,ang:Math.atan2(q.dy,q.dx),id:route.id});
 }
}
assert(rails.some(p=>p.id==='TM40'));
let turns=0,crossings=0;
for(const r of routes)for(const e of Drivers.__busJunctionEvents(r)){
 const atTurn=e.node.x===30.86&&e.node.y===78.26&&e.dx>0&&e.dy<-.45;
 const atRail=e.node.x===56.87&&e.node.y===76.4&&e.dx<-.7&&e.dy>.6;
 if(!atTurn&&!atRail)continue;
 if(atTurn)turns++;else crossings++;
 assert(e.sig&&e.setback>0&&e.setback<e.lookahead);
 const stop=e.s-VehicleGeometry.size(r.kind).l-e.setback;
 for(let i=0;i<=40;i++){
  const p=coach(r,stop-i*.02);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  for(const q of atTurn?turnPoses:rails)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,atTurn?'trolleybus':'tram',q,.015),r.id+' waiting clearance');
 }
}
assert.equal(turns,5);
assert.equal(crossings,6);
`)(assert);

// Both directions on Levski use simplified source chords. Check
// independent positions through each bend, including the split.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
for(const [x,y,dx,dy] of [[61.3,58.2,.666,-.746],[69.2,44.5,.21,-.978],[71.23,34.52,.20,-.98]]){
 const sides=[[],[]];
 for(const r of routes){
  if(r.kind!=='trolleybus')continue;
  for(let i=1;i<r.pts.length;i++){
   const [u,v]=r.pts[i];
   if(Math.hypot(u-x,v-y)>1.65)continue;
   for(let j=0;j<5;j++){
    const s=r.cum[i]+j*.03;
    if(s>r.len)continue;
    const p=Drivers.placeBus({r,kind:r.kind,s,dir:1,bay:0});
    const dot=p.ux*dx+p.uy*dy;
    if(Math.abs(dot)<.97||Math.hypot(p.x-x,p.y-y)>1.15)continue;
    assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' curb');
    sides[dot>0?0:1].push(p);
   }
  }
 }
 assert(sides.every(side=>side.length>100),'missing directional samples at '+x);
 for(const a of sides[0])for(const b of sides[1]){
  if(Math.abs(a.x-b.x)>.8||Math.abs(a.y-b.y)>.8)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',a,'bus',b,.012),'opposing coaches at '+x);
 }
}
`)(assert);

// On Skobelev the shallower approach to the traffic light must
// stay clear of the service turning across its nose.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const pose=(r,s)=>Drivers.placeBus({r,s,kind:r.kind,dir:1,bay:0});
const event=r=>Drivers.__busJunctionEvents(r).find(e=>e.node.x===30.86&&e.node.y===78.26);
const inside=routes.filter(r=>event(r)?.dy<-.45&&event(r).dx>0);
const outside=routes.filter(r=>event(r)?.dy>=-.45&&event(r).dx>0);
assert.equal(inside.length,5);
assert.equal(outside.length,5);
const turns=inside.flatMap(a=>Array.from({length:201},(_,i)=>pose(a,event(a).s-1+i*.01)));
for(const r of outside){
 const e=event(r);
 assert(e.sig&&e.setback>0&&e.setback<e.lookahead);
 const stop=e.s-VehicleGeometry.size(r.kind).l-e.setback;
 for(let i=0;i<=40;i++){
  const p=pose(r,stop-i*.02);
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  for(const q of turns)
   assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'bus',q,.015),r.id+' turning clearance');
 }
}
`)(assert);
