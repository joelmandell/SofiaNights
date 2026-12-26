'use strict';
// Measured regressions from the three-seed calendar run and the full
// offline night fleet. Test swept paths against the actual stop lines.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),c=Drivers.fleet[0],trams=Trams.__fleet();
const classes=['taxi','police','hatch','sedan','van','semi'];
const edge=(way,direction='forward')=>g.edges.find(e=>e.sourceWayId===String(way)&&e.direction===direction);
const bus=id=>Drivers.buses.find(b=>b.r.id===id);
const at=(b,x,y)=>{
 const event=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===x&&q.node.y===y);
 return Drivers.placeBus({...b,s:event.s-VehicleGeometry.size(b.kind).l-event.setback,dir:1,bay:0});
};
const n2=bus('N2:shape:9rgxig'),n3=bus('N3:shape:1lj7qm'),red=at(n2,27.81,27.07);
let checked=0;
for(let i=0;i<620;i++){
 const p=Drivers.placeBus({...n3,s:29+i*.005,bay:0,dir:1});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(n2.kind,red,n3.kind,p,.008),'N3 clipped N2 at '+i);
 checked++;
}
const trolley=bus('1:shape:5rnulw'),waiting=at(trolley,68.66,47.38);
for(const [a,b,opposing] of [
 [edge(15362903),edge(1429173844,'reverse'),edge(1429173844)],
 [edge(668557311),edge(658247782),edge(1167966916)],
 [edge(53562668,'reverse').a.incoming.find(a=>a.sourceWayId==='28107587'),edge(53562668,'reverse'),null]
]){
 assert(a.b===b.a,a.id+' to '+b.id);
 const queue=opposing?classes.map(kind=>{
  const off=g.laneOffset(opposing,0,kind).off,next=opposing.b.out[0];
  const s=opposing.len-g.entryStopLine(opposing,next,VehicleGeometry.size(kind).l);
  assert(s>=0);
  return [kind,Drivers.place({e:opposing,lane:0,next,off,s,kind})];
 }):[[trolley.kind,waiting]];
 for(const kind of classes)for(let lane=0;lane<a.lanes;lane++){
  if(!g.legalTurn(a,b,kind))continue;
  const off=g.laneOffset(a,lane,kind).off,out=g.laneOffset(b,lane,kind);
  for(let i=-70;i<=80;i++){
   const d=i*.01;
   const p=Drivers.place(i<0?{e:a,next:b,kind,lane,off,s:a.len+d}:
      {e:b,prev:a,kind,lane:out.idx,prevOff:off,off:out.off,s:d});
   for(const [type,stop] of queue){
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,type,stop,.015),a.id+' '+kind+' vs '+type+' at '+d);
    checked++;
   }
  }
 }
}
const north=edge(1198095905);
assert.equal(north.lanes,1);
for(const kind of classes)assert.equal(g.laneOffset(north,0,kind).off,.26);
// The double feeder to the TM32 turnback queues beside the southbound
// lane. Check both queue lines while the trailer clears the median.
const feeder=edge(267650890),turn=north.b.out.find(o=>o.sourceWayId==='936872679');
assert(turn&&feeder.lanes===2&&feeder.b===north.b);
for(let lane=0;lane<feeder.lanes;lane++)for(const dest of feeder.b.out)for(const kind of classes){
 const line=g.entryStopLine(feeder,dest,VehicleGeometry.size(kind).l);
 const q=Drivers.place({kind,e:feeder,next:dest,s:feeder.len-line,lane,off:g.laneOffset(feeder,lane,kind).off});
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 for(let sample=0;sample<=100;sample++){
  const p=Drivers.place({kind:'semi',e:north,next:turn,lane:0,s:north.len*sample/100,off:g.laneOffset(north,0,'semi').off});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,'semi',p,.025),'TM32 '+kind+' '+lane+' '+dest.id+' '+sample);
  checked++;
 }
}
const e=edge(672925846),next=edge(288281160),exit=edge(267646678);
assert(e.b===next.a&&next.b===exit.a);
const tram=trams.find(t=>t.id==='tram:sim:TM22:1:0');
trams.splice(0,Infinity,tram);Drivers.buses.length=0;Drivers.fleet.splice(1);
Object.assign(tram,{s:104.4,dir:1,bodySign:1,dwell:0,speed:.426,parked:false});
const kind='police',v=.56;
Object.assign(c,{kind,e,next,prev:null,parking:null,chosen:true,routeEdges:[next,exit],s:e.len-.64,
 lane:0,off:g.laneOffset(e,0,kind).off,v,speed:v,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:198},nearPeds:()=>[],networkTrams:[]};
let waited=false,returned=false;
for(let i=0;i<1280&&c.e!==exit;i++){
 Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);R.g.vt+=.05;
 const t=R.networkTrams[0],p=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...t,ang:Math.atan2(t.dy,t.dx)},0),'TM22 at '+i);
 assert(!c.retiring);
 returned||=tram.dir===-1&&tram.s<104;
 waited||=c.waitReason==='tram'||c.waitReason==='junction'||c.waitReason==='signal';
}
assert(waited&&c.e===exit&&returned,'both vehicles must clear Pirotska '+c.e.id+' '+tram.s+' '+c.waitReason);
console.log('N2/N3, Pirotska and opposing stop lines passed',checked);
`)(require('node:assert/strict'));
