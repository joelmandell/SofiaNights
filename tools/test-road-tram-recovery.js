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
for(const mode of ['moving','alternate','dwell','stationary']){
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
console.log('Physical tram clearance retained drivers through motion, alternating services and stop dwell, and recorded a blocked exit');
`)(require('node:assert/strict'));
