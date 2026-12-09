# SofiaNights 4.0 — Blender production handoff

> Historical handoff. Use [the Phase 2 completion master handover](phase-2-completion-handover.md) for all remaining work, and [the new CLI prompt](phase-2-completion-prompt.txt). The old state descriptions below may be stale.

**Phase 2: Living Sofia | 9 December 2026 | Engineering and 3D art**

Repository: https://github.com/joelmandell/SofiaNights  
Verified handoff commit: `83cdca9c7aed82ea8e3d8485e30a596768676191` (`main`)  
Current APK version: `3.26.1` (no Phase 2 APK release yet)  
Latest CI: https://github.com/joelmandell/SofiaNights/actions/runs/48276428451 — contract job passed; visual job was still running when checked. Recheck before starting.

## 1. Mission and scope

Resume Phase 2 on a workstation or CLI environment with Blender, using the existing game engine and asset pipeline rather than starting over. The immediate deliverable is **real, reviewed, imported 3D assets that are actually visible in SofiaNights**, not another infrastructure-only commit. First-person pedestrians are the highest priority, followed by cars, buses/trolleybuses and trams. The desired visual language is recognizable, contemporary Sofia, with natural human proportions, rounded silhouettes, convincing clothes and motion, distinct vehicles, and credible street-scale relationships. Avoid mannequin-like bodies, exaggerated gait, low-detail 1990s-style characters and indiscriminate upscaling.

### Baseline already implemented

| Area | State at handoff |
|---|---|
| Landmarks and shops | 24 existing GLBs; three banitsa bakery appearances; stable saved variants |
| Residential buildings | 36 authored procedural profiles, three upgrade levels, two LODs; shared 3D/menu geometry; 72 exportable GLBs |
| Vehicles | 26 procedural profiles; six simulated bus liveries; initial street actor scale correction |
| Environment | 18 vegetation and 42 furniture recipes integrated into parks and decorations |
| Pedestrians | Procedural IK, continuous gait interpolation, near/mid/far geometry and existing baked sprite sheets |
| GPU path | Optional vertex-shader pose blending, up to six nearby actors, 12 MiB pose-buffer cache, CPU fallback |
| Imported actors | GLB loader, shared lazy registry, Blender export script, reviewed manifest installer, tests; **15 reviewed GLBs installed** (6 pedestrians, 9 vehicles) with provenance in `game/assets/actors/README.md` |

Do not count procedural recipes or test fixtures as finished imported assets. No Blender/MPFB production bake was verified in the prior chat. The existing export pipeline is baked morph animation, not general weighted glTF skinning. The 2D board still uses its existing sprites.

## 2. Start safely

In the existing checkout, inspect status and preserve local changes. If clean, fetch and branch from current main. Check whether main has advanced beyond the handoff SHA, and read the intervening commits rather than resetting it.

```bash
git status --short
git fetch origin
git log -5 --oneline origin/main
git switch -c phase2/blender-production origin/main
blender --version
node --version
python3 --version
```

Use a new branch name if that name already exists; resume the existing branch if it contains the intended work. Node 22 and Python 3.12 match quality CI. Blender 4.x, the MPFB2 add-on and MakeHuman assets are required for the existing pedestrian builder. Confirm the add-on is installed and actually enabled in Blender's Python environment, and verify `MH_ASSETS` points to the asset root containing clothes, hair and skins. Do not assume the default `/tmp/mhassets/root` exists. Use trusted sources and verify redistribution rights for each model, clothing item, skin, hair and texture before downloading or committing. Keep raw source packs and large intermediate bakes outside the runtime asset directory. Do not use unverified binaries or bypass local permissions.

## 3. Repository map

