#!/usr/bin/env python3
"""Exercise the GLB writer without Blender. Fixture only, never shipped."""
import sys
from pathlib import Path
from actor_export import write_glb, _apply_export_tint

out = Path(sys.argv[1])
assert _apply_export_tint((1, .8, .6), (0.25, 0.5, 1)) == (.25, .4, .6), 'texture tint was not baked into vertex colours'
assert _apply_export_tint((1, .8, .6), None) == (1, .8, .6), 'untinted texture changed'
p = [-.2,0,-.1,.2,0,.1,0,1.7,0]
n = [0,0,1]*3
c = [.6,.5,.4]*3
topology = [('fixture',(0,1,2),(0,1,2))]
rest = (p,n,c,topology)
poses = []
for i in range(12):
    pp = list(p)
    pp[2] += i*.003
    poses.append((pp,n,c,topology))
write_glb(out/'ped.glb',rest,poses)
write_glb(out/'car.glb',rest)
bad = list(poses)
bad[0] = (p,n,c,[])
try:
    write_glb(out/'bad.glb',rest,bad)
    raise AssertionError('topology mismatch accepted')
except ValueError as e:
    assert 'topology' in str(e)
try:
    write_glb(out/'bad.glb',rest,budget=0)
    raise AssertionError('triangle budget ignored')
except ValueError as e:
    assert 'budget' in str(e)
