# AGENTS.md

Repository notes for future sessions. Read this before changing anything.

## What this repo is

`SofiaNights` — an offline-first isometric city-builder set in Sofia, Bulgaria. It is
plain HTML/CSS/JS (no framework, no bundler, no npm) wrapped in a ~130-line
Android `WebView` activity. The shipped artifact is a signed APK attached to a
GitHub release.

## Commands

```bash
# play / iterate
python3 -m http.server 8000 --directory game      # http://localhost:8000

# headless gameplay tests (78 assertions) — must stay green
python3 tools/test-game.py

# screenshots used by the README
python3 tools/capture.py

# the 3D look and its cost, measured on the pixels — must stay green
python3 tools/quality-check.py

# signed APK -> dist/SofiaNights-1.0.0.apk
ANDROID_HOME=/workspace/android-sdk bash tools/build-apk.sh

# syntax check every module
for f in game/js/*.js; do node --check "$f"; done
```

`tools/test-game.py`, `tools/capture.py` and `tools/quality-check.py` need
Playwright + Chromium (`pip install playwright pillow && playwright install
chromium`). They load `game/index.html` over `file://`.

## Architecture

- `game/js/data.js` — single source of truth: `BUILDINGS` (75), `DISTRICTS` (11,
  16×16 → 96×96), `QUESTS` (18), `CATS`. Every building has `id`, `size`, `cat`,
  `cost`, `desc`, and optionally `prod`, `tax`, `cap`, `cov`, `bonus`, `art`,
  `unique`, `level`.
- `game/js/art.js` — `Pen`, the isometric projector. Grid → screen is
  `(x-y)*32, (x+y)*16 - z` in sprite-local units. Primitives: `box`, `poly`,
  `gable`, `hip`, `flatRoof`, `dome`, `tower`, `windows`/`winL`/`winR`, `awning`,
  `sign`, `smoke`, `tree`.
- `game/js/sprites.js` — `sprite(id, maxH, draw, single)` registers art;
  `getSprite(type, w, h, level, night)` renders once into an offscreen canvas and
  caches by `art|w|h|level|night`. `thumb(id, size)` returns a cropped data URL
  for UI.
- `game/js/landmarks.js` — the 24 landmark drawings, registered via `sprite()`.
- `game/js/world.js` — `Game`: grid arrays (`occ`, `road`, `blocked`, `cov`),
  placement rules, the turn engine, save/load (`localStorage`, key
  `sofianights.save.v1`, payload `v: 2`, `roadsVersion: 3`), `TAX_SCALE`,
  `TURN_SEC`, `RACE_TARGET`. `road` is the real OSM grid: `markRealRoads()`
  rasterises `SOFIA_ROADS` with a Bresenham line into `realRoad`, keeping only
  every named OSM street: trunk, primary, secondary, tertiary, pedestrian,
  residential and unclassified. Service ways (parking aisles and driveways)
  and unnamed ways are still drawn, but as narrow paths, and they do not
  block a plot. Street ribbons are narrower than a tile so the green blocks
  stay visible; the 3D snow is capped at a dusting for the same reason.
  `seedStarter()` puts a street block at the head of the real frontage:
  houses on both sides, a second row behind, a garden and fountain, and a
  free 1×1 plot for the golden Build here pin. The Old Sofia House is 1×1.
  Larger 2×2 buildings use the larger blocks that `findSpot()` scans. `canPlace`, `canMoveTo` and
  `paint` reject those tiles. A save older than `roadsVersion: 3` rebuilds
  `road` from `realRoad` instead of keeping its stale grid (the old cross or
  the every-residential grid of 3.20, which covered ~43% of the board and
  looked like a grey checkerboard). `migratePlacement()` lifts an old save's
  buildings off the new streets and clears props that now stand on one. The
  open ground is no longer scattered at random: `seedGreenery()` puts one tree
  on every 23rd street tile and a park in roughly one open 8×8 block in four,
  and `seedRow()` seeds a starter neighbourhood of homes and shops along the
  real streets near the middle of the first district. A restart sets
  `resetting` before it removes the save; `save()` stands down while that flag
  is set, because `pagehide`/`beforeunload` would otherwise write the old city
  back over the erased save.
- `game/js/rival.js` — `Rival`: Plovdiv's territory mask (`Uint8Array`), its own
  1×1 buildings, prestige growth, `endTurn(game)`, and `buyoutCost`.
- `game/js/render.js` — `Renderer`: camera, sky, ground tiles, depth-sorted
  objects, weather, day/night overlay, adaptive quality (`setQuality`, drops DPR
  below 42 fps). `drawGround()` lays one continuous grass base with narrow
  stone kerbs; `drawRealRoads()` strokes every OSM way as a ribbon (the
  gameplay streets thick, the decorative lanes thin), so the tile grid is only
  the placement rule and a street is a continuous line, not a row of grey
  diamonds.
- `game/js/ui.js` — HUD, dock categories, build ghost, sheets, modals, input.
- `game/js/main.js` — boot, RAF loop, `window.SofiaNights` bridge
  (`save`, `handleBack`), and `window.__sn` (game/renderer/UI/SFX) used by the
  tools.

## Turn engine (v2.0)

The game is turn-based. `Game.tick(dt)` now only advances the visual clock
(`vt`) and autosaves — it does not touch the economy.

- `Game.endTurn()` increments `turn`, advances the day clock by `TURN_SEC`,
  completes construction (`buildEnd <= turn`), finishes production, accrues home
  taxes, grows/shrinks population, consumes food, rolls weather every 3rd turn,
  fires an ambient event every 4th, runs `rival.endTurn()`, checks the race and
  saves. It returns a report object the UI turns into a toast.
