# SofiaNights — Phase 2 completion master handover

> Historical detailed Phase 2 specification. The [Living Sofia master handover](living-sofia-master-handover.md) is now authoritative for remaining work and explicitly authorized phase-by-phase releases. Preserve prior technical requirements, but use the new release policy and current checkpoint.

**Living Sofia / 4.0 development • 9 December 2026**

Repository: https://github.com/joelmandell/SofiaNights  
Baseline source: `d8eb0f530e2b553130e152ab60b4a102f3d5912a` (main, shared storefront geometry)  
Baseline CI: https://github.com/joelmandell/SofiaNights/actions/runs/48301621460 — contracts and browser visual both passed at handover.  
Current release version: 3.26.1. Do not bump or publish in this task.

This is the authoritative remaining-work plan for completing Phase 2. It supersedes the earlier Blender handoff where they disagree. It is an execution specification, not a request for another roadmap. The agent should implement, produce actual assets, test, capture evidence and commit incremental working changes. If an external dependency blocks one workstream, record the exact blocker and continue the independent workstreams. Do not declare Phase 2 complete on infrastructure alone.

## 0. Definition of the product

The user wants a recognizable living Sofia, not a city of identical boxes or 1990s mannequins. Pedestrians should have convincing anatomy, clothes, silhouettes and continuous grounded movement. A banicharnitsa should immediately look like a banicharnitsa from the sidewalk and agree with the building selected in the menu. Vehicles should look appropriately sized beside a human and have actual recognizable bodies, not generic shrunken cars. Buses, trolleybuses and trams should retain their individual visual identity, route numbers and credible movement. Street signs and furniture should be readable and useful in first-person mode. The game must remain playable offline, preserve existing cities, and run well on Android.

Phase 2 is the visual/asset and actor-runtime phase. Do not expand it into unrelated economy, multiplayer, backend, AI, unrelated gameplay or general engine rewrite projects. A safety fix to an existing simulation or release regression is in scope. Do not migrate geographic scale, roads or saved plots without separate approval.

## 1. Verified baseline and open gates

| Area | Already on main | Still required |
| --- | --- | --- |
| Landmark models | 24 GLBs | Preserve, verify visual identity and LOD behavior |
| Residential | 36 shared procedural designs, three levels, near/far; previews and board use geometry, street facing | Visual review, eliminate noticeable projection and placement artifacts |
| Shops | Three bakery designs and four other storefront types share geometry in board/menu/WebGL | Visual review, material and sign readability, ground anchoring |
| Vegetation | 18 recipes in four families | Shared board/preview appearance, seasonal coherence, recognizable species |
| Furniture | 42 recipes in seven families | Board/preview parity, calibrated street placement and actual stop appearance |
| Pedestrians | Six actual MakeHuman/MPFB GLBs (four summer, two winter); 12 walking morph frames plus idle; procedural IK for actions | Larger asset library, weighted skinning, action continuity, grounded gait, shared instances |
| Vehicles | Nine actual GLBs: sedan, hatch, taxi, police, van, semi, bus, trolleybus, tram; 26 road silhouette profiles and three transit profiles | Actual distinct body models across all target classes, stable identity, low LODs, correct proportions |
| Performance | Decoded cache 24 MiB, max two async loads; GPU pose cache 12 MiB; eight imported pedestrians and eight imported vehicles, 24k triangles per class per frame | Prevent transient/total memory blowup, demonstrate shared GPU/static paths, profile actual Android |
| Traffic | Directed roundabouts with planned exit, bus bay and boarding hold; live and offline simulation | Verify smoothing and live-to-fallback transitions; do not regress semantics |
| Scale | Geography 25 m/tile; stylized eye .208 and pedestrian .245; existing collision extents; calibrated shop/door/sign heights | Audit coherent presentation heights, width/length, clearance and contact; no false claim of 1:1 real scale |
| CI | Latest contracts and Chromium visual smoke green | New tests, actual asset contact sheets, reviewed visual comparisons, physical-device evidence |
| APK | 3.26.1 | No release/version/signing changes during this completion branch |

The old handoff mentions empty manifests and legacy residential 2D art: both are obsolete. The shipped actor catalogue contains 15 real assets, not an empty manifest. No separate docs/phase-2-blender-results.md existed at the baseline; create the new completion report below rather than assuming old evidence exists. Existing GLB parser only supports its narrow vertex-colour geometry and baked morph subset, not arbitrary glTF scenes/skins/PBR. Do not silently pass standard Blender skinned exports to it.

### 1.1 Agreed working targets (proposed exact quotas within original roadmap ranges)

Use the following exact production targets to remove ambiguity. They are totals, not additional counts. Preserve or replace the 15 existing models only with genuinely equal or better reviewed models, maintaining compatibility.

| Category | Baseline actual | Completion target | Additional unique bodies minimum |
| --- | ---: | ---: | ---: |
| Pedestrians | 6 | 36 (24 mild-weather, 12 cold-weather) | 30 |
| Passenger cars/taxi/police | 4 | 16 | 12 |
| Vans/trucks | 2 | 10 | 8 |
| Buses/trolleybuses | 2 | 8 (5 bus, 3 trolleybus) | 6 |
| Trams | 1 | 6 | 5 |
| Total imported actors | 15 | 76 | 61 |
| Residential | 36 authored | 36 minimum | 0 |
| Vegetation | 18 authored | 18 minimum | 0 |
| Furniture | 42 authored | 42 minimum | 0 |

