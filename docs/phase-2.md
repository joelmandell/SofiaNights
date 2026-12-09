# Phase 2 — Living Sofia: asset and visual identity foundation

**Latest roadmap and release authority:** [Living Sofia master handover (remaining Phase 2 and Phases 3–6)](living-sofia-master-handover.md). Use its [CLI prompt](living-sofia-master-prompt.txt); earlier no-release instructions are historical.

**Current execution handover:** [Phase 2 completion master handover](phase-2-completion-handover.md) and [CLI prompt](phase-2-completion-prompt.txt). These supersede older handoff instructions; historical slices below are retained for context.

This is the first implementation slice, not a finished 4.0 asset overhaul.

- A shared JS asset catalogue now owns the 24 existing landmark GLBs and five shop profiles.
- Three stable banitsa bakery variants use the existing street-facing storefront layout: traditional gabled shop, urban flat-roof shop and hip-roof pavilion. The existing persisted `building.variant` field determines the appearance, so demolition, reload and moving cannot silently change the chosen asset. No new save field is needed.
- The existing offline-first GLB reader now checks GLB version, length, chunk and accessor bounds, supported attribute formats, index ranges, finite positions and nonempty footprint. Failed loads use a 60-second retry cooldown and preserve existing procedural fallback geometry.
- Asset contract tests parse all 24 shipped landmark assets and verify shop variation and malformed GLB rejection. They run in quality and signed-release workflows.

## Next slices

1. Author original, mobile-budget GLB pedestrian, car and residential assets with documented dimensions, ground anchor, forward axis, LODs, material and licensing metadata.
2. Introduce skinned animation and shared asset instances rather than expanding every pedestrian's vertices per frame.
3. Calibrate pedestrian, eye, vehicle and building presentation scale together; preserve geographic coordinates and save masks until a deliberate migration is approved.
4. Generate shared previews from the same 3D assets used in the city; keep street frontage and collision contracts intact.
5. Expand towards the Living Sofia asset targets: 30–50 pedestrians, 15–20 cars, 8–12 vans/trucks, 6–10 buses/trolleybuses, 5–8 trams, 30–50 residential variants, 15–20 vegetation and 40–60 street furniture assets.

The current GLB subset is intentionally single-mesh, single-primitive, vertex-colour geometry. It does not yet support imported textures, skins, node transforms or animated glTF scenes. Phase 1 visual and physical-device approval remain open; no APK version bump is made by this slice.

The dense fixture now includes all three bakery appearances and the browser suite captures each at close range. Save snapshots include the existing variant field; visual captures remain unapproved candidates.

## Pedestrian rig and mobile geometry (second slice)

- Normalized, reusable two-bone joint solver for knees and action-specific arms; photo and umbrella poses bring hands to the object rather than leaving them swinging at the sides.
- Continuous gait blend from standing to walking, four cached moving poses plus one standing pose per actor, rather than discarding the cache whenever speed changes.
- Distance-based near/mid/far geometry levels with hysteresis; near retains facial features and shoe soles, distant geometry is simplified. Existing far instancing and overview sprites are retained.
- Diagnostics report LOD counts, pose cache builds and pedestrian mesh vertices. Pure rig tests verify limb lengths, action reach, phase wrapping and stance lift. No geographic scaling change.

This is a procedural rig and pose interpolation foundation, not imported skinned GLB animation or a completed realistic character art set. Visual acceptance and Android GPU benchmarks remain open.

## Residential art and street actor proportions (third slice)

- 36 original residential profiles across Old Sofia houses, townhouses, panel blocks, Lozenets villas, modern coops and residential towers. Each has three upgrade levels and two geometry LODs. A deterministic, lazily generated vertex mesh is shared by the WebGL city and building menu/individual building previews. The legacy 2D gameplay board still uses its existing sprites.
- New residential buildings choose one of six persisted variants; old 0–2 values remain valid. Footprints and economy are unchanged. Cache keys and chunk signatures include the variant.
- A staged street actor profile reduces the exaggerated pedestrian and first-person camera height, balances vehicle heights, and keeps pedestrian billboard and shadow size consistent. Horizontal vehicle bounds, road geometry, walking stride, collision radii and saved map coordinates are unchanged. This is a stylized presentation adjustment, not a real-world dimensional conversion; street furniture and shops still require review.
- Residential contracts check 36 profile IDs, all levels, both LODs, finite normals, footprint containment and triangle budget. Physical visual approval remains open.

## Vehicle art and portable assets (fourth slice)

