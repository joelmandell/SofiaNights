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
// Northbound TM51 and an eastbound branch coach conflict on the
// staggered turn. A short working must also clear after changing cabs.
{
 // Check the actual holding points against opposite traffic on all
 // mapped variants. A short route starts inside the switch, so it
 // can only wait on the south side before its cab change.
 const paths=Trams.routes.flatMap(r=>r.paths).filter(p=>p.western);
 assert.equal(paths.length,14);
 function pose(path,d,t){
   const {origin,sign}=path.western;
   const p=Trams.__pointAt(path,origin+sign*t,d*sign);
   return {...p,ang:Math.atan2(p.dy,p.dx)};
 }
 for(const a of paths)for(const d of [1,-1]){
   const {low,high,sign,origin}=a.western;
   const limit=sign>0?a.startS-origin:origin-a.endS;
   if(d===1&&low<limit)continue;
   const held=pose(a,d,d>0?low:high);
   for(const b of paths){
     // Only one coach may occupy the single lead. Its own return
     // movement is covered by the two-train dispatch test below.
     if(a===b&&a.western.single&&d===1)continue;
     const {sign,origin}=b.western;
     const min=sign>0?b.startS-origin:origin-b.endS;
     for(let t=Math.max(min,-6);t<3;t+=.04)
       assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',held,'tram',pose(b,-d,t),.005),'opposing tram clips holding point');
   }
 }
 const actors=fleet.slice();
 function service(id,index,at,dir){
   const path=Trams.routes.find(r=>r.id===id).paths[index];
   const q=actors.find(a=>a.path===path);
   const {origin,sign}=path.western;
   return {...q,path,s:origin+sign*at,dir:dir*sign,speed:.42,dwell:0,travelDistance:0};
 }
 for(const reverse of [false,true])for(const mode of ['opposing','turnback','merge']){
   const a=mode==='merge'?service('TM51',0,-3.85,1):service(mode==='turnback'?'TM30':'TM51',0,1.13,-1);
   const b=service(mode==='merge'?'TM27':'TM23',0,-2.75,1);
   fleet.splice(0,fleet.length,...(reverse?[b,a]:[a,b]));
   let waited=false;
   for(let i=0;i<800;i++){
     Trams.update(.05);
     const [p,q]=Trams.list().map(r=>({...r,ang:Math.atan2(r.dy,r.dx)}));
     assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),'Botev turnout overlap '+i);
     waited ||= b.clearanceBlocked;
   }
   assert(waited&&a.travelDistance>8&&b.travelDistance>6,'turnout did not release '+[mode,a.travelDistance,b.travelDistance]);
 }
 // A returning tram must be able to leave the long single rail even
 // when the next northbound tram has a prior claim on the switch.
 for(const reverse of [false,true]){
   const returning=service('TM51',0,-6,1);
   const inbound=service('TM51',0,1.15,-1);
   inbound.id='tram:sim:TM51:reverse';
   fleet.splice(0,fleet.length,...(reverse?[inbound,returning]:[returning,inbound]));
   let waited=false;
   for(let i=0;i<650;i++){
     Trams.update(.05);
     const [a,b]=Trams.list().map(r=>({...r,ang:Math.atan2(r.dy,r.dx)}));
     assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'single lead overlap');
     waited ||= inbound.clearanceBlocked;
   }
   assert(waited&&returning.travelDistance>8&&inbound.travelDistance>3,'single lead did not drain');
 }
 fleet.splice(0,fleet.length,...actors);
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
 assert.equal(follower.clearanceReason,'rail-queue');
 const queued=Trams.list().find(t=>t.id===follower.id);
 assert.equal(queued.queueLeader,leader.id);
 assert.equal(queued.junctionOwner,null);
 assert(!queued.yieldingTo);
 const before=follower.s;
 for(let i=0;i<80;i++)Trams.update(.05);
 assert((follower.s-before)*follower.dir>1,'queue did not restart');
 leader.s+=leader.dir*2;
 Trams.update(.05);
 assert.equal(Trams.list().find(t=>t.id===follower.id).queueLeader,null);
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
 const path=route.paths.find(p=>p.pts[p.pts[0][1]===0?15:14]?.[0]===14.25);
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