The 40 target vehicle bodies fit the registry limit of 64; 36 pedestrians fit its limit of 50. Procedural profiles, duplicates, paint changes, generated thumbnails, animation frames, separate LODs, and synthetic test fixtures do not count as additional imported bodies. Each counted body must have genuinely distinct geometry and/or for humans genuinely distinct anatomy, hair or outfit geometry, reviewed renders and provenance. Do not count six variants of an unchanged body recoloured. If exact real fleet model identification is impossible, use plausible original Sofia-inspired body families, labelled as approximations; do not misrepresent specific live vehicle model or exact route assignments.

## 2. Safe execution and environment

Start by reading this document, docs/phase-2.md, docs/phase-1.md, docs/3d-roadmap.md, game/assets/actors/README.md, tools/peds/README.md, docs/BUILDING.md, the actual workflow files and exporter sources. Treat older documentation as historical; current code and this handover govern. Check git status and HEAD; preserve existing local work. No reset --hard, clean -fd, force pushes, destructive migration or deleting original models.

```sh
git status --short
git fetch origin
git log -8 --oneline origin/main
# If checkout is clean, create/resume a dedicated branch based on origin/main:
git switch -c phase2/completion origin/main
node --version
python3 --version
blender --version
```

If branch exists, inspect its commits and resume it; do not overwrite. If main advanced, reconcile changes and record new baseline. CLI may use current checkout if already on a dedicated completion branch. Node 22, Python 3.12 and Blender 4.5 LTS are the known baseline. The existing production art used Blender 4.5.17 LTS, MPFB2 2.0.18, MakeHuman system assets (CC0 as documented). Verify that the installed add-on is actually enabled, asset root is correct, and every selected input can legally be redistributed. Do not substitute pirated commercial models, scraping games or unlicensed textures. Keep raw packs, .blend caches, contact sheets and intermediate image sequences out of the shipped game unless explicitly needed. Store reproducible generation scripts and configuration in git; store large review evidence under ignored dist/ or attach to CI. Do not expose secrets or signing keys. No new dependency on a remote service for normal play.

Run baseline tests before modifying files. If failures occur, reproduce and isolate. Browser smoke uses Python Playwright, Chromium and Pillow, with offline networking. Inspect `tools/test-visual.py --help` for actual options. Do not treat successful headless rendering as a human art approval.

```sh
set -e
for f in game/js/*.js tools/test-*.js; do node --check "$f"; done
for t in traffic walk live phase1 save assets pedrig homes vehicleassets posecache environment imported-actors; do
  node "tools/test-$t.js"
done
python3 -m py_compile tools/actor_export.py tools/peds/human.py tools/cars/vehicle.py
python3 -m pip install playwright==1.51.0 pillow==11.1.0
python3 -m playwright install chromium
python3 tools/test-visual.py --out dist/visual
python3 tools/test-game.py
python3 tools/verify-version.py
```

If system Python is externally managed, use a venv. Browser dependencies may need OS packages; install only when permitted. On a headless Linux machine, the Blender scripts use -b. Check actual renderer availability before attempting large bakes. Do not run privileged installers or make system changes without authorization.

### 2.1 Work ledger and commits

Create docs/phase-2-completion-results.md immediately: baseline SHA, date, dependency versions, initial test results, per-workstream status, tasks and measurable acceptance criteria. Update after every milestone. Create a machine-readable inventory (suggested docs/phase-2-inventory.json, generated by a tool), reporting expected vs actual count by category, mesh hashes, vertices/triangles, source/licence, LODs, animation type, file bytes, actual runtime reachability and review evidence. Each commit should be small enough to revert independently, include tests and update the ledger. Commit working milestones locally; push the branch to origin for CI when possible. Do not merge until the final gate in section 13; if merging is not authorized by the user or blocked by protection, keep the branch pushed and report exact status. No tag, release, version bump or signing changes.

## 3. Architecture map / do not duplicate systems

| Path | Role |
| --- | --- |
| game/js/gltf.js | Strict narrow GLB parser, local load/fallback |
| game/js/actorassets.js | Model normalization, manifest lookup, decoded residency, retry/concurrency |
| game/js/imported-assets.js | Generated runtime manifest, never edit by hand |
| game/assets/actors/reviewed-manifest.json | Explicit reviewed source/install configuration |
| game/assets/actors/README.md | Actual inventory and rebuild/provenance |
| tools/actor_export.py | Evaluated mesh capture, decimation, static/morph GLB serialization |
| tools/peds/human.py, scene.py, atlas.py | MPFB creation, rig, gait, low-poly preparation, source sprite bake |
| tools/cars/vehicle.py, atlas.py | Blender vehicle construction and sprite bake |
| tools/install-actor-assets.js | Validate reviewed GLBs, copy and regenerate runtime manifest |
| game/js/pedrig.js, posecache.js | Gait/IK/LOD and bounded GPU pose buffers |
| game/js/render3d.js | WebGL actor drawing, shaders, batches, world chunks, decals, camera |
| game/js/render.js, sprites.js | 2D board, actor simulation presentation, shared sprite cache, thumbnails |
| game/js/homeassets.js, assets.js | Shared home/storefront mesh generators and projection |
| game/js/environmentassets.js | Authored vegetation/furniture recipes |
| game/js/vehicleassets.js | Stable body profiles, simulated liveries, near-detail selection |
| game/js/util.js | WorldScale, SofiaPerf, projection constants |
| game/js/streets.js, drivers.js, trams.js | Street geometry/collision, traffic and stop rules |
| game/js/live.js, transit-routes-data.js, tramroutes.js | Live/static transport data and route integration |
| game/js/walk.js, steps.js | First-person motion and native steps |
| game/js/world.js, data.js, ui.js | Save/migration, building definitions, interface |
| game/index.html | Script ordering; no bundler dependency |
| tools/phase1-fixtures.js, tools/test-*.js, tools/test-visual.py | Contract and browser tests |
| .github/workflows/quality.yml, apk-release.yml | Existing validation and release pipeline |

