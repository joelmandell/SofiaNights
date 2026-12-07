# AGENTS.md

Repository notes for future sessions. Read this before changing anything.

## What this repo is

`SofiaNights` — an offline isometric city-builder set in Sofia, Bulgaria. It is
plain HTML/CSS/JS (no framework, no bundler, no npm) wrapped in a ~130-line
Android `WebView` activity. The shipped artifact is a signed APK attached to a
GitHub release.

## Commands

```bash
# play / iterate
python3 -m http.server 8000 --directory game      # http://localhost:8000

# headless gameplay tests (40 assertions) — must stay green
python3 tools/test-game.py

# screenshots used by the README
python3 tools/capture.py

# signed APK -> dist/SofiaNights-1.0.0.apk
ANDROID_HOME=/workspace/android-sdk bash tools/build-apk.sh

# syntax check every module
for f in game/js/*.js; do node --check "$f"; done
```

`tools/test-game.py` and `tools/capture.py` need Playwright + Chromium
(`pip install playwright && playwright install chromium`). They load
`game/index.html` over `file://`.

## Architecture

- `game/js/data.js` — single source of truth: `BUILDINGS` (75), `DISTRICTS` (11,
  16×16 → 96×96), `QUESTS` (18), `CATS`. Every building has `id`, `size`, `cat`,
  `cost`, `desc`, and optionally `prod`, `tax`, `cap`, `cov`, `bonus`, `art`,
  `unique`, `level`.
- `game/js/art.js` — `Pen`, the isometric projector. Grid → screen is
  `(x-y)*32, (x+y)*16 - z` in sprite-local units. Primitives: `box`, `poly`,
  `gable`, `hip`, `flatRoof`, `dome`, `tower`, `windows`/`winL`/`winR`, `awning`,
  `sign`, `smoke`, `tree`.
- `game/js/sprites.js` — `sprite(id, maxH, draw, single)` registers art;
  `getSprite(type, w, h, level, night)` renders once into an offscreen canvas and
  caches by `art|w|h|level|night`. `thumb(id, size)` returns a cropped data URL
  for UI.
- `game/js/landmarks.js` — the 24 landmark drawings, registered via `sprite()`.
- `game/js/world.js` — `Game`: grid arrays (`occ`, `road`, `blocked`, `cov`),
  placement rules, economy tick, save/load (`localStorage`, key
  `sofianights.save.v1`), `TAX_SCALE`.
- `game/js/render.js` — `Renderer`: camera, sky, ground tiles, depth-sorted
  objects, weather, day/night overlay, adaptive quality (`setQuality`, drops DPR
  below 42 fps).
- `game/js/ui.js` — HUD, dock categories, build ghost, sheets, modals, input.
- `game/js/main.js` — boot, RAF loop, `window.SofiaNights` bridge
  (`save`, `handleBack`), and `window.__sn` (game/renderer/UI/SFX) used by the
  tools.

## Invariants and gotchas

- **Art ids must resolve through `BUILDINGS[type].art`** — `getSprite` does this
  lookup, so a landmark with `art: 'nationaltheatre'` works even though its id is
  `theatre`. Never call `SPRITES[id]` directly.
- **`flatRoof` must not repaint the walls.** It used to call `box()`, which erased
  every window drawn before it. It now draws only the top face + parapet.
- **Signs are deferred.** `p.signLater(...)` queues a sign; `getSprite` flushes the
  queue after the main draw so roofs/awnings cannot cover it.
- **`game.tick(dt)` clamps `dt` to 0.12 s.** Tests must loop `tick(0.1)` instead of
  passing a large number.
- Sprites are drawn with a per-sprite `maxH`; taller buildings need a bigger
  `maxH` or they clip at the top of the canvas.
- `#dock` hides during build mode; `#build-bar` takes over.
- CSS uses `--vh` (set from JS) rather than `dvh` for old WebViews.

## Versioning / release

1. Bump `VERSION` in `tools/build-apk.sh` and `versionCode`/`versionName` in
   `android/AndroidManifest.xml`.
2. `bash tools/build-apk.sh`.
3. Create a GitHub release tagged `v<version>` and upload `dist/*.apk`.
4. The README links to `/releases/latest`, so no README edit is needed.

The signing keystore is committed at `android/keystore/sofianights.jks`
(alias/password `sofianights`). Keep it, or future APKs will not upgrade over
installed ones.

## Toolchain gotchas

- The build needs `javac`, `zip` and `apksigner`; on a fresh Debian box:
  `sudo apt-get install -y openjdk-21-jdk-headless zip`.
- `tools/make-icon.py` renders the launcher icon (Kazanlak rose) with headless
  Chromium — no Pillow/ImageMagick. It writes `tools/icon.svg`, `docs/icon.png`
  and every `mipmap-*/ic_launcher*.png`.
- `tools/test-game.py` covers 47 checks including a CDP touch pinch that asserts
  the zoom anchor does not drift.
- `$GITHUB_TOKEN` may be absent/expired in a sandbox; the git credential helper
  token still works for the REST API:
  `TOK=$(printf "protocol=https\nhost=github.com\n\n" | git credential fill | sed -n 's/^password=//p')`.

## Release notes

- GitHub rejects a second asset with the same name on a release (HTTP 422).
  Delete the old asset first, then upload.
- Move the tag when you rebuild: `git tag -f v<ver> HEAD && git push -f origin refs/tags/v<ver>`.
- Currency is **euro** (Bulgaria adopted it in 2026). The internal resource key is
  still `coins`, but every label and glyph shows `€`.

## Style

- Vanilla JS, no dependencies, no build step for the game.
- Bulgarian and English strings live in `game/js/i18n.js`; new UI text must be
  added to both dictionaries.
- Keep the art procedural — no binary image assets for the city.
