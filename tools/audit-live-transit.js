'use strict';
// Pass unmodified vehicle-positions protobuf captures. Preserve receive mtimes.
// Only emit aggregate coverage and residuals, never individual identifiers.
const fs=require('node:fs'),vm=require('node:vm');
const files=process.argv.slice(2).map(file=>({file,time:fs.statSync(file).mtimeMs})).sort((a,b)=>a.time-b.time);
if(!files.length)throw Error('Usage: node tools/audit-live-transit.js captures/*.pb');
const source=['util','data','geo','tramroutes','transit-routes-data','roads','streets','trams','live']
  .map(name=>fs.readFileSync(require.resolve('../game/js/'+name+'.js'),'utf8')).join('\n');
const {live,size,metres}=vm.runInNewContext(source+'\n;({live:SofiaLive,size:GRID,metres:WorldScale.toMetres(1)})',
  {window:{},document:{},Uint8Array,TextDecoder});
const result={frames:files.length,accepted:0,missingBearing:0,inBoard:0,pairs:0,matched:0,continuous:0};
const lines=new Set(),ages=[],errors=[];
const byMode={};
const boardFrames=[];
let previous=new Map();
for(const {file,time} of files){
  const frame=live.parse(new Uint8Array(fs.readFileSync(file)),time);
  const next=new Map(),board={bus:0,trolleybus:0,tram:0};
  boardFrames.push(board);
  if(frame.feedAt)ages.push(time-frame.feedAt);
  for(const row of frame.rows){
    result.accepted++;
    lines.add(row.kind+' '+row.num);
    if(row.bearing===null)result.missingBearing++;
    if(row.x<0||row.y<0||row.x>=size||row.y>=size)continue;
    result.inBoard++;
    board[row.kind]++;
    const mode=byMode[row.kind]??={observations:0,known:0,withShape:0,withTrip:0,pairs:0,matched:0};
    mode.observations++;
    if(row.lineKnown)mode.known++;
    if(live.routePaths(row).length)mode.withShape++;
    if(row.tripId)mode.withTrip++;
    if(!row.tripId)continue;
    const key=JSON.stringify([row.id,row.routeId,row.tripId]);
    const prior=previous.get(key),entry={row};
    next.set(key,entry);
    if(!prior)continue;
    const dt=row.observedAt-prior.row.observedAt;
    if(dt<=0||dt>live.MAX_AGE)continue;
    result.pairs++;mode.pairs++;
    entry.dt=dt;
    const match=entry.match=live.match(prior.row,row);
    if(!match)continue;
    result.matched++;mode.matched++;
    const before=prior.match;
    if(!before||before.path!==match.path||before.dir!==match.dir||Math.abs(before.b-match.a)>.025)continue;
    result.continuous++;
    // Hold out the middle fix from constant-speed interpolation of chainage.
    const expected=before.a+(match.b-before.a)*prior.dt/(prior.dt+dt);
    errors.push(Math.abs(expected-match.a)*metres);
  }
  previous=next;
}
console.log({...result,boardFrames,byMode,lines:[...lines].sort(),headerAgeMs:ages.length?[Math.min(...ages),Math.max(...ages)].map(Math.round):null,
  meanAbsoluteInterpolationResidualMetres:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null});
