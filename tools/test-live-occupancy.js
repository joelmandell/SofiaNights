'use strict';
// End-to-end adapter test using the actual indexed vehicle, pedestrian, and tram consumer functions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function extractFunction(src,name){
  const start=src.indexOf(`function ${name}(`);assert(start>=0,`missing actual ${name}`);
  const open=src.indexOf('{',start);let depth=0;
  for(let i=open;i<src.length;i++){if(src[i]==='{')depth++;else if(src[i]==='}'&&--depth===0)return src.slice(start,i+1);}
  throw Error(`unterminated ${name}`);
}
function extractMethod(src,name){
  const start=src.indexOf(`  ${name}(`);assert(start>=0,`missing actual method ${name}`);
  const open=src.indexOf('{',start);let depth=0;
  for(let i=open;i<src.length;i++){if(src[i]==='{')depth++;else if(src[i]==='}'&&--depth===0)return src.slice(start,i+1);}
  throw Error(`unterminated method ${name}`);
}
const streets=read('game/js/streets.js'),drivers=read('game/js/drivers.js'),render=read('game/js/render.js'),trams=read('game/js/trams.js');
const vehicleStart=streets.indexOf('const VehicleGeometry = (() => {'),vehicleEnd=streets.indexOf('})();',vehicleStart)+5;
assert(vehicleStart>=0&&vehicleEnd>vehicleStart,'missing actual VehicleGeometry');
const nearby=extractFunction(drivers,'vehicleCell')+'\n'+extractFunction(drivers,'nearbyVehicles'),pedMethod=extractMethod(render,'nearPeds'),tramList=extractFunction(trams,'passengerActivity')+'\n'+extractFunction(trams,'protectPassengers')+'\n'+extractFunction(trams,'turnback')+'\n'+extractFunction(trams,'tramReplacement')+'\n'+extractFunction(trams,'representedTrams')+'\n'+extractFunction(trams,'visibleObservations')+'\n'+extractFunction(trams,'list'),visibleBuses=extractFunction(drivers,'visibleBuses');
const context=vm.createContext({Math,Date,GRID:96,WorldScale:{toMetres:n=>n*25},
  VEHICLE_BUCKET:Number(drivers.match(/const VEHICLE_BUCKET=([.0-9]+);/)[1]),vehicleBuckets:new Map(),StreetGeometry:{},
  fleet:[],buses:[],tramFleet:[],live:null,routes:[],
  placeBus:b=>({...b,ang:0}),
  pointAt:(p,s)=>({x:p.x,y:p.y,dx:1,dy:0}),
  SofiaLiveOccupancy:undefined});
const interlockFlags=trams.match(/^  const INTERLOCK_PAIRED_RAIL_ENABLED=(?:true|false);$/gm);
assert.equal(interlockFlags?.length,1,'missing or ambiguous native paired rail flag');
assert.equal(interlockFlags[0].trim(),'const INTERLOCK_PAIRED_RAIL_ENABLED=false;','occupancy fixture must exercise default native behavior');
vm.runInContext(streets.slice(vehicleStart,vehicleEnd)+'\n'+nearby+'\nconst RendererProbe={'+pedMethod+'};\n'+interlockFlags[0]+'\n'+tramList+'\n'+
  extractFunction(drivers,'hasPassengerActivity')+'\n'+extractFunction(drivers,'busReplacement')+'\n'+extractFunction(drivers,'officialRoadFleet')+'\n'+extractFunction(drivers,'protectedRoadDeparture')+'\n'+extractFunction(drivers,'representedBusServices')+'\n'+
  "const vehicleFootprintsOverlap=VehicleGeometry.vehicleFootprintsOverlap;const liveRoadTransit=()=>[...SofiaLive.list('bus'),...SofiaLive.list('trolleybus')];\n"+visibleBuses+"\nglobalThis.RendererProbe=RendererProbe;globalThis.Trams={list,tramReplacement,clock:0};globalThis.Drivers={nearbyVehicles,visibleBuses,busReplacement};globalThis.VehicleGeometry=VehicleGeometry;",context);
