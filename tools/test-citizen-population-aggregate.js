#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const run=new Function(prefix+code+String.raw`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const sum=counts=>Object.values(counts).reduce((a,b)=>a+b,0);
const keys=['home','work','errand','leisure'];
const time=(day,fraction)=>(day+fraction-.665)*Citizens.DAY_SECONDS;
for(const population of [0,1,4,87,512]){
  for(const t of [time(1,.2),time(1,.5),time(5,.9)]){
    const aggregate=Citizens.populationActivity(population,t),expected={home:0,work:0,errand:0,leisure:0};
    for(let slot=0;slot<population;slot++)expected[Citizens.period(t,slot).activity]++;
    assert(aggregate.population===population&&aggregate.sampleSize===population&&!aggregate.estimated,'small population should be counted exactly');
    assert(JSON.stringify(aggregate.counts)===JSON.stringify(expected),'small population aggregate differs from schedule');
    assert(sum(aggregate.counts)===population,'small aggregate does not sum to population');
  }
}
const game=new Game(),before={t:game.t,pop:game.pop,turn:game.turn,res:JSON.stringify(game.res),buildings:game.buildings.length};
for(const [population,t] of [[10000,time(1,.25)],[10000,time(5,.8)],[1000000,time(6,.4)]]){
  const a=Citizens.populationActivity(population,t),b=Citizens.populationActivity(population,t);
  assert(a.sampleSize===Citizens.ACTIVITY_SAMPLE_LIMIT&&a.estimated,'large population aggregation exceeded or skipped its sample budget');
  assert(sum(a.counts)===population,'estimated integer buckets do not sum exactly to population');
  assert(JSON.stringify(a)===JSON.stringify(b),'large population aggregation is not deterministic');
  assert(a.weekend===(a.day%7>=5),'aggregate weekend flag disagrees with game calendar');
  assert(keys.every(k=>Number.isSafeInteger(a.counts[k])&&a.counts[k]>=0),'aggregate emitted an invalid activity count');
}
assert(JSON.stringify({t:game.t,pop:game.pop,turn:game.turn,res:JSON.stringify(game.res),buildings:game.buildings.length})===JSON.stringify(before),'aggregation mutated gameplay state');
const empty=Citizens.populationActivity(-5,NaN);assert(empty.population===0&&sum(empty.counts)===0&&empty.sampleSize===0,'invalid/empty input was not bounded');
return {smallPopulationExact:true,sampleLimit:Citizens.ACTIVITY_SAMPLE_LIMIT,largePopulationTotal:sum(Citizens.populationActivity(1000000,time(6,.4)).counts),deterministic:true,gameplayUnchanged:true};
`);
console.log('Citizen population schedule aggregation:',run());
