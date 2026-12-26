# First-person scale audit

All dimensions below are in scene tiles. One geographic tile spans 25 metres.
Art uses exaggerated dimensions for readability. Multiplying art dimensions by
25 does not give real object sizes. No map projection or save conversion changed.

Run `node tools/test-street-dimensions.js` and `node tools/test-assets.js`.
The first measures both detail levels of all six variants per furniture family
directly from the vertex arrays consumed by environmentMesh. Bounds are
centred on the placement pivot, before optional instance scaling.

| Element | Horizontal dimensions | Vertical dimensions | Clearance |
| --- | --- | --- | --- |
| Walking camera | disc diameter .150 | eye .208 before bob | near .035, far 110, vertical FOV 1.02 radians |
| Pedestrian | nominal body radius .0995 | model scale .245 | Actual pose and height vary |
| Shop door | .190 panel, .174 inside brass | .025 to .300 | .012 per side for the walking disc, .030 above nominal human scale |
| Shop awning | spans shop front | lower edge at least .300 including trim | .092 above eye |
| Bench | .300 × .122 | .1575 | park furniture |
| Bin | .096 × .096 | .1431 | park furniture |
| Bollard | .038 × .0361 | .154 | park furniture |
| Street sign | pole radius .013 | board .306 to .414 | .098 above eye |
| Kerb ribbon | shared street width plus sidewalks | .014 vs asphalt .030 | no physical step collider |

The shop portal is a facade interaction. The disc does not cross the solid
building footprint. The old .134 opening was narrower than the .150 walking
disc. Park furniture inside decorative plots has no separate per-mesh walking
collider. Vegetation, sign poles and signal heads use the renderer's prop index.

| Vehicle | Collision width × length | Imported height multiplier | Side clearance from centre for walking |
| --- | --- | --- | --- |
| Sedan | .140 × .350 | .120 | .145 |
| Van | .160 × .410 | .1968 | .155 |
| Bus | .190 × .680 | .2486 | .170 |
| Tram | .290 × 1.280 | .410 | .220 |

The side check samples both sides at three headings and offsets ±.001 from
tangency. Vehicle values describe the oriented box and vertex scale. They do
not establish bounds for individual mirrors, animated doors, clothing or
articulated poses. Measuring those rendered extremes remains open.
