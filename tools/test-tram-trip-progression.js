'use strict';
// Run every scheduled path alone in each direction. This covers complete
// trips, including looped branches, without treating traffic delays as
// route failures. Mixed traffic and blocked turnbacks have separate tests.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),all=[...fleet],visits=[];
Trams.onStop((actor,stop)=>visits.push(stop));
let steps=0,stops=0,runs=0,maxDelta=0,maxYaw=0;
const dt=.1;
for(const route of Trams.routes)for(const path of route.paths)for(const dir of [-1,1]){
  const tram=all.find(t=>t.path===path);
  assert(tram,'missing simulated service '+route.id);
  const start=path.serviceStart??path.startS;
  const from=dir>0?start:path.endS,to=dir>0?path.endS:start;
  // A stop exactly at the origin was served before the cab change.
  const expected=path.stops.filter(st=>(st.s-from)*dir>0&&(to-st.s)*dir>=0);
  if(dir<0)expected.reverse();
  const budget=Math.ceil(Math.abs(to-from)/tram.speed/dt)+
    (2+Math.ceil(Trams.dwellSeconds/dt))*expected.length+2;
  Object.assign(tram,{s:from,dir,parked:false,finishing:false,dwell:0,at:null,
    travelDistance:0,bodySign:1,wheelDistance:0,platformVisit:0});
  fleet.splice(0,Infinity,tram);
  visits.length=0;
  let prev=Trams.__pointAt(path,from,dir);
  for(let i=0;i<budget&&tram.dir===dir;i++){
    const before=tram.s,wait=tram.dwell;
    Trams.update(dt);
    const delta=(tram.s-before)*dir;
    assert(delta>=0&&delta<=tram.speed*dt+1e-8,route.id+' distance');
    if(wait>0)assert.equal(tram.s,before);
    else if(tram.at)assert.equal(tram.dwell,Trams.dwellSeconds);
    const p=Trams.__pointAt(path,tram.s,tram.dir);
    const d=Math.hypot(p.x-prev.x,p.y-prev.y);
    const yaw=Math.acos(Math.min(1,Math.abs(p.dx*prev.dx+p.dy*prev.dy)));
    assert(d<.05&&yaw<.1,route.id+' discontinuity at '+tram.s);
    maxDelta=Math.max(maxDelta,d);maxYaw=Math.max(maxYaw,yaw);prev=p;
    steps++;
  }
  assert.equal(tram.s,to,route.id+' stopped early');
  assert.equal(tram.dir,-dir);
  assert(Math.abs(tram.travelDistance-Math.abs(to-from))<1e-7);
  assert.deepEqual(visits,expected,route.id+' stop order');
  assert.equal(tram.platformVisit,expected.length);
  stops+=visits.length;runs++;
}
assert(runs>=60&&stops>=341);
console.log('Complete directional tram trips',{steps,stops,runs,maxDelta,maxYaw});
`)(require('node:assert/strict'));