- **Timers are turn numbers, not timestamps.** `b.buildEnd` and `b.prodEnd` hold
  `turn` values; `builtTurn` replaces the old `builtAt`. Use
  `g.turnsFor(seconds)` to convert `buildTime`/`prod.time` and
  `g.turnsLeft(end)` for badges. Never reintroduce `Date.now()` into the
  economy.
- Rival tiles are never inside the player's unlocked square *when claimed*;
  `canPlace` returns `'rival'` for a contested tile inside your district, and
  `Game.buyout(x, y)` releases it for euro. `paint()` and `canMoveTo()` check the
  rival mask too.
- The rival sprite tint is a 6th argument to `getSprite(..., tint)` — cached per
  tint string, composited with `source-atop`.

## Live weather

- `game/js/weather.js` (`SofiaWeather`) polls Open-Meteo for 42.6977/23.3219 and
  maps WMO codes to the six renderer states: `clear, cloud, fog, rain, snow,
  storm`. It caches in `localStorage` under `sofianights.weather.v1` with a 3 h TTL.
- In the APK the request goes through the `AndroidWeather` JavaScript bridge
  (`MainActivity.WeatherBridge`), which only allows `https://api.open-meteo.com`.
  On the web it falls back to `fetch()`; with neither, the game keeps its own sky.
- `Game.setLiveWeather(rec)` stores the reading and sets `game.weather` only when
  the reading is fresh (`liveFresh()`), so a stale cache still shows its
  temperature but stops dictating the sky. `endTurn` skips its random weather roll
  while the reading is fresh.
- Storm adds lightning (`renderer.flash`, `makeBolt`, `drawLightning`) and
  `SFX.thunder()`; fog is a gradient overlay in `drawTint`.
- Snow lying on the ground is separate from snow falling: `renderer.snow` eases
  toward a target from the live temperature (`<=0` full, `<=2` .6, `<=4` .25)
  or from `game.weather === 'snow'`. `drawSnow()` is a second pass after
  `drawGround()` — inside the tile loop, neighbouring tiles' bleed paints over
  it and leaves stripes. Roofs use `getSnowSprite()`, a source-atop white
  gradient over the top of the sprite, cached in `SNOW_CACHE`.
- **The 3D view draws the same weather.** `render3d.js` keeps `uSnow` and
  `uWet` as fragment-only uniforms: `uSnow` is read straight from
  `renderer.snow`, so the two views always agree about how deep the snow is,
  and `uWet` eases toward 1 while `game.weather` is rain or storm. Snow whitens
  whatever faces the sky (`n.y^2`), dusts the walls, and is dimmed at night;
  rain darkens and slicks the flat faces and boosts the specular. A **negative
  emissive** (`em: -.72`) marks a surface that sheds snow — roads and kerbs keep
  their colour while the verges go white, exactly as the board's `.3` alpha
  does. The shader clamps `max(vEm, 0)` for lamps and sheen, so a negative value
  is never light.
- `js/music.js` is a playlist player, not a synth: `TRACKS` holds the seven
  CC0/CC BY/public-domain records with `tags`, `MOOD_TAGS` maps weather to wanted
  tags (there is deliberately no `dark` tag — the game stays cheerful),
  `pick()` weights by tag score and skips the last `TRACKS.length - 3` ids,
  `playNext()` crossfades two `Audio` elements over 4-6 s. Playback uses plain
  `Audio` elements (not Web Audio) so it still works from `file://` in the APK,
  where media elements are fine but `createMediaElementSource` would be tainted
  and silent. Only the rain/wind noise bed is synthesised in Web Audio.
- **Top-level `const` is not `window`.** `const SofiaWeather = {...}` is a global
  lexical binding, so `window.SofiaWeather` is `undefined`; the Android bridge
  called `window.SofiaWeather && ...` and silently dropped every reading. Any
  object the native layer calls into must be assigned to `window` explicitly.
- Pedestrians stop for traffic: `vehicleAt(x, y)` tests `Drivers.fleet` and
  `Drivers.buses` (the real graph traffic both views draw) plus the legacy
  `renderer.cars` boxes, and `vehicleNear()` uses the same fleet. The ped update
  looks 0.14 tiles ahead before stepping, so a blocked ped waits (`p.wait`) and
  sways instead of walking through. `onCarriageway()` accepts any `road[k] === 1`
  tile (kerb at the outer sixth); `onTrack(x, y)` reads `g.track`, so walkers
  yield to the real rails. `randomWalkTile()` targets a free pavement tile
  beside a street, never the carriageway.
- Life in the street is a state machine on each ped (`state` = `walk`, `queue`,
  `inside`, `photo`). `pedNewWalk()` picks a target: a landmark to photograph
  (tourists, 60% of the time), the nearest service building (45%, weighted 62%
  toward the closest), or a random kerb tile. `queuePoint(b, i)` spaces the line
  0.46 + 0.36*i tiles from the door, turns the corner when blocked, and clamps
  out of the carriageway; `MAX_QUEUE` caps it at 8. `doorOf(b)` caches the first
  walkable neighbour of the footprint.
- Cars obey the signals: they share `trafficPhase()` with the lamps (corners 0/2
  = E-W, 1/3 = N-S) and clamp at `CAR_STOP_LO/HI` instead of stepping past, so a
  long frame cannot teleport one through a red light.
