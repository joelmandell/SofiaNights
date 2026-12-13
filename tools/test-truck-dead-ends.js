'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const {edges,boardEdge,canLeave,legalTurn,allowed,reachesExit}=Drivers.__roundTest();
const approach=edges.find(e=>e.id==='osm:521172707:segment:1:forward');
assert(approach.b.out.some(q=>legalTurn(approach,q,'semi')));
assert(!canLeave(approach,'semi'));
assert(canLeave(approach,'sedan'));
let pruned=0,retained=0;
for(const e of edges){
 if(!allowed(e,'semi'))continue;
 const usable=canLeave(e,'semi');
 if(reachesExit(e,'semi'))assert(usable);
 if(!usable){pruned++;continue;}
 retained++;
 assert(boardEdge(e.b)||e.b.out.some(q=>legalTurn(e,q,'semi')&&canLeave(q,'semi')),e.id);
}
assert(retained&&pruned);
const {entryStopLine,laneOffset}=Drivers.__roundTest();
const edge=id=>edges.find(q=>q.sourceWayId===id&&q.direction==='forward');
assert(!allowed(edge('157694430'),'semi'));
assert(allowed(edge('157694430'),'sedan'));
assert(!allowed(edge('317182842'),'semi'));
for(const [from,to] of [['23129354','280653326'],['300226733','1198097540']]){
 const incoming=edge(from),link=incoming.b.out.find(e=>e.sourceWayId===to);
 assert(link.len<2*VehicleGeometry.size('semi').l+.1);
 assert(!legalTurn(incoming,link,'semi'));
 assert(legalTurn(incoming,link,'sedan'));
}
const a=edge('424435386'),b=edge('672924370'),out=edge('672924369');
assert(a.b===b.b&&b.b===out.a);
const truck=(e,s,lane=0)=>({e,s,kind:'semi',lane,off:laneOffset(e,lane,'semi').off,next:out});
const line=entryStopLine(b,out,VehicleGeometry.size('semi').l);
assert(line>0&&line<b.len);
const waiting=[0,1].map(i=>Drivers.place(truck(b,b.len-line,i)));
for(let j=-150;j<=150;j++){
 const s=j*.01;
 const c=s<0?truck(a,a.len+s):{...truck(out,s),next:null,prev:a,prevOff:truck(a,0).off};
 const q=Drivers.place(c);
 assert(VehicleGeometry.roadClear('semi',q.x,q.y,q.ang));
 for(const p of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'semi',q,.015),'Botev merge at '+s);
}
const praga=['1338889272','544840020','544840019'].map(edge);
for(let i=1;i<praga.length;i++){
 const e=praga[i],prev=praga[i-1];
 assert(prev.b===e.a&&e.lanes===1);
 const off=laneOffset(e,0,'semi').off;
 assert(Math.abs(off)+VehicleGeometry.size('semi').w<StreetGeometry.width(e.road)/2);
 for(let j=0;j<=200;j++){
  const p=Drivers.place({...truck(e,e.len*j/200),prev,prevOff:laneOffset(prev,0,'semi').off,next:praga[i+1]});
  assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
  assert(RailGeometry.nearest(p.x,p.y).d>VehicleGeometry.size('semi').w+VehicleGeometry.size('tram').w,e.id+' rail conflict at '+j);
 }
}
console.log({retained,pruned,line});
`)(assert);