// Both Macedonia Square terminal variants converge at the same switch.
// Start three services just outside the throat and require all three to
// reverse, clear the approach and serve the platform without contact.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),entries=fleet.filter(t=>t.path.terminal);
const paths=new Set(entries.map(t=>t.path));
assert.equal(paths.size,4,'missing western GTFS segment');
for(const path of paths){
 const edge=path.terminal>0?path.pts[0]:path.pts.at(-1);
 assert.equal(edge[0],0);
 for(const dir of [-1,1]){
  let prev=null;
  for(let i=0;i<=800;i++){
   const s=path.terminal>0?i*.01:path.len-i*.01;
   const q=Trams.__pointAt(path,s,dir);
   assert(RailGeometry.nearest(q.x,q.y).d<.01,'western coach left its running track');
   if(prev){
    assert(Math.hypot(q.x-prev.x,q.y-prev.y)<.012,'western approach snapped');
    assert(prev.dx*q.dx+prev.dy*q.dy>Math.cos(.012),'western heading snapped');
   }
   prev=q;
  }
 }
}
assert.equal(entries.filter(t=>(t.path.terminal>0?t.s:t.path.len-t.s)<2.65).length,0);
for(const order of [['TM51','TM40','TM25'],['TM25','TM51','TM40'],['TM40','TM25','TM51']]){
 const trains=order.map(id=>entries.find(t=>t.routeId===id));
 fleet.splice(0,fleet.length,...trains);
 const calls=new Set(),passed=new Set();
 const off=Trams.onStop((t,stop)=>{if(stop.n==='Пл. Македония')calls.add(t.id);});
 for(const [i,t] of trains.entries()){
   const d=[5.5,7.5,9.5][i];
   Object.assign(t,{s:t.path.terminal>0?d:t.path.len-d,dir:-t.path.terminal,
     terminalArrival:null,dwell:0,at:null});
 }
 for(let step=0;step<3800&&passed.size<3;step++){
   Trams.update(.05);
   const poses=Trams.list();
   for(let j=0;j<3;j++){
     const t=trains[j],p=poses[j];
     if(t.dir===t.path.terminal&&(t.dir>0?t.s:t.path.len-t.s)>5.5)passed.add(t.id);
     p.ang=Math.atan2(p.dy,p.dx);
     for(let k=0;k<j;k++)assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',poses[k]),
       'Macedonia contact '+[step,p.id,poses[k].id]);
   }
 }
 off();
 assert.equal(calls.size,3,'missed service at Macedonia Square');
 assert.equal(passed.size,3,'terminal queue did not clear');
}
`)(assert);

// Opposing coaches used to spawn inside the turnout together, then
// touch again while the outbound cab waited for an inbound stop.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const out=fleet.find(t=>t.id==='tram:sim:TM51:reverse');
const incoming=fleet.find(t=>t.id==='tram:sim:TM25:reverse');
fleet.splice(0,fleet.length,out,incoming);
const distance=t=>t.path.terminal>0?t.s:t.path.len-t.s;
for(const staged of [false,true]){
 if(staged){
   for(const [t,d] of [[out,3],[incoming,8]]){
     Object.assign(t,{dir:t===out?t.path.terminal:-t.path.terminal,s:t.path.terminal>0?d:t.path.len-d,dwell:0,at:null,
       turnoutArrival:null,terminalArrival:null});
   }
 }
 let arrived=false;
 for(let step=0;step<1600;step++){
   Trams.update(.05);
   const [a,b]=Trams.list();
   for(const p of [a,b])p.ang=Math.atan2(p.dy,p.dx);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),
     'opposing switch contact '+[staged,step]);
   if(distance(incoming)<4)arrived=true;
   if(distance(out)>10&&arrived)break;
 }
 assert(distance(out)>10&&arrived,'opposing movements failed to clear');
}
`)(assert);

// Sweep both holding lines against every opposing route variant.
new Function('assert',prefix+code.replace('__fleet:()=>fleet,',
  '__west:TURNOUT_WEST, __end:turnoutEnd, __fleet:()=>fleet,')+`
const fleet=Trams.__fleet().filter(t=>t.path.terminal);
const trains=[...new Map(fleet.map(t=>[t.path,t])).values()];
function pose(t,d,sign){
  const dir=sign*t.path.terminal;
  const p=Trams.__pointAt(t.path,t.path.terminal>0?d:t.path.len-d,dir);
  p.ang=Math.atan2(p.dy*dir,p.dx*dir);
  return p;
}
for(const t of trains)for(const sign of [-1,1]){
 const hold=pose(t,sign>0?Trams.__west:Trams.__end(t),sign);
 for(const other of trains)for(let i=0;i<=500;i++){
   const moving=pose(other,2.5+i*.02,-sign);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',hold,'tram',moving),
     'turnout clearance '+[t.id,other.id,sign,i]);
 }
}
`)(assert);

