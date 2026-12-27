# Phase 3 — Living traffic results

**Status: in progress; not release complete.** This report records the current
beta checkpoint and the unresolved gates. The published beta is a development
snapshot, not a phase sign-off.

## Baseline refreshed 18 December 2026

| Source | Commit | Android version | versionCode |
|---|---|---|---|
| main | 7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3 | 3.27.0 | 54 |
| phase3/living-traffic | 6463fbc256ca2c28bf56373377a56d190c3887db | 3.28.0-beta.31 | 85 |

The [published Android beta](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.31)
predates the latest traffic fixes. The version fields alone do not identify
the tested code. Signing configuration was unchanged during this refresh.

The Phase 2 inventory rerun found **112 unique geometries** with no duplicates.
The original 76 comprise 36 seasonal pedestrians and 40 vehicles. The other
36 are close-up pedestrians. Total asset size was 61,758,492 bytes and the
triangle count ranged from 1,544 to 15,360 per model.

Five 480-second calendar replays at 20 simulation steps per second sampled
contacts at 1 Hz with seeds 0, 42, 1, 8099 and 5170. There were 16 car–car and
12 car–bus overlap samples. No bus was held on the road for a minute, but
95 tram holds lasted at least a minute. The longest lasted 97.65 seconds.
Sampling can miss shorter contacts. These results leave clearance and queue
recovery open.

