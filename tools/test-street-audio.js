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

// A receding motor at 25 m/s is heard where it emitted the sound.
const trace=[0,1,2].map(at=>({at,x:13.72+at,y:0,speed:25,velocity:-25}));
assert.equal(audio.emission(trace,eye,.9),null);
const heard=audio.emission(trace,eye,2);
assert(Math.abs(heard.x-(13.72+343/(343+25)))<1e-6);
assert.equal(heard.velocity,-25);
const surfaces=['paving','wet','grass','snow','floor'];
const feet=surfaces.map(kind=>audio.waveform('foot:'+kind,24000));
for(const [i,samples] of feet.entries()){
 assert(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
 assert(samples.some(v=>Math.abs(v)>.04));
 for(const earlier of feet.slice(0,i))assert.notDeepEqual(samples,earlier);
}
const camera=Function('window',fs.readFileSync(__dirname+'/../game/js/util.js','utf8')+'\n'+
 fs.readFileSync(__dirname+'/../game/js/walk.js','utf8')+';return WalkCamera.create()')({});
let obstacle=false;
const ground={walkable:()=>true,vehicleAt:()=>obstacle,footSurface:()=>'snow'};
assert(camera.start(ground,10,10));
assert.equal(camera.footSurface(),'snow');
camera.manual(1);
for(let i=0;i<60;i++)camera.update(1/60);
assert.equal(camera.pose.footfalls,2);
obstacle=true;
for(let i=0;i<60;i++)camera.update(1/60);
assert.equal(camera.pose.footfalls,2);
obstacle=false;
assert(camera.start(ground,10,10));
camera.steps(2);
for(let i=0;i<60;i++)camera.update(1/60);
assert.equal(camera.pose.footfalls,2);

for(const kind of ['wind','rain','bird']){
 const a=audio.waveform(kind,24000);
 assert(a.every(Number.isFinite)&&a.some(x=>Math.abs(x)>.01));
 assert.deepEqual(a,audio.waveform(kind,24000));
}
const weather={environment:{windMps:12,windEast:1,windSouth:0,atmosphere:{rain:1,storm:0,snowfall:0}},
 props:[{kind:'tree',x:0,y:0}],nightFactor:()=>0};
sfx.enabled=true;
const prior=starts.length;
ctx.currentTime=3;audio.update(weather);
assert.equal(starts.length,prior+2);
walk.room={area:'flat'};
ctx.currentTime=3.1;audio.update(weather);
assert.equal(starts.length,prior+2,'indoor transition restarted weather');
audio.stop();walk.room=null;
weather.environment.windMps=weather.environment.atmosphere.rain=0;
ctx.currentTime=4;audio.update(weather);
assert.equal(audio.stats().events,1,'daytime tree call missing');
ctx.currentTime=4.1;audio.update(weather);
assert.equal(audio.stats().shots,1);
audio.stop();
for(const [input,expected] of [[-1,0],[32.6,33],[NaN,33],[101,100]]){
 audio.setVolume(input);
 if(audio.volume!==expected)throw Error('street mix volume '+input);
}

for(const kind of ['request','open','close']){
 const samples=audio.waveform(kind,24000);
 assert(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
 assert(samples.some(v=>Math.abs(v)>.04));
}
const blocks=new Map([[1,{x:1.1,y:.1,r:1.9,b:.9}],[3,{x:3.1,y:.1,r:3.9,b:.9}]]);
assert.equal(audio.obstruction(blocks,{x:0,y:.5},5,.5),2);
assert.equal(audio.obstruction(blocks,{x:0,y:.5},3,.5),1);
assert.equal(audio.obstruction(blocks,{x:1.5,y:.5},3,.5),0);
assert.equal(audio.obstruction(blocks,{x:0,y:0},5,0),0);
walk.ride={id:'fixture',bearing:0,stop:'A'};
ctx.currentTime=5;audio.update();
walk.ride.requested=true;ctx.currentTime=5.1;audio.update();
ctx.currentTime=5.2;audio.update();assert.equal(audio.stats().shots,1);
walk.ride.stop=null;ctx.currentTime=5.3;audio.update();
walk.ride.stop='B';ctx.currentTime=5.4;audio.update();
assert.equal(audio.stats().shots,3);
audio.stop();
