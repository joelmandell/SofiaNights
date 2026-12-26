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
`)(require('node:assert/strict'));
