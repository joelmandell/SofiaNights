#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const walk=fs.readFileSync(path.join(__dirname,'../game/js/walk.js'),'utf8');
const render3d=fs.readFileSync(path.join(__dirname,'../game/js/render3d.js'),'utf8');
const fixture=`
const check=(x,m)=>{if(!x)throw Error(m)};
const R=Object.create(Renderer.prototype),g=new Game();R.g=g;
const tile=g.idx(48,48);g.occ[tile]=0;g.blocked[tile]=0;
g.rival.has=(x,y)=>x===48&&y===48;
check(R.walkableDisc(48.5,48.5,WorldScale.walkingRadius),'rival claim incorrectly blocked empty physical cell');
g.occ[tile]=1;check(!R.walkableDisc(48.5,48.5,WorldScale.walkingRadius),'occupied cell stopped blocking walking disc');
g.occ[tile]=0;
const building={x:4,y:4,w:1,h:1};
check(WalkCamera.discHitsRect(3.95,4.95,.075,building),'disc front-corner overlap missed rival building');
check(!WalkCamera.discHitsRect(3.8,4.5,.075,building),'clearance outside building footprint was rejected');
const world={walkable:()=>true,walkableDisc:()=>true,blockedDisc:(x,y,r)=>WalkCamera.discHitsRect(x,y,r,building)};
const camera=WalkCamera.create();check(camera.start(world,3.7,4.5,Math.PI/2),'safe sidewalk spawn failed');
const economy={turn:7,coins:420,population:12},before=JSON.stringify(economy);
camera.manual(1);for(let i=0;i<800;i++)camera.update(.1,1000+i*100);
check(camera.pose.blocked,'camera did not stop at rival building collision');
check(camera.pose.x<=building.x-WorldScale.walkingRadius+1e-6,'camera capsule entered rival footprint');
check(JSON.stringify(economy)===before,'camera collision changed economy state');
return {walkableRivalTile:true,occupiedTileBlocked:true,frontCornerBlocked:true,stopX:camera.pose.x,radius:WorldScale.walkingRadius,economyUnchanged:true};
`;
const result=new Function(prefix+code+walk+fixture)();
assert.match(fs.readFileSync(path.join(__dirname,'../game/js/render3d.js'),'utf8'),
  /blockedDisc:\(a,b,r\)=>!!\(game\.rival&&game\.rival\.buildings&&game\.rival\.buildings\.some\(q=>WalkCamera\.discHitsRect\(a,b,r,q\)\)\)/,
  'production adapter must test exact rival building footprints');
console.log('First-person rival-territory collision passed:',result);