- `Drivers` is the one fleet both views draw. `Drivers.fleet` is 16 cars on the
  OSM network; `Drivers.buses` is 16 coaches on the bus lines. The board and
  `render3d.js` both call `Drivers.place()`/`placeBus()`, so a car or bus is at
  the same tile in 2D and 3D. `renderer.cars` is the old boulevard simulation
  the signal tests drive; 3D no longer reads it.
- A roundabout is a one-way ring: `build()` pushes only the forward edge of a
  `round` way (the way is drawn in travel direction) and drops its twin. A car
  entering from a normal street checks `roundClear()` and holds at the give-way
  line (`c.yield`) while a circulating car is on the ring.
- A bus eases into the bay (`b.bay`, `BAY` tiles to the right of travel) while
  it stands, and `busDoors()` sends up to three nearby walkers to the door with
  `p.boarding`. The dwell is 1.8 s plus a second per boarder, or 0.7 s when
  nobody is waiting — otherwise the whole fleet sits at once.

## Pedometer

- `game/js/steps.js` (`Steps`) pays **one euro and a tenth of a material per
  real step**. Materials are whole numbers in the purse, so `carry` holds the
  tenths and pays out when the tenth one lands — ten steps is one material,
  exactly. State lives in `game.steps` (`{on, total, today, day, carry}`) and
  rides in the normal save.
- Two sources: `AndroidSteps` (`MainActivity.StepBridge`, `TYPE_STEP_COUNTER`
  with `TYPE_STEP_DETECTOR` as a fallback, `ACTIVITY_RECOGNITION` on API 29+)
  sends **deltas** via `SofiaSteps.update(n)`, so a reboot or a day of walking
  before the game opened can never be paid twice; and `devicemotion` on the web,
  where `onMotion()` compares a fast and a slow average of `|a| - 9.81` and
  needs a trough to re-arm (280 ms refractory).
- `Steps.update()` ignores batches over 4000 steps as a bad read. `Steps.grant()`
  is the only place that touches the purse, and `Steps.onChange` is what the UI
  listens to (`UI.onSteps` refreshes the chip and toasts every ten steps).
- The panel sits at the top of the Walk Sofia modal (`UI.stepsBody()`) because
  it needs no GPS; `#steps-chip` shows today's count while it runs.

## The tramway

The tramway that matters is the real Sofia network. The old 2D boulevard line
is retired: the gameplay grid now follows the OSM streets, and there is no
paved run on row 48 where the artificial line used to sit.

### 2D (`render.js`)

- `tramSpan()` walks the contiguous paved run on row 48 and returns `[0, 0]`
  when there is none, so `drawTram`, `tramPoleXs` and `drawTramWire` all bail
  out. The board no longer draws the old boulevard tram or its catenary.
- `drawTram` is still fully procedural in world space (`P(u,v,h)`), so it stays
  isometric if a future street layout gives it a span.

### 3D (`tramroutes.js`, `trams.js`, `sofialive.js`, `render3d.js`)

- `tools/make-tram-routes.py` downloads the Sofia GTFS feed
  (gtfs.sofiatraffic.bg, CC-BY-4.0) and writes `game/js/tramroutes.js`: 16 real
  lines with their numbers and names, the rail geometry cut to the board with
  the same 25 m/tile projection as `geo.js`, and 44 platforms with the lines
  that call there. The file is generated — never hand-edit it, rerun the tool.
- The network is where it really is, which puts the nearest rails about 300 m
  south-west of the City Garden. The centre of the board has no tram: that is
  the city, not a bug.
- `render3d.js` draws the rails as a ribbon: `tramNet()` averages one normal per
  joint, so a bend has no seam, and the segments are bucketed into 4-tile cells
  so a chunk rebuild touches a handful. Three bands sit at three heights
  (bed .020, paving .032, rails .042) — any closer and they z-fight into a
  ladder, which is what a track looks like when it is broken.
- The layers are: bed → paving between the rails → two rails → `TRAM_STOPS`
  platforms (built beside the rails, on the side the stop is really on) →
  catenary poles and wire (`tramFurniture`, part of the chunk) → vehicles and
  plates (`trams()`, every frame).
- `Trams` simulates the fleet when the feed is cold: each line runs both
  directions, `SPACING` 26 tiles apart, dwelling `DWELL` seconds at a platform
  and calling `onStop` listeners. Each line also starts at its own `phase`, or
  the four lines that share the tram mall sit nose to tail in one street. `Trams.setLive()` swaps in real vehicles for
  as long as the feed is fresh (90 s).
- `SofiaLive` reads the GTFS-Realtime protobuf by hand (`PB.decode`) because
  there is no runtime to ship. Wire type 1 is a **double** — latitude and
  longitude — not an integer; reading it as one puts every tram in the Atlantic.
  In the APK the bytes come from `AndroidTrams` (a `@JavascriptInterface` that
  pins the host); on the web it is `fetch`. Everything falls back to the
  simulation when the feed is gone.
- Numbers on the trams and on the platform signs come from a decal atlas
  (`decalCell(num)`), drawn as quads into `decalV` and flushed after the city.
  A decal is not a box: draw it as a face just proud of the surface it sits on,
  or it z-fights the box it is a label for.
- **Nothing may sit within 2 cm of another surface.** A phone's depth buffer
  resolves about that much at the far plane, so a pane laid 4 mm off a wall, or
  a roof box 1 cm inside the body, tears into diagonal stripes of the colour
  behind it. That is what turned the car greenhouse and the tram windows into
  corduroy. Build the glazing as **runs** instead: pillar, glass, door, glass,
  all at one width, so the glass is the wall and the pillar is the wall and no
  two surfaces share a plane to fight over. `windows()` in the buildings does
  the same thing with `OUT = .13`.
