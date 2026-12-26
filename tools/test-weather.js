#!/usr/bin/env node
'use strict';
// Offline validation for cached and received Open-Meteo current conditions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const stored = Object.create(null);
const applied = [];
const context = vm.createContext({
  Date, setTimeout, clearTimeout,
  localStorage: {
    getItem(key) { return stored[key] || null; },
    setItem(key, value) { stored[key] = value; }
  },
  window: {},
  document: { hidden: false }
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../game/js/weather.js'), 'utf8'), context);
const weather = context.window.SofiaWeather;
const game = { setLiveWeather(record) { applied.push(JSON.parse(JSON.stringify(record))); } };
weather.init(game);

const valid = { current: {
  time: Math.floor(Date.now()/1000),
  temperature_2m: -2.4, apparent_temperature: -6.1, is_day: 0,
  weather_code: 71, wind_speed_10m: 8.4
} };
assert.equal(weather.ingest(valid), true, 'valid current weather was rejected');
assert.deepEqual(JSON.parse(JSON.stringify(weather.data)), {
  temp: -2, feels: -6, code: 71, kind: 'snow', isDay: false,
  wind: 8, at: weather.data.at, receivedAt:weather.data.receivedAt
});
assert.equal(weather.fresh(), true, 'new weather record is not fresh');

const goodRecord = JSON.stringify(weather.data);
const appliedCount = applied.length;
const malformed = [
  { temperature_2m: NaN, apparent_temperature: 0, is_day: 1, weather_code: 0, wind_speed_10m: 0 },
  { temperature_2m: Infinity, apparent_temperature: 0, is_day: 1, weather_code: 0, wind_speed_10m: 0 },
  { temperature_2m: 71, apparent_temperature: 0, is_day: 1, weather_code: 0, wind_speed_10m: 0 },
  { temperature_2m: 0, apparent_temperature: Infinity, is_day: 1, weather_code: 0, wind_speed_10m: 0 },
  { temperature_2m: 0, apparent_temperature: 0, is_day: 1, weather_code: 100, wind_speed_10m: 0 },
  { temperature_2m: 0, apparent_temperature: 0, is_day: 2, weather_code: 0, wind_speed_10m: 0 },
  { temperature_2m: 0, apparent_temperature: 0, is_day: 1, weather_code: 0, wind_speed_10m: -1 },
  { temperature_2m: 0, apparent_temperature: 0, is_day: 1, weather_code: 0, wind_speed_10m: Infinity }
];
for (const current of malformed) {
  assert.equal(weather.ingest({ current: { time: Math.floor(Date.now()/1000), ...current } }), false, 'malformed current weather was accepted');
  assert.equal(JSON.stringify(weather.data), goodRecord, 'invalid weather replaced the last good record');
}
assert.equal(applied.length, appliedCount, 'invalid weather was applied to the game');

stored[weather.KEY] = JSON.stringify({ ...weather.data, at: Date.now() + 60_000 });
weather.load();
assert.equal(weather.data, null, 'future-dated cache was accepted');
assert.equal(weather.fresh(), false, 'future-dated cache counted as fresh');

const old = JSON.parse(goodRecord);
old.at = Date.now() - 4 * 60 * 60 * 1000;
stored[weather.KEY] = JSON.stringify(old);
weather.load();
assert.equal(weather.data.kind, 'snow', 'valid stale cache was discarded');
assert.equal(weather.fresh(), false, 'four-hour-old cache counted as fresh');
assert.equal(weather.apply(), true, 'stale cache was not available for its last-update display');

stored[weather.KEY] = JSON.stringify({ ...old, temp: null });
weather.load();
assert.equal(weather.data, null, 'malformed cached record was accepted');

let requests = 0;
context.window.AndroidWeather = { get() { requests++; } };
context.document.hidden = true;
weather.refresh(true);
assert.equal(requests, 0, 'hidden app requested weather');
assert.equal(weather.busy, false, 'hidden refresh left weather busy');
context.document.hidden = false;
weather.refresh(true);
assert.equal(requests, 1, 'visible app did not resume weather requests');
weather.deliver(weather.pending, null, 'test offline');

console.log('Weather contracts passed: finite/ranged values, cache validation, freshness, stale fallback and background polling');
// Provider timestamps are Unix seconds and specify when the conditions apply,
// not when the request completed. Invalid observations must not replace cache.
assert.match(weather.URL,/timeformat=unixtime/);
const now=Date.now(),seconds=Math.floor(now/1000);
const current={time:seconds-900,temperature_2m:10,apparent_temperature:9,is_day:1,weather_code:3,wind_speed_10m:5};
weather.data=null;assert.equal(weather.ingest({current}),true);assert.equal(weather.data.at,(seconds-900)*1000);
const previous=JSON.stringify(weather.data),beforeApplied=applied.length;
for(const change of [{weather_code:4},{weather_code:52},{weather_code:98},{time:undefined},{time:'2026-01-01T00:00'},{time:seconds-4*3600},{time:seconds+3600},{time:seconds-1800}]){
 assert.equal(weather.ingest({current:{...current,...change}}),false,JSON.stringify(change));
 assert.equal(JSON.stringify(weather.data),previous);assert.equal(applied.length,beforeApplied);
}
for(const code of [0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99])assert.ok(weather.kindOf(code),`known WMO code ${code}`);
stored[weather.KEY]=JSON.stringify({...weather.data,code:4,kind:'clear'});weather.load();assert.equal(weather.data,null,'unsupported cached code treated as clear');
console.log('Weather source time, unknown codes and non-regressing cache pass');

// The API reports snow depth separately from the weather code.
assert(new URL(weather.URL).searchParams.get('current').split(',').includes('snow_depth'));
for(const [depth,unit,expected] of [[.05,'m',.05],[0,'m',0],[-1,'m'],[Infinity,'m'],['.2','m'],[4,'cm'],[null,'m']]){
  assert(weather.ingest({current:{...current,time:Math.floor(Date.now()/1000),snow_depth:depth},
    current_units:{snow_depth:unit}}));
  assert.equal(applied.at(-1).snowDepthM,expected);
  weather.load();
  assert.equal(weather.data.snowDepthM,expected);
}

assert(new URL(weather.URL).searchParams.get('current').split(',').includes('wind_direction_10m'));
for(const [bearing,unit,expected] of [[359,'°',359],[360,'°',0],[0,'°',0],[-1,'°'],[361,'°'],[1,'rad'],['1','°']]){
  assert(weather.ingest({current:{...current,time:Math.floor(Date.now()/1000),wind_direction_10m:bearing},
    current_units:{wind_direction_10m:unit}}));
  assert.equal(applied.at(-1).windFromDeg,expected);
  weather.load();
  assert.equal(weather.data.windFromDeg,expected);
}

assert(weather.data.receivedAt>=weather.data.at&&weather.data.receivedAt<=Date.now());
const saved=weather.data;
for(const current_units of [[],null,{temperature_2m:'°F'},{apparent_temperature:'K'},{wind_speed_10m:'mph'},{time:'iso8601'}]){
  assert.equal(weather.ingest({...valid,current_units}),false);
  assert.equal(weather.data,saved);
}
for(const patch of [{windFromDeg:360},{receivedAt:saved.at-1},{receivedAt:Date.now()+60000}]){
  stored[weather.KEY]=JSON.stringify({...saved,...patch});
  weather.load();
  assert.equal(weather.data,null);
}
