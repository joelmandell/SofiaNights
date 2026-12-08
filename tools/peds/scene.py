"""Shared scene rig for the sprite bakes: camera, lights, render settings.

Imported by the bake scripts, which add the character, pose it and call
`setup()` then render frame by frame.
"""
import bpy, math


def setup(cell_w=128, cell_h=192, samples=40, scale=3.3, look_z=0.95, dist=9.0):
    """Orthographic camera at the game's angle, three-point light, Cycles.

    `scale` is the frame's height in metres; `look_z` is the height the camera
    aims at, so a subject shorter than a person can be centred in its cell.
    """
    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = scale
    cam = bpy.data.objects.new('cam', cam_data)
    bpy.context.collection.objects.link(cam)
    az, el = math.radians(45), math.radians(30)
    cam.location = (math.sin(az) * math.cos(el) * dist,
                    -math.cos(az) * math.cos(el) * dist,
                    look_z + math.sin(el) * dist)
    cam.rotation_euler = (math.radians(90) - el, 0, az)
    bpy.context.scene.camera = cam

    def lamp(name, kind, energy, loc, rot, size=3.0, colour=(1, 1, 1)):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = colour
        if kind == 'AREA':
            d.size = size
        if kind == 'SUN':
            d.angle = math.radians(8)
        o = bpy.data.objects.new(name, d)
        o.location = loc
        o.rotation_euler = rot
        bpy.context.collection.objects.link(o)

    lamp('key', 'SUN', 2.9, (3, -4, 6), (math.radians(40), 0, math.radians(34)), colour=(1, .96, .9))
    lamp('fill', 'AREA', 220, (-3.2, -3.0, 2.4), (math.radians(70), 0, math.radians(-40)), size=4, colour=(.74, .84, 1))
    lamp('rim', 'AREA', 260, (0.4, 3.4, 2.8), (math.radians(115), 0, math.radians(6)), size=3, colour=(1, .92, .82))

    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.52, .60, .70, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .46
    bpy.context.scene.world = world

    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.render.resolution_x = cell_w
    sc.render.resolution_y = cell_h
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.compression = 90
    sc.view_settings.view_transform = 'Standard'
    return cam
