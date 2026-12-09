"""SofiaNights evaluated Blender actor export.

Single vertex-coloured primitive plus twelve standard glTF morph targets.
Evaluated triangle order must stay identical across frames. No source textures
or rig are shipped by this compact mobile runtime format.
"""
import json
import math
import struct
from array import array
from pathlib import Path

BUDGET = 3000


def _image_from_socket(socket, seen=None):
    """Find the first image texture feeding a Base Color socket. MakeHuman
    clothes route the texture through a MIX_RGB node, so the old direct-link
    check reduced every garment to a white vertex colour."""
    if not socket or not socket.is_linked:
        return None
    seen = seen if seen is not None else set()
    node = socket.links[0].from_node
    if node.name in seen:
        return None
    seen.add(node.name)
    if node.type == 'TEX_IMAGE' and node.image:
        return node.image
    for inp in node.inputs:
        if inp.is_linked:
            found = _image_from_socket(inp, seen)
            if found:
                return found
    return None


def capture(front='-Y'):
    import bpy
    from mathutils import Vector
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    positions, normals, colours, topology = [], [], [], []

    def axis(p):
        return (p.x, p.z, -p.y) if front == '-Y' else (-p.x, p.z, p.y)

    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if obj.type != 'MESH' or obj.hide_render:
            continue
        ev = obj.evaluated_get(deps)
        mesh = ev.to_mesh(preserve_all_data_layers=True, depsgraph=deps)
        try:
            mesh.calc_loop_triangles()
            if len(topology) + len(mesh.loop_triangles) > BUDGET:
                raise ValueError(f'actor exceeds {BUDGET} evaluated triangles; prepare a stable low-poly source mesh before export')
            matrix = ev.matrix_world
            normal_matrix = matrix.to_3x3().inverted_safe().transposed()
            uv = mesh.uv_layers.active
            materials = {}
            for i, mat in enumerate(mesh.materials):
                col, image = (.65, .65, .65), None
                if mat:
                    col = tuple(mat.diffuse_color[:3])
                    if mat.use_nodes:
                        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                        if bsdf:
                            base = bsdf.inputs['Base Color']
                            col = tuple(base.default_value[:3])
                            image = _image_from_socket(base)
                pixels = None
                if image and image.size[0] and image.size[1] and len(image.pixels) == image.size[0] * image.size[1] * 4:
                    pixels = array('f', [0]) * len(image.pixels)
                    image.pixels.foreach_get(pixels)
                materials[i] = (col, image, pixels)
            corners = getattr(mesh, 'corner_normals', None)
            for tri in mesh.loop_triangles:
                topology.append((obj.name, tuple(tri.vertices), tuple(tri.loops)))
                col, image, pixels = materials.get(tri.material_index, ((.65,.65,.65),None,None))
                for vi, li in zip(tri.vertices, tri.loops):
                    positions.extend(axis(matrix @ mesh.vertices[vi].co))
                    raw = corners[li].vector if corners is not None else mesh.vertices[vi].normal
                    n = normal_matrix @ raw
                    if n.length < 1e-8:
                        n = Vector((0,0,1))
                    normals.extend(axis(n.normalized()))
                    c = col
                    if uv and pixels is not None:
                        u, v = uv.data[li].uv
                        w, h = image.size
                        j = 4 * (int((v % 1) * h) * w + int((u % 1) * w))
                        c = pixels[j:j+3]
                    colours.extend(max(0., min(1., float(x))) for x in c)
        finally:
            ev.to_mesh_clear()
    return positions, normals, colours, topology


