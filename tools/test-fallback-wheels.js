'use strict';
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../game/js/render3d.js'),'utf8');
function extract(name){
  const start=src.indexOf('  function '+name+'(');
  assert(start>=0,name);
  return src.slice(start,src.indexOf('\n  }',start)+4);
}
const draw=new Function('actor',`
const faces=[],tri=(a,b,c)=>faces.push([a,b,c]),quad=()=>{},shade=c=>c;
${['carFrame','tyreMesh','liveWheelDistance','busWheelDistance'].map(extract).join('\n')}
const r=.039;
tyreMesh(carFrame(3,5,0,1),.2,.1,.077,r,.018,[],[],-busWheelDistance(actor)/r);
return faces.slice(-10);
`);
const still=draw({id:'sim:bus:1',distance:0});
assert.equal(still.length,10);
for(const [center,a,b] of still){
  assert.equal(center.length,3);
  assert.equal(center[1],.077);
  for(const p of [center,a,b]){
    assert(p.every(Number.isFinite));
    assert.equal(p[0],center[0],'spoke must stay on the hub plane');
  }
}
const actor={id:'sim:trolleybus:1',distance:.039*Math.PI/2};
const moving=draw(actor);
assert.notDeepEqual(moving,still);
assert.deepEqual(draw(actor),moving);
assert.deepEqual(draw({id:'live:bus',source:'live',wheelDistance:actor.distance}),moving);
assert.deepEqual(draw({id:'stale:bus',source:'stale',wheelDistance:actor.distance}),moving);
assert.deepEqual(draw({id:'live:bus',source:'live',distance:99}),still);
// Exercise the actual fallback draw path and compare all four hub phases.
const drawBus=new Function('b',`
const spins=[],out=[],decalV=[],sun={night:0},cam={tx:0,tz:0,dist:1};
const VehicleGeometry={size:()=>({l:.34,w:.09})},SofiaVehicles={transitProfile:()=>({id:'local',doors:[.8,-.08]})};
const WorldScale={vehicleHeightFactor:()=>1},BUS_GLASS=[],BUS_TYRE=[];
const shade=c=>c,carBox=()=>{},rgb=()=>[],obox=()=>{},vehicleRing=()=>[],vehicleSkin=()=>{},vehicleCap=()=>{},
  quad=()=>{},busSignals=()=>{},elevateVehicle=()=>{},decalCell=()=>-1;
function tyreMesh(F,u,v,y,r,w,col,hub,spin){spins.push(spin*r);}
${['carFrame','liveWheelDistance','busWheelDistance','busBody'].map(extract).join('\n')}
busBody(0,0,1,0,b,false);
return spins;
`);
for(const b of [actor,{source:'live',wheelDistance:actor.distance}]){
  const spins=drawBus(b);
  assert.equal(spins.length,4);
  for(const d of spins)assert(Math.abs(d+actor.distance)<1e-10);
}
