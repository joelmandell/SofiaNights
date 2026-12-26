#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let clock=2e9,next=0;const timers=new Map(),requests=[],applied=[];
class FakeDate extends Date {static now(){return clock;}}
const ctx=vm.createContext({Date:FakeDate,window:{AndroidWeather:{get(url,id){requests.push(id);}}},document:{hidden:false},localStorage:{getItem(){return null;},setItem(){}},setTimeout(fn,delay){const id=++next;timers.set(id,{fn,at:clock+delay});return id;},clearTimeout(id){timers.delete(id);}});
vm.runInContext(fs.readFileSync('game/js/weather.js','utf8'),ctx);const w=ctx.window.SofiaWeather;
w.init({setLiveWeather(x){applied.push(x);}});
const payload=JSON.stringify({current:{time:Math.floor(clock/1000),temperature_2m:5,apparent_temperature:4,wind_speed_10m:5,weather_code:3,is_day:1}});
w.refresh(true);assert.equal(requests.length,1);const first=requests[0];assert.equal(timers.size,1,'request must have timeout');
clock+=w.TIMEOUT;for(const [id,t] of [...timers])if(t.at<=clock){timers.delete(id);t.fn();}
assert.equal(w.busy,false);assert.equal(w.error,'timeout');w.refresh(true);const second=requests[1];assert.notEqual(first,second);
w.deliver(first,payload);assert.equal(w.pending,second,'late reply affected newer request');assert.equal(applied.length,0);
w.deliver(second,payload);assert.equal(applied.length,1);assert.equal(timers.size,0);w.deliver(second,payload);assert.equal(applied.length,1,'duplicate response applied');
ctx.document.hidden=true;w.refresh(true);assert.equal(requests.length,2,'hidden tab requested weather');
const fetchCtx=vm.createContext({Date:FakeDate,window:{},document:{hidden:false},localStorage:ctx.localStorage,setTimeout:ctx.setTimeout,clearTimeout:ctx.clearTimeout,fetch(){return new Promise(()=>{});}});
vm.runInContext(fs.readFileSync('game/js/weather.js','utf8'),fetchCtx);const browser=fetchCtx.window.SofiaWeather;browser.init({setLiveWeather(){throw Error('timed out request applied');}});browser.refresh(true);assert.equal(browser.via,'fetch');clock+=browser.TIMEOUT;for(const [id,t] of [...timers])if(t.at<=clock){timers.delete(id);t.fn();}assert.equal(browser.busy,false);assert.equal(browser.error,'timeout');
console.log('Weather timeout, late and duplicate responses, and hidden polling pass');
// Exercise the real visibility entry point with a cached result and a native
// request that completes after backgrounding.
ctx.document.hidden=false;w.refresh(true);const interrupted=requests.at(-1),cached=JSON.stringify(w.data),count=applied.length;
ctx.document.hidden=true;w.visibilityChanged();assert.equal(w.busy,false);assert.equal(JSON.stringify(w.data),cached);
w.deliver(interrupted,payload);assert.equal(applied.length,count,'backgrounded native response applied');
ctx.document.hidden=false;w.visibilityChanged();const resumed=requests.at(-1);assert.notEqual(interrupted,resumed);assert.equal(w.pending,resumed);
w.deliver(resumed,payload);assert.equal(applied.length,count+1);
// Supported fetch aborts on both background and timeout, and backgrounded
// replies cannot settle the replacement request even if a transport ignores abort.
const signals=[];class FakeAbortController{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}}
const browserCtx=vm.createContext({Date:FakeDate,AbortController:FakeAbortController,window:{},document:{hidden:false},localStorage:ctx.localStorage,setTimeout:ctx.setTimeout,clearTimeout:ctx.clearTimeout,fetch(url,opts){signals.push(opts.signal);return new Promise(()=>{});}});
vm.runInContext(fs.readFileSync('game/js/weather.js','utf8'),browserCtx);const b=browserCtx.window.SofiaWeather;b.init({setLiveWeather(){}});b.refresh(true);const old=b.pending;browserCtx.document.hidden=true;b.visibilityChanged();assert.equal(signals[0].aborted,true);assert.equal(b.pending,null);
browserCtx.document.hidden=false;b.visibilityChanged();assert.equal(signals.length,2);const active=b.pending;b.deliver(old,payload);assert.equal(b.pending,active);clock+=b.TIMEOUT;for(const [id,t] of [...timers])if(t.at<=clock){timers.delete(id);t.fn();}assert.equal(signals[1].aborted,true);assert.equal(b.error,'timeout');
console.log('Background cancellation, abort and visible retry pass');
b.game.save=()=>{};
b.refresh(true);
const interruptedByPreference=b.pending,requestsBefore=signals.length;
assert(interruptedByPreference);
b.setFollowing(false);
assert.equal(b.pending,null);
assert(signals.at(-1).aborted);
b.deliver(interruptedByPreference,payload);
b.refresh(true);b.visibilityChanged();
assert.equal(signals.length,requestsBefore);
assert.equal(b.due(),false);
