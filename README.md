<div align="center">

<img src="docs/icon.png" width="128" alt="SofiaNights icon">

# SofiaNights

**Build, explore and experience a living 3D Sofia, Bulgaria.**

**Development snapshot: 3.30.0 · Phase 3 — Living Traffic**

[Releases](../../releases) · [Play locally](#play-in-a-browser) · [Build](#build-and-test) · [Phase 3 tracker](../../issues/11)

</div>

<!-- gameplay-showcase:start -->
## Gameplay video

[![Watch the Phase 3 gameplay showcase](docs/gameplay/poster.png)](docs/gameplay/phase3.mp4)

[Watch or download the MP4](docs/gameplay/phase3.mp4). Actual offline Chromium gameplay from the Phase 3 branch; scripted camera and walking inputs, no audio. Not an Android performance benchmark.
<!-- gameplay-showcase:end -->

## About

SofiaNights combines a turn-based city builder with a real-world-inspired urban simulation. Build neighbourhoods, manage production and taxes, unlock Sofia landmarks, compete with Plovdiv for prestige, or leave the overhead camera and explore the streets at pedestrian level.

The game uses a geographically anchored central Sofia map, OpenStreetMap road geometry, public transport data, changing weather and a shared city state across isometric and perspective views. It is offline-first: live services enhance the simulation when available rather than being required to play.

## Current development status

Development continues directly on `main`. [HANDOFF27.md](HANDOFF27.md) lists the remaining Phase 3–6 work, evidence and checkout instructions. The current source includes changes made after Beta 32.

| Milestone | Status |
| --- | --- |
| Phase 1 — shared engine and save safety | Foundation for subsequent phases |
| Phase 2 — advanced 3D assets and animation | Released as [v3.27.0](../../releases/tag/v3.27.0) |
| Phase 3 — living traffic | In progress on `main` |
| Current branch version | 3.30.0 (Android versionCode 88) |

3.30.0 is an owner-requested interim Android release target, not final Phase 3 acceptance. See the [release notes](docs/releases/v3.30.0.md), [engineering results](docs/phase-3-results.md) and [issue #11](../../issues/11) for evidence and outstanding work. The version in source does not by itself establish that a signed APK has been published.

## What you can experience

- **City building:** turn-based construction, production, taxes, upgrades, quests, districts, landmarks and the Plovdiv prestige race.
- **Exploration:** perspective 3D, isometric overview and first-person walking through the same city; optional real-world GPS missions and Android step integration.
- **Living streets:** cars, commercial and service vehicles, pedestrians, queues, buses, trolleybuses and trams; traffic lights, crossings, roundabouts and stop interactions.
- **Public transport:** simulated services and optional live observations, with route-aware playback and fallback work underway. Live availability and estimated arrival information depend on data quality.
- **Visual atmosphere:** day/night lighting, shadows, illuminated windows, rain, fog, snow accumulation, seasonal clothing and detailed landmark meshes.
- **3D actors:** imported GLB models and animation, with Blender-based asset generation and review. The released Phase 2 inventory contained 36 pedestrian and 40 vehicle assets; see the [inventory evidence](docs/phase-2-results.md).
- **Local play:** autosaving, English/Bulgarian interface, touch controls and portrait/landscape Android support.

### Views from development

| Street-level exploration | Public transport |
| --- | --- |
| <img src="docs/visual/street-cars/first-person.jpg" width="420" alt="First-person street view"> | <img src="docs/visual/rides/tram.jpg" width="420" alt="Tram ride development view"> |
| <img src="docs/visual/people/street.jpg" width="420" alt="Pedestrian models on the street"> | <img src="docs/visual/traffic/dondukov-trolley9.jpg" width="420" alt="Trolleybus traffic development view"> |

| Buildings and lighting | Winter |
| --- | --- |
| <img src="docs/visual/buildings/night.png" width="420" alt="Night-time buildings"> | <img src="docs/visual/snow/winter.jpg" width="420" alt="Winter scene"> |

These are checked-in development captures, not a guarantee of the appearance or performance of every release/device.

## Living traffic: Phase 3

The current engineering focus is credible, continuous vehicle movement on the shared road and rail network, rather than decorative traffic independently animated by each camera.

Work includes directed road topology, class-specific turning clearance, junction reservations, queue spacing, roundabout yielding, pedestrian crossing protection, bus stops and boarding, live/simulated fleet reconciliation, conservative ETA estimates, seeded demand, parking and traffic diagnostics.

```mermaid
flowchart TD
    O[Bundled OSM roads and transit geometry] --> N[Road and rail network]
    D[Seeded traffic demand] --> S[Traffic and transit simulation]
    N --> S
    L[Optional live transit observations] --> P[Matching and playback]
    P --> S
    S --> V[Shared vehicle and pedestrian state]
    V --> A[Isometric view]
    V --> B[Perspective and first-person views]
    V --> U[Transport UI and diagnostics]
```

This is a conceptual overview of the intended shared-state architecture, not a claim that every Phase 3 acceptance criterion is already satisfied.

### Known limitations

- Beta 30 reports improved clearance at monitored collision hotspots, but other sampled physical overlaps and prolonged congestion remain.
- The two reported 480-second calendar replays (seeds 42 and 8099) had no overlaps at seven monitored hotspot cells; total sampled overlaps were 267, down from 316 in comparable preceding runs. This is not proof of collision-free traffic.
- Additional stress seeds, full Phase 3 regression and Android installation/upgrade, visual and performance verification remain outstanding in the beta notes.
- Mapped geometry and simulated traffic rules are not a complete representation of real-world restrictions. Live transit estimates are not guaranteed arrival times.
- Future exploration, citizen routines, transport management and expanded networks are tracked separately; see the [development issues](../../issues).

## Play

### Android

Download an available signed APK from [GitHub Releases](../../releases). Android 6.0 (API 23) or newer is required. Install from a trusted source and retain the existing signing identity for upgrades. Do not uninstall or clear app data merely to install an update.

The Android host uses a hardware-accelerated WebView. The manifest declares internet access, fine/coarse location and activity recognition; GPS and step features depend on device capabilities and permission choices. Live weather and transit require connectivity; the core game and fallback simulation work offline.

### Play in a browser

```bash
git clone https://github.com/joelmandell/SofiaNights.git
cd SofiaNights
git switch main
python3 -m http.server 8000 --directory game
```

Open http://localhost:8000. Native Android integrations are not available in a normal browser.

### Desktop

The repository includes an Electron ZIP packaging pipeline for Linux x64, Windows x64, macOS arm64 and macOS x64. Extract the entire archive and follow its launch instructions. Desktop, browser and Android save profiles are separate. Desktop packages have platform-specific signing and sandbox limitations; see [desktop documentation](docs/desktop.md).

## Build and test

The game uses HTML, CSS and JavaScript with Canvas2D/WebGL rendering. Android packaging uses the SDK command-line tools, not Gradle.

```bash
export ANDROID_HOME=/path/to/android-sdk
bash tools/build-apk.sh
```

Use JDK 17 or 21, Android platform 35 and build-tools 35.0.0. The output version follows the source version metadata. See [build documentation](docs/BUILDING.md) for toolchain details (some historical examples there predate this beta).

Desktop packaging from a committed revision:

```bash
python3 tools/desktop/build.py linux-x64
```

Local quality checks (Node.js 22, Python 3.12 recommended to match CI):

```bash
bash tools/run-js-contracts.sh
node tools/phase2-inventory.js
node tools/audit-traffic-network.js
python3 -m pip install playwright==1.51.0 pillow==11.1.0
python3 -m playwright install chromium
python3 tools/test-game.py
python3 tools/test-visual.py
```

These are entry points, not the complete release gate. See the [quality workflow](.github/workflows/quality.yml), [APK release workflow](.github/workflows/apk-release.yml) and [desktop workflow](.github/workflows/desktop-build.yml). Keep browser, emulator, physical-device and Blender evidence distinct.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `game/index.html`, `game/css/` | Game shell and interface |
| `game/js/` | World state, economy, geography, simulation, rendering, UI and bridges |
| `game/assets/` | Models, sprites, fonts and audio |
| `android/` | Native Android host, manifest and packaging resources |
| `tools/` | Asset generation, Blender tooling, diagnostics, tests and packaging |
| `tools/desktop/` | Desktop runtime packaging and verification |
| `docs/` | Architecture, phase reports, release notes and visual evidence |
| `.github/workflows/` | Quality and distribution automation |

## Documentation

- [Living Sofia progress ledger](docs/living-sofia-progress.md)
- [Phase 2 results](docs/phase-2-results.md)
- [Phase 3 results](docs/phase-3-results.md)
- [Phase 3 acceptance criteria](../../issues/11)
- [Real-city projection and GPS missions](docs/real-city.md)
- [Boarding safety limitations](docs/boarding-safety-limitations.md)
- [Crossing crowd limitations](docs/crossing-crowd-limitations.md)
- [Desktop packaging](docs/desktop.md)
- [Release notes for 3.30.0](docs/releases/v3.30.0.md)
- [Release notes for 3.29.0](docs/releases/v3.29.0.md)
- [Release notes for beta 32](docs/releases/v3.28.0-beta.32.md)

## Data and license

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Weather is supplied by Open-Meteo when available. Public transit data and live observations are used for simulation, not real-world navigation or safety decisions. Individual asset and music credits retain their respective licenses; see source manifests and in-game credits.

Project license: [MIT](LICENSE). SofiaNights is an independent tribute to Sofia, not an official municipal or transport application.