| File | Responsibility |
|---|---|
| `docs/phase-2.md` | Phase scope, previous implementation slices, open gates |
| `tools/peds/human.py` | MakeHuman/MPFB dressed character creation, rig, idle/walk poses, sprite or GLB export |
| `tools/peds/README.md` | Existing source and bake setup |
| `tools/peds/scene.py` | Blender camera and lighting for sprite bakes |
| `tools/cars/vehicle.py` | Detailed Blender sedan, hatch, van, taxi, police, semi and tram source meshes |
| `tools/actor_export.py` | Evaluated geometry, vertex colours, static or 12-target morph GLB writer |
| `tools/install-actor-assets.js` | Validates reviewed assets and writes production manifest |
| `game/js/imported-assets.js` | Explicit production manifest, currently empty |
| `game/assets/actors/` | Destination for installed production GLBs; created by installer |
| `game/js/gltf.js`, `game/js/actorassets.js` | Restricted GLB parser and normalized actor registry |
| `game/js/render3d.js` | `walkerMesh`, `gpuWalker`, `emitWalker`, `carBody`, `busBody`, `tramCar`, `trams`, diagnostics |
| `game/js/pedrig.js`, `game/js/posecache.js` | Procedural joint/gait and bounded GPU pose cache |
| `game/js/vehicleassets.js`, `game/js/streets.js` | Vehicle profiles and `VehicleGeometry` collision dimensions |
| `game/js/drivers.js`, `game/js/trams.js`, `game/js/live.js` | Simulation, transit routes and live feed; preserve behavior |
| `game/js/util.js`, `game/js/walk.js` | WorldScale and first-person camera |
| `tools/test-*.js`, `tools/test-visual.py` | Regression contracts and offline Chromium visual smoke tests |

## 4. Deliverable A — real pedestrians (P0)

### A1. Establish a reproducible low-poly source workflow

1. Run the existing human builder with a single summer outfit. Inspect the evaluated mesh counts per object, modifiers, skin weights, material nodes, hidden body geometry and clothing intersections. The current exporter **rejects** a source exceeding its budget; it does not automatically optimize MakeHuman's high-poly base mesh.
2. Implement a deterministic low-poly preparation step **before evaluating animation poses**. Use a licensed low-poly base or simplify/retopologize the rest mesh, preserve or transfer vertex weights and UVs, remove fully hidden body polygons where safe, and apply topology-changing operations once in rest space. Preserve skeleton attachment, hand/foot silhouette and facial structure. Do not decimate each animated frame independently or simply raise the parser budget.
3. Export rest/idle and twelve equally spaced poses with consistent object order, vertex/loop order and triangulation. If triangulation changes during a walk, triangulate the rest topology explicitly before deforming. Inspect the source exporter for unsupported materials, face direction and incorrect normals. Make the CLI fail clearly with actionable diagnostics rather than silently producing broken files.
4. First produce one validated summer GLB. Review front, back, side, three-quarter views, and a complete walk loop; fix the pipeline before scaling up. Then produce four summer and two winter characters as the first production batch (the existing registry supports six imported pedestrian files total). Vary outfit, body build, skin tone and hairstyle; seasonal clothing must actually fit the animated body. Later broaden toward 30–50 distinguishable appearances through shared rigs, material/outfit variation and LODs, subject to measured budgets. Do not load 50 full pose packs concurrently.

### A2. Model and animation acceptance

- Ground anchor at feet, +Y up, +Z forward in exported GLB; source coordinates in metres, standing height realistically human. Check orientation against simulation heading; no backwards or sideways walking.
- Natural weight transfer and opposite arm/leg swing; moderate knee bend; believable contact and toe clearance; seamless 12-to-1 cycle and idle/walk blend. Check foot sliding relative to actual simulation speed. No clothing clipping, floating shoes, separated heads, twisted hands or rigid winter coats visibly detached from the body.
- Keep silhouette quality at street distance. Preserve useful face and hand details; avoid spending the entire budget on small hidden geometry. Near 1,500–3,000 triangles is a proposed working range, not a mandatory minimum. Mid/far representation should remain cheaper; existing fallback remains functional.
- The current export captures direct base-colour image samples as vertex colours; complex linked shader graphs and UV textures are not preserved. Improve material baking or introduce a bounded texture path only if required for a credible face/clothing appearance, with tests and APK size measurements. Do not claim photorealism merely because MakeHuman was used.
- Existing photo/umbrella poses use procedural fallback; check visual transitions. Consider compatible baked action poses or a future rig extension after the core walk batch passes.

### A3. Existing export command (adapt paths)

```bash
export MH_ASSETS=/absolute/path/to/MakeHuman/data
mkdir -p /tmp/sofia-actors
SN_ACTOR_GLB=/tmp/sofia-actors/ped-summer-01.glb \
  blender -b --python tools/peds/human.py -- /tmp/ped 0 8
```