Use existing interfaces where practical. Extend quality and signed-release contract coverage for newly added modules/tests. Review workflow path triggers if tools other than test files change. Keep the game runnable as plain HTML/JS/WebGL and within Android WebView constraints.

## 4. P0 — Make asset production scalable and reproducible

### 4.1 Catalogue/configuration

- Introduce data-driven character and vehicle source configurations (e.g. tools/peds/catalogue.json and tools/cars/catalogue.json). Include stable ID, season/class/profile, physical source dimensions, seed, silhouette parameters, source parts and license; explicitly validate schema. Do not just run the existing six-entry OUTFITS modulo 36. Extend human.py with explicit IDs/config support while preserving its historical numeric command.
- Make the Blender batch runner restartable: one isolated export per ID, staged temporary output, atomic rename after validation, input/config/exporter hash to skip only unchanged successful output. Deterministic random seed and stable ordering. Failure report per ID, no swallowed failure or placeholder substitution. Never overwrite the old production manifest with a partial batch unless explicitly staged as a valid incremental catalogue.
- Inspect actual Blender asset names before constructing configs; verify paths exist and provenance. Generate contact sheets from actual exported GLB geometry or evaluated source mesh, not a generic stock render. Show front, rear, side, three-quarter, close face, full body and scale reference; label ID, triangle count, source hash. Review all new bodies before installing. Maintain approved review metadata separately from unreviewed output.
- Verify installer rejects missing files, duplicate IDs, duplicate kind/profile, duplicate hashes counted as new bodies, invalid season, license omissions, excessive byte size, bad axes, NaN, invalid indices and over-budget geometry. Make installation transactional: parse everything before changing manifest, ensure no stale or orphan runtime file remains unintentionally, and avoid deleting user-owned inputs.
- Keep existing per-actor cap 3,000 triangles; aim near 1,800–2,800 for humans, 1,500–2,800 for cars, 2,000–3,000 for transit. For skinned/indexed formats measure real triangles, not accessor count. Mid targets 400–1,200 triangles, far 80–350 or existing billboard. Do not loosen caps to get the quota. Record exceptions for review rather than silently increasing them. Add size budget check and per-file report. Proposed total actor bundle target <=40 MiB compressed/downloaded asset contribution and <=60 MiB raw asset bytes; validate actual APK delta, avoid storing 12 duplicate full poses for 36 characters as final architecture. If target exceeded, optimize and show measured trade-off; no silent cap increase.

### 4.2 Correct, verified single-asset commands

The vehicle script requires **outdir and model**, even with SN_ACTOR_GLB set. Some older README examples omit the outdir.

```sh
mkdir -p /tmp/sofia-actors
MH_ASSETS=/absolute/path/to/MakeHuman/data \
SN_ACTOR_GLB=/tmp/sofia-actors/ped-summer-01.glb \
blender -b --python tools/peds/human.py -- /tmp/sofia-actors/ped-preview 0 8

SN_ACTOR_GLB=/tmp/sofia-actors/car-sedan.glb \
blender -b --python tools/cars/vehicle.py -- /tmp/sofia-actors/car-preview sedan

# Once the new staged configuration includes BOTH retained and new files:
node tools/install-actor-assets.js /absolute/path/to/reviewed-manifest.json
node tools/test-imported-actors.js
```

The existing manifest resolves each path relative to the manifest itself. Never install from a manifest with missing old entries unintentionally. Use the existing reviewed file paths for retained models and absolute or correctly relative staged paths for new ones. Update game/assets/actors/README.md and tools/peds/README.md to match final commands. Verify the generated manifest maps each reviewed file to its exact profile.

## 5. P0 — 36 convincing people and natural movement

### 5.1 Art direction and concrete roster

Keep the six current IDs unless replacing with superior compatible models. Author 30 new silhouettes. Use 24 mild-weather and 12 cold-weather characters total; include adult and older adult body shapes, short/tall, slim/average/broad, different skin tones and hair types, varied casual/street/work outfits, trousers, jeans, skirts or dresses where appropriate, sneakers/boots, coats, scarves, backpacks/totes. Avoid caricatures or stereotyped assignment of traits to ethnicity. No real-person likenesses needed. Proposed group breakdown for mild-weather: eight casual everyday, six office/smart casual, four sporty, three older adult, three tourist/visitor. Cold-weather: four short jackets, four long coats, two winter casual, two heavier layered outfits. Distinct anatomy/outfit geometry must be visible at actual screen resolution; colour-only duplicates not counted. Keep skin/hair/eye/clothing materials distinct, readable features, plausible proportions and hand shape; avoid shiny plastic and stiff T-pose look. Use low-poly decimation in rest space, preserve joints, face silhouette, clothes seams, feet and shoes. Test clipping in walk and idle and all added actions. Resolve cloth/body intersections before export, do not rely on camera angle to hide them.

