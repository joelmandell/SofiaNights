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
const through=Drivers.buses.filter(b=>!b.r.stops.length&&count(b.kind,b.num)===null);
check(through.some(b=>b.num==='N981')&&through.some(b=>b.num==='N982'),'through routes missing');
const parked=()=>through.every(b=>b.finishing&&b.retired&&!Drivers.visibleBuses.includes(b));
check(parked(),'unmapped coaches dispatched during daytime');
check(Trams.list().length>0,'daytime trams missing');
sync(1,2);
for(const line of ['N1','N2','N3','N4'])check(count('bus',line)===2,'previous service day '+line);
const rows=[0,1,2].map(slot=>({slot,id:String(slot)}));
const allocated=TransitCalendar.allocate(rows,[{source:'live',replacementId:'0',kind:'bus',num:'N1',lineKnown:true}],()=> 'bus',()=> 'N1',b=>b.slot);
check(allocated.size===1&&allocated.has(rows[1]),'live vehicle not deducted');
for(let i=0;i<5;i++)tick();
check(parked(),'unmapped coaches dispatched as city night buses');
check(night().length>0&&night().length<=8,'night dispatch');
const bus=night()[0],tr=Trams.__fleet().find(t=>!t.parked&&t.finishing);
check(tr&&bus,'missing transition actors');
tr.s=tr.path.endS;tr.dir=1;tr.dwell=0;
tick();
check(tr.parked,'tram retirement');
const waiting={transitPlan:{vehicleId:bus.id,errandTarget:{x:12,y:14}},transitLeg:'waiting',state:'routineWait'};
const boarding={boarding:true,transitPlan:{vehicleId:bus.id}};
R.peds.push(waiting,boarding);
sync(1,12);tick();
check(waiting.transitPlan.cancelled&&!boarding.transitPlan.cancelled,'withdrawal did not distinguish waiting from boarding');
const renderer=Object.create(Renderer.prototype);
renderer.syncCitizenRoutine=()=>false;
renderer.moveTo=()=>4;
renderer.updatePedCore(waiting,.05);
check(waiting.state==='walk'&&!waiting.transitPlan&&waiting.tx===12&&waiting.ty===14,'waiting rider lost errand');
check(bus.finishing&&!bus.retired,'vehicle removed in flight');
console.log('Transit calendar passed',night().length);
`;
new Function(prefix+schedule+'\n'+code+test)();

// Both offline slots exist for the long Eagles' Bridge crossing, but
// the Monday timetable only permits one coach at 10 and none at noon.
for(const [hour,expected] of [[10,1],[12,0]]){
 new Function('hour','expected',prefix+schedule+'\n'+code+`
 TransitCalendar.sync({t:(hour/24-.665)*420});
 Drivers.update(.001,null);
 const active=Drivers.visibleBuses.filter(b=>b.num==='75');
 if(TransitCalendar.count('bus','75')!==expected||active.length!==expected)
   throw Error('Eagles Bridge schedule mismatch at '+hour);
 `)(hour,expected);
}
