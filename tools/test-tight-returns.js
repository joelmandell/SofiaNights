'use strict';
// An equal offset at the two ends of a turn is insufficient. A van's
// corner can still leave the road halfway through the heading change.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.build();
const g=Drivers.__roundTest();
const find=(id,reverse=false)=>g.edges.find(e=>e.sourceWayId===String(id)&&e.direction===(reverse?'reverse':'forward'));
let poses=0;
function check(a,b,kind,lane){
  const off=g.laneOffset(a,lane,kind).off,target=g.laneOffset(b,lane,kind);
  assert(g.allowed(a,kind)&&g.legalTurn(a,b,kind),kind+' missing turn '+a.id);
  let p;
  for(let i=-1024;i<=1024;i++){
    const d=i*Math.min(.45,(i<0?a:b).len/2)/1024;
    const q=Drivers.place(i<0?{kind,e:a,next:b,lane,off,s:a.len+d}:
      {kind,e:b,prev:a,prevOff:off,lane:target.idx,off:target.off,s:d});
    assert(Drivers.__roadClear(kind,q.x,q.y,q.ang),kind+' off road at '+a.id);
    if(p){
      const x=q.x-p.x,y=q.y-p.y,da=q.ang-p.ang;
      assert(x*Math.cos(q.ang)+y*Math.sin(q.ang)>0&&x*Math.cos(p.ang)+y*Math.sin(p.ang)>0,'reverse '+a.id);
      assert(Math.hypot(x,y)<.005&&Math.abs(Math.atan2(Math.sin(da),Math.cos(da)))<.03,'jump '+a.id);
    }
    p=q;poses++;
  }
}
for(const [id,reverse] of [[157740322,true],[215631370,false],[503016678,false],[940759214,true],[1314374153,false],[69975256,false]]){
  const a=find(id,reverse);
  assert(!g.legalTurn(a,a.twin,'van'),'outside van overhang '+a.id);
  const out=a.b.out.find(e=>e!==a.twin&&g.legalTurn(a,e,'van'));
  assert(out&&g.canLeave(a,'van'),'van lost through exit '+a.id);
  check(a,out,'van',0);
  check(a,a.twin,'hatch',0);
}
const tsankov=find(603512964);
for(const kind of ['sedan','police','taxi'])check(tsankov,tsankov.twin,kind,1);
const skew=find(448856110);
for(const kind of ['sedan','police','taxi','hatch','van'])check(skew,find(904431771),kind,0);
// Short outer arcs on three mini roundabouts used to reverse briefly
// between adjacent quarters even when both segment ends were legal.
for(const [id,from,to] of [[584384490,3,0],[584384498,1,2],[584384498,2,3],[584430342,0,1],[584430342,3,0]]){
  const segment=n=>g.edges.find(e=>e.id==='osm:'+id+':segment:'+n+':forward');
  const a=segment(from),b=segment(to);
  assert(a.round&&b.round&&a.b===b.a&&a.lanes>1);
  check(a,b,'van',1);
}
console.log('Narrow return, miniature ring and skewed approach sweeps',{poses});
`)(require('node:assert/strict'));