vm.runInContext(read('game/js/live.js')+'\nglobalThis.liveRef=SofiaLive;',context);
vm.runInContext('SofiaLive.HANDOFF_MS=0;',context);
vm.runInContext(read('game/js/occupancy.js'),context);
const L=context.liveRef,VG=context.VehicleGeometry;
const clear=vm.runInContext('SofiaLiveOccupancy.create({SofiaLive,Drivers,Renderer:RendererProbe,Trams,VehicleGeometry})',context);
let clearanceDepth=0,maxClearanceDepth=0;
L.setClearance((pose,previous)=>{clearanceDepth++;maxClearanceDepth=Math.max(maxClearanceDepth,clearanceDepth);try{return clear(pose,previous);}finally{clearanceDepth--;}});
const callbackBefore=L.clearance,cacheBefore={bucket:-999,all:[]};L.displayCache=cacheBefore;
assert.throws(()=>L.withClearancePaused(()=>{assert.equal(L.clearance,null);throw Error('probe');}),/probe/);
assert.strictEqual(L.clearance,callbackBefore,'clearance callback was not restored after nested query');
assert.strictEqual(L.displayCache,cacheBefore,'nested query did not restore the prior cache');L.displayCache=null;
const vehicleCell=vm.runInContext('vehicleCell',context);
function addVehicle(actor,kind,x,y,ang=0){
  const key=vehicleCell(Math.floor(x/context.VEHICLE_BUCKET),Math.floor(y/context.VEHICLE_BUCKET));
  const item={actor,kind,p:{x,y,ang},r:Math.hypot(VG.size(kind).l,VG.size(kind).w),bucket:key};
  const buckets=context.vehicleBuckets;
  if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);return item;
}
function removeVehicle(item){const a=context.vehicleBuckets.get(item.bucket);assert(a.includes(item));a.splice(a.indexOf(item),1);}
function setPeds(rows){const map=new Map(),cell=1;for(const p of rows){const key=`${Math.floor(p.x/cell)},${Math.floor(p.y/cell)}`;if(!map.has(key))map.set(key,[]);map.get(key).push(p);}context.RendererProbe._pg=map;context.RendererProbe._pgc=cell;}
const now=Date.now();
const row=(id,kind,num,x,y,routeId)=>({id,kind,num,routeId:routeId||`${kind==='tram'?'TM':'A'}${num}`,lineKnown:true,x,y,bearing:90,observedAt:now,speed:5,stopped:false,source:'live'});
const snapshot=(rows,coverage)=>({rows,coverage:new Set(coverage),feedAt:now});

// A tram arrival must ignore only same-service simulated trams that the real
// Trams.list() implementation suppresses, and must reject indexed cars/peds.
const simPath={len:10,x:20,y:20};context.fleet.push({id:'sim:1',route:{num:'1',color:'#f00',name:'T1'},path:simPath,s:0,dir:1,dwell:0});
let tramRow=row('tram:live-1','tram','1',20,20,'TM27');
const tramCar=addVehicle({id:'car:overlap',kind:'sedan'},'sedan',20.2,20,0);
setPeds([]);
L.apply(snapshot([tramRow],['tram']),now);
assert.equal(L.list('tram',now).length,0,'tram entered an overlapping car footprint');
removeVehicle(tramCar);setPeds([{id:'ped:overlap',x:20,y:20,state:'walk'}]);
L.apply(snapshot([{...tramRow,observedAt:now+1}],['tram']),now+1);
assert.equal(L.list('tram',now+1).length,0,'tram entered an overlapping pedestrian footprint');
setPeds([]);
L.apply(snapshot([{...tramRow,observedAt:now+2}],['tram']),now+2);
const acceptedTram=L.list('tram',now+2).find(x=>x.id===tramRow.id);
assert(acceptedTram,'clear tram report was not admitted');
const tramsAfter=vm.runInContext('Trams.list()',context);
assert.equal(tramsAfter.filter(t=>String(t.num)==='1').length,1,'real tram consumer duplicated the represented simulated route');
assert.equal(tramsAfter.find(t=>String(t.num)==='1').source,'live','tram consumer did not hand off to live pose');
assert.equal(L.displayCache,null,'nested tram consumer leaked its raw live cache into the clearance path');
const newRailBlocker=addVehicle({id:'car:new-blocker'},'sedan',20.05,20,0);
const tramFallback=vm.runInContext('Trams.list()',context).filter(t=>String(t.num)==='1');
assert.equal(tramFallback.length,1,'blocked live tram did not retain one service fallback');
assert.equal(tramFallback[0].source,'sim','blocked live tram did not fall back to simulation');
removeVehicle(newRailBlocker);
assert.equal(vm.runInContext('Trams.list()',context).find(t=>String(t.num)==='1').source,'live','tram did not return after clearance');

