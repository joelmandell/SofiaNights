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
import bpy, math, os, sys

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
        b.segments = segs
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
    cyl('tyre', r, w, (x, y, r), TYRE)
    cyl('rim', r * .60, w * 1.02, (x, y, r), RIM, verts=24, bevel=.006)
    cyl('hub', r * .20, w * 1.08, (x, y, r), CHROME, verts=16, bevel=.004)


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


# ---------------------------------------------------------------- the models
def sedan(paint=PAINT, L=4.60, W=1.80):
    """A three-box saloon: bonnet, a cabin set back, a boot, wheels half sunk."""
    hw = W / 2
    belt, roof = .92, 1.40
    taper(box('body', (W, L, belt - .40), (0, 0, (belt + .40) / 2), paint, bevel=.11, segs=4),
          sx=.955, bottom=True)
    box('rocker', (W - .16, L - 1.30, .18), (0, 0, .47), TRIM, bevel=.06)
    box('bonnet', (W - .10, 1.60, .13), (0, 1.42, belt + .03), paint, bevel=.07, segs=4)
    box('boot', (W - .10, 1.10, .12), (0, -1.72, belt + .02), paint, bevel=.07, segs=4)
    taper(box('glass', (W - .20, 1.80, roof - belt + .04), (0, -.30, (roof + belt) / 2), GLASS,
               bevel=.09, segs=4), sx=.90, sy=.80)
    box('roof', (W - .34, 1.34, .09), (0, -.34, roof - .01), paint, bevel=.06, segs=4)
    for s in (-1, 1):
        box('bpillar', (.05, .12, roof - belt - .06), (s * (hw - .095), -.34, belt + .22),
            paint, bevel=.02)
    box('waist', (W + .005, L - 1.10, .05), (0, 0, belt + .01), TRIM, bevel=.01)
    wheel(hw - .02, 1.40)
    wheel(-hw + .02, 1.40)
    wheel(hw - .02, -1.40)
    wheel(-hw + .02, -1.40)
    for s in (-1, 1):
        arches(s * (hw - .02), 1.40, .32, .21)
        arches(s * (hw - .02), -1.40, .32, .21)
    lights(W, L / 2 - .02, -L / 2 + .02, .70, hw - .28)
    box('grille', (.78, .05, .13), (0, L / 2 - .01, .66), TRIM, bevel=.02)
    box('bumper', (W - .08, .12, .14), (0, L / 2 - .04, .46), TRIM, bevel=.04)
    box('bumper', (W - .08, .12, .14), (0, -L / 2 + .04, .46), TRIM, bevel=.04)
    plate(L / 2 + .01, .46)
    plate(-L / 2 - .01, .46)
    mirrors(.60, belt + .10, hw + .01)
    return L, W, roof


def hatch(paint=PAINT, L=4.05, W=1.76):
    """A short tail: the cabin runs to the back and the roof carries a spoiler."""
    hw = W / 2
    belt, roof = .94, 1.46
    taper(box('body', (W, L, belt - .40), (0, 0, (belt + .40) / 2), paint, bevel=.11, segs=4),
          sx=.955, bottom=True)
    box('rocker', (W - .16, L - 1.30, .18), (0, 0, .47), TRIM, bevel=.06)
    box('bonnet', (W - .10, 1.15, .13), (0, 1.32, belt + .03), paint, bevel=.07, segs=4)
    taper(box('glass', (W - .20, 2.25, roof - belt + .04), (0, -.36, (roof + belt) / 2), GLASS,
               bevel=.09, segs=4), sx=.90, sy=.86)
    box('roof', (W - .34, 1.58, .09), (0, -.42, roof - .01), paint, bevel=.06, segs=4)
    for s in (-1, 1):
        box('bpillar', (.05, .12, roof - belt - .06), (s * (hw - .095), -.40, belt + .22),
            paint, bevel=.02)
    box('waist', (W + .005, L - 1.10, .05), (0, 0, belt + .01), TRIM, bevel=.01)
    box('spoiler', (W - .32, .14, .05), (0, -1.46, roof - .01), paint, bevel=.02)
    wheel(hw - .02, 1.24)
    wheel(-hw + .02, 1.24)
    wheel(hw - .02, -1.22)
    wheel(-hw + .02, -1.22)
    for s in (-1, 1):
        arches(s * (hw - .02), 1.24, .31, .21)
        arches(s * (hw - .02), -1.22, .31, .21)
    lights(W, L / 2 - .02, -L / 2 + .02, .70, hw - .28)
    box('grille', (.70, .05, .12), (0, L / 2 - .01, .66), TRIM, bevel=.02)
    box('bumper', (W - .08, .12, .14), (0, L / 2 - .04, .46), TRIM, bevel=.04)
    box('bumper', (W - .08, .12, .14), (0, -L / 2 + .04, .46), TRIM, bevel=.04)
    plate(L / 2 + .01, .46)
    plate(-L / 2 - .01, .46)
    mirrors(.58, belt + .10, hw + .01)
    return L, W, roof