- **Props are part of the static chunk mesh**, so their triangles are the
  city's triangles. `tools/test-game.py` holds a full 16-square rebuild under
  25 ms; a 1723-prop board with a four-sphere tree at 8x5 came in at 44 ms.
  `sphere()` takes `seg, rings` for this: props draw at 4x3 and 3x2, buildings
  keep the 8x5 default. Check the number with `Sofia3D.counts.city` before
  adding anything to a tree.
- **The actor flag is what keeps a coat off a brick wall.** `uActor` makes
  `lit()` return 1.0, so cars, walkers and trams neither read the shadow map
  (their own panes sit millimetres apart and the map tears them) nor take the
  brick/stone/tile textures.

## Invariants and gotchas

- **Art ids must resolve through `BUILDINGS[type].art`** — `getSprite` does this
  lookup, so a landmark with `art: 'nationaltheatre'` works even though its id is
  `theatre`. Never call `SPRITES[id]` directly.
- **`flatRoof` must not repaint the walls.** It used to call `box()`, which erased
  every window drawn before it. It now draws only the top face + parapet.
- **Signs are deferred.** `p.signLater(...)` queues a sign; `getSprite` flushes the
  queue after the main draw so roofs/awnings cannot cover it.
- **Economy advances only through `endTurn()`.** Tests should call `g.endTurn()`
  (or set `b.buildEnd = g.turn`) — looping `tick()` will no longer finish anything.
- Sprites are drawn with a per-sprite `maxH`; taller buildings need a bigger
  `maxH` or they clip at the top of the canvas.
- `#dock` hides during build mode; `#build-bar` takes over.
- CSS uses `--vh` (set from JS) rather than `dvh` for old WebViews.

## Versioning / release

1. Bump `VERSION` in `tools/build-apk.sh`, `versionCode`/`versionName` in
   `android/AndroidManifest.xml`, and `version` in `game/js/main.js` (it is what
   the in-game settings sheet shows).
2. `bash tools/build-apk.sh`.
3. Create a GitHub release tagged `v<version>` and upload `dist/*.apk`.
4. The README links to `/releases/latest`, so no README edit is needed.

The signing keystore is committed at `android/keystore/sofianights.jks`
(alias/password `sofianights`). Keep it, or future APKs will not upgrade over
installed ones.

## Toolchain gotchas

- The build needs `javac`, `zip` and `apksigner`; on a fresh Debian box:
  `sudo apt-get install -y openjdk-21-jdk-headless zip`.
- `tools/make-icon.py` renders the launcher icon (Kazanlak rose) with headless
  Chromium — no Pillow/ImageMagick. It writes `tools/icon.svg`, `docs/icon.png`
  and every `mipmap-*/ic_launcher*.png`.
- `tools/test-game.py` covers the gameplay and the renderer, including a CDP
  touch pinch that asserts the zoom anchor does not drift, an A/B of the
  occlusion pass measured on the screenshot, and the watchdog's own frame
  times. `tools/quality-check.py` is the acceptance run for the look: colour
  count, edge density, contrast, clipping, occlusion strength, the near/far
  vertex split and a frame-time floor, each with a threshold it must beat.
- `$GITHUB_TOKEN` may be absent/expired in a sandbox; the git credential helper
  token still works for the REST API:
  `TOK=$(printf "protocol=https\nhost=github.com\n\n" | git credential fill | sed -n 's/^password=//p')`.

## Release notes

- GitHub rejects a second asset with the same name on a release (HTTP 422).
  Delete the old asset first, then upload.
- `POST /releases` with a `target_commitish` of a bare SHA returns 422
  ("tag_name is not a valid tag"); pass a branch name (`main`) instead.
- Delete a release that shipped a visible bug rather than leaving it up: the
  download page sorts by date, and people install the newest APK they see.
- Move the tag when you rebuild: `git tag -f v<ver> HEAD && git push -f origin refs/tags/v<ver>`.
- Currency is **euro** (Bulgaria adopted it in 2026). The internal resource key is
  still `coins`, but every label and glyph shows `€`.

## The street's furniture in 3D

The street is drawn at roughly seven times life size — a walker is .49 tiles
tall — so what reads is the *ratio*, not the metres. Keep these proportions:

- a walker is about eight heads tall, and the shoulders are a little over
  twice the head's width (`shW` .102, head radius .052, both times `k`). A
  wider shoulder or a bigger head turns the crowd into bobbleheads;
- the chest is two tapered tubes — waist, then ribcage — closed by a dome. One
  cone from hip to shoulder leaves a flat lid that reads as a shelf with a
  head standing on it;
- the arms hang just outside the shoulder (`shW * 1.03`), or the sleeve
  disappears into the coat;
- a car is .51 tiles long, .21 wide, and the roof is .31 above the road. The
  greenhouse is inset from the sills by .036 and set back from the bonnet; a
  cabin as wide as the body is what made the cars read as crates;
- a signal head is a housing on a wider backboard, and the three lamps fill
  over half its width. `trafficPhase()` drives both the 2D head and the 3D
  lenses, so the 3D lights cycle green/amber/red on their own — do not add a
  second clock.

## The tramway in 3D

The lines are the real Sofia ones, cut to the unlocked board, so most of each
crosses land the player has not built on. The 2D board draws them as map
lines and that reads fine; in 3D a car standing in a field reads as a bug.
`render3d.js` therefore draws a car only where `onStreet()` finds paving
within a tile, and gives the street through the same crossroads a line of its
own (`streetSpan`/`crossTrack`) so the two meet at the junction. Do not filter
`Trams.fit` itself — the 2D network and its tests need the whole line.

