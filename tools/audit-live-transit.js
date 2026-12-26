'use strict';
// Pass unmodified vehicle-positions protobuf captures. Preserve receive mtimes.
// Only emit aggregate coverage and residuals, never individual identifiers.
const fs=require('node:fs'),vm=require('node:vm');
function audit(live,size,metres,frames,replay=false){
  // Replay only in a dedicated adapter instance, without the city occupancy
  // gate. This measures boundary continuity, not final on-screen admission.
  const playback={matchedStarts:0,maxJumpMetres:0,maxTurnDegrees:0};
  const progress={changed:0,previousOver:0,boundedOver:0,previousAbsoluteMetres:0,boundedAbsoluteMetres:0};
  const result={frames:0,ambiguous:0,speedRejected:0,repeated:0,incompatible:0,accepted:0,missingBearing:0,inBoard:0,pairs:0,matched:0,continuous:0};
  const lines=new Set(),ages=[],errors=[];
  const byMode={};
  const boardFrames=[];
  let previous=new Map();
  for(const {frame,time} of frames){
    result.frames++;
    const oldTracks=replay?live.tracks:null;
    if(replay){
      live.apply(frame,time);
      for(const track of live.tracks.values()){
        if(!track.motion||track.start!==time)continue;
        const a=track.from,p=live.sample(track,time);
        if(a.x<0||a.x>=size||a.y<0||a.y>=size)continue;
        playback.matchedStarts++;
        playback.maxJumpMetres=Math.max(playback.maxJumpMetres,Math.hypot(p.x-a.x,p.y-a.y)*metres);
        const turn=Math.abs(((p.bearing-a.bearing+540)%360)-180);
        playback.maxTurnDegrees=Math.max(playback.maxTurnDegrees,turn);
      }
    }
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
      const mode=byMode[row.kind]??={observations:0,known:0,withShape:0,withTrip:0,withReportedStop:0,withSpeed:0,withBearing:0,withDirection:0,ambiguous:0,pairs:0,matched:0};
      mode.observations++;
      if(live.reportedStop?.(row,time))mode.withReportedStop++;
      if(Number.isFinite(row.speed))mode.withSpeed++;
      if(Number.isFinite(row.bearing))mode.withBearing++;
      if(Number.isInteger(row.directionId))mode.withDirection++;
      if(row.lineKnown)mode.known++;
      if(live.routePaths(row).length)mode.withShape++;
      if(row.tripId)mode.withTrip++;
      if(!row.tripId)continue;
      const key=JSON.stringify([row.id,row.routeId,row.tripId]);
      const prior=previous.get(key),entry={row};
      next.set(key,entry);
      const track=replay&&live.tracks.get(row.id);
      if(track?.motion?.progressSpeed&&track.start===time&&!row.stopped&&track.row.etaSpeed>0){
        const cap=row.kind==='tram'?6:5;
        const baseline=Math.min(cap,row.speed,oldTracks.get(row.id)?.row.speed);
        const bounded=Math.min(cap,track.row.etaSpeed);
        if(baseline>bounded)entry.forecast={baseline,bounded,path:track.motion.path};
      }
      if(!prior)continue;
      if(!live.compatibleJourney(prior.row,row)){result.incompatible++;continue;}
      const dt=row.observedAt-prior.row.observedAt;
      // A republished fix is not another sample or a break in the trip.
      if(dt<=0){
        if(dt===0)result.repeated++;
        next.set(key,prior);
        continue;
      }
      if(dt>live.MAX_AGE)continue;
      result.pairs++;mode.pairs++;
      entry.dt=dt;
      const diagnostic={};
      const match=entry.match=live.match(prior.row,row,diagnostic);
      if(diagnostic.ambiguous){mode.ambiguous++;result.ambiguous++;}
      if(!match&&diagnostic.speed&&!diagnostic.ambiguous)result.speedRejected++;
      if(!match)continue;
      result.matched++;mode.matched++;
      // Hold out the next fix to compare distance forecasts for the
      // affected samples only. This does not measure station arrivals.
      const prediction=prior.forecast;
      if(prediction&&prediction.path===match.path&&dt<=45000){
        const actual=match.distance*metres;
        const old=prediction.baseline*dt/1000-actual,bound=prediction.bounded*dt/1000-actual;
        progress.changed++;
        if(old>0)progress.previousOver++;
        if(bound>0)progress.boundedOver++;
        progress.previousAbsoluteMetres+=Math.abs(old);
        progress.boundedAbsoluteMetres+=Math.abs(bound);
      }
      const before=prior.match;
      if(!before||before.path!==match.path||before.dir!==match.dir)continue;
      // Unwrap both segments into the same lap before comparing distances.
      const shift=live.closedPath(match.path)?
        Math.round((before.b-match.a)/match.path.len)*match.path.len:0;
      if(Math.abs(before.b-match.a-shift)>.025)continue;
      result.continuous++;
      // Hold out the middle fix from constant-speed interpolation of chainage.
      const expected=before.a+(match.b+shift-before.a)*prior.dt/(prior.dt+dt);
      errors.push(Math.abs(expected-match.a-shift)*metres);
    }
    previous=next;
  }
  if(replay){
    result.playback=playback;
    result.progress=progress;
  }
  return {...result,boardFrames,byMode,lines:[...lines].sort(),headerAgeMs:ages.length?[Math.min(...ages),Math.max(...ages)].map(Math.round):null,
    meanAbsoluteInterpolationResidualMetres:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null};
}
module.exports={audit};
if(require.main===module){
  const files=process.argv.slice(2).map(file=>({file,time:fs.statSync(file).mtimeMs})).sort((a,b)=>a.time-b.time);
  if(!files.length)throw Error('Usage: node tools/audit-live-transit.js captures/*.pb');
  const source=['util','data','geo','tramroutes','transit-calendar-data','transit-routes-data','roads','streets','trams','live']
    .map(name=>fs.readFileSync(require.resolve('../game/js/'+name+'.js'),'utf8')).join('\n');
  const {live,size,metres}=vm.runInNewContext(source+'\n;({live:SofiaLive,size:GRID,metres:WorldScale.toMetres(1)})',
    {window:{},document:{},Uint8Array,TextDecoder});
  function* frames(){
    for(const {file,time} of files)yield {time,frame:live.parse(new Uint8Array(fs.readFileSync(file)),time)};
  }
  console.log(audit(live,size,metres,frames(),true));
}
