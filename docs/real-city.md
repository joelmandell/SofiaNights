# The real city

SofiaNights is not a city that looks like Sofia. It is Sofia, at a fixed scale,
with a boundary around every landmark you can walk to.

## The projection

One tile is **25 m**. The board is 96 tiles across, so it covers **2.4 km** of
ground — the whole centre, from NDK to Sofia University, and a little beyond.

Tile `(48, 48)` sits on the City Garden at **42.6930 N, 23.3280 E**. Everything
else follows from that anchor:

```
metres north  = (lat - anchor.lat) * 111320
metres east   = (lon - anchor.lon) * 111320 * cos(anchor.lat)
tile x        = 48 + metres east / 25
tile y        = 48 - metres north / 25
```

`geoToTile()` and `tileToGeo()` in `game/js/geo.js` do this both ways, so a
position from the phone lands on the same tile the renderer draws, and a tap on
the board can be turned back into coordinates.

The real city is bigger than the board. NDK, the cathedral, the Largo, the
university and Borisova gradina all fit; Aleko on Vitosha does not (it is 12 km
away, tile y ≈ −167). Places outside the board still count for missions and
rewards — they are simply not drawn. The board can grow: raise `GRID` and the
districts, and the projection keeps working because it never assumed a size.

## Boundaries

Every place is a circle in real space:

```js
{ id: 'nevsky', lat: 42.69573, lon: 23.33287, r: 110, reward: 320, xp: 30, build: 'nevsky' }
```

`r` is the radius in metres. Standing anywhere inside it counts as being there,
which is what GPS accuracy can actually deliver indoors and on a pavement. The
radii are generous on purpose: 70 m for a church, 110 m for the cathedral and
the university, 260 m for Borisova gradina, 400 m for Aleko.

`placeAt(lat, lon)` returns the closest place whose boundary contains you, or
`null`.

## Missions and rewards

- The **Walk Sofia** panel lists every place, nearest first, with the real
  distance and compass bearing from where you are.
- Arriving inside a boundary pays the place's reward in euro and XP.
- **Four visits a day** per place, **two hours apart**. The ledger lives in
  `localStorage` under `sofia.geo.v1`, keyed by place, and is trimmed to the last
  twelve timestamps.
- The day boundary is local midnight, so the counter resets when the phone's
  calendar day changes.
- While you are standing in a place, **Build it here** raises its landmark on
  the true spot, free. The plot search walks outwards from the real position
  until it finds free ground, because the centre of the map is usually already
  built on.

## Turning it on

Settings → **Real city (GPS)**, or the walking button in the side rail. The
setting is saved with the game (`geoOn` in the save file).

On Android the WebView asks the native shell (`AndroidGeo`) for a fix. The shell
requests updates from `GPS_PROVIDER` every four seconds and `NETWORK_PROVIDER`
every eight, and streams each one into `SofiaGeo.update(lat, lon, acc, ts)`.
In a browser it falls back to `navigator.geolocation.watchPosition`. Nothing is
uploaded: the position is only compared with the numbers in `geo.js`.

## Adding a place

1. Find the real coordinates of the thing.
2. Add an entry to `PLACES` with `lat`, `lon`, a radius, a reward, and the id of
   the building that `buildHere()` should raise (`BUILDINGS` in `data.js`).
3. Run `python3 tools/test-game.py` — it checks the projection round-trips, that
   the anchor is on the centre tile, that boundaries register, and the four-a-day
   and two-hour rules.

## National Palace of Culture trolleybus platform

The covered stop uses [OSM platform 2658199883](https://www.openstreetmap.org/node/2658199883)
and two connected stair routes. The western route follows ways 895640134,
255072164, 895638679, 895638680, 949418113 and 684422183. The eastern
route follows ways 895640136, 297384708, 255072168, 1154112375,
1154112377 and 1154112376. Surface approaches follow ways 684422190,
297384726 and 945227614. Both routes meet at node 6412267499 near the
platform marker. Coordinates in StreetGeometry use the same board
projection as the roads, rounded to .001 tile. Stair geometry, the short
walk to the bus door, vertical depth and travel times are illustrative.

Source © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
The [map extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=23.3183,42.6852,23.3204,42.6866)
was retrieved on 2026-12-12 with SHA-256
`4f2ff493967274cdb902b726856f3f9f0239ceaeef2b9ad9d49268f7e57e2601`.
No map request is made at runtime. The former circular lake terrain mask
covered the platform and both stairways. Removing that synthetic mask
does not change the district progression or the saved road format.