## Traffic and pedestrians

- Cars follow each other: `carAhead()` + `CAR_GAP` (1.3 tiles) keep a queue, and
  `c.hold` marks a car that stopped for someone. A held car is skipped by
  `vehicleAt()`/`vehicleNear()`, so people walk past it — that is what stops the
  car/pedestrian deadlock.
- People wait at the kerb (`vehicleNear` inside `moveTo`) instead of stepping in
  front of a moving car, cross in groups capped by `MAX_CROSSING`, and hurry while
  on the tarmac. `clearOfRoad()` shoves anyone who idles on any road or rail tile
  back onto the nearest pavement — queues (`queuePoint`) and photo spots must never land
  there in the first place.
- Anything already committed (waiting > 2.5 s, or closer than 0.6 to a lane
  centre) is allowed to finish crossing; without that the crowd at the kerb locks
  itself in and traffic never restarts.
- The tram holds for anyone on the rails (`tramPedAhead` returns the ped) and
  clears them after 4 s, so it can never be stuck for good.
- Waiting at the kerb is not being stuck: `moveTo` records *why* it held
  (`p.waitFor`), and only a crowd (`'crowd'`) feeds the stuck timer. Feeding
  traffic waits into it made walkers abandon the errand one tick before the
  commit timer let them cross.

### Which walker you are looking at

There are three, and only one of them is the crowd on a phone:

- `person()` — tapered limbs, knees, swinging arms, a sphere head. Built on the
  CPU every frame, so it is used for the **nearest eight** walkers only
  (`actors()` sorts by distance within `max(10, min(16, cam.dist * .4))` tiles).
- `pushPerson()` — the same figure in instanced boxes, one box per part, turned
  to the walker's heading by the per-instance `aYaw` in `INST_VERT`. This is
  what every other walker is drawn with whenever `ANGLE_instanced_arrays`
  exists, which on Android is always.
- `personFar()` — boxes into the vertex stream, the fallback when instancing is
  missing.

So changing `person()` alone changes nothing you can see on a device. Change
`pushPerson()` with it, and keep the two figures the same shape.

## Camera

- `worldToScreen`/`screenToWorld` are the only projections; both go through the
  `hh`/`th` getters so the tilt (`pitch`, 0.78–1.22) scales the whole ground plane
  consistently. Never use `HH`/`TH` directly in scene code.
- Tilting must hold the world point under the screen centre still; the update loop
  rescales `cam.y` by `hh1/hh0` to do it.
- `render3d.js` draws the same city in WebGL and is the view the game opens in
  (`g.view3d`, toggled by `#btn-view`, saved with the save). It reads `game` and
  `renderer` directly and must never own simulation state. The static city mesh
  is rebuilt in `build()`; people, cars and the tram are rebuilt into a reused
  dynamic buffer every frame in `actors()` and drawn with instancing.
- **Roads read as streets, not tiles.** `groundTiles()` lays the grass base
  and a narrow stone kerb at each road edge; `streetRibbons()` draws every OSM
  way as a ribbon in the ground layer. The gameplay ribbons sit at y=.015
  (below the kerb, so the road is recessed); the decorative lanes sit at y=.15
  (above the kerb) with a negative emissive so snow does not erase them. Do not
  go back to painting whole road tiles as grey diamonds or pavement slabs.
- **The glass is the board's glass.** `gestures()` in `render3d.js` binds the
  pointer events on `#gl3d`: one finger pans, two pinch and pan together, a tap
  picks a tile, a double tap zooms, the wheel zooms at the cursor. It must not
  orbit yaw or pitch — the camera is the board's camera and rotating it breaks
  the 2D/3D agreement that the whole view rests on. Pan and pinch are
  **anchored**: the ground point grabbed at the start of the gesture is held
  under the finger (`hold()`), because an incremental pan drifts as soon as the
  zoom changes under it. `Sofia3D.panScreen`, `zoomAt`, `groundAt` and
  `gesture()` are exported for the tests, which dispatch real `PointerEvent`s.
- **Chunked static mesh.** `build()` does not make one buffer: the board is cut
  into 24-tile squares (`CHUNK`, `chunks` keyed by `chunkKey(x, z)`), and each
  square owns two layers — `g` (roads, kerbs, markings, field patches: rebuilt
  only when a road under it changes) and `v` (buildings plus the trees between
  them). A square is rebuilt only when its signature changes: an FNV hash of the
  roads under it, the `shadowOK` mode, `meshRev`, and the hash of every building
  standing on its tiles. Keep that signature complete — a stale square is an
  invisible building — but do not make it depend on neighbouring tiles, or every
  house on a border repaints two squares. Trees are cached per tile in
  `treeCache`; buildings in `bCache`. `drawCity(eye)` culls squares by their
  measured bounds, and the shadow pass draws only squares within 40 tiles of the
  camera target. `counts.lastBuild` reports how many squares a rebuild touched.
- **Landmark models.** All 24 landmarks have one: `game/assets/models/*.glb`,
  built by `tools/make-landmarks.py` (a tiny glTF writer plus lathe/arch/onion
  helpers) and read by `js/gltf.js` — one scene, one primitive,
  POSITION/NORMAL/COLOR_0 plus the `_EMISSIVE` attribute the generator writes.
  `wantModel(type)` returns a promise and is called from `build()` the first time
  a landmark of that type stands; the arrival drops only that type's `bCache`
  entries, bumps `meshRev` and sets `rebuildQueued`, so a street of landmarks
  arriving together costs one rebuild on the next frame. `Sofia3D.loadModel(type)`
  exposes the promise. A type in `MODELS` is drawn by `emitModel()` and skips the
  procedural geometry entirely. Models are authored for a 3×3 plot, ground at
  y=0, and fitted by their bounding box, so re-run the generator after changing
  one.
