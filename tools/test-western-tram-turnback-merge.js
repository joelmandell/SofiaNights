'use strict';
// Regression for western tip variants and the separate y39 merge.
// Real fitted routes, 50ms updates; no actor retirement or timeout.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+'let TransitCalendar;\n'+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Drivers.fleet.splice(0);Drivers.buses.length=0;Drivers.__indexVehicles();
const rows=[],templates=Trams.__fleet().slice();
for(const r of Trams.routes)for(const p of r.paths){
 const a=p.pts[0],b=p.pts.at(-1),first=a[0]===0&&a[1]===26,last=b[0]===0&&b[1]===25.75;
 if(first||last)rows.push({r,p,away:first?1:-1,origin:first?0:p.len,src:templates.find(t=>t.path===p)});
}
assert.equal(rows.length,8);
assert.ok(rows.every(q=>q.p.westEnd?.low===-4.65&&q.p.westEnd.sign===-q.away),'both physical tip approaches must use the measured block');
const d=(a,row)=>(a.s-row.origin)*row.away;
const pose=a=>{const p=Trams.__pointAt(a.path,a.s,a.dir);return {x:p.x,y:p.y,ang:Math.atan2(p.dy*a.dir,p.dx*a.dir)}};
const car=(row,id,dist,out,speed=.42,parked=false)=>({...row.src,id,vehicleId:id,route:row.r,path:row.p,s:row.origin+row.away*dist,dir:out?row.away:-row.away,bodySign:1,speed,parked,finishing:false,dwell:0,at:null,blockedSeconds:0,clearanceBlocked:false,clearanceReason:null,junctionOwner:null,railSection:null,queueLeader:null,travelDistance:0,westEndArrival:null,westernArrival:null,southEndArrival:null,eastEndArrival:null,retryAt:0,sweepFrom:null});
const fleet=Trams.__fleet();
assert.equal(templates.filter(t=>{const row=rows.find(q=>q.p===t.path);return row&&!t.parked&&d(t,row)<4.65}).length<=1,true,'seed conflict');
// On all actual fitted paths, no opposing swept body overlaps a
// staged body outside the existing 4.65 tile exclusive envelope.
const cached=rows.map(row=>({row,out:Array.from({length:301},(_,i)=>pose(car(row,'p',i*.025,true))),
 inbound:Array.from({length:301},(_,i)=>pose(car(row,'p',i*.025,false)))}));
let geometryChecks=0;
for(const a of cached)for(const b of cached)for(let i=0;i<a.out.length;i++)for(let j=0;j<b.inbound.length;j++){
 if(i*.025<4.65&&j*.025<4.65)continue;
 const p=a.out[i],q=b.inbound[j];
 if(Math.hypot(p.x-q.x,p.y-q.y)>1.65)continue;
 geometryChecks++;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.025),'opposing sweep beyond measured tip envelope');
}
console.log('geometry',{geometryChecks});
let pairs=0,steps=0;
for(const a of rows)for(const b of rows)for(const out of [true,false]){
 const A=car(a,'first',out?.2:2,out,.378),B=car(b,'second',4.95,false,.426);
 fleet.splice(0,fleet.length,A,B);
 let waited=false,entered=false,turned=false;
 for(let i=0;i<1800;i++){
   Trams.update(.05);steps++;
   assert(!A.parked&&!B.parked,'actor disappeared');
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(A),'tram',pose(B),0),'tip overlap '+a.r.id+'/'+b.r.id+'/'+out+' '+i);
   if(B.railSection==='westEnd'&&B.clearanceBlocked)waited=true;
   if(d(B,b)<4.65-1e-8&&!entered){entered=true;assert(d(A,a)>=4.65-1e-8,'entered before first exited');}
   turned ||= B.dir===b.away;
   if(turned&&d(B,b)>5.3){assert(waited&&entered);break;}
   if(i===1799)assert.fail('tip did not clear '+a.r.id+'/'+b.r.id+'/'+out);
 }
 pairs++;
}
console.log('tip',{pairs,steps});
const Arow=rows.find(q=>q.src.id.includes('TM58:0')),Brow=rows.find(q=>q.src.id.includes('TM58:1'));
const A=car(Arow,'merge-follower',Arow.p.len-89.55,false,.402),B=car(Brow,'merge-leader',17.53,false,.426);
fleet.splice(0,fleet.length,A,B);
assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(A),'tram',pose(B),0),'merge fixture starts overlapping');
let held=false;
for(let i=0;i<200;i++){
 Trams.update(.05);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(A),'tram',pose(B),0),'merge overlap '+i);
 if(A.queueLeader===B.id&&A.clearanceBlocked)held=true;
}
assert(held,'measured follower did not yield');
assert(A.travelDistance>2&&B.travelDistance>2,'merge pair did not progress');
console.log('merge',{held,a:A.travelDistance,b:B.travelDistance});

for(const [a,b,at,gap] of [[Arow,Brow,7.5,1.35],[Brow,Arow,7.6,1.30]]){
 const dist=(row,t)=>(row.p.western.origin+t*row.p.western.sign-row.origin)*row.away;
 const C=car(a,'south-follower',dist(a,at),true,.426),D=car(b,'south-leader',dist(b,at+gap),true,.378);
 fleet.splice(0,fleet.length,C,D);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(C),'tram',pose(D),0),'south fixture invalid');
 let yielded=false;
 for(let i=0;i<200;i++){
  Trams.update(.05);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(C),'tram',pose(D),0),'south overlap '+i);
  yielded ||= C.queueLeader===D.id&&C.clearanceBlocked;
 }
 assert(yielded&&C.travelDistance>2&&D.travelDistance>2,'south merge failed to clear');
 console.log('south merge',{a:a.src.id,b:b.src.id,yielded,c:C.travelDistance,d:D.travelDistance});
}

const F=car(Arow,'ordinary-follower',6,true,.378),L=car(Brow,'ordinary-leader',8,true,.426);
fleet.splice(0,fleet.length,F,L);Trams.update(.05);
assert(F.travelDistance>0&&L.travelDistance>0,'ordinary separated motion changed');
assert(F.railSection!=='westEnd'&&L.railSection!=='westEnd');
const P=car(Arow,'departing',1,true),Q=car(Brow,'parked',0,true,.42,true);
fleet.splice(0,fleet.length,P,Q);
TransitCalendar={stamp:'fixture',allocate:f=>new Set(f)};
for(let i=0;i<600;i++){
 Trams.update(.05);
 if(!Q.parked){
   assert(d(P,Arow)>=4.65-1e-8,'parked admission bypassed occupied west tip');
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(P),'tram',pose(Q),0),'parked admission overlap');break;
 }
 if(i===599)assert.fail('parked departure did not resume');
}
console.log('ordinary and parked admission controls passed');
`)(require('node:assert/strict'));
