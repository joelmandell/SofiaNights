#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {prefix,code}=require('./traffic-fixture-harness');
const schedule=['transit-calendar-data','transit-calendar'].map(n=>fs.readFileSync(path.join(__dirname,'../game/js/'+n+'.js'),'utf8')).join('\n');
const test=`
const check=(ok,message)=>{if(!ok)throw Error(message);};
const sync=(day,hour)=>TransitCalendar.sync({t:(day+hour/24-.665)*420});
const count=(kind,line)=>TransitCalendar.count(kind,line);
sync(6,12);
check(count('tram','21')===0,'Sunday tram 21');
sync(0,12);
check(count('tram','21')>0,'Monday tram 21');
check(count('bus','200')===0,'no trips');
check(count('bus','N981')===null,'unmapped coach is unknown');
check(count('bus','9')!==count('trolleybus','9'),'shared number');
const R={g:{vt:0},peds:[],nearPeds:()=>[],networkTrams:[]};
function tick(){
  Trams.update(.05);R.networkTrams=Trams.list();Drivers.update(.05,R);
}
const night=()=>Drivers.visibleBuses.filter(b=>/^N[1-4]$/.test(b.num));
tick();
check(!night().length&&!Drivers.visibleBuses.some(b=>b.num==='200'),'daytime service');
check(Trams.list().length>0,'daytime trams missing');
sync(1,2);
for(const line of ['N1','N2','N3','N4'])check(count('bus',line)===2,'previous service day '+line);
const rows=[0,1,2].map(slot=>({slot,id:String(slot)}));
const allocated=TransitCalendar.allocate(rows,[{source:'live',replacementId:'0',kind:'bus',num:'N1',lineKnown:true}],()=> 'bus',()=> 'N1',b=>b.slot);
check(allocated.size===1&&allocated.has(rows[1]),'live vehicle not deducted');
for(let i=0;i<5;i++)tick();
check(night().length>0&&night().length<=8,'night dispatch');
const bus=night()[0],tr=Trams.__fleet().find(t=>!t.parked&&t.finishing);
check(tr&&bus,'missing transition actors');
tr.s=tr.path.endS;tr.dir=1;tr.dwell=0;
tick();
check(tr.parked,'tram retirement');
sync(1,12);tick();
check(bus.finishing&&!bus.retired,'vehicle removed in flight');
console.log('Transit calendar passed',night().length);
`;
new Function(prefix+schedule+'\n'+code+test)();
