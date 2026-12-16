'use strict';
// Stage both opposing movements at the TM25 loop. Use path coordinates
// independently of the reservation limits to reproduce the collision.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__fleet:()=>fleet,','__loopRequest:loopRequest, __fleet:()=>fleet,')+`
const fleet=Trams.__fleet();
const a=fleet.find(t=>t.id==='tram:sim:TM25:reverse');
const b=fleet.find(t=>t.id==='tram:sim:TM24:0:1');
assert(a&&b);
fleet.splice(0,fleet.length,a,b);
const origin=(tr,x,y)=>tr.path.cum[tr.path.pts.findIndex(p=>p[0]===x&&p[1]===y)];
const ca=origin(a,18.25,39),cb=origin(b,19.25,38.75);
const setup=(tr,s,dir)=>Object.assign(tr,{s,dir,dwell:0,at:null,parked:false,finishing:false,
  speed:.402,travelDistance:0,clearanceBlocked:false,loopArrival:null});
function pose(tr){
 const p=Trams.__pointAt(tr.path,tr.s,tr.dir);
 return {...p,ang:Math.atan2(p.dy*tr.dir,p.dx*tr.dir)};
}
// Include both through alignments and TM55's shorter chord.
// Verify that every physical conflict is inside both reservations.
const paths=Trams.routes.flatMap(r=>r.paths.filter(p=>p.loopCrossing?.arm==='straight')
 .map(path=>({id:r.id,path})));
assert.deepEqual([...new Set(paths.map(q=>q.id))].sort(),['TM23','TM24','TM33','TM40','TM55','TM58']);
let contacts=0;
function sweep(path,dir){
 const {origin,sign}=path.loopCrossing,rows=[];
 for(let i=-125;i<=125;i++){
  const s=origin+sign*i*.04;
  const p=pose({path,s,dir});
  rows.push({...p,request:Trams.__loopRequest({path,s,dir})});
 }
 return rows;
}
for(const dir of [-1,1]){
 const curve=sweep(a.path,dir);
 for(const {path,id} of paths){
  const through=sweep(path,-dir*path.loopCrossing.sign);
  for(const p of curve)for(const q of through){
   if(Math.hypot(p.x-q.x,p.y-q.y)>1.65||
      !VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.06))continue;
   contacts++;
   assert(p.request?.room<0&&q.request?.room<0&&p.request.group===q.request.group,
    id+' unprotected turnout '+dir);
  }
 }
}
assert(contacts>100);
console.log('Protected opposing turnout samples',contacts);
for(const dir of [1,-1])for(const first of ['curve','through','both']){
 const forward=dir===1;
 setup(a,ca+(first==='curve'?0:forward?-.7:1.8),dir);
 setup(b,cb-(first==='through'?-.7:forward?.85:-4.5),dir);
 let waited=false,clear=false;
 for(let i=0;i<800;i++){
  Trams.update(.05);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',pose(a),'tram',pose(b),.06),
    'TM25 contact '+[dir,first,i]);
  if(a.clearanceReason==='rail-junction'||b.clearanceReason==='rail-junction')waited=true;
  if((a.s-ca)*dir>(forward?1.7:3.2)&&(b.s-cb)*dir>(forward?2:1)){clear=true;break;}
 }
 assert(waited&&clear,'missing hold or release '+[dir,first,waited,clear]);
}
console.log('TM25 loop opposing approaches cleared');
`)(assert);
