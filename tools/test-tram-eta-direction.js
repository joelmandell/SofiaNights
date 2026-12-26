'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const modules=['util','data','geo','roads','streets','trams','live']
 .map(n=>fs.readFileSync(require.resolve('../game/js/'+n+'.js'),'utf8')).join('\n');
new Function('assert',`
const window={},document={};
const TRAM_ROUTES=[{num:'P',id:'TMP',paths:[[[10,20],[40,20]]],stops:[]}];
const TRAM_STOPS=[{n:'East',nums:['P'],x:35,y:20},{n:'West',nums:['P'],x:12,y:20}];
const TRAM_RAILS=[];
`+modules+`
{
SofiaLive.HANDOFF_MS=0;
let now=Date.now()-40000;
const fix=(x,bearing=null,y=20,tripId='trip')=>{
 now+=4000;
 const row={kind:'tram',routeId:'TMP',num:'P',tripId,id:'coach',x,y,bearing,speed:5,observedAt:now};
 SofiaLive.apply({rows:[row],coverage:new Set(['tram']),feedAt:now},now);
};
const eta=x=>Trams.nextAt(x,20,.1).eta.find(e=>e.live);
function unknown(){
 const tr=Trams.list()[0];
 assert.equal(tr.source,'live');
 assert(Number.isFinite(tr.ang));
 for(const x of [12,35]){
  assert.equal(eta(x)?.seconds,null,'untrusted heading produced an arrival');
  assert.equal(eta(x).live,true);
 }
}
Trams.setLive([{num:'P',x:20,y:20}]);
assert.equal(eta(35).seconds,null);
Trams.setLive(null);
fix(20);unknown();assert(Trams.nextAt(35,20,.1).eta.some(e=>!e.live&&Number.isFinite(e.seconds)),'unpaired observation erased simulated estimate');
fix(20);unknown();assert(Trams.nextAt(35,20,.1).eta.some(e=>!e.live&&Number.isFinite(e.seconds)),'unpaired observation erased simulated estimate');
fix(21);
assert(eta(35).seconds>0);
assert.equal(eta(12),undefined);
fix(21);
assert(eta(35).seconds>0);
fix(21,null,20,'other');unknown();
fix(21,0,20,'other');unknown();
fix(21,270,20,'other');
assert(eta(12).seconds>0);
assert.equal(eta(35),undefined);
fix(22,270,24,'other');
assert(Trams.list()[0].transitionBlocked);
unknown();
}`)(assert);
console.log('Live tram ETA direction, trip changes and held observations passed');

// A shared approach cannot identify the branch, even if only one
// branch passes near the queried platform.
new Function('assert',`
const window={},document={};
const TRAM_ROUTES=[
 {num:'B',id:'TMB',paths:[[[10,20],[30,20],[40,20]],[[10,20],[30,20],[30,35]]],stops:[]},
 {num:'L',id:'TML',paths:[[[10,20],[30,20],[30,25],[10,25],[10,20],[40,20]]],stops:[]}
];
const TRAM_STOPS=[{n:'East',nums:['B','L'],x:38,y:20}];
const TRAM_RAILS=[];
`+modules+`
Trams.fit(0,96);
const row={kind:'tram',source:'live',num:'B',x:20,y:20,etaBearing:90,speed:5,observedAt:Date.now()};
SofiaLive.covered=()=>true;
SofiaLive.list=()=>[row];
const eta=()=>Trams.nextAt(TRAM_STOPS[0].x,20,.1).eta.find(e=>e.live);
assert.equal(eta().seconds,null,'unresolved fork');
assert.equal(eta().uncertain,false,'fresh fix on a fork mislabeled as held');
row.stopped=true;assert.equal(eta().stopped,true);row.stopped=false;
row.transitionBlocked=true;
assert.equal(eta().uncertain,true,'rejected observation lost held label');
row.transitionBlocked=false;
row.num='L';
assert.equal(eta().seconds,null,'repeated eastbound pass');
row.x=32;row.etaBearing=270;
TRAM_STOPS[0].x=20;
assert.equal(eta().seconds,null,'platform visited twice');
TRAM_STOPS[0].x=38;
row.num='B';row.etaBearing=90;
assert(eta().seconds>0,'past fork');
const timestamp=row.observedAt;
for(const stamp of [undefined,null,NaN]){
 row.observedAt=stamp;
 assert.equal(eta().seconds,null,'untimed live tram exposed an arrival');
}
row.observedAt=timestamp;
assert(eta().seconds>0,'timestamp recovery failed');
row.etaBearing=45;
assert.equal(eta().seconds,null,'weak heading');
row.etaBearing=270;
assert.equal(eta(),undefined,'heading away from stop');
`)(assert);

