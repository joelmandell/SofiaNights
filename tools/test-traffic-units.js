#!/usr/bin/env node
'use strict';

const {prefix,code}=require('./traffic-fixture-harness');
const fixture=String.raw`
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const game=new Game(),turnTime=game.t;
assert(WorldScale.metresPerTile===25,'geographic scale must remain 25 metres per tile');
assert(WorldScale.toMetres(4)===100&&WorldScale.toTiles(100)===4,'tile/metre conversion is not inverse');
const bus=VehicleGeometry.size('bus'),tram=VehicleGeometry.size('tram');
assert(bus.l===.34&&bus.w===.095&&tram.l===.64&&tram.w===.145,
  'vehicle collision dimensions changed; review all shared SAT/road-clearance users');
assert((game.vt===undefined||game.vt===0)&&Number.isFinite(game.t),'new game clocks are not initialized');
game.tick(.1);
assert(Math.abs(game.vt-.1)<1e-9&&game.t===turnTime,
  'visual seconds advanced the turn-owned economic/game calendar');
game.endTurn();
assert(Math.abs(game.t-turnTime-TURN_SEC)<1e-9&&game.vt===.1,
  'endTurn did not advance only the game calendar by TURN_SEC');
Drivers.build();
const identities=Drivers.identityDiagnostics();
assert(identities.nodes>0&&identities.nodesWithStableId===identities.nodes,
  'production junctions must have stable coordinate identities');
assert(identities.edges>0&&identities.edgesWithStableId===identities.edges&&identities.uniqueEdgeIds===identities.edges,
  'directed production road segments must have unique stable identities');
assert(identities.badAdjacency===0&&identities.invalidPose===0,
  'directed road edges must agree with endpoint adjacency and have finite positive geometry');
assert(identities.oneWayEdges>0&&identities.roundaboutEdges>0&&identities.weakComponents>0,
  'network audit must retain directed one-way and roundabout edge evidence');
const renderFixture={g:game,peds:[],nearPeds:()=>[],networkTrams:[]};
Drivers.__updateBuses(.05,renderFixture);
const busRows=Drivers.buses;
assert(busRows.length>0&&busRows.every(row=>Number.isFinite(row.v)&&row.v>0&&row.v<2),
  'simulated transit speed must be represented in tiles per simulation second');
const busMetresPerSecond=WorldScale.toMetres(busRows[0].v);
assert(busMetresPerSecond>0&&busMetresPerSecond<50,
  'bus tile/s to m/s conversion escaped the supported plausibility bounds');
return {metresPerTile:WorldScale.metresPerTile,tileMetreRoundTrip:true,networkIdentityCounts:identities,
  vehicleHalfExtents:{bus:{length:bus.l,width:bus.w},tram:{length:tram.l,width:tram.w}},
  visualSeconds:game.vt,gameCalendarSeconds:game.t-turnTime,turnSeconds:TURN_SEC,
  busSpeedTilesPerSecond:busRows[0].v,busSpeedMetresPerSecond:busMetresPerSecond};
`;
const result=new Function(prefix+code+fixture)();
console.log('Traffic coordinate/time unit contract passed:',JSON.stringify(result));
