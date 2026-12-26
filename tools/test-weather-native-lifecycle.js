'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const calls=[],cancelled=[],applied=[];
const context=vm.createContext({
  window:{AndroidWeather:{get(url,id){calls.push(id);},cancel(id){cancelled.push(id);}}},
  localStorage:{getItem(){return null;},setItem(){}},
  document:{hidden:false},setTimeout,clearTimeout
});
vm.runInContext(fs.readFileSync(__dirname+'/../game/js/weather.js','utf8'),context);
const weather=context.window.SofiaWeather;
weather.init({setLiveWeather(rec){applied.push(rec);},save(){}});
weather.refresh(true);
weather.pauseNative();
assert.deepEqual(cancelled,calls);
assert(!weather.busy&&!weather.pending);
weather.visibilityChanged();
weather.refresh(true);
assert.equal(calls.length,1);
context.document.hidden=true;
weather.resumeNative();
assert.equal(calls.length,1);
context.document.hidden=false;
weather.visibilityChanged();
assert.equal(calls.length,2);
const payload=JSON.stringify({current:{time:Math.floor(Date.now()/1000),temperature_2m:4,
  wind_speed_10m:7,is_day:1,weather_code:3}});
weather.deliver(calls[0],payload);
assert.equal(weather.pending,calls[1]);
assert.equal(applied.length,0);
weather.cancelRequest(calls[1],'timeout');
assert.deepEqual(cancelled,calls);
weather.refresh(true);
weather.setFollowing(false);
assert.deepEqual(cancelled,calls);
assert.equal(calls.length,3);
context.window.AndroidWeather.get=()=>{throw Error('missing bridge');};
let options;
context.fetch=(_url,opts)=>{
  options=opts;
  return Promise.resolve({ok:true,text:async()=>payload});
};
weather.game.followSofiaWeather=true;
weather.refresh(true);
setImmediate(()=>{
  assert.equal(weather.via,'fetch');
  assert.equal(options.redirect,'error');
  assert.equal(options.credentials,'omit');
  assert.equal(applied.length,1);
  assert.equal(weather.busy,false);
  console.log('Native weather pause, late callbacks, timeout, opt-out and browser fallback passed.');
});
