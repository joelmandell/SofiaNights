'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code.replace('__busRoutes:', '__laneOffsets:busLaneOffsets, __busRoutes:')+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
// Southbound from Dondukov. Beyond the signal box, queued traffic
// must remain clear of both opposing routes up to the next segment.
{
 const e=graph.edges.find(q=>q.sourceWayId==='671108370');
 const next=e.b.out.find(q=>q.sourceWayId==='671108369');
 const rails=[];
 for(const id of ['TM20','TM22']){
  const start=rails.length;
  for(const {path,dir} of Trams.__fleet().filter(t=>t.route.id===id)){
   for(let s=0;s<path.len;s+=.025){
    const p=Trams.__pointAt(path,s,dir);
    if(Math.abs(p.x-e.a.x)<.8&&p.y>e.a.y-.5&&p.y<e.b.y+1&&p.dy*dir<-.75)
     rails.push({...p,ang:Math.atan2(p.dy*dir,p.dx*dir)});
   }
  }
  assert(rails.length>start,id+' missing northbound run');
 }
 for(const kind of ['semi','hatch','police','van','taxi','sedan']){
  const off=graph.laneOffset(e,0,kind).off;
  for(let i=0;i<=100;i++){
   const s=e.len*i/100,p=Drivers.place({e,s,next,off,lane:0,kind});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'southbound pavement '+kind+' '+s);
   if(s<.7)continue;
   for(const q of rails)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06),'opposing tram '+kind+' '+s);
  }
 }
}
// Northbound Botev. The mapped lane count drops to one beside the
// northbound rail. Check the full queue, including the entry tapers.
{
 const rail=RailGeometry.edges().find(q=>q.a[0]>2.77&&q.a[0]<2.78&&q.a[1]>60.7&&q.b[1]<44.21);
 assert(rail);
 for(const id of ['936872652','936872654','936872655','936872660','936872662','749217714','936872668']){
  const e=graph.edges.find(q=>q.sourceWayId===id);
  const prev=e.a.incoming.find(q=>q.dy<-.97),next=e.b.out.find(q=>q.dy<-.97);
  assert(prev&&next);
  for(const kind of ['hatch','taxi','van','semi']){
   const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
   for(let i=0;i<=100;i++){
    const p=Drivers.place({e,prev,next,kind,lane:0,prevOff,off,s:e.len*i/100});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'Botev curb '+id+' '+kind+' '+i);
    const along=(p.x-rail.a[0])*rail.dx+(p.y-rail.a[1])*rail.dy;
    for(let j=-15;j<=15;j++){
     const s=Math.min(rail.len,Math.max(0,along+j*.07));
     const t={x:rail.a[0]+rail.dx*s,y:rail.a[1]+rail.dy*s,ang:Math.atan2(rail.dy,rail.dx)};
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.015),'Botev rail '+id+' '+kind+' '+i);
    }
   }
  }
 }
}
// The eastbound Dondukov lane must stay outside the opposing TM56
// bogie sweep between the Veslets bend and the next junction.
{
 const e=graph.edges.find(q=>q.sourceWayId==='951274609'&&q.sourceSegment===1);
 const prev=e.a.incoming[0],path=Trams.routes.find(r=>r.id==='TM56').paths[0];
 const trams=[];
 for(let s=0;s<path.len;s+=.025){
  const q=Trams.__pointAt(path,s,-1);
  if(q.x>40.7&&q.x<45.8&&Math.abs(q.y-26.5)<1.5)
   trams.push({...q,ang:Math.atan2(-q.dy,-q.dx)});
 }
 assert(trams.length>100);
 for(const kind of ['hatch','taxi','van','semi']){
  const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
  for(const next of e.b.out){
   if(!graph.legalTurn(e,next,kind))continue;
   for(let i=0;i<=100;i++){
    const p=Drivers.place({e,prev,next,kind,lane:0,prevOff,off,s:e.len*i/100});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'Dondukov curb '+kind+' '+i);
    for(const t of trams)
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.015),'TM56 '+kind+' '+i+' '+next.sourceWayId);
   }
  }
 }
}
// Sweep westbound services beyond the Veslets taper. The
// opposing bogie chord reaches into the eastbound lane near x=45.5.
{
 const e=graph.edges.find(q=>q.sourceWayId==='1189693525');
 const prev=e.a.incoming.find(q=>q.sourceWayId==='951274609');
 const trams=[];
 for(const id of ['TM56','TM22','TM20']){
  const start=trams.length;
  for(const path of Trams.routes.find(r=>r.id===id).paths)
   for(let s=0;s<path.len;s+=.02)for(const d of [-1,1]){
    const q=Trams.__pointAt(path,s,d);
    if(q.x>43.4&&q.x<49&&Math.abs(q.y-26)<1.5&&q.dx*d<-.8)
     trams.push({...q,ang:Math.atan2(q.dy*d,q.dx*d)});
   }
  assert(trams.length>start+100,id);
 }
 for(const kind of ['van','semi']){
  const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
  for(const next of e.b.out){
   if(!graph.legalTurn(e,next,kind))continue;
   for(let i=0;i<=150;i++){
    const p=Drivers.place({e,prev,next,kind,lane:0,prevOff,off,s:e.len*i/150});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'Dondukov kerb '+kind+' '+i);
    for(const t of trams)if(Math.abs(t.x-p.x)<1.1)
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.06),'Veslets '+kind+' '+i+' '+next.sourceWayId);
   }
  }
 }
}

