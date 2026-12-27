'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=id=>g.edges.find(q=>q.sourceWayId===id);
const arm=find('672349357'),link=find('258888784'),prev=find('96644678'),next=find('546579783');
assert(arm.b===next.a&&prev.b===link.a&&link.b===next.a);
function pose(e,kind,s,lane,from,to){
 return Drivers.place({e,kind,s,lane,off:g.laneOffset(e,lane,kind).off,next:to,
  prev:from,prevOff:from?g.laneOffset(from,lane,kind).off:0});
}
const sweep=[];
for(let j=-155;j<=155;j++){
 const s=j/100;
 sweep.push(s< -link.len?pose(prev,'semi',prev.len+link.len+s,0,null,link):
  s<0?pose(link,'semi',link.len+s,0,prev,next):pose(next,'semi',s,0,link,null));
}
for(const kind of ['semi','van','sedan','hatch','taxi','police'])for(let lane=0;lane<arm.lanes;lane++){
 const body=VehicleGeometry.size(kind).l;
 const hit=line=>{
  const p=pose(arm,kind,arm.len-line,lane,null,next);
  return sweep.some(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,'semi',q,.005));
 };
 assert(hit(body+.40662280398),'fixture must reproduce the former clearance conflict');
 const line=g.entryStopLine(arm,next,body);
 assert(line<arm.len&&!hit(line),kind+' obstructs westbound trailer from lane '+lane);
}
// The other queue faces a vehicle turning off the northbound median.
const median=find('258888366'),through=find('546579788');
const turning=[];
for(const kind of ['semi','van','sedan'])for(let lane=0;lane<median.lanes;lane++){
 for(let i=-38;i<=80;i++){
  const s=i/100;
  const p=s<0?pose(median,kind,median.len+s,lane,null,link):
   s<link.len?pose(link,kind,s,0,median,next):pose(next,kind,s-link.len,0,link,null);
  turning.push([kind,p]);
 }
}
for(const kind of ['semi','van','sedan','hatch','taxi','police'])for(let lane=0;lane<arm.lanes;lane++){
 const line=g.entryStopLine(arm,through,VehicleGeometry.size(kind).l);
 const p=pose(arm,kind,arm.len-line,lane,null,through);
 for(const [k,q] of turning)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,k,q,.015),
   kind+' through queue obstructs '+k+' from the median');
}
// Seed 0, car 116 had both claims but the nose of 79 prevented
// release, backing up TM22. Cover the full turn into the westbound
// lane and distinguish it from vehicles following the coach itself.
const coaches=[];
for(const r of Drivers.__busRoutes()){
 const event=Drivers.__busJunctionEvents(r).find(q=>q.node.x===70.04&&q.node.y===22.48&&q.dx<-.98);
 if(!event)continue;
 const waiting=gap=>Drivers.placeBus({r,kind:r.kind,s:event.s-VehicleGeometry.size(r.kind).l-gap,dir:1,bay:0});
 const p=waiting(event.setback);
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 coaches.push({r,p,old:waiting(.24),blocked:false});
}
assert.deepEqual(coaches.map(b=>b.r.num).sort(),['78','79']);
let checks=0;
for(const kind of ['semi','van','sedan','police','taxi','hatch'])for(let lane=0;lane<median.lanes;lane++){
 if(!g.legalTurn(median,link,kind)||!g.legalTurn(link,next,kind))continue;
 for(const [prev,e,out] of [[null,median,link],[median,link,next],[link,next,null]]){
  const activeLane=e===next?g.laneOffset(link,lane,kind).idx:lane;
  const off=g.laneOffset(e,activeLane,kind);
  for(let i=0;i<=400;i++){
   const s=e===median?e.len-Math.min(e.len,.6)*i/400:Math.min(e.len,.6)*i/400;
   const q=Drivers.place({e,kind,s,lane:off.idx,off:off.off,prev,prevOff:prev?g.laneOffset(prev,lane,kind).off:0,next:out});
   for(const b of coaches){
    if(kind==='semi'&&lane===0&&VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.r.kind,b.old,0))b.blocked=true;
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,q,b.r.kind,b.p,.025),'Opera queue conflict with '+b.r.id);
    checks++;
   }
  }
 }
}
assert(coaches.every(b=>b.blocked),'expected former physical overlap');
console.log('Opera median turn and westbound coach clearance',{checks});
`)(require('node:assert/strict'));
