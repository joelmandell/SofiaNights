'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id===id);
const kinds=['hatch','sedan','van','semi','taxi','police'];
const byKind=(e,lane,kind)=>g.laneOffset(e,lane,kind);
const edges=(ids)=>ids.map(id=>{const e=find('osm:'+id+':forward');assert(e,id);return e;});
const [lev,turn,outA,outB]=edges(['19790306:segment:2','1289683093:segment:0','541620980:segment:0','258888366:segment:0']);
assert(turn.b===lev.b&&lev.b===outA.a&&turn.b===outB.a);
function samples(e,exits){
 const rows=[];
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  const lane=byKind(e,l,kind);
  for(const next of exits){
   if(!g.legalTurn(e,next,kind))continue;
   const after=byKind(next,lane.idx,kind);
   const prevs=[null,...e.a.incoming.filter(p=>g.legalTurn(p,e,kind))];
   for(const prev of prevs){
    const prevOff=prev&&byKind(prev,lane.idx,kind).off;
    for(let i=0;i<=Math.ceil(Math.min(e.len,1.3)/.025);i++){
     const s=Math.max(0,e.len-i*.025);
     rows.push({kind,p:Drivers.place({kind,e,next,s,off:lane.off,lane:lane.idx,prev,prevOff})});
    }
   }
   for(let i=0;i<=Math.ceil(Math.min(next.len,.85)/.025);i++){
    const s=Math.min(next.len,i*.025);
    rows.push({kind,p:Drivers.place({kind,e:next,s,off:after.off,lane:after.idx,prev:e,prevOff:lane.off})});
   }
  }
 }
 return rows;
}
const moving=samples(turn,[outA,outB]);
const oldVan=Drivers.place({kind:'van',e:lev,next:outA,s:5.845388888746227,off:byKind(lev,0,'van').off,lane:0});
assert(moving.some(q=>q.kind==='semi'&&VehicleGeometry.vehicleFootprintsOverlap('van',oldVan,'semi',q.p)),'historical collision not reproduced');
let checks=0,waiting=0;
for(const kind of kinds)for(let l=0;l<lev.lanes;l++){
 const body=VehicleGeometry.size(kind).l,lane=byKind(lev,l,kind);
 for(const next of lev.b.out){
  if(!g.legalTurn(lev,next,kind))continue;
  const line=g.entryStopLine(lev,next,body);
  assert.equal(line,body+.66,'incorrect Levski setback');
  const pose=Drivers.place({kind,e:lev,next,s:lev.len-line,off:lane.off,lane:lane.idx});
  assert(VehicleGeometry.roadClear(kind,pose.x,pose.y,pose.ang),'waiting vehicle outside road');
  for(const q of moving){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,pose,q.kind,q.p,.025),'Levski swept overlap '+kind+' '+l+' '+next.id);
   checks++;
  }
  waiting++;
 }
}
assert(waiting>=18&&checks>14000);
console.log('Levski swept stop-line clearance passed',{checks,waiting,moving:moving.length});
`)(assert);