- **Facades: depth, furniture and material.** Three passes do the work at street
  zoom, all inside `facade()`/`balcony()` in `render3d.js`:
  - `windows()` draws a real hole, not a painted rectangle: the frame stands
    proud of the wall, four reveals step back to a glass plane set halfway
    down, and behind the glass sit a floor line, a curtain and a silhouetted
    plant or lamp. The interior is unlit when the room is dark and warm when it
    is lit, so a window reads as a room from an angle.
  - `balcony()` hangs a slab 2 m deep with a railing of three horizontal bars
    (not balusters — a fence you cannot see through makes the furniture
    pointless) and fills it with props at real sizes: a table and two chairs, a
    flower box on the rail, a potted plant, a parasol and a line of washing,
    each chosen from a hash of the balcony's position so no two match.
    `const M = 1/6` is the metre: a floor is .5 units to 3 m, so anything
    smaller than `M` is doll's-house furniture and reads as nothing.
  - Wall relief is a normal map, not a texture: `bumpCanvas('brick' | 'stone'
    | 'tile')` builds a height field at boot and takes its normals from the
    field's own gradient. Three separate textures, **never one atlas** — an
    atlas has to be wrapped with `fract()`, and `fract()` breaks the derivative
    the sampler uses to choose a mip, which draws a bright seam along every
    tile edge. One tap per face, chosen by the face normal and the wall paint
    (warm render is brick, pale limestone is ashlar, the rest plaster), plus a
    cavity term so mortar reads even out of the sun. The ground is skipped: it
    covers half the screen and has its own grain. `Sofia3D.bump` turns it off,
    and `noteFrame()` does that by itself on a phone that cannot hold 25 fps.

- Camera model: `cam = { yaw, pitch, dist, tx, ty, tz }`, eye on a sphere around
  the target, `perspective(.72, w/h, .5, 700)`. `groundAt(px, py)` unprojects a
  tap onto y=0 and returns the tile — that is what `orbit()` uses for picking.
  `setTarget(x, y)` moves the look-at point. `focusCity()` is what `UI.open3D`
  and the ◎ button call: it centres on the *median* building, sizes the fit from
  the 15–85% box, and never pulls back past 96 tiles — a sprawl that cannot fit
  the screen is looked at from inside it, because past that distance the fog
  leaves the player staring at empty sky. Zoom is clamped to 10–96 everywhere
  (`zoom(f)` is what the +/− buttons and the wheel use).
- Shadow map: the sun renders every visible square and `dynV` into a 2048² RGBA8
  target with packed depth (`DEPTH_VERT`/`DEPTH_FRAG`), and the main pass samples
  it with 3×3 PCF and a slope-scaled bias from `vNrm`; the nine-tap average goes
  through `smoothstep(.30, .92)`, which is what turns the staircase into a
  penumbra. `shadowPass()` must hand the framebuffer back to `sceneTarget`, not to
  null — it runs in the middle of a frame now that the scene has its own FBO.
  If the depth target or the instancing extension is unavailable, `shadowOK`/`ext`
  go false and the renderer falls back to the hull shadows.
- **The graded path.** `frame()` draws into `sceneFBO` (`ensurePost()` sizes it to
  the canvas), then `bloomPass()` runs a bright pass at a quarter of the
  resolution and blurs it across and down, and `composite()` blends the bloom,
  rolls off the highlights, applies a split tone, saturation, grain and a
  vignette. `Sofia3D.post` reads and writes whether that chain is live;
  `noteFrame(ms)` is the watchdog — the frame turns the chain off by itself if
  the smoothed frame time stays above 32 ms for 120 frames, and it ignores the
  first 2.5 s after `start()` because that is shader compiles and model
  arrivals. Anything new that renders must draw into `sceneFBO` (bind
  `sceneTarget`) or it will be wiped by the composite.
- **The render ladder.** A frame that draws nothing is indistinguishable from a
  frame that draws only sky, and that is exactly what one phone reported. So
  `probe()` reads nine 12×12 patches of the canvas back every ~1.8 s and asks
  whether they differ by 8 luminance levels; if they do not, it steps down:
  rung 0 graded + occluded, rung 1 graded without the depth texture and the
  occlusion, rung 2 straight to the canvas, and after that `onFallback` hands
  the player the 2D city. `Sofia3D.diag` is the report the settings sheet
  prints (renderer, rungs, spreads, fault). Do not remove the ladder to "clean
  up": it is the only thing standing between a driver quirk and a blue screen.
  `frame()` also wraps `build()` in try/catch and records the message in
  `fault` — one throw must never leave the city empty for the rest of the
  session.
- **Ambient occlusion.** `sceneFBO` carries a real depth texture, not a
  renderbuffer, when the device has `WEBGL_depth_texture` (`depthTexOK`).
  `aoPass()` reads it at a quarter of the resolution, reconstructs view-space
  positions from the projection constants, builds the normal from two more
  depth reads, and takes eight spiral taps per pixel; a separable blur with the
  bloom's own `blurProg` hides the taps, and `composite()` multiplies it in
  under `uAO`. Do not go back to `dFdx` for the normal: mediump noise there
  turned every frame black. `ssaoOK` is false without the extension and the
  pass is skipped; `Sofia3D.ssao` is the A/B switch. The program is built after
  `ssaoOK` is set in `setupPost()` — building it before made it null in silence.
