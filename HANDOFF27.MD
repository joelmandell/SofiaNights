# SofiaNights 4.0 · HANDOFF27

**Current roadmap (owner-approved 27 December 2026):** [docs/roadmap-current.md](docs/roadmap-current.md) is authoritative. Complete and verify [Phase 3 · #11](https://github.com/joelmandell/SofiaNights/issues/11), including [official live surface transit · #25](https://github.com/joelmandell/SofiaNights/issues/25), and release the verified Phase 3 boundary before starting [Phase 4 · Atlas #5](https://github.com/joelmandell/SofiaNights/issues/5). Walk Sofia (#12), Atmosphere (#13) and Citizens (#14) then become Phases 5, 6 and 7 respectively; Phases 8–20 retain their order. Historical phase names, paths and snapshots below are preserved for evidence, not current scheduling. All work remains on `main`; no Atlas implementation until both Phase 3 gates are satisfied.

**Current work:** The owner resumed the 41 original traffic items on `main` and prioritized real, official reported vehicles across all supported routes, without simulated additions in live mode. Keep the issue snapshot and progress notes in sync with verified results.

**Latest verified checkpoint (27 December, 23:22 UTC): 36 of the requested 41 checks complete, 121 checked / 5 open in issue #11.** Owner-requested interim signed Android **[3.30.0 APK](https://github.com/joelmandell/SofiaNights/releases/download/v3.30.0/SofiaNights-3.30.0.apk)** is published, exact source `e18679c4ab731f1dac66342dfa75bc6fef17dd0d`, versionCode 88, SHA-256 `83cb122737cb4921362d687242f43162ae7e43244bdf2fe0314afccd8b7d8aa9`. All eleven [signed release jobs](https://github.com/joelmandell/SofiaNights/actions/runs/52183842498) and four [quality jobs](https://github.com/joelmandell/SofiaNights/actions/runs/52183842497) passed; tag, pinned signer, published checksum/source metadata agree ([evidence](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8133284407)). Official-only live fleet is the default, with separate explicit offline simulation. Do not redispatch, overwrite or modify v3.29.0 or v3.30.0. This interim release is not final Phase 3 sign-off or actual handset confirmation. L281, L356, L466, L467 and L468 remain open: the broader Rakovski candidate was rejected on real downstream Nansen road/coach starvation ([paired evidence](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8131896525), [diagnostic](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8133317746)); independent observed arrival ground truth and final exact integrated gates remain outstanding. Prior verified interim 3.29.0 and b708129 regression evidence remain documented below.

[Checkout](#resume) · [Priorities](#priorities) · [Traffic](#traffic) · [Walking](#walking) · [Environment](#environment) · [Citizens](#citizens) · [Verification](#verification) · [Release](#release) · [Issue snapshot](#issues) · [Resume prompt](#prompt)

Offline task lists for [#11](#issue11), [#12](#issue12), [#13](#issue13) and [#14](#issue14) follow the implementation guide.

<a id="resume"></a>

## 1. Start here on the other machine

**Work directly on `main`.** On 26 December 2026 the owner requested a single development branch. Use `main` for all future work, commits, pushes and release candidates. This supersedes earlier per-phase branch instructions. Only Phase 3 is active.

[Merge 83e26c6](https://github.com/joelmandell/SofiaNights/commit/83e26c68c0a26a423b2a50836194541f53d9df3b) brought [f8d8353](https://github.com/joelmandell/SofiaNights/commit/f8d835327e76859ee22a1b1d5ef6857639c1ea69) into `main` with the complete history and identical file tree. It includes the [game checkpoint](https://github.com/joelmandell/SofiaNights/commit/edc135583c73f680605240525801770dacb4b541), [original handoff and evidence](https://github.com/joelmandell/SofiaNights/commit/2b8a1bbfe20d32bcab5494d6510f4e7c93880bf5) and reviewed GitHub checklists. The game checkpoint is 39 commits ahead of the Beta 32 source. Phase 3–6 acceptance and stable releases remain pending.

| Reference | What it contains |
|---|---|
| [Main](https://github.com/joelmandell/SofiaNights/tree/main) | Fetch the current tip. The last game changes at consolidation were `edc1355`. [1a93d20](https://github.com/joelmandell/SofiaNights/commit/1a93d2038e81f3576d325a7a784287a6d5ddaaed) updated the release and recording workflows. |
| [Last stable release · v3.27.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.27.0) | `7a05e0a0ef2d2d9bbe8824f92ffbfe9c1602eae3`, versionCode 54. Phase 2 released. [Evidence](docs/phase-2-results.md). |
| [Latest interim signed Android · v3.30.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.30.0) | `e18679c4ab731f1dac66342dfa75bc6fef17dd0d`, versionCode 88. [Verified release evidence](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8133284407); not final Phase 3. |
| [Interim signed Android · v3.29.0](https://github.com/joelmandell/SofiaNights/releases/tag/v3.29.0) | `bd7d7d29f8a0d8ae7dd29215843de67c091763ee`, versionCode 87. [Verified release evidence](docs/qa/phase3-main/android-3.29.0-verification.md); not final Phase 3. |
| [Latest published beta](https://github.com/joelmandell/SofiaNights/releases/tag/v3.28.0-beta.32) | `93ffb32f8d1715d54e5eee69597b333841fc51c9`, versionCode 86. Existing signed [APK](https://github.com/joelmandell/SofiaNights/releases/download/v3.28.0-beta.32/SofiaNights-3.28.0-beta.32.apk), checksum, source and four desktop ZIP/checksum pairs. |
| [Traffic diagnosis](docs/qa/handoff27/traffic-baseline.json) | Starter city on `f8398446bbc1266c4c863a5a4d5cc646eb470649`. **Pre-fix evidence** for the three latest replays. The later deck, northbound turn, bus and exterior changes have only focused evidence. |
| [Master handover](docs/living-sofia-master-handover.md) · [master prompt](docs/living-sofia-master-prompt.txt) | Read both in full along with [AGENTS.md](AGENTS.md). Follow later owner directions in this document where they supersede the original workflow. |
| [Persistent ledger](docs/living-sofia-progress.md) · [Traffic history](docs/phase-3-results.md) | Read the final dated entries first. Search for a road ID, route, ticket, commit or fixture before changing routing. The old audit includes experiments that were rejected. |

### Get the right tree without disturbing existing work

For a **fresh clone**, use Bash or Git Bash. For an **existing checkout**, skip the first two commands, inspect `git status` first and preserve any local edits or commits. If `main` has diverged, compare both histories before reconciling. Never reset a colleague’s work or force push.

```bash
git clone --branch main https://github.com/joelmandell/SofiaNights.git
cd SofiaNights
git status --short --branch
git fetch --prune origin --tags
git switch main
git pull --ff-only origin main
git log -8 --oneline
git merge-base --is-ancestor edc135583c73f680605240525801770dacb4b541 HEAD
git merge-base --is-ancestor 83e26c68c0a26a423b2a50836194541f53d9df3b HEAD
git rev-parse HEAD origin/main
git diff --stat v3.28.0-beta.32..HEAD
tail -n 160 docs/living-sofia-progress.md
gh auth status
gh run list --branch main --limit 10
gh release list --limit 10
gh pr list --base main
for i in 11 12 13 14
do
  gh issue view "$i" --repo joelmandell/SofiaNights --comments
done
```

When work resumes, review `git diff` and stage only the intended paths. Commit on `main`, run `git fetch origin`, confirm `git merge-base --is-ancestor origin/main HEAD` succeeds, then `git push origin main`. Verify the pushed SHA with `git ls-remote origin refs/heads/main`. A divergent tip requires reconciliation and affected checks before pushing. If repository rules change, respect them.

**Branch cleanup.** GitHub now has only `main`. Both the former `phase3/living-traffic` tip `f8d8353` and the snow fix `fbe2bc8` are in its history. The unrelated agent configuration had two unique commits. Its [archive tag](https://github.com/joelmandell/SofiaNights/tree/archive/feature/codex-auto-agents) keeps them available without applying them to `main`. Inspect with `git show archive/feature/codex-auto-agents`. Six unpublished local traffic trials and one obsolete Phase 2 tracking tip remain recoverable on the original machine with `git for-each-ref refs/archive/handoff27/`. They are outside the shipping tree. Older mentions of phase branches in the ledger, reports and issue text record historical work.

**Integration checks.** Inspect the [quality run for 1a93d20](https://github.com/joelmandell/SofiaNights/actions/runs/52015865954) when resuming. The [APK workflow](https://github.com/joelmandell/SofiaNights/actions/runs/52015865937) found the existing Beta 32 version and skipped signing. The merge did not release a new version. `git show edc1355:game/js/drivers.js` retrieves the paused source without altering the checkout.

**Portable inputs.** Code, generated maps, test fixtures and the evidence linked here travel with Git. The original workstation had ignored `dist/` output, Python environments, SDK installations, temporary OSM extracts, screenshots and browser profiles. Recreate these locally when required. An unrelated untracked `tools/patch-dondukov-merge.js` was left untouched on the original machine. It is an old one-shot edit script, already reflected in branch code. Do not run it or expect it in a fresh clone. Never copy a player save or private credentials into documentation, CI artifacts or a new checkout.

### Current owner instructions

- Focus on the open Phase 3 checklist only. Keep the other phases here for future reference.
- Implement the outstanding features first. During development use only essential diagnostics and narrow checks that decide a fix. Batch the complete suite once the implementation is ready and verify each immutable release candidate. A failing check remains a blocker for that candidate.
- The owner explicitly allowed **browser visual review instead of starting the Android emulator**. The emulator rows in the issue snapshot below remain historical requests. Mark them waived for the current work. Do not report emulator installation, device performance, native calibration or hardware QA without that evidence. Android packaging, signing and compatibility still matter.
- Preserve the existing Canvas fallback. The owner allowed dropping 2D if it saved work. Current game, tests and fallback still rely on it. Both WebGL views and Canvas read one city. Avoid a second simulation loop.
- `main` already contains slices of **all four phases**. Keep those changes together. For stable releases follow phase order, declare any later work already present and prepare distinct verified milestones. A beta does not close an epic. Do not re-publish Beta 32.
- One active editor per shared region. `drivers.js`, `render.js`, `render3d.js` and `ui.js` have many interdependent helpers. Coordinate parallel edits on `main` and inspect the combined diff. Do not start a parallel release against a moving SHA.

### Toolchain

Hosted gates use Node 22, Python 3.12, Playwright 1.51.0, Pillow 11.1.0, Java 17 and Android SDK platform 35 with build-tools 35.0.0. The paused shell reported Node 22.23.1, Python 3.14.8 and Blender 5.2.2 LTS. Prefer CI versions for reproducing failures. Vanilla classic scripts load in [game/index.html](game/index.html). No npm app build is needed.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install playwright==1.51.0 pillow==11.1.0
python -m playwright install chromium
mkdir -p dist/handoff27
python -m http.server 8080 --bind 127.0.0.1 --directory game
```

On Linux use Playwright’s `install --with-deps chromium` where system libraries are missing. Windows PowerShell activation is `.\.venv\Scripts\Activate.ps1`. Browse to `http://127.0.0.1:8080/` in a clean QA profile. Saves are origin-specific. Browser, Electron and Android each have separate storage. Use fixtures or copies under an isolated origin. Never clear a real installation. Set `ANDROID_HOME` to the installed SDK for APK checks. Use [desktop.md](docs/desktop.md) for native packaging. The bundled snapshots are sufficient for ordinary play and regression work.

<a id="priorities"></a>

## 2. What is actually left

GitHub issue bodies and comments were read on 26 December 2026. All four issues were open. The table counts the Markdown boxes in the issue bodies, including acceptance, QA and nested follow-ups. **Counts are not completion percentages.** After the handoff the owner asked for a checklist review. We checked 89 additional items against the pushed source and existing evidence. The appendix mirrors all **207 checked and 235 open** tasks. An implementation check does not imply the complete phase passed verification or shipped.

| Epic | Checked | Unchecked | Next decision |
|---|---:|---:|---|
| [#11 Living traffic](https://github.com/joelmandell/SofiaNights/issues/11) | 120 | 6 | Bound queue waits and recovery, obtain independent arrival records and run integrated regression and release checks. |
| [#12 Walk Sofia](https://github.com/joelmandell/SofiaNights/issues/12) | 30 | 62 | Finish the connected navigation and interaction audit, movement and sensor lifecycle, and a complete actual walk and ride. |
| [#13 Sofia atmosphere](https://github.com/joelmandell/SofiaNights/issues/13) | 27 | 78 | Verify the existing weather and lighting system, complete resource accounting and fallback, and check season, snow, signage and accessibility across views. |
| [#14 Citizens](https://github.com/joelmandell/SofiaNights/issues/14) | 30 | 89 | Complete ownership, group, crowd, routing and service lifecycles at scale. Prove a whole day, an end-to-end commute and a safe save upgrade. |

Latest progress comments at handoff were [#11 through 31fbda3](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8100659408) and [#12 through 22541e8](https://github.com/joelmandell/SofiaNights/issues/12#issuecomment-8100630907). Issues 13 and 14 had no comments. The owner requested a follow-up checklist sync during the pause. The issue bodies now link to this handoff. A [subsequent Phase 3 comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8105136892) covers the first 15 items after work resumed. Reconcile only fully satisfied rows with fresh evidence, preserving existing checks and comments. Keep mixed implementation and device requirements open with a note explaining waiver or pending proof. The issue descriptions include proposed class names, tests, budgets and future projects. Prefer an equivalent implemented contract and document differences. Do not expand Phases 7–11 into release dependencies.

### What changed in the issue review

The four issue bodies were reread after editing. The new checks use the source checkpoint `edc1355` and prior verification notes. The older checks are retained as recorded, including test runs on older commits. That review preceded the merge to `main`. It involved no gameplay changes, new test run, build or release. A checked test-writing task means the fixture exists. Consult the ledger for the revision on which it ran.

| Issue and newly checked body lines | Evidence for the checks | Keep open on resume |
|---|---|---|
| #11 · 277, 278, 282 | [Drivers](game/js/drivers.js) uses mapped or inferred controllers, shared `phase`, stop lines, wait age, right-hand priority and actor ID ties. [Traffic](tools/test-traffic.js), [junction strips](tools/test-junction-strips.js), [exit](tools/test-junction-exit.js) and [roundabout](tools/test-roundabout-entry.js) fixtures exercise admission and release. | Citywide contact, exit storage and queue recovery still need the multi-seed replays below. |
| #11 · 306, 337, 338, 340, 343, 350 | [Bus identities](tools/test-bus-identities.js), [tram order](tools/test-tram-stop-order.js), [live adapter](game/js/live.js), [payload limits](tools/test-live-limits.js), [service matching](tools/test-live-same-service.js), [continuity](tools/test-live-continuity.js), [trip labels](tools/test-transit-eta-ui.js) and [December observations](docs/phase-3-results.md). Replacement requires one aligned counterpart. Unpaired positions face occupancy checks. The GTFS feed is treated as partial. | OSM departures have no verified GTFS trip crosswalk. Keep testing ambiguous short displacements, stale handoff, timetable display, revision-aware caching and arrival accuracy. |
| #11 · 464 | [Demand and parking](tools/test-traffic.js) and [driver profiles](tools/test-driver-profiles.js) cover the rush-hour target, measured queues and throughput, curb reservations, blocked merge and departure. | Further optional vehicle classes and broader pickup coverage are deferred. The full-day parking and congestion stress task remains open. |
| #12 · 133, 269–270, 296, 298–299, 301–302, 333, 336–337, 371, 374–375 | [Walk controller](game/js/walk.js), [step accounting](game/js/steps.js), [session UI](game/js/ui.js), [movement](tools/test-walk.js), [heading packets](tools/test-walk-heading-packets.js), [desktop arrows](tools/test-desktop-arrows.py) and [pedestrian clearance](tools/test-walk-pedestrian-clearance.js). | Recheck lost capture and keyboard focus, swept corner and vehicle motion, crossing phases, session stress and real hardware calibration. |
| #12 · 426, 430, 432, 434, 486–487, 493, 495 | [Shared camera and route adapter](game/js/render3d.js), [route instructions](tools/test-walk-directions.js), [local postcards](tools/test-walk-postcard-visual.py) and [spatial audio](game/js/street-audio.js). The walking menu supports manual controls, sensitivity, reduced motion and left-handed layout. | Check route continuity and unreachable doors, sign visibility, line of sight, independent sound controls and the complete walkthrough. |
| #13 · 205–206, 208, 214–218, 220, 265, 356, 358–359, 642, 751 | [Game environment](game/js/world.js), [weather adapter](game/js/weather.js), [season](tools/test-weather-season.js), [requests](tools/test-weather-request.js), [weather panel](tools/test-weather-panel.py), [lighting](tools/test-lighting.js) and material response in `render3d.js`. | Review thaw and missing depth when an observation reports snow above freezing, the provider and native origin audit, and mixed condition changes. |
| #13 · 402–404, 407–408, 414–416, 419, 421, 463, 482 | [Weather motion and quality](game/js/render3d.js), [reduced flashes](tools/test-reduced-flash.js), [seasonal assets](game/js/environmentassets.js), [canopy bounds](tools/test-seasonal-canopy.js) and [seasonal views](tools/test-seasonal-vegetation-visual.py). | Check shadow fallback uniforms, tier cooldown, resource accounting, thumbnail season keys and visual stability across views. |
| #14 · 254, 267, 272, 277, 282, 284–285, 334, 371, 488, 490, 746, 748 | [Main loop](game/js/main.js), [roster and schedules](game/js/citizens.js), [walking path cache](game/js/render.js), [mixed shop queue](tools/test-citizen-shop-line.js), [fixture harness](tools/citizen-fixture-harness.js) and [clock and economy](tools/test-citizen-clock-trial.js). | Verify party separation, group and visitor departure, equal-wait boarding order, crowd stress and deterministic ownership across frame rates. |
| #14 · 401, 403, 406–409, 411 | [Simulated bus journeys](tools/test-citizen-bus-journey.js) and [tram journeys](tools/test-citizen-tram-journey.js) cover stop access, seat availability, boarding, manifest identity and safe alighting. | Verify disrupted journeys, transfers and all modes in the full city. Ambient riders outside resident plans still need the broader #11 boarding audit. |
| #14 · 523, 525, 527–530, 557, 562, 569, 572 | [Save upgrade](tools/test-citizen-save-upgrade.js), [resident guide](tools/test-resident-guide-visual.py), `render.js` actor seeds and `render3d.js` doorway motion. Restored riders return to a validated surface on foot. | Verify visitor persistence, older timer migration, seasonal face continuity, visible-actor selection and full-day observations. |

### Highest priority for Phase 3

1. Use the newest checkpoint in section 3 and the live issue mirror. The earlier encounters are historical reproductions. Check the current sweeps before changing Pirotska, Veslets or Botev.
2. Resolve remaining car and coach conflict families and stuck queues with real steering and reservations. Recheck the upstream queue when changing an exit. Preserve throughput and verify that the same vehicle actually leaves.
3. Verify the remaining fleet motion, performance and visual gates, and obtain independently confirmed daytime arrivals. Keep implementation work on the other phases paused.
4. Bring both workflows up to date at the proper version cut. Run the combined checks in section 7, record evidence, then publish only verified phase milestones. Keep the ledger current.

<a id="traffic"></a>

## 3. Phase 3 · traffic repair instructions

### Read the evidence before making a change

[traffic-baseline.json](docs/qa/handoff27/traffic-baseline.json) contains the actual replay metrics, per-kind motion extremes and flags, road and rail hold episodes, plus the first two-actor record, last timestamp and sample count for each contiguous physical encounter. These are simulated vehicles. No provider locations or private data were captured. Each run covered 480 seconds, 9,600 snapshots, calendar on, starter fixture, 50 ms samples. The standalone harness excludes the full browser outskirts and live provider. It cannot certify frame rate or real schedule accuracy.

| Seed | Car–car | Car–bus | Bus–bus | Car–tram | Total physical samples | Distinct episodes | Road buses held ≥60 s | Rail episodes logged | Car translation / yaw flags |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 34 | 3 | 0 | 76 | 113 | 7 | 10 | 12 | 8 / 0 |
| 1 | 77 | 33 | 0 | 0 | 110 | 12 | 8 | 10 | 10 / 0 |
| 42 | 40 | 24 | 14 | 424 | 502 | 16 | 8 | 13 | 13 / 2 |

A sustained overlap contributes many samples. Seed 42’s longest observed physical car–tram overlap lasted 12.30 seconds. All three reported zero car/bus off-road samples and zero translation/yaw flags for buses, trolleybuses and trams. The car flags, collisions and queues still matter. The following was done **after** the replay snapshot.

| Commit | Files and exact change | Coverage and next action |
|---|---|---|
| `1fb9de9` | `drivers.js`, `vehicleParcelClear`, `seamClear`, `beginCoachTurn`. A terrain water cell at (67,50) also carries continuous mapped pavement. Allow the road deck for a coach only when its sampled corners qualify. Preserve buildings, open water and parking rules. | Full starter terrain and an occupied tile in `test-coach-boulevard-turn.js` passed. Recheck 5/84/94/183 near (68.07,50.55). Line 183 previously waited 235.6 s from t=64.4 and blocked 2, 8, 94, 1, 5 and 6 upstream. Seed 0 also had a separate 604/213 hold near (80,60). |
| `117e527` | `drivers.js`, `botevNorthTurn`, `offsetTurnSpan`, `tramMergeBusy` and `tramCrossingRoom`. A .48-tile curve carries all three lanes into the same northbound strip. Test actual departing tram sweeps and protect a committed turn. | `test-botev-north-turn.js` exercised six body classes and TM33. Recheck TM32 as well, red-to-green, following cab, blocked downstream and neighbouring lane. Confirm no excessive rail holds or added contacts. |
| `117e527` | `drivers.js`, `busJunctionEvents`, coach following and approach reservations. Extended the tail clearance near (24.46,91.02), revised line 7/604 sweep protection, converging queue checks and Levski bend. | Agent reproduced 16 contacts in 24 isolated pairs before the change, zero after. `test-bus-return-sweep.js`, `test-bus-turn-clearance.js`, `test-levski-line7-turn.js` passed in isolation. Recheck the three seed 42 bus pairs in traffic. |
| `390bfdb` and `edc1355` | `main.js` schedules bundled traffic after the first paint. `outer-transit.js` shares `prepare`/`attach` with `render3d.js`. `outer-streets.js` caches road tangents for up to 4,096 local cells. `outer-traffic.js` optimizes segment hints, scratch samples, signal cursor and nearby buckets. | The browser loaded 4,125 cars. The last car optimization was added after the visual pass. One 270-step Node differential against the prior car implementation matched all 4,125 IDs, poses, speeds, distances, braking and waits. Local warm means were 7.01 ms before, 4.45 ms after. No phone timing claim. See follow-up below. |

### Latest isolated Nansen queue correction (27 December 2026)

- L281: the Bulgaria/Nansen short-link staging gate now covers compact cars as well as trailers. [Paired replay and focused regression evidence](docs/qa/phase3-main/nansen-bulgaria-queue.md) shows a genuine 118.60-second hold in a 120-second baseline scenario reduced to 8.35 seconds, 72 passing focused combinations and zero physical overlaps in two paired 360-second calendar runs. Other worst road/rail holds remain open. No checklist row is closed.

### Phase 3 work since the single-branch merge

- **Scope** — The owner resumed the 41 open traffic items on `main` at `000e756`. Phase 3 remains in development. [Interim Android source](https://github.com/joelmandell/SofiaNights/commit/d8e3082) uses 3.29.0 (87). Its [workflow failed](https://github.com/joelmandell/SofiaNights/actions/runs/52016996383) on the crossing regression before the repair.
- **New baseline** — Ran `node tools/replay-traffic.js 480 SEED --calendar --summary --sample-steps=1 --contacts=all` for seeds 0, 1 and 42 before new edits. Physical car/car, car/bus and car/tram sample counts were 97/12/512, 76/25/80 and 0/46/265 respectively. All other physical pair totals were zero. There were 9,600 snapshots per seed. The older evidence below still provides exact reproduction poses for related traffic configurations.
- **Five live-feed items checked** — [feaa22c](https://github.com/joelmandell/SofiaNights/commit/feaa22c) resolved L341, L347–349 and L351. See `game/js/live.js` and `tools/test-live-track-boundaries.js`. All 25 live Node fixtures passed. In a separate five-poll overnight provider audit, 16 observations were in the board. No independently confirmed arrivals were available. Keep L356 open.
- **CI regression** — [9e74012](https://github.com/joelmandell/SofiaNights/commit/9e74012) addresses the [missing interior crossing](https://github.com/joelmandell/SofiaNights/actions/runs/52015865954/job/160828647435). `drivers.js` checks the actual waiting space on clipped edges and excludes illegal reverse approaches. Both `node tools/test-interior-crossings.js` (29) and `node tools/test-through-crossings.js` (49) passed locally.
- **Rejected trial** — Extra collision guards eliminated sampled overlaps in all three starter replays but caused some queues to stall for almost 480 s. Keep measuring distance and queue duration alongside contacts. The phase is still open.

### Phase 3 checkpoint through `c7622f8`

GitHub #11 was read back with 15 of the original 41 items completed and 26 left. [Test results](docs/phase-3-results.md#second-checkpoint-on-main--trips-boarding-motion-and-telemetry) include exact sample counts. The current task list is [below](#issue11).

- L265, L352–353 and L463 passed. `fbea118` keeps trip, lane and connector IDs consistent in `drivers.js`. `9a6eda3` reports ETA confidence, delayed service, observation age and the limits of line counts. No precise timetable or verified stop arrivals are bundled.
- L309–310 and L313–314 passed. `708c1bc` and `eaf3730` update [passenger state and transfers](docs/phase-3-passengers.md). Keep the [N1 alighting scene](docs/qa/phase3-main/n1/03-alighted.png) clear of traffic. Multi-bus approach and alignment are a separate L308 task.
- L406 passed in `f86f7c6`. Run `node tools/test-traffic-day.js` for accelerated weekday and weekend demand, queue release, replan, boundary retirement and repeated parking. L415 passed in `99d1336`. See `trafficDiagnostics`, `recordPoseDiagnostics`, the bilingual UI and `tools/test-transit-diagnostics.js`.
- Check L266–271 with the new curves in `drivers.js` (`d03d5a1`, `4ad16c2`, `c7622f8`). `node tools/test-short-turn-motion.js` passed 108,243 samples, including both return directions and roundabouts. Recheck all seeds and wait durations before closing the wider requirements.

### Phase 3 checkpoint through `f48d01c`

GitHub [#11](https://github.com/joelmandell/SofiaNights/issues/11) read back with 105 checked and 21 open. This completes 20 of the original 41. [Progress comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8105136892) records the first 15. Use [the exact checklist](#issue11) for current status.

- L308 passed in `a475762`. See `platformApproaches`, `blockedBayShift`, `updateBuses` in `game/js/drivers.js` and `tools/test-bus-berth.js`. Three trolleybus lines share one berth in the same order with both array orders. The road and lateral rail checks cover 7,749 poses at 265 stops. The boarding and network-wide traffic tests remain independent.
- L268 passed in `9b0648e`. `followingLimit` and `roadSpeed` use the previous completed substep, a reaction interval and optional explicit speed metadata. Keep hard movement clamps. The same change limits the long curves to swept approaches, correcting the two-van regression at Dondukov from the [failed manual build](https://github.com/joelmandell/SofiaNights/actions/runs/52019624979). See `tools/test-road-following.js`, `tools/test-boulevard-clearance.js` and `tools/test-short-turn-motion.js`.
- L413 passed in `f48d01c`. `game/js/actorassets.js` now enforces a single 24 MiB decoded pool and two outstanding loads across both registries. `tools/test-shared-actor-budget.js` checks real GLBs, eviction, cancellation and reset. The peak was 25,151,442 bytes. The vehicle and GPU pose budgets remain unchanged.
- L460 and L462 passed. `tools/test-traffic-network-audit.js` retained repeatable IDs across 1,369 nodes, 1,766 edges, 100 bus runs, 16 rail runs and 67 controllers. It still reports 14 directed continuity gaps including 8 source gaps. Keep L307 open. `tools/test-save.js` preserved production and backups. `main.js` and `render.js` own the sole road and rail updates. The live fixtures cover partial fallback, stale and uncertain status, mode-specific handoff and empty data. Independent arrival validation is still missing.
- **In progress** — Blocking on footprint overlap alone creates long queues. The next run must track both throughput and contacts. Repeat `node tools/test-junction-exit.js` for the N3/N2 chain at (27.81,27.07) and `node tools/test-traffic.js` for boarding. Do not mark the acceptance or release rows until the failures are resolved.

### Phase 3 checkpoint through `c1a36f7` · 27 December 2026

**22 of the original 41 are checked.** [Issue #11](https://github.com/joelmandell/SofiaNights/issues/11) read back with 107 checked, 19 open. Continue on `main` with Phase 3 only. The older tables below are the original baseline. Reproduce before reapplying a suggested fix.

- L280 in `1014ee5` shares signal-aware crossing intent and occupied crossings between `render.js` and `drivers.js`. `node tools/test-crossing-intent.js` exercises 384 directional samples, red/amber rejection and a walker still crossing after a reset. The fairness fixture cleared 32 walkers. `node tools/test-occupied-return.js` checks a real passing car, a trolleybus holding for it and subsequent return service.
- L411 in `eca39e1` pins shared actor poses through view changes. The [four Chromium captures](docs/qa/phase3-main/pose-views/) matched 135 road and 32 rail actors per capture with zero pose mismatches or page errors. The same bus retained its platform, distance and heading. See `tools/test-traffic-poses.js` and the live, boarding and ride tests. Browser evidence uses SwiftShader.
- `704ab5e` extends the compact connectors to eight more approaches. `node tools/test-short-turn-motion.js` covered 129,276 samples and 129 heading wraps. The first 75-second N2/N3 case now clears with both cars retained. `7f47564` covers the Pirotska cab change and the N2 setback. `a2125fb` keeps the Levski and TM32 approaches outside the trailer sweep. `node tools/test-road-rail-clearance.js` passed 32,942 checks. `c1a36f7` corrects the Botev stop line and following clearance. `node tools/test-botev-median-queue.js` passed 7,152 swept poses and all four actors cleared in 14.45 seconds.
- **Open** — [Paired peak-hour results](docs/qa/phase3-main/rush-hour.json) cover 7,200 samples in each of two cities on two revisions. At seed 42 the starter/dense road contact totals dropped from 406/461 to 0/0. Rail overlaps persisted at 358 samples per city. Car travel fell from 16,962/16,782 to 11,802/12,152 tiles and the worst wait rose from 202 to 342 seconds. Check the eastern shared tram turnaround and the queue near (50,42). Preserve each trip and compare distance, waits and contacts together. Re-run after the later changes.
- Reproduce with `node tools/replay-traffic.js 360 42 --summary --sample-steps=1 --calendar --rush-hour` and again with `--dense-city`. Use the same CLI for old source and current code. This sets the initial city time to 17:00. Node timing includes diagnostic work and concurrent CPU load. Keep the release, performance and combined verification gates open.

### Phase 3 checkpoint through `92f8fa8` · 27 December 2026

**23 of 41 checked since resuming.** GitHub #11 has 108 checked, 18 open. The performance comparison L416 is complete. Long waits, regressions, handset performance and the release still need separate verification.

- [Ten 360-second replays](docs/qa/phase3-main/rush-hour.json) cover the starter and 80-building cities. Repeat the command above with seeds 42 and 1. Each test recorded 7,200 snapshots and 114 cars at peak, plus transit. Baseline `000e756` used the same replay tool. On seed 1 the baseline recorded 775/812 road contacts and 358 rail overlaps in both cities. `c1a36f7` had 0/0 road and 354/354 rail. On seed 42 `80dff95` had zero physical contacts, translation or yaw flags and road departures across both cities. Car travel recovered to 13,150/12,381 tiles, still behind baseline. The maximum wait was 329 seconds. See also [Chromium profiles and captures](docs/qa/phase3-main/profile/) from `python3 tools/profile-traffic.py` on `c06ddbd`. SwiftShader under CPU load measured 1.7/1.4 FPS over 30 overview frames. No physical device was measured.
- `f708ce6` protects the eastern taper and northern crossing and limits following around bends. `tools/test-tram-rush-clearance.js` covers 8,222 poses. With just the rail change applied to `7f47564`, seed 42 retained 41 trams, 33 cab changes and 99.95% of rail distance. `9cc4eee` retains the active cab orientation at UASG and restores the Pirotska dwell. `tools/test-tram-cab-continuity.js` exercised 60 endpoint changes. `tools/test-traffic-replay-window.js` covers the new TM56 reversal at 8.70 seconds, up from 7.65 after allowing space for TM22.
- `317a47c`, `838048b`, `80dff95`, `635f640` correct queue geometry. Run `node tools/test-aksakov-turn.js`, `node tools/test-milin-kamak-merge.js`, `node tools/test-pencho-queue.js` and `node tools/test-botev-simeon-merge.js`. Route 72 reached 9.643 tiles by 29 seconds after a through trailer moved back from the coach sweep. The first 75-second case of `tools/test-junction-exit.js` then caught a different N2 hold near (46,34.91) behind a car waiting on route 200. Preserve its four-actor reproduction even if later route selection changes IDs.
- `91666f8` records the last 48 recoveries and handles cuts to occupied streets. `64bedb5` prunes sealed approaches by class. Run `node tools/test-map-route-recovery.js` and `node tools/test-road-continuation.js`. The latter changes admissions. Do not mix earlier trips or counts with the new seeds. The earlier `node tools/test-traffic.js` passed after Botev, before these admission changes. Check for replays that still depend on specific initial IDs.

### Phase 3 checkpoint through `049d18b` · 27 December 2026

- #11 has 111 checked and 15 open. The latest three checks cover signs and collectors, mixed time steps and junction claim lifetime. Keep the end-to-end gates open. The older fault tables below are historical encounter coordinates.
- `ad830dc` tracks individual blocking trams through dwell, changes of tram and creeping. Run `node tools/test-road-tram-recovery.js`. An immobilized car may still fade in place after two cycles without a safe way out. Inspect the 48-entry history and the stationary-tram contract in `tools/test-traffic.js` before changing retirement. Preserve passengers and actor identity on a legal exit.
- `ce85afa` clears the four-actor N2/200 queue in 178 × 50 ms. Run `node tools/test-dyakon-ignatiy-queue.js` for 11 approaches and 233,640 checks. The original 75-second failure was also checked in isolation. On `64bedb5` the full `node tools/test-traffic.js`, `node tools/test-junction-exit.js`, `node tools/test-traffic-replay-window.js` and `node tools/test-diagonal-signal.js` passed. Repeat on the release candidate.
- `501eec9` adds Bulgarian destination boards and matches electric vehicles to inferred contact wires. See [street captures and nine Blender profiles](docs/qa/phase3-main/transit-displays). They show held poses. Film moving doors, lights, collectors and rail curves separately. Run `node tools/test-transit-displays.js`, `blender -b -t 2 -noaudio -P tools/review-transit-collectors.py` and `python3 tools/test-transit-displays-visual.py`.
- `3745b7e` and `6b791c6` restore forward travel on the Rakovski semi turn 22893222 → 1128202025 and protect the painted junction at (56,42). Run `node tools/test-traffic-step-sweep.js` for 37,962 footprint samples, 74 turns, 12 opposite passes, six closure records and all six road classes. Across 3,424 steps the maximum was .103416 tile and .44718 rad over up to .1 s. The .05 s bounds remain .07 tile and .28 rad. `node tools/test-junction-lifetime.js` checks eight rounds of expiry, rear clearance and bucket cleanup.
- `bc0a435` fixes the approach to the Skobelev portal across six lines, 9,366 poses and 20,184 corners. Run `node tools/test-skobelev-portal.js`, `node tools/test-skobelev-grade.js` and `node tools/test-bus-rail-lane.js`. `049d18b` adds `tools/make-transit-source-review.py` and `node tools/test-traffic-network-audit.js`. Check the eight directed mismatches at three simplified nodes and six shifted grade mismatches against the original OSM order and portal 5266329262. A trial regeneration based on `92f8fa8` tripled padded samples from 10,379 to 31,615 and reduced both car and tram distance over six minutes at seed 42. The runtime dataset was left intact.
- `789bc6e` removes 193 padded frames at (54,33) in the 42-second seed 1 replay. Run `node tools/test-oborishte-rakovski-queue.js`. Inspect the next hold at (50,42). The [12-run comparison](docs/qa/phase3-main/rush-hour.json) now includes two seed 1 rush runs on `64bedb5`. Both ran 114 cars for 360 s without physical contacts, off-road poses or motion flags. Dense/starter travel fell to 10,611/10,912 tiles. Maximum waits were 328/289 s with 31/18 coaches held over a minute. Check throughput alongside collisions.

### Phase 3 checkpoint through `276ec1a` · 27 December 2026

- #11 has 112 checked and 14 open. `98aa10d` narrows road and vehicle cells and locates upcoming transit turns by binary search. Run `node tools/test-traffic-index-equivalence.js`. All 72,000 carriageway comparisons, 3,456 ordered vehicle queries and 34,740 turn lookups matched. In the [four 30-second replays](docs/qa/phase3-main/index-timing.json) all 34 output lines matched after excluding timings. The two p95 comparisons went from 81.2 to 57.7 ms and from 112.3 to 92.0 ms under concurrent CPU load. One median comparison was flat. These CPU diagnostics do not establish frame rate.
- `python3 tools/profile-traffic-lifecycle.py` runs ten Chromium cycles with a synthetic three-vehicle feed, walking, simulated visibility change, pause, Canvas and WebGL restoration. The [measured cycles](docs/qa/phase3-main/lifecycle.json) finished with zero tracks, coverage keys and handoffs on each offline return. One document and 111 listeners persisted. Post-collection heap grew from 189.0 to 190.9 MB with a 245 MB peak. Check retained memory over longer play separately.
- `6df9528` straightens the Aksakov through merge. Run `node tools/test-aksakov-through.js` for both directions and line 9. On the isolated 88 s dense seed 1 run the site dropped from 252 to zero padded samples, clears rose from 1,075 to 1,082 and car travel rose from 4,636 to 4,656 tiles. No physical contact was recorded.
- `node tools/test-roundabout-entry.js` failed in the first 63 s fixture on `64bedb5` and with the new index. The truck joined, but trolleybus 3 had stopped at 30.684 tiles behind bus 200 at Tsar Osvoboditel (68.66,47.38). Inspect N1, car 77 and the approach reservations before changing the roundabout assertion. Also recheck the cadence and startup framing failures reported on older GitHub runs.

### Phase 3 checkpoint through `45d4083` · 27 December 2026

**27 of the original 41 closed, 14 still open.** Use the [current issue tasks](#issue11). The paragraphs below supersede the earlier 14 projection mismatches, the trolleybus 3 blockage in the 63 s test and the nonterminal U-turn diagnostics. The earlier cases remain useful reproductions.

- **Source geometry.** `c8a22aa` restores UASG, Rakovski and N3 joins using the 9 December PBF and the junctions option in `tools/make-roads.py`. Eight unshifted directed gaps became zero. `f062891` checks the remaining six planar mismatches using the actual bus centre, forward direction and underground flags. All 100 runs passed 40,469 samples. The six shifted runs used the connected 544840020 → 544840019 → 544840016 tunnel → 946378367 chain for 3,374 poses. The raw planar mismatches are intentionally visible. Run `node tools/test-traffic-network-audit.js`, `node tools/test-transit-road-junctions.js`, `node tools/test-skobelev-grade.js` and `node tools/test-skobelev-portal.js`. These checks establish directed corridors and portal clearance, not surveyed lane assignments.
- **Movement after regeneration.** The seed 42 peak replay over 110 s at .05 s steps against `049d18b` had zero physical contacts and zero off-road poses in both. Padded samples went from 665 to 672, the extra seven near (63,38). Cars travelled 5,494 → 5,618 tiles, junction clears 1,293 → 1,359, longest car queue 40 → 29 s, coach travel 1,885 → 1,815 and rail 1,034 → 1,023. Five rail holds exceeded a minute in both. `260c4ef` keeps line 200 off the wrong one-way and anticipates the Tsankov median. Check `test-short-rail-link.js`, `test-tsankov-median.js`, `test-bus-green-window.js` and `test-evlogi-collision.js` under `tools/`.
- **UASG and Maria Luiza.** In isolation against `64bedb5` at (55,80), `bdcfcd0` removed 1,027 padded car/car, 268 car/bus and 490 car/tram samples in a dense 108 s seed 1 run. Car travel rose 5,522 → 5,680 and coach travel 1,622 → 1,706. Run `node tools/test-uasg-merge.js` (418,128 combinations), `node tools/test-uasg-turnback-clearance.js` and `node tools/test-coach-approach-storage.js`. `8dd396d` removed 224 padded frames on the TM55 shared lane at 56806552 in an 82 s seed 0 replay. Run `node tools/test-maria-tram-headway.js`, `node tools/test-maria-tram-cab.js` and `node tools/test-tram-occupied-median.js`.
- **Signals and roundabouts.** `cbf1c2b` checks both signal phases for all thirteen TM33 arrivals over 220 × .05 s in `tools/test-bus-rail-lane.js`. The [next CI failure](https://github.com/joelmandell/SofiaNights/actions/runs/52028283296) is a separate TM40/34 departure sweep. Reproduce with `node tools/test-bus-uasg-departure.js`. A fixed-clock probe also found a .01 padded contact at .60 tiles/s, offset −20 and step 105, and line 72 stopped at 42.8335 on red. Keep all original dwell offsets. `6ea402f` fixes the N1, X43 and 200 diagonal queue near (68.66,47.38) that stopped circulating trolleybus 3. The same truck now yields then joins the ring. The isolated `node tools/test-roundabout-entry.js` passed including 189 arrivals. `node tools/test-tsar-diagonal-buses.js` checks 30 profiles, 18,030 poses, 271,803 through pairs and 3,978 waiting nose positions.
- **Turns.** `83705df`, `f0101a9` and `af544c6` fit the Cherni Vrah left turn around trolley 7, limit yaw ahead of compact curves and redirect narrow nonterminal returns. Run `node tools/test-cherni-vrah-turn.js`, `node tools/test-short-turn-motion.js`, `node tools/test-asymmetric-returns.js` and `node tools/test-traffic-step-sweep.js`. The steep-turn run covered 186,732 checks, 444 steps and 154 angle wraps with maximum step .05688 tile and .199496 rad. At 1223449813 eight hatch returns still fit, 32 unsafe returns were rejected and 40 through alternatives remained. A separate 129-pose scan still found 90 reversing ordinary combinations, including seven of 2,123 lane-zero sedan turns. Keep the general motion gates open.
- **Rendering.** `45d4083` includes overhead wires before a scheduled vehicle enters service, lit thresholds and a closer boarding handoff. Run `node tools/test-transit-displays.js`, `node tools/test-passenger-exchange.js`, `node tools/test-citizen-bus-journey.js`, `node tools/test-coach-leaves.js` and `node tools/test-bus-signals.js`. Chromium recordings showed both line 9 wires and the N1 passenger approaching the front step before boarding. Frame 9 of 50 showed the rider aboard and frame 13 showed closed doors. Additional scenes and Blender review are pending.
- **CI and replay.** `c071b85` resets stale overview framing after replacing a city and tests 120 cars across off-peak and peak demand. `node tools/test-road-trip-identity.js` passed with 124 actors and four paced boundary entries. `4e6f05d` is the separately pushed fresh-city browser fixture. Rerun on the same release candidate. On `cbf1c2b`, `node tools/replay-traffic.js 360 0 --calendar --summary --sample-steps=1 --contacts=all` recorded 7,200 snapshots with no physical contacts. TM55 stalled for 214.65 s and TM34 for 164.2 s. Inspect car 20 at (27.09,28.50) and the northern turnout. Long queues still block acceptance.

### Phase 3 checkpoint through `27e0286` · 27 December 2026

**28 of 41 finished.** [Issue #11](https://github.com/joelmandell/SofiaNights/issues/11) read back with **113 checked and 13 open**. The [previous update](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8107067047) covers the first 27. The current [checklist](#issue11) includes the new route geometry and trip progression check at L307.

- **Reproduce the three long holds first.** [Calendar replays](docs/qa/phase3-main/calendar-cbf1c2b.json) on `cbf1c2b` use `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all` for 0, 1 and 42. Add `--watch-car=79`, `--watch-car=73` and `--watch-car=57` respectively. All 21,600 snapshots were free of physical contacts and off-road poses. No translation or yaw flags across nine classes. Longest car holds were 311.15, 359.4 and 351.6 s on ways 609935109, 956532189 and 457343665. The three seeds had 3, 28 and 6 coaches held on the road for at least 60 s and 3, 2 and 7 car retirements for tram blockages. Keep the queue, recovery and general movement checks open. These measurements predate the changes below.
- **Routes.** `e47fdb6` restores the .0094085-tile Garibaldi rail chord and checks sign faces, canopy overhangs and the platform against the actual corridor. `node tools/test-tram-platform-sweep.js` covers 10 full platforms and 33 compact markers over 277,780 poses. `966d8f0` anchors TM28 at the unrounded Pirotska stop. `node tools/test-tram-cab-sweep.js` rejects a second stop callback. `fd2c3b8` adds `node tools/test-tram-trip-progression.js` covering 60 isolated trips, 170,394 updates and 341 stops. `27e0286` adds `node tools/test-bus-trip-progression.js` for 116 scheduled and return paths, 294 stops, eight through joins, 18 swept turns and six full layovers. Of the remaining ends 52 reach the boundary and 32 stop at unsupported interior continuations. Do not invent a connecting road. Trip distances and odometers are monotone. Ten variants still have small negative centre displacements projected onto the nose on tight turns. Investigate `placeBus` and `busAxle` separately from route order.
- **Steering.** `fa43e00` removed 40 of the 90 identified ordinary reverse projections without removing legal turns. `df75a63` adds longer turns only where the existing stop lines protect the sweep. `node tools/test-short-turn-motion.js` passed 263,136 geometry checks and 1,448 controller steps including 179 heading wraps. The maxima were .056884 tile and .199577 rad. `cb61da2` keeps the inner Botev semi clear of the opposing trailer. `node tools/test-botev-median-queue.js` passed 7,152 checks across 298 steps. Repeat the full combination scan before marking L270.
- **Wheel fit and source labels.** `3b753bf` corrects tyre height and rail wheel centres without moving doors or collectors. `node tools/test-transit-wheel-fit.js` covers 80 wheels × 32 phases over 14 imported assets, including arch clearance. `python3 tools/test-transit-chip-visual.py` passed all six synthetic transitions in 430 × 900 Chromium after extending the screenshot operation timeout under CPU load. [Readings](docs/qa/phase3-main/motion/sources.json) and [review sheet](docs/qa/phase3-main/motion/sources.jpg) show SIM, MIXED, LAST KNOWN, offline return, restoration and cancellation. The test matched the displayed fleet before and after each screenshot. This synthetic feed supplies no independent daytime arrival observations.

### Phase 3 checkpoint through `8c4ffc7` · 27 December 2026

**31 of 41 finished.** [Issue #11](https://github.com/joelmandell/SofiaNights/issues/11) read back with **116 checked and 10 open**. L311 covers integrated clearance. L412 and L465 use the owner's browser substitution, explicitly noted in each issue row. [Six WebGL videos, Blender film, comparison, source transitions and reproduction steps](docs/qa/phase3-main/motion/README.md) are in the repository. No Android run, performance measurement or art approval is claimed.

- **Shared road and rail.** `6d86a18` moved the UASG waiting line back .225 tile and checks for a departing tram on green. `node tools/test-bus-uasg-departure.js` passed 3,381 departures (1,449 line 72 against TM40 and 1,932 line 76 against TM34). All 1,127 configurations meet 16 s from at least one of three phases. The other starts only add observed red time up to one cycle. The .01 clearance and red-entry checks apply throughout. TM33 uses 13 offsets, phases 0 and 12 and 220 steps each. `45afb5d` holds the Praga westbound trolley queue farther upstream to clear the van across 11 route variants. The failing Praga case from [CI](https://github.com/joelmandell/SofiaNights/actions/runs/52031232326) and the whole `node tools/test-bus-green-window.js` file passed locally after the change.
- **Long holds.** `30a4b2f` cleared Serdika cars 90 and 57 at 19.85 s and 25 s in the seed 42 short replay. `node tools/test-serdika-crossing.js` checked six classes and 983 steps. `f8c4e22` protects the Skobelev trolleybus 6 merge near (30.85,78.05). `node tools/test-skobelev-trolley-merge.js` passed 43,470 checks. In 18 s, seed 1 car 73 travelled 7.335 tiles and the trolleybus reached 16.161 on its run. Recheck all three long runs before closing L281. Trace seed 0 car 79 on 609935109 and check rail waits separately.
- **Steering and appearance.** `2b0a034` and `db1ff85` improve Evlogi, Patriarch and Levski turns. `node tools/test-short-turn-motion.js` passed 298,527 sweeps and 1,856 controller steps. Remaining reverse projections still need the full scan. In `d749ea1` the Blender review exposed a fixed wheel cover hiding the rim and an oversized amber lamp. The revised fit passed 864 poses over 12 models with zero tyre penetration. At full lock the outer tread extends up to .008 tile beyond nominal body half-width.

### Phase 3 checkpoint through `e2d0054` · 27 December 2026

**31 of 41 finished.** [The ten remaining checks](#issue11) require wider evidence. Work directly on `main`. Do not repeat the following investigations from scratch.

- **Replay before the latest corrections.** [Three weekday calendar runs](docs/qa/phase3-main/calendar-74f44d7.json) on `74f44d7` sampled all 21,600 steps of `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all` for 0, 1 and 42. There were no sampled physical overlaps, off-road poses or translation/yaw flags. Padded encounters are still present. The longest holds were 311.15, 279.90 and 316.65 s. The three runs recorded 12 tram-related retirements in total. Keep these figures attached to this older snapshot. Repeat after all fixes.
- **L271.** `8f6f3c2` shares stationary tram tracking between cars and coaches and keeps a blocked turn on intact road through an edit. A queue, live/stale observation, red phase, dwell or succession of trams cannot retire the vehicle. `node tools/test-road-tram-recovery.js` covers 128 s of interrupted or protected waits and departure. `node tools/test-map-route-recovery.js` preserves the vehicle, pose, occupancy, trip and claim through 33 s and resumes on restoration. `node tools/test-traffic-step-sweep.js` and `node tools/test-traffic.js` passed. A physically removed road or an unresponsive obstruction without a safe exit still has the collision-indexed fade. Keep the retirement requirement open while the handling of these interior cases is reviewed.
- **L266, L267, L270.** `65a9ed0` corrects ten backward coach projections while retaining stop and signal poses. `node tools/test-bus-trip-progression.js` covers 116 paths, 299,661 steps, 294 stops and 33,549 dense corner and terminal poses. `2579f2d` brings the focused steering regression to 420,996 samples, 2,215 controller steps and 244 heading wraps. The isolated all-join scan found zero reverse projections across 13,053 ordinary joins at 128 intervals, but 813 possible travel/yaw spikes under a hypothetical .74 tile/s step. Check actual controller limits, returns, roundabouts and clearance before closing.
- **L281.** `a40c85e` restores the inner Praga rail stop for vehicles starting past the extended line. The full `node tools/test-bus-rail-lane.js` passed. `a8c1955` lets parked traffic pull out when the waiting coach explicitly yields and the whole rear sweep clears. The seed 0 line 9 wait fell from 291.15 s to 1.70 s. `565d12e` carries TM55 headway through Maria Luiza. In 150 s of seed 0, car 111 released at 74.90 s and car 79 at 95.75 s. `e2d0054` checks both Dondukov stubs before committing the Rakovski approach. In the reduced seed 42 investigation, car 22 reserved both junctions at 68.25 s and cleared the tracks. A westbound turning hatchback now keeps tram headway until its rear clears. The remaining seed 1 Gurko pair is vans 26 and 44 on the two directions of `454967846`. Recheck both lanes against trolleybus 9.
- **Required evidence.** Keep L356 open for independently confirmed daytime arrivals. L461 and L466 depend on integrated runs. Attach the final tested SHA and signed release evidence before L467 and L468. No other phase is active.

### Phase 3 checkpoint through `5404b64` · 27 December 2026

- **L281 and L271.** [The three 360 s calendar runs](docs/qa/phase3-main/calendar-4fceca3.json) on `4fceca3` recorded no physical overlaps, off-road poses, motion flags or tram retirements at all 21,600 sampled steps. Padded encounters remain. Worst car holds were 278.20 s on 255117119, 241.35 s on 220886123 and 159.70 s on 672179230. There were 13, 32 and 12 bus holds of at least a minute. Compare with the twelve tram retirements at `74f44d7`. Keep the older evidence tied to its source.
- **L281 continued.** `4fceca3` fixes the Gurko pair. `tools/test-gurko-curves.js` covers 624,480 held trolleybus clearances, 78,060 receiving-arm comparisons and the two-van claim/release. `66e282a` keeps parking within its lane at eight real bays. `7dc9a87` extends the permanent approach lines for converging queues, tested in `tools/test-swept-approach.js` with 1,591,788 checks, 18 releases and 180,720 coach comparisons. Investigate Dondukov–Krakra at (80.60,21.28), the northbound 9 feeder at (52.68,13.94) and seed 42 cars 13 and 112 on the new replays.
- **L266, L267, L270.** `ba41ccf` rejects unsafe van returns, `c9a754e` bounds movement through lane blends and `3913705` prevents overshoot on 0.03-tile links, outer mini-roundabout reversals and the short Rakovski semi reversal. `5404b64` fits the Botev van. Focused checks cover 51,225 return, ring and skewed poses, 468,122 steering probes, 2,365 controller steps and 244 heading wraps. Re-run `node tools/audit-connector-motion.js --samples=512` across all classes and both sides of each allowed join before closing.
- **L356.** A verified November weekday archive is now available from [Stanislav Suslov](https://zenodo.org/records/25096648). Investigate the [Sofia-specific speed units](https://github.com/StasSuslov/sofia-pt-data/blob/main/cities/sofia.json). Forecasts or a stop ID alone cannot confirm the time of an actual arrival.

### Phase 3 checkpoint through `9f9a099` · 27 December 2026

**34 of the 41 requested checks are done.** GitHub [#11](https://github.com/joelmandell/SofiaNights/issues/11) reads **119 checked and 7 open**. The first three remaining tasks involve recovery, starvation, and independent arrival timing. The other four cover movement regression, full contracts, final evidence and the signed release. Keep all other phases paused.

- **L266, L267, L270 now checked.** [Six-class scan at 5404b64](docs/qa/phase3-main/connector-motion-5404b64.json) ran `node tools/audit-connector-motion.js --samples=512` on all 25,791 legal class/lane pairs including 432 roundabout transitions and 4,680 returns. 13,204,992 sampled advances, no reverse, pavement, starter-occupancy or travel/yaw failures. Peak hypothetical movement was 0.069154 tiles and 0.266351 radians per 50 ms, rounded up. This supplements the moving checks above and the 116 coach runs in `tools/test-bus-trip-progression.js`. It cannot rule out every dynamic queue.
- **L281.** `012ce0e` stages cars at Dondukov–Krakra through the first portion of the receiving lane. `node tools/test-krakra-reservation.js` covers 60 cases and 15,216 steps. In the 264 s seed 1 replay car 40 cleared at 230.20 s and continued to 671108369. On `7dc9a87` recheck seed 0 cars 80/77 near (32,28), seed 1 cars 6/106 on 220886123 and seed 42 cars 13/112. Keep L271 open until every alternative turn is checked against the current pose.
- **L356 daytime portion done.** [Daytime replay and speed evidence](docs/qa/phase3-main/daytime-2026-11-02.json) from `9f9a099`. Run `node tools/audit-archived-transit.js /path/to/2026-11-02.jsonl` with that file from the [November vehicle position archive](https://zenodo.org/records/25096648). No raw observations are bundled. CGM Sofia via [urbandata.sofia.bg](https://urbandata.sofia.bg), archived by Stanislav Suslov, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 07–19 local sample had 575,912 observations. Comparing 286,014 pairs against displacement supports [converting Sofia wire speeds from km/h](https://github.com/StasSuslov/sofia-pt-data/blob/main/cities/sofia.json) before the game uses m/s. Median absolute discrepancy fell from 17.61 to 1.81 m/s. The separate 07–08 replay accepted 5,827 in-board observations and matched 4,491 of 5,194 consecutive pairs. No bearings were supplied. The 53.99 m interpolation residual measures position along the route, not arrival time.
- **Why L356 remains open.** All of the sampled position statuses were in transit. In the same archive, 80 trip-update snapshots from `tu_2026-11-02T05Z.tar.xz` put zero uncertainty on **all** 2,165,562 arrival rows, including future predictions. Only 2,267 timestamps were at or before publication. 579 repeated the last forecast exactly. The [GTFS realtime reference](https://gtfs.org/documentation/realtime/reference/#message-stoptimeevent) permits zero uncertainty on a prediction. These figures are derived from CGM Sofia trip updates via the same archive under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Obtain independent door-open or station records before reporting ETA accuracy. Compare route, trip, service date, platform and UTC arrival against a prediction made before that arrival.

### Phase 3 checkpoint through `02d9c17` · 27 December 2026

**35 of 41 done.** [The six open checks](#issue11) are L281, L356, L461, L466, L467 and L468. Work on `main` only. [Earlier issue comment](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8108130935) covers the 34th check.

- **L271 checked.** `9165229` keeps the same vehicle and collision occupancy during simulated tram waits and disconnected routes. A planned alternative must agree with the exact current position and heading and obey the stop line. A blocked citizen trip remains explicitly reported. A missing road under the vehicle or a permanent unmanaged obstruction can still require the protected stationary fade. That fallback keeps the occupied footprint and claims until invisible. The contract still requires the fade in those cases. No camera visibility input or teleporting a driver to another street. `tools/test-road-recovery-continuity.js` covers an attempted mid-curve detour, a 40 s hold and a same-trip restart. `tools/test-road-tram-recovery.js` covers managed waits, boarding and 144 s of protected coach holds.
- **L281 before and after.** Reproduce both [7dc9a87](docs/qa/phase3-main/calendar-7dc9a87.json) and [9165229](docs/qa/phase3-main/calendar-9165229.json) with `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all` using seeds 0, 1, 42. Maximum car holds went from 293.10 / 241.35 / 159.70 to 214.20 / 189.35 / 100.35 s. Coach on-road holds of 60 s or more went from 13 / 31 / 4 to 13 / 14 / 3. No sampled physical overlap, off-road car or coach, motion flags or interior car retirements on either checkpoint. The three seeds at `9165229` had 53, 31 and 41 boundary exits. Separate padded contacts remain. Never cite these numbers as results for a later commit.
- **Queues resolved in focused checks.** `b11a4c6` protects the two line 9 queues, `758c62d` holds opposing Dondukov and Serdika approaches, `3bd756a` fixes the Evlogi trailer arc and `2a23927` with `e85049b` reserves the Nansen taper on both precursor roads. Seed 42 vehicle 124 now waited 4.25 s. Nansen tests cover 60 arrival combinations with a 4.1 s maximum stop. `6ef26a4` resolves the separate regression involving van 20, sedan 87 and two TM24 links. The first 0.30-tile setback left the eastbound return blocked. The revised 0.41-tile setback and longer rail sweep cleared 336 signal cases. `node tools/test-traffic.js` now passes at 42.7 s against the original 45 s limit. The bounded regression does not close L281.
- **Later fixes awaiting combined replays.** `35d36be` covers the Maria Luiza two-lane merge, `e0cd5a2` protects the terminal near (49.99,71.16) and `b7880f1` clears the rear of the median trailer past 78 and 79 at the Opera. In the 174 s seed 0 check, car 116 released the last claim at 158.70 s. `02d9c17` stops five services clear of the Tsar Osvoboditel trailer turn. Recheck all three seeds. Inspect (16,57), (12,88), (52.88,56.56), the 204/TM23 conflicts and the long Evlogi wait on 280990334 before signing off starvation.
- **L461/L466.** `ae1fa20` aims the existing Chromium depth check at a solid starter house after a camera change left an empty street. The browser check passed locally with zero change behind the wall, 978,464 in front and no GL errors. Keep the 33 ms placement budget. A prior CI run measured 35.4 ms. Run the entire quality workflow at the final game SHA. L356 still needs independent stop timing. L467/L468 require final evidence and a verified signed release.

### Phase 3 checkpoint through `dc14958` · 27 December 2026

**35 of 41 done, six still open.** Continue on `main`. See [the six issue rows](#issue11). The new measurements keep L281 open.

- **Matched starter worlds.** Run `node tools/replay-traffic.js 360 SEED --calendar --summary --sample-steps=1 --contacts=all` for 0, 1 and 42. Each checkpoint sampled 21,600 steps. [02d9c17](docs/qa/phase3-main/calendar-02d9c17.json) had longest car waits of 142.20 / 101.90 / 100.35 s, all on 280990334. [45244bc](docs/qa/phase3-main/calendar-45244bc.json) took that approach out of the ten worst holds in each seed. The new maxima **regressed to 256.95 / 98.00 / 181.95 s**. Both checkpoints had 0 / 9 / 4 coaches held on the road for at least 60 s and zero sampled physical overlaps, off-road flags or motion flags. Padded stops can still lock a queue. Inspect the JSON at each exact revision.
- **Movement changes.** `093c015` reserves the Gurko fork on the previous segment. `f665a3a` checks the Ivan Vazov release and the new Slavyanska claim separately. `390a1c3` uses Botev's fitted through lane for simulated trams. `45244bc` retries the Evlogi turn after two missed cycles, or one for a bus behind. Drivers retain the original crossing tests, speed and pose. `22033e0` stages short one-way returns near (16,57) and (12,88). `a43f031` covers the Budapest merge near (48,25) and incoming TM56. The latter two changes postdate the measurement above.
- **CI repair.** `85d12e0` incorporates `d9046f3` from the other machine. The two Botev proposals used 0.70 and 0.72 tile beyond the vehicle nose. With 0.002-tile steps and 0.025 padding the van in lane 0 still caught a semi at 0.70. Kept 0.72 and tightened `tools/test-junction-strips.js` in `dc14958`. The full local test passed with the stronger checks.
- **Open reproductions.** On `45244bc`, inspect seed 0 car 33 / TM32 from 103 s, seed 42 cars 93 / 66 near (5,35) and cars 18 / 58 at (50.81,79.26). Seed 1 has a line 9 / semi queue in the Skobelev tunnel and 204 / TM23 at UASG. For L461 investigate the Akatsia stub in `tools/test-shared-node-crossings.js`. Keep L466 open until all integrated checks pass. L356 still needs independently observed arrivals. L467/L468 await evidence and a tested signed release.

### Phase 3 checkpoint through `aef5db3` · 27 December

The count stays at **35 of 41**. [Calendar evidence for 5cedb50](docs/qa/phase3-main/calendar-5cedb50.json) shows why the junction item stays open. Seeds 0, 1 and 42 ran for 360 s each. The 21,600 ticks had no contact, off-road or movement flags. TM32 still waited 149.50, 335.90 and 231.75 seconds respectively. There were 0, 8 and 4 buses with holds over a minute. Compare new runs against all three seeds. Inspect rear clearance on Botev before releasing a blocked tram.

| Change | Scope and next verification |
|---|---|
| `09e1a68`, `d097658`, `5cedb50` | Multilane merge order, TM32 restart sweep and Vladayska median. Check for long waits even with clean contact counters. |
| `12ed316`, `c0b2c41`, `7425a91`, `23ea9e4`, `5a89287` | UASG queue, Skobelev taper, Levski coach priority, downstream two-way clearance and Veslets bend. Exercise the full tram junction contract after the individual fixtures. |
| `aef5db3` | Restored OSM node 3423797817 on Akatsia in the generator and generated roads. Recheck seed order when updating road data. |
| `daa0347`, `55f542d`, `cd99601` | Verify real signal heads, sign body query, live occupancy buckets and a retained driver at Lavele. Re-run the movement suite after the junction fixes. |

For the immediate reproduction use `node tools/test-tram-junction.js`. Check the two Maria Luiza freight lanes against the opposing cab, then both downstream N2 boxes. Preserve the ability to share the same-direction track. The next steps in `game/js/drivers.js` are safe reciprocal clearance and bounded, route-preserving replanning. Independent arrival evidence, both suite gates and the two release gates remain pending.

### Phase 3 checkpoint through `97d3190` · 27 December

**Still 35 of 41.** For L281, `fe371d4` adds a general review for a junction or tram wait after two missed cycles. It keeps the destination and checks the new route, lane occupancy, steering and stop line. A blocked review retries at most once per cycle. A successful review cannot swap the turn repeatedly. The driver still needs crossing permission. Reproduce with `node tools/test-junction-starvation.js`. The crossing owner stayed put for 70 s in one case and 86 s with the other exit closed in the second. Both drivers retained their trip and cleared after the owner moved. Inspect `Drivers.diagnostics().carWaits.longByReason` and `recentRecovery`.

- `b727de8` reserves the Tsar Osvoboditel feeder from the approach. `a0f808f` fits the two Serdika freight lanes at the bend. The opposing TM55 is checked at 601 cab positions and the N2 test finds both downstream junctions by distance and verifies their locations.
- `ea42cce` forecasts TM51's outbound cab after a dwell at a repeated spur. `799a5fb` shares a protected gap with northbound Botev traffic and `97d3190` keeps the protection through the red line for short vehicles. Run `node tools/test-pirotska-departure.js`, `node tools/test-botev-northbound.js` and `node tools/test-tram-loop-turnout.js`.
- The isolated `97d3190` generator, bridge, inventory (112 entries), pedestrian target and tool compilation checks passed. The full 398-file JS run and three calendar replays started against an archive of that same commit. Check the summary below for their outcome before updating GitHub. `b99aec1` makes the quality contracts timeout match the existing 75-minute release allowance. All checks and individual budgets remain enabled.

### Phase 3 checkpoint through `4a88e23` · 27 December

**[Progress comment on #11](https://github.com/joelmandell/SofiaNights/issues/11#issuecomment-8109118006)** · 35 of the 41 requested checks complete. Still working on L281, L461 and L466. See the [archived 97d3190 replay](docs/qa/phase3-main/calendar-97d3190.json).

| Seed | Worst car wait | Worst rail wait | Buses held over 60 s |
|---|---:|---:|---:|
| 0 | 88.75 s | 92.25 s | 0 |
| 1 | 209.70 s | 144.80 s | 13 |
| 42 | 106.65 s | 133.30 s | 5 |

No physical overlaps, off-road flags or motion flags in 21,600 ticks. The long holds are real. Use the same command recorded in the JSON file for all three seeds. In `tools/replay-traffic.js`, a padded near-contact can locate a blocked movement before the bodies overlap.

- `3ee5f07` protects the Botev turning queue from TM25. `859f685` clears the late-arriving Gurko hatch. `91e1950` moves the inner southbound Rakovski lane past the opposing trailer at Moskovska. The isolated 24/103 comparison went from 36 failures in 40 trials to zero. `4a88e23` protects the two Evlogi approaches and the Ivan Asen turn. Both fleet orders passed 176 cases and 26,106 ticks.
- `node tools/test-tram-junction.js` **passed in full** on the isolated `97d3190` archive. The previously failing paired N2 and freight assertions ran with the Pirotska, Dondukov and Veslets checks. The independent bus 72 work from `1c25a1b` merged in `2c16dd5`. The expanded 54-trial UASG check includes all original clocks, the full conflict boundary and mandatory green-phase yielding.
- `ce9af5b` replays the historical second candidate for the Skobelev crossing. The original seed now picks the newly connected Akatsia exit. The Skobelev test passed with the same starting position, trolley and 43,470 upstream samples. `3b28aa1` corrects a reciprocal van hold on 15 November. The 60 s recovery assertion passed in isolation, then the rush check saw 2,279 poses at the nominal ticks when two departures overlapped the admission budget. Verify all snapshots, demand and replenishment before closing the movement gate.
- The complete 398-script run is pinned to `97d3190`. Keep its results separate from follow-up runs. Repeat combined traffic replays on `4a88e23` before judging the new queues. Keep the 75-minute CI budget and all individual assertions.

### Exact remaining fault locations (historical baseline)

Source paths in the following tables are relative to `game/js/` unless prefixed with `tools/`. Numeric road references mean `sourceWayId` strings. Match direction, segment, lane and turn intent. Avoid applying a local setback to every segment of a way. Suggested dimensions below are leads from diagnostics and must be validated against all affected bodies and queues.

| Priority and location | What to inspect and change | How to tell it worked |
|---|---|---|
| 1. TM22 at Pirotska, seed 42 t=203.75 | Police on `288281160` forward to `267646678`, arriving from `672925846` lane 0. Inspect `entryStopLine`, `reserveVehicleCrossing`, `tramMergeBusy`, `tramSweepsStrip` and `Trams.departureSweep`. Compare both feeder lanes with a setback of at least body + .18. Check the opposing tram before admitting a car to the turnback. The adjacent `672924362` connector is too short to hold a queue. | Exercise both directions and the short return under dwell and blocked exit. The car stays outside the rail envelope, then departs. A held tram must be able to resume. No fix applied at pause. |
| 2. TM22 at Veslets, seed 42 t=424.65 | Trailer on `1210604386` reverse to `1228681005`. A wider offset alone did not clear the turning cab in exploratory geometry. Inspect `railCurveRoom`, `tramSweepsStrip` and the existing Veslets claim lifetime. Predict the bend before entering, including body and rear-cab clearance. | Check complete turn, waiting follower, opposite rail and adjacent taxi route. Make a case using the actual first encounter in the JSON. No fix applied. |
| 3. TM32 at northern Botev, seed 0 t=227.25 | Trailer `1198095905` forward to `936872679`. Inspect `laneOffset`, `railLane` and `place`. A .26 outer offset on a shared lane was a promising geometry probe. Verify both edges, lane count, transition at joins, actual width and follower gap. | Validate both directions, the southbound reversal and trailing cab. Verify no loss of lane capacity or road clearance. No fix applied. |
| 4. Botev junction (6.69,27.21), seed 42 t=395.40 and 399.00 | `1198097541` to `671908756`, then `904431763`. Review the new guard in `117e527`. Prior fallback could put the truck on the rail and its front could reverse during a tight turn. | Compare TM33 and TM32 in sequence. Check `test-botev-north-turn.js`, `test-botev-outer-queue.js` and `test-junction-strips.js`. |
| 5. Levski / Oborishte (70.91,36.68) | Seed 1 t=62.45, van `28107681` waiting while `1190019663` turns to `524238719`. Seed 42 t=165.75, the opposite queue. `levskiQueueGap` watches crossing traffic on `682251439` but can miss the other arm or a queue already past the line. Inspect `queueEdge` retention, early braking, stop line and claim before green. | The sampled sweeps suggested .38 and .32 beyond the nose for these two specific cases. Validate all allowed turns, turn ownership and downstream storage on the short southbound link. Keep `test-oborishte-left-turn.js` and `test-short-signal-storage.js`. |
| 6. Levski terminal and small forks | Seed 1 t=69.10, sedan on `1510873265` against hatch on `1510873262`. Check `terminalSignalTurn`, `terminalOverhang` and the upstream check that currently singles out larger bodies. Also inspect (37.08,22.73), (18.57,65.88) and (64.09,44.70). | Check the moving leader and queued nose jointly. A .31 setback plus trailer body cannot fit the .508-tile approach at (64.09,44.70). Reserve upstream on short links. Do not simply increase a stop line beyond its edge. |
| 7. Other conflicts and motion | Work down the encounter index below. Use `place`, `laneJoin`, `offsetBend`, `offsetTurnSpan` and `roadClear`. Check short edges, previous and next offsets, chosen route continuity, fallback poses and changes during admission. Seed 42 flagged hatch `car:28` at 87.9 s and van `car:74` at 252.05 s for yaw. Several translation events cluster near (30.86,78.35). | Test the entire path at .01 or finer chainage, both joins, multiple initial speeds, 50 ms simulation and interpolated view. Check monotone forward motion, no spin or clipping, valid footprint, throughput and no new deadlock. |

### Complete encounter index from the saved baseline

`F` and `R` are forward and reverse OSM edges. The number after the slash is the segment. An arrow gives the chosen next way. The cell is the replay bucket, not a surveyed location. Look up actor IDs, coordinates, angles, claimed junctions, reason, speed, route progress and hold durations in the linked JSON. These rows identify what to **reproduce**, since subsequent changes can move or eliminate the encounter.

| Seed | First second | Samples | Cell | First actor | Second actor |
|---|---:|---:|---|---|---|
| 0 | 195.40 | 9 | 36,22 | taxi `20310580/0R → 20309914` | taxi `20309914/0R → 20309928` |
| 0 | 227.25 | 76 | 12,1 | semi `1198095905/0F → 936872679` | `TM32` |
| 0 | 316.20 | 1 | 68,47 | semi `53562668/0R → 1207733482` | `8:shape:6hea8u` |
| 0 | 349.50 | 3 | 35,29 | semi `375682041/0R → 951531197` | semi `375682041/0F → 314726789` |
| 0 | 394.00 | 4 | 35,29 | sedan `375682041/0R → 951531197` | semi `375682041/0F → 314726789` |
| 0 | 426.50 | 18 | 37,27 | van `554835482/0R → 951274852` | police `1210604386/0F → 554835482` |
| 0 | 454.85 | 2 | 57,76 | semi `280990334/0F → 544150315` | `76:shape:13v2x6c` |
| 1 | 62.45 | 9 | 70,36 | van `28107681/0F → 524238719` | police `1190019663/0F → 524238719` |
| 1 | 69.10 | 11 | 51,69 | sedan `1510873265/0F → 1510873265` | hatch `1510873262/0F → 1510873262` |
| 1 | 91.95 | 7 | 45,35 | hatch `950054987/0F → 375681829` | police `442132580/0R → 1179698776` |
| 1 | 154.05 | 1 | 33,28 | van `554835481/1F → 314726788` | sedan `554835481/1R → 554835481` |
| 1 | 255.45 | 9 | 25,79 | police `255069197/0F → 1301038794` | `6:shape:1qtayt6` |
| 1 | 274.75 | 4 | 51,47 | taxi `1415598837/0F → 23856022` | taxi `1209042747/0F → 458167915` |
| 1 | 304.15 | 20 | 67,51 | semi `280998224/0F → 950163404` | `2:shape:wvxt91` |
| 1 | 312.60 | 21 | 18,66 | van `688554626/0F → 406712454` | hatch `1279571133/0F → 688554626` |
| 1 | 317.70 | 1 | 67,51 | sedan `503016684/0F → 258407819` | `1:shape:5rnulw` |
| 1 | 421.00 | 3 | 51,68 | semi `524238720/0F → 280465082` | semi `524238720/0R → 1510873262` |
| 1 | 426.90 | 21 | 43,49 | van `454967846/0R → 69975256` | police `672185579/0F → 69975256` |
| 1 | 441.40 | 3 | 59,61 | semi `608148980/0R → 280990338` | `9:shape:19v0s8h` |
| 42 | 154.10 | 2 | 32,67 | `6:shape:1qtayt6` | `7:shape:1xxims1:network-return` |
| 42 | 162.75 | 6 | 54,31 | van `674490680/0F → 908498535` | `9:shape:e9pyb8:return:9:shape:1ar9uic` |
| 42 | 165.75 | 19 | 70,36 | van `28107681/0F → 1190019663` | taxi `524238719/0R → 28107681` |
| 42 | 203.75 | 247 | 9,16 | police `288281160/0F → 267646678` | `TM22` |
| 42 | 262.10 | 4 | 11,73 | semi `1327924318/0F → 1327924318` | `9:shape:1ar9uic:return:9:shape:e9pyb8` |
| 42 | 263.90 | 4 | 4,91 | semi `280653323/0F → 280653325` | `72:shape:1m2g6f7` |
| 42 | 313.85 | 10 | 63,44 | van `752051545/0F → 444904616` | semi `322427019/0R` |
| 42 | 358.50 | 8 | 47,45 | police `346640091/0F → 1209298975` | hatch `69975255/0R → 953079241` |
| 42 | 362.95 | 2 | 64,37 | taxi `1223449811/0F → 1223449811` | police `1223449811/1R → 1223449811` |
| 42 | 369.35 | 3 | 26,80 | `6:shape:qhsoos` | `7:shape:1xxims1:network-return` |
| 42 | 371.75 | 9 | 26,80 | `7:shape:1xxims1:network-return` | `7:shape:1w6o8rd` |
| 42 | 395.40 | 81 | 6,27 | semi `1198097541/0F → 671908756` | `TM33` |
| 42 | 399.00 | 81 | 6,27 | semi `1198097541/0F → 671908756` | `TM32` |
| 42 | 420.40 | 10 | 42,85 | sedan `157691307/0R → 20213360` | `72:shape:10mx8qj` |
| 42 | 424.65 | 15 | 41,26 | semi `1210604386/0R → 1228681005` | `TM22` |
| 42 | 455.35 | 1 | 34,27 | hatch `314726789/0F → 554835481` | semi `314726788/0R → 554835481` |

### Phase 3 workstreams in issue order

| Issue rows | Already present | Finish here |
|---|---|---|
| 3A · audit and clock | GitHub already checks the 3A rows. `main.js` owns the frame, `transit-calendar.js` anchors simulation time, `drivers.js` subdivides updates. `streets.js` and `roads.js` feed the graph. | Check `tools/audit-traffic-network.js` and `test-traffic-network-audit.js` against the current graph. Changes `e35840b` and `dae59b8` recovered 29 and 49 interior crossings in separate passes. Preserve grade, travel permissions and OSM provenance. On paint, demolition and load verify closures and invalidation under `world.js` and `drivers.js`. |
| 3B · cars | Persistent routes, lane offsets, parking and curve fits exist. `VehicleGeometry` in `streets.js` defines **half** extents. | Address the table above. In `Drivers.update` check intent selection, stop and lane-change admission, sorted lane positions, `place` and accepted distance. Replace backtracking and discontinuous fallback with validated curves. When a road is blocked, retain identity, replan and log the cause. Check `retireCar` and `tryDetour` for visible disappearances. |
| 3C · junctions | `claimJunction`, `activeJunction`, `vehicleMovement`, `reserveVehicleCrossing`, `reservePedestrianCrossing`, signal phase and roundabout handling exist. | Check the physical swept strips for every competing approach. Protect the rear after edge changes. Avoid reusing a stale claim after rerouting. Hold upstream if the exit cannot contain the vehicle. Check amber braking, all-red clearance, priorities, repeated missed greens, crowd waits, roundabout exit storage and opposing tram priority. `render.js` owns current pedestrian crossing movement. |
| 3D · stops | `drivers.js` has `buildBuses`, `busJunctionEvents`, `updateBuses`, `busDoors`, `coachTurn`, `oborishteCircuit`. `trams.js` owns rail dwell, run order, cab changes and manifests. | Verify service windows including N1–N4 and previous-day trips crossing midnight, short workings, bay conflicts, blocked kerbs, final dwell, reentry and boarding order. Confirm that shared stops release people exactly once. Keep the 7 boulevard, 11 seam and 2 N4 joins smooth with current traffic. N4’s 15.624475-tile loop is inferred on mapped directed roads. Keep source shapes unchanged. |
| 3E · feed | `live.js` has protobuf validation, `SofiaLive.apply`, `fresh`, `covered`, `list`, `poll`, `deliver`. `occupancy.js` supplies the read-only admission policy wired in `main.js`. Android `TramBridge` owns restricted requests. | Review malformed, oversized, duplicate, stale and regressing feeds. Check cancellation, backoff, per-trip/mode/direction partial fallback, same number on different modes, sparse/empty feeds and identity when observations stop. No supported exact livery implies no exact claim. An occupied simulated vehicle must not vanish during handoff. |
| 3F · matching and ETA | `routePaths`, `project`, `match`, `sample` and `conservativeEta` in `live.js`, `Trams.nextAt` and transit UI exist. | Check loops, branches, stationary reports, late samples, missing bearings, wall clock rollback, uncertainty and queue delay. Keep estimated, scheduled, simulated, stale and observed times separate. Daytime in-board data with independently observed arrivals is still needed for a quantitative accuracy claim. `node tools/audit-live-transit.js captures/*.pb` expects lawful unmodified captures with receive mtimes. Publish aggregate statistics only. |
| 3G · demand | The issue already credits seeded demand, destination and queue pressure, parking/pickup and driving styles. | Exercise weekday/weekend, high demand, deliveries leaving the bay, unreachable destinations, turn changes and repeated game-day transitions. Verify stable economy, throughput, maximum waits and occupancy in both starter and dense worlds. |
| 3H · presentation | `render3d.js` uses `graphTraffic`, `drawFadedTraffic`. `ui.js` has the source chip and traffic overlay. `vehicleassets.js`, `street-cars.js` and `actorassets.js` own appearance and LOD. | Inspect a moving tram, bus and trolleybus under lamps, weather, live replacement, camera switches and close-up. Prevent transient transparency, duplicate meshes or dark route numbers. Check indicators, brake/reverse lamps, wheel distance and visible body against the collision envelope. Measure starter/dense cost, live counters and resource use. |

**Outskirts follow-up.** The central build grid remains 96×96 at 25 m/tile anchored at City Garden (48,48). Exterior geography is streamed and cannot be treated as new construction coordinates. `city-map.js` loads `city-data.js`, `outer-data.js`, `outer-water-data.js`, `outer-traffic-data.js` and `outer-transit-data.js`. Test Obelya, the ring road, outer stops, centre boundary, tunnels and distance routes. The simulated outer service is timetable-derived and separate from live observations. Check `OuterTransit.trip` as seated riders cross renderer ownership. Verify that `prepare` is idempotent while loading, on restore, under initial request failure and when hidden. The new startup incurs earlier parsing and more steady-state CPU and memory. Profile before deciding how to amortize work.

- In `outer-traffic.js` review `pose`, `sample`, `overlaps`, signal cursor and `update`. Check a segment seam at zero, negative and wrapped progress, exact 2-tile bucket boundaries, a neighbour exactly one tile away, empty signal lists and movement between buckets. Add a permanent focused fixture in `tools/test-outer-traffic.js`. Include parked signals, crossing and ID ties. Review a potential redundant `i===0` path in the hint logic.
- To reconstruct the differential, read `git show 390bfdb:game/js/outer-traffic.js` as a separate test-only function under a different name. Create the same network with `tools/traffic-fixture-harness.js`, attach the same timetable at minute 957, run 270 × .1 s, clone mutable fleet rows per copy, and compare every actor ID, x/y, angle, progress, speed, distance, braking, wait reason and traffic cell at each step. The original probe blocked `Math.abs(x + 140) < .2`. Warmed timing discarded the first 30 steps. Keep temporary comparisons outside the shipped app.
- Source generators are `tools/make-roads.py`, `make-tram-routes.py`, `update-signals.py`, `update-transit-routes.py`, `make-transit-calendar.py`, `make-city-map.py` and `make-outer-*.py`. Use the same OSM/GTFS snapshot and recorded hashes, preserve license and route IDs. The last interior junction generation used `python tools/make-roads.py --interior-crossings /path/to/bulgaria-261209.osm.pbf game/js/roads.js`. Check the header, CLI and staged diff before regenerating. No map download is required for resuming the game.

<a id="walking"></a>

## 4. Phase 4 · Walk Sofia

**Current starting point.** Desktop arrows/WASD and simultaneous turning, manual taps, sensor sessions, reduced motion, route guidance, local postcards, the optional north-up map, controller input, stops, rides, entrances and apartment are implemented in varying degrees. Work now on `main` includes `baad06a`, `e7095d1`, `675531f`, `1828f0c` and `21095d8`. The signed beta predates these five commits. Check the feature before replacing any of it.

| Issue area | Files and symbols | Remaining implementation or closure evidence |
|---|---|---|
| Scale and 4A · session | `util.js` `WorldScale`, `render3d.js` `enterFirstPerson`, `exitFirstPerson`, `updateWalkCamera`, `walk.js` `WalkCamera.create`, `ui.js` `enterFirstPerson` / `backFirstPerson` / `exitFirstPerson`, `main.js` Android Back | Audit the scale against [street dimensions](docs/street-dimensions.md), perspective/near/far and collision extents. Record the current camera and selected building before entry, preserve them on return and verify a single RAF owner. Exercise at least 50 entry/exit cycles, denied/late permissions, route jobs, modal/back sequence, blur, hidden tab, GL loss and recovery. No stuck controls, stray route or duplicate listener. |
| 4B · input | `walk.js` `createManualInput`, `createGamepad`, `travelFoot`, `ui.js` `bindFirstPersonControls`, `bindWalkGamepad`, `setWalkOptions`, `game/index.html` and `game/css/style.css` | Check concurrent pointer look and hold, key rollover, focused controls, controller disconnect/dead zones, cancellation and repeated fast tapping. Retain the owner’s walking-speed fix. Current virtual manual target 16 m/s, tap distance 4 m, sensor playback 3.6 m/s, stride .75 m, eye height .208 tile, radius .075 tile. These are presentation settings. Check accepted distances and bob at 30/60/120 Hz and intermittent frames. Manual movement never grants real steps. |
| 4C · native | `android/app/src/main/java/bg/sofianights/app/MainActivity.java`, `android/AndroidManifest.xml`, `steps.js`, `geo.js`, `walk.js` `browserHeading`, `main.js` | Reconcile existing versioned heading sessions with Android pause/resume/destroy and browser absolute orientation. Test late session callbacks, stale or unreliable heading, rotation and wrap, opt-in, denial/revocation, missing sensor, step counter reset, detector duplicates and GPS ledger separation. Use the bridge fixture while hardware is unavailable. Label actual native behavior unverified. |
| 4D · movement | `walk.js` `reason`, `spawn`, `crossingStep`, `recoverAfterWorldChange`, `render.js` `walkableDisc`, `walkPropDisc`, `walkCrossingPlan`, `drivers.js` crossing claims, `outer-transit.js` `reserve`/`release` | Validate the entire sweep including diagonal corners, wall sliding, poles, benches, doors, pedestrians, moving buses, ride platforms, tram tracks, rival structures, water and world edge. Check a claim during signal change, approach from either side and reverse. Revalidate a safe connected recovery point after a move/demolition. Do not push another actor or award a GPS visit. |
| 4E · walking routes | `walk.js` `planWalkRoute`, `acceptRoute`, `updateWalkRoute`, `navigationPose`, `render.js` `pedRoute`, `pedLineClear`, `outer-streets.js` `walkingPath`, `walk-map.js`, `ui.js` `refreshWalkDestinations` | Check whether the graph covers sidewalks, parks, squares, legal crossings and real service doors end to end. Add missing connectors, revision-aware invalidation, bounded expansion and unreachable reasons. The exterior search is a weighted lattice. Do not claim optimality without demonstrating it. Test cancel/reverse, same-segment targets, detours, route drift, no path, world mutation and the seam. Distinguish straight-line menu distances from remaining walking distance. |
| 4F · street/POI | `streets.js` `namedStreet`, `frontage`, `render.js` `entranceOf` / `doorOf`, `ui.js` `openWalkGuide` / `openPostcard` / `refreshFirstPerson`, `ride.js`, `venues.js` | Verify street-name stability, Cyrillic signage, readable labels at night, occlusion and line of sight when multiple doors or stops overlap. Confirm an actionable reachable target before entering. Complete an introductory walk to a bakery, stop inspection and return. Verify local postcard capture/retake/dismiss, no HUD leak or upload. Android preview only until supported local export exists. |
| 4G · access/audio | `street-audio.js`, `audio.js`, `music.js`, `ride.js` `RideAnnouncements`, `ui.js`, `i18n.js`, `render3d.js` `trafficVisible` / `pedestrianRenderCoverage` | Verify footsteps only on accepted movement, distance delay, occlusion, channel limits, mute, PA opt-out, background suspension and no duplicate sounds. Wall filtering currently approximates central occupied plots only. Do not claim measured acoustics. Check font size, touch target size, screen readers, high contrast, reduced motion, mirrored hands, English and Bulgarian. Measure actor selection and culling from the actual eye. |

### Walkthrough to preserve

- In 3D, enter walking mode. Drag to look, use arrow keys or WASD, and open the information button for Street guide. Enable its map checkbox, choose a listed building and follow the route. Options holds secondary controls. The 390×844 route panel was reduced to 159 px. A HUD review found the map nearly touches the home marker in the starting view. Test marker overlap and occlusion at different headings before sign-off.
- Find a served platform. Check correct line and stop prompt, wait/board, window seat, occupied seats, validator, next-stop screen, Bulgarian audio and optional English where clips exist, stop request and safe alight. Verify no simultaneous on-street passenger body. `ride.js` `near`, `busReturn`, `tramReturn`, `surfaceStop` and `vehicle` feed `walk.js` `rideStep`. Through rides were checked on N4, 5, 7, 9 and TM28. Still inspect cab switch, disappearing live observations, blocked final exits, underground-only stops and interrupted rides visually. Never invent location data or unsupported announcements.
- Follow the home icon, enter through the hallway and reach the apartment computer. **Computer → Production → Produce all** starts eligible idle producers. `apartment-ui.js` `showOrders` and `world.js` `productionSchedule`, `startAllProduction`, `startProd` predict yields and end turns. Finished products still need collection. Confirm that repeated clicks do not duplicate jobs. Sofia-local daily missions use `apartment.js` and a midnight boundary. Production uses game turns. Preserve the desk, monitors, outside view, audio, exit and vinyl controls in `apartment-art.js`, `apartment-music.js` and `apartment-ui.js`.
- Enter different banitsa shops, a theatre, NDK and other supported venues. Check staff variants, uniform, typing, stage, service and notice-board lobby. Inspect `shop-visits.js`, `venues.js`, `civic-interiors.js`, `auditorium.js`, `uniforms.js` and `render3d.js`. Confirm people pass through real doors and return to a legal exterior point. Existing venue assets and playable rooms do not guarantee that every city building has an interior.

### Browser evidence that travels with this handoff

The isolated Chromium review used SwiftShader with external requests blocked, first-person entry, Street guide, a kiosk destination, injected game weather and rotation. These are test scenes. Weather is not evidence of real Sofia conditions. The captures precede the final exterior car optimization. They demonstrate specific scenes only.

| Capture | What to compare on the next machine |
|---|---|
| [Guidance](docs/qa/handoff27/guidance.png) | 390×844, active 40 m kiosk direction, home pin and compact controls. Check spacing near the map. |
| [Winter](docs/qa/handoff27/winter.png) | Same route, accumulating white ground and roofs, asphalt tracks and sidewalk definition. Compare the transition into this state. |
| [Night rain](docs/qa/handoff27/night.png) and [landscape](docs/qa/handoff27/landscape.png) | Walkers and umbrellas, warm windows, road readability and 844×390 rotation. The grass and distant street are dark. Evaluate contrast with the scene moving. |
| [Kiosk lighting](docs/qa/handoff27/kiosk.png) | Separate 660×430 rain scene with controls hidden. Verify readable ВЕСТНИЦИ sign and light falling onto the approach. Small paint reflection adjustment followed this capture. |
| [Resident guide](docs/qa/handoff27/resident-guide.png) | Earlier portrait activity panel before shortened labels. Repeat with the current English and Bulgarian wording. |


<a id="environment"></a>

## 5. Phase 5 · environment and graphics

Issue [#13](https://github.com/joelmandell/SofiaNights/issues/13) has 27 checked rows and 78 open. Keep the existing implementation and verify the remaining requirements against it. The 6A–6C headings **inside #13** concern graphics capabilities and memory, independent of the Phase 6 citizen headings.

| Workstream | Existing owner and implementation | Remaining action |
|---|---|---|
| 5A · clocks and deterministic state | `world.js` `Game.endTurn`, `dayTime`, `season`, `advanceEnvironment`, `setLiveWeather`, `save`/`load` and `main.js`. Seasonal offline weights, weather PRNG, temperature, wind, wetness, cover and transition state already exist. | Verify that economy advances only on a turn, visual time only on bounded active ticks and observation age only on the provider clock. Document units, ranges, seed, revision, current/target state and interpolation rules. Compare equal elapsed time at 30/60/120 Hz, midnight and season wrap, rapid turns, pause and reload. Ensure capped catch-up and no render-time RNG perturbing the game. |
| 5B · optional Sofia observations | `weather.js` `SofiaWeather.refresh`, `cancelRequest`, `deliver`, `ingest`, `fresh`, `setFollowing` and `ageText`. `MainActivity.java` `WeatherBridge`, `ui.js` `openWeather`. | Test bad data, unknown codes, size limit, units, future or old observations, missing time, timeout/backoff, repeated visibility changes, cancellation and late results. Preserve restricted HTTPS host, fixed Sofia coordinates, no automatic GPS and optional follow setting. Verify the panel labels observation and receipt times, stale/offline source and provider depth versus gameplay cover, including true zero. |
| 5C · sky and visibility | `render3d.js` `sky`, `drawSky`, sky fragment shader, shared light inputs. `render.js` sky/weather and `world.js` clock. Cyclic sky and wet reflections are in `baad06a`. | Compare dawn, noon, dusk, midnight and polar-looking edge cases at the same city time and location. Match night meaning, cloud cover, visibility and deterministic star pattern across projections. Document RGB, linear-light assumptions and final transfer. Check horizon under pitch changes, no abrupt switching and legible streets. |
| 5D · lights and passes | `render3d.js` `setupShadow`, `lightMatrix`, `shadowPass`, `ensurePost`, `indexNightLights`, `walkerContact`, `gpuSkinWalker`. `environmentassets.js`. `73158ca` improved lamps, entrance spill and fascia. | Document pass order, depth precision, restore target, fallback, texture format and normal transforms. Examine shadow crawl, acne, contact under feet and wheels, signal emissions, glass, SSAO edge halos, bloom and HUD contrast. Verify minimum uniform hardware and skin/CPU/instance variants. Four local analytic pools are currently selected. Check popping and night cost before changing that cap. |
| 5E · material wetness and snow | `world.js` environment storage, `render3d.js` shaders, `snowRoad`, `homeassets.js`, `art.js`, `sprites.js`. `05aaec2` separated provider snow and simulated state. | Reproduce clear cold → snowfall → clear cold → warm thaw → wet → dry. Check ground, roof, pavement, tracks, curbs, foliage and shade in each view. Eliminate snow on windows, lettering, indoor surfaces and moving actors where inappropriate. Verify accumulation with no current flakes, meltwater and drainage. Check wetness on paved surfaces and deterministic puddles only where the material permits. Do not equate snowing with snow on the ground. |
| 5F · wind, precipitation and sound | `render3d.js` `ensureRainRibbons`, `drawRainRibbons`, `ensureSnow`, `drawSnow`, `pushWeather`. `audio.js`, `street-audio.js`, `music.js` and `i18n.js`. | Check world-space continuity while panning and crossing cells, wind direction across vegetation, particles and umbrellas, tier budgets, indoor suppression, storm scheduling, no burst on resume and accessibility settings for reduced motion/flashes. Verify sound toggles, user gesture unlock and no hanging audio or duplicated loops. |
| 5G · seasonal city | `environmentassets.js`, `homeassets.js`, `render3d.js`, `render.js`, `sprites.js`. `e439a16` staggered seasonal transitions, branch placement and blooms. | Match the same tree or plot across seasons, zoom and render modes. Verify all 18 vegetation and 42 furniture recipes, occupancy bounds, planting, shelter and route clearance. Confirm cache invalidation when the season changes and stable identity when weather or camera changes. |
| 5H · player and actors | `ui.js`, `i18n.js`, `actorassets.js`, `citizens.js`, `render.js` and `render3d.js`. Weather affects outdoor choices and wardrobe. | Check readable buildings, signs, crossing prompts, map, weather sheet and service status in both languages and both orientations. Preserve identity, gait and interaction through weather/LOD change and keep the actor in an occupied seat stable until departure. Verify that weather presentation alone cannot modify economy or virtual/physical reward counts. |
| #13 6A–6C · capabilities and memory | `render3d.js` `setQuality`, `resetQualityWindow`, `ensurePost`, context loss handling, `Sofia3D.diag`. `util.js` `SofiaPerf`, `gltf.js` and `posecache.js`. | Inventory every enabled target by real dimensions, format, samples, bytes, extension and fallback. Expose requested/effective quality and degradation reasons. Confirm DPR separation, atomic replacement and full disposal on resize, disable, context loss, mode switch and stop. Quantify transient peaks and sustained use. Test alternating load and recovery. Current automatic resolution observes 45-frame p95 windows with two slow windows down and eight fast windows before recovery. Never label JS submission time as GPU time. |

**Visual quality follow-through.** The owner wants more convincing original Sofia art and people. Focus on the actual production screen. The current roster, reference dimensions, generated models and shaders do not prove exact car replicas or visual parity with a commercial game. Keep model provenance in [street-car-sources.md](docs/street-car-sources.md) and [street-dimensions.md](docs/street-dimensions.md). Inspect the mesh actually selected at each distance and its fallback.

- Cars, taxis, police, buses, old/new trams and livery details use `street-cars.js`, `car-dimensions.js`, `vehicleassets.js`, `wheel-ranges.js`, `verified-wheel-ranges.js`, `tools/build-vehicles.py` and `tools/cars/vehicle.py`. Check roof fixtures, wheel contact and seams in motion. Keep model, door and collision anchors aligned.
- Faces, clothing, fingers, expressions, gait, stance, IK and LOD use `close-people.js`, `pedrig.js`, `posecache.js`, `actorassets.js`, `gltf.js`, `tools/build-close-pedestrians.py`, `tools/build-pedestrians.py`, `tools/peds/human.py` and `tools/actor_export.py`. Use the actual GLBs in Blender before making art claims. See [Phase 2 Blender notes](docs/phase-2-blender-handoff.md), `tools/render-actor-gallery.py` and `tools/build-actor-gallery-sheets.py`.
- Housing, windows, balconies, landmark silhouettes, NDK and St Sofia use `homeassets.js`, `landmarks.js`, `game/assets/models/`, `tools/make-landmarks.py` and `render3d.js`. Inspect near, middle and distant views. Current free-standing starter buildings expose sparse surroundings. Avoid adding decorative blockers that intersect doors, approach routes, roads, platforms or future legal construction.
- Preserve the 76 imported actor assets, true weighted GPU path and CPU fallback. The master’s historical budgets for imported actors are 8 detailed per class per frame, 24,000 triangles per class, 3,000 per imported near body, 24 MiB registry, 12 MiB combined pose GPU cache and two in-flight loads. The owner allows higher detail for modern phones. Check actual controls, memory, fallbacks and frame evidence for any revision and document the new limits. Do not silently drop guards or reduce a test threshold.

<a id="citizens"></a>

## 6. Phase 6 · citizens and daily routines

There is a real resident model. Do not build another one. `citizens.js` is the deterministic roster and planning module. `render.js` still hosts important movement, boarding and interaction state. The visible representative cap is currently **16**. `ACTIVITY_SAMPLE_LIMIT=512` is an aggregate estimation bound and does not mean 512 fully simulated people completed journeys. One virtual day is 420 units of turn-owned game time. Physical trips progress on bounded movement updates. Avoid conflating this clock with the apartment’s Sofia civil date or provider times.

| Issue area | Where to continue | Remaining work and completion evidence |
|---|---|---|
| 6A · ownership | `main.js` frame, `render.js` `updatePed` / `updatePedCore`, `citizens.js` `representatives`, `snapshotLocks`, `reconcile` | Preserve the single update order and finish read-only snapshots. Move remaining controller logic behind a simulation interface incrementally. Audit deterministic PRNG boundaries, bounded substeps and pause. Add an invariant check for a single owner per citizen, finite position, valid activity/goal, building, queue and vehicle. Compare 30/60/120 Hz and camera order. |
| 6B · homes and roles | `citizens.js` `desiredCount`, `activityProfile`, `allocateTies`, `relationships`, `capacity`, `attendance`, `visitorTrip`, `nextVisit` | Retain demographic abstraction, stable fictional IDs and home/study/work continuity. Primary school preference previously used straight-line distance. Rank by reachable walking/travel cost where meaningful and handle reassignment after move, demolition, full capacity or interrupted construction. Check fractional population, growth, shrink, no housing and no jobs. Keep visitors separate from residents. |
| 6C · day planner | `citizens.js` `period`, `populationActivity`, `plan`, `recordEntry`, `render.js` `syncCitizenRoutine`, `deferCitizenTrip` | Check staggered departures, work, school, lunch, errands, evening, rest, weekends and weather alternatives. Bound due work during fast turns. Count planned, travelling, present, completed, missed and rescheduled separately. Preserve home/work lock semantics. Demonstrate a full weekday and weekend with no double transition or false visit. |
| 6D · navigation | `render.js` `beginCitizenRoutes`, `requestCitizenRoute`, `citizenWalkPath`, `startCitizenRoute`, `checkCitizenDestination`, `findCitizenPoseForTarget`, `pedRoute`. Shared `streets.js` and `drivers.js` | Check access to reachable doors from safe frontage. Reuse shared crossing policy. Bound/de-duplicate path jobs and apply fair aging. If cache keys lack a topology, occupancy, approach or policy revision, add it. Validate each reused segment and handle no-path retries without jumps. Check stale paths on custom roads and relocated buildings. |
| 6E · crowds | `render.js` `buildPedGrid`, `nearPeds`, `separatePeds`, `queuePoint`, `joinShopLine`, `leaveShopLine`, `pedServed` and `citizens.js` `conversations` | Scheduled shoppers now queue with other customers in `eb50a76`. Verify all bakery variants, queue turns, sidewalk width, no double slot, cancellation, full lines and fair service. Keep workers outside the shopping line. Compare opposing flows and crowd response to the player. Add two-phase movement proposals if order dependence remains. Visitors in `ec4627a` share choices and departure times, but can separate. Verify regrouping, safe conversation, bench seating, photos and step-aside behavior. |
| 6F · transit | `render.js` `planCitizenTransit`, `planCitizenBusTransit`, `beginPlatformBoarding`, `startPassage`, `networkBusDoors`, `updateTramPassengers`. `drivers.js` seat checks, boarding and `trams.js` service/door manifests | Check mode choice by access, distance, service, estimated wait, capacity and weather. Complete a walk → wait → board → ride → alight → destination with the same ID. Test wrong direction, full vehicle, blocked landing, closing door, missed service, turnback and a live observation replacing a simulated line. Keep one logical owner while boarding, never mutate live vehicles. Replan safely when no direct trip is available. Current resident rail scope is the central board. Do not promise interchanges or full outskirts population. |
| 6G · scale | `citizens.js` representative/aggregate reconciliation and `render.js` route budgets, `main.js` and `SofiaPerf` | Demonstrate the 80-building dense fixture and hundreds of logical travellers. Preserve active boarding and crossing obligations independently of camera. If needed, add coarse trip progress, bounded scheduling and safe promotion. Publish counts for assigned/unassigned, queues, route failures, abandoned trips, transit handoffs, caps, caches and simulation time. Never use an aggregate headcount as journey evidence. |
| 6H · migration | `world.js` `Game.save`/`load`, `citizens.js` `loadTies` / `saveTies` / `readSave` / `writeSave` / `retarget` / `capture` and `save-status.js` | Retain stable building IDs, validate into a draft, protect raw originals and reconcile only after validation. Test old v1/v2 payloads, roads v3/v4/v5, duplicate IDs, malformed/unknown data, quota error, backup failure, retry, reset and idempotent reload. Current passengers resume on foot on a checked surface, and queued residents reacquire a live slot. Document these intentionally transient reservations. Check economic and identity preservation and payload growth. |
| 6I · appearance | `actorassets.js`, `close-people.js`, `pedrig.js`, `render.js`, `render3d.js` and `uniforms.js` | Check seasonal body identity. Current 24 summer and 12 winter looks can still change hair/face across seasons. Review weighted poses and face/hand detail in actual motion. Check uniforms and prop grip in queues, at the keyboard, in doors, and while entering/leaving transit. Mix ages and outfits without changing identity every frame. |
| 6J · observable city | `ui.js` `openCitizenActivity`, `residentGuideSpots`, `citizens.js` `journey` / `buildingActivity`, `i18n.js` | Verify time/day, represented vs total population, live activity vs usual address, simulated labels, arrival counts and building occupancy. Finish any missing selection by visible ID and line of sight in overview/walking. Observe a morning commute, café/banitsa queue and evening return with the guide. Keep aggregates read-only for future systems. Verify EN/BG, both orientations, keyboard, screen reader and no time/economy effects from opening panels. |

**Evidence and limits.** `37c0baf` was checked with a resident taking tram 6 from Pirotska to Macedonia Square, then reaching a kiosk with the same ID. The mixed bakery fixture checked a scheduled resident between two other customers, one counted arrival, reload and demolition. The cadence probe reported 25 normal and 78 rapid arrivals, 15 of 16 representatives arriving in each run, no overbooking. The 80-building save fixture reported 3,221 extra bytes after visit persistence. These are isolated results. Reassess after integration and record an actual complete day, busy stop and disrupted journey.

**Save names to protect.** `sofianights.save.v1` is the active city. `sofianights.save.v1.pre-citizens-v1` stores original migration input and `sofianights.save.v1.pre-road-v5` is the road backup when applicable. `83469df`, `1bee80e` and `87a1d38` added identity, daily visits and recovery status. Do not overwrite an unreadable city with a fresh seed. Verify the original data remains available and a failed write cannot show Saved. Preserve resources, XP, taxes, production, rivals, painted roads, building variants, quests and GPS/step rewards.


<a id="verification"></a>

## 7. Verification once implementation is ready

**No final run on `edc1355`.** The owner deferred expensive testing. Focused findings above are scoped to their fixtures. The full contract suite, multi-seed acceptance, post-checkpoint browser pass, hardware evidence and all stable phase cuts are outstanding. Do not present Beta 32 CI as validation of later commits.

### Minimal reproduction during development

Use only the command needed to choose a fix. Start with a saved episode and a tiny fixture in `tools/traffic-fixture-harness.js`. Match the exact OSM IDs, lane and turn intention. Reproduce in the old revision first. The harness injects helpers into a source string. Keep its markers synchronized if moving functions. The detailed replay is useful for wait causality once a local case passes. These are instructions for later, not jobs running on the original machine.

```bash
mkdir -p dist/handoff27
node tools/replay-traffic.js 480 42 --calendar --summary --sample-steps=1 --contacts=all \
  >dist/handoff27/seed42.log 2>dist/handoff27/seed42.err
node tools/replay-traffic.js 100 1 --calendar --summary --sample-steps=1 \
  --watch-bus=sim:bus:183:shape:1wmedec:0:0 --trace-cell=68,50 \
  >dist/handoff27/return.log 2>dist/handoff27/return.err
```

Read `METRICS`, `MOTION`, `BUS`, `BUS EPISODE`, `RAIL`, `RAIL EPISODE` and `HOTSPOT`. Inspect stderr JSON records where `physical` is true. Keep protective-margin contacts separately. Use `--dense-window=390,410` to inspect just a short interval at 50 ms over the default coarser run. An actor can have the same ID in a later dispatch, so compare start time, actual poses, route and accumulated travel. A different seed or traffic timing may cause unrelated vehicles to arrive. Confirm the original failing geometry in isolation as well as overall progress.

### Combined pass before any stable publication

Run from the root with a clean branch and record the actual commit and environment. These commands are a core set. The exact current YAML and linked issue matrices are authoritative for additional checks. Save failure output and fix the first failure. Do not skip later checks in the final successful run.

```bash
set -euo pipefail
mkdir -p dist/handoff27
git rev-parse HEAD | tee dist/handoff27/source.txt
python tools/verify-version.py
bash tools/run-js-contracts.sh 2>&1 | tee dist/handoff27/contracts.log
node tools/phase2-inventory.js | tee dist/handoff27/inventory.log
python tools/test-pedestrian-target.py
python tools/test-road-generator.py
python tools/test-live-bridge.py
python tools/test-weather-bridge.py
python -m py_compile tools/actor_export.py tools/build-pedestrians.py tools/normalize-skinned-glb.py tools/peds/human.py tools/cars/vehicle.py
node tools/replay-traffic-matrix.js 480 42,0,1,5170,8099 --sample-steps=1 --require-clear | tee dist/handoff27/starter.log
node tools/replay-traffic-matrix.js 480 42,0,1,5170,8099 --sample-steps=1 --dense-city --require-clear | tee dist/handoff27/dense.log
python tools/profile-traffic.py
```

The matrix’s `--require-clear` checks sampled physical overlap, off-road and tram contacts. It does not certify bounded waits, yaw continuity, throughput, door behavior, absence of visual flicker or successful gameplay. Review those separately. A multi-seed run is expensive. Do not use it as an edit/refresh loop. The live smoke `node tools/test-live.js --live` is separate from required offline checks. Network unavailability does not excuse a deterministic regression.

| Area | Targeted starting files in `tools/` for reproducing defects |
|---|---|
| Traffic | `test-traffic.js`, `test-traffic-network-audit.js`, `test-through-crossings.js`, `test-short-signal-storage.js`, `test-junction-strips.js`, `test-crossing-safety.js`, `test-tram-junction.js`, `test-uasg-priority.js`, `test-coach-boulevard-turn.js`, `test-coach-boundary-turn.js`, `test-n4-terminal-circuit.js`, `test-outer-crossing.js`, `test-outer-traffic.js`, `test-outer-transit.js`. |
| Live service | `test-transit-calendar.js`, `test-transit-clock.js`, `test-live-*.js`, `test-tram-eta-*.js`, `test-transit-eta-ui.js`, `test-transit-diagnostics.js`, `test-live-bridge.py`. Inspect actual coverage/age/status and arrival uncertainty, not just row counts. |
| Walking | `test-walk.js`, `test-walk-*.js` including gamepad, directions and packets, `test-ride.js`, `test-ride-returns.js`, `test-apartment.js`, `test-building-visits.js`, `test-street-audio.js`. |
| Atmosphere | `test-weather*.js`, `test-environment.js`, `test-snow-weather.js`, `test-seasonal-canopy.js`, `test-lighting.js`, `test-night-illumination.js`, `test-shader-resource.js`, `test-pedestrian-weather.js`. |
| Citizens and saves | `test-citizen-*.js` includes trials that are still contracts. Prioritize `test-citizen-shop-line.js`, `test-citizen-tram-journey.js`, `test-citizen-bus-journey.js`, `test-citizen-route-jobs.js`, `test-citizen-save-upgrade.js`, `test-visitor-itinerary.js`, `test-save.js`. |
| Graphics assets | `test-imported-actors.js`, `test-pedrig.js`, `test-pedestrian-gait.js`, `test-pedestrian-stance.js`, `test-homes.js`, `test-close-people.js`. Include Blender contact sheets, actual model IDs and CPU/GPU fallback. |

**Browser coverage and CI gap.** [quality.yml](.github/workflows/quality.yml) runs for PRs, dispatch and certain main pushes. [apk-release.yml](.github/workflows/apk-release.yml) uses separate game, street, weather, transit, lighting and interiors jobs. Both call `tools/run-js-contracts.sh`, which discovers `tools/test-*.js` automatically (336 JS test files at pause). The Python commands are explicit. Run the union of both workflows, add the missing cases, and verify generator path triggers. This local Bash command lists the existing Python test invocations in both workflows without executing them.

```bash
grep -hE '^[[:space:]]*python3? tools/test-[a-zA-Z0-9-]+\.py' .github/workflows/{quality,apk-release}.yml | awk '{print $2}' | sort -u
```

- Include `tools/test-game.py`, `test-visual.py`, `test-webgl-context-loss.py`, `test-desktop-arrows.py`, `test-walk-controls-visual.py`, `test-walk-crossing-visual.py`, `test-ride-visual.py` and `test-citizen-bus-journey-visual.py`. Check whether each scene is actually WebGL or the Canvas fallback.
- Wire `tools/test-resident-guide-visual.py`, `tools/test-save-status-visual.py` and `tools/test-walk-postcard-visual.py` into both workflow matrices. Review coverage of weather bridge, weather panel, road generator, desktop arrows, close people, street cars, audio, shop, theatre and apartment checks in both. Add a visible same-ID tram-journey case if missing. Check which older selectors the compact walking panel changed. Keep real interaction assertions.
- **Timing hazard** — editing `apk-release.yml` or `tools/build-apk.sh` on `main` triggers the release workflow automatically. Keep the published version while validating workflow changes on `main`. An existing published tag stops the APK workflow before signing. An unused version starts release checks. Keep version bumps for authorized releases. Keep all existing tests. The original beta attempt [51996237363](https://github.com/joelmandell/SofiaNights/actions/runs/51996237363) exceeded the 75-minute visual job limit. `93ffb32` split the same browser-stage commands into parallel jobs. Verify each group ran, including later additions.
- For actual visual review, capture portrait and landscape, EN/BG, low/auto/high where available, daytime and night, rain/snow and clear weather. Record short clips during motion and inspect them for body clipping, wheel/foot sliding, bus/tram transparency, continuity on camera change, shadow crawl and unreadable text. A nonblank PNG assertion cannot close these.
- Record starter and dense worlds, at least 30 s warm-up and 60 s samples for representative scenes, 5–10 minute dense soak, repeated camera switches, offline start, save roundtrip and recovery. Use `SofiaPerf.report()`, `Sofia3D.diag` and `window.__sn` for local diagnostics. Log p50/p95/p99, actor counts, dropped work, path budgets, draw calls, rebuilds and memory. Distinguish wall frame intervals, CPU submission and GPU timing. Report browser, GPU backend and limitations. SwiftShader is not evidence of Galaxy S24 performance.

<a id="release"></a>

## 8. Release and issue closure after resume

**Published state checked at handoff.** Beta 32 [Android run 52005368400](https://github.com/joelmandell/SofiaNights/actions/runs/52005368400) and [desktop run 52005368226](https://github.com/joelmandell/SofiaNights/actions/runs/52005368226) succeeded at the same commit `93ffb32`. The 60,117,039-byte APK SHA-256 is `88cae6bfecd155e81b5f4da481d80e8cadffd29f8a5892cc3f628077d52ba37f`. Published tag, source, APK checksum, certificate and all eleven asset digests were verified. Desktop archives were extracted/checked and seven screenshots reviewed. Intel Mac only showed the fallback overview. Do not claim first-person verification on that target. At that historical handoff no newer APK was available. The requested interim signed 3.29.0 has since been published and independently verified; see the latest checkpoint above.

1. Fetch `origin/main`, compare tags, release assets, version codes and CI against the exact HEAD. Work directly on `main`. Keep QA changes separate from the final version bump and verify the candidate before pushing it. Confirm the remote SHA after pushing. Never bypass repository rules.
2. Interim `3.29.0` / versionCode 87 was published by the successful [signed workflow 52052942390](https://github.com/joelmandell/SofiaNights/actions/runs/52052942390) at exact `bd7d7d29f8a0d8ae7dd29215843de67c091763ee`. Preserve it; do not rerun or overwrite this published tag. The eventual Phase 3 milestone requires a new unused version with code higher than every published code and its own full immutable verification. The old 55–58 examples are obsolete.
3. Update `VERSION` and `VERSION_CODE` in `tools/build-apk.sh`, `android:versionName` and `android:versionCode` in `android/AndroidManifest.xml`, `window.SofiaNights.version` in `game/js/main.js` and the version summary in `README.md`. Add `docs/releases/v<VERSION>.md` with this phase’s changes and known limits. Include the exact tested source and evidence in the ledger. Verify `python tools/verify-version.py` before pushing.
4. Use the existing [Signed Android APK release workflow](.github/workflows/apk-release.yml). Confirm automatic launch once on the intended SHA. If absent, after checking unused tag and unchanged source, dispatch only once on the intended ref. Inspect `gh run view RUN_ID --log-failed` and fix any failures before retry. The workflow verifies a committed signing identity and `android/signing-certificate.sha256`. Do not rotate credentials, print secrets, reuse tags, replace assets or disable checks. If a failure left a tag or partial release, preserve it and resolve the immutable version conflict.
5. The release must carry APK, APK checksum, `source.txt` and phase notes. Verify the actual downloads and certificate. Match `source.txt` and tag to the workflow **source SHA**, which may differ from a later ledger commit. Use a fresh directory, a known version and exact expected SHA. The example verifies the existing beta and can be adapted for the next version.

```bash
set -euo pipefail
version=3.28.0-beta.32
expected=93ffb32f8d1715d54e5eee69597b333841fc51c9
apk="SofiaNights-$version.apk"
out=$(mktemp -d)
bt="$ANDROID_HOME/build-tools/35.0.0"
gh release view "v$version" --json url,tagName,assets
gh release download "v$version" --dir "$out" --pattern "$apk" --pattern "$apk.sha256" --pattern source.txt
test "$(cat "$out/source.txt")" = "$expected"
test "$(git ls-remote origin "refs/tags/v$version" | cut -f1)" = "$expected"
(cd "$out" && sha256sum -c "$apk.sha256")
"$bt/zipalign" -c -v 4 "$out/$apk"
"$bt/apksigner" verify --verbose --print-certs "$out/$apk" > "$out/signature.txt"
python tools/verify-signing.py "$out/signature.txt"
"$bt/aapt" dump badging "$out/$apk" > "$out/badging.txt"
python tools/verify-version.py --badging "$out/badging.txt"
```

Use the matching source checkout for `verify-version.py --badging`. On macOS `shasum -a 256 -c` can verify the same checksum. The public certificate pin at pause was `908dbcec68db82d32d02e7a0ff2d6c704a45fbe62eea34824d362d9040a72c55`.

6. For requested desktop builds, [desktop-build.yml](.github/workflows/desktop-build.yml) packages `linux-x64`, `windows-x64`, `macos-arm64` and `macos-x64`. Dispatch at the matching source ref while its SHA is stable. The workflow produces artifacts and **does not publish them**. Download within the retention window, check each ZIP’s embedded source, checksum, extraction, offline launch, input and save persistence, inspect native captures, then attach unique new ZIPs and checksums to the matching new release without overwriting existing assets. Windows lacks Authenticode and the Macs lack notarization. See [desktop instructions](docs/desktop.md).
7. Update `docs/living-sofia-progress.md`, `docs/phase-3-results.md` and create `docs/phase-4-results.md`, `docs/phase-5-results.md` and `docs/phase-6-results.md` as those phases close. At the end create `docs/living-sofia-final-results.md`. Include evidence paths that are actually available, build/test commands, versions, source and remote main SHAs, signing check, URLs, release hashes, measurements, failures, owner waivers and pending device/art review.
8. For each issue compare the current live body to the snapshot below and any later comments. Tick fully completed items without erasing others’ edits. Append a concise progress comment with reviewed SHA, reproducible evidence, included release and open items. Close only when the epic’s definition of done is met. Verify GitHub’s saved state. Do not treat already-published betas as four stable releases.

<a id="issues"></a>

## 9. Offline GitHub checklist snapshot

All **442 checkboxes** from the four issue bodies are included below. Each issue lists its remaining work first, followed by the completed items for reference. The identifiers preserve issue-body line numbers on 26 December 2026. Example `11-L267` means issue 11, line 267. Search by text if the issue changes. The original issue wording includes older emulator requirements. The owner permits browser visual review instead. Unverified hardware and release checks stay open.

<a id="issue11"></a>

### Phase 3 · #11 · Living Traffic Simulation

[Live issue 11](https://github.com/joelmandell/SofiaNights/issues/11) · Snapshot rechecked 2026-12-27 07:10 UTC · 121 checked · 5 open · 36 checked since resuming Phase 3.

#### Remaining work for #11

<details>
<summary>3C — Intersections, roundabouts and pedestrian crossings (P0) · 1 open</summary>

- [ ] `11-L281` Resolve intersection deadlock/starvation with bounded waiting/replan and deterministic tie-breaks, never releasing incompatible traffic just to satisfy an arbitrary timeout. Maintain queue bounds and diagnostic reason codes.

</details>

<details>
<summary>3F — Route matching, interpolation and conservative ETA (P0) · 1 open</summary>

- [ ] `11-L356` Follow up with in-board daytime samples and independently confirmed arrivals for quantitative accuracy.

</details>

<details>
<summary>7. Definition of done — initial Phase 3 release · 3 open</summary>

- [ ] `11-L466` Existing JS/game/visual/inventory/save and new deterministic contracts pass; stress results and bounded resource diagnostics recorded. Physical handset and owner art approval distinct from emulator evidence.
- [ ] `11-L467` Update master progress ledger and Phase 3 results with final SHA, exact test commands, scene evidence, remaining limitations, future interfaces and verified release URL.
- [ ] `11-L468` Follow authorized phase release policy in master handover: normal tested main integration, version metadata in all three files, existing signed APK workflow, unique tag, matching certificate/checksum/source SHA, truthful release notes. Do not overwrite tags, rotate key, clear saves or bypass CI. Continue to Phase 4 after release.

</details>

#### Checked items for #11

<details>
<summary>Current implementation progress (main) · 54 checked</summary>

- [x] `11-L196` Add deterministic car destination/demand behavior and curb-bay parking foundations, with traffic regression coverage.
- [x] `11-L197` Add simulated-bus crossing/boarding clearance and safe cancellation when a same-service live observation suppresses its assigned fallback.
- [x] `11-L198` Stage live transport updates at the simulation boundary and test partial-coverage handoffs, occupancy, stale states, and same-service fallback behavior.
- [x] `11-L199` Restore simulated tram stop callbacks for services not represented by a partial live feed; test unknown, empty and stale coverage.
- [x] `11-L200` Add distance-driven wheel motion for 38 verified vehicle profiles, with static fallback for unverified assets and fail-closed metadata checks.
- [x] `11-L201` Keep real streets visible through locked-area mist in the 2D view; verify the draw order and browser before/after.
- [x] `11-L202` Run the complete local quality-workflow contract block against the current source, including the added traffic, transit and asset regressions.
- [x] `11-L204` Separate the initial departures of all 153 simulated buses and reserve exit space on bends. See [the departure audit](https://github.com/joelmandell/SofiaNights/blob/31be2ac/docs/phase-3-results.md#combined-departure-spacing-and-exit-clearance).
- [x] `11-L205` Test X43 departure after a missed signal cycle, including obstruction, slow approach and stop-line phase checks (7917028).
- [x] `11-L206` Verify Praga crossing and return cases for trolleybuses 7 and 9 and bus N4 against opposing trams (990d73d, d55e157). Four 300-second replays recorded zero local bus/tram overlap samples in x 2–11, y 63–75.
- [x] `11-L207` Run all 108 Node contracts at this checkpoint and visually review the Praga and X43 crossings in Chromium.
- [x] `11-L208` Protect the eastbound Dondukov merge and test red-light stops clear of the Krakra rail curve (f238813).
- [x] `11-L209` Test southbound N4 paired reservations and following tram clearance at Positano and Botev (93ca0d4, 88348a5).
- [x] `11-L210` Stage northbound N4 clear of TM40 at Botev and verify continuous movement and green entry (a6a5578).
- [x] `11-L211` Separate receipt, header and vehicle timestamps and reject older duplicate fixes (2492df1).
- [x] `11-L212` Process fresh CANCELED and DELETED trip notices at simulation boundaries and break motion matching on direction or service-day changes (c7d5d05).
- [x] `11-L213` Limit matched live road departures to one aligned simulated vehicle and preserve sibling buses and protected passenger journeys (098e52e).
- [x] `11-L214` Keep unmatched simulated tram departures, spacing and stop events active under partial coverage (8bda210).
- [x] `11-L215` Sweep both line 9 stop lines against six tram services and verify late-entry protection and release at (38.14, 55.04) (60a5ac4, d579576).
- [x] `11-L216` Test N4 against six trams at the northern Botev merge and sweep the westbound stop line against TM20, TM56 and TM22 (54f50b6).
- [x] `11-L217` Check both cab directions at 24 interior tram route ends and review TM56 reversing beside N4 in Chromium (282aecc).
- [x] `11-L218` Cover westbound and southeast Praga turns with rotating coach footprints through rear clearance (93f6834).
- [x] `11-L219` Verify line 1 red-light clearance and late tram arrivals behind N4 and line 9 at Praga (4d8f95f).
- [x] `11-L220` Defer blocked western boundary dispatch and check axle headings on four short return connectors (c32c0e5).
- [x] `11-L221` Test both arrival orders at the route 200 inside turn and clear the three initial long holds (29e541c).
- [x] `11-L222` Stage cars upstream of short straight signal links and reserve their planned exit (f1fdfd6).
- [x] `11-L223` Keep following clearance while the leading truck straddles a fork and cover the two-truck regression (267369b).
- [x] `11-L224` Verify opposing trams on all eleven Vitosha platform paths and continuity at the western join (44aaa69).
- [x] `11-L225` Separate Garibaldi turnout paths and verify crossing priority and TM55 clearance at Vitosha (d011ea1, 6e0bd39).
- [x] `11-L226` Stage N2 clear of the N3 turning path across staggered signals (6e3d38f).
- [x] `11-L227` Reserve the far eastbound rail crossing and keep westbound queues outside the TM33, TM34 and TM55 sweep (e443e16, c9032b6).
- [x] `11-L228` Defer route 200 terminal dispatch while a car holds a conflicting exit reservation and test readmission (f302700).
- [x] `11-L229` Verify the paired terminal signal, line 7 tunnel merge and route 61 short exit regressions in seed 1 (bfbd3cc).
- [x] `11-L230` Keep northbound cars clear of occupied Pirotska crossover stops and test clearance for the tram turnback (45af218, 7704c1f).
- [x] `11-L231` Stage semi-trucks before the short merge and separate the opposing truck lanes (0b7f1db).
- [x] `11-L232` Test a legal diversion around approaching trams on narrow Veslets (30ac147).
- [x] `11-L233` Verify N1 and N3 clearance at the Dondukov fork with sampled turns, Chromium review and four seeded replays (7704c1f, 31ad9ea).
- [x] `11-L234` Count actual movement when measuring long waits at stop lines (6090c6d).
- [x] `11-L235` Verify route 200 and N4 clearance at the paired Botev signals, including a waiting trailer (d577db8, 13db08d, 232faa3).
- [x] `11-L236` Check outgoing lane queues before a truck rounds the bend behind a coach (04fbe80).
- [x] `11-L237` Hold route 79 in its bay while a taxi is alongside (45b1f61).
- [x] `11-L238` Prevent line 7 dispatch into an occupied western turnaround (6e6b023).
- [x] `11-L239` Separate opposing tracks through the Sveta Nedelya platform and measure remaining taper contacts (a9b424a).
- [x] `11-L240` Check route 200 dispatch for red, late green and tram occupancy at Sveta Nedelya (22cb586).
- [x] `11-L241` Check forward motion and heading over 501 poses at the short route 200 origin (5e0f771).
- [x] `11-L242` Verify opposing TM33/34/55 paths at the northern Sveta Nedelya switch and recheck truck clearance and coach dispatch (3a9c092).
- [x] `11-L243` Continue paired tram tracks through the southern Sveta Nedelya join (66447bb).
- [x] `11-L244` Smooth tight coach turns and clipped endpoints across 114 scheduled paths (47dc3f8).
- [x] `11-L245` Check bounded priority for delayed coaches and cars and stage short feeder traffic outside the through lane (34e1108, 2f77837, 98dc3a7).
- [x] `11-L246` Show live, stale and simulated counts by mode and line and verify totals in English and Bulgarian at 360 px (990599a).
- [x] `11-L247` Separate opposing TM28 coaches at Vazrazhdane Square and move the stop sign clear of the turn (32191e0).
- [x] `11-L248` Align seven Botev rail shapes, move through queues to the outer lanes and protect the N4 exit at Positano (d27399a).
- [x] `11-L249` Verify X43 and truck staging at the Dondukov split rail crossing and seven turning services across 801 poses each (79f03e8).
- [x] `11-L250` Check replacement trolleybus dispatch against approaching TM24 and the reserved route 200 exit (79f03e8).

</details>

<details>
<summary>3A — Baseline, graph audit and shared time model (P0) · 6 checked</summary>

- [x] `11-L257` Fetch current main and phase branches, inspect master handover and latest CI; record baseline SHA and version in docs/phase-3-results.md and living-sofia-progress.md. Re-run Phase 2 inventory (76), all JS contracts, game and visual tests. Preserve existing signing identity.
- [x] `11-L258` Document existing coordinate/units contract (tile, metre, seconds, game tick versus UTC source time), VehicleGeometry half-extents versus presentation mesh heights, road/rail masks and current collision APIs. Convert speed/acceleration/ETA only at explicit boundaries.
- [x] `11-L259` Produce network audit: stable edge/node/route IDs, directed connectivity, one-way lanes, roundabout orientation, road classification, intersection/turn restrictions, disconnected components, stop and shape membership, rail crossings, custom-road implications and source dates.
- [x] `11-L260` Use actual source metadata where present; explicitly mark inferred lane/signal/turn defaults. Do not invent OSM turn restrictions or real signal timings. Refresh datasets only through existing generator tools with provenance and review, never during release build.
- [x] `11-L261` Define shared fixed or bounded substep simulation clock independent of rendering and network receive time. Reuse 50 ms substep foundation; define background resume policy with bounded catch-up, not a huge burst of updates or repeated rewards.
- [x] `11-L262` Record baseline metrics for seeded starter and dense fixture: vehicle count, travel distance, stopped time, queue length, invalid footprint samples, route recovery, p50/p95 update time, render calls and memory. Define test fixtures before changing behavior.

</details>

<details>
<summary>3B — Lane-level navigation and smooth movement (P0) · 9 checked</summary>

- [x] `11-L265` Introduce persistent agent ID, stable route/edge/lane/connector reference and travel distance. Avoid array-index identity and render-time randomness. Retain body profile and paint identity across LOD, source and camera transitions.
- [x] `11-L266` Model lane position and legal lane-to-lane transition; ensure right-hand traffic and one-way/roundabout semantics. Validate vehicle class fit (including vans, trucks and buses) with shared road clearance and turn radius.
- [x] `11-L267` Build bounded smooth connector curves or arc-length sampled trajectories at junctions; handle sharp, acute, skewed and near-parallel joins, small segments, U-turns and roundabout entries/exits. Sample pose from same path for board, WebGL and collision; avoid interpolation across a building or a lane change that violates swept envelope.
- [x] `11-L268` Add acceleration, braking and following policies using remaining distance, safe gap, reaction margin, leader speed and legal target speed. Use per-lane sorted indexes and route reservations; do not depend on frame order or visible camera.
- [x] `11-L269` Define lane change decision (only if useful and safe) with front/rear gap, desired lane, turn approach, transition duration and hysteresis. If lane data insufficient, retain safe lane rather than invent unsafe maneuvers.
- [x] `11-L270` Maintain bounded speed and yaw progression through curves. Distinguish an actual safe U-turn from backward interpolation; tests check heading wrap, continuous pose and no unexplained reverse motion.
- [x] `11-L271` Replace visible teleport recovery with legal replan, wait, return/turn or safe retirement at appropriate offscreen depot/boundary. For map edits, finish/leave current edge if safe; preserve identity and explicitly record blocked route. Recovery must not create collision or erase passengers.
- [x] `11-L272` Audit render-only wheel rotation/light states (actual traveled distance, steering/braking, turn signal and headlights); deterministic behavior and correct orientation for imported bodies.
- [x] `11-L273` Test all classes on short and long edges, turns, dead ends, blocked road, custom connections, opposite traffic, repeated view switching and seeded dt variability. Verify roadClear and oriented swept bounds along connectors, not just endpoint.

</details>

<details>
<summary>3C — Intersections, roundabouts and pedestrian crossings (P0) · 6 checked</summary>

- [x] `11-L276` Create connector conflict groups/reservations (proposed spatial conflict zone or equivalent) for incompatible movements; only admit an agent with safe exit room. Release upon physical exit and recover stale reservations safely.
- [x] `11-L277` Use mapped signal controllers when available, inferred controllers explicitly marked otherwise. Add stop-line approach and amber/all-red clearance policy, preserve no-conflicting-green assertion and shared 2D/3D signal phase.
- [x] `11-L278` Uncontrolled junction priority: deterministic yield rules appropriate to simulated graph, safe gap checks and fairness. Avoid asserting complete legal simulation of every real Bulgarian junction without verified metadata.
- [x] `11-L279` Roundabout entry yields to circulating traffic, retains planned reachable exit across the entire ring, handles blocked exit by legal continuation/replan, no crossing the middle or changing direction. Test every reachable entry/exit in selected real and synthetic rings; full-ring, short-gap and heavy-vehicle scenarios.
- [x] `11-L280` Use shared pedestrian intent/crossing occupancy. Vehicles yield to a pedestrian already crossing; pedestrians choose safe gaps and respect signals/rail track vehicles. Validate actual swept paths and avoid actors walking through each other or into vehicles.
- [x] `11-L282` Add focused pure tests for conflict matrix, signal transitions, stop line, roundabout exit lifetime, yielding, occupied crossing and blocked-exit recovery. Include adversarial simultaneous arrivals.

</details>

<details>
<summary>3D — Simulated transport service, stop dwell and boarding (P0) · 9 checked</summary>

- [x] `11-L306` Normalize stable service/run/vehicle/route IDs and directions, ordered stop sequences, shape distances, route variants and layover state. Distinguish public line number from internal GTFS ID; a shared line number does not prove same direction or trip.
- [x] `11-L307` Ensure real road and rail route geometry is respected; route progression monotonic within a trip direction, loops explicitly handled, terminal turnaround/layover legal. Keep tram rail gauge/track alignment and safe platform placement.
- [x] `11-L308` Model stop approach, deceleration, bay reservation, alignment and door anchor. A bus pulls safely toward kerb before stopping; never crosses sidewalk/track to reach a nominal bay. Support multiple buses competing for berth with bounded queue.
- [x] `11-L309` Door/dwell state machine: approach, stop, open, unload, board, close, merge, continue. Doors only open at served stop and near-zero speed; no premature departure while authorized boarding, bounded timeout for blocked boarder, safe recovery when stop unavailable.
- [x] `11-L310` Replace proximity-only boarding with explicit waiting intent (minimal interface now, full itinerary in Phase 6). Assign eligible passengers to actual stop/route/direction/capacity, safe walk to door, remove street representation only when boarding confirmed. Do not choose random passing pedestrians. Add safe alight anchor and conserve passenger state.
- [x] `11-L311` Coordinate simulated buses with road signals, queues, crossing reservations and other vehicles; integrate trams at shared crossing conflict zones. Live observations are presentation inputs, not authority to command actual road users.
- [x] `11-L312` Keep source-aware vehicle colors and unique profiles; readable route numbers/destination indicator, doors and collector/pantograph alignment. Do not misrepresent approximation as exact fleet model. Use Blender if new door/light anchors or body changes are needed; retain 40 existing reviewed vehicle bodies.
- [x] `11-L313` Add deterministic fixtures: approach to correct bay, blocked bay, boarding and alighting, delayed/absent passenger, full capacity, consecutive stops, terminal layover, route direction, track junction, loop and simultaneous stop arrivals. Boarder conservation rather than despawn masking errors.
- [x] `11-L314` Define interface for Phase 6 citizen travel and Phase 10 player rides (#8); do not implement player interiors in Phase 3.

</details>

<details>
<summary>3E — Real GTFS-RT ingestion and partial coverage (P0) · 8 checked</summary>

- [x] `11-L337` Reuse existing SofiaLive endpoint and attribution, `https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions` as recorded in source. Verify actual public availability/terms and source data when connected; offline tests use captured/synthetic fixtures. No paid endpoint, credentials, proxy tracking or new location collection.
- [x] `11-L338` Inspect PB.decode, SofiaLive.parse/mode/routePaths/project/point/match/sample/apply/fresh/covered/list/poll/deliver. Enforce bounded payload/entity/field lengths, timeouts, supported snapshot semantics, finite values, plausible coords/speed/bearing and validated IDs. Reject corrupt or incompatible feed without losing usable state.
- [x] `11-L339` Keep header timestamp, observation timestamp and receive time separately; label absent source timestamp as missing/uncertain rather than an observed fix. Handle duplicate entity/vehicle IDs, out-of-order observations, stale/future stamps, cancellation, trip/route/direction change and transport mode ambiguity.
- [x] `11-L340` Maintain per-mode, route, direction and trip coverage; distinguish complete authoritative coverage from partial observation. A single observed trolleybus cannot suppress every simulated bus; a single tram route cannot erase uncovered lines. Do not duplicate an observed trip with its simulated counterpart. If exact mapping unknown, prefer clearly separated or conservative fallback, document policy.
- [x] `11-L341` Bound track history and route match cache by IDs, age and map revision. Stable vehicle keys across polls; deterministic replacement and stale grace period. Handle reappearance, missing intermediate snapshots, overlapping route variants and data outside active board.
- [x] `11-L342` Preserve current poll cadence as baseline (20 s, 90 s freshness, 6–35 s playback limits observed). Tune only with evidence. Stop polling on background/disabled state, abort in-flight requests safely, exponential bounded retry/backoff, no busy loop. Native bridge and browser fallback share cancellation and generation rules.
- [x] `11-L343` Keep read-only real-world observations separate from simulated service policy, clock, player edits and boarding capacity. Display source label and last-update time; do not claim all real vehicles visible or exact location between observations.
- [x] `11-L344` Optional real-feed smoke (`node tools/test-live.js --live`) remains separate from deterministic required CI. Record actual service status/observed data date if run; don't invent a successful response or block offline release solely on a provider outage.

</details>

<details>
<summary>3F — Route matching, interpolation and conservative ETA (P0) · 9 checked</summary>

- [x] `11-L347` Match successive observations to route shapes using ordered stop/direction metadata, distance along route, heading, plausible speed and continuity; disambiguate loops, branches, crossing shapes and opposite direction. Keep uncertainty score and selected route revision.
- [x] `11-L348` Use a delayed/controlled playback buffer to interpolate along actual path rather than straight chords. Prevent forward extrapolation beyond validated horizon/newest observation unless an explicitly bounded estimated mode is introduced and labeled. No visual shortcuts through blocks, no rail-to-road motion.
- [x] `11-L349` On unmatched or implausible jump, retain last credible pose temporarily and mark uncertain; reacquire on safe connected path, or fade/retire and show new credible observation with clear source status. Never mask a discontinuity as normal motion.
- [x] `11-L350` Smooth heading through route vertices using local tangents and shortest angular path; maintain stopped state and smooth braking into observed stop. Do not drift beyond latest fix or move a vehicle that is confirmed stopped.
- [x] `11-L351` When feed becomes stale, expire observations based on both header and sample age; transition to clear stale/estimated display or simulated service fallback, without duplicate identities or sudden camera-visible teleport. Keep uncovered simulated trips alive.
- [x] `11-L352` ETA service uses remaining along-route distance and ordered stops, not straight-line distance. Account for direction, dwell, confirmed stopped state, traffic delay, conservative speed, uncertainty of playback age, schedule availability and route connectivity.
- [x] `11-L353` Return an estimated range or conservative estimate plus status/age; show unknown when route, timestamp or stop ordering is inadequate. If scheduled timetable available, show separately from predicted time; never imply a guarantee. A delayed vehicle should not gain an optimistic estimate because of a noisy speed sample.
- [x] `11-L354` Test synthetic observations including 90-degree turn, loop wrap, branch ambiguity, missing bearing, same-position dwell, invalid jump, out-of-order update, route reassignment, stale and partial feeds, off-map, reacquisition, midnight and source-time vs game-time difference.
- [x] `11-L355` Add calibration report against available lawful observations (no personal data). Measure along-route error, progress continuity, ETA early/late error where actual arrivals can be observed; report sample coverage and uncertainty. Without verified arrival ground truth, claim only fixture behavior, not real-world accuracy.

</details>

<details>
<summary>3G — Demand, traffic pressure and optional parking (P1) · 6 checked</summary>

- [x] `11-L401` Introduce seeded demand policy by game-time bands (morning/evening peak, quiet night, weekend), zone/destination and available road capacity. Keep traffic population bounded and avoid respawn bursts on clock jumps.
- [x] `11-L402` Record intended trip destination/route class in a minimal transport service contract; allow Phase 6 to replace abstract demand with actual citizen itineraries. Do not build a competing citizen system.
- [x] `11-L403` Measure queue pressure, stop delay, blocked trips, throughput, estimated travel time and congestion per segment/district. No unrequested economic penalties; Phase 8 (#6) consumes aggregate outcomes.
- [x] `11-L404` Implement small safe parking/pickup/delivery vertical slice using validated curb or designated bay, reservation and merge gap. Avoid parking on crossings, tracks, sidewalks, travel lane without policy or inside plot. Keep optional if safety/geometry cannot be validated.
- [x] `11-L405` Add simple behavior profiles (patient/normal, commercial delivery, service vehicle) bounded by same safety contracts; no deliberately dangerous driving mechanics.
- [x] `11-L406` Test multiple seeds over simulated day, capacity peaks, no path, congested corridor, vehicle creation/removal at valid boundary, repeated stop and parking cycles. Optional extra vehicle classes only if proven useful and budgeted.

</details>

<details>
<summary>3H — Shared UI, visual motion and mobile performance (P1) · 8 checked</summary>

- [x] `11-L409` Extend existing transport panel/openTrams and live status chip to show mode, verified public route label, source (observed/estimated/stale/simulated), age and available next stop/ETA. Distinguish no live data from no scheduled/simulated service; no fake exact arrivals.
- [x] `11-L410` Add optional traffic overlay and stop inspector with queue/route/direction and simulated congestion metrics. Explain units and unknown values; accessible colors/text, EN/BG, thumb-friendly portrait/landscape. Keep optional overlay out of normal first-person view unless requested.
- [x] `11-L411` Consume the same canonical snapshot for both renderers, collision checks and pedestrian/boarding. Use read-only pose caching; no per-camera vehicle updates or random profiles. Preserve selected route and camera when switching views.
- [x] `11-L412` Verify moving close-ups in Blender where body/rig/light changes are made and actual game videos on Android emulator: cars through junction, wheels/indicators/brake lights, bus bay/doors, trolley collectors, tram curve, route labels, pedestrians clearing crossings. **Owner-approved substitution:** [Chromium videos and Blender review](https://github.com/joelmandell/SofiaNights/tree/main/docs/qa/phase3-main/motion) in place of emulator verification. No Android run for this check.
- [x] `11-L413` Use existing 40 vehicle profiles, weighted pedestrians, shared geometry and resource limits (<=8 detailed imported vehicles, <=24k imported vehicle triangles per frame, <=3k/body; shared actor decoded 24 MiB, GPU cache 12 MiB, <=2 concurrent asset loads). Do not increase limits without device measurements.
- [x] `11-L414` Optimize per-lane/spatial indexes, graph revision invalidation, route lookup caches, path sampling and snapshot reuse where measured. Avoid full fleet all-pairs scans and full graph rebuild per frame. Bounded queue/track counts, memory stable through view switching, pause and offline/live transitions.
- [x] `11-L415` Report diagnostic metrics: simulated/live/stale by mode and route, match rejects/uncertain tracks, pose discontinuities, queue length, conflict reservations, stops/dwell/boarders, stranded/recovery reasons, ETA availability, substep duration, render budget and memory. No real user GPS logging.
- [x] `11-L416` Compare starter/dense performance to baseline, 100+ vehicle stress and repeated 5–10 min runs. Actual handset target remains >=30 FPS sustained/p95 around 33 ms if hardware available; emulator/Chromium evidence labeled separately, no fabricated performance.

</details>

<details>
<summary>7. Definition of done — initial Phase 3 release · 6 checked</summary>

- [x] `11-L460` Existing road/rail network and saved city intact; shared authoritative traffic simulation, stable agent/run identity, no competing render simulation.
- [x] `11-L461` All traffic and transit movement, safe turn/yield/crossing/roundabout/stop/boarding fixtures pass; visible recovery no abrupt teleport.
- [x] `11-L462` Read-only live GTFS optional, route/trip-aware partial fallback, robust interpolation and stale/uncertain labels; correct no-data behavior.
- [x] `11-L463` Conservative, direction-aware ETA and real/sim/scheduled distinction; no invented arrival guarantee. Record actual observed-feed test when available and label any provider blocker.
- [x] `11-L464` Meaningful simulated demand/traffic pressure and at least one safe stopping/parking or pickup vertical slice if geometry supports it; document deferred optional work.
- [x] `11-L465` Shared UI and actual visual review of road turns, traffic lights, roundabouts, stop boarding, bus/trolley/tram, rain/night and live/offline fallback on Android emulator. Browser test assertions verify real imported model use. Blender only where required for actual asset fixes. **Owner-approved substitution:** [Chromium videos and Blender review](https://github.com/joelmandell/SofiaNights/tree/main/docs/qa/phase3-main/motion) in place of emulator verification. No Android run for this check.

</details>

<a id="issue12"></a>

### Phase 4 · #12 · Walk Sofia

[Live issue 12](https://github.com/joelmandell/SofiaNights/issues/12) · Last issue update 2026-12-26 22:08:03 UTC · 30 checked · 62 open · 22 newly checked.

#### Remaining work for #12

<details>
<summary>Scale, horizon and time-based movement · 2 open</summary>

- [ ] `12-L131` Create documented dimension audit for camera, human, door, awning, bench, bollard, bin, street sign, curb, car, van, bus and tram; check actual rendered extents and collision clearance. Do not silently enlarge/shrink the entire city.
- [ ] `12-L132` Keep perspective, near clipping and horizon stable; audit existing cameraNear/cameraFar/FOV and target/eye computations. Any changed FOV is configurable, validated against mobile frame/visibility.

</details>

<details>
<summary>4A — Baseline and mode/session lifecycle (P0) · 7 open</summary>

- [ ] `12-L265` Fetch current main/branches, verify prior Phase 3 release, inspect relevant CI and native/JS code; preserve local agent work. Record exact baseline SHA, version, tests and screenshots in docs/phase-4-results.md and master progress ledger.
- [ ] `12-L266` Run baseline contracts (traffic, live, walk, phase1, save, assets, pedrig, homes, vehicleassets, posecache, environment, imported-actors, inventory) plus game and visual suite; reproduce source hypotheses above. Capture portrait/landscape actual emulator behavior before editing.
- [ ] `12-L267` Define explicit mode/session ownership: board, 3D overview, entering walking, active walking, paused/modal, exiting, safe fallback. One authoritative simulation tick and one active render path. Enter/exit idempotent and rollback if shader/spawn fails.
- [ ] `12-L268` Snapshot exact overview camera, view preference, selected building and relevant UI state. Cancel construction before walking; close modal cleanly; restore intended previous camera and selection without altering world, building timers or resources.
- [ ] `12-L271` Handle orientation, visibilitychange, pointer cancellation, blur, app background/resume, process restart, WebGL context loss and browser fallback. Stop movement and clear pending steps on suspend, release listeners/resources exactly once.
- [ ] `12-L272` Keep a safe overview or board fallback when 3D unavailable; no black canvas or broken gameplay. Recovery from changed/deleted target or newly blocked area revalidates safe anchor and explains failure.
- [ ] `12-L273` Test 50+ enter/exit cycles, mode switch during loading/permission dialog, orientation changes, back/relaunch/offline, save equality for inspection-only flow and active-view-only frame counters.

</details>

<details>
<summary>4B — Input, touch ergonomics and camera comfort (P0) · 4 open</summary>

- [ ] `12-L297` Track pointer IDs and key states, capture correct pointer per control, support simultaneous walk+look, normalize diagonal magnitude, release only matching pointer/key, clear all on blur/pointercancel/lost capture/visibility. Do not allow world/build gestures through walking controls.
- [ ] `12-L300` Add persistent sensitivity, FOV/comfort setting if measured useful, reduced-motion/head-bob toggle, compass follow/manual toggle, recenter and optional left-handed layout. Defaults preserve existing 1.6 m/s and 2.2 m/s caps.
- [ ] `12-L303` Keyboard handling respects focused fields/buttons; keyup casing and simultaneous keys tested. Optional controller uses same normalized input and cancel rules, not separate movement.
- [ ] `12-L304` Add pure input tests for two pointers, overlapping keys, release order, diagonal speed, touch-look during forward motion, stale generation and focus loss. Inspect actual Android input in landscape and portrait, not only JS calls.

</details>

<details>
<summary>4C — Native heading, step and permission reliability (P0) · 6 open</summary>

- [ ] `12-L330` Audit MainActivity.HeadingBridge/StepBridge/GeoBridge, sensor registration, permission result callbacks, onResume/onPause/onDestroy and WebView navigation origin. Scope native bridge access to trusted bundled game origin; external links open outside privileged WebView where appropriate. No unrestricted remote page access to local bridges.
- [ ] `12-L332` Verify Android rotation vector / geomagnetic fallback and absolute browser heading across upright/flat/tilted phone and 0/90/180/270 display rotations. Reject degenerate/unreliable readings; distinguish magnetic heading and true-north approximation, never claim calibrated precision without measurement.
- [ ] `12-L334` Permission and sensor UX: heading permission request only when needed and supported; steps/activity permission explicitly requested on user toggle; GPS independently opted in. Denied/revoked/unavailable state visible, no repeated permission spam or blocked normal walking.
- [ ] `12-L335` Step sensor: distinguish cumulative counter baseline from delta, reboot/reset, detector duplicates, stale events, bursts and lifecycle generation. Validate expected deltas, no camera catch-up after pause; preserve legitimate existing reward rules and fractional material carry.
- [ ] `12-L338` GPS fixes must remain separate from virtual position. Preserve SofiaGeo place/visit limits and existing ledger, stop/clear subscriptions on disable/permission revoke/background per agreed foreground policy, reject stale/inaccurate/out-of-range fixes where relevant. No automatic location upload or new background location permission.
- [ ] `12-L339` Add native/browser test adapter and deterministic event fixtures; Android emulator rotation and geo/sensor simulation where supported. If real heading accuracy or step sensor unavailable in emulator, record hardware-only pending status, not fake physical sensor result.

</details>

<details>
<summary>4D — Swept player collision, safe crossings and crowd clearance (P0) · 8 open</summary>

- [ ] `12-L372` Extend endpoint checks to swept disc movement or adaptive conservative substeps. Compute earliest collision along displacement, including corner grazing, narrow passage, dt spikes and moving vehicle relative motion. Do not allow tunnelling or teleport through obstacles.
- [ ] `12-L373` Use broad-phase spatial index and narrow-phase geometry; reuse Phase 3 canonical vehicle poses and class extents, eliminate legacy duplicate sources only after proving current graph traffic covers them. Bound work per tick and use snapshot consistency.
- [ ] `12-L376` Semantic surface classification: sidewalk, plaza, park path, crossing, carriageway, rail bed, blocked/private plot, curb and safe stop platform. Use existing StreetGeometry/RailGeometry with explicit provenance; never infer actual real-world pedestrian legality solely from decorative road art.
- [ ] `12-L377` Crossing gate uses Phase 3 pedestrian intent, signals, vehicle arrival/clearance and active reservation. On approaching hazardous crossing, stop with clear reason and allow safe crossing when permitted. If already in crossing, allow safe completion/recovery without teleport. Manual player cannot force incompatible reservation; no real road safety advice implied.
- [ ] `12-L378` Spawn search must evaluate full disc, safe surface, nearby dynamic traffic, connected route to intended target and camera clearance. Bounded deterministic search and score; if no safe anchor, stay overview with useful explanation.
- [ ] `12-L379` If current area becomes occupied during building change or simulation, hold and seek nearest safe connected point with explicit recovery, not jump through buildings/rails. No duplicate player/camera entity or changes to world occupancy unless required by shared crossing contract.
- [ ] `12-L380` Audit physical scale and camera visibility near large imported vehicles/awnings; fix asset or collision mismatch coherently rather than globally shrinking player radius.
- [ ] `12-L381` Add fixtures for diagonal corner, narrow passage, rival plot, bench/bollard/door, bus bay, stopped/moving car, tram crossing, blocked route, dense pedestrian crowd and safe spawn near target. Include continuous sweep across sampled dt values and negative/backward movement.

</details>

<details>
<summary>4E — Virtual pedestrian graph and wayfinding (P0) · 6 open</summary>

- [ ] `12-L427` Create connected walkable path network from sidewalks, crossings, plazas, parks, existing safe building frontage and stop anchors. Stable node/link IDs and graph revision. Links have distance, surface/access policy, crossing ID, clearance, temporary closure and optional cost.
- [ ] `12-L428` Connect arbitrary safe player point and target to nearby reachable graph nodes; reject disconnected target with reason and alternative. Do not fall back to straight path through occupied tile/building/road.
- [ ] `12-L429` Bounded A* or equivalent with admissible distance heuristic, deterministic tie break and limited expansions/time budget. Cache by graph revision, start/goal and policy; cancel stale jobs on new target/exit. Use hierarchical extension seam for Phase 9 regions without implementing large-map streaming now.
- [ ] `12-L431` Advance route by projected progress with tolerance and hysteresis; recompute when player deliberately deviates or network changes. Avoid replan every frame, oscillating route or arrow pointing through walls. At blocked crossing show "wait" rather than demand unsafe move.
- [ ] `12-L433` Destination types: own completed building, landmark, public stop, park/square, street point or safe map marker. Map/POI positions stable, target anchor matches actual facade orientation and safe approach; revalidate after building move/demolish/closure.
- [ ] `12-L435` Add deterministic fixtures: start/goal same segment, corner route, crossing, blocked door, moved target, unreachable target, loop, alternate path, graph revision, repeated cancellation and route progress. Compare path length to actual graph distance in metres.

</details>

<details>
<summary>4F — Street identity, POIs and contextual interaction (P1) · 8 open</summary>

- [ ] `12-L481` Centralize street label selection near player using StreetGeometry.namedStreet and frontage/segment proximity with hysteresis so junction labels do not flicker. Distinguish unknown street, square/park and intersection.
- [ ] `12-L482` Audit street sign mesh/decal height, Cyrillic glyph coverage, text contrast, orientation, occlusion, physical placement and first-person legibility. Use actual signSites/asset geometry and reviewed source names. Preserve existing labels in board/overview.
- [ ] `12-L483` Introduce small POI registry/view adapter keyed by existing building ID, landmark/place ID or stop ID. Expose kind, localized display name, safe approach anchor, visible/accessible status and supported interaction; not a new city database.
- [ ] `12-L484` Improve entrance anchors shared by visual frontage, citizen queue, player approach and future interior templates. Cache by building ID, variant, orientation and graph/occupancy revision, not coordinates alone. Preserve saved plots and do not route into forbidden building interior.
- [ ] `12-L485` First-person targeting uses ray/pick test or screen-space proximity with line-of-sight and distance validation; identify actual target (not a hidden building behind wall). Clear highlight on move/exit, no expensive per-frame full-world picking.
- [ ] `12-L488` Add compact discoverable points and tutorial: walk to selected bakery, inspect facade, route to stop or landmark, return overview. No mandatory navigation or permanent overlay; user may dismiss tutorial.
- [ ] `12-L489` Define future interaction interface with safe entry anchor for #8, but no full interiors, shop purchases or player boarding in Phase 4.
- [ ] `12-L490` Visual checks at eye level: all three bakery variants, representative homes, 24 landmarks sample, readable sign, parked/moving car, bus/trolley/tram, park furniture, snow/rain/night. Use Blender for actual needed anchor/mesh fixes, not speculative art replacement.

</details>

<details>
<summary>4G — Audio, accessibility and performance (P1) · 6 open</summary>

- [ ] `12-L494` Footsteps follow accepted distance/stride and selected surface, stop when blocked/suspended; no duplicate looping sounds, no audio on hidden app, no autoplay before permitted gesture. Crossfade ambience smoothly and preserve independent music/SFX mute.
- [ ] `12-L496` UI localizations and Cyrillic font correctness; meaningful status labels for sensor unavailable/stale/disabled, blocked path, route unavailable, virtual vs GPS and mode exit. Verify portrait/landscape safe areas and no control overlap at smallest supported viewport.
- [ ] `12-L497` Culling/LOD audit uses camera eye and actual view direction in walking mode, not stale overview cam.dist or target. Keep appropriate near detail and readable signs; avoid visible actors popping or missing behind turns. Preserve Phase 2 imported budgets, GPU skinning/fallback and shared asset registry.
- [ ] `12-L498` Maintain only active renderer; bounded render target, actor buffer and navigation caches; discard route/interaction scratch data on exit; handle context loss and memory pressure. No additional unbounded texture/mesh atlas for minimap/HUD.
- [ ] `12-L499` Use SofiaPerf diagnostics to separate wall frame intervals, JS submission time, route computation time, input processing, collision queries, cache bytes and actual process PSS. Do not equate any single counter with phone GPU execution.
- [ ] `12-L500` Measure baseline and final dense fixture on same emulator settings and physical device if available. Initial handset target from Phase 1 >=30 FPS sustained/p95 around 33 ms; 60 FPS stretch. Record hardware, exact APK/SHA and thermal context; do not claim emulator is handset performance evidence.

</details>

<details>
<summary>7.3 Android emulator and physical-device verification · 6 open</summary>

- [ ] `12-L590` Locate authorized isolated AVD (previous Phase 2 ledger records API 34 Pixel 6 / shibboleth-api34; use actual available emulator). Install SDK platform 35/build-tools 35.0.0 as needed, JDK and existing signed build tooling.
- [ ] `12-L591` Build exact candidate, verify metadata and pinned signing certificate; upgrade existing compatible test APK using adb install -r, do not clear user saves or uninstall personal app.
- [ ] `12-L592` Test actual app UI through touch input, rotation, background/foreground, Android back, permission dialog denial/revoke, offline launch, manual walk, route to landmark and return. Exercise native sensor simulation only on test emulator; test real sensor adapter with fixture when unavailable.
- [ ] `12-L593` Capture actual screenshots/videos, logcat (redact personal data), meminfo, diagnostics and source/version evidence; inspect for JS/native crash, ANR, duplicate listeners, stuck movement, UI overlap, rendering failure and clipping.
- [ ] `12-L594` Compare same fixture before/after, 30 s warm-up + at least 60 s samples per scenario, dense 5–10 min soak and repeated mode switches. Physical handset test separately records actual compass/step/GPS accuracy, thermal/frame behavior if device available. Do not infer physical sensor accuracy from emulator.
- [ ] `12-L595` If emulator or signing unavailable, record exact blocker and continue independent development; do not claim release-ready or publish without required functional emulator gate. Physical handset/owner visual approval may remain pending as allowed by master plan, explicitly disclosed.

</details>

<details>
<summary>10. Definition of done — initial Phase 4 release · 9 open</summary>

- [ ] `12-L665` Complete actual gameplay loop in signed emulator candidate: select existing neighborhood/building, enter safe walking, move/look without sensors, route to bakery/landmark, inspect street/stop, safely cross, exit and restore overview.
- [ ] `12-L666` Smooth, predictable manual and optional step/compass controls, simultaneous look/move, cancellation, orientation, reduced motion and clear sensor status. No involuntary movement/reward from stale or disabled callbacks.
- [ ] `12-L667` Swept movement, safe spawn/recovery and shared Phase 3 crossing/vehicle/crowd clearance tests green. No known critical camera clipping, tunneling or unsafe forced traversal.
- [ ] `12-L668` Virtual routing uses validated walk graph with next instruction, metres, clear/replan, no-path handling and actual facade/stop anchors. No GPS permission required.
- [ ] `12-L669` Readable Sofia street names, contextual exterior interaction, source-aware transit info, mobile EN/BG HUD, local audio and accessibility settings; no full interior/purchase/ride requirements yet.
- [ ] `12-L670` World and existing save/geo/steps accounting preserved; old/new compatibility, no duplicate simulation/render loop; resource/queue/cache diagnostics within documented budgets.
- [ ] `12-L671` All prior/new JS, inventory, game, visual and save contracts green. Actual Android APK upgrade, portrait/landscape, offline, pause/resume, back and sensor-denial visual tests documented; Blender inspected for changed assets. Physical-device sensor/frame measurements and owner approval reported separately.
- [ ] `12-L672` Update phase ledger with exact final SHA, CI run, actual screenshots/videos, test results, limitations, optional future tasks, release URL and checksum.
- [ ] `12-L673` Follow existing authorized master release procedure: normal tested main integration, version metadata in build-apk.sh/AndroidManifest.xml/main.js, unique tag, signed APK through pinned certificate workflow, verify release checksum/source and phase-specific notes. No force push, save clear, key rotation, duplicate tag or bypassing tests. Continue Phase 5.

</details>

#### Checked items for #12

<details>
<summary>Scale, horizon and time-based movement · 1 checked</summary>

- [x] `12-L133` Use time-based smoothing rather than fixed per-frame factors; define dt bounds and motion behavior for interrupted frames. Test 30/60/120 Hz equivalent input, not hardware performance claims.

</details>

<details>
<summary>Current implementation progress (main) · 7 checked</summary>

- [x] `12-L252` Add an EN/BG reduced-motion walking control, defaulting to the system preference and persisting separately from the gameplay save.
- [x] `12-L253` Detect stale compass input, return to manual heading, and reject nonfinite or regressing sensor timestamps.
- [x] `12-L254` Allow walking across empty rival-owned land while blocking the actual rival building footprint; add focused collision and economy-preservation coverage.
- [x] `12-L255` Render rival buildings in the shared WebGL city with footprint-aware chunk/cache invalidation; verify removal and restoration in the browser visual suite.
- [x] `12-L256` Verify reduced-motion controls in the full browser game at English/Bulgarian portrait and landscape sizes, including manual movement and persistence across reload.
- [x] `12-L257` Install a signed local QA APK over the existing Android API 34 emulator app and inspect the WebGL overview and first-person controls; exercise manual movement and the reduced-motion toggle.
- [x] `12-L258` Run focused walking regressions and the full local quality-workflow contract block, including reduced-motion and rival-territory tests.

</details>

<details>
<summary>4A — Baseline and mode/session lifecycle (P0) · 2 checked</summary>

- [x] `12-L269` Add session generation/token for async permission callbacks, route jobs and native sensor packets; stale callbacks from previous sessions cannot re-open walking, move camera or change rewards.
- [x] `12-L270` Define Android back order: close current interaction/modal, clear route if appropriate, exit walking, restore overview, existing app back behavior. No trapped mode or accidental building demolition.

</details>

<details>
<summary>4B — Input, touch ergonomics and camera comfort (P0) · 5 checked</summary>

- [x] `12-L296` Implement independent movement and look channels with a single input router. Support existing forward/back buttons; optional compact analog movement pad and drag-to-look zone, keyboard WASD/arrows, optional mouse/controller if available. Preserve default simple controls.
- [x] `12-L298` Resolve manual input versus step queue policy: manual takes priority, stale pending movement discarded, validated real-step rewards still accounted once independent of camera. No step backlog teleport or artificial rewards from analog/keyboard.
- [x] `12-L299` Use acceleration/deceleration curves and bounded per-update displacement; comfortable turn/pitch interpolation, stable horizon, optional left/right strafe if validated against collision. No uncontrolled camera drift when fingers released.
- [x] `12-L301` Head bob based on actual travelled distance, not time when blocked; fade to neutral at stop, avoid exaggerated vertical motion or roll. Footstep audio matches actual movement.
- [x] `12-L302` Prevent screen scrolling, unwanted selection, pinch or double-tap side effects in walk mode, while allowing normal interaction panel scroll. Respect system safe areas, cutouts, navigation bars and short landscape heights.

</details>

<details>
<summary>4C — Native heading, step and permission reliability (P0) · 4 checked</summary>

- [x] `12-L331` Define versioned local heading packet with angle, source, monotonic timestamp, accuracy/status, display rotation and active session generation (or equivalent validated metadata). Native and browser adapters convert to common north/east convention.
- [x] `12-L333` Implement source arbitration: prefer recent reliable native input; browser only if native unavailable/stale and authorized; manual remains available always. Do not let a delayed older packet override newer target or cause abrupt flip. Smooth shortest-angle wrap, stable recenter and offset.
- [x] `12-L336` Clarify whether explicitly enabled pedometer continues while walking mode exits (existing behavior) versus app background (foreground sampling policy); no unintended consent revocation or reward from disabled delayed callback. Fix Steps.update/grant policy with existing compatibility tests and document any behavior change.
- [x] `12-L337` Maintain onStep as validated movement event separate from reward grant. Camera steps consume bounded queue; manual/simulated movement never calls grant. No duplicate reward from multiple sensors, UI taps, reentry or emulator test hooks in production.

</details>

<details>
<summary>4D — Swept player collision, safe crossings and crowd clearance (P0) · 3 checked</summary>

- [x] `12-L371` Define collision contract from shared world and Phase 3 pose snapshots: world bounds, occupied/blocked plots including rival, building footprint, solid props, moving vehicle oriented rectangle, rail conflict and player disc/capsule. Separate decorative art from actual obstacles.
- [x] `12-L374` Define wall response (stop or tangential slide with bounded iterations). Slide only if safe along boundary; preserve intended movement and don't replay blocked steps. Avoid getting permanently stuck on corner due to tiny floating-point errors.
- [x] `12-L375` Pedestrian clearance: soft separation/steering or safe stop with bounded crowd interaction, no camera inside people, no pushing NPCs into lanes. Coordinate Phase 6 shared navigation instead of inventing new citizen behaviors. Use actual visual body envelope and action accessories where sensible.

</details>

<details>
<summary>4E — Virtual pedestrian graph and wayfinding (P0) · 4 checked</summary>

- [x] `12-L426` Inspect existing Renderer.pedRoute, walkable/disc, nearPeds, doorOf, StreetGeometry.frontage/namedStreet and Phase 3 graph/crossing interfaces. Extract pure/shared walk graph or adapter where practical; avoid duplicating per-renderer routing or prematurely rewriting world simulation.
- [x] `12-L430` Route output: ordered waypoints and semantic steps, remaining metres, approximate virtual walking time, next-turn/crossing instruction, current segment and reason for pause. No automatic external navigation or real GPS requirement.
- [x] `12-L432` Optional route overlay/minimap uses same graph; arrow points along next reachable segment, not straight at destination if obstacle. Use accessible text/icons and EN/BG street/landmark names; clear route action and destination selection from overview/map or inspect panel.
- [x] `12-L434` Keep route guidance optional; user can explore freely, decline route, reverse direction or return to overview. Do not implement forced auto-walking by default; optional accessibility guided mode requires same collision and crossing gates.

</details>

<details>
<summary>4F — Street identity, POIs and contextual interaction (P1) · 2 checked</summary>

- [x] `12-L486` Context action: inspect building/landmark/stop, view existing game detail, set route or clear route. Stop shows Phase 3 source-aware simulated/live ETA and direction, unknown when data unavailable. No claim of actual shop opening hours or real fare.
- [x] `12-L487` Optional photo mode captures game canvas locally with HUD toggle and clear user action, no real camera permission or upload. Preserve existing photo/geo reward semantics; inspecting or photographing virtual landmark cannot duplicate actual GPS visit.

</details>

<details>
<summary>4G — Audio, accessibility and performance (P1) · 2 checked</summary>

- [x] `12-L493` Inspect existing audio.js/music.js and mute/settings. Add bounded local ambience layers (footsteps by surface, nearby traffic, tram/bus, birds, wind/rain) using original or properly licensed assets; use Web Audio spatial pan/attenuation or simple supported fallback.
- [x] `12-L495` Add accessibility controls: large touch targets (initial aim at least 48 dp where feasible), high-contrast and text labels, reduced-motion/head-bob off, sensitivity, optional left-handed controls, manual mode without physical steps/compass. Accessible interaction announcements throttled; do not update aria-live every frame.

</details>

<a id="issue13"></a>

### Phase 5 · #13 · Sofia Atmosphere Engine

[Live issue 13](https://github.com/joelmandell/SofiaNights/issues/13) · Last issue update 2026-12-26 22:08:05 UTC · 27 checked · 78 open · 27 newly checked.

#### Remaining work for #13

<details>
<summary>5A — Unified environment state and deterministic weather (P0) · 6 open</summary>

- [ ] `13-L201` Fetch current main/branches; verify Phase 3/4 release evidence, existing CI and active agent work. Record exact SHA, version, tests and baseline screenshot/motion samples in docs/phase-5-results.md and living-sofia-progress.md.
- [ ] `13-L202` Re-run prior contracts, actor inventory and game/visual tests; reproduce audit hypotheses. Record same-camera baseline under clear/rain/snow/night, low and high tier.
- [ ] `13-L203` Define EnvironmentFrame units, finite bounded fields, revision, source status, serialization/defaults and invalid-data policy. Distinguish graphics preferences from simulation state.
- [ ] `13-L204` Separate game clock, visual phase and external UTC. Preserve Game.t, endTurn, taxes, production and saved plots. Add compatible defaults and migration/rollback tests.
- [ ] `13-L207` Continuous cloud/fog/precipitation/wind/temperature/light targets; dt-invariant exponential interpolation or bounded change rate. Prevent abrupt sky, snow or wetness pops; avoid two uncontrolled transition particle pools.
- [ ] `13-L209` Test equivalent elapsed time at 30/60/120 Hz, midnight rollover, pause/resume, rapid condition toggles, save/reload and semantic parity across views.

</details>

<details>
<summary>5B — Optional live weather, source provenance and lifecycle (P0) · 3 open</summary>

- [ ] `13-L213` Reuse Open-Meteo URL and fixed Sofia coordinates already in weather.js; verify actual provider schema, licensing/attribution, units and optional fields. No player GPS request or new location collection.
- [ ] `13-L219` Protect native bridge trusted game origin and HTTPS host allowlist, callback ID and lifecycle. No arbitrary URL fetch, precise user location logs or new background permission.
- [ ] `13-L221` Fixtures for malformed JSON, unknown code, missing/old/future timestamp, invalid units, NaN/infinity in direct object injection, timeout, duplicate/late callback, denial, disabled mode, clock rollback and offline startup. Real endpoint smoke optional, not required for offline CI.

</details>

<details>
<summary>5C — Shared sky, solar cycle, fog and color management (P0/P1) · 7 open</summary>

- [ ] `13-L264` Pure shared day/night curve for directional light, sky/ground ambient, horizon, cloud cover, visibility and night factor. Preserve Game.dayTime/nightFactor meaning; continuous cyclic midnight endpoints.
- [ ] `13-L266` Audit SKY_FRAG gradient, camera basis, sun/moon/stars/cloud motion, world orientation and horizon. Stable sky during turning, orbit and aspect ratio changes; no seam or sudden rotation.
- [ ] `13-L267` Cloud/fog/rain/snow/storm continuously alter palette, ambient and visibility. Fog via bounded distance attenuation (e.g. exp(-density*distance)); document coordinate units. Nearby crossing/signs stay readable.
- [ ] `13-L268` Same semantic palette in 2D skyColors/drawSky/night tint and WebGL; not pixel-identical, but no contradictory conditions at same state.
- [ ] `13-L269` Deterministic star/cloud pattern and shared wind-driven motion; no per-renderer random re-roll.
- [ ] `13-L270` Document existing vertex RGB, lighting space and composite conversion. Avoid double gamma/tone mapping on imported meshes/landmarks; compatibility adapter as needed.
- [ ] `13-L271` Tests: finite normalized direction, cyclic curves, night readability, extreme fog, shader precision/fallback, same-frame semantic parity and stable camera orientation.

</details>

<details>
<summary>5D — Render pass architecture, shadows and local illumination (P0/P1) · 12 open</summary>

- [ ] `13-L293` Map VERT/FRAG, PED_GPU_VERT/PED_SKIN_VERT, INST shaders, SKY_FRAG, DEPTH, AO, BRIGHT, BLUR, POST and decals into pass graph. Preserve imported actor shaders and WebGL1 fallback.
- [ ] `13-L294` Each pass declares dependencies, target format/size, enable condition and fallback. Separate capability, user setting and effective quality; never sample missing/incomplete textures.
- [ ] `13-L295` Stabilize directional shadow projection (e.g. light-space center snapped to texel grid), tune constant/slope bias and PCF softness to avoid acne, shimmering and detached shadows. Inspect moving-camera and low-sun captures; no blind shadow-map increase.
- [ ] `13-L296` Audit shadow casting/receiving for static meshes, dynamic vehicles, weighted people, procedural people, instanced actors and decorations. Add bounded contact shadow decals or weighted shadow path where absent; feet/wheels grounded, no duplicate darkening.
- [ ] `13-L297` Separate main shadow, contact fallback and AO. If highp/FBO unavailable, use projected/contact or no shadow without gameplay loss. Handle valid light clip coordinates and safe texel uniforms.
- [ ] `13-L298` Coherent emissive anchors for street lamps, shop windows, pharmacy signs, traffic lights, headlights, brake lights and route displays; preserve negative emission snow-shedding compatibility.
- [ ] `13-L299` Low-cost local street/vehicle illumination: bounded nearest-light selection, stable priority and hysteresis, analytic ground decals or small light arrays within uniform limits. Lamps illuminate surroundings, not just bloom dots. No hundreds of per-fragment lights.
- [ ] `13-L300` Coordinate Phase 3 light states and Phase 4 walking readability. Preserve red/green/amber distinction, route signs and crossings in fog/glare.
- [ ] `13-L301` Audit normalized normals, inverse-transpose for nonuniform model transforms, tangent frame near degenerate axes and directional lighting. Replace reversed-edge smoothstep with defined inverse form (1-smoothstep(15,46,distance)).
- [ ] `13-L302` Improve AO depth reconstruction and blur edge preservation where measured needed; no sky halo or black silhouettes. No AO allocation/execute when disabled.
- [ ] `13-L303` Conservative bloom threshold/strength and consistent tone mapping; no washed-out signage, faces or windows. Base scene remains readable when bloom/grade disabled. Optional eye adaptation bounded/comfortable.
- [ ] `13-L304` Compile/test variants on Chromium and actual emulator WebView; force missing depth/highp/instancing, incomplete FBO, context loss and direct-render fallback. Measure actual pass costs before increasing quality.

</details>

<details>
<summary>5E — Material semantics, rainfall, wet surfaces and snow (P0/P1) · 6 open</summary>

- [ ] `13-L355` Add compact optional material semantics compatible with existing narrow GLB/interleaved mesh formats: masonry, glass, asphalt, pavement, roof, soil, foliage, metal, skin, cloth, emissive/sign, snow-shedding. Prefer small masks/descriptors to PBR rewrite; preserve legacy RGB/_EMISSIVE and all assets.
- [ ] `13-L357` Liquid precipitation and melt increase wetness; drain/evaporation reduce it. Snow requires actual snowfall and suitable temperature, not merely cold reading. No stale-feed accumulation; all values finite and bounded.
- [ ] `13-L360` Snow on roofs, ground, appropriate branches/furniture via eligibility, exposure, normal and shelter. Keep windows/signs visible, no floating snow over sloped roofs or indiscriminate white people/cars.
- [ ] `13-L361` Shared 2D/3D surface masks and quantized coverage; bounded sprite/mesh cache. Avoid full chunk rebuild each frame when wetness changes; uniforms/quantized overlays instead.
- [ ] `13-L362` Test cold clear, rain→dry drainage, snow→mild thaw, mixed precipitation, freeze-thaw policy and view switching. No unrequested economy penalty.
- [ ] `13-L363` Inspect actual representative roof/glass/bakery/tram/pavement/park/weighted pedestrian under clear/wet/snow/night. Use Blender for genuinely needed material/anchor fixes, not blanket color correction.

</details>

<details>
<summary>5F — Particle systems, wind, storm safety and ambience (P1) · 4 open</summary>

- [ ] `13-L405` Cap by tier/intensity, not world size. Reuse typed buffers/pool slots; avoid excessive overdraw and per-frame array churn. No particle swarm or screen-filling glare.
- [ ] `13-L406` Optional bounded splash/ripple/leaf/drift effects where visible and measured. Approximate shelter/roof/ground clipping only where meaningful; no collision for every drop.
- [ ] `13-L409` Weather ambience (rain, wind, distant thunder, snow hush) using original/licensed audio. Existing audio.js/music.js interfaces, bounded loops, gain crossfade, mute, pause/resume and gesture activation. No duplicate AudioContext/loop on mode switch.
- [ ] `13-L410` Test deterministic effect schedule at variable dt, weather swaps, camera jumps, resize, hidden/resume, low tier, mute and offline; inspect emulator motion clips.

</details>

<details>
<summary>5G — Seasonal vegetation, parks and recognizable streets (P1) · 3 open</summary>

- [ ] `13-L417` Shared appearance descriptors and cache keys across board/WebGL/preview, day/night/snow masks. Key by species/variant/season bucket/LOD, not continuously changing time.
- [ ] `13-L418` Review gardens/squares/flower beds, benches/planters/bin/bollard/shelter/fountain; preserve path/road/rail clearance and visible signage. Optional stylized seasonal water appearance, no claim of actual seasonal operation.
- [ ] `13-L420` Actual Blender review of changed assets and same-tree overview/walking shots across four seasons. Keep Sofia style, not photorealistic scope expansion.

</details>

<details>
<summary>5H — Weather-aware behavior, UI and accessibility (P1) · 7 open</summary>

- [ ] `13-L425` Small shared weather policy for existing traffic/walking and future citizens: optional modest conservative simulated speed/dwell changes, coats/umbrellas and leisure choices. Document bounds; no separate simulation.
- [ ] `13-L426` Preserve road clearance, crossing conflict rules, step speed/rewards and arrival uncertainty. No random crashes, arbitrary economic penalties or mandatory difficulty; real GTFS remains read-only.
- [ ] `13-L427` Reuse stable actor identity, season selection and weighted umbrella/photo IK; smooth clothing/accessory transitions and avoid per-frame model identity churn.
- [ ] `13-L428` Weather/time settings sheet: mode/source/age, game condition, season, quality and accessibility. Optional non-rewarding sandbox preview must not modify economy clock, production or real rewards.
- [ ] `13-L429` Readable walking HUD, signs, stop info and build previews in all atmospheres. DOM UI unaffected by weather/tone map; EN/BG and accessible labels.
- [ ] `13-L430` Verify same world/resources/production with same economic inputs regardless of graphics quality/view; old/new save compatibility.
- [ ] `13-L431` Extension interface for Phase 6 routines and [Phase 11 #9](https://github.com/joelmandell/SofiaNights/issues/9) weather-sensitive city events; no full event or economy engine in Phase 5.

</details>

<details>
<summary>6A — Capability probing and resource ownership (P0) · 6 open</summary>

- [ ] `13-L458` Explicit capability snapshot: WebGL1, precision, MAX_TEXTURE_SIZE/renderbuffer/viewport bounds, vertex attrib/uniform limits, depth texture, instancing, optional timer query, FBO completeness and context state. Reuse Sofia3D.diag and probe. Extension presence does not guarantee sampled depth works.
- [ ] `13-L459` Separate unsupported/failed feature fallback from adaptive performance quality. Requested/effective tier and reason; High never forces unsupported feature. Keep board available.
- [ ] `13-L460` Compile optional shaders once per context/config; failure must not disable base city. Preserve existing overview-only pixel-spread probe guard (close wall/sky/vehicle is legitimate).
- [ ] `13-L461` Per-pass resource ownership and release on disable/resize/context loss. Track shadow depth renderbuffer and color, scene depth/texture, AO/bloom ping-pong, bump maps, particle/contact buffers. No lost handles on partial allocation.
- [ ] `13-L462` Allocate enabled targets only; reuse same-size resources. Atomic replacement or safe direct path, clean partial failures. No deleted/incomplete sampling or read/write feedback.
- [ ] `13-L464` Context loss suspends render, invalidates GL handles, reconstructs under new generation, retains world/pose or safe board fallback. Test WEBGL_lose_context if supported, repeated view exit/entry and resize.

</details>

<details>
<summary>6B — Proposed quality tiers (measure and adjust) · 4 open</summary>

- [ ] `13-L483` Downshift on sustained misses (candidate p95 >40ms for multiple windows), upgrade only after sustained headroom (candidate p95 <25ms for longer window), 5–15s cooldown and minimum samples. Ignore startup, hidden, deliberate pauses and resize spikes.
- [ ] `13-L484` Prefer cheap reversible reductions (particles/local lights/relief/AO), then internal scale or shadow resolution. No per-frame framebuffer reallocation.
- [ ] `13-L485` Preserve user maximum and capability mask, track reason codes, reset safely on session/viewport change without thrashing. Explicit settings respected.
- [ ] `13-L486` Pure tests for slow/fast/alternating traces, invalid/disjoint samples, hidden/startup, cooldown, unsupported flags and no simulation effect from tier changes.

</details>

<details>
<summary>6C — Geeky framebuffer budget arithmetic · 3 open</summary>

- [ ] `13-L576` Establish measured environmental attachment budget (initial proposal <=40 MiB high tier, substantially lower low tier; cap resize overlap). Do not confuse estimated payload with total device memory.
- [ ] `13-L577` Expose resource counts/estimated bytes per pass and requested/effective quality. Test no monotonic growth across 30 resizes, 10+ mode switches, weather toggles and context loss. Return to baseline resident counts where appropriate.
- [ ] `13-L578` Cap particles/lights, track draw calls, p50/p95/p99 frame intervals, JS submission, optional GPU timings, process PSS and thermal data on real devices if available.

</details>

<details>
<summary>8. QA matrix — contracts and actual scene evidence · 3 open</summary>

- [ ] `13-L641` Add focused tools/test-environment-state.js, test-weather-adapter.js, test-lighting.js, test-surface-state.js, test-graphics-quality.js, test-render-resources.js or equivalent cohesive suites. Extend existing test-environment.js, test-game.py, test-visual.py, test-save.js, test-traffic.js, test-walk.js and inventory.
- [ ] `13-L643` Compile actual shader variants and force capabilities in test-only harness, not string checks alone. Assert direct path and missing-depth behavior on actual canvas, no errors and disabled passes. No unrestricted production test hooks.
- [ ] `13-L644` Register tests in both quality.yml and apk-release.yml including path triggers for new tools/modules. Keep all earlier gates; no weakened assertions or unapproved golden replacement.

</details>

<details>
<summary>Android emulator and physical-device verification · 6 open</summary>

- [ ] `13-L690` Locate authorized AVD; previous phase used API 34 Pixel 6 / shibboleth-api34, verify actual available environment. Existing build-apk.sh, SDK platform 35/build-tools 35.0.0, trusted signing identity. Upgrade test APK with adb install -r, preserve city; no clear/uninstall personal data.
- [ ] `13-L691` Actual touch interaction: tier/mode, weather change, walking under night/rain, orientation, pause/resume, offline restart, stale live feed and return overview. Confirm settings/audio and reduced flashes.
- [ ] `13-L692` Actual screenshots/video, logcat (privacy-safe), meminfo and SofiaPerf/Sofia3D.diag. Inspect shader failure, black frame, ANR, frame stalls, audio duplication, visual clipping and resource leaks. Verify optional effects disable without losing game interaction.
- [ ] `13-L693` >=30s warm-up, >=60s measured sample per representative scenario, dense 5–10min weather soak, 30 resize/rotation and 10+ mode swaps. Compare baseline/candidate identical settings; record PSS and distinct CPU/optional GPU timing.
- [ ] `13-L694` Physical handset if authorized: model, SoC, WebView, GPU, quality, thermal state, p50/p95/p99 frame intervals and battery observations. Existing Phase 1 target sustained >=30 FPS and p95 around 33ms, stretch 60 FPS; emulator/software results are not physical-phone measurements.
- [ ] `13-L695` If required emulator or signing unavailable, document blocker and continue independent development; do not publish as release-ready without functional emulator gate. Physical handset and owner approval may remain pending under master policy, explicitly disclose.

</details>

<details>
<summary>10. Definition of done — initial Phase 5 release · 8 open</summary>

- [ ] `13-L750` One deterministic weather/time/surface snapshot consumed by board, WebGL, UI, audio and bounded simulation policy; no view-dependent state or altered economy clock.
- [ ] `13-L752` Coherent dawn/day/dusk/night, rain/fog/snow and seasons; appropriate wetness/drain and snow/melt, material/sign readability.
- [ ] `13-L753` Street-level lighting and actor grounding improved where needed; stable shadows, no severe artifacts, old assets compatible, low/direct/2D fallback works.
- [ ] `13-L754` Bounded wind/precipitation, reduced flashes/motion, ambience/mute and EN/BG settings. Preserve Phase 3 crossing safety and Phase 4 controls.
- [ ] `13-L755` Capability/quality ladder and resource accounting documented/tested; no optional target leak, tier oscillation or stale GL handles after context/resize; measured diagnostics within agreed budgets.
- [ ] `13-L756` All prior/new contracts, game, visual and inventory tests green. Actual Blender review where changed, actual Android emulator upgrade/visual/soak with captures. Physical handset and owner approval separate.
- [ ] `13-L757` Record exact SHA, CI run, fixture seeds, rendered evidence, metrics, limitations and release link in phase-5-results.md and master ledger.
- [ ] `13-L758` Follow authorized phase release workflow: increment version in tools/build-apk.sh, AndroidManifest.xml and main.js, tested main integration, unique signed APK tag, pinned certificate, matching checksum/source SHA and phase-specific notes. No force push, key rotation, save clearing, existing release overwrite or CI bypass. Continue Phase 6.

</details>

#### Checked items for #13

<details>
<summary>5A — Unified environment state and deterministic weather (P0) · 3 checked</summary>

- [x] `13-L205` Advance shared environment once in existing main loop; never in paintFrame, drawSky or view switch. Freeze or bound catch-up on suspend; external timestamps still expire.
- [x] `13-L206` Introduce seeded weather schedule with isolated PRNG; persist seed/schedule/accumulation for deterministic reload. Do not alter unrelated random outcomes.
- [x] `13-L208` Offline seasonal weather weights and explicit presets for clear/cloud/fog/rain/snow/storm. Cold does not imply new snow; season is not a forecast.

</details>

<details>
<summary>5B — Optional live weather, source provenance and lifecycle (P0) · 6 checked</summary>

- [x] `13-L214` Separate source observation timestamp, received timestamp, timezone/offset and request generation. Explicit units (°C, wind m/s normalized from verified provider unit; do not assume speed unit), weather code, direction/intensity only when present and validated.
- [x] `13-L215` Validate JSON structure, finite ranges, enums, known weather codes, timestamps and cache schema; unknown condition remains unknown, not falsely "clear". Bound payload length and retain credible prior data on invalid response.
- [x] `13-L216` Settings: simulated, optional follow Sofia conditions, optional sandbox preview. Handle previous defaults compatibly. Observed is_day never silently changes Game.t or grants rewards.
- [x] `13-L217` Keep existing 3-hour refresh baseline unless measured need; single in-flight request, explicit timeout/abort for fetch/native, bounded backoff and generation invalidation. Stop polling while disabled/backgrounded, release busy on timeout, ignore late callbacks.
- [x] `13-L218` Stale cache may show clearly labeled last known temperature/age, but must not drive weather or snow indefinitely. Blend toward offline target and back on credible reconnection.
- [x] `13-L220` Weather panel shows observed/received time when known, source, stale/unknown, refresh result, mode, temperature/wind units and simulation caveat; EN/BG, accessible, no unsupported forecast.

</details>

<details>
<summary>5C — Shared sky, solar cycle, fog and color management (P0/P1) · 1 checked</summary>

- [x] `13-L265` Art-directed solar arc initial default; optional documented astronomical approximation with Sofia latitude/date/timezone only if useful. Do not claim physical solar accuracy from stylized values.

</details>

<details>
<summary>5E — Material semantics, rainfall, wet surfaces and snow (P0/P1) · 3 checked</summary>

- [x] `13-L356` Shared normalized precipitation, wetness and snow cover with bounded accumulation, drain and melt. Use simulation dt, persist meaningful accumulated state, cap pause/reload catch-up.
- [x] `13-L358` Surface response by class: wet asphalt darkens with restrained specular, stone/brick may darken, glass/metal retain appropriate highlights, soil/foliage/cloth natural. No generic wet sheen across entire HUD.
- [x] `13-L359` Optional bounded puddles on validated road/paved/low areas, deterministic placement, approximation of sky reflection and ripple. No full reflection pass or hydrodynamics in first release.

</details>

<details>
<summary>5F — Particle systems, wind, storm safety and ambience (P1) · 5 checked</summary>

- [x] `13-L402` Shared wind vector/intensity, precipitation density, transition progress and seeded event timeline. Convert verified provider speed/direction once; document "from" vs "toward" and coordinate signs.
- [x] `13-L403` Stable world-space hashed cells or bounded camera-local pool that re-centers without a visible wall of precipitation. Use actual walking eye origin rather than overview target.
- [x] `13-L404` Instanced rain/snow or compact billboards with controlled size, fall speed, wind drift, depth test and near-camera fade. If instancing unavailable, bounded small fallback or disable decorative effects while surface state remains correct.
- [x] `13-L407` Storm flashes scheduled by seeded time/event policy rather than random probability per painted frame. Separate event occurrence from rendering; quality changes cannot change game state.
- [x] `13-L408` Restrained lightning by default; reduced flashes / disable lightning option; no rapid strobe patterns. Prefer subtle sky brightening and distant thunder. Respect Phase 4 reduced-motion settings; test reduced mode suppresses full-screen flashes.

</details>

<details>
<summary>5G — Seasonal vegetation, parks and recognizable streets (P1) · 5 checked</summary>

- [x] `13-L414` Preserve 18 vegetation and 42 furniture recipes with stable IDs/seed. Classify deciduous linden/chestnut, evergreen pine/fir and shrub groups with appropriate seasonal behavior; no random species swaps.
- [x] `13-L415` Spring budding/blossom where appropriate, summer canopy, autumn palette and sparse winter branches, evergreen needles and snow dusting. Blender for needed reusable branch/leaf/flower assets; don't regenerate all recipes.
- [x] `13-L416` Deterministic seasonal interpolation/quantization and stable per-tree variation. Wind sway subtle and bounded; no whole-tree sliding, footprint or collision drift.
- [x] `13-L419` Foliage LOD preserves recognizable silhouette near/far; no sudden unrelated model during season transition. Bound geometry/cache.
- [x] `13-L421` Tests for stable recipe IDs, reachable variants, finite normals, bounds, seasonal determinism, evergreen preservation and view parity; retain Phase 2 inventory/provenance.

</details>

<details>
<summary>6A — Capability probing and resource ownership (P0) · 1 checked</summary>

- [x] `13-L463` CSS canvas dimensions separate from render resolution/DPR. HUD native CSS; correct aspect, projection and picking despite adaptive scale.

</details>

<details>
<summary>6B — Proposed quality tiers (measure and adjust) · 1 checked</summary>

- [x] `13-L482` User mode low/auto/high plus accessibility constraints. Auto observes bounded sample windows of frame intervals and JS submission; optional GPU timer queries with disjoint validation. CPU submission is not GPU execution time.

</details>

<details>
<summary>8. QA matrix — contracts and actual scene evidence · 1 checked</summary>

- [x] `13-L642` Use fake clock and seeded RNG, explicit provider fixtures and invalid payload tests. Optional real network smoke separate; never require Internet for deterministic quality job.

</details>

<details>
<summary>10. Definition of done — initial Phase 5 release · 1 checked</summary>

- [x] `13-L751` Optional Sofia observation validated, source/age labeled, timeout/cancel/backoff handled, stale/offline transition safe; no location collection or required network.

</details>

<a id="issue14"></a>

### Phase 6 · #14 · The Citizens of Sofia

[Live issue 14](https://github.com/joelmandell/SofiaNights/issues/14) · Last issue update 2026-12-26 22:08:07 UTC · 30 checked · 89 open · 30 newly checked.

#### Remaining work for #14

<details>
<summary>6A — Deterministic simulation ownership (P0) · 8 open</summary>

- [ ] `14-L252` Fetch latest main/branches; verify Phase 3–5 releases/CI and active CLI work. Record exact SHA, versions, tests and baseline captures in docs/phase-6-results.md and living-sofia-progress.md.
- [ ] `14-L253` Run prior contracts, inventory and game/visual tests; baseline starter/dense citizen count, trip/queue behavior, p50/p95 update and memory; reproduce audit hypotheses.
- [ ] `14-L255` Fixed/bounded locomotion substeps (candidate <=50 ms aligned with Phase 3), separate schedule events and presentation interpolation. Explicit maximum catch-up, suspend/resume and background policy.
- [ ] `14-L256` Isolated seeded PRNG/keyed hash for creation, schedule, destination and appearance. Stable tie-break by ID for conflicts. No uncontrolled Math.random in authoritative core.
- [ ] `14-L257` Unique citizen/household/activity/journey/reservation IDs; no array-index identity, object reference persistence or recycled transaction IDs.
- [ ] `14-L258` Gradually migrate makePed, pedNewWalk and updatePed behind compatibility adapter; retire old simulation only after tests. Keep legacy fixtures test-only.
- [ ] `14-L259` Invariant validator: each ID one owner/location, finite coordinates, valid building/run reference, legal transitions, bounded queues, no duplicate occupancy/reservation, conservation counters. Expensive validation test/diagnostic-only.
- [ ] `14-L260` Deterministic snapshot for identical seeds/events across FPS/view order; compare authoritative state excluding transient pose/quality. Preserve prior economy outcomes.

</details>

<details>
<summary>6B — Population, homes, jobs/study and destinations (P0) · 8 open</summary>

- [ ] `14-L264` Specify Game.pop vs represented residents; integer roster slots up to bounded cap plus aggregate remainder/weight if needed. Visitors separate with explicit arrival/departure.
- [ ] `14-L265` Reconcile only on Game changes (turn, capacity/load), not visibility. Deterministic allocation/retirement; never silently delete onboard passenger or active reservation.
- [ ] `14-L266` Household grouping and stable completed home building reference. Derive resident allocations from existing BUILDINGS metadata and level/perk capacity; explicit unassigned state when unavailable.
- [ ] `14-L268` Primary work/study assignment using reachable destinations, role compatibility, capacity and deterministic score (distance, available slot, schedule). Fictional activity assignment, not a job market.
- [ ] `14-L269` Occupancy buckets: home, work/study, visiting service, waiting queue, onboard vehicle, outside/coarse. Distinguish assigned capacity and physical occupancy.
- [ ] `14-L270` Handle no home/job/valid destination, completed construction, upgrades, moved/deleted building, unavailable service and district lock. Safe reassignment or hold with reason.
- [ ] `14-L271` Fictional visitor IDs with explicit origin/exit anchor and itinerary (landmark/park/photo/café). Entry/exit governed by schedule and budget, not visibility. No arbitrary instant resources.
- [ ] `14-L273` Test fractional reconciliation, growth/shrink, full housing, missing destination, demolition/move, construction, visitor count, stable IDs and conservation. Preserve capacity/happiness formulas by default.

</details>

<details>
<summary>6C — Daily schedule engine (P0) · 6 open</summary>

- [ ] `14-L278` Data-driven routine templates: commuter, study attendee, errands/leisure, flexible routine, visitor/tourist and service role where appropriate. No obligatory job/school when unavailable.
- [ ] `14-L279` Activity earliest/latest start, desired duration, destination query, priority, optional flag, interruptibility and completion condition.
- [ ] `14-L280` Seeded staggered departures: morning/evening peaks, lunch, quiet night, weekday/weekend. No synchronized mass departure.
- [ ] `14-L281` Min-heap/time-wheel or bounded due-event queue rather than evaluating all schedules every animation frame. Coalesce obsolete optional activities on rapid turn advance; preserve active trips/reservations.
- [ ] `14-L283` Distinguish scheduled, travelling, arrived, occupying, completed and skipped/failed. Rough proximity insufficient when entrance/slot unreachable.
- [ ] `14-L286` Test virtual 24h day, weekday/weekend rollover, rapid turns, pause, clock wrap, missed window, cancelled trip, full target and deterministic weather choice. Measure completion/skip reasons.

</details>

<details>
<summary>6D — Shared pathfinding and scheduled route jobs (P0) · 8 open</summary>

- [ ] `14-L330` Reuse Phase 4 WalkGraph, collision/sweep, safe approaches and Phase 3 crossing reservations. Extract common routing from Renderer.pedRoute/lineClear if needed; no separate graph.
- [ ] `14-L331` Resolve home, workplace, shop, park, landmark and stop anchors against facade, graph and clearance. Stable IDs and revision invalidation.
- [ ] `14-L332` Connected paths with distance, surface/access/clearance/crossing policy, deterministic A*/heap. Empty path => unreachable/deferred; no direct-through-building fallback.
- [ ] `14-L333` Bounded route jobs: priority by age/urgency/active crossing, not camera; deduplicate compatible queries, cap expansions/tick, cancel stale journey/graph generations, yield across ticks. Deterministic work caps primary, elapsed CPU secondary.
- [ ] `14-L335` Progress by accepted movement; replan on invalid link/target, sustained congestion or meaningful deviation. Cooldown/hysteresis; no per-frame global pathfinding.
- [ ] `14-L336` Shared crossing gate for carriageway/rail. Release reservation when physically clear; safe wait/replan, no reduced safety margin to force crossing.
- [ ] `14-L337` Explicit units: NPC speed .40–.66 tile/s and gait cycle .32 tile at baseline are stylized/accelerated. Calibrate motion and virtual trip time; preserve Phase 4 player 1.6/2.2 m/s caps. Document compromise for compressed days.
- [ ] `14-L338` Fixtures: corner path, impossible target, moved home, revision, alternate route, crossing wait, cancellation, many requests and fairness. Measure expansions/job and queue latency.

</details>

<details>
<summary>6E — Crowd dynamics, queues and groups (P0/P1) · 10 open</summary>

- [ ] `14-L367` Reuse spatial hash/grid (current .6 tile buckets), build from authoritative snapshot; update indices coherently after movement. Limit neighbors by radius and stable ordering.
- [ ] `14-L368` Two-phase desired velocity/proposal and accepted movement commit; no half-updated neighbors. Bounded acceleration, turn rate, predictive short horizon or safe steering; no all-pairs scans.
- [ ] `14-L369` Shared player/citizen/vehicle/solid prop/wall/door/platform clearance. Separation cannot push agents into road/rail or moving vehicles.
- [ ] `14-L370` Reserve distinct valid queue slots at actual entrance/stop; capacity constrained by geometry, not only MAX_QUEUE=8. FIFO/documented priority; service starts at head in correct slot.
- [ ] `14-L372` Waiting does not consume inside slot; enter only on grant, release exactly once. Stable IDs, no duplicate queue membership or dangling object refs.
- [ ] `14-L373` Bounded deadlock/starvation recovery: patience, safe step aside, alternate route/slot, defer. Never teleport/despawn to hide jams. Log reason/count.
- [ ] `14-L374` Small groups share intent and soft formation spacing; regroup at safe waypoint, split if narrow or capacity restricted. No leader dragging followers through obstacles.
- [ ] `14-L375` Wait, chat, sit at valid bench, shop, photograph at safe viewing point. Service/prop reservation; animation can simplify at distance, no invisible seating or traffic overlap.
- [ ] `14-L376` Gait/heading from accepted velocity/distance, smooth turn/stop/start. Retain vertical grounding; investigate horizontal skate via actual walk clips. Reuse photo/umbrella IK.
- [ ] `14-L377` Stress opposing corridor flow, narrow queues, simultaneous services, crowded stop, bench reservation, player interaction and jam recovery. Test pair separation, swept movement and fairness.

</details>

<details>
<summary>6F — Multimodal journeys and passenger conservation (P0) · 6 open</summary>

- [ ] `14-L402` TripPlan ordered walk/wait/ride/alight/walk legs, start/destination anchors, departure window, approximate virtual duration, graph/service revision and retry limits.
- [ ] `14-L404` Walk graph to stop; correct direction/served destination, transfer if supported. Initial mandatory journey one surface-transit ride plus walking legs; transfer vertical slice where service data allows. Metro and regional journeys later.
- [ ] `14-L405` Register wait intent at correct stop and safe queue slot. On simulated run arrival, alight first, eligible boarding by capacity/queue order. Validate berth, open doors, zero speed and reachable door.
- [ ] `14-L410` Missed stop, cancelled/short-turn run, terminal, unavailable service, interrupted save and graph revision: safe fallback or explicit coarse recovery preserving ID and cleanup.
- [ ] `14-L412` Visitor entry/exit, resident growth/retirement and aggregate transitions separate from boarding. Passenger conservation after every leg/failure.
- [ ] `14-L413` Test wrong line/direction, full bus, eligible order, timeout, alighting, missed stop, transfer, canceled run, feed stale/partial, save waiting/riding, multiple stops, tram/bus/trolley and safe platform.

</details>

<details>
<summary>6G — Bounded simulation and LOD (P0) · 8 open</summary>

- [ ] `14-L489` Detailed active agents, coarse agents/trips and stationary occupancy; authoritative scheduler across tiers. Presentation LOD independent of simulation tier.
- [ ] `14-L491` Coarse movement uses validated progress/time and aggregate service events; promote at legitimate connected position with stable ID/appearance. No visible spawn inside building/vehicle; fade or offscreen boundary if needed.
- [ ] `14-L492` Bound roster, active motion, jobs, reservations, event history, cache and per-tick work. Candidate 100–150 detailed moving agents, 500–1000 logical records or aggregates in dense fixture; measure/tune.
- [ ] `14-L493` Spatial buckets, resource indexes, stable scheduling heap, route LRU and bounded due events. Avoid O(N²) scans, all-agent per-frame sorting and mesh per identity.
- [ ] `14-L494` Compact reused read-only snapshots; interpolate without simulation advance. No copy of entire roster/graph each frame.
- [ ] `14-L495` Local diagnostics: residents/visitors, assigned/unassigned, active/coarse/inside/waiting/onboard, activity outcomes, trips/leg delays, queue max, path expansions/pending/latency, collisions/recovery, actual rendered IDs, simulation CPU and actor memory.
- [ ] `14-L496` Dense 80-building fixture, hundreds of simulated travelers, rush-hour stop, virtual day/week, 100+ route requests, 10+ view swaps, 5–10min soak. Compare CPU/frame/PSS with Phase 5. No abandoned reservations/paths/agents.
- [ ] `14-L497` Verify deterministic logical outcomes under view/quality/FPS and hidden/resume. Emulator/Chromium not physical GPU/thermal evidence.

</details>

<details>
<summary>6H — Persistence, stable building IDs and migration (P0) · 3 open</summary>

- [ ] `14-L524` Legacy v1/v2 migration: deterministic unique IDs in valid load order; preserve building state, upgrade/production/tax timers, variants, custom roads, rival, resources, quests and geo/steps. nextId > all IDs, validate duplicates, backup original.
- [ ] `14-L526` Persist stable ID/appearance, home/primary assignment, activity/target, trip progress and safe anchor, visitor state and bounded aggregates. Reconstruct derived route/pose/cache safely; document coarse restoration.
- [ ] `14-L531` Test legacy/new save, deterministic ID, moved/deleted home/work, malformed citizen state, interrupted write, queue/onboard, visitor retirement and geo/steps compatibility. No resource/production mutation merely from load/inspection.

</details>

<details>
<summary>6I — Appearance, animations and recognizable individual life (P1) · 6 open</summary>

- [ ] `14-L558` Seasonal wardrobe changes preserve recognizable identity (paired body/hair or documented compatible mapping). No weather-frame reroll; same ID/model choice across board/WebGL/LOD/CPU/GPU.
- [ ] `14-L559` Gait/facing/body movement continuous from accepted motion, not random frame phase. Stop/turn, idle and grounding; inspect residual horizontal foot slide.
- [ ] `14-L560` Reuse weighted runtime photo/umbrella IK/grip; add useful actions (wait/chat/sit/shop/board/alight) with shared activity/action state and reserved anchor. Blender for needed clip/pose/art fixes.
- [ ] `14-L561` Correct bench height, queue facing, photo safe outside road, umbrella not clipping into shelter. Visible LOD transition and action props; distant simplification preserves identity.
- [ ] `14-L563` Actual Blender/contact sheets and game clips: body silhouettes, casual/work/winter, tourists/groups, close wait/walk/photo/sit, board/alight. Preserve provenance and 76-actor audit.
- [ ] `14-L564` Existing imported actor caps/fallback; measure pose uploads, sprite cache and near selection under dense crowds. No full pose cache per citizen.

</details>

<details>
<summary>6J — City Pulse, citizen inspection and extensibility (P1) · 6 open</summary>

- [ ] `14-L568` Optional City Pulse: time/day, economic pop vs represented residents/visitors, activity counts, commuting/waiting/onboard, visits/trip outcomes and congestion reasons. Simulated/approximate labels; no actual Sofia population claim.
- [ ] `14-L570` Select visible actor in board/first-person by actual ID and line-of-sight where relevant; read-only, no unintended building edit; graceful coarse/hidden status. Optional comfortable follow-camera.
- [ ] `14-L571` Building detail: assigned/occupied/waiting and recent summaries for homes, workplace, bakery, parks, landmarks and stop; capacity and reason no visits. Bounded aggregate window.
- [ ] `14-L573` EN/BG, readable portrait/landscape, accessible controls, text not color-only, reduced motion and opt-out; original casual build mode intact.
- [ ] `14-L574` Read-only aggregates for Phase 8 (#6): occupancy, visits, trip demand/completion, wait/delay, unmet service, mode share. Advanced economic effects deferred.
- [ ] `14-L575` Extension seams for Phase 9 (#7) streamed districts/portals/coarse regional trips, Phase 10 (#8) interiors/player rides, Phase 11 (#9) events, Phase 12 (#10) graph edits, Phase 13 (#15) optional real-world context. Don't implement later epics prematurely.

</details>

<details>
<summary>9. QA — deterministic contracts and actual gameplay · 3 open</summary>

- [ ] `14-L745` Add focused tools/test-citizens.js, test-citizen-schedule.js, test-citizen-population.js, test-citizen-journeys.js, test-crowd.js, test-citizen-save.js or equivalent cohesive suites. Extend existing traffic, live, walk, environment, assets/inventory, save, game, visual.
- [ ] `14-L747` Multi-seed virtual day/week and dense stress with hundreds of logical travelers. Record completed/deferred/failed reasons, queue bounds, invalid movement and occupancy. Set meaningful completion thresholds after baseline; don't mark everyone complete by despawn.
- [ ] `14-L749` Register tests in quality.yml and apk-release.yml including new module/tool triggers. Exercise production integration, not isolated mocks alone; no production reward/save-mutation test hooks.

</details>

<details>
<summary>Android emulator and device validation · 6 open</summary>

- [ ] `14-L778` Locate authorized AVD; previous phase used API 34 Pixel 6 / shibboleth-api34; verify environment. Existing build-apk.sh, SDK 35/build-tools 35.0.0 and trusted signing identity. Upgrade test APK with adb install -r, preserve city; never clear/uninstall personal data.
- [ ] `14-L779` Play actual app: build/inspect neighborhood, observe day and commuters, walk to bakery, follow transit passenger from stop to alight, inspect citizen/building, change target, switch view/orientation, save/relaunch offline. Verify Phase 4 controls and Phase 5 atmosphere.
- [ ] `14-L780` Actual screenshots/video, privacy-safe logcat, meminfo, SofiaPerf/Sofia3D.diag and citizen counters. Inspect JS/native exceptions, ANR, frame stalls, repeated spawn, wrong route/door, clip, incorrect LOD, stuck queues and leak.
- [ ] `14-L781` >=30s warm-up, >=60s measured representative scene, dense 5–10min soak, repeated route/view changes, pause/resume and upgrade. Compare identical baseline/candidate configurations; separate simulation CPU, frame intervals, GPU if supported, PSS and allocation estimates.
- [ ] `14-L782` Physical handset if authorized: model, SoC, WebView, GPU, quality, thermal state, p50/p95/p99 and actual sensor/visual behavior. No emulator/software performance or compass claim as physical result.
- [ ] `14-L783` If required emulator/signing unavailable, report exact blocker and continue independent development; no release-ready claim without functional emulator gate. Physical handset/owner approval may remain pending under master policy, explicitly disclose.

</details>

<details>
<summary>11. Definition of done — initial Phase 6 and final Living Sofia release · 11 open</summary>

- [ ] `14-L840` Observe a complete fictional day in existing city: staggered departures, work/study where available, breakfast/errands, leisure/tourists, return/rest; no aimless random-only crowd or synchronized teleport.
- [ ] `14-L841` Stable resident/visitor IDs, valid assignments, bounded occupancy and explicit aggregate representation; Game.pop/economy unchanged by default. Camera/quality never creates/deletes residents.
- [ ] `14-L842` Connected paths, safe crowd/crossing and bounded service waits. No known critical invalid movement, queue spillover, unreachable-target loops or unsafe player clipping.
- [ ] `14-L843` Complete actual surface-transit journey: same ID walks to correct stop, waits, boards authorized simulated bus/trolley/tram, rides, alights and reaches target. Test all three surface service classes where routes support; no replacement walker/passenger loss.
- [ ] `14-L844` Stable appearance/actions across 2D/3D/LOD/weather; actual reviewed motion/interaction captures; preserve 76 actors and budgets. Blender only where required for actual corrections.
- [ ] `14-L845` Optional citizen/building inspection, understandable time-of-day aggregates, simulated labels, EN/BG. Original offline city-building/walking available without new permissions/mandatory management.
- [ ] `14-L846` Additive citizen/building-ID migration, original backup, validated ownership recovery and deterministic reload; preserve resources, production, quests, rival, geo and steps. No coordinate rescale.
- [ ] `14-L847` All prior/new JS, game, visual, save, traffic, walk, weather, actor inventory and citizen tests green; multi-seed day/week, dense stress and emulator functional/visual/upgrade/soak evidence. Physical handset and owner approval separate.
- [ ] `14-L848` Complete docs/phase-6-results.md, docs/living-sofia-progress.md and docs/living-sofia-final-results.md with exact SHAs, tests, Blender/Android evidence, metrics, limitations and remaining gates. Verify earlier releases and final source.
- [ ] `14-L849` Follow authorized phase release workflow: increment version in tools/build-apk.sh, AndroidManifest.xml and main.js, tested main integration, unique v4.0.0 or next appropriate tag, signed APK through pinned certificate workflow, checksum/source SHA and phase-specific release notes. No force push, key rotation, save clearing, existing release overwrite or CI bypass.
- [ ] `14-L850` Verify actual published GitHub APK/checksum, remote main and source tag. Continue Phase 7 Project Atlas (#5) only after required Living Sofia engineering gates, or document external blockers and preserve release gate order.

</details>

#### Checked items for #14

<details>
<summary>6A — Deterministic simulation ownership (P0) · 1 checked</summary>

- [x] `14-L254` Define shared update order with traffic, environment, walk graph and Game. Exactly one citizen tick per logical update. No extra frame loop or renderer-owned economy.

</details>

<details>
<summary>6B — Population, homes, jobs/study and destinations (P0) · 2 checked</summary>

- [x] `14-L267` BuildingActivityProfile descriptors for home, work, study, food/service, culture, park/leisure, landmark and stop; derive from actual categories/validated metadata. No fake job or school location.
- [x] `14-L272` Small household/visitor groups share destination/window but reserve safe route and capacity individually. Avoid real identities and stereotyped demographic assumptions.

</details>

<details>
<summary>6C — Daily schedule engine (P0) · 4 checked</summary>

- [x] `14-L277` Virtual calendar/day type from Phase 5 clock; preserve Game.t/endTurn and document compressed-day mapping. No Date.now/render frame count for fictional schedules.
- [x] `14-L282` Next activity on completion/failure/timeout; bounded fallback (alternate, postpone, return home, safe idle) with reason/retry cooldown. No endless replan loop or despawn to conceal blocked task.
- [x] `14-L284` Weather policy: outdoor leisure may move indoors/postpone; clothing/umbrella context shared. No arbitrary loss of player money/resources or mandatory difficulty.
- [x] `14-L285` Read-only aggregate/event hooks for future Phase 8/11, not new economy/event engine now.

</details>

<details>
<summary>6D — Shared pathfinding and scheduled route jobs (P0) · 1 checked</summary>

- [x] `14-L334` Bounded LRU/TTL cache by revision, origin/destination cluster and access policy; validated local connection. Never reuse wrong direction, blocked crossing or stale door.

</details>

<details>
<summary>6E — Crowd dynamics, queues and groups (P0/P1) · 1 checked</summary>

- [x] `14-L371` Full queue => defer/alternate, not unvalidated coordinates. Revalidate on move/demolition/revision, release stale reservations.

</details>

<details>
<summary>6F — Multimodal journeys and passenger conservation (P0) · 7 checked</summary>

- [x] `14-L401` Integrate Phase 3 TransitRun, stop/berth, door and capacity events. Stable service/run/vehicle/route/direction IDs and ordered stop sequence; no boarding by proximity or public line number alone.
- [x] `14-L403` Compare reachable walk-only and transit routes by distance, approximate travel/wait, accessibility, weather and simulated capacity. Simple deterministic scoring; car optional if Phase 3 supports driver/passenger identity and parking.
- [x] `14-L406` Reservation/commit handshake: pending boarder still street/door approach, not onboard until confirmed; atomically transfer ownership to exactly one vehicle manifest entry.
- [x] `14-L407` Timeout/door closure/full capacity releases reservation, wait or replan; never gone/success or spawn replacement. Passenger count <=capacity and no duplicate seats.
- [x] `14-L408` While riding same logical ID, appearance, itinerary and destination stop. Exterior render excludes onboard body; no full interior rendering required.
- [x] `14-L409` Alight at served stop and safe platform/kerb anchor; reserve space, atomically update manifest/street, continue walk leg. No random newly spawned alighter or teleport onto road/track.
- [x] `14-L411` Live GTFS observations read-only estimates/presentation. Citizens ride clearly simulated services or validated modeled counterpart, not real vehicle state. Feed loss cannot delete passengers/duplicate run.

</details>

<details>
<summary>6G — Bounded simulation and LOD (P0) · 2 checked</summary>

- [x] `14-L488` Logical roster cap/aggregate strategy from measured population scale; avoid rich JS object, path and mesh for every unit of Game.pop. Compact records/typed arrays where beneficial.
- [x] `14-L490` Detailed simulation residency by active journey, crossing/boarding obligations and geographic workload, not simply camera. Camera may change rendering, not logical schedule/economy/capacity. If refinement depends on camera, prove high-level transition invariants and measure divergence.

</details>

<details>
<summary>6H — Persistence, stable building IDs and migration (P0) · 6 checked</summary>

- [x] `14-L523` Audit Game.save/load, building id/nextId, occupancy, move/demolish/upgrade, rival IDs, roadsVersion and pre-road-v5 backup. Baseline save omits id; persist IDs before durable home/work references. No changed coordinates.
- [x] `14-L525` Additive citizen schema/version/defaults, bounded roster or deterministic reconstruction seed, schedule clock, stable references and necessary journey/occupancy/reservation data. No raw object refs, GL handles, transient paths/spatial grids or personal sensor data.
- [x] `14-L527` Save while onboard/waiting/inside: restore valid simulated run/service or explicit safe recovery preserving ID and population; cleanup obsolete reservations atomically. Never two owners.
- [x] `14-L528` Corrupt/unknown fields, duplicate IDs, missing building/run, mismatched graph revision, storage failure/interrupted migration: recover bounded citizen state while preserving original city/backup; do not silently reset game.
- [x] `14-L529` Stage load validation/reconciliation and commit coherent state; if atomic write unavailable, use backup and explicit versioned commit marker.
- [x] `14-L530` Measure incremental serialized size; candidate <=500 KiB dense fixture. Compact records/counters, regenerate derived state, prune history without reusing IDs.

</details>

<details>
<summary>6I — Appearance, animations and recognizable individual life (P1) · 2 checked</summary>

- [x] `14-L557` Stable appearance seed/key per citizen, existing 36 reviewed weighted models (24 mild, 12 cold), body scale, hair/outfit and procedural fallback. Reuse registry; no count inflation with recolors.
- [x] `14-L562` Inside activity via occupancy indicator/short doorway transition, no full interior reconstruction (Phase 10). Onboard people excluded from street; avoid body pop.

</details>

<details>
<summary>6J — City Pulse, citizen inspection and extensibility (P1) · 2 checked</summary>

- [x] `14-L569` Fictional citizen inspector: stable neutral name/ID/role, activity, destination and travel state, optional home/assignment. No real-person identity or sensitive attributes.
- [x] `14-L572` Small tutorial: observe commute, café/banitsa queue, evening return. Optional non-rewarding time preview must not modify economy clock.

</details>

<details>
<summary>9. QA — deterministic contracts and actual gameplay · 2 checked</summary>

- [x] `14-L746` Inject seed/fake schedule clock, building/service fixtures and graph revisions. Test invalid transitions, duplicate events, cancel/retry; no random crowd encounters required.
- [x] `14-L748` Verify legacy economic outcomes for identical inputs/seed when citizen economy coupling disabled. No weakened prior assertions.

</details>

<a id="prompt"></a>

## 10. Resume prompt

> Resume SofiaNights from the latest `origin/main`. Work, commit and push directly on `main` for every phase. Keep the single-branch workflow. Read HANDOFF27.md, AGENTS.md, both living-sofia master documents and the tail of the progress ledger. Fetch origin and refresh issue #11. Keep all existing commits, saves, signing identity and releases. Reproduce the outstanding tram–car encounters in section 3 using docs/qa/handoff27/traffic-baseline.json. Review 117e527 and edc1355 before changing them. Finish Phase 3 only. Update this file and #11 with each verified change. Use essential targeted diagnostics only until the combined pass. Inspect the actual browser game and Blender assets. The owner waived emulator spin-up. Run the required suites before releases, fix failures, record precise evidence, confirm the pushed `main` SHA and publish the verified phase through the existing workflow. Never claim unmeasured performance or hardware validation.
