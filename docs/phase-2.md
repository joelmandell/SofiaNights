# Phase 2 — Living Sofia: asset and visual identity foundation

This is the first implementation slice, not a finished 4.0 asset overhaul.

- A shared JS asset catalogue now owns the 24 existing landmark GLBs and five shop profiles.
- Three stable banitsa bakery variants use the existing street-facing storefront layout: traditional gabled shop, urban flat-roof shop and hip-roof pavilion. The existing persisted `building.variant` field determines the appearance, so demolition, reload and moving cannot silently change the chosen asset. No new save field is needed.
- The existing offline-first GLB reader now checks GLB version, length, chunk and accessor bounds, supported attribute formats, index ranges, finite positions and nonempty footprint. Failed loads use a 60-second retry cooldown and preserve existing procedural fallback geometry.
- Asset contract tests parse all 24 shipped landmark assets and verify shop variation and malformed GLB rejection. They run in quality and signed-release workflows.

## Next slices

1. Author original, mobile-budget GLB pedestrian, car and residential assets with documented dimensions, ground anchor, forward axis, LODs, material and licensing metadata.
2. Introduce skinned animation and shared asset instances rather than expanding every pedestrian's vertices per frame.
3. Calibrate pedestrian, eye, vehicle and building presentation scale together; preserve geographic coordinates and save masks until a deliberate migration is approved.
4. Generate shared previews from the same 3D assets used in the city; keep street frontage and collision contracts intact.
5. Expand towards the Living Sofia asset targets: 30–50 pedestrians, 15–20 cars, 8–12 vans/trucks, 6–10 buses/trolleybuses, 5–8 trams, 30–50 residential variants, 15–20 vegetation and 40–60 street furniture assets.

The current GLB subset is intentionally single-mesh, single-primitive, vertex-colour geometry. It does not yet support imported textures, skins, node transforms or animated glTF scenes. Phase 1 visual and physical-device approval remain open; no APK version bump is made by this slice.

The dense fixture now includes all three bakery appearances and the browser suite captures each at close range. Save snapshots include the existing variant field; visual captures remain unapproved candidates.
