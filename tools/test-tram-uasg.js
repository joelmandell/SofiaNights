'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const paths=Trams.routes.find(r=>r.id==='TM23').paths;
const fleet=Trams.__fleet(),through=fleet.find(t=>t.path===paths[0]),short=fleet.find(t=>t.path===paths[1]);
const pair=['TM24','TM40'].map(id=>fleet.find(t=>t.route.id===id&&t.path===t.route.paths[1]));
for(const reverse of [false,true]){
 const [incoming,returning]=pair;
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 Object.assign(incoming,{s:incoming.path.len-8.6,dir:1,dwell:0,uasgArrival:null});
 Object.assign(returning,{s:returning.path.len-2,dir:-1,dwell:0,uasgArrival:null});
 let waited=false;
 for(let i=0;i<1400;i++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'TM24/TM40 approach '+i);
  if(incoming.clearanceBlocked&&incoming.dir===1)waited=true;
 }
 assert(waited&&incoming.dir===-1&&returning.s<returning.path.len-9,'both services must clear the approach');
}
fleet.splice(0,fleet.length,short,through);
assert(through.path.uasg&&short.path.uasg);
Object.assign(short,{s:short.path.len-.6,dir:1,dwell:0});
Object.assign(through,{s:through.path.uasg.origin-3.5,dir:1,dwell:0});
let held=false;
for(let i=0;i<1200;i++){
 Trams.update(.05);
 const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'UASG cab change '+i);
 held||=through.clearanceBlocked;
}
assert(held&&short.dir===-1&&through.s>through.path.uasg.origin+2,'through service must wait and resume');
`)(assert);

// On the paired southern lead, a returning tram can approach to
// within three tiles of the platform tip while the far cab clears.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),pair=['TM33','TM24'].map(id=>fleet.find(t=>t.route.id===id&&t.path.uasg&&!t.path.uasg.short));
const [incoming,outgoing]=pair;
const pose=(path,s,dir)=>{
 const p=Trams.__pointAt(path,s,dir);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
};
for(const reverse of [false,true]){
 fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
 for(const [i,t] of pair.entries()){
  const u=t.path.uasg;
  Object.assign(t,{s:u.origin+(i?1.5:3.6)*u.sign,dir:i?u.sign:-u.sign,dwell:0,uasgArrival:null});
 }
 let waited=false,passed=false;
 for(let i=0;i<320;i++){
  Trams.update(.05);
  const a=pose(incoming.path,incoming.s,incoming.dir),b=pose(outgoing.path,outgoing.s,outgoing.dir);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.02),'opposing cabs at '+i);
  if(incoming.clearanceBlocked){
   waited=true;
   const u=incoming.path.uasg;
   assert((incoming.s-u.origin)*u.sign<3,'tram held beyond the paired lead');
  }
  if(waited&&incoming.s>incoming.path.uasg.origin)passed=true;
 }
 assert(waited&&passed,'northbound tram must yield and clear');
}
`)(assert);
console.log('UASG approach, cab change, passing clearance and release passed');

// A platform dwell, a paused frame and a held departure have distinct
// meanings. The diagnostics snapshot must not advance any of them.
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const a=fleet.find(t=>t.route.id==='TM40'&&t.path.uasg?.short);
const b=fleet.find(t=>t.route.id==='TM33'&&t.path.uasg&&!t.path.uasg.short);
fleet.splice(0,fleet.length,a,b);
Object.assign(a,{dir:-1,s:a.path.stops.at(-1).s,dwell:1,parked:false});
const u=b.path.uasg;
Object.assign(b,{dir:-u.sign,s:u.origin+u.sign*u.high,dwell:0,parked:false});
for(let i=0;i<10;i++)Trams.update(.05);
const list=Trams.list(),sample=()=>Drivers.trafficDiagnostics(Trams.list()).railWaits;
const rows=sample();
assert.equal(rows.length,1);
assert.equal(rows[0].reason,'rail-junction');
assert.equal(rows[0].section,'uasg');
assert.equal(rows[0].leader,a.route.num);
assert.equal(rows[0].id,b.id);
assert(Math.abs(rows[0].seconds-.5)<1e-8);
Trams.update(0);
assert.deepEqual(sample(),rows);
assert.equal(Drivers.trafficDiagnostics(list.map(t=>({...t,source:'stale'}))).railWaits.length,0);
for(let i=0;i<800&&b.clearanceBlocked;i++)Trams.update(.05);
assert(!b.clearanceBlocked);
assert.equal(b.blockedSeconds,0);
assert.equal(Trams.list().find(t=>t.id===b.id).railSection,null);
assert(!sample().some(q=>q.id===b.id));
`)(assert);

// A queued tram can be waiting indirectly on a different junction.
// Use IDs for traversal even when two consecutive services share a line.
new Function('assert',prefix+code+`
const tram=(id,num,seconds,extra)=>Object.freeze({source:'sim',id,num,
  blockedSeconds:seconds,clearanceBlocked:seconds>0,...extra});
const a=tram('a','13',24,{queueLeader:'b',clearanceReason:'rail-queue'});
const b=tram('b','13',19,{junctionOwner:'c',clearanceReason:'rail-junction',railSection:'western'});
const c=tram('c','8',0,{stopped:true,queueLeader:'a'});
const waits=list=>Drivers.trafficDiagnostics(list).railWaits;
const cause=(...leaders)=>Drivers.railWaitChain(a,new Map(leaders.map(t=>[t.id,t]).concat([[a.id,a]]))).cause;
assert.equal(cause(c,b),'junction:western');
assert.equal(cause({...b,railSection:'uasg'}),'junction:uasg');
assert.equal(cause({...b,queueLeader:'a',junctionOwner:null}),'cycle');
assert.equal(cause({...b,stopped:true}),'stop');
assert.equal(cause({...b,clearanceBlocked:false}),'unblocked');
assert.equal(cause({...b,clearanceReason:'road-crossing',junctionOwner:null}),'road-crossing');
assert.equal(cause(),'unresolved');
const rows=waits([c,b,a]);
assert.equal(rows.length,2);
assert.deepEqual(rows[0].chain,[{id:'b',num:'13'},{id:'c',num:'8'}]);
assert.equal(rows[0].cycle,false);
assert.equal(rows[0].section,'western');
assert.equal(waits([a])[0].section,null);
assert.deepEqual(waits([a,b,c]),rows);
assert.deepEqual(waits([a,b,{...c,source:'live'}])[0].chain,[{id:'b',num:'13'}]);
const circular=waits([a,b,tram('c','8',5,{queueLeader:'a'})]);
assert(circular.every(row=>row.cycle&&row.chain.length===2));
assert.deepEqual(waits([a,b,c]),rows);
`)(assert);