def write_glb(path, rest, poses=(), budget=BUDGET):
    p, n, c, topology = rest
    count = len(p) // 3
    if len(p) % 9 or not count or count // 3 > budget:
        raise ValueError(f'actor has {count//3} triangles; prepare a stable low-poly mesh (budget {budget})')
    if len(poses) not in (0, 12):
        raise ValueError('expected zero or twelve walking frames')
    if len(n) != len(p) or len(c) != len(p):
        raise ValueError('actor attribute length mismatch')
    blob = bytearray()
    views, accessors = [], []

    def attr(values, bounds=False):
        if len(values) != count * 3 or not all(math.isfinite(x) for x in values):
            raise ValueError('invalid actor attribute')
        data = struct.pack('<' + 'f' * len(values), *values)
        idx = len(views)
        views.append({'buffer':0, 'byteOffset':len(blob), 'byteLength':len(data)})
        blob.extend(data)
        a = {'bufferView':idx, 'componentType':5126, 'count':count, 'type':'VEC3'}
        if bounds:
            a.update(min=[min(values[k::3]) for k in range(3)],max=[max(values[k::3]) for k in range(3)])
        accessors.append(a)
        return len(accessors)-1

    prim = {'attributes':{'POSITION':attr(p,True),'NORMAL':attr(n),'COLOR_0':attr(c)},'mode':4}
    if poses:
        prim['targets'] = []
        for pp, nn, _, tt in poses:
            if tt != topology or len(pp) != len(p) or len(nn) != len(n):
                raise ValueError('pose changed triangle topology; apply decimation before animation')
            prim['targets'].append({'POSITION':attr([a-b for a,b in zip(pp,p)],True),
                                    'NORMAL':attr([a-b for a,b in zip(nn,n)])})
    mesh = {'primitives':[prim]}
    if poses:
        mesh['weights'] = [0] * len(poses)
    doc = {'asset':{'version':'2.0','generator':'SofiaNights Blender actor exporter'},
           'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[mesh],
           'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':accessors}
    js = json.dumps(doc,separators=(',',':')).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    data = struct.pack('<III',0x46546c67,2,12+8+len(js)+8+len(blob))
    data += struct.pack('<II',len(js),0x4e4f534a) + js
    data += struct.pack('<II',len(blob),0x004e4942) + blob
    path = Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(data)
    print('EXPORTED', path, count//3, 'triangles', len(poses), 'poses')


def _eval_tris(obj):
    import bpy
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    me = ev.to_mesh()
    try:
        me.calc_loop_triangles()
        return len(me.loop_triangles)
    finally:
        ev.to_mesh_clear()


def _apply_decimate(obj, ratio):
    import bpy
    for other in bpy.context.selected_objects:
        other.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mod = obj.modifiers.new('LowPoly', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = max(.005, min(1.0, ratio))
    mod.use_collapse_triangulate = True
    while obj.modifiers.find(mod.name) > 0:
        bpy.ops.object.modifier_move_up(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def prepare_static(budget=2850, protect=24):
    """Fit a static vehicle/tram source into the actor budget. Small parts
    (lamps, labels, mirrors) stay intact so the silhouette and livery survive;
    the large body/window meshes absorb the reduction."""
    import bpy
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        for mod in list(obj.modifiers):
            if mod.type == 'SUBSURF':
                obj.modifiers.remove(mod)
        if obj.data.shape_keys:
            obj.shape_key_clear()
        for other in bpy.context.selected_objects:
            other.select_set(False)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for mod in list(obj.modifiers):
            while obj.modifiers.find(mod.name) > 0:
                bpy.ops.object.modifier_move_up(modifier=mod.name)
            bpy.ops.object.modifier_apply(modifier=mod.name)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.polygons)]
    total = sum(_eval_tris(o) for o in meshes)
    print('LOWPOLY static before', total, [(o.name, _eval_tris(o)) for o in meshes])
    if total <= budget:
        return
    small = [o for o in meshes if _eval_tris(o) <= protect]
    large = [o for o in meshes if _eval_tris(o) > protect]
    small_total = sum(_eval_tris(o) for o in small)
    large_total = sum(_eval_tris(o) for o in large) or 1
    room = max(64, budget - small_total)
    ratio = room / large_total
    for o in large:
        _apply_decimate(o, ratio)
    total = sum(_eval_tris(o) for o in meshes)
    for _ in range(3):
        if total <= budget:
            break
        o = max(large, key=_eval_tris)
        tris = _eval_tris(o)
        if tris < 8:
            break
        _apply_decimate(o, max(.10, (tris - (total - budget)) / tris))
        total = sum(_eval_tris(o) for o in meshes)
    print('LOWPOLY static after', total, [(o.name, _eval_tris(o)) for o in meshes])
    if total > budget:
        raise SystemExit('static low-poly preparation still exceeds the %d triangle budget' % budget)


def pedestrian(path, idle, walk):
    idle()
    rest = capture('-Y')
    poses = []
    for i in range(12):
        walk(i/12)
        poses.append(capture('-Y'))
    write_glb(path,rest,poses)


def vehicle(path):
    write_glb(path,capture('+Y'))
