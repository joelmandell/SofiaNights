'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),leader=fleet[0],follower=fleet.find(t=>t.route!==leader.route);
const starts=Trams.list();
assert.equal(starts.length,84);
assert.equal(new Set(starts.map(t=>t.id)).size,84);
for(let i=0;i<starts.length;i++){
 const a=starts[i];
 a.ang=Math.atan2(a.dy,a.dx);
 for(let j=0;j<i;j++){
  const b=starts[j];
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'overlapping starts '+a.id+' / '+b.id);
 }
}
// The two line 20 shapes already run in opposite directions. The
// duplicate line 1 shapes need opposite traversal of the same geometry.
for(const num of ['20','1']){
 const route=Trams.routes.find(r=>String(r.num)===num);
 const directions=route.paths.map(path=>fleet.find(t=>t.path===path).dir);
 assert.deepEqual(directions,num==='20'?[1,1]:[1,-1]);
}
const straight={pts:[[10,10],[40,10]],cum:[0,30],len:30,stops:[]};
function reset(reverse){
 const dir=reverse?-1:1;
 Object.assign(leader,{path:straight,s:15,dwell:5,dir,speed:.42,travelDistance:0});
 Object.assign(follower,{path:straight,s:15-dir*1.5,dir,dwell:0,speed:.5,travelDistance:0});
 fleet.splice(0,fleet.length,leader,follower);
}
for(const reverse of [false,true]){
 reset(reverse);
 for(let i=0;i<80;i++){
  Trams.update(.05);
  assert((leader.s-follower.s)*leader.dir>=2*VehicleGeometry.size('tram').l+.05,'rear-end overlap');
 }
 assert(follower.clearanceBlocked);
 const before=follower.s;
 for(let i=0;i<80;i++)Trams.update(.05);
 assert((follower.s-before)*follower.dir>1,'queue did not restart');
}
reset(false);
Trams.setLive([{num:leader.route.num,x:36,y:10,dx:1,dy:0}]);
for(let i=0;i<30;i++)Trams.update(.05);
assert(follower.travelDistance>.7,'hidden fallback blocked a visible tram');
Trams.setLive(null);
reset(false);
Trams.setLive([{num:leader.route.num,x:-1,y:10,dx:1,dy:0}]);
for(let i=0;i<30;i++)Trams.update(.05);
assert(follower.clearanceBlocked,'off-board report removed a visible leader');
Trams.setLive(null);
// At a merge the two local tangents can each project the other ahead.
function merge(reverseOrder){
 reset(false);
 leader.dwell=0;
 leader.s=10;
 follower.path={pts:[[19.95,10.28],[39.95,.28]],cum:[0,Math.sqrt(500)],len:Math.sqrt(500),stops:[]};
 follower.s=0;
 if(reverseOrder)fleet.reverse();
 for(let i=0;i<160;i++)Trams.update(.05);
 assert(leader.travelDistance>1&&follower.travelDistance>1,'merge deadlock');
 return [leader.s,follower.s];
}
assert.deepEqual(merge(false),merge(true));
// NDK: a stopped car is beyond the follower's local tangent on the bend.
function palace(reverse){
 const route=Trams.routes.find(r=>r.id==='TM32');
 const path=route.paths.find(p=>p.pts[14]?.[0]===14.25);
 const stop=path.stops.find(q=>q.n==='НДК');
 Object.assign(leader,{route,path,s:stop.s,dwell:5,dir:1,speed:.42,travelDistance:0});
 Object.assign(follower,{route,path,s:stop.s-2,dwell:0,dir:1,speed:.45,travelDistance:0});
 fleet.splice(0,fleet.length,leader,follower);
 if(reverse)fleet.reverse();
 let held=false;
 for(let i=0;i<400;i++){
  Trams.update(.05);
  held ||= follower.clearanceBlocked;
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'NDK follower clipped a dwelling tram');
 }
 assert(held&&leader.s>stop.s+1&&follower.s>stop.s,'NDK queue did not clear');
 return [leader.s,follower.s];
}
assert.deepEqual(palace(false),palace(true));
`)(assert);
console.log('Tram shared-track spacing, dwell, restart, live substitution and merge passed');