// Sweep both directions of the Pirotska through tracks past the
// westbound red queue on Todor Aleksandrov, including the outer lane.
{
 const e=graph.edges.find(q=>q.sourceWayId==='668557311');
 const poses=[];
 for(const id of ['TM32','TM28']){
  for(const path of Trams.routes.find(r=>r.id===id).paths)
   for(const dir of [-1,1])for(let s=path.startS;s<path.endS;s+=.025){
    const t=Trams.__pointAt(path,s,dir);
    if(Math.hypot(t.x-e.b.x,t.y-e.b.y)<2)
     poses.push({...t,ang:Math.atan2(t.dy,t.dx)});
   }
 }
 assert(poses.length>300);
 for(const kind of ['semi','van','sedan','hatch'])for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
  const off=graph.laneOffset(e,lane,kind).off;
  const s=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({e,next,kind,lane,off,s});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const t of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.06),
   'westbound stop '+kind+' '+lane+' '+next.sourceWayId+' '+t.x+' '+t.y);
 }
}
// The northbound queue must clear the tram on either outgoing turn.
{
 const e=graph.edges.find(q=>q.sourceWayId==='671908755');
 assert.equal(e.lanes,1);
 const prev=e.a.incoming.find(q=>q.sourceWayId==='904431763');
 assert.equal(prev.lanes,1);
 const trams=[];
 for(const path of Trams.routes.find(r=>r.id==='TM32').paths)
  for(const dir of [-1,1])for(let s=path.startS;s<path.endS;s+=.02){
   const t=Trams.__pointAt(path,s,dir);
   if(Math.hypot(t.x-e.b.x,t.y-e.b.y)<2)
    trams.push({...t,ang:Math.atan2(t.dy,t.dx)});
  }
 assert(trams.length>200);
 for(const kind of ['semi','hatch','van'])for(const next of e.b.out){
  const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
  const s=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
  const p=Drivers.place({e,prev,next,kind,lane:0,prevOff,off,s});
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const t of trams)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.02),'northbound Botev '+kind);
 }
}
// North of the three shared-track links the lane must clear the
// opposing tram even while the truck blends into the next road.
{
 const e=graph.edges.find(q=>q.sourceWayId==='1189405695'),next=e.b.out[0];
 const turns=Trams.routes.find(r=>r.id==='TM33').paths;
 const trams=[];
 for(const path of turns)for(let s=path.startS;s<path.endS;s+=.02){
  const t=Trams.__pointAt(path,s,1);
  if(t.dx*e.dx+t.dy*e.dy<-.9&&Math.hypot(t.x-e.b.x,t.y-e.b.y)<3)
   trams.push({...t,ang:Math.atan2(t.dy,t.dx)});
 }
 assert(trams.length>50);
 for(const kind of ['semi','hatch','van'])for(let lane=0;lane<e.lanes;lane++){
  const off=graph.laneOffset(e,lane,kind).off;
  for(let i=0;i<=100;i++){
   const p=Drivers.place({e,next,kind,lane,off,s:e.len-i*.02});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const t of trams)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.02),'Maria Luiza '+kind+' '+lane+' '+i);
  }
 }
}
// Sweep both lane entries through the single-lane queue against both tracks.
{
 const path=Trams.__fleet().find(t=>t.id==='tram:sim:TM20:0:0').path;
 const start=path.cum[path.pts.findIndex(([x,y])=>x===43.75&&y===26.25)];
 const rails=[];
 for(const dir of [-1,1])for(let i=-40;i<=760;i++){
  const p=Trams.__pointAt(path,start+i*.02,dir);
  rails.push({x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
 }
 const chain=['672180402','546580466','1429173845','951273141','404864480','672141057','546580468','1189693526'].map(id=>graph.edges.find(e=>e.sourceWayId===id));
 for(const kind of ['semi','van','sedan'])for(const lane of [0,1])for(let k=4;k<chain.length-1;k++){
  const e=chain[k],prev=chain[k-1],next=chain[k+1];
  const off=graph.laneOffset(e,lane,kind).off,prevOff=prev&&graph.laneOffset(prev,lane,kind).off;
  for(let i=0;i<=100;i++){
   const p=Drivers.place({e,prev,next,kind,lane:Math.min(e.lanes-1,lane),prevOff,off,s:e.len*i/100});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'road '+[kind,k,i,lane]);
   for(const t of rails)if(Math.abs(t.x-p.x)<1.25)
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.01),'rail '+[kind,k,i,lane,p.x,p.y,t.x,t.y]);
  }
 }
}
// Sweep the westbound Dondukov lane against the opposing tram chord
// before the Veslets junction. Include the taper from the previous road.
{
 const e=graph.edges.find(q=>q.sourceWayId==='1189693526'&&q.sourceSegment===0);
 const prev=e.a.incoming.find(q=>q.sourceWayId==='546580468'),next=e.b.out[0];
 const rail=RailGeometry.edges().find(q=>q.a[0]===41.75&&q.a[1]===26.5&&q.b[0]===43.75);
 assert(rail);
 for(const kind of ['hatch','taxi','van','semi']){
  const off=graph.laneOffset(e,0,kind).off,prevOff=graph.laneOffset(prev,0,kind).off;
  for(let i=0;i<=100;i++){
   const p=Drivers.place({e,prev,next,kind,lane:0,prevOff,off,s:e.len*i/100});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'Dondukov road '+kind);
   for(let j=0;j<=100;j++){
    const t={x:rail.a[0]+rail.dx*rail.len*j/100,y:rail.a[1]+rail.dy*rail.len*j/100,ang:Math.atan2(rail.dy,rail.dx)};
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.015),'Dondukov tram '+kind+' '+i);
   }
  }
 }
}
// Opposing line 9 coaches at the shared bend, including both return
// variants and the taper beyond the corrected lane profile.
{
 const lanes=[[],[]];
 const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(r=>r?.num==='9'));
 for(const r of paths){
  const at=r.pts.findIndex(([x,y])=>x===55.11&&y===31.34);
  if(at<1)continue;
  const lane=lanes[r.pts[at+1][1]>31.34?1:0];
  for(let i=-90;i<=90;i++){
   const p=Drivers.placeBus({r,kind:'trolleybus',s:r.cum[at]+i*.025,bay:0});
   assert(VehicleGeometry.roadClear('trolleybus',p.x,p.y,p.ang));
   lane.push(p);
  }
 }
 assert.deepEqual(lanes.map(lane=>lane.length),[362,362]);
 for(const p of lanes[0])for(const q of lanes[1])
  assert(!VehicleGeometry.vehicleFootprintsOverlap('trolleybus',p,'trolleybus',q,.005),'line 9 opposing noses');
}
// Sweep both northbound line 9 variants against opposing trailers
// on the two Rakovski curves. Sample each lane independently.
{
 const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath])
   .filter(r=>r?.num==='9'&&Drivers.__busJunctionEvents(r).some(q=>q.node.x===52.36&&q.node.y===38.34&&q.dy<-.85)));
 assert.equal(paths.size,2);
 for(const id of ['451756746','953077645']){
  const e=graph.edges.find(e=>e.sourceWayId===id&&e.dy>0);
  const off=graph.laneOffset(e,0,'semi').off;
  const cars=[];
  for(let s=0;s<e.len;s+=.025)cars.push(Drivers.place({e,kind:'semi',s,lane:0,off}));
  for(const r of paths){
   const at=Drivers.__busJunctionEvents(r).find(q=>q.node.x===52.36&&q.node.y===38.34).s;
   for(let i=-260;i<=340;i++){
    const p=Drivers.placeBus({r,kind:'trolleybus',s:at+i*.025,bay:0});
    assert(VehicleGeometry.roadClear('trolleybus',p.x,p.y,p.ang));
    for(const q of cars)if(Math.abs(q.y-p.y)<1)
      assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',q,'trolleybus',p,.005),'Rakovski trailer contact '+id);
   }
  }
 }
}
// Sweep the inner lanes independently on both sides of Todor Aleksandrov.
// Include the two-to-three lane transition and staggered segment joins.
{
 function samples(ids,kind){
  const chain=ids.map(id=>graph.edges.find(e=>e.sourceWayId===String(id)));
  const points=[];
  for(const [i,e] of chain.entries()){
   const prev=chain[i-1],next=chain[i+1];
   if(prev)assert.equal(prev.b,e.a);
   const off=graph.laneOffset(e,0,kind).off;
   const prevOff=prev&&graph.laneOffset(prev,0,kind).off;
   for(let j=0;j<=Math.ceil(e.len/.04);j++){
    const p=Drivers.place({e,kind,lane:0,off,prev,prevOff,next,s:Math.min(e.len,j*.04)});
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    points.push(p);
   }
  }
  return points;
 }
 const east=samples([300225753,672974537,22804104,1259179085,609935109],'semi');
 const west=samples([609935111,566099549,1259179086,668557312,668557311],'semi');
 for(const a of east)for(const b of west){
  if(Math.abs(a.x-b.x)>1.5)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',a,'semi',b,.005),
    'opposing trailers overlap near '+a.x+','+a.y);
 }
}
// Levski clipped terminal. Sweep independent positions on opposing
// services so a change in fleet timing cannot hide body overlap.
{
const a=graph.edges.find(e=>e.sourceWayId==='53562667'&&e.dy>0);
const b=a.b.out.find(e=>e.dy>0);
assert.equal(a.lanes,1);
assert.equal(b.lanes,1);
const route=Drivers.__busRoutes().find(r=>r.id==='84:shape:1wmedec');
const through=Drivers.__busRoutes().find(r=>r.id==='1:shape:pun1sw');
const at=through.cum[through.pts.findIndex(([x,y])=>x===68.1&&y===50.11)];
for(const kind of ['semi','hatch','trolleybus']){
 const off=graph.laneOffset(a,0,kind).off;
 let hits=0,road=0;
 for(let i=-50;i<=50;i++){
  const d=i*.02;
  const p=kind==='trolleybus'?Drivers.placeBus({r:through,s:at+d,kind}):Drivers.place(d<0?
   {e:a,kind,lane:0,off,s:a.len+d,next:b}:
   {e:b,kind,lane:0,off,s:d,prev:a,prevOff:off});
  if(!VehicleGeometry.roadClear(kind,p.x,p.y,p.ang))road++;
  for(let j=0;j<=50;j++){
   const q=Drivers.placeBus({r:route,s:route.len-j*.02,kind:'bus'});
   if(!VehicleGeometry.roadClear('bus',q.x,q.y,q.ang))road++;
   if(VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q))hits++;
  }
 }
 assert.equal(hits,0,kind+' crosses turning bus 84');
 assert.equal(road,0,kind+' leaves Levski carriageway');
}
}
// Check queued road traffic against the full San Stefano cab swing.
{
 const edge=graph.edges.find(e=>e.sourceWayId==='671108369');
 const r=Drivers.__busRoutes().find(r=>r.id==='1:shape:pun1sw');
 const event=Drivers.__busJunctionEvents(r).find(e=>e.node.x===80.36&&e.node.y===31.73);
 assert(Drivers.__vehicleMovement({r,kind:r.kind},event.node,event).railTurn,'passenger stop lost rail protection');
 const paths=Trams.routes.filter(t=>['20','21','22'].includes(t.num)).flatMap(t=>t.paths);
 assert.equal(paths.length,6);
 const off=graph.laneOffset(edge,0,'semi').off;
 const stop=graph.entryStopLine(edge,edge.b.out[0],VehicleGeometry.size('semi').l);
 for(const kind of ['semi','trolleybus']){
  const start=kind==='semi'?stop:event.setback+VehicleGeometry.size(kind).l;
  for(let k=start;k<4;k+=.08){
   const p=kind==='semi'?Drivers.place({e:edge,kind,lane:0,off,s:edge.len-k}):
    Drivers.placeBus({r,s:event.s-k,kind});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const path of paths){
    const {origin,sign}=path.eastern;
    for(let d=-5;d<1;d+=.05){
     const q=Trams.__pointAt(path,origin+d*sign,-sign);
     assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),
       kind+' blocks oncoming tram at San Stefano');
    }
   }
  }
 }
}
// Sweep both inner lanes across the Dondukov junction and the two
// approaches. The widest car profile must also fit in the outer lane.
{
 const trace=ids=>{
   const edges=ids.flatMap(id=>graph.edges.filter(e=>e.sourceWayId===id));
   assert.equal(edges.length,5);
   const inner=[];
   for(const e of edges){
     for(const lane of [0,e.lanes-1]){
       const {off}=graph.laneOffset(e,lane,'semi');
       const prev=edges[edges.indexOf(e)-1],next=edges[edges.indexOf(e)+1];
       const prevOff=prev&&graph.laneOffset(prev,lane,'semi').off;
       const steps=Math.ceil(e.len/.04);
       for(let i=0;i<=steps;i++){
         const p=Drivers.place({e,kind:'semi',s:e.len*i/steps,lane,off,prev,prevOff,next});
         assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang),e.id+' leaves road');
         if(!lane)inner.push(p);
       }
     }
   }
   return inner;
 };
 const north=trace(['19790306','258888366','651603537']);
 const south=trace(['672349357','546579788','673170247']);
 const e=graph.edges.find(e=>e.id==='osm:19790306:segment:2:forward');
 const s=[...StreetGeometry.nearby(70,24,72,27)].find(s=>s.r===e.road&&s.len>6);
 const marks=StreetGeometry.laneMarks(s);
 assert(marks.length>=2);
 for(let i=0;i<2;i++){
   const offset=lane=>graph.laneOffset(e,lane,'semi').off;
   const [x,y]=marks[i].a;
   const lateral=(y-s.a[1])*s.dx-(x-s.a[0])*s.dy;
   assert(Math.abs(lateral-(offset(i)+offset(i+1))/2)<1e-6,'stripe must bisect adjacent lanes');
 }
 for(const a of north)for(const b of south){
   if(Math.abs(a.y-b.y)>.75)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',a,'semi',b,.01),'Levski opposing lanes overlap at '+a.y);
 }
}
// Check all six ordered waiting/moving combinations at the skewed
// signal, including opposing coaches whose swept corners cross.
{
 const paths=['8:shape:6hea8u','4:shape:1swk27t','N982:shape:koc43x'].map(id=>{
   const r=Drivers.__busRoutes().find(r=>r.id===id);
   const event=Drivers.__busJunctionEvents(r).find(e=>e.node.x===68.66&&e.node.y===47.38);
   assert(event.sig&&event.setback>0);
   const pose=d=>Drivers.placeBus({r,kind:r.kind,s:event.s+d,bay:0});
   const held=pose(-VehicleGeometry.size(r.kind).l-event.setback);
   assert(VehicleGeometry.roadClear(r.kind,held.x,held.y,held.ang));
   return {id,held,kind:r.kind,pose};
 });
 for(const a of paths)for(const b of paths)if(a!==b){
   for(let i=-150;i<=150;i++){
     const p=b.pose(i*.01);
     assert(!VehicleGeometry.vehicleFootprintsOverlap(a.kind,a.held,b.kind,p,.02),
       a.id+' at red obstructs '+b.id+' near '+i);
   }
 }
}
// Sweep both carriageways against every Botev through service.
// Neither nominal lane may put a trailer back onto a running rail.
{
 const road=graph.edges.filter(e=>['904431772','936872672','936872673','936872670','936872675','1054414078'].includes(e.sourceWayId));
 assert.equal(road.length,6);
 const trucks=[];
 for(const e of road)for(const lane of [0,1]){
  assert.equal(e.road.l,2);
  assert.equal(e.lanes,1);
  const {off,idx}=graph.laneOffset(e,lane,'semi');
  assert.equal(idx,0);
  for(let s=0;s<e.len;s+=.05){
   const p=Drivers.place({e,kind:'semi',lane:idx,off,s});
   if(p.y<32||p.y>37)continue;
   assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
   trucks.push(p);
  }
 }
 assert(trucks.length>390);
 // At the signal a stopped N4 must also clear the cab entering the straight.
 const n4=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
 const waiting=Drivers.placeBus({...n4,s:77.4,bay:0});
 assert(Math.abs(waiting.y-31.045)<.01&&VehicleGeometry.roadClear('bus',waiting.x,waiting.y,waiting.ang));
 const tracks=new Set();
 for(const r of Trams.routes)for(const path of r.paths)for(const [i,t] of path.tracks.entries()){
  if(!t||tracks.has(t.run))continue;
  const [x,y]=path.pts[i],[u,v]=path.pts[i+1];
  if(Math.max(x,u)>7||Math.min(y,v)>32||Math.max(y,v)<37)continue;
  tracks.add(t.run);
  for(const d of [-1,1])for(let s=path.cum[i];s<path.cum[i+1];s+=.05){
   const p=Trams.__pointAt(path,s,d);
   if(p.y<30||p.y>37.5)continue;
   p.ang=Math.atan2(p.dy,p.dx);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'bus',waiting),'stopped N4 contact '+r.id);
   for(const q of trucks)if(Math.abs(q.y-p.y)<1.2)
    assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'semi',q),'Botev trailer contact '+r.id);
  }
 }
 assert.equal(tracks.size,7);
}
// The line 11 shape cuts toward the middle of the boulevard between
// junctions. Sweep the entire pass, including the corners of a trailer.
const approach=graph.edges.find(e=>e.id==='osm:1207733481:segment:0:forward');
const line11=Drivers.buses.find(b=>b.r.id==='11:shape:nd8np5');
const inner=graph.laneOffset(approach,0,'semi');
for(let i=-85;i<=85;i++){
  const truck=Drivers.place({e:approach,kind:'semi',s:1.55+i*.01,off:inner.off,lane:inner.idx});
  const coach=Drivers.placeBus({...line11,s:60.16+i*.01,bay:0});
  assert(VehicleGeometry.roadClear('semi',truck.x,truck.y,truck.ang));
  assert(VehicleGeometry.roadClear('bus',coach.x,coach.y,coach.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',truck,'bus',coach),'truck crossed into line 11 at '+i);
}
const interrupted=Drivers.buses.find(b=>b.id==='sim:bus:N4:shape:1kz5mom:1:0');
const bus=Drivers.buses.find(b=>b.r.id==='N4:shape:q2hjsg');
assert(bus,'N4 parallel track fixture');
// Drive two trolleybuses in opposite directions on the same broad
// stretch. Both must fit across the mapped carriageway at passing time.
const coach=Drivers.buses.find(b=>b.r.id==='1:shape:pun1sw');
const path=coach.r;
const reverse={...path,pts:path.pts.slice().reverse(),cum:path.cum.slice().reverse().map(v=>path.len-v),stops:[]};
for(let i=-30;i<=30;i++){
  const a=Drivers.placeBus({...coach,s:12+i/100,bay:0});
  const b=Drivers.placeBus({...coach,r:reverse,s:path.len-12+i/100,bay:0});
  for(const p of [a,b])assert(VehicleGeometry.roadClear(coach.kind,p.x,p.y,p.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,a,coach.kind,b),'opposing coaches must clear each other');
}
// These opposing source shapes are not mirror images. N982 used to
// straddle the mapped road centre, clipping line 11 as they passed.
const pair=['N982:shape:koc43x','11:shape:fvepa6'].map(id=>Drivers.buses.find(b=>b.r.id===id));
const crossing=pair.map(b=>Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===78.2&&e.node.y===58.25).s);
let last;
for(let i=-100;i<=100;i++){
  const [p,q]=pair.map((b,j)=>Drivers.placeBus({...b,s:crossing[j]+i*.01,bay:0}));
  for(const pose of [p,q])assert(VehicleGeometry.roadClear('bus',pose.x,pose.y,pose.ang));
  assert(!Drivers.__vehicleFootprintsOverlap('bus',p,'bus',q),'N982 clipped line 11');
  if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.011,'lane correction jumped');
  last=p;
}
// Different arrival times move the passing point away from the node.
// Check both ends of each coach throughout the 150 m approach.
const poses=pair.map((b,j)=>Array.from({length:741},(_,i)=>{
  const p=Drivers.placeBus({...b,s:crossing[j]+(i-370)*.01,bay:0});
  assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
  return p;
}));
for(let i=-300;i<=300;i++)for(let offset=-70;offset<=70;offset+=2){
  const a=poses[0][370+i],b=poses[1][370-i+offset];
  assert(!Drivers.__vehicleFootprintsOverlap('bus',a,'bus',b),
    'opposing buses clipped at '+i+' with offset '+offset);
}
let previous;
for(let i=0;i<=100;i++){
  const s=23.1+i*.01,p=Drivers.placeBus({...bus,s,bay:0});
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang),'whole footprint stays on the road');
  const rail=RailGeometry.nearest(p.x,p.y);
  assert(rail.d>VehicleGeometry.size('bus').w+VehicleGeometry.size('tram').w+.06,'parallel track clearance');
  assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'tram',{...rail,ang:Math.atan2(rail.uy,rail.ux)}));
  if(previous)assert(Math.hypot(p.x-previous.x,p.y-previous.y)<.011,'no sudden side step');
  previous=p;
}
// General Skobelev Boulevard. The GTFS diagonal and the trolleybus
// shapes share a carriageway. Sweep both tracks through the long block.
const skobelev=Trams.__fleet().find(t=>t.id==='tram:sim:TM30:1:1').path;
const tracks=[];
for(const dir of [-1,1])for(let s=0;s<skobelev.len;s+=.02){
  const p=Trams.__pointAt(skobelev,s,dir);
  if(p.x>1&&p.x<11&&p.y>62&&p.y<74)tracks.push({...p,ang:Math.atan2(p.dy,p.dx)});
}
assert(tracks.length>600);
// Sweep the Praga exit past every waiting lane on the eastern arm.
// A trailer turning onto Skobelev must clear waiting noses and then
// stay beside both tracks until the next turn begins.
{
  const edge=id=>graph.edges.find(e=>e.sourceWayId===id);
  const a=edge('81104257'),b=edge('1338889272'),east=edge('608968959');
  assert(a.b===b.a&&east.b===a.a&&east.lanes===4);
  const waiting=[];
  for(const kind of ['semi','sedan'])for(const next of east.b.out){
    const s=east.len-graph.entryStopLine(east,next,VehicleGeometry.size(kind).l);
    for(let lane=0;lane<east.lanes;lane++){
      const {off}=graph.laneOffset(east,lane,kind);
      waiting.push({kind,p:Drivers.place({kind,e:east,next,lane,off,s})});
    }
  }
  for(const kind of ['semi','sedan'])for(const e of [a,b])for(const next of e.b.out){
    const {off,idx}=graph.laneOffset(e,0,kind);
    assert.equal(e.lanes,1);
    assert.deepStrictEqual(graph.laneOffset(e,1,kind),{off,idx});
    for(let s=0;s<e.len-(e===b ? .22 : 0);s+=.01){
      const p=Drivers.place({kind,e,next,lane:idx,off,s});
      assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'Praga lane leaves road');
      if(e===a)for(const q of waiting)
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,q.kind,q.p,.02),'Praga waiting nose');
      if(e===b||s>=1.10)for(const t of tracks)if(Math.abs(t.x-p.x)<1.2)
        assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.02),'Skobelev track clearance');
    }
  }
}
const through=graph.edges.find(e=>e.sourceWayId==='58789674');
const freight=graph.laneOffset(through,0,'semi');
for(const id of ['2:shape:1b6pae2','7:shape:1xxims1','9:shape:e9pyb8','7:shape:k57ogu']){
  const service=Drivers.buses.find(b=>b.r.id===id);
  const b=id==='7:shape:k57ogu'?{...service,r:service.r.returnPath}:service;
  const nodes=Drivers.__busJunctionEvents(b.r).map(e=>[e.node.x,e.node.y]);
  assert(nodes.some(([x,y])=>x===5.49&&y===67.23),'lost the entry junction');
  assert(!nodes.some(([x,y])=>x===11.66&&y===73.51),'claimed the adjacent service road');
  let samples=0;
  for(let s=0;s<b.r.len;s+=.025){
    const p=Drivers.placeBus({...b,s,bay:0});
    if(p.x<6||p.x>9||p.y<65||p.y>74)continue;
    samples++;
    const along=(p.x-through.a.x)*through.dx+(p.y-through.a.y)*through.dy;
    const truck=Drivers.place({e:through,kind:'semi',s:along,lane:0,off:freight.off});
    assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'semi',truck),'freight lane contact '+id);
    assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
    for(const q of tracks)if(Math.abs(p.x-q.x)<1.1)
      assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',q,.06),'Skobelev contact '+id+' at '+s);
  }
  assert(samples>160);
  // A queued or dwelling coach must leave both rails clear while
  // passengers board. Sweep lateral travel as well as the approach.
  const at=b.r.cum[b.r.pts.findIndex(([x,y])=>Math.hypot(x-4.75,y-66.42)<.001)];
  assert(Number.isFinite(at));
  for(const bay of [0,.5,1]){
    let last;
    for(let i=-320;i<=190;i++){
      const p=Drivers.placeBus({...b,s:at+i*.01,bay});
      assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
      if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.012,'Praga lane jump '+id);
      last=p;
      if(i< -165||i>110)continue;
      for(const q of tracks)if(Math.abs(p.x-q.x)<1.1)
        assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',q,.06),'Praga rail contact '+id+' at '+i);
    }
  }
}
const city=new Game();
for(const e of RailGeometry.edges())for(const [x,y] of [e.a,e.b]){
  if(x<=2||x>=11||y<=63||y>=75)continue;
  for(const side of [-1,0,1]){
    const d=(e.bedShift||0)+side*(RailGeometry.HALF_BED+Math.abs(e.bedShift||0));
    assert(city.road[city.idx(Math.floor(x+e.nx*d),Math.floor(y+e.ny*d))],'rail bed left reserved ground');
  }
}
let checked=0;
for(const {r} of Drivers.buses){
  const offsets=Drivers.__laneOffsets(r);
  if(!offsets)continue;
  assert.equal(offsets[0],0);
  assert.equal(offsets.at(-1),0);
  for(let i=1;i<offsets.length;i++){
    assert(Math.abs(offsets[i]-offsets[i-1])<=.2*(r.cum[i]-r.cum[i-1])+1e-7);
    if(r.stops?.some(stop=>stop.s>=r.cum[i-1]&&stop.s<=r.cum[i])){
      assert(Math.max(offsets[i-1],offsets[i])<=3/25,'preserve normal door position at stops');
      checked++;
    }
  }
}
assert(checked>0);
// Bus 204 turns right while bus 213 queues straight ahead. A centre-only
// tangent snapped by 85 degrees and trapped 204 inside the junction.
const turning=Drivers.buses.find(b=>b.r.id==='204:shape:g3iy6e');
const queued=Drivers.buses.find(b=>b.r.id==='213:shape:15j4bk8');
const stopped=Drivers.placeBus({...queued,s:16.49050750907739,bay:0});
let prior;
for(let i=0;i<=120;i++){
  const p=Drivers.placeBus({...turning,s:70.6+i*.005,bay:0});
  assert(VehicleGeometry.roadClear('bus',p.x,p.y,p.ang));
  assert(!VehicleGeometry.vehicleFootprintsOverlap('bus',p,'bus',stopped));
  if(prior){
    assert(Math.cos(p.ang-prior.ang)>.9997,'coach snaps around corner');
    assert(Math.hypot(p.x-prior.x,p.y-prior.y)<.01,'coach jumps across corner');
  }
  prior=p;
}
// The two routes share a bend where the rear coach used to miss the
// leader until it was already inside its footprint.
const [six,eight]=['6:shape:qhsoos','8:shape:u4q8bw'].map(id=>Drivers.buses.find(b=>b.r.id===id));
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,six,eight);
Object.assign(six,{s:31.05,bay:0,wait:0});
Object.assign(eight,{s:58.266,bay:0,wait:3});
for(let i=0;i<100;i++){
  const before=six.s;
  Drivers.__tickOfflineBus(.05,null);
  assert(six.s>=before&&six.s-before<=six.v*.05+1e-8);
  assert(!Drivers.__vehicleFootprintsOverlap(six.kind,Drivers.placeBus(six),eight.kind,Drivers.placeBus(eight)));
  if(i===50)assert(six.waitReason==='queue'&&six.braking&&six.s>31.3&&eight.wait>0);
}
assert(six.s>32&&eight.s>59,'both coaches resume after dwell');
// An offset stationary coach still spans the following lane.
const follower={...coach,s:12,bay:0,wait:0};
Drivers.buses.splice(0,Drivers.buses.length,follower);
const pose=Drivers.placeBus(follower);
function lead(cross){
  return {actor:{},kind:'bus',p:{...pose,x:pose.x+.70*pose.ux-cross*pose.uy,y:pose.y+.70*pose.uy+cross*pose.ux}};
}
Drivers.__tickOfflineBus(.05,null,lead(.17));
assert.equal(follower.s,12,'stop for the edge of the leading coach');
Drivers.__tickOfflineBus(.05,null,lead(.22));
assert(follower.s>12,'clear neighbouring lane must not hold traffic');
// N4's interrupted outbound run starts inside the board without a stop.
// The paired service can depart at the opposite edge once it is clear.
const service=interrupted.servicePath,back=service.returnPath;
assert(back.linkedRoute&&back.returnPath===service&&back.pts[0][0]===0);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,interrupted);
Object.assign(interrupted,{retired:true,recoveryReason:'tramBlocked',fadeRemaining:0,dispatchWait:0});
const entry=Drivers.placeBus({...interrupted,r:back,s:0,bay:0});
const scene={networkTrams:[{x:entry.x,y:entry.y,dx:1,dy:0}],nearPeds:()=>[]};
Drivers.__tickOfflineBus(.05,scene);
assert.equal(Drivers.buses[0],interrupted,'occupied return entry admitted a new bus');
scene.networkTrams=[];
for(let i=0;i<100;i++)Drivers.__tickOfflineBus(.05,scene);
const replacement=Drivers.buses[0];
assert.equal(replacement.id,'sim:bus:N4:shape:1kz5mom:1:1');
assert.equal(replacement.servicePath,service);
assert.equal(replacement.r,back);
assert(replacement.distance>1&&replacement.fadeInRemaining===0,'new N4 departure stalled');
console.log('Coach passing, following and parallel rail clearance passed');
`)(require('node:assert/strict'));

// Red signals must hold both the perpendicular and diagonal approaches
// outside the Praga Boulevard bend.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const fleet=Drivers.buses.slice();
for(const id of ['8:shape:3m5mjx','7:shape:k57ogu']){
 const b=fleet.find(b=>b.r.id===id);
 if(id.startsWith('7:'))b.r=b.r.returnPath;
 const e=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===2.1&&q.node.y===63.72);
 const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(e.sig,e.dx,e.dy,i).red);
 Drivers.fleet.length=0;
 Drivers.buses.splice(0,Drivers.buses.length,b);
 Object.assign(b,{s:e.s-1.25,bay:0,wait:0,stopProfileSpeed:b.v});
 const scene={g:{vt},networkTrams:[],nearPeds:()=>[]};
 for(let i=0;i<40;i++)Drivers.__tickOfflineBus(.05,scene);
 assert.equal(b.waitReason,'signal');
 assert(b.s>e.s-1.25&&b.s<e.s-.72);
 const pose=Drivers.placeBus(b);
 if(e.dx<-.9)assert(Math.abs(e.s-b.s-1.12)<1e-6,'westbound service missed inner rail stop');
 for(const route of Trams.routes)for(const path of route.paths){
  const stop=path.stops.find(s=>s.n==='БУЛ. ПРАГА');
  if(!stop)continue;
  for(let i=-150;i<=150;i++){
   const p=Trams.__pointAt(path,stop.s+i*.02,1);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,pose,'tram',{...p,ang:Math.atan2(p.dy,p.dx)}),'tram clipped '+id+' at red');
  }
 }
 if(e.dx<-.9){
   // A through coach must stop before the longer van sweep. The
   // previous case starts beyond this line and protects the rail bend.
   Object.assign(b,{s:e.s-1.85,stopProfileSpeed:b.v});
   for(let i=0;i<60;i++)Drivers.__tickOfflineBus(.05,scene);
   assert.equal(b.waitReason,'signal');
   assert(Math.abs(e.s-b.s-1.49)<1e-6,'westbound coach missed outer turn setback');
   let crossed=false;
   for(let i=0;i<640&&b.s<e.s+.55;i++){
     scene.g.vt=vt+i*.05;
     const before=b.s;
     Drivers.__tickOfflineBus(.05,scene);
     if(!crossed&&b.s>before+1e-6){
       assert(!Drivers.phase(e.sig,e.dx,e.dy,scene.g.vt).red);
       assert(Drivers.__junctionHeld(b,e.node));
       crossed=true;
     }
   }
   assert(crossed&&b.s>=e.s+.55,'westbound coach did not resume');
 }
}
`)(require('node:assert/strict'));

