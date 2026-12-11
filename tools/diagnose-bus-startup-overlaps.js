'use strict';

const {prefix,code}=require('./traffic-fixture-harness');

const diagnose=new Function(prefix+code+String.raw`
const g=new Game();
const R=Object.create(Renderer.prototype);
Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null,nearPeds:()=>[]});
Drivers.update(.001,R);
const buses=Drivers.visibleBuses.filter(b=>b.source!=='live'&&b.source!=='stale').map(b=>{
  const p=Drivers.placeBus(b);
  return {id:b.id,route:b.r.id,kind:b.kind,x:p.x,y:p.y,ang:p.ang};
});
const counts={sameDirection:0,opposingDirection:0,crossing:0};
const pairs=[];
for(let i=0;i<buses.length;i++)for(let j=i+1;j<buses.length;j++){
  const a=buses[i],b=buses[j];
  if(!Drivers.__vehicleFootprintsOverlap(a.kind,a,b.kind,b))continue;
  const dot=Math.cos(a.ang-b.ang);
  const direction=dot>.9?'sameDirection':dot<-.9?'opposingDirection':'crossing';
  counts[direction]++;
  pairs.push({a:a.id,b:b.id,routeA:a.route,routeB:b.route,direction,distance:Math.hypot(a.x-b.x,a.y-b.y)});
}
return {buses:buses.length,overlapPairs:pairs.length,counts,routesWithOverlaps:[...new Set(pairs.flatMap(p=>[p.routeA,p.routeB]))].length,examples:pairs.slice(0,12)};
`);

const result=diagnose();
process.stdout.write(JSON.stringify(result,null,2)+'\n');
if(result.overlapPairs!==0){
  process.stderr.write(`Initial simulated bus fleet has ${result.overlapPairs} overlapping pair(s).\n`);
  process.exitCode=1;
}