// A shared inbound track may give an ETA without identifying the exit.
new Function('assert',`
const window={},document={};
const TRAM_STOPS=['West','Centre','East'].map((n,i)=>({n,nums:['P'],x:15+10*i,y:20}));
const TRAM_ROUTES=[{num:'P',id:'TMP',paths:[[[10,20],[40,20]]],stops:TRAM_STOPS}];
const TRAM_RAILS=[];
`+modules+`
Trams.fit(0,96);
const row={kind:'tram',source:'live',num:'P',x:20,y:20,etaBearing:90,speed:5,observedAt:Date.now()};
SofiaLive.list=()=>[row];
const eta=()=>Trams.nextAt(25,20,.1).eta.find(e=>e.live);
const path=Trams.routes[0].paths[0];
assert.equal(eta().nextStop,'East');
assert.equal(eta().source,'live');
assert.equal(eta().status,'estimated');
const marker=path.stops[1].markerS;
path.stops[1].markerS=path.stops[0].s-.1;
assert.equal(eta().seconds,null,'reversed stop order produced an arrival');
path.stops[1].markerS=marker;
const missing=path.stops.splice(1,1);
assert.equal(eta().seconds,null,'missing platform inferred from nearby track');
path.stops.splice(1,0,...missing);
const other={...path,stops:path.stops.map(st=>st.n==='East'?{...st,n:'Other'}:st)};
Trams.routes[0].paths.push(other);
assert(eta().seconds>0);
assert.equal(eta().nextStop,null,'ambiguous exit advertised');
Trams.routes[0].paths.pop();
row.x=30;row.etaBearing=270;
assert.equal(eta().nextStop,'West');
path.serviceStart=10;
assert.equal(eta().nextStop,null,'exit beyond service boundary');
row.transitionBlocked=true;
assert.equal(eta().nextStop,null);
`)(assert);

// Playback can still be before the bend when a newer fix is past a stop.
new Function('assert','Date',`
const window={},document={};
const TRAM_ROUTES=[{num:'P',id:'TMP',paths:[[[10,20],[20,20],[20,35]]],stops:[]}];
const TRAM_STOPS=[{n:'West',nums:['P'],x:19,y:20},{n:'South',nums:['P'],x:20,y:28}];
const TRAM_RAILS=[];
`+modules+`
SofiaLive.HANDOFF_MS=0;
const fixTime=Date.now();
function fix(x,y,t){
 const row={kind:'tram',routeId:'TMP',num:'P',tripId:'out',id:'coach',source:'live',
   x,y,bearing:null,speed:5,observedAt:t};
 SofiaLive.apply({rows:[row],coverage:new Set(['tram']),feedAt:t},t);
}
fix(16,20,fixTime-40000);
fix(20,24,fixTime);
const track=SofiaLive.tracks.get('coach');
const shown=SofiaLive.sample(track,fixTime);
assert.equal(shown.x,16);
assert.equal(shown.etaBearing,90);
const endpoint=SofiaLive.arrivalPose(shown);
assert.deepEqual([endpoint.x,endpoint.y,endpoint.etaBearing],[20,24,180]);
assert.equal(Trams.nextAt(19,20,.1).eta.find(e=>e.live),undefined);
const arrival=Trams.nextAt(20,28,.1).eta.find(e=>e.live);
assert.equal(arrival.seconds,40);
assert.equal(arrival.upperSeconds,80);
track.row.stopped=true;
assert.equal(Trams.nextAt(19,20,.1).eta.find(e=>e.live),undefined);
const waiting=Trams.nextAt(20,28,.1).eta.find(e=>e.live);
assert(waiting.stopped);
assert.equal(waiting.seconds,null);
delete track.row.stopped;
for(const extra of [{tripId:'return'},{source:'stale'},{observedAt:fixTime-1},{transitionBlocked:true},
                    {stopped:true},{etaBearing:null}]){
 const other={...shown,...extra};
 assert.equal(SofiaLive.arrivalPose(other),other);
}
assert.deepEqual(SofiaLive.sample(track,fixTime),shown);
`)(assert,class extends Date {static now(){return 2e12;}});
