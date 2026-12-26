'use strict';
const assert=require('node:assert/strict');
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
Drivers.update(.001,null);
Drivers.fleet.length=0;
const b=Drivers.buses.find(b=>b.r.stops.some(st=>st.s>.5&&st.s<b.r.len-1));
Drivers.buses.splice(0,Infinity,b);
const stop=b.r.stops.findIndex(st=>st.s>.5&&st.s<b.r.len-1);
Object.assign(b,{stop,s:b.r.stops[stop].s,bay:.55,wait:2,doorOpen:0,retired:false,layover:0,boarders:null});
const R={nearPeds:()=>[],networkTrams:[]},start=Drivers.placeBus(b);
let opened=false;
for(let i=0;i<60;i++){
 Drivers.__tickOfflineBus(.05,R);
 opened||=b.doorOpen>.9;
 if(b.s!==b.r.stops[stop].s)break;
 assert.equal(b.bay,.55,'stationary coach shifted laterally during dwell');
 assert.deepEqual(Drivers.placeBus(b),start);
}
assert(opened);
assert.equal(b.doorOpen,0);
assert(b.s>b.r.stops[stop].s&&b.bay<.55);
`)(assert);
