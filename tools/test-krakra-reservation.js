'use strict';
// The northbound TM20/22 cab turns across the short link between
// Dondukov and Krakra. Reserve the signal from the westbound approach.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(96644676),link=find(19790452),prev=find(951268898),exit=find(671108370);
const fleet=Trams.__fleet(),cars=Drivers.fleet,base={...cars[0]};
const sources=fleet.filter(t=>/^tram:sim:TM(20|22|56):0:0$/.test(t.id));
assert.equal(sources.length,3);
const seeds=[];
for(const tram of sources){
  let at=0,best=Infinity,dir;
  for(let s=0;s<tram.path.len;s+=.005){
    const p=Trams.__pointAt(tram.path,s,1),d=Math.hypot(p.x-80.67895,p.y-22.1079);
    if(d<best){at=s;best=d;dir=p.dy>0?-1:1;}
  }
  assert(best<.005,tram.id+' missing Krakra approach');
  seeds.push({tram,at,dir});
}
const start=223.3;
let passed=0,steps=0;
for(const {tram,at,dir} of seeds)for(const kind of ['police','hatch','van','sedan','taxi'])for(const delta of [-.3,0,.25,.6]){
  assert(g.allowed(e,kind)&&g.legalTurn(e,link,kind)&&g.legalTurn(link,exit,kind));
  const R={g:{vt:start},networkTrams:[],nearPeds:()=>[]};
  const b={...tram,s:at-dir*.378*(226.05-start+delta),dir,bodySign:dir,dwell:0,speed:.378,parked:false};
  const c={...base,kind,e,next:link,prev,prevOff:g.laneOffset(prev,0,kind).off,chosen:true,routeEdges:[link,exit],s:.03,
    lane:0,off:g.laneOffset(e,0,kind).off,v:.578,speed:.52,stuck:0,distance:0,parking:null,junctions:new Set()};
  cars.splice(0,cars.length,c);
  fleet.splice(0,fleet.length,b);
  Drivers.__indexVehicles();
  let yielded=false,reserved=false;
  for(let i=0;i<620;i++){
    Trams.update(.05);
    R.networkTrams=Trams.list();
    Drivers.update(.05,R);
    const p=Drivers.place(c),t=R.networkTrams[0];
    assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{x:t.x,y:t.y,ang:Math.atan2(t.dy,t.dx)},.01),[tram.id,kind,delta,i]);
    assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
    assert(!c.retiring&&!t.clearanceBlocked,[tram.id,kind,delta,i,t.yieldingTo]);
    if(c.waitReason==='tram'&&!reserved){
      assert(c.e===e&&e.len-c.s>=g.entryStopLine(e,link,VehicleGeometry.size(kind).l)-1e-6);
      assert.equal(c.junctions.size,0);
      yielded=true;
    }
    if(!reserved&&Drivers.__junctionHeld(c,link.b)){
      assert(c.e===e&&Drivers.__junctionHeld(c,e.b));
      assert(Drivers.phase(link.b.signal,link.dx,link.dy,R.g.vt).green);
      reserved=true;
    }
    if(c.e===link)assert(reserved&&!c.waitReason);
    steps++;
    if(c.e===exit&&c.s>.9)break;
    R.g.vt+=.05;
  }
  assert(yielded&&reserved&&c.e===exit&&c.s>.9&&b.s<at-1,[tram.id,kind,delta]);
  assert(!Drivers.__junctionHeld(c,e.b)&&!Drivers.__junctionHeld(c,link.b));
  passed++;
}
// With no tram present, still obey red and the far exit reservation.
fleet.length=0;
for(const kind of ['police','van','hatch']){
  const line=g.entryStopLine(e,link,VehicleGeometry.size(kind).l);
  const c={...base,kind,e,next:link,prev,prevOff:g.laneOffset(prev,0,kind).off,chosen:true,routeEdges:[link,exit],s:e.len-line,
    lane:0,off:g.laneOffset(e,0,kind).off,v:.578,speed:0,stuck:0,distance:0,parking:null,junctions:new Set()};
  const R={g:{vt:223.4},networkTrams:[],nearPeds:()=>[]};
  cars.splice(0,cars.length,c);
  Drivers.__indexVehicles();
  assert(Drivers.phase(link.b.signal,link.dx,link.dy,R.g.vt).red);
  Drivers.update(.05,R);
  assert.equal(c.waitReason,'signal');
  assert.equal(c.s,e.len-line);
  assert.equal(c.junctions.size,0);
  R.g.vt=226;
  assert(Drivers.phase(link.b.signal,link.dx,link.dy,R.g.vt).green);
  const occupant={distance:0,junctions:new Set()};
  assert(Drivers.__claimJunction(occupant,link.b,.5));
  Drivers.update(.05,R);
  assert.equal(c.waitReason,'junction');
  assert.equal(c.s,e.len-line);
  assert.equal(c.junctions.size,0);
  Drivers.__releaseJunction(occupant);
  Drivers.update(.05,R);
  assert(c.s>e.len-line&&Drivers.__junctionHeld(c,link.b)&&Drivers.__junctionHeld(c,e.b));
  Drivers.__releaseJunction(c);
}
assert.equal(passed,60);
console.log('Krakra admission and rail clearance',{passed,steps});
`)(require('node:assert/strict'));
