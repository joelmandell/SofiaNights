# San Stefano late-arriving tram and road clearance — #11

The exact seed-0 city replay on 8beb5ae showed a southbound hatch on 671108369 → 1209298976 holding a junction claim while the westbound TM22 cab stopped inside the road vehicle's .06 exclusion. The car remained at s=7.425208 while the tram reported blocked; physical overlap was zero, but neither actor could safely continue. The actual held position blocked 63 of the .005-tile samples within the .06 padded remaining road sweep. The receiving link leads into 19790454; the five legal vehicle classes need protection into the first .32–.39 tiles of that receiving lane, based on the actual TM22 path and .08 pad. Semi routing is explicitly excluded by the existing sole-exit legalTurn/canLeave authority.

The correction retains the existing reservation union, includes exact padded fitted road poses over the short link and first .55 tiles of the receiving lane, and keeps ownership until that measured corridor is clear. It does not reduce the collision margin, release a conflicting claim or move a car backwards. An approach-only candidate was rejected because it merely moved the jam onto the receiving lane.

## Verification

- Unchanged baseline actual synthetic hatch starts 92.7/93/93.2 reproduced stalled actors (37+ seconds); 93.2 gave 751 padded-contact frames, no physical intersection. Farther 93.4 control cleared.
- New fixture actual Node: 23 cases, 20 legal five-class/four-arrival combinations, explicit forbidden semi route check, and two no-tram controls. Zero physical or .06 padded intersection; every legal road and rail actor cleared.
- Original full focused Node suites exited 0: junction strips (53,760 original checks), eastern tram merge, road/rail clearance, starvation, rush, road/tram recovery, through crossing, cross arm, junction queue, Evlogi and original full traffic.

Paired actual 360 s, 50 ms city replays, 21,600 candidate snapshots:

| Seed | Max car hold (s) | Road delay (s) | Junction clearances | Rail holds >=60 s |
|---|---:|---:|---:|---:|
| 0 | 88.75 → 78.80 | 8170.44 → 8012.86 | 3946 → 3965 | 8 → 7 |
| 1 | 83.30 → 83.30 | 8433.31 → 8433.31 | 3704 → 3704 | 8 → 8 |
| 42 | 110.45 → 110.45 | 9517.63 → 9517.63 | 3637 → 3637 | 12 → 12 |

Zero physical/off-road/motion flags or forced retirements across the candidate runs. The separate exact pre-change seed-42 extended replay to 540 s still shows car 3 held for 290.45 s and car 92 held for 288.75 s, with zero physical/off-road intersections over 10,800 snapshots. L281 therefore remains open; this is not a full Phase 3 sign-off or Android release.
