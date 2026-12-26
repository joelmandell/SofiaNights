'use strict';const h=require('./traffic-fixture-harness');const f=`
const assert=(x,m)=>{if(!x)throw Error(m)};const g=new Game(),R={g,peds:[],networkTrams:[],nearPeds:()=>[]};Drivers.update(.001,R);
const b=Drivers.visibleBuses.find(x=>x.r&&x.source!=='live');assert(b,'missing real bus');const p=Drivers.placeBus(b),v=VehicleGeometry.size(b.kind),u=[Math.cos(p.ang),Math.sin(p.ang)],r=.012;
const x=p.x+u[0]*v.l*.94-u[1]*v.w*.7,y=p.y+u[1]*v.l*.94+u[0]*v.w*.7;
Drivers.buses.splice(0,Drivers.buses.length,b);Drivers.fleet.splice(0);Drivers.__indexVehicles();
const render=Object.create(Renderer.prototype);Object.assign(render,{cars:[],networkTrams:[],legacyTram:false});
assert(VehicleGeometry.intersectsDisc(b.kind,x,y,r,p.x,p.y,p.ang),'fixture does not touch actual body');
assert(render.vehicleAt(x,y,r),'renderer collision query omitted bus corner');assert(Drivers.nearbyVehicles(x,y,r).some(q=>q.actor.id===b.id),'full index omitted real bus front corner');
const m={id:'moving-index-fixture'},mp={x:20.3,y:20.3,ang:.7},z=VehicleGeometry.size('semi'),mx=mp.x+Math.cos(mp.ang)*z.l*.94-Math.sin(mp.ang)*z.w*.7,my=mp.y+Math.sin(mp.ang)*z.l*.94+Math.cos(mp.ang)*z.w*.7;
assert(VehicleGeometry.intersectsDisc('semi',mx,my,r,mp.x,mp.y,mp.ang),'moving fixture misses real body');Drivers.__moveIndexedVehicle(m,'semi',mp);assert(Drivers.nearbyVehicles(mx,my,r).some(q=>q.actor===m),'incremental index omitted moving front corner');
let cases=0;for(const kind of ['sedan','hatch','taxi','police','van','semi','bus','trolleybus'])for(const angle of [0,.37,Math.PI/2,2.4])for(const offset of [.01,.99]){
  const actor={id:'body-'+cases},pose={x:30+offset,y:30+offset,ang:angle},d=VehicleGeometry.size(kind),ux=Math.cos(angle),uy=Math.sin(angle),xx=pose.x+ux*d.l*.96-uy*d.w*.8,yy=pose.y+uy*d.l*.96+ux*d.w*.8;
  Drivers.__moveIndexedVehicle(actor,kind,pose);assert(VehicleGeometry.intersectsDisc(kind,xx,yy,.001,pose.x,pose.y,angle),'corner test invalid');assert(Drivers.nearbyVehicles(xx,yy,.001).some(q=>q.actor===actor),'miss '+kind+' '+angle+' '+offset);cases++;
}
return {bus:b.id,busDistance:Math.hypot(x-p.x,y-p.y),busHalfExtent:v,semiDistance:Math.hypot(mx-mp.x,my-mp.y),cases};`;
console.log(JSON.stringify(new Function(h.prefix+h.code+f)(),null,2));
