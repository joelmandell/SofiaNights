#!/usr/bin/env node
'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
const test=`
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const SofiaActorAssets={registry:{begin(){}}},events=[];
tileCanvas=kind=>kind;
const g={unlocked:(x,y)=>x===0&&y===0};
const R=Object.create(Renderer.prototype);Object.assign(R,{g,z:1,dpr:1,pitch:1,cam:{x:0,y:0},ctx:{globalAlpha:1,drawImage(kind){events.push('mist:'+kind);}},showBounds:false});
R.visibleRange=()=>({x0:0,x1:1,y0:0,y1:0});
for(const method of ['drawSky','drawGround','drawRealRoads','drawCustomStreets','drawParkingBays','drawRailNetwork','drawRealTraffic','drawSnow','drawIslandEdge','drawObjects','drawAerial','drawSelection','drawGeo','drawBubbles','drawFloats','drawWeather','drawTint','drawWet','drawVignette','drawLightning'])R[method]=()=>events.push(method);
R.draw();
const mist=events.indexOf('mist:mist');assert(mist>events.indexOf('drawGround'),'locked mist missing above ground');
assert(events.filter(x=>x==='mist:mist').length===1,'mist must cover the locked tile and leave the unlocked tile clear');
for(const method of ['drawRealRoads','drawCustomStreets','drawParkingBays','drawRailNetwork','drawRealTraffic','drawObjects'])assert(events.indexOf(method)>mist,method+' was obscured by locked-area mist');
return {lockedMist:true,unlockedClear:true,roadsRailsAndTrafficAboveMist:true};`;
console.log('2D network visibility:',new Function(prefix+code+'\n'+test)());
