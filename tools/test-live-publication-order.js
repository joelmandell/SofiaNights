'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game/js/live.js'),'utf8');
const t=2e12;
for(const kind of ['bus','trolleybus','tram'])for(const commit of [false,true]){
 const live=vm.runInNewContext(source+'\n;SofiaLive',{Set,clearInterval,clearTimeout,GRID:96,WorldScale:{toMetres:n=>n*25}});
 live.routePaths=()=>[{pts:[[1,10],[40,10]],cum:[0,39],len:39}];
 live.HANDOFF_MS=0;
 const row={kind,id:kind+':a',num:'1',routeId:kind+'1',tripId:'a',x:10,y:10,bearing:90,observedAt:t,speed:5};
 const frame=(feedAt,fix=row)=>({coverage:new Set([kind]),rows:[fix],feedAt,receivedAt:fix.observedAt});
 assert(live.stage(frame(t),t));
 if(commit)assert(live.commitPending(t));
 const fresh={...row,observedAt:t+1000,x:10.2};
 assert(live.stage(frame(null,fresh),t+1000));
 const stale=frame(t-1000,{...row,id:kind+':old',observedAt:t-1000});
 assert(!live.stage(stale,t+1001),'older header replaced pending untimestamped feed');
 assert(live.commitPending(t+1002));
 assert.equal(live.feedAt,null);
 assert.equal(live.at,t+1000);
 assert(!live.stage(stale,t+1003),'older header accepted after commit');
 assert.equal(live.tracks.get(row.id).row.observedAt,t+1000);
 assert(!live.tracks.has(kind+':old'));
 const notice={rows:[],coverage:new Set(),feedAt:t+2000,
   cancellations:new Map([['other',[{at:t+2000,tripId:'other'}]]])};
 assert(live.stage(frame(t+1500,fresh),t+2000));
 assert(live.stage(notice,t+2000));
 assert(!live.stage(frame(t+1600),t+2001),'merged notice lost publication order');
 assert(live.commitPending(t+2001));
 assert.equal(live.feedAt,t+1500,'notice changed position header');
 assert.equal(live.at,t+1000);
 assert(!live.stage(frame(t+1900),t+2002));
 assert(live.stage(frame(t+2000),t+2003),'same-second updates must remain eligible');
 live.stop();
 assert(live.stage(frame(t-1000),t+2004),'stopped session retained publication order');
}
