'use strict';
// The offline clock follows Game.dayTime. Day zero is Monday. Use actual
// service exceptions through the published year, then repeat a reference
// week with the same weekdays. Live observations keep their own timebase.
const TransitCalendar=(()=>{
  const data=SOFIA_TRANSIT_CALENDAR;
  const monday=(8-new Date(data.first+'T00:00:00Z').getUTCDay())%7;
  let stamp=-1,day=0,minute=0,anchor=-1,elapsed=0;
  const targets=new Map();
  function sync(game,dt=0){
    const time=game.t/420+.665;
    const turnMinute=Math.floor(time*1440+1e-8);
    // Share one physical clock between both fleets. A turn resets the
    // service anchor. Paused time never advances a timetable or the economy.
    if(anchor!==turnMinute){anchor=turnMinute;elapsed=0;}
    else if(Number.isFinite(dt))elapsed+=Math.min(.1,Math.max(0,dt));
    const next=anchor+Math.floor((elapsed+1e-8)/60);
    if(next===stamp)return;
    stamp=next;day=Math.floor(stamp/1440);minute=stamp%1440;
    targets.clear();
  }
  function count(kind,num){
    const key=kind+':'+num;
    if(stamp<0||!Object.hasOwn(data.lines,key))return null;
    if(targets.has(key))return targets.get(key);
    const ids=data.lines[key];
    let n=0;
    for(let back=0;back<=1;back++){
      const index=monday+day-back;
      const pattern=data.patterns[ids[index]??ids[monday+((day-back)%7+7)%7]];
      const at=minute+back*1440;
      for(let i=0;i<pattern.length&&pattern[i]<=at;i+=2)if(at<pattern[i+1])n++;
    }
    targets.set(key,n);
    return n;
  }
  // Prefer one vehicle per directional run before filling second slots.
  function allocate(rows,observed,kindOf,numOf,slotOf){
    const remaining=new Map(),wanted=new Set(),replaced=new Set();
    function line(kind,num){
      const key=kind+':'+num;
      if(!remaining.has(key))remaining.set(key,count(kind,num)??Infinity);
      return key;
    }
    for(const v of observed){
      if(!v.lineKnown||v.source!=='live')continue;
      if(v.replacementId!=null)replaced.add(v.replacementId);
      const key=line(v.kind||'tram',v.num);
      remaining.set(key,remaining.get(key)-1);
    }
    for(const row of rows.slice().sort((a,b)=>slotOf(a)-slotOf(b))){
      if(replaced.has(row.id))continue;
      const key=line(kindOf(row),numOf(row));
      if(remaining.get(key)>0){
        wanted.add(row);
        remaining.set(key,remaining.get(key)-1);
      }
    }
    return wanted;
  }
  return {sync,count,allocate,get stamp(){return stamp;},get second(){return Math.max(0,elapsed-(stamp-anchor)*60);}};
})();
