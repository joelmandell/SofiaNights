'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const leader=fleet.find(t=>t.path.uasg?.short);
const follower=fleet.find(t=>t!==leader&&t.path.uasg&&!t.path.uasg.short);
for(const reversed of [false,true])for(let i=40;i<=52;i++){
 const pair=[leader,follower];
 fleet.splice(0,fleet.length,...(reversed?pair.slice().reverse():pair));
 for(const [j,t] of pair.entries()){
  const u=t.path.uasg;
  Object.assign(t,{s:u.origin+u.sign*(-i/10+j*2),dir:-u.sign,dwell:j?0:22,
    parked:false,uasgArrival:null,uasgFollower:false});
 }
 let held=false;
 for(let step=0;step<1050;step++){
  Trams.update(.05);
  const [a,b]=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b,.005),
    'returning short tram vs through tram at '+i/10+' step '+step);
  if(follower.queueLeader===leader.id)held=true;
 }
 assert(held,'follower did not queue at '+i/10);
 const u=follower.path.uasg;
 assert((follower.s-u.origin)*u.sign<u.low,'follower stuck at '+i/10);
}
`)(require('node:assert/strict'));
