"""Run from the root with blender -b -t 2 -noaudio -P tools/review-transit-collectors.py.
Apply the game's roof-only extension to production models. The alignment
line in each row marks the shared contact height in world coordinates.
"""
import bpy,glob,math,os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
for i,name in enumerate(sorted(glob.glob('game/assets/actors/tram*.glb')+glob.glob('game/assets/actors/*trolley*.glb'))):
 bpy.ops.import_scene.gltf(filepath=os.path.abspath(name))
 o=bpy.context.selected_objects[0]
 bpy.context.view_layer.objects.active=o
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 trolley='trolley' in name
 verts=o.data.vertices
 lo=min(v.co.z for v in verts)
 hi=max(v.co.z for v in verts)
 for v in verts:
  u=(v.co.z-lo)/(hi-lo)
  v.co.z=u*(.341 if trolley else .41)+(.038 if trolley else .04) + (.54-(.379 if trolley else .45))*max(0,(u-(.75 if trolley else .865))/(.25 if trolley else .135))
 scale=(.68 if trolley else 1.28)/o.dimensions.y
 o.scale.x=(.19 if trolley else .29)/o.dimensions.x
 o.scale.y=scale
 o.location.x=(i%3-1)*1.6
 o.location.z=(1-i//3)*.84
 o.rotation_mode="XYZ"; o.rotation_euler.z=-math.pi/2
 print('vehicle',name,hi,lo,flush=True)
mat=bpy.data.materials.new('wire');mat.diffuse_color=(.04,.04,.04,1)
for z in [-.84,0,.84]:
 bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,z+.54))
 ob=bpy.context.object;ob.dimensions=(4.5,.008,.003);ob.data.materials.append(mat)
bpy.ops.object.camera_add(location=(0,-8,.35))
cam=bpy.context.object
cam.rotation_euler=(Vector((0,0,.35))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=4.8;sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.samples=7;sc.cycles.use_denoising=False
sc.world=bpy.data.worlds.new('world');sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.28,.32,.36,1)
bpy.ops.object.light_add(type='SUN',location=(0,-3,6),rotation=(1.26,.34,.1)); bpy.context.object.data.energy=2.2
sc.render.resolution_x=1440; sc.render.resolution_y=800;sc.render.resolution_percentage=100
os.makedirs('dist/phase3-main',exist_ok=True)
sc.render.filepath=os.path.abspath('dist/phase3-main/collector-contact.png')
bpy.ops.render.render(write_still=True)
