'use strict';
// Calendar traces, seeds 0, 1, 42. A 36-millitile exit used to pull a
// trailer backwards .24 tiles in one frame. A short U-turn on Rakovski
// and a Botev van crossing the kerb fallback both exceeded 45°/frame.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),fleet=Drivers.fleet;
const pair=(from,to,direction='forward')=>{
 const a=g.edges.find(e=>e.sourceWayId===String(from)&&e.direction===direction&&e.b.out.some(b=>b.sourceWayId===String(to)));
 assert(a,from+' to '+to);
 return [a,a.b.out.find(b=>b.sourceWayId===String(to))];
};
const cases=[
 // The junction restored from OSM 3423797817 clips into a short
 // one-way exit. Test both arms right through the shared road.
 [20270542,253348562],[253348562,253348562],
 [1198097538,1198097536],[157725692,953081791],[1234144805,1234144805],
 [541620980,1041898722],[1041898722,96644678],[936872652,686398511],
 [936872672,288275769],[546579788,1289683093],[258888366,258888784],
 [1289683093,258888366],[258888784,546579788],[951273141,404864480],
 [215631370,1223449811,'reverse'],[951274609,673196825],[1189693525,546580469],
 [20210176,20210176,'reverse'],[15067574,15067574,'reverse'],
 [157740235,584384490],[480520074,480520074],[584384490,584384491],
 [15067169,951270565],[17364799,609935113],[451618682,431859927],
 // Tight turns where a wider fit would reach behind the stop line.
 [936872660,936872661],[260618020,19848691],[671108374,362916615],
 [20210179,253348562,'reverse'],[157690212,1291695470],[297760943,157740286],
 [431859927,283133452],[1232453510,20310768,'reverse'],
 // Unclamped joins that reverse during the blend or pop sideways
 // when the outside corner reaches the kerb.
 [1054414078,22878513],[630209980,685760949],[157725694,669871283,'reverse'],
 [33851629,694793403],[292556575,904431777],[467920005,538215080],
 [1341771838,256185602],[280653328,19790670],[1343025303,281197482,'reverse'],
 [1462612854,671108370],[1223449813,1223449811,'reverse'],
 // Equal-offset van corners, a shallow merge and sharp trailer
 // turns where a single frame of kerb fallback caused a jump.
 [255064828,693625369,'reverse'],[305211079,914369448],
 [157740322,1315708659,'reverse'],[157690174,749217714],
 [603512964,673724111,'reverse'],[1128202025,22893222],
 [451756746,1128202025],[451756746,1128202026],[1002077562,980089237,'reverse'],
 [1223449813,215631370,'reverse'],[1223449815,1223449814],
 // Offset centre lines meet more than .65 tiles behind the node.
 [53562667,53562668],[608968959,81104257],
 // Westbound merges alongside the diagonal trolleybus queue.
 [672412404,459903185],[220886123,769446292,'reverse'],[283133452,220886123],
 // The offset merges carry the rear corner past the cab and the rail.
 [950163404,280998224,'reverse'],[673181475,673170247],
 // Opposing carriageways at Serdika and on Tsarigradsko.
 [566099550,17364799],[667945916,1206698203],
 // Inside merges, including the .03 tile exit at Vazrazhdane.
 [904431766,1198097537,'reverse'],[950288597,630209975],[951273141,670304475],
 [28107587,503016672,'reverse'],[538086282,81104257,'reverse']
];
const delta=(a,b)=>Math.atan2(Math.sin(b.ang-a.ang),Math.cos(b.ang-a.ang));
const ahead=(p,q)=>(q.x-p.x)*Math.cos(p.ang)+(q.y-p.y)*Math.sin(p.ang);
let checks=0,steps=0,maxTravel=0,maxYaw=0,wraps=0;
for(const ids of cases){
 const [a,b]=pair(...ids);
 let count=0;
 for(const kind of ['hatch','sedan','police','taxi','van','semi'])for(let lane=0;lane<a.lanes;lane++){
  if(!g.legalTurn(a,b,kind))continue;
  const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
  const approach={kind,e:a,next:b,lane,off},exit={kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off};
  const move=Drivers.__vehicleMovement(approach,a.b);
  const label=ids+' '+kind+' '+lane;
  const at=d=>Drivers.place(d<0?{...approach,s:a.len+d}:{...exit,s:d});
  const wide=ids[0]===53562667&&lane===2||ids[0]===608968959&&lane<2;
  const longExit=lane===1&&(ids[0]===950288597||ids[0]===951273141&&ids[1]===670304475&&kind==='semi');
  const reach=wide||longExit ? .9 : ids[0]===673181475 ? .55 : .48;
  if(longExit)assert(move.turnExit>=.9,label+' unprotected exit');
  const span=Math.min(reach,a.len/2),end=Math.min(reach,b.len/2);
  if(wide){
    assert(move.turnExit>=.9,label+' unprotected exit');
    for(const [p,q] of move.segments)
      assert(Math.hypot(p.x-q.x,p.y-q.y)>=.9-1e-8,label+' too short');
  }
  const dim=VehicleGeometry.size(kind);
  let prev=null,turn=0;
  // Preserve the same spatial resolution on the widest turns.
  // Sample the sharpest angular changes at twice that resolution.
  const sharpVan=kind==='van'&&(ids[0]===1128202025||ids[0]===1223449815);
  const sharpMerge=ids[0]===608968959&&lane===3||
    ids[0]===950288597||ids[0]===951273141&&ids[1]===670304475||
    ids[0]===538086282||ids[0]===904431766;
  const samples=sharpMerge ? 2048 : wide||sharpVan||longExit||ids[0]===673181475 ? 1024 : 512;
  for(let i=0;i<=samples;i++){
   const d=(span+end)*i/samples-span,p=at(d);
   assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),label+' off road');
   if(prev){
    assert(ahead(prev,p)>0,label+' reversed at '+d);
    assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.007,label+' jumped at '+d);
    assert(Math.abs(delta(prev,p))<.04,label+' snapped at '+d);
    if(Math.abs(prev.ang-p.ang)>Math.PI)wraps++;
    turn+=delta(prev,p);
   }
   const strip=move.strips[+(d>=0)];
   if(strip){
    const c=Math.cos(strip.ang),s=Math.sin(strip.ang),x=p.x-strip.x,y=p.y-strip.y;
    const h=Math.abs(Math.sin(p.ang-strip.ang)),w=Math.abs(Math.cos(p.ang-strip.ang));
    assert(Math.abs(x*c+y*s)+dim.l*w+dim.w*h<=strip.halfLength+strip.pad,label+' outside length');
    assert(Math.abs(y*c-x*s)+dim.l*h+dim.w*w<=strip.halfWidth+strip.pad,label+' outside width');
   }else{
    const arm=d<0?a:b;
    assert(Math.hypot(p.x-a.b.x-d*arm.dx,p.y-a.b.y-d*arm.dy)+Math.hypot(dim.l,dim.w)<=move.radius,
      label+' outside disc');
   }
   prev=p;checks++;
  }
  if(a.twin===b)assert(Math.abs(Math.abs(turn)-Math.PI)<1e-5,label+' U-turn lost its heading');
  count++;
 }
 assert(count>=5,'missing test bodies '+ids);
}
assert(wraps>0,'must sample heading wrap across +/- PI');
// Use real driver admission and carStepPose across the junction. Start
// with an unopposed green and a fast car about to enter each turn.
for(const [from,to,kind,direction,lane=0] of [
 [1198097538,1198097536,'semi'],[157725692,953081791,'police'],
 [1234144805,1234144805,'hatch'],[936872652,686398511,'van'],
 [936872672,288275769,'van'],[951273141,404864480,'semi'],
 [215631370,1223449811,'van','reverse'],
 [1054414078,22878513,'sedan'],
 [157725694,669871283,'police','reverse'],[33851629,694793403,'taxi'],
 [292556575,904431777,'van'],
 [1341771838,256185602,'hatch'],[280653328,19790670,'sedan'],
 [1343025303,281197482,'hatch','reverse'],[1462612854,671108370,'van'],
 [1223449813,1223449811,'sedan','reverse'],
 [255064828,693625369,'van','reverse'],[305211079,914369448,'van'],
 [157690174,749217714,'sedan'],[1002077562,980089237,'van','reverse'],
 [451756746,1128202026,'semi','forward',1],[672925939,300226733,'van','forward',1],
 [1128202025,22893222,'van','forward',1],[1223449815,1223449814,'van'],
 [1510873265,1510873262,'hatch'],[1510873265,1510873262,'van'],
 [53562667,53562668,'van','forward',2],[608968959,81104257,'hatch'],
 [608968959,81104257,'taxi','forward',1],[608968959,81104257,'sedan','forward',3],
 [672412404,459903185,'van','forward',1],[672412404,459903185,'hatch','forward',2],
 [220886123,769446292,'taxi','reverse',1],[220886123,769446292,'hatch','reverse',2],
 [283133452,220886123,'sedan','forward',1],[283133452,220886123,'van','forward',2],
 [950163404,280998224,'van','reverse'],[950163404,280998224,'hatch','reverse'],
 [673181475,673170247,'taxi'],[673181475,673170247,'semi'],
 [566099550,17364799,'van'],[667945916,1206698203,'sedan'],
 [904431766,1198097537,'van','reverse'],[950288597,630209975,'hatch','forward',1],
 [951273141,670304475,'semi','forward',1],
 [28107587,503016672,'van','reverse',1],[538086282,81104257,'van','reverse',2]
]){
 const [e,next]=pair(from,to,direction);
 assert(g.allowed(e,kind)&&g.legalTurn(e,next,kind),from+' illegal '+kind);
 const wide=from===53562667||from===608968959||from===673181475||
  from===950288597||from===951273141&&to===670304475;
 const c={id:'fixture:'+from,e,next,kind,lane,off:g.laneOffset(e,lane,kind).off,s:e.len-Math.min(wide ? 1.3 : .6,e.len*.5),
   speed:.74,v:.74,chosen:true,seed:42,choice:0,stuck:0,distance:0,junctions:new Set(),routeEdges:[next],goal:null};
 fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 if(e.b.signal)while(!Drivers.phase(e.b.signal,e.dx,e.dy,R.g.vt).green&&R.g.vt<16)R.g.vt+=.05;
 let p=Drivers.place(c),passed=false;
 for(let i=0;i<500;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  const q=Drivers.place(c),travel=Math.hypot(q.x-p.x,q.y-p.y),yaw=Math.abs(delta(p,q));
  assert(travel<.07&&yaw<.28,from+' excessive step '+travel+' yaw '+yaw);
  if(travel>1e-8)assert(ahead(p,q)>0,from+' reversed in controller');
  maxTravel=Math.max(maxTravel,travel);maxYaw=Math.max(maxYaw,yaw);steps++;
  if(c.e===next&&c.s>=Math.min(next.len*.45,wide ? 1.05 : .45)||c.prev===next){passed=true;break;}
  p=q;
 }
 assert(passed,from+' failed to clear the turn '+c.waitReason);
 Drivers.__releaseJunction(c);
}
// The outer Botev van briefly fell back to the kerb clamp just
// .131 tiles after the join. Scan both lanes and all admitted bodies
// at finer spacing than this sub-millitile excursion.
{
 const [e,next]=pair(672925939,300226733);
 assert.equal(e.lanes,2);
 for(const kind of ['hatch','sedan','police','taxi','van','semi']){
  if(!g.allowed(e,kind)||!g.legalTurn(e,next,kind))continue;
  for(let lane=0;lane<e.lanes;lane++){
   const off=g.laneOffset(e,lane,kind).off,target=g.laneOffset(next,lane,kind);
   let p;
   for(let i=0;i<=4096;i++){
    const d=i*(e.len*.5+.48)/4096-e.len*.5;
    const q=Drivers.place(d<0?{kind,e,next,s:e.len+d,lane,off}:
      {kind,e:next,s:d,lane:target.idx,off:target.off,prev:e,prevOff:off});
    assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang),kind+' off Botev');
    if(p){
     assert(ahead(p,q)>0,kind+' reversed on Botev');
     assert(Math.hypot(q.x-p.x,q.y-p.y)<.007&&Math.abs(delta(p,q))<.04,kind+' snapped on Botev');
    }
    p=q;
    checks++;
   }
  }
 }
}
// Seed 0, car 20 previously hit the taxi's queue on the .03 tile exit.
// Keep the swept van clear of both queued lanes, including vehicles
// that still straddle the upstream turn at the new stop line.
const [a,b]=pair(904431766,1198097537,'reverse');
const [e,next]=pair(1390469245,658247783),prev=e.a.incoming[0];
const off=g.laneOffset(a,0,'van').off,target=g.laneOffset(b,0,'van');
for(const kind of ['hatch','sedan','police','taxi','van'])for(let lane=0;lane<e.lanes;lane++){
 const line=g.entryStopLine(e,next,VehicleGeometry.size(kind).l);
 assert(line>0&&line<e.len);
 const q=Drivers.place({kind,e,next,prev,lane,s:e.len-line,
   off:g.laneOffset(e,lane,kind).off,prevOff:g.laneOffset(prev,lane,kind).off});
 assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang));
 for(let i=0;i<=512;i++){
  const d=-a.len*.5+(a.len+b.len)*.5*i/512;
  const p=Drivers.place(d<0?{e:a,s:a.len+d,lane:0,next:b,kind:'van',off}:
    {e:b,s:d,lane:target.idx,prev:a,kind:'van',prevOff:off,off:target.off});
  assert(!Drivers.__vehicleFootprintsOverlap('van',p,kind,q,.04),'Vazrazhdane van clips '+kind+' '+lane);
  checks++;
 }
}
// The approach from the east also feeds the short TM24 boundary
// link. Both lanes must leave the entire incoming turn open, even
// when the van already owns the first of the two junctions.
{
 const [arm,out]=pair(1198097538,1198097536);
 const following=out.b.out.find(q=>q.sourceWayId==='658247783');
 const kinds=['hatch','sedan','police','taxi','van','semi'];
 const waiting=[];
 for(const kind of kinds)for(let lane=0;lane<arm.lanes;lane++){
   const off=g.laneOffset(arm,lane,kind).off;
   const s=arm.len-g.entryStopLine(arm,out,VehicleGeometry.size(kind).l);
   waiting.push({kind,p:Drivers.place({kind,e:arm,next:out,lane,off,s})});
 }
 for(const kind of kinds){
   if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind))continue;
   // The next node also offers a return directly beside the
   // opposite queue. Check the actual opposing-lane gap on that arm.
   const ret=arm.twin,straight=ret.b.out.find(q=>q.sourceWayId==='1198097539');
   for(const [prev,e,next,pad=.04] of [[null,a,b],[a,b,out],[b,out,following],[out,following,null],
     [a,b,ret],[b,ret,straight,.006]]){
     const c={kind,prev,e,next,lane:0,off:g.laneOffset(e,0,kind).off,prevOff:prev?g.laneOffset(prev,0,kind).off:0};
     for(let i=0;i<=256;i++){
       c.s=e.len*i/256;
       const p=Drivers.place(c);
       for(const q of waiting){
         assert(!Drivers.__vehicleFootprintsOverlap(kind,p,q.kind,q.p,pad),'blocked TM24 boundary approach '+kind+' vs '+q.kind);
         checks++;
       }
     }
   }
 }
}
// A .030 tile and .036 tile link in succession. A full substep
// used to overshoot the next blend, then yaw 1.27 radians at once.
const [approach,link]=pair(672174345,1198097537);
const [turn,exit]=pair(1198097536,658247783);
assert(link.b===turn.a&&link.len<.031&&turn.len<.037);
for(const kind of ['hatch','sedan','police','taxi','van']){
 assert(g.allowed(approach,kind)&&g.legalTurn(approach,link,kind)&&
   g.legalTurn(link,turn,kind)&&g.legalTurn(turn,exit,kind));
 const c={id:'transfer:'+kind,e:approach,next:link,kind,lane:0,off:g.laneOffset(approach,0,kind).off,
   s:approach.len-.0001,speed:.74,v:.74,chosen:true,seed:42,choice:0,stuck:0,distance:0,
   junctions:new Set(),routeEdges:[link,turn,exit],goal:exit.b};
 fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
 const R={g:{vt:0},nearPeds:()=>[],networkTrams:[]};
 let p=Drivers.place(c),entered=false,turned=false;
 for(let i=0;i<200&&c.e!==exit;i++){
  Drivers.update(.05,R);R.g.vt+=.05;
  const q=Drivers.place(c),travel=Math.hypot(q.x-p.x,q.y-p.y),yaw=Math.abs(delta(p,q));
  assert(travel<.07&&yaw<.28,kind+' transfer step '+travel+' yaw '+yaw);
  if(travel>1e-8)assert(ahead(p,q)>0,kind+' reversed on transfer');
  assert(VehicleGeometry.roadClear(kind,q.x,q.y,q.ang),kind+' transfer off road');
  maxTravel=Math.max(maxTravel,travel);maxYaw=Math.max(maxYaw,yaw);steps++;
  entered||=c.e===link;turned||=c.e===turn;
  p=q;
 }
 assert(entered&&turned&&c.e===exit,kind+' missed the two-link turn');
 Drivers.__releaseJunction(c);
}
console.log('Short connector motion',{checks,steps,maxTravel,maxYaw,wraps});
`)(require('node:assert/strict'));
