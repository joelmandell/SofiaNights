'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.fleet.length=Drivers.buses.length=0;Drivers.__indexVehicles();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const up=find(672180402),link=find(546580466),long=find(22893228),merge=find(1429173845),stub=find(951273141),exit=find(404864480);
assert(up&&link&&long&&merge&&stub&&exit&&up.b===link.a&&long.b===link.b&&link.b===merge.a&&merge.b===stub.a&&stub.b===exit.a);
const describe=e=>({id:e.id,len:e.len,lanes:e.lanes,one:e.one,a:[e.a.x,e.a.y],b:[e.b.x,e.b.y],
 aJ:e.a.junction,bJ:e.b.junction,aSig:!!e.a.signal,bSig:!!e.b.signal,
 incoming:e.a.incoming.map(q=>q.id),out:e.b.out.map(q=>q.id)});
for(const e of [up,link,long,merge,stub,exit])console.log('EDGE '+JSON.stringify(describe(e)));
const kinds=['hatch','sedan','van','semi','taxi','police'];
function lane(e,l,kind){return g.laneOffset(e,l,kind);}
function poses(e,next,reach){
 const rows=[];
 for(const kind of kinds)for(let l=0;l<e.lanes;l++){
  if(!g.legalTurn(e,next,kind))continue;
  const a=lane(e,l,kind),b=lane(next,a.idx,kind);
  for(let i=0;i<=Math.ceil(Math.min(e.len,reach)/.02);i++){
   const s=Math.max(0,e.len-i*.02);
   rows.push({kind,p:Drivers.place({kind,e,next,s,off:a.off,lane:a.idx})});
  }
  for(let i=0;i<=Math.ceil(Math.min(next.len,.9)/.02);i++){
   const s=Math.min(next.len,i*.02);
   rows.push({kind,p:Drivers.place({kind,e:next,s,off:b.off,lane:b.idx,prev:e,prevOff:a.off})});
  }
 }
 return rows;
}
const longSweep=poses(long,merge,1.8);
for(const approach of link.a.incoming){
 if(!g.legalTurn(approach,link,'semi'))continue;
 const rows=[];
 for(const kind of kinds)for(let l=0;l<approach.lanes;l++){
  if(!g.legalTurn(approach,link,kind))continue;
  const body=VehicleGeometry.size(kind).l,a=lane(approach,l,kind);
  const nominal=Math.max(body+.065,g.entryStopLine(approach,link,body));
  const place=remain=>Drivers.place({kind,e:approach,next:link,s:approach.len-remain,off:a.off,lane:a.idx});
  const safe=p=>VehicleGeometry.roadClear(kind,p.x,p.y,p.ang)&&longSweep.every(q=>!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.025));
  let required=null;
  for(let i=0;i<=120;i++){
   const remain=nominal+i*.01;if(remain>approach.len-.025)break;
   if(safe(place(remain))){required=remain-body;break;}
  }
  rows.push({kind,lane:l,nominal,body,clear:safe(place(nominal)),required});
 }
 const max=rows.some(q=>q.required===null)?null:Math.max(...rows.map(q=>q.required));
 console.log('UPSTREAM '+JSON.stringify({id:approach.id,rows,max,longSweep:longSweep.length}));
}
`)(assert);
