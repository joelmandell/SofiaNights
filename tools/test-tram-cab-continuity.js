'use strict';
// Cab changes reverse the active lamps, never the physical carriage.
// Check every source shape, including clipped edges, inset ends and the
// short UASG turnbacks where the approach tangents differ by nearly 28°.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const fleet=Trams.__fleet(),all=[...fleet];
let turns=0,stops=0,short=0,worstYaw=0;
for(const route of Trams.routes)for(const path of route.paths)for(const dir of [-1,1]){
  const tr=all.find(t=>t.path===path);
  assert(tr,'no scheduled tram on '+route.id);
  const end=dir===1?path.endS:(path.serviceStart??path.startS);
  const a=Trams.__pointAt(path,end,dir),b=Trams.__pointAt(path,end,-dir);
  assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-8,route.id+' moved at cab change');
  assert(a.dx*b.dx+a.dy*b.dy>1-1e-8,route.id+' rotated at cab change');
  if(path.uasg?.short&&dir===1)short++;
  fleet.splice(0,fleet.length,tr);
  const start=end-dir*.42;
  Object.assign(tr,{dir,s:start,travelDistance:0,dwell:0,at:null,speed:.42,
    parked:false,finishing:false,bodySign:1,wheelDistance:0,platformVisit:0});
  let prev=Trams.list()[0],reversed=false;
  for(let i=0;i<300;i++){
    const last=tr.s,travel=tr.dir;
    Trams.update(.05);
    const p=Trams.list()[0];
    assert((tr.s-last)*travel>=-1e-8,route.id+' moved backwards');
    assert((end-tr.s)*dir>=-1e-8,route.id+' crossed terminal');
    assert(Math.hypot(p.x-prev.x,p.y-prev.y)<.024,route.id+' jumped');
    const dot=(prev.dx*p.dx+prev.dy*p.dy)*prev.bodySign*p.bodySign;
    const yaw=Math.acos(Math.min(1,dot));
    assert(yaw<.05,route.id+' snapped by '+yaw+' rad');
    worstYaw=Math.max(worstYaw,yaw);
    if(tr.dir!==travel){
      assert(!reversed&&Math.abs(tr.s-end)<1e-8,route.id+' incorrect reversal');
      assert.equal(p.bodySign,-prev.bodySign);
      assert(Math.cos(p.sweepFrom.ang-p.ang)>.998,route.id+' swept a false half-turn');
      reversed=true;
    }
    if(reversed&&(end-tr.s)*dir>=.4)break;
    prev=p;
  }
  assert(reversed&&tr.travelDistance>=.82-1e-8,route.id+' failed to leave terminal');
  const endpoint=path.stops.some(st=>Math.abs(st.s-end)<1e-6);
  assert.equal(tr.platformVisit,Number(endpoint),route.id+' skipped or repeated a platform');
  stops+=tr.platformVisit;
  turns++;
}
assert(turns>=60&&stops>0&&short>=5);
console.log('Tram cab continuity',{turns,short,stops,worstYaw});
`)(assert);
