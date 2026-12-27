# Han Krum: trolleybus already past its protecting line

Issue #11, L281. Baseline `509236623b80db13fee13a6ffe891ad94d231925`. The actual seed-1 line 2 trolleybus had a 132.7 s wait at mapped node (42.41, 68.78), beginning as a downstream hold at 227.35 s. Its exact position is 0.385 tiles before route event 89.6587821122331. A northbound hatchback obtained the junction reservation and then could not move through the trolleybus body. The trolleybus waited for that claim; a second car joined the queue. Both remained stopped through the 360 s window. The existing protective line assumes a newly arriving westbound trolleybus, not a bus that has already crept closer while waiting for downstream space.

The narrow fix checks the current westbound trolleybus pose against the actual northbound receiving sweep before granting a **new** claim. Only the affected forward 690327060 to reverse 111639651 movement and near-node westbound trolley event participate; existing claims and other legal turns keep their existing behavior. No arbitrary timeout, no new stop line, no moving or reversing an actor, no relaxed clearance.

## Verification

Node 24.24.0, isolated exact-source snapshots. The new `node tools/test-han-krum-occupied-trolley.js` fails on baseline at the first incorrect road claim and passes six candidate cases: sedan, van and police with the real line 2 path; its network return path; ordinary approach .84 tiles; compatible westbound road turn. Each runs 200 x 50 ms steps with road/rail-vehicle and road-queue physical overlap assertions plus actual movement. In the occupied northbound cases the trolley travels 5.60 tiles, road leader 4.25–4.31 and follower 3.73–3.84, all clear. Original `test-han-krum-crossing.js`, `test-han-krum-trolleybus.js`, `test-han-krum-yield.js` also exit 0.

Paired exact commands: `node tools/replay-traffic.js 360 1 --calendar --sample-steps=1 --summary --watch-car=44 --watch-car=79 --watch-bus=sim:trolleybus:2:shape:c9niww:0:0`. Both exit 0; 7,200 snapshots each. Baseline trolley bus wait begins 227.35 s and is still present when the replay ends; candidate resumes 228.45 after 1.10 s. Car 79 is trapped baseline from 228.95 s until end; candidate yields 228.35 and resumes 230.10 with a legitimate claim. Car 44's 119.15 s baseline following hold also leaves the ten longest waits. This measured full-replay improvement is independent of the focused fixture.

| Metric | Baseline | Candidate |
|---|---:|---:|
| Physical overlaps | 0 | 0 |
| Car / bus off-road | 0 / 0 | 0 / 0 |
| Motion anomaly flags (nine classes) | 0 | 0 |
| Tram-block retirements | 0 | 0 |
| Car travel tiles | 14633.83 | 14808.16 |
| Aggregate car delay s | 9363.24 | 9081.05 |
| Junctions cleared | 3568 | 3607 |
| Coach travel tiles | 5574.92 | 5653.41 |
| On-road coach holds ≥60 s | 10 | 8 |
| Rail holds ≥60 s | 11 | 11 |
| Maximum car wait s | 149.80 | 149.80 |

Remaining waits elsewhere still need investigation; L281 stays open. No new Android release or device claim. Baseline drivers SHA-256 `e2a4a525ae3920d84d685168fe026d05b80c7535737537c665cb32b3224722e5`; candidate `abdc393b6ae437147c68085fe46b29ad8d2380adc10d9f8d5e47768eb7fc1bad`.
