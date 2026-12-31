# SofiaNights 4.0 — Living Sofia: remaining phases master implementation handover

> **Current roadmap order (owner-approved 27 December 2026):** [docs/roadmap-current.md](roadmap-current.md) supersedes this historical handover's phase numbers, sequence, tooling and proposed release versions. Finish Phase 3 and official live transit #25 before starting Phase 4 Project Atlas (#5). Then complete Walk Sofia (Phase 5), Atmosphere (Phase 6) and Citizens (Phase 7) on the verified native Rust/wgpu/Vulkan foundation. Original feature scopes and checked evidence below remain historical behavior references; revalidate native parity and use Smålänning/GitHub, not Codex or Astra.

**9 December 2026 • Phase 2 finish, Phases 3–6 • autonomous Codex CLI execution**

Repository: https://github.com/joelmandell/SofiaNights  
Engineering baseline: `803cc3cea2501f222fce345ad2536b5c08471bbe` (main)  
Latest published release verified at handover: v3.26.1, Android versionCode 53  
Latest baseline quality run: https://github.com/joelmandell/SofiaNights/actions/runs/48331189883

## 0. Mission and explicit authority

Finish the entire original roadmap, starting from the actual current main. This is an implementation specification, not a request for another plan. Use Blender/MPFB for actual game asset inspection or fixes and an Android emulator for real APK installation, interaction, screenshot/video review and regression tests. Work continuously through the phases; do not stop after the first milestone. At the end of **each completed phase**, integrate the tested changes into main, increment the version, produce a signed upgrade-compatible APK through the established release workflow, and publish a new GitHub release. Verify the release, then immediately continue with the next phase.

The owner explicitly authorized phase-by-phase main integration and new APK/GitHub releases in this handover. This supersedes older Phase 2 documents' temporary instructions to keep the work on a branch and never publish. It does NOT authorize signing key replacement, deletion of saves, bypassing CI or releasing a known broken build. No force pushes, overwriting existing releases/tags, unreviewed external binaries, unrelated rewrites or secret exposure. Use the existing GitHub repository and signing identity. No release is requested for this documentation-only handover commit.

### Original six-phase roadmap

| Phase | Objective | Current state |
| --- | --- | --- |
| 1 — Stability and architecture | Reliable shared engine, walking, save migration, rendering and release safeguards | Existing v3.26.1 baseline; remaining validation carried forward |
| 2 — Proper 3D assets and model pipeline | Recognizable Sofia art, real character/vehicle assets, GPU animation and cross-view consistency | Advanced; finish open gates below |
| 3 — Living traffic simulation | Lane-level city traffic, believable turns, yielding, live transport and conservative arrivals | Some foundations already exist |
| 4 — Immersive first-person exploration | Walkable, legible, interactive Sofia at street level | Camera, walking and sensors exist; extend and polish |
| 5 — Environmental effects | Coherent Sofia weather, day/night, seasonal atmosphere and street lighting | Weather, sky, shadows and postprocessing exist |
| 6 — Citizens with daily routines | A city whose inhabitants have understandable destinations and daily patterns | Current pedestrian simulation is an initial foundation |

The phase names and broad scope preserve the original recommendation. Specific implementation tasks, acceptance thresholds, release numbers and detailed feature boundaries below are proposed engineering choices for this execution. Adjust only when evidence or a dependency makes an alternative necessary; record the reason. Do not invent a Phase 7 or add multiplayer, unrelated backend services, paid APIs, monetization or LLM gameplay.

## 1. Start from the real checkpoint

### 1.1 Read these sources in full

- docs/phase-1.md, docs/phase-2.md, docs/phase-2-completion-handover.md (detailed Phase 2 goals), docs/phase-2-completion-results.md (historical ledger), docs/phase-2-device-qa.md, docs/3d-roadmap.md, docs/real-city.md and docs/BUILDING.md.
- game/assets/actors/README.md and reviewed-manifest.json; tools/peds/README.md; actual Blender and installer sources.
- .github/workflows/quality.yml and apk-release.yml; tools/build-apk.sh, verify-version.py, verify-signing.py.
- The latest git log and CI job logs. Older docs contain stale descriptions (e.g. empty asset manifest, old sprites, old no-release rule); current source and this master handover govern.

### 1.2 Verified Phase 2 inventory and engine baseline

76 distinct GLB files are committed, 28,686,792 bytes (~27.4 MiB raw), comprising 36 pedestrians (24 summer/mild, 12 winter/cold), 16 passenger/taxi/police bodies, 10 commercial bodies, 8 buses/trolleybuses (5/3), and 6 trams. The reviewed source manifest records provenance. All file Git blob hashes are distinct; that alone does not establish visually distinct geometry. The character exporter uses a 31-joint reduced MPFB rig, idle and 12 walking samples. There are also 24 landmark GLBs, 36 shared residential profiles, three bakery and four other storefront designs, 18 vegetation and 42 furniture recipes. No quota expansion or re-bake of all 76 actors is needed unless review exposes defects.

The post-merge fixes on main are important: deterministic directed roundabout fixture; strict skeletal hierarchy/animation parsing; real 32-joint GPU bone palette deformation (96 vec4 rows) and CPU fallback; shared static rest/joint/weight buffers; removal of full-pose CPU cache; corrected decoded BIN/palette accounting; shared environment compiler; close-view board sprites from the actual actor geometry; stable actor identities; vertical sole grounding; runtime photo/umbrella two-bone arm IK on imported rigs; asset audit script and controlled action fixtures. Keep these improvements. Prior contract and visual CI passed actual GPU-skinned actors; device performance and human review have not been established.

### 1.3 First blocker — fix before any other development

