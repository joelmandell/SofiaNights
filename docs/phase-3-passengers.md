# Phase 3 passenger exchange

Applies to [issue 11](https://github.com/joelmandell/SofiaNights/issues/11) lines 309, 310, 313 and 314. All distances below use continuous map tiles and all durations use simulation seconds.

## Ownership and the Phase 6 interface

- [Drivers](../game/js/drivers.js) owns road vehicles and the shared admission policy. [Trams](../game/js/trams.js) owns rail vehicles and platform visits. Use the actual actor from `Drivers.buses` or `Trams.passengerServices()` for transfers. Display collections can contain interpolated copies and live observations. Never mutate those collections to board a rider.
- The walking controller in [render.js](../game/js/render.js) plans and walks both resident and visitor trips. `planCitizenTransit(p, direct)` returns a proposed journey or null. Each plan binds `vehicleId`, `runId`, `kind`, `routeNum`, `dir`, `boardStop`, `destinationStop`, `boardAccess`, `errandTarget`, `errandAccess` and `waitBudget`. A stop's `s` identifies its occurrence along the run, including repeated names. The destination must be a downstream occurrence before a cab reversal. `Drivers.citizenSeatAvailable(bus, board, destination, peds, requester)` estimates the peak number of passengers on overlapping journey segments.
- Assign `p.transitPlan`, set `p.transitLeg` to `to-stop` and walk to `boardAccess`. The arrival controller changes the leg to `waiting`. Underground access requires a completed stair passage. A waiting pedestrian remains a street actor until the door transfer succeeds. An expired wait, withdrawal, missed departure or failed reservation releases the plan. Recovery restores the errand or retraces the station approach.
- `Drivers.passengerStop(actor)` returns the current mapped stop only at the stopped, open doorway. `Drivers.busDoors(actor, pose, renderer)` serves that visit. Exit paths are reserved first. A blocked exit leaves the passenger on the manifest. Buses retry at half-second intervals within a bounded intermediate stop budget, retain the passenger for a later safe stop if necessary, and hold the final platform until the last rider exits. Trams retry within the platform dwell. A late tram admission must leave four seconds of walking time plus closing travel.
- Admission revalidates the full service identity, direction, current occurrence, destination and seat count. The longest wait takes priority, with resident slot then seed breaking ties. Vehicle profiles bound the number of simultaneous doors. The simulation capacity is 12 active passenger identities per vehicle. It is an abstraction, independent of the real fleet's seat counts.
- `Drivers.busDoorPoint(pose, stop, kind, slot, clearance, actor)` uses the road coach's right-side doors or the served rail platform. Include the actor for the physical door profile. A road stop marker can be projected across the centreline. The marker alone does not determine the coach door side.
- `Renderer.beginBoarding` reserves a corridor to the assigned door. `Renderer.completeBoarding` checks authorization, arrival within 0.1 tile, live handoff, the actual berth and capacity again. Only then is the same object added to `actor.passengers`, marked `inTransit` and retired from the street without spawning a replacement. A blocked walk times out after four seconds. A cancelled rider inside a vehicle footprint keeps a physical claim while attempting a safe exit.
- `Renderer.networkBusDoors` returns the number of people unloaded. It checks a clear landing and the exit path before moving any identity to the street or station stairs. An unavailable landing leaves the same identity aboard. The existing save path preserves a resident's last safe position and routine. It does not serialize a moving vehicle or restore a rider into a different vehicle after a reload.

## Player rides and Phase 10

[SofiaRide](../game/js/ride.js) is a read-only adapter for the player. Use `near(x, y, id, clear)` to find an accessible stop or approaching vehicle, then retain `id`, `kind`, `num` and `outer` in the ride handle. Use `vehicle(ride)` to refresh it and `exitPoint(car, clear, pathClear)` to request a safe surface landing. A null result means unavailable. An approach is a waiting prompt. Only a stop can be used to exit.

A future player seat reservation on a simulated central service can use the same actor, stop occurrence, capacity and `passengerStop` checks as a citizen. The current player camera remains separate from the citizen manifest. Live observations and outer routes supply presentation samples only. They cannot accept a citizen reservation or control real traffic. No cabin state is needed by the exchange.

## Regression evidence

Run each Node fixture with `node tools/test-NAME.js`.

| Fixture | Coverage |
| --- | --- |
| `passenger-exchange` | Simultaneous N1 and trolleybus 1 arrivals, delayed rider, missed service, changed direction, repeated stop names and the road-side marker at ul. 6-ti septemvri |
| `bus-door-admission`, `bus-dwell-index`, `bus-platform-dwell` | Full vehicle, invalid plans, priority, door profiles, deceleration, stationary doors, closing and departure at several update rates |
| `boarding-safety` | Occupied approach, group boarding, cancellation, blocked clearance, retained identity and a retired vehicle |
| `citizen-bus-journey`, `citizen-tram-journey` | Automatic journey planning, real routes, reservations, obstructed exits, NDK stairs, saved identity, handoff and arrival at a building |
| `tram-stop-order`, `tram-berth`, `tram-loop-clearance`, `bus-terminal-circuit` | Ordered platforms in both directions, junction clearance, terminal loop and road circuit |

The Chromium fixture `python3 tools/test-citizen-bus-journey-visual.py` stages N1 at two real stops. It isolates one rider, advances the production door and walking controllers, and saves boarding, manifest and exit screenshots under `dist/visual/phase6-bus-journey/`. Its checks include clearing the carriageway on the kerb side. The fixture moves the coach between visits to isolate transfers. It does not measure continuous end-to-end traffic, Android performance, or headways under load.

An indefinitely blocked terminal landing keeps the passenger and the coach at the platform. This preserves ownership and clearance until a real path becomes available. Multi-door groups still share the coach's reserved approach corridor. No claim is made here about all-pairs pedestrian separation in a dense crowd.