[Quality run 50232905699](https://github.com/joelmandell/SofiaNights/actions/runs/50232905699)
passed on ccc8d72. Subsequent changes require separate verification.

## Live arrival playback lag, 18 December 2026

A displayed vehicle can still be before a platform after a matched observation
has passed it. The panel now projects the latest matched observation onto
the run and excludes passed stops. When the displayed and observed positions
agree on the approach, the panel can show the spread between estimates from
those positions. This is a playback range, not a statistical confidence interval.
The forecast keeps the existing speed, age, dwell and road signal allowances.

For tram predictions available from both calculations, mean absolute
disagreement with operator predictions changed as follows.

| Capture start UTC | Paired predictions | Display pose | Latest matched pose | Latest pose earlier than operator |
|---|---:|---:|---:|---:|
| 03:15 | 8 | 93 s | 58 s | 1 |
| 06:22 | 12 | 118 s | 87 s | 2 |

These comparisons use unrounded seconds at the lower end of the displayed
range. The operator can revise its predictions. Neither sample contains
independent measurements of actual arrival times.

## Morning transit observations, 18 December 2026

Four paired Sofia Traffic vehicle-position and trip-update snapshots from
06:22 UTC onward contained 2,567 accepted position observations. Of 2,551
with a compatible trip update, 2,456 named the first future arrival at the
observation time. The other 95 differed. These feeds can update asynchronously.

The local GTFS calendar generator now indexes the names and serving route
IDs of 139 central platforms from the same pinned archive as the calendar.
The panel labels a matched stop as reported when onward direction is unknown.
The stop ID alone cannot establish direction, actual arrival or remaining time.
A missing service date permits lookup by observation date for name validity
only. Stale and held observations receive no reported stop label.

| Central observations | Count | Stop and route matched | Matched position pairs |
|---|---:|---:|---:|
| Tram | 161 | 151 | 109 of 117 |
| Trolleybus | 90 | 74 | 49 of 61 |
| Bus | 67 | 54 | 37 of 42 |

Run `node tools/audit-live-transit.js` with local position captures in
receive-time order, preserving modification times. On 23 changed forecasts
the speed cap reduced distance overshoots from 15 to 10 but increased mean
absolute distance error from 67.5 m to 88.1 m. In a separate comparison
of 14 tram predictions the game averaged 124 seconds later than the operator.
These are prediction comparisons. Actual stop arrival accuracy remains open.
The game continues to request vehicle positions only.

## Lane and signal sources, 18 December 2026

Run `node tools/audit-traffic-network.js` and inspect `networkSources`.
Each road row describes a directed edge. A single OSM way can contribute
many edges. The 1,766 rows use 983 tagged lane totals and 783 class defaults.
The game assigns directional lane counts as follows.

| Basis | Directed edges |
|---|---:|
| Tagged total used on a one-way or ring | 566 |
| Inferred split on a two-way road | 618 |
| Other inferred allocation | 541 |
| Reduced for clearance | 41 |

Painted roads appear separately under `paintedAccess.paintedSources`.
Their lane counts come from the game. Turn rules are simulated. The graph
contains no OSM turn-restriction relations.

The 9 December OSM signal snapshot contains 165 nodes. The game used 149
to locate 67 controllers. Eight matched junctions too close to an existing
controller and eight had no junction match. Inspect `signalSnapshot.suppressed`
and `signalSnapshot.unmatched` for their IDs. Source node direction is retained
when supplied. The game infers which approaches receive heads and where
to place them. All timing is simulated, including the coordinated Botev pair.
The snapshot provides no measured green intervals. Without the snapshot
the game infers controllers from topology and reports no OSM observations.

## Central network audit, 14 December 2026

Main was 7a05e0a and the phase branch was ebc7826 before this check.
[Beta 23](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.23)
shipped from b9a7aa4 with versionCode 77. The latest
[release workflow](https://github.com/joelmandell/SofiaNights/actions/runs/49167804359)
succeeded. The changes below are unreleased.

The current `node tools/audit-traffic-network.js` run covers the central
board. It found 1,372 nodes, 1,766 directed edges, 64 weak components,
2,217 available sedan turns and 326 projected rail pairs. A projected
intersection alone does not establish a physical crossing. The audit
checked 265 road and 171 rail stop events with no invalid positions,
duplicate run IDs or missing marker assignments under its alias rules.

The separate painted-road fixture at (56,42) added two directed edges
and removed none. Four transitions between mapped and painted edges
allowed sedans. None admitted semis, buses or trolleybuses. The detailed
edge pairs are in `paintedAccess`. This is a local connectivity check.

The OSM lane and route metadata timestamp is 2026-12-09T21:20:55Z.
The original road and tram geometry dates remain unknown. The GTFS
checksums in tramroutes.js describe boundary updates. The bundled
graph supplies simulated turn rules and signal timing. It does not
include OSM turn-restriction relations.

[Staged Chromium view of route 79 and a waiting semi](visual/traffic/zletovo.png).
Both Zletovo and Byalo More passed the stop-line sweep for six vehicle
classes against intersecting bus and trolleybus runs. The 240-second
calendar replays for seeds 0, 1 and 5170 changed from 81, 81 and 102
contact samples to 80, 82 and 98. Seed 1 gained one car pair. Longest
car waits remained 134.4, 83.0 and 71.5 seconds.

## Directed boundary access, 13 December 2026

Fetched main at 7a05e0a and phase3/living-traffic at 57cf5a4. The last
published build was 3.28.0-beta.17 (71) from 2522b8a, with successful
[release checks](https://github.com/joelmandell/SofiaNights/actions/runs/49105106858).
The turnout work in f3e8046 follows that release.

Run `node tools/audit-traffic-network.js` and inspect `directedAccess`.
The audit follows incoming edges through the game's legal turns. Twin
reversals are considered only when there is no forward option. It counts
a possible path to the perimeter even if a queue currently blocks it.

| Vehicle | Eligible edges | Turns | Entry edges | Entries without exit | Edges reachable from entry | Of those, no exit |
|---|---:|---:|---:|---:|---:|---:|
| Sedan, hatch, van, taxi, police (each) | 1766 | 2217 | 63 | 10 | 1480 | 177 |
| Semi | 682 | 756 | 23 | 2 | 655 | 33 |

The report includes stable edge IDs for the stranded branches. Entry counts
precede body-length, lane and occupancy checks. The unedited map uses the
bundled OSM geometry with unknown original date and lane metadata dated
2026-12-09. Turn and width rules are simulation assumptions. Static
reachability cannot establish swept clearance or a real-world restriction.
A local vehicle can circulate inside a disconnected neighbourhood.

## Current static network identity/integrity audit (12 December 2026; partial)

`Drivers.identityDiagnostics()` and `node tools/test-traffic-units.js` now
audit the production directed road graph without changing numeric runtime UIDs.
The current generated graph has 1,372 junctions and 1,766 directed edges; every
junction and edge has a unique stable ID, all endpoint adjacency references
are consistent, and all edge geometry is finite and positive. The graph
contains 1,128 one-way directed edges, 22 directed roundabout edges and 64
weakly connected components. The 25 m/tile and game-time/visual-time contract
also passes. These are source graph counts, not evidence that every component
is correctly connected to the street network or that a route is reachable.

The generated OSM header reports 2,299 street ways, 1,456 named ways, 9
roundabout ways and 77 bus route relations; the generated bus stop table has
67 records. `signals-data.js` records its OSM snapshot time as
`2026-12-09T08:15:29Z`; the bus route-name mapping records the GTFS fetch time
as `2026-12-09T08:27:05.179707+00:00`. The generated road file has no source
extract date, and `tramroutes.js` has no feed snapshot timestamp, so those
source dates cannot be verified from this checkout.

Important audit gaps remain: `SOFIA_BUS` route IDs are constructed from
route-array/run indexes; OSM route relation IDs are discarded by the generator.
The road graph keys junctions by projected coordinate and the generated ways
do not preserve bridge/tunnel/layer tags, so grade-separated crossings may be
merged as junctions. `make-roads.py` also supplies class-based lane defaults
when source `lanes` tags are absent without per-way provenance. Legal turn
restrictions, disconnected-component causes, bus shape/stop membership and
custom-road graph effects are not covered by this count-only audit. Do not
mark the full network-audit item complete from these results.

Focused verification: `node tools/test-traffic-units.js` passed with
`badAdjacency=0`, `invalidPose=0`, 1,372/1,372 stable node IDs and 1,766/1,766
unique stable edge IDs. The full route/reachability, grade-separation,
turn-restriction, source-date and bus-run identity audit remains open.

## Baseline and release checkpoint

- Development branch: `phase3/living-traffic`; pre-report documentation
  checkpoint `d9dad0b` (11 December 2026); beta 4 source: `acf092fe864669115625ff6afe9eac930d403207`.
- `main` remains at the Phase 2 merge; Phase 3 is not merged to main.
- Published release: [v3.28.0-beta.4](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.4), Android versionCode 58.
- Existing signed workflow: [run 48671159334](https://github.com/joelmandell/SofiaNights/actions/runs/48671159334). It passed source/version validation, the CPU contract job, browser visual gate, signed APK verification and no-overwrite publication.
- Published APK SHA-256: `4450f05308e2dccbcff39fa5e2809289bc25b153ca92b53c6d883396ca7ba3da`. APK, checksum, signing certificate pin, alignment, version and source SHA were checked against the workflow artifact and release metadata.
- The current quality workflow CPU block (78 commands) and browser visual block (17 commands) passed on the beta 4 source. `tools/test-game.py`: 201 passed, 0 failed, no page errors. A controlled nine-stage Chromium live handoff run also passed. All screenshots and detailed records are linked in `docs/living-sofia-progress.md` under the beta 4 entry.
- Browser runs used Chromium/SwiftShader. No Android emulator was run for beta 4, and no device FPS, traffic stress safety or phase completion is claimed.

## Coordinate, geometry and time units (current source audit)

The production convention is continuous simulation `(x, y)` in **tiles**;
`GRID = 96`, each tile represents **25 m**, and geographic conversion is
WGS84 through `geoToTile` / `tileToGeo`. Road route points, graph edge lengths,
vehicle route distance, lane offsets, stop distances, and `StreetGeometry`
queries use tiles. The integer board arrays are occupancy/reservation masks;
continuous street and rail paths remain the physical geometry.

`VehicleGeometry.size(kind).l` and `.w` are **center-to-edge half-extents in
tiles** used by the oriented rectangle collision checks. For example, a bus is
`l=.34`, `w=.095`, while a tram is `l=.64`, `w=.145`. `.h` is a vertical
presentation dimension, not another road half-extent. The imported/procedural
body height also applies `WorldScale.vehicleHeightFactor` and profile styling;
that art is intentionally enlarged and must not be used as geographic
vehicle length. Shared collision/clearance entry points are
`VehicleGeometry.contains`, `intersectsDisc`, `roadClear`,
`StreetGeometry.carriageway`, `StreetGeometry.width`, and the indexed
`StreetGeometry.custom` / `game.road` checks. `roadClear` samples a 3×3 set of
oriented footprint points; it is not by itself a continuous swept-body proof.

Simulation values use these distinct clocks:

- `Game.vt` is visual/simulation time in seconds. The main RAF caps each frame
  to 0.1 s. Drivers then subdivides an update into at most 0.05 s steps and
  bounds one call's catch-up to 5 s; this is neither UTC nor the economy clock.
- `Game.t` is the turn-owned in-game calendar measured in game seconds. One
  `endTurn()` adds `TURN_SEC` (20 seconds); `dayTime()` maps 420 game seconds
  to a game day. Ordinary visual updates do not advance it.
- GTFS header and observation timestamps are Unix UTC milliseconds after
  protobuf seconds are converted. `Date.now()` freshness, playback and
  cancellation deadlines are milliseconds. These timestamps never advance
  `Game.t` or vehicle movement directly.

Car `v` / `speed`, bus `v`, and simulated tram `Trams.SPEED` are **tiles per
visual simulation second**. Convert to metres per second only when presenting
or comparing against metre-based observations (`metresPerTile × tiles/s`).
GTFS-RT `VehiclePosition.speed` is **metres per second**. Live bus ETA converts
remaining route tiles to metres before dividing by its bounded live speed;
simulated tram ETA divides tile distance by its tile/second speed. The current
live ETA is a conservative fixture estimate with fixed dwell/margin terms, not
a measured Sofia arrival guarantee. No car acceleration value is exposed as a
physical SI acceleration: its per-step speed relaxation coefficients are
simulation tuning parameters.

`node tools/test-traffic-units.js` now checks the tile/metre round trip,
collision half-extents, a sampled simulated-bus speed conversion, and the
separation of visual seconds from the 20-second turn calendar. It is included
in both quality and signed-release contract workflows. This documents current
semantics; it does not claim that every OSM/GTFS topology or vehicle trajectory
has been audited or proven safe.

## Phase 3 work verified at this checkpoint

The existing branch provides the directed road graph, simulated cars/buses/trams,
turn and signal behavior, live GTFS matching and fallback, partial-feed
handoffs, stop/boarding foundations, traffic demand and diagnostics. Beta 4
removes alpha fades from presented bus/tram lifecycle and live/sim handoffs;
the actual controlled browser handoff verified opacity 1 in incoming, live,
blocked, stale and retry stages. Traffic remains a shared simulation read by
Canvas and WebGL. See the Phase 3 issue and the linked detailed experiments for
individual contract scope; these foundations do not satisfy the remaining
safety and coverage criteria below.

## Open release gates

1. **Startup and queue overlaps:** production initialization currently creates
   153 simulated buses at fixed route fractions without cross-route admission.
   An instrumented fresh-world snapshot found 127 overlapping bus pairs; the
   first live-handoff corridor capture found 16 nearby overlapping pairs. This
   is a reproduced gameplay/rendering defect.
   Reproduce the full-board snapshot with
   `node tools/diagnose-bus-startup-overlaps.js`: 126 of the 127 pairs are
   aligned in the same direction, one pair is opposing, and none cross at an
   angle. The overlaps involve 66 route runs. This narrows the primary defect
   to service vehicles sharing corridor positions at initialization; it does
   not by itself prove a collision-free schedule or fix.
2. **Admission safety and liveness:** isolated admission approaches reduced
   sampled bus overlaps, but failed unchanged traffic-suite cases or left
   coupled junction owners/deadlocks unresolved. The matched 300-second
   admission candidate also had fewer initially visible buses. No candidate is
   integrated; see `docs/living-sofia-progress.md`, “Bus queue and initial
   admission investigation” and following entries.
3. **Mixed traffic:** opposing bus/tram guards and fixed lateral offsets have
   been rejected where they trade overlap for permanent stand-off, discontinuous
   poses or new car/transit conflicts. They do not prove route-wide swept-body
   clearance. Do not copy these isolated candidates into production.
4. **Network/service coverage:** many clipped bus runs lack an in-board return
   path, and route-specific terminal behavior must remain source-backed. Do not
   invent connectors or turnbacks. Custom-road connectivity and several
   lane/connector/turn restriction targets remain incomplete.
5. **Stress and platform evidence:** broad multi-seed safety/throughput and
   bounded-resource acceptance is incomplete. The beta 4 browser gate does not
   replace the required rush-hour, crossing, stop/offline/live emulator visual
   review. Physical-device performance is unmeasured.

## Next implementation gate

Continue from the startup-overlap reproduction, preserving all 153 stable bus
identities, all existing fleet/route coverage, the actual vehicle and crossing
claims, and every unchanged traffic assertion. A proposed admission, spacing or
routing change must be tested against a matched baseline for startup overlap,
continuous swept clearance, blocked service, junction reservations, pedestrian
crossings, route coverage, progress/fairness and multi-seed traffic. Keep failed
trials isolated and document why. Only integrate a candidate that improves the
end-to-end transport state without introducing a safety, service or liveness
regression; then run the full CPU and browser suites before the next checkpoint.

## Phase completion checklist

- [ ] Resolve known startup and queue bus overlaps without losing service,
      actor identity, cross-traffic safety or progress.
- [ ] Complete route/lane/turn/signal/crossing/stop behavior and remaining
      source-aware live-feed/ETA requirements in issue #11.
- [ ] Pass deterministic multi-seed safety, coverage, recovery and resource
      evidence; no known critical transport regression.
- [ ] Complete browser and Android APK visual verification at traffic stops,
      crossings, rush-hour, multiple vehicle types and offline/live transitions.
- [ ] Integrate tested Phase 3 work into main, increment version/code, publish
      and verify a unique signed phase release; then continue to Phase 4.

### Isolated lane-offset follow-up (not integrated)

The 11 December route-aware offset experiment is recorded in the progress
ledger. A smoothed source-route tangent and one validated route-wide offset
cleared the focused trolleybus 5 / bus 84 encounter (zero sampled overlaps,
zero swept road/pair misses, max sampled step 0.06371 tiles), but its unchanged
full traffic contract had 59 off-road bus samples in 9,160. A bay-target
variation reduced that to 11/9,160 while retaining the focused pair result.
Remaining instrumented failures include bus route `84:35:0` at a nominal
travel pose and `N3:43:0` / `N3:44:1` / `N4:45:1` around bay entry or route
starts. The candidate is rejected. It must also be tested through road-geometry
revision and custom-road mutations; no production traffic code was changed.

### Opposing-corridor follow-up (still not integrated)

`docs/living-sofia-progress.md` records route-aware offset trials through trial
22. The balanced opposing-corridor candidate passed the unchanged traffic
suite (9,160/9,160 bus road-clear samples), boarding safety and focused 5/84
swept encounter; it still leaves 126 initial bus-pair overlaps and adds 0.633 s
to the measured first traffic update in the same Node harness (1.588 s versus
0.955 s production baseline). Its full-game browser run hit the pose-sensitive
bay-shift assertion (`0.055` versus the fixture's `>0.1` requirement), as did
a run of the existing production browser suite. The browser test needs a stable
stop/pose fixture before it can distinguish a route-lane candidate regression
from this baseline failure. More aggressive lane-offset/greedy-cover variants
reintroduced off-road poses and were rejected. No production transport code
changed; startup overlap, bay pull-in quality, route safety over the fleet and
browser visual approval remain open.

### Bounded global bus-spacing follow-up (11 December 2026; isolated)

Candidates remained in ignored `dist/bus-range25-trial/` and
`dist/bus-range3-trial/`; production files are unchanged. The ±2.5 tile search
still has one same-direction startup overlap (bus 84 run 36 / bus 604 run 65)
and passes `test-traffic.js` and `test-boarding-safety.js`. The ±3 search
clears startup overlaps (0/153) and passes the same contracts. In a matched
300-second replay, the ±3 candidate reduced bus-bus overlap samples from 5,603
to 3,305 and red-line samples from 63 to 47, with zero sampled off-road car
or bus poses. It also reduced car travel 6.3% (6,519 to 6,107 tiles), raised
delay 5.7% (12,430 to 13,144 seconds), reduced junction clearances 5.4%
(1,399 to 1,323) and increased reroutes from 155 to 347. This is a material
traffic progression regression, so the candidate is rejected and not
integrated. The startup-overlap defect remains open; a safe, service-preserving
schedule is still needed.

### Multi-seed startup-spacing candidate review (11 December 2026; rejected)

The bounded bus-spacing implementation at `86a33c0` cleared the baseline 127
initial SAT overlap pairs and passed traffic, boarding, hosted CPU contracts,
and hosted/browser visual verification. A matched 300-second replay across four
controlled car-spawn scenarios (default, 1, 8099, 5170) found bus-bus contact
samples lower in every scenario (about 35–51%) and zero off-road sampled poses.
It also increased unique car-tram contact pairs in three scenarios (324→320,
329→377, 348→387, 273→314), increased red-line samples in one (82→88), and in
one scenario reduced travel 6.0%, increased delay 6.2%, and reduced junction
clearances 5.1%. Since the traffic-flow and crossing results vary and include
safety regressions, this candidate is rejected despite its improved bus-bus
spacing. The minimal-offset alternative leaves one crossing trolleybus overlap.

The driver change and the strict zero-overlap CI gate were reverted on the
Phase 3 branch. The current startup-overlap diagnostic is again descriptive;
current code still has the known initial fleet overlap. The hosted run
[48707467074](https://github.com/joelmandell/SofiaNights/actions/runs/48707467074)
passed for the candidate commit but is not evidence that the restored current
branch passed that workflow revision or that the candidate is safe. No version
bump/release was made. Continue with a spacing or dispatch strategy that
preserves car-tram safety and progress across the full fleet.

### Rollback after multi-seed traffic review (11 December 2026)

Restored baseline bus placement in commit `8538b49` after the bounded spacing
candidate raised unique car-tram pairs in three of four matched scenarios,
raised red-line samples in one, and reduced traffic progression in another.
The candidate was never released. Its strict zero-overlap workflow step was
removed; `tools/diagnose-bus-startup-overlaps.js` remains descriptive and
reproduces 127 overlapping pairs among 153 buses. Post-rollback
`test-traffic.js` and `test-boarding-safety.js` pass, including 9,156 on-road
bus samples and maxStuck 29.6 s. The browser suite and candidate's hosted CI
success do not negate the replay regressions. The owner was updated in
[issue #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7609528688).
The initial bus overlap remains unresolved and no release was made.

The restored source at `dd666ce501206656ab713eda7fca397c98d08262` passed both
jobs in hosted quality run [48711285509](https://github.com/joelmandell/SofiaNights/actions/runs/48711285509).
The 127 startup overlap baseline is still present by design pending a
multi-seed safe solution.

### Simulated tram identity follow-up (11 December 2026)

The production `Trams.list()` snapshot now exposes a stable `id` and
`vehicleId`, plus the source-backed route ID and clipped run ID, for each
simulated tram. IDs derive from the generated GTFS route ID and stable path/run
slot, not the current array order or presentation frame. A real-module contract
checks all 84 current simulated trams have unique IDs and that every ID stays
unchanged across movement updates. Tram stop-event/partial-feed, admission,
live occupancy, traffic and boarding contracts pass, and the full Chromium
game suite reports 201 passed with no page errors. This closes the missing
snapshot identity item only; live vehicle keys, source transitions and the
startup bus overlaps remain open.

### Current startup-overlap geometry and bounded-search follow-up (11 December 2026)

Re-ran `node tools/diagnose-bus-startup-overlaps.js` on the current branch and
expanded the maintained report with route distance/fraction and cross-route
projection fields. It still finds 127 overlaps among 153 buses: 126 same
direction and one opposing, across 66 route runs. 117 pairs have symmetric
cross-route centerline distances under 0.1 tile and differing by less than
0.005 tile; 106 pairs occupy route fractions within 0.001. This supports a
shared-corridor phase coincidence as the dominant source, while retaining the
separate opposing pair and the remaining nonmatching contacts as distinct
cases.

An ignored local search trial (`dist/bus-local-headway/trial.js`) tested
increasing per-bus along-route displacement bounds using the prior production
footprint predicate. A 0.5-tile bound left 102 pairs; 1.5 tiles left 13; 3
tiles left four. A 8-tile search cleared all 127 but shifted 63 buses by 83.792
tiles total (0.5477 tiles per fleet member, maximum 4.251 tiles for one bus).
This changes scheduled route positions substantially and does not establish
long-motion safety or traffic-flow quality. No candidate was integrated. The
next candidate must schedule buses within the actual shared corridor and keep
each correction bounded to a defensible service headway; it must still pass
the unchanged traffic contract and matched multi-seed safety/flow replay.

### Weighted startup-clearance candidate (11 December 2026; rejected)

An isolated current-source optimizer retained all 153 bus IDs and searched
each conflicting bus's existing route within 8 tiles of its starting pose in
0.05-tile increments. It required road-clear poses, a 0.045-tile SAT clearance
margin from other buses, and penalized positions near that route's stops and
signals. It moved 63 buses (mean absolute shift 0.581 tiles across the fleet,
95th percentile 3.551, maximum 4.850) and removed all 127 initial overlaps;
the initial 0.001-second update also had zero bus overlap. The unchanged
`node tools/test-traffic.js` suite passed in this candidate, including the
9,158 bus-road-clear samples, dense lane sweep, crossings, red waits, tram
junction and recovery cases.

The matched 300-second CPU replay failed the no-flow-regression gate. For car
seeds 0, 1, 5170 and 8099, candidate/baseline travel tiles were 6,903/7,956,
7,618/7,660, 7,884/7,984 and 7,355/7,758; aggregate car travel fell 5.1% and
aggregate delay rose 4.5%. Seed 0 alone lost 13.2% of travel and gained 12.1%
delay. Bus-bus contact samples fell from 5,317/4,199/4,261/4,410 to
3,504/2,629/2,447/2,794, but bus–tram contacts slightly rose in some seeds.
All car and bus road samples remained on road; maximum stuck time matched
baseline per seed. The candidate is rejected and no production files changed.
This confirms that startup SAT clearance alone cannot justify redistributing
active bodies; service timing/physical presence must be reconciled with car
throughput and the actual routes.

### Sequential bounded startup-spacing trial (11 December 2026; rejected)

An isolated harness trial processed routes in production order and searched
each bus's existing route within +/-3 tiles in 0.1-tile increments, requiring
the chosen pose to remain road-clear and avoiding overlap with already placed
buses. It adjusted 68 of 153 vehicles (mean shift 0.462 tiles, maximum 3.0)
but still left four startup overlaps. Running the unchanged traffic contract
against that candidate failed `car recovery did not bound deadlock`; it was not
integrated. The current production baseline remains green in
`node tools/test-traffic.js` and `node tools/test-boarding-safety.js`, with
9,156/9,156 bus road-clear samples, zero off-road buses, and max stuck 29.6 s.
This trial is not traffic-flow evidence or a Phase 3 fix.

### Off-board departure-staging candidate audit (11 December 2026; rejected)

Inspected the preserved candidate snapshot in
`dist/bus-departure-schedule-trial/` (based on source commit
`b8382f565952d81b79c2722a5b767ee3dd19b69f`). Its startup scheduler hides any
bus whose initialized pose overlaps an earlier bus, leaves that vehicle at its
stored route distance without advancing it, then admits it directly at that
route pose once a timer and clearance check pass. A fresh candidate-module
snapshot reports 153 fleet identities, 65 staged buses, 88 visible buses and
47 route runs with staged service after the first 0.001-second update. No depot
geometry or path to the board is represented, so admission is an unmodeled
appearance at a saved route coordinate; the staged fleet is also omitted from
the shared visible/collision snapshot. This violates service visibility and
continuous route-state requirements even though identities remain allocated.

The candidate's `node tools/test-traffic.js` and
`node tools/test-boarding-safety.js` both pass, but neither establishes that all
153 services are present at startup or that an off-board journey is modeled.
The candidate is rejected; no production files changed. Startup overlap and
safe, fully visible route dispatch remain open.

### Greedy nearest-clear bus placement (12 December 2026; rejected)

A local candidate scanned each route in 0.25-tile increments from the existing
preferred spawn positions, selecting the nearest bus pose that did not overlap
an already seeded bus. It found 153 road-clear poses with zero initial bus
pairs; 151 buses shifted, with mean absolute shift 0.59 tiles and maximum 4.5
tiles. This appeared to improve a single 300-second morning replay: car travel
rose from 7,993.75 to 8,285.94 tiles, delay fell from 20,686.47 to 20,234.01
seconds, and sampled bus-bus contact pairs fell from 938 to 663. It did not
improve every demand period. At midday, car travel fell from 9,012.73 to
8,859.06 tiles (-1.7%), delay rose from 13,489.29 to 13,781.43 seconds
(+2.2%), cleared junctions fell from 1,857 to 1,827, and bus recovery reroutes
rose from 84 to 230. All sampled car/bus poses remained on legal roads. The
mixed traffic impact and increased bus rerouting fail the no-regression gate;
the candidate and its temporary contract were removed. The production
127-startup-overlap baseline is unchanged. The next attempt must coordinate
shared-corridor service timing while preserving arrival/stop order, rather than
move active vehicles independently.

### One bus per run with bounded route-local startup clearance (12 December 2026; rejected)

An isolated harness candidate used one simulated bus on each of the 98 clipped in-board route runs, preserving all route-run IDs, then searched up to 8 tiles along each source path for road-clear poses without bus/bus SAT overlap. It retained 98 stable actors, shifted 39 along their own source routes (36.724 tiles total, maximum 2.35 tiles), and had zero startup bus/bus overlaps or road-clear misses. This differs from the earlier all-153-bus optimizer by basing active density on one vehicle per actual route run rather than moving both arbitrary duplicate slots.

In the matched 300-second default-seed replay, candidate/baseline car travel was 7,768.55/7,956.19 tiles, delay 15,659.78/15,254.77 seconds, and junction clears 1,577/1,591. Car travel fell 2.36%, delay rose 2.65%, and junction clears fell 0.88%. Bus/bus contact samples fell 5,317 to 3,312, car/bus samples fell 1,727 to 1,289, and all sampled car and bus poses remained road-clear. The unchanged full fleet still had 153 buses at initialization and 146 visible at the end of this replay; this candidate had 98 at initialization and 89 visible at the end. Although all 98 route runs were represented initially, the lower active density and its measured flow regression fail the traffic acceptance gate. The candidate remains only in ignored `dist/bus-one-per-run/`; production fleet generation is unchanged.

### Current graph-to-bus geometry audit (12 December 2026; partial)

Added `tools/audit-traffic-network.js` as a repeatable, read-only audit over
the production graph and bundled clipped bus paths. It samples each of the 98
bus runs every 0.25 tile and matches samples to the directed road graph using
tile buckets. All 39,976 samples have a nearest graph edge within 0.2 tiles;
mean nearest centerline offset is 0.0288 tiles and the maximum is 0.1611.
This establishes geometric coverage at the sampled resolution, not legal
turning, exact lane fit, or end-to-end route reachability.

The audit reproduces 1,372 graph nodes, 1,766 directed edges and 64 weak
components. One component contains 1,142 nodes / 1,570 directed edges; the
other 63 contain 2–10 nodes each. Sixteen route runs sample edges outside the
largest component. Ten of those runs have only one sample in a small
component, at a clipped boundary/endpoint. The remaining six are line runs
11, 213, 305, 404, 413 and intercity route `гр. София - гр. Троян`, all on the
same five-node corridor from the north edge to the east edge of the board.
That is a real route-coverage/reachability question rather than an interior
junction crossing; the bundled geometry alone does not establish whether the
corridor should connect beyond the board boundary. Another 264 of 24,768
samples have a nearest one-way edge with a route tangent dot product below
0.35. A second check applies the same directional allowance used by
`busRuns` (one-way/roundabout dot >0.35, two-way absolute dot >0.35) and finds
a legal road match for all 39,976 samples. The nearest-edge direction count is
therefore an ambiguity at nearby junction edges, not evidence of illegal bus
travel. No road was joined solely because it crosses another.

`node tools/audit-traffic-network.js` completed on the current source.
`node tools/test-traffic.js` also passed unchanged: 5,760/5,760 car samples
and 9,156/9,156 bus samples were road-clear; the fixture retained 153 buses,
84 trams, 67 signal controllers, 114 rush-hour cars, bounded recovery, dense
lane coverage, crossing reservations and tram-junction checks. The initial
127 bus/bus footprint overlaps and 83 unmatched bus return runs remain open.
This is diagnostic progress, not a Phase 3 fix or release gate completion.

### Shared-shape headways and junction clearance (12 December 2026)

The interleaved trial assigned evenly spaced fractions per clipped source
shape, then checked every departure against cars, buses, trams and nearby
junctions. It started all 153 buses with no pair overlap and passed the
traffic contract. In the historical 300 s fixture, car travel fell from
7,941.98 to 7,311.46 tiles and car/bus samples rose from 1,504 to 2,208.

Retaining the original clear positions before resolving conflicts still
failed the traffic contract. At 59 seconds car 27 had waited 51.2 seconds
for a junction on edge uid 2894 beside trolleybuses 3 and 4. Increasing the
offset to 0.11 tile also failed the deadlock test. Reject both.

The two-pass junction variant on local trial/junction-headway (f637b8b)
also excludes initial positions close to junction events. It passes
test-traffic.js and the trial's six startup checks, including reverse source
order. It retains all 153 buses and 98 runs. It cannot ship yet.

Use `node tools/replay-traffic.js 300` on both revisions to compare
waiting, overlap persistence and unique pairs. The historical ignored
fixture advances 6,001 steps and repeats the first signal time. The tracked
tool uses 6,000 steps, with a snapshot after the first step and each whole
second. Compare like fixtures only. These offline runs have no pedestrians,
no live feed and no turn changes. A wait reason at the end of a long wait
does not establish the cause across the entire interval.

### Full fleet spacing on 7b1cd69

Four matched 300-second runs per variant, seeds 0, 1, 5170 and 8099.
Counts are summed once-per-second footprint contact samples, including
the first substep. Delay and distance are rounded after summation.

| Variant | Bus/bus | Car/bus | Car travel (tiles) | Delay (s) | Junctions cleared |
|---|---:|---:|---:|---:|---:|
| 7b1cd69 | 18224 | 5958 | 32460 | 60369 | 6448 |
| Nearest clear departure | 11542 | 6421 | 31293 | 62255 | 6243 |
| Indexed placement and wider signal setback | 12261 | 4991 | 29618 | 65027 | 5920 |
| Indexed placement and blocked-exit detour | 12561 | 6352 | 31782 | 61454 | 6250 |
| Indexed placement and one second of extra headway | 9305 | 6212 | 30083 | 64319 | 5960 |

The final trial reserved valid starts in stable run-length and ID order,
avoided junctions within .45 tile, searched both ways in .125-tile steps
up to half the run, then retried with just physical clearance. Limiting
the search to eight tiles stranded lines 3 and 4 on shared shape 1swk27t.
All six startup cases passed with the extended search, preserving 153
visible vehicles on 98 runs. Local Chromium captures dist/coachlong/review.jpg
show separate coaches closing up at the signal. The change in roof appearance
between frames also needs inspection during model loading. The replay still
showed a 270.8-second wait behind N2. Keep the variants isolated. The
stop-priority version failed the existing deadlock test.

### Combined departure spacing and exit clearance

With the same 7b1cd69 baseline and seeds, reserve room for the entering
vehicle's nose and check the actual bus release pose on bends. Combined
with the extended headway search and dwell update, this cleared the N2
queue in test-junction-exit.js without retiring the two following cars.
Across 4 × 300 s, car travel went 32460 → 35008 tiles, delay 60369 →
56047 seconds, junction clears 6448 → 7143 and last-snapshot queue totals
309 → 255. Every seed increased junction clears and travel. No sampled
off-road car or bus. Raw overlap samples and distinct pairs summed by seed:

| Pair | Samples before | Samples after | Distinct before | Distinct after |
|---|---:|---:|---:|---:|
| Car/car | 2578 | 2646 | 485 | 768 |
| Car/bus | 5958 | 6337 | 1088 | 1304 |
| Bus/bus | 18224 | 12232 | 1920 | 2049 |
| Car/tram | 8836 | 9300 | 1619 | 1761 |
| Bus/tram | 3083 | 3156 | 602 | 691 |
| Tram/tram | 47972 | 47972 | 4492 | 4492 |

This fixes startup and the specific blocked exit. Shorter repeated bus
contacts coexist with more distinct conflicts. Do not treat this as
collision-free traffic. Seed 5170 still had a wait of about 293 seconds.

### Night service observation report · 2026-12-12 UTC

Source [Sofia Urban Mobility Centre vehicle positions](https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions)
(CC BY 4.0). Six snapshots received 23:29:00–23:30:57 UTC, at
36, 20, 20, 20 and 21 second intervals (rounded). Local file modification
times approximate receipt. The feed headers were 55–892 ms old at receipt
by this clock. That measures header freshness only.

Run `node tools/audit-live-transit.js dist/liveAudit/*.pb` on unmodified
captures. Production parsing accepted 48 bus rows across N1–N4, all without
a bearing. Zero positions inside the playable board, zero eligible pairs,
zero continuous triples and zero confirmed arrivals. No tram or trolleybus
observations. Raw captures and identifiers are excluded from the repository.

The audit pairs consecutive fresh observations on the same vehicle, route
and trip. For three fixes on the same matched path in consistent order it
compares middle chainage to time-linear interpolation between the outer
fixes, in metres. This tests smoothness, not surveyed position accuracy.
Neither along-route residual nor arrival early/late error can be estimated
from this sample. Stop IDs alone do not establish arrival. Daytime in-board
coverage and independently timed arrivals remain needed for calibration.
The missing-heading correction is supported by synthetic tests only.

### Trip cancellation and direction changes · c7d5d05

Read TripDescriptor fields from [GTFS Realtime](https://github.com/google/transit/blob/master/gtfs-realtime/proto/gtfs-realtime.proto).
Keep direction zero, service date and departure string (including 25:02:00)
separate from local game time. An explicit change interrupts motion matching.
A CANCELED or DELETED notice needs a trip ID and a fresh message or header
timestamp. It retires matching observations no newer than the notice. Known
conflicting route, direction, service date or departure prevents a match.
Absent optional identifiers cannot distinguish multiple instances of a trip.
The notice history expires after the same 90-second freshness window.
Standalone notices do not reset position ages. No differential feed support.

Synthetic protobuf cases in node tools/test-live.js include both frame
orders, older cancellation, duplicate position replay and a surviving
same-line vehicle. In python tools/test-transit-chip-visual.py a staged
synthetic tram 1 returned after feed expiry, then its cancellation restored
simulated tram 1. Reviewed Chromium captures showing 232 mixed → 237
simulated. The city feed sample does not establish cancellation frequency
or arrival accuracy. Matching individual observations to simulated trips
on the same line remains open.

### Partial coverage of road departures · 098e52e

The simulated OSM road departures have no verified GTFS trip crosswalk.
For a first fix or pending retry, require one overlapping oriented body,
the same mode, line, level and heading agreement (cosine ≥ 0.8). Reject
ambiguous replacements. A pending fix without bearing may use motion
between successive compatible observations up to 20 m/s. This threshold
is a simulation guard, not a measured local speed. Once admitted, keep
the paired simulation ID for that journey. Never switch to a different
coach just because the observation moves. Unpaired positions must clear
occupancy. A protected passenger journey prevents replacement of its bus.

The same departure ID controls junction claims, stop handling, collision
exemption and rendering. Other same-line departures retain their own
queues, passengers and arrivals. The association is a conservative visual
substitution and does not establish a real-world trip identity.

The previous traffic and boarding fixtures assumed that a line number
alone cleared every departure. Added aligned body fixtures for replacement
and separate cases for distant vehicles, missing bearing, opposite heading,
other passengers and sibling occupancy. Restored intermediate render
snapshots after the citizen handoff test exposed a regression.

Chromium at 390px EN and 320px BG with a synthetic line 11 observation
replaced one simulated bus, retained five peers and kept 153 visible road
transit vehicles. Reviewed dist/coachIdentity/web.jpg and web.log.

### Partial coverage of rail departures · 8bda210

Apply the same unique body and heading match to parsed tram observations.
The legacy setLive adapter still describes a whole line. No production
caller uses that adapter. Track spacing, stop events and both views use
the same replacement IDs. Opposite and ambiguous bodies block admission.
Unpaired observations leave simulated estimates available with their
own source labels. A nearby simulated arrival does not establish an ETA
for a live tram without heading.

Chromium test-transit-chip-visual.py exercised an unpaired synthetic
tram 1. The original tram IDs survived. Reviewed dist/railIdentity/chips.jpg
showing 237 SIM → 238 MIXED → 238 LAST KNOWN → 237 SIM → 238 MIXED →
237 SIM. This supersedes the earlier 232 MIXED result for that scenario.
The test uses the real browser simulation with a staged synthetic feed.
Exact GTFS mapping, authoritative full-service coverage and real trip
accuracy remain unverified.

### Line 9 trolleybus stop lines · 60a5ac4

At (38.14, 55.04) the default signal stop put the front of both coaches
on mapped rails. The two road tangents and lane offsets differ. Swept
six rail services against each stopped vehicle with the ordinary 0.06
tile tram clearance. The first 0.36/0.46 setbacks missed that margin.
0.40/0.50 pass. These are simulation dimensions in tiles. The regression
drives both vehicles up to red before checking the production poses.
Six Chromium WebGL captures in dist/lineNine/a.png through f.png showed
TM58 pass the two held trolleybuses. The fixture holds the buses at the
revised lines while the simulated tram moves.

Four 300-second replay-traffic.js runs with --contacts=bus-tram, seeds
0, 1, 5170, 8099. Comparing turnEarly with lineNineFinal, line 9 within
one tile on each axis of this junction fell from 201 to 8 one-second
overlap samples. All eight remaining samples occurred during seconds
231–238 in seed 0 against TM33. Totals across the board changed as follows.

| Metric | Before | After |
|---|---:|---:|
| Bus/tram | 1207 | 1015 |
| Bus/bus | 915 | 900 |
| Car/bus | 1161 | 1188 |
| Car/car | 743 | 775 |
| Car/tram | 4855 | 4870 |
| Tram/tram | 3934 | 3934 |
| Long on-road holds | 114 | 113 |
| Bus departures | 1436 | 1439 |
| Car junctions cleared | 8764 | 8754 |
| Off-road samples | 0 | 0 |

Maximum rail hold stayed 24.75 seconds. The car increases remain open.

### Line 9 reservation follow-up · d579576

A second run with the same four seeds (nineProtected) kept the crossing
reserved for the full coach movement. No line 9 bus/tram contacts were
sampled at the junction, down from eight after the stop-line fix alone.
Across the board, bus/tram fell to 1007, car/bus to 1185. Bus/bus rose
to 901 and car/tram to 4871. Car/car and tram/tram unchanged. Still 113
long road holds, zero off-road samples and maximum tram hold 24.75s.
The counts are sampled diagnostics, not continuous guarantees.

Reviewed dist/nineProtected/view.jpg in Chromium. With one southwest
line 9 departure on green and TM58 approaching, the tram held at route
distance 49.0158 while the coach advanced from 61.2393 to 61.8993.
The tram then continued to 50.8302. No body overlap detected during
the fixture's 50 ms steps. The test in tools/test-bus-rail-lane.js
checks late entry and release on both approaches.

### N4 at the northern Botev merge and eastern bend

The turning TM23 yields at the merge while through traffic clears.
The westbound signal at (80.36, 31.73) now holds the bus 0.76 tile
farther back. The two rules depend on the bundled geometry. Recheck
them when updating the routes. The two startup changes tested separately
were discarded because the longest tram hold rose to 50.6 seconds.

Compared nineProtected with n4bend over the same four 300-second
replays. N4 bus/tram overlap samples fell from 236 to 128. Grouping by
nearest five tiles, (5,30) fell from 58 to 22 and (80,30) from 69 to 13.
Citywide bus/tram fell from 1007 to 949, car/bus 1185 to 1154, tram/tram
3934 to 3912. Car/car rose from 775 to 821, bus/bus 901 to 938, car/tram
4871 to 4953. Long road holds rose from 113 to 119 and junctions cleared
fell from 8753 to 8661. Maximum tram hold remained 24.75 seconds.
No off-road samples. These are local improvements with unresolved costs.

Reviewed Chromium captures dist/n4entry/view.jpg and dist/n4bend/view.jpg.
The west fixture showed both vehicles moving after the wait. In the east
fixture N4 was held at route distance 14.5672 as TM56 approached, turned
and reversed. The bodies stayed separate over 12 seconds at 50 ms steps.
The tram extends beyond the visible rail end during reversal. Terminal
alignment still needs review. The browser fixture isolates the two actors.

### Interior tram turnbacks and Praga entry queues

The previous TM56 capture showed the centre of a 1.28-tile vehicle
reaching the end of a short rail bend. The simulation now computes a
body setback once per path end, allowing extra distance for bends. The
departure sweep, startup placement, straight-line forecast and movement
share those limits. No change to source shapes, platform order or live
poses. The stop-order contract checks both cab directions at 24 interior
route ends and verifies the advance and reversal distances. Clipped ends,
folded spurs and tracks too far apart for a continuous cab change still
need separate treatment.

In Chromium, reviewed six WebGL captures in dist/cabQueue/view.jpg.
The isolated TM56 reached 98.851638 at 5.4s, then returned to 97.301838
at 9.5s. It stayed over the rails and clear of the stationary N4 at every
sampled frame. The 50ms footprint check detected no bus/tram overlap.
The initial 0.3-tile lateral blend failed the rendered-rail contract.
Limiting the position blend to the final 0.1 tile restored alignment.
The live occupancy harness now includes the turnback helper used by
the production list function. Its admission assertions are unchanged.

The initial replay exposed a 141.25s rail hold in seed 5170. N4 claimed
the Praga junction while queued behind car 31 between its extended stop
line and the junction. The car needed that reservation to leave. Reuse
the bus following gap before claiming the crossing. In the revised trace
at 179.8s N4 had reached (0.73,64.78) and car 31 (9.77,72.17).
The regression checks that the car can acquire the reservation first
and the coach can acquire it after the leader clears.

Same four 300s seeds, n4bend → cabQueue. The longest tram hold was
24.75 → 24.80s. Bus/tram samples fell 949 → 801, tram/tram 3912 → 3815
and car/car 821 → 736. Bus/bus rose 938 → 1048, car/bus 1154 → 1161
and car/tram 4953 → 5076. Long on-road holds rose 119 → 127, junctions
cleared fell 8661 → 8542, off-road samples stayed zero. The terminal
and Praga fixes do not resolve citywide overlap or queue acceptance.

The intermediate cabQueue rule counted a departing car on a diverging
leg as an approach leader. The N4 green departure test caught this.
The final cabEntry check only covers the incoming side of the junction.
All 110 quality workflow Node contracts passed. Four 300s seeds against
n4bend recorded bus/tram 949 → 764, tram/tram 3912 → 3818, car/car
821 → 753, car/bus 1154 → 1157, bus/bus 938 → 1039, car/tram 4953 → 5031.
Long road holds 119 → 125, junctions cleared 8661 → 8590, departures
1436 → 1436, maximum tram hold 24.75 → 24.80s, zero off-road samples.

### Praga westbound and southeast turns

Westbound trolleybuses on the approach to (2.1,63.72) can turn along the
second track before clearing it. The original reservation released at
the ordinary exit. Sample the rotating coach every 0.025 tile or less
with the existing 0.09 padding, using the same poses for admission and
late tram protection. Extend the westbound reservation until the rear
clears. Apply the same pose checks to the southeast graph return, which
already had a longer reservation. The four isolated Praga cases check
body clearance every 50 ms. The two westbound cases and the line 7
return additionally check rear clearance against the nearest rail,
ownership during the turn and eventual release.

Reviewed dist/pragaTurn/view.jpg and dist/pragaBoth/view.jpg in Chromium.
Westbound 7 passed TM55, which held at 61.66 and continued to 62.899.
On the return, TM30 held at 38.595 before continuing to 37.569. Each
fixture isolates two vehicles and runs the actual motion and WebGL code.

Four 300-second replays (0, 1, 5170, 8099). Westbound alone reduced long
road holds to 102 but left the seed 0 return waiting 264s. With both
directions covered, the observed line 7 departure k57ogu:1:0 had no
westbound hold of 60s or longer. Return holds of 123s, 62s and 141s
remain in seeds 0, 1 and 8099. Within 1.6 tiles on each axis of the
junction there were still 38 bus/tram overlap samples, including 18
for line 1, 16 for N4 and 4 for line 9. None involved line 7.

| Citywide metric | cabEntry | pragaBoth |
|---|---:|---:|
| Long on-road holds | 125 | 97 |
| Bus departures | 1436 | 1451 |
| Car junctions cleared | 8590 | 8494 |
| Maximum tram hold (s) | 24.80 | 25.25 |
| Car/car | 753 | 750 |
| Car/bus | 1157 | 1190 |
| Bus/bus | 1039 | 1047 |
| Car/tram | 5031 | 5157 |
| Bus/tram | 764 | 769 |
| Tram/tram | 3818 | 3816 |
| Off-road samples | 0 | 0 |

### Praga diagonal signal and following tram clearance

Seed 1 trace at 96s showed a returning line 9 coach waiting for TM30
inside an owned junction. N4 did the same at 162s with TM27. Neither
reservation protected the turn against late arrivals. Line 1 instead
waited without a claim at route distance 2.6945 on the tracks. Apply
the diagonal rail setback to line 1 and use the rotating footprint on
the remaining Praga approaches. Where a tram already occupies part of
the approach when a coach gets green, check the actual coach body
before the tram advances. The previous sweep skipped that case entirely.

The new line 1 test approaches on red and sweeps TM32 and TM27 along
the stopped vehicle. Two late-entry tests check 220 steps of 50 ms
each, including clearance, yielding and release. N4 failed at step 47
before the following check. All 110 Node contracts passed on the final
source. Reviewed six WebGL frames in dist/pragaCoach/view.jpg with N4
turning ahead of TM27. They pass closely as the bus leaves the track.
The isolated browser run found no footprint overlap at 50 ms intervals.

Four 300s seeds from pragaBoth to pragaCoach. Within 1.6 tiles on each
axis of (2.1,63.72), bus/tram overlap samples fell from 38 to four with
the reservation change, then zero with the following check. Board totals
changed from 769 to 734 bus/tram, 3816 to 3778 tram/tram, 750 to 733
car/car and 1190 to 1138 car/bus. Bus/bus rose 1047 to 1120, car/tram
5157 to 5311. Long road holds 97 to 96, max tram hold 25.25 to 21.55s,
junctions cleared 8494 to 8483, 1451 departures and no off-road samples.

### Western boundary departures

In seed 0, line 1 entered behind a queue at 221.8 seconds and stopped
at route distance 0.369. Returning line 7 reached the terminal through
that coach. The overlap persisted through the blocked return. Six runs
share a clipped origin with a network return. Check room one tile along
the exit as the passing offset widens, and defer dispatch for an arriving
coach on the last 2.5 tiles of the same terminal approach. Reuse the
normal trip sequence and dispatch retry. No change to source paths.

The first Chromium sequence (dist/sharedEnd/view.jpg) showed a short
boundary connector abruptly rotating the coach. Keep the final full
axle chord when the front axle reaches the end. Reviewed the revised
six captures in dist/westAxle/view.jpg. Line 7 passed the queue, held
at the terminal, then left behind its leader. Line 1 subsequently
entered as trip 1. The nose still extends beyond the visible road end
and the cab changes direction without a continuous turning arc. The
edge-return tests cover queue release, road clearance and heading
increments on four short connectors.

Four 300s seeds, pragaCoach → westAxle. The 51 line 1/7 overlap samples
in seed 0 disappeared. Two other line 7 samples remain in x < 1.6,
60 < y < 63. Citywide bus/bus 1120 → 1051 and car/bus 1138 → 1135.
Other pair counts unchanged. Long road holds 96 → 94, departures
1451 → 1449, inactive bus seconds 8239 → 8497, junctions cleared
8483 → 8484. Maximum tram hold unchanged, no off-road samples.

### Three junctions at the trolleybus turn

Lines 2, 5, 6 and 8 shared a short reverse tail without a stop at
(51.57,69.13). Join their validated return through (51.15,69.28)
without a layover inside the junction. Check both lights and the
intermediate bend together. After a missed green, approaching simulated
trams can leave a bounded gap while trams already inside continue.
The layover fixtures now select routes that still have a layover.
The terminal circuit tests cover the four continuous joins, lines 5
and 6 together, and a missed green with a tram at the far exit.

An initial change raised cumulative time in long on-road holds from
11147 to 14938 seconds. Sampling the turns and requesting gaps helped
but a returning line 7 still held TM23 for 73.35s. Securing the exit
for that return fixed the hold. Narrowing its first signal check failed
the departing-tram regression, so the final version retains the original
approach protection and tests the additional exit claim.

Reviewed six Chromium frames each in dist/sixFair/view.jpg (5 and 6)
and dist/sixGuard/view.jpg (7 and TM23). Line 5 waited behind the bend
while 6 turned and then crossed. Returning 7 passed close to TM23,
turned across the tracks and cleared before departure. The isolated
50 ms checks found no contact. These are tight turns at overview scale.

All 110 quality workflow Node contracts passed on the final source.
Four runs of node tools/replay-traffic.js 300 SEED --contacts=all
(0, 1, 5170, 8099), westAxle to sixGuard. Seed 0 line 5/6 samples
124 to zero. Citywide bus/bus 1051 to 924, car/car 733 to 730,
car/tram 5311 to 5294, tram/tram 3778 to 3771. Car/bus increased
1135 to 1152 and bus/tram 734 to 773. Long on-road holds affected
94 then 95 departures, but cumulative time in those episodes fell
11147 to 10411 seconds. Peak tram hold unchanged at 21.55s. Bus
departures 1449 to 1453, car junctions cleared 8484 to 8482, zero
off-road samples. Next investigate TM58 against lines 5 and 2
(13 and 12 additional samples) and TM33 against line 5 (+11).

### Second track on the westbound exit

At (51.15,69.28) the normal release distance of 0.56 tiles left the
coach on the second rail. Keep the claim across the route change and
extend the sampled footprint until the nearest rail clears the rear,
including the vehicle angle. Include the extra poses in the spatial
bounds. A line 2 fixture with TM58 failed at step 91 on the previous
source. The new TM58 and TM33 cases each run 480 steps of 50 ms,
checking a 0.06 margin, continued ownership, release and progress.
All 110 local quality workflow Node contracts passed.

Chromium review in dist/railRear/view.jpg showed TM58 stopping close
to the turning trolleybus, holding at 76.6114 while line 2 advanced
from 0.483 to 1.014 on the return, then proceeding to 77.0871.
The silhouettes come close in the overhead view. No footprint contact
in the isolated run.

Four 300-second runs of tools/replay-traffic.js with seeds 0, 1, 5170
and 8099 and --contacts=all. From sixGuard to railRear, all 49 samples
for TM58 with lines 2 and 5 and TM33 with line 5 disappeared. Citywide
bus/tram 773 to 619, tram/tram 3771 to 3756, car/bus 1152 to 1144.
Car/car rose 730 to 731, bus/bus 924 to 933 and car/tram 5294 to 5319.
No off-road samples. Long holds affected 94 rather than 95 departures,
but their combined duration increased from 10411 to 11946 seconds.
Peak tram hold unchanged at 21.55s. Bus departures 1453 to 1454 and
car junctions cleared 8482 to 8500. N2 lost multiple green windows
in seed 5170. Route 200 remains blocked for 249 seconds near (7.9,22.4).

### Inside lane turns across route 200

At (7.84,22.04), two parallel vehicles can be just clear on the
approach but unable to turn across each other. In seed 5170 car 43
drew level before its right turn and blocked route 200 for 249s.
In seed 0 car 100 reached the stop line first. Hold the following
vehicle back in the narrow clearance band while its leader waits.
An earlier broad rule raised long holds to 144 and was discarded.

The junction exit regression covers both arrival orders and a crossing
pedestrian. Reviewed six Chromium frames per case in dist/routeWindow
(bus first) and dist/routeWait (car first). The hatch waited for the
coach to turn left before turning right. With the police car first,
the coach queued at 22.887, then advanced after the car began turning.
The bodies pass closely. The pedestrian was a simulated occupancy
input, outside the rendered actor list. All 110 local contracts passed,
including separate reruns of test-tram-junction.js and
test-citizen-cadence-trial.js after the batch stopped at 108.

Four 300s tools/replay-traffic.js runs with --contacts=all and seeds
0, 1, 5170, 8099. From railRear to routeWait, the three initial
zhmkbj holds (262, 249, 240s) disappeared. A later departure waited
164s in seed 0, including 113s waiting for a signal window. Long
holds affected 94 to 91 departures and fell from 11946 to 11180
seconds combined. Car junctions cleared 8500 to 8605, bus departures
1454 to 1459. Zero off-road samples and peak tram hold 21.55s.
Car/tram samples fell 5319 to 5233. Increases remain in car/car
731 to 846, car/bus 1144 to 1185, bus/bus 933 to 936, bus/tram
619 to 643 and tram/tram 3756 to 3757. The area around (27.5,27)
accounts for 54 extra car/car samples in two rounded cells.

### Short signal approach near (27.5,27)

In seed 5170 at 167s, car 128 stopped 0.173 tile before the signal
on a 0.385-tile approach. Its 0.305-tile front overhung the path of
car 10. For short one-way multilane links after a straight continuation,
use the upstream edge for the stop line. Include the crossing road
width at the approach angle and check the intended exit, signal window,
pedestrians, rail conflicts and reservation before entering the link.
The normal stop line still checks the current signal.

The new tools/test-junction-exit.js case checks both vehicle footprints
at 50 ms intervals, upstream staging, ownership on the link and progress.
All 110 local contracts passed after resuming five interrupted tests.
Reviewed six isolated Chromium frames in dist/cross27/view.jpg. The
truck held at 1.568 on the previous edge, clear of the hatchback, and
then crossed. The hatchback still waits over the rails at the next
signal. Further work is needed to coordinate the adjacent crossings.

Four completed 300s replays with --contacts=all after an interrupted
batch (seeds 0, 1, 5170, 8099). From routeWait to cross27, within one
tile on each axis of (27.5,27) by first actor, car/car samples fell
152 to 51 and car/tram 96 to 86. The 10/128 pair no longer overlapped
there. Citywide car/car 846 to 713, car/bus 1185 to 1114, bus/bus
936 to 915, car/tram 5233 to 5150 and bus/tram 643 to 629. Tram/tram
3757 to 3758. No off-road samples. Long holds affected 91 to 89
departures but their total duration rose 11180 to 11256 seconds.
Peak tram hold 21.55s. Bus departures 1459 to 1451 and car junctions
cleared 8605 to 8578. Cars 151 and 168 in seed 5170 account for eight
remaining local contacts.

### Following clearance at forks

At 196s in seed 5170 trucks 151 and 168 took different branches.
The first stopped on a 0.269-tile link. The follower stopped tracking
it on edge change while the rear still occupied the common approach.
Use the leader's projected rear at the fork until it clears. The new
junction exit fixture failed at step 31 before the fix and now checks
320 steps, a red hold and both departures. All 110 local contracts
passed after resuming the interrupted batch. Six Chromium frames in
dist/pair27/view.jpg showed the trucks close together but separated
at red and leaving on different branches.

Four 300s replays with --contacts=all (0, 1, 5170, 8099). From cross27
to pair27 the eight 151/168 samples here disappeared, though they
later overlapped twice near (8,22). Local car/car 51 to 45, car/tram
86 to 90. Citywide car/car 713 to 659, car/bus 1114 to 1109, bus/bus
915 to 912, car/tram 5150 to 5094, bus/tram 629 to 619, tram/tram
3758 to 3757. No off-road samples. 89 long holds, 11256 to 11252
seconds combined. Peak tram hold 21.55 to 20.90s, junctions cleared
8578 to 8583 and bus departures 1451 to 1452. The adjacent signal
still permits waiting on rails.

### Vitosha platform and western join

TM55 runs with shorter segments left the directional rails near the
platform. Fit both short variants and the two through alignments to
the same inferred tracks, matching the complete source chains before
changing geometry. Preserve source route distances and stops. A first
join at x=19.2 exceeded the existing speed limit. Using the midpoint
of the quantized vertices (19.125) passed. The wider platform sweep
then detected a contact 1.22 tiles before the TM55 stop. Carry the
separation through the extra half-tile segment before the branch.

The tram curves regression now checks all eleven Vitosha paths in
both directions with 301 passing positions per opposing path, plus
continuity at the western join. All 110 local contracts passed after
resuming the interrupted batch. Reviewed dist/central39/view.jpg in
Chromium. TM58 and TM55 stopped side by side and TM55 then departed.
The turnout east of the shelter still has several overlapping rails.

Four completed 300s replays with --contacts=all, seeds 0, 1, 5170,
8099. From pair27 to central39, opposing tram samples with first
actor in 18.5 <= x < 22.5 and 37 < y < 41 fell 332 to zero.
Citywide tram/tram 3757 to 3271 and bus/bus 912 to 908. Car/car
rose 659 to 726, car/bus 1109 to 1117, car/tram 5094 to 5137,
bus/tram 619 to 651. Zero off-road samples. Long holds affected
89 to 88 departures, 11252 to 11053 seconds, peak tram hold unchanged
at 20.90s. Junctions cleared 8583 to 8544 and departures 1452 to
1453. Opposing contacts persist around x=25 where the Garibaldi
and northern branches join.

### Garibaldi eastern turnout

Fitted separate running curves from Vitosha and the north. The shared
TM55 fork needed a connected western exit. The existing speed, heading
and Vitosha platform checks each rejected intermediate fits. Added a
two-direction vertex continuity test and opposing footprint sweeps on
nine through and three northern paths in tools/test-tram-curves.js.
All 110 local quality workflow Node contracts passed. Reviewed six
Chromium frames in dist/garJoin/view.jpg with TM33 and TM34 passing.
The bodies stayed separate. Multiple overlapping rails remain visible
at the western fork.

Four 300s tools/replay-traffic.js runs with --contacts=all and seeds
0, 1, 5170, 8099 compared central39 to garJoin. For first tram in
24.5 <= x < 26 and 37 < y < 41, opposing samples (dot < -.85)
fell 111 to 1. TM34:1:1 still encounters TM55:0:2 at 294s in seed 1.
Crossing samples rose 28 to 50, including 25 TM23/TM34 samples.
Citywide tram/tram 3271 to 3129, car/car 726 to 654, car/tram 5137
to 5029, bus/tram 651 to 638, car/bus 1117 to 1125 and bus/bus
908 to 913. Long road holds increased 88 to 89 and combined time
11053 to 11256 seconds. Peak tram hold 20.90s, zero off-road car
or bus samples. Junctions cleared 8544 to 8573, departures 1453 to
1452. Separate running tracks still require crossing priority.

### Vitosha crossing priority and TM55 lead

The two-tram test failed at step 176 with simultaneous arrivals.
Reserve the triangle by approach and arrival order, retaining the group
until its final cab clears. Reversing the fleet order now gives the same
wait counts for all three arrival offsets. The initial reservation cleared
crossing contacts but exposed TM55:0 head-on contacts at 297–300s.
Match its second alignment to the two directional rails and widen the
northern lead. Added an opposing cab sweep on this approach.
Reviewed Chromium dist/garBlock/view.jpg (TM23 waits, then proceeds
behind TM34) and dist/garLead/view.jpg (two TM55 cabs pass). Multiple
rail lines still visible on the northern approach. In a separate 600s
42-tram run, zero overlap steps with both centres within two tiles
per axis of (25,39), peak continuous clearance hold 31.85s. Shorter
reservation trial caused 127 overlap steps and was discarded.

All 110 local quality workflow Node contracts passed. Four 300s
tools/replay-traffic.js runs with --contacts=all, seeds 0,1,5170,8099
(garLead, restarted after exit 143, partial logs excluded) vs garJoin.
With first tram in 24.5 <= x < 26 and 37 < y < 41, crossing samples
50 to zero and opposing samples 1 to zero. Citywide tram/tram 3129
to 2982, bus/tram 638 to 626, car/tram 5029 to 4603, car/bus 1125 to
1095, bus/bus 913 to 907, car/car 654 to 676. Off-road samples zero.
Long on-road holds 89 to 95, combined time 11256 to 9939s, maximum
tram wait 20.9 to 26.2s. Bus departures 1452 to 1445 and junctions
cleared 8573 to 8610. Local clearance does not imply network acceptance.

### N3 turn across the N2 approach

Seed 1 at 87.4s put the waiting N2 at (27.323,26.458), overlapping
the projected N3 turn at (27.259,26.832). With .065 following padding,
the first clear sample was .30 tiles upstream in a .025 sweep. Set
the southbound setback to .36 instead of .045. After a missed cycle
N3 may use a predicted downstream green with all three boxes reserved
and no stop or extended rail setback. Both entries still check phase.
Changing signal offsets broke the N2 green regression and was reverted.
Prediction alone increased long holds to 98 and was insufficient.

The new tools/test-bus-green-window.js case initially failed at green
departure. It covers slow and scheduled-stop exclusions, the two green
entries, the waiting N2 against N3 poses every .005 tile and subsequent
N2 departure. Reviewed dist/splitSpace/view.jpg in Chromium with the
missed cycle staged. N2 stayed upstream while N3 turned past it.

Four complete 300s replays with --contacts=all and seeds 0,1,5170,8099,
garLead to splitSpace. Seed 1 N3 hold fell from 164 to 66s, the following
153s route 200 and 112s N1 holds fell below the minute threshold. A later
N2 still waited 66s. Citywide long on-road holds 95 to 88, combined time
9939 to 9121s, departures 1445 to 1452, car junctions cleared 8610 to
8717, peak tram hold unchanged 26.2s. Zero off-road samples. Car/bus
1095 to 1089, bus/tram 626 to 597, car/car 676 to 690, bus/bus 907 to
917, car/tram 4603 to 4699, tram/tram 2982 to 2983. At rounded (28,27)
car/tram rose 84 to 124. Check eastbound queues at (27.58,27.03) on
osm:566099550:segment:0:forward and westbound cars at (28.16,27).

### Eastbound rail link and opposing queues

Seed 1 car:12 held only the near junction at 64.8s. The taxi stopped
on osm:566099550 at (27.585,27.026) at 65.3s, with TM34 passing through
it at 66s. Require the projected far exit and its green window from
the upstream line. Release the near claim on a failed far claim.
The new junction-exit regression originally failed on missing far
ownership. The isolated repair raised local car/car samples 105 to
158. Opposing semis failed at the first sweep sample. Shifted the
three lanes of both mapped approaches toward the kerb and checked each
direction at 101 stations. Reviewed Chromium dist/railLink/view.jpg
(taxi leaves after the staged claim releases, crosses both rails)
and dist/railPair/view.jpg (two trucks pass with narrow clearance).

Four 300s replays with --contacts=all and seeds 0,1,5170,8099, splitSpace
to railPair. Car/tram at rounded (28,27) with cos(heading) > .95 fell
44 to 16. Westbound (< -.95) rose 68 to 73. For first actor rounded
x=25..30,y=24..30 car/car 105 to 27, car/tram 142 to 119, car/bus
42 to 22, bus/bus 32 to 23, bus/tram 60 to 65. Citywide car/car 690
to 635, car/tram 4699 to 4672, car/bus 1089 to 1094, bus/tram 597 to
613, bus/bus 917 to 927 and tram/tram unchanged at 2983. Long road
holds 88 to 85, combined 9121 to 8990s. Departures 1452 to 1453,
junctions cleared 8717 to 8723, zero off-road samples. Peak tram hold
26.2s. Remaining westbound stopped poses at (28.16,27) are on a short
two-way approach east of the rails.

### Westbound rail signal

Seed 0 at 154s showed TM55 crossing the stopped semi car:137 at
(28.16,27.00). The short approach and separate GTFS shapes both
fell outside the paired-rail setback calculation. A sweep with .02
padding required .24 to .255 tiles beyond the front of the vehicle.
Use .28 on the westbound segment. The new junction-exit test originally
failed on the inner semi lane. Test actual red stops and green departures
for semi, taxi and hatch in three lanes against 2368 poses on TM33,
TM34 and TM55. Reviewed six Chromium frames in dist/westSignal/view.jpg.
The truck waited clear as TM55 passed and then departed.

Four completed 300s replays with --contacts=all, seeds 0,1,5170,8099,
railPair to westSignal. Car/tram at rounded (28,27) westbound 73 to
zero, eastbound 16 to 42, other 13 to 2. Citywide car/tram 4672 to
4607, bus/tram 613 to 584, car/bus 1094 to 1086, car/car 635 to 646,
bus/bus 927 to 929, tram/tram unchanged 2983. Zero off-road samples.
Car junctions cleared 8723 to 8785. Bus departures 1453 to 1450,
long road holds 85 to 91, combined 8990 to 10053s. Peak tram hold
unchanged 26.2s. Seed 1 trolleybus 8 waited at (51.91,68.51) from
226.85s through the end, with additional queues near the terminal.

### Terminal dispatch across a reserved car exit

In seed 1 car:79 entered the crossing at (50.97,70.1) and route 200
1bq17nq:1:2 appeared ahead at 271s. From 272 to 297s the car held the
junction while queued behind the bus, which needed a conflicting claim.
Check the departure footprint against nearby active car reservations.
The terminal circuit regression failed before the change and passed
afterwards, including release and readmission. All 110 contracts passed.
Reviewed dist/claimDispatch/view.jpg in Chromium. Route 200 waited
until the sedan passed, then appeared at the terminal route origin.
In the repeated seed 1 trace the coach entered by 276s, waited for
rail traffic at 280s and both vehicles left the vicinity by 290s.

Four 300s replays with --contacts=all and seeds 0,1,5170,8099,
westSignal to claimDispatch. Long on-road bus holds 91 to 84, combined
10053 to 8895 seconds. Earlier queues around 72s in seed 1 remain.
Departures unchanged 1450, junctions cleared 8785 to 8797. Car/tram
4607 to 4603 and bus/tram 584 to 585. Other overlap totals unchanged,
zero off-road samples and peak tram hold unchanged at 26.2s.

### Terminal signal, tunnel merge and short exit queues

Seed 1 had 12 long bus holds starting before 100s in the terminal region
(40 < x < 57, y > 60). Reserve both junctions before entering the short
terminal turn. A Chromium run exposed a trolleybus contact at 81.75s.
After increasing the setback, the trolleybus cleared the waiting sedan
before it advanced (dist/earlyTerminal/view.jpg). The terminal change
alone cleared the 12 waits but raised car/bus samples to 1363.

Yield to the parallel trolleybus before merging left in the tunnel.
Check lateral exit clearance behind cars on short straight links,
including the immediate link. Checking the second link alone still
left 126 overlap samples between car:106 and route 61. In six staged
Chromium frames (dist/directQueue/view.jpg) the semi stayed upstream
while the lead car cleared. The tunnel check uses simulation footprints,
without an underground camera. See tools/test-junction-exit.js.

Four 300s replays with --contacts=all, seeds 0,1,5170,8099,
claimDispatch to directQueue. No repeat of either seed 1 contact pair
(car:128 with line 7 k57ogu or car:106 with line 61 1btbrrn) or the
12 early holds. Citywide car/car 646 to 592, car/bus 1086 to 1010,
car/tram 4603 to 4524, tram/tram 2983 to 2955. Bus/bus rose 929 to
955 and bus/tram 585 to 605. Long on-road holds rose 84 to 90,
combined time fell 8895 to 8679 seconds. Departures 1450 to 1456,
junctions cleared 8797 to 8811, peak tram hold unchanged 26.2s,
zero off-road car or bus samples. Citywide clearance remains open.

### Line 5 extended stop line

The turn at (51.57,69.13) sets the nose back .35 tiles but retry
prediction used .045. In tools/test-bus-green-window.js the old
calculation rejected departure at 16.95s after a blocked cycle.
The corrected prediction reserves both boxes and crosses the second
line on green. Reviewed six staged Chromium frames in
dist/lineFive/view.jpg from 16.95 to 20.75s after clearing a simulated
tram obstruction. All 110 local contracts passed.

Four 300s replays with --contacts=all, seeds 0,1,5170,8099, directQueue
to lineFive. Car/car 592 to 594, car/bus 1010 to 1009, bus/bus 955 to
954, car/tram 4524 to 4492, bus/tram unchanged 605, tram/tram 2955 to
2959. Zero off-road samples. Junctions cleared 8811 to 8794,
departures 1456 to 1457. Peak tram hold unchanged 26.2s. Long bus
holds unchanged 90, total 8679 to 8725s. Seed 0 line 5 waited 106s
including 14s for rail and 11s for junctions. The unsignalled first
box cannot request a rail gap under the current signal-only policy.

### Southwest trolleybus turn at the terminal

Seed 0 quarter-second trace showed line 5 losing windows to other
coaches at 176.75s, TM58 at 192.75s and mixed conflicts from 208.75s.
The unsignalled box used a broad rail exclusion even though the next
signal used sampled coach poses. Sample from the extended stop line
through rear clearance at the first box too. No change to tram priority.
The line 5 regression failed before the change and now checks every
sample against the production route. Reviewed six staged Chromium frames
in dist/turnGap/view.jpg. TM58 cleared before the coach entered on the
next cycle. No footprint contact in the intervening 50ms steps.

Four 300s replays with --contacts=all, seeds 0,1,5170,8099, lineFive
to turnGap. Line 5 1sbki07 at (51.93,68.53) had waits of 106,106,111s
in seeds 0,1,8099. None reached 60s afterwards. Citywide long on-road
holds 90 to 80, combined time 8725 to 7022s. Seed 0 opposite service
1b4r1dw still queued 124s near (47.66,72.51) and (43.42,73.94).
Car/car unchanged 594, car/bus 1009 to 1004, bus/bus 954 to 944,
car/tram 4492 to 4482. Bus/tram 605 to 607 and tram/tram 2959 to
2961. Peak tram hold unchanged 26.2s. No off-road samples. Departures
unchanged 1457 and junctions cleared 8794 to 8795.

The initial contract run stopped at 98 files (exit 143). Completing
the remaining tests exposed a route 94 regression against live TM34
in test-tram-junction.js. Retained the original broad rail exclusion
for live or unknown sources at this approach. The complete rerun
passed all 110 contracts. The four replays above used simulated trams
before the live-only correction. Repeated seed 0 afterwards with
matching overlap totals. A trace at 156s showed the opposite queue
behind car:59, lines 7 and 6 and line 8 waiting for the signal.
At 224s line 6 was still waiting at the signal. Line 5 moved at 231s.

### N2 paired crossing under repeated tram arrivals

In seed 0, N2 waited at s=43.005 from 105s. Four green windows
included rail conflicts. Line 8 queued behind it, then blocked line 6
at (49.99,71.16) through 228s. Six services upstream waited 124s.
After three cycles of missed rail access allow the next gap request
while a moving simulated tram occupies the crossing. Only a new
arrival outside the envelope yields. Preserve the existing five-second
expiry and both junction checks. Live and dwelling trams still veto.

The new test-tram-junction.js case stages repeated occupancy, then
runs two TM23 trams and N2 for 30s. Without the change N2 missed
the protected green. With it the first tram cleared, its follower
yielded, N2 crossed on green and all three continued after dwell.
Reviewed six staged Chromium frames in dist/latePair/view.jpg from
61.25 to 69.75s. No bus/tram footprint contacts in the 30s test.

Four 300s replays with --contacts=all and seeds 0,1,5170,8099.
Rejected the two-cycle trial (gapPair). It cut the six waits to 96s
but raised long-held vehicles 80 to 85 and combined time 7022 to
7668s. The three-cycle trial (latePair) matched every turnGap JSON
field across all four seeds, including 80 long-held vehicles and
zero off-road samples. The staged gain does not resolve the actual
seed 0 queue. Investigate consecutive terminal departures and
competing junction reservations after rail clearance.

### Terminal platform clearance in both directions

At 148.6s and 208.65s in seed 0, line 5 acquired the two boxes while
N2 and line 8 respectively waited. A timing sweep found actual contacts
with .75s offset, so retain exclusive reservations. At 148.05s TM23
was stopped with 6.5s dwell left. The broad second-box rectangle
rejected N2 despite clearance along the sampled lane. Use the same
padded poses as moving simulated trams. The new TM23 test failed
before the change and passed afterwards. Live checks unchanged.

The first trial reduced six seed 0 waits from 124 to 75s but the
opposing line 5 wait rose to 163s. Its outbound shape still used
a broad approach. Apply the same sampled protection from the extended
stop line for both line 5 variants. Reviewed six staged Chromium frames
each in dist/dwellPath/view.jpg and dist/bothDwell/view.jpg. N2 left
before TM23 departed and outbound line 5 waited for TM58 to pass.

Four 300s replays with --contacts=all and seeds 0,1,5170,8099,
latePair to bothDwell. The six waits fell from 124 to 80s.
Long-held buses 80 to 54 and combined long waits 7022 to 4921s.
Departures 1457 to 1464, junctions cleared 8795 to 8823. Peak tram
hold unchanged 26.2s and zero off-road samples. Car/car 594 to 560,
bus/tram 607 to 602 and tram/tram 2961 to 2934. Car/bus rose 1004
to 1016, bus/bus 944 to 956 and car/tram 4482 to 4564. Car/tram
at rounded (9,15) rose 638 to 704 and at (51,69) rose 15 to 52.

### Pirotska folded tram terminal

The production TM28 and TM51 paths begin A-B-A, repeating .707 tiles
of track. The old simulation drove back to A after reaching B, changed
direction and traversed the spur again. Retain the source polyline and
stop distances, use B for service reversal only when no earlier stop
is lost. The new stop-order regression failed on TM51 before the change.
Both shapes now reverse once and serve Pirotska once in the test.
All 110 contracts passed. Reviewed six staged Chromium frames at
dist/foldTip/view.jpg. TM51 stopped at the tip and rolled back without
flipping its body. The cab still spans the adjacent road lanes.

Four 300s replays with --contacts=all, seeds 0,1,5170,8099. First batch
exited 143, retained completed seed 1 and reran the other three.
bothDwell to foldTip at rounded (9,15) car/tram 704 to 312 and
tram/tram 57 to 19. Citywide car/tram 4564 to 4113, unique pairs
unchanged 845. Car/car 560 to 610, car/bus 1016 to 1035, bus/bus
956 to 1015, bus/tram 602 to 603, tram/tram 2934 to 3021. Long-held
buses 54 to 55 and combined long waits 4921 to 5032s. Peak tram hold
26.2s, departures 1464, zero off-road samples. Junctions cleared 8823
to 8952. A semi swept along osm:672924371 at offsets ±.065 and ±.28
intersected the union of tram paths throughout the segment. Moving a
queue sideways alone cannot clear the turnout.

### Pirotska upstream admission

Reserve the far signal and the shared track from both the long
southbound approach and the short westbound feeder. Recheck the
signal on arrival. Initial replays crashed on a null lane strip at
the short exit in seeds 1 and 8099. Bound that segment conservatively
and exercise the turning sedan as well as a through truck and a
police car on the feeder in test-junction-exit.js. All 110 contracts
passed. Reviewed six staged Chromium frames each in dist/spiral/view.jpg
and dist/sideWeb/view.jpg. Truck and police car waited upstream while
TM51 occupied the platform then cleared the junction in separate
26.5s runs. The first side capture omitted a link in its staged
route. Repeated with the complete route and verified the intended exit.

Four 300s replays with --contacts=all and seeds 0,1,5170,8099,
foldTip to spurSide. Car/tram at rounded (9,15) 312 to 6, (9,16)
171 to 119, (9,17) 31 to 117. Citywide car/tram 4113 to 3769,
car/car 610 to 491, car/bus 1035 to 1003, bus/bus 1015 to 960,
tram/tram 3021 to 2993, bus/tram 603 to 604. Peak tram hold 26.2s
and no off-road samples. Departures 1464 to 1469 but long-held
buses 55 to 60 and combined waits 5032 to 5522s. Junctions cleared
8952 to 8761. In seed 8099 car:78 waited 191s upstream, with sampled
green opportunities rejected by tram or junction conflict checks.
Seed 5170 car:65 on the northbound approach waited 174s. Keep both
queue regressions open.

### Occupied Pirotska crossover

In the rejected tram clearance experiment, seed 8099 car:16 waited
on 672924362 for 288281161. At 67s car:6 reached the northbound red
on 672925846. Its normal stopping pose intersected the side of car:16.
Neither needed to violate a signal or a junction claim for this to occur.

A permanent .40 nose setback increased car/tram samples at rounded
(9,17) from 117 to 192 and long bus holds from 60 to 64. Rejected.
Instead compare the normal stopping footprint with the cars on the
crossover, using the existing edge index. Keep the extra gap only
while obstructed. The staged Chromium view dist/occupiedLine/stop.png
shows the sedan behind the hatchback with visible ground between them
and the footprint check returned false. The paired fixture without a
setback failed with "northbound nose obstructs the Pirotska crossover".

With the experimental tram check in an isolated copy, 100s seed 8099
showed zero sampled contacts between these IDs versus one each second
from 67 through 84 without the gap. The tram experiment remains excluded.
Four production 300s replays (0,1,5170,8099 with --contacts=all)
matched the prior totals for all six vehicle pair types, 8761 junctions
cleared, 1469 departures, 60 long bus holds and zero off-road samples.
The original production runs did not trigger this specific collision.
The 191s and 174s queues still need resolution.

### Short merge and opposing trailers at Todor Aleksandrov

Seed 5170 with the isolated tram clearance experiment produced ten
one-second contacts between car:123 and car:129 at 250–259s. A truck
stopped .203 tiles along a .369 tile exit with a .305 tile rear overhang
from its centre. The straight queue had stopped .35 before the merge.
A permanent setback on the straight approach moved congestion elsewhere.
Checking the trailer only at the merge also left the waiting truck in
the turning path. Hold semis on 668557311 before 672999662 when the
short exit or the last tile of the straight approach is occupied.

The alternate eastbound turn exposed overlapping opposing lanes.
Moving both sides failed test-junction-exit (bus 200) and
test-tram-junction (rail clearance). Keep 300225753 fixed and shift
the three westbound lanes together by .14 tiles on 668557311.
The final 110 Node contracts passed including both failures and 101
samples of on-road opposing truck poses. Chromium 25s staged run
dist/mergeWestFinal/view.jpg showed the trucks passing and leaving,
with no footprint overlap at 50ms steps. The isolated 270s replay
dist/mergeWestFinal/retry.log had zero contacts for the pair.
Experimental tram clearance remains excluded.

Four 300s replays with seeds 0,1,5170,8099 and --contacts=all
(gapCheck to westOnly). Car/car 491 to 483, car/bus 1003 to 1009,
bus/bus 960 to 961, car/tram 3769 to 3771, bus/tram 604 to 584,
tram/tram 2993 to 2999. No off-road samples. Junctions cleared
8761 to 8723, departures 1469 to 1468, 60 long bus holds both ways.
Keep the car/bus increase near (32,28) and Pirotska queue open.

### Veslets opposing tram clearance

Way 20310067 shares its alignment with the simulated tram path.
At 50%, 60% and 70% of its length even a hatchback against the kerb
cannot maintain the .06 tile tram buffer. A permanent diversion increased
car/tram overlap samples from 3771 to 3809. A first conditional approach
included same-direction traffic and produced 3798. Both were rejected.

Check geometry once per edge and use the observed tram heading and speed
when selecting a route. An oncoming tram or one approaching the far bend
from the east can trigger a bounded alternative search. Retain the original
destination and keep the original route if the search fails. This is a
simulation preference, with no change to the OSM data or bus routes.
The estimate cannot anticipate an unexpected delay after commitment.

The fixture checks both approaches and five vehicle types. The alternative
to the far endpoint follows 15 directed edges. Chromium dist/vesEast/view.jpg
showed a hatchback proceeding east onto 20310203 and TM56 turning north
at the other end with no car in its path. In isolated seed 8099 with the
experimental crossover change, car:16 car/tram samples at 155–190s
fell from 28 in combinedGap to zero in vesEast/experiment.log.
Earlier Pirotska contacts remain a separate problem.

Four 300s replays (0,1,5170,8099 with --contacts=all) from westOnly to
vesEastRun. Car/tram 3771 to 3750, car/car 483 to 464, car/bus 1009 to
1010, bus/bus 961 to 957, bus/tram 584 and tram/tram 2999 unchanged.
Zero off-road samples. Junctions cleared 8723 to 8732. Both sets had
1468 departures and 60 long bus holds totaling 5524.2s.

### Pirotska crossover and Dondukov fork

The earlier crossover trial exposed real conflicts at adjacent signals,
the truck merge and Veslets. With those fixes in place the tighter
tram check now reduces car/tram samples without repeating the 18
car/car samples at (9,16). Keep the full road reservation. Bound only
the tram check on way 672924362 using the extreme projections of
every continuation and the vehicle diagonal. The regression sweeps
all four corners at 101 positions per lane, approach, kind and exit.

At the Dondukov fork, N1 stopped across a hatchback's return turn and
N3 clipped an opposing sedan. A permanent eastbound setback caused 57
car/bus samples at rounded (34,28) versus 6 with just the crossover.
Leave extra room only when the return turn is occupied. Shift westbound
coaches outward as they leave the bend and smooth the shift with the
existing lane profile. The two original poses failed the 101-point
clearance fixtures at samples 50 and 32. Both now pass. Chromium
dist/forkDynamic/view.jpg shows the staged N1 turn and N3 pass.
dist/forkWestWeb/view.jpg shows the police car reaching the far end of
the crossover beside stationary TM56 in 8.6 seconds.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. The optional flag includes each stopped car's longest
episode. Comparing vesEastRun to forkDynamic, seed 8099 car:78 went from
190.8s to 66.3s on 672924369. Seed 5170 car:65 went from 174.4s on
672925846 to 49.2s on 672924362. Car/bus at rounded (32,28) 10 to 0.
Citywide car/tram 3750 to 3599, car/bus 1010 to 996, bus/bus 957 to 946,
car/car 464 to 470, bus/tram 584 to 599, tram/tram 2999 to 3001.
Junctions cleared 8732 to 8774, queued cars 180 to 203, departures
1468 to 1469. Long-held buses 60 to 58, combined holds 5524.2s to
5253.85s. Peak tram hold 26.2s. Zero off-road samples. Keep N4 contacts
at (7,24) and (6,28) open. Sample counts include repeated contacts.

### Botev westbound N4 and northbound route 200

At (7.92,21.69) the ordinary N4 stop position blocks route 200's
left turn. Use a .46-tile nose setback while the northbound coach
approaches within 1.8 tiles. Keep the existing signal, reservations
and ordinary stop position when that coach clears. A permanent
setback caused waits over 130 seconds on the paired signals.

Run node tools/test-bus-green-window.js. The test samples 201 poses
on the turn with .065 tile clearance, then drives both buses from
upstream through the actual signal cycle. Reviewed nine Chromium
frames in dist/n4Moving/view.jpg. N4 held at s=66.49 as route 200
entered, advanced to the ordinary line at 66.905 and followed on
the next green. This staged test isolates the buses without trams.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. Aggregate counts for n4Conditional matched
forkDynamic including 1469 departures, 58 long bus holds, 599
bus/tram overlap samples and zero off-road samples. The isolated
turn fix does not address the downstream N4 tram conflict by itself.

### Corrected bus wait baseline

The requested distance to the Botev stop line could increment the
odometer by 7.105427357601002e-15 tiles even as the route position
remained exactly 66.90485403266295. This split a single continuous
wait into short episodes. Count the actual change of route position
before any terminal wrap. No new movement threshold. The regression
in node tools/test-bus-green-window.js recorded 36.00000000000001
instead of 36 before the fix and now holds exactly for 80 substeps.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. cmp matched all four contact logs byte for byte
between n4Conditional and actualTravel. Same 1469 departures and
8774 junctions cleared. Zero off-road samples. Use the corrected
baseline for future wait comparisons. Trips held on-road at least
60 seconds across the four runs rose from 58 to 65, with 6078.25s
in long episodes versus 5253.85s previously reported. Older totals
understate stationary time. These metrics include legitimate waits.

An isolated early tram hold experiment let route 200 clear in a
Chromium scene with TM51. The corrected 270s seed 1 replay of the
experiment exposed a 95s N4 wait at 162.25s. Do not ship that rule.

### Coordinated simulated signals at northern Botev

The two OSM junctions at (7.92,21.69) and (7.37,21.93) used separate
coordinate-based offsets. The southbound light closed too early for
the N4 turn. Its simulated offset is now 5 seconds, opening at second
3 of the cycle, approximately .854/.48 seconds after the westbound
green at 1.21. Both retain the 16s cycle and normal clearance intervals.
This is simulated timing only. Check the actual final fraction of the
turn from the approach line before admitting the coach. Applying that
change to every approach produced 104 long waits in botevFinal and
was rejected. Other junctions still need individual clearance review.

node tools/test-bus-green-window.js samples all 320 departure times
at 50ms intervals. The offset alone failed the rear clearance assertion.
The pair now has at least 2s of usable green and clears continuously
on the first clear cycle. Run node tools/replay-traffic.js 300 SEED
--contacts=all --all-waits for 0,1,5170,8099. From actualTravel to
botevPair, trips held on road for 60s or more 65 to 61, combined
long holds 6078.25s to 5483.15s, departures 1469 to 1474, junctions
cleared 8774 to 8839. No off-road samples. Car/car 470 to 445,
car/tram 3599 to 3475, car/bus 996 to 1049, bus/bus 946 to 971,
bus/tram 599 to 605, tram/tram 3001 to 3068. Locally for pairs
involving 1kz5mom or zhmkbj with first actor x<9 and 20<y<28,
bus/tram 34 to 22, bus/bus 8 to 2, car/bus 0 to 7. These are
repeated samples. Inspect the new car contacts and northbound
q2hjsg waits of 66 to 69 seconds before signing off.

### Route 200 at the northbound Botev merge

Seed 0 semi car:133 turned across stationary route 200, then waited
for green with its rear inside the bus. At (7.84,22.04) leave .26
tiles ahead of the northbound coach nose. The regression in
node tools/test-junction-exit.js fails with the old .045 setback.
It checks both moving bodies every .05s, simultaneous red/queue
hold and bus departure. Chromium dist/botevTruck/view.jpg shows
the turning truck, stopped queue and departure. The staged truck
used the box truck visual with the semi simulation dimensions.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From botevPair to trailerRoom, the five original
truck/coach overlap samples fell to zero. Long-held trips 61 to 60
and long holds 5483.15s to 5399.70s. Departures 1474 to 1473.
Car/car 445 to 473, car/bus 1049 to 1063, bus/bus 971 to 967,
car/tram 3475 to 3459, bus/tram 605 to 603, tram/tram 3068 to 3053.
No off-road samples. Seed 5170 now has 20 samples of car:112 against
westbound route 200 at the Dondukov fork. Inspect the following gap.

### Following a coach across a bend

The incoming tangent on 554835481 segment 1 reverse missed a
stopped westbound bus on segment 0. Check the planned outgoing lane
before the follower changes segments at a gentle non-junction bend.
Use arc distance to the coach and the follower's outgoing offset.
The new node tools/test-junction-exit.js case failed with the original
incoming-only test. It checks clearance every .05s, queueing on the
incoming segment and resumed motion after the bus departs. Reviewed
nine Chromium frames in dist/followBend/view.jpg. The staged truck
used the box truck visual with semi dimensions and stopped at s=.925
on the .959-tile incoming segment before following the departing bus.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From trailerRoom to followBend, the 20 seed 5170
and 17 seed 0 truck/coach samples at rounded (34,28) fell to zero.
There is still a separate contact at 199s near (35,28) in seed 5170.
Citywide car/bus 1063 to 1018 and bus/bus 967 to 968, other pair
counts unchanged. Long-held trips 60, combined long holds 5399.70s,
departures 1473 and zero off-road samples unchanged. Junctions cleared
8832 to 8833. The next largest repeated car/coach contact is a taxi
beside route 79 in seed 1 at (86,20).

### Bay departure into passing traffic

In seed 1 at 226s route 79 stayed at s=9.990 while its bay offset
fell from 1 to .25 in half a second, moving into taxi car:75. Check
the destination lane at a served stop against indexed parallel
traffic before releasing the brake. Preserve movement out of existing
overlaps. Applying the hold throughout all lateral motion produced
99 long waits and was rejected. A centre-only test clipped the
departing taxi in Chromium. Check the full vehicle footprint.

node tools/test-junction-exit.js covers stationary and moving taxi
poses and departure after clearance. Reviewed nine Chromium frames
in dist/bayRear/view.jpg. Route 79 stayed in the bay as the taxi
accelerated and then followed. Run node tools/replay-traffic.js
300 SEED --contacts=all --all-waits for 0,1,5170,8099. From followBend
to bayRear the original 30 samples fell to zero. Car/bus 1018 to
982 and bus/bus 968 to 935, other pair counts unchanged. Trips held
30s including inactive slots 300 to 301, on-road 60s holds unchanged
at 60 trips and 5399.70s. Departures 1473 and zero off-road samples.
This addresses parallel traffic at the start of departure. It does
not establish full bay reservation or crossing clearance.

### Opposing trolleybuses at a shared boundary terminal

Seed 8099 at 219–246s had one line 7 coach stopped .37 tiles from
the western boundary behind another service. The second returned
through its body and could not change direction. Keep an arrival
1.55 tiles upstream while an outbound coach occupies the first tile
or an arriving coach is still turning at that shared endpoint.
The original failed at step 52 of the new node tools/test-bus-edge-return.js
fixture. The test samples both footprints at 50ms intervals and checks
the second coach resumes on its outbound route. Reviewed nine
Chromium frames in dist/sevenEdge/view.jpg with the modern trolley
body. The coaches waited apart, passed and resumed after layover.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From bayRear to sevenEdge all 28 line 7 pair
samples disappeared. Citywide bus/bus 935 to 907. Other pair counts
unchanged. Departures 1473, on-road long holds 60 trips and 5399.70s,
junctions cleared 8833 and zero off-road samples unchanged. This
covers shared network return tapers, not arbitrary terminal geometry.

### Sveta Nedelya running tracks

TM33, TM34 and TM55 use three quantized alignments north of the
Vitosha turnout. Fit common directional tracks through the platform
using the shared RailGeometry path for train poses and rendered rails.
The .23 tile lateral offset is inferred for game clearance. Taper
at both ends to retain source joins. No change to source data or
stop sequence. node tools/test-tram-curves.js checks continuity and
18,040 opposing poses across five paths and four served platforms.
Reviewed nine Chromium frames dist/northLead/view.jpg showing TM34
approaching and dwelling while TM55 leaves on the separate track.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From sevenEdge to northLead with at least one tram
in 24<x<26 and 30.5<y<34.75, tram/tram 134 to 25, car/tram 3 to 0
and bus/tram 5 to 12. Citywide tram/tram 3053 to 2947, car/tram
3459 to 3456, bus/tram 603 to 611, car/car 473 to 466, car/bus 982
to 980, bus/bus 907 to 908. Junctions cleared 8833 to 8821.
Long-held trips 60 and zero off-road samples unchanged. Remaining
conflicts include opposing trams at tapered ends and route 200 at
the northern switch. These samples include repeated contacts.

### Sveta Nedelya route 200 admission

The first signal is .406 tiles from the clipped bus origin, too close
for a red-light queue clear of the tracks. Defer dispatch until the
full coach can clear on green and the existing approach reservation
succeeds. node tools/test-bus-terminal-circuit.js checks red, late
green, tram occupancy and continuous departure with a held junction.
Chromium dist/railOrigin/view.jpg confirmed no dispatch on red and
also exposed a sharp heading change on the first short segment.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From northLead to railOrigin the 12 bus/tram
samples in 24<x<26 and 30.5<y<34.75 fell to zero. Citywide bus/tram
611 to 603, tram/tram 2947 to 2959, car/car 466 to 458, car/bus
980 to 982, bus/bus 908 to 904, car/tram 3456 to 3459. Long holds
60 to 59, departures 1473 to 1471 and inactive seconds 8075 to 8214.
No off-road samples. Signal clearance does not resolve the two
narrow switches on the adjacent track.

### Short origin axle motion

At route 200 the first source segment is .138 tiles, shorter than
the .211-tile centre-to-axle distance. The pose previously jumped
backward and rotated about 76 degrees at the first vertex. Continue
the incoming tangent behind the origin for the rear axle, keeping the
centre on route. node tools/test-bus-terminal-circuit.js checks 501
poses for road clearance, forward progress, displacement and heading.
The original failed the displacement assertion. Reviewed nine close
Chromium frames dist/railAxle/view.jpg including the turn at .06-tile
intervals. The heading now progresses smoothly. The vehicle still
appears directly at its interior service origin on dispatch.

Run node tools/replay-traffic.js 300 SEED --contacts=all --all-waits
for 0,1,5170,8099. From railOrigin to railAxle car/bus 982 to 981,
bus/bus 904 to 903. No new sampled contact pair/time keys. All other
pair counts unchanged. Long holds 59, departures 1471, no off-road
samples. The shared change applies to other short entries as well.

### Northern Sveta Nedelya switch

Extended the inferred paired bend through the TM33/34/55 turnout.
The opposing sweep in test-tram-curves failed on the old geometry.
The first fit left a gap between beds. Reviewed the corrected pair in
Chromium dist/northBed/view.jpg. The broader coach dispatch radius
and .38-tile westbound setback also restored terminal and junction
clearance. Reviewed route 200 in dist/northSafe/view.jpg.

Four 300s replays with seeds 0,1,5170,8099 and --contacts=all --all-waits
from railAxle to northSafe. For trams within 23<x<29 and 29<y<31.7
tram/tram 24 to 0 and car/tram 3 to 0, bus/tram stayed zero. Extending
to 27.25<y<34.75 leaves 52 tram/tram, 10 car/tram and 13 bus/tram
samples. Citywide car/car 458 to 464, car/bus 981 to 979, bus/bus
903 to 902, car/tram 3459 to 3400, bus/tram 603 to 602 and tram/tram
2959 to 2935. Long on-road holds 59 to 58, junctions cleared 8841 to
8827, queued cars 196 to 198. No off-road samples. Repeated contacts
count multiple times. Local clearance does not establish citywide safety.

### Southern Sveta Nedelya join

Carry both directional tracks past y=34.75 through the two different
source subdivisions. The expanded opposing sweep failed on the old
alignment. A first fit failed the turnout rotation bound. Blending
back to the western branch restored continuity. Reviewed nine staged
Chromium frames in dist/southJoin/view.jpg. TM34 and TM55 passed on
distinct rails. All 110 local contracts passed.

Four 300s replays with seeds 0,1,5170,8099 and --contacts=all --all-waits
from northSafe to southJoin. In 23<x<29 and 31.7<y<37 tram/tram
samples fell from 12 to zero, with no other tram overlap samples.
Citywide tram/tram 2935 to 2915, car/tram 3400 to 3422, bus/tram
602 unchanged, car/car 464 to 468, car/bus 979 to 973, bus/bus
902 to 900. Junctions cleared 8827 to 8825. No off-road samples.
Long bus holds rose from 58 to 60 and 5277.2 to 5423 seconds.
In seed 1 at 189.55s N2 kspxwl:1:1 waited 65s near (27.36,26.14)
with route 200 behind. Signal-window accounted for 49.85s,
downstream 8.4s, junction 6.3s and rail crossing .7s.

### N2 staggered crossing after tram clearance

Seed 1 at 191.5s, car:126 claimed both lights while the tram kept
N2 outside the first box. At later openings car:11, car:152 and N4
occupied the route. Retrying first after a cycle, holding back the
next car at the north entrance and rerouting the reversing van did
not break the queue. The detour also increased the route to a test
destination from 6.7 to 87 tiles. Discarded these trials.

On the eastbound rail approach, give a coach waiting for a tram
the remaining departure window only when it needs the same two
signal boxes. Use junction IDs because transit events copy the nodes.
No early claims or signal changes. The test-junction-exit fixture
failed on the previous code. In nine staged Chromium frames
dist/n2Match/view.jpg N2 turned sharply, the truck held outside
the crossing and then advanced. The staged run starts after tram
passage. The following full replays include tram movement.

Four 300s runs with seeds 0,1,5170,8099 and --contacts=all --all-waits
from southJoin to n2Final. N2 and route 200 no longer reached 60s
in the flagged queue. Long holds 60 to 58, 5423 to 5292.5 seconds.
In 26<x<29 and 25<y<28 total overlap samples 184 to 175 including
car/bus 19 to 20. Citywide car/car 468 to 456, car/bus 973 to 976,
bus/bus 900 to 897, car/tram 3422 to 3434, bus/tram 602 to 603,
tram/tram 2915 to 2918. Junctions cleared 8825 to 8809, departures
1473 to 1474. No off-road samples. These are repeated samples.

### Coach headings through tight bends and clipped ends

A .024-tile sweep of scheduled routes showed 22 heading changes over
15 degrees before endpoint inclusion, including 167.82 degrees on
94 and 200. N2 at the staggered lights was smooth at substep scale.
For bends exceeding 120 degrees interpolate the signed tangent turn
across the wheelbase. Avoid projecting a sub-half-metre boundary stub
behind the bus and continue the chord into short clipped exits.

All 110 local contracts passed. test-bus-edge-return now covers 114
paths including endpoints, 289933 steps, max heading change 12.05
degrees and no roadClear failures. This sweep uses zero bay offset.
Nine staged Chromium frames in dist/coachYaw/view.jpg show 94
turning continuously at the tight hairpin, still close to the curb.

Four 300s runs with seeds 0,1,5170,8099 and --contacts=all --all-waits
from n2Final to coachYaw. Car/car 456 to 458, car/bus 976 to 959,
bus/bus 897 to 881, car/tram 3434 to 3435, bus/tram 603 to 618,
tram/tram 2918 to 2927. Junctions cleared 8809 to 8789, departures
1474 to 1475. Zero off-road samples. Long holds 58 to 63. All five
new holds were in seed 0 behind route 94 near (51.9,68.5), 150.35s.

### Terminal queue priority after a missed signal window

In seed 0 TM40 was already stopped inside the exit sweep throughout
162.10–166.25s. Opposing line 8 then occupied the shared hairpin at
176.8s. Give the older approach a chance to enter after a missed
16s cycle when its downstream green is within three seconds. Compare
wait ages and bound the yield to two cycles. Each vehicle must still
pass the ordinary reservation, signal, tram and pedestrian checks.
A single-cycle cap produced 65 prolonged waits and was discarded.

The test-bus-green-window fixture covers both coaches, their clearance,
expiry at 32 seconds and a pedestrian blocking admission after expiry.
Nine staged Chromium frames in dist/coachTwo/view.jpg show route 94
crossing first and line 8 advancing on the next green. No trams in
the staged view. Full replays include trams.

Four 300s replays with seeds 0,1,5170,8099 and --contacts=all --all-waits
from coachYaw to coachTwo. Long bus holds 63 to 58, combined duration
5665.9 to 4734.7 seconds. Car/car 458 to 459, car/bus 959 to 960,
bus/bus 881 to 876, car/tram 3435 to 3421, bus/tram 618 to 601,
tram/tram 2927 to 2935. These are repeated overlap samples. No
off-road samples. Junctions cleared 8789 to 8763, departures 1475
to 1473 and queued cars 193 to 203. In seed 0 the original route 94
wait cleared but four later services still waited 70–73 seconds.
The seed 8099 queue behind line 5 remains at about 110 seconds.

### Terminal car queue and short feeder

Seed 8099 car:80, a van, waited at the southwest approach ahead
of line 5 from 146.7s to 258.05s. Seven openings passed with tram,
exit or junction conflicts. Trial rail gap requests and longer
reservations increased other waits. Discarded both. Give a car at
the line after two full cycles the same opportunity as a waiting
bus when the competing trolleybus arrived later. Limit its priority
to one cycle. The ordinary green and clearance checks still apply.
A one-cycle eligibility trial raised prolonged waits in seed 5170
from four to fourteen, and exposed 27 samples of car:44 overlapping
car:23. The short feeder is inside the crossing road. Stage upstream,
check its lane sweep and claim the junction before entering.

The two new test-junction-exit cases check the feeder against the
waiting truck footprint and both arrival and departure at the rail
terminal. Reviewed nine staged Chromium frames dist/vanLater/view.jpg.
The van crossed before line 8 resumed. No trams in that staged scene.
Four 300s runs with seeds 0,1,5170,8099 and --contacts=all --all-waits
from coachTwo to vanLater include trams. The van waited 66s instead
of 111s. Citywide prolonged holds 58 to 57, 4734.7 to 4396.55s.
Car/car 459 to 458, car/bus 960 to 940, bus/bus 876 to 879,
car/tram 3421 to 3418, bus/tram 601 to 596, tram/tram 2935 to 2937.
Repeated contacts count multiple times. Junctions cleared 8763 to
8766, queued cars 203 to 205, departures unchanged at 1473. No
off-road samples. Line 5 still waited over one minute.

### Traffic diagnostics by line

The diagnostics dialog samples the current fleet on demand. The distance
to a feed position measures display separation, not location accuracy.
The road check covers active simulated road vehicles. Mixed feed states
are covered in test-traffic-units. All 110 Node contracts passed.
Focused Chromium checks at 360 × 760 verified English and Bulgarian,
a 16-second cycle and line totals matching 237 simulated vehicles offline.
Reviewed both tables and summaries in dist/trafficDiag/final. The longer
visual run exited 143 after 09-dense-walking-landscape, before reload.
No full visual pass claimed.

### Vazrazhdane Square, TM28

The two GTFS shapes converge at the bend. Fit a shared tangent arc
with directional rails and taper back to the original vertices.
No change to the source shapes or stop distances. The first fit failed
the turnout step limit. Adjusted the arc stations, retained the limit
and added independent sweeps of the two coaches through the platform
in both directions. test-tram-curves passed with 31,500 paired samples.
Reviewed staged Chromium approach and dwell frames in dist/vazArc.
The two bodies stay separate. The outer cab still overhangs the road.

Four 300s runs with --contacts=all --all-waits, seeds 0,1,5170,8099,
vanLater to vazArc. In the western approach (x < 9 and 15.25 < y < 25.5)
TM28 against itself 76 to zero, against all trams 216 to 104, cars
282 to 168 and buses 9 to 4. Counts are repeated contact samples.
Citywide tram/tram 2937 to 2816 and bus/tram 596 to 571. Car/tram
3418 to 3482, notably near x=6 and y=30 and 41–44. Car/car 458 to
484, car/bus 940 to 950, bus/bus 879 to 897. Queued cars 205 to
187, junctions cleared 8766 to 8755, bus departures 1473 to 1472,
prolonged on-road waits 57 to 56 and combined duration 4396.55 to
4413.35 seconds. No off-road samples. Approach tapers and interactions
with other services remain unresolved.

Rejected vazArc. The changed distance between the northbound coach
lane and rails altered the lane selected by route 200. It reached
the signal window instead of waiting behind the car at the pedestrian
crossing. test-junction-exit failed. Moving the arc centre east .2
tiles (vazEast) restored both arrival orders and passed 110 contracts,
but increased prolonged waits to 58 and car/tram samples to 3622.
An early merge onto the original source alignments led to overlapping
tram bodies at y=22.4. Discarded it.

The gentler turn (vazShort, centre x=5.85, exit angle 1.30 radians)
keeps the separate approaches. Compared to vanLater with the same
four seeds, TM28 contacts in the above window fell from 76 to zero
against itself, 216 to 98 against all trams and 282 to 150 against
cars, but rose from 9 to 26 against buses. Citywide tram/tram 2937 to
2802, bus/tram 596 to 588, car/tram 3418 to 3609, car/car 458 to 529,
car/bus 940 to 967 and bus/bus unchanged at 879. Queued cars 205 to
188, junctions cleared 8766 to 8778, departures 1473 to 1472 and
prolonged on-road waits 57 to 55 (4396.55 to 4218.55 seconds).
No off-road samples. These road conflicts still block phase acceptance.

The compact station sign between the tracks intersected the coach
sweep on vazEast. Try .28 tile clearance first, retaining .225 as
fallback. The resulting sign on the verge at (6.0285,25.3705) had
zero nominal box contacts over both TM28 paths in both directions
at .005 tile intervals on vazShort.

All 110 contracts passed on vazShort, including test-junction-exit.
Reviewed nine staged Chromium frames at dist/vazShort/view.jpg. Both
coaches stay separate at dwell and the marker sits on the verge.
The earlier full Chromium run through reload and both language checks
passed in dist/reloadCheck before the final curve revision.

### Botev through tracks and road queues

In vazShort, 1307 of 3609 car/tram samples had a car inside
5 < x < 7 and 27 < y < 45. Two nominal lanes on each carriageway
overlap the tram sweep. Keep their mapped indices and merge the
queues into one outer strip per direction using sharesStrip. In
botevNow the count fell to 453, but the seven GTFS chords still
produced distinct rails through the straight. In botevMedian the
chords use common directional tracks between the original joins.
Reviewed nine Chromium frames with two TM32 trams and staged trucks
in dist/botevMedian/view.jpg. Remaining conflicts included the N4
stopped near (5.96,31.05) and TM23 in seed 0, seconds 15–16.

Carry N4 through the signal in the outer lane. The first transition
(botevCoach) still intersected the coach in independent sweeps and
had 66 prolonged on-road waits, including long delays on Praga.
Bring the rails together earlier at y=30.9. The added regression
in test-bus-rail-lane sweeps trucks from both nominal lanes on both
carriageways and a stationary N4 against all seven alignments in both
directions. Reviewed nine Chromium frames dist/botevTaper/view.jpg
of TM23 passing the stationary coach. The approach still has multiple
branches. These staged captures isolate vehicle geometry from demand.

Rejected botevTaper because the graph advertised two independent
lanes on one strip. Preserve the OSM count and model one usable queue
per carriageway. botevStrip exposed TM51 passing N4 at Positano
without yielding for its shared exit. Keep a .11 clearance there.
botevYield failed the six-tram merge because N4 changed lanes before
the turn. Delay the shift until the turning branch has passed.
The original test-tram-junction assertions now pass. All 110 Node
contracts passed on botevMerge. Reviewed nine final staged Chromium
frames in dist/botevMerge/view.jpg showing TM23 clearing N4.

Four 300s replays with --contacts=all --all-waits, seeds 0,1,5170,8099.
vazShort to botevMerge in the above window 1307 to 353 car/tram
samples. Citywide car/tram 3609 to 2890, car/bus 967 to 930,
tram/tram 2802 to 2790, bus/tram 588 to 628, car/car 529 to 582,
bus/bus 879 to 899. These are repeated contact samples. No off-road
samples. Junctions cleared 8778 to 8733, queued cars 188 to 199,
departures 1472 to 1462, trips held on road at least 60s 55 to 54,
combined long holds 4218.55 to 4228.5s. More bus/tram contacts near
(6,27), (58,78) and (8,23). Phase acceptance remains open.

### Dondukov and Vasil Levski split crossing

At the Opera junction the two rail approaches have separate tracks
and a controller beyond the near intersection. Reserve both boxes
before entering. Keep waiting noses clear of the outer road lane
as well as the tram. A bus delayed inside the approach must still
obey the downstream stop line. For seven turning services carry the
offset along the rail-side normal through the bend. Check 801 poses
per service for forward progress, road fit and track clearance.
The X43 and truck fixtures exercise both approaches on red and green.

Early trials moving just the stop lines left 138 local bus/tram
samples. Moving only the coaches displaced conflicts to cars (503
car/tram samples). The combined trial exposed three regressions.
The old-line retry and red-line tests require distinguishing a
vehicle already inside the extended approach from a fresh arrival.
An outer-lane car at the westbound junction waited over 44 seconds
when the perpendicular coach stopped too close to the displaced lane.
At the separate Vasil Levski crossing, trolleybus 6 could dispatch
in front of TM24 or into route 200's reserved exit. Check the
four-second simulated rail sweep and active coach claims at dispatch.
The new reservation fixture failed on car-only claims. Exclude
removed coaches from dispatch checks, preserving the existing
fleet renewal contract. All 110 Node contracts passed on operaActive.

Rejected a wider merge-priority trial (operaPriority). Relative to
operaClaims it reduced long on-road waits from 87 to 72 but raised
inactive service time from 8378 to 11344 seconds and cut departures
from 1451 to 1432.

Reviewed nine staged Chromium frames in dist/operaActive/view.jpg.
TM22 passes clear of the waiting X43. In the four 300s replays
(seeds 0,1,5170,8099 with --contacts=all --all-waits), botevMerge
to operaActive, 68<x<72 and 21<y<24, bus/tram samples fell 224 to
zero and car/tram 123 to 41. Citywide bus/tram 628 to 411,
car/tram 2890 to 2792, tram/tram 2790 to 2786, bus/bus 899 to 884,
car/car 582 to 480, car/bus 930 to 837. No off-road samples.
Departures 1462 to 1451, junctions cleared 8733 to 8614, queued
cars 199 to 217. Trips held on-road at least 60 seconds rose 54
to 87, long holds 4228.5 to 7730.75 seconds. This is a branch
checkpoint. Queue regressions need follow-up before integration.

### Vasil Levski departure priority

A new service at the shared rail-side origin could fill the exit
before an already delayed bus could claim it. After 12 seconds of
waiting, defer a conflicting departure if the signal is green or
will be green in two seconds. End the courtesy at 48 seconds.
Ordinary swept clearance and active claims still apply. The
terminal circuit fixture checks all three timing boundaries.
Reviewed nine staged Chromium frames (dist/levskiMerge/view.jpg).
N2 leaves first, followed by trolleybus 6. All 110 contracts passed.

Four 300s runs with --contacts=all --all-waits, seeds 0,1,5170,8099,
operaActive to levskiFinal. Prolonged on-road waits 87 to 75, total
long holds 7730.75 to 6257.70 seconds, departures 1451 to 1453,
inactive service 8378 to 8814 seconds. Seed 1 N2 wait fell below 60s
and line 8 went from 126 to 81s. Junctions cleared 8614 to 8640,
queued cars 217 to 208. Bus/tram samples 411 to 404, car/tram 2792
to 2709, bus/bus 884 to 867, tram/tram 2786 to 2780, car/car 480 to
481, car/bus 837 to 839. No off-road samples. Dondukov retained
zero local bus/tram samples. Still above the 54 prolonged waits
before the Opera work.

Rejected earlier opposing turn prediction (levskiTurn, 87 prolonged
waits and 415 bus/tram samples), earlier tram holds (levskiEarly,
73 waits but 415 bus/tram samples), and their combination with
dispatch priority (levskiCombo, 78 waits and 411 bus/tram samples).

### Northbound N4 beside the Botev tracks

Rejected simulated signal offsets at (50.16,70.78). Trials 3.31
and 1.31 failed the seeded van or route 200 regression. Offsets 0
and 2.31 left 87 and 76 prolonged on-road waits, exceeding 75.
The signal timing is unchanged.

At (6.12,42.5) the N4 outer lane runs parallel to the tracks but
the conservative envelope covered passing trams. Use padded poses
at intervals of at most .025 tiles between the stop line and rear
clearance. The new test verifies an obstacle still stops N4 and
the real TM55 fixture passes with .06 clearance. Reviewed nine
staged Chromium frames in dist/nfOuter/view.jpg. All 110 contracts
passed. The suite exited 143 after 108 passes. Confirmed both
remaining processes had stopped and reran test-tram-junction.js
and test-citizen-cadence-trial.js successfully.

levskiFinal to nfOuter, four 300s runs with --contacts=all --all-waits
and seeds 0,1,5170,8099. All four 66.5s N4 waits disappeared.
Prolonged on-road waits 75 to 64, total long holds 6257.7 to
5533.9 seconds. Departures 1453 to 1451, inactive service 8814 to
8963 seconds, junctions cleared 8640 to 8571. No off-road samples.
Bus/tram 404 to 374, car/tram 2709 to 2695, car/car 481 to 462,
car/bus 839 to 909, bus/bus 867 to 871, tram/tram 2780 to 2802.
28 additional car/bus samples involve N1 near (25,26). Inspect
eastbound queue clearance through ways 1259179085 and 609935109.

### Eastern crossing at (79.55,59.56)

A three-lane one-way approach meets both directions of a broad
avenue. The former stop line left a semi across route 213. Derive
the setback from the intersecting road half-width and crossing
angle. Bound it to retain .05 tiles for a vehicle entering the
final segment. An uncapped trial extended the line upstream of
that segment. Check a semi and hatchback in all three lanes against
241 route 213 poses each at red and verify release on green.
Inspected nine staged Chromium frames (dist/eastRoom/view.jpg).
Route 213 cleared the waiting truck.

Four 300s runs with --contacts=all --all-waits, seeds 0,1,5170,8099.
nfOuter to eastRoom in the window within 1.25 tiles of (79.3,59.7)
on each axis, car/bus samples 125 to 20, bus/bus 105 to 107,
car/car 1 to 5. Citywide car/bus 909 to 800, bus/bus 871 to 863,
bus/tram 374 to 366, tram/tram 2802 to 2786, car/tram 2695 to
2726, car/car unchanged at 462. No off-road samples. Prolonged
on-road waits unchanged at 64, total long holds 5533.9 to 5621.3
seconds. Departures 1451 to 1453, junctions cleared 8571 to 8576.
All 110 Node contracts passed on eastRoom.

### Eastern bus queues and adjacent turns

Projected bus shapes missed the broad crossing setback even when
they passed within .003 tiles of the source vertex. Use the same
divided approach classification as cars. At red, 29 of 34 service
paths previously obstructed at least one transverse path in the
.025 clearance fixture. All 34 now clear 201 poses per transverse
path and depart on green. Follow queued cars beyond short aligned
road segments up to the longest leader gap. Test two semis on
opposite sides of a .248-tile link through red and release.

Reject the setback alone. Route 280 waited on the broad reservation
of 213 while 213 waited for its exit. Prolonged waits rose to 291.
Use actual sampled coach poses through the three nearby junctions.
The previous envelope failed the new simultaneous reservation
fixture. The revised one permits the two movements and checks all
3721 pose pairs. Reviewed nine staged Chromium frames showing 213
passing stopped 72 in dist/eastTriple/view.jpg. All 110 contracts
passed on eastFinal. The process exited 143 after 50 passes and the
60 outstanding tests ran after confirming no test processes remained.

Four 300s runs, seeds 0,1,5170,8099 with --contacts=all --all-waits.
eastRoom to eastFinal, within 1.25 tiles of (79.3,59.7) per axis,
bus/bus samples 107 to 2, car/bus 20 to 1, car/car 5 to 1. Citywide
bus/bus 863 to 810, car/bus 800 to 759, car/car 462 to 435,
bus/tram 366 to 347, car/tram 2726 to 2782, tram/tram 2786 to 2791.
No off-road samples. Prolonged on-road waits 64 to 63, combined
long holds 5621.3 to 5489.25 seconds. Trips held 30 seconds or
more increased 270 to 330, departures fell 1453 to 1433, inactive
service rose 8994 to 9308 seconds. Junctions cleared 8576 to 8599.
Throughput and citywide clearance remain open.

## Network and platform audit, 13 December 2026

Run `node tools/audit-traffic-network.js` on the unedited board. The
classification keys group directed edges by road class, lane provenance,
direction and simulated lanes per direction. The graph derives legal turns
from connectivity, geometry and vehicle fit. The bundled ways carry no
restriction relations. Painted roads can attach two-way edges to this graph
for cars, changing connectivity and available turns. They do not redirect
scheduled buses or trolleybuses. This audit excludes player edits.

All four roundabout components close with one incoming and one outgoing
ring edge per node. Their 10, 4, 4 and 4 edges circulate counterclockwise
in east/south coordinates. The road and rail centerlines intersect in
305 segment pairs, including 13 underground road segments. Pairs can
share endpoints. Parallel overlaps are excluded. Layer and tunnel metadata
remain necessary before treating a projected intersection as a conflict.

| Mode | Runs | Ordered stop events | In-board line/platform pairs | Exact | Nearby same name | Missing |
|---|---:|---:|---:|---:|---:|---:|
| Road | 98 | 262 | 262 | 259 | 0 | 3 |
| Rail | 30 | 160 | 92 | 84 | 2 | 6 |

No duplicate run keys or invalid stop distances appeared. Tram keys here
identify a path within this snapshot. Two Boulevard Vitosha markers match
within 0.36 tile. X50 uses Cyrillic Х in OSM and Latin X in the fleet.
Normalizing that identifier restored stop lookup for all three markers.

No retained road run serves the two line 75 markers at Eagles’ Bridge or
line 260 at Five Corners. Tram paths for 6, 7 and 12 fall short of Pirotska
and those for 20, 21 and 22 fall short of San Stefano. These are geometry
coverage gaps. A stop marker alone cannot establish a drivable connection
or a scheduled departure. No generated coordinates were changed.

## San Stefano boundary restoration

The previous generator discarded a crossing when simplification left
one endpoint outside the margin. Segment clipping now precedes simplification.
The generic generator preserves disconnected visits on selected shapes.
The production change uses a narrower regeneration to preserve unrelated
routes and the earlier western crossing. Reproduce from the pre-change
fixture and the archived Sofia GTFS zip with SHA-256
`b9dcd3659d075b49f372d2ab180b556cfc49468c313b706313db1c82cbd37e01`.

```sh
git show f4faf11:game/js/tramroutes.js > /tmp/sofia-before-east.js
python tools/make-tram-routes.py --eastern-edge /tmp/sofia-before-east.js --gtfs "$ARCHIVE"
python tools/test-tram-generator.py
node tools/audit-traffic-network.js
```

GTFS shapes TM8/TM652, TM32/TM31 and TM4/TM3 supply the eastern
crossings for lines 20, 21 and 22. These simplified chords share the
incoming bend. The parallel spacing and bend reservation are simulated.
Reproduction gave identical output. Comparing Game.markTracks before
and after found 14 changed cells, all already reserved by real roads.
The audit now counts 166 rail stop events, 87 exact platform pairs,
two nearby aliases and three unmatched Pirotska pairs. Projected
road/rail segment pairs rose to 308, including 13 underground.

In four 300 s calendar runs (0, 1, 5170, 8099), the first paired-track
trial had 15 sampled tram/tram contacts near the eastern bend. The
reservation reduced these to zero. A shorter approach still had four
and shortening both sides failed the opposing-tram test. The selected
trial holds one direction outside the bend until the trailing cab clears.
Staged Chromium views showed the two coaches passing on separate
rails at San Stefano and waiting in turn at the bend. These scenes
excluded road vehicles.

| Four-run total | Before (priorityCost) | With eastern track (eastBlock) |
|---|---:|---:|
| Car delay, s | 28238.5 | 28039.9 |
| Junctions cleared | 11213 | 11314 |
| Ending queues | 107 | 102 |
| Car/car overlap samples | 390 | 418 |
| Car/bus | 190 | 203 |
| Bus/bus | 45 | 44 |
| Car/tram | 718 | 746 |
| Bus/tram | 34 | 35 |
| Tram/tram | 265 | 225 |
| Off-road car and bus samples | 0 | 0 |

Road conflicts remain open, including the junction near (80.4,31.7).
The longer routes change fleet timing elsewhere. These results do not
establish collision-free operation or phase readiness.

### Clipped route 9 endpoint

For calendar seeds 0/1/5170 over 480 seconds the endpoint controller reduced total contact samples from 502 to 497 and bus–bus samples from seven to five. Junction clearances were 4486/4223/4097, down one in aggregate. The shorter 240-second samples stayed at 52/64/54. The endpoint contract separately verifies stop line, green departure and release after visibility ends.

### Macedonia Square north curve

Calendar seeds 0/1/5170 over 480 seconds recorded 9/4/9 tram–tram contact samples with the bend reservation independent of the main switch. Junction clearances reached 4498/4286/4125. Tram travel fell to 4225.3/4211.4/4225.3 tiles from 4238.7/4261.1/4261.0. The rejected shared extension increased the longest car wait to 325 seconds. The independent block kept it at 225.4 seconds. The remaining sampled rail pairs cluster along the Market Hall approaches.

### Market Hall split and Dondukov westbound merge

Eight-minute calendar replays for seeds 0/1/5170 reduced total contact samples from 430 to 419. The revised branch reservations cleared all 22 sampled tram–tram contacts. Bus pairs fell to three, all in seed 1. Car–tram contacts increased by eight and car–bus contacts by eight. Junction clearances were 4527/4228/4098, down 56 overall. Tram travel fell to 4164.2/4169.7/4164.8 tiles. The Dondukov test sweeps both incoming lane choices from the merge through three single-lane segments. The separate simultaneous freight test remains unchanged.

### Tsar Osvoboditel signal at (78.20, 58.25) · beta 27 source

Run `node tools/audit-osvoboditel-clearance.js`. This sweeps 221 positions per fitted coach route at 0.01-tile intervals (±1.1 tiles around the junction). It tests six stationary road bodies on the inside approach from way 220886123 toward 431859930, with 0.012 tile clearance. Counts are potential geometric conflicts across 1,326 pose pairs per row, independent of timing. Route 94 continues onto its return path.

| Route | Current | Stop 0.38 tile before node plus half-length | Same stop on 0.37 outer offset |
|---|---:|---:|---:|
| 94 | 658 | 636 | 0 |
| 204 | 443 | 37 | 0 |
| 280 | 374 | 0 | 0 |

The outer trial (dist/coach27/m) moved all reverse lanes of 220886123 to that offset, sharing longitudinal spacing, with the longer stop only on the indicated continuation. Three calendar replays (480 seconds each, seeds 0, 1, 5170) eliminated all ten original samples at this approach. Across the network car/bus samples fell from 94 to 83 but overall samples rose from 385 to 417 and junction exits fell from 12,900 to 12,882. Seed 0 now included repeated tram encounters on Botev around Pirotska. Rejected for production. A follow-up should reserve the shared coach path before entry and release after actual passage instead of permanently reducing usable lanes.

### Signal-aware coach turn trial following 2b88de1

Retained the original lane count. Cars on the reverse approach of 220886123 now check the indexed coach poses and the fitted crossing event while they still have space to stop. Coaches following the same lane do not trigger this early stop. A coach beyond the immediate turn must have green and be free to proceed. The original signal and junction checks still control admission. A new trolley 6 and route 604 contact in seed 1 at second 377 exposed a second signal with short setbacks on both legs. Setting back only 604 moved the contact to second 376. The final change protects both waiting poses.

Run `node tools/test-coach-turn-room.js` for six vehicle classes, bus 94 through movement, routes 204 and 280 and the two-way trolley/coach sweep. Calendar trials in dist/coach27/two used the same 480 seconds and seeds 0, 1, 5170 as the baseline. Contacts on the reverse approach fell from 10 to 4. Across the board car/bus fell from 94 to 88, car/car remained 175, bus/bus 3 and car/tram 113. Per-seed totals 127, 119, 133 compare with 129, 124, 132. Junction exits decreased by four to 12,896. Zero sampled off-road poses and no bus held on road for 60 seconds. Longest car hold remains 225.4 seconds. The residual reverse approach conflicts include cars already inside the earlier stopping position and route 94 longitudinal clearance.

### Long Botev and Evlogi queues after f949263

The Botev through lane at 936872668 stays outside the median over the shallow bend. After six signal cycles the rail reservation now covers that fitted lane. The test samples all four corners of six vehicle classes at 0.001 tile intervals, including the exit blend. On Evlogi, a blocked turn toward 544150315 can choose the legal through route after the same threshold while still behind the line. The vehicle must acquire normal clearance before moving.

A Macedonia Square contact in the trial led to an additional spacing rule for inbound coaches on different arms. The TM51 follower previously hit a stationary TM40 after 48 fixed steps. The new regression checks 500 steps. [Controlled Chromium sequence](visual/traffic/macedonia-merge.jpg) shows approach, wait and release with two trams and road traffic removed.

Calendar replays of 480 seconds per seed, before and after (dist/coach27/two and dist/queue28/prod).

| Seeds | Longest hold, seconds | Junction exits | Contact samples |
|---|---:|---:|---:|
| 0, 1, 5170 | 225.4 → 102.9 | 12896 → 12923 | 379 → 379 |
| 42 | 362 → 362 | 4277 → 4301 | 397 → 390 |
| 8099 | 184 → 96.5 | 4253 → 4264 | 213 → 215 |

No off-road car or bus samples. No tram/tram contacts. The initial three seeds had eight fewer car/tram contacts, six more car/car and two more car/bus. The extreme queue in seed 42 remains. The sustained TM32 conflict at way 672924369 accounts for 217 of its samples.

### Evlogi adjacent turns

The van on 1224369993 was waiting for a semi's reservation on 769446293. After a full signal cycle the second test projects the remaining approach and all lane joins, including the next blend, onto the axis between the two boxes. Same-node ownership still blocks admission. [Chromium comparison](visual/traffic/evlogi-turns.jpg) stages the two vehicles at three distances, with unrelated traffic removed. The regression also checks pairs of sampled poses on every continuation.

480-second calendar replays in dist/q30/c compared with dist/queue29/b for seed 42 and dist/queue28/prod for the other four (the latter comparison includes Pirotska). Seed 42 cleared the queue, 19 → 0 buses held on road for 60 seconds, 4310 → 4571 exits. The worst remaining hold is 271.4 s on 288281160. Contact samples increased 180 → 213 including four between trolleybus 3 and bus 94. Seed 5170 contacts 133 → 128, exits 4113 → 4104. Other seeds 0, 1, 8099 unchanged in both measures. No off-road samples. These are unresolved contact regressions.

### Route 94 and trolleybus 3

[Staged Chromium crossing](visual/traffic/route94.jpg) after moving four poles out of the roadway. The first inspection showed a pole through the orange bus. The final frames show the blue trolleybus clearing the waiting coach. The test checks the five signal feet, opposing coach poses, coach overhang, red stop positions and green release for five vehicle classes.

480-second calendar replays on 0, 1, 42, 5170, 8099 (dist/q30/c → dist/q31/m). Bus/bus samples 10 → 3, none involving 94 in the final set. Car/tram 265 → 258, car/car 355 → 357, car/bus 171 → 182, bus/tram 1 unchanged. Total 802 → 801. Junction exits 21749 → 21747. No off-road or tram/tram samples. Seed 1 regressed from 96 to 103.3 seconds maximum hold. Two 431859930 contacts with 94 remain. Moving only the bus line and offset left 191 car/bus samples.

Pirotska remains unresolved. TM22 at (11.9244,16.2407) blocks the broad exit envelope of a police car on way 288281160. Narrowing that envelope allowed the car to return west into opposing trams and raised seed 42 contacts from 213 to 266. Delaying the narrower reservation by one cycle left the next car stuck for 254 seconds. Neither change shipped.

### Garibaldi and Vazrazhdane

The [Garibaldi passing sequence](visual/traffic/garibaldi.jpg) stages two opposing trams on the production curve. Sweeping moving footprints through 12 shapes at 0.04-tile increments with 0.01 clearance gave 15,922 failed pose pairs before the change and zero after. These are synthetic clearance checks. The five 480-second calendar replays on 0, 1, 42, 5170 and 8099 separately gave 799 contact samples after the curve change, down from 801. The difference was two fewer car/tram samples in seed 42. The longest hold remained 271.4 seconds.

At [Vazrazhdane](visual/traffic/vazrazhdane.jpg), the Pirotska straight service now requests the crossing that the turning service already reserves. The production Chromium fixture shows the straight service waiting through dwell and departure, then resuming. The isolated pair collided after 77 steps before this change. Both fleet orders now yield and clear.

In separate experiments, moving the Pirotska waiting point from −6.6 to −4.2 along the track reduced the longest seed 42 car hold to 106.7 seconds but introduced three opposed tram contacts east of Market Hall. Sharing the Market reservation through the eastern merge displaced contacts to the northern terminus and the eastern route. Neither experiment was adopted.

### Local beta 29 follow-up · 14 December 2026

The original uncommitted direction-specific TM27/TM30 stop-line setbacks and
junction fixture were preserved. The complete junction-exit suite passed.
Additional local changes validate observation clocks, route distances and stop
counts before calculating live ETAs, hold ambiguous GPS paths until a credible
route can be established, and cap the resolved route cache at 256 entries
with LRU eviction and no persistent unknown-route entries. The unit fixtures
include 1,000 unknown route IDs, cache eviction, ambiguous short branches,
reordered and duplicate shapes, recovery, and missing timestamps for both road
and rail services.

Verified on the local working tree (not a signed release):
- `node tools/test-traffic.js`: passed; 5,760 car and 9,342 bus footprint
  samples, zero off-road results. This is not a zero-contact stress result.
- `node tools/test-junction-exit.js`: passed, including original TM27/TM30
  modifications.
- `node tools/test-live.js`: passed after ETA, ambiguity and cache changes.
- Serial Node test run of 15 live/ETA contracts: 15 passed, zero failures
  (continuity, handoff, blocked state, integration, occupancy, limits, same
  service, passenger handoff, bus boarding, trolleybus, road arrivals,
  tram ETA direction, ETA UI, wheel distance and frame sweep).
- `tools/test-game.py`: 206 passed, zero failed, no page errors.
- `tools/test-visual.py`: 28 smoke scenes passed in Chromium, not Android.
- Approved geometry workflow (street geometry, assets, pedestrian rigs,
  housing, vehicle assets, environment): six steps passed.
- Save, pose cache, imported actor, inventory and version workflow: five
  steps passed. Inventory is now 112 unique geometries, no duplicates;
  version verified as 3.28.0-beta.29 / Android versionCode 83.

Restored the project-local Python virtual environment and installed the
configured browser packages and Chromium. The enhanced replay ran successfully
for seed 42 over 10 seconds at 50 ms sampling. Its initial one-line summary
was truncated by the worker, so detailed collision counts were not retained.
The summary now emits bounded records by metric, hotspot and hold episode.

### Tram and bus interior correction · local beta 29

Owner-reported screenshot: a seated passenger in Tram 22 intersects the
seat pan and raised footrest. Replaced cabin-only fixed joint rotations with
anatomical leg targets and flat feet; calibrated the passenger scale, vertical
offset and seat depth against the actual weighted mesh, including clothing.
The revised shared seat geometry uses a wall-side cantilever without a
raised footrest or concave lap-side triangles. Both CPU and GPU cabin paths
use the same calibrated palette and placement; street/desk poses remain
independent.

- `node tools/test-imported-actors.js`: all 72 standard and close-detail
  passenger models passed sampled cushion, backrest, shoe contact and
  standing-offset checks; existing actor and cache contracts passed.
  These checks sample mesh vertices at three seated times, not continuous
  triangle intersection or every possible standing-transition frame.
- Approved pedestrian rig, GPU pose cache, first-person walking and live
  transit workflow: all four steps passed after renderer integration.
- `.venv/bin/python tools/test-ride-visual.py`: passed in Chromium. Both
  bus and tram rendered six imported passengers, including the high-detail
  rear-facing occupant. Verified boarding, next-stop display in English
  and Bulgarian, stop request and safe exit. Portrait captures are at
  `dist/visual/rides/bus-seated-portrait.png` and
  `dist/visual/rides/tram-seated-portrait.png`. Screenshots were generated
  locally; direct pixel review and Android inspection are still required.

### Seed 42 traffic replay and Positano Square · local beta 29

Calendar replay: 480 seconds, 9,600 simulation steps, 481 sampled frames.
Before the Positano correction, 186 clearance-margin contact samples and
178 zero-padding footprint overlap samples were recorded. No off-road poses
among 46,175 cars and 19,983 bus samples, no tram/tram contacts, longest car
hold 106.7 s, no on-road bus hold of at least 60 s, 4,593 cleared junctions,
and simulation update p95 9.69 ms (excluding rendering and startup).
This is a CPU replay measurement, not an Android FPS claim.

Car/car contact traces identified repeated U-turns and short stop lines in
the five-node Tri Ushi/Positano Square simulated street tree. It has two
one-way entrances but no outbound edge under the present graph policy.
This is a simulation connectivity limitation, not a claim that the real
streets are closed. The local geometry fixture tests a 0.45-tile added
setback against all six car classes (36,600 sampled swept comparisons).
The original correction passed this fixture and 2,000 destination checks,
but changed connected route planning too broadly.

First candidate: 176 physical overlap samples (car/car 76, car/bus 30,
car/tram 67, bus/bus 2, bus/tram 1), zero off-road poses and tram/tram
contacts; 4,274 cleared junctions; four on-road bus holds >=60 s; p95
9.21 ms. Positano disappeared from the top 20 hotspots, but that alone
does not establish zero contacts. This candidate is not an accepted
network-wide baseline. Added explicit `--watch-cell=x,y` replay diagnostics
to report exact cell contact counts even outside the top-20 list.
The second candidate narrows the admission restriction to sealed-tree
ingress while retaining geometry and local resident checks. Seed 42:
192 physical overlap samples (car/car 77, car/bus 32, car/tram 76,
bus/bus 7), zero off-road poses and tram/tram contacts; 4,517 junctions
cleared; zero on-road bus holds >=60 s; longest car hold 115.6 s;
p95 update 9.56 ms. The explicit watch at cell (14,36) reports zero
contacts of all kinds, confirming the local Positano fix for this replay.
Network-wide acceptance remains open: the contact count increased from
178 despite restoration of bus throughput. The new isolated regression
passed 36,600 footprint pairs and 2,000 destination selections.

Added `--trace-cell=x,y` to capture full road, coach and rail state for
selected contact hotspots. Added `tools/replay-traffic-matrix.js` to run
the same calendar workload over seeds 42, 0, 1, 5170 and 8099 with
independent process state and explicit per-seed/aggregate diagnostics.
It is a diagnostic runner, not a zero-collision certification. The first
full run completed on the narrowed-ingress candidate:

| Seed | Physical overlaps | Margin contacts | Junctions cleared | Longest car hold (s) | Bus holds >=60 s | P95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 42 | 192 | 194 | 4517 | 115.60 | 0 | 9.56 |
| 0 | 163 | 171 | 4867 | 96.05 | 0 | 9.78 |
| 1 | 145 | 156 | 4236 | 221.25 | 18 | 9.43 |
| 5170 | 147 | 156 | 4400 | 116.85 | 0 | 9.66 |
| 8099 | 165 | 174 | 4246 | 447.85 | 20 | 10.00 |
| Total / maximum | 812 | 851 | 22266 | 447.85 | 38 | 10.00 |

All five replays had zero sampled off-road poses and zero contacts in the
watched Positano cell (14,36). One tram/tram crossing contact was observed
in seed 0. Rakovski/Tsar Osvoboditel (52,38) registered physical overlap
counts of 9, 8, 10, 5 and 7 respectively (39 total). Hristo Botev (8,17)
registered 12 persistent physical car/tram overlaps in seed 42; the
opposing TM28 reached a stopped hatchback on way 672924372, which remained
blocked until retirement. The geometry audit shows no fixed lane offset
clears all fitted tram trajectories on this segment. This needs a
road/rail movement solution, not a claim that lane shifting alone is safe.
The prolonged holds in seeds 1 and 8099 remain release blockers.

No Android test target was configured in Smålänning. No new release, device
performance claim or phase completion is implied. Multi-seed traffic
replays, residual car/tram and car/car contacts, congestion recovery,
Android/signed-release acceptance remain open.

### Northern rail crossing and terminal ETA · 14 December 2026

The actual service interval now bounds simulated tram arrival estimates and
next-stop labels, including projected fallback markers and the clipped A-B-A
terminal lead. `node tools/test-tram-eta-stop-match.js` passed, including
both cab directions, terminal arrival and dwell.

A fresh seed-0 calendar replay on the existing local working tree reproduced
the TM22/TM55 crossing overlap at simulation second 388, tile (29,15).
Added a shared reservation at the crossing for the six route IDs TM20,
TM22, TM56, TM33, TM34 and TM55, including startup, scheduled admission,
both east-west tracks and an exclusive north-south terminal lead retained
through cab reversal. `node tools/test-tram-northern-crossing.js` passed:
nine paths, 323,307 nearby swept-pose comparisons, 123,759 conflicting
potential pose pairs protected by both reservation intervals, and three
arrival orders with no overlap and eventual release. The existing
tram-junction quality test imports the new standalone regression.

Same working-tree comparison (480 s, seed 0, calendar, 481 sampled frames;
the immediate baseline includes other pre-existing local changes):

| Metric | Before | After |
| --- | ---: | ---: |
| Tram/tram physical overlaps | 1 | 0 |
| All physical overlap samples | 155 | 155 |
| All margin contact samples | 161 | 161 |
| Car/tram physical overlaps | 60 | 61 |
| Off-road car/bus samples | 0 | 0 |
| Junctions cleared | 4846 | 4855 |
| On-road bus holds >=60 s | 0 | 0 |
| Longest car hold (s) | 96.05 | 96.05 |
| Update p95 (ms, CPU only) | 10.02 | 10.41 |

At watched cell (29,15), the post-fix run still had five car/tram
physical overlap samples; the pre-fix run had three. This fixes the
observed rail/rail collision but does not establish citywide clearance.
Other seeds, complete regression suites and Android acceptance are not
certified by this targeted run.

The expanded serial Node suite subsequently passed all 14 test files (tram
junction/admission/headway/curves/UASG/stop order, five ETA suites, traffic,
live and save); total duration 212.9 seconds.

### Opposing road traffic on Hristo Botev · 14 December 2026

Recovered the historical seed-42 trace from the five-seed replay: twelve
physical overlap samples at (8,17), seconds 348–359, between the stationary
hatchback on OSM way 672924372 and TM28 approaching in the opposite
direction. The car's existing tram-blocked recovery eventually removed it,
but the same-direction rail clearance rule had not protected the tram's
approach. Added a narrow, footprint-tested tram-side hold on this shared
road/rail segment. No car is repositioned by the rail policy, and the
existing road recovery remains authoritative.

The new `tools/test-tram-botev-opposing-road.js` regression reproduces the
recorded car pose and colliding rail pose on the real fitted path. It
asserts no intersection over 320 consecutive 50 ms steps, a real hold
before contact, no change to the car pose, and resumed movement after the
road obstruction clears. It is included in `tools/test-traffic.js`.
The approved traffic suite passed, with 5,760 car and 9,343 bus samples
and zero off-road poses, plus the new fixture: tram starts at path distance
13.835, holds at 14.26025 before the recorded contact at 14.735, and resumes
after clearance. This is a focused stationary-obstruction test, not yet
a verified reduction across a full seed-42 replay or the five-seed matrix.

The next complete five-seed matrix (480 s each, calendar schedule, one-second
samples) verified zero physical overlaps at the watched Botev (8,17),
Rakovski (52,38), and Positano (14,36) cells in all five seeds. Total
physical overlaps were 811 (previous 812), tram/tram contacts zero
(previous one), off-road poses zero, junctions cleared 22,365, bus holds
>=60 s 22 (previous 38), and longest car hold 447.85 s. The worst CPU
update p95 was 10.15 ms. Remaining road/rail and road/road conflicts are
not resolved by these focused improvements.

### Evlogi skewed junction — route 94/280 · 14 December 2026

Seed 42 showed a returning route 94 bus waiting at s=4.315350189657641
before the signal at (79.12,57.81). Its footprint intersected both a semi
at second 58 and route 280 at seconds 342–348. The read-only
`tools/audit-evlogi-clearance.js` reproduced the two historical overlaps.
The audit found a road-valid stop at least 0.32 tiles upstream clear of
all sampled conflicting trajectories. The driver change sets a minimum
0.40-tile setback on the northwest approach, instead of the default
0.045-tile gap, preserving the existing routes and signals. The actual
new stop is s=3.960350189657641.

`tools/test-evlogi-collision.js` is included in the existing bus green-window
suite. The approved suite passed: 2,379 swept-pose comparisons against
route 280 and six road vehicle classes, a roadway-valid waiting pose,
actual red-light hold without reservation, and resumed movement on green.
This establishes local clearance, not yet citywide collision or deadlock
acceptance. The follow-up replay is required to measure secondary effects.

The follow-up 480-second replays passed on seeds 42 and 8099. Seed 42
recorded 157 physical overlaps (previous 162), including one at (79,57)
(previous eight), and zero bus/bus overlaps (previous seven). Junctions
cleared 4,506 (previous 4,503). Seed 8099 remained at 160 physical overlaps,
4,247 junctions cleared, and 20 prolonged bus holds. This is a local
collision improvement, not a resolution of the regional queue.

### Evlogi short-signal feeder · 14 December 2026

The remaining seed-42 overlap at (79,57) was a route 94 coach crossing the
front of a semi waiting on road way 672353546 before short link 451618682.
The geometry audit reproduced the historical pose and found that the
previous total setback of approximately 0.3324 tiles was insufficient
for all six vehicle classes on the two lanes. The largest measured safe
total setback was 0.4224334 tiles. The driver now uses 0.46 tiles for
this specific feeder, retaining the existing short-link green-window and
junction reservation policy.

`tools/test-evlogi-feeder.js` covers twelve vehicle/lane combinations and
2,892 sampled comparisons against the actual returning route 94 bus sweep.
The approved bus green-window suite passed, including the preceding
2,379 coach stop-line checks. The new fixture verifies valid roadway
occupancy, no swept overlaps while waiting, red-signal hold, and a
usable green admission with a crossing reservation. Full replay
verification is still needed before the remaining hotspot is declared clear.

The 480-second seed-42 replay subsequently recorded zero contacts at
(79,57), compared with eight before the two Evlogi changes. Citywide
physical overlaps decreased from 157 to 156 (initial baseline 162);
4,506 junctions cleared, no off-road poses, no tram/tram contacts, and
zero prolonged bus holds. One nonphysical bus/bus margin contact
remained. This does not resolve the adjacent regional congestion.
The next traced road/road hotspots are (70,23), nine overlaps involving
a waiting van and two semis on a short connector, and (55,24), six
overlaps involving a sedan and semis converging at a shallow merge.

### Levski short-connector merge · 14 December 2026

The seed-42 trace at (70,23) reproduced nine physical overlap samples
between a waiting van on directed way 19790306 segment 2 and semis
traversing short connector 1289683093 toward ways 541620980 and
258888366. A geometry audit measured the necessary setback against
816 fitted road poses. The previous setback above body length was
approximately 0.4066 tiles; the largest measured necessary setback
was 0.6267 tiles. A common 0.66-tile setback clears the tested sweep.

The production entry stop line now uses the audited 0.66-tile setback
for this exact directed approach. The new
`tools/test-levski-merge-clearance.js` regression reproduces the historical
contact and verifies the updated waiting positions for all six vehicle
classes, all three lanes and both legal exit paths.
The approved junction-exit suite passed, including 29,376 clearance
comparisons (36 waiting configurations against 816 moving poses).
A follow-up full replay remains necessary to quantify network effects.

The same audit found that the long Dondukov feeder (22893228) needs
0.81 tiles of clearance above body length, whereas the short connector
(546580466) has no safe waiting position for the opposing sweep.
This requires upstream admission coordination rather than simply
moving a stop line within the short link.

### Dondukov shallow merge coordinated admission · 14 December 2026

The upstream audit found that all twelve vehicle/lane combinations on
way 672180402 can wait clear of the long feeder sweep with a common
0.21-tile setback above body length. The long feeder (22893228) uses
the previously measured 0.81-tile setback. The production short-link
admission policy now acquires the downstream merge reservation before
entering way 546580466, retains the existing signal-storage gate for
vehicles that cannot fit before the next signal, and protects vehicles
already present on the connector before a conflicting long-arm entry.

`tools/test-dondukov-merge-admission.js` covers the actual waiting poses,
existing connector occupants, red-signal and occupied-merge denial
without claim leakage, green admission before the connector, and four
arrival-order scenarios with different vehicle classes and lanes.
The complete approved junction-exit suite passed, including 25,824
Dondukov geometry comparisons across 18 waiting configurations and
the 29,376 Levski comparisons. All four scenarios discharged both
vehicles without physical overlap. Full replay verification remains
necessary to quantify citywide effects.

The subsequent 480-second calendar replays on seeds 42 and 8099 verified
zero physical overlaps at all seven watched cells in both seeds:
Positano (14,36), Botev (8,17), Evlogi (79,57), Rakovski (52,38),
northern rail crossing (29,15), Levski (70,23), and Dondukov (55,24).
Compared with the immediately preceding matching replay for each seed,
physical overlap samples fell from 156 to 137 on seed 42 and 160 to 130
on seed 8099 (combined 316 to 267, down 15.5%). Car/car samples on seed
42 fell from 67 to 48. No off-road poses or tram/tram contacts were
observed. Combined cleared junctions decreased from 8,753 to 8,713;
prolonged bus holds remained 20 and the longest car hold 447.85 s.
Worst CPU update p95 was 10.08 ms. These are one-second sampled replay
results, not proof of continuous collision-free traffic.

Remaining high-priority hotspots include (68,47) car/car across both
seeds; (50,69)/(51,69) car/tram and car/bus; and (6,27) car/tram.
The regional seed-8099 queue still requires a separate diagnosis and fix.
The other three benchmark seeds and final acceptance gates remain open.

## Central traffic recheck, 16 December 2026

Fetched main at 7a05e0a and phase3/living-traffic at 97a2504. The branch
still carries version 3.28.0-beta.30 (Android code 84, release commit
f6ca529). [Quality checks for c18cb29](https://github.com/joelmandell/SofiaNights/actions/runs/49668363949)
passed both contracts and visual jobs. The later branch changes require
their own verification.

Run `node tools/replay-traffic.js 480 SEED --calendar --contacts=all --summary`
for each central seed. The 3705aa3 baseline recorded 150, 119, 121, 119
and 121 physical overlap samples for seeds 0, 1, 42, 5170 and 8099.
Across these five runs, 22,618 junctions cleared. The longest car hold
was 106.7 seconds. The one-second sampling interval can miss brief
contacts and can count a prolonged contact multiple times. Regional
coverage and the full release gate remain separate.

## 16 December 2026 · Pirotska roundabout connectivity

The previous four closed loops had only one ring with any connection to
the motor graph. The audit now lists directed approaches and departures,
which distinguishes a complete cycle from a usable motor junction.

The source is the Geofabrik Bulgaria OpenStreetMap extract dated
2026-12-09T21:20:55Z, © OpenStreetMap contributors, ODbL. The PBF SHA-256
is `7ae54385a9bba930b0fa068d245f326388edcef9f1410b5e57a9e401687f3dea`.
Reproduce the geometry update from the checkout using Python with osmium.

```sh
python tools/make-roads.py bulgaria-261209.osm.pbf /tmp/sofia-generated.js
python tools/make-roads.py --roundabouts /tmp/sofia-generated.js game/js/roads.js
node tools/audit-traffic-network.js
node tools/test-roundabout-entry.js
```

The merge uses exact projected vertices shared with the existing approaches.
It removes the redundant start point on a closed arc only within the
generator's existing two-metre tolerance. All bus shapes and stops remain
unchanged. Current and historical road masks matched the parent in all
9,216 cells per mask. All twelve starter buildings retained their positions.

| Ring way | Motor approaches | Motor departures | Notes |
|---|---:|---:|---|
| 1151004370 and connected arcs | 3 | 3 | Ten circulating edges |
| 584384490 | 1 | 1 | Tsar Samuil through movement restored |
| 584384498 | 0 | 1 | Georg Washington is one-way out. Pedestrian arms stay pedestrian |
| 584430342 | 0 | 0 | Bratya Miladinovi connection pending traffic corrections |

The graph has 1,369 nodes, 1,766 directed edges and 61 weak components.
The matrix exercises 59 reachable class/approach/exit combinations, nine
for semis, and 3,406 ring poses. It closes the intended exit in 54 cases
with alternatives and follows the replacement until departure. A separate
four-arm synthetic ring covers 16 movements including four full laps.
The [staged Chromium views](visual/traffic/tsar-samuil-ring.jpg) show the
entry, two circulating arcs and departure. The 20 Hz sedan test measured
peak heading change of 5.45° per update after approach braking, down from
20.05°. The matrix checks pavement and routing. It does not certify every
vehicle pairing or the physical turn radius of a real car.

### Roundabout join direction

The old join put the intersection of two offset lane lines too far
along the circulating lane at entry and too far behind it at departure.
On ways 1151004370 and 1151005482 the car could visibly reverse while
its centreline distance increased. The previous geometry still passed
the pavement test. Limiting the longitudinal contribution on the ring
to 0.075 tile keeps it below two thirds of the minimum 0.12 tile blend
on these arcs. The maximum derivative of smoothstep is 1.5.

Run `node tools/test-roundabout-entry.js`. For each legal route in
the matrix, the test checks rotation about the closed ring's vertex
centroid and forward displacement in the car's frame at 80 intervals
per join. This samples 26,080 approach and departure intervals.
[Four staged Chromium frames](visual/traffic/ring-exit.jpg) show the
sedan advancing northeast on 1151004370 at 8, 9, 10 and 11 twelfths of
the segment. The join test iterates over every incoming
lane. It does not establish that disconnected rings admit traffic.

### Dondukov to 11 August Street

With the calendar enabled, seed 42 sent hatchback 34 across TM22 via
the short connector from 951270563 to 15362166. The immediate cab
check stopped it 0.221 tile into 670304470. The tram then overlapped
it at seconds 75–77. Seed 5170 reproduced this with a van. The car
now checks the approaching simulated tram's swept path at the first
stop line. This uses the existing departure forecast and preserves
the clearance check for live vehicles.

Run `node tools/test-short-rail-link.js` for the hatch, van and semi
stop-line, commitment and release cases. The regression fails on
9baec30 at the first hatch admission. Reproduce the full approach
with `node tools/replay-traffic.js 480 42 --calendar --contacts=all --summary`
and repeat with 5170. [Chromium replay](visual/traffic/tm22-august.jpg)
shows isolated car and tram poses from seed 42 at 72.55, 74.05,
76.05 and 78.05 seconds. The car holds while the tram moves east
and begins moving once its rear clears. The images use the production
meshes and recorded poses with unrelated traffic removed for inspection.

### Knyaz Boris I and the eastbound Dondukov queue

In seed 5170 the police car entered way 566032575 behind simulated
TM25. At 29 seconds both headed south. At 36–39 seconds the returning
cab faced the stopped car in a single lane. The existing shared-run
check now covers this segment in both directions. The regression uses
the recorded headings and positions, a parallel tram and a cleared exit.

At the Dondukov median, an eastbound queue on way 455891709 could
clip vehicles turning out of 15362166. Sampling at 0.01 tile across
both non-return exits and six vehicle classes required up to 0.34 tile
beyond body length including 0.02 clearance. The stop position uses
0.35. Run `node tools/test-short-rail-link.js` for both checks.

### Nansen and Bulgaria Boulevard waiting buses

On the diagonal westbound approach the old stop position left the
coach nose inside the southbound turn. Seed 42 reproduced this with
604 and a van at seconds 193–194. The last sampled conflict was 0.55
tile beyond half bus length. The new setback is 0.57. On the adjacent
northbound approach the corresponding values are 0.44 and 0.46.
`node tools/test-nansen-bus-queue.js` covers seven westbound and four
northbound route shapes, every simulated incoming lane, six car and
truck classes and legal exits at 0.01 tile steps with 0.02 clearance.
The driver graph currently models up to four lanes even where the
source records five. The parent test case failed with a semi and 76.

[Chromium view of the first stop-line trial](visual/traffic/nansen-604.jpg)
uses isolated replay poses at 191.8, 192.55, 193.3 and 194.3 seconds.
The van approaches and stops short of the waiting orange bus. This
sequence checks separation only. Both vehicles were still waiting
in the last frame.

### Western reversal and opposing queues

Seed 5170 placed van 71 on the westbound bend at Vazrazhdane while
TM23 reversed at the clipped service boundary around 284 s. Testing
only oncoming trams missed the approaching return. Reserving the road
in both directions without changing the waiting position merely moved
the collision to Marko Balabanov. Sampling 5,011 nearby cab poses from
TM23, TM24, TM27 and TM58 in both directions found overlap through
0.38 tile beyond body length with 0.06 clearance. The revised approach
uses 0.40 and tests both tram headings before entry. The isolated change
reduced the five-seed count from 405 to 398, with 16 fewer junction
passages. Run `node tools/test-short-rail-link.js`.

For the reverse arrival order at Bulgaria Boulevard, four northbound
coach shapes sweep the queue through 0.42 tile beyond body length.
At Evlogi the returning 94 alone underestimated the through coach
sweep. The measured maximum there was also 0.42. Both approaches use
0.44. The four-lane feeder at Evlogi needs 0.54 before the signal for
a crossing trailer. Cars already inside it retain their existing red
gate. Run `node tools/test-nansen-bus-queue.js` and
`node tools/test-evlogi-collision.js` to exercise both arrival orders.

### Reviewed road endpoints on 16 December 2026

The five pairs below share source nodes in the 9 December Bulgaria extract
identified above (© OpenStreetMap contributors, ODbL). The current projected
gaps arise from dropping the last node during simplification. They measure
differences between rounded game coordinates. They do not measure real
gaps in the pavement.

| Source node | Incoming way | Outgoing way | Production gap in tiles |
|---|---|---|---:|
| 125290062 | 276767618 | 603512959 | 0.0100 |
| 6304355074 | 685562224 | 1239365075 | 0.0100 |
| 11366269640 | 1225654671 | 1225654668 | 0.0100 |
| 11453825143 | 1234144805 | 22893221 | 0.0100 |
| 11512178739 | 1248250644 | 1239220395 | 0.0141 |

Run `node tools/audit-traffic-network.js` and inspect
`graph.reviewedEndpoints`. A null `sameGraphNode` means at least one
edge is absent from the driving graph, as expected for the service-road
pair at node 11366269640. Reproduce the candidate in a separate checkout
with the same PBF and pyosmium.

```sh
python tools/make-roads.py bulgaria-261209.osm.pbf /tmp/sofia-generated.js
python tools/make-roads.py --junctions /tmp/sofia-generated.js game/js/roads.js
node tools/audit-traffic-network.js
```

All five gaps become zero in the candidate. The four motor-road pairs
gain shared graph nodes. The graph goes from 1,369 to 1,365 nodes while
retaining 1,766 directed edges and 61 weak components. The candidate
remains experimental because the additional through movements still
cause traffic conflicts. No road or transit snapshot changed in this audit.

### 16 December 2026 — Repeatable network IDs and transit access

On the central board at 6525bcf, two independent JS runtime builds matched
1,369 node coordinates, 1,766 directed edge endpoint and way references,
100 bus run shapes and 16 rail route IDs with 30 paths. The audit now rejects
duplicate or missing identifiers and compares geometry by ID across builds.
This verifies repeatability for this snapshot only.

For both bus and trolleybus the simulated graph has 2,177 legal turns,
63 entry edges, 62 exit edges and 1,240 edges reachable from an entry
with a route to an exit. Eleven entry edges have no legal route out.
Run `node tools/audit-traffic-network.js` and inspect
`directedAccess[].entriesWithoutExit` for their source segments. This
tests possible road routing. Scheduled runs follow bundled shapes and
require a separate continuity check. All 40,469 shape samples had a
directional road match, which alone cannot establish connected turns.

### Directed continuity of scheduled road runs

The audit carries every viable directed edge forward between consecutive
shape samples. It allows legal intermediate turns within the sampled
distance plus projection error at both ends. If all alternatives fail,
it records a gap and restarts matching at that sample. This diagnostic
does not change vehicle routes or establish swept body clearance.

The 40,469 individually matched samples contain 14 disconnected transitions
across 13 runs. Five occur on lines 72, 76, 204, 304 and 604, two on
opposite directions of 9 and one on N3. The regenerated five-junction
candidate in dist/q82/allroads.js resolves those eight in this audit.
It still has the replay contact regression documented above.

The remaining six trolleybus runs (1, 2, 5, 7, 8 and 9) switch from
157725694 to 544840016 near (15.32,78.05). The first edge ends
at (15.10,77.84) with a forward connection to 946378368. The second
starts at (10.84,73.42). The close parallel alignments require source
review before any change to the graph. The regression test rejects new
gaps and counts the remaining known cases explicitly.

### Skobelev trolleybus tunnel and clearance

The 9 December Bulgaria extract assigns trolleybus relations 13973778,
13974505, 14156822, 14597380, 15066858 and 16364046 to ways 544840020,
544840019, 544840016 and 946378367 in that order. Way 157725694 is a
surface street, while 544840016 is in the tunnel. Joining the two
would create a false movement across levels.

The unshifted clipped relations have eight directed gaps. The shifted
coach paths have fourteen. The six additional matches to the surface
street come from the simulated offset around TM30. Removing that offset
caused a line 2 tram contact at 8.925 tiles in test-bus-rail-lane.
The runtime now matches tunnel spans on relation points and carries
each match to the same segment fraction on the travel path. The audit
keeps both counts visible. Lane geometry still needs separate review.

### Reproducing brief contacts on long routes

Run `node tools/replay-traffic.js 578 8099 --calendar --summary --contacts=all --dense-window=568,578` to inspect the Aksakov approach. The simulation always advances in 50 ms steps. The extra samples cover times strictly after second 568 through second 578 inclusive. The existing once-per-second samples outside that interval remain in the result. Shared sample times count once. Compare totals only between runs with identical sampling options. The summary records the window, while stderr includes the timestamp, actor IDs, route and physical contact flag for each reported pair.

### 17 December 2026 — Selective endpoint recovery

Regenerate the source with the current generator before merging. It retains the first and last OSM node IDs in travel order, including reversed one-way roads. The importer requires both IDs to match the reviewed junction. To reproduce the service-road repair from the 9 December Bulgaria PBF, use the following commands.

```sh
python tools/make-roads.py bulgaria-261209.osm.pbf /tmp/sofia-generated.js
python tools/make-roads.py --junctions /tmp/sofia-generated.js game/js/roads.js 11366269640
```

This changes the last x coordinate of service way 1225654671 from 11.83 to 11.84. It now matches way 1225654668 at (11.84, 30.13). Neither way carries motor traffic. Five 480 s calendar runs sampled once per second produced byte-identical contact traces to a5c469a.

| Candidate junctions | Physical samples | Car/tram | Buses held at least 60 s |
|---|---:|---:|---:|
| Service only | 77 | 0 | 0 |
| 125290062 | 183 | 74 | 8 |
| 11453825143 | 232 | 93 | 7 |
| 11512178739 | 161 | 35 | 2 |
| 6304355074 and service | 105 | 11 | 0 |
| All five | 313 | 146 | 5 |

The remaining four changes are experimental. In particular, opening the eastern through route allows trailers onto the Smirnenski rail alignment. Connecting Rakovski permits traffic to queue on the short Dondukov approach across TM22. Keep the candidate geometry outside the release until the movements clear their respective tracks.

## Starter and dense traffic baseline

The runtime at b1bfc962b6c54f63aec36de48b9e63e8c4f4848b was measured on
18 December 2026 before further traffic changes. Run
`python tools/profile-traffic.py` with Node and Playwright Chromium installed.
The script writes both screenshots and profile.json under dist/traffic-profile.
Both fixtures start a fresh city. The dense fixture uses densePhase1City to
place buildings through Game commands. The separate `--dense-window` option
changes sampling frequency only.

| Metric | Starter | Dense |
|---|---:|---:|
| Buildings | 12 | 80 |
| Peak cars / unique cars | 96 / 132 | 96 / 132 |
| Bus departures / tram actors | 50 / 34 | 50 / 34 |
| Car travel in tiles | 3046.39 | 3046.74 |
| Bus travel in tiles | 995.11 | 994.65 |
| Tram travel in tiles | 545.94 | 545.94 |
| Stationary car seconds excluding parking and retirement | 698.25 | 698.85 |
| Peak stationary cars in one directed edge and lane | 2 | 2 |
| Off-road car samples / checked | 0 / 115191 | 0 / 115191 |
| Off-road bus samples / checked | 0 / 45534 | 0 / 45534 |
| Physical car overlap samples | 1 | 10 |
| Reroutes / disconnected retirements / boundary exits | 4 / 11 / 25 | 5 / 11 / 25 |
| Stalls / map closures / tram-blocked recoveries | 0 / 0 / 0 | 0 / 0 / 0 |
| Update p50 / p95 in ms | 13.98 / 18.55 | 14.44 / 22.78 |
| Mean overview draw calls per frame | 59.03 | 58.97 |
| Used JS heap in bytes at capture | 279606238 | 231071823 |

Node 22.23.1 replayed 60 seconds with driver seed 0, calendar enabled,
50 ms steps and all 1200 snapshots checked. The timing excludes the first
update and includes traffic diagnostics within the timed loop. The replay
isolates vehicles with no pedestrian input. The nine additional dense overlap
samples involve cars 92 and 42 in cell (43,49). Consecutive samples may count
the same encounter.

Separate offline Chromium 153.0.8010.12 overview sessions used 850 × 520
canvases, 12 warm-up frames and 30 measured frames. Both screenshots were
reviewed. JS heap snapshots vary with garbage collection and exclude GPU
memory. These desktop measurements cannot establish phone performance.

### Rakovski clearance follow-up

With the Gurko red queue and Tsar Simeon turn protected, the 60-second
dense seed 0 calendar replay at 20 Hz recorded no physical overlaps, down
from ten samples. Off-road counts stayed at zero. The same 60-second
window of the starter seed 0 replay cleared its one overlap sample.
Five 480-second starter runs still recorded 317 physical samples across
79 groups, down from 318 across 80. The tram wait count remained 95.

## 26 December 2026 · Phase 3 work on main after the handoff

Starting revision `000e756` had 41 unchecked items on issue #11. The owner resumed traffic only. The updated handoff tracks remaining acceptance conditions.

- Ran `node tools/replay-traffic.js 480 SEED --calendar --summary --sample-steps=1 --contacts=all` with SEED 0, 1, 42. Each run sampled 9,600 starter-world updates. Physical overlaps were 621, 181 and 311 samples. Cars traveled 20,088, 19,501 and 19,464 tiles respectively. Road coaches held for at least 60 seconds numbered 1, 1 and 3. Sustained overlaps count multiple times. A subsequent experimental broad separation buffer prevented contacts but reduced travel and increased waits. It is unsuitable for acceptance.
- `feaa22c` passed the 25 `node tools/test-live*.js` fixtures run individually, including route revision and cache expiry, repeated shape passes, stale and disjoint fixes. The new match uncertainty score is a diagnostic heuristic.
- Observed five GTFS-RT publications at 20 s intervals from 22:24:55 to 22:26:15 UTC. The in-memory audit used `SofiaLive.parse` and `tools/audit-live-transit.js`. Of 120 accepted rows, 16 were in board (6 bus, 5 trolleybus, 5 tram). No in-board direction IDs or measured headings were available. 12 eligible pairs matched. Nine continuous triples yielded 27.51 m mean absolute interpolation residual. Header age was 302–545 ms. No raw tracks retained. These nighttime fixes cannot establish station arrival accuracy. L356 remains open.
- `9e74012` fixed a CI failure in `node tools/test-interior-crossings.js`. The crossing of Hristo Stanchev and Dospat is only 0.49 tile east of the western boundary. Both clipped arms have sufficient physical setback. The traffic index now includes all 29 verified interior nodes and only legal directions. `node tools/test-through-crossings.js` also passed for 49 through junctions.

### Second checkpoint on main · trips, boarding, motion and telemetry

- `fbea118` and `node tools/test-road-trip-identity.js` covered 121 cars, 107 junction crossings, a new admission and 30,627 connector samples, including reordered arrays. Trip identity now survives edge changes. Lane and connector identities describe the current movement.
- `9a6eda3` distinguishes unavailable, estimated and delayed arrivals, tracks fix age and only labels timetable counts as line counts. Thirteen focused ETA/live checks passed. `node tools/test-live.js --live` at 22:30 UTC recognized four trams, twelve buses and one trolleybus. One tram and two bus fixes were in board. The provider did not establish exact stop arrivals.
- `708c1bc` and `eaf3730` require explicit platform intent and an available door, respect direction and repeated stops and hold the terminal until successive exits complete. See [passenger contract](phase-3-passengers.md) for the fixtures. `python3 tools/test-citizen-bus-journey-visual.py` in Chromium exposed a wrong-side exit on N1. After correction the player gets out on the kerb side at ул. 6-ти септември. Reviewed [boarding](qa/phase3-main/n1/01-boarding.png), [on board](qa/phase3-main/n1/02-onboard.png), [resident](qa/phase3-main/n1/02-resident-service.png) and [exit](qa/phase3-main/n1/03-alighted.png). `python3 tools/test-walk-crossing-visual.py` also passed locally, including return to overview. This isolated crossing fixture clears traffic and cannot establish mixed-agent safety.
- `f86f7c6` and `node tools/test-traffic-day.js` covered two midnight-to-midnight turn sequences, seeds 42 and 5170. Weekday/weekend peak loads were 114/96 with 8/9 paced admissions. Each used 21 turns with five 50 ms updates per turn plus isolated congestion, replan, boundary exit and parking cases. These are accelerated demand checks, separate from continuous stress runs.
- `99d1336` adds aggregate motion and recovery diagnostics to the English and Bulgarian interfaces. Retains one previous pose for up to 512 vehicles per mode. It counts gaps and skips invalid comparisons including longer tram and live samples. `node tools/test-transit-diagnostics.js`, `node tools/test-traffic-units.js` and `node tools/test-lane-queues.js` passed.
- `d03d5a1`, `4ad16c2` and `c7622f8` target short and skewed turns. `node tools/test-short-turn-motion.js` passed 108,243 samples on 23 real connectors, with 103 heading wrap steps and 162 controller steps. Peaks were 0.056884 tile and 0.199255 rad per 50 ms. Wider network and sustained queue checks remain separate.

### Third checkpoint on main · berths, following and shared residency

- `a475762` passed `node tools/test-bus-berth.js`. Trolleybuses 1, 2 and 3 shared ул. Бяло море in the same sequence after reversing fleet order. The 7,749 sampled approaches at 265 stops included one lateral rail crossing and 24 nominal kerb overruns blocked by the guard. Passenger exchange, bus dwell index, platform dwell, boarding safety, platform departure and citizen bus journey fixtures passed separately.
- `9b0648e` passed `node tools/test-road-following.js` in both fleet orders including 75 variable updates. Measured speed 0 vs .55 tile/s at identical position and throttle changed the follower speed to .46216 vs .53312 tile/s. Optional numeric km/h and mph limits apply when present. Most bundled roads lack a posted limit. The earlier `e943c21` manual APK job failed on two vans at 554835481. The narrower turn selection passed `node tools/test-boulevard-clearance.js` and `node tools/test-short-turn-motion.js`.
- `f48d01c` passed `node tools/test-shared-actor-budget.js`, `node tools/test-imported-actors.js`, `node tools/test-close-people.js`, `node tools/test-vehicleassets.js` and `node tools/test-posecache.js`. Real decoded actor buffers peaked at 25,151,442 bytes across two registries with two outstanding loads. Forty vehicle profiles, 36 detailed people and 72 cabin fits were exercised. These are cache counters and contract results. They do not measure process memory, handset FPS or a device GPU.
- `node tools/test-save.js` verified 80 buildings across 15 types, 13 migrated buildings, preserved production and backup. `node tools/test-traffic-network-audit.js` retained 1,369 nodes, 1,766 directed edges, 100 bus runs, 16 rail runs and 67 controllers. Route continuity still has 14 directed gaps, 8 of which are also source gaps. The single simulation update chain and the 25 live fixtures cover L460 and L462. Keep pending route continuity, mixed traffic and independently observed daytime arrivals separate.

### Fourth checkpoint · shared poses and crossings, peak traffic

- `node tools/test-crossing-intent.js`, `node tools/test-occupied-return.js` and `node tools/test-traffic-poses.js` passed. The [browser sequence](qa/phase3-main/pose-views/) showed 167 matching actor poses at each view. The seat, stop and road collision checks consume the same simulation positions.
- `node tools/test-road-rail-clearance.js` passed 32,942 samples including both TM32 feeder lanes and the Pirotska tram reversal. `node tools/test-botev-median-queue.js` passed 7,152 poses. The four actors cleared within 14.45 seconds.
- [Paired peak runs](qa/phase3-main/rush-hour.json) use `node tools/replay-traffic.js 360 42 --calendar --rush-hour --summary --sample-steps=1` with and without `--dense-city`. On `7f47564` both cities fell to zero road contact samples from 406/461 on `000e756`. Both still recorded 358 tram overlaps and the longest car wait was 342 seconds. The 114-car peak excludes public transport. These figures are offline simulation results.

### Fifth checkpoint · stress comparison and rail turnbacks

[Peak comparison](qa/phase3-main/rush-hour.json) covers ten six-minute runs. Repeat the fourth checkpoint with seeds 1 and 42, then compare the same seed and fixture. `80dff95` had zero physical contacts at seed 42 with no discontinuity flags but a 329-second wait in both cities. [Chromium SwiftShader](qa/phase3-main/profile/overview.json) on `c06ddbd` measured 1.7/1.4 FPS under concurrent CPU load using `python3 tools/profile-traffic.py`. No handset results. The [handoff](../HANDOFF27.md#traffic) records the intervening versions and exact fixtures. The remaining queue near (46,34.91) failed the 75-second release check in `tools/test-junction-exit.js` on `80dff95`.

### Sixth checkpoint · traffic continuity and vehicle review

The [handoff](../HANDOFF27.md#traffic) lists commands through `049d18b`. Both [seed 1 rush runs](qa/phase3-main/rush-hour.json) on `64bedb5` had no physical contact or motion flags. The longest wait was 328 seconds. The Dyakon Ignatiy and Oborishte regressions have focused fixes. A mixed-step sweep covers 37,962 poses. [Transit images](qa/phase3-main/transit-displays) cover static signs for lines 8, 72 and 9 and all nine Blender electric profiles. The 36 wire paths in 12 chunks are simulated. No claim of surveyed wire locations, moving-video approval or device performance. Fourteen directed network mismatches remain under investigation.

### Seventh checkpoint · hot paths and retained memory

The [replay comparison](qa/phase3-main/index-timing.json) on `bc0a435` with and without the `98aa10d` changes produced identical non-timing metrics. The [ten-cycle Chromium run](qa/phase3-main/lifecycle.json) measured simulated visibility and synthetic observations. Each offline sample had zero tracks, handoffs and coverage keys. Commands, memory and the remaining roundabout failure are in the [handoff](../HANDOFF27.md#traffic).

### Eighth checkpoint · restored joins and door review

All 100 scheduled road runs pass the directed level and heading audit through `f062891`. Six raw planar mismatches are retained for diagnosis. The 63 s roundabout reproduction passed on the isolated fix. [Detailed measurements and commands](../HANDOFF27.md#traffic) include the 360 s seed 0 run on `cbf1c2b`, which had no physical overlaps but two rail holds above 160 s. The UASG departure sweep and remaining compact turn combinations are still open. `45d4083` corrects missing trolley wires and early boarding observed in stepped Chromium footage.

### Ninth checkpoint · scheduled journeys and measured traffic

The [calendar replays](qa/phase3-main/calendar-cbf1c2b.json) on `cbf1c2b` recorded 21,600 snapshots without physical overlaps, off-road poses or motion flags. Longest waits exceeded 300 s in all three runs. [The handoff](../HANDOFF27.md#traffic) lists affected vehicles, commands, later route and steering fixes and remaining motion defects. All 43 station fixtures, 60 directional tram trips and 116 coach paths passed the focused geometry and trip reviews through `27e0286`. The [six source transitions](qa/phase3-main/motion/sources.jpg) used local observations in browser automation.

### Tenth checkpoint · signals and motion review

[WebGL and Blender evidence](qa/phase3-main/motion/README.md) at `8c4ffc7` covers boarding, the tram curve, paired collectors, the crossing, a roundabout, rain, lamps, source changes and the imported wheel correction. The owner selected browser review in place of emulator video. This checkpoint makes no device or real arrival claims.

Passing focused runs included `node tools/test-bus-uasg-departure.js` (3,381 departures), `node tools/test-bus-green-window.js` (Praga corrected in `45afb5d`), and the following individual commands run as `node tools/test-NAME.js` at their respective fixes. Names are `bus-rail-lane`, `bus-signals`, `crossing-safety`, `crossing-crowd`, `shared-node-crossings`, `tram-admission`, `coach-leaves`, `transit-wheel-fit`, `serdika-crossing`, `skobelev-trolley-merge`, `short-turn-motion`, `car-wheel-fit`, `wheel-ranges` and `vehicleassets`. [The handoff](../HANDOFF27.md#traffic) records timing, dimensions and limitations. Rerun the integrated gates before release.

### Eleventh checkpoint · rail waits, turns and parking

[Earlier three-seed evidence](qa/phase3-main/calendar-74f44d7.json) covers 21,600 calendar samples before the subsequent clearance and recovery changes. See [the handoff](../HANDOFF27.md#traffic) for exact seeds, timing and remaining queue work.

Passing focused commands at the relevant patches through `e2d0054` were `node tools/test-bus-trip-progression.js`, `node tools/test-road-tram-recovery.js`, `node tools/test-map-route-recovery.js`, `node tools/test-traffic-step-sweep.js`, `node tools/test-traffic.js`, `node tools/test-bus-rail-lane.js`, `node tools/test-parking-coach-release.js`, `node tools/test-traffic-day.js`, `node tools/test-serdika-shared-approach.js`, `node tools/test-maria-tram-headway.js`, `node tools/test-short-turn-motion.js`, `node tools/test-dondukov-north-signal.js`, `node tools/test-dondukov-turn-clearance.js`, `node tools/test-dondukov-tram-following.js` and `node tools/test-tram-headway.js`. The two-lane northbound fixture retains both claims across the rail crossing, checks 3,064 tram poses and releases all twelve arrivals. Run the integrated contracts after the remaining movement work.

### Twelfth checkpoint · turns, parking tapers and converging queues

[Calendar evidence on 4fceca3](qa/phase3-main/calendar-4fceca3.json) and [the handoff](../HANDOFF27.md#traffic) separate the three-seed timing from later local checks. Run `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all` for 0, 1 and 42. The longest hold was 278.20 s. No tram-related retirements in those three runs.

Passing commands at their respective patches through `5404b64` were `node tools/test-gurko-curves.js`, `node tools/test-diagonal-signal.js`, `node tools/test-gurko-trolleybus.js`, `node tools/test-asymmetric-returns.js`, `node tools/test-tight-returns.js`, `node tools/test-roundabout-entry.js`, `node tools/test-short-turn-motion.js`, `node tools/test-road-trip-identity.js`, `node tools/test-traffic-network-audit.js`, `node tools/test-lane-change.js`, `node tools/test-traffic-poses.js`, `node tools/test-parking-opposing-lane.js`, `node tools/test-parking-coach-release.js` and `node tools/test-swept-approach.js`. Peak travel and absolute yaw in the short-turn controller fixture were 0.056884 tiles and 0.265628 radians per step, rounded up. Long-run queues still need attention.

### Thirteenth checkpoint · steering and the daytime CGM feed

- [Exhaustive steering report](qa/phase3-main/connector-motion-5404b64.json) from `node tools/audit-connector-motion.js --samples=512` on `5404b64` covers 25,791 legal joins in the starter city. No failures at 512 intervals per join. L266, L267 and L270 are checked. `node tools/test-krakra-reservation.js` passed on `012ce0e`.
- [November 2 replay](qa/phase3-main/daytime-2026-11-02.json) and [input, attribution, limitations and commands](../HANDOFF27.md#traffic) at `9f9a099`. The parser now converts Sofia speeds once on ingestion. In the 491 forecasts where the conservative cap changed the result, overshoots fell from 207 to 112 but total absolute distance error increased from 38,758 to 52,361 m. The cap trades accuracy for fewer premature forecasts in this sample. The 80 position snapshots cannot establish independently timed arrivals.
- Passed with `for t in live live-integration live-speed live-reported-stop live-audit live-continuity live-wheel-distance live-limits live-track-boundaries; do node "tools/test-$t.js" || exit 1; done`. The archival replay uses the collector clock and re-encodes retained fields. Original header ages and the 45 s gaps are limitations.

### Fourteenth checkpoint · retained road trips and junction clearance

[Before](qa/phase3-main/calendar-7dc9a87.json) and [after](qa/phase3-main/calendar-9165229.json) replay evidence. [Handoff](../HANDOFF27.md#traffic) records the seeds, exact commands, open cases, permanent-obstruction fallback and timings. L271 checked, 120 checked and six open in #11.

Passing focused commands at their respective changes through `02d9c17` were `node tools/test-road-tram-recovery.js`, `node tools/test-road-recovery-continuity.js`, `node tools/test-map-route-recovery.js`, `node tools/test-road-continuation.js`, `node tools/test-road-trip-identity.js`, `node tools/test-traffic-step-sweep.js`, `node tools/test-traffic-units.js`, `node tools/test-line9-diagonal-queue.js`, `node tools/test-swept-approach.js`, `node tools/test-evlogi-collision.js`, `node tools/test-coach-turn-room.js`, `node tools/test-short-turn-motion.js`, `node tools/test-nansen-merge.js`, `node tools/test-maria-luiza-merge.js`, `node tools/test-levski-terminal-queue.js`, `node tools/test-levski-turn-sweep.js` and `node tools/test-tsar-diagonal-buses.js`. Several fixes were exercised in isolated copies before integration. The TM24 subset of `tools/test-junction-exit.js` covered 96 yields and 240 waits. The full `node tools/test-traffic.js` passed after two failed runs on earlier geometry, with 494 boundary frames, 30 retired actors and zero observed retirement jumps. This predates the last four junction changes. The test-only camera correction passed `.venv/bin/python tools/test-rain-ribbons-visual.py` against `9165229` in isolation.

### Fifteenth checkpoint · clearing the Evlogi queue

[02d9c17](qa/phase3-main/calendar-02d9c17.json) and [45244bc](qa/phase3-main/calendar-45244bc.json) each cover three 360 s calendar runs sampled every 50 ms. The longest wait moved off Evlogi but worsened in two seeds. See [the handoff](../HANDOFF27.md#traffic) for reproduction and exact open queues. No closure of the starvation check.

The focused commands `node tools/test-junction-strips.js`, `node tools/test-gurko-shishman-queue.js`, `node tools/test-shishman-crossing.js`, `node tools/test-botev-through.js`, `node tools/test-evlogi-collision.js`, `node tools/test-turnaround-spacing.js`, `node tools/test-budapest-merge.js` passed at their respective changes, including isolated copies before integration. Full verification remains pending.

### Sixteenth checkpoint · junction recovery through `aef5db3`

[Three 360 s calendar runs](qa/phase3-main/calendar-5cedb50.json) at `5cedb50` had no physical contact, off-road or motion flags. TM32 holds reached 149.50 s, 335.90 s and 231.75 s. These results precede Akatsia and several isolated junction fixes. Command for each seed (0, 1 and 42) was `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all`.

Focused passes on their respective changes include `node tools/test-multilane-merge.js` (218 cases), `node tools/test-botev-northbound.js` (72 cases), `node tools/test-vladayska-merge.js` (30 cases), `node tools/test-uasg-tram-queue.js`, `node tools/test-skobelev-grade.js` (126 cases), `node tools/test-stamboliyski-exit.js` (30 cases), `node tools/test-veslets-bend.js` (24 cases), `python3 tools/test-road-generator.py` and `node tools/test-shared-node-crossings.js`. Repaired four fixture mismatches in the 209-file movement selection. The original run of that selection at `8329fef` had 204 passes and five failures. The full tram junction run still needs work on shared lanes and the N2 paired reservation.

### Seventeenth checkpoint · route review and protected gaps

`fe371d4` passed `node tools/test-junction-starvation.js` in the open and closed alternatives, `node tools/test-road-recovery-continuity.js`, `node tools/test-traffic-units.js` and `node tools/test-live-occupancy.js`. The 70 s and 86 s holds are deliberately forced ownership tests. They do not measure average city wait times. After a successful review the vehicle retained its exact pose and original trip, then proceeded with normal crossing permission.

Focused coverage includes 3,308 Serdika samples, 22 Pirotska dwell timings, 383 dynamic merge cases, 72 Botev release cases plus 48 delayed arrivals and 83,679 opposing turnout samples. A mixed working-tree tram junction run loaded the new Pirotska test after the previous simulator had already been cached. The standalone command passed with matched code. Repeat the entire run in an isolated checkout.

At `97d3190`, the generator and bridge commands `python3 tools/test-tram-generator.py`, `python3 tools/test-road-generator.py`, `python3 tools/test-live-bridge.py`, `node tools/phase2-inventory.js`, `python3 tools/test-pedestrian-target.py` and the quality workflow Python compilation step passed. JS and visual results are tracked separately.

### Eighteenth checkpoint · isolated regression and replay results

[97d3190](qa/phase3-main/calendar-97d3190.json) passed `node tools/test-tram-junction.js` and the corrected sign, signal, Lavele and live occupancy tests. All three 360 s calendar runs had zero physical contacts and zero off-road and motion flags. Peak car waits were 88.75, 209.70 and 106.65 s. The long waits, Skobelev seed change, rush-hour population sampling and bus 72 timing still required follow-up.

At their individual revisions `node tools/test-skobelev-trolley-merge.js`, `node tools/test-ivan-asen-queue.js`, `node tools/test-road-rail-clearance.js`, `node tools/test-cross-arm-sweep.js`, `node tools/test-botev-southbound.js` and `node tools/test-gurko-curves.js` passed. The two UASG changes were integrated as `2c16dd5` and all 54 combinations passed the focused bus 72 check. See the [handoff](../HANDOFF27.md#traffic) for seeds and reproduction instructions.


### Nineteenth checkpoint · signed interim APK and integrated intersection clearance

**27 December 2026, 07:10 UTC.** [Issue #11](https://github.com/joelmandell/SofiaNights/issues/11) has 121 checked / 5 open, 36 of the original 41 resumed items. The requested interim signed Android [3.29.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.29.0) (versionCode 87) is already published at `bd7d7d29f8a0d8ae7dd29215843de67c091763ee`, with all ten signed-workflow jobs successful, exact source/tag and pinned signer, actual downloaded APK SHA-256 `2fd197ad68f946e220a6a854d388517f25eac31751b7fe52962102e125d99de6`. See [release and independent download verification](qa/phase3-main/android-3.29.0-verification.md). Do not overwrite or re-dispatch the published version. This is not a final phase release or physical-phone install check.

- L461 checked on exact signed source: original dense lane and recovery/crossing/boarding contracts and integrated signed verification completed. The user-authorized browser substitution remains distinct from handset evidence.
- Current source checkpoint `b708129` integrates compatible already-authored local junction patches without touching the primary checkout. [Exact paired tests](qa/phase3-main/integrated-late-arrival-clearance.md): 576 opposing queue trials, Levski 108 cases +18 road/rail pairs, 21,600 candidate snapshots with zero physical overlaps, off-road poses, motion flags or interior forced retirements. Max car wait 219.45→88.75 / 149.80→113.45 / 287.45→110.45 s against current pre-integration baselines; road delay improved all seeds. Rail road-crossing wait regressed in seed 42, so L281 remains open. Hosted current immutable quality run [52073020209](https://github.com/joelmandell/SofiaNights/actions/runs/52073020209) remains pending at this checkpoint.
- Actual official daytime source and exact schema-2 [operational identity QA](qa/phase3-main/operational-journey-eta.md): static archive hash `3dd1e59e...`, 658 exact eligible interior trips for TM1909 across adjacent dates; real Chromium synthetic test matches the game's pre-group ETA without inventing direction. Six actual public-feed game captures returned zero eligible forecasts; a direct diagnostic found 10 exact static trips, 4 before and 6 after the target, date window unique for all. Second exact target TM2825 mapped 674 trips and another bounded game capture is queued. Same-source trip updates do not establish independently observed arrivals; L356 remains open.
- L466 needs current immutable full suite and remaining stress evidence; L467/L468 need final evidence and distinct final version. Phases 4–6 remain paused.

### Focused checkpoint · Bulgaria/Nansen short-link starvation

[Paired replay and exact regression evidence](qa/phase3-main/nansen-bulgaria-queue.md) demonstrates why a queue on the final Bulgaria Boulevard link could pin a southbound committed turn. The existing downstream staging gate now covers all vehicle bodies. Both 360-second pairs preserved physical safety; other worst holds remain. L281 stays open.