### 5.2 Stable appearance identity

Use the existing per-pedestrian seed or create a stable appearance ID at spawn; do not derive identity from current gait phase each frame or randomize on draw. Ensure season transitions update clothing predictably without changing body identity, where paired identities are available. No identity pop when switching 2D/3D, near/mid/far or CPU/GPU. If actual mesh missing, use deterministic fallback and keep that actor's intended identity. Distinguish runtime count of unique loaded/rendered model IDs from manifest count. Test all 36 IDs are reachable and distinct. Prefer shared body/rig assets with data-driven tint only as extra variety, not quota credit.

### 5.3 Animation and foot grounding

Current Blender walk cycles are 12 morph samples; preserve the improved swing knee and foot rollover. Analyze actual animation from front and side using frame strip and 2–3 second looping video or contact sheet. Use horizontal root-motion-free walk with simulation translating the actor. Fix foot skating: derive cadence from effective simulation speed and stride, match stance contact to world translation in presentation units, separate geographic meters from stylized pose scale, blend speed changes rather than snapping phase. Idle breathing/weight shift is subtle; start/stop/turn transitions continuous. Hands should stay near umbrella/photo props during actions, not reset to unrelated body geometry. Check knee/ankle/elbow trajectories, normals, frame loop seam, ground clearance, coat/hair intersections. Test slow walk, normal walk, stop/restart, sharp turn, crossing, boarding/alighting, taking photo, umbrella in rain and idle at stop. Preserve existing collisions, boarding semantics and action duration. Use numerical tolerances defined in tests (suggested standing/stance shoe sole ground error <=0.01 presentation tile, idle-to-walk discontinuity <=0.02 tile at transition, no NaNs); explain if asset-specific tolerance is needed. Compare human figure at first-person eye-level in game, not only Blender's flattering render.

## 6. P0 — Weighted skeletal animation and shared instances

The current morph-frame GPU path is NOT weighted skeletal animation. Implement a bounded, deliberately supported skinned subset; do not attempt arbitrary full glTF. First prove one production character (vertical slice) before batch exporting all 36.

### 6.1 Format and offline exporter

- Choose a canonical shared rig definition from the MPFB standard rig, or a documented reduced deform skeleton; preserve hips/spine/neck/head, shoulder/upper/lower arm/hand, thigh/shin/foot/toe as appropriate. Record parent indices, rest local transforms, inverse bind matrices, axis convention and unit normalization. Avoid non-deform/control bones. Aim <=32 deform joints or an explicitly verified uniform budget; maximum four influences per vertex, normalized nonnegative weights. Preserve consistent skeleton mapping across variants. Bake clips from Blender evaluated armature after low-poly reduction that preserves weights, not after losing deformation data. Ensure source exporter still supports existing static/morph path.
- Implement either a strict GLB skin/animation subset (JOINTS_0, WEIGHTS_0, inverse bind matrices, one skin, known nodes, explicit channels) or an explicit versioned sidecar/custom rig pack with the same data. The choice must be documented and reproducible. If standard GLB, support only required node transforms, skinning and LINEAR/STEP animation samplers, reject unsupported channels or malformed graphs. Validate integer joint ranges, weights sum, finite matrices, singular transforms, hierarchy cycles, monotonic timestamps, accessor byte bounds, duplicate channels, duration/size caps. No arbitrary external URI fetching, script execution or unbounded allocation. Bind pose and forward axis should match old GLBs; retain static loader and baked morph fallback.
- Build a pure JS reference CPU sampler (translation/rotation/scale, normalized quaternion shortest-path interpolation, parent-before-child transform, skin matrix, normal correction). Deterministic sampled clips for idle, walking and action poses; use clip transitions and speed, not frame-dependent randomness. Test synthetic two-joint fixture against independently calculated known deformation; test reference samples against Blender evaluated positions/normals, nonuniform scaling policy, zero/invalid weights, missing clips and loop wrapping. Compare actual production characters, not just fixtures.

### 6.2 GPU implementation

