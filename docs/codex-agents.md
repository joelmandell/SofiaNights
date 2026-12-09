# SofiaNights: cost-aware Codex agents

This configuration is an instruction-driven model routing workflow, not a built-in Auto model picker. It changes no game runtime files. The lead remains responsible for all work. Model availability depends on your Codex version, provider and account.

| Role | Model | Effort | Scope |
|---|---|---|---|
| Lead | gpt-6.2-sol | high | Plan, route, integrate, verify |
| gameplay | gpt-6.2-sol | high | Simulation and rendering implementation |
| visual_qa | gpt-6.1-terra | medium | Blender, screenshots, Android emulator QA |
| performance | gpt-6.2-sol | high | Profiling and regression measurement |
| maintenance | gpt-6-luna | low | Bounded docs and mechanical tasks |
| release | gpt-6.2-sol | medium | APK and release verification |
| architecture | gpt-6.2-sol | high | Complex cross-system engineering |

```mermaid
flowchart TD
    L[Sol lead] -->|bounded edits| M[Luna maintenance]
    L -->|visual checks| V[Terra visual QA]
    L -->|implementation| G[Sol gameplay]
    L -->|measured bottleneck| P[Sol performance]
    L -->|complex design| A[Sol architecture]
    M --> I[Lead integration]
    V --> I
    G --> I
    P --> I
    A --> I
    I --> R[Sol release preparation]
    R --> Q{Acceptance evidence complete?}
    Q -->|No| L
    Q -->|Yes and authorized| S[Lead commits and publishes]
```

## Starting a session

From a trusted checkout of this branch, update Codex CLI if required, then run `codex`. Check that the selected model and custom agents are available in your account. Project configuration does not override your approval/sandbox settings; grant only the local permissions required for the task. Do not commit credentials or disable safeguards globally.

Example prompt:

> Read AGENTS.md and the current phase handover and roadmap documents. Inspect git status and establish the next unfinished acceptance criterion. Act as the Sol lead and use the repository's cost-aware agents where helpful. Delegate only bounded independent work, use Terra for real visual checks, Luna for mechanical work, and use Sol for all complex architecture or escalation. Never use Astra or any model outside the approved allowlist. Use Blender and the Android emulator when available. Verify each milestone against the engineering contract. Integrate changes yourself, record test and visual evidence, and report any unavailable tools or models. Do not push or publish without explicit authorization for the target branch and release.

For an authorized release run, explicitly state the desired branch, whether main may be updated, and whether a GitHub release should be published. Follow the existing release workflow; do not create duplicate releases if CI already publishes one.

## Quality and cost guardrails

- Maximum three concurrent session threads (including the lead if counted by the CLI); policy limits parallel workers to two. No recursive delegation.
- Strict model allowlist: `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6-luna`. Astra is prohibited without exception, including automatic or manual fallback. If an approved specialist cannot start, use Sol or report the blocker. This is a project instruction policy, not a provider-enforced model restriction; check local CLI overrides.
- Run the applicable documented project tests (including node tools/test-phase1.js, node tools/test-save.js, node tools/test-traffic.js, node tools/test-live.js, python3 tools/test-game.py, and python3 tools/test-visual.py when relevant). Inspect available scripts before executing; do not claim a missing tool passed.
- Use Blender to inspect/rebuild asset geometry through the existing pipeline and Android SDK/adb to test the signed APK when available. Capture day/night, pedestrian gait, vehicle scale, buses/trams, storefronts and street signs in the real renderer when affected. Distinguish observed browser/emulator results from physical device FPS.
- Avoid duplicate context reads, oversized outputs, unbounded retry loops and redundant agent work. The lead records actual usage when the CLI exposes it. No hard spending cap is enforced here.
- At standard short-context API rates, an illustrative equal-token mix of 60% Sol, 30% Terra and 10% Luna costs 75.5% of all-Sol usage, before delegation overhead, different reasoning lengths or cache effects. This is not a forecast of subscription limits or actual savings. Astra is prohibited across the entire workflow.

References: [Custom agents](https://developers.openai.com/codex/subagents), [configuration](https://developers.openai.com/codex/config-reference), [model selection](https://developers.openai.com/api/docs/guides/model-selection).
