#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../game/js');
const names=["util","data","geo","tramroutes","roads","streets","trams","live"];
const code=names.map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const prefix="const window={},document={};\n";
const fixtureMap="const SOFIA_TRANSIT_ROUTES={A123:{kind:'bus',num:'84'},TB99:{kind:'trolleybus',num:'9'}};\n";
const timeChecks=`
// Current reported fleet is neither retained playback nor synthetic dispatch.
{
 const t=now+1000000,sec=Math.floor(t/1000);
 SofiaLive.clearObservations();
 const pub=feed([entity('ledger-t','TM27',48,48,sec),entity('ledger-b','A123',110,50,sec),
             entity('ledger-b','A123',110,50,sec),entity('ledger-tb','TB99',49,49,sec)],sec);
 const frame=SofiaLive.parse(pub,t);
 assert(frame.publicationKind==='positions','position publication kind');
 SofiaLive.apply(frame,t);
 let report=SofiaLive.reportedFleet(t);
 assert(report.total===3&&report.inBoard===2&&report.outsideBoard===1,'reported counts mixed with presentation');
 assert(report.city.tram===1&&report.city.bus===1&&report.city.trolleybus===1,'mode counts');
 const next=SofiaLive.parse(feed([entity('ledger-t','TM27',48,48,sec+1)],sec+1),t+1000);
 SofiaLive.apply(next,t+1000);
 report=SofiaLive.reportedFleet(t+1000);
 assert(report.total===1&&report.city.bus===0&&report.city.trolleybus===0,'absent reports carried forward');
 assert(SofiaLive.reportedFleet(t+SofiaLive.MAX_AGE+2000)===null,'stale counts still current');
 const empty=SofiaLive.parse(feed([],sec+2),t+2000);
 assert(empty.publicationKind==='empty','explicit empty publication was ambiguous');
 SofiaLive.apply(empty,t+2000);
 report=SofiaLive.reportedFleet(t+2000);
 assert(report.kind==='empty'&&report.total===0&&report.inBoard===0&&report.reportedOnly,'empty count not explicit');
 // Nonempty malformed/unsupported-only data is not a valid zero.
 const unknown=SofiaLive.parse(feed([entity('ledger-metro','M1',48,48,sec+3)],sec+3),t+3000);
 assert(unknown.publicationKind==='unknown','unsupported payload presented as empty');
 SofiaLive.clearObservations();
 assert(SofiaLive.reportedFleet(t+3000)===null,'clear retained publication');
}
// Arrival estimates require a trustworthy observation clock and finite route inputs.
// A noisy speed spike must not shorten a delayed service's ETA.
for(const [kind,routeId,num] of [['bus','A123','84'],['tram','TM27','1'],['trolleybus','TB99','9']]){
 const id=kind+':speed-check',at=now+200000;
 const fix=(n,speed,tripId='same')=>{
  const observedAt=at+n*10000;
  const row={kind,id,routeId,num,lineKnown:true,x:48,y:48,bearing:90,tripId,observedAt,speed,stopped:speed===0};
  SofiaLive.apply({rows:[row],coverage:new Set([kind]),feedAt:observedAt},observedAt);
  const v=SofiaLive.sample(SofiaLive.tracks.get(id),observedAt);
  assert(v.speed===speed,'ETA changed reported speed');
  return SofiaLive.conservativeEta(4,v,0,observedAt);
 };
 assert(fix(0,1)===120,'slow first fix');
 assert(fix(1,35)===120,'single high speed shortened delayed ETA');
 assert(fix(2,1)===120,'slowdown ignored');
 assert(fix(3,5)===120&&fix(4,5)===40,'sustained recovery ignored');
 assert(fix(5,0)===null&&fix(6,5)===null&&fix(7,5)===40,'unconfirmed departure');
 assert(fix(8,1)===120&&fix(18,5)===40,'expired speed retained');
}
const etaFix={kind:'bus',source:'live',speed:5,observedAt:now};
const estimate=(d=4,v=etaFix,stops=0,t=now)=>SofiaLive.conservativeEta(d,v,stops,t);
assert(estimate()===40&&estimate(4,etaFix,2)===80,'valid ETA or dwell budget changed');
for(const stamp of [null,undefined,NaN,Infinity,-1,0,now-91000,now+30001])
  assert(estimate(4,{...etaFix,observedAt:stamp})===null,'untrustworthy observation yielded ETA');
for(const distance of [-1,NaN,Infinity,null,'4',Number.MAX_VALUE])
  assert(estimate(distance)===null,'invalid route distance yielded ETA');
for(const stops of [-1,1.5,NaN,Infinity,null,'2',Number.MAX_SAFE_INTEGER])
  assert(estimate(4,etaFix,stops)===null,'invalid stop count yielded ETA');
for(const clock of [NaN,Infinity,null])
  assert(estimate(4,etaFix,0,clock)===null,'invalid clock yielded ETA');
assert(estimate(4,null)===null,'absent observation yielded ETA');
// The Sofia wire value is km/h. Synthetic tracks in the rest of the
// fixture, and all values consumed by playback and ETA, are m/s.
for(const [raw,expected,stopped] of [[0,0,true],[2,2/3.6,true],[3,3/3.6,false],[18,5,false],[72,20,false]]){
 const p=tileToGeo(48,48);
 const fix=b(2,bytes(s(1,'speed'),b(4,bytes(b(1,s(5,'A123')),b(2,bytes(fl(1,p.lat),fl(2,p.lon),fl(5,raw))),v(5,ts)))));
 const row=SofiaLive.parse(feed([fix]),now).rows[0];
 assert(row.speed===expected&&row.stopped===stopped,'CGM speed conversion '+raw);
 if(raw===18)assert(SofiaLive.conservativeEta(4,row,0,now)===40,'ETA needs metres/second');
}
for(const value of [-1,300,NaN]){
 const p=tileToGeo(48,48);
 const fix=b(2,bytes(s(1,'speed'),b(4,bytes(b(1,s(5,'A123')),b(2,bytes(fl(1,p.lat),fl(2,p.lon),fl(5,value))),v(5,ts)))));
 const row=SofiaLive.parse(feed([fix]),now).rows[0];
 assert(row.speed===null&&!row.stopped,'bad speed became a stop');
}
const untimed=entity('no-clock','A123',48,48,null);
const newer=entity('same','A123',50,50,ts-5);
const older=entity('same','A123',49,49,ts-30);
for(const pair of [[older,newer],[newer,older]]){
  const frame=SofiaLive.parse(feed([untimed,...pair]),now);
  assert(frame.missingTimes===1&&frame.rows.length===1,'undated position accepted');
  assert(frame.rows[0].observedAt===(ts-5)*1000&&Math.abs(frame.rows[0].x-50)<.01,'duplicate displaced newer fix');
  assert(frame.receivedAt===now&&frame.feedAt===ts*1000,'receipt and header conflated');
}
const clash=entity('same','A123',52,52,ts-5);
const latest=entity('same','A123',51,51,ts);
const peer=entity('peer','A123',49,49);
const sequenced=seq=>b(2,bytes(s(1,'seq'),b(4,bytes(b(1,s(5,'A123')),
  b(2,bytes(fl(1,42.69),fl(2,23.32))),seq,v(5,ts)))));
for(const n of [0,109,0xffffffff])
  assert(SofiaLive.parse(feed([sequenced(v(3,n))]),now).rows[0].stopSequence===n,'missing stop sequence');
for(const bad of [fl(3,3),v(3,0x100000000)])
  assert(!SofiaLive.parse(feed([sequenced(bad)]),now).rows.length,'bad stop sequence accepted');
for(const pair of [[newer,clash],[clash,newer]]){
  const isolated=SofiaLive.parse(feed([...pair,peer,older]),now);
  assert(isolated.rows.length===1&&isolated.rows[0].id==='bus:peer','ambiguous equal-time fix shown');
  for(const rows of [[latest,...pair],[...pair,latest]]){
    const fixed=SofiaLive.parse(feed(rows),now);
    assert(fixed.rows.length===1&&fixed.rows[0].observedAt===ts*1000,'newest unambiguous fix lost');
  }
}
// Flipping duplicate fields must never move a vehicle or change its stop state.
for(const [level,a,bad] of [
 ['position',fl(1,42.69),fl(1,42.71)],['position',fl(2,23.32),fl(2,23.35)],
 ['position',fl(3,90),fl(3,270)],['position',fl(5,0),fl(5,12)],
 ['vehicle',v(3,2),v(3,1)],['vehicle',v(4,1),v(4,2)],['vehicle',s(7,'A'),s(7,'B')],
 ['entity',v(2,0),v(2,1)]
]){
 for(const pair of [[a,bad],[bad,a]]){
  const extra=where=>where===level?pair:[];
  const pos=bytes(...[fl(1,42.69),fl(2,23.32)].filter(q=>q[0]!==a[0]),...extra('position'));
  const vehicle=bytes(b(1,s(5,'A123')),b(2,pos),v(5,ts),...extra('vehicle'));
  const malformed=b(2,bytes(s(1,'mixed'),b(4,vehicle),...extra('entity')));
  const result=SofiaLive.parse(feed([malformed,peer]),now);
  assert(result.rows.length===1&&result.rows[0].id==='bus:peer','ambiguous '+level+' field '+(a[0]>>3));
 }
}
const conflictVehicle=id=>b(2,bytes(s(1,'shared'),b(4,bytes(b(1,s(5,'A123')),
  b(2,bytes(fl(1,42.69),fl(2,23.32))),v(5,ts),b(8,s(1,id))))));
const mixedIds=SofiaLive.parse(feed([conflictVehicle('one'),peer,conflictVehicle('two')]),now);
assert(mixedIds.rows.length===1&&mixedIds.rows[0].id==='bus:peer','duplicate entity produced two vehicles');
for(const id of ['  ','bad\\x00id','bad\\nid'])
  assert(!SofiaLive.parse(feed([conflictVehicle(id)]),now).rows.length,'bad ID admitted');
SofiaLive.apply(SofiaLive.parse(feed([peer]),now),now);
for(const pair of [[entity('same','A123',50,50),entity('same','TB99',50,50)],
                   [entity('same','TB99',50,50),entity('same','A123',50,50)]])
  assert(!SofiaLive.parse(feed(pair),now).rows.length,'one entity appeared in two modes');
const beforeTracks=SofiaLive.tracks,beforeFrame=SofiaLive.pendingSnapshot;
assert(beforeTracks.has('bus:peer'),'no prior track for corruption test');
SofiaLive.pending='ambiguous';
SofiaLive.deliver('ambiguous',feed([newer,clash]));
assert(SofiaLive.error&&SofiaLive.tracks.has('bus:peer')&&SofiaLive.tracks===beforeTracks&&SofiaLive.pendingSnapshot===beforeFrame,
  'conflicting snapshot replaced usable data');
const noHeaderTime=SofiaLive.parse(bytes(b(1,s(1,'2.0')),newer),now);
assert(noHeaderTime.feedAt===null,'invented publication timestamp');
SofiaLive.apply(noHeaderTime,now+1000);
assert(SofiaLive.at===now&&SofiaLive.fresh(now+1000),'commit time replaced receipt');
assert(!SofiaLive.fresh(now+SofiaLive.MAX_AGE+1),'receipt expiry ignored');
const service=(direction,relation=0,date='20261212',at=ts)=>{
  const trip=bytes(s(1,'run'),s(2,'25:02:00'),s(3,date),v(4,relation),s(5,'A123'),v(6,direction));
  if(relation)return b(2,bytes(s(1,'notice'),b(3,bytes(b(1,trip),v(4,at)))));
  const pt=tileToGeo(48,48);
  return b(2,bytes(s(1,'coach'),b(4,bytes(b(1,trip),b(2,bytes(fl(1,pt.lat),fl(2,pt.lon),fl(3,90))),v(5,at)))));
};
const coach=service(0),sibling=entity('sibling','A123',51,51);
const parseRows=rows=>SofiaLive.parse(feed(rows),now);
assert(!parseRows([service(2)]).rows.length,'invalid direction accepted');
for(const relation of [3,7]){
  assert(parseRows([coach,service(2,relation)]).rows.length===1,'invalid direction cancelled service');
  assert(parseRows([coach,service(0,relation,'20261212',0)]).rows.length===1,'invalid timestamp cancelled service');
  // Exact numeric values with incompatible protobuf wire types are still corrupt.
  const doubleTime=new Uint8Array(8);
  new DataView(doubleTime.buffer).setFloat64(0,ts,true);
  for(const [rel,dir,time] of [
    [fl(4,relation),v(6,0),v(4,ts)],
    [v(4,relation),fl(6,0),v(4,ts)],
    [v(4,relation),v(6,0),bytes(33,doubleTime)]
  ]){
    const malformed=b(2,bytes(s(1,'notice'),b(3,bytes(b(1,bytes(s(1,'run'),rel,dir)),time))));
    const frame=parseRows([coach,malformed]);
    assert(frame.rows.length===1&&!frame.cancellations.size,'wrong wire type cancelled service');
  }
  const cancel=service(0,relation);
  for(const rows of [[cancel,coach,sibling],[coach,sibling,cancel]]){
    const frame=parseRows(rows);
    assert(frame.rows.length===1&&frame.rows[0].id==='bus:sibling','trip notice removed wrong coach');
  }
  for(const other of [service(1,relation),service(0,relation,'20261213'),service(0,relation,'20261212',ts-1)])
    assert(parseRows([coach,other]).rows.length===1,'unrelated cancellation erased current journey');
}
SofiaLive.tracks.clear();SofiaLive.handoffs.clear();
SofiaLive.apply(parseRows([coach,sibling]),now);
assert(SofiaLive.tracks.get('bus:coach').row.directionId===0,'direction zero lost');
const notice=parseRows([service(0,3)]);
assert(SofiaLive.stage(notice,now+10)&&SofiaLive.commitPending(now+20),'cancellation was not committed');
assert(!SofiaLive.tracks.has('bus:coach')&&SofiaLive.tracks.has('bus:sibling'),'standalone cancellation removed wrong coach');
assert(SofiaLive.at===now,'notice renewed unrelated fixes');
SofiaLive.apply(parseRows([coach,sibling]),now);
assert(!SofiaLive.tracks.has('bus:coach'),'replayed fix restored cancelled journey');
for(const frames of [[notice,parseRows([coach,sibling])],[parseRows([coach,sibling]),notice]]){
  SofiaLive.tracks.clear();SofiaLive.notices.clear();
  for(const frame of frames)assert(SofiaLive.stage(frame,now),'frame rejected');
  SofiaLive.commitPending(now);
  assert(!SofiaLive.tracks.has('bus:coach')&&SofiaLive.tracks.has('bus:sibling'),'pending notice lost positions');
}
SofiaLive.notices.clear();
SofiaLive.apply(parseRows([coach,sibling]),now);
SofiaLive.apply(parseRows([service(0,7),sibling]),now);
assert(!SofiaLive.tracks.has('bus:coach'),'partial snapshot retained cancelled coach');
SofiaLive.notices.clear();
SofiaLive.apply(parseRows([coach]),now);
SofiaLive.apply(parseRows([service(1,0,'20261212',ts+1)]),now+1000);
assert(SofiaLive.tracks.get('bus:coach').hold,'direction change interpolated as same journey');
`;
const routeChecks=`
// Two credible shapes share both endpoints but travel on opposite sides
// of a junction. Never pick an arbitrary branch or chord, even under .55 tile.
const branchPath=sign=>{
 const pts=[[10,10],[10.06,10],[10.2,10+sign*.16],[10.34,10],[10.4,10],[11,10]],cum=[0];
 for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 return {pts,cum,len:cum[cum.length-1]};
};
const north=branchPath(-1),south=branchPath(1);
const savedPaths=SofiaLive.routePaths;
const branchRow=(x,y,t,bearing=90)=>({kind:'tram',id:'tram:branch-fixture',routeId:'fixture',num:'fixture',lineKnown:true,
 tripId:'branch-trip',x,y,bearing,speed:3,observedAt:t,source:'live'});
const origin=branchRow(10,10,now),destination=branchRow(10.4,10,now+10000);
for(const paths of [[north,south],[south,north]]){
 SofiaLive.routePaths=()=>paths;
 const diagnostic={};
 assert(SofiaLive.match(origin,destination,diagnostic)===null&&diagnostic.ambiguous,'ambiguous branch selected by input order');
 SofiaLive.tracks.clear();SofiaLive.handoffs.clear();
 const frame=row=>({rows:[row],coverage:new Set(['tram']),feedAt:row.observedAt});
 SofiaLive.apply(frame(origin),origin.observedAt);
 SofiaLive.apply(frame(destination),destination.observedAt);
 const track=SofiaLive.tracks.get(origin.id),held=SofiaLive.sample(track,now+20000);
 assert(track.hold&&held.transitionBlocked&&Math.abs(held.x-10)<.001,'short ambiguous branch used chord or endpoint');
 const counts=SofiaLive.matchDiagnostics(now+20000);
 assert(counts.ambiguous===1&&Object.values(counts).reduce((a,b)=>a+b)===1,'ambiguous fix misclassified');
 assert(SofiaLive.matchDiagnostics(destination.observedAt+SofiaLive.MAX_AGE).expired===1,'held fix did not expire');
 const fix=branchRow(10.2,9.84,now+20000,45);
 SofiaLive.apply(frame(fix),fix.observedAt);
 const recovered=SofiaLive.tracks.get(origin.id);
 assert(SofiaLive.matchDiagnostics(fix.observedAt).matched===1,'match did not recover');
 const changed={...fix,routeId:'other',observedAt:now+30000};
 SofiaLive.apply(frame(changed),changed.observedAt);
 assert(SofiaLive.matchDiagnostics(changed.observedAt).journeyChanged===1,'route change unreported');
 assert(recovered.motion&&!recovered.hold&&recovered.motion.path===north,'unique branch did not recover');
}
SofiaLive.routePaths=()=>[north,branchPath(-1)];
assert(SofiaLive.match(origin,destination)?.path===north,'duplicate shape incorrectly rejected');
SofiaLive.routePaths=savedPaths;
SofiaLive.tracks.clear();SofiaLive.handoffs.clear();
for(const num of ['9','11'])for(const kind of ['bus','trolleybus']){
  const paths=SofiaLive.routePaths({num,kind,lineKnown:true,routeId:kind+num});
  assert(paths.length===2&&paths.every(path=>SOFIA_BUS.some(r=>r.p===path.pts&&r.mode===kind&&r.n===num)),
    'cross-mode live route match '+kind+num);
}
assert(SofiaLive.routePaths({kind:'bus',num:'X50',lineKnown:true,routeId:'A249'}).length===2,'Cyrillic express match');
// Repeated unrecognized route IDs must not accumulate between feed polls.
SofiaLive.routeCache.clear();
for(let i=0;i<1000;i++)
 assert(SofiaLive.routePaths({kind:'bus',num:'A'+i,lineKnown:false,routeId:'A'+i}).length===0,'unknown route resolved');
assert(SofiaLive.routeCache.size===0,'unknown route IDs accumulated in cache');
const cacheRow=i=>({kind:'bus',num:'84',lineKnown:true,routeId:'fixture-cache-'+i});
for(let i=0;i<SofiaLive.MAX_ROUTE_CACHE;i++)
 assert(SofiaLive.routePaths(cacheRow(i)).length>0,'cache fixture missing geometry');
const firstShape=SofiaLive.routePaths(cacheRow(0));
SofiaLive.routePaths(cacheRow(SofiaLive.MAX_ROUTE_CACHE));
assert(SofiaLive.routeCache.size===SofiaLive.MAX_ROUTE_CACHE,'route cache exceeded capacity');
assert(!SofiaLive.routeCache.has('bus:fixture-cache-1'),'least recently used shape not evicted');
assert(SofiaLive.routePaths(cacheRow(0))===firstShape,'recently used shape not retained');
SofiaLive.routeCache.clear();
`;
const check="return (()=>{SofiaLive.HANDOFF_MS=0;const assert=(x,m)=>{if(!x)throw Error(m)};\nconst bytes=(...a)=>Uint8Array.from(a.flatMap(x=>Array.from(typeof x==='number'?[x]:x)));\nfunction vi(n){const a=[];while(n>=128){a.push(n%128+128);n=Math.floor(n/128);}a.push(n);return a;}\nfunction v(f,n){return bytes(vi(f*8),vi(n));}\nfunction b(f,data){return bytes(vi(f*8+2),vi(data.length),data);}\nfunction s(f,str){return b(f,Array.from(str,c=>c.charCodeAt(0)));}\nfunction fl(f,n){const q=new Uint8Array(4);new DataView(q.buffer).setFloat32(0,n,true);return bytes(vi(f*8+5),q);}\nconst now=Date.now(),ts=Math.floor(now/1000);\nfunction entity(id,rid,x,y,stamp=ts,bearing=90){\n  const p=tileToGeo(x,y);\n  const position=bytes(fl(1,p.lat),fl(2,p.lon),...(bearing===null?[]:[fl(3,bearing)]),fl(5,5));\n  return b(2,bytes(s(1,'entity-'+id),b(4,bytes(b(1,bytes(s(1,'trip-'+id),s(5,rid))),b(2,position),stamp===null?[]:v(5,stamp),b(8,s(1,id))))));\n}\nfunction feed(rows,stamp=ts){return bytes(b(1,bytes(s(1,'2.0'),v(3,stamp))),...rows);}\nconst raw=feed([entity('t1','TM27',48,48),entity('b1','A123',49,49),entity('b1','A123',49,49),entity('tb','TB99',50,50),entity('out','A123',110,50),entity('old','A123',48,48,ts-120),entity('metro','M1',48,48)]);\nconst p=SofiaLive.parse(raw,now);\nassert(p.rows.length===4,'dedup/stale/mode filter '+p.rows.length);\nassert(p.rows.find(r=>r.id==='tram:t1').num==='1','internal tram ID not resolved');\nassert(p.rows.find(r=>r.id==='bus:b1').num==='84','static bus ID not resolved');\nassert(p.rows.find(r=>r.id==='trolleybus:tb').num==='9','static trolleybus ID not resolved');\nassert(SofiaLive.mode('A98765').lineKnown===false,'guessed unknown line number');\nSofiaLive.apply(p,now);\nassert(SofiaLive.list(undefined,now).length===3,'off-board vehicle visible');\nassert(SofiaLive.covered('bus',now)&&SofiaLive.covered('tram',now),'coverage missing');\nassert(SofiaLive.list('bus',now)[0].dx>.99,'east bearing wrong');\nconst partial={...p,rows:p.rows.filter(r=>r.kind!=='trolleybus'),coverage:new Set([...p.coverage].filter(k=>k!=='trolleybus'))};SofiaLive.apply(partial,now);assert(SofiaLive.status().source==='mixed'&&!SofiaLive.status().trolleybusLive,'uncovered trolleybus simulation mislabeled fully live');SofiaLive.apply(p,now);assert(SofiaLive.status().source==='mixed','unrepresented live-mode routes mislabeled fully live');\nconst updated=SofiaLive.parse(feed([entity('t1','TM27',48.2,48,ts+1),entity('b1','A123',49.2,49,ts+1),entity('tb','TB99',50,50,ts+1,null)]),now+1000);\nSofiaLive.apply(updated,now+1000);\nconst before=SofiaLive.list('bus',now+1000)[0],after=SofiaLive.list('bus',now+40000)[0];\nassert(Math.abs(before.x-49)<.03&&after.x===before.x&&after.transitionBlocked&&Math.abs(after.reportedX-49.2)<.03,'off-route short fix crossed an unmapped block');\nassert(SofiaLive.conservativeEta(4,{kind:'bus',speed:30,observedAt:now},1,now)>=60,'optimistic ETA');\nlet invalid=false;try{SofiaLive.parse(feed([entity('x','A123',48,48)],ts-120),now)}catch(e){invalid=true;}\nassert(invalid,'stale header accepted');\ninvalid=false;try{PB.decode(Uint8Array.from([10,99,1]))}catch(e){invalid=true;}assert(invalid,'truncated protobuf accepted');\nassert(!SofiaLive.covered('bus',now+120000)&&SofiaLive.list(undefined,now+120000).length===0,'stale positions kept');\nconst etaMeta={kind:'bus',routeId:'A123',num:'84',lineKnown:true};const etaPath=SofiaLive.routePaths(etaMeta).find(q=>q.len>5);assert(etaPath,'no delayed-route ETA fixture');const start84=SofiaLive.point(etaPath,.5,1),end84=SofiaLive.point(etaPath,.7,1);\nfor(const [pt,at] of [[start84,ts],[end84,ts+1]]){\n const row=entity('on-84','A123',pt.x,pt.y,at,pt.bearing);\n SofiaLive.apply(SofiaLive.parse(feed([row],at),at*1000),at*1000);\n}\nconst on84=t=>SofiaLive.list('bus',ts*1000+t).find(r=>r.id==='bus:on-84');\nconst from84=on84(1000),to84=on84(40000);\nassert(Math.hypot(from84.x-start84.x,from84.y-start84.y)<.03&&Math.hypot(to84.x-end84.x,to84.y-end84.y)<.03,'interpolation does not converge to GPS');\nconst etaS=Math.min(.5,etaPath.len-4),etaS2=etaS+3.5,etaP1=SofiaLive.point(etaPath,etaS,1),etaP2=SofiaLive.point(etaPath,etaS2,1),etaId='bus:delayed-eta',etaT=now-60000;const etaRow=(p,at)=>({...etaMeta,id:etaId,tripId:'delayed-trip',x:p.x,y:p.y,bearing:p.bearing,speed:3,stopped:false,observedAt:at,source:'live'});SofiaLive.apply({rows:[etaRow(etaP1,etaT)],coverage:new Set(['bus']),feedAt:etaT},etaT);SofiaLive.apply({rows:[etaRow(etaP2,etaT+60000)],coverage:new Set(['bus']),feedAt:etaT+60000},etaT+60000);const etaTrack=SofiaLive.tracks.get(etaId);assert(etaTrack.motion&&etaTrack.duration>=60000,'60-second observation gap was compressed');const etaMid=SofiaLive.list('bus',etaT+95000).find(q=>q.id===etaId);assert(etaMid&&Math.hypot(etaMid.x-etaP2.x,etaMid.y-etaP2.y)>.8,'delayed bus reached its new fix before the source observation interval elapsed');const etaArrived=SofiaLive.list('bus',etaT+120000).find(q=>q.id===etaId);assert(etaArrived&&Math.hypot(etaArrived.x-etaP2.x,etaArrived.y-etaP2.y)<.01,'delayed bus failed to converge by the bounded playback horizon');const originalRoutePaths=SofiaLive.routePaths,syntheticPath={pts:[[0,0],[40,0]],cum:[0,40],len:40},longMeta={kind:'bus',routeId:'A123',num:'84',lineKnown:true},longId='bus:long-jump',longT=now-60000;SofiaLive.routePaths=()=>[syntheticPath];const longRow=(x,at)=>({...longMeta,id:longId,tripId:'long-trip',x,y:0,bearing:90,speed:3,stopped:false,observedAt:at,source:'live'});SofiaLive.apply({rows:[longRow(1,longT)],coverage:new Set(['bus']),feedAt:longT},longT);SofiaLive.apply({rows:[longRow(35,longT+60000)],coverage:new Set(['bus']),feedAt:longT+60000},longT+60000);const longTrack=SofiaLive.tracks.get(longId);assert(!longTrack.motion&&longTrack.hold&&longTrack.duration===SofiaLive.MAX_AGE,'unsupported >90-second jump was not held within the feed-age bound');assert(Math.hypot(SofiaLive.list('bus',longT+105000).find(q=>q.id===longId).x-1,0)<.01&&Math.hypot(SofiaLive.list('bus',longT+149999).find(q=>q.id===longId).x-1,0)<.01,'unmatched long jump moved before its conservative hold completed');const longHeld=SofiaLive.list('bus',longT+149999).find(q=>q.id===longId);assert(longHeld&&Math.abs(longHeld.x-1)<.01,'unmatched long jump moved before the bounded hold completed');assert(!SofiaLive.covered('bus',longT+150001)&&SofiaLive.list('bus',longT+150001).length===0,'long held jump remained live beyond source freshness');SofiaLive.routePaths=originalRoutePaths;\n"+routeChecks+timeChecks+"return {decoded:p.rows.length,inBoard:3,routeNumbers:p.rows.map(r=>r.num),staleRejected:invalid};})();";
console.log('Live transport fixture passed:',new Function(prefix+fixtureMap+code+'\n'+check)());
if(process.argv.includes('--live')){
  (async()=>{
    const index=fs.readFileSync(path.join(root,'transit-routes-data.js'),'utf8');
    const parse=new Function(prefix+index+code+`
      return buf=>{
        const s=SofiaLive.parse(buf);
        const counts=rows=>Object.fromEntries(['tram','bus','trolleybus'].map(k=>[k,rows.filter(v=>v.kind===k).length]));
        // Raw coverage is independent of the display handoff and clearance.
        return {total:s.rows.length,known:s.rows.filter(v=>v.lineKnown).length,
          receivedAt:s.receivedAt,feedAt:s.feedAt,byMode:counts(s.rows),
          inBoard:counts(s.rows.filter(v=>v.x>=0&&v.x<GRID&&v.y>=0&&v.y<GRID))};
      };`)();
    const res=await fetch('https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions',{signal:AbortSignal.timeout(18000)});
    if(!res.ok)throw Error('HTTP '+res.status);
    const report=parse(new Uint8Array(await res.arrayBuffer()));
    if(!report.total)throw Error('no recognised fresh surface vehicles');
    console.log('Official Sofia GTFS-RT smoke:',JSON.stringify(report));
  })().catch(e=>{console.error('Live feed smoke failed:',e.message);process.exitCode=1;});
}
