'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),tr=fleet[0];
fleet.splice(1);
let steps=0,maxTurn=0;
for(const route of Trams.routes)for(const path of route.paths){
 let before=Trams.__pointAt(path,0);
 for(let s=.02;s<=path.len;s+=.02){
  const p=Trams.__pointAt(path,s);
  const dot=p.dx*before.dx+p.dy*before.dy;
  assert(Math.abs(Math.hypot(p.dx,p.dy)-1)<1e-8);
  const turn=Math.acos(Math.min(1,Math.abs(dot)));
  assert(turn<.06,route.num+' coach snapped at '+s);
  maxTurn=Math.max(turn,maxTurn);
  before=p;steps++;
 }
}
for(const num of ['3','4']){
 const route=Trams.routes.find(r=>r.num===num),path=route.paths.find(p=>p.pts[0][0]===8.75);
 Object.assign(tr,{route,path,s:path.cum[1]-.01,dir:1,bodySign:1,speed:.4,dwell:0,at:null,wheelDistance:2,travelDistance:2});
 let a=Trams.list()[0],reverse=false;
 for(let i=0;i<220;i++){
  Trams.update(.05);
  const b=Trams.list()[0];
  assert((a.dx*b.dx+a.dy*b.dy)*a.bodySign*b.bodySign>.99,'body flipped at turnback');
  assert(Math.cos(b.sweepFrom.ang-Math.atan2(b.dy,b.dx))>.99,"false rotation in traffic sweep");
  assert(Math.abs(b.wheelDistance-a.wheelDistance-(b.distance-a.distance)*a.bodySign)<1e-8);
  if(b.bodySign<0&&b.wheelDistance<a.wheelDistance)reverse=true;
  a=b;
 }
 assert(reverse,'tram did not roll back');
}
// Check exact ties at branches as well as positions between tracks.
const rails=RailGeometry.edges();
for(const [x,y] of rails.flatMap(e=>[e.a,e.b]).concat(Array.from({length:500},()=>[Math.random()*GRID,Math.random()*GRID]))){
 let expected=null,d=Infinity;
 for(const e of rails){
  const t=Math.max(0,Math.min(e.len,(x-e.a[0])*e.dx+(y-e.a[1])*e.dy));
  const px=e.a[0]+t*e.dx,py=e.a[1]+t*e.dy,dist=Math.hypot(x-px,y-py);
  if(dist<d){d=dist;expected={x:px,y:py,d,ux:e.dx,uy:e.dy,side:((x-px)*e.nx+(y-py)*e.ny)<0?-1:1};}
 }
 assert.deepEqual(RailGeometry.nearest(x,y),expected);
}
const checked=new Set();
let pairedSamples=0;
for(const route of Trams.routes)for(const path of route.paths)for(const [i,track] of path.tracks.entries()){
 if(!track||checked.has(track.run))continue;
 checked.add(track.run);
 const start=path.cum[i],end=path.cum[i+1];
 for(const dir of [-1,1]){
  let last;
  for(let s=start;s<end;s+=.02){
   const p=Trams.__pointAt(path,s,dir);
   assert(RailGeometry.nearest(p.x,p.y).d<.002,'tram left rendered rails');
   if(last){
    assert(Math.hypot(p.x-last.x,p.y-last.y)<.022,'turnout jumped');
    assert(p.dx*last.dx+p.dy*last.dy>Math.cos(.06),'turnout snapped');
   }
   if(s-start>3.1&&end-s>3.1){
    const q=Trams.__pointAt(path,s,-dir);
    assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',{...p,ang:Math.atan2(p.dy,p.dx)},
      'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),'opposing cars share a running track');
    pairedSamples++;
   }
   last=p;
  }
 }
}
assert(checked.size>=8&&pairedSamples>1000);
// All three western branch shapes meet the same directional rails.
const west=[];
for(const route of Trams.routes)for(const path of route.paths){
 const i=path.pts.findIndex(([x,y])=>x===6.25&&y===30);
 if(i<0)continue;
 const dir=path.pts[i+1][1]>30?1:-1;
 const poses=[];
 for(let j=-80;j<=20;j++){
  const p=Trams.__pointAt(path,path.cum[i]+dir*j*.05,1);
  poses.push({...p,ang:Math.atan2(p.dy,p.dx)});
 }
 west.push({dir,poses});
}
assert.equal(west.length,8);
assert.equal(west.filter(q=>q.dir===1).length,3);
for(const a of west)for(const b of west){
 if(a.dir!==1||b.dir!==-1)continue;
 for(const p of a.poses)for(const q of b.poses)
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),
    'western turnout contact at '+p.x+','+p.y);
}
// Short parallel links meet several staggered long approaches.
// Sweep opposing bodies through the join, including reversed services.
const links=[];
for(const route of Trams.routes)for(const path of route.paths){
 const i=path.pts.findIndex(([x,y])=>y===41.25&&(x===6||x===6.25));
 if(i<0)continue;
 const dir=Math.sign(path.pts[i+1][1]-41.25),s=path.cum[i];
 for(const d of [-1,1]){
  const a=Trams.__pointAt(path,s-.00001,d),b=Trams.__pointAt(path,s,d);
  assert(Math.hypot(a.x-b.x,a.y-b.y)<.001,'short link discontinuity');
 }
 links.push((offset,travel)=>{
   const p=Trams.__pointAt(path,s+dir*offset,dir*travel);
   return {...p,ang:Math.atan2(p.dy,p.dx)};
 });
}
assert.equal(links.length,6);
for(const a of links)for(const b of links)for(let i=-12;i<=36;i++){
 const p=a(i*.1,1);
 for(let j=-12;j<=12;j++)
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',b((i+j)*.1,-1)),
    'opposing tram contact at '+i+','+j);
}
// Praga Boulevard: verify joins from both directions on every service,
// including the short approach skipped by one of the line 1 shapes.
const praga=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(s=>s.n==='БУЛ. ПРАГА');
 if(!stop)continue;
 praga.push({path,s:stop.s,dx:Trams.__pointAt(path,stop.s,1).dx});
 for(let i=1;i<path.pts.length-1;i++){
  const [x,y]=path.pts[i];
  if(x>11||y<59||y>74)continue;
  for(const dir of [-1,1]){
   const a=Trams.__pointAt(path,path.cum[i]-.00001,dir),b=Trams.__pointAt(path,path.cum[i],dir);
   assert(Math.hypot(a.x-b.x,a.y-b.y)<.001,'Praga approach discontinuity');
  }
 }
}
const outbound=praga.filter(p=>p.dx>0),inbound=praga.filter(p=>p.dx<0);
assert.equal(outbound.length,3);
assert.equal(inbound.length,5);
for(const a of outbound)for(const b of inbound)for(let i=-80;i<180;i++){
 const p=Trams.__pointAt(a.path,a.s+i*.05,1);
 for(let j=-12;j<=12;j++){
  const q=Trams.__pointAt(b.path,b.s-i*.05+j*.1,1);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',{...p,ang:Math.atan2(p.dy,p.dx)},
   'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),'Praga platform clearance');
 }
}
// National Opera has one split shape opposite a single long edge.
// Check both sides of the split against the other service at staggered positions.
for(const id of ['TM20','TM22','TM56']){
 const paths=Trams.routes.find(r=>r.id===id).paths;
 const east=paths.find(p=>p.pts[17]?.[0]===58.25),west=paths.find(p=>p.pts[0][0]===GRID&&p.pts[8]?.[0]===79.75);
 const stop=p=>p.stops.find(q=>q.n.toLowerCase()==='национална опера').s;
 // At Central Market Hall the two GTFS branches diverge at staggered
 // endpoints. Check the continuous bed and both vehicle footprints.
 const market=p=>p.stops.find(q=>q.n==='Централни хали').s;
 const u=market(east),v=market(west);
 const from=Trams.__pointAt(east,u,1),to=Trams.__pointAt(west,v,1);
 for(let i=0;i<=20;i++){
  const t=i/20;
  const rail=RailGeometry.nearest(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t);
  assert(rail.d<=RailGeometry.HALF_BED,'gap in the Central Market Hall track bed');
 }
 for(let i=-100;i<=100;i++){
  const p=Trams.__pointAt(east,u+i*.03,1);
  for(let j=-14;j<=14;j++){
   const q=Trams.__pointAt(west,v-i*.03+j*.1,1);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',{...p,ang:Math.atan2(p.dy,p.dx)},
    'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),id+' Central Market Hall clearance '+i+'/'+j);
  }
 }
 const a=stop(east),b=stop(west);
 for(let i=-100;i<=100;i++){
  const p=Trams.__pointAt(east,a+i*.03,1);
  for(let j=-14;j<=14;j++){
   const q=Trams.__pointAt(west,b-i*.03+j*.1,1);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',{...p,ang:Math.atan2(p.dy,p.dx)},
    'tram',{...q,ang:Math.atan2(q.dy,q.dx)}),id+' National Opera clearance');
  }
 }
}
// Different services enter the same paired corridor at different points.
// Compare the whole overlap window, including nose and tail clearance.
const service=(id,i,x,y=52.5)=>{
 const path=Trams.routes.find(r=>r.id===id).paths.find(p=>p.pts[i]?.[0]===x&&p.tracks[i]);
 const a=path.pts[i],b=path.pts[i+1];
 return {path,s:path.cum[i]+(y-a[1])/(b[1]-a[1])*(path.cum[i+1]-path.cum[i])};
};
for(const [north,south] of [
 [service('TM32',13,2.25),service('TM55',17,6)],
 [service('TM32',15,6.5,34),service('TM32',1,6.25,34)],
 [service('TM23',13,19.25,39.4),service('TM40',5,8.25,39.4)],
 [service('TM23',8,58.5,70),service('TM24',15,37.75,70)]
]){
 for(let i=-100;i<=100;i++){
  const a=Trams.__pointAt(north.path,north.s+i*.01,1);
  const b=Trams.__pointAt(south.path,south.s+i*.01,1);
  assert(a.dx*b.dx+a.dy*b.dy<-.99);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',{...a,ang:Math.atan2(a.dy,a.dx)},
    'tram',{...b,ang:Math.atan2(b.dy,b.dx)}),'opposing services intersected');
 }
}
console.log({pairedSamples});
// The UASG stop is on a tight curve. Test each stationary coach against
// both opposing shapes, including a return trip on its own shape.
const approaches=Trams.routes.find(r=>r.id==='TM23').paths;
const footprint=p=>({x:p.x,y:p.y,ang:Math.atan2(p.dy,p.dx)});
// South of UASG a single GTFS shape serves both directions. Keep
// the turnback on its original point and check the passing window.
const southLead=approaches.find(p=>p.pts[0][1]===96);
for(let i=0;i<=1440;i++){
 const s=i*.01,p=Trams.__pointAt(southLead,s,1);
 if(!i)assert(Math.hypot(p.x-southLead.pts[0][0],p.y-96)<1e-8);
 if(s<3||s>11.4)continue;
 for(let j=-14;j<=14;j++){
  const q=Trams.__pointAt(southLead,s+j*.1,-1);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(q)),'south UASG opposing contact '+s+','+j);
 }
}
// Sveta Nedelya has three source alignments. Check all four served
// platforms against every through path, including the non-stopping TM33.
const nedelya=[];
for(const route of Trams.routes)for(const path of route.paths){
 const i=path.pts.findIndex(([x,y])=>x===25.5&&y===34.75);
 if(i<0)continue;
 const dir=path.pts[i-1][1]<34.75?1:-1;
 const stop=path.stops.find(q=>q.n==='ПЛ. СВ. НЕДЕЛЯ');
 nedelya.push({path,dir,stop,at:path.cum[i]});
 for(let k=i;Math.abs(path.cum[k]-path.cum[i])<4.9;k-=dir){
  for(const sign of [-1,1]){
   const p=Trams.__pointAt(path,path.cum[k],sign),q=Trams.__pointAt(path,path.cum[k]-1e-6,sign);
   assert(Math.hypot(p.x-q.x,p.y-q.y)<.00001,'Sveta Nedelya rail gap');
  }
 }
}
assert.equal(nedelya.length,5);
assert.equal(nedelya.filter(q=>q.stop).length,4);
for(const a of nedelya)if(a.stop)for(const sign of [-1,1]){
 const p=Trams.__pointAt(a.path,a.stop.s,a.dir*sign);
 for(const b of nedelya)for(let j=0;j<=450;j++){
  const q=Trams.__pointAt(b.path,b.at-j*.01*b.dir,-b.dir*sign);
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(q)),'Sveta Nedelya platform contact '+j);
 }
}

