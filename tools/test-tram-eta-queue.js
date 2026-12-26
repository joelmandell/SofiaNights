'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),h=require('./traffic-fixture-harness');
const orig=fs.readFileSync('./game/js/tramroutes.js','utf8');
const custom=`
const TRAM_ROUTES=[{id:'P',num:'P',name:'queue',color:'#fff',
  stops:[{n:'Target',x:15,y:10}],paths:[[[0,10],[30,10]]]}];
const TRAM_RAILS=[];
const TRAM_STOPS=[{n:'Target',x:15,y:10,nums:['P']}];`;
new Function('assert',h.prefix+h.code.replace(orig,custom)+`
const fleet=Trams.__fleet();
const target=fleet[0].path.stops[0].s;
for(const dir of [-1,1]){
 const follower={...fleet[0],s:target-dir*4,dir,speed:1,dwell:0};
 const leader={...follower,id:'lead',s:target-dir*2,speed:.2};
 fleet.splice(0,fleet.length,follower,leader);
 const arrivals=()=>Trams.nextAt(15,10,.1).eta;
 const times=()=>arrivals().map(a=>a.seconds);
 assert.deepEqual(times(),[10,19]);
 fleet.push({...leader,id:"middle",s:target-dir*3,speed:1});
 assert.deepEqual(times(),[10,19,28]);
 fleet.pop();
 leader.clearanceBlocked=true;
 assert.deepEqual(times(),[null,null]);
 assert.equal(arrivals()[0].waitReason,'rail-queue');
 Object.assign(leader,{clearanceReason:'rail-junction',railSection:'uasg'});
 assert(arrivals().every(a=>a.railSection==='uasg'&&a.seconds===null));
 const head={...leader,id:'head',s:target+dir};
 Object.assign(leader,{clearanceReason:'rail-queue',railSection:null,queueLeader:head.id});
 fleet.push(head);
 assert(arrivals().every(a=>a.railSection==='uasg'));
 Object.assign(head,{clearanceReason:'rail-queue',railSection:null,queueLeader:leader.id});
 assert(arrivals().every(a=>!a.railSection));
 fleet.pop();
 assert(arrivals().every(a=>!a.railSection));
 leader.dir=-dir;
 assert.deepEqual(times(),[4]);
 leader.dir=dir;
 leader.s=target+dir;
 assert.deepEqual(times(),[4]);
 leader.s=target;
 leader.clearanceBlocked=false;
 leader.dwell=7;
 leader.at=leader.path.stops[0];
 assert.deepEqual(times(),[0,7]);
 leader.dwell=2;
 assert.deepEqual(times(),[0,4]);
}
`)(assert);
