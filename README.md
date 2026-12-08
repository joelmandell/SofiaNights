<div align="center">

<img src="docs/icon.png" width="128" alt="SofiaNights icon">

# SofiaNights

**A cosy isometric city-builder set in Sofia, Bulgaria — after sunset.**

*Version 2.0 — turn-based play and a rival city racing you for the map.*

Build the Largo, raise panel blocks in Mladost, plant rose gardens in Vitosha,
and keep expanding until your Sofia is bigger than the real one.

[**Download the APK**](../../releases/latest) · [Game source](game/index.html) · [How to build](docs/BUILDING.md)

</div>

---

## What is this?

`SofiaNights` is a complete, offline-first, single-file-ish HTML5 game wrapped in a
tiny Android WebView shell. It plays like *Township* with a *Civilization* rhythm: build,
then **end the turn** to let the city work — builders finish, taxes land, and
**Plovdiv**, your rival city, expands its own territory across the map. Every
building, street and quest is rooted in Sofia: banitsa bakeries, tram stops, rose
oil distilleries, the yellow paving stones of the Largo, and 24 hand-drawn landmarks.

The city starts as a 16×16 block of Sredets and grows district by district to a
96×96 metropolitan area — roughly three times the size of the real city centre.

<div align="center">
<img src="docs/screenshots/01-hero.png" width="260" alt="Sofia at dusk">
<img src="docs/screenshots/02-city.png" width="260" alt="City with HUD">
<img src="docs/screenshots/03-night.png" width="260" alt="Night in Sofia">
</div>

## Features

- **The city is 3D, and it is the game** — SofiaNights opens in a real perspective
  city you can orbit, tilt and zoom. The sun renders a shadow map, so buildings
  throw their shadows across the street and across each other's walls; the sky is
  repainted from the game clock every frame; rain, snow and fog fill the air and
  storms flash. Tap a building to open it, tap the ground to build, and the
  isometric view is still there behind the layers button if you want it.
- **A street with weight** — walkers have legs, arms, hair, bags and umbrellas in
  the rain; cars have glass, wheels, headlights and a pool of light on the tarmac
  after dark; the tram has a lit window band and a pantograph. The crowd is drawn
  with instancing, so a full district is one draw call.
- **The real city, to scale** — the board is pinned to Sofia: one tile is 25 m and
  the map is 96 tiles across, 2.4 km of real ground. Every landmark keeps its true
  latitude, longitude and boundary, so the cathedral sits 700 m east of the City
  Garden here exactly as it does outside. Switch on **Real city (GPS)** in Settings
  and your position walks the camera through the same map.
- **Real streets you can build between** — the buildable grid is the real OSM
  network: `SOFIA_ROADS` is rasterised into one-tile streets (Bresenham, so a
  diagonal stays one tile wide), and the plots between them are the real Sofia
  blocks. Buildings, trees and props never stand on a street; an old save is
  lifted onto the real plots when it loads.
- **Walk to a place, and it is yours** — stand inside a landmark's real boundary and
  the city pays you: 200–900 euro and XP per visit, four visits a day per place with
  at least two hours between them. While you are there, one tap raises that landmark
  on its true spot in your city, free, even on land the district has not unlocked.
- **Live Sofia weather** — the sky is the real one. Temperature, condition and
  wind come from Open-Meteo for 42.70°N 23.32°E, refreshed every three hours and
  shown in the top-right corner: snow falls when it snows in Sofia, storms bring
  lightning and thunder. No connection? The city falls back to its own weather.
- **The tramway of Sofia, running where it runs** — sixteen real lines with
  their real numbers, names and rails, projected onto the board from the city's
  own GTFS feed: line 10 to Vitosha, 12 and 13 to the station, 20 and 22 out to
  Geo Milev. Trams run both ways down every street, pull into platforms with a
  shelter, a bench and a blue sign, and carry their number on the front and both
  sides. With a connection the game reads the operator's live vehicle feed and
  drives the real trams where they really are; without one it runs its own
  timetable. Traffic lights cycle at the crossroads, zebra crossings hold the
  queue, and cars wait at the stop line for green.