// Sweep opposing services through the northern approach, including
// the former shared switches at y=30.5 and 34.75 and both directional variants.
for(const a of nedelya)for(const b of nedelya){
 const sample=(r,d,sign)=>footprint(Trams.__pointAt(r.path,r.at-r.dir*d,r.dir*sign));
 const north=[],south=[];
 for(let i=-350;i<=900;i+=2){
  const p=sample(a,i/100,-1),q=sample(b,i/100,1);
  if(p.y>=29&&p.y<=36)north.push(p);
  south.push(q);
 }
 assert(north.length>80);
 for(const p of north)for(const q of south){
  if(Math.abs(p.y-q.y)>1.3)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),'northern approach contact '+JSON.stringify([p,q]));
 }
}

// All eleven Vitosha shapes share directional rails across the
// platform, including the two shorter variants that turn north.
const vitosha=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(q=>q.n==='БУЛ. ВИТОША');
 if(!stop)continue;
 const i=path.pts.findIndex(([x,y])=>(x===19||x===19.25)&&y===38.75);
 assert(i>0&&i<path.pts.length-1);
 for(const dir of [-1,1]){
  const at=path.cum[i],p=Trams.__pointAt(path,at,dir),q=Trams.__pointAt(path,at-1e-6,dir);
  assert(Math.hypot(p.x-q.x,p.y-q.y)<.00001,'Vitosha join discontinuity');
 }
 vitosha.push({path,s:stop.s});
}
assert.equal(vitosha.length,11);
for(const stationary of vitosha)for(const dir of [-1,1]){
 const p=Trams.__pointAt(stationary.path,stationary.s,dir);
 for(const moving of vitosha){
  const axis=Trams.__pointAt(moving.path,moving.s);
  const opposite=axis.dx*p.dx>0?-dir:dir;
  for(let j=-150;j<=150;j++){
   const q=Trams.__pointAt(moving.path,moving.s+j*.01,opposite);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(q)),'Vitosha platform contact '+j);
  }
 }
}

