# AGENTS.md — SofiaNights architecture and engineering contract

Read before editing. This is the repository-wide contract for maintainers and
coding agents. It defines what SofiaNights is, what each subsystem owns, and what
must be tested before a change ships.

**Branch baseline:** the street/traffic architecture repair in PR #1
(`fix/3d-street-geometry`), including the first-person walking camera.
**Current** describes code on that branch. **Target** describes improvements
still to implement, not an existing API or a released feature. The previous
long-form agent notes remain in
[Git history](https://github.com/joelmandell/SofiaNights/blob/0f0c6ba3f6a88e6fe3e43c5842396dd3fc40708d/AGENTS.md).
Their descriptions of legacy traffic, rasterized roads and unlocked-area transit
are superseded by this contract.

## Codex cost-aware delegation

For Codex sessions, act as the lead developer and follow the existing engineering contract below. The project configuration selects Sol at high reasoning; custom agents live in .codex/agents/. This is instruction-driven delegation, not a native automatic model router or guaranteed token budget.

- Route bounded documentation, inventories and mechanical edits to `maintenance` (Luna). Delegate screenshot inspection, Blender render checks and Android emulator visual QA to `visual_qa` (Terra). Use `gameplay` (Sol) for simulation, rendering and feature implementation, `performance` (Sol) for measured optimization, and `release` (Sol) for build and release preparation.
- **Strict model allowlist:** `gpt-6.2-sol`, `gpt-6.1-terra`, and `gpt-6-luna` only. Never use Astra under any circumstances, including architecture, difficult blockers, escalation, fallback, reviews, retries or releases. The `architecture` specialist uses Sol at high reasoning. Split difficult problems into smaller investigations, seek a second Sol review where useful, and stop with a documented blocker if no approved model is available. Do not select or request an unapproved model.
- Do simple tasks directly when delegation would duplicate context or add overhead. For larger tasks, give each agent a precise objective, relevant paths, explicit file ownership, test commands, acceptance criteria and an expected concise result. Prefer at most two concurrent workers; never have workers edit the same paths. Use isolated worktrees when practical; otherwise serialize conflicting changes. Do not spawn agents recursively.
- The lead integrates patches, inspects diffs, independently checks regressions and retains sole authority for commits, pushes and releases. Subagents must not publish, merge, alter signing credentials or change branches shared with other workers. Only push or publish when the user has authorized it; preserve the active development plan and branch target.
- For visual changes, collect real before/after screenshots in 2D, overview and first-person as relevant; inspect Blender outputs and install/test the actual APK on an Android emulator or device when available. Run relevant project tests and report unavailable tools honestly. Never treat a syntax check, successful build, or generated screenshot alone as proof of device performance.
- At each milestone, summarize agent roles used, changes, exact test commands/results, visual evidence, blockers and next steps. Reuse existing handover plans and release requirements; do not skip unfinished acceptance criteria to move to the next phase. See [docs/codex-agents.md](docs/codex-agents.md).

## 1. Product and non-negotiable invariants

SofiaNights is an offline-first, turn-based city builder set in real Sofia.
It runs as plain HTML/CSS/JavaScript in a browser and an Android WebView; the
deliverable is a signed APK. Preserve the dependency-free runtime, mobile
compatibility, English/Bulgarian localization and offline functionality.

- There is **one world, one simulation and three views**: Canvas 2D, WebGL
  isometric overview and WebGL first-person. Both WebGL modes share the
  renderer, meshes, materials, chunks, actor state, lighting and weather.
- Roads, rails, buses, trams and road traffic operate across the whole playable
  board from the beginning. Unlocking a district grants construction rights;
  it does not create physical roads, refit routes or restart a fleet.
- Real-world continuous geometry determines physical streets and spatial
  queries. The integer tile grid is an occupancy/ownership/reservation index,
  not a second representation of street shapes.
- Rendering reads state. Changing cameras, quality, visibility, FPS or view
  must not change economy, route progress, signal state or actor identities.
- Economy advances only in turns; physical animation advances in bounded
  simulation seconds; real steps/GPS rewards have separate, explicit ledgers.
- Never silently delete a player's buildings, spent resources, custom roads
  or progress during a migration. Preserve the offline save.
- Mobile correctness and coherent visuals take precedence over feature count.
  A device lacking GPU or motion-sensor support still has a functioning game.
- Generated real-city data must retain attribution and licenses. No fabricated
  live positions, signal timings or source precision.
- A successful commit, JavaScript syntax check or model test does not prove
  Android rendering, native sensor behavior, FPS or installation.

## 2. File ownership and dependency direction

| Module | Owns |
|---|---|
| `game/index.html`, `game/css/` | Shell, styles, ordered classic-script loading |
| `game/js/util.js` | Board constants and generic numeric/DOM utilities |
| `game/js/data.js` | BUILDINGS, DISTRICTS, QUESTS, CATS; content definitions |
| `game/js/geo.js` | Projection, real places, GPS state and visit eligibility |
| `game/js/roads.js`, `tramroutes.js` | Generated OSM and GTFS network fixtures |
| `game/js/streets.js` | Shared continuous street geometry, clipping, spatial index, reservation queries |
| `game/js/world.js`, `rival.js` | Game state, commands, turn economy, ownership, occupancy, save/load |
| `game/js/drivers.js` | Directed road graph, cars, buses, signals, vehicle poses |
| `game/js/trams.js` | Rail routes, simulated fleet, stops and live reconciliation |
| `game/js/render.js` | 2D view; currently also pedestrian and visual simulation integration |
| `game/js/render3d.js` | Shared WebGL scene, static/dynamic geometry, cameras, GPU effects and fallback |
| `game/js/walk.js` | First-person locomotion, heading and camera pose; no GPU or economy dependencies |
| `game/js/art.js`, `sprites.js`, `landmarks.js`, `gltf.js` | Procedural art, sprite cache and landmark meshes |
| `game/js/ui.js`, `i18n.js` | Commands, HUD, input, dialogs, localization |
| `game/js/main.js` | Bootstrap, RAF orchestration, native exports |
| `game/js/weather.js`, `live.js`, `steps.js` | External adapters, validated input and offline fallback |
| `game/js/audio.js`, `music.js` | Audio presentation |
| `android/app/src/main/java/bg/sofianights/app/MainActivity.java` | WebView and minimal native bridges |
| `tools/` | Tests, generators, captures, APK tooling |
| `docs/` | Design history, real-city and build documentation |

### Target logical architecture

```text
Generated geography ----> shared street / rail geometry ----> spatial index
Content definitions ----> Game / Rival / persistence <------- world commands
                                 |
                          world + revisions
                                 v
                 shared network topology & navigation
                    |              |               |
                  Drivers        Trams        [Pedestrians]
                    +--------------+---------------+
                                   v
                         [SimulationCoordinator]
                      bounded clock, actor snapshots
                                   |
                 +-----------------+-----------------+
                 v                                   v
           Canvas renderer                      WebGL renderer
           (2D overview)                     (same city, same GL)
                                              |              |
                                       isometric cam   walking cam
                                                             ^
                                           WalkCamera <- heading / steps / touch

UI sends commands to the world and presentation controllers.
Native/live/weather/GPS adapters submit validated events to their owners.
```

Brackets name proposed boundaries, not files that already exist. Keep dependencies
pointing toward geometry and domain state. The domain must not import WebGL,
Canvas, UI, native orientation or screen coordinates. Prefer narrow interfaces
(walkability, obstacle query, route poses) over entire Renderer instances.

**Current transition:** `main.js` calls `game.tick(dt)`, `Trams.fit(0, GRID)`,
`Trams.update(dt)`, `renderer.update(dt)` (pedestrians and Drivers),
`Sofia3D.updateFirstPerson(dt)` when active, then renders. Sofia3D has a separate
presentation RAF but must never advance traffic/economy. Extract a single
simulation coordinator and pedestrian module incrementally. Never create a
second gameplay loop as a shortcut.

## 3. Coordinate spaces and generated data

| Space | Convention |
|---|---|
| Geographic | WGS84 latitude/longitude; distances in metres |
| Simulation | continuous (x,y) in tiles; x east, y south |
| Occupancy | integer cells; `idx = iy * GRID + ix`; half-open footprints |
| WebGL | (x,height,z), z = simulation y |
| Canvas | `worldToScreen(x,y,h)` / `screenToWorld` |
| Touch/picking | canvas-relative CSS pixels; apply DPR exactly once |

`GRID = 96`, 25 metres/tile, (48,48) at City Garden (42.6930 N, 23.3280 E).
The board represents 2.4 km of central Sofia. "Whole world" means the complete
board, not every route outside its bounds or the whole municipality.
`geoToTile` / `tileToGeo` must stay inverses. Never recenter geographic
coordinates when a district is unlocked. Floor positions only when querying
grid cells; retain floating positions for paths and vehicles. Use unit-aware
names for metres, tiles, pixels, seconds and turns.

`tools/make-roads.py` generates `roads.js`; `tools/make-tram-routes.py` generates
`tramroutes.js`; `tools/make-landmarks.py` generates the landmark GLBs.
Do not hand-edit these datasets to hide rendering/routing bugs. Regeneration is a
developer-time operation using the same projection, recorded source/snapshot,
and source attribution (OSM/ODbL, GTFS terms and asset licenses). Preserve route
IDs, ordered directional shapes, stops, street classes and one-way attributes.
Clip to board bounds, preserving disconnected runs; do not connect them through
unmapped space. Remove zero-length/nonfinite segments. Grade-separated roads
must not become false junctions just because projected lines cross.

See [docs/real-city.md](docs/real-city.md) for geography and mission rules.

## 4. Physical street geometry, topology and building placement

**Current:** `StreetGeometry` exposes `gameplay`, `width`, `sidewalk`, `clip`,
`runs`, `nearby`, `distance`, `overlaps`, `frontage`, `carriageway`, `custom`.
All motor-road corridors, including unnamed roundabouts, and named pedestrian ways reserve building space. Service paths remain decorative. `Game.markRealRoads()` derives
`realRoad` from the continuous geometry; `road` also contains custom roads and
tram reservations. `StreetGeometry.custom` identifies player-painted cells.

Never create kerbs from the edges of rasterized OSM road cells. This is the
cause of the detached white zigzag pavement artifacts. Asphalt, sidewalks and
curbs must use the same centerline, tangent, width and join. Reuse shared
width definitions rather than introducing a new renderer-local road table.

**Target:** normalize ways into stable segments containing endpoints/tangents,
source IDs, mode/direction, widths, lanes by direction, grade/level where
available, sidewalk policy and revision. Derive connected asphalt/intersection
polygons, sidewalk polygons and curbs, crossing paths, directed lane
connectors, rail/station geometry and physical exclusion masks. Use the same
geometry for rendering, nearest frontage, clearance, navigation and placement.

- Preserve one-way/roundabout semantics and turn restrictions where source data
  supports them. Distinguish inferred topology from verified infrastructure.
- Decorative unnamed/service paths do not reserve whole tiles by default.
  If built over, both the visible path and the relevant walk/drive topology
  must reflect the closure. The branch masks some decorative geometry near
  buildings but does not yet fully invalidate every affected graph edge.
- Custom roads render in both views. **Target:** convert connected painted cells
  into legal continuous routes and intersections, attach them to the shared
  lane/sidewalk graph and update on paint/demolish. Custom roads are not yet
  fully routable. Preserve paving/road types, including yellow paving.
- Use `canPlace`, `canMoveTo`, `spotFree`, `findSpot`, `paint` and Game commands.
  Do not set occupancy or bypass water, track, rival, ownership, cost or
  uniqueness checks from a renderer/UI. Validate the entire footprint.
- `seedStarter` chooses compact frontage along a real street. The free 1x1
  start plot must remain legal, clear of roads, rails, props and buildings.
  Maintain a diverse compact starter neighborhood and room to expand.
- **Target:** align building entrances and access paths with actual sidewalks;
  grid-aligned building footprints can meet angled streets via short paths.
  Do not rotate or offset a footprint only in 3D.

Spatial queries use indexed nearby segments, not a full map scan per pixel or
actor. Chunks need every intersecting segment, including long segments with
midpoints elsewhere. Deduplicate caps/overlaps and keep seams connected.
**Target:** explicit geometry/topology/occupancy revisions and dirty regions.
Mutations invalidate precisely the affected meshes, spatial indices, lane
edges and navigation caches; update atomically, never mix old graph and new
surface geometry.

## 5. Time, economy and snapshots

`Game.endTurn()` alone increments turns, completes construction/production,
accrues taxes, consumes food, grows population, advances economy/day time,
rolls events/weather, updates Rival, checks the race and saves. `Game.tick(dt)`
advances visual time and autosave. `buildEnd`, `prodEnd`, `builtTurn` are turn
numbers. Use `turnsFor()` and `turnsLeft()`; do not use wall-clock time for
economy completion. Step and GPS rewards are explicit separate actions.

The RAF caps delta at .1 seconds; Drivers subdivides into <=.05 s steps.
**Target:** one fixed-step visual coordinator with bounded accumulator, previous
and current poses, interpolation alpha, stable actor IDs and monotonic clock.
Discard excessive background catch-up. Do not replay a suspended session as a
giant displacement or advance turns to catch up with FPS.

Illustrative snapshot (not an existing public API):
```js
{
  time, geometryRevision, topologyRevision,
  cars: [{id, x, y, heading, speed, braking, indicator}],
  buses: [{id, routeId, x, y, heading, speed, atStop}],
  trams: [{id, routeId, x, y, heading, source, atStop}],
  pedestrians: [{id, x, y, heading, speed, state, walkPhase}],
  signals: [{id, x, y, approaches: [{id, phase}]}]
}
```
Read-only snapshots may use pooled or typed buffers. Rendering interpolates
without mutation; headings interpolate through the shortest arc. Reset
interpolation on despawn/reposition. No random per-frame changes to route or
identity, no invisible duplicate actors, no independent animation clocks that
walk while the actor is stationary.

## 6. Road traffic and junctions

**Current:** `Drivers` builds the board-clipped directed road graph, handles one-way and
roundabout routing, chooses the next edge, applies lane spacing, bounded
acceleration/braking, downstream checks and stuck recovery.
`Drivers.place` / `placeBus` expose the same poses to both renderers.
`renderer.cars`, `CAR_LO/HI`, `TL_CORNERS` and the artificial boulevard tram
are legacy compatibility/test code, not production architecture. Never
respawn them as invisible obstacles or draw them in parallel with Drivers.

**Target car model:**
- Stable ID, type, length, width, lane ID, longitudinal distance, speed,
  acceleration, route intent and next maneuver. Explicit units and dimensions.
- Lane centerlines and connectors with cumulative distance, legal U-turns only,
  right-hand traffic, persistent turn intent and smooth heading at joins.
- Update front-to-back per lane, account for short edges and downstream
  capacity; clamp stop position, never push a following car backward.
- Decelerate for cars/buses/pedestrians/stop lines; no collision or clipping
  through a building. Roundabouts yield to circulating traffic, reserve exits.
- Distinguish red, downstream queue, crossing, yield, blocked way, stop dwell,
  no continuation and true lack of progress. Record duration and reason.
  Waiting at red is not a deadlock.
- Prefer reroute, legal alternative turn, releasing expired reservations and
  resolving blocked topology. A bounded respawn is only a final safety net;
  hide it outside view or fade out/in explicitly, record the reason, never
  teleport through a red light. The current recovery is transitional.
- **Target:** spatial index of vehicle poses, shared lane occupancy for cars,
  buses and relevant crossings; no full fleet scan for every pedestrian.

### Signals

`Drivers.buildSignals()` consumes `signals-data.js` when a downloaded OSM snapshot exists. It matches tagged nodes to nearby graph junctions, tracks provenance and never mixes inferred junctions into a mapped snapshot. Without a snapshot it explicitly uses inferred junctions from major-road topology;
`Drivers.phase(signal, dx, dy, t)` is the state controlling graph traffic
and both views. The current 16-second cycle has green/amber/red intervals
and clearance between opposing groups. Signal cycles and physical head placement are simulated even for mapped junctions; they are not verified live timing.

**Target:** stable junction/approach IDs, stop lines before entry, legal
turn connectors, movement conflict groups, pedestrian phases, all-red
clearance and inside-junction reservations. Stop at red, use braking
distance for amber, and let vehicles already inside clear. Support angled
approaches. Pole and lamp meshes sit on the appropriate sidewalk facing
the correct approach. Culling a pole must not stop or reset its controller.
Never show lights ignored by the actual visible traffic.

## 7. Public transport

Transport runs on the complete board from turn one, including unbuilt,
locked and rival areas. Route coverage, density and stop dwell are independent
of construction rights and camera. Culling may skip a mesh but never pause
a route, change ETA or reset a vehicle.

### Trams

`Trams.fit(0, GRID)` clips to the complete board (no-op when unchanged).
`Trams.list`, `routes`, `onStop`, `nextAt`, `setLive`, `fleet` provide
the fleet and route/stop data. Fallback moves even with live data available;
the feed replaces simulated vehicles for represented lines, and the other
lines retain simulation. Never remove all trams due to a partial/empty/stale
feed. Keep route directions, station order and each contiguous clipped run.

Draw rail bed, rails, platforms, wires, poles and vehicles on the same
continuous geometry. Do not hide a tram because a raster road tile is zero
or because the district is locked. Stop dwell is a crossed along-path event,
not a render event or repeated proximity trigger. ETA follows the correct
run and heading.

`live.js` decodes GTFS-Realtime protobuf, including double lat/lon fields.
Android `AndroidTrams` uses restricted-host access; browser fetch may fail;
offline fallback must still work. **Target:** stable vehicle IDs, freshness
checks, map-matching confidence, bounded interpolation/extrapolation,
graceful live/fallback transitions without duplicates or jumps. Label
simulated and live positions accurately.

### Buses

`Drivers.buildBuses` keeps in-board runs from bundled `SOFIA_BUS`.
`Drivers.placeBus` supplies shared pose. Current movement uses projected
stops, bay offset, bounded dwell and inferred junction phases; bus positions
are simulated, not live.

**Target:** cumulative arc-length index, stable IDs, validate shapes against
legal road geometry, preserve directional variants and stop order, smooth
terminal/board-edge turnarounds. Share car lane occupancy and junction
reservations. Do not drive through queues or buildings because a raw OSM
shape passes there. Boarding/alighting should be explicit simulation events;
walkers approach a legal door/platform and leave queue references through
controlled transitions. Avoid permanent station jams or magic passenger
teleports. Never solve a frame-rate issue by restricting transport to the
unlocked district.

## 8. Pedestrian simulation

Current `Renderer` owns `makePed`, `pedNewWalk`, `pedRoute`, `pedLineClear`,
`moveTo`, `updatePed`, `separatePeds`, `doorOf`, `queuePoint`,
`onCarriageway`, `vehicleAt`, `vehicleNear`. The branch adds obstacle-aware
pathfinding, velocity/turn smoothing and distance-based animation.

**Target:** extract `Pedestrians` as a domain/visual-simulation component,
with path, velocity, animation and lifecycle independent of Canvas/GL.
Use continuous sidewalk paths, legal crossings and a tile A* fallback;
smooth a route only with verified clearance. Cache paths and replan on
target/topology changes or actual obstruction, not every frame.

- Keep destination, waypoint, velocity, facing and gait distinct.
  Normalize direction, accelerate/decelerate smoothly and avoid corner-cutting.
  Animate by distance; idle when stationary.
- Use actual road/rail and signal state. Wait at a legal safe crossing point,
  then complete the crossing while vehicles yield. A timeout does not grant
  permission to move through an occupied vehicle.
- Spatial buckets for local separation, deterministic avoidance where possible,
  bounded nudges with collision checks. Never shove across an entire tile.
- Distinguish traffic wait from crowd/path jam. Preserve the errand when
  legitimately waiting. Queue slots must be distinct and off the road/rail;
  invalidate a cached door or target when a building moves or is demolished.
- Keep walk, queue, inside, photo, boarding and removal explicit. Clear queue
  references on departure, preserve tourists and shop behavior. Do not draw
  additional collision-free pedestrians as real simulation actors.

## 9. Camera architecture: overview and first-person

**One WebGL scene.** First-person is a projection/camera mode of
`Sofia3D`, not another renderer, canvas, scene graph or simulation.

### Overview

Default orthographic isometric yaw PI/4, pitch PI/6. `camMatrix` is shared
by frame, project and picking. Overview near .5, far 420 on this branch;
FOV/ortho scale is .72 radians. `groundAt` uses parallel orthographic rays
or a perspective fan as appropriate. Pan/pinch and wheel zoom preserve the
world point under the finger/cursor. `focusCity` frames the actual built
neighborhood and tutorial plot, not the empty full board. Switching views
does not move the city or change its simulation.

### First-person current implementation

`walk.js` defines a pure `WalkCamera.create()` controller and the
`SofiaWalk` instance. It exposes pose, start/stop, heading, look, manual,
steps, suspend, recenter and compass toggling. The controller does not
write economy, unlock tiles, touch GPS or allocate WebGL resources.

`Sofia3D.enterFirstPerson` searches for a walkable position near the overview
camera target, avoiding buildings, water, rival building footprints, roads/rails
at spawn and vehicles. It saves the complete overview camera. The main RAF
calls `updateFirstPerson(dt)` once per visual update; the WebGL RAF consumes
the resulting pose. `exitFirstPerson` restores the saved overview; starting
construction, Back, Exit and GPU fallback leave walking mode.

| Parameter | Current choice |
|---|---|
| Projection | perspective using existing `camMatrix`, 1.02 rad vertical FOV |
| Near / far | .035 / 110 world units; use camera-specific shader uniforms |
| Eye height | .46 world units, matched to enlarged existing pedestrian art |
| Step distance | .75 real-world metres = .03 tile at 25 m/tile |
| Look | device heading clockwise from north, smoothed shortest-angle turn; touch/keyboard fallback |
| Movement | bounded step queue, smoothed forward/back velocity, collision checks, small gait bob |
| UI | dedicated street-level controls, Exit, compass toggle, opt-in step sensor, manual arrows |

Horizontal compass heading h is measured clockwise from north:
```js
forwardX = Math.sin(h);
forwardY = -Math.cos(h);
```
Pitch adjusts vertical look, not travel direction. Keep roll out of the
camera to avoid discomfort. Current step distance follows geographic scale,
while eye height follows exaggerated city art; do not pretend these scales
are identical. **Target:** reconcile visual actor scale and navigation
clearance without breaking the geographic projection or existing overview art.

Use continuous 3D vehicle meshes in both camera modes (bevelled bodies,
tapered cabins, round wheels, shared VehicleGeometry dimensions). Do not
reintroduce fixed-angle vehicle billboards. Pedestrian overview atlases remain
supported; use real 3D pedestrians at street level. Share actor poses and materials.
Do not render the same walker twice because both mesh and sprite paths exist.

### Device orientation and steps

- Native `AndroidHeading` uses rotation-vector/geomagnetic rotation-vector
  sensors, projects the phone's rear-camera axis onto the horizontal plane
  (screen top fallback if flat), throttles events and calls
  `window.SofiaWalk.heading(degrees)`. It is local compass input, not a live
  GPS trajectory or a guarantee of true-north accuracy.
- Browser fallback accepts absolute DeviceOrientation or WebKit compass heading
  (request permission on user gesture where required). Never treat a relative
  alpha as absolute north. Native and browser updates must not compete.
  Stale/denied/absent sensors leave touch look and manual movement functional.
- `Steps` remains the sole step/reward owner. `Steps.onStep` receives validated
  sensor deltas after the existing grant. Do not call `grant` again from
  WalkCamera, or convert virtual/manual movement into paid real steps.
  Native prefers an individual step detector, falls back to cumulative
  counter, never registers both for duplicate rewards.
- Cap queued visual distance and reject large movement batches; the actual
  reward accounting is separate. Smooth stride motion and stop when blocked.
  On blur/background suspend clear held controls and pending motion. On exit
  detach orientation listeners and native heading registration. On native
  pause/destroy unregister sensors and restore only requested subscriptions.
- Step tracking is user opt-in. Exiting the camera does not revoke a previously
  explicitly enabled pedometer. Never enable GPS automatically or transmit
  heading/step data. No continuous background camera movement.
- Manual forward/back arrows, drag look and desktop keys work without hardware
  or permissions. Do not show construction ghost/tile picking on drag.
  The UI indicates compass/manual status and allows an immediate exit.

**Target:** stable first-person navigation on shared sidewalks and legal
crossings, a collision capsule against exact geometry, safe spawn/recovery
after map mutation, a real shared crossing reservation (not only proximity
collision), smooth sensor cadence/jitter filtering and optional reduced-motion
bob. No camera movement through a solid footprint, water, vehicle or world
boundary; no sliding along walls without verified clearance. Camera-only
actions must not move any existing building or traffic. Physical heading
and cadence must be verified on actual Android devices (portrait/landscape,
sensor denial, pause/resume, calibration, no magnetometer). The mode is a
virtual walking view, not AR navigation; do not present it as a safe way to
navigate physical streets while watching the screen.

## 10. Renderer contracts

### Canvas 2D

Use existing projector and inverse, `hh`/`th` for tilt. Draw ground, shared
road/sidewalk geometry, custom roads, rails, actors, buildings, weather and
overlays in deliberate depth order. `drawRealRoads`, `drawCustomStreets`,
`drawRailNetwork`, `drawNetworkTram` use the shared world. Ownership/fog
must not make the transportation network disappear. Vehicle placement,
road widths and signal states must agree with 3D.

Art IDs resolve through `BUILDINGS[b.type].art`. Cache sprites by art, size,
level, night and tint; use `getSprite`. `flatRoof` must not repaint walls;
deferred signs flush after main art. Tall sprites need adequate maxH.
Preserve snow sprite caching and construction state.

### WebGL scene and geometry

Use existing WebGL 1-compatible renderer. A new engine/framework/bundler
requires a deliberate design decision, not a one-off bug fix.
Vertex format is position(3), normal(3), color(3), emissive(1), ten floats.
Use `tri`, `quad`, `triN` with correct winding and normals.

1. One continuous terrain base (including under building footprints).
2. Shared sidewalks and road surfaces, connected intersections and markings.
3. Rail bed/rails/platforms/poles/catenary.
4. Props, trees, buildings, construction geometry and landmark meshes.
5. Actors, signal lamps, decals, shadows and weather.
6. Post-processing and UI overlays.

Current repair ground y=0, pavement y=.014, asphalt y=.030, rail bed y=.048.
RailGeometry joins compatible segment pairs only; branch junctions never share
an averaged normal. Both views use the same narrow gauge/bed. Shelters must
clear all rail and road corridors; tight sites use compact markers instead.
GTFS paths remain approximate, not surveyed physical rail geometry.
These are measured presentation layers, not a license to raise arbitrary
roads. **Target:** centralized height/depth policy, tessellated joins,
no overlapping coplanar caps of differing colors, actual frontage paths.
Never recreate raster-derived pavement diamonds or hide road seams with
unrelated height offsets.

### Projection/depth/SSAO correctness

The repair reduces the overview far plane and tries an UNSIGNED_INT depth
texture, with UNSIGNED_SHORT fallback. First-person needs a shorter near
plane, but must keep far plane bounded. Use camera-specific FOV, near/far,
projection and orthographic half-height consistently in projection, picking,
sky and AO. Orthographic depth is linear in view z; perspective reconstruction
is nonlinear. Never use perspective reconstruction for orthographic AO.

Check framebuffer completeness and actual GPU precision; avoid coplanar
surfaces by design, measure offsets for the current projection and depth
format, not a universal centimetre heuristic. Build glazing/walls from
nonoverlapping material runs where possible. Keep matching GLSL varying/
uniform precision across stages (mobile Adreno was stricter than desktop).
Preserve `uActor` so actor clothing/vehicle panels do not acquire brick
normal maps. Negative emissive marks snow-shedding surfaces, not light.

### Static chunks, assets and LOD

`CHUNK = 24` gives 16 chunks for the 96x96 board. `buildStreet`,
`buildCity`, `bCache`, `treeCache`, `meshRev` and chunk signatures are
performance boundaries. Static geometry is not rebuilt per frame. Signatures
include actual road/occupancy/prop/building dependencies, construction state,
mesh arrival, LOD and shadow mode. Invalidate affected neighbors for geometry
crossing seams; do not limit invalidation incorrectly to a single tile.
Long street/rail segments need clipping or conservative ownership/bounds.
Keep LOD hysteresis. Camera motion can change detail but not world state.

Use `game/assets/models/*.glb`, lazy loading through `gltf.js`, procedural
fallback and typed arrays for placed meshes. Invalidate only dependent cache
entries on model arrival. Preserve landmark silhouette, facade, windows,
roofs, balcony and yard identity and ground pivots. Assets generated by
`tools/peds/` and `tools/cars/` retain bearing, atlas cell and foot metadata.
The isometric pedestrian bake uses 8 directions x 8 frames; current
`PED_WALK` selects contact frames to avoid exaggerated kicking. A different
camera must use a suitable representation of the same actor, not a new
simulation. Retain procedural fallback and optional instancing support.

### Render passes, degradation and performance

Keep framebuffer ownership: scene, shadows, geometry/actors, decals/sprites,
optional SSAO, bloom, composite. Shadow pass restores `sceneTarget`; otherwise
composite can wipe the scene. Keep `Sofia3D.diag`, `counts`, `tramway`,
`fleet`, `buses` and shader error reporting. The render ladder detects a
blank overview and degrades graded+AO -> graded without AO -> direct canvas
-> 2D. In first-person a legitimately blank sky/wall view is not proof of
GPU failure; preserve missing-mesh checks and resume the overview probe on
exit. Handle context loss/failed shaders with graceful fallback; no leaked
resources or duplicate animation loops. Preserve DPR cap (1.5 currently)
and adaptive effects.

**Targets, not measured promises:** stable >=30 FPS on representative
Android, aim for 60 where possible. Record median/p95 frame time, visible
vertices, draw calls, rebuild time and memory. Profile fresh/dense cities,
near/far cameras, walking, portrait/landscape, weather/night and fallback GPU.
Budget ~33 ms/frame at 30 FPS or ~16.7 ms at 60. Cull distant geometry and
actors, batch textures, reuse typed buffers, precompute route distances and
index spatial queries. Do not pause offscreen simulation, disable features
silently or lower thresholds merely to get a green benchmark.

## 11. Persistence, ownership and migration

Main save: `localStorage['sofianights.save.v1']`, payload `v:2`;
`roadsVersion:5` on main; v4 masks are reconstructed with the historical widths to preserve custom roads during migration. `legacyRoadMask` reconstructs old masks to
preserve painted roads; `reconcileStreetPlacement` moves newly conflicting
buildings to a nearby legal plot (within eight tiles when possible). If no
legal nearby replacement exists it retains the building. This is not a
guarantee that every legacy conflict is resolved. Earlier migration paths
also need explicit preservation tests.

- Save canonical gameplay state and player edits. Derive graph, masks,
  chunks, navigation and visual buffers deterministically.
- Preserve resources, XP, level, turn, population, quests, building identity,
  tax accrual, construction/production state, rival ownership, custom road
  types, settings and GPS/step reward ledgers.
- Validate bounds/types/lengths/finite numbers before applying. **Target:**
  versioned idempotent migrations, validate-before-commit load, backup of
  original save, diagnostic for unresolved conflicts and explicit recovery.
  Do not delete assets silently or reset the city to hide invalid geometry.
- Test v3 and v4 saves, migration conflicts, custom roads, starter plot, rival
  and reset/reload. Preserve `resetting` suppression before erasing a save so
  pagehide/beforeunload cannot rewrite it.
- Walking camera state is transient; do not add real compass or location
  history to the saved game. Persist only a deliberate user-facing preference
  if needed. No schema/release bump merely for a view switch.

## 12. UI, native and optional services

All commands (build, move, paint, demolish, selection, cancel, end turn) go
through Game/UI validation. 2D/3D share tooltips, costs and reasons.
Prevent hidden canvas events, preserve touch targets, safe areas, orientation
and `--vh` compatibility. Localize new UI in both dictionaries. The first-person
panel must have an accessible Exit even if sensors fail. Return to overview
before placing/moving buildings.

Preserve `window.SofiaNights.save`, `handleBack`, version, and
`window.__sn` test hooks. A top-level lexical const is not a window property.
Export native callbacks explicitly and call the window-qualified bridge API.
Validate native input, restrict network hosts, avoid credentials in docs or logs.

- Weather: `SofiaWeather` owns Open-Meteo mapping, cache/freshness and native
  browser fallback. Stale data must not dictate sky; 2D/3D share snow/day/weather.
- GPS: `SofiaGeo` owns location and visit eligibility, four visits/day/place,
  two hours apart, local midnight, ledger `sofia.geo.v1`. No location upload.
  `buildHere` uses Game's validated free/anywhere placement, not direct occupancy.
- Steps: `Steps.grant` is the reward owner (1 euro, .1 material per real step,
  fractional carry). Native deltas and browser motion feed that path once.
  A camera or UI subscriber is not a second grant path. Permission denied
  and background/resume behavior must not duplicate rewards.
- Music: plain Audio elements, local assets, preserve credits and gesture-based
  unlock. WebView file-origin media restrictions matter. Avoid required online
  dependencies for audio or render startup.

## 13. Testing, acceptance and evidence

Run from the repository root:
```bash
python3 -m http.server 8000 --directory game
for f in game/js/*.js tools/test-traffic.js tools/test-walk.js; do node --check "$f"; done
node tools/test-traffic.js
node tools/test-walk.js
python3 tools/test-game.py
python3 tools/quality-check.py
python3 tools/capture.py
```
Browser tools require Playwright/Chromium and Pillow as applicable
(`pip install playwright pillow`, `playwright install chromium`).
Use the current suite's actual thresholds, not historical assertion counts.

| Test layer | Required checks |
|---|---|
| Pure geometry | finite paths, clipping/disjoint runs, intersection/footprint overlap, coordinate round trips, seam invariants |
| World/domain | starter buildability, multi-tile occupancy, water/rail/rival constraints, economy only on turn, migration/round-trip |
| Traffic | full-board routes at turn 1, same route counts after expansion, stop/dwell, red/green/amber transitions, queue spacing, legal U-turns, roundabout yield, no permanent deadlocks |
| Pedestrians | obstacle-free routes, speed bounds, crossing priority, no jumping/overlaps, queues, board/alight, target invalidation |
| First-person controller | north/east conversion, shortest turn, one stride distance, no backlog teleport, collision, suspend/exit, manual fallback, no extra rewards |
| Browser integration | both cameras use same mesh/world, no second sim, switching/restoring view, sensor stub events, denied sensors, Exit/Back, interaction/picking, no JS errors |
| WebGL/visual | fresh city roads/sidewalks, joins and rails at boundaries, building contact, tram/bus outside unlock, signal lamps, eye-level proportions, shader links and GPU fallback |
| Device | Android installation, portrait/landscape, actual compass/steps, permissions, background/resume, FPS, touch/keyboard controls, older WebView fallback |

`tools/test-traffic.js` exercises actual bundled network data, save migration,
60 seconds of vehicle/transport simulation, signals, pedestrian path/step bounds.
It is a smoke/regression test, not exhaustive collision or signal proof.
`tools/test-walk.js` exercises pure camera motion and step reward accounting.
Neither uses a GPU or Android sensors. Extend tests with fixed seeded randomness,
long runs, explicit edge cases and controlled mocks. **Target:** automate
browser first-person mode switches and sensor injection, including verifying
unchanged world/mesh identity and camera restoration. Keep manual Android
tests separate from mocked sensor checks.

For visual work, compare a fresh game and a migrated game, wide/close overview,
first-person street level, adjacent/chunk-border streets, different headings,
night/rain/snow, AO on/off, low-precision fallback. Capture before/after from
equivalent cameras. Inspect actual screenshots, not just vertex counts.
The previous screenshot had a white zigzag network, disconnected buildings and
missing transit. Acceptance is a continuous aligned street and rail network,
legible full-map transport, coherent traffic lights, smooth people and vehicles,
and a usable walking camera without a second city.

Report exactly which tests ran, output/metrics, branch and commit, and what
could not run. No claim that Android is fixed if no device/GPU test was run.
Do not lower thresholds, delete failing assertions, hide exceptions or
introduce mocked production behavior to claim success.

## 14. Incremental implementation priorities

1. **P0 correctness:** resolve physical road/sidewalk/rail joins, eliminate
   conflicting surfaces and verify camera/depth/AO on Android and browser.
   Preserve placement, custom roads and saves. Verify first-person actual
   device headings and steps, collision, exit/restore and mesh consistency.
2. **P0 transport:** cover the whole board independently of expansion;
   consistent junction state, stop lines, bounded vehicle progress,
   no invisible legacy traffic. Add targeted intersection/queue tests.
3. **P1 topology:** compile continuous polygons and directed lane/sidewalk
   connectivity, dynamic closures and custom-road routing, explicit
   intersection/crossing reservations for all modes. Stable actor IDs,
   smooth turns/boarding and reliable live fallback.
4. **P1 ownership:** extract simulation coordinator and pedestrians from
   Renderer, snapshot/read-only poses, fixed-step integration, spatial
   indices, revisions and atomic invalidation. Do not rewrite everything in
   one change; keep tests and existing gameplay functional.
5. **P1 persistence/performance:** robust nondestructive migration,
   deterministic save fixtures, profiling, bounded actor work and mobile
   LOD/batching. Preserve real-network coverage.
6. **P2 quality:** better street furniture/frontage, camera-specific
   pedestrian/vehicle detail, accessible reduced-motion walking, calibrated
   heading and smooth cadence, richer visual regression and CI. New visuals
   must not substitute for topology correctness.

## 15. Working and shipping

Keep changes focused; review current branch, user edits and existing tests
before modifying. Do not overwrite unrelated work. Prefer small logical
commits, explicit migrations, generated data provenance and documentation
updates in the same PR. Do not force-push or merge/release unverified GPU/native
changes without explicit authorization. Never commit signing secrets, tokens,
personal GPS traces or sensor logs.

The runtime is vanilla JS without npm/bundler. New files must be added to the
classic-script order in `game/index.html`; test harnesses that load modules
explicitly must include them when required. Keep procedural art and generated
asset pipelines. Use consistent style and meaningful names, no broad
refactors solely for aesthetics.

For a real release, coordinate `VERSION` in `tools/build-apk.sh`,
`versionCode`/`versionName` in `android/AndroidManifest.xml`, and the version
in `game/js/main.js`. Build via `ANDROID_HOME=... bash tools/build-apk.sh`,
preserve the existing signing identity, install/upgrade on an actual device,
run the acceptance suite and publish the versioned APK via
`tools/publish.sh` / GitHub releases only when authorized.
See [docs/BUILDING.md](docs/BUILDING.md). Do not publish a release or claim
device verification simply because code was pushed.

## Current realism repair (v3.24)

- Shared road widths and lane markings distinguish motor carriageways from service/pedestrian paths in both views. `VehicleGeometry.roadClear` samples the whole vehicle footprint and `Drivers.place` uses bounded lane joins; long trucks avoid sharp turns and tiny rings. Existing OSM data remains simplified; regenerate with the updated generator to retain shared junction nodes and reverse `oneway=-1` source ways correctly.
- Bus runs are checked against legal forward road directions and split at discontinuities, including invalid footprint samples. Buses use a terminal layover and re-enter at the start of a forward run, never reverse along a one-way relation. This is a simulation abstraction, not verified schedules.
- Near walkers use rounded smooth-normal meshes, detailed clothing/face/shoes and two-bone foot placement. Cache canonical local gait poses; interpolate them and rotate at emission using the actual heading. Distance drives gait; standing/waiting decays gait instead of walking in place. Far overview sprites remain a LOD. Do not duplicate simulated walkers.
- Run `python3 tools/update-signals.py` to fetch OSM `highway=traffic_signals` nodes for the fixed board. The snapshot has OSM attribution and date; mapped junctions are approximate and the actual signal phase timing is not known. Network failure preserves the previous snapshot, and a missing snapshot uses the explicitly inferred fallback. Inspect `Drivers.signalSource` for actual coverage.

## Live public transport (v3.25)

- `SofiaLive` owns the single official GTFS-RT vehicle-positions feed (Sofia Urban Mobility Centre, CC BY 4.0). Both WebGL camera modes and Canvas consume identical presentation poses. `Drivers.visibleBuses` includes buses and trolleybuses; `Drivers.buses` retains the offline simulation fleet for tests. `Trams.list` uses live trams when the mode is covered. No hidden simulated boarding when live transit is active.
- Stable entity/vehicle IDs, bounded wire decoding, valid coordinates, header/vehicle timestamps and 90-second expiry. Fresh citywide data suppresses simulation for the corresponding tram or combined road-transit mode even when no vehicle is within the board. Uncovered modes remain simulated and HUD reports mixed. Never claim fallback positions are real. No predictions beyond observations; short changes are interpolated, large ones use the new reported coordinates. Heading is inferred if missing. The feed is polled every 20 seconds, not continuous GPS.
- `tools/update-transit-routes.py` generates route ID -> public short name/type from static GTFS. Internal IDs are NOT public line numbers (TM27 = 1). Unknown IDs stay explicit instead of guessing. Release workflow attempts to refresh the index, preserving fallback on network failure. `tools/test-live.js` covers synthetic feed parsing, staleness and movement; `node tools/test-live.js --live` tests the real endpoint. No claims of physical GPS accuracy or verified arrival predictions; the latter need trip-updates integration.

## Phase 1 stability and release contract

See [docs/phase-1.md](docs/phase-1.md). `WorldScale` owns geographic units and current artistic height factors; do not interpret those factors as a full physical-scale migration. `SofiaPerf` provides bounded local-only frame diagnostics for simulation, 2D, overview and walking. Never paint the hidden 2D canvas while 3D is active, or tick a second simulation. Run `node tools/test-phase1.js` and `python tools/test-visual.py`. Release workflows build the immutable triggering SHA, do not push to main during a build, and require source version consistency, visual smoke, signed APK metadata and checksum. Device FPS and visual baselines require explicit evidence.

Phase 1 follow-up: use `tools/phase1-fixtures.js` for shared dense city fixtures. Run `node tools/test-save.js` for persistence/migration regression and `python tools/test-visual.py` for ten browser scenes. Use `SofiaPerf` frame totals (not bounded sample counts) to verify inactive views do not paint. Preserve pre-migration backups and completed production; use radius-aware walking collision and physical pace from WorldScale.

## Phase 2 living actors (v4.0)

- `game/assets/actors/` now ships 15 reviewed GLBs: six MakeHuman/MPFB pedestrians
  (four summer, two winter) and nine original vehicle bodies (sedan, hatch, van,
  taxi, police, semi, bus, trolleybus, tram). Rebuild and provenance commands are
  in `game/assets/actors/README.md`; the runtime catalogue is generated by
  `tools/install-actor-assets.js`, never edited by hand.
- Pedestrians use one standing base plus twelve baked walk morph targets. The
  walk folds the swing knee while it passes under the body and rolls the foot
  through toe-off/swing; do not move the knee fold back to the trailing leg,
  which reads as a kick.
- Simulated low-numbered city routes use the trolleybus body; route 1-9 is a
  presentation convention, not a verified fleet assignment. `Drivers` keeps
  `kind` on each simulated bus so the renderer and collision footprint agree.
- Roundabout traffic chooses one exit on entry and circulates until it arrives;
  entering cars yield to circulating traffic. Buses pull into the kerb-side bay
  at a stop and hold for their boarders with a bounded fallback. Keep these rules
  in `game/js/drivers.js`; `tools/test-traffic.js` asserts both.
- `python3 tools/test-visual.py` now captures imported pedestrian idle/walk,
  car, bus, trolleybus and tram close-ups and asserts positive imported-render
  counters. Android GPU performance and exact fleet livery accuracy remain
  unverified.
