# The crowd

The people in the 3D city are photographs of real models, not shapes drawn by
code. Six figures are built in Blender with [MakeHuman](http://www.makehumancommunity.org/)
and its MPFB2 add-on, dressed from the CC0 MakeHuman asset packs, rigged with the
standard rig, posed through a walk cycle, and rendered from eight angles with the
same orthographic camera the game looks through. `atlas.py` stacks the frames into
one sheet per figure, and `render3d.js` draws the right cell for where a walker is
and which way it is heading.

## What it makes

`game/assets/sprites/ped0.png` … `ped5.png`, each 1024 × 2048: eight rows of
viewing directions (row 0 walks straight at the camera, row 4 straight away) and
eight columns of walk frames. A cell is 128 × 256 with the 128 × 192 frame at its
top, so one sprite is 1/8 of the sheet in both axes.

## Running the bake

```bash
# Blender 4.x, with MPFB2 enabled as bl_ext.user_default.mpfb and the
# MakeHuman asset packs (clothes, hair, skins) unpacked somewhere
export MH_ASSETS=/path/to/makehuman/data
B=/path/to/blender

for v in 0 1 2 3 4 5; do
  PED_SAMPLES=24 $B -b --python tools/peds/human.py -- /tmp/peds/v$v $v 8
  python3 tools/peds/atlas.py /tmp/peds/v$v game/assets/sprites/ped$v.png
done
```

`human.py` takes an output directory, a variant index and a frame count, and
reads `PED_SAMPLES`, `PED_W` and `PED_H` from the environment. Each variant is a
different outfit, hair and skin, so the crowd is not a row of clones: two men,
two women (one with long hair), and the last two — a man and a woman — in winter
coats. A variant with the `winter` flag gets a coat body, a collar, a scarf and
a beanie modelled over the dressed body, and its shirt is tinted to the same
wool so the arms read as sleeves. The renderer picks `PED_SHEET.winter` when the
live temperature is eight degrees or below, or when it is snowing.

## Notes for the next change

- The game's camera is orthographic at yaw 45°, pitch 30°; `scene.py` matches it.
  If the camera angle changes, the bake must change with it.
- `PED_SHEET.tall` and `.foot` in `render3d.js` map the frame back onto the world:
  the frame is 2.15 m tall and the ground sits 0.125 m above its bottom edge,
  scaled to `PED_S` — the walker the city drew before the sheets existed.
- Pose-bone rotations are applied in bone space as `Rz @ Rx @ Ry`; the arms hang
  at `ry ±40°` and the fingers curl on `+x`, because the MakeHuman rest hand is a
  splayed claw.