- 26 stable vehicle silhouette profiles (16 passenger/taxi/police, 10 commercial), with distinct rooflines, cabin positions, beltlines, wheel placement and bevels. They share the original collision footprints and lane logic. Six illustrative simulated bus liveries are available; live vehicles retain the existing default appearance because the feed does not establish exact body model or paint.
- `node tools/export-homes.js dist/home-models` exports 72 portable GLBs (36 profiles, near and far, level 2) and a manifest from the exact game geometry, without external assets or dependencies. The game itself generates these meshes offline; exported GLBs are not bundled duplicates. The test round-trips the exported GLBs through SofiaGltf and checks their positions and triangle counts.
- These are authored silhouette profiles and original generated geometry, not 26 individually scanned or photorealistic vehicle GLBs. Imported skinned people, GPU animation, full scene calibration, vegetation/street furniture expansion and physical-device approval remain outstanding.

## GPU animation foundation (fifth slice)

- Near pedestrians can blend standing and adjacent gait poses in an optional WebGL vertex shader with the same lighting, fog and material pipeline as the CPU path. Up to six nearby actors use static cached pose buffers; a 12 MiB LRU cache pins current-frame buffers and releases expired buffers or all buffers on view stop. Shader/space failures retain the original CPU blend. This is GPU morph/pose interpolation, not a weighted skeletal GLB skin renderer.
- Frame diagnostics include GPU actor count, GPU vertices, cache bytes and uploads. The CPU path remains for the remaining crowd. No device performance claims until tested.
- Refined first-person height relative to the updated car profile. Full street furniture and shop scale calibration remains open.

## Vegetation and street furniture (sixth slice)

- 18 original vegetation recipes in linden, chestnut, conifer and shrub families. Near foliage has multiple rounded crowns and visible trunks; far geometry uses fewer lobes and segments. Existing vegetation positions select stable recipes, with no change to the road mask.
- 42 furniture recipes (six each of benches, lamps, shelters, bins, planters, bollards and fountains). Dedicated decorations and the park/garden/plaza geometry use them; automatic transit stop placement remains unchanged. New decoration variants reuse the saved variant field. Furniture remains inside existing plots, rather than introducing obstacles on the pedestrian network.
- These are procedural authored recipes, not scans or imported models of specific Sofia street furniture. The 2D board remains on its legacy artwork. Contract tests check all 60 unique recipes and near/far geometry parameters.

## Imported actor runtime (seventh slice)

- The GLB reader validates up to twelve POSITION/NORMAL morph targets with a 3,000-triangle actor budget. A shared, lazy actor registry normalizes imported pedestrian pose packs and vehicle bodies, reuses pose arrays across characters, and falls back to procedural geometry on absent, invalid or failed assets. Near pedestrian animation uses the existing CPU/GPU pose blending path, including per-person height. Near imported vehicles fit existing collision footprints and use baked colours.
- The checked-in catalogue now contains six reviewed pedestrians and nine reviewed vehicle bodies (sedan, hatch, van, taxi, police, semi, bus, trolleybus and tram), totalling 15 GLBs. This is a baked-pose runtime, not a general glTF joints/weights, texture, or animation-scene renderer.

## Source export and review gate (eighth slice)

- `SN_ACTOR_GLB=/path/to/model.glb blender -b --python tools/peds/human.py -- /tmp/ped 0 8` exports the evaluated Blender rig as twelve walk morph targets plus a standing base; the vehicle script exports a static GLB in the same format. Source meshes must meet the 3,000-triangle budget with stable topology. Direct image base colours can be sampled to vertex colours; complex shader materials and UV textures are not retained.
- `node tools/install-actor-assets.js reviewed-manifest.json` validates the files and generates the explicit local manifest. Each entry must provide an ID, relative path, source and license, plus a pedestrian season or vehicle kind/profile. Only reviewed files should be committed. No network downloads are performed by the runtime. The Python writer round-trip fixture does not require Blender; all installed production assets are validated in CI.
- The catalogue is no longer empty: six MakeHuman/MPFB pedestrians (four summer, two winter) and nine original vehicle bodies are installed under `game/assets/actors/`. The source provenance, licences, triangle counts and rebuild commands are recorded in `game/assets/actors/README.md`. General weighted skinning remains open.


## Reviewed imported actors and living traffic (ninth slice)

- Six MakeHuman/MPFB pedestrians (four summer, two winter) and nine original vehicle bodies are installed and registered: sedan, hatch, van, taxi, police, semi, bus, trolleybus and tram. The installed catalogue is 15 GLBs, about 15 MB. Each pedestrian has a standing base and twelve baked walk morph targets; evaluated counts are 2,116-2,223 triangles for people and 2,782-2,832 for vehicles.
- The 3D renderer uses the reviewed bodies for the simulated car, bus, trolleybus and tram fleets, with paint tinting and night lighting. Low-numbered simulated city routes use the trolleybus body, so the roof poles and shoes are exercised in normal play rather than only in a fixture.
- The pedestrian walk cycle now folds the swing knee while the leg passes under the body, rolls the foot through toe-off and swing, swings the arms further and adds a small pelvis bob. The previous phase folded the trailing leg, which read as a kick.
- Roundabouts have a dedicated rule: a car entering the ring chooses an exit once, then circulates until that exit arrives instead of re-dicing at every node. Entering cars still yield to circulating traffic. Buses pull into the kerb-side bay at a stop and hold the doors open until their boarders have reached the bus (with a bounded fallback), rather than leaving after a fixed guess.
- `node tools/test-traffic.js` covers the roundabout exit plan, bay offset and boarding hold. `python3 tools/test-visual.py` captures close imported pedestrians (idle and moving), a car, a bus, a trolleybus and a tram, and asserts that the imported renderer counters are positive. Physical Android GPU benchmarks remain unverified.

