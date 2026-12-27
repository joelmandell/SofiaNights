# Evlogi late side-arm merge — Phase 3 / #11

Baseline: source from b708129, exact main cfef6e66 (documentation-only successor). A seed-1 replay located a late side-arm van (157756032 → 693090945) and a red three-lane queue (693090946 → 693090945) blocking one another. The geometry probe required up to 0.32 tiles of extra setback beyond the body for the six vehicle classes over three lanes with 0.03 padding. The change reserves 0.35 tiles on the exact conflicting transition; already-staged cars can continue only under the existing claim from their real pose, with no backward movement. No other signal/setback rules change.

## Measured verification

Actual Node fixture on unchanged baseline: exit 1, hatch/hatch padded contact at tick 28. New source: exit 0, 648 trials / 126,900 ticks across six classes, three lanes and both admission orders, with both vehicles reaching the exit and no padded contact or retirement. Original junction clearance (576 trials), cross-arm, Levski (108 cases plus 18 tram/road pairs), Botev short-link (6), Botev northbound (7,195,716 separation probes), and full traffic suite all passed without removing assertions. Full traffic includes 31,188 lane poses, zero abrupt/uncovered.

Paired 360-second actual Node city replays at 50 ms, 21,600 candidate snapshots total:

| Seed | Maximum car hold (s) | Road delay (s) | Junction clearances | Rail holds >=60 s |
| --- | ---: | ---: | ---: | ---: |
| 0 | 88.75 → 88.75 | 8170.19 → 8170.44 | 3946 → 3946 | 8 → 8 |
| 1 | 113.45 → 83.30 | 8488.85 → 8433.31 | 3691 → 3704 | 8 → 8 |
| 42 | 110.45 → 110.45 | 9517.04 → 9517.63 | 3637 → 3637 | 12 → 12 |

Zero physical overlap, off-road samples or abrupt motion flags in all paired replays; the observed seed-1 prolonged car-6/car-47 mutual holds no longer appear. Small increases in road delay at seeds 0 and 42 are reported, not concealed. Remaining long road/rail holds still require independent analysis (L281 remains open). This is not a full Phase 3 completion, hosted verification, or a new Android release.
