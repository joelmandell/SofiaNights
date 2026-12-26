#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const h=require('./traffic-fixture-harness'),weather=fs.readFileSync('game/js/weather.js','utf8');
const fixture=`const g=new Game();g.weather='storm';localStorage.setItem(SofiaWeather.KEY,JSON.stringify({kind:'clear',at:0,temp:5,feels:5,code:0,isDay:true,wind:0}));SofiaWeather.init(g);const ok=!!SofiaWeather.data;return {ok,at:g.liveWeather.at,fresh:g.liveFresh(),weather:g.weather};`;
const r=new Function(h.prefix+h.code+weather+fixture)();assert(r.ok,'valid epoch weather rejected');assert.equal(r.at,0,'epoch observation timestamp was replaced');assert.equal(r.fresh,false,'epoch weather became fresh');assert.equal(r.weather,'storm','stale weather forced the sky');console.log('Weather epoch remains stale in real game:',r);

const preference=new Function(h.prefix+h.code+weather+`
 const city=new Game();city.weather='rain';
 SofiaWeather.init(city);
 SofiaWeather.ingest({current:{time:Math.floor(Date.now()/1000),temperature_2m:22,is_day:1,wind_speed_10m:7,weather_code:0}});
 const observed=city.weather;
 SofiaWeather.setFollowing(false);
 const saved=new Game();saved.load();
 const disabled=[city.weather,saved.followSofiaWeather,saved.weather,SofiaWeather.due()];
 SofiaWeather.setFollowing(true);
 return {observed,disabled,restored:city.weather,receipt:city.liveWeather.receivedAt};
`)();
assert.deepEqual(preference.disabled,['rain',false,'rain',false]);
assert.equal(preference.observed,'clear');
assert.equal(preference.restored,'clear');
assert(Number.isSafeInteger(preference.receipt));
