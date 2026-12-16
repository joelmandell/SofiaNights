'use strict';
// Two initial short-link positions intersect a scheduled tram's sweep.
// Keep both trips and validate the actual fitted paths at simulation cadence.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const fs=require('node:fs'),path=require('node:path');
const calendar=['transit-calendar-data','transit-calendar'].map(n=>
 fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const marker='seed=(i||0)*65537+serial*8191';
for(const [seed,id,link,x,y] of [[0,18,'460832882',36.58,19.78],[1,81,'157690197',6.93,88.87]]){
 new Function('assert','id','link','x','y',prefix+calendar+'\n'+code.replace(marker,marker+'+'+seed)+`
 const g=new Game(),R=Object.create(Renderer.prototype);
 Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
 TransitCalendar.sync(g);Trams.fit(0,GRID);
 const graph=Drivers.__roundTest();
 let car,entered=false;
 for(let i=0;i<600;i++){
  TransitCalendar.sync(g,.05);
  Trams.update(.05);
  R.networkTrams=Trams.list();
  g.vt=(i+1)*.05;
  Drivers.update(.05,R);
  if(!i){
   assert.equal(Drivers.fleet.length,96);
   car=Drivers.fleet.find(c=>c.id==='car:'+id);
   assert.deepEqual(car.goal,{x,y});
   assert(car.routeEdges?.some(q=>q.sourceWayId===link));
   let prev=car.e;
   for(const edge of car.routeEdges){
    assert(prev.b===edge.a&&graph.legalTurn(prev,edge,car.kind));
    prev=edge;
   }
  }
  assert(Drivers.fleet.includes(car));
  const p=Drivers.place(car);
  assert(VehicleGeometry.roadClear(car.kind,p.x,p.y,p.ang));
  for(const t of R.networkTrams){
   assert(!VehicleGeometry.vehicleFootprintsOverlap(car.kind,p,'tram',
     {x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),'tram contact at '+i);
  }
  entered||=car.e.sourceWayId===link;
 }
 assert(entered,'trip never resumed '+id);
 `)(assert,id,link,x,y);
}
