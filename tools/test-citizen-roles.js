'use strict';
const {prefix,code}=require('./citizen-fixture-harness');
new Function('assert',prefix+code+`
const building=(type,x)=>({type,x,y:5,w:2,h:2,level:1,state:'idle'});
const home=building('panel',10),school=building('school',15),university=building('university',45);
const cafe=building('cafe',13),factory=building('brick',30),stop=building('tramstop',9);
const time=f=>(1+f-.665)*Citizens.DAY_SECONDS;
const g={t:time(.37),weather:'clear',pop:5,buildings:[home,school,university,cafe,factory,stop]};
assert.equal(Citizens.role(1),'student');
assert.equal(Citizens.plan(g,1).target,school);
assert.equal(Citizens.plan(g,2).target,cafe);
g.buildings.reverse();
g.t=time(.64);
assert.equal(Citizens.plan(g,1).target,school);
school.state='build';
assert.equal(Citizens.plan(g,1).target,university);
g.t=time(.53);
assert.equal(Citizens.plan(g,1).target,cafe);
`)(require('node:assert/strict'));
