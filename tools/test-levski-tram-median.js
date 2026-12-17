'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);Trams.fit(0,GRID);Drivers.__pauseAdmission();
const g=Drivers.__roundTest(),e=g.edges.find(q=>q.sourceWayId==='258888366');
const prev=e.a.incoming.find(q=>q.sourceWayId==='19790306'),next=e.b.out.find(q=>q.sourceWayId==='651603537');
const tram=Trams.__fleet().find(t=>t.id==='tram:sim:TM22:1:0');
Trams.__fleet().splice(0,Infinity,tram);
const c=Drivers.fleet[0],kind='van';
Drivers.buses.length=0;Drivers.fleet.splice(1);
let at,min=Infinity,dir;
for(const sign of [-1,1])for(let d=0;d<tram.path.len;d+=.005){
 const p=Trams.__pointAt(tram.path,d,sign),dist=Math.hypot(p.x-69.4142,p.y-22.95457);
 if(dist<min){min=dist;at=d;dir=sign;}
}
assert(min<.01);
Object.assign(tram,{s:at-dir,dir,dwell:0,speed:.426,parked:false});
Object.assign(c,{kind,e,next,s:.21358136622842283,chosen:true,prev,prevOff:g.laneOffset(prev,0,kind).off,
 v:.697,speed:0,lane:0,off:g.laneOffset(e,0,kind).off,distance:0,stuck:0,junctions:new Set(),routeEdges:[next],parking:null});
Drivers.__indexVehicles();
assert(Drivers.__claimJunction(c,e.a,VehicleGeometry.size(kind).l+.22-c.s));
// Hold the van at the recorded junction pose until the tram reaches it.
// Release through normal signal and reservation checks.
let waited=false;
for(let i=0;i<500;i++){
 Trams.update(.05);
 const t=Trams.list()[0];
 if(t.yieldingTo===c.id)waited=true;
 if(i>=100)Drivers.update(.05,{g:{vt:448+i*.05},nearPeds:()=>[],networkTrams:[t]});
 assert(!VehicleGeometry.vehicleFootprintsOverlap(kind,Drivers.place(c),'tram',{...t,ang:Math.atan2(t.dy,t.dx)},.06),'contact '+i);
 if((tram.s-at)*dir>1.5)break;
}
assert(waited,'tram did not wait');
assert(c.distance>.5,'van blocked');
assert((tram.s-at)*dir>1.5,'tram blocked');
`)(assert);