- Query MAX_VERTEX_ATTRIBS, MAX_VERTEX_UNIFORM_VECTORS and extension support on real WebGL contexts. Use a bone palette compatible with available WebGL1 limits (mat3x4/vec4 array or suitable representation), reserve existing uniforms, support constrained devices via CPU reference or baked morph fallback. Do not assume WebGL2; no shader link crash, no context-loss memory leak. Use static vertex/index buffers shared per asset, normalized packed joint/weight attributes where feasible, batch by compatible mesh/material/animation state. Per actor update transform and bone palette, not every vertex; instancing only when it actually shares suitable pose data. Separate static GPU geometry residency from pose/clip state. Use indexed vertices where practical; report actual draw calls and uploaded bytes. Do not claim every independently posed character can share one uniform palette.
- Keep existing 12 MiB morph cache and 24 MiB decoded registry budget until measured improvements justify a documented change. Add explicit skin geometry/clip residency budget; proposed combined actor static+pose GPU <=24 MiB, decoded <=24 MiB, max 2 loads. Include old fallback arrays in accounting and cap transient decode based on file size. Ensure LRU pinning for current frame, retry/backoff, release on view stop/context loss, no stale async cache resurrection. Respect eight high-detail pedestrian and eight vehicle caps; compare with baseline before proposing changes.
- Ensure lighting, fog, night emission, normals, shadow/contact shadows and orientation match CPU path. Test CPU/GPU positional agreement (suggested max <1e-4 normalized units), frame continuity, skin vs morph fallback switch, invalid asset fallback, devices with limited uniform count, context loss/restart, shader source compile. Update tests and browser diagnostics: skinnedActors, gpuSkinnedActors, cpuSkinnedActors, morphFallbackActors, palette uploads, static buffers, resident bytes, animation failures, imported IDs. Actually exercise skinned path with real exported assets in CI; tests merely asserting shader exists are insufficient.

### 6.3 Production rollout

Export at least one actual skinned pedestrian per outfit/season first and validate. Then convert the target 36 characters to compatible weighted assets and ensure all are usable in game. Retain the six existing morph assets as fallback only if needed; avoid duplicating dozens of giant pose packs. If the skin subset is unfinished, do not mark this gate complete even if all morph animations are acceptable. Record fallback and exact remaining work if blocked.

## 7. P1 — 40 actual vehicle bodies with credible Sofia identity

### 7.1 Body roster and exporter

Extend tools/cars/vehicle.py with explicit profile configuration, preserve current model names as defaults. Use genuine construction differences (length proportions, nose, roofline, door/window layout, wheelbase, rear, axle count, trailer/roof equipment). Maintain source dimensions in meters and local +Z forward / +Y up, grounded wheel contact. Do not simply stretch a sedan or paint a generic bus. Design target roster to map to SofiaVehicles existing profiles:

- Passenger 16: all six sedans (classic, executive, compact, estate, coupe, liftback); all six hatch/crossover profiles (city hatch, three-door, five-door, crossover, MPV, sport hatch); two taxis and two police variants. Their roof sign/lightbar must remain distinct. Keep white/neutral tintable body channels separate from dark glass/tyres, lights, trim and marked liveries.
- Commercial 10: six van profiles (delivery, minibus, high roof, compact, service, crew); four truck profiles (box, regional, high cab, compact cab). Use clear cab/cargo silhouettes, actual wheel locations, plausible mirrors, bumpers and rear doors.
- Transit 8: five bus bodies (short/midibus, conventional rigid, modern low-floor rigid, suburban body, articulated-inspired with readable joint or a safe rigid approximation) and three trolleybus bodies (older rigid, modern rigid, articulated-inspired). Different front/windscreen, door counts, windows and roof equipment. If articulated geometry is implemented, don't change collision geometry silently; keep segment geometry inside existing total bounds and test corner sweeps.
- Trams 6: vintage short high-floor, older bogie body, modern low-floor, two distinct multi-section designs, another contemporary body. Give visible pantograph, route display, doors/windows, appropriate roof shape. Do not fake operational rail technology; original Sofia-inspired approximations acceptable where exact licenses/source data unavailable. Keep existing route length and stop positions.

Add/validate stable transit profile IDs in vehicleassets.js; update drivers/trams/live mappings for a deterministic selection using stable vehicle/trip/run identifier, not time or array index. Preserve 26 original road profiles and match exact kind/profile key for each. Existing installer rejects duplicate kind/profile. Registry should expose which model actually rendered; ensure fallback to base model doesn't accidentally count as distinct profile. Test distribution across all 40 IDs and stable across camera, re-render, feed refresh and reload where state persisted. Exact real vehicle fleet model/colour may be chosen only with authoritative mapping data; don't infer from route number. Live route IDs/arrival prediction semantics remain independent of model appearance.

### 7.2 Detail and render quality

Use existing per-frame import selection, with hysteresis or projected screen-size criterion to avoid visible popping. Nearby detailed model has aligned lower LOD or procedural equivalent, wheels remain grounded and scale/length consistent. Add true mid/far geometry where noticeable; don't allow unbounded per-frame CPU vertex transforms for distant buses/trams. Optimize shared static meshes, tint/material uniforms and transform instances using WebGL extensions when supported; maintain CPU fallback and correct decal placement. Preserve visible route signs, make them scale with actual sign plane (metadata anchor), display direction and route number without mirrored text. Do not duplicate roof poles already in imported geometry; headlights/tail lights and cabin windows should respond to day/night. Keep simulated paint coherent between 2D/3D and LOD; real livery approximation disclosed. Add wheel rotation only if it looks correct and doesn't distort collision; use stable wheel axis and speed. For 2D board choose cached projected shared meshes or regenerated directional sprites from the actual body; avoid hundreds of large atlas textures resident simultaneously. Render all vehicle types in tests, at both day and night, close and far.

### 7.3 Transit correctness guard

Inspect game/js/live.js and existing tests for source timestamp, stale and partial data handling. Do not assume every current location is exact; extrapolate conservatively within validated route/timestamp horizon, no invented early arrival, prevent reverse jumps/teleport, distinguish unknown/stale from live, retain offline simulated fallback. Test interpolation across route turns and stops, out-of-order samples, duplicate vehicle IDs, stale/missing feeds, schedule changes and switching between simulated/live without double counting. Maintain bus bay/boarder hold, tram track center, legal roundabout exit and car clearance. If existing tests already satisfy a case, retain them; don't create speculative new transit API integrations. Test real data only with public permitted endpoints, and ensure normal offline startup and tests remain independent.

