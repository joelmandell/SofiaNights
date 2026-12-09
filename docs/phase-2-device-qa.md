# Phase 2 physical Android acceptance and visual review

**Status: BLOCKED — no authorized physical Android device was available to the chat reviewer.** This is an execution checklist, not measured evidence. Software Chromium/SwiftShader verifies the render path but cannot establish phone performance, thermal behavior, GPU compatibility or art approval.

## Baselines and safety

- Baseline release is 3.26.1. Use the existing compatible signing identity for a local upgrade build, never a new signing key, never uninstall or erase production data to force installation. Back up the city first; use an isolated test device or test profile where possible. Do not publish, tag, bump the version or rotate signing keys.
- Use the exact source SHA under test. Record phone model, SoC/GPU, Android version, Android System WebView version, resolution, refresh rate, graphics settings, ambient temperature and whether a charger is attached.
- See docs/phase-1.md and current tools/build-apk.sh for the SDK and signing requirements. Validate version and public certificate digest before installing. If a compatible local test build cannot be made, use the browser smoke suite only and retain the blocked status.

## Reproduce engineering evidence

```sh
git status --short
git rev-parse HEAD
node tools/phase2-inventory.js
for t in traffic walk live phase1 save assets pedrig homes vehicleassets posecache environment imported-actors; do node tools/test-$t.js; done
python3 tools/test-visual.py --out dist/visual
python3 tools/verify-version.py
adb devices
adb shell getprop ro.product.model
adb shell getprop ro.build.version.release
adb shell dumpsys webviewupdate
adb shell dumpsys meminfo bg.sofianights.app
```

Record actual package identifier from the manifest before using meminfo if it changes. For an authorized development APK verify its signing certificate, then install in the chosen safe test environment. Keep outputs and APK checksums in the private QA evidence directory; do not commit signing keys or private data.

## Visual review

Review actual screenshots and the live game, not illustrations. Examine all 76 assets in front/side/three-quarter views using the actual GLBs; verify anatomy and silhouettes, materials, skin and clothes, knees/feet, camera/umbrella grips, passenger/commercial/transit body differentiation and wheel contact. Mark failures by asset ID; a successful parse and unique position hash do not establish aesthetic quality. Compare starter city and dense fixture in board/overview/walking, portrait and landscape, day/night/rain/snow, close and far LODs, all residential families and bakery variants, actual street signs/stops, live and offline transit, roundabouts and passenger boarding.

| Scene | Pass/fail | Capture path | Notes |
| --- | --- | --- | --- |
| Asset review gallery (76 IDs) | pending | | |
| Starter board/3D | pending | | |
| Dense board/3D | pending | | |
| First-person walking/photo/umbrella | pending | | |
| Cars, buses, trolleybus, tram | pending | | |
| Parks, furniture, storefronts/signs | pending | | |
| Night, rain, snow | pending | | |
| Landscape, save/reload, fallback | pending | | |

## Performance and lifecycle

On the same device, test the baseline and final candidate under identical conditions. Warm up 30 seconds; measure >=60 seconds per scenario and a 5–10 minute dense walking/traffic soak. Use Settings -> 3D diagnostics (SofiaPerf/Sofia3D.diag) and Android System Trace/Perfetto where available. Record frame intervals p50/p95/p99, JS synchronous submission p95, draw calls, dynamic/static vertices, imported actors/triangles, decoded and GPU buffer bytes, pending loads, cache churn, process PSS and thermal state. 30 FPS sustained, p95 approximately 33 ms is the target from Phase 1; 60 FPS stretch. No benchmark claim until measured. JS heap, cache bytes and process PSS are different quantities.

| Scenario | Baseline FPS/p95 | Candidate FPS/p95 | CPU p95 | PSS | Pass/fail |
| --- | --- | --- | --- | --- | --- |
| Starter overview | | | | | pending |
| Dense overview | | | | | pending |
| Dense first person | | | | | pending |
| Rain/night | | | | | pending |
| Landscape | | | | | pending |
| 10 view switches + resume | | | | | pending |

Hard engineering limits: eight detailed imported people and eight detailed vehicles per frame, <=24,000 triangles per class, 24 MiB registry decoded typed buffers, 12 MiB combined skeletal/static/morph GPU buffers, <=2 in-flight actor loads and bounded board sprite cache. Verify these counters while walking through a crowded stop. Compare PSS after repeated view changes and a thermal soak; no uncontrolled growth. Confirm GPU-skinned actors actually render, and that capability-limited devices use the CPU fallback without a blank scene. Check sensor deny/resume, background/foreground, orientation, save upgrade and offline startup. Capture exact SHA and diagnostics report. If any gate fails, reproduce and fix before approval.

## Sign-off

Engineering contracts and browser smoke must be green at final remote SHA. Human visual review and physical device targets must be recorded independently; unavailable measurements remain BLOCKED. No release authorization is implied by QA completion.