// A short service reversing at Botev must keep the shared track until
// its rear clears. Through traffic waiting at either end must resume.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const trains=['TM22:1','TM20:0','TM56:1'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
const [turn,east,west]=trains;
for(const reverse of [false,true]){
 for(const tr of trains){
   const {origin,sign,low,high}=tr.path.botev;
   const s=tr===turn?tr.path.endS-.6:origin+sign*(tr===east?low-.12:high+.12);
   Object.assign(tr,{s,dir:1,bodySign:1,speed:.42,dwell:0,at:null,botevArrival:null});
 }
 fleet.splice(0,fleet.length,...(reverse?trains.slice().reverse():trains));
 let held=0;
 const cleared=new Set();
 for(let i=0;i<4600;i++){
   Trams.update(.05);
   const poses=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
   for(let j=0;j<poses.length;j++)for(let k=0;k<j;k++)
     assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',poses[j],'tram',poses[k],.01),'Botev conflict '+i);
   if(east.clearanceBlocked&&west.clearanceBlocked)held++;
   for(const tr of trains){
     const {origin,sign,low,high}=tr.path.botev;
     const at=(tr.s-origin)*sign;
     if(tr===west?at<low:at>high)cleared.add(tr);
   }
   if(cleared.size===3)break;
 }
 assert(held>10&&turn.dir===-1);
 assert.equal(cleared.size,3,'Botev queue failed to clear');
}
`)(assert);

// Outside the shared section opposing services may pass simultaneously.
// Sweep both the split and unsplit shapes through Women's Market.
new Function('assert',prefix+code+`
const paths=Trams.routes.filter(r=>['TM20','TM22','TM56'].includes(r.id)).flatMap(r=>r.paths);
assert.equal(paths.length,6);
const rows=paths.map(path=>[-1,1].map(dir=>{
 const {origin,sign,high}=path.botev,list=[];
 for(let s=high;s<5;s+=.05){
   const p=Trams.__pointAt(path,origin+s*sign,sign*dir);
   list.push({...p,ang:Math.atan2(p.dy,p.dx)});
 }
 return list;
}));
for(const [a] of rows)for(const [,b] of rows)for(const p of a)for(const q of b){
 if(Math.abs(p.x-q.x)>1.4)continue;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.01),'Market curve contact '+[p.x,p.y]);
}
`)(assert);
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
 const fleet=Trams.__fleet();
 const pair=['TM27:0','TM23:0'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 for(const t of pair){
  const block=t.path.square;
  Object.assign(t,{s:block.low-.12,dir:1,bodySign:1,speed:.42,dwell:0,at:null,
    parked:false,finishing:false,turnoutArrival:null,travelDistance:0});
 }
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 let waited=false;
 for(let i=0;i<1000;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  if(a.clearanceBlocked||b.clearanceBlocked)waited=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'Macedonia merge overlap '+i);
 }
 assert(waited&&pair.every(t=>t.s>t.path.square.high),'Macedonia merge failed to clear');
`)(assert,reverse);

