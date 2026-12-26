'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const noon=day=>(day+.5-.665)*Citizens.DAY_SECONDS;
const museum={type:'museum',state:'idle',x:10,y:12,w:2,h:2};
const bakery={type:'bakery',state:'idle',x:20,y:10,w:1,h:1};
const g={t:noon(1),buildings:[bakery,museum],weather:'clear'};
const visitor=Citizens.visitorTrip(19,3,7);
const step=()=>Citizens.nextVisit(g,visitor,[museum],[bakery]);
assert.deepEqual([step().leg,step().leg].sort(),['food','photo']);
assert.deepEqual(step(),{leg:'return',point:{x:3,y:7}});
assert.equal(step(),null);
g.weather='storm';g.t=noon(2);
assert.equal(step().building,bakery);
assert.equal(step().leg,'return');
g.buildings=[];g.t=noon(3);
assert.equal(step().leg,'return');
`)(require('node:assert/strict'));
