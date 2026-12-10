'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.SOFIA_GAME_ROOT||path.join(__dirname,'../game');
const source=fs.readFileSync(path.join(root,'js/render3d.js'),'utf8');
const need=(ok,msg)=>{if(!ok)throw new Error(msg);};
const sortSource=source.match(/function sortFadeActors\(items\)\{[^}]+\}/)?.[0];
need(sortSource,'fade sort helper missing');
const sort=new Function(`return (${sortSource})`)();
const signalStart=source.indexOf('function signals()'),signalEnd=source.indexOf('function stopDecals()',signalStart);
const signals=source.slice(signalStart,signalEnd);
need(/const eyeDistance=pose\?Math\.hypot\(h\.x-pose\.x,h\.y-pose\.y\):Infinity/.test(signals),'signal opacity lost camera-eye distance');
need(/const sortDistance=Math\.hypot\(h\.x-cam\.tx,h\.y-cam\.tz\)/.test(signals),'signal fade sort key is not camera-target distance');
need(/fadeItems\.push\(\{start,n:fadeV\.length-start,distance:sortDistance/.test(signals),'signal fade item does not use shared sort key');
need(/distance:Math\.hypot\(p\.x-cam\.tx,p\.y-cam\.tz\)/.test(source),'road actor sort key no longer uses camera-target distance');
need(/distance:Math\.hypot\(t\.x-cam\.tx,t\.y-cam\.tz\)/.test(source),'tram sort key no longer uses camera-target distance');

// A bus center 0.3 tiles from the pole lies within the bus's long footprint.
// The player is at the origin and looks one tile forward: mixing eye distance
// (.4) with target distance (1.1) would reverse the intended far-to-near order.
const player={x:0,y:0},target={x:0,y:1};
const signal={kind:'signal',x:0,y:-.4};
const bus={kind:'bus',x:0,y:-.1};
const eyeDistance=Math.hypot(signal.x-player.x,signal.y-player.y);
const signalKey=Math.hypot(signal.x-target.x,signal.y-target.y);
const busKey=Math.hypot(bus.x-target.x,bus.y-target.y);
assert.equal(eyeDistance,.4);assert.equal(signalKey,1.4);assert.equal(busKey,1.1);
const mixed=sort([{...signal,distance:eyeDistance},{...bus,distance:busKey}]).map(q=>q.kind);
const shared=sort([{...signal,distance:signalKey},{...bus,distance:busKey}]).map(q=>q.kind);
assert.deepEqual(mixed,['bus','signal'],'fixture should reproduce the mixed-reference ordering defect');
assert.deepEqual(shared,['signal','bus'],'common target distance must draw farther housing before the overlapping bus');
console.log('Signal/vehicle fade ordering contract passed: eye distance controls opacity, shared camera-target distance controls sort, overlapping signal housing sorts behind the nearer bus.');
