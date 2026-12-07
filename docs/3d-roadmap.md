# Towards a real 3D Sofia

The city is drawn today by a hand-written isometric renderer: every building is a
canvas sprite painted at build time, depth-sorted by `x + y`, and projected with
`screen = ((x - y) * HW, (x + y) * HH)`. That gives crisp, cheap, battery-friendly
artwork on a phone, and it is why the whole game fits in 12 MB.

It also caps what the city can become. A sprite can only be viewed from one angle,
so the camera can zoom and now tilt, but it can never orbit; a building cannot
cast a shadow on its neighbour; and a street can never be walked down at eye level.

`js/render3d.js` is the first step out of that corner. It reads the same `game`
object and draws the same city in WebGL from a perspective camera you can orbit.
Right now each building is an extruded box with a pitched roof — enough to prove
the data pipeline, the camera, the lighting and the depth buffer, and enough to
look at Sofia from an angle the 2D renderer cannot show.

## What already works

- Perspective camera with orbit (drag), tilt and zoom (wheel / pinch).
- Buildings extruded from their real footprint (`x`, `y`, `w`, `h`) with a height
  derived from category and level, so a level-5 villa really is taller than a
  level-1 cottage.
- Roads and the pavement ring around them read from `g.road`, so the street layout
  is the one the simulation uses, not a copy.
- One directional light, lambert shading per face, distance fog, and a CSS sky
  gradient behind an alpha-cleared canvas.
- Window panes punched into every facade, per-building wall tint, and a soft
  shadow thrown on the ground in the sun's direction, so the boxes read as
  houses rather than as blocks.
- The street is alive: pedestrians (shirt and skin colours from the 2D crowd),
  cars in their paint, and the tram are rebuilt into a dynamic vertex buffer
  every frame from the live simulation. Nothing is copied, nothing is guessed.
- Falls back cleanly: if `getContext('webgl')` returns nothing the button reports
  it and the 2D city is untouched.

## The order of work

1. **Meshes instead of boxes.** Started in 2.7: houses are built from walls, a
   gable or hip roof, a chimney and a dormer; blocks get a parapet, a dark roof
   deck and a lift box; the cathedral gets a drum, a gold dome, four corner domes
   and a cross; gardens, lamps, benches and tram stops have their own shapes.
   Still open: the NDK's slabs, the parliament's columns at full size, glTF
   models for the landmark set, and a mesh budget per district.
2. **A shared camera.** The renderer and the game both need one camera model:
   position, yaw, pitch, zoom, and a `worldToScreen` / `screenToWorld` pair. The
   tilt added in 2.5 is the first half of that; the 3D camera is the second.
   Unifying them means one set of gestures and one set of culling bounds.
3. **Lighting that matches the sky.** Done in 2.7 for the sun: direction, colour,
   ambient, fog and the lit windows all come from `game.dayTime()` and
   `nightFactor()`, so the 3D city has dawn, noon, dusk and night. Still open:
   weather (rain, snow on roofs, storm light) and real shadow maps instead of the
   projected hull, which cannot fall across a neighbour's wall.
4. **Population and traffic in 3D.** Done in 2.6 as boxes: people, cars and the
   tram are drawn from the live simulation each frame. What is left is quality and
   cost — instanced meshes instead of a rebuilt buffer, real figures with legs and
   coats instead of boxes, wheels that turn, and culling so a full district does
   not push the whole crowd through the GPU.
5. **Pick a path and commit.** Either the 2D renderer becomes a fallback for weak
   devices and 3D becomes the default, or 3D stays a showcase mode. Deciding early
   stops the two from drifting apart.

## What not to do

- Do not fork the simulation. Both renderers must read the same `game` state; the
  moment the 3D view has its own copy of the city, the two will disagree and the
  bugs will be impossible to reason about.
- Do not load the whole city into one buffer on every change. The current
  `build()` is a prototype shortcut; it needs chunking before districts reach
  96×96.
- Do not ship the prototype as the default view until it holds 60 fps on a
  mid-range phone with a full district on screen.
