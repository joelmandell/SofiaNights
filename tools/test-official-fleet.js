'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const read=n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8');
const env=prefix.replace("let SofiaLive={covered:()=>false,list:()=>[]};",'');
const run=new Function(env+read('live')+code+read('outer-streets')+read('trip-direction-index')+read('outer-transit')+read('transit-calendar-data')+read('transit-calendar')+`
{
TransitCalendar.sync(new Game());
Drivers.update(.001,null);Drivers.__pauseAdmission();Trams.fit(0,GRID);Trams.update(.05);
const check=(x,m)=>{if(!x)throw Error(m)};
check(Drivers.visibleBuses.some(b=>b.source!=='live'),'offline coaches missing');
check(Trams.list().some(t=>t.source==='sim'),'offline trams missing');
const bus=Drivers.visibleBuses.find(b=>b.source!=='live'&&!b.retired);
const tram=Trams.__fleet().find(t=>!t.parked);
bus.passengers=[{}];tram.passengers=[{}];
SofiaLive.fleetPolicy='official';
Trams.update(.05);Drivers.update(.05,null);
const buses=Drivers.visibleBuses.filter(b=>b.source!=='live'&&b.source!=='stale');
const trams=Trams.list().filter(t=>t.source==='sim');
check(buses.length===1&&buses[0].id===bus.id,'unprotected synthetic road actors remain');
check(trams.length===1&&trams[0].id===tram.id,'unprotected synthetic tram actors remain');
check(bus.finishing&&tram.finishing,'protected services can admit new passengers');
bus.passengers=[];tram.passengers=[];
Trams.update(.05);Drivers.update(.05,null);
check(!Drivers.visibleBuses.some(b=>b.source!=='live'&&b.source!=='stale'),'finished synthetic coach remains');
check(!Trams.list().some(t=>t.source==='sim'),'finished synthetic tram remains');
check(!Drivers.nearbyVehicles(Drivers.placeBus(bus).x,Drivers.placeBus(bus).y,1).some(q=>q.actor===bus),'invisible simulated bus blocks occupancy');
const now=Date.now();
const row=(kind,id,x,y)=>({kind,id,num:'6',lineKnown:true,routeId:kind==='tram'?'TM6':'A6',tripId:id,
 x,y,bearing:90,observedAt:now,speed:5,stopped:false,source:'live'});
const rows=[row('tram','tram:outer',-10,30),row('bus','bus:outer',-14,30),
 row('trolleybus','trolleybus:outer',-18,30),row('tram','tram:central',48,48)];
SofiaLive.apply({rows,coverage:new Set(['tram','bus','trolleybus']),publicationKind:'positions',feedAt:now},now);
const ex=SofiaLive.exteriorReports(now);
check(ex.length===3&&ex.every(a=>a.source==='live'),'exterior official reports missing');
const data={roads:[],routes:[['0','8',-2500,-2000,-1900,-2000]]};
const table={days:[[],[1]],trips:[[0,60,1,0]],patterns:[[0,0,0,0,30,30,300,60,60,600]]};

 // A long tram on a narrow straight street must not be rejected by the
 // corners of its enclosing disc; actual padded contact remains blocked.
 const tile=WorldScale.metresPerTile,wx=-10,wy=30;
 const coord=(x,y)=>[(wx-48+x)*tile,(wy-48+y)*tile];
 const rect=(l,t,r,b)=>[8,...coord(l,t),...coord(r,t),...coord(r,b),...coord(l,b)];
 const cell=Math.floor(wx/OuterStreets.side)+','+Math.floor(wy/OuterStreets.side);
 const streets=(poly,water=[])=>OuterStreets.create({roads:[],routes:[],buildings:{[cell]:poly},water:{[cell]:water}});
 const tramDim=VehicleGeometry.size('tram'),disc=Math.hypot(tramDim.l,tramDim.w);
 const narrow=streets([rect(-.3,.28,.3,.45)]);
 check(narrow.wallAt(wx,wy,disc)&&!narrow.wallVehicleAt(wx,wy,0,tramDim),'narrow street disc false positive');
 check(narrow.wallVehicleAt(wx,wy,Math.PI/2,tramDim),'rotated tram truly intersects building');
 check(streets([rect(-.03,-.03,.03,.03)]).wallVehicleAt(wx,wy,0,tramDim),'polygon wholly within box');
 check(streets([rect(-1,-1,1,1)]).wallVehicleAt(wx,wy,0,tramDim),'box wholly within polygon');
 check(streets([rect(-1,.18,1,.22)]).wallVehicleAt(wx,wy,0,tramDim),'padded edge crossing blocked');
 check(streets([rect(.69,-.01,.71,.01)]).wallVehicleAt(wx,wy,0,tramDim),'padded longitudinal contact blocked');
 const wet=streets([], [...coord(-.3,.28),...coord(.3,.28),...coord(0,.45)]);
 check(wet.waterAt(wx,wy,disc)&&!wet.waterVehicleAt(wx,wy,0,tramDim)&&wet.waterVehicleAt(wx,wy,Math.PI/2,tramDim),'water narrow phase');

const world={onRoad:()=>true};
const sim=OuterTransit.create(data,table,world);
const prior=sim.update(0,0)[0];check(prior?.source==='sim','outer offline actor absent');
const active=sim.update(0,.1,ex);
check(active.length===3&&active.every(a=>a.source==='live'),'outer mixed/invented actors');
const partition=d=>d.reports===d.admitted+Object.values(d.reasons).reduce((a,b)=>a+b,0)&&d.held<=d.admitted;
check(partition(sim.admissionDiagnostics())&&sim.admissionDiagnostics().admitted===3,'exterior admitted partition');
check(!JSON.stringify(sim.admissionDiagnostics()).includes('tram:outer'),'vehicle identity leaked in aggregate');
check(sim.trip(prior.id)===null,'hidden synthetic trip remains rideable');
const current=sim.update(0,.2,[],prior.id);
check(current.length===1&&current[0].id===prior.id,'protected outer journey disappeared');
check(sim.update(0,.3,[]).length===0,'outer empty official snapshot fills simulated actors');
// The real CGM publication commonly omits every bearing. Recover it only
// from two measured positions that select the same line's unique shape.
const headingless=[['tram','0','6',-18],['bus','3','84',-22],['trolleybus','11','9',-26]];
const routes=headingless.map(([kind,type,num,y])=>[type,num,-1700,(y-48)*25,-1400,(y-48)*25]);
const directionSim=OuterTransit.create({roads:[],routes}, {days:[[],[]],trips:[],patterns:[]},world);
const first=headingless.map(([kind,type,num,y],i)=>({...row(kind,'headingless:'+i,-18,y),num,bearing:null,ang:null,routeId:type+num,tripId:'shape:'+i,observedAt:now}));
check(directionSim.update(0,.1,first).length===0,'headingless first observation guessed orientation');
check(partition(directionSim.admissionDiagnostics())&&directionSim.admissionDiagnostics().reasons['unresolved-heading']===3,'unresolved heading not counted');
// A verified static direction may orient even the first stationary report,
// but only the exact existing line/shape; losing that evidence stops claiming it.
let validStatic=true;
const staticData={roads:[],routes,tripDirectionIndex:{valid:()=>validStatic,routeFor:r=>r.tripId==='shape:0'&&r.routeId===first[0].routeId?0:null}};
const staticSim=OuterTransit.create(staticData,{days:[[],[]],trips:[],patterns:[]},world);
const staticFirst=staticSim.update(0,.1,[{...first[0],stopped:true}],null,now);
check(staticFirst.length===1&&staticFirst[0].bearingSource==='static-trip-direction'&&staticFirst[0].x===first[0].x&&staticFirst[0].y===first[0].y,'fresh exact stationary static direction was not used');
check(staticSim.update(0,.2,[{...first[1],stopped:true}],null,now).length===0,'unmatched static trip guessed heading');
check(staticSim.update(0,.3,[{...first[0],y:first[0].y+2,observedAt:now+1000,stopped:true}],null,now+1000).length===0,'static geometry admitted far-off measured position');
validStatic=false;
const expiredStatic=staticSim.update(0,.4,[{...first[0],stopped:true,observedAt:now+2000}],null,now+2000);
check(expiredStatic.length===0,'expired static trip claimed a new heading');
const second=first.map(a=>({...a,x:a.x+1,observedAt:now+10000}));
const recovered=directionSim.update(0,.2,second);
check(recovered.length===3&&recovered.every(a=>a.bearingSource==='matched-observations'&&Math.abs(a.ang)<.001),'headingless measured line movement not recovered');
check(recovered.every(a=>a.x===-17),'matched heading changed reported location');
const third=second.map(a=>({...a,x:a.x+1,observedAt:now+20000}));
const heldStart=directionSim.update(0,.3,third,null,now+20000);
check(heldStart.length===3&&heldStart.every(a=>Math.abs(a.x+17)<.001&&a.estimatedPosition),'matched motion jumped before playback');
const middle=directionSim.update(0,.4,third,null,now+20500);
check(middle.every(a=>Math.abs(a.x+16.5)<.001&&a.wheelDistance>.49&&a.wheelDistance<.51&&a.reportedX===-16),'measured movement did not follow observed half-leg');
const end=directionSim.update(0,.5,third,null,now+21000);
check(end.every(a=>a.x===-16&&Math.abs(a.wheelDistance-1)<.001&&!a.estimatedPosition),'measured leg did not finish at raw endpoint');
const noFuture=directionSim.update(0,.6,third,null,now+23000);
check(noFuture.every(a=>a.x===-16&&Math.abs(a.wheelDistance-1)<.001),'motion extrapolated or wheel traveled without an observation');
const wrong=third.map(a=>({...a,x:a.x+1,num:'unknown',observedAt:now+30000}));
check(directionSim.update(0,.7,wrong,null,now+30000).length===0,'unknown line guessed orientation');
// A wall in the interior of a measured leg blocks the complete swept
// footprint even when both endpoint positions are clear. A timed-out
// leg reacquires the latest raw fix without assigning imaginary wheel travel.
const blockedSim=OuterTransit.create({roads:[],routes},{days:[[],[]],trips:[],patterns:[]},
 {onRoad:()=>true,wallAt:(x,y,r)=>x>-17.62&&x<-17.38});
const a0={...first[1],bearing:90,ang:0};const a1={...a0,x:a0.x+1,observedAt:now+10000};
check(blockedSim.update(0,0,[a0],null,now).length===1,'direct exterior report missing');
blockedSim.update(0,.1,[a1],null,now+10000);
const blocked=blockedSim.update(0,.2,[a1],null,now+10600)[0];
check(blocked&&blocked.transitionBlocked&&blocked.x<=-17.62&&blocked.wheelDistance<.4,'swept obstruction was skipped');
const recoveredAtRaw=blockedSim.update(0,.3,[a1],null,now+13001)[0];
check(recoveredAtRaw&&recoveredAtRaw.x===-17&&recoveredAtRaw.positionDiscontinuity&&recoveredAtRaw.wheelDistance<.4,'failed leg invented movement instead of explicit reacquisition');
SofiaLive.apply({rows:first,coverage:new Set(['tram','bus','trolleybus']),publicationKind:'positions',feedAt:now+1},now+1);
check(SofiaLive.reportedMapRows(now+1).length===3&&SofiaLive.exteriorReports(now+1).length===3,'raw map discarded headingless reports');
// Reports remain separate from admission; reject overlapping physical
// footprints even across an exterior spatial bucket boundary.
const pair=[{...ex[0],x:-10.04,y:30},{...ex[1],x:-9.96,y:30}];
check(sim.update(0,.4,pair).length===1,'overlapping reported exterior vehicles admitted');
check(partition(sim.admissionDiagnostics())&&sim.admissionDiagnostics().reasons['official-overlap']===1,'exterior overlap reason');
const fit=OuterTransit.create(data,table,{onRoad:(x)=>x < -5});
check(fit.update(0,.1,[{...ex[0],x:-3},ex[1]]).length===1,'off-road exterior fix admitted');
check(partition(fit.admissionDiagnostics())&&fit.admissionDiagnostics().reasons['off-road']===1,'off-road reason');
const geometry=OuterTransit.create(data,table,{onRoad:()=>true,wallAt:x=>x<-12,waterAt:x=>x>-11});
check(geometry.update(0,.1,ex).length===0,'building/water admitted');
check(partition(geometry.admissionDiagnostics())&&geometry.admissionDiagnostics().reasons['building-overlap']===2&&geometry.admissionDiagnostics().reasons['water-overlap']===1,'geometry reason partition');
const budget=OuterTransit.create(staticData,table,world);
validStatic=true;
const many=Array.from({length:60},(_,i)=>({...first[0],id:'budget:'+i,x:-18-i}));
budget.update(0,.1,many,null,now);
check(partition(budget.admissionDiagnostics())&&budget.admissionDiagnostics().reasons['route-match-budget']===12,'route budget partition');
budget.update(0,.2,many,null,now+1);
check(partition(budget.admissionDiagnostics())&&!budget.admissionDiagnostics().reasons['route-match-budget'],'budget did not make progress');
budget.update(0,.3,null);
check(budget.admissionDiagnostics()===null,'offline diagnostics not cleared');
// transport lifecycle must not choose a different fleet policy.
SofiaLive.stop();check(SofiaLive.officialOnly(),'stopping transport silently changed policy');
const edge={...rows[3],x:GRID,y:48,observedAt:now+1000};
SofiaLive.apply({rows:[edge],coverage:new Set(['tram']),publicationKind:'positions',feedAt:now+1000},now+1000);
check(SofiaLive.reportedFleet(now+1000).outsideBoard===1,'half-open seam counts differ');
check(!SofiaLive.list('tram',now+1000).some(t=>t.id===edge.id),'east seam visible in central world');
check(SofiaLive.exteriorReports(now+1000).some(t=>t.id===edge.id),'east seam not exterior');
const crossing={...rows[3],x:-.2,y:48,observedAt:now+2000};
SofiaLive.apply({rows:[crossing],coverage:new Set(['tram']),publicationKind:'positions',feedAt:now+2000},now+2000);
check(!SofiaLive.list('tram',now+2000).some(t=>t.id===crossing.id),'same reported identity still visible inside central seam');
check(SofiaLive.exteriorReports(now+2000).some(t=>t.id===crossing.id),'seam report not exposed to exterior owner');
check(SofiaLive.exteriorReports(now+SofiaLive.MAX_AGE+2001).length===0,'stale exterior report');

SofiaLive.stop();SofiaLive.setClearance(null);
SofiaLive.HANDOFF_MS=0;
const rawCentral={...rows[3],id:'central:headingless',tripId:'central-shape',x:40,y:40,bearing:null,observedAt:now+3000};
const publish=(report,clock)=>SofiaLive.apply({rows:[report],coverage:new Set(['tram']),publicationKind:'positions',feedAt:clock},clock);
const realRoutePaths=SofiaLive.routePaths;
SofiaLive.routePaths=(report,...args)=>report.id===rawCentral.id?[{pts:[[39,40],[44,40]],cum:[0,5],len:5,index:0}]:realRoutePaths.call(SofiaLive,report,...args);
publish(rawCentral,now+3000);
check(SofiaLive.reportedMapRows(now+3000).some(r=>r.id===rawCentral.id&&r.bearing===null),'central raw headingless point disappeared');
check(!SofiaLive.list('tram',now+3000).some(r=>r.id===rawCentral.id),'central first headingless report guessed orientation');
check(partition(SofiaLive.admissionDiagnostics(now+3000))&&SofiaLive.admissionDiagnostics(now+3000).reasons['unresolved-heading']===1,'central unresolved partition');
let currentIndex=true;
const centralIndex={valid:()=>currentIndex,routeFor:(r)=>currentIndex&&r.tripId==='central-shape'?0:null};
SofiaLive.setTripDirectionIndex(centralIndex,[['0','6',(39-48)*25,(40-48)*25,(44-48)*25,(40-48)*25]]);
publish(rawCentral,now+3001);
const oriented=SofiaLive.tracks.get(rawCentral.id)?.row;
check(oriented?.bearing===90&&oriented.bearingSource==='static-trip-direction'&&oriented.etaBearing===null,'central exact static heading must not become ETA');
check(oriented.x===40&&oriented.y===40,'central static heading changed raw fix');
check(partition(SofiaLive.admissionDiagnostics(now+3001))&&SofiaLive.admissionDiagnostics(now+3001).admitted===1,'central static admission partition');
currentIndex=false;
check(!SofiaLive.list('tram',now+3002).some(r=>r.id===rawCentral.id),'expired static direction remained visible');
check(SofiaLive.admissionDiagnostics(now+3002).reasons['expired-static-direction']===1,'central expired orientation reason');
const movedCentral={...rawCentral,x:41,observedAt:now+13000};
publish(movedCentral,now+13000);
const measured=SofiaLive.tracks.get(rawCentral.id)?.row;
check(measured?.bearingSource==='matched-observations'&&Math.abs(measured.etaBearing-90)<.001,'actual central measured pair did not recover ETA evidence');
check(SofiaLive.reportedMapRows(now+13000).some(r=>r.id===rawCentral.id&&r.x===41&&r.bearing===null),'derived heading altered raw publication');
publish({...movedCentral,x:-.1,observedAt:now+14000},now+14000);
check(!SofiaLive.tracks.has(rawCentral.id)&&SofiaLive.exteriorReports(now+14000).some(r=>r.id===rawCentral.id),'central retained exterior-owned track');
SofiaLive.routePaths=realRoutePaths;
SofiaLive.setClearance((pose,prev,d)=>{if(d)d.reason='pedestrian-overlap';return false;});
const occupiedCentral={...rows[3],id:'central:occupied-debug',observedAt:now+15000};
publish(occupiedCentral,now+15000);
check(partition(SofiaLive.admissionDiagnostics(now+15000))&&SofiaLive.admissionDiagnostics(now+15000).reasons['pedestrian-overlap']===1,'central pending clearance reason');
SofiaLive.setClearance(null);
return {protectedRoad:bus.id,protectedRail:tram.id,exterior:ex.length};
}
`);
console.log('Official fleet ownership and exterior contract passed',run());
