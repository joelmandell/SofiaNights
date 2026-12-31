# Phase 3 #11: isolated integration of late-arrival intersection protection

The primary local checkout contains Joel's existing commits
`8ee7ef4`, `1f2dad2` and `2d2ee46` plus separate untracked work.
This integration copies only the compatible source/test hunks into the
current remote main baseline `0d9e700`, after an exact no-fuzz scratch
application. It does not update, reset, stage, or push the primary
checkout. The rush-hour fixture from the local history is already present
in remote main (identical blob), so it is not replayed.

- Preserve existing protections and hold the waiting nose clear of the
  Gurko, Oborishte and Rakovski/Slavyanska skew-junction sweep. An
  already-inside car must still acquire the actual junction claim, without
  moving backwards.
- The Levski terminal feeder may reserve only its remaining real path
  against a simulated tram that has yielded to that exact actor; the
  existing road reservation remains intact. Separate live or simulated
  tram occupancy still blocks the reservable exit.
- Reproduce the baseline skew deadlock at node (48.16,45.07): in the
  seeded 160 s replay the crossing sedan held the junction at 72.65 s
  and two waiting approach vehicles intersected the 0.03-tile clearance
  sweep. The first longitudinal geometry scan showed 0.15 tile earlier
  staging clears these specific noses. The integrated patch uses Joel's
  already-authored, tested clearance, not an arbitrary timeout.

Exact candidate SHA-256 for `game/js/drivers.js`:
`1aa3e41afd4192a736629b8b35af9a806b19fde9ff3a2791375cc4c37f0b3708`.

Actual isolated Node passed the complete new opposing queue fixture
(576 trials, 41,850 ticks), Levski terminal queue fixture (108 cases,
119,394 clearance checks, 29,944 frames plus 18 tram/road pairs), the
15 November cross-arm fixture, six Botev short-link trials, the original
Botev northbound fixture (7,195,716 separation checks) and the original
large `test-traffic.js` (including 114 rush-hour cars, 2,280 full-fleet
poses and 2,847 checked poses, 18 boundary exits/admissions, 31,188
dense lane poses, safe crossing and retirement). Exact source and test
hashes were compared against the immutable remote base; only synthetic
fixture source changed in the scratch workspace.

Three actual deterministic 360 s calendar replays, seeds 0, 1, 42,
sampled every 50 ms, totaled 21,600 snapshots: all had zero physical
overlaps, off-road poses, abrupt translation/yaw flags or forced
stalled/map-closed/rail-blocked retirements. Max car waits were 88.75,
113.45, 110.45 s; coach road holds >=60 s: 0, 3, 0; rail holds >=60 s:
8, 8, 12. Seed 42's paired current remote baseline had max car wait
287.45 s and delay 12,965.73 s; integrated delay 9,517.04 s, and
junction clearances 3,135 -> 3,637. Road coach holds >=60 s fell 3->0;
rail holds remained 12, but road-crossing rail wait rose 102.3->171.05 s.
The improvement does not prove starvation elimination, and remaining
long waits must still be traced. No incompatible reservation is released
to satisfy a timeout.

The two remaining paired current-main baselines also completed in real Node:
seed 0 max wait 219.45 -> 88.75 s, road delay 10,609.42 -> 8,170.19 s,
junction clearances 3,606 -> 3,946, coach holds >=60 s 11 -> 0,
rail holds 8 -> 8 (road-crossing wait 190.45 -> 193.20 s).
Seed 1 max wait 149.80 -> 113.45 s, delay 9,081.05 -> 8,488.85 s,
junction clearances 3,607 -> 3,691, coach holds >=60 s 8 -> 3,
rail holds 11 -> 8 (road-crossing wait 383.65 -> 241.15 s).
All six 360 s runs used the same deterministic seed, 50 ms sample
and calendar fixture. Hosted complete verification follows publication.
This is not a new APK, and the published signed 3.29.0 tag remains
unchanged.
