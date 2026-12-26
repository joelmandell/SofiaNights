# Phase 2 — Advanced 3D assets and animation

**State:** released as v3.27.0 from main source
`7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`.

## Baseline and implementation

- Baseline: `580954024915b0ecf51c1705f4c53f6011504032` (`origin/main` at start).
- Candidate: v3.27.0, Android versionCode 54.
- Inventory evaluation now loads generated manifest data before registry
  initialization, fixing the outstanding TDZ regression without skipping the
  audit. The 76 production GLBs are present and have unique geometry hashes.
- The trolleybus asset builder now adds two roof collector poles and contact
  shoes, making its body visibly distinct from a conventional bus. The model
  was rebuilt through the existing Blender generator and installer.
- Browser QA fixes reset weather bridge fixture state and assert visible bus
  poses rather than including layover vehicles. The controlled visual walkers
  now spawn in verified sidewalk space clear of traffic.
- Android supports sensor-following landscape. The landscape toolbar scales
  down at short viewport heights so all camera and view controls remain usable.
- Save schema and geographic coordinates are unchanged.

## Test evidence

- JavaScript syntax checks, 13 Node contracts, inventory, Python compilation,
  version verification, and the complete game browser suite passed.
- `tools/test-game.py`: 200 passed, 0 failed, no page errors, under both the
  local runtime and CI-pinned Python 3.12 environment.
- `tools/test-visual.py`: all 22 scenes passed with no page errors under the
  CI-pinned Python 3.12.13, Playwright 1.51.0 and Pillow 11.1.0, and again
  after the landscape toolbar change.
- Actor inventory: 76 total (36 pedestrians and 40 vehicles), all expected
  category counts, 2,100–2,832 triangles per asset, 76 unique geometry hashes,
  28,683,112 aggregate bytes, no missing or orphan assets.
- WebGL skinning was active in browser captures; measured decoded pose cache
  was 3,404,976 bytes, within the 12 MiB contract.
- Final full gate is retained at `dist/phase2-final-gate.log`; it includes all
  syntax/contracts, inventory, version check, 200 game checks, and 22 visual
  scenes. The latter two used Python 3.12.13, Playwright 1.51.0 and Pillow
  11.1.0; all passed with no page errors.

## Blender review

Blender 5.2.2 LTS rendered front/side/rear/quarter/detail/night views for all
76 production GLBs, plus five sampled walk frames for each pedestrian. Every
contact sheet and walk strip was inspected. The first long Blender process
reached the session limit on the final five trams; those were rendered
separately, and the complete 76-record index is checked against the asset
inventory. The final index is tracked at
`docs/phase-2-actor-review-index.json`; local captures are under
`dist/actor-gallery-reviewed/`.

Trolleybus captures show two distinct roof collectors. Actor proportions and
materials are consistent with the deliberately stylized source art; no missing
or malformed mesh was observed in the full sheet review. The exported full
walk cycle contains a wide full-stride pose; runtime samples the shorter
contact frames to avoid that extreme. Generator provenance for earlier
production assets remains Blender 4.5.17.

## Presentation scale reference

`WorldScale` deliberately separates 25 m geographic tiles from stylized actor
art. Vehicle sizes below are full dimensions derived from the shared
`VehicleGeometry` half extents; rendered height includes the shared height
factor. The equivalent metres are arithmetic conversions, not claims about
real vehicle dimensions.

| Profile | Length × width (tiles) | Rendered height (tiles) | Geographic equivalent (m) |
|---|---:|---:|---:|
| Sedan/taxi/police | 0.350 × 0.140 | 0.176 | 8.75 × 3.50 × 4.40 |
| Hatchback | 0.310 × 0.140 | 0.179 | 7.75 × 3.50 × 4.15 |
| Van | 0.410 × 0.160 | 0.246 | 10.25 × 4.00 × 6.15 |
| Semi | 0.610 × 0.170 | 0.311 | 15.25 × 4.25 × 7.78 |
| Bus/trolleybus | 0.680 × 0.190 | 0.407 | 17.00 × 4.75 × 10.18 |
| Tram | 1.280 × 0.290 | 0.410 | 32.00 × 7.25 × 10.25 |

Walking eye height is 0.208 tile (5.20 m by geographic conversion); imported
pedestrian models use a 0.245 scale factor, stride distance is 0.75 m (0.03
tile), and manual walking speed is 1.6 m/s. These values expose the existing
stylized art scale mismatch; no save or projection rescaling is part of this
phase.

## Android emulator

- Installed signed candidate `dist/SofiaNights-3.27.0.apk` over the existing
  v3.26.1 install, without uninstall or clearing app data. Package reports
  versionCode 54/versionName 3.27.0; first install time remained unchanged.
- Exercised portrait and landscape overview, entered first-person in landscape,
  moved and looked, exited, force-stopped and relaunched offline. The saved
  city remained visible offline. The first immediate relaunch capture contains
  a transient translucent overlay; a settled capture is clean. This overlay
  should be reproduced on a final repeat before classifying it as a stable
  defect.
- Emulator is an API 34 Pixel 6 AVD with WebView 113.0.5672.136 and Intel UHD
  Graphics 630 host rendering. This is not a physical handset or a device
  performance measurement. Physical-device sensor accuracy and owner visual
  approval remain pending.

## Candidate package

- APK: `dist/SofiaNights-3.27.0.apk`
- SHA-256: `35c8d594ab8b573c1551cf758d1c040460322e8a47b1ff0f80637f66fade6043`
- Existing signing certificate pin: `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`
- Release notes: `docs/releases/v3.27.0.md`
- Signed release workflow: [run 48356802856](https://github.com/joelmandell/SofiaNights/actions/runs/48356802856).
- Published release: [v3.27.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.27.0).
- Published APK: [SofiaNights-3.27.0.apk](https://github.com/joelmandell/SofiaNights/releases/download/v3.27.0/SofiaNights-3.27.0.apk), SHA-256 `e1ef3ea76a34520c28314735f8bdef412494cbb5f59b416e59c23cf0046e5c65`, size 23,064,141 bytes.
- The downloaded published APK checksum, source SHA, package/version, and pinned signing identity were verified; that exact APK was installed over the existing emulator app.

## Remaining sign-off

Physical handset performance and owner visual approval remain pending; no
physical handset was available. These are separate from implementation/release
completion.