Latest run 48331189883 has a failed contracts job (148399826452). The new tools/phase2-inventory.js evaluates actorassets.js before imported-assets.js in a single Function, causing **ReferenceError: Cannot access 'SofiaActorManifest' before initialization**. Fix the module evaluation order so imported-assets precedes actorassets; verify the actual command, do not remove or bypass the inventory audit. Then run the entire audit. It may identify geometry-only duplicates despite distinct blob hashes: examine the reported IDs, fix only affected actual shapes if necessary, retain provenance. A position hash is necessary evidence of distinct geometry, not sufficient artistic approval. The visual job was still in progress at handover. Inspect its actual latest conclusion and fix any action-scene regression. Do not assume the previous green SHA establishes the current head.

Review the prior deterministic roundabout fixture and traffic assertions; preserve them. Do not rely on rerunning until a flaky test happens to pass. Retain all existing inventory, save and traffic assertions.

### 1.4 Workspace procedure

```sh
git status --short
git fetch origin --tags
git log -10 --oneline origin/main
git rev-parse origin/main
gh auth status
gh run list --branch main --limit 8
gh release list --limit 10
node --version
python3 --version
blender --version
adb devices -l
emulator -list-avds
```

**Owner update, 26 December 2026.** Work directly on `main` across all phases. See [HANDOFF27.md](../HANDOFF27.md) before resuming. Preserve local changes and fetch `origin/main` before editing. Coordinate shared files across agents. Use incremental commits and normal pushes to `main`. Keep release checks and phase acceptance separate from routine development pushes.

## 2. Shared execution contract for every phase

### 2.1 Architecture invariants

- One simulation state; both renderers read it. No duplicated traffic or citizen simulation, no rendering side effects that change gameplay, no random visual identity on every draw.
- Geographic mapping remains 25 m/tile, 96x96 board, existing City Garden anchor and geoToTile/tileToGeo. Existing art is stylized and larger than geographic scale. Preserve saved plot coordinates, road/rail masks and collision contracts; do not silently make a geographical scale migration. New large-board work is not in this roadmap unless strictly needed to fix a bug.
- Preserve save compatibility, resources, completed production, building variants/levels, original turns, custom paving, geo visit ledger and backup behavior. Any new persisted fields must be additive, versioned/defaulted, and covered by old-save tests. Never use real user save data as a disposable fixture.
- Offline first. Existing public live GTFS and weather feeds are optional; missing/partial/stale/denied network, location or sensor access cannot stop game startup. Never misrepresent simulated or extrapolated positions as exact observed live data. Use current public, permitted source and attribution; do not silently change snapshot geometry while building a release.
- Keep vanilla HTML/JS/WebGL and Android WebView; use capability checks and graceful fallback, not assumptions about WebGL2 or desktop GPUs. New assets must have reviewable licenses. Raw sources and intermediates stay outside APK runtime. No external runtime download needed for game art.
- Continue strict actor caps: eight detailed imported people + eight detailed vehicles per frame, <=24,000 triangles for each class, <=3,000 triangles per imported near body, 24 MiB registry decoded typed buffers, 12 MiB combined static/morph/skin GPU buffer cache, <=2 in-flight actor loads. Bounded sprite/mesh/route caches; measure transient and whole-process memory separately. Changes to these caps require measured rationale, not merely a failed test.
- Game remains usable if optional rendering effects, skin shader, live feeds or native sensors fail. Render only active view, stop hidden/background work, release obsolete resources and handle context loss.

### 2.2 Progress and testing ledger

Create docs/living-sofia-progress.md on the first implementation commit. For every phase include baseline SHA, exact scope, dependency versions, proposed changes, completed/partial/blocked/waived task checklist, test and visual evidence, known bugs, measured results, release tag/URL and final remote SHA. Update it after each working milestone and release. Keep a phase-specific results file (docs/phase-3-results.md etc.) if details become lengthy. Update existing historical Phase 2 ledger rather than deleting it. Mark user visual/physical handset approval separately from emulator and CI. Every claim needs evidence; no unsupported completion percentage.

Run focused tests during each slice, all contracts and browser smoke at phase gate. Add new tests to both .github/workflows/quality.yml and apk-release.yml and ensure workflow triggers cover relevant generator/tool changes. Test in CI's Node 22/Python 3.12 environment even if local versions differ. The baseline command sequence:

```sh
set -e
for f in game/js/*.js tools/test-*.js; do node --check "$f"; done
for t in traffic walk live phase1 save assets pedrig homes vehicleassets posecache environment imported-actors; do
  node "tools/test-$t.js"
done
node tools/phase2-inventory.js
python3 -m py_compile tools/actor_export.py tools/peds/human.py tools/cars/vehicle.py
python3 tools/verify-version.py
python3 tools/test-game.py
python3 tools/test-visual.py --out dist/visual
```

Use a venv as needed with pinned Playwright 1.51.0 and Pillow 11.1.0; install Chromium and allowed dependencies. Test offline fixtures and separate optional public-feed smoke. Do not weaken assertions, change golden images to cover a regression, or substitute source review for a running test. Add deterministic small unit fixtures and representative integration/stress scenes. If CI fails, reproduce the error, correct it, and obtain a new green result.

### 2.3 Blender actual art verification (required for relevant phases)

Use installed Blender 4.5 LTS (previous production used 4.5.17), MPFB2 2.0.18 and verified MakeHuman assets, or a compatible environment with documented versions. Locate executables and licensed source packs; no guessed paths or uncontrolled downloads. Use existing data-driven tools/peds/catalogue.json, tools/cars/catalogue.json, build-pedestrians.py, build-vehicles.py, tools/actor_export.py and installer. Read their actual --help/env parameters. Preserve real weighted GLBs and only regenerate affected assets. Correct vehicle exporter expects outdir and model when running old CLI. Runtime assets must be installed via reviewed-manifest.json and installer, never hand-edit generated imported-assets.js.