- **Landmark meshes are typed arrays.** `emitModel()` returns a `Float32Array`
  of the placed mesh and `bCache` holds it; `buildCity()` assembles the square
  from the small JS array of procedural parts plus those arrays with
  `Float32Array.set()`, and `uploadLayer()` hands the result straight to
  `bufferData`. Do not push model vertices through the array sink again: 820k
  `push` calls in the cathedral's square were 34 ms of a 40 ms placement.
- **Level of detail.** `detail` is 1 or 0 while a square builds, and the fine
  parts of a building (`facade()`, roof furniture, church corner domes, small
  props) sit behind it. The level is part of the square's signature and of the
  `bCache` key, so a near and a far version of the same building can coexist.
  `lodWanted()` holds the hysteresis band (46 tiles out, 38 back); the frame
  only asks for a rebuild when a square actually crosses it. The sky is its own program (`POST_VERT` + `SKY_FRAG`,
  one full-screen triangle) and is drawn before the city with depth off.
- **The camera is the board's camera.** The 2D view is a 2:1 isometric
  projection (`worldToScreen`: one tile right is `HW` across and `HW/2` down),
  which is a camera at 30 degrees of elevation with a 45 degree yaw, seen
  orthographically. `camMatrix()` in `render3d.js` builds exactly that:
  `ISO_PITCH = PI/6`, `ISO_YAW = PI/4`, `ortho()`. `frame()` and `project()`
  must both go through `camMatrix()`, and `groundAt()` has a separate branch
  for the orthographic tap ray (parallel rays, sliding origin). Switching to a
  perspective camera, or to a steeper pitch, makes the same building land in a
  different place than on the board, and that is the "rendered in the wrong
  place" bug. `test-game.py` asserts the two slopes agree to .02.
- **`focusCity()` frames the buildings, not the bounding box.** The box is a
  diamond and its corners are empty grass; fitting them threw away half the
  screen in portrait. It also starts from the 2D board's own tile size
  (`renderer.worldToScreen`), so switching views keeps the city the same size.
- **A building is its prop.** `emitBuilding()` draws a box, a roof and a
  facade; what makes a sawmill not a rose garden is `props()` — logs, a plank
  stack and a chimney for the mill, beds and a pergola for the roses
  (`groundProps()` for plots with no roof), a silo and crop rows for the farm.
  Arts in `YARD` pull the building back from the street so the prop has a strip
  to stand in; without that the prop hides inside the walls. Add a case when
  you add an art, and add the art to `test-game.py`'s "each art draws its own
  mesh" list if it should be distinguishable at a glance.
- **Decals are 3 cm proud, not 3 mm.** Mobile depth buffers are 16-bit: at the
  1400-unit far plane that resolves about 2 cm, so the window frame, pane and
  mullion are spaced 0.012 apart in `windows()`. Anything finer comes out as
  static. The same applies to any new coplanar overlay.
- **A plot under construction is drawn.** `emitSite()` renders earth, a rising
  shell, scaffold and materials for `b.state === 'build'`, with the progress in
  the cache key. Skipping these made 3D disagree with the board about what was
  on a plot.
- **Contact shadows.** `groundTiles()` darkens the tile beside a wall and lays a
  penumbra quad along it, and it skips the tiles a building stands on. It needs
  `blocked`, so the street layer is rebuilt when a wall lands in or beside the
  square — `blockOlder()` hashes the blocked tiles of the one-tile halo. That is
  the *only* neighbour dependency the street signature may have.
- **Rebuild cost.** Placing a house rebuilds one square, not the board: an idle
  rebuild is the sixteen-signature hash (about 0.2 ms) and a placement is that
  plus one square's buildings and trees copied out of `bCache`/`treeCache`
  (1–10 ms depending on how packed the square is, in headless Chromium). The
  cache keys must cover everything the geometry depends on — add to them rather
  than letting a building go stale. Hull shadows are the exception:
  `castShadow` bakes `sun.dir`, so it only runs when the shadow map is
  unavailable.
