'use strict';
// World coordinates retain City Garden at (48,48), including negative tiles.
const OuterStreets=(()=>{
  const side=24,half=26000/WorldScale.metresPerTile;
  const min=48-half,max=48+half;
  const central=(x,y)=>x>=0&&y>=0&&x<GRID&&y<GRID;
  const key=(i,j)=>i+','+j;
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
    function wallAt(x,y,r){
      for(let i=Math.floor(x/side)-1;i<=Math.floor(x/side)+1;i++)
        for(let j=Math.floor(y/side)-1;j<=Math.floor(y/side)+1;j++){
          for(const p of buildings[key(i,j)]||[]){
            let inside=false;
            const a=(x-48)*25,b=(y-48)*25;
            for(let u=1,v=p.length-2;u<p.length;v=u,u+=2){
              const dx=p[u]-p[v],dy=p[u+1]-p[v+1],px=a-p[v],py=b-p[v+1];
              if((p[u+1]>b)!==(p[v+1]>b)&&px<dx*py/dy)inside=!inside;
              const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
              if((px-t*dx)**2+(py-t*dy)**2<=(r*25)**2)return true;
            }
            if(inside)return true;
          }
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
            list.push(source[i],a,b,c,d);
          }
        });
        local.set(bucket,list);
      }
      {
        for(let i=0;i<list.length;i+=5){
          const kind=list[i];
          if(kind===3)continue;
          const dx=list[i+3]-list[i+1],dy=list[i+4]-list[i+2];
          const a=x-list[i+1],b=y-list[i+2],len=Math.hypot(dx,dy);
          const along=(a*dx+b*dy)/len,alignment=(ux*dx+uy*dy)/len;
          if(Math.abs(alignment)<.65||along<-.15||along>len+.15)continue;
          const sign=Math.sign(alignment),nx=dx/len*sign,ny=dy/len*sign;
          const cross=b*nx-a*ny,off=Math.min(.12,width(kind)*.48);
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
    function clearDisc(x,y,r){
      return Math.min(x,y)>=min+r&&Math.max(x,y)<=max-r&&!waterAt(x,y,r)&&!wallAt(x,y,r);
    }
    return {nearby,wallAt,onRoad,matchRoad,buildings,clearDisc,water,waterAt};

  }
  const width=kind=>[.12,.21,.29,.08][kind];
  return {create,width,side,min,max,central};
})();
