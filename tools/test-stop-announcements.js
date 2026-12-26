'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
const ride=fs.readFileSync(__dirname+'/../game/js/ride.js','utf8');
const names=new Function(prefix+code+`
Drivers.update(.001,null);
return new Set([...Drivers.__busRoutes(),...Trams.routes.flatMap(r=>r.paths)].flatMap(p=>p.stops.map(q=>q.n)));
`)();
const api=new Function('Drivers',ride+';return SofiaRide;')({placeBus:a=>a});
const clips=new Set();
for(const n of names){
 const q=api.sample({id:'bus',x:0,y:0,dx:1,dy:0,s:0,dir:1,r:{stops:[{s:1,n}]}},'bus');
 assert(q.nextStop&&q.nextStopEn&&Number.isInteger(q.announcement),String(n));
 clips.add(q.announcement);
 for(const lang of ['en','bg']){
  const bytes=fs.readFileSync(__dirname+'/../game/audio/stops/'+lang+'-'+q.announcement+'.ogg');
  assert.equal(bytes.toString('ascii',0,4),'OggS');
  assert(bytes.length>4096);
 }
}
assert(clips.size>=43);
console.log(names.size,'platform labels and',clips.size*2,'local announcements');