- **A radio that reads the sky** — seven real recordings under CC0, CC BY and
  public domain, crossfaded with no gaps and picked by tags. It is cheerful at
  every hour on purpose: a Balkan dance and a Smetana polka for a clear day,
  tambura and fiddle for snow, lo-fi beats at night, and no drones anywhere —
  the gloomy pads that shipped in 3.0 are gone. Each track is normalised to one
  loudness, starts at a random point so a repeat is never obvious, and the whole
  set is credited in-game under Settings → Music.
  City and tram ambience hum underneath, plus synthesised rain and wind that
  follow the weather.
- **A city that queues** — residents pick the shop on their own corner and line
  up at the window: banitsa bakeries, kiosks, the grocery, the café, the
  pharmacy. The line shuffles forward as each customer is served, bends around
  the corner when it gets long, and never stands in the road. Buildings without
  a service window (the library, the theatre, the metro) take people in through
  the door and let them out again a few seconds later.
- **Tourists with cameras** — about one resident in five is a visitor. They walk
  to a landmark, raise a camera, and the flash goes off.
- **Nobody is run over** — pedestrians look before they step and wait at the
  kerb; drivers brake for anyone in the carriageway and wait until the road is
  clear. Cars that have stopped are treated as safe to walk past, so a crossing
  can never deadlock.
- **Traffic that keeps moving** — cars hold their distance instead of driving
  through each other, people cross in small groups and hurry over the tarmac,
  nobody idles in a lane or on the rails, and a tram blocked by a straggler
  nudges them off the track rather than waiting for ever.
- **People have shoulders** — nobody walks through anybody. Walkers slow down for
  the person in front, step aside for someone coming the other way, and shoulders
  are solid: a crowd squeezes past, it never merges. Shoppers hold their place in
  the line, and a long queue gets its own slot each, so a busy bakery door never
  turns into a pile of people standing in the same square metre.
- **Snow that stays** — below freezing the city keeps a white coat: snow on the
  ground, on every roof and awning, a dusting on the tarmac. It is not the
  falling that paints it, it is the temperature.
- **Turn-based play** — one tap on *End turn* advances the whole city: construction
  completes, taxes accrue on every home, production finishes, weather turns,
  population grows, and the rival city makes its move. A turn report tells you what
  happened, and the End turn button badges every plot that is ready to collect.
- **A rival city: Plovdiv** — starts in the south-east corner, grows its prestige
  every turn, claims free land, and raises its own red-flagged blocks. It never
  takes land inside your districts, but when your city expands over its territory
  the plots are *contested*: tap one and buy it out, or build around it. First to
  **700 prestige** wins the race; losing costs you nothing but pride.
- **Prestige race** — your prestige comes from landmarks, population, level and rose
  oil. The rival chip in the HUD shows Plovdiv's score at all times, and the panel
  shows both progress bars and jumps the camera to their city.
- **75 buildings in 7 categories** — homes, production, services, parks, streets,
  landmarks and decoration, all with three upgrade levels.
- **Collect all** — one button sweeps every ready house and workshop, with a 10%
  bonus once five or more are waiting.
- **Prices in euro** — Sofia switched currency in 2026, so the treasury, taxes and
  every price tag are in €.
- **Smooth camera** — pinch zooms exactly under your fingers, double-tap zooms in
  and out, and the view can never drift off the island.
- **Tilt the view** — the ⇅ button cycles three camera angles, and a two-finger
  vertical drag tips the world between a low street-level look and a flatter,
  more map-like one. The middle of the screen stays put while it moves.
