'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
// Reproduce a northbound queue as TM58 departs to turn across the
// front of the car. Approach from the previous segment to include
// braking, the merge claim, the signal and the eventual release.
const run=new Function('assert','kind',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const edge=id=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction==='forward');
const e=edge(904431778),prev=edge(460832882),next=edge(287247457),exit=edge(630209981);
const tram=fleet.find(t=>t.id==='tram:sim:TM58:0:0');
fleet.splice(0,fleet.length,tram);
Object.assign(tram,{s:88.72977814965465,dir:1,bodySign:1,dwell:1.75,speed:.378,parked:false});
const c=Drivers.fleet[0];Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(c,{kind,e:prev,next:e,prev:null,parking:null,chosen:true,routeEdges:[e,next,exit],s:.43910113608990375,
 lane:0,off:g.laneOffset(prev,0,kind).off,v:.645665816674009,speed:.6362273844222636,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
const R={g:{vt:138.6},nearPeds:()=>[],networkTrams:[]};
for(let i=0;i<240;i++){
 Trams.update(.05);
 R.networkTrams=Trams.list();
 Drivers.update(.05,R);
 R.g.vt+=.05;
 const t=R.networkTrams[0],p=Drivers.place(c);
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},0),
   'TM58 hit the queue at step '+i);
}
assert.equal(c.e.sourceWayId,'1054414078','car must leave the crossing on green');
assert(tram.s>92,'tram must complete its turn');
`);
for(const kind of ['police','hatch','taxi','sedan','van','semi'])run(assert,kind);
console.log('TM58 and six northbound vehicle types cleared Botev');
// Northbound TM32 swings across the median from behind the queue.
// The car must wait before the merge and resume after the cab clears.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),fleet=Trams.__fleet();
const edge=id=>g.edges.find(q=>q.sourceWayId===String(id)&&q.direction==='forward');
const e=edge(442347182),prev=edge(936872668),route=[630209977,904431778,287247457,630209981].map(edge);
// The scheduled turns use two path origins. TM32:1:0 runs
// backwards along the second shape through this same junction.
const vehicles=[fleet.find(t=>t.id==='tram:sim:TM32:0:0'),fleet.find(t=>t.id==='tram:sim:TM32:1:0')];
const c=Drivers.fleet[0],template={...c};
Drivers.fleet.splice(1);Drivers.buses.length=0;
let count=0;
for(const [tram,start,dir,speed] of [[vehicles[0],64.81,1,.378],[vehicles[1],42.04,-1,.426]]){
 fleet.splice(0,fleet.length,tram);
 for(const kind of ['sedan','police','hatch','van','taxi','semi'])for(const offset of [-1.25,-.6,-.3,0,.2,.4]){
  const label=tram.id+' '+kind+' '+offset;
  Object.assign(tram,{s:start+offset*dir,dir,bodySign:dir,dwell:0,at:null,speed,parked:false,
    travelDistance:0,clearanceBlocked:false,finishing:false});
  Drivers.__releaseJunction(c);
  Object.assign(c,template,{kind,e,next:route[0],prev,prevOff:g.laneOffset(prev,0,kind).off,parking:null,
    chosen:true,routeEdges:route.slice(),s:e.len-.58,lane:0,off:g.laneOffset(e,0,kind).off,
    v:.6504157979879528,speed:.6504157979879528,stuck:0,distance:0,junctions:new Set(),retiring:null});
  Drivers.__indexVehicles();
  const R={g:{vt:101.8},nearPeds:()=>[],networkTrams:[]};
  let hold=false,clear=false,claimed=false;
  for(let i=0;i<600;i++){
    Trams.update(.05);
    R.networkTrams=Trams.list();
    Drivers.update(.05,R);
    R.g.vt+=.05;
    const t=R.networkTrams[0],p=Drivers.place(c);
    hold||=c.e===e&&c.waitReason==='tram'&&!c.junctions.size;
    claimed||=c.e===route[0]&&Drivers.__junctionHeld(c,route[0].b);
    assert(!c.retiring&&Drivers.fleet.includes(c),label+' removed');
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang),label+' off road');
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.006),
      label+' tram contact at '+i);
    if(c.e===route[3]&&(tram.s-start)*dir>1.7){clear=true;break;}
  }
  assert(hold&&clear&&claimed,label+' missed hold or release '+[hold,clear,claimed,c.e.id,c.s,c.waitReason,tram.s,tram.clearanceReason]);
  count++;
 }
}
assert.equal(count,72);
console.log('Botev northbound TM32 releases',count);
`)(assert);
// Cars waiting upstream of the Botev merge cannot be reached by
// transverse trams. Sweep every directional path past the complete
// waiting approach, including a trailer whose cab has begun the blend.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(630209977),next=edge(904431778),prev=edge(442347182),waiting=[];
for(const kind of ['semi','sedan','police','van','taxi','hatch']){
  const body=VehicleGeometry.size(kind).l,line=e.len-g.entryStopLine(e,next,body);
  const a={kind,e,next,lane:0,off:g.laneOffset(e,0,kind).off,prev,prevOff:g.laneOffset(prev,0,kind).off};
  for(let i=0;i<=80;i++){
    const d=line*i/80-(body+.12)*(1-i/80);
    const p=Drivers.place(d<0?{kind,e:prev,next:e,lane:0,off:a.prevOff,s:prev.len+d}:{...a,s:d});
    waiting.push({kind,p});
  }
}
let samples=0;
for(const route of Trams.routes)for(const path of route.paths)for(const dir of [1,-1]){
  // Check coarse proximity first and sweep only around this merge.
  for(let j=0;j<path.len;j+=.25){
    const q=Trams.__pointAt(path,j,dir);
    if(Math.hypot(q.x-e.a.x,q.y-e.a.y)>2)continue;
    for(let i=0;i<50&&j+i*.005<path.len;i++){
      const p=Trams.__pointAt(path,j+i*.005,dir);
      if(p.dy*dir<=-.28)continue;
      const tram={...p,ang:Math.atan2(p.dy*dir,p.dx*dir)};
      for(const row of waiting){
        assert(!VehicleGeometry.vehicleFootprintsOverlap(row.kind,row.p,'tram',tram,.025),route.id+' clipped '+row.kind+' '+[dir,j,i]);
        samples++;
      }
    }
  }
}
assert(samples>100000);
console.log('Botev transverse separation checks',samples);
`)(assert);
// A westbound TM24 is waiting upstream of the other crossing. It
// cannot reach the first line. The truck may stage but must still
// reserve the junction before entering the signal approach.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(442347182),prev=edge(936872668),route=[630209977,904431778,287247457,630209981].map(edge);
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM24:0:0');
fleet.splice(0,fleet.length,tram);
let at=0,best=Infinity;
for(let s=0;s<tram.path.len;s+=.005){
  const p=Trams.__pointAt(tram.path,s,1),d=Math.hypot(p.x-7.9405,p.y-39.8799);
  if(d<best){at=s;best=d;}
}
assert(best<.005,'TM24 approach');
Object.assign(tram,{s:at,dir:1,bodySign:1,dwell:0,at:null,speed:.378,parked:false,clearanceBlocked:true});
const [car]=Drivers.fleet,kind='semi';
Drivers.fleet.splice(1);Drivers.buses.length=0;
Object.assign(car,{kind,e,next:route[0],prev,prevOff:g.laneOffset(prev,0,kind).off,chosen:true,
  routeEdges:route.slice(),s:e.len-.58,lane:0,off:g.laneOffset(e,0,kind).off,parking:null,
  v:.5,speed:.50,stuck:0,distance:0,junctions:new Set()});
Drivers.__indexVehicles();
let staged=false,claimed=false,cleared=false;
for(let i=0;i<460;i++){
  if(i>=40)Trams.update(.05);
  const networkTrams=Trams.list(),t=networkTrams[0];
  Drivers.update(.05,{g:{vt:24+i*.05},nearPeds:()=>[],networkTrams});
  const p=Drivers.place(car);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.006));
  staged||=i<40&&car.e===route[0];
  claimed||=car.e===route[0]&&Drivers.__junctionHeld(car,route[0].b);
  if(car.e===route[3]){cleared=true;break;}
}
assert(staged&&claimed&&cleared,'TM24 approach blocked '+[staged,claimed,cleared,car.e.id,car.waitReason]);
`)(assert);
// A tram held upstream can repeatedly miss the forecast arrival.
// After one missed cycle, reserve a gap. The simulated tram must
// yield to the car and move again after its rear exits the merge.
new Function('assert',prefix+code+`
Drivers.update(.001,null);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),edge=id=>g.edges.find(e=>e.id==='osm:'+id+':segment:0:forward');
const e=edge(442347182),prev=edge(936872668),route=[630209977,904431778,287247457,630209981].map(edge);
const fleet=Trams.__fleet(),tram=fleet.find(t=>t.id==='tram:sim:TM32:0:0');
fleet.splice(0,fleet.length,tram);
const [car]=Drivers.fleet,template={...car};
let count=0;
Drivers.fleet.splice(1);Drivers.buses.length=0;
for(const kind of ['semi','sedan','police','van','hatch','taxi'])for(const at of [62.9,63.5,63.85,64.1])for(const vt of [24,31]){
  Object.assign(tram,{s:at,dir:1,bodySign:1,dwell:0,at:null,sweepFrom:null,yieldingTo:null,speed:.378,parked:false,clearanceBlocked:true});
  Drivers.__releaseJunction(car);Object.assign(car,template);
  Object.assign(car,{kind,e,next:route[0],prev,prevOff:g.laneOffset(prev,0,kind).off,chosen:true,
    routeEdges:route.slice(),s:e.len-.58,lane:0,off:g.laneOffset(e,0,kind).off,parking:null,
    v:.5,speed:.50,stuck:0,distance:0,junctions:new Set()});
  Drivers.__indexVehicles();
  let claimed=false,cleared=false,yielded=false,stage=-1;
  for(let i=0;i<870;i++){
    if(i>=344)Trams.update(.05);
    const networkTrams=Trams.list(),t=networkTrams[0];
    Drivers.update(.05,{g:{vt:vt+i*.05},nearPeds:()=>[],networkTrams});
    const p=Drivers.place(car);
    assert(!car.retiring&&Drivers.fleet.includes(car));
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.006));
    if(i===300)assert(car.e===e&&car.waitReason==='tram');
    if(stage<0&&car.e===route[0])stage=i;
    claimed||=car.e===route[0]&&Drivers.__junctionHeld(car,route[0].b);
    yielded||=t.clearanceBlocked&&t.yieldingTo===car.id;
    cleared||=car.e===route[3];
    if(cleared&&tram.s>66)break;
  }
  assert(stage>320&&stage<540&&claimed&&cleared&&tram.s>66,
    'TM32 gap '+[kind,at,vt,stage,claimed,cleared,yielded,car.e.id,car.waitReason,tram.s]);
  // New arrivals can be held, committed trams inside the enlarged
  // junction guard must exit before the car can advance.
  if(at===63.85)assert(yielded&&stage<390,kind+' no reciprocal gap');
  if(at>=64.1)assert(!yielded&&stage>425,kind+' failed to yield');
  count++;
}
assert.equal(count,48);
console.log('Botev delayed TM32 releases',count);
`)(assert);