// The returning N4 is projected between vertices. A semi can still
// own the intersection while waiting for trams on its exit.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='N4:shape:1kz5mom');
b.r=b.r.returnPath;
const event=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===2.1&&q.node.y===63.72);
assert(event.d>.15);
const graph=Drivers.__roundTest(),edge=id=>graph.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(1338892529),next=edge(81104257),kind='semi',lane=2;
const {off}=graph.laneOffset(e,lane,kind);
Drivers.fleet.length=0;
Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(b,{s:event.s-1.3,dir:1,bay:0,wait:0,stopProfileSpeed:b.v});
const vt=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(event.sig,event.dx,event.dy,i).red);
const scene={g:{vt},networkTrams:[],nearPeds:()=>[]};
for(let i=0;i<60;i++)Drivers.__tickOfflineBus(.05,scene);
assert.equal(b.waitReason,'signal');
assert(b.s>event.s-1.3);
const p=Drivers.placeBus(b);
for(let s=0;s<e.len+.8;s+=.005){
 const truck=Drivers.place(s<e.len?{e,next,kind,lane,off,s}:
   {e:next,prev:e,prevOff:off,kind,lane,off:graph.laneOffset(next,lane,kind).off,s:s-e.len});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,truck,b.kind,p),'semi clipped returning N4 at '+s);
}
`)(require('node:assert/strict'));

// A coach can reach the extended stop line from just outside the
// one-tile approach query in one step. Keep the queue off the rails.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const routes=Drivers.__busRoutes().filter(r=>Drivers.__busJunctionEvents(r).some(e=>e.node.x===80.63&&e.dx>.98));
assert.equal(routes.length,5);
for(const r of routes){
 const e=Drivers.__busJunctionEvents(r).find(e=>e.node.x===80.63&&e.node.y===21.45);
 const sweep=Drivers.__vehicleMovement({r,kind:r.kind},e.node,e);
 assert(sweep.strips?.length>1);
 const dim=VehicleGeometry.size(r.kind);
 let last=null;
 for(let i=-650;i<=55;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:e.s+i/100,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang),r.id+' left Dondukov');
  if(last)assert(Math.hypot(p.x-last.x,p.y-last.y)<.015,r.id+' lateral jump');
  if(i>=-520&&i<=-132)assert(RailGeometry.nearest(p.x,p.y).d>.32,r.id+' queue on rails');
  if(i>=-132)assert(sweep.strips.some(box=>{
   const dx=p.x-box.x,dy=p.y-box.y;
   return Math.abs(dx*e.dx+dy*e.dy)+dim.l<=box.halfLength+box.pad&&
     Math.abs(dy*e.dx-dx*e.dy)+dim.w<=box.halfWidth+box.pad;
  }),r.id+' outside reserved sweep');
  last=p;
 }
}
const b=Drivers.buses.find(b=>b.r.id==='2:shape:wvxt91');
Drivers.buses.splice(0,Drivers.buses.length,b);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===80.63&&e.node.y===21.45);
// A car at the ordinary stop line occupies the coach merge.
const edge=Drivers.__roundTest().edges.find(a=>a.id==='osm:1462612854:segment:0:forward');
const car={id:'merge-car',kind:'sedan',s:edge.len-.25,e:edge,lane:0,off:0};
Drivers.fleet.push(car);
Object.assign(b,{s:e.s-1.32,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
assert(!Drivers.__reserveVehicleCrossing(b,e.node,1.32,.34,{nearPeds:()=>[],networkTrams:[]},e));
assert(!Drivers.__junctionHeld(b,e.node));
Drivers.fleet.length=0;
Object.assign(b,{s:e.s-1.341,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
let crossed=false;
for(let i=0;i<320;i++){
 const t=2+.05*i,prior=b.s;
 Drivers.__tickOfflineBus(.05,{g:{vt:t},nearPeds:()=>[],networkTrams:[]});
 if(i===50)assert(Math.abs(e.s-b.s-1.32)<1e-6);
 if(prior<=e.s-1.32&&b.s>e.s-1.32){
  assert(Drivers.phase(e.sig,e.dx,e.dy,t).green);
  assert(Drivers.__junctionHeld(b,e.node));
  crossed=true;
 }
}
assert(crossed&&b.s>e.s+1);
`)(require('node:assert/strict'));
// Sweep both physical bodies through the mapped double track. Test all
// directions here, including the turn through the southwest stop line.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const coaches=Drivers.buses.filter(b=>b.num==='9'&&b.kind==='trolleybus'||b.r.id==='N4:shape:q9ztp5');
const seen=new Set(),routes=new Set();
Drivers.fleet.length=0;
for(const coach of coaches){
 const bend=coach.num==='N4';
 const e=Drivers.__busJunctionEvents(coach.r).find(q=>bend?
   q.node.x===80.36&&q.node.y===31.73:q.node.x===38.14&&q.node.y===55.04);
 if(!e||seen.has(coach.r.id))continue;
 seen.add(coach.r.id);
 const line=e.s-VehicleGeometry.size(coach.kind).l-Math.max(.045,e.setback);
 Drivers.buses.splice(0,Drivers.buses.length,coach);
 Object.assign(coach,{s:line-.02,bay:0,wait:0,stopProfileSpeed:coach.v});
 Drivers.__indexVehicles();
 let red=0;
 while(red<16&&!(Drivers.phase(e.sig,e.dx,e.dy,red).red&&Drivers.phase(e.sig,e.dx,e.dy,red+1).red))red+=.05;
 assert(red<16);
 for(let i=0;i<20;i++)Drivers.__tickOfflineBus(.05,{g:{vt:red+i*.05},nearPeds:()=>[],networkTrams:[]});
 assert(Math.abs(coach.s-line)<1e-6&&coach.waitReason==='signal','coach did not hold on red');
 const p=Drivers.placeBus(coach);
 assert(VehicleGeometry.roadClear(coach.kind,p.x,p.y,p.ang));
 for(const route of Trams.routes)for(const path of route.paths){
  for(let i=1;i<path.pts.length;i++){
   const [x,y]=path.pts[i];
   if(Math.hypot(x-p.x,y-p.y)>2+path.cum[i]-path.cum[i-1])continue;
   for(let s=path.cum[i-1];s<=path.cum[i];s+=.02){
    const q=Trams.__pointAt(path,s);
    if(Math.hypot(q.x-p.x,q.y-p.y)>1.25)continue;
    routes.add(route.id);
    assert(!VehicleGeometry.vehicleFootprintsOverlap(coach.kind,p,'tram',{...q,ang:Math.atan2(q.dy,q.dx)},.06),
      coach.r.id+' stopped on '+route.id+' at '+s);
   }
  }
 }
 if(bend){
  for(const id of ['TM20','TM56','TM22'])assert(routes.has(id));
  continue;
 }
 // A late-arriving tram waits outside the crossing until release.
 const path=Trams.routes.find(r=>r.id==='TM58').paths[0];
 const pose=s=>{
  const q=Trams.__pointAt(path,s);
  return {...q,ang:Math.atan2(q.dy,q.dx)};
 };
 assert(Drivers.__reserveVehicleCrossing(coach,e.node,e.s-line,.34,{nearPeds:()=>[],networkTrams:[]},e));
 let held=null;
 for(let s=47;s<50.4;s+=.02){
  if(Drivers.tramCrossingRoom(pose(s),.02,d=>pose(s+d))===0){held=s;break;}
 }
 assert(held!==null,'approaching tram ignored the trolleybus reservation');
 Drivers.__releaseJunction(coach);
 assert.equal(Drivers.tramCrossingRoom(pose(held),.02,d=>pose(held+d)),.02,'released tram remained blocked');
}
assert.equal(seen.size,3);
assert(routes.size>=9);
console.log('Line 9 and N4 stop line sweeps',Array.from(routes));
`)(require('node:assert/strict'));

// Both westbound routes wait clear of the northbound Opera approaches.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const opera=Drivers.__busRoutes().flatMap(r=>Drivers.__busJunctionEvents(r)
 .filter(e=>e.node.x===70.04&&e.node.y===22.48).map(e=>({r,e})));
const west=opera.filter(({e})=>e.dx<-.98),north=opera.filter(({e})=>e.dy<-.95);
assert.deepEqual(west.map(({r})=>r.num).sort(),['78','79']);
assert(north.some(({r})=>r.num==='11'));
for(const {r,e} of west){
 const s=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const a of north)for(let i=-100;i<=100;i++){
  const q=Drivers.placeBus({r:a.r,kind:a.r.kind,s:a.e.s+i*.01,bay:0});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,a.r.kind,q,.025),'Opera contact with '+a.r.id);
 }
}
`)(require('node:assert/strict'));

