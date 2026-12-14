"""SofiaNights evaluated Blender actor export.

Single vertex-coloured primitive plus twelve standard glTF morph targets.
Evaluated triangle order must stay identical across frames. No source textures
or rig are shipped by this compact mobile runtime format.
"""
import json
import math
import os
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


def _apply_export_tint(rgb, tint):
    """Apply the flat texture multiplier recorded by the Blender builder."""
    if not tint:
        return rgb
    return tuple(float(rgb[i]) * float(tint[i]) for i in range(3))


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
            materials = {i: _material_sample(mat, obj) for i, mat in enumerate(mesh.materials)}
            corners = getattr(mesh, 'corner_normals', None)
            for tri in mesh.loop_triangles:
                topology.append((obj.name, tuple(tri.vertices), tuple(tri.loops)))
                col, image, pixels, export_tint = materials.get(tri.material_index, ((.65,.65,.65),None,None,None))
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
                        c = _apply_export_tint(pixels[j:j+3], export_tint)
                    else:
                        c = _apply_export_tint(c, export_tint)
                    colours.extend(max(0., min(1., float(x))) for x in c)
        finally:
            ev.to_mesh_clear()
    return positions, normals, colours, topology


def write_wheel_capture(path):
    """Record evaluated vehicle object spans in the exact exported vertex order.

    The .glb combines Blender objects into one primitive, so wheel animation
    ranges must be captured before export and cryptographically bound to that
    output. Keep this report small: each object contributes only its exported
    range, normalized-space bounds and centroid.
    """
    positions, _normals, _colours, topology = capture('+Y')
    objects = {}
    overall_min = [float('inf')] * 3
    overall_max = [float('-inf')] * 3
    for tri_index, row in enumerate(topology):
        name = row[0]
        item = objects.get(name)
        if item is None:
            item = {'name': name, 'startVertex': tri_index * 3,
                    'vertexCount': 0, 'sum': [0.0, 0.0, 0.0],
                    'min': [float('inf')] * 3, 'max': [float('-inf')] * 3}
            objects[name] = item
        item['vertexCount'] += 3
        for vertex in range(tri_index * 9, tri_index * 9 + 9, 3):
            point = positions[vertex:vertex + 3]
            for axis, value in enumerate(point):
                item['sum'][axis] += value
                item['min'][axis] = min(item['min'][axis], value)
                item['max'][axis] = max(item['max'][axis], value)
                overall_min[axis] = min(overall_min[axis], value)
                overall_max[axis] = max(overall_max[axis], value)
    report_objects = []
    for item in objects.values():
        n = item.pop('vertexCount')
        item['vertexCount'] = n
        item['center'] = [v / n for v in item.pop('sum')]
        report_objects.append(item)
    report = {'schema': 1, 'triangleCount': len(topology),
              'bounds': {'min': overall_min, 'max': overall_max},
              'objects': report_objects}
    Path(path).write_text(json.dumps(report, separators=(',', ':')) + '\n')
    print('WHEEL_CAPTURE', path, len(report_objects), 'objects', len(topology), 'triangles')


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



# ---------------------------------------------------------------------------
# Weighted skeletal export (narrow glTF subset)
# ---------------------------------------------------------------------------

def _axis_matrix(front='-Y'):
    from mathutils import Matrix
    if front == '-Y':
        return Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    return Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def _material_sample(mat, obj):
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
    export_tint = (mat.get("sn_export_tint") if mat else None) or obj.get("sn_export_tint")
    return col, image, pixels, export_tint


