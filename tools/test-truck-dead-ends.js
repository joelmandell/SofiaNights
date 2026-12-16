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
for(const [from,to] of [['23129354','280653326'],['23129609','280653325'],['300226733','1198097540']]){
 const incoming=edge(from),link=incoming.b.out.find(e=>e.sourceWayId===to);
 assert(link.len<2*VehicleGeometry.size('semi').l+.1);
 assert(!legalTurn(incoming,link,'semi'));
 assert(legalTurn(incoming,link,'sedan'));
}
// The southbound trailer can continue across Pencho Slaveykov without
// waiting for the opposing phase on the TM27 tracks.
const south=edge('23129609'),through=edge('1050186713');
assert(legalTurn(south,through,'semi')&&canLeave(through,'semi'));
// Reconstruct the stopped turn and the north-end cab of TM27 from
// second 20 of the seed 0 calendar replay.
const median=edge('280653325'),exit=edge('677152153');
const trailer={kind:'semi',e:median,prev:south,next:exit,lane:1,
 off:laneOffset(median,1,'semi').off,prevOff:laneOffset(south,1,'semi').off,
 s:median.len-entryStopLine(median,exit,VehicleGeometry.size('semi').l)};
const cab={x:5.312832193240491,y:91.25866289422572,ang:2.210522927913947};
assert(VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(trailer),'tram',cab,0),
 'recheck the inferred turn restriction if the median now fits');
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
// A tram several links ahead of the driver can occupy all of Alabin.
// The same directed street remains usable when the track clears.
for(const kind of ['van','sedan'])new Function('assert','kind',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===id);
const entry=find('1268097653'),approach=find('934550597'),exit=find('1050700339');
const run=entry.railApproach;
assert(!g.reachesExit(entry,'sedan',true)&&g.reachesExit(entry,'sedan'));
assert(g.reachesExit(approach,'sedan',true));
assert(run&&run.length===8&&run.at(-1)===exit);
assert(!approach.railPinch&&!find('20568936').railPinch);
assert(g.reachesExit(approach,'sedan'));
assert(run.every(e=>g.allowed(e,'sedan')&&g.allowed(e,'bus')&&g.allowed(e,'trolleybus')));
const car=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.length=0;
const line=g.entryStopLine(approach,entry,VehicleGeometry.size(kind).l);
assert(line>=VehicleGeometry.size(kind).l*1.25);
const start=()=>Object.assign(car,{e:approach,kind,s:approach.len-line-.01,prev:null,
 lane:0,off:g.laneOffset(approach,0,kind).off,v:.6,speed:.6,goal:exit.b,routeEdges:[entry,find('346638996'),...run],
 chosen:false,next:null,parking:null});
const tram={x:23.056,y:39.426,dx:.99,dy:-.14,speed:.42,source:'sim'};
const tick=trams=>Drivers.update(.05,{nearPeds:()=>[],networkTrams:trams});
start();tick([tram]);
assert.equal(car.next.sourceWayId,'157756044','driver failed to take the free side street');
Drivers.__releaseJunction(car);
start();car.chosen=true;car.next=entry;
for(let i=0;i<60;i++)tick([tram]);
assert(car.e===approach&&car.waitReason==='tram'&&!car.junctions?.size);
for(let i=0;i<45;i++)tick([]);
assert((car.e===entry||car.e===find('346638996')),'car failed to resume on clear tracks');
Drivers.__releaseJunction(car);
start();car.chosen=true;car.next=entry;car.stuck=0;
for(let i=0;i<100;i++)tick([tram]);
assert(car.next?.sourceWayId==='157756044'||car.e.sourceWayId==='157756044',
 'driver never reconsidered the turn after a tram arrived');
`)(assert,kind);
// Surface approaches above the Pencho underpass. Test waiting cars
// and vans against all crossing classes, including the short exit links.
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.sourceWayId===String(id));
function car(kind,e,next,lane,s){
 const {idx,off}=g.laneOffset(e,lane,kind);
 return {kind,e,next,s,lane:idx,off};
}
let comparisons=0;
for(const [a,b] of [[23129609,280653323],[280653323,23129609]]){
 const waiting=[],approach=edge(a),other=edge(b);
 for(const e of [approach,other])for(const n of e.b.out){
  for(const kind of ['semi','van','sedan','police','hatch','taxi'])for(let i=0;i<e.lanes;i++){
   if(!g.legalTurn(e,n,kind))continue;
   const body=VehicleGeometry.size(kind),line=g.entryStopLine(e,n,body.l);
   const c=car(kind,e,n,i,e.len-line);
   assert(c.s>0&&Math.abs(c.off)+body.w<StreetGeometry.width(e.road)/2);
   if(e===approach){
    if(kind==="semi")continue;
    const p=Drivers.place(c);
    assert(Drivers.__roadClear(kind,p.x,p.y,p.ang));
    waiting.push({kind,p});
    continue;
   }
   for(let j=-100;j<=Math.floor(n.len*100);j++){
    const d=j/100;
    const q=d<0?{...c,s:e.len+d}:{...car(kind,n,n.b.out[0],i,d),prev:e,prevOff:c.off};
    const p=Drivers.place(q);
    for(const w of waiting){
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,w.kind,w.p,.005),
       [a,b,kind,i,d,w.kind].join(' '));
     comparisons++;
    }
   }
  }
 }
}
assert(comparisons>100000);
console.log('Pencho surface queue clearance passed',comparisons);
`)(assert);
// The short Vitosha link cannot store a trailer behind the full
// turning sweep. The turning truck must yield until the box is clear.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id));
const exit=find(1050186713);
const truck=(id,way)=>{
 const e=find(way),kind='semi',body=VehicleGeometry.size(kind).l;
 return {id,e,kind,next:exit,chosen:true,lane:0,off:g.laneOffset(e,0,kind).off,
   s:e.len-g.entryStopLine(e,exit,body),distance:0,v:.65,speed:0};
};
const waiting=truck('south',23129609),turn=truck('east',280653323),node=turn.e.b;
Drivers.fleet.splice(0,Drivers.fleet.length,waiting,turn);
Drivers.__indexVehicles();
const p=Drivers.place(waiting),body=VehicleGeometry.size(turn.kind).l;
const reserve=()=>Drivers.__reserveVehicleCrossing(turn,node,turn.e.len-turn.s,body,{networkTrams:[]});
assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'semi',Drivers.place(turn)));
assert(VehicleGeometry.vehicleFootprintsOverlap('semi',p,'semi',Drivers.place({...turn,s:turn.e.len-.353})));
assert(!reserve(),'turning trailer must wait');
assert(!Drivers.__junctionHeld(turn,node));
Drivers.fleet.shift();Drivers.__indexVehicles();
assert(reserve(),'released turn never admitted');
assert(Drivers.__junctionHeld(turn,node));
`)(assert);
