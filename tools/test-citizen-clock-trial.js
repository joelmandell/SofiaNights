#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
const check=`
const assert=(x,s)=>{if(!x)throw Error(s)};const g=new Game();g.t=(1+.27-.665)*Citizens.DAY_SECONDS;
const initialTime=g.t,initial=Array.from({length:Citizens.LIMIT},(_,i)=>Citizens.plan(g,i));
for(let i=0;i<600;i++){g.tick(i%2?.016:.033);for(let j=0;j<Citizens.LIMIT;j++){const p=Citizens.plan(g,j);assert(p.key===initial[j].key&&p.targetKey===initial[j].targetKey,'visual tick changed routine');}}
assert(g.t===initialTime&&g.vt>0,'Game.tick advanced the calendar');
g.save();const control=new Game();assert(control.load(),'control save did not load');
const before={t:g.t,turn:g.turn,res:JSON.stringify(g.res),pop:g.pop,buildings:JSON.stringify(g.buildings.map(b=>[b.type,b.x,b.y,b.state,b.taxAcc]))};
for(let i=0;i<500;i++)Citizens.plan(g,i%Citizens.LIMIT);
assert(g.t===before.t&&g.turn===before.turn&&JSON.stringify(g.res)===before.res&&g.pop===before.pop&&JSON.stringify(g.buildings.map(b=>[b.type,b.x,b.y,b.state,b.taxAcc]))===before.buildings,'schedule reconstruction mutated game state');
const oldRandom=Math.random;Math.random=()=>.5;try{g.endTurn();control.endTurn();}finally{Math.random=oldRandom;}
assert(g.t===initialTime+TURN_SEC&&g.turn===before.turn+1,'real turn did not advance calendar exactly once');
const economy=q=>JSON.stringify({t:q.t,turn:q.turn,res:q.res,pop:q.pop,buildings:q.buildings.map(b=>[b.type,b.x,b.y,b.state,b.taxAcc])});
assert(economy(g)===economy(control),'scheduling changed end-turn economy relative to loaded control');
for(let i=0;i<Citizens.LIMIT;i++){const a=Citizens.plan(g,i),b=Citizens.plan(control,i);assert(a.key===b.key&&a.targetKey===b.targetKey,'turn-time schedule differs from loaded control');}
return {visualTicks:600,calendarUnchangedUntilTurn:true,turnAdvance:TURN_SEC,economyMatchesControl:true};
`;
console.log('Citizen clock and economy trial:',new Function(prefix+code+'\n'+check)());
