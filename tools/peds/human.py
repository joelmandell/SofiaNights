"""Bake a dressed MakeHuman figure into a walk cycle of sprites.

    blender -b --python tools/peds/human.py -- <outdir> [variant] [frames]

Needs MPFB2 installed and pointed at a MakeHuman asset root (MH_ASSETS), which
supplies the clothes, hair and skins. Each variant is a different outfit and
palette, so the crowd is not a row of clones.
"""
import bpy, addon_utils, glob, math, os, sys, random, json, importlib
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

# Optional explicit catalogue entry. The legacy numeric command remains valid.
CONFIG = None
if os.environ.get('PED_CONFIG'):
    with open(os.environ['PED_CONFIG'], 'r', encoding='utf-8') as fh:
        _catalogue = json.load(fh)
    _wanted = os.environ.get('PED_ID')
    CONFIG = next((p for p in _catalogue.get('pedestrians', []) if p.get('id') == _wanted), None)
    if CONFIG is None:
        raise SystemExit('PED_ID not found in %s' % os.environ['PED_CONFIG'])

# The production batch uses the CC0 MakeHuman system assets only: one full
# casual suit, shoes, hair and skin per figure. The community outfits named in
# the old sprite README were not vendored here, so using the system pack keeps
# the provenance and redistribution record simple. Shirt/trouser colours are
# retained for the sprite fallback and for the winter coat tint.
OUTFITS = [
    ('male_casualsuit01', 'shoes01', 'short01', 'young_caucasian_male',
     (0.42, 0.50, 0.62), (0.16, 0.17, 0.21), (0.24, 0.16, 0.10), 0),
    ('male_casualsuit03', 'shoes02', 'short02', 'young_african_male',
     (0.66, 0.24, 0.22), (0.15, 0.16, 0.19), (0.18, 0.12, 0.08), 0),
    ('female_casualsuit01', 'shoes03', 'bob01', 'young_caucasian_female',
     (0.86, 0.85, 0.81), (0.22, 0.28, 0.40), (0.46, 0.27, 0.12), 0),
    ('female_casualsuit02', 'shoes04', 'long01', 'young_asian_female',
     (0.30, 0.42, 0.40), (0.24, 0.21, 0.18), (0.12, 0.08, 0.06), 0),
    ('male_casualsuit01', 'shoes05', 'short03', 'middleage_caucasian_male',
     (0.17, 0.20, 0.27), (0.14, 0.15, 0.17), (0.24, 0.16, 0.10), 1),
    ('female_casualsuit01', 'shoes06', 'ponytail01', 'young_caucasian_female2',
     (0.34, 0.22, 0.20), (0.16, 0.17, 0.20), (0.20, 0.13, 0.08), 1),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
bpy.context.preferences.addons['bl_ext.user_default.mpfb'].preferences.mpfb_user_data = ASSETS

if CONFIG:
    shirt = CONFIG['clothes']
    shoes = CONFIG['shoes']
    hair = CONFIG['hair']
    skin = CONFIG['skin']
    shirt_col = tuple(CONFIG['shirt'])
    pants_col = tuple(CONFIG['pants'])
    hair_col = tuple(CONFIG.get('hair_color', (0.20, 0.13, 0.08)))
    winter = bool(CONFIG.get('winter'))
else:
    (shirt, shoes, hair, skin,
     shirt_col, pants_col, hair_col, winter) = OUTFITS[VARIANT % len(OUTFITS)]

if CONFIG:
    HumanService = importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService
    TargetService = importlib.import_module('bl_ext.user_default.mpfb.services.targetservice').TargetService
    macro = TargetService.get_default_macro_info_dict()
    body = CONFIG.get('body', {})
    for key in ('gender', 'age', 'weight', 'muscle', 'height', 'proportions'):
        if key in body:
            macro[key] = float(body[key])
    for key in list(macro.get('race', {})):
        macro['race'][key] = 0.0
    for key, value in (body.get('race') or {'caucasian': 1}).items():
        macro['race'][key] = float(value)
    human = HumanService.create_human(macro_detail_dict=macro)
    bpy.ops.object.select_all(action='DESELECT')
    human.select_set(True)
    bpy.context.view_layer.objects.active = human
else:
    bpy.ops.mpfb.create_human()
bpy.ops.mpfb.add_standard_rig()
for sub, name in (('clothes', shirt), ('clothes', shoes), ('hair', hair)):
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

def wool(name, colour, rough=.85):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*colour, 1)
    bsdf.inputs['Roughness'].default_value = rough
    return mat


