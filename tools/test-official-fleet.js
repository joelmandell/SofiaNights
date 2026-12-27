'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const read=n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8');
const env=prefix.replace("let SofiaLive={covered:()=>false,list:()=>[]};",'');
const run=new Function(env+read('live')+code+read('outer-streets')+read('outer-transit')+read('transit-calendar-data')+read('transit-calendar')+`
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
const world={onRoad:()=>true};
const sim=OuterTransit.create(data,table,world);
const prior=sim.update(0,0)[0];check(prior?.source==='sim','outer offline actor absent');
const active=sim.update(0,.1,ex);
check(active.length===3&&active.every(a=>a.source==='live'),'outer mixed/invented actors');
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
const second=first.map(a=>({...a,x:a.x+1,observedAt:now+10000}));
const recovered=directionSim.update(0,.2,second);
check(recovered.length===3&&recovered.every(a=>a.bearingSource==='matched-observations'&&Math.abs(a.ang)<.001),'headingless measured line movement not recovered');
check(recovered.every(a=>a.x===-17),'matched heading changed reported location');
const wrong=second.map(a=>({...a,x:a.x+1,num:'unknown',observedAt:now+20000}));
check(directionSim.update(0,.3,wrong).length===0,'unknown line guessed orientation');
SofiaLive.apply({rows:first,coverage:new Set(['tram','bus','trolleybus']),publicationKind:'positions',feedAt:now+1},now+1);
check(SofiaLive.reportedMapRows(now+1).length===3&&SofiaLive.exteriorReports(now+1).length===3,'raw map discarded headingless reports');
// Reports remain separate from admission; reject overlapping physical
// footprints even across an exterior spatial bucket boundary.
const pair=[{...ex[0],x:-10.04,y:30},{...ex[1],x:-9.96,y:30}];
check(sim.update(0,.4,pair).length===1,'overlapping reported exterior vehicles admitted');
const fit=OuterTransit.create(data,table,{onRoad:(x)=>x < -5});
check(fit.update(0,.1,[{...ex[0],x:-3},ex[1]]).length===1,'off-road exterior fix admitted');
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
return {protectedRoad:bus.id,protectedRail:tram.id,exterior:ex.length};
}
`);
console.log('Official fleet ownership and exterior contract passed',run());
