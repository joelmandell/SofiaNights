'use strict';
// Exercise the actual station siting code and both rail draw paths on
// the clipped map. The street-level carriages follow directional fits,
// so checking just the original GTFS lines misses corners and turnouts.
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const gl=require('node:fs').readFileSync(__dirname+'/../game/js/render3d.js','utf8');
function section(start,end){
  const first=gl.indexOf(start),last=gl.indexOf(end,first);
  assert(first>=0&&last>first,start);
  return gl.slice(first,last);
}
const tracks=section('  function inCity(','  // Rendered world dimensions.');
const stops=section('  const STOP = ','  function tramStops(');
new Function('assert',prefix+code+tracks+stops+`
const game=new Game(),sites=stationSites();
assert.strictEqual(stationSites(),sites);
const sources=TRAM_STOPS.filter(q=>inCity(q.x,q.y));
assert.equal(sites.length,sources.length);
assert(sites.filter(q=>!q.marker).length>=10);
const boxes=[];
for(const [i,s] of sites.entries()){
  const source=sources[i];
  assert.equal(s.n,source.n);
  assert.deepEqual(s.nums,source.nums);
  const offset=s.marker?0:STOP.in+STOP.w/2;
  const px=-s.uy*s.side,py=s.ux*s.side;
  const p={x:s.x+px*offset,y:s.y+py*offset,ang:Math.atan2(s.uy,s.ux)};
  assert(Math.hypot(source.x-p.x,source.y-p.y)<1.5,s.n+' too far from stop');
  // Include the roof overhang and sign decals in addition to the base.
  const size=s.marker?{l:.095,w:.027}:{l:.48,w:STOP.w/2+.015};
  for(const other of boxes)
    assert(!VehicleGeometry.boxesOverlap(size,p,other.size,other.p,.02),s.n+' overlaps '+other.name);
  boxes.push({p,size,name:s.n});
  for(let i=-16;i<=16;i++)for(let j=-5;j<=5;j++){
    const a=size.l*i/16,b=size.w*j/5;
    const x=p.x+s.ux*a+px*b,y=p.y+s.uy*a+py*b;
    assert(inCity(x,y)&&!StreetGeometry.carriageway(x,y),s.n+' over a road');
    assert(RailGeometry.nearest(x,y).d>=.225,s.n+' over a rail');
    const k=game.idx(Math.floor(x),Math.floor(y));
    assert(!game.occ[k]&&(game.track[k]||game.realRoad[k]),s.n+' on a building plot');
  }
}

// On Garibaldi a short fitted chord used by TM24, TM40 and TM58
// used to vanish between consecutive running rails. Check its actual
// strip centres, following the mitered normals on both ends.
const edges=RailGeometry.edges(),join=edges.find(e=>e.ka==='28419,40622'&&e.kb==='28427,40628');
assert(join&&join.len>0&&join.len<.01);
const lines=[],ribbons=[];
class Path2D{
  moveTo(x,y){this.from=[x,y];}
  lineTo(x,y){lines.push([this.from,[x,y]]);}
}
function rgb(c){return c;}
function quad(a,b,c,d,normal,color){
  if(color===TRAM_COL.rail)ribbons.push([[.5*(a[0]+d[0]),.5*(a[2]+d[2])],[.5*(b[0]+c[0]),.5*(b[2]+c[2])]]);
}
Renderer.prototype.drawRailNetwork.call({ctx:{save(){},stroke(){},restore(){}},z:1,
  worldToScreen:(x,y)=>({x,y})},{x0:28,y0:40,x1:29,y1:41});
tramTracks(28,40,29,41);
for(const side of [-1,1]){
  const offset=side*RailGeometry.GAUGE;
  const same=(p,q,n)=>Math.hypot(p[0]-q[0]-n.nx*offset,p[1]-q[1]-n.ny*offset)<1e-8;
  for(const path of [lines,ribbons])
    assert(path.some(([a,b])=>same(a,join.a,join.na)&&same(b,join.b,join.nb)),'Garibaldi rail gap');
  for(const n of [join.na,join.nb])
    assert(Math.abs(n.nx*join.nx+n.ny*join.ny-1)<1e-8,'gauge changed across the join');
}

let samples=0,worst=0;
const car=VehicleGeometry.size('tram');
for(const route of Trams.routes)for(const path of route.paths)for(const dir of [-1,1]){
  const low=path.serviceStart??path.startS;
  for(let s=low;;s=Math.min(path.endS,s+.02)){
    const q=Trams.__pointAt(path,s,dir),p={x:q.x,y:q.y,ang:Math.atan2(q.dy,q.dx)};
    const distance=RailGeometry.nearest(q.x,q.y).d;
    if(!(distance<.002))assert.fail(route.id+' off rail at '+s+' by '+distance);
    worst=Math.max(worst,distance);
    for(const box of boxes){
      if(Math.abs(p.x-box.p.x)>1.25||Math.abs(p.y-box.p.y)>1.25)continue;
      if(VehicleGeometry.boxesOverlap(box.size,box.p,car,p,.03))
        assert.fail(route.id+' at '+s+' overlaps '+box.name);
    }
    samples++;
    if(s===path.endS)break;
  }
}
assert(samples>270000);
console.log('Tram platform and gauge sweep',{sites:sites.length,platforms:sites.filter(s=>!s.marker).length,samples,worst});
`)(assert);
