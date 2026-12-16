'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
  const paths=Trams.routes.flatMap(route=>route.paths.filter(p=>p.northCrossing).map(path=>({route,path})));
  const east=paths.filter(q=>q.path.northCrossing.arm==='east-west');
  const north=paths.filter(q=>q.path.northCrossing.short);
  assert.deepEqual([...new Set(east.map(q=>q.route.id))].sort(),['TM20','TM22','TM56']);
  assert.deepEqual([...new Set(north.map(q=>q.route.id))].sort(),['TM33','TM34','TM55']);
  function samples(path,dir){
    const block=path.northCrossing,rows=[];
    const lo=Math.max(path.serviceStart??path.startS??0,block.origin-4.5);
    const hi=Math.min(path.endS??path.len,block.origin+4.5);
    for(let i=0;i<=Math.ceil((hi-lo)/.04);i++){
      const s=Math.min(hi,lo+i*.04),p=Trams.__pointAt(path,s,dir);
      const at=(s-block.origin)*block.sign;
      rows.push({x:p.x,y:p.y,ang:Math.atan2(p.dy*dir,p.dx*dir),
        s,dir,inside:at>block.low+1e-8&&at<block.high-1e-8});
    }
    // Include each exact admission line, not just the sampled grid.
    for(const at of [block.low,block.high]){
      const s=block.origin+at*block.sign;
      if(s<lo||s>hi)continue;
      const p=Trams.__pointAt(path,s,dir);
      rows.push({x:p.x,y:p.y,ang:Math.atan2(p.dy*dir,p.dx*dir),s,dir,inside:false});
    }
    return rows;
  }
  let contacts=0,comparisons=0;
  for(const a of east)for(const b of north)for(const da of [-1,1])for(const db of [-1,1]){
    for(const p of samples(a.path,da))for(const q of samples(b.path,db)){
      if(Math.hypot(p.x-q.x,p.y-q.y)>1.65)continue;
      comparisons++;
      if(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.06))continue;
      contacts++;
      assert(p.inside&&q.inside,'unprotected crossing sweep '+JSON.stringify({a:a.route.id,b:b.route.id,p,q}));
    }
  }
  assert(contacts>100&&comparisons>contacts);
  console.log('Northern crossing sweep:',{paths:paths.length,comparisons,contacts});
  const fleet=Trams.__fleet();
  const e=fleet.find(t=>t.id==='tram:sim:TM22:0:1');
  const n=fleet.find(t=>t.id==='tram:sim:TM55:0:1');
  assert(e&&n);
  fleet.splice(0,fleet.length,e,n);
  const a=e.path.northCrossing,b=n.path.northCrossing;
  const setup=(tr,s,dir)=>Object.assign(tr,{s,dir,dwell:0,at:null,parked:false,finishing:false,
    speed:.402,travelDistance:0,clearanceBlocked:false,northCrossingArrival:null});
  const state=(tr)=>{const p=Trams.__pointAt(tr.path,tr.s,tr.dir);return {...p,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)};};
  for(const first of ['east','north','simultaneous']){
    setup(e,a.origin+a.sign*(first==='east'?.6:a.high+.1),-a.sign);
    setup(n,b.origin+(first==='north'?-1.7:b.low-.1),1);
    let waited=false,turned=false;
    for(let i=0;i<1800;i++){
      Trams.update(.05);
      const p=state(e),q=state(n);
      assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.06),
        first+' incompatible trams overlapped at step '+i);
      for(const [tr,other] of [[e,n],[n,e]]){
        if(tr.clearanceReason==='rail-junction'){
          assert.equal(tr.junctionOwner,other.id);
          assert(!tr.yieldingTo);
        }else assert(!tr.junctionOwner);
      }
      waited||=e.clearanceBlocked||n.clearanceBlocked;
      turned||=n.dir<0;
      if(turned&&(n.s-b.origin)<b.low-.2&&(e.s-a.origin)*a.sign<a.low-.2)break;
    }
    assert(waited,first+' did not exercise a blocked approach');
    assert(turned&&n.s-b.origin<b.low-.2&&(e.s-a.origin)*a.sign<a.low-.2,
      first+' failed to release crossing after cab change');
  }
  console.log('Northern crossing admission, priority and terminal release passed');
`)(assert);