def van(paint=PAINT, L=5.40, W=2.00, H=2.42):
    """A panel van: a tall slab, a short nose, one raked screen."""
    hw = W / 2
    box('body', (W, L - .55, H - .62), (0, -.28, .62 + (H - .62) / 2), paint, bevel=.13, segs=4)
    box('nose', (W - .06, .60, .74), (0, L / 2 - .30, .62 + .37), paint, bevel=.12, segs=4)
    box('sill', (W - .08, L - .60, .30), (0, -.20, .44), TRIM, bevel=.08)
    box('bonnet', (W - .10, .58, .10), (0, L / 2 - .29, 1.40), paint, bevel=.05, segs=4)
    box('screen', (W - .16, .05, 1.05), (0, L / 2 - .035, 1.86), GLASS, bevel=.03,
        rot=(math.radians(14), 0, 0))
    for s in (-1, 1):
        box('door', (.03, 1.05, .54), (s * (hw - .085), L / 2 - .78, 1.72), GLASS, bevel=.02)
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


def taxi():
    """Sofia yellow, a chequer along the doors, a lit sign on the roof."""
    yellow = mat('taxi_yellow', (.92, .66, .05), rough=.30, metal=.1, coat=.6)
    black = mat('taxi_black', (.02, .02, .02), rough=.4)
    white = mat('taxi_white', (.9, .9, .88), rough=.4)
    L, W, H = sedan(yellow)
    hw = W / 2
    for s in (-1, 1):
        for i in range(6):
            box('chequer', (.03, .18, .10), (s * (hw - .02), -.55 + i * .26, .72),
                black if i % 2 else white, bevel=.005)
    box('sign', (.46, .20, .16), (0, -.20, 1.42), white, bevel=.04)
    label('TAXI', .13, (0, -.31, 1.43), (math.radians(90), 0, 0), black, extrude=.002)
    label('TAXI', .13, (0, -.09, 1.43), (math.radians(90), 0, math.radians(180)), black, extrude=.002)
    return L, W, 1.50


def police():
    """White with the blue band the Bulgarian patrol cars wear, and a light bar."""
    white = mat('police_white', (.90, .90, .91), rough=.26, metal=.1, coat=.6)
    blue = mat('police_blue', (.05, .16, .55), rough=.32, coat=.4)
    L, W, H = sedan(white)
    hw = W / 2
    for s in (-1, 1):
        box('band', (.03, 3.10, .22), (s * (hw - .015), -.25, .74), blue, bevel=.01)
        label('ПОЛИЦИЯ', .20, (s * (hw - .005), -.30, .74),
              (math.radians(90), 0, math.radians(90 if s > 0 else -90)), white, extrude=.002)
    box('bar', (.90, .26, .10), (0, -.20, 1.40), TRIM, bevel=.03)
    box('bar_l', (.34, .20, .07), (-.22, -.20, 1.46),
        mat('bar_blue', (.1, .25, .9), rough=.1, emit=(.1, .3, 1), strength=2.0), bevel=.02)
    box('bar_r', (.34, .20, .07), (.22, -.20, 1.46),
        mat('bar_red', (.8, .1, .1), rough=.1, emit=(1, .1, .1), strength=2.0), bevel=.02)
    return L, W, 1.52


