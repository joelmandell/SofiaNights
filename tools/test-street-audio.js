'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['util','street-audio'].map(n=>fs.readFileSync(__dirname+'/../game/js/'+n+'.js','utf8')).join('\n');
const parameter=()=>({setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;}});
const starts=[];
const node=()=>({connect(){},disconnect(){},start(t){starts.push(t);},stop(){},gain:parameter(),pan:parameter(),frequency:parameter(),playbackRate:parameter()});
const ctx={sampleRate:24000,currentTime:0,state:'running',createGain:node,createBufferSource:node,createStereoPanner:node,createBiquadFilter:node,
 createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})};
const sfx={ctx,enabled:true,master:node()},eye={heading:0,x:0,y:0};
const car={id:'tram',x:13.72,y:0,platform:true},walk={active:true,pose:eye};
const audio=new Function('SFX','SofiaWalk','Drivers','Trams','OuterTransit','SofiaRide','document',code+';return StreetAudio;')(
 sfx,walk,{fleet:[],visibleBuses:[]},{list:()=>[car]},{fleet:[],cars:[]},{sample:a=>({stop:a.platform})},{hidden:false});
const near=audio.path(eye,1,0),far=audio.path(eye,200,0);
assert.equal(near.metres,25);
assert.equal(far.delay,5000/343);
assert(near.gain>far.gain&&near.cutoff>far.cutoff&&near.pan===1);
assert(audio.path({...eye,heading:Math.PI},1,0).pan<-.99);
assert(audio.path(eye,1,0,true).gain<near.gain);
for(const kind of ['car','semi','tram','trolleybus','bus','brake','bell']){
 const samples=audio.waveform(kind,44100);
 assert(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
 assert(samples.some(v=>Math.abs(v)>.04));
}
audio.update();car.platform=false;ctx.currentTime=.1;audio.update();
assert.equal(audio.stats().events,1);
for(let i=2;i<=10;i++){ctx.currentTime=i/10;audio.update();}
assert.equal(starts.length,0);
ctx.currentTime=1.1;audio.update();
assert.equal(audio.stats().shots,1);
assert.equal(starts[0],1.1);
sfx.enabled=false;audio.update();
assert.deepEqual(audio.stats(),{voices:0,events:0,shots:0});