- **Shader precision: every stage is `precision highp float`.** A varying or
  uniform shared between stages must carry the *same* precision in both, and a
  vertex stage's default is highp while a fragment stage's default used to be
  mediump here. Desktop ANGLE resolves that quietly; Adreno does not — it
  refuses to link, `start()` returns false, and the player gets a blank canvas
  that reads as "blue sky". That is exactly what happened on a Galaxy S25
  (Adreno 830, Chrome 158): `vCol`, `vUV`, `uEye` and `uSunCol` were highp in
  the vertex stage and mediump in the fragment stage. Keep every fragment stage
  on highp, and run the static check in `test-game.py` ("shader stages agree on
  precision") after touching any GLSL. A link failure now returns `false`,
  nulls `prog` so the next attempt really retries, and is reported through
  `Sofia3D.lastError` and the diagnostics sheet.
- Geometry goes through `tri`/`quad`/`triN` into `out`, which points at a chunk
  layer during `build()` and at `dynV` during `actors()`; vertex layout is pos,
  normal, colour, emissive (10 floats). `em` is what makes windows and lamps glow
  at night. `triN` takes a normal per corner and is what makes domes, drums and
  tree crowns look round: use it for anything curved, `tri`/`quad` for walls.
- Building art comes from `BUILDINGS[b.type].art`, never `b.art` — instances only
  carry `type`. `ART` maps an art id to a roof kind (`gable`, `hip`, `dome`,
  `flat`, `none`); unknown ids fall back to a flat roof.
- `sun` is recomputed every frame from `game.dayTime()` / `nightFactor()`, so the
  3D light, sky, fog and lit windows agree with the 2D city. The sky is a shader
  fed from the same clock; weather (rain, snow, mist, storm flashes) comes from
  `game.weather` and is drawn as instanced boxes around the camera.
- The 3D canvas renders at most at 1.5 device pixel ratio; the shader does the
  lighting per vertex and the fog per fragment.
- Pedestrians are separated in `separatePeds()` after every update, using the grid
  from `buildPedGrid()`. Boarders are obstacles but are never pushed; queue members
  are nudged gently so they still reach their slot. `queuePoint()` must always
  return a distinct point per slot — a shared fallback piles the whole line onto
  the door.
- A pedestrian counts as arrived within 0.28 tiles, not 0.12: a queue in front of
  a door would otherwise keep everybody circling for ever.

- `geo.js` is the real city. `GEO.anchor` (42.6930, 23.3280 — the City Garden)
  maps to tile (48, 48), one tile is 25 m, so the 96-tile board is 2.4 km of real
  Sofia. `geoToTile()`/`tileToGeo()` must stay exact inverses; the tests check it.
  Every entry in `PLACES` keeps its true lat/lon, a boundary radius `r` in metres,
  a reward, and `build` — the building id that `buildHere()` raises on arrival.
- `SofiaGeo` owns the position: `on` mirrors `game.geoOn` (persisted with the
  save), `fix` is `{lat, lon, acc, ts, tile}`, `update()` is the only way in.
  On Android `AndroidGeo` (MainActivity `GeoBridge`) streams fixes from
  `LocationManager`; in a browser it falls back to `watchPosition`. Nothing is
  uploaded — see `docs/real-city.md`.
- Visits are four a day per place, two hours apart, ledgered in
  `localStorage['sofia.geo.v1']`; `canVisit()` is the single source of truth and
  returns `{ok, left, wait, reason}`.
- `buildHere()` calls `game.place(type, x, y, true, true)` — `free` and
  `anywhere` — so a walked-to landmark ignores the district lock but still needs
  free ground; it spirals outwards to the nearest free plot.
- The overlay is `renderer.drawGeo()`: dashed rings on each boundary, a gold ring
  and label on the target, a dashed line to it, and a pulsing dot for you. It
  draws only when `SofiaGeo.on`.

## The crowd

- The 3D crowd is the one binary art in the project: `game/assets/sprites/ped0..3.png`,
  four figures baked in Blender with MakeHuman/MPFB2. `tools/peds/` holds the
  pipeline (`human.py` bakes, `atlas.py` stacks, `scene.py` is the camera and the
  lights) and `tools/peds/README.md` the recipe.
- The sheets are 1024x2048 so WebGL 1 can mipmap them: eight rows of directions
  (row 0 walks at the camera, row 4 away) by eight columns of walk frames.
  `pedRow()` maps a walker's heading to a row; a change to `cam.yaw` or to the
  bake's pivot breaks that mapping.
- The bake's swing frames (columns 2, 3, 6, 7) lift the knee almost to the
  waist; head-on that reads as a kick. `pedColumn()` therefore steps through
  `PED_WALK = [0, 1, 4, 5]` — feet together, one foot back, together, the
  other back — which keeps the contact poses and drops the lift. `tools/peds/human.py`
  now bakes a small knee bend as well, so a future re-bake does not need the
  subset.
- `PED_SHEET.tall`/`.foot` map a frame back onto the world: the frame is 2.15 m
  of the bake's ortho height with the ground 0.125 m above its bottom, scaled to
  `PED_S` (0.52) — the height of the walker `person()` used to build.
- Peds are drawn in one pass per sheet after the decals, with a soft blob shadow
  on the ground first (sprites cast nothing into the shadow map). `counts.crowd`
  reports what the pass drew, which is what the suite checks.
- If the sheets fail to load, `PED_SHEET.ready` never reaches `n` and the old
  jointed walker and instanced boxes still draw the crowd.

## Style

- Vanilla JS, no dependencies, no build step for the game.
- Bulgarian and English strings live in `game/js/i18n.js`; new UI text must be
  added to both dictionaries.
- Keep the art procedural — no binary image assets for the city; the baked crowd
  sprites are the single exception, and they are generated, not painted.

## Shipping

`tools/build-apk.sh` stages `game/` into `android/app/src/main/assets/www`,
compiles, signs with the repo key and writes `dist/SofiaNights-<version>.apk`.
`tools/publish.sh` pushes and attaches that APK to the `v<version>` release.
The sandbox's git credential expires after twelve hours; when `git push` asks
for a password, the token has aged out and a fresh one has to be pasted in.

## The vehicle bake

`tools/cars/vehicle.py` builds the traffic in Blender — `sedan`, `hatch`, `van`,
`taxi`, `police`, `semi`, `tram` — and renders each from eight bearings at the
game's own orthographic eye (`yaw π/4`, `pitch π/6`). `tools/cars/atlas.py`
stacks the frames into `game/assets/sprites/veh_<kind>.png`: 512×256 for the
cars, 1024×512 for the lorry and the coach, four columns by two rows, and it
prints the `cell`, `sheet` and `foot` the renderer's `VEH` table wants.

`foot` is the height of the wheels above the bottom edge of a cell, as a
fraction of the cell — the same sense as the crowd sheet's `foot`, and the
number `vehQuad` needs to land the wheels on the road rather than through it.

White bodies are baked neutral and tinted at runtime by dividing the paint the
traffic model picked by the body's own grey; the taxi, the patrol car and the
coach carry their livery in the bake and are drawn untinted. `tramCar` pushes
its coach onto `tramQueue` instead of building geometry, and the sprite pass
draws the queue after the cars.