Implement or complete an offline Blender/GLB review gallery if absent. Render actual shipped models in front/side/rear/three-quarter, close anatomy, daylight/night/material views and a common size-reference scene. Use the actual skin clips, walk loop frame strips or short videos; include photo and umbrella from the in-game action path. Use transparent or neutral background, consistent camera, readable asset ID and dimensions. Generate contact sheets for all 76 bodies; 24 landmarks and representative home/shop/environment profiles as appropriate. Inspect the images with the CLI's actual image-viewing capability, fix malformed anatomy, kicking/foot skate, clipping, silhouette clones, wrong scale, mirrored normals/signs and ugly materials; repeat inspection. A generated screenshot is not automatically visually approved; log concrete observations, distinguish agent review from owner review. Keep candidate renders in dist/ or CI artifacts and commit reproducible gallery tool/config and review index. No placeholder art, fabricated approvals or asset count inflation.

### 2.4 Android emulator verification (required at every phase gate)

Use an existing isolated Android Virtual Device when available. Otherwise, with available SDK/permissions, install a supported Android system image and create a disposable AVD (prefer API 35 Google APIs, ABI compatible with host; choose actual installed image). Verify JDK 17/21, SDK platform 35, build-tools 35.0.0, adb and emulator. Inspect sdkmanager --list / avdmanager list avd; do not guess an image is installed. Prefer hardware acceleration when available; documented SwiftShader/software fallback is acceptable for functional QA. Do not change host security settings or use root to bypass restrictions. Emulator screenshots are real visual evidence, not measurements of physical phone FPS or thermal behavior.

Example commands, adapt to actual SDK and AVD:

```sh
emulator -list-avds
adb devices -l
# If not already running, launch a selected disposable AVD:
emulator -avd "$AVD_NAME" -no-snapshot-load -no-boot-anim
# Use a separate terminal; capture actual serial from adb devices.
adb -s "$SERIAL" wait-for-device
adb -s "$SERIAL" shell getprop sys.boot_completed
adb -s "$SERIAL" shell getprop ro.build.version.release
adb -s "$SERIAL" shell dumpsys webviewupdate
```

Build exact candidate source using tools/build-apk.sh and existing signing identity. Verify metadata and certificate before install. Check the actual manifest package. Install with adb -s "$SERIAL" install -r "$APK" on disposable test device. For upgrade QA install previously published compatible APK first, create fixture save, upgrade without clearing data, verify state and new features. No uninstall or pm clear on a personal device. Use adb shell am start with actual activity or monkey -p package -c android.intent.category.LAUNCHER 1 on test device; inspect Android app UI. Navigate via adb input, UIAutomator/accessibility or a test-only harness, not a fake screenshot. Exercise actual WebView, offline boot, touch gestures, first person, pause/resume and permissions. Test portrait/landscape (restore prior settings), route/live fallback and phase-specific features. Capture screenshots and short clips:

```sh
mkdir -p dist/android-qa
adb -s "$SERIAL" exec-out screencap -p > dist/android-qa/scene.png
adb -s "$SERIAL" shell dumpsys meminfo bg.sofianights.app > dist/android-qa/meminfo.txt
adb -s "$SERIAL" logcat -d -t 2000 > dist/android-qa/logcat.txt
# Optional short animation inspection:
adb -s "$SERIAL" shell screenrecord --time-limit 15 /sdcard/sofia-qa.mp4
adb -s "$SERIAL" pull /sdcard/sofia-qa.mp4 dist/android-qa/scene.mp4
```

Run the app on the emulator, visually inspect actual captures and use debugging/test-only injection when needed to set deterministic scenes. Do not ship unrestricted WebView debugging or fixture mutation hooks enabled in release. Inspect logcat for WebView JS/native crashes, render fallback, ANR, asset load failure and permissions. Test airplane/offline conditions safely on emulator; simulate GPS, compass and steps where supported (adb emu geo fix expects longitude then latitude; use test locations only), otherwise use pure/browser/native test fixtures and label sensor hardware verification pending. Repeat for each phase; compare before/after screenshots. Log emulator image, ABI, GPU mode, source SHA and APK checksum. If emulator cannot be launched after reasonable setup, state exact blocker and continue coding independent tasks; do not call phase release-ready or publish without required emulator evidence. Physical handset QA remains separately pending if no authorized device available; the owner permits emulator-based engineering/visual release verification, not false handset performance claims. On real hardware use docs/phase-2-device-qa.md (target sustained >=30 FPS, p95 near 33 ms; 60 FPS stretch) with comparable baseline and final measurements. Do not delay all subsequent development for an unavailable physical handset if emulator/CI and all other engineering gates pass.

## 3. Finish Phase 2 — proper 3D assets and model pipeline

Use docs/phase-2-completion-handover.md as detailed technical reference, but do not redo completed milestones. The new release instruction in section 8 overrides the old no-release policy. Prioritize evidence and visible residual work.

### P2.1 Inventory and integration quality

Fix the inventory TDZ blocker and all reported real failures. Run inventory across 76 models, exact counts, geometry-only hashes, sizes, bounds, triangle cap, skin format, clips, license and manifest mapping. Publish report as CI artifact. Check all model IDs reachable by actual registry selection and simulation spawn. Unique file names do not prove that every profile can render; deterministic asset gallery/scene must force each actual ID, log which was loaded and drawn, not merely a fallback counter. Detect orphan files, duplicate shape bodies, unused profile entries and missing season/class mappings. Use Blender only to repair deficient bodies or materials. Keep inventory target 76, 36 residential, 18 vegetation, 42 furniture and 24 landmarks. No blind re-generation.

### P2.2 Animation and resource acceptance