// A coach boarding outside the turnout must not preempt a ready arrival.
// Once inside, its dwell must retain protection in either fleet order.
for(const inside of [false,true])for(const reverse of [false,true]){
 new Function('assert','inside','reverse',prefix+code+`
 const fleet=Trams.__fleet();
 const waiting=fleet.find(t=>t.id==='tram:sim:TM51:reverse');
 const moving=fleet.find(t=>t.id==='tram:sim:TM30:0:0');
 const pair=[waiting,moving];
 fleet.splice(0,fleet.length,...(reverse?pair.reverse():pair));
 for(const t of pair)Object.assign(t,{speed:.42,parked:false,finishing:false,
   turnoutArrival:null,travelDistance:0,dwell:0,at:null});
 const platform=waiting.path.stops.find(s=>s.n==='Пл. Македония');
 Object.assign(waiting,{s:inside?waiting.path.len-5:platform.s,dir:-1,dwell:6,at:inside?null:platform});
 Object.assign(moving,{s:moving.path.square.low-.36,dir:1});
 for(let i=0;i<60;i++)Trams.update(.05);
 assert.equal(waiting.travelDistance,0);
 if(inside)assert(moving.clearanceBlocked&&Math.abs(moving.travelDistance-.36)<1e-6);
 else assert(moving.travelDistance>1,'stationary coach preempted the crossing');
 `)(assert,inside,reverse);
}
console.log('Tram shared-track spacing, dwell, restart, live substitution and merge passed');
// At Pirotska a returning cab clears the northbound approach. At
// Vazrazhdane an arriving short service turns across both through rails.
// Exercise both orders so a later fleet entry cannot move into the first.
for(const [line,start,approach,dir] of [['TM30:1',1.45,4,-1],['TM32:0',-10.3,7.1,1]]){
 new Function('assert','line','start','approach','dir',prefix+code+`
 const fleet=Trams.__fleet();
 const trains=['TM28:0',line].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 const distance=tr=>(tr.s-tr.path.botev.origin)*tr.path.botev.sign;
 for(const reverse of [false,true]){
  for(const tr of trains){
   const {origin,sign}=tr.path.botev;
   const s=origin+sign*(tr===trains[0]?start:approach);
   Object.assign(tr,{s,dir:dir*sign,bodySign:1,speed:.42,dwell:0,at:null,
    botevArrival:null,vazArrival:null,parked:false,finishing:false});
  }
  fleet.splice(0,fleet.length,...(reverse?trains.slice().reverse():trains));
  let held=false;
  const clear=()=>dir<0?trains.every(tr=>distance(tr)<-3.5):
    distance(trains[0])>-6&&distance(trains[1])>11;
  for(let i=0;i<2000&&!clear();i++){
   Trams.update(.05);
   const poses=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
   assert.equal(poses.length,2);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',poses[0],'tram',poses[1],.01),line+' overlap '+i);
   if(trains[1].clearanceBlocked)held=true;
  }
  assert(held&&clear(),line+' failed to yield and clear');
 }
 `)(assert,line,start,approach,dir);
}

// On the north curve at Macedonia Square the same shape can carry
// a returning coach. Opposing cabs must take turns even on that shape.
for(const other of ['TM58:0','TM24:1'])new Function('assert','other',prefix+code+`
 const fleet=Trams.__fleet();
 const pair=['TM33:0',other].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 for(const [i,t] of pair.entries()){
  const {origin,sign,low,high}=t.path.northBend;
  const dir=i&&other==='TM58:0'?-1:1;
  Object.assign(t,{s:origin+sign*(dir===sign?low:high)-dir*.12,dir,bodySign:dir,
    speed:.42,dwell:0,at:null,parked:false,finishing:false,turnoutArrival:null,travelDistance:0});
 }
 fleet.splice(0,fleet.length,...pair);
 let waited=false;
 for(let i=0;i<1000;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  if(a.clearanceBlocked||b.clearanceBlocked)waited=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'North bend contact '+[other,i]);
 }
 assert(waited&&pair.every(t=>{
  const {origin,sign,low,high}=t.path.northBend;
  const d=(t.s-origin)*sign;
  return t.dir===sign?d>high:d<low;
 }),'North bend failed to clear');
`)(assert,other);

// Market Hall. A coach returning on the same shape must hold the
// single track against an oncoming service, including the eastern curve.
for(const [line,other] of [['TM20:1','TM56:1'],['TM22:1','TM22:0']])new Function('assert','line','other',prefix+code+`
 const fleet=Trams.__fleet();
 const pair=[line,other].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 for(const [i,t] of pair.entries()){
  const {origin,sign,low,high}=t.path.market;
  const dir=i?sign:-sign;
  Object.assign(t,{s:origin+sign*(i?low:high)-dir*.12,dir,bodySign:dir,
    speed:.42,dwell:0,at:null,parked:false,finishing:false,marketArrival:null,travelDistance:0});
 }
 fleet.splice(0,fleet.length,...pair);
 let waited=false;
 for(let i=0;i<2200;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  if(a.clearanceBlocked||b.clearanceBlocked)waited=true;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'Market contact '+[line,other,i]);
 }
 assert(waited&&pair.every(t=>{
  const {origin,sign,low,high}=t.path.market;
  const d=(t.s-origin)*sign;
  return t.dir===sign?d>high:d<low;
 }),'Market failed to clear');
`)(assert,line,other);

// The staggered market branches rejoin east of the split. A returning
// TM22 and an outbound TM20 can reach that merge from opposite ends.
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
 const fleet=Trams.__fleet();
 const pair=['TM20:1','TM22:0'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 for(const [i,t] of pair.entries()){
   const {origin,sign}=t.path.market;
   const dir=i?-sign:sign;
   Object.assign(t,{s:origin+sign*(i?21.75:15.7),dir,bodySign:dir,
     speed:.42,dwell:0,at:null,parked:false,finishing:false,marketArrival:null,travelDistance:0});
 }
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 let waited=false;
 const past=()=>pair.every((t,i)=>{
   const {origin,sign}=t.path.market;
   const at=(t.s-origin)*sign;
   return i?at<2.5:at>21.6;
 });
 for(let i=0;i<3000&&!past();i++){
   Trams.update(.05);
   const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
   if(a.clearanceBlocked||b.clearanceBlocked)waited=true;
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.01),'Eastern merge contact '+i);
 }
 assert(waited&&past(),'Returning market service failed to yield and clear');
