# Phase 1 — stability and architecture

## Status

First implementation: bounded local frame telemetry; active-view rendering; centralized geographic and presentation scale constants; pure contract tests; offline browser visual smoke and optional baseline comparison; immutable release source and metadata/signature verification.

The geographic scale remains 25 m/tile. Art is deliberately enlarged and remains asymmetric: horizontal vehicle bounds and vertical presentation factors differ. The new WorldScale constants are a compatibility baseline, not a completed real-scale migration. Do not silently rescale roads, saves or buildings. Vehicle footprints continue to use VehicleGeometry. A future calibrated asset pipeline must unify all render and collision bounds.

## Running

```sh
node tools/test-traffic.js
node tools/test-walk.js
node tools/test-live.js
node tools/test-phase1.js
python tools/verify-version.py
python -m pip install playwright==1.51.0 pillow==11.1.0
python -m playwright install chromium
python tools/test-visual.py --out dist/visual
```

Visual captures cover the starter 2D and 3D city, walking, rain/night and return to 2D. They use a seeded random stream, block internet requests and verify camera restoration, unchanged world/economy, nonblank canvas and WebGL status. The report includes raw performance summaries. Software Chromium is not a representative Android GPU. Capture timings and actor animation can still vary. Compare to an approved capture set from the same runner/browser with `--baseline path/to/approved`; no approved screenshot baseline is committed yet. Never automatically bless a failed screenshot. Review visual artifacts before promotion. Add dense-city, migration, landscape and transit-intersection scenes next.

## Physical-device acceptance (manual, not measured here)

In Settings, open 3D diagnostics after spending at least 30 seconds in each view. Capture FPS, frame p95, CPU p95, draw calls, vertex counts, rebuild time and JavaScript heap if supported. The ring stores 240 recent samples per mode. CPU cost measures synchronous JS submission, not GPU duration; the optional JS heap is not whole-process memory. For process memory use `adb shell dumpsys meminfo bg.sofianights.app`. Use Android System Trace/Perfetto for GPU/compositor timing. Inspect a fresh and migrated city, dense city, portrait/landscape, low-end device, night/weather, sensor deny/resume and first-person camera clearance. Target >=30 FPS (p95 near 33 ms) on a representative device; 60 FPS stretch. No benchmark claim until device evidence exists.

## Release policy

Build only the exact triggering main revision. Release jobs are read-only until publishing, never push generated map data while building. Refresh OSM/GTFS datasets separately with existing tools, review and commit them before a release. Missing/fresh external feeds do not block offline play. Version in manifest, JS and build script must agree; verify signed APK metadata and digest. Require the existing signing key; never generate a replacement on a release runner. Publish only after local contracts and browser smoke pass. An existing tag is never overwritten. The release includes the source SHA and checksum.

Remaining Phase 1: actual GPU/device evidence; approved screenshot baselines; deterministic dense/migrated scenes; complete physical dimensions/actor scale contract and collision/navigation refinement; release reproducibility across runners and signing identity verification against previous APK.

## Follow-up validation

- First-person collision checks use a circular footprint against occupied/rival cells and oriented vehicle rectangles, not a center point. Manual walk pace is 1.6 m/s; step playback is capped at 2.2 m/s, with 0.75 m per step unchanged. The enlarged art scale is still a separate compatibility concern.
- Pre-road-v5 saves are backed up under `sofianights.save.v1.pre-road-v5` before subsequent autosaves can replace the original. Completed production and original build turns survive a round trip. This is not a general cloud backup or recovery UI.
- `node tools/test-save.js` validates an 80-building fixture across multiple types, version-4 road migration, custom yellow paving, completed production and retained backup. The browser suite now exercises the same fixture in portrait/landscape, dense walking, reload and hidden-Canvas suppression. Frame totals are monotonically counted independently of the bounded samples.
- Expanded screenshot captures are candidates, not approved goldens. Physical device and screenshot review remain required.

The release signing certificate is now pinned to the public SHA-256 digest recorded by the successful v3.26.0 build (run 48267192732). New APKs must match that certificate. Any intentional key rotation needs an explicit compatibility plan and pin review. The APK release trigger is restricted to build script version changes or manual dispatch to avoid attempting duplicate versions after ordinary workflow edits.

## Final engineering follow-up

- Loaded landmark assets no longer replace the active construction-site mesh before completion. Construction and finished states remain distinct in the chunk cache.
- Visual reports record native canvas dimensions and compare only against approved baselines of identical dimensions, preserving portrait/landscape aspect ratio. Existing unapproved images must not be silently promoted.
- Release v3.26.1 quality and signed APK workflows passed (runs 48269037765 and 48269037758). Subsequent commits need their own verification.
- Phase 1 acceptance is still open for reviewed screenshots, physical Android performance/sensors, and full presentation-scale calibration. Phase 2 can proceed in parallel on compatible asset infrastructure; do not claim device acceptance or a real-scale conversion.
