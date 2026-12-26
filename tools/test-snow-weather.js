#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),h=require('./traffic-fixture-harness');
const fixture=`const g=new Game();g.nightFactor=()=>0;const r=Object.create(Renderer.prototype);Object.assign(r,{g,pitch:1,pitchT:1,cam:{x:0,y:0},_ft:0,_fn:0,quality:2,nightQueue:[],peds:[],flashes:[],cars:[],floats:[],birds:[],weatherParts:[],w:430,h:900,flash:0,strikeIn:2,tram:{},buildPedGrid:()=>{},separatePeds:()=>{}});Drivers.update=()=>{};function step(){g.tick(.1);r.update(.1);return g.environment.snow;}const testNow=Date.now();g.weather='clear';g.setLiveWeather({kind:'clear',temp:-5,feels:-5,isDay:true,wind:0,at:testNow});const coldClear=step();g.environment.snow=0;g.setLiveWeather({kind:'snow',temp:-5,feels:-5,isDay:true,wind:0,at:0});g.weather='clear';const staleSnow=step();g.environment.snow=0;g.setLiveWeather({kind:'clear',temp:-5,feels:-5,isDay:true,wind:0,at:testNow});g.setLiveWeather({kind:'clear',temp:Infinity,feels:0,isDay:true,wind:0,at:testNow});const invalidWasRejected=g.liveWeather.kind==='clear'&&g.liveFresh();g.liveWeather=null;g.weather='snow';const simSnow=step();g.environment.snow=0;g.setLiveWeather({kind:'snow',at:testNow,temp:-1,feels:-1,isDay:true,wind:0});const freshSnow=step();g.setLiveWeather({kind:'clear',at:testNow,temp:-3,feels:-3,isDay:true,wind:0});const clearing=step();return {coldClear,staleSnow,simSnow,freshSnow,clearing,invalidWasRejected};`;
const r=new Function(h.prefix+h.code+fixture)();assert.equal(r.coldClear,0,'cold clear weather created snow cover');assert.equal(r.staleSnow,0,'stale snow observation created cover');assert(r.invalidWasRejected,'invalid live temperature replaced a valid current weather record');assert(r.simSnow>0,'simulated snowfall failed to accumulate');assert(r.freshSnow>0,'fresh live snowfall failed to accumulate');assert(r.clearing<r.freshSnow,'clear cold weather failed to reduce cover');console.log('Real Renderer snow inputs:',r);

new Function('assert',h.prefix+h.code+`
  const g=new Game();
  const rec={kind:'fog',at:Date.now(),temp:-1,feels:-3,isDay:true,wind:4};
  function settle(depth,kind='fog'){
    assert(g.setLiveWeather({...rec,snowDepthM:depth,kind}));
    for(let i=0;i<300;i++)g.advanceEnvironment(.1);
    return g.environment.snow;
  }
  assert(settle(.05)>.90 && g.environment.atmosphere.snowfall===0);
  assert(Math.abs(settle(.015,'clear')-.5)<1e-5,'partial depth must stabilize after a deeper snowpack');
  assert(settle(0,'snow')<1e-5 && g.environment.atmosphere.snowfall>.99);
  assert(settle(-2,'snow')>.99,'malformed depth must use weather-code fallback');
  g.weather='clear';
  g.liveWeather.at=0;
  g.liveWeather.snowDepthM=.1;
  const before=g.environment.snow;
  g.advanceEnvironment(.1);
  assert(g.environment.snow<before);
`)(assert);