`)(assert,reverse);

// The straight service from the Pirotska cab change crosses both arms
// of the westbound turnout before reaching the Botev median.
for(const reverse of [false,true])new Function('assert','reverse',prefix+code+`
 const fleet=Trams.__fleet();
 const pair=['TM28:0','TM51:0'].map(id=>fleet.find(t=>t.id==='tram:sim:'+id+':0'));
 for(const [i,t] of pair.entries()){
  const s=i?t.path.cum[2]+7.5:t.path.botev.origin-10.25;
  Object.assign(t,{s,dir:1,bodySign:1,speed:.42,dwell:0,at:null,parked:false,finishing:false});
 }
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 let waited=false;
 for(let i=0;i<800;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  waited ||= a.clearanceBlocked||b.clearanceBlocked;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.01),'Vazrazhdane cab contact '+i);
 }
 assert(waited&&pair[0].s>pair[0].path.botev.origin-7&&pair[1].s>pair[1].path.cum[2]+11,'turnout failed to clear');
`)(assert,reverse);

// TM33 follows a trailer in the inner lane on northern Botev.
// The tram must leave the .06 clearance the trailer needs to restart.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='658247782');
const kind='semi',lane=0,off=g.laneOffset(e,lane,kind).off;
const truck={kind,id:'truck',e,next:e.b.out[0],s:1.1482170077123035,off,lane};
Drivers.fleet.splice(0,Drivers.fleet.length,truck);Drivers.buses.length=0;Drivers.__indexVehicles();
const ang=-1.3535586776534878;
const pose=d=>({x:7.982779876751777+(d-.3)*Math.cos(ang),y:21.41720137471644+(d-.3)*Math.sin(ang),ang});
const tram={};
const d=Drivers.tramCrossingRoom(pose(0),.4,pose,tram);
assert(d>0&&d<.3&&tram.yieldingTo===truck.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(truck),'tram',pose(d),.06));
truck.s+=.6;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(d),.3,t=>pose(t+d),tram),.3);
`)(assert);
// TM56 reaches a police car queued at the Dondukov signal.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:951273141:segment:0:forward');
const kind='police',lane=0,off=g.laneOffset(e,lane,kind).off;
const car={kind,id:'waiting',e,next:e.b.out.find(q=>q.sourceWayId==='670304475'),s:.15488140624361665,off,lane};
Drivers.fleet.splice(0,Drivers.fleet.length,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const ang=3.0057439123280014;
const pose=d=>({x:54.845950143647634+(d-.8)*Math.cos(ang),y:24.562383902805863+(d-.8)*Math.sin(ang),ang});
const tram={};
const d=Drivers.tramCrossingRoom(pose(0),.9,pose,tram);
assert(d>0&&d<.3&&tram.yieldingTo===car.id);
assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),'tram',pose(d),.06));
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(d),.3,t=>pose(t+d),tram),.3);
`)(assert);

// TM56 catches the tail of the westbound queue before the lane split.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='672127623');
const kind='semi',lane=0,off=g.laneOffset(e,lane,kind).off;
const car={kind,id:'trailer',e,next:e.b.out.find(q=>q.sourceWayId==='672180402'),s:e.len-.13636,off,lane};
Drivers.fleet.splice(0,Infinity,car);Drivers.buses.length=0;Drivers.__indexVehicles();
const ang=3.0057439123280014;
const pose=d=>({x:58.50973+(d-.65)*Math.cos(ang),y:24.06158+(d-.65)*Math.sin(ang),ang});
const tram={};
let at=0;
for(let i=0;i<45;i++){
 const step=Drivers.tramCrossingRoom(pose(at),.0213,d=>pose(at+d),tram);
 at+=step;
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(car),'tram',pose(at),.06));
 if(step===0)break;
}
assert(at>0&&at<.65&&tram.yieldingTo===car.id);
Drivers.fleet.length=0;Drivers.__indexVehicles();
assert.equal(Drivers.tramCrossingRoom(pose(at),.3,d=>pose(at+d),tram),.3);
`)(assert);
