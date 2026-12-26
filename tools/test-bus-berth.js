'use strict';
// The same mapped stop can belong to several services. Resolve their
// claims before either vehicle advances, independent of array order.
const {prefix,code}=require('./traffic-fixture-harness');
const hooks=code.replace('__busRoutes:()=>busRoutes,',
 '__blockedBayShift:blockedBayShift,__platformApproaches:platformApproaches,__busRoutes:()=>busRoutes,');
new Function('assert',prefix+hooks+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const routes=Drivers.__busRoutes();
const buses=['1:shape:pun1sw','2:shape:c9niww','3:shape:1740t4b']
 .map(id=>Drivers.buses.find(b=>b.r.id===id));
const stop=b=>b.r.stops.find(s=>s.nodeId===1509496700);
const isolated={g:{vt:0},networkTrams:[],peds:[],nearPeds:()=>[]};
const visits=[];
for(const reverse of [false,true]){
 for(const [i,b] of buses.entries()){
  const st=stop(b);
  Object.assign(b,{s:st.s-.16-i*.8,bay:0,wait:0,doorOpen:0,stop:-1,
   layover:0,retired:false,stopProfileSpeed:.5,v:.5,passengers:[]});
 }
 Drivers.buses.splice(0,Infinity,...(reverse?buses.slice().reverse():buses));
 let queued=0,open=[];
 for(let step=0;step<220;step++){
  isolated.g.vt=step*.05;
  Drivers.__tickOfflineBus(.05,isolated);
  const served=buses.filter(b=>b.doorOpen>0);
  assert(served.length<=1,'two coaches opened at one platform');
  if(served.length){
   const b=served[0];
   assert.equal(b.s,stop(b).s);assert.equal(b.stopProfileSpeed,0);
   assert.equal(b.berthOwnerId,b.id);assert.equal(b.berthNodeId,stop(b).nodeId);
   if(open.at(-1)!==b.id)open.push(b.id);
  }
  for(const [i,b] of buses.entries()){
   const p=Drivers.placeBus(b);
   assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
   if(b.berthOwnerId&&b.berthOwnerId!==b.id){
    queued++;
    assert.equal(b.doorOpen,0);
    assert(b.s<=stop(b).s-.745+1e-8);
   }
   for(const other of buses.slice(i+1)){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,other.kind,Drivers.placeBus(other),0));
   }
  }
  if(open.length===3&&buses.every(b=>b.s>stop(b).s+.2))break;
 }
 assert.deepEqual(open,buses.map(b=>b.id));
 assert(queued>0);visits.push(open);
}
assert.deepEqual(...visits);
// Equal-distance contenders choose by ID, never by insertion order.
// Isolate this admission query from physical movement.
for(const b of buses)b.s=stop(b).s-.45;
Drivers.__platformApproaches(new Set());
assert(buses.every(b=>b.berthOwnerId===buses[0].id));
Drivers.__platformApproaches(new Set([buses[0].id]));
assert.equal(buses[0].berthOwnerId,null);
assert.equal(buses[1].berthOwnerId,buses[1].id);
assert.equal(buses[2].berthOwnerId,buses[1].id);
const b=buses[0],other=buses[1];
Drivers.buses.splice(0,Infinity,b,other);
// Two occurrences with one name but different platform IDs never conflict.
const old=other.r,platform=stop(other);
other.r={...old,stops:[{...platform,nodeId:123456}]};
Drivers.__platformApproaches(new Set());
assert.equal(other.berthOwnerId,other.id);
// A separate opposite carriageway, even with a shared marker, is independent.
other.r={...old,pts:[[72,79],[75,79]],cum:[0,3],len:3,lights:[],stops:[{...platform,s:1}]};
other.s=.55;
Drivers.__platformApproaches(new Set());
assert.equal(other.berthOwnerId,other.id);other.r=old;
Drivers.buses.splice(0,Infinity,b);Drivers.__indexVehicles();
// Use a genuine wide approach with room for a nominal kerb movement.
const approach=routes.flatMap(r=>r.stops.map(st=>({r,st}))).find(({r,st})=>{
 if(st.s<1||st.s>r.len-1||r.kind!=='bus')return false;
 const a=Drivers.placeBus({r,kind:r.kind,s:st.s-.5,bay:0});
 const z=Drivers.placeBus({r,kind:r.kind,s:st.s-.5,bay:1});
 return !a.underground&&Math.hypot(a.x-z.x,a.y-z.y)>.08&&RailGeometry.nearest(a.x,a.y).d>1.5;
});
assert(approach);
Object.assign(b,{r:approach.r,kind:approach.r.kind,s:approach.st.s-.5,bay:0,stop:-1});
Drivers.__indexVehicles();
const p=Drivers.placeBus(b);
const side=d=>({x:p.x-p.uy*d,y:p.y+p.ux*d,dx:p.ux,dy:p.uy,ang:p.ang});
const blocked=scene=>Drivers.__blockedBayShift(b,1,false,scene);
assert(!blocked(isolated));
assert(blocked({...isolated,nearPeds:()=>[side(.22)]}),'walker in lateral sweep');
assert(blocked({...isolated,networkTrams:[side(.28)]}),'tram in lateral sweep');
const blocker={id:'blocked-bay'};
Drivers.__moveIndexedVehicle(blocker,'sedan',side(.21));
assert(blocked(isolated),'car in lateral sweep');
Drivers.__indexVehicles();
assert(!blocked(isolated),'removed car retained a stale claim');
const before=b.s;
for(let i=0;i<60&&!b.wait;i++)Drivers.__tickOfflineBus(.05,isolated);
assert.equal(b.s,approach.st.s);assert(b.s>before&&b.bay>.7);
// Sweep a nominal full lateral shift throughout every mapped approach.
// Check the actual front, centre and rear at their rail and kerb edges.
Drivers.buses.length=0;Drivers.__indexVehicles();
let stops=0,poses=0,rail=0,kerb=0;
for(const r of routes)for(const stop of r.stops){
 stops++;
 for(let i=0;i<=30;i++){
  const s=stop.s-.05*i;
  if(s<0)break;
  const coach={r,kind:r.kind,s,bay:0},p=Drivers.placeBus(coach),q=Drivers.placeBus({...coach,bay:1});
  if(p.underground)continue;
  const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
  if(d<1e-6)continue;
  poses++;
  const body=VehicleGeometry.size(coach.kind);
  let track=false,sidewalk=false;
  for(const a of [-body.l,0,body.l]){
   const x=p.x+p.ux*a,y=p.y+p.uy*a;
   track||=RailGeometry.crossings(x,y,dx/d,dy/d,d).some(hit=>hit.sine>.8);
   const u=x-p.uy*body.w,v=y+p.ux*body.w;
   sidewalk||=StreetGeometry.carriageway(u,v,.008)&&!StreetGeometry.carriageway(u+dx,v+dy,.008);
  }
  if(track||sidewalk){
   assert(Drivers.__blockedBayShift(coach,1,false,isolated),r.id+' '+stop.n+' at '+s);
   if(track)rail++;
   if(sidewalk)kerb++;
  }
 }
}
assert(stops>=265&&poses>6000&&rail>0&&kerb>0);
console.log({stops,poses,rail,kerb});
console.log('Shared berth, bounded queue, withdrawal and occupied lateral sweeps passed',visits[0]);
`)(require('node:assert/strict'));
