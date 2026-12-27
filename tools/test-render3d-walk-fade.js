'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('game/js/render3d.js','utf8');
function functionSource(name){
  const start=source.indexOf(`function ${name}(`);
  assert(start>=0,`missing ${name}`);
  const open=source.indexOf('{',start);let depth=0;
  for(let i=open;i<source.length;i++){
    if(source[i]==='{')depth++;
    else if(source[i]==='}'&&--depth===0)return source.slice(start,i+1);
  }
  throw Error(`unterminated ${name}`);
}

const WorldScale=new Function(fs.readFileSync('game/js/util.js','utf8')+';return WorldScale;')();
const bodyRadius=.4228793029416457*WorldScale.pedestrianMeshScale*.96;
const context=vm.createContext({Math,WorldScale,clamp:(v,a,b)=>Math.max(a,Math.min(b,v))});
vm.runInContext(`const pedestrianBodyRadius=.4228793029416457*WorldScale.pedestrianMeshScale*.96;\n`+
  functionSource('pedestrianRenderCoverage')+'\n'+functionSource('pedestrianCameraBlocked')+'\n'+functionSource('packFadeEmission'),context);
const opacity=vm.runInContext('pedestrianRenderCoverage',context);
const pack=vm.runInContext('packFadeEmission',context);
const blocked=vm.runInContext('pedestrianCameraBlocked',context);
const actor={x:0,y:0,hgt:1.07};
assert.equal(opacity(actor,0,0),0,'actor overlapping the camera was not hidden');
actor.y=(WorldScale.walkingRadius+bodyRadius*actor.hgt+.01+.48)/2;
const mid=opacity(actor,0,0);
assert(mid>.45&&mid<.55,`fade midpoint was not smooth: ${mid}`);
actor.y=.8;assert.equal(opacity(actor,0,0),1,'distant actor was faded');
const packed=pack(.25,mid);
assert(packed>=4&&packed<36,'CPU actor coverage was not encoded in emission');
assert.equal(pack(.25,1),36.25,'opaque emission encoding changed');
let queryRadius=0;
const collisionRenderer={nearPeds(x,y,r){queryRadius=r;return [
  {x:x+.15,y,hgt:1.07,state:'walk'},
  {x:x+.01,y,hgt:1.07,state:'inside'},
  {x:x+.01,y,hgt:1.07,gone:true},
  {x:x+.01,y,hgt:1.07,boarding:true}
];}};
assert.equal(blocked(collisionRenderer,0,0,.075),true,'active pedestrian did not block camera');
assert(queryRadius>=WorldScale.walkingRadius+bodyRadius*1.1+.01-1e-9,'camera query did not include actor extent');
assert.equal(blocked({nearPeds:()=>[]},0,0,.075),false,'empty local query blocked camera');

const passContext=vm.createContext({gl:{LESS:'LESS',LEQUAL:'LEQUAL',calls:[],
  colorMask(...a){this.calls.push(['mask',...a]);},
  depthFunc(v){this.calls.push(['func',v]);},
  depthMask(v){this.calls.push(['depth',v]);}}});
vm.runInContext(functionSource('drawFadedActor'),passContext);
vm.runInContext("drawFadedActor(a=>gl.calls.push(['draw',a]),.4)",passContext);
const sequence=Array.from(passContext.gl.calls,x=>x[0]==='draw'?`draw:${x[1]}`:
  x[0]==='func'?`func:${x[1]}`:x[0]==='depth'?`depth:${x[1]}`:`mask:${x.slice(1).join('')}`);
assert.deepEqual(sequence,['mask:falsefalsefalsefalse','func:LESS','depth:true','draw:1',
  'mask:truetruetruetrue','func:LEQUAL','depth:false','draw:0.4',
  'mask:truetruetruetrue','func:LESS','depth:true'],'fade pass broke actor depth');

assert.match(source,/const opacity=firstPerson\(\)\?pedestrianRenderCoverage/);
assert.match(source,/pedestrianAt:\(a,b,r\)=>pedestrianCameraBlocked/);
assert.match(source,/gpuSkinWalker\(mesh,p,opacity,distance\)/);
assert.match(source,/gpuWalker\(mesh,p,opacity,distance\)/);
assert.match(source,/emitWalker\(mesh,p\.x,p\.y,p,opacity\)/);
assert.match(source,/importedAccessory\(p,scale,action,pose\.grip,d,opacity,distance\)/);
assert.match(source,/kind:'gpuSkinPed'/);
assert.match(source,/kind:'gpuPed'/);
assert.match(source,/if\(!only&&p\.opacity<\.999\)continue/);
assert.match(source,/drawFadedActor\(draw,item\.opacity\)/);
const ao=source.indexOf('if (rung === 0) aoPass();');
const fade=source.indexOf('drawFadedTraffic(setActorUniforms);',ao);
const bloom=source.indexOf('bloomPass(sk.night)',fade);
assert(ao>=0&&fade>ao&&bloom>fade,'faded actors must render after opaque AO depth and before bloom');
console.log('First-person pedestrian fade contracts passed:',{mid:+mid.toFixed(3),packed:+packed.toFixed(3),sequence});