- **The 3D city** — SofiaNights opens in a WebGL perspective view of the same
  city, and you can orbit it, tilt it, zoom it and build in it. Houses get gable
  and hip roofs with chimneys, dormers and balconies; panel blocks get flat roofs
  with a parapet and a lift box. Streets have raised kerbs, lane markings, zebra
  crossings and tram rails, trees have trunks and leafy crowns, and every building
  throws a shadow away from the sun.
- **Landmarks that are modelled, not stacked** — all twenty-four landmarks are
  real glTF meshes (`game/assets/models/*.glb`, built by `tools/make-landmarks.py`):
  Alexander Nevsky with its lathed onion domes of 56–64 segments and gold-framed
  arches, the Synagogue's rose window and towers, Banya Bashi's dome and minaret,
  the NDK's terraced podium and colonnade, the National Theatre's portico, the
  Central Market Hall's glass barrel vault, the Roman ruins under their canopy,
  the Vitosha lift with its braced pylons and cabins, Kopitoto's red-and-white
  mast, the bridges with their lions and eagles. The meshes run from 640 to
  27,000 triangles — the domes are lathed at 1.75× the segments of the first
  pass, so their silhouettes curve instead of stepping — and each one is
  uploaded once, the first time that landmark is raised. Each is fetched the first time
  you build that landmark, so a player who never raises a cathedral never
  downloads one, and it swaps in over the placeholder without a hitch.
- **A camera that stays in the city** — the ◎ button (and opening 3D) frames the
  middle of what you have built, measured on the 15–85% box so one villa on the
  far edge cannot drag the view off into the fog, and the distance is capped at
  96 tiles where the haze is still readable. A metropolis that no longer fits the
  screen is looked at from inside it, not from orbit.
- **A city that scales** — the static mesh is cut into 24×24-tile squares with a
  street layer and a city layer each, so placing a house rebuilds and re-uploads
  one square instead of the whole map, and squares behind the camera are never
  drawn. An idle rebuild costs a hash of sixteen numbers. A square more than 46
  tiles from the eye also drops its fine parts — balcony rails, shutters,
  chimneys, aerials, water tanks, church corner domes, columns — and gets them
  back when you walk towards it, one square at a time.
- **Light that follows the clock** — the 3D sun rises, crosses the sky and sets
  with the game's own day. At dusk the light turns orange, the sky darkens, and
  the windows come on one by one: a different handful in every building, warm
  amber, the way a real street lights up. Street lamps lay cones of light on the
  pavement too, and after dark the city's own glow sits on the cloud base.
- **A sky, not a backdrop** — the sky is a shader that turns each pixel into a
  ray: a gradient from horizon to zenith, the sun as a disc inside its halo, a
  cloud deck of three octaves of value noise drifting with the wind, stars on a
  sparse grid that come out as the night comes on, the moon opposite the sun,
  and Vitosha on the southern horizon in two hazy ridges with snow on the tops.
- **A graded picture** — the scene is drawn into an offscreen texture and then
  composited: a bright pass and a separable blur feed a bloom that makes lit
  windows and gold domes glow, a shoulder curve rolls off the highlights instead
  of clipping them, a split tone warms the light and cools the shade, and a
  little grain and vignette finish it. A quarter-resolution ambient-occlusion
  pass reads the depth buffer and darkens the corners: under the eaves, between
  the towers of a cathedral, where a wall meets the pavement. If a phone cannot
  keep 30 fps the offscreen chain switches itself off and the game draws
  straight to the canvas.
- **Buildings that sit on the earth** — every wall darkens the ground beside it
  in two steps, so a building is planted in the street rather than floating a
  centimetre above it, and the shadow map throws a softened penumbra rather than
  a staircase. See the roadmap in `docs/3d-roadmap.md`.
- **Clear building rules** — while you place a building the edge of your city is
  drawn as a golden line, and a blocked spot tells you exactly why: closed land,
  water, something already standing there, or a landmark Sofia only has one of.