## Imported fleet render budget (tenth slice)

- The road and rail renderer now selects from one shared pool of nearby cars, buses, trolleybuses and trams. Only up to eight imported bodies / 24,000 imported triangles are emitted per frame; a second check uses the loaded model's actual triangle count. Distant and wide-overview vehicles use existing procedural geometry instead of repeatedly transforming thousands of triangles per coach. Simulated traffic positions, rules and route numbers remain unchanged.
- Selection is deterministic for each frame and gives long transit vehicles a slightly wider detail radius. Walking mode retains close detail irrespective of overview zoom. Diagnostics report imported counts by kind and actual imported triangles. The browser smoke captures assert both limits and the correct imported model kind for each close-up.
- This bounds one source of dynamic vertex work; it does not establish a physical Android frame-rate improvement. Remaining work includes more actual imported silhouettes, character variety, consistent material/lighting and physical-device approval.

## Imported crowd and decoded model residency (eleventh slice)

- The importer now supports a catalogue of up to 50 pedestrians and 64 vehicle entries, with a 24 MiB decoded geometry LRU and at most two asynchronous loads in flight. Current-frame geometry is pinned; stale requests cannot re-populate the cache after leaving 3D. A failed or over-budget load preserves the procedural fallback. This budget is for decoded arrays, not total browser memory or transient parser allocations.
- The closest eight eligible near pedestrians can use imported animation, with a hard 24,000-triangle cap; idle poses reuse one GPU buffer instead of loading unused walk frames. Other walkers retain the original procedural rig. CPU/GPU rendering uses the same pose arrays, and the original 12 MiB GPU pose budget remains unchanged.
- Tests cover cache pressure, pinning, in-flight cancellation, concurrency and catalogue expansion. All actual existing 15 GLBs are retained; increasing the catalogue limit is not the same as producing additional models. Physical-device validation remains open.

## Shop and street sign calibration

- Shop doors and display windows use explicit presentation dimensions relative to the existing pedestrian scale. Awning edges clear the lintel, and shop sign decals fit their panels. Street name signs sit closer to the first-person eye while retaining clearance above pedestrians. These changes do not alter collision footprints or geographic coordinates.
- Contracts check entrance clearance and sign dimensions across all current storefront styles and upgrades. Visual acceptance on Android remains open.

## Residential frontage and entrance consistency

- Residential meshes now face their nearest street on square plots; rectangular plots choose the allowed front/back orientation without rotating across their saved footprint. Facing participates in building and chunk cache keys so the cached geometry and street-facing labels cannot drift apart. Previews retain the canonical +Z entrance orientation.
- Residential entrances have consistent centred width and height in both geometry LODs, with a taller ground floor on apartment blocks. Contracts verify rotated footprint containment for all 216 residential mesh combinations at four candidate headings. No road, collision, economy or geographic coordinate changes.

## Roundabout exit state regression

- A planned exit remains attached to a circulating car until it physically leaves the ring, including while it waits on the final circulating segment. Reachability follows legal directed ring edges until the cycle closes; incompatible heavy-vehicle paths and closed exits are not selected. Cars spawn off the ring and recovery resets stale plans. Sampled regression checks now require every circulating vehicle, not just one, to have an exit plan. No change to public transport simulation or geographic coordinates.

## Shared residential geometry on the 2D board

- The original 36 residential meshes now also generate the board's cached day/night sprites, including persisted variant, upgrade level, street facing and quantized camera pitch. The build menu and the 2D board share the face projector, with the board using plot-local anchoring. Construction previews and snow overlays use matching anchors and dimensions. Legacy art remains for other building categories and mismatched rival footprints.
- Snow overlay residency is now bounded to 10 million pixels. No changes to placement, simulation, saves, or geography. Projection tests cover 144 representative day/night/orientation combinations; browser tests check distinct variants, aligned overlays and rotation. Visual/device review is still required.

## Shared storefront art on board, previews and WebGL

- Moved the existing storefront mesh recipe into the shared asset catalogue; all three bakery shapes and the four other storefront types use the same positions, colours, canopies, roofs and display fixtures in 2D and 3D. The board projects the matching Cyrillic sign on visible facades; previews use the persisted variant and level. The mesh cache is bounded and keeps local footprint anchoring. Existing WebGL sign decals remain in place.
- Contracts verify 84 representative geometry combinations and distinguish bakery variants; browser smoke checks three distinct board sprites and previews. This does not change construction rules or collision masks.