## 8. P1 — Environment/architecture parity and Sofia street details

### 8.1 Environment

Existing environmentassets.js has 18 vegetation recipes and 42 furniture recipes; no need to inflate count. Map each recipe to shared local mesh or a shared descriptor-to-mesh compiler used by both renderers and thumbnails. Prefer reusing existing environment shape descriptors and the existing shared face projector rather than copy-pasting 60 separate 2D drawings. Add indexed or lightweight meshes where beneficial; stable seed by coordinate/variant and near/far geometry, orientation, colours and placement across views. Ensure all 60 recipes actually reachable in parks/decorations or explicit previews; do not count unreachable catalogue entries. Apply coherent seasonal foliage, trunk/branch silhouettes, leaves/snow, evergreen vs deciduous. Check linden/chestnut/conifer/shrub differences visible. For benches, lamp posts, shelter, bin, planter, bollard, fountain: believable height relative to people, no legs through pavement, adequate path clearance, no placement on lanes or rail tracks. Integrate actual transit-stop furniture with the same asset family while retaining stop location and marker/route decal contracts. Add useful benches at appropriate stops without blocking boarding. Preserve existing game decoration footprints and old variant values. Bound projected sprite/mesh caches; snow overlays match the correct source silhouette, not unbounded per combination. Tests: 18+42 distinct reachable recipes, variant wraparound, stable seed, finite normals, per-mesh cap, plot/road clearance and near/far alignment. Browser fixtures for day/night/snow/rain and representative park/shelter close-ups.

### 8.2 Homes/shops and board rendering quality

Do not rebuild the now shared 36 residential and 7 storefront variants. Inspect output captures for incorrect face depth sorting, seams/z-fighting, flipped normals/roof, shadow/painter ordering, clipping, pitch-anchor drift, construction ghost mismatch, day/night/snow alignment, rectangular plot constraints, and signs floating in front of geometry. Verify all levels, distinct variants and street-facing entrances. Review old-house/townhouse/panel/villa/modern/tower; make visually identifiable entrances, balconies, windows, shutters, trim and roof profiles. Keep building preview actual variant/level; if build menu default variant differs from generated placement, show actual chosen appearance in placement preview or label representative image honestly. For banicharnitsa, visible Bulgarian lettering, pastry displays, awning, entrance, three genuinely different silhouettes; café seating, pharmacy cross, grocery produce, kiosk window. Signs fit their panels, not mirrored or hidden by awning; project correct label in 2D. Avoid new geometry encroaching on saved plot boundaries. Test all existing 864 orientation cases, projection cases and storefront combinations. Add reviewed screenshots of each representative home and bakery (day/night, both views). Keep landmarks recognizable, avoid swapping them for generic geometry.

### 8.3 Presentation scale and navigation

Create a documented dimension table tied to WorldScale and VehicleGeometry; distinguish 25 m/tile geographic mapping from enlarged artwork. Measure rendered bounds/eye height, human standing/stride, sedan length/width/height, van, bus/tram, door/canopy, bench seat, bin, bollard, shelter, street sign, stairs and sidewalk. Use dimension ratios for coherence (car roof roughly shoulder/chest height relative to adult, van/bus roof clearly above, doors/canopy above adult, wheels contact road, bench seat below knee/hip). Set explicit numeric presentation targets based on current camera and road widths; do not blindly convert source meters with 25 m/tile or globally rescale collision. Preserve existing geographic coordinate system. If credible visual size cannot fit a road, adjust presentation within collision/road tolerance, document compromise and test actual oriented bounds. Confirm physical source dimensions vs rendered dimensions in the inventory. Check first-person eye unobstructed, no camera inside car/building, street signs readable at intended distances and phone resolution. Preserve step length 0.75 m, walk speed 1.6 m/s, sensor cap 2.2 m/s; verify manual/step input, collision around corners, tram and bus crossings. No save schema change unless strictly necessary, and then include compatibility/migration and backup tests.

## 9. P1 — Lighting/material and unified actor visual identity

- Audit imported colour conversion, normalized normals, vertex emission, lit windows, head/tail lights, skin/clothing, glass/metal and weather response. Keep colour spaces consistent; no blown-out faces, grey black glass or emissive paint. If necessary add a small explicit material classification/tint mask or optional per-vertex channel supported by strict parser; do not introduce general PBR dependency or textures until justified by visual and budget evidence. Support old GLBs unchanged.
- Compare CPU skin, GPU skin, morph, procedural and sprite lighting with same sun/fog. Add contact shadow under near people and vehicles if missing; ensure shadow budget and no flicker. Retain actual weather and day/night cycle. Character clothes shouldn't change when crossing LOD boundary; if rain accessory requires procedural fallback, preserve same body identity or implement rig attachment.
- Align 2D pedestrian sprites/3D character and vehicle profile; choose generation from same source/asset and same stable model key. Use compact atlas/LOD cache keyed by model/angle/phase/weather, bounded and generated offline or lazily with no long main-thread stall. On constrained device choose fewer directions/frames instead of unlimited sprite data. Compare contact sheets at actual mobile screen size and at first-person close range.