// Sweep every southbound return past the diagonal queue on line 94.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath].filter(Boolean));
const events=paths.flatMap(r=>Drivers.__busJunctionEvents(r)
 .filter(e=>e.node.x===37.88&&e.node.y===75.7).map(e=>({r,e})));
const queue=events.filter(({e})=>e.dx>.9),turns=events.filter(({e})=>e.dy>.95);
assert(queue.some(({r})=>r.num==='94')&&turns.some(({r})=>r.num==='94'));
const graph=Drivers.__roundTest();
const diagonal=graph.edges.find(e=>e.sourceWayId==='672412385');
const through=diagonal.b.out.find(e=>e.dx>.9);
for(const {r,e} of turns){
 const s=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(let lane=0;lane<diagonal.lanes;lane++){
  const off=graph.laneOffset(diagonal,lane,'semi').off;
  for(let d=-1;d<1;d+=.01){
   const c=d<0?{e:diagonal,next:through,s:diagonal.len+d,off,lane}:
     {e:through,prev:diagonal,prevOff:off,s:d,lane,off:graph.laneOffset(through,lane,'semi').off};
   const q=Drivers.place({...c,kind:'semi'});
   assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,'semi',q,.015),'return blocks diagonal lane '+lane);
  }
 }
}
const sweep=[];
for(const {r,e} of turns)for(let i=-100;i<=100;i++)
 sweep.push({kind:r.kind,p:Drivers.placeBus({r,kind:r.kind,s:e.s+i*.01,bay:0})});