def semi():
    """A tractor unit and a box trailer: the long one of the boulevard."""
    trailer = mat('trailer', (.82, .83, .85), rough=.45, metal=.25)
    L, W = 12.4, 2.50
    hw = W / 2
    box('cab', (W, 2.30, 2.30), (0, L / 2 - 1.15, .62 + 1.15), PAINT, bevel=.14, segs=4)
    box('cab_roof', (W - .16, 1.40, .34), (0, L / 2 - 1.40, 2.98), PAINT, bevel=.10, segs=4)
    box('screen', (W - .22, .08, .78), (0, L / 2 - .10, 2.16), GLASS, bevel=.03,
        rot=(math.radians(-8), 0, 0))
    for s in (-1, 1):
        box('cab_door', (.03, 1.10, .62), (s * (hw - .07), L / 2 - 1.25, 2.10), GLASS, bevel=.02)
    box('bumper', (W - .06, .20, .50), (0, L / 2 - .02, .55), TRIM, bevel=.05)
    box('grille', (.90, .06, .55), (0, L / 2 - .01, 1.35), CHROME, bevel=.03)
    for s in (-1, 1):
        box('lamp', (.26, .10, .20), (s * (hw - .34), L / 2 - .01, .78), LAMP, bevel=.03)
        box('tank', (.36, .80, .36), (s * (hw - .02), L / 2 - 1.95, 1.00), CHROME, bevel=.10, segs=4)
    box('trailer', (W, 8.60, 2.60), (0, -1.70, .90 + 1.30), trailer, bevel=.06, segs=2)
    box('chassis', (W - .30, 8.20, .28), (0, -1.70, .80), TRIM, bevel=.04)
    for y in (L / 2 - 1.15, -1.10, -1.95, -2.80):
        for s in (-1, 1):
            wheel(s * (hw - .10), y, r=.50, w=.30)
            arches(s * (hw - .06), y, .50, .30)
    for s in (-1, 1):
        box('mud', (.30, 1.30, .10), (s * (hw - .10), -1.95, 1.02), TRIM, bevel=.03)
        box('tail', (.22, .08, .30), (s * (hw - .30), -L / 2 + .02, .72), TAIL, bevel=.03)
    box('bumper', (W - .10, .16, .34), (0, -L / 2 + .08, .55), TRIM, bevel=.05)
    plate(-L / 2 - .01, .55, .50)
    plate(L / 2 + .01, .45, .50)
    return L, W, 3.50


def bus(trolley=False):
    """A contemporary low-floor city bus. The trolleybus shares the body and
    adds a pair of roof poles; both are fictional approximations of the Sofia
    fleet, not claims about a specific vehicle."""
    body = mat('bus_body', (.90, .90, .86) if not trolley else (.82, .88, .94), rough=.34, coat=.45)
    band = mat('bus_band', (.16, .43, .27) if not trolley else (.12, .34, .62), rough=.34, coat=.35)
    glass = mat('bus_glass', (.035, .055, .070), rough=.05, metal=.2, coat=.9)
    door = mat('bus_door', (.10, .13, .15), rough=.30)
    steel = mat('bus_steel', (.42, .44, .46), rough=.40, metal=.8)
    L, W, H = 12.0, 2.55, 3.15
    hw = W / 2
    box('skirt', (W, L, .55), (0, 0, .45), band, bevel=.10, segs=3)
    box('body', (W, L, H - 1.0), (0, 0, .70 + (H - 1.0) / 2), body, bevel=.14, segs=4)
    box('roof', (W - .12, L - .18, .18), (0, 0, H - .05), body, bevel=.08, segs=3)
    # window band, cut by body-coloured pillars; the door glass is a darker run
    for s in (-1, 1):
        box('win', (.045, L - 1.45, .86), (s * (hw - .006), 0, 2.22), glass, bevel=.02)
        for y in (-L / 2 + 1.0, -L / 2 + 2.55, -L / 2 + 5.0, -L / 2 + 7.4, -L / 2 + 9.9, L / 2 - 1.0):
            box('pillar', (.06, .11, .90), (s * (hw - .02), y, 2.22), body, bevel=.015)
        box('door', (.05, 1.15, 1.95), (s * (hw - .02), -L / 2 + 2.55, 1.60), door, bevel=.02)
        box('door_win', (.05, .95, .76), (s * (hw - .03), -L / 2 + 2.55, 2.22), glass, bevel=.02)
        box('mirror', (.12, .08, .10), (s * (hw + .06), L / 2 - .65, 2.55), body, bevel=.025)
    for d in (-1, 1):
        y = d * (L / 2 - .015)
        box('screen', (W - .26, .06, .94), (0, y, 2.22), glass, bevel=.025)
        box('bumper', (W - .10, .14, .22), (0, d * (L / 2 - .05), .50), TRIM, bevel=.04)
        box('lamp', (.30, .10, .16), (-hw + .36, y, .78), LAMP, bevel=.03)
        box('lamp', (.30, .10, .16), (hw - .36, y, .78), LAMP, bevel=.03)
        box('tail', (.26, .09, .14), (-hw + .36, y, .78), TAIL, bevel=.03)
        box('tail', (.26, .09, .14), (hw - .36, y, .78), TAIL, bevel=.03)
    # the route blind is deliberately blank: the runtime paints the live number
    box('route', (.86, .06, .24), (0, L / 2 - .02, 2.88), mat('bus_route', (.96, .78, .12), rough=.3, emit=(1, .75, .1), strength=.8), bevel=.02)
    for y in (L / 2 - 2.20, -L / 2 + 2.20):
        for s in (-1, 1):
            wheel(s * (hw - .12), y, r=.48, w=.30)
            arches(s * (hw - .10), y, .48, .30)
    plate(L / 2 + .01, .58, .48)
    plate(-L / 2 - .01, .58, .48)
    # The poles are drawn by the runtime: including them here would make the
    # actor bounding box taller than the bus and squash the body when fitted.
    return L, W, H