def winter_wear(coat_col, scarf_col, hat_col):
    """A coat that reads at sprite size: a body wide enough to hide the
    shoulders, a scarf on the neck and a beanie on the crown. The pieces are
    skinned to the torso/neck/head bones, not left standing in world space,
    so they move with the walking body in the GLB export."""
    parts = []
    def piece(name, bone, maker, colour, rough=.85):
        maker()
        obj = bpy.context.object
        obj.name = name
        parts.append((obj, wool(name, colour, rough), bone))

    piece('coat', 'spine02', lambda: bpy.ops.mesh.primitive_cone_add(
        vertices=18, radius1=.185, radius2=.158, depth=.60, location=(0, 0, 1.10)), coat_col)
    piece('collar', 'neck01', lambda: bpy.ops.mesh.primitive_cone_add(
        vertices=18, radius1=.135, radius2=.112, depth=.08, location=(0, 0, 1.415)), coat_col, .9)
    piece('scarf', 'neck01', lambda: bpy.ops.mesh.primitive_torus_add(
        major_radius=.088, minor_radius=.034, major_segments=16, minor_segments=8,
        location=(0, 0, 1.435)), scarf_col, .95)
    def beanie():
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.100,
                                             location=(0, 0, 1.680))
        bpy.context.object.scale = (1, 1, .82)
    piece('beanie', 'head', beanie, hat_col, .95)
    piece('brim', 'head', lambda: bpy.ops.mesh.primitive_torus_add(
        major_radius=.098, minor_radius=.019, major_segments=16, minor_segments=6,
        location=(0, 0, 1.628)), hat_col, .9)
    for obj, mat, bone in parts:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for poly in obj.data.polygons:
            poly.use_smooth = True
        group = obj.vertex_groups.new(name=bone)
        group.add(range(len(obj.data.vertices)), 1.0, 'REPLACE')
        mod = obj.modifiers.new('Armature', 'ARMATURE')
        mod.object = arm


if winter:
    shirt_col = (0.17, 0.20, 0.27) if VARIANT % 2 == 0 else (0.34, 0.22, 0.20)
    # The suit is the under-layer. A flat wool colour keeps the sleeves
    # reading as winter clothing after the exporter samples base colours.
    suit = bpy.data.objects.get('Human.' + shirt)
    if suit:
        suit.data.materials.clear()
        suit.data.materials.append(wool('winter_suit', shirt_col, .92))

if winter:
    if CONFIG:
        winter_wear(tuple(CONFIG.get('coat', shirt_col)), tuple(CONFIG.get('scarf', (0.52, 0.16, 0.15))),
                    tuple(CONFIG.get('hat', (0.16, 0.19, 0.26))))
    else:
        winter_wear(shirt_col, (0.52, 0.16, 0.15) if VARIANT % 2 == 0 else (0.70, 0.60, 0.34),
                    (0.16, 0.19, 0.26) if VARIANT % 2 == 0 else (0.62, 0.20, 0.18))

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
    """A twelve-pose walk: opposite arm/leg swing, a knee that folds only
    on the swing leg, a toe that rolls off at the back of the stride, and a
    small pelvis bob. The old cycle bent the knee at the back so far that the
    heel flew up and read as a kick from the game camera."""
    p = 2 * math.pi * t
    s = math.sin(p)
    for b in pb:
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (1, 0, 0, 0)
    # thighs carry the step; the left thigh is forward when s is positive
    rot('upperleg01.L', rx=-26 * s)
    rot('upperleg01.R', rx=26 * s)
    # The knee folds while the leg is behind the body and lifting for the
    # next step. Folding it under the body or in front reads as a kick from
    # the game camera, because the heel swings toward the viewer.
    swing_l = max(0.0, -s)
    swing_r = max(0.0, s)
    rot('lowerleg01.L', rx=27 * swing_l ** 1.35)
    rot('lowerleg01.R', rx=27 * swing_r ** 1.35)
    # heel lift at toe-off, then a flat contact; the small forward-contact
    # toe-up keeps the sole from spearing the pavement
    rot('foot.L', rx=13 * swing_l - 5 * max(0.0, s))
    rot('foot.R', rx=13 * swing_r - 5 * max(0.0, -s))
    # arms swing against the legs, with a little elbow follow-through
    rot('upperarm01.L', ry=ARMS_DOWN, rz=-17 * s)
    rot('upperarm01.R', ry=-ARMS_DOWN, rz=17 * s)
    rot('lowerarm01.L', rx=10 * max(0.0, s))
    rot('lowerarm01.R', rx=10 * max(0.0, -s))
    rot('spine02', rz=4.5 * s)
    rot('spine04', rz=-3.0 * s)
    rot('head', rz=-1.5 * s)
    arm.location.z = .014 * abs(s)


