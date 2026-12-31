# Operational tram ETA capture (Phase 3 #11, L356)

The signed 3.29.0 release remains unchanged. This QA-only variant supplements
the strict schema-1 collector when the authoritative GTFS static archive lacks
optional direction IDs and vehicle positions omit service date and stop
sequence. It does not change any shipped JavaScript or the displayed ETA.

- Supply the exact static archive and its capture-date platform, e.g.
  `python3 tools/build-tram-journey-map.py /private/static.zip 20261227 TM1909 /private/operational-map.json`.
- The map includes active dates ±2, bounded 30-minute early/120-minute late
  operational windows, exact ordered stop/platform IDs and coordinates, and
  the archive SHA-256. Frequency-based trips, repeated targets, terminal-only
  targets, malformed order, incomplete adjacent calendar and DST transitions
  are excluded or rejected. Unknown official direction remains null.
- `python3 tools/collect-tram-eta.py /private/operational-map.json /private/forecasts.json --duration 300`
  runs the actual game in isolated Chromium, using only the public vehicle
  positions endpoint. The QA marker carries the actual schedule relationship
  without changing admission decisions. Only scheduled rows and a unique
  route/trip/date window and exact ordered adjacent game platform geometry
  qualify. Duplicate live trip instances or ambiguous directions/target
  geometry fail closed. No vehicle identifiers or individual positions are
  written. Use the original strict schema-1 mode whenever the full official
  fields are available.
- For accuracy, combine the result with independently recorded door-opening
  observations and the same mapping under `journeyMapping`. For each event use
  exact routeId, tripId, serviceDate, directionId (null if absent from the
  archive), platformId, stopSequence, staticSourceSha256, arrivalAtMs and
  recordedAtMs. Mark `observationMethod` as manual-door-open or
  operator-door-event and `observationsIndependentOfVehicleFeed` only if the
  records really are independent. The collector does not provide truth.
  `node tools/audit-observed-arrivals.js /private/combined.json` verifies the
  exact mapped identities, selects the latest forecast 60–300 seconds prior,
  and reports only aggregate coverage/error. The declaration is not
  independently authenticated by software.
- Do not use the timetable itself, the same provider's position/stop updates,
  interpolated arrivals or another front end of the same feed as actual
  observations. An absent direction is not an inferred numeric direction.
  A timestamp in a plausible static operating window is not proof of actual
  operating identity. An independently observed event must be associated with
  the exact journey before reporting measured error. If not, leave L356 open.

Local isolated synthetic tests verified the actual fitted game ETA equals the
pre-group captured seconds (31 s), unknown direction retained, frequency and
repeated/terminal exclusion, malformed and ambiguous identities, private
output, and aggregate +10 s against a fabricated test event. The browser
regression is wired into the quality workflow; this is not yet a real
independent arrival measurement.