def _capture_skinned(front='-Y'):
    """Capture the evaluated rest mesh plus per-loop vertex weights.

    The output is a triangle soup, like the existing compact actor format, but
    every vertex also carries up to four bone influences. Vertex groups are
    read from the source object (the decimate modifier preserves them).
    """
    import bpy
    from mathutils import Vector
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    positions, normals, colours, weights, topology = [], [], [], [], []

    def axis(p):
        return (p.x, p.z, -p.y) if front == '-Y' else (-p.x, p.z, p.y)

    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if obj.type != 'MESH' or obj.hide_render:
            continue
        ev = obj.evaluated_get(deps)
        mesh = ev.to_mesh(preserve_all_data_layers=True, depsgraph=deps)
        try:
            mesh.calc_loop_triangles()
            matrix = ev.matrix_world
            normal_matrix = matrix.to_3x3().inverted_safe().transposed()
            uv = mesh.uv_layers.active
            materials = {i: _material_sample(mat, obj)
                         for i, mat in enumerate(mesh.materials)}
            role = obj.get('sn_portrait')
            seed = obj.get('sn_person', 0)
            hair = obj.get('sn_hair')
            group_names = [g.name for g in obj.vertex_groups]
            for tri in mesh.loop_triangles:
                topology.append((obj.name, tuple(tri.vertices), tuple(tri.loops)))
                col, image, pixels, export_tint = materials.get(
                    tri.material_index, ((.65, .65, .65), None, None, None))
                for vi, li in zip(tri.vertices, tri.loops):
                    positions.extend(axis(matrix @ mesh.vertices[vi].co))
                    corners = getattr(mesh, 'corner_normals', None)
                    raw = corners[li].vector if corners is not None else mesh.vertices[vi].normal
                    n = normal_matrix @ raw
                    if n.length < 1e-8:
                        n = Vector((0, 0, 1))
                    normals.extend(axis(n.normalized()))
                    c = col
                    if uv and pixels is not None:
                        u, v = uv.data[li].uv
                        w, h = image.size
                        j = 4 * (int((v % 1) * h) * w + int((u % 1) * w))
                        c = _apply_export_tint(pixels[j:j + 3], export_tint)
                    else:
                        c = _apply_export_tint(c, export_tint)
                    if role:
                        u, v = uv.data[li].uv if uv else (0, 0)
                        if role == 'skin':
                            warmth = math.sin(seed*1.76)
                            tone = .96 + .09*math.cos(seed*2.35)
                            c = (c[0]*tone*(1+.045*warmth), c[1]*tone, c[2]*tone*(1-.09*warmth))
                        elif role == 'hair':
                            sheen = .83 + .15*math.cos(61*u+3*v) + .09*math.sin(163*u+9*v)
                            c = [x*sheen for x in hair]
                        elif role == 'cloth':
                            dye = [.85+.25*math.sin(seed*2.13+k*2.1) for k in range(3)]
                            weave = 1.
                            if seed%4 == 0:
                                weave = .84+.16*math.cos(v*54)
                                if seed%8 == 0:
                                    weave *= .85+.15*math.cos(u*54)
                            c = [x*d*weave for x,d in zip(c,dye)]
                    colours.extend(max(0., min(1., float(x))) for x in c)
                    influences = []
                    try:
                        # The evaluated mesh is what the decimate modifier
                        # produced; its vertex order is not the source order.
                        for g in mesh.vertices[vi].groups:
                            if g.group < len(group_names) and g.weight > 1e-5:
                                influences.append((group_names[g.group], float(g.weight)))
                    except (IndexError, AttributeError):
                        pass
                    weights.append(influences)
        finally:
            ev.to_mesh_clear()
    return positions, normals, colours, weights, topology


def _selected_joints(arm):
    """A compact, deterministic deform skeleton (31 joints)."""
    preferred = [
        'pelvis.L', 'pelvis.R',
        'spine05', 'spine04', 'spine03', 'spine02', 'spine01',
        'neck01', 'head',
        'upperarm01.L', 'upperarm02.L', 'lowerarm01.L', 'lowerarm02.L', 'wrist.L',
        'upperarm01.R', 'upperarm02.R', 'lowerarm01.R', 'lowerarm02.R', 'wrist.R',
        'upperleg01.L', 'upperleg02.L', 'lowerleg01.L', 'lowerleg02.L', 'foot.L', 'toe1-1.L',
        'upperleg01.R', 'upperleg02.R', 'lowerleg01.R', 'lowerleg02.R', 'foot.R', 'toe1-1.R',
    ]
    names = {b.name: b for b in arm.data.bones}
    selected = [n for n in preferred if n in names]
    if len(selected) > 32:
        raise ValueError('deform skeleton exceeds 32 joints')
    selected_set = set(selected)
    parent = {}
    for n in selected:
        b = names[n].parent
        while b is not None and b.name not in selected_set:
            b = b.parent
        parent[n] = b.name if b is not None else None
    return selected, parent, names


def _nearest_selected(name, selected_set, names):
    b = names.get(name)
    while b is not None and b.name not in selected_set:
        b = b.parent
    return b.name if b is not None else None


def _norm_matrix(lo, hi):
    from mathutils import Matrix
    h = max(1e-8, hi[1] - lo[1])
    cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
    return Matrix.Diagonal((1 / h, 1 / h, 1 / h, 1)) @ Matrix.Translation((-cx, -lo[1], -cz))


def _mat_game_norm(M, B, A):
    return A @ (B @ M @ B.inverted()) @ A.inverted()