Relevant: game/js/gltf.js, actorassets.js, pedrig.js, posecache.js, render3d.js, render.js, sprites.js; tools/actor_export.py, tools/test-imported-actors.js, test-visual.py. The weighted GPU path exists, verify it in the emulator and browser rather than implement a second one. Test CPU fallback intentionally (capability simulation/debug setting on tests), malformed rigs, frame continuity, normal orientation, actual GPU vs CPU deformation agreement and context-loss/restart. Verify shared cache accounting includes actual rest/weights/indices/BIN/palette bytes, no expanded hidden full-pose arrays; profile transient parser/bake and whole-process memory. Check 10 view switches, 5–10 min dense play, portrait/landscape and pause/resume. Make GPU actor count and actual selected model IDs observable. If GPU shader can't run on emulator, diagnose and test fallback, distinguish emulator limitation from real defect.

Improve remaining **horizontal stance-foot sliding** and cadence, not only vertical sole height. Use actual stance positions and simulation velocity; preserve walk collision and geographic speed. Add sampled stance-lock/stride and loop tests; visually inspect short walking videos in side/front views. Correct knee, pelvis or arm poses only based on evidence. Test imported photo/umbrella transitions and accessory grips, eliminate body/pose popping during action change. Existing runtime IK is acceptable if visually convincing and continuous; additional Blender clips only if needed. Keep seasonal appearance stable and avoid identity changing when weather, LOD or view changes.

### P2.3 Finish cross-view parity, scale and environmental layout

Existing home/shop geometry is shared; do not rebuild. Correct residual 2D painter sorting/roof/sign issues, construction and snow/night overlays, stable variants and selection preview. Match park, garden, square and real transit stop arrangements across views: share placement descriptors/local transforms and existing 60 asset recipes, preserve plot bounds and rail/road clearances, use deterministic tree species/furniture choice. Check all recipe IDs reachable, including pine/shrub, fountain/planter/bin/bollard/shelter. Integrate actual stop furniture using safe sidewalk clearance, never obstruct lanes/rails/boarding. Improve far WebGL/2D actor representations from same source where feasible (cached directional low LOD or offline atlas) so crossing LOD does not look like a different person/car. Use compact bounded atlases rather than storing 76x all animation frames as full-size textures. Test true near/mid/far geometry and hysteresis, route decals, wheel contact and lighting.

Write the explicit presentation dimensions table: source human, eye, car, truck, bus/trolley/tram, door, bench seat, bin, bollard, canopy, street sign and sidewalk height/width/length. Use WorldScale and VehicleGeometry; compare rendered extents to collision; avoid global scale migration. Make signs readable, storefronts distinguishable and cars not toy-small beside adults. Verify street names and real placement in first-person. Fix actual geometry/collision mismatch instead of enlarging everything. Lighting/material audit: skin, glass, paint and cloth, night emission, contact shadows, foliage, correct normal transforms; no PBR rewrite unless demonstrably needed.

### P2.4 Close gate

All inventory and existing/new contracts green, deterministic action/LOD/traffic/save tests, actual Blender gallery reviewed and emulator install/upgrade scenes inspected, no known critical defects or missing required assets. Preserve pending physical-device/user art signoff honestly. Produce concise Phase 2 final evidence. Release Phase 2 per section 8, then proceed to Phase 3.

## 4. Phase 3 — living traffic simulation

Goal: traffic follows Sofia's network, drives naturally and respects road users. Live public transport is smooth, transparent and conservative rather than jittering or predicting premature arrivals. Existing foundations (directed OSM graph, per-lane offsets, roundabout exit, bus bays/boarding, partial-live GTFS match, route labels) must be retained and improved, not replaced with a parallel simulation.

### P3.1 Road graph and lane-level navigation

Primary files: game/js/drivers.js, streets.js, roads.js, signals-data.js, transit-routes-data.js, tramroutes.js, trams.js, live.js, render.js, render3d.js, world.js; tools/make-roads.py, make-tram-routes.py, update-signals.py, update-transit-routes.py. Audit actual graph topology, one-way, directional lanes, junctions, legal turns and intersection links, blocked edges and custom roads. Separate map provenance from inferred fallback. Fix disconnected endpoints only with evidence, no arbitrary relocation. Add explicit lane transitions/connectors or robust centerline arc curves with a bounded path representation; use same heading and extents for rendering and collision. Smooth motion through bends, lane changes and turning with bounded angular velocity, acceleration/braking, minimum gaps and legal lane choice. Avoid snapping or reverse motion except explicit safe U-turn/parking maneuver. Respect heavy vehicle clearance. Use spatial buckets/per-lane sorted traffic, avoid all-pairs scans. Maintain deterministic seeded route decisions, preserve path on rerender, dynamic blockage recovery and safe yields. Roundabout entry yields, exit plan retained until actual departure, deterministic fixture for every reachable ring entry/exit. Test missing/disconnected route recovery without spawning inside a building.

### P3.2 Signals, crosswalks, pedestrian priority

Mapped signal timing and mutually exclusive approaches; no conflicting greens, no arbitrary stopping in middle of junction. Model stop line, amber clearance and bounded all-red where supported; road right-of-way rules for uncontrolled intersections, roundabouts and pedestrian crossings. Shared state for 2D/3D lights and vehicle brake/turn indicators. A car must not drive through an occupied crossing; pedestrians choose safe gaps, yield to active rail track vehicles, and cannot walk through vehicles. Avoid deadlock/starvation (bounded waiting/replan, no teleport through obstacles). Test dense crossings, multiple lanes, signal transitions, crossing at a stop and roundabout yields. Maintain original game economy and save behavior.

### P3.3 Vehicle behavior and demand

