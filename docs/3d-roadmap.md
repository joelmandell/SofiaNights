# Towards a real 3D Sofia

The city is drawn today by a hand-written isometric renderer: every building is a
canvas sprite painted at build time, depth-sorted by `x + y`, and projected with
`screen = ((x - y) * HW, (x + y) * HH)`. That gives crisp, cheap, battery-friendly
artwork on a phone, and it is why the whole game fits in 12 MB.

It also caps what the city can become. A sprite can only be viewed from one angle,
so the camera can zoom and now tilt, but it can never orbit; a building cannot
cast a shadow on its neighbour; and a street can never be walked down at eye level.

`js/render3d.js` is the way out of that corner, and since 3.1 it is the view the
game opens in. It reads the same `game` object and draws the same city in WebGL
from a perspective camera you can orbit, tap and build in.

## What already works

- Perspective camera with orbit (drag), tilt and zoom (wheel / pinch).
- Buildings extruded from their real footprint (`x`, `y`, `w`, `h`) with a height
  derived from category and level, so a level-5 villa really is taller than a
  level-1 cottage.
- Roads and the pavement ring around them read from `g.road`, which is the real
  OSM network rasterised into one-tile streets, so the layout is both the one the
  simulation uses and the one in Sofia.
- One directional light, lambert shading per face, distance fog, and a **sky pass**
  that turns each pixel into a ray and paints it: the gradient, the sun as a disc
  in its halo, three octaves of value noise for the cloud deck drifting with the
  wind, stars that come out as the night comes on, the moon opposite the sun, and
  a warm band of the city's own light on the low cloud after dark. Dawn, noon,
  dusk and night are all the real thing, from `game.dayTime()`.
- **A graded image.** The scene renders into an offscreen texture; a bright pass
  and a separable blur build the bloom that makes lit windows and gold domes
  glow; the composite applies a shoulder curve so highlights roll off instead of
  clipping, a split tone (warm light, cool shade), saturation, a whisper of grain
  and a vignette. If the frame time stays above 32 ms for four seconds the chain
  turns itself off and the renderer draws straight to the canvas, so the slowest
  phones lose the grade and keep the frames.
- **Contact shadows in the street layer.** Ground tiles beside a wall are darkened
  in two steps and get a penumbra quad along the wall, so a building is planted in
  the street rather than floating above it. The street layer's signature now hashes
  the walls within one tile of the square, which is the one neighbour dependency
  it needs; it costs a hash over the tiles it already walks for the roads.
- **A real shadow map.** The sun renders the city (static mesh and the moving
  street) into a 2048² RGBA target with packed depth, and the main pass samples
  it with a 3×3 PCF kernel. Shadows fall across walls, pavements and roads, and
  cars and people cast them too. Devices without `highp` in the fragment shader
  fall back to the old projected hull.
- **Weather in the air.** Rain and snow are drawn as instanced boxes around the
  camera, falling and drifting; fog tightens and tints for rain, snow and mist;
  storms throw a lightning flash across the sky and the light.
- **Facades, not boxes.** Every building gets a cornice, a band at each floor, a
  door with a step and a lintel, an awning over the shop door, shutters on the
  old houses, balconies with rails on the blocks, a chimney pot, a roof antenna
  and a water tank on legs.
- Window panes punched into every facade and a per-building wall tint.
- The street is alive: pedestrians (shirt and skin colours from the 2D crowd),
  cars in their paint, and the tram come from the live simulation every frame.
  The crowd is **instanced** — one unit box, `ANGLE_instanced_arrays`, an offset,
  a size and a tint per instance — so a full district costs one draw call
  instead of a rebuilt buffer.
- **The 3D city is playable.** Tap the ground to pick a tile; tapping a building
  opens the same sheet the 2D view opens, and in build mode the tile shows a
  green or red frame and the second tap raises the building. The choice of view
  is saved with the game.
- Falls back cleanly: if `getContext('webgl')` returns nothing the button reports
  it and the 2D city is untouched.

## The order of work

1. **Meshes instead of boxes.** Done: houses are built from walls, a gable or hip
   roof, a chimney and a dormer; blocks get a parapet, a dark roof deck, a lift
   box, an antenna and a water tank; the cathedral gets a drum, a gold dome, four
   corner domes and a cross; gardens, lamps, benches and tram stops have their own
   shapes; every facade carries its cornice, bands, door and awning. Done: the
   **all twenty-four landmarks** are real glTF meshes from
   `tools/make-landmarks.py` — lathed onions of 56-64 segments on Nevsky, the
   synagogue's rose window, Banya Bashi's minaret, the NDK's terraced podium and
   colonnade, the theatre's portico, the market hall's glass vault, the ruins
   under their canopy, the lift's braced pylons and cabins, the mast on Kopitoto,
   the lions and eagles on the bridges, the parks with their trees. 51k triangles
   in total, loaded by `js/gltf.js` and fitted to their plot; each type is fetched
   the first time you build one. Round things everywhere else are lathed too and
   smooth-shaded, so a tower is a cylinder and not a decagon. Still open: a mesh
   budget per district, and LODs for the far squares.
