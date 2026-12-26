'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prefix,code}=require('./traffic-fixture-harness');
const weather=fs.readFileSync(__dirname+'/../game/js/weather.js','utf8');
const fixture=`
const city=new Game();
city.turn=2;city.t=1800;city.weatherSeed=123;city.weather='snow';
const observed={kind:'fog',temp:-24,feels:-24,wind:0,at:Date.now(),isDay:false};
city.setLiveWeather(observed);
city.advanceEnvironment(.1);
assert.equal(city.endTurn().weather,null);
assert.equal(city.weather,'fog');
const expected=offlineWeatherAt(city.weatherSeed,3,city.season());
city.followSofiaWeather=false;
assert.equal(city.weather,expected);
assert.notEqual(expected,'snow');
const before=randomSeed;
for(let i=0;i<800;i++)city.advanceEnvironment(.1);
assert(city.environment.temperatureC>10,'stale temperature still drives summer');
assert.equal(randomSeed,before);
city.save();
const copy=new Game();
assert(copy.load());
for(const key of ['driftX','driftZ','temperatureC','windMps','windFromDeg'])
  assert.equal(copy.environment[key],city.environment[key],key+' changed on reload');
for(const g of [copy,city])g.advanceEnvironment(.05);
assert.deepEqual(copy.environment,city.environment);
const melt=fps=>{
  const game=new Game();game.t=1800;game.environment.snow=1;
  for(let i=0;i<fps*3;i++)game.advanceEnvironment(1/fps);
  return game.environment;
};
const slow=melt(30),fast=melt(120);
assert(slow.snow<.5&&slow.meltwater>0&&slow.wet>0);
assert(Math.abs(slow.meltwater-fast.meltwater)<1e-10);
assert(Math.abs(slow.driftX-fast.driftX)<1e-10);
assert(simulatedTemperature(4250,'clear')<simulatedTemperature(1800,'clear'));
assert.equal(simulatedTemperature(0,'snow'),-2);
const requests=[];
window.AndroidWeather={get(url,id){requests.push(id);}};
const adapter=SofiaWeather;
city.followSofiaWeather=true;
adapter.init(city);
adapter.data={...observed,code:45,at:observed.at-60000};
assert.equal(adapter.apply(),false);
assert.equal(city.liveWeather.at,observed.at);
city.liveWeather=null;adapter.data=null;
for(let i=1;i<=7;i++){
  adapter.refresh(true);
  adapter.deliver(requests.at(-1),' '.repeat(WEATHER_PAYLOAD_LIMIT+1));
  assert.equal(adapter.error,'bad payload');
  assert.equal(adapter.busy,false);
  assert.equal(adapter.failures,Math.min(i,6));
}
adapter.lastTry=Date.now()-55*60*1000;
assert.equal(adapter.due(),false);
adapter.lastTry=Date.now()-61*60*1000;
assert.equal(adapter.due(),true);
adapter.lastTry=Date.now()+10000;
assert.equal(adapter.due(),true);
const url=new URL(adapter.URL);
assert.equal(url.searchParams.get('wind_speed_unit'),'kmh');
assert.equal(url.searchParams.get('temperature_unit'),'celsius');
return {weatherText,limit:WEATHER_PAYLOAD_LIMIT};
`;
const {weatherText,limit}=new Function('assert',prefix+code+weather+fixture)(assert);
(async()=>{
  let cancelled=false,released=false;
  const oversized={ok:true,body:{getReader:()=>({
    read:async()=>({value:new Uint8Array(limit+1)}),cancel(){cancelled=true;},releaseLock(){released=true;}
  })}};
  await assert.rejects(weatherText(oversized),/too large/);
  assert(cancelled&&released);
  assert.equal(await weatherText({ok:true,text:async()=>'small'}),'small');
  console.log('Offline schedule continuity, thaw, drift, adapter limits and retry passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