// Sweep both branches independently. Crossing movements between
// branches still require conflict reservations.
{
const rows=[];
for(const r of Trams.routes)for(const path of r.paths){
 const i=path.pts.findIndex(([x,y])=>x===25.5&&y>=39.5&&y<=39.75);
 if(i<0)continue;
 const dir=path.pts[i+1][0]>25.5?1:-1;
 const north=path.pts[i-dir][0]===25;
 rows.push({id:r.id+':'+r.paths.indexOf(path),north,at:(s,d)=>{
 const p=Trams.__pointAt(path,path.cum[i]+dir*s,dir*d);
 return {...p,ang:Math.atan2(p.dy,p.dx)};
 }})
}
assert.equal(rows.length,12);
assert.equal(rows.filter(r=>r.north).length,3);
for(const a of rows)for(const b of rows){
 if(a.north!==b.north||a.id>b.id)continue;

 for(let i=-45;i<=35;i++){
 const p=a.at(i*.05,1);
 for(let j=-28;j<=28;j++){
 const q=b.at((i+j)*.05,-1);
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),'Eastern turnout contact '+[a.id,b.id,i,j]);
 }}

}
for(const route of Trams.routes)for(const path of route.paths){
 for(let i=1;i<path.pts.length-1;i++){
  const [x,y]=path.pts[i];
  if(x<24||x>25.5||y<34.75||y>39.75)continue;
  for(const dir of [-1,1]){
   const at=path.cum[i],p=Trams.__pointAt(path,at,dir),q=Trams.__pointAt(path,at-1e-6,dir);
   assert(Math.hypot(p.x-q.x,p.y-q.y)<.00001,'Eastern rail gap '+[route.id,x,y,dir]);
  }
 }
}
}
// Shared vertices on the Garibaldi bend have several GTFS variants.
// Check both directions against every other shape at the central stop.
const garibaldi=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(q=>q.n==='ПЛ. ГАРИБАЛДИ');
 if(!stop)continue;
 for(const dir of [-1,1]){
  let last;
  for(let s=stop.s-7;s<stop.s+7;s+=.01){
   const p=Trams.__pointAt(path,s,dir);
   if(last&&p.x>=25.5&&p.x<=31&&p.y<=44.7){
    const step=Math.hypot(p.x-last.x,p.y-last.y);
    assert(step>.0075&&step<.011,'Garibaldi speed discontinuity');
    assert(p.dx*last.dx+p.dy*last.dy>Math.cos(.01),'Garibaldi heading discontinuity');
   }
   last=p;
  }
 }
 if(stop.y<43)garibaldi.push({path,s:stop.s});
}
assert.equal(garibaldi.length,10);
for(const {path,s} of garibaldi)for(const dir of [-1,1]){
 const p=Trams.__pointAt(path,s,dir);
 assert(Math.hypot(p.x-29.79,p.y-42.05)<VehicleGeometry.size('tram').l);
 for(const other of garibaldi){
  const q=Trams.__pointAt(other.path,other.s);
  const opposite=p.dy*q.dy>0?-dir:dir;
  for(let i=-75;i<=75;i++){
   const moving=Trams.__pointAt(other.path,other.s+i*.02,opposite);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(moving)),'Garibaldi platform contact');
  }
 }
}
// Two moving coaches can meet cab to cab before the platform.
const bendPaths=Trams.routes.flatMap(r=>r.paths).filter(p=>p.block&&p.block.arm!=='west');
assert.equal(bendPaths.length,12);
const bendSamples=dir=>bendPaths.map(path=>{
 const {origin,sign}=path.block;
 return Array.from({length:121},(_,i)=>
   footprint(Trams.__pointAt(path,origin+sign*(1+i*.04),dir*sign)));
});
const westbound=bendSamples(-1);
for(const a of bendSamples(1))for(const b of westbound)for(const p of a)for(const q of b){
 if(Math.abs(p.x-q.x)>1.5||Math.abs(p.y-q.y)>1.5)continue;
 assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.01),'Garibaldi moving cab contact');
}
// Opposing coaches must also clear each other past the platform, where
// the variants formerly converged on three different source vertices.
const exits=[];
for(const route of Trams.routes)for(const path of route.paths){
 const i=path.pts.findIndex(([x,y])=>x===31&&y===44.5||(x===31||x===30.75)&&y===44.75);
 if(i<0)continue;
 const dir=path.pts[i+1][1]>44?1:-1;
 for(const d of [dir,-dir]){
  const poses=[];
  for(let j=-80;j<=80;j++){
   const p=Trams.__pointAt(path,path.cum[i]+dir*j*.025,d);
   poses.push(footprint(p));
  }
  exits.push({poses,south:d===dir});
 }
}
assert.equal(exits.length,24);
for(const a of exits.filter(e=>e.south))for(const b of exits.filter(e=>!e.south)){
 for(let i=0;i<a.poses.length;i+=4)for(const q of b.poses)
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a.poses[i],'tram',q),'Garibaldi exit contact');
}
// The Slaveykov platforms straddle the join between paired corridors.
// Both source directions must stay on distinct rails through the vertex.
const slaveykov=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(q=>q.n==='ПЛ. СЛАВЕЙКОВ');
 if(!stop)continue;
 const i=path.pts.findIndex(([x,y])=>Math.hypot(x-38,y-54.5)<.4);
 assert(i>0&&i<path.pts.length-1);
 const at=path.cum[i];
 for(const dir of [-1,1]){
  const pose=Trams.__pointAt(path,at,dir),prior=Trams.__pointAt(path,at-1e-6,dir);
  assert(Math.hypot(pose.x-prior.x,pose.y-prior.y)<.00001,'Slaveykov rail discontinuity');
  const p=Trams.__pointAt(path,stop.s,dir);
  assert(Math.hypot(p.x-stop.x,p.y-stop.y)<VehicleGeometry.size('tram').l);
 }
 slaveykov.push({path,at,s:stop.s});
}
assert.equal(slaveykov.length,12);
for(const {path,s} of slaveykov)for(const dir of [-1,1]){
 const p=Trams.__pointAt(path,s,dir);
 for(const other of slaveykov){
  const q=Trams.__pointAt(other.path,other.at);
  const opposite=p.dy*q.dy>0?-dir:dir;
  for(let i=-135;i<=135;i++){
   const moving=Trams.__pointAt(other.path,other.at+i*.02,opposite);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(moving)),'Slaveykov platform contact');
  }
 }
}
// Sweep both NDK stop locations against all eight service paths.
// Include both approaches from Praga through the southwest turnout.
const palace=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(q=>q.n==='НДК');
 if(!stop)continue;
 const dir=Trams.__pointAt(path,stop.s).dx>0?1:-1;
 const anchor=path.pts.findIndex(([x,y])=>x===13&&y===75.5);
 assert(anchor>=0);
 const at=path.cum[anchor];
 const samples=[];
 for(let i=-92;i<=360;i++)samples.push(at-dir*i*.05);
 samples.push(stop.s);
 palace.push([-1,1].map(side=>samples.map(s=>footprint(Trams.__pointAt(path,s,side*dir)))));
}
assert.equal(palace.length,8);
// Both inner bed edges meet along the arc, even when build() reverses
// the source segment for deduplication.
const curveBeds=RailGeometry.edges().filter(e=>e.bedShift);
for(const angle of [-.6,-.3,0,.3,.6]){
 const x=13.45+1.6*Math.cos(angle),y=78.25+1.6*Math.sin(angle);
 const sides=new Set();
 for(const e of curveBeds){
  const along=(x-e.a[0])*e.dx+(y-e.a[1])*e.dy;
  if(along<-.02||along>e.len+.02)continue;
  const d=(x-e.a[0])*e.nx+(y-e.a[1])*e.ny;
  if(Math.abs(d-e.bedShift)<=RailGeometry.HALF_BED+Math.abs(e.bedShift)+.002)
    sides.add(Math.sign(e.a[0]-x));
 }
 assert.equal(sides.size,2,'NDK median gap');
}
for(const [west] of palace)for(const [,east] of palace){
 for(const a of west)for(const b of east){
  if(Math.abs(a.x-b.x)>1.4||Math.abs(a.y-b.y)>1.4)continue;
  assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'NDK contact '+JSON.stringify([a,b]));
 }
}
// Macedonia Square has staggered platform approaches and several
// services that share only part of the eastern corridor.
// A southbound through tram waiting north of the turnout must leave
// room for every returning cab, including the TM51 reverse curve.
{
 const paths=Trams.routes.flatMap(r=>r.paths),waiting=[];
 for(const path of paths)if(path.square?.arm==='through'){
  for(const dir of [-1,1]){
   const p=Trams.__pointAt(path,dir>0?path.square.low:path.square.high,dir);
   if(p.y<40)waiting.push(footprint(p));
  }
 }
 assert(waiting.length>0);
 let sampled=0;
 for(const path of paths)if(path.terminal||path.square?.arm==='north'){
  for(let i=0;i<path.pts.length-1;i++){
   const [x,y]=path.pts[i],[u,v]=path.pts[i+1];
   if(Math.min(x,u)>9||Math.max(x,u)<4||Math.min(y,v)>41||Math.max(y,v)<35)continue;
   for(let s=path.cum[i];s<path.cum[i+1];s+=.01)for(const dir of [-1,1]){
    const p=Trams.__pointAt(path,s,dir);
    if(p.y<35||p.y>41||p.dy*dir>=0)continue;
    sampled++;
    for(const q of waiting)assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',q,'tram',footprint(p),.01),
      'Macedonia waiting cab fouls northbound return');
   }
  }
 }
 assert(sampled>100);
}
// Sweep both eastern waiting tracks against the opposite branch.
// TM55's diagonal entry must stay clear of TM24's outbound rear.
{
 const paths=Trams.routes.flatMap(r=>r.paths).filter(p=>['north','south'].includes(p.square?.arm));
 for(const arm of ['north','south']){
  const sweep=[];
  for(const path of paths.filter(p=>p.square.arm!==arm)){
   const {low,high}=path.square;
   const dir=Trams.__pointAt(path,low).x<7?1:-1;
   for(let s=low-2;s<high+2;s+=.02)sweep.push(footprint(Trams.__pointAt(path,s,dir)));
  }
  assert(sweep.length>100);
  for(const path of paths.filter(p=>p.square.arm===arm)){
   const {low,high}=path.square;
   const dir=Trams.__pointAt(path,low).x<7?-1:1;
   for(let i=0;i<=50;i++){
    const p=footprint(Trams.__pointAt(path,(dir>0?low:high)-dir*i*.02,dir));
    for(const q of sweep)if(Math.abs(p.x-q.x)<1.6)
     assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.015),'Macedonia '+arm+' approach blocked');
   }
  }
 }
}
const macedonia=[];
for(const route of Trams.routes)for(const path of route.paths){
 const stop=path.stops.find(q=>q.n==='ПЛ. МАКЕДОНИЯ'&&q.x>8);
 if(stop)macedonia.push({path,s:stop.s});
}
assert.equal(macedonia.length,12);
// The two variants west of the platform turn at different distances.
// The common portion should contribute just one rail and wire per side.
for(const y of [40,40.25]){
 const leads=[6.75,7].map(x=>RailGeometry.runningSegment([x,y],[8.75,y]).run);
 for(const side of [-1,1]){
  const segments=leads.map(run=>{
   const {pts}=run.bend[side>0?1:0];
   return pts.slice(-2);
  });
  assert.deepEqual(segments[0],segments[1]);
  const [a,b]=segments[0];
  const at=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<1e-6;
  assert.equal(rails.filter(e=>at(e.a,a)&&at(e.b,b)||at(e.a,b)&&at(e.b,a)).length,1);
 }
}
for(const {path,s} of macedonia)for(const dir of [-1,1]){
 const p=Trams.__pointAt(path,s,dir);
 for(const other of macedonia){
  const q=Trams.__pointAt(other.path,other.s);
  const opposite=p.dx*q.dx>0?-dir:dir;
  for(let i=-75;i<=75;i++){
   const moving=Trams.__pointAt(other.path,other.s+i*.02,opposite);
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(moving)),'Macedonia platform contact '+i);
  }
 }
}
let platforms=0;
for(const r of Trams.routes)for(const path of r.paths){
 const stop=path.stops.find(s=>s.n==='УАСГ');
 if(!stop)continue;
 platforms++;
 for(const dir of [-1,1]){
  const p=Trams.__pointAt(path,stop.s,dir);
  assert(Math.hypot(p.x-stop.x,p.y-stop.y)<VehicleGeometry.size('tram').l);
  for(const other of approaches){
   const inbound=other.pts[0][1]>70;
   const d=inbound===(path.pts[0][1]>70)?-dir:dir;
   let last;
   for(let i=0;i<=600;i++){
    const q=Trams.__pointAt(other,inbound?13+i*.01:other.len-i*.01,d);
    assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',footprint(p),'tram',footprint(q)),'UASG platform contact');
    if(last){
     assert(Math.hypot(q.x-last.x,q.y-last.y)<.011,'UASG jump');
     assert(q.dx*last.dx+q.dy*last.dy>Math.cos(.03),'UASG snap');
    }
    last=q;
   }
  }
 }
}
assert.equal(platforms,12);
console.log({steps,maxTurnDegrees:maxTurn*180/Math.PI});
// Approaches to the Vitosha triangle from east and north.
// Vary insertion order independently of arrival time.
{
 const results=[];
 for(const reverse of [false,true])for(const offset of [-1,0,1]){
  const pair=[['TM23',0,1],['TM34',0,-1]].map(([id,index,dir],j)=>{
   const route=Trams.routes.find(r=>r.id===id),path=route.paths[index];
   const i=path.pts.findIndex(([x,y])=>x===25.5&&y===39.5);
   const target=path.cum[i]+(j?1:.6);
   return {id,route,path,s:target-dir*(4+(j?offset:0)),dir,dwell:0,speed:.4,target};
  });
  fleet.splice(0,fleet.length,...(reverse?pair.slice().reverse():pair));
  let waits=0;
  for(let step=0;step<550;step++){
   Trams.update(.05);
   const [a,b]=pair.map(t=>footprint(Trams.__pointAt(t.path,t.s,t.dir)));
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'Vitosha crossing contact '+[offset,step]);
   if(pair.some(t=>t.clearanceBlocked))waits++;
  }
  assert(pair.every(t=>(t.s-t.target)*t.dir>2),'Vitosha crossing starved');
  results.push(waits);
 }
 assert.deepEqual(results.slice(0,3),results.slice(3));
}
// TM55 uses two differently segmented shapes at Macedonia Square.
// Compare opposing bodies throughout the platform and both bends.
{
 const paths=Trams.routes.find(r=>r.id==='TM55').paths;
 const poses=paths.map(path=>{
   const i=path.pts.findIndex(([x,y])=>x===2.75&&y===60);
   assert(i>0&&i<path.pts.length-1);
   const sign=path.pts[i+1][1]<60?1:-1;
   return [-1,1].map(dir=>{
     const list=[];
     for(let j=0;j<=490;j++){
       const p=Trams.__pointAt(path,path.cum[i]+sign*j*.05,dir*sign);
       list.push({...p,ang:Math.atan2(p.dy,p.dx)});
     }
     return list;
   });
 });
 assert.equal(poses.length,2);
 for(const [a] of poses)for(const [,b] of poses)for(const p of a)for(const q of b){
   if(Math.abs(p.y-q.y)>1.4||Math.abs(p.x-q.x)>1.4)continue;
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.01),'TM55 Macedonia contact '+[p.x,p.y]);
 }
}
// Opposing TM55 cabs across the northern lead, including the 297s encounter.
{
 const path=Trams.routes.find(r=>r.id==='TM55').paths[0];
 const i=path.pts.findIndex(([x,y])=>x===24&&y===39.5);
 assert(i>0);
 for(let j=25;j<=80;j++){
  const p=footprint(Trams.__pointAt(path,path.cum[i]+j*.05,1));
  for(let k=10;k<=98;k++){
   const q=footprint(Trams.__pointAt(path,path.cum[i]+k*.05,-1));
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q),'TM55 approach contact '+[j,k]);
  }
 }
}
// Unequal northern chords on lines 18 and 27. Sweep both arrival
// distances independently across the shared straight and southern join.
for(const id of ['TM34','TM55']){
 const [long,short]=Trams.routes.find(r=>r.id===id).paths;
 const north=long.cum.at(-2),south=short.cum[1];
 assert(long.endS<long.len&&short.startS>0);
 const samples=[];
 for(let i=-40;i<=160;i++)samples.push(footprint(Trams.__pointAt(long,north+i*.05,1)));
 for(let j=-40;j<=Math.floor((south-short.startS)/.05);j++){
  const q=footprint(Trams.__pointAt(short,south-j*.05,1));
  for(const p of samples)assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',p,'tram',q,.01),
    id+' northern chord contact '+[p.x,p.y,q.x,q.y]);
 }
}
// Both TM28 shapes at Vazrazhdane, including the seed 0 encounter at 99s.
// Sweep independently so changing arrival times cannot hide a contact.
{
 const paths=Trams.routes.find(r=>r.id==='TM28').paths;
 for(const dir of [-1,1]){
  const sweeps=paths.map(path=>{
   const poses=[];
   for(let s=0;s<path.len;s+=.04){
    const p=Trams.__pointAt(path,s,dir);
    if(p.x>3.75&&p.y>19)poses.push(footprint(p));
   }
   assert(poses.length>180);
   return poses;
  });
  for(const a of sweeps[0])for(const b of sweeps[1]){
   assert(!VehicleGeometry.vehicleFootprintsOverlap('tram',a,'tram',b),'TM28 platform contact '+dir);
  }
 }
}
`)(assert);
