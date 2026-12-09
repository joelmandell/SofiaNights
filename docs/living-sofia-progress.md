# SofiaNights 4.0 — Living Sofia progress ledger

Updated: 2026-12-09
Current baseline: `580954024915b0ecf51c1705f4c53f6011504032` (`main`, equal to `origin/main` at start)
Published baseline: v3.26.1, Android versionCode 53
Latest baseline CI: [run 48331189883](https://github.com/joelmandell/SofiaNights/actions/runs/48331189883)

This ledger follows `docs/living-sofia-master-handover.md`. A task is complete
only when its listed evidence exists. CI and emulator evidence are kept
separate from human approval and physical handset measurements.

## Phase 2 — Advanced 3D assets and animation

**Status: candidate verified locally; main CI and release pending.**
**Baseline:** `580954024915b0ecf51c1705f4c53f6011504032`.
**Branch:** currently working from the baseline; phase integration and release
have not occurred.
**Required release:** next unused version after checking tags; proposed v3.27.0,
versionCode 54. No release URL or final SHA yet.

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
- [ ] Address remaining horizontal stance-foot sliding/cadence if visual and
  motion tests demonstrate it; current tests principally prove sole grounding.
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
- [ ] Push the phase branch, obtain green PR/main CI, integrate to `main`, and
  publish/verify the Phase 2 APK release. No Phase 2 release yet.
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
| CI state | Local full gate passed. PR/main CI and release workflow are pending |
| Current remote SHA | `580954024915b0ecf51c1705f4c53f6011504032` (pre-integration) |

## Phase 3 — Living traffic simulation

**Status: not started.** Baseline remains the completed Phase 2 release SHA.
Inspect current code/tests after Phase 2. Preserve shared graph, fleet and
renderer state. Required emulator, full contract, integration, and signed
release evidence pending.

## Phase 4 — Immersive first-person exploration

**Status: not started.** Required navigation, wayfinding, input and emulator
visual evidence pending. Preserve camera, save and step/GPS reward invariants.

## Phase 5 — Environmental effects

**Status: not started.** Required deterministic weather/time fixtures, quality
fallback, lighting and emulator visual evidence pending.

## Phase 6 — Citizens with daily routines

**Status: not started.** Required bounded deterministic routines, shared
navigation/boarding state, persistence behavior and emulator evidence pending.

## Next exact action

Commit the locally verified candidate, push the branch, merge after required CI,
publish and verify v3.27.0, then continue directly to Phase 3.
