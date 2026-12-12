"""Render reviewed-manifest GLBs from four views and sample imported walk clips.

Run with Blender, for example:
  blender -b --python tools/render-actor-gallery.py -- \
    game/assets/actors/reviewed-manifest.json dist/actor-gallery

The renderer writes individual captures and a machine-readable review index.
It does not modify or install runtime assets.
"""
import bpy
import json
import math
import os
import sys
from mathutils import Vector


def arguments():
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) < 2:
        raise SystemExit("expected reviewed-manifest.json and output directory [asset-id ...]")
    return os.path.abspath(args[0]), os.path.abspath(args[1]), set(args[2:])


manifest_path, output, only_ids = arguments()
manifest = json.load(open(manifest_path, encoding="utf-8"))
os.makedirs(output, exist_ok=True)
# Blender's user startup file can contain visible sample meshes (the default
# Cube, Camera and Light are common). Start from an empty scene so a capture
# contains only the reviewed actor and gallery fixtures.
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 280
scene.render.resolution_y = 300
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.world.color = (.22, .25, .31)
scene.render.image_settings.compression = 20

ground_mat = bpy.data.materials.new("gallery neutral ground")
ground_mat.diffuse_color = (.25, .28, .32, 1)
ruler_mat = bpy.data.materials.new("gallery scale marker")
ruler_mat.diffuse_color = (.95, .72, .20, 1)
bpy.ops.mesh.primitive_plane_add(size=500, location=(0, 0, -.0001))
ground = bpy.context.object
ground.name = "gallery ground"
ground.data.materials.append(ground_mat)

bpy.ops.object.camera_add(location=(0, -12, 4))
camera = bpy.context.object
camera.data.type = "ORTHO"
scene.camera = camera

for location, energy, size in [((3, -5, 10), 620, 7), ((-6, 3, 6), 280, 6)]:
    bpy.ops.object.light_add(type="AREA", location=location)
    lamp = bpy.context.object
    lamp.data.energy = energy
    lamp.data.shape = "DISK"
    lamp.data.size = size
    lamp.rotation_euler = (Vector((0, 0, 1.0)) - lamp.location).to_track_quat("-Z", "Y").to_euler()

views = ("front", "side", "rear", "three-quarter")
index = {"blender": bpy.app.version_string, "manifest": os.path.basename(manifest_path), "assets": []}


def clear_imported(objects):
    for obj in objects:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)


def bounds(objects):
    points = []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(depsgraph)
        points.extend(evaluated.matrix_world @ Vector(corner) for corner in evaluated.bound_box)
    if not points:
        raise RuntimeError("imported actor has no mesh bounds")
    lo = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    hi = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    return lo, hi


def aim_camera(center, radius, height, angle, scale):
    direction = Vector((math.cos(angle), math.sin(angle), 0))
    camera.location = center + direction * radius + Vector((0, 0, max(1.0, radius * .22)))
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = scale


