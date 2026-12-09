/* Test-only fixture, shared by Node and browser. Use real placement rules. */
function densePhase1City(g,target=80){
  g.districtIndex=DISTRICTS.length-1;
  g.level=20;g.tutorial=99;g.res={coins:100000,mats:5000,food:1000,rose:100};
  const kinds=['oldhouse','bakery','cafe','grocery','kiosk','pharmacy','townhouse','panel','modern','villa'];
  const cells=[];
  for(let y=30;y<66;y++)for(let x=30;x<66;x++)cells.push({x,y});
  cells.sort((a,b)=>Math.hypot(a.x-48,a.y-48)-Math.hypot(b.x-48,b.y-48)||a.y-b.y||a.x-b.x);
  let i=0;
  for(const p of cells){
    if(g.buildings.length>=target)break;
    const r=g.place(kinds[i%kinds.length],p.x,p.y,true,true);
    if(!r.ok)continue;
    r.b.state='idle';r.b.buildEnd=0;i++;
  }
  if(g.buildings.length<target)throw Error('dense fixture exhausted legal plots: '+g.buildings.length);
  const bakeries=g.buildings.filter(b=>b.type==='bakery');
  if(bakeries.length>=3)for(let i=0;i<3;i++)bakeries[i].variant=i;
  const production=bakeries[0];
  if(!production)throw Error('missing bakery fixture');
  production.state='done';production.builtTurn=0;
  g.recomputeCoverage();g.updateHappiness();
  return {buildings:g.buildings.length,types:new Set(g.buildings.map(b=>b.type)).size};
}
function phase1WorldSnapshot(g){
  return JSON.stringify({resources:g.res,turn:g.turn,
    buildings:g.buildings.map(b=>[b.type,b.x,b.y,b.w,b.h,b.level,b.variant,b.state,b.builtTurn]),
    road:Array.from(g.road),steps:g.steps});
}
