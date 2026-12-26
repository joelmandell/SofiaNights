"""Bake one street vehicle into eight viewing directions.

    blender -b --python tools/cars/vehicle.py -- <outdir> <model> [dirs]

The models are built from beveled primitives — a body, a greenhouse of glass,
wheels that stand proud of the sill — because at the size the game draws them
what carries is the silhouette and the way the light falls off the shoulder
line, not the mesh count. Each one is rendered through the same orthographic
camera the city is seen through, so a sprite is the picture the geometry would
have made.

Models: sedan, hatch, van, taxi, police, semi, tram. `sedan`, `hatch` and `van`
are painted a neutral white so the game can tint each one to a different
colour; the taxi, the police car and the tram wear their livery in the bake.
"""
import bpy, math, os, sys, json
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'peds'))
import scene

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
MODEL = argv[1]
DIRS = int(argv[2]) if len(argv) > 2 else 8
SAMPLES = int(os.environ.get('CAR_SAMPLES', '40'))
CELL = int(os.environ.get('CAR_CELL', '128'))

bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, colour, rough=.4, metal=0.0, coat=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


PAINT = mat('paint', (.80, .81, .83), rough=.28, metal=.15, coat=.7)
GLASS = mat('glass', (.035, .045, .055), rough=.06, metal=.2, coat=.9)
SIDE_GLASS = mat('side glass', (.10, .145, .17), rough=.20, metal=.08, coat=.45)
TYRE = mat('tyre', (.035, .035, .04), rough=.85)
RIM = mat('rim', (.60, .62, .65), rough=.30, metal=.95)
CHROME = mat('chrome', (.78, .80, .83), rough=.18, metal=1.0)
TRIM = mat('trim', (.055, .06, .07), rough=.55)
LAMP = mat('lamp', (1, .97, .90), rough=.12, emit=(1, .95, .85), strength=2.2)
TAIL = mat('tail', (.62, .04, .04), rough=.15, emit=(1, .12, .10), strength=1.4)
PLATE = mat('plate', (.86, .86, .82), rough=.5)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    o.modifiers.new('wn', 'WEIGHTED_NORMAL')