Add visibly correct indicators, brake lights, headlights, reverse lights when reversing, and wheel rotation driven by actual distance. Preserve identity and vehicle profile between board/3D and live/sim. Reuse shared model/light anchor metadata, not random flashing. Add legal curbside parking/pickup/delivery where space permits, no parking on tracks, crossings, blocked roads or sidewalks; use designated bays and bounded entry/exit maneuver, avoid parking adding collision obstacles without compatible navigation. Implement traffic demand that varies by game day/time, morning/evening rush, weekends and destinations, with queue/congestion and bounded car population. Keep gameplay time separate from UTC live data. Measure travel delay, queue length and throughput; don't penalize users for arbitrary random events without clear design. Parking and traffic choices should be deterministic for a seeded fixture. Test all vehicle categories and clearances; 100+ vehicles stress, jam recovery, stable IDs and no off-road movement.

### P3.4 Public transport and live data correctness

Current official vehicle positions endpoint is in game/js/live.js (gtfs.sofiatraffic.bg/api/v1/vehicle-positions). Inspect SofiaLive.parse/routePaths/project/point/match/sample/conservativeEta/apply/fresh/covered/list/poll/deliver, Trams.list/setLive/nextAt and Drivers.visibleBuses/placeBus. Reuse existing public provider, not a second feed or a fabricated service. Use authoritative trip/route/vehicle/stop IDs and route shape geometry, explicit feed/sample timestamps and receive time. Validate mode, direction, timestamp, coordinates, duplicate/stale/out-of-order frames, route mismatches and invalid protobuf. Preserve route ID vs public number; do not infer exact vehicle body/livery from route number without verified data. Maintain stable identity, de-duplication, partial coverage and fallback. Use route-distance interpolation with monotonic travel, limited prediction horizon, plausible acceleration, stop/dwell state and robust turn handling. Smooth visual corrections without hiding real loss of data. No teleport, backward sliding, unbounded extrapolation, false live badge or early arrival presented as certain. At stale/missing sample, freeze/mark estimated or transition gently to clearly simulated fallback; preserve valid uncovered services. Poll safely with backoff, timeout and cancellation on inactive app; no excessive requests. Keep optional network smoke separate from offline required tests.

ETA: compute along-route remaining distance, speed bounds, dwell, queue/signal/uncertainty; favor conservative later estimates, show range or "last updated"/estimated status. If a scheduled timetable is available, distinguish scheduled and predicted; never claim an exact arrival that isn't supported. Test a delayed vehicle, stopped bus, missing feed, timestamp regression, crossing midnight, route loop and simulated/live switch. Reuse GTFS data refresh tools with committed provenance; never refresh during release build. Do not introduce paid endpoints or unapproved data sources.

Buses pull toward safe kerb bay in advance, stop, open doors, wait for boarding/alighting with bounded fallback; trolleybus poles and trams track correct route. Extend stop state/occupancy and passenger boarding interaction from shared citizen/traffic events, not duplicated in 3D. Actual route display legible at night. Test multiple buses sharing a stop, crowded passengers, route direction, off-road footprint, layover and reentry. A visual articulated bus/tram must not extend outside validated collision sweep.

### P3.5 UI and observability

Provide a compact optional traffic/transit view: real vs simulated vs stale state, route number, next stop/estimated arrival where data supports it, traffic congestion (clear explanation, no fake exact live traffic metrics). Use existing UI/i18n style, accessible touch targets and low overhead. Diagnostics for queue lengths, off-road positions, blocked/stuck actors, interpolation error, stale age, live/sim counts and phase timing. Keep data local. Add deterministic multi-seed traffic/live fixtures with recorded cases, compare old/new travel behavior and screenshot/video bus/tram/roundabout and crossing scenes.

### P3 release gate

Every seeded fixture validates legal routes, signals, stop/boarding, no invalid coordinates or off-road footprint, bounded recovery, stable live/sim identity, conservative ETA semantics and no save/asset regression. Emulator visual tests at rush-hour, stop, crossings, offline/live state and multiple vehicle types; optional real-feed smoke logged, not fabricated if unavailable. Release signed APK and continue.

## 5. Phase 4 — immersive first-person exploration

Goal: the player can enjoy walking a recognizable miniature Sofia, understand where they are, approach shops/landmarks/stops, and return seamlessly to city-building.

### P4.1 Unified camera and input

Primary: game/js/walk.js (WalkCamera/SofiaWalk), steps.js, geo.js, render3d.js, render.js, ui.js, main.js, streets.js, world.js and Android native shell under android/app. Inspect actual MainActivity bridge and manifest, preserve existing step and GPS rewards. Unify touch gesture conventions: one-finger look, comfortable optional virtual movement, pinch/zoom only appropriate view, orientation/compass toggle, clear exit/return and recenter. Prevent accidental construction/destruction while exploring. Preserve overview camera/selection on entry/exit, no duplicate render loop. Smooth look/yaw/pitch and bounded camera interpolation with no abrupt jump or motion-sickness-inducing exaggerated bob; optional reduced motion, sensitivity and manual mode if sensors unavailable. Correct heading wrap and screen orientation transforms. Maintain 0.75 m step, 1.6 m/s manual, 2.2 m/s capped step playback and native step reward semantics unless explicitly justified and tested. Filter stale/duplicate/native sensor packets, no reward from emulator/manual fake steps in production; keep game test hooks gated. Handle permission denied/revoked, app pause/resume, rotation and background. Browser fallback keyboard/touch works. Test round-trip camera, collisions, no double movement/rewards, native/emulated sensor path and deny.

### P4.2 Walkable navigation and scale

Improve actual walk surface and collision clearance: sidewalk, street, crosswalk, transit stop, safe building exterior, slopes/steps if art supports them, no walking inside closed geometry, no camera through cars/trams or walls. Use circle/swept collision and path graph, bounded recovery to nearest safe point, not teleport into traffic. Preserve geographical coordinates and collision masks; distinguish decorative objects from actual obstacles. If adding doors/enterable spaces, restrict to a small explicit accessible subset with clear entry/exit and separate interior scene, no full interior reconstruction or economy changes. Prioritize exterior interactions if interior scope threatens completion. Keep saved world unaffected by exploration. Audit eye height, human/vehicle/shop/bench sign ratios from Phase 2. Test close-up and screen-edge culling, night visibility, safe spawn and repeated mode switches.

