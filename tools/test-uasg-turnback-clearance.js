'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),edge=(id,d='forward')=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===d);
const e=edge(676835085,'reverse'),next=edge(908498529,'reverse');
assert.equal(e.b,next.a);
const path=Trams.routes.find(r=>r.id==='TM58').paths.find(p=>p.uasg?.short);
for(const kind of ['taxi','hatch','sedan','police','van','semi']){
 const body=VehicleGeometry.size(kind).l,line=g.entryStopLine(e,next,body);
 const p=Drivers.place({kind,e,next,s:e.len-line,lane:0,off:g.laneOffset(e,0,kind).off});
 assert(VehicleGeometry.roadClear(kind,p.x,p.y,p.ang));
 for(const dir of [-1,1])for(let i=0;i<=200;i++){
  const t=Trams.__pointAt(path,path.len-i*.01,dir);
  assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.005),
   kind+' nose overlaps UASG turnback at '+i+' direction '+dir);
 }
}
`)(assert);

// TM40 southbound sweeps the northbound approach. Check both the
// upstream waiting position and admission after the crossing clears.
new Function('assert',prefix+code.replace('__busRoutes:', '__curve:railCurveRoom,__busRoutes:')+`
Drivers.update(.001,null);
const g=Drivers.__roundTest(),find=id=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction==='forward');
const e=find(96399109),next=find(673693843);
const tram={source:'sim',id:'fixture',x:56.40762,y:80.67045,dx:-.702,dy:.712,speed:.378};
const track=[];
for(const path of Trams.routes.find(r=>r.id==='TM40').paths){
 for(let s=0;s<path.len;s+=.02)for(const dir of [-1,1]){
  const t=Trams.__pointAt(path,s,dir);
  if(t.dy*dir>0&&Math.hypot(t.x-e.b.x,t.y-e.b.y)<2)track.push({...t,ang:Math.atan2(t.dy,t.dx)});
 }
}
assert(track.length);
for(const kind of ['semi','van','sedan','police','hatch','taxi']){
 const c={kind,e,next,s:e.len-VehicleGeometry.size(kind).l-.12,lane:0,off:g.laneOffset(e,0,kind).off,v:.57};
 const p=Drivers.place(c);
 for(const t of track)assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,p,'tram',t,.005));
 const room=t=>Drivers.__curve(c,{networkTrams:[t]},.02);
 assert(room(tram)<1e-6,'entered occupied taper');
 assert.equal(room({...tram,y:87,dy:-1,dx:0}),.02,'following tram obstructed exit');
 assert.equal(room({...tram,y:92}),.02,'did not release');
}
`)(assert);
