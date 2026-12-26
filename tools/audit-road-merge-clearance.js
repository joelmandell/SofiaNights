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
const [long,short,merge]=edges(['22893228:segment:0','546580466:segment:0','1429173845:segment:0']);
assert(turn.b===lev.b&&lev.b===outA.a&&turn.b===outB.a);
assert(long.b===short.b&&short.b===merge.a);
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
function audit(name,e,exits,moving){
 const data=[];
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  const body=VehicleGeometry.size(kind).l,lane=byKind(e,l,kind);
  for(const next of exits){
   if(!g.legalTurn(e,next,kind))continue;
   const nominal=g.entryStopLine(e,next,body);
   const pose=remain=>Drivers.place({kind,e,next,s:e.len-remain,off:lane.off,lane:lane.idx});
   const conflicts=p=>moving.filter(q=>VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.025)).length;
   const baseline=pose(nominal),baselineCollisions=conflicts(baseline);
   let safe=null;
   for(let i=0;i<=100;i++){
    const remain=nominal+i*.01;if(remain>e.len-.02)break;
    const p=pose(remain);
    if(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang)&&conflicts(p)===0){safe=remain;break;}
   }
   data.push({kind,lane:l,next:next.sourceWayId,nominal,body,baselineCollisions,safe,required:safe===null?null:safe-body});
  }
 }
 const max=data.some(d=>d.safe===null)?null:Math.max(...data.map(d=>d.required));
 console.log('AUDIT '+JSON.stringify({name,edge:e.id,len:e.len,lanes:e.lanes,node:[e.b.x,e.b.y],sweeps:moving.length,rows:data,max}));
 if(max!==null){
  const setback=Math.ceil((max+.025)*100)/100;
  let bad=0;
  for(const d of data){
   const lane=byKind(e,d.lane,d.kind),next=exits.find(q=>q.sourceWayId===d.next);
   const p=Drivers.place({kind:d.kind,e,next,s:e.len-d.body-setback,off:lane.off,lane:lane.idx});
   if(d.body+setback>e.len||!VehicleGeometry.roadClear(d.kind,p.x,p.y,p.ang)||
      moving.some(q=>VehicleGeometry.vehicleFootprintsOverlap(d.kind,p,q.kind,q.p,.025)))bad++;
  }
  console.log('COMMON '+JSON.stringify({name,setback,bad}));
 }
}
audit('levski-waiting',lev,[outA],samples(turn,[outA,outB]));
audit('dondukov-long',long,[merge],samples(short,[merge]));
audit('dondukov-short',short,[merge],samples(long,[merge]));
`)(assert);
