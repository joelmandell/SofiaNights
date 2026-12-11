'use strict';

const {prefix,code}=require('./traffic-fixture-harness');

const diagnose=new Function(prefix+code+String.raw`
const g=new Game();
const R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Drivers.update(.001,R);
const buses=Drivers.visibleBuses.filter(b=>b.source!=='live'&&b.source!=='stale').map(b=>{
  const p=Drivers.placeBus(b);
  return {id:b.id,route:b.r.id,kind:b.kind,x:p.x,y:p.y,ang:p.ang,
    routeLength:b.r.len,routeDistance:b.s,routeFraction:b.r.len?b.s/b.r.len:0};
});
const counts={sameDirection:0,opposingDirection:0,crossing:0};
const pairs=[];
const routeById=new Map(Drivers.__busRoutes().map(r=>[r.id,r]));
const project=(x,y,row)=>{
  const r=routeById.get(row.route);let walked=0,best={distance:Infinity,along:0};
  if(!r)return best;
  for(let k=1;k<r.pts.length;k++){
    const p=r.pts[k-1],q=r.pts[k],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy);if(length<1e-8)continue;
    const t=Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/(length*length)));
    const distance=Math.hypot(x-p[0]-dx*t,y-p[1]-dy*t);
    if(distance<best.distance)best={distance,along:walked+length*t};
    walked+=length;
  }
  return best;
};
for(let i=0;i<buses.length;i++)for(let j=i+1;j<buses.length;j++){
  const a=buses[i],b=buses[j];
  if(!Drivers.__vehicleFootprintsOverlap(a.kind,a,b.kind,b))continue;
  const dot=Math.cos(a.ang-b.ang);
  const direction=dot>.9?'sameDirection':dot<-.9?'opposingDirection':'crossing';
  counts[direction]++;
  const aOnB=project(a.x,a.y,b),bOnA=project(b.x,b.y,a);
  pairs.push({a:a.id,b:b.id,routeA:a.route,routeB:b.route,direction,
    distance:Math.hypot(a.x-b.x,a.y-b.y),
    fractionA:a.routeFraction,fractionB:b.routeFraction,
    fractionGap:Math.abs(a.routeFraction-b.routeFraction),
    centerlineDistanceA:aOnB.distance,centerlineDistanceB:bOnA.distance,
    projectedRouteGapA:aOnB.along-a.routeDistance,projectedRouteGapB:bOnA.along-b.routeDistance});
}
return {buses:buses.length,overlapPairs:pairs.length,counts,
  sameFractionPairs:pairs.filter(p=>p.fractionGap<.001).length,
  nearParallelSameCorridorPairs:pairs.filter(p=>p.direction==='sameDirection'&&
    Math.max(p.centerlineDistanceA,p.centerlineDistanceB)<.1&&
    Math.abs(p.centerlineDistanceA-p.centerlineDistanceB)<.005).length,
  routesWithOverlaps:[...new Set(pairs.flatMap(p=>[p.routeA,p.routeB]))].length,
  examples:pairs.slice(0,12),pairs};
`);

process.stdout.write(JSON.stringify(diagnose(),null,2)+'\n');