// For buses, exercise the actual Drivers.visibleBuses and indexed vehicle
// query. Same-service simulated vehicles are replaced atomically by the live
// row; other route vehicles and pedestrians still block the candidate.
context.buses.push({id:'sim:bus-84',source:'sim',kind:'bus',num:'84',x:30,y:30});
addVehicle(context.buses[0],'bus',30,30,0);
let busRow=row('bus:live-84','bus','84',30,30,'A123');
const otherCar=addVehicle({id:'car:near-bus',kind:'sedan'},'sedan',30.15,30,0);
setPeds([{id:'ped:near-bus',x:30,y:30,state:'queue'}]);
L.apply(snapshot([busRow],['bus']),now+4);
assert.equal(L.displayCache,null,'occupancy-enabled live list retained a stale 16ms display cache');
assert.equal(L.list('bus',now+4).length,0,'bus entered an overlapping car footprint');
removeVehicle(otherCar);setPeds([{id:'ped:near-bus',x:30,y:30,state:'queue'}]);
L.apply(snapshot([{...busRow,observedAt:now+5}],['bus']),now+5);
assert.equal(L.list('bus',now+5).length,0,'bus entered an overlapping queue pedestrian footprint');
setPeds([]);
L.apply(snapshot([{...busRow,observedAt:now+6}],['bus']),now+6);
const busesAfter=vm.runInContext('Drivers.visibleBuses()',context);
assert.equal(busesAfter.filter(b=>b.kind==='bus'&&String(b.num)==='84').length,1,'real road consumer duplicated the live/sim bus service');
assert.equal(busesAfter.find(b=>b.kind==='bus'&&String(b.num)==='84').id,busRow.id,'road consumer lost the live actor ID');
// The simulated actor keeps moving underneath live coverage. Once blocked live
// color is omitted, its safe current pose is available as route fallback.
const simItem=[...context.vehicleBuckets.values()].flat().find(q=>q.actor.id==='sim:bus-84');
assert(simItem,'test did not index the simulated replacement bus');
removeVehicle(simItem);Object.assign(context.buses[0],{x:33,y:30});addVehicle(context.buses[0],'bus',33,30,0);
// A tram entering after the bus was accepted invalidates the tram index by
// owner clock and immediately suppresses the unsafe live bus pose.
const movingTram={route:{num:'2',color:'#f00',name:'T2'},path:{x:30.2,y:30,len:10},s:0,dir:1,dwell:0};
context.fleet.push(movingTram);context.Trams.clock++;
assert(!L.list('bus').some(b=>b.id===busRow.id),'live bus remained visible after a tram entered its footprint');
assert.equal(vm.runInContext('Drivers.visibleBuses()',context).find(b=>b.kind==='bus'&&String(b.num)==='84').source,'sim','unsafe live pose did not fall back');
context.fleet.splice(context.fleet.indexOf(movingTram),1);context.Trams.clock++;
assert.equal(vm.runInContext('Drivers.visibleBuses()',context).find(b=>b.kind==='bus'&&String(b.num)==='84').source,'live','tram removal failed to restore the fresh live pose');
setPeds([{id:'ped:appears-near-live',x:30,y:30,state:'walk'}]);
const busFallback=vm.runInContext('Drivers.visibleBuses()',context).filter(b=>b.kind==='bus'&&String(b.num)==='84');
assert.equal(busFallback.length,1,'blocked live bus did not retain one service fallback');
assert.equal(busFallback[0].source,'sim','blocked live bus did not fall back to simulation');
assert(Math.hypot(busFallback[0].x-30,busFallback[0].y-30)>.5,'safe fallback overlapped the new pedestrian');
setPeds([]);
assert.equal(vm.runInContext('Drivers.visibleBuses()',context).find(b=>b.kind==='bus'&&String(b.num)==='84').source,'live','bus did not return after clearance');