Repeat after source preparation for variants 0–5, using unique IDs and matching season metadata. The `SN_ACTOR_GLB` environment flag selects GLB export instead of the sprite bake. The `8` argument is the sprite frame count; the GLB exporter independently captures exactly twelve walk poses.

## 5. Deliverable B — cars and commercial vehicles (P1)

Start with one sedan and one hatch, then a van, estate/crossover and truck. Existing Blender source meshes are beveled and already have wheels, lights, cabin glass and roof detail. Measure evaluated triangles; simplify hidden geometry, bevel segments, wheel detail and text/plate meshes as needed. Check material appearance after vertex-colour conversion. Preserve silhouette and correct wheels rather than producing hundreds of nearly identical boxes.

```bash
SN_ACTOR_GLB=/tmp/sofia-actors/sedan-classic.glb \
  blender -b --python tools/cars/vehicle.py -- /tmp/car sedan 8
```

Map each reviewed model to an **existing exact** `kind` and `profile` ID from `vehicleassets.js`; e.g. `sedan / classic-saloon`, `hatch / city-hatch`, `van / delivery-van`. The runtime uses baked colours for imported vehicles; consider neutral paint with an explicit paint mask/tint pipeline later, not global tint of windows and tyres. A profile is not a real-world manufacturer/model identification. Keep default procedural models for unfilled profiles. Ensure imported dimensions fit `VehicleGeometry` without changing traffic gap calculations, lane placement, path interpolation or collision masks. Vehicles must look substantial next to pedestrians without distorting geographic coordinates.

## 6. Deliverable C — public transport (P2)

Phase 2 target: 6–10 bus/trolleybus appearances and 5–8 tram appearances, ultimately supported by real meshes and a lightweight distant representation. Start with one city bus, one trolleybus and one tram. Use verified Sofia fleet visual references, or clearly label fictional approximations; do not infer a live vehicle's actual body or livery from route number alone. Existing Blender source provides a tram builder, but the actor installer and registry currently accept only sedan/hatch/taxi/police/van/semi. A tram export alone **will not** appear in the city.

Extend the manifest/runtime deliberately: validate transport types, exact geometry dimensions, shared body variants and segmented/articulated models where needed; integrate in `busBody`, `tramCar` and `trams` without replacing route displays, door state, rail alignment or existing transit position logic. Use appropriate rail/bus ground heights and pantograph placement; preserve overhead wires and existing live fallback. Test long vehicles on curves, station stops and articulated sections. Do not change live arrival estimates, routing or traffic simulation to mask rendering issues. Maintain bounded memory and fallback behavior; defer large fleet expansion until first representative models pass visual review.

## 7. Runtime asset contract and installation

| Constraint | Current implementation |
|---|---|
| Container | GLB 2.0; one mesh, one triangle primitive, one binary buffer; tightly packed accessors |
| Attributes | POSITION and NORMAL; COLOR_0 as RGB; optional _EMISSIVE; indexed or non-indexed triangles |
| Pose packs | Idle base + exactly 12 POSITION/NORMAL morph deltas; same vertex ordering; no general joints, skins, UV textures or node-transform evaluation |
| Budget | 3,000 triangles per imported actor; installer rejects files over 16 MiB; six pedestrian and 32 vehicle manifest slots |
| Coordinates | +Y up, +Z forward, ground-centered; pedestrian source height in metres; vehicle normalized to existing footprint |
| Loading | Explicit packaged assets only; lazy registry, 60-second retry cooldown, procedural fallback |
| GPU | Six nearby pose-blended walkers maximum; 12 MiB buffer cache; CPU fallback |

Create a reviewed manifest in the source/staging directory (paths relative to that JSON). The following is a template, not a claim that the files or licenses exist. Replace every placeholder with verified records.

```json
{
  "pedestrians": [
    {
      "id": "ped-summer-01",
      "path": "ped-summer-01.glb",
      "season": "summer",
      "source": "VERIFIED SOURCE / AUTHOR / VERSION",
      "license": "VERIFIED LICENSE AND ATTRIBUTION"
    }
  ],
  "vehicles": [
    {
      "id": "sedan-classic",
      "path": "sedan-classic.glb",
      "kind": "sedan",
      "profile": "classic-saloon",
      "source": "VERIFIED SOURCE / AUTHOR / VERSION",
      "license": "VERIFIED LICENSE AND ATTRIBUTION"
    }
  ]
}
```

