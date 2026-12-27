'use strict';
// World coordinates retain City Garden at (48,48), including negative tiles.
const OuterStreets=(()=>{
  const side=24,half=26000/WorldScale.metresPerTile;
  const min=48-half,max=48+half;
  const central=(x,y)=>x>=0&&y>=0&&x<GRID&&y<GRID;
  const key=(i,j)=>i+','+j;
  // Search a local lattice across the board seam. Yield after each expansion
  // so a distant neighbourhood cannot monopolise a walking frame. Only dry
  // land can be a waypoint. Traverse road/rail strips as a single edge.
  function* walkingPath(from,target,clear,hazard,edgeAllowed=null){
    const step=.5,open=[],best=new Map(),closed=new Set(),samples=new Map();
    const key=(x,y)=>Math.round(x/step)*8192+Math.round(y/step);
    const rank=(a,b)=>a.f-b.f||a.h-b.h||a.id-b.id;
    function put(x,y,g,parent){
      const id=key(x,y);
      if(closed.has(id)||g>=(best.get(id)??Infinity))return;
      best.set(id,g);
      const h=Math.hypot(target.x-x,target.y-y);
      const node={x,y,g,h,f:g+1.18*h,id,parent};
      let i=open.length;
      while(i){
        const j=(i-1)>>1;
        if(rank(open[j],node)<=0)break;
        open[i]=open[j];i=j;
      }
      open[i]=node;
    }
    function pop(){
      const node=open[0],tail=open.pop();
      if(open.length){
        let i=0;
        while(i*2+1<open.length){
          let j=i*2+1;
          if(j+1<open.length&&rank(open[j+1],open[j])<0)j++;
          if(rank(tail,open[j])<=0)break;
          open[i]=open[j];i=j;
        }
        open[i]=tail;
      }
      return node;
    }
    function sample(x,y){
      if(!clear(x,y))return -1;
      return hazard(x,y)?1:0;
    }
    // Shared midpoints are identical in either traversal direction.
    function segment(a,b){
      if(edgeAllowed&&!edgeAllowed(a,b))return null;
      const d=Math.hypot(b.x-a.x,b.y-a.y),n=Math.ceil(d/.09);
      let road=false;
      for(let j=1;j<=n;j++){
        const x=a.x+(b.x-a.x)*j/n,y=a.y+(b.y-a.y)*j/n;
        const id=Math.round(x*1e5)+','+Math.round(y*1e5);
        let value=samples.get(id);
        if(value===undefined){
          value=sample(x,y);
          if(samples.size>=32768)samples.clear();
          samples.set(id,value);
        }
        if(value<0)return null;
        road ||= value===1;
        if(j===n)return {road,end:value};
      }
      return {road,end:0};
    }
    const dirs=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    put(from.x,from.y,0,null);
    while(open.length&&closed.size<16000){
      const a=pop();
      if(closed.has(a.id))continue;
      closed.add(a.id);
      if(a.h<1.6){
        const last=segment(a,target);
        if(last&&last.end===0){
          const path=[{x:target.x,y:target.y}];
          for(let p=a;p.parent;p=p.parent){
            const q=path[path.length-1],r=p.parent;
            // Keep corners, and limit straight spans to bound per-frame
            // clearance checks and deviation recovery.
            if(Math.hypot(q.x-r.x,q.y-r.y)>3||
               Math.abs((p.x-r.x)*(q.y-p.y)-(p.y-r.y)*(q.x-p.x))>1e-6||
               (p.x-r.x)*(q.x-p.x)+(p.y-r.y)*(q.y-p.y)<0)
              path.push({x:p.x,y:p.y});
          }
          return path.reverse();
        }
      }
      for(const [dx,dy] of dirs){
        // Yield within a fan as well, especially for dense centre chunks.
        if(central(a.x,a.y))yield;
        const stride=step*Math.hypot(dx,dy);
        let prev=a,road=false;
        for(let k=1;k*stride<=3.2;k++){
          const x=a.x+dx*step*k,y=a.y+dy*step*k;
          if(k===1&&closed.has(key(x,y)))break;
          const part=segment(prev,{x,y});
          if(!part)break;
          road ||= part.road;
          if(!part.end){
            put(x,y,a.g+k*stride+(road?1.5:0),a);
            break;
          }
          prev={x,y};
        }
      }
      yield;
    }
    return null;
  }
  function create(data){
    const cells=new Map();
    function index(line,start,kind){
      const tile=m=>48+m/WorldScale.metresPerTile;
      let a=[tile(line[start]),tile(line[start+1])];
      for(let n=start+2;n<line.length;n+=2){
        const b=[tile(line[n]),tile(line[n+1])];
        const i0=Math.floor(Math.min(a[0],b[0])/side),i1=Math.floor(Math.max(a[0],b[0])/side);
        const j0=Math.floor(Math.min(a[1],b[1])/side),j1=Math.floor(Math.max(a[1],b[1])/side);
        for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
          const x=i*side,y=j*side;
          if(central(x,y))continue;
          const pair=StreetGeometry.clip(a,b,Math.max(x,min),Math.max(y,min),Math.min(x+side,max),Math.min(y+side,max));
          if(!pair)continue;
          const [[u,v],[p,q]]=pair;
          if(Math.hypot(p-u,q-v)<.00001)continue;
          const k=key(i,j);
          if(!cells.has(k))cells.set(k,[]);
          cells.get(k).push(kind,u,v,p,q);
        }
        a=b;
      }
    }
    for(const road of data.roads)index(road,1,road[0]);
    const tracks=new Set();
    for(const route of data.routes)if(route[0]==='0'){
      const id=route.slice(2).join(',');
      if(!tracks.has(id)){tracks.add(id);index(route,2,3);}
    }
    function nearby(x,y,reach,visit){
      for(let i=Math.floor((x-reach)/side);i<=Math.floor((x+reach)/side);i++)
        for(let j=Math.floor((y-reach)/side);j<=Math.floor((y+reach)/side);j++){
          const a=i*side,b=j*side;
          if(central(a,b)||a>=max||b>=max||a+side<=min||b+side<=min)continue;
          const k=key(i,j);
          visit(k,a,b,cells.get(k)||[]);
        }
    }
    const buildings=data.buildings||{};
    // Build the fine index lazily. Include neighbouring source chunks
    // because footprints are stored once and may straddle a chunk seam.
    const wallCells=new Map(),indexed=new Set(),scale=WorldScale.metresPerTile;
    function indexWalls(i,j){
      const id=key(i,j);
      if(indexed.has(id))return;
      indexed.add(id);
      for(const p of buildings[id]||[]){
        let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
        for(let k=1;k<p.length;k+=2){
          const x=48+p[k]/scale,y=48+p[k+1]/scale;
          left=Math.min(left,x);right=Math.max(right,x);
          top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        for(let u=Math.floor(left/2);u<=Math.floor(right/2);u++)
          for(let v=Math.floor(top/2);v<=Math.floor(bottom/2);v++){
            const cell=key(u,v);
            if(!wallCells.has(cell))wallCells.set(cell,[]);
            wallCells.get(cell).push(p);
          }
      }
    }
    function wallAt(x,y,r){
      for(let i=Math.floor((x-r)/side)-1;i<=Math.floor((x+r)/side)+1;i++)
        for(let j=Math.floor((y-r)/side)-1;j<=Math.floor((y+r)/side)+1;j++)indexWalls(i,j);
      const a=(x-48)*scale,b=(y-48)*scale;
      for(let i=Math.floor((x-r)/2);i<=Math.floor((x+r)/2);i++)
        for(let j=Math.floor((y-r)/2);j<=Math.floor((y+r)/2);j++){
          for(const p of wallCells.get(key(i,j))||[]){
            let inside=false;
            for(let u=1,v=p.length-2;u<p.length;v=u,u+=2){
              const dx=p[u]-p[v],dy=p[u+1]-p[v+1],px=a-p[v],py=b-p[v+1];
              if((p[u+1]>b)!==(p[v+1]>b)&&px<dx*py/dy)inside=!inside;
              const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
              if((px-t*dx)**2+(py-t*dy)**2<=(r*scale)**2)return true;
            }
            if(inside)return true;
          }
        }
      return false;
    }
    // Exact collision between a padded vehicle rectangle and source polygon.
    // The broad radius is for index lookup only, never a collision verdict.
    function vehicleBox(x,y,ang,dim,pad){
      const l=(dim.l+pad)*scale,w=(dim.w+pad)*scale;
      return {x:(x-48)*scale,y:(y-48)*scale,u:Math.cos(ang),v:Math.sin(ang),l,w,r:Math.hypot(l,w)/scale};
    }
    function boxHitsPolygon(b,p,start,end){
      let inside=false;
      let dx=p[end-2]-b.x,dy=p[end-1]-b.y;
      let a=dx*b.u+dy*b.v,c=-dx*b.v+dy*b.u;
      if(!Number.isFinite(a+c))return true;
      for(let i=start;i<end;i+=2){
        dx=p[i]-b.x;dy=p[i+1]-b.y;
        const x=dx*b.u+dy*b.v,y=-dx*b.v+dy*b.u;
        if(!Number.isFinite(x+y))return true;
        if(Math.abs(x)<=b.l&&Math.abs(y)<=b.w)return true;
        // Clip the polygon edge against the closed box. Contact is blocked.
        let lo=0,hi=1;
        const ux=x-a,uy=y-c;
        if(ux===0){if(Math.abs(a)>b.l)lo=Infinity;}
        else{const t=(-b.l-a)/ux,T=(b.l-a)/ux;lo=Math.max(lo,Math.min(t,T));hi=Math.min(hi,Math.max(t,T));}
        if(uy===0){if(Math.abs(c)>b.w)lo=Infinity;}
        else{const t=(-b.w-c)/uy,T=(b.w-c)/uy;lo=Math.max(lo,Math.min(t,T));hi=Math.min(hi,Math.max(t,T));}
        if(lo<=hi)return true;
        if((y>0)!==(c>0)&&0<a+(x-a)*(-c)/(y-c))inside=!inside;
        a=x;c=y;
      }
      // A wholly enclosed box never crosses a polygon edge.
      return inside;
    }
    function wallVehicleAt(x,y,ang,dim,pad=.06){
      if(!Number.isFinite(x+y+ang+dim.l+dim.w+pad)||dim.l<=0||dim.w<=0||pad<0)return true;
      const b=vehicleBox(x,y,ang,dim,pad),r=b.r;
      for(let i=Math.floor((x-r)/side)-1;i<=Math.floor((x+r)/side)+1;i++)
        for(let j=Math.floor((y-r)/side)-1;j<=Math.floor((y+r)/side)+1;j++)indexWalls(i,j);
      const seen=new Set();
      for(let i=Math.floor((x-r)/2);i<=Math.floor((x+r)/2);i++)
        for(let j=Math.floor((y-r)/2);j<=Math.floor((y+r)/2);j++)
          for(const p of wallCells.get(key(i,j))||[]){
            if(seen.has(p))continue;
            seen.add(p);
            if(boxHitsPolygon(b,p,1,p.length))return true;
          }
      return false;
    }
    function onRoad(x,y,margin=.08){
      let hit=false;
      nearby(x,y,.32+margin,(_k,_x,_y,list)=>{
        for(let i=0;i<list.length;i+=5){
          const dx=list[i+3]-list[i+1],dy=list[i+4]-list[i+2],a=x-list[i+1],b=y-list[i+2];
          const t=Math.min(1,Math.max(0,(a*dx+b*dy)/(dx*dx+dy*dy)));
          if(Math.hypot(a-dx*t,b-dy*t)<width(list[i])+margin)hit=true;
        }
      });
      return hit;
    }
    const local=new Map();
    function matchRoad(x,y,ux,uy){
      let best=null,score=Infinity;
      const bucket=key(Math.floor(x/4),Math.floor(y/4));
      let list=local.get(bucket);
      if(!list){
        list=[];
        const left=Math.floor(x/4)*4-1.2,top=Math.floor(y/4)*4-1.2;
        nearby(left+3.2,top+3.2,3.2,(_k,_x,_y,source)=>{
          for(let i=0;i<source.length;i+=5){
            const a=source[i+1],b=source[i+2],c=source[i+3],d=source[i+4];
            if(source[i]===3||Math.max(a,c)<left||Math.min(a,c)>left+6.4||
               Math.max(b,d)<top||Math.min(b,d)>top+6.4)continue;
            // The tangent and lane centre are identical for every
            // timetable observation. Compute each once per local bucket.
            const len=Math.hypot(c-a,d-b);
            if(len>0)list.push(a,b,(c-a)/len,(d-b)/len,len,Math.min(.12,width(source[i])*.48));
          }
        });
        // Long-running journeys can visit the entire metropolitan area.
        if(local.size>=4096)local.delete(local.keys().next().value);
        local.set(bucket,list);
      }
      {
        for(let i=0;i<list.length;i+=6){
          const a=x-list[i],b=y-list[i+1],dx=list[i+2],dy=list[i+3],len=list[i+4];
          const along=a*dx+b*dy,alignment=ux*dx+uy*dy;
          if(Math.abs(alignment)<.65||along<-.15||along>len+.15)continue;
          const sign=Math.sign(alignment),nx=dx*sign,ny=dy*sign;
          const cross=b*nx-a*ny,off=list[i+5];
          if(Math.abs(cross)>1.2)continue;
          const rank=Math.abs(cross-off)+.75*(1-Math.abs(alignment))+Math.max(0,-along,along-len);
          if(rank>=score)continue;
          score=rank;
          best={x:x+ny*(cross-off),y:y-nx*(cross-off),dx:nx,dy:ny};
        }
      }
      return best;
    }
    const water=data.water||{};
    function waterAt(x,y,r){
      const scale=WorldScale.metresPerTile;
      const px=(x-48)*scale,py=(y-48)*scale,rr=(r*scale)**2;
      for(let i=Math.floor((x-r)/side);i<=Math.floor((x+r)/side);i++)
        for(let j=Math.floor((y-r)/side);j<=Math.floor((y+r)/side);j++){
          const cell=water[key(i,j)];
          if(!cell)continue;
          for(let n=0;n<cell.length;n+=6){
            let inside=true;
            for(let u=n;u<n+6;u+=2){
              const v=u===n+4?n:u+2;
              const a=px-cell[u],b=py-cell[u+1],dx=cell[v]-cell[u],dy=cell[v+1]-cell[u+1];
              if(dx*b-dy*a>0)inside=false;
              const t=Math.max(0,Math.min(1,(a*dx+b*dy)/(dx*dx+dy*dy)));
              if((a-t*dx)**2+(b-t*dy)**2<=rr)return true;
            }
            if(inside)return true;
          }
        }
      return false;
    }
    function waterVehicleAt(x,y,ang,dim,pad=.06){
      if(!Number.isFinite(x+y+ang+dim.l+dim.w+pad)||dim.l<=0||dim.w<=0||pad<0)return true;
      const b=vehicleBox(x,y,ang,dim,pad),r=b.r;
      for(let i=Math.floor((x-r)/side);i<=Math.floor((x+r)/side);i++)
        for(let j=Math.floor((y-r)/side);j<=Math.floor((y+r)/side);j++){
          const cell=water[key(i,j)];
          if(!cell)continue;
          for(let n=0;n<cell.length;n+=6)
            if(boxHitsPolygon(b,cell,n,n+6))return true;
        }
      return false;
    }
    function clearDisc(x,y,r){
      return Math.min(x,y)>=min+r&&Math.max(x,y)<=max-r&&!waterAt(x,y,r)&&!wallAt(x,y,r);
    }
    return {nearby,wallAt,onRoad,matchRoad,buildings,clearDisc,water,waterAt,wallVehicleAt,waterVehicleAt};

  }
  const width=kind=>[.12,.21,.29,.08][kind];
  return {create,width,side,min,max,central,walkingPath};
})();
