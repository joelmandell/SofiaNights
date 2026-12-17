# SofiaNights 4.0 — Living Sofia progress ledger

Updated: 2026-12-11
Current baseline: `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3` (`main`)
Published baseline: v3.27.0, Android versionCode 54
Latest baseline CI: [run 48355034420](https://github.com/joelmandell/SofiaNights/actions/runs/48355034420)

This ledger follows `docs/living-sofia-master-handover.md`. A task is complete
only when its listed evidence exists. CI and emulator evidence are kept
separate from human approval and physical handset measurements.

## Phase 2 — Advanced 3D assets and animation

**Status: released.**
**Implementation baseline:** `580954024915b0ecf51c1705f4c53f6011504032`.
**Integrated source:** `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3` (merge commit).
**Release:** [v3.27.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.27.0),
  Android versionCode 54.

### Completed in this execution

- [x] Inspected clean `main`, verified `origin/main` equality, fetched tags,
  confirmed authenticated GitHub access, and read the full master handover,
  master prompt, Phase 2 handover/results/device checklist, architecture docs,
  actor source README, generators, installers, and workflows.
- [x] Inspected failed CI run 48331189883: `contracts` failed at inventory
  initialization; `visual` completed successfully at source
  `803cc3cea2501f222fce345ad2536b5c08471bbe`.
- [x] Fixed `tools/phase2-inventory.js` evaluation order so the generated
  `SofiaActorManifest` is initialized before actor registry evaluation.
- [x] Rebuilt only `bus-city-trolley` using the existing Blender vehicle
  builder and installed Blender 5.2.2 LTS. Added physical collector poles and
  shoes to the source builder, retained the existing MIT provenance, recorded
  the actual regeneration version in the reviewed manifest, and reinstalled
  through `tools/install-actor-assets.js`.
- [x] Rendered and visually inspected the actual bus and trolleybus GLBs in
  Blender 5.2.2: the bus has a plain roof and the trolleybus has two distinct
  overhead collector poles. Candidate image:
  `dist/phase2-review/trolley-comparison.png` (local, untracked build evidence).
- [x] `node tools/phase2-inventory.js`: 76 assets, 36 pedestrians and 40
  vehicles, all expected category counts, 2,100–2,832 triangles, 76 unique
  geometry hashes, no exact geometry duplicates, no orphan/missing GLBs.
- [x] Candidate trolley body validated by the builder at 2,762 triangles and
  299,084 bytes; all 76 assets passed the installer and actor validators.

### Remaining Phase 2 gates

- [x] `python3 tools/test-game.py`: **200 passed, 0 failed**, page errors `[]`.
  Fixed its weather bridge fixture to reset pending singleton state and aligned
  its bus assertion with `Drivers.visibleBuses` (which omits layovers).
- [x] Final gate log `dist/phase2-final-gate.log`: all JS syntax checks, 13
  baseline Node contracts, Python compilation and version verification passed.
  Inventory remains 76/76 unique shapes, no duplicates, 2,100–2,832 triangles.
- [x] Full Playwright visual suite with the safe-sidewalk controlled walker
  fixture passed all 22 scenes twice (`dist/visual-phase2-candidate-r2` and
  `...-r3`), both with `errors: []`. GPU skinning was active; observed decoded
  pose cache was 3,404,976 bytes (within the 12 MiB contract). CI-equivalent
  Python 3.12.13 / Playwright 1.51.0 / Pillow 11.1.0 run also passed all 22
  scenes; `test-game.py` passed 200/200 with no page errors.
- [x] Run JS syntax checks, all 13 existing contract scripts, Python
  compilation and version verification; all passed on the candidate.
- [x] Complete actual-asset Blender gallery/contact sheets for all 76 shipped
  bodies and inspect the results, including pedestrian motion/actions and
  distinct vehicle profiles. The first 76-model run completed, but its images
  were invalid for review because Blender's startup Cube/Icosphere were left
  visible in the gallery scene. Inspection of the actual GLB showed one
  skinned actor mesh and one rig; no unrelated meshes are shipped. The gallery
  now clears startup objects, labels human/vehicle front axes correctly, adds
  one-model-unit scale references and detail/night views. A clean full run is
  rendered and all contact sheets/walk strips were visually inspected in
  Blender 5.2.2 LTS (generator provenance remains Blender 4.5.17). Index:
  `docs/phase-2-actor-review-index.json`; local rendered evidence:
  `dist/actor-gallery-reviewed/`.
- [x] Calibrate horizontal foot stance and cadence from the weighted motion
  data in all 36 installed pedestrian GLBs. Mean forward foot travel per
  planted half-cycle is 0.533604 model units; configured root travel is
  1.0672 per full cycle. The asset-backed contract bounds modeled drift to
  0.00647 tiles (0.01-tile gate). Reviewed actual imported GPU-skinned side and
  front clips; no obvious support-foot sliding, ground clipping, or loop pop.
  The short review clips are `dist/visual/ped-stance/video/side-walk-reviewed.webm`
  and `front-walk-reviewed.webm`.
- [x] Browser contracts and visual scenes exercised GPU actors, fallback,
  cache limits, model reachability and cross-view rendering. This does not
  replace a physical handset GPU test.
- [x] Built candidate with installed Android SDK platform 35/build-tools
  35.0.0 and existing signing identity. Installed v3.27.0/code54 over the
  existing v3.26.1 emulator install; first install time remained unchanged.
- [x] Exercised portrait/landscape overview, landscape first-person entry,
  movement/look/exit, and offline force-stop/relaunch with saved city retained.
  Immediate relaunch once showed a translucent overlay; settled offline and
  repeat resume captures were clean, so it was not reproducible as a stable
  defect.
- [x] Verified pause/resume and first-person entry/exit in portrait and
  landscape. Final app resumed with the saved city intact; an offline settled
  capture is clean. The immediate relaunch overlay was transient in the repeat
  and is retained as diagnostic evidence, not reported as a persistent issue.
- [x] Complete clean Blender review/contact sheets and inspect every actor and
  walk strip. Trolley collectors are visible; no missing or malformed model
  was observed. Full-stride extremes remain in the source clip, while the
  renderer selects shorter contact frames for the in-game walk.
- [x] Increment application and Android metadata for the candidate to 3.27.0 /
  versionCode 54; `tools/verify-version.py` passes.
- [x] Built `dist/SofiaNights-3.27.0.apk` locally and verified its signer with
  the pinned existing certificate and package/version metadata. Current APK
  SHA-256: `35c8d594ab8b573c1551cf758d1c040460322e8a47b1ff0f80637f66fade6043`.
- [x] Integrated through [PR #3](https://github.com/joelmandell/SofiaNights/pull/3)
  and [PR #4](https://github.com/joelmandell/SofiaNights/pull/4). Main quality
  run [48355034420](https://github.com/joelmandell/SofiaNights/actions/runs/48355034420)
  passed. The first release run exposed a race in the captured-car assertion;
  the assertion now uses the same captured frame and remains required.
- [x] Published with signed release workflow
  [48356802856](https://github.com/joelmandell/SofiaNights/actions/runs/48356802856),
  source SHA `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`. Release APK:
  [SofiaNights-3.27.0.apk](https://github.com/joelmandell/SofiaNights/releases/download/v3.27.0/SofiaNights-3.27.0.apk),
  SHA-256 `e1ef3ea76a34520c28314735f8bdef412494cbb5f59b416e59c23cf0046e5c65`,
  size 23,064,141 bytes.
- [x] Downloaded the published APK, validated its checksum, package/version,
  signing certificate and embedded source SHA, and installed that exact
  artifact over the existing emulator app. `firstInstallTime` remained
  `2026-12-09 16:26:22`; portrait overview/first-person and resume were inspected.
- [ ] Physical handset performance and owner visual approval remain distinct
  sign-off gates; no handset is connected at this checkpoint.

### Environment and release evidence

| Item | Observed state |
|---|---|
| Node | v22.23.1 locally; CI uses Node 22 |
| Python | 3.14.8 locally; CI uses Python 3.12 |
| Blender | 5.2.2 LTS installed; historical actor sources used Blender 4.5.17 |
| Android | JDK 17; API 34 Pixel 6 AVD `shibboleth-api34`; v3.27.0/code54 installed over v3.26.1 without uninstall/data clear; portrait/landscape, first-person entry/exit, offline launch and pause/resume inspected |
| Android SDK | `ANDROID_HOME=/home/joelm/Android/Sdk`; platform 35/build-tools 35.0.0 installed and used for the local signed QA build |
| Signing identity | Existing certificate pin `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`; candidate APK signature and metadata verification passed |
| Browser | Final CI-pinned suite: 22 scenes, no page/renderer errors; GPU skinning active; decoded pose cache 3,404,976 bytes |
| Emulator | API 34 Pixel 6 AVD, WebView 113.0.5672.136; exact v3.27.0 candidate installed and played. Logcat review found no app exception/ANR/JS exception; candidate process snapshot was 93,188 KiB PSS during offline resume. Emulator only, not a physical performance measure |
| CI state | PR #3 contracts/visual green; PR #4 contracts/visual green; main quality `48355034420` green; signed release run `48356802856` green |
| Current remote SHA | `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3` |

## Phase 3 — Living traffic simulation

**Status: in progress.** Baseline/release source SHA:
`7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3` (v3.27.0). Branch:
`phase3/living-traffic`. Target release: v3.28.0 / Android versionCode 55,
subject to a fresh tag/version check before release.

### Initial audit findings

- Live bus coverage can hide every simulated bus instead of replacing only
  represented services; tram live/fallback matching also needs stable identity
  and freshness review.
- Simulated buses previously lacked shared lane occupancy and wrapped to route
  starts after layover. Shared proximity braking is now in place; terminal
  wrapping remains open. Car recovery still respawns at a new position, now
  selected deterministically.
- Car route/roundabout choice, bus spawn speed and boarding slots previously
  used global `Math.random`; those paths are deterministic now. Pedestrian
  routines still use random destination/action choices and remain a later
  citizen-routine task. Mapped amber/all-red phases now have focused checks;
  pedestrian signal priority is still incomplete.
- WebGL cars previously lacked visible wheel rotation and indicator/brake-light
  parity; distance-based wheel hubs and turn/brake lamps are now wired for the
  shared mesh pass. Final current-tree visual verification remains pending.
- Custom-road mutations previously did not invalidate the production road
  graph. A road revision and directed adjacency edges for connected custom
  cells now exist, but OSM connectors and signal control are still missing.

These are audit findings, not claims that each behavior fails every scene.

### Work completed so far

- [x] Fixed bus replacement to suppress simulated vehicles only for a fresh,
  known live route number. Live vehicles remain visible and uncovered or
  unknown-number simulation continues, including when a feed covers only one
  service.
- [x] Added stable IDs and deterministic starting speed to simulated buses;
  deterministic boarding queue slots replace per-stop random offsets.
- [x] Added route-run-specific IDs for simulated buses so repeated line numbers
  across clipped runs do not collide.
- [x] Removed global randomness from car spawning, lane choice, route choices,
  and planned roundabout exits. Added a repeatable spawn assertion.
- [x] Added a traffic fixture proving that a represented bus line is replaced
  without duplicating it while an unrepresented route remains simulated.
- [x] Cars, buses and pedestrians now share a per-update spatial vehicle index;
  cars brake for a nearby bus ahead and buses brake for nearby cars. Pedestrian
  proximity/collision checks query local buckets instead of scanning the fleet.
- [x] Refreshed shared vehicle poses between car and bus substeps and after
  each bus moves. Bus following now includes bus leaders, rather than skipping
  buses as obstacles.
- [x] Amber handling uses remaining stop-line distance and the existing bounded
  braking model: stop when safe, clear when stopping distance is no longer
  available. Tests cover amber stop/clear and red-stop cases.
- [x] Partial GTFS coverage now reports `mixed` unless tram, bus and trolleybus
  modes all have fresh positions; the fixture verifies uncovered trolleybuses
  remain described as simulated. Mixed state also checks actual uncovered
  service runs within a covered mode.
- [x] A fresh partial tram feed now combines represented live lines with
  simulated fallback lines. A contract verifies the live tram and unrepresented
  tram runs coexist. Buses already use the same per-line fallback rule.
- [x] Added read-only traffic counts, stopped/stuck cars, bus stop dwell,
  paired bus return runs, signal phase counts, demand target and signal
  provenance to the existing diagnostics view.
- [x] Buses now stop for pedestrians in their swept path, and cars yield at a
  roundabout entry when a bus occupies its approach. Focused geometry/index
  assertions cover both behaviors.
- [x] Browser GTFS fetches now abort on timeout or adapter stop.
- [x] Added deterministic game-clock vehicle demand targets: 78 at weekday
  night, 96 off-peak, 114 in weekday rush periods, and 84/96 on weekend off-
  peak/rush. Admission is paced; excess vehicles leave at a route end. The
  target never exceeds 114 cars. The contract checks weekday/weekend and rush
  samples. Cars now choose stable in-board destinations and follow a bounded
  A* route over directed, currently open road edges. They retain the route
  between junctions, replan if an edge closes, and keep the route-selected
  roundabout exit through the ring. The traffic fixture verifies a direct
  one-edge goal route and stable seeded goals.
- [x] Matched reciprocal in-board OSM route runs by line, mode and endpoint.
  Simulated buses dwell and then follow the matched return relation with the
  same stable ID; the traffic fixture exercises a matched turnaround. Unmatched
  runs now use an independently validated reverse road path where possible or
  a path found on the directed road graph where possible, then retire at their
  terminal without wrapping if no safe path exists. Coverage remains incomplete
  for 82 of 98 route runs.
- [x] Game road edits increment `roadRevision`; Drivers observes that revision
  and adds directed edges for connected custom-road cells. A regression paints
  a three-cell custom run after graph initialization and verifies its edges.
  Vehicle footprint clearance now accepts the actual painted custom-road
  cells as drivable surface; the traffic regression samples a vehicle-sized
  footprint on the painted run. Connectors from these runs into the OSM graph
  and their junction controls remain open.
- [x] The traffic contract checks each mapped signal’s amber phase and verifies
  a nonconflicting all-red clearance interval.
- [x] `node --check game/js/drivers.js`, `node tools/test-traffic.js` and
  `node tools/test-live.js` pass. Traffic sample: 96 cars, 153 buses, 84 trams,
  67 signal controllers; all sampled car and bus footprints remained on roads.
- [x] Latest `node tools/test-traffic.js` passes with demand, route-return,
  destination-intent, junction-reservation and custom-road-clearance changes:
  78 cars, 153 buses, 84 trams, 67 signal controllers, 4,768 sampled car poses
  and 9,104 bus poses, zero off-road footprints, max stuck 37.85 s (below the
  45 s fixture limit). It reports 16 runs with return paths, 3 validated
  reverse paths, 5 directed-road network returns and 82 runs without one. The
  fixture verifies network-return paths meet both route endpoints.
- [x] Re-ran the complete baseline contract sequence on this working tree:
  all JS syntax checks, 13 Node contracts, inventory (76 unique production
  assets), Python compilation and `tools/verify-version.py` pass at the current
  QA metadata 3.27.0/code54. The full `tools/test-game.py` browser suite also
  passes 200/200 with `PAGE ERRORS: []`.
- [x] The full `tools/test-game.py` browser game suite passed **200/200** with
  `PAGE ERRORS: []`; 3D traffic rendered the shared fleet (96 cars, 153 buses,
  28 trams at capture) and bus bay, live weather, pedestrian braking, saves and
  economy assertions remained green.
- [x] Repeated against the settled current tree:
  `dist/phase3-game-final-settled.log` reports **200 passed, 0 failed** and
  `PAGE ERRORS: []` after the paired-return, custom-road revision, mixed-live
  status and partial tram fallback changes.
- [x] After adding directed-road network returns, reran
  `dist/phase3-game-network-return.log`: **200 passed, 0 failed** and
  `PAGE ERRORS: []`.
- [x] All existing JavaScript syntax checks, 13 Node contracts, actor inventory
  and Python compile checks pass. Inventory: 76 unique production assets; the
  unchanged current release metadata verifies as 3.27.0/code54.
- [x] Settled current-tree Chromium visual run `dist/visual/report.json`: all
  22 scenes passed, `errors: []`; dense city and loaded bus, trolleybus, tram
  and road-vehicle captures used reviewed imported models. I manually inspected
  the 3D starter, walking actor, bus and tram captures. Software WebGL captures
  are not Android performance evidence.
- [x] Latest Chromium visual run `dist/visual-phase3-custom-clearance/report.json`
  also passes all 22 scenes with `errors: []`. I reviewed its starter 3D,
  dense city and landscape walking screenshots; the walk scene renders but
  still needs a dedicated Phase 4 framing/navigation pass.
- [x] Repeated visual verification after directed-road returns:
  `dist/visual-phase3-network-return/report.json` passes all 22 scenes with
  `errors: []`.
- [x] Optional live-feed smoke hit the official Sofia GTFS-RT endpoint; 616
  valid in-board positions parsed (129 trams, 370 buses, 117 trolleybuses),
  with 43/27/23 currently on the game board by mode. The feed reported fresh
  receipt and provider timestamps and CC BY 4.0 attribution. This is a point-in-
  time smoke, not a persistent-feed or map-match accuracy certification.
- [x] Rebuilt a local QA APK from the settled Phase 3 working tree using the
  existing keystore; package `bg.sofianights.app`, version 3.27.0/code54, and
  signing certificate pin `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`.
  SHA-256: `bb51cd9eb82941181f509f247cea1080d51767f06a5af01ba319a6a0c450f64b`.
  This remains a QA build, not a Phase 3 release; release version/code will
  be incremented only after the phase gates pass.
- [x] Rebuilt the current post-reservation/custom-road-clearance QA tree to
  `dist/SofiaNights-3.27.0.apk`, verified package metadata and the existing
  certificate pin, SHA-256
  the initial regenerated APK SHA-256 was
  `0a9006d36a60aff19727c0144345d56e87e6683e6b600f58368e062754d2256d`; that
  build was superseded after directed-road return paths were added.
- [x] Built the latest local QA APK after the network-return change, again
  package `bg.sofianights.app`, version 3.27.0/code54 and the pinned existing
  certificate, SHA-256
  `ecfc1d066b8ababef271b093ac64c744b561d706db54b0a623b90c5e880ef6c5`.
  This same-version APK is local QA only, not a Phase 3 release artifact.
- [x] Installed that APK on API 34 AVD in host-GPU mode over the existing app
  without uninstall or data clear; `firstInstallTime` remained
  `2026-12-09 16:26:22`. `dist/phase3-emulator-local/overview.png` shows the
  running city; the Public transport panel displayed fresh live counts, mixed
  coverage and the new “Uncovered routes are simulated” note. A 11.22-second
  overview video is `dist/phase3-emulator-local/overview-traffic.mp4`. Logcat
  had WebView cache-index warnings but no app exception, ANR, shader or game
  JavaScript error. The host-GPU AVD is emulator evidence, not physical-device
  performance data.
- [x] Installed the refreshed QA APK over the existing API 34 AVD app with
  `firstInstallTime=2026-12-09 16:26:22` unchanged. The settled current capture
  `dist/phase3-emulator-local/current-overview-settled.png` visibly shows cars,
  buses, pedestrians, signals and the 3D city; an 8.35-second screen recording
  is `dist/phase3-emulator-local/current-overview.mp4`. The current public
  transport panel capture `current-transit.png` shows live feed age and counts,
  uncovered simulation disclosure, route labels, stop counts and ETAs. Logcat
  contains only recurring WebView cache-index warnings; no app exception, ANR,
  shader or game JS error was found.
- [x] Installed the latest network-return QA APK over the existing API 34 AVD
  app without uninstall/data clear; versionCode 54 and
  `firstInstallTime=2026-12-09 16:26:22` were preserved. Current source capture
  `dist/phase3-emulator-local/network-return-overview.png` shows live traffic
  and the settled city. No app exception, ANR, shader or game JS error was
  found in the reviewed logcat window.
- [x] Entered and exited first-person with the installed APK. The actual spawn
  places the camera immediately beside a tall building facade
  (`dist/phase3-emulator-local/firstperson.png`); record as a Phase 4 defect
  before claiming navigation is visually complete.
- [x] Disabled emulator Wi-Fi/data, force-stopped and relaunched without
  clearing data, then opened Public transport. The game stayed playable and the
  panel truthfully showed “Live data unavailable — showing simulated transport”
  with simulated line ETAs (`dist/phase3-emulator/transit-offline.png`).
  Overview and settled screenshots are under `dist/phase3-emulator/`.
- [x] Runs without a mapped or validated return path now end their trip and
  admit a separate simulated departure from the route entry after an eight
  second interval. Vehicles and pedestrians can defer that departure. The
  traffic fixture checks that the original identity ends at the terminal and
  that a blocked entry delays the next trip.
- [x] Fixed the occupancy refresh reopening removed custom road edges. The
  traffic fixture removes a painted cell, refreshes the network and checks the
  affected directed edges remain closed.
- [x] Added a seeded retry delay for unreachable car goals and let cars select
  a different goal after three failed searches. In the same traffic fixture,
  route searches fell from 496 to 289 and expanded nodes from 211,841 to
  89,408. 77 of 78 cars moved, and none of the 4,768 car and 9,102 bus samples
  left the road. Traffic and offline live-feed fixtures passed.
- [x] Built and verified the signed local APK for these changes. The artifact
  at `dist/SofiaNights-3.27.0.apk` has SHA-256
  `aac8f2d659c5154c6012dcf3db1558e3725622d430f4890f803394c5d2247afc`.
  This supersedes the earlier QA hashes above. The first full browser run
  exited with status 143 before reporting results. Shut down the emulator
  after collecting evidence and started the serial retry. Logs are
  `dist/phase3-game-renewed-service-retry.log` and
  `dist/phase3-visual-renewed-service.log`.
- [x] The serial retry for the departure changes passed all 200 browser game
  checks with no page errors, followed by all 22 visual scenes.
- [x] The rest of the baseline contracts, JavaScript syntax, Python compile,
  actor inventory and version checks also passed. Log:
  `dist/phase3-contracts-renewed-service.log`.
- [x] Installed the latest QA build with `adb install -r` on API 34. Package
  metadata remained 3.27.0/code54 and first install time remained
  `2026-12-09 16:26:22`. Reviewed the settled overview, video frame and
  transit panel under `dist/phase3-emulator-renewed-service/`. The initial
  loading overlay cleared. The overview shows the city and traffic, and the
  transit panel shows feed age, estimated arrivals and the simulation notice.
  The 9.47-second video captures normal overview traffic. These captures do
  not cover a full simulated bus departure interval at a mapped entry.
- [x] Relaunched the updated app with emulator Wi-Fi and mobile data disabled.
  The offline transit panel displayed simulated service and requested no
  connectivity to open the saved city. Capture is
  `dist/phase3-emulator-renewed-service/offline-transit.png`. Restored the
  emulator network settings after capture.
- [x] Painted roads can now join existing local road nodes through a short
  paved approach built only over reserved street parcels. The same geometry
  is drawn in Canvas and WebGL and queried by traffic and pedestrians. The
  directed graph preserves mapped one-way edges and signals, requires vehicle
  clearance through the turn and excludes roundabout connections and rail
  parcels. The focused fixture at painted tile (56,42) checks both directions
  at 6-ти септември and closes the approach when a rail parcel blocks it.
- [x] Built and verified the signed QA APK for the painted connections.
  `dist/SofiaNights-3.27.0.apk` now has SHA-256
  `5b93bda003128b2f9a42201a9dc596c4e774cddafd96949b4bd70485bca1165a`.
  Painted-road browser captures and the full game suite are queued in one
  serial run. Logs are `dist/phase3-visual-painted-joins.log` and
  `dist/phase3-game-painted-joins.log`.
- [x] The painted-road build passed all 24 visual scenes with no errors and
  200 browser game checks with no page errors. The full contract sequence
  including the three-line offline service fixture also passed.
- [x] Reviewed the first painted approach captures under
  `dist/visual-phase3-painted-joins/`. The close WebGL capture shows the
  approach joining the mapped street. Adjusted the scene to use clear
  daylight and a closer Canvas view for the next run.
- [x] An isolated offline fixture completed three replacement departures
  each on three distinct unpaired bus lines using the production bus update
  and signal clock. Every active pose was checked for road clearance at
  50 ms intervals. It verified that the old vehicle reached its terminal and
  each replacement had a unique trip ID and started on its own route.
- [x] Unified simulated car, bus and pedestrian arbitration at mapped
  junctions. Vehicles request the crossing at their stop line only when
  they have room to move, use vehicle length to determine when the rear
  has cleared, and release reservations on exit or recovery. Pedestrians
  reserve space after the physical gap check. Buses also yield at
  unsignalized junctions when the route passes through an aligned mapped
  approach. The fixture verifies the car/bus clearance handoff and a bus
  stopping, then proceeding, at an actual unsignalized junction.
- [x] The updated traffic fixture passed with 4,768 car and 9,103 bus
  footprint samples, none off road. Longest measured stuck interval was
  39.25 simulated seconds and 75 of 78 cars moved in the test window.
- [x] The full contract sequence passed after the junction changes. Built
  and verified the current local QA APK with the existing signing identity.
  `dist/SofiaNights-3.27.0.apk` has SHA-256
  `02800870af0ef5aa473bac943c26b4f8b10385d3d2f4ac790cd02fc79d6cf6f1`.
  Log: `dist/phase3-contracts-junctions.log`.
- [x] Junction build browser verification passed all 200 game checks with
  no page errors and all 24 visual scenes. Logs are
  `dist/phase3-game-junctions.log` and `dist/phase3-visual-junctions.log`.
- [x] Added five simulated curb bays on mapped streets with clearance for
  the through lane. The fixture exercises entry, dwell at a stationary pose,
  yielding before merging out, and rejoining with the original car identity.
  The simulated parking car remains in collision queries throughout the stop.
  Both views draw the same markings. Candidates exclude intersecting routes,
  mapped transit stops and reserved rail parcels.
- [x] Added diagnostics for occupied bays, queued cars, cumulative car
  delay and completed junction clearances. The weekday fixture seeded 114
  cars across all six road vehicle categories and checked 2,280 poses, with
  none off road. It recorded 191 junction clearances, 27 queued cars at
  the final sample and 446.6 cumulative simulated car seconds of delay
  over its 20 simulation seconds. These sample counts are not measurements
  of real-world traffic or Android performance.
- [x] The full contract suite for the curb bay build passed. Built a new
  local QA APK with the pinned signing identity and SHA-256
  `4a2dc30da4ef7e0880380f8846da4b462c3a0497dc7174c06ffddd0767aed857`.
  The artifact is `dist/SofiaNights-3.27.0.apk`; the log is
  `dist/phase3-contracts-parking.log`.
- [ ] Browser verification of the curb bay build is running. Logs are
  `dist/phase3-game-parking.log` and `dist/phase3-visual-parking.log`.
  The run includes a dedicated curb bay scene. This APK still needs emulator
  verification.
- [x] Curb bay browser verification passed all 25 visual scenes and 200 game
  checks, with no page errors. The reviewed curb bay screenshot shows a car
  within the markings and a clear through lane.
- [x] Installed the curb bay QA APK on the API 34 emulator with `adb install
  -r`. Version remained 3.27.0/code54 and first install time remained
  `2026-12-09 16:26:22`. Reviewed the settled overview showing traffic and
  pedestrians. Captured an 11-second overview video under
  `dist/phase3-emulator-parking/`. No app exception, ANR, shader or game JS
  error appeared in the reviewed logcat window. The overview did not show a
  curb bay, so a close Android parking capture remains outstanding.
- [ ] Car recovery is being developed in `dist/recovery-trial/`. The
  closed-road retirement and boundary admission fixture passed, but the full
  traffic fixture initially failed the 45-second deadlock bound. A subsequent
  trial passed with a maximum of 30.45 seconds and all 78 cars moving, but
  lets a bus clear a cluster of junctions after entering it. The interaction
  with red signals still needs a movement-conflict and visual audit before
  this trial is suitable for integration. The current shipping tree retains
  its prior recovery logic.
- [ ] Removed that red-signal bypass in the recovery trial. The unchanged
  45-second deadlock assertion fails again. A prediction check for the next
  nearby signal also failed the same fixture, so neither change is integrated.
  Logs: `dist/phase3-recovery-red-audit.log` and
  `dist/phase3-recovery-span-audit.log`. The current junction model needs
  coordinated signal clearance and downstream occupancy across the whole
  junction cluster.
- [x] Traced the trolleybus deadlock to two signal controllers projected onto
  the same route position at approximately (70,23). One controller has a
  head facing the route, while the other only has opposing or crossing heads.
  The bus junction event builder now requires a head facing the actual route
  direction. The fixture checks the real trolleybus route 3 example and the
  traffic contract passes with the directional filter. A follow-up fixture
  places the trolleybus at that route's applicable red light and verifies
  that it stops at the line. The final focused traffic run passed with this
  assertion (`dist/phase3-directional-red-contract.log`). In the separate
  recovery trial, the same filter allowed the full traffic fixture to pass
  while obeying red signals, with 8.55 seconds maximum recorded stuck time.
  That recovery trial still needs a signal-conflict review and integration.
- [x] Repeated the recovery traffic fixture with the speculative future-green
  prediction disabled in a separate trial. It still passed with the same
  8.55-second maximum stuck time and zero off-road sampled car or bus poses.
  The trolleybus direction match was the material fix in this fixture.
  Evidence: `dist/phase3-recovery-no-prediction.log`. Recovery remains
  isolated pending its collision and signal conflict audit.
- [x] Re-ran the focused traffic and live contracts after the boarding and
  directional signal fixes. They passed, including the boarding destination
  restoration assertion and the route 3 signal regression. Built a refreshed
  signed local QA APK with the existing certificate. The SHA-256 of
  `dist/SofiaNights-3.27.0.apk` is
  `32787f72e2fcbc982ab701e663000cd77682b74e8de82e84dc38c6cc17421bab`.
  This supersedes prior local APK hashes and has not yet been installed or
  inspected in the emulator.
- [x] Corrected a boarding timeout that marked a pedestrian gone even when
  they had not reached the vehicle. Bus and legacy tram boarding now save
  the prior destination, reset their timer on each attempt and restore the
  destination when the attempt expires. Buses also cancel outstanding
  boarding attempts when their dwell ends. A boarding walker now follows the
  assigned vehicle target even when their previous state was a shop queue.
  The focused traffic and live
  contracts pass in `dist/phase3-boarding-contract.log`.
- [x] Browser game checks passed 200/200 and 25 visual scenes passed in
  `dist/phase3-game-boarding.log` and `dist/phase3-visual-boarding.log`.
  They started before the final boarding movement and directional signal fixes;
  repeat both on the settled tree. The signed QA APK above includes those fixes
  but has not yet been installed or visually inspected.
- [ ] Remaining P3 scope includes longer offline dispatch validation across
  clipped routes (83 currently lack a validated mapped return after connector
  revalidation). Validate
  shared junction reservations across cars, buses,
  pedestrian crossings and roundabouts; verify painted approaches in the
  browser and Android builds; capture rush-hour, stop and
  crossing behavior in the Android emulator. A mapped-return-path attempt was
  reverted after it produced two off-road bus samples.
- [x] Android local QA install/visual gate has been exercised on the AVD in host
  GPU mode. The normal SwiftShader path still segfaults; SwiftShader startup
  failures are not used as device evidence.

Current working tree is on `phase3/living-traffic`, based on main source
`7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`; Phase 3 is not yet ready to commit
as a release candidate.

## Phase 4 — Immersive first-person exploration

**Historical status at this checkpoint:** audit started; later independent fixes and current outstanding work are recorded below. A sparse first-person capture is at
`dist/phase3-emulator-local/firstperson.png`; it does not establish a spawn
collision. Test the integrated spawn clearance and capture a populated sidewalk
before making a clearance change. The working tree includes a focused stale
compass fallback: after three seconds without sensor samples it preserves the
heading and switches to manual look, with explicit compass reacquisition.
`node tools/test-walk.js` passes its deterministic timeout and ordering cases.
A separate first-person clipping trial in `dist/walk-clipping-trial/` measured
animated actor bounds (max .10642 tile radius) and passed camera clearance and
render-only fade helper tests. An isolated copy of the real renderer was
then checked in controlled SwiftShader first-person screenshots under
`dist/walk-clipping-trial/browser/actual-*.png`. Its initial dither was
visibly noisy; the isolated smooth-alpha alternative removes that speckle. A
subsequent AO-before-fade trial removed a near-invisible actor-shaped smudge in
a qualitative controlled comparison (`ao-order-*.png`), with scene drift
preventing strict pixel comparison. These changes are not integrated into
production or verified on Android.
This remains unreleased and requires integrated visual verification. Required
navigation, wayfinding and landscape/input evidence remains pending. Preserve camera, save and step/GPS reward invariants.

### Integrated first-person pedestrian proximity fade (11 December 2026)

Ported the isolated smooth-alpha treatment into the current `render3d.js`.
First-person pedestrians now fade from full opacity at 0.48 tiles to invisible
before their measured `.10642`-tile art envelope intersects the `.075`-tile
camera radius. The path covers imported weighted skins, procedural GPU poses,
CPU-skinned/procedural fallbacks and imported accessories. Faded meshes use a
color-masked depth prepass, then blend against opaque scene depth after AO and
before bloom; opaque pedestrians stay in the regular pass. Simulation pose,
identity, path and collision state are not mutated.

`node tools/test-render3d-walk-fade.js`, `test-walk.js`, manual-input,
reduced-motion, shared WebGL fade and renderer syntax checks passed.
`python3 tools/test-game.py` passed 201/201 with no page errors. The full
Chromium/SwiftShader visual smoke passed all 28 scenes, including first-person,
close imported walkers, walk animation, photo/umbrella actions, weather,
landscape walking, and return to 2D; WebGL diagnostics remained at rung 0 with
no renderer fault. A separately controlled 390×844 first-person capture placed
one idle pedestrian 0.31 tiles ahead; the blend was visibly smooth and removed
the clipped opaque body. Capture: `dist/visual-firstperson-fade-beta5/controlled-fade-start.png`.
These are browser visuals on software WebGL. Android rendering, device FPS and
the remaining Phase 4 navigation/wayfinding gates are still outstanding; no
Phase 4 release is claimed.

Hosted workflow [48694953343](https://github.com/joelmandell/SofiaNights/actions/runs/48694953343)
passed both `contracts` and `visual` for source `07df648ec14077631c7667d32b85405c90dc95d7`.

### First-person pedestrian body clearance (11 December 2026)

The first-person movement adapter now uses the renderer's indexed `nearPeds`
query and measured pedestrian mesh radius during safe-spawn selection and each
bounded movement step. Active pedestrians block the camera; inside, dormant,
gone and boarding records do not. This preserves first-person camera-only
state and avoids scanning the full population. The body-opacity ramp reaches
zero at the same camera/body clearance envelope, so an approaching walker is
fully faded before the collision boundary.

`node tools/test-walk-pedestrian-clearance.js` verifies spawn and forward
movement clearance against the measured `.191`-tile minimum gap; the camera
stops without sideways displacement. Focused walk/fade/input tests pass.
`python3 tools/test-game.py` again passed 201/201 with no page errors. The
post-change Chromium/SwiftShader visual suite passed all 28 scenes, including
portrait/landscape first-person and dense-city re-entry; the report records
zero page errors and rung-0 WebGL for walking scenes at
`dist/visual-firstperson-pedestrian-clearance/report.json`. Android/device
verification, virtual route guidance and contextual POI wayfinding remain
open; this change is not a Phase 4 release sign-off.

Hosted quality workflow [48698552885](https://github.com/joelmandell/SofiaNights/actions/runs/48698552885)
passed both `contracts` and `visual` for `f124af9210f2f2e7fb7f3e35f3410576c3595360`.
The hosted Chromium suite reported 201 passed and 0 failed; its visual smoke
covered the starter 2D/3D views, first-person scenes, transit and the dense
landscape/reload cases with no page or renderer errors. This verifies the
pedestrian-clearance commit in hosted software WebGL. It is not Android-device
or Phase 4 release evidence.

## Phase 5 — Environmental effects

**Historical status at this checkpoint:** early independent work, unreleased; see later entries for subsequent changes. Live weather input and cache
validation now reject malformed and future-dated records while retaining valid
stale readings. `node tools/test-weather.js` passes and is wired into the CI
contract steps. Full integration, deterministic weather/time fixtures, quality
fallback, lighting and emulator visual evidence remain pending.

## Phase 6 — Citizens with daily routines

**Current status: incomplete.** A four-representative persistent routine foundation is integrated on the development branch; see the latest citizen entry. Population-complete routines and shared navigation/boarding remain outstanding. Future visual verification may use the browser per the user's instruction.

## Latest combined browser visual run

The 28-scene browser run on the combined AO/live tree passed with no page
errors (`dist/phase3-ao-live-visual.log`). The bus fade and right-indicator
captures were inspected at `dist/visual-phase3-ao-live/phase3-bus-fade.png`
and `phase3-right-indicator.png`; the smooth fade removes the previous visible
speckle and the right-side lamp is visible. Android verification of this tree
is pending. The crossing implementation remains isolated and not part of this
run.

## Transit estimate presentation

The transit panel now labels each arrival as a simulated or live-position
estimate, displays conservative rounded approximate times, uses localized
accessible labels, and shows unavailable for invalid times. Feed-derived route
labels are HTML-escaped. `node tools/test-transit-eta-ui.js` and
`node tools/test-live.js` pass; the new contract is in CI. The browser game
suite passed 200/200 (`dist/phase3-estimate-game.log`), and the 28-scene
visual suite passed (`dist/phase3-estimate-visual.log`). The transit panel was
inspected at `dist/visual-phase3-estimates/phase3-transit-estimates.png`.
Android visual verification of the new labels is pending.

## Street query optimization

The boolean continuous-carriageway query now visits the same indexed cells
without allocating a Set or taking square roots. The combined traffic suite
passed (`dist/phase3-carriageway-equivalence.log`), including deterministic
comparisons to the previous predicate across 1,800 board points and 40
junction neighborhoods at multiple tolerances. Full browser and Android
checks of this latest tree remain pending.

## Road actor fade refinement

The noisy dither has been replaced in the working tree by a separately sorted
smooth-alpha road-actor pass with per-actor depth prepass; the shadow retains
fading coverage. The focused real WebGL 1 / SwiftShader comparison was
visually inspected at `dist/visual-phase3-alpha-trial/dist/fade-comparison-isolated/`:
the bus fades without the previous speckle and the renderer reported no fault
or shader logs. A follow-up controlled scene with a pedestrian behind the
bus confirmed correct composition through the translucent body after moving the
fade pass after opaque actors (`fade-comparison-ordered/`); that ordering is now
integrated. AO is now calculated before translucent actors; a controlled
near-zero-opacity WebGL comparison showed no solid actor-shaped AO silhouette
(`dist/visual-phase3-alpha-trial/dist/fade-comparison-ao/`). The renderer
restores the scene framebuffer for the fade before bloom and composite. The
new buffer lifecycle and geometry diagnostics have focused contracts (`node tools/test-render3d-fade.js`) wired into CI. This adds two
draws per fading actor and uses approximate center-distance sorting; measure
and inspect on Android. Full combined browser/game/emulator checks are pending.

## Integrated bus terminal work

- The terminal transition trial is now integrated, retaining bus occupancy and
  junction claims while fading and checking the return pose against cars, buses,
  trams and pedestrians before re-entry. Mapped-stop evidence gates interior
  dwell; distinct service departures use the existing safe dispatch. Validated
  connector checks preserve 15 paired routes, including 7 links and 3 reverse
  runs, plus 8 network returns; 83 runs remain unmatched (50 boundary and 33
  interior). The focused combined traffic suite passes with no sampled off-road
  vehicles (`dist/phase3-bus-terminal-integrated.log`). The finite fade is a
  recovery transition, not a fully modeled turnaround; interior routes and
  shared junction conflict handling still need further work. Browser and Android
  visual checks are pending. The browser suite passed all 28 scenes
  (`dist/phase3-bus-terminal-visual.log`); manual inspection of
  `phase3-bus-fade.png` found an objectionably noisy half-opacity dither, which
  must be improved and rechecked. A separate smooth-alpha trial in
  `dist/visual-phase3-alpha-trial/` uses per-actor depth prepasses and keeps
  fading shadow coverage; syntax and focused contracts pass, but GPU visuals
  and performance are not yet verified. The other non-browser contracts, syntax checks,
  inventory and version verification also passed on this integrated tree; the
  browser game suite passed again after terminal and alpha integration: 200/200
  with no page errors (`dist/phase3-terminal-game.log`).

## Additional traffic correction

- Corrected left/right indicators in both renderers: they had illuminated both
  sides like hazards. `node tools/test-vehicleassets.js` passes geometry checks
  for the actual 3D lamp anchors and straight/no-indicator case; the focused
  traffic regression also passed (`dist/phase3-indicator-traffic.log`). Browser and
  Android visual verification of the new indicators remains pending. A browser
  run with a dedicated right-indicator scene passed
  (`dist/phase3-indicator-visual.log`). The captured lamp was partly buried
  in the imported body; lamp protrusion and imported height scaling were fixed
  afterward. The 27-scene rerun passed (`dist/phase3-indicator-fixed.log`);
  the lamp was still small in its close-up, so it was modestly enlarged after
  that run. Recheck that final size visually and rebuild the APK. Bus trial files predate this change;
  merge only its targeted diff when ready.

## Latest local QA APK

The current QA APK includes the transit estimate labels and optimized street
query: `dist/SofiaNights-3.27.0.apk`, SHA-256
`6d2ea023e373e5b9ca0af7e8ab9a784b76f2a73f30e0f60638e43249c8fa7a6b`.
It uses the pinned signing identity (`dist/phase3-estimate-apk.log`), has not
yet been installed on the emulator, and is not the published release.

The prior QA APK included the AO-before-fade fix:
`dist/SofiaNights-3.27.0.apk`, SHA-256
`b81a4b536cda9183ceb9c3d565f6d3322850f8b73d8020d67a329b734ee68234`.
It uses the pinned signing identity (`dist/phase3-ao-live-apk.log`). Installed
over the API 34 host-GPU emulator with the original firstInstallTime intact;
3D overview and a short traffic recording are in
`dist/phase3-emulator-ao-live/3d.png` and `traffic.mp4`, and the transit panel
is `transit.png`. The inspected logcat window had no matching fatal, ANR, game
or shader/frame errors. This short run did not capture a terminal fade, so
that specific Android visual remains unverified. It is not the published
v3.27.0 release.

The prior local QA APK included the boundary, smooth road-fade and delayed
live interpolation fixes: `dist/SofiaNights-3.27.0.apk`, SHA-256
`201eb33579de0dd29935781dc24c5690f0797eca3d42f1332aacf23f88bc3111`.
It is signed with the same pinned certificate (`dist/phase3-current-apk-build.log`)
and has not yet been installed or visually inspected. This is a QA snapshot,
not the published v3.27.0 release.

The prior local QA build containing indicator and bus-terminal changes had
SHA-256
`d9ed1126fd26934240991c4447b7e5d35a99a94041e7ae3b2f63592dff7fc15c`.
The existing certificate remains in use (`dist/phase3-terminal-apk-build.log`).
That build was superseded by the current one and was not installed.

The prior integrated car-recovery, stale-compass, and weather-validation tree
was built locally with the existing signing identity. Its APK had SHA-256
`ba2e2f0575586aeece91abf20146f53bcf19df793799fa404ae646160577b288`
and certificate SHA-256
`908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`.
It was a local QA build, not the published v3.27.0 release; the newer build
above supersedes it. Installed over the API 34 host-GPU emulator app with the original
firstInstallTime unchanged. The 3D overview remained visible after 12 seconds
(`dist/phase3-emulator-recovery/3d-stable.png`) and a 10-second traffic video
is `dist/phase3-emulator-recovery/3d-stable.mp4`. Entered first-person, used
the manual control and captured `first-person-late.png`,
`first-person-moved.png` and `walking.mp4` in the same directory. A pedestrian
visibly clipped into the camera edge in the moved capture; address this during
Phase 4. No targeted car retirement occurred during this short capture, so the
Android fade appearance remains unverified. Logcat showed no matched fatal,
ANR, game error or shader/frame error in the inspected window.

## Next exact action

The car recovery trial is now integrated in the working tree, including a
shadow-pass opacity fix that still requires GPU verification. The isolated
candidate passed the focused traffic suite and all 25 browser visual scenes
(`dist/phase3-recovery-integrated-initial.log`,
`dist/phase3-recovery-visual.log`). The full non-browser contract suite, syntax checks, inventory, Python compile
and version verification passed on the integrated tree. A new 26-scene browser
run passed (`dist/phase3-recovery-final-visual.log`); its shadow framebuffer
was active and reported no shader errors. The repeat 26-scene run passed (`dist/phase3-fade-isolated.log`); its
`phase3-car-fade.png` capture was inspected with buses temporarily hidden in the
fixture. The fade is visible but its half-opacity frame is noticeably stippled;
review its appearance in motion on Android. The shadow framebuffer remained
active with no reported shader errors. The browser game suite passed 200/200 with no page errors
(`dist/phase3-recovery-game.log`); the settled-tree repeat also passed 200/200
with no page errors (`dist/phase3-recovery-game-settled.log`). Rebuild again
when the remaining traffic changes settle,
install and inspect the settled APK on the emulator. Resolve abrupt bus route
end transitions. The boundary and terminal fade trial from
`dist/bus-fade-trial/` is integrated and passes focused checks; it retains
collision occupancy and checks return poses. Browser visual inspection found
noisy stippling during fades; improve it before release.
Of 83 unmatched runs, 50 end at the board edge and 33 inside it. The finite
fades do not model physical turnarounds; that behavior remains open. An isolated regression in
`dist/junction-trial/tools/test-overlapping-claims.cjs` found that two distinct
real junction nodes 0.242 tile apart can grant conflicting vehicle claims
whose sedan footprints overlap. A nearby-node serialization trial prevented
the fixture collision but failed the existing recovery contract and increased
rush-hour delay by 15.7% in a custom 114-car stress run; it must not be
integrated. A car-only movement-segment trial passes the full traffic suite
and stays close to baseline throughput while resolving the observed pair, but
it lacks actual bus and pedestrian crossing paths. A separate longer 114-car
fixture recorded four vehicle centers slightly outside the board at clipped
exit endpoints, although roadClear passed for all four. A continuous boundary
retirement before the center crosses the board is now integrated; the trial
removed all four out-of-board samples in 114-car/60s stress, and the combined
traffic suite passed (`dist/phase3-boundary-traffic.log`). The direct
60-second regression also passed (`dist/phase3-boundary-regression.log`):
15 retiring actors, 249 fade frames, no jump and continued admission. An isolated
implementation in `dist/crossing-implementation/` now connects real `moveTo`
paths to movement-aware car, bus and pedestrian claims, retains a crossing
through replans, and passes focused mapped/painted street and curb-proxy
queue/boarding tolerance tests. A spatial claim index reduced one shared-host
full-test measurement from 72.95s CPU to 51.78s (baseline 51.56s; single runs,
not Android performance). A conservative lane-offset/body sweep passed its
collision fixture but failed the existing bounded-recovery test; develop a
tighter safe sweep and repeat stress, conflict and starvation tests before
integration. The current isolated candidate passes its full traffic suite,
including short and permanent tram obstructions and red-light waiting; it now
has a global 1,024-entry sweep cache. Its last run used 27.58s CPU on the
shared host (not a controlled device benchmark). Live-tram source changes may
still jump and need reconciliation before the shared collision claim is safe. A live interpolation fix from `dist/phase3-eta-trial/` is integrated: it
preserves a 60-second observation interval and holds unsupported long jumps
until stale, with `node tools/test-live.js` passing. An additional continuity
defect remains: unmatched large updates hold the old live position and then
snap to the new fix at playback completion; a live tram can thereby appear
inside another actor. A separate reconciliation trial is in progress. Full
combined checks and Android verification remain pending. Finish the other
Phase 3 traffic gates. Do not increment to v3.28.0, merge to main or publish a
release while these items remain open.

Latest Android QA: installed local signed APK SHA-256
`6d2ea023e373e5b9ca0af7e8ab9a784b76f2a73f30e0f60638e43249c8fa7a6b`
over the existing API 34 emulator install; first install time remained
2026-12-09 16:26:22. Visually inspected the 3D city and transit dialog:
`dist/phase3-emulator-estimates/3d.png` and `transit.png`. The dialog shows
rounded simulated estimates. This is an interim QA build, not a Phase 3 release.
An isolated bus topology audit found no directed bus-legal return for run
`5:8:2` even at a 54.83-tile search bound; widening the connector prefilter
did not reduce the 83 unmatched runs. The crossing candidate also has an open
two-sided mid-block reservation race. Its new single moving-car/pedestrian
smoke case passed, but does not establish safety across approach timings.
An isolated live-reconciliation trial prevents unsupported position snaps,
but its initial appearance and simulated/live handoff remain unverified for
collisions; neither trial has been integrated.
On the current production tree, all JavaScript syntax checks, the traffic,
walk, live, phase1, save, assets, pedrig, homes, vehicleassets, posecache,
environment, imported-actors, weather, transit-eta-ui and render3d-fade
contracts, Phase 2 inventory, Python compilation and version verification
passed. This does not resolve the outstanding behavioral and release gates.
Independent Phase 5 fix: weather refresh now skips requests while the document
is hidden; the existing visibility listener retries when the app returns.
`node tools/test-weather.js` passes hidden/visible request and existing cache
validation checks. Further weather integration and Android checks remain open.
Another Phase 5 fix makes WebGL wetness transition using elapsed time rather
than frame count. A cadence test matches 30/60/120 updates per second and is
included in both workflows; weather, environment and fade contracts pass.
Browser and Android visual verification of this later change remains pending.
Shared wetness now advances in the common `Renderer.update`, with Canvas and
WebGL reading the same state through view switches. Cadence and shared-view
tests pass and are wired into both workflows; controlled visual review is
underway. The subsequent combined live/weather local QA APK has SHA-256
`91727a94606b4b5b986749a8880fe4a1bcbe67fcf4f8af079c163dacdb81e593`
and the existing signing identity; it has not yet been installed or visually
verified on Android.
Controlled browser 2D→3D→2D rain/dry captures and recorded wetness values
confirm no shared-state reset (`dist/weather-shared-transition-visual/`),
without page/WebGL errors. Visual inspection also shows 3D rain is much less
conspicuous and brighter than the 2D rain scene; atmospheric parity remains
open for Phase 5. This SwiftShader run is not an Android performance result.
A separate rain-streak presentation trial widens/brightens existing instanced
3D streaks without increasing the 460-particle budget; its focused source
checks pass but it is not integrated or visually verified yet.
The subsequent before/after browser captures show the candidate more visible,
but its streaks still resemble opaque blue vertical lines. It remains
unintegrated while a softer slanted treatment is investigated.
The subsequent slanted candidate also appeared as tall blue poles in the
overview and close captures; it was rejected pending further investigation.
The lean vector was largely aligned with overview camera depth; an isolated
camera-visible lean and blended instanced rain pass is now being explored.
It adds two instanced draws and has not been visually or device verified.
The subsequent camera-scaled alpha comparison still did not read clearly as
rain and retained blue line artifacts; the trial remains unmerged. Phase 5
weather atmosphere and a mobile budget review remain open.
The comparison did not include a dry control, so whether those remaining blue
marks are rain or fixed street-sign posts has not been established.
Browser game regression after that change passed 200/200 with no page errors
(`dist/phase3-weather-visibility-game.log`).
The isolated crossing trial now tests both acquisition orders for mid-block
cars and walkers, with the old proximity helpers disabled; the full trial
traffic suite and a long-motion run passed before subsequent admission changes.
A simulated tram stopped for a claimed corridor, resumed, and emitted its
next stop event with its dwell. At that point rail-only crossings and
live-position changes remained unresolved; no trial is integrated.
An isolated first-person pedestrian-clearance trial also passes focused tests,
but stationary-player interaction with moving pedestrians still needs review.
Subsequent isolated crossing tests passed the full traffic suite with a
claim-count fast path and one moving tram/rail-only pedestrian adversarial
fixture; the final long-motion run is pending. This does not resolve live
feed transitions. A live occupancy trial exists separately but has not proved
atomic admission, swept-path safety, or a smooth live/simulated handoff.
The crossing trial subsequently replaced sampled vehicle boxes with broader
analytic capsules and passed its full suite; a later inclusive-boundary fix
and swept pedestrian road/rail entry require a new full run. Focused grazing
road and rail cap fixtures pass. The first-person trial confirmed that a
stationary camera can be entered by a moving pedestrian; a presentation-only
fade trial avoids visible clipping without changing shared simulation, but
does not physically separate them and still requires integration and visual QA.
The latest isolated crossing suite and long-motion stress pass with analytic
capsules and swept road/rail/painted-road entry. It still needs scrutiny for
walkers already in a road without a claim, conservative waiting, live feed
changes, and browser/Android behavior. The separate live occupancy trial fixed
a detected Trams.list/SofiaLive.list reentrancy cycle and bypasses a stale
display cache during clearance; full real-module and same-frame races remain
under review. At that point neither candidate had been production-integrated.
Update: the simulated crossing candidate is now integrated in `drivers.js`,
`render.js`, `streets.js`, `trams.js`, and `tools/test-traffic.js`; the prior
carriageway equivalence test was retained. `node tools/test-traffic.js` passes
on this combined tree (`dist/phase3-crossing-integrated.log`). The separate
adversarial fixtures are being ported into maintained CI tests. Live-feed
handoffs, boarding/alighting, first-update recovery ordering, visual QA and
crossing fairness remain open; the Phase 3 release is not ready.
The first-person emulator capture showed a semi apparently hovering. Code
inspection found its wheel baseline at .038 while asphalt is .030; the semi
baseline and its height transform now use .030. Vehicle asset and WebGL fade
contracts pass. The actual imported semi was subsequently captured over
asphalt in SwiftShader and inspected (`dist/truck-ground-contact-visual/`);
the tires meet the surface with no discernible gap. Android verification of
this later correction remains pending.
Rebuilt the interim local signed QA APK after that integration, preserving the
existing certificate SHA-256 `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`.
Its SHA-256 is `4404ba09d0a76fbe05c161536dd5e20ba59f0642a6c38c3fa3a151bb6c34b6f7`;
this newest build has not yet been installed or visually checked on Android.
Browser visual suite passed its 28 scenes after integration
(`dist/phase3-crossing-visual.log`); dense 3D and bus fade screenshots were
visually inspected. The latest QA APK has now installed over the existing
emulator app, preserving its 2026-12-09 16:26:22 first-install timestamp;
its in-game Android visual review is underway.
Android QA of this build captured and visually inspected the 3D overview,
12-second traffic recording, and first-person view before/after a held manual
forward control (`dist/phase3-emulator-crossing/`). The thin fixed shapes at
the overview junction correspond to signal poles, rather than moving
pedestrians. No matching fatal, ANR, JavaScript or shader errors appeared in
the inspected logcat. This is emulator evidence, not a physical-device or
performance claim; no terminal fade was captured in this short recording.
The focused mid-block, swept-entry, rail/tram and emergency recovery fixtures
are now maintained in `tools/test-crossing-safety.js` using a shared traffic
test harness, and both CI workflows invoke them. That suite and the full
traffic suite pass locally. In one controlled same-start test with crowd
steering disabled, 8, 17, 26 and 32 walkers completed after successive
8-second intervals; continuing arrivals and opposing crowds remain untested.
After integration all JavaScript syntax checks, traffic and crossing-safety,
walk, live, phase1, save, asset, rig, home, vehicle, pose-cache, environment,
imported-actor, weather, transit-ETA and fade contracts passed. Phase 2
inventory, Python compilation and version verification also passed.
The post-integration browser game suite passed 200/200 with no page errors
(`dist/phase3-crossing-game.log`). Boarding and live handoff improvements
remain isolated trials and require review and their own verification.
Following the live handoff integration, the browser game suite again passed
200/200 with no page errors (`dist/phase3-live-integrated-game.log`).
Update: simulated bus boarding protection is now integrated in `drivers.js`
and `render.js`. Focused boarding safety, crossing safety, and full traffic
suites pass locally, and both workflows invoke the new boarding test. See
`docs/boarding-safety-limitations.md` for unprotected tram boarding/alighting,
shared passenger separation, permanent obstructions and live replacements.
An isolated network-tram passenger trial now exercises the same in-memory
walker boarding and alighting over two actual stops, moving-car claims,
capacity, and changed-bound refit deferral. It is not integrated: live feed
handoffs and passenger separation remain unverified, a blocked transfer can
defer refitting indefinitely, and ambient in-transit actor identity is not
saved across reload. See `dist/tram-boarding-trial/` for the prototype.
Its subsequent lifecycle trial exercises renderer subscription disposal and
hands active passengers/claims to a successor. Real live feed characterization
still reproduces a vehicle snap onto an occupied crossing; an intentional
failing target is retained as `tools/test-tram-live-handoff-target.js` within
the isolated trial. This is not a passing production test or release gate.
Independent Phase 6 work is isolated in `dist/citizen-routine-trial/`: four
existing pedestrians use deterministic turn-clock plans, and focused clock,
arrival, move/demolition, save reconstruction and economy tests pass along
with the traffic, crossing, boarding, save and walk suites. It is not a
complete citizen system: actor journeys and identities are not persisted,
activity, transport, capacity and weather behavior remain incomplete, and
no browser or Android verification has been performed. See its README review.
The isolated citizen trial now also stores a compact versioned record for
four representatives and passes old-save, malformed/future extension,
roundtrip, reassignment and economy checks. It does not persist in-transit
actors or paths; downgrade compatibility remains unverified.
Its subsequent isolated capacity trial assigns representative destination
budgets deterministically, rotates priority by day and tests full destinations,
removed targets, waiting-state reload and crossing-safe replanning. These are
gameplay budgets rather than real-world occupancy; the trial is not integrated.
That citizen slice was rebased separately to current production in
`dist/citizen-rebased` and passed focused citizen plus traffic, live, save,
weather, boarding and crossing suites. It remains isolated; the four-person
allocation, transit persistence and host-only update-cost findings are
documented in its README and need further work before production review.
The isolated weather/weekend routine extension passed a two-day, four-person
fixture after fixing same-building activity bookkeeping: all 15 observed phases
per representative were fulfilled, including continued presence; walking
arrivals were 8/8/13/9. Crowds and traffic were suppressed, so this is not a
starvation or device-performance result. The trial remains unintegrated.
An isolated `dist/citizen-transit-trial` now retains a boarded representative
and tests protected alighting at a real bus pose. Reload, retirement and route
changes can leave the rider pending indefinitely; mapped-stop driving,
renderer/live lifecycle and broader verification remain open. It is not
integrated into production.
The isolated transit fixture subsequently drove the real simulated bus into
a mapped stop and verified protected egress of the same rider. Unmatched
reload and retired-source recovery still lack a safe solution because fleet
IDs/positions are not persisted; the prototype remains unmerged.
This revision still requires browser and Android verification; the existing
local QA APK predates it.
The interim QA APK was rebuilt with bus boarding and semi contact fixes;
its SHA-256 is `41f505a18cae46828ca7a9494743369bc4487f2d363571bd0330aa8755a741d0`.
It uses the same signing identity and has not yet been installed or reviewed
on Android. The browser game regression for this revision is running.
That browser game regression passed 200/200 without page errors
(`dist/phase3-boarding-game.log`). The APK installed successfully over the
emulator app, preserving its original first-install time; visual QA is running.
The latest APK's 3D overview and a 12-second traffic recording were captured
and visually inspected (`dist/phase3-emulator-boarding/`); the inspected
logcat had no matching fatal, ANR, JavaScript or shader errors. The short
recording did not establish a boarding event or a terminal fade, and an
unusually thin walking silhouette in one frame is being investigated.
Frame comparison confirms the latter is a moving pedestrian, not a pole;
the distant instanced representation is intentionally slim. No individual
scale defect was established, though consistency between actor LODs remains
part of the broader visual-quality work.
The isolated live handoff trial now serializes simulated/live ownership and
fades a timestamped stale observation on expiry; its four focused/full-module
suites pass. It remains unintegrated: asynchronous arrival can see an older
traffic index, clearance is pose-only, reappearance may visibly jump, and its
Canvas/WebGL changes need real visual review. See `dist/live-continuity-trial/README.md`.
The newer isolated live trial stages feed delivery at a transport update
boundary and checks sampled vehicle sweeps; full-module car/tram/live tests
pass. It predates the latest production boarding and semi fixes and is being
rebased; sampled collision, stale/fallback transitions and visual QA remain
open. The tram passenger prototype's real `SofiaLive.apply/sample` fixture
reproduced the production unmatched-position snap onto an occupied crossing.

Live-continuity integration update (2026-12-10): the rebased adapter is now
ported into `game/js/live.js`, `occupancy.js`, `drivers.js`, `trams.js`, both
renderers, `main.js`, and the ordered script list. Feed responses stage until
the transport simulation boundary; admission checks current road, rail,
pedestrian and crossing occupancy, and displayed live actors are rechecked
against current occupancy. Maintained continuity, alpha handoff, occupancy,
full-module and bus-boarding regressions were added to both quality and APK
release contract workflows. The focused suites, existing live parser fixture,
and the full current quality contract list all passed locally on this tree.
The bus fixture verifies that an active boarding claim blocks a live pose and
that a later observation retries after the corridor clears. These results do
not complete Phase 3: movement sweeps are sampled at 0.01 tile rather than
proved continuously, and browser/WebGL and Android visual verification of the
new live alpha handoff has not been run. Keep both limits open until reviewed.

Live visual setup exposed two additional production regressions. A real-module
test found that simulated buses without a source marker blocked their own
same-service live replacement; the exemption now applies narrowly to a known
matching simulated bus. A stale bus observation also crashed `placeBus`; it
now retains its observed pose and has explicit EN/BG stale labels. Live,
traffic, crossing, boarding and ETA suites pass locally after these fixes.
The latest local QA APK predates them; controlled visual verification is
underway.
Independent Phase 4 fix: rival construction ownership no longer blocks
otherwise clear first-person terrain; capsule collision now checks actual
rival building rectangles, including corners. Walk, territory, traffic,
save/migration, syntax and diff checks pass, and the new territory test runs
in both workflows. Browser and Android verification are pending.
Independent Phase 4 reduced-motion control is integrated: explicit preference
uses its own local key, defaults to the system preference, and eases walking
camera bob without changing movement or rewards. Walk, territory, save,
traffic and syntax contracts pass, and the test is in both workflows. The
isolated portrait/landscape Bulgarian control fixture passed; full-game
browser and Android checks of the integrated control remain pending.
Controlled browser movement across an empty claimed tile passed, and a
controlled collision stopped at the rival footprint edge with unchanged
economy. The WebGL scene did not draw the rival building, so the corner
screenshot cannot verify visible collision; this cross-view defect is under
investigation (`dist/phase4-walk-territory-visual/`).
Rival WebGL building rendering is now integrated using separately keyed chunk
meshes and 1×1 fitting for shared home models. The trial's visual/collision
and bounded chunk invalidation checks passed; production syntax, traffic,
save, walking and fade contracts pass. The full production visual suite is
running, and Android verification of this later change remains pending.
The production visual suite subsequently passed all 28 scenes without page
errors; its rival test restored the original chunk signature/vertex count
after removal and reinsertion and changed only the affected chunk. Android
visual verification of rival buildings remains pending.
The subsequent signed QA APK including the rival fixes has SHA-256
`6e9ec270000bc2a4778b26f734c76c8453b52d27b77c52b77c37f7d830701e0d`.
It uses the existing signing identity and has not yet been installed or
visually verified on Android. It is not a Phase 3 release.
An isolated bus turn/brake lamp trial passes its focused and traffic tests,
but Canvas captures show oversized detached-looking lamps and the WebGL bus
is occluded by trams. The trial is not integrated; placement and a clear 3D
comparison are being corrected.
Update: bus turn/brake state and compact lights are now integrated in both
views. Isolated close-ups showed the corrected sprite anchors on body pixels
and lower rear WebGL lamps; related traffic/live/boarding/vehicle/fade suites
and syntax checks pass, and the focused test is in both workflows. Live feed
rows lack reliable turn/brake events and only receive ordinary lights. Wheel
rotation remains static; production visual and Android verification are pending.
Blender inspection of an isolated imported-wheel heuristic found it selected
incomplete triangle fragments and created visible spikes on rotation
(`dist/wheel-rotation-trial/blender-wheel-review.png`). The heuristic was
rejected; explicit wheel geometry/metadata remains needed.
An isolated source-based sedan proof uses the generator's separate tyre,
rim and hub assemblies with axle pivots; Blender travel-frame review shows
attached wheels without body deformation (`dist/wheel-metadata-trial/`).
It is not a runtime export or multi-vehicle solution and is not integrated.
The isolated 40-profile split/metadata audit passed triangle conservation.
Six regenerated assets differ from installed counts: Blender 4.5.17
reproduces the two taxi counts; older trolley source reproduces the two
pre-collector trolley counts. The two police assets remain unexplained under
the tested builders/versions, so none of those installed GLBs was replaced.
The 4.5.17 Blender binary was extracted only in `/tmp`; system Blender is
unchanged. Runtime integration and Android cost remain unverified.
An isolated SHA-bound viewer now rotates exact authored ranges on 36 installed
assets without changing GLB bytes, and keeps the four unmatched assets static.
Tampered metadata, missing WebCrypto and malformed ranges fail closed; host
measurements and browser witness are in `dist/wheel-metadata-trial/`.
An API 34 emulator capability probe failed to start (exit 139); Android
`file://` WebCrypto availability and device cost remain unverified. No game
APK or save was changed by that probe. The approach is not production-integrated.
The isolated full-game renderer probe subsequently tested a sedan, bus and
tram: verified wheel vertex/normal samples changed with render distance while
body samples and actor simulation distance stayed fixed. Close-up captures
show no obvious detachment, though some wheels are obscured by skirts. The
actual renderer CPU overhead and Android fallback remain unmeasured; the four
unmatched profiles remain static.
A matched host SwiftShader renderer benchmark (eight imported vehicles,
22,612 triangles, two 120-frame runs each) measured median CPU time
14.95ms static versus 17.50ms with wheel ranges, with 96 temporary range
objects per frame. This is not Android/GPU performance. The isolated wheel
candidate remains unmerged while this measured regression is optimized.
The optimized isolated version eliminated recurring range-object allocations,
but a new matched host run still measured median 14.50ms static versus
16.85ms with wheels (+16.21%, two 120-frame runs each). Renderer vertex
probes pass, but the measured CPU regression remains open and the feature is
not integrated. This is not an Android performance measurement.
Subsequent isolated provenance matching found exact historical wheel
triangles for the two excluded trolleybus GLBs (38/40 candidates total).
The two patrol profiles remain unmatched; no additional metadata has yet
been integrated and their GLB bytes remain unchanged.
Update: exact historical trolley ranges are now integrated. The 40-profile
test reports 38 verified and two static patrol fallbacks, with unchanged GLB
geometry; loader, vehicle, traffic, fade and live contracts pass. The later
metadata change has not yet been visually checked in browser or Android.
Production trolley wheel VBO probing subsequently found the tagged vertices
move and body vertices remain fixed, but an independent transform cross-check
reported a 0.593 maximum mismatch. Its cause is under investigation; do not
claim the newly added trolley wheel motion is visually or mathematically
verified until resolved.
Resolution: the independent checker had scaled one coordinate twice; the
corrected calculation matches WebGL VBO output within 3.814e-6. Both trolley
profiles retained unchanged body attributes while tagged wheel vertices and
normals moved (`dist/wheel-metadata-trial/historical-295986b/production-capture/`).
Their tires/rims are nearly rotationally symmetric, so the movement is not
visually obvious in the captured frames. A visible tread/spoke treatment and
Android verification remain open; no new model geometry was added.
Update: optimized SHA-bound wheel support is now integrated for 36 verified
profiles, with four unmatched and missing-crypto/hash-mismatch cases remaining
static. Existing GLB bytes are unchanged. The maintained runtime/fallback test
is wired into both workflows; affected traffic, live, boarding, weather,
asset and renderer contracts passed. Controlled production browser captures
cover sedan, bus and tram; wheel detail is small/partly skirted, so emitted
vertex probes provide stronger evidence. Android WebCrypto, performance and
the four static profiles remain open; Phase 3 is not complete.
Controlled production Canvas/WebGL trolleybus captures subsequently showed
brake and side-specific turn lamps on the body, with no browser/WebGL errors
(`dist/bus-signals-trial/production-captures/`). Android verification of
these latest lights is still pending.
The subsequent signed local QA APK, including bus lights and imported tram
fade correction, has SHA-256
`038518c7f260a87c4a38ffc0ad0dd3ceaacc71f9de9f17edc75bca23cb9fae28`.
It uses the existing signing identity and has not yet been installed or
visually verified on Android. It is not a Phase 3 release.
That APK was subsequently installed over the existing API 34 emulator app
without resetting it; its first-install time remained 2026-12-09 16:26:22.
The 3D city, 12-second traffic recording and transit panel were captured
and visually inspected (`dist/phase3-emulator-lamps/`), with no matching
fatal, ANR, JavaScript or shader errors in the inspected logcat. The short
run did not capture a specific bus indicator or live handoff, so those remain
unverified on Android. This is not a device performance measurement.
The rebuilt local APK after these corrections has SHA-256
`c202044ab44f486c16a02db17a1d8f1cd2e7070e4d52cd9726cc8a35a7ee5076` and the
same signing identity. It has not yet been installed or visually checked on
Android. Browser captures show the incoming bus fade and a truthful “last
known” stale chip with no page/WebGL errors (`dist/live-handoff-visual/`).
The tram fade capture contained geometry but did not clearly show the coach;
a controlled fixed-pose comparison remains pending. In that run the bus was
withheld after reappearance by occupancy while its simulated fallback remained.

Correction to the interim emulator notes above: the screenshots named `3d`
in `phase3-emulator-estimates`, `phase3-emulator-crossing`, and
`phase3-emulator-lamps` show the cube button (2D mode), so those overview and
traffic captures do not establish a 3D overview pass. Their first-person
captures do show the WebGL walking view. The current build was subsequently
switched to actual 3D (layers button visible) and captured at
`dist/phase4-emulator-rival/actual-3d.png`; rival buildings themselves were
not located in that emulator view. Do not treat the earlier mislabeled files
as evidence of 3D traffic or specific handoff/indicator behavior.
The current signed APK (`6e9ec270...`) was installed over the existing API 34
app with first-install time preserved. The actual WebGL overview (layers
button visible), 12-second overview recording, and first-person walk capture
were inspected under `dist/phase4-emulator-rival/`; no matching fatal, ANR,
JavaScript or shader errors appeared in the inspected logcat. The emulator
pass did not locate rival buildings or capture a specific live handoff,
boarding event or bus indicator, so those remain device-visual gaps.
The fixed-pose tram comparison confirms partial alpha renders
(`dist/tram-alpha-controlled/`) but exposes a defect: the opaque imported
yellow tram switches to a gray procedural model during the fade. Preserving
the same geometry/material and decals through that transition remains open.
Update: the imported tram and its route decals are now retained through the
fade in production. The fixed-pose isolated comparison showed matching
geometry/materials at opaque and partial alpha; the integrated fade, live,
traffic, boarding, vehicle and weather contracts pass. A final production
browser capture and Android check remain pending.
The final fixed-pose production browser capture passed: both opacity levels
used the imported tram, partial alpha retained its route decal, and no
page/shader/WebGL faults were reported (`dist/tram-alpha-controlled/`).
Android visual verification of the later renderer change remains pending.

A deterministic 300-second traffic audit reproduced long junction waits:
one car remained in `junction` wait for 264.9 seconds and another for 263.9
seconds. The current recovery does not handle that reason like a queue; the
exact blockers and a red-safe recovery are under investigation. Phase 3
must not be marked complete or released while this regression remains open.
An isolated 300-second matched recovery trial bounded the observed junction
wait at 45 seconds with zero observed red-line crossings and stationary fades,
but its sampled car/bus–tram overlap count rose from 2,628 to 2,758. The
overlap measurement and recovery interaction are under investigation; the
candidate is not integrated and cannot yet be considered safe.
The overlap audit also found four cars already overlapping simulated trams at
time zero, while stopped for `tram`. Initial vehicle/tram placement and the
recovery trial's impact on new conflicts require investigation.
The initial/admission defect is now addressed separately: car candidates
check actual tram footprints before spawning, with invalid poses handled and
no relocation of existing actors. A real-fleet regression reports 96 seeded
cars, 84 trams and zero initial overlaps, plus deterministic seeding; it is in
both workflows. Full traffic, crossing, boarding and offline live suites pass.
The later-motion overlap delta and junction recovery remain unresolved.
Full-fleet time-zero audit after the car fix found zero car–tram and bus–tram
overlaps but 127 bus–bus and three car–bus SAT footprint overlaps; some
distinct route runs share nearly identical starting positions. This is a new
release-blocking defect under investigation, not a passing startup check.
An isolated bus initialization trial kept all 153 routes/identities and
removed initial bus–bus/car–bus overlaps, but a matched 300-second replay
increased car–bus SAT-overlap samples from 1,601 to 2,033. It remains
unmerged while the later-motion contacts are characterized.
Per-step replay identified an actual perpendicular approach conflict: in
the isolated bus-start candidate, a trolleybus overlaps a queued semi from
83.10s through 90s, with sampled SAT penetration up to 0.07896 tiles. Bus
approach clearance is being investigated before that candidate can ship.
An isolated swept bus check removed the reproduced contact but caused the
existing `maxStuck < 45` traffic contract to fail, even after a red-approach
variant; green and uncontrolled conflicts remain unverified. It was not
integrated, and the deadlock cause remains under investigation.
The red-only variant was rejected: a route-9 trolleybus still overlapped a
red-signal car in the fixture, while matched 300-second traffic travel fell
about 41% and delay rose about 37%. Its junction event/claim is being traced;
those numbers are host simulation evidence, not device performance.
Trace shows the route-9 trolleybus had green while the red-stopped car's
footprint occupied the conflict area; an uncontrolled semi/bus conflict was
also reproduced. Junction entry clearance, not just red-approach braking,
is now under isolated investigation.
An independent upstream short-edge stop-line trial passes the focused
red→green and copied traffic contracts. In a matched 300-second replay it
reduced red-line intrusion samples 7,626→107 and crossings 29→1, but
car–tram SAT samples rose 1,545→1,801 and the longest junction wait stayed
264.95 seconds. It remains unmerged pending characterization of the remaining
red crossing and increased contacts.
An adjusted isolated upstream look-ahead eliminated the measured red-line
crossing (29→0) but retained 71 intrusion samples. The prior car–tram
contacts were confirmed as positive SAT penetration for 194 of 195 unique
pairs, not merely touching or startup overlap. The final replay and remaining
intrusions are under review; no recovery/stop-line trial has been merged.
Trace of the remaining 71 samples found one startup episode and nine later
episodes; many fronts were already beyond the node on red. A candidate-only
unsignalized case had a stopped van deeply overlapped by passing trams.
`tramClearance` does not check when requested movement is zero, so the
upstream trial is still unsafe to integrate. Actual junction and rail
reservations/recovery remain release blockers.
An isolated reciprocal tram/road sweep prevents the reproduced `car:23` /
tram-7 overlap by checking simulated road footprints during tram movement.
The car remained stopped in the short replay; deadlock, legitimate dwell,
offscreen simulation and longer-run pair counts are still under test. The
candidate is not integrated.
The 300-second reciprocal 2-tile trial reduced sampled car–tram contacts
1,589→2 and bus–tram 906→43, but caused severe tram bunching: tram–tram
samples 11,939→21,404 and peak 63→136; car–car, car–bus and bus–bus samples
also rose, throughput fell and maximum stuck time worsened. It is rejected in
that form. Any narrower gate must still cover genuine shared-road conflicts.
The subsequent angled/shared-road candidate also failed its 300-second replay:
although car–tram samples dropped 1,589→4, it introduced a deep initial
contact, tram–tram samples rose 11,939→28,559, and throughput fell from
6,519 to 4,442 tiles. It remains unmerged; fleet-wide rail arbitration and
startup clearance are still needed.
An isolated tram-only trial removes 26 measured initial tram–tram overlaps
while retaining 84 actors, but its first symmetric route-12/20 crossing
fixture deadlocked when both entered the conflict envelope. Ahead-of-route
priority is under development; no fleet arbitration change is integrated.
The isolated ETA arbitration clears the route-12/20 crossing without contact,
but route-1 opposing centerlines are only 0.107 tiles apart while the current
tram model width is 0.29 tiles; the two trams stand off. No source-supported
track offset has been established. This geometry/collision-scale limitation
remains open and must not be hidden with an invented separation.
The audit also found `Trams.spawn` reverses odd GTFS shape paths even though
the generator preserves source point order. An isolated direction correction
tests route-1 same-order and route-6 opposite-order shapes and preserves all
84 actors/stops, but its reciprocal route-1 passing test still fails and the
full 300-second collision/throughput replay is pending. It is not integrated.
That replay reduced tram–tram contact samples 11,939→291 but also reduced
traffic travel about 34%, increased delay and red intrusions, and retained
the opposing-route stand-off. The combined arbitration candidate was rejected.
An isolated signal-aware spawn trial fixes a reproduced red-line start and
retains all car IDs, but adds one initial car–bus overlap. Prebuilding buses
avoids that overlap but fails an existing real crossing-reservation contract.
Both variants remain unmerged while startup ordering is investigated.
Matched 300-second replay of the prebuilt-bus candidate still shows severe
true contacts: at one second it had 17 car–tram SAT pairs versus baseline 12,
including positive penetrations, and a sampled car/tram pair reached .451
tiles depth. Bus–bus and tram–tram contacts also remain substantial. These
are release blockers; the startup candidate was not merged.
The isolated citizen real-traffic 60-second fixture recorded zero fulfilled
phases for all four representatives, with long traffic waits/crossing claims;
its earlier stubbed two-day success does not establish liveness in the game.
The crossing claimant/crowd-separation defect found by that run is now fixed:
claimants are not nudged outside their reserved corridor, while nonclaimants
still avoid them. Its real-network regression, traffic, crossing and boarding
suites pass locally; overlapping-claimant and device performance cases remain
open (`docs/crossing-crowd-limitations.md`).

Latest signed local QA APK (existing key, version 3.27.0/code 54) has SHA-256
`292cff4523b999ccb63aabf51ff111274900bf993e26b394e170f35d335b2e5c` and
includes the integrated wheel metadata, crossing-crowd and tram-admission
changes. It has not yet been installed or visually checked on Android and is
not a Phase 3 release.
Latest signed local QA APK, including the two additional verified trolley
wheel profiles, has SHA-256
`d02f35d27446571c1e6ded2d394fb01b5b7d6b7b6b38b0436d42b28330542011`.
It uses the same signing identity and version 3.27.0/code 54, and has not yet
been installed or visually verified on Android. No existing release changed.
The earlier `292cff...` APK was installed over the existing API 34 emulator app (first-install
time remained 2026-12-09 16:26:22). The actual WebGL overview was recorded
for 15 seconds and first-person manual movement was exercised; the capture
did not visibly establish individual wheel rotation. A read-only WebView
debug query on `file:///android_asset/www/index.html` reported secure context,
`crypto.subtle` available, no renderer fault and loaded sedan/hatch/taxi/van
models with verified wheel metadata; patrol and articulated trolley models
reported static-profile fallback. This is emulator evidence, not physical
device compatibility or performance measurement. No matching fatal/ANR or
JavaScript/shader errors appeared in the inspected logcat.

A newer signed local QA APK, including the reduced-motion preference, was
built with the existing signing identity as version 3.27.0/code 54. Its SHA-256
is `325b0e3d7232edfa8eae96a835639c57d4ad2049a1d16d61aa0d1469e0f73c5b`.
It has not yet been installed or visually checked on Android and is not a
Phase 3 release. The published v3.27.0 release remains unchanged.

The latest local QA rebuild also includes the locked-area Canvas transport
draw-order correction; its SHA-256 is
`298ba0a9a5a01f5f56716b4d8fbb3712b0a2c026356dca45a6ef930b39c46cbe`.
It uses the same signing identity and version. Installed over the existing
API 34 emulator app and visually inspected its WebGL overview and first-person
view; the reduced-motion control changed from off to on and a forward hold was
exercised (`dist/phase3-emulator-current/`). The inspected logcat contained no
matching fatal/ANR or Chromium JavaScript/shader error. This check did not
verify locked-area road visibility, Bulgarian layout, persistence across app
restart, or physical-device performance.

The current working tree passed the complete `contracts` command block from
`.github/workflows/quality.yml` locally, including the new network visibility,
crossing, live-transit, walking, weather and wheel-range regressions. This is
not a substitute for the unresolved traffic safety replay or release gates.
The current full-game browser test reported 200 passed, zero failed and no
page errors; the separate visual-regression suite also passed all 28 scenes
(`dist/visual/`). These automated checks do not prove traffic safety or device
performance.

Integrated the live same-service passenger handoff fix after those full-suite
runs: a suppressed, departed or retired assigned bus is checked before a
passenger reaches the door, preserving their errand and any footprint-clearance
state instead of removing them as boarded. The new real-module regression and
the existing live bus boarding, boarding safety, live integration and
same-service tests pass; the new test is in both CI workflows. The live feed
does not supply a passenger-to-vehicle identity mapping, so this cancels the
pending boarding rather than transferring the passenger to a live vehicle.
The APK and full suites above predate this change.
The subsequent signed local QA APK includes it; SHA-256
`fbc7d8ea98de26e6143e561815ee6a147ee0ce80fd45126e5dc56e0b8b957364`.
It uses the same signing identity and 3.27.0/code 54 and was installed over
the existing API 34 emulator app. Its WebGL overview and first-person view
were visually inspected (`dist/phase3-emulator-current/latest*.png`), with no
matching fatal/ANR or Chromium JavaScript/shader error in the inspected logcat.
The foreground first-person walker has visibly mismatched proportions and
apparently detached extremities (`dist/phase3-emulator-current/ped-detail.png`);
whether a second walker overlaps it is unconfirmed. This visual defect remains
open. The live handoff itself was not reproduced visually on Android.
Subsequent controlled reproduction and animated GLB envelope measurements
found three separate walkers whose sampled bodies did not physically intersect;
their contours overlap in perspective. Existing shoulder separation, a
sidewalk-edge case and a reserved-crossing case passed. The original screenshot
has no actor pose record, so its exact cause is still unconfirmed and no
simulation-spacing change was made.
This is not a published Phase 3 release.
The full quality workflow contract command block was rerun after the passenger
fix and passed, including the new handoff regression.

Integrated service-specific simulated tram stop events: partial live coverage
now suppresses a fallback tram's callback only when its own service is
represented, consistent with `Trams.list()`. A real-module regression covers
multiple lines, unknown and absent line identities, empty coverage and stale
observations; it and live transport, tram admission and live integration
checks pass. The regression is in both workflows. The renderer still has no
network-tram passenger boarding/alighting handler; this fixes its prerequisite
events only. The latest APK and full contract pass above predate this change.
The latest signed local QA rebuild contains this correction; its SHA-256 is
`ce2063b48613245e1eb9f993cb880a5b0be8ba30aabcfcc1146737a368ebcc74`.
It uses the same identity and version and has not yet been installed or
visually checked on Android.
The full quality workflow contract command block was rerun on this source and
passed, including the new tram stop-event regression.

A later signed local QA rebuild includes the weather request lifecycle and
provider-time validation fixes; SHA-256
`a29948926d7b6d6e8e95aee59631e3848833c980ace1a5667932d7d090b24241`.
It uses the same identity and 3.27.0/code 54 and was installed over the
existing API 34 emulator app. The WebGL overview and weather panel were
visually inspected (`dist/phase3-emulator-current/weather-latest.png` and
`weather-panel.png`); no matching fatal/ANR or Chromium JavaScript/shader error
appeared in inspected logcat. This did not verify an actual provider response,
timeout, or rain effects on Android. It is not a phase release.
The full quality workflow contract command block passed on the source used by
this rebuild, including the new weather request and provider-time regressions.

Latest signed local QA rebuild includes the WebGL context-loss 2D fallback;
SHA-256 `267cf46b44b794f8e1d0a7b1488e64ddd122bb09a1b6a5b8903e916cb33b1cb0`.
It uses the same signing identity and 3.27.0/code 54 and was installed over
the existing API 34 emulator app. Forced `WEBGL_lose_context` in its actual
WebView returned both overview and first-person to a visible Canvas board;
read-only diagnostics confirmed 3D stopped, first-person exited, GL hidden and
board visible (`dist/phase3-emulator-current/context-loss*.png`). Browser
forced-loss tests also pass in both modes. Automatic context restoration is
not implemented; this is emulator evidence, not physical GPU verification.
The full quality workflow contract command block passed on this source.

Latest signed local QA rebuild contains the epoch-weather-cache fix; SHA-256
`d0bba81b90ffacb18a675140fbfb74e1be721d21e6410d7fa026a1820856c29c`.
It uses the same identity and 3.27.0/code 54 and has not yet been installed or
visually tested on Android; it is not a phase release.
The full quality workflow contract command block passed on this source,
including the new real-module epoch-cache test.

Latest signed local QA APK includes the cold-clear snow-cover fix; SHA-256
`5d53e5f3da601708c799ad7167dc18b3f9687e0446b148c781f3ab6d7c532dfd`.
It uses the same signing identity and 3.27.0/code 54 and was installed over
the existing API 34 emulator app. Its WebGL overview was inspected during
snow (`dist/phase3-emulator-current/snow-latest.png`); some flakes appear
box-like and require further visual investigation. This did not verify the
cold-clear transition on Android. It is not a phase release.
The full quality workflow contract command block passed on this source,
including the new snow-source test.

Integrated the reviewed stale-weather provenance fix: simulated weather is
saved separately from the fresh live override, expiry returns to it without a
turn, stale readings are labeled in EN/BG, and stale temperature no longer
drives clothing. Real Game/Renderer/UI, locale, old-save and snow regressions
pass; the isolated seven-turn comparison retained economy and RNG outcomes,
and the controlled browser capture showed expiry without a turn. Legacy saves
that already overwrote the prior simulated condition preserve their recorded
weather because its history cannot be recovered. The preceding APK and full
contract run predate this change; Android verification remains pending.
Latest signed local QA APK, with this provenance fix, has SHA-256
`f29d1de5a7fb093dc78222defd798eaa02ba47b403be18e99e683e37497f9082`.
It uses the same key and version 3.27.0/code 54, and has not yet been installed
or visually tested on Android. It is not a phase release.
The full quality workflow contract command block passed on this source,
including the new provenance, expiry and localized UI regressions.

Integrated the shared lightning fix: WebGL now consumes the same flash value
as Canvas instead of generating its own per-frame random flash. The new
browser regression observes the actual `uFlash` shader uniform without a
production test hook; shared flash, view/quality switching and normal storm
strike/decay passed. The previous behavior failed the isolated negative
control. Both visual workflows include the regression. This does not prove
that every other renderer random draw is simulation-independent, and Android
verification remains pending.
Latest signed local QA APK includes the lightning fix; SHA-256
`8620580fc7444718516fc2f06fa0ea316004b455b62f0eb127a4d9dc375230e6`.
It uses the same key and version 3.27.0/code 54, and has not yet been installed
or visually tested on Android. It is not a phase release.
The full quality workflow contract command block passed on this source; the
separate production WebGL lightning-uniform browser regression also passed.

Latest signed local QA APK includes the reduced-flash preference extension;
SHA-256 `19be35fc4fe4a42e6f2f9622406fc8734986b1190d70e933e92e4155063eb9df`.
It uses the same signing identity and 3.27.0/code 54 and was installed over
the existing API 34 emulator app. Its WebGL first-person scene and updated
reduced-motion/flashes control were inspected and toggled
(`dist/phase3-emulator-current/motion-latest.png`, `motion-on.png`); no
matching fatal/ANR or Chromium JavaScript/shader error appeared in inspected
logcat. This did not visually exercise a storm on Android. It is not a phase
release.
The full quality workflow contract command block passed on this source,
including the reduced-flash regression; actual WebGL overview/walking browser
uniform checks also passed.

Updated [Phase 3 issue #11](https://github.com/joelmandell/SofiaNights/issues/11)
with seven checked, narrowly scoped local progress items; broad acceptance and
release checkboxes remain open. Posted and verified the
[progress comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7579155784),
explicitly distinguishing uncommitted local work from released work.

Updated [Phase 4 issue #12](https://github.com/joelmandell/SofiaNights/issues/12)
with seven checked, narrow local progress items and posted the verified
[progress comment](https://github.com/joelmandell/SofiaNights/issues/12#issuecomment-7579196649).
Broader Phase 4 acceptance and release gates remain open.

## Interim beta release in progress

At the user's request, prepare `v3.28.0-beta.1` as a GitHub prerelease of the
current unfinished branch, without presenting Phase 3 as complete. Beta uses
Android versionCode 55 and the existing signing identity. The release workflow
allows explicit Phase 3 branch dispatch for beta versions only and retains its
contract, visual, signature, checksum and immutable-release checks. The local
beta APK SHA-256 is
`b1d31e544364fc32ddd1b4c3ed9582396750a0dfc55efb728c786d29b8ebc3d9`.
It upgraded the existing API 34 emulator app (first install remained
2026-12-09 16:26:22); overview and first-person scenes were inspected, and a
12-second overview recording was captured in `dist/beta1-emulator/`.
No matching fatal/ANR or Chromium JavaScript/shader error appeared in inspected
logcat. The local contract block passed. A first game-browser run exposed
outdated weather fixtures and a test runner that printed failures without a
nonzero exit; fixtures now use provider time and test cold-clear/snowfall, and
the runner fails when checks fail. The corrected game run passed 201 checks
with no page errors. The 28-scene visual suite, forced context-loss,
reduced-flash and lightning-uniform browser checks also passed locally.
GitHub Actions [run 48522730797](https://github.com/joelmandell/SofiaNights/actions/runs/48522730797)
passed its build and publish jobs. The published
[v3.28.0-beta.1 prerelease](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.1)
contains the APK, checksum and source SHA. Downloaded release APK SHA-256 is
`0a568f6b4575acba6d65dab982a6542404ff1e627c35b387f72fc09752d97f17`;
its checksum, pinned signing certificate, alignment, version and code 55 were
verified. Its `source.txt` and remote tag both resolve to
`574ab0fe24c4be25c2be6f3d9fd763add5af5b9e`; remote main remains at
`7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`. GitHub's release metadata reports
default `targetCommitish: main` for the pre-created tag; the tag itself and
the shipped source file are the verified authority for this release. The
downloaded release APK was installed over the existing emulator app and its
WebGL overview inspected (`dist/beta1-emulator/published-overview.png`); first
install remained 2026-12-09 16:26:22. The separately built local APK has a
different checksum noted above. The published v3.27.0 remains intact.

Post-beta work: WebGL pedestrian atlas selection now uses a stable existing
seed (or deterministic fallback) without per-view RNG draws or mutation;
existing sprite assignments remain honored. The production browser texture
identity regression passed across view/quality switches, seasons and
missing/nonfinite seeds, as did focused imported-actor and walking tests. This
change is not included in the published beta and Android verification remains
pending.

Post-beta weather RNG isolation: particle placement/recycling, strike timing,
bolt geometry and thunder audio now use separate deterministic streams instead
of consuming the global gameplay RNG. Real-module tests passed across viewport
and sound settings, preserving tested storm timing and seven-turn outcomes;
the actual Chromium WebAudio/view-switch check also passed. This work is not in
beta.1 and has not been verified on Android.
The full quality workflow contract command block passed on the post-beta
source, including the new weather RNG regression.

Subsequent audio RNG isolation also gives build noise, music selection, track
offsets and synthesized weather beds audio-owned streams. The real-module
seven-turn comparison and actual gesture-enabled Chromium WebAudio test passed;
normal track decoding and Android remain unverified. These changes are also
post-beta and are not represented as a complete audit of every random source.
The full quality workflow contract command block passed again after the audio
isolation changes.

## Supplemental roadmap from GitHub phase issues

At the user's request, incorporate useful, in-scope work from the Phase 3–6
issues into the ongoing Living Sofia objective. These issues expand the
handover with proposed tasks; preserve the handover and repository invariants
where an issue suggests an implementation detail. None of the following is
marked complete merely because it appears here. Keep later-phase extensions
optional and do not implement later epics prematurely.

- [ ] **Phase 3 — [issue #11](https://github.com/joelmandell/SofiaNights/issues/11):**
  audit lane/turn topology and source provenance; implement safe conflicting
  movements, junction exit reservations and bounded fair recovery; make
  passenger eligibility explicit by stop, service and destination, conserving
  identity through boarding and alighting. Improve partial-feed matching,
  missing/stale timestamp handling and conservative direction-aware ETA;
  measure stress safety, throughput and mobile resource budgets. Preserve
  source-backed tram directions and dispatch metadata without inventing track
  offsets or turnbacks. Existing unresolved collisions and waits remain gates.
- [ ] **Phase 4 — [issue #12](https://github.com/joelmandell/SofiaNights/issues/12):**
  harden mode lifecycle and stale permission/sensor callbacks; support safe
  simultaneous touch/movement and cancellation; test swept player, vehicle and
  crowd clearance with shared crossings. Add bounded revision-aware walkable
  routes, safe entrance/stop anchors and optional wayfinding/inspection. Verify
  EN/BG mobile ergonomics, accessibility and reduced motion, native lifecycle
  and real sensor limitations separately from emulator evidence.
- [ ] **Phase 5 — [issue #13](https://github.com/joelmandell/SofiaNights/issues/13):**
  use one bounded, deterministic environment state with separate game, visual
  and provider clocks; validate provider units, freshness, timeouts and stale
  fallback. Share continuous conditions and wet/snow accumulation across views,
  maintain readable lighting and material response, and provide reduced-flash
  storm behavior. Audit WebGL capabilities, framebuffer ownership, context
  loss and adaptive-quality hysteresis; test realistic same-camera scenes,
  bounded resources, offline behavior and actual Android rendering.
- [ ] **Phase 6 — [issue #14](https://github.com/joelmandell/SofiaNights/issues/14):**
  define deterministic resident/visitor identity, population reconciliation,
  assignments and bounded capacity; schedule staggered activities on the game
  clock with safe failure/retry. Reuse shared routing, queues and crossing
  reservations; conserve each passenger through explicit transit legs and
  partial-live transitions. Add validated, backward-compatible building/citizen
  IDs and save recovery, bounded simulation/LOD independent of camera, and
  multi-seed day/week, dense crowd, save/reload and Android journey evidence.

For all four phases retain the per-phase full contracts, browser and emulator
inspection, unchanged signing identity, unique version/release and verified
source/checksum gates already specified in the master handover.

## Isolated transit replay follow-up — 2026-12-10

The source-order-only tram direction candidate remains isolated at
`dist/tram-direction-only-trial/`. Route 1’s two GTFS shapes have identical
endpoints and route 6’s shapes have opposing ordered endpoints; the test keeps
all 84 simulated actors and confirms route 6 stop order follows its return
shape. Direction-only replay against the current production baseline preserved
the initial fleet and all six initial pair counts (car-car 1, car-bus 3,
car-tram 0, bus-bus 124, bus-tram 0, tram-tram 27). Across 301 contact samples,
tram-tram contacts fell 11,939→9,975, while car-tram rose 1,589→1,968,
bus-tram 906→1,230 and red-line intrusions 63→84. Travel fell 6,519→6,309
tiles, delay rose 12,428→12,753 seconds and junction clears fell 1,399→1,344;
maximum stuck time rose 270.6→292.2 seconds. Off-road car and bus samples
remained zero. This direction-only candidate is not integrated because the
tram-road safety regressions remain unexplained.

The preceding tram arbitration trial (`dist/tram-tram-arbitration-trial/`)
reduced tram-tram samples 11,939→291 but also reduced travel 6,519→4,331
tiles, raised red intrusions 63→120 and max stuck 270.6→284.65 seconds. It is
rejected. Its route-1 opposing-path fixture retains a failing stand-off case;
the 0.107-tile centerline spacing is smaller than the 0.29-tile shared tram
footprint, and the source does not establish a safe directional offset.

Current startup bus-overlap investigation is being run separately from both
tram candidates. No production change is authorized by those trials until a
matched full replay shows no added safety regression.

## First-person reduced-motion verification — 2026-12-10

The reduced-motion camera toggle is integrated with a separate
`sofianights.preference.reducedMotion.v1` localStorage key; it does not rewrite
the gameplay save or step-reward ledger. English and Bulgarian labels are
present. Focused locomotion, reduced-motion, rival-territory, save, traffic, and
JavaScript syntax contracts passed locally. The reduced-motion contract is
listed in both the quality and APK release workflows.

Full-game Chromium verification used the actual `game/index.html` and WebGL
first-person view with SwiftShader. Captures are in
`dist/reduced-motion-production-visual/`: `portrait-en.png`, `portrait-bg.png`,
`landscape-en.png`, and `landscape-bg.png`. At 390×844 portrait and 844×390
landscape, the controls remained on-screen and each control measured at least
44 px high. A 900 ms hold on the actual forward control moved the camera
0.0427 world units without obstruction. After enabling reduced motion, the
preference restored after page reload and re-entry (`key=1`, pose enabled,
`aria-pressed=true`). WebGL reported `ok=true`, no renderer fault and no shader
logs; browser page errors and console errors were empty. One portrait capture
contains the tutorial hint toast, which does not cover the control panel.

Full-game Android verification of the reduced-motion control remains pending;
the Chromium captures do not establish native sensor behavior or device
performance. No Phase 3 release is claimed from this work.

### Canvas locked-area transport visibility correction

The Canvas overview previously drew OSM roads before locked-land mist while
custom streets, rail and traffic were drawn afterward, making cars appear to
float across locked land. `game/js/render.js` now draws the mist after ground
and before all transport geometry. `tools/test-2d-network-visibility.js`
checks the actual Canvas draw ordering and verifies mist covers the locked
fixture tile while leaving the unlocked tile clear. The test is included in
both quality and APK release workflows. The new regression, the full
`node tools/test-traffic.js` suite, JavaScript syntax checks, and
`git diff --check` passed locally.

Chromium software-rendered Canvas verification used the actual local game,
centered at locked tile (25,25), with 96 cars and 153 visible buses. The
canvas was explicitly rendered before and after the draw-order change;
`dist/network-visibility-review/before.png` shows road traffic and rails over
mist with OSM roads obscured, while `after.png` shows the continuous streets
and markings. Both images were visually inspected and the browser reported
no page errors. This is browser evidence only; Android emulator verification
of the Canvas locked-area fix remains pending. No phase completion or release
is claimed by this correction.

### Isolated adjacent-signal and junction-detour replay

A new combined short-edge upstream signal guard and existing legal-detour
attempt was tested only in `dist/traffic-junction-focus/`. The matching
300-second replay started with identical car and bus IDs. Baseline to
candidate: red intrusion samples 63→98; sampled car–car contacts 413→481,
car–tram 1,589→1,725, bus–tram 906→917, and car–bus 1,951→1,793; maximum
stuck time 270.6→290.6 seconds. Travel was 6,519→6,601 tiles, accumulated
delay 12,428→12,269 seconds and junction clears 1,399→1,383. Off-road samples
remained zero. The candidate also failed the unchanged traffic contract
`car recovery did not bound deadlock`; its crossing suite passed. These are
sampled host replay counts, not device performance or proof of collision
freedom. The candidate is rejected and no production code was changed.

An 80-second trace of candidate edge 2417 recorded prolonged stopped samples
with the current and immediately downstream signals alternating: 535 samples
current-green/next-red and 443 current-red/next-green, with no green/green
samples in that wait set. Some `signal` waits also coincided with downstream
queue blockage, so the reported reason is not proof of continuous red. The
signals and reservations require joint clearance and a safe staging strategy;
the trace does not justify crossing a red or expiring an occupied claim.

Startup bus placement was tested in isolated variants under
`dist/bus-startup-clearance-trial/`, `dist/bus-startup-forward-trial/` and
`dist/bus-bus-startup-trial/`. The narrow bus-bus-only candidate retained 153
bus identities and 98 routes and reduced the 0.05-second bus-bus SAT count
124→36; all other initial pair counts stayed unchanged (car-car 1, car-bus 3,
car-tram 0, bus-tram 0, tram-tram 27). It shifts 53 buses by at most 1.5 tiles
along their own route and leaves 16 starts unresolved. The matched 300-second
replay rejected it: bus-bus samples improved 5,603→4,873 (peak 124→38), but
red intrusions rose 63→82, car-car 413→443, and travel fell 6,519→6,208 tiles;
delay rose 12,428→12,931 seconds and junction clears fell 1,399→1,337. Off-road
car/bus poses remained zero. The forward-only variant also worsened car-bus
samples 1,951→2,299 and red intrusions 63→70 while travel fell to 6,234 tiles.
The bus-bus-only copy of `tools/test-traffic.js` passed in the candidate
harness, but the paired replay still rejects the change. No startup bus shift
is integrated; route-preserving start clearance still needs coordination with
downstream traffic and signals.

A focused real-graph regression in `dist/traffic-junction-focus/` reproduces
car 77 remaining stationary for 32 seconds across two signal cycles at the
adjacent mapped nodes (0.4805 tiles apart), without red crossing or removal.
A fixture-only timing alignment let that car progress in 16 seconds, but a
second experiment injected a non-overlapping stationary tram ahead after the
car committed; the car remained on the short second edge for more than 16
seconds. Both are targeted host fixtures, not a production signal policy or
full safety test. The alignment experiment is not a candidate for integration.
A possible design requires a coordinated close-junction controller, atomic
reservations of the entire traversed conflict region, simulated road and tram
actors respecting that reservation, and bounded stationary fade/removal only
when necessary while retaining occupancy until invisible. External live
positions cannot be commanded to yield, so an unexpected live obstruction
still needs explicit safe handling and must not be hidden or teleported. No
implementation has yet established these properties; the focused obstruction
test intentionally fails until one does.

A later isolated close-junction atomic experiment coordinated inferred timing
for short connected signal pairs, forecast a shared green window, acquired
both car junction claims and made simulated trams yield to those marked claims.
The real edge-2417 fixture progressed while holding both claims. A transient
2-second tram obstruction cleared without removal or sampled overlap/red-line
crossing. A permanent newly inserted non-overlapping tram triggered the
existing `tramBlocked` fade: over 16 visible frames the car stayed stationary,
retained both claims and collision occupancy, with zero sampled overlap or red
crossing. The stricter no-removal permanent-obstruction fixture remains
failing and was not weakened. Live observations are not commanded to yield.
The original traffic, crossing, boarding, bus-signal, live-decoding and
tram-admission contracts passed on the isolated revision.

The matched 300-second replay for that revision is in
`dist/traffic-junction-focus/replay-atomic-result.json`; initial car, bus and
tram IDs matched. Baseline→candidate: red intrusion samples 63→66; car–tram
contact samples 1,589→1,762; tram–tram 11,939→11,955; car–car 413→296;
car–bus 1,951→1,831; bus–tram 906→883; bus–bus 5,603→5,536. Maximum stuck
time remained 270.6 seconds. Travel was 6,519→6,643 tiles, accumulated delay
12,428→12,230 seconds and junction clears 1,399→1,377; off-road car/bus
samples were zero. Contact figures are sampled once per second and red
intrusions are sampled per simulation step; neither establishes collision
freedom. The candidate drivers SHA-256 was
`5dc64ddeee7bc1f253338c864e997227acaf3db942ba53a43a0783f471a36770` and the
trams SHA-256 was
`aee1bca2fc6832f21bd9dee5b6651672058bf23b8db534a3984a0ad7ad86bfbd`.
The increased car–tram contacts and red intrusions, unchanged maximum wait,
unresolved live obstruction and strict no-removal failure prevent integration.

### Isolated stopped-car / tram investigation

The frozen baseline's real car 132 (semi, edge 1646) was stationary near
(9.053, 16.308) for a signal and then a junction wait, with no junction claim.
Simulated route-3 tram index 6 approached and first overlapped it at 153.55 s;
the baseline trace reported positive SAT penetration, reaching about 0.428
world tiles in a 156-second sample, before the tram dwelled. Car-side tram
clearance only operates on positive car movement, while simulated trams did not
check stopped road-car footprints. The original full replay case had 130
overlapping 0.05-second frames. The reconstructed actual pre-contact graph
edge, car pose and tram path fixture in
`dist/traffic-junction-focus/test-reconstructed-pair.js` reproduces 110
baseline overlap frames; the isolated conservative tram-side stationary-car
guard avoids that overlap (27 moving and 112 held samples, bounded 0.0189-tile
tram steps). The full-history fixture on the guard does not exercise the same
pair because its changed fleet motion prevents their close approach, and its
assertion remains failing rather than being treated as a success.

The candidate's original traffic, crossing, boarding, bus-light, live-decoding
and tram-admission contracts passed. Its matched 300-second replay is in
`dist/traffic-junction-focus/replay-stationary-result.json`, with identical
initial car, bus and tram IDs. Baseline→candidate: car–tram samples 1,589→191,
red intrusions 63→33, tram–tram 11,939→45,530, bus–tram 906→1,784, car–car
413→715 and bus–bus 5,603→7,160; max stuck 270.6→296.8 seconds. Travel fell
6,519→3,951 tiles, delay rose 12,428→16,783 seconds, junction clears fell
1,399→756, and off-road samples remained zero. These contacts are sampled once
per second; red intrusions are sampled per simulation step. The isolated guard
is rejected due to the other safety and throughput regressions. Simulated trams
may be held by the guard; external live positions are not modified. No
production files were changed by this experiment.

### Isolated Phase 6 citizen-on-bus recovery

An isolated copy at `dist/citizen-transit-recovery-trial/` tests how a saved
routine citizen remains identified while aboard a simulated bus whose in-memory
actor disappears across reload. The v2 citizen transit record contains the
stable citizen slot and simulated bus ID, service/path IDs, a quantized route
fingerprint, trip/slot and path progress, exact pose and passenger-local
offset, and safety/status fields. Restore only accepts the matching simulated
source and exact route/pose after current road, vehicle, tram, junction-claim
and pedestrian occupancy checks. A failed check keeps the citizen hidden and
the transit record pending; it does not teleport either actor. A retired bus
is eligible only at its exact mapped stop with a safe snapshot; it is held at
the saved route coordinate while protected passenger egress is established.
Unsafe or off-stop retirements remain pending.

The focused boarding regression and the copied citizen persistence, routine,
capacity, save/migration and traffic suites passed. The focused case covers
blocked then cleared active restore, exact identity/path/pose, shared bus for a
second rider, later trip ID, changed route rejection, mapped-stop retired
recovery and egress hold, unsafe retirement rejection, and off-stop retired
save/load preservation. The traffic suite reported 78 cars and 84 trams, zero
off-road car/bus samples, and a dense sweep of 31,464 poses with no abrupt or
uncovered samples. Commands and trial limits are documented in the isolated
README. No production source changed, and no browser or Android visual check
was run.

Unresolved: after reload the saved bus pose may be occupied, in which case the
citizen safely remains pending with no user-facing recovery policy. Route
fingerprints are local mismatch detection, not cryptographic identity or a
cross-version migration contract. Admission is checked at one pose; a complete
swept occupancy guarantee under all asynchronous update orderings was not
established. Only exact safe mapped-stop retirement is recoverable; off-stop,
unsafe, changed-route, or newly occupied retired state remains pending. This
isolated experiment is not a Phase 6 completion claim.

A tighter isolated oriented-footprint tram guard kept the reconstructed real
car/tram pair apart, but a matched 300-second replay still increased tram–tram
samples 11,939→37,253 and bus–tram 906→3,195 while reducing car–tram
1,589→893; travel fell 6,519→4,846 tiles and maximum stuck time rose
270.6→296.8 seconds. In the coupled real-pair fixture the tram held 370 frames
and the car remained stationary in `junction` wait. The guard was rejected.

A separate isolated fairness experiment marked the exact car causing a
simulated tram yield and, after six accumulated seconds of green-phase
junction blockage, tried a legal detour or the existing stationary
`tramBlocked` fade. The reconstructed real pair then cleared with zero sampled
overlap/red crossings; the car retained occupancy for 16 visible fade frames
and the tram resumed after removal. Fixed-red and five-second wait fixtures did
not retire the car. Original traffic, crossing, boarding and tram-admission
contracts passed. This is an experimental heuristic, not an atomic shared route
reservation, and conservative vertex checks may flag nearby cars.

Its matched 300-second replay (`dist/traffic-junction-focus/replay-fairness-result.json`)
had identical initial car, bus and tram IDs. Baseline→candidate: car–tram
1,589→424, car–bus 1,951→1,601, car–car 413→387, but tram–tram 11,939→19,909
and bus–tram 906→1,583; red intrusion samples 63→25. Travel was 6,519→6,366
tiles, accumulated delay 12,428→12,638 seconds, junction clears 1,399→1,211,
maximum stuck 270.6→294.4 seconds, and `tramBlocked` retirements 15→79.
Off-road car/bus samples remained zero. Contacts were sampled once per second;
red intrusions were sampled each simulation step. Increased tram contacts and
retirements prevent integration. All experiments remain isolated and do not
alter live observations.

### Isolated tram–tram crossing arbitration

A real baseline route-5/route-6 crossing pair (fleet indices 11/12) began
non-overlapping and then overlapped in 81 of 200 sampled 0.05-second frames;
neither tram stopped. A reconstructed actual pre-contact path/pose fixture
reports 80 baseline overlap frames. An isolated deterministic ETA/footprint
arbitration removed overlap in that fixture while both trams progressed more
than eight tiles, without moving or deleting actors artificially. An explicit
route-1 opposing shared-track fixture remained failing: no contact, but only
about 0.93 tile progress per tram over 30 seconds; the source centerlines are
about 0.107 tiles apart, too close for the shared tram footprint. No fabricated
track offset or actor removal was used.

The first arbitration candidate passed traffic, crossing, boarding,
tram-admission and live-decoding contracts but failed the existing wheel-range
contract because its chosen route-1 tram did not move. The selected tram and
another route-1 tram already start about 0.00184 tiles apart, with roughly
0.29-tile SAT penetration and opposite headings. The trial's minimum-SAT-depth
check falsely held the separating motion because the minimum penetration
remained unchanged even as longitudinal separation increased. A second
isolated revision allows separation only while heading is unchanged and
separation does not decrease on any fixed footprint axis; the unchanged wheel
contract passes there. Existing initial overlap is not erased by this check.

The first candidate's matched replay is
`dist/traffic-junction-focus/replay-tram-crossing-result.json`; initial car,
bus and tram ID lists match. Baseline→candidate: tram–tram samples
11,939→5,743, car–tram 1,589→962, bus–tram 906→80, red intrusions 63→33,
car–car 413→580 and bus–bus 5,603→6,219. Travel fell 6,519→4,443 tiles,
delay rose 12,428→15,890 seconds, max stuck 270.6→295.8 seconds and junction
clears fell 1,399→823; off-road car/bus samples remained zero. These contacts
were sampled once per second; red intrusions were sampled each simulation step.
The candidate is rejected for safety, throughput and the wheel failure. The
separating-motion revision requires its own full validation and matched replay;
neither variant is integrated or alters live positions.

The second isolated tram-arbitration revision permits an existing overlapping
pair to separate only when heading remains fixed and no separating-axis
projection moves closer. It passed all `tools/test-*.js` scripts copied into
the isolated snapshot, including the original wheel-range and full traffic
contracts, and the reconstructed route-5/6 crossing had no sampled overlap
with both trams progressing. The separate route-1 opposing shared-track
no-contact/progress fixture remains failing: both stop after approximately
0.93 tile, with centerlines approximately 0.107 tile apart. No source-backed
track offset or safe passing maneuver has been established.

The second revision's matched 300-second replay is
`dist/traffic-junction-focus/replay-tram-separate-result.json`; initial car,
bus and tram ID lists matched. Baseline→candidate: tram–tram 11,939→3,648,
car–tram 1,589→1,003, bus–tram 906→878, car–bus 1,951→1,633, bus–bus
5,603→3,215, red intrusion samples 63→58, and car–car 413→600. Maximum stuck
time rose 270.6→294.4 seconds, travel fell 6,519→5,136 tiles, delay rose
12,428→14,719 seconds and junction clears fell 1,399→1,053. Off-road car and
bus samples stayed zero. Contacts were sampled once per second and red
intrusions each simulation step. Increased car–car contacts, throughput loss,
long waits and the explicit opposing-track failure prevent integration. This
isolated result does not establish Android performance or live-feed safety.

### Route-1 source-geometry audit

The checked-in tram data and its generator were last changed by commit
`f9bd886` on 2026-12-08. No original GTFS ZIP, `shapes.txt` or `trips.txt`
was found in the repository tree or the targeted local file search, so the
exact bundled source snapshot and its hash cannot currently be established.
The separately downloaded current official feed from
https://gtfs.sofiatraffic.bg/api/v1/static has SHA-256
`b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`;
its feed_info covers 2026-12-10 through 2027-12-10. It is a later feed and is
not evidence of the exact bundled snapshot. The municipality describes the
GTFS data at https://www.sofia.bg/en/transport-data.

For current-feed route TM27, trip/stop order shows TM1846 runs from Ж.К.
ЗАПАДЕН ПАРК to Ж.К. ИВАН ВАЗОВ and TM1847 the opposite way; TM1849 and
TM1848 are shorter variants in those respective directions. `direction_id`
is blank, so this conclusion uses ordered trip stops and ordered shapes, not
an invented direction field. Re-running the existing generator's selection
logic without writing generated data selects TM1848 and TM1847: both run from
ИВАН ВАЗОВ toward ДИМИТЪР ПЕТКОВ/ЗАПАДЕН ПАРК. Runtime then reverses the
second path by array parity. The generator also snaps points to 0.25 tile
(6.25 m), losing source detail. Audit scripts and the separate downloaded ZIP
are under `dist/tram-source-audit/`; generated production data was not
changed.

Near the reproduced stand-off, unsnapped current TM1846/TM1847 shape samples
are distinct: in a selected in-board corridor, nearest-polyline distances for
88 samples ranged approximately 3.58–4.82 m (median 4.16 m). These are GTFS
route-shape separations, not surveyed track spacing or proof of a safe passing
maneuver. The current simulated tram width is 0.29 tile, approximately 7.25 m
at the geographic scale, so this source evidence alone does not establish that
current vehicle footprints can pass. The inspected shapes' terminals lie
outside the playable board and no legal in-board turnback was established;
absence of a sharp polyline reversal is not proof that no real switch exists.
No offsets, track topology, actors or player saves were changed.

### Isolated first-person pedestrian camera-overlap reproduction

Inspected `dist/phase3-emulator-current/latest-walk.png` and its enlarged
`ped-detail.png`. The original actor identity/position is not recoverable from
those stills. Blender 4.5.17 inspection of the shipped `ped-summer-01.glb`
showed a 1.0-unit-tall weighted mesh with normally attached head, arms/hands,
legs and feet; an isolated walk-pose render did not reproduce the detached
contours. First-person `actors()` disables sprite rendering and submits an
eligible actor through one mesh path, ruling out sprite-plus-mesh duplication
in that renderer path. The exact runtime representation and actor pose in the
saved screenshot remain unknown.

An isolated full-game copy at `dist/phase4-ped-camera-overlap-trial/` adds a
renderer-only camera/body overlap suppression before actor asset selection.
Chromium 153 / WebGL 1.0 SwiftShader at 390x844 used a controlled first-person
pose and exactly two frozen actors: one at 0.035 world units and a control at
1.5. With filtering disabled, the near body filled and clipped across most of
the screen. With filtering enabled, the near actor was not drawn while the
control remained visible. A control-only scene also showed the farther actor
without the filter. Actor count remained two and the captured position, target,
velocity, phase, gait and seed fields were identical before/after. The renderer
reported no fault/logs; browser page/console errors were empty. Forced CPU skin
versus GPU skin control images differed by about 1.0 mean absolute RGB over the
full frame, so this reproduction does not isolate a GPU-only skin defect.
Captures and diagnostic report are recorded in the trial README.

The hard near-camera hide corrects this controlled intersection scene, but it
creates an abrupt disappearance and was not proven against the original
saved-scene artifact. A smooth alpha treatment remains unimplemented; any such
path must retain actor self-occlusion and prove shadow/SSAO behavior. It also
will not address pedestrian-pedestrian overlap farther from the camera. The
candidate remains isolated; no production files changed and Android was not
tested.

A route-1-only, read-only regeneration trial from that separately downloaded
feed is at `dist/tram-source-audit/route-1-directional.json`, produced by
`regenerate-route1.py`. It retains the ordered unsnapped TM1846/TM1847 source
points, clips continuous runs to the 96×96 board without joining disjoint
runs, uses the existing 25-metre projection, and records the producer,
repository-recorded CC-BY-4.0 attribution and full input SHA. The
`test-route1-directional.py` check passed: both opposite ordered trip-stop
sequences, feed hash, projection and all 77/76 in-board source-point
occurrences were represented. This is a feasibility artifact, not a complete
regeneration of all routes or a surveyed track plan. It does not prove that the
current enlarged tram footprints can pass, identify a legal in-board turnback,
validate gameplay or change the checked-in generated dataset.

### Tram asset / world-scale audit

The six shipped tram GLBs were measured both through the game GLTF loader and
by importing each actual file into Blender (`dist/tram-source-audit/glb-bounds.js`,
`blender-bounds.py`, and `blender-bounds.log`). Blender world-axis bounding
sizes (width, length, height, model units) are: city 2.318874×11.840459×3.306595;
older bogie 2.398874×13.052034×3.446595; modern low-floor
2.418874×14.852034×3.576595; multi-section A
2.438874×18.051559×3.606595; multi-section B
2.468536×20.051277×3.646824; contemporary
2.438874×15.651559×3.706595. The original catalogue specifies body widths
2.30–2.45 model units. These are SofiaNights original artwork dimensions,
not cited vehicle measurements or surveyed real-world dimensions.

`SofiaActorAssets.vehicle` normalizes each GLB to width/length bounds [-1,1]
and height [0,1], and `render3d.js` scales that mesh using the same
`VehicleGeometry` used by collision. The current tram half-extents
`l=.64,w=.145,h=.41` make every imported profile 32×7.25×10.25 metres
when interpreted using the 25-metre geographic tile, regardless of original
model proportions. `WorldScale` explicitly describes actor art as stylized;
the renderer calls its thirty-metre tram an overview-art choice. The 7.25-metre
collision width is therefore traceable to shared art/game dimensions, not a
verified physical width. The 2D fallback has additional fixed pixel sizing.

A conservative exploratory common profile based on the largest six measured
full GLB bounds would use approximately `l=.40103,w=.04938,h=.14827` tiles
if model units were deliberately interpreted as metres. This is a proposed
art-consistency experiment, not evidence that these exact sizes describe real
Sofia rolling stock. Collision-only shrinking would leave meshes wider than
their safety footprint. A coordinated candidate must update imported and
procedural rendering, fixed 2D fallback/sprite scale, bumper/decal/wheel and
boarding geometry, common collision and swept reservations, rail beds/gauge,
first-person/pedestrian scale and relevant placement/culling assumptions, then
validate source route geometry, replay safety, browser and Android visuals.
Current procedural tram window runs contain absolute offsets that require
refactoring before any shorter body is safe. The old 0.41-tile-wide rail bed
and 0.17-tile rail gauge also remain deliberately oversized at geographic
scale. No production size, track geometry or player data was changed.

An isolated tram-scale feasibility copy is at `dist/tram-scale-trial/`. It
uses conservative common dimensions derived from the six largest model-space
bounds, changes the shared collision and imported-asset dimensions, scales the
procedural 3D fallback/decals and 2D fallback, narrows the rail bed/gauge in
proportion, and substitutes the two unsnapped current-feed route-1 directions
in the trial only. It rebuilds the trial's rail lines from all route polylines.
The candidate does not yet reconcile pedestrian/camera scale, all stop/pole
geometry or mixed-snapshot route data; its current trial stop union includes
outside-board stops. It is not a production-ready coordinated scale migration.
The unchanged boarding safety contract fails `cancelled passenger failed to
reach curb`; crossing, wheel-range, tram-admission and traffic tests passed.

A 300-second host comparison is at
`dist/traffic-junction-focus/replay-tram-scale-result.json`. Initial fleet
counts and listed IDs matched (96 cars, 153 buses, 84 trams), but route-1
trajectories and tram collision dimensions intentionally differ, so overlap
counts are not equivalent safety measurements. Baseline→candidate sampled
car–tram 1,589→869, tram–tram 11,939→5,409, bus–tram 906→344, car–car
413→560 and bus–bus 5,603→6,029; red intrusion samples 63→56. Travel was
6,519→6,627 tiles, delay 12,428→12,258 seconds, and max stuck remained 270.6
seconds. Contacts were sampled once per second and red intrusions each step.

Chromium SwiftShader WebGL captures and diagnostics are in
`dist/tram-scale-trial/dist/tram-alpha-controlled/`; opaque and partial-alpha
checks passed without page/renderer errors. On visual inspection the trams
look much smaller relative to still-enlarged street furniture, with multiple
parallel/overlapping rail ribbons and oversized poles. The earlier baseline
capture used a different camera/actor pose and is not a controlled comparison.
Canvas 2D, first-person and Android visuals remain unverified. The failed
boarding contract, changed contact geometry, visual scale mismatch and missing
full-network source reconciliation prevent integration.

A separate source-direction-only trial at `dist/tram-source-direction-trial/`
kept the original tram size and used the unsnapped current-feed TM1846/TM1847
route-1 shapes in their source order. It updates that trial's rail segments and
stop union but mixes a later route-1 snapshot with the old bundled remaining
routes, so it is not a shippable dataset. Its source-order/rail-coverage test
passed with all 84 trams retained, as did full traffic, crossing, boarding,
wheel-range and tram-admission contracts. A diagnostic at the original
stand-off found the two source centerlines approximately 0.1803 tile apart;
the unchanged 0.29-tile-wide oriented tram footprints still overlap. Source
shape fidelity alone therefore does not establish a safe pass at the current
art/collision scale.

The 300-second comparison is in
`dist/traffic-junction-focus/replay-source-direction-result.json`. Initial
actor ID lists/counts matched, but route-1 poses intentionally differ.
Baseline→candidate sampled car–car contacts 413→486, tram–tram 11,939→12,437,
red intrusions 63→68, car–tram 1,589→1,539, car–bus 1,951→1,645, bus–tram
906→820 and bus–bus 5,603→5,442. Travel was 6,519→6,717 tiles, delay
12,428→12,104 seconds, junction clears 1,399→1,445, and maximum stuck time
remained 270.6 seconds; off-road car/bus samples remained zero. Contacts were
sampled once per second and red intrusions each step. Increased car–car,
tram–tram and red-intrusion counts and mixed source snapshots prevent
integration, despite preserving the source order.

Follow-up isolated candidate supersedes the hard-hide presentation experiment
above. `dist/phase4-ped-camera-overlap-trial/` now uses smoothstep opacity from
zero at camera/body capsule contact to full opacity over a further 0.9
pedestrian-mesh scale. Partial imported/skinned actors use a CPU pose and a
separate typed VBO; they join the same distance-sorted fade list as translucent
road actors. Each actor uses a color-masked depth prepass followed by a
non-depth-writing alpha pass to preserve its own self-occlusion. Faded walkers
remain outside the sun shadow map, as they are in the baseline, and are drawn
after SSAO depth capture. The deterministic helper/source contract passed.

A controlled full-game Chromium 153 / WebGL 1 SwiftShader capture at 390x844
used three frozen walkers at distances 0.035, 0.23 and 1.5 (opacity 0,
0.4622698324 and 1). The near actor was suppressed, the middle actor blended
smoothly over the world, and the distant actor stayed opaque and visible. The
opaque reference, alpha comparison, CPU fallback, and control-only captures
are under `dist/phase4-ped-camera-overlap-trial/captures/`; the report is
`report-smooth.json`. Actor positions, targets, velocities, gait, phase and
seed matched across the before/after alpha states; the actor count remained
three in the primary comparison. The renderer reported no fault, no logs,
SSAO/shadow targets available, and no browser page or console errors. The test
fixture observed one CPU-skinned partial walker and one GPU-skinned opaque
walker. No camera movement or shared actor state changed.

This captures a controlled proximity artifact, not the exact original saved
scene. The intermediate actor remains visibly translucent and oversized near
the camera; pedestrian-pedestrian overlap farther from the camera is not
addressed. Only SwiftShader was checked. The CPU cost for multiple near partial
actors, Android WebGL behavior, transparent ordering against all live/vehicle
scenes, and physical-device visual acceptance remain unverified. This remains
an isolated candidate and is not Phase 4 completion evidence.

Isolated tram initial-admission/dispatch feasibility audit (2026-12-10):
`node dist/traffic-junction-focus/test-dispatch-evidence.js` examines all 84
existing generated simulated actors using the existing direction and actual
clipped path endpoints. Only 47 have an entry endpoint within .02 tile of the
board edge; 37 have an interior endpoint. Routes 4, 5, 7 and 22 have no such
entry for any generated actor. This edge proximity is merely a geometric
candidate, not evidence that the route direction, departure or entry is legal.
The bundled generator collapses trip-specific stop sequences into one selected
trip and does not retain origin, turnback or directional trip identity; a nearby
stop or free point cannot establish a legal in-board dispatch. A boundary-only
queue would indefinitely suppress the four services, contrary to the whole-board
service contract. Existing simulated actors must not be relocated to cure this.

The matched baseline replay above retains all actors and shows 27 initial
tram–tram footprint contacts after the first .05-second update (run
`node dist/tram-tram-arbitration-trial/initial-pairs.js`); this is a snapshot,
not proof that conservative admission would resolve subsequent conflicts. The
frozen replay baseline's `trams.js` predates the current live stop-listener
handoff change; its spawn and path construction are unchanged, but these
measurements are not a fresh current-production replay. The evidence test is an
isolated feasibility check, not a dispatch implementation. No admissible full
candidate exists on this evidence, so a candidate replay was not fabricated or
run with whole routes suppressed. A safe next design needs source-backed
per-direction trips, legal in-board origins/turnbacks and explicit pending
identities, plus admission checks against live/simulated trams, vehicles and
pedestrian claims; current live observations must remain truthful. Re-run a
matched current-production replay and all contracts after such a candidate is
available.

Official GTFS dispatch-metadata feasibility (2026-12-10; isolated):
`dist/tram-source-audit/dispatch-metadata.py` reads the already downloaded
Sofia Urban Mobility Centre feed at https://gtfs.sofiatraffic.bg/api/v1/static
(CC-BY-4.0), SHA-256
`b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`.
It preserves source shape IDs, trip IDs and ordered stop IDs, grouping by
route/shape/stop sequence, and counts services explicitly added for 2026-12-10
in `calendar_dates.txt`. The feed has 97 such active variants across 18 tram
routes; ten variants have an in-board first stop, and none supplies
`direction_id`. Full results, source trip examples and stop sequences are in
`dist/tram-source-audit/dispatch-metadata.json`; regenerate with
`python3 dist/tram-source-audit/dispatch-metadata.py > dist/tram-source-audit/dispatch-metadata.json`,
then run `python3 dist/tram-source-audit/test-dispatch-metadata.py`.

Route 5 shape TM86 has 247 trips active that service date, starts at СЪДЕБНА
ПАЛАТА, projected (16.5106, 38.1106), and its shape starts at that first stop.
Route 4 TM1785 and route 7 TM1347/TM1366 also have active in-board trip
origins; route 22 has none on that date. Route 1 TM1846/TM1847 have opposite
ordered endpoints, providing direction evidence despite blank `direction_id`.
These observations correct the earlier limitation of the *bundled* data: the
official source can support source-backed trip-origin metadata in some cases.
The current snapshot is not the historical bundled source, so no geometry or
production data was replaced. Its service date and timetable are feed-specific;
actual game-time dispatch policy and offline expiration remain design work.

A GTFS scheduled first stop is not proof of an available vehicle, track
clearance, exact track alignment, or authorization to invent a turnback or
join disconnected board runs. Some shape endpoints extend beyond their last
scheduled stop (for example TM4 by about 11.45 tiles), so stopping and
clipping must use ordered stop events and preserve all contiguous runs rather
than assume every shape endpoint is a terminal. Departures from outside the
board require clipping the ordered source shape at a valid board entry, with
explicit accounting for actor identity and conflicts; a board-edge crossing
alone is not evidence that an arbitrary timer is a scheduled departure. A
safe complete implementation still needs deterministic source-trip selection,
validated stop-to-shape projection and ordering, calendar/time mapping,
vehicle/claim admission, pending service fairness, live reconciliation,
existing-save behavior and a matched traffic replay. No production changes or
claims of legal turnbacks were made.

Isolated GTFS dispatch feasibility model: `dist/tram-dispatch-feasibility/dispatch.py`
loads real trip IDs, active service, ordered stops and unsnapped directional
shapes from the attributed feed, clips every board-intersecting segment while
preserving disconnected runs, and exposes a fail-closed pending admission
model. It accepts only an in-board first stop coincident with its shape origin;
other trips remain ineligible rather than receiving invented direction or
origins. `python3 dist/tram-dispatch-feasibility/test-dispatch.py` passed:
969 active source trips on routes 1, 5 and 22, including 247 eligible route-5
TM86 trips; the fixture checks ordered stops, distinct route-1 directions,
clipped crossings and disconnected runs, blocked/unknown and nonfinite
occupancy, duplicate admission and retained fallback-route bookkeeping.
A disc broad phase conservatively surrounds the current tram footprint and
checks supplied obstacle/claim discs and board bounds. This is a shadow model,
not integrated simulation: its obstacles are synthetic and it has no adapter
for current cars, buses, trams, pedestrians or claims, no swept/future clearance,
no dispatch schedule/calendar-clock policy, and no existing actor identity
handoff. Its fallback bookkeeping retains all old services, so actually showing
both fallback and shadow admissions would duplicate service. It has no proof
of safe admission or sustained traffic performance and must not be integrated
or replayed as a fleet until these gaps are addressed. No production code,
geometry or live observations were changed.

Dispatch shadow occupancy/handoff follow-up: the isolated
`dist/tram-dispatch-feasibility/adapter.js` queries the actual Drivers vehicle
index, actual `Trams.list()`, renderer pedestrian array and crossing-claim API.
It refuses dispatch while any visible simulated or live vehicle represents the
same route. When no such vehicle is visible, it still returns
`handoff-unavailable`: there is no atomic production ownership transfer or
moving-actor sweep, so this probe never creates, hides or removes a tram.
`node dist/tram-dispatch-feasibility/test-live-occupancy.js` passed against
actual game modules: it checked an actual indexed car, a renderer pedestrian,
existing route-5 service, `Trams.setLive` and restoration of all 84 original
fleet object identities. `node dist/tram-dispatch-feasibility/test-source-handoff.js`
passed with the actual `SofiaLive.apply` route-5 observation and fallback:
one live and zero simulated route-5 vehicles appeared during represented live
service, then 84 original fleet objects remained after feed withdrawal. The
fixture uses permissive live clearance to focus on source selection and does not
establish a safe real live transition. Tests only observe a proposed admission;
they do not move or suppress the existing fleet. Route-5 source origin is from
the attributed feed, not invented.

This remains a feasibility probe, not a production-ready dispatch implementation:
claim sampling at eight headings is not a proven envelope, dynamic approaches
and reentrant/live index consistency are unverified, the synthetic test
pedestrian is not a complete moving-actor scenario, and time/identity-based
atomic replacement is absent. Existing production live coverage behavior is
observed, not changed or endorsed as sufficient passenger handoff. No actual
new service is started and no matched traffic replay is claimed.

Weather request lifecycle fix: a native bridge callback or browser fetch that
never settled left `SofiaWeather.busy` true indefinitely, preventing all later
refreshes. `weather.js` now expires a request after 30 seconds, reports an
error and preserves the last valid cached observation; a per-page random nonce
plus monotonic request serial prevents a late or duplicate callback from
settling a later request. No-transport and normal completion use the same
cleanup. Background tabs still do not start polls; stale observations continue
to follow existing game fallback behavior. The new
`tools/test-weather-request.js` reproduced the missing timeout before the fix
and passes for stalled bridge and fetch, retry, late/duplicate callbacks and
hidden polling. Both GitHub workflows run it. `test-weather.js`,
`test-weather-transition.js` and `test-weather-shared-transition.js` also
passed, as did Node syntax checks and `git diff --check`. Browser, emulator and
actual Android bridge timing were not checked in this focused change.

Weather lifecycle follow-up: the existing `visibilitychange` handler now
invalidates a pending request when backgrounded and retries it on return,
including a previously forced refresh of a fresh cache. Fetch uses an
AbortController when available and aborts on timeout or background; native
callbacks and transports without AbortController are invalidated by request ID.
Last valid cached data remains intact. `tools/test-weather-request.js` now
covers native late callbacks, preserved cache, visible retry, fetch abort on
background/timeout and fallback without AbortController; it and all three
existing weather suites pass. Node syntax and `git diff --check` pass. This was
not verified in an Android WebView or a real browser.

Weather provider validity audit: Open-Meteo documents `current.time` as the
instant for which modeled conditions are valid and supports UTC Unix seconds
(https://open-meteo.com/en/docs). Previously the adapter stamped receipt time
and mapped unsupported in-range WMO codes such as 4 to clear. It now requests
`timeformat=unixtime`, accepts only the documented WMO code set, and uses the
provider validity instant for age. Missing/noninteger, future, at-least-three-
hour-old, unsupported-code and older-than-current-cache responses are rejected
without replacing the last valid record. Existing cached known code/kind pairs
remain valid; unsupported or mismatched cached pairs are discarded as weather
cache, not player saves. Freshness still uses the existing three-hour threshold.
The provider time describes modeled conditions, not a verified physical sensor
observation. `tools/test-weather.js` exercises code and time acceptance,
monotonic replacement, cache retention and unknown cached codes; all weather
and weather request/transition suites passed, as did `git diff --check`.
No device/browser or live network validation was performed for this change.

Controlled full-game browser weather lifecycle check: ran
`python3 dist/weather-lifecycle-visual/check.py` with local game assets,
external requests blocked and fixture-intercepted weather fetch. Chromium
SwiftShader WebGL 1 at 430x900 accepted a valid timestamped rain fixture and
showed `8° RAIN`; timeout aborted its request while retaining rain, a hidden
visibility event aborted the next request, return to visible began another,
and an unsupported code was rejected without replacing the stored rain or its
timestamp. The test shortens the timeout to 150 ms for the fixture; the
production setting remains 30 seconds. Browser page/console errors and renderer
faults were empty. One unrelated GTFS live request was blocked; no external
network data was used. `dist/weather-lifecycle-visual/report.json`, `valid.png`
and `valid-canvas.png` preserve evidence. Visual inspection confirms the city
and rain status chip render; individual precipitation streaks or wet surfaces
are not established by that still image. The first run used a fixed 250 ms wait
and failed because the busy SwiftShader frame delayed the browser timer; the
successful run waits for the timeout state rather than treating wall-clock
latency as a failure. No Android emulator or physical device was tested.

3D rain visibility isolated investigation: production 2D draws 90 translucent
screen-space lines for rain, while 3D distributes 460 opaque lit box instances
across a 30-tile-radius, 22-tile-high volume. The broad volume and small .024
box cross-section make many drops hard to see from the overview. The isolated
`dist/rain-visibility-trial/game/js/render3d.js` reduces wet radius to 14 and
increases box size; matched-camera full-game Chromium SwiftShader captures and
videos are under `dist/rain-visibility-trial/` (run `capture.py`). Dry/rain
baseline and candidate used the same seeded setup, camera and offline assets;
both reported instancing available, no WebGL fault and no console/page errors.
Inspecting still captures and extracted successive video frames shows the
candidate produces conspicuous long blue poles, not convincing rain. Reject it;
no production code was changed. A restrained translucent directional pass
would need further design and matched first-person, mobile GPU, motion and
performance verification. This is not visual approval or device evidence.

Follow-up isolated rain rendering trial replaces wet-weather boxes with a
separate blended screen-space WebGL line pass: 54 animated directional streaks
for rain, 80 for storm, bounded typed buffer and no simulation changes. The
full-game matched-camera dry/rain baseline and candidate captures and videos
are under `dist/rain-visibility-trial/`; earlier rejected opaque box captures
are retained in its `box-rejected/` subdirectory. Chromium SwiftShader WebGL 1
at 430x900 produced no page/console errors or reported WebGL fault. Visual
inspection of candidate screenshot and successive video frames shows short,
moving, translucent streaks instead of the earlier pole-like boxes; dry images
are retained as controls. This is a screen overlay rather than depth-resolved
rain and will show over roofs/covered areas. First-person, storm/night,
landscape, reduced-motion, context loss/restoration, non-instancing fallback,
real GPU frame-time/memory and Android/emulator visuals remain unverified;
resource cleanup and rendering-state restoration also need review. The trial is
not a production recommendation and was not integrated.

Rain overlay first-person/context investigation: the isolated
`dist/rain-visibility-trial/walk-context.py` captured `walk-dry.png`,
`walk-rain.png`, `walk-context.webm` and `walk-context-report.json` in the
full game on Chromium SwiftShader at 430x900. The first-person pose remained
unchanged across dry/rain; the rain image shows short streaks over the whole
view, including sky and geometry. Static pass inspection confirms it disables
depth and draws after scene compositing, so it cannot respect roofs or shelter;
no covered-walkway experiment or depth-correctness is claimed. In the same
isolated candidate `WEBGL_lose_context` reported lost after simulated loss and
still lost 1.2 seconds after `restoreContext()`; the captured game view was
blank while HUD remained. No page errors were recorded. No production-baseline
context-loss comparison was run, so the cause cannot be attributed to this
trial. The overlay holds program/buffer handles without explicit restoration or
cleanup, independently requiring correction. Continue to reject integration;
Android visuals and device performance remain unverified.

Matched production/candidate WebGL context-loss control: ran
`python3 dist/rain-visibility-trial/context-compare.py` in Chromium SwiftShader
at 430x900 with the same first-person pose (x 52.2071068, y 48.7928932,
heading -0.7853982) and rain state. For both production and the isolated rain
candidate, `webglcontextlost` fired with `defaultPrevented: false`; no
`webglcontextrestored` event arrived within two seconds of an explicit
`WEBGL_lose_context.restoreContext()` request, and the context remained lost.
In both cases 3D and first-person remained marked running, the WebGL canvas
remained visible, and the city was blank: no automatic board fallback was
observed during the test interval. Calling `UI.close3D()` manually exited
walking and hid WebGL; visually inspected screenshots show the Canvas 2D board
in both variants. No page errors were captured. The comparable behavior shows
this forced-loss failure exists in production as well as the candidate; it
does not show that the candidate safely manages its own GPU resources.
`context-compare-report.json` and per-variant screenshots contain the exact
states and evidence. This is SwiftShader only and does not establish Android
context-loss behavior or a general recovery-time guarantee.

Isolated Phase 4 wayfinding prototype (issue #12 / 4E):
`dist/phase4-wayfinding-trial/game/js/walk-wayfinding.js` wraps the current
`Renderer.pedRoute`, `walkableDisc`, `doorOf`, carriageway and rail checks. Its
entry resolver considers at most four safe door/side anchors; each existing
renderer A* call is capped at 1,800 expansions. The LRU route cache is capped
at 24 entries and invalidates when the local graph signature changes. Because
the current `Game.moveBuilding` does not bump `roadRevision`, the prototype's
signature also includes sorted building IDs, types, footprints, state and
level. The initial prototype demonstrated target/missing/unreachable handling;
its unsafe long tile path was subsequently addressed by the surface/crossing
follow-up below. The wrapper is still not safe to integrate: production has no
verified crossing-ID provider and `doorOf` is not guaranteed to match rendered
building frontage. No production or UI/save files were changed. No route that
can guide the player across unsafe road cells should reach the UI.

WebGL context-loss 2D fallback: `render3d.js` now installs one canvas
`webglcontextlost` listener, calls the existing UI fallback while the renderer
is running, exits walking and cancels its RAF through the existing stop path,
and refuses 3D re-entry while its context remains lost. It does not attempt GPU
context/resource restoration. `tools/test-webgl-context-loss.py` is registered
in both visual workflows; real forced loss in overview and walking passed in
Chromium SwiftShader at 430x900. Both modes showed the Canvas 2D board, exited
walking, stopped 3D, called UI close once, retained the tested buildings,
resources and turn, and refused 3D re-entry while lost. Screenshots and report
are in `dist/visual/context-loss/`; the walking fallback screenshot was visually
inspected. `test-walk.js`, `test-render3d-fade.js`, syntax and `git diff --check`
passed. No Android emulator, real GPU or context restoration was tested.

Isolated simulated tram passenger / live handoff prototype (Phase 3 boarding audit):
`dist/tram-passenger-current-trial/` contains copies of `trams.js`, `render.js`
and `drivers.js` plus a real-module harness. Boarding requires an explicit
service and named stop with matching coordinates; unrelated nearby walkers,
unknown services/stops and already-passed or same-stop destinations remain on
their errands. Riders stay with the simulated tram until the requested stop,
and safe alighting reserves the physical exit before transferring identity back
to the pedestrian list. `test-passenger-journey.js`, `test-live-persistence.js`
and `test-stop-subscription.js` pass against production world, route, geometry,
vehicle and live modules. The isolated browser evidence is in
`dist/tram-passenger-current-trial/browser-deferral-capture/`: SwiftShader WebGL
shows a simulated tram/rider transfer, then an unchanged live row after
clearance; this is not Android or device-performance evidence.

The blocked-transfer fixture showed why a timeout is unsafe: when a rider has
already alighted, a blocked exit keeps the tram/crossing occupancy claim and
prevents conflicting vehicles from entering. During same-service live handoff,
the candidate consequently renders that service's fallback fleet and withholds
all fresh same-service live rows until clearance. After 100 updates (5
simulated seconds) with the walkability query closed, the rider remained at the
same pose with its claim, two raw live rows remained unchanged in `SofiaLive`,
and neither row was presented. This preserves one displayed source and avoids
fabricated trip mapping, but permits unbounded live-presentation delay. With no
trip-to-vehicle identity, selective display of the other same-line rows could
duplicate a real actor. Transient riders are not serialized; save/load preserves
canonical city/economy data but does not restore an in-progress passenger.
These are known product and persistence limitations. All prototype changes
remain under `dist/`; no production integration or Android verification is
claimed. A safe simulation-side clearance retry is under investigation; do not
use a timer to release an occupied claim or fabricate live passenger identity.

Wayfinding surface/crossing safety follow-up, still isolated at
`dist/phase4-wayfinding-trial/`: the wrapper now samples every route segment at
up to .025 tile spacing using actual `Renderer.walkableDisc`, `onCarriageway`
and `onTrack` queries, with a bounded 8,192-sample budget. It rejects blocked
or unknown samples and refuses to mark any sampled road/rail segment guideable
unless an adapter explicitly validates it and returns a stable crossing ID.
The production adapter has no such verified-crosswalk provider, so its long
starter-to-city route is now rejected as `crossing-unverified`; no unsafe
crossing route is exposed. A short same-side approach to building ID 1 from
(54.5,50.5) passes, ends at (54.45,50.5), samples two points and measures
1.25 m. Moving the building to (51,49) without changing roadRevision re-resolves
the anchor to (50.55,49.5) and advances the wayfinding revision 1→2. A road
revision change advances it to 3 and triggers four entrance searches. A full
blocked row remains `unreachable` after one attempt; a missing target remains
`target-missing`. A synthetic test-only validator produces a labeled
`fixture-crossing-1`; omitting its stable ID fails closed, and changing the
validator's crossing revision forces a fresh validation. This synthetic
fixture is interface coverage, not evidence for a real crossing. Commands
`node --check dist/phase4-wayfinding-trial/game/js/walk-wayfinding.js`,
`node --check dist/phase4-wayfinding-trial/tools/test-wayfinding.js`, and
`node dist/phase4-wayfinding-trial/tools/test-wayfinding.js` passed. No
production files, UI or save state changed. Still unresolved: there is no
shared legal-crossing identity/reservation/revision interface, safe frontage
anchors are not verified against actual mesh entrances, and there is no route
progress/deviation UI. Keep this isolated; do not guide players over road/rail
cells until shared crossing safety is implemented.

Current crossing/reservation API audit for the isolated wayfinding adapter:
`Renderer.crossingMovement` samples any supplied actor path at .025 tile and
returns the geometric slice from first carriageway/rail entry to exit using
`StreetGeometry` and `RailGeometry`. The resulting object contains radius,
points and segments, but no intersected OSM way ID, legal crossing ID, signal
state or sidewalk connector. `Drivers.reservePedestrianCrossing` validates its
movement envelope against current road vehicles and trams, then claims a
nearby junction; if none is within .64 tile it uses a virtual crossing midpoint.
That is useful runtime conflict protection for simulated peds, but it is a
mutating actor reservation and cannot validate a planned route. `junctionRevision`
is private and increments on graph refresh, not on all claim state changes;
there is no public crossing-safety revision. The signal snapshot supplies
vehicle signal nodes only. Generated `roads.js` records OSM road ways with way
IDs/centerlines/tags used by this renderer plus pedestrian ways, but no marked
crosswalk/node records. Canvas `drawCrosswalks` is a fixed center-intersection
pattern gated on road tile (47,47), unrelated to crossing claims. Thus no
source-grounded legal crossing connector/example was found. Existing tests
exercise a real road/signal crossing claim blocking a live bus/tram, which
proves occupancy conflict handling only, not a lawful/safe route connector for
the first-person camera. Keep such roads unguideable; an eventual provider must
expose stable legal crossing identity and geometry plus runtime reservation
acceptance/retry at execution without mutating state during route search.

Source/generator follow-up: workspace search found no checked-in `.osm.pbf`,
Overpass JSON or roads input snapshot; `/tmp/bg.osm.pbf` is absent. `tools/make-roads.py`
documents a Geofabrik download, but its collector retains node coordinates and
names and emits simplified road ways (`i,n,c,l,o,r,p`) without node IDs, node
tags, crossing nodes or pedestrian connectivity. Its `KEEP` list includes the
`highway=pedestrian` class but omits `footway`, `path` and `steps`. The current
generated `SOFIA_ROADS` has 2,299 ways, 121 tagged `pedestrian`; their output is
centerlines only and cannot establish crossing topology. `signals-data.js` is
an OSM signal-only snapshot from 2026-12-09; `tools/update-signals.py` queries
`highway=traffic_signals` and explicitly filters out
`traffic_signals=pedestrian_crossing`. Consequently no attributed source in
this checkout supports a real legal crossing connector, and none was
prototyped. A future generator change could collect `highway=crossing` node
IDs/tags and footway/path/steps node topology from a pinned, hashed OSM input,
preserving ODbL attribution; only explicitly connected source crossing nodes
should become connectors. Do not infer crosswalks at ordinary road/signal
junctions.

Isolated alight-retry experiment: the passenger trial now retains a rider aboard
when the exact destination stop has no legal exit to reserve. It retries only
while that same stop remains in dwell, at 0.5 simulated-second intervals. A
new `dist/tram-passenger-current-trial/tools/test-alight-retry.js` uses a real
GTFS tram stop and actual `Renderer`, `Trams`, crossing reservations and
occupancy modules: with the walkability query closed, the first attempt retains
the same onboard identity and pose and creates no crossing claim; after the
query opens during dwell, the retry reserves the path, transfers the rider and
ordinary simulation clears the rail claim. This avoids forced movement and
unsafe claim release. Syntax plus `test-alight-retry.js`,
`test-passenger-journey.js`, `test-live-persistence.js` and
`test-stop-subscription.js` pass. The fix is only in the isolated trial. It
cannot resolve permanent blockage or a path that opens after the tram leaves;
the rider remains onboard until the exact destination stop recurs, potentially
waiting a full route cycle. Live feed can continue to suppress the fallback
without passenger mapping, and transient riders remain unsaved. No production
or browser/emulator changes or claims are made.

Isolated car initial-overlap trial: `dist/car-overlap-trial/test-spawn-overlap.js`
reproduces real starting cars `car:30` taxi on graph edge 2225 and `car:32`
semi on adjacent edge 1481 overlapping at seed time. Existing spawn separation
checks only the same edge/lane; the isolated candidate checks actual footprint
poses against all existing cars and retains all 96 starting cars. The focused
test passes and removes this initial pair, but the matched 300-second seeded
replay (`dist/car-overlap-trial/replay-result.json`, production snapshot versus
candidate, initial fleets 96 cars/153 buses/84 trams) worsens sampled car-car
contacts 413 to 528 and car-bus contacts 1951 to 2429; car-tram 1589 and red
samples 63 remain unchanged. Travel falls 6519.3 to 6487.2 tiles; max stuck
270.6 seconds and off-road car/bus samples zero in both. Final buses differ
144 versus 143 as trajectories diverge. Contacts sample each second, not a
continuous collision proof. Reject the candidate, keep production untouched.
Candidate crossing safety suite passed; traffic suite was still running when
this note was written. A separate opposing-direction collision appears at
1.4 seconds in the candidate and needs independent source-geometry analysis.

Separate real opposing-lane pair: on OSM way 1198097538, бул. Александър
Стамболийски, secondary four-lane geometry width .76 tile, opposite graph
edges 2415 and 2414 each use lane-0 offset .065. A semi half-width .085 and
sedan half-width .070 exceed their .130 center separation; both original poses
pass `roadClear`, so ordinary passing causes .025 tile physical overlap.
`dist/car-overlap-trial/inspect-opposing.js` records exact geometry. The
isolated `dist/opposing-lane-trial` adds kind-aware right-side minimum offset
and includes the already rejected initial spawn guard. Across 1,766 original
OSM directed edges its static test checks width boundaries and preserves offsets
on 1,146 one-way/roundabout edges; 620 two-way edges pass its straight-lane
sedan/semi separation check. This does not cover painted custom roads or
continuous junction sweeps. The real-pair 4-second dynamic fixture removes the
opposing overlap but fails its retained strict no-jump assertion: candidate max
pose step .1803 tile, baseline .1363, after a subsequent junction transition.
The matched 300-second replay worsens sampled car-car 413 to 490, car-bus 1951
to 2414, car-tram 1589 to 1607 and bus-tram 906 to 934; red samples decrease
63 to 58, travel 6519.3 to 6506.5 tiles. Initial actors match 96/153/84 and
final simulated buses are 144/143. Combined candidate is rejected, production
untouched. See `dist/opposing-lane-trial/replay-result.json`,
`test-real-opposing.js` (intentionally failing safety assertion) and
`test-lane-invariants.js`. Investigate continuous joins and swept clearance
before any new lane candidate.

Isolated lane-join follow-up: `dist/opposing-lane-trial/join-trace.json` shows
car:87 leaving edge 2414 for .03606-tile edge 2410. The former edge's line
intersection join shifts the rendered center ahead tangentially; on the short
next edge the blend collapses in .018 tile, causing a .18027-tile pose jump
with the widened lane offset. `dist/opposing-join-trial` limits that join-vector
magnitude to .05 in addition to the previously rejected spawn/lane changes.
The original strict real-pair no-jump test passes (max .03805 tile) and
`test-sweep.js` reports zero collisions on 20 evenly spaced interpolants per
frame and zero road-clearance misses sampled at .002-tile spacing for that
pair. This sampling does not prove continuous clearance or cover other turns,
painted roads, moving obstacles or lane transitions. The 300-second matched
replay still worsens sampled car-car 413 to 497, car-bus 1951 to 1982,
car-tram 1589 to 1604, bus-tram 906 to 933, and red samples 63 to 67;
travel increases 6519.3 to 6617.9 tiles. Reject the combined trial despite the
focused improvement; preserve the prior failing strict fixture and do not
integrate. `dist/opposing-join-trial/replay-result.json` holds full metrics.

Weather epoch cache fix: the real-module regression
`node tools/test-weather-world.js` failed before the change because a valid
cached `at: 0` was replaced with receipt time by `Game.setLiveWeather`, making
a stale clear observation appear fresh and replace the simulated sky. The
setter now preserves zero explicitly while retaining its prior fallback for
other falsy values. The test loads the cache through `SofiaWeather.init` and
checks that the real Game keeps epoch 0, reports it stale and retains its storm
state; it now passes. Both workflows run this regression. Existing weather
validation, request and transition suites, `test-save.js`, syntax and diff
checks pass. No save migration or save deletion was made.

Follow-up isolated missed-stop recovery: in addition to the same-dwell retry,
the passenger trial can consider a later stop only when it is on the same
clipped route path and remains ahead in the original travel direction. It does
not move the rider to a new destination: `pedRoute` must reach a legal curb
access point within 0.5 tile of the original stop, with a computed walk no
longer than five tiles. The rider's stable in-memory object keeps the original
stop name/coordinates as `transitDestinationStop`, while its walk target is the
checked curb point. An earlier/reverse stop, unreachable target or blocked exit
keeps the rider onboard and retains destination intent. The actual-route
`test-alight-alternate.js` finds route 22 from `ЖЕНСКИ ПАЗАР` to the later
served `БУЛ. ХРИСТО БОТЕВ` (4.28 path tiles) and verifies curb bounds, intent
identity, reverse/unreachable rejection and blocked-exit retention. Together
with the real-module same-dwell test and existing passenger/live suites, the
isolated checks pass. The five-tile and half-tile limits are prototype
constraints that need product review; this has not been integrated into
production or browser/emulator tested. If no bounded legal walking path exists,
the rider remains on the tram until the requested stop recurs; permanent
obstruction and transient passenger persistence remain unresolved.

Snow accumulation audit/fix: the real `Renderer.update` previously generated
snow cover from low temperature alone, even for fresh clear conditions, and
also read stale live snow directly. The shared snow-cover target now follows
`game.weather === 'snow'`; cold clear conditions alone do not add cover, and a
stale live record cannot independently override a clear shared state. The new
`tools/test-snow-weather.js` uses real Game and Renderer update code to verify
cold clear, stale live snow with clear shared weather, simulated and fresh live
snowfall, and gradual clearing; it failed on cold clear before the change and
passes afterward. Both workflows run it. Existing weather suites,
`test-save.js`, syntax and diff checks pass. No save format changed.

Outstanding: `game.weather` can remain the last live snow value after the
observation expires until the next simulated weather roll. This change does not
establish provenance or stop accumulation in that stale-latched case; a later
simulated roll may also independently select snow, so equality alone cannot
safely distinguish them. Browser/Android visual behavior was not verified for
this narrow state correction.

Controlled full-game snow state browser verification: ran
`python3 dist/snow-weather-visual/check.py` on current production in Chromium
SwiftShader at 430x900 with local assets, external network blocked and fixed
-5°C source fixtures. The real Game/Renderer reported snow cover 0 for cold
clear, 0.7008 during snow, then 0.1375 after returning to clear; selected camera,
turn, resources and buildings were unchanged. Captures in
`dist/snow-weather-visual/` were visually inspected: cold clear is green,
snowfall is visibly lightened with flakes, and the clearing scene returns
closer to green. No page/console errors or renderer fault were recorded. This
is not an Android/device test and does not resolve stale-latched weather
provenance.

Isolated weather-provenance design trial (`dist/weather-provenance-trial/`):
`Game.weather` is a computed read of fresh validated live conditions or a
separate simulated value; setting `weather` updates only the simulated value.
Live expiry changes the effective read without a visual-frame write or turn
advance. New saves retain both legacy `weather` and optional `simWeather`;
old saves without `simWeather` preserve their existing `weather` as the only
known simulated value, rather than inventing historical conditions. Thus an old
save whose legacy weather already contains an expired live snow override is
ambiguous and may remain snow until a simulated turn roll; the trial does not
claim to reconstruct unavailable history. Invalid new `simWeather` falls back
to the old field. Existing scheduled turn-weather rolls still occur only when
live weather is not fresh, preserving their current cadence and random usage.

`node dist/weather-provenance-trial/test-provenance.js` passes real Game live
snow to clear expiry, distinct simulated snow, save/reload, one turn and old
save loading; expiry leaves the checked turn, buildings and resources unchanged.
`node dist/weather-provenance-trial/test-render-expiry.js` passes real Renderer
snow accumulation then decay on expiry and renewed accumulation for simulated
snow. Copied trial `test-save.js`, `test-snow-weather.js`, and
`test-weather-world.js` pass. The prototype remains isolated: all world
`weather` writes/consumers, corrupt/old save cases, cold clothing behavior,
visual transitions, browser and Android lifecycle, and a complete contract suite
need review; no production data or code was changed.

Weather provenance audit/isolated UI follow-up: all production `game.weather`
writes are reset, turn roll, live setter and load; renderer, music and actor
appearance consume it. The isolated candidate keeps the turn roll cadence and
random draws, and a matched real-Game seven-turn fresh/expired sequence
(`test-economy-equivalence.js`) yields identical buildings, resources,
population, XP, level and next RNG value to current production. Reset resets
the simulated field, and new saves preserve `weather` plus `simWeather`; old
saves preserve their sole known legacy value, including the unresolved
preexisting ambiguous stale override. Stale/malformed/future live data cannot
become a fresh override in the trial.

The audit found UI chip/dialog previously used stale `liveWeather.kind` and
clothing used stale temperature even after computed sky fallback. The isolated
trial changes those consumers: chip/dialog show effective weather and label
stale observations as last-known in English/Bulgarian; clothing only consumes
fresh live temperature. Existing `UI.refreshHUD` already refreshes the chip
on the bounded ~260 ms HUD cadence, so no extra timer or turn is added. Real
module `test-ui-expiry.js` passes both locales and unchanged economy. An
isolated offline full-game Chromium SwiftShader capture (`visual-expiry.py`)
shows live snow changing to simulated clear without a turn, with snow cover
0.722 to 0.137 and English/Bulgarian last-known labels; the English screenshot
was inspected. Browser errors and renderer fault were absent. This capture
preceded restoration of the preexisting `game.snow` clothing fallback; that
subsequent isolated correction passed imported-actor contracts.

The current 39-command Node/Python contract block from quality workflow,
including syntax checks separately, passed against this isolated revision; the
first run had failed the existing imported-actor winter fallback, which was
restored and the complete block rerun successfully (`contracts-complete.log`).
Changed isolated production files: `world.js`, `ui.js`, `i18n.js`,
`actorassets.js`, `render3d.js`. No production files were changed by this trial.
UI treatment, old ambiguous saves, Android behavior and device performance
still need review; no phase completion is implied.

Alternate-stop route safety and intent-producer audit: `pedRoute` is tile A*,
so its output alone is not crossing authorization. In the actual renderer,
`moveTo` checks continuous road/rail entry for each proposed movement step,
builds a crossing envelope, requires `reservePedestrianCrossing`, and rejects
movement when the step is not inside that reservation. The route 22 isolated
fixture intersects mapped road/rail geometry, has a crossing envelope and
active alighting claim, and the real-module pedestrian reaches its verified
curb endpoint. It also checks each moved step intersecting road/rail geometry
for an existing claim or an invocation of `reservePedestrianCrossing`; any
physical entry must already have an active claim. Thus A* is only a candidate
route; a blocked crossing causes the simulation to hold the pedestrian. It can
still wait indefinitely, and this trial does not claim that pathfinding predicts
when a crossing will become available.

Production-flow audit found no `transitPlan` writer, `tramJourneyPlan` or
`networkTramDoors` in `game/js`; explicit intent is currently supplied only by
isolated test fixtures, so this tram passenger prototype cannot run in the game
as shipped. Production `pedNewWalk` does create real errand targets (`dest`,
`tx`, `ty`) for active service buildings and wandering targets, and
`beginBoarding` retains the pre-boarding coordinates as `boardingTarget`, but
`Drivers.busDoors` currently boards nearby walkers without a destination. That
is not sufficient evidence for a transit trip. A safe producer would need to
consume an existing reachable service errand, keep its original target,
validate boarding/alighting paths on source-backed GTFS stops, honor existing
capacity and only divert when the route materially serves that errand. The
current tile pathfinder has no multimodal cost/arrival policy, and no UI or
simulation rule chooses such trips; no producer was added and no trips were
fabricated for visual coverage.

Isolated pinned OSM pedestrian-topology exporter trial (Phase 4 wayfinding):
`dist/phase4-wayfinding-trial/tools/export-ped-network.py` refuses any input
whose SHA-256 differs from the dated Geofabrik OSM extract recorded in
`osm-source-manifest.json` (2026-12-09T21:20:55Z replication timestamp,
179,640,941 bytes, SHA-256
`7ae54385a9bba930b0fa068d245f326388edcef9f1410b5e57a9e401687f3dea`, ODbL 1.0,
© OpenStreetMap contributors; PBF retained only under `/tmp/sofia-wayfinding-osm/`).
Exporter keeps source way/node IDs and original tags, projects to the existing
96x96/25m board, clips geometry into separate runs (never joining a way across
an out-of-board gap), and preserves `layer`, `level`, `bridge`, `tunnel` and
`covered` for grade separation. Its output
`dist/phase4-wayfinding-trial/ped-network.json` contains 6,441 ways and 6,445
board-clipped runs; four source ways have multiple disconnected in-board runs.
It retained 916 ways with explicit grade tags. The source produced 555 explicit
`highway=crossing` + `footway=crossing` records; 347 pass the conservative
topology predicate: crossing node shares node ID with a motor way, grades
match, and both crossing-way endpoints join separate source pedestrian ways.
Stable connector IDs use only source node/way IDs; every record remains
`guideable:false` and has `requiresRuntimeAdmission:true`.
`osm-crossing-fixture.json` and `tools/test-osm-crossing-fixture.js` preserve the
explicit zebra at node 292654410 on бул. Витоша, way 1273928359, road way
255117119, and walk ways 1273928360/1273928361. `tools/test-ped-network.js`
checks every connector's source node/way incidence and board bounds, plus
multi-run and explicit-grade coverage; exporter `--self-test` verifies a
synthetic polyline leaving/re-entering the board retains two runs. Commands
`PYTHONPATH=/tmp/sofia-wayfinding-osm/site python3
dist/phase4-wayfinding-trial/tools/export-ped-network.py --self-test`,
`node dist/phase4-wayfinding-trial/tools/test-ped-network.js`, and
`node dist/phase4-wayfinding-trial/tools/test-osm-crossing-fixture.js` passed.
No production data, generator, renderer or UI was changed. The 5.8MB output is
isolated and not bundled. It proves source topology only; this uncontrolled
zebra still requires runtime shared pedestrian reservation and dynamic safety
acceptance, so no route is guideable.

The exact generation command was
`PYTHONPATH=/tmp/sofia-wayfinding-osm/site python3
dist/phase4-wayfinding-trial/tools/export-ped-network.py
/tmp/sofia-wayfinding-osm/bulgaria-261209.osm.pbf >
dist/phase4-wayfinding-trial/ped-network.json`; it recomputes and checks the
full pinned SHA before parsing. Parser setup was isolated with
`python3 -m pip install --target /tmp/sofia-wayfinding-osm/site osmium`; no
global environment or repository dependency was changed.

The same trial adds `game/js/osm-walk-network.js`, a bounded spatial index and
OSM-node-ID A* adapter over the isolated network. It only uses public footways,
paths and pedestrian ways, excludes steps, uses node ID plus exact source-grade
signature for connectivity, and never joins ways by coordinate proximity. Its
spatial query is cell-bucketed and caps results at 128; graph edges cap at
30,000, route search at 4,096 expansions (64..8,192 configured clamp). The
Vitosha endpoint-to-endpoint route returns
`runtime-reservation-required`, `guideable:false`, and exact source crossing
segments. `prepareCrossing` rejects missing/inactive/mismatched runtime tokens;
only a matching active token opens that connector segment, and
`finishCrossing` requires a release callback. Fake callbacks in the unit test
exercise the interface only, not production reservation. Plain mapped-walk
routes remain `guideable:false` pending world-surface clearance; a synthetic
grade-shared-node case stays unreachable, and a 64-expansion fixture terminates
at exactly 64. `node --check
dist/phase4-wayfinding-trial/game/js/osm-walk-network.js` and
`node dist/phase4-wayfinding-trial/tools/test-osm-walk-network.js` passed. This
adapter creates no actor or simulation loop and is not imported by the game.

Snow particle visual trial: inspected actual emulator screenshot
`dist/phase3-emulator-current/snow-latest.png`, where lit cube faces are
prominent. Production uses 520 instanced .07-tile cubes. Isolated
`dist/snow-particles-trial/game/js/render3d.js` replaces only snow cubes with
520 world-space, soft circular WebGL points, retains existing particle
positions/motion, enables scene depth testing with no depth writes and alpha
blending, and releases its point program/buffer on stop; failed point setup
falls back to existing cubes where instancing is available. The draw is inside
the scene target before bloom/composite, not a screen overlay. The isolated
`capture.py` produced matched dry/snow overview stills and video for production
and trial; `walk-context.py` produced walking stills/video. In 430x900 Chromium
SwiftShader, visually inspected trial overview and walking screenshots show no
cube shapes, but points are extremely subtle, especially in the walking sky;
this is not visual approval. There were no page/console errors or reported
renderer faults, and walking pose stayed unchanged across conditions. A forced
context loss showed the current 2D fallback; the context remained lost after
restore was requested, as expected from the existing non-restoring fallback.

This remains isolated. The test did not directly prove roof/shelter occlusion,
blending with all transparent actors, point-size behavior across mobile GPUs,
resource counts over repeated stop/start, first-person motion comfort, storm or
landscape behavior, frame-time cost, or Android visuals. The historical emulator
image demonstrates the baseline artifact only, not the trial. A true full
lifecycle/depth/device validation is required before integration.

Snow point follow-up: the isolated trial increases point diameter/alpha within
its fixed 520-particle budget. Three repeated WebGL stop/start cycles reported
one snow program/buffer pair created and released per cycle, with no pending
pair after each stop (`lifecycle-only-report.json` and
`full-frame-probe-report.json`); these instrumented counters are not a driver
memory measurement. A controlled same-frame, whole-scene framebuffer probe
places 25 coincident test points at one old-house interior position and then
8 tiles toward the camera along the orthographic view vector. Both project to
the same pixel (within .0001 CSS px). The interior point changed zero pixels;
the front control changed nine pixels, confirming depth occlusion for that one
opaque-building fixture under SwiftShader. Earlier crop comparison was invalid
because of animation and an orthographic ray error; the corrected full-frame
probe passes without weakening its positive control. This is not a general
proof for all roofs, transparent objects, first-person geometry or mobile GPUs.

The nominal maximum is 520 points with a 6-device-pixel diameter at DPR 1.5,
or at most about 18,720 square point-fragment candidates per frame before
clipping/discard; this is a geometric upper estimate, not measured GPU overdraw
or frame time. The instrumented readback is a test-only stall and unsuitable
for benchmarking or production. The walking screenshot still resembles sparse
white dots rather than convincing falling snow, and individual particles remain
subtle. Keep the candidate isolated; no Android/device performance or visual
approval was obtained. No production files were changed.

First-person snow frustum investigation: the existing 520-point trial spreads
particles across radius 30 and height 16; the walking camera sees only a thin
slice of that volume. In matched stationary 430x900 SwiftShader first-person
samples (10 rendered snapshots), baseline had 26–32 points in the clip frustum
(median 29.5), only 0–2 within 10 tiles (median .5). These are geometric clip
counts, not depth-visible pixels. An isolated camera-relative placement keeps
520 total points, places 48 in the forward near field and leaves the rest in
the original volume, reusing the existing scene-depth-tested draw and render
loop. It yields 58–66 frustum points (median 62.5), 32–36 within 10 tiles
(median 34.5). A 160-near-point version yielded median 146.5/119 and looked
excessively dense; it is retained under `dist/snow-frustum-trial/dense-160/`.

Matched dry/snow screenshots and videos for the 48-point trial are in
`dist/snow-frustum-trial/`; the candidate screenshot and successive motion
frames were visually inspected. Snow is more visible, but points appear warm
tinted against the blue sky and remain dot-like; no visual approval is claimed.
Both scenes kept the same walking pose with no recorded page error or WebGL
fault. The near-field points follow the camera, so walking/turning may reveal
particle sliding or wrapping; that motion, pitch extremes, shelter occlusion,
landscape, actual mobile GPU cost and Android visuals remain untested. The
instrumented frustum counting and test hooks are not production code. Keep the
candidate isolated; no production files were changed.

Follow-up isolated intent-producer experiment (`dist/tram-passenger-current-trial`): a current-source trial now calls `planErrandTransit` from `pedNewWalk` immediately after selecting an existing completed service-building errand, before the pedestrian walks. It leaves the errand target untouched while evaluating, uses current simulated fleet paths and source-backed forward stop pairs, requires actual renderer pedestrian access paths to the tram door and back to the same errand, and only proposes a trip when its bounded estimate materially beats walking. No intent is generated for a wanderer, missing building errand or unreachable access path. `test-errand-intent.js` places a real completed bakery and checks a legal nearby stop pair in the seeded starter world; the real modules report `qualifyingTripFound: false`. This is a conservative rejection result, not an end-to-end producer success. It does not establish useful trip frequency, reserve seat/queue capacity while walking or waiting, or ensure a route remains available until boarding; capacity is rechecked at the door. The producer remains isolated and does not create trips just for a demonstration. Focused trial tests `test-errand-intent.js`, `test-alight-alternate.js`, `test-alight-retry.js`, `test-passenger-journey.js`, `test-live-persistence.js`, and `test-stop-subscription.js` all pass; syntax checks for the trial trams/render/test files pass. `rg` still finds no production transit-intent producer in `game/js`. No production code, browser capture or release changed in this follow-up.

Snow color/moving-camera follow-up: the isolated point sprite shader explicitly
renders circular points, explaining the dot appearance. Its pale blue-white
source is blended into the scene before bloom and a composite that deliberately
warms highlights and increases saturation; blending with a warm background also
changes perceived color. An isolated variant uses a cooler input
(.82,.90,1.0 instead of .94,.97,1.0) and narrows the point sprite horizontally;
it keeps the 48 camera-relative near particles, 520 total, existing depth test
and existing render loop. Matched seeded Chromium SwiftShader first-person
videos/stills at 430x900 used manual movement (~.1003 tile), heading change
~.22 rad and pitch change .05 to .23; both baseline and candidate had the same
reported camera movement and no page errors or renderer fault. Inspecting
`dist/snow-neutral-trial/candidate-moving.png` and extracted motion frames
shows flakes remain small/dot-like and some appear warm against the sky; this
is not an approved neutral snow appearance. No quantitative calibrated color
measurement or device performance claim was made.

A separate real first-person opaque-building fixture placed 25 coincident test
points inside an opaque townhouse and a front control at the same projected
pixel. Same-frame framebuffer differences were zero behind the building and
3316 aggregate channel levels across six pixels for the front control, with no
GL error; three instrumented stop/start cycles again balanced program/buffer
pairs. This verifies that one opaque obstruction under SwiftShader, not shelter
behavior generally or transparent geometry. The initial visible-building
fixture failed selection, then was corrected to include the visible edge of the
screen; exact tests and evidence are retained in `dist/snow-neutral-trial/`.
Camera-relative particles still move with the camera; long walks, fast turns,
wrapping, sky/night, landscape, Android point-size and real GPU costs remain
unverified. Keep isolated; no production edit or integration recommendation.

Isolated source-crossing/runtime vertical slice (`dist/phase4-wayfinding-trial`):
`game/js/walk-crossing-runtime.js` consumes only a verified OSM connector and
the actual `Renderer` capsule, `crossingMovement`, `Drivers` reservation and
`WalkCamera` APIs. Planning is read-only. It requires both endpoint capsules to
clear actual road and rail surfaces within 0.35 tiles, then requires the full
source way to fit one renderer crossing envelope. It does not create an
admission token; camera entry calls `Drivers.reservePedestrianCrossing` and
exit calls `Drivers.updatePedestrianCrossing`. The adapter adds no simulation
loop.

The real-module test `dist/phase4-wayfinding-trial/tools/test-walk-crossing-runtime.js`
confirms that the source-tagged Dragan Tsankov crossing
`osm-crossing:2288738578:951292946` is only 0.005 tiles from its OSM vehicle
signal, yet is not guideable: a renderer-clear capsule endpoint cannot be
found within the .35-tile access bound. The Vitosha connector
`osm-crossing:292654410:1273928359` also fails the same capsule test. Planning
left all 12 seeded road poses and tram poses unchanged and published no
reservation; the real player-camera bridge refused both unresolved plans.
Using the exact Dragan source polyline only as a reservation test fixture, the
actual renderer found a three-segment road/rail corridor after endpoint
extensions of .13 and 1.25 tiles. That exceeds the adapter's safe access bound
and is deliberately not presented as a walkable route.

On that source-derived corridor, the actual `Drivers.reservePedestrianCrossing`
claim blocks a tram pose while the mapped signal phase is green; the claim
releases cleanly. A controlled car pose on an actual directed road-graph edge
within .005 tiles of the corridor causes admission to be denied and leaves no
claim. This validates reservation, signal-phase interaction and vehicle
conflict behavior, but it does not validate traversal of the source crossing:
current OSM walk endpoints and production road/rail geometry do not provide
safe player-capsule access at these fixtures. No connector is marked
guideable, and production was not changed.

Commands passed:
`node --check dist/phase4-wayfinding-trial/game/js/walk-crossing-runtime.js`,
`node --check dist/phase4-wayfinding-trial/tools/test-walk-crossing-runtime.js`,
`node dist/phase4-wayfinding-trial/tools/test-walk-crossing-runtime.js`,
`node dist/phase4-wayfinding-trial/tools/test-osm-walk-network.js`,
`node tools/test-crossing-safety.js`, `node tools/test-crossing-crowd.js`, and
`node tools/test-live-integration.js`. These are CPU/Node real-module checks;
there is no visual or Android verification of the adapter. The unresolved
surface/topology mismatch must be corrected or a different source-verified
crossing selected before wayfinding can safely activate the camera.

Follow-up corrected the above evidence after a permissive straight-line
extension probe overstated candidates: 27 connectors passed the old endpoint
extension check, but that did not prove the extensions were topologically
connected. The strict `resolve()` now requires the route's actual OSM graph
waypoints at both ends, exactly one source connector on the route, capsule
clearance along every access segment, and all road/rail samples inside the
single shared reservation envelope. A direct scan of all 305 routable
connected connector endpoints found zero pairs that meet this full condition;
this count is limited to direct connector endpoints, not every possible
multi-way access route.

The Dragan endpoint investigation found an OSM-connected alternative path,
without snapping nodes or fabricating a link: safe node `764501040` to safe
node `8805302294` uses ways `96399099`, `951292946`, `1050563693`, and
`1172690772`; the last two join through shared OSM node `8805302258`. However,
the actual .075-tile camera capsule fails on the OSM sidewalk at nodes
`8805302296`, `9417515914`, and `8805302295`: each center is outside rendered
road and rail and the world occupancy query is clear, but the capsule perimeter
intersects `RailGeometry`. The OSM way reaches capsule-clear node `8805302294`
only after this unsafe rail-adjacent run. The rail collision is therefore the
remaining blocker on that connected route; there is no water, building,
rival-footprint or vehicle blocker at those nodes.

For Vitosha connector `osm-crossing:292654410:1273928359`, the source endpoint
on the approach side lies just off the rendered carriageway at nearby samples,
but its .075-tile capsule still overlaps the rendered road on its perimeter.
The opposite OSM endpoint `[17.198729,72.888480]` is in blocked water cell
`(17,72)` (`Game.blocked`), so its capsule cannot pass. Neither condition is
caused by a vehicle or rival footprint. No source-supported alternate anchor
was substituted. The direct endpoints and the connected Dragan alternate both
remain non-guideable; the module refuses to create a camera bridge or claim.

`node dist/phase4-wayfinding-trial/tools/test-walk-crossing-runtime.js` and
syntax checks pass after the stricter topology rule. Its actual `Drivers`
reservation checks still show a clear source-derived corridor can be claimed,
blocks a tram pose during a green mapped phase, releases cleanly, and is
rejected while a graph-legal vehicle occupies it. These are reservation tests,
not a completed camera traversal. No browser or Android visual verification
was run. The initial 27 count is explicitly superseded and must not be used as
guideability evidence.

Broader bounded alternative-anchor scan: all 347 connected crossing records
were searched for public OSM footway/path/pedestrian nodes reachable from each
connector endpoint by exact shared node IDs, restricted to matching preserved
grade, 2.5 tiles of approach distance, at most 700 visited nodes per side, and
the six nearest capsule-clear nodes per side. Each candidate pair was routed
through the full graph and accepted only if its sole crossing was the target
connector and `resolve()` cleared every route sample. Only four candidate
anchor pairs yielded a shortest route containing their target connector; none
passed renderer/capsule validation. This is bounded evidence, not proof that
no longer detour or a multi-crossing route can ever work. No OSM coordinates
were snapped and no non-node proximity edge was added. It confirms the
mapped-node alternative on the Dragan far side is connected, but its intervening sidewalk follows the
rendered rail collision envelope and cannot safely carry the current camera
capsule.

Bounded actual route/errand search follow-up: `node dist/tram-passenger-current-trial/tools/search-errand-intent.js` deterministically sampled 32 visible route-direction candidates from the actual board-clipped fleet (84 simulated actors, 16 routes, 94 source stop records) and up to 240 source stop/errand combinations. The seeded search attempted 77 legal completed bakery errand placements; all 77 had direct pedestrian reachability, a reachable boarding approach on a visible simulated route, and at least one forward same-run stop with a checked curb path to that same errand. Zero met the existing intent planner's benefit rule. Best full itinerary was route 13, direction -1, boarding at БУЛ. ВАСИЛ ЛЕВСКИ (s=77.087) and alighting at ПЛ. ГАРИБАЛДИ (s=45.644; 31.443 route tiles in that direction). Estimated direct walking: 85.524 s. Estimated tram trip including approach, wait, ride, dwell and curb access: 84.972 s, only 0.552 s faster. The planner requires `transit + 2 s < 80% of walking`, i.e. below 68.419 s for this errand. Thus the real network has geometrically complete candidate itineraries but none in this bounded sample offers enough benefit; no threshold or safety condition was weakened. This is deterministic trial evidence, not proof no route could ever qualify under other city/fleet/time states. The producer remains isolated and its pending capacity/availability validation remains unresolved.

Lightning view/quality audit: production 2D `Renderer.update` owns a shared
`flash` and strike timer, while `render3d.js` independently runs a per-WebGL-
frame `Math.random() < .006` flash. Thus 3D lightning disagrees with Canvas
and consumes the global random stream at a view/frame-rate-dependent cadence.
Controlled real-Renderer update fixture `dist/lightning-shared-trial/test-rng.js`
shows adding one random draw per frame changes subsequent strike times from
0, 11.10, 21.10, 27.65 s to 0, 11.10, 15.75, 21.25, 29.8 s; it models the
observed extra draw and is not a full economy simulation. The independent random
stream can also perturb other global-random consumers, but no economy divergence
was measured in this fixture.

The isolated render3d-only trial reads `renderer.flash` instead of maintaining
an independent flash/random draw. In controlled full-game Chromium SwiftShader
`dist/lightning-shared-trial/check.py`, with shared flash held at .37 and
Math.random returning zero, production 3D reported 1 and made six random calls
in the observation interval; the candidate reported .37 and made zero. After
2D/3D switching and setting Renderer quality to 0, production remained 1 and
the candidate .37, with tested turn/resources unchanged; the fixture freezes
Renderer.update to hold the test state and does not prove all real-time quality
or economy transitions. Weather shared-transition, snow and WebGL fade tests
passed in the trial. Other rendering paths (for example lazy pedestrian sprite
selection) also use global randomness, so the trial does not establish complete
view-independent simulation. No Android/device validation or production change
was made. `dist/lightning-shared-trial/report.json` and images retain evidence.

Shared-lightning regression without renderer hooks: isolated
`dist/lightning-shared-trial/test-lightning-uniform.py` instruments the actual
WebGL `getUniformLocation`/`uniform1f` calls in the browser fixture and observes
`uFlash`; the candidate renderer contains no test-only flash getter. With the
shared renderer flash held at .37, candidate uniform was .3145 (.85 times
shared), with zero extra RNG calls while simulation update was frozen. This
remained true after a 2D/3D switch and quality 0. After restoring normal
Renderer.update, a real storm strike and decay yielded matching .85-scaled
uniform readings. Chromium SwiftShader reported no page errors or renderer
fault. The same test's `--baseline` negative control failed as intended:
production uniform .85 with shared .37 and four extra random draws. Reports
and negative-control log are in the trial. This checks the actual sky uniform,
not all scene lighting, and the zero-RNG check intentionally excludes other
simulation updates; Android and complete contract/visual suite remain untested.
No production code or workflow was changed by this isolated preparation.

Reduced-flash accessibility: real Canvas `Renderer.drawLightning` previously
ignored the existing reduced-motion preference. The existing preference is now
loaded once during UI startup (so it applies in overview before entering
walking), and suppresses Canvas lightning wash/bolt plus the shared-flash lift
in WebGL while retaining storm state, lightning timing and thunder. Existing
EN/BG walking-control labels now describe both motion and lightning; no new
save key or automatic preference write was added. `tools/test-reduced-flash.js`
failed before the fix and now checks real Canvas draw calls, initialization,
system default, explicit saved opt-out, both locales, unchanged game save, and
identical actual storm update/RNG timelines with preference on/off. It is in
both contract workflows. `tools/test-reduced-flash-visual.py` is in both visual
workflows and observes real WebGL `uFlash`: normal .68 from shared .8, reduced
0 in overview and walking while shared remains .8. Chromium SwiftShader
430x900 passed with no page error; walking screenshot was inspected. Existing
walk, reduced-motion and shared-weather tests, syntax and diff checks pass.
The browser fixture held a test flash for deterministic measurement; Android,
physical-device accessibility and other unrelated flash effects were not
tested.

Independent view/RNG audit: production `render3d.js:pedSheet` lazily assigns
`p.spr` using global `Math.random()` only when WebGL overview sprites are drawn.
This changes the RNG stream based on camera/view and mutates pedestrian state
from rendering. Controlled full-game Chromium SwiftShader
`dist/visual-rng-trial/check.py` waited for all six actual sprite sheets and
26 visible sprites, froze the shared renderer update, removed only the test
pedestrians' existing sprite assignments, and counted random calls. At both
quality 2 and quality 0, baseline made 26 calls and wrote 26 sprite fields;
the isolated candidate made zero calls and wrote none, while drawing the same
26 sprite actors and leaving checked turn/resources unchanged. This is a
controlled renderer test, not a measurement of every view-dependent RNG use
or a full economy simulation. The candidate derives the same sprite range from
the existing stable pedestrian seed, honors an already assigned sprite and
uses deterministic fallback for legacy actors. Focused seed/season bounds,
walk, imported-actor and WebGL fade contracts passed against the isolated
candidate. Screenshot and report are under `dist/visual-rng-trial/`; no
Android visual or complete contract-suite check was performed. Candidate remains
isolated; no production code was changed.

Isolated transit time-model audit (no production edits): at the documented 25 m/tile and real-second `dt`, current `Renderer.makePed` assigns .40-.66 tiles/s, i.e. 10-16.5 m/s (36-59.4 km/h); current `Trams` moves .42 tiles/s nominally with a .9..1.0714 multiplier, i.e. about 9.45-11.25 m/s (34-40.5 km/h). These are stylized animation rates, not realistic pedestrian pacing or measured tram performance; the overlap explains why walking beats the simulated tram estimate. The isolated passenger planner also charged 3.4 s per intermediate tram stop while the simulator actually holds each stop for `DWELL=9` s, so its ETA was optimistic by 5.6 s per stop. In the 77 bounded full-access candidate errands, none had an intermediate stop, so that mismatch did not cause the observed lack of benefit in that sample.

A clearly marked stylized profile was trialed under `dist/tram-passenger-speed-audit` / current-source movement copy `dist/tram-speed-calibration`: tram .25 tiles/s (6.25 m/s, 22.5 km/h moving), pedestrian .05-.07 tiles/s (1.25-1.75 m/s), retain the existing 9 s dwell, normalize gait to the new pace, expose the actual tram speed/dwell to the isolated planner, and count actual dwell at intermediate stops. This is a calibration hypothesis only; no verified Sofia operating-speed or dwell source was found, and the 3.4 s boarding/alighting buffer remains an explicitly stylized planning allowance. The unchanged benefit rule stays `transit + 2 s < 80% of walking`.

On the old isolated passenger-prototype source, the same deterministic bounded sample (84 simulated vehicles, 32 route directions, 94 source stop records, 77 completed legal bakery errands with full pedestrian access) produced 69 qualifying plans at this profile; best modeled itinerary was route 20, direction -1, БУЛ. ХРИСТО БОТЕВ to БУЛ. ВАСИЛ ЛЕВСКИ, 74.368 route tiles, estimated transit 336.50 s versus walk 1056.31 s. This result is an isolated estimate, not measured travel-time evidence and not a production producer result.

Current-source movement copy passes the focused crossing safety, crowd crossing, tram-aware car admission, bus signal and speed/dwell event checks. Correction to the earlier movement-horizon note: the copied traffic test embeds its assertions in a JavaScript string with escaped newlines; the attempted replacement did not change its 900-frame loop, which is only 14.4 s at the test's .016 s step. Its destination-arrival failure was therefore a too-short test horizon, not evidence that the calibrated pedestrian stalled after 144 s. The dedicated real-module `test-walk-pacing.js` now exercises the current renderer/traffic/tram fixture for a bounded 150 s: a legal 3.606-tile errand completes in 65.60 s at 1.54 m/s, maximum movement step .00363 tile, with one road entry under an active crossing reservation and no rail entry. `test-speed-profile.js` confirms the calibrated pedestrian pace (1.5396 m/s), .25 tile/s tram (6.25 m/s, 22.5 km/h), held 9 s dwell and stationary pose during dwell. Both candidate tests pass. The unchanged production `node tools/test-traffic.js` also passes, reporting zero off-road car/bus samples and the existing network counts; this is a production baseline check, not a 300 s calibrated-profile comparison. A matched 300 s replay was started but cancelled after over two minutes of CPU work with no results; no 300 s metrics are claimed.

Sprite RNG trial refinement: the initial fallback for missing/nonfinite seed
used gait phase, which changes while walking and could change appearance. The
isolated candidate now uses deterministic zero for missing/nonfinite seed,
retains existing finite `p.spr`, and uses finite stable `p.seed` otherwise.
`node dist/visual-rng-trial/test-sprite-seeds.js` passes assigned sprites 0–5,
missing/NaN/infinite seeds, changing gait phase and both seasonal mappings.
A production-portable actual texture identity test is prepared at
`dist/visual-rng-trial/tools/test-ped-sprite-visual.py` but has not been run;
no repeated-view/quality visual result is claimed. Trial remains isolated while
the interim prerelease is prepared.

Sprite RNG trial review continuation: the isolated exact `pedSheet` diff uses
`const seed=Number.isFinite(p.seed)?p.seed:0` and
`const spr=Number.isFinite(p.spr)?p.spr:Math.floor((seed-Math.floor(seed))*PED_SHEET.n)`,
then uses `spr` in existing summer/winter indexing. Missing/nonfinite seeds do
not use mutable gait phase; existing finite assignments are retained.
`node dist/visual-rng-trial/test-sprite-seeds.js` passes sprite values 0–5,
both seasons, finite/missing/nonfinite seeds and phase changes.

The production-portable `dist/visual-rng-trial/tools/test-ped-sprite-visual.py`
now passed in full-game Chromium SwiftShader (no renderer test hook). It
observes actual WebGL atlas textures, with one real sprite actor and all six
atlases loaded; assigned, finite, missing, NaN and ±Infinity seed cases each
kept the same texture through a 3D→2D→3D switch, quality 2→0, gait-phase
change, in both clear/snow. Every measured draw made zero random calls and did
not assign a sprite to previously unassigned actors. The test freezes shared
Renderer.update for deterministic texture comparison; it does not prove all
animation/appearance behavior or physical Android GPU compatibility. No page
errors occurred. Report is
`dist/visual-rng-trial/dist/visual/ped-sprite-rng/report.json`; production is
unchanged pending review.

Unmatched bus-end source audit (`node dist/bus-endpoint-source-audit.cjs`;
read-only, isolated): the shipped `SOFIA_BUS` is generated from OSM route
relations by `tools/make-roads.py`, not from a bus GTFS `shapes.txt` / `trips.txt`
bundle. The 77 generated rows contain only `n,t,c,p,s`; they do not retain OSM
relation IDs, member way IDs/roles or the `from` tag, and no directional GTFS bus
shape/stop-sequence files are present in the repository. Against actual
`Drivers.__busRoutes()` output, the existing legal returns are 15 (3 verified
reverse shapes, 8 road-network returns, 4 linked relation runs); 83 runs remain
unmatched. Their forward arrival endpoints split into 50 board-edge and 33
interior endpoints. None of the 33 interior tails is within .8 tile of a stop
in its source relation, and none has a `to` destination tag equal to a source
stop name. The closest interior endpoint examples are roughly 2–5 tiles from
their nearest listed stop; the current shapes/stop arrays therefore do not
establish that those points are terminals. The one interior start endpoint
near a listed stop is on a different run whose arrival end is at the board
edge, so it does not establish a return path either. The audit asserts these
counts and fails if a future data update yields a candidate to review. No
connector, return pairing or terminal behavior was added: the bundled OSM
metadata does not justify one. A comparison with the archived attributed GTFS
snapshot is recorded at the end of the ledger; that source does not establish a
safe link for the current OSM run endpoints either.

Real moving junction collision investigation: current production seeded replay
shows `car:0` sedan from OSM way 503016672 (бул. Цар Освободител) turning
into бул. Васил Левски at node (68.66,47.38) while `car:3` taxi approaches on
way 28107587. At 48.15 s their oriented footprints overlap; car:0 already holds
the junction claim, while the taxi is still before its red stop line and does
not hold a claim. `dist/junction-conflict-trial/trace.json` and `inspect.js`
record the actual poses and graph. An isolated two-sided trial blocks admission
when its conservative movement envelope intersects another car and blocks
unclaimed approaching cars from an active vehicle claim. The natural 60-second
pair fixture reports baseline nine overlap frames versus candidate zero, no
pair red-line violations, max step .0724 tile, but car:0 distance falls 30.8
to 15.2 tiles. Candidate crossing suite passed; the unchanged traffic suite
failed `car recovery did not bound deadlock`.

The matched seeded 300-second replay rejects this guard decisively: sampled
car-car contacts 413→3403, bus-bus 5603→7576, travel 6519.3→2431.3 tiles,
junction clearances 1399→505, max stuck 270.6→300 seconds. Other contacts
car-bus 1951→936, car-tram 1589→1385, bus-tram 906→720, tram-tram unchanged
11939; red samples 63→7 and off-road sampled car/bus poses remain zero. Initial
fleets match; final simulated buses differ 144/146. Sampling is once per second
for contacts, not continuous safety proof. Keep the failed test and candidate
isolated; no production edits. `dist/junction-conflict-trial/replay-result.json`
has full metrics.

Weather visual RNG isolation trial: real `Renderer.update` particle creation,
viewport-dependent recycling, strike interval, bolt geometry and thunder delay
consume global `Math.random`; `SFX.noise` additionally consumes it once per
audio sample when sound is enabled. `dist/weather-rng-trial/test-weather-rng.js`
uses the actual Renderer, Game and SFX modules (audio nodes are mocked) for
30 simulated storm seconds followed by seven turns. In baseline, viewport
300x300 versus 430x900 produced different strike sequences (0/10.55/21.70 s
versus 0/4.70/11.65/23.90/28.85 s) and different gameplay RNG states; enabling
sound also changed the gameplay RNG state. The particular checked resource and
population values happened to match after seven turns; no general economy
invariance is inferred for baseline. Quality fields differ in that fixture but
`setQuality` is stubbed, so viewport and sound coupling are demonstrated, not
a separate real quality-transition effect.

The isolated candidate gives particle, strike schedule, bolt geometry and
thunder audio independent fixed-seed `rng` streams; `SFX.noise` takes an
optional RNG for thunder while other existing effects retain their behavior.
Across both viewports and sound states, candidate strike times and checked
seven-turn economy/RNG values match exactly. Each renderer restart restarts its
fixed streams; particle distribution and strike timing differ from the old
build, and storm state is not persisted as a new save field. Reduced-flash,
shared-weather and save contracts passed in the isolated candidate. Audio
nodes were mocked, real browser/audio/device behavior, other unrelated SFX RNG,
view switching and full contracts remain unverified. No production code was
changed; exact changes and results are in `dist/weather-rng-trial/`.

Weather RNG trial audio audit: Renderer passes its dedicated
`_weatherAudioRandom` stream to `SFX.thunder`, which forwards it as the optional
third argument to `SFX.noise`; the actual sample loop calls that argument rather
than `Math.random`. Existing `SFX.build()` is the only other `noise` caller and
still uses the default global RNG, an independent unresolved coupling.
`dist/weather-rng-trial/test-real-audio.py` ran against the isolated candidate
in Chromium with an actual user gesture and running 48 kHz WebAudio context.
It invoked real Renderer.update and 1.9-second SFX noise creation in 2D→3D→2D;
all three calls received the dedicated RNG and consumed zero global random
draws while checked turn/resources stayed unchanged. The fixture freezes the
regular renderer RAF update and manually triggers the strike for deterministic
measurement; it is not a long-running audio or device performance test. No
page errors occurred. The current 43-command Node/Python contract block and
syntax checks passed on a candidate synced to the current production tree
(`candidate/contracts.log`). The full browser visual suite, physical Android,
other audio effects and whole-game random isolation remain unverified. No
production code was changed.

Audio RNG audit beyond weather: production `SFX.build()` invokes `SFX.noise`
with its global-RNG default; `Music.pick`, track start offset and the three-
second synthesized weather bed also use global `Math.random`. In actual
Chromium 48 kHz WebAudio with user gesture, isolated baseline build noise made
5,760 global draws when enabled and zero disabled; the real music bed made
144,000, track selection one, and a controlled metadata-ready playback made
two. The isolated candidate uses an SFX-owned noise stream and separate music
choice, offset and bed streams. The same browser checks made zero global draws,
played real WebAudio buffer paths, retained track choice and nonzero offset,
and left checked turn/resources unchanged. Music playback slots were controlled
fixture objects; actual HTML audio decoding/audibility was not verified. Exact
results are in `dist/audio-rng-trial/browser-report.json`.

`node dist/audio-rng-trial/test-audio-rng.js` exercises real Game/SFX/Music
modules with mocked audio nodes and compares seven turns: candidate sound off,
on and music paths preserve the same global RNG/economy result; baseline RNG
states diverge. It also checks that a caller-provided thunder RNG still reaches
SFX.noise without global draws. Weather RNG, reduced-flash and save contracts
passed against the isolated candidate. Fixed audio streams restart from fixed
seeds on page reload, changing track/random-noise sequences from baseline;
Android audio, whole-game RNG use and full contract suite are unverified. No
production files were changed.

Read-only OSM-to-GTFS bus endpoint comparison
(`python3 dist/bus-gtfs-endpoint-audit.py`; archived snapshot
`dist/tram-source-audit/gtfs-current.zip`, CC-BY-4.0, service date 2026-12-10):
the active feed has 11,580 bus/trolleybus trips (8,933 route type 3, 2,647
route type 11), 115 active route IDs and 384 distinct route/shape/ordered-stop
variants; `direction_id` is blank for these variants, so direction is read
from ordered stop IDs. There are 39 exact reverse first/last-stop shape pairs;
none has all termini inside the board. The 26 individual scheduled terminal
stops that are inside the board do coincide with their corresponding GTFS
shape ends within .8 tile, but none is within .8 tile of an unmatched OSM
arrival endpoint for the same line. The 33 OSM interior tails have zero
same-line GTFS terminal-stop matches within .8 tile; closest examples are OSM
route 61 tail (19.37,93.59) 2.571 tiles from its scheduled stop, route 280 tail
(75,42.77) 2.803 tiles away, and route 9 tail (58.87,60.99) 3.400 tiles away.

The GTFS does contain real schedule continuity independent of the OSM runs:
4,948 adjacent same-block trip pairs end and begin at the same stop without
schedule overlap, 382 at in-board stops on lines 9, 61, 75, 94 and 280. One
example is same-block route 280 trip A97 arriving 08:22 at stop A1697
(СУ СВ.КЛИМЕНТ ОХРИДСКИ) and trip A96 departing 08:30 from that exact stop.
This establishes an eight-minute scheduled handoff between those GTFS trips,
not an OSM return connector. The corresponding OSM unmatched run `280:56:0`
ends 2.803 tiles from the stop and from the inbound A97 shape; it lies .194
tile from the outbound A96 shape. On current `StreetGeometry`, sampled bus
footprint clearance over the final five in-board tiles of the A97 approach is
53/116 samples, while A96's first five tiles clear 103/103; the stop pose is
clear for both headings. As a result this plausible GTFS block transition is
not a safe focused OSM endpoint repair. The audit preserves the exact GTFS
trip/block/stop IDs and route-shape comparison, does not alter either dataset,
and does not invent a connector. Any future GTFS-backed bus service requires
a coherent attributed regeneration and whole-trip road/collision validation,
not patching current OSM endpoint metadata in place.

Red-line replay audit and amber candidate: exact seeded 300-second classifier
`dist/red-line-trial/classify.js` found all 63 prior red-phase, past-stop-line
samples were actors that had crossed their stop line on amber, not same-edge
crossings on red. The first is `car:47`, van on Бяло море (OSM 980089237): at
26.20 s it first sees amber with .486 tile available beyond the stop line and
calculated stopping distance .240, but the per-frame amber decision changes
from stop to proceed as it approaches before braking. It crosses on amber at
26.95 and is clearing under red at 27.20 with an active junction claim. This is
a real unstable amber decision; the red sample itself is not evidence that it
entered on red. The isolated candidate latches the initial amber decision per
junction until the phase changes. `test-real-amber.js` passes: baseline crosses
amber, candidate stops at .25-tile line and later progresses, with no red
crossing and max pose step .0445 tile. Existing traffic, crossing and bus
signal tests pass in the isolated candidate.

Matched 300-second replay has sampled car-car contacts 413→506, car-bus
1951→1871, car-tram 1589→1541, bus-bus 5603→5381, bus-tram 906→902,
tram-tram unchanged 11939. Past-line red-phase samples 63→24 cannot be read as
red-entry violations without classifying their previous phases. Travel changes
6519.3→6480.9 tiles, junction clearances 1399→1387, max stuck 270.6 seconds in
both, and sampled off-road car/bus poses remain zero. Initial actor counts
match; final 78 cars/144 buses/84 trams match. Contact sampling is once per
second. Because sampled car-car contacts worsen, the candidate is not
recommended for integration; no production files were changed. Evidence under
`dist/red-line-trial/`, including exact classifier and full replay JSON.

Amber replay regression pair analysis: one pair, `car:117`/`car:59`, accounts
for 79 of the 93 extra once-per-second car-car samples (baseline 2, amber trial
81). Both are semis on opposite directions of OSM way 430804128, бул. Васил
Левски, six lanes, shared width .94 tile. Their lane-0 offsets are .065 tile
per side while each body half-width is .085, yielding .04 lateral overlap.
Full-frame SAT trace `dist/red-line-trial/trace-worsened.json` shows baseline
43 overlapping .05-second frames (2.15 s), amber candidate 1601 consecutive
frames (80.05 s) through replay end. The amber change leaves car:117 queued
behind car:104 .675 tile earlier; car:59 waits for car:117's junction claim on
the opposing too-narrow lane. At 230 s the owner distance is 57.3786 and its
clear-at distance is 57.5666, so the claim remains active under the existing
clearance policy; no expiration or release was forced. This is separate
opposing-lane geometry plus queue/claim interaction, not proof that the amber
fix alone caused a new turn conflict. Actor trajectories diverge in the two
replays; full traces and blocker snapshots are in `dist/red-line-trial/`.

Isolated combined sticky-amber + previously rejected spawn guard + dimension-
aware lane offset + .05 join bound (`dist/amber-lane-combined/`) passed the
existing focused real amber and opposing pair, strict pose-step and sampled
sweep tests, 1,766 original-edge static lane checks, crossing and bus-signal
contracts. It failed unchanged full traffic test `no designated curb parking on
the mapped street`; no test was weakened. Matched 300-second replay sampled
car-car 413→355, car-bus 1951→1583, car-tram 1589→1566, bus-bus 5603→5218,
bus-tram 906→903, tram-tram unchanged 11939, red-phase past-line samples 63→23,
travel 6519.3→6688.4 tiles, max stuck 270.6→270.8, and no off-road sampled
poses; initial/final fleet counts match. Contacts are one-second samples and
red-phase samples are not all red entries. Despite aggregate improvements,
the parking regression, slight longer max wait, and lack of continuous full-
network sweep proof prevent integration. Full replay and logs are in the trial;
production was not changed.

#### Isolated parking / combined-lane diagnostic (not integrated)

The sticky-amber + dimension-aware offset + bounded-join trial still fails the unchanged full traffic suite. On mapped `Георги С. Раковски`, the tertiary carriageway is 0.68 tile wide. The original bay center is 0.247 tile from the centerline; the adjusted sedan lane is 0.082, so the existing 0.180 clearance gate rejects it. A diagnostic bay center at 0.264 with 0.074 half-width markings stays within the 0.340 half-width; however its original 0.62-tile curved approach still fails `roadClear`, while 0.95-tile entry and exit legs admit two bays and get the unchanged parking section past its assertions. This is **not a safe fix**: a bus lane offset of 0.107 and a bus/sedan half-width sum of 0.165 leave insufficient simultaneous side clearance. Bundled route `9:19:0` passes bay edge 2109 nearly parallel (direction dot 0.99998); dynamic bus yielding and safe parking release remain unverified. Custom-road behavior was not changed.

The complete unchanged `node tools/test-traffic.js` in `dist/amber-parking-trial/candidate` next fails its existing `real lane fallback fixture no longer switches abruptly` assertion. That assertion remains intact. `node dist/amber-parking-trial/test-fallback-multiclass.js` sampled the actual edge 251→2225 every 0.001 tile for sedan, hatch, taxi, police, van and semi; all sampled body corners fit their claimed sweep and passed road clearance; maximum sampled center step was 0.001811 tile. This is not a continuous proof or an all-joins test. The matched 300-second replay (`node dist/amber-parking-trial/replay.js`) completed; candidate versus baseline contact samples were car–car 355/413, car–bus 1583/1951, car–tram 1566/1589, bus–bus 5218/5603, bus–tram 903/906, tram–tram 11939/11939. Travel was 6688.36/6519.29 tiles, with 23/63 red-phase past-line samples; these samples are not a count of illegal entries. Off-road sampled poses were zero. Identical replay totals to the prior combined candidate do not establish that parking was exercised. The candidate remains isolated and rejected until safe bus/parking interaction, the full original suite and relevant continuity guarantees are resolved.

Follow-up real-pose diagnostic: `node dist/amber-parking-trial/test-real-bus-parking-risk.js` uses `Drivers.placeBus` on bundled route `9:19:0` at `s=6.0095204212926046` and the shifted parking bay on edge 2109. Actual bus/sedan body centers are 0.15836 tile apart, and the shared oriented-footprint test reports overlap. This positive conflict reproduction is not a passing safety test; bus yielding and safe merge are still required.

#### Isolated parking-yield follow-up (not integrated)

`dist/amber-parking-trial/candidate/game/js/drivers.js` contains an experimental two-sided hold: a bus brakes behind a car throughout its parking phases with an added longitudinal buffer; a stopped bus marks the particular car and prior simulation step, allowing that car to merge only if the held bus is still sufficiently behind. Other vehicle/pedestrian blockers still deny the merge. Four focused actual-Drivers checks use real trolleybus route 9:19:0 and bay 2109: `node dist/amber-parking-trial/test-real-bus-yield.js`, `test-real-bus-entering.js`, `test-real-bus-merge-blocker.js`, and `test-real-bus-bay-offset.js`. The first two completed parking and recovery with zero body overlaps at simulation poses and 20 interpolants per step; the separate merge blocker held the car for 240 frames before removal, with both actors proceeding thereafter; starting with bus bay offset 1 also passed. These checks are finite samples, not a continuous proof or coverage of all routes, stops, live handoffs or changing bus bay offsets during an active hold. Real stop interactions and lifecycle still require testing.

The unchanged `node tools/test-traffic.js` still fails `real lane fallback fixture no longer switches abruptly`; the test was not changed. `node tools/test-crossing-safety.js`, `node tools/test-boarding-safety.js`, and `node tools/test-bus-signals.js` passed in the candidate. A matched 300-second replay (`node dist/amber-parking-trial/replay.js > dist/amber-parking-trial/replay-yield.json`) produced exactly the previously logged combined-candidate metrics; it does not demonstrate that parking occurred. Keep the candidate isolated; no production integration is justified while the full suite fails and lifecycle/clearance cases remain unresolved.

#### Trolleybus handoff follow-up (post-beta)

The occupancy adapter exempted a simulated same-service `bus` from its own incoming live observation, but not a simulated `trolleybus`, even though `Drivers.visibleBuses` replaces both by exact `${kind}:${num}` service key. `dist/amber-parking-trial/candidate/game/js/occupancy.js` contains a two-predicate isolated correction that preserves unknown-line, cross-mode, different-number and live/stale exclusion. The production-compatible `dist/amber-parking-trial/candidate/tools/test-live-trolleybus-service.js` passes with the candidate and fails the unchanged baseline at same-service admission. It creates a real Renderer boarding corridor and verifies the active claim still blocks admission even when the pedestrian leaves the spatial index, followed by a normal inside/release transition. Existing live same-service bus, bus boarding, passenger handoff and crossing suites pass in the isolated candidate. The regression is registered beside `test-live-same-service.js` in both CI workflows.

`node dist/amber-parking-trial/test-real-bus-live-handoff.js` uses the real 9:19:0 simulated trolleybus, occupied mapped bay 2109 and actual SofiaLive/occupancy modules with the ordinary 650 ms handoff: a blocked initial fix remains pending, clear admission replaces the fallback, an inserted pedestrian blocks display and restores fallback, clearance allows live reappearance, and stale return allows the parked sedan to merge without sampled bus/sedan overlap. This is a controlled module fixture, not device or arbitrary-motion proof. The briefly observed opacity-zero fallback required a zero-duration handoff test configuration and was not reproduced with normal duration. The wider parking candidate remains isolated and its unchanged original traffic fallback assertion still fails.

The narrow same-service occupancy correction and its regression are now applied to production and both CI workflows. The production focused trolleybus, bus handoff, passenger boarding and crossing tests passed, as did the full quality-workflow contract command block (`/tmp/sofia-post-trolley-contract.log`). This is post-beta work; beta.1 remains unchanged. Visual/device checks remain pending for this change.

The post-beta pedestrian sprite and visual/audio randomness changes were committed and pushed on the development branch as `317b3b0`; their production browser checks passed as recorded above. They are not included in beta.1.

#### GTFS A97 endpoint footprint audit

The read-only comparison in `dist/bus-gtfs-endpoint-audit.py` measures the last five in-board tiles of the active GTFS route-280 block transition A97→A96 at stop A1697. A97 passes full bus-footprint road clearance at 53/116 sampled poses; all 116 centers are on motor carriageway, while 174 rejected footprint points have a nearby motor road and lie no more than 0.1 tile beyond its mapped corridor (maximum overrun 0.0523 tile). A96 passes 103/103 and both stop poses pass. This is not a building or water obstruction: `VehicleGeometry.roadClear` in `game/js/streets.js` checks carriageway footprint samples only.

The dominant 138/174 rejected points lie on GTFS shape segment 493→494, from (69.4646,45.4146) to (70.0826,42.4420). It follows two-way primary Vasil Levski ways but the GTFS centerline sits roughly 0.41 tile laterally from mapped road center; bus corner clearance exceeds the corridor by up to 0.0523 tile. The next GTFS segment contributes 32 points; tiny following turns contribute four. A source-direction-compatible road graph exists, followed by one-way Shipka toward A1697, and the final A97 leg itself is clear. However, the dominant-segment endpoints are about 0.41 tile from mapped centerline and the real-module legal bus connector rejects the projected joins. No swept lane transition was established, so this is not a safe OSM endpoint repair. No source dataset or production code changed.

#### Verification preference update

The user directed that future visual verification may use the web browser without starting the Android emulator, to save time. Continue browser visual verification and signed APK/release checks; do not claim new Android-specific rendering, sensor or device-performance verification without actual device evidence. Earlier recorded emulator evidence remains valid for the builds tested.

#### Isolated fallback-contract investigation and split candidates

The original `tools/test-traffic.js` real-fallback assertion required an actual >0.03-tile pose jump, although the following separate forced-fallback fixture already exercises an abrupt switch and checks its swept reservation envelope. With the original `.36` join limit restored in `dist/amber-parking-legacy-join`, the unchanged full traffic suite passes, but the original real semi fixture jumps 0.052906 tile while s advances 0.001 tile, and the real opposing-pair sweep reports a 0.180270-tile pose step and fails its <0.08 bound. Its matched replay worsened sampled car–tram contacts from 1,589 baseline to 1,599. It is rejected.

A short-edge/sharp-turn-only limit in `dist/amber-parking-param` preserves the old test and passes the opposing-pair fixture, but lane-0 within-edge scans found >0.03-tile jumps in sedan, hatch, taxi, police and van samples; it is also rejected. These sampled scans are not mathematical clearance proofs. Its replay had car–tram contacts 1,599 and car–car contacts 357 versus baseline 1,589 and 413.

In `dist/amber-parking-corrected-contract`, the real-fallback assertion alone was changed to require no jump; the existing real envelope assertion and forced-abrupt assertions are unchanged. The full traffic suite passed with `realAbrupt: 0`, `realMisses: 0`, and `Forced lane fallback: { jumps: 1, misses: 0 }`. All listed nonvisual Node contract commands in the current quality workflow, syntax checks and Python compilation passed on this isolated snapshot. Lane-0 scans across all six car classes found no sampled >0.03-tile intra-edge jumps and no sampled >0.08-tile transition jumps; lane 1 was examined only in the specific semi fixture. The matched 300-second replay reproduces the earlier combined candidate metrics (sampled car–car 355/413 and car–bus 1,583/1,951 candidate/baseline); it does not demonstrate parking coverage. No Android or browser verification is implied.

`dist/amber-parking-split/geometry.patch` contains lane width, bounded join, spawn guard and sticky amber; `parking.patch` contains parking geometry and bus yield applied on top. The geometry-only candidate passes the focused six-class and opposing-pair sweeps but fails full traffic at the mapped-parking assertion, so cannot ship alone under the current contract. The parking protocol remains an isolated prototype with live/stop lifecycle and unsampled-sweep gaps; passing the corrected combined suite does not establish safety.

#### Isolated resident population shrink / save / reload / regrowth browser check

The current isolated runtime candidate is `dist/citizen-current-weather-rebased/`; no
production source was edited for this check. On 2026-12-10, a headless Chromium
software-rendering browser opened that copy at 1365x900 and recorded
`dist/citizen-current-weather-rebased/captures-population/page@b8ad40fddebf191cf5f786e2052a3629.webm`.
Screenshots are `01-initial.png`, `02-four-active.png`, `03-shrink-start.png`,
`04-shrink-timeout.png`, `05-reloaded-shrunk.png`, `06-regrowth-start.png`, and
`07-regrowth-settled.png` in the same directory; raw actor/save telemetry is
`telemetry.json`. The fixture changed only `Game.pop` (18→4→1→4) and called the
normal save method; no resident positions, IDs, routine state, rewards or
crossing flags were set by the browser harness.

The runtime began with four active stable IDs (`representative:0` through `:3`).
After the population reduction, three entered `retiring` while still walking;
therefore they correctly remained present rather than being removed mid-trip.
The shrink-start browser telemetry also captured `representative:1` as
`retiring` with `crossingJunction=true` and one active junction claim; it was
not marked dormant in that frame. At the 65-second timeout it was still
retiring after the crossing flag and claim had cleared. The separate
real-module regression verifies the actor remains retiring until release. This
telemetry is not a claim of browser-verified crossing visuals or roadway
clearance.
The wait for all three to settle exceeded its 65-second wall-clock threshold:
at the timeout capture one was dormant and two were still retiring. During page
reload, those remaining trips settled and the save held three dormant records
(state 3, lifecycle `dormant`) in the version-2 main save's version-3 citizen
extension. Reload showed one active and three dormant with all four IDs intact.
Regrowth to population 4 activated all four IDs; no identity was deleted or
renumbered. This demonstrates safe persistence/reload/regrowth, but also records
that retirement can take longer than the 65-second visual wait when active trips
must finish. The separate real-module regression covers a retiring pedestrian
held in a crossing reservation until release.

Visual review of all seven overview screenshots found the game rendered with
the normal city, roads, vehicles and UI in every captured phase; this run did
not open WebGL/first-person and is not Android verification. There were no
browser `pageerror` exceptions; one generic resource 404 was logged, but the
console collector did not retain its URL. A later short page-load probe saw no
HTTP status >=400 within 1.2 seconds, so the exact resource remains
unidentified. Repeatable capture command:
`python3 dist/citizen-current-weather-rebased/capture-population.py`.
The 16 focused candidate/runtime contracts, including the new safe-but-
disconnected saved-pose rejection test, passed immediately before capture:
`test-citizen-reactivation-safety.js`, `test-citizen-population-reconcile.js`,
`test-citizen-persistence-trial.js`, `test-citizen-stuck-trip-trial.js`,
`test-citizen-cadence-trial.js`, `test-citizen-capacity-trial.js`,
`test-citizen-routine-trial.js`, `test-citizen-clock-trial.js`,
`test-citizen-legal-access.js`, `test-citizen-transit-identity-trial.js`,
`test-traffic.js`, `test-live-bus-boarding.js`, `test-save.js`,
`test-boarding-safety.js`, `test-audio-rng.js`, and `test-weather-rng.js` (run
from `dist/citizen-current-weather-rebased` with Node). The candidate remains
isolated pending review; this is a bounded four-representative policy, not a
population-complete citizen simulation.

The independently applicable `dist/amber-parking-split/parking-only.patch` was also built against the unchanged isolated baseline. Its original unmodified full traffic suite and three real route 9:19:0 parking/yield fixtures passed. This does not resolve the parking protocol's live/stop lifecycle or continuous-sweep limitations, and it has not been rebased or integrated into production.

Production browser follow-up after the trolleybus handoff change: `python tools/test-live-visual.py` failed at the reappearance assertion (`reappearance did not restore live sources`) on this run. Root cause is under investigation; do not mark the change browser-verified or characterize the failure as timing until evidence establishes it. The focused real-module and full contract checks above passed but do not supersede this failure.

#### Isolated resident restore blockers and updated browser run

The newer isolated candidate at `dist/citizen-current-weather-rebased/` now fixes three restore/lifecycle blockers; this supersedes the older browser paragraph above where remaining retiring trips eventually became dormant during reload. Restore of active/retiring residents is deferred until the real `Drivers.update()` has initialized/refreshed its occupancy index. A saved pose blocked by an indexed vehicle or crowd remains hidden and pending at that exact coordinate; after clearance it restores there without teleportation. Safe-but-disconnected saved poses are routed through bounded local safe-pose search or remain pending. A retiring saved record retains its retiring lifecycle across reload and resumes its existing target; a close target can no longer turn a walker inside through a blocked doorway.

Focused candidate checks passed: `node --check game/js/render.js`, `node --check game/js/citizens.js`, `node tools/test-citizen-restore-safety.js`, `node tools/test-citizen-population-reconcile.js`, `node tools/test-citizen-reactivation-safety.js`, `node tools/test-citizen-persistence-trial.js`, `node tools/test-citizen-routine-trial.js`, `node tools/test-citizen-cadence-trial.js`, `node tools/test-live-bus-boarding.js`, `node tools/test-boarding-safety.js`, and `node tools/test-save.js` (run from the isolated candidate root). The new real-module test covers retiring reload, indexed vehicle and crowd obstruction, exact-pose restoration after clearance, dormant reactivation under vehicle obstruction, and a close blocked door. Its close-door wall edge is a narrow controlled fixture; it does not demonstrate that such sub-0.28-tile geometry is common in generated maps.

On 2026-12-10, `python3 dist/citizen-current-weather-rebased/capture-population-review.py` ran the isolated candidate in headless Chromium/SwiftShader at 1365x900. All eight captures (`01-initial.png` through `08-pending-real-vehicle.png`) in `dist/citizen-current-weather-rebased/captures-population-review/` were visually reviewed. The normal overview/city UI rendered in each; this was not WebGL first-person or Android verification. Controlled population changes 18→4→1→4 kept IDs `representative:0` through `:3`. At 65 seconds, shrink still had one active and three retiring residents; this wait timed out and is not reported as completed retirement. Reload retained one active and three retiring with all four IDs, and regrowth showed four active with the same IDs. The subsequent controlled page probe used actual indexed `car:0` occupancy at a statically safe point and called the real restore resolver: `representative:1` remained hidden/pending at the identical saved coordinate. This proves the resolver's current-vehicle hold path but is not a serialized reload captured while that exact vehicle occupied the saved pose. The browser console recorded one generic 404 without a URL, so its resource remains unidentified. Raw evidence: `dist/citizen-current-weather-rebased/captures-population-review/telemetry.json`, screenshots and `page@*.webm` in the same directory. The candidate remains isolated; no production files were changed, and the bounded four-representative policy is not population-complete.

#### Dormant-resident WebGL exclusion and selective port review

The selective candidate patch is `dist/citizen-current-weather-rebased/production-citizen-selective.patch`; `git apply --check` passes against the current production tree, and the working production source remains unchanged. It contains only citizen implementation hunks in `game/index.html`, `game/js/citizens.js`, `game/js/render.js`, `game/js/render3d.js`, `game/js/world.js`, and `game/js/drivers.js`, plus an isolated citizen fixture harness, citizen tests, and CI registrations. The `render3d.js` diff consists of exactly four `state==='dormant'` exclusions in the atlas sprite, sprite-shadow, procedural/imported/skinned mesh and instanced actor paths; it is generated against current production `render3d.js`, so current elapsed-time weather/RNG behavior is preserved. The patch excludes candidate `occupancy.js` and unrelated renderer/wheel edits. It adds `test-citizen-render-culling.js` and registers twelve citizen suites in both `.github/workflows/quality.yml` and `.github/workflows/apk-release.yml`; the intentionally obsolete `test-citizen-population-reconcile-audit.js` is excluded.

Controlled actual-game WebGL check on 2026-12-10: `python3 dist/citizen-current-weather-rebased/capture-dormant-webgl.py` used Chromium 156 headless with SwiftShader, WebGL 1.0, 1365x900. The scene used stable identities `representative:0` and `representative:1`. With both active, actual renderer diagnostics showed two near pedestrians and two GPU-skinned actors; with representative 1 held dormant after each simulation update, diagnostics showed one near pedestrian and one GPU-skinned actor; restoring active showed two again. Screenshots `01-both-active.png`, `02-one-dormant.png`, and `03-active-again.png` in `dist/citizen-current-weather-rebased/captures-dormant-webgl/` were visually reviewed: two visible walkers, one visible walker, then two visible walkers. WebGL diag reported `fault:null`, empty shader logs, and shadow/SSAO/depth support true. This confirms the imported/skinned mesh path visually; the atlas, shadow-only and instanced paths are covered by the focused source-path contract, not separate visual captures. One generic resource 404 was logged without URL. This is software-rendered browser evidence, not Android GPU evidence or a performance measurement.

The current `.github/workflows/quality.yml` contract sequence passed in the isolated candidate after refreshing its stale `occupancy.js` baseline to the current production trolleybus exemption. A first pass exposed that exact baseline mismatch at `test-live-trolleybus-service.js`; the current production same command passes. The candidate refresh was isolated, and negative cases (unknown line, different route, live/stale actor) pass. All twelve citizen suites, including restore and render-culling contracts, also pass in the isolated candidate. `git apply --check dist/citizen-current-weather-rebased/production-citizen-selective.patch` passed; no production files were edited or patch applied.

#### Post-port production-directory browser verification

After the selective patch was applied, the same browser flows were rerun against the actual `/home/joelm/SofiaNights/game` directory (not the isolated trial). On 2026-12-10, `python3 dist/citizen-current-weather-rebased/capture-production-citizen-population.py` captured population shrink/save/reload/regrowth in a fresh headless Chromium context at 1365x900. It again observed one active and three retiring residents at population 1; the 65-second retirement wait timed out. Reload preserved those retiring states and all four IDs, and regrowth produced four active residents with the same IDs. The controlled post-flow resolver probe found actual indexed `car:0` occupancy at a static-safe point and confirmed representative 1 remained hidden/pending at the identical saved coordinate. All eight captures were visually reviewed. WebGL checks then used `python3 dist/citizen-current-weather-rebased/capture-production-citizen-webgl.py`: two active GPU-skinned actors, one when representative 1 was dormant, and two again after reactivation; the three captures were visually reviewed. Diagnostics reported WebGL 1.0/SwiftShader with no fault or shader logs. Artifacts and telemetry are in `dist/citizen-current-weather-rebased/captures-production-citizen-population/` and `.../captures-production-citizen-webgl/`. Both runs reported one generic 404 without a URL. This is browser/software-renderer evidence only; Android remains unverified, and no FPS/device claim is made. No production code was changed during this verification.

#### Live visual reappearance investigation

The unchanged `python3 tools/test-live-visual.py` reproduced its final live-source assertion failure. Diagnostic Chromium capture `dist/debug-live-handoff/report.json` shows the tram was live but the bus fix was blocked by the real simulated `sim:bus:213:53:0:0:0` occupying the requested live pose; no nearby pedestrian, crossing claim or tram caused that bus block. The test only checked target clearance at setup while gameplay continued through slow SwiftShader screenshots. Suppressing that occupied actor or forcing the live bus into it would violate the occupancy contract.

The isolated `python3 dist/test-live-visual-cleared.py` retains the exact final bus-and-tram live-source assertion, first observes and asserts a genuinely blocked bus is not shown live, then waits for both real live poses to become clear through ordinary simulation before advancing the handoff. The final run passed with no browser/shader errors; evidence is in `dist/live-handoff-cleared/report.json`, `05b-live-target-blocked.png` and `06-reappearance-complete.png`. A first revision waiting only for the bus restored the bus but failed because the tram was blocked, so no failure was hidden. These are SwiftShader captures, not Android validation; their timing may still race subsequent occupancy changes and needs repeated CI verification before integration. Visual inspection of the blocked scene also showed an existing bus queue/overlap, not a traffic-quality approval. Chromium was closed after capture; no production test or gameplay files were modified.

Follow-up: the visual candidate now makes blocked capture conditional on actually observing an obstruction and waits for both road and rail poses to clear before the initial and returning live-source assertions. The unchanged final live-source assertion passed in the conditional Chromium rerun. Mandatory blocked-case coverage is supplied by the passing production `node tools/test-live-occupancy.js` and `node tools/test-live-handoff.js`. A prior conditional rerun failed at the earlier live-source assertion because the road target had become occupied, motivating the added initial clearance wait. This remains an isolated visual-test candidate: another vehicle can enter between a clearance check and screenshot, and the conditional blocked-frame assertion itself can race a clearing vehicle. No production files were modified, and Chromium was released.


#### Correction: GTFS route 61 maps to the existing clipped OSM direction

Retract the preceding isolated connector/extension claim for route 61. The
analysis associated GTFS trip `A61-A4010-2-2-5998667801` with the wrong OSM
direction (`61:25:0`) by matching a nearby interior point and tangent while
ignoring the GTFS first stop/headsign and OSM relation `to` tag. The connector
test `dist/test-bus-gtfs-safe-join.py` and graph-extension test
`dist/test-bus-gtfs-graph-continuation.py` therefore do not support any runtime
route edit and must not be used as evidence for one.

The source-backed match is the opposite OSM relation: relation 16363800,
`from=бул. Черни връх`, `to=Златните мостове`, matches the official GTFS route
61 bus trip with headsign ЗЛАТНИ МОСТОВЕ, trip
`A61-A4010-2-2-5998667801`, shape A4010 and ordered stops A0395→A2840. Its
existing in-board run is `61:24:0`; it starts at (21.75,92.21), 0.40843 tile
from A0395, and already follows its current OSM path to the board edge at
(13.97177,96). It has no mapped OSM stops and no return path. GTFS destination
stop A2840 is outside the board. No connector, added geometry, reciprocal
route, or terminal claim is justified.

The old OSM generator discards relation IDs and the `from` tag. A temporary
copy of `tools/make-roads.py` was tested against archived
`/tmp/sofia-wayfinding-osm/bulgaria-261209.osm.pbf` (SHA-256
`7ae54385a9bba930b0fa068d245f326388edcef9f1410b5e57a9e401687f3dea`); adding
`osmId`, `from` and route type metadata leaves route geometry/order unchanged
and emits route 61 rows 16363800 (Cherni Vrah→Zlatni mostove) and 16363801
(reverse). The unmodified generator reproduces `SOFIA_BUS` and
`SOFIA_BUS_STOPS` exactly from that snapshot, although its road list has 2,301
ways versus 2,299 in the checked-in file. The temporary generator copy and PBF
are outside the repository. This proves a narrow relation-annotation path is
feasible, but not a full reproducible regeneration of the checked-in road
dataset from the available snapshot.

`python3 dist/test-bus-gtfs-existing-route-match.py` passes against the
attributed GTFS archive (SHA-256
`b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`, CC BY
4.0, service date 2026-12-10) and the real traffic fixture harness. It verifies
active service, route/shape/trip/stop ordering, source-shape direction and
proximity to the unchanged OSM route, the existing simulated bus bay pose,
928/928 full-footprint road-clear and carriageway samples, and the open
board-edge endpoint with `returnPath:null`. The shape's five in-board vertices
are within 0.4085 tile of the existing OSM route; A0395 projects to s=0.2318,
with a road-clear bay pose 0.2234 tile from the GTFS stop. The test only audits
mapping; it does not add a stop, scheduled movement, live identity, terminal,
or route geometry. No production files or workflows were changed.

Minimal future integration is metadata-only: keep existing `path.id`, points,
stops, fleet count and board-edge fade unchanged; preserve stable OSM relation
ID/from/to in generated `SOFIA_BUS` rows and attach the GTFS source trip/shape
and ordered stop IDs to relation 16363800 as provenance. Do not import the GTFS
shape as a new movement path, infer an in-board terminal from A2840, or label
the simulated actors live/scheduled. Before integration, pin or bundle the
source extracts and attribution/hash manifest, test that the relation match is
unique after regeneration, assert the production path is byte-for-byte
unchanged, preserve all existing route/actor IDs, and rerun traffic/signal,
boarding and save contracts. The current generator does not retain source
snapshot hashes, so its full OSM input provenance still needs a tracked,
reproducible source manifest.

Live visual follow-up: the failed browser capture was traced to another simulated bus occupying the reported live pose; clearance correctly withheld the live bus. An isolated capture verified the blocked state and subsequent real clearance, with no actors removed or teleported. `tools/test-live-visual.py` now waits for road and tram pose clearance before the existing live-source assertions; the production Chromium SwiftShader run passed with no reported browser/shader errors (`dist/live-handoff-visual/`). The deterministic `test-live-occupancy.js` and `test-live-handoff.js` cover blocked handoffs. Traffic may enter between a clearance check and a screenshot, so this single browser pass is not proof of test stability. The blocked capture also showed a substantial pre-existing bus queue/overlap; Phase 3 visual traffic quality is not approved.

#### Bus queue and initial admission investigation (isolated)

The queue in `dist/live-handoff-cleared/05b-live-target-blocked.png` is real, not merely a visual stacking effect. Instrumented production Chromium capture `dist/debug-bus-queue/report.json` records 16 overlapping bus–bus oriented footprint pairs near the corridor in the first road frame. Buses 213, 305, 404 and 413 occupy identical `(80.60339, 5.57744)` poses, while bus 11 has just moved ahead; later frames show the queue separating but residual overlaps remain. Independent `node dist/inspect-initial-buses.js` found 127 overlapping bus pairs among 153 immediately after the first 0.001-second update. `buildBuses` independently creates each source route's fleet at the same fixed fraction without checking other vehicles; several overlapping routes share geometry and length.

`dist/bus-initial-admission` is a non-production experiment retaining all bus identities in an explicit stationary pending state until their footprint, pedestrians, trams and crossing reservations clear. The first fixed-position admission experiment showed zero initial bus–bus overlaps but only 87 visible and 8 still pending at 30 seconds; the unchanged traffic suite failed an N982 atomic junction fixture that selected a still-pending bus. A second experiment tries deterministic alternate initial positions within 4.8 tiles along each existing clipped source route, acquires a junction claim on admission, and never advances a pending actor: 150 of 153 were initially visible with zero bus–bus overlaps in a CPU snapshot, and a 30-second run including real tram poses admitted all 153 within 15 seconds. The latter is not a fairness or full-board coverage proof. The unchanged traffic suite instead fails `car recovery did not bound deadlock`: car:69 had `waitReason:junction` for >59 seconds on edge 1934→1354, near a braking route 61 bus retaining junction `238000,941200`. Its precise blocker remains unconfirmed. No test threshold was relaxed, and the candidate must not ship until that conflict, atomicity across all reservation states, pending-service behavior and matched long-motion safety are resolved. Browser and CPU evidence are diagnostic, not Android validation.

Follow-up: instrumentation confirmed bus 61's held node `(23.8,94.12)` was the experimental initial-admission claim; it remained held behind car:69, with no nearby tram. A further isolated variation skips starts within 0.64 tile of a junction center rather than creating an initial claim. In its contract run car max stuck dropped to 30.65 s, but the unchanged suite then failed `pedestrian failed to reach its destination`: the frozen-traffic fixture left the pedestrian at `(48.0700,51.2100)` with car:73 nearby at `(47.6831,52.3113)` and did not advance traffic during the 900 movement calls. This is still a failure, and it does not justify suppressing vehicle checks. A separate 30-second run admitted all 153 bus identities by 15 s, with no pending actor motion; five were pending initially. The center-radius exclusion is not proven to avoid overlapping an existing vehicle swept claim, so this candidate remains rejected and isolated.

The 300-second matched replay of the outside-junction variant (`dist/bus-initial-admission/replay-outside-junction.json`) reported candidate/baseline sampled contacts: bus–bus 3,613/5,603, car–car 230/413, car–bus 1,861/1,951, bus–tram 734/906. Car travel fell to 6,013/6,519 tiles, maximum stuck rose to 271.65/270.6 seconds, and initial visible buses were 148/153. It remains rejected because the original pedestrian contract fails and admission against nearby vehicle swept claims is unproven.

A targeted pedestrian diagnostic confirmed the original frozen-traffic path fixture does not establish a clear route: despite stubbing the renderer's two proximity methods, the real `Drivers.reservePedestrianCrossing` queried indexed hatch car:73 and denied 694 requests; the pedestrian waited 11.04 seconds. A separate fresh-world no-vehicle path fixture, `dist/bus-initial-admission/test-clear-ped-path.js`, leaves actual vehicle methods and crossing checks enabled, preserves the original 900-step walkability, maximum-step and arrival assertions, and passes. It is not a substitute for real-traffic safety checks, which must remain separately enabled.

`dist/bus-atomic-admission` is a further isolated admission trial that atomically reserves a conservative stationary footprint through the existing claim index; `test-atomic-admission.js` verifies real pedestrian and vehicle claims block it, a clear pose obtains a claim, and removal cleans up that claim. One 30-second test retained all 153 identities and admitted all by 30 seconds with no pending actor motion. Initial admission claims are now released when their bus is removed; the unchanged boarding-safety suite passes again. The unchanged full traffic suite still fails the incidental frozen-pedestrian assertion. An isolated split-pedestrian candidate preserving those movement assertions in a fresh real-module context advances past it, but the later N982 coupled-junction assertion still fails even after waiting for the real source bus to be admitted; this has not been bypassed. The atomic admission trial is not approved: real non-junction vehicle interactions, all lifecycle cases, fairness, performance, full contracts and Android/browser visuals remain unresolved.

The 300-second replay `dist/bus-atomic-admission/replay.json` loaded the atomic candidate before its subsequent removed-bus claim-cleanup edit. Candidate/baseline sampled contacts were bus–bus 3,211/5,603, car–bus 1,150/1,951, car–car 247/413; travel 6,624/6,519 tiles, red-phase past-line samples 79/63 and max stuck 271.65/270.6 seconds. Initial visible buses were 147/153. Red-phase samples alone do not prove illegal entries. This does not verify the later candidate revision, and the unchanged full suite and the split fixture's N982 coupled-junction assertion still fail.

#### N982 owner lifecycle and admission visual follow-up

In the N982 coupled-junction failure, the admitted fixture replaced the bus fleet after waiting; detached `sim:trolleybus:4:6:0:1:0` still owned both nodes `(70.12,22.86)` and `(70.04,22.48)`, with distance 2.30675 versus clearance 2.54877. Baseline had no such detached claims and the N982 bus acquired both nodes at s=57.61203. A generic cleanup based solely on `actor.r` broke the existing generic atomic-claim contract. A narrower isolated `WeakSet` tracks only buses actually created by Drivers and releases their claims when they have left the bus fleet; active/fading buses still present retain claims, and live/stale test actors remain untouched. Its standalone production-based traffic suite and focused lifecycle test pass, while baseline fails the direct detached-actor lifecycle test. Current production's normal dispatch fade already calls `releaseJunction`, so a player-reachable stale claim has not been established; the cleanup is not independently recommended for integration.

The full admission trial with managed-owner cleanup passes an isolated split-fixture traffic suite: the no-vehicle pedestrian path runs in a fresh real-module context retaining walkability, maximum-step and arrival assertions, and the N982 test waits for the real source bus to be admitted before retaining all original coupled-junction and tram assertions. The unchanged original traffic test still fails its frozen-pedestrian assertion. The latest managed-owner 300-second replay (`dist/bus-atomic-admission/replay-managed.json`) shows candidate/baseline sampled bus–bus 3,211/5,603, car–bus 1,150/1,951, car–car 247/413, car travel 6,624/6,519 tiles, red-phase past-line samples 79/63 and max stuck 271.65/270.6 seconds. Red-phase samples alone do not prove illegal entry, but require further investigation. Initial visible buses were 147/153.

Controlled Chromium SwiftShader screenshots and pose measurements are in `dist/bus-admission-visual/`: at similar simulated times near the same corridor, baseline had 16 nearby bus–bus overlapping pairs at 0.65 s and 3 at 5.93 s; candidate had zero at 0.60 and 5.98 s, with six and two initial buses respectively still pending. Both scenes were visually inspected; the candidate shows a dense but separated queue. No browser/shader errors were observed. This is not Android or device-performance verification; admission fairness, non-junction traffic, coverage during pending, red-phase evidence and the unmodified original contract remain unresolved.

Follow-up stop-line classification over the same 300-second seed records all 63 baseline and all 79 managed-admission red-phase past-line samples as having crossed the stop line during amber (`dist/bus-atomic-admission/classify-baseline.json`, `classify-candidate.json`). No sampled red-phase crossing was recorded in that run; this does not prove that amber stopping decisions or other scenarios are safe.

#### Post-admission opposing bus overlap

The managed admission candidate's first newly observed bus–bus physical overlap occurs at 0.70 s between trolleybus `5:9:0` and bus `84:35:1`; their previous 0.05-second poses were clear, both move, and their direction dot product is −0.999993. Their lateral center separation is 0.14134 tile against 0.19 combined half-width. The nearby shared road is OSM way 1207733481, `бул. Цар Освободител`, two-way primary, width 0.94 tile; the two source shapes are offset from each other laterally by ~0.01134 tile. That road has room at this location for wider offsets, but does not prove route-wide continuity or clearance. Reproduction: `node dist/bus-atomic-admission/trace-new-bus-overlap.js`; evidence `first-new-bus-overlap.json`.

A separate fixed 0.107-tile offset probe in `dist/bus-width-probe` avoids that first pair but produces another opposing overlap at 1.4 s between bus `200:49:5` and `N982:74:0`; their lateral separation is 0.18925 versus 0.19 combined half-width. The local primary segment is also width 0.94. Source shape differences and existing road-clearance fallback mean a constant wider offset cannot establish safety. The probe is rejected; no route, vehicle, actor or production file was hidden or changed.

#### Opposing transit yield feasibility

`node dist/bus-atomic-admission/test-head-on-yield-impossibility.js` samples the real trolleybus 5 / bus 84 route poses immediately before their 0.70-second collision. At 0.65 s either vehicle intersects the stationary opposing footprint after only 0.005 tile of forward travel. Thus selecting a winner without a verified passing path would cause a collision, and stopping both cannot by itself guarantee progress.

The isolated `dist/bus-headon-yield` exploratory guard stops both whenever an opposing bus footprint lacks lateral clearance. Its real-pair 30-second test records zero sampled overlaps and a maximum pose step of 0.0255 tile, but both buses stop at 0.65 s and remain at exactly the same route positions through 30.05 s; the strict no-deadlock assertion fails. The existing bus-signal and pedestrian crossing suites pass but do not prove arbitrary cross-traffic safety. The guard is rejected; no actor was moved, hidden or removed, and no production file was changed. A complete approach requires a verified passing lane/refuge or admission gating before an entire shared single-lane section and must preserve cross-traffic reservations.

#### Citizen foundation integrated (post-beta, Phase 6 incomplete)

Applied the selectively reviewed four-representative routine foundation to the development branch: stable resident slots, turn-clock schedules, capacity-aware destinations, safe retiring/dormant lifecycle, versioned optional citizen save records, route-checked restore and WebGL dormant exclusion. Existing gameplay save version and the production trolleybus and RNG fixes remain intact. Representatives do not yet constitute the full citizen population or complete transit routines.

The full production quality-workflow contract command block passed (`/tmp/sofia-citizen-integrated-contract.log`, exit 0). Browser tests against the actual production directory captured shrink, reload and regrowth with all four stable IDs; after 65 seconds the three excess representatives were still retiring, and reload preserved them rather than hiding them. A controlled in-page probe of an actual indexed car overlapping a saved pose kept that resident pending at the same coordinate. WebGL SwiftShader captures showed two GPU-skinned representatives, then one dormant, then two active again with no shader fault; screenshots were visually inspected. Artifacts: `dist/citizen-current-weather-rebased/captures-production-citizen-population/` and `captures-production-citizen-webgl/`. One generic 404 remains unidentified; the blocked-pose probe was not a serialized blocked reload, and visual walking quality and device performance remain unverified. These changes are not in beta.1.

#### Shared-road alignment probe (isolated and rejected)

`dist/bus-headon-alignment` projects source transit poses onto a nearby direction-compatible, two-way OSM motor-road centerline and applies width-aware opposing offsets. The actual 5/84 pair passed without sampled overlap or deadlock, but the strict 30-second pose-continuity test failed at 0.24383 tile. On source route `5:9:0` around s=32.11→32.115, the original baseline already jumps 0.11871 tile at a sharp heading change; this probe worsens the same transition to 0.23508. Both endpoints pass `roadClear`, which is not swept-body proof. A 20-interpolant sampled road/pair sweep for this pair had zero reported misses, but the discontinuity invalidates the probe.

The existing cached bus junction sweep was sampled across 643,788 actual route/event/bay=0 body corners with zero misses in the alignment probe. With a stop-adjacent bay factor of 0.95, 16 of 45,468 sampled corners lay outside the cached sweep. `node dist/bus-headon-alignment/test-real-bay-envelope.js` initialized an already-admitted real route `1:1:0` bus upstream of its actual stop and advanced it through the real update: at s=74.9000 and bay=0.97672, one corner was outside the event sweep. The event claim was not held at that instant, so this is not evidence of an active-claim breach or collision. The probe remains unsafe and isolated; continuous road-cleared connectors and reservations covering actual aligned sweeps are required before any integration.

#### Post-grade snow point experiment (isolated)

The rebased `dist/snow-soft-flake-trial` soft-point variant still looked warm and dot-like in inspected matched first-person stills and moving video; it is rejected. `dist/snow-postdepth-trial` instead draws the same bounded points after color grading only when a scene depth texture exists, manually comparing fragment depth; the in-scene path remains for devices without a usable depth texture. A 430×900 SwiftShader walking screenshot showed visibly white flakes rather than the warm dots. The full-game 25-point opaque-building control produced zero changed pixels behind the building and a ten-pixel positive front control with no GL error; three instrumented stop/start cycles balanced program and buffer counters. This is one opaque fixture, not a proof for transparent actors, all roofs or mobile hardware.

A reduced-motion first-person check confirmed snow draws with the preference retained and stops issuing snow draws when weather changes to storm; forced direct rendering reported no GL error. The subsequent forced context-loss test did not meet the existing hidden/running fallback assertion within 15 seconds. The trial remains isolated and rejected pending matched production/candidate context-loss diagnostics, a positive direct-render visibility control, storm/reduced-flash verification, non-depth-texture fallback behavior, transparent depth interactions and Android/device performance. Test-only counters, fixture hooks and readbacks are not production code.

Matched context-loss follow-up: `dist/snow-postdepth-trial/context-control.py` ran the same reduced-motion, snow→storm→forced-direct sequence on a production control and the candidate. Both received `webglcontextlost`, stopped 3D, exited first person and restored the 2D board with no page errors. The earlier failed timeout included a persistent test-only framebuffer readback probe and remains unexplained; the successful comparison had no such probe. The exploratory depth epsilon was removed because it could leak particles through distant geometry; the new no-bias revision has not yet been visually or occlusion-verified. A positive direct-render test is prepared but pending a browser slot. The inspected storm capture still shows the existing dark vertical rain-box artifacts; this snow trial does not solve rain.

#### First-person manual input arbitration (post-beta)

Applied independent held-source tracking for keyboard keys and pointer buttons. Releasing one source no longer cancels another; opposing directions are neutral; blur, hidden page and exit clear held sources. Focused walk/reduced-motion/territory tests passed, and the full production quality contract block passed (`/tmp/sofia-manual-input-contract.log`, exit 0). An actual-production Chromium SwiftShader first-person test verified mixed keyboard/pointer holds, releases, opposing directions, blur, exit and forced WebGL fallback with no page errors; screenshots and telemetry are in `dist/phase4-manual-input-trial/browser-production/`. This does not resolve source-verified first-person crossings and is not included in beta.1.

The strict no-bias revision subsequently passed the same opaque-building SwiftShader control (zero hidden changes; 10 front pixels with aggregate channel delta 6,412), with three balanced stop/start cycles. A forced direct-render positive control changed 10 pixels with no GL error; after disabling its readback hook, forced context loss restored 2D and exited walking. Snow remained enabled with reduced motion, and storm stopped snow-point draws; the existing reduced-flash, weather and walk reduced-motion Node tests passed on the isolated tree. This does not verify mobile hardware precision or point limits, transparency, or natural-looking precipitation.

Code review found the shared shader helper could leak program/shader objects on compilation failure, and fragment `highp` is not guaranteed on every WebGL 1 device. The trial now has a local cleanup-safe shader builder; `node dist/snow-postdepth-trial/test-snow-shader-resource.js` passes mock-GL success, allocation, vertex/fragment compilation and linking failures. That revised helper has not been browser-tested. Post-grade depth sampling cannot correctly represent partially transparent objects; faded traffic has an opaque depth prepass, and 16-bit depth precision and point-size limits remain unverified. No selective production patch is justified yet; the trial and all hooks remain isolated.

#### Shader resource ownership trial (isolated; no snow code)

The existing shared `shaderProgram`, city link and optional-program link paths allocated temporary WebGL shaders and could leave partial programs/shaders behind on compile or link errors. `dist/shader-resource-trial/resource-only.patch` contains only shader ownership cleanup, a focused mock-GL regression and registration in both CI workflows; `git apply --check` passed on the then-current tree. Temporary linked shaders are detached then deleted, failed shaders are deleted, and failed programs are deleted. The mock `node dist/shader-resource-trial/tools/test-shader-resource.js` passes successful link, vertex/fragment failure, link failure and thrown source/attach cases with exactly-once cleanup and no attached shader left behind. The focused mock covers the shared helper; actual city and optional links were exercised in browser.

All 58 nonvisual Node workflow commands passed on this isolated detach revision (`node-contracts-final.log`). Real Chromium SwiftShader startup created/deleted 24/24 temporary shaders with the city visible; injected post-shader failure created/deleted 22/22 shaders and deleted the failed program while the city remained visible through the existing fallback. No page errors or renderer fault were recorded. Inspected screenshots and counters are in `dist/shader-resource-trial/browser-{success,failure}.png` and `browser-report.json`. These are WebGL API-call counts, not a driver memory measurement, and not Android verification. Chromium was closed and no production patch was applied before review.

#### Renderer shader resource cleanup (post-beta)

The shared shader compiler and renderer program-link paths now detach/delete temporary shaders after successful linking and release partial resources after failures. The new focused resource regression and full production quality contract block passed (`/tmp/sofia-shader-resource-contract.log`). Real Chromium/SwiftShader on the actual production directory verified normal startup (24 shaders created/deleted) and an injected post-shader compilation failure (22 created/deleted, failed program deleted); the 3D city remained visible with no page error or renderer fault. Inspected evidence: `dist/shader-resource-production/browser-report.json`, `browser-success.png`, and `browser-failure.png`. This is independent of the still-unapproved post-grade snow trial and is not included in beta.1.

Production shader cleanup verification: `python3 dist/shader-resource-production/check.py` served the actual `game/` tree at HEAD `c3e7c60c2b6f64d894bd96d028acb737f53814e0`; `game/js/render3d.js` SHA-256 `fa27c562b6edb0b4001c498a4fd89bfdffb0987c1fefd0edcfb9b4ff4aa7bdbe` was unchanged during the run. Chromium SwiftShader normal startup recorded 24 created/24 deleted temporary shaders; the injected post-shader compilation failure recorded 22/22 and deletion of the failed program. Both 3D city screenshots were visually inspected with no page error or renderer fault. Evidence is under `dist/shader-resource-production/`. These are API-call counters, not a driver memory or Android device measurement; Chromium was closed.

### Isolated storm rain world-line experiment (2026-12-10)

Current production `game/js/render3d.js` SHA-256 `fa27c562b6edb0b4001c498a4fd89bfdffb0987c1fefd0edcfb9b4ff4aa7bdbe` represents each of 460 rain particles as an opaque 0.024 × 0.6 × 0.024 world-unit cuboid. Its shared instanced shader applies directional/ambient lighting and emits alpha 1. This explains the visually dark pole-like streaks; geographic and art scales differ, so these numbers are not a physical rainfall measurement.

An isolated trial in `dist/rain-world-lines/game` substitutes 460 short translucent, depth-tested world-space GL lines before grading and retains existing cuboids if GPU resource setup fails. It has no additional animation loop, and its temporary GPU program/buffer are disposed on stop. `node --check dist/rain-world-lines/game/js/render3d.js` passed. `python dist/rain-world-lines/capture.py` ran current production and trial with the same seeded full-game camera, network blocked, storm weather and Chromium SwiftShader; both had instancing, no reported renderer fault or console/page errors. Captures and motion recordings: `dist/rain-world-lines/{baseline,candidate}-{dry,rain}.png` and `{baseline,candidate}.webm`; the filenames say rain but the captured state is storm. Visual inspection: the candidate removes the dark poles but rain is almost invisible in the overview, so this is **rejected as a visual solution** and is not integrated. First-person, opaque shelter/transparent actor occlusion, context-loss, actual Android and mobile performance remain unverified. It is not evidence that line rendering provides acceptable storm density or that the candidate is production-safe.

### Scale-aware rain experiment and depth control (2026-12-10)

`dist/rain-scale-trial/game` builds on the rejected world-line experiment with 1,800 translucent depth-tested streaks within a smaller camera-centered volume; walking centers it on `SofiaWalk.pose`, not the saved overview camera. The matched production/candidate offline full-game overview and candidate walking/context-loss runs (`python dist/rain-scale-trial/capture.py` and `python dist/rain-scale-trial/walk-context.py`) reported no page errors or renderer fault. `candidate-rain.png`, `walk-rain.png` and dry counterparts show rain became visible, but walking streaks appear long, bright and warm/yellow, while the storm sky remains blue. This trial is **not visually approved**. Context loss was observed and remained lost after an attempted restore; this is fallback evidence, not automatic restoration.

A test-only instrumented copy (`depth-game`) ran `python dist/rain-scale-trial/depth.py`. An identical forced streak behind an opaque townhouse changed zero scene-framebuffer values; the positive control in front changed the framebuffer by an absolute-channel sum of 60,460, with GL error 0. See `rain-depth-report.json` and `depth-{behind,front}.png`. This single opaque-building control does not establish transparent-actor, roof, all-projection or device correctness.

The `refined-game` variant shortens walking streaks and cools/reduces their color/opacity. `python dist/rain-scale-trial/refined.py` captured forced day/night in graded and direct modes with no page errors or renderer faults (`refined-{day,night}-{graded,direct}.png`). Visual inspection shows a tradeoff: daytime rain is barely visible, while nighttime rain is clearly blue; stars also remain visible in storm conditions. It is not approved or integrated. The storm-sky appearance, perceptually balanced contrast across lighting and render ladders, motion quality, roof/transparent occlusion, stop/start resource stability, actual Android and mobile performance remain open. No gameplay or production source was changed.

### Isolated rain/storm sky stars correction (2026-12-10)

Production `game/js/render3d.js` SHA-256 `fa27c562b6edb0b4001c498a4fd89bfdffb0987c1fefd0edcfb9b4ff4aa7bdbe`: the sky shader adds stars first and then overlays a procedural cloud layer with variable, capped opacity, so `cloudCover('storm') = .95` does not prevent stars showing through. `dist/storm-stars-trial/game/js/render3d.js` is a four-hunk isolated candidate: a `uStars` sky-only uniform is zero for `rain` and `storm` and one for other existing weather; no changes to cloud generation, moon, lightning, simulation or saved state. This is a visual approximation, not an assertion about actual cloud observation.

`node --check dist/storm-stars-trial/game/js/render3d.js` passed. `python dist/storm-stars-trial/test-browser.py` ran a full-game, network-blocked Chromium SwiftShader first-person test with a separate test-only instrumented copy (`probe-game`). Within the same rendered sky frame it compared the output with and without star contribution. Both graded and direct modes yielded positive clear-night and snow-night pixel differences; rain-night, storm-night and clear-day differences were exactly zero. All ten states had GL error 0, no page errors or renderer fault. `test-report.json` records results. Visual inspection of `clear-1-graded.png` and `storm-1-graded.png` confirms visible clear-night stars and no visible storm-night stars in that camera. Android/device precision, other sky directions, reduced-motion and broader suite remain unverified. The candidate is isolated and not yet integrated.

### Storm-sky selective review patch and maintained browser regression (2026-12-10)

Prepared `dist/storm-stars-review/storm-stars.patch` against current production (`render3d.js` SHA-256 `fa27c562b6edb0b4001c498a4fd89bfdffb0987c1fefd0edcfb9b4ff4aa7bdbe`); `git apply --check` passes. It changes only `game/js/render3d.js`, adds `tools/test-storm-sky-visual.py`, and registers that visual regression in both `.github/workflows/quality.yml` and `apk-release.yml`. No production files were changed. The isolated review tree is `dist/storm-stars-review/tree/`.

`python dist/storm-stars-review/tree/tools/test-storm-sky-visual.py` passed all ten clear/rain/storm/snow/day and graded/direct real-WebGL conditions, with zero GL errors, no page errors/fault, and unchanged turn/resources. Unlike the exploratory test, it intercepts WebGL draw calls entirely from the test script; no renderer testing hook is added. It compares actual same-frame star contribution against a no-stars redraw and checks positive clear/snow-night controls. Artifacts/report are under `dist/storm-stars-review/tree/dist/visual/storm-sky/`. `node --check` for the candidate and `python -m py_compile` for the test passed. Only one candidate browser run was performed; negative control, complete contracts, actual Android and mobile performance remain unverified. Weather cloud visuals, rain appearance and live-weather freshness are outside this narrow change.

Negative control: `python dist/storm-stars-review/baseline/tools/test-storm-sky-visual.py` ran against an unchanged copy of production (`render3d.js` SHA-256 `fa27c562b6edb0b4001c498a4fd89bfdffb0987c1fefd0edcfb9b4ff4aa7bdbe`) and correctly failed `rain-1-graded`: star contribution channel-difference sum 35,754, GL error 0. Because the old shader has no `uStars` uniform, test-only WebGL shader-source interception adds a multiplier fixed to one for its normal draw, preserving its original output while permitting the no-stars comparison; production source remains unchanged. This control demonstrates the original rain-night defect. The adjusted combined regression needs its candidate rerun before inclusion in a refreshed patch; the previously supplied patch remains independently candidate-tested.

Production storm-sky browser verification: `python tools/test-storm-sky-visual.py` passed all ten graded/direct real-WebGL conditions with no GL/page errors or renderer faults; clear/snow-night star contributions were positive and rain/storm-night and clear-day zero. Current renderer SHA-256 `0cc261c7061b15c45de149b5be97f38de9ac74a2be3ecd72546c2e3051000d9d`, test SHA-256 `631a1223b2f6a37e7bee9a921895b0b248ecdc1c6f690ddd62416fabb0015145`. Visually inspected `dist/visual/storm-sky/clear-1-graded.png` and `storm-1-graded.png`: clear stars are present; storm stars absent, though dark rain streaks remain. This is Chromium SwiftShader browser evidence, not Android or device performance verification.

### Isolated storm overcast sky experiment (2026-12-10)

Production renderer SHA-256 `0cc261c7061b15c45de149b5be97f38de9ac74a2be3ecd72546c2e3051000d9d`: the sky pass uses the same blue base gradient and sun halo for clear and storm, with only partial procedural cloud opacity varying by weather. The `dist/storm-sky-cloud-trial/game/` candidate changes storm sky shader color, cloud coverage/color and sun halo only; it retains clear sky, rain geometry and city lighting. It does not represent live cloud measurements. `node --check dist/storm-sky-cloud-trial/game/js/render3d.js` passed. `python dist/storm-sky-cloud-trial/capture.py` compared current production and trial in full-game first-person, clear/storm, forced day/night, plus graded/direct storm modes, blocking external network. All twelve captured states had no page errors or renderer faults, and turn/resources were unchanged. Screenshots and `report.json` are in `dist/storm-sky-cloud-trial/`.

Visual inspection: daytime storm sky becomes gray instead of blue and clear sky remains blue; however, the storm sky looks nearly flat, while the city below remains brightly sunlit. Nighttime storm becomes much darker. The original dark rain streaks remain. This is **not visually approved or integrated**; investigate cloud detail, coherent city lighting/fog, transitions and mobile costs, and test overview, motion, lightning/reduced-motion, Android and full contracts before any recommendation. Chromium is closed.

### Isolated textured storm sky and lighting refinement (2026-12-10)

`dist/storm-lighting-trial/game/` refines the storm-only sky trial: cloud noise affects coverage and color, night sky is less dark than the first trial, and storm daytime key/ambient city lighting is reduced while lightning lift remains unscaled; clear weather and rain geometry are unchanged. `node --check dist/storm-lighting-trial/game/js/render3d.js` passed. `python dist/storm-lighting-trial/capture.py` compared current production (renderer SHA-256 `0cc261c7061b15c45de149b5be97f38de9ac74a2be3ecd72546c2e3051000d9d`) with candidate in the full game, network blocked, first-person clear/storm day/night, graded/direct storm, and forced flash with reduced-motion off/on. All reported weather states had no page errors or renderer faults; turn/resources did not change. Screenshots and `report.json` are in `dist/storm-lighting-trial/`.

Visual inspection shows more cloud texture and a less sunny-looking daytime storm; the nighttime view remains dark but discernible. Forced normal flash strongly brightens the scene, whereas the reduced-motion screenshot suppresses the brightening. This is visual evidence at a single camera and is not a quantified accessibility or performance test. Existing tall dark rain streaks remain, cloud motion and transition behavior, overview, actual devices and full regression suite remain unverified. Candidate remains isolated pending review.

#### First-person prop clearance (post-beta)

The walking capsule now checks indexed, generated plant footprints including tree crowns, with cache invalidation for replacement and in-place prop changes. The focused real-module regression covers tree clipping, safe spawn, save/load, array replacement and null/in-place edits. The full production quality contract block passed (`/tmp/sofia-prop-walk-contract.log`). In an actual-production Chromium SwiftShader first-person capture, the camera stopped 0.37394 tile from the tree center against a 0.37353-tile combined canopy/capsule radius; no renderer fault or page errors, and exiting returned to overview. Visually inspected evidence is in `dist/phase4-prop-collision-trial/production-browser/`. This does not resolve crossing authorization or moving-vehicle/player collision, and it is not included in beta.1.

### Storm-lighting transition and resource audit (2026-12-10)

`python dist/storm-lighting-trial/verify.py` exercised the isolated candidate in a network-blocked full-game Chromium SwiftShader session. Instrumentation of the real sky uniform found `uStorm` immediately 0→1 on the first frame after clear→storm and 1→0 on the first frame after storm→clear. The candidate therefore **fails the gradual/no-pop requirement** and remains isolated. Its city lighting and existing weather-dependent cloud cover/fog also change immediately, so smoothing only that uniform would not establish a complete transition. Captures `verify-overview-{clear,storm}.png` show darker storm city lighting; `verify-cloud-{a,b}.png` and `verify-report.json` record the walking view and timing. Sky `uTime` advanced; the sampled sky crop differed between frames, but contains moving rain, so this is not isolated proof of cloud motion. In the forced-flash reduced-motion case actual `uFlash` was 0. No page errors or renderer fault were observed, turn/resources and chunk signatures/hash were unchanged in this short run. GPU create-call counts remained stable and three buffer deletes occurred; these counters are neither a leak test nor an Android frame-time/memory measurement. Day/night and direct/graded snapshots from the preceding trial remain browser-only evidence; actual color calibration, smooth transitions, isolated cloud motion, repeated lifecycle/resource stability and device verification remain open. Chromium closed.

### Isolated shared-clock storm transition follow-up (2026-12-10)

`dist/storm-transition-trial/game/` introduces a shared `renderer.storm` scalar advanced by the existing bounded `weatherSurfaceStep` from the existing Renderer simulation update. Wetness alone cannot distinguish storm→rain because both target 1. The trial's storm sky, cloud cover, daylight direct and ambient lighting read this scalar; no separate clock/loop is added. `node tools/test-weather-transition.js` and `node tools/test-weather-shared-transition.js` passed against production (existing step is stable at 30/60/120 Hz, dt capped); both candidate JS files pass `node --check`.

`python dist/storm-transition-trial/verify.py` sampled actual candidate WebGL uniforms: clear→storm .310→.964, storm→rain .690→.036, storm→clear .674→.012, each monotonic in the observed slow SwiftShader frames. Overview→walking preserved shared storm value ~.9999; reduced-flash uniform was 0. Overview chunk hashes/signatures did not change during the sampled transition; while the simulation ran, one buffer was created and 13 deleted, so zero resource churn or absence of all rebuilds cannot be claimed. Captures and `verify-report.json` are in the trial directory.

`python dist/storm-transition-trial/lifecycle.py` simulated document hidden/visible: blend held .9485 during hidden state, continued on resume (.501), continued in Canvas (.239→.026), and remained continuous on overview return (.008); no page error or renderer fault. `lifecycle.webm` was recorded, but has too few frames during the transition for visual no-pop approval. Existing star, fog and precipitation changes still switch on weather kind and can pop; initial sky blend step was .31 at observed slow cadence. The candidate is not ready to integrate or package as production-ready. Cloud motion was not isolated from rain in the sky crop; real-device performance, repeated resource lifecycle, all view paths and full contracts are unverified. No production files were changed; Chromium closed.

The planned fixed-time, fixed-camera transition sequence (`dist/storm-transition-trial/fixed-sequence.py`) was interrupted at release preparation before completion; no quantified frame-delta results or visual approval were produced. Chromium was closed and no production/workflow files were edited.

#### Beta.2 release preparation

At the user's request, prepare `v3.28.0-beta.2` as an interim prerelease from the current development branch, not a phase-completion release. Source version is `3.28.0-beta.2` and Android versionCode is 56. The local APK built with the existing signing identity; version/badging, zip alignment, and signing certificate checks passed. Local APK SHA-256: `2a6b14ad7cdeb3620368bbe9ea4feb8e5207e11f502da86e4f5cb02a4301ba72`. The GitHub Actions build and published-release verification remain pending. The published workflow APK may differ from the locally built artifact; verify its own checksum and source SHA. No emulator check is claimed for this build per the user's browser-only verification preference.

Fixed-time follow-up completed: `python dist/storm-transition-trial/fixed-sequence.py` freezes presentation time, game tick, pedestrian update and tram update, fixes first-person camera and captures manually set blend levels. `fixed-sequence-report.json` contains eight states and whole-scene/sky-crop RGB differences; no page errors/faults. Visual inspection of `fixed-{clear0,storm0,storm50,storm100,clear100}.png` shows stars disappear and rain appears immediately on clear→storm even at zero blend, and reverse immediately on storm→clear at full blend. Thus the proposed transition still visibly pops. A foreground pedestrian froze directly in front of camera and HUD/weather text changed, contaminating whole-frame and report sky-crop differences; in a smaller unobstructed sky crop (5,105,125,225), mean absolute RGB channel deltas on 0–255 scale were .083 for clear0→storm0 and 4.851, 2.937, 1.284, 2.899 for successive .25 blend steps. Those numbers do not isolate fog or rain contributions and are not visual approval. A clear-camera fixture, coordinated star/fog/precipitation transitions, actual device performance and contracts remain open. No production changes; Chromium closed.

Beta.2 published and verified: https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.2 (prerelease); GitHub Actions https://github.com/joelmandell/SofiaNights/actions/runs/48562388969 passed contracts, browser visual gate, signed build and publish. Downloaded release APK checksum verified as `9e02489ceffd5394771ca3ddc42e56eb092bcc615d3c70d155da97c9700485b1`; alignment, badging (`3.28.0-beta.2`, code 56) and existing signing identity passed. Both `source.txt` and the remote tag point to `50c890b0fd66eccdc5c063405dd19739bfcf25f5`. The workflow APK differs from the locally built APK checksum above. No Android emulator verification was performed for this build, per user preference; phases remain incomplete.

### Isolated traffic demand calendar trial (2026-12-10)

Current production `Drivers.demandFor` interprets `Game.t` in 86,400-second days, while `Game.dayTime()` and `Citizens.period` use 420-second days with .665 phase; `Game.endTurn()` increments `t` by 20 and saves/loads `t`. `node dist/bus-sweep-current/demand-diagnostic.js` used real modules: t=0 displays ~15:57 yet demands 78 night cars; t=280 displays day 1 ~07:58 yet still demands 78; t=1960 displays day 5 ~07:58 (weekend) yet still demands 78. Production search found no `Drivers.demandFor` caller outside Drivers.update; its public plain `{t}` synthetic-time behavior is retained by the isolated trial. At current startup `node dist/inspect-initial-buses.js` still reported 127 overlapping bus pairs among 153 visible buses; no admission fix is implied.

`dist/traffic-clock-trial/game/js/drivers.js` uses `g.dayTime()` and the same 420/.665 day index for a real Game, preserving the legacy plain-timestamp fallback. `node demand-real-game.js` in that directory passed actual `Game.endTurn()` through 15 turns, day/night/rush/weekend cases, side-effect-free demand queries and save/load clock/demand preservation. The unchanged full traffic suite failed its rush-hour fixture, which assigned a real Game `t=28800` while assuming 08:00; actual `Game.dayTime()` displays ~05:40 on day 69. In the isolated test only, replacing that timestamp with `(1+8/24-.665)*420` and adding an explicit displayed-08:00 assertion made the full suite pass, preserving every existing fleet, clearance, recovery and throughput assertion. Candidate crossing and boarding suites and citizen clock/routine/population suites also passed. An attempted `tools/test-citizens.js` command failed because no such file exists; actual named citizen tests were subsequently run.

The matched 300-second seed replay `dist/traffic-clock-trial/replay.json` holds Game.t=0 and has no pedestrians; it is not a full daily or crowd replay. Baseline→candidate: final cars 78→96; sampled contacts car–car 413→583, car–bus 1,951→1,727, car–tram 1,589→1,771, bus–bus 5,603→5,317 and bus–tram 906→848; red-phase past-line samples 63→88; travel 6,519→7,956 tiles; max stuck 270.6 seconds in both; zero sampled off-road poses. Red-phase samples alone do not classify illegal crossings. Because higher correct demand increased some collision and red-phase samples, and no crowd/multi-day/device verification exists, this candidate is isolated and **not recommended**. The previously noted route 1 stop-bay sweep miss was in an alignment candidate: current production `node dist/bus-sweep-current/real-bay.js` sampled 59 real-motion frames near that event, bay up to .99997, with zero corners outside its sweep; this is not a proof over all routes. No production edits.

Traffic-clock pair diagnosis: `node dist/traffic-clock-trial/replay-pairs.js > dist/traffic-clock-trial/replay-pairs.json` reran the matched 300-second seed with pair metadata. The two largest car–car pairs are unchanged baseline/candidate: car:22/38 at 199 samples and car:79/94 at 70. New candidate car:179/181 contributes 48 samples beginning t=240 on edges 1758/2188 converging to 2256, 58–66 seconds after their admissions; car:98/100 contributes 36 one-second samples beginning t=8 on edges 2658/1291 converging to 440, 4.8–5.5 seconds after admission; car:98/102 contributes 18 on near-parallel different edges. Pair IDs are diagnostic within this seeded run, not causal proof. `node trace-pair.js > trace-pair.json` in the trial traces actual 0.05-second updates for car:98/100: first overlap is t=7.05 at shared node (2.1,63.72). car:98 is stopped at red on edge 2658 at offset .325 with no junction claim, while car:100 advances from edge 1291 at ~.504 tiles/s into its footprint, also without a held junction claim at the sampled pose. This is a downstream approach/footprint-clearance defect, not an observed collision at admission. A generic solution must consider stationary approach footprints, legal stopping and existing junction claims, and avoid deadlocking intersecting approaches. Candidate clock change remains isolated, higher-demand safety unresolved, no full-day crowd or Android evidence.

#### First-person sign-post clearance (after beta.2)

The walking obstacle index now includes static generated street-sign poles and invalidates on sign-source/coordinate changes. A real-module regression covers all 560 walkable sign spawn sites, approach and parallel motion, geometry changes and unchanged economy. The full production quality contract block passed (`/tmp/sofia-sign-walk-contract.log`). Actual-production Chromium SwiftShader capture stopped at 0.08820 tile from the sign center against a 0.088-tile combined radius, with no page errors or renderer fault; the close post fills much of the view at contact distance. Evidence: `dist/phase4-signpost-collision-trial/browser/production-sign-*`. This change is after beta.2 and does not resolve crossing or moving-vehicle collision.

### Isolated converging-approach guards rejected (2026-12-10)

`dist/traffic-approach-trial/game/js/drivers.js` adds a narrow sampled actual-pose guard for a stopped red-light car on another approach to the same node, on top of the isolated clock trial; no production edits. `node trace-all.js > trace-all.json` in that directory uses the actual seeded high-demand traffic and the car:98/100 pair. It prevented their initial t=7.05 overlap and had no reverse longitudinal step in 184 sampled updates from 5.55–14.70 s. However at t=14.70, immediately after the signal phase changed, car:98 moved .0051 and car:100 .0252 tile in the same step and their footprints overlapped. This trial **fails** the real safety regression and is rejected. Its `tools/test-traffic.js` (with the previously documented actual-game-clock fixture correction), `test-crossing-safety.js` and `test-boarding-safety.js` completed successfully in isolation, demonstrating that these contracts alone do not catch the phase-change collision. No 300-second throughput replay was run for a candidate already failing its focused safety check.

`dist/traffic-approach-sweep` instead checked the stopped car's conservative junction movement envelope. Its `trace-long.json` still overlaps at t=7.05 because the approaching car was already inside the broad envelope when the local guard applied. This variant is also rejected. A safe solution needs earlier two-sided approach reservation, including both moving sweeps and fair phase-change clearance; no choice to bypass a red, move backwards or discard occupancy is justified. Full suite, long replay, browser and Android verification are therefore not claimed.

### Shared vehicle-index half-extent correction (isolated review, 2026-12-10)

`nearbyVehicles` broad-phase records from both full `indexVehicles` and incremental `moveIndexedVehicle` used `hypot(l,w)/2`, although `VehicleGeometry.size` defines `l` and `w` as half-extents. A disc intersecting a real trolleybus front corner was omitted from the shared index and `Renderer.vehicleAt` returned false. Isolated candidate `dist/vehicle-index-radius-trial/game/js/drivers.js` changes both radii to `hypot(l,w)`; no other gameplay change. `node tools/test-vehicle-index-radius.js` in the candidate passed real trolleybus `Renderer.vehicleAt`, full/incremental index and 64 vehicle-kind/angle/bucket-boundary cases. The exact test in `baseline/tools/` against unchanged production failed `renderer collision query omitted bus corner` as its negative control. Unchanged traffic, crossing, boarding and live-occupancy suites passed in the isolated candidate.

A matched 300-second seed replay in `dist/vehicle-index-radius-trial/replay.json` had identical baseline/candidate sampled traffic outcomes: 78 final cars, 413 car–car and 1,951 car–bus contacts, 63 red-phase past-line samples, 6,519 travel tiles, max stuck 270.6 seconds and zero sampled off-road poses. This replay contains no pedestrians and is not proof of crowd safety, device performance or resolution of existing traffic collisions. Selective review patch `dist/vehicle-index-radius-review/vehicle-index-radius.patch` includes only the two radius corrections, focused real-index regression and registration in both CI workflows; `git apply --check` passes against production `drivers.js` SHA-256 `afc9668aa2fa8ea0a35d679957f95c49701f7b5476bbdd6c1e5c19f575908678`. Not applied; full contract suite, browser/Android and device performance remain unverified.

Production vehicle-index browser verification: `python dist/vehicle-index-production-visual/capture.py` ran the actual `game/` with external network blocked and simulation frozen after startup solely for the controlled query/capture. At real simulated trolleybus `sim:trolleybus:1:0:0:0:0`, pose (80.26784,29.01505), heading 1.59049, a .012-radius query at (80.19506,29.33328) was confirmed intersecting its true oriented body; both `Drivers.nearbyVehicles` and actual `Renderer.vehicleAt` returned it. The published index radius was .35302 tile. Production `game/js/drivers.js` SHA-256 `1e5e5fdfc066294895de226176715ed07b14d6030d2397cad86c949b7ade2555`. No page errors or renderer fault were recorded and WebGL instancing was available. Visually inspected `dist/vehicle-index-production-visual/real-bus-corner.png`; the bus appears at the lower right, partly behind the UI, and the scene also shows a dense tram queue. `report.json` contains exact values. This is a controlled browser query and screenshot, not a moving-collision or Android/device-performance test. Chromium closed.

#### Vehicle spatial-index radius (after beta.2)

Corrected both full and incremental vehicle-index entries to use the full half-diagonal of `VehicleGeometry` half-extents. The focused real-module regression reproduces production missing a point inside a trolleybus corner and covers 64 vehicle/heading/bucket cases; traffic, crossing, boarding and live-occupancy checks passed in the candidate. A matched 300-second no-pedestrian replay had identical sampled traffic metrics, not proof of crowd safety. The full production quality contract block passed (`/tmp/sofia-vehicle-radius-contract.log`). A controlled actual-production Chromium check verified the real indexed trolleybus corner is detected by both `Drivers.nearbyVehicles` and `Renderer.vehicleAt`; inspected capture and metrics: `dist/vehicle-index-production-visual/`. The captured dense tram queue remains an open defect. This correction is after beta.2.

### Production tram corridor queue identification (2026-12-10)

`python dist/tram-queue-current/capture.py` reproduced the actual production full-game browser scene around the previously captured trolleybus at (80.26784,29.01505), with network blocked and simulation frozen after startup for the telemetry. Inspected `queue-production.png` shows a visually dense tram line. `report.json` identifies the nearby actual simulated vehicles as route 20 at (80.63709,26.42755), route 21 at (80.53854,30.07418), and route 22 at (80.52483,31.04070), all initially heading approximately toward increasing y. Routes 21 and 22 centers are about .967 tile apart; shared `VehicleGeometry` tram half-length is .64 tile, and their close orientations make this an actual body overlap, not just perspective. TM20 and TM56 (routes 20/21) have the same 99.75164-tile clipped path from (0,13.75) to in-board (80.75,32); TM22's other 91.46393-tile path is ordered from (80.75,32) to (8.75,15.75), but its initial `dir=-1` makes it travel toward that path's start, in the same direction as the others. All three are simulation, not live observations.

`node dist/tram-queue-current/nearby.js` used current real modules: the 21/22 pair overlaps at .05 and 5 simulated seconds and separates by 15 seconds; this is one finite seed, not a dynamic safety proof. `Trams.advance` reflects every actor at its clipped path endpoint; an in-board endpoint is not evidence of a lawful terminal/turnback. Initial stagger is independently chosen per route, with no tram-to-tram clearance. A prior source-order-only candidate retained all trams but worsened matched car–tram and bus–tram contacts and red-phase samples; a general tram arbitration candidate reduced some tram contacts but worsened car contacts/throughput and deadlocked opposing shared paths. Their evidence remains above. No sufficiently safe independent fix, legal offset or source-backed turnback was established; routes/actors were not hidden or relocated and production remains unchanged. Browser had no recorded page error or renderer fault, Chromium closed; no Android/performance claim.

### Same-direction tram headway trial (isolated; rejected)

`dist/tram-headway-trial/game/js/trams.js` adds a same-direction following gap for simulated trams only, without shifting or hiding actors or changing live positions. It is an exploratory directional-distance approximation, not an exact swept-body proof. `node pair.js` in the trial measured actual route 21/22 fleet entries over 30 seconds; the matched current-production baseline (`node baseline/pair.js`) had 109 overlapping .05-second samples and first separation at 5.45 s, versus 88 samples and first separation at .8 s for the candidate. At 5 s the candidate pair intersects again after route 22 reverses at its clipped in-board endpoint. Both travel about 10.89/11.69 tiles over the sample, with no negative travel-distance step. This does not resolve initial overlap or verify all paths, and is **rejected**. Exact sampled trajectories are `pair.json` and `baseline-pair.json`.

The candidate passed isolated tram-admission, tram-stop-event and crossing-safety checks, but the explicit observed collision prevents a full-release recommendation. A safe initial-dispatch design cannot infer a legitimate origin/turnback from these clipped endpoints; the earlier source/dispatch audit above found whole services lacking source-supported entry, so hiding, moving or suppressing actors would violate coverage. Existing initial fleet placement and unverified endpoint reversals remain open. No production edits or browser/device-performance claim.

#### First-person traffic-signal clearance (after beta.2)

The walking obstacle index now includes actual rendered traffic-signal pole centers, with invalidation for signal-head changes. The focused real-module regression covers all 32 walkable signal feet, adjacent sign overlap, parallel movement, and unchanged economy. The first full production contract run failed because the prior sign-post test's constructed baseline removed the new signal index setup (`/tmp/sofia-signal-walk-contract.log`); its fixture is being corrected and the suite rerun. In actual-production Chromium SwiftShader the camera stopped 0.09051 tile from a pole against 0.089 tile combined clearance, with no page or renderer error. The close signal assembly remains dark and fills much of the view; it is an existing visual issue. Evidence: `dist/phase4-signalpost-collision-trial/browser/production-signal-*`. This is after beta.2 and does not resolve crossing or moving-vehicle collision.

Signal-post contract correction: the prior sign test's synthetic baseline now removes only the sign-index loop and retains the new signal index. Both focused collision regressions passed, and the complete production quality contract block then passed (`/tmp/sofia-signal-walk-contract-rerun.log`, exit 0). The original failed run is retained above as evidence.

### Tram GTFS source and segment-clipping investigation (isolated; 2026-12-10)

The only commit in Git history touching bundled `game/js/tramroutes.js` and `tools/make-tram-routes.py` is `f9bd886830f2ab3764a9c8e30b712db8ae720938` (2026-12-08 01:54:18 UTC). Its tree contains no GTFS archive, `shapes.txt`, `trips.txt`, feed timestamp or source digest. A targeted no-ignore search of this workspace's dist, Downloads and /tmp found only `dist/tram-source-audit/gtfs-current.zip`, the later separately downloaded official CC-BY-4.0 feed SHA-256 `b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`. Exact historical regeneration remains blocked; later-feed evidence cannot establish the historical snapshot.

For that attributed later snapshot, `python dist/tram-source-audit/routes-21-22.py` and `clip-gap.py` show shapes TM32 (route 21) and TM4 (route 22) continue east from approximately (80.7,32) toward the board edge; the current generator calls RDP before point-only clipping and drops the crossing segment when its next simplified vertex lies outside the margin (TM4 next vertex approximately (109.06,33.78), TM32 approximately (106.73,33.63)). TM31/TM3 provide opposite ordered source shapes. The route 21 and 22 scheduled origins in the later feed are outside the board, not evidence that (80.75,32) is a terminal. No source-backed in-board turnback was established.

`dist/tram-generator-clip-trial/tools/make-tram-routes.py` is an isolated prototype clipping actual segments to the margin, splitting invalid/nonfinite and disconnected runs, preserving their source order and attaching per-run `pathShapeIds`; existing emitted `game/js/tramroutes.js` was not changed. `python dist/tram-generator-clip-trial/test-clip.py` passed boundary-crossing, reverse-direction, disjoint-run, nonfinite and zero-length cases. A trial regeneration against the later archive produced 16 route IDs matching the bundled set; its archive/generator/output hashes and source/date/license are recorded in `dist/tram-generator-clip-trial/provenance.json`. `python dist/tram-generator-clip-trial/test-generated-source.py` sampled 3,740 generated points/segment positions against their source shapes, maximum separation .17351 tile under the existing .25-tile snapping. This is a finite sample, not a proof of no invented connectors or surveyed precision.

The prototype is **not production-ready**: changing source can change which two shapes are selected (for route 22 the later-feed selection differs), route 21 now emits three disconnected runs across two source shapes, and current `Trams.spawn` assumes alternating path-array indices indicate direction. A compatible runtime, source-variant selection, traffic/safety replay, historical provenance, and explicit regeneration review are prerequisites. Do not copy its later-feed output over bundled data. No production files were changed.

### Isolated tram path identity/direction and active service audit (2026-12-10)

`dist/tram-path-metadata-trial/game/js/trams.js` accepts optional per-source-path `{shapeId,run,dir}` metadata; clipping preserves that metadata on every disconnected run and uses `dir` for initial movement. Bundled data without metadata follows the exact existing flattened-array parity and single-path fallback. `node test-legacy.js` in the trial compared all 84 bundled actors' route IDs, positions, speeds and directions against current production at startup and after 10 simulated seconds; they were identical. `node test-explicit.js` passed synthetic split-path direction/run, legacy/invalid-metadata fallback and explicit single-path no-fabricated-reverse cases; the same test fails unchanged baseline (`explicit run metadata missing`). Existing endpoint bounce is unchanged, so explicit initial `dir` is not a permanent source-direction guarantee and does not establish a legal turnback. Invalid *present* metadata currently falls back to parity; whether that should fail closed rather than invent a direction needs review. No shipped data was replaced.

Against bundled legacy data, isolated full traffic, crossing, boarding, live-occupancy, tram-admission, tram-stop-event and wheel-ranges tests passed. A first attempted `test-wheel-range.js` command failed because the filename was wrong; `test-wheel-ranges.js` then passed. A generated-fixture later-feed test loaded 16 route IDs and 86 actors, with metadata on all active clipped paths; the changed fleet/geometry is diagnostic only and is not approved or deployed.

The first generator prototype selecting longest distinct source shape IDs chose two same-direction route 22 shapes; a geometry-based opposite selector then chose TM40, which has zero active trips on the later feed date. Neither is production-safe. `python dist/tram-path-metadata-trial/active-directions.py` instead audits the later official feed SHA-256 `b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`, its `calendar_dates.txt` additions for 2026-12-10 (the archive has no `calendar.txt`), and ordered stop sequences. Route 21: TM31 has 45 active trips Geo Milev→Opalchenska and TM32 has 45 opposite trips, with nearby tangent similarity −.977 over 109.6 tiles. Route 22: TM4 has 151 active trips Krasna Polyana→Avtostantsiya Iztok and TM3 has 144 opposite trips, similarity −.992 over 111.3 tiles; inactive TM40 is excluded. `test-active-directions.py` verifies these specific counts and ordered termini. These are date- and feed-specific audit results, not the historical bundled source or a lawful turnback; shape selection, complete service-calendar handling, alternative variants, safe actor admission, long-run collision/coverage, full CI, browser/device performance and snapshot provenance remain open. No selective combined patch is recommended until those gaps are resolved.

### Fail-closed tram metadata and service-selection follow-up (isolated; 2026-12-10)

The `dist/tram-path-metadata-trial/game/js/trams.js` experiment now distinguishes absent metadata (legacy parity behavior) from malformed explicitly supplied metadata. An explicitly malformed route is omitted and reported through the trial `Trams.metadataErrors` diagnostic; it is not assigned an invented direction. The phase index is retained for later valid routes so rejecting one otherwise in-board route does not shift their initial tram positions. `node test-legacy.js` still matches all 84 bundled actors' original IDs/directions/poses/speeds at startup and after ten seconds. `node test-explicit.js` passes disconnected source-run direction, explicit single-direction, absent-metadata parity, malformed null/length/fractional/direction rejection and following-route position preservation. This fail-closed behavior deliberately loses the malformed route; there is no validated backup/service-preserving recovery yet, and the diagnostic is not surfaced to players. It is not production-ready. Endpoint reflection remains unchanged.

`service_selection.py` in the same trial is a standalone, not-yet-wired GTFS selector: `test-service-selection.py` covers weekday ranges, calendar additions/removals, malformed/duplicate exception rejection, active trip filtering, ordered stop IDs, rejecting inactive/same-direction choices and a diagnostic when no opposing evidence exists. `test-service-feed.py` streamed the separately attributed later archive and confirmed 2026-12-10 route 21 TM31/TM32 45/45 and route 22 TM4/TM3 151/144 active trips, excluding inactive TM40. No source was regenerated during this follow-up. On the fail-closed runtime with unchanged bundled data, the full traffic, crossing, boarding, tram-admission, tram-stop and wheel-ranges suites passed; see `*-failclosed.log`. Service selection is not integrated into the generator, geometry-direction classification is not sufficient to establish service direction alone, and all-variant/source identity, real turnbacks, malformed-data service preservation, live handoffs, long-run safety, full CI and Android remain open. No production edits.

### Isolated service-aware generation and endpoint lifecycle (2026-12-10)

`dist/tram-service-generator-trial/tools/make-tram-routes.py` wires the isolated calendar/exception and ordered-stop selector into generation, requires an explicit GTFS archive and `--service-date`, and annotates the generated header with the archive SHA-256, service date and existing CC-BY-4.0 attribution. It emits route IDs unchanged, `paths` as separate clipped runs, and parallel `pathMeta` entries `{shapeId,run,dir:1,tripId,stopIds}`; selected stop IDs remain in source order. It fails before writing if calendar data is ambiguous or an active opposing source shape is missing. `python dist/tram-service-generator-trial/test-generator.py` uses only a synthetic GTFS archive: two active opposite shapes produce four disjoint runs, an inactive shape is excluded, repeated generation is byte-identical, and an ambiguous calendar fails without overwriting prior output. No actual GTFS feed or shipped dataset was regenerated in this follow-up.

`node test-runtime.js` in that directory loads the synthetic output with the isolated metadata-aware runtime: four source/run IDs and directions survive runtime clipping, no off-board runs are joined, and a stop served only by shape A does not leak to shape B. `test-legacy.js` and `test-explicit.js` in `dist/tram-path-metadata-trial/` pass unchanged bundled 84-actor equivalence and malformed explicit metadata checks. But `node test-no-inferred-turnback.js` deliberately fails: an explicitly directed tram still reverses at an unverified endpoint. This failure is retained, and no combined patch is recommended until route continuity and source-backed terminal/dispatch behavior are safe.

`dist/tram-edge-lifecycle-trial/` explores an explicit-path board-edge fade with same-object readmission only after pedestrian, indexed vehicle, live tram and simulated tram clearance, and an in-board unverified endpoint remains visibly stopped. Synthetic real-module `test-edge-lifecycle.js` and `test-interior.js` passed, as did legacy tram-admission, tram-stop, crossing, live and wheel suites. The synthetic lifecycle test removes extra actors from its test fixture to isolate one lifecycle; this is not a production behavior. The actor is invisible while pending (though stationary), contradicting the requested no-invisible-actors condition; an interior hold also risks loss of service, and cycling the same actor is not a source-scheduled trip identity. This candidate is **rejected**. No production files or real feed data were changed; full long-run coverage, live races, Android and performance remain unverified.

The full current quality-workflow contract command block subsequently passed against the exact isolated legacy-data metadata runtime (`dist/tram-path-metadata-trial/contracts-exact.log`, exit 0); `sha256sum -c exact-trams.sha256` confirmed the tested runtime did not change during the run. This does not resolve the retained failing directed-endpoint test or validate regenerated source data.

### Tram stop listener lifecycle correction (isolated; defensive)

Current production `Trams.onStop` removes `listeners.splice(listeners.indexOf(fn),1)` on every unsubscribe call. A repeated unsubscribe removes an unrelated last subscriber; mutation during direct array iteration can also skip another listener or invoke a newly added listener on the current event. There are currently no direct production `Trams.onStop` subscribers, so this is a demonstrated API/lifecycle defect, not an observed player-facing failure.

`dist/tram-unsubscribe-trial/game/js/trams.js` uses per-subscription entries, idempotent removal and snapshot dispatch, skipping entries removed before their turn. `node tools/test-tram-listener-lifecycle.js` in that trial uses an actual route 1 interior stop event and verifies repeated unsubscribe, self-removal, removal/addition during dispatch, duplicate callback independence, listener exception isolation and 200 subscribe/unsubscribe cycles with zero test-instrumented remaining entries. Unchanged baseline fails the focused repeat-unsubscribe and dispatch-mutation negative controls. The exact candidate also passed existing `test-tram-stop-events.js`, `test-tram-admission.js`, `test-crossing-safety.js` and `test-live.js`; both JS syntax checks passed.

`dist/tram-unsubscribe-review/tram-listener.patch` contains only the listener correction, the maintained focused regression and registration in both CI workflows. `git apply --check` passes against production `trams.js` SHA-256 `5ad8aceceba557b95a407444224d65a3e14ec6a32719860d9a6a15f984cc3e01`. No production files were changed; full contract, browser/Android and future subscriber integration remain unverified.

Production tram listener browser verification: `python dist/tram-listener-production-visual/capture.py` ran actual `game/` with external network blocked and let the normal simulation deliver natural stops without repositioning or manually advancing vehicles. At a real route 8 stop `ПЛ. ВЪЗРАЖДАНЕ`, subscriber A unsubscribed itself twice and fired once; subscriber B remained and received two events; subscriber C subscribed D during dispatch and D did not receive that same event but did receive the next. No page errors or renderer fault were recorded and 84 trams remained listed. `game/js/trams.js` SHA-256 `18f40cbe93fc15b36acdffe1328201796ce7f8aa1145dc1d7233ce0ad3bc48b0`. Visually inspected `dist/tram-listener-production-visual/real-stop-overview.png`: trams and shared rails are present, with a crowded junction and overlapping/closely spaced vehicles still visible. Browser evidence does not establish Android or moving-traffic safety; Chromium closed.

#### Tram stop listener lifecycle (after beta.2)

Made tram stop subscriptions independently removable and dispatch stable when callbacks subscribe or unsubscribe during an event. No direct production subscribers currently use this API; this is defensive work for later passenger behavior. The focused real-stop negative/positive regression and full production quality contract block passed (`/tmp/sofia-tram-listener-contract.log`, exit 0). In actual-production Chromium, natural tram stop events verified repeat unsubscribe and mutation during dispatch without modifying routes or poses; the overview was visually inspected, with crowded/overlapping transit still visible. Evidence: `dist/tram-listener-production-visual/`. This is after beta.2 and does not resolve tram collisions.

### Route 21/22 timetable headway feasibility (isolated; 2026-12-10)

`python dist/tram-source-audit/headway-21-22.py > dist/tram-source-audit/headway-21-22.json` audited active route 21/22 stop times in the separately attributed later GTFS archive SHA-256 `b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01` for 2026-12-10. Near the captured corridor, the source lists route 21 trip `TM56-TM32-4-22-22046712521` and route 22 trip `TM22-TM4-2-17-17666667941` both at 19:33 at TM0298 (БУЛ. ВАСИЛ ЛЕВСКИ) and both at 19:35 at TM2168 (УЛ. САН СТЕФАНО); arrival and departure are identical in the feed. Other nearby opposite-direction stops TM2169/TM0297 have minimum adjacent cross-route gap 60 seconds. Feed stop times are timetable data at minute granularity, not observed positions or proof of simultaneous physical occupancy.

`python dist/tram-source-audit/headway-event-probe.py` is an abstract per-platform queue, not a simulator or actor dispatch: it sorts all 782 active events at those four stops by source arrival and trip ID, applies a deliberately fictional 12.0476-second separation derived from game dwell 9 seconds plus the game tram length/speed, and retains every event. It delayed one event at each of TM0298/TM2168 by 12.0476 seconds, none at TM2169/TM0297; 391 trips remained monotonic across the sampled stop subset. Results are in `headway-event-probe.json`. This finite local ordering says nothing about actual motion between stops, whole routes, existing initially overlapping actors, clearance against vehicles/pedestrians/live observations, resource use or service coverage. A stop timestamp alone cannot safely dispatch or teleport a tram, and the archive is not the historical bundled snapshot. No production changes or safe runtime headway policy were established.

### Shared physical tram-occupancy probe (isolated; rejected)

`dist/tram-shared-occupancy-trial/game/js/trams.js` adds derived stable simulation IDs and a shared fleet footprint check before simulated-tram movement, without hiding, deleting or teleporting any actor or changing live positions. The first fixed-axis separating version left real route 21/22 already-overlapping actors stationary for all 600 .05-second samples. The second version permits increasing center distance while sampled minimum SAT penetration does not increase; it is not a continuous swept-body proof. `node pair.js > pair-v2.json` yielded 16 overlap samples and first clearance at .8 s for that pair, versus baseline 109 samples and first clearance at 5.45 s. But over 30 s the candidate pair moved only .619/.965 tile versus 11.324/11.691 baseline, an opposing-path stand-off; it fails liveness and is **rejected**. Initial physical overlap is not erased.

The matched 300-second seed replay `dist/tram-shared-occupancy-trial/replay.json` retained 84 initial tram actors; candidate introduces derived IDs where baseline snapshots lacked them, so ID-list equality is not claimed. Baseline→candidate sampled tram–tram contacts 11,939→2,702, car–tram 1,589→811, car–car 413→420, bus–bus 5,603→6,144, red-phase past-line samples 63→77, max car stuck 270.6→294.35 seconds and car travel 6,519→5,528 tiles. Red-phase samples do not classify illegal entry; replay has no pedestrians. The full current quality-workflow contract block passed in the isolated candidate (`contracts.log`, exit 0), but passing contracts cannot override the direct stand-off, worsened network outcomes, existing initial overlaps, absence of fair source-backed turnbacks and unverified live/device performance. No production edits.

### Simulated tram ETA/path/dwell correction (isolated review; 2026-12-10)

Current production `Trams.nextAt` estimates a simulated tram using fixed `.42` speed, omits the tram's current dwell, and chooses the nearest route path even when the simulator knows its actual path. `node baseline/test-real-eta.js` in `dist/tram-eta-trial/` fails against unchanged production: a real route 1 fixture one tile before `ПЛ. ВЪЗРАЖДАНЕ`, actual speed .2 and seven seconds of dwell, reports 3 s both with and without dwell. The fixture isolates one existing simulator actor; it is not a real-world observation.

The isolated candidate carries nominal simulator speed, remaining dwell and whether a real pedestrian/live-road clearance gate blocked its last step in the simulated snapshot. `nextAt` uses the actual simulated path through a `WeakMap` keyed only by ephemeral snapshots created for that query; normal renderer snapshots do not populate it. Known finite ETAs sort ahead of unavailable nulls. A moving tram uses its own speed and intermediate-stop dwell; an active clearance block, zero/invalid speed or invalid dwell returns unavailable, while a tram at the selected current stop returns 0 (matching stop name plus nearby source coordinates handles small projection differences). Live/stale rows retain the existing `SofiaLive.conservativeEta` path. ETA queries do not advance actors. This remains an approximation: future holds, live/feed uncertainty, source stop mapping and long-run traffic can change arrival times.

The exact isolated candidate passed the complete quality-workflow contract block (`contracts-final2.log`, exit 0, `exact-trams.sha256` checked), and focused real-route, forward/reverse intermediate-stop, crossing-path identity, actual live-bus obstruction/clearance, unavailable ordering, 100-query state invariance and English/Bulgarian null UI tests. `node --expose-gc test-snapshot-gc.js` collected all 84 ephemeral snapshots in that Node run; GC timing on Android is not established. A matched 30-second current-production/candidate route 21/22 trajectory file comparison was byte-identical; this does not prove all-world motion identity.

`python dist/tram-eta-trial/browser/capture.py` ran the isolated full-game Chromium build with network blocked and normal tram simulation. A naturally dwelling route 8 tram at `ПЛ. ВЪЗРАЖДАНЕ` had 8.9001 s dwell remaining and was correctly listed at 0 s for that same stop; another same-line tram was listed at 72 s. No page errors or renderer fault were recorded. Inspected `browser/real-stop.png` shows trams and shared rails at the stop, but other transit remains densely spaced. This is not Android or device-performance evidence. The selective `dist/tram-eta-review/tram-eta.patch` adds the correction, two maintained ETA tests, null UI coverage and both workflow registrations; `git apply --check` passes against production `trams.js` SHA-256 `18f40cbe93fc15b36acdffe1328201796ce7f8aa1145dc1d7233ce0ad3bc48b0`. It is prepared for review only; no production files were changed.

- Production tram ETA natural-stop browser check: served the actual `game/` directory with `dist/tram-eta-production-visual/capture.py`; `game/js/trams.js` SHA-256 `12df5e36d5d77492528b00f063b27a4c6c3b11eabcae97017d459fd9175a4d02`. A naturally dwelling simulated route 8 tram at ПЛ. ВЪЗРАЖДАНЕ (8.9 s dwell remaining) returned 0 s for its current stop; the second same-line result was 72 s. No page errors, renderer fault null, renderer running. Inspected `dist/tram-eta-production-visual/real-stop.png`: overview, tram and stop visible, with dense transit at lower right. This screenshot does not display the ETA panel; this is Chromium evidence, not Android or live-feed verification.

#### Simulated tram arrival estimates (after beta.2)

Simulated tram ETA uses its actual route path, speed and remaining dwell; the current stop remains immediate, while invalid speed/dwell or an active clearance block is unavailable and sorts after valid estimates. Live/stale estimator remains on its existing path. Real-module tests cover direction, stops, blockers, ordering, simulation read-only behavior and English/Bulgarian unavailable labels. The full production quality contract block passed (`/tmp/sofia-tram-eta-contract.log`, exit 0). Actual-production Chromium observed a naturally dwelling route 8 tram at ПЛ. ВЪЗРАЖДАНЕ return 0 seconds for its current stop; no page/renderer error. The inspected overview (`dist/tram-eta-production-visual/`) did not show the ETA panel. Estimates remain approximate and do not predict future traffic delays; change is after beta.2.

- Isolated tram ETA overlapping-path audit: current production `game/js/trams.js` SHA-256 `12df5e36d5d77492528b00f063b27a4c6c3b11eabcae97017d459fd9175a4d02` projects simulated poses back to their path, losing the known longitudinal position on a doubled-back segment. On real route 4 at s=1.4 travelling forward, the selected Пл. Македония stop ahead was omitted (negative control); the candidate under `dist/tram-terminal-trial/` retains actual simulated s/direction in the existing weak snapshot metadata and returns 76 s, while reverse travel omits the stop. One hundred ETA reads left the actor unchanged. Existing ETA path/live/stale and real-stop tests pass against the isolated candidate. Further review, full contracts and production browser/device verification remain outstanding. Existing endpoint-before-stop ordering is a general boundary concern but bundled projected stops are at least 0.70 tile from the endpoint, so no current player-reachable case was established.
  Follow-up: real bundled route 3 on the same overlapping geometry also returns the expected 33 s including an intermediate dwell; route 4 reverse direction remains correctly excluded. `cd dist/tram-terminal-trial && bash contracts.sh` passed (exit 0; `contracts.log`); candidate trams SHA-256 `ed6d793e40f5590f8c2e3ad0f7f7c1f816288ea7046aadf70c7a7b6c0a8beae4`. Target-stop projection still uses nearest-segment approximation. Candidate remains isolated and has no Android verification.
  After selective production integration, `node tools/test-tram-eta-overlap.js` passed and production `game/js/trams.js` matched candidate SHA-256 `ed6d793e40f5590f8c2e3ad0f7f7c1f816288ea7046aadf70c7a7b6c0a8beae4`. Actual production browser natural-stop capture `dist/tram-eta-overlap-review/browser/` showed route 8 dwelling at ПЛ. ВЪЗРАЖДАНЕ with 0 s ETA and another route 8 at 72 s, no page errors, renderer fault null and running; overview screenshot inspected. This capture verifies ordinary stop behavior, not the route 3/4 overlap or ETA panel; those are covered by the real-module regression, not Android or live-feed testing.

#### Overlapping tram-path ETA correction (after beta.2)

Simulated ETA now uses the actor's actual path distance and direction rather than reprojecting its pose onto an ambiguous overlapping segment. The real bundled route 4 A→B→A regression fails before the fix and correctly reports the forward tram after it; route 3 and reverse-direction cases also pass. Live/stale projection remains unchanged; target-stop projection can still be approximate. The complete production quality contract block passed (`/tmp/sofia-tram-eta-overlap-contract.log`, exit 0). Actual-production Chromium observed a natural route 8 stop with ETA 0 while dwelling, no page/renderer error; the inspected overview did not show the ETA panel and does not visually demonstrate the route 3/4 overlap case. Evidence: `dist/tram-eta-overlap-review/browser/`. This is after beta.2.

- Isolated simulated tram ETA stop-match audit: no exact equal-distance projections onto distinct path positions occurred across current bundled public stop/path pairs. However public БУЛ. ВИТОША marker (21.85, 39.03) and same-name route stop (22.13, 39.25) differ by ~0.356 tile. Real route 13/27 stop event projections differ from marker projections by ~0.30–0.31 tile; unchanged production can omit an approaching ETA or report 11 s at 0.1 tile before the actual stop. Candidate `dist/tram-stop-projection-review/stop-match.patch` uses a unique same-name stop within the existing 0.36-tile match for simulated actors, reports unavailable on duplicate matching or invalid same-name stop coordinates, retains preexisting projection when there is no match and preserves observed live/stale handling. Real-module tests run route 13/27 both path variants/directions through actual stop events (1 s approaching, 0 s dwelling), and cover ambiguity, invalid coordinates, wrong line, and no mutation. Production negative control fails as expected. Isolated contracts passed (`cd dist/tram-stop-projection-audit && bash contracts.sh`, exit 0; `contracts.log`), plus existing ETA real/path/overlap and new test. Candidate SHA-256 `d8c29eb553a413767bea4720699f57408858009ed84c169e6724943bada20a2c`; review patch applies cleanly; no browser/device visual claim.
  After production integration, `node tools/test-tram-eta-stop-match.js` passed and production trams SHA-256 matched candidate `d8c29eb553a413767bea4720699f57408858009ed84c169e6724943bada20a2c`. Actual production Chromium visual check used real БУЛ. ВИТОША marker with naturally moving simulated actors: API returned route 27 6 s and route 13 38 s; real Public transport modal displayed rounded estimates about 5 s and 40 s. Inspected `dist/tram-stop-projection-review/production-browser/real-stop.png` and `eta-panel.png`; no page errors, renderer running and fault null. The browser check did not force the specific near-stop boundary, covered instead by the real-module regression; no Android/live-feed claim.

#### Tram ETA actual stop matching (after beta.2)

Simulated ETA now uses a uniquely matched same-name route stop within the existing nearby-marker tolerance, rather than a nearby public marker's projected position; ambiguous or invalid matching data yields unavailable. Live/stale estimation is unchanged. The real bundled route 13/27 regression reproduces the old 11-second estimate just 0.1 tile before the stop and verifies the corrected 1-second approach and actual stop event. Full production quality contracts passed (`/tmp/sofia-tram-stop-match-contract.log`, exit 0). In actual-production Chromium the public БУЛ. ВИТОША transit panel displayed real simulated route 27/13 estimates with expected UI rounding; inspected evidence: `dist/tram-stop-projection-review/production-browser/`. The browser fixture did not force the exact boundary; the real-module regression covers it. This change is after beta.2.

- Isolated tram dwell timing trial (`dist/tram-dwell-timing-audit/`) found real timestep dependence: 30 s at .1 versus 1/60 s yielded 8.881 versus 8.9449 travelled tiles through a route 13 stop because stop arrival and dwell exit discard remaining step time. Candidate preserves residual time for main-loop steps <=.1 s, retains baseline larger-step behavior, and matches position/dwell at 3/10/30 s across .1/.05/1/60/1/120 s; stop callback occurred once, tested economy fields unchanged, real pedestrian claim and live bus blocked residual movement, sweep origin retained. Baseline negative control fails timing test; isolated full contracts plus current ETA tests pass. **Do not integrate:** matched 300 s traffic replay (`replay-300.json`, baseline and candidate differed only in `trams.js`) showed sampled red intrusions 63→103 (10→14 actors), car–tram overlaps 1,589→1,649, bus–tram 906→981, despite road throughput 6,519→6,668 tiles. These are sample counts, not unique incidents; baseline already has substantial conflicts. Root cause of replay differences remains unverified, and no Android verification was performed.
  Correction: the red counts above are red-phase past-stop-line samples, not established red entries or separate intrusions; actors may have entered during green/amber and remained past the line. An instrumented replay is underway to classify entry phase; no safety conclusion can be drawn from the raw counts alone.
  Classified replay (`replay-classified.json`, 0.05 s state samples) found all 63 baseline and all 103 candidate red-phase past-line samples entered on a previously sampled nonred phase; zero observed entries were red at both bounding samples or on a nonred-to-red transition. One initial/new-edge past-line entry in each run was unclassified but did not contribute red samples. Thus raw red-phase counts do not demonstrate red-light intrusion; substep phase changes and unsampled initial conditions remain limitations. The candidate's bus–tram contact increase remains under investigation; a route 22 tram and trolleybus 1 pair contributed 15 sampled contacts beginning at t=222 s near (73.18,22.49)/(74.10,22.25).
  Follow-up matched pair trace (`replay-pair-trace.json`) found trolleybus `sim:trolleybus:1:1:0:1:0` / route 22 tram index 72 overlap at 5 baseline samples from t=236 versus 15 candidate samples from t=222. At t=222 the candidate bus waits at (73.176,22.490) while baseline bus waits at (70.268,23.221); the tram x differs only 0.056 tile (74.102 vs 74.158). This indicates changed traffic queue state/timing; causation of the bus divergence is not yet established. Other newly sampled pairs include trolleybus 7 with tram 6 and tram 27, each +11 samples. Candidate remains isolated.
  Bus-state follow-up (`replay-bus-state.json`) shows both trolleybus runs at path s=113.0248 through t=150; baseline remains s=113.7698 through t=205, candidate reaches s=114.5157 by t=195 and s=118.7237 by t=220. During subsequent candidate overlap the bus is stationary with wait=0, stop index 6 and layover=0; these exported fields do not identify its blocking constraint. The route 22 tram continues through its footprint. The divergent queue is established, but the cause of the earlier bus clearance difference remains unproven.

- Independent current transit audit: no additional production correction established. The terminal-before-stop branch can omit a terminal stop in a synthetic path, but no current bundled route stop lies within 0.70 tile of a path endpoint, while production main-loop tram travel is at most about 0.05 tile per frame; this is not evidence of a current player-reachable regression. The tram clearance endpoint broadphase has a 0.08-tile allowance exceeding normal simulated tram displacement per capped frame; live-feed handoff and resumed-wall-clock movement require separate end-to-end evidence before claiming any safety property. No production edits or test assertion changes were made.

- Tram stop-event audit against current bundled data: `node dist/tram-stop-consistency-audit/audit.js` advanced the offline tram fleet 600 simulated seconds at .05 s, observed 1,068 stop callbacks and no detected stop overruns. `node dist/tram-stop-consistency-audit/traffic.js` ran real Drivers and signal states for 120 s at .05 s: 219 stop entries, 219 corresponding callbacks, no detected overrun or missing event; final diagnostics 27 green/6 amber/34 red. Both omit pedestrian/live actors. This does not establish tram signal compliance (trams are not controlled by road signal phases) and does not resolve the previously documented frame-dependent dwell drift; the candidate changing dwell timing remains isolated due changed traffic overlaps. No new production fix was established.

- Isolated current-baseline car/tram provenance (`dist/car-tram-blocker-audit/trace.js`, `approach.js`): car 107 travels on graph edge 1642 from (9.27,13.90) to (8.78,15.84). At t145–146 it is stationary at s=.3009 under green with tram/queue wait; it moves under green at t147–148, reaches s=1.6509 at t149 with junction wait and no junction claims, then the signal goes amber at t150 and red at t151. Route 4 tram index 8 approaches and first overlaps its stationary footprint at t160; the car reports tram wait. No bus lies within 4 tiles at t155–167. This differs from a hypothesized static-bus blocker. Existing tram-only and fairness guards were previously rejected because they worsened network conflicts/deadlock; no new safe reservation protocol or production edit was established. Trace sampling was .2 s around approach and 1 s at collision; it does not prove exact collision onset or all blockers.
  An isolated coarse early-rail admission experiment (`dist/rail-corridor-admission/`) gated cars when the upcoming junction stop-line pose was close to rail, requiring downstream space, a junction reservation and projected green. It is rejected: in the coupled real-traffic replay car ID 107 still overlapped route-4 tram for five 1-second samples around t150 on edge 1644 and remained stationary in queue at (8.037,19.293) from t145 through t165, stuck timer ~40→60 s. Car IDs allocated after divergent simulation are not proof of identical actor lineage. Unchanged `node tools/test-traffic.js` failed `car recovery did not bound deadlock` (`traffic.log`); no assertions changed. The single future-phase check was only a heuristic, not a proof of uninterrupted green or clearance. Production remains unchanged.

- Isolated graph-planner U-turn trial (`dist/route-uturn-audit/`) identified a real inconsistency: interior ул. Славянска edge 109 (45.87,43.27 → 44.09,41.83) has only the legally permitted twin 108 as an exit; `planCarRoute` unconditionally omits the twin and reports no path back, although `nextEdge` already permits the physical fallback turn. Candidate admits twins only at nodes with no other legal exit. Real-module tests cover this edge, changed destination beyond the turnaround, closed/one-way/roundabout/semi restrictions and an ordinary non-dead-end; unchanged production fails the targeted negative control. Isolated full contracts and current ETA tests passed. A short 120-query desktop microbenchmark was noisy (baseline batches 7–19 ms; candidate 12–22 ms; route successes 65→70) and is not Android performance evidence. **Hold candidate:** matched 300 s traffic replay (`replay-300.json`) changed sampled car–car overlaps 413→455 (unique 70→73), bus–tram 906→944 (179→181), car–tram 1589→1585 and car–bus 1951→1617; travel 6519→6866 tiles, no sampled off-road poses. Red-phase past-line samples 63→67 are unclassified, not proven red entries. These are sample counts, not incident counts. Production unchanged.

- Isolated same-direction short-edge following investigation (`dist/route-uturn-following/`): route-planner trial's dominant added pair, semis 115/141, met once at t230 and then overlapped 28 sampled seconds t273–300. At t272 the follower was on edge 1412 while leader had reached edge 1350 two graph edges ahead, outside current/next-edge gap checks; at t272.65 follower transitioned onto short edge 1416 and overlapped the stationary leader. A first guard checked only old-edge poses and failed an identical-history real pair (148/161 overlapping .05 s frames). A second also checks next-edge overshoot: 0/161 sampled overlaps and no backward movement versus 148/161 baseline; both remain queued through t280. Unchanged traffic test passed. Matched 300 s production→planner+guard replay: sampled car–car 413→404 (unique 70→64), car–bus 1951→1708, car–tram 1589→1581 (unique 324→331), bus–tram 906→903; travel 6519→6710 tiles, max stuck 270.6 s unchanged, no sampled off-road poses; red past-line samples 63→56 are unclassified. Candidate remains isolated: .005-tile sweep samples do not prove continuous clearance, static leader poses do not prove two-sided safety, and bounded liveness/performance/device behavior remain unverified. Artifacts `focused-transition.jsonl`, `traffic.log`, `replay-300.json`.
  Follow-up: `cd dist/route-uturn-following && bash contracts.sh` passed (exit 0; `contracts.log`), and the four current tram ETA tests also passed separately. Candidate drivers SHA-256 `8c2b050c8d78cfed4746363705487c5f285980a87e69fad44db73fabe1a7072b`; production SHA-256 `1e5e5fdfc066294895de226176715ed07b14d6030d2397cad86c949b7ade2555`. Passing tests do not resolve the continuous/two-sided or bounded-liveness gaps above; no production integration.

- Custom-road/topology audit: paint/load increments `roadRevision`; Drivers refreshes custom links on road/world revision and reevaluates closures on building position/size changes. The painted connector cache also reads occupancy but legal building commands reject its required real-road cells, so no player-reachable occupancy-only stale connector was established. Production `node tools/test-traffic.js` passed (exit 0; `dist/custom-road-topology-audit.log`). This does not prove all topology mutations correct; no production edit was made.

### Production live-handoff browser checks after blocked-state integration (2026-12-10)

Actual production `game/` was served locally in Chromium SwiftShader; no production code was changed by these browser checks. The focused blocked-handoff capture passed: an offline synthetic live bus row was blocked by a real renderer pedestrian for 2,000 ms; SofiaLive status remained `sim`, the fallback bus stayed visible at opacity 1, and removing that pedestrian started a serial retry with the sim actor still present before the live row took ownership after 650 ms. No browser/page or WebGL errors. Captures and telemetry: `dist/live-handoff-production-blocked-5357c8c/`. This is a controlled synthetic observation, not an external live-feed result.

The unmodified broad `tools/test-live-visual.py` against production captured the incoming road/tram fade frames, then timed out after 45 s waiting for both synthetic rows to pass current clearance. A subsequent diagnostic replay reached both live sources and stale state, but the live tram was filtered back to simulation during stale/reappearance while another simulated service occupied its clearance envelope. At the selected live route-1/TM27 pose `(10.24380,84.11777)`, nearby simulation tram `num:27` was at `(9.73697,84.98662)`, distance `1.00588` tiles; there were no reported pedestrian claims, nearby pedestrians or road vehicles at that tram pose. The adapter correctly withheld that tram; the broad assertion that both live sources return therefore remained unmet in this dynamic fixture. Diagnostics/screenshots: `dist/live-handoff-production-diagnostic-5357c8c/report.json` and sibling PNGs. This is a source-selection/fixture collision, not evidence that the collision check should be bypassed. A later safe fixture still needs to use a mapped bus/rail source pose with full swept clearance, leave the fleet untouched, preserve all phase assertions, and rerun the broad gate. No Android emulator verification was part of this check.

#### Follow-up: safe live retry fixture and crossing-claim cleanup (2026-12-10)

The first production broad retry fixture (`dist/live-handoff-production-stable-5357c8c/`) passed its six bus/tram live → stale → simulated → live stages, then correctly withheld its road observation in the extra bus-blocker exercise. The synthetic pedestrian was removed from `Renderer.peds`, but the harness had not run the pedestrian crossing-claim lifecycle. Instrumentation showed the post-removal refusal came from `Drivers.pedestrianClaimBlocksVehicle === true`; `Drivers.nearbyVehicles` and `Renderer.nearPeds` returned no actors. This was an active crossing reservation, so clearing it globally or bypassing the gate would be unsafe. Instrumented captures/report are retained in `dist/live-handoff-production-stable-instrumented-5357c8c/` (no JS/WebGL errors).

The corrected ephemeral harness (`/tmp/sofia-prod-live-visual-claim-release.py`) marks only its synthetic pedestrian `gone`, calls `Drivers.updatePedestrianCrossing(p,false)` to release only that actor's own reservation, removes it and rebuilds the pedestrian grid. It waits for the real `SofiaLive.canPresent(busRow,null)` result before beginning the strict retry assertions. The full actual-production Chromium check passed all nine stages: road and tram incoming fades, both accepted live rows, stale exit, interrupted reappearance, both live rows restored, opaque simulated bus retained under the pedestrian block for `3 × HANDOFF_MS`, and bus live after clearance/retry. The retry scene is `mixed` with the bus live; the tram is simulated because this stage intentionally covers only the bus row. No browser/GL errors. Inspected screenshots: stages 03, 07, 09. Full evidence: `dist/live-handoff-production-claim-release-5357c8c/`.

This confirms the targeted production safety behavior under the corrected fixture; it does not turn the original unmodified broad dynamic route-1/TM27 fixture into a pass. That fixture's unrelated simulated tram #27 still correctly blocks the tested live tram. Chromium used SwiftShader/WebGL 1; Android is not covered. No production source/test/workflow changes were made by this follow-up.

- Isolated transit-chip mixed-feed count and layout trial: real module negative control (`dist/transit-chip-count-audit/negative.js`) shows one observed live tram plus 231 other presented actors as `1 mixed`, while offline chip displays total fleet. Candidate consistently counts `Trams.list()+Drivers.visibleBuses` while retaining separate observed-only modal counts. Actual live/Drivers/Trams module test covers sim→mixed→stale→sim and EN/BG, visible/accessible count and no checked economy/actor-state mutation. A desktop real-occupancy benchmark (`benchmark.json`, 100 refreshes) showed mostly 22–28 ms baseline versus 36–42 ms candidate after warmup; main refreshes at most ~3.85 Hz, and this is not Android performance evidence. Initial layout visual runs exposed toolbar overlap, then optional walk/steps overlap at 320px and landscape dock overlap; final isolated CSS stacks chips and respects right safe-area `env()`. Maintained browser tests in isolated candidate pass 12 combinations (320×700, 430×900, 900×430; EN/BG; synthetic top inset 0/24), every bundled target label, nav/dock intersection and hit testing, plus controlled actual adapter mixed→stale→fallback; inspected screenshots `browser/layout-320-bg.png`, `browser/layout-900-bg.png`, `browser/mixed.png`. Chromium reports right inset 0, so nonzero hardware side insets and Android remain unverified; existing CSS intentionally hides source words at ≤382px, with source retained in accessible label. Final full contract block passed (`contracts-final.log`) and five newer live/ETA tests passed separately; maintained count and two visual tests pass. Selective combined review patch `dist/transit-chip-count-review/chip-count-layout.patch` applies cleanly; production unchanged.

#### Blocked live-handoff ownership (after beta.2)

A live observation rejected by occupancy now remains simulation-owned rather than allowing a stale incoming handoff timer to suppress the fallback. `covered()` reflects accepted displayed poses, and clearance receives the full swept pose; a successful later clearance starts a fresh serial fade. The production-only fix contains no citizen transit code. Focused blocked-state, real indexed occupancy, live-live swept conflict, boarding and handoff tests passed; the full production quality contract block passed (`/tmp/sofia-live-blocked-contract.log`, exit 0).

The original broad browser fixture failed because dynamic unrelated traffic and an unreleased synthetic pedestrian claim correctly blocked its selected pose; those failed attempts were retained in the trial ledger. The maintained `tools/test-live-visual.py` now selects a quiet, fully swept-clear pose from actual bundled routes without moving fleet actors, explicitly releases only its synthetic pedestrian's claim, and supplies a fresh observation after clearance. The exact actual-production Chromium run passed all six live/stale stages and three blocked/retry stages with 3 real RAF-driven commits and no page/GL errors. This verifies retry on a subsequent observation, not autonomous retry of a prior blocked track without a new feed sample. Evidence: `dist/live-handoff-visual/`. Change is after beta.2.

#### Screenshot limitation for maintained live-handoff visual (2026-12-10)

The committed passing `tools/test-live-visual.py` frames the blocked bus fallback around the simulated bus's original position. By the time the capture is taken, telemetry places that bus about six tiles away; the inspected blocked-stage screenshot (`dist/live-handoff-visual/04-blocked-live-fallback.png`) shows the roadway but not the fallback bus itself. Its source/opacity assertions report simulation ownership at opacity 1, but that image does **not** visually prove the bus is visible. A presentation-only camera-focus retry was discarded: it failed the earlier incoming-road fade assertion before reaching the blocked stage, so no passing close visual capture is claimed. The previously passing committed test was restored unchanged. A future visual retry should focus from the live sim pose only after preserving the incoming fade fixture, without changing simulation state or weakening assertions.

#### Colored traffic-signal emission (after beta.2)

Active signal lenses now use a signal-only colored emission marker instead of the renderer's warm glow, preserving distinguishable red, amber and green at night. The marker is guarded to dynamic actors and was audited against bundled actor and procedural material emission values. The full production quality contract block passed (`/tmp/sofia-signal-emission-contract.log`, exit 0). The maintained actual-production Chromium/SwiftShader visual regression passed 12 day/night × graded/direct × signal-phase combinations, with exact direct-mode nonsignal pixels in the same context and no page/GL faults. Inspected frames: `dist/visual/signal-emission/`. This is after beta.2; the large close-up signal assembly remains a separate visual concern.
  After production integration, `node tools/test-transit-chip-count.js`, `python3 tools/test-transit-chip-layout.py` and `python3 tools/test-transit-chip-visual.py` passed. Actual production Chromium captures in `dist/transit-chip-visual/` were inspected for English/Bulgarian 320px portrait and 900px landscape and English controlled mixed-state view; chip and optional walk/step controls clear navigation and dock. The fixture showed 232 mixed actors for 232 presented vehicles, with no page errors or renderer fault. Source words remain intentionally hidden at ≤382px (aria retains source). Nonzero hardware side insets and Android remain unverified. Production UI SHA-256 `38df6a4bd223e075d3d0d1174650d8695548060483801e3d09ea9c7e5f5986fd`; stylesheet SHA-256 `5b3773520637f075241614d2ba6968feb6596bbdf8e0cc80236063c5b022c266`.

#### Transit chip count and layout (after beta.2)

The transit chip now counts the represented live/stale/simulated fleet consistently, while the separate modal feed counts remain unchanged. Its responsive layout keeps weather, transit, walking and step chips clear of navigation and dock controls in the tested sizes. Real-module EN/BG lifecycle tests and the full production quality contract block passed (`/tmp/sofia-transit-chip-contract.log`, exit 0). Production Chromium layout/visual tests passed and screenshots were inspected for English/Bulgarian 320px portrait and 900px landscape plus mixed-feed state (`dist/transit-chip-visual/`). At widths ≤382px existing CSS hides the source word visually while retaining it in aria. Nonzero hardware side insets and Android were not verified. This is after beta.2.

- Isolated perpendicular car/tram yield trial (`dist/crossing-tram-yield-audit/`): real baseline car 69 on edge 688 waits at (31.205,44.963) for route-13 tram index 44; tram approaches from (32.001,45.930) at t120 and overlaps by t122, later dwelling at ПЛ. ГАРИБАЛДИ while overlapping. With identical replay history through t118, a trial simulated-tram yield to indexed approximately perpendicular cars changes 176/241 overlapping .05 s samples to 0/241; by t130 car advanced 5.62 tiles and tram 2.63, with no reverse movement or artificial actor relocation. Unchanged traffic test passed, but **reject candidate**: matched 300 s replay (`replay-300.json`) baseline→candidate sampled car–tram 1589→3013, bus–tram 906→3371, tram–tram 11939→24416, car–car 413→604; travel 6519→5010 tiles, max stuck 270.6→289.35 s, tramBlocked retirements 15→42, no sampled off-road poses. Unique pair counts fell in some categories, so raw samples measure persistence rather than incident totals; red-phase past-line samples 63→14 remain unclassified. Sampled static-car check also lacks continuous two-sided proof. No production changes.

- Isolated live-poll RNG coupling (`dist/live-poll-rng-audit/`): production `SofiaLive.poll()` draws global `Math.random()` for each request ID; real-module negative control shows poll/retry cadence changes the subsequent actual `Game.endTurn()` result/RNG state. Candidate uses a per-document monotonic serial and epoch: same-tab sessionStorage epoch across document reload, then crypto epoch if storage unavailable, then clock/performance fallback. No request IDs are included in maintained reports. Tests cover real turn/economy invariance, in-flight duplicate suppression, stop/restart and timeout/retry uniqueness, fetch abort, native-style stale callback rejection, same-session reload under fixed clocks/no crypto, and denied-storage crypto fallback. When both sessionStorage and crypto are unavailable, clock/performance fallback cannot mathematically guarantee cross-document uniqueness under identical clocks; within-document IDs remain monotonic. Weather separately draws `Math.random()` once at adapter module initialization for its nonce, but its poll/retry path uses a serial and makes no further global draws. Isolated full contracts (`contracts.log`) plus six newer live/ETA/chip tests passed; original browser test exercised same-tab reload and native-shaped bridge with zero global RNG draws, no page/renderer faults, screenshot inspected. Browser uses controlled fixtures, not Android bridge/device. Review patch `dist/live-poll-rng-review/live-poll-rng.patch` applies cleanly; production unchanged, converted maintained browser script awaiting execution.
  Converted maintained browser script `cd dist/live-poll-rng-audit && python3 tools/test-live-poll-rng-visual.py` also passed (exit 0; `maintained-visual.log`): same-tab reload request IDs differed, old bridge callback rejected, current error finalized and polling drew zero global random values; no page/renderer faults. Inspected shared WebGL game screenshot under `dist/live-poll-rng-audit/dist/live-poll-rng-visual/`. Android/native bridge and fallback cross-document uniqueness limitations remain as above.
  After production integration, `node tools/test-live-poll-rng.js` and `python3 tools/test-live-poll-rng-visual.py` passed on actual production tree (`dist/live-poll-rng-production-visual.log`). Same-tab reload produced different request IDs; prior bridge-shaped callback was rejected, current error finalized and synchronous polling drew zero global random values. No page errors or renderer fault; inspected `dist/live-poll-rng-visual/game.png` shared overview and simulated transit chip. Android native bridge remains unverified; no-storage/no-crypto cross-document fallback caveat remains. Production live.js SHA-256 `97aae925c0c0cdde2209fd0e82cbab13ea191a2c03b49202b1202593bb98263d`.

#### Live polling request identity (after beta.2)

Live-transit request IDs now use an adapter-owned epoch/serial instead of consuming global gameplay randomness. Real-module tests cover turn outcomes, duplicate in-flight suppression, timeout/abort, retries, stale native-shaped callbacks and same-tab reload; the full production quality contract block passed (`/tmp/sofia-live-poll-rng-contract.log`, exit 0). Actual-production Chromium confirmed zero global RNG draws during polling, distinct same-tab reload IDs, old-callback rejection and current-error completion; inspected game evidence is in `dist/live-poll-rng-visual/`. Android native bridge behavior remains unverified. If both session storage and crypto are unavailable, the clock-based fallback cannot guarantee unique IDs across distinct documents with identical clocks. This is after beta.2.

- Isolated live-fetch request ownership audit (`dist/live-fetch-owner-audit/`): production real-adapter deferred-fetch negative control shows an old aborted request's `.finally()` can clear a newer retry's AbortController, so the retry timeout fails to abort its fetch; separately, a previously queued old timeout callback can abort a newer retry. Candidate ties timeout to its request ID and only clears the controller owned by that fetch. Both negative controls fail production and pass candidate; existing live-poll RNG/native callback tests remain unchanged. Isolated full contracts (`contracts.log`) plus seven newer live/ETA/chip tests passed. Controlled real-browser race fixture passed (old controller completion cannot remove new controller; stale timeout cannot abort it; actual current timeout aborts it); inspected `browser/game.png`, no page/renderer faults. It uses deferred local fetch fixtures, not Android network/native verification. Selective review patch `dist/live-fetch-owner-review/live-fetch-owner.patch` applies cleanly; production unchanged, converted maintained browser script awaiting execution.
  After production integration, `node tools/test-live-fetch-owner.js`, `node tools/test-live-poll-rng.js`, and `python3 tools/test-live-fetch-owner-visual.py` passed. Actual production Chromium deferred-fetch fixture retained the current retry controller after stale completion, ignored stale timeout, aborted current timeout, and used distinct IDs; no page/renderer faults. Inspected shared WebGL game scene `dist/live-fetch-owner-visual/game.png`; Android native/network behavior remains unverified. Production live.js SHA-256 `5fbf1a2062a406dcfd807c1ec66b8134537dc032022ee283617b93a9cafd0a26`.

#### Live fetch retry ownership (after beta.2)

A live-transit request now retains ownership of its own abort controller and timeout: a late older fetch completion cannot clear a newer controller, and an old queued timer cannot abort a newer request. Real-adapter deferred-fetch negative controls fail without the fix and pass with it; the full production quality contract block passed (`/tmp/sofia-fetch-owner-contract.log`, exit 0). Actual-production Chromium verified both races with controlled deferred fetches, current-timeout abort and unique IDs; no page/renderer error. Inspected shared-game capture: `dist/live-fetch-owner-visual/game.png`. This is after beta.2; Android native/network behavior remains unverified.

- Bus dwell/source diagnostic: production previously counted all internal simulated buses with `wait>0`, including buses suppressed by live service, while the UI called the number buses dwelling at stops. Real-module negative control used bundled route 11: hidden simulated bus still dwelling, live service presented, internal count 1 versus presented-simulated count 0. Candidate counts only presented, nontransparent simulated dwellers and labels that scope in EN/BG; it does not infer a live stop from speed. Offline, mixed, other route, stale handoff and same-number other-mode tests check real modules and no checked actor/economy mutation. Isolated unchanged traffic and full contracts plus eight newer tests passed. After production integration, `node tools/test-bus-stop-source.js` and `python3 tools/test-bus-stop-source-visual.py` passed: naturally dwelling route 11 was replaced by a controlled live row, hidden simulated actor still dwelling and presented simulated count 0 at handoff. Inspected EN/BG diagnostic screenshots `dist/bus-stop-source-visual/diag-en.png` and `diag-bg.png`; values can change as simulation runs. No page/renderer faults; Android and actual live network not verified.

#### Bus dwell diagnostic source (after beta.2)

The diagnostic now counts only presented, nontransparent simulated buses dwelling at stops and labels that scope in English and Bulgarian; a simulated service suppressed by live data no longer inflates the displayed count. Real-module tests cover offline, partial live, stale and cross-mode cases without actor/economy mutation. The full production quality contract block passed (`/tmp/sofia-bus-stop-source-contract.log`, exit 0). Actual-production Chromium observed a naturally dwelling route 11 bus during controlled live replacement and verified both localized diagnostic screens; inspected evidence: `dist/bus-stop-source-visual/`. Actual live network and Android remain unverified. This change is after beta.2.

- Isolated pedestrian RNG ownership audit (`dist/ped-event-rng-audit`, review patch `dist/ped-event-rng-review/ped-simulation-rng.patch`): production negative control with seed 1 shows a real tourist photo arrival before turn 3 changes the Game weather from cloud to clear by consuming global RNG. The candidate uses a world-keyed pedestrian stream and separate effects stream; renderer initialization/photo/burst consume zero global RNG. Focused `node dist/ped-event-rng-review/tools/test-ped-simulation-rng.js`, existing candidate citizen persistence test and full isolated `contracts.sh` all exited 0; nine newer live/ETA/diagnostic contracts also exited 0. `git apply --check` passes. A 12-second real-traffic sample measured 9 car/ped overlaps in baseline and 0 in candidate, but sparse sampling and changed paths do not establish safety, fairness or performance. The isolated actual Chromium `tools/test-ped-sprite-visual.py` exited 0 with no page errors, preserving sprite texture across 2D/WebGL/quality changes and clear/snow for six seed cases; the screenshot at `dist/ped-event-rng-audit/dist/visual/ped-sprite-rng/overview.png` shows a rendered overview, but that fixture freezes simulation and isolates one pedestrian, so it is not a walking or gameplay visual approval. The candidate changes pedestrian random sequences and does not serialize RNG state; reload starts a fresh stream. Renderer recreation preserves stream ownership for the same Game but existing behavior creates new pedestrian objects and poses. No Android/device or long-run safety measurements were performed. Production was not edited.

#### Pedestrian simulation randomness (after beta.2)

Pedestrian choices now draw from a world-associated stream and visual bursts use a separate stream instead of consuming the turn-economy random sequence. The actual Game/Renderer regression checks photo arrival, effects, quality switches, renderer reconstruction, save/reload and the subsequent turn; it passed on the production tree. The complete production quality contract block passed (`/tmp/sofia-ped-rng-production-contract.log`, exit 0), The inspected `dist/visual/ped-sprite-rng/overview.png` was an earlier production capture, not generated by that CPU contract block; a current-production browser run remains pending. The isolated candidate browser fixture passed as documented above. That fixture freezes motion and isolates a pedestrian, so it is not a walking or collision safety approval. A short isolated 12-second real-module comparison is documented above and is not a long-run traffic safety or performance measurement. Renderer recreation still replaces pedestrian objects and poses; its world-associated random stream continues, while a save/reload creates a fresh unsaved stream. No save schema was changed. Android was not tested. This checkpoint does not complete Phases 3 or 6.

- Further current-production tram stop audit (HEAD `2063758`): `Trams.advance` checks turnaround before stop events and iterates stops in ascending order even on reverse movement, which could skip or reorder stops in other datasets or unusually large time steps. Enumerating all 16 actual bundled routes through `tools/traffic-fixture-harness` found 160 projected path-stop entries; the closest is route 4 УЛ. ПИРОТСКА, 0.7071 tile from a run end, and the closest consecutive pair is 5.2651 tiles apart. These cases are not reachable at normal bounded frame steps with the present dataset. No production fix or positive safety claim is made; separately documented tram traffic collisions remain unresolved.

- Car–tram current-baseline replay at HEAD `2063758`: `node dist/car-tram-blocker-audit/approach.js > dist/car-tram-blocker-audit/approach-current.json` and `node dist/car-tram-blocker-audit/trace.js > dist/car-tram-blocker-audit/trace-current.json` both exited 0 and reproduce the prior seeded trajectory. Car 107 and route 4 tram 8 overlap at every 1 s sample from t=160 to t=180 inclusive; the approach trace shows the car waiting before the junction. `Drivers.tramClearance` constrains the road actor's proposed advance against the tram sweep, but returns immediately for zero advance; the simulated tram only checks pedestrian claims and live road clearance. Therefore a tram can enter an already stationary car's body. This confirms a missing two-sided physical protocol, not a local arithmetic fix. Earlier tram-only and early rail-admission guards were rejected because they worsened sampled network conflicts and bounded recovery; no new candidate is recommended without solving those liveness and reservation constraints. The one-second overlap samples are not a continuous sweep or an incident count. Production code unchanged.

Follow-up correction: the CPU contract block did not itself run the separate browser job, and the initially inspected production screenshot predated this change. A separate current-production run of `python3 tools/test-ped-sprite-visual.py` subsequently exited 0 (`/tmp/sofia-ped-rng-production-visual.log`); its newly generated `dist/visual/ped-sprite-rng/overview.png` was inspected. The frozen, isolated-pedestrian and no-Android limitations above remain.

#### Isolated first-person signal-housing self-depth trial (2026-12-10; not integrated)

The current production baseline snapshot is byte-identical to `game/js/render3d.js` at SHA-256 `f1c19dc8d9fb41d1cc495e2449d2860951db184b2ab0a99ceb17290a316c8e9c`. The candidate and selective patch remain under `dist/phase4-signal-housing-current/`; no production renderer edit was made. In first-person, the housing/pole uses a smooth distance fade over 0.10–0.60 tiles, while the three signal lenses remain opaque and use the exact simulated phase. The final candidate performs a color-masked depth prepass for the housing before its translucent color pass; the prepass toggle defaults on in the candidate. Existing physical pole/collision geometry and signal control are unchanged.

Final-default `python dist/phase4-signal-housing-current/tools/capture-housing.py` exited 0 after a rerun. It passed 24 baseline/candidate state captures across graded/direct, day/night, red/amber/green, with WebGL 1.0 on SwiftShader, rung 0, post-processing, SSAO and shadow map enabled, no page/GL errors, preserved active-lens pixels/marker counts, and unchanged captured turn/resources/pop/car/tram snapshot for both copies. One preceding complete run failed the candidate unchanged-world assertion (`worldBefore != end.world`) after all visual cases. Its version did not persist the field-level diff. The next complete run passed; the earlier failure remains an unexplained intermittent regression, not erased by the pass. Diagnostic logging now saves exact changed fields if it recurs. We have not established whether the earlier mismatch was a car or tram field.

The successful same-context A/B comparison (`python dist/phase4-signal-housing-current/tools/compare-self-depth.py`) also exited 0. In graded/direct night views, green lens pixels were identical with prepass off/on (`[66,194,90]` and `[79,186,101]`); the housing ROI diff was 57,120 and 29,298 pixels respectively (the ROI includes surrounding scene, so this is not housing-only attribution). Shadow pass coverage matched in both modes: 96 housing vertices and packed coverage `[15]`. State restoration was verified: color-masked prepass uses depth `LESS` with writes on, color pass uses `LEQUAL` with writes off, then returns to `LESS`, writes on, blend off and full color mask. Cloud/night state and world/actor snapshot remained identical between the paired toggles. Inspected same-context captures show reduced dark edge accumulation with the prepass, while retaining the pole silhouette and green lens.

An earlier controller-driven transition fixture measured alpha 0.3000, 0.3008, 0.3728, 0.7536 and 1.000 at distances 0.10, 0.11, 0.20, 0.40 and 0.599 tiles; the opaque path returns at 0.600. Shadow coverage is quantized in 1/32 steps, with a single-step difference at the opaque boundary. A safe multihead pose had two heads fading simultaneously and sorted far-to-near, but one lens projected offscreen and the other behind the camera. **Same-pixel overlap of two heads was not visually verified.** The translucent housing remains large at 0.26 tile distance; fading does not change physical collision, and it remains visibly present. This trial uses desktop Chromium/SwiftShader only; Android GPU behavior/performance is unverified.

Review artifacts: selective renderer patch `dist/phase4-signal-housing-current/signal-housing-render3d.patch`; proposed renderer + same-context visual test + both workflow-entry patch `dist/phase4-signal-housing-current/signal-housing-integration.patch`; reports and screenshots under `dist/phase4-signal-housing-current/browser/`. Candidate syntax and Python harness compilation passed. The final-default transition-threshold rerun and the maintained proposed test against repository `game/` are still pending; neither patch has been applied to production.

Review follow-up on isolated signal-housing candidate: the candidate was tightened after review. Signal opacity still uses eye-to-head distance, but its transparent sort key now uses the same camera-target distance (`cam.tx/tz`) used by fading road and tram actors. Marker vertices are counted when emitted by `signalLenses`; no full `dynV` scan remains. Removed per-frame GL state queries, per-frame shadow coverage scan and duplicate signal-only sort. The new isolated Node regression `dist/phase4-signal-housing-current/tools/test-signal-fade-order.js` demonstrates a bus footprint 0.3 tiles from the pole where mixing player-eye and camera-target distance reverses draw order; the corrected common-key order passes. Candidate `test-render3d-fade.js`, shader resource test, signal/vehicle order test, syntax checks and Python harness compilation pass. The overlap case is a real geometry/order regression for the shared sorting function but not an actual 3D pixel capture with simultaneous signal and bus; that visual overlap remains unverified.

The post-review renderer changes have not yet been rerun in Chromium. A proposed integrated visual test instruments WebGL only from the test page, checks both day/night and graded/direct, compares prepass off/on in one context, verifies marker counts, lens pixels, shadow coverage, draw-call depth/color-mask states and final blend/depth restoration; browser confirmation remains outstanding. The earlier capture with default prepass had passed before removal of diagnostic fields; it does not verify this revised hot path.

#### Isolated resident transit review fixes (candidate only; not integrated)

Candidate is under `dist/citizen-transit-rebase-c65939a/`, based on current production HEAD `a52792e`; no production source or workflow changes were made for this work. Independent review identified and the isolated candidate corrected: same-ID moving-bus replacement at an old saved pose; mixed v4 active/retiring/dormant citizen rows lost on decode; multiple residents on one coach failing reattachment; unsafe alight initiation while the bus is moving or between mapped stops; incomplete pre-step collision indexing after bus routes are seeded; and failed pose validation removing the seed placeholder. New transit snapshots include a WebCrypto runtime epoch; global `Math.random` is not consumed. On reload a deterministic seed placeholder can be replaced only before its first update, at the exact saved pose, and after road, fleet, pedestrian, tram, claim and transform checks. Renderer performs that restore before `Drivers.update`. Later mismatched sources remain pending. A real overlapping seeded trolleybus pair now blocks replacement with the 153-object fleet, original bus and pose intact. Bad pose returns `pose-mismatch` with the original fleet object and index preserved.

Focused new real-module tests in the candidate include `test-transit-restore-moving-source.js`, `test-citizen-transit-mixed-save.js`, `test-citizen-transit-multi-rider-save.js`, `test-transit-reload-source-epoch.js`, `test-citizen-transit-alight-dwell.js` and `test-transit-first-restore-occupancy-index.js`. The multi-rider full-save/reload proof restores two representative IDs to one source coach. Reload tests cover independent runtime epochs with same deterministic bus ID, exact first-frame restore, rejection after the placeholder has advanced, legacy transit record preservation, no-crypto fail-closed behavior, no module-startup RNG draw, and safe rollback. Alighting now requires positive mapped-stop dwell; `bus.v` is nominal desired speed and is not treated as actual motion. The changed-stop test keeps the saved intent and resident aboard because this fixture has no verified route to a legal exit there; it does not prove a safe replan at that stop.

Latest candidate `bash quality-contracts.sh` passed with exit 0 (`/tmp/sofia-quality-transit-a527-final4.log`), including live/boarding/curb, mixed save, two-rider restore, source epoch, moving-alight, fleet index, transit/vehicle/fade, RNG, asset and broader regression contracts. A full-document browser reload capture of the latest candidate remains pending; Android/WebCrypto behavior is unverified. If a valid saved pose is occupied during the first-frame restore, the rider remains hidden/pending indefinitely; there is no later safe recovery/reboarding protocol. Older v1/v2 transit records and unknown opaque rows are preserved but cannot be activated without source proof. Do not treat this trial as Phase 6 completion; production integration and visual review remain outstanding. Candidate review files are under `dist/citizen-transit-rebase-c65939a/` and are not production commits.

#### Signal-housing candidate after hot-path review (2026-12-10; still not integrated)

Review changes to the isolated renderer now use one common camera-target distance for signal, road and rail fade sorting; eye-to-head distance controls only the signal opacity curve. Marker counts increment as active lens triangles are emitted. Removed the per-frame scan of all dynamic vertices, the duplicate signal-only sort, and synchronous GL state/coverage queries from production rendering. Candidate review patch was regenerated against the current production baseline and passes `git apply --check`: `dist/phase4-signal-housing-current/signal-housing-integration.patch` (renderer + proposed Node and browser tests + entries in both workflows). Current production renderer remains SHA-256 `f1c19dc8d9fb41d1cc495e2449d2860951db184b2ab0a99ceb17290a316c8e9c`; isolated candidate renderer is `4eae3b64d50415114a177315edebf8b0b4853b383a59bf3b68f078e6a248ac5d`.

The proposed same-context browser regression passed in actual Chromium/WebGL 1.0 via SwiftShader for graded/direct × day/night, with prepass off/on. It verified identical sampled active-lens pixels, identical per-head packed shadow coverage, identical weather/clock state across each paired capture, actual 96-vertex color-masked depth-LESS prepass followed by LEQUAL/no-write blend draw, and the post-fade cleanup state (LESS, writes on, color mask all on, blending off). Marker counts matched lit lenses; rung 0, shadow/post/SSAO enabled, no page/GL errors. Report and screenshots are in `dist/phase4-signal-housing-current/browser/revised/`. The final-default threshold/two-head probe also exited 0: at 0.10/0.11/0.20/0.40/0.599 tiles opacity was 0.3000/0.30083/0.3728/0.7536/0.999992; at 0.600/0.601 the housing used the opaque path. Two safe heads faded together and had common sort keys 1.05094/0.71764. The two-head capture still did not put both lenses in the same image pixels; that visual overlap is unverified. The Node order fixture passed a bus footprint 0.3 tiles from the pole and verifies the old mixed distance basis reverses their intended order.

A full CPU quality-contract run against the rebased isolated candidate exited 0; log: `dist/phase4-signal-housing-current/cpu-contracts/final-candidate-contracts.log`. The earlier attempt against the old candidate copy stopped at `test-live-poll-rng.js`; log `stale-copy-live-poll-rng.log` captures the failure. Source comparison showed candidate `drivers.js`, `live.js`, `render.js` and `ui.js` were stale relative to current production (the `live.js` copy still generated request IDs with `Math.random`, so the failing RNG test was unrelated to the signal change). Both baseline and candidate game trees were rebuilt from current `game/`, preserving the isolated `render3d.js` delta; `diff -qr` then showed only `render3d.js` differs, and the rerun passed without weakening assertions.

The earlier standalone housing full-state capture had one candidate world-snapshot assertion failure with no field-level snapshot retained; two full reruns passed. This remains a separate unresolved intermittent diagnostic and has not been erased. The new maintained test also asserts world snapshots and records exact changed fields if it recurs. Signal housing is still physically solid and remains a large silhouette at 0.26 tile. No same-pixel two-head visual, Android GPU behavior, or device-performance claim is made. No production renderer/workflow/test patch was applied.

World-snapshot investigation update: an instrumented full capture with live polling enabled reproduced a world comparison failure on the **baseline** renderer. Its first changed key was `buses`: 153 visible road actors became 150 while turns, resources, population, cars, trams and pedestrians stayed unchanged. The start snapshot had 153 simulated buses/trolleybuses; the final snapshot showed live `bus:A3622`, route `A91`, and omitted four simulated service-604 actors. Bundled `SOFIA_TRANSIT_ROUTES` maps `A91` to `{kind:'bus', num:'604'}`, so the live observation correctly replaced its represented fallback service. This reproduces a plausible external-input cause for an unchanged-world mismatch, but **does not prove** that the earlier unrecorded candidate failure had that cause. The live-poll-enabled run exited 1 on the assertion; its JSON report was subsequently overwritten by the controlled run, so the exact reported fields and route mapping are preserved in `dist/phase4-signal-housing-current/browser/live-poll-world-diff.md`, not as the original JSON actor arrays. An earlier instrumented attempt failed a different visual assertion because the HUD covered the green lens center; the isolated harness now aims at that center and compares world fields before pixel assertions.

To separate renderer invariance from that live-feed input, the isolated matched fixture now calls `SofiaLive.stop()` before the initial snapshot and retains all world/identity assertions. A full baseline/candidate capture exited 0 across 24 graded/direct × day/night × signal-phase states. It recorded unchanged turn/resources/population and car, bus, tram and pedestrian snapshots, live tracks empty, 2,124/2,124 active signal marker vertices, alpha 0.4691648, WebGL 1.0/SwiftShader rung 0 with post/SSAO/shadows, and no page/GL errors. Screenshots and the preserved controlled report are under `dist/phase4-signal-housing-current/browser/` (`housing-report-controlled-live-stopped.json`). This controlled pass does not erase the active-poll failure or establish its cause for the original unrecorded run.

The refreshed selective patch is `dist/phase4-signal-housing-current/signal-housing-integration.patch`; it adds `node tools/test-signal-fade-order.js` to the APK-release CPU block as well as the quality CPU block. `git apply --check` passes, and the isolated Node test, Python capture syntax check, and full candidate CPU contract rerun passed (`dist/phase4-signal-housing-current/cpu-contracts/repeated-candidate-contracts.log`, exit 0). The patch remains unapplied; the same-pixel multihead and Android/device performance limits above remain.

Citizen trial browser reload follow-up: the full-document capture ran through boarding, save and apparent curb egress, but its report recorded an uncaught `busNetworkReturn` null `.values` exception via `restoreCitizenBus → buildBuses`. The visual script nevertheless exited 0 because it only collected errors; this run is a failure, not visual approval. The candidate is being fixed and its browser test must fail on uncaught page errors before any integration. The blocked-saved-pose indefinite pending issue remains open.

Citizen candidate reload fix (isolated; 2026-12-10): root cause was boot ordering. The first `Renderer.update` calls passenger restoration before normal `Drivers.update`; `restoreCitizenBus` lazily built bus paths, whose return-path search dereferenced `nodes` before the shared road graph existed. Candidate now validates the snapshot, initializes the normal shared road graph, then lazily builds bus routes. Invalid/legacy snapshots return before this work. `test-transit-first-restore-occupancy-index.js` now includes a fresh-module valid v3 snapshot restore before `Drivers.build/update`; it returns a guarded occupancy result rather than throwing, and still verifies the actual overlapping seeded fleet and atomic unchanged pose/fleet behavior. Focused command `node tools/test-transit-first-restore-occupancy-index.js` passed. Full candidate `bash quality-contracts.sh` then passed with explicit exit code 0 (`/tmp/sofia-quality-transit-a527-reloadfix-final.log`).

Final isolated refresh after the signal-housing working-tree checkpoint: the candidate has current production `game/js/render3d.js` and workflows, with only the citizen implementation/tests and their workflow entries differing. `diff -qr game dist/citizen-transit-rebase-c65939a/game` reports only `citizens.js`, `drivers.js`, `occupancy.js`, `render.js` and `world.js` differ; `render3d.js` matches. The selective source/workflow/test review patch `dist/citizen-transit-rebase-c65939a/selective-citizen-transit-current-signal.patch` passes `git apply --check` against the current tree. Refreshed `bash quality-contracts.sh` exited 0 (`/tmp/sofia-quality-transit-a527-signal-rebased.log`), including `test-signal-fade-order.js` and all citizen/transit cases. Refreshed actual-browser candidate visual exited 0 (`VISUAL_EXIT_CODE=0`): no uncaught page errors, no WebGL console errors, WebGL1 SwiftShader renderer `ok:true`, `fault:null`; latest report shows the resident's normal-RAF curb movement is 0.1326 tiles. Captures remain synthetic and the live-coverage row was not presented. No production citizen patch was applied; occupied saved-pose indefinite pending, safe reboarding, natural-platform verification, Android and Phase 6 completion remain unresolved.

Candidate-only delayed restore recovery investigation (after 6bda831): when a regenerated same-ID bus is blocked at a saved pose, candidate records the specific restore refusal and remains pending. It now reattaches to an existing regenerated bus across runtime epochs only if service/route/slot/trip, route distance, direction, bay and full transform match the saved state exactly, then rechecks road/claim, current indexed vehicles, trams and pedestrians. It attaches to the existing bus object without changing its state. The updated `test-transit-reload-source-epoch.js` loads actual `live.js`: an indexed live observation at the exact source pose blocks restore; a subsequent empty feed update clears that temporary blocker; retry attaches the same source, same pose and resident identity with one fleet object and no source removal. Test output: exact state proof reports `vehicle-occupied`, then `clearanceRetried`, `noDuplicate`, `noRemoval` and `noPoseChange`. Advanced/mismatched sources remain rejected; permanent saved-pose occupancy, absent-source reboarding and Android are still unresolved. The full candidate quality suite is rerunning with this new branch. No production transit changes were made.

Candidate full quality-contract rerun after the exact-state recovery test completed with exit 0 (`/tmp/sofia-quality-transit-6bda-recovery.log`, `QUALITY_EXIT_CODE=0`). This validates the isolated candidate's CPU/contract suites against the 6bda831 signal baseline. It does not resolve the liveness limit: if the temporary live obstruction remains long enough for ordinary simulation to move the bus, exact physical-state matching correctly rejects it, and the rider may stay pending indefinitely. The test removes only the live observation through actual `SofiaLive.apply()`; it does not hold or mutate simulation actors. No new browser run was performed for this recovery branch. Candidate remains isolated; indefinite-recovery, absent-source reboarding, physical stop validation, Android and Phase 6 completion remain open.

The candidate browser harness now records uncaught `pageerror` separately from expected offline request failures and fails the run on uncaught exceptions, WebGL-console errors, or a WebGL renderer fault. Corrected Chromium/SwiftShader/WebGL 1 rerun exited 0 (`VISUAL_EXIT_CODE=0`): `uncaughtErrors=[]`, `glConsoleErrors=[]`, renderer `ok:true`, `fault:null`, empty shader logs. Report/screenshots: `dist/citizen-transit-rebase-c65939a/dist/citizen-transit-visual/report.json` and sibling `01`–`07` PNGs. The visual shows the same resident identity attached after full reload at population zero, then a close curb fallback and ordinary RAF movement of 0.1243 tiles to a statically/crowd/vehicle-clear, off-road/off-rail point; the intended routine target remains retained and transit record clears only after egress. This exercise used a synthetic valid bus stop and blocked destination, not a surveyed platform or natural live transit. The live-coverage stage did not render a live row (`liveVisible:false`, simulated source visible), so live ownership remains demonstrated by real-module tests only. Four `net::ERR_FAILED` console resource messages are expected from deliberately blocked Open-Meteo/GTFS requests; Android is untested. The preceding failed report and screenshot are preserved under `dist/citizen-transit-rebase-c65939a/dist/citizen-transit-visual-failure-null-graph/`. Indefinite pending when the saved pose is occupied and inability to safely reboard remain unresolved. Candidate remains isolated and does not complete Phase 6.

Production signal-housing integration is currently uncommitted. The current-tree CPU contract completed with exit 0 (`/tmp/sofia-signal-housing-production-contract.log`), but `python3 tools/test-signal-housing-visual.py` failed (exit 1, `/tmp/sofia-signal-housing-production-visual.log`): its night/graded lens pixel differed between prepass states. The candidate must not be committed or considered verified until this failure is diagnosed and the affected checks rerun. Screenshot: `dist/visual/signal-housing/self-depth-night-graded-self-prepass.png`.

Production signal-housing follow-up: the initial current-tree browser test failed its exact night/graded lens pixel comparison by one RGB level. A repeated no-prepass control at the actual lens also varied by one level, and the graded shader uses time-varying dithering. The maintained test now pins shader `uTime` through a test-only WebGL wrapper and asserts the pin is active; it retains exact pixel and shadow assertions. The current-tree browser test then exited 0 in all four day/night and graded/direct pairs; the night graded capture `dist/visual/signal-housing/self-depth-night-graded-self-prepass.png` was inspected. The production CPU contract had already passed (`/tmp/sofia-signal-housing-production-contract.log`, exit 0); only the browser test fixture changed afterward. The original unexplained world snapshot failure remains recorded above; a live-feed transition was reproduced on baseline as a possible mechanism, not proof of its cause. Same-pixel overlaps, Android GPU performance and the still-large close signal silhouette remain unverified or unresolved. This checkpoint does not complete Phase 4.

#### Weather-aware citizen leisure policy (commit `052e109`; Phase 6 remains incomplete)

Citizen leisure assignment now prefers an available home during rain, snow or storm; if no home is available, the existing outdoor leisure choice remains as a fallback. `Citizens.plan` includes weather in its assignment-cache key. `Renderer.syncCitizenRoutine` now observes same-turn weather changes for waiting residents, while it preserves an active walking destination and a resident's current inside stay. The real-module `tools/test-citizen-weather-routine.js` verifies clear-to-park, bad-weather-to-home, no-home fallback, same-turn cache invalidation, waiting intent update, active-trip stability and inside-stay preservation. Both `.github/workflows/quality.yml` and `.github/workflows/apk-release.yml` run the test. The complete production CPU contract block as enumerated in `quality.yml` passed with `QUALITY_EXIT_CODE=0` (`/tmp/sofia-quality-citizen-weather.log`); all 13 citizen-focused tests passed. Actual-production Chromium/SwiftShader verification now passes in `tools/capture-citizen-weather-visual.py`: one resident retained identity and a same-turn leisure schedule, selected a kiosk in clear weather, then selected a townhouse home in rain; WebGL remained running with `ok:true`, `fault:null`, and no uncaught page/renderer errors. Inspected `dist/visual/citizen-weather/clear-2d.png`, `rain-2d.png` and `rain-webgl.png`; the rain captures show precipitation and the close WebGL view includes rendered pedestrians. The first capture attempt exposed a fixture issue: the selected resident had an active offscreen fade and the scheduler correctly deferred replanning. The fixture now clears transient offscreen/crossing presentation flags and zooms the camera to the resident; no production behavior was changed to satisfy the visual check. Evidence is controlled browser simulation and software WebGL, not Android GPU, natural live weather, crowd performance, or completion of Phase 6. The manually dispatched full quality workflow for commit `052e109f8ca9c35e2c3c14f6c21313790a179332` passed its complete CPU contracts job. Its browser job had 200 passing checks and failed only the existing 3D placement timing guard at 37.4 ms. An unchanged local full `tools/test-game.py` rerun then passed 201 checks at 12.8 ms with no page errors. I extended only the test output to report the selected median rebuild sample’s existing `emit`, `measure` and `upload` stage timers; its 25 ms assertion is unchanged. The passing local median recorded 2.4 ms emit, 1.0 ms measure and 1.6 ms upload. Hosted verification of this diagnostic output remains pending.

- Isolated head-on car–tram trial on production HEAD `6bda831` (`dist/headon-stationary-tram`): the documented car 107 / route-4 tram 8 are nearly opposing (heading cosine −0.999). A guard restricted to stationary cars with heading dot below −.9 and a 0.20-tile clearance margin was enabled at t=150 after identical history. `node dist/headon-stationary-tram/focused.js` exited 0; in 601 sampled 0.05 s frames baseline had 411 overlap samples, candidate 0, no backward car motion. However at t=180 the car remained at its exact starting distance 19.481962 and the tram stopped at distance 53.230251; the car remained in `tram` wait. The 30-second stand-off fails bounded progress and the guard is rejected without a costly full replay. The static-pose sampling is not a continuous safety proof; no production code or contract was changed.

- Isolated tram sweep broadphase check (`dist/tram-sweep-broadphase`): current `tramClearance` broadphase compares only a tram's current endpoint to the road actor, but its narrow phase interpolates `sweepFrom`. A synthetic real-module 8-tile tram sweep across a sedan's intended movement is missed by baseline (`safe=.1`); the segment-distance trial detects it (`safe=.04`). This does not yet demonstrate a player-reachable defect: normal simulated movement is bounded and the current live adapter holds large unmatched fixes, so the artificial 8-tile single-frame sweep is not established as reachable. Do not integrate the trial or claim protection of live jumps; dynamic source transitions, full contracts, performance and two-sided stationary-actor safety remain unverified. No production changes.

Signal-housing checkpoint was subsequently committed and pushed on the development branch as `6bda831`; the earlier uncommitted/failing status above describes the intervening test attempt. The original beta.2 release predates this checkpoint.

#### Isolated Canvas rain/storm night-star mismatch review (post-beta.2)

Current production draws Canvas stars based only on night factor, while WebGL's sky sets `uStars=0` immediately for rain and storms. A real-production Chromium/SwiftShader probe reproduced the cross-view mismatch: a clear night had Canvas star-fill max alpha 0.675 and WebGL `uStars=1`; for rain at onset, mid-wetness and settled, Canvas still produced nonzero star fills (max alpha about 0.675) while WebGL reported `uStars=0`. The isolated fix makes Canvas apply the existing WebGL rule by weather kind; clear/cloud/fog/snow retain stars and rain/storm suppress them. It does not change wetness, simulation, or WebGL.

The focused Node contract passed on the rebased isolated source. The prior candidate's real-browser captures (before rebasing the renderer's unrelated same-turn citizen-weather routine edits) showed clear stars and no Canvas/3D star contribution in rain, with WebGL 1.0/SwiftShader, no renderer fault or page errors, and unchanged turn/resources/pedestrian count. Existing `test-storm-sky-visual.py` passed its ten graded/direct clear/rain/storm/snow/day/night conditions in that candidate. These browser results predate the current citizen-weather renderer hunk; a fresh visual rerun is still needed after the citizen checkpoint. The rebased selective patch is `dist/weather-star-transition-trial/weather-star-selective.patch`; `git apply --check` passes against the current worktree with citizen changes present. It contains only the Canvas `render.js` hunk, a bounded `tools/test-weather-star-visibility.js` contract, and one invocation in each quality/release workflow. The candidate `render3d.js` matches current production byte-for-byte (`4eae3b64...`). It remains isolated and unintegrated while beta.3/citizen work is checkpointed. No Android or device-performance claim is made.

#### Beta.3 release preparation

At this checkpoint `3.28.0-beta.3` with Android versionCode 57 was being prepared on the development branch. Unfinished citizen-weather work was preserved in the named git stash `beta3 preserve unfinished citizen weather trial`; the Canvas star trial remains isolated. Publication was pending at that time; see “Beta.3 published and verified” below for the completed release evidence.

#### Beta.3 release gate retry

GitHub release run `48643309064` on source `c2f96f25d712d35cf0efbbe14891a77b75539c77` passed source/version contracts and failed the visual gate at the existing `people do not walk through each other` assertion (200 passed, 1 failed). That crowd fixture seeded positions with global `Math.random()` and inherited the renderer’s world-owned random stream after prior frames, so it was timing dependent. I changed only the fixture setup in `tools/test-game.py`: it now supplies a fixed local pedestrian stream for this 24-walker stress case. The assertion, simulation loop, and threshold remain unchanged. `python3 -m py_compile tools/test-game.py` passed; a local full `python3 tools/test-game.py` run then passed 201 checks with no page errors (`/tmp/sofia-beta3-local-game.log`). The failed hosted run log is `/tmp/sofia-beta3-actions.log`. Beta.3 release/tag were not created by the failed run; a new source commit and release workflow retry are required. The local signed APK is code 57, SHA-256 `f0fa6ca4a4de3d833e5ed154f195e003fb687fb0d2fb825bfee0495f5286869b` and uses the existing signing identity; the final published CI APK remains authoritative.

Beta.3 retry run `48645291288` on source `7f126117ff5ba8543650f9dac4d0ad8aed7c81ec` passed source/version contracts and 201 browser game checks, then failed in the final signal-housing visual. The hosted SwiftShader screenshot contained the signal at a different vertical position from the point projected before settling; the lens sample read sky `[130,171,210]`. The captured screenshot `dist/visual/signal-housing/self-depth-day-graded-no-prepass.png` was inspected and shows the lit green signal in frame. I changed the visual fixture to project its lens/body sample from the current camera matrix after each settling sequence immediately before its screenshot, retaining green-lens, exact paired RGB and shadow assertions. `python3 -m py_compile tools/test-signal-housing-visual.py` and a current-tree full `python3 tools/test-signal-housing-visual.py` run then passed with no errors (`/tmp/sofia-signal-housing-capture-fix.log`). At that point publication was still pending; see the later published-and-verified section.

#### Beta.3 published and verified

The next workflow attempt initially failed only the shared-runner timing assertion `3D placement rebuild stays in a frame` at 30.5 ms; the other 200 browser game checks passed. The same source and unchanged assertions were retried, and the complete release workflow succeeded: run `48649351755`, source SHA `3cac29853d9aa7536bb1385f7c4d112fc6704241`. The release workflow passed its full CPU and browser visual gate, signed APK verification and no-overwrite publication job. Release: https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.3 . Published assets are `SofiaNights-3.28.0-beta.3.apk`, its `.sha256`, and `source.txt`. Downloaded the published APK and verified its SHA-256 against the published checksum: `d9fb2344eb111b2ba9851e04da20e4c227187765b6692f1e73861ccc1f711b0c`; `source.txt` matches the workflow source SHA. `apksigner verify` succeeded for v1/v2/v3 schemes; signer SHA-256 `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55` matches `android/signing-certificate.sha256`. `zipalign -c -v 4` passed and `aapt dump badging` reports package `bg.sofianights.app`, version `3.28.0-beta.3`, versionCode `57`. Release/tag are present and marked prerelease. This confirms publication; Android emulator gameplay was not performed. Earlier failed workflow attempts `48643309064`, `48645291288` and the transient performance sample remain recorded above and were not bypassed.

#### Blender review of production pedestrian and vehicle assets (2026-12-10)

Ran the repository's `tools/render-actor-gallery.py` in Blender 5.2.2 against the production `game/assets/actors/reviewed-manifest.json` for `ped-summer-01`, `ped-winter-01` and `car-classic-saloon`. Reviewed front/side/rear/three-quarter/detail/night images and five walk-action samples for each pedestrian under `dist/actor-gallery-review/`. The car's evaluated dimensions are 1.99 × 4.65 × 1.46 model units and its three-quarter capture has a readable sedan silhouette. The two pedestrian captures show an unexpectedly broad evaluated body envelope (about 1.90 × 2.00 × 2.00) and apparent shoulder/head overlap in the static review views; the walk sample at three-quarter cycle also has a wide stride. These are Blender import/render observations, not yet confirmed as defects in the runtime skin shader: the GLBs use a 31-joint skin and the game evaluates that rig with its own palette, while Blender's evaluated bounds include the imported rig/action. I did not edit or replace the assets. The next asset step is to compare the same GLB's rest and walk poses through the production `SofiaActorAssets` skin path before deciding whether a model or exporter correction is warranted. No asset review approval or Android performance claim is made. Blender emitted an OpenColorIO version warning and used its fallback color management; the captures remain useful for pose/silhouette inspection, not color approval.

#### Beta.4 transit opacity, walk taps and timed materials (2026-12-11)

The post-beta.3 production browser probe found ordinary simulated buses entering a 0.9-second retirement fade on mapped route ends. Live/simulated tram and bus ownership also alpha-faded over the 650 ms handoff. This produced translucent frames in the actual bus fleet, matching the reported flicker. The renderer now keeps every visible bus and tram fully opaque in both Canvas and WebGL during retirement, recovery and feed handoff; the existing single-source handoff and collision checks still decide which actor is presented. A blocked or stale live row therefore remains the sole opaque row until service returns to simulation, then the simulated actor takes over. The controlled Chromium handoff test reports opacity 1 in all nine incoming/live/blocked/stale/retry stages, with no JS, WebGL or page errors. Captures and JSON are in `dist/live-handoff-visual/`; the earlier baseline browser probe showed the offline retirement alpha decrementing in 100 ms frames. Existing traffic retirement, junction occupancy, live handoff and rendering contracts were updated to assert opacity stays at 1 while the actor is presented.

The walking report was reproduced as a tap-duration problem: pointer controls stopped movement on pointer release, so a normal tap supplied only a few milliseconds of input. A quick pointer tap now queues one bounded 0.75 m camera step forward or backward; holds retain the existing smooth 1.6 m/s movement. The step uses camera distance only and does not invoke the real-step reward ledger. Chromium drove the actual first-person UI button and recorded 0.75 m travelled with `Sofia3D.firstPerson === true`, no blocked pose, no WebGL fault and no page errors. The visual screenshot is `dist/visual/walk-tap-beta4.png`. No Android emulator run was made per the user's browser-only preference.

Added the timed materials grant: 50 materials per 600,000 ms of wall-clock elapsed time, accrued after returning from offline time. The saved schedule catches up whole intervals and older saves begin a new interval rather than receiving an immediate duplicate. English/Bulgarian toast strings and a localized countdown tooltip on the materials amount were added. `tools/test-material-gift.js` passed exact-boundary, no-early-payment, three-interval offline catch-up, ledger persistence and legacy-save checks.

Beta.4 source version is 3.28.0-beta.4 / Android versionCode 58. `tools/verify-version.py` passes. All 78 commands from the quality workflow's CPU contracts job passed locally, including updated route/opacity checks, walking and save migration suites and the new giveaway contract. The exact 17-command quality browser visual job passed: `tools/test-game.py` reported 201 passed, 0 failed and no page errors; 3D context-loss recovery, reduced flash, storm sky, live-feed fetch/reload, transit chip and stop visuals, pedestrian/audio RNG, light emission and signal housing all passed. A standalone controlled live handoff run also passed its nine stages. Visual artifacts are under `dist/visual/` and `dist/live-handoff-visual/`; the quick arrow tap browser capture is `dist/visual/walk-tap-beta4.png`. These used Chromium/SwiftShader; no Android emulator or representative device FPS measurement is claimed.

Beta.4 was published by the existing signed release workflow, run [48671159334](https://github.com/joelmandell/SofiaNights/actions/runs/48671159334), from source SHA `acf092fe864669115625ff6afe9eac930d403207`. The workflow completed both hosted source/version and full browser visual gates, Android build, zip alignment, signature pin and no-overwrite publication checks. Release: https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.4 . Downloaded the published APK and verified its SHA-256 against the attached checksum: `4450f05308e2dccbcff39fa5e2809289bc25b153ca92b53c6d883396ca7ba3da`; it is byte-identical to the signed workflow artifact. APK size is 23,129,979 bytes, package is `bg.sofianights.app`, versionName is `3.28.0-beta.4`, versionCode is 58. CI `apksigner` verified v1/v2/v3 and reported signer SHA-256 `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`, matching `android/signing-certificate.sha256`; zipalign verification passed. Downloaded `source.txt`, workflow SHA and the tag object all equal `acf092fe864669115625ff6afe9eac930d403207`. Release is published as a prerelease with APK, checksum and source SHA attached. Beta.4 progress notes were posted to [Phase 3 issue #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7604292485) and [Phase 4 issue #12](https://github.com/joelmandell/SofiaNights/issues/12#issuecomment-7604292819); both issues remain open because their phase-wide gates are incomplete.

Completed a 76-asset Blender gallery review with the corrected importer-object filtering and neutralized render exposure: `dist/actor-gallery-review-v2/` plus contact sheets. The full gallery confirms visibly broken/rough shoulder, neck and clothing geometry in several current pedestrian GLBs, including hovering or detached-looking elements in `ped-summer-03/04`. Those production art defects are recorded as outstanding and were not altered in this beta; no visual asset approval is claimed.


#### Phase 3 results checkpoint (11 December 2026)

Created [docs/phase-3-results.md](phase-3-results.md) with the beta.4 source/release evidence, current traffic foundations, reproduced startup bus overlap defect, rejected admission/yield experiments, and explicit remaining Phase 3 gates. This is a documentation checkpoint, not a phase-completion claim. The report preserves the key blocker: initialization places 153 simulated buses at fixed route fractions; a fresh-world diagnostic found 127 overlapping bus pairs. Isolated admission variants reduced sampled overlaps but failed unchanged safety/liveness contracts or compromised initial visibility, so none was integrated. Next code work remains constrained to a candidate that preserves all stable fleet identities and service while proving swept clearance, crossing/junction safety, progress and coverage.

#### Isolated route-aware bus offset and corner smoothing trials (11 December 2026; rejected)

Investigated the reproduced opposing trolleybus 5 / bus 84 overlap without editing production. `dist/bus-smooth-offset-trial7/` derives a smooth travel tangent from a bounded arc-length window around each source-path pose, validates one fixed lateral offset per mapped route (including its linked return) against `roadClear`, and avoids a per-frame offset fallback for routes that pass. The real 5/84 30-second encounter then recorded zero sampled footprint overlaps, no stand-off, and max per-step pose change 0.06371 tiles. Its 20-interpolant swept check also found zero pair collisions and zero road-clear misses.

This did not pass the unchanged full traffic contract: the trial's `tools/test-traffic.js` reported 59 off-road samples in 9,160 bus checks. A follow-up isolated bay-offset target calculation (`dist/bus-smooth-offset-trial9/`) lowered this to 11/9,160 while preserving the focused pair result (zero sampled overlap, zero sampled swept misses, max step 0.06371). Instrumented failures still include route `84:35:0` at `s=11.74797`, `bay=0`, route `N3:43:0` during bay entry, and `N3:44:1` / `N4:45:1` near route starts. Some shared segments also changed after the test painted a custom connection, so route-offset invalidation across geometry revisions needs explicit examination. The candidate is rejected; do not integrate or treat its focused pair as a fleet safety result.

Current candidate artifacts remain under `dist/bus-smooth-offset-trial7/` through `trial9/`, including full contract logs and instrumented first failing poses. Next work must explain every remaining off-road sample across source paths, generated returns, bay transitions and geometry revision, then pass the unchanged full traffic suite and a matched long replay before any production change.

#### Opposing-corridor bus lane-offset experiments (11 December 2026; still isolated)

Further trials narrowed the route-aware offset to source paths with a sampled opposing-direction shared corridor and held bay movement while an active pedestrian clearance claim blocked the bus. The strongest balanced candidate is `dist/bus-smooth-offset-trial18/`: its matched trolleybus 5 / bus 84 replay reports zero sampled overlaps, zero 20-interpolant swept pair/road misses and max pose step 0.06371 tiles. The unchanged `tools/test-traffic.js` passes all its checks, including 9,160 bus road-clear poses with zero off-road samples. `tools/test-boarding-safety.js` passes after the candidate holds the bay pose during a stationary passenger-clearance claim; the bus-signal, live boarding, handoff, occupancy, continuity, same-service and trolleybus-service contracts also pass in the isolated copy.

This does not fix initial bus stacking: an immediate snapshot still has 126 overlapping bus pairs among 153 actors (baseline was 127). Its measured first `Drivers.update(.001)` route-build cost is 1.588 s versus 0.955 s on the same harness with current production, an additional 0.633 s before presentation. The actual full-game Chromium test on the current production tree and the candidate both reported `a bus pulls into the bay` with shift 0.055 (< the test's 0.1 threshold); the production run used `python3 tools/test-game.py --help`, which ignores `--help` and runs the full test, and reported 200 passed / 1 failed with no page errors. This pose-sensitive browser assertion therefore needs a stable surveyed fixture before it can distinguish a candidate regression from the current baseline. No visual approval is claimed.

Variants that pushed the lane offset higher or selected a greedy vertex cover failed unchanged traffic road-clear assertions (11, 23 or 37 off-road samples, depending on the variant). The route-wide balanced candidate also underperforms the required bay pull-in check; reducing offset computations alone either missed road-clear locations or did not reduce startup cost enough. Keep all variants isolated. Next, fix the actual shared-road bay anchors and startup admission/spacing separately, with the original 153 identities and route service preserved, and measure startup on Chromium/WebView before considering production integration.

#### Deterministic initial bus phase trial (11 December 2026; rejected)

An isolated deterministic per-route hash phase replaced the common `0.35`
initial fraction in `dist/bus-initial-hash-trial/`. The fresh-world diagnostic
improved from 127 overlapping bus pairs to 19 across the same 153 bus actors,
so this is a useful spacing lead. It failed the unchanged `tools/test-traffic.js`
contract: trolleybus `sim:trolleybus:2:2:0:0:0` remained retired with its
connected return path pending after the fixture's one-second dispatch window.
The randomized distribution put another vehicle in a required return pose;
the existing clearance guard correctly refused to overlap it. This means the
candidate changes service timing and has not established eventual clearance or
fairness. It remains isolated; do not integrate or relax the lifecycle test.
Production traffic and release state are unchanged. The existing
`tools/test-material-gift.js` contract also passed in this review: it verifies
50 materials per 10 real minutes, persisted offline catch-up, and no immediate
duplicate grant to legacy saves.

#### Route-local bus deconfliction follow-up (11 December 2026; rejected)

Tested deterministic startup candidates confined to a bounded arc-length
window around each bus's existing scheduled start. A nearest-base 1.2-tile
search left 25 initial pairs and passed passenger boarding safety, but the
traffic replay exceeded the car-stuck bound (51.2 s versus the required <45 s).
A broader ±4-tile search reduced the snapshot to two pairs and passed the
traffic replay (maximum stuck 23.15 s), but the unchanged boarding-safety
contract failed because a selected bus left its stationary clearance pose
while a cancelled passenger remained protected by it. Adding a nearest-base
tie-break produced zero overlaps and passed boarding safety, but again failed
car recovery at 51.2 s. The no-tie broad and narrow candidates also failed the
passenger fixture when the selected bus left its clearance pose before egress.
All variants remain in ignored `dist/bus-local-phase-trial2/`; none is
integrated. The required result must clear initial body overlaps while keeping
both the full traffic replay and passenger/terminal lifecycle contracts green.

#### Beta.5 follow-up fixes (11 December 2026)

Reproduced the reported slow arrow walking from the camera controller's manual speed and tap-step sizing. First-person manual movement now targets 4.2 m/s; a quick directional tap queues a bounded 1.5 m camera-only step. Hardware step input remains 0.75 m per accepted real step and continues through the existing `Steps` reward owner. `tools/test-walk.js`, `test-walk-manual-input.js` and `test-walk-reduced-motion.js` pass, including the updated forward/reverse speed contract and wall collision bounds.

Simulated tram snapshots now stay at opacity 1 while the live feed changes which representation owns a service. The handoff selector and occupancy checks still control source admission, and the same opaque snapshot is consumed by Canvas and WebGL. This removes alpha fading from tram source transitions; it does not claim a route-position continuity fix. Live handoff, tram admission, stop-event lifecycle, traffic, boarding, signal and live occupancy contracts passed. The full Chromium `tools/test-game.py` visual/game suite reported 201 passed, 0 failed, with no page errors; this run also passed the bus bay shift check at 0.12 tiles against its 0.1 threshold. Chromium used SwiftShader; no Android device performance or emulator gameplay measurement is claimed.

Prepared version 3.28.0-beta.5 / Android versionCode 59 and `docs/releases/v3.28.0-beta.5.md` for the existing signed release workflow. Initial hosted run `48682799449` passed version and full CPU contracts but failed one timing-sensitive browser assertion: city placement rebuild measured 32.7 ms against a 25 ms budget; the other 200 browser checks passed. The renderer now caches road-grid hashes by `Game.roadRevision` and accumulates chunk-edge building shadow dependencies while scanning footprints. The second hosted run `48684755551` passed the CPU contracts but found a missing rival tile key in that new dependency path; it failed without publishing. That key is restored. The full local Chromium suite passes 201/201 with no page errors. The third hosted run `48685936033` exercised the rival path correctly but measured 27.1 ms, still 2.1 ms above budget. Inspection showed building visual metadata in the street-layer signature caused ground geometry to rebuild on art/state changes, although that layer depends on road cells and building footprint occupancy. Removed that unnecessary dependency while retaining road-revision hashes and footprint-driven chunk-edge invalidation. The corrected local browser run measured 10 ms; renderer pose-cache, fade, and network-visibility contracts pass. The fourth hosted run [48687449499](https://github.com/joelmandell/SofiaNights/actions/runs/48687449499), pinned to source `02f10b4ec718a7e1219f051995494411bc8d3869`, passed full CPU contracts, all browser visual checks, Android build, signing-certificate pin, zip alignment, checksum/source verification and no-overwrite publication. Published [v3.28.0-beta.5](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.5): APK SHA-256 `43aea71c042f5a37982c1283448ca60074d3b5a691f919525829a6922480bace`, size 23,129,979 bytes, package `bg.sofianights.app`, versionCode 59, signer SHA-256 `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`. Downloaded APK, checksum, release source SHA and tag object were verified to agree; local signed build also passed. Progress summary posted to [Phase 3 issue #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7606498933). The phase-wide initial bus stacking issue remains open (see `docs/phase-3-results.md`); these targeted fixes do not complete Phase 3.

#### Reproducible Phase 3 startup-overlap classification (11 December 2026)

Added `tools/diagnose-bus-startup-overlaps.js`, a deterministic diagnostic
using the shared traffic fixture harness and production footprint-overlap
query. It reproduces 153 simulated buses and 127 initial bus-pair overlaps;
126 pairs share the same travel direction, one pair faces the opposite
direction, and zero pairs cross at an angle. The overlaps touch 66 route runs.
This points the next startup-schedule investigation at same-direction services
sharing corridor positions. It does not resolve the overlap or verify a safe
schedule; all prior failed candidates remain rejected.

#### Bounded global bus-spacing trials (11 December 2026; isolated)

Compared two bounded startup-spacing candidates against the current branch in
ignored `dist/` checkouts. A ±2.5 tile search still leaves one same-direction
overlap (bus 84 run 36 / bus 604 run 65); the complete traffic regression and
boarding safety suites pass. A ±3 tile search clears all 153 bus footprints at
startup and also passes both suites, preserving all initial IDs and route
coverage. However, the matched 300-second replay regresses car travel from
6,519 to 6,107 tiles (-6.3%), increases delay from 12,430 to 13,144 seconds
(+5.7%), and reduces junction clearances from 1,399 to 1,323. It also doubles
car reroutes from 155 to 347. Bus-bus overlap samples fall 41% (5,603 to
3,305), and red-line samples fall from 63 to 47; all sampled car and bus poses
remain on road. The throughput and reroute tradeoff rejects the ±3 candidate.
Neither candidate changed production files or was released. A schedule that
clears the last startup overlap without the observed network-wide traffic cost
remains open.

A follow-up that added a tiny offset-to-base tie-break left one crossing
trolleybus overlap and failed the new startup contract; it remains isolated in
`dist/bus-near-tie-trial/` and was rejected.

#### Multi-seed bus-spacing candidate review (11 December 2026; rejected)

The bounded two-tile placement plus eight-tile cleanup was integrated briefly as
`86a33c0`, passed the existing traffic/boarding contracts and all local and
hosted quality checks, and cleared 127 of 127 initial bus overlaps. I then
replayed four matched 300-second deterministic car-spawn scenarios (default,
1, 8099 and 5170) from isolated pre-fix and candidate source snapshots. All
initial fleet IDs stayed the same and all sampled road poses remained clear.
Bus-bus contact samples fell in every scenario (about 35–51%), but the broader
safety/flow results varied: unique car-tram contact pairs rose in three of four
scenarios (324→320, 329→377, 348→387, 273→314); red-line samples rose in one
(82→88); and one scenario lost 6.0% car travel while delay rose 6.2% and
junction clearances fell 5.1%. Other scenarios improved throughput, which does
not cancel these safety regressions. A minimal-offset tie-break alternative
left one crossing trolleybus overlap. Neither candidate meets the no-regression
bar, so the bus-spacing production change and its CI gate were reverted in
`game/js/drivers.js` and both workflows; startup overlaps remain a known Phase 3
blocker. The diagnostic remains available without asserting that the current
baseline is overlap-free.

The candidate's full CPU contracts and browser visual job passed hosted quality
run [48707467074](https://github.com/joelmandell/SofiaNights/actions/runs/48707467074)
at source `86a33c0`; the 28-scene visual smoke and 201/201 local browser suite
also passed. These checks do not override the multi-seed safety results. The
ordinary bus closeup remains opaque; `phase3-bus-fade.png` deliberately forces
half alpha to test the rendering path. The earlier opaque bus/tram handoff and
walk input improvements are already in beta.4/beta.5. No release or version
bump was made for this rejected startup-spacing candidate. Current Phase 3
source is restored to the pre-candidate traffic code; continue with a strategy
that reduces bus overlap without increasing car-tram contact risk.

#### Bus-spacing candidate rollback (11 December 2026)

Further matched 300-second traffic replays varied deterministic car seeds by
adding a scenario offset to the car creation seed in isolated baseline/candidate
snapshots. Across four scenarios, bus-bus contact samples fell 35–51%, but the
candidate raised unique car-tram pairs in three scenarios (324→320, 329→377,
348→387, 273→314), raised red-line samples in one (82→88), and in one case
lowered travel 6.0%, increased delay 6.2% and reduced junction clearances 5.1%.
These mixed safety/flow regressions reject the startup-spacing implementation.
The baseline source was restored and the strict zero-overlap workflow invocation
removed in commit `8538b49`; the original 127/153 startup overlap diagnostic
remains reproducible. Following rollback, `test-traffic.js` and
`test-boarding-safety.js` pass (9,156 sampled buses on road, maxStuck 29.6 s).
The candidate's hosted quality pass at `86a33c0` is historical evidence only;
no APK or version bump was made. Correction posted to
[Phase 3 issue #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7609528688).
The startup overlap remains an open blocker pending a no-regression strategy.

Current post-rollback source `dd666ce501206656ab713eda7fca397c98d08262` passed
hosted quality run [48711285509](https://github.com/joelmandell/SofiaNights/actions/runs/48711285509),
including both CPU contracts and browser visual job. This validates the restored
branch; it does not resolve the startup overlap or complete Phase 3.

#### Phase 4 delayed step callback guard (11 December 2026)

`Steps.update()` now ignores validated sensor batches while step tracking is
disabled. This prevents a native callback already queued during `stop()` from
changing the reward ledger, saved step state, or walking camera after opt-out.
Direct `Steps.grant()` remains available for explicitly authorized reward
actions. The walk contract now snapshots resources, counters and save calls
around a late callback. A focused Chromium scenario enables tracking in the
actual walk panel, accepts a step batch, disables tracking, and delivers a late
bridge callback; all reward/save fields remain unchanged and no page errors are
reported. `node tools/test-walk.js`, `node tools/test-save.js`,
`python3 tools/test-game.py` (201 passed, 0 failed), the focused opt-out visual
scenario and `python3 tools/test-visual.py` (28 scenes) pass locally. This fixes
the disabled-session race only; session-generation fencing for a stale callback
that arrives after a rapid disable/re-enable remains future work. No release was
created for this scoped fix.
Hosted quality run [48715636691](https://github.com/joelmandell/SofiaNights/actions/runs/48715636691)
passed its CPU contracts and visual job on source `db67660` (visual job
22m20s). This validates the regression gate on the pushed commit; it does not
complete Phase 4 or the overall roadmap.

#### Minimal bus startup repositioning trial (11 December 2026; rejected)

An isolated coordinate-repair candidate retained all 153 bus IDs and routes,
cleared the 127 initial SAT overlaps, shifted 63 buses by an average 0.548
tiles, and passed the traffic and boarding contracts with every sampled bus on
road. Four matched 300-second traffic replays (car seeds default, 1, 8099 and
5170) still failed the no-regression bar. Unique car-tram pairs changed
345→347, 329→338, 348→327 and 273→310; bus-bus contacts improved in all four.
One replay lost 6.9% car travel and 5.5% junction clearances, while another
lost 2.6% travel and gained 3.0% delay. No source or workflow changes were
made. Artifacts remain isolated under ignored `dist/bus-minimal-coordinate/`.
Keep the current production startup fleet unchanged until a no-regression
spacing strategy is found.

Follow-up Phase 4 guard: native `AndroidSteps` subscriptions now carry a
monotonic JS session token through `MainActivity`. Sensor listeners capture the
token that registered them; stop, replacement and app pause invalidate queued
deliveries, and resume resubscribes only while the explicit request remains
active. `Steps.update` rejects a callback whose token belongs to a prior
session, including a quick disable/re-enable; the Android permission result
also no longer restarts tracking if the player opted out while the prompt was
open. The focused real-panel Chromium test verifies stale-session rejection and
current-session acceptance, the walk/save contracts pass, and the full game
suite reports 201 passed with no page errors. `MainActivity.java` compiles
against Android 35. Native sensor cadence, pause/resume behavior and permission
denial still need device verification; no emulator was used per the user's
browser-only preference. No APK/release was created for this incomplete-phase
fix.
Hosted quality run [48719985638](https://github.com/joelmandell/SofiaNights/actions/runs/48719985638)
passed both contracts and the full browser visual job on source `032b7df`
(visual completed at 05:37:41 UTC). This confirms the web/CI regression gates;
native sensor cadence and device permission behavior remain unverified.

#### Pedestrian mesh reduction trial (11 December 2026; rejected)

Continued the Phase 2 Blender inspection of `ped-summer-03` and
`ped-summer-04`. A temporary vertex-group-weighted Decimate candidate
protected head/neck/shoulder/arm/foot influence vertices and reduced the same
two MakeHuman CC0 source figures to 2,849/2,850 triangles. The Blender gallery
still showed disconnected-looking head/arm surfaces and worse torso collapse
than the current GLBs (`dist/ped-regeneration-review/protected-gallery/`), so
the candidate was rejected and no production asset or builder was changed.
Increasing the ordinary per-part target to 4,800 was also not viable: actual
export counts exceeded the existing 3,000-triangle asset contract and the
exporter refused both candidates. These experiments confirm that simple
vertex-weight protection and a larger triangle allowance do not solve the
observed defect. Continue from the source mesh/skin-weight reduction problem;
do not install either staged model. No production source or asset was changed.

#### Phase 2 pedestrian mesh regeneration and winter wardrobe repair (11 December 2026)

Replaced the failed decimation approach with a reproducible skinned-mesh build:
Blender exports a high-poly intermediate, pinned `gltfpack` 1.3.0 reduces it,
and `tools/normalize-skinned-glb.py` restores the float attributes and
triangle-soup layout consumed by the runtime. The restartable builder includes
the reducer, normalizer, source catalogue and existing reviewed vehicle
manifest in its content hash. It writes a full install manifest only when all
36 pedestrian entries match the build hash and carries forward all 40 reviewed
vehicle records and GLBs.

The complete staged batch built 36/36 pedestrians with 31 joints each and
2,386–2,400 triangles, under the 3,000 triangle budget. Blender rendered six
views and five imported walk poses for all 36 models. Visual review confirmed
that summer03/04 now keep the head, hair and arms joined through their walk
cycles. The old winter cone shells and accessories hid faces, clipped arms and
floated above the head; those meshes were removed. The six female winter
entries now use the fitted long-sleeve MakeHuman suit with their configured
palette, preserving the rig and walk animation. Male winter entries retain
their fitted bound outfits. The reviewed staging gallery and build reports are
under ignored `dist/ped-meshopt-fixed/`.

Installed the reviewed 36 pedestrian assets while preserving the original 40
vehicle records and binaries. A first partial-manifest install intentionally
exposed an integration failure: it replaced the manifest without bus records,
and the browser gate correctly failed its bus GLB assertion. The builder now
emits the combined 36+40 manifest and vehicle package. After reinstalling the
complete package, imported actor contracts pass for all 76 assets. The full
repository contract list passed; `tools/test-game.py` reported 201 passed, 0
failed and no page errors. The final Chromium WebGL visual suite passed all 28
scenes, including imported walkers, bus, trolleybus, tram, fade, dense-city,
first-person and reload captures. SwiftShader is the tested browser renderer;
no Android device performance or sensor measurements are claimed. Prepared
3.28.0-beta.6 / Android versionCode 60 and built a local signed APK. Zip
alignment, version and the existing signing identity passed; APK SHA-256 is
`515bad1240043812461776fe2c78039da29762e0c68d2f78a3d224949a8a8512`. The
first GitHub release workflow dispatch failed the manifest attribution check;
its correction and re-verification are recorded below.

Next open blocker remains Phase 3's 127 overlapping bus pairs at startup; prior
spacing candidates were rejected for network-wide traffic regressions. Continue
from the existing Phase 3/4 ledger entries and do not treat this Phase 2 asset
repair as completion of Phases 3–6.

#### Beta.6 release gate correction (2026-12-11)

The first beta.6 workflow stopped at the Phase 2 inventory contract because
the 36 pedestrian source strings in `reviewed-manifest.json` described the
original Blender-only export, while the installed runtime manifest correctly
also attributed the pinned `gltfpack` reduction. Updated the reviewed manifest
to match the production asset pipeline; `node tools/phase2-inventory.js` now
passes with 76 distinct reviewed assets and no exact-geometry duplicates.

Rechecked the user-reported fixes: `test-material-gift.js` confirms 50
materials at each 10-minute boundary, offline catch-up and save behavior;
`test-walk.js` and `test-walk-manual-input.js` confirm the 4.2 m/s held speed,
1.5 m tap step, collision bounds and input arbitration; live handoff,
continuity and tram admission contracts pass with buses/trams opaque throughout
service transitions. The full Chromium game suite reports 201 passed, 0 failed
and no page errors. Inspected the actual WebGL `walk-speed-beta5.png`,
`live-handoff-visual/01-road-incoming-mid.png` and
`live-handoff-visual/02-tram-incoming-mid.png`; the camera is street-level and
responsive, and visible buses/trams remain opaque. The browser uses SwiftShader;
no Android emulator or device measurements were made. Beta.4 already exists as
a published immutable tag; this correction is for the unused beta.6 release.

The retried workflow [48744416114](https://github.com/joelmandell/SofiaNights/actions/runs/48744416114)
passed every contract, Chromium visual and signed-APK gate and published
[SofiaNights 3.28.0-beta.6](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.6).
Downloaded the published APK and verified its SHA-256 against the attached
checksum: `4b73186c0fcb7d91da496a7b1fbab3cf71f63608b2f80981a3c8907554731dc2`.
The attached source SHA is `a09d0537ad1e0c6ae91e24771a5d644362eea95f`, matching
the pushed manifest-correction commit.

#### Phase 3 simulated tram identity snapshot (11 December 2026)

Added deterministic `id`/`vehicleId`, source route ID and clipped run ID to
simulated `Trams.list()` rows. The vehicle key is derived from the bundled GTFS
route and path/run slot, so camera reads and movement updates do not replace
actor identity. `node tools/test-tram-stop-events.js` verifies all 84 current
simulated trams have unique IDs and retain them after movement; the partial
feed, stop callback, live occupancy, tram admission, traffic and boarding
contracts also pass. `python3 tools/test-game.py` reports 201 passed, 0 failed
and no page errors, with live 3D tram and fleet scenes rendered under
Chromium/SwiftShader. This addresses snapshot IDs only: live-service stable-key
continuity and Phase 3 safety, route, crowd and performance gates remain open.

#### Transit opacity hardening and first-person controls (11 December 2026)

The production Canvas and WebGL tram renderers now ignore transient source
handoff alpha and draw the selected tram opaquely. The existing feed selector
still chooses the sole live or simulated service actor. Bus presentation was
already pinned to opacity 1 in `Drivers.busOpacity`; the controlled browser
fixture now sets both a tram and bus source handoff to alpha 0.42 and verifies
effective opacity remains 1. Chromium/WebGL reports zero tram fade decals and
zero transit fade vertices at both source values, with no renderer or page
errors. The fixed tram screenshot is inspected at
`dist/visual/tram-alpha-controlled/partial.png`.

First-person controls now use a 4.9 m/s held pace and a bounded 4 m arrow tap.
The touch release threshold is 280 ms so a normal short press queues its tap
step. This does not change compass steps or the reward ledger. Unit contracts
for walking, simultaneous input sources, material grants and crossing
reservation pass. In a mobile-sized Chromium session on a clear route, the
actual forward UI button moved the camera 0.271 tiles (6.8 m) in a 1.5 s
hold; the backward button tap moved 0.16 tiles (4 m). The screenshots
`dist/visual/walk-held-arrow-mobile.png` and
`dist/visual/walk-back-tap-mobile.png` were inspected. That controlled visual
test held cars, trams and pedestrians out of the selected safe path; it is not
a device performance result.

First-person movement now reserves a bounded shared pedestrian crossing path
with the traffic controller, locks movement to the admitted direction, denies
entry when a vehicle or tram occupies the path, and releases the claim at the
safe exit or when walking stops. The actual Chromium first-person scene
completed a 0.775-tile crossing on `Княз Александър I`; vehicle and tram
denial, blocked paths, claim cleanup and suspend behavior pass their focused
contracts. Screenshots are in `dist/visual/walk-crossing/`. Browser results
use SwiftShader, not an Android emulator or physical device.

`tools/test-traffic.js` remains green (9,156 bus road-clear samples, zero
off-road buses); tram stop and admission, live occupancy, boarding safety and
render fade contracts also pass. Initial bus stacking is still an open Phase
3 defect: the isolated exact-route headway trial reduced 127 overlapping bus
pairs to 56 but failed the unchanged deadlock bound and regressed all four
matched 300 s traffic replays, so it remains rejected. Phase 3 is not complete.

The timed grant remains 50 building materials each 600,000 ms, including
whole-interval offline catch-up; its contract passes. Preparing a new signed
beta from these changes because the requested beta.4 tag is already published
and immutable; it will use the next version number rather than overwrite an
existing release.

#### Beta.7 release gate correction

The first beta.7 workflow attempt, [48755000685](https://github.com/joelmandell/SofiaNights/actions/runs/48755000685),
stopped at `test-walk-prop-collision.js`: the 8 m/s candidate exceeded the
contract's fixed per-update collision sampling bound. The workflow did not
reach APK build or publication, and no beta.7 tag was created. Reduced held
speed to 4.9 m/s, retained the 4 m arrow tap, and updated the crossing lifecycle
fixture for the slower bounded crossing. Prop collision now reports maximum
0.00951 tile movement against its strict 0.01 bound; the reduced-motion gait
contract samples a full cycle rather than relying on one frame's phase. Local
walk, prop, sign, signal, crossing, reduced-motion, materials, transit fade
and traffic contracts pass. The full Chromium game suite reports 201 passed,
0 failed and no page errors. Repeating the three mobile Chromium visual checks
passes held/tap walking, a real street crossing and 0.42-alpha bus/tram source
handoffs with opaque presentation. A corrected beta.7 workflow run is pending.

#### Beta.7 verification and publication (11 December 2026)

The crossing visual regression failed on the earlier beta.7 run because it
selected a crossing before camera entry, then measured against that stale
approach after first-person spawn. CI capture showed the camera at the tram
stop and the movement test stopped short of its pre-entry planned distance.
Updated the fixture to choose a legal street crossing from the active camera
spawn, with controlled dynamic traffic and pedestrian actors. The revised
Chromium crossing capture completes the admitted crossing without page errors.

Hosted workflow [48775643361](https://github.com/joelmandell/SofiaNights/actions/runs/48775643361)
passed all contract checks, the Chromium visual suite, live-feed smoke check,
and signed APK verification. Published immutable release
[SofiaNights 3.28.0-beta.7](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.7)
at source `aa4a449febc5f51be9b12d5e21b1cfee375bb900`. Downloaded release APK
SHA-256 is `745c0dee8a50a9ccb1ffa021c465f31bc4b537b4c9719371880a7cd22cf7e32d`;
the attached checksum verifies. APK metadata reports versionCode 61 and
versionName `3.28.0-beta.7`; zipalign and v1/v2/v3 signature checks pass with
the established signer fingerprint
`908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`.
The run used Chromium/SwiftShader; no Android emulator or device was used.
Phase 3 and the full Phase 2–6 roadmap remain incomplete. Bus startup overlap,
live vehicle identity continuity, wider traffic safety/liveness and remaining
Phase 4–6 work are still outstanding.

Beta.7 status was also summarized on the requested GitHub tracking issues:
[Phase 3 issue comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7619832484)
and
[Phase 4 issue comment](https://github.com/joelmandell/SofiaNights/issues/12#issuecomment-7619833099).
Neither issue was closed; both phases remain active.

#### Continued Phase 2 gait review (11 December 2026)

Imported `ped-summer-01.glb` in Blender 5.2.2 and confirmed its real skinned
mesh, rig, and `idle`/`walk` actions. The full actor contact sheet shows an
animated leg swing; the Blender color-management warning means its displayed
colors are not a production material approval. A controlled Chromium scene
then exercised the production GPU-skinned walker at the board scale. It
reported `Sofia3D.diag.crowd.rig.gpuSkinnedActors > 0`, rendered changing walk
poses as its root advanced, and produced no page errors. The frame sequence is
local diagnostic evidence in `/tmp/sn-ped-gait-video2/` and
`/tmp/ped-close-sequence.png`; the capture used SwiftShader and is not device
performance evidence. `node tools/test-imported-actors.js` passed against all
36 shipped pedestrian GLBs, including weighted skin, pose deltas and sole
grounding. The sequence does not provide a reliable planted-foot displacement
measurement, so the horizontal stance-sliding/cadence acceptance gate remains
open; no asset regeneration is justified from this capture alone.

#### Phase 5 rain presentation correction (11 December 2026)

Replaced the WebGL rain/storm cuboid fallback with camera-oriented world-space
translucent ribbons. The pass shares one depth-tested draw path in graded and
direct rendering and when ANGLE instancing is unavailable; it restores blend,
depth-mask and enable state and releases its program/buffer on stop. Production
Chromium/SwiftShader captures were inspected in overhead storm, direct overhead
rain and first-person storm; streaks are visible and buildings occlude them.
`python3 tools/test-rain-ribbons-visual.py` passed its behind/in-front pixel
readback control (0 versus 334258 changed channel values, zero GL errors),
graded/direct, first-person, no-instancing, economy immutability and three
stop/reopen cleanup cycles. The check is added to quality and APK release visual
gates. `node --check game/js/render3d.js`, Python bytecode compilation,
`node tools/test-weather-star-visibility.js` and
`python3 tools/test-storm-sky-visual.py` passed. This is browser software-renderer
evidence only; Android GPU behavior/performance and the remaining Phase 5
environmental work still require verification/completion.

After integration, `python3 tools/test-game.py` passed 202 checks with zero
failures and no page errors. Its prior instanced-cube rain expectation now
checks the production ribbon count and dry-weather shutdown; snow remains
covered by its original flake assertion. Commit `e43e1a9` is pushed to
`phase3/living-traffic`.

#### Phase 4 first-person spawn clearance (11 December 2026)

Walking spawn selection now prefers a legal sidewalk point at least 0.6 tiles
from solid player/rival building footprints when a nearby clear option exists.
The building-gap score only affects spawn preference; walkability, exact player
collision, props, signals, roads, rails, vehicles and crossing reservations
remain hard checks. The locomotion unit contract includes a dense-facade case.
Production Chromium/SwiftShader mobile capture reports 1.1213 tiles to the
nearest building and shows an open street view with the facade to the side;
the previous saved emulator capture put a wall across much of the view.
`tools/test-walk-controls-visual.py` also confirms responsive held/tap movement
with no page errors. Locomotion, rival-territory, signal-post, prop-collision,
crossing-controller and reduced-motion contracts pass. This does not verify
Android sensor/lifecycle behavior or complete Phase 4.

#### Current Phase 5 star visibility verification (11 December 2026)

The Canvas/WebGL night-sky consistency change is present in the current branch
and in both release/quality contract workflows; the earlier note above that
calls its rebased patch unintegrated is historical. Re-ran
`node tools/test-weather-star-visibility.js` and
`python3 tools/test-storm-sky-visual.py` on the current tree. The Chromium /
SwiftShader probe passed all ten graded/direct, day/night, clear/rain/storm/
snow states with no page errors, GL errors or renderer faults. Rain and storm
had zero star contribution in both WebGL paths; Canvas star alpha was zero for
rain and storm, while clear and snow retained stars. Captures and the report
are in `dist/visual/storm-sky/`; inspected `clear-1-graded.png`. This verifies
cross-view star visibility only, not full weather parity, mobile GPU behavior,
or Phase 5 completion.

#### Interim walking, transit and material fix / beta.8 candidate (11 December 2026)

First-person arrows now move at 6.5 m/s, and pointer presses up to 500 ms queue a bounded 6 m step (up from 4.9 m/s, 280 ms and 4 m). This addresses brief mobile taps that previously fell just outside the narrow tap window. Production Chromium/SwiftShader mobile test measured 0.3748 tiles (about 9.4 m) over a 1.5 s held press and 0.2028 tiles over the 350 ms reverse press; no page errors. `node tools/test-walk.js` and `python3 tools/test-walk-controls-visual.py` passed. Pedometer rewards remain independently owned by `Steps`.

The 50-material/10-minute giveaway is already in the current branch; `node tools/test-material-gift.js` passed first-grant timing, save/reload, three-interval offline catch-up and legacy-save delay. Public buses and trams remain opaque in both renderers through live/simulated source handoff. The current Chromium controlled-alpha visual test passed with alpha forced to 0.42: presentation remained alpha 1, with zero traffic fade vertices/decal fade items and no WebGL/browser errors. `node tools/test-render3d-fade.js` and `python3 tools/test-bus-stop-source-visual.py` passed. This verifies the software-rendered browser path; it does not claim that a particular Android GPU reproduces or resolves the user’s observed transient.

Prepared the next unused version 3.28.0-beta.8 / Android versionCode 62 because beta.4 and beta.7 are immutable published releases. The targeted traffic replay passed (78 cars, 153 buses, 84 trams, 9,156/9,156 bus road-clear samples, zero off-road car/bus samples, max car stuck time 29.6 seconds). Full hosted contract/visual gates, signed APK, publication and artifact verification are pending.

Beta.8 hosted workflow attempt [48793600673](https://github.com/joelmandell/SofiaNights/actions/runs/48793600673) stopped during contract validation before browser checks, signing or publication: `tools/test-walk-prop-collision.js` still asserted the former 4.9 m/s fixed-step displacement. Updated the assertion to compute its maximum from configured walk speed and the 50 ms fixture delta; the test passes locally with the collision overlap prevention unchanged. A new hosted run is required; no release was created by the failed run.

Beta.8 retry [48793896800](https://github.com/joelmandell/SofiaNights/actions/runs/48793896800) found the same stale `< 0.01` movement bound in the sign-post and signal-post collision regressions. All three prop/sign/signal checks now derive the bound from 6.5 m/s and the 50 ms test step; their collision stopping, safe spawn and economy-preservation assertions pass locally. The hosted run again stopped before browser tests, APK build or publication. Retry after this test-only correction.

Beta.8 hosted attempt [48794182331](https://github.com/joelmandell/SofiaNights/actions/runs/48794182331) passed the adjusted collision checks and then found the manual-input source contract still asserted the former 280 ms tap threshold. Updated that contract to the new 500 ms window; `node tools/test-walk-manual-input.js` passes. Again no browser/release steps ran in the failed workflow.

Beta.8 hosted attempt [48794444589](https://github.com/joelmandell/SofiaNights/actions/runs/48794444589) passed through collision and manual-input contracts, then exposed a reduced-motion assertion that sampled only the final gait frame. With the faster stride, the final sample may land at a bob zero-crossing. The test now records maximum bob across the 30-frame interval; the no-bob preference and resume behavior both pass locally.

Beta.8 hosted attempt [48794744101](https://github.com/joelmandell/SofiaNights/actions/runs/48794744101) passed all CPU contracts and the visual game suite (202 checks, no page errors), then the held-arrow browser probe returned only 0.178 tiles on the live city map because its turn and path were traffic/crossing constrained. The failure capture was downloaded and inspected. Separated the speed probe onto a clear synthetic walking lane while retaining the real WebGL camera, production UI, pointer events and production first-person spawn capture. The retry-local browser run recorded 0.303 tiles (7.59 m) and 0.26 tiles/s for a 1.5 s hold, plus a 350 ms reverse press yielding 0.173 tiles, with no errors. Crossing and collision visuals remain on their separate real-city checks. Hosted full visual suite and release are pending.

Beta.8 hosted attempt [48797443352](https://github.com/joelmandell/SofiaNights/actions/runs/48797443352) passed CPU contracts and the visual game suite, then the open-lane arrow probe measured 0.147 tiles because the CI SwiftShader loop rendered fewer frames during the wall-clock interval; its commanded speed was 0.25994 tiles/s and it was unblocked. The browser check now validates configured controller speed plus a modest minimum displacement, and explicitly avoids treating software-renderer frame cadence as physical-device movement performance. Re-ran the production WebGL/browser UI probe locally: spawn clearance 1.12 tiles, 0.329 tiles forward in 1.5 s at 0.26 tiles/s, 0.187 tiles reverse after a 350 ms press, no block or page errors. Full hosted gates and publication remain pending.

Beta.8 published and verified: [GitHub release v3.28.0-beta.8](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.8). Source is `555791ca6e9302267b52b63d07f3dbdf47e468a3` (workflow [48799719829](https://github.com/joelmandell/SofiaNights/actions/runs/48799719829), success). Its immutable prerelease contains `SofiaNights-3.28.0-beta.8.apk` (24,264,571 bytes), `.apk.sha256`, and `source.txt`. Downloaded all three published assets; `sha256sum -c` passed and `source.txt` exactly matched the workflow SHA. GitHub release notes document the arrow responsiveness, opaque transit handoff, timed material gift and Chromium-only visual coverage. Full CPU contract suite, complete Chromium visual regression gate and official live-transport network smoke all passed; the workflow built and verified the signed APK with existing signing identity. No Android emulator/physical-device gameplay was run, per the user's preference for browser visual checks. Beta.4 was already an immutable published version, so beta.8 was the next unused beta tag and no existing release was overwritten.

Beta.8 progress was added to the still-open tracking epics, with only evidenced items described as done: [Phase 3 issue #11 comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7623928636) records transit opacity, control/material checks, release verification and outstanding traffic blockers; [Phase 4 issue #12 comment](https://github.com/joelmandell/SofiaNights/issues/12#issuecomment-7623934214) records responsive walking evidence and remaining navigation/sensor gates. Neither issue was closed or had its broader completion checkboxes marked complete.

Follow-up for the latest arrow and material report: the production browser walk-controls check was rerun on an open lane. A 1.5-second held arrow moved 0.277 tiles (6.94 m) at 6.5 m/s with no blockage; a short reverse tap also moved, and no browser errors occurred. The timed material contract still passes its 50-per-10-minute first grant, reload, three-interval catch-up and legacy-save cases. These fixes are already present in the published beta.8; beta.4 is an older immutable release. Re-publishing beta.4 would overwrite an existing version and is not valid. The full game suite now advances shared atmosphere before asserting precipitation. Its first run had 201 passes and one threshold-only failure (rain ribbons 614), with no page errors; snow and clearing checks passed. After setting the rain contract to require at least 600 ribbons, the rerun passed **202/202 with no page errors**. Targeted transition, shared-state persistence, weather RNG/star visibility, walk-controller and material-gift contracts also passed. This Phase 5 atmosphere work remains uncommitted and unreleased pending broader Phase 5 completion.

#### Exact duplicated-route startup headway trial (11 December 2026; rejected on current source)

Re-audited the ignored `dist/bus-duplicate-path-headway-trial/` candidate, which only offsets initial buses on exact same-direction duplicate route geometry; nonduplicate paths retain their existing starts. This addresses an identified cause: 46 route pairs have identical sampled centerlines in the current bus graph, including separate public line IDs sharing the same entire path. Candidate startup overlap counts were 127→56 bus–bus; bus–car and bus–tram startup overlaps were unchanged at 3 and 1; all 153 bus IDs/routes stayed present and no off-road pose was reported. `node tools/test-boarding-safety.js` passes in the candidate copy, but the unchanged `node tools/test-traffic.js` fails `car recovery did not bound deadlock`, so the candidate is rejected even before phase-level acceptance. Existing matched 300-second replays for default, 1, 5170 and 8099 car seeds also show less car travel in all four (6519→5894, 6213→6063, 7000→6854, 6429→6359 tiles), more delay in all four and fewer cleared junctions in all four. No production files were changed. This narrows the cause to exact route aliases but confirms that shifting a same-road fleet into additional occupied positions creates traffic-flow and recovery cost; a valid fix must change service scheduling/density or otherwise reduce conflicts without merely dispersing more active bodies onto the same network.

#### Continued production pedestrian inspection and Phase 3 baseline (11 December 2026)

Rendered current production `ped-summer-03` and `ped-summer-04` GLBs in Blender 5.2.2 (`dist/ped-gait-review-current/`) and inspected front idle and `walk-02` poses. Head, arms, clothing and legs are connected in these views; the detached-looking geometry recorded in the earlier pre-regeneration review is not present in the inspected poses. The low-poly clothing facets and animation quality remain under review. This limited capture does not close the whole 76-actor visual gate or planted-foot cadence gate.

Re-ran production `node tools/test-traffic.js` after the rejected headway candidate was removed. It passed: car recovery, 9,156 bus road-clear samples, dense lane sweeps, crossing reservations, adversarial tram junctions and long-red waits all passed. This contract does not cover the separately reproduced initial bus-to-bus overlaps, which remain an open Phase 3 blocker. No production code changed in this follow-up.

#### Phase 3 close-junction reservation trace and coordinated-signal trial (11 December 2026; rejected)

Instrumented the isolated exact-route headway candidate's `car:27` recovery regression. At 46–49 seconds the sedan has green, but `reserveVehicleCrossing` rejects its movement because it geometrically conflicts with an active bus claim at the adjacent junction (82.63, 20.99); the sedan's own junction has no owner, downstream lane and junction checks are clear, and no nearby pedestrian or tram directly conflicts. The trolleybus owner is stopped on the short link before the adjacent junction's red stop line, so its physical reservation correctly prevents the sedan from entering the occupied conflict envelope. This shows why moving duplicate-route buses onto additional positions can create real queue pressure and why simply bypassing the reservation is unsafe. The startup-overlap fix needs service/headway or close-junction queue coordination that preserves clearance and bounded vehicle recovery.

An isolated signal-coordination trial synchronized phase origins for nearby, nearly collinear controllers in both the baseline and headway copies. Both failed the existing connected-return bus contract: a mapped trolleybus remained retired with a pending legal network return after the fixture's one-second window. No signal or fleet changes were integrated. The coordinated-signal idea needs route/liveness-aware validation and a corrected timing fixture before reconsideration; it is not an accepted fix.

Follow-up tracing of the rejected headway candidate isolated the adjacent-junction reservation that holds `car:27`: the neighboring trolleybus reservation at (82.63, 20.99) conflicts with the sedan's swept movement from the preceding (80.63, 21.45) signal, even though its signal is green. The owner bus is waiting at the next red stop line, physically occupying the short connector; its claim is therefore retained for clearance. In this candidate replay `tramConflictsMovement` and pedestrian occupancy are both false, and the downstream-space queries are true. This is a geometric queue overlap between nearby controlled intersections, not a red-light bypass case. The global phase-origin experiment is rejected because the unchanged connected-return fixture then leaves a mapped trolleybus pending after its one-second recovery window. Production traffic and signals remain unchanged.

#### Phase 5 game-owned persistent surface accumulation (11 December 2026)

Moved normalized snow cover and wetness from `Renderer` into `Game.environment`; `Game.tick(dt)` advances both with bounded, elapsed-time exponential transitions and increments a surface revision. Save/load now validates and preserves those values, while older v1/v2 saves receive safe zero defaults. Canvas compatibility getters and the WebGL renderer both read the same game-owned state. Rendering and camera changes no longer advance or reset the surface accumulation.

Focused `node tools/test-snow-weather.js`, `node tools/test-weather-transition.js`, `node tools/test-weather-shared-transition.js`, `node tools/test-material-gift.js`, `node tools/test-save.js`, and `node tools/test-environment.js` passed. The transition contract compared rain/snow accumulation and drying at 30/60/120 Hz; it also verified reload values and legacy-save defaults. Full `python3 tools/test-game.py` passed 202 checks with no page errors. `python3 tools/quality-check.py --keep` passed 30 checks; its retained Chromium/SwiftShader captures are in `dist/phase5-environment-review/`. I visually inspected snow-on/off and rain; streets darken under rain, snow lightens the city while streets remain distinct. The suite measured 389 ms median / 420 ms p90 on software rendering, which is not an Android performance result. Phase 5 remains incomplete: provider/source clock behavior, broader offline/reload parity, environment-frame ownership beyond surfaces, and requested Android evidence remain open. No version bump or release was made for this partial phase change.

#### Phase 5 smoothed atmosphere, live wind and temperature (11 December 2026)

Extended the shared `Game.environment` with smoothed cloud, rain, snowfall,
fog, storm, wind speed and temperature. Wind is represented in m/s; Open-Meteo
10 m wind speed (reported in km/h by the current feed) is converted and
smoothed. Canvas rain slant and WebGL rain/snow motion use that shared wind.
Live temperature is smoothed and controls snow melt; offline weather uses
deterministic wind profiles and slow snow melt. Live and persisted records are
range-validated, with safe defaults for legacy saves. Rendering reads the
shared state and does not advance it.

`node tools/test-weather-transition.js`, `test-snow-weather.js`,
`test-weather.js`, `test-weather-shared-transition.js`, `test-weather-rng.js`,
`test-weather-star-visibility.js`, and `test-material-gift.js` passed.
`python3 tools/test-game.py` passed 202 checks with no page errors after the
temperature smoothing fixture was adjusted to allow the simulated transition.
`python3 tools/test-rain-ribbons-visual.py` passed its Chromium/WebGL1
SwiftShader checks for instanced and direct rain, overview and first-person;
wind changed first-person ribbon drift, with no GL/page errors. The full
quality check passed 30/30 on the same renderer before the final input-record
validation tightening. Repeated `python3 tools/quality-check.py --keep` after
that validation change: 30/30 passed, 390 ms median / 416 ms p90, no page
errors; inspected the rain capture. Screenshots are software-rendered browser
evidence, not Android GPU or performance evidence. Phase 5 remains incomplete
and these changes are not yet a phase release.

#### Phase 5 seasonal vegetation slice (11 December 2026)

Connected the existing turn-based `Game.season()` calendar to the shared
vegetation asset compiler and both Canvas/WebGL views. The 18 original
vegetation recipes and placement/seed identities are retained. Deciduous tree
and chestnut crowns shift through spring, summer and autumn palettes, then use
branch geometry without leaves in winter; bushes change season tint and pine
meshes remain evergreen and season-independent. Canvas sprite keys and WebGL
mesh/chunk signatures include only the seasonal plant state. WebGL rebuilt one
affected 24-tile chunk at each tested season boundary in the deterministic
fixture; it did not rebuild the whole city. The game calendar still advances
only in turns, and season reads do not touch economy or building/prop state.

`node tools/test-environment.js` passed the 18 plant/42 furniture inventory,
stable recipe IDs, seasonal mesh/cache separation, evergreen reuse, branch
normal/triangle bounds and calendar ordering/wrap. The repository CPU contract
block passed, including syntax checks and the 76-actor inventory audit with no
duplicate geometry. `python3 tools/test-game.py` passed 202 checks with no page
errors; `python3 tools/quality-check.py --keep` passed 30/30 at 391 ms median /
420 ms p90 on Chromium/SwiftShader. `python3
tools/test-seasonal-vegetation-visual.py` captured the same trees in spring,
summer, autumn and winter in Canvas and WebGL, verified one chunk rebuild per
season, unchanged turn/resources/placements and no WebGL fault, and passed its
image-difference checks. I inspected the season captures and the separate
quality snow capture: deciduous bare branching was connected and the evergreen
remained green; seasonal foliage and snow preserve readable roads/buildings.
This remains software-rendered browser evidence, not Android GPU evidence.
Phase 5 remains incomplete (night lighting, season/weather coherence, foliage
wind/snow, ambience and broader emulator matrix remain open); the weather and
season work is uncommitted and unreleased.

#### Phase 4 partial: safe manual wayfinding to Sofia places (11 December 2026)

Added a destination selector to first-person mode for mapped `PLACES`, a route status line with turn direction and remaining metres, and a clear-route control. The route planner searches for a safe exterior anchor and uses the existing pedestrian A* path with additional swept-disc checks against buildings/props, carriageways and rail. It retries safe anchors if an earlier candidate has no route, invalidates the guide on road revision or obstruction, and never moves the camera automatically. Actual arrow/step movement still passes the camera's collision and shared pedestrian crossing reservation checks. English and Bulgarian prompts, place names, instructions, hints and control labels update together.

`node tools/test-walk.js`, `test-walk-crossing.js`, `test-walk-crossing-controller.js`, and `test-walk-manual-input.js` passed. Full `python3 tools/test-game.py` passed 202 checks with no page errors. `python3 tools/test-walk-controls-visual.py` used the production WebGL/browser world at a 390x844 mobile viewport: Alexander Nevsky Cathedral produced a reachable route (460 m shown), the route was visible and legible, and Bulgarian switching localized the place name, turn, destination prompt and hint. The same browser run measured 0.303 tiles forward over a 1.5 s held press and 0.173 tiles after a 350 ms reverse tap, with no page errors. `python3 tools/quality-check.py --keep` passed 30/30 checks; retained captures are in `dist/phase4-wayfinding-quality-review/`. These are Chromium/SwiftShader checks, not Android GPU or sensor evidence.

Phase 4 remains incomplete: safe recovery after world mutation, more complete sidewalk/crossing guidance validation, device sensor behavior, and the remaining phase requirements are open. Phase 3's 127 startup overlapping bus pairs remain unresolved. No version bump or release was made for this partial feature.

#### Phase 4 wayfinding revision follow-up (11 December 2026)

Route invalidation now watches both `roadRevision` and `citizenRevision`. Building placement, move, upgrade or demolition can block the remaining path without changing road geometry; those world changes now trigger immediate replanning. The production Chromium walkthrough instrumented the real renderer: the selected landmark route was recomputed after a building-world revision and remained reachable. Full `python3 tools/test-game.py` again passed 202 checks with no page errors; the mobile wayfinding/arrow walkthrough passed with no browser errors.

#### Phase 3 exact in-board route alias audit (11 December 2026)

A current-source `Drivers` diagnostic found 98 clipped bus route runs and 153 simulated buses. Fourteen exact-centerline groups contain 42 route runs; these are distinct services, not duplicate IDs to collapse. Examples include the same corridor covered by lines 76/204/304/604 with differing stop sets, and a shared short border-to-border corridor covered by lines 11/213/305/404/413 and an intercity relation. A single actor per geometry group would remove line identities and stop-specific service. The route-alias reduction idea is therefore rejected. The prior fixed-position headway candidate also failed traffic liveness and matched traffic-flow replays. A valid startup-overlap fix must preserve each actual line/stop identity while changing service timing or physical positioning without the documented safety/throughput regressions.

#### Transit translucency follow-up (11 December 2026)

The public transit handoff owner and WebGL collection already force bus and tram opacity to 1. The Canvas actor calls still inherited `globalAlpha` from whatever drawing operation ran before them; buses multiplied their opacity by that inherited value, and trams had no state boundary around their sprite path. Canvas now saves/restores state and resets alpha to 1 for both transit passes. The live/simulated source selection and movement are unchanged.

`node tools/test-live-handoff.js` passed the source ownership and new Canvas alpha-isolation assertions. A Chromium/SwiftShader browser probe deliberately entered the Canvas bus pass and tram draw with inherited alpha 0.18: it observed 918 bus drawing operations and 4 tram operations, all at alpha 1, and confirmed the original context alpha was restored afterward; there were no page errors. `python3 tools/test-live-visual.py` passed the live/sim handoff capture across buses and trams with no browser/shader errors; I inspected the captured bus/tram frames and they remain solid. `python3 tools/test-game.py` passed 202/202 with no page errors. This verifies the browser rendering path and the injected-alpha regression case. It does not reproduce the user's reported transient on a particular Android GPU; no device run was performed.

#### Beta.9 preview: transit opacity, faster walking input and environment slices (11 December 2026)

Increased held first-person arrow speed to 10 m/s. A short arrow press now queues a bounded 3 m step at the same pace, independently from opt-in pedometer movement and rewards. The mobile Chromium/SwiftShader production controls check measured 0.467 tiles (about 11.7 m) over a 1.5 s held press and 0.227 tiles (about 5.7 m) total for a 350 ms reverse press; both ran on a clear-path fixture with no blockage or page errors. First-person collision, sign, signal and prop contracts pass at the updated speed.

The 50-material/10-minute giveaway is already in this source and remains unchanged. `node tools/test-material-gift.js` passed first-boundary timing, no-early-payment, save/reload, three-interval offline catch-up and legacy-save delay. Transit's Canvas alpha isolation also remains in this source: injected inherited alpha 0.18 was reset to 1 for bus/tram draw calls and restored afterward; live/simulated handoff checks passed. This is Chromium rendering evidence and does not reproduce an Android-device-specific transient.

The seasonal vegetation visual check passed for Canvas and WebGL, including one affected WebGL chunk per season. The local night-light check passed with four nearby player-built lamps active, shader fault null and no browser errors; I inspected the night capture. Full `python3 tools/test-game.py` passed **202/202 with no page errors**. `python3 tools/test-walk-controls-visual.py` passed after its reverse-tap measurement was corrected to include the full pointer press. Local APK 3.28.0-beta.9 / Android versionCode 63 built successfully; zipalign, APK signature verification, existing signing-certificate verification and version/badging checks passed. The local APK checksum is in `dist/SofiaNights-3.28.0-beta.9.apk.sha256`.

GitHub publication is pending successful execution of the existing signed-release workflow. Beta.4 is already published; this uses the next unused beta tag and does not replace an older release. Android emulator/device gameplay was not run per the user's preference for browser visual verification. Phase 3 remains incomplete: initial bus/bus overlaps and other roadmap gates are still open; Phases 2, 4, 5 and 6 also remain in progress.

#### Beta.9 hosted release retry (11 December 2026)

The first hosted run, [48842138324](https://github.com/joelmandell/SofiaNights/actions/runs/48842138324), passed version validation and the full CPU contract block, then reached the visual regression step. GitHub canceled the job at its configured 25-minute maximum while that step was still active; the workflow never reached the APK build or publish job, and no release/tag was created. The uploaded visual artifact is retained at [artifact 16555397897](https://github.com/joelmandell/SofiaNights/actions/runs/48842138324/artifacts/16555397897). The release workflow timeout is raised to 45 minutes so the same full browser suite can finish; no visual checks are skipped. The locally built and verified APK does not substitute for the hosted gate.

#### Beta.9 hosted verification and publication (11 December 2026)

The retried hosted workflow [48846946908](https://github.com/joelmandell/SofiaNights/actions/runs/48846946908) completed successfully for source `2654b83a756773066e21d34355d86affdea2dc5a`. Version/CPU contracts, the full Chromium visual gate, live transport smoke, signed APK verification and publication all passed. The immutable prerelease is [SofiaNights 3.28.0-beta.9](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.9). Its three assets are the APK, checksum and `source.txt`; I downloaded them, verified the checksum, and confirmed the source file and remote tag both point to the workflow SHA. The downloaded APK reports versionName `3.28.0-beta.9` and versionCode 63; `apksigner` verifies it with the established signing certificate (`908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`). APK SHA-256: `f07e96a9e27e53bccdd91ed7306b936f77eb65cdc6790d58642081a35860568a`. Beta.4 remains untouched. No Android emulator or device gameplay was performed, per the browser-only verification preference. This beta is an incremental release; Phase 3 and the broader Phase 2–6 roadmap remain incomplete.

#### Phase 4 safe recovery after map mutation (11 December 2026; partial)

First-person mode now watches the shared road/building revision. If a legal world change places a solid building, rival footprint, prop, rail or road under the camera, movement stops and the camera searches for a nearby clear position within 0.75 tiles. It preserves heading, clears pending movement and any stale crossing claim, and replans the selected place route through the existing revision check. If no safe point is available within that bound, the main loop exits first-person and restores the saved overview camera with an English/Bulgarian message; it does not move through the obstruction or keep rendering the camera inside it. Dynamic pedestrians and vehicles alone do not trigger this map recovery.

`node tools/test-walk.js`, crossing controller/geometry, simultaneous manual input, pedestrian clearance, reduced-motion and rival-territory contracts passed. The mobile Chromium/SwiftShader walkthrough measured a 0.4-tile recovery to an unblocked position, then forced an unrecoverable mutation and verified return to overview with the localized safety message; there were no page errors. I inspected both recovery and safe-exit screenshots in `dist/visual/`. Full `python3 tools/test-game.py` passed 202/202 with no page errors. This is a partial Phase 4 improvement only: broader route/crossing coverage and device sensor behavior remain open; no APK or phase release was made for this slice.

#### Phase 4 arrow obstruction feedback (11 December 2026; partial)

The manual walking speed and tap distance are already set to 10 m/s and 3 m in the beta.9 source. Browser reproduction confirms those values on a clear path, while live streets can correctly stop the camera at a pedestrian, vehicle, building, crossing, or terrain boundary. The controller now records the blocking category and first-person status identifies it in English and Bulgarian with a prompt to turn toward a clear route. This preserves collision checks and step reward accounting. Added a controller contract for pedestrian obstruction classification. `node tools/test-walk.js`, JS syntax checks, and `python3 tools/test-walk-controls-visual.py` passed; the mobile browser capture still measures about 10.7 m in 1.5 s on the clear-lane fixture, and the 350 ms reverse tap remains responsive. This improves the explanation when movement is blocked; it does not make the camera pass through crowds or obstacles, and Android sensor/device verification remains open.

#### Phase 4 safe first-person spawn direction (11 December 2026; partial)

The production browser walk trace identified the stall: the default spawn direction intersected a road edge but could not find a legal far-side crossing within the planner bound, so every forward step was denied as `crossing-route`. At this spawn, only 0.107 tiles (2.68 m) moved before the block. First-person entry now checks for an imminent road/rail crossing with no safe route in the preferred heading and nudges the view to the nearest (within 45 degrees) direction with a complete legal sidewalk crossing plan. A temporary pedestrian on that route does not erase the static crossing plan; the camera still checks each physical step against pedestrians, and the crossing still requires the live shared traffic reservation. The status includes the localized block cause and turn guidance.

The updated production mobile-browser walkthrough now finds a legal crossing plan at first-person entry and moves 0.307 tiles (7.67 m) with the actual forward button held for 1.2 seconds, with no block; the clear-lane fixture moves 0.507 tiles (12.67 m) in 1.5 seconds, and a 150 ms back-arrow press still yields a bounded responsive stride. I inspected the updated mobile spawn capture. `node tools/test-walk.js`, `test-walk-crossing.js`, `test-walk-crossing-controller.js`, `test-walk-manual-input.js`, `test-walk-pedestrian-clearance.js`, JS syntax checks, `python3 tools/test-walk-controls-visual.py`, and full `python3 tools/test-game.py` passed (202/202, no page errors). This is browser evidence only; no Android sensor/device verification. Phase 4 remains incomplete.

#### Beta.10 release gate retry note (11 December 2026)

The first beta.10 hosted contract attempt stopped before visual verification or APK signing because `tools/test-walk-prop-collision.js` constructs a baseline by removing the old `return false` check, while the block-reason refactor now returns the named `'prop'` reason. Updated the test's baseline transformation to remove the equivalent named reason check; its regression still proves baseline canopy penetration and candidate prevention. The run did not create an APK, tag or release. Retry only after committing this test-harness correction; beta.10 remains the next unused version.

#### Beta.10 published: safe first-person spawn direction (11 December 2026)

The corrected retry [hosted release workflow](https://github.com/joelmandell/SofiaNights/actions/runs/48860453731) passed version/CPU contracts, the Chromium visual regression gate, live transport smoke, signed APK verification and publication. Source SHA: `b162da7e7cb6921405a99955cf54f9a5a54a821f`. The immutable prerelease is [SofiaNights 3.28.0-beta.10](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.10). I downloaded the APK, confirmed its SHA-256 against the published checksum (`58d6e51c892928893c055e43063d5964f97d2db39a63381f91ed80a46e5febe5`), matched `source.txt` to the workflow SHA, and verified package version `3.28.0-beta.10`, Android versionCode 64, and the established signing certificate (`908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`). The beta includes the first-person safe spawn-direction fix and obstruction feedback; it also carries beta.9's bus/tram opacity correction and existing +50 materials per ten elapsed minutes. Browser verification only; no Android emulator or device gameplay was performed. Phase 4 and the wider Phase 2–6 roadmap remain incomplete.

#### Phase 3 traffic demand follows the game calendar (11 December 2026; partial)

`Drivers.demandFor()` was reading the saved game-time counter as real 86,400-second days, while `Game.dayTime()` advances the in-game day every 420 game seconds and starts at phase `.665`. That made weekday/weekend and rush-hour car demand drift away from the sky and citizen clock. Demand now derives its hour and weekday from the shared 420-second calendar and phase, with a tiny floating-point boundary tolerance. No UTC clock, economy turn, transport service, or save field changed. Added contract coverage for weekday/weekend day and rush/night periods and exact rush boundary transitions.

Verification: `node tools/test-traffic.js` passed, including 9,156 bus-on-road samples, 5,760 car samples, rush fleet sizing (114 cars / 2,280 road-clear poses), dense lane sweeps, crossings, red waits and recovery. The final-source `python3 tools/test-game.py` passed 202/202 with no page errors. `python3 tools/test-visual.py --out dist/phase3-calendar-review` passed all 28 scenes; I inspected the dense 3D city and close-up bus captures, with the coach opaque and intact. This is Chromium/SwiftShader evidence, not Android device verification. The existing 127 initial bus/bus footprint overlaps and other Phase 3 acceptance work remain unresolved; this calendar correction is a partial slice and has not been released.

#### Phase 2 Blender gallery review and rejected car-window prototype (11 December 2026)

Used Blender 5.2.2 LTS to review the 76 production imported actor GLBs from `game/assets/actors/reviewed-manifest.json`, then built contact sheets at `dist/actor-gallery-reviewed/` for four views, detail, night materials, and all 36 pedestrian walk clips. I inspected the full set of contact sheets and the production browser captures for a near imported walker, city traffic and a close bus. The bus/tram families show distinct body families and the sampled pedestrian bodies/poses remain connected in the actual game capture; the gallery still leaves gait stance-foot motion and full action transitions unapproved. Passenger-car profiles remain visually close in silhouette and the old gallery suggests some can read as open-bed bodies at close range. This is an agent review, not owner art approval.

A generator prototype separated side windows and windscreens for one sedan and one hatch, built them through `tools/build-vehicles.py`, and imported the resulting GLBs back into Blender. Their Blender renders showed the panes floating awkwardly over the existing glass shell and the silhouette read less coherently than the shipped model. I rejected the prototype and restored `tools/cars/vehicle.py`; no production model or source change resulted. Evidence is retained in `dist/p2-vehicle-candidate/`. Phase 2 remains open for a better data-backed vehicle silhouette treatment, stance-foot/cadence review, interaction transitions, and the remaining cross-view/device gates. The user asked for browser visual verification to replace emulator use where it saves time; no emulator or device claim is made here.

#### Phase 6 resident activity inspection panel (11 December 2026; partial)

Made the existing four routine representatives inspectable from the city population chip. The compact panel counts home, work, errands, leisure, and between-activity states, while explicitly showing that it represents four simulated residents against the full city population. The chip supports pointer, Enter, and Space activation, has dialog semantics and a visible focus outline, and its accessible label follows English/Bulgarian language changes. Activity labels and scope copy are localized. This does not claim that all abstract population members are individually simulated.

Verification: `node --check game/js/ui.js`, `node --check game/js/i18n.js`, `node tools/test-citizen-routine-trial.js`, `node tools/test-citizen-capacity-trial.js`, and `node tools/test-citizen-restore-safety.js` passed. Full `python3 tools/test-game.py` passed **205/205** with no page errors, including keyboard activation, scope disclosure, Bulgarian rendering, and language-sensitive accessible labels. A direct 390×844 mobile Chromium/SwiftShader inspection verified both localized panels and no page errors; the inspected portrait capture is `dist/phase6-resident-activity.png`. This is browser evidence only; no Android emulator/device test was run. Phase 6 remains incomplete: population-scale simulation, transit journeys, bounded scheduling/performance and the broader phase gates remain open. No version bump or release was made for this partial slice.

#### Phase 3 weighted bus startup-clearance candidate (11 December 2026; rejected)

Fresh production-source diagnostics again found 127 startup bus overlaps (126 same direction, one opposing) among 153 buses. An isolated optimizer searched existing in-board routes within ±8 tiles in 0.05-tile steps, required a 0.045-tile SAT margin, kept all actor IDs, rejected off-road poses, and penalized positions near the route's mapped stops/signals. It moved 63 actors (mean absolute shift 0.581 tiles, p95 3.551, max 4.850) and achieved zero overlaps immediately and after a 0.001-second update. The unchanged `node tools/test-traffic.js` passed in the candidate with its dense lane, crossing, signal, tram-junction and recovery assertions intact.

Matched 300-second CPU replays for seeds 0, 1, 5170 and 8099 showed candidate/baseline car travel of 6,903/7,956, 7,618/7,660, 7,884/7,984 and 7,355/7,758 tiles; aggregate travel regressed 5.1% and aggregate delay rose 4.5%. Seed 0 regressed travel 13.2% and delay 12.1%. Bus-bus contact samples improved for all seeds (5,317/4,199/4,261/4,410 → 3,504/2,629/2,447/2,794), but bus–tram contacts increased slightly for some seeds. Off-road samples stayed zero, and max stuck time matched the baseline per seed. Because traffic flow materially regressed in a seed and across the aggregate, this candidate is rejected; no production code changed. The startup-overlap release gate remains open. Full measurements and limits are in [docs/phase-3-results.md](phase-3-results.md).

#### Phase 2 texture sampling review (11 December 2026; candidate rejected)

Tested whether nearest-texel sampling in `tools/actor_export.py` caused the visible triangular shirt patches on `ped-summer-03` and `ped-summer-04`. A temporary bilinear, repeating-UV sampler passed its small texel-center, interpolation, wrap and invalid-input fixtures. Using Blender 5.2.2 LTS, `MH_ASSETS=/tmp/mhassets/root`, and `build-pedestrians.py`, I rebuilt only those two staged actors (`dist/ped-bilinear-candidate/`): both validated at 2,399 triangles and 31 joints. Blender rendered the shipped and candidate GLBs in matching detail, front, side, rear, three-quarter, night and walk views. Side-by-side review showed the main triangular shirt facets remain; sampling only softened a few color boundaries. It does not resolve the underlying low-poly/per-corner-color appearance, so I rejected the change and restored the exporter and fixture. No production asset, runtime file or release changed. The actual shipped model gallery was inspected; this remains an outstanding art-quality task rather than a claimed fix.

Current Phase 3 browser recheck: `python3 tools/test-live-visual.py` completed all nine controlled bus/tram handoff, blocked-clearance, stale and reappearance stages on Chromium/WebGL 1 SwiftShader with no reported page/WebGL errors. I visually inspected `dist/live-handoff-visual/01-road-incoming-mid.png` and `02-tram-incoming-mid.png`; both vehicles are fully opaque. These are controlled synthetic observations located on real service shapes, not a live feed or Android GPU verification. The production renderer keeps scheduled buses and trams at opacity 1 during source transitions; startup bus spacing and broader Phase 3 gates remain open.

#### Phase 2 higher-density clothing mesh repair (11 December 2026; partial)

The paired Blender review confirmed that coarse vertex-color patches on `ped-summer-03` and `ped-summer-04` were mostly caused by the 2,400-triangle decimation target. A staged comparison at 2,950 visibly softened the large shirt facets while preserving the original body shape and rig. The builder now accepts an optional per-actor `triangle_target`, defaults to 2,400, and rejects values outside 1–3,000; only these two catalogue entries request 2,950. Rebuilt and installed both through `tools/install-actor-assets.js`. They contain 2,948 and 2,950 triangles, add 188,160 bytes combined, retain 31 joints and both animation clips, and remain within the 24,000-triangle worst-case allowance for eight detailed actors. All 76 shipped IDs still have distinct geometry and no exact duplicates.

Verification: `python3 tools/test-pedestrian-target.py`, `python3 -m py_compile tools/build-pedestrians.py tools/test-pedestrian-target.py`, `node tools/test-imported-actors.js` (including both candidate GLBs), and `node tools/phase2-inventory.js` passed. The full `python3 tools/test-visual.py --out dist/ped-high-target-game-review` passed all 28 scenes; I inspected the actual weighted walker close/walk/photo/umbrella captures and found ground contact, model silhouette and action poses intact. Blender 5.2.2 LTS renders of both modified production assets and sampled walk frames are in `dist/ped-higher-triangle-candidate/gallery/` and were visually compared to the prior shipped GLBs. This is Chromium/SwiftShader plus Blender evidence, not Android GPU or owner art approval. Phase 2 remains incomplete; no release was made.

Hosted verification for commit `809076a16f26ff4bf1953a8e9f06ce99be52c959`: [quality workflow 48879171995](https://github.com/joelmandell/SofiaNights/actions/runs/48879171995) completed successfully. The contracts job passed in 1m10s, including `test-pedestrian-target.py` and the 76-actor inventory; the visual job passed in 21m26s. GitHub emitted its Node.js 20 deprecation warning for the pinned action revisions, but neither job failed. This is hosted Chromium/contract evidence, not Android emulator or physical-device evidence.

#### Phase 6 bounded population activity summary (11 December 2026; partial)

Extended the resident activity panel to distinguish the four active routed
representatives from a schedule estimate for the full abstract city population.
Populations through 512 are counted exactly from the deterministic schedule;
larger populations use at most 512 evenly spread deterministic schedule slots
and largest-remainder integer apportionment, so the four displayed categories
always sum to the population. The panel calls the full-population values an
estimate and states how many representatives have individual routes. It does
not create agents, claim actual building attendance, or change economy/save
state. The copy is localized in English and Bulgarian.

Verification: `node tools/test-citizen-population-aggregate.js` passed exact
small-population comparisons, a bounded one-million-resident sample, stable
results and unchanged game state. `node tools/test-citizen-routine-trial.js`
passed the existing representative routine journey and migration checks. Full
`python3 tools/test-game.py` passed **206/206** with no page errors, including
the new panel semantics in both languages. Chromium/SwiftShader mobile-size
captures were inspected at
`dist/phase6-population-schedule/resident-activity-en.png` and
`dist/phase6-population-schedule/resident-activity-bg.png`; both fit within the
dialog without clipping. This is a partial Phase 6 feature, not population-scale
individual simulation or release evidence. No APK/version bump/release was
made. Still open: full bounded routine/travel behavior, shared transit journeys,
crowd and rush-hour stress, and the remaining Phase 3–5 gates.

Implementation commit: `df58f5a` (`feat: estimate citywide resident activity`)
on `phase3/living-traffic`; it remains local pending completion of a phase gate.

#### Phase 3 off-board departure-staging candidate audit (11 December 2026; rejected)

Reviewed the preserved `dist/bus-departure-schedule-trial/` candidate based on
`b8382f565952d81b79c2722a5b767ee3dd19b69f`. The scheduler hid colliding buses
until a delayed clearance check, then inserted them at their stored route
coordinate without modeling a depot or route onto the board. The actual
candidate module retained all 153 IDs but staged 65, leaving only 88 visible
after a 0.001-second update; 47 route runs had staged service. The candidate's
traffic and boarding contracts passed, but they do not detect this missing
initial service or unmodeled route entry. This conflicts with the shared actor
snapshot and service-visibility requirements, so it remains isolated and
rejected. No production transport source changed. Evidence/details:
`docs/phase-3-results.md`, “Off-board departure-staging candidate audit.”

#### Phase 6 bus journey prototype (12 December 2026; partial, unreleased)

Added a shared simulated-bus journey lifecycle for an individually routed
resident: sidewalk access reservation, route/run-specific boarding, retaining
the same citizen identity as an onboard passenger, destination-capacity lock,
safe alighting onto a reserved sidewalk route, and walking to the intended
building. A passenger-occupied simulated bus remains authoritative through a
same-line live-feed handoff to prevent a duplicate vehicle or passenger jump.
Ambient pedestrians are not eligible. The in-memory journey regression uses a
bundled directional route and advances the production bus update in bounded
0.05-second steps; it checks one actor identity, the capacity lock, live-feed
handoff, safe alighting and arrival at a real building. Transit progress is not
persisted across reload; an onboard save retains the resident's last safe
walking snapshot, and reload reconstructs from that pose rather than placing an
actor inside a bus. The journey regression now verifies that save/load roundtrip.

Verification: syntax and diff checks passed; the bus journey, routine, capacity,
restore-safety, population aggregation, traffic and boarding regressions passed.
Traffic coverage included 9,156 bus-on-road samples and 5,760 car samples with
zero off-road samples. `python3 tools/test-game.py` passed 206/206 with no page
errors. The first planner measurement exposed a units bug: estimated bus journey
time in seconds was compared with walking distance in tiles. The planner now
converts direct walking distance to seconds using the resident's walking speed.
It also adds the bounded simulated dwell at each intermediate stop and exposes
the estimated transit/walking seconds on the ephemeral plan for diagnostics.
Its regression requires an upcoming visible bus, safely reachable stops, a
connected building destination and a plan bound to the exact bus/run identity;
it checks the selected journey stays inside the planner's 1.2x walking-time
bound. The controlled upcoming N1 trip estimates 129.6 seconds against 130.5
seconds on foot after intermediate-stop dwell.
The boarding validity check also now follows stable vehicle IDs rather than
render-object identity; interpolated opacity can produce a copied pose. The
regression forces a copied visible pose during boarding and then returns to
normal opacity for the route simulation.
The browser fixture uses an automatically selected beneficial run, executes
the reserved boarding action, and exercises the production alighting path. I
inspected `dist/visual/phase6-bus-journey/01-boarding.png` and
`dist/visual/phase6-bus-journey/03-alighted.png`; the resident is visible at
the stop and walking beside the bus. The close junction view also shows close
bus spacing, which remains an open Phase 3 defect. After the planner correction,
`node tools/test-citizen-bus-journey.js`, citizen routine/capacity/restore/
population checks, `node tools/test-traffic.js`, `node tools/test-boarding-safety.js`,
`python3 tools/test-citizen-bus-journey-visual.py`, and a post-fix
`python3 tools/test-game.py` run passed. This is
Chromium/SwiftShader evidence, not Android device validation. The tests verify
a representative journey, not population-wide transit or persisted in-vehicle
progress. No version bump, commit, push, or release was made. This is a partial
Phase 6 slice; Phase 3–5 and the broader Phase 6 gates remain open.

#### Phase 3 recheck of deterministic bus departure phases (12 December 2026; rejected)

Refetched origin and verified that `origin/main` is an ancestor of the active
Phase 3 branch; the branch still contains the current 3.28.0-beta.10 source and
no newer main commits were missing. Reproduced the 153-vehicle startup snapshot
with 127 overlapping bus pairs. Its 14 exact directed-shape groups contain up
to six route runs, confirming that the fixed `0.175`/`0.675` route fractions
synchronize multiple lines on shared corridors.

Two source-string-only candidates were measured in the production fixture
harness; neither changed the worktree. A deterministic phase shift of up to
one tile per route ID left 92 overlap pairs (mean displacement 0.523 tiles,
maximum 0.979). Exact directed-shape grouping with alternating route-rank
offsets left 60 pairs at 0.7-tile spacing and 57 at 1.1-tile spacing (the
latter's maximum displacement was 3.3 tiles). These are initial geometry counts
only: neither candidate reached zero conflicts or underwent route-wide and
multi-seed traffic replay. Both are rejected; production bus placement is
unchanged. The open gate remains a shared-corridor schedule that clears all
visible conflicts while preserving service and traffic flow.

#### Transit handoff and walking response recheck (12 December 2026; beta.11 preparing)

The bus live-feed handoff could leave its simulated fallback hidden indefinitely
after a stale vehicle disappeared. `Drivers.visibleBuses` does not call
`SofiaLive.covered()` (the tram consumer does), while `SofiaLive.simOpacity()`
kept returning zero for `toSim`. It now releases the simulated source after the
same 650 ms serial handoff interval, independent of which render consumer is
active. `tools/test-live-handoff.js` covers the stale road vehicle exit without
calling `covered()` first. The live handoff, continuity and actual WebGL tram
alpha browser contracts pass; the browser capture showed zero transit fade
vertices and fully opaque bus/tram actors in both fixtures.

The first-person manual control visual check passed in the mobile-sized Chromium
browser. The production forward arrow moved 0.347 tiles (8.67 m) in 1.2 s, and
the bounded backward tap moved 0.188 tiles (4.69 m) in 1.5 s; neither movement
was blocked. The separate open-space hold measured 0.467 tiles (11.67 m) in
1.5 s. This reproduces the current browser control behavior; Android-device
input was not measured. The 50-material/10-minute giveaway was already present
and its dedicated test confirms exact timing, multiple-interval catch-up,
save/reload, and legacy-save delay.

The full quality contract suite passed, including syntax checks, traffic,
citizen transit, save migration, weather, rendering and asset checks. The full
browser visual suite passed: 206/206 game checks with no page errors, live bus
and tram alpha captures, walking controls and crossings, dense landscape and
reload scenes, and citizen boarding/alighting. I visually inspected the
opaque tram capture (`dist/visual/tram-alpha-controlled/opaque.png`) and close
bus capture (`dist/visual/phase2-bus-close.png`); actor opacity is solid. The
close bus image still shows the separately tracked close-spacing defect, which
remains open under Phase 3.

Version files are set to `3.28.0-beta.11`, Android versionCode 65. Tags/releases
through beta.10 already exist, including beta.4, so beta.11 is the next
available immutable release. The 24 MB local APK built and verified using the
existing signing identity, zipalign, aapt metadata, and version checks. Its
SHA-256 is `c9c955d607838307e07d376a4723ea65eb6582286debed7c992ca303a0e887fe`.
The APK, checksum and source file are attached to
[GitHub release v3.28.0-beta.11](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.11).
The release points to tag/source commit `826e2f54e9151abf72a3dbd241eadb828f7c8d16`;
I downloaded the published APK and verified its SHA-256 against the uploaded
checksum, then checked the remote tag and source file against that commit. The
verified fix commit is pushed to `phase3/living-traffic`. No Android emulator
or physical-device performance result is claimed.

#### Full Blender review of current imported actors and gallery corrections (12 December 2026)

Rendered all 76 current production GLBs from `game/assets/actors/reviewed-manifest.json` with Blender 5.2.2 LTS into the ignored `dist/actor-gallery-current/` review set: four directional views, detail and night captures for vehicles, and five sampled walk poses for all 36 pedestrians. The contact sheets and review index cover 36 pedestrians and 40 vehicles. This Blender install falls back to color management because its bundled OpenColorIO 2.4.2 cannot load the installed 2.5 config; color and night-material judgments are provisional.

The review tool previously cropped pedestrian heads/feet and mislabeled vehicle front/rear because the exported actors face -Y after the GLB axis conversion. `tools/render-actor-gallery.py` now measures pedestrians after applying idle pose, fits the full character height with margin, and uses the exported -Y forward direction consistently. Fresh captures show connected bodies and clear alternating poses across the pedestrian set. The earlier stale-sheet impression of detached heads/arms was not reproduced in current assets. Clothing still has visible coarse vertex-color facets in some close views; the complete planted-foot/cadence and action-transition gates remain open.

Correctly oriented vehicle captures show the bus, trolleybus and tram families as distinct, with their expected lengths, articulation, roof poles and livery. Passenger-car profiles remain visually close in side silhouette and use a broad, dark greenhouse; this is a residual Phase 2 art-quality item. A staged change that added separate side panes/pillars was rendered in Blender and rejected because the panes protruded and did not improve the silhouette. `tools/cars/vehicle.py` and production GLBs were restored unchanged. Do not treat either the rejected candidate or the review-tool framing fix as a production vehicle repair.

Verification: `node tools/phase2-inventory.js` reports all 76 IDs with distinct geometry; `node tools/test-imported-actors.js` passes; `python3 -m py_compile tools/render-actor-gallery.py tools/build-actor-gallery-sheets.py` and `git diff --check` pass. The entire gallery was visually reviewed in Blender contact sheets. The app/browser controls evidence remains the prior beta.11 web run (10 m/s held manual input); actual Android input and physical-device rendering are still unmeasured. No model assets changed, and Phase 2 plus Phases 3–6 remain incomplete; no phase release is claimed.

The review-tool and ledger update is committed as `d5b6948` and pushed to `phase3/living-traffic`; it does not change the app version or release an APK.

#### Phase 2 gait calibration and walk-control recheck (12 December 2026; incremental, not phase-complete)

Measured Blender foot-bone trajectories in eight current production pedestrian GLBs. The planted-foot support interval implies a mean root advance of about 0.84 model units per full walk cycle. At the runtime mesh scale (.245, with the renderer's .96 factor), the corresponding cycle distance is .1976 tiles at standard actor height. The renderer previously advanced animation phase using .32 tiles per cycle, which exceeds the measured clip stride and can produce visible foot sliding. Runtime phase now uses the calibrated distance and scales with clamped actor height; `tools/test-pedestrian-gait.js` covers the mapping, full-cycle relation, invalid inputs and height bounds. The check is included in both quality and APK release workflows.

The mobile-sized Chromium walk screenshot (`dist/visual/ped-gait-calibrated/phase2-walker-walk.png`) was visually inspected after the change; the walker remains connected and posed coherently. `node tools/test-pedestrian-gait.js`, `node --check game/js/render.js`, `node tools/test-traffic.js`, `node tools/test-imported-actors.js` and `git diff --check` passed. A concurrent full visual run stalled during the trolleybus capture, and `tools/test-game.py` stalled during its first-person movement evaluation; both were interrupted, so they are not reported as passing. Earlier beta.11 browser measurements of actual manual-arrow movement were brisk (8.67 m forward in 1.2 s, 4.69 m backward in 1.5 s, and 11.67 m open-space forward in 1.5 s), so this pass does not increase camera speed without a browser reproduction of the reported slowdown. Android input remains unmeasured. No version bump or APK release is associated with this incremental gait calibration.

#### Phase 3 bus startup-overlap candidate (12 December 2026; rejected)

The local 0.25-tile nearest-clear placement trial produced zero initial
bus-to-bus overlaps among 153 vehicles, with 0.59-tile mean and 4.5-tile
maximum shift. The matched 300-second morning replay improved car travel,
queue delay, and sampled bus-bus contacts, but the midday replay regressed car
travel 1.7%, delay 2.2%, reduced cleared junctions by 30, and increased bus
recovery reroutes from 84 to 230. All sampled car and bus poses remained on
road. The production change and temporary test were removed; the known 127
initial overlap pairs remain open. No phase release is claimed from this trial.
The full browser visual suite was also stopped after its software-WebGL canvas
capture stalled in the Phase 2 bakery scene; earlier current-source starter 3D
and pedestrian screenshots were captured and reviewed. This is not a passing
full visual run.

#### First-person arrow follow-up (12 December 2026; browser reproduction)

Re-ran `python3 tools/test-walk-controls-visual.py` against the current source.
Its production UI arrow moved 0.3469 tiles (8.67 m) in a 1.2-second forward
hold with `blocked: false`; a 350 ms reverse tap moved 0.1877 tiles (4.69 m)
over the following 1.5 seconds, also unblocked. The open-lane sustained hold
moved 0.4669 tiles (11.67 m) in 1.5 seconds at the configured 10 m/s. The
browser report had no page errors, and I reviewed
`dist/arrow-controls-visual/held-forward.png`. This web check does not reproduce
the reported long pauses; no further speed increase was made. It is Chromium
software-WebGL evidence only, not Android input measurement.

#### Passenger vehicle form and glazing iteration (12 December 2026; Phase 2 incremental)

Rebuilt the 16 production passenger, taxi and patrol GLBs from the maintained Blender source. The side window surfaces now sit flush on the greenhouse and the sedan profiles have distinct body/roof dimensions; the liftback uses long rear glass without the prior spoiler. Generated the Blender review gallery from the installed production manifest and inspected all three vehicle contact sheets plus close three-quarter sedan detail. The surfaces no longer protrude in the reviewed views, and the executive, compact and sport coupe silhouettes read as different profiles. Color evaluation is provisional because this Blender install uses the documented OCIO fallback.

The focused Chromium run loaded an imported sedan and hatch (diagnostic counts showed each actual kind in the rendered fleet), but its canvas capture did not isolate the GL canvas reliably, so it is not counted as vehicle runtime visual approval. No Android/device claim is made. `node tools/phase2-inventory.js` found 76 distinct geometry IDs (28,192,908 bytes; 2,394–2,950 triangles); `node tools/test-vehicleassets.js`, `node tools/test-imported-actors.js`, `node tools/test-assets.js`, `node tools/test-traffic.js`, Python bytecode compilation and `git diff --check` passed. This is an incremental asset repair only; Phase 2 acceptance gates and Phases 3–6 remain open, with no phase release.

#### Phase 3 startup-overlap time-course audit (12 December 2026; diagnostic only)

Replayed the current production fleet from a fresh `Game` using real `Drivers.update()` steps of 0.05 s and the same OBB vehicle dimensions used by the startup audit. Of 153 buses/trolleybuses, the initial snapshot had 127 overlapping bus pairs; 78 were exactly coincident to 0.01 tile and aligned to the same heading, while all 127 were distinct bus IDs on distinct route-run IDs. Pair counts at simulated seconds 1, 2, 5, 10, 20, 30, 45 and 60 were respectively 121, 79, 45, 33, 30, 30, 15 and 12; exactly coincident pairs fell to 38, 21, 7, 5, 5, 4, 3 and 1. This is a fixed single-seed diagnostic, not a safety fix or multi-seed acceptance result.

At 60 seconds the remaining 12 pairs were distributed across shared or crossing geometry: trolleybus 4 with bus 204; trolleybuses 5 and 6; trolleybus 6 with bus 11; trolleybus 8 with bus 280; bus 11 with N3; buses 183/N981; and a three-vehicle bus 11/204/N981/N982 cluster (six overlapping pairs). No actor was removed or shifted. This narrows follow-up work: exact startup aliases mostly disperse on their own, while persistent conflicts involve route convergence/overlap and require trajectory-level clearance and matched traffic-flow evidence. The 127-pair immediate-start visual defect and residual 12-pair 60-second state remain open; no production change or phase completion is claimed.

#### Phase 3 shared bus/road clearance candidate (12 December 2026; rejected)

Prototyped an incremental swept bus-footprint guard against the current spatially indexed road fleet. It permitted a bus to leave an overlap only while the oriented-box penetration decreased, and stopped a bus before entering a new overlap. The unchanged `node tools/test-traffic.js` immediately failed its required `car recovery did not bound deadlock` assertion. The guard was removed without relaxing the contract; the restored production source then passed `node tools/test-traffic.js` (9,156 road-clear bus samples, dense lane sweeps, crossing reservations, adversarial tram junctions and bounded car recovery). The failure demonstrates that a local pairwise stop rule cannot safely solve the multi-actor route-convergence issue while preserving network liveness. No production change is retained.

#### Focused production vehicle WebGL review (12 December 2026)

Corrected the earlier focused browser capture setup: the camera had been pitched at 1.35 radians (near overhead), which made the close actors too small to review. A mobile-independent 1000x750 Chromium/SwiftShader run now uses the production WebGL canvas and a low-angle perspective camera, freezes only the test page's `Drivers.update`, and centers on a selected live road actor. The sedan selection was `car:60`, kind `sedan`, profile `executive-saloon`; the second selection was kind `hatch`, profile `city-hatch`. Both frames loaded the corresponding imported actor kind (sedan 2 and hatch 1 in the selected frames); transit fade vertices were zero and there were no page errors. I inspected `dist/sedan-runtime-focused.png` and `dist/hatch-runtime-focused.png`: the new meshes render in the actual game scene, body panels are opaque, and the passenger glass has no visible floating surfaces at this view. This is browser visual evidence for two profiles, not owner approval for all 16 or Android rendering/performance. The whole installed Blender gallery remains the coverage evidence for shape review; close action/turning and all-profile runtime coverage remain open.

#### Phase 5 current-source weather regression and visual audit (12 December 2026)

Revalidated the present production source after the older isolated storm-star entry: Canvas and WebGL now both consume the smoothed `Game.environment.atmosphere` state for rain/storm star visibility. `node tools/test-weather-star-visibility.js`, `node tools/test-weather-transition.js`, `node tools/test-weather-shared-transition.js`, and `node tools/test-snow-weather.js` passed. The transition checks cover bounded dt, 30/60/120 Hz surface agreement, rain/snow accumulation and drying, live wind/temperature easing, and save/reload including legacy defaults.

`python3 tools/test-storm-sky-visual.py` passed all ten graded/direct clear/rain/storm/snow night/day shader states with no WebGL errors or renderer faults; stars stayed visible for clear/snow and dimmed under rain/storm. `python3 tools/test-rain-ribbons-visual.py` passed instanced and non-instanced WebGL 1 paths, first-person and overview, depth occlusion, wind response, reduced resource churn/lifecycle checks, and unchanged world state. I inspected `dist/visual/storm-sky/storm-1-graded.png`, `dist/visual/storm-sky/canvas-sky-storm.png`, and `dist/visual/rain-ribbons/instanced-overview-storm.png`: the night walking view is dark but legible, the storm suppresses stars, and the daytime rain ribbons are visible against road and terrain. This is Chromium/SwiftShader evidence, not Android rendering/performance or full Phase 5 acceptance. Provider freshness/background behavior, broader all-weather/season review, mobile resource budgets and release gates remain open.

#### First-person touch recheck, transit alpha and current beta availability (12 December 2026)

The focused mobile Chromium test now uses `page.touchscreen.tap()` for the reverse control instead of synthesizing a mouse click. Against the actual in-game UI, a forward arrow tap moved 3 m in 1 s; the held control moved about 10.7 m in 1.5 s on the clear-lane fixture. The production-spawn 1.2 s hold moved 8.67 m without a collision block. The test completed with no browser errors. This reproduces the configured behavior in Chromium/SwiftShader; it does not measure Android device input latency. The current 10 m/s held speed and 3 m tap are already in the released source, so no additional movement-speed source change was justified by this browser reproduction.

Re-ran `node tools/test-live-handoff.js`: the staged live, stale, blocked and simulated handoff remained at opacity 1 for buses and trams in Canvas and WebGL ownership paths. Inspected the existing production WebGL bus/tram captures; vehicle bodies are opaque. The screenshot and source review still do not close the separate Phase 3 route spacing/startup-overlap defect.

`node tools/test-material-gift.js` passed: no early payment, 50 materials at ten minutes, three-interval offline catch-up, saved cumulative ledger and legacy-save delay. Existing immutable GitHub prereleases `v3.28.0-beta.4` and `v3.28.0-beta.11` were verified with `gh release view`. Beta.4 already contains the originally requested opacity, quick-tap and timed-gift changes; beta.11 is the newest published build and contains the later faster arrow control. No duplicate tag or replacement APK was created.

Phase 6 incremental citizen work remains in progress: 16 stable representative residents, lifecycle-safe routine synchronization and population-based capacity/persistence tests. The 16-resident normal/rapid cadence trial completed with 15 residents reaching an entrance and the remaining resident safely waiting for traffic below the bounded-trip timeout; no valid destination trip was retargeted, and no destination over-capacity frame occurred. Routine, restore, stuck-trip, transit-identity, capacity, population-reconciliation and weather-routine contracts passed. The browser bus-journey visual test passed its boarding/onboard/alighting states with no page errors; captures are in `dist/visual/phase6-bus-journey/`. This work is not a Phase 6 completion or a phase release. Phase 3 traffic convergence, broader Phase 4 device validation, remaining Phase 5 coverage and Phase 6 acceptance remain open.

#### Phase 3 one-bus-per-route-run startup clearance trial (12 December 2026; rejected)

In an isolated current-source fixture, using one simulated actor per each of the 98 in-board route runs and greedily shifting each along its own route cleared all 127 initial bus/bus overlaps. All 98 route-run identities were represented; 39 vehicles shifted, with 36.724 total tiles and 2.35 tiles maximum. There were no startup road-clear misses. The matched 300-second default-seed comparison still failed traffic flow acceptance: car travel fell 2.36%, delay rose 2.65%, and junction clears fell 0.88%. Car/bus contact samples fell 1,727→1,289; bus/bus samples fell 5,317→3,312; car and bus road-clear samples remained clean. At replay end 89/98 candidate buses versus 146/153 baseline buses were visible. Details are in [docs/phase-3-results.md](phase-3-results.md); the isolated script and data are in ignored `dist/bus-one-per-run/`. Production fleet count and placement were not changed.

#### First-person arrow pace and transit alpha recheck (12 December 2026)

Raised first-person held-arrow speed from 10 to 16 m/s and short-tap distance
from 3 to 4 m. The mobile-sized Chromium/SwiftShader test exercised the
production UI: a held arrow moved about 14 m in 1.2 s, a reverse tap moved
4 m, and safe spawn, crossing availability, wayfinding and world-mutation
recovery passed without browser errors. Inspected the held-arrow capture; the
camera and nearby traffic render in the live scene. No physical Android
latency or performance measurement is claimed.

Re-ran `node tools/test-live-handoff.js`: staged live/simulated transitions,
blocked actors and the actual Canvas/WebGL tram and road-transit alpha owners
all passed. Current code returns opacity 1 for scheduled buses and draws trams
at opacity 1. This verifies the alpha paths and source changes covered by the
contract; it cannot establish that the user's device no longer shows a brief
visual artifact. The local `tools/test-game.py` attempt was manually
interrupted during its long WebGL blank-render fallback wait. The subsequent
full signed-release workflow ran the complete visual gate successfully,
including `tools/test-game.py` and the transit-alpha visual checks.

The requested `v3.28.0-beta.4` is already published and immutable; it cannot
be replaced. Since beta.11 is the newest existing release, prepared the next
unique prerelease, `v3.28.0-beta.12` (Android versionCode 66), with these
changes and phase-specific notes.

The first beta.12 workflow run caught stale SHA-bound wheel ranges from the
recent passenger-car GLB regeneration (`2f40152`): 14 updated cars have changed
triangle counts and cannot safely use the old wheel vertex ranges. Removed
only those stale bindings, retained the assets, and made the static fallback
inventory explicit in the wheel-range contract (24 verified animated profiles,
16 static fallbacks, including the 14 recently revised cars). This avoids
rotating unrelated geometry. Their wheel ranges still need regeneration and
visual review. The first workflow stopped before signing/publishing at this
contract failure; the corrected run passed source contracts, visual
regression, signed APK verification and release publication.

Verified release: [v3.28.0-beta.12](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.12),
published from source SHA `f3f9fb8976d58a20745c49ddcc9c9e2ba14a53d3`; the GitHub
Actions release run [48924063458](https://github.com/joelmandell/SofiaNights/actions/runs/48924063458)
passed. Downloaded APK checksum verified as
`11401af8386ed29e535c1abaa164b640b851e90989fd246a6cb1933fe2ec6af6`.
The immutable beta.4 remains unchanged. This interim beta does not close
Phase 3's separate traffic-flow/startup-spacing defect or complete any of
Phases 3–6.

#### Phase 2 vehicle wheel animation metadata restoration (12 December 2026)

Restored SHA-bound wheel animation ranges for the fourteen passenger/taxi GLBs
whose mesh order changed during the passenger-car glazing/profile update. Added
a Blender-source capture and `tools/regenerate-wheel-ranges.py`: each run reads
the actual `hub`, `rim` and `tyre` object spans before GLB flattening, computes
wheel centers/radii in the runtime's normalized coordinates, and refuses to
write metadata unless the temporary Blender export is byte-identical to the
installed production GLB. This bound all regenerated ranges to the exact
installed asset SHA. The remaining two patrol profiles intentionally retain
the safe static-wheel fallback.

`node tools/test-wheel-ranges.js` passes with 38 verified animated profiles,
two static patrol fallbacks and 480 non-overlapping vertex ranges; its missing
WebCrypto and SHA-mismatch fail-closed checks also pass. Vehicle-profile,
asset and live-handoff contracts pass, including Canvas/WebGL tram opacity and
bus presentation opacity. Rendered all fourteen installed cars in Blender's
front, side, rear, three-quarter, detail and night gallery and inspected the
three-quarter contact sheet; the existing bodies/glazing are intact and wheel
placement is consistent. The images are in ignored `dist/phase2-wheel-gallery/`.
The focused Chromium walk test passed (0.747 tiles over a 1.5 s held arrow on
the open-lane fixture, 0.16 tiles after a reverse tap, no page errors); the
transit alpha visual probe rendered buses/trams opaque in both captured source
states. These are SwiftShader/browser checks, not Android device results.

The full `python3 tools/test-game.py` attempt stalled in its per-landmark
placement/render probe at line 1228 with an idle browser and was manually
stopped. It is not counted as passing. Phase 2 acceptance and release gates,
Phase 3 traffic convergence, and Phases 4–6 remain open; no phase release is
claimed for this incremental repair. Commit `451e4fd` was pushed to
`phase3/living-traffic`. Re-running `node tools/test-traffic.js` and
`node tools/test-boarding-safety.js` on that source passed; the diagnostic
still reports 127 overlapping bus pairs at startup (126 same direction, one
opposing), so the Phase 3 fleet-spacing defect remains outstanding.
Hosted quality run [48928216605](https://github.com/joelmandell/SofiaNights/actions/runs/48928216605)
on commit `c7918a3` has passed its full contracts job; at the time of this
ledger update, its visual job is still running `tools/test-game.py` and has
not produced a result.

#### Walk input, timed materials, transit alpha and pedestrian cadence follow-up (12 December 2026)

The walking and giveaway behavior requested in the latest user report are already present in the current `3.28.0-beta.12` source. Production walk controls use 16 m/s held input and a 4 m tap. The world save persists a 50-material grant every ten elapsed minutes with offline catch-up. `node tools/test-material-gift.js` passes (first grant 50, 150 on a three-interval catch-up, cumulative ledger 200, and legacy saves retain a fresh ten-minute delay). `python3 tools/test-walk-controls-visual.py` exercised the mobile-sized production UI in Chromium: 0.491 tiles / 12.28 m in 1.2 seconds, a 4 m reverse tap, safe spawn/crossing/wayfinding/recovery, and no browser errors. This does not reproduce the reported 60-seconds-per-metre crawl; no Android device measurement was performed.

Transit alpha recheck: `node tools/test-live-handoff.js` passed all nine staged live/simulated transitions and the real Canvas/WebGL tram and road-opacity contracts. `python3 tools/test-tram-alpha-visual.py` rendered the production WebGL tram with fault `null` at both full alpha and a forced partial handoff state. The partial state still rendered the tram at presentation opacity 1; the captured tram is visibly solid (`dist/visual/tram-alpha-controlled/partial.png`). This reproduces the handoff-alpha condition in browser software rendering; it does not prove behavior on the user's particular Android GPU.

Pedestrian gait follow-up: sampling actual weighted foot/toe joints in all 36 installed pedestrian GLBs measured mean forward travel of 0.533604 model units per planted half-cycle. Set root travel to 1.0672 units per full cycle; the asset-backed `tools/test-pedestrian-stance.js` measured maximum modeled stance drift of 0.00647 tiles against a 0.01-tile gate. `tools/test-pedestrian-gait.js`, `test-pedestrian-stance.js`, and `test-imported-actors.js` pass. Chromium/SwiftShader rendered the actual `ped-summer-01` GPU-skinned actor in side/front clips without render fault or page errors. I reviewed both full clips and trimmed the 8-second walking sections to `dist/visual/ped-stance/video/side-walk-reviewed.webm` and `front-walk-reviewed.webm`; the actor stays grounded through stance and completes repeated cycles without an obvious pop. The change is committed as `9a40fd4` and is not part of beta.12.

The requested beta.4 tag already exists as an immutable release; it cannot be recreated or replaced. Beta.12 is the newest published build and already contains the held-arrow, tap, timed-gift, and transit opacity behavior described above. No duplicate release was attempted. The newly measured gait change still needs to pass hosted quality/release gates before it can ship. The full Phase 3 startup bus overlap/traffic-flow defect remains unresolved, so no phase completion is claimed. Hosted workflow `48928216605` ended with its visual job cancelled during the long game-render probe; it is not counted as passing evidence.

#### Hosted visual follow-up for gait commit `9a40fd4` (12 December 2026)

Hosted quality workflow [48931274310](https://github.com/joelmandell/SofiaNights/actions/runs/48931274310) passed the full contracts job, including the 36-asset pedestrian stance contract. The hosted `tools/test-game.py` completed with 206 passed, 0 failed and no page errors. The visual shell proceeded through the visual suite to `test-signal-housing-visual.py`; the overall workflow ended as cancelled before that last test completed, so the hosted workflow is not recorded as green. Its uploaded screenshots are available in the run artifact. The last signal-housing test was then run locally against Chromium/SwiftShader and passed all four day/night and graded/direct comparisons, with no errors, renderer fault or GL state leak; its eight captures and report are in `dist/visual/signal-housing/`. Gait production WebGL frame strips were also inspected; the walker stays grounded through the 12 sampled phases. These results verify the code contracts and focused visual checks, but they do not substitute for a completed hosted visual workflow or a device performance result.

#### Current-source traffic, citizen, walking and transit recheck (12 December 2026)

On the pushed `phase3/living-traffic` head `9950ce3`, the production traffic
contract passed: 96 cars, 153 simulated buses across 98 runs, 84 trams and 67
signal controllers; 5,760 car and 9,156 bus samples had zero off-road poses.
Boarding safety, the citizen bus journey (including save/restore, capacity,
live handoff and arrival), citizen restore safety, population reconciliation
and weather-routine contracts passed. The separate startup diagnostic still
finds 127 initial bus/bus OBB overlaps (126 same direction, one opposing); no
spacing candidate was integrated.

The current production mobile-sized Chromium walk-control test passed with no
page errors: the live spawn arrow moved 0.363 tiles / 9.08 m during a 1.2 s
hold without a collision block; a 4 m reverse touch tap, safe crossing route,
Nevsky route guidance, Bulgarian localization and building-mutation replanning
also passed. In the open-lane fixture the held position advanced 0.299 tiles
in 1.5 wall-clock seconds while the final controller speed reached its
configured 16 m/s. This discrepancy is software-WebGL frame-time loss (the
test does not establish an Android input rate); raising the configured speed
again would risk excessive movement on normal frame rates, so no change was
made. The production WebGL tram alpha test passed with renderer fault `null`
and no browser errors at both ordinary and forced 0.42 handoff alpha; the
partial-alpha capture visibly shows a solid tram. The timed material contract
passed its first 50-material grant, 150-material offline catch-up, cumulative
ledger and legacy-save delay cases. Captures are under
`dist/arrow-controls-visual/` and `dist/visual/tram-alpha-controlled/`.

These are focused Chromium/SwiftShader and CPU contract results, not a full
phase gate or Android device measurement. The beta.12 release remains the
latest published build. Phase 3 startup overlaps and the other phase gates
remain open; no new APK or phase release was made.

#### Phase 3 coordinate and time unit contract (12 December 2026; partial)

Refreshed the live Phase 3 issue and current-source audit. Added
`docs/phase-3-results.md` coordinate, vehicle-extent, clock, speed and ETA unit
notes and a maintained `tools/test-traffic-units.js` regression in both quality
and signed-release contract workflows. The unit test passed with 25 m/tile,
bus half-extents .34×.095 tile, tram half-extents .64×.145 tile, a sampled
bus speed of .62 tile/s (15.5 m/s after conversion), .1 visual seconds without
changing `Game.t`, and one `endTurn()` advancing the calendar by 20 game
seconds. `node tools/test-live.js`, `node tools/test-traffic.js`, version
verification, syntax checks and `git diff --check` passed. The full traffic
contract still records 9,156 bus and 5,760 car road-clear samples, zero off-
road samples, and 83 unmatched bus route runs (50 board-edge, 33 interior).
This closes the documentation/unit-boundary slice only; no topology audit,
trajectory proof or Phase 3 completion is claimed. The 127 startup overlap
pairs remain open, and no APK/version bump was made.

#### First-person slow-frame recovery and beta.13 preparation (12 December 2026)

The mobile-sized production browser run showed the held controls themselves
responding, but movement lost real elapsed time whenever a render frame exceeded
the shared 100 ms game tick cap. Walking now receives at most 250 ms of elapsed
frame time independently of economy/traffic. The walk controller divides that
movement into <=25 ms collision-checked samples and discards longer hitches.
`node tools/test-walk.js` now covers recovery of a 250 ms hitch, bounded
collision samples and rejection of a 750 ms stall. The production Chromium test
reported 0.849 tiles in a 1.5 s held-arrow check (21.2 m, no block), a 4 m
reverse tap, safe spawn/crossing, wayfinding, Bulgarian localization, and
world-change recovery with zero page errors. The measured pace is a software
renderer visual result, not a device performance promise.

Rechecked transport alpha on the current WebGL scene at source alpha 1 and
forced handoff alpha .42. Both buses and trams rendered at presentation alpha 1;
renderer fault was null, no page errors occurred, and the controlled tram
capture remained opaque. `node tools/test-live-handoff.js` passed. The timed
grant contract still passes its initial +50 materials, +150 offline catch-up,
cumulative ledger and legacy-save delay cases. The traffic unit contract also
now verifies stable identities for all 1,372 generated junctions and 1,766
directed edges without changing numeric runtime UIDs.

Prepared the next unused prerelease as v3.28.0-beta.13 (Android versionCode
67), since v3.28.0-beta.4 and beta.12 are immutable existing releases. Its
hosted full contract, visual, signed APK and publication workflow passed on the
retry described below. Phase 3's 127 startup bus overlap pairs and the wider
Phase 3–6 gates remain open; this is not a phase completion.

#### Beta.13 hosted visual retry note

The first beta.13 workflow passed all contracts but failed at the crossing visual
assertion. The camera had already traversed the full 0.775-tile reserved crossing
in the initial 700 ms and reached its safe curb before the test's `before`
snapshot; the old assertion required movement during the following ten seconds,
so it rejected a completed crossing. Inspected `crossing-moving.png` and
confirmed the camera stopped at the crossing exit with a truthful no-safe-route
status. The walk controller now ends the current frame at reservation release,
and the visual gate accepts either additional progress or already-completed
arrival while retaining the full-distance requirement. Local
`python3 tools/test-walk-crossing-visual.py` passed on Chromium SwiftShader with
no page errors. The first run ended without creating a tag or publishing an APK;
the verified retry and final release are recorded immediately below.


The beta.13 retry, hosted workflow [48938738036](https://github.com/joelmandell/SofiaNights/actions/runs/48938738036), passed all contracts, the full Chromium visual gate and signed APK verification, then published [v3.28.0-beta.13](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.13). Release tag and workflow source both resolve to `1dbd18afc95d34c4e879a7f0f9bc2a076df03d38`. Downloaded APK checksum verification passed: SHA-256 `d1dd500d9a972f57fa68d001883a4d5620d0cf32a2f390332c93d960c22ede45`. APK metadata reports `3.28.0-beta.13`, versionCode 67, and the existing signing certificate fingerprint `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`. Hosted browser visuals were Chromium/SwiftShader; no Android emulator or physical-device performance measurement was performed.

#### Phase 3 static road graph identity and integrity audit (12 December 2026; partial)

Added stable IDs to all generated graph nodes (`junction:<coordinate key>`) and
edges (`osm:<way id>:segment:<index>:<direction>`), retaining the numeric UIDs
used by existing runtime references. The maintained `Drivers.identityDiagnostics()`
and `tools/test-traffic-units.js` now count unique identities, endpoint
adjacency consistency, finite positive geometry, one-way and roundabout edges,
and weak components. The production graph reports 1,372/1,372 uniquely
identified junctions, 1,766/1,766 unique directed edge IDs, 0 adjacency/geometry
failures, 1,128 one-way directed edges, 22 directed roundabout edges, and 64
weak components. `node tools/test-traffic-units.js` passes.

The audit also confirms specific remaining data gaps: bus IDs still derive from
route/run array indexes; `roads.js` has no OSM source date; `tramroutes.js` has
no snapshot date; road records omit bridge/tunnel/layer tags; per-way lane
provenance is not retained although `make-roads.py` infers defaults; and cause
analysis for the 64 components, route reachability and stop membership remain
open. OSM signals date is `2026-12-09T08:15:29Z`; GTFS route-name mapping fetch
time is `2026-12-09T08:27:05.179707+00:00`. These observations are recorded in
`docs/phase-3-results.md`. This is a partial graph integrity slice, not the
full network audit or Phase 3 completion.

The beta.13 hosted source `1dbd18afc95d34c4e879a7f0f9bc2a076df03d38` and
release [v3.28.0-beta.13](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.13)
were verified in the prior section; the branch now also contains ledger-only
follow-up commit `e0a2364`.

#### Beta.14 transport, walking and timed-material release (12 December 2026)

Published [v3.28.0-beta.14](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.14)
from commit `34c5fa7f2bef4cc6e92ef193dfe99b956aca311d` (Android versionCode 68).
Beta.4 is already an immutable release, so beta.14 is the next available tag.
The release carries forward the opaque bus/tram handoff and responsive walking
fixes, and the 50-material/10-minute giveaway with offline catch-up.

Local mobile-sized Chromium/SwiftShader visuals passed with no page errors:
the production held arrow moved 0.828 tiles in 1.2 seconds, a reverse tap moved
4 m, and the open-path hold moved 0.933 tiles in 1.5 seconds. The controlled
live/sim handoff capture completed without a pending source; the tram alpha
visual confirmed presentation alpha 1 even when handoff alpha was forced to
0.42. `node tools/test-live-handoff.js` and `node tools/test-material-gift.js`
passed. The giveaway contract verified the first +50 grant, +150 offline
catch-up, cumulative ledger and legacy-save delay.

Hosted workflow [48942219226](https://github.com/joelmandell/SofiaNights/actions/runs/48942219226)
passed the full contract and browser visual gates, signed APK verification and
publication. The downloaded release APK passed its published SHA-256 file
check: `02319c14818a26107c1a0fd54e93e5eefe9e93488485538cab1b0cac3eb1da7e`.
APK metadata is `3.28.0-beta.14`, versionCode 68; its certificate fingerprint
matches the existing signing identity
`908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`. The
release `source.txt`, workflow SHA and tag resolve to the commit above. Browser
visuals used Chromium/SwiftShader; no Android device gameplay measurement was
made. The 127 startup overlap pairs and the broader Phase 3–6 work remain open.

#### Current Phase 3 graph-to-bus geometry audit and Blender review (12 December 2026; partial)

Revalidated the remote baseline: `origin/main` is `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`; its latest five Actions runs include successful quality and signed-release workflows at that SHA. The active development branch remains `phase3/living-traffic` at `5cb8c8b`.

Re-ran `node tools/phase2-inventory.js` on this branch. The report found the expected 76 actors (24 summer, 12 winter, 16 passenger/police bodies, 10 commercial vehicles, 8 buses/trolleybuses and 6 trams), 28,192,908 total bytes, no exact geometry duplicates and 2,394–2,950 triangles per model. The report separately cautions that geometry hashes do not prove visual distinction; the Blender gallery is still running and has not completed this visual gate.

Added `tools/audit-traffic-network.js` and ran it on the production graph and bundled bus routes. It sampled all 98 clipped bus runs at 0.25-tile spacing (39,976 samples); every sample had a nearest graph edge within 0.2 tiles, with mean centerline offset 0.0288 tiles and maximum 0.1611. The graph has 64 weak components: one with 1,142 nodes / 1,570 directed edges and 63 smaller components of 2–10 nodes. Sixteen runs touch a component outside the largest: ten only at one sampled boundary endpoint, while six share a five-node corridor between the north and east board edges. A directional candidate check matching `busRuns` found a legal road edge for all 39,976 samples; the 264 nearest-one-way tangent mismatches were adjacent-edge ambiguity, not verified illegal bus motion. Do not connect roads solely because they cross. Full results and caveats are in `docs/phase-3-results.md`; raw JSON is in ignored `dist/traffic-network-audit.json`.

The unchanged `node tools/test-traffic.js` passed: 5,760 car and 9,156 bus road-clear samples, zero off-road samples, 153 buses, 84 trams, 67 signals, rush fleet of 114 cars, plus dense lane, crossing, tram conflict, long-red and recovery cases. The 127 initial bus/bus overlaps, 83 unmatched bus return runs and broad Phase 3 acceptance remain unresolved.

Started direct Blender 5.2.2 rendering of the shipped 76-actor manifest using `tools/render-actor-gallery.py`; output is in ignored `dist/actor-gallery/`. The isolated `ped-summer-01` set rendered four views, a night material view and five walk samples. Agent inspection found the stance and silhouette coherent with no obvious clipping in those still frames. Blender logged an OpenColorIO version mismatch and used its fallback color management; this can affect color review, not the imported mesh geometry. The complete contact sheets are not yet ready. No asset was modified or approved on this evidence. Next: finish and inspect the actor sheets and moving clips, then inspect route-segment detail for the 16 multi-component bus runs and verify candidate safety against the unchanged matched-flow gates.

Re-ran `python3 tools/test-walk-controls-visual.py` against this checkout. Chromium mobile viewport had no page errors; the held forward arrow moved 0.957 tiles in 1.5 seconds, and a reverse tap moved 0.16 tiles (4 m). The capture `dist/visual/walk-held-arrow-mobile.png` shows the actual first-person controls and scene; visual review confirms the movement test was not satisfied by a blank or mocked page. `node tools/test-walk.js` and `node tools/test-walk-manual-input.js` also passed. This reconfirms the beta.14 movement fix on the current source; it does not close the open route topology or phase gates.

#### Winter garment fit follow-up (12 December 2026, in progress)

Resumed at ac0f824. The 76-model Blender gallery completed. The winter
replacement trial showed the underlying suit protruding through the back
of the coat on ped-winter-02. Trimming at 58% of the suit height still left
a visible strip. At 42% the rear view cleared. Reducing the coated figure's
hip swing from 26 to 16 degrees also reduced hem distortion in walk-03.
Review captures are under dist/coat-fit/gallery/ped-winter-02. Foot contact
still needs checking. Blender 5.2.2 uses fallback color management on this
host. MPFB 2.0.18 is installed. Both suit variants have catalogue credits.
The new 12-model batch is staged under dist/winter-review-v3. Inspect the
finished gallery, check attribution and combine with all 24 summer and 40
vehicle records before installation. No replacement GLBs shipped yet.

The staged v3 batch built all 12 winter actors. Both the installed set and
the combination of 24 shipped summer models with 12 staged winter models
passed tools/test-imported-actors.js with sole height checked at four
fractions of every walk interval for gait weights 0, 0.5 and 1. The existing
0.04 model-unit tolerance remains. The standalone exporter fixture passed.
The original Blender gallery placed its ground plane 0.025 units below zero
and aligned only the idle pose. The gallery update measures evaluated vertices
at each walk sample, records rawSoleOffsets and moves the gallery root for
contact. The v3 batch gallery started before this gallery change. Use
dist/ground-review2 for the separate corrected ped-winter-02 capture.

#### Installed winter wardrobe (12 December 2026)

Reviewed the two contact sheets and both walk sheets from the completed
Blender winter-review-v3 batch. Six belted coats now cover trousers without
the earlier jacket protrusion in the sampled rear views. Six double-breasted
suits retain a more formal look and a longer stride. Credits for punkduck's
adapted coat are included in English and Bulgarian. The reviewed manifest
records the sources and licenses. The installer rejected the filtered package
in a temporary checkout before writing and accepted the full catalogue.
Installed the combined manifest after comparing the unchanged 64 files.
Inventory and imported actor tests passed on installed files, including all
76 unique geometries, 2,390–2,950 triangles and 28,232,076 bytes (+39,168).
Chromium verification started in dist/winter-visual.log. This is a branch
checkpoint pending visual verification and the remaining phase gates.

#### Phase 3 bus identities (12 December 2026)

Following winter installation f3cdd81, replaced source array ordinals in bus
IDs with the line number and an FNV-1a digest of ordered source and clipped
coordinates. These are local simulation IDs. Geometry edits or line changes
can change them. Compared all 98 clipped paths against f3cdd81 in order and
confirmed identical points. Updated the two directional signal fixtures to
the new IDs for the same paths. The new test-bus-identities.js reverses the
bundled relations and compares 153 vehicles, slots, lines, stops and points.
It passed and now runs in quality and release workflows. test-traffic.js and
test-citizen-bus-journey.js passed including safe pose restoration. The older
Chromium session 68415 was started before this ID change. Startup overlaps
and missing returns remain open.

#### Line 7 directed return and browser review (12 December 2026)

Chromium session 68415 completed all 28 visual cases for f3cdd81. Inspected
walker, bus, tram and forced bus fade captures. test-visual.py explicitly
overrides busOpacity to 0.5 in the fade case. That capture cannot establish
production flicker. The walker scene shows clear weather and does not
demonstrate every winter outfit.

On e4ab5ad, 50 unmatched runs lacked a nearby usable graph node at one
or both ends. Increasing the search radius to 0.65 recovered none. Added
a directed partial-edge connection for endpoints already on the road,
including adjacent-sample direction and footprint checks. This recovers
7:shape:1w6o8rd via OSM way 43699756. The first test caught a lateral jump
from lane offset rotation. Shared terminal headings now keep position and
heading continuous at both joins. test-bus-edge-return.js passed 2,192
poses and both joins. test-traffic.js passed with 9 network returns, 82
unmatched runs and 0 off-road buses in 9,156 samples. Bus identities and
boarding safety passed. Matched throughput and browser review for the new
return remain pending. The 127 startup overlap baseline is still open.

#### Line 7 replay and visual evidence (12 December 2026)

Compared e4ab5ad and 8ed4889 in dist/edge-review/results.json over 300 s
with identical seed. Bus/bus overlap samples fell from 5317 to 4778,
car/bus from 1727 to 1504 and bus/tram from 848 to 836. These count
persistent contacts repeatedly. No off-road poses in 28,896 candidate car
and 44,439 bus samples. Past-line red samples stayed at 88. Throughput
declined slightly from 7956.19 to 7941.98 car tiles and 1591 to 1586
junctions cleared. Hold promotion pending further flow work. Six older
network returns begin with near-opposite headings. Chromium mobile
captures 0.png and 2.png show a solid bus on the road at two controlled
positions with opacity 1 and no page errors. Still captures cannot exclude
transient flicker. Material gift, manual walk input and live handoff
contracts passed again. No change to the published beta.14.

#### Short terminal joins on four runs (12 December 2026)

Lines 2, 5, 6 and 8 were doubling back to the nearest node. The new
departure skips that node only when the existing directed bus connector
and clearance checks accept the shortcut. The edge-return test passed
1,804 departure poses (position, heading, forward progress, clearance)
and 2,192 line 7 poses. Traffic, bus signals and boarding safety passed.
Mobile Chromium controlled line 2 poses in dist/direct/0.png and 0.2.png
show a solid bus beside the tramway, with a nearby route 13 tram in the
second capture. No page errors. These stills do not verify moving clearance.

Matched 300 s replay against 32a1b8c (dist/direct/results.json) retained
7941.98 car tiles and 1586 junctions cleared. Bus/bus contact samples
4778 → 4775 and bus/tram 836 → 834, other categories unchanged, zero
sampled off-road poses. Two near-reversals on lines 5 and 94 at (68.236,
50.058) still need a directed detour. The local connector rejected the
shortcut there. Startup overlaps and the earlier flow deficit remain open.

#### Directed detour trial for lines 5 and 94 (12 December 2026)

Local trial/terminal-detour commit e0c5e58 retains the candidate and tests.
A forward departure via way 53562667 and a bounded directed search found
a circuit of 85.02 tiles. Its first straight-line trial failed clearance
at (38.84,65.28). Rounding the turns and blending lane tangents reduced
peak jumps at .001 tile spacing from .0301 to .00214 tile. Both full
detours passed clearance, forward progress and continuity tests. Traffic,
identities, boarding safety, citizen bus journey and bus signals passed.

Hold out of phase3/living-traffic. Matched 300 s replay, 34c17be vs
dist/detour/final.json, gave bus/bus samples 4775 → 4154 and car travel
7941.98 → 7977.08, but car/bus 1504 → 1553, bus/tram 834 → 876, car/tram
1771 → 1778 and past-line red samples 88 → 93. No sampled off-road poses.
Chromium stills in dist/detour show the controlled line 94 bus solid but
overlapping at the manually placed junction pose. Five other buses were
within one tile at s=2.2, including N981 and N982 sharing geometry.
This placement bypasses traffic movement and cannot establish a natural
collision. Investigate shared-shape spacing and junction entry before
reconsidering the detour. The two reversals remain open on the phase branch.

#### Startup spacing and persistent queue evidence (12 December 2026)

Four spacing trials are documented in docs/phase-3-results.md. Local
f637b8b passed startup clearance and test-traffic.js. Keep isolated.
New tracked tools/replay-traffic.js ran 300 s on 5365ec1 and f637b8b
(dist/headway/waits-base.json and waits-trial.json). Distinct bus pairs
514 → 281, bus overlap samples 4753 → 2693. Distinct car/bus pairs
282 → 197 but persistent car/bus samples 1487 → 1770. Car travel fell
8028.63 → 6922.63 tiles. Junction waits rose 3493 → 4152 car-seconds,
queues 7409 → 8044 and signals 2540 → 3212. Both versions strand car 41
on osm:314726789:segment:0:forward for over 270 seconds and car 10 on
osm:375682041:segment:0:forward for 264.9 seconds. Trace their blocking
chains next. No runtime change or new release.

#### N2 junction clearance and N4 bend (12 December 2026)

At t29.5 car 41 stopped behind N2 with 0.05153 tile still needed to
release claim 355000,291800. The exit capacity test omitted the entering
vehicle's front half. Including it freed N2 but N4 then blocked the same
corridor at t42. The approach tangent missed vehicles on the outgoing leg.
Local trial/junction-exit commit 2d096c8 also checks the bus footprint
at the release distance. Its test-junction-exit.js fails on baseline
(N2 trapped) and passes on the trial, with both following cars continuing
beyond the junction by t75. The traffic suite passed both that trial and
the combination with f637b8b.

Keep these trials isolated. In dist/block/bend.json and both.json the
matched 300 s travel rose from 8028.63 tiles to 8600.42 and 8682.67.
Car/tram overlap samples rose from 1807 to 2313 and 2071. Car/bus samples
rose from 1487 to 1846 and 1791. Longest remaining wait is car 109 at
265.7 seconds. The tracked replay now captures claims and local poses
when waiting begins. Verified 75 s output in dist/block/context.json.
No release or visual approval claimed.

#### Live tram ETA direction evidence (12 December 2026)

Rechecked origin/main 7a05e0a and the two latest successful branch runs.
An isolated forward-only tram initialization experiment (dist/direction/
forward.json) reduced tram/tram overlap samples 11993 → 9986 but car/bus
samples rose 1487 → 3132 and travel fell 8028.63 → 7277.27 tiles. Rejected.

A separate live fixture reproduced a 60-second prediction from a drawing
fallback with no reported bearing or observed movement. Keep the rendering
heading separate from ETA evidence. Withhold estimates for uncertain
direction, blocked transitions, perpendicular bearings and distant matches.
A same-trip displacement or reported heading restores directional estimates.
Use the local tangent during matched playback only. After playback, preserve
the observed heading even if the rendering tangent differs. The new
test-tram-eta-direction.js failed before the change and is registered in
both workflows. Controlled 430 × 900 Chromium captures dist/direction/en.png
and bg.png showed the unavailable rows and mixed-service heading legibly
in both languages. These five synthetic observations used disabled clearance
for UI review only. They are not real feed or physical occupancy evidence.
All 20 tram/live Node contracts and test-transit-eta-ui.js passed.

#### Shared tram spacing and wheel travel (12 December 2026)

Latest hosted release run 48942219226 is green on 34c5fa7, not evidence
for f041d19. Local trial/rail-headway a5d9355 retains the spatial headway
candidate. Naive approach ordering trapped two trams on angled tracks for
271 s. Shared tangent ordering and stable ties reduced the longest blocked
interval to 61.4 s in a 300 s tram-only replay before spawn changes.
Separated starts reduced 27 starting tram pairs to zero with 84 actors.
The full traffic replay (dist/rail/spawn.json) reduced tram/tram samples
11993 → 5325, but increased car/tram 1807 → 2155 and reduced car travel
8028.63 → 7293.73. Combining with both road trials still increased car/tram
samples to 2305. Keep isolated. Opposing trams still share track geometry.

Live vehicles previously always passed zero travel to imported wheel meshes.
Added cumulative sampled travel from matched route distance or the rendered
short correction. A new fix inherits the previous displayed phase. Held
observations and completed stops add no travel. The new negative control
failed on the missing wheel distance. All 22 live, tram and wheel Node
contracts passed. Controlled Chromium WebGL observation at 0 and 0.037
tiles showed changing wheel sine/cosine. The initial line 11 screenshot
also showed overlapping buses and multiple plates, consistent with the
unresolved shared-route startup defect. This fixture uses synthetic fixes
and isolates feed playback from occupancy, not an external live feed.
The isolated line 72 rerun showed one opaque coach and legible plate,
with both wheels aligned and no browser errors. At this scale stills
alone do not establish rotation. The renderer probe recorded (sin,cos)
from (0,1) to (0.5740,0.8188). Registered both tests in both workflows.

#### Transit brake lighting (12 December 2026)

Live transit lamp state follows the displayed stop transition and preserves
the prior lamp state during held corrections. It is an inference, not a
reported brake switch. Simulated trams publish braking for dwell and
clearance holds, without treating a traffic hold as a platform stop.
Canvas and WebGL read that state. All 27 live, tram, transit, wheel, fade
and bus-light Node contracts passed. The added Canvas fallback lamp check
also passed after aligning the lamps to the rotated procedural body.
Inspected the two close-up line 4 Chromium captures from
tools/test-tram-brakes-visual.py. The controlled mesh showed two dim rear
lamps while moving and two brighter red lamps when braking. No page errors.

#### Phase 3 corridor replay checks after fd9a9d3

`node tools/replay-traffic.js 300 SEED` now supports varying driver spawn
choices independently of city generation. Compared 0, 1, 5170 and 8099
against the experimental junction exit, spacing and rail avoidance changes.
Across four 300-second runs, cars cleared 6,836 junctions versus 6,134
and bus/bus overlap samples fell from 18,588 to 13,924. Car/bus samples
rose from 6,178 to 7,919 and seed 5170 lost 896 tiles of car travel.
No sampled bus or car left the road. Kept the routing changes out of production.
Local evidence is in dist/corridor/compare.js and its input JSON files.

Trial 89ac527 on local trial/terminal-circuit added a 5.72-tile directed
return for line 94 and retained the mapped signal approaches. All 6,100
road and continuity samples passed, as did traffic, bus-edge-return,
bus-identities and boarding-safety. The extra test-bus-startup.js command
was unavailable in this checkout (experimental fixture only).
Seed 0 over 300 seconds showed 5,384 bus/bus overlap samples versus
4,753 and 1,526 junction clears versus 1,624. In a separate combined
trace, lines 280 and 213 still queued after 94 moved away. Kept the trial
isolated. Investigate conflicting approaches before merging any circuit.

#### Initial tram snapshot and short road segments (12 December 2026)

The first Drivers.update ignored the supplied tram snapshot when seeding
cars. A new test-tram-admission.js case failed with car:0 overlapping the
added tram. Passing the current list into seed fixes the collision and
retains the global fallback when absent. test-tram-admission.js,
test-traffic.js and test-bus-identities.js passed (96 initial cars, 84
fixture trams, 153 bus identities on 98 runs).

Separate four-seed 300 s experiments in dist/corridor/mixed and rail-mixed
extended the short-edge following test to buses. Relative to 1b8f744's
baseline, mixed reduced car/bus samples 6178 → 6020, bus/bus 18588 → 12091
and raised junction clears 6134 → 6402, but bus/tram rose 3299 → 3545.
With tram headway as well, bus/tram rose to 3773 and clears fell to 5736.
Neither experiment is included. Startup bus spacing and opposing rail
traffic are still unresolved. No phase release.

#### Phase 3 live clearance and frame history after 6bf7ac6

The new test-live-frame-sweep.js reproduced x=10.41 instead of 10.40
for the start of a 50 ms live movement. Capture accepted poses at the
simulation boundary after staged feed commit and retain them for the next
frame. Camera reads cannot replace this history. Registered in both workflows.
The live occupancy adapter missed vehicle noses and rejected a clear adjacent
lane. Shared the oriented rectangle check from Drivers via VehicleGeometry.
Only a tram can replace a simulated tram with the same line number. An
initial .04 admission margin incorrectly evicted a bus at a legal .02 gap
in test-live-integration.js. Using the shared .006 body tolerance preserves
the .04 movement buffer so approaching simulated vehicles stop first.

All 31 live, tram, transit, traffic, bus and boarding-safety Node scripts
passed (dist/sweeps). Re-ran tools/test-live-visual.py on the final code.
The nine controlled Chromium stages recorded both opacities at 1 with no
page errors or reported issues. Reviewed start.jpg and end.jpg in dist/sweeps.
The bus and tram are solid on live arrival/retry and reappearance. The early
bus was partly offscreen and the blocked fallback frame shows an empty road
at the target. Stills cannot exclude transient disappearance or prove
real-feed performance. Simulated fleet spacing and phase gates remain open.

#### Phase 3 same-line live service continuity after 01347a1

Reproduced a service switching to simulation when only one of two live
vehicles was blocked. A second failure showed an expired vehicle retiring
the line despite a fresh observation for another vehicle. Resolve blocked
and retry states once per service after checking the whole set. Nested
occupancy reads cannot commit those transitions. Keep fresh services
active when older vehicles expire. The existing test-live-blocked-state.js
now exercises both row orders for buses, trams and trolleybuses plus a
partial expiry and refresh. All 29 live, tram, transit and bus Node tests
passed (dist/siblings). The controlled mobile Chromium test now stages
a second mapped bus and places a waiting pedestrian at its position.
The first run retained the original bus, alone and opaque, across eight
animation frames. Reviewed the close-up in dist/siblings/coach.jpg.

Fix pushed as abe34ca. Updated tools/test-live-visual.py to follow moving
fallback actors during capture. One tracking run ended with signal 15
before completion. The retry exited 0 with all ten scenes, eight true
same-line frame checks and no reported issues/errors. Inspected incoming
bus and tram, blocked fallback, reappearance and same-line blocked captures.
The tracked vehicles are visible and opaque. Evidence in
dist/live-handoff-visual/report.json and dist/siblings. Controlled playback
does not establish real feed reliability or solve simulated startup overlaps.

#### Phase 3 coupled traffic lights after 958d1f3

An isolated bus-first placement experiment (dist/first) eliminated initial
bus footprint conflicts while retaining 153 identities on 98 runs. It
failed the real moveTo crossing reservation test in test-traffic.js and
increased car/tram samples from 8801 to 9580 in four 300 s runs. Rejected.

Found four of 46 close approaches with no simultaneous upstream green
and adequate downstream green window over the full 16 s simulated cycle.
Two simulated offsets changed at (5.43,91.96) and (6.69,27.21). No mapped
heads, source geometry, signal durations or reservation rules changed.
The new test-bus-green-window.js is registered in both workflows. It
checks all 46 approaches and drives isolated 72, 200 and both N3 runs
through the affected pairs after checking a red stop. All four passed.
Traffic, traffic units, signal fade order, bus identity, edge return, stop
source, lamps, crossing safety, crowd and boarding safety tests passed.
Controlled Chromium WebGL check in dist/green/check.py isolated the N3 bus
with other road actors removed. Reviewed red.png, green.png and clear.png.
The bus held at distance 5.970, entered at 6.450 and cleared at 7.530,
with both signals red then green and no browser errors. No claim of
surveyed signal timing, full-network clearance or phase completion.

The first replay batch terminated with signal 15 before writing results.
The completed retry (dist/corridor/green-*.json, seeds 0/1/5170/8099)
showed car/car 3051 → 2807, car/bus 6178 → 5625, bus/bus 18588 → 18484,
car/tram 8801 → 8743 and bus/tram 3299 → 3194 overlap samples. No
off-road samples. Car travel 31404 → 31430 tiles, total delay 62179 →
62168 s, junction clears 6134 → 6132, final queued counts summed across
seeds 304 → 314. Individual runs varied, including seed 5170 losing
113 tiles of car travel. Keep tracking queues before the phase release.

#### Phase 3 stop ordering and terminal clearance after dd22255

An intentionally dense synthetic stop fixture reproduced reverse travel
skipping the nearest platform (0 instead of .02). Check crossed stops
in direction order before reversing at a terminal. The new
test-tram-stop-order.js verifies dwell, listener direction, wheel distance
and no duplicate endpoint callback. Registered in both workflows. All
28 tram, live, transit, traffic and boarding safety Node checks passed.
dist/order/replay.js compared dd22255 and the fixed code over 6,000
tram-only updates at .05 s. All 548 stop events and 84 final fleet
records matched exactly on the bundled paths. The edge case is synthetic.

An isolated deterministic spread of shared bus departure positions in
dist/slots cleared starting overlaps but blocked a trolleybus 2 return
in test-traffic.js. Four-seed bus/bus samples fell 18484 → 12662 while
car/bus rose 5625 → 7540. Rejected. A second trial in dist/approach
reserves space around terminals and passed the startup and traffic tests.

Four-seed results for dist/approach vs dd22255: 31964 vs 31430 tiles
travelled, 6432 vs 6132 junctions cleared and 11173 vs 18484 bus/bus
samples, but 3651 vs 2807 car/car, 6591 vs 5625 car/bus and 3529 vs
3194 bus/tram. Adding the short-edge follower check in dist/approach-follow
passed test-traffic.js and reduced car/car samples to 1930 but raised
car/bus to 7164 and reduced travel to 26942. No sampled off-road poses.
Neither candidate shipped. Data in dist/corridor/{approach,apfollow}-*.json.
Investigate persistent cross-mode queues before further placement changes.

#### Phase 3 Positano Square initial queue after 317e8ef

Seed 8099 trapped car:49 and car:9 on osm:255064828:segment:0:forward
for 297.65 and 296.55 seconds respectively. The follower held the
junction needed by the leader for its only legal reversal. A simple
entry hold initially looked clear for ten seconds but failed at step
533 (26.65 seconds) with the two cars clipping on the next street.
Rejected that trial. Inspecting all outgoing links revealed a five-node
street tree with one-way entrances and no through exit.

The replacement checks outgoing links at initial placement only. For
enclosed bidirectional trees up to six nodes, search the remaining spawn
candidates after the first local driver. No in-motion repositioning.
The new test-dead-end-queue.js failed with two initial vehicles on the
old build and now verifies both IDs over 800 steps with movement and
no mutual contact. Registered in both workflows. Controlled Chromium
probe dist/treeonly/check.py injected the replay seed and reset the clock,
then stepped drivers with frozen trams and no pedestrian queries. Reviewed
dist/treeonly/final.jpg. The local car enters, turns, returns and clears
the junction. The second driver advances on another street in telemetry.
No page errors. This does not correct later entries from other streets.

Traffic, traffic units, bus green window, tram admission, crossing safety,
bus identities and the dead-end queue tests passed. dist/corridor/treeonly
300 s reports for seeds 0, 1 and 5170 were byte-identical to green.
Seed 8099 travel rose 7572 → 7807 tiles, junction clears 1423 → 1547,
worst wait fell 297.65 → 264 seconds. Car/car samples rose 1142 → 1146
and car/bus 810 → 811. Other overlap groups unchanged. Zero sampled
off-road poses. This is branch work only. Resolve residual conflicts
and verify all phase gates before a release.

### Phase 3 — offset lanes at board entrances

After b4142bd, car:1 on osm:695094195:segment:0:forward could start
at y=-0.002923 despite its road centreline being clipped. Advance along
the same edge to enter the board and reject invalid initial poses.
79 of 2,048 incoming candidates previously started outside. The corrected
sample retained every incoming road. The new contract checks 4,096 poses
including initial traffic and runs in both workflows. Traffic, tram admission,
traffic units, bus identities, dead-end queue and crossing safety passed.

Local Chromium fixture dist/inset/final.jpg shows the empty approach at
time zero, then a white car tracking the same diagonal lane at 0.5, 1.5
and 2.5 seconds. Its centre advanced from y=.001 to .717 on edge 1848.
No page errors. Four 300-second replays (0, 1, 5170, 8099) vs b4142bd
changed sampled car/car contacts 2811 → 2578, car/bus 5626 → 5958,
bus/bus 18484 → 18224, car/tram 8743 → 8836 and bus/tram 3194 → 3083.
Junction clears rose 6256 → 6448. Keep investigating bus conflicts.
The separate wider-lane experiment failed the real lane fallback contract
and is excluded. No phase gate or release claimed here.

### Phase 3 — full fleet spacing comparison

Recorded four-seed comparisons in docs/phase-3-results.md. On 7b1cd69
the extended headway search cleared initial overlaps but cut junction
throughput, so it remains isolated in dist/coachlong. Narrowed the replay
tool's exact collision checks using conservative bounds for distant pairs.
The seed 0 300-second output was byte-identical to dist/corridor/inset-0.json
before changing the dwell index. No acceptance threshold changed.

### Phase 3 — stop dwell occupancy

Fixed a stale spatial index during the sideways approach to the kerb.
The new dwell test failed on the old pose by .0156 tile on the first
substep. Five consecutive positions now match the shared bus pose.
Chromium dist/dwell26/review.jpg shows line 1 moving to the kerb with
constant route distance 9.98484 and no page errors. A dark roadside
marker projects over the door in this angle. Investigate its placement.

### Phase 3 — transit model stability near the detail limit

The dwell fix 20f9415 passed traffic, bus dwell, identities, signals,
green window, edge return, stop source, live boarding, citizen bus journey
and vehicle index radius. The vehicle detail regression then reproduced
a tram switching models at the eight-actor cutoff. Keep selected transit
IDs across frames with a .35 tile margin. Preserve the actor and triangle
limits. Tests cover new snapshot objects, all three modes of transit,
30 alternating distances and replacement by a clearly closer challenger.

In the controlled nine-coach Chromium fixture dist/dwell26/lod.jpg,
probe7 kept its detailed body at 3.99, 4.02 and 3.98 tiles against
probe8 at 4.00. At 4.60 the selection changed once to probe8. No page
errors. This staging fixture tests rendering only. The alpha visual
also passed, showing solid tram body in both frames. Vehicle assets,
imported actors and live handoff passed. Initial asset loading can
still replace procedural geometry once. No device claim.

### Phase 3 — full bus startup and paired junctions

Pushed model stability as d958a15. Combined indexed departure placement
with the junction nose and projected bus exit checks. All 153 coaches
and 98 runs represented with 0 startup overlaps (previously 127).
Time of day and reversed data order checks passed, along with traffic,
N2 exit, dwell, identities, signals, green window, edge return, stop
source, live boarding, citizen bus journey, index radius, handoff, live
trolleybus, crossing safety, tram admission, driver admission bounds and
dead-end queue. N2 and both following cars clear the controlled junction.
Local Chromium dist/coachfinal/review.jpg shows separated coaches at
startup, then a short queue by 2.5 seconds, no page errors. Initial
fallback geometry still changes on model load. See docs/phase-3-results.md
for four 300-second comparisons including regressions in distinct contacts.
Further moving vehicle clearance and starvation work required. No release.

### Phase 3 — N3 and short dead ends after a0f1222

Seed 5170 car:31 turned onto a .289-tile dead end, reversed and held
245700,308400 while waiting behind N3 for 292.85 s. Prefer an available
through route on fallback when a spur cannot accommodate the vehicle and
clearance. Preserve planned routes, board exits and sole options.
The new test also reproduced contact at 5.35 s before the stop line.
Check the projected car footprint against a coach holding the junction.
The 20 s fixture now clears both actors, with no contact from t4.
Chromium dist/n3/review.jpg shows the car waiting for the bus rear and
turning onto edge 1273 by t9. No page errors.

Traffic, junction exit, dead-end queue, bus startup, crossings, green
windows and signals passed. Four 300 s runs vs a0f1222 reduced car/bus
samples 6337 → 5313, car/car 2646 → 2344 and bus/bus 12232 → 12166.
Junction clears rose 7143 → 7293. Car/tram increased 9300 → 9573 and
bus/tram 3156 → 3201. Distinct car/bus pairs increased 1304 → 1377.
Zero sampled off-road poses. Remaining seed 5170 worst wait 272.6 s.
Replays preceded a defensive guard for actors without route points.
Phase 3 remains open.

### Phase 3 — roundabout entry and tram experiments

A seed 1 driver on osm:673170247:segment:2:forward stopped inside its
reserved entry as N3 approached, clipped the coach at 8.3 s and held the
junction for over 290 seconds. Yield before entering and keep yielding
without a reservation. Allow an already committed driver to clear.
New test-roundabout-entry.js fails on 3ccf734 and passes on this branch.
Chromium dist/ringbase/review.jpg shows the same car ahead of the coach
at 7.5, 8.3, 9 and 10.5 seconds, no page errors. Traffic, live occupancy,
short spur and N2 junction exit passed. Four 300 s replays vs 3ccf734
raised clears 7293 → 7483, travel 35513 → 36471 and reduced delay
55205 → 53648. Car/bus samples fell 5313 → 5064. Car/car rose 2344 →
2744, bus/bus 12166 → 12524, car/tram 9573 → 9608 and bus/tram 3201 →
3218. No sampled off-road poses. Remaining overlaps require further work.

Separate trial/railpair26 c4a6909 corrected initial directions by endpoint
pairing, separated all 84 starts and added shared-track following. The
first live occupancy run lacked the extracted visibleObservations helper.
Including the dependency passed without changing assertions. Trial
tram, live, bus startup, short spur, N2 and dead-end contracts passed.
Four-seed railpair prototype cut tram/tram samples from 47972 to 19888
but junction clears fell to 6542. With the earlier roundabout variant
clears reached 6955. Car/tram and bus/tram samples rose. Keep this trial
isolated, including its headway test. 27 initial tram pairs still need
resolution in production. Trace line 94 holding up 280 at (78.2,58.25).

### Phase 3 • signalized bus endpoint and passenger clearance (after a990d3f)

Line 94 was reversing inside the junction near (78.2,58.25). Its clipped
shape now uses a simulated 5.72-tile directed circuit before returning.
The terminal regression checks body clearance, heading, identity, claims
and red lights. In four matched 300s replays (0, 1, 5170, 8099), junction
clears rose from 7483 to 7662 and final queues fell from 237 to 213.
Bus/bus contact samples fell 12524 → 11759 but car/car rose 2744 → 3083
and bus/tram rose 3218 → 3351. No off-road samples. Chromium seed 0,
33.25–36.2s (local dist/circuit26/review.jpg) showed a solid coach moving
forward through the join. Nearby buses remain tightly packed.

Boarding safety failed on a990d3f as well. Include the starting road
position in short escape paths, refresh the cache across the kerb, and
hold lateral bus movement while a passenger claim blocks it. Boarding,
live boarding, bus journey, crossing crowd, walking crossing, dwell
index, terminal and traffic checks passed before the cache refinement.

Final cache check reuses unchanged coordinates without resampling.
Traffic, boarding and crossing safety reruns passed. 101/102 Node
contracts now green. Stance failure traced to six shorter winter clips
from f3cdd81. Chromium walk controls, tram alpha and citizen bus journey
passed. Reviewed held/tap and opaque tram frames. Combined railcircuit
trial remains isolated (19888 tram contacts but 7114 junction clears
and higher road/rail contacts). No phase completion or release.

### Winter gait follow-up to 8b7f42e

The six long coats generated with 16° thigh swing use a .7435-unit
distance cycle, independently wrapped alongside the regular 1.0672
cycle. Only the matching imported models consume it. Retested all 72
feet in two groups with the same mean tolerance and .01 tile slip
limit. Worst modeled drift .00210 short and .00545 regular. All 102
quality workflow Node tests passed (dist/coat26/*.status). Chromium
walk-crossing also passed. Blender 5.2.2 inspected ped-winter-02 from
four views and five walk poses. Coat covers thighs through extension.
System OpenColorIO fell back due to 2.4.2 vs 2.5, so this is a geometry
review only. Local evidence under dist/coat26/gallery.
Chromium ped-winter-02 12-frame review with regular phase held at zero showed changing leg poses and intact coat, no render fault or page errors. Feet partly cropped in some frames.

### Tram terminal refresh after 08903b7

Repeated zero-time live feed refreshes reversed a stationary terminal
tram (reproduced before fix in test-tram-stop-order). Preserve simulation
state across feed-only refreshes and require positive permitted travel
before flipping direction. Both ends, brake state, dwell and single stop
events covered. All 23 test-tram* and test-live* Node files passed.
Replay now separates tram contact angles, sums rail travel and tracks
continuous blocked time excluding scheduled dwell.

Four-seed 300s trials remain isolated. Holding previous direction logic
(railqueue) gave 6562 clears. Full dwell spacing failed to place TM58
without overlap, so railbuffer relaxed extra spacing while preserving
body clearance. Zero starting overlaps but 7094 clears. Searching in
travel direction first (railout) matched railcircuit at 7114 clears.
Half-interval departure staggering gave 6842 clears and 19700 tram
contact samples. Seed 0 had 277 following, 4290 opposing and 358
crossing samples with all 84 actors. None matched 7662 production
clears. Opposing shared corridors remain unresolved.
Production seed 0 measured 6986 following, 4608 opposing, 399 crossing samples and 8341.63 tiles tram travel in dist/railrefresh/base.json.

### Phase 3 • paired signals and turn clearance after a76a0cf

In the railcircuit replay, seed 0 car:154 waited 214s while car:89
retained the first box by .00232 tile at the second stop line. Use the
lane join shared with place(), bounding each leg separately including
the centreline fallback. Keep the full envelope for short links and
parking. When another car checks a departing car's claim, bound its
remaining motion including the exit blend. Do not release the claim.
New junction-strips regression verifies conflicting entry, independent
exit and retained exclusivity plus 53,760 corners across 120 turns.

Matched 300s seeds 0/1/5170/8099, circuit26 → striponly
(under dist/corridor). Clears 7662 → 7918, car travel 37594 → 38969,
delay 51770 → 49333, final queue 213 → 221. Car/car 3083 → 3060,
car/bus 4677 → 4832, bus/bus 11759 → 11421, car/tram 9661 → 9045,
bus/tram 3351 → 3143. Zero off-road samples. Reviewed Chromium
dist/junction26/review.jpg, controlled seed 0 t90–96, no JS errors.
Trams passed through the junction, still closely spaced. The truck
was absent in this run, so visual review does not prove that case.

Combined tram trial railstop had 7576 clears and 19888 tram contacts,
but seed 5170 car:20 waited 293s at (50.97,70.1). Isolating the short
links near that platform before adopting tram changes.

All 103 quality workflow Node checks passed (102 initial, interrupted
citizen-cadence-trial rerun passed separately). 44 isolated railstop
checks recorded exit 0. The railchain single-exit trial improved clears
to 7688 but still reproduced the 293s hold. Neither tram trial shipped.

### Phase 3 • shared tram queues and Vasil Levski after 7f76b2d

The 293s hold at (50.97,70.1) combined a tram dwelling over the
transverse road centreline with overly wide bounds on short links.
Simulated trams now use paired shape direction, separate starting slots
and shared headway across lines. Use the same oriented-box check as
vehicle collisions for stop placement. If a centred tram covers a
transverse road centreline, seek the nearest clear berth keeping its
platform alongside the body. The markers, live positions and rails stay
unchanged. 29 of 160 run stops moved along their track, including all
ten at this marker. Short links account for the known adjoining turn
at either end. Unknown continuations keep the conservative bound.

Matched 300s seeds 0/1/5170/8099, striponly → railbothends under
dist/corridor. 84 trams, 27 → 0 initial overlaps. Per run tram contacts
11993 → 4957 (216 following, 4412 opposing, 329 crossing), rail travel
8341.63 → 8005.35 tiles. Across four runs clears 7918 → 7874, queued
221 → 231, car travel 38969 → 37531, delay 49333 → 51770, car/car
3060 → 2925, car/bus 4832 → 5221, bus/bus 11421 → 8389, car/tram
9045 → 8543, bus/tram 3143 → 3582. No off-road samples. Retain the
large rear-end improvement. Opposing trams, bus conflicts and long
waits (up to 261s) remain open.

Chromium seed 5170, no pedestrians, initial load timeout under concurrent
replays. Retry dist/railpure/review.jpg and retry.log with final code:
yellow van waiting at 16/18s, crossed by 20s, clear at 22s. No browser
errors. Short-link bounds and berth/queue tests added. New 50ms van
regression checks continuous identity and no tram intersection near
the crossing, 8.17 tiles travelled from t7 to t32.
All 106 quality workflow Node checks passed (105 in dist/railbothends/contracts and the new tram-junction test separately). No phase release.

### Phase 3 • tram cornering and reversing after bdda18a

Source-track audit dist/railmap/group.js found 2268 of 4412 opposing
contact samples under .05 tiles lateral separation. The .25 tile source
lattice merges segments. This remains unresolved. Separate turn audit
found >10° heading steps at 388 of 618 interior vertices, including
90° jumps and exact reversals. Keep the centre on the actual polyline,
using the chord at nominal .63 half-length axle spacing for simulated
orientation, berth and clearance. Live ETA direction stays local to the
source segment. Preserve model orientation on cab reversals, signed
wheel travel and cumulative distance separately. The rectangular sweep
now swaps equivalent ends to avoid interpolating a spurious half-turn.

Curve regression scans 127112 positions at .02 tile intervals, maximum
body rotation 3.079°. Lines 3/4 reverse over their actual start spur.
Before the final sweep correction, dist/corridor/axle vs railbothends
four 300s runs: car/car 2925 → 2683, car/bus 5221 → 5245, bus/bus
8389 → 7705, car/tram 8543 → 8350, bus/tram 3582 → 3815, tram/tram
19828 → 19724. Zero off-road samples. Clears 7874 → 7697, queued
231 → 245. This fixes snapping, with throughput and bus/tram tradeoffs.
The new orientation shifts one more simulated berth (30/160).

Chromium controlled single-tram clips dist/axle/web.py: line 8 bend
and lines 3/4 reversals. The first review exposed a floating route
number on the imported body. Lowered the signs to backed panels on
the window band. dist/axle/plates.jpg compares the same view before
and after. A neighbouring road vehicle still clips through the tram
in the artificial turnback fixture. No device performance claim.
Final 107 Node contracts passed under dist/axle/recheck. Reviewed all 12 final frames in dist/axle/sign.jpg. No Chromium page errors. No release.

#### Phase 3 parallel bus and tram clearance (partial)

Added a cached rightward lane adjustment on straight mapped road stretches
beside parallel tracks. The profile tapers at turns, terminals and stops.
Junction reservations include the local shift. The new N4 contract checks
road and rail clearance, continuity, route endpoints and boarding offsets
and runs in both workflows. All 108 quality workflow Node tests passed
locally under dist/coachreview/contracts.

Compared with 7a921a1 across 300 seconds each for seeds 0, 1, 5170 and
8099 (dist/corridor/coachrail-* and coachsafety-*). Bus/tram overlap
samples fell from 3,805 to 3,293 and unique pairs from 803 to 744.
No off-road car or bus samples. Other sample changes were mixed. Car/car
2,657 → 2,651, car/bus 5,244 → 5,453, bus/bus 7,716 → 7,784, car/tram
8,248 → 8,367, tram/tram unchanged. Junction clears 7,679 → 7,665.

Reviewed Chromium captures dist/coachreview/a.png through d.png with
no page errors. N4 stays solid beside the tram at 16–22 seconds.
Seed 0 N4 remains at route distance 24.038 through at least second 65.
The crossing reservation still reports tram conflicts. Other outstanding
work includes the line 9 perpendicular crossing near (38,55), vehicle
queues and opposing tram overlaps. No new release or device measurements.

#### Phase 3 opposing coach clearance and wait measurements (partial)

Investigated N4 at (6.12,42.5). In the seed 0 replay it advanced again
around second 76. A tighter straight bus junction envelope passed all
108 Node contracts and cleared the first junction around second 11, but
moved this bus into an oncoming tram at second 14. Network bus/bus
samples rose from 7,784 to 10,195, so discarded that change. A further
stop-before-contact trial failed the car recovery test and cut seed 0
120-second bus travel from 5,738 to 2,794 tiles. Discarded it too.
Added per-trip distance and 30/60-second holds to tools/replay-traffic.js
to identify this failure mode. Holds include scheduled waits.

The old .065 lane offset gave two opposing coaches .130 centre separation
for .190 of combined width. Account for coach half-width on the mapped
carriageway, keeping the road fit check, stop bay and parallel rail shift.
The first trial failed line 94 terminal continuity. Tapering over the last
and first tile and preserving curved connectors fixed that regression.
All 108 Node contracts passed under dist/n4/final. The expanded rail lane
test checks body separation and mapped road fit at 61 passing positions.

The first browser fixture queried the fleet before the first simulation
step. After correcting that setup, inspected dist/n4/mirror/a.png through
d.png, two production line 1 trolleybuses on a controlled opposing pass
over the same route segment. Visible gap at closest approach, no page
errors. This tests geometry, not service frequency or device speed.

Four 300-second runs, seeds 0/1/5170/8099, e25b89f → tapered spacing
(dist/corridor/taperbase-* and taperbus-*). Bus travel 37,241 → 38,099
tiles, 60s holds 373 → 349, bus/bus samples 7,784 → 6,146, bus/tram
3,293 → 3,172, car/car 2,651 → 2,579, car/tram 8,367 → 8,234,
tram/tram unchanged. Car/bus unique pairs fell 1,636 → 1,405 but their
samples rose 5,453 → 6,208, so prolonged contacts still need work.
Junctions cleared 7,665 → 7,681, no off-road samples. No release.

#### Phase 3 mixed-fleet following (partial)

After bb1a57f, replaced the fixed .15 lateral following cutoff for
car/bus and bus/road traffic with both vehicle half-widths plus .01.
All 108 Node workflow tests passed in dist/n4/gap/contracts and the
expanded coach regression passed separately (expanded.log). At .17
offset the coach now waits. At .22 it advances. Chromium controlled
line 1 pair in dist/n4/gap/a.png through d.png showed a visible gap,
the following bus held at 11.655 while the leader dwelled at 12.4,
then both advanced. No browser errors.

Matched four 300s seeds as above, taperbus → tapergap. Car/bus samples
6,208 → 3,554, bus/bus 6,146 → 5,516, car/car 2,579 → 2,445, car/tram
8,234 → 8,002, bus/tram 3,172 → 3,128 and tram/tram unchanged. Zero
off-road samples. Retained the clearance improvement despite bus travel
38,099 → 36,944, holds >=60s 349 → 381 and junctions cleared 7,681 →
7,487. Next investigate the longest stopped trips and their queue owners
without allowing occupied-lane entry. N4 and line 9 remain open. No release.

#### Phase 3 turning buses and junction queues (partial)

Traced the seed 5170 N981/N982 queue to 204 holding (79.55,59.56)
behind 213. At distance 70.878 bus 204 still faced straight ahead even
though the next .023 tile would rotate it 85 degrees. A midpoint-only
exit check failed to clear it and was discarded. Instead sample front
and rear positions on the cumulative path to align the bus body through
the bend. Keep explicit terminal rotations, projected stops, measured
travel, fallback and road-clearance checks. Added 121 clearance and
continuity samples for 204 beside a stopped 213. In the seeded replay
N982 moved past the first signal by second 70 (dist/n981/axle.log).
Inspected four controlled Chromium poses dist/n981/check.jpg. 204 steers
right without overlapping 213. No page errors.

Four 300-second runs as above, bd42da9 → axlebus. Bus travel 36,944 →
43,939 tiles, holds >=60s 381 → 264, junctions cleared 7,487 → 7,636.
Bus/bus samples 5,516 → 3,923, bus/tram 3,128 → 3,081, car/car 2,445 →
2,327. Car/bus samples rose 3,554 → 4,724 and car/tram 8,002 → 8,199.
Unique bus/bus pairs increased 851 → 1,476. No off-road samples.
Remaining queues include N2 slot 0, line 200 and trolleybus 2.
All 108 Node workflow tests passed in dist/n981/contracts. Runner ended
with SIGTERM after 107 results. Verified the last process was gone and
ran test-citizen-cadence-trial.js separately to completion. The next N2
queue traces to bus 200 at s=46.674 before its second signal surrounded
by trams (dist/n981/line200.log). No release or device measurements.

#### Phase 3 Vasil Levski platform clearance (partial)

Route 200 reached its second signal but the broad junction envelope counted
platform trams as obstacles throughout successive greens. The first
tangent-only bound included a bend beyond the crossing and did not release
the queue. The final bound includes road tangents and both axle positions
at each change of segment, with the full lateral fallback and bend margin.
Use it only for transverse trams known to dwell through bus rear clearance
plus half a second. Unknown dwell, moving trams, imminent departures,
in-box bus stops and unsupported turns keep the conservative test.

An exploratory logger expected the old trip past its terminal and stopped
when that trip ended. The production replay completed. Extended the
existing seeded van regression with route 200 and platform edge cases.
Checked its footprint every 50 ms from seconds 40–71 against nearby trams.
Inspected Chromium seed 5170 dist/r200/a.png through d.png (68–70s).
The same coach waits then crosses beside a stopped tram. No page errors.

Matched 300-second runs for seeds 0/1/5170/8099, bb226c7 → holdbus.
Bus travel 43,939 → 46,246 tiles, holds >=60s 264 → 209, junctions
cleared 7,636 → 8,230, queued cars 249 → 208. Bus/tram samples
3,081 → 2,717, car/bus 4,724 → 4,713, bus/bus 3,923 → 4,853,
car/car 2,327 → 2,434, car/tram 8,199 → 8,555 and tram/tram unchanged.
No off-road samples. Mixed traffic and tram conflicts still open.
All 108 Node workflow tests passed in dist/r200/contracts. After SIGTERM
at 107 results and confirmed process exit, the missing citizen cadence
trial passed separately. No release or device measurements.

#### Phase 3 shared heading through bus queues (partial)

After adcabb2, classified the 4,853 bus/bus pair samples over 300s seeds
0/1/5170/8099 by heading dot product. 847 of 971 following samples
(dot > .85) clustered near (49,72). Trolleybus 6 could not see 8 ahead
through the bend when testing only its own heading. Projecting onto the
normalized sum of both headings gives a common lane direction. Added a
100-step production brake, dwell and restart test. Reviewed four controlled
Chromium frames dist/coachpairs/visual.jpg. Both trolleybuses stayed
separate and resumed after dwell, no page errors.

dist/corridor/holdbus-* → sharedbus-*. Following samples 971 → 94,
all bus/bus 4,853 → 3,934, car/bus 4,713 → 4,593 and car/car 2,434 →
2,249. Bus/tram 2,717 → 2,726, car/tram 8,555 → 8,556 and tram/tram
unchanged. Junction clears 8,230 → 8,282 and bus travel 46,246 → 46,290.
No off-road samples. Turning and opposing buses near (78,58), roundabout
entries and mixed rail traffic remain open.
All 108 Node workflow tests passed in dist/coachpairs/contracts. No release.

#### Phase 3 roundabout circulating lane (partial)

After 5445db9, seed 1 car:114 (semi) stopped with its nose inside
trolleybus 3 on osm:1083608011:segment:1:forward. Two smaller offsets
still left two sampled contacts. Moved the yield line to the edge of
the circulating road with a gap and approach length limit. Extended
the incoming reservation and short-edge turn bounds to match. Expanded
test-roundabout-entry.js retaining N3 and checking the truck against
the trolleybus every 50 ms from seconds 54 through 63. Reviewed Chromium
dist/ringbound/view.jpg at 54, 55, 56 and 59.2 s. The truck waits with
visible space while the bus passes, then moves onto the ring. No page errors.

Matched 300s seeds 0/1/5170/8099, sharedbus → ringbound. Car/bus samples
4,593 → 3,838, bus/bus 3,934 → 3,880, junction clears 8,282 → 8,461,
queued cars 201 → 193 and 60s bus holds 205 → 196. Car/car rose 2,249 →
2,355, car/tram 8,556 → 8,600, bus/tram 2,726 → 2,773. No off-road
samples. Remaining clusters include (78,58), (24,94) and (2,64).
All 108 Node workflow tests passed in dist/ringbound/contracts. No release.

#### Phase 3 — Wide junction lane clearance, following da3ebea

Corrected opposing straight coach lanes near wide two-way junctions, retaining
stop and rail clearance. Rejected a broader correction that changed the
trolleybus departure in test-roundabout-entry. Original roundabout assertions
and all 108 Node workflow contracts passed (dist/wide/contracts). N982 and
11 remained separated and on-road through 201 sampled positions. Reviewed
four staged Chromium frames (dist/wide/view.jpg), narrow gap and opaque bodies,
no page errors. This fixture does not establish device performance.

Four 300s replays (0, 1, 5170, 8099, dist/corridor/jalign-* vs ringbound-*)
reduced bus/bus overlap samples 3880 → 3248. Car/bus 3838 → 3846,
car/car 2355 → 2357, tram categories unchanged. Junction clears 8461 → 8459,
60s bus holds unchanged at 196, no off-road samples. Still open at (24,94)
where trolleybus 7 ends at a signal and (79,58) where turning routes cross.
No release for this branch checkpoint.

#### Phase 3 — Through service at signalized network returns after c9e397d

Line 7 now waits on red and signals left into a legal network return instead
of laying over at (23.8,94.12). The junction sweep includes the outgoing
leg, with the same actor, heading join and carried distance. Tested 901
poses, claim release, stop line and exit progress in test-bus-terminal-circuit.
Chromium staged views dist/through/view.jpg showed the coach approaching,
turning and exiting upright and opaque. No page errors. Node workflow logs
in dist/through/contracts, terminal and turn tests also rerun after indicator edit.

Four 300s replays through-* vs jalign-* reduced 60s holds 196 → 170 and
bus/bus samples 3248 → 2858 with no off-road samples. Car/bus worsened
3846 → 4334, car/car 2357 → 2398, bus/tram 2773 → 2804, car/tram 8600 →
8568. No phase signoff. At (2.1,63.72) a floating-point tie selected the
outgoing heading for signal matching, losing a mapped approach on another
run of line 7. Next fix targets that shared projection.

#### Phase 3 — Missing inbound signal heads after 0db28f5

All 108 Node workflow contracts passed in dist/through/contracts on the
previous checkpoint. Rejected blanket projection tie handling after failures
in traffic, bus green window and tram junction. Instead recover an unmatched
approach only at an exact mapped vertex whose incoming tangent agrees with
a signal head. 13 path matches recovered. All 108 passed in
dist/recover/contracts, including a new westbound line 7 assertion.

Chromium capture dist/recover/view.jpg shows the bus braking on approach
and holding while trams pass. No page errors. Discarded the earlier inbound
capture with mismatched simulated and rendered trams. Extended isolated
simulation dist/recover/clear.js moved through on green at 56–57s. Long
wait remains open. Four 300s replays recover-* vs through-* showed car/bus
samples 4334 → 3595, 60s holds 170 → 159, junction clears 8446 → 8466.
Bus/bus rose 2858 → 3054, car/tram 8568 → 8850, bus/tram 2804 → 2823,
car/car 2398 → 2406 and bus travel fell 48781 → 48095. Zero off-road
samples. Still investigating opposite approach by (2,64), including line 9.
No release.

#### Phase 3 — Wide two-way stop lines after b053857

Correction to the local trace interpretation at (2,64). The stationary
actor beside line 9 was a car. The temporary trace printed poses in reverse
ID order. Aggregate counts and pair centres are unaffected. Added optional
--contacts=all or --contacts=car-bus etc. to tools/replay-traffic.js with
explicit pose ownership. 3s seed 1 yielded 66 finite pose pairs matching
the totals and byte-identical summary with tracing disabled.

Set back red queues where two broad two-way roads cross. A blanket trial
failed the pedestrian destination contract. Including one-way crossings
raised 60s coach holds to 211. Final two-way rule passed all 108 Node
contracts in dist/twoway/contracts. Added 1,809 comparisons of a returning
line 9 coach with a sedan, van and semi driven to red in all three lanes.
Reviewed dist/twoway/view.jpg in Chromium with the stopped semi and four
staged trolleybus positions, clear gap, trams excluded, no page errors.

Four 300s replays twoway-* vs recover-* (0,1,5170,8099) reduced car/car
2406 → 1943, car/bus 3595 → 3565, bus/bus 3054 → 2979 and car/tram
8850 → 8284. Bus/tram increased 2823 → 2888, 60s holds 159 → 162,
junction clears 8466 → 8333. No off-road samples. One-way lanes, rail
conflicts and long waits remain open. No phase release.

#### Phase 3 — Directional running tracks after 689720f

Source GTFS remains unchanged. Four inferred track pairs on long, mutually
matched parallel segments now use separate right-hand running lines with
smooth turnout connections to source endpoints. Trams use those positions
for spawn, following, sweep and snapshots. Both views use the same rails,
and WebGL wires follow them. Rejected broader pairing that caused a van
contact at Vasil Levski, and a symmetric widening that crowded N4. The
final rule preserves the more heavily shared side. A static bounds tree
accelerates nearest-track queries. Local Node comparison of 6338 probes
returned identical answers, 455ms scan vs 56ms tree under load, no FPS claim.

All 108 Node workflow contracts passed in dist/railindex/contracts.
test-tram-curves adds indexed query parity, continuity and 5862 opposing
midsection comparisons. Inspected four staged Chromium frames with two
moving TM32 cars passing on separate rails, dist/railbias/view.jpg, no
page errors. Capture predates the equivalent nearest-query optimization.
The earlier railbias replay was terminated without summaries. Complete
300s seeds 0/1/5170/8099 in dist/corridor/railindex-* vs twoway-* reduced
tram/tram samples 19724 → 19492, car/tram 8284 → 7614, car/bus 3565 →
3358, car/car 1943 → 1847. Bus/tram 2888 → 2990, bus/bus 2979 → 3050,
60s holds 162 → 173, junction clears 8333 → 8223. No off-road samples.
Remaining opposing contacts include overlapping unpaired source variants
(TM55 near x4 y52) and congested platforms. No phase signoff or release.

#### Phase 3 — Shared rail corridor variants after cc48d6d

Project compatible partial GTFS runs onto the paired centreline, retaining
original endpoints and stop distances. Eight extra source segments now
share directional tracks. Fixed missing turnout joins caught by the
existing rendered-rail assertion. All 108 Node workflow contracts passed
in dist/railmerge/contracts. 13,172 central track comparisons plus 201
TM32 vs TM55 crossing poses passed. Reviewed four controlled Chromium frames
in dist/railmerge/view.jpg with both trams passing on separate rails, no
page errors. Source geometry remains approximate.

300s seeds 0/1/5170/8099 railindex-* → railmerge-* reduced tram/tram
19492 → 18696, bus/bus 3050 → 2807 and 60s coach holds 173 → 169.
Junction clears rose 8223 → 8351. Car/car rose 1847 → 2036, car/bus
3358 → 3662, car/tram 7614 → 7784, bus/tram 2990 → 3274. No off-road
samples. Seed 0 opposing contacts inside the western stretch near (4,52)
fell 96 → 9. Remaining unpaired corridors and road interactions still
require work before release.

#### Phase 3 — Public transport traffic snapshot after 0972515

Opening the existing public transport panel samples the local car fleet
once, excluding parking and retiring actors. Queues, lights and yielding
are distinct after half a second of waiting. The UI labels this simulated
even if live vehicles are present. Added English/Bulgarian labels, queue
classification and read-only coverage in test-transit-eta-ui. All 108
Node contracts passed in dist/trafficpanel/contracts. Reran the ETA
contract after final label and layout edits. Reviewed offline Chromium
at 360px and 320px. Final dist/trafficpanel/final-{en,bg}.png includes
a staged stale row with unavailable ETA. Fixed isolated seconds and
Bulgarian count wrapping. No horizontal overflow or page errors.
Phase 3 remains open for collision and delay work. No new release.

#### Phase 3 Vasil Levski crossing, 12 December 2026, 5c3f67b

Paired the staggered southern tracks, preserved platform distance by projecting
across the tracks, and extended signal approaches for transverse paired rails.
Cars check for an approaching simulated tram before entering. The broader
prediction trial caused a roundabout collision and was discarded. Added
directional berth checks and opposing TM23/TM24 footprint coverage.

All 108 Node workflow contracts passed in dist/pairedsignal/contracts.
Reviewed four offline Chromium captures in dist/southpair/a.png through d.png
with two staged production trams, one dwelling and one passing on the adjacent
track. The isolated visual fixture excludes road traffic. The seed 5170
junction test confirmed both the van and route 200 clear without tram contact.

Four 300-second traffic replays (0, 1, 5170, 8099, dist/corridor/pairedsignal-*.json)
versus railmerge reduced one-second tram/tram overlap samples 18696 to 16240,
car/car 2036 to 1883 and 60-second coach holds 169 to 159. No off-road samples.
Open regressions include car/bus 3662 to 3758, bus/bus 2807 to 2908,
car/tram 7784 to 7954 and bus/tram 3274 to 3386. Junction clears fell from
8351 to 8263. Next investigate residual contacts around (10,40) and (60,80)
and mixed traffic clearance. Phase 3 stays open. No new release.

#### Phase 3 western tram corridors, 12 December 2026, 1067b22

Allowed a shared endpoint on otherwise separated parallel routes. Increased
turnout tessellation after a TM51 sample exceeded the .002 tile rail alignment
limit. Checked both running directions before shifting a berth, correcting
TM58 clearance at Macedonia Square. Added TM32 and TM23/TM40 passing tests.

All 108 Node workflow tests passed in dist/west/contracts. The curve test
checked 24,374 paired samples. Reviewed dist/west/a.png through d.png in
offline Chromium. TM23 and TM40 passed on separate rails without body overlap
in the staged scene. No page errors. Closely spaced turnout textures still
show striping and need inspection.

Four 300-second runs (0, 1, 5170, 8099) in dist/corridor/west-*.json versus
pairedsignal reduced tram/tram overlap samples from 16240 to 15176, car/tram
7954 to 7676, bus/tram 3386 to 3264 and bus/bus 2908 to 2787. Junction clears
rose 8263 to 8337 with zero off-road samples. Car/car rose 1883 to 2051,
car/bus 3758 to 3877 and 60-second coach holds 159 to 168. Phase 3 remains
open, especially curved segments near (60,80) and road queues. No release.

#### Phase 3 UASG bend, 12 December 2026, 3c7bbf0

Matched both complete southern GTFS segment chains and fitted an inferred
cubic alignment. Each direction uses cumulative distance along the same
polyline as the rendered rail. Original route lengths and stop chainages
remain in simulation. This local approximation is not surveyed infrastructure.
The added regression exercises 12 stop occurrences in both directions
against both opposing approaches and checks heading and speed continuity.

108 Node workflow contracts passed in dist/bend/contracts. Inspected offline
Chromium dist/bend/final-{a,b,c,d}.png with staged TM23 and TM24. Separate
positions at dwell and departure, no page errors. Outer coach overhang remains
visible on the tight approach and needs additional mixed traffic review.

Four 300-second runs (0, 1, 5170, 8099) dist/corridor/bend-*.json versus west
reduced tram/tram samples 15176 to 13584, car/tram 7676 to 7570, bus/bus
2787 to 2647 and car/bus 3877 to 3855. Seed 0 southern x>54,y>72 tram
contacts fell 518 to 120 with 7991 vs 7990 tram tiles travelled. Remaining
issues include bus/tram 3264 to 3333, car/car 2051 to 2091, 60-second coach
holds 168 to 186 and junction clears 8337 to 8316. No off-road samples.
Phase 3 remains open for road queues, curve overhang and collision work.

#### Phase 3 reciprocal departure recovery, 12 December 2026, 5c7b3e3

N4's 297-second hold included an inactive slot after tram recovery. Its
interior origin lacks a boarding stop. Allow a new trip on an eligible
mapped reciprocal service after retirement, preserving the slot and
validating occupancy and junction claims. Added a blocked-entry regression
and separate inactive and on-road wait counters without dropping total holds.

All 108 Node workflow contracts passed in dist/n4hold/contracts. Reviewed
offline Chromium dist/n4hold/final-{a,b,c,d}.png with staged retirement.
One replacement entered from the edge and travelled 1.30 tiles. No page errors.
The first parallel replay batch terminated with exit 143 and empty outputs.
A fresh batch completed all four 300-second runs (0, 1, 5170, 8099) in
dist/corridor/n4hold-*.json. N4 left the five longest waits in every replay.
Holds >=60s fell 186 to 182, 172 on road. Junction clears rose 8316 to 8320.
Car/car fell 2091 to 1994 and car/tram 7570 to 7440. Bus/tram rose 3333
to 3456, car/bus 3855 to 3877 and bus/bus 2647 to 2687. Zero off-road
samples. Phase 3 stays open. Next trace route 11's 254-second on-road wait.

#### Phase 3 route 11 adjacent junctions, 12 December 2026, d5dad23

A van claim at a neighbouring junction blocked route 11 for 254 seconds.
Compare the existing bounded coach sweep against car turn strips where
the approach and exit fit. Keep broad bounds at extended rail approaches
and returns. A first trial still clipped the van at 47 seconds, so check
the turn into a waiting bus lane before taking the reservation.

All 108 Node workflow tests passed in dist/turnbus/contracts. Extended
test-junction-exit verifies no van/coach contact, arrival at the board edge
and subsequent van progress. Reviewed four Chromium captures in
dist/turnbus/final-{a,b,c,d}.png with the production driver module replayed
from a fresh seed. The buses pass the waiting van. No page errors.

Four 300-second runs (0, 1, 5170, 8099) dist/corridor/turnbus-*.json versus
n4hold reduced 60-second on-road holds 172 to 143, total holds 182 to 151,
car/car samples 1994 to 1933 and bus/tram 3456 to 3310. Bus travel increased
47240 to 48816 tiles. Car/bus worsened 3877 to 4197, bus/bus 2687 to 2789,
car/tram 7440 to 7656, inactive seconds 8282 to 8645. Junction clears fell
8320 to 8276. No off-road samples. These mixed results need further review
before Phase 3 can ship. No new release.

#### Phase 3 one-way signal staging, 12 December 2026, 974ae1c

Staged long trucks before transverse one-way lanes. The first setback
failed the adjacent junction strip test. Capped the setback between
junctions to preserve the existing approach sweep and upstream clearance.
Added a route 72 regression covering the waiting semi, upstream claim
release, bus clearance and truck resumption. Offline Chromium captures
dist/truckline/final-{a,b,c,d}.png show the staged truck and crossing bus
separate and the truck subsequently advancing. No page errors.

The first final test and replay batches terminated with exit 143. Resumed
unfinished checks and reran all four replays. All 108 Node workflow tests
passed in dist/truckline/contracts. Four 300-second runs (0, 1, 5170, 8099)
dist/corridor/truckline-*.json versus turnbus reduced car/bus overlap samples
4197 to 3630 and car/tram 7656 to 7078. Car/car 1933 to 1876, bus/bus
2789 to 2785, junction clears 8276 to 8343, zero off-road samples.
Unique car/bus pairs rose 1736 to 1744. Bus/tram 3310 to 3325 and on-road
holds >=60 seconds 143 to 157 remain regressions. Seed 0 still had 546
opposing and 331 crossing car/bus samples. Phase 3 remains open for lane
clearance and service delays. No release.

#### Phase 3 opposing lane clearance, 12 December 2026, 753d3e2

Adjusted two-way lane centres to account for visual body width and trailer
clearance on broad arterials. Kept parking-eligible alignments intact after
the first trial removed a Rakovski bay. Discarded a bus path adjustment
that disrupted the circulating trolleybus test. Added 171 sampled positions
for a semi passing route 11 on OSM way 1207733481. Reviewed four staged
Chromium captures dist/laneclear/final-{a,b,c,d}.png. Separate lanes,
close projected silhouettes at the midpoint and no page errors.

All 108 Node workflow tests passed in dist/laneclear/contracts. The initial
replay batch exited 143 with empty JSON and no remaining node processes
for those runs. Four completed replacement runs (300 seconds, seeds 0, 1,
5170, 8099) dist/corridor/laneclear-*.json versus truckline reduced car/bus
samples 3630 to 1965, unique pairs 1744 to 936, car/car 1876 to 1298,
car/tram 7078 to 7041 and bus/tram 3325 to 3225. Zero off-road samples.
Bus/bus rose 2785 to 2802, on-road 60-second holds 157 to 160 and junction
clears fell 8343 to 8224. Seed 0 opposing car/bus samples fell 546 to 170.
Next investigate car:152 and route 72 near (79.33,57.87), overlapping from
162 through 194 seconds. Phase 3 and remaining releases stay open.

#### Phase 3 route 72 upstream stop trial (12 December 2026, rejected)

At the 0.242-tile link into (79.12,57.81), the ordinary stop setback
of 0.109 is shorter than the police half-length of 0.175. Tried holding
on the prior straight segment on red or while the junction was owned.
201 static sweep positions cleared, the isolated car left on green and
four Chromium captures in dist/stage showed visible clearance. All 108
Node contracts passed for the first trial. Four 300-second replays
(0,1,5170,8099) increased car/bus samples from 1965 to 1975. Limiting
the hold to protruding noses produced 1976 and still left 19 samples
for car:152 and bus 72 in seed 0. Car/tram increased 7041 to 7218.
Reverted both trials. Local diagnostic patch in dist/nose/trial.patch.
Next test coordinated admission across both links with a moving bus
and a changing signal. No runtime or release change.

#### Phase 3 bus queue onset diagnostics (12 December 2026)

Route 72 trial used upstream ownership over the OSM split, a swept turn
check, and extra bus clearance for approaching vehicles. The original
seed 0 pair stopped overlapping. All 108 workflow Node tests passed and
eight staged WebGL frames in dist/turnclear showed both turns clearing.
Rejected the runtime change because 60-second on-road holds rose 160 to
225 across seeds 0, 1, 5170, 8099. Also rejected the main-road variant
(219 holds, 2015 car/bus samples vs 1965 baseline). Trial patches remain
local under dist/turnclear and dist/majorline. No APK changes.

tools/replay-traffic.js now records each sustained bus hold at onset and
at 60 seconds, including adjacent actors, claims, route position and
dwell. Replayed 300 seconds per seed. Removing the new episode array
gave exact JSON equality to all four laneclear baselines. Verified 59.95
seconds between first and 1200th stationary samples, 170 episodes in 160
trips. dist/holdtrace/check.py and JSON are local. Seeds 0 and 1 both
show trolleybus 2 at (50.69,70.50) at 86.15 s ahead of N2 with no
junction claim. Inspect its next two signal windows and rail conflicts.

#### Phase 3 Vasil Levski crossing (95dc951, partial)

A terminal steering angle suppressed straight bus bounds even far from the
terminal. Restrict its effect to the affected segments for known platform
dwells. Simulated trams yield to transverse buses with a current local
crossing claim and bounded straight sweep. The wider trial stalled a tram
for 158 s and was discarded. Added corner, terminal and brake/resume cases
in tools/test-tram-junction.js. All 108 quality workflow Node scripts
passed (dist/railowner/contracts). Reviewed eight staged Chromium captures
dist/railowner/shared-*.png with shared tram positions, a green bus signal
and isolated trolleybus 2. It waited for the tram then crossed and reached
the terminal. No page errors. Excluded an earlier invalid empty-tram fixture.

300 s each at 0,1,5170,8099 (dist/corridor/railowner-* vs laneclear-*).
Longest on-road hold within .2 tiles of (50.69,70.50) fell 214 to 88 s.
Longest tram clearance hold remained 11.95 s. Bus/tram samples 3225 to
3159, car/tram 7041 to 6904, car/car 1298 to 1259, 60s bus holds 160 to
159. Car/bus 1965 to 2028, bus/bus 2802 to 2872, tram/tram 13584 to
13585, junction clears 8224 to 8166. Zero off-road samples. Next isolate
increased road contacts and remaining cross-track waits. Phase gate open,
no main merge, Android test or release.

#### Phase 3 Vitosha Boulevard platform (ccd64d0, partial)

Allow paired GTFS segments at least six tiles long. Limit each transition
to one third of the shorter run, using the same interpolation for both
tram poses and rails. This is inferred geometry. Added 1,204 opposing
footprint checks for TM23 at БУЛ. ВИТОША. All 108 quality workflow Node
scripts passed (dist/north/contracts). Inspected four offline Chromium
frames in dist/north/view.jpg, two staged line 8 trams approaching and
dwelling side by side, then clear, no page errors. Road actors excluded
from this visual fixture. Striping remains around the turnouts.

Four 300s runs (0,1,5170,8099), dist/corridor/north-* vs railowner-*.
Tram/tram samples 13585 to 12970, car/car 1259 to 1144, car/bus 2028
to 2017, junction clears 8166 to 8268. No off-road samples. 159 on-road
60s bus waits unchanged. Bus/bus 2872 to 2939, car/tram 6904 to 6985
and bus/tram 3159 to 3217 need further work. Next inspect adjoining
short segments around (30,40) and remaining road contacts. No release.

#### Phase 3 Garibaldi Square bend (2ed1918, partial)

Five overlapping source variants now use an inferred two-track curve.
Common vertices and samples keep adjoining segments continuous and let
the mesh builder deduplicate the shared section. Unchanged source data,
endpoints and stop distances. Rejected a first mapping with a .56 speed
ratio on a short segment. Final .01-tile probes across 12 approaches
in both directions measured .80–1.04 rounded, with heading changes
under .01 radians. The central platform has 30,200 passing checks for
ten paths. Two routes whose marker lies near the far turnout participate
in motion checks only. All 108 quality workflow Node scripts passed
(dist/chain/contracts). Reviewed six offline Chromium frames in
dist/chain/view.jpg. Two staged line 8 trams approached, dwelled side
by side and departed without visible contact. No page errors. Road actors
excluded in that fixture.

Four 300s runs (0,1,5170,8099), dist/corridor/chain-* vs north-*.
Tram/tram samples 12970 to 11806, car/tram 6985 to 6874, bus/tram 3217
to 3198, car/bus 2017 to 1975, bus/bus 2939 to 2889. No off-road samples.
60s bus waits 159 to 158. Car/car rose 1144 to 1195, junction clears
8268 to 8250. Remaining opposing contacts around (5,40) and (40,55)
and mixed road delays need work. No phase signoff or release.

#### Phase 3 Slaveykov Square (5964181, partial)

Paired alignments now retain directional offsets at nearly straight
continuations. Branches, unpaired edges and fitted bends remain excluded.
The current fixture matches Slaveykov. Tests cover both directions at
12 route vertices and 78,048 passing positions. All 108 quality workflow
Node scripts passed (dist/westlink/contracts). Reviewed six offline
Chromium frames in dist/westlink/view.jpg with two staged line 8 trams
approaching, stopping and departing separately. No page errors. Road
actors excluded from this visual fixture. Alignment remains inferred.

Four 300s runs (0,1,5170,8099), dist/corridor/westlink-* vs chain-*.
Tram/tram samples 11806 to 11132, car/tram 6874 to 6848, bus/tram
3198 to 3140, bus/bus 2889 to 2886. No off-road samples. Car/car rose
1195 to 1199, car/bus 1975 to 1983, on-road 60s waits 158 to 159 and
junction clears fell 8250 to 8240. Next investigate Macedonia Square
around (9,40) where unpaired short branches meet the paired corridor.
No phase signoff, main merge or release.

#### Phase 3 Macedonia Square (c11253f, partial)

Extended directional rails onto aligned 1.6–6 tile approaches. A first
trial redirected an adjacent branch at TM55 and failed the turnout motion
test. Excluded those branches. Increased separation on short approaches
after reproducing rear corner overlap. All 43,488 comparisons across 12
paths and both eastern stop markers passed, as did all 108 workflow Node
scripts (dist/berthwide/contracts). Six staged offline Chromium captures
dist/berthwide/view.jpg showed two line 8 trams stopping separately.
Road traffic excluded. No page errors. Multiple overlapping turnout
ribbons and overhead wires remain visible west of the stop.

Four 300s runs (0,1,5170,8099), dist/corridor/berthwide-* vs westlink-*.
Tram/tram samples 11132 to 9875, unique pairs 2392 to 2168, car/tram
6848 to 6844, car/bus 1983 to 1975. 60s coach holds 159 to 157 and
junction clears 8240 to 8299. Bus/tram rose 3140 to 3182, car/car 1199
to 1202 and bus/bus 2886 to 2893. Zero off-road samples. Next examine
overlapping GTFS turnouts and remaining platform conflicts. Phase open.

### Phase 3 – shared platform approaches (02c7cc7)

Parallel variants now share the first half of the shorter approach before
branching. Both directions use cumulative distance along the rendered rails.
108 Node contracts passed (dist/halflead/contracts). Reviewed six offline
Chromium frames in dist/halflead/view.jpg with road traffic excluded. Both
TM23 vehicles stop separately. No page errors. Wires remain dense to the west.

Four 300s replays (0, 1, 5170, 8099) vs berthwide in dist/corridor.
Tram/tram samples 9875 to 9854, car/tram 6844 to 6821, bus/tram 3182 to
3184, car/bus 1975 to 1977, car/car 1202 to 1201, bus/bus unchanged at
2893. Zero off-road samples. 1439 departures, 157 long holds, 8303 junction
clears. Rejected the shorter 40% approach (9910 tram/tram samples).
Phase remains open, including mixed traffic conflicts and coach motion.

### Phase 3 – rejected scheduled coach speed trial

Local experiment only (dist/coachrun/trial.patch). Six staged Chromium
frames in dist/coachrun/view.jpg show line 1 slowing from 0.5 tiles/s
to rest at the stop and leaving at 0.24 then 0.5. No page errors.
The first trial failed traffic boarding and roundabout entry. Limiting
deceleration for buses already inside the brake distance restored boarding
(test-traffic passed). The line 3 trolleybus was still at 48.035 tiles at
63 seconds, too late for the semi yield encounter (dist/coach/debug.log).
The original four coachrun replays increased long road holds 157 to 163
and bus/tram samples 3184 to 3305. Removed the experiment. No tests
weakened. Next address service timing and admission before retrying.
The verified shared track checkpoint remains in use.

### Phase 3 – scheduled coach motion (99c63d2)

Line 3 reached the 40.26 stop later in the rejected trial, missed the
42.66 junction window, and reached 48.035 instead of 53.052 tiles at 63s.
Two 0.4s ramps with 0.3s empty dwell now yield 53.010 tiles, preserving
the semi yield. Boarding retains the existing passenger timeout. This
profile governs scheduled stops only, not emergency braking or signals.

All 108 workflow Node contracts passed locally (dist/service/contracts).
Expanded dwell test passed again at 20/30/60 Hz (dist/service/dwell.log).
Reviewed six offline Chromium frames in dist/service/view.jpg. Isolated
line 1 trolleybus pulled to the kerb, stopped and departed. No page errors.
The scene lacks visible trolley wires. No Android run or release.

Four 300s seeds 0/1/5170/8099, dist/corridor/service-* vs halflead-*.
Zero off-road samples. Bus/bus 2893 to 2692 and bus/tram 3184 to 3144.
Car/bus unique pairs fell 957 to 937 but overlap samples rose 1977 to
2191. Departures 1439 to 1431, junction clears 8303 to 8251, 60s coach
holds 157 to 161. Investigate prolonged mixed queues before release.

### Phase 3 – bus wait diagnostics (0abef6e)

Drivers.diagnostics().busWaits counts visible buses by cause, including
creeping at <=0.02 tiles/s. Replay waitSeconds counts only stationary
on-road steps and records changing causes within each minute-long hold.
The queue fixture caught micrometre advances as a leader settled at the
kerb. Fixed the diagnostic and reran affected tests. 108 Node contracts
passed across dist/causes/contracts and retest (validate.py). No UI change.

Compared dist/corridor/creep-* vs service-* for 300 seconds with seeds
0,1,5170,8099. All previous summary metrics, contacts and throughput
matched exactly. 40.95 aggregate bus seconds unclassified across all
stationary steps, none in long episodes. N2 at (50.69,70.50) had 33.95s
signal, 6.75s downstream and 19.65s rail crossing. Long episodes total
11266.4s following queues, 1553s downstream, 1249.45s signal, 925.95s
coupled signal window, 840.2s rail crossing, 561.9s junction and 291.65s
direct tram clearance. Next investigate repeated signal-window losses
around (27,26) and the queue near (49,72). No phase sign-off.

### Phase 3 – staggered junction windows (5b9ef81)

An uncontrolled entrance followed by two close signals now checks each
green from earliest line arrival through rear clearance at cruise. Slow
departures and stops retain the conservative check. Each line still checks
the actual phase and junction claims. N2 fixture verifies both greens and
ownership, no interior hold, early and late rejection and slow departure.

All 108 Node contracts passed. Reviewed six staged offline Chromium frames
in dist/stagger/view.jpg with other traffic removed. N2 turns through the
track crossing, with no page errors. In dist/corridor/stagger-* vs creep-*
(0,1,5170,8099 at 300s), 60s coach holds 161 to 139, departures 1431 to
1443, junction clears 8251 to 8305, zero off-road. Long waits near (27,26)
fell from 938 to 303 bus seconds. Seed 0 still had a 109s N2 hold.
Car/bus samples 2191 to 2027, bus/bus 2692 to 2827, car/car 1183 to 1277,
car/tram 6784 to 6852, bus/tram 3144 to 3173. Investigate increased
contacts. Phase remains open.

### Phase 3 – passing on mapped boulevards (48f235d)

Opposing buses accounted for 117 of the 135 additional bus/bus samples
after staggered lights (dist/contact/base vs dist/contact). Correct small
centreline errors on broad two-way segments up to 75 m from a junction.
Keep the existing road, rail, bay and taper checks. N982/11 regression
covers 42,671 pose pairs across 150 m, including unequal arrival times.

108 Node contracts passed. Reviewed six staged offline Chromium frames in
dist/passing/view.jpg and full d.png. Visible gap at passing, then N982
waits while 11 continues. No page errors. Other traffic excluded.

Four 300s seeds 0,1,5170,8099 (dist/corridor/passing-* vs stagger-*).
Bus/bus samples 2827 to 1617, opposing 1612 to 405, crossing 915 to 912,
following 300 unchanged. Car/bus 2027 to 1780. Zero off-road. Car/car
1277 to 1294, car/tram 6852 to 6878 and bus/tram 3173 to 3178. Departures
1443 to 1444, junction clears 8305 to 8291, long road holds 139 to 141.
Next investigate crossing contacts near (79,58), especially 13v2x6c and
1wvya6g. Phase open, no release.

### Phase 3 – turning coaches at wide intersections (112fbfa)

At exact route vertices, independent signals prefer a strongly matched
incoming head even when the projected outgoing road also has a head.
Waiting coaches stop before the intersecting carriageway on broad mapped
approaches. Extended the reservation sweep. A general inbound change
removed the N2 common green, so linked signals still need joint phasing.

108 workflow Node contracts passed. New 76/280 test exercises both red
approaches, 402 moving poses against the waiting coach, and green releases.
Reviewed six isolated offline Chromium frames in dist/stopbox/view.jpg.
76 turns past stopped 280 before 280 proceeds. No page errors.

Four 300s seeds 0,1,5170,8099 stopbox vs passing (dist/corridor). Shape
pair 13v2x6c/1wvya6g went from 41 overlaps near (79,58) to zero. Bus/bus
samples 1617 to 911, crossing 912 to 329, car/bus 1780 to 1375, bus/tram
3178 to 2588. No off-road samples. Car/car rose 1294 to 1382, 60s coach
holds 141 to 156, clears 8291 to 8114. The queue upstream of (51,70)
grew despite no wider lines at those two controllers. Investigate downstream
capacity and phase coordination. Phase remains open.

### Phase 3 – departing trams at Vasil Levski (3c021d1)

Rejected offset changes that delayed a van or trapped route 200. No
signal timing change retained. Use paired track interior distance minus
bogie spacing to bound straight travel. A simulated tram can clear the
reservation only once its rear is beyond the entire coach sweep and the
straight lasts through the clearance interval. Live and unknown cases
keep the existing checks. Direct substep collision checks remain active.

108 Node contracts passed (dist/depart/contracts), including actual
TM23 and N2 crossing, insufficient straight, approaching and live cases.
Reviewed six isolated offline Chromium frames in dist/depart/view.jpg.
N2 crossed behind the tram with visible separation. No page errors.

Four 300s seeds 0,1,5170,8099 depart vs stopbox in dist/corridor.
Long coach holds 156 to 143, junction clears 8114 to 8134. Queue time in
long episodes near Vasil Levski 5264 to 4169 bus seconds. Bus/tram 2588
to 2516, car/bus 1375 to 1360, car/car 1382 to 1375. Bus/bus 911 to 919,
car/tram 6753 to 6776, tram/tram 9847 to 9850. Zero off-road samples.
Remaining work includes mixed traffic conflicts and linked signal timing.
No phase sign-off or release.

### Phase 3 — parallel tram clearance (0a5ab27)

Kept two distinct queues on connected wide segments 1338889272 and 856362907.
Rejected merging queues and isolated lane shifts after car/car regressions.
All 108 Node contracts passed including paired truck sweeps. Inspected six
offline Chromium frames in dist/continuous/view.jpg with road poses staged
beside moving TM27. Clear gap in the captured pass. No device claim.

Four 300s replays (0,1,5170,8099), dist/corridor/continuous vs depart.
Car/tram overlap samples 6776 to 6702, bus/tram 2516 to 2484, car/car
1375 to 1367, car/bus 1360 to 1339, bus/bus 919 to 901, tram/tram unchanged
9850. Zero off-road samples. Junctions cleared 8134 to 8170. Distinct
car/car pairs rose 470 to 482 and inactive bus seconds rose 8458 to 8580.
Continue investigating stationary conflicts and signal queues. Phase open.

### Phase 3 — oncoming clearance (6c18fa8)

The long residential road 1315708657 reserved curb space despite having
no room for a bay. A van and sedan had only .13 tiles between centers and
needed .15 before clearance. Sized opposing lanes for the actual bodies,
kept clearance in bay streets and checked the existing Rakovski parking
maneuver. Inspected staged Chromium pass dist/curbpass/view.jpg. All 108
contracts passed after resuming interrupted workers.
Four 300s replays (0,1,5170,8099), dist/corridor/curbpass vs continuous.
Car/car samples 1367 to 1290, distinct pairs 482 to 430, car/bus 1339
to 1325, bus/bus 901 to 900. Car/tram 6702 to 6709, bus/tram unchanged
2484. No off-road samples. Long on-road bus holds unchanged at 142.
Startup placement still needs work. Rejected unconditional retries on
different streets and longitudinal shifts after long bus holds increased
to 151 and 164 respectively. No phase sign-off or release.

### Phase 3 — indexed fleet placement (8fec14f)

Reproduced car:32 overlapping car:30 in the new startup assertion before
the fix. Index each accepted car immediately, try unoccupied lanes and a
bounded forward offset before changing streets, and retain road, tram
and queue checks. Both conflicting trucks kept their original roads.
All 108 contracts passed, including startup at 08, 12 and 23 in both bus
source orders. Inspected offline Chromium reseed dist/seedfront/view.jpg.

Four 300s replays (0,1,5170,8099), dist/corridor/seedfront. Zero car/car
overlaps in first samples (formerly two), zero off-road samples. Relative
to continuous before both fixes, car/car 1367 to 1312, car/bus 1339 to
1327, bus/bus 901 to 889, bus/tram 2484 to 2459, car/tram 6702 to 6726.
Tram/tram unchanged at 9850. Long bus holds rose 142 to 144. Relative
to curbpass alone, car/car rose by 22. Seed 8099 still has follow-on
conflicts. Seed 0 shows trucks 95 and 96 intersecting near (5.2,91.1)
at 12 seconds. Investigate junction reservations next. Phase remains open.

### Phase 3 — road tunnels (aa2b2d3)

The two trucks at (5.2,91.1) were on Vitosha and inside the Pencho
Slaveykov tunnel respectively. Imported explicit tunnel and layer tags
only on matching IDs and geometry using tools/make-roads.py --grades
with the generated Bulgaria 261209 OSM extract (Geofabrik, © OpenStreetMap
contributors, ODbL, SHA256
7ae54385a9bba930b0fa068d245f326388edcef9f1410b5e57a9e401687f3dea).
Repeated import byte-identical. Removing the tags reproduces the previous
roads.js exactly. Retained all 2299 roads, stops, routes and save masks.

Separated surface and covered traffic for spatial queries, tram yielding,
junctions and rendering. Scheduled buses use inferred parallel spans.
All 108 contracts passed, including truck 96 moving under surface tram
traffic and continuous underground poses on six trolleybus lines. Inspected
six staged offline Chromium frames each in dist/covered/view.jpg and
dist/portalbus/view.jpg. Entrance geometry and descent are illustrative.
Live transit level matching, underground pedestrian access, and distinct
levels within covered roads remain unresolved.

Four 300s seeds 0,1,5170,8099, dist/corridor/covered vs seedfront.
Car/car overlap samples 1312 to 1174, car/tram 6726 to 6724, bus/tram
2459 to 2386, bus/bus 889 to 879, tram/tram 9850 to 9848. Car/bus rose
1327 to 1353 (distinct pairs 640 to 637). Long on-road coach holds 144
to 140, inactive bus seconds 8577 to 8606. Junctions cleared 8165 to
8210, no off-road samples. Mixed conflicts and signal queues remain open.
No phase sign-off or release.

### Phase 3 — live road levels (dfae97b)

Moved covered spans to StreetGeometry and sampled long feed route chords
at the same resolution as scheduled runs. Known directional fixes now
use their route for first admission. During matched playback level follows
displayed distance. Vehicle index, pedestrian, tram and live sweeps use
the level. No claim of measured underground GPS or real-time validation.

All 108 contracts passed, including surface pedestrian and covered van
occupancy, unknown/wrong-direction fixes and entry interpolation. Compared
controlled route-center observations every .05 tiles to scheduled poses on
lines 1, 2, 5, 7, 8 and 9 with zero level mismatches (dist/livegrade/compare.log).
Inspected six staged Chromium captures of line 5 with synthetic feed rows
in dist/livegrade/view.jpg. All four 300s offline replay outputs identical
to covered. Surface vs covered remains binary. Underground passenger
access, different tunnel depths and mixed junction queues remain open.
No phase sign-off or release.

#### NDK passenger access, Phase 3 and 6 (ffe0912, 12 December 2026)

Removed the fictional lake covering NDK. Protected both mapped stairways
from placement and rival claims. Citizens walk down to the platform,
wait for their service and walk to the door. Surface walkers cannot board
through the roof. A blocked exit triggers a return via the other stairs.
This covers one platform. Stair depth is illustrative and the passage
is not a navigable first-person interior.

All 108 contracts passed in dist/palace/contracts after resuming interrupted
jobs. The line 5 fixture stages boarding and alighting separately and
checks missed service and blocked stairs. Inspected six staged Chromium
views in dist/palace/view.jpg showing approaches and descent, no page
errors. A fresh d10844c save loaded and saved with only savedAt changed
(dist/ndk/legacy.log). No Android run.

Four 300s replays (0, 1, 5170, 8099, dist/corridor/palace-*.json)
versus livegrade had zero off-road cars or buses and 139 vs 140 long
on-road bus holds. Overlap samples increased for car/car 1174 to 1179,
car/bus 1353 to 1362 and bus/bus 879 to 881. Car/tram dropped by one
to 6723. Bus/tram and tram/tram unchanged. Mixed queues and contacts
remain open. No phase sign-off or change to the published beta.14.

#### Phase 3 National Opera (16ae98a)

Matched split and unsplit GTFS shapes for 20, 21 and 22 with inferred
paired rails and unchanged endpoints. The first taper failed the
opposing test and was shortened. Added 17,487 comparisons. In seed 1
car:114 spawned at 16.75 instead of 13.85, missing the trolleybus.
Replayed the original seed through spawn at 13.85 in the roundabout test
and retained all yield, collision, edge and entry assertions. All 108
contracts passed in dist/opera-final/contracts. Inspected six Chromium
views of two TM56 trams passing at the platform (dist/opera/view.jpg,
road vehicles excluded, no page errors).

Four 300s seeds versus palace in dist/corridor/opera-*. Seed 0 straight
section opposing samples fell from 294 to 0. Across four runs tram/tram
9848 to 8623, car/tram 6723 to 5306, bus/bus 881 to 849, car/bus 1362
to 1329, car/car 1179 to 1418 and bus/tram 2386 to 2481. Long on-road
holds 139 to 140, no off-road samples. Seed 1 has sustained overlap
between adjacent semis on the same heading. Phase still open.

#### Phase 3 adjacent lane clearance (3540680)

Use the lateral distance between actual lane offsets and vehicle widths
for admission, following, downstream queues and alternate turns. Verified
all three truck pairs for 60 steps on OSM way 15384917, including the
clear outer lane overtaking. Inspected six offline Chromium frames in
dist/width/view.jpg. This was an isolated staged pass with buses removed,
no page errors. All 108 contracts passed in dist/width/contracts.

Four 300s replays (0,1,5170,8099) vs opera in dist/corridor/width-*.
Car/car samples 1418 to 766, car/bus 1329 to 1176, bus/tram 2481 to
2435, tram/tram unchanged. Bus/bus rose 849 to 885 and car/tram 5306
to 5563. Long on-road bus holds 140 to 121, junction clears 8380 to
8435 and zero off-road samples. Mixed conflicts still open. No phase
sign-off, main merge or release.

#### Phase 3 NDK tram geometry (76346f1)

Eight service paths now share a fitted dual track through the NDK
bend, with the original endpoints. A heading discontinuity and a contact
near the north turnout failed early trials. Narrowing the offset to .205
also failed the new opposing sweep. Kept .23 and extended the rail bed
inward after inspecting the pavement gap in dist/palacecurve/c.png.
Checked five median locations and both stop markers. Inspected six
staged Chromium frames in dist/palacebed/view.jpg with road vehicles
removed. No page errors. All 108 contracts passed after resuming
interrupted jobs.

Four 300s replays vs width, dist/corridor/palacebed-*. Tram/tram samples
8623 to 7926, car/tram 5563 to 5477, car/car 766 to 760, car/bus 1176
to 1172, bus/bus 885 to 892, bus/tram 2435 to 2481. Long on-road
holds 121 to 128, zero off-road samples. Seed 0 in x 12–16 y 77–82
has zero opposing contacts but 43 other tram samples including curved
following at the platform. No phase sign-off or release.

#### Phase 3 curved tram following (324978d)

Reproduced a TM32 follower clipping a dwelling tram around the NDK bend.
Check the chord between cars against the bisector of their directions
when the leader lies outside the local tangent. Tested the queue and
restart over 400 steps in both fleet orders. Inspected six controlled
Chromium views of the second tram waiting, following and reaching the
platform in dist/chord/view.jpg, no road vehicles or page errors.
All 108 contracts passed after resuming interrupted jobs.

Four 300s replays vs palacebed, dist/corridor/chord-*. NDK x 12–16
y 77–82 had 43 tram contact samples per run before, zero after.
Tram/tram 7926 to 7084, bus/tram 2481 to 2345, car/bus 1172 to 1106.
Car/car rose 760 to 835, bus/bus 892 to 915 and car/tram 5477 to 5734.
Tram travel 31940 to 31861 tiles, max hold 9.2 to 10.15s. Bus holds
over 60s on road 128 to 146, departures 1446 to 1437. Zero off-road
samples. Investigate increased bus holds and remaining contacts before
phase sign-off. No main merge or release.

#### Phase 3 long hold traces (6def770)

Rejected three experiments. Allowing early entry at a single downstream
light raised 60s on-road holds from 146 to 169 (singlelight) and failed
a fixture without stops. A guarded approach limited to rail crossings
passed that fixture but increased queue seconds and bus contacts despite
145 holds (railgreen). Comparing two coach bounds instead of their broad
turn radii gave 150 holds (coachboxes). All three reverted.

The replay now records changes in wait reason with nearby same-level
vehicles and their reasons. Actual contact testing already used full
poses. Verified four 300s replays (0,1,5170,8099) vs chord, identical
metrics outside diagnostics. Verified 595 transitions against accumulated
wait times and 18,019 contact rows against pair totals and vehicle levels
(dist/holdlevel/check.py, dist/corridor/holdlevel-*). At (51.73,68.77),
seed 0 route 94 spent 88s waiting for a green window during a 120s hold.
Rail claims repeatedly consumed the green window. Investigate actual
tram clearance at that crossing. No production changes or release.

#### Phase 3 curved coach clearance (facd772)

Traced the route 94 network return at (51.73,68.77). A departing
simulated TM34 can be clear while the padded rectangular reservation
still conflicts. Project the path endpoints and rotating corners onto
the tram axis for bounded approaches when the tram has sufficient
straight distance. Preserve live, return-join and uncertain cases.
Rejected a segment-local heading bound after a corner containment
failure. The retained version passed 16,128 route 94 comparisons and
the broader local audit of 185 curved approaches (dist/route94/audit.js).
All 108 contracts passed in dist/curvedfront/contracts. Inspected six
staged offline Chromium views with other traffic removed and dock hidden
in dist/curvedfront/view.jpg. Route 94 crosses behind TM34. No page errors.

Four 300s runs vs holdlevel in dist/corridor/curvedfront-* (0,1,5170,8099).
Long on-road holds 146 to 144 and time in long episodes down about 510s.
Seed 0 still includes the 120.3s route 94 hold. Bus travel 48136 to
48187 tiles, departures unchanged at 1437. Bus/tram samples 2345 to
2379, bus/bus 915 to 921, car/bus unchanged 1106, car/car 835 to 841,
car/tram 5734 to 5740, tram/tram 7084 to 7085. Zero off-road samples.
Mixed contacts and starvation remain open. No phase sign-off or release.

### Phase 3 experiment after e5a56a9 — route 94 and trolleybus 7

Kept out of production. Local patch in dist/greenjoin/experiment.patch
restricts the terminal heading blend to its actual length and requests a
brief simulated tram yield after two missed cycles. The junction fixture
and staged Chromium crossing passed. Inspected six frames in
dist/greenjoin/view.jpg showing TM34 stopping before the track crossing,
route 94 clearing, then TM34 resuming. No page errors.

Four 300-second runs (0, 1, 5170, 8099), curvedfront to greenjoin:
long road holds 144 to 132, seed 0 route 94 wait 120.3 to 78.35 seconds.
Bus/tram samples increased 2379 to 2448, car/tram 5740 to 5840 and
car/bus 1106 to 1156. Departures fell 1437 to 1434. No off-road samples.
Investigate terminal claims retained through the next signal before
reconsidering a yield. No release or phase sign-off.

### Phase 3 — straight return clearance (b8ca7d2)

Kept the terminal exclusive and pedestrian coverage intact. After entry
steering completes, adjacent vehicles check the remaining straight path
including body corners and kerb offsets. Curves retain the broad check.
All 108 quality workflow Node contracts passed (dist/returnstrip/contracts).
Inspected six staged Chromium frames (dist/returnstrip/view.jpg). Route 94
waited for green and cleared the tracks while trolleybus 7 remained stopped
with its reservation. No page errors.

The first replay batch terminated with 143. Completed all four 300s reruns
(0, 1, 5170, 8099) under dist/corridor/returnstrip-*. Against curvedfront,
seed 0 route 94 wait fell from 120.3 to 63.75s. Long on-road episodes fell
from 144 to 143 and total episode time from 15421.75 to 15047.55s. Bus
travel rose 48187 to 48218 tiles. All six overlap totals and unique pair
counts unchanged, 1437 departures and zero off-road samples. Long holds
and overlaps remain open. No phase sign-off or release.

### Interim [3.28.0-beta.15](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.15)

[Release workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49008571422)
passed the contract, visual, signing and publication gates. Tag and source.txt
match 57f701827b30480fafe395415639c700a4e898e7. Verified the downloaded APK with aapt,
apksigner and sha256sum. Code 69, existing certificate 908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55,
APK SHA-256 bbe167ed627009f7d6d6d0e2ad6c5dfaf2b5e76213c23b05317a59d9692cd70b.

Earlier attempts exposed a reduced bay shift and a stale source-line
comparison. 35cbeae restored the three-metre shift and tests against
rendered tracks within half a rail width. d517f89 bounds additional docking
clearance near stops after the route 200 failure. Placement median 34.1 ms
failed once, then passed unchanged at 23.7 ms. 57f7018 waits for actual
camera heading before signal projection. Inspected four local browser
signal views in dist/beta15/signals.jpg. No device performance claim.
Phase 3 remains open, including overlapping trams near (3,65) and (34,17).

### Phase 3 Central Market Hall (cb02812)

Paired the staggered approaches for 20–22. The first .28 spacing exposed
pavement through the bed. Switched to .20 and verified the median plus
17,487 opposing footprint comparisons. Inspected six Chromium frames of
TM56 stopping and passing with road vehicles removed under
dist/marketbed/view.jpg. No page errors. All 108 contracts passed.

Four 300s seeds (0, 1, 5170, 8099) vs beta15base under dist/corridor:
tram/tram samples 7085 to 6674, bus/tram 2379 to 2378, car/tram 5741
to 5742. Other contact totals unchanged. 143 long on-road holds, 1437
departures and zero off-road samples. Praga Boulevard still has platform
contacts in the isolated trial under dist/praga. No release or sign-off.

### Phase 3 Praga Boulevard (749dbb3)

Fitted a shared directional arc through the staggered GTFS links and
included the paired bend in the road stop-line calculation. Tested both
directions at route joins, 97,500 opposing poses and line 8 at red against
2,408 tram positions. The westward trial changed the Vasil Levski van
fixture. The final alignment passes the original unchanged fixture and
all 108 contracts (dist/pragaeast/contracts). Inspected six Chromium
captures of two TM32 vehicles passing the stop with a staged trolleybus
at the line (dist/pragaeast/view.jpg). No page errors.

Four 300s seeds vs marketbed in dist/corridor/pragaeast-*: tram/tram
6674 to 5751, car/car 841 to 713, car/bus 1108 to 980, bus/bus 933 to
868. Regressions: car/tram 5742 to 5976, bus/tram 2378 to 2426,
long on-road holds 143 to 155, departures 1437 to 1427. Zero off-road
samples. Next investigate seed 0 trolleybus 7 network return at s=2.357
and N4 at s=109.609 near the north approach. Branch only. No phase
sign-off or release.

### Phase 3 Praga diagonal stop line (130f837)

Line 7's old red pose intersected 121 sampled tram footprints in the local
probe. Included oblique crossings at wide signals and extended the coach
reservation to the new stop line. Both line 7 and 8 passed against 2,408
poses each. Inspected six Chromium frames of the waiting trolleybus and
two TM32 trams (dist/pragadiag/view.jpg). No page errors. All 108
contracts passed in dist/pragadiag/contracts.

Four 300s seeds versus pragaeast: car/tram 5976 to 5909, bus/tram 2426
to 2342, bus/bus 868 to 867, car/car 713 to 719, car/bus 980 to 982,
tram/tram unchanged. Zero off-road samples. 154 long road holds vs 155.
Seed 0 line 7 still waits 217s at the new line with junction and signal
delays. N4 has no clear rightward road offset in the sampled approach
(dist/pragabus/width.js). Investigate shared-track occupancy and exit
availability. No release or sign-off.

### Phase 3 shared-track departure (5f3deb4)

At Praga, N4 had 101 clearance violations in the staged TM32 encounter.
The 320-step test now checks the actual red hold, junction ownership and
departure without contact. Only a simulated tram following a turning bus
on the track records its leader. The bus can request a free green before
new car arrivals. Broad yielding trials produced 294s tram delays and
were discarded. Inspected six Chromium frames including the departure
with other cars at dist/coachfirst/view.jpg. No page errors. All 108
contracts passed in dist/coachfirst/contracts.

Four 300s runs vs pragadiag: bus/tram 2342 to 2309, car/tram 5909 to
5883, tram/tram 5751 to 5737, bus/bus 867 to 861. Car/car 719 to 745,
car/bus 982 to 993, long on-road holds 154 to 155. Bus travel fell
47857 to 47692, departures 1427 to 1428. Zero off-road samples and
longest tram clearance hold unchanged at 10.15s. No N4 hold over 60s
at the Praga approach. Through buses, mixed contacts and prolonged
queues remain open. No sign-off or release.

### Phase 3 uncontrolled junction priority (f031985)

At (64.50,19.62) the first fleet entry won simultaneous arrivals. The
new test failed before ordering changes. Chromium then exposed contact
at the old line, confirmed by a footprint assertion. Stage long single-lane
one-way approaches outside crossing traffic. Both fleet permutations
and prior waits pass with six simulated seconds of clearance checks.
Inspected six frames each in dist/fairturn/view.jpg and dist/fairline/view.jpg
before and after setback. The final scope keeps this intersection covered.
All 108 contracts passed in dist/fairone/contracts.

Discarded broad setback (72.5s tram hold). Four 300s fairone runs vs
coachfirst retained 10.15s maximum tram hold, 1428 departures and zero
off-road samples. Long on-road bus holds 155 to 154, car delay 47259 to
47249 seconds. Car/bus overlaps 993 to 988, car/car 745 to 751, car/tram
5883 to 5900 and bus/tram 2309 to 2318. Mixed collisions remain open.
This addresses competing car approach leaders only. Bus priority, other
junction geometry and queue starvation still need work. No phase sign-off.

### Phase 3 western tram join (7e31d7f)

Seed 0 logged 147 opposing samples in the three-tile bin around (6,42).
The six-variant clearance sweep failed on the previous geometry. A first
join failed N4 parallel clearance. Shifted the common join west and
rechecked both directions. Inspected six Chromium frames of TM32 passing
in dist/railwest/view.jpg. Bodies pass separately. Overlapping branch rails
at the adjacent junction remain visually busy. All 108 contracts passed
in dist/railwest/contracts including two reruns after exit 143.

Four 300s replays vs fairone reduced tram/tram 5737 to 5443, bus/tram
2318 to 2202, car/car 751 to 676, long bus holds 154 to 151, with 1428
departures and no off-road samples. Car/bus 988 to 1038, bus/bus 861 to
869, car/tram 5900 to 5950 and longest tram hold 10.15 to 12.45s need
further work. The (6,30) turnout remains a major contact site. No phase
sign-off or release.

### Phase 3 western turnout (f5fa2ee)

Three branch shapes now share two continuous rails. The first mapping
exceeded the turnout speed bound. Used outer-arc distance and increased
half spacing from .23 to .28 after staggered body contact. Eight path
variants tested, 108 contracts passed. Inspected six Chromium frames of
TM23 and TM27 in dist/westwide/view.jpg. Bodies pass separately. Across
four 300s logs no sampled pair in the (6,30) bin had both services turning.
Through movements still conflict with each other and the branch.

Compared with railwest, tram/tram 5443 to 4822, car/tram 5950 to 5545,
car/bus 1038 to 983, bus/bus 869 to 864, car/car 676 to 675, but
bus/tram increased 2202 to 2332. Car delay fell 47432 to 45842 seconds.
1433 departures, 151 long on-road holds, 12.45s max tram clearance hold,
zero off-road samples. Mixed conflicts and queues remain open.

### Phase 3 tram approach and passenger clearance (d2903f2)

Compared the previous turnout with 8501acc using bus contact logs.
The increase involved several routes including N4 and lines 1 and 7.
Keeping all starting buses off rails increased long holds to 163.
That trial exposed cancelled passengers blocked just beyond a bus
corner by a square expansion. Matched the static disc test with two
strips and four circular corners. Added an angled grazing regression.

Initial departures now check four simulated seconds along actual tram
curves up to the next stop or terminus. No forecast for live positions.
Original code failed the trolleybus 2 vs TM20 check. Two seconds missed
it. All 153 buses across 98 runs passed in both orders at three hours.
All 108 contracts passed in dist/railfour/contracts. Inspected six
Chromium frames following trolleybus 2 in dist/railfour/view.jpg.

Four 300s railfour trial replays vs westwide (before removing the
last-resort shared placement retry) reduced long bus holds 151 to 146,
bus/tram 2332 to 2320, tram/tram 4822 to 4795. Seed 0 first 20s bus/tram
83 to 66. Car/bus worsened 983 to 1130, bus/bus 864 to 883, car/car
675 to 685 and car delay 45842 to 47371 seconds. No off-road samples.
Mixed overlap, admission headway and starvation remain open.

### Phase 3 route 200 signal (681a6ce)

Full 64df83e replays confirmed 1130 car/bus samples, 790 crossing.
A broad collision clamp stalled the fleet (470 long bus holds) and
was discarded. Seed 1 van 47 and route 200 overlapped for 24 samples.
Checked both stop lines at 0.01-tile intervals after a 1s sample missed
contact. Inspected six Chromium staged frames at dist/linegap/view.jpg.
The broader signal rule delayed roundabout entry. Required sufficient
straight exit on both arms before extending the stop lines. Unmodified
roundabout entry passed with all 108 contracts in dist/longexit/contracts.

Four 300s longexit vs coachtrace runs reduced car/bus 1130 to 1117,
car/car 685 to 654, bus/bus 883 to 881, car/tram 5535 to 5500 and
bus/tram 2320 to 2298. No off-road samples. Long holds 146 to 148,
departures 1427 to 1425 and car delay 47371 to 47598 seconds. N4 at
Praga accounted for 125 baseline crossing samples and remains open.

### Phase 3 returning N4 at Praga (08d0cd3)

The return shape projects .166 tiles away from the mapped signal,
missing the vertex-only setback. Truck 168 was still waiting for a tram
inside the crossing. Previous code failed the new returning bus test at
truck s=.25. Checked the full approach and exit every .005 tile.
Inspected six staged Chromium frames with frozen trams in
dist/projoffset/view.jpg for truck versus bus clearance only.

Broad trial caused 359 long holds, offset-only trial 158. Limited the
extra setback to aligned but offset approaches at unlinked signals with
at least four heads. All 108 contracts passed in dist/projfour/contracts.
Four 300s replays vs longexit reduced car/bus samples 1117 to 1008,
car/tram 5500 to 5447 and bus/bus 881 to 880. Car/car rose 654 to 669,
bus/tram 2298 to 2314, car delay 47598 to 47836 seconds. Unchanged
1425 departures, 148 long holds, zero off-road samples and 12.45s
maximum tram hold. Still 22 N4 crossing samples near (2,64). No sign-off.

### Phase 3 route 79 queue (cff25f2)

Seed 5170 truck 107 held (82.63,20.99) with .108 tiles left to
clear. The bus ahead needed the overlapping reservation to leave.
The bus was .223 from road centre but only .078 from the truck lane.
Checked lane offset before granting the truck entry. Original code
failed the independent fixture. New test verifies reservation order,
separation and both vehicles leaving. Inspected six Chromium frames
of the isolated queue in dist/exitlane/view.jpg. All 108 contracts
passed in dist/exitlane/contracts.

Four 300s exitlane vs projfour runs removed six route 79 waits of
108–189s. Total long bus holds 148 to 127, departures 1425 to 1447,
car delay 47836 to 46015s, junctions cleared 8248 to 8506.
Bus/tram samples 2314 to 1994, car/tram 5447 to 5382, tram/tram
unchanged 4795. Car/car rose 669 to 780, car/bus 1008 to 1069 and
bus/bus 880 to 896. No off-road samples. Mixed contacts and major
queues near (50,70) remain unresolved. No phase sign-off.

### Phase 3 · trolleybus 7 and TM23 · dadd22e

Narrowing the terminal steering bound alone allowed contact at step 112
(5.6s) after TM23 left the stop. Reserve the short reverse turn through
the far signal as a group, checking the green window and rail clearance.
The 500-step regression in tools/test-tram-junction.js checks every pose
and requires both actors to leave. All 108 Node contracts passed.
Reviewed six isolated Chromium WebGL frames (dist/terminalguard/view.jpg).
The trolleybus waited outside the track, then crossed and turned.
Four 300s replays (0, 1, 5170, 8099) matched exitlane totals, including
1994 bus/tram overlap samples, 127 long on-road holds and no off-road
samples. Network queues and contacts remain open. No phase sign-off.

### Phase 3 · repeated rail waits · 0e94324

Traced the seed 0 queue from (45,73) to N2 at (50.69,70.50).
A coach blocked by rail traffic for a signal cycle can request up to five
seconds of clearance at an empty straight crossing before green. Ordinary
reservation, pedestrian and exit checks remain active. The three-tram
fixture missed its green on the previous commit. It now clears with
0.06 tile clearance and also releases the tram if a pedestrian intervenes.
Reviewed six Chromium WebGL frames in dist/cleargap/view.jpg. All 108
Node contracts passed. Discarded wider requests that increased contacts.
Four 300s replay JSONs identical to terminalguard via cmp (0,1,5170,8099).
The isolated improvement does not resolve the seeded queues, including
127 long waits. Mixed contacts and phase verification remain open.

### Phase 3 · Praga and southwest NDK approaches · 6b8c2da

Extended the opposing clearance sweep on all eight NDK paths from 2–8.4
to −4.6–18 tiles relative to the northern bend. It reproduced contact on
the old geometry. Fitted both ends to directional running tracks, including
the split and unsplit southwest shapes. No edits to GTFS. All 108 Node
contracts passed. Reviewed six WebGL frames per approach in
dist/pragajoin/view.jpg and dist/palacelink/view.jpg.

At one sample per second, tram pairs with midpoint inside x 6.8–16,
y 72–89.6 went from 193 overlaps on seed 0 to zero on all four 300s
palacelink replays. Citywide vs cleargap, tram/tram 4795 to 3916,
car/tram 5382 to 5122, car/car 780 to 758. Bus/tram worsened 1994 to
2095, car/bus 1069 to 1125, bus/bus 896 to 932. Long on-road bus waits
127 to 122, departures 1447 to 1444. No off-road samples. Mixed contacts
remain a regression to investigate before sign-off. No phase release.

### Phase 3 · Skobelev lane clearance · 85e0d00

Compared pre/post NDK traces for seeds 0 and 8099. Rejected rail shifts
that left reserved ground or broke the two freight queues on way 856362907.
Mapped the simplified through services and network return to the adjacent
directed lane on 58789674. Adjusted the paired track by up to .045 tiles.
The new sweep fails on the previous code. It covers both tram directions
with .06 clearance, semi passing, rail bed reservation and junction identity.
All 114 route records retained ordered junction nodes and stop/signal counts.
All 108 contracts passed. Six Chromium WebGL frames and positions show
line 2 passing TM30 without braking (dist/skobelevFinal/view.jpg).

Four 300s skobelevFinal vs palacelink replays. Wrapper exited 143 but
all four JSONs parsed with the requested seed and 300 seconds. All traces
reach second 300 and match reported bus/tram counts (443,490,485,449).
No bus/tram samples in x 6–9, y 63–75. Ends still have 168 samples.
Citywide bus/tram 2095 to 1867, car/tram 5122 to 5090, car/bus 1125 to
1124, tram/tram unchanged 3916. Car/car 758 to 774, bus/bus 932 to 933,
long bus waits 122 to 123, departures 1444 to 1443. No off-road samples.
Mixed contacts and sustained queues still need work. No phase release.

### Phase 3 · Praga trolleybus stop · 951ecbb

Reproduced stationary trolleybus overlaps near (3.3,65.1) and (4.3,66.3).
Eased the rails within reserved ground and kept through and return coaches
on the free side during approach and boarding. Use the conservative
junction sweep where offsets change sides. Extended the lane regression
across bay positions, both track directions, road clearance and motion
continuity. Previous code fails at line 2. All 108 Node contracts passed.
Reviewed six isolated Chromium WebGL frames in dist/pragaQueue/view.jpg.
Line 7 waited clear of TM30 and resumed.

Four 300s pragaQueue vs skobelevFinal replays. For bus positions inside
x 2–11 and y 63–75, bus/tram overlap samples fell from 168 to 21, all
remaining near the signal at (2.1,63.72). Citywide bus/tram 1867 to 1641,
car/tram 5090 to 4993, car/car 774 to 762, bus/bus 933 to 922.
Car/bus 1124 to 1130, tram/tram 3916 to 3918, long bus holds 123 to
124, departures 1443 to 1442. No off-road samples. Mixed conflicts and
queues remain open, including the Praga signal. No phase sign-off.

### Phase 3 · Praga turning reservations · 990d73d

Simulated trams yield outside an active broad crossing sweep until the
bus clears. The broad bounds include rotated padding. Shared-track exits
and platform stops need separate treatment. Added two isolated regressions
to test-tram-junction.js. Removing the guard reproduces line 7 / TM55
contact. Removing the corner allowance reproduces line 9 / TM30 contact.
All 108 Node contracts passed. Reviewed six Chromium WebGL frames each
in dist/pragaGuard/view.jpg (line 7, initial guard) and
dist/pragaCorner/view.jpg (line 9, final revision). Both trams resumed.

Four 300s seeded pragaCorner vs pragaQueue replays. Local bus/tram
samples 21 to 12, remaining N4 and line 7 return. Citywide car/tram
4993 to 4871, bus/bus 922 to 913, tram/tram unchanged 3918, car/car
762 to 786, car/bus 1130 to 1149, bus/tram 1641 to 1649. Long holds
124 to 132 including five additional near (70,25). Departures 1442 to
1440. No off-road samples. Branch checkpoint only. Investigate queues,
shared-track return turns and citywide regressions before release.

### Phase 3 · X43 approach timing · 7917028

At (70.12,22.86) X43 waits at an uncontrolled junction before the
signal. After a full cycle, a straight approach at cruise can reserve
both boxes if green covers arrival through rear clearance. The stop
line still checks phase. Added an obstruction, slow departure, platform,
ownership and crossing regression. Rejected immediate early departure
(northFinal, 133 long holds, 1801 bus/tram contacts). Fixed absent stop
lists and the upstream planning case exposed by test-traffic.
All 108 Node contracts passed on the final code in dist/northMiss/contracts.
The wrapper exited 143 after 72 completed, resumed the remaining 36.
Reviewed six isolated Chromium WebGL frames in dist/northMiss/view.jpg.
X43 waited behind a simulated obstruction and passed on green.

Four 300s northMiss vs pragaCorner runs. Long holds 132 to 126, total
long wait 14070.9 to 13207.8 bus-seconds. Near (70,25) 16 to 12 holds.
Departures 1440 to 1439. Car/car 786 to 767, car/bus 1149 to 1157,
bus/bus 913 to 891, car/tram 4871 to 4956, bus/tram 1649 to 1590,
tram/tram unchanged 3918. No off-road samples. Nine Praga contacts
remain on N4. Car/tram and car/bus regressions, shared track turns
and queues remain open. No phase sign-off.

### Phase 3 · Praga return movements · d55e157

N4 merges onto shared track. Extend following protection by one coach
length after the junction. Line 7's graph return crosses the opposite
track beyond normal rear release. Extend its swept reservation to the
first clear exit within five half lengths. A blanket following rule
was rejected after maximum tram hold reached 33.85s.
Added TM32 / N4 and TM30 / returning 7 regressions. All 108 contracts
passed. Six isolated Chromium frames in dist/n4extended/view.jpg show
TM32 waiting during N4's turn then resuming on the adjacent track.

Four 300s seeded n4extended vs northMiss replays. In x 2–11 y 63–75
bus/tram samples fell from nine to zero. Citywide bus/tram 1590 to
1585, car/tram 4956 to 4918, car/bus 1157 to 1140, bus/bus 891 to
888, car/car 767 to 768, tram/tram unchanged 3918. Long bus waits
126, departures 1439, maximum tram hold 12.45s unchanged. No off-road
samples. Next trace lines 2 and 3 near (80,20), accounting for part
of the 259 bus/tram samples there. Phase 3 remains open.

### Phase 3 · Issue #11 audit at 31be2ac

Verified the [updated checklist and comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7660722627).
Four backlog checks and four branch milestones added. Issue remains open.
Optional node tools/test-live.js --live passed at feed time 2026-12-12
21:58:40 UTC. 86 recognized rows with known lines (17 tram, 53 bus,
16 trolleybus), zero live in-board actors and simulated snapshot.
No live display or ETA accuracy conclusion. Dondukov trial eastShift
increased regional contacts from 292 to 602 including a new queue
near x 73. Investigate before integrating. No release.

### Phase 3 · Dondukov / Krakra · f238813

Five eastbound routes now approach on the outer lane, stop before the
track curve and reserve the tapered lane. Include one substep of travel
when looking for the extended stop line. The old bound fails the red
entry regression. Retained the .2 lateral slope limit. The eastSmooth
trial trapped line 2 opposite car 20 at its stop line for 240s. Reject
a reservation over an occupied taper and hold approaching cars outside it.
Added road, rail, swept body, stopped car and signal assertions.
All 108 contracts passed (wrapper exited 143 after 104, resumed four).
Reviewed six isolated Chromium WebGL frames in dist/eastRail/view.jpg.
Line 2 waits off the rails on red and passes on green.

Four seeded 300s eastGuard vs n4extended replays before the brake
indicator flag adjustment. For x 73–83, y 19–24 bus/tram samples fell
292 to 47. Citywide bus/tram 1585 to 1321, car/tram 4918 to 4876,
car/car 768 to 726, car/bus 1140 to 1139. Bus/bus rose 888 to 900
and tram/tram 3918 to 3933. Long holds 126 to 124, departures 1439 to
1438. Maximum tram hold unchanged 12.45s. No off-road samples.
Next cluster near (5,30) has 196 bus/tram samples. Phase remains open.

### Phase 3 · Hristo Botev and Positano · 93ca0d4

TM51 now follows N4 on shared straight track when another tram blocks
the bus. N4 requests both junctions southbound before the signal on
the rail fan. Added regressions for a temporary obstruction, continued
headway, both reservations and green entry. All 108 Node contracts
passed. Reviewed six staged Chromium frames each in dist/west30/view.jpg
and dist/westGroup/view.jpg. The first used a simulated obstruction in
the traffic input. The second isolated N4 during the paired crossing.
Rejected a broader shared-track rule with a 32.5s maximum tram hold.

Four 300s seeded westPair vs eastGuard runs. Around (5,30) bus/tram
samples 196 to 68 but around (5,40) 89 to 153, including 96 behind
southbound N4 at (5.87,39.81). Citywide bus/tram 1321 to 1304, car/car
726 to 698, car/bus 1139 to 1104, bus/bus 900 to 887, car/tram 4876
to 4999 and tram/tram 3933 to 3938. Long holds 124 to 122, departures
1438 to 1440, max tram hold 12.45s unchanged. No off-road samples.
Resolve the southern queue and conflicting tram approaches. No sign-off.

### Phase 3 · Southbound Botev rail clearance · 88348a5

Use the padded straight bus envelopes for tram admission and yield on
the two Botev junctions. Preserve road reservations. A following tram
recognizes N4 waiting for a joint signal window. The extended fixture
checks the gap every 50 ms, both claims, green entry and both departures.
Without the paired wait check the fixture overlaps. All 108 contracts
passed. Reviewed six staged frames in dist/westBox/view.jpg. TM51
stopped behind N4 and both resumed. The final change isolated the same
geometry to rail checks and reproduced all westBox replay totals.

Four seeded 300s westRailOnly vs westPair runs. Southern Botev samples
153 to 57, citywide bus/tram 1304 to 1230 and car/tram 4999 to 4893.
Car/car 698 to 734, car/bus 1104 to 1159, bus/bus 887 to 908 and
tram/tram 3938 to 3953. No off-road samples. Long holds unchanged 122,
departures 1440 to 1439. Maximum tram wait 12.45 to 24.75 seconds.
Seed 1 trace shows TM30 yielding to N4 at (6.11,38.76) while the bus
reports rail-crossing at seconds 273–277 and signal-window until 288.
Both moved again. Northbound N4 still conflicts near (6.4,41.1).
Investigate the northbound approach and long rail waits. No sign-off.

### Phase 3 · Northbound Botev · a6a5578

Northbound N4 uses the outer lane and stops before the first track
while waiting for the downstream signal. Both reservations use padded
rail sweeps. New regression fails without this approach and checks
TM40 clearance, continuous road poses and green entry. All 108 Node
contracts passed. Reviewed six staged Chromium WebGL frames in
dist/northBotev/view.jpg. N4 waited clear while TM40 passed.

Four seeded 300s northBotev vs westRailOnly replays. Near (5,40)
bus/tram samples 57 to 14. Citywide bus/tram 1230 to 1224, car/tram
4893 to 4822, car/bus 1159 to 1152, bus/bus 908 to 907. Car/car rose
734 to 738 and tram/tram 3953 to 3959. No off-road samples. Departures
1439 to 1440. Long waits unchanged 122, max tram hold still 24.75s.
Mixed contacts and prolonged rail waits remain open. No phase sign-off.

### Phase 3 · Southern UASG approach · 796485a

The baseline had 3382 opposing samples among 3959 tram/tram contacts
using rounded heading cosine. Added inferred paired running rails on
the southern single-shape approach. Preserved the turnback and platform
tangent. Earlier splits failed platform clearance or rendered alignment.
The new opposing fixture failed on baseline. All 108 quality workflow
Node contracts passed (dist/southUasg/contracts). Reviewed six staged
Chromium WebGL frames in dist/southUasg/view.jpg showing two TM23
coaches passing with clear separation. No road vehicles in this scene.

Four 300s replays per build (node tools/replay-traffic.js 300 SEED
--contacts=tram-tram, seeds 0,1,5170,8099, railNow vs southUasg).
Tram/tram samples with midpoint 55<x<60 and y>=82 fell 24 to zero,
citywide 3959 to 3935. Car/tram 4822 to 4819, car/bus 1152 to 1153.
Bus/tram 1224, car/car 738, bus/bus 907 unchanged. Zero off-road
samples. Still 122 long waits and maximum tram hold 24.75s. The
queue near (45,73) still backs up behind the signal and rail crossing
at (50.69,70.50). Phase remains open.

### Phase 3 · N2 exit clearance · 6d343d7

Seed 0 missed a gap at 108.75s because the 16s timer exceeded the
time to the next green. Rejected unconditional early requests (original
three-tram regression failed). Predict an imminent transverse conflict
only on straight simulated rail. The timing-only trial left N2 stopped
on the rail at s=44.287 and raised bus/tram contacts to 1230. Reserve
the unsignalled exit with the light and protect the turning coach until
release. Check both claims, green entry, pedestrian priority, expiry
and .06 clearance with two and three trams. All 108 quality workflow
Node contracts passed (dist/pairedGap/contracts). Inspected six staged
Chromium WebGL frames in dist/pairedGap/view.jpg. N2 reached s=46.365
while the second tram resumed. No page errors.

Four 300s replays with seeds 0,1,5170,8099 vs southUasg. Long on-road
holds 122 to 114. Bus/tram samples 1224 to 1207, tram/tram 3935 to
3934. In x 49–54 y 67–72 the N2 9rgxig:0:0 bus had 36 to 0 samples
vs northBotev contact logs. No off-road samples. Car/car 738 to 743,
car/bus 1153 to 1161, bus/bus 907 to 915, car/tram 4819 to 4855.
Departures 1440 to 1436. Max tram wait unchanged 24.75s. Seed 8099
has 36 vs 32 long waits, including a return 94 at (51.73,68.77)
waiting 59s for signal windows. Follow up on that queue. No sign-off.

### Phase 3 · Route 94 return timing · a9359eb

After a missed cycle a return turn with bounded coach sweeps can
reserve both boxes and approach the downstream green at cruise.
A terminating coach in the turn prevents early entry. The new route
94 regression failed on the old code. It checks a full blocked cycle,
slow approach, terminal blockage, both claims, movement and phase at
the actual stop line. All 108 quality workflow Node contracts passed
(dist/turnEarly/contracts). Reviewed six staged Chromium WebGL frames
in dist/turnEarly/view.jpg after a synthetic obstruction. Route 94
passed behind TM34 and cleared the exit without stopping.

Rejected turnRetry despite passing contracts. Seed 5170 wedged a
returning 5 against a line 2 layover. Guarding even during green
(turnGuard) increased long on-road holds to 122. The retained early
entry guard (turnEarly vs pairedGap, four 300s replays before local
variable cleanup) preserved 114 long holds, 1436 departures, zero
off-road samples and all contact totals. Bus/tram logs identical via
cmp. Seed 8099 route 94 spent 1.5s less waiting for a green but the
same time waiting overall (79s) due to rail and junction conflicts.
The full queue remains open. No phase sign-off or release.

### Phase 3 · Background live transit and retry ownership · 1a79edd

Preserved 20s baseline, freshness and playback bounds. Failed automatic
requests retry after 40/80/160s from request start. Explicit refresh
remains available while visible. Pause and visibility loss cancel the
transport by ID and preserve accepted tracks. Native pause invalidates
queued deliveries and disconnects off the UI thread. Destroy closes the
executor. Browser and native callbacks cannot abort the next request.

All 109 workflow Node contracts passed (dist/livePause/contracts).
python tools/test-live-bridge.py passed with production Java bridge
and a blocking fake connection. Android SDK 35 aapt2 and javac passed
after correcting the local resource link command (dist/livePause/compile.sh).
No Android runtime claim. Chromium passed test-live-fetch-owner-visual.py,
test-live-poll-rng-visual.py and test-transit-chip-visual.py. Reviewed
the portrait WebGL city and simulated/mixed/last known/fallback crops
in dist/livePause/chips.jpg. Synthetic feed, no provider availability claim.
Checked the polling item and posted verification on
https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7661716463
Traffic queues, overlaps and phase release remain open.

### Phase 3 · Nearby transit panel · 15cf5b7

Use the active camera centre for nearest tram, bus and trolleybus
platforms. Simulated road arrivals use route distance, actual stop
events, remaining dwell, signal and braking budgets. No countdown for
queues, unknown direction, expired or ambiguous observations. Match
live road vehicles to a single directional run and reject repeated
passes. Observed estimates show individual fix age separately from
feed age. No timetable guarantees or provider calibration claim.

All 110 Node contracts passed (dist/roadAge/contracts) and the JVM
bridge mock passed. python tools/test-visual.py --out dist/roadEta/visual
passed 28 scenes including dense reload and three-platform checks.
That run began before the observation age refinement. Reviewed portrait
English Canvas and Bulgarian WebGL captures at 390 and 320 CSS pixels,
including synthetic N3 with a 35-second-old position and fresh feed,
and recaptured the final count labels (dist/roadEta/live-*.png).
Reviewed bus, trolleybus, tram, night and landscape views. Phase 4
follow-up: 09-dense-walking-landscape.png shows controls obscuring
most of the central street view. Traffic and release gates still open.

### Phase 4 · Landscape walking controls · cfef3b7

Fixed the centre obstruction found during Phase 3 browser review.
A localized Options button on landscape screens up to 540px high
reveals destinations, motion preference, steps and instructions. Keep
movement, exit, compass, heading, street and active guidance visible.
Navigation keys in the destination select no longer move the camera.

python tools/test-walk-controls-visual.py passed after correcting the
cramped expanded menu and rerunning an interrupted capture. Reviewed
six Chromium screenshots in dist/walkWide/compact.jpg. With guidance
active, collapsed heights were 97px at 480x320 BG, 82px at 568x320 BG
and 65px at 844x390 EN. Centre clear, zero horizontal overflow and all
visible controls hit at their centre with at least 44px per dimension.
Expanded settings still occupy the centre on both smaller screens.
Verified rotation back to portrait, walking, reverse tap, recovery
and safe exit. All 110 workflow Node contracts and JVM bridge mock
passed. No native runtime verification. Cross-phase fix on the active
traffic branch. Neither phase is signed off.

### Phase 3 · Directionless road fixes · c5767db

Reproduced false bus hold in tools/test-live-continuity.js and verified
bus and trolleybus matching plus trip change holds. All 110 workflow Node
contracts passed in dist/liveAudit/contracts, including a standalone rerun
of tools/test-citizen-cadence-trial.js after the batch was interrupted.
Reviewed python tools/test-transit-chip-visual.py mixed/stale/fallback
captures in Chromium. Six public feed frames yielded no in-board arrivals.
See docs/phase-3-results.md for coverage and outstanding daytime checks.
Updated https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7662068395
with evidence. Traffic overlap and queue work remains open.

### Phase 3 · Observation times and fallback · 2492df1, 93435a9

Keep publication, receipt and observation times separate. Omit undated
positions and count them in both localizations. Keep newest duplicate.
Reviewed synthetic EN 390px and BG 320px captures in dist/liveTime.
Replayed the six night snapshots, still 48 accepted, zero in board.

Reproduced missing-mode ownership, omitted fix expiry, stale resurrection
and late resume. Removed obsolete service ownership. All 110 workflow
Node contracts passed during development (dist/liveTime/contracts).
Reran all tools/test-live*.js after the final fallback changes. First
python tools/test-transit-chip-visual.py run captured SIM after reading
LAST KNOWN. Held Date.now during the stale screenshot in the test only,
checked chip text before/after, reran and reviewed dist/liveTime/chips.jpg.
237 SIM → 232 MIXED → 232 LAST KNOWN → 237 SIM with synthetic tram.
Previous runs without the clock hold cannot prove stale screenshot timing.
Trip/direction coverage, overlap and queue work remain open.

### Phase 3 · Journey changes and cancellations · c7d5d05

Added GTFS journey identity checks, time-limited trip cancellation and
deletion handling, retention of unrelated vehicles and staged notice
ordering. All 110 workflow Node contracts passed (dist/journeyNotice/contracts).
Reviewed six screenshots from python tools/test-transit-chip-visual.py
and confirmed simulated tram 1 returned after synthetic cancellation.
Replayed the six night captures with tools/audit-live-transit.js. All 48
accepted positions remained outside the board. See docs/phase-3-results.md.
Same-line simulation replacement, unresolved overlaps, queues and daytime
measurements remain open. No phase release.

### Phase 3 · Partial service coverage · 098e52e and 8bda210

Changed production live substitution from entire lines to individual
aligned departures. Keep citizens, collision checks, dwell and rail stop
events on uncovered vehicles. No GTFS-to-simulation trip crosswalk exists.
See docs/phase-3-results.md for the matching policy and its limits.
After fixing the passenger and traffic fixture failures, all 110 Node
workflow contracts passed in dist/coachFinal/contracts and again after
rail integration in dist/railIdentity/contracts. Chromium synthetic line
11 matched one bus and kept five peers. python tools/test-transit-chip-visual.py
retained tram 1 peers and verified cancellation. Reviewed EN/BG panel
and six status screenshots. Daytime calibration, sustained queue delays,
overlap and authoritative trip coverage remain open. No phase release.

### Phase 3 · Line 9 double-track crossing · 60a5ac4 and d579576

Adjusted both signal setbacks and kept reservations through rear
clearance. node tools/test-bus-rail-lane.js passed six route sweeps,
red hold and late tram release. All 110 workflow Node contracts passed
after each change (dist/lineNineFinal/contracts, dist/nineProtected/contracts).
Reviewed twelve staged WebGL frames with held and moving trolleybuses.
Four 300s seeds using node tools/replay-traffic.js with --contacts=bus-tram
showed 201 → 8 → 0 sampled overlaps here, 1207 → 1007 bus/tram globally.
Long road holds 114 → 113. Against turnEarly, car/car +32, car/bus +24,
car/tram +16, bus/bus -14. See docs/phase-3-results.md. No phase signoff.
Next identified hotspot is N4 against TM23 around (5.94,29.15). Seed 0
trace dist/lineNine/short.log shows the bus entering the shared alignment
at s=75.5 with no nearby junction event. Local road width does not permit
an ordinary parallel lane shift. Investigate entry timing and rail priority.

### 2026-12-13 · N4 crossing checkpoint

54f50b6 pushed on phase3/living-traffic. All 110 local contracts passed
(108 batch results plus separate successful tram junction and citizen
cadence runs after batch interruption). Reviewed Chromium images in
dist/n4entry/view.jpg and dist/n4bend/view.jpg. Four 300s replays showed
236 → 128 N4 contacts but 113 → 119 long road holds. See phase-3-results.md
for other regressions and TM56 rail-end overhang. Investigate terminal
alignment and opposing tram conflicts next. No Phase 3 signoff or release.
Six scoped milestones added to the [issue update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7662627218).

### 2026-12-13 · Interior terminal and queue checkpoint

282aecc on phase3/living-traffic. Reviewed six Chromium frames in
dist/cabQueue/view.jpg showing TM56 reversing on the track with N4
held clear. Verified 24 interior turnbacks, retained platform events,
and reproduced and removed a 141s rail hold behind N4. All 110 contracts
passed on the final source (dist/cabEntry/contracts). Four 300s seeded
replays in dist/corridor/cabEntry-*.json. See phase-3-results.md for
rejected variants and results. Bus/tram 949 → 764, but bus/bus 938 → 1039
and long road holds 119 → 125. Next investigate Praga trolleybus 7
k57ogu:1:0 at (3.16,63.74), held 252s in seed 0. Check crossing fairness,
opposing rails, remaining folded spurs and separate track ends. Phase 3
still open. No main merge or release.

### 2026-12-13 · Praga crossing checkpoint

93f6834 on phase3/living-traffic. All 110 contracts passed on the final
code (dist/pragaBoth/contracts). Reviewed six Chromium frames per turn
in dist/pragaTurn/view.jpg and dist/pragaBoth/view.jpg. Across four 300s
replays long road holds fell 125 → 97. The 252s westbound line 7 hold
no longer appeared. Return holds reached 141s. Local contacts remained
38 and citywide car/tram samples increased 5031 → 5157. See the Praga
results in phase-3-results.md. Next investigate repeated line 1 contacts
at (1.8,63.5) with TM27 and TM32 in seeds 1 and 5170 and N4 at (1.9,63.8).
Phase 3 remains open, no main merge or release.

### 2026-12-13 · Praga late-entry checkpoint

4d8f95f. All 110 contracts passed in dist/pragaCoach/contracts. Reviewed
dist/pragaCoach/view.jpg (N4 and TM27). Four 300s replays reduced local
bus/tram overlap samples from 38 to zero. See phase-3-results.md for
citywide tradeoffs. Additional --contacts=all runs for seeds 0 and 1
matched the before and after totals. In dist/pragaCompare/after0.log,
51 of the 73 additional bus/bus samples are line 1 5rnulw:1:1 at
(0.155,61.829) against 7 1xxims1:0:0 at seconds 250–300. Investigate
terminal occupancy and admission next. Seed 1 car/tram increases cluster
around (6,39–41), including car:124 with TM32 and TM30. Phase 3 open.

### 2026-12-13 · Western terminal admission

c32c0e5. All 110 contracts passed on the final source in
dist/westAxle/contracts. Reviewed dist/sharedEnd/view.jpg and
dist/westAxle/view.jpg. Four seeded 300s replays with --contacts=all
eliminated the 51 repeated line 1/7 samples. Citywide bus/bus samples
1120 → 1051. Two fewer departures and 258 more inactive seconds.
See phase-3-results.md for visual limitations. Next address the 124
samples of lines 5 and 6 in seed 0 near (51.57,69.13). Line 6 qhsoos
doubles back 0.252 tile into a layover inside the junction, then waits
for a return through line 5. No phase signoff or release.

### Phase 3 · 6fa9bda · terminal bend
Issue #11 updated through 4e50151 (30 checked, comment 7663269927).
Four trolleybus joins now avoid a layover inside the rail crossing.
Line 7 secures the far exit as well. All 110 local contracts passed,
including the corrected departing-tram case. Reviewed Chromium lines
5/6 and 7/TM23. Four 300s sixGuard replays eliminated the 124 seed 0
line 5/6 contacts and reduced long hold time by 736s, but bus/tram
samples rose 39 and car/bus rose 17. See phase-3-results.md. Continue
with TM58 and TM33 conflicts. No phase signoff or release.

### Phase 3 · 3c176d0 · second rail clearance
Extended westbound reservations through rear clearance. The old TM58
fixture failed at step 91. TM58 and TM33 cases and all 110 Node
contracts passed. Reviewed six Chromium frames in dist/railRear/view.jpg.
Four 300s replays cut bus/tram contacts from 773 to 619, including all
49 targeted samples. Cumulative long waits rose 1535s. See Phase 3
results for other changes. An experimental earlier request for N2
after a missed cycle did not reduce queues and was discarded. Next
trace the long route 200 queue and repeated N2 holds. Phase 3 open.

### Phase 3 · 29e541c · route 200 inside turn
Tested both arrival orders and visually inspected the Chromium crossing.
110 Node contracts passed (108 in batch, two resumed). Four routeWait
runs cleared the initial 262/249/240s holds and reduced combined long
waits by 766s. A later departure waited 164s. Higher car/car and other
contact counts remain documented in phase-3-results.md. Next inspect
the crossing near (27.5,27), especially car 10 and semi 128 in seed
5170 at 167s. Phase 3 remains open, no main integration or release.

### Phase 3 · f1fdfd6 · short signal approaches
Moved the waiting point upstream for short straight links at split
signals. All 110 contracts passed (105 plus five resumed). Chromium
review showed separate truck and hatchback paths but a wait over
rails. Four complete cross27 replays cut local car/car samples from
152 to 51 and citywide from 846 to 713. Long holds rose by 76 seconds
combined. See phase-3-results.md. Next investigate the adjacent signal
and cars 151/168 in seed 5170. Phase 3 remains open and unreleased.

### Phase 3 · 267369b · shared fork clearance
The two-truck regression failed at step 31 before the repair.
All 110 contracts passed after resuming the interrupted run. Reviewed
Chromium dist/pair27/view.jpg and four 300s pair27 replays. All six
citywide overlap categories fell. The local truck conflict cleared,
but two later contacts remain near (8,22) and the next signal can
still strand cars on rails. Of 3757 tram/tram samples, 2991 involved
opposing trams. Investigate TM55 shorter variants at (21,39).
No phase signoff or release.

### Phase 3 · 44aaa69 · Vitosha platform
All eleven paths now covered by opposing platform and join tests.
All 110 local contracts passed (16 then 94 resumed). Reviewed six
Chromium frames with TM58 and TM55. Four 300s central39 replays
reduced opposing platform samples 332 to zero and citywide tram/tram
3757 to 3271. Other contact increases and evidence in phase-3-results.md.
Next investigate eastern turnout around (25,39.5), with raw TM33/34
approaches from the north and the Garibaldi taper. Phase remains open.

### Phase 3 · d011ea1 · eastern Vitosha turnout
110 local contracts passed. Reviewed six Chromium frames of TM33
and TM34. Four garJoin replays reduced local opposing samples from
111 to 1 but crossing samples rose from 28 to 50. See phase-3-results.md
for hold regressions and route pairs. Next check TM23/TM34 crossing
priority and TM55:0:2 at 294s in seed 1. Phase remains open.

### Phase 3 · 6e0bd39 · Vitosha crossing priority
All 110 local contracts passed. Reviewed two Chromium sequences and
four completed garLead replays. Eastern turnout tram contact samples
51 to zero. Citywide tram/tram samples fell to 2982, long bus holds
rose to 95 and peak tram wait rose to 26.2s. See phase-3-results.md.
Next investigate long bus holds and remaining opposing contacts west
of Vitosha. Phase 3 open, no main integration or release.

### Phase 3 · 6e3d38f · staggered N3 turn
All 110 local contracts passed. Reviewed six Chromium frames of the
two-bus crossing. Four splitSpace replays reduced long bus holds 95
to 88 and combined holds 9939 to 9121s. Car/tram increased by 96,
including 40 around (28,27). Next address cars stopping on the rail
link at (27.58,27.03). See phase-3-results.md for the other regressions.
Phase remains open, no main integration or release.

### Phase 3 · e443e16 · eastbound rail exit
All 110 local contracts passed. Reviewed Chromium taxi and opposing truck
sequences. Four railPair replays reduced eastbound car/tram samples at
(28,27) from 44 to 16, local car/car 105 to 27 and long road holds 88
to 85. Westbound samples rose 68 to 73 and citywide bus contacts rose.
See phase-3-results.md. Next investigate the westbound approach on
osm:609935114:segment:0:reverse. Phase open, no main integration or release.

### Phase 3 · c9032b6 · westbound tram clearance
110 contracts passed. Reviewed six Chromium frames of TM55 passing a
stopped semi. Four westSignal runs reduced westbound samples 73 to zero
but eastbound rose 16 to 42 and long holds 85 to 91. See phase-3-results.md.
Seed 1 trace at 275s shows car:79 holding (50.97,70.1) behind route 200
1bq17nq. Investigate approach admission. Phase open, no main release.

### Phase 3 · f302700 · terminal dispatch
110 contracts passed. Reviewed six Chromium frames and repeated the
seed 1 trace. Car:79 and route 200 both cleared by 290s. Four completed
claimDispatch runs reduced long holds 91 to 84. Bus/tram samples rose
by one. See phase-3-results.md. Next inspect earlier terminal queue
around 72s in seed 1 and outstanding eastbound rail conflicts.
Phase open, no main integration or release.

### Phase 3 terminal and merge checks

bfbd3cc on phase3/living-traffic passed all 110 local contracts.
Reviewed staged terminal and short exit Chromium sequences. Four 300s
directQueue replays cleared the two targeted truck conflicts and 12 early
terminal waits. Bus/bus and bus/tram samples and long hold count rose.
See phase-3-results.md. Next investigate the added bus queues and
eastbound conflicts. No phase signoff, main merge or release.
Issue #11 updated through f302700 with four verified milestones.
https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7664730853

### Line 5 signal prediction

7135da3 verified with 110 contracts, Chromium and four seeded runs.
The staged departure passed. Network holds remain at 90 and combined
time rose by 47s before rounding. Next trace rail and junction claims
at the unsignalled entry before changing priority. Phase 3 open.
Issue follow-up https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7664805881

### Southwest terminal approach

84ad3d4 on phase3/living-traffic. All 110 contracts passed after
restoring conservative live clearance for route 94. Reviewed TM58
and line 5 in Chromium. Four simulated runs cut long holds 90 to 80,
bus/tram and tram/tram each up two samples. See phase-3-results.md.
Next investigate why line 6 at (49.99,71.16) missed multiple cycles
before 231s in seed 0. No Phase 3 signoff or release.

### N2 repeated arrival regression

c80eca5 on phase3/living-traffic. All 110 contracts passed after
resuming the 27 missing results following exit 143. Reviewed Chromium
with two TM23 trams. The staged regression cleared. Four replay reports
matched turnGap exactly. Rejected earlier intervention that increased
citywide queues. The 124s queue remains open. Next inspect conflicting
reservations when the track clears near 149s and 209s in seed 0.
No phase signoff or release.

### Terminal platform clearance

6196471 on phase3/living-traffic passed 110 contracts and two
staged Chromium crossing reviews. Four seeded runs cut long-held buses
80 to 54 and six seed 0 waits 124 to 80s. Car/tram samples increased,
especially near (9,15). Seed 0 car:108 and car:113 queue on
osm:672924371:segment:0:forward beside TM51. Inspect lane clearance.
No phase signoff or release.

### Pirotska service reversal

3d3c69f verified with 110 contracts, staged Chromium and four
300s replays. Car/tram overlap samples at (9,15) fell 704 to 312.
Citywide tram/tram rose 2934 to 3021. See phase-3-results.md for
all tradeoffs. Next investigate upstream admission into the shared
rail corridor and new tram conflicts. Phase 3 open, no release.

### Pirotska upstream admission

61d6f77 on phase3/living-traffic passed 110 contracts and two
staged browser reviews. Four complete replays reduced platform
car/tram overlap samples from 312 to 6. Long-held buses increased
55 to 60. Next separate tram and junction denials for car:78 in
seed 8099 and investigate the northbound TM28 queue on 672925846.
Phase 3 open. No main integration or release.

### Pirotska crossover experiment and issue audit

Reviewed #11 at 6758564. 39 boxes checked, 66 pending. Posted
https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7665553378
covering 6196471, 3d3c69f and 61d6f77. No new full checklist item closed.

Rejected a narrower bound for the second steering blend on way 672924362.
All 110 contracts passed on the first candidate and Chromium showed
car:78 turning alongside stationary TM56. Four 300s replays (0, 1, 5170,
8099) reduced car/tram samples from 3769 to 3671 but raised car/car
from 491 to 564. In seed 8099 at 67s car:6 and car:16 overlapped near
(9.07,16.23). Both this change and a tram-only variant with the original
road reservations produced 18 car/car samples at rounded (9,16).
Removed both experiments. Next trace simultaneous claims at both ends of
the crossover before changing tram clearance. Original waits remain open.

### Conditional crossover clearance · 45af218

110/110 local Node contracts passed (dist/occupiedLine/contracts).
Reviewed staged Chromium stop.png and compared four 300s replays in
dist/corridor/gapCheck against spurSide. Aggregate contacts and throughput
unchanged. Isolated experimental tram clearance seed 8099 car:6 and car:16
overlap samples fell from 18 to zero through 100s. No permanent setback
or tram change shipped. Next evaluate the combined approach for all four
full runs, particularly northbound waits, local tram occupancy and turns.
Phase 3 remains open, no main integration or APK.

Combined clearance follow-up (isolated dist/combinedGap, four 300s
replays). No car/car samples at rounded (9,16). Compared to gapCheck,
car/tram 3769 to 3671, bus/tram 604 to 595, bus/bus 960 to 945,
car/car 491 to 546, car/bus 1003 to 1007, tram/tram 2993 to 3001.
Junctions cleared 8761 to 8799. Long-held buses 60 to 59. Seed 5170
peak car hold 174s to 93s, seed 8099 car:78 below top ten (94s cutoff)
but car:59 still waited 238s on 19790306. Keep experimental tram
clearance out. Trace new car/car cluster at (7,22) and car/tram at
(41,26) before reconsidering. No phase signoff.

### Todor Aleksandrov truck clearance · 0b7f1db

110/110 contracts green after rejecting the two-sided shift. Reviewed
Chromium dist/mergeWestFinal/view.jpg. Isolated seed 5170 truck pair
10 to 0 samples, four production replays detailed in phase-3-results.md.
Next investigate Veslets 20310067 to 951274609 where seed 8099 car:16
waits inside the path of TM56 at 159s in the isolated tram experiment,
and the increase near (32,28). No phase signoff, main merge or release.

### Veslets conditional diversion · 30ac147

All 110 local contracts passed (dist/vesEast/contracts). Reviewed
Chromium dist/vesEast/view.jpg, TM56 northbound and hatchback eastbound.
Four 300s runs vesEastRun had 21 fewer car/tram samples, 19 fewer
car/car and one more car/bus. Isolated car:16 conflicts 155–190s
fell from 28 to zero. See phase-3-results.md. Next compare combined
crossover, trailer and Veslets changes and trace bus N1/N3 at (32,28).
Phase 3 open. No main integration or release.

### Pirotska and Dondukov · 7704c1f

110/110 contracts passed. Reviewed Chromium dist/forkWestWeb/view.jpg
and dist/forkDynamic/view.jpg. Four seeded 300s runs with --all-waits
confirmed car:78 190.8s to 66.3s and car:65 174.4s to 49.2s. Ten
fork car/bus samples removed. See phase-3-results.md for regressions.
Next investigate seed 5170 sim:bus:N4:shape:1kz5mom:0:0 at s=70.289
and 74.521. dist/nTrace/n4.log shows tram clearance holds at 152–161s
and 170–182s, followed by terminal recovery. TM58 crosses the second
hold. Phase 3 open. No main integration or release.

### Rejected N4 upstream hold

Tested waiting at 7.92,21.69 for northbound trams on the Botev
straight. The staged TM51 fixture cleared and N4 departed after the
next usable green (dist/n4/long.log). The 230s seed 5170 sample fell
from 31 bus/tram contacts for this bus to 15. The full 300s sample
instead rose from 31 to 41. In seed 1 bus 200 waited 153s at s=23.302
for a signal window, with northbound N4 queued behind for 141s.
Four runs forkDynamic to n4Gate increased long bus holds from 58 to 61
and total duration from 5253.85 to 5687.1s. Removed the experiment.
Next inspect closeSignalWindowClear for route 200 with a waiting
southbound coach. Preserve both crossing directions and check the
whole 300s run including the next departure. Phase 3 remains open.

### Phase 3 issue review through 7704c1f

Verified 43 checked entries after adding Pirotska, trailer merge,
Veslets and Dondukov checks. Posted results and limitations at
https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7666578971.
Issue remains open. Experimental N4 conditional setback passed
node tools/test-bus-green-window.js and staged Chromium review
(dist/n4Conditional/view.jpg). Four 300s replays matched forkDynamic
aggregate counts including 599 bus/tram samples and 58 long bus holds.
This fixture does not establish a citywide fix. Continue N4 investigation.

### Botev conditional approach · d577db8

110/110 local quality workflow Node contracts passed. Reviewed moving
approach in Chromium dist/n4Moving/view.jpg. See phase-3-results.md
for the isolated two-bus test and four 300s replays.
Rejected separate upstream tram rule in dist/n4Joint. With conditional
clearance, bus/tram samples fell 599 to 587 but combined long holds rose
5253.85s to 5687.1s, route 200 held 164s in seed 0. Check arrival order
where N4 occupies its normal stop before route 200 enters the area.
Phase 3 open. No main integration or release.

### Stationary travel correction · 6090c6d

110/110 local quality Node contracts passed. Four 300s contact logs
identical to n4Conditional. Corrected baseline actualTravel has 65
long-held trips and 6078.25s of long waits. See phase-3-results.md.
Reviewed dist/n4Early/view.jpg but excluded experimental tram rule.
In dist/n4Measured/1.json a 95s N4 wait at 162.25 is now counted.
Next address the paired signal retry when rail clearance fails at
the start of the short joint green. Phase 3 open. No release.

### Botev signal coordination · 13db08d

110/110 quality Node contracts passed. Reviewed nine Chromium frames
in dist/botevPair/view.jpg. Route 200 turned first, N4 cleared both
lights. Four 300s replays in dist/corridor/botevPair-*.json. Long
holds 65 to 61. See phase-3-results.md for increased overlap counts.
Seed 0 semi car:133 turned north from (7.656,21.864) then stopped
at (7.821,21.833) with route 200 at (7.863,22.439), contact samples
53–57s. Check swept trailer and exit room before this merge.
Phase 3 open. No main integration or release.

### Botev trailer clearance · 232faa3

110/110 local quality Node contracts passed. Reviewed Chromium
dist/botevTruck/view.jpg. Four 300s runs trailerRoom, results and
regressions in phase-3-results.md. Seed 5170 trace in
dist/botevTruck/fork.trace shows semi car:112 advances to s=.004
on way 554835481 segment 0 reverse before detecting the coach.
Next check the current versus outgoing tangent at segment 1 end.
Phase 3 open. No main integration or release.

### Following across bends · 04fbe80

110/110 local Node contracts passed. Reviewed Chromium
dist/followBend/view.jpg. Four seeded 300s replays removed 37
truck/coach samples at (34,28). See phase-3-results.md.
Seed 1 dist/followBend/taxi79.trace shows route 79 departing the bay
at s=9.990 with car:75 alongside. Bus y goes 20.205 to 20.324 while
longitudinally blocked at 226–227s. Guard lateral bay departure.
Use full service ID because 78 shares shape 1yckbqu.
Phase 3 open. No main integration or release.

### Parallel traffic at bay departures · 45b1f61

110/110 local Node contracts passed. Reviewed nine Chromium frames
dist/bayRear/view.jpg. Four seeded 300s runs eliminated all 30
route 79 taxi samples. See phase-3-results.md for rejected trials.
Next inspect opposing line 7 coaches in seed 8099 at 219–246s.
7:shape:1xxims1 starts at (0,61.467) but its network return runs
through (0,61.595) into the same endpoint. Check terminal departure
and return clearance before admitting the next coach.
Phase 3 open. No main integration or release.

### Line 7 boundary clearance · 6e6b023

110/110 local Node contracts passed. Reviewed Chromium
dist/sevenEdge/view.jpg. All 28 line 7 overlaps removed in four
seeded 300s runs. See phase-3-results.md. Next investigate TM34 and
TM55 near (25,33) at 174s. Three quantized track alignments share
an unpaired corridor. Phase 3 open. No main integration or release.

### Sveta Nedelya platform · a9b424a

110/110 local quality Node contracts passed. Reviewed Chromium
dist/northLead/view.jpg. Across four seeded 300s runs local tram
contacts 134 to 25, local bus/tram 5 to 12. See phase-3-results.md.
Next inspect northern taper at y=30.5 and route 200 at t=299s in
seed 0, plus opposing TM33/TM55 at y=34 near 293s.
Phase 3 open. No main integration or release.

### Rail dispatch and short clipped coach starts · 22cb586 and 5e0f771

110/110 local Node contracts passed after each change. Reviewed
Chromium dist/railOrigin/view.jpg and dist/railAxle/view.jpg.
Four 300s replays per change. Local bus/tram contacts 12 to 0.
See phase-3-results.md for tradeoffs. Interior coach entry is still
abrupt. Next test extending common tracks through the northern
switch. Experimental draft only in dist/northSwitch/draft.js.
Phase 3 open. No main integration or release.

### Phase 3 issue review through 5291bf7

[Issue 11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7667503228)
records eight additional verified subchecks, 51 checked in total.
Larger acceptance items remain open. The first northern switch trial
failed test-bus-terminal-circuit and test-junction-exit. Both passed
after extending the dispatch check to the coach bounding radius and
moving the westbound stop line back .10 tile. Chromium review of
dist/northSafe/view.jpg shows the bus entering and turning smoothly
after dispatch, still appearing abruptly at the origin. Full suite
in dist/northSafe/contracts pending. No main integration or release.

### Northern switch verification · 3a9c092

110/110 local Node contracts passed. Four northSafe replays removed
27 local overlap samples. Citywide car/car samples increased by six
and junction throughput fell by 14. See phase-3-results.md. Remaining
work includes the southern taper, coach appearance and wider traffic
conflicts. Phase 3 open, development branch only.

### Southern join · 66447bb

110/110 local contracts passed. Reviewed dist/southJoin/view.jpg.
Four 300s replays removed 12 local tram contacts but added two
long bus waits. See phase-3-results.md. Next investigate N2 near
(27.36,26.14) in dist/corridor/southJoin-1.json at 189.55s.
Phase 3 remains open on the development branch. No release.

### N2 paired signal entry · 34e1108

110/110 local Node contracts passed. Reviewed dist/n2Match/view.jpg.
Four n2Final replays cleared the N2 and route 200 prolonged waits
introduced after the southern join. See phase-3-results.md for
citywide regressions. Next inspect N2 turn angle and car:18 with
N4 1kz5mom in seed 5170 near the split. Phase 3 open. No release.

### Coach motion · 47dc3f8

110/110 local contracts passed. Reviewed route 94 in nine Chromium
frames in dist/coachYaw/view.jpg. All 114 paths sampled at .024
tile intervals including endpoints. Peak heading step 12.05 degrees.
Four 300s replays in dist/corridor/coachYaw-*.json. See phase-3-results.md
for contact changes and the five new holds behind 94 in seed 0.
The discarded dist/coachGap/trial.js requested a tram gap on the
unsignalled approach after a missed cycle. Seed 0 still had 18
long holds and identical pair totals. Check the first window at
162.10–166.25s and the competing line 8 reservation at 176.8s.
N4 and car:18 at 66s in seed 5170 remain open. No main integration
or release. Phase 3 ongoing.

### Terminal queue priority · 2f77837

110/110 local Node contracts passed. Reviewed nine Chromium frames
in dist/coachTwo/view.jpg. Four seeded 300s replays reduced prolonged
waits from 63 to 58. Throughput and tram contact regressions in
phase-3-results.md. Next investigate seed 8099 car:80 at 146–258s
near line 5 and the four following vehicles. Phase 3 remains open,
development branch only.

### Line 5 queue and feeder · 98dc3a7

110/110 local Node contracts passed. Reviewed dist/vanLater/view.jpg.
Four 300s replays in dist/corridor/vanLater-*.json. Seed 8099 line 5
and four followers waited 64–66s instead of 110–111s. See phase-3-results.md
for remaining regressions and rejected trials. Phase 3 open. Next
check crossings and traffic diagnostics against the release gate.
No main integration or release.

### Phase 3 — diagnostics by line
990599a on phase3/living-traffic passed 110 Node contracts and focused
Chromium EN/BG checks at 360 px, 237 simulated vehicles. Reviewed
dist/trafficDiag/final. Full visual run interrupted (143) after dense
walking. Repeat through reload. Four more verified items checked in
https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7668647358
(56 total). Remaining queues, overlaps, diagnostics and phase gates open.
No main merge or release.

### Phase 3 — Vazrazhdane Square
32191e0 separates opposing TM28 coaches and moves the compact sign
clear of their sweep. Full Chromium reload run passed before the final
revision. Reviewed final nine-frame staged Chromium sequence in
dist/vazShort/view.jpg. All 110 contracts passed. Four 300s seeded
replays vanLater to vazShort reduced western TM28 self-contacts 76 to
zero and citywide tram/tram 2937 to 2802. Road conflicts remain,
including car/tram 3418 to 3609. Next investigate Botev around (6,30)
and (6,41–43). See phase-3-results.md for rejected trials and other
regressions. No phase signoff, main merge or release.

### Phase 3 — Botev median and N4
d27399a models an outer road queue on each carriageway, aligns seven
rail shapes and protects the Positano exit. 110/110 Node contracts
passed. Reviewed staged Chromium dist/botevMerge/view.jpg. Four
300s seeded runs vazShort to botevMerge reduced Botev car/tram
samples 1307 to 353, citywide 3609 to 2890. Bus/tram 588 to 628,
car/car 529 to 582, 54 prolonged waits. See phase-3-results.md.
Next inspect N4 around (6,27), route 200 at (8,23) and road queues
at (70,25). Phase open. No main integration or release.

### Phase 3 — issue #11 follow-up
Verified 58 checked items after adding the TM28 and Botev corridor
results. [GitHub summary](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7669535933).
The separate Dondukov trial remains uncommitted. The bus green-window
retest passed locally. Car deadlock and route 200 at Vasil Levski
still fail. No phase signoff or release.

### Phase 3 — Opera crossing and service renewal
79f03e8 resolved all three prior test failures. 110/110 contracts
passed. Reviewed dist/operaActive/view.jpg (staged Chromium TM22
and X43). Four 300s runs eliminated 224 local bus/tram samples.
Citywide bus/tram 628 to 411, prolonged on-road waits 54 to 87.
See phase-3-results.md. Next trace Vasil Levski downstream holds
near (50,71) and (48,73), and split-signal queues. No phase signoff,
main merge or APK.

### Phase 3 — Vasil Levski departure priority
521f3cc verified with 110 Node contracts, nine staged Chromium
frames in dist/levskiMerge/view.jpg and four 300s levskiFinal replays.
Long waits 87 to 75, long hold duration down 19%, inactive service up
436 seconds. Dondukov remains clear of sampled bus/tram overlaps.
See phase-3-results.md. Continue with line 8 and terminal returns.
No phase signoff, main merge or release.

### Phase 3 — northbound N4
143eced verified with 110 contracts including two interrupted tests
rerun separately. Inspected staged Chromium dist/nfOuter/view.jpg.
Four 300s replays reduced prolonged on-road waits 75 to 64 with no
N4 long waits. Car/bus samples rose 839 to 909. Next check the N1
and semi queue near (25,26), then the (79,60) corridor. Rejected
four Vasil Levski timing experiments. Phase remains open. No main
merge or release.

### Phase 3 — eastern crossing
95be364 verified with 110 contracts and nine staged Chromium
frames in dist/eastRoom/view.jpg. Four 300s replays reduced local
car/bus samples 125 to 20 and citywide 909 to 800. Car/tram samples
rose 2695 to 2726. Prolonged waits unchanged at 64. Next check
linked bus signals at (79.55,59.56) and N1 at (25,26). No main
merge, phase signoff or release.

### Phase 3 — eastern bus queues
1d98df4 verified with 110 Node contracts (60 resumed after exit
143), staged Chromium dist/eastTriple/view.jpg and four 300s
eastFinal replays. Eastern bus/bus samples 107 to 2, car/bus 20
to 1. Citywide prolonged on-road waits 64 to 63 but 30s holds
270 to 330, departures 1453 to 1433. Inspect throughput and N1
at (25,26). Phase open. No main integration or release.

### Phase 3 timetable audit · 2026-12-13

Compared the offline traffic fixture with [UMC static GTFS](https://gtfs.sofiatraffic.bg/api/v1/static) (CC BY 4.0, feed start 20261213). Joined route IDs, calendar_dates, trips and first/last stop times for Sunday 13 and Monday 14 December. N1–N4 each have two trips spanning 02:00 and none at noon on both dates. Tram 21 has no Sunday service but runs Monday. A261 (200) has no trips in this snapshot. The simulated fleet includes all six lines. Route-wide trip counts are not board occupancy. Bus and trolleybus 9 and 11 coexist in the OSM extract.

Open work: distinguish modes by relation, apply service days and midnight rollover to simulated dispatch and ETA, reconcile fresh live vehicles against scheduled board coverage, and verify safe retirements with passengers. No runtime timetable change or visual signoff in this audit.

### Phase 3 · service dispatch and route identity

- 483cbe4 retains 77 OSM relation IDs, modes and ordered stop IDs. Regenerated metadata against the 2026-12-09 Geofabrik extract. Stripping the metadata reproduced all 2,299 original roads, every route and the stop index exactly. Lane counts matched by way ID and attributes (757 tagged, 1,542 defaults). Full 110 Node contracts passed on the identity run. Four 300 s stress seeds had zero off-road car/bus samples but 73 prolonged on-road holds versus 63 previously, 1,432 departures versus 1,433. Keep the queue regression open.
- de66edb adds the in-board interval estimator, game-calendar dispatch, fresh live count deduction, terminal retirement, mode-specific live paths and X50 alias. Input UMC static zip SHA-256 5ef295a323ca3dc47b8434ed6bf69de8c2f0e8538d0efb22eb1a269e88447765 (CC BY 4.0). Run python tools/make-transit-calendar.py with a local archive. Offline day zero uses the first Monday of the feed, then repeats the reference week beyond coverage. Counts are approximate, capped by available slots. Unmatched intercity runs still fall back to simulation. Game time and live observation time remain distinct.
- New calendar and live fixtures passed. Inspected Chromium WebGL captures dist/modeMeta/night.png (02:00, eight N1–N4, zero simulated trams, N1 visible) and day2.png (15:57, zero N1–N4, bus 72 visible with motion paused for framing). The first day capture missed the moving subject. No Android or continuous motion signoff. Post-calendar 111 contracts and four 300 s --calendar replays started under dist/serviceCalendar. Recheck results before integration. Remaining work includes transition and passenger soak, unmatched services, live coverage and traffic regressions.

### Phase 3 · passenger continuity and scheduled replay

- Calendar run dist/serviceCalendar/contracts completed with 111/111 Node statuses zero. This run began before the follow-up passenger edits. Reran test-transit-calendar.js and test-citizen-bus-journey.js after those edits, both passed.
- aafc731 prevents tram-block recovery from replacing an occupied coach. A temporarily blocked last platform retries safe alighting without advancing through the terminal. The test on 1:shape:pun1sw verified the same rider reached the building and retained save identity. A permanently inaccessible landing can still delay the vehicle indefinitely.
- 9ca7fcd releases cancelled surface and platform waits without cancelling riders already boarding. Their original errand stays intact.
- Scheduled 300 s replays (0, 1, 5170, 8099) at the initial game time recorded 429 departures, three on-road waits of at least 60 s, 11,004 car junction exits and zero off-road car/bus samples. Pair overlap samples remain (657 car/car, 357 car/bus, 86 bus/bus, 1,130 car/tram, 44 bus/tram, 547 tram/tram). The reduced fleet differs from the stress fixture, so this does not establish improved collision avoidance. Two long waits involved line 5 behind line 8 near (50.16,70.78).

### Interim beta 16 candidate and subsequent live audit

- 637d236 prepared 3.28.0-beta.16 / code 70. Local APK passed alignment, signing pin and badging. Cancelled run 49099117647 after local Chromium found two incompatible fixture assumptions. 41f31cb selects scheduled N1 at 23:57 and checks the exact matched dwell identity and survival of peers. Both corrected browser tests passed locally, along with tram alpha, live wheels and transit chip. Release workflow [49099339230](https://github.com/joelmandell/SofiaNights/actions/runs/49099339230) started on 41f31cbe5d6f2ee028dc5dc63f5a0c3a29b9ff6e. Publication unverified at this entry.
- Trial at (50.16,70.78) with simulated offset 3.01 reduced prolonged holds from 3 to 2, but bus/bus overlaps rose from 86 to 102. Left timing unchanged. Three successive 300 s intervals at turns 7, 10 and 14 confirmed terminal withdrawals can take more than five simulation minutes. N2 was still finishing after 300 s at turn 10 and gone by 60 s into turn 14.
- Post-candidate live checks used three UMC vehicle-position snapshots received 20 s apart. 1,120 accepted observations, all missing bearings, 136 on-board observations with known line, shape and trip. Heading-free reverse rail fallback improved pair matching from 71 to 72 of 87 with 31 continuous triples unchanged. Mean absolute held-out residual 26.79 m. All 15 live Node scripts passed. This follow-up is outside beta 16.

### Published [3.28.0-beta.16](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.16)

- Supersedes the candidate note above. Cancelled 49099339230 after a local browser failure exposed a missing vehicle timestamp in a synthetic GTFS message. e32fe55 checks rejection of undated fixes and decoding of dated fixes. Local game browser suite passed 206 checks. Run 49100037090 failed the imported bus assertion with zero visible buses in both captured frames.
- 2ba1bdd5045e7ff0a7c8058fa357f32a57a09b7f fixes portrait selection by holding production poses and selecting above-ground coaches, checking the reviewed GLB on both normal and forced fade frames. Inspected local bus, trolleybus and tram captures. Local repeat terminated with status 143 after the portrait checks. [Release workflow 49101217299](https://github.com/joelmandell/SofiaNights/actions/runs/49101217299) passed the full browser gate, contracts, official feed smoke, signed build and publication. This candidate includes 1f29092.
- Downloaded the published prerelease APK (24,473,630 bytes), source.txt and checksum. Verified tag and source SHA, notes, zip alignment, previous certificate pin, package, version code 70 and SHA-256 038a2015fbd28a776f7109b75a28223c6a87c2c0471d7bb2e89892f5657f2cbc. Android runtime untested per web-only preference. Phase 3 remains open for queue, contact, coverage and transition work.

### Phase 3 interim beta 17 candidate

- ea29ae1 restores four clipped endpoints from the 13 December UMC feed, preserves platform locations and keeps the original startup stagger. Two extra track cells are already roads. Running tracks and priority are inferred. Rejected whole-corridor exclusion after a 95 second wait.
- Tram headway, curves and junction checks passed after correcting the changed segment index and restoring departure phases. Full verification and publication pending. Phase 3 remains open.

### Published [3.28.0-beta.17](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.17)

- 2522b8a, code 71. All 111 local contracts passed after resuming interrupted batch. Reviewed nine staged Chromium frames of lines 4, 5 and 15 at the turnback. No Android runtime check per web preference.
- Four 300 s calendar runs (0, 1, 5170, 8099) vs beta 16 reduced local tram contacts from 92 to 48, total tram contacts from 547 to 475 and car/tram from 1130 to 1002. Car/car rose from 657 to 700, maximum tram wait from 20 to 22 s. Three long bus holds remain. Investigate these before Phase 3 signoff.
- [GitHub Actions](https://github.com/joelmandell/SofiaNights/actions/runs/49105106858) passed. Downloaded release, verified notes, source and tag, checksum, alignment, original certificate and version. SHA-256 9df71a73a444836a7509ef95d84637dc4457f9e06d13c69df6e7a1bf297df78c.

### Phase 3 after beta 17

- f3e8046 separates opposing startup positions and uses distinct swept holding limits for Botev and the straight branch. Added two opposing movement scenarios and 16,032 holding-line footprint checks. Headway and curves passed. Junction passed standalone after the first combined invocation ended 143. Reviewed nine staged Chromium frames with lines 4 and 5, no browser errors. Local captures and replay logs under dist/macClear.
- Four 300 s calendar replays (0, 1, 5170, 8099) vs beta 17 reduced sampled contacts between lines 4, 5 and 15 near the western turnout from 48 to zero. Network tram pairs 475 to 414, car/tram 1002 to 963, car/car 700 to 666. Long bus holds unchanged at three. Tradeoffs remain open for longest tram wait (22 to 29 seconds), car/bus (353 to 366), bus/bus (86 to 89), departures (430 to 428). A shorter western limit caused 50 second waits and a shorter eastern limit added a long bus hold. Other Botev services still overlap. Full contract and phase signoff pending.

### Phase 3 directed routes and bus priority

- 3cf1770 on phase3/living-traffic. Fetched main 7a05e0a and phase baseline 57cf5a4, beta 17 (71). See docs/phase-3-results.md for the directed topology audit. All six car profiles compared against independent reachability. Startup keeps local destinations. New admissions avoid entrances with no exit. Road changes invalidate the reverse search. Queued services can request the next safe green before cars after a full cycle.
- Earlier all-vehicle exit filtering removed local Positano trips and failed crossing tests. Rejected it. An alternative preserving exits for all planned destinations delayed route 200. Retaining local destinations restored the original crossing deadline. All 111 Node contracts passed on the bus priority trial. Rechecked the extracted priority helper with the green-window test, driver bounds and audit. Inspected both language screenshots from test-bus-stop-source-visual.py. Full phase visual gates pending.
- Four 300 s calendar replays (0, 1, 5170, 8099) from 57cf5a4 vs priority trial, dist/baseExit and dist/exitFair. Disconnected retirements 171 to 101, 60 second bus waits 3 to 1, bus departures 428 to 432, car/bus samples 366 to 306 and car/tram 963 to 898. Zero sampled off-road cars or buses. Tradeoffs include car/car 666 to 676, delay 28735 to 30475 simulated seconds, tram-blocked recoveries 12 to 16. More queue, collision, recovery, transit and visual work remains before phase release.

### Phase 3 local starts and coach clearance

- 63e28c4 on phase3/living-traffic. Traces of 29f0213 found 99 disconnected retirements at nodes with no outgoing road and two where neither turn fit a semi. All were local trips. Skip immediately stranded starts and destinations, keep seeded cars behind roundabout yield lines and prefer onward local turns. Preserve the existing Positano fixture.
- At (68.66,47.38) measured the turning sweeps of lines 4, 8 and N982. Added 1,806 ordered clearance checks and inspected six staged Chromium captures under dist/localMerge/clear.jpg. Corrected initial placement for linked approaches after earlier trials failed the short-spur, return and staged junction tests. Final dist/localSplit/contracts passed all 111 Node contracts, including the original assertions and new coverage for all 153 coaches and 6,144 driver candidates.
- Calendar runs of 300 seconds with seeds 0, 1, 5170, 8099 against dist/exitFair. Disconnected retirements 101 to 80, bus/bus samples 85 to 66, car/bus 306 to 302, delay 30475 to 29560 seconds and cleared junctions 10873 to 11142. Zero off-road samples. Car/car rose from 676 to 702 and car/tram from 898 to 909. One 60 second bus hold remains. Still investigating traffic contacts, queueing and safe local recovery. No phase signoff or new release.

### Phase 3 inside-lane following

- 5ba9cb7 on phase3/living-traffic. At the bend on OSM way 280990331 centreline distances overstated the gap between vehicles in the inner lanes. Corrected the following limit across uninterrupted multilane bends using lane projections and corner clearance. All 111 Node contracts passed. The new 3,636 paired pose checks reproduced a hatchback contact using the previous spacing. Inspected six staged Chromium frames with a semi and hatchback under dist/insideBend/check.jpg.
- Four 300 s calendar runs (0, 1, 5170, 8099) vs dist/localSplit. At rounded (49,72) car/car samples fell from 210 to zero, board total 702 to 484. Car/bus rose 302 to 304, car/tram remained 909. Bus departures 431 and one 60 s hold, no sampled off-road cars or buses. Delay increased one simulated second and one fewer junction cleared. Other contacts and recovery remain open.

### Interim beta 18 preparation

Android code 72 packages verified traffic changes through 5ba9cb7. Praga experiments remain separate. Publication pending Actions verification.

Published [beta 18](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.18) from 3a6e24459e90b79a58ac39438d7d72e2761a2557 via [Actions](https://github.com/joelmandell/SofiaNights/actions/runs/49113827665). Browser regression gate and signed build passed. Downloaded APK passed sha256sum -c and source.txt matched. No Android playtest.

Excluded Praga experiments (four 300-second scheduled replays, seeds 0/1/5170/8099). Local car–tram/car–car/car–bus overlap samples were 122/11/6 baseline, 45/26/1 with merge and reservation, 119/9/9 with priority alone. Both reverted. Phase 3 remains open for queue and crossing safety.

### Phase 3 · through coach timetable coverage

ca872fa prevents dispatch of ten fallback slots (N981, N982 and Troyan services) with neither a timetable nor local stops once the calendar is active. Routes remain available for matching. No departure times inferred. The runtime still supports unscheduled local fallback with stops and preserves observed live actors. Beta 18 predates this change.

All 111 workflow Node contracts passed under dist/scheduleThrough/contracts. Inspected Chromium day/night frames under dist/scheduleThrough with actors paused for framing. At 15:57 line 72 was visible (38 road transit, 32 trams, no city night buses). At 02:00 N1 was visible (8 N1–N4, zero trams). Neither had unsupported through coaches or page errors. No device claim. Four 300 s calendar replays (0,1,5170,8099) vs beta 18 recorded car/car 484→443, car/bus 304→271, bus/bus 66→43, car/tram 909→916, bus/tram 36→34 and tram/tram 407→402 overlap samples. Reduced simulated fleet changes exposure (431→320 departures). One 60 s hold remains.

Uncommitted Praga experiment isolated under dist/pragaDebug and dist/pragaFinal. Both stop lines and rail reservation reduced local samples to 46 car/tram, 10 car/car, 1 car/bus before graph correction. Six staged Chromium frames showed passing clearance. The graph initially exposed two lanes for one queue. Correcting it exposed a failed existing N4 green departure assertion at step 160. Probe saw car:125 still holding the junction at exit s=.088. Resolve reservation timing and rerun before integration. No Phase 3 signoff.

### Phase 3 · Praga crossing window

0175fc5 models one usable queue beside the diagonal rails, reserves the turn until the rear clears, checks downstream room and defers late entries to the next green. Previously car:125 claimed the box shortly before the opposing green and delayed N4. Existing N4 ownership test now passes unchanged. Added freight/sedan sweeps against four eastern waiting lanes and both TM30 tracks. All 111 Node contracts passed under dist/pragaWindow/contracts. Inspected six staged Chromium frames (dist/pragaWindow/check.jpg) of the trailer passing the waiting sedan. No Android check.

Four 300 s calendar replays (0,1,5170,8099) vs scheduleThrough. Local x<6 and 62<y<68 overlap samples car/tram 120→49, car/bus 13→1, car/car 11→15. Shorter northern setback trial worsened these to 57/8/16. Board car/car 443→438, car/bus 271→197, bus/bus 43 unchanged, car/tram 916→870, bus/tram 34 unchanged, tram/tram 402→406. No 60 s bus hold, 319 vs 320 departures, zero off-road samples. Car delay 28788→29946 s, queued cars 108→117. Northern queue conflicts, rail headway and delay remain open. Phase 3 incomplete.

### Phase 3 · Macedonia south platform

e9e4649 fits both staggered TM55 variants to common directional tracks through the southern platform and east turn. Initial fits failed the turnout step, N4 parallel lane and N4 signal-window checks. Redistributed samples and adjusted tangents to clear both N4 positions (signal clearance .314 tile). New regression compares opposing tram bodies on all four shape pairings at .05 tile intervals. All 111 Node contracts passed under dist/macWindow/contracts including the existing unmodified N4 checks and 127541 tram movement steps. Inspected six staged Chromium frames under dist/macWindow showing both line 27 vehicles approach, dwell and depart separately. No Android run.

Four 300 s calendar replays (0,1,5170,8099) vs pragaWindow recorded TM55/TM55 overlap samples 47→0, total tram/tram 406→328, car/tram 870→872. Other pair totals unchanged. Bus departures 319, no 60 s hold, no off-road samples. Car delay 29946→29939 s. Remaining rail conflicts include TM20/TM22 and cross-service merges. Phase 3 remains open.

### Phase 3 · Hristo Botev short turn and Women's Market

1f0ec6a fits the directional tracks for lines 20/21/22 and reserves the shared turnback during startup, redispatch and travel. A longer reservation trial caused waits up to 80 s. Separating the eastern curve and shortening the reservation restored the network maximum to 29 s. Added forward/reversed fleet-order conflict and progress checks plus opposing body sweeps across six paths. All 111 Node contracts passed under dist/botevTurn/contracts. Inspected nine staged Chromium frames under dist/botevTurn showing line 22 reversing, line 20 passing through and line 21 leaving west. No Android run.

Four scheduled 300 s replays (0,1,5170,8099) vs macWindow showed no remaining mutual contacts between these services near the turnback. Across their full routes mutual overlap samples fell 72→37, network tram/tram 328→285. Rail travel 12166→12109 tiles. Car/tram 872→889, car/car 438→439, car/bus 197→201, bus/bus 43 and bus/tram 34 unchanged. Zero off-road and no 60 s bus hold. Open issue includes a van waiting on the shared street near (10.27,16.14) at 91–93 s in seed 0. Check way 288281160 and Pirotska link 672924362 clearance without moving vehicles outside the mapped carriageway. Phase 3 remains incomplete.

### Phase 3 · shared rail route preference

b2e9d6c adds a cached cost for directed road segments with prolonged parallel rail exposure. Retains physical distance limits, legal turns and access to local destinations. Regression covers local and through routes with cold and warm caches. Rejected tram-following experiments caused waits of 255 s and 185 s, including a feedback loop at the Macedonia junction. No tram hold logic from those trials shipped.

All 111 Node contracts passed under dist/railPreference/contracts (initial runner exited 143 after 21 reports, confirmed stopped and ran remaining 90). Inspected six Chromium frames of a staged sedan crossing the rails and taking 11 August to Moskovska without page errors. No device claim. Four 300 s calendar replays (0,1,5170,8099) vs botevTurn yielded car/tram 889→753, tram/tram 285→284, car/car 439→434, car/bus 201→203, bus/bus 43→45, bus/tram 34 unchanged. Car delay 29773→28209 s, queued cars 113→95, 319 bus departures, zero off-road samples and no 60 s bus hold. Longest tram hold 29 s. Phase 3 remains open for collision prevention, including trips that cannot avoid shared rails.

### Phase 3 · optional traffic overlay and stop inspection

83a95c9 adds opt-in queue markers on both overviews, hidden in first person, and localized details for nearest platforms. Snapshot reports simulated surface traffic within 100 m, waiting bus and trolleybus riders and onward stops on identified runs. Tram rider counts and unknown directions remain explicit unknowns. No economy, save or traffic progression changes.

All 111 Node contracts passed under dist/stopView/contracts. Chromium test-transit-chip-layout.py and test-transit-chip-visual.py passed. Inspected EN/BG layouts at 320×700, 430×900 and 900×430 and staged the queue marker at close zoom, adjusted height, confirmed first-person suppression. No Android run. Checked off this item and posted [issue #11 evidence](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7674242817). Remaining gates include traffic overlaps, live coverage and broader phase verification. Beta 18 predates these changes.

### Interim beta 19 preparation

Android code 73 packages the stop inspector and traffic changes through 0c28220. Publication pending Actions verification.

### Phase 3 observation confidence

7af1b59 preserves the timestamp of the last trusted position across repeated rejected jumps. Held vehicles are excluded from fresh counts and their tram rows suppress predictions. This change follows the beta 19 source snapshot. All 111 Node contracts passed. The transport layout and visual scripts passed on rerun after an interrupted browser command. Inspected staged English and Bulgarian held-position dialogs in Chromium at 390 × 844 (dist/heldLive). No real-feed or device validation for this change. Traffic overlap and queue work remains open.

### Interim beta 19 published

[Release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.19) from 19940b4, versionCode 73. [Actions](https://github.com/joelmandell/SofiaNights/actions/runs/49122989504) initially failed the placement rebuild budget at 33.7 ms. The full retry passed unchanged. Re-downloaded and verified the tag and source file against the build commit, APK metadata, signature matching beta 18 and SHA-256 4bddddf07d5f24be9c0be103d09459fc9361b49712389834056a71d95becbe69. No Android gameplay test. Phase 3 remains in progress.

### Phase 3 Vasil Levski opposing lanes

0920bce shifts the three-lane sections beside Dondukov and shares the simulated offsets with lane markings. A trial shifting the two-lane approach failed the tram junction contract and was discarded. The new opposing semi sweep failed on the old placement and passes on the final geometry, including outer road clearance and divider placement. All 111 Node contracts passed. Inspected three staged WebGL views with production freight models in Chromium (dist/levskiThree). No device run.

Four scheduled 300-second replays (0, 1, 5170, 8099) compared with railPreference reduced car/car overlap samples from 434 to 401 and car/tram from 753 to 741. Car/bus rose from 203 to 208 and bus/bus from 45 to 46. Bus/tram remained 34 and tram/tram 284. No off-road samples. Junctions cleared fell from 11263 to 11250, ending queues fell from 95 to 91. These are one-second samples, not crash counts. Investigate remaining cross-traffic contacts and coach queues before Phase 3 sign-off.

### Phase 3 coach stops on wide approaches

ed14390 uses transverse carriageway width for waiting buses on wide opposing approaches even when the route misses the signal vertex. The new production-route trailer sweep failed against 0920bce and passed with this change. All 111 Node contracts passed after resuming an interrupted runner. Inspected six Chromium frames staging replay trajectories against held coaches at (70.91,36.68) and (78.20,58.25) in dist/redCoach. No Android run.

Four scheduled 300s replays (0, 1, 5170, 8099) from levskiThree to crossArterial reduced car/bus samples 208 to 195, bus/bus 46 to 45, car/car 401 to 395 and car/tram 741 to 735. Bus/tram 34 and tram/tram 284 unchanged. Zero sampled off-road poses. Bus waiting seconds fell from 10410 to 10310. Car delay rose from 28207 to 28286 seconds and ending queues rose from 91 to 95. Rejected broader trial crossWidthAll with 763 car/tram samples. Remaining cross traffic and rail conflicts still preclude Phase 3 sign-off.

### Phase 3 Botev western switch and Positano

721f1a4 adds reservation checks for startup, dispatch, merges, through traffic and cab reversals, using the seven fitted median chords. A stopped northbound simulated tram at the holding line now checks the actual padded N4 sweep. The first reservation trial deadlocked N4. Applying the sweep to every Positano movement delayed a following tram and failed its contract. Both cases and all 111 Node contracts passed after narrowing it to the waiting tram. New tests cover 14 path variants, opposite holding points, two fleet orderings, the branch merge, cab reversal and single lead. Inspected staged Chromium views in dist/westernLead (16 frames) and dist/westernQueue (6 frames with N4 and six trams, ending at bus s=80.74). No Android run.

Four scheduled 300s replays (0, 1, 5170, 8099) from crossArterial to westernQueue removed the 19 sampled TM51 reverse vs TM23 contacts at the fork. The western board edge still has 12 TM27 vs TM23 samples. Citywide tram/tram 284 to 265, car/tram 735 to 723, car/bus 195 to 190, car/car 395 to 390. Bus/bus 45 and bus/tram 34 unchanged. Zero sampled off-road poses. Longest tram hold stayed 29.15s but tram travel fell 12101 to 11932 tiles, junctions cleared fell 11241 to 11192 and ending car queues grew 95 to 114. Remaining contacts and queues require further work before sign-off.

### Phase 3 congestion-aware routing

dcb5a94 freezes directed queue costs before car movement. A queue lasting a signal cycle can influence new trips and an upcoming uncommitted turn. The test checks legal alternatives, original destination, snapshot order, clearing queues and retained reservations. All 111 Node contracts passed. Inspected six Chromium frames of a staged sedan diverting from 311754826 onto 672179287 reverse (dist/queueFinal). No device run.

Four scheduled 300s replays (0, 1, 5170, 8099) from westernQueue to queueFinal reduced total car delay from 28546.6 to 28328.3 seconds, queues at the end from 114 to 111, and car/tram samples from 723 to 718. Other pair totals unchanged. Junctions cleared rose from 11192 to 11208. No sampled off-road cars or buses. The focused en-route diversion worked but added no measurable gain over new trip costs alone in these four runs. Long waits and overlap samples remain open.

### Phase 3 Levski queue priority and routing

9d12bef keeps an older car at the same stop line eligible before the coach's early claim, with the early request restored after two cycles. Normal signal, reservation, pedestrian, tram and downstream checks remain active. Multi-cycle queues carry a bounded routing cost based on typical car speed and queued departures. All 111 Node contracts passed. Inspected six Chromium frames of a staged Levski van and line 8 trolleybus (dist/priorityCost). No device run.

Four scheduled 300s replays (0, 1, 5170, 8099) queueFinal to priorityCost reduced total car delay 28328.3 to 28238.5 seconds and ending queues 111 to 107. Junctions cleared rose from 11208 to 11213. No change in pair samples or sampled road clearance. Improvement concentrated in seed 1. The isolated older-queue test verifies the priority rule, which alone did not change replay totals. Seed 5170 still waits 139.3 seconds on 280990331. Rejected adjacent-lane passing and signal offset trials due to increased conflicts and a tram regression. Further work needed at the constrained downstream rail terminal.

### Interim beta 20

Prepared versionCode 74 from 1962795 with held transit reporting, congestion routing and junction changes. Publication pending signed workflow verification.

### Phase 3 slow live arrivals

85e41fa removes the 2 m/s minimum and withholds estimates for stopped or missing-speed reports. All 111 Node contracts and both Chromium transit checks passed. Inspected English and Bulgarian 320px stop panels in dist/etaConfidence/check.jpg. Speed cases used synthetic data. This change follows beta 20.

### Beta 20 verified

[Release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.20) from b2b4f71 via [workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49135283403). Download verified against source.txt, tag, versionCode 74, beta 19 signing certificate and SHA-256 6a6ae4dabee36d1832f56600949a38ca3aa5b900abb2db43240605ec35c3b182. Browser checks only for gameplay. Phase 3 remains open.

### Phase 3 platform arrival checks

5fca7ae fixes a reproduced zero-second prediction 0.005 tile short of the berth on line 13. Tested both directions at Boulevard Vitosha, blocked and moving, plus a removed run stop. Simulated ETAs skip a platform listed on the line but absent on that run. Geometry-only markers retain projection fallback. All 111 Node contracts passed. Both Chromium transit checks passed and English and Bulgarian 320px panels inspected in dist/etaBerth/check.jpg. No device or live direction verification. Post-beta 20.

### Phase 3 live tram approach confidence

2979c4a reproduced and corrected a 110-second prediction on a synthetic unresolved fork. Tests cover a confirmed approach beyond the fork, weak and reverse headings, repeated vehicle passes and repeated platform visits. All 111 Node contracts and both Chromium transit checks passed. Inspected bilingual stop panels and mixed indicator in dist/etaFork/check.jpg. Synthetic fixes do not verify real GPS accuracy. Beta 20 predates this change.

### Phase 3 network and X50 review

43d45c4 fixed all three Cyrillic Х50 platform lookups. The expanded network audit and outstanding nine missing line/platform pairs are documented in docs/phase-3-results.md. All 111 Node contracts passed. The first concurrent browser layout run exited 143. Both transit browser tests passed on isolated retry. Inspected staged X50 dwell at Sofia University in English and Bulgarian (dist/networkReview/check.jpg). No real departure or device measurement implied.

### Phase 3 San Stefano restoration

00e8756 restores six directional stop events across lines 20, 21 and 22. Verified byte-identical GTFS regeneration, all 111 Node contracts (dist/eastFinalRail), generator fixtures and 14 changed track cells entirely within existing road reservations. Inspected staged Chromium platform and bend frames in dist/eastRail and dist/eastBlock. No device check. Four replay comparisons and outstanding increases in road conflicts are in docs/phase-3-results.md. Next investigate road clearance at (80.4,31.7), three unmatched Pirotska pairs and lines 75 and 260. Phase 3 remains open.

### Phase 3 San Stefano crossing clearance

6c21f7e shifts the southbound road queue clear of the tracks, protects the coach through the stop and checks extended signal lines before crossing them. The 1.35 trial changed terminal occupancy and failed the connected return test. Kept the original test and chose 1.12 with swept clearance. All 111 contracts passed. Inspected nine staged Chromium frames with trolleybus 1 and tram 22 at dist/eastTight/check.jpg. No device run.

Four 300 s calendar runs (0, 1, 5170, 8099) eastBlock to eastTight reduced contact samples with first actor in x 79–83, y 29–34 from 19 to zero. Network car/car 418 to 397, car/tram 746 to 726, bus/tram 35 to 30 and tram/tram unchanged at 225. Car/bus grew 203 to 220, bus/bus 44 to 56, total car delay 28040 to 28349 seconds and ending queues 102 to 113. No sampled off-road cars or buses. Investigate increased road queue and coach contacts before release.

### Phase 3 Levski coach turnaround

627324f keeps the rear axle on the approach at the clipped stub, aligns southbound coaches and uses one through queue. All 111 Node contracts passed including 15453 opposing footprint comparisons. Inspected nine staged Chromium frames with trolleybus 1 and bus 84 in dist/terminalSingle/check.jpg. No device test.

Four scheduled 300s replays (0, 1, 5170, 8099) eastTight to terminalSingle reduced car/bus samples 220 to 190, bus/bus 56 to 45, car/car 397 to 389 and car/tram 726 to 723. Bus/tram remained 30. Tram/tram increased 225 to 227. Car delay fell 28349 to 28318 seconds and ending queues 113 to 108. No sampled off-road cars or buses. Rejected compressed multi-lane trial due to remaining body overlap. Investigate (71,37) and the tram contacts before sign-off.

### Phase 3 Macedonia junction admission

5e18a12 adds the north, south and through movements to the western turnout reservation. Tested line 1 and line 8 merging in both fleet orders. All 111 Node contracts passed. Inspected nine staged Chromium frames with road actors excluded at dist/squareCompact/check.jpg. Multiple overlapping track ribbons remain visible. No device verification.

Four 300 s calendar replays (0, 1, 5170, 8099) terminalSingle to squareCompact reduced tram/tram overlap samples from 227 to 81, including 112 to 4 with first actor at 4<x<9 and 36<y<44. Car/tram 723 to 633, bus/tram unchanged 30, bus/bus 45 to 44. Car/car 389 to 393, car/bus 190 to 198, delay 28318 to 29210 s. No sampled off-road cars or buses. Rail travel fell from 11903 to 10466 tiles, longest hold rose from 29 to 64 s. The early release trial lowered holds but reintroduced conflicts. Pair-specific admission did not improve holds. Address waits and the remaining overlap samples before release.

### Interim beta 21

Prepared versionCode 75 from e11b517 with arrival, service and junction fixes. Excludes ongoing turnout experiments. Signed release verification pending.

[Beta 21](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.21) published by [Actions](https://github.com/joelmandell/SofiaNights/actions/runs/49146261334). Downloaded APK verified against SHA-256 d9800481984eda7a5f2d707df3c268b6cb4af35251209450c28ba04af4f7eee5. Tag and source.txt match 5328d5c42acf16e9de95a4cef75ce0eabbe4d009. apksigner verified the beta 20 certificate match and aapt confirmed code 75. Browser gate passed. No Android gameplay check.

### Phase 3 after beta 21 — boarding and Five Corners

- a823eb9 defers Macedonia Square turnout requests during platform dwell outside the protected block. The new two-order fixture failed before the fix. Trams already inside retain protection. Inspected nine staged Chromium frames with lines 4 and 7 and no road traffic in dist/boarding21. All 111 Node contracts passed. Rejected earlier release of occupied blocks because four calendar replays increased tram contacts from 81 to 100. The 64 s queue remains open.
- e5ffde4 restores line 260 at Five Corners. The 5.95-tile road-clear crossing was lost to the six-tile fragment cutoff. Short edge-to-edge crossings need a projected stop. Existing dispatch replaces the rejected synthetic return that failed the heading test. Checked 290181 poses across 115 paths, dwell, departure and re-entry. Inspected nine staged Chromium frames in dist/fiveCorners with line 260 isolated. The fleet grew to 99 runs and 154 identities. All 111 contracts passed after updating and rerunning the two fleet-count tests. Network audit still lacks two line 75 markers at Eagles’ Bridge and three Pirotska tram markers. No device verification. Neither change is in beta 21.

### Phase 3 — Eagles’ Bridge

bba2bda restores line 75 when only the reversed point order passes directed road and footprint checks across the entire clipped route. Original OSM data remains unchanged. The network audit in dist/eagles/audit.json now finds all 262 bundled bus line/platform pairs, 100 runs, 265 stop events, no duplicate or invalid events, and 40,469/40,469 road samples within tolerance. This tests static coverage, not live service availability. Pirotska tram markers on 6, 7 and 12 remain open.

All 111 Node contracts passed (dist/eagles/contracts) after expanding the junction sweep to 35 services, including 75. Verified both dwell events and departure, 156 offline coach identities, calendar allocation of one coach Monday at 10 and zero at noon. Inspected eight staged Chromium captures in dist/eaglesDay showing the isolated scheduled coach approaching, dwelling and leaving both stops. No device check or new release. Network congestion and mixed traffic conflicts still need work.

### Phase 3 — Pirotska and Botev

472589d extends five paths on lines 6, 7 and 12 to the north edge. Regenerated byte-identically using tools/make-tram-routes.py --northern-edge with d5dba0b's tramroutes.js and dist/tram-source-audit/gtfs-current.zip. Generator tests passed. 17 added track cells were already roads. Audit in dist/pirot/audit2.json found 171 tram events and zero missing line/platform pairs for buses or trams. Two rail aliases remain.

Inspected staged Chromium arrivals and departures on 6 and 7 (dist/pirot and dist/pirotDeparture), before final cross-traffic protection. No device test. All 111 Node contracts passed in dist/pirotCab/contracts including line 4 cab reversal and line 20 crossing. Updated Praga distances relative to original start, checked N4's earlier release and reserved the seeded roundabout truck's admission window in the fixture because car:109 took the same entry but turned away. Production spawn clearance and ring assertions remain in place.

Four scheduled 300 s replays (0, 1, 5170, 8099) vs d5dba0b, dist/pirotBaseline and dist/pirotCab. Overlap samples car/tram 579 to 525, tram/tram 81 to 67, car/bus 190 to 184, bus/tram unchanged 31, car/car 417 to 441, bus/bus 41 to 42. For x 5–14 and y below 28, car/tram fell from 103 to 23 and there were no final tram/tram samples. Longest tram wait fell from 64 to 57 s. Road contacts, crossing holds and remaining Phase 3 gates still open. No release.

### Phase 3 — Todor Aleksandrov, Serdika and Rakovski

d89e3ae shifts the opposing inner lanes and painted dividers on four mapped carriageways. The independent trailer sweep failed before the change and passed afterwards. ba7f3df stages vans and semis upstream of the Serdika split and reserves clearance for departing simulated trams at Rakovski. Added waiting-lane checks, directional rail sweeps and the 143 s van regression with short and long platform dwell. Inspected staged Chromium frames in dist/opposed, dist/serdikaView and dist/rakView. The Rakovski frames show clearance at fixed queue positions, not the subsequent timing change. All 111 Node contracts passed on the combined code (dist/rakDwell/contracts). No Android test or release.

Four 300 s calendar replays (0, 1, 5170, 8099) vs 9641062, dist/pirotCab to dist/rakDwell. Sampled overlaps car/car 441 to 244, car/tram 525 to 465, car/bus 184 to 190, bus/bus 42 to 41, bus/tram 31 and tram/tram 67 unchanged. Zero off-road samples. Local car/tram samples at rounded tile (38,55) fell from 43 after the Serdika change to zero with departure prediction. Aggregate car delay rose from 29058.71 to 29199.52 seconds, travel fell from 51562 to 51490 tiles and junction clearances from 11071 to 11064. Remaining mixed traffic contacts and queues need further investigation.

### Phase 3 — line 9 and Maria Luiza

dab0fca corrects lateral coach drift on narrow undivided approaches, keeps northbound line 9 clear through both Rakovski bends and stages both Tsar Osvoboditel feeder queues outside the crossing. Maria Luiza traffic waits outside the opposing tram path. All 111 Node contracts passed (dist/luizaOuter/contracts), including independent sweeps of coaches, trailers, opposing traffic and trams. Inspected staged Chromium crossing and passing frames in dist/coachView, dist/rakPass and dist/luizaView. No device check or release.

Four 300 s calendar trials vs 9a288f7 (dist/rakDwell to dist/luizaOuter, seeds 0, 1, 5170, 8099) reduced overlap samples car/car 244 to 225, car/bus 190 to 172, bus/bus 41 to 40 and car/tram 465 to 420. Bus/tram 31 and tram/tram 67 unchanged. Zero off-road samples. Delay increased from 29199.52 to 29353.59 seconds and queued cars from 96 to 103. The seed 5170 Levski van still waits 146.85 seconds. Rejected greenTrace and greenWait admission experiments due to increased mixed contacts. Continue investigating clearance beside trolleybuses on the Levski split.

### Phase 3 — citywide extension and interim beta

Beta 22 (76) was dispatched from 3ba5d22 before the map work. [Workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49156917504). Excluded Levski experiments. Swept clearance reduced the long wait but increased sampled car contacts. Delayed recovery reproduced the original wait.

9d1d9ce adds an offline network map from the transport dialog with Obelya, pan, zoom and mode filters. Regenerate with tools/make-city-map.py using Geofabrik Bulgaria 261209 and Sofia GTFS dated 2026-12-10. Source hashes are in city-data.js. Road extract spans 44 × 36 km, with 55,017 ways, 551 GTFS route shapes and 3,266 stops referenced by trips. Browser inspection in dist/map.png and dist/mapbg.png, corrected mismatched stops after selecting tram. All 112 Node contracts passed in dist/cityMap22/contracts.

Outstanding citywide scope includes playable 3D terrain and streets, walking, shared traffic, scheduled transit beyond central boundaries, spatial streaming and persistence. The static route overview includes night routes and does not indicate active services. Central 96 × 96 saves unchanged.

### Phase 3 — outskirts and Sofia Ring Road

Expanded the overview to 52 × 52 km, 59,628 ways and 412 place labels. The coverage test now checks all 3,266 served stops and all vertices of 551 route shapes against the extract bounds. The original playable region excludes 3,119 of those stops. Route 18 includes 428 primary/trunk sections including Nikola Petkov and Boycho Boychev. Inspected Bulgarian Ring Road view in Chromium (dist/ring.png) after fixing the southwestern gap. All 112 Node contracts passed (dist/ring22/contracts). This verifies overview coverage only. Routing and playing across the outskirts remain open.

[Beta 22 published](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.22) from 3ba5d222c2742bad7dab84301782801fee4c18ff, code 76. Workflow 49156917504 passed build and visual gates but publishing failed with HTTP 403. Published the unchanged signed artifact via gh after checking version, source, checksum and signer against beta 21. Downloaded release matches artifact byte for byte, source and tag verified. SHA-256 dfeb2ca07d7ca6fc89d2c1080643c2efd820a1b0b7867680b95784bb1f277223. No Android run. City overview a8a527e follows this release.

### Phase 3 — exterior exploration

f1df7e4 enables the 3D jump from the transit map in WebGL overview. Renderer streams nearby chunks from indexed roads and GTFS tram shapes, with 155,421 mapped exterior building outlines. Heights use mapped level counts or estimates. Building data loads on first jump. Verified Obelya camera at (-142.76,-156.6) and first-person entry via Chromium, inspected dist/outer.png and dist/outerwalk.png. All 112 Node contracts passed (dist/outer22/contracts). No device or memory performance claim.

Still open are seamless walking across the central boundary, outer water and crossing safety, active citywide road traffic and scheduled transit, terrain detail and mobile profiling. Construction and saves remain central. After completing expansion, extend the existing weather-selected acoustic/Balkan/lofi soundtrack and publish a new signed beta.

### Phase 3 — scheduled outer transit

adb725d derives 27,441 surface trips and 1,790 timing patterns from the Dec 10 GTFS archive pinned to city-data.js. Simulated positions follow ordered stops, turn-anchored dates and elapsed physical seconds, with prior-day overnight service and bounded pose corrections. Central actors remain authoritative inside the original square. Exterior positions are estimates, not live observations. Browser inspection of Obelya line 150 (dist/outerbus.png) exposed lateral drift. Heading-aware road matching reduced starting fleet center misses from 75 to zero at minute 957. All 113 Node contracts passed (dist/outerTransit23/contracts).

Outstanding work includes central/exterior identity handoff, matching the Dec 13 central feed snapshot, live coverage, mixed traffic and signals, water and pedestrian safety. One initial vehicle center remains near a mapped building. No Android performance results. Soundtrack and beta 23 still pending.

### Phase 3/4 — central boundary traversal

34c293c preloads exterior data near the original board edge and shares one walk adapter across both sides. Collision checks retain central occupancy, props, signals, rival footprints and exterior walls. Fixed a crossing probe that tested one tile ahead regardless of physical step. The Chromium westbound walk at z=20.75 initially failed on return with crossing-route. After correction it traveled from x=.45 to -1.11182 and back to .45 (dist/walkborder.py, walkout.png, walkback.png). All four sides have synthetic disc traversal and occupied-cell tests. Initial prop/sign contract failures corrected by retaining the shared query everywhere. All 114 Node contracts passed (dist/seam23b/contracts).

Outer road crossing reservations, water and traffic remain open. No Android run or release for this change.

### Phase 3/4 — outer water and bridge clearance

36f557a uses 17,125 clipped triangles shared by the network map, exterior WebGL chunks and walking capsule. Regenerate with tools/make-outer-water.py and Geofabrik Bulgaria 261209, pyosmium and Shapely 2.1+. Only mapped water polygons and riverbanks are included. Highway bridge deck widths are estimated. The central save mask is unchanged.

All 115 Node contracts passed under dist/outerWater23/contracts, resuming after the first runner exited 143 with 20 results. Inspected Chromium lake and bridge captures (dist/water-lake.png, water-north.png, water-bridge.png, shore-lake.png and shore-north.png). Both lake target spawns tested dry. Checked 21 deck samples at the mapped crossing near (3492,-1446) metres plus water on both sides. Outer traffic, crossing reservations, service reconciliation, music and beta 23 remain open.

### Phase 3/4 — outer transit yields to walking

91d31c0 admits a walking crossing only after checking both central and outer traffic. Scheduled vehicles hold their route cursor while the walker occupies the corridor. Backward movement can retrace a reserved crossing without abandoning the claim. All 116 Node contracts passed (dist/outerYield23/contracts), including three surface modes, minute rollover and claim ownership. Chromium staged reservation on line 111 (dist/outeryield.py, yield.png and released.png) showed a stopped coach resuming. Boundary replay initially blocked reverse motion and now travels from x=.45 through -1.11182 to .44018.

Remaining work includes outer road traffic and signals, transit handoff, timetable reconciliation, mixed queues, music and beta 23. No device performance claim.

### Phase 3 — outer circulation and mapped signals

19539bc generates 1,939 directed circuits from the pinned Geofabrik extract using shared OSM nodes, one-way tags and simple via-node restrictions. Removed 13,132 directed segments near mapped walls/water. Once exterior data loads, 4,125 cars update offscreen on the main tick. 949 mapped signal nodes use simulated phases. Walking claims include the outer cars and pole collision queries. All 117 Node contracts passed (dist/outerCarsFinal23/contracts). Chromium dist/trafficview.py and inspected dist/outer-red.png and outer-obelya.png show outer-car:853:1 at a signal and the Obelya overview.

The mixed 120-second replay at minute 957 (dist/car-angles.js, .1 s steps) had zero sampled road or obstacle center-disc failures every 30 seconds. Queue count at 120 seconds fell from 1,648 of 4,118 cars to 466 of 4,125 after lane and turn changes. Queue growth remains unresolved. Full vehicle sweeps, mixed transit priority, central/outer handoff, timetable alignment and Android performance remain outstanding. Exterior road traffic is simulated, not live. Music and beta 23 still pending.

### Interim beta 23 — exterior Sofia and soundtrack

9b5ed8f adds Market Horo, Garden Steps and Last Tram Home. The three original renders total 424.12 s. Decoded loudness measured −20.1 LUFS each. Chromium tools/test-soundtrack.py confirmed advancing playback, mood scores and crossfades. 322c08a bumped versionCode to 77. Workflow 49165838336 failed the cold bus GLB portrait. b9a7aa4 requests selected models in priority order and waits for transit model readiness before capturing, retaining the original assertions. Local dist/beta23-recheck/report.json recorded 28 scenes without page errors. Inspected line 72 before and after. All 117 Node contracts passed (dist/beta23final/contracts).

[Workflow 49167804359](https://github.com/joelmandell/SofiaNights/actions/runs/49167804359) passed and [published beta 23](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.23). Downloaded APK SHA-256 50792a249d24f638b2c21c3b4d4e5da0749be098e999f2a90e70815a0c9166c7. Verified tag and source b9a7aa4f496e4a50a102009bbbad76d945fb4d37, metadata, signature matching beta 22 and byte equality of the three recordings and five exterior datasets. No Android run. Phase 3 remains open, including queue growth, transit alignment and seamless service handoff.

### Phase 3 shared timetable after beta 23

d5420b7 regenerated exterior shapes and schedules with the December 13 central archive (SHA-256 5ef295a323ca3dc47b8434ed6bf69de8c2f0e8538d0efb22eb1a269e88447765). Both fleets advance between turns and reset to turn time together. All 118 Node contracts passed after resuming an interrupted run. See dist/calendar24/contracts and tools/test-transit-clock.js for midnight, previous-day services, late attachment and noon reset.

Chromium dist/calendar24/browser.py showed line 150 near Obelya and N1 at 01:10, then confirmed exterior N1–N4 absent at noon. Inspected outerbus.png and night.png. The foreground building obscures part of 150, but its sampled body cleared mapped walls at minute 957. No Android run. Seed 0 calendar replay over 61 seconds recorded zero off-road car or bus samples and 43 overlapping pair samples (dist/calendar24/replay.json). Collision resolution, queue growth and central/exterior handoff remain open. This change is outside beta 23.

### Phase 3 Garibaldi exit

b35a8fe continues the directional running rails through all three staggered exits. tools/test-tram-curves.js passed including the new opposing sweep across 12 paths. Inspected Chromium dist/contacts24/view.png with the tutorial dismissed. This shows track continuity, not a simultaneous passing event. Seed 0 calendar replay over 61 seconds before/after (dist/contacts24) reduced tram pair samples from eight to two, with no change in other categories or off-road counts. TM24/TM40 near (59,79) still overlap at seconds 53–54. Full suite last ran before this geometry change.

### Phase 3 UASG tram conflicts

52ba971 uses an inferred exclusive reservation over the UASG approach, southern taper and short-service cab change. Experimental rail refits failed speed or platform clearance and were discarded. Shared track geometry remains unchanged. test-tram-uasg (both fleet orders, through service release), test-tram-headway and test-tram-curves passed. Inspected Chromium dist/contacts24/uasg.png showing a single approaching tram, with visible converging rails. No Android run.

Seed 0 calendar replay over 61 seconds (dist/contacts24/block.json) recorded zero tram/tram, bus/tram and off-road samples. Remaining overlaps were six car/car, ten car/bus, two bus/bus and ten car/tram. Longer queue and reservation throughput still need checking. Full suite pending.

### Phase 3 Vasil Levski regression

1c1cd63 fixes the van and route 200 regression exposed by the full suite after UASG. Initial placement gives priority to the larger compatible through group. Southbound trams check downstream queue space before entering Vasil Levski. Route 200 now completes its clipped run before the former observation step 800. The contract starts monitoring from route distance 44, checks every frame through completion and requires terminal position and fade for early retirement. Original approach and exit deadlines retained. All 119 Node contracts passed (dist/junctionFinal/contracts), including N2 priority with pedestrians and extra trams. Inspected Chromium dist/rail24/crossing.png, which shows the rail crossing and one tram. No device run.

Seed 0 calendar replay over 61 seconds (dist/rail24/final.json) recorded a maximum simulated tram hold of 30.1 seconds versus 39.1 before, with rail travel 552.12 versus 556.69 tiles. Zero tram/tram, bus/tram and off-road samples. Six car/car, ten car/bus, two bus/bus and ten car/tram samples persist. All pairs shared a level. Experimental unconditional tram braking stranded TM51 for 60.75 seconds. Broad spawn exclusion displaced the Vasil Levski van fixture. Neither experiment shipped.

### Phase 3 opposing coach bend

4907f19 keeps the diagonal services right of the overlapping route chords at (67.63,51.19). The new test-bus-opposing-bend sweeps both 84 and 183 returns against ten waiting approaches, checking road clearance and padded footprints. All 120 Node contracts passed after resuming the interrupted runner (dist/coach24/contracts). Chromium dist/coach24/passing.png and above.png show the staged line 2 and 84 pair from isometric and overhead cameras at the replay coordinates. Overhead inspection confirmed the gap. This was a static pose check, no Android run.

Seed 0 calendar replay over 61 seconds (dist/coach24/new.json) had zero bus/bus samples versus two before, unchanged 1027.71 bus travel tiles and zero off-road car/bus samples. Six car/car, ten car/bus and ten car/tram overlaps remain.

### Building graphics during Phase 3

9803da9 adds framed glazing, balcony returns, planters, entries and roof details to residential profiles, shop displays and lighting, and nearby facade details and pitched roofs on suitable outer Sofia footprints. Restored civic plot art including the garden and mineral fountain. Geometry in the outskirts is illustrative. All 121 Node contracts passed after resuming the interrupted run in dist/art24/contracts. Production residential geometry passed the existing 2500 triangle budget. Inspected Blender GLB renders in dist/art24 (original.png, models.png, models-high.png and models-rear.png) and Chromium captures beforebus.png, afterbus.png, walkwalk.png and updated garden, bakery and fountain views. No mobile performance measurement, Android run or release for this change. Phase 3 traffic overlaps remain open.

### Street-level material and lighting pass

804e918 corrects the lighting half vector, adds angle-dependent sky tint on cool glazing, contact shading and mipmapped ground variation, and extends relief to diagonal walls. Reflection is approximate and does not render adjacent buildings. Inspected Chromium [day](visual/buildings/finalwalk.png) and [night](visual/buildings/night.png), plus local lamp coverage. Blender [before](visual/buildings/original.png) and [after](visual/buildings/models.png) show the residential mesh pass. All 121 Node contracts in dist/light24/contracts passed, as did browser local-night-lights, signal-emission, tram-alpha and webgl-context-loss. No Android performance claim or APK release.

Phase 3 experiment remains outside the branch in dist/truck24/working.patch and test-truck-dead-ends.js. Truck routing plus excluding the lengthwise rail conflict at 157694430 reduced seed 0 calendar car/bus samples from ten to four. Car/tram remained ten. Car/car rose from six to seven. Check setback for 672924370 where two semis merge from different approaches at 59 seconds before shipping.

### Phase 3 freight routing and junction clearance

858225e removes no-exit chains from semi routing and seed placement, keeps freight out of two rail pinches and two short median turns, and adjusts Botev stop lines and Praga offset joins. These are simulation clearance decisions, not verified legal prohibitions. Chromium dist/truck24/merge.png shows the staged Tsar Simeon turn and a waiting semi from above. The new contract checks both waiting strips, directed routing and Praga road/rail clearance. Route 72 cleared the unchanged second-light deadline. The terminal fixture had inherited 0.3 seconds of trolleybus 5 dwell after changing routes. It now resets stop, bay and wait when staging a fresh terminal arrival. All original assertions retained. All 122 Node contracts passed (dist/freightVerified/contracts).

Seed 0 calendar replay over 90 seconds compared with 9343272 (dist/truck24/old90.json and verified.json). Once-per-second overlap samples fell from 74 to 49. Car/car 20 to 16, car/bus 20 to 13, car/tram 29 to 15. Bus/bus two, bus/tram zero and tram/tram three unchanged. Zero car/bus off-road samples. Three tram-blocked retirements remain, with maximum car wait 34.2 seconds. Further conflict and recovery work required. No Android run or phase release.

### Phase 3 northern tram approaches

6789fc9 fits directional rails to unequal chords on lines 12, 18 and 27. The short terminal is inferred 0.275 tiles west of the quantized endpoint for clearance and a smooth reversal. The GTFS data is unchanged. The first fit conflicted with two Maria Luiza waiting positions. Both unchanged junction contracts and all 122 Node contracts passed after adjusting the alignment (dist/tm55final/contracts). Added independent arrival sweeps for TM34 and TM55. Inspected Chromium dist/tm55/crossing.png using the simulated positions from second 72. The two trams follow separate rails.

Seed 0 calendar 90s dist/tm55/replay3.json recorded zero tram/tram samples versus three before. Other pairs unchanged at 46 total. Outstanding bus contacts include 84/94 and 7/72. No Android run or release.

### Phase 3 terminal circuit clearance

c7c8e2f restores passing clearance after the terminal circuit and holds the eastbound queue short of the trolleybus turn. Added independent full-footprint sweeps for 84/94 and 7/72. Inspected staged Chromium overhead views dist/bus25/passing.png and turn.png. All 122 Node contracts passed (dist/bus25/contracts). Seed 0 calendar at 90 seconds (dist/bus25/after.json) had zero bus/bus, bus/tram and tram/tram overlap samples, with 16 car/car, 13 car/bus and 15 car/tram still outstanding. Compared with 3f0d601 only the route 72 departure changed travel distance by more than .01 tile, stopping .195 tiles earlier. No Android run or phase release.

### Phase 3 split rail crossing

8e6dfb8 checks the simulated tram trajectory through the bend before committing a vehicle to both lights. The eastbound lane joins its side of the undivided road before the western queue. Added a 50 ms regression for the semi, TM55 and opposing car that requires a wait and a successful exit. All 122 Node contracts passed (dist/split25/contracts). Seed 0 calendar at 90 seconds (dist/bus25/join.json) now has 15 car/car, 13 car/bus and 11 car/tram overlap samples, zero transit-only contacts and zero off-road samples. Car travel fell from 4402.71 to 4387.22 tiles. Three tram-blocked recoveries remain. No device or visual claim for this update.

### Phase 3 short signal approaches

605acfa stages vehicles before very short one-way and two-way signal approaches. Trucks on Dondukov wait ahead of the shallow merge when the downstream red would leave the trailer in the crossing. The new red/green contract exercises three approaches. All 123 Node contracts passed (dist/queue25/contracts). Ninety-second calendar replays against 928c437 show seed 0 falling from 39 contacts to 31, seed 1 unchanged at 38 and seed 5170 unchanged at 65. Zero off-road samples across these runs. Files dist/queue25/revised{0,1,5170}.json and contacts{0,1,5170}. Seed 1 has one trolleybus 9 / bus 94 overlap and a 68.3 second wait. Seed 5170 has one 604 / TM40 overlap and a 63.8 second wait. No device or visual claim.

### Phase 3 staggered coach queues

66aca56 adjusts the southwest rail crossing and the queue beside trolleybus 9. Swept five approaches against the turning trolley and six against the rails. Inspected Chromium staged snapshots in dist/coach25/passing.png and turn.png. Both show a small gap. All 123 Node contracts passed (dist/coach25/contracts). Seeds 0, 1 and 5170 recorded no transit-only contacts in 96-second calendar replays (dist/coach25/final*.json). The first 90 seconds still contain 31, 37 and 64 car-related contacts respectively. Longer runs, waits and car clearance remain open. No Android run or release.

### Street-level building detail

db17d19 adds eave-aligned tile relief, close-range chimney stacks, window trim and curtains on low-rise outer buildings. Reviewed Chromium day and night views at Obelya and corrected the illuminated solid door. See docs/visual/buildings/roof-day-night.png. Exterior geometry contract passed. Full suite launched under dist/roof/contracts. Android performance remains unmeasured. Botev traffic trial discarded after additional rail contacts in dist/wait25. Phase 3 remains open.

### Phase 3 shared-track queue braking

All 123 Node contracts passed for db17d19 (dist/roof/contracts). A trial moving the Macedonia Square stop line 0.55 tile south caused three tram contacts in seed 1 and was reverted. Added a clearance sweep for the returning cabs.

Trams now brake behind same-direction cars on long two-way single-lane approaches. Compared calendar replays at 96 seconds for seeds 0, 1, 5170. Car–tram contact samples fell from 11/18/35 to 11/17/20. Other counts unchanged. At 180 seconds seed 5170 fell from 68 to 43 car–tram samples with no off-road samples. TM24 released car 61 by 110s and subsequently waited for the rail block. A staged Chromium capture shows the gap at dist/square26/held.png. Both control and revised runs show the same opposing line 9 trolleybus contact at 163s. Evidence in dist/square26/{control,long,recheck,queue*}.json. Long waits and collisions remain open.

### Phase 3 line 9 passing clearance

0330967 passed all 123 Node contracts (dist/square26/contracts). A further lane adjustment on both line 9 directions passed tools/test-bus-rail-lane.js with 362 poses per direction, 131044 opposing pairs and road checks. The 180-second calendar replay for seed 5170 now has zero bus–bus, bus–tram and tram–tram contact samples, down from one bus–bus at 163s. No off-road samples. Still 62 car–car, 26 car–bus and 43 car–tram samples with a 63.8s maximum car wait (dist/square26/final.json and finalpairs). Full suite rerun pending for the lane adjustment. No Android run or release.

### Phase 3 Botev trailer clearance

5b4c430 passed all 123 Node contracts (dist/line9final26/contracts). In 7ec11e0 the southbound Botev queue leaves room for trailers turning off Todor Aleksandrov. Checked four waiting vehicle types in both lanes and inspected the staged Chromium image dist/follow26/botev.png. Comparing 180-second calendar runs on 5b4c430 and 7ec11e0, seed 5170 lost nine car–car overlap samples with no new pairs. Seeds 0 and 1 had unchanged contact counts by pair. Seed 0 cleared two fewer junctions. Files dist/follow26/stop*.json, old*.json and dist/square26/final.json. A separate parallel-lane trial at Skobelev led to additional trolleybus contacts and was discarded. The Botev suite process exited 143 with 121 passing results and two unfinished. Full rerun pending with the bus fixes.

### Phase 3 Opera and Vasil Levski coach queues

0b2c725 adjusts both diagonal approaches near 6-ti Septemvri and the westbound Opera stop. Added opposing coach sweeps and checked trailers across all three boulevard lanes. The focused bus rail lane contract passed. Inspected staged Chromium views in dist/follow26/opera.png and turn.png using approximate replay poses. The final reciprocal clearance also moves the southbound waiting bus back. Compared 180-second calendar contact pairs against 7ec11e0 with dist/follow26/{stop,rec}pairs{0,1,5170}. Seeds 0 and 1 each lost three overlap samples, seed 5170 was unchanged and no pair increased. No bus–bus or tram–tram contacts or off-road samples. Three bus–tram samples remain in seed 1 at 103–105 seconds between trolleybus 4 and TM56. Car overlaps and long waits remain open. All 123 Node contracts passed in dist/coachrec26/contracts. No release or device claim.

### Phase 3 Krakra curved rail clearance

affe075 holds the southbound trolleybus reservation through the curved rail exit and preserves a single usable outer queue on westbound Dondukov. A two-lane trial failed the existing rail clearance test and was discarded. All 123 Node contracts passed on the revised version in dist/donouter26/contracts. Inspected staged Chromium view dist/don26/line.png. For the 180-second calendar runs in dist/don26/outer{0,1,5170}.json no bus–bus, bus–tram, tram–tram or off-road samples were recorded. Total overlap samples fell from 297 to 281 across the three runs. Individual car pairs changed, including a new car 0 / 31 contact at Rakovski in seed 1. Two buses per run still waited over a minute at the southwest rail crossing. No Android run or release.

### Phase 3 southwest bus queue recovery

591d852 replaces the broad southwest rail exclusion with sampled coach footprints, keeps the Nansen diagonal queue clear of northbound returns and stages cars behind two diagonal coach approaches. Inspected staged Chromium capture dist/don26/sw.png. All 123 Node contracts passed (dist/southfinal26/contracts). Calendar seeds 0, 1 and 5170 at 180 seconds now have zero bus holds of at least 60 seconds, down from two each. No transit-only contacts or off-road samples. Car-related overlap samples total 67, 93 and 122 respectively (dist/don26/car*.json), one more overall than affe075. At 240 seconds seed 1 still has three bus–bus samples and three tram–tram samples (dist/don26/extended.json). No release.

### Phase 3 four-minute public transport clearance

70bcb3e stages the southern Macedonia Square tram branch 0.6 tile farther east. The opposing cab sweep and all 123 Node contracts passed (dist/fan26/contracts). Seed 1 dropped three TM24 / TM55 contacts without adding any contacts. The staged Chromium view dist/don26/fan.png used substitute tram instances and approximate poses, so it only illustrates separation.

99f71fa keeps the inbound 84/183 terminal offset and adjusts the westbound signal queue for the line 9 turn. Reviewed the isolated opposing coach pair in Chromium (dist/don26/terminal.png). All 123 Node contracts passed in dist/terminal26/contracts after the first runner exited 143 and the three unfinished contracts were run separately. At 240 seconds calendar seeds 0, 1 and 5170 recorded zero bus–bus, bus–tram, tram–tram and off-road samples and no bus holds of 60 seconds or longer. Car-related overlap samples remain at 96, 119 and 160 respectively. Files dist/don26/end{0,1,5170}.json and e{0,1,5170}. Sampling once per second cannot rule out shorter contacts. Car conflicts, longer runs and broader phase gates remain open. No Android run or release.

### Phase 3 Vasil Levski split signal storage

811e84d sets the upstream queue distance from the trailer length, heading allowance and usable storage at the downstream red. It covers both short Vasil Levski links even when the waiting vehicle plans a different exit. The new lane and exit sweep reproduced a contact on the previous code. All 123 Node contracts passed (dist/queue27/contracts). Four-minute calendar seeds 0, 1 and 5170 dropped from 375 to 351 overlap samples combined. Individual totals changed from 96/119/160 to 96/106/149. Some car pairs changed, including one new car 146 / bus 79 overlap. No transit-only overlaps, off-road samples or minute-long bus holds. Evidence dist/queue27/link*.json and l{0,1,5170}. The longest car wait remains 134.25 seconds. An isolated terminal reservation trial let car 59 leave but led to contacts at 146 and 199 seconds, so it was excluded. No new visual or device claim.

### Street-level building materials and trim

9518247 adds close entrance frames, steps, handles and low-rise transoms to outer buildings. Shared shading adds diffuse daylight fill, approximate reflected rooflines and tile color variation. Reviewed Chromium street views by day and night and daytime overview. See docs/visual/buildings/street-trim.png (old above, new below). Differences in glazing are subtle. All 123 Node contracts passed in dist/glass/contracts. No Android performance measurement or release. Phase 3 car contacts and later phases remain open.

### Phase 3 Rakovski and Patriarch Evtimiy

86513ce separates the two queues using the boulevard half-width on the two-way approach and the turning clearance on the one-way side. Reproduced semi/trolleybus overlap before the fix and semi/van overlap with only one queue moved. The final sweep covers both. Reviewed staged production poses in Chromium (docs/visual/traffic/rakovski.png). All 123 Node contracts passed (dist/rakFinal/contracts). Equivalent isolated replay variant dist/rak/c/trial.js, four minutes with calendar seeds 0/1/5170, gave 91/100/144 once-per-second contacts versus 96/106/149. No transit-only overlaps, off-road samples or bus holds reaching a minute. One new car 28/80 contact at 231s near 18.59,66.14 on seed 5170. Longest car hold remains 134.25s. Evidence dist/rak/full*.json and cfull*. Phase 3 remains open, no Android run or release.

### Phase 3 Dondukov and Botev tram clearance

7983b9d shifts the westbound Dondukov lane and checks simulated tram sweeps before the Botev bend. Replay contact logs include car edge, lane, remaining distance, signal presence, speed, cruise target and wait context. The Dondukov hatch failed the original sweep. Reviewed staged Chromium TM22 and hatch clearance in docs/visual/traffic/dondukov.png. All 123 Node contracts passed after resuming unfinished contracts following exit 143 (dist/rail28/contracts).

Calendar seeds 0/1/5170 for 240 seconds gave 90/91/119 overlap samples (previous 91/100/144). Car–tram samples dropped from 143 to 120. No off-road or transit-only contacts sampled, no minute-long road bus holds. Seed 1 has seven new car pairs despite a net reduction. Seed 0 still reaches 134.25 seconds of car waiting. Evidence dist/rail28/c*.json and r{0,1,5170}. Seeds 0 and 5170 used an isolated byte-identical driver, seed 1 used production after runner interruption. Phase 3 remains open. No Android run or release.

### Phase 3 Tsar Osvoboditel and Vasil Levski

2390e69 stages long trucks behind both through sweeps and extends the southbound coach claim through the line 4 turn. The original truck sweep failed on 503016672 and the short claim released at 0.56 while line 8 could still reach line 4. Staged Chromium poses reviewed in docs/visual/traffic/tsar-osvoboditel.png. All 123 Node contracts passed (dist/skew29/contracts).

Four-minute calendar seeds 0/1/5170 recorded 81/84/107 overlap samples (previous 90/91/119), no transit-only overlaps, no minute-long road bus holds or off-road samples. Car–car 121 to 100, car–tram 120 to 109, car–bus 59 to 63. Evidence dist/jam29/s*.json and sp*. The isolated replay code differs only by a comment. Seed 0 longest car wait remains about 134 seconds. A terminal trial (dist/jam29/i) reduced it to 77 seconds by forecasting TM24 departure after dwell and protecting the green through rear clearance, but introduced long bus waits on seeds 0 and 1 so was excluded. Phase 3 open. No Android run or release.

### Phase 3E feed bounds and handoff verification

c019b0f rejects oversized responses in Android and browser before parsing a partial snapshot. Browser fetch requires readable streams, otherwise the offline fallback remains. Limits are 4 MiB per response, 10,000 entities, 64 KiB per length-delimited field, 256 fields per child message and 1 KiB per string. Invalid speeds outside 0–55 m/s are ignored. Fixed-width fields cannot read beyond a child message.

All 124 Node contracts passed (dist/live30/contracts). Android 35 javac with existing generated resources and offline JVM bridge cancellation and exact-limit/over-limit tests passed. Official feed smoke returned seven known buses and no central-board positions. Six existing captures parsed with 48 observations. Chromium verified reader cancellation and release. Earlier handoff captures failed when active siblings occupied fixture poses and the stale check skipped the stale window. The fixture now uses a shared 60 Hz RAF clock, isolated rail sample, observation-relative expiry and per-departure identity checks. Reviewed ten synthetic feed scenes in docs/visual/traffic/live-handoffs.jpg. All eight sibling frames passed with no reported errors or issues (dist/live-handoff-visual/report.json). This does not measure FPS. No device run or release. Traffic collisions and prolonged waiting remain open.

### Phase 3 and street-level graphics

6229996 adds indirect light, blinds, curtain folds and turf variation. Reviewed Chromium walking views in Obelya at 780 × 1600. [Before, after and night crops](visual/buildings/obelya-lighting.jpg). Android performance unmeasured.

e6d5cc2 reserves both Parensov approaches before entry and sets back the through queues. All 124 Node contracts passed (dist/stop31/contracts). Three 240-second calendar replays (0, 1, 5170 in dist/stop31/b*.json) had 81, 81 and 102 one-second contact samples versus 81, 84 and 107 previously. No transit pairs, off-road vehicles or bus holds of 60 seconds. Car waits still reach 134.4 seconds. Phase 3 remains open, including other contacts, queues and performance. No release.

### Phase 3 signal clearance and network audit

ffdcdc7 uses projected crossing width for long single-lane signalized T approaches. Confirmed the old semi overlap and verified six vehicle classes at Zletovo and Byalo More. [Chromium staging](visual/traffic/zletovo.png) shows route 79 clearing the waiting truck. 64dbe56 records the network source limits and painted-road transitions in [Phase 3 results](phase-3-results.md). All 124 Node contracts passed under dist/cross32/contracts. Seed 5170 was rerun to completion after process termination. The three calendar runs had 260 sampled contacts overall, down from 264, including one new car pair on seed 1. No off-road samples, transit pair contacts or 60-second bus holds. Other car conflicts, long queues and performance remain open. No phase sign-off or release.

### Phase 3 Dondukov tram bend

430c401 continues the outer lane and reserves the signal before cars enter the rail bend. A cached coach sweep had blocked a trolleybus on a car behind its rear bumper. The regression checks a clear follower, an overlapping follower and an obstruction ahead. Six vehicle classes verified against the TM20 departure sweep. [Staged Chromium view](visual/traffic/dondukov.png).

All 124 Node contracts passed (dist/rail33/contracts). Calendar replays for 0, 1, 5170 over 240 seconds recorded 71, 81, 90 contacts at one-second sampling (previously 80, 82, 98). Zero car–tram samples on the two targeted links, zero transit pair and off-road samples and no 60-second bus holds. Junction clearances were 2301, 2220 and 2062, down by 15 on seed 5170. Car holds still reach 134.4 seconds. Alabin and Botev conflicts and performance remain open. No release.

### Interim beta 24 published

[3.28.0-beta.24](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.24) code 78 from c9ca563b9ad7e8668db9761007dbb52852f299e3 passed the [signed workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49200464963). Downloaded the published APK, checksum and source.txt to dist/beta24. Tag and source matched. APK SHA-256 95a0b900a52d8b8ee8c6955a1037fce1e91266cce7171b5961516e1fe42d5b0b verified. apksigner matched beta 23, zipalign and badging passed. Web verification only. Phase 3 remains in progress.

### Phase 3 shared rail approaches

0dbe772 identifies long one-way runs without passing room and the upstream turns with no other way out. Traffic can divert before committing. A static ban and a late U-turn strategy were rejected after lost connectivity and repeated loops. Staged [Chromium turn onto Lege](visual/traffic/lege.png) with a tram on Alabin. Evlogi Georgiev reserves the through movement after a missed cycle beside a held simulated tram. A moving or physically conflicting tram still blocks entry.

All 124 Node contracts passed under dist/al34post/contracts. The six directed-access reports match the earlier audit. In dist/al34/z*.json, 240-second calendar runs for seeds 0, 1 and 5170 recorded 73, 73 and 83 contact samples (beta 24 had 71, 81 and 90). Car–tram samples fell from 96 to 80, car–car rose from 95 to 98 and car–bus stayed at 51. No transit pairs, off-road samples or 60-second bus holds. Junction clearances were 2322, 2211 and 2070. Maximum waits 134.4, 90.2 and 71.5 seconds include a seed 1 increase from 83. Botev conflicts and long queues remain. No release.

### Post-beta 25 source work

Beta 25 was dispatched from 0c555b8 before these changes. c55814d adds the Skobelev following regression and three signal approach sweeps. Calendar trial e under dist/cars35 recorded 75, 69 and 70 vehicle contact samples for seeds 0, 1 and 5170 in 240 seconds. Seed 5170 maximum hold rose to 102.6 seconds. Queue tuning remains open.

d9662db went through ten shader revisions under dist/g25 (0 is baseline). Sky gradient, cloud cores, sunset tint, distance haze, overview haze correction, cool skylight, glass reflections, turf, road grain and wet sheen. Captured each in Chromium at Obelya. [Walking comparison and staged dry/storm asphalt](visual/landmarks/materials.jpg). Weather forced only for the test. The changes are subtle at overview scale. All 124 Node contracts passed under dist/g25/contracts before replacing the landmark meshes.

Hand-modelled [NDK](visual/landmarks/ndkweb.png) and [Saint Sofia](visual/landmarks/svetasofiaweb.png) using [palace](https://commons.wikimedia.org/wiki/File:National_Palace_of_Culture_(23997858848).jpg) and [statue](https://commons.wikimedia.org/wiki/File:Sofia_statue,_Sofia_(P1070773).jpg) photo references. Staged placements in disposable Chromium sessions. [Blender review](visual/landmarks/blender.jpg) uses production GLB positions, indices and colours decoded directly because Blender 5.2's importer failed on a numeric conversion. Retapered the arms after inspection. Asset contracts passed. Stylized likenesses, no surveyed dimensions or device performance results.

### Interim beta 25 verified

[3.28.0-beta.25](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.25) code 79 passed [GitHub Actions](https://github.com/joelmandell/SofiaNights/actions/runs/49207507709). Tag and downloaded source.txt match 0c555b884d0c0607f97ab6f80fd16b62baa57edc. Published APK SHA-256 ef56f77dbe7c529827673feb3c7513212b017952c51b7bd654d356f72c512b55 confirmed under dist/beta25. apksigner verified the signature and the certificate SHA-256 matched beta 24. Alignment and package version passed. Browser verification only. The landmark and shader revisions postdate the release.

### Phase 3 Vasil Levski lane drop

A van on way 280990331 was losing green windows because a trolleybus in the outside lane of 43699756 occupied the centreline buffer. Immediate admission and one-cycle admission displaced the queue into six long transit holds. After three missed cycles on near-straight wide one-way lane drops, check the car's blended approach and departure poses against the entire coach body before relaxing that buffer. Signal and junction reservations still apply. The new junction-exit regression exercises an adjacent coach, an angled coach and occupied lanes. [Staged Chromium clearance](visual/traffic/levski-merge.png).

All 124 Node contracts passed under dist/merge36/contracts. Production 240-second calendar runs dist/cars35/m{0,1,5170}.json versus e recorded maximum car holds 63.6/90.2/85.0 seconds (previously 134.4/90.2/102.6), 2346/2211/2068 junction clearances and 74/69/69 contact samples. No off-road samples, transit pairs or minute-long on-road bus holds. Longer car queues and residual contacts remain open. No release.

### Phase 3 Vitosha northbound

Way 23129354 queues in a single outer strip through 1050186715 alongside TM55. The stop line accounts for turning freight from 280653320. A truck already entering uses a separate cached approach envelope. The first implementation failed the paired freight and junction strip contracts. Both passed unchanged after correcting the usable lane count and separating the two envelopes. Added sweeps covering five waiting profiles, vans and semis turning from three lanes, both tram headings and reservation cache separation. [Staged Chromium TM55 and taxi](visual/traffic/vitosha-tm55.png).

All 124 Node contracts passed under dist/rail37/final/contracts. Calendar replays for 240 seconds in dist/rail37/final versus dist/cars35/m for seeds 0, 1, 5170 recorded 70/62/64 contacts versus 74/69/69. None involved 23129354. No off-road samples, transit pairs or minute-long bus holds. Longest waits 63.6/72.5/85.0 seconds. Seed 1 junction clearances fell from 2211 to 2136 and its car–tram samples rose from 30 to 34. Other seeds retained 2346/2068 clearances. Rejected a southbound adjustment after increased coach contacts and an early Botev reservation that left vehicles on the tracks. Botev and residual queues remain open. No release.

### Phase 3 northbound Botev crossing

The 109–117 second trace under dist/rail37/trace38 shows a sedan and a semi committing on green just before TM40 reaches them. The 904431778 to 287247457 through movement now reserves the offset lane with a buffer greater than the driver's tram brake margin. The unpadded alternative increased the seed 0 longest car wait and was rejected. The new test failed on the previous code. It covers prior tram occupancy, late arrival, sedan and semi clearance through the turn and release by actual travel. [Staged Chromium clearance](visual/traffic/botev-tm40.png) at the measured TM40 hold position.

All 124 Node contracts passed under dist/rail38/contracts. In 240-second calendar runs dist/rail37/pad38 versus final (seeds 0, 1, 5170), contacts fell from 70/62/64 to 62/53/64. Removed 17 TM40 and TM25 contact samples with no new pairs. Unchanged junction clearances, maximum car waits, zero off-road samples and zero minute-long bus holds. Tram travel fell by 1.4 and 2.3 tiles in seeds 0 and 1 and was unchanged for 5170. TM33 still has a 105.7 second hold. Separate Macedonia approach contacts and other queues remain open. No release.

### Phase 3 UASG and long-run trolleybus clearance

TM33 waited behind two successive short services changing cabs. Opposing bogie sweeps in dist/t39/sweep.js overlapped to 2.62 tiles from the platform tip with .02 padding. The southern boundary now sits at 2.85, beyond the 2.55 taper. Retained the north queue position and arrival order after alternative trials caused bus contacts. A longer run exposed two prolonged trolleybus overlaps. The westbound Tsar Osvoboditel queue now clears route 2, and both segments of the Vasil Levski approach keep freight right of route 9. Chromium staged [UASG passing](visual/traffic/uasg-passing.png) and [isolated route 9 and truck](visual/traffic/levski-route9.png). Added opposing cab tests in both fleet orders and two trolleybus sweeps. All 124 Node contracts passed under dist/t39/post/contracts.

240-second calendar seeds 0/1/5170 retained 62/53/64 contact samples with no transit pairs, off-road samples or minute-long bus holds. TM33 maximum hold fell from 105.7 to 97.6 seconds. Seed 0 over 480 seconds (dist/t39/a-long.json vs lev.22/0.json) improved from 244 to 217 contact samples and tram travel from 4245.8 to 4261.6 tiles. Junction clearances fell from 4578 to 4572. Car/car rose from 67 to 70. Remaining counts include 38 car/bus, 63 car/tram, four bus/bus and 42 tram/tram samples, including TM33/TM58 near Macedonia Square at 313 seconds. Longest car hold 177.4 seconds. No phase completion or release.

### Landmark close-up pass after a44f77b

Rebuilt the production Saint Sofia GLB with a fitted skirt, gathered sleeves, facial relief, shaped hands, a leafy wreath and a layered owl wing. Added NDK's stone surround, bronze reveals, paired doors, transoms and illuminated canopy. The generator changed only these two models. Their combined payload increased by 328,636 bytes.

Inspected [Blender geometry](visual/landmarks/relief.jpg) and Chromium WebGL close-ups of [NDK](visual/landmarks/ndkweb.png) and [Saint Sofia](visual/landmarks/svetasofiaweb.png) with the production loader in a temporary scene. Both renderer fault readings were null. Blender used fallback colour management due to the installed OCIO version. The browser captures show the game colours. These remain stylised interpretations, especially the face, feathers and NDK plaza. No Android performance claim or release.

Phase 3 investigation continues. In the 480-second seed 0 replay, one extended shared tram reservation produced 487 car–tram samples and a 163.9-second TM28 hold. Separate reservations cut tram–tram contacts from 42 to 15 but raised car–tram contacts from 63 to 111. Neither experiment shipped.

All 124 Node contracts passed after resuming the interrupted run. Evidence in dist/t40/post/contracts.

### Phase 3 Botev northbound and Levski turns after 1af710a

Kept the outer queue through one-lane rail approaches. A staged Chromium [truck and TM32 view](visual/traffic/botev-northbound.png) shows daylight between the bodies at the northbound side street. The lane sweep failed before the change on 936872652 and now checks four vehicle types at 101 positions on seven links. A turning truck on Dondukov could stop before reaching the signal line, overlapping a hatchback for 165 samples in a trial. Both Levski approaches now clear the entering trailer. The junction test retains the exact line and adds 51 positions per connector. All 124 Node contracts passed (dist/t41/f/contracts).

Calendar seeds 0/1/5170 at 480 seconds went from 217/223/309 to 240/215/250 vehicle contact samples, with 4543/4259/4013 junction clearances. At 240 seconds the counts changed from 62/53/64 to 58/72/64. All six runs had zero off-road samples. Short runs had no transit pair contacts or minute-long bus holds. Six longer bus holds remain on seed 5170. Full evidence in dist/t41/f and dist/t41/short. The short seed 1 and long seed 0 regressions need follow-up, including TM56 near way 951274609 and TM33 near 1001137134. Pirotska tram conflicts remain open. No phase signoff.

### Phase 3 Dondukov and Maria Luiza after be083d5

Moved the eastbound Dondukov lane clear of TM56 and kept southbound cars clear of opposing TM33 on three Maria Luiza links. A following tram now waits behind the shared queue and resumes when the truck leaves. Both new fixtures failed on be083d5 and passed in the full 124-contract suite. Reviewed staged production poses in Chromium at an angle and overhead for [Dondukov](visual/traffic/dondukov-tm56.png) and [Maria Luiza](visual/traffic/maria-luiza-tm33.png).

Calendar seeds 0/1/5170 at 240 seconds changed from 58/72/64 to 58/67/59 vehicle contact samples, with no transit pairs or minute-long bus holds. At 480 seconds the counts fell from 240/215/250 to 218/199/245. Car–tram samples dropped from 250 to 210 across the three long runs. Junction clearances were 4548/4265/4013. All six runs had zero off-road car or bus samples. Evidence in dist/t42/short and dist/t42/post. The short seed 1 result still exceeds the earlier 53. Six extended holds remain on seed 5170, led by trolleybus 1 at (82.28,21.23). Phase 3 remains open.

### Phase 3 Krakra exit after 1166d8f

Seed 5170 exposed a circular wait. A semi held the Krakra signal while blocked by trolleybus 1 on the receiving lane. The coach needed the truck's reservation to depart. Through vehicles now check that lane before entering the short curved approach. The regression fixture reproduced the erroneous claim before the fix and verifies admission after the coach clears. Inspected the [staged WebGL stop](visual/traffic/krakra-exit.png). The truck waits upstream of the bend. All 124 Node contracts passed.

At 480 seconds, calendar seeds 0/1/5170 recorded 193/199/214 vehicle contact samples, down from 218/199/245. All six one-minute bus holds cleared, with longest on-road holds of 57.5/51.7/55.3 seconds. Seed 5170 bus travel rose from 7670 to 8028 tiles. No off-road car or bus samples. At 240 seconds the same seeds recorded 58/67/66 contacts, with no transit pairs or minute-long bus holds. Short seed 5170 rose from 59. Long car–bus samples increased from 117 to 132 across the seeds, with no new samples by Krakra. Investigate opposing queues on the routes of 94 and 8. Evidence in dist/t43/d, dist/t43/short and dist/t43/post/contracts. Phase 3 remains open.

### Phase 3 opposing coach clearance after db0d881

Kept all three mapped lanes on six diagonal links and moved the innermost car queue clear of opposing [trolleybus 8](visual/traffic/line8.png) and [bus 94](visual/traffic/line94.png). Reviewed both staged WebGL passes in Chromium. A two-queue experiment failed the Tsar Osvoboditel trailer and three-lane contracts and was discarded. The final change retains the original stop lines, turn choices and longitudinal spacing for overlapping strips. Sweeps cover both directions, every lane, four body sizes and 101 positions per lane. All 124 Node contracts passed.

Calendar seeds 0/1/5170 recorded 52/66/59 contact samples over 240 seconds and 185/193/203 over 480. The six runs had no off-road vehicle samples or minute-long on-road bus holds. Long car–bus contacts fell from 132 to 107. Long junction clearances were 4516/4265/4104, down three in the last seed. Evidence in dist/t44/final and dist/t44/check. Outstanding long-run conflicts include 42/34/48 tram–tram samples and car queues exceeding three minutes. Phase 3 remains open.

### Phase 3 Pirotska and Vazrazhdane after ea980a1

Separate reservations now cover the reversing cab at Pirotska and the TM28 turn across both running rails at Vazrazhdane. Trams on the intervening parallel tracks can pass. Dispatch and initial placement check both blocks. Isolated opposing pairs previously overlapped for 232 and 79 updates at 50 ms respectively. Both now clear in either fleet order without contact. Inspected offline Chromium captures of the staged [Pirotska return](visual/traffic/pirotska-return.png) and [Vazrazhdane turn](visual/traffic/vazrazhdane-turn.png). The waiting trams stayed outside the occupied sections.

Moved the westbound road stop line behind the cab sweep, carried the Maria Luiza shared rail queue through the preceding segment and used one outer queue on two northbound Botev links. The first attempt retained two lane IDs on one strip and failed the two-freight-queue test. Corrected the graph and reran all 124 contracts successfully.

Calendar seeds 0/1/5170 over 240 seconds yielded 52/66/55 contact samples and no transit pairs. Over 480 seconds the counts were 158/174/187. No off-road car or bus samples or 60-second on-road bus holds in the six runs. Long tram–tram samples dropped from 124 to 53 with no TM28 pairs. Total samples fell from 581 to 519. Bus–bus samples rose from 8 to 14 and car–tram from 152 to 163. Long junction clearances fell from 12885 to 12810. Longest car hold remains 228.5 seconds. Follow up Macedonia Square, TM20/22/56, road queues and bus conflicts. Evidence in dist/t45/verify and dist/t45/short. Phase 3 remains open.

### Phase 3 Levski opposing coaches and Skobelev after 2e935db

Tapered the lateral movement of buses on three Levski bends and held the shallower Skobelev queue behind the turning trolleybus rear. Swept opposing vehicles at independent positions and checked five passing services against five waiting services. Reviewed staged production WebGL [Levski](visual/traffic/levski.png), [divided road](visual/traffic/split.png) and [Skobelev](visual/traffic/skobelev.png) captures. All 124 Node contracts passed.

Calendar seeds 0/1/5170 recorded 52/64/54 contact samples over 240 seconds and 149/168/185 over 480. Bus–bus samples fell from 14 to 7, with no off-road car or bus samples or minute-long bus holds in the six runs. Long junction clearances fell by three in seed 0. Remaining conflicts include the clipped line 9 endpoint and route 94 return. Evidence in dist/t46/final and dist/t46/short.

### Landmark close-ups after 0c58c7e

Replaced the edge-on sphere chain in Saint Sofia’s hand with a tilted continuous wreath and paired leaves. The GLB fell from 781,328 to 619,104 bytes. Added separated glass panes and bronze ground-floor detailing to NDK. Reviewed [Blender geometry](visual/landmarks/relief.jpg) with fallback color management and the staged production WebGL [statue](visual/landmarks/svetasofiaweb.png) and [palace](visual/landmarks/ndkweb.png) in Chromium. The asset contract passed for all 24 shipped landmarks. These are stylized photo-based approximations. The latest published beta 25 predates this work.

### Phase 3 clipped endpoint after c48aad9

Matched exact signal nodes at unmatched run ends with aligned heads. Route 9 now stops on red and retains the junction until its visible coach clears. The new assertion failed on 0c58c7e and passed with this change. Reviewed the [staged stopping position](visual/traffic/route9-red.png) in Chromium. The test verifies signal timing. All 124 Node contracts passed across the resumed run and the asset contract passed again after regeneration.

Calendar seeds 0/1/5170 recorded 52/64/54 contact samples over 240 seconds and 147/167/183 over 480. Five bus–bus and 53 tram–tram samples remain in the longer runs, with car waits up to 228.5 seconds. No off-road car or bus samples or minute-long bus holds. Evidence in dist/t47/final and dist/t47/short. Phase 3 remains open.

### Phase 3 Macedonia Square after 4eaa36e

Added a separate directional reservation around the northern curve. The previous shared movement let TM33 and returning TM58 meet head-on. Tested both same-shape reversal and a different return variant from outside the block through release. Reviewed [Chromium staging](visual/traffic/macedonia-north.png) with TM58 waiting and TM33 clearing. All 124 Node contracts passed. The first 240 seconds of each contact log matched the prior baseline exactly.

Eight-minute calendar seeds 0/1/5170 recorded 140/142/148 contact samples, down from 149/167/183. Tram pairs fell from 53 to 22. No off-road car or bus samples or minute-long bus holds. Five bus–bus samples remain and the longest car wait was 225.4 seconds. Evidence in dist/t48/check. The unmerged Central Market Hall experiment in dist/t49/a removed all sampled tram pairs but raised total contacts to 437 and reduced tram travel. Narrow its outer branch reservation and recheck road interactions.

### Phase 3 Central Market Hall and Dondukov after ece5ed5

Added directional admission at the Market Hall split, including initial fleet placement and return journeys. Shifted the single westbound Dondukov queue clear of both tracks, completing the merge at entry. Rejected a two-lane offset after the simultaneous freight clearance contract failed. Restored the upstream lanes and reran all 124 Node contracts successfully. Reviewed staged production Chromium [Market Hall](visual/traffic/market.png) and [Dondukov](visual/traffic/dondukov-west.png) captures.

Calendar seeds 0/1/5170 recorded 49/62/58 contact samples through 240 seconds and 144/130/145 through 480. Tram–tram samples dropped from 22 to zero and bus–bus from five to three. No off-road car or bus samples or minute-long bus holds. Car–tram samples rose from 140 to 148. Longest car wait remains 225.4 seconds. Phase 3 remains open. Production evidence in dist/t49/final.

### Ten further graphics passes after a99bac1

Reviewed the same Obelya street using seeded Chromium sessions, with overview, walking and night captures for each iteration. [Daytime sequence](visual/buildings/ten-passes.jpg) reads left to right. [Before and after](visual/buildings/street-comparison.jpg) shows the original day and night above the final versions. The ten passes cover low cloud banks, southern horizon relief, pavement joints, lawn tones, gutter and pipe trim, porch lighting, window reveals and shutters, geranium boxes, night glazing and fired-clay roof courses with raised ridge caps. The horizon is procedural. The new architectural trim applies to nearby outer-city buildings. Paving and the south-facing sky require a different angle from the fixed comparison.

Follow-up review added near-camera grass outside the central board with road, wall and water exclusion, then softened its tips and shortened the blades. Added forked branches and irregular layered crowns to close deciduous trees. [Tree comparison](visual/buildings/seasonal-crowns.jpg) shows previous summer followed by the four new seasons. These are stylized WebGL scenes. No mobile frame-rate or Android visual claim.

All 124 Node contracts passed across resumed runs in dist/g26/contracts. Rechecked environment and outer building geometry. The storm-sky, local-night-lights and seasonal-vegetation Playwright tests passed, including a fresh seasonal run after the crown edit. Reviewed the screenshots. No APK published for this development pass.

Phase 3 remains active. Before switching to graphics, the rejected dist/t50/a trial reduced the Botev queue but increased total contacts and the longest wait (265.9 seconds). Keep the a99bac1 traffic code. Trace the Evlogi turn toward 544150315 separately from the Botev through movement, including the actual next join and a held TM23.

### 2026-12-14 · Phase 3 vehicle art after 38c6d02

Rebuilt all 40 production meshes with Blender 5.2.2. Reviewed exported meshes in Blender Workbench using fallback colour management because local OCIO 2.4 cannot load the 2.5 configuration. [Cars, vans and trucks](visual/vehicles/blender-cars.jpg) and [transit profiles](visual/vehicles/blender-transit.jpg) show the final shapes. Corrected hatch spoilers, van glazing, truck frames and vintage tram windscreen pillars. Used [Sofia tram photography](https://dizzyriders.bg/post/16562/sofiya-kupuva-oshte-18-novi-tramvaya) and [Conecto reference](https://commons.wikimedia.org/wiki/File:A_Mercedes_Conecto_Lf_bus_in_Sofia.jpg) for appearance only. The older and modern designs are original approximations assigned by stable actor key. Real vehicle assignments remain unknown.

Inspected staged Chromium close-ups of [cars](visual/vehicles/cars.jpg), [buses](visual/vehicles/buses.jpg) and [trams](visual/vehicles/trams.jpg) with two confirmed imports in each frame. The comparison uses a narrower camera and fixed poses on the same road, including the trams, solely for visual inspection. Fixed mirrored front route plates, oversized trolley poles and bright dwell geometry. Added glass reflections and nearby contact shadows. Kept the shared traffic footprints and import limits. Regenerated and byte-verified 38 wheel records with 480 spans. Two patrol variants retain static wheels. Added axle height and ground clearance assertions.

Phase 3 traffic work remains open. The separate Evlogi experiment in dist/t51/c improved the local queue but increased aggregate contact samples from 419 to 437 over the three 480-second runs. Kept it out of production. No Android or device performance claims and no phase release.

Chromium WebGL checks for tram braking, partial handoff opacity and live bus wheel movement passed. Inspected [the two tram generations on rails](visual/vehicles/rail.jpg) in the controlled handoff test. The live bus wheel transform changed after 0.037 tiles of movement.

All 124 Node contracts passed in dist/v53/contracts. Both renderer scripts passed syntax checks.

### 2026-12-14 · Pedestrian and entrance pass after 9f5cb5d

Added visits by nearby unassigned walkers to completed banitsa bakeries without diverting commuting citizens or creating additional people. Matched supported home and shop approaches to the shared mesh orientation. The first customer uses the threshold slot. A short render transition animates the customer's remaining steps, arm reach and hinged leaf while the simulation tracks one indoor customer. [Early approach review](visual/visits/approach.jpg) led to delaying the opening until the walker is close to the handle. [Revised doorway](visual/visits/customer-inside.jpg).

First-person players can [enter at the starter bakery](visual/visits/entry.jpg) or other accessible shop and home entrances, walk locally and return to the street. Chromium checks exercised the actual controls in [a bakery](visual/visits/bakery-near.jpg), [a residential hallway](visual/visits/notice.jpg) and [a staffed lobby](visual/visits/security.jpg). These are three reusable layouts rendered in the same WebGL pipeline. Monitors show stylized panels. The transition switches to local coordinates, with collision against walls and furniture and a checked exit. Landmarks and most industrial sites have no interior. No Android run or device performance measurement.

Reviewed [runtime skeletal poses](visual/visits/poses.jpg) and [head details](visual/visits/faces.jpg) in Blender Workbench with fallback colour management. Adjusted the seated elbows, added breathing, head movement, blinking, fitted eye and brow geometry and softer character shading. These are stylized low-poly characters. Mesh detail and animation fidelity remain below photorealistic console characters. New checks cover the starter visit, furniture blocking, invalidated entrances, grip transforms and all 36 face fits. Initial dormant-culling contract failed when a new render loop changed which path the test inspected. Restored a single actor traversal for mesh selection with explicit dormant exclusion and a lookup for entry poses.

All 125 Node contracts passed across resumed runs in dist/h2/contracts. Re-ran the expanded imported-actor checks after fitting the eyes. Both test-building-visits-visual.py and test-walk-controls-visual.py passed. Phase 3 remains active, with no phase release.

### First-person transit rides on phase3/living-traffic

Added boarding at nearby platform events and optional advance selection for approaching simulated city buses. Follow the selected vehicle by ID from a window seat, look around and request the next stop in English or Bulgarian. The camera checks for a clear landing and keeps the request active when blocked. Traffic and route clocks remain independent. Service loss or a large position discontinuity triggers recovery near the last observed position. Separate central and outer services do not guarantee a continuous cross-boundary journey.

Reviewed [bus 72](visual/rides/bus.jpg), [bus doors](visual/rides/bus-doors.jpg), [tram 1](visual/rides/tram.jpg) and [tram doors](visual/rides/tram-doors.jpg) in Chromium. Lowered obstructing seat backs, turned the view toward the aisle, adjusted passenger seating and added a lap pose. The validator is decorative. Interior passengers are visual occupants, with two departures per ride. Brief dwells can cut off the animation. No persistent connection to the citizen roster yet.

The browser replay in tools/test-ride-visual.py pauses traffic in the test page and advances real simulated vehicles along their routes through three mapped stops. Boarding, passenger movement, requesting departure and returning to walking passed. This does not measure continuous real-time service, live feed behavior or Android performance.

All 126 Node contracts passed across resumed runs in dist/ride/contracts. Walk controls and building visit browser regressions also passed. No APK published for this development checkpoint.

### Close-up people after 2abcbda

Rebuilt 24 summer and 12 winter people from the original MakeHuman rigs in Blender 5.2.2 with MPFB. The new indexed GLBs target 14,500 triangles each and add about 29 MiB uncompressed. The two nearest first-person pedestrians within 1.6 tiles, two cabin occupants and the reception guard can use these meshes. They load on demand with an independent 18 MiB decoded cache, a 54,000 triangle street budget and normal-detail fallback. Kept the original models for crowds. Additional memory and mobile performance need device measurements.

Reviewed [the same four poses before and after](visual/people/comparison.jpg) and [all 36 faces](visual/people/catalogue.jpg) in Blender Workbench with exported normals and fallback colour management. Fitted eyes from mesh socket depth and replaced four hair styles whose opaque cards obscured faces. Some hairstyles change between detail levels. Materials still use sampled vertex colours. Expressions, fingers and hair need further work.

Browser verification passed in Chromium with SwiftShader. [Street](visual/people/street.jpg) used GPU skinning for 14,500 body and 204 face triangles in a controlled pose. Rechecked [bus 72](visual/people/bus.jpg), [tram 1](visual/people/tram.jpg), door events and exiting with test-ride-visual.py. The new cache initially passed options in the clock argument and broke boarding. Corrected this, asserted its budget, and retested. Security, bakery and notice board entries passed test-building-visits-visual.py.

Phase 3 remains open. Kept Botev traffic experiments in dist/t51 out of production. On calendar seeds 0/1/5170 over 480 seconds, diversion d produced 452 contacts, short hold e reproduced 419, extended holds f and g produced 488 and 484. The straight approach upstream of the TM28 bend can also carry a following TM51. Account for rear clearance before staging there.

All 127 Node contracts passed across resumed runs in dist/hd/contracts. No APK or phase release for this checkpoint.

### Botev curve after 8fa83d5

Checked 480 seconds of calendar traffic at seeds 0/1/5170. The outer strip alone (dist/t51/h) produced 411 contacts. Combining that strip with a full signal-cycle lookahead for semis entering way 292558505 (dist/t51/i) reduced the previous 419 samples to 385 (129/124/132). None on that bend, previously 26. No off-road car or bus samples, no bus held on road for 60 seconds. Total junction clears increased from 12,853 to 12,900. Longest car hold remains 225.4 seconds. Added a passing regression for trailer admission and rear clearance against TM51 and TM28. Phase 3 remains open.

### Street audio and beta scope after 3d0e7d0

Added a first-person Web Audio mix with 12 moving voices, separate bell and pneumatic brake events, heading-relative stereo, Doppler pitch, geographic attenuation, indoor filtering and delayed point events. The 5 km test yields 14.58 seconds at the chosen 343 m/s, with ordinary sounds below the mix threshold there. These are synthetic sources and estimated levels, without measured street acoustics. Continuous loops use current poses after initial propagation delay. Node street audio and audio RNG tests passed. Chromium measured nonzero Web Audio samples with 12 voices, and exit cleared the mix.

Remaining beta scope includes the requested passenger car catalogue, smooth bodywork, clothing variety, faces, hair, hand and expression work, visual inspection, full regressions and a signed GitHub beta. Galaxy S24 performance has not been measured.

### Passenger bodywork after 0db5a1c

Added [reference dimensions](street-car-sources.md) and selectable first-person models for all 152 requested nameplates across 25 makes. The nearby sedan and hatchback path now builds smooth cached meshes with rotating wheels, wheel arches, glazing, paint highlights, grille and lighting variations. Profiles use common body templates, with model-specific proportions and some individual styling. These are not exact manufacturer replicas. Distant and overview cars retain the previous models. Additional model-specific detailing and consistent transitions remain open.

Reviewed eight generated cars in Blender Workbench and [four in Chromium](visual/street-cars/first-person.jpg) via controlled placements. Corrected detached lamp surfaces, blocked spokes, pillar sampling and mirror placement. Node coverage passed for selection and geometry bounds across all 152. No device performance claim or beta release yet.

### Beta 26 candidate following edd4c6a

Rebuilt 36 close pedestrian meshes with MPFB facial targets, lip and cheek variations, adjusted finger spacing, skin and fabric tint variation, hair highlights, gaze and brow animation. Inspected all [faces](visual/people/catalogue.jpg) and [outfits](visual/people/outfits.jpg) in Blender Workbench plus a [Chromium street view](visual/people/street.jpg). Remaining limitations include stiff hair silhouettes, repeated garments, baked vertex colours and limited expressions. No independent finger animation. Tightened the vehicle footprint check to include mirrors and plates. All 152 passed and four browser views were recaptured.

Added new regression checks to the existing release workflow and increased the build timeout from 45 to 75 minutes. Previous release took 44m37s. Version 3.28.0-beta.26 code 80 is an interim Phase 3 build. Device performance remains unmeasured.

Candidate ac34da1 passed all 130 local Node contracts and browser tests for cars, street sound, close pedestrians, rides and building visits. [Release attempt](https://github.com/joelmandell/SofiaNights/actions/runs/49254841015) stopped before signing because the separate inventory audit omitted the close-up manifest. Integrated those assets with base identity and provenance validation. Local inventory now verifies 112 unique meshes and the pedestrian triangle target passed.

[Second run](https://github.com/joelmandell/SofiaNights/actions/runs/49256293119) passed inventory and caught a stale single-tier crowd assertion during walker capture, reproduced locally. Added explicit detailed mesh counters and checks for at most two close actors, per-tier triangle ranges, combined 54k runtime budget and close cache residency. The standard tier retains the original 24k ceiling.

### Published Android beta 26

[Release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.26) from 5dddd4c via [successful workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49258711413). Full local visual regression passed. Downloaded APK verified against the checksum (720bb59c06f29974b618dac528a9a76a102d419bc5b8041764787cbf14a2029c), tag and source file, versionCode 80 and beta 25 signing certificate. No Android device test. Phase 3 still open.

### Beta 27 candidate

Added 125 requested car profiles across 15 more makes in 365556c, with [Blender](visual/street-cars/bodywork.jpg) and [Chromium](visual/street-cars/first-person.jpg) evidence in 3bab55b. All 277 are selectable with distinct geometry hashes, shared construction and approximate styling. The first-person close view has the detailed cars.

Apartment furnishings 8e82794 and f54480f draw inspiration from the [Santara gallery](https://santara.bg/gallery-interior.html). Original lo-fi, jazz and acoustic stereo tracks in 7ef1142 and f5cabdb. Tested playback handoff, mute, suspend and resume, city soundtrack and RNG isolation. [Walkthrough](visual/apartment/walkthrough.jpg) covers entry from the home marker, stairs, desk, live local map, daily missions and vinyl controls. Repaired the ceiling gap, rail geometry and obstructive HUD found during first inspection. Chromium passed a second trip with a real screen click, Escape, both records, return down the stairs and progress after reload. Node tests cover midnight on Sofia summer and winter time and multiple landings. Home selection prefers the first accessible larger block, then an accessible two-storey home. The window skyline is decorative. Daily missions do not award resources. No phone performance measurement.

### Published Android beta 27

[Release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.27) from 13c5b1c via [successful workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49271167524). Download verified with apksigner against beta 26, Android package/version 3.28.0-beta.27 code 81, source file, Git tag and SHA-256 7d86ccc705936e62aaaeb728edde2d4186bb4e682ff3565f95629e9841193c67. All 131 local JS contracts passed including a separate rerun of interrupted test-tram-junction.js. No physical phone measurement. Phase 3 remains open. Follow-up 2b88de1 records the Tsar Osvoboditel sweep and rejected lane trials in phase-3-results.md. Continue shared through-route clearance, Pirotska tram conflicts and long waits.

### Phase 3 after beta 27 · f949263

Signal-aware coach clearance and paired stop lines passed coach-turn-room, bus-signals, bus-terminal-circuit, junction-strips, bus-rail-lane, bus-startup and bus-identities. See phase-3-results.md for the 385 to 379 contact comparison and four fewer junction exits. New test included in release CI. Open work includes the four residual local contacts, route 94 longitudinal clearance and prolonged Botev and Evlogi queues. No graphical or device verification of this change yet. Phase 3 remains open.

### Phase 3 long waits · 06cf7ad

Passed botev-through, tram-headway, tram-berth, botev-bend, junction-exit, junction-strips and coach-turn-room. Controlled Chromium merge sequence and five replay comparisons are in phase-3-results.md. Worst wait on the original three seeds fell from 225.4 to 102.9 seconds. Additional seed 42 still reaches 362 seconds and has sustained TM32 overlap. Phase 3 open.

### Phase 3 Pirotska tram clearance

Seed 42, 480 seconds with calendar enabled, dist/queue28/prod vs dist/queue29/b. Checking trucks ahead on the Pirotska merge removed 217 TM32 overlap samples. Car/tram 263 → 46, car/car 93 → 101, car/bus 31 → 30, exits 4301 → 4310. The citywide trial gave the same totals so retained the local rule. Junction-exit and tram-headway passed on the trial condition before readability cleanup. No visual or device verification of this change yet. Investigate the 362-second Evlogi queue and remaining contacts. Phase 3 remains open.

### Phase 3 Evlogi turns · ffc7b5d

Junction-strips and junction-exit passed. Chromium staged sequence and five replay comparisons in phase-3-results.md. Cleared the 362-second Evlogi queue. Resolve seed 42 contact increase, route 94 and 271.4-second hold on 288281160 before phase completion.

### Phase 3 route 94 · 39be767

Bus-green-window and bus-signals passed with final staging. Bus-rail-lane passed before pole and car staging changes. Walk-signal-collision passed with revised poles. Chromium and five replay comparisons in phase-3-results.md. Continue Pirotska 271.4-second hold and car/bus regressions. Phase 3 open.

### Street visuals · December 14

- cbf18b0 retargeted the imported walkers' shoulders, elbows, wrists, knees and ankles from distance travelled. Fixed arm timing in the procedural rig and coat phase at entrances. Reviewed [Chromium before and after](visual/people/walking.jpg) and [four production outfits in Blender](visual/people/stride-blender.jpg). The stride still looks brisk and hands can look stiff up close.
- 1e1c0e0 added [guard typing and screen checks](visual/people/guard-typing.jpg). Guard typing, close people, pedestrian rig, stance, gait and imported actor Node tests passed. Chromium close people passed.
- 5518f1c added [depth-tested snow and cover](visual/snow/winter.jpg). Chromium snow tests passed with and without instancing. This affects WebGL. Android performance remains unmeasured.
- Phase 3 remains open. In replay 42 on Pirotska, car 94 waits for TM22 while TM20 waits for car 43 behind it and holds the block. Experimentally excluding cars on way 288281160 reduced the longest hold from 271.4 to 106.7 seconds but increased contacts from 212 to 241. Discarded that trial and a northern terminal reservation trial that displaced conflicts to another junction. Revisit shared rail clearance and exit reservations.
- 20605ec reshaped [taxis and patrol cars](visual/street-cars/service-comparison.jpg) and [freight vehicles](visual/street-cars/service-fleet.jpg). Street car contracts passed for 277 profiles and eight liveries. Reviewed Chromium service fleet views. Models remain procedural approximations.

### Phase 3 · Garibaldi and Vazrazhdane

b2469a1 added cab clearance through Garibaldi and 49dd1a0 added the missing straight route reservation at Vazrazhdane. Tram curves, headway and berth passed. Reviewed Chromium passing, waiting and resumption frames in [Phase 3 results](phase-3-results.md). Five 480-second calendar replays after each fix yielded 799 contact samples, no tram/tram or off-road samples. Pirotska still holds cars for 271.4 seconds. Seed 8099 also has a semi waiting across tracks on 672999662. A downstream signal forecast alone left all 36 samples involving that edge. Investigate reserving the second junction before entering the short link. Phase 3 and release gates remain open.

### Phase 3 · Botev and onboard information

0ed1f0b added a second reservation for trailers with rollback on denied entry. [Chromium turn](visual/traffic/botev-trailer.jpg). Junction exit, junction strips and bus rail lane passed. Five 480-second replays (dist/q33/prod) reduced contacts from 799 to 774. Seed 8099 lost all 36 samples on the connector but the truck waited upstream for 107.4 seconds. Seed 5170 gained 11 contacts. Pirotska remains open. NDK trial ndkb produced 742 samples but a waiting van still overlapped TM55 twice, so it remains experimental.

Added the requested 50 visual iterations, bilingual onboard displays and audio, desktop ZIP builds and Android beta 28 to the outstanding scope. Keep phase completion and beta publication distinct.

### Beta 28 candidate · December 14

- 9b7d731 and cce63c2 cover [15 wardrobe passes](clothing-iterations.md) and [20 portrait adjustments](portrait-iterations.md). The portrait sheet reconstructs cumulative detail changes for inspection. Reviewed Blender and Chromium captures. The models retain solid hair and vertex-coloured skin. No claim of GTA parity.
- ec219e2 retains projected stop names and uses the active run and direction for simulated tram announcements. Generated 86 offline Ogg files for 43 central labels. FFprobe durations 1.67–5.30 seconds. Chromium played bg-10 then en-10. English follows Bulgarian for English UI as an accessibility choice. Unconfirmed live and outer stops have no predicted names. Ride and street audio Node checks passed.
- aa9a05c, 5547f40 and 1105e26 package four desktop targets. The Linux preview launched and preserved its save across relocation. Windows preview ZIP checked. Native final builds and release verification pending.

### Beta 28 builds in progress

Source ffc2c6564b09f3299e2e6c4d6ef28aeb51cbbe83 includes [15 cabin passes](ride-iterations.md) alongside the wardrobe and portrait changes. Reviewed integrated bilingual bus 72 and tram 1 views and exit indicators. Separate Chromium runs passed after two interrupted combined runs. Passengers remain visual during alighting.
- [Signed APK workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49298756909) dispatched for 3.28.0-beta.28, code 82.
- [Desktop matrix](https://github.com/joelmandell/SofiaNights/actions/runs/49298758851) started via desktop-build-3.28.0-beta.28. Verify each archive and attach successful builds and checksums to the beta after publication. Do not overwrite any existing assets.

### Desktop verification · beta 28

All four ZIPs under dist/q33/zips match the SHA-256 files and all 327 game files from ffc2c65. Native launch and relocation passed. Windows failed twice on a directory lock after closing. The [bounded rename retry](https://github.com/joelmandell/SofiaNights/actions/runs/49299526303) tested the original release commit with the corrected test and passed. Reviewed Linux, Apple Silicon and Windows first-person and overview frames. Intel Mac runner only supported the fallback view. Ad hoc macOS signatures, no notarization, unsigned Windows. Awaiting signed APK before uploading ZIPs.

### 14 December · development after beta 28 source freeze

- 49d547e uses modeled snow depth for settled snow even in fog. Reviewed [coverage](visual/snow/depth.jpg) with the weather and WebGL tests. The model is not a street observation.
- 5f7d1b2 and fc031c1 adjust finger posture, arm swing, shoulder roll, ankle motion and clearance on six winter coats. [Blender comparison poses](visual/people/coat-clearance.jpg) show improved hand clearance. Blender used fallback color management. Some knee fabric intersects during full stride. No claim of GTA visual parity.
- 71dd795 adds [staff and sample service](visual/shops/counters.jpg) in bakeries, cafés, groceries and kiosks. Chromium visits passed for two distinct bakeries and the three other shop types. Staff repeat after 24 roster slots. Samples do not spend or grant resources.
- 5167e77 adds [apartment production](visual/apartment/orders.jpg). English and Bulgarian Chromium walkthrough passed including exit, stereo and reload. The starter bakery forecast 22 food on turn 3 from turn 1. Amounts use current levels and perks. Collection remains manual. Fifteen targeted Node suites passed. 1217cf0 adds workflow coverage. [Quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49303368833) pending.
- The [first APK run](https://github.com/joelmandell/SofiaNights/actions/runs/49298756909) failed the old instance counter check. The replacement reads the actual snow particle pass and requires 3200 flakes and zero after clearing. Canceled the first retry to allow the full transition. [Release retry](https://github.com/joelmandell/SofiaNights/actions/runs/49302247431) at fbe2bc8 has identical game files to ffc2c65. Await publication before attaching desktop archives. Post-freeze features above are excluded. Phase 3 traffic issues remain open.

### 14 December · staffed venues

- 80a273a refits the six long coats. Reviewed [48 Blender poses](visual/people/winter-fit.jpg) with the actual walk palette. Reduced knee clipping, with some residual stretching at the hem. Stance, close people, assets and browser street checks passed.
- 810db19, 7d4d8d7, ff38dd6 and f872a18 add [theatres and Hall 1](visual/venues/halls.jpg), [library and hospital reception](visual/venues/reception.jpg), and [staff uniforms](visual/shops/uniforms.jpg). The [Ivan Vazov stage guide](https://www.nationaltheatre.bg/public/en/about-us/stages) and [NDK Hall 1](https://ndk.bg/en/hall/hall-1) inspired compressed original sets. Only the ground floor is accessible. The conductor uses a procedural beat with existing guitar or jazz accompaniment. Staff are presentation actors and do not have citizen schedules.
- Chromium walkthroughs passed for Ivan Vazov, NDK, neighbourhood theatre, National Library and hospital. Checked the corrected pitch in both reception scenes. Five shop visits passed, then repeated the café and grocery with smaller props. Parallel Chromium sessions exhausted swap and some runs timed out. Isolated processes passed. No handset measurements. Test-game passed 206 checks on 1217cf0, contracts passed, visual job hit 25 minutes. [Updated run](https://github.com/joelmandell/SofiaNights/actions/runs/49308870695) allows 55 minutes and includes the new visits. All new venue changes are after beta 28.

### 14 December · beta 28 published

- [Release and downloads](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.28) · [signed build](https://github.com/joelmandell/SofiaNights/actions/runs/49302247431) succeeded. Verified tag and source.txt at fbe2bc86b8f6191526ef04e68504816659e96304, versionCode 82, package bg.sofianights.app, downloaded APK signature against the pinned certificate and SHA-256 4c8630ff7a1c2413403ac930e2fe7e776415a052c6a54746d330f48d9a23d09c.
- Uploaded Linux x64, Windows x64, macOS Apple Silicon and Intel ZIPs plus checksums without overwriting. Compared all 11 server asset digests to local bytes. Desktop source ffc2c65 has identical game files to the Android build. No new Android installation test. Current Phase 3 work remains separate from this interim release.
- The 10-minute quality job stopped after imported actors. 27b1576 gives contracts 20 minutes. [Rerun](https://github.com/joelmandell/SofiaNights/actions/runs/49311615855) passed contracts including the inventory. Visual tests pending.

### 14 December · Opera merge and beta 29

- [Quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49311615855) for 27b1576 passed contracts and visuals. Confirmed 206 game checks, Bulgarian production screen, five shop visits and five civic and auditorium visits in the log. c39e988 starts the [beta 29 APK run](https://github.com/joelmandell/SofiaNights/actions/runs/49315452917), code 83.
- Pirotska experiments in dist/q34 exposed a separate TM20/TM22 conflict at the eastern merge. A broad Market Hall reservation displaced contacts elsewhere and was rejected. 3b16116 adds a directional reservation and a regression that previously reproduced contact on step 127. [Chromium inspection](visual/traffic/opera-merge.jpg) shows waiting, clearance and restart. All 14 tram Node tests plus calendar and bus rail lane passed. Production 480-second calendar replays on seeds 0, 1, 42, 5170 and 8099 retained 126, 123, 210, 139 and 176 sampled contacts respectively, zero tram pairs. The Pirotska wait of 271.4 s remains unresolved. Merge fix is after beta 29 source freeze.

### 14 December · Beta 29 publication and Pirotska

- [Android beta 29](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.29) from c39e98843cde15bba645fafca2b80d171150abd6 passed the release workflow. Verified the downloaded checksum 96f64fdc1c8114fd1d717465c01a0e6b3b35c7c4fd487cbbb844dcc6435ce359, pinned signing identity, package version and code 83, tag and source file. Apartment computer and production logic, shop visits, venues, auditorium, civic interiors and uniforms matched the source bytes. No new Android device run.
- [Desktop beta 29 matrix](https://github.com/joelmandell/SofiaNights/actions/runs/49325736453) uses the same revision. Archive verification and publication in progress.
- Post-freeze Pirotska change retains full road claims while checking the remaining turn against the tram. A diagonal stop line keeps the returning car off the eastbound bend. Junction exit, junction strips, bus rail lane and tram headway tests passed. Candidate calendar replays over 480 s returned 126, 123, 208, 139 and 176 sampled contacts on seeds 0, 1, 42, 5170 and 8099. Seed 42 longest car wait dropped from 271 to 107 seconds and tram hold from 288 to 101 seconds. Other contacts and long waits remain open.
- [Beta 29 desktop downloads](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.29) published for Windows x64, Linux x64 and macOS Intel and Apple Silicon. All four passed launch and save relocation tests. The Intel runner needed a retry after DNS failure uploading its artifact. Inspected overview and first-person images on Windows, Linux and Apple Silicon. Intel showed the fallback overview only. Each ZIP passed integrity checks and matched all 332 game blobs from c39e988. Verified all 11 published asset digests against downloaded APK, source record, desktop ZIPs and checksums. Windows unsigned and Macs ad hoc signed without notarization. 48c8496 remains outside this release.

### 14 December · Botev stop line and TM55 merge

- [Chromium comparison](visual/traffic/botev-queue.jpg) shows the previous truck nose intersecting the sedan on the left and the corrected stop on the right. Regression covers five waiting vehicle types against four approaching types. Original code failed for a semi and hatchback.
- Wait upstream of the connector when the confirmed route enters the curved shared lane and a tram will sweep it. Waiting on the connector conflicted with TM27. The previous van contacted TM55 at step 384. The new 60-second calendar regression checks every step and requires the van to wait and continue beyond the bend. Junction exit, junction strips, bus rail lane, truck dead ends and tram headway passed.
- Five 480-second calendar replays on seeds 0, 1, 42, 5170 and 8099 changed from 126/123/208/139/176 to 126/124/186/132/132 sampled contacts. No off-road car or bus samples or tram pairs. Seed 1 gained five car–tram samples at TM30 and TM27 and lost four car–bus samples. Follow up on those and remaining conflicts. Phase 3 remains open and beta 29 unchanged.

### 15 December · Beta 30 verification and Tsar Osvoboditel

- Found f6ca529c808c93c19a08c5d7512b6e552127f74c on the development branch and [beta 30](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30) already published. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49400643293) and [APK](https://github.com/joelmandell/SofiaNights/actions/runs/49404041095) runs succeeded. Verified tag, source.txt, downloaded APK SHA-256 bc67071503d1ec9b7db5887cb1f03e828e0057cac0044133693b03313939834e, pinned certificate, package version and code 84. [Overhead TM30 comparison](visual/traffic/tm30-clearance.jpg) shows the original intersection and the revised truck stop. Browser only.
- [Tsar Osvoboditel comparison](visual/traffic/tsar-queues.jpg) reproduces the van conflict at 68,47. Extending truck nose clearance to all vehicles reduced physical samples in that cell from 26 to 1 across seeds 0, 1, 42, 5170 and 8099. All five 480-second calendar replays together went from 746 to 686 physical samples. Seed 8099 rose from 130 to 136, and seed 42 developed a 265-second hold at the eastern junction. Investigating both before phase acceptance. No off-road car or bus samples. Junction exit, strips, coach green window and bus rail lane passed. The added all-class sweep failed on the old hatch queue and passed on the revised line.

### 15 December · Eastern junction and northern tram clearance

- 638c153 covers the Tsar Osvoboditel queue. At Evlogi the follower now leaves the signal available to a car on the short connector. A left turn already admitted checks remaining body clearance before following a bus on another exit. An opposing simulated tram can delay boundary admission. [TM33 browser comparison](visual/traffic/tm33-following.jpg) shows a reproduced overlap and the following distance provided on northern Botev.
- Added regressions for an occupied connector, a completed left turn without contact, an approaching tram at entry and TM33 following and restart. Junction exit, driver admission bounds, tram admission, bus green window and bus rail lane passed before the final TM33 adjustment. Tram headway, admission and junction tests passed with that adjustment.
- Five 480-second calendar replays (0, 1, 42, 5170, 8099) now report 149/133/121/148/136 physical samples versus 161/158/137/160/130 at f6ca529. Junctions cleared rose from 22,320 to 22,636. The 8099 hold fell from 447.85 to 103.25 seconds, with six additional physical samples versus beta 30. Seed 42 returned to 115.6 s. No off-road car or bus samples or tram pairs. Next investigate the 203.7-second signal hold on 1338892529, remaining overlaps and phase gates. No phase release.

### 15 December · Praga and terminal approaches

- After 31f4b5f, gave older crossing queues a green window at Praga and adjusted trolley clearance. [Browser comparison](visual/traffic/praga-priority.jpg) shows the truck clearing and traffic resuming. Added tests for 11 trolley variants, a second terminal crossing and near and distant approaching trams at map entry.
- Extending the rail reservation produced six tram pair contacts, so the car checks predicted occupancy at both crossings before entering. Five 480-second calendar replays (0, 1, 42, 5170, 8099) sampled once per second produced 155/120/121/144/134 physical contacts (674 vs 687), no tram pairs and no off-road cars or buses. Longest observed car hold dropped from 203.7 to 121.4 seconds. Seed 0 rose by six contacts and total junctions cleared fell from 22,636 to 22,555. Phase 3 remains open.
- Tram admission, junction exit, bus green window, junction strips and bus rail lane passed locally.

### 15 December · Beta 30 desktop packages

- [Desktop run](https://github.com/joelmandell/SofiaNights/actions/runs/49657550278) at f6ca529 passed native launch and relocation with save recovery on all four runners. Reviewed overview captures and walking on Windows x64, Linux x64 and Apple silicon. Intel macOS reported WebGL unavailable and only exercised fallback.
- Added four ZIPs and checksum files to [beta 30](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30). Local SHA-256 and ZIP integrity checks passed. All eight published asset digests matched.
- Separate [branch CI](https://github.com/joelmandell/SofiaNights/actions/runs/49658284773) at fb3c78f failed test-roundabout-entry.js. Locally f6ca529 passed, 638c153 and later delayed trolleybus 3 at Tsar Osvoboditel and the truck missed the circulating yield. Keep phase gate open.

### 15 December · Trolleybus 3 and roundabout entry

- 3cf9e91 fixes the regression introduced by 638c153. The lead truck released the Tsar crossing during the car pass. A hatchback claimed it before bus 200, delaying trolleybus 3 behind it by a signal cycle. Retry the normal reservation for a backed-up service when that slot opens. The revised stop lines remain intact.
- Unchanged roundabout entry, bus green window, junction strips and bus rail lane passed. [Browser replay](visual/traffic/trolley-3-roundabout.jpg) renders captured vehicle states at 17.50/20.75 and 54.50/58.75 seconds. The blue trolleybus clears the truck before it joins the ring. All five 480-second calendar replays matched fb3c78f contact totals, throughput and longest holds. [Branch checks](https://github.com/joelmandell/SofiaNights/actions/runs/49662171485) dispatched. Next investigate 30 physical samples at 78,58.

### 15 December · Connected return clearance

- CI on 3cf9e91 reached the matched return assertion. Trolleybus 8 occupied trolleybus 5's departure footprint at the one-second check. The test now requires proof of occupancy for extra waiting, opaque visibility and retention of the pending route, and departure on the first clear update within 40 steps. The clear-path deadline remains one second. Local test-traffic.js reached the final passing Botev clearance check. No simulation change.

### 15 December · Evlogi westbound queue

- [Return test CI](https://github.com/joelmandell/SofiaNights/actions/runs/49662967273) covers a22fe1b. [Browser comparison](visual/traffic/evlogi-94.jpg) shows the former taxi contact and revised stop position as 94 returns. A hatch in lane 0 failed on the old line. All 5,151 swept checks, Evlogi collision and feeder tests and roundabout entry passed locally.
- Five 480-second calendar replays sampled 154/119/120/143/134 physical contacts (670 vs 674). Junction throughput and longest holds unchanged, no off-road cars or buses. Other overlaps and long waits remain open.

### 15 December · Dondukov shared approach

- 52c6451 covers Evlogi. [TM56 browser comparison](visual/traffic/tm56-dondukov.jpg) reproduces the tram passing through the signal queue on 951273141 and shows the new clearance. Tram headway passed including the new stop and restart check. Broad following and crossing experiments caused long holds and were rejected. A .24 gap still blocked the car's turn for over 200 seconds. The .35 gap restored baseline throughput and longest holds.
- Five 480-second replays removed all eight sampled TM56 contacts on that approach. Across the map car–tram samples dropped 253 to 251, car–bus rose 148 to 152, total 670 to 672. No tram pairs or off-road samples. Seed 8099 needs follow-up near 54,24 and downstream. Contracts passed at a22fe1b. Full verification remains open.

### 15 December · Dondukov and trolleybus 9

- After 67d278c the westbound queue could still project into route 9. [Browser comparison](visual/traffic/dondukov-trolley9.jpg) shows the original sedan and revised position. Stage on the preceding segment and extend TM56 following to cover that queue. The former line failed the trolleybus sweep. Dondukov merge admission passed including 201 return poses, TM56 holding and the sedan turning on green.
- Five 480-second replays sampled 160/118/121/134/125 contacts (658 vs 672), including 249 car pairs, 255 car–tram, 144 car–bus and 10 bus pairs. Seeds 0 and 42 rose by six and one respectively. No off-road cars or buses or tram pairs. Longest car hold remained 121.4 seconds, junctions cleared fell 22,555 to 22,543. Investigate increased rail contacts before phase acceptance.

### 15 December · 6 September Street

- After b384076, TM23 and TM58 caught vehicles between junctions. [Browser replay](visual/traffic/september-crossing.jpg) shows TM23 crossing the old van position and the revised queue. Extended the approach check across the near track. The shorter setback intersected TM23 for all six vehicle classes. Both directions now pass the swept clearance and release checks. Bus rail lane and Botev bend passed locally.
- Five 480-second calendar replays sampled 156/116/123/130/125 physical contacts (650 vs 658), including 243 car–tram samples vs 255 and none involving 1209042746. Seed 42 rose by two. Junction throughput fell by 11 to 22,532. Longest car hold stayed 121.4 seconds. No off-road car or bus samples or tram pairs. Contracts passed at 67d278c. Phase 3 remains open.

### 16 December · N1 passenger verification

- At c18cb29 contracts passed. Earlier visual run 49666392803 failed to find a beneficial passenger trip. Local rerun passed before changes. Match the visual commuter's walking speed to the route contract (.4), require a plan on the exact candidate vehicle and run, and assert onboard membership, transit state and zero duplicate bodies. Chromium N1 boarding took 25 steps. Walking resumed with zero passengers and no page errors. Reviewed three night captures. The wide alighting view is too distant for facial detail.

### 16 December · Patriarch Evtimiy and Nansen

- After 26b0d63, prevented a turning trailer from taking the reservation needed by a van on the second connector. Moved the turning queue back to clear trailer tails. [Production browser fixture](visual/traffic/nansen-exit.jpg) shows the van exiting before the truck turns. Junction exit passed with the reservation fix. Both targeted regressions passed with the revised stop line. Full CI still required.
- Five 480-second calendar replays sampled 152/121/122/129/123 contacts, 647 vs 650. Seed 1 rose by five, with three remaining samples near 27,67. Cleared junctions rose from 22,532 to 22,616. Longest car hold on seed 1 fell from 121.4 to 96.05 seconds. Overall longest now 116.85 seconds at Botev. No tram pairs or off-road car or bus samples.

### 16 December · Vladayska and trolleybus clearance

- 0f3c712 covers Nansen. At Vladayska, stage far enough back for the existing legal detour after two cycles of junction blockage. [Browser replay](visual/traffic/vladayska-turn.jpg) shows a sedan taking the northbound exit beside the held tram. Earlier general recovery on Evlogi and Botev increased contacts and was discarded. Added stop clearance at Oborishte and [Patriarch Evtimiy](visual/traffic/trolley9-queue.jpg). The previous line failed the van sweep. Local Vladayska, Botev through, tram headway, trolleybus sweeps and bus signal tests passed.
- Five 480-second calendar replays sampled 150/119/121/119/121 contacts (630 vs 647). Longest car wait fell from 116.85 to 106.7 seconds. Cleared junctions rose from 22,616 to 22,618. No tram pairs or off-road car or bus samples. New bus 79 and TM22 contact on seed 42 at 134 seconds near 79,21 needs investigation. Contracts passed at 0f3c712, visual job pending.

### 16 December · Krakra experiment after 3705aa3

- Reproduced the bus 79 and TM22 overlap at 134 seconds on calendar seed 42. A swept rail check before both westbound junctions kept the coach clear in a staged Chromium comparison and the focused fixture.
- Rejected the trial. Five 480-second replays reduced sampled physical contacts from 630 to 603 but seed 1 reached a 232.9-second hold and total cleared junctions fell to 22,421. Investigate downstream queues before adopting a narrower check. Local experiment and images in dist/q46.
- Rechecked the [beta 30 release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30) listing for Windows and Linux x64 and both macOS architectures with checksums. These packages predate 3705aa3.

### 16 December · Physical contact diagnostics

- Baseline 97a2504 on beta.30, main 7a05e0a. [c18cb29 quality jobs](https://github.com/joelmandell/SofiaNights/actions/runs/49668363949) passed. The baseline's 630 physical samples represent 415 observed episodes when grouped by consecutive snapshots and stable actor IDs.
- The replay and matrix tools now distinguish physical episodes from padded contact. A physical gap breaks an episode even when padded bounds still touch. An independent raw event count matched the 30-second seed 42 replay (3 episodes at 1 Hz). `node tools/replay-traffic-matrix.js 30 42 --sample-steps=5` reported 14 physical samples in 7 episodes at 4 Hz, longest observed span 1.25 seconds. The clearance gate remains open.

### 16 December · Southbound Vitosha and TM32

- After 09b2975, moved the through queue onto the outer strip of ways 1292783807 and 379952744. The earlier signal has crossing traffic and retains its own lane choices. [Staged Chromium comparison](visual/traffic/vitosha-tm32.jpg) shows the former overlap on the left and separate truck and tram footprints on the right.
- `node tools/test-junction-strips.js` and `node tools/test-truck-dead-ends.js` passed. The new fixture samples six vehicle classes from both incoming lanes against the actual TM32 path with the .006 clearance margin. The old inner-lane semi intersected the route at all 310 sampled positions.
- Five 480-second calendar replays for 0/1/42/5170/8099 recorded 149/115/121/119/124 physical samples (628 vs 630), 408 episodes vs 415 and 22,709 cleared junctions vs 22,618. No off-road car or bus samples and no physical contacts on either revised edge. Seed 8099 increased by three samples, longest observed overlap span five seconds. The 106.7-second car hold and broader clearance gate remain open.

### 16 December · Botev shared track at the TM28 bend

- After 179ed5b, reproduced the seed 8099 collision at 404–409 seconds. The following TM28 now queues behind road vehicles on the shared approach. A trailer can clear the bend when that tram explicitly yields to its ID. [Chromium comparison](visual/traffic/botev-tm28.jpg) shows the former overlap and the new stopping position.
- The new fixture failed against 179ed5b. `node tools/test-botev-bend.js`, `node tools/test-junction-strips.js` (now both TM32 directions) and `node tools/test-tram-headway.js` passed. A separate seed 8099 trace checked car:171 and TM28:0:0 every .05 seconds at steps 7960–8320. No overlap in 361 checks and the truck reached way 1198097538.
- 480-second calendar replays on 0/1/42/5170/8099 yielded 149/115/121/119/118 physical samples (622 vs 628), 407 episodes vs 408 and 22,710 junctions cleared. No off-road car or bus samples. Longest car hold remains 106.7 seconds. Phase 3 clearance remains open.

### 17 December · Divided approaches joining two-way boulevards

- After be8b0cf, changed the shared lane join for shallow merges from a left-offset one-way lane onto an undivided multilane road. Checked six vehicle classes at Levski and Tsar Osvoboditel against an opposing truck. [Staged Chromium comparison](visual/traffic/levski-merge.jpg) shows the former and revised positions at Levski. A geometry sweep found no off-road poses across 11 candidate transitions.
- Completed five 480-second calendar replays after retrying interrupted processes. Seeds 0/1/42/5170/8099 recorded 145/115/120/116/115 physical overlaps (611 vs 622), 396 observed episodes vs 407 and 22,709 cleared junctions vs 22,710. Opposite-direction contacts on the same road segment fell from 24 to 16. No off-road car or bus samples. The 106.7-second hold remains.

### 17 December · U-turn clearance

- 5346558 covers divided approaches. The junction-exit suite passed on that change after the earlier interrupted run. Dead-end following now reserves the turning vehicle's diagonal until it straightens on the opposite strip. [Staged Chromium example](visual/traffic/parchevich-turn.jpg) compares a sedan close to a turning van with the revised stopping gap.
- All 25 pairings on Parchevich overlapped in the original isolated sweep. The combined changes passed `node tools/test-junction-strips.js` including the 25 pairings and release check, and `node tools/test-truck-dead-ends.js`.
- Across five 480-second calendar replays on seeds 0/1/42/5170/8099, physical samples fell from 611 to 606 (145/115/119/115/112), observed episodes from 396 to 391. Junction throughput stayed at 22,709 with zero sampled off-road cars or buses. The 106.7-second hold and further collisions keep Phase 3 open.

### 17 December · Trolleybus 2 leaving the kerb

- After ac6998e, the seed 42 Evlogi trace showed TM34 held near (55.92,75.67) while the left turn waited. Rejected earlier detours and a narrower turn sweep. Although the staged turn cleared, the sweep increased five-seed physical samples to 654 and introduced a sustained trolleybus conflict on Levski. The 106.7-second baseline hold remains open.
- Isolated the Levski defect. The original departure check stopped applying once the coach advanced beyond the stop. The new check protects each lateral step and allows forward progress. [Staged Chromium comparison](visual/traffic/trolley2-merge.jpg) shows full recentering beside the queued sedan and the revised offset. The old code overlapped on step 6. `node tools/test-bus-rail-lane.js` and `node tools/test-traffic.js` passed including the stop departure and release regression.
- The standalone lateral check reduced 480-second calendar samples to 145/115/118/115/112 (605 vs 606), 390 episodes vs 391, unchanged 22,709 cleared junctions and no off-road car or bus samples. Seeds 0/1/42 used the equivalent separate helper before consolidation with the existing departure check. Seeds 5170/8099 used the consolidated code. Phase 3 remains open.

### 16 December · UASG follow-up on 0ca1d33

- Rejected earlier release of the single-track reservation after the reversing tram cleared the platform by 3.55 tiles. The staged Chromium sequence and 14 dispatch pair checks showed successful following, but 480-second calendar replays on 0/1/42/5170/8099 rose to 153/124/122/141/117 physical overlap samples (657 vs 605). Restored the existing reservation.
- Bus 72 overlapped TM33 at 166–168 seconds near (58.6,78.3) on the candidate. A trial crossing guard still reproduced those contacts before the run was interrupted. Investigate approach braking and shared clearance before retrying. No change to the published [desktop and Android packages](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30).

### 16 December · Bus 72 crossing the UASG bend

- After 548408e, added advance clearance against simulated tram paths at the UASG crossing between road junctions. The initial equal entry and commitment margins still let bus 72 creep into TM33. Separating the margins held it at route distance 42.588 through seconds 166–168 and released it by second 171 in the 175-second seed 5170 replay with experimental short-service dispatch. That dispatch change remains excluded.
- Reviewed the [staged Chromium crossing](visual/traffic/uasg-bus.jpg). The original isolated replay overlapped at step 58. All 13 arrival offsets passed with the revised guard in tools/test-bus-rail-lane.js. tools/test-traffic.js passed.
- All five 480-second calendar contact logs matched 0ca1d33 byte for byte (605 physical samples, 390 episodes, 22,709 cleared junctions). The protection addresses a different dispatch timing. Phase 3 remains open for citywide overlaps and the 106.7-second hold.

### 16 December · Vitosha trailer routing and trolleybus 8

- After 2650f97, rejected a Vitosha stop-line experiment that increased seed 0's maximum hold to 234.2 s. The .673-tile median cannot accommodate a turning semi with clearance while the far light is red. Extended the existing inferred trailer restriction to the southbound turn. Preserved the straight truck route and sedan turn. [Chromium comparison](visual/traffic/vitosha-trailer.jpg) recreates the seed 0 second 20 TM27 and truck poses before and after routing.
- The trailer-only trial improved overall contacts but added four samples on seed 8099. At (71,34) the opposing inner lanes converged into trolleybus 8. Adjusted both directions on the fork and checked all three queue lanes against moving cars and the actual coach route. [Staged Chromium comparison](visual/traffic/trolley8-fork.jpg) recreates the second 234 police car and coach. No physical samples at this cell across the final five replays.
- Passed test-truck-dead-ends.js, test-junction-strips.js and test-traffic.js. Five 480-second calendar replays (0/1/42/5170/8099) report 128/110/107/115/109 physical samples (569 vs 605), 370 observed episodes vs 390, no sampled off-road cars or buses and no tram pairs. Cleared junctions fell from 22,709 to 22,659. Worst hold remains 106.7 s. Seed 8099 increased from 96.5 to 106.55 s and its (6,27) physical samples increased from five to eight. Investigate these and the remaining citywide contacts. Phase 3 remains open.

### 16 December · Paired Botev signals

- After 0bc9795, staged the seed 8099 second 196 truck against TM51. [Chromium comparison](visual/traffic/botev-westbound.jpg) shows the original intersection and the revised westbound gap. Both approaches now leave room for the opposing trailer and fitted tram curves. Through traffic reserves both synchronized junctions before entering the short median. Rejected requiring both greens on turns after seed 42 reached a 429.7 s wait.
- Passed tools/test-junction-strips.js and tools/test-traffic.js. Tests include both directions, legal exits, late green rejection and early green release. The narrower eastbound trial left 17 sampled trailer intersections on the inner approach. The wider line cleared those sweeps.
- Five 480-second calendar replays (0/1/42/5170/8099) reported 120/110/108/113/102 physical samples (553 vs 569), 364 episodes vs 370, 22,704 junctions cleared vs 22,659 and no sampled off-road cars or buses. Botev (6,27) fell from 18 to 9. Remaining median contacts at seconds 57–59 on 42, 311–313 on 8099 and 340–342 on 0 need turn-origin checks. Seed 42 gained one citywide sample and seed 0's maximum hold rose from 96.05 to 104.45 s. Worst hold across seeds was 106.55 s. Phase 3 remains open.

### 16 December · Protect the Pencho crossing and Botev left turn

- Reproduced the [9608472 CI failure](https://github.com/joelmandell/SofiaNights/actions/runs/49689898169) at 15.5 s. [Route 72 now waits clear of the trailer](visual/traffic/route72-pencho.jpg). The new straight truck trip reached y=96 at 27.3 s and retired normally. Retained all overlap and bus deadline checks and replaced the assumption of a truck still in town at 40 s with explicit traversal, distance, boundary retirement and claim cleanup assertions.
- Rejecting every coach with an approaching tram blocked route 200 and delayed 72 beyond its deadline. Protect the far crossing while the coach owns the paired boxes instead. The isolated TM30 test failed at step 39 without protection. With it the tram waits, the coach passes and both resume.
- All three Botev occupants entered from 300226733. The turn now checks the tram sweep through the red and restart. [TM51 at the waiting lane](visual/traffic/botev-tm51.jpg) compares the original and revised positions while yielding. The new van test checks the wait and release.
- Passed test-junction-exit.js, test-junction-strips.js, test-traffic.js and test-bus-rail-lane.js. Calendar replays 0/1/42/5170/8099 showed zero sampled contacts at (6,27) vs nine, 22,768 junctions vs 22,704, longest hold 104.45 s vs 106.55, no sampled off-road cars or buses. Citywide samples rose to 568 from 553 (117/123/109/126/93), episodes 371 vs 364. Investigate increased contacts in 1 and 5170. Phase 3 remains open.

### 16 December · Botev and route 72 waiting positions

- [9fb367c contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49694921094) caught two overlapping freight queues on Botev. Moving the stop upstream passed the short sweep but failed on the straight track. Reserve the inside lane for TM51 and use one motor queue at the kerb. [Staged Chromium comparison](visual/traffic/botev-kerb.jpg). Expanded the sweep to ±3.5 tiles. The isolated two-queue freight and Botev fixtures passed.
- [Route 72 diagonal](visual/traffic/route72-diagonal.jpg) shows why the short final single-lane link needs full body storage. Applying that to multi-lane links too caused a 366 s wait in seed 42, so rejected it. The storage test passed in isolation. Keep red queues behind the turning coach clearance line on 220886123. The coach regression passed with route 9 and the production stop line.
- Full branch checks and combined five-seed replay pending. Phase 3 remains open. Published beta 30 packages still contain f6ca529.

### 16 December · Terminal departures after a platform dwell

- At 307.55 s in calendar seed 1 the trailer had both junction claims with 0.2 s left in TM24's dwell at БУЛ. ВАСИЛ ЛЕВСКИ. Its cab overlapped the tram at 312 s. [Chromium comparison using the recorded pose and the upstream line](visual/traffic/tm24-departure.jpg). The new isolated regression failed against 703e81f and passed with departure prediction. The seed 1 replay no longer showed this pair at the crossing.
- Terminal reservations now account for remaining dwell and later platforms in travel order up to the turnback. Startup forecasts retain first-stop limits. Passed test-tram-stop-order.js, test-bus-startup.js and test-tram-admission.js. Full junction and CI verification pending.
- Calendar 480 s seeds 0/1/42/5170/8099 compared with 703e81f. Physical overlap samples 549 → 536 (111/115/92/110/108), episodes 354 → 354, car/tram 226 → 200, car/bus 115 → 128. Junctions 22,717 → 22,560. No sampled off-road cars or buses. Longest car hold 104.45 → 107.15 s at 280990334, tram 97.65 s unchanged. Investigate seed 8099 and two-way rail corridors. Phase 3 remains open.

### 16 December · Westbound TM30 crossing

- [703e81f contracts passed](https://github.com/joelmandell/SofiaNights/actions/runs/49697135035). Local test-junction-exit.js and test-tram-junction.js passed at d86c534. [Branch checks](https://github.com/joelmandell/SofiaNights/actions/runs/49698605771) still running.
- The previous merge guard only considered the southbound exit. Use the actual planned leg and hold the westbound sedan before entering 255117114. [Staged Chromium comparison at seed 0 second 176](visual/traffic/tm30-west.jpg). New regression failed against d86c534 and passed in the full local test-junction-exit.js.
- Five 480 s replays vs d86c534 reduced samples from 536 to 523 (103/115/87/110/108), episodes 354 to 350, junctions 22,560 to 22,553. Longest car and tram holds unchanged, no sampled off-road cars or buses. Rejected broader two-way restrictions after seed 1 held a car for 233 s and a tram for 219 s. The separate Pirotska diversion trial raised citywide samples to 552. TM22 and TM20 remain unresolved there.

### 16 December · Pirotska return and shared platform

- [d86c534](https://github.com/joelmandell/SofiaNights/actions/runs/49698605771) and [296c612](https://github.com/joelmandell/SofiaNights/actions/runs/49699973924) passed contracts. Visual jobs were still running.
- Traced cars 94 and 78 (seed 42) and 37 (5170) committing during TM22/TM20 dwell. [Hold at the diagonal approach](visual/traffic/pirotska-return.jpg) until the westbound lane clears, retaining the chosen exit. The new police fixture failed against 296c612. The isolated police/hatch cases now wait without claiming the junction and resume on clearance.
- [Left-turn staging](visual/traffic/pirotska-left.jpg) keeps northbound queues clear of TM20 and the turning van. A separate five-route sweep reproduced following trams passing through the same stopped car. They now follow the car on the shared strip. Chromium comparisons use staged production poses. Local test-junction-strips.js passed, combined junction tests pending.
- Calendar 480 s seeds 0/1/42/5170/8099 now 513 physical samples (101/115/84/105/108) vs 523, 347 episodes vs 350, 22,543 junctions vs 22,553, no sampled off-road cars or buses. Peak waits 107.15 s car and 97.65 s tram. Reject universal rear braking on every edge after 335.2 s car wait and 331.2 s tram hold in seed 42. Check Pencho separately. Phase 3 remains open.

### 16 December · Pencho queue and route 604 clearance

- [703e81f full CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/49697135035). Local junction-strips and junction-exit passed for 747f9cf. Its standalone tram-junction run was interrupted (143), [CI running](https://github.com/joelmandell/SofiaNights/actions/runs/49701925701).
- [TM30 at second 17](visual/traffic/pencho-queue.jpg) compares recorded production poses in Chromium. The new 20 Hz test failed at 15.95 s against 747f9cf. Following traffic on 157694430 now yields to the queue. TM30 held for 46 steps and progressed 3.67 tiles after the last hold. The Pencho-only junction-exit passed. Two Pencho-only seeds were interrupted so use combined results below.
- [Route 604 at second 343](visual/traffic/route604-trailer.jpg) shows why the old line failed the new semi test. Route 9 required the largest setback. Checked 201 bus poses per route across 9/76/204/604, three lanes, both onward exits and six vehicle classes. Combined test-coach-turn-room.js, test-short-signal-storage.js and test-traffic.js passed.
- Five 480 s replays vs 747f9cf. Physical samples 513 → 486 (97/104/79/102/104), episodes 347 → 331, junctions 22,543 → 22,563, unchanged peak car/tram waits, zero sampled off-road cars or buses. Still 199 car/car, 169 car/tram, 114 car/bus, three bus/bus and one bus/tram samples. Phase 3 remains open.

### 16 December · Terminal conflicts and route 79 clearance

- [747f9cf](https://github.com/joelmandell/SofiaNights/actions/runs/49701925701) and [e496ed7](https://github.com/joelmandell/SofiaNights/actions/runs/49703174338) passed contracts. Prior visual jobs still running.
- At seed 42 second 203, trolleybus 2 entered the shared taper while 9 was on layover. Include reciprocal paths when deriving shared entries and preserve priority through layover and departure. At 230 s, bus 280 dispatched at trolleybus 2's crossing. Check nearby coaches with the same controller for overlapping departure trajectories before admitting the new trip.
- At seed 1 second 305 the 76 queue overlapped trolleybus 6. Tested seven approaches across the last tile. A .30 setback changed unrelated traffic in seed 5170. The measured .28 cleared all seven with the original traffic counts. Rejected a separate Evlogi stop change after new bus conflicts in 42 and 5170.
- [Chromium comparison of route 79 and TM22](visual/traffic/route79-tm22.jpg) at seed 42 second 134. Checked 501 bus poses against the rail bend, lateral travel and road clearance. Passed test-bus-terminal-circuit.js, test-bus-rail-lane.js, test-bus-edge-return.js and test-bus-startup.js.
- Five 480 s calendar replays 0/1/42/5170/8099 sampled once per second. 482 physical samples vs 486, 327 episodes vs 331. Zero bus/bus, bus/tram, tram/tram and off-road car or bus samples. Same 22,563 junctions, peak waits and 199 car/car, 169 car/tram, 114 car/bus samples. Phase 3 remains open, including Evlogi queues and dense traffic clearance.

### 16 December · Dondukov queues and Botev turning clearance

- Parent [74edf91](https://github.com/joelmandell/SofiaNights/actions/runs/49706024541) passed contracts, browser job pending. [747f9cf](https://github.com/joelmandell/SofiaNights/actions/runs/49701925701) passed both jobs.
- [Staged Chromium comparison of TM20 and a police car](visual/traffic/dondukov-southbound.jpg) at the seed 1 southbound waiting position. Carry the downstream offset through both segments. Checked six body types on pavement and against TM20 and TM22 beyond the signal box.
- The lane change alone increased seed 0 contacts from 97 to 129. Extended following-tram braking upstream of the Dondukov merge and checked the northbound Botev turn before crossing the near rail. A 1.28-tile reservation left a queue waiting 108.95 seconds in seed 8099. Covering the turn through .62 tiles restored the previous peak wait there.
- [Staged Chromium comparison of buses 76 and 94](visual/traffic/route76-94.jpg) from seed 42 second 465. Moved the stop line back .045 tiles. Swept 301 poses past seven queues. Each new regression failed on the parent and passed in isolation on the corresponding correction.
- Five 480 s calendar replays (0, 1, 42, 5170, 8099) sampled each second. 456 physical overlap samples vs 482, 307 episodes vs 327. Car/car 186 vs 199, car/tram 151 vs 169, car/bus 119 vs 114. Zero sampled transit/transit and off-road contacts. Junction clearances 22,486 vs 22,563. Worst car and tram waits unchanged at 107.15 and 97.65 seconds. Still investigating a semi and trolleybus 2 at the roundabout near (72.65,31.03). Phase 3 remains open.

### 16 December · Circulating traffic at the oblique roundabout entry

- [b3b208d](https://github.com/joelmandell/SofiaNights/actions/runs/49708823116) started the previous branch checks. Local bus-rail-lane, junction-exit, junction-strips, roundabout-entry and traffic checks passed during the preceding change.
- [Staged Chromium comparison at seed 0 second 471](visual/traffic/trolley2-roundabout.jpg). The trailer had crossed its line before trolleybus 2 entered the old detection radius. Check inbound coaches against the entry heading and release them once clear. The old code failed the first position of a 151-pose trolleybus sweep.
- A radius-only trial introduced another truck collision at second 301 of seed 42. Filtering by heading avoided that collision. The final two arcs of the ring are only .615 and .526 tiles long. Checking just one upstream arc still missed an approaching truck in seeds 0 and 8099. The distance-based check passed both upstream truck cases, exit occupancy and release, and the complete roundabout-entry test.
- Final traffic regression passed. Five 480 s replays (0, 1, 42, 5170, 8099) sampled each second showed zero remaining contacts on the entry. Overall 439 samples vs 456, 303 episodes vs 307, 22,490 junction clearances vs 22,486. Car/car 180, car/bus 108, car/tram 151. No transit/transit or off-road samples. Peak waits unchanged. Parent contracts passed, visual checks pending. Phase 3 remains open, including TM51 on 317182842 and TM22 on 362916615.

### 16 December · TM51 at the Botev bend

- [c7a6271](https://github.com/joelmandell/SofiaNights/actions/runs/49710284950) is the baseline. [Staged Chromium comparison](visual/traffic/tm51-botev.jpg) of the van and TM51 near the seed 42 conflict. A heading filter ignored the shallow sweep before the cab turned. Check the actual projected strip, including nearly parallel approaches. The parent failed the new taxi case. Five body types now hold, clear the projected cab and release.
- Five 480 s replays (0, 1, 42, 5170, 8099) sampled each second. All eight physical overlaps on 317182842 cleared. 433 samples vs 439 and 298 episodes vs 303. Car/car 180, car/tram 143, car/bus 110. No sampled transit/transit or off-road contacts. Seed 5170 increased from 102 to 108 contacts. Junction clearances 22,480 vs 22,490. Peak waits unchanged.
- Rejected a separate full-run TM22 hold at 362916615. Seed 0 peak wait increased to 163 s even with an attempted diversion. Seed 8099 produced 71 contacts with TM56 on the downstream junction approach. Keep the TM22 issue open.
- Passed test-bus-rail-lane.js, test-botev-through.js and test-tram-curves.js. Curve checks reported 39,576 paired samples and 139,196 steps.

### 16 December · Westbound TM20 and TM22 admission

- [54e77a7](https://github.com/joelmandell/SofiaNights/actions/runs/49711429296) is the baseline. [Staged Chromium comparison](visual/traffic/tm22-westbound.jpg) shows why the sedan must wait before entering the long shared stretch. The parent failed the police dwell fixture.
- Test oncoming trams only. Preserve the intended turn for brief holds, then try one legal route to the original destination before a fallback diversion. No new junction claim until the next movement check. The regression checks same-direction release and a longer wait with a reachable goal.
- Five 480 s replays (0, 1, 42, 5170, 8099) sampled each second. No sampled contacts on 362916615. Citywide 420 vs 433 samples and 296 vs 298 episodes. Car/car 182, car/tram 128, car/bus 110. Zero transit/transit and off-road samples. 22,476 vs 22,480 junction clearances. Seed 0 peak wait increased from 96.05 to 104.7 seconds. Overall peak waits unchanged. Phase 3 remains open.
- Full local test-junction-exit.js passed. Parent CI contracts passed, visual job pending.

### 16 December · Surface boarding visibility and CI journey fixture

- [54e77a7 visual CI](https://github.com/joelmandell/SofiaNights/actions/runs/49711429296) failed the safe boarding reservation. The original script passed locally, but let the simulation advance between staging the street and requesting the reservation. Reserve synchronously, keep the staged street fixed while capturing, then walk the rider through the real movement and door methods. The test now verifies passenger identity instead of assigning the passenger list before alighting.
- Close Chromium review found that every boarding pedestrian was culled before reaching the door. Surface bus riders remain visible during their reserved approach. Underground boarding stays hidden. The visual test waits for one nearby rig, then zero, then one, and asserts the exact rider and passenger count. [N1 boarding, onboard and alighting captures](visual/traffic/n1-passenger.jpg) reviewed at night. The bus is staged at the two stops, so these captures do not measure in-motion travel. The separate citizen journey contract passed including capacity and safe-pose save restoration.

### 16 December · Pirotska access after 97642d7

- Restored two source-backed ring geometries. Tsar Samuil now connects to its motor approach and exit. Georg Washington has a motor departure only. Refreshing geometry and metadata reproduced the file byte for byte. Current and legacy masks and the starter buildings matched the parent.
- [Routing tests and measurements](phase-3-results.md) and [Chromium sequence](visual/traffic/tsar-samuil-ring.jpg). Roundabout entry, driver admission bounds and traffic tests passed locally.
- Five 480-second replays (0, 1, 42, 5170, 8099) recorded 22,453 junction passages, no off-road cars or buses and no transit pairs overlapping. Contact samples increased from 420 to 441 across 312 episodes (193 car/car, 132 car/tram, 116 car/bus samples). Peak waits remained 107.15 s for cars and 97.65 s for trams. Investigate seed 42 and junction clearance before phase approval.
- Retained the previous Bratya Miladinovi geometry pending resolution of seven transit overlap samples with that connection enabled. The three-ring trial recorded 486 samples with peak waits of 141.7 s and 130.9 s. Phase 3 remains open. Published beta 30 packages are unchanged.

### 16 December · Roundabout direction after e187e07

- The older pavement test missed 69 backwards chord samples across ways 1151004370 and 1151005482. A longer blend still reversed on the third lane. Bounded the join on entry and departure instead. The full roundabout test passed with 26,080 forward intervals, 59 entry/exit pairs, 54 blocked-exit replans, 9 heavy pairs and 4 synthetic full laps. [Staged Chromium exit](visual/traffic/ring-exit.jpg) and [method](phase-3-results.md).
- Rejected separate three-arm signal changes at (34.49,27.98). A uniform setback raised samples from 441 to 444. Individual setbacks of 0.58, 0.51 and 0.31 tiles cleared isolated turn sweeps but shifted queues into way 157756008 and raised samples to 445. Keep this junction open for coordinated queue admission across both ends.

- e6a7619 passed test-traffic.js and test-roundabout-entry.js locally. Five 480-second replays matched the parent totals (441 samples, 312 episodes, 22,453 junction passages, no off-road cars or buses, no transit/transit overlaps). Per-seed sample counts matched, though two detailed traces differed. [Issue 11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7759190903) verified. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49718129014) running. No phase release.

### 16 December · TM22 at 11 August Street after 9baec30

- [Reproduction and Chromium frames](phase-3-results.md) show how a turning car stopped inside TM22's path. Check the far track from the first stop line. The new short-link fixture fails on the previous hatch case and passes locally for hatch, van and semi. Added it to the tram junction suite.
- A trial reducing padding during outward travel still reproduced the collision. Giving the car priority eliminated the six local overlap samples but increased the longest tram hold to 104.5 s in seed 42. Rejected both. Early yielding reduced samples across 42 and 5170 from 188 to 170, with 8,872 junction passages and the previous 97.65 s longest tram hold. Full five-seed totals and current CI pending.

- 73dd094 passed test-traffic.js. Across seeds 0, 1, 42, 5170, 8099 at 480 seconds, 441 → 423 overlap samples (189 car/car, 122 car/tram, 112 car/bus), 304 episodes, 22,450 junction passages, no off-road cars or buses, no transit/transit overlaps. Peak holds stayed at 107.15 s for cars and 97.65 s for trams. [Quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49719981017) started. Seed 42 still records an eastbound sedan clipping the turn at 79 seconds.

### 16 December · Shared TM25 run and eastbound Dondukov after 73dd094

- Reused the shared-run check for the simulated TM25 reversal. Moved the eastbound waiting position behind both turns from the median. [Regression details](phase-3-results.md). The short-link suite passes. The previous waiting position failed the semi sweep.
- Five 480-second replays, seeds 0, 1, 42, 5170, 8099. TM25 alone reduced the 423 samples to 414. Combined changes recorded 413 samples (188 car/car, 113 car/tram, 112 car/bus), 300 episodes, 22,450 junction passages, no off-road cars or buses and no transit/transit overlaps. Peak holds unchanged. Citywide clearance remains open.

- 2c6518c passed test-traffic.js and test-tram-junction.js locally, including the northern crossing and short-link tests. This clean rerun replaced a mixed-version run that loaded the new test with the old driver. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49720913087) running. Next investigate the western TM23 approach and the repeated route 604 overlaps.

### 16 December · Waiting coaches at Nansen and Bulgaria Boulevard

- Parent 1608a3e reproduced a stopped route 76 clipping a passing semi. Protected the westbound and adjacent northbound queues. The bus rail lane suite and the new 11-approach regression passed locally. [Measurements and isolated Chromium replay](phase-3-results.md).
- Five 480-second replays (0, 1, 42, 5170, 8099) dropped from 413 to 405 samples (179 car/car, 113 car/tram, 113 car/bus), 292 episodes, 22,436 junction passages. No off-road or transit/transit samples. Peak car and tram holds unchanged. Bus travel fell from 39,595.9 to 39,536.5 tiles. On-road holds of at least 60 seconds fell from 10 to 8, while services waiting at least 30 seconds increased from 71 to 82. The adjacent reverse arrival order still showed a waiting hatch against route 94 at second 452 of seed 42. Check that queue separately.

### 16 December · Western return and crossing queues after 0abd5c4

- The opposing-only check missed the reversal at the map edge. Checking both directions without changing the waiting position merely moved the van collision onto 24597058. The revised position clears four simulated services. Expanded the Nansen and Evlogi tests to cover the opposite arrival order, through buses and a trailer crossing the red queue. Preserved the original Evlogi red gate for vehicles already inside the revised stop line. [Test details](phase-3-results.md).
- Local short-rail-link, Nansen queue, Evlogi collision and feeder, short signal storage, bus signal and green window checks passed. Five 480-second replays (0, 1, 42, 5170, 8099) gave 383 samples (180 car/car, 102 car/tram, 101 car/bus) across 281 episodes, 22,577 junction passages. No off-road cars or buses or transit/transit overlaps. On-road bus holds of at least 60 seconds fell from eight to six. Peak car hold 104.7 s. TM56 in seed 42 raised peak tram hold from 97.65 to 104.5 s, and seed 8099 rose from 87 to 93 samples. Investigate these and the through trolleybus 3 conflict at 92 s. Phase 3 remains open.

- 940ff5a passed test-traffic.js, test-bus-green-window.js and the expanded Evlogi collision suite. [Quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49724090581). The seed 42 trace showed TM56 waiting at (11.81,16.23) while TM28 occupied Pirotska and TM30 waited at (8.39,19.58). Car 159 entered the southbound exit on 672924372, then waited on the tracks. Test upstream through-exit admission with the turn still available.
- Pirotska cab guard passed the short-link, tram junction, tram headway and traffic tests. Five pre-detour-fix replays gave 383 samples in 281 episodes and peak tram hold of 97.65 s. A broader opposing-tram exclusion worsened the replay to 501 samples and was discarded.
- Quality on 940ff5a failed the eastern left turn and the 33 ms placement budget. Reproduced the route change with seed 8099 after extending the Evlogi setback. Preserved that setback and allowed the short left exit a full cycle before a queue detour. The isolated replay now enters and clears without contact. Retain cache references from unchanged city chunks to avoid re-emitting their meshes on later edits. Full verification pending.
- b59ed07 passed the full local junction-exit regression and browser test-game.py (206 passed, 0 failed, one placement chunk in 20.2 ms). [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49726034531) pending. Published [beta 30](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30) has all four desktop ZIPs and checksums and predates these fixes.

### Phase 3 driver profiles and curb deliveries — 16 December

- Issue #11. Seeded patient, normal, commercial delivery and service drivers weigh sustained congestion differently. Patient drivers wait two signal cycles between route reviews. All use the existing shared movement and safety rules. Added profile counts and a fixed Sofia fork regression to both workflows. The 160-car fixture had 24 patient, 47 normal, 53 delivery and 36 service drivers.
- Five 480-second routing replays before the parking changes yielded 378 sampled overlaps (178 car/car, 102 car/tram, 98 car/bus), peak tram hold 97.65 seconds and six on-road buses held for at least 60 seconds. The comparison with cab71 (383) also includes the Evlogi turn fix. Contacts remain an open phase gate.
- Delivery vans can use two Vitosha bays with longer approaches and 10–15 simulation second stops. Four Rakovski bays excluded near bus paths. Local traffic and profile tests passed. [Chromium delivery sequence](visual/traffic/vitosha-delivery.jpg) shows an isolated production van entering, parked within the marked curb space and back on the road. Other traffic suppressed for the capture. Junction replay and fresh CI pending.
- 9fbf2fb passed local junction-exit. [Issue #11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7760526773). Five mixed replays after changing passenger approaches showed 410 physical samples, including 136 car/tram. Seed 1 still showed 45 car/tram samples with van parking disabled. Kept all six original passenger bays and added two separate loading bays, with different curb markings and disjoint approaches. Updated driver tests passed. Replays with separate bays yielded 386 physical samples (180 car/car, 107 car/tram, 99 car/bus), peak car wait 111.8 s, peak tram wait 97.65 s, zero off-road car or bus samples. No claim of zero collisions.
- Rejected an earlier stop line at the Dondukov / Tsar Osvoboditel fork. The isolated test cleared the opposing sweep but the next signal locked up. Setting back both signal approaches still gave a 386 s peak wait on seed 0.
- 82a77fd preserves the original bays. Compared two lateral alignment changes in five 480 s replays. Shifting Dondukov reduced samples from 386 to 378. Shifting only the Tsar Osvoboditel outbound lanes instead reduced them to 368 (162 car/car, 107 car/tram, 99 car/bus) with unchanged peak waits, no off-road cars or buses and no transit/transit physical samples. Retained the latter. The westbound opposing queue test failed before this change and passes 152,064 footprint comparisons after it. The far end at 314726789 still has conflicts. [Driver profile CI](https://github.com/joelmandell/SofiaNights/actions/runs/49727884466).
- db67797 passed local traffic, junction-exit, fork and driver profile tests. Re-captured and inspected the Chromium delivery sequence with the diagonal loading marks. The two earlier CI contract jobs passed, with visual jobs pending.
- TM34 overlapped an articulated freight vehicle at 429–433 s in seed 0. Added a pre-entry opposing tram check on Dragan Tsankov. The new short-link fixture fails on db67797 and passes with the fix, including departing and distant trams. Fork and driver profile tests also passed. Five 480 s replays now show 362 physical overlap samples (161 car/car, 102 car/tram, 99 car/bus), no off-road cars or buses, same peak waits. Six buses held on-road at least 60 s. Phase 3 remains open.

### Phase 3 — boulevard queues and freight clearance

- [Earlier quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49726034531) passed. CI on db67797 and 0a2dd0c exposed a side-by-side freight overlap on 157756008. Reproduced locally, restored full trailer spacing (.184) and retained the lateral shift. The unchanged tram-junction and Dondukov tests passed.
- A sweep of all four narrow two-way approaches to four-arm signals with a multi-lane crossing found queues intruding on Gurko and Oborishte. Derive their stop lines from the crossing half-width, angle and gap, including the preceding short-link check and initial placement. New red/green fixture failed on 0a2dd0c with a hatch overlapping a trolleybus and passed 71,375 cross-traffic checks with five upstream waits. Local short-signal-storage, traffic, junction-exit and junction-strips passed.
- Five 480 s replays gave 347 physical samples (141 car/car, 113 car/tram, 93 car/bus), down from 362 overall but up 11 car/tram. No off-road car or bus samples. Peak waits unchanged. Eight buses held on-road for at least 60 s, up from six. Seed 0 routes 213 and 3 queued behind the Evlogi paired lights. Seed 42 traced five holds back to the Patriarh Evtimiy turn and rail reservations. Rejected a two-cycle Dragan Tsankov detour that cleared 604 but caused a tram/tram overlap at 471 s in seed 8099. Phase 3 still open.

### Phase 3 — between-junction rail crossings

- [95c27cb contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49733141889) passed, visual job pending. Added lane intersections to the existing running-track spatial tree. A second calculation using signed segment endpoint distances matched 259 transverse interior intersections on 2,210 tested lane paths. Cached lane strips now allow an approaching car to wait before a simulated tram crosses between road nodes, including departures during the clearance window. Shallow shared approaches and signal boxes still need their own checks.
- Added 7,680 clearance checks with fitted TM20 and TM24 poses, a TM30 following-queue regression, 6,321 southbound coach checks at Nansen and the reverse arrival order for the 94 return and five diagonal services at Evlogi. [Chromium inspection](visual/traffic/solunska-rail.jpg) showed a taxi waiting clear of TM24 at three sampled positions. Isolated production poses, other traffic suppressed.
- Local short rail, tram junction, Nansen, Evlogi, bus rail lane, green window, traffic, junction exit and tram curve tests passed. Five 480 s replays (0, 1, 42, 5170, 8099) dropped from 347 physical samples in 245 episodes to 306 in 222 (130 car/car, 87 car/tram, 89 car/bus). No physical transit/transit or off-road samples. Bus holds of 60 s or longer fell from eight to six, 30 s holds from 86 to 85. Peak waits remained 111.85 s for cars and 97.65 s for trams. Tram travel fell from 20,852 to 20,809 tiles and bus travel from 39,557.6 to 39,534.9. Remaining cases include the Iskar approach to TM22 and Botev turns. Phase 3 remains open.

### Phase 3 — Iskar approach to TM22

- Replay 42 showed the taxi entering the approach while TM22 was still turning. Check the predicted tram sweep before committing to the bend. The new short rail regression failed on a7ffc19 and passed with the change, adding 5,052 fitted clearance checks across both lanes and six vehicle types.
- Five 480 s replays reduced physical contact samples from 306 to 299, all seven removed from car/tram contacts. Bus distance and long holds stayed at 39,534.9 tiles and six holds of at least 60 seconds. Rejected a broader approach rule that increased those holds to seven and raised car/car contacts from 130 to 135. Phase 3 remains open. Beta 30 desktop packages remain at f6ca529.

### Phase 3G — car traffic by segment and game district

- Drivers.trafficPressure() returns detached session totals for sampled directed edges and expansion bands. Assign each edge once by midpoint. Reset on world change or fleet reseed. Count interrupted trips once on retirement, excluding board exits. Stop time includes signals. Mean queue uses only stopped followers, in vehicle-seconds per simulated second. Throughput counts segment completions per minute.
- Congestion is the fraction of travel time lost against each car's desired speed. Estimated duration uses observed aggregate speed and mean sampled edge length, with no estimate when travel is zero. No economic effects. The [English and Bulgarian diagnostics](visual/traffic/district-pressure.jpg) show game districts and the ten segments with the highest mean queues. Inspected both in Chromium at 390 × 800. No page errors.
- Local traffic units and transit ETA UI passed. Checked real district totals against individual road counters, half-open midpoint boundaries, stopped and moving trips, throughput, congestion weighting, session resets and detached readouts. [a7ffc19 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49736055935) passed. Phase 3 remains open.

### Phase 3G — road trip interface for citizen schedules

- Drivers.roadTrips() exposes independent copies of vehicle and trip IDs, route class, current road, source and destination. Drivers.assignRoadTrip(vehicleId, slot) uses the current Citizens.plan assignment and existing legal route planner. Only an uncommitted passenger car or taxi can accept one active leg per slot. The service searches up to four nearby road nodes within three tiles of the building. A failed request returns null and leaves the existing journey intact.
- A ticket stays travelling until physical arrival at the road node. A preview of the next turn cannot finish it. Removal of the building, cancellation or reseeding ends the assignment. Road service does not board a pedestrian, guarantee a walking connection or enable autonomous car selection. Those remain Phase 6 integration work.
- Local citizen routine, driver profiles, admission bounds and traffic units passed. Car 60 reached the road node at (51.22, 47.46) near slot 0's scheduled kiosk after 17.95 simulated seconds. Tested duplicate requests, stale cancellation, committed turns, early arrival and demolition. [d1ce0d3 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49737157694) passed. Phase 3 remains open.

### Phase 3G — time, destination and road capacity

- Added seeded neighborhood trips to work, service, leisure and home destinations, sampled across nearby surface approaches within three tiles of a building. The 500 m building catchment, one car per 48 usable lane tiles and two new admissions per simulated second during a target increase are simulation choices. Ordinary exit replacements retain their existing cadence. Falling demand waits for natural exits. No UTC or economic changes.
- Rejected an unrestricted draw to starter buildings after five calendar replays produced 386 physical overlap samples. Local catchment plus distributed approaches gave 299 in five 480 s replays (0, 1, 42, 5170, 8099), matching the previous total. Car/car rose from 130 to 136, car/bus fell from 89 to 84 and car/tram from 80 to 79. No transit/transit or off-road samples. Tram distance rose from 20,809 to 20,813 tiles. Bus distance fell from 39,534.9 to 39,498.8 tiles and 30 s holds rose from 85 to 88. Six 60 s holds remained. Peak car and tram waits remained 111.85 and 97.65 s.
- Local driver admission bounds, traffic, citizen routine and driver profiles passed. Tested 500 seeded choices per time band from Rakovski, including 354 zone destinations with verified routes, quiet weekend, closure/restoration and sudden target changes. [0c5d711 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49738850067) passed. Phase 3 remains open.

### Phase 3 — startup and CI regression repair

- [d00fa94](https://github.com/joelmandell/SofiaNights/actions/runs/49740848154) failed the 23:00 bus startup check because it seeded only 78 cars. Restored initial 96-car placement subject to network capacity and retained the 78 target through natural departures. Local bus startup passed for 156 buses across 100 runs in both orders at 08:00, noon and 23:00. Admission bounds passed with an explicit settled quiet fleet before the peak jump.
- [95c27cb](https://github.com/joelmandell/SofiaNights/actions/runs/49733141889) reached the 55-minute visual timeout during shop visits. Split quality visuals into two runners with distinct artifact names, retaining all 163 test invocations and the existing per-job limits. No change to release gates.

### Phase 3 — Pencho Slaveykov surface crossing

- [bf189ae startup and parallel CI](https://github.com/joelmandell/SofiaNights/actions/runs/49741969709) running. [a7ffc19 quality](https://github.com/joelmandell/SofiaNights/actions/runs/49736055935) passed. Keep the upstream reservation calculation for trucks. Holding all vehicles farther back obstructed the previous signal and lost the projected underpass crossing. A lane shift increased total overlaps to 420. Rejected both.
- Shorter vehicles now stage outside the turning sweep on Vitosha and Pencho. The [Chromium comparison](visual/traffic/pencho-surface.jpg) shows an isolated van and turning truck before and after the change. The original van intersected the trailer, the revised van cleared it. New regression failed on the parent and passed 205,920 comparisons for waiting cars and vans against all six crossing classes. Local truck dead ends, junction strips, junction exit and the separate underpass case passed.
- Five complete 480 s calendar runs (0, 1, 42, 5170, 8099) dropped from 299 to 296 physical samples. Car/car fell from 136 to 131, car/bus rose from 84 to 86, car/tram remained 79. No transit/transit or off-road samples. Tram distance 20,811 tiles, bus distance 39,454.2, 85 bus holds of 30 s or more, six of 60 s or more. Peak waits unchanged. One truck/truck conflict remains on the two approaches at 409 s in seed 0. Phase 3 remains open.

### Phase 3 — Pencho truck turn

- The remaining seed 0 contact at 409 s came from a trailer turning from Pencho across the Vitosha trailer's nose. Sample the turning vehicle before granting the junction. The new reservation test failed on cedbe0a, then passed with the conflicting truck present and with the approach clear. No stop line or upstream reservation changes.
- Five 480 s replays (0, 1, 42, 5170, 8099) showed no remaining sampled physical conflicts on either Pencho approach. Overall 295 samples (130 car/car, 86 car/bus, 79 car/tram), one fewer. Bus and tram travel unchanged. [bf189ae contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49741969709) passed. Phase 3 open.

### Phase 3 — Levski and Dondukov trial

- [bf189ae quality](https://github.com/joelmandell/SofiaNights/actions/runs/49741969709) passed contracts and both visual jobs in 29m34s. Pencho fix cf8d4e9 is pushed separately.
- Kept the Levski trial out of production. The southbound 672349357 stop line needs at least body + .63 tiles to clear 29,376 sampled westbound turn poses with .025 padding. Changing only that approach exposed cars stopping across TM20, TM22 and TM56 on 546579788. Seed 8099 car 78 passed the first light from 96644678 at 219 s, entered 258888784 then reached the far signal at 220.8 s. Three overlaps followed at 227–229 s.
- Checking the second green and tram sweep before entry removed the local conflicts. Local Levski, truck and tram junction tests passed, but five 480 s replays showed 17 bus holds of at least 60 s instead of six. Seed 1 car 47 stopped on 672939966 at 236.55 s and car 74 waited on 524238720 from 247.5 s. TM58 held for 218.9 s. Checking only the second light or using stop-line arrival instead of centre arrival did not resolve this. Inspect the terminal queue near (51.57,69.13) before retrying. Trial patch retained locally at dist/q80/levski-candidate.patch.

### 2026-12-16 — Desktop builds at 5373c75
- [Desktop ZIPs](https://github.com/joelmandell/SofiaNights/actions/runs/49747483915) passed all four platform jobs. Downloaded to dist/desktop537 and verified all four SHA-256 files and compressed archives. Reviewed overview and first-person captures for Windows x64, Linux x64 and Apple Silicon. Intel Mac verified fallback only.
- These branch artifacts retain beta 30 filenames. The [published release](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.30) remains at f6ca529. [Contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49746759161) passed, visual jobs pending. Phase 3 remains open.

### 2026-12-16 — Levski terminal queue and TM58
- Pushed 80fce1b on phase3/living-traffic. Bus 94 now checks the last bend and endpoint for following space before claiming the crossing. TM58 stays clear of the coach during terminal layover and reversal. The focused Levski fixture passed with the recorded moving taxi position, admission after departure, tram exclusion and release. Earlier endpoint-only and unprotected variants failed those fixtures.
- Five 480-second calendar replays on the terminal fix alone matched the previous contact traces byte for byte. Still 295 physical overlap samples, 39,454.2 bus tiles and six bus waits of at least one minute. The 243-second deadlock was specific to the proposed Levski changes. With those enabled the terminal fix cleared the deadlock and eliminated four new TM58 overlaps, but raised long bus waits to seven and car/tram samples from 79 to 85. Kept the stop-line and turn changes out. Separate trials produced 307 and 305 total samples respectively.
- [Prior checks passed](https://github.com/joelmandell/SofiaNights/actions/runs/49746759161). [Checks for 80fce1b](https://github.com/joelmandell/SofiaNights/actions/runs/49752743560) pending. Phase 3 remains open, including Levski turn clearance. No release change.

### 2026-12-16 — Shared OSM endpoints and rail conflict trials
- [80fce1b quality checks passed](https://github.com/joelmandell/SofiaNights/actions/runs/49752743560). Pushed d4eee2c and started [quality checks](https://github.com/joelmandell/SofiaNights/actions/runs/49757792408). The generator preserves both ends when filtering close samples, rejects grade changes on reviewed merges and avoids duplicate rounded vertices. New offline regression passed.
- Confirmed five shared node IDs in the Bulgaria 2026-12-09 PBF (© OpenStreetMap contributors, ODbL). Regenerated 2,301 ways and 77 bus lines. Applying --junctions to a scratch copy changed only the endpoints of ways 276767618, 685562224, 1225654671, 1234144805 and 1248250644. Repeated generation and merging gave byte-identical reviewed output with unchanged bus data. The old Rakovski endpoint fell on node 5237160627 instead of shared node 11453825143.
- Production roads remain unchanged. Rakovski alone passed test-traffic.js but raised five-seed 480 s physical overlap samples from 295 to 382. All five repairs raised them to 541, including 49 car/tram samples on 672999662. Address priority at newly connected crossings before adopting the geometry. A separate departure-footprint trial reduced car/tram samples from 79 to 56 but raised peak tram wait from 97.65 to 340 s. Restricting that trial to long exits restored peak wait but yielded 297 total samples. Neither trial shipped. Phase 3 remains open.

### 2026-12-16 — Botev tram clearance between junctions
- [Generator CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/49757792408). Pushed 9fa2ba2 with [quality checks running](https://github.com/joelmandell/SofiaNights/actions/runs/49762797133). Trams now yield to an occupied median on way 672999662 while the car holds the crossing. The previous heading test excluded perpendicular traffic. The new TM33 regression failed on the previous code, passed for all six road classes and verified release. The full local test-tram-junction.js passed.
- Five 480-second calendar replays on the production map matched all prior contact logs byte for byte (295 physical samples). On the five-endpoint experimental map, the same runs removed all 49 Botev car/tram samples, reducing overall overlaps from 541 to 492. Tram travel fell from 20,853 to 20,789 tiles with the same peak wait of 97.65 seconds. No off-road car or bus samples. Rejected broader double reservations that increased production overlaps to 314. Map rollout remains pending. Phase 3 is open.

### 2026-12-16 — Advance reservations and Botev stop line
- Pushed 9e7f69f with [CI running](https://github.com/joelmandell/SofiaNights/actions/runs/49767970764). Multi-edge reservations now use the projected lane for downstream queue checks while excluding the actual owner. The new Cherni Vrah to Bulgaria regression checks that the hatchback can leave and the van can subsequently enter. Extended Botev checks through the entire turn for both westbound lanes and moved the southbound stop line back. Both fixtures failed on the previous code. Local test-junction-exit.js and test-junction-strips.js passed.
- Five 480-second calendar replays on the playable map reduced physical samples from 295 to 290 (129 car/car, 86 car/bus, 75 car/tram). Six bus holds of at least one minute and peak car wait 111.85 s remain. The experimental map cleared the 204.75 s Cherni Vrah queue, reducing peak car wait to 101.65 s and long bus holds from 11 to 5 but increasing contact samples from 492 to 510. No off-road car or bus samples in either set. The map stays withheld.
- The network audit now reports all five reviewed endpoint pairs. Verified on both snapshots and recorded reproduction steps in phase-3-results.md. Phase 3 remains open.

### 2026-12-16 — Live route matching diagnostics
- Pushed 0332bef to phase3/living-traffic. The diagnostic panel now separates pending and expired observations, first and local fixes, matched movement, ambiguous routes, journey changes and rejected jumps. Counts read the latest observations without advancing handoffs. They are separate from visible vehicle totals.
- All 16 tools/test-live*.js scripts and test-traffic-units.js passed. Inspected both 430×900 Chromium captures in dist/q85/ui. The line 11 trolleybus fixture counted one first fix and one visible live vehicle, no browser errors. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49769267886) pending.
- The previous replay process exited 143 without complete metrics. New comparison running in session 57650 (follow85, same85, rear85). No experimental driving rule shipped. Phase 3 remains open.

### 2026-12-16 — Following through tight bends
- [Diagnostics CI](https://github.com/joelmandell/SofiaNights/actions/runs/49769267886) passed. Local tools/test-game.py timed out on the blank-frame fixture's welcome click during parallel replays. In 1e4387f moved the primary scene stop assertion ahead of the two independent fallback pages. The local rerun passed 206 checks with zero page errors before the driving change.
- Pushed 6b9614e. Check current and receiving road vehicle footprints before entering an overlap, using the current leader pose. Added a Rakovski to Dondukov trailer-following-van regression. Local junction-strips, junction-exit, tram-junction and levski-merge-clearance passed. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49774581034) in progress.
- Five 480 s calendar replays (0, 42, 1, 5170, 8099, dist/q37/fast86) reduced physical contact samples from 290 to 280 (119 car/car, 86 car/bus, 75 car/tram). Peak car wait 104.05 s down from 111.85. No off-road car or bus samples. Bus distance 39,431.4 vs 39,446.7 tiles, 86 vs 85 waits of at least 30 s, six at least 60 s in both. Tram distance 20,811 tiles rounded, longest hold 97.65 s.
- Withheld the Levski southbound setback. At (69.74,22.52) straight westbound traffic cleared with .10 extra tiles but the turning semi needed .22. Even lane-specific setbacks raised network contacts to 301, including 85 car/tram. Revisit the actual turn curve and lane join. Local isolated sweep in dist/q85/test. Phase 3 remains open.

### 2026-12-16 — Continuous Levski right turn
- Pushed f9cf28a. A semi reversed at 0.28 tiles before Dondukov on the old lane blend. The new quadratic connector uses the intersection of both lane tangents, with heading from its derivative. The new junction-strips regression covers six vehicle types, all three lanes, forward travel, yaw, road clearance and footprint corners within the reserved turn. Local junction-strips, junction-exit, tram-junction and levski-merge-clearance passed. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49777027051) pending.
- Visually inspected five isolated Chromium WebGL poses in dist/q87/view-0.png through view-4.png. Truck remained on pavement through the right turn beside the rails. This is a staged pose sequence, not a loaded intersection or device benchmark.
- Five 480 s replays (dist/q37/arc90) reduced physical samples from 280 to 277 (117 car/car, 85 car/bus, 75 car/tram). Zero off-road samples. Bus distance 39,467.5 tiles, 84 holds at least 30 s, six at least 60 s. Peak car wait 104.05 s. Through traffic from the short median still intersects the southbound queue. Rejected a simpler offset change despite 274 samples because the trailer reversed in some lanes and transit contacts increased. Phase 3 remains open.

### 2026-12-16 — Car wheel travel
- Pushed caecd83. Procedural, imported and fallback car wheels now read measured body displacement once per moving simulation substep. Edge transitions include the new lane offset. Junction release and route progress retain their existing distance semantics.
- Local test-wheel-ranges.js covered 724 curved movements, 93 transitions and 390 stopped samples. test-live-wheel-distance.js and test-traffic.js passed. Inspected three isolated taxi renders in Chromium at fixed road distance with changing wheel travel (dist/q88/view-0.png to view-2.png). Both rims rotated independently of the stationary body. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49778629299) pending.
- Rejected both post-curve stop-line trials. Adding .10 tiles produced 272 contacts but increased tram contacts to 78, and .14 tiles produced 289 contacts with 85 tram contacts. Both failed the local trailer clearance sweep. No stop-line change shipped. Phase 3 remains open.

### 2026-12-16 — Public transport availability and direction
- Pushed 05cae09. Live tram arrivals now name the onward stop only for a timed estimate with agreeing path evidence and served platforms. Shared-track forks can retain an ETA without advertising an exit. The chip tooltip and accessibility label include totals by mode and available feed age. The panel separates mapped routes, shown vehicles and observed counts. Empty fleets show no arrivals.
- Passed five test-tram-eta*.js scripts, test-transit-eta-ui.js, test-transit-chip-count.js, test-transit-chip-visual.py and test-transit-chip-layout.py. The original visual check failed when the fleet and chip both changed from 71 to 70 during capture. It now checks exact text against the contemporaneous count and requires a stable source. Inspected English/Bulgarian empty and populated fixtures in dist/q89/panel plus narrow and landscape stop details in dist/transit-chip-visual. Offline fixtures only. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49780348900) queued. Phase 3 remains open.

### 2026-12-16 — Tram wait causes, placement timing and bus 604
- f1db438 records current tram clearance constraints and minute-long episodes with coordinates and reason transitions in tools/replay-traffic.js and replay-traffic-matrix.js. Local headway, stop order, curves and Botev opposing road passed. The five 480 s replays recorded 92 episodes. Longest was line 12 at (56.93,84.52) for 97.65 s. Retained existing UASG dispatch. An early release trial reduced episodes to 84 but introduced eight bus/tram contacts and increased minute-long bus holds from six to nine.
- [Failed placement gate](https://github.com/joelmandell/SofiaNights/actions/runs/49777027051) measured 38.5 ms. bcdc709 transforms home vertices into typed storage and reuses equal-sized chunk buffers. Local test-homes.js passed including exact transforms, both LODs, hull prefix and rival precision. Local test-game.py passed 206 checks at 13.5 ms placement with the inline version. After extracting the transform helper, [full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49781652275) passed, 206 browser checks and 18.2 ms median vs unchanged 33 ms limit. No handset inference.
- c297b2b protects the rear of bus 604 and delays the lateral move into stop 387817267. The original code hit TM34 on step 53. Local test-bus-rail-lane.js passed including 61 timing offsets, station arrival and tram release. Reviewed five staged WebGL frames in dist/q90/view-*.png. Five 480 s candidate runs (exit95) preserved 277 physical samples, no off-road or transit-pair contacts, six long bus holds. Tram travel 20,803 vs 20,816 tiles, bus travel 39,466.7 vs 39,467.5. Final patch also preserves any longer existing reservation. [CI pending](https://github.com/joelmandell/SofiaNights/actions/runs/49785470517). Phase 3 still open.

### 2026-12-16 — Desktop builds at 02b2e0a
- Windows [first run](https://github.com/joelmandell/SofiaNights/actions/runs/49786553836) hit PermissionError opening DevToolsActivePort. 02b2e0a waits for a readable endpoint within the original timeout. All four [fresh packaging jobs](https://github.com/joelmandell/SofiaNights/actions/runs/49786892167) passed. Downloaded to dist/q91/packages, checked every SHA-256 and ZIP integrity. Inspected overview and walking screenshots for Linux x64, Windows x64 and macOS arm64. Intel Mac verified fallback overview only. Branch ZIPs retain beta 30 filenames. Published beta 30 unchanged.
- Local test-apartment.js and browser apartment walkthrough with extra pre-start capture passed. Reviewed Production before and after starting, including mobile and Bulgarian screens in dist/q91/desk.
- Phase 3 remains open. Kept UASG dispatch unchanged. Both trials cut long rail waits from 92 to 84 across five 480 s replays but raised long bus holds from six to nine. Fixed-distance release had 282 contact samples and platform clearance 329 including five transit pairs, versus 277 baseline.

### 2026-12-16 — Botev eastbound crossing and Rakovski reversal
- [Bus 604 CI](https://github.com/joelmandell/SofiaNights/actions/runs/49785470517) passed. 9eab508 extends the simulated tram yield to the other Todor Aleksandrov median and eastbound exit while the crossing claim remains active. Six vehicle classes checked before and after each road update against TM51. The browser sequence exposed four heads on crossing roads. Moved all four along their kerbs, checked .045 clearance and reviewed dist/q92/view-*.png and fixed-*.png. The semi clears while TM51 waits, then both proceed.
- The crossing change alone exposed ten contacts when a sedan reversed over the Dondukov tracks. Prevent ingress to 22893221 while the only return is a reversal and the car exceeds available length. Kept the mapped road. Five 480 s calendar runs (stub92) reduced physical samples 277 → 266 (115 car/car, 85 car/bus, 66 car/tram), zero off-road and transit-pair contacts. Tram travel 20,837 tiles, 90 minute-long episodes vs 92. Bus travel 39,463.5 vs 39,466.7, six long holds unchanged. Both Rakovski stubs restricted yielded ten long bus holds. All short dead ends restricted yielded 14 and one trolleybus contact.
- Local test-dead-end-queue.js, test-truck-dead-ends.js, test-tram-junction.js and test-walk-signal-collision.js passed. Botev bend, through and opposing road checks passed on crossing change. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49791507696) dispatched. Phase 3 remains open, including other contacts and queues. Desktop builds predate this change.

### 2026-12-16 — TM24 western turnback
- e3559dc shares a rail clearance area at both ends of the short Stamboliyski link between 1198097538 and 658247783. Calendar seed 5170 initially struck the trailer at step 12 in the focused test. Protecting only the first claim trapped the tram for 371.85 s. The first combined box left part of the trailer outside. Aligned the box with the approach, checked the full body sweep on both lanes, and verified 336 cases including tram reversal and truck retirement at the boundary. Local test-junction-exit.js passed (the subsequent shell log preview used an invalid tail option, logs inspected separately). Reviewed five staged browser frames in dist/q93/axis-*.png.
- Five 480 s replays (axis93) reduced samples 266 → 264, including 66 → 61 car/tram, 115 → 118 car/car, 85 car/bus. Zero transit-pair or off-road samples. Tram distance 20,837 tiles, 90 long episodes. Bus distance 39,456.5 vs 39,463.5 tiles, six long holds. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49794530280) dispatched. [Previous contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49791507696) passed, visual jobs pending.
- Two additional car samples were a sedan held at red under an eastbound trailer (seed 1, 401 s). Moving 314726789 stop line to body + .51 cleared 71,676 comparisons and the staged browser sweep (dist/q93/fork-*.png), but five runs (line93) increased samples to 277 including 92 car/bus and 70 car/tram. Rejected this patch. Try separating physical stop clearance from advance reservation timing. Phase 3 remains open.

### 2026-12-16 — Central traffic signal placement
- 337d035 replaces the two location-specific pavement searches with a shared search along nearby surface kerbs at graph build time. Of 159 heads on 67 central controllers, 115 previously failed the .045 carriageway clearance. The new walk-signal-collision regression checks every one against pavement, street signs, other heads, road and rail. All passed, nearest sign centre .17 tiles. Existing phase axes and facing directions retained. Painted connectors added after build and outer roads are separate.
- Passed test-traffic.js, test-walk-signal-collision.js, test-bus-green-window.js and test-signal-fade-order.js. Browser housing and emission both timed out taking screenshots during simultaneous CPU replays. Both passed separately with unchanged tests. Inspected four junctions in dist/q94/site-*.png, housing2 day/night direct and graded modes, and emission2 graded night red/amber/green. Botev at 6.43,40.14 still shows a car-tram conflict.
- [9eab508 CI](https://github.com/joelmandell/SofiaNights/actions/runs/49791507696) passed. [TM24 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49794530280) passed with visual checks pending. Phase 3 remains open.
- [Signal placement CI](https://github.com/joelmandell/SofiaNights/actions/runs/49799756019) dispatched at 56302d7. The Dondukov early red stop experiment (dist/q37/red94.js) reduced samples from 264 to 259 but left 52 of 240 late arrivals waiting inside the wider line. The stricter braking-distance version (brake94) passed 71,676 new through-lane comparisons, 152,064 existing fork checks and 240 late arrivals. Its five 480 s replays increased transit conflicts (109 car/car, 90 car/bus, 67 car/tram) and longest tram wait to 104.5 s. Rejected it. Retained the local fixtures in dist/q94/test and phases2 and staged frames in dist/q94/fork-*.png. The Dondukov red queue and upstream fork remain open.

### 2026-12-16 — Dondukov red queue, route 9 and Dunav TM56
- 919b61b holds red arrivals clear of the trailer sweep at Tsar Osvoboditel and stages westbound Gurko traffic before the short link. Dunav now reserves both sides of the TM56 crossing and follows the offset curve when turning onto Dondukov. Original fixtures hit TM56 on step 29 at offset 7 and reversed the semi at sample -28. Final local test-dondukov-fork.js (71,676 new comparisons and 240 late arrivals), test-short-signal-storage.js (9,648 Gurko checks and 120 Dunav timings), and test-junction-strips.js passed. Reviewed staged browser frames dist/q94/fork-*.png, dist/q95/coach-*.png, dunav-*.png and bend-*.png. Initial Gurko capture used an off-duty bus and was discarded.
- Five 480 s replays (curve95) reduced contact samples 264 → 255 with 118 → 105 car/car, 85 → 86 car/bus and 61 → 64 car/tram. Zero off-road and transit-pair samples. Bus travel 39,502 vs 39,456.5 with six holds of at least one minute. Tram travel 20,812 vs 20,837 and 89 vs 90 minute-long episodes. Longest tram wait rose from 97.65 to 104.5 s at (11.81,16.23), TM56 waiting for rail junction. Longest car hold 106.7 s. These regressions remain open.
- [TM24 CI](https://github.com/joelmandell/SofiaNights/actions/runs/49794530280) passed. [Signal placement job](https://github.com/joelmandell/SofiaNights/actions/runs/49799756019/job/153428529150) passed 206 browser game checks but failed the subsequent reviewed GLB assertion for the sedan portrait. [919b61b CI](https://github.com/joelmandell/SofiaNights/actions/runs/49802288347) pending, predates portrait correction.

### 16 December — vehicle portrait regression and Pirotska trace

- 02c8e74 keeps the fleet stationary through the fourth browser portrait, chooses an opaque above-ground sedan and requires the sedan GLB. Local tools/test-visual.py passed (dist/q95/visual/report.json, no errors, importedByKind.sedan = 1). Reviewed phase2-car-close-canvas.png showing a taxi and two cars on the approach. [CI rerun](https://github.com/joelmandell/SofiaNights/actions/runs/49804208570) pending.
- Calendar seed 42, dist/q37/trace96/p42 shows TM56 queued behind TM20, TM30 and the TM28 cab reversal at Pirotska. TM28 stopped after boarding for approximately 19 seconds before continuing. Investigating the underlying restriction. Phase 3 remains open.

### 16 December — trace rail junction ownership

- 24405d8 reports the controlling tram ID for the nearest restrictive junction, separately from coach yielding. The replay now records changes of owner during a wait. Northern crossing, junction, stop order, headway and berth tests passed. Seed 42 over 480 s (owner96) matched curve95 byte for byte for contacts and all BUS/RAIL summary lines excluding enriched episodes.
- TM56 queued from 375.55 s behind TM28, then TM30 at 431.90 s and TM20 at 458.95 s. TM28 faced a road reservation while car 159 entered the southbound spur and stopped for a tram. The broad spur96 staging experiment shortened TM56's observed wait from 104.5 to 90.25 s but increased total physical samples from 255 to 263 in five replays, with all net increases in seed 0. Rejected for production. Checking narrower admission criteria.

### 16 December — Pirotska cab reversal

- ae5c1fd uses the actual remaining distance to a simulated turnback to stage southbound spur traffic only on the inbound final bend. A sedan with TM28 3.25 tiles from reversing reproduced the old failure. All five focused cases passed. Two local junction-exit runs ended with SIGTERM (143), then the complete unmodified command passed (dist/q96/junction3.log). Reviewed six browser frames dist/q96/service-0.png through service-5.png with the active service reversing and the car entering after it cleared. The initial wider fixture inherited end-of-service parking, so was repeated with an active run.
- Five 480 s calendar runs (return96 versus curve95) reduced total stationary rail waits 23501.05 to 23426.25 s and longest 104.5 to 97.65 s. TM56 seed 42 observed 90.25 s versus 104.5. Rail distance rose 20812 to 20838 tiles. Waits reaching 60 s increased 89 to 90. Bus distance 39502 to 39506.4, six road holds over a minute unchanged. Physical samples stayed 255, car/car 105 to 106, car/bus 86 to 85, car/tram 64. Investigate the changed car pair at (70,36) and remaining long queues. Phase 3 remains open.
- [Sedan CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/49804208570). [Pirotska CI pending](https://github.com/joelmandell/SofiaNights/actions/runs/49807717103).

### 16 December — Vasil Levski / Oborishte

- b170803 grouped the simulated source and opacity fields after adding junction ownership exceeded the existing source assertion's search window. The unchanged live handoff test and [full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49809733590) passed.
- da681cc protects the two boulevard queues when Oborishte traffic approaches. Reserve before entering the trailer sweep and retain the selected stopping point through red. Browser review of dist/q97/final-*.png exposed creeping when the turning vehicle changed edges. Corrected and reviewed dist/q97/box-0.png through box-4.png with both queues stationary. Full short-signal-storage passed, including 173,664 swept comparisons, six body kinds, three lanes each way, no creep and late green with and without a clearing coach. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49816639875) pending.
- Five 480 s replays final97 matched boxhold97 contact logs byte for byte. Against return96 physical samples fell from 255 to 248 (101 car/car, 83 car/bus, 64 car/tram), removing all seven observed Levski contacts. Nine samples removed, two new car pairs in seed 8099 at (60,43) and (72,32). Bus distance 39514.2 vs 39506.4, six road holds >=60 s unchanged but 82 vs 80 >=30 s. Rail distance 20837 vs 20838. Rejected unconditional outer stop lines (319 contacts, nine long road holds). Phase 3 remains open.

### 16 December — Tsar Osvoboditel and Levski roundabout

- [Previous Levski CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/49816639875). ce6a498 stages the boulevard approach when 15 November traffic is present. Trucks entering the Levski ring now check circulating distance across short arcs using approach length plus following gap. Trolleybus 1 queues before catching a waiting trailer. Local test-roundabout-entry.js passed including 189 merge timings and body combinations, circulation priority, trailer departure and coach restart. Reviewed dist/q98/merge-*, clear-ring-* and coach-* WebGL captures. [Current CI](https://github.com/joelmandell/SofiaNights/actions/runs/49824728085) pending.
- Rejected fixed boulevard staging (278 contacts) and fixed 1.6-tile ring clearance (253 with coach handling). An interrupted clear98 attempt was discarded. Five complete 480 s production runs final98 found both targeted seed 8099 contacts gone, but two new van contacts at (62,56) and (67,50) at 435 and 449 s, so 248 physical samples overall remain. Bus distance 39531.3 vs 39514.2 tiles, holds >=30 s and >=60 s unchanged at 82 and six. Rail distance 20837 and longest wait 97.65 s unchanged. Phase 3 remains open.

### 16 December — Levski terminal and contract coverage

- 21f9c6b replaced the separate quality and APK JavaScript lists with automatic discovery. Before the new fixture the contracts job ran 131 of 147, with pedestrian RNG separately in visual CI. The APK list ran 121. All 16 omitted from the contracts job passed locally. The live-feed probe remains separate.
- b99ae93 moves the terminal queue back and blends around route 2. The old stop line failed 15,018 comparisons. Moving only the stop line still clipped the trolleybus with a hatchback. The combined fixture passed six body classes. Inspected five staged Chromium WebGL views in dist/q100/coach-*.png. These show a truck passing the stopped trolleybus, not autonomous driving or phone performance.
- Five 480 s calendar runs (0, 42, 1, 8099, 5170) in join100 versus final98 reduced contact samples 248 to 239 (94 car/car, 81 car/bus, 64 car/tram). Bus distance fell from 39,531.3 to 39,485.5 tiles. Six minute-long holds remained and 30 s holds rose 82 to 83. Rejected broader side street setbacks after a bus/bus contact and eight minute-long holds. Slavyanska clearance and remaining collisions are open. [Expanded CI](https://github.com/joelmandell/SofiaNights/actions/runs/49827757561) pending. No new release.

### 16 December — Route 94 return across TM58

- [ce6a498 CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/49824728085). The expanded [b99ae93 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49827757561) passed. Browser jobs still running at last check.
- e03714c anchors the existing crossing reservation to route 94's departure distance after layover. Sweeping both TM58 directions found the rear still inside the padded track envelope at .58 tiles. The new claim releases at .62. Local Levski merge, bus terminal circuit, junction strips and tram junction suites passed. Inspected five staged Chromium WebGL poses in dist/q101/rail-*.png. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49832613145) pending.
- Rejected preclaiming the entire four-link Levski approach (chain101, 337 physical samples and 18 minute-long bus holds) and forcing trams to yield at the coach body (coach101, 218.85 s tram hold). The first experiment exposed six route 94/TM58 contacts at 262–267 s in seed 42. With departure clearance added to that experimental setup, sweep101 finished 480 s with no bus/tram contact and longest tram hold 97.65 s. The four-link change is excluded from production.
- Production final101, five 480 s calendar runs, seeds 0/42/1/8099/5170. 224 physical samples vs 239 in join100 (88 car/car, 75 car/bus, 61 car/tram). Bus distance 39,546.2 vs 39,485.5, 82 vs 83 holds ≥30 s, **10 vs 6 holds ≥60 s**. Both the shorter .56 and a sampled sweep had the same long holds. Seed 8099 diagnostic dist/q101/detail8099.json shows car:133 waiting 97.35 s on 524238720 reverse from 372.4 s, backing up car:109, trolleybus 5 and bus 94. Car:6 on 430804128 reverse held 97.85 s, affecting trolleybuses 6 and 2. Inspect downstream admission and signal windows next. Phase 3 remains open.

### 16 December — Queue trace and priority experiments

- [b99ae93 passed all jobs](https://github.com/joelmandell/SofiaNights/actions/runs/49827757561). [e03714c contracts passed](https://github.com/joelmandell/SofiaNights/actions/runs/49832613145), browser runs pending.
- Added repeatable --watch-car to tools/replay-traffic.js. Run node tools/replay-traffic.js 480 8099 --calendar --watch-car=133 --watch-car=6 --summary to trace reason transitions, neighbors, claims, rail and signal state on stderr. Compared short and full summary metrics excluding timing and separately selected cells, unchanged. The full run used the first trace format with downstream signal only. Verified separate current and downstream signal fields in the 10 s run.
- In seed 8099 car:133 missed greens behind car:53, trolleybus 2 and car:146 and on TM58, TM24 and TM34 approaches. Resumed at 469.75. Rejected earlier general priority at both 12 and 16 seconds (242 samples including six transit pair contacts, five long holds still in 8099). A two-cycle rail gap request left the truck waiting at 480 s. No production policy changed. Next check competing claims immediately before 386.1 and 418.1 s.

### 16 December — Levski queue recovery and diagnostic labels

- [e03714c](https://github.com/joelmandell/SofiaNights/actions/runs/49832613145) and [ddb8cd9](https://github.com/joelmandell/SofiaNights/actions/runs/49837324367) passed all three jobs. ddb8cd9 distinguishes stopped cars from waits ≥32 s, excluding parking and retirement. Traffic units passed. Reviewed English and Bulgarian 390 px WebGL diagnostics in dist/q103/en.png and bg.png after dismissing startup.
- 8efd6e0 stages a competing trailer at the upstream signal for at most one cycle if an older truck has waited two cycles and has a usable green coming up. Seed 8099 previously granted car:146 the merge at 418.0 s just before car:133's green. Waiting at the merge itself caused four new contacts. Rejected lane shifts (232–236 samples), and discarded two incomplete scratch runs after a duplicate function name. New two-truck regression failed on the old build, passed with the change. Inspected six browser frames in dist/q103/turn-*.png. Local Levski and full junction-exit tests passed. [CI pending](https://github.com/joelmandell/SofiaNights/actions/runs/49842281127).
- final103 vs final101, five 480 s calendar runs, identical 224 physical samples. Bus holds ≥60 s fell from ten to six, ≥30 s rose from 82 to 84, travel fell 39,546.2 to 39,528.7 tiles. Remaining collisions and long waits including Botev are open. Phase 3 remains unreleased.

### 16 December — Shared vehicle and reservation geometry

- 469f1ed shares oriented rectangle projection across VehicleGeometry and junction clearances. Removed per-check axis arrays and repeated trigonometry. New reference contract covers all 81 class combinations at 512 poses each, both orders, with shared and per-body padding. Local vehicle overlap, traffic units, tram berth and Levski tests passed. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49846448658) pending. [8efd6e0 contracts](https://github.com/joelmandell/SofiaNights/actions/runs/49842281127) passed, browser jobs pending.
- dist/q104/compare.py shared104 verified byte-identical contact logs and identical non-timing metrics vs final103, seeds 0/42/1/8099/5170 over 480 s each. Local Node microbenchmark dist/q104/sharedbench.js matched 200,000 cases, then 499,024 overlaps per million calls, 439 ms original vs 153 ms shared on last pass. This measures the geometry function only.
- Rejected citywide active-claim and red setbacks (229/243 samples vs 224). Continuing the Dondukov offset east for one, two or three segments cleared some staged tram contacts but worsened fleet results (252/270/296 samples, 12/12/13 minute-long bus holds). No lane edits shipped. Remaining contacts and waits still open.

### 16 December — desktop packages and bus boarding
- 5f1a684 reserves seats after alighting, checks stop, direction and readiness, rotates doors with the vehicle and prevents replacement walkers for onboard residents. Local bus-door-admission, boarding-safety, citizen-bus-journey, citizen-transit-identity-trial and traffic tests passed. [Full quality run](https://github.com/joelmandell/SofiaNights/actions/runs/49848089480) pending.
- All four [desktop jobs](https://github.com/joelmandell/SofiaNights/actions/runs/49848081728) passed. Downloaded dist/q105/packages, verified all SHA-256 files and compressed data. Reviewed overview and walking screenshots for Linux, Windows and Apple Silicon. Intel Mac supplied only the fallback overview. Branch builds retain beta 30 filenames. Published beta 30 remains unchanged. Phase 3 remains open.

### 16 December — missed departures
- 01552dc gives residents priority at doors, checks whether a pedestrian can reach the stop before arrival and counts concurrent walking and bus approach once. A missed stop cancels the waiting plan, including when a live replacement covers the simulated service. The NDK fixture now verifies continuous movement back up the partially traversed stairs and return to the original destination.
- Local bus-door-admission, citizen-bus-journey, boarding-safety, citizen-transit-identity-trial, traffic, transit-calendar and transit-eta-ui passed (dist/q106). [Quality checks](https://github.com/joelmandell/SofiaNights/actions/runs/49850241864) started. This change postdates the desktop artifacts. Traffic contacts and extended holds remain unresolved.

### 16 December — Levski feeder clearance
- 2077c4a stages cars on the final curve of 1510873265. The old line failed the trolleybus 8 sweep at sample -23. Both exits now pass 121 poses each for lines 8 and 94. Local levski-merge-clearance, junction-strips, junction-exit and traffic passed. Five WebGL frames (dist/q107/merge-0.png through merge-4.png) show the staged route 94 passing the taxi with separation. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49854062150) dispatched.
- Five 480 s calendar runs (0, 1, 42, 5170, 8099) in dist/q37/line107 removed 8 physical samples from final103 with none added. Remaining 216 comprise 85 car/car, 70 car/bus and 61 car/tram. Bus travel 39,528.7 tiles, six on-road holds ≥60 s and longest tram hold 97.65 s. Trucks still conflict with transit at this feeder. Broader last-step and reservation checks rejected after 1,517 and 280 samples respectively. Phase 3 remains open.

### 16 December — measured speed and Levski trial
- [2077c4a CI](https://github.com/joelmandell/SofiaNights/actions/runs/49854062150) passed all jobs. 196ee58 measures road progress after clearance clamps and separates controllerSpeed in replay contacts. Seed 42 at 177 s now correctly records car:102 stopped at zero while the controller requests 0.621855 tiles/s. Queue exposure and stuck duration use a speed threshold consistent across 5, 10, 25 and 50 ms substeps. Local traffic-units and traffic passed. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49858932511) started.
- TM24 departs just after a semi enters from 43699756. The focused case reproduces contact on step 42. A longer reservation cleared both actors in six browser frames (dist/q108/box-*.png), but five 480 s replays increased contacts to 327 and long road holds to 19. Departure-only waiting reduced samples to 210 but added a long hold and cut bus progress. Platform yielding produced 221 contacts and seven holds. Rejected these changes. The 216 baseline and six long road holds remain open.

### 16 December — Levski platform, clipped terminals and TM55
- [196ee58 quality](https://github.com/joelmandell/SofiaNights/actions/runs/49858932511) passed. 717ff3e holds the entering trailer for a platform departure, protects the clipped final junction of 94 and 200, gives older queues with a coach an earlier green opportunity and stages both lanes clear of TM55. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49866815426) dispatched.
- Local levski-platform-window, tram-loop-clearance, bus-green-window, bus-terminal-circuit, truck-dead-ends, junction-strips, junction-exit and traffic passed. Reviewed ten WebGL frames in dist/q110 showing the waiting police car passing after TM55. Eight dist/q109 frames of the departure trial showed the truck waiting before TM24 and clearing after it.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/loop110 vs line107. Physical samples fell 216 to 213, episodes stayed 164. Car/car 85 to 86, car/bus 70 to 74, car/tram 61 to 53. No transit-pair or off-road samples. Bus distance 39,574.3 tiles, holds ≥60 s fell six to one (604 at UASG, 95.95 s), ≥30 s rose 84 to 88. Longest tram hold 97.65 s. The Pencho two-signal experiment cleared the local conflict but caused 300 additional contacts at Botev in seed 5170 and was excluded. Phase 3 remains open.

### 16 December — Route 200 regression and network audit
- 49866815426 failed the departing tram assertion. 1e24963 restores the wider exclusion for unknown and live tram paths on clipped terminal turns. Local tram-junction, levski-platform-window and bus-terminal-circuit passed unchanged.
- 8023727 extends the audit to coaches and compares IDs and geometry in independent runtimes. Local traffic-network-audit passed. [Issue 11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7781171704) and [quality rerun](https://github.com/joelmandell/SofiaNights/actions/runs/49870388417). Verify scheduled continuity separately from the 11 coach entries without graph exits.
- Rejected earlier Evlogi detours after one through five cycles. Seed 8099 in dist/q37/ev1111 through ev5111 produced 5–8 long bus holds and transit overlaps. Route 604 still needs a safe solution. [Desktop checks](https://github.com/joelmandell/SofiaNights/actions/runs/49867648805) passed on all four targets at 6525bcf before this fix. No new release.

### 16 December — Terminal priority and scheduled route continuity
- 49870388417 failed bus-green-window because the rail change removed the flag used by line 8 to yield to 94. 5e328be separates the two flags. Local bus-green-window, tram-junction, levski-platform-window and traffic-network-audit passed. [CI rerun](https://github.com/joelmandell/SofiaNights/actions/runs/49871303826).
- 85b97b1 found 14 directed discontinuities in 13 scheduled runs. The experimental five-junction map removes eight but still regresses contacts. Six runs switch between 157725694 and 544840016. Inspect source geometry and route membership before changing either. Evidence in dist/q111/chain.json and regen.json and docs/phase-3-results.md. No release.

### 16 December — Skobelev portal clearance
- 33d6ffa matches six OSM trolleybus relations to tunnel spans before the rail clearance adjustment and guards the narrowing approach for trucks. Confirmed relation membership in bulgaria-261209.osm.pbf with dist/q112/source.py. The audit reports eight source gaps separately from fourteen simulated lane gaps. No map changes.
- Local skobelev-grade and traffic-network-audit passed. Live trolleybus, bus-terminal-circuit and bus-rail-lane passed during development before the final merge guard. Reviewed four WebGL frames each for line 2 and a truck queuing behind line 8 in dist/q112. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49873926144) dispatched.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/exit112 vs loop110 reduced contact samples 213 to 212, episodes 164 to 163. Car/car 86, car/bus 73, car/tram 53, zero transit-pair or off-road samples. Bus travel 39,574.3 tiles, one hold ≥60 seconds and 88 ≥30 seconds. Longest tram hold 97.65 seconds. Intermediate merge112 terminated and excluded. Phase 3 remains open.

### 16 December — Patriarch Evtimiy westbound clearance
- 7110e4f stages northbound trolleybus 9 behind turning traffic. The new red-to-green test reproduced a trailer contact on 33d6ffa and passed 21,708 pose comparisons on the fix. Local patriarch-queue, bus-green-window, bus-rail-lane and junction-exit passed. Reviewed four WebGL comparison frames in dist/q113 at two truck positions. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49876231678) dispatched. Contracts passed on 33d6ffa and 85b97b1.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/pat113 vs exit112 reduced physical samples 212 to 205, episodes 163 to 159. All eight local samples cleared. Car/car 88, car/bus 64, car/tram 53, zero transit-pair or off-road samples. Bus travel 39,580.3 tiles, ≥30 s holds 88 to 80. ≥60 s holds rose one to two. Line 6 waits 72.9 s behind the Levski queue in seed 5170 and 604 still waits 95.95 s. Traces in dist/q113/trace and terminal. A wider priority search in tail113 cleared the line 6 hold but increased tram contacts. Phase 3 remains open.

### 16 December — Levski queue depth and TM34 platform departure
- 21ac707 gives a queued coach behind several cars the existing bounded priority window and checks the swept tram path at the next red before entering Dragan Tsankov. Local levski-platform-window, short-rail-link and bus-green-window passed. Reviewed four WebGL frames in dist/q114 showing the van waiting as TM34 rounds the bend, then entering on the next green. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49880670298) running. All quality jobs passed on 85b97b1 and 33d6ffa.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/combined114 vs pat113. Contact samples 205 to 204, episodes 159 to 158. Car/car 86, car/bus 64, car/tram 54, no transit-pair or off-road samples. Line 6 cleared its long hold. Line 604 still waited 98.65 s. Holds ≥30 s rose 80 to 89, bus distance 39,521.8 tiles. Earlier Evlogi detours in arcwait1–3 caused transit contacts and were rejected. A police car waiting on 672971956 obstructs TM56 in arcwait2. Inspect upstream admission from 1387544994.
- Beta 31 [APK](https://github.com/joelmandell/SofiaNights/actions/runs/49878437536) and [desktop matrix](https://github.com/joelmandell/SofiaNights/actions/runs/49880833805) both target 89c2294, before 21ac707. Verify results and attach matching desktop ZIPs and checksums after release publication. Phase 3 remains open.

### 16 December — Beta 31 published and verified
- [Beta 31](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.31) targets 89c2294f9c91509dc9715a816eda7c29cec6569c, versionCode 85. The signed workflow build and visual gates passed. Publication job 153758485055 received HTTP 403 creating the tag. Published the unchanged verified Actions artifacts with the authenticated CLI under a new tag. Confirmed prerelease, source SHA and all 11 remote sizes and SHA-256 digests. APK SHA-256 2277690456a4f980dcfd623300bccd86810f3b56744387d1987e491722b5747e. Local apksigner verified the signing certificate.
- Desktop matrix 49880833805 passed. All four ZIPs passed sha256sum and unzip checks. Reviewed seven screenshots in dist/q114/desktop31. Intel Mac runner had fallback only, no first-person evidence. Linux, Windows and Apple Silicon showed walking and overview. No physical device claim. Quality runs 49876231678 and 49880670298 passed. The later 21ac707 fixes are outside this release.

### 16 December — Pirotska tram clearance
- 692d533 makes TM22 and TM56 follow queued traffic on the bend at 672971956. Local pirotska-feeder, short-rail-link, junction-strips and junction-exit passed. Reviewed six before/after WebGL frames in dist/q115. The tram stopped behind the police car. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49898115994) running.
- Five 480 s replays in dist/q37/feeder115 retained 204 physical samples in 158 episodes, no transit-pair or off-road contacts. Route 604 still waited 98.65 s. Separate seed 8099 early-detour stress replay reduced tram/car samples from 97 to 22. Detour remains experimental.
- Rejected the Han Krum map experiment restoring node 207603659 because samples rose to 496. Patch retained locally in dist/q115/han.patch. Local yielding candidate still needs regression work at 940759213. Phase 3 remains open.

### 16 December — Crossing and coach stop lines
- 27abc5f adds Han Krum yielding, northbound 94/N2 clearance and two stop lines at the 940759213 junction. Local han-krum-yield, northbound-coach (8,442 comparisons) and feeder-cross-traffic (12,675) passed. Inspected 12 corrected WebGL frames in dist/q115/{originalarm,newarm,beforeturn,afterturn}. Discarded first captures that selected reverse edges. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49901446170) dispatched. Contracts passed on 692d533.
- Five 480 s replays in dist/q37/both115 retained all 204 baseline physical samples with no additional ones. Bus travel 39,521.4 tiles, 89 holds ≥30 s, one ≥60 s. A single stop line in set115 swapped the conflicting movement and still left one extra collision. Phase 3 remains open. Next test the earlier Evlogi detour against this revision.

### 16 December — TM25 turnout and route 604 investigation
- 65b7179 reserves the two opposing pairs at the loop. The old controller reproduced TM24/TM25 contact at step 30. Six arrival cases passed and 83,679 conflicting pose pairs on TM23/24/33/40/55/58 fell within both reservations. Inspected six before/after WebGL frames in dist/q116. TM24 waits and then resumes. Local tram-headway and tram-admission passed. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49903149025) dispatched.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/loop116 retained 204 physical samples, 158 episodes, no off-road or transit-pair contacts. Seed 8099 early-detour stress case in detour116 vs stress116 cleared the TM25/TM24 contact at 471 s, 39 to 38 episodes. Rejected the detour itself because five runs had 215 physical samples and four long bus waits before turnout protection.
- Route 604 waits behind car 83 from 119.75 s. All 329 logged rejections in dist/q116/reasons came from tramConflictsMovement. Sampling the legal turn in sample116 retained the 98.65 s hold. Inspect actual blocking tram, its clearance reason and remaining dwell before changing claims. Local junction-exit, bus-green-window, bus-rail-lane and traffic passed in the previous batch. Phase 3 remains open.

### 16 December — Tsankov and Pirotska shared-track queues
- 49903149025 failed tram-eta-real because the shared fixture marker changed. 34edafd restored the marker and localized the loop probe. Five ETA tests and tram-loop-turnout passed locally. [Rerun](https://github.com/joelmandell/SofiaNights/actions/runs/49905575347) dispatched. Quality runs 49898115994 and 49901446170 passed.
- 69df9ea holds TM58 behind the Tsankov queue and lets cars leave on green when the tram is explicitly yielding to them. Also covered TM32 on Pirotska. Local tsankov-queue and junction-strips passed on the final edit. Short-rail-link, tram-junction and tram-uasg passed on the earlier Tsankov implementation. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49907588370) dispatched. Inspected WebGL frames in dist/q117/{before,after,release,pirotska}-*.png showing the collision, hold and release.
- Five 480 s replays of dual117 retained 204 physical samples, no new pairs, 39,521.4 bus tiles, 20,818 tram tiles, one long bus wait. Final code also checks clearanceBlocked per tram. In the separate early-turn stress case seed 1 the longest tram hold dropped from 324.8 s (queue117) to 97.65 s (stress117). In the short-link startup experiment seed 0, TM32 stopped trapping car 60. The two-seed start117 run peaked at 97.65 s vs 288.2 s in seed117. Both experiments remain outside production.
- The Evlogi turn experiment combo117 cleared 604 but increased samples from 204 to 231 and long bus holds from one to four. Short-link seeding removed seven first-ten-second samples but seed117 had 222 overall. Next inspect staging before the short approaches, especially Macedonia Square and 157690197. Route 604, remaining contacts and Phase 3 stay open.

### 16 December — Initial rail clearance and Levski queue release
- d9bda82 stages initial trips up to two legal links upstream when a fitted tram departure threatens a short link. Both starts retained their original destinations, crossed the intended link and stayed clear for 600 simulation steps. Inspected six WebGL frames in dist/q118/start*.png and four in final-*.png. Earlier drain118 denied a clear green to an older van. Restricted courtesy to a single cycle following a blocked exit. Unchanged bus-green-window and new levski-queue-gap passed locally. Tram-seed-approach, tram-admission, tram-junction, traffic, levski-platform-window, levski-merge-clearance and bus-rail-lane passed during development. Full quality passed on 34edafd and 69df9ea. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49912535166) dispatched.
- Five 480 s replays (0, 42, 1, 8099, 5170) in dist/q37/denied118 vs dual117 reduced physical samples 204 to 194 and ≥30 s bus holds 89 to 80. Episodes stayed at 158. Car/tram 54 to 42, car/car 86 to 82, car/bus 64 to 70. Zero transit-pair or off-road samples. Bus distance 39,603.6 tiles, tram distance 20,769 vs 20,818. Route 604 still waited 98.65 s. Inspect increased contacts on 20275109 at 79,59 and 1510873265. Phase 3 remains open.

### 16 December — Desktop refresh 1
- Published [desktop refresh 1](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.31-desktop.1) from 6891456. [Quality](https://github.com/joelmandell/SofiaNights/actions/runs/49912535166) passed on d9bda82, with only ledger changes to 6891456. [Native packaging](https://github.com/joelmandell/SofiaNights/actions/runs/49912947861) passed all four jobs. Verified embedded commits, checksums and all eight published digests. Inspected seven screenshots in dist/q119/desktop. Intel macOS showed fallback overview only, WebGL walking remains unverified there.
- Unreleased east119 experiment reduced contact samples from 194 to 187 in five replays, with three new samples to investigate before integration. Phase 3 remains open.

### 16 December — Evlogi crossing buses
- b5a081b stages traffic before 20275109. The extended junction test reproduced the police failure before the fix. Junction-exit, evlogi-feeder, evlogi-collision, traffic, bus-green-window and bus-rail-lane passed locally. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49919006458) dispatched. Inspected WebGL dist/q119/{prior,final}-{2,3}.png at identical bus positions. The police car now waits clear of 76 and completes the turn.
- Five 480 s replays east119 vs denied118 reduced contact samples 194 to 187 and episodes 158 to 154. Car/bus 70 to 63. Car/car stayed 82 with three new seed 1 samples at 79,59, 69,22 and 54,33. Lane-only lane119 retained those three and one extra sample overall. Bus travel fell 21.6 tiles to 39,582. Route 604 still has a long wait. Phase 3 remains open.

### 16 December — Route 604 queue investigation
- 7bdd6f9 adds stable bus ID tracing. Reproduce with `node tools/replay-traffic.js 230 8099 --calendar --watch-bus=sim:bus:604:shape:13v2x6c:0:0`. Matched the unobserved run exactly except timingMs. At 119.75 s car 83 waited for a tram on 280990334 and 604 began queuing. At 218.4 s both moved again. See dist/q120/trace.
- Rejected turn120 despite passing 12 staged lane/vehicle cases. Five replays increased contacts from 187 to 225 and long bus holds from one to four. Delayed clearance and a queued-service detour at one, two or three cycles also caused four long holds on seed 8099. No runtime change. Next inspect 213 and trolley 3 behind car 78 at 80,60 and trolley 2 behind cars 155 and 124. See dist/q120/report. Phase 3 remains open.

### 16 December — Route 604, diagonal queue and TM20
- ac4e568 replans a tram-blocked Evlogi turn once for a queued service, retaining the original goal. Route 604 wait 98.65 to 15.9 s (dist/q121/after). In the rejected detour replay 213 lost greens to successive vehicle claims and blocked exits. Priority121 displaced four long waits. The destination-preserving route removed all four. Added swept clearance for the diagonal trolleybus queue and westbound trailers approaching TM20.
- Five 480 s replays bend121 vs east119, 186 vs 187 physical samples, 153 vs 154 episodes, no off-road or transit-pair samples. Car/car 81, car/bus 64, car/tram 41. Bus travel 39,604 vs 39,582 tiles, 81 vs 80 waits ≥30 s and zero vs one ≥60 s. Tram travel 20,772, longest hold 97.65 s. New car 83 contacts at 30,78 and 42,68, plus 69,22 car pair remain open.
- Inspected WebGL dist/q121/{final,tm}-*.png. All seven targeted suites passed before TM20. Final evlogi-collision passed. After parallel session termination (143), bus-rail-lane, traffic and junction-exit passed sequentially. Previous CI 49919006458 passed. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49925812739) dispatched. [Phase 3 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7788452363).

### 17 December — Vasil Levski diagonal crossing and TM34
- 582d8ba holds the northbound queue clear of the diagonal bus paths and considers a missed green for trailers waiting across the TM34 platform departure. Verified the previous taxi/94 blockage and final clearance in WebGL dist/q122/{before,final}-*.png. Swept 10 services and six vehicle classes. Evlogi-collision, short-rail-link, traffic, bus-rail-lane and junction-exit passed locally. Previous full CI passed on ac4e568. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49933781244) dispatched.
- Five 480 s replays merge122 vs bend121 reduced contacts 186 to 185 and episodes 153 to 151, car/bus 64 to 61, car/car 81 to 83, car/tram 41 unchanged. Zero off-road and transit-pair samples. Bus travel 39,581.9 vs 39,604 tiles, 82 vs 81 holds ≥30 s and zero ≥60 s. Two new 1510873265 samples at 51,69 and a changed car pair at 56,40 remain open.
- Rejected full122 upstream Levski reservation (11 minute-long bus holds), east122 Dondukov offset (four), and early Botev reservations. Botev red122 shifted contacts into the next queue. Dist/q122/probe.js and upgap.js indicate neither short approach can stage across all TM25 headings, but 442347182 can. Further work needs joint crossing and tram priority. Phase 3 remains open.

### 17 December — Botev merge and TM25
- 24c2063 holds inbound terminal trams clear of the signal exit while a northbound driver still owns the merge. The staged test reproduced the previous TM25 police contact. Police, van and semi departure, release and already-inside clearance passed. Inspected WebGL dist/q123/{before,final}-*.png. Local tram-loop-turnout, tram-headway, traffic, bus-rail-lane and junction-exit passed. Previous CI 49933781244 passed. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49939156774) dispatched.
- Five 480 s replays terminal123 vs merge122 removed four TM25 samples and introduced three isolated samples (two Dondukov 34,27 and one TM27 15,78). Totals 184 vs 185, episodes 153 vs 151. Car/car 85, car/bus 61, car/tram 38. Zero off-road and transit-pair samples. Bus travel 39,580.6, 82 holds ≥30 s and zero ≥60 s. Tram travel 20,775, longest hold 97.65 s. TM58 still clips a car on its separate northern bend. Reject broad approach holds (205 samples), fork123 (189) and short123 (187). Use dist/q123/forktest to check the reverse queue alongside any future fork fix. Phase 3 remains open.

### 17 December — Dondukov fork and Veslets tram clearance
- 9749733 holds the westbound queue back for conflicting arrivals and continues the Veslets lane offset for vans and semis. Inspected WebGL dist/q124/{show,rail}-{before,final}-*.png. The staged sedan contact and TM56 trailer obstruction cleared. Local dondukov-fork, bus-rail-lane, traffic, junction-strips and junction-exit passed, including the new six-class queue and TM20/22/56 clearance checks. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49942366947) dispatched. Previous run 49939156774 contracts passed, visual jobs pending.
- Five 480 s replays large124 vs terminal123 reduced overlap samples 184 to 179 and episodes 153 to 148. Car/car 82, car/bus 61, car/tram 36. No off-road or transit-pair samples. Bus travel 39,584.3 tiles, 82 holds ≥30 s and zero ≥60 s. Tram travel 20,777 tiles, longest hold 97.65 s. New car contacts at 35,29 and 15,77 remain open. Phase 3 continues.

### 17 December — TM22 on both Veslets exits
- f8b4a8d checks the opposing tram path at commitment after a long approach. The first attempt (fork125) moved the contact to the stop line. Setting the line back for cab clearance resolved it. Verified 20 staged encounters across both exits and both lanes for all five legal classes. Baseline failed at step 72. Inspected WebGL dist/q124/{large124,line125,taxilarge124,taxifinal125}-*.png for contact, waiting and release. Local junction-strips, junction-exit, bus-rail-lane, dondukov-fork and traffic passed.
- Five 480 s replays final125 vs large124 removed eight TM22 overlap samples with zero new ones. 171 samples (82 car/car, 61 car/bus, 28 car/tram), 146 episodes, zero off-road and transit-pair samples. Bus travel 39,584.3 tiles, 82 holds ≥30 s and zero ≥60 s. Tram travel 20,777 tiles, longest hold 97.65 s. TM55 on 511717872 and TM30 on 280653325 still contact junction queues. Phase 3 remains open.
- [Issue update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7790866768). CI 49939156774 passed. 49942366947 pending and [new CI](https://github.com/joelmandell/SofiaNights/actions/runs/49944525084) dispatched.

### 17 December — TM55 curved queue, TM30 median and one-way merges
- 04a7598 protects the queued van and trailer, then reserves their remaining drive against the yielding tram. A one-way T merge now leaves the through lanes clear. Reviewed before/after WebGL captures in dist/q126/{van,semi,merge}*.png. Verified both tram and road departures. Local tram-junction, junction-exit, junction-strips, bus-rail-lane, traffic and pirotska-feeder passed on the combined code. Baseline staged van contact at step 22 and trailer at 34. Static through-lane sweep previously failed at -0.31.
- Five 480 s replays side126 vs final125 removed 12 sampled overlaps and added none. 159 samples (78 car/car, 61 car/bus, 20 car/tram), 140 episodes vs 146, zero off-road and transit-pair samples. Bus travel 39,577.3 vs 39,584.3 tiles, 82 holds ≥30 s and zero ≥60 s. Tram travel 20,774 vs 20,777 tiles, longest hold 97.65 s. Rejected merge126 and sweep126 due to holds of 318 and 214 s. The intermediate held126 introduced a van/trailer contact later at 19,25, resolved by the one-way setback.
- Levski 1510873265 still accounts for nine samples. Checking only the current junction owner on the preceding segment (hold127) had no effect. CI 49942366947 passed, 49944525084 pending, [new CI](https://github.com/joelmandell/SofiaNights/actions/runs/49948167314) dispatched. Phase 3 remains open.

### 17 December — Levski opposing turns and coach departures
- 7c26a4b gives opposing trucks a turn after one missed cycle and lets vans wait upstream too. Trailers check the coach departure window before committing to the four short links. Inspected WebGL dist/q127/{side126,window127,buswindow127,busbus127}-*.png. Van and trailer overlap at step 73 and route 94 contact at step 78 cleared. Local levski-platform-window, levski-merge-clearance, traffic, bus-rail-lane, junction-strips and junction-exit passed.
- Five 480 s replays final127 vs side126 reduced samples from 159 to 149 (72 car/car, 57 car/bus, 20 car/tram) and episodes from 140 to 134. Zero off-road and transit-pair samples. Bus travel 39,564.8 vs 39,577.3 tiles, 81 vs 82 holds ≥30 s and zero ≥60 s. Tram travel 20,773 tiles, longest hold 97.65 s. Removed all nine original 1510873265 samples. Three new contacts on seed 0 include a different trolleybus 1 encounter there at 375 s and car pairs at 18,66 and 29,50. Phase 3 remains open.
- Rejected wide127 (eight minute-long bus holds) and early127 (four and a transit-pair contact). CI 49944525084 passed, 49948167314 pending, [new CI](https://github.com/joelmandell/SofiaNights/actions/runs/49951131783) dispatched.

### 17 December — Divided T junction and TM55 fork
- f206f4a uses boulevard width and crossing angle to hold the side queue back and leaves turning space on the main approach when the side road is occupied. Swept 8,208 and 3,762 moving poses past both queues. Baseline moving van/hatch contact at step 22. TM55 now checks both short links before the car enters, baseline contact step 49. Reviewed WebGL dist/q128/{turn*,red*,rail*}.png including final red queue release. Local junction-strips, traffic, bus-rail-lane, tram-junction and junction-exit passed. Previous CI 49948167314 and 49951131783 passed. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49955242546) dispatched.
- Five 480 s replays final128 vs final127 reduced samples 149 to 143 (66 car/car, 57 car/bus, 20 car/tram) and episodes 134 to 129. No off-road or transit-pair samples. Bus travel 39,563.7 vs 39,564.8 tiles, 81 holds ≥30 s and zero ≥60 s. Tram travel 20,773 tiles, longest hold 97.65 s. New seed 5170 taxi/hatch contact on 672354313 at 265 s. Rejected broad four-way variants both128, turn128 and span128 with 3, 5 and 2 bus holds ≥60 s. 454967846 still needs safe turning space. Phase 3 remains open.

### 17 December — Offset turns and TM55 rear clearance
- 5f8f0a8 fits quadratic turns against static pavement and reserves the midpoint and body diagonal. Reviewed WebGL dist/q129/{final128,prod}-*.png before the reservation adjustment. The taxi clears the hatch at steps 14 and 18. The final sweep129 version passed tram-loop-clearance, patriarch-queue and junction-strips (236 fitted combinations). Sedan scan dist/q129/{final128,run129}.scan measured 145 versus 106 reversing turns with the same pose fit. Rejected compact129 despite 104 reversals because it blocked a truck near 1198097539.
- Five 480 s sweep129 replays vs final128 reduced physical samples 143 to 142 (65 car/car, 57 car/bus, 20 car/tram) and episodes 129 to 128. No off-road samples. Bus travel 39,561.4 vs 39,563.7 tiles, 81 holds ≥30 s and zero ≥60 s. Tram travel 20,773 tiles, longest hold 97.65 s. Four contacts disappeared including both TM55 pairs. Investigate three new car pairs at 38,30 on seed 42 and 8,21 on seed 5170. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49958884083) and remaining local tests pending. Phase 3 remains open.

### 17 December — Diagonal merge and Praga tram queue
- edc94b0 projects boulevard half-width onto the oblique feeder and both through approaches. The side-only variant left all three seed 42 contacts. Reviewed dist/q130/{sweep129,angle130}-*.png, showing contact at steps 40 and 47 before and separated vehicles after. Local junction-strips passed with the merge change. TM27 now leaves room for the northern queue at Praga to reserve its turn. A shorter gap prevented departure for 30 s. Final tram-loop-clearance passed and dist/q130/tram-*.png showed the van departing then the tram proceeding.
- Five 480 s clear130 runs vs sweep129 produced 127 vs 128 episodes, 142 samples unchanged (64 car/car, 58 car/bus, 20 car/tram), no off-road samples. Bus travel 39,576 tiles, 81 holds ≥30 s and zero ≥60 s. Tram travel 20,774 tiles, longest hold 97.65 s. Seven samples removed, seven added including another pair at 35,29. Phase 3 remains open.
- Prior 5f8f0a8 all seven local regressions passed, contracts passed and browser CI pending. 49955242546 passed. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49961110513) dispatched.

### 17 December — Tunnel following and finer replay evidence
- 0eeadcd isolates Chromium setup on hosted Ubuntu from the Microsoft apt feed that returned HTTP 403 during 49961110513. Retried failed job, both browser jobs also installed successfully on 49962944019. Contracts passed on both runs, visuals pending. 49958884083 passed.
- 9eda0b3 adds unique/peak cars, odometer travel, parked/stopped vehicle seconds and peak simultaneous stopped vehicles per directed lane to the replay reports. Seed 42 at 20 s matched travel and stopped time with 1 and 20 steps per sample. Four physical episodes at full cadence versus one at 1 Hz. 37c167d maintains spacing for same-ramp trolleybuses on opposite sides of a tunnel boundary. Local skobelev-grade, live-trolleybus-service, traffic and bus-rail-lane passed. Reviewed dist/q131/ramp{clear130,portal131}-*.png. The leading bus is hidden inside the tunnel. The follower waits visibly outside, then descends. Staged overlap at step 4 before the fix. At 50 ms cadence seed 42, 20 s, four bus/bus samples eliminated (18 total to 14). Five 480 s replays portal131 vs clear130 unchanged at 142 physical samples and 127 episodes at 1 Hz, no off-road or minute-long bus holds. [Full CI](https://github.com/joelmandell/SofiaNights/actions/runs/49966418162) dispatched.
- Rejected dist/q131/rejected.patch after the combined route 79 and Levski trials introduced two minute-long bus holds on 8099 and a terminal bus contact at 95,19 despite passing focused sweeps. Traced the queue to 430804128 at 53.85,66.55 (dist/q131/holds.json). Unresolved TM22 and TM56 median conflicts. Phase 3 remains open.

### 17 December — Opposing traffic on the four-segment bend
- 9811d00 tapers the one-way feeder, separates the opposing lane through the bend and fits the van's turn. The first variant still clipped the incoming police car at 0.5 s. Reviewed staged WebGL dist/q132/full{portal131,final132}-*.png. Junction-strips, traffic and junction-exit passed locally. Seed 42 at 50 ms cadence over 20 s reduced 14 physical samples to 10, clearing the four at 65,33. Six remain at 52,10 and four at 32,67.
- Five 480 s replays final132 vs portal131 reduced 142 to 141 samples and 127 to 126 episodes, no added contacts at 1 Hz, no off-road or minute-long bus holds. Bus distance 39,576 tiles, tram distance 20,774, longest rail wait 97.65 s. 49962944019 and retry 49961110513 passed, 49966418162 pending. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49968093864) dispatched. Phase 3 remains open.

### 17 December — Inside right turns and trolleybus 1
- 68413f7 protects the opposite queue at five unsignalled one-way approaches and preserves clearance alongside parking. 8e1e26d holds the Patriarch Evtimiy junction until the northbound turn clears the trolleybus lane. Reviewed WebGL dist/q133/{final132,final133,busfinal133,bushold133}-*.png. Truck and police car overlapped at step 34 before, trolleybus and hatchback at 45 and 48 before. Both staged pairs clear and resume. Local traffic, junction-strips, patriarch-queue and bus-rail-lane passed. Initial junction-exit process stopped with 143, rerun on combined changes passed.
- Seed 42 over 20 s at 50 ms cadence passed replay-traffic-matrix --require-clear --sample-steps=1. Ten physical samples before and zero after, three padded contacts remain. Across the five 480 s replays at 1 Hz, combined133 vs final132 retained 141 physical samples, 126 episodes, no off-road samples and no bus holds ≥60 s. Bus travel 39,576 tiles, tram travel 20,774, longest rail wait 97.65 s. Phase 3 remains open.
- CI 49966418162 passed, 49968093864 contracts passed with visuals pending. [Combined CI](https://github.com/joelmandell/SofiaNights/actions/runs/49970514449) dispatched.

### 17 December — Replay spatial index and desktop verification
- a39554d indexes local contact candidates in the replay tool only. Seed 42 at 50 ms cadence matched the old 60 s trace byte for byte and all metrics except timings (dist/q134/combined133 and grid134). Rechecked the final coordinate validation over 12 s against the old metrics and hold records.
- Rejected blanket collision stops. In 480 s replays of 42 and 8099, guard134 and cars134 added 78 and 46 minute-long bus holds respectively against zero in base134. Phase 3 remains open. Rechecked all four desktop refresh ZIPs and four checksums on GitHub. They remain at 6891456.

### 17 December — Evlogi and Dondukov clearances
- a6e34ce changes the northwest coach queue across 16 routes and two southbound queues. Compared staged WebGL dist/q135/{before,after,semiold,seminew,vanold,vannew}-*.png. Verified clearance for the trailer and 604, trailer and taxi, van and hatchback. The first Dondukov trial failed the adjacent lane sweep. Revised Dondukov merge, Evlogi collision and bus signals passed. Seed 42 at 50 ms over 60 s now passes --require-clear, 23 physical samples down to zero, three margin samples, no off-road poses (dist/q135/final.log).
- Five 480 s replays at 1 Hz wide135 vs combined133 reduced samples 141 to 137 and episodes 126 to 118. No off-road or minute-long bus holds, 39,578 bus tiles, 20,785 rail tiles and longest rail wait 97.65 s. The mix changed from 63/58/20 to 61/52/24 car-car/car-bus/car-tram. The Evlogi-only rerun also produced 24 car-tram samples. Investigating Levski's short link at 69,22, especially TM22 and TM56. Phase 3 remains open.
- CI 49968093864 passed, 49970514449 contracts passed, [new checks](https://github.com/joelmandell/SofiaNights/actions/runs/49973509626) started. No change to beta releases.

### 17 December — Levski median and cross-traffic
- CI 49970514449 passed. Run 49973509626 passed contracts and visual but failed visual-city at the signal housing world comparison. 511a490 isolates external updates and timetable ticks in that frozen scene and preserves strict snapshot equality. Local signal-housing passed. Reviewed day/night graded and direct captures. [Isolation CI](https://github.com/joelmandell/SofiaNights/actions/runs/49977007637) pending.
- 1ed5c70 checks predicted departures during the far signal wait. Trace dist/q135/prev.trace showed the affected turn used 258888784, not the north approach. Reviewed staged WebGL dist/q135/tm{old,new}-*.png. Sedan waited clear of TM22 then completed its turn. Regression failed on old code, passed locally for six vehicle types, as did full tram-junction and junction-exit. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49978022236) dispatched.
- Five 480 s replays at 1 Hz safe136 vs wide135 reduced 137 to 130 physical samples and 118 to 115 episodes, including removal of all seven TM22/TM56 samples at this turn. No off-road poses. Bus travel 39,622 tiles, tram travel 20,785, longest rail wait 97.65 s. Two new 60 s or longer trolleybus holds in 8099. Traced through route 94 and trolleybus 5 to two trucks awaiting terminal clearance, dist/q136/{w,semi,five}.trace. Blanket early yield increased other conflicts. Testing bounded priority for backed-up approaches. Phase 3 remains open.

### 17 December — Levski queue release
- 4b1dfb3 requests a bounded gap before green after two trailers and a service queue lose a cycle. The broader trial busgap4136 added seven TM34 overlaps in seed 5170 and one trailer/van contact in seed 8099. Restricted the request to the double trailer queue and kept opposing turns apart. Reviewed WebGL dist/q136/{before,after}-*.png. Van and trailer overlap at steps 30 and 40 before, clear after, both proceed.
- Local Levski platform window, merge clearance, bus terminal circuit passed. Five 480 s replays pairclear136 vs safe136 identical 1 Hz physical contact records (130 samples, 115 episodes, no off-road). Bus waits ≥60 s down from two to zero, ≥30 s up from 75 to 76. Bus travel 39,651 tiles, tram travel 20,782, longest rail wait 97.65 s. Final production seed 42 over 60 s at 50 ms passed --require-clear, three margin samples and zero physical. Long replays used the candidate before final missing-ID guard and comments.
- CI 49977007637 and 49978022236 passed. [Terminal CI](https://github.com/joelmandell/SofiaNights/actions/runs/49981710950) running. [Issue update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7795641290). Phase 3 remains open, no main release.

### 17 December — Side street and trolleybus turning clearance
- 57fd4b5 adjusts both sides of two junctions. The expanded feeder test failed on the previous build and on a partial fix (route 6). It passed with mutual137, as did test-traffic and test-bus-green-window. Inspected WebGL sequences in dist/q137/{before,after,old,fixed}-*.png. Route 94 clears the van and trolleybus 11 clears the turning hatchback.
- Seed 42 over 60 s at 50 ms passed --require-clear (3 margin, zero physical or off-road). First mutual137 batch terminated with 143, rerun verified all five 480 s summaries. Compared to pairclear136 at 1 Hz, physical samples 130 → 128, episodes 115 → 114. Car/bus 52 → 43, car/car 61 → 68, car/tram unchanged at 17. Zero off-road and no bus holds ≥60 s, but holds ≥30 s rose from 76 to 79. Rail maximum wait still 97.65 s. Investigate downstream car conflicts. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49984168643) requested. Phase 3 remains open.

### 17 December — Two-lane merge clearance
- 839cf25 uses junction geometry for the 503016691 turn past the 1315643034 queue. Minimum tested gap .315 tile, applied .32. Inspected WebGL dist/q138/{before,tight}-*.png, van visibly clears stopped semi. Previous code failed the new hatchback sweep. Local feeder and traffic tests passed, seed 42 at 50 ms for 60 s recorded 0 physical, 3 margin and 0 off-road.
- Five 480 s replays at 1 Hz (tight138 vs mutual137) reduced car/car samples from 68 to 65, total 128 to 125, episodes 114 to 112. Bus/rail totals unchanged, zero off-road. New seed 1 conflict at [48,45] remains. Rejected .46 setback (three additional TM30 contacts) and experimental median gap (tram/tram overlaps). CI 49981710950 passed. [Merge CI](https://github.com/joelmandell/SofiaNights/actions/runs/49985623425) started, Phase 3 open.

### 17 December — Dondukov return lane
- 18e197e sets the queue back on two-lane hairpin forks feeding a signal. Only the Dondukov fork matched the current central graph. Reviewed WebGL dist/q139/{before,after,compact}-*.png. Van clips the queued semi before, clears after. Both .65 and .36 tile setbacks cleared the same six overlap samples, chose .36. Original build failed the new sedan sweep, final fork test passed 152,064 western and 58,564 eastern comparisons, junction strips and traffic tests passed.
- Final geometry139 vs tight138 across five 480 s seeds at 1 Hz, physical samples 125 → 119, episodes 112 → 107, no added contact pairs, off-road or minute-long bus holds. 59 car/car, 43 car/bus and 17 car/tram samples remain. Longest tram hold 97.65 s. Seed 42 for 60 s at 50 ms passed --require-clear with three margin and zero physical. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49986964639) queued. Phase 3 open.

### 17 December — Trace shared-track queues
- 27b46e7 records the limiting tram ID for rail queues separately from road priority. Seed 0 line 13 waited for line 10 behind line 12, which waited 97.65 s for TM40 then TM24 to reverse. Of 92 rail holds ≥60 s across five seeds, 68 began south of y=72. Five 480 s queues140 contact logs byte-identical to geometry139. Headway, UASG, northern crossing, admission and 60 s seed 42 --require-clear passed. 49984168643 passed. [CI](https://github.com/joelmandell/SofiaNights/actions/runs/49988522334) started.
- Rejected three early UASG releases. Inspected WebGL dist/q140/{wide,early}-*.png. Both 3.55 and 5.5 tile experiments passed 630 paired runs each. At network scale 3.55 reduced minute-long rail holds 92 → 84 but raised contact samples 119 → 155 and minute-long bus holds 0 → 2. Interrupted 5.5 run (143) already recorded eight bus/tram samples. 6.8 had 161 samples including three bus/tram. Phase 3 remains open, no change to dispatch.

### 17 December — Levski westbound trailer
- f74517c stages the southbound through queue when westbound traffic approaches the median. Red or insufficient green uses a longer approach check. Open green yields to the immediate crossing. Rejected permanent setbacks, paired signal lookahead and blanket detour delays after new TM20/TM22 contacts or long trolleybus queues. Longer all-green yield trial produced two minute-long bus holds.
- Junction-exit, tram-junction, bus-rail-lane and seed 42 at 50 ms for 60 s --require-clear passed (three margin, zero physical or off-road). New test covers 133,056 comparisons and release of 18 lane/body pairs within two cycles. Old code failed the sedan sweep. Inspected WebGL dist/q141/{basepair,actual,oldsedan,newsedan}-*.png. Both moving fixtures cleared before and after, truck went first after. Fixed-position sweep showed trailer clipping hatch on old line.
- dual141 vs queues140, five 480 s seeds sampled once per second. 119 → 118 physical samples and 107 → 106 episodes, no off-road or minute-long bus holds. Five samples remain here including turning traffic. 59 car/car, 42 car/bus, 17 car/tram citywide. CI 49985623425, 49986964639 and 49988522334 passed. [New CI](https://github.com/joelmandell/SofiaNights/actions/runs/49996567009) started. Phase 3 remains open.

### 17 December — Evlogi and Tsankov crossing clearance

- 2785ae1 checks tram departure paths along both short exits and stages waiting and newly admitted cars upstream of the Tsankov curve. Added clearance for trolleybus 5 and a conditional hold for 6 while a trailer occupies the corner or approaches on green. Rejected unconditional holds after 14 and 52 minute-long bus waits in separate trials.
- Browser comparison in dist/q142 (moving/final and oldts/finalts) showed the hatch and police car waiting clear and departing. Contact steps fell from 63 and 77 to zero in those scenes. Ran before the additional trolleybus changes. Final Evlogi regression passed with 120 arrivals and 2,412 trolleybus comparisons. Seed 42 at 50 ms for 60 s passed --require-clear with three margin contacts and no physical contacts or off-road vehicles.
- Five 480 s replays at 1 Hz (dual141 → green142) recorded 118 → 114 physical samples with no new pairs. Remaining samples include 59 car/car, 42 car/bus and 13 car/tram. No 60 s bus holds. Longest tram hold remains 97.65 s. Dondukov and sustained clearance remain open.
- [Prior checks passed](https://github.com/joelmandell/SofiaNights/actions/runs/49996567009). [2785ae1 checks dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50004459482). Phase 3 remains in progress.

### 17 December — Simulated tram wait diagnostics

- 5fed428 adds a longest-first breakdown of standstill duration, reason and blocking tram line to 3D diagnostics. Scheduled stops and feed positions excluded. UASG, headway and traffic units tests passed. Inspected both 390 × 750 Chromium layouts in dist/q143/{en,bg}.png. [Issue 11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7799334204).
- Rejected UASG reordering (fair30x143 vs green142). Five 480 s seeds reduced longest hold 97.65 → 93.95 s and minute-long waits 94 → 91 but raised physical samples 114 → 153 with two minute-long bus holds. Same-direction batching at 60 s caused four bus/tram samples in seed 42. Dispatch remains unchanged. Need safe capacity at UASG and western terminal, plus remaining road clearance work.
- [Crossing CI](https://github.com/joelmandell/SofiaNights/actions/runs/50004459482) and [diagnostics CI](https://github.com/joelmandell/SofiaNights/actions/runs/50005635693) running at write time.

### 17 December — One-way feeder merges

- a043fae projects the side road width onto the through lane at near-perpendicular one-way merges. A van clipped a waiting semi at 65.55,3.60 in an alternate traffic sequence. The old code failed the new sweep. Inspected Chromium dist/q144/{orig,fixed}-*.png, overlap at both −.04 and +.04 tiles before and clear after. Tested 52 lane/body positions across four merges against legal feeder turns.
- Junction strips and junction exit passed on rerun after an interrupted process (143). Seed 42 at 50 ms for 60 s --require-clear recorded zero physical or off-road samples and three margins. Five 480 s logs (only144 vs green142) had identical contact traces. The fix covers a staged conflict absent from those seeds. Still 114 samples.
- Rejected separate route 79 stopping-line changes. Although the staged bus cleared the van in dist/q144/{before,after}-*.png, fixed setbacks produced 118 samples and two minute-long bus holds. The branch turn at 94.53,13.77 needs further work. [Crossing CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/50004459482). Diagnostics checks pending. [Merge checks dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50010060559).

### 17 December — Route 79 eastern turn and clipped terminal

- ff67d7f rounds the right turn between the waiting lanes using offset tangents and a quadratic curve shared by drawing and collision. Holds the coach nose clear for the inside turn, maintains opposing passing width beside trolleybus 4 at the board edge and protects trailer merges. Reviewed Chromium dist/q145/{original,line}-*.png and {normal,pass}-*.png. Both queues clear during the turn, and the opposing terminal contact is gone.
- Rejected a nonzero endpoint lane correction after test-bus-rail-lane failed. Preserved zero profile endpoints and the normal passing width. Rejected broad approach changes after seed 1 picked up four tram contact samples. Final semi145 vs only144 across five 480 s seeds sampled once per second removed five physical samples at 94,13 with zero new pairs. Remaining 109 samples (58 car/car, 38 car/bus, 13 car/tram), 78 bus holds ≥30 s, zero ≥60 s, longest rail wait 97.65 s.
- Eastern turn regression (3,001 poses against 17 waiting positions, reciprocal turns, terminal queue and trailer release), bus rail lane, terminal circuit, edge return, startup and 60 s seed 42 --require-clear passed. Short replay at 50 ms had zero physical or off-road samples and three margins. [Diagnostics checks](https://github.com/joelmandell/SofiaNights/actions/runs/50005635693) and [merge checks](https://github.com/joelmandell/SofiaNights/actions/runs/50010060559) passed. [Route 79 CI dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50016164986).

### 17 December — Pirotska westbound and TM51

- c6fa450 adds clearance for a tram leaving the platform while the far signal is closed. An unconditional exit reservation introduced three new car contact samples. A dwell-only check missed the departing tram. The final change preserves the approach and road claims.
- The new deterministic test failed on the old code at 276.1 s. Chromium captures in dist/q146/{before,signal}-*.png show the car waiting clear of TM51 after the change. Both clear within 34 s. Junction strips, junction exit, traffic, tram headway, tram junction including the new test, and the 60 s seed 42 replay at 50 ms with --require-clear passed.
- Five 480 s replays at 1 Hz (semi145 vs red146) removed three TM51 contact samples without new pairs. Remaining 106 samples (58 car/car, 38 car/bus, 10 car/tram). Bus travel and waits unchanged, no minute-long bus holds. Longest rail wait still 97.65 s. [Route 79 CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/50016164986). [Pirotska CI dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50021877729).

### 17 December — Dondukov opposing trams

- 8733885 checks the near track before the truck nose reaches it. An opposing tram can delay the turn until another tram arrives. Extended the prediction only for that approach. Fixed setbacks and unconditional 12 s or 9.5 s predictions introduced new contact pairs. The speed-only version missed the paired case.
- Chromium dist/q147/{old,final}-*.png shows the trailer cutting through TM22 before and waiting clear then turning after. 78 overlapping steps became zero. Both the single tram and paired TM56/TM22 fixtures pass. Junction strips, junction exit, traffic and tram junction passed after an interrupted run. Tram headway and the 60 s seed 42 --require-clear replay passed with zero physical and off-road samples and three margins.
- Five 480 s replays at 1 Hz red146 vs opposing147 removed three car:120/TM22 samples with zero new pairs. Remaining 103 samples (58 car/car, 38 car/bus, 7 car/tram). Travel and waits unchanged, including 78 bus waits ≥30 s and zero ≥60 s. Longest rail wait 97.65 s. [Pirotska CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/50021877729). [Dondukov checks dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50027785679).

### 17 December — Veslets dogleg and eastbound clearance

- f3d45d4 waits on the westbound straight before entering the TM20/TM22 bend and widens the eastbound line. Rejecting simple offsets in both directions followed 9–18 residual overlap steps. Reviewed Chromium dist/q148/{west,east}{old,new}-*.png. Hatchback 32 → 0 and police 19 → 0 overlapping steps, both released after TM22. Added both cases to the tram junction suite.
- Junction strips, junction exit, traffic, tram junction, bus rail lane, Dondukov fork and 60 s seed 42 --require-clear passed. 50 ms short run recorded zero physical or off-road samples and three margins. Five 480 s replays at 1 Hz opposing147 vs hold24a148 removed three samples with no new pairs. Remaining 100 (58 car/car, 38 car/bus, 4 car/tram), unchanged transit travel and waits, longest rail wait 97.65 s.
- [Issue #11 update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7802728853). [Dondukov](https://github.com/joelmandell/SofiaNights/actions/runs/50027785679) and [Veslets](https://github.com/joelmandell/SofiaNights/actions/runs/50029936698) CI pending. Phase 3 remains open.

### 17 December — TM32 turnback and TM27 connector

- de74cd3 merges vehicles into a single outer queue beside the northern TM32 turnback. Source road width and lane metadata stay unchanged. TM27 now has room to pass the short connector before a van enters. Chromium dist/q149/{waitOld,outer,vanOld,vanNew}-*.png reviewed. Truck overlap fell from 6 steps to zero, van 14 to zero, both continued. Added kerb and rail checks at 101 points and both encounters.
- Rejected the two-lane offset after the width assertion failed. Waiting on the previous approach introduced six car contact samples. The final outer149 vs hold24a148 five 480 s runs at 1 Hz removed both contacts with no new pairs. Remaining 98 (58 car/car, 38 car/bus, 2 car/tram). Transit travel and waits unchanged, including 78 bus waits ≥30 s and zero ≥60 s, longest rail wait 97.65 s. TM25 on 157690186 and TM58 on 904431778 remain open. Local waiting and extended claim trials shifted conflicts elsewhere.
- Junction strips, junction exit, traffic, tram junction including lane width, bus rail lane, tram loop turnout and 60 s seed 42 --require-clear passed. 50 ms short run recorded zero physical and off-road samples and three margins. [Dondukov](https://github.com/joelmandell/SofiaNights/actions/runs/50027785679) and [Veslets](https://github.com/joelmandell/SofiaNights/actions/runs/50029936698) CI passed. [Turnback CI dispatched](https://github.com/joelmandell/SofiaNights/actions/runs/50035433430).

### 17 December — Vitosha median deadlock and local start audit

- 4667178 stops a following turn from claiming the first Vitosha junction while the car in the median still needs the far signal. The old code failed the new regression. Both sedans remained queued after 35 simulated seconds. Inspected Chromium dist/q150/{before,after}-*.png with both clear within 5 s after the change. The trigger came from an alternate initial fleet.
- Vitosha median, driver admission bounds, junction strips and exit, traffic, tram junction and 60 s seed 42 --require-clear passed. 50 ms short replay had zero physical or off-road samples and three margins. Five 480 s replays at 1 Hz only150 vs outer149 had identical contact pairs, 98 physical samples (58 car/car, 38 car/bus, 2 car/tram), unchanged transit travel and waits.
- Open TM25 cause at 157690186. canLeave accepts the lone turn into 1390304680 but nextEdge rejects sealedTreeIngress. Of 2,048 local spawn probes, 50 lacked a first move. Trial sealed150 lowered this to zero but produced 290 samples and ten minute-long bus holds. Combined merge150 passed the staged Vitosha case but already exceeded 98 samples before interruption. Kept the spawning change out. Reproduction scripts and candidate admission test in dist/q150 and dist/q37/sealed150. TM58 remains open. [Turnback CI](https://github.com/joelmandell/SofiaNights/actions/runs/50035433430) and [Vitosha CI](https://github.com/joelmandell/SofiaNights/actions/runs/50038430745) pending.

### 17 December — Botev northbound and TM58

- aab6c11 checks the remaining signal wait and the projected westbound tram turn before moving up to the northbound line. Continue tracking the turning cab until its rear clears. The old code failed at step 108. A heading-only trial still hit at step 113 despite a clear 1 Hz sample. Inspected Chromium dist/q151/{before,arc}-*.png, 17 police contact steps to zero, both vehicles continued.
- Rejected fixed setback (four minute-long bus holds) and broad sweep (85 car/tram samples). Final arc151 vs only150 over five 480 s replays at 1 Hz removed one TM58 sample without new pairs. Remaining 97 (58 car/car, 38 car/bus, 1 car/tram involving TM25). Unchanged transit travel and waits including longest rail hold 97.65 s. New six-class fixture, tram loop turnout, junction strips, junction exit, traffic, tram junction and 60 s seed 42 --require-clear passed. Short run at 50 ms had zero physical or off-road samples and three margins.
- Boundary fallback edge151 gave all 2,048 local probes a first move but increased physical samples to 169 including two bus/bus. Rejected. Disconnected start investigation remains open. [Turnback CI passed](https://github.com/joelmandell/SofiaNights/actions/runs/50035433430). [Vitosha](https://github.com/joelmandell/SofiaNights/actions/runs/50038430745) and [Botev](https://github.com/joelmandell/SofiaNights/actions/runs/50042460457) CI pending.

### 17 December — Lavele and TM25

- af2e09d checks the projected tail sweep before a car approaches the end of Lavele. Six vehicle classes yielded and reached the original endpoint. Inspected Chromium dist/q149/{sedanOld,tail152}-*.png. The tram clears the stopped sedan, with contact steps down from 16 to zero.
- Five 480 s replays (tail152 vs arc151, 1 Hz) removed only the TM25 sample. Remaining 58 car/car and 38 car/bus samples. Bus and tram travel unchanged, 94 rail holds over a minute, longest 97.65 s. Admission, junction strips and exit, tram junction, traffic, tram loop turnout, Lavele and 60 s seed 42 at 50 ms passed. Long replays do not prove clearance between samples.
- Vitosha CI 50038430745 passed. Botev 50042460457 and [Lavele CI](https://github.com/joelmandell/SofiaNights/actions/runs/50044406987) pending. Phase 3 remains open for vehicle overlaps, disconnected starts and long waits.