// A bus must also yield to a tram from another route, as well as cars/peds.
L.tracks.clear();L.coverage.clear();L.displayCache=null;context.buses.length=0;context.fleet.length=0;
context.fleet.push({route:{num:'2',color:'#f00',name:'T2'},path:simPath,s:0,dir:1,dwell:0});
const tramConflict=row('tram:other-route','tram','2',40.25,40,'TM20');
L.apply(snapshot([tramConflict],['tram']),now+10);
const busConflict=row('bus:tram-conflict','bus','84',40,40,'A123');
L.apply(snapshot([busConflict],['bus']),now+11);
assert.equal(L.list('bus',now+11).length,0,'live bus entered another route\'s tram footprint');
// Two new live IDs in one feed cannot bypass the stale road index: the first
// accepted row is staged, and the overlapping second remains pending until a
// later safe observation. This also exercises the nested Trams.list query.
L.tracks.clear();L.coverage.clear();L.displayCache=null;context.vehicleBuckets.clear();context.buses.length=0;context.fleet.length=0;setPeds([]);
const batchA=row('bus:batch-a','bus','84',60,60,'A123');
const batchB=row('bus:batch-b','bus','85',60.1,60,'A124');
L.apply(snapshot([batchA,batchB],['bus']),now+20);
const firstBatch=L.list('bus',now+20);
assert.equal(firstBatch.length,1,'same-snapshot overlapping live buses both passed clearance');
assert.equal(firstBatch[0].id,batchA.id,'first accepted batch identity changed');
L.apply(snapshot([{...batchB,x:61,observedAt:now+21}],['bus']),now+21);
assert.equal(L.list('bus',now+21).length,2,'pending live bus did not resume after a safe observation');
assert.equal(maxClearanceDepth,1,'Trams.list re-entered the clearance callback recursively');

console.log('Live occupancy integration passed against production modules:',{vehicleQuery:'Drivers.nearbyVehicles',pedestrianQuery:'Renderer.nearPeds',tramConsumer:'Trams.list',roadConsumer:'Drivers.visibleBuses',tramCar:true,tramPed:true,busCar:true,busPed:true,busVsTram:true,dynamicFallback:true,batchAdmission:true,reentrancyDepth:maxClearanceDepth});

