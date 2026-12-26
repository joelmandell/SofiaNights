#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../game');
const code=['js/util.js','js/walk.js','js/steps.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
const checks=`
const base={walkable:(x,y)=>x>0&&x<8&&y>0&&y<8,frontage:()=>({gap:.14})};
const make=on=>{const c=WalkCamera.create();assert(c.start(base,4,4,0));c.setReducedMotion(on);return c;};
const normal=make(false),calm=make(true);
assert.equal(normal.pose.reducedMotion,false);assert.equal(calm.pose.reducedMotion,true);
normal.manual(1);calm.manual(1);
let clockMs=1000,normalBob=0;for(let i=0;i<120;i++){clockMs+=1000/60;normal.update(1/60,clockMs);calm.update(1/60,clockMs);normalBob=Math.max(normalBob,Math.abs(normal.pose.height-WalkCamera.EYE));}
assert(normalBob>.001,'normal gait bob was not observable');
assert(Math.abs(calm.pose.height-WalkCamera.EYE)<1e-5,'reduced mode did not settle to eye height');
assert(Math.abs(normal.pose.x-calm.pose.x)<1e-9&&Math.abs(normal.pose.y-calm.pose.y)<1e-9,'reduced mode changed walking trajectory');
const before={x:calm.pose.x,y:calm.pose.y};normal.manual(0);calm.manual(0);
normal.heading(90,'native',3000);calm.heading(90,'native',3000);
normal.steps(1);calm.steps(1);
for(let i=0;i<120;i++){clockMs+=1000/60;normal.update(1/60,clockMs);calm.update(1/60,clockMs);}
assert(Math.abs(normal.pose.x-calm.pose.x)<1e-9&&Math.abs(normal.pose.y-calm.pose.y)<1e-9,'reduced mode altered step/compass movement');
assert(Math.abs(normal.pose.heading-calm.pose.heading)<1e-9,'reduced mode altered compass heading');
assert(Math.abs(calm.pose.x-before.x)+Math.abs(calm.pose.y-before.y)>0,'step movement was disabled');
const toggle=make(false);toggle.manual(1);let toggleBob=0;for(let i=0;i<60;i++){clockMs+=1000/60;toggle.update(1/60,clockMs);toggleBob=Math.max(toggleBob,Math.abs(toggle.pose.height-WalkCamera.EYE));}assert(toggleBob>.001,'toggle fixture did not enter bob');const priorHeight=toggle.pose.height;toggle.setReducedMotion(true);clockMs+=1000/60;toggle.update(1/60,clockMs);assert(Math.abs(toggle.pose.height-priorHeight)<.002,'reduced-motion toggle caused an abrupt camera step');
calm.setReducedMotion(false);calm.manual(1);let resumedBob=0;for(let i=0;i<30;i++){clockMs+=1000/60;calm.update(1/60,clockMs);resumedBob=Math.max(resumedBob,Math.abs(calm.pose.height-WalkCamera.EYE));}
assert(resumedBob>.001,'motion did not resume after opting out');
calm.setReducedMotion(true);calm.stop();assert(calm.start(base,4,4,0),'restart failed');assert.equal(calm.pose.reducedMotion,true,'preference did not survive camera stop/start');
calm.manual(1);for(let i=0;i<120;i++){clockMs+=1000/60;calm.update(1/60,clockMs);}
assert(Math.abs(calm.pose.height-WalkCamera.EYE)<1e-5,'reduced preference was lost after restart');
return {normalBob,reducedHeight:calm.pose.height,manualAndStepMotionPreserved:true,compassPreserved:true,preferenceSurvivesModeRestart:true};
`;
const result=new Function('assert','const window={},document={hidden:false},performance={now:()=>1000};\n'+code+checks)(assert);
const preferenceResult=new Function('assert','const window={},document={hidden:false},performance={now:()=>1000};\n'+code+`
const entries=new Map([['sofianights.save.v1','{"v":2,"coins":123}'],['other.setting','keep']]);
const storage={getItem:k=>entries.has(k)?entries.get(k):null,setItem:(k,v)=>entries.set(k,String(v))};
assert.equal(WalkCamera.loadReducedMotionPreference(storage,true),true,'system default should apply when there is no explicit choice');
assert.equal(WalkCamera.saveReducedMotionPreference(storage,false),true,'explicit preference was not saved');
assert.equal(WalkCamera.loadReducedMotionPreference(storage,true),false,'explicit false must override system preference');
assert.equal(entries.get('sofianights.save.v1'),' {"v":2,"coins":123}'.trim(),'game save was modified');
assert.equal(entries.get('other.setting'),'keep','unrelated setting was modified');
assert.equal(entries.get('sofianights.preference.reducedMotion.v1'),'0','preference is not isolated under its own key');
WalkCamera.saveReducedMotionPreference(storage,true);
assert.equal(WalkCamera.loadReducedMotionPreference(storage,false),true,'explicit true was not restored');
const blocked={getItem(){throw Error('denied')},setItem(){throw Error('quota') }};
assert.equal(WalkCamera.loadReducedMotionPreference(blocked,false),false,'blocked storage should use system default');
assert.equal(WalkCamera.loadReducedMotionPreference(blocked,true),true,'blocked storage should preserve system default');
assert.equal(WalkCamera.saveReducedMotionPreference(blocked,true),false,'storage failure should be reported without throwing');
assert.equal(WalkCamera.loadReducedMotionPreference(null,true),true,'missing storage should use system default');
return {isolatedKey:'sofianights.preference.reducedMotion.v1',saveUntouched:true,blockedStorageFallback:true};
`)(assert);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ui=fs.readFileSync(path.join(root,'js/ui.js'),'utf8');
const i18n=fs.readFileSync(path.join(root,'js/i18n.js'),'utf8');
const css=fs.readFileSync(path.join(root,'css/style.css'),'utf8');
assert.equal((html.match(/id="walk-view-motion"/g)||[]).length,1,'missing or duplicate reduced-motion button');
assert(ui.includes('WalkCamera.saveReducedMotionPreference(window.localStorage,value)'),'explicit choice is not persisted');
assert(ui.includes('WalkCamera.loadReducedMotionPreference(storage,systemDefault)'),'stored preference does not override system default');
assert(ui.includes("matchMedia('(prefers-reduced-motion: reduce)')"),'system reduced-motion preference is not honored');
for(const key of ['walk_motion_label','walk_motion_on','walk_motion_off'])assert(i18n.includes(key+':'),'missing localized motion label '+key);
assert(css.includes('#walk-view-motion[aria-pressed="true"]'),'motion toggle lacks active visual state');
for(const file of ['js/walk.js','js/ui.js','js/i18n.js'])require('node:child_process').execFileSync(process.execPath,['--check',path.join(root,file)]);
console.log('Reduced-motion trial passed:',JSON.stringify({...result,...preferenceResult}));