### P4.3 Street-level identity and navigation UI

Readable authentic Cyrillic street signs and public route displays, stable location and street/landmark name on small unobtrusive HUD, compass bearings and distance based on actual geo projection, distinguish in-game virtual location vs real GPS. Add local wayfinding to landmark, shop, stop or chosen building; follow existing street/walk graph (no straight-line arrow through walls), route can be cleared or re-planned. Mark optional points of interest; use existing PLACES and rewards, avoid fabricating real-world accessibility or live opening hours. Optional minimal minimap and destination indicator; keep controls usable at mobile portrait/landscape. Tap to inspect buildings/stop/landmark with appropriate information, photo/visit interaction where supported, clear cancel/back action. Do not add a camera permission or upload player images/location without a separate requirement. Local screenshots/photo mode can use existing game canvas, avoid taking actual camera images. Use real-city GPS only after explicit user permission; no external location logging. Existing real visits limits (4/day and 2h spacing) remain unchanged. Test actual landmarks and out-of-board GPS reward semantics with controlled coords.

### P4.4 Immersion details and evidence

Use existing audio.js/music.js, weather.js and renderer lighting; add bounded spatialized/volume-aware ambience where supported (traffic, footsteps, public transport, birds, rain) using original/properly licensed audio, no autoplay violation, mute/reduced sound controls. Footstep cadence matches actual movement and surface; no duplicate looping sounds while paused. UI retains readable labels, large targets and reduced motion. Review real emulator first-person walks around starter and dense neighborhood, route to landmark, banitsa shop, street sign, bus stop, crossings and nighttime; capture videos and images, test input at both screen orientations. Test off-screen/inactive render and memory. No real-handset sensor or performance claim from emulator.

### P4 release gate

Walk navigation works with manual controls offline; sensors/permissions fail safely; no save or reward regression; camera/state restored; readable route/HUD, no major clipping or broken interactions. Browser + emulator evidence (including actual APK upgrade, walking and back/resume). Release signed APK and continue.

## 6. Phase 5 — environmental effects and atmosphere

Goal: Sofia feels different in morning, evening, rain, snow, mist and across seasons, without sacrificing readability or mobile performance. Existing weather/lighting system is substantial; refine it coherently rather than replacing it with a new renderer.

### P5.1 Unified clock, weather and season

Primary: game/js/weather.js (SofiaWeather/Open-Meteo cached source), world.js dayTime/nightFactor and game clock, render3d.js sky/shadow/post/weather passes, render.js drawSky/drawWeather/drawWet/drawTint, environmentassets.js, assets.js, sprites.js, audio.js, ui.js. Audit existing clock and weather persistence; distinguish simulation time from current Sofia external weather. Keep live weather optional with last-update/fallback status, valid finite values and stale/backoff logic; deterministic offline weather presets. Use coherent transitions for cloud coverage, temperature, wind, precipitation, visibility, snow cover and wetness. Use existing weather kinds; add only useful states. Day/night and seasonal changes should be continuous, avoid abrupt sky/fog/brightness pops or view mismatch. For season, use documented game calendar/temperature policy; don't infer exact weather from season alone. Check sunrise/sunset logic against desired Sofia seasonal feel (if using astronomical data/formula, document source, timezone and daylight saving; don't alter game economy clock). Save/reload preserves chosen settings and meaningful accumulated state. No constant network poll in hidden/background.

### P5.2 Lighting, materials and night identity

Existing directional sun, PCF shadow map, ambient/bounce, bloom, fog, SSAO and fallback. Preserve mobile quality ladder; improve shadow softness/temporal stability, bias/acne/peter-panning, shadow cascades only if measured needed, local street/shop/vehicle lights within bounded budgets. Street lights illuminate road/sidewalk and storefronts enough to navigate; distinguish lit glass, lamp emission, head/brake lights from paint. Correct day/night blend on faces and materials; no washed-out bloom or black frames. Match 2D projected and 3D art. Puddles/wet specular, sky reflections approximation, rain-streak or texture details only if visually useful, no expensive full-scene reflection pass on low-end devices. Add graceful fallback when depth textures/highp/extension unavailable; no shader link crash. Ensure actual ground contact shadows under skinned people and vehicles; bounded shader or contact decal, compare shadow and no-shadow paths. Protect asset material compatibility and normalized normals.

### P5.3 Weather, foliage and streets

Weather particles use capped camera-local pools/instancing; wind affects trees/leaves, rain angle and umbrellas coherently. Rainfall wets surfaces, puddles/road sheen and water drain/fade smoothly; snow accumulates on correct ground/roofs/vegetation and melts gradually, no opaque snow over windows or signs. Seasonal vegetation uses same original 18 recipes: deciduous spring/summer/autumn/bare branches vs evergreen, avoid fake foliage species swaps; flower beds, park details and 42 furniture assets coherent. Shared asset IDs, stable placement and seasonal caches, no full city rebuild every frame. Keep crossing visibility and street signs legible during fog/rain/night. Weather can influence citizens and driving in a bounded way through shared simulation policy (avoid random crashes or unrequested difficulty/economy penalty). Audio weather ambience transitions gracefully, mute respected. Test rapid weather transitions, day rollover, snow/rain toggles, background resume, scene memory, fallback and reproducible snapshots.

### P5.4 Mobile quality ladder and review

