'use strict';
/* Optional out-of-band wheel ranges bound to an installed GLB's whole-file SHA. */
const SofiaVerifiedWheelRanges=(()=>{
 const MAX_GROUPS=8,MAX_RANGES=32,MAX_COVERAGE=.8;
 function hex(a){return [...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');}
 async function digest(bytes){
  const c=globalThis.crypto;
  if(!c?.subtle?.digest)return null;
  const view=bytes instanceof ArrayBuffer?bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  return hex(await c.subtle.digest('SHA-256',view));
 }
 function nameOf(url){return String(url).split(/[?#]/,1)[0].split('/').pop();}
 function reject(model,reason){if(model)model.wheelRangeStatus=reason;return model;}
 async function attach(bytes,model,url,manifest=globalThis.SofiaWheelRangeMetadata){
  try{
   if(!model||!bytes||!manifest||manifest.schema!==1||manifest.binding!=='sha256-of-entire-installed-glb')return reject(model,'metadata-unavailable');
   const filename=nameOf(url),entry=manifest.entries?.[filename];
   if(!entry)return reject(model,'static-profile');
   const actual=await digest(bytes);
   if(!actual)return reject(model,'sha256-unavailable');
   if(actual!==entry.sha256)return reject(model,'sha256-mismatch');
   if(entry.profile!==filename.replace(/\.glb$/,'')||entry.triangleCount!==model.tris||model.idx||!model.count||model.count%3)return reject(model,'asset-shape-mismatch');
   if(!Array.isArray(entry.groups)||!entry.groups.length||entry.groups.length>MAX_GROUPS)return reject(model,'group-count-invalid');
   let total=0,all=[];const groups=[];
   const sx=model.size[0]/2,sy=model.size[1],sz=model.size[2]/2;
   for(const source of entry.groups){
    if(!source||source.axis!=='x'||!Array.isArray(source.center)||source.center.length!==3||!source.center.every(Number.isFinite)||
       !Number.isFinite(source.radiusNormY)||source.radiusNormY<=0||!Number.isFinite(source.radiusNormZ)||source.radiusNormZ<=0||
       !Array.isArray(source.ranges)||!source.ranges.length||source.ranges.length>MAX_RANGES)return reject(model,'group-shape-invalid');
    let groupVertices=0;const ranges=[];
    for(const range of source.ranges){
     if(!range||!Number.isSafeInteger(range.startVertex)||!Number.isSafeInteger(range.vertexCount)||range.startVertex<0||
        range.startVertex%3||range.vertexCount<=0||range.vertexCount%3||range.startVertex+range.vertexCount>model.count)return reject(model,'range-invalid');
     ranges.push({startVertex:range.startVertex,vertexCount:range.vertexCount});groupVertices+=range.vertexCount;
     all.push({startVertex:range.startVertex,endVertex:range.startVertex+range.vertexCount});
    }
    ranges.sort((a,b)=>a.startVertex-b.startVertex);
    if(ranges.some((r,i)=>i&&ranges[i-1].startVertex+ranges[i-1].vertexCount>r.startVertex))return reject(model,'range-group-overlap');
    total+=groupVertices;
    groups.push({axis:'x',ranges,center:[model.centre[0]+source.center[0]*sx,model.min[1]+source.center[1]*sy,model.centre[1]+source.center[2]*sz],radiusNormY:source.radiusNormY*sy,radiusNormZ:source.radiusNormZ*sz});
   }
   all.sort((a,b)=>a.startVertex-b.startVertex);
   if(all.some((r,i)=>i&&all[i-1].endVertex>r.startVertex))return reject(model,'range-overlap');
   if(total<3||total>=model.count*MAX_COVERAGE)return reject(model,'range-coverage-invalid');
   model.wheelGroups={groups,coveredVertices:total,metadataSha256:entry.sha256};
   model.wheelRangeStatus='verified';
   return model;
  }catch(_){return reject(model,'verification-failed');}
 }
 return Object.freeze({attach,digest});
})();
