# SofiaNights — current phase sequence

Owner-approved revision: 27 December 2026. **Phase 3 remains the sole current SofiaNights implementation priority.** This document supersedes the December 9/10 phase numbering and proposed release sequence, not their engineering requirements, historical evidence, or preserved feature scopes.

| Phase | Epic / issue | Order and prerequisite |
|---:|---|---|
| 1 | Stability and architecture | Historical delivered foundation; preserve existing behavior. |
| 2 | Advanced 3D assets and animation ([#2](https://github.com/joelmandell/SofiaNights/issues/2)) | Released foundation and visual/asset contracts. |
| 3 | Living Traffic ([#11](https://github.com/joelmandell/SofiaNights/issues/11), official live fleet [#25](https://github.com/joelmandell/SofiaNights/issues/25)) | Current gate: all required checks, independent verification where required, no synthetic live padding, and signed release. |
| 4 | [Project Atlas — native Rust + wgpu/Vulkan (#5)](https://github.com/joelmandell/SofiaNights/issues/5) | Start only after fully verified Phase 3/#25. Native parity with every feature already shipped at that boundary, evidence of correct simulation, Android rendering, save migration and performance. |
| 5 | [Walk Sofia (#12)](https://github.com/joelmandell/SofiaNights/issues/12) | Atlas parity gate passed. Finish remaining walk/navigation/accessibility/sensor work on the native engine. |
| 6 | [Atmosphere Engine (#13)](https://github.com/joelmandell/SofiaNights/issues/13) | Complete remaining weather, seasons, lighting and adaptive graphics on the native engine. |
| 7 | [The Citizens of Sofia (#14)](https://github.com/joelmandell/SofiaNights/issues/14) | Complete persistent schedules, shared navigation, multimodal journeys and population on the native engine. |
| 8 | [Advanced City Management (#6)](https://github.com/joelmandell/SofiaNights/issues/6) | Existing scope retained. |
| 9 | [Greater Sofia (#7)](https://github.com/joelmandell/SofiaNights/issues/7) | Existing scope retained. |
| 10 | [Inside Sofia (#8)](https://github.com/joelmandell/SofiaNights/issues/8) | Existing scope retained. |
| 11 | [Dynamic city events (#9)](https://github.com/joelmandell/SofiaNights/issues/9) | Existing scope retained. |
| 12 | [Urban planning (#10)](https://github.com/joelmandell/SofiaNights/issues/10) | Existing scope retained. |
| 13 | [Discover Sofia (#15)](https://github.com/joelmandell/SofiaNights/issues/15) | Existing scope retained. |
| 14 | [Network Engine (#18)](https://github.com/joelmandell/SofiaNights/issues/18) | Project Together, existing scope retained. |
| 15 | [Together in Sofia (#19)](https://github.com/joelmandell/SofiaNights/issues/19) | Existing scope retained. |
| 16 | [One Living City (#20)](https://github.com/joelmandell/SofiaNights/issues/20) | Existing scope retained. |
| 17 | [Social Sofia (#21)](https://github.com/joelmandell/SofiaNights/issues/21) | Existing scope retained. |
| 18 | [Working Sofia (#22)](https://github.com/joelmandell/SofiaNights/issues/22) | Existing scope retained. |
| 19 | [Scale Engine (#23)](https://github.com/joelmandell/SofiaNights/issues/23) | Existing scope retained. |
| 20 | [SofiaNights Online (#24)](https://github.com/joelmandell/SofiaNights/issues/24) | Existing scope retained. |

## Guardrails for the reordered work

- Project Atlas moved from Phase 7 to Phase 4; the intervening three epics move one place later. Phases 8–20 and every GitHub issue number stay unchanged.
- Complete and verify Phase 3 first; do not start native engine implementation before that gate. An external limitation is not silently treated as a passed criterion.
- Freeze a feature parity ledger at the actual Phase 3 release boundary, including existing walking, climate, citizens, live transit, rides, assets and save/setting behavior. Port what exists, not hypothetical future features.
- The existing JS/WebGL game provides behavior, rendering and compatibility evidence. Preserve it as a reference/fallback until native parity is established; do not fork two authoritative simulations.
- The checked JS work in the previous Walk/Atmosphere/Citizens issues remains historical evidence and must be reverified against the native engine. Full remaining scopes are implemented after Atlas, not twice.
- Continue directly on main using issue-linked commits and Smålänning/GitHub tools, no Codex or Astra. Verify compilation, headless contracts, real rendering and Android compatibility using actual evidence. Never claim Rust/Vulkan performance gains without comparable measurements.
- The existing signing identity, saves and published release tags remain intact. Choose the next unused appropriate version at each verified release gate; this roadmap change reserves no version and ships no new APK.

The historical implementation notes in [the master handover](living-sofia-master-handover.md) and [progress ledger](living-sofia-progress.md) retain their original section numbering, evidence references, existing checkmarks and file names. Use this sequence and the updated current GitHub epics when scheduling new work.
