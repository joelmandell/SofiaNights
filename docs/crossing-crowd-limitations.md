# Pedestrian crossing and crowd separation

Pedestrians holding a crossing reservation remain obstacles to nearby pedestrians, but crowd separation does not displace the reservation owner. Movement within the crossing still follows its reserved path and vehicle/rail clearance checks. `tools/test-crossing-crowd.js` verifies an actual road reservation, bounded separation of a nearby unclaimed pedestrian, reservation-envelope confinement and a safe exit with the real simulated fleet. The same fixture failed before the guard because the crowd pushed the reservation owner.

This test does not establish starvation freedom for two already-overlapping claimants or recover a claimant that was outside its reserved envelope before the guard took effect. Existing overlapping reservations, save/reload and long-duration crowd scenarios require additional testing. Host tests do not verify Android rendering, device performance or physical sensor behavior.
