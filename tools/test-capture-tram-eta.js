'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const api=require('./capture-tram-eta');
const now=Date.UTC(2026,11,27,9,0,0),marker={n:'Platform',x:10,y:15,s:12};
const mapping={schemaVersion:1,staticSource:{sha256:'a'.repeat(64)},serviceDate:'20261227',
 platform:{id:'P',name:'Platform',lat:42.7,lon:23.3},trips:[
  {routeId:'TM1',tripId:'same',directionId:0,stops:[{stopSequence:3,platformId:'PREV'},{stopSequence:7,platformId:'P'},{stopSequence:9,platformId:'NEXT'},{stopSequence:12,platformId:'P'}]},
  {routeId:'TM1',tripId:'same',directionId:1,stops:[{stopSequence:2,platformId:'PREV2'},{stopSequence:6,platformId:'P'}]},
  {routeId:'TM1',tripId:'sibling',directionId:0,stops:[{stopSequence:1,platformId:'PREV'},{stopSequence:8,platformId:'P'}]}
 ]};
const prep=api.prepare(mapping,()=>({x:10,y:15}));
const approach={along:4,qaTargets:[{here:marker,dir:1,serviceStart:0,serviceEnd:30}]};
const row={kind:'tram',source:'live',lineKnown:true,routeId:'TM1',tripId:'same',startDate:'20261227',directionId:0,stopSequence:9,at:'NEXT',observedAt:now-1000,id:'PRIVATE-VEHICLE'};
const get=(r=row,a=approach,m=marker,seconds=75)=>api.resolve(prep,r,a,m,seconds,now);
const good=get().prediction;
assert.equal(good.stopSequence,12);
assert.equal(good.seconds,75);
assert.equal(good.status,'estimated');
assert.equal(good.fixAtMs,now-1000);
assert.ok(!JSON.stringify(good).includes('PRIVATE-VEHICLE')&&!('x' in good));
assert.equal(get({...row,stopSequence:3,at:'PREV'}).omitted,'ambiguous-repeated-platform');
assert.equal(get({...row,stopSequence:9,at:'P'}).omitted,'inconsistent-current-stop');
assert.equal(get({...row,directionId:0,tripId:'sibling',stopSequence:1,at:'PREV'}).prediction.stopSequence,8);
assert.equal(get({...row,directionId:1,stopSequence:2,at:'PREV2'}).prediction.stopSequence,6);
assert.equal(get({...row,startDate:null}).omitted,'missing-exact-journey');
assert.equal(get({...row,stopSequence:null}).omitted,'missing-exact-journey');
assert.equal(get({...row,tripId:'other'}).omitted,'no-exact-static-trip');
assert.equal(get(row,{...approach,qaTargets:[...approach.qaTargets,{here:{...marker,x:10.1},serviceStart:0,serviceEnd:30}]}).omitted,'ambiguous-game-target');
assert.equal(get(row,approach,{...marker,x:10.1}).omitted,'marker-platform-mismatch');
assert.equal(get({...row,source:'stale'}).prediction.status,'stale');
assert.equal(get({...row,transitionBlocked:true}).prediction.status,'held');
assert.equal(get({...row,stopped:true}).prediction.status,'stopped');
assert.equal(get({...row,noProgress:true}).prediction.status,'no-progress');
assert.equal(get({...row,observedAt:now-91000}).prediction.status,'stale');
assert.equal(get(row,null).prediction.status,'unknown');
assert.equal(get({...row,observedAt:now+1}).prediction.status,'unknown');
assert.equal(api.collect(prep,[[row,approach,marker,75],[row,approach,marker,76]],now).predictions.length,0);
assert.throws(()=>api.prepare({...mapping,trips:[...mapping.trips,mapping.trips[0]]},()=>({x:10,y:15})),/duplicate/i);
assert.throws(()=>api.instrumentTrams('changed source'),/marker/);
// Actual bundled ETA code, not a second estimation implementation.
// Use an isolated synthetic live row on a real fitted route; the game
// chooses its actual platform and conservative ETA.
const root=path.join(__dirname,'../game/js');
const names=['util','data','geo','tramroutes','transit-calendar-data','transit-routes-data','roads','streets','trams','live'];
const source=names.map(n=>{
 const s=fs.readFileSync(path.join(root,n+'.js'),'utf8');
 return n==='trams'?api.instrumentTrams(s).replace('    routes,','    __pointAt:pointAt, routes,'):s;
}).join('\n');
const helper=fs.readFileSync(path.join(__dirname,'capture-tram-eta.js'),'utf8');
const observed=vm.runInNewContext(helper+'\n'+source+'\n'+`
 Date.now=()=>stamp;Trams.fit(0,GRID);
 let verified=null;
 for(const station of TRAM_STOPS){
  if(verified)break;
  for(const route of Trams.routes.filter(r=>station.nums.includes(r.num))){
   if(verified)break;
   for(const p of route.paths){
    if(verified)break;
    const target=p.stops.find(s=>s.n===station.n&&Math.hypot(s.x-station.x,s.y-station.y)<.06);
    if(!target)continue;
    for(const dir of [1,-1]){
     const s=(target.markerS??target.s)-dir*2;
     if(s<0||s>p.len)continue;
     const pose=Trams.__pointAt(p,s,dir);
     const bearing=(Math.atan2(pose.dx*dir,-pose.dy*dir)*180/Math.PI+360)%360;
     const row={kind:'tram',source:'live',lineKnown:true,id:'synthetic-fixture-vehicle',num:route.num,routeId:route.id,
       tripId:'SYN',startDate:'20261227',directionId:0,stopSequence:1,at:'PREV',
       x:pose.x,y:pose.y,dx:pose.dx*dir,dy:pose.dy*dir,etaBearing:bearing,bearing,speed:5,etaSpeed:5,
       observedAt:stamp-1000,validUntil:stamp+89000,stopped:false,matchUncertainty:0};
     SofiaLive.frameRows=[row];
     const geo=tileToGeo(station.x,station.y);
     const map={schemaVersion:1,staticSource:{sha256:'a'.repeat(64)},serviceDate:'20261227',
       platform:{id:'SYN-P',name:station.n,lat:geo.lat,lon:geo.lon},
       trips:[{routeId:route.id,tripId:'SYN',directionId:0,stops:[{stopSequence:1,platformId:'PREV'},{stopSequence:7,platformId:'SYN-P'}]}]};
     const result=SofiaArrivalCapture.capture(map,geoToTile,Trams.nextAt,()=>stamp);
     const captured=result.predictions.find(x=>x.status==='estimated');
     if(!captured)continue;
     const ui=Trams.nextAt(station.x,station.y,.08).eta.find(x=>x.live&&Number.isFinite(x.seconds));
     if(!ui)continue;
     verified={result,captured,displaySeconds:ui.seconds,route:route.id,dir};
     break;
    }
   }
  }
 }
 if(!verified)throw Error('No exact synthetic live game ETA could be captured');
 verified;
`,{window:{},document:{},Uint8Array,TextDecoder,stamp:now});
assert.equal(observed.captured.seconds,observed.displaySeconds);
assert.equal(observed.captured.stopSequence,7);
assert.ok(!JSON.stringify(observed.result).includes('synthetic-fixture-vehicle'));
console.log('Exact forecast identity and real pre-group game ETA passed:',observed.captured.seconds);
