# Pirotska feeder / crossover ownership regression

Phase 3 issue #11; exact remote source baseline `2d4e207c14f04054d87c821f4cbc016b88181291`. This is a focused traffic-controller fix, not completion of the full deadlock gate or a new Android release.

## Reproduction and correction

An isolated capture from a separate local integration replay showed a committed sedan turning from OSM 672925846 into 288281160, an opposing police car on the reverse crossover toward 672924362, and TM28 approaching the committed car. Their required swept footprints could leave neither road actor a safe forward step. The regression uses the same road poses and actual TM28 rail path. An ordinary unowned approach retains its original stop line; a feeder cannot claim across an already occupied receiving sweep. When it owns the box, newly arriving conflicting crossover traffic stages outside that sweep until the original owner clears, including the receiving-link tail. TM28 holds outside the existing road clearance rather than changing the physical margin.

## Verified checks (Node 24.24.0, isolated exact-source snapshot)

- `node tools/test-pirotska-ownership.js`: baseline exits 1 on the first conflicting claim assertion (unexpected true); candidate exits 0 for both arrival orders, both static/claim controls and actual simulation. Ordinary reverse line 3.5929385, temporary safe line 3.1379385; rail approach of .20 tiles is limited to .11, leaving the full .06 road margin. Each actual simulation clears the original claim with 1.39636 owner tiles and .40096 opposite tiles traveled by 2.65 seconds from the prepared scenario, no physical contacts.
- Existing `test-pirotska-departure.js`, `test-pirotska-diversion.js`, `test-pirotska-feeder.js`: all exit 0. No permanent line or old assertion changes.
- Paired `node tools/replay-traffic.js 360 42 --calendar --sample-steps=1 --summary --watch-car=9 --watch-car=94`: baseline and candidate each exit 0, each 7,200 snapshots with identical aggregate movement/queue/route metrics, zero physical overlap, zero car/bus off-road, zero tram-block retirements and zero motion flags in nine classes. Max car wait 287.45 seconds, 3 on-road coach holds ≥60 s and 17 rail holds ≥60 s in both. The remote replay chooses a different route at the crossover than the original local reproduction; no broad throughput improvement is claimed. The targeted regression demonstrates the actual corrective movement; it does not close the general starvation gate.

Drivers SHA-256: baseline `d9be04c92147a216978aec948bb873c99c04f045f6242c2190e985b5a64254f4`, candidate `e2a4a525ae3920d84d685168fe026d05b80c7535737537c665cb32b3224722e5`. No physical device or new signed release claims; signed interim v3.29.0 remains unchanged.
