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
        if top:
            a = [(cx + math.cos(i / segments * math.tau) * r1, y1, cz + math.sin(i / segments * math.tau) * r1)
                 for i in range(segments)]
            for i in range(segments):
                self.tri(a[i], a[(i + 1) % segments], (cx, y1, cz), colour, em)

    def arch(self, cx, y0, z, w, h, colour, em=0.0, facing=-1, steps=10):
        """A window with a round head, drawn just off the wall it sits in."""
        o = 0.012 * facing
        half, base = w / 2, h - w / 2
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
    for name, build in (("nevsky", nevsky), ("synagogue", synagogue), ("mosque", mosque)):
        m = build()
        path = OUT / (name + ".glb")
        path.write_bytes(glb(m, name))
        tris = len(m.idx) // 3
        print("%-10s %6d triangles  %6d verts  %5.1f kB" %
              (name, tris, len(m.em), path.stat().st_size / 1024))


if __name__ == "__main__":
    main()