Use adaptive resolution/effects quality with hysteresis and measured frame data; don't oscillate every frame. Settings allow stable low/auto/high where appropriate, reduced motion and effects. Profile CPU/GPU separately; document what is disabled on low tier. Budget dynamic particles, light count, render targets, cache residency and draw calls. No postprocessing pass at all when fallback active. Compare emulator screenshots/video at dawn, noon, dusk, dark, clear/cloudy/rain/storm/fog/snow, wet-to-dry, low and high settings, portrait/landscape. Use real assets and actual game screenshot, not externally generated reference art. Verify on same deterministic fixture, check readable gameplay HUD and no severe visual artifacts. Physical Android benchmarks only when available; label emulator results.

### P5 release gate

Deterministic weather/clock and save contracts, fallback works, all phase 1–4 tests green, readable atmosphere and visually coherent day/night/season transitions in emulator, no unbounded memory or particle growth. Release signed APK and continue.

## 7. Phase 6 — citizens with daily routines

Goal: a lively city where individuals appear to go somewhere for a reason, with stable identities, routines, destinations and believable group/transport behavior. Preserve city-building fun and performance. Not an unconstrained life simulator; no AI/LLM, networked tracking, real-person simulation or new personal data.

### P6.1 Shared population model

Primary: game/js/world.js (Game capacity, coverage, happiness, turn, production), render.js existing makePed/updatePed/moveTo/pedNewWalk/pedArrive/pedServed and crowd navigation, actorassets.js stable model identity, drivers.js/trams.js boarding, data.js building categories, ui.js/i18n.js. Introduce a deterministic, bounded citizen model (suggested game/js/citizens.js or equivalent), decoupled from renderer: stable ID, appearance seed, home/work/study/service/leisure destination or tourist origin, schedule state, travel mode, position/path, queue and trip lifecycle. Distinguish abstract citizens from visible representative agents, so population growth does not require rendering every inhabitant. Use seeded scheduling and simulation game time, not wall time or frame rate. Both renderers read same visible agents; inactive view never advances them. Preserve existing peds appearance and actions; gradually migrate rather than run two citizen systems. Use limited active agents and coarse off-screen updates/aggregation. Do not expose invented demographic profiling or real identities. Diversity in fictional age/body/outfit and roles; no stereotypes.

### P6.2 Daily routine and destinations

Home departures, morning commute/work/study, lunch/errands, evening return, leisure/park visits, weekend patterns, tourists visiting landmarks, night/rest and weather-dependent choices. Use existing building categories, available capacity/coverage and actual entrances; no fake job/building IDs. Bounded deterministic schedules with reasonable arrival windows and staggered departure times, not everyone at same minute. Handle absent home/work, demolished/moved/under-construction buildings and full destination; reassign safely or use fallback. Citizen routines should explain visible street activity without changing existing rewards/production/tax formulas by default. If linking to economy, make optional measured extension with backwards-compatible defaults, test balance and preserve existing save outcomes. Add aggregate occupancy and visit events to support observable life; no requirement to simulate a full job market.

### P6.3 Navigation and transport

Use shared street/sidewalk graph and existing collision path, route cache keyed by graph revision/goal, bounded A*/path requests spread across frames. Plan safe crossing and walking route; handle congestion/blocked edges, avoid piling into doors, use queue spacing/reservations, groups/couples/tourists walking naturally, no infinite waits. Travel mode selection based on distance, access, service availability, weather and capacity (walking, transit, car if supported); choose sensible transit stop/route, wait, board, alight, walk to goal; missed/stale service falls back or replans. Maintain exactly one citizen state across vehicle and walking, no duplicate body on street and inside bus, no teleport on alight. Use shared Phase 3 stop/boarding events and existing trip simulation, not separate visual boarding. Test journey completion, capacity, queue fairness, unserved transit, disrupted path, home removed and many simultaneous requests. Use timeouts/replan, not despawn to hide systematic bugs. Give each visible character stable model, motion cadence, weather clothing, action and identity across view/LOD changes.

### P6.4 Observable city life and player experience

Optional lightweight citizen inspection (fictional first name or neutral role, current activity/destination, estimated travel state), time-of-day activity summaries, visible crowd patterns at cafés, grocery, parks, stops and landmarks. Avoid sensitive attributes, large per-agent UI or false live real-world claims. Show clear explanation that citizens are simulated. Keep UI readable and responsive, no menu overload. Day/night, rain and events influence routines consistently. Add a few original grounded interactions (waiting, chatting, sitting, shopping, photographing, boarding) using existing animation/props or runtime IK; use Blender for actual needed clips and inspect transitions. No large open-ended social simulation. Keep routine state stable through save/reload if persisted; otherwise deterministic reconstruction with clear bounded snapshot behavior. Store compact versioned records and aggregate data; avoid huge save blobs and migration of road geometry. Test old-save defaults, new-save roundtrip, demolished targets and pause/resume.

### P6.5 Performance, validation and final game polish

Stress 80-building dense fixture, hundreds of simulated travelers, rush-hour traffic/stop and many visible walkers; use activity scheduling budgets, route cache and spatial separation. Benchmark simulation update separately from rendering, cap active agents/queue/path jobs, deterministic results across variable dt and frame rate. No uncontrolled growth in state or caches. Test 24-hour simulated day and weekend/day rollover, schedule completion rates, failed trips, queue bound, no invalid occupancy or movement, economy preservation and deterministic save roundtrip. Review emulator morning/evening/night, queue and public transport journey, close human animation/identities, park/square/shops, rain and seasonal behavior. Inspect actual in-game videos and screenshots. Regression across all prior phases, full asset inventory, release upgrade from last phase, offline + live if available. Fix critical visual/gameplay defects before final 4.0 candidate.

### P6 release gate

Observable routines, bounded population simulation and path scheduling, shared render/traffic state, safe movement and boarding, persistent or deterministic identities, existing gameplay and saves intact, complete contracts/visual/emulator verification. Finish final phase ledger and publish final Living Sofia release. No claim of physical handset measurements unless actually obtained.