```bash
node tools/install-actor-assets.js /tmp/sofia-actors/reviewed-manifest.json
node tools/test-imported-actors.js
git status --short
```

The installer creates `game/assets/actors/` and rewrites `game/js/imported-assets.js`. Include all desired already-reviewed assets in the manifest on subsequent runs; it is a replacement catalogue, not an append operation. Review obsolete files separately; do not delete user assets blindly. Commit the manifest, actual binaries, reproducible source/export changes and license/attribution records together. Never register fake fixture meshes, placeholders or unavailable files as production assets. Keep source provenance, Blender/MPFB versions, dimensions, triangle counts, file sizes and screenshots in an asset inventory.

## 8. Verification and completion gates

Run the full existing contract suite and compile-check the exporter. From the repository root:

```bash
set -e
for f in game/js/*.js tools/test-*.js; do node --check "$f"; done
for t in traffic walk live phase1 save assets pedrig homes vehicleassets posecache environment imported-actors; do
  node "tools/test-$t.js"
done
python3 -m py_compile tools/actor_export.py tools/peds/human.py tools/cars/vehicle.py
```

In a suitable Python virtual environment:

```bash
python -m pip install playwright==1.51.0 pillow==11.1.0
python -m playwright install chromium
python tools/test-visual.py
```

If Linux system dependencies are missing, install them through the approved local environment or use `python -m playwright install --with-deps chromium` only when authorized. CI captures appear in `dist/visual/`. Compare with approved baselines if available; do not auto-approve changed images just to pass.

**Extend the visual smoke suite to prove imported assets are actually used**, not merely parseable. Force a nearby pedestrian with a known seed and appropriate season, wait for the lazy registry, assert imported actor counters are positive, and capture the close walker in idle/walk, day/night and landscape/portrait. Force imported vehicle profile(s) in a safe fixture and assert the imported traffic count is positive. Exercise absent/corrupt files and CPU fallback, verify no renderer errors, and test action-pose fallback. Compare 2D/3D building menu consistency and saved-city reload. Check `Sofia3D.diag.importedAssets`, `gpuPose`, `crowd.rig`, `traffic`, `scale` and `performance` (verify field names on current main). Report any gaps rather than treating an empty manifest as visual success.

### Physical scale and Android review (P3)

Current presentation values in `WorldScale`: geographic 25 m/tile; eye height .208; pedestrian mesh scale .245; walking radius .075 tiles. The last two actor visual scale values are stylized, not direct metre conversions. Preserve `.75 m` walking stride and road/collision/save geometry. Review a person, sedan, van, bus/tram, door, bench, street sign and shop in one street-level shot. Adjust presentation-only values if needed; avoid a wholesale geographic rescale. Verify weather and shadows, camera eye/head relationship, foot placement, and first-person vehicle perspective.

Measure real Android performance where possible: FPS/frame-time p50/p95, CPU submission time, GPU cache bytes/uploads, visible actor counts, startup, APK size and memory under dense street scenes. Test a representative low/mid-range device and the target device, not only a desktop software renderer. Suggested goal is sustained 30 FPS or better in the target street scene without long stalls; this is a target, not a confirmed benchmark. Do not equate Chromium software WebGL with Android GPU measurements. Full weighted skeletal animation remains a separate open engineering item; only pursue it after a real imported pose-pack batch works and performance evidence warrants the change.

## 9. Return handoff to ChatGPT

Make small commits on the working branch. Do not bump APK version, publish a signed build, change signing identity, force-push, merge to main or delete assets unless separately requested. Keep `docs/phase-2.md` accurate, and write `docs/phase-2-blender-results.md` with: branch and commit SHA; exact reproduction commands; Blender/MPFB/asset versions; inventory of actual production GLBs and source licenses; triangle counts/file sizes; screenshots and test results; known faults, incomplete tasks and next actions. Record what you could not verify on physical hardware. If Blender/asset dependencies block production, still provide a precise blocker and tested partial work; never fabricate the bake or mark Phase 2 complete.

The next handoff should prioritize actual visible character improvement and verified import, not more procedural catalogue counts.