for(const {r,e} of queue){
 const s=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,q.kind,q.p,.025),'turning coach contact '+r.id);
}
`)(require('node:assert/strict'));

// A southbound trolleybus at Krakra crosses the curved rail beyond
// the projected signal. Never release the reservation under its rear.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='4:shape:1740t4b');
Drivers.buses.splice(0,Drivers.buses.length,b);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===80.63&&e.node.y===21.45);
const body=VehicleGeometry.size(b.kind).l;
const ang=-1.734704,tram={x:80.74807,y:22.3875,dx:Math.cos(ang),dy:Math.sin(ang),source:'sim'};
Object.assign(b,{s:e.s-body-e.setback,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const scene={nearPeds:()=>[],networkTrams:[tram]};
assert(!Drivers.__reserveVehicleCrossing(b,e.node,e.s-b.s,body,scene,e));
assert.equal(b.approachBlock,'rail-crossing');
assert(!Drivers.__junctionHeld(b,e.node));
scene.networkTrams=[];
let crossed=false;
for(let i=0;i<640;i++){
 const t=2+i*.05;
 Drivers.__tickOfflineBus(.05,{...scene,g:{vt:t}});
 if(b.s>e.s+.8&&b.s<e.s+1.6){
  crossed=true;
  assert(Drivers.__junctionHeld(b,e.node),'released before rear cleared');
 }
 if(b.s>e.s+2.5)break;
}
assert(crossed&&b.s>e.s+2.5);
assert(!Drivers.__junctionHeld(b,e.node));
`)(require('node:assert/strict'));

