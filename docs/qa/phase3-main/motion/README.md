# Phase 3 traffic motion review · 27 December 2026

The owner selected browser visual review in place of emulator runs. These are local development captures from the changes between `6d86a18` and `45afb5d`, before the subsequent camera scale change. No Android run, physical handset performance or owner art sign-off is implied.

## Chromium

Run `python3 tools/capture-traffic-motion.py` from the repository root with Playwright Chromium and ffmpeg installed. Pass one or more scene names to repeat a subset. See `dist/traffic-profile/motion/` for the resulting JPG sequences, JSON and videos. The WebGL view uses a tracked camera and controlled scene setup. Each 768 × 432 clip contains 50 frames at 10 fps. Two 50 ms simulation steps separate the frames. Capture time cannot measure interactive FPS. Sidecars record the selected actor, pose and visible imported model counts. The police car uses procedural geometry.

| Scene | Observations |
|---|---|
| [Boarding](boarding.mp4) · [poses](boarding.json) | A passenger approaches the illuminated doors of N1 at the kerb, boards and disappears inside. Doors close before departure. The scene uses the journey fixture and advances the selected passenger and coach. |
| [Tram](tram.mp4) · [poses](tram.json) | Line 5 turns from Knyaz Boris I at Alabin. Poles briefly occlude the sign and body. Both remain visible on either side of the poles. |
| [Trolleybus](trolley.mp4) · [poses](trolley.json) | Line 9 runs beneath the paired wires with both collectors up. The street sign passes in front of the vehicle. |
| [Roundabout](roundabout.mp4) · [poses](roundabout.json) | Police car 13 enters the ring on 676214284 and exits onto 96645536. The fixture offsets the spawn seed by one to select this trip. |
| [Rain at night](night.mp4) · [poses](night.json) | An imported van waits with its brake and turn lamps lit then advances across the rails. Rain streaks are fine and sparse even with 620 rain ribbons in the draw counts. |
| [Crossing](crossing.mp4) · [poses](crossing.json) | A pedestrian with a crossing reservation clears 6-ти септември and releases the claim. A road sign briefly obscures the walker. |

Run `python3 tools/test-transit-chip-visual.py` for the [source changes](sources.jpg) and [readings](sources.json). Synthetic observations exercise simulation, mixed coverage, last known, offline fallback, recovery and cancellation at 430 × 900. Independently timed arrivals in Sofia remain outstanding.

## Blender

Run `blender -b -t 2 -noaudio --python-exit-code 1 -P tools/review-traffic-motion.py` with Blender 5, Node 22+ and ffmpeg. The [studio film](traffic-motion.mp4) shows 24 frames each of the executive saloon, city bus, trolleybus and tram at 12 fps. The [contact sheet](review.jpg) and [pose log](review.json) include the lamp, wheel, door and collector poses. The log records source GLB hashes. The exporter uses production triangle streams and controlled inputs. Lighting is from Blender, and the WebGL decal pass is absent.

The [comparison](comparison.jpg) shows why the fixed wheel covers and indicator inserts changed. The new rims stay visible while the tyres rotate, the signal fits the lamp, and the brake cluster changes with braking. The [comparison counts](comparison.json) preserve all 24 car poses and 72 identical transit frames. The coach doorway retains a dark recess and the tram skirt obscures much of the wheel. The tram body is rigid. Full steering lock still projects the outer tread up to .008 tile beyond nominal body half-width.

Film SHA-256 is `f97d9c067ba1ff0c8255fd065d604b8e03e8ccdde5b600357d1406696491ba1a`.
