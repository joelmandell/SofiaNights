#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game(),R=Object.create(Renderer.prototype);Object.assign(R,{g,peds:[],cars:[],networkTrams:[],tram:{},_pg:null});
Trams.fit(0,GRID);Drivers.update(.05,R);const graph=Drivers.__roundTest();let fixture=null;
for(const e of graph.edges){if(e.closed||e.round||e.len<2)continue;const x=(e.a.x+e.b.x)/2,y=(e.a.y+e.b.y)/2;if(!R.onCarriageway(x,y)||R.onTrack(x,y)||!R.walkable(x,y)||!R.walkable(x+.02,y)||!R.onCarriageway(x+.02,y)||Drivers.nearbyVehicles(x,y,1.5).length)continue;const p={x,y,tx:x,ty:y,state:'walk',sp:.7,ph:0,fx:1,fy:0},exit=R.crossingEmergencyGoal(p);if(exit){fixture={p,exit};break;}}
assert(fixture,'no safe real road and exit fixture');const {p,exit}=fixture;p.tx=exit.x;p.ty=exit.y;p.path=[exit];const q={x:p.x+.02,y:p.y,tx:p.x+2,ty:p.y,state:'walk',sp:.5,ph:1,fx:1,fy:0};R.peds=[p,q];
const a={x:p.x,y:p.y},movement={radius:.14,points:[a,exit],segments:[[a,exit]]};Drivers.recoverPedestrianCrossing(p,movement);assert(p.crossingJunction&&Drivers.__activePedestrianClaims()>0,'real emergency claim missing');
R.buildPedGrid();const beforeP={x:p.x,y:p.y},beforeQ={x:q.x,y:q.y},beforeD=Math.hypot(p.x-q.x,p.y-q.y);R.separatePeds(.1);const qMove=Math.hypot(q.x-beforeQ.x,q.y-beforeQ.y);
assert(Math.hypot(p.x-beforeP.x,p.y-beforeP.y)<1e-12,'crowd pushed crossing owner');assert(qMove>0&&qMove<=.06000001&&Math.hypot(p.x-q.x,p.y-q.y)>beforeD,'unclaimed neighbor failed bounded avoidance');
let released=false,maxDeviation=0,claimFrames=0;
for(let i=0;i<500;i++){g.vt+=.05;Trams.update(.05);R.networkTrams=Trams.list();R.buildPedGrid();R.moveTo(p,p.tx,p.ty,.05,.01);R.separatePeds(.05);if(p.crossingJunction){claimFrames++;const [u,v]=movement.segments[0],dx=v.x-u.x,dy=v.y-u.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-u.x)*dx+(p.y-u.y)*dy)/l)):0;const d=Math.hypot(p.x-u.x-t*dx,p.y-u.y-t*dy);maxDeviation=Math.max(maxDeviation,d);assert(d<=.040001,'owner left reserved corridor');}Drivers.update(.05,R);if(!p.crossingJunction&&!R.onCarriageway(p.x,p.y)&&!R.onTrack(p.x,p.y)){released=true;break;}}
assert(released&&claimFrames>0,'claimed pedestrian did not reach a safe exit');
return {fleet:Drivers.fleet.length,buses:Drivers.buses.length,claimFrames,released,maxDeviation,unclaimedNudge:qMove};`;
console.log('Real crossing crowd test:',new Function(prefix+code+'\n'+check)());