def add_scale_reference(x, height=1.0):
    """One model-unit ruler beside each normalized asset for visual comparison."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.018, depth=height,
                                        location=(x, 0, height / 2))
    ruler = bpy.context.object
    ruler.name = "1 model-unit scale reference"
    ruler.data.materials.append(ruler_mat)
    for z in (.25, .5, .75, 1.0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, z * height))
        tick = bpy.context.object
        tick.name = "scale tick"
        tick.scale = (.14, .035, .012)
        tick.data.materials.append(ruler_mat)
    return [o for o in bpy.context.scene.objects if o.name == "1 model-unit scale reference" or o.name.startswith("scale tick")]


for group in ("pedestrians", "vehicles"):
    for record in manifest.get(group, []):
        asset_id = record["id"]
        if only_ids and asset_id not in only_ids:
            continue
        source = os.path.join(os.path.dirname(manifest_path), record["path"])
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=source)
        # Blender's glTF importer can create helper meshes in a
        # ``glTF_not_exported`` collection (for example, MakeHuman's Icosphere
        # armature control). Those are editor controls, not nodes in the GLB
        # scene, and must not affect gallery bounds or appear in captures.
        imported = list(bpy.context.selected_objects)
        helpers = [obj for obj in bpy.data.objects if obj not in before and obj not in imported]
        clear_imported(helpers)
        if not imported:
            raise RuntimeError("glTF import selected no scene objects for " + asset_id)
        actions = {action.name: action for action in bpy.data.actions}
        armatures = [obj for obj in imported if obj.type == "ARMATURE"]
        # Measure the character in its displayed idle pose. Measuring the GLB
        # bind pose first can miss animated head/foot offsets and crop the
        # resulting gallery captures.
        if group == "pedestrians":
            for armature in armatures:
                if armature.animation_data is None:
                    armature.animation_data_create()
                armature.animation_data.action = actions.get("idle")
            scene.frame_set(0)
            bpy.context.view_layer.update()
        lo, hi = bounds(imported)
        dimensions = hi - lo
        # Move the source pivot to the ground center while preserving hierarchy.
        root = bpy.data.objects.new(asset_id + " gallery root", None)
        scene.collection.objects.link(root)
        for obj in imported:
            world = obj.matrix_world.copy()
            obj.parent = root
            obj.matrix_world = world
        root.location = Vector((-(lo.x + hi.x) * .5, -(lo.y + hi.y) * .5, -lo.z))
        center = Vector((0, 0, dimensions.z * .5))
        horizontal = max(dimensions.x, dimensions.y, dimensions.z * .72)
        # Skinned pedestrian bounds can be smaller than their sampled pose
        # once the glTF armature evaluates. Keep the full normalized height
        # in frame with enough head/foot margin for all gallery views.
        scale = max(horizontal * 1.24, dimensions.z * 1.8, .8)
        radius = max(horizontal * 1.5, 3.0)
        folder = os.path.join(output, asset_id)
        os.makedirs(folder, exist_ok=True)
        captures = {}
        # Both exported pedestrians and vehicles face -Y after the GLB axis
        # conversion in actor_export.py. Keep front/rear labels aligned with
        # the runtime forward convention.
        front_angle = -math.pi / 2
        side_angle = 0
        rear_angle = front_angle + math.pi
        quarter_angle = front_angle + math.pi / 4
        markers = add_scale_reference(horizontal * .62)

        for view, angle in zip(views, (front_angle, side_angle, rear_angle, quarter_angle)):
            aim_camera(center, radius, dimensions.z, angle, scale)
            scene.render.filepath = os.path.join(folder, view + ".png")
            bpy.ops.render.render(write_still=True)
            captures[view] = os.path.basename(scene.render.filepath)

        detail_center = Vector((center.x, center.y, center.z + dimensions.z * .06))
        aim_camera(detail_center, radius * .84, dimensions.z, front_angle, scale * .84)
        scene.render.filepath = os.path.join(folder, "detail.png")
        bpy.ops.render.render(write_still=True)
        captures["detail"] = os.path.basename(scene.render.filepath)

        # A subdued material check catches muddy skin, cloth, glass and paint
        # without changing the shipped material data.
        lamps = [obj for obj in scene.objects if obj.type == "LIGHT"]
        old_energies = [obj.data.energy for obj in lamps]
        bg = scene.world.node_tree.nodes["Background"]
        old_background = tuple(bg.inputs[0].default_value)
        old_strength = bg.inputs[1].default_value
        for obj in lamps:
            obj.data.energy *= .32
        bg.inputs[0].default_value = (.035, .045, .075, 1)
        bg.inputs[1].default_value = .4
        aim_camera(center, radius, dimensions.z, front_angle, scale)
        scene.render.filepath = os.path.join(folder, "night.png")
        bpy.ops.render.render(write_still=True)
        captures["night"] = os.path.basename(scene.render.filepath)
        for obj, energy in zip(lamps, old_energies):
            obj.data.energy = energy
        bg.inputs[0].default_value = old_background
        bg.inputs[1].default_value = old_strength

        walk_frames = []
        sole_offsets = []
        if group == "pedestrians" and "walk" in actions:
            walk = actions["walk"]
            frame_start, frame_end = map(int, walk.frame_range)
            samples = sorted({frame_start, frame_start + (frame_end-frame_start)//4,
                              frame_start + (frame_end-frame_start)//2,
                              frame_start + 3*(frame_end-frame_start)//4, frame_end})
            for armature in armatures:
                armature.animation_data.action = walk
            aim_camera(center, radius, dimensions.z, quarter_angle, scale)
            for sample_no, frame in enumerate(samples):
                scene.frame_set(frame)
                # Match the runtime sole correction and retain raw drift for review.
                root.location.z = -lo.z
                bpy.context.view_layer.update()
                deps = bpy.context.evaluated_depsgraph_get()
                meshes = [obj.evaluated_get(deps) for obj in imported if obj.type == "MESH"]
                sole_z = min((mesh.matrix_world @ v.co).z
                             for mesh in meshes for v in mesh.data.vertices)
                sole_offsets.append(sole_z)
                root.location.z -= sole_z
                bpy.context.view_layer.update()
                name = "walk-%02d.png" % sample_no
                scene.render.filepath = os.path.join(folder, name)
                bpy.ops.render.render(write_still=True)
                walk_frames.append(name)

        index["assets"].append({"id": asset_id, "group": group, "kind": record.get("kind"),
                                "season": record.get("season"), "source": record["source"],
                                "license": record["license"], "dimensions": list(dimensions),
                                "triangles": record.get("triangles"), "views": captures,
                                "rawSoleOffsets": sole_offsets, "walkFrames": walk_frames})
        clear_imported(imported)
        clear_imported(markers)
        bpy.data.objects.remove(root, do_unlink=True)
        for action in list(bpy.data.actions):
            if action.users == 0:
                bpy.data.actions.remove(action)
        print("REVIEWED", asset_id, flush=True)

with open(os.path.join(output, "review-index.json"), "w", encoding="utf-8") as file:
    json.dump(index, file, indent=2)
    file.write("\n")
print("Gallery complete:", len(index["assets"]), "assets in", output)