// The westbound truck queue clears the recorded TM22 curve at Krakra.
new Function('assert',prefix+code+`
Drivers.build();
const graph=Drivers.__roundTest(),e=graph.edges.find(q=>q.sourceWayId==='541620979');
const rails=[{x:79.829961,y:21.521586,ang:.038975},{x:80.184815,y:21.592407,ang:.360597}];
assert.equal(e.lanes,1);
const off=graph.laneOffset(e,0,'semi').off;
assert(Math.abs(off)+VehicleGeometry.size('semi').w<=StreetGeometry.width(e.road)/2);
for(let s=0;s<e.len;s+=.02){
 const p=Drivers.place({e,kind:'semi',s,lane:0,off});
 assert(VehicleGeometry.roadClear('semi',p.x,p.y,p.ang));
 assert(RailGeometry.nearest(p.x,p.y).d>=.29);
 for(const tram of rails)assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'tram',tram,.005),'TM22 at '+s);
}
`)(require('node:assert/strict'));

// A tram queued outside the UASG block must leave the southwest
// crossing usable. A cab inside the crossing still takes priority.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.id==='204:shape:13v2x6c');
Drivers.buses.splice(0,Drivers.buses.length,b);
const e=Drivers.__busJunctionEvents(b.r).find(e=>e.node.x===56.87&&e.node.y===76.4);
const body=VehicleGeometry.size(b.kind).l;
Object.assign(b,{s:e.s-body-e.setback,bay:0,wait:0,stopProfileSpeed:b.v});
Drivers.__indexVehicles();
const tram={x:56.87,y:76.4,dx:.65,dy:.76,source:'sim',clearanceBlocked:true};
const scene={nearPeds:()=>[],networkTrams:[tram]};
assert(!Drivers.__reserveVehicleCrossing(b,e.node,e.s-b.s,body,scene,e));
assert.equal(b.approachBlock,'rail-crossing');
Object.assign(tram,{x:55.92,y:75.67});
for(let i=0;i<400&&b.s<e.s+1;i++){
 Drivers.__tickOfflineBus(.05,{...scene,g:{vt:110+i*.05}});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'tram',{...tram,ang:Math.atan2(tram.dy,tram.dx)},.06));
}
assert(b.s>e.s+.95,'stationary cab blocked green');
`)(require('node:assert/strict'));

// Diagonal services queue beyond the full northbound coach sweep.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const paths=Drivers.__busRoutes().flatMap(r=>[r,r.returnPath].filter(Boolean));
const entries=paths.flatMap(r=>Drivers.__busJunctionEvents(r)
 .filter(e=>e.node.x===24.46&&e.node.y===91.02).map(e=>({r,e})));
const queue=entries.filter(({e})=>e.dx<-.9),north=entries.filter(({e})=>e.dy<-.95);
assert(queue.some(({r})=>r.num==='204')&&north.some(({r})=>r.num==='94'));
const sweep=[];
for(const {r,e} of north)for(let i=-100;i<=100;i++)
 sweep.push({kind:r.kind,p:Drivers.placeBus({r,kind:r.kind,s:e.s+i*.01,bay:0})});
for(const {r,e} of queue){
 const s=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,q.kind,q.p,.025),'northbound coach contact '+r.id);
}
`)(require('node:assert/strict'));

// Diagonal bus paths cross the waiting lanes before the signal node.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
for(const id of ['422219428','157756032']){
 const e=graph.edges.find(e=>e.sourceWayId===id);
 const poses=[];
 for(const r of Drivers.__busRoutes())for(const ev of Drivers.__busJunctionEvents(r)){
  if(ev.node.x!==e.b.x||ev.node.y!==e.b.y||ev.dx>-.85)continue;
  for(let i=-120;i<=120;i++)poses.push(Drivers.placeBus({r,kind:r.kind,s:ev.s+i*.01,bay:0}));
 }
 assert(poses.length>=241);
 for(let lane=0;lane<e.lanes;lane++)for(const next of e.b.out){
  for(const kind of ['semi','sedan','hatch']){
   const s=e.len-graph.entryStopLine(e,next,VehicleGeometry.size(kind).l);
   const p=Drivers.place({kind,e,next,s,lane,off:graph.laneOffset(e,lane,kind).off});
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
   for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',q,.015),'diagonal crossing '+id);
  }
 }
}
`)(require('node:assert/strict'));

// An inbound coach at the end of the short service still occupies
// its carriageway while trolleybuses pass in the opposing direction.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const opposite=[];
for(const r of routes){
 const k=r.pts.findIndex(([x,y],i)=>i>0&&x>r.pts[i-1][0]&&Math.hypot(x-60.69,y-58.98)<.3);
 if(k<0||r.kind!=='trolleybus')continue;
 for(let i=-50;i<=170;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:r.cum[k]+i*.02,bay:0});
  if(Math.cos(p.ang+.842)>.98)opposite.push(p);
 }
}
assert(opposite.length>100);
for(const num of ['84','183']){
 const r=routes.find(r=>r.num===num&&r.pts[0][0]===60.69).returnPath;
 for(let i=0;i<126;i++){
  const p=Drivers.placeBus({r,kind:r.kind,s:r.len-i*.02,bay:0});
  assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
  for(const q of opposite)if(Math.abs(p.x-q.x)<1)
   assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,'trolleybus',q,.01),'terminal conflict '+num+' at '+i);
 }
}
`)(require('node:assert/strict'));

// A turning line 9 must clear every westbound queue at red.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const events=Drivers.__busRoutes().flatMap(r=>Drivers.__busJunctionEvents(r)
 .filter(e=>e.node.x===32.06&&e.node.y===67.51).map(e=>({r,e})));
const turn=events.find(({r,e})=>r.num==='9'&&e.dy>.95);
const west=events.filter(({e})=>e.dx<-.95);
assert(turn&&west.some(({r})=>r.num==='2'));
for(const {r,e} of west){
 const s=e.s-VehicleGeometry.size(r.kind).l-Math.max(.045,e.setback||0);
 const p=Drivers.placeBus({r,kind:r.kind,s,bay:0});
 assert(VehicleGeometry.roadClear(r.kind,p.x,p.y,p.ang));
 for(let i=-100;i<=100;i++){
  const q=Drivers.placeBus({r:turn.r,kind:turn.r.kind,s:turn.e.s+i*.01,bay:0});
  assert(!VehicleGeometry.vehicleFootprintsOverlap(r.kind,p,turn.r.kind,q,.025),'line 9 clips '+r.id);
 }
}
`)(require('node:assert/strict'));
// The TM58 curve cuts across the southbound Botev lane in the middle
// of the block. The car must wait before entering the swept area.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='317182842'&&e.sourceSegment===0);
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM58:0:0');
tr.s=100.52;tr.dir=1;tr.dwell=0;
const t=Trams.list().find(t=>t.id===tr.id);
assert(Math.hypot(t.x-6.46,t.y-29.51)<.025);
for(const kind of ['taxi','van','hatch','sedan']){
 const c={kind,e,next:e.b.out[0],s:.45,lane:0,off:g.laneOffset(e,0,kind).off,v:.55};
 const gap=g.railCurveRoom(c,{networkTrams:[t]},Infinity);
 assert(Number.isFinite(gap)&&gap>0);
 c.s+=gap;
 const p=Drivers.place(c);
 for(const q of Trams.departureSweep(t,6))
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06),kind+' waits on TM58');
 assert(g.railCurveRoom(c,{networkTrams:[t]},Infinity)<1e-6);
 assert.equal(g.railCurveRoom(c,{networkTrams:[]},Infinity),Infinity);
}
`)(require('node:assert/strict'));
// TM20 runs parallel to the queue before cutting across the last link.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='20568936');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM20:0:0');
tr.s=88;tr.dir=1;tr.dwell=0;
const t=Trams.list().find(t=>t.id===tr.id);
assert(Math.hypot(t.x-79.375,t.y-21.581)<.025);
for(const kind of ['semi','taxi','van','hatch','sedan','police']){
 const c={kind,e,next:e.b.out[0],s:e.len-VehicleGeometry.size(kind).l-.32,lane:0,off:g.laneOffset(e,0,kind).off,v:.55};
 const gap=g.railCurveRoom(c,{networkTrams:[t]},Infinity);
 assert(Number.isFinite(gap)&&gap>0);
 c.s+=gap;
 const p=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const q of Trams.departureSweep(t,6))
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06),kind+' waits on TM20');
 assert(g.railCurveRoom(c,{networkTrams:[t]},Infinity)<1e-6);
 assert.equal(g.railCurveRoom(c,{networkTrams:[]},Infinity),Infinity);
}
`)(require('node:assert/strict'));
// A trolleybus on the outer strip must clear a queued follower,
// while a car ahead on the merge still blocks admission.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='20568936');
const b=Drivers.buses.find(b=>b.r.id==='1:shape:5rnulw');
const event=Drivers.__busJunctionEvents(b.r).find(q=>q.dondukov);
Object.assign(b,{s:124.99805233307248,bay:0,dir:1,retired:false});
const p=Drivers.placeBus(b),body=VehicleGeometry.size(b.kind).l;
const c=Drivers.fleet[0];
Drivers.fleet.splice(1);Drivers.buses.splice(0,Drivers.buses.length,b);
Object.assign(c,{e,kind:'sedan',lane:0,off:g.laneOffset(e,0).off,next:e.b.out[0],prev:null,parking:null});
const R={networkTrams:[],nearPeds:()=>[]};
function admit(distance){
 c.s=(p.x-e.a.x)*e.dx+(p.y-e.a.y)*e.dy-distance;
 Drivers.__indexVehicles();
 return Drivers.__reserveVehicleCrossing(b,event.node,event.s-b.s,body,R,event);
}
assert(!admit(-.15),'car on merge did not block coach');
assert(!admit(.4),'overlapping rear did not block coach');
assert(admit(.58),'clear follower blocked coach');
`)(require('node:assert/strict'));

