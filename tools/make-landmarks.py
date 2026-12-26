#!/usr/bin/env python3
"""Build the landmark models the 3D view loads.

The city itself is drawn from boxes and quads because a hundred houses have to
fit in a phone's frame budget. A cathedral does not: it is one building the
player saves up for, and it is allowed to be round. So the landmarks are real
glTF binaries, lathed and arched with enough segments that the dome reads as a
dome and not as a decagon, and smooth-shaded so the gold catches the light the
way the real one does.

    python3 tools/make-landmarks.py            # writes game/assets/models/*.glb

Each model is authored for a 3x3 tile footprint, centred on the origin, with
the ground at y=0, and is scaled to the building's real footprint at draw time.
"""
import json
import math
import struct

# how much rounder than the first pass every lathed, arched or sphered part is
DETAIL = 1.75
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "game" / "assets" / "models"


# ---------------------------------------------------------------- geometry ---
class Mesh:
    """Positions, normals, colours and a per-vertex emissive flag, indexed."""

    def __init__(self):
        self.pos, self.nrm, self.col, self.em, self.idx = [], [], [], [], []

    def vertex(self, p, n, c, e=0.0):
        self.pos.extend(p)
        self.nrm.extend(n)
        self.col.extend(c)
        self.em.append(e)
        return len(self.em) - 1

    def tri(self, a, b, c, colour, em=0.0):
        """Flat triangle: one normal for all three corners."""
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        l = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        n = (nx / l, ny / l, nz / l)
        self.idx.extend([self.vertex(a, n, colour, em), self.vertex(b, n, colour, em),
                         self.vertex(c, n, colour, em)])

    def quad(self, a, b, c, d, colour, em=0.0):
        self.tri(a, b, c, colour, em)
        self.tri(a, c, d, colour, em)

    def smooth_tri(self, a, na, b, nb, c, nc, colour, em=0.0):
        self.idx.extend([self.vertex(a, na, colour, em), self.vertex(b, nb, colour, em),
                         self.vertex(c, nc, colour, em)])

    def box(self, x0, z0, x1, z1, y0, y1, colour, top=None, em=0.0):
        top = top or colour
        self.quad((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0), top, em)
        self.quad((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), colour, em)
        self.quad((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), colour, em)
        self.quad((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), colour, em)
        self.quad((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), colour, em)

    def lathe(self, profile, cx, cz, y0, segments, colour, em=0.0, cap=False):
        """Surface of revolution. `profile` is [(radius, height)] from the
        bottom of the shape to the top; normals come from the profile's own
        tangent, so the shading is smooth all the way over the crown."""
        segments = max(6, int(round(segments * DETAIL)))
        pts = []
        for i, (r, h) in enumerate(profile):
            p0 = profile[max(0, i - 1)]
            p1 = profile[min(len(profile) - 1, i + 1)]
            dr, dh = p1[0] - p0[0], p1[1] - p0[1]
            l = math.hypot(dr, dh) or 1.0
            # outward normal of the profile curve, in the (radial, y) plane
            pts.append((r, h, dh / l, -dr / l))
        rings = []
        for i in range(segments + 1):
            a = i / segments * math.tau
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for (r, h, nr, ny) in pts:
                p = (cx + ca * r, y0 + h, cz + sa * r)
                n = (ca * nr, ny, sa * nr)
                ring.append((p, n))
            rings.append(ring)
        for i in range(segments):
            for j in range(len(pts) - 1):
                (a, na), (b, nb) = rings[i][j], rings[i][j + 1]
                (c, nc), (d, nd) = rings[i + 1][j + 1], rings[i + 1][j]
                shade = 0.9 + 0.1 * max(0.0, math.sin((i + .5) / segments * math.tau))
                col = tuple(min(1.0, v * shade) for v in colour)
                self.smooth_tri(a, na, b, nb, c, nc, col, em)
                self.smooth_tri(a, na, c, nc, d, nd, col, em)
        if cap:
            base = rings[0][0][0][1]
            centre = (cx, y0 + profile[0][1], cz)
            for i in range(segments):
                self.tri(rings[i][0][0], rings[i + 1][0][0], centre, colour, em)

    def cylinder(self, cx, cz, y0, y1, r0, r1, segments, colour, em=0.0, top=False):
        self.lathe([(r0, 0.0), (r1, y1 - y0)], cx, cz, y0, segments, colour, em)
        segments = max(6, int(round(segments * DETAIL)))
        if top:
            a = [(cx + math.cos(i / segments * math.tau) * r1, y1, cz + math.sin(i / segments * math.tau) * r1)
                 for i in range(segments)]
            for i in range(segments):
                self.tri(a[i], a[(i + 1) % segments], (cx, y1, cz), colour, em)

    def arch(self, cx, y0, z, w, h, colour, em=0.0, facing=-1, steps=10):
        """A window with a round head, drawn just off the wall it sits in."""
        o = 0.012 * facing
        half, base = w / 2, h - w / 2
        steps = max(6, int(round(steps * DETAIL)))
        pts = [(cx - half, y0), (cx - half, y0 + base)]
        for i in range(steps + 1):
            a = math.pi - i / steps * math.pi
            pts.append((cx + math.cos(a) * half, y0 + base + math.sin(a) * half))
        pts.append((cx + half, y0))
        for i in range(len(pts) - 2):
            self.tri((pts[0][0], pts[0][1], z + o), (pts[i + 1][0], pts[i + 1][1], z + o),
                     (pts[i + 2][0], pts[i + 2][1], z + o), colour, em)

    def onion(self, cx, cz, y0, r, h, segments, colour, em=0.0, rings=18):
        """The dome. A true onion: it swells just above the drum, then draws in
        to a point, which is what makes Sofia's cathedral look like Sofia."""
        rings = int(round(rings * DETAIL))
        prof = []
        for i in range(rings + 1):
            t = i / rings
            bulge = 1.0 + 0.22 * math.sin(t * math.pi) * (1 - t)
            radius = r * (math.cos(t * math.pi / 2) ** 0.72) * bulge
            prof.append((radius, h * t))
        prof[0] = (r, 0.0)
        self.lathe(prof, cx, cz, y0, segments, colour, em)
        # the little ball and spike the cross stands on
        self.cylinder(cx, cz, y0 + h * .97, y0 + h * 1.06, r * .09, r * .05, max(8, segments // 4), colour, em, True)

    def cross(self, cx, cz, y0, s, colour, em=0.35):
        t = s * .12
        self.box(cx - t / 2, cz - t / 2, cx + t / 2, cz + t / 2, y0, y0 + s, colour, colour, em)
        self.box(cx - s * .28, cz - t / 2.4, cx + s * .28, cz + t / 2.4, y0 + s * .62, y0 + s * .62 + t, colour, colour, em)


    # ---- building kit: what the rest of the set is made of ----
    def columns(self, xs, z, y0, h, colour, r=0.05, em=0.0):
        for x in xs:
            self.cylinder(x, z, y0, y0 + h, r, r, 12, colour, em)
            self.box(x - r * 1.5, z - r * 1.5, x + r * 1.5, z + r * 1.5, y0, y0 + .03, colour)
            self.box(x - r * 1.4, z - r * 1.4, x + r * 1.4, z + r * 1.4, y0 + h - .03, y0 + h, colour)

    def pediment(self, x0, x1, y, z, h, colour, d=.10, em=0.0):
        """A triangular gable facing +z: the classical signature."""
        mx = (x0 + x1) / 2
        self.tri((x0, y, z + d), (x1, y, z + d), (mx, y + h, z + d), colour, em)
        self.tri((x1, y, z), (x0, y, z), (mx, y + h, z), colour, em)
        self.quad((x0, y, z), (x0, y, z + d), (mx, y + h, z + d), (mx, y + h, z), shade(colour, .92), em)
        self.quad((x1, y, z + d), (x1, y, z), (mx, y + h, z), (mx, y + h, z + d), shade(colour, .92), em)

    def hip(self, x0, z0, x1, z1, y, h, colour, em=0.0):
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        for a, b in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
            self.tri((a[0], y, a[1]), (b[0], y, b[1]), (cx, y + h, cz), shade(colour, .9 + .06 * (a[0] > b[0])), em)

    def gable(self, x0, z0, x1, z1, y, h, colour, along='x', em=0.0):
        if along == 'x':
            mz = (z0 + z1) / 2
            self.quad((x0, y, z0), (x1, y, z0), (x1, y + h, mz), (x0, y + h, mz), colour, em)
            self.quad((x1, y, z1), (x0, y, z1), (x0, y + h, mz), (x1, y + h, mz), shade(colour, .9), em)
            self.tri((x0, y, z1), (x0, y, z0), (x0, y + h, mz), shade(colour, .95), em)
            self.tri((x1, y, z0), (x1, y, z1), (x1, y + h, mz), shade(colour, .95), em)
        else:
            mx = (x0 + x1) / 2
            self.quad((x0, y, z1), (x0, y, z0), (mx, y + h, z0), (mx, y + h, z1), colour, em)
            self.quad((x1, y, z0), (x1, y, z1), (mx, y + h, z1), (mx, y + h, z0), shade(colour, .9), em)
            self.tri((x0, y, z0), (x1, y, z0), (mx, y + h, z0), shade(colour, .95), em)
            self.tri((x1, y, z1), (x0, y, z1), (mx, y + h, z1), shade(colour, .95), em)

    def arch_x(self, cz, y0, x, w, h, colour, em=0.0, facing=1, steps=10):
        o = 0.012 * facing
        half, base = w / 2, h - w / 2
        pts = [(cz - half, y0), (cz - half, y0 + base)]
        for i in range(steps + 1):
            a = math.pi - i / steps * math.pi
            pts.append((cz + math.cos(a) * half, y0 + base + math.sin(a) * half))
        pts.append((cz + half, y0))
        for i in range(len(pts) - 2):
            self.tri((x + o, pts[0][1], pts[0][0]), (x + o, pts[i + 1][1], pts[i + 1][0]),
                     (x + o, pts[i + 2][1], pts[i + 2][0]), colour, em)

    def stairs(self, x0, x1, z, y0, steps, colour, rise=.03, run=.05, em=0.0):
        for i in range(steps):
            self.box(x0, z + i * run, x1, z + (i + 1) * run, y0, y0 + rise * (steps - i), colour, colour, em)

    def tree(self, x, z, s, leaf, trunk=(.34, .24, .16), pine=False):
        self.cylinder(x, z, .0, .55 * s, .035 * s, .03 * s, 8, trunk)
        if pine:
            for i in range(3):
                r = (0.34 - i * 0.09) * s
                self.lathe([(r, 0), (r * .55, .30 * s), (0.0, .58 * s)], x, z, (.40 + i * .34) * s, 12, leaf)
        else:
            self.sphere(x, 1.0 * s, z, .38 * s, leaf)
            self.sphere(x - .14 * s, .88 * s, z + .1 * s, .26 * s, shade(leaf, 1.08))
            self.sphere(x + .15 * s, .92 * s, z - .1 * s, .24 * s, shade(leaf, .9))

    def sphere(self, cx, cy, cz, r, colour, seg=12, rings=7, em=0.0):
        seg = max(8, int(round(seg * DETAIL)))
        rings = max(5, int(round(rings * DETAIL)))
        for i in range(rings):
            t0, t1 = -1 + 2 * i / rings, -1 + 2 * (i + 1) / rings
            s0, s1 = math.sqrt(max(0, 1 - t0 * t0)), math.sqrt(max(0, 1 - t1 * t1))
            for j in range(seg):
                a0, a1 = j / seg * math.tau, (j + 1) / seg * math.tau
                p = lambda t, s, a: (cx + math.cos(a) * s * r, cy + t * r, cz + math.sin(a) * s * r)
                n = lambda t, s, a: (math.cos(a) * s, t, math.sin(a) * s)
                A, B, C, D = p(t0, s0, a0), p(t0, s0, a1), p(t1, s1, a1), p(t1, s1, a0)
                NA, NB, NC, ND = n(t0, s0, a0), n(t0, s0, a1), n(t1, s1, a1), n(t1, s1, a0)
                self.smooth_tri(A, NA, B, NB, C, NC, colour, em)
                self.smooth_tri(A, NA, C, NC, D, ND, colour, em)

    def figure(self, x, z, y, s, colour, em=0.0):
        """A person, roughly: a body, a head, two arms. Reads at two tiles away."""
        self.lathe([(.12 * s, 0), (.10 * s, .55 * s), (.07 * s, .78 * s)], x, z, y, 10, colour, em)
        self.sphere(x, y + .86 * s, z, .085 * s, colour, 10, 6, em)
        for sx in (-1, 1):
            self.box(x + sx * .10 * s - .02 * s, z - .02 * s, x + sx * .10 * s + .02 * s, z + .02 * s,
                     y + .45 * s, y + .72 * s, colour, colour, em)

    def flag(self, x, z, y, h, pole, cloth):
        self.cylinder(x, z, y, y + h, .014, .011, 8, pole)
        self.quad((x, y + h * .78, z), (x + .26, y + h * .70, z), (x + .26, y + h * .56, z),
                  (x, y + h * .62, z), cloth)
        self.quad((x + .26, y + h * .70, z), (x, y + h * .78, z), (x, y + h * .62, z),
                  (x + .26, y + h * .56, z), cloth)

    def lamp(self, x, z, y, h, pole, glow):
        self.cylinder(x, z, y, y + h, .018, .014, 6, pole)
        self.sphere(x, y + h, z, .05, glow, 8, 5, .6)


def shade(c, k):
    return (min(1.0, c[0] * k), min(1.0, c[1] * k), min(1.0, c[2] * k))


# --------------------------------------------------------------- the models ---
WALL = (0.937, 0.902, 0.824)
WALL_DARK = (0.847, 0.804, 0.714)
STONE = (0.831, 0.792, 0.706)
GOLD = (0.847, 0.702, 0.310)
GOLD_HI = (0.949, 0.827, 0.451)
GREEN = (0.427, 0.478, 0.376)
GLASS = (0.173, 0.227, 0.290)
ROOF = (0.478, 0.400, 0.325)


def nevsky():
    """Alexander Nevsky Cathedral: five gold onions on a drum, a bell tower
    over the west door, and enough stone detail to read at street level."""
    m = Mesh()
    # podium and steps
    m.box(-1.45, -1.45, 1.45, 1.45, 0.0, 0.10, STONE, WALL_DARK)
    m.box(-1.38, -1.38, 1.38, 1.38, 0.10, 0.22, WALL_DARK, STONE)
    for i in range(3):
        m.box(-0.5 - i * .07, 1.30 + i * .05, 0.5 + i * .07, 1.45, 0.0, 0.16 - i * .04, STONE, WALL_DARK)

    # the body, a Greek cross of two naves
    m.box(-0.98, -0.86, 0.98, 0.86, 0.22, 1.18, WALL, WALL_DARK)
    m.box(-0.62, -1.18, 0.62, 1.18, 0.22, 1.12, WALL, WALL_DARK)
    # pilasters down every face, so the walls are not one flat plane
    for x in (-0.98, -0.5, 0.5, 0.98):
        for z in (-0.86, 0.86):
            m.box(x - .045, z - .03, x + .045, z + .03, 0.22, 1.16, WALL_DARK)
    for z in (-1.18, -0.6, 0.6, 1.18):
        for x in (-0.62, 0.62):
            m.box(x - .03, z - .045, x + .03, z + .045, 0.22, 1.10, WALL_DARK)

    # arched windows: south and north walls, then the west front
    for x in (-0.72, -0.28, 0.28, 0.72):
        m.arch(x, 0.42, 0.861, 0.20, 0.52, GLASS, 0.45, 1)
        m.arch(x, 0.42, -0.861, 0.20, 0.52, GLASS, 0.45, -1)
    for z in (-0.92, -0.32, 0.32, 0.92):
        m.arch(0.981, 0.42, z, 0.18, 0.50, GLASS, 0.45, 1) if False else None
    # (the side arches are drawn on the x faces by the arch_side helper below)

    # the drum the main dome stands on, with a ring of tall windows
    m.cylinder(0, 0, 1.18, 1.30, 0.60, 0.58, 48, WALL_DARK)
    m.cylinder(0, 0, 1.30, 1.66, 0.56, 0.55, 48, WALL)
    for i in range(16):
        a = i / 16 * math.tau
        cx, cz = math.cos(a) * 0.552, math.sin(a) * 0.552
        # a narrow gold-framed lancet on the curve of the drum
        w, h, y0 = 0.10, 0.26, 1.36
        for j in range(6):
            t0, t1 = j / 6, (j + 1) / 6
            p0 = (cx + math.cos(a) * 0.004, y0 + h * t0, cz + math.sin(a) * 0.004)
            p1 = (cx + math.cos(a) * 0.004, y0 + h * t1, cz + math.sin(a) * 0.004)
            m.tri((p0[0] - math.sin(a) * w / 2, p0[1], p0[2] + math.cos(a) * w / 2),
                  (p0[0] + math.sin(a) * w / 2, p0[1], p0[2] - math.cos(a) * w / 2),
                  (p1[0] + math.sin(a) * w / 2, p1[1], p1[2] - math.cos(a) * w / 2), GOLD_HI, 0.5)
            m.tri((p0[0] - math.sin(a) * w / 2, p0[1], p0[2] + math.cos(a) * w / 2),
                  (p1[0] + math.sin(a) * w / 2, p1[1], p1[2] - math.cos(a) * w / 2),
                  (p1[0] - math.sin(a) * w / 2, p1[1], p1[2] + math.cos(a) * w / 2), GOLD_HI, 0.5)
    m.cylinder(0, 0, 1.66, 1.72, 0.60, 0.60, 48, GOLD, 0.15, True)

    # the great dome
    m.onion(0, 0, 1.72, 0.58, 0.62, 64, GOLD, 0.05, rings=22)
    m.cross(0, 0, 2.30, 0.30, GOLD_HI)

    # four corner towers, each with its own small onion
    for sx in (-1, 1):
        for sz in (-1, 1):
            cx, cz = sx * 0.74, sz * 0.74
            m.box(cx - .21, cz - .21, cx + .21, cz + .21, 0.22, 1.26, WALL, WALL_DARK)
            m.box(cx - .25, cz - .25, cx + .25, cz + .25, 1.20, 1.30, WALL_DARK)
            m.cylinder(cx, cz, 1.30, 1.44, 0.19, 0.18, 28, WALL)
            m.onion(cx, cz, 1.44, 0.19, 0.26, 40, GOLD, 0.05, rings=14)
            m.cross(cx, cz, 1.68, 0.13, GOLD_HI)

    # the bell tower over the west door
    m.box(-0.30, 1.02, 0.30, 1.34, 0.22, 1.86, WALL, WALL_DARK)
    for x in (-0.30, 0.30):
        for z in (1.02, 1.34):
            m.box(x - .05, z - .05, x + .05, z + .05, 0.22, 1.84, WALL_DARK)
    for x in (-0.13, 0.13):
        m.arch(x, 1.38, 1.341, 0.13, 0.30, GLASS, 0.5, 1, 8)
    m.box(-0.34, 0.98, 0.34, 1.38, 1.86, 1.94, WALL_DARK)
    m.cylinder(0, 1.18, 1.94, 2.02, 0.22, 0.20, 24, WALL)
    m.onion(0, 1.18, 2.02, 0.21, 0.24, 36, GREEN, 0.02, rings=14)
    m.cross(0, 1.18, 2.24, 0.12, GOLD_HI)

    # the west portal: a deep arched doorway with gold trim
    m.box(-0.24, 1.33, 0.24, 1.36, 0.22, 0.80, GLASS, None, 0.55)
    m.arch(0, 0.22, 1.345, 0.30, 0.58, GOLD, 0.25, 1, 12)
    return m


def synagogue():
    """The Sofia Synagogue: one great dome over a tall, narrow hall, with a
    Moorish profile and a rose window on the street front."""
    m = Mesh()
    m.box(-1.20, -1.20, 1.20, 1.20, 0.0, 0.14, STONE, WALL_DARK)
    m.box(-0.92, -0.92, 0.92, 0.92, 0.14, 1.10, WALL, WALL_DARK)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box(sx * .92 - .12, sz * .92 - .12, sx * .92 + .12, sz * .92 + .12, 0.14, 1.22, WALL_DARK)
    # the arched street front
    for x in (-0.55, -0.18, 0.18, 0.55):
        m.arch(x, 0.40, 0.921, 0.20, 0.48, GLASS, 0.4, 1, 10)
    m.arch(0, 0.14, 0.925, 0.40, 0.72, GOLD, 0.2, 1, 14)
    # dome drum and dome
    m.cylinder(0, 0, 1.10, 1.22, 0.74, 0.72, 48, WALL_DARK)
    m.cylinder(0, 0, 1.22, 1.62, 0.70, 0.68, 48, WALL)
    for i in range(20):
        a = i / 20 * math.tau
        cx, cz = math.cos(a) * 0.684, math.sin(a) * 0.684
        for j in range(4):
            t0, t1 = j / 4, (j + 1) / 4
            p0 = (cx, 1.28 + .28 * t0, cz)
            p1 = (cx, 1.28 + .28 * t1, cz)
            m.tri((p0[0] - math.sin(a) * .05, p0[1], p0[2] + math.cos(a) * .05),
                  (p0[0] + math.sin(a) * .05, p0[1], p0[2] - math.cos(a) * .05),
                  (p1[0] + math.sin(a) * .05, p1[1], p1[2] - math.cos(a) * .05), GLASS, 0.55)
            m.tri((p0[0] - math.sin(a) * .05, p0[1], p0[2] + math.cos(a) * .05),
                  (p1[0] + math.sin(a) * .05, p1[1], p1[2] - math.cos(a) * .05),
                  (p1[0] - math.sin(a) * .05, p1[1], p1[2] + math.cos(a) * .05), GLASS, 0.55)
    m.cylinder(0, 0, 1.62, 1.68, 0.72, 0.72, 48, GOLD, 0.1, True)
    m.onion(0, 0, 1.68, 0.70, 0.52, 56, GOLD, 0.03, rings=18)
    m.cross(0, 0, 2.18, 0.24, GOLD_HI)
    # the low side roofs that frame the dome
    for sz in (-1, 1):
        m.box(-0.92, sz * .92 - .06, 0.92, sz * .92 + .06, 1.02, 1.10, ROOF)
    return m


def mosque():
    """Banya Bashi: a wide lead dome and one pencil minaret."""
    m = Mesh()
    m.box(-1.05, -1.05, 1.05, 1.05, 0.0, 0.12, STONE, WALL_DARK)
    m.box(-0.86, -0.86, 0.86, 0.86, 0.12, 0.95, WALL, WALL_DARK)
    m.box(-0.66, -0.66, 0.66, 0.66, 0.95, 1.10, WALL, WALL_DARK)
    for x in (-0.45, 0, 0.45):
        m.arch(x, 0.30, 0.861, 0.20, 0.44, GLASS, 0.4, 1, 10)
    m.cylinder(0, 0, 1.10, 1.22, 0.60, 0.58, 44, WALL_DARK)
    m.onion(0, 0, 1.22, 0.58, 0.46, 56, GREEN, 0.02, rings=18)
    m.cross(0, 0, 1.64, 0.16, GOLD_HI)
    # the minaret
    mx, mz = 0.86, -0.70
    m.cylinder(mx, mz, 0.12, 1.62, 0.10, 0.09, 24, WALL)
    m.cylinder(mx, mz, 1.32, 1.40, 0.16, 0.16, 24, WALL_DARK, 0, True)
    m.cylinder(mx, mz, 1.62, 1.70, 0.14, 0.14, 24, WALL_DARK, 0, True)
    m.onion(mx, mz, 1.70, 0.10, 0.30, 28, GREEN, 0.02, rings=14)
    m.cross(mx, mz, 1.98, 0.10, GOLD_HI)
    return m


# ------------------------------------------------------------------ writer ---

# more of the palette: the rest of the set is not all gold and cream
CONCRETE = (0.741, 0.729, 0.694)
CONCRETE_D = (0.635, 0.624, 0.592)
WHITE = (0.945, 0.933, 0.902)
OCHRE = (0.831, 0.647, 0.365)
RED_ROOF = (0.639, 0.302, 0.243)
BRICK = (0.678, 0.412, 0.318)
MAJOLICA_Y = (0.882, 0.706, 0.286)
MAJOLICA_O = (0.788, 0.478, 0.227)
BRONZE = (0.408, 0.361, 0.286)
STEEL = (0.612, 0.631, 0.639)
WATER = (0.365, 0.529, 0.639)
PINE = (0.204, 0.376, 0.243)
LEAF = (0.306, 0.478, 0.243)
GRASS = (0.494, 0.624, 0.369)
SAND = (0.784, 0.741, 0.639)
RED = (0.753, 0.227, 0.192)
DARK = (0.157, 0.184, 0.208)


def ndk():
    """Chamfered palace, fluted wings, bronze entrance and radial sun relief."""
    m = Mesh()
    dark, glass, rib = (.17,.15,.15), (.17,.25,.30), (.80,.76,.69)
    copper = (.62,.36,.15)
    m.box(-1.48,-.98,1.48,.98,0,.045,STONE)
    for i in range(5):
        m.box(-.92,-.1,.92,.97-.034*i,.045+i*.016,.061+i*.016,rib)
    # Continuous octagonal belts, with glazing recessed behind the cornices.
    def belt(w,d,lo,hi,col):
        ring = [(-.86,d),(.86,d),(w,.27),(w,-.27),(.86,-d),(-.86,-d),(-w,-.27),(-w,.27)]
        for (x,z),(u,v) in zip(ring,ring[1:]+ring[:1]):
            m.quad((x,lo,z),(u,lo,v),(u,hi,v),(x,hi,z),col)
            m.tri((0,hi,0),(x,hi,z),(u,hi,v),shade(col,1.12))
    belt(1.31,.68,.045,.30,glass)
    belt(1.39,.735,.30,.335,dark)
    belt(1.35,.70,.335,.925,glass)
    belt(1.39,.735,.925,.966,dark)
    belt(1.33,.68,.966,.99,STONE)
    m.box(-.76,-.47,.76,.47,.99,1.055,CONCRETE_D)
    for i in range(13):
        x = -.69+i*.115
        m.box(x,-.45,x+.024,.45,1.055,1.076,STONE)
    for sign in (-1,1):
        for i in range(11):
            x = sign*(.282+.053*i)
            wide = i%2 == 0
            m.box(x-.015,.698,x+.015,.748 if wide else .718,.336,.924,rib if wide else STONE)
            m.box(x-.014,-.73,x+.014,-.697,.336,.924,rib)
        for i in range(7):
            t = (i+.5)/7
            x,z = sign*(.86+.49*t),.70-.43*t
            for side in (-1,1):
                m.box(x-.026,z*side-.032,x+.026,z*side+.032,.333,.925,rib)
        for i in range(5):
            x = sign*(.91+i*.047)
            m.box(x-.018,.12,x+.018,.69-i*.042,.045,1.02,dark if i%2 else copper)
        for i in range(8):
            z = -.245+i*.069
            m.box(sign*1.35-.027,z,sign*1.35+.027,z+.032,.335,.925,rib)
    for i in range(31):
        x = -.84+i*.056
        m.box(x-.006,.679,x+.006,.71,.125,.30,copper)
    for i in range(7):
        y = .37+.08*i
        m.box(-.85,.70,.85,.709,y,y+.009,dark)
    m.box(-.24,.704,.24,.735,.335,.925,dark)
    m.box(-.39,.702,.39,.825,.29,.327,copper)
    for x in (-.35,-.28,.28,.35):
        m.box(x-.014,.75,x+.014,.778,.125,.29,dark)
    # Recessed curtain wall panes and bronze spandrels along both wings.
    for sign in (-1,1):
        for i in range(10):
            x = sign*(.3085+.053*i)
            for j in range(6):
                y = .38+.08*j
                tint = shade(glass,.76+.055*j+.045*((i*7+j)%4))
                m.quad((x-.011,y,.702),(x+.011,y,.702),
                       (x+.011,y+.069,.702),(x-.011,y+.069,.702),tint)
        for i in range(7):
            x = sign*(.38+i*.067)
            m.box(x-.003,.681,x+.003,.699,.125,.298,dark)
        m.box(.37 if sign>0 else -.84,.681,.84 if sign>0 else -.37,.698,.222,.229,copper)
    # Bronze-framed paired entrance doors, transoms and canopy fascia.
    for i in range(6):
        x = -.336+i*.112
        m.box(x+.007,.681,x+.105,.687,.13,.243,(.22,.19,.15),em=.18)
        for dx in (.052,.060):
            m.box(x+dx-.002,.688,x+dx+.002,.712,.163,.203,GOLD)
        m.box(x+.007,.682,x+.105,.692,.249,.282,(.95,.68,.34),em=.53)
    m.box(-.39,.824,.39,.83,.297,.317,dark)
    for i in range(15):
        x = -.369+i*.05
        m.box(x,.794,x+.037,.823,.286,.29,GOLD_HI,em=.8)
    # Jointed stone facing behind the cast sun, with a bronze reveal.
    for i in range(6):
        for j in range(6):
            x,y = -.186+i*.062,.486+j*.066
            m.box(x,.735,x+.061,.74,y,y+.065,shade(rib,.92+.025*((i+j)%3)))
    for sign in (-1,1):
        x = sign*.194
        m.box(x-.006,.735,x+.006,.748,.477,.889,copper)
    for i in range(48):
        a = i*math.tau/48
        def sun(r,t,z):
            return (r*math.cos(t),.686+r*math.sin(t),z)
        tip = sun(.144 if i%2 else .164,a,.754)
        for j in (-1,1):
            p = sun(.051,a+j*.064,.75)
            q = sun(.048,a,.773)
            m.tri(q if j==1 else p,tip,p if j==1 else q,GOLD_HI if j==1 else copper,.16)
        m.tri((0,.686,.784),sun(.053,a,.751),sun(.053,a+math.tau/48,.751),GOLD,.13)
    for i in range(9):
        x = -.22+i*.05
        m.box(x,.736,x+.038,.746,.365,.447,GOLD if i%2 else copper,em=.24)
    return m


def theatre():
    """Ivan Vazov National Theatre: a portico of columns, a pediment, and the
    stage house behind it under a shallow roof."""
    m = Mesh()
    m.box(-0.92, -0.86, 0.92, 0.86, 0.0, 0.10, STONE, WALL_DARK)
    m.stairs(-0.55, 0.55, 0.86, 0.0, 4, STONE)
    m.box(-0.82, -0.80, 0.82, 0.62, 0.10, 0.92, WALL, WALL_DARK)
    m.box(-0.55, -0.80, 0.55, -0.10, 0.10, 1.30, WALL, WALL_DARK)
    m.hip(-0.58, -0.83, 0.58, -0.07, 1.30, 0.22, RED_ROOF)
    m.box(-0.66, 0.52, 0.66, 0.80, 0.10, 0.24, WALL_DARK, STONE)
    m.columns([-0.56 + i * 0.224 for i in range(6)], 0.66, 0.24, 0.72, WHITE, 0.045)
    m.box(-0.68, 0.50, 0.68, 0.82, 0.96, 1.04, WALL_DARK)
    m.pediment(-0.68, 0.68, 1.04, 0.82, 0.30, WALL)
    for x in (-0.52, -0.18, 0.18, 0.52):
        m.figure(x, 0.66, 1.08, 0.30, shade(WALL, 1.02))
    for z in (-0.55, -0.15, 0.25):
        for x in (-0.83, 0.83):
            m.arch_x(z, 0.35, x, 0.16, 0.34, GLASS, 0.4, 1 if x > 0 else -1, 8)
    m.box(-0.22, 0.80, 0.22, 0.83, 0.10, 0.55, GLASS, None, 0.4)
    return m


def halite():
    """Central Market Hall: iron and glass over stone, with a clock over the door."""
    m = Mesh()
    m.box(-0.92, -0.72, 0.92, 0.72, 0.0, 0.14, STONE, WALL_DARK)
    m.box(-0.86, -0.66, 0.86, 0.66, 0.14, 0.72, WALL, WALL_DARK)
    for x in (-0.62, -0.30, 0.02, 0.34, 0.66):
        m.arch(x, 0.28, 0.661, 0.16, 0.34, GLASS, 0.45, 1, 8)
        m.arch(x, 0.28, -0.661, 0.16, 0.34, GLASS, 0.45, -1, 8)
    y0, rise, half, steps = 0.72, 0.46, 0.60, 12
    for i in range(steps):
        a0, a1 = math.pi * i / steps, math.pi * (i + 1) / steps
        for x0, x1 in ((-0.86, -0.80), (0.80, 0.86)):
            m.quad((x0, y0 + math.sin(a0) * rise, math.cos(a0) * half),
                   (x0, y0 + math.sin(a1) * rise, math.cos(a1) * half),
                   (x1, y0 + math.sin(a1) * rise, math.cos(a1) * half),
                   (x1, y0 + math.sin(a0) * rise, math.cos(a0) * half), GLASS, 0.25)
    for x in (-0.86, -0.5, -0.15, 0.2, 0.55, 0.86):
        for i in range(steps):
            a0, a1 = math.pi * i / steps, math.pi * (i + 1) / steps
            m.quad((x - .015, y0 + math.sin(a0) * rise, math.cos(a0) * half),
                   (x - .015, y0 + math.sin(a1) * rise, math.cos(a1) * half),
                   (x + .015, y0 + math.sin(a1) * rise, math.cos(a1) * half),
                   (x + .015, y0 + math.sin(a0) * rise, math.cos(a0) * half), WALL_DARK)
    m.cylinder(0, 0.70, 0.86, 0.90, 0.10, 0.10, 20, WALL_DARK)
    m.cylinder(0, 0.71, 0.90, 0.905, 0.085, 0.085, 20, GOLD_HI, 0.4)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box(sx * .80 - .08, sz * .60 - .08, sx * .80 + .08, sz * .60 + .08, 0.72, 1.02, WALL)
            m.cylinder(sx * .80, sz * .60, 1.02, 1.06, 0.10, 0.09, 12, WALL_DARK)
            m.onion(sx * .80, sz * .60, 1.06, 0.09, 0.16, 20, GREEN, 0, rings=10)
    return m


def svetasofia():
    """Gilded face, outstretched arms, owl and laurel over a granite shaft."""
    m = Mesh()
    stone, trim = (.24,.22,.21), (.40,.36,.33)
    robe, fold = (.135,.17,.175), (.23,.255,.24)
    for i in range(3):
        w = .29-.065*i
        m.box(-w,-w,w,w,.05*i,.05*(i+1),stone,trim)
    m.lathe([(.115,0),(.077,.095),(.064,1.21),(.089,1.27),(.089,1.293)],0,0,.15,6,stone)
    m.box(-.082,-.082,.082,.082,1.442,1.465,trim)
    # Elliptical sections in ascending order, with spiral pleats in the fabric.
    def sculpt(rows,col,count=16,flute=0):
        prev = None
        for y,x,z,w,d in rows:
            ring = []
            for i in range(count):
                a = math.tau*i/count+y*flute*12
                r = 1+flute*(i%2)
                ring.append((x+w*r*math.cos(a),y,z+d*r*math.sin(a)))
            if prev:
                for i in range(count):
                    m.quad(prev[i-1],ring[i-1],ring[i],prev[i],shade(col,.82 if flute and i%2 else 1))
            prev = ring
    # Narrow skirt with a flared hem and gathers below the sash.
    sculpt([(1.473,0,-.008,.061,.041),(1.51,-.004,0,.048,.038),
            (1.585,-.006,0,.04,.034),(1.69,.004,0,.054,.041),
            (1.775,0,0,.059,.044)],robe,32,.085)
    sculpt([(1.77,0,0,.065,.046),(1.785,0,0,.063,.045),
            (1.835,0,0,.048,.036),(1.889,0,0,.069,.049),
            (1.924,0,0,.082,.036),(1.936,0,0,.032,.024)],robe,32,.06)
    m.cylinder(0,0,1.831,1.839,.059,.058,12,fold)
    sculpt([(1.874,0,.052,.001,.002),(1.93,0,.025,.042,.022),
            (1.95,0,0,.021,.022),(1.995,0,0,.018,.02)],GOLD)
    sculpt([(1.974,0,.016,.009,.014),(1.994,0,.009,.026,.027),
            (2.018,0,.007,.031,.03),(2.043,0,0,.029,.026)],GOLD_HI)
    m.sphere(0,2.008,-.011,.036,robe)
    m.cylinder(0,0,2.03,2.051,.032,.035,12,GOLD,top=True)
    for i in range(9):
        a = i*math.tau/9
        x,z = .03*math.sin(a),.03*math.cos(a)
        m.box(x-.006,z-.006,x+.006,z+.006,2.05,2.06,GOLD_HI)
    # Faceted nose, lips and brow ridges on the gilded mask.
    sculpt([(1.999,0,.036,.005,.004),(2.003,0,.037,.005,.009),
            (2.016,0,.036,.002,.003)],GOLD,8)
    sculpt([(1.99,0,.034,.003,.001),(1.993,0,.035,.009,.003),
            (1.995,0,.034,.005,.002)],(.68,.375,.145),10)
    for s in (-1,1):
        for i in range(5):
            x = .006+.003*i
            z = .007+.03*math.sqrt(1-(x/.031)**2)
            m.sphere(x*s,2.016+.001*math.sin(i),z,.002,GOLD,5,3)
            m.sphere(x*s,2.011,z-.001,.002,BRONZE,4,3)
        m.sphere(.023*s,1.473,.029,.016,GOLD,6,4)
        for j in range(4):
            m.sphere(.031*s,1.961+j*.018,-.012,.016,robe,5,3)
        m.sphere(.033*s,1.982,.012,.005,GOLD_HI,5,3)
        y = 1.89 if s>0 else 1.845
        # Sweeping sleeves gather into the bodice, rising on the owl side.
        lift = y-1.845
        sculpt([(1.763,.049*s,0,.012,.018),
                (1.773+lift*.18,.069*s,0,.029,.026),
                (1.79+lift*.32,.085*s,0,.039,.03),
                (y-.022,.099*s,.008,.043,.033),
                (y,.111*s,.013,.036,.033),
                (y+.013,.105*s,.008,.029,.026),
                (1.921,.078*s,0,.022,.024),
                (1.93,.068*s,0,.013,.015)],robe,20,.12)
        # Continuous tapered forearm sections, tilted up towards the owl.
        for j in range(12):
            def wrist(k,t):
                a = t*math.tau/12
                r = .016-.006*k
                return (s*(.132+.086*k),y+s*.017*k+r*math.cos(a),.024+.042*k+r*math.sin(a))
            u,v = (0,1) if s>0 else (1,0)
            m.quad(wrist(u,j),wrist(u,j+1),wrist(v,j+1),wrist(v,j),GOLD)
        palm = y+s*.017
        sculpt([(palm-.01,.214*s,.066,.007,.006),
                (palm,.221*s,.068,.018,.012),
                (palm+.007,.225*s,.069,.013,.008)],GOLD_HI,10)
        for j in range(4):
            m.sphere((.235-.002*j)*s,palm+.007-.002*j,.061+.005*j,.004,GOLD,5,3)
        m.sphere(.217*s,palm+.008,.077,.005,GOLD,6,4)
    # The lower arc sits in the fingers. A braided rim and paired
    # laurel leaves keep the silhouette open from below and head on.
    def wreath(a,r,h=0):
        return (-.255+r*math.cos(a),1.85+r*.51*math.sin(a)+h,
                .092+r*.86*math.sin(a)-h*.59)
    for i in range(32):
        a,b = math.tau*i/32,math.tau*(i+1)/32
        for r,h,u,k in ((.04,0,.044,.004),(.044,.004,.048,0),
                        (.048,0,.044,-.004),(.044,-.004,.04,0)):
            m.quad(wreath(a,r,h),wreath(b,r,h),wreath(b,u,k),wreath(a,u,k),robe)
        for side in (-1,1):
            root = wreath(a,.044)
            tip = wreath(a+.31,.044+.012*side,.003)
            vein = wreath(a+.15,.044+.006*side,.006)
            for edge in (-1,1):
                mid = wreath(a+.15,.044+.006*side+.004*edge,.002)
                m.tri(root,mid,vein,fold)
                m.tri(vein,mid,tip,shade(fold,.77))
    # The owl perches on the forearm. Layered primaries fan outward.
    sculpt([(1.904,.158,.04,.009,.01),(1.939,.158,.04,.021,.018),
            (1.976,.156,.04,.015,.014)],fold)
    m.sphere(.155,1.976,.043,.017,robe)
    for x in (.148,.162):
        m.sphere(x,1.98,.058,.004,GOLD,5,3)
        m.tri((x-.007,1.984,.048),(x+.007,1.984,.048),(x+(.012 if x>.155 else -.012),1.998,.043),fold)
    for i in range(9):
        x = .233+.058*math.sin(i*.22)
        y = 1.931+i*.005
        z = .05-i*.002
        sculpt([(y,.169,z,.008,.004),(y+.008,(x+.17)/2,z,(x-.17)/2,.007),
                (y+.014,(x+.17)/2,z,(x-.17)/2,.004),
                (y+.019,.206,z,.012,.002)],shade(fold,.68+.035*i),8)
    return m


def largo():
    """The Largo: three socialist-classicist blocks around an open corner."""
    m = Mesh()
    m.box(-1.45, -0.95, 1.45, 0.95, 0.0, 0.08, STONE, WALL_DARK)
    m.box(-1.40, -0.80, -0.30, 0.80, 0.08, 1.28, WALL, WALL_DARK)
    m.box(-0.30, 0.20, 1.30, 0.80, 0.08, 1.28, WALL, WALL_DARK)
    m.box(-0.34, -0.84, 0.30, 0.84, 0.08, 1.62, WALL, WALL_DARK)
    for y in (0.46, 0.86, 1.22):
        m.box(-1.42, -0.82, -0.28, 0.82, y, y + 0.05, WALL_DARK)
        m.box(-0.32, 0.18, 1.32, 0.82, y, y + 0.05, WALL_DARK)
        m.box(-0.36, -0.86, 0.32, 0.86, y, y + 0.05, WALL_DARK)
    for x in (-1.20, -0.95, -0.70, -0.45):
        for y in (0.20, 0.60, 1.00):
            m.box(x - .05, 0.795, x + .05, 0.81, y, y + 0.20, GLASS, None, 0.3)
    for x in (0.0, 0.35, 0.70, 1.05):
        for y in (0.20, 0.60, 1.00):
            m.box(x - .05, 0.795, x + .05, 0.81, y, y + 0.20, GLASS, None, 0.3)
    m.columns([-0.20 + i * 0.135 for i in range(4)], 0.84, 0.95, 0.50, WHITE, 0.038)
    m.box(-0.34, 0.80, 0.30, 0.88, 1.45, 1.52, WALL_DARK)
    m.flag(-0.02, 0.0, 1.62, 0.55, STEEL, RED)
    return m


def university():
    """Sofia University: a long neoclassical facade, a clock over the door."""
    m = Mesh()
    m.box(-1.42, -0.82, 1.42, 0.82, 0.0, 0.10, STONE, WALL_DARK)
    m.stairs(-0.45, 0.45, 0.82, 0.0, 4, STONE)
    m.box(-1.38, -0.72, 1.38, 0.62, 0.10, 1.06, WALL, WALL_DARK)
    m.box(-0.55, 0.40, 0.55, 0.70, 0.10, 0.24, WALL_DARK, STONE)
    m.columns([-0.46 + i * 0.184 for i in range(6)], 0.56, 0.24, 0.78, WHITE, 0.045)
    m.box(-0.58, 0.36, 0.58, 0.72, 1.02, 1.10, WALL_DARK)
    m.pediment(-0.58, 0.58, 1.10, 0.72, 0.26, WALL)
    m.box(-0.26, -0.34, 0.26, 0.10, 1.06, 1.66, WALL, WALL_DARK)
    m.cylinder(0, -0.12, 1.62, 1.66, 0.115, 0.115, 22, WALL_DARK)
    m.cylinder(0, -0.125, 1.66, 1.665, 0.10, 0.10, 22, GOLD_HI, 0.45)
    m.hip(-0.30, -0.38, 0.30, 0.14, 1.66, 0.26, RED_ROOF)
    m.cylinder(0, -0.12, 1.92, 2.06, 0.012, 0.008, 8, GOLD)
    for y in (0.26, 0.66):
        for i in range(9):
            x = -1.24 + i * 0.31
            if -0.60 < x < 0.60 and y < 0.30:
                continue
            m.arch(x, y, 0.621, 0.13, 0.28, GLASS, 0.4, 1, 8)
    return m


def library():
    """The National Library: a white modern block with a glass front, an older
    wing, and the shallow dome over the reading room."""
    m = Mesh()
    m.box(-0.92, -0.86, 0.92, 0.86, 0.0, 0.10, STONE, WALL_DARK)
    m.box(-0.86, -0.60, 0.20, 0.80, 0.10, 1.12, WHITE, WALL_DARK)
    m.box(-0.60, -0.84, 0.60, -0.30, 0.10, 0.86, WHITE, WALL_DARK)
    for y in (0.22, 0.50, 0.78):
        m.box(-0.84, 0.795, 0.18, 0.815, y, y + 0.20, GLASS, None, 0.35)
    for x in (-0.70, -0.44, -0.18, 0.08):
        m.box(x - .02, 0.80, x + .02, 0.83, 0.10, 1.10, WHITE)
    m.box(-0.88, 0.74, 0.22, 0.86, 1.10, 1.18, WALL_DARK)
    m.cylinder(0, -0.58, 0.86, 0.98, 0.34, 0.33, 28, WHITE)
    m.onion(0, -0.58, 0.98, 0.33, 0.22, 32, shade(WHITE, .96), 0, rings=10)
    m.box(-0.92, -0.90, 0.92, -0.84, 0.0, 0.16, STONE, WALL_DARK)
    return m


def serdica():
    """Ancient Serdica: Roman walls under glass, a mosaic floor, columns."""
    m = Mesh()
    m.box(-0.94, -0.94, 0.94, 0.94, 0.0, 0.05, SAND, STONE)
    for i in range(6):
        for j in range(6):
            c = (0.72, 0.62, 0.48) if (i + j) % 2 else (0.62, 0.50, 0.38)
            x0, z0 = -0.5 + i * 0.17, -0.5 + j * 0.17
            m.quad((x0, 0.052, z0), (x0 + 0.16, 0.052, z0), (x0 + 0.16, 0.052, z0 + 0.16),
                   (x0, 0.052, z0 + 0.16), c)
    for (x0, z0, x1, z1) in ((-0.90, -0.90, 0.90, -0.80), (-0.90, 0.80, 0.90, 0.90),
                             (-0.90, -0.90, -0.80, 0.90), (0.80, -0.90, 0.90, 0.90),
                             (-0.20, -0.80, -0.10, 0.30), (0.10, -0.10, 0.70, 0.0)):
        m.box(x0, z0, x1, z1, 0.0, 0.22, STONE, SAND)
    for (x, z, h) in ((-0.55, -0.45, 0.62), (-0.55, 0.30, 0.62), (-0.20, 0.55, 0.28),
                      (0.35, -0.55, 0.62), (0.55, 0.45, 0.62), (0.20, 0.10, 0.18)):
        m.cylinder(x, z, 0.05, 0.05 + h, 0.055, 0.048, 16, shade(WHITE, .96))
        if h > 0.5:
            m.box(x - .075, z - .075, x + .075, z + .075, 0.05 + h, 0.10 + h, WHITE)
    for (x, z) in ((-0.88, -0.88), (0.88, -0.88), (-0.88, 0.88), (0.88, 0.88)):
        m.cylinder(x, z, 0.05, 0.92, 0.022, 0.018, 8, STEEL)
    m.box(-0.92, -0.92, 0.92, 0.92, 0.92, 0.95, GLASS, None, 0.2)
    return m


def nedelya():
    """Sveta Nedelya: a domed church with a tall bell tower on the corner."""
    m = Mesh()
    m.box(-0.86, -0.86, 0.86, 0.86, 0.0, 0.10, STONE, WALL_DARK)
    m.box(-0.62, -0.62, 0.62, 0.62, 0.10, 0.86, WALL, WALL_DARK)
    m.box(-0.30, -0.80, 0.30, 0.80, 0.10, 0.92, WALL, WALL_DARK)
    for x in (-0.40, 0.0, 0.40):
        m.arch(x, 0.34, 0.621, 0.16, 0.36, GLASS, 0.4, 1, 8)
    m.cylinder(0, 0, 0.86, 1.00, 0.32, 0.31, 28, WALL)
    m.onion(0, 0, 1.00, 0.31, 0.34, 40, GREEN, 0.02, rings=12)
    m.cross(0, 0, 1.32, 0.14, GOLD_HI)
    m.box(-0.82, -0.20, -0.46, 0.18, 0.10, 1.42, WALL, WALL_DARK)
    m.arch_x(-0.01, 1.10, -0.83, 0.14, 0.24, GLASS, 0.4, -1, 6)
    m.cylinder(-0.64, -0.01, 1.42, 1.48, 0.19, 0.17, 20, WALL_DARK)
    m.onion(-0.64, -0.01, 1.48, 0.17, 0.24, 28, GREEN, 0.02, rings=10)
    m.cross(-0.64, -0.01, 1.70, 0.11, GOLD_HI)
    return m


def boyana():
    """Boyana Church: small, stone, cross-planned, painted inside like a jewel."""
    m = Mesh()
    m.box(-0.86, -0.86, 0.86, 0.86, 0.0, 0.10, STONE, WALL_DARK)
    m.box(-0.46, -0.30, 0.46, 0.30, 0.10, 0.62, shade(STONE, .96), WALL_DARK)
    m.box(-0.28, -0.52, 0.28, 0.52, 0.10, 0.58, shade(STONE, .93), WALL_DARK)
    m.box(-0.20, -0.16, 0.20, 0.16, 0.10, 0.74, shade(STONE, .99), WALL_DARK)
    for x in (-0.30, 0.0, 0.30):
        m.arch(x, 0.24, 0.301, 0.10, 0.22, GLASS, 0.35, 1, 6)
    m.cylinder(0, 0, 0.74, 0.84, 0.17, 0.16, 20, shade(STONE, .97))
    m.onion(0, 0, 0.84, 0.16, 0.20, 24, shade(STONE, .9), 0, rings=9)
    m.cross(0, 0, 1.02, 0.09, GOLD)
    m.box(0.30, 0.40, 0.46, 0.56, 0.10, 0.78, shade(STONE, .95))
    m.hip(0.28, 0.38, 0.48, 0.58, 0.78, 0.12, RED_ROOF)
    for i in range(7):
        m.box(-0.86 + i * 0.26, 0.84, -0.72 + i * 0.26, 0.90, 0.0, 0.16, STONE)
    return m


def kopitoto():
    """Kopitoto TV tower: a red-and-white needle on the mountain."""
    m = Mesh()
    m.box(-0.34, -0.34, 0.34, 0.34, 0.0, 0.10, CONCRETE, CONCRETE_D)
    m.cylinder(0, 0, 0.10, 0.30, 0.16, 0.12, 20, CONCRETE)
    y = 0.30
    for i in range(11):
        m.cylinder(0, 0, y, y + 0.18, 0.12 - i * 0.008, 0.112 - i * 0.008, 16,
                   RED if i % 2 else WHITE)
        y += 0.18
    m.cylinder(0, 0, 0.86, 0.92, 0.30, 0.28, 24, CONCRETE)
    m.cylinder(0, 0, 1.62, 1.68, 0.22, 0.20, 24, CONCRETE)
    m.cylinder(0, 0, y, y + 0.42, 0.035, 0.012, 10, STEEL)
    m.sphere(0, y + 0.44, 0, 0.035, RED, 8, 5, .5)
    return m


def lift():
    """The Vitosha cabin lift: a station, two pylons, cables and cabins."""
    m = Mesh()
    m.box(-0.94, -0.94, 0.94, 0.94, 0.0, 0.04, GRASS, shade(GRASS, .9))
    m.box(-0.90, 0.20, -0.20, 0.90, 0.04, 0.62, WALL, WALL_DARK)
    m.hip(-0.94, 0.16, -0.16, 0.94, 0.62, 0.18, RED_ROOF)
    m.box(-0.86, 0.24, -0.24, 0.30, 0.04, 0.34, GLASS, None, 0.35)
    for (x, z, h) in ((0.30, 0.30, 1.10), (0.80, -0.40, 1.30)):
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(x + sx * .09 - .02, z + sz * .09 - .02, x + sx * .09 + .02, z + sz * .09 + .02, 0.04, h, STEEL)
        for k in range(3):
            m.box(x - .10, z - .10, x + .10, z + .10, h * (0.3 + k * 0.22), h * (0.3 + k * 0.22) + .03, STEEL)
        m.box(x - .16, z - .16, x + .16, z + .16, h, h + .05, STEEL)
    for zc in (0.26, 0.34):
        m.box(-0.90, zc - .012, 0.80, zc + .012, 1.28, 1.30, STEEL)
    for (x, zc) in ((0.05, 0.26), (0.42, 0.34), (0.68, 0.26)):
        m.box(x - .07, zc - .06, x + .07, zc + .06, 0.92, 1.06, RED)
        m.box(x - .05, zc - .045, x + .05, zc + .045, 0.96, 1.03, GLASS, None, 0.4)
        m.box(x - .015, zc - .015, x + .015, zc + .015, 1.06, 1.29, STEEL)
        m.box(x - .075, zc - .065, x + .075, zc + .065, 1.06, 1.075, STEEL)
    # a third pylon further up the slope, with cross bracing
    for (x, z, h) in ((0.30, 0.30, 1.10), (0.80, -0.40, 1.30), (-0.55, -0.80, 1.45)):
        for k in range(6):
            y = 0.06 + (h - 0.10) * k / 5
            m.box(x - .075, z - .075, x + .075, z + .075, y, y + .018, STEEL)
        m.box(x - .14, z - .14, x + .14, z + .14, h, h + .04, STEEL)
    for (xa, za, xb, zb) in ((0.30, 0.30, 0.80, -0.40), (0.80, -0.40, -0.55, -0.80)):
        for i in range(6):
            t0, t1 = i / 6, (i + 1) / 6
            ax, az = xa + (xb - xa) * t0, za + (zb - za) * t0
            bx, bz = xa + (xb - xa) * t1, za + (zb - za) * t1
            m.box(min(ax, bx) - .008, min(az, bz) - .008, max(ax, bx) + .008, max(az, bz) + .008, 1.30, 1.315, STEEL)
    # the ticket hall: a glass wall, a canopy, a bench and a lamp
    m.box(-0.90, 0.20, -0.20, 0.90, 0.62, 0.68, shade(RED_ROOF, .95))
    m.box(-0.78, 0.30, -0.30, 0.36, 0.04, 0.30, WALL, WALL_DARK)
    m.columns([-0.84, -0.62, -0.40, -0.22], 0.92, 0.04, 0.58, STEEL, 0.02)
    for i in range(3):
        m.tree(0.55 + i * 0.16, 0.78, 0.26 + 0.05 * (i % 2), PINE, pine=True)
    m.lamp(-0.10, 0.94, 0.04, 0.50, STEEL, (1.0, 0.88, 0.66))
    return m


def borisova():
    """Borisova Garden: the lake, the alleys, the pavilion and the trees."""
    m = Mesh()
    m.box(-1.44, -1.44, 1.44, 1.44, 0.0, 0.04, GRASS, shade(GRASS, .92))
    m.cylinder(-0.35, 0.35, 0.04, 0.05, 0.52, 0.52, 40, WATER)
    for (x0, z0, x1, z1) in ((-1.40, -0.10, 1.40, 0.02), (-0.10, -1.40, 0.02, 1.40)):
        m.quad((x0, 0.045, z0), (x1, 0.045, z0), (x1, 0.045, z1), (x0, 0.045, z1), SAND)
    m.cylinder(0.75, -0.70, 0.04, 0.06, 0.30, 0.30, 8, STONE)
    for i in range(6):
        a = i / 6 * math.tau
        m.cylinder(0.75 + math.cos(a) * .22, -0.70 + math.sin(a) * .22, 0.06, 0.50, 0.02, 0.02, 8, WHITE)
    m.lathe([(0.34, 0), (0.10, 0.14), (0.0, 0.24)], 0.75, -0.70, 0.50, 16, shade(RED_ROOF, 1.0))
    for (x, z, s) in ((-1.10, -1.05, 1.15), (-0.55, -1.20, 1.0), (0.10, -1.10, 1.2), (0.70, -1.20, 1.0),
                      (1.15, -0.55, 1.1), (1.20, 0.30, 1.2), (1.10, 0.95, 1.0), (0.30, 1.15, 1.15),
                      (-0.45, 1.20, 1.0), (-1.15, 1.10, 1.1), (-1.20, 0.35, 1.0), (-0.90, -0.45, 0.95)):
        m.tree(x, z, s, LEAF)
    for x in (-1.0, -0.4, 0.4, 1.0):
        m.box(x - .10, 0.06, x + .10, 0.14, 0.05, 0.09, shade(LEAF, .7))
    return m


def mineralbath():
    """The Central Mineral Baths: majolica, arches and a tower."""
    m = Mesh()
    m.box(-0.94, -0.80, 0.94, 0.80, 0.0, 0.12, STONE, WALL_DARK)
    m.box(-0.88, -0.72, 0.88, 0.66, 0.12, 0.92, MAJOLICA_Y, shade(MAJOLICA_Y, .9))
    for x in (-0.62, -0.31, 0.0, 0.31, 0.62):
        m.arch(x, 0.26, 0.661, 0.22, 0.44, MAJOLICA_O, 0.15, 1, 10)
        m.arch(x, 0.30, 0.665, 0.16, 0.36, GLASS, 0.45, 1, 10)
    m.box(-0.90, -0.74, 0.90, 0.68, 0.92, 1.00, shade(MAJOLICA_O, 1.0))
    m.box(-0.20, -0.72, 0.20, -0.24, 0.92, 1.40, MAJOLICA_Y, shade(MAJOLICA_Y, .9))
    m.cylinder(0, -0.48, 1.40, 1.46, 0.22, 0.20, 20, MAJOLICA_O)
    m.onion(0, -0.48, 1.46, 0.20, 0.22, 26, GREEN, 0.02, rings=10)
    m.hip(-0.92, -0.76, -0.24, 0.70, 1.00, 0.22, RED_ROOF)
    m.hip(0.24, -0.76, 0.92, 0.70, 1.00, 0.22, RED_ROOF)
    return m


def lionsbridge():
    """Lions' Bridge: four bronze lions on stone pedestals over the Vladaya."""
    m = Mesh()
    m.box(-0.94, -0.94, 0.94, 0.94, 0.0, 0.02, shade(WATER, .8))
    m.box(-0.94, -0.34, 0.94, 0.34, 0.26, 0.34, STONE, WALL_DARK)
    for x in (-0.62, 0.0, 0.62):
        for i in range(7):
            a0, a1 = math.pi * i / 7, math.pi * (i + 1) / 7
            m.quad((x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, 0.341),
                   (x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, 0.341),
                   (x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, 0.36),
                   (x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, 0.36), shade(STONE, .9))
            m.quad((x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, -0.36),
                   (x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, -0.36),
                   (x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, -0.341),
                   (x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, -0.341), shade(STONE, .9))
    for z in (-0.40, 0.34):
        m.box(-0.94, z, 0.94, z + 0.06, 0.34, 0.44, shade(STONE, 1.0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 0.72, sz * 0.40
            m.box(x - .13, z - .13, x + .13, z + .13, 0.34, 0.62, STONE)
            m.box(x - .16, z - .16, x + .16, z + .16, 0.62, 0.66, shade(STONE, 1.04))
            m.sphere(x, 0.78, z, 0.10, BRONZE, 12, 7)
            m.sphere(x + sx * .09, 0.88, z, 0.06, BRONZE, 10, 6)
            m.box(x - .06, z - .05, x + .06, z + .05, 0.66, 0.74, BRONZE)
    return m


def eaglesbridge():
    """Eagles' Bridge: four bronze eagles on tall pylons, wings open."""
    m = Mesh()
    m.box(-0.94, -0.94, 0.94, 0.94, 0.0, 0.02, shade(WATER, .8))
    m.box(-0.94, -0.34, 0.94, 0.34, 0.24, 0.32, STONE, WALL_DARK)
    for x in (-0.6, 0.0, 0.6):
        for i in range(7):
            a0, a1 = math.pi * i / 7, math.pi * (i + 1) / 7
            m.quad((x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, 0.341),
                   (x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, 0.341),
                   (x + math.cos(a1) * .22, 0.02 + math.sin(a1) * .22, 0.36),
                   (x + math.cos(a0) * .22, 0.02 + math.sin(a0) * .22, 0.36), shade(STONE, .9))
    for z in (-0.40, 0.34):
        m.box(-0.94, z, 0.94, z + 0.06, 0.32, 0.42, STONE)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 0.70, sz * 0.40
            m.box(x - .07, z - .07, x + .07, z + .07, 0.32, 0.96, shade(STONE, 1.02))
            m.box(x - .10, z - .10, x + .10, z + .10, 0.96, 1.00, shade(STONE, 1.06))
            m.sphere(x, 1.10, z, 0.055, BRONZE, 10, 6)
            for wx in (-1, 1):
                m.quad((x, 1.10, z), (x + wx * .26, 1.24, z - .10), (x + wx * .22, 1.06, z + .10),
                       (x, 1.04, z), BRONZE)
                m.quad((x + wx * .26, 1.24, z - .10), (x, 1.10, z), (x, 1.04, z),
                       (x + wx * .22, 1.06, z + .10), BRONZE)
    return m


def womensmarket():
    """The Women's Market: a hall, striped awnings and crates of peppers."""
    m = Mesh()
    m.box(-0.94, -0.94, 0.94, 0.94, 0.0, 0.03, SAND, STONE)
    m.box(-0.80, -0.80, 0.80, 0.10, 0.03, 0.76, WALL, WALL_DARK)
    m.hip(-0.84, -0.84, 0.84, 0.14, 0.76, 0.26, RED_ROOF)
    for x in (-0.55, -0.20, 0.15, 0.50):
        m.arch(x, 0.26, 0.101, 0.18, 0.32, GLASS, 0.4, 1, 8)
    for i, x in enumerate((-0.62, -0.20, 0.22, 0.64)):
        z0 = 0.30 + (i % 2) * 0.22
        m.box(x - .16, z0, x + .16, z0 + .24, 0.03, 0.30, BRICK)
        for k in range(4):
            m.quad((x - .20 + k * .10, 0.46, z0 - .02), (x - .10 + k * .10, 0.46, z0 - .02),
                   (x - .10 + k * .10, 0.44, z0 + .30), (x - .20 + k * .10, 0.44, z0 + .30),
                   RED if k % 2 else WHITE)
        m.box(x - .02, z0 + .04, x + .02, z0 + .08, 0.30, 0.46, STEEL)
        m.box(x - .13, z0 + .02, x + .13, z0 + .12, 0.30, 0.36, shade(LEAF, 1.0))
        m.sphere(x, 0.40, z0 + .07, 0.05, RED, 8, 5)
        m.sphere(x + .08, 0.39, z0 + .10, 0.04, MAJOLICA_Y, 8, 5)
    return m


def palace():
    """The Royal Palace: a long ochre facade, a flag, a guard box."""
    m = Mesh()
    m.box(-0.94, -0.80, 0.94, 0.80, 0.0, 0.08, STONE, WALL_DARK)
    m.box(-0.90, -0.66, 0.90, 0.62, 0.08, 1.00, OCHRE, shade(OCHRE, .9))
    m.box(-0.94, -0.70, 0.94, 0.66, 1.00, 1.08, shade(OCHRE, 1.05))
    for i in range(9):
        x = -0.78 + i * 0.195
        for y in (0.20, 0.62):
            m.arch(x, y, 0.621, 0.11, 0.26, GLASS, 0.4, 1, 8)
        if i in (2, 3, 5, 6):
            m.box(x - .08, 0.60, x + .08, 0.70, 0.56, 0.60, shade(OCHRE, 1.1))
    m.flag(0.0, -0.20, 1.08, 0.55, STEEL, RED)
    m.box(-0.88, 0.66, -0.72, 0.80, 0.08, 0.34, shade(OCHRE, .95))
    for x in (-0.55, 0.35, 0.62):
        m.box(x - .07, 0.70, x + .07, 0.80, 0.08, 0.22, STONE)
        m.figure(x, 0.75, 0.22, 0.22, shade(STONE, 1.05))
    return m


def parliament():
    """The National Assembly: columns, a pediment, and the golden motto."""
    m = Mesh()
    m.box(-0.94, -0.86, 0.94, 0.86, 0.0, 0.10, STONE, WALL_DARK)
    m.stairs(-0.60, 0.60, 0.72, 0.0, 4, STONE)
    m.box(-0.88, -0.72, 0.88, 0.60, 0.10, 0.96, WALL, WALL_DARK)
    m.box(-0.66, 0.40, 0.66, 0.68, 0.10, 0.26, WALL_DARK, STONE)
    m.columns([-0.56 + i * 0.224 for i in range(6)], 0.54, 0.26, 0.70, WHITE, 0.05)
    m.box(-0.70, 0.36, 0.70, 0.70, 0.96, 1.04, WALL_DARK)
    m.pediment(-0.70, 0.70, 1.04, 0.70, 0.30, WALL)
    m.box(-0.60, 0.695, 0.60, 0.705, 0.96, 1.00, GOLD_HI, None, 0.35)
    m.flag(0.0, -0.30, 1.04, 0.62, STEEL, RED)
    for x in (-0.55, -0.25, 0.25, 0.55):
        m.arch(x, 0.30, 0.601, 0.14, 0.30, GLASS, 0.4, 1, 8)
    m.box(-0.88, -0.80, 0.88, -0.72, 0.10, 0.30, shade(WALL, .95))
    # the wings: pilasters, cornice, windows with sills
    for sx in (-1, 1):
        x0, x1 = (0.90, 0.94) if sx > 0 else (-0.94, -0.90)
        for i in range(5):
            z = -0.62 + i * 0.28
            m.box(x0, z, x1, z + 0.05, 0.10, 0.92, shade(WALL, .96))
        m.box(x0 - 0.01, -0.66, x1 + 0.01, 0.60, 0.92, 0.98, WALL_DARK)
    for z in (-0.55, -0.20, 0.15):
        for sx in (-1, 1):
            m.box(0.905 * sx - 0.005, z, 0.905 * sx + 0.005, z + 0.13, 0.34, 0.72, GLASS, None, 0.32)
            m.box(0.90 * sx - 0.012, z - 0.015, 0.90 * sx + 0.012, z + 0.145, 0.31, 0.34, WHITE)
    for z in (-0.45, -0.05, 0.35):
        m.box(-0.62, z, -0.50, z + 0.10, 0.30, 0.62, GLASS, None, 0.3)
    m.box(-0.94, -0.90, 0.94, -0.80, 0.10, 0.12, STONE, WALL_DARK)
    for x in (-0.80, -0.40, 0.40, 0.80):
        m.lamp(x, -0.86, 0.12, 0.42, WALL_DARK, (1.0, 0.9, 0.7))
    return m


def zoo():
    """Sofia Zoo: the gate, the trees, a pond and the animal house."""
    m = Mesh()
    m.box(-1.44, -1.44, 1.44, 1.44, 0.0, 0.04, GRASS, shade(GRASS, .92))
    m.box(-0.60, 1.10, -0.34, 1.30, 0.04, 1.00, BRICK, shade(BRICK, .9))
    m.box(0.34, 1.10, 0.60, 1.30, 0.04, 1.00, BRICK, shade(BRICK, .9))
    for i in range(9):
        a0, a1 = math.pi * i / 9, math.pi * (i + 1) / 9
        m.quad((-0.34 + math.cos(a0) * .34, 1.00 + math.sin(a0) * .34, 1.10),
               (-0.34 + math.cos(a1) * .34, 1.00 + math.sin(a1) * .34, 1.10),
               (-0.34 + math.cos(a1) * .34, 1.00 + math.sin(a1) * .34, 1.30),
               (-0.34 + math.cos(a0) * .34, 1.00 + math.sin(a0) * .34, 1.30), BRICK)
        m.quad((0.34 + math.cos(a1) * .34, 1.00 + math.sin(a1) * .34, 1.10),
               (0.34 + math.cos(a0) * .34, 1.00 + math.sin(a0) * .34, 1.10),
               (0.34 + math.cos(a0) * .34, 1.00 + math.sin(a0) * .34, 1.30),
               (0.34 + math.cos(a1) * .34, 1.00 + math.sin(a1) * .34, 1.30), BRICK)
    m.box(-1.20, -1.10, -0.30, -0.30, 0.04, 0.56, WALL, WALL_DARK)
    m.hip(-1.24, -1.14, -0.26, -0.26, 0.56, 0.20, RED_ROOF)
    for i in range(8):
        m.box(-1.20 + i * 0.13, -0.24, -1.16 + i * 0.13, -0.22, 0.04, 0.28, STEEL)
    m.cylinder(0.55, -0.55, 0.04, 0.05, 0.46, 0.46, 36, WATER)
    for (x, z, s) in ((-1.15, 0.55, 1.1), (-0.60, 0.80, 1.0), (0.05, 0.70, 1.2), (0.95, 0.55, 1.0),
                      (1.20, -0.05, 1.15), (1.05, -1.05, 1.0), (0.20, -1.15, 1.1), (-0.70, -1.15, 0.95)):
        m.tree(x, z, s, LEAF)
    m.lamp(-0.45, 1.35, 0.04, 0.7, STEEL, GOLD_HI)
    m.lamp(0.45, 1.35, 0.04, 0.7, STEEL, GOLD_HI)
    return m


def vitoshapark():
    """Vitosha Nature Park: pine forest, the stone rivers, a path."""
    m = Mesh()
    m.box(-1.44, -1.44, 1.44, 1.44, 0.0, 0.04, shade(PINE, 1.35))
    for i in range(26):
        x = -1.30 + i * 0.10
        z = 0.30 + math.sin(i * 0.6) * 0.18
        m.sphere(x, 0.06, z, 0.055 + (i % 3) * 0.012, shade(SAND, .95), 8, 5)
        m.sphere(x + .04, 0.06, z + .12, 0.045 + (i % 2) * 0.01, shade(SAND, .88), 8, 5)
    m.quad((-1.44, 0.045, -0.75), (1.44, 0.045, -0.70), (1.44, 0.045, -0.45), (-1.44, 0.045, -0.50), SAND)
    for (x, z, s) in ((-1.15, -1.15, 1.35), (-0.65, -1.25, 1.15), (-0.10, -1.10, 1.30),
                      (0.55, -1.25, 1.10), (1.10, -1.05, 1.25), (-1.25, 0.95, 1.20),
                      (-0.60, 1.20, 1.05), (0.15, 1.10, 1.30), (0.85, 1.20, 1.10), (1.25, 0.65, 1.20),
                      (-0.20, 0.55, 0.95), (0.55, 0.75, 0.90)):
        m.tree(x, z, s, PINE, pine=True)
    m.box(-1.30, -0.62, -1.24, -0.56, 0.04, 0.42, shade(BRICK, .8))
    m.box(-1.36, -0.66, -1.18, -0.52, 0.42, 0.54, shade(BRICK, .95))
    return m

def glb(mesh, name):
    """A minimal but valid binary glTF: one mesh, one material, indexed."""
    pos = struct.pack("<%df" % len(mesh.pos), *mesh.pos)
    # normals, colours and the emissive flag fit in a byte or two; on a phone
    # that is a third of the download
    nrm = struct.pack("<%dh" % len(mesh.nrm), *[max(-32767, min(32767, int(round(v * 32767)))) for v in mesh.nrm])
    col = struct.pack("<%dB" % len(mesh.col), *[max(0, min(255, int(round(v * 255)))) for v in mesh.col])
    em = struct.pack("<%dB" % len(mesh.em), *[max(0, min(255, int(round(v * 255)))) for v in mesh.em])
    idx = struct.pack("<%dI" % len(mesh.idx), *mesh.idx)
    chunks, offset, views = [], 0, []
    for data in (pos, nrm, col, em, idx):
        pad = (-len(data)) % 4
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data)})
        chunks.append(data + b"\0" * pad)
        offset += len(data) + pad
    blob = b"".join(chunks)
    n = len(mesh.em)
    doc = {
        "asset": {"version": "2.0", "generator": "SofiaNights make-landmarks.py"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": name}],
        "meshes": [{"name": name, "primitives": [{
            "attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2, "_EMISSIVE": 3},
            "indices": 4, "material": 0, "mode": 4}]}],
        "materials": [{
            "name": "stone",
            "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0,
                                     "roughnessFactor": 0.78},
            "doubleSided": False
        }],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": n, "type": "VEC3",
             "min": [min(mesh.pos[0::3]), min(mesh.pos[1::3]), min(mesh.pos[2::3])],
             "max": [max(mesh.pos[0::3]), max(mesh.pos[1::3]), max(mesh.pos[2::3])]},
            {"bufferView": 1, "componentType": 5122, "normalized": True, "count": n, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5121, "normalized": True, "count": n, "type": "VEC3"},
            {"bufferView": 3, "componentType": 5121, "normalized": True, "count": n, "type": "SCALAR"},
            {"bufferView": 4, "componentType": 5125, "count": len(mesh.idx), "type": "SCALAR"},
        ],
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    body = struct.pack("<II", len(js), 0x4E4F534A) + js
    body += struct.pack("<II", len(blob), 0x004E4942) + blob
    return struct.pack("<III", 0x46546C67, 2, 12 + len(body)) + body


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    builders = (
        ("nevsky", nevsky), ("ndk", ndk), ("theatre", theatre), ("halite", halite),
        ("mosque", mosque), ("synagogue", synagogue), ("svetasofia", svetasofia),
        ("largo", largo), ("university", university), ("library", library),
        ("serdica", serdica), ("nedelya", nedelya), ("boyana", boyana),
        ("kopitoto", kopitoto), ("lift", lift), ("borisova", borisova),
        ("mineralbath", mineralbath), ("lionsbridge", lionsbridge),
        ("eaglesbridge", eaglesbridge), ("womensmarket", womensmarket),
        ("palace", palace), ("parliament", parliament), ("zoo", zoo),
        ("vitoshapark", vitoshapark),
    )
    total = 0
    for name, build in builders:
        m = build()
        path = OUT / (name + ".glb")
        path.write_bytes(glb(m, name))
        tris = len(m.idx) // 3
        total += tris
        print("%-13s %6d triangles  %6d verts  %5.1f kB" %
              (name, tris, len(m.em), path.stat().st_size / 1024))
    print("%-13s %6d triangles" % ("all", total))


if __name__ == "__main__":
    main()
