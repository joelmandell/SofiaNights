# Independent arrival accuracy audit (Phase 3, issue #11 L356)

## Status and provenance

The [November 2 daytime archive](daytime-2026-11-02.json) already supplies a lawful, reproducible in-board vehicle-position replay and speed/chainage calibration. It is **not independent arrival ground truth**. The official [CGM GTFS service](https://sofiatraffic.bg/en/info-center/gtfs-danni) and [National Access Point catalogue](https://sipbg.gov.bg/bgnap/portal/en/catalog/650438a1-1ae4-4cc4-a70e-614e3e7ec5e2) expose forecasts and position feeds. [Sofia On Time's published methodology](https://sofiaontime.com/methodology/) derives arrivals from the same CGM VehiclePositions stop-ID report or a TripUpdate prediction. A different collector, stop ID, future/zero-uncertainty TripUpdate, or interpolated GPS crossing does not independently confirm actual door opening.

This repository now includes a **local offline comparison tool** for supplied independent events and previously captured game ETA estimates. It is not a new game feature, external feed, or proof that real observations have been collected. L356 remains open pending independent evidence. Do not mark the checkbox based on the synthetic regression alone.

## Collection protocol

1. Use a synchronized UTC clock during a daytime in-board observation session. The actual event is first passenger-door opening at the exact platform, observed from a lawful public vantage point, or an authorized independently recorded operator door-open/arrival event. Record only service identity and UTC timing, not passenger/driver identity, images, vehicle plate, device location or personal information. Use the same event definition throughout and document timing precision, date, observation duration, sample selection and missed/ambiguous arrivals.
2. Separately capture **SofiaNights' own live ETA**, including the exact capture timestamp and the underlying fix timestamp. Capture regularly before arrivals, not retrospectively. The QA source must associate the forecast with exact logical route, trip, service date, direction, platform and repeated-stop sequence. The player-facing line label by itself is insufficient; if the exact correspondence is unavailable, leave that event unmatched rather than guessing by line name or nearest position. Do not substitute CGM trip-update forecasts for game estimates. This offline tool does not instrument the game or authenticate metadata; a QA capture/export with reliable identity or independently supplied matching records is still needed.
3. Use a fixed 60–300 second pre-arrival window. For each independent event the evaluator chooses the latest recorded capture in that interval, regardless of prediction error or availability. It never uses an after-arrival capture or chooses a more flattering older forecast after a newer unknown/stale one. Multiple actual arrivals for one exact stop-event identity must be reconciled before processing. Unknown or unmatched observations stay in the coverage denominator. Record the omission reasons and sample counts alongside error metrics; do not generalize a small daytime sample to all Sofia transit.

## Input and command

`node tools/audit-observed-arrivals.js observations.json`

Input is a private local UTF-8 JSON file, at most 16 MiB and 100,000 rows per array. Do not commit raw observation logs. Timestamps are integer Unix UTC milliseconds; `serviceDate` is the published local service date (YYYYMMDD, including overnight services), not an inferred day of capture. `directionId` is the exact 0/1 trip direction; `stopSequence` disambiguates repeated stops/loops. Route/trip/platform values are exact opaque IDs. `predictionSource` is the game live ETA, not simulation or a provider forecast. `observationMethod` is `manual-door-open` or `operator-door-event`, explicitly independent of the vehicle feed. The provenance declaration is not authenticated by the tool.

This **synthetic** example is only for format and verification (no actual trip or arrival):

```json
{
  "schemaVersion": 1,
  "predictionSource": "sofia-game-live-eta",
  "observationMethod": "manual-door-open",
  "observationsIndependentOfVehicleFeed": true,
  "predictions": [
    {
      "mode": "tram", "routeId": "SYN-ROUTE", "tripId": "SYN-TRIP",
      "platformId": "SYN-PLATFORM", "serviceDate": "20261227",
      "directionId": 0, "stopSequence": 12,
      "capturedAtMs": 1798351110000, "fixAtMs": 1798351100000,
      "status": "estimated", "seconds": 100
    }
  ],
  "observations": [
    {
      "mode": "tram", "routeId": "SYN-ROUTE", "tripId": "SYN-TRIP",
      "platformId": "SYN-PLATFORM", "serviceDate": "20261227",
      "directionId": 0, "stopSequence": 12,
      "arrivalAtMs": 1798351200000, "recordedAtMs": 1798351201000
    }
  ]
}
```

This example yields one event covered, +10 seconds late (predicted minus observed). Use statuses unknown/stale/held/stopped/no-progress with null seconds when no usable live ETA exists. Estimated rows require an actual nonfuture fix within the game's 90-second freshness window, and a bounded nonnegative number of seconds. The observation record timestamp must be at/within two minutes after the event. Invalid dates, missing identity, conflicting duplicate captures or arrivals and unsupported provenance fail closed. Exact repeated inputs deduplicate.

Output is aggregate overall/per-mode counts, coverage, omitted reasons, early/on-time/late counts, mean signed/absolute errors, median/p90 absolute errors and median capture lead. No route, trip, platform or vehicle ID is emitted. Results with zero matches have null error metrics; the supplied observation provenance must be verified before an error result is reported as real-world accuracy. Record real collection precision and coverage limitations separately. The test `node tools/test-observed-arrivals.js` covers synthetic exact matching, repeated stop identities, direction/service date/route mismatch, late/early error and coverage, capture-window boundary, stale input, conflict and privacy. The normal JS contract runner automatically includes it.

## Exact forecast capture (QA-only, 27 December)

Before spending time independently observing doors, prepare a dated one-platform map from a supplied authoritative GTFS static ZIP and run the actual game QA capture. Example commands (replace platform ID with an exact real ID):

```sh
python3 tools/build-tram-eta-map.py /tmp/official-static.zip 20261227 EXACT_PLATFORM_ID /tmp/sofia-eta-map.json
python3 tools/collect-tram-eta.py /tmp/sofia-eta-map.json /tmp/sofia-eta-captures.json --duration 300 --interval 20
```

The builder checks dated active services and exceptions, exact platform and route, exact direction and trip IDs, strictly ordered stop sequences, and repeated platform occurrences. The browser collector serves an isolated loopback copy of the real game, intercepts only the test-only tram source with exact markers and invokes its existing `Trams.nextAt` calculation before grouping. It does not replace the game ETA with a provider forecast. It admits only exact target mapping; reported stop sequence is only a lower bound, never a target ID. If actual route marker, journey, repeated sequence or timestamp cannot be resolved, count an omission, never guess. Estimated seconds use the actual game code. The only allowed external request is the original official public position-feed GET; no external analytics or personal data. Output is a new owner-private file outside the repository; no vehicle ID or individual position is recorded. Keep the GTFS and capture files local. This capture file intentionally does not declare independent ground truth; merge only independently collected, verified arrival events with its `predictions` array under the earlier auditor schema.

Node integration with actual production ETA modules and synthetic exact journey passed (`node tools/test-capture-tram-eta.js`, returned 31 s matching the displayed ETA); static builder synthetic tests and Python compilation passed. The separate real Chromium synthetic hook test is wired into quality CI; local execution was blocked by the cloud Playwright browser binary missing (system wrapper also lacked its executable). No live capture/independent observations or physical install are claimed at this checkpoint. The future phase release gate should include the new synthetic browser/map checks when the version is advanced. L356 remains open pending real independent door-event evidence.

## Daytime source coverage (27 December 2026, 08:00–08:04 Sofia)

Actual production parser: official vehicle-positions feed 351 recognized surface vehicles (75 tram, 202 bus, 74 trolleybus), 20/7/14 in the board; header age 149 ms. Second sample 348 recognized, 77 trams. All 77 tram records contained a trip ID, but **zero had startDate, directionId or stopSequence**. The official static archive fetched once was 22,196,203 bytes / SHA-256 `3dd1e59e6044e7d15564e9421c58dd93cd1b8c59b0c8bd8a418b8821479846e9`; its calendar_dates has 950 active service IDs, 24 tram routes, 2,179 active dated tram trips and every such trip has empty direction_id. The dated exact platform TM1909 (ПЛ. СЛАВЕЙКОВ) was present and the strict map builder correctly failed because no serving trip has an exact direction. Public static geometry and fresh live counts are real, but not independent door-open observations or authorized exact forecast-to-actual matches. Do not invent missing identities or substitute same-source prediction timestamps. L356 remains open pending independently sourced exact records or a separately validated unique operational-journey mapping.

The synthetic Chromium fixture initially failed on the exact hosted and local source with `tileToGeo is not defined`; local diagnostics identified the missing initializer caused by the fixture HTML lacking UTF-8 while geo.js uses Greek Unicode identifiers. `437d798` declares charset as production does. Actual local Chromium then passed the original pre-group/displayed estimate equality, exact target sequence and zero page-error assertions. This is synthetic identity verification, not real arrival accuracy. The issue's final source-alignment, independence and sample coverage requirements remain unchanged.