## 8. Required integration, APK build and GitHub release after EACH phase

The owner's explicit request is to push completed phases to main and release a new APK after each. Do not hold all work until Phase 6. Prefer the following version sequence if these tags remain free; verify current latest and monotonically increase both version and Android code. These are proposed release choices, not a hardcoded requirement if intervening releases exist.

| Completed phase | Proposed version | Proposed Android code (from baseline 53) |
| --- | --- | ---: |
| 2 | 3.27.0 | 54 |
| 3 | 3.28.0 | 55 |
| 4 | 3.29.0 | 56 |
| 5 | 3.30.0 | 57 |
| 6 | 4.0.0 — Living Sofia | 58 |

If a phase needs a corrective release, use next unused semantic version/code, then adjust subsequent codes. Never reuse an existing release or lower versionCode. Do not publish a second APK under an already published version.

### 8.1 Before a release from main

1. Complete phase scope, focused and full contracts, browser visual tests, Blender art review (where relevant), **actual Android emulator APK install/upgrade and visual verification**. Record any physical handset/user art approval still pending separately. Fix failed gates; do not release known regression.
2. Commit source, assets, tests and ledger on `main`. Verify a clean tracked working tree and that generated assets correspond to the exact source. Fetch `origin/main`, reconcile concurrent changes without force pushing, rerun affected tests, push directly to `main` and inspect CI.
3. Create version/release notes commit at the end of phase: update VERSION and VERSION_CODE in tools/build-apk.sh, android:versionName and android:versionCode in android/AndroidManifest.xml, game version in game/js/main.js. Run python3 tools/verify-version.py. Ensure candidate tested on emulator is this source or re-test exact final version build. Use meaningful phase-specific release notes with new features, bug fixes, compatibility, known limitations and emulator vs physical-device evidence. Do not publish misleading generic Phase 1 notes.
4. Existing apk-release.yml triggers on main changes to tools/build-apk.sh or manual workflow_dispatch. It has read-only build, tests, signing pin, immutable SHA, artifact verification, then publish. Before first release update stale hardcoded Phase 1 release notes to read tracked release notes (e.g. docs/releases/v3.27.0.md) from the exact triggering commit, or pass validated notes from build artifact. Ensure publish only after successful build, browser contracts and SHA/checksum verification. Keep permissions least privilege. Emulator evidence gate is recorded in ledger; consider adding emulator smoke CI job if host supports it, not fake CI evidence.
5. Push the verified version commit directly to `main`. Respect repository protection and required checks. Verify `origin/main` points to the intended commit and contains the phase work.

### 8.2 Build/sign/publish

Use existing workflow instead of separate unsigned builds or manual uploading arbitrary local APKs. The known workflow requires android/keystore/sofianights.jks and checks the public certificate SHA-256 pin in android/signing-certificate.sha256 via tools/verify-signing.py. Never generate a new key, rotate certificate, print secrets or commit new credentials. If existing key unavailable, record release blocker; do not publish incompatible APK. Build from exact main SHA, not dirty checkout, not a different branch. SDK 35/Build-tools 35.0.0/JDK 17 as in workflow. Local QA may use exact candidate APK signed with existing authorized identity.

```sh
python3 tools/verify-version.py
git rev-parse HEAD
git push origin main
# Usually the version change triggers the signed release workflow automatically.
gh run list --workflow apk-release.yml --branch main --limit 5
# Select the run matching EXACT source SHA, then:
gh run watch "$RUN_ID" --exit-status
gh release view "v$VERSION" --json tagName,targetCommitish,url,assets
```

If workflow did not trigger and version/tag is unused, dispatch once on main after verifying the intended SHA is still head. Do not create simultaneous duplicate release jobs. If CI fails, fix underlying issue, commit and re-trigger only as needed; check whether tag/release already exists before retry. Workflow must verify aapt badging, signature pin, zip alignment, package/version metadata, checksum and source.txt. Publish vVERSION with SofiaNights-VERSION.apk, matching .apk.sha256, source.txt and truthful phase-specific release notes. Do not upload secrets, raw source packs or private test data. Verify actual release assets/download URLs and checksum, tag resolves to correct commit; download published APK to test emulator and verify same checksum/install when practicable. Record URL, versionCode, SHA, CI run, checksum and APK size in ledger. A local APK is not a published release. A successful CI build artifact without GitHub release is not completion.

If essential permissions, signing, emulator or release workflow unavailable, report precise blocker. Continue independent implementation of later phases on `main` if safe, but do not pretend earlier release succeeded, skip required tests, or publish a broken phase. Preserve ordered release gates; resume release once blockers resolved. No need for repetitive routine confirmation; ask only for actual missing authorization/resources or destructive changes.

## 9. Final completion checklist

After Phase 6, verify main contains all completed phases; all five phase release tags/APKs exist (or clearly explain unresolved blockers), latest release points to intended final source SHA, version metadata and signing identity match. Run entire regression suite and inventory, actual Blender gallery review and emulator final upgrade/visual pass. Confirm offline play, save migration, real-city rewards, traffic/GTFS fallbacks, first-person controls, weather and citizen routines, memory limits and no critical known defects. Record all release URLs and evidence in docs/living-sofia-progress.md plus final docs/living-sofia-final-results.md. Include actual measured performance, hardware/emulator details and unresolved physical handset/user review; no fabricated approvals.

The CLI should work autonomously until every accessible task and release gate is finished. Persist state and exact next task on context compaction/interruption. Do not end after a plan, another handover or one phase. If an essential external blocker prevents completion, document it, finish all independent work, and report precisely what remains. Final report: phase-by-phase completed/partial/blocked, commits, verified remote main SHA, test results, Blender and emulator evidence, release links and explicit limitations.