// A real occupancy-clearance retry stays simulation-owned longer than the
// visual handoff interval, then resumes through a serial fade after the blocker
// leaves. This uses the actual SofiaLiveOccupancy/Trams consumers above, with
// the existing indexed-car fixture and no citizen-transit adapter/guard.
{
  const realDateNow=Date.now;let virtualNow=realDateNow();Date.now=()=>virtualNow;
  try{
    L.tracks.clear();L.coverage.clear();L.handoffs.clear();L.displayCache=null;
    context.vehicleBuckets.clear();context.buses.length=0;context.fleet.length=0;setPeds([]);
    context.fleet.push({id:'sim:retry',route:{num:'1',color:'#f00',name:'T1'},path:{x:15,y:15,len:10},s:0,dir:1,dwell:0});
    context.Trams.clock++;
    const tram=row('tram:blocked-recovery','tram','1',15,15,'TM27');
    L.HANDOFF_MS=0;L.apply(snapshot([tram],['tram']),virtualNow);
    assert(L.list('tram',virtualNow).some(t=>t.id===tram.id),'clear live tram failed initial admission');
    assert.equal(vm.runInContext('Trams.list()',context).find(t=>String(t.num)==='1').source,'live','actual tram consumer did not take initial live ownership');
    L.HANDOFF_MS=650;virtualNow+=10;
    const blocker=addVehicle({id:'car:blocks-live-tram',kind:'sedan'},'sedan',tram.x,tram.y,0);
    const changed={...tram,observedAt:virtualNow};L.apply(snapshot([changed],['tram']),virtualNow);
    assert.equal(L.list('tram',virtualNow).length,0,'real indexed car did not block the updated live pose');
    assert.equal(L.handoffs.get('tram:1').phase,'sim','blocked live pose did not release live ownership');
    for(let ms=0;ms<=1950;ms+=100){
      virtualNow+=ms===0?0:100;L.revision++;
      const rows=vm.runInContext('Trams.list()',context),service=rows.find(t=>String(t.num)==='1');
      assert.equal(service?.source,'sim',`blocked source displaced simulation after ${ms} ms`);
      assert.equal(L.covered('tram',virtualNow),false,`blocked source claimed coverage after ${ms} ms`);
      assert.equal(L.simOpacity('tram','1',virtualNow),1,`sim representation faded while blocked at ${ms} ms`);
    }
    removeVehicle(blocker);context.Trams.clock++;L.revision++;virtualNow+=100;
    const retry=vm.runInContext('Trams.list()',context).find(t=>String(t.num)==='1');
    assert.equal(retry?.source,'sim','sim fallback was not retained at recovery fade start');
    assert.equal(L.handoffs.get('tram:1').phase,'toLive','clearance recovery did not start a fresh incoming fade');
    assert.equal(L.simOpacity('tram','1',virtualNow),1,'sim fallback faded before retry interval began');
    virtualNow+=650;L.revision++;
    const resumed=vm.runInContext('Trams.list()',context).filter(t=>String(t.num)==='1');
    assert.equal(resumed.length,1,'live recovery duplicated the represented tram');
    assert.equal(resumed[0].source,'live','live tram did not resume after clearance');
    assert.equal(L.simOpacity('tram','1',virtualNow),0,'sim fallback remained visible after resumed handoff');
    console.log('Real occupancy blocked handoff and recovery passed:',{blockedMs:1950,realIndexedCar:true,simVisibleThroughout:true,clearanceRetry:true,resumedFadeMs:650,exactlyOneService:true,citizenTransitGuardLoaded:false});
  }finally{Date.now=realDateNow;}
}

// A disc at the centre misses the nose of a long coach and rejects
// adjacent parallel lanes. Use the actual oriented bodies in both cases.
setPeds([]);
for(const kind of ['tram','bus','trolleybus']){
 const candidate=row(kind+':nose',kind,'999',70,70,'test');
 const nose=addVehicle({id:'car:nose'},'sedan',70+VG.size(kind).l+.15,70);
 assert.equal(clear(candidate),false,kind+' nose through a car');
 removeVehicle(nose);
 const side=addVehicle({id:'car:side'},'sedan',70,70+VG.size(kind).w+.14);
 assert.equal(clear(candidate),true,kind+' adjacent lane falsely blocked');
 removeVehicle(side);
}
context.fleet.push({id:'sim:999',route:{num:'999'},path:{x:70,y:70},s:0,dir:1,dwell:0});
context.Trams.clock++;
assert.equal(clear(row('bus:number','bus','999',70,70,'test')),false,
 'a bus must not displace a tram with the same line number');
assert.equal(clear(row('tram:number','tram','999',70,70,'test')),true,
 'a tram replacing its own simulation should be allowed');
assert.equal(clear({...row('tram:opposite','tram','999',70,70,'test'),bearing:270}),false,
 'opposite direction was exempted as the same departure');
context.fleet.push({id:'sim:other-999',route:{num:'999'},path:{x:70.3,y:70},s:0,dir:1,dwell:0});
context.Trams.clock++;
assert.equal(clear(row('tram:ambiguous','tram','999',70,70,'test')),false,
 'ambiguous observation displaced two trams');
assert.equal(clear({...row('tram:bound','tram','999',70,70,'test'),replacementId:'sim:999'}),false,
 'bound observation bypassed same-line sibling');
