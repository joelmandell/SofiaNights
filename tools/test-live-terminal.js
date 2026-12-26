'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const live=require('node:fs').readFileSync(__dirname+'/../game/js/live.js','utf8');
new Function('assert',prefix.replace('let SofiaLive={covered:()=>false,list:()=>[]};','')+code+'\n'+live+`
Drivers.update(.001,null);
Drivers.buses.length=0;
const row={id:'terminal',routeId:'fixture:200',kind:'bus',num:'200',lineKnown:true,
 source:'live',speed:4,observedAt:Date.now()};
SofiaLive.list=kind=>kind==='bus'?[row]:[];
const [path]=SofiaLive.routePaths(row);
const at=s=>{
 const p=SofiaLive.point(path,s,1);
 Object.assign(row,p,{etaBearing:p.bearing});
};
const arrival=()=>Drivers.roadArrivals(68.06,36.59,'bus').eta.find(q=>q.num==='200');
at(path.len-.7);
const end=arrival();
assert(Number.isFinite(end?.seconds)&&end.seconds>=SofiaLive.conservativeEta(.699,row),'missing terminal estimate');
assert.equal(end.terminal,true);
assert.equal(end.nextStop,null,'arrival does not prove a new departure');
row.stopped=true;assert.equal(arrival().seconds,null);
row.stopped=false;row.etaBearing+=180;assert(!Number.isFinite(arrival()?.seconds));
at(.7);assert(!Number.isFinite(arrival()?.seconds),'departure advertised as terminal arrival');
at(path.len-.7);row.source='stale';assert.equal(arrival().seconds,null);
row.source='live';row.observedAt=Date.now()-100000;assert.equal(arrival().seconds,null);
console.log('Line 200 terminal approach passed');
`)(assert);