2. **A shared camera.** The 3D camera has orbit, tilt, zoom and a
   `groundAt(px, py)` that turns a tap into a tile. Done: `focusCity()` frames
   what you have actually built (median centre, 15-85% box, 96-tile cap) so
   opening 3D or tapping ◎ lands on the city on a phone as well as on a desktop,
   and zoom is clamped to 10-96 for the buttons, the wheel and the pinch alike.
   Still open: one gesture set for both renderers and one set of culling bounds.
3. **Lighting that matches the sky.** Done: sun direction, colour and ambient
   come from `game.dayTime()` and `nightFactor()`; the sky is a shader fed from
   the same clock; the sun renders a 2048² shadow map with a 3×3 PCF whose result
   is put through a curve so the edge is a penumbra rather than a staircase;
   weather fills the air and the fog; storms flash. Done: the grade — bloom,
   shoulder, split tone — in a composite pass, with a fallback.
   Done: **screen-space ambient occlusion**. The scene target carries a real
   depth texture (`WEBGL_depth_texture`), a quarter-resolution pass asks eight
   taps per pixel how much of the hemisphere the neighbours block, a separable
   blur hides the taps, and the composite multiplies it in. The normal is
   rebuilt from two more depth reads rather than from `dFdx`: mediump noise in
   the derivatives turned the whole frame black on the first attempt. Devices
   without the extension, or without a depth texture that samples, skip the
   pass and keep the grade; `Sofia3D.ssao` turns it off for an A/B look.
   Still open: soft shadows from a real area light, and occlusion that knows
   about screen-space silhouettes.
4. **A city that keeps growing.** Placing a house used to redraw every house.
   Done: each building's vertices are cached, only new or changed buildings are
   drawn again, and the mesh is uploaded through a reused `Float32Array`.
   Done: the static mesh is **chunked** — 24×24-tile squares, each with a
   street layer (roads, kerbs, markings, fields) and a city layer (buildings and
   the trees between them). A placement hashes the squares, rebuilds the one it
   stands on and leaves the rest on the GPU; an idle rebuild is a 0.2 ms hash of
   sixteen numbers. Squares are also culled by distance at draw time, and the
   shadow pass only draws the squares the sun can reach. Still open: an
   adaptive chunk size for a board far larger than the 96×96 of today.
5. **Population and traffic in 3D.** Done: people, cars and the tram come from
   the live simulation, the crowd is instanced, and the figures have legs, arms,
   hair, bags and umbrellas that swing with the step. Done: **wheels that
   turn** — each wheel carries a hub marker that orbits the axle, driven by the
   distance the car has actually driven (the renderer keeps the spin in a
   `WeakMap` beside the simulation, never in it). Still open: culling so a very
   full district does not draw every walker.
5. **Pick a path and commit.** Done: 3D is the view the game opens in, the 2D
   isometric city is the fallback and the alternate view, and the choice is
   saved with the save file.

6. **A city you can see the edges of.** Done: the tram lines are the real
   Sofia ones, but each is cut at the edge of the board the player has
   unlocked, so a car never runs out over the empty land; the rails, the
   catenary, the platforms and the stops are cut with them. Done: the real
   network is drawn in 3D; the old 2D boulevard tram is retired, because the
   gameplay grid now follows the real streets. Done: the crossroads at the
   middle of the board carries the same four signals the 2D board hangs on its
   corners, and no other junction does, sized to the street instead of to the
   camera. Done: a car is only drawn where the line runs over a street, and
   the street through the same crossroads carries a line of its own, so the
   two meet at the junction instead of the network stopping at one road.
   Done: the rows of hazy blocks outside the board sit far enough out and low
   enough to read as a horizon rather than as buildings somebody forgot to
   paint in the 2D view.

7. **People you can tell apart.** Done: one body for every walker, near or
   far - tapered limbs, a chest narrower than the shoulders, a head with a
   face, and clothes that answer the weather: a coat, a scarf, a beanie and a
   cap when it is cold, bare arms and a dress when it is warm. Still open:
   faces that read at a distance, and a crowd that walks around each other
   instead of through.

## What not to do

- Do not fork the simulation. Both renderers must read the same `game` state; the
  moment the 3D view has its own copy of the city, the two will disagree and the
  bugs will be impossible to reason about.
- Do not load the whole city into one buffer on every change, and do not make a
  square's signature depend on its neighbours beyond the one tile the contact
  shadows need: a wider halo made every house on a border repaint the square
  next to it, and that is why the street signature hashes walls, not buildings.
- Do not let the two views drift: every new building shape must be added to
  `render3d.js` as well as to the sprite painter.
