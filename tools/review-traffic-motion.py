"""Visual QA of four shipped traffic GLBs in motion, from the repository root.

    blender -b -t 2 -noaudio --python-exit-code 1 -P tools/review-traffic-motion.py

Requires Node 22+, Blender 5 with NumPy, ffmpeg with libx264. Optional
`-- --preview` renders three frames per shot. `-- --out DIR` redirects output.
The companion exporter samples the renderer on actual route geometry with
controlled inputs. This is a mesh inspection, not gameplay or a GPU capture.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--out", type=Path, default=root / "dist/phase3-main/blender-motion")
parser.add_argument("--preview", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
dest = args.out.resolve()
dest.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.render.threads_mode = "FIXED"
sc.render.threads = 2
sc.cycles.device = "CPU"
sc.cycles.samples = 3
sc.cycles.max_bounces = 0
sc.cycles.use_denoising = False
sc.cycles.use_adaptive_sampling = False
sc.render.resolution_x = 704
sc.render.resolution_y = 396
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.render.use_persistent_data = True
sc.world = bpy.data.worlds.new("Studio")
sc.world.use_nodes = True
sc.world.node_tree.nodes.get("Background").inputs[0].default_value = (.2, .28, .4, 1)
bpy.ops.object.light_add(type="SUN", rotation=(.75, -.4, .18))
sun = bpy.context.object
sun.data.energy = 2.85
sun.data.angle = .02
bpy.ops.object.camera_add()
cam = bpy.context.object
sc.camera = cam
cam.data.type = "ORTHO"
cam.data.clip_start = .005
cam.data.clip_end = 10

# Attribute colours come from the game. The studio approximation uses
# Blender's diffuse + emission response, without WebGL postprocessing.
def shader():
    mat = bpy.data.materials.new("Traffic")
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    def node(name):
        return tree.nodes.new("ShaderNode" + name)
    color, strength = node("Attribute"), node("Attribute")
    color.attribute_name, strength.attribute_name = "albedo", "light"
    diffuse, light = node("BsdfDiffuse"), node("Emission")
    add, output = node("AddShader"), node("OutputMaterial")
    tree.links.new(color.outputs["Color"], diffuse.inputs["Color"])
    tree.links.new(color.outputs["Color"], light.inputs["Color"])
    ambient = node("Math")
    ambient.operation = "ADD"
    ambient.inputs[1].default_value = .29
    tree.links.new(strength.outputs["Fac"], ambient.inputs[0])
    tree.links.new(ambient.outputs[0], light.inputs["Strength"])
    tree.links.new(diffuse.outputs[0], add.inputs[0])
    tree.links.new(light.outputs[0], add.inputs[1])
    tree.links.new(add.outputs[0], output.inputs["Surface"])
    return mat

material = shader()
def mesh(src, name, center):
    # Game (x,height,z) -> Blender (x,-z,height). Keep split vertices so
    # LED faces, steering normals and disconnected wheel ranges survive.
    stream = np.fromfile(src / (name + ".bin"), dtype="<f4").reshape(-1, 10)
    xyz = stream[:, [0, 2, 1]].copy()
    xyz[:, 0] -= center[0]
    xyz[:, 1] = center[1] - xyz[:, 1]
    normal = stream[:, [3, 5, 4]].copy()
    normal[:, 1] *= -1
    # Some imported faces are authored double-sided. Cycles uses winding.
    # Orient the geometric normal to the supplied runtime shading normal.
    triangles = xyz.reshape(-1, 3, 3)
    cross = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    flip = np.sum(cross * normal[::3], axis=1) < 0
    faces = np.arange(len(stream), dtype=np.int32).reshape(-1, 3)
    faces[flip] = faces[flip, ::-1]
    data = bpy.data.meshes.new(name)
    data.from_pydata(xyz.tolist(), [], faces.tolist(), shade_flat=False)
    data.normals_split_custom_set_from_vertices(normal.tolist())
    data.materials.append(material)
    rgba = np.ones((len(stream), 4), dtype=np.float32)
    rgba[:, :3] = np.square(stream[:, 6:9])
    data.color_attributes.new("albedo", "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel())
    data.attributes.new("light", "FLOAT", "POINT").data.foreach_set("value", np.maximum(stream[:, 9], 0))
    data.update()
    obj = bpy.data.objects.new(name, data)
    sc.collection.objects.link(obj)
    return obj

def matte(name, rgb):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    surface = material.node_tree.nodes.get("Principled BSDF")
    surface.inputs["Base Color"].default_value = (*rgb, 1)
    surface.inputs["Roughness"].default_value = 1
    surface.inputs["Emission Color"].default_value = (*rgb, 1)
    surface.inputs["Emission Strength"].default_value = .35
    return material

bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, .030))
bpy.context.object.data.materials.append(matte("Asphalt", (.12, .14, .16)))
def remove(obj):
    if obj:
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(data)

def position(f, center, steps):
    kind, t = f["kind"], f["i"] / (steps - 1)
    azimuth = -f["angle"]
    # Look at the kerb side of every body. The camera tracks the car
    # through the corner, then moves closer to the coach entry doors.
    width, forward, height, pitch, yaw = {
        "car": (.438, 0, .082, .24, -.82 + 1.4*t),
        "bus": (.77 - .25*t, .12*t, .158, .07, .16 - .26*t),
        "trolleybus": (.71, -.096, .435, .22, -.45 + 1.35*t),
        "tram": (1.49, 0, .291, .135, -.54 + .85*t),
    }[kind]
    u, v = math.cos(azimuth), math.sin(azimuth)
    target = Vector((f["x"]-center[0]+forward*u, center[1]-f["z"]+forward*v, height))
    phi = azimuth - math.pi/2 + yaw
    cam.location = target + Vector((2*math.cos(phi), 2*math.sin(phi), 2*pitch))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = width
    sun.rotation_euler.z = azimuth - .2

def collector_contacts(src, info):
    """Intersect the actual wire ribbons with both shoes and the contact strip."""
    def triangles(name):
        data = np.fromfile(src / (name + ".bin"), dtype="<f4")
        return data.reshape(-1, 3, 10)[:, :, :3].astype(np.float64)

    def edge_hit(a, b):
        # Möller–Trumbore on finite edges, preserving either face winding.
        ab, ac = b[:, 1] - b[:, 0], b[:, 2] - b[:, 0]
        origin = a.reshape(-1, 3)[:, None, :]
        delta = (np.roll(a, -1, axis=1) - a).reshape(-1, 3)[:, None, :]
        p = np.cross(delta, ac)
        det = (ab*p).sum(-1)
        valid = np.abs(det) > 1e-14
        det[~valid] = 1
        h = origin - b[:, 0]
        u = (h*p).sum(-1) / det
        q = np.cross(h, ab)
        v = (delta*q).sum(-1) / det
        t = (ac*q).sum(-1) / det
        return (valid & (u >= 0) & (v >= 0) & (u+v <= 1) & (t >= 0) & (t <= 1)).any()

    def intersects(top, ribbons):
        if not len(top):
            return False
        lo, hi = top.min(axis=(0, 1)), top.max(axis=(0, 1))
        wire = ribbons[(ribbons.max(axis=1) >= lo).all(axis=1) &
                       (ribbons.min(axis=1) <= hi).all(axis=1)]
        return edge_hit(top, wire) or edge_hit(wire, top)

    hits = {}
    cutoff = info["contactHeight"] - .0031
    for kind in ("trolleybus", "tram"):
        ribbons = triangles("wires" if kind == "trolleybus" else "tracks")
        ribbons = ribbons[ribbons[:, :, 1].min(axis=1) >= cutoff]
        for f in info["frames"]:
            if f["kind"] != kind:
                continue
            actor = triangles(f["name"])
            top = actor[actor[:, :, 1].max(axis=1) >= cutoff]
            if kind == "trolleybus":
                dx = top[:, :, 0].mean(axis=1) - f["x"]
                dz = top[:, :, 2].mean(axis=1) - f["z"]
                offset = dz*math.cos(f["angle"]) - dx*math.sin(f["angle"]) + f["shift"]["lateral"]
                # Test each side individually as the trolley pulls off centre.
                groups = [top[offset < 0], top[offset > 0]]
            else:
                groups = [top]
            hits[f["name"]] = sum(int(intersects(g, ribbons)) for g in groups)
            if hits[f["name"]] != len(groups):
                raise RuntimeError(f"Collector did not touch wire in {f['name']}")
    return hits

def render(src):
    info = json.loads((src / "review.json").read_text())
    info["contacts"] = collector_contacts(src, info)
    steps = info["steps"]
    sc.render.fps = info["fps"]
    obj = street = None
    for index, f in enumerate(info["frames"]):
        if args.preview and f["i"] not in (0, steps//2, steps-1):
            continue
        if not f["i"]:
            remove(street)
            center = f["x"], f["z"]
            model = {"tram": "tracks", "trolleybus": "wires"}.get(f["kind"])
            street = mesh(src, model, center) if model else None
        remove(obj)
        obj = mesh(src, f["name"], center)
        position(f, center, steps)
        sc.render.filepath = str(dest / (f["name"] + ".png" if args.preview else f"frame-{index:03d}.png"))
        bpy.ops.render.render(write_still=True)
    (dest / "review.json").write_text(json.dumps(info, indent=2) + "\n")
    if args.preview:
        return
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-threads", "2", "-framerate", str(info["fps"]),
        "-i", str(dest / "frame-%03d.png"), "-frames:v", str(len(info["frames"])),
        "-c:v", "libx264", "-threads", "2", "-crf", "16", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(dest / "traffic-motion.mp4")
    ], check=True)

with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["node", "--v8-pool-size=1", str(root / "tools/export-traffic-motion.js"), tmp], check=True)
    render(Path(tmp))
