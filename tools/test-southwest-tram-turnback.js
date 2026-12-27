'use strict';
// The southwestern map edge clips seven source paths onto the same
// taper. Protect actual opposing bodies through the cab change, rather
// than treating every directional rail as a separated through line.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+'let TransitCalendar;\n'+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.splice(0);Drivers.buses.length=0;Drivers.__indexVehicles();
const tip=(p,q)=>p[1]===96&&p[0]>=1.8&&p[0]<=2.3&&
  (q[0]===7&&q[1]===89||q[0]===7.25&&q[1]===89.25);
const templates=Trams.__fleet().slice(),rows=[];
for(const r of Trams.routes)for(const p of r.paths){
  const first=tip(p.pts[0],p.pts[1]),last=tip(p.pts.at(-1),p.pts.at(-2));
  if(!first&&!last)continue;
  const away=first?1:-1,origin=first?0:p.len;
  rows.push({r,p,away,origin,src:templates.find(t=>t.path===p)});
}
assert.equal(rows.length,7);
const d=(a,row)=>(a.s-row.origin)*row.away;
const pose=a=>{const p=Trams.__pointAt(a.path,a.s,a.dir);
  return {x:p.x,y:p.y,ang:Math.atan2(p.dy*a.dir,p.dx*a.dir)}};
const car=(row,id,dist,out,speed=.42,parked=false)=>({...row.src,
  id,vehicleId:id,route:row.r,path:row.p,s:row.origin+row.away*dist,
  dir:out?row.away:-row.away,bodySign:1,speed,parked,finishing:false,
  dwell:0,at:null,blockedSeconds:0,clearanceBlocked:false,clearanceReason:null,
  junctionOwner:null,railSection:null,queueLeader:null,travelDistance:0,
  southEndArrival:null,westEndArrival:null,eastEndArrival:null,retryAt:0,sweepFrom:null});
const fleet=Trams.__fleet();
assert(templates.filter(t=>{const row=rows.find(q=>q.p===t.path);return row&&d(t,row)<3.30}).length<=1,
  'initial seed admitted two trams into the taper');
let pairs=0,steps=0,geometric=0,marginHits=0;
const cached=rows.map(row=>({row,out:Array.from({length:401},(_,k)=>pose(car(row,'p',k*.02,true))),
  inbound:Array.from({length:401},(_,k)=>pose(car(row,'p',k*.02,false)))}));
for(const a of cached)for(const b of cached){
  for(let i=0;i<a.out.length;i++)for(let j=0;j<b.inbound.length;j++){
    if(i*.02<3.30&&j*.02<3.30)continue;
    const p=a.out[i],q=b.inbound[j];
    if(Math.hypot(p.x-q.x,p.y-q.y)>1.4)continue;
    geometric++;
    if(Drivers.__vehicleFootprintsOverlap('tram',p,'tram',q,.025))marginHits++;
  }
}
assert.equal(marginHits,0,'held body overlaps an opposing sweep outside the measured block');
for(const a of rows)for(const b of rows){
  const A=car(a,'out',.2,true,.378),B=car(b,'in',3.65,false,.426);
  fleet.splice(0,fleet.length,A,B);
  let waited=false,entered=false,turned=false;
  for(let i=0;i<1600;i++){
    Trams.update(.05);steps++;
    assert(!A.parked&&!B.parked,'traffic disappeared');
    assert(!Drivers.__vehicleFootprintsOverlap('tram',pose(A),'tram',pose(B),0),
      'opposing physical body contact: '+a.r.id+'/'+b.r.id+' at '+i);
    if(B.railSection==='southEnd'&&B.clearanceBlocked)waited=true;
    if(d(B,b)<3.29&&!entered){entered=true;assert(d(A,a)>=3.30-1e-8,'entered before outbound rear cleared');}
    turned ||= B.dir===b.away;
    if(turned&&d(B,b)>4){assert(waited&&entered);break;}
    if(i===1599)assert.fail('could not complete cab reversal safely');
  }
  pairs++;
}
// Existing parallel lanes outside the conflicting taper are unmodified.
const a=rows[0],b=rows[5],A=car(a,'parallel-out',6,true),B=car(b,'parallel-in',5,false);
fleet.splice(0,fleet.length,A,B);Trams.update(.05);
assert(d(A,a)>6&&d(B,b)<5,'separated through movements should not be serialized');
assert(A.railSection!=='southEnd'&&B.railSection!=='southEnd');
// The actual parked scheduler must not admit another cab into the
// block until the outbound cab has cleared the measured envelope.
const P=car(a,'departing',1,true),Q=car(b,'parked',0,true,.42,true);
fleet.splice(0,fleet.length,P,Q);
TransitCalendar={stamp:'fixture',allocate:f=>new Set(f)};
for(let i=0;i<500;i++){
  Trams.update(.05);
  if(!Q.parked){assert(d(P,a)>=3.30-1e-8,'parked admission bypassed the occupied block');
    assert(!Drivers.__vehicleFootprintsOverlap('tram',pose(P),'tram',pose(Q),0));break;}
  if(i===499)assert.fail('parked departure did not resume');
}
console.log('Southwestern clipped turnback measured exclusion',{pairs,steps,geometric,marginHits});
`)(require('node:assert/strict'));
