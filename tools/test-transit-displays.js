'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const src=fs.readFileSync(path.join(__dirname,'../game/js/render3d.js'),'utf8');
const signs=src.slice(src.indexOf('  function lineFascia('),src.indexOf('  /* one plate: centred'));
const wires=src.slice(src.indexOf('  const CONTACT_HEIGHT='),src.indexOf('  /* poles, catenary'));
new Function('assert',prefix+code+'\n'+signs+'\n'+wires+`
const CHUNK=24,DECAL={destinationSpan:4},lastTraffic={destinationSides:0},calls=[];
function decalQuad(...args){calls.push(args);}
const colors=[],rgb=x=>x;
function carBox(f,u,v,w,x,y,z,color){colors.push(color);}
for(const source of ['live','stale','sim',undefined]){
 lineFascia({source,color:'#2165b9'},{},.095,.2,.04);
 lineFascia({source,color:'bad'},{},.095,.2,.04);
}
assert.deepEqual(colors,Array(4).fill('#2165b9'));
function decalCell(k){return k.startsWith('to:')?42:-1}
Drivers.update(.001,null);
const routes=Drivers.__busRoutes();
const bus=routes.find(p=>p.destination&&p.returnPath?.linkedRoute?.destination&&p.destination!==p.returnPath.linkedRoute.destination);
assert(bus&&bus.destination&&bus.returnPath.destination);
assert.notEqual(bus.destination,bus.returnPath.destination);
assert.equal(bus.returnPath.destination,bus.returnPath.linkedRoute.destination);
for(const source of ['live','stale','unknown','sim']){
 const a={source,dir:1,r:bus};
 calls.length=0;
 sideDisplay(0,0,1,0,.2,21,.055,.028,a);
 assert.equal(calls.length,source==='sim'?2:1);
 assert.equal(calls[0][7],21);
 if(source==='sim')assert.equal(calls[1][7],42);
}
const tr=Trams.__fleet().find(t=>t.path.forwardSign&&t.path.reverseSign&&t.path.forwardSign!==t.path.reverseSign);
assert(tr);
for(const dir of [1,-1]){
 tr.dir=dir;
 const row=Trams.list().find(t=>t.id===tr.id);
 const stops=tr.path.stops.filter(st=>st.s>=(tr.path.serviceStart??tr.path.startS)&&st.s<=tr.path.endS);
 assert.equal(row.destination,(dir>0?stops.at(-1):stops[0]).n);
}
// Even an empty dispatch window must build both wires for every run.
const parked=Drivers.buses.splice(0);
const network=trolleyLines();
Drivers.buses.push(...parked);
assert(network===trolleyLines());
let samples=0;
for(const r of routes.filter(r=>r.kind==='trolleybus')){
 assert(network.paths.has(r));
 for(let s=.8;s<r.len-.3;s+=.53){
   const b={r,kind:r.kind,s,dir:1,bay:0},p=Drivers.placeBus(b);
   if(p.underground||p.portalDepth)continue;
   const shift=trolleyContact(b,p.x,p.y,p.ux,p.uy,.22);
   if(!shift)continue;
   assert(Math.hypot(shift.lateral,shift.forward)<.24);
   const x=p.x+(shift.forward-.22)*p.ux+shift.lateral*p.uy;
   const z=p.y+(shift.forward-.22)*p.uy-shift.lateral*p.ux;
   assert(network.paths.get(r).some((q,i,line)=>{
     if(!i||q.hidden||line[i-1].hidden)return false;
     const a=line[i-1],dx=q.x-a.x,dz=q.z-a.z;
     return Math.abs((x-a.x)*dz-(z-a.z)*dx)<1e-8&&
       (x-a.x)*(x-q.x)+(z-a.z)*(z-q.z)<1e-8;
   }));
   samples++;
 }
}
assert(samples>500);
console.log('Transit signs and inferred trolley contact paths',{samples,paths:network.paths.size,chunks:network.chunks.size});
`)(assert);
