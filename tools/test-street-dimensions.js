'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const load=name=>fs.readFileSync(__dirname+'/../game/js/'+name+'.js','utf8');
const {E,A,W,V}=new Function(['util','streets','assets','environmentassets'].map(load).join('\n')+
 '\nreturn {E:SofiaEnvironment,A:SofiaAssets,W:WorldScale,V:VehicleGeometry}')();
const r=W.walkingRadius;
assert(W.eyeHeight<W.pedestrianMeshScale);
for(const [kind,style] of Object.entries(A.shopStyles)){
 const m=A.facadeMetrics(style.h);
 assert(m.doorHalfWidth-.008>=r+.01,kind+' door frame too narrow');
 assert(m.doorTop-m.doorBottom>W.pedestrianMeshScale);
 assert(m.canopyLower-.015>W.pedestrianMeshScale);
}
assert(A.streetScale.streetSignY-A.streetScale.streetSignHalfHeight>W.pedestrianMeshScale);
for(const kind of ['bench','bin','bollard']){
 const bounds=[0,0,0];
 for(const near of [false,true])for(const i of E.furniture[kind].keys()){
  const a=E.mesh(E.street(kind,i,near)).vertices;
  for(let j=0;j<a.length;j+=10)for(let k=0;k<3;k++)
   bounds[k]=Math.max(bounds[k],Math.abs(a[j+k])*(k===1?1:2));
 }
 assert(bounds.every(x=>Number.isFinite(x)&&x>0&&x<1));
 console.log(kind,'centered envelope XYZ',bounds.map(x=>+x.toFixed(4)));
}
for(const kind of ['sedan','van','bus','tram']){
 const {l,w,h}=V.size(kind);
 for(const a of [0,.5,1.57])for(const side of [-1,1])for(const gap of [-.001,.001]){
  const d=side*(w+r+gap);
  assert.equal(V.intersectsDisc(kind,-Math.sin(a)*d,Math.cos(a)*d,r,0,0,a),gap<0);
 }
 console.log(kind,'width, height scale, length',2*w,h*W.vehicleHeightFactor(kind),2*l);
}
// Sweep the approach at torso height. The former right-hand cafe table
// stood in the opening even when the frame alone had sufficient clearance.
for(const width of [1,2]){
 const q=A.shopLayout('cafe',0,1,width,1,0),x=q.w/2-.16,z=q.d/2-.08;
 const a=A.shopMesh('cafe',0,1,width,1,0).vertices;
 for(let i=0;i<a.length;i+=30){
  const triangle=[i,i+10,i+20];
  const outside=(k,low,high)=>triangle.every(j=>a[j+k]<low)||triangle.every(j=>a[j+k]>high);
  assert(outside(0,x-r,x+r)||outside(1,.04,W.pedestrianMeshScale)||outside(2,z+.045,.5),
   'cafe furniture obstructs entrance at width '+width);
 }
}