- **24 Sofia landmarks**, each with its own artwork, prestige bonus and codex entry:
  Alexander Nevsky Cathedral, NDK, the National Theatre, the Largo, Serdica,
  Banya Bashi Mosque, the Synagogue, Vitosha cable car, Lions' Bridge and more.
- **11 districts** from Sredets (16×16) to *Sofia Metropolitan* (96×96), each with a
  permanent perk — cheaper construction, faster production, more housing, rose bonuses.
- **Live trams** — the Sofia network, on its own rails, with the operator's live
  positions when there is a connection (`AndroidTrams` in the APK).
- **Living city** — trams run along the boulevards, three-dimensional cars with
  cabins, glass and wheels drive the streets, pedestrians in nine shirt colours
  walk with a proper gait, smoke rises from chimneys, street lamps pool warm light,
  and the sky cycles through dawn, golden hour, night and rain.
- **Economy loop** — taxes from homes, timed production, road bonuses, coverage from
  services and culture, happiness that feeds back into income.
- **18 quests**, a 24-entry landmark codex, and XP levels that unlock new buildings.
- **Bulgarian and English** — switch languages any time from the menu.
- **Offline and autosaving** — progress is written to `localStorage`; the city waits
  exactly where you left it, turn included.
- **Touch-first** — drag to pan, pinch to zoom, tap to build, long-press for details.
  Hardware back button closes panels before leaving the game.

## Screenshots

| Build menu | Landmark sheet | Districts | Codex |
| --- | --- | --- | --- |
| <img src="docs/screenshots/05-build.png" width="200"> | <img src="docs/screenshots/04-landmark.png" width="200"> | <img src="docs/screenshots/06-districts.png" width="200"> | <img src="docs/screenshots/08-codex.png" width="200"> |

| Quests | Welcome | Landmark gallery |
| --- | --- | --- |
| <img src="docs/screenshots/09-quests.png" width="200"> | <img src="docs/screenshots/07-welcome.png" width="200"> | <img src="docs/screenshots/10-landmarks.png" width="200"> |

| Rival city: Plovdiv | Race for prestige |
| --- | --- |
| <img src="docs/screenshots/11-rival.png" width="240"> | <img src="docs/screenshots/12-race.png" width="240"> |

| Low camera tilt | 3D preview (beta) |
| --- | --- |
| <img src="docs/screenshots/18-tilt.png" width="240"> | <img src="docs/screenshots/19-3d.png" width="240"> |

| A crowded pavement |
| --- |
| <img src="docs/screenshots/20-crowd.png" width="260"> |

| 3D at noon | 3D at night | Landmarks in 3D |
| --- | --- | --- |
| <img src="docs/screenshots/19-3d.png" width="220"> | <img src="docs/screenshots/21-3d-night.png" width="220"> | <img src="docs/screenshots/22-3d-landmarks.png" width="220"> |

| The 3D city, at noon | Dusk |
| --- | --- |
| <img src="docs/screenshots/26-3d-day.png" width="220"> | <img src="docs/screenshots/27-3d-dusk.png" width="220"> |

| Night | Rain |
| --- | --- |
| <img src="docs/screenshots/28-3d-night.png" width="220"> | <img src="docs/screenshots/29-3d-rain.png" width="220"> |

| Snow | Alexander Nevsky, up close |
| --- | --- |
| <img src="docs/screenshots/30-3d-snow.png" width="220"> | <img src="docs/screenshots/31-3d-nevsky.png" width="220"> |

| The tramway, on the rails it really runs on |
| --- |
| <img src="docs/screenshots/33-3d-trams.png" width="480"> |

| The horizon, Vitosha behind the roofs |
| --- |
| <img src="docs/screenshots/32-3d-horizon.png" width="480"> |

| Walk the real city | The same walk on the board |
| --- | --- |
| <img src="docs/screenshots/23-walk.png" width="220"> | <img src="docs/screenshots/24-walk-map.png" width="220"> |