def pose_idle():
    for b in pb:
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (1, 0, 0, 0)
    rot('upperarm01.L', ry=ARMS_DOWN)
    rot('upperarm01.R', ry=-ARMS_DOWN)
    rot('upperleg01.L', rz=-2)
    rot('upperleg01.R', rz=2)
    arm.location.z = 0


def _eval_tris(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    me = ev.to_mesh()
    try:
        me.calc_loop_triangles()
        return len(me.loop_triangles)
    finally:
        ev.to_mesh_clear()


def _apply_modifier(obj, mod):
    for other in bpy.context.selected_objects:
        other.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    while obj.modifiers.find(mod.name) > 0:
        bpy.ops.object.modifier_move_up(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def prepare_lowpoly(budget=2850):
    """Reduce the evaluated MakeHuman source to the mobile budget once, in
    rest space, before any pose is evaluated. Decimation preserves the
    vertex groups and UVs; the armature modifier remains, so every captured
    pose has exactly the same triangle topology. The old pipeline rejected
    the 39k-triangle source instead of preparing it."""
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        for mod in list(obj.modifiers):
            if mod.type == 'SUBSURF':
                obj.modifiers.remove(mod)
        if obj.data.shape_keys:
            obj.shape_key_clear()

    def weight(obj):
        n = obj.name.lower()
        if n == 'human':
            return .50
        if 'shoe' in n:
            return .09
        if any(k in n for k in ('hair', 'short', 'long', 'bob', 'pony', 'braid', 'afro')):
            return .09
        if any(k in n for k in ('coat', 'scarf', 'beanie', 'brim', 'collar')):
            return .025
        return .32

    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.polygons)]
    total = sum(_eval_tris(o) for o in meshes)
    print('LOWPOLY before', total, [(o.name, _eval_tris(o)) for o in meshes])
    if total <= budget:
        return
    weights = {o.name: weight(o) for o in meshes}
    wsum = sum(weights.values()) or 1
    for o in meshes:
        tris = _eval_tris(o)
        if tris < 8:
            continue
        desired = budget * weights[o.name] / wsum
        ratio = max(.01, min(1.0, desired / tris))
        mod = o.modifiers.new('LowPoly', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        _apply_modifier(o, mod)
    total = sum(_eval_tris(o) for o in meshes)
    # The collapse ratio is approximate; trim the largest object until the
    # evaluated total really is under the contract budget.
    for _ in range(3):
        if total <= budget:
            break
        o = max(meshes, key=_eval_tris)
        tris = _eval_tris(o)
        if tris < 8:
            break
        ratio = max(.10, (tris - (total - budget)) / tris)
        mod = o.modifiers.new('LowPolyTrim', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        _apply_modifier(o, mod)
        total = sum(_eval_tris(o) for o in meshes)
    print('LOWPOLY after', total, [(o.name, _eval_tris(o)) for o in meshes])
    if total > budget:
        raise SystemExit('low-poly preparation still exceeds the %d triangle budget' % budget)


# Optional compact GLB export from the real rig, rather than a sprite bake.
if os.environ.get('SN_ACTOR_GLB'):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    import actor_export
    prepare_lowpoly()
    if os.environ.get('SN_ACTOR_SKIN', '1') == '1':
        actor_export.skinned_pedestrian(os.environ['SN_ACTOR_GLB'], pose_idle, pose_walk)
    else:
        actor_export.pedestrian(os.environ['SN_ACTOR_GLB'], pose_idle, pose_walk)
    raise SystemExit(0)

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