## 10. P0/P1 — Performance, lifecycle and resource limits

Instrument local-only diagnostics (SofiaPerf / Sofia3D.diag) and add a reproducible benchmark harness rather than guessing FPS. Capture separate JS submission time, frame intervals, draw calls, dynamic/static vertices, imported triangles, model residency, pending loads, decoded bytes, GPU buffers, uploads per frame, cache churn, build/rebuild times and optional JS heap. No upload of personal data. Track steady-state vs startup/warm-up; avoid shader compilation or asset loading on every frame. Preserve active-view-only rendering and pause on document hidden. Ensure view switching, orientation, app pause/resume, context loss and fallback preserve game state. Test with 80-building dense fixture, hundreds of simulated road/rail actors, 50+ nearby walker stress fixture, multiple weather/lighting states, full catalogue loaded sequentially, repeated view switching and save/load. Hard gates: no more than eight detailed imported bodies per actor class, 24k triangles/class/frame, max 2 in-flight loads, decoded arrays <=24 MiB, original morph GPU <=12 MiB, documented combined GPU skin/static budgets; no unbounded growth after 10 view switches. Track total process memory separately from these cache caps. Do not claim caps equal total device memory.

### 10.1 Proposed performance acceptance

Use representative physical Android phone with device/model/OS/WebView/GPU noted; 30 FPS sustained and p95 near 33 ms per docs/phase-1.md; 60 FPS stretch. Test low-end and modern devices if accessible. Compare exact baseline and final builds on same device/settings, same deterministic fixtures. Warm up at least 30 seconds; capture at least 60 seconds per scenario (and 5–10 min dense play for thermal trend). Record p50/p95/p99 frame intervals, CPU p95, dropped frames, process PSS/RSS, peak/steady caches, render counts, thermal state and battery observations if available. Use adb shell dumpsys meminfo bg.sofianights.app and Android Perfetto/System Trace for process/GPU/compositor measurements where possible. Do not confuse software Chromium timing with mobile GPU. Budget 30 FPS is target, not a measured result. If no device available, generate report and exact manual steps, mark gate BLOCKED; finish all other work, do not fake device evidence. Use existing signing identity only for compatible local build; do not uninstall production app or erase user saves. If signing/SDK is unavailable, test browser/isolated dev build and explain. No publication.

## 11. Test matrix / acceptance evidence

Add focused pure contracts in existing files or new tools/test-*.js/Python tests. Register new tests in both quality and APK release validation when relevant. Each milestone must pass old and new contracts before merge. Run reproducible seeded traffic tests with multiple seeds; don't hide flakes by weakening assertions or repeatedly rerunning until green. Include roundabout every circulating car planned exit, no off-road cars/buses, safe stopped bay and boarding, stable partial live fallback, no teleport, collision and walking stride. Existing traffic simulation must remain unchanged except genuine bug fixes.

| Test area | Required coverage |
| --- | --- |
| Asset validation | All 76 production bodies, actual geometry count, provenance and licenses, hashes, valid profiles, format bounds, missing/corrupt fallback, budgets |
| Skinned format | Synthetic exact deformation, real Blender samples, normalized weights/joint hierarchy, clip loop, invalid input rejection, CPU/GPU equivalence |
| Character runtime | Stable identity, all 36 reachable, seasonal behavior, grounded walk, action props, clip transitions, LOD continuity |
| Vehicle runtime | All 40 profiles reachable, stable selection, correct route/decal and wheel/road contact, near/far silhouette, real live ID not guessed |
| Visual consistency | Board/menu/WebGL shared source, variant/level/orientation, day/night/snow, bounded sprite caches |
| Environment | 18 vegetation/42 furniture recipes, orientation/scale/clearance, actual stop fixtures, reachable variations |
| Street scale | Dimension ratios and plot bounds, first-person sign readability, human/vehicle/door alignment, no collision changes |
| Performance | 80 buildings, dense mixed traffic and crowd, warm-up, cache stress and lifecycle, slow GPU fallback |
| Save/UI | Old versions and v5 save/migrate, 80 buildings reload, economy, camera restore, portrait/landscape, build/upgrade/demolish |
| Offline and live | No network dependencies for local assets; stale/partial/invalid transport; fallback without duplicate actors |
| Release guards | Existing version/metadata/signing checks; no version bump or publishing |

### 11.1 Visual scene checklist

Use existing offline Playwright runner and extend fixtures. Capture actual canvas, not just UI or mockups. Save report JSON and screenshots under dist/visual. Required: starter board + 3D, dense board + 3D, portrait/landscape, first-person at adult eye, six representative homes, three bakeries (each view), four other shops, close and moving human of every season, contact sheets of every character and vehicle, parked/moving car and truck, bus/trolley/tram, crowded stop, roundabout, street names, park/furniture, rain umbrella, photo action, dusk/night headlights, snow, fallback, reload. Force fixture poses and actor IDs deterministically rather than waiting for random chance. Verify actual imported/skinned ID in diagnostics; capture one image per model in asset gallery at consistent camera/lighting. Review visual quality, not just nonblank pixels. Compare against same runner/viewport baseline when approved. Do not silently bless unapproved screenshots or hide failures; record visual evidence location, SHA and review notes. User approval may remain pending; label candidate captures correctly.