| Night street, detailed walkers and traffic |
| --- |
| <img src="docs/screenshots/25-3d-street.png" width="260"> |

## Install the APK

1. Download the newest `SofiaNights-x.y.z.apk` from the [latest release](../../releases/latest).
2. On Android, allow installing from this source when prompted (the APK is signed
   with a self-signed key, so Play Protect may ask for confirmation).
3. Open **SofiaNights**. Android 6.0 (API 23) or newer is required.

The APK is ~15 MB and contains the whole game. It asks for two permissions:
`INTERNET`, only to read the current Sofia weather through a native bridge pinned to
`api.open-meteo.com`, and `ACCESS_FINE_LOCATION`, only while **Real city (GPS)** is
switched on. Your position is read on the phone and never leaves it — the game only
compares it with the boundaries stored in `game/js/geo.js`. With location off, or
without a connection, everything still works: the city uses its own sky and you can
play without walking anywhere.

## Play without installing

The game is plain HTML/CSS/JS with no server-side code. Clone the repository and
serve the folder (opening the file directly also works in Chrome and Firefox,
but a local server is closer to the Android build):

```bash
python3 -m http.server 8000 --directory game
# then open http://localhost:8000
```

## Build

Everything is reproducible from the command line — no Gradle, no Android Studio.

```bash
# 1. Android SDK command-line tools with build-tools 35.0.0 and platform android-35
export ANDROID_HOME=/path/to/android-sdk
bash tools/build-apk.sh          # -> dist/SofiaNights-1.0.0.apk (signed)
```

The script stages `game/` into the APK assets, compiles resources with `aapt2`,
compiles `MainActivity`, dexes with `d8`, zipaligns and signs with the bundled
keystore (`android/keystore/sofianights.jks`, password `sofianights`).

See [docs/BUILDING.md](docs/BUILDING.md) for the full toolchain notes, the
project layout and the verification steps.

### Verify

```bash
python3 tools/test-game.py     # 190 headless gameplay assertions
python3 tools/capture.py       # regenerate docs/screenshots from the real game
```

Both need `pip install playwright && playwright install chromium`.

## Project layout

```
game/                 the whole game (no build step, no dependencies)
  index.html          markup, HUD, dock, sheets
  css/style.css       design tokens, layout, modal styling
  js/
    util.js           math, RNG, storage, formatting
    i18n.js           Bulgarian / English strings
    data.js           75 buildings, 11 districts, 18 quests
    art.js            isometric drawing primitives (Pen)
    sprites.js        procedural building sprites + thumbnail cache
    landmarks.js      24 landmark drawings
    render3d.js       the 3D city: WebGL, shadows, weather, the crowd
    world.js          grid, placement, economy, save/load
    render.js         camera, ground, objects, weather, day/night
    audio.js          WebAudio ambience and UI sounds
    ui.js             HUD, build menu, sheets, modals, input
    main.js           bootstrap and Android bridge
  assets/fonts/       Nunito (latin + cyrillic subsets)
  assets/sprites/     baked walkers and vehicles, 8 bearings each
android/              manifest, WebView activity, resources, icons, keystore
tools/                build-apk.sh, capture.py, test-game.py, icon.svg
  peds/               the Blender bake for the crowd sprite sheets
  cars/               the Blender bake for the traffic and the tram
docs/                 screenshots and build notes
dist/                 built APK (git-ignored)
```

## How the art works

There are no image assets for the city. Every building is drawn at runtime with
Canvas2D using an isometric helper (`Pen`) that projects grid coordinates into
screen space: `(x - y) * 32, (x + y) * 16 - z`. Sprites are rendered once into
offscreen canvases and cached per `type|size|level|night`, so the per-frame cost is
just `drawImage`. Night variants light individual windows with a shadow blur, and
the renderer lowers its own resolution if a device cannot hold 42 fps.