def box(name, size, loc, m, bevel=.03, segs=3, rot=(0, 0, 0), smooth_=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = min(segs, 2) if os.environ.get('SN_ACTOR_GLB') else segs
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(40)
    o.data.materials.append(m)
    if smooth_:
        smooth(o)
    return o


def taper(o, sx=1.0, sy=1.0, dy=0.0, bottom=False):
    """Pull one face of a box in, so a greenhouse rakes and a sill tucks under."""
    zs = [v.co.z for v in o.data.vertices]
    z = min(zs) if bottom else max(zs)
    for v in o.data.vertices:
        if abs(v.co.z - z) < 1e-4:
            v.co.x *= sx
            v.co.y = v.co.y * sy + dy
    return o


def cyl(name, r, depth, loc, m, axis='X', verts=32, bevel=.008):
    rot = {'X': (0, math.radians(90), 0), 'Y': (math.radians(90), 0, 0), 'Z': (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 2
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(40)
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = abs(p.normal.z) < .9
    return o


def label(text, size, loc, rot, m, extrude=.004):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = text
    o.data.size = size
    o.data.align_x = 'CENTER'
    o.data.align_y = 'CENTER'
    o.data.extrude = extrude
    if os.path.exists(FONT):
        o.data.font = bpy.data.fonts.load(FONT)
    o.data.materials.append(m)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def wheel(x, y, r=.33, w=.21):
    cyl('tyre', r, w, (x, y, r), TYRE, verts=20, bevel=0)
    cyl('rim', r * .60, w * 1.02, (x, y, r), RIM, verts=16, bevel=0)
    # Join contrasting spokes to the rim so they share its exported rotation.
    rim = bpy.context.object
    for i in range(5):
        a = i * math.tau / 5
        spoke = box('spoke', (.012, .065*r, .41*r),
                    (x+math.copysign(w*.523,x), y-.36*r*math.sin(a), r+.36*r*math.cos(a)),
                    TRIM, bevel=0, rot=(a,0,0), smooth_=False)
        bpy.ops.object.select_all(action='DESELECT')
        rim.select_set(True)
        spoke.select_set(True)
        bpy.context.view_layer.objects.active = rim
        bpy.ops.object.join()
    cyl('hub', r * .20, w * 1.08, (x, y, r), CHROME, verts=10, bevel=0)


def arches(x, y, r, w):
    """The dark well the wheel sits in, so the tyre is not a disc on a slab."""
    cyl('arch', r * 1.05, w * .5, (x, y, r), TRIM, verts=24, bevel=0)


def lights(W, y_front, y_back, z, x):
    for s in (-1, 1):
        box('lamp', (.30, .10, .15), (s * x, y_front, z), LAMP, bevel=.03)
        box('tail', (.28, .09, .13), (s * x, y_back, z), TAIL, bevel=.03)


def plate(y, z, w=.42):
    box('plate', (w, .03, .12), (0, y, z), PLATE, bevel=.01)


def mirrors(y, z, x, colour=PAINT):
    for s in (-1, 1):
        box('mirror', (.10, .07, .07), (s * x, y, z), colour, bevel=.025)


def side_windows(width, cabin, cabin_y, belt, roof):
    """Lay two readable, flush panes on the tapered greenhouse sides."""
    z0, z1 = belt + .075, roof - .12
    if cabin < .8 or z1 <= z0:
        return
    x0 = (width - .20) * .5
    x1 = x0 * .90
    front = (cabin_y + .12, cabin_y + cabin * .5 - .14)
    rear = (cabin_y - cabin * .5 + .14, cabin_y - .12)
    for side in (-1, 1):
        for label_, (y0, y1) in zip(('rear', 'front'), (rear, front)):
            if y1 - y0 < .18:
                continue
            coords = []
            for t, y in ((0, y0), (0, y1), (1, cabin_y + (y1-cabin_y)*.80),
                         (1, cabin_y + (y0-cabin_y)*.80)):
                z = z0 + (z1-z0)*t
                x = side * (x0 + (x1-x0)*t + .002)
                coords.append((x, y, z))
            if side < 0:
                coords.reverse()
            mesh = bpy.data.meshes.new(label_ + ' side glass mesh')
            mesh.from_pydata(coords, [], [(0, 1, 2, 3)])
            mesh.materials.append(SIDE_GLASS)
            pane = bpy.data.objects.new(label_ + ' side glass', mesh)
            bpy.context.collection.objects.link(pane)


# ---------------------------------------------------------------- the models
def panel(name, points, material):
    """Single skin panels keep seams and light inserts within the mobile budget."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], [tuple(range(len(points)))])
    mesh.materials.append(material)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))


def coachwork(L, W, belt, cabin_y, paint):
    hw, end = W / 2, L / 2
    # Lower intake, swept headlight blades, split rear lights and diffuser.
    for i in range(3):
        box('intake_slat', (.67, .022, .017), (0, end+.023, .605+.05*i),
                RIM if i == 2 else TRIM, bevel=0, smooth_=False)
    for sign in (-1, 1):
        x = sign*(hw-.28)
        box('optic', (.42, .036, .153), (x, end+.019, .715), TRIM, bevel=.016, segs=1)
        for i in range(2):
            box('projector', (.117, .024, .053), (x+sign*(i-.5)*.148, end+.041, .705),
                LAMP, bevel=.009, segs=1)
        box('daylight', (.376, .023, .018), (x, end+.043, .764), LAMP, bevel=0, smooth_=False)
        box('tail_blade', (.436, .028, .038), (x, -end-.032, .766), TAIL, bevel=0, smooth_=False)
        box('rear_vent', (.29, .022, .074), (x, -end-.055, .445), TRIM, bevel=0, smooth_=False)
        # Recess lines, handles and a rising shoulder highlight.
        for y in (cabin_y-.64, cabin_y+.27):
            box('handle', (.026, .16, .032), (sign*(hw+.009), y, belt-.105), CHROME, bevel=.008, segs=1)
        box('door_seam', (.012, .012, .43), (sign*(hw+.001), cabin_y, belt-.26), TRIM, bevel=0, smooth_=False)
        box('sill', (.034, L-2.59, .052), (sign*(hw-.02), 0, .429), paint, bevel=.012, segs=1)
        # Creases in the bonnet reflect a different part of the sky.
        y = end-.18
        box('hood_crease', (.039, .71, .021), (sign*W*.294, y-.34, belt+.094),
            paint, bevel=.008, segs=1, rot=(0, 0, sign*.13))


def sedan(paint=PAINT, L=4.60, W=1.80, roof=1.40, cabin=1.80, cabin_y=-.30, boot=1.10, bonnet=1.60):
    """A three-box saloon: bonnet, a cabin set back, a boot, wheels half sunk."""
    hw = W / 2
    cabin *= 1.24
    belt = .92
    taper(box('body', (W, L, belt - .40), (0, 0, (belt + .40) / 2), paint, bevel=.11, segs=4),
          sx=.955, bottom=True)
    box('rocker', (W - .16, L - 1.30, .18), (0, 0, .47), TRIM, bevel=.06)
    box('bonnet', (W - .10, bonnet, .13), (0, L / 2 - bonnet / 2, belt + .03), paint, bevel=.07, segs=4)
    box('boot', (W - .10, boot, .12), (0, -L / 2 + boot / 2, belt + .02), paint, bevel=.07, segs=4)
    taper(box('glass', (W - .20, cabin, roof - belt + .04), (0, cabin_y, (roof + belt) / 2), GLASS,
               bevel=.09, segs=4), sx=.90, sy=.66)
    side_windows(W, cabin, cabin_y, belt, roof)
    box('roof', (W - .34, max(.60, cabin * .67), .09), (0, cabin_y - .04, roof - .01), paint, bevel=.06, segs=4)
    for s in (-1, 1):
        box('bpillar', (.05, .12, roof - belt - .06), (s * (hw - .095), cabin_y - .04, belt + .22),
            paint, bevel=.02)
    box('waist', (W + .005, L - 1.10, .05), (0, 0, belt + .01), TRIM, bevel=.01)
    front, rear = L / 2 - .90, -L / 2 + .90
    wheel(hw - .052, front)
    wheel(-hw + .052, front)
    wheel(hw - .052, rear)
    wheel(-hw + .052, rear)
    for s in (-1, 1):
        arches(s * (hw - .02), front, .32, .21)
        arches(s * (hw - .02), rear, .32, .21)
    lights(W, L / 2 - .02, -L / 2 + .02, .70, hw - .28)
    box('grille', (.78, .05, .13), (0, L / 2 - .01, .66), TRIM, bevel=.02)
    box('bumper', (W - .08, .12, .14), (0, L / 2 - .04, .46), TRIM, bevel=.04)
    box('bumper', (W - .08, .12, .14), (0, -L / 2 + .04, .46), TRIM, bevel=.04)
    plate(L / 2 + .01, .46)
    plate(-L / 2 - .01, .46)
    mirrors(.60, belt + .10, hw + .01)
    coachwork(L, W, belt, cabin_y, paint)
    return L, W, roof


def hatch(paint=PAINT, L=4.05, W=1.76, roof=1.46, cabin=2.25, cabin_y=-.36, spoiler=True):
    """A short tail: the cabin runs to the back and the roof carries a spoiler."""
    hw = W / 2
    belt = .94
    taper(box('body', (W, L, belt - .40), (0, 0, (belt + .40) / 2), paint, bevel=.11, segs=4),
          sx=.955, bottom=True)
    box('rocker', (W - .16, L - 1.30, .18), (0, 0, .47), TRIM, bevel=.06)
    box('bonnet', (W - .10, 1.15, .13), (0, L / 2 - .575, belt + .03), paint, bevel=.07, segs=4)
    taper(box('glass', (W - .20, cabin, roof - belt + .04), (0, cabin_y, (roof + belt) / 2), GLASS,
               bevel=.09, segs=4), sx=.90, sy=.86)
    side_windows(W, cabin, cabin_y, belt, roof)
    box('roof', (W - .34, max(.60, cabin - .67), .09), (0, cabin_y - .06, roof - .01), paint, bevel=.06, segs=4)
    for s in (-1, 1):
        box('bpillar', (.05, .12, roof - belt - .06), (s * (hw - .095), cabin_y - .04, belt + .22),
            paint, bevel=.02)
    box('waist', (W + .005, L - 1.10, .05), (0, 0, belt + .01), TRIM, bevel=.01)
    if spoiler:
        box('spoiler', (W - .32, .22, .05), (0, cabin_y - cabin * .39, roof - .005), paint, bevel=.02)
    front, rear = L / 2 - .785, -L / 2 + .805
    wheel(hw - .052, front)
    wheel(-hw + .052, front)
    wheel(hw - .052, rear)
    wheel(-hw + .052, rear)
    for s in (-1, 1):
        arches(s * (hw - .02), front, .31, .21)
        arches(s * (hw - .02), rear, .31, .21)
    lights(W, L / 2 - .02, -L / 2 + .02, .70, hw - .28)
    box('grille', (.70, .05, .12), (0, L / 2 - .01, .66), TRIM, bevel=.02)
    box('bumper', (W - .08, .12, .14), (0, L / 2 - .04, .46), TRIM, bevel=.04)
    box('bumper', (W - .08, .12, .14), (0, -L / 2 + .04, .46), TRIM, bevel=.04)
    plate(L / 2 + .01, .46)
    plate(-L / 2 - .01, .46)
    mirrors(.58, belt + .10, hw + .01)
    coachwork(L, W, belt, cabin_y, paint)
    return L, W, roof


def van(paint=PAINT, L=5.40, W=2.00, H=2.42, nose=.60):
    """A panel van: a tall slab, a short nose, one raked screen."""
    hw = W / 2
    box('body', (W, L - .55, H - .62), (0, -.28, .62 + (H - .62) / 2), paint, bevel=.13, segs=4)
    box('nose', (W - .06, nose, .74), (0, L / 2 - nose / 2, .62 + .37), paint, bevel=.12, segs=4)
    box('sill', (W - .08, L - .60, .30), (0, -.20, .44), TRIM, bevel=.08)
    box('bonnet', (W - .10, max(.35, nose - .02), .10), (0, L / 2 - nose / 2, 1.40), paint, bevel=.05, segs=4)
    y0, y1 = L/2-.13, L/2-.565
    z0, z1 = 1.39, H-.105
    rake = math.atan2(y0-y1,z1-z0)
    depth = math.hypot(y0-y1,z1-z0)
    box('screen',(W-.15,.065,depth),(0,(y0+y1)/2,(z0+z1)/2),GLASS,rot=(rake,0,0))
    for s in (-1, 1):
        x = s*(hw-.06)
        box('pillar',(.115,.12,depth+.065),(x,(y0+y1)/2,(z0+z1)/2),paint,rot=(rake,0,0))
        points = [(x,y0,z0),(x,y1,z1),(x,y1-.24,z1),(x,y1-.24,z0)]
        panel('quarter', points[::s],GLASS)
        box('door', (.03,.86,z1-z0-.12), (s*hw,y1-.58,(z0+z1)/2), SIDE_GLASS, bevel=.012)
        box('seam', (.02, .02, H - .90), (s * (hw - .015), -.20, 1.20), TRIM, bevel=0)
    box('roof', (W - .12, L - .70, .07), (0, -.30, H - .02), paint, bevel=.05, segs=4)
    wheel(hw - .03, L / 2 - 1.10, r=.36, w=.22)
    wheel(-hw + .03, L / 2 - 1.10, r=.36, w=.22)
    wheel(hw - .03, -L / 2 + 1.15, r=.36, w=.22)
    wheel(-hw + .03, -L / 2 + 1.15, r=.36, w=.22)
    for s in (-1, 1):
        arches(s * (hw - .03), L / 2 - 1.10, .36, .22)
        arches(s * (hw - .03), -L / 2 + 1.15, .36, .22)
    lights(W, L / 2 - .02, -L / 2 + .02, .74, hw - .30)
    box('grille', (.80, .05, .16), (0, L / 2 - .01, .70), TRIM, bevel=.02)
    box('bumper', (W - .08, .13, .22), (0, L / 2 - .05, .46), TRIM, bevel=.05)
    box('bumper', (W - .08, .13, .22), (0, -L / 2 + .05, .46), TRIM, bevel=.05)
    plate(L / 2 + .01, .45)
    plate(-L / 2 - .01, .45)
    mirrors(L / 2 - .55, 1.66, hw + .04)
    return L, W, H


def taxi(L=4.60, W=1.80, roof=1.40):
    """Sofia yellow, a chequer along the doors, a lit sign on the roof."""
    yellow = mat('taxi_yellow', (.92, .66, .05), rough=.30, metal=.1, coat=.6)
    black = mat('taxi_black', (.02, .02, .02), rough=.4)
    white = mat('taxi_white', (.9, .9, .88), rough=.4)
    L, W, H = sedan(yellow, L=L, W=W, roof=roof)
    hw = W / 2
    for s in (-1, 1):
        for i in range(6):
            box('chequer', (.03, .18, .10), (s * (hw - .02), -.55 + i * .26, .72),
                black if i % 2 else white, bevel=.005)
    box('sign', (.46, .20, .16), (0, -.20, roof + .02), white, bevel=.04)
    label('TAXI', .13, (0, -.31, roof + .03), (math.radians(90), 0, 0), black, extrude=.002)
    label('TAXI', .13, (0, -.09, roof + .03), (math.radians(90), 0, math.radians(180)), black, extrude=.002)
    return L, W, roof + .10


def police(L=4.60, W=1.80, roof=1.40):
    """White with the blue band the Bulgarian patrol cars wear, and a light bar."""
    white = mat('police_white', (.90, .90, .91), rough=.26, metal=.1, coat=.6)
    blue = mat('police_blue', (.05, .16, .55), rough=.32, coat=.4)
    L, W, H = sedan(white, L=L, W=W, roof=roof)
    hw = W / 2
    for s in (-1, 1):
        box('band', (.03, 3.10, .22), (s * (hw - .015), -.25, .74), blue, bevel=.01)
        label('ПОЛИЦИЯ', .20, (s * (hw - .005), -.30, .74),
              (math.radians(90), 0, math.radians(90 if s > 0 else -90)), white, extrude=.002)
    box('bar', (.90, .26, .10), (0, -.20, roof), TRIM, bevel=.03)
    box('bar_l', (.34, .20, .07), (-.22, -.20, roof + .06),
        mat('bar_blue', (.1, .25, .9), rough=.1, emit=(.1, .3, 1), strength=2.0), bevel=.02)
    box('bar_r', (.34, .20, .07), (.22, -.20, roof + .06),
        mat('bar_red', (.8, .1, .1), rough=.1, emit=(1, .1, .1), strength=2.0), bevel=.02)
    return L, W, roof + .12


def semi(L=12.4, W=2.50, H=3.50, cab_len=2.30, trailer_len=8.60):
    """A tractor unit and a box trailer: the long one of the boulevard."""
    trailer = mat('trailer', (.82, .83, .85), rough=.45, metal=.25)
    hw = W / 2
    cab_h = min(2.30, H - 1.10)
    cab_z = .62 + cab_h / 2
    box('cab', (W, cab_len, cab_h), (0, L / 2 - cab_len / 2, cab_z), PAINT, bevel=.14, segs=4)
    box('cab_roof', (W - .16, cab_len * .61, .34), (0, L / 2 - cab_len * .61, H - .52), PAINT, bevel=.10, segs=4)
    box('frame',(W-.68,L-.85,.31),(0,0,.68),TRIM,bevel=.04)
    box('screen',(W-.26,.065,.75),(0,L/2,.62+cab_h-.55),SIDE_GLASS,bevel=.028)
    for s in (-1,1):
        box('cab_door',(.038,1.22,.72),(s*hw,L/2-.88,.62+cab_h-.55),GLASS,bevel=.016)
        box('rear_lamp',(.34,.08,.14),(s*(hw-.29),-L/2,.99),TAIL,bevel=.02)
    box('bumper', (W - .06, .20, .50), (0, L / 2 - .02, .55), TRIM, bevel=.05)
    box('grille', (.90, .06, .55), (0, L / 2 - .01, 1.35), CHROME, bevel=.03)
    for s in (-1, 1):
        box('lamp', (.26, .10, .20), (s * (hw - .34), L / 2 - .01, .78), LAMP, bevel=.03)
        box('tank', (.36, .80, .36), (s * (hw - .02), L / 2 - 1.95, 1.00), CHROME, bevel=.10, segs=4)
    trailer_h = H - .90
    trailer_z = .90 + trailer_h / 2
    box('trailer', (W, trailer_len, trailer_h), (0, -L / 2 + trailer_len / 2, trailer_z), trailer, bevel=.06, segs=2)
    box('chassis', (W - .30, trailer_len - .40, .28), (0, -L / 2 + trailer_len / 2, .80), TRIM, bevel=.04)
    for y in (L / 2 - 1.15, -L / 2 + trailer_len * .45, -L / 2 + trailer_len * .75, -L / 2 + .55):
        for s in (-1, 1):
            wheel(s * (hw - .10), y, r=.50, w=.30)
            arches(s * (hw - .06), y, .50, .30)
    for s in (-1, 1):
        box('mud', (.30, 1.30, .10), (s * (hw - .10), -L / 2 + trailer_len * .75, 1.02), TRIM, bevel=.03)
        box('tail', (.22, .08, .30), (s * (hw - .30), -L / 2 + .02, .72), TAIL, bevel=.03)
    box('bumper', (W - .10, .16, .34), (0, -L / 2 + .08, .55), TRIM, bevel=.05)
    plate(-L / 2 - .01, .55, .50)
    plate(L / 2 + .01, .45, .50)
    return L, W, H


def glazing(hw, L, lower, upper, frame, doors, joints, vintage=False):
    """Separate bays, drop lights and right-hand passenger door leaves."""
    for side in (-1, 1):
        x = side * (hw+.012)
        def pane(name, a, b, low, high, depth, material):
            if b <= a:
                return
            u = x+side*depth
            pts = [(u,a,low),(u,b,low),(u,b,high),(u,a,high)]
            panel(name, pts if side > 0 else pts[::-1], material)
        gaps = [(y-.29,y+.29) for y in joints]
        if side > 0:
            for y in doors:
                gaps.append((y-.61,y+.61))
                pane('portal',y-.6,y+.6,.34,upper+.04,.018,TRIM)
                for leaf in (-1,1):
                    mid = y+leaf*.29
                    pane('leaf',mid-.258,mid+.258,.39,upper,.023,frame if vintage else GLASS)
                    pane('door_glass',mid-.20,mid+.20,.96 if vintage else .70,upper-.10,.029,SIDE_GLASS)
                    pane('step',mid-.25,mid+.25,.38,.43,.031,CHROME)
                    pane('door_seal',mid-.20,mid+.20,lower,lower+.055,.032,TRIM)
        a = -L/2+.49
        for b,end in sorted(gaps)+[(L/2-.49,L/2)]:
            if b-a>.30:
                count = max(1,round((b-a)/(1.31 if vintage else 1.65)))
                pitch = (b-a)/count
                for i in range(count):
                    l,r = a+i*pitch+.044,a+(i+1)*pitch-.044
                    pane('glass_seal',l-.03,r+.03,lower-.035,upper+.035,0,TRIM)
                    pane('saloon',l,r,lower,upper,.006,SIDE_GLASS if i%3 else GLASS)
                    pane('sky_band',l,r,upper-.23,upper,.009,GLASS if i%3 else SIDE_GLASS)
                    if vintage:
                        pane('vent_frame',l,r,upper-.26,upper-.22,.012,frame)
                    if i%2==0:
                        pane('latch',l+.06,l+.18,upper-.27,upper-.24,.014,RIM)
            a = max(a,end)
        for y in joints:
            for j in range(7):
                low = y-.28+j*.08
                pane('bellows',low,low+.08,.31,upper+.23,.04,TRIM if j%2 else TYRE)
                pane('rib',low,low+.016,.31,upper+.23,.045,RIM)
        for y in (-L*.41,0,L*.41):
            pane('marker',y-.06,y+.06,.54,.595,.05,AMBER)


AMBER = mat('amber', (.98,.52,.06))
ORANGE = mat('city_orange', (.98,.43,.065))
BLUE = mat('sofia_blue', (.055,.32,.61))
IVORY = mat('ivory', (.88,.87,.79))


def bus(trolley=False, L=12.0, W=2.55, H=3.15, doors=2, articulated=False):
    hw = W/2
    body = BLUE if trolley else ORANGE
    if PROFILE == 'bus-suburban-body':
        body = IVORY
    box('skirt', (W,L,.81), (0,0,.68), body, bevel=.13)
    box('window_band', (W,L,H-1.11), (0,0,(H+1.01)/2), GLASS, bevel=.12)
    box('roofline', (W,L,.15), (0,0,H-.075), body, bevel=.07)
    box('climate', (W*.72,L*.34,.17), (0,-L*.15,H+.06), IVORY, bevel=.055)
    for i in range(6):
        box('roof_vent', (1.22,.058,.02), (0,-L*.15+i*.13-.33,H+.148), TRIM, bevel=0, smooth_=False)
    stops = [L/2-1.15, -.50] if doors < 3 else [L/2-1.15,1.10,-L/2+1.1]
    glazing(hw,L,1.13,H-.33,body,stops,[-.65] if articulated else [])
    for s in (-1,1):
        box('mirror_arm', (.34,.05,.058), (s*hw,L/2-.27,H-.33), TRIM, bevel=0)
        box('mirror', (.105,.16,.34), (s*(hw+.13),L/2-.27,H-.48), TRIM, bevel=.03, segs=1)
        box('headlight_surround', (.50,.048,.20), (s*(hw-.38),L/2,.67), RIM, bevel=.022, segs=1)
        for i in (-1,0,1):
            cyl('headlight',.055,.035,(s*(hw-.38)+i*.135,L/2+.032,.665),LAMP,axis='Y',verts=8,bevel=0)
        box('stop_light', (.15,.055,.47), (s*(hw-.19),-L/2,.77), TAIL, bevel=.018, segs=1)
        box('wiper', (.038,.026,.87), (s*.55,L/2+.026,1.52), TRIM, bevel=0, rot=(0,.88,0))
    box('windscreen',(W-.31,.036,H-1.42),(0,L/2,1.11+(H-1.42)/2),SIDE_GLASS,bevel=.014,segs=1)
    box('display',(W-.34,.045,.30),(0,L/2,H-.29),TYRE,bevel=.018,segs=1)
    for i in range(5):
        box('engine_grille',(W-.62,.026,.035),(0,-L/2,.53+.084*i),TRIM,bevel=0,smooth_=False)
    for y in (L/2-2.62,-L/2+2.62):
        for s in (-1,1):
            wheel(s*(hw-.075),y,r=.48,w=.30)
            arches(s*(hw-.065),y,.48,.30)
    if trolley:
        # A trolleybus is a distinct physical vehicle, not just a blue bus
        # livery. Two articulated collector poles extend above the roof.
        def pole_segment(name, start, end, radius=.038):
            a, b = Vector(start), Vector(end)
            direction = b - a
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=radius, depth=direction.length,
                location=(a + b) * .5,
            )
            obj = bpy.context.object
            obj.name = name
            obj.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
            obj.data.materials.append(mat('trolley_steel', (.28, .31, .34), rough=.32, metal=.82))
            for face in obj.data.polygons:
                face.use_smooth = True

        for side in (-1, 1):
            base = (side * .42, -1.85, H + .10)
            elbow = (side * .48, -2.72, H + .82)
            tip = (side * .58, -4.10, H + 1.48)
            box('trolley_insulator', (.16, .20, .20), base, TRIM, bevel=.035)
            pole_segment('trolley_pole_lower', base, elbow)
            pole_segment('trolley_pole_upper', elbow, tip, radius=.032)
            box('trolley_shoe', (.24, .10, .055), tip, CHROME, bevel=.015)
    plate(L / 2 + .01, .58, .48)
    plate(-L / 2 - .01, .58, .48)
    return L, W, H + (1.55 if trolley else 0)


def tram(L=14.8, W=2.40, H=3.75, sections=1, panto=True):
    """High-floor angular cabs and low-floor swept fronts, facing +Y."""
    hw, end = W/2, L/2
    vintage = PROFILE in ('tram-city-tram','tram-older-bogie','tram-multi-section-a')
    red = mat('vermilion',(.76,.118,.10))
    gold = mat('ochre',(.96,.65,.065))
    belt = red if PROFILE in ('tram-older-bogie','tram-multi-section-a') else gold
    steel = mat('steel',(.37,.40,.45))
    height = H-.69
    # Build the whole cab from connected octagonal rings. The modern
    # windshield leans back, while the older three-pane front is upright.
    def ring(z, inset, radius):
        y = end-inset
        return [(x,d,z) for x,d in [(hw,-y+radius),(hw,y-radius),(hw-radius,y),
            (-hw+radius,y),(-hw,y-radius),(-hw,-y+radius),(-hw+radius,-y),(hw-radius,-y)]]
    rows = ([(.30,.045,.30),(.49,0,.26),(.99,0,.26),(1.2,0,.26),
             (height-.34,.06,.26),(height-.16,.07,.29),(height,.12,.32)] if vintage else
            [(.19,.12,.29),(.45,0,.22),(.94,0,.23),(1.14,.015,.24),
             (height-.38,.28,.22),(height-.13,.39,.22),(height,.56,.20)])
    colors = [TRIM,belt,IVORY,IVORY,belt,IVORY] if vintage else [TRIM,IVORY,gold,BLUE,BLUE,TRIM]
    lower = ring(*rows[0])
    for i,row in enumerate(rows[1:]):
        upper = ring(*row)
        for j in range(8):
            k = (j+1)%8
            col = colors[i]
            if j not in (0,4) and i==3:
                col = SIDE_GLASS if j in (2,6) else GLASS
            if j not in (0,4) and i==4:
                col = TRIM
            panel('cab_shell',[lower[j],lower[k],upper[k],upper[j]],col)
        lower = upper
    panel('roof',lower,steel)
    joints = [-end+L*i/sections for i in range(1,sections)]
    doors = [end-1.42,-end+1.42]
    if sections!=2:
        doors.append(0)
    glazing(hw,L,1.32 if vintage else 1.18,height-.39,IVORY if vintage else BLUE,doors,joints,vintage)
    for side in (-1,1):
        for d in (-1,1):
            x = side*(hw-.51)
            if vintage:
                cyl('lamp_rim',.145,.05,(x,d*end,.74),TRIM,axis='Y',verts=12,bevel=0)
                cyl('optic',.102,.045,(x,d*(end+.028),.74),LAMP if d>0 else TAIL,axis='Y',verts=12,bevel=0)
                box('split_screen',(.046,.036,height-1.54),(side*.37,d*(end-.017),(height+.86)/2),
                    IVORY,bevel=0,rot=(d*math.atan(.06/(height-1.54)),0,0))
            else:
                box('lamp_bezel',(.48,.055,.16),(x,d*end,.79),TRIM,bevel=.024,segs=1)
                box('blade',(.375,.035,.044),(x,d*(end+.033),.8),LAMP if d>0 else TAIL,bevel=0)
            box('indicator',(.11,.056,.065),(side*(hw-.32),d*end,.57),AMBER,bevel=0)
    for j in range(sections):
        y = -end+(j+.5)*L/sections
        box('roof_gear',(1.48,min(2.40,L/sections*.44),.15),(0,y,height+.065),steel,bevel=.055)
        for k in range(4):
            box('louvre',(1.02,.08,.02),(0,y-.34+k*.19,height+.145),TRIM,bevel=0,smooth_=False)
    if panto:
        # Z-shaped collector with a continuous elbow and double contact shoe.
        anchor = -end+2.6
        for s in (-1,1):
            for y0,z0,y1,z1 in [(anchor,height+.06,anchor+1.03,height+.36),
                                  (anchor+1.03,height+.36,anchor-.22,H-.06)]:
                box('arm',(.052,math.hypot(y1-y0,z1-z0),.052),
                    (s*.32,(y0+y1)/2,(z0+z1)/2),TRIM,bevel=0,rot=(math.atan2(z1-z0,y1-y0),0,0))
            box('shoe',(1.48,.052,.045),(0,anchor-.22+s*.052,H-.044),steel,bevel=0)
    for y in (end-2.60,-end+2.60):
        box('bogie',(W-.30,2.30,.41),(0,y,.38),TRIM,bevel=.06)
        for s in (-1,1):
            for dy in (-.75,.75):
                cyl('tram_wheel',.30,.14,(s*(hw-.15),y+dy,.30),steel,verts=18,bevel=0)
    return L,W,H


MODELS = {
    'sedan': (sedan, 128), 'hatch': (hatch, 128), 'van': (van, 128),
    'taxi': (taxi, 128), 'police': (police, 128),
    'semi': (semi, 256), 'tram': (tram, 256),
    'bus': (lambda **kw: bus(False, **kw), 256),
    'trolleybus': (lambda **kw: bus(True, **kw), 256),
}

PROFILE = os.environ.get('VEHICLE_PROFILE')
if PROFILE:
    catalogue_path = os.environ['VEHICLE_CATALOGUE']
    with open(catalogue_path, 'r', encoding='utf-8') as fh:
        catalogue = json.load(fh)
    entry = next((v for v in catalogue.get('vehicles', []) if v.get('id') == PROFILE), None)
    if entry is None:
        raise SystemExit('VEHICLE_PROFILE not found: %s' % PROFILE)
    if entry['model'] not in MODELS:
        raise SystemExit('unknown vehicle model: %s' % entry['model'])
    build = lambda: MODELS[entry['model']][0](**entry.get('params', {}))
    cell_default = MODELS[entry['model']][1]
else:
    build, cell_default = MODELS[MODEL]
if 'CAR_CELL' not in os.environ:
    CELL = cell_default
L, W, H = build()

if os.environ.get('SN_ACTOR_GLB'):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    import actor_export
    actor_export.prepare_static()
    if os.environ.get('SN_WHEEL_RANGES_OUT'):
        actor_export.write_wheel_capture(os.environ['SN_WHEEL_RANGES_OUT'])
    actor_export.vehicle(os.environ['SN_ACTOR_GLB'])
    raise SystemExit(0)

# the frame has to hold the body at its widest bearing, which is 45 degrees
# across the diagonal, plus a margin
scale = (L + W) * 0.7071 + max(.45, H * .35)
pivot = bpy.data.objects.new('pivot', None)
bpy.context.collection.objects.link(pivot)
for o in list(bpy.data.objects):
    if o.type in ('MESH', 'ARMATURE') and o.parent is None:
        o.parent = pivot

scene.setup(cell_w=CELL, cell_h=CELL, samples=SAMPLES, scale=scale,
            look_z=H * .46, dist=max(12.0, L))
os.makedirs(OUT, exist_ok=True)
for d in range(DIRS):
    pivot.rotation_euler = (0, 0, math.radians(360.0 * d / DIRS + 225))
    bpy.context.scene.render.filepath = os.path.join(OUT, 'd%02d.png' % d)
    bpy.ops.render.render(write_still=True)
print('BAKED', MODEL, 'scale', round(scale, 3), 'cell', CELL)
