'use strict';
// Exhaustive mapped lane joins. --ordinary omits U-turns and roundabouts.
// node tools/audit-connector-motion.js [--ordinary] [--samples=128]
// Check projection against both endpoint headings and test hypothetical
// 50 ms advances at the posted/turn-limited upper bound of all six classes.
// These probes exclude traffic, signal braking and route choice, so
// a flagged advance is a possible discontinuity, not a replay count.
const {prefix,code}=require('./traffic-fixture-harness');
const args=process.argv.slice(2),samples=Number(args.find(x=>x.startsWith('--samples='))?.split('=')[1]||128);
if(!Number.isInteger(samples)||samples<2)throw new Error('Expected integer --samples >= 2');
const source=code.replace('__roundTest:()=>({edges,','__roundTest:()=>({edges,shortTurn,shortTurnLimit,roadSpeed,');
new Function('samples','ordinary',prefix+source+`
const world=new Game();
Drivers.update(.001,{g:world,nearPeds:()=>[],networkTrams:[]});
const g=Drivers.__roundTest(),kinds=['hatch','sedan','van','semi','taxi','police'];
const project=(dx,dy,p)=>dx*Math.cos(p.ang)+dy*Math.sin(p.ang);
const issues=[];
let joins=0,reversals=0,unsafe=0,peakTravel=0,peakYaw=0,offRoad=0,building=0;
const categories={ordinary:0,roundabout:0,return:0};
const footprintFree=(dim,p)=>{
 const ux=Math.cos(p.ang),uy=Math.sin(p.ang);
 for(const l of [-dim.l,0,dim.l])for(const w of [-dim.w,0,dim.w]){
  const x=Math.floor(p.x+l*ux-w*uy),y=Math.floor(p.y+l*uy+w*ux);
  if(x>=0&&y>=0&&x<GRID&&y<GRID&&world.occ[world.idx(x,y)])return false;
 }
 return true;
};
for(const a of g.edges)for(const b of a.b.out){
 if(ordinary&&(a.twin===b||a.round||b.round))continue;
 for(const kind of kinds){
  if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind))continue;
  for(let lane=0;lane<a.lanes;lane++){
   joins++;
   categories[a.twin===b?'return':a.round||b.round?'roundabout':'ordinary']++;
   const dim=VehicleGeometry.size(kind);
   const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
   const approach={kind,e:a,next:b,lane,off},exit={kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off};
   const at=d=>{
    const c=d<0?approach:exit;
    c.s=d<0?a.len+d:d;
    return c;
   };
   const fit=g.shortTurn(a,b,off,target.off,kind);
   const span=Math.min(Math.max(.48,fit?.entry||0),a.len/2);
   const end=Math.min(Math.max(.48,fit?.exit||0),b.len/2);
   // Always include the actual edge transfer, even on very asymmetric approaches.
   const midpoint=Math.floor(samples/2),atDistance=i=>i<midpoint?(i-midpoint)*span/midpoint:(i-midpoint)*end/(samples-midpoint);
   let pavement=true,clear=true;
   let p=Drivers.place(at(-span)),minProjection=Infinity,minStep=Infinity,travel=0,yaw=0;
   for(let i=0;i<samples;i++){
    const d=atDistance(i);
    pavement&&=Drivers.__roadClear(kind,p.x,p.y,p.ang);
    clear&&=footprintFree(dim,p);
    const c=at(d),limit=Math.min(g.roadSpeed(c.e,.74),g.shortTurnLimit(c,c.e.len-c.s));
    const q=Drivers.place(at(Math.min(end,d+.05*limit)));
    const dx=q.x-p.x,dy=q.y-p.y,delta=q.ang-p.ang;
    minStep=Math.min(minStep,project(dx,dy,p),project(dx,dy,q));
    travel=Math.max(travel,Math.hypot(dx,dy));
    yaw=Math.max(yaw,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))));
    const next=Drivers.place(at(atDistance(i+1))),sx=next.x-p.x,sy=next.y-p.y;
    minProjection=Math.min(minProjection,project(sx,sy,p),project(sx,sy,next));
    p=next;
   }
   pavement&&=Drivers.__roadClear(kind,p.x,p.y,p.ang);
   clear&&=footprintFree(dim,p);
   if(!pavement)offRoad++;
   if(!clear)building++;
   peakTravel=Math.max(peakTravel,travel);
   peakYaw=Math.max(peakYaw,yaw);
   const backward=!(minProjection>0),excess=!(minStep>0&&travel<.07&&yaw<.28);
   if(backward)reversals++;
   if(excess)unsafe++;
   if(backward||excess||!pavement||!clear)issues.push({clear,pavement,from:a.id,to:b.id,kind,lane,minProjection,minStep,travel,yaw});
  }
 }
}
const report={samples,ordinary,kinds,joins,categories,offRoad,building,probes:joins*samples,reversals,unsafe,peakTravel,peakYaw,issues};
console.log(JSON.stringify(report));
if(!joins||issues.length)process.exitCode=1;
`)(samples,args.includes('--ordinary'));