def tram():
    """A Sofia tram: cream body, yellow skirt, a red waistline, steel on the roof."""
    cream = mat('tram_cream', (.86, .83, .72), rough=.42, metal=.05)
    yellow = mat('tram_yellow', (.88, .68, .10), rough=.40)
    red = mat('tram_red', (.62, .09, .10), rough=.40)
    steel = mat('tram_steel', (.42, .44, .46), rough=.45, metal=.8)
    L, W, H = 14.8, 2.40, 3.30
    hw = W / 2
    box('skirt', (W, L, .70), (0, 0, .62), yellow, bevel=.10, segs=3)
    box('body', (W, L, 1.55), (0, 0, 1.72), cream, bevel=.16, segs=4)
    box('waist', (W + .01, L - .10, .12), (0, 0, 1.02), red, bevel=.02)
    box('roof', (W - .14, L - .12, .45), (0, 0, 2.72), cream, bevel=.14, segs=4)
    box('roofcap', (W - .40, L - .50, .14), (0, 0, 3.02), steel, bevel=.06)
    for s in (-1, 1):
        box('win', (.04, L - 1.30, .78), (s * (hw - .01), 0, 2.00), GLASS, bevel=.02)
        for i in range(7):
            box('pillar', (.06, .10, .80), (s * (hw - .02), -L / 2 + 1.10 + i * 2.10, 2.00),
                cream, bevel=.01)
        box('door', (.06, 1.10, 1.75), (s * (hw - .02), -L / 2 + 3.30, 1.55), cream, bevel=.02)
        box('door_win', (.05, .90, .70), (s * (hw - .03), -L / 2 + 3.30, 2.00), GLASS, bevel=.02)
    box('front', (W - .20, .06, .85), (0, L / 2 - .01, 2.00), GLASS, bevel=.02)
    box('back', (W - .20, .06, .85), (0, -L / 2 + .01, 2.00), GLASS, bevel=.02)
    for s in (-1, 1):
        box('head', (.30, .10, .18), (s * (hw - .45), L / 2 - .02, .80), LAMP, bevel=.03)
    box('route', (.60, .06, .22), (0, L / 2 - .02, 1.55),
        mat('route', (.95, .75, .1), rough=.4, emit=(1, .8, .2), strength=1.4), bevel=.02)
    for s in (-1, 1):
        box('panto_leg', (.05, 1.10, .05), (s * .45, -3.2, 3.42), steel, bevel=0,
            rot=(math.radians(38), 0, 0))
    box('panto_bar', (1.20, .10, .06), (0, -3.60, 3.72), steel, bevel=.01)
    for y in (L / 2 - 2.60, -L / 2 + 2.60):
        box('bogie', (W - .30, 2.30, .46), (0, y, .40), TRIM, bevel=.06)
        for s in (-1, 1):
            for dy in (-.75, .75):
                cyl('tram_wheel', .30, .12, (s * (hw - .28), y + dy, .30), steel, verts=20)
    plate(L / 2 + .01, .80, .44)
    plate(-L / 2 - .01, .80, .44)
    return L, W, 3.75


MODELS = {
    'sedan': (sedan, 128), 'hatch': (hatch, 128), 'van': (van, 128),
    'taxi': (taxi, 128), 'police': (police, 128),
    'semi': (semi, 256), 'tram': (tram, 256),
    'bus': (lambda: bus(False), 256), 'trolleybus': (lambda: bus(True), 256),
}

build, cell_default = MODELS[MODEL]
if 'CAR_CELL' not in os.environ:
    CELL = cell_default
L, W, H = build()

if os.environ.get('SN_ACTOR_GLB'):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    import actor_export
    actor_export.prepare_static()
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
