'use strict';
// The same crossing can be occupied for a long time by a succession of
// services. Only a genuinely stationary obstruction can strand a car.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(0,R);Drivers.__updateBuses(0,R);Drivers.__pauseAdmission();
Drivers.buses.length=0;
const graph=Drivers.__roundTest();
const edge=graph.edges.find(e=>!e.closed&&!e.round&&e.len>=4&&Math.min(e.a.x,e.a.y,e.b.x,e.b.y)>=3&&
  Math.max(e.a.x,e.a.y,e.b.x,e.b.y)<=GRID-3&&e.b.out.some(n=>n!==e.twin&&!n.round&&graph.legalTurn(e,n,'sedan')));
const next=edge.b.out.find(n=>n!==edge.twin&&!n.round&&graph.legalTurn(edge,n,'sedan'));
const off=graph.laneOffset(edge,0,'sedan').off,gap=VehicleGeometry.size('sedan').l+VehicleGeometry.size('tram').l+.04;
const step=()=>{g.vt+=.05;Drivers.update(.05,R);};
for(const mode of ['moving','alternate','dwell','queue','live','stale','sim','stationary']){
 const c={id:mode,kind:'sedan',e:edge,next,chosen:true,s:edge.len*.25,off,lane:0,v:.4,speed:.4,seed:4,distance:0,stuck:0,junctions:new Set()};
 Drivers.fleet.splice(0,Infinity,c);Drivers.__indexVehicles();
 const p=Drivers.place(c),dx=Math.cos(p.ang),dy=Math.sin(p.ang);
 const base={id:'fixture:1',x:p.x+dx*gap,y:p.y+dy*gap,dx,dy};
 for(let i=0;i<720&&Drivers.fleet.includes(c);i++){
   const tram={...base};
   if(mode==='moving'){
     // Progress along the crossing in sub-centimetre steps. A per-frame
     // threshold would incorrectly treat every sample as stationary.
     const side=.0002*i-.072;
     tram.x-=dy*side;tram.y+=dx*side;
   }else if(mode==='alternate')tram.id='fixture:'+Math.floor(i/160);
   else if(mode==='dwell'){tram.stopped=true;tram.dwellRemaining=37-i*.05;}
   else if(mode==='queue'){tram.clearanceBlocked=true;tram.clearanceReason='road-crossing';}
   else if(mode==='live'||mode==='stale'||mode==='sim')tram.source=mode;
   R.networkTrams=[tram];step();
   const q=Drivers.place(c);
   assert(!VehicleGeometry.vehicleFootprintsOverlap(c.kind,q,'tram',{...tram,ang:p.ang}),mode+' crossed tram');
   assert(Math.hypot(q.x-p.x,q.y-p.y)<1e-8,mode+' jumped');
   if(mode!=='stationary'||i<635)assert(!c.retiring&&Drivers.fleet.includes(c),mode+' prematurely retired');
   if(c.retiring&&Drivers.fleet.includes(c)){
     assert(Drivers.nearbyVehicles(q.x,q.y,.1).some(r=>r.actor===c),'fading vehicle lost collision');
   }
 }
 if(mode==='stationary'){
   assert(!Drivers.fleet.includes(c));
   assert.equal(c.retiring.reason,'tramBlocked');
   assert.equal(Drivers.diagnostics().recovery.tramBlocked,1);
   const log=Drivers.diagnostics().recentRecovery.filter(q=>q.vehicleId===mode);
   assert.equal(log.at(-1).outcome,'retired');
   assert(log.some(q=>q.outcome==='waiting'||q.outcome==='rerouted'));
 }else{
   assert.equal(Drivers.diagnostics().recovery.tramBlocked,0);
   R.networkTrams=[];
   for(let i=0;i<20;i++)step();
   assert(Drivers.fleet.includes(c)&&c.distance>.01&&!c.retiring,mode+' did not resume');
 }
 Drivers.__releaseJunction(c);
}
console.log('Physical tram clearance retained drivers through motion, alternating services, managed route waits and stop dwell, and recorded a blocked exit');
`)(require('node:assert/strict'));

// A coach already inside two junctions cannot dissolve while different
// services clear its path, even if the combined delay exceeds 12 seconds.
new Function('assert',prefix+code+`
const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[],onCarriageway:()=>false};
Drivers.update(0,R);Drivers.__updateBuses(0,R);
const b=Drivers.buses.find(b=>b.r.id==='N982:shape:fvepa6');
const events=Drivers.__busJunctionEvents(b.r);
const i=events.findIndex((e,j)=>Math.abs(e.node.x-70.12)<.001&&Math.abs(e.node.y-22.86)<.001&&events[j+1]?.sig);
assert(i>=0);
const first=events[i],next=events[i+1],half=VehicleGeometry.size(b.kind).l;
Object.assign(b,{s:first.s-half-.055,bay:0,distance:0,wait:0,layover:0,retired:false,dir:1,v:.48,boarders:[],junctions:new Set()});
Drivers.buses.splice(0,Infinity,b);Drivers.fleet.length=0;
let t=0;
while(t<16&&(!Drivers.__closeSignalWindowClear(events,i,b,t)||first.sig&&!Drivers.phase(first.sig,first.dx,first.dy,t).green))t+=.1;
assert(t<16);
const step=()=>{g.vt=t;Drivers.__tickOfflineBus(.05,R);t+=.05;};
for(let n=0;n<20&&!Drivers.__junctionHeld(b,first.node);n++)step();
assert(Drivers.__junctionHeld(b,first.node)&&Drivers.__junctionHeld(b,next.node));
const p=Drivers.placeBus(b),gap=half+VehicleGeometry.size('tram').l+.04;
const dx=Math.cos(p.ang),dy=Math.sin(p.ang),s=b.s;
const base={id:'rail',x:p.x+dx*gap,y:p.y+dy*gap,dx,dy};
const rider={id:'traveller'};
for(const mode of ['alternate','creep','dwell','queue','live','stale','sim','rider','boarder']){
  for(let n=0;n<320;n++){
    const tram={...base};
    if(mode==='alternate')tram.id='service:'+Math.floor(n/80);
    if(mode==='creep'){const off=(n-160)*.0003;tram.x-=dy*off;tram.y+=dx*off;}
    if(mode==='dwell')tram.dwellRemaining=20-n*.05;
    if(mode==='queue'){tram.clearanceBlocked=true;tram.clearanceReason='rail-junction';}
    if(mode==='live'||mode==='stale'||mode==='sim')tram.source=mode;
    if(mode==='rider')b.passengers=[rider];
    if(mode==='boarder'){b.passengers=[];rider.boarding=true;rider.transitPlan={};b.boarders=[rider];}
    R.networkTrams=[tram];step();
    assert.equal(b.s,s,mode+' changed position');
    assert.equal(Drivers.buses[0],b);
    assert(!b.retired&&Drivers.__junctionHeld(b,first.node),mode+' lost coach or claim');
    assert(!Drivers.__vehicleFootprintsOverlap(b.kind,p,'tram',{...tram,ang:p.ang}));
    if(mode==='rider')assert.equal(b.passengers[0],rider);
    if(mode==='boarder')assert.equal(b.boarders[0],rider);
  }
}
assert.equal(Drivers.diagnostics().transitRecovery.tramBlocked,0);
R.networkTrams=[];
for(let n=0;n<800&&(b.s<s+.75||Drivers.__junctionHeld(b,first.node));n++)step();
assert(!b.retired&&b.s>=s+.75&&!Drivers.__junctionHeld(b,first.node));
console.log('Coach held both approaches safely during 144 seconds of interrupted or protected waits and resumed');
`)(require('node:assert/strict'));
