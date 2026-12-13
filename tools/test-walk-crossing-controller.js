#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../game/js');
const code=['util','walk'].map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const checks=`
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const near=(a,b,t=.001)=>Math.abs(a-b)<t;
const simulate=(c,n)=>{for(let i=0;i<n;i++)c.update(1/60);};
const log={reserved:0,occupied:0,released:0};
const world={walkable:(x,y)=>x>0&&x<8&&y>0&&y<8,walkableDisc:()=>true,walkPropDisc:()=>true,
 walkCrossingIntersects:(ax,ay,bx,by)=>Math.max(ax,bx)>=4.45&&Math.min(ax,bx)<5.45-1e-8,
 walkCrossingPlan:(x,y,dx,dy)=>({x,y,dx,dy,target:{x:5.45,y:4},distance:5.45-x,movement:{radius:.2,segments:[[{x,y},{x:5.45,y:4}]]}}),
 createWalkCrossingActor:()=>({}),reserveWalkCrossing:()=>{log.reserved++;return true;},
 updateWalkCrossing:(_a,inside)=>{log[inside?'occupied':'released']++;},releaseWalkCrossing:()=>{log.released++;}};
const c=WalkCamera.create();assert(c.start(world,4.4,4,Math.PI/2),'crossing controller failed to spawn');
c.manual(1);simulate(c,20);assert(log.reserved===1&&log.occupied>0,'street entry moved without publishing and refreshing a reservation');
const y=c.pose.y;c.look(180,0);simulate(c,90);assert(near(c.pose.y,y),'heading change steered the camera off its reserved crossing path');assert(c.pose.blocked,'turning away did not stop movement within the crossing');
c.manual(0);c.look(-180,0);simulate(c,120);c.manual(1);simulate(c,360);assert(log.released===1&&c.pose.x>=5.44,'safe curb exit did not release its crossing claim');
const s=WalkCamera.create();assert(s.start(world,4.4,4,Math.PI/2),'suspend crossing fixture failed to spawn');s.manual(1);simulate(s,20);const x=s.pose.x;s.suspend();simulate(s,30);assert(near(s.pose.x,x)&&log.occupied>0,'suspend moved the camera or dropped its occupied-road reservation');s.stop();assert(log.released===2,'stopping in a crossing did not release its traffic claim');
const reverse=WalkCamera.create();
assert(reverse.start(world,4.4,4,Math.PI/2),'reverse spawn');
reverse.manual(1);simulate(reverse,40);
const before=reverse.pose.x;
assert(before>4.5&&log.released===2,'did not enter occupied crossing');
reverse.manual(-1);simulate(reverse,16);
assert(reverse.pose.x<before&&log.released===2,'backing out released reservation too early');
simulate(reverse,60);
assert(reverse.pose.x<4.4&&log.released===3,'failed to release at original curb');
return {reservationCalls:log.reserved,releases:log.released,heldDuringSuspend:true,headingChangeStayedOnPath:true};
`;
const result=new Function('const performance={now:()=>1000};\n'+code+'\n'+checks)();
console.log('First-person crossing controller lifecycle passed:',result);
