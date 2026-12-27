#!/usr/bin/env node
'use strict';
// Exercise the renderer's actual triangle stream. Measure rolling radius in
// the two tyre axes, full-open door clearance, and the fixed arch ring.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../game');
const read=name=>fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
const src=read('render3d');
const code=['util','streets','gltf','wheel-ranges','verified-wheel-ranges','imported-assets','actorassets','vehicleassets'].map(read).join('\n');
const draw=src.slice(src.indexOf('  const wheelPoseScratch='),src.indexOf('  function tractorDeck('));
const check=new Function('input','assert',code+`
return (async()=>{
const TRAM={gauge:RailGeometry.GAUGE,y:.048};
const api=SofiaActorAssets;
const render=(function(SofiaActorAssets){
  const sun={night:0},out=[],canImport=Boolean,noteImported=()=>{},CONTACT_HEIGHT=.54;
  ${draw}
  return {importedActor,coachWells,coachLeaves,out};
});
const results=[];
for(const entry of SofiaActorManifest.vehicles){
  const {kind,profile,file}=entry;
  const rail=kind==='tram';
  if(!rail&&kind!=='bus'&&kind!=='trolleybus')continue;
  const buf=input(file);
  const model=api.vehicle(await SofiaVerifiedWheelRanges.attach(buf,SofiaGltf.parse(buf),'assets/actors/'+file));
  assert.equal(model.wheelRangeStatus,'verified');
  const {importedActor,coachWells,coachLeaves,out}=render({...api,registry:{vehicle:()=>model}});
  const L=VehicleGeometry.size(kind).l,base=rail?.04:.038,level=rail?.061:.030;
  const groups=model.wheelGroups;
  const r=groups[0].radiusNormZ*L;
  const mask=rail?null:coachWells(model),doors=rail?null:coachLeaves(model);
  let minGap=Infinity,maxGap=-Infinity,minDoor=Infinity,archCount=0,maxErr=0;
  let previous=null;
  for(let f=0;f<32;f++){
    const angle=Math.PI*2*f/32;
    out.length=0;
    assert(importedActor(kind,profile,0,0,1,0,base,angle*r,'review',rail?0:1));
    for(let j=0;j<groups.length;j++){
      const g=groups[j],x=g.center[2]*L;
      const y=level+r;
      let bottom=Infinity,z0=Infinity,z1=-Infinity;
      for(const range of g.ranges)for(let k=range.startVertex;k<range.startVertex+range.vertexCount;k++){
        const i=k*10;
        const radial=Math.hypot(out[i]-x,out[i+1]-y);
        maxErr=Math.max(maxErr,radial-r);
        bottom=Math.min(bottom,out[i+1]);
        z0=Math.min(z0,out[i+2]);z1=Math.max(z1,out[i+2]);
        if(previous){
          const dx=previous[i]-x,dy=previous[i+1]-y;
          const co=Math.cos(Math.PI/16),si=Math.sin(Math.PI/16);
          assert(Math.abs(out[i]-x-dx*co-dy*si)<1e-6&&Math.abs(out[i+1]-y+dx*si-dy*co)<1e-6,file+' wheel slip '+k);
        }
      }
      if(rail)assert(Math.abs(Math.abs((z0+z1)/2)-TRAM.gauge)<1e-6);
      minGap=Math.min(minGap,bottom-level);maxGap=Math.max(maxGap,bottom-level);
      if(!rail&&!f){
        let ring=0;
        for(let v=0;v<mask.length;v++){
          const i=v*10;
          if(doors[v]&&out[i+1]<=y+r&&g.center[0]<0)
            minDoor=Math.min(minDoor,Math.abs(out[i]-x)-r);
          if(mask[v]!==j+1)continue;
          const d=Math.hypot(out[i]-x,out[i+1]-y);
          assert(d>=r-1e-6&&d<=r*1.065,file+' well cuts tyre');
          ring++;
        }
        assert(ring>160,file+' missing wheel arch');
        archCount+=ring;
      }
    }
    previous=out.slice();
  }
  assert(minGap>-.00001&&maxGap<.0006,file+' tyre off surface '+[minGap,maxGap]);
  assert(maxErr<1e-6,file+' distorted tyre '+maxErr);
  if(!rail)assert(minDoor>.0007,file+' door and tyre overlap '+minDoor);
  results.push({profile,wheels:groups.length,archCount,minGap,maxGap,maxErr,minDoor});
}
assert.equal(results.length,14);
assert.equal(results.reduce((sum,r)=>sum+r.wheels,0),80);
assert.equal(results.reduce((sum,r)=>sum+r.archCount,0),8136);
return results;
})();
`);
check(file=>{
  const b=fs.readFileSync(path.join(root,'assets/actors',file));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
},assert).then(rows=>console.log(JSON.stringify(rows))).catch(e=>{console.error(e);process.exitCode=1;});