The crowd in the 3D view is the one part that is not drawn by code: six figures
are modelled, dressed and walked in Blender with the MakeHuman/MPFB toolkit, posed
through a walk cycle, and rendered from eight angles through the same orthographic
eye the game looks through. `tools/peds/` holds that pipeline and
`game/assets/sprites/ped*.png` the sheets it bakes — 8 directions × 8 frames per
figure, tinted to the hour and grounded with a soft shadow at runtime. Two of
the six are dressed for the cold — a coat, a scarf and a beanie — and the game
puts them on the street when the weather service reports eight degrees or less,
or when it snows.

The traffic is baked the same way. `tools/cars/` models a saloon, a hatchback, a
van, a yellow Sofia taxi, a patrol car, a box lorry and a tram in Blender, lays
the white bodies out for a paint colour the game divides in at runtime, and
renders each from eight bearings into `game/assets/sprites/veh_*.png`. The taxi,
the patrol car and the coach carry their livery in the bake and are drawn as
they came; the rest are tinted to the paint the traffic model picked, so the
fleet keeps the colours it always had but now has bumpers, raked screens,
mirrors and wheels standing proud of the sill.

The cars and buses are one fleet in both views. `Drivers` keeps 16 cars on the
OpenStreetMap network and 16 coaches on the bus lines; the board and the 3D city
read the same objects through `Drivers.place()` and `Drivers.placeBus()`, so a
car at a junction on the board is at that junction in 3D. The 3D coaches are
built in code (there is no bus bake) with a green band and a lit window strip,
pull into the kerb at a stop, and stand while the walkers there board.
Roundabouts are one-way rings: a car circles in the direction the way was drawn
and gives way at the entry line to anyone already on it.

## The real streets

The board is not a blank field. `tools/make-roads.py` reads the OpenStreetMap
extract of Bulgaria, keeps every street inside the 2.4 km the board covers and
writes `game/js/roads.js`: 2,299 ways with their class, their lane count,
whether they are one way and whether they are a roundabout, plus the 77 bus and
trolleybus lines with their numbers and 67 stops. The same file feeds the board
and the 3D city. The gameplay grid keeps the boulevards, the pedestrian streets
and the long residential through-streets; the short lanes and service alleys
stay decorative ribbons, so the blocks between the buildable streets are wide
enough to hold a building. On the board the streets fade under the city as the
player builds over them. Both views draw the real OSM ways as ribbons, so a
street is continuous and the tile grid is only the placement rule, not a row
of grey diamonds. A new city opens on a seeded neighbourhood: homes and shops
line the real streets around a garden, a plaza and a park, and the rest of the
map is open land rather than a forest of scattered trees. A golden **Build
here** pin marks a free one-tile plot beside the street; tap it to start your
first house. Every named OSM street is on the map and buildable; service and unnamed ways are drawn as paths.

    curl -L -o /tmp/bg.osm.pbf https://download.geofabrik.de/europe/bulgaria-latest.osm.pbf
    python3 tools/make-roads.py /tmp/bg.osm.pbf game/js/roads.js

Data © OpenStreetMap contributors, ODbL.

## Landmarks included

National Library · Alexander Nevsky Cathedral · National Palace of Culture ·
Ivan Vazov National Theatre · Central Market Hall · Banya Bashi Mosque ·
Sofia Synagogue · Statue of Saint Sofia · The Largo · Sofia University ·
Ancient Serdica · Sveta Nedelya Church · Boyana Church · Kopitoto TV Tower ·
Vitosha Cable Car · Borisova Garden · Central Mineral Baths · Lions' Bridge ·
Eagles' Bridge · Women's Market · Royal Palace · National Assembly · Sofia Zoo ·
Vitosha Nature Park

All artwork is a stylised interpretation, drawn from scratch — no photos, no
trademarked logos, no assets from other games.

## License

[MIT](LICENSE). The game is a fan-made tribute; landmark names are used
descriptively.