new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
// A northbound tram must clear a southbound truck. A southbound
// tram on the same track waits until the truck moves away.
{
 const e=graph.edges.find(q=>q.sourceWayId==='1001137134');
 const path=Trams.routes.find(r=>r.id==='TM33').paths[1];
 const truck={id:'truck',kind:'semi',e,lane:0,off:graph.laneOffset(e,0,'semi').off,s:.21};
 const p=Drivers.place(truck);
 Drivers.fleet.splice(0,Drivers.fleet.length,truck);
 Drivers.buses.length=0;
 Drivers.__indexVehicles();
 const pose=(s,dir)=>{
  const q=Trams.__pointAt(path,s,dir);
  return {...q,ang:Math.atan2(dir*q.dy,dir*q.dx)};
 };
 let held=null;
 const tram={};
 for(let s=path.len;s>0;s-=.01){
  const t=pose(s,1);
  if(Math.hypot(p.x-t.x,p.y-t.y)>1.4)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'tram',t,.015),'opposing TM33');
  const q=pose(s,-1);
  if(held===null&&Drivers.tramCrossingRoom(q,.01,d=>pose(s-d,-1),tram)===0)held=s;
 }
 assert.equal(tram.yieldingTo,truck.id);
 assert(held!==null&&!VehicleGeometry.vehicleFootprintsOverlap('semi',p,'tram',pose(held,-1),.06));
 Drivers.fleet.length=0;
 Drivers.__indexVehicles();
 assert.equal(Drivers.tramCrossingRoom(pose(held,-1),.01,d=>pose(held-d,-1),tram),.01);
}
`)(require('node:assert/strict'));
// The first car behind trolleybus 1 must leave the Krakra crossing
// unclaimed while the coach waits on the far side of the short link.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({shortLinkRoom,')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='20568936');
const link=e.b.out.find(q=>q.sourceWayId==='1462612854');
const exit=link.b.out.find(q=>q.sourceWayId==='541620978');
const through=exit.b.out.find(q=>q.sourceWayId==='951268898');
const b=Drivers.buses.find(b=>b.r.id==='1:shape:5rnulw');
Object.assign(b,{s:127.97796332879865,bay:0,dir:1,retired:false});
const kind='semi',body=VehicleGeometry.size(kind).l,remain=body+.16;
const c={kind,e,next:link,routeEdges:[link,exit,through],lane:0,off:g.laneOffset(e,0,kind).off,
 s:e.len-remain,v:.68,speed:.58,distance:0,stuck:0};
Drivers.fleet.splice(0,Drivers.fleet.length,c);
Drivers.buses.splice(0,Drivers.buses.length,b);
Drivers.__indexVehicles();
const scene={networkTrams:[],nearPeds:()=>[]};
const admit=t=>g.shortLinkRoom(c,remain,body,t,scene,Infinity,.05);
const light=link.b.signal;
const green=Array.from({length:16},(_,i)=>i).find(i=>Drivers.phase(light,link.dx,link.dy,i).green&&
 Drivers.phase(light,link.dx,link.dy,i+(remain+link.len)/c.v+.35).green);
assert(Number.isFinite(green));
assert(admit(green)<1e-6,'truck entered blocked crossing');
assert(!Drivers.__junctionHeld(c,link.b));
Drivers.buses.length=0;
Drivers.__indexVehicles();
assert.equal(admit(green),Infinity);
assert(Drivers.__junctionHeld(c,link.b));
`)(require('node:assert/strict'));
// Opposing buses follow slightly different chords on the diagonal
// boulevards. Check the actual axle headings and both road directions.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const graph=Drivers.__roundTest();
for(const [id,line] of [['280993924','8'],['53562670','8'],['53562668','94'],['1207733482','94'],['1206698202','94'],['1207733481','94']]){
 const paths=new Set(Drivers.__busRoutes().flatMap(r=>[r,r.returnPath]).filter(r=>r?.num===line));
 const edges=graph.edges.filter(e=>e.sourceWayId===id);
 assert.equal(edges.length,2);
 for(const e of edges){
  assert.equal(e.lanes,3);
  const prev=e.a.incoming.find(q=>q.dx*e.dx+q.dy*e.dy>.96),next=e.b.out.find(q=>q.dx*e.dx+q.dy*e.dy>.96);
  const poses=[];
  for(const r of paths)for(let s=0;s<r.len;s+=.04){
   const b=Drivers.placeBus({r,s,dir:1,bay:0,kind:'bus'});
   if(b.ux*e.dx+b.uy*e.dy>-.98)continue;
   const x=b.x-e.a.x,y=b.y-e.a.y,d=x*e.dx+y*e.dy;
   if(d<-.75||d>e.len+.75||Math.abs(x*e.dy-y*e.dx)>.5)continue;
   poses.push(b);
  }
  assert(poses.length>0,'missing opposing coach '+line+' on '+id);
  for(const kind of ['hatch','sedan','van','semi']){
   for(let lane=0;lane<e.lanes;lane++){
    const off=graph.laneOffset(e,lane,kind).off,prevOff=prev&&graph.laneOffset(prev,lane,kind).off;
    for(let i=0;i<=100;i++){
     const p=Drivers.place({e,prev,next,kind,lane,prevOff,off,s:e.len*i/100});
     assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),'curb '+id+' '+kind);
     for(const b of poses)
      assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'bus',b,.01),'coach '+line+' '+id+' '+kind+' '+i);
    }
   }
  }
 }
}
`)(require('node:assert/strict'));

// Both directions cross 6 September between mapped junctions.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.id==='osm:80062578:segment:1:forward');
for(const [id,x,y,ang] of [['TM23:1',43.01179,60.28082,-2.285888],['TM58:0',41.90664,59.52677,.855705]]){
 const tr=Trams.__fleet().find(t=>t.id==='tram:sim:'+id+':0');
 let nearest=Infinity;
 for(const dir of [-1,1])for(let s=0;s<tr.path.cum.at(-1);s+=.01){
  const p=Trams.__pointAt(tr.path,s,dir),d=Math.hypot(p.x-x,p.y-y);
  if(d<nearest&&(p.dx*Math.cos(ang)+p.dy*Math.sin(ang))*dir>0){nearest=d;tr.dir=p.dx*Math.cos(ang)+p.dy*Math.sin(ang)>0?1:-1;tr.s=s;}
 }
 assert(nearest<.01);
 tr.s-=tr.dir*.9;tr.dwell=0;
 const t=Trams.list().find(q=>q.id===tr.id);
 const poses=Trams.departureSweep(t,6);
 assert(poses.length>15);
 for(const kind of ['hatch','taxi','sedan','police','van','semi']){
  const c={kind,e,next:e.b.out[0],lane:0,off:g.laneOffset(e,0,kind).off,s:e.len-VehicleGeometry.size(kind).l-.73,v:.57};
  const gap=g.railCurveRoom(c,{networkTrams:[t]},Infinity);
  assert(gap>0&&gap<.1,id+' approaching '+kind);
  c.s+=gap;
  const p=Drivers.place(c);
  assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
  for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.06),kind+' waits on '+id);
  assert.equal(g.railCurveRoom(c,{networkTrams:[]},Infinity),Infinity);
 }
}
`)(require('node:assert/strict'));

