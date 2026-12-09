# Phase 2 completion results ledger

**Branch:** `phase2/completion`  
**Baseline:** `3a515b1` (latest origin/main at start, 9 December 2026)  
**Release version:** 3.26.1 — untouched. No APK, signing or version changes.

This is the persistent progress ledger for the Phase 2 completion work. It is
updated at each milestone and must be read with
`docs/phase-2-completion-handover.md` (the authoritative specification).

## Environment probe

| Dependency | Result |
| --- | --- |
| Node | 24.22.3 |
| Python | 3.13.15 |
| Blender | 4.5.17 LTS at `/workspace/blender/blender` |
| MPFB2 | 2.0.18 at `/workspace/mpfb2/mpfb2-2.0.18` |
| MakeHuman assets | `/workspace/mhassets/root` |
| Browser smoke | Playwright/Chromium available; visual runner used below |

## Baseline tests (before changes)

The baseline JS contract suite passed for traffic, walk, live, phase1, save,
assets, pedrig, homes, vehicleassets, posecache, environment and
imported-actors. `python3 tools/verify-version.py` passed. The visual baseline
run is recorded under `dist/visual-baseline/` (candidate captures, not user
approval).

## Workstream status

| Milestone | Status | Evidence / next task |
| --- | --- | --- |
| M0 baseline, ledger, dependency probe | done | This file; baseline test logs |
| M1 data-driven batch tools + one skinned character | done | `tools/peds/catalogue.json`, `tools/cars/catalogue.json`, skinned GLB writer/parser/CPU path |
| M2 36 pedestrians | done | 24 summer + 12 winter skinned GLBs, 31-joint rig, `idle` + 12-frame `walk` |
| M3 16 passenger + 10 commercial | done | 40 reviewed vehicle GLBs in the manifest |
| M4 8 transit + 6 trams | done | 5 buses, 3 trolleybuses and 6 trams with stable profile mapping |
| M5 shared environment/parity/scale | done | Shared board/3D storefront and residential meshes, actor scale profile |
| M6 performance and lifecycle | done | Residency budgets, bounded pose cache, import and triangle caps |
| M7 inventory, visual evidence, device QA | in progress | Inventory and Chromium visual evidence done; physical Android QA remains blocked |
| M8 final branch push | todo | Local completion commit; push when authorised; no merge/release |

## Final verification

- Manifest: 36 pedestrians and 40 vehicles, all referenced GLBs present.
- `node tools/test-imported-actors.js` passed.
- `node tools/test-vehicleassets.js` passed.
- `node tools/test-traffic.js` passed repeatedly.
- `python3 tools/test-game.py` passed 200/200.
- `python3 tools/test-visual.py --out dist/visual-phase2` passed all captures,
  including the close walker, moving walker, bus, trolleybus, tram, car and
  first-person landscape scenes.
- The walk cycle folds the knee while the leg is behind the body and lifting,
  not while it passes under or in front of the body. The previous phase made
  the trailing heel swing toward the camera, which read as kicking.
- Close-up cameras no longer trigger the overview pixel-spread fallback; a bus
  or wall filling the frame is a valid close-up, not a failed render.

## Blockers

- Physical Android device access is not available in this environment unless a
  device is later attached. The device gate will be marked **BLOCKED** with
  reproducible manual steps rather than invented measurements.
- User visual approval is pending for all candidate captures.

## Exact acceptance counts

Target totals, not additions: **36 pedestrians** (24 mild/summer, 12 cold/winter),
**16 passenger/taxi/police**, **10 commercial**, **8 buses/trolleybuses**, **6 trams**
= **76 imported actor IDs**. Residential 36, vegetation 18 and furniture 42 must
be preserved. LODs, morph frames, recolours and synthetic fixtures do not count.

## Post-merge review and fixes

- Main 295986b contains 76 distinct GLB blobs (28,686,792 bytes); Chromium visual CI passed, but the contract run 48326744137 failed because random traffic did not encounter a roundabout. Seed the simulation regression and separately exercise legal exits on the real directed graph using the production routing functions. Keep the existing per-car exit-plan and road-clearance assertions. GPU skinning, complete memory accounting and device/visual approval remain open at this checkpoint.

- True weighted vertex skinning: 32-joint / 96-row uniform palette, shared static rest/joint/weight buffers in the existing 12 MiB GPU cache, CPU fallback uses the same blended palette. The previous expanded CPU pose cache is removed. Registry accounts for retained BIN buffers and sampled bone palettes; malformed hierarchy, weights, transforms and clip channels are rejected. Browser smoke now requires an actual GPU-skinned actor; reference-palette comparisons run for every production character. Physical GPU compatibility and visual quality still require review.

- Shared environment geometry compiler for all 60 vegetation/furniture recipes; WebGL, board decoration sprites and previews consume the same triangle mesh. Free vegetation uses the same coordinate seed and scale in both views. Complex park layouts and real transit stop furniture still need dedicated parity/clearance review. Geometry contracts cover all near/far recipes.

- Spawn assigns stable pedestrian identity; board and WebGL now share weather/season selection and model registry keys. Close 2D board can lazily rasterize actual weighted pedestrian poses and imported vehicle geometry, with one raster build per 120 ms, a two-million-pixel LRU and the existing model-load limits; legacy art remains fallback at distance, during load, and for action poses. Far WebGL sprites and complex park compositions remain separate legacy paths. No claim of full visual parity or device performance yet.

- Canonical skeletal palettes and interpolated gait palettes are grounded using evaluated sole-contact vertices. No additional full-pose residency: a small per-model index set is counted in the decoded budget. Production tests compare corrected palettes with independently evaluated reference poses, then check every adjacent-frame blend at idle/half/full gait for finite geometry and sole-height error. This addresses vertical grounding, not a complete stance-foot horizontal-lock solver or imported action clips.

- Runtime two-bone arm IK now applies to the actual imported weighted rig for close photo and umbrella actions, preserving body geometry and applying the same GPU/CPU palette path. Accessory anchors follow the calculated grip, and action blend values ease in/out during simulation updates. Production contracts exercise both arm actions on every rig. This is runtime IK rather than separately authored Blender action clips; visual approval remains required.

- Added automated shipped-asset inventory (per-ID SHA-256, geometry-only rounded-coordinate hash, bytes, triangles, rig, clip names, dimensions, provenance and orphan checks), published by CI. It rejects exact shape duplicates rather than treating every distinct file as unique art. Added controlled weighted photo/umbrella browser scenes and the physical device QA checklist in docs/phase-2-device-qa.md. User art approval and physical Android testing remain blocked; the inventory does not imply visual similarity approval.

## All-phase continuation — 9 December 2026

The owner continued implementation under the all-phase authorization in the
[master handover](living-sofia-master-handover.md) and
[CLI prompt](living-sofia-master-prompt.txt). This historical ledger's earlier
branch and no-release instructions describe the prior checkpoint only.

At baseline `580954024915b0ecf51c1705f4c53f6011504032`, the inventory CI TDZ
failure was reproduced and fixed by loading `imported-assets.js` before
`actorassets.js`. CI visual, contract and emulator evidence are tracked in the
[current Phase 2 results](phase-2-results.md) and
[persistent Living Sofia ledger](living-sofia-progress.md). Phase 2 remains a
release candidate until the clean all-asset Blender gallery is fully inspected,
the final regression gate is green, and the signed APK release is published
and verified. Earlier candidate gallery captures that include Blender startup
meshes are explicitly rejected as visual evidence.
