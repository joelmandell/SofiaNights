'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const day=(n,h)=>(n+h/24-.665)*Citizens.DAY_SECONDS;
const building=(type,x,y,w=1,h=1)=>({type,x,y,w,h,level:1,state:'idle'});
const home=building('oldhouse',10,10),mill=building('brick',15,10,2,2);
const school=building('school',13,10,2,2),cafe=building('cafe',29,10);
const g={t:day(1,9),pop:4,buildings:[home,mill,cafe,school]};
const links=i=>Citizens.relationships(g,i);
assert.equal(links(0).householdId,links(1).householdId);
assert.notEqual(links(1).householdId,links(2).householdId);
assert.equal(links(0).primary,mill);
assert.equal(links(1).primary,school);
assert.equal(links(2).primary,cafe);
assert.equal(links(4),null);
const regular=Citizens.saveTies(g);
const closer=building('sawmill',11,10);
g.buildings.push(closer,building('townhouse',32,10));
g.buildings.reverse();
for(const t of [day(1,13),day(3,9),day(5,15),day(7,22.9)]){
  g.t=t;
  assert.equal(links(0).primary,mill);
  assert.equal(links(0).home,home);
  assert.deepEqual(Citizens.saveTies(g),regular);
}
mill.x=60;
assert.equal(links(0).primary,mill);
assert.equal(Citizens.saveTies(g).r[0][2],Citizens.key(mill));
mill.level=2;mill.state='build';
assert.notEqual(links(0).primary,mill);
assert.equal(Citizens.saveTies(g).r[0][2],Citizens.key(mill));
mill.state='idle';
assert.equal(links(0).primary,mill);
g.buildings=g.buildings.filter(b=>b!==mill&&b!==school);
assert.equal(links(0).primary,closer);
assert.equal(links(1).primary,null);
g.buildings=[home,closer];g.pop=16;
const roster=Array.from({length:16},(_,i)=>links(i));
assert.equal(roster.filter(a=>a.home).length,10);
assert.equal(roster.filter(a=>a.primary).length,1);
assert(roster.filter(a=>!a.home).every(a=>a.householdId===null));
const game=new Game();
const row=(q,i)=>{
  const t=Citizens.relationships(q,i);
  return [t.householdId,t.home&&Citizens.key(t.home),t.primary&&Citizens.key(t.primary)];
};
const snapshot=q=>Array.from({length:Citizens.LIMIT},(_,i)=>row(q,i));
const original=snapshot(game);
game.save();
const data=JSON.parse(localStorage.getItem(SAVE_KEY));
assert.equal(data.citizenTies.v,1);
const reloaded=new Game();
assert(reloaded.load());
assert.deepEqual(snapshot(reloaded),original);
assert.notEqual(Citizens.relationships(reloaded,0).home,Citizens.relationships(game,0).home);
delete data.citizenTies;
localStorage.setItem(SAVE_KEY,JSON.stringify(data));
assert(reloaded.load());
assert.deepEqual(snapshot(reloaded),original);
for(const raw of [null,{v:2,r:[]},{v:1,r:[[0,null,null],[0,null,null]]},{v:1,r:[[-1,null,null]]},
                  {v:1,r:[[0,'x'.repeat(121),null]]},{v:1,r:[],future:true}]){
  localStorage.setItem(SAVE_KEY,JSON.stringify({...data,citizenTies:raw}));
  assert(reloaded.load());
  assert.deepEqual(snapshot(reloaded),original);
  reloaded.save();
  assert.deepEqual(JSON.parse(localStorage.getItem(SAVE_KEY)).citizenTies,raw);
}
`)(require('node:assert/strict'));
