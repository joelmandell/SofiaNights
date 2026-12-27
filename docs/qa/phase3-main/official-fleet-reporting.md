# Official fleet reporting baseline (#25 / #11)

2026-12-27. The owner wants official live surface transit without synthetic inflation, including Obelya and line 6. The existing game uses Sofia CGM's public GTFS-RT VehiclePosition endpoint; current hybrid behavior retains unrepresented timetable services, and the exterior has independent simulated dispatch. This first slice introduces a latest-publication ledger separate from presentation tracks and calendar. It does not yet change the selected fleet or make exterior vehicles live.

The ledger counts unique accepted valid reports by mode, citywide and in central GRID, with timestamp, explicit timestamped empty publication, expired/cancelled rows and unknown when stale. It cannot certify every vehicle in physical service; an empty report means no reported positions. Notice-only updates never renew the count's publication age. Unsupported/nonempty malformed data is not a valid zero. Existing presentation/partial hybrid tests still apply.

Verification: exact authorized baseline main 850403d; candidate SHA-256 live.js 2f14285640bb1a90a532379cf01d55e60903650b17888b6ab390f3cf0f8b8a43; test-live.js 43cf4f83f91cde61ad346a4c9f6daa0f868b31d5cfb1ea90efc4a82c1699759f. Actual local Node test-live and test-live-occupancy exit 0 against exact source fixtures, including dedup, omitted identities, explicit empty, expiry, unknown, real admission and existing handoff tests. These are synthetic, not a new city observation. Next: official-only fleet shared actor boundary, passenger-safe drain, exterior GPS admission and UI source/status; no independent arrival ground truth yet. No APK tag changes.

## Official ownership and exterior positions

The default player mode is official surface transit. Explicit offline timetable mode is stored separately. A healthy official publication never creates additional simulated departures; existing occupied or turning simulated services drain safely without accepting new boarding. No silent fallback when reports are stale, missing, or cancelled. The city guide lists and filters every reported line from the fresh publication, including positions without a bearing, independently of admission into central/exterior game geometry. Metro remains a static route map because this surface feed does not supply metro positions. Raw map positions do not imply a rendered or rideable 3D actor.

The 27 December 2026 09:00 UTC check counted 368 recognised surface vehicles (221 buses, 74 trolleybuses, 73 trams), 325 exterior; no finite bearing was present for those exterior reports. The independent two-publication diagnostic at 09:08:39 and 09:08:59 UTC (20 seconds apart) found 318 exterior reports, all resolving to bundled line shapes, 315 within the road tolerance, 304 paired identities with newer observations, 288 with movement, 272 route matches from measured positions (239 with the stricter initial .28-tile endpoint check). These are actual aggregate input/geometry diagnostics, not a physical-fleet census or verified 3D admission count. The exterior owner uses the existing unique-route matching bound (.42 tile endpoint) for orientation only, preserving measured locations; it can retain previously established direction for an unchanged stopped trip. Unresolved directions remain raw map reports and are not invented. The exterior live actor shares collision, rendering and ownership; same-board seam is half-open. Unverified motion between fixes is not extrapolated. Larger location updates still reacquire at the latest measured position rather than invent a trajectory.

Verification in the isolated focused source fixture: official fleet contract (all three modes, headingless same-line measured pairs, unknown line denial, valid empty, stale, half-open seams, physical overlap and protected departure drain); existing live parser, occupancy, ride, ride-return, walking and exterior crossing tests passed. JS and Python syntax checks passed. The new browser contract is included in the immutable quality and release gates; full browser/asset verification, observed smooth route interpolation and stationary heading coverage remain open. No Android release or deployment is claimed for this candidate.

## Measured exterior motion and separate observation ages

Exterior interpolation is bounded to a uniquely matched leg between two already measured, compatible positions, with both observed endpoints preserved. At most six tiles (150 metres) and six seconds, no extrapolated future trajectory. A bounded route-match budget of 48 per frame defers work rather than inventing a heading. Swept checks protect roads, water/walls, road/rail traffic, player and crossings; an obstructed transition holds only a still-clear pose and explicitly reacquires a later measured position rather than fabricating wheel travel. Raw map coordinates and fix time are not modified by animation. The city guide distinguishes selected citywide report count from dots inside the visible viewport, and feed publication age from newest and oldest individual fix ages. Unavailable is distinct from reported zero.

Actual isolated Node focused contracts passed (official fleet, exterior crossing, live parser and occupancy; synthetic fixture checks motion endpoints/midpoint, swept obstruction and nonfabricated wheel movement). Synthetic 300-actor/120-frame stress (36,000 snapshots) retained 300 actors; p50 2.14 ms, p95 5.25 ms, max 30.49 ms in the isolated Node workload, not a physical mobile/GPU/full-city result. JS and Python syntax checks passed for the map age regression; browser and full immutable quality remain pending.