def _snapshot(arm, selected, parent, B, A):
    import bpy
    bpy.context.view_layer.update()
    out = {}
    for name in selected:
        pb = arm.pose.bones[name]
        pose = arm.matrix_world @ pb.matrix
        pname = parent[name]
        if pname:
            pp = arm.matrix_world @ arm.pose.bones[pname].matrix
            local = pp.inverted() @ pose
        else:
            local = pose
        m = _mat_game_norm(local, B, A)
        loc, rot, scale = m.decompose()
        out[name] = {
            't': [loc.x, loc.y, loc.z],
            'r': [rot.x, rot.y, rot.z, rot.w],
            's': [scale.x, scale.y, scale.z],
        }
    return out


def _decompose_norm_matrix(m):
    loc, rot, scale = m.decompose()
    return [loc.x, loc.y, loc.z], [rot.x, rot.y, rot.z, rot.w], [scale.x, scale.y, scale.z]


def write_skinned_glb(path, rest, weights, selected, parent, inverse_bind, idle, walk):
    """Write one indexed-free triangle mesh with JOINTS_0/WEIGHTS_0, a skin and clips."""
    import bpy
    p, n, c, topology = rest
    count = len(p) // 3
    if not count or count // 3 > BUDGET:
        raise ValueError('skinned actor exceeds triangle budget')
    if len(weights) != count:
        raise ValueError('weight count mismatch')
    names = {name: i for i, name in enumerate(selected)}
    joints, wts = [], []
    for inf in weights:
        chosen = {}
        for name, value in inf:
            j = names.get(name)
            if j is None:
                continue
            chosen[j] = chosen.get(j, 0.0) + value
        if not chosen:
            chosen[0] = 1.0
        top = sorted(chosen.items(), key=lambda q: q[1], reverse=True)[:4]
        total = sum(v for _, v in top) or 1.0
        joints.extend([j for j, _ in top] + [0] * (4 - len(top)))
        wts.extend([v / total for _, v in top] + [0.0] * (4 - len(top)))
    blob = bytearray()
    views, accessors = [], []

    def acc(values, typ, component=5126, minmax=False, normalized=False):
        ncomp = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[typ]
        if len(values) % ncomp:
            raise ValueError('accessor length')
        data = struct.pack('<' + ('H' if component == 5123 else 'f') * len(values), *values)
        idx = len(views)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
        blob.extend(data)
        a = {'bufferView': idx, 'componentType': component, 'count': len(values) // ncomp,
             'type': typ}
        if minmax:
            a.update(min=[min(values[k::ncomp]) for k in range(ncomp)],
                     max=[max(values[k::ncomp]) for k in range(ncomp)])
        if normalized:
            a['normalized'] = True
        accessors.append(a)
        return len(accessors) - 1

    prim = {
        'attributes': {
            'POSITION': acc(p, 'VEC3', minmax=True),
            'NORMAL': acc(n, 'VEC3'),
            'COLOR_0': acc(c, 'VEC3'),
            'JOINTS_0': acc(joints, 'VEC4', 5123),
            'WEIGHTS_0': acc(wts, 'VEC4'),
        },
        'mode': 4,
    }
    mesh = {'name': 'SofiaSkinnedActor', 'primitives': [prim]}
    # mesh node 0, joints 1..N
    nodes = [{'name': 'SofiaSkinnedMesh', 'mesh': 0, 'skin': 0}]
    def flat(m):
        return [float(m[r][c]) for c in range(4) for r in range(4)]
    for i, name in enumerate(selected):
        loc, rot, scale = _decompose_norm_matrix(_node_matrix(name))
        nodes.append({'name': name, 'translation': loc, 'rotation': rot, 'scale': scale})
    for i, name in enumerate(selected):
        kids = [1 + j for j, other in enumerate(selected) if parent[other] == name]
        if kids:
            nodes[1 + i]['children'] = kids
    root_nodes = [1 + i for i, name in enumerate(selected) if parent[name] is None]
    ibm = []
    for row in inverse_bind:
        ibm.extend(flat(row))
    ibm_acc = acc(ibm, 'MAT4')
    skin = {'name': 'SofiaReducedRig', 'joints': list(range(1, 1 + len(selected))),
            'inverseBindMatrices': ibm_acc, 'skeleton': root_nodes[0] if root_nodes else 1}
    animations = []
    for name, frames in (('idle', [idle]), ('walk', walk)):
        times = [i / max(1, len(frames) - 1) for i in range(len(frames))]
        # loop walk at 1.0 without duplicating the final frame in the runtime
        if name == 'walk':
            times = [i / len(frames) for i in range(len(frames))]
        input_acc = acc(times, 'SCALAR', minmax=True)
        samplers, channels = [], []
        for joint_index, joint in enumerate(selected):
            for channel_path, key in (('translation', 't'), ('rotation', 'r'), ('scale', 's')):
                vals = []
                for snap in frames:
                    vals.extend(snap[joint][key])
                out_acc = acc(vals, 'VEC3' if key != 'r' else 'VEC4')
                samplers.append({'input': input_acc, 'output': out_acc, 'interpolation': 'LINEAR'})
                channels.append({'sampler': len(samplers) - 1,
                                 'target': {'node': 1 + joint_index, 'path': channel_path}})
        animations.append({'name': name, 'samplers': samplers, 'channels': channels})
    doc = {
        'asset': {'version': '2.0', 'generator': 'SofiaNights weighted skeletal actor exporter',
                  'extras': {'sofiaRig': 'weighted-skeletal', 'sofiaJoints': len(selected)}},
        'scene': 0,
        'scenes': [{'nodes': [0] + root_nodes}],
        'nodes': nodes,
        'meshes': [mesh],
        'skins': [skin],
        'animations': animations,
        'buffers': [{'byteLength': len(blob)}],
        'bufferViews': views,
        'accessors': accessors,
    }
    js = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    data = struct.pack('<III', 0x46546c67, 2, 12 + 8 + len(js) + 8 + len(blob))
    data += struct.pack('<II', len(js), 0x4e4f534a) + js
    data += struct.pack('<II', len(blob), 0x004e4942) + blob
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(data)
    print('EXPORTED SKINNED', path, count // 3, 'triangles', len(selected), 'joints', len(animations), 'clips')


def _node_matrix(name):
    """Placeholder replaced by skinned_pedestrian's closure (see below)."""
    raise RuntimeError('node matrix not bound')


def skinned_pedestrian(path, idle, walk):
    """Export the real rig as a weighted skin with idle and 12-frame walk clips."""
    import bpy
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    selected, parent, names = _selected_joints(arm)
    # Rest pose, not the presentation idle, defines inverse bind matrices.
    for b in arm.pose.bones:
        b.matrix_basis.identity()
    bpy.context.view_layer.update()
    positions, normals, colours, raw_weights, topology = _capture_skinned('-Y')
    if os.environ.get('SN_GARMENT_MAP'):
        from itertools import groupby
        groups = [(name, 3 * sum(1 for _ in rows)) for name, rows in groupby(topology, key=lambda row: row[0])]
        Path(os.environ['SN_GARMENT_MAP']).write_text(json.dumps(groups))
    lo = [min(positions[k::3]) for k in range(3)]
    hi = [max(positions[k::3]) for k in range(3)]
    A = _norm_matrix(lo, hi)
    B = _axis_matrix('-Y')
    # Normalize rest positions and weights.
    np = []
    for i in range(0, len(positions), 3):
        v = A @ __import__('mathutils').Vector((positions[i], positions[i + 1], positions[i + 2]))
        np.extend((v.x, v.y, v.z))
    nn = []
    for i in range(0, len(normals), 3):
        v = __import__('mathutils').Vector((normals[i], normals[i + 1], normals[i + 2]))
        v = (A.to_3x3() @ v)
        if v.length < 1e-8:
            v = __import__('mathutils').Vector((0, 1, 0))
        v.normalize()
        nn.extend((v.x, v.y, v.z))
    rest = (np, nn, colours, topology)
    # Map raw vertex-group names to the reduced skeleton, preserving parents.
    selected_set = set(selected)
    mapped = []
    for inf in raw_weights:
        out = []
        for name, value in inf:
            near = _nearest_selected(name, selected_set, names)
            if near:
                out.append((near, value))
        mapped.append(out)
    # Rest local matrices and inverse bind matrices in normalized game space.
    rest_local = {}
    rest_global = {}
    for name in selected:
        g = arm.matrix_world @ names[name].matrix_local
        rest_global[name] = g
        p = parent[name]
        local = (rest_global[p].inverted() @ g) if p else g
        rest_local[name] = _mat_game_norm(local, B, A)
    inverse_bind = []
    for name in selected:
        inverse_bind.append((_mat_game_norm(rest_global[name], B, A)).inverted())
    # Bind the node matrix helper for this export.
    global _node_matrix
    _node_matrix = lambda name: rest_local[name]
    # Animation snapshots.
    idle()
    idle_snap = _snapshot(arm, selected, parent, B, A)
    walk_snaps = []
    for i in range(12):
        walk(i / 12)
        walk_snaps.append(_snapshot(arm, selected, parent, B, A))
    write_skinned_glb(path, rest, mapped, selected, parent, inverse_bind, idle_snap, walk_snaps)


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
