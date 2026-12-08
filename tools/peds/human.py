"""Bake a dressed MakeHuman figure into a walk cycle of sprites.

    blender -b --python tools/peds/human.py -- <outdir> [variant] [frames]

Needs MPFB2 installed and pointed at a MakeHuman asset root (MH_ASSETS), which
supplies the clothes, hair and skins. Each variant is a different outfit and
palette, so the crowd is not a row of clones.
"""
import bpy, addon_utils, glob, math, os, sys, random
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
VARIANT = int(argv[1]) if len(argv) > 1 else 0
FRAMES = int(argv[2]) if len(argv) > 2 else 8
DIRS = 8
ASSETS = os.environ.get('MH_ASSETS', '/tmp/mhassets/root')
SAMPLES = int(os.environ.get('PED_SAMPLES', '36'))

# name, shirt, trousers, shoes, hair, shirt colour, trouser colour, hair colour
OUTFITS = [
    ('namuhekam_male_polo_shirt', 'cortu_cargo_pants', 'cortu_floppy_overknee_shoes',
     'cortu_short_messy_hair', 'toigo_light_skin_female_bronze',
     (0.42, 0.50, 0.62), (0.16, 0.17, 0.21), (0.24, 0.16, 0.10)),
    ('elvs_crude_t-shirt_male', 'toigo_wool_pants', 'cortu_floppy_overknee_shoes',
     'littleright_bobcut_hair', 'callharvey3d_midtoned_female',
     (0.66, 0.24, 0.22), (0.15, 0.16, 0.19), (0.18, 0.12, 0.08)),
    ('joepal_crude_t-shirt_female', 'toigo_wool_pants', 'cortu_floppy_overknee_shoes',
     'toigo_blunt_bob', 'toigo_light_skin_female_ginger',
     (0.86, 0.85, 0.81), (0.22, 0.28, 0.40), (0.46, 0.27, 0.12)),
    ('toigo_basic_tucked_t-shirt', 'cortu_cargo_pants', 'cortu_floppy_overknee_shoes',
     'cortu_shaggy_green_hair', 'toigo_light_skin_with_makeup',
     (0.32, 0.38, 0.30), (0.28, 0.26, 0.22), (0.11, 0.09, 0.07)),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
bpy.context.preferences.addons['bl_ext.user_default.mpfb'].preferences.mpfb_user_data = ASSETS

(shirt, pants, shoes, hair, skin,
 shirt_col, pants_col, hair_col) = OUTFITS[VARIANT % len(OUTFITS)]
bpy.ops.mpfb.create_human()
bpy.ops.mpfb.add_standard_rig()
for sub, name in (('clothes', shirt), ('clothes', pants), ('clothes', shoes), ('hair', hair)):
    f = glob.glob(os.path.join(ASSETS, sub, name, '*.mhclo'))
    if not f:
        raise SystemExit('missing asset %s/%s' % (sub, name))
    bpy.ops.mpfb.load_clothes(filepath=f[0])

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
pb = arm.pose.bones


def tint(mat, colour, keep_texture=True):
    """Drive a material to a flat colour, optionally keeping its texture as detail."""
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    base = bsdf.inputs['Base Color']
    if keep_texture and base.is_linked:
        src = base.links[0].from_socket
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = .75
        nt.links.new(src, mix.inputs[6])
        mix.inputs[7].default_value = (*colour, 1)
        nt.links.new(mix.outputs[2], base)
    else:
        base.default_value = (*colour, 1)


def apply_skin(mesh, name):
    folder = os.path.join(ASSETS, 'skins', name)
    mhmat = glob.glob(os.path.join(folder, '*.mhmat'))
    if not mhmat:
        return
    tex, colour = None, (0.85, 0.72, 0.62)
    for line in open(mhmat[0], errors='ignore'):
        if line.startswith('diffuseTexture'):
            tex = os.path.join(folder, line.split(None, 1)[1].strip())
        elif line.startswith('diffuseColor'):
            colour = tuple(float(v) for v in line.split()[1:4])
    mat = bpy.data.materials.new('skin')
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = .62
    bsdf.inputs['Subsurface Weight'].default_value = .12
    bsdf.inputs['Subsurface Radius'].default_value = (.4, .16, .1)
    if tex and os.path.exists(tex):
        img = mat.node_tree.nodes.new('ShaderNodeTexImage')
        img.image = bpy.data.images.load(tex)
        mat.node_tree.links.new(img.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*colour, 1)
    mesh.data.materials.clear()
    mesh.data.materials.append(mat)


for o in bpy.data.objects:
    if o.type == 'MESH' and o.name == 'Human':
        apply_skin(o, skin)

for m in bpy.data.materials:
    n = m.name.lower()
    if 'shirt' in n or 't-shirt' in n or 'tshirt' in n or 'polo' in n:
        tint(m, shirt_col)
    elif 'pant' in n or 'trouser' in n or 'jean' in n or 'short' in n or 'cargo' in n:
        tint(m, pants_col)
    elif 'hair' in n:
        tint(m, hair_col, keep_texture=False)

# ---- the walk, in armature space ----
def rot(bone, rx=0.0, ry=0.0, rz=0.0):
    B = pb[bone].bone.matrix_local.to_3x3()
    R = (Matrix.Rotation(math.radians(rz), 3, 'Z')
         @ Matrix.Rotation(math.radians(rx), 3, 'X')
         @ Matrix.Rotation(math.radians(ry), 3, 'Y'))
    pb[bone].rotation_mode = 'QUATERNION'
    pb[bone].rotation_quaternion = (B.inverted() @ R @ B).to_quaternion()


ARMS_DOWN = 40.0   # the rest pose is a wide A; bring the arms to the sides


def pose_walk(t):
    """t in [0,1) round the cycle."""
    s = math.sin(2 * math.pi * t)
    for b in pb:
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (1, 0, 0, 0)
    rot('upperleg01.L', rx=-24 * s)
    rot('upperleg01.R', rx=24 * s)
    rot('lowerleg01.L', rx=38 * max(0.0, -math.sin(2 * math.pi * t - .55)))
    rot('lowerleg01.R', rx=38 * max(0.0, -math.sin(2 * math.pi * t - .55 + math.pi)))
    rot('foot.L', rx=10 * max(0.0, s))
    rot('foot.R', rx=10 * max(0.0, -s))
    rot('upperarm01.L', ry=ARMS_DOWN, rz=-5 * s)
    rot('upperarm01.R', ry=-ARMS_DOWN, rz=5 * s)
    rot('spine02', rz=4 * s)
    rot('spine04', rz=-3 * s)
    rot('head', rz=-2 * s)
    arm.location.z = .012 * abs(math.cos(2 * math.pi * t))


def pose_idle():
    for b in pb:
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (1, 0, 0, 0)
    rot('upperarm01.L', ry=ARMS_DOWN)
    rot('upperarm01.R', ry=-ARMS_DOWN)
    rot('upperleg01.L', rz=-2)
    rot('upperleg01.R', rz=2)
    arm.location.z = 0


# a pivot at the feet, so each direction turns on the spot
pivot = bpy.data.objects.new('pivot', None)
bpy.context.collection.objects.link(pivot)
for o in list(bpy.data.objects):
    if o.type in ('MESH', 'ARMATURE') and o.parent is None:
        o.parent = pivot

scene.setup(cell_w=int(os.environ.get('PED_W', 128)), cell_h=int(os.environ.get('PED_H', 192)), samples=SAMPLES, scale=2.15)
os.makedirs(OUT, exist_ok=True)
for d in range(DIRS):
    pivot.rotation_euler = (0, 0, math.radians(360.0 * d / DIRS + 45))
    for f in range(FRAMES):
        pose_walk(f / FRAMES)
        bpy.context.scene.render.filepath = os.path.join(OUT, 'd%02d_f%02d.png' % (d, f))
        bpy.ops.render.render(write_still=True)
    pose_idle()
    bpy.context.scene.render.filepath = os.path.join(OUT, 'd%02d_idle.png' % d)
    bpy.ops.render.render(write_still=True)
print('BAKED', OUT)