The 10:02 UTC official aggregate verified 371 recognized vehicles (220 buses, 80 trams, 71 trolleybuses). All had trip IDs; exact (route_id, trip_id) matched directed bundled geometry against the current official static archive (2026-12-27–2027-12-27), active today via calendar_dates. None supplied start_date. A validated, refreshable static trip-to-direction lookup is the next enhancement; it is not implemented here. No simulated fill, no new Android release, and no certified physical census or independent arrival ground-truth claim.

## Official directed trip-index orientation

The package includes a 151,537-byte gzip-packed data-only index generated from the same official CGM GTFS archive identified above. It covers 40,030 exact route/trip identities and 403 calendars, bound to the complete bundled directed geometry SHA-256. The optional lookup validates schema, unique identity, exact geometry hash, calendar dates and a maximum 14-day freshness from generation. A missing start_date may use only the vehicle fix's actual Sofia local date when that exact trip is active; a declared preceding service date may continue across midnight. An expired or mismatched index is ignored. A first or stationary exterior report can receive a heading only from a nearby, unique forward tangent on its exact directed route. The GPS position is unchanged; road, water, building and collision admission remain independent. Ambiguous tangent, missing geometry or unavailable runtime falls back to actual measured-pair orientation, not a fictional vehicle.

Actual 2026-12-27 10:27 UTC feed: all 358 recognized reports (207 buses, 73 trolleybuses, 78 trams) mapped to the generated index; 311 yielded unique near-route direction tangents, including 272 of 316 exterior reports under the .28-tile tangent tolerance. All omitted reported bearings. These are aggregate raw-data/geometry measurements, not 3D admission or physical census results. The actual generated asset, schema/calendar/digest, expiry, duplicate and direction contracts, plus official-fleet/exterior-crossing/live/occupancy Node fixtures passed. Actual full browser/Android and fresh immutable quality remain separate.

Refresh the versioned bundled data before subsequent releases when the official archive updates:

```sh
curl --fail --max-filesize 62914560 --output /tmp/sofia-static.zip https://gtfs.sofiatraffic.bg/api/v1/static
python3 tools/build-trip-direction-index.py --gtfs /tmp/sofia-static.zip --out game/js/trip-direction-data.js --packed-js
python3 tools/test-trip-direction-index.py
node tools/test-trip-direction-runtime.js
```

The refresh is an explicit reviewed source change; APK gates never silently download a different index after the immutable commit. The live feed never downloads the 22-MB archive each poll; installed older builds after the freshness limit continue through measured fixes and raw map reports. No automatic synthetic fallback, new release, or independent arrival-truth claim.

## Central board direction and ownership

The same exact directed trip lookup now supplies orientation for fresh central reports. Strict live mode records every accepted raw report before presentation admission, then assigns half-open central positions to central tracks and exterior positions only to OuterTransit. A headingless central first fix remains a raw map dot unless an exact valid static tangent is available. The static tangent is drawing evidence only: it cannot supply ETA direction. Two compatible, ordered, physically plausible raw fixes matching a unique route can establish measured heading and ETA evidence; unknown/ambiguous routes remain pending. A repeated fix may retry after the verified index loads or occupancy permits admission. An expired static direction is not displayed while the raw feed remains fresh. Existing hybrid fixture behavior is retained; switching to official mode clears prior presentation history so inferred simulated directions are not inherited.

Focused Node verification used exact candidate sources and the packaged route geometry: `test-official-fleet.js`, `test-trip-direction-runtime.js`, `test-live.js`, and `test-live-occupancy.js` all exited 0. Added regression checks for central raw dot, exact static heading without ETA, index expiry, actual measured-pair heading, exclusive central/exterior ownership and an explicit December 31/January 1 Sofia service-date rollover. These are deterministic contract fixtures, not a physical or full browser fleet certification. The prior 5e76388 quality contract failure was an obsolete frame-order regex corrected separately by 7026de6; full current quality and browser verification remain required.

## Real public-feed browser evidence (27 December 2026)

Two separate disposable archives of exact `0a128e4` were exercised using actual Chromium and the real official CGM vehicle-position feed, with external browser requests blocked and the bounded public-feed bytes injected into the real parser after startup. The locally loaded packed index had source SHA-256 `3dd1e59e6044e7d15564e9421c58dd93cd1b8c59b0c8bd8a418b8821479846e9`. Both two-snapshot runs exited 0; no raw positions or vehicle IDs retained in the report. The citywide selector count and (second run) exact line option membership were verified on a 390×844 mobile viewport. These are provider-reported vehicles, not independent street observations.

| Sample UTC | Raw vehicles | Bus / trolley / tram | Reported lines | Central / exterior reports | Central admitted | Exterior admitted | Measured-pair headings (central / exterior) |
|---|---:|---|---:|---|---:|---:|---|
| 11:02:38 | 362 | 213 / 73 / 76 | 108 | 45 / 317 | 35 | not measured | 0 / not measured |
| 11:03:01 | 359 | 211 / 72 / 76 | 108 | 44 / 315 | 36 | not measured | 29 / not measured |
| 11:07:21 | 358 | 206 / 75 / 77 | 110 | 48 / 310 | 35 | 219 | 0 / 0 |
| 11:07:45 | 355 | 203 / 75 / 77 | 110 | 44 / 311 | 40 | 216 | 34 / 39 |

