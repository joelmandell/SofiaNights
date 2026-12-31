'use strict';
// A passenger car waiting on Bulgaria Blvd's 0.456-tile final link
// blocks the committed southbound Nansen turn. Stage both body classes
// before the link using the same green and downstream reservation check.
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
const g=new Game(),R={g,networkTrams:[],nearPeds:()=>[]};
Drivers.update(.001,R);
Drivers.__pauseAdmission();
Drivers.buses.length=0;
let worst=0,steps=0,cases=0;
for(const kind of ['sedan','hatch','police','van','taxi','semi'])
for(const southGoal of ['33851629','157691258'])
for(const turn of ['157691258','33851629'])
for(const offset of [.80,.72,.90]){
  g.vt=0;Drivers.build(g);Drivers.__pauseAdmission();Drivers.buses.length=0;
  const graph=Drivers.__roundTest(),find=id=>graph.edges.find(e=>e.sourceWayId===id);
  const car=(id,kind,e,next,s)=>({id,kind,e,next,goal:next.b,lane:0,off:graph.laneOffset(e,0,kind).off,
    s,chosen:true,routeEdges:[next],seed:id.length,distance:0,trip:id==='turn'?8:9,v:.6,speed:0,junctions:new Set()});
  const a=car('turn',kind,find('19790670'),find('882277033'),.11);
  const b=car('south','police',find('422219428'),find(southGoal),offset);
  a.goal=find(turn).b;a.routeEdges=[a.next,find(turn)];
  Drivers.fleet.splice(0,Infinity,a,b);Drivers.__indexVehicles();
  let elapsed=0,cleared=false,passedA=false,passedB=false,previousA=0,previousB=0;
  for(let i=0;i<640;i++){
    g.vt+=.05;Drivers.update(.05,R);steps++;elapsed+=.05;
    const p=Drivers.place(a),q=Drivers.place(b);
    assert(!Drivers.__vehicleFootprintsOverlap(a.kind,p,b.kind,q,0),'physical overlap');
    assert(Drivers.fleet.includes(a)&&Drivers.fleet.includes(b),'a trip disappeared before clearing');
    assert.equal(a.id,'turn');assert.equal(b.id,'south');
    assert(a.distance>=previousA&&b.distance>=previousB,'distance reversed');
    previousA=a.distance;previousB=b.distance;
    passedA ||= a.e===find(turn);passedB ||= b.e===find(southGoal);
    worst=Math.max(worst,a.stuck||0,b.stuck||0);
    if(!['19790670','882277033'].includes(a.e.sourceWayId)&&b.e.sourceWayId!=='422219428'&&
       !a.junctions.has('234800,915000')&&!b.junctions.has('234800,915000')){
      cleared=true;break;
    }
  }
  assert(cleared,'crossing not cleared within two signal cycles: '+[kind,southGoal,turn,offset,elapsed]);
  assert(passedA&&passedB,'intended receiving lanes were not reached');
  cases++;
}
console.log('Nansen/Bulgaria genuine two-car crossing clearance', {cases,steps,worst});
`)(require('node:assert/strict'));
