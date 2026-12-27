'use strict';
// Exhaustive mapped lane joins. --ordinary omits U-turns and roundabouts.
// node tools/audit-connector-motion.js [--ordinary] [--samples=128]
// Check projection against both endpoint headings and test hypothetical
// 50 ms advances at the posted/turn-limited upper bound of all six classes.
// These probes exclude traffic, signal braking and route choice, so
// a flagged advance is a possible discontinuity, not a replay count.
const {prefix,code}=require('./traffic-fixture-harness');
const args=process.argv.slice(2),samples=Number(args.find(x=>x.startsWith('--samples='))?.split('=')[1]||128);
if(!Number.isInteger(samples)||samples<1)throw new Error('Expected positive integer --samples');
const source=code.replace('__roundTest:()=>({edges,','__roundTest:()=>({edges,shortTurnLimit,roadSpeed,');
new Function('samples','ordinary',prefix+source+`
Drivers.build();
const g=Drivers.__roundTest(),kinds=['hatch','sedan','van','semi','taxi','police'];
const project=(dx,dy,p)=>dx*Math.cos(p.ang)+dy*Math.sin(p.ang);
const issues=[];
let joins=0,reversals=0,unsafe=0,peakTravel=0,peakYaw=0;
for(const a of g.edges)for(const b of a.b.out){
 if(ordinary&&(a.twin===b||a.round||b.round))continue;
 for(const kind of kinds){
  if(!g.allowed(a,kind)||!g.legalTurn(a,b,kind))continue;
  for(let lane=0;lane<a.lanes;lane++){
   joins++;
   const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
   const approach={kind,e:a,next:b,lane,off},exit={kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off};
   const at=d=>{
    const c=d<0?approach:exit;
    c.s=d<0?a.len+d:d;
    return c;
   };
   const span=Math.min(.48,a.len/2),end=Math.min(.48,b.len/2),inc=(span+end)/samples;
   let p=Drivers.place(at(-span)),minProjection=Infinity,minStep=Infinity,travel=0,yaw=0;
   for(let i=0;i<samples;i++){
    const d=i*inc-span;
    const c=at(d),limit=Math.min(g.roadSpeed(c.e,.74),g.shortTurnLimit(c,c.e.len-c.s));
    const q=Drivers.place(at(Math.min(end,d+.05*limit)));
    const dx=q.x-p.x,dy=q.y-p.y,delta=q.ang-p.ang;
    minStep=Math.min(minStep,project(dx,dy,p),project(dx,dy,q));
    travel=Math.max(travel,Math.hypot(dx,dy));
    yaw=Math.max(yaw,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))));
    const next=Drivers.place(at((i+1)*inc-span)),sx=next.x-p.x,sy=next.y-p.y;
    minProjection=Math.min(minProjection,project(sx,sy,p),project(sx,sy,next));
    p=next;
   }
   peakTravel=Math.max(peakTravel,travel);
   peakYaw=Math.max(peakYaw,yaw);
   const backward=!(minProjection>0),excess=!(minStep>0&&travel<.07&&yaw<.28);
   if(backward)reversals++;
   if(excess)unsafe++;
   if(backward||excess)issues.push({from:a.id,to:b.id,kind,lane,minProjection,minStep,travel,yaw});
  }
 }
}
const report={samples,ordinary,kinds,joins,probes:joins*samples,reversals,unsafe,peakTravel,peakYaw,issues};
console.log(JSON.stringify(report));
if(!joins||issues.length)process.exitCode=1;
`)(samples,args.includes('--ordinary'));
