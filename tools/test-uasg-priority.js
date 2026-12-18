'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet();
const through=['TM33','TM24','TM58'].map(id=>fleet.find(t=>t.route.id===id&&t.path.uasg&&!t.path.uasg.short));
const rivals=fleet.filter(t=>t.route.id==='TM40'&&t.path.uasg);
for(const southbound of [false,true]){
const opposing=rivals.find(t=>!!t.path.uasg.short!==southbound);
for(const aged of [false,true])for(const reverse of [false,true]){
 const order=[...through,opposing];
 fleet.splice(0,fleet.length,...(reverse?order.reverse():order));
 for(const [i,t] of through.entries()){
  const u=t.path.uasg;
  const dir=southbound?u.sign:-u.sign;
  const entry=u.origin+u.sign*(southbound?u.low:u.high);
  Object.assign(t,{s:entry-dir*(1.4*i-(aged ? .01 : 0)),dir,dwell:0,parked:false,uasgArrival:null,uasgFollower:false});
 }
 const v=opposing.path.uasg,dir=southbound?-v.sign:v.sign;
 const entry=v.origin+v.sign*(southbound?v.high:v.low);
 Object.assign(opposing,{s:entry-dir*(aged ? .2 : .41),dir,dwell:0,parked:false,uasgArrival:aged?-30:null});
 const admitted=[];
 for(let step=0;step<3300;step++){
  Trams.update(.05);
  const rows=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
  for(const [j,p] of rows.entries())for(const q of rows.slice(j+1))
    assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.005),'overlap at '+step+' '+p.id+' '+q.id);
  for(const t of order){
   const u=t.path.uasg,at=(t.s-u.origin)*u.sign;
   if(at>u.low+.001&&at<u.high-.001&&!admitted.includes(t))admitted.push(t);
  }
  if(admitted.length===4)break;
 }
 assert.deepEqual(admitted.map(t=>t.id),(aged?[through[0],opposing,through[1],through[2]]:[through[0],through[1],opposing,through[2]]).map(t=>t.id));
}
}
`)(require('node:assert/strict'));
