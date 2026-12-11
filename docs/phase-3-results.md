# Phase 3 — Living traffic results

**Status: in progress; not release complete.** This report records the current
beta checkpoint and the unresolved gates. The published beta is a development
snapshot, not a phase sign-off.

## Baseline and release checkpoint

- Development branch: `phase3/living-traffic`; pre-report documentation
  checkpoint `d9dad0b` (11 December 2026); beta 4 source: `acf092fe864669115625ff6afe9eac930d403207`.
- `main` remains at the Phase 2 merge; Phase 3 is not merged to main.
- Published release: [v3.28.0-beta.4](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.4), Android versionCode 58.
- Existing signed workflow: [run 48671159334](https://github.com/joelmandell/SofiaNights/actions/runs/48671159334). It passed source/version validation, the CPU contract job, browser visual gate, signed APK verification and no-overwrite publication.
- Published APK SHA-256: `4450f05308e2dccbcff39fa5e2809289bc25b153ca92b53c6d883396ca7ba3da`. APK, checksum, signing certificate pin, alignment, version and source SHA were checked against the workflow artifact and release metadata.
- The current quality workflow CPU block (78 commands) and browser visual block (17 commands) passed on the beta 4 source. `tools/test-game.py`: 201 passed, 0 failed, no page errors. A controlled nine-stage Chromium live handoff run also passed. All screenshots and detailed records are linked in `docs/living-sofia-progress.md` under the beta 4 entry.
- Browser runs used Chromium/SwiftShader. No Android emulator was run for beta 4, and no device FPS, traffic stress safety or phase completion is claimed.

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

### Integrated startup clearance candidate (11 December 2026)

The current `phase3/living-traffic` branch applies deterministic bounded bus
spacing at initialization. It retains all initial actor IDs and route coverage,
uses the first trolleybus as a stable departure anchor, and clears all 153 bus
footprints. `tools/diagnose-bus-startup-overlaps.js` now exits nonzero on any
remaining overlap and is included in both quality and signed APK CPU workflows.
The full traffic regression and real boarding safety contracts pass.

Matched 300-second baseline/candidate replay: bus-bus overlap samples 5,603 →
3,090; car-bus 1,951 → 1,618; bus-tram 906 → 675; red-line samples 63 → 43.
Car travel 6,519 → 6,620 tiles, delay 12,430 → 12,252 seconds, junction
clearances 1,399 → 1,402; all sampled road poses clear and every initial car,
bus and tram ID is unchanged. The candidate replay ended with 143 buses versus
144 at baseline, so service lifecycle variation still needs multi-seed review.
Full local CPU contracts passed; Chromium game suite passed 201/201 with no
page errors and the 28-scene offline mobile-sized visual smoke passed. The
transit closeups use Chromium/SwiftShader. This does not establish Android GPU
performance, comprehensive collision freedom, or Phase 3 completion.

Hosted quality run [48707467074](https://github.com/joelmandell/SofiaNights/actions/runs/48707467074)
passed both CPU contracts and browser visual jobs at source
`86a33c056768b5b164d342bbc5b7d010919510a6`. A tiny offset-to-base tie-break
trial was rejected because one crossing trolleybus overlap remained. The
integrated code and the strict zero-overlap gate are pushed to
`phase3/living-traffic`; the progress summary is recorded in
[issue #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-7609112657).
