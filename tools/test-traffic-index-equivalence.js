#!/usr/bin/env node
'use strict';
// Independently compare narrow cells to public surface queries, vehicle
// lookup to a sorted full scan, and the turn lookup to a linear walk.
const {code, prefix}=require('./traffic-fixture-harness');
const test=()=>{
  const assert=(ok,what)=>{if(!ok)throw Error(what);};
  const g=new Game();
  Drivers.update(.001,{g,peds:[],networkTrams:[],nearPeds:()=>[]});
  let pavement=0,turns=0,queries=0;
  const S=StreetGeometry;
  for(let i=0;i<12000;i++){
    const x=i%3?Math.random()*GRID:i%(GRID+1);
    const y=i%2?Math.random()*GRID:(i*17)%(GRID+1);
    const nearby=S.nearby(x-.05,y-.05,x+.05,y+.05);
    for(const delta of [-.25,-.01,0,.05,.1,.15]){
      let hit=false;
      for(const row of nearby)if(S.motorRoad(row.r)&&S.distance(row,x,y)<row.w/2+delta){hit=true;break;}
      assert(hit===S.carriageway(x,y,delta),'carriageway '+[x,y,delta]);pavement++;
    }
  }
  function linear(r,s,dir){
    for(let i=dir===1?1:r.pts.length-2;i>0&&i<r.pts.length;i+=dir){
      if(i===r.pts.length-1&&!r.throughReturn)break;
      if(i!==r.pts.length-1&&(dir>0?r.cum[i]<=s+1e-5:r.cum[i]>=s-1e-5))continue;
      const remain=(r.cum[i]-s)*dir;
      if(remain<0||remain>.9)break;
      const a=r.pts[i-dir],v=r.pts[i],b=r.pts[i+dir]||r.returnPath.pts[1];
      const ax=v[0]-a[0],ay=v[1]-a[1],bx=b[0]-v[0],by=b[1]-v[1];
      const angle=Math.atan2(ax*by-ay*bx,ax*bx+ay*by);
      if(Math.abs(angle)>.3)return Math.sign(angle);
    }
    return 0;
  }
  for(const r of Drivers.__busRoutes()){
    for(const dir of [-1,1])for(const d of [0,.00001,.00002,.1,.9]){
      const stride=Math.max(1,Math.floor(r.cum.length/32));
      for(let j=0;j<r.cum.length;j+=stride){
        const s=r.cum[j]-dir*d;
        assert(Drivers.__busTurnIntent({r,s,dir})===linear(r,s,dir),'intent '+[r.num,j,s,dir]);turns++;
      }
      for(const s of [0,r.len])assert(Drivers.__busTurnIntent({r,s,dir})===linear(r,s,dir),'endpoint');
    }
  }
  Drivers.buses.splice(0);Drivers.fleet.splice(0);Drivers.__indexVehicles();
  const all=[];
  for(const offset of [-257,-256,0,96,255,256]){
    for(let i=0;i<48;i++){
      const actor={id:all.length},kind=['semi','bus','sedan'][i%3];
      const p={x:offset+(i%6-3)*.51,y:offset+(Math.floor(i/6)-4)*.5,ang:0,underground:i%5===0};
      const {l,w}=VehicleGeometry.size(kind);
      Drivers.__moveIndexedVehicle(actor,kind,p);
      all.push({actor,p,r:Math.hypot(l,w)});
    }
  }
  all.sort((a,b)=>Math.floor(a.p.x)-Math.floor(b.p.x)||Math.floor(a.p.y)-Math.floor(b.p.y));
  for(const {p:{x,y}} of all)for(const radius of [0,.05,.25,.5,1.3,3])for(const underground of [true,false]){
    const ids=row=>row.actor.id;
    const brute=all.filter(q=>q.p.underground===underground&&Math.hypot(q.p.x-x,q.p.y-y)<=radius+q.r);
    const local=Drivers.nearbyVehicles(x,y,radius,underground);
    assert(brute.map(ids).join()===local.map(ids).join(),'vehicle order '+[x,y,radius]);queries++;
  }
  assert(turns>1000,'missing bus runs');
  return {pavement,turns,queries};
};
console.log('Traffic index equivalence',new Function(prefix+code+'\nreturn ('+test+')()')());