### 11.2 Device QA handoff

Write docs/phase-2-device-qa.md with device install/upgrade safety, prerequisites, exact commands, screenshots checklist, diagnostic collection, pass/fail fields and baseline/final comparison table. If physical device connected and authorized, perform benchmark; otherwise mark BLOCKED with steps. A browser screenshot pass cannot close the physical-device gate. No APK release in this task.

## 12. Execution ordering (work continuously, checkpoint after each)

1. M0: baseline and ledger, dependency probe, review latest CI, correct stale docs/commands, confirm production inventory and exact targets.
2. M1: one actual skinned character end-to-end including CPU/GPU/fallback and asset validation; independently prepare data-driven production batch tools. Run contracts and real render fixture. Commit.
3. M2: produce the 36 reviewed characters and all required clips, use actual assets in game, regenerate 2D appearance as needed, contact sheets and distinct identity tests. Commit batches of 4–8.
4. M3: produce 16 passenger + 10 commercial models from exact profile roster; body configuration, installer, stable selection, materials/LODs, tests. Commit batches.
5. M4: produce 8 bus/trolley + 6 tram bodies, stable routing/appearance, decal/roof equipment and live fallback. Test each. Commit.
6. M5: shared environment and board parity, actual street stop furniture, improved visual/material consistency and entrance/scale calibration. Commit.
7. M6: budgeted GPU/static shared paths, cache and lifecycle/thermal benchmark harness, stress tests, traffic and save regression. Commit.
8. M7: all production asset inventory audit, actual visual contact sheets, device QA, remaining bugs, full CI, completion report. Do not skip required tests to meet schedule. Keep unapproved artwork and blocked device gates explicit. Commit evidence metadata and doc updates.
9. M8: verify final branch and remote SHA, no dirty generated state, exact count gates, tests/CI green. Merge only with appropriate authorization and protection; otherwise push final branch for handback. No release.

Parallelize independent workstreams if the CLI has agent/subagent capacity, but serialize edits to manifest, render3d.js, sprites.js, shared catalogue and workflows. Use separate worktrees/branches and merge carefully; avoid duplicate generators or incompatible formats. Reserve GPU/device budget decisions for shared owner. Write small commits, do not make one gigantic unreviewable binary dump. If CLI context is exhausted, persist checklist, blockers, current SHA and resume command so the next run continues precisely. Do not stop after M0 or generate only documentation.

## 13. Phase 2 completion gate — all mandatory unless explicitly waived by user

- [ ] 36 actual reviewed pedestrian bodies, 24 mild-weather / 12 cold-weather, actual distinct geometry and legal provenance.
- [ ] 16 passenger/taxi/police, 10 commercial, 8 bus/trolleybus, 6 tram bodies. Actual distinct body profiles and runtime reachability; 76 total imported actor IDs excluding LODs/fallback duplicates.
- [ ] Actual production weighted skeletal animation with GPU shared geometry and tested CPU/morph fallback; continuous walking and actions; no claim that morph-only is skeletal.
- [ ] Shared visual source across board/menu/WebGL for residential, shops, environment and actors; stable variant identity, season/day/night and LOD appearance.
- [ ] 36 residential/18 vegetation/42 furniture minimum maintained; actual reachability, recognizable Sofia style and street-sign readability.
- [ ] Presentation dimension table and passing footprint/collision/clearance tests; no geographical or save regression.
- [ ] Resource budgets enforced and measured; stress/soak/view switch tests pass, actual device targets checked on authorized representative phone (or BLOCKED explicitly, not complete).
- [ ] Live/offline, road/rail, roundabout, boarding, save/migration, build/economy and all existing/new contract tests green.
- [ ] Reviewed visual evidence for all asset bodies and game scenes; user visual approval or explicitly pending approval (never silently accept).
- [ ] Documentation and reproducible exporter/installer commands current; manifest, assets and checksums committed together; no untracked source dependencies.
- [ ] Latest remote final SHA verified, CI contracts + visual green; no release/version/signing changes.

The agent must report any unavailable Blender/MPFB, asset licenses, GPU/device or review gates as blocked, with precise reason and next action. Do not declare completion when only some gates are met. Do not ask for routine design approval between tasks: implement reasonable choices within this specification; only ask when essential authorization, missing assets or destructive changes require user action.

## 14. Final handback deliverables

Update docs/phase-2.md with concise final status and links, keep historical slices. Write docs/phase-2-completion-results.md including:

- Baseline/final SHA, branch, pushed/merged state, exact commits and CI run URLs.
- Matrix of completed, partial, blocked and waived requirements; evidence for each, no guessed percentage.
- Inventory actual count, IDs by category, licences/source, file sizes, triangle/LOD/rig type, actual runtime tests, contact sheet locations.
- Test commands/results and failures corrected; visual comparison details, device specs, performance tables, actual cache/size deltas; distinguish measured values from targets.
- Remaining risks and limitations, exact instructions for next agent or user to reproduce blocked steps.
- Rebuild/installation commands; release remains untouched.

If all code/art gates are met but the device or user visual review is unavailable, say "Phase 2 engineering/art candidate complete; physical-device/visual approval pending", not "fully complete". If not all code/art gates met, provide actual residual tasks. Never publish an APK without separate request.