Every row had no original reported bearing; all raw reports remained counted and all admitted exterior actors belonged to that exact publication, with no synthetic additions. The first exterior sample had 219 exact static-tangent orientations and no estimated positions; the next had 39 measured-pair and 177 static directions, with 196 finite observed-leg/held estimated positions. The gap between raw and admitted actors is **not** a claim of full 3D fleet coverage: direction ambiguity, occupancy and geometry still require reason diagnostics and improvement. Static headings never produced ETA evidence. Actual 3D actor admission was verified, not simultaneous camera visibility of every actor or physical-ground-truth accuracy. The opt-in diagnostic script uses the live feed; it is deliberately not a network-dependent mandatory CI gate.

Run against a fresh generated trip index and available Chromium/Playwright: `python3 tools/verify-official-live-browser.py`. A stale/unavailable feed or index is a reported diagnostic failure, not fabricated data or a fallback to simulation.

## Admission diagnostics

The physical actor admission path now exposes bounded aggregate reasons via `SofiaLive.admissionDiagnostics(now)` (central) and `OuterTransit.admissionDiagnostics()` (latest exterior tick). These are opt-in diagnostics, not telemetry sent to an external service. Each partitions the current reports into admitted plus exclusive first-blocking reasons; held actors are a subset of admitted. Exterior additionally separates route-match budget holds from actual swept-obstruction holds and summarizes why unresolved headings lacked fresh static evidence. Geometry and occupancy reasons are evaluated in the existing safety-check order: an earlier rejection does not imply later checks would pass. The raw report ledger and collision tests are unchanged. No raw vehicle identifiers/positions or history are returned by these methods. The exterior counters reset in offline mode; the central method is unavailable without a fresh official publication.

The opt-in browser verifier now checks diagnostic conservation against the exact sampled central and exterior report counts, while the focused Node fixtures exercise missing headings, expiry, road/water/building rejection, overlap, bounded route-match progress and central clearance. All four focused fixtures passed on the candidate: official fleet, live transport, live occupancy, and packed trip-direction runtime. Actual public-feed admission diagnostics below quantify the remaining gaps; these counters alone do not certify physical ground truth or imply that all raw reports should be collision-admitted.

### Live measurement and exact exterior footprint

2026-12-27 UTC, immutable diagnostic source `c04e632`, temporary verifier-only freshness fix, Smålänning job `fbc2c5494104485783861fba0a9b1d36` (success):

| Sample | Raw reports / reported lines | Central admitted / reports | Exterior admitted / reports | Exterior first blocking reasons |
|---|---:|---:|---:|---|
| 11:28:35 | 363 / 110 | 41 / 46 | 237 / 317 | building 39, heading 33, road traffic 5, water 2, official overlap 1 |
| 11:28:59 | 365 / 110 | 38 / 44 | 243 / 321 | route budget 66, building 6, heading 3, road traffic 2, swept road traffic 1 |

The first sample showed building-disc rejection as a substantial obstacle. Exterior official actors now test a closed, heading-aware rectangle against the actual building polygon/water triangle, using existing vehicle dimensions plus 0.06 tile clearance on each side. The radius is only the broad-phase index query. Physical intersection (including touching, polygon containment, corner and edge crossings) remains blocked. Pedestrian, road, vehicle-overlap and every existing swept check remain unchanged. No GPS fix is moved. Other walkers and simulated traffic keep their original collision APIs.

Candidate source was tested against the public feed from an isolated archive of `c04e632` with exactly the geometry and verifier source in this change, Smålänning job `2e60dfddd0174a7485f5effebd8ac0c8` (success):

| Sample | Raw reports / reported lines | Central admitted / reports | Exterior admitted / reports | Exact raw poses old disc would reject | Actual padded footprint overlaps among admitted |
|---|---:|---:|---:|---:|---:|
| 11:33:35 | 368 / 107 | 32 / 43 | 272 / 325 | 40 | 0 |
| 11:33:59 | 367 / 107 | 41 / 43 | 279 / 324 | 7 | 0 |

The verifier tests the old disc and the new footprint at the **same admitted raw position** to demonstrate the avoided false positives; changing fleet totals alone do not measure improvement. Both maps matched every fresh report and exact line option set. All admitted identities came from the feed. On the first sample, exterior first blockers were heading 31, road traffic 7, building 6, official overlap 4, off-road 3, water 2. On the second sample 35 route-budget pending, 8 heading, 1 road traffic and 1 official overlap were still withheld; 179 admitted actors were explicitly held for route-budget work, not new GPS claims. All five focused Node fixtures (official fleet, exterior crossing, live transport, live occupancy, trip-direction runtime) passed. This is report fidelity, not a physical fleet census; unresolved orientations, transient processing and unsafe geometry remain explicitly visible in the report ledger, not invented as physical vehicles.
