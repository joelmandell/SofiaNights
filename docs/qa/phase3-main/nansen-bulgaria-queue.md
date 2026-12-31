# Nansen / Bulgaria short-link starvation (#11, L281)

On exact `c04e632f72e8103268079bfa1043f652df3df46f`, the 360-second seed-1
calendar replay held car:6 at (23.893694,91.515161) on way 882277033 with
a junction wait and car:76 at (23.694267,91.326349) on way 422219428 with
a queue wait, holding crossing 234800,915000. At t=313.55 the respective
stationary times were 27.75 and 26.20 s. Their padded contact did not
constitute physical overlap. The 0.45618-tile signal link cannot keep
even a sedan at its stop line clear of a southbound committed turn.

The existing short-link staging check (way 19790670 into 882277033)
was limited to half-body lengths >=0.30 tiles. Reuse its original
downstream-green and occupancy/reservation checks for all road bodies.
This is not a new wait-time override: committed boxes stay owned, traffic
guards remain in force, and no incompatible crossing is released.

## Verification

The standalone 2-car production-controller fixture held 118.60 of 120 s
before the change, no overlap. With the change both cleared the
intersection; longest continuous hold over the same 120 s was 8.35 s.
The committed `node tools/test-nansen-bulgaria-queue.js` fails on the
original source after 32 s on its first case, passes 72/72 on the candidate
(6 road bodies × 2 exits per approach × 3 starting offsets, 12,216
substeps, worst stationary period 5.70 s). It checks both original
actors, monotonic distance, physical footprints, intended receiving lanes
and release of the actual crossing claim. No actor is retired to hide a jam.

Exact existing regression tests also passed: `test-nansen-merge.js`
(60 cases, 12,712 steps), `test-nansen-turn-clearance.js` (58,032),
`test-nansen-bus-queue.js` (6,321), `test-coach-approach-storage.js`,
`test-bus-turn-clearance.js`, `test-bus-return-sweep.js` and
`test-junction-starvation.js` (open/closed alternatives, 70/86 s).

Each paired offline calendar replay used
`node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1`.
Exact fixture/dependency blobs matched the base Git tree; the candidate
was injected in memory into the same isolated Node harness without
touching the user's working checkout. Each run sampled 7,200 snapshots.
The driver's verified base blob is `04f13b8bc8847b7a2ffd77dd1c01db5c96efa854`.

| Metric | Seed 1 base → candidate | Seed 42 base → candidate |
|---|---:|---:|
| Physical overlaps | 0 → 0 | 0 → 0 |
| Off-road / translation / yaw flags | 0 / 0 / 0 → 0 / 0 / 0 | 0 / 0 / 0 → 0 / 0 / 0 |
| Car travel tiles | 15184.93 → 15204.22 | 14541.23 → 14530.57 |
| Road delay seconds | 8433.31 → 8423.63 | 9517.63 → 9519.22 |
| Worst car hold seconds | 83.30 → 83.30 | 110.45 → 110.45 |
| Peak stopped in lane | 5 → 4 | 5 → 5 |
| Coach travel tiles | 5762.51 → 5769.04 | 6054.05 → 6053.69 |
| Coaches held ≥60 s | 5 → 4 | 0 → 0 |
| Rail travel tiles | 3184.04 → 3184.04 | 3089.18 → 3090.08 |
| Rail road-crossing wait seconds | 241.15 → 241.15 | 171.05 → 161.15 |
| Rail holds ≥60 s | 8 → 8 | 12 → 12 |

Peak road fleet remains 96, 41 simulated rail actors, and no interior
forced retirements; all retirements during these replays were boundary
exits. Seed 42's travel/delay varies slightly in the other direction;
this is explicitly not a network-wide throughput improvement claim.
Both runs retain their previous worst queues. L281 remains OPEN for those
other holds, longer and rush-hour stress, and the final integrated gate;
no live ETA, APK or hardware acceptance is claimed here.
