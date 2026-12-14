# Close pedestrian wardrobe review

The 36 close pedestrian GLBs use the same MakeHuman and MPFB system assets (CC0) and animation rigs as before. The new garment finish and trim are generated offline. Use the existing pedestrian build environment with NumPy and SciPy installed and run `MH_ASSETS=$PWD/dist/mhassets/root python tools/build-close-pedestrians.py`. The process writes the models to `dist/close-pedestrians`. The runtime has no new dependencies.

## Blender comparisons

Each pair in the [comparison sheet](visual/people/clothing.jpg) shows the previous step on the left and the new step on the right, with three pairs per row. Each step used a separate GLB generated with the corresponding `step` argument to `tools/peds/wardrobe.py`'s finish function. The production JavaScript loader and skinning code posed the mesh before Blender Workbench rendered its vertex colours and normals. Blender reported a local OpenColorIO version mismatch and used fallback colour management. The captures show design and fit under studio lighting.

| Step | Model | Visual review |
|---|---|---|
| 1 | summer 03 | The green shirt keeps its shaded folds and loses the yellow cast on the hem. |
| 2 | summer 03 | Graphite trousers separate from the shirt at the waist. |
| 3 | summer 04 | Warm neutral shoes and a lighter sole replace the black finish. Widened the crop to check both feet. |
| 4 | winter 01 | A slate suit retains lapel shading and visible sleeve cuffs. |
| 5 | summer 05 | The mustard pullover shows a check pattern across the chest and sleeves. |
| 6 | summer 06 | Dark horizontal bands follow the teal shirt. Bands soften toward the hem. |
| 7 | summer 03 | A small twin peak and sun print stays within the shirt. |
| 8 | summer 01 | The slim zip runs between the open collar and waist, with a brighter pull. |
| 9 | winter 01 | Adjusted the brass buttons from three rows to two to match the coat closures. |
| 10 | winter 01 | Raised the ivory pocket square to clear the top button. |
| 11 | summer 13 | A small flower pin with a red centre sits against the plaid. |
| 12 | winter 02 | Raised the crossed trim to reduce lapel intersections. Its gold edging remains visible across the V. |
| 13 | summer 02 | Extended the brown straps around the shoulders after the first pass ended on the chest. |
| 14 | summer 02 | Rounded the pack corners and checked the seam against the rear straps. |
| 15 | summer 02 | The contrasting zipper has a visible brass pull on the rear pouch. |

## Production check

[Chromium first-person view](visual/people/clothing-web.jpg) shows summer 01 wearing a dark zipped top, blue denim and brown shoes. The production shader renders a darker outfit than the studio preview. The close models contain 14,498 to 15,360 triangles. The small details are designed for close views and do not appear on the lower-detail fallback meshes. Shoulder straps and trim follow the rig without cloth physics. Extreme arm poses may still produce intersections. No handset performance measurement was taken.

Checks passed with `tools/test-close-people-visual.py`, `tools/test-close-people.js`, `tools/test-imported-actors.js`, `tools/test-guard-typing.js`, `tools/test-pedestrian-target.py` and `tools/phase2-inventory.js`.
