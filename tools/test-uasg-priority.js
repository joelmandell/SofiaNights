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

// A long-waiting northbound cab may follow a returning short working.
// A dwelling cab or an older southbound request keeps the gate closed.
for(const reverse of [false,true])for(const scenario of ['follow','older','dwell','taper']){
  new Function('assert','reverse','scenario',prefix+code+`
  const fleet=Trams.__fleet();
  const short=fleet.find(t=>t.path.uasg?.short);
  const [following,opposing]=['TM33','TM24'].map(id=>fleet.find(t=>t.route.id===id&&t.path.uasg&&!t.path.uasg.short));
  const order=[short,following,opposing];
  fleet.splice(0,fleet.length,...(reverse?order.reverse():order));
  function position(t,at,direction,arrival){
    const u=t.path.uasg;
    Object.assign(t,{s:u.origin+u.sign*at,dir:direction*u.sign,uasgArrival:arrival,parked:false,dwell:0});
  }
  position(short,scenario==='taper'?-2:-3,-1,-80);
  position(following,following.path.uasg.high,-1,-50);
  position(opposing,opposing.path.uasg.low,1,scenario==='older'?-60:-10);
  if(scenario==='dwell')short.dwell=1;
  const start=following.s;
  Trams.update(.05);
  assert.equal(following.s!==start,scenario==='follow',scenario);
  assert.equal(opposing.railSection,'uasg');
  if(scenario==='follow'){
    for(let i=0;i<1800;i++){
      Trams.update(.05);
      const rows=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
      for(const [j,p] of rows.entries())for(const q of rows.slice(j+1))
        assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.005),'turnback pair contact at '+i);
    }
    const u=opposing.path.uasg;
    assert((opposing.s-u.origin)*u.sign>u.low,'opposing queue never released');
  }
  `)(require('node:assert/strict'),reverse,scenario);
}

// TM58 reached the TM24 queue before the opposing TM23 request. The
// short service and TM24 must leave room for one another before the
// two through cabs can share the section. A third cab must wait its turn.
for(const reverse of [false,true])for(const older of [false,true]){
  new Function('assert','reverse','older',prefix+code+`
  const fleet=Trams.__fleet();
  const [short,head,second,third,opposing]=['TM58:1:0','TM24:0:1','TM58:0:1','TM23:0:1','TM23:1:0']
    .map(id=>fleet.find(t=>t.id==='tram:sim:'+id));
  const order=[short,head,second,third,opposing];
  fleet.splice(0,fleet.length,...(reverse?order.slice().reverse():order));
  function position(t,at,direction,arrival=null){
    const u=t.path.uasg;
    Object.assign(t,{s:u.origin+u.sign*at,dir:direction*u.sign,uasgArrival:arrival,parked:false,dwell:0});
  }
  position(short,-3,-1,-60);
  short.dwell=3;
  for(const [i,t] of [head,second,third].entries())position(t,t.path.uasg.high+i*1.35,-1,i?null:-46);
  position(opposing,opposing.path.uasg.low-(older?0:.85),1,older?-5:null);
  const entered=[];
  for(let i=0;i<2300;i++){
    Trams.update(.05);
    const inside=order.filter(t=>{
      const u=t.path.uasg,d=(t.s-u.origin)*u.sign;
      return d>u.low+1e-8&&d<u.high-1e-8;
    });
    assert(inside.length<=2,'third simultaneous admission');
    if(inside.includes(short))assert(!inside.includes(second),'second admitted while turning cab still inside');
    for(const t of inside)if(!entered.includes(t))entered.push(t);
    const rows=Trams.list().map(p=>({...p,ang:Math.atan2(p.dy,p.dx)}));
    for(const [j,p] of rows.entries())for(const q of rows.slice(j+1))
      assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.005),'handoff contact at '+i+' '+p.id+' '+q.id);
    if(entered.length===4)break;
  }
  assert.deepEqual(entered.map(t=>t.id),(older?[short,head,opposing,second]:[short,head,second,opposing]).map(t=>t.id));
  `)(require('node:assert/strict'),reverse,older);
}
