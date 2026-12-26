'use strict';
const {prefix,code}=require('./traffic-fixture-harness');
new Function('assert',prefix+code+`
for(let season=0;season<4;season++){
  const weights=OFFLINE_WEATHER_WEIGHTS[season];
  assert.equal(Object.values(weights).reduce((a,b)=>a+b),100);
  const seen=new Set();
  for(let turn=3;turn<=3000;turn+=3){
    const kind=offlineWeatherAt(0x12345678,turn,season);
    assert(LIVE_WEATHER_KINDS.has(kind));
    seen.add(kind);
  }
  assert.deepEqual(seen,new Set(Object.keys(weights)));
  assert.equal(seen.has('snow'),season===3);
}
const g=new Game();
g.weatherSeed=1234;
g.followSofiaWeather=false;
for(let season=0;season<4;season++){
  g.turn=2;
  g.t=(season+1)*1200-TURN_SEC;
  g.weather='clear';
  g.save();
  const copy=new Game();
  assert(copy.load());
  const expected=offlineWeatherAt(1234,3,(season+1)%4);
  assert.equal(g.endTurn().weather,expected);
  for(let i=0;i<111;i++)Math.random();
  assert.equal(copy.endTurn().weather,expected);
  assert.equal(copy.endTurn().weather,null);
  assert.equal(copy.weather,expected);
}
`)(require('node:assert/strict'));