// Trolleybus 2 is already past its stop when the lane beside it queues.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const b=Drivers.buses.find(b=>b.r.id==='2:shape:wvxt91');
Object.assign(b,{s:52.11524361392575,dir:1,wait:0,bay:1,layover:0,retired:false});
const p={x:70.5189129302293,y:24.815157578149684,ang:-1.7845938178394616};
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.length=0;Drivers.__indexVehicles();
const R={nearPeds:()=>[],networkTrams:[]},blocker={actor:{id:'queue'},kind:'sedan',p};
const start=b.s;
assert(VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus({...b,bay:0}),'sedan',p,0));
for(let i=0;i<35;i++){
 Drivers.__tickOfflineBus(.05,R,blocker);
 assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,Drivers.placeBus(b),'sedan',p,0),'occupied lane at '+i);
}
assert(b.s>start&&b.bay>0,'coach should advance without merging into the queue');
const held=b.s;
for(let i=0;i<35;i++)Drivers.__tickOfflineBus(.05,R);
assert(b.s>held&&b.bay<.01,'coach failed to merge after the queue cleared');
`)(require('node:assert/strict'));

// Replay arrival offsets on both sides of the UASG double-track bend.
// Each trial starts on the same simulated clock. The restored signal
// must not inherit the previous trial's 11 seconds of phase progression.
new Function('assert',prefix+code.replace('__busRoutes:', '__railSetback:railSetback,__busRoutes:')+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const b=Drivers.buses.find(b=>b.r.id==='72:shape:10mx8qj');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM33:1:0');
const light=Drivers.__busJunctionEvents(b.r).find(q=>q.node.x===58.52&&q.node.y===78.25);
assert(light?.sig,'missing UASG signal');
const line=light.s-VehicleGeometry.size(b.kind).l-Math.max(.045,light.setback||0,Drivers.__railSetback(light));
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
// The TM23 setback now holds the bus behind the rail sweep during red.
// Sample the coach's path through both tracks to check that it really
// waits while TM33 occupies that path, regardless of the signal phase.
const path=Array.from({length:64},(_,i)=>
  Drivers.placeBus({...b,s:line+(44-line)*(i+1)/64,bay:0,dir:1}));
// Keep both original clocks. Phase 2 starts the green before the bus
// reaches the stop line, so even the earliest tram must force a yield.
for(const phase of [0,12,2])
for(const start of [17.06,17.12,17.18,17.24,17.30,17.36,17.42,17.48,17.55,17.79,18,18.3,18.35,18.4,18.45,18.5,18.55,18.6]){
  Drivers.__releaseJunction(b);
  Object.assign(b,{v:.53,stopProfileSpeed:.53,s:41.5,wait:0,bay:0,dir:1,stop:1,layover:0,retired:false});
  Object.assign(tram,{dir:1,dwell:0,parked:false,speed:.426,s:start});
  let waiting=false,held=false,crossed=false,red=false;
  for(let i=0;i<220;i++){
    tram.s=start+i*.05*.426;
    const t=Trams.list()[0],vt=phase+i*.05,before=b.s;
    Drivers.__tickOfflineBus(.05,{g:{vt},nearPeds:()=>[],networkTrams:[t]});
    const p=Drivers.placeBus(b);
    const signal=Drivers.phase(light.sig,light.dx,light.dy,vt);
    const cab={...t,ang:Math.atan2(t.dy,t.dx)};
    const overlaps=q=>Drivers.__vehicleFootprintsOverlap('bus',q,'tram',cab,.01);
    const stopped=before===b.s&&Math.abs(line-b.s)<1e-6;
    if(stopped&&signal.red&&b.waitReason==='signal')red=true;
    if(phase===12||phase===0&&start>18.45)
      assert.notEqual(b.waitReason,'tram','unnecessary rail hold at '+phase+' / '+start);
    if(!crossed&&path.some(overlaps)){
      assert(b.s<=line+1e-6,'72 entered while TM33 occupied the crossing at '+vt);
      if(stopped)waiting=true;
      if(stopped&&signal.green&&b.waitReason==='tram')held=true;
    }
    if(before<=line+1e-6&&b.s>line+1e-6){
      assert(signal.green,'72 entered outside green at '+vt);
      crossed=true;
    }
    assert(!overlaps(p),'bus 72 struck by TM33 at step '+i);
  }
  const trial=' at phase '+phase+', TM33 start '+start;
  if(phase!==2)assert(red,'missed red stop'+trial);
  // At phase 12 every tram clears before green. At phase 0 only the
  // starts above 18.45 clear that early. Check every green conflict.
  if(phase===2||phase===0&&start<=18.45)assert(held,'72 failed to yield on green'+trial);
  assert(crossed&&!b.retired,'72 did not leave the UASG light'+trial);
  assert(waiting&&b.s>44,'bus must wait then clear both rails'+trial);
}
`)(require('node:assert/strict'));
console.log('Bus 72 yields to TM33 and clears UASG');

// Seed 42, second 134. Check the entire westbound chord against TM22.
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const b=Drivers.buses.find(b=>b.r.id==='79:shape:1yckbqu');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM22:0:0');
const poses=[];
for(let s=0;s<tr.path.len;s+=.01){
 const p=Trams.__pointAt(tr.path,s,1);
 if(Math.hypot(p.x-80,p.y-21)<4)poses.push({x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
}
assert(poses.length>100);
let prior;
for(let i=0;i<=500;i++){
 const p=Drivers.placeBus({...b,s:14+i*.01,bay:0});
 assert(VehicleGeometry.roadClear(b.kind,p.x,p.y,p.ang));
 if(prior)assert(Math.hypot(prior.x-p.x,prior.y-p.y)<.011,'route 79 lateral jump');
 for(const q of poses)assert(!VehicleGeometry.vehicleFootprintsOverlap(b.kind,p,'tram',q,.02),'79 crossed TM22 at '+i);
 prior=p;
}
`)(require('node:assert/strict'));
// TM51 approaches almost parallel, then its cab swings into the lane.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='317182842'&&e.sourceSegment===0);
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM51:0:0');
tr.dir=-1;tr.s=16.8;tr.dwell=0;
const t=Trams.list().find(t=>t.id===tr.id);
assert(t.dy<-.9&&Math.hypot(t.x-6.40,t.y-30.32)<.03);
for(const kind of ['taxi','van','hatch','sedan','police']){
 const c={kind,e,next:e.b.out[0],s:.45,lane:0,off:g.laneOffset(e,0,kind).off,v:.55};
 const gap=g.railCurveRoom(c,{networkTrams:[t]},Infinity);
 assert(gap>0&&Number.isFinite(gap),kind+' failed to yield to TM51');
 c.s+=gap;
 const p=Drivers.place(c);
 for(const q of Trams.departureSweep(t,7))
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',q,.02),kind+' waiting on TM51');
 assert(g.railCurveRoom(c,{networkTrams:[t]},Infinity)<1e-6);
 assert.equal(g.railCurveRoom(c,{networkTrams:[]},Infinity),Infinity);
}
`)(require('node:assert/strict'));

require('./test-nansen-bus-queue');

// Replay 61 arrival offsets at the Levski stadium crossing.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);
const b=Drivers.buses.find(b=>b.r.id==='604:shape:13v2x6c');
const tram=Trams.__fleet().find(q=>q.id==='tram:sim:TM34:1:0');
Drivers.fleet.length=0;Drivers.buses.splice(0,Drivers.buses.length,b);
Trams.__fleet().splice(0,Trams.__fleet().length,tram);
let yielded=0;
for(const start of Array.from({length:61},(_,i)=>68.8+i*.025)){
  Object.assign(b,{v:.55,stopProfileSpeed:.55,s:45.0,wait:0,bay:0,dir:1,stop:1,layover:0,retired:false});
  Object.assign(tram,{dir:1,dwell:0,parked:false,speed:.426,s:start});
  let held=0,arrived=false;
  for(let i=0;i<400;i++){
    Trams.update(.05);
    const t=Trams.list()[0];
    Drivers.__tickOfflineBus(.05,{g:{vt:11+(i+1)*.05},nearPeds:()=>[],networkTrams:[t]});
    const p=Drivers.placeBus(b);
    if(b.wait>0&&b.r.stops[b.stop]?.nodeId===387817267)arrived=true;
    if(tram.clearanceBlocked)held++;
    assert(!Drivers.__vehicleFootprintsOverlap('bus',p,'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.02),'bus 604 struck by TM34 at '+start+' step '+i);
  }
  if(held)yielded++;
  assert(tram.s>72&&arrived,'bus must clear both rails');
}
assert(yielded>=3);
`)(require('node:assert/strict'));
console.log('Bus 604 and TM34 clear the northern approach to UASG');

// A westbound trailer must wait before TM20 turns across Dondukov.
new Function('assert',prefix+code.replace('__roundTest:()=>({','__roundTest:()=>({railCurveRoom,')+`
Drivers.update(.001,null);Trams.fit(0,GRID);
const g=Drivers.__roundTest(),e=g.edges.find(e=>e.sourceWayId==='546580468');
const next=e.b.out.find(q=>q.sourceWayId==='1189693526');
const tr=Trams.__fleet().find(t=>t.id==='tram:sim:TM20:1:0');
let best=Infinity;
for(const d of [-1,1])for(let s=0;s<tr.path.len;s+=.01){
 const p=Trams.__pointAt(tr.path,s,d);
 const dist=Math.hypot(p.x-44.58853,p.y-25.42706);
 if(p.dy*d>.8&&dist<best){best=dist;tr.s=s;tr.dir=d;}
}
assert(best<.01);
tr.dwell=0;tr.speed=.426;
const t=Trams.list().find(t=>t.id===tr.id);
const c={kind:'semi',e,next,lane:0,off:g.laneOffset(e,0,'semi').off,v:.68,s:2.7252418165718635};
assert(VehicleGeometry.vehicleFootprintsOverlap('semi',Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)}));
c.s=e.len-VehicleGeometry.size(c.kind).l-1.1;
const gap=g.railCurveRoom(c,{networkTrams:[t]},Infinity);
assert(gap>0&&gap<.25);
c.s+=gap;
const pose=Drivers.place(c);
assert(VehicleGeometry.roadClear('semi',pose.x,pose.y,pose.ang));
const sweep=Trams.departureSweep(t,6);assert(sweep.length>0);
for(const q of sweep)assert(!VehicleGeometry.vehicleFootprintsOverlap('semi',pose,'tram',q,.06));
assert.equal(g.railCurveRoom(c,{networkTrams:[]},Infinity),Infinity);
`)(require("node:assert/strict"));
