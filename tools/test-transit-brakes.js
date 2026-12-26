'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const tr=Trams.__fleet()[0];
const snapshot=()=>Trams.list().find(t=>t.id===tr.id);
tr.dwell=.075;
Trams.update(.05);
assert.equal(snapshot().braking,true);
Trams.update(.05);
assert.equal(snapshot().braking,false);
tr.clearanceBlocked=true;
assert.equal(snapshot().braking,true);
assert.equal(snapshot().stopped,false,'blocked tram must not open doors');
Trams.setLive([{num:tr.route.num,x:45,y:42,stopped:true}]);
assert.equal(Trams.list()[0].braking,true);
`)(assert);
const fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({Math});
vm.runInContext(fs.readFileSync(require.resolve('../game/js/live.js'),'utf8')+'\nglobalThis.live=SofiaLive;',ctx);
for(const kind of ['tram','bus','trolleybus']){
 const from={kind,x:2,y:3,bearing:90,braking:false};
 const track={from,row:{...from,x:3,stopped:true},start:0,duration:1000};
 assert.equal(ctx.live.sample(track,500).braking,true);
 assert.equal(ctx.live.sample(track,1000).braking,true);
 track.hold=true;
 assert.equal(ctx.live.sample(track,1000).braking,false,'held correction changed lamps');
 track.hold=false;track.row.stopped=false;
 assert.equal(ctx.live.sample(track,1000).braking,false);
}
console.log('Transit brake lamps follow stop, hold, blocked and resume states');
const {Renderer}=new Function('SofiaVehicles',prefix+code+'\nreturn {Renderer};')({transitProfile:()=>({})});
const colors=[],ctx2d={save(){},restore(){},translate(){},rotate(){},fillText(){},
 fillRect(){colors.push(this.fillStyle);}};
const renderer=Object.assign(Object.create(Renderer.prototype),{
 ctx:ctx2d,z:.8,cam:{x:50,y:50},worldToScreen:()=>({x:50,y:50})
});
for(const braking of [true,false]){
 renderer.drawNetworkTram({num:'4',dx:1,dy:0,braking});
 const color=braking?'#ff2820':'#963b36';
 assert.deepEqual(colors.slice(-2),[color,color]);
}
